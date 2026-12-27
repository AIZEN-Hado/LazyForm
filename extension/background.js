import { draft, wantsHuman } from './story/write.js';
import { readPage, readCompany, brief, nameOf, siteOf, prepared, ownCompany } from './story/company.js';
import { route, write } from './story/ai.js';
import { aiSettings, ready } from './lib/providers.js';
import { fillTab, FILES, SITE_ORIGINS } from './lib/run.js';
import { covers, granted, forget, isSecure, originOf, senderOrigin, spend } from './lib/gate.js';

// Only LazyForm's own pages may open its storage. Without this, so could code running inside any page it fills
chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });

// Auto-apply mode keeps working on the known job platforms (lib/sites.js) and on the site where it was started;
// any other site asks first.
const MAX_STEPS = 60; // most steps auto-apply will leave by itself in one session
const IDLE_LIMIT_MS = 3 * 60 * 60 * 1000; // a session ends after 3 hours without activity

// ------------------------------------------------------------------ session state
// Serialise read-modify-write of session state (several frames report at once)
let lock = Promise.resolve();
const withLock = (fn) => (lock = lock.then(fn, fn));

async function getSessions() {
  const { sessions = {} } = await chrome.storage.session.get('sessions');
  return sessions;
}
async function saveSessions(sessions) {
  await chrome.storage.session.set({ sessions });
}
const totalsOf = (s) => ({ filled: s.filled, needs: Object.values(s.needs || {}).reduce((a, b) => a + b, 0) });

// ON while filling, ? when the tab moved to a site the user hasn't approved
async function setBadge(tabId, s) {
  try {
    const here = s && covers(s.origins, originOf((await chrome.tabs.get(tabId)).url));
    await chrome.action.setBadgeBackgroundColor({ tabId, color: here || !s ? '#16a34a' : '#b45309' });
    await chrome.action.setBadgeText({ tabId, text: here ? 'ON' : s ? '?' : '' });
  } catch {}
}

const isIdle = (s) => Date.now() - (s.last || s.started) > IDLE_LIMIT_MS;
// May this frame have the user's details?
async function mayFill(sender) {
  const origin = senderOrigin(sender);
  if (!sender.tab || !origin) return false;
  const s = (await getSessions())[sender.tab.id];
  if (s && !isIdle(s) && isSecure(origin) && covers(s.origins, origin)) return true;
  return granted(sender.tab.id, origin);
}

async function injectSession(tabId, session) {
  try {
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: [...FILES, 'content/session.js'] });
  } catch {
    try { await chrome.scripting.executeScript({ target: { tabId }, files: [...FILES, 'content/session.js'] }); }
    catch { return false; } // restricted page (chrome://, Web Store) — try again on the next page
  }
  const cfg = { totals: totalsOf(session), advanced: session.advanced || [] };
  try {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: (c) => { window.__lazyFormSession?.start(c); }, // not waited for: it asks this worker a question first
      args: [cfg],
    });
  } catch {}
  setBadge(tabId, session);
  return true;
}

export async function startSession(tabId) {
  if (!(await chrome.permissions.contains({ origins: SITE_ORIGINS }))) return { ok: false, needsPermission: true };
  const tab = await chrome.tabs.get(tabId);
  const origin = originOf(tab.url);
  if (!origin) return { ok: false, restricted: true };
  if (!isSecure(origin)) return { ok: false, insecure: new URL(origin).host };
  const sessions = await getSessions();
  const session = sessions[tabId] || { origins: [], filled: 0, needs: {}, started: Date.now() };
  if (!session.origins.includes(origin)) session.origins.push(origin);
  session.last = Date.now();
  sessions[tabId] = session;
  await saveSessions(sessions);
  const ok = await injectSession(tabId, session);
  return { ok, restricted: !ok };
}

export async function stopSession(tabId) {
  const sessions = await getSessions();
  if (!sessions[tabId]) return;
  delete sessions[tabId];
  await saveSessions(sessions);
  try { await chrome.tabs.sendMessage(tabId, { type: 'session:stop' }); } catch {}
  setBadge(tabId, false);
}

async function stopAll() {
  // Cleared in one write: stopping tabs one by one, each saving its own copy of the list, left some behind
  const ids = Object.keys(await getSessions()).map(Number);
  await saveSessions({});
  await Promise.all(ids.map(async (id) => {
    try { await chrome.tabs.sendMessage(id, { type: 'session:stop' }); } catch {}
    setBadge(id, false);
  }));
}

// ------------------------------------------------------------------ follow the tab
chrome.tabs.onUpdated.addListener((tabId, info) => withLock(async () => {
  if (info.status !== 'complete' && !info.url) return;
  const sessions = await getSessions();
  const s = sessions[tabId];
  if (!s) return;
  if (isIdle(s)) return stopSession(tabId);
  if (info.url) { s.needs = {}; await saveSessions(sessions); }
  if (info.status === 'complete') injectSession(tabId, s);
}));

