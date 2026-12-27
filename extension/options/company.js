// “Company answers” in the setup page: read a job link, show where the user matches, answer questions about it.
import { get } from '../lib/web.js';
import { companyUrl, isAts } from '../lib/sites.js';
import { readPage, readCompany, brief, siteOf, match, fromText, companyKey, ownCompany } from '../story/company.js';
import { write, connect, QUESTIONS } from '../story/ai.js';
import { background, hasBackground } from '../story/background.js';
import { PROVIDERS, aiSettings, address, detect, origin, ready, service } from '../lib/providers.js';
import { getStory } from './story.js';

const KEEP = 20; // companies remembered
let ai = aiSettings();
let companies = {};
let now = null; // key of the company on screen
let ctx; // { el, toast, profile(), saved() }
let ui = {};
let sent = null;
let working = false;

export const setCompany = (a, c) => { ai = aiSettings(a); sent = null; companies = c && typeof c === 'object' ? c : {}; now = Object.keys(companies).sort((x, y) => (companies[y].at || 0) - (companies[x].at || 0))[0] || null; };
export const getCompanies = () => companies;
export const companyCount = () => String(Object.keys(companies).length || '');

const saveAi = () => chrome.storage.local.set({ ai });
let timer = null;
function save() {
  const old = Object.keys(companies).sort((a, b) => companies[b].at - companies[a].at).slice(KEEP);
  old.forEach((k) => delete companies[k]);
  clearTimeout(timer);
  timer = setTimeout(() => chrome.storage.local.set({ companies }).then(ctx.saved, (e) => ctx.toast('Couldn’t save: ' + e.message)), 300);
}
const say = (node, text, bad = false) => { node.textContent = text; node.classList.toggle('bad', bad); };
async function busy(button, label, fn) {
  const was = button.textContent;
  button.disabled = true;
  button.textContent = label;
  try { await fn(); } finally { button.disabled = false; button.textContent = was; }
}
// Chrome asks the user about one site. Has to be the first thing a click does.
const allow = async (url, origins = [new URL(url).origin + '/*']) => { return (await chrome.permissions.contains({ origins })) || chrome.permissions.request({ origins }); };
// One reading needs one visit, so access to a company's site is given back afterwards
async function visit(url, fn) {
  const origins = [new URL(url).origin + '/*'];
  const had = await chrome.permissions.contains({ origins });
  if (!had && !(await chrome.permissions.request({ origins }))) return false;
  try { await fn(); } finally { if (!had) chrome.permissions.remove({ origins }).catch(() => {}); }
  return true;
}
// The AI service that is no longer used can't be reached any more either
async function leave(was) {
  const o = origin(was);
  if (!o || o === origin(ai) || (await chrome.permissions.contains({ origins: ['https://*/*'] }))) return;
  chrome.permissions.remove({ origins: [o] }).catch(() => {});
}

// ---------------------------------------------------------------- reading
function keep(b, extra = {}) {
  if (!b.name) throw new Error('LazyForm couldn’t tell which company this is. Type its name in the box');
  if (!b.facts.length && !b.needs.length) throw new Error('There was no readable text there. Copy the job post and paste it in the box instead');
  const key = companyKey(b.name);
  const was = ownCompany(companies, b.name);
  const facts = (extra.add ? was.facts : []).concat(b.facts).filter((f, i, a) => a.findIndex((x) => x.text === f.text) === i).slice(0, 10);
  companies[key] = { name: b.name, title: b.title || was?.title || '', facts: facts.length ? facts : was?.facts || [], needs: b.needs.length ? b.needs : was?.needs || [], answers: was?.answers || {}, url: extra.url || was?.url || '', site: extra.site || was?.site || '', readSite: extra.readSite || was?.readSite || false, at: Date.now() };
  now = key;
  save();
  draw();
}

async function readLink() {
  const typed = ui.link.value.trim();
  const url = companyUrl(/^https?:/i.test(typed) ? typed : 'https://' + typed);
  if (!url) return say(ui.msg, 'Paste the full link to a job post or a company website.', true);
  const ok = await visit(url, () => readJob(url));
  if (!ok) say(ui.msg, 'Chrome wasn’t allowed to open that site.', true);
}
async function readJob(url) {
  try {
    const page = readPage(await get(url, { site: true, max: 6000000 }), url);
    const host = new URL(url).hostname;
    // A company's own page: its front and About pages are on the same site
    const own = !isAts(host);
    const pages = own ? [page, ...(await readCompany(new URL('/', url).href).catch(() => []))] : [page];
    const b = brief(pages);
    const site = own ? '' : siteOf(page, b.name);
    keep(b, { url, site, readSite: own });
    say(ui.msg, `Read ${b.name}.`);
  } catch (e) { say(ui.msg, e.message + '.', true); }
}

