/*
 * Decides which page may receive the user's details. Used by the background worker and the popup only.
 * A page never reads LazyForm's storage: it asks the worker, and the worker answers when
 *  - the user pressed Fill in that tab in the last two minutes, or auto-apply is on in it, and
 *  - the asking frame belongs to the site the user is on, a known job platform, or a site they approved.
 */
import { isAts } from './sites.js';

const GRANT_MS = 2 * 60 * 1000;
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export const originOf = (url) => { try { const { origin } = new URL(url); return /^https?:/.test(origin) ? origin : ''; } catch { return ''; } };
// Over plain http, anyone on the same network can read or change the page
export const isSecure = (origin) => /^https:\/\//.test(origin) || LOCAL.test(origin);
export const isPlatform = (origin) => /^https:\/\/[^:]+$/.test(origin) && isAts(new URL(origin).hostname);
export const covers = (origins, origin) => !!origin && ((origins || []).includes(origin) || isPlatform(origin));

// Frames say where they are through Chrome, not by themselves. A sandboxed frame is "null" and gets nothing
export const senderOrigin = (sender) => (sender.origin === undefined ? originOf(sender.url) : originOf(sender.origin));

const key = (tabId) => 'grant:' + tabId;
export const grant = (tabId, origins) => chrome.storage.session.set({ [key(tabId)]: { origins: origins.filter(Boolean), until: Date.now() + GRANT_MS } });
export const forget = (tabId) => chrome.storage.session.remove([key(tabId), 'asked:' + tabId]);
export async function granted(tabId, origin) {
  const g = (await chrome.storage.session.get(key(tabId)))[key(tabId)];
  return !!g && Date.now() < g.until && covers(g.origins, origin);
}

// A page can add questions for as long as it likes, and each one costs the user's AI credit
const HOUR = 60 * 60 * 1000;
const PER_TAB = 40;
const PER_HOUR = 200;
let line = Promise.resolve();
export const spend = (tabId, wanted) => (line = line.then(async () => {
  const mine = 'asked:' + tabId;
  const got = await chrome.storage.session.get([mine, 'asked']);
  const fresh = (l) => (Array.isArray(l) ? l : []).filter((x) => Date.now() - x.at < HOUR);
  const tab = fresh(got[mine]);
  const all = fresh(got.asked);
  const sum = (l) => l.reduce((n, x) => n + x.n, 0);
  const n = Math.max(0, Math.min(wanted, PER_TAB - sum(tab), PER_HOUR - sum(all)));
  if (n) await chrome.storage.session.set({ [mine]: [...tab, { at: Date.now(), n }], asked: [...all, { at: Date.now(), n }] });
  return n;
}).catch(() => 0));
