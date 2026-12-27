/*
 * Writes a draft answer from the user's own material.
 * It only rearranges what they wrote: no fact, number or name comes from anywhere else.
 * When there is nothing to answer from, it says so instead of making something up.
 */
import { askKind, kindOf, itemOf, contentWords, stem, normalise, meaning, alike } from './net.js';

export const COMMON = [
  ['project', 'Tell us about a project you worked on'],
  ['challenge', 'What was your biggest challenge, and how did you handle it?'],
  ['ownership', 'Tell us about a time you took ownership'],
  ['achievement', 'What achievement are you most proud of?'],
  ['strengths', 'Why should we hire you?'],
  ['why', 'Why do you want to join us?'],
  ['teamwork', 'Tell us about a time you worked in a team'],
  ['improve', 'Tell us about a mistake or failure, and what you learned'],
  ['aiUse', 'How do you use AI tools?'],
];

const NEEDS = {
  challenge: 'Nothing in your story is about a hard problem. Add a line and LazyForm can draft this',
  ownership: 'Nothing in your story is about taking charge. Add a line and LazyForm can draft this',
  why: 'Add a line about what you want next in “Your story” and LazyForm can draft this',
  teamwork: 'Nothing in your story is about working with others. Add a line and LazyForm can draft this',
  improve: 'Nothing in your story is about a mistake or a lesson. Add a line and LazyForm can draft this',
  aiUse: 'Nothing in your story mentions AI tools. Add a line and LazyForm can draft this',
  experience: 'Nothing in your story covers this. Answer it yourself',
};

// Some questions ask for an answer without AI, or try to catch AI tools. Those are the user's to write.
const HUMAN_RE = /\b(no|not|non|without|don'?t|do not|never|avoid|refrain from)\b[^.?!]{0,40}\b(ai|a\.i\.|chat ?gpt|llms?|generative|ai[- ]generated)\b|\bhumans? only\b|\b(if|are) you('re| are)? an? (ai|llm|bot|language model|automated)\b|\bin your own words\b/i;
export const wantsHuman = (q) => HUMAN_RE.test(String(q || '').replace(/[’‘]/g, "'"));

// ------------------------------------------------------------------ sentences
const PAST = new Set(('built led made wrote won ran took cut taught drove grew sold held set brought began spoke got put rebuilt rewrote found kept sent met chose gave '
  + 'spent saw learnt bought paid shot sang drew read beat did oversaw undertook split').split(' '));
const BASE = new Set(('build lead manage develop design create write run teach maintain own work help support handle train mentor organise organize coordinate analyse analyze test ship '
  + 'implement improve deliver plan drive review research automate collaborate prepare conduct contribute monitor assist').split(' '));
const ADVERB = /^(successfully|independently|personally|recently|also|jointly|actively|currently|quickly|single-handedly|proactively|regularly|efficiently|effectively)$/i;
const NOT_VERB = /^(advanced|applied|based|distributed|embedded|integrated|related|skilled|experienced|certified|automated|hundred|red|unified|united|detailed|seed|speed|feed|need|embed|shared|weighted|supervised|unsupervised)$/i;

const ROLE = /^((vice[- ])?president|captain|head|member|(co-?)?founder|finalist|winner|volunteer|secretary|treasurer|coordinator|team lead|leader|organi[sz]er|author|speaker|recipient) (of|at|in|for)\b/i;

// Does this line start the way a resume bullet does?
export const startsLikeBullet = (s) => { const w = clean(s).split(' ')[0].toLowerCase(); return PAST.has(w) || BASE.has(w) || (/[a-z]{2}ed$/.test(w) && !NOT_VERB.test(w)) || /^responsible for/i.test(clean(s)); };

