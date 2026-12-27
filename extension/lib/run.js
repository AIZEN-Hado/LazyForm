// Shared by the popup and the background worker.
import { grant, originOf, isSecure, covers } from './gate.js';

export const FILES = ['content/model.js', 'content/matcher.js', 'content/facts.js', 'content/filler.js'];

export class RestrictedPageError extends Error {}

export const SITE_ORIGINS = ['https://*/*'];

async function inject(tabId) {
  try {
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: FILES });
  } catch {
    // allFrames can fail on a single restricted frame; retry the top frame only
    try {
      await chrome.scripting.executeScript({ target: { tabId }, files: FILES });
    } catch (e) {
      throw new RestrictedPageError(e.message || String(e));
    }
  }
}

async function runInFrames(tabId, fnName) {
  const exec = (allFrames) =>
    chrome.scripting.executeScript({
      target: { tabId, allFrames },
      func: (name) => (window.__lazyForm ? window.__lazyForm[name]() : null),
      args: [fnName],
    });
  let res;
  try { res = await exec(true); } catch { res = await exec(false); }
  return res.map((r) => r.result).filter(Boolean);
}

// The site the user is looking at
async function siteOf(tabId) {
  const [r] = await chrome.scripting.executeScript({ target: { tabId }, func: () => location.origin });
  return originOf(r?.result);
}

// also: sites of frames inside the page that the user approved. insecure: the user said yes to a page without https
export async function fillTab(tabId, { also = [], insecure = false } = {}) {
  await inject(tabId);
  const site = await siteOf(tabId);
  if (!isSecure(site) && !insecure) return { insecure: site.replace(/^http:\/\//, '') || 'This page', fieldCount: 0, filled: [], skipped: [], others: [] };
  const mine = [site, ...also];
  await grant(tabId, mine);
  const frames = await runInFrames(tabId, 'fill');
  return {
    busy: frames.length > 0 && frames.every((f) => f.busy),
    fieldCount: frames.reduce((n, f) => n + (f.fieldCount || 0), 0),
    filled: frames.flatMap((f) => f.filled || []),
    skipped: frames.flatMap((f) => f.skipped || []),
    // Forms from other sites inside this page. They get nothing until the user says so
    others: [...new Set(frames.filter((f) => f.refused && f.fieldCount).map((f) => originOf(f.refused)))].filter((o) => o && isSecure(o) && !covers(mine, o)),
  };
}

export async function scanTab(tabId) {
  await inject(tabId);
  const frames = await runInFrames(tabId, 'scan');
  return {
    fields: frames.reduce((n, f) => n + f.fields, 0),
    recognised: frames.reduce((n, f) => n + f.recognised, 0),
  };
}

export async function captureTab(tabId) {
  await inject(tabId);
  await grant(tabId, [await siteOf(tabId)]);
  const frames = await runInFrames(tabId, 'capture');
  const seen = new Set();
  return frames.flat().filter((q) => {
    const k = q.question.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, 60);
}
