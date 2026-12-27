// “Your story” in the setup page: read the user's material, train their network, show the drafts.
import { readResume, parseResume, githubUser, githubProjects, githubItem, linkKind, readSite } from '../story/read.js';
import { train } from '../story/net.js';
import { draft, examples, faithful, COMMON } from '../story/write.js';

// resumeText, linkedin, repos: read only by the AI the user connects in “Company answers”
const blank = () => ({ items: [], notes: '', goal: '', links: [], answers: {}, net: null, resumeText: '', linkedin: '', repos: [] });
const KINDS = { job: 'Job', project: 'Project', activity: 'Activity', other: 'Other' };
let story = blank();
let ctx; // { el, toast, profile(), resume(), saved() }
let ui = {};
let timer = null;
let run = 0;

export const getStory = () => story;
// After a backup is read: train again on what it holds
export const retrain = () => changed(true);
export const setStory = (s) => { story = { ...blank(), ...(s || {}) }; };
export const storyCount = () => String(story.items.filter((i) => i.on !== false).length || '');

const save = async () => {
  try { await chrome.storage.local.set({ story }); ctx.saved(); } catch (e) { ctx.toast('Couldn’t save: ' + e.message); }
};

// Notes are one more item, so the network learns from them too
function full() {
  const lines = story.notes.split('\n').map((l) => l.trim()).filter(Boolean);
  const items = story.items.slice();
  for (const x of ctx.profile().experience || []) {
    if (!x.company || !x.description || items.some((i) => i.name.toLowerCase().includes(x.company.toLowerCase()))) continue;
    items.push({ id: 'p-' + x.company, kind: 'job', name: x.company, role: x.title || '', lines: x.description.split(/\n+|(?<=[.;])\s+/).map((l) => l.trim()).filter(Boolean), on: true });
  }
  if (lines.length) items.push({ id: 'notes', kind: 'other', name: 'Your notes', lines, on: true });
  return { ...story, items };
}

async function learn() {
  const me = ++run;
  const all = full();
  const on = all.items.filter((i) => i.on !== false);
  const rows = examples(all);
  status(on.length ? 'Training on your story…' : '');
  const net = on.length > 1 ? await train(rows, on.map((i) => i.id), (p) => me === run && status(`Training on your story… ${Math.round(p * 100)}%`)) : null;
  if (me !== run) return; // edited again meanwhile
  story.net = net;
  // What the form filler uses: everything in one place
  story.ready = { items: all.items, goal: story.goal, net, answers: story.answers, resumeText: story.resumeText, linkedin: story.linkedin, repos: story.repos };
  for (const [kind, q] of COMMON) {
    const a = story.answers[kind];
    if (a?.edited) continue;
    const d = draft(q, { ...story.ready, answers: {} });
    story.answers[kind] = d?.text ? { text: d.text, item: d.item, source: d.source } : { text: '', reason: d?.reason || '' };
  }
  await save();
  if (me !== run) return;
  status(on.length ? `Trained on ${rows.length} lines from ${on.length} ${on.length === 1 ? 'place' : 'places'}, in this browser.` : '');
  drawAnswers();
}

function changed(now = false) {
  clearTimeout(timer);
  timer = setTimeout(learn, now ? 0 : 1200);
}

const status = (t) => { if (ui.status) { ui.status.textContent = t; ui.status.hidden = !t; } };
const say = (node, text, bad = false) => { node.textContent = text; node.classList.toggle('bad', bad); };

async function busy(button, label, fn) {
  const was = button.textContent;
  button.disabled = true;
  button.textContent = label;
  try { await fn(); } finally { button.disabled = false; button.textContent = was; }
}

// ---------------------------------------------------------------- sources
export async function useResume(quiet = false) {
  const resume = ctx.resume();
  if (!resume) return say(ui.resumeMsg, 'Add your resume in the section above first.', true);
  if (!quiet && story.items.some((i) => i.from === 'resume' && i.edited) && !confirm('Read the resume again? Your edits to the jobs and projects it found will be replaced.')) return;
  try {
    const { text, links } = await readResume(resume);
    const found = parseResume(text);
    story.links = links;
    setResumeText(text);
    if (!ui.github.value) ui.github.value = githubUser(links.find((u) => linkKind(u) === 'github') || '');
    if (!found.length) { changed(true); draw(); return say(ui.resumeMsg, 'LazyForm couldn’t find jobs or projects in this layout. Add them with the button below.', true); }
    story.items = found.concat(story.items.filter((i) => i.from !== 'resume'));
    draw();
    say(ui.resumeMsg, `Found ${found.length} ${found.length === 1 ? 'entry' : 'entries'} in ${resume.name}. Check them below.`);
    changed(true);
  } catch (e) { say(ui.resumeMsg, 'Couldn’t read that file. ' + e.message, true); }
}

