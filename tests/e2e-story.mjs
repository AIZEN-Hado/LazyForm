// “Your story”: reads a real PDF resume, GitHub and a website, trains in the browser, drafts answers, fills a form.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'tests', 'out-story');
const EXT = path.join(OUT, 'ext-under-test');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.cpSync(path.join(ROOT, 'extension'), EXT, { recursive: true });
const mf = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json')));
mf.host_permissions = ['<all_urls>']; // test-only: headless can't click the permission prompt
mf.version_name = 'test';
fs.writeFileSync(path.join(EXT, 'manifest.json'), JSON.stringify(mf, null, 2));

const PORT = 8911;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '-d', path.join(ROOT, 'tests', 'fixtures2')], { stdio: 'ignore' });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// A made-up person
const RESUME = `<style>body{font:12px Arial;margin:30px}h1{font-size:20px}h2{font-size:14px;border-bottom:1px solid}ul{margin:2px 0 8px}.r{display:flex;justify-content:space-between}</style>
<h1>Rohan Example</h1><p>rohan@example.com | <a href="https://github.com/rohan-example">GitHub</a> | <a href="https://www.linkedin.com/in/rohan-example">LinkedIn</a> | <a href="http://127.0.0.1:${PORT}/portfolio.html">Portfolio</a></p>
<h2>EDUCATION</h2><div class="r"><span>Example Institute of Technology</span><span>2022 - 2026</span></div><p>B.Tech in Computer Science</p>
<h2>WORK EXPERIENCE</h2><div class="r"><b>Kartwheel</b><span>May 2026 - July 2026</span></div><p>Backend Engineering Intern</p>
<ul><li>Fixed an order page that timed out every evening by replacing one database query per cart item with a single query that loads the whole cart at once</li><li>Cut page load time from 9 seconds to under 1 second</li><li>Took over the release while my manager was on leave</li></ul>
<h2>PROJECTS</h2><div class="r"><b>BusLate | Flutter, Python</b><span>Mar 2025</span></div>
<ul><li>An app that predicts how late the college bus will be</li><li>Built the mobile app in Flutter and the prediction service in Python</li><li>Reached 140 students in the first month</li></ul>
<h2>ACHIEVEMENTS</h2><ul><li>Solved 412 problems on LeetCode</li></ul>
<h2>TECHNICAL SKILLS</h2><p>Python, Dart, SQL</p>`;

// The shape GitHub's API really answers with, trimmed
const REPOS = [
  { name: 'slow-query-finder', fork: false, private: false, description: 'Command line tool that lists the slowest database queries in a log file', language: 'Go', topics: ['postgresql'], stargazers_count: 12, html_url: 'https://github.com/rohan-example/slow-query-finder' },
  { name: 'BusLate', fork: false, private: false, description: 'Bus delay predictor', language: 'Dart', topics: [], stargazers_count: 3, html_url: 'https://github.com/rohan-example/BusLate' },
  { name: 'someone-elses-code', fork: true, private: false, description: 'A fork', language: 'C', topics: [], stargazers_count: 0, html_url: 'https://github.com/rohan-example/someone-elses-code' },
];

