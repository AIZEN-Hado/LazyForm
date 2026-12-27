/*
 * Everything the user has given LazyForm about their work, as one text for the AI they connected:
 * their notes, resume, LinkedIn profile, GitHub projects and websites.
 * Contact details and personal facts that have nothing to do with the work are taken out here.
 */
import { heading } from './read.js';

const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// "Date of birth: …", "Marital status - …", "Passport No: …"
const PERSONAL = /(?<![\w-])(date of birth|d\.?o\.?b\.?|birth ?(date|day|place)|place of birth|age|gender|sex|pronouns|marital status|(father|mother|spouse|husband|wife|guardian)(['’]?s)?( name)?|nationality|citizenship|visa( status)?|religion|caste|blood group|passport( (no|number))?|aadh?aar( (no|number))?|pan( (no|number|card))?|ssn|social security( number)?|(permanent |current |home |postal )?address)\.?\s*(?:[:–—]|\s-\s)\s*[^|•\n]*/gi;
const STREET = /\d.*\b(street|st|road|rd|avenue|ave|lane|ln|nagar|colony|apartments?|apt|flat|floor|sector|block|house|plot|drive|dr|boulevard|blvd)\b|\b(flat|house|plot|block|sector|apt)\b.*\d/i;

// The name at the top of a resume, for people who haven't filled in their profile yet
function topName(text) {
  const first = String(text || '').split('\n').map((l) => l.trim()).find(Boolean) || '';
  const name = first.split(/\s{3,}|[|,•]/)[0].trim();
  return /^[\p{Lu}][\p{L}.'’-]*(\s+[\p{Lu}][\p{L}.'’-]*){1,3}$/u.test(name) && !/resume|curriculum|vitae|profile|engineer|developer|experience|education|summary|contact/i.test(name) ? name : '';
}

export function known(profile, resumeText) {
  const name = profile.firstName ? '' : topName(resumeText);
  return name ? { ...profile, fullName: name, firstName: name.split(/\s+/)[0], lastName: name.split(/\s+/).at(-1) } : profile;
}

export function scrub(text, profile = {}) {
  let s = String(text || '').slice(0, 60000).replace(/<\/?[a-z][^<>]*>/gi, ' ')
    .normalize('NFC').replace(/(?<![\w.+-])[\w.+-]{1,64}@[\w-]+(\.[\w-]+)+/g, '[email]')
    .replace(/\b(https?:\/\/|www\.)\S+/gi, '[link]').replace(/(?<![\w.-])[\w-]+(\.[\w-]+){0,6}\.(com|org|net|io|dev|in|me|app|co|ai)\/\S*/gi, '[link]')
    .replace(/(?<![\w.])\+?\(?\d[\d\s().-]{8,}\d(?!\w)/g, (m) => (m.replace(/\D/g, '').length >= 9 && !/^(19|20)\d\d\s*-\s*(19|20)\d\d$/.test(m) ? '[phone]' : m));
  const full = [[profile.firstName, profile.lastName].filter(Boolean).join(' '), profile.fullName, profile.preferredName, profile.street, profile.street2];
  // One-word parts only as whole words with a capital, so someone called Will or Mark keeps their verbs
  const parts = [profile.firstName, profile.middleName, profile.lastName, profile.postalCode];
  // "yash.dev" or "@yash-codes" say who it is as surely as the name does
  const handles = [profile.linkedin, profile.github, profile.twitter, profile.portfolio].map((u) => String(u || '').trim().replace(/^(https?:\/\/)?(www\.)?/i, '').replace(/[/?#]+$/, '')).filter(Boolean)
    .flatMap((u) => (/^[\w-]+(\.[\w-]+)+$/.test(u) ? [u] : [u.split(/[/?#]/).filter(Boolean).pop().replace(/^@/, '')])).filter((h) => h.length > 4);
  const names = [profile.firstName, profile.lastName].map((x) => String(x || '').toLowerCase()).filter((x) => x.length > 2);
  // A handle that is also an ordinary word ("design") only counts when it is written as one
  const clear = (h) => /[\d._-]/.test(h) || names.some((x) => h.toLowerCase().includes(x));
  for (const h of handles) s = s.replace(new RegExp(`(?<![\\p{L}\\d.])@${clear(h) ? '?' : ''}${esc(h)}(?![\\p{L}\\d])`, 'giu'), '[link]');
  const digits = String(profile.phone || '').replace(/\D/g, '').slice(-10);
  if (digits.length >= 7) s = s.replace(new RegExp(`(?<!\\d)(\\+?\\d{1,3}[\\s().-]{0,3})?${[...digits].join('[\\s().-]{0,3}')}(?!\\d)`, 'g'), '[phone]');
  const list = (a) => a.map((x) => String(x || '').trim()).filter((x) => x.length > 2).sort((a, b) => b.length - a.length);
  for (const x of list(full)) s = s.replace(new RegExp(`(?<![\\p{L}\\d])${esc(x).replace(/\s+/g, '\\s+')}(?![\\p{L}\\d])`, 'giu'), '[me]');
  for (const x of list(parts)) for (const v of new Set([x, x[0].toUpperCase() + x.slice(1).toLowerCase(), x.toUpperCase()])) s = s.replace(new RegExp(`(?<![\\p{L}\\d])${esc(v)}(?![\\p{L}\\d])`, 'gu'), '[me]');
  return s.replace(/\s+/g, ' ').trim();
}

// A resume or a profile, line by line, without the parts that identify the person or somebody else
export function workOnly(text, profile = {}) {
  const out = [];
  let referees = false;
  let top = true; // the contact lines come before the first heading
  String(text || '').split('\n').forEach((raw) => {
    if (/^\W*(references?|referees?)\W*$/i.test(raw)) { referees = true; return; }
    if (heading(raw)) { referees = false; top = false; }
    if (referees || /^\s*page \d+( of \d+)?\s*$/i.test(raw)) return;
    if (top && STREET.test(raw) && raw.length < 120 && !/^\s*[•▪*-]/.test(raw)) return;
    const line = scrub(raw.replace(PERSONAL, ' '), profile).replace(/^((\[(me|email|phone|link)\]|[\s|,•·–—-])+)$/, '');
    if (line) out.push(line);
  });
  return out.join('\n');
}

const KIND = { job: 'Job', project: 'Project', activity: 'Activity', other: 'Other' };
// Whole lines, up to a length
const fit = (text, max) => { if (text.length <= max) return text; const cut = text.slice(0, Math.max(0, max)); return cut.slice(0, Math.max(0, cut.lastIndexOf('\n'))); };

/*
 * → the text between <about_me> and </about_me>. It holds no question and no company, so it is the same
 * for every request and services that remember the start of a request charge less for it.
 * room: how many characters there is space for. What the user wrote themselves is kept longest.
 */
export function background(story, profile = {}, room = 48000) {
  profile = known(profile, story?.resumeText);
  const safe = (t) => workOnly(t, profile);
  const one = (t) => scrub(t, profile);
  const items = (story?.items || []).filter((i) => i.on !== false);
  const block = (i) => [`${KIND[i.kind] || 'Other'}: ${one([i.name, i.role].filter(Boolean).join(', '))}${i.tech ? ` (${one(i.tech)})` : ''}`, ...(i.lines || []).map((l) => '- ' + one(l))].join('\n');
  // Lines taken from the resume are already in the resume, unless the user corrected them here
  const mine = items.filter((i) => i.from !== 'github' && i.from !== 'site' && (!story.resumeText || i.edited || i.from !== 'resume') && (i.lines || []).length);
  const jobs = (profile.experience || []).filter((x) => x.title || x.company).map((x) => `- ${[x.title, x.company].filter(Boolean).join(', ')}${x.startDate ? ` (${x.startDate} to ${x.endDate || 'now'})` : ''}`);
  const study = (profile.education || []).filter((x) => x.degree || x.school).map((x) => `- ${[x.degree, x.fieldOfStudy, x.school].filter(Boolean).join(', ')}${x.endDate ? ` (${x.endDate.slice(0, 4)})` : ''}`);
  const github = items.filter((i) => i.from === 'github' || i.readme).map((i) => [block({ ...i, lines: i.from === 'github' ? i.lines : [] }), i.readme || i.more ? `From its README:\n${safe(i.readme || i.more)}` : ''].filter(Boolean).join('\n'));
  const parts = [
    ['my_notes', [profile.summary ? 'About me: ' + safe(profile.summary) : '', profile.skills ? 'Skills: ' + one(profile.skills) : '', profile.languages ? 'Languages: ' + one(profile.languages) : '', story?.goal ? 'What I want next: ' + one(story.goal) : '',
      ...(story?.resumeText ? [] : [jobs.length ? 'Jobs:\n' + jobs.map(one).join('\n') : '', study.length ? 'Studied:\n' + study.map(one).join('\n') : '']), ...mine.map(block)]],
    ['resume', [safe(story?.resumeText)]],
    ['linkedin', [safe(story?.linkedin)]],
    ['github', [...github, (story?.repos || []).length ? 'All my public projects:\n' + story.repos.map((r) => '- ' + one(r)).join('\n') : '']],
    ['websites', items.filter((i) => i.from === 'site').map((i) => `${one(i.name)}:\n${safe([...(i.lines || []), i.more].filter(Boolean).join('\n'))}`)],
  ];
  const out = [];
  let left = room;
  for (const [tag, texts] of parts) {
    const text = fit(texts.filter(Boolean).join('\n\n').replace(/[<>]/g, ' '), left - 40);
    if (!text.trim()) continue;
    out.push(`<${tag}>\n${text}\n</${tag}>`);
    left -= text.length + 40;
  }
  return out.join('\n');
}

export const hasBackground = (story) => !!(story?.resumeText || story?.linkedin || (story?.items || []).some((i) => i.on !== false && i.lines?.length));