// The whole text of the resume, for the AI. The jobs and projects above are what the drafts use
const tidyText = (text) => String(text).split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 20000);
function setResumeText(text) {
  story.resumeText = tidyText(text);
  if (ui.resumeText) { ui.resumeText.box.value = story.resumeText; ui.resumeText.wrap.hidden = !story.resumeText; }
}
export function forgetResume() { setResumeText(''); changed(true); }

async function useLinkedin(file) {
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) return say(ui.liMsg, 'That file is over 5 MB. Use the PDF LinkedIn makes, or paste the text.', true);
  try {
    const dataUrl = await new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = () => fail(new Error('Try again')); r.readAsDataURL(file); });
    const { text } = await readResume({ name: file.name, dataUrl });
    story.linkedin = tidyText(text);
    ui.linkedin.value = story.linkedin;
    ui.linkedinMore.open = true;
    say(ui.liMsg, `Read ${file.name}. The text is below.`);
    changed(true);
  } catch (e) { say(ui.liMsg, 'Couldn’t read that file. ' + e.message, true); }
}

async function findGithub(input, list, msg) {
  const user = githubUser(input.value);
  if (!user) return say(msg, 'Type your GitHub username or profile link.', true);
  try {
    const repos = await githubProjects(user);
    if (!repos.length) return say(msg, `${user} has no public projects of their own.`, true);
    story.repos = repos.slice(0, 40).map((r) => `${r.name}${r.description ? ': ' + r.description : ''}${r.language ? ` (${r.language})` : ''}`);
    changed();
    say(msg, `Pick the projects to use from ${repos.length} public ${repos.length === 1 ? 'one' : 'ones'}.`);
    const { el } = ctx;
    const boxes = repos.slice(0, 30).map((r, n) => {
      const box = el('input', { type: 'checkbox', id: 'gh-' + n, checked: story.items.some((i) => i.link === r.url) || (n < 6 && !!r.description) });
      return { r, box, row: el('div', { class: 'pick' }, box, el('label', { htmlFor: 'gh-' + n }, el('strong', { text: r.name }), ` ${[r.language, r.stars ? r.stars + ' stars' : '', r.description].filter(Boolean).join(' · ')}`)) };
    });
    const go = el('button', { type: 'button', class: 'btn', text: 'Use these projects', onclick: () => busy(go, 'Reading…', async () => {
      const picked = boxes.filter((b) => b.box.checked).map((b) => b.r);
      const kept = story.items.filter((i) => i.from !== 'github');
      try {
        for (const r of picked) {
          const item = await githubItem(r);
          // The same project on the resume: keep the user's own lines and learn from the README too
          const key = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
          const twin = kept.find((i) => i.kind === 'project' && key(i.name) === key(item.name));
          if (twin) { twin.more = [item.lines[0], item.more].filter(Boolean).join('\n'); twin.link = item.link; twin.readme = item.readme; twin.tech = twin.tech || item.tech; } else kept.push(item);
        }
        story.items = kept;
        list.replaceChildren();
        draw();
        say(ui.ghMsg, `Added ${picked.length} ${picked.length === 1 ? 'project' : 'projects'} from GitHub.`);
        changed(true);
      } catch (e) { say(msg, e.message, true); }
    }) });
    list.replaceChildren(...boxes.map((b) => b.row), go);
  } catch (e) { say(msg, e.message || 'Couldn’t reach GitHub.', true); }
}

async function openSite(link, msg) {
  const url = link.replace(/^http:(?!\/\/(localhost|127\.0\.0\.1)[:/])/i, 'https:');
  // Chrome asks the user about this one site
  const origin = new URL(url).origin + '/*';
  const had = await chrome.permissions.contains({ origins: [origin] });
  if (!had && !(await chrome.permissions.request({ origins: [origin] }))) return say(msg, 'Chrome wasn’t allowed to open that site.', true);
  try {
    const item = await readSite(url);
    story.items = story.items.filter((i) => i.link !== url && i.link !== link).concat(item);
    draw();
    say(ui.siteMsg, `Read ${item.name}. Open it below and keep the lines you want quoted.`);
    changed(true);
  } catch (e) { say(msg, e.message, true); }
  finally { if (!had) chrome.permissions.remove({ origins: [origin] }).catch(() => {}); }
}

