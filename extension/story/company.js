/*
 * Reads what a job page and a company's website say, and matches it to the user's story.
 *  readPage()  one page of HTML → name, sentences, links
 *  brief()     → { name, facts: what the company does, needs: what the job asks for }
 *  match()     → for each need, the user's closest line, or a gap
 * Works on text, not on a live page, so it also runs in the background worker. Everything read here is
 * other people's text: it is used as information and never followed as instructions.
 */
import { get } from '../lib/web.js';
import { companyUrl, isAts, isBoard } from '../lib/sites.js';
import { EXACT_RE } from './write.js';
import { askKind, contentWords, stem, meaning, alike, normalise } from './net.js';

const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…', bull: '•', middot: '·' };
const decode = (s) => s.replace(/&(#x?[\da-f]+|\w+);/gi, (m, e) => {
  if (e[0] !== '#') return ENTITY[e.toLowerCase()] ?? m;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return n > 31 && n < 0x110000 ? String.fromCodePoint(n) : ' ';
});
const clean = (s) => decode(String(s || '').replace(/<[^<>]*>/g, ' ')).replace(/[\u200b\u00ad\ufeff]/g, '').replace(/\p{Extended_Pictographic}|\ufe0f/gu, '').replace(/\s+/g, ' ').replace(/ ([.,;:!?])/g, '$1').trim();

// ------------------------------------------------------------------ one page
/*
 * Pages come from anyone. One full of half-open tags could keep a plain search busy for minutes, so the
 * blocks that aren't text are cut out in a single pass: when a tag is never closed, it isn't looked for again.
 */
function blocks(s, tags) { // → [{ from, to, tag, attrs, body }]
  const open = new RegExp(`<(${tags})\\b([^<>]*)>`, 'gi');
  const never = new Set();
  const out = [];
  for (let m = open.exec(s); m; m = open.exec(s)) {
    const tag = m[1].toLowerCase();
    if (never.has(tag)) continue;
    const close = new RegExp(`</${tag}\\s{0,9}>`, 'gi');
    close.lastIndex = open.lastIndex;
    const end = close.exec(s);
    if (!end) { never.add(tag); continue; }
    out.push({ from: m.index, to: close.lastIndex, tag, attrs: m[2], body: s.slice(open.lastIndex, end.index) });
    open.lastIndex = close.lastIndex;
  }
  return out;
}
function without(s, tags) {
  let out = '';
  let at = 0;
  for (const b of blocks(s, tags)) { out += s.slice(at, b.from) + '\n'; at = b.to; }
  return out + s.slice(at);
}
export function noComments(s, open = '<!--', close = '-->') {
  let out = '';
  let at = 0;
  for (let a = s.indexOf(open); a >= 0; a = s.indexOf(open, at)) {
    const b = s.indexOf(close, a + open.length);
    if (b < 0) break;
    out += s.slice(at, a) + ' ';
    at = b + close.length;
  }
  return out + s.slice(at);
}

// → [{ h: heading?, li: bullet?, t: text }]
export function lines(html) {
  const s = without(noComments(String(html || '')), 'script|style|noscript|svg|template|nav|footer|select|button|textarea|iframe')
    .replace(/\s+/g, ' ')
    .replace(/<h[1-6]\b[^<>]*>/gi, '\n\u0001').replace(/<\/h[1-6]>/gi, '\n')
    .replace(/<li\b[^<>]*>/gi, '\n\u0002')
    // A paragraph that is only bold text is a heading too: many job posts are written that way
    .replace(/<(p|div)\b[^<>]*>\s?<(strong|b)\b[^<>]*>([^<]{2,80})<\/\2>\s*(<br\s*\/?>)?\s*<\/\1>/gi, '\n\u0001$3\n')
    .replace(/<\/?(p|div|section|article|header|main|aside|ul|ol|li|br|hr|table|tr|td|th|dl|dt|dd|blockquote|figure|figcaption|form|label|title)\b[^<>]*>/gi, '\n');
  const out = [];
  const seen = new Set();
  for (const raw of s.split('\n')) {
    const h = raw.includes('\u0001');
    const li = raw.includes('\u0002');
    const t = clean(raw.replace(/[\u0001\u0002]/g, ' ')).replace(/^([•▪●◦·*–—-]|\/\/)\s+/, '');
    if (t.length < 2 || seen.has(t)) continue;
    seen.add(t);
    out.push({ h, li: li || /^\s*[•▪●◦]\s/.test(decode(raw)), t });
  }
  return out;
}

