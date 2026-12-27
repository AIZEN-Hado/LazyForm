/*
 * Reads the user's own material: the resume file they saved, their public GitHub projects,
 * and websites they linked. Runs only in the setup page, and only when a button is pressed.
 * Nothing from the profile is sent with these requests.
 */
import { startsLikeBullet } from './write.js';
import { get } from '../lib/web.js';
import { noComments } from './company.js';

const clean = (s) => String(s || '').replace(/[\u200b\u00ad]/g, '').replace(/\s+/g, ' ').trim();

// ------------------------------------------------------------------ files
async function pdfText(data) {
  const pdf = await import('../vendor/pdf.min.mjs');
  pdf.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('vendor/pdf.worker.min.mjs');
  const doc = await pdf.getDocument({ data, useWasm: false, useWorkerFetch: false, disableFontFace: true, useSystemFonts: false }).promise;
  const lines = [];
  const links = [];
  for (let n = 1; n <= Math.min(doc.numPages, 10); n++) {
    const page = await doc.getPage(n);
    let line = '';
    let y = null;
    let end = 0;
    for (const it of (await page.getTextContent()).items) {
      if (it.str === undefined) continue;
      const [, , , , x, top] = it.transform;
      if (y !== null && Math.abs(top - y) > 3 && it.str.trim()) { lines.push(line); line = ''; }
      else if (line && it.str && x - end > 14) line += '   '; // a wide gap: a date or place set on the right
      line += it.str;
      if (it.str.trim()) { y = top; end = x + it.width; }
      if (it.hasEOL) { lines.push(line); line = ''; y = null; }
    }
    lines.push(line, '');
    (await page.getAnnotations()).forEach((a) => { if (a.url) links.push(a.url); });
  }
  await doc.loadingTask.destroy();
  return { text: lines.join('\n'), links };
}

// A .docx is a zip of XML files; the browser can already unpack both
async function docxText(buf) {
  const v = new DataView(buf);
  const at = (path) => {
    let e = buf.byteLength - 22;
    while (e > 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    let p = v.getUint32(e + 16, true);
    for (let i = v.getUint16(e + 10, true); i > 0; i--) {
      const [n, x, c] = [28, 30, 32].map((o) => v.getUint16(p + o, true));
      if (new TextDecoder().decode(new Uint8Array(buf, p + 46, n)) === path) {
        const off = v.getUint32(p + 42, true);
        const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
        return { method: v.getUint16(p + 10, true), data: new Uint8Array(buf, start, v.getUint32(p + 20, true)) };
      }
      p += 46 + n + x + c;
    }
    return null;
  };
  const open = async (path) => {
    const f = at(path);
    if (!f) return null;
    const s = f.method ? new Blob([f.data]).stream().pipeThrough(new DecompressionStream('deflate-raw')) : new Blob([f.data]).stream();
    // A small file can unpack to gigabytes, so stop at a size no resume reaches
    const parts = [];
    let size = 0;
    for (const r = s.getReader(); ;) {
      const { done, value } = await r.read();
      if (done) break;
      size += value.length;
      if (size > 20e6) { r.cancel().catch(() => {}); throw new Error('It is too big'); }
      parts.push(value);
    }
    return new DOMParser().parseFromString(await new Blob(parts).text(), 'application/xml');
  };
  const doc = await open('word/document.xml');
  if (!doc) throw new Error('not a Word file');
  const text = [...doc.getElementsByTagName('w:p')].map((p) => (p.getElementsByTagName('w:numPr').length ? '• ' : '')
    + [...p.querySelectorAll('*')].map((n) => (n.nodeName === 'w:t' ? n.textContent : n.nodeName === 'w:tab' && n.parentNode.nodeName === 'w:r' ? '   ' : n.nodeName === 'w:br' ? '\n' : '')).join('')).join('\n');
  const rels = await open('word/_rels/document.xml.rels');
  return { text, links: rels ? [...rels.getElementsByTagName('Relationship')].map((r) => r.getAttribute('Target')).filter((t) => /^https?:/.test(t)) : [] };
}

// resume: what LazyForm stores, { name, dataUrl } → { text, links }
// Also reads the PDF that LinkedIn makes of a profile
export async function readResume(resume) {
  if (resume.dataUrl.length > 7.5e6) throw new Error('It is too big. The limit is 5 MB');
  const raw = atob(resume.dataUrl.split(',')[1] || '');
  const data = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  const got = /\.pdf$/i.test(resume.name) ? await pdfText(data)
    : /\.docx$/i.test(resume.name) ? await docxText(data.buffer)
      : /\.txt$/i.test(resume.name) ? { text: new TextDecoder().decode(data), links: [] } : null;
  if (!got) throw new Error('LazyForm can read PDF, Word (.docx) and text files');
  if (clean(got.text).length < 80) throw new Error('No text found. This may be a scanned picture; export the resume as a normal PDF');
  const typed = got.text.match(/\b(?:https?:\/\/|www\.)[^\s|,;)>\]]+|\b(?:github\.com|linkedin\.com\/in|leetcode\.com)\/[^\s|,;)>\]]+/gi) || [];
  const links = [...new Set([...got.links, ...typed].map((u) => (/^https?:/i.test(u) ? u : 'https://' + u).replace(/[.\/]+$/, '')).filter((u) => /^https?:/i.test(u)))];
  return { text: got.text, links };
}