// ---------------------------------------------------------------- page
function drawItems() {
  const { el } = ctx;
  ui.items.replaceChildren(...story.items.map((item, n) => {
    const title = el('span', { class: 'story-name', text: item.name || 'New entry' });
    const meta = () => [KINDS[item.kind], item.role || item.tech, `${item.lines.length} ${item.lines.length === 1 ? 'line' : 'lines'}`].filter(Boolean).join(' · ');
    const sub = el('span', { class: 'story-sub', text: meta() });
    const edit = (key, value) => { item[key] = value; item.edited = true; title.textContent = item.name || 'New entry'; sub.textContent = meta(); changed(); };
    const field = (key, label, node) => { node.id = `story-${n}-${key}`; return el('div', { class: 'field' + (key === 'lines' ? ' wide' : '') }, el('label', { htmlFor: node.id, text: label }), node); };
    const kind = el('select', { onchange: () => edit('kind', kind.value) }, ...Object.entries(KINDS).map(([v, t]) => el('option', { value: v, text: t })));
    kind.value = item.kind;
    const text = (key) => { const i = el('input', { value: item[key] || '', oninput: () => edit(key, i.value.trim()) }); return i; };
    const lines = el('textarea', { rows: Math.min(8, Math.max(3, item.lines.length + 1)), oninput: () => edit('lines', lines.value.split('\n').map((l) => l.trim()).filter(Boolean)) });
    lines.value = item.lines.join('\n');
    return el('details', { class: 'story-item', open: item.open || false, ontoggle: (e) => { if (!e.target.open) delete item.open; } },
      el('summary', {}, title, sub),
      el('div', { class: 'grid' },
        field('name', item.kind === 'job' ? 'Company' : 'Name', text('name')), field('kind', 'Type', kind),
        field('role', 'Your role', text('role')), field('tech', 'Tools used', text('tech')),
        field('lines', 'What you did, one per line. Answers are built from these', lines)),
      item.more ? el('details', { class: 'story-more' }, el('summary', { text: item.from === 'site' ? 'Text found on the page (used for learning, not quoted)' : 'Text from the README (used for learning, not quoted)' }), el('p', { text: item.more })) : null,
      el('div', { class: 'item-actions' }, el('button', { type: 'button', class: 'btn ghost small danger', text: 'Remove', onclick: () => { story.items.splice(n, 1); drawItems(); changed(true); } })));
  }));
}

function drawLinks() {
  const { el } = ctx;
  const sites = story.links.filter((u) => linkKind(u) === 'site' && !/^mailto/.test(u)).slice(0, 8);
  const closed = story.links.filter((u) => linkKind(u) === 'closed').map((u) => new URL(u).hostname.replace(/^www\./, ''));
  ui.links.replaceChildren(...sites.map((u) => {
    const msg = el('span', { class: 'story-msg' });
    const b = el('button', { type: 'button', class: 'btn small', text: 'Read this page', onclick: () => busy(b, 'Reading…', () => openSite(u, msg)) });
    return el('div', { class: 'story-link' }, el('span', { class: 'url', text: u.replace(/^https?:\/\/(www\.)?/, '') }), b, msg);
  }), closed.length ? el('p', { class: 'hint', text: `Your resume also links to ${[...new Set(closed)].join(', ')}. ${closed.length === 1 ? 'That site doesn’t' : 'Those sites don’t'} let other apps read profiles, so add your LinkedIn PDF below, and type anything else that matters under it.` }) : '');
}

const REWRITE = 'You tidy up a job applicant’s own draft answer. Keep it in the first person. Use plain, everyday words and short sentences of different lengths. Keep every fact, number and name exactly as given. Add no new facts, feelings or claims. No headings, lists or quotation marks. Reply with the answer only.';
let canSmooth = false;
async function checkSmooth() {
  try { canSmooth = 'LanguageModel' in self && (await LanguageModel.availability({ expectedOutputs: [{ type: 'text', languages: ['en'] }] })) !== 'unavailable'; } catch { canSmooth = false; }
  if (canSmooth) drawAnswers();
}