const attr = (tag, name) => { const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')); return m ? decode(m[2] ?? m[3] ?? m[4] ?? '') : ''; };

function structured(html) {
  const found = { job: null, org: null };
  const walk = (n, depth = 0) => {
    if (!n || typeof n !== 'object' || depth > 6) return;
    if (Array.isArray(n)) return n.forEach((x) => walk(x, depth + 1));
    const type = [n['@type']].flat().join(' ');
    if (/\bJobPosting\b/.test(type)) found.job = found.job || n;
    else if (/\b(Organization|Corporation|LocalBusiness)\b/.test(type) && n.name) found.org = found.org || n;
    walk(n['@graph'], depth + 1);
  };
  for (const { attrs, body } of blocks(html, 'script')) if (/application\/ld\+json/i.test(attrs)) { try { walk(JSON.parse(body)); } catch {} }
  return found;
}

export function readPage(source, url = '') {
  const html = String(source || '');
  const { job, org } = structured(html);
  const metas = {};
  for (const [tag] of html.matchAll(/<meta\b[^<>]{0,4000}>/gi)) { const k = (attr(tag, 'name') || attr(tag, 'property')).toLowerCase(); if (k && !metas[k]) metas[k] = clean(attr(tag, 'content')); }
  const links = [];
  for (const { attrs: tag, body: text } of blocks(html, 'a')) {
    if (links.length > 400) break;
    try { links.push({ url: new URL(attr(tag.slice(0, 4000), 'href'), url || undefined).href, text: clean(text.slice(0, 2000)).slice(0, 80) }); } catch {}
  }
  return {
    url, job, org, links, site: (metas['og:site_name'] || '').slice(0, 200), about: (metas.description || metas['og:description'] || '').slice(0, 2000),
    title: clean((blocks(html, 'title')[0]?.body || '').slice(0, 1000)).slice(0, 300), lines: lines(html),
  };
}

// ------------------------------------------------------------------ who is it?
const tidyName = (s) => clean(s).replace(/^about (?=[A-Z])/, '').replace(/,? (inc|llc|ltd|limited|gmbh|pvt|private limited|corp|corporation|plc)\.?$/i, '').replace(/\s*(careers?|jobs|job board)$/i, '').trim().slice(0, 60);
function hostName(url) {
  try { const h = new URL(url).hostname; const w = isAts(h) ? '' : h.split('.').slice(-2, -1)[0] || ''; return w[0].toUpperCase() + w.slice(1); } catch { return ''; }
}
export function nameOf(page) {
  const org = page.job?.hiringOrganization;
  const title = page.title || '';
  return tidyName((typeof org === 'string' ? org : org?.name)
    || (page.url && isAts(new URL(page.url).hostname) ? (title.match(/\b(?:at|@) ([^|–—]+?)\s*(?:$|[|–—])/) || title.match(/^([^|–—-]+?) - /) || [])[1] : '')
    || page.org?.name || page.site
    || (title.match(/\bat ([A-Z][\w&.' ]{1,40}?)(?:\s[|–—-]|$)/) || [])[1]
    || title.replace(/^about (?=[A-Z])/, '').split(/\s[|–—-]\s|: /).filter((p) => p.length < 40 && !/^(home|about( us)?|careers?|our (company|story)|jobs)\b/i.test(p)).sort((a, b) => a.length - b.length)[0]
    || hostName(page.url));
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
// The company's own website, when a job page gives it away
export function siteOf(page, name) {
  const own = (u) => { const ok = companyUrl(u); if (!ok) return ''; const h = new URL(ok).hostname; return isAts(h) || isBoard(h) ? '' : 'https://' + h.replace(/^(careers?|jobs|apply|work|join|hiring|boards)\./i, '') + '/'; };
  const org = page.job?.hiringOrganization || page.org || {};
  for (const u of [org.sameAs, org.url].flat()) if (u && own(u)) return own(u);
  if (page.url && own(page.url)) return own(page.url);
  const key = slug(name || '');
  if (key.length < 3) return '';
  const hit = page.links.find((l) => { const o = own(l.url); return o && slug(new URL(o).hostname.replace(/^www\./, '').split('.').slice(0, -1).join('')).includes(key); });
  return hit ? own(hit.url) : '';
}

// ------------------------------------------------------------------ what do they do?
const JUNK = /\b(cookies?|privacy|copyright|all rights reserved|equal (opportunity|employment)|e-?verify|accommodations?|discriminat\w*|protected veteran|disabilit\w+|gender identity|background checks?|criminal|salary|compensation|pay range|base pay|benefits?|insurance|401|vacation|paid time off|pto|parental leave|perks|equity|stock options|visa|sponsorship|recruiters?|agenc(y|ies)|applicants?|candidates?|apply|applications?|interview\w*|sign up|log in|subscribe|newsletter|learn (more|about)|read more|generally available|meet our|lunch\w*|gym|click|submit|résumé|resumes?|cv|scam|phishing|fraud\w*)\b|©|\?$/i;
const PEOPLE = /\b(you|your|you'll|you’ll|you're|you’re|ideal|we're looking|we’re looking|we are looking|hiring|join (us|our)|years of|reports? to|this role|the role)\b/i;
function factScore(t, name) {
  const s = t.replace(/’/g, "'");
  const n = name ? name.toLowerCase().split(' ')[0] : '';
  const about = n && s.toLowerCase().startsWith(n);
  if (/\b(helps?|helping|helped|gives?|lets?|allow\w*|enabled?|for|saved?) us\b/i.test(s)) return 0; // a customer's quote
  let score = 0;
  if (about && /^\S+( \S+){0,3} (is|are|was|has|helps?|makes?|builds?|provides?|offers?|gives?|lets?|powers?|brings?|enables?|started|runs?)\b/i.test(s)) score += 4;
  else if (/^(at \S+( \S+)?, )?(we|we're|we've|our \w+|the company)('re| are| have| is| was)? ?(an? |the |building|making|helping|creating|build|make|help|provide|offer|create|design|develop|connect|deliver|serve|believe|exist|started|founded)/i.test(s)) score += 3;
  if (/\b(our|the|its|whose) (mission|vision|purpose|goal)\b|\bmission is\b/i.test(s)) score += 3;
  if (/\b(founded|started|since) (in )?(19|20)\d\d\b/i.test(s)) score += 1;
  if (/\b(customers?|users?|people|companies|businesses|teams|students|learners|developers|patients|families|teachers|investors|traders)\b/i.test(s)) score += 1;
  if (/\d|\bmillions?\b|\bbillions?\b/.test(s)) score += 0.5;
  if (n && s.toLowerCase().includes(n)) score += 0.5;
  return score;
}
const sentences = (t) => t.split(/(?<=[.!])\s+(?=[A-Z“"])/).map((x) => x.trim());

function factsFrom(page, name, limit) {
  const all = [];
  const add = (t, bonus = 0) => sentences(t).forEach((s) => {
    if (s.length < 35 || s.length > 320 || JUNK.test(s) || PEOPLE.test(s) || !/ /.test(s)) return;
    const score = factScore(s, name) + bonus;
    if (score >= 2.5) all.push({ t: s, score: score - all.length * 0.02 });
  });
  if (page.about) add(page.about, 2);
  const text = page.job?.description ? lines(/&lt;\w/.test(page.job.description) ? decode(page.job.description) : page.job.description) : [];
  [...text, ...page.lines].forEach((l) => { if (!l.h || (l.t.length > 50 && /[.!]$/.test(l.t))) add(l.t); });
  const seen = [];
  return all.sort((a, b) => b.score - a.score).filter(({ t }) => {
    const w = new Set(contentWords(t).map(stem));
    if (seen.some((o) => [...w].filter((x) => o.has(x)).length / Math.max(1, Math.min(w.size, o.size)) > 0.6)) return false;
    return seen.push(w);
  }).slice(0, limit).map((f) => ({ text: f.t, from: page.url }));
}

// ------------------------------------------------------------------ what does the job ask for?
const WANT = /\b(require\w*|qualifications?|must[- ]haves?|you (have|bring|are|should have|might have|may have)|you['’]ll (bring|need|have)|what you need|who you are|skills?|experience|looking for|about you|nice to have|preferred|bonus|ideal|good fit|great fit|minimum|you might thrive)\b/i;
const DUTY = /\b(responsibilit\w*|you['’]ll do|you will|you['’]ll|will do|duties|the role|the work|day[- ]to[- ]day|your impact|what you do|in this role|the job|key tasks)\b/i;
const OFFER = /\b(benefits?|perks|we offer|what we offer|compensation|salary|pay|why join|equal|diversity|inclusion|how to apply|interview|process|life at|legal|privacy|accommodations?|additional information|location|cookies?)\b/i;
function needsFrom(page) {
  const desc = page.job?.description ? lines(/&lt;\w/.test(page.job.description) ? decode(page.job.description) : page.job.description) : page.lines;
  const out = [];
  let part = '';
  for (const l of desc) {
    const lead = l.h || (/:$/.test(l.t) && l.t.length < 90) || (!l.li && l.t.length < 45 && (WANT.test(l.t) || DUTY.test(l.t)) && !/\.$/.test(l.t));
    if (lead) { part = OFFER.test(l.t) ? 'offer' : WANT.test(l.t) ? 'want' : DUTY.test(l.t) ? 'duty' : l.h ? '' : part; continue; }
    if (!l.li || !part || part === 'offer' || l.t.length < 12 || l.t.length > 320 || JUNK.test(l.t)) continue;
    out.push({ text: l.t.slice(0, 240), must: part === 'want' });
  }
  // Requirements first, but keep some of the day-to-day work
  return [...out.filter((n) => n.must).slice(0, 10), ...out.filter((n) => !n.must).slice(0, 6)];
}

// "Khanacademy", from the address, is written "Khan Academy" on the page
function spelled(name, pages) {
  if (!/^[A-Z][a-z0-9]+$/.test(name)) return name;
  const re = new RegExp('\\b' + name.split('').join(' ?') + '\\b', 'gi');
  const hits = {};
  for (const m of pages.flatMap((p) => [p.about, p.title, ...p.lines.slice(0, 200).map((l) => l.t)]).join(' \n ').match(re) || []) if (/^[A-Z]/.test(m) && m !== m.toUpperCase()) hits[m] = (hits[m] || 0) + 1;
  return Object.keys(hits).sort((a, b) => hits[b] - hits[a])[0] || name;
}

export function brief(pages, given = {}) {
  const list = pages.filter(Boolean);
  const name = tidyName(given.name) || spelled(list.map(nameOf).find(Boolean) || '', list);
  const facts = [];
  for (const p of list) for (const f of factsFrom(p, name, 6)) if (!facts.some((x) => x.text === f.text)) facts.push(f);
  const post = list.find((p) => p.job) || list[0];
  const title = clean(given.title || list.find((p) => p.job)?.job.title || '').slice(0, 90);
  return { name, title, facts: facts.slice(0, 10), needs: post ? needsFrom(post) : [] };
}

// ------------------------------------------------------------------ opening the pages
const ABOUT = [/\/(about([-_]us)?|who-we-are|our-story|company)\/?$/i, /\b(about|mission|who-we-are|our-story|what-we-do)\b/i, /\b(company|values|product|platform)\b/i];
// The front page and up to two pages that say who they are
export async function readCompany(url, { depth = 2 } = {}) {
  const home = readPage(await get(url, { site: true, max: 6000000 }), url);
  const host = new URL(url).hostname.replace(/^www\./, '');
  const more = [];
  for (const re of ABOUT) for (const l of home.links) {
    if (more.length >= depth) break;
    const u = companyUrl(l.url);
    if (!u) continue;
    const x = new URL(u);
    if (x.hostname.replace(/^www\./, '') === host && x.pathname.length > 1 && x.pathname.split('/').length < 5 && re.test(x.pathname) && !more.includes(x.origin + x.pathname)) more.push(x.origin + x.pathname);
  }
  const rest = await Promise.all(more.map((u) => get(u, { site: true, max: 6000000 }).then((h) => readPage(h, u), () => null)));
  return [home, ...rest].filter(Boolean);
}

// ------------------------------------------------------------------ does the user match?
export const MATCH = 0.5; // measured in ml/company_eval.mjs
const names = (text, word) => new RegExp(`(^|[^\\w+#])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\w+#])`, 'i').test(text);
export function match(needs, items, skills = '') {
  const pool = (items || []).filter((i) => i.on !== false).flatMap((item) => (item.lines || []).map((raw) => ({ raw, item })));
  const known = String(skills).split(/[,;\n|]+/).map((s) => s.trim()).filter((s) => s.length > 1 || /^[cr]$/i.test(s));
  pool.forEach((l) => { const w = contentWords([l.raw, l.item.role, l.item.tech].join(' ')); l.words = new Set(w.map(stem)); l.m = meaning(contentWords(l.raw).join(' ')); });
  return (needs || []).map((need) => {
    const w = contentWords(need.text).filter((x) => !COMMON_WORDS.has(x));
    const words = w.map(stem);
    const m = meaning(w.join(' '));
    const best = pool.map((l) => ({ l, score: alike(m, l.m) + 0.14 * Math.min(3, words.filter((x) => l.words.has(x)).length) })).sort((a, b) => b.score - a.score)[0];
    const skill = known.filter((k) => names(need.text, k));
    // A tool named in the job post and listed under a project: "C++"
    const tool = (items || []).find((i) => i.on !== false && String(i.tech || '').split(/[,;\s]+/).some((k) => k.length > 1 && names(need.text, k)));
    if (tool && !(best?.score >= MATCH)) return { need, line: tool.lines?.[0] || '', item: tool, score: MATCH, skill };
    if (best && best.score >= MATCH) return { need, line: best.l.raw, item: best.l.item, score: best.score, skill };
    return { need, line: '', item: null, score: best?.score || 0, skill };
  });
}
export const COMMON_WORDS = new Set('experience experienced strong ability skills knowledge understanding excellent good great proven years year plus including related field equivalent similar etc other across able working preferred ideally familiarity familiar proficiency proficient degree bachelor bachelors master high environment'.split(' '));

// ------------------------------------------------------------------ pasted job posts and companies the user prepared
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
export const fromText = (text) => readPage(String(text || '').split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => (/^[•▪●◦·*–—-]\s*\S/.test(l) ? `<li>${esc(l.replace(/^[•▪●◦·*–—-]\s*/, ''))}</li>`
  : l.length < 60 && !/[.,;]$/.test(l) ? `<h3>${esc(l)}</h3>` : `<p>${esc(l)}</p>`)).join('\n'));

export const companyKey = (name) => slug(tidyName(name || ''));
// Not companies[key]: for a company called “Constructor” that finds a part of JavaScript itself
export const ownCompany = (companies, name) => (companies && Object.hasOwn(companies, companyKey(name)) ? companies[companyKey(name)] : undefined);
// An answer the user already has for this company, from the setup page
export function prepared(companies, name, question) {
  const c = ownCompany(companies, name);
  if (!c?.answers || EXACT_RE.test(question)) return null;
  const hit = Object.entries(c.answers).find(([q, a]) => a.text && normalise(q) === normalise(question));
  if (hit) return { text: hit[1].text, company: c.name };
  const kind = askKind(question).kind;
  if (!['why', 'strengths'].includes(kind)) return null;
  const near = Object.entries(c.answers).filter(([q, a]) => a.text && a.edited && askKind(q).kind === kind);
  return near.length ? { text: near[0][1].text, company: c.name } : null;
}
