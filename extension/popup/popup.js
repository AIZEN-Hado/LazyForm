import { fillTab, scanTab, captureTab, RestrictedPageError, SITE_ORIGINS } from '../lib/run.js';

const view = document.getElementById('view');
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n) n[k] = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  kids.flat().forEach((k) => k != null && n.append(k));
  return n;
};

document.getElementById('open-profile').addEventListener('click', () => { chrome.runtime.openOptionsPage(); window.close(); });

let tabId = null;
let shortcut = 'Alt+Shift+F';

async function getTabId() {
  // Automated tests open the popup in a tab; only a build marked "test" honours this
  const fromQuery = new URLSearchParams(location.search).get('tabId');
  if (fromQuery && chrome.runtime.getManifest().version_name === 'test') return Number(fromQuery);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.id;
}

function restrictedMessage() {
  return el('div', { class: 'err', role: 'alert' },
    el('strong', { text: 'Can’t fill this page. ' }),
    'Chrome doesn’t let extensions work on its own pages, the Web Store, or some secure portals. Open the application form and try again.');
}

let autoShortcut = 'Alt+Shift+Y';

function autoCard(st) {
  if (st?.paused) {
    return el('div', { class: 'auto on' },
      el('div', { class: 'auto-head' }, el('strong', { text: 'This tab moved to a new site' })),
      el('p', {}, el('b', { class: 'host', text: st.paused }), st.insecure ? ' has no secure connection, so auto-apply doesn’t run there.' : ' hasn’t been given any of your details. Fill it in too?'),
      st.insecure ? null : el('button', { class: 'btn primary', type: 'button', id: 'auto-allow', text: 'Fill on this site too', onclick: startAuto }),
      el('button', { class: 'btn stop', type: 'button', id: 'auto-stop', text: 'Stop auto-apply', onclick: stopAuto }));
  }
  if (st && st.active) {
    return el('div', { class: 'auto on' },
      el('div', { class: 'auto-head' }, el('span', { class: 'orb', 'aria-hidden': 'true' }), el('strong', { text: 'Auto-apply is on in this tab' })),
      el('p', { text: `${st.filled} fields filled so far${st.needs ? ` · ${st.needs} need you on this page` : ''}. It keeps filling each new step and page until you stop it.` }),
      el('button', { class: 'btn stop', type: 'button', id: 'auto-stop', text: 'Stop auto-apply', onclick: stopAuto }));
  }
  return el('div', { class: 'auto' },
    el('div', { class: 'auto-head' }, el('span', { class: 'orb', 'aria-hidden': 'true' }), el('strong', { text: 'Auto-apply mode' }), autoShortcut ? el('kbd', { text: autoShortcut }) : null),
    el('p', { text: 'Fills each step in this tab and presses Next when nothing needs you, until you press Stop. Never submits.' }),
    el('button', { class: 'btn primary', type: 'button', id: 'auto-start', text: 'Start auto-apply', onclick: startAuto }));
}

async function sessionStatus() {
  try { return await chrome.runtime.sendMessage({ type: 'popup:status', tabId }); } catch { return { active: false }; }
}

async function startAuto() {
  const btn = document.getElementById('auto-start') || document.getElementById('auto-allow');
  // If Chrome closes this popup while showing the permission prompt, the background finishes starting
  await chrome.runtime.sendMessage({ type: 'popup:pendingStart', tabId }).catch(() => {});
  // Asked here, inside the click, because Chrome only shows permission prompts for a user action
  const granted = await chrome.permissions.request({ origins: SITE_ORIGINS }).catch(() => false);
  if (!granted) {
    btn.replaceWith(el('p', { class: 'err', role: 'alert', text: 'Auto-apply needs permission to keep working as the application moves between pages. You can still use “Fill this page”.' }));
    return;
  }
  btn.disabled = true;
  btn.textContent = 'Starting…';
  const res = await chrome.runtime.sendMessage({ type: 'popup:start', tabId });
  if (res?.restricted) { view.replaceChildren(restrictedMessage()); return; }
  if (res?.insecure) { btn.replaceWith(el('p', { class: 'err', role: 'alert', text: `${res.insecure} has no secure connection (https), so others on your network could read what is filled in. Auto-apply doesn’t run there.` })); return; }
  start();
}