async function readOwnSite(c) {
  const ok = await visit(c.site, async () => {
    try {
      const b = brief(await readCompany(c.site), { name: c.name });
      keep({ ...b, name: c.name, title: '', needs: [], facts: b.facts.length ? b.facts : c.facts }, { add: true, readSite: true });
    } catch (e) { ctx.toast(e.message); }
  });
  if (!ok) ctx.toast('Chrome wasn’t allowed to open that site.');
}

function readPasted() {
  const text = ui.paste.value.trim();
  if (text.length < 80) return say(ui.msg, 'Paste the whole job post, not just the title.', true);
  try {
    const page = fromText(text);
    page.title = '';
    const b = brief([page], { name: ui.name.value.trim() || (text.match(/\b(?:about|at|join) ([A-Z][\w&.]*(?: [A-Z][\w&.]*)?)\b/) || [])[1] || '' });
    keep(b);
    ui.paste.value = '';
    say(ui.msg, `Read the ${b.name} job post.`);
  } catch (e) { say(ui.msg, e.message + '.', true); }
}

// ---------------------------------------------------------------- answers
async function answer(questions) {
  const c = companies[now];
  if (!ready(ai)) { (ai.on ? ui.key : ui.on).focus(); return ctx.toast('Switch on AI answers, add your key and press Connect first.'); }
  if (!hasBackground(getStory().ready)) return ctx.toast('Add your resume to “Your story” first. Answers are built from it.');
  const todo = questions.filter((q) => !c.answers[q]?.edited);
  if (!todo.length) return ctx.toast('You’ve edited all of these. Clear one to have it written again.');
  if (working) return;
  working = true;
  draw();
  let failed = null;
  let done = [];
  const put = (list) => list.forEach((a, i) => { if (a && !c.answers[todo[i]]?.edited) c.answers[todo[i]] = { text: a.text, source: a.source }; });
  try {
    done = await write(todo.map((text) => ({ text })), getStory().ready, { company: c.name, title: c.title, facts: c.facts, needs: c.needs }, ai, ctx.profile(), {
      onBatch: (list) => { put(list); draw(); }, onSent: (m) => { sent = m; },
    });
  } catch (e) { failed = e; }
  todo.forEach((q, i) => { if (!done[i] && !c.answers[q]?.text) c.answers[q] = { text: '', reason: failed ? failed.message + '.' : 'Nothing usable came back: your background may not cover this, or the answer added something that isn’t in it. Write it yourself or try again.' }; });
  put(done);
  working = false;
  save();
  draw();
  if (failed) ctx.toast(failed.message + '.');
}

function answerRow(q, n, c) {
  const { el } = ctx;
  const a = c.answers[q] || {};
  const id = `co-${n}`;
  const note = el('span', { class: 'hint', text: a.edited ? 'Your version. LazyForm uses it for this company.' : a.text ? `Written from ${a.source}. Edit it to make it yours.` : a.reason || '' });
  const box = el('textarea', { rows: a.text ? (q === 'Cover letter' ? 9 : 4) : 1, id, oninput: () => {
    c.answers[q] = box.value.trim() ? { text: box.value.trim(), edited: true } : {};
    note.textContent = box.value.trim() ? 'Your version. LazyForm uses it for this company.' : '';
    save();
  } });
  box.value = a.text || '';
  const one = el('button', { type: 'button', class: 'btn small', text: a.text ? 'Write again' : 'Write', disabled: working, 'aria-label': `Write: ${q}`, onclick: () => { if (a.edited && !confirm('Replace your version with a new one?')) return; const was = c.answers[q]; if (was) c.answers[q] = { ...was, edited: false }; answer([q]); } });
  const copy = a.text ? el('button', { type: 'button', class: 'btn ghost small', text: 'Copy', 'aria-label': `Copy: ${q}`, onclick: async () => { await navigator.clipboard.writeText(box.value); ctx.toast('Copied'); } }) : null;
  return el('div', { class: 'field wide story-answer' }, el('label', { htmlFor: id, text: q }), box, el('div', { class: 'story-foot' }, note, el('span', { class: 'story-row' }, copy, one)));
}