async function smooth(kind, q) {
  const a = story.answers[kind];
  const source = a.text;
  let session;
  try {
    session = await LanguageModel.create({
      initialPrompts: [{ role: 'system', content: REWRITE }], expectedOutputs: [{ type: 'text', languages: ['en'] }],
      monitor: (m) => m.addEventListener('downloadprogress', (e) => status(`Chrome is downloading its AI model… ${Math.round(e.loaded * 100)}%`)),
    });
    const text = (await session.prompt(`Question: ${q}\nDraft: ${source}`)).trim().replace(/^["“]|["”]$/g, '');
    if (!text || !faithful(text, source)) return ctx.toast('Chrome’s version added something that isn’t in your story, so LazyForm kept yours.');
    story.answers[kind] = { ...a, text, edited: true };
    await save();
    changed(true);
    // Answers aren't redrawn while one is in use, and the button just pressed can still count as that
    if (document.activeElement?.tagName === 'BUTTON') document.activeElement.blur();
    drawAnswers();
  } catch (e) { ctx.toast('Chrome’s AI couldn’t do that: ' + (e.message || 'unknown error')); }
  finally { session?.destroy?.(); }
}

const mine = (kind) => (kind === 'why' ? 'Your version. With AI answers on, it’s adapted to each company.' : 'Your version. LazyForm uses it as it is.');
function drawAnswers() {
  if (!ui.answers || ui.answers.contains(document.activeElement)) return;
  const { el } = ctx;
  const any = COMMON.some(([k]) => story.answers[k]?.text || story.answers[k]?.reason);
  ui.answersHead.hidden = !any || !story.ready?.items?.length;
  if (ui.answersHead.hidden) return ui.answers.replaceChildren();
  ui.answers.replaceChildren(...COMMON.map(([kind, q]) => {
    const a = story.answers[kind] || {};
    const note = el('span', { class: 'hint', text: a.edited ? mine(kind) : a.text ? `Draft from: ${a.source}. Edit it to make it yours.` : a.reason });
    const box = el('textarea', { rows: a.text ? 4 : 2, id: 'ans-' + kind, placeholder: 'Write your own answer', oninput: () => {
      story.answers[kind] = box.value.trim() ? { ...story.answers[kind], text: box.value.trim(), edited: true } : {};
      note.textContent = box.value.trim() ? mine(kind) : 'Empty. LazyForm will write a new draft.';
      changed();
    } });
    box.value = a.text || '';
    const b = canSmooth && a.text ? el('button', { type: 'button', class: 'btn small', text: 'Smooth with Chrome’s AI', onclick: () => busy(b, 'Rewriting…', () => smooth(kind, q)) }) : null;
    return el('div', { class: 'field wide story-answer' }, el('label', { htmlFor: 'ans-' + kind, text: q }), box, el('div', { class: 'story-foot' }, note, b));
  }));
}

function draw() { drawItems(); drawLinks(); drawAnswers(); }