// ------------------------------------------------------------------ resume text → jobs, projects, activities
const HEADINGS = [
  ['job', /^((work|professional|relevant|industry|employment|internship) )?(experience|history|employment|internships?|work)( (history|experience))?$/],
  ['project', /^((personal|academic|key|selected|side|notable|technical) )*projects?( (work|experience))?$/],
  ['activity', /^(leadership|volunteer\w*|activities|extra ?curriculars?|positions? of responsibility|community)( .{0,30})?$|^.{0,24}(activities|responsibility|leadership)$/],
  ['notes', /^(.{0,20} )?(achievements?|awards?|honou?rs?|accomplishments?|publications?)( .{0,24})?$/],
  ['skip', /^(education|(technical |core |key )?skills?( .{0,16})?|summary|profile|objective|about( me)?|certifications?|courses?|coursework|relevant coursework|languages?|interests?|hobbies|contact|references?|academic background)$/],
];
const BULLET = /^\s*([•▪●◦·∙‣⁃*➢►\uf0b7\uf0a7o]|[-–—])\s+/;
const DATES = /\(?\b((jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,? ?'?\d{2,4}|\d{1,2}\/\d{4}|(19|20)\d{2})\b\)?(\s*(-|–|—|to)\s*\(?(present|current|now|ongoing|((jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,? ?)?'?\d{2,4}|\d{1,2}\/\d{4})\)?)?/gi;
const DATES_ONCE = new RegExp(DATES.source + '\\s*$', 'i');
const ROLE = /\b(engineer|developer|intern|internship|manager|analyst|designer|assistant|associate|lead|consultant|scientist|researcher|coordinator|officer|executive|director|specialist|teacher|tutor|trainee|administrator|architect|writer|editor|barista|cashier|nurse|president|head|member|volunteer|founder|representative|technician|supervisor|clerk|accountant|captain|secretary)\b/i;
// Some PDFs draw their bullets as shapes, so only the wording shows where one starts
const looksLikeBullet = (l) => l.length > 24 && /^[A-Z]/.test(l) && (startsLikeBullet(l) || /^([A-Z][a-z]+ing|An?|The) /.test(l)) && !DATES_ONCE.test(l);

export function heading(line) {
  const t = clean(line).toLowerCase().replace(/[:•|_]/g, '').replace(/ ?(&|and|\/) ?/g, ' and ').trim();
  if (!t || t.length > 42) return null;
  for (const [kind, re] of HEADINGS) if (re.test(t) || t.split(' and ').every((p) => re.test(p))) return kind;
  return null;
}

let nextId = 1;
const newId = () => 'i' + Date.now().toString(36) + nextId++;