// ---------------------------------------------------------------- page
function draw() {
  const { el } = ctx;
  // Drawing again must not lose what the user is typing, or their place in it
  const at = ui.card.contains(document.activeElement) ? document.activeElement : null;
  const place = at && 'selectionStart' in at ? [at.selectionStart, at.selectionEnd] : null;
  const half = ui.card.querySelector('#co-own')?.value || '';
  const open = new Set([...ui.card.querySelectorAll('details[open]')].map((d) => d.dataset.id));
  const keys = Object.keys(companies).sort((a, b) => companies[b].at - companies[a].at);
  ui.pick.replaceChildren(...(keys.length > 1 ? keys.map((k) => el('button', { type: 'button', class: 'btn small' + (k === now ? ' on' : ' ghost'), 'aria-pressed': String(k === now), text: companies[k].name, onclick: () => { now = k; draw(); } })) : []));
  const c = companies[now];
  if (!c) return ui.card.replaceChildren();
  const found = match(c.needs, getStory().ready?.items, ctx.profile().skills);
  const yes = found.filter((m) => m.line || m.skill.length);
  const no = found.filter((m) => !m.line && !m.skill.length);
  const asked = Object.keys(c.answers).filter((q) => !QUESTIONS.company.includes(q) && !QUESTIONS.you.includes(q));
  const group = (id, title, list) => {
    const go = el('button', { type: 'button', class: 'btn', id: 'co-write-' + id, text: working ? 'Writing…' : 'Write all of these', disabled: working, onclick: () => answer(list) });
    return el('details', { class: 'story-item', open: open.has(id) || (id === 'company' && !open.size), 'data-id': id },
      el('summary', {}, el('span', { class: 'story-name', text: title }), el('span', { class: 'story-sub', text: `${list.filter((q) => c.answers[q]?.text).length} of ${list.length} written` })),
      el('div', { class: 'story-row' }, go), ...list.map((q, n) => answerRow(q, id + n, c)));
  };
  const own = el('input', { id: 'co-own', placeholder: 'Paste any question from the form', autocomplete: 'off', value: half });
  const ask = el('button', { type: 'button', class: 'btn', id: 'co-ask', text: working ? 'Writing…' : 'Answer it', disabled: working, onclick: () => { const q = own.value.trim(); if (q.length < 6) return own.focus(); c.answers[q] = c.answers[q] || {}; own.value = ''; answer([q]); } });
  own.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ask.click(); } });
  const site = c.site && !c.readSite ? el('button', { type: 'button', class: 'btn small', text: `Also read ${new URL(c.site).hostname.replace(/^www\./, '')}`, onclick: () => busy(site, 'Reading…', () => readOwnSite(c)) }) : null;
  const items = (list, make) => el('ul', { class: 'co-list' }, ...list.map((x) => el('li', {}, ...make(x))));
  ui.card.replaceChildren(...[
    el('div', { class: 'co-head' }, el('strong', { text: c.name }), c.title ? el('span', { class: 'story-sub', text: c.title }) : null, site,
      el('button', { type: 'button', class: 'btn ghost small danger', text: 'Remove', 'aria-label': `Remove ${c.name}`, onclick: () => { delete companies[now]; now = keys.find((k) => k !== now) || null; save(); draw(); } })),
    c.facts.length ? el('h4', { text: 'What they say about themselves' }) : null,
    c.facts.length ? items(c.facts, (f) => [f.text, el('button', { type: 'button', class: 'btn ghost small', text: 'Remove', 'aria-label': 'Remove this line', onclick: () => { c.facts = c.facts.filter((x) => x !== f); save(); draw(); } })]) : null,
    yes.length ? el('h4', { text: `You can show ${yes.length} of the ${found.length} things they ask for` }) : null,
    yes.length ? items(yes, (m) => [m.need.text, el('span', { class: 'co-you', text: m.line ? `${m.item.name}: ${m.line}` : `In your skills: ${m.skill.join(', ')}` })]) : null,
    no.length ? el('details', { class: 'story-more', open: open.has('gaps'), 'data-id': 'gaps' }, el('summary', { text: `${no.length} ${no.length === 1 ? 'thing isn’t' : 'things aren’t'} in your story` }), el('p', { class: 'hint', text: 'If you have done one of these, add a line about it to “Your story”. Answers never claim them.' }), items(no, (m) => [m.need.text])) : null,
    el('h4', { text: 'Answers' }),
    group('company', 'About them and this job', QUESTIONS.company), group('you', 'About you', QUESTIONS.you), asked.length ? group('own', 'Your questions', asked) : null,
    el('div', { class: 'field' }, el('label', { htmlFor: 'co-own', text: 'Another question' }), el('div', { class: 'story-row' }, own, ask)),
    sent ? el('details', { class: 'story-more', open: open.has('sent'), 'data-id': 'sent' }, el('summary', { text: 'See exactly what was sent last time' }), el('p', { id: 'co-sent', text: sent })) : null].filter(Boolean));
  const again = at?.id && document.getElementById(at.id);
  if (again) { again.focus({ preventScroll: true }); if (place) again.setSelectionRange(...place); }
}