const ctx = await chromium.launchPersistentContext(path.join(OUT, 'profile'), {
  channel: 'chromium', headless: true, viewport: { width: 1200, height: 900 },
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
ctx.setDefaultTimeout(10000);
// Inside the setup page: GitHub's answers, and a stand-in for Chrome's built-in AI, which headless Chromium lacks.
// Requests to this machine go through; anything else fails, and every request is recorded.
await ctx.addInitScript((repos) => {
  if (!location.href.includes('options.html')) return;
  const real = window.fetch.bind(window);
  window.__asked = [];
  window.fetch = async (url, init) => {
    window.__asked.push({ url: String(url), init: JSON.stringify(init || {}) });
    if (/^http:\/\/127\.0\.0\.1/.test(url)) return real(url, init);
    if (String(url).startsWith('https://api.github.com/users/rohan-example/repos')) return new Response(JSON.stringify(repos));
    if (/\/repos\/rohan-example\/slow-query-finder\/readme$/.test(url)) return new Response('# Slow query finder\n\nReads a PostgreSQL log and prints the queries that cost the most time.\n\n## Features\n- Groups queries that differ only in their values\n\n## Install\n- go install and then run the binary on your machine');
    return new Response('{}', { status: 404 });
  };
  Object.defineProperty(window, 'LanguageModel', { configurable: true, value: { availability: async () => 'available', create: async () => ({ prompt: async () => window.__reply, destroy() {} }) } });
}, REPOS);

try {
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = new URL(sw.url()).host;
  await sw.evaluate(() => chrome.storage.local.set({ profile: { firstName: 'Rohan', email: 'rohan@example.com' }, settings: { autoNext: true, highlight: true, showPanel: true } }));

  const maker = await ctx.newPage();
  await maker.setContent(RESUME);
  const pdf = path.join(OUT, 'Rohan_Resume.pdf');
  await maker.pdf({ path: pdf });
  await maker.close();

  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`chrome-extension://${extId}/options.html`);
  await page.waitForSelector('#story-read');
  const story = () => sw.evaluate(async () => (await chrome.storage.local.get('story')).story);
  const until = async (ok) => { for (let i = 0; i < 100; i++) { const x = await story(); if (x && ok(x)) return x; await wait(150); } throw new Error('Never saved: ' + ok); };
  const requests = () => page.evaluate(() => window.__asked);
  const trained = () => page.waitForFunction(() => /^Trained on \d+ lines/.test(document.querySelector('.story-status')?.textContent || ''), null, { timeout: 20000 });

  // ------------------------------------------------------------ resume
  await page.setInputFiles('#resume-file', pdf);
  await trained();
  let s = await story();
  const item = (n) => s.items.find((i) => i.name === n);
  check('Uploading a PDF resume reads it without pressing anything', s.items.length === 3, s.items.map((i) => `${i.kind}:${i.name}`).join(', '));
  check('Job, role and wrapped lines are read correctly', item('Kartwheel')?.role === 'Backend Engineering Intern' && item('Kartwheel').lines.length === 3 && /single query that loads the whole cart at once$/.test(item('Kartwheel').lines[0]), JSON.stringify(item('Kartwheel')?.lines));
  check('Project and its tools are read correctly', item('BusLate')?.kind === 'project' && /Flutter/.test(item('BusLate').tech) && item('BusLate').lines.length === 3);
  check('Links inside the PDF are found', ['github.com/rohan-example', 'linkedin.com', 'portfolio.html'].every((u) => s.links.some((l) => l.includes(u))), s.links.join(' '));
  let asked = await requests();
  check('The whole resume text is kept for the AI, and can be read and changed', /Kartwheel/.test(s.resumeText) && /\n/.test(s.resumeText) && s.ready.resumeText === s.resumeText && (await page.inputValue('#story-resume-text')) === s.resumeText);
  check('Nothing went online while reading the resume', asked.length === 0, asked.map((a) => a.url).join(' '));
  check('A network was trained in the browser', s.net?.items.length === 3 && s.net.w[0].length > 1000, `${s.net?.rows} lines, final loss ${s.net?.loss}`);
  check('Drafts appear on the setup page', /Kartwheel/.test(await page.inputValue('#ans-challenge')) && /BusLate/.test(await page.inputValue('#ans-project')));
  check('With no lesson in the story it asks for one and invents nothing', (await page.inputValue('#ans-improve')) === '' && /Add a line/.test(await page.textContent('.story-answer:has(#ans-improve) .hint')));

  // ------------------------------------------------------------ GitHub
  check('GitHub name comes from the resume link', (await page.inputValue('#story-github')) === 'rohan-example');
  await page.fill('#story-github', 'https://github.com/rohan-example');
  await page.click('#story-find');
  await page.waitForSelector('.pick');
  check('GitHub projects are listed without forks', (await page.locator('.pick').count()) === 2);
  for (const b of await page.locator('.pick input').all()) await b.check();
  await page.click('text=Use these projects');
  await page.waitForFunction(() => /Added 2 projects/.test(document.querySelector('#story').textContent));
  await trained();
  s = await until((x) => x.net?.items.length === 4);
  check('Same project on the resume and GitHub is joined, not doubled', s.items.filter((i) => /buslate/i.test(i.name)).length === 1 && s.items.length === 4);
  check('README is learned from; install steps are skipped', /Groups queries/.test(item('slow-query-finder').more) && !/go install/.test(item('slow-query-finder').more));
  asked = await requests();
  check('Only GitHub was contacted, with no profile details', asked.length === 3 && asked.every((a) => a.url.startsWith('https://api.github.com/') && /"credentials":"omit"/.test(a.init) && !/@example|Kartwheel/i.test(a.url + a.init)), asked.map((a) => a.url).join(' '));

  // ------------------------------------------------------------ website
  await page.click('text=Read this page');
  await page.waitForFunction(() => /Read Rohan Example/.test(document.querySelector('#story').textContent));
  s = await until((x) => x.items.length === 5);
  check('A linked website is read without menus and footers', /late train/.test(item('Rohan Example')?.more) && !/navigation|rights reserved/.test(item('Rohan Example').more), JSON.stringify(item('Rohan Example')));
  check('README text and the list of public projects are kept for the AI', /Groups queries/.test(item('slow-query-finder').readme) && s.repos.length === 2, JSON.stringify(s.repos));
  await page.setInputFiles('#story-linkedin-file', pdf); // LinkedIn's own PDF is read the same way
  await page.waitForFunction(() => /Kartwheel/.test(document.querySelector('#story-linkedin').value));
  await page.fill('#story-linkedin', 'Backend intern who likes slow problems');
  await until((x) => x.ready.linkedin === 'Backend intern who likes slow problems');
  check('A LinkedIn PDF is read, and its text can be pasted or corrected', true);
  check('Sites that can’t be read are named', /linkedin\.com/.test(await page.textContent('#story')));

  // ------------------------------------------------------------ the user's own words
  await page.fill('#story-goal', 'I like finding out why something is slow');
  await page.fill('#story-notes', 'I once shipped a change without testing it on old phones, and I learned to always keep one on my desk');
  await page.fill('#ans-project', 'BusLate is mine from start to finish. I rode the bus for two weeks to collect the data.');
  await page.locator('#ans-project').blur();
  s = await until((x) => x.answers.project.edited && /old phones/.test(x.answers.improve.text || '') && /slow/.test(x.answers.why.text || ''));
  check('Notes and goal are used in new drafts, and an edited answer is kept', s.answers.project.text.startsWith('BusLate is mine'));
  check('Star count reads as a sentence', !/is the project has/.test(JSON.stringify(s.answers)));

  // Chrome's AI: a clean rewrite is accepted, one that adds a fact is refused
  await wait(1400); // the buttons are drawn again when training ends, so wait for the last one
  await trained();
  const before = await page.inputValue('#ans-challenge');
  const press = () => page.locator('.story-answer:has(#ans-challenge) button').click();
  await page.evaluate(() => { window.__reply = 'I led 25 engineers at Google and fixed the page.'; });
  await press();
  await page.waitForFunction(() => /kept yours/.test(document.querySelector('#toast').textContent));
  check('A rewrite that adds new facts is thrown away', (await page.inputValue('#ans-challenge')) === before);
  await page.evaluate(() => { window.__reply = 'The order page at Kartwheel timed out every evening. I got load time from 9 seconds to under 1 second.'; });
  // Chrome takes the focus off a button that is switched off, but not always before a quick rewrite is done. Here it never does
  await page.evaluate(() => { const b = document.querySelector('.story-answer:has(#ans-challenge) button'); Object.defineProperty(b, 'disabled', { set() {} }); b.focus(); b.click(); });
  await page.waitForFunction(() => /^The order page at Kartwheel/.test(document.querySelector('#ans-challenge').value));
  check('A rewrite that keeps to the facts is used', true);
  await wait(2500); // let the last training finish
  await page.locator('#story').screenshot({ path: path.join(OUT, 'story.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await wait(300);
  check('Section fits a phone-width window', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.click('#resume button:has-text("Remove")');
  await until((x) => x.resumeText === '' && x.ready.resumeText === '');
  check('Removing the resume removes its text too', true);
  check('No errors on the setup page', !errors.length, errors.join(' | '));

  // ------------------------------------------------------------ a real form, in auto-apply
  const url = `http://127.0.0.1:${PORT}/essays.html`;
  const form = await ctx.newPage();
  await form.goto(url);
  const tabId = await sw.evaluate(async (u) => (await chrome.tabs.query({})).find((t) => t.url === u).id, url);
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html?tabId=${tabId}`);
  await popup.click('#auto-start');
  await popup.waitForSelector('#auto-stop');
  await form.bringToFront();
  await form.waitForFunction(() => document.getElementById('chal').value !== '', null, { timeout: 15000 });
  await wait(500);
  const v = (id) => form.inputValue('#' + id);
  check('Challenge: the user’s version is used', (await v('chal')).startsWith('The order page at Kartwheel'), await v('chal'));
  check('Project: the user’s edited answer is used', (await v('proj')).startsWith('BusLate is mine from start'));
  check('Why this company: names it and stays within three sentences', /Globex/.test(await v('why')) && (await v('why')).split(/[.!?](?:\s|$)/).filter(Boolean).length <= 3, await v('why'));
  check('Ownership: fits the 140 character limit', (await v('own')).length > 20 && (await v('own')).length <= 140, await v('own'));
  check('Flutter: finds the right project', /BusLate/.test(await v('flutter')) && /Flutter/.test(await v('flutter')), await v('flutter'));
  check('Nursing: never claims experience that isn’t there', (await v('nurse')) === '', await v('nurse'));
  check('“DO NOT use AI” is left to the user', (await v('human')) === '');
  check('“Anything else?” is left alone', (await v('else')) === '');
  check('Drafts are marked for checking', await form.evaluate(() => ['chal', 'proj', 'why', 'own', 'flutter'].every((id) => document.getElementById(id).getAttribute('data-lazyform-mark') === 'review' || [...document.getElementById(id).attributes].some((a) => a.value === 'review'))));
  await form.screenshot({ path: path.join(OUT, 'form.png'), fullPage: true });
  await wait(6000);
  check('Next waits while drafts are unread', !(await form.evaluate(() => window.__clicks)).includes('n1'));
  await form.fill('#human', 'I like the work.');
  for (const id of ['chal', 'proj', 'why', 'own', 'flutter', 'human']) await form.click('#' + id);
  await form.waitForFunction(() => window.__clicks.includes('n1'), null, { timeout: 12000 }).catch(() => {});
  check('After the user has looked at each one, Next is pressed', (await form.evaluate(() => window.__clicks)).join() === 'n1');
} catch (e) {
  check('Unexpected error', false, e.stack);
} finally {
  await ctx.close();
  server.kill();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}