async function stopAuto() {
  await chrome.runtime.sendMessage({ type: 'popup:stop', tabId });
  start();
}

function home(status, st) {
  view.replaceChildren(
    status,
    autoCard(st),
    el('div', { class: 'divider' }, el('span', { text: 'or just this page' })),
    el('button', { class: 'fill', id: 'fill', type: 'button', onclick: () => doFill() }, 'Fill this page once'),
    el('p', { class: 'hint' }, 'Shortcut: ', el('kbd', { text: shortcut }), ' · nothing is submitted'),
  );
}

async function doFill(options = {}) {
  const btn = document.getElementById('fill') || document.querySelector('.again');
  btn.disabled = true;
  btn.replaceChildren(el('span', { class: 'spinner', 'aria-hidden': 'true' }), 'Filling…');
  try {
    const res = await fillTab(tabId, options);
    if (res.insecure) {
      view.replaceChildren(el('div', { class: 'err', role: 'alert' }, el('strong', { text: 'This page isn’t secure. ' }), `${res.insecure} doesn’t use https, so others on your network could read what is filled in. Look for the same form at an address that starts with https://.`),
        el('div', { class: 'actions' }, el('button', { class: 'btn', type: 'button', text: 'Back', onclick: start }), el('button', { class: 'btn again', type: 'button', id: 'fill-anyway', text: 'Fill anyway', onclick: () => doFill({ insecure: true }) })));
      return;
    }
    if (res.busy) {
      btn.disabled = false;
      btn.replaceChildren('Still filling — try again in a second');
      return;
    }
    showResult(res, options);
  } catch (e) {
    view.replaceChildren(e instanceof RestrictedPageError ? restrictedMessage() : el('div', { class: 'err', role: 'alert', text: 'Something went wrong: ' + e.message }));
  }
}

function listItems(items, mapFn) {
  return el('ul', { class: 'list' }, items.map(mapFn));
}

// A form that belongs to another site, inside this page: an advert, or a job platform LazyForm doesn't know
function otherForms(res, options) {
  return res.others.slice(0, 5).map((origin) => el('div', { class: 'auto' }, el('p', {}, 'This page also shows a form from ', el('b', { class: 'host', text: new URL(origin).host }), '. It got nothing.'),
    el('button', { class: 'btn again', type: 'button', text: 'Fill that form too', onclick: () => doFill({ ...options, also: [...(options.also || []), origin] }) })));
}

function showResult(res, options = {}) {
  const needs = res.skipped.filter((s) => s.attention || s.required);
  const other = res.skipped.filter((s) => !(s.attention || s.required));
  if (!res.filled.length && res.others.length && !needs.length) { view.replaceChildren(...otherForms(res, options), el('button', { class: 'btn', type: 'button', text: 'Back', onclick: start })); return; }
  if (!res.fieldCount) {
    view.replaceChildren(
      el('div', { class: 'empty' }, el('h2', { text: 'No form found' }), el('p', { text: 'This page has no fields LazyForm can fill. If the form is on the next step, open it and try again.' })),
      el('button', { class: 'btn', type: 'button', text: 'Try again', onclick: start }));
    return;
  }
  const blocks = [
    el('div', { class: 'summary' },
      el('div', { class: 'stat ok' }, el('b', { text: res.filled.length }), el('span', { text: 'fields filled' })),
      el('div', { class: 'stat warn' }, el('b', { text: needs.length }), el('span', { text: 'need your attention' }))),
  ];
  blocks.push(...otherForms(res, options));
  if (needs.length) {
    blocks.push(el('details', { open: true }, el('summary', { text: `Check these (${needs.length})` }),
      listItems(needs, (s) => el('li', {}, el('span', { class: 'q' }, s.required ? el('span', { class: 'req', text: 'Required · ' }) : null, s.label), el('span', { class: 'a', text: s.reason })))));
  }
  if (res.filled.length) {
    blocks.push(el('details', { open: !needs.length }, el('summary', { text: `Filled (${res.filled.length})` }),
      listItems(res.filled, (f) => el('li', {}, el('span', { class: 'q', text: f.label }), el('span', { class: 'a', text: f.value })))));
  }
  if (other.length) {
    blocks.push(el('details', {}, el('summary', { text: `Left blank (${other.length})` }),
      listItems(other, (s) => el('li', {}, el('span', { class: 'q', text: s.label }), el('span', { class: 'a', text: s.reason })))));
  }
  blocks.push(el('p', { class: 'muted', text: 'Review everything, then submit the form yourself.' }));
  blocks.push(el('div', { class: 'actions' },
    el('button', { class: 'btn', type: 'button', text: 'Back', onclick: start }),
    el('button', { class: 'btn', type: 'button', text: 'Save my new answers', title: 'After you answer the remaining questions yourself, save those answers for next time', onclick: doCapture })));
  view.replaceChildren(...blocks);
}