export function renderCompany(context) {
  ctx = context;
  const { el } = ctx;
  const on = el('input', { type: 'checkbox', id: 'ai-on', checked: ai.on, 'aria-describedby': 'ai-on-d' });
  const who = el('select', { id: 'ai-provider' }, ...Object.entries(PROVIDERS).map(([id, p]) => el('option', { value: id, text: p.name })));
  const url = el('input', { id: 'ai-url', type: 'url', placeholder: 'http://localhost:11434/v1', autocomplete: 'off', spellcheck: false, value: ai.url });
  const key = el('input', { id: 'ai-key', type: 'password', autocomplete: 'off', spellcheck: false, value: ai.key });
  const keyMsg = el('span', { class: 'story-msg', role: 'status' });
  const models = el('select', { id: 'ai-models' });
  const urlField = el('div', { class: 'field' }, el('label', { htmlFor: 'ai-url', text: 'Address of the service' }), url);
  const modelField = el('div', { class: 'field' }, el('label', { htmlFor: 'ai-models', text: 'Model' }), models, el('span', { class: 'hint', text: 'Bigger models write better and cost more.' }));
  const note = el('p', { class: 'hint', id: 'ai-note' });
  const get = el('button', { type: 'button', class: 'btn ghost small', text: 'Get a key', onclick: () => chrome.tabs.create({ url: PROVIDERS[ai.provider].keys }) });
  const seen = el('p', { id: 'ai-preview-text' });
  const preview = el('details', { class: 'story-more', id: 'ai-preview', ontoggle: () => { if (preview.open) seen.textContent = hasBackground(getStory().ready) ? background(getStory().ready, ctx.profile()) : 'Nothing yet. Add your resume above first.'; } },
    el('summary', { text: 'See everything it gets about you' }), seen);
  const typed = {}; // keys typed for other services while this page is open
  const show = () => {
    const p = PROVIDERS[ai.provider];
    who.value = ai.provider;
    key.placeholder = p.looks;
    urlField.hidden = !!p.url;
    get.hidden = !p.keys;
    note.textContent = p.note;
    const list = ai.list.length ? ai.list : ai.model ? [{ id: ai.model, name: ai.model }] : [];
    modelField.hidden = !list.length;
    models.replaceChildren(...list.map((m) => el('option', { value: m.id, text: m.name })));
    models.value = ai.model;
  };
  // A key only ever goes to the service it was typed for
  const change = (to) => { const was = ai; typed[ai.provider] = ai.key; ai = { ...ai, provider: to, key: typed[to] || '', model: '', list: [] }; key.value = ai.key; say(keyMsg, ''); show(); leave(was); };
  const go = el('button', { type: 'button', class: 'btn', id: 'ai-check', text: 'Connect', onclick: () => busy(go, 'Connecting…', async () => {
    if (!PROVIDERS[ai.provider].url && !address(ai.url)) return say(keyMsg, 'Type the address first. It has to start with https://, unless it’s on this computer.', true);
    if (!ai.key && ai.provider !== 'custom') { key.focus(); return say(keyMsg, 'Paste your key first.', true); }
    const asked = `${ai.provider} ${ai.url} ${ai.key}`;
    if (!(await allow('', [origin(ai)]))) return say(keyMsg, `Chrome wasn’t allowed to contact ${service(ai).name}.`, true);
    try {
      const { list, model, left } = await connect(ai);
      if (asked !== `${ai.provider} ${ai.url} ${ai.key}`) return; // changed meanwhile
      ai = { ...ai, list, model };
      await saveAi();
      show();
      say(keyMsg, `Connected to ${service(ai).name}.${left == null ? '' : ` ${left} free requests left today.`}`);
    } catch (e) { say(keyMsg, e.message + '.', true); }
  }) });
  show();
  const setup = el('div', { class: 'ai-setup', hidden: !ai.on },
    el('div', { class: 'grid' },
      el('div', { class: 'field' }, el('label', { htmlFor: 'ai-provider', text: 'AI service' }), who), urlField,
      el('div', { class: 'field' }, el('label', { htmlFor: 'ai-key', text: 'Your API key' }), el('div', { class: 'story-row' }, key, go), keyMsg,
        el('span', { class: 'hint' }, 'It stays in this browser, goes only to that service, and is left out of backups. ', get)),
      modelField),
    note,
    el('p', { class: 'hint', text: 'With each request it gets the questions, what the company says about itself, and your whole background: your resume text, LinkedIn text, GitHub projects, notes and skills. LazyForm takes out your name, email, phone, street address and links first. Employers, schools and projects stay in, so you can still be recognised.' }),
    preview);
  on.addEventListener('change', async () => { ai.on = on.checked; setup.hidden = !ai.on; await saveAi(); if (ai.on && !ai.key) key.focus(); });
  who.addEventListener('change', () => { change(who.value); saveAi(); });
  url.addEventListener('input', () => {
    const was = ai;
    ai = { ...ai, url: url.value.trim(), model: '', list: [] };
    // A key that worked at one address is not for another
    if (was.model && origin(was) !== origin(ai)) { ai.key = ''; key.value = ''; leave(was); }
    say(keyMsg, ''); show(); saveAi();
  });
  key.addEventListener('input', () => {
    const v = key.value.trim();
    const theirs = detect(v);
    if (theirs && theirs !== ai.provider && ai.provider !== 'custom') { ai.key = ''; change(theirs); key.value = v; }
    ai = { ...ai, key: v, model: '', list: [] };
    say(keyMsg, '');
    show();
    saveAi();
  });
  models.addEventListener('change', () => { ai.model = models.value; saveAi(); });

  const link = el('input', { id: 'co-link', type: 'url', placeholder: 'https://…', autocomplete: 'off', spellcheck: false });
  const read = el('button', { type: 'button', class: 'btn', id: 'co-read', text: 'Read it', onclick: () => busy(read, 'Reading…', readLink) });
  link.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); read.click(); } });
  const paste = el('textarea', { id: 'co-paste', rows: 5 });
  const name = el('input', { id: 'co-name', autocomplete: 'off' });
  ui = { on, key, link, paste, name, msg: el('span', { class: 'story-msg', role: 'status' }), pick: el('div', { class: 'story-row' }), card: el('div', { id: 'co-card' }) };
  const wrap = el('div', {},
    el('div', { class: 'toggle' }, on, el('div', {}, el('label', { htmlFor: 'ai-on', text: 'Write answers with AI, using your own API key' }),
      el('p', { id: 'ai-on-d', text: 'Off by default. Works with OpenAI, Claude, Gemini, OpenRouter, Groq and others. Your key pays for it, not LazyForm. You still read each answer before it goes.' }))),
    setup,
    el('div', { class: 'field wide' }, el('label', { htmlFor: 'co-link', text: 'Job post or company website' }), el('div', { class: 'story-row' }, link, read), ui.msg),
    el('details', { class: 'story-more' }, el('summary', { text: 'The link doesn’t work? Paste the job post' }),
      el('div', { class: 'field wide' }, el('label', { htmlFor: 'co-name', text: 'Company name' }), name), el('div', { class: 'field wide' }, el('label', { htmlFor: 'co-paste', text: 'Job post' }), paste),
      el('button', { type: 'button', class: 'btn', id: 'co-use', text: 'Use this text', onclick: readPasted })),
    ui.pick, ui.card);
  draw();
  return wrap;
}
export const redrawCompany = () => { if (ui.card) draw(); };