chrome.tabs.onRemoved.addListener((tabId) => withLock(async () => {
  const sessions = await getSessions();
  if (sessions[tabId]) { delete sessions[tabId]; await saveSessions(sessions); }
  await forget(tabId);
}));

// What a page needs to be filled. This is the only way a page gets any of it
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || msg.type !== 'page:data' || !sender.tab) return;
  (async () => {
    if (!(await mayFill(sender))) return null;
    const { profile = {}, settings = {}, resume = null } = await chrome.storage.local.get(msg.resume ? ['resume'] : ['profile', 'settings']);
    return msg.resume ? { resume } : { profile, settings };
  })().then(reply, () => reply(null));
  return true;
});

// Long questions: the page sends the wording, this worker answers from the user's story.
//  story:draft  at once, on this computer
//  story:write  a better version from the AI service the user connected, only if they switched that on
// Only our own content scripts can send these; a website cannot.
async function companyFor(page, url) {
  const post = readPage(String(page?.html || '').slice(0, 300000), url);
  const name = nameOf(post) || String(page?.company || '').slice(0, 60);
  const { companies = {} } = await chrome.storage.local.get('companies');
  const known = ownCompany(companies, name);
  const now = brief([post], { name });
  if (known) return { company: known.name, title: now.title || known.title, facts: known.facts.length ? known.facts : now.facts, needs: now.needs.length ? now.needs : known.needs };
  const site = siteOf(post, name);
  let pages = [];
  if (site && (await chrome.permissions.contains({ origins: [site + '*'] }))) {
    const id = 'site:' + site;
    const had = (await chrome.storage.session.get(id))[id];
    if (had) return { company: now.name, title: now.title, needs: now.needs, facts: now.facts.concat(had).slice(0, 10) };
    try { pages = await readCompany(site); } catch {}
    await chrome.storage.session.set({ [id]: brief(pages, { name }).facts });
  }
  const all = brief([post, ...pages], { name });
  return { company: all.name, title: now.title, facts: all.facts, needs: now.needs };
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !['story:draft', 'story:write'].includes(msg.type) || !sender.tab) return;
  (async () => {
    if (!(await mayFill(sender))) return null;
    const { story, ai: stored, companies, profile } = await chrome.storage.local.get(['story', 'ai', 'companies', 'profile']);
    const ai = aiSettings(stored);
    const list = (Array.isArray(msg.questions) ? msg.questions.slice(0, 40) : []).map((q) => ({ text: String(q.text || '').slice(0, 2000), max: Number(q.max) || 0 }));
    const company = String(msg.company || '').slice(0, 80);
    if (msg.type === 'story:draft') {
      const context = { company, job: String(msg.job || '').slice(0, 6000) };
      return {
        drafts: list.map((q) => {
          const mine = prepared(companies, company, q.text);
          if (mine && !wantsHuman(q.text) && (!(q.max > 0) || mine.text.length <= q.max)) return { text: mine.text, source: `your ${mine.company} answers`, own: true, prepared: true };
          return draft(q.text, story?.ready, { ...context, maxLength: q.max });
        }),
        // Which of them the AI service will be asked about
        more: ready(ai) ? list.map((q) => !prepared(companies, company, q.text) && route(q.text, story?.ready, { ...context, skills: profile?.skills, maxLength: q.max, facts: [1] }).send) : [],
      };
    }
    if (!ready(ai)) return null;
    const context = await companyFor({ html: msg.html, company }, sender.url);
    const room = await spend(sender.tab.id, Math.min(list.length, 15));
    if (!room) throw new Error('LazyForm has asked your AI service about many questions in this tab, so it stopped for an hour to protect your credit');
    return { answers: await write(list.slice(0, room), story?.ready, context, ai, profile) };
  })().then(reply, (e) => reply({ error: e.message }));
  return true;
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || ['page:data', 'story:draft', 'story:write'].includes(msg.type)) return;
  withLock(async () => {
    // From the popup / settings (our own extension pages)
    if (sender.url && sender.url.startsWith(chrome.runtime.getURL(''))) {
      if (msg.type === 'popup:start') { await chrome.storage.session.remove('pendingStart'); return reply(await startSession(msg.tabId)); }
      if (msg.type === 'popup:pendingStart') {
        await chrome.storage.session.set({ pendingStart: { tabId: msg.tabId, at: Date.now() } });
        return reply({ ok: true });
      }
      if (msg.type === 'popup:stop') { await stopSession(msg.tabId); return reply({ ok: true }); }
      if (msg.type === 'popup:status') {
        const s = (await getSessions())[msg.tabId];
        if (!s) return reply({ active: false });
        const origin = originOf((await chrome.tabs.get(msg.tabId).catch(() => ({}))).url);
        return reply({ active: true, ...totalsOf(s), ...(origin && !covers(s.origins, origin) ? { paused: new URL(origin).host, insecure: !isSecure(origin) } : {}) });
      }
      if (msg.type === 'popup:reset') { // "Delete all my data"
        await stopAll();
        await chrome.storage.session.clear();
        await dropAccess(true);
        return reply({ ok: true });
      }
      return reply(null);
    }
    // From session.js inside the session tab
    const tabId = sender.tab.id;
    const sessions = await getSessions();
    const s = sessions[tabId];
    if (!s) return reply(null);
    if (msg.type === 'session:stop' && sender.frameId === 0) { await stopSession(tabId); return reply({ ok: true }); }
    if (msg.type === 'session:here') return reply({ ok: await mayFill(sender), insecure: !isSecure(senderOrigin(sender)) });
    if (!(await mayFill(sender))) return reply(null);
    if (msg.type === 'session:next') { // a frame is about to press Next: the bar in the top frame shows it
      const ms = Math.max(0, Math.min(15000, Number(msg.ms) || 0));
      try { await chrome.tabs.sendMessage(tabId, { type: 'session:next', ms }, { frameId: 0 }); } catch {}
      return reply({ ok: true });
    }
    if (msg.type === 'session:stay' && sender.frameId === 0) {
      try { await chrome.tabs.sendMessage(tabId, { type: 'session:stay' }); } catch {}
      return reply({ ok: true });
    }
    if (msg.type === 'session:advance' || msg.type === 'session:left') {
      // Each step is left once, so going Back never bounces the user forward again
      s.advanced = s.advanced || [];
      const id = String(msg.id || '').slice(0, 16);
      if (!id || s.advanced.includes(id) || s.advanced.length >= MAX_STEPS) return reply({ ok: false });
      s.advanced.push(id);
      s.last = Date.now();
      await saveSessions(sessions);
      return reply({ ok: true });
    }
    if (msg.type === 'session:filled') {
      s.filled += Math.max(0, Math.min(500, Number(msg.filled) || 0));
      s.needs = s.needs || {};
      s.needs[sender.frameId] = Math.max(0, Math.min(500, Number(msg.needs) || 0));
      if (msg.filled) s.last = Date.now();
      await saveSessions(sessions);
      try { await chrome.tabs.sendMessage(tabId, { type: 'session:totals', totals: totalsOf(s) }, { frameId: 0 }); } catch {}
      return reply({ ok: true });
    }
    reply(null);
  });
  return true;
});