async function doCapture() {
  let items;
  try { items = await captureTab(tabId); } catch (e) { view.replaceChildren(restrictedMessage()); return; }
  if (!items.length) {
    view.replaceChildren(
      el('div', { class: 'empty' }, el('h2', { text: 'Nothing new to save' }),
        el('p', { text: 'Answer the questions LazyForm left blank, then click “Save my new answers” so it can fill them next time.' })),
      el('button', { class: 'btn', type: 'button', text: 'Back', onclick: start }));
    return;
  }
  const boxes = items.map((it, i) => {
    const cb = el('input', { type: 'checkbox', id: 'c' + i, checked: true });
    return { it, cb, li: el('li', {}, cb, el('label', { htmlFor: 'c' + i }, el('span', { class: 'q', text: it.question }), el('span', { class: 'a', text: it.answer }))) };
  });
  view.replaceChildren(
    el('p', { class: 'muted', text: 'These are answers you typed that aren’t in your profile yet. Save them and LazyForm will reuse them on similar questions.' }),
    el('ul', { class: 'list cap' }, boxes.map((b) => b.li)),
    el('div', { class: 'actions' },
      el('button', { class: 'btn', type: 'button', text: 'Cancel', onclick: start }),
      el('button', { class: 'btn primary', type: 'button', text: 'Save selected', onclick: async () => {
        const { profile = {} } = await chrome.storage.local.get('profile');
        const qa = profile.customQA || [];
        let added = 0;
        boxes.filter((b) => b.cb.checked).forEach(({ it }) => {
          const existing = qa.find((q) => q.question.trim().toLowerCase() === it.question.trim().toLowerCase());
          if (existing) existing.answer = it.answer; else { qa.push(it); added++; }
        });
        profile.customQA = qa;
        await chrome.storage.local.set({ profile });
        view.replaceChildren(el('div', { class: 'empty' }, el('h2', { text: 'Saved' }), el('p', { text: `${added} new answer${added === 1 ? '' : 's'} added to your profile.` })),
          el('button', { class: 'btn', type: 'button', text: 'Done', onclick: start }));
      } })));
}

function statusLine(text, tone) {
  return el('div', { class: 'status' }, el('span', { class: 'dot ' + (tone || ''), 'aria-hidden': 'true' }), el('span', { text }));
}

async function start() {
  const { profile = {} } = await chrome.storage.local.get('profile');
  if (!profile.email && !profile.firstName) {
    view.replaceChildren(el('div', { class: 'empty' },
      el('span', { class: 'orb lg', 'aria-hidden': 'true' }),
      el('h2', { text: 'Set up your profile first' }),
      el('p', { text: 'Add your details once — name, contact, experience, resume — and LazyForm will fill application forms for you.' }),
      el('button', { class: 'btn primary', type: 'button', text: 'Set up profile', onclick: () => { chrome.runtime.openOptionsPage(); window.close(); } })));
    return;
  }
  const st = await sessionStatus();
  home(statusLine('Checking this page…'), st);
  try {
    const s = await scanTab(tabId);
    const status = !s.fields ? statusLine('No form fields detected yet', '')
      : statusLine(`${s.fields} field${s.fields === 1 ? '' : 's'} found · ${s.recognised} match your profile`, s.recognised ? 'ok' : 'warn');
    view.firstElementChild.replaceWith(status);
  } catch (e) {
    if (e instanceof RestrictedPageError) view.replaceChildren(restrictedMessage());
  }
}

(async () => {
  tabId = await getTabId();
  try {
    const cmds = await chrome.commands.getAll();
    shortcut = cmds.find((c) => c.name === 'fill-form')?.shortcut || 'not set';
    autoShortcut = cmds.find((c) => c.name === 'toggle-auto')?.shortcut || '';
  } catch {}
  start();
})();