const lower = (s) => (/^[A-Z][a-z]/.test(s) || /^[AI] /.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const TECH = /^(Java|Python|React|Angular|Vue|Node|Android|Flutter|Django|Rust|Go|Ruby|Rails|Swift|Kotlin|Salesforce|Excel|Unity|Linux|Azure|Google|Amazon|Microsoft|Apple|English|Hindi|Spanish|French|German)$/;
const roleText = (r) => clean(r).split(' ').map((w) => (/^[A-Z][a-z]+[,.]?$/.test(w) && !TECH.test(w) ? w.toLowerCase() : w)).join(' ');
const upper = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const stop = (s) => (/[.!?]$/.test(s) ? s : s + '.');
const clean = (s) => String(s || '').replace(/\s+/g, ' ').replace(/^[\s•▪●◦·*–—-]+/, '').replace(/\s*[;,]$/, '').trim();

// A resume line in the first person: "Built an app" → "I built an app."
export function sentence(line, name = '') {
  const s = clean(line);
  if (!s) return '';
  if (/^(I|I'm|I've|My|We|Our)\b/i.test(s.replace(/[’]/g, "'"))) return stop(upper(s));
  const words = s.split(' ');
  const at = ADVERB.test(words[0]) ? 1 : 0;
  const verb = (words[at] || '').replace(/,$/, '').toLowerCase();
  if (PAST.has(verb) || (/[a-z]{2}ed$/.test(verb) && !NOT_VERB.test(verb))) return stop('I ' + lower(s));
  if (/^responsible for/i.test(s)) return stop('I was ' + lower(s));
  if (BASE.has(verb) && !/^(work|design|test|research|support) (on|of|for|and)? ?(the )?[A-Z]/.test(s)) return stop('I ' + lower(s));
  if (/^[a-z]{3,}ing$/i.test(words[0]) && words.length > 3) return stop('I spent time ' + lower(s));
  if (ROLE.test(s)) return stop('I was ' + lower(s));
  if (/\b(I|I'm|I've|my)\b/.test(s)) return stop(upper(s));
  if (/^an? /i.test(s) && name) return stop(`${name} is ${lower(s)}`);
  // "Chrome extension that fills forms"
  if (name && /^([\w-]+ ){1,5}(that|which|for|to|where)\b/.test(s) && !/^\w+s (that|for|to)\b/.test(s)) return stop(`${name} is ${/^[aeiou]/i.test(s) ? 'an' : 'a'} ${/^(Chrome|Android|Python|React|Java|Node|Discord|Telegram|Flutter|Django|Rust|Go)\b/.test(s) ? s : lower(s)}`);
  return '';
}

const isNumber = (s) => /\d/.test(s);
const parts = (item) => (item.lines || []).map((l) => ({ raw: clean(l), text: sentence(l, item.name), item })).filter((l) => l.text && l.raw.length > 14);

const the = (n) => (/\b(society|club|team|committee|association|festival)$/i.test(n) && !/^the /i.test(n) ? 'the ' + n : n);
// Where it happened. The full introduction is given once.
function places() {
  const seen = new Set();
  let last = null;
  return (l) => {
    const { item } = l;
    const lead = item === last ? ''
      : item.kind === 'job' ? (item.role && !seen.has(item) ? `At ${item.name}, where I worked as ${/^[aeiou]/i.test(item.role) ? 'an' : 'a'} ${roleText(item.role)},` : `At ${item.name},`)
        : item.kind === 'project' ? `While working on ${item.name},`
          : item.kind === 'activity' ? `As part of ${the(item.name)},` : '';
    const inside = lead && l.raw.toLowerCase().includes(item.name.toLowerCase()) && item.kind !== 'job';
    seen.add(item);
    last = item;
    return !lead || inside || !/^I\b/.test(l.text) ? l.text : `${lead} ${l.text}`;
  };
}

// Several sentences in a row starting with "I" read like a list. "Also" is safe to add; an order of events is not.
const flow = (lines, place) => lines.map((l, i) => {
  const t = place(l);
  return i === 1 && /^I [a-z]/.test(t) && !/^I (also|was|am|spent)\b/.test(t) ? 'I also ' + t.slice(2) : t;
});

export function limits(question, maxLength) {
  const q = String(question || '');
  const n = (re) => { const m = q.match(re); return m ? Number(m[2] || m[1]) : 0; };
  const sentences = n(/(\d)\s*(?:-|–|to)?\s*(\d)?\s*(?:sentences|lines)/i) || (/\b(briefly|brief|a few sentences|short)\b/i.test(q) ? 3 : 0) || (/\btwo sentences\b/i.test(q) ? 2 : 0);
  const words = n(/(\d{2,4})\s*words/i);
  return { sentences: sentences || 5, chars: Math.min(maxLength > 0 ? maxLength : 4000, words ? words * 5 : 4000) };
}

// Keep lines about the same job together
const grouped = (list) => list.map((l) => l.item).filter((x, i, a) => a.indexOf(x) === i).flatMap((x) => list.filter((l) => l.item === x));

function fit(sentences, lim) {
  const out = [];
  for (const s of sentences.filter(Boolean)) {
    if (out.length >= lim.sentences || (out.join(' ') + ' ' + s).trim().length > lim.chars) break;
    out.push(s);
  }
  return out.join(' ');
}

// ------------------------------------------------------------------ choosing
const OPEN_RE = /\b(tell (us|me) about|describe|have you (ever )?(worked|used|built|led|trained|run|managed|done)|what [a-z ]{0,30}have you|how have you)\b/i;
const CLOSE = 0.42; // above every wrong match in ml/story_cases.mjs
const AI_RE = /\b(ai|gpt|chatgpt|claude|copilot|cursor|llms?|gemini|machine learning|openai|langchain)\b/i;
const TEAM_RE = /\b(team|teammates?|with|together|colleagues?|mentor\w*|paired|collaborat\w*|taught|helped|volunteers?|students)\b/i;
const LESSON_RE = /\b(mistakes?|my fault|went wrong|was wrong|got wrong|fail(ed|ure|s)|lessons?|learn(ed|t) (that|to|the hard way|not)|reali[sz]ed|should have|(do|did) differently)\b/i;

export function company(question, given) {
  const m = String(question).match(/\b(?:at|join|joining|for|why)\s+([A-Z][\w&.-]*(?:\s+[A-Z][\w&.-]*){0,2})/);
  return m && !/^(You|This|The|Our|Us|We|I|Do|Are|Did|Should)\b/.test(m[1]) ? m[1].replace(/[?.!,]+$/, '') : given || '';
}

/*
 * → { text, kind, item, source } to put in the box, or { reason } when it should be left to the user.
 * context: { company, job (text about the job on the page), maxLength }
 */
export const EXACT_RE = /\b(salary|ctc|compensation|(expected|desired|current) pay|pay (range|rate|expectations?)|hourly rate|visa|notice period)\b/i;
export function draft(question, story, context = {}) {
  const items = (story?.items || []).filter((i) => i.on !== false && (i.lines || []).length);
  if (wantsHuman(question)) return { reason: 'This asks for an answer written without AI, so write it yourself', human: true };
  // "What salary do you want, and why?" is not a question about liking the company
  if (EXACT_RE.test(question)) return null;
  let { kind, p } = askKind(question);
  if (kind === 'none') {
    // "Have you worked with hardware?" is worth a try, but only if the story clearly covers it
    if (!OPEN_RE.test(question) || !items.length) return null;
    kind = 'experience';
    const d = answer(question, story, context, items, kind, p);
    return d.text ? d : null;
  }
  return answer(question, story, context, items, kind, p);
}

function answer(question, story, context, items, kind, p) {
  const lim = limits(question, context.maxLength);

  // Words of the question that this person's own material uses: "C++", "database", a project's name
  const vocabulary = new Set(items.flatMap((i) => contentWords([i.name, i.role, i.lines.join(' '), i.more].join(' ')).map(stem)));
  const specific = contentWords(question).map(stem).filter((w) => vocabulary.has(w));
  const generic = !specific.length;

  // An answer the user already read and corrected beats a new draft
  const saved = story?.answers?.[kind];
  if (saved?.edited && saved.text && (generic || kind === 'why') && !['experience'].includes(kind)) {
    const text = kind === 'why' && company(question, context.company) ? saved.text.replace(/\{company\}/g, company(question, context.company)) : saved.text.replace(/\{company\}/g, 'your company');
    if (text.length <= lim.chars) return { text, kind, item: saved.item, source: 'your own answer', own: true };
  }
  if (!items.length) return { reason: 'Add your resume to “Your story” in LazyForm and it can draft this', kind };

  const asked = contentWords(question).join(' ');
  const q = asked ? meaning(asked) : null;
  const close = (l) => (q ? alike(q, (l.meaning = l.meaning || meaning(contentWords(l.raw).join(' ')))) : 0);
  const guess = itemOf(story.net, question);
  const jobWords = new Set(contentWords(context.job || '').map(stem));
  const words = (l) => contentWords(l.raw).map(stem);
  const isAbout = (l) => specific.some((w) => words(l).includes(w)) || specific.some((w) => contentWords(l.item.name + ' ' + (l.item.role || '')).map(stem).includes(w)) || close(l) > CLOSE;
  const pointed = !generic || kind === 'experience'; // the question names a subject, not just "a project"
  const score = (l) => {
    const w = words(l);
    const job = jobWords.size ? w.filter((x) => jobWords.has(x)).length / Math.sqrt(w.length + 1) : 0;
    return Math.log(kindOf(l.raw, 'line')[kind] + 0.05 || 0.05)
      + (guess && pointed ? Math.log((guess[l.item.id] ?? 0) + 0.05) + 4 * close(l) : 0)
      + 1.2 * specific.filter((x) => w.includes(x)).length
      + (['strengths', 'why'].includes(kind) ? 1.5 * job : 0.3 * job)
      + (isNumber(l.raw) ? 0.5 : 0)
      + (kind !== 'project' && l.item.kind === 'job' ? 0.3 : 0)
      + Math.min(l.raw.length, 120) / 400;
  };
  let pool = items.flatMap(parts);
  if (kind === 'aiUse') pool = pool.filter((l) => AI_RE.test(l.raw));
  if (kind === 'teamwork') pool = pool.filter((l) => TEAM_RE.test(l.raw) && kindOf(l.raw, 'line').teamwork > 0.25);
  if (kind === 'improve') pool = pool.filter((l) => LESSON_RE.test(l.raw));
  if (kind === 'project' && generic && pool.some((l) => l.item.kind === 'project')) pool = pool.filter((l) => l.item.kind === 'project');
  if (['challenge', 'ownership'].includes(kind) && generic && !pool.some((l) => kindOf(l.raw, 'line')[kind] > 0.15)) pool = [];
  if (kind === 'experience') pool = pool.filter(isAbout);
  if (kind === 'why' && !story.goal) pool = [];
  if (['strengths', 'why', 'challenge', 'ownership'].includes(kind)) pool = pool.filter((l) => !l.text.startsWith(l.item.name + ' is '));
  if (!pool.length) return { reason: NEEDS[kind] || 'Nothing in your story answers this yet', kind };

  pool.forEach((l) => { l.score = score(l); });
  pool.sort((a, b) => b.score - a.score);
  const top = pool[0];
  const item = top.item;
  const same = pool.filter((l) => l.item === item && l !== top);
  const others = pool.filter((l) => l.item !== item);
  const place = places();
  const done = (list) => ({ text: fit(list, lim), kind, item: item.id, source: item.name, p });

  if (kind === 'why') {
    const name = company(question, context.company);
    const goal = stop(upper(clean(story.goal)));
    return { ...done([goal, place(top), name ? `That's the kind of work I'd like to do at ${name}.` : "That's the kind of work I'd like to keep doing."]), source: 'what you want next, and ' + item.name };
  }
  if (kind === 'project') {
    // Tell it in the order they wrote it
    const about = same.filter((l) => l.text.startsWith(item.name + ' is '));
    const rest = [top, ...same].filter((l) => !about.includes(l)).slice(0, 4).sort((a, b) => item.lines.findIndex((x) => clean(x) === a.raw) - item.lines.findIndex((x) => clean(x) === b.raw));
    if (about.length) return done([about[0].text, ...rest.map((l) => l.text)]);
    if (item.kind === 'job') return done(flow(rest, place));
    return done([`I'd pick ${item.name}.`, ...flow(rest, (l) => l.text)]);
  }
  if (kind === 'achievement') {
    const list = [top, ...pool.slice(1).filter((l) => kindOf(l.raw, 'line').achievement > 0.3 || isNumber(l.raw)).slice(0, 2)];
    return done(grouped(list).map(place));
  }
  if (kind === 'strengths') {
    const list = [top, others[0], same[0]].filter(Boolean);
    return done(grouped(list).map(place));
  }
  if (kind === 'experience') {
    return done(grouped(pool.filter((l) => l.score > top.score - 2.5).slice(0, 3)).map(place));
  }
  const support = same.filter((l) => ['challenge', 'ownership'].includes(kind) ? l.score > top.score - 3 : true).slice(0, 2);
  return done(flow([top, ...support], place));
}

// What the personal network learns from
export function examples(story) {
  const out = [];
  for (const item of (story.items || []).filter((i) => i.on !== false)) {
    const add = (text) => { if (normalise(text)) out.push({ text, item: item.id }); };
    add([item.name, item.role].filter(Boolean).join(' '));
    add([item.name, item.tech].filter(Boolean).join(' '));
    (item.lines || []).forEach(add);
    String(item.more || '').split(/\n+/).filter((l) => l.length > 20).slice(0, 40).forEach(add);
  }
  for (const a of Object.values(story.answers || {})) if (a.edited && a.item) out.push({ text: a.text, item: a.item });
  return out;
}

// Chrome's built-in AI may smooth a draft, but not add to it: every number and name must already be there
export function faithful(text, sources) {
  const known = normalise(sources);
  const has = (w) => (' ' + known + ' ').includes(' ' + normalise(w) + ' ');
  const numbers = String(text).match(/\d[\d,.]*/g) || [];
  const names = String(text).split(/(?<=[.!?])\s+/).flatMap((s) => (s.match(/\b[A-Z][\w+#.]*/g) || []).filter((w) => !s.startsWith(w) && w !== 'I'));
  return numbers.concat(names).every((w) => has(w.replace(/[.,]+$/, '')));
}