// ------------------------------------------------------------------ lifecycle
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === 'install') {
    const { profile } = await chrome.storage.local.get('profile');
    if (!profile) chrome.runtime.openOptionsPage();
  }
  if (reason === 'update') await dropAccess(false); // up to 1.6 LazyForm also asked for sites without https
  // v1.0 registered an always-on page script; v1.1 no longer uses it
  try { await chrome.scripting.unregisterContentScripts({ ids: ['lazyform-detector'] }); } catch {}
  const { settings } = await chrome.storage.local.get('settings');
  if (settings && 'autoDetect' in settings) {
    delete settings.autoDetect;
    await chrome.storage.local.set({ settings });
  }
});

// Removing the site permission ends every session. Giving back access to a single site doesn't
chrome.permissions.onRemoved.addListener(() => withLock(async () => { if (!(await chrome.permissions.contains({ origins: SITE_ORIGINS }))) await stopAll(); }));
// Gives back site access. all: everything the user ever allowed
async function dropAccess(all) {
  const { origins = [] } = await chrome.permissions.getAll();
  for (const o of origins) if (all || /^http:\/\/\*/.test(o)) await chrome.permissions.remove({ origins: [o] }).catch(() => {});
}
// Permission just granted from the popup's "Start auto-apply" (the popup may have closed)
chrome.permissions.onAdded.addListener(async () => {
  const { pendingStart } = await chrome.storage.session.get('pendingStart');
  await chrome.storage.session.remove('pendingStart');
  if (pendingStart && Date.now() - pendingStart.at < 120000) withLock(() => startSession(pendingStart.tabId));
});

async function flash(tabId, text, color) {
  try {
    await chrome.action.setBadgeBackgroundColor({ tabId, color });
    await chrome.action.setBadgeText({ tabId, text });
    setTimeout(async () => {
      setBadge(tabId, (await getSessions())[tabId]);
    }, 5000);
  } catch {}
}

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (!tab?.id) return;
  if (command === 'fill-form') {
    try {
      const res = await fillTab(tab.id);
      await (res.insecure ? flash(tab.id, '!', '#b91c1c') : flash(tab.id, String(res.filled.length), '#16a34a'));
    } catch {
      await flash(tab.id, '!', '#b91c1c');
    }
  }
  if (command === 'toggle-auto') {
    // Always means off while a session runs, also on a new site: approving one is only in the popup
    if ((await getSessions())[tab.id]) return withLock(() => stopSession(tab.id));
    const res = await startSession(tab.id);
    if (res.needsPermission) chrome.runtime.openOptionsPage();
    else if (!res.ok) flash(tab.id, '!', '#b91c1c');
  }
});
