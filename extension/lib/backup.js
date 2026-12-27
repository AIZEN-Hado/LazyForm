/*
 * A backup is a file, and a file can be broken or made by someone else. Only values of the expected
 * kind are taken from it, everything else is dropped. An AI key or address in it is ignored.
 */
import { SECTIONS, REPEATS, DEFAULT_SETTINGS } from '../options/schema.js';
import { companyUrl } from './sites.js';

const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const text = (x, max = 20000) => (typeof x === 'string' ? x.slice(0, max) : typeof x === 'number' && Number.isFinite(x) ? String(x) : '');
const list = (x, max, make) => (Array.isArray(x) ? x.slice(0, max).map(make).filter(Boolean) : []);
const web = (x) => (/^https?:\/\//i.test(text(x)) ? text(x, 2000) : '');

function profile(p) {
  const out = {};
  for (const { key } of SECTIONS.flatMap((s) => s.fields || [])) if (text(p[key])) out[key] = text(p[key]);
  for (const [kind, { fields }] of Object.entries(REPEATS)) {
    if (Array.isArray(p[kind])) out[kind] = list(p[kind], 50, (x) => isObj(x) && Object.fromEntries(fields.filter((f) => text(x[f.key])).map((f) => [f.key, text(x[f.key])])));
  }
  if (Array.isArray(p.customQA)) out.customQA = list(p.customQA, 500, (q) => isObj(q) && { question: text(q.question, 2000), answer: text(q.answer) });
  return out;
}

const answer = (a) => isObj(a) && { text: text(a.text), ...(text(a.source, 200) ? { source: text(a.source, 200) } : {}), ...(text(a.reason, 500) ? { reason: text(a.reason, 500) } : {}), ...(a.edited === true ? { edited: true } : {}) };
const answers = (o) => Object.fromEntries(Object.entries(isObj(o) ? o : {}).slice(0, 200).map(([q, a]) => [text(q, 2000), answer(a)]).filter(([q, a]) => q && a));

function story(s) {
  return {
    items: list(s.items, 200, (i) => isObj(i) && {
      id: text(i.id, 40) || 'b' + Math.random().toString(36).slice(2, 9), kind: ['job', 'project', 'activity', 'other'].includes(i.kind) ? i.kind : 'other', name: text(i.name, 300), role: text(i.role, 300), tech: text(i.tech, 1000),
      lines: list(i.lines, 100, (l) => text(l, 2000)), more: text(i.more), readme: text(i.readme), link: web(i.link), from: text(i.from, 20), on: i.on !== false, edited: i.edited === true,
    }),
    notes: text(s.notes), goal: text(s.goal, 4000), links: list(s.links, 50, web), answers: answers(s.answers), resumeText: text(s.resumeText), linkedin: text(s.linkedin), repos: list(s.repos, 100, (r) => text(r, 500)),
  }; // its trained network is left out: LazyForm trains again
}

const facts = (l, extra) => list(l, 20, (f) => isObj(f) && text(f.text, 400) && { text: text(f.text, 400), ...extra(f) });
function companies(all) {
  return Object.fromEntries(Object.entries(all).slice(0, 50).filter(([k, c]) => /^[a-z0-9]{1,60}$/.test(k) && isObj(c) && text(c.name)).map(([k, c]) => [k, {
    name: text(c.name, 60), title: text(c.title, 90), url: companyUrl(text(c.url)), site: companyUrl(text(c.site)), readSite: c.readSite === true, at: Number(c.at) || 0,
    facts: facts(c.facts, (f) => ({ from: web(f.from) })), needs: facts(c.needs, (f) => ({ must: f.must === true })), answers: answers(c.answers),
  }]));
}

export function readBackup(data) {
  if (!isObj(data) || !isObj(data.profile)) throw new Error('Not a LazyForm backup');
  const s = isObj(data.settings) ? data.settings : {};
  const settings = Object.fromEntries(Object.entries(DEFAULT_SETTINGS).map(([k, was]) => [k, typeof s[k] === typeof was ? s[k] : was]));
  if (!['auto', 'DD/MM/YYYY', 'MM/DD/YYYY'].includes(settings.dateFormat)) settings.dateFormat = 'auto';
  const r = isObj(data.resume) ? data.resume : {};
  const type = /^data:(application\/[\w.+-]+|text\/(plain|rtf))?;base64,[A-Za-z0-9+/=]+$/.test(text(r.dataUrl, 8e6)) && text(r.name, 200).split(/[\\/]/).pop();
  return {
    profile: profile(data.profile), settings,
    resume: type ? { name: type, type: text(r.type, 100), size: Number(r.size) || 0, dataUrl: r.dataUrl, added: Number(r.added) || Date.now() } : null,
    story: isObj(data.story) ? story(data.story) : null, companies: isObj(data.companies) ? companies(data.companies) : null,
  };
}