function titleOf(kind, head) {
  const bits = head.map((h) => h.replace(DATES, ' ')).join('   ').split(/\s{3,}|\s[|•·–—]\s|\s-\s|\t/).map((b) => clean(b).replace(/^[,|–-]+|[,|–(-]+$/g, '').trim()).filter((b) => /[a-z]/i.test(b) && !/^(remote|hybrid|on-?site|link|github|demo|live|website|source code|code)$/i.test(b));
  if (kind === 'project') return { name: (bits[0] || 'Project').split(/:\s/)[0], tech: bits.slice(1).join(', ') };
  let role = bits.find((b) => ROLE.test(b)) || '';
  let name = bits.find((b) => b !== role) || '';
  const both = role.match(/^(.+?)(?:,| at | @ )\s*(.+)$/i);
  if (both && ROLE.test(both[1]) && (!name || / at | @ /i.test(role))) { role = both[1]; name = both[2]; }
  return { name: (name || role || 'Work').replace(/,\s*[A-Z][\w ]+(,\s*[A-Z][\w ]+)?$/, ''), role: name ? role : '' };
}

export function parseResume(text) {
  const items = [];
  const notes = [];
  let kind = 'skip';
  let item = null;
  let head = [];
  let openLine = false; // the last line may continue on the next one
  const add = (l) => { item.lines.push(l); };
  const start = () => { item = { id: newId(), kind, ...titleOf(kind, head), lines: [], from: 'resume', on: true }; items.push(item); head = []; };
  const lines = String(text).split('\n');
  const bullets = lines.some((l) => BULLET.test(l));
  for (const raw of lines) {
    const h = heading(raw);
    if (h) { if (head.length && ['job', 'project', 'activity'].includes(kind)) start(); kind = h; item = null; head = []; openLine = false; continue; }
    const line = clean(raw.replace(BULLET, ''));
    if (!line || kind === 'skip') { if (!line) openLine = openLine && !!raw; continue; }
    const isBullet = BULLET.test(raw);
    if (kind === 'notes') { if (isBullet || !openLine || !/^[a-z(]/.test(line)) notes.push(line); else notes[notes.length - 1] += ' ' + line; openLine = true; continue; }
    if (isBullet) {
      if (kind === 'activity' && !item && !head.length) { notes.push(line); continue; }
      if (head.length || !item) start();
      add(line); openLine = true;
    } else if (item && openLine && !head.length && (/^[a-z(,&%\d]/.test(line) || /[,(&]$|\b(and|the|to|of|with|for|in|a|by|using|from|on|at)$/i.test(item.lines.at(-1)))) {
      item.lines[item.lines.length - 1] += ' ' + line; // a long bullet that wrapped
    } else if (!bullets && head.length && looksLikeBullet(line)) { start(); add(line); openLine = true; }
    else if (!bullets && item && looksLikeBullet(line)) { add(line); openLine = true; }
    else { head.push(raw.trim()); openLine = false; if (head.length > 3) head.shift(); }
  }
  if (head.length && ['job', 'project', 'activity'].includes(kind)) start();
  if (notes.length) items.push({ id: newId(), kind: 'other', name: 'Achievements', lines: notes, from: 'resume', on: true });
  return items.filter((i) => i.lines.length);
}

// ------------------------------------------------------------------ GitHub
export const githubUser = (s) => { const m = String(s || '').trim().match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9-]{1,39})(?:[/?#]|$)|^@?([A-Za-z0-9-]{1,39})$/i); return m ? m[1] || m[2] : ''; };

export async function githubProjects(user) {
  let list;
  try { list = JSON.parse(await get(`https://api.github.com/users/${encodeURIComponent(user)}/repos?per_page=100&sort=pushed&type=owner`)); }
  catch (e) { throw new Error(e.message === 'Not found' ? `GitHub has no user called “${user}”` : e.message); }
  return list.filter((r) => !r.fork && !r.private && r.name.toLowerCase() !== user.toLowerCase())
    .map((r) => ({ name: r.name, owner: user, description: clean(r.description), language: r.language || '', topics: r.topics || [], stars: r.stargazers_count || 0, url: r.html_url }))
    .sort((a, b) => (b.stars - a.stars) || (!!b.description - !!a.description));
}

// The first real paragraph and the feature list of a README, without badges, code and tables,
// and `all`: its readable text, for the AI the user connected
export function readmeLines(md) {
  const text = noComments(noComments(String(md).slice(0, 60000)), '```', '```').replace(/<[^<>]+>/g, ' ')
    .replace(/!\[[^\]]{0,300}\]\([^)]{0,600}\)/g, '').replace(/\[([^\]]{0,300})\]\([^)]{0,600}\)/g, '$1').replace(/[*_`]{1,3}([^*_`\n]+)[*_`]{1,3}/g, '$1');
  const out = [];
  let about = '';
  let section = '';
  for (const raw of text.split('\n')) {
    const h = raw.match(/^#{1,6}\s+(.*)/);
    if (h) { section = h[1].toLowerCase(); continue; }
    if (/install|setup|getting started|usage|run|licen[cs]e|contribut|test|structure|credit|prerequisite|require|config|environment|deploy|limit|known|faq|table of contents/.test(section) || /^\s*[|>]/.test(raw)) continue;
    const line = clean(raw.replace(/^\s*([-*+]|\d+\.)\s+/, ''));
    if (/^\s*([-*+]|\d+\.)\s+/.test(raw)) { if (line.length > 20 && line.length < 260) out.push(line); }
    else if (!about && line.length > 40 && !/&nbsp;| · .* · /.test(line)) about = line;
  }
  const all = text.split('\n').filter((l) => !/^\s*\|/.test(l)).map((l) => clean(l.replace(/^#+\s*/, '').replace(/&\w+;/g, ' '))).filter((l) => /[a-z]{3}/i.test(l)).join('\n').slice(0, 5000);
  return { about: about.slice(0, 400), lines: out.slice(0, 8), all };
}

export async function githubItem(repo) {
  let read = { about: '', lines: [], all: '' };
  try { read = readmeLines(await get(`https://api.github.com/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}/readme`, { accept: 'application/vnd.github.raw+json' })); } catch (e) { if (e.message !== 'Not found') throw e; }
  const { name } = repo;
  const what = repo.description || read.about.split(/(?<=[.!?])\s/)[0] || '';
  const tech = [repo.language, ...repo.topics].filter(Boolean).join(', ');
  return {
    id: newId(), kind: 'project', name, tech, link: repo.url, from: 'github', on: true,
    lines: [what, repo.stars >= 5 ? `An open source project with ${repo.stars} stars on GitHub` : ''].filter(Boolean),
    more: [read.about, ...read.lines].filter(Boolean).join('\n'), readme: read.all,
  };
}

// ------------------------------------------------------------------ other links from the resume
export function linkKind(url) {
  let h;
  try { h = new URL(url).hostname.replace(/^www\./, ''); } catch { return null; }
  if (/(^|\.)github\.com$/.test(h)) return 'github';
  if (/linkedin\.com$|leetcode\.com$|hackerrank\.com$|codeforces\.com$|instagram\.com$|facebook\.com$|(^|\.)x\.com$|twitter\.com$|google\.com$|play\.google|credly|coursera|udemy/.test(h)) return 'closed';
  return 'site';
}

export async function readSite(url) {
  const doc = new DOMParser().parseFromString(await get(url), 'text/html');
  doc.querySelectorAll('script,style,nav,footer,form,noscript,svg').forEach((n) => n.remove());
  const seen = new Set();
  const lines = [...doc.querySelectorAll('p,li,h2 + div')].map((n) => clean(n.textContent)).filter((t) => t.length > 40 && t.length < 320 && !/cookie|copyright|©|all rights reserved|privacy policy/i.test(t) && !seen.has(t) && seen.add(t));
  if (!lines.length) throw new Error('No readable text on that page');
  const title = clean(doc.title).split(/\s[|–—-]\s/)[0] || new URL(url).hostname;
  // Kept as background for learning. The user moves over the lines they want quoted.
  return { id: newId(), kind: 'other', name: title.slice(0, 60), link: url, from: 'site', on: true, lines: [], more: lines.slice(0, 40).join('\n') };
}