export function renderStory(context) {
  ctx = context;
  const { el } = ctx;
  ui = {
    status: el('p', { class: 'story-status', role: 'status', hidden: true }), resumeMsg: el('span', { class: 'story-msg', role: 'status' }), ghMsg: el('span', { class: 'story-msg', role: 'status' }),
    siteMsg: el('span', { class: 'story-msg', role: 'status' }), links: el('div'), items: el('div'), answers: el('div'), answersHead: el('div', { hidden: true }),
  };
  const read = el('button', { type: 'button', class: 'btn', id: 'story-read', text: 'Read my resume', onclick: () => busy(read, 'Reading…', () => useResume()) });
  const gh = el('input', { id: 'story-github', placeholder: 'your-username', autocomplete: 'off', spellcheck: false, value: githubUser(ctx.profile().github || story.links.find((u) => linkKind(u) === 'github') || '') });
  gh.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); find.click(); } });
  ui.github = gh;
  const list = el('div', { class: 'picks' });
  const find = el('button', { type: 'button', class: 'btn', id: 'story-find', text: 'Find my projects', onclick: () => busy(find, 'Looking…', () => findGithub(gh, list, ui.ghMsg)) });
  const area = (key, label, hint, rows, placeholder) => {
    const t = el('textarea', { id: 'story-' + key, rows, placeholder, oninput: () => { story[key] = t.value; changed(); } });
    t.value = story[key] || '';
    return el('div', { class: 'field wide' }, el('label', { htmlFor: t.id, text: label }), t, el('span', { class: 'hint', text: hint }));
  };
  const text = (id, label, key) => {
    const box = el('textarea', { id, rows: 8, oninput: () => { story[key] = box.value; changed(); } });
    box.value = story[key] || '';
    return { box, field: el('div', { class: 'field wide' }, el('label', { htmlFor: id, text: label }), box) };
  };
  const cv = text('story-resume-text', 'Text of your resume. Take out anything you don’t want the AI to see', 'resumeText');
  const cvMore = el('details', { class: 'story-more', hidden: !story.resumeText }, el('summary', { text: 'See the text LazyForm read from it' }), cv.field);
  ui.resumeText = { box: cv.box, wrap: cvMore };
  const li = text('story-linkedin', 'Text of your LinkedIn profile. You can also paste it here', 'linkedin');
  const liMore = el('details', { class: 'story-more', open: false }, el('summary', { text: story.linkedin ? 'See the text of your LinkedIn profile' : 'Paste it instead' }), li.field);
  ui.linkedin = li.box;
  ui.linkedinMore = liMore;
  ui.liMsg = el('span', { class: 'story-msg', role: 'status' });
  const liFile = el('input', { type: 'file', accept: '.pdf,.docx,.txt', hidden: true, id: 'story-linkedin-file', onchange: async () => { await useLinkedin(liFile.files[0]); liFile.value = ''; } });
  const add = el('button', { type: 'button', class: 'btn', text: '+ Add a job or project', onclick: () => { story.items.push({ id: 'm' + Date.now().toString(36), kind: 'project', name: '', lines: [], from: 'you', on: true, open: true }); drawItems(); ui.items.lastElementChild.querySelector('input').focus(); } });
  const wrap = el('div', {},
    el('h3', { class: 'sub-h', text: '1. Give it your material' }),
    el('div', { class: 'story-row' }, read, ui.resumeMsg), cvMore,
    el('div', { class: 'field' }, el('label', { htmlFor: 'story-github', text: 'GitHub username' }), el('div', { class: 'story-row' }, gh, find), ui.ghMsg,
      el('span', { class: 'hint', text: 'LazyForm asks GitHub for your public projects when you press the button. Only the username is sent.' })),
    list, ui.links, ui.siteMsg,
    el('div', { class: 'field' }, el('label', { htmlFor: 'story-linkedin-add', text: 'LinkedIn profile' }), el('div', { class: 'story-row' }, el('button', { type: 'button', class: 'btn', id: 'story-linkedin-add', text: 'Add my LinkedIn PDF', onclick: () => liFile.click() }), liFile, ui.liMsg),
      el('span', { class: 'hint', text: 'LinkedIn doesn’t let other apps read profiles, but it can give you the file: open your profile on a computer, and choose “Save to PDF” in the menu below your name. Only used when you connect an AI below.' }), liMore),
    area('notes', 'Anything else, one per line', 'LeetCode numbers, awards, a mistake and what you learned, a time you worked with others, how you use AI tools.', 5, 'Solved 412 problems on LeetCode\nI once shipped a fix without testing it on old phones. I learned to keep one on my desk'),
    area('goal', 'What do you want in your next job?', 'One or two sentences in your own words. Used for “Why do you want to join us?”', 2, 'I want to work on something people use every day'),
    el('h3', { class: 'sub-h', text: '2. Check what it found' }), ui.items, add, ui.status,
    ui.answersHead, ui.answers);
  ui.answersHead.append(el('h3', { class: 'sub-h', text: '3. Make the answers yours' }), el('p', { class: 'hint', text: 'These are drafts built from your own lines. Change anything that doesn’t sound like you. LazyForm uses your version on forms, and learns from it.' }));
  draw();
  if (story.net) status(`Trained on your story, in this browser. It trains again whenever you change something.`);
  checkSmooth();
  // Someone who added their resume before version 1.6 has no text stored yet
  if (ctx.resume() && !story.resumeText && story.items.length) readResume(ctx.resume()).then(({ text: t }) => { setResumeText(t); changed(true); }, () => {});
  return wrap;
}
