// “Company answers”: reads a job post and a company site, matches the story, and asks a stand-in for OpenRouter.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'tests', 'out-company');
const EXT = path.join(OUT, 'ext-under-test');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.cpSync(path.join(ROOT, 'extension'), EXT, { recursive: true });
const mf = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json')));
mf.host_permissions = ['<all_urls>']; // test-only: headless can't click the permission prompt
mf.version_name = 'test';
fs.writeFileSync(path.join(EXT, 'manifest.json'), JSON.stringify(mf, null, 2));

const PORT = 8921;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '-d', path.join(ROOT, 'tests', 'fixtures2')], { stdio: 'ignore' });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? '  — ' + detail : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const KEY = 'sk-or-v1-made-up-key';
const STORY = {
  items: [
    { id: 'kart', kind: 'job', name: 'Kartwheel', role: 'Backend intern', on: true, lines: ['Fixed an order page that timed out every evening by replacing one database query per cart item with a single query', 'Cut page load time from 9 seconds to under 1 second'] },
    { id: 'bus', kind: 'project', name: 'BusLate', tech: 'Flutter Python', on: true, lines: ['Built the mobile app in Flutter and the prediction service in Python', 'Reached 140 students in the first month'] },
  ],
  goal: 'I like finding out why something is slow', answers: {}, net: null, links: [], notes: '',
};
STORY.ready = { items: STORY.items, goal: STORY.goal, net: null, answers: {} };
const PROFILE = { firstName: 'Rohan', lastName: 'Example', email: 'rohan@example.com', phone: '+91 98765 43210', skills: 'Python, Dart, SQL', education: [{ school: 'Example Institute', degree: 'B.Tech', fieldOfStudy: 'Computer Science' }] };
const POST = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures2', 'jobpost.html'), 'utf8');

// Stand-ins for the internet. Every request is recorded; addresses not listed here fail.
const standIn = ({ POST }) => {
  if (self.__asked) return;
  const real = self.fetch.bind(self);
  self.__asked = [];
  self.__mode = 'good';
  const good = {
    why: 'Globex helps corner shops deliver as fast as the big chains, and slow ordering is a problem I like. At Kartwheel I fixed an order page that timed out every evening and got it from 9 seconds to under 1 second.',
    fit: 'You need someone to find slow database queries. I did that at Kartwheel, where one query per cart item became a single query.',
    any: 'I like finding out why something is slow. At Kartwheel I cut page load time from 9 seconds to under 1 second.',
  };
  self.fetch = async (url, init = {}) => {
    url = String(url);
    if (url.startsWith('data:')) return real(url, init);
    self.__asked.push({ url, method: init.method || 'GET', headers: init.headers || {}, credentials: init.credentials, body: init.body || '' });
    if (url === 'https://jobs.globex.co/backend') return new Response(POST);
    if (url === 'https://jobs.globex.co/' || url === 'https://globex.co/') return new Response('<title>Globex</title><a href="/about">About</a><p>Globex started in 2019 with one shop in Pune.</p>');
    if (/globex\.co\/about$/.test(url)) return new Response('<title>About Globex</title><p>We build route planning tools that small shops can run from a phone.</p>');
    if (url === 'https://openrouter.ai/api/v1/key') return init.headers.Authorization.endsWith('made-up-key') ? new Response(JSON.stringify({ data: { free_model_daily_requests: { used: 8, limit: 50 } } })) : new Response('{}', { status: 401 });
    if (url === 'https://openrouter.ai/api/v1/chat/completions') {
      if (self.__mode === 'limit') return new Response('{}', { status: 429 });
      await new Promise((r) => setTimeout(r, self.__delay || 50));
      const qs = [...JSON.parse(init.body).messages[1].content.split('<questions>')[1].matchAll(/^\[(\d+)\] (.*)$/gm)];
      const text = qs.map(([, n, q]) => `[${n}]\n${self.__mode === 'lies' ? 'I have run Kubernetes clusters with Terraform for 5 years.' : /why do you want/i.test(q) ? good.why : /fit|hire|contribute/i.test(q) ? good.fit : /weakness/i.test(q) ? 'SKIP' : good.any}`).join('\n');
      const parts = text.match(/[\s\S]{1,40}/g);
      return new Response(': OPENROUTER PROCESSING\n\n' + parts.map((p) => `data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}\n\n`).join('') + 'data: [DONE]\n\n');
    }
    return new Response('', { status: 404 });
  };
};

const ctx = await chromium.launchPersistentContext(path.join(OUT, 'profile'), {
  channel: 'chromium', headless: true, viewport: { width: 1200, height: 900 },
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
ctx.setDefaultTimeout(10000);

try {
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = new URL(sw.url()).host;
  await sw.evaluate((d) => chrome.storage.local.set(d), { profile: PROFILE, story: STORY, settings: { autoNext: true, highlight: true, showPanel: true } });
  await sw.evaluate(standIn, { POST });
  const stored = (k) => sw.evaluate(async (key) => (await chrome.storage.local.get(key))[key], k);
  const until = async (fn, what) => { for (let i = 0; i < 80; i++) { const x = await fn(); if (x) return x; await wait(100); } throw new Error('Never happened: ' + what); };
  const asked = (where) => where.evaluate(() => self.__asked);

  const formUrl = `http://127.0.0.1:${PORT}/jobpost.html`;
  const openForm = async () => {
    const form = await ctx.newPage();
    await form.goto(formUrl);
    const tabId = await sw.evaluate(async (u) => (await chrome.tabs.query({})).filter((t) => t.url === u).pop().id, formUrl);
    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${extId}/popup.html?tabId=${tabId}`);
    await popup.click('#auto-start');
    await popup.waitForSelector('#auto-stop');
    await form.bringToFront();
    await form.waitForFunction(() => document.getElementById('fn').value !== '', null, { timeout: 15000 });
    await wait(400);
    return { form, v: (id) => form.inputValue('#' + id), close: async () => { await popup.close(); await form.close(); } };
  };

  // ------------------------------------------------------------ off by default
  let f = await openForm();
  await wait(800);
  check('Switched off: a form contacts nobody', (await asked(sw)).length === 0, JSON.stringify(await asked(sw)));
  check('Switched off: the offline draft is used', /finding out why something is slow/.test(await f.v('why')), await f.v('why'));
  await f.close();

  // ------------------------------------------------------------ setup page
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(standIn, { POST });
  await page.goto(`chrome-extension://${extId}/options.html`);
  await page.waitForSelector('#ai-on');
  check('AI answers start switched off, with the key box hidden', !(await page.isChecked('#ai-on')) && !(await page.isVisible('#ai-key')));
  await page.fill('#co-link', 'http://192.168.1.1/admin');
  await page.click('#co-read');
  await page.waitForFunction(() => /full link/.test(document.querySelector('#company').textContent));
  await page.fill('#co-link', 'jobs.globex.co/backend');
  await page.click('#co-read');
  await page.waitForSelector('.co-head');
  const card = () => page.textContent('#co-card');
  let text = await card();
  check('Job link: company, job and what it does are found', /Globex/.test(text) && /9,000 small grocery shops/.test(text) && /corner shops deliver/.test(text), text.slice(0, 400));
  check('The company’s own pages are read too', /route planning tools/.test(text));
  check('Perks and page text for other tools are left out', !/lunch|insurance|best company/.test(text));
  check('Shows where the story matches the job', /Kartwheel: Fixed an order page/.test(text) && /BusLate: Built the mobile app/.test(text));
  check('Kubernetes is listed as not in the story', (await page.textContent('[data-id="gaps"]')).includes('Kubernetes'));
  let a = await asked(page);
  check('Private network addresses were never opened, and no cookies were sent', a.every((x) => x.url.startsWith('https://') && x.credentials === 'omit') && !a.some((x) => /192\.168/.test(x.url)), a.map((x) => x.url).join(' '));

  await page.click('#co-write-company');
  await page.waitForFunction(() => /Switch on AI answers/.test(document.querySelector('#toast').textContent));
  check('Nothing is written until it is switched on', !(await asked(page)).some((x) => /openrouter/.test(x.url)));

  await page.check('#ai-on');
  await page.fill('#ai-key', 'wrong');
  await page.click('#ai-check');
  await page.waitForFunction(() => /didn’t accept/.test(document.querySelector('#company').textContent));
  await page.fill('#ai-key', KEY);
  await page.click('#ai-check');
  await page.waitForFunction(() => /42 free requests left/.test(document.querySelector('#company').textContent));
  check('A wrong key is refused and a good one shows what is left today', true);

  await page.click('#co-write-company');
  await page.waitForFunction(() => /corner shops/.test(document.querySelector('#co-company0')?.value || ''));
  await page.waitForFunction(() => document.querySelector('#co-write-company')?.textContent === 'Write all of these');
  a = (await asked(page)).filter((x) => /chat\/completions/.test(x.url));
  const bodies = a.map((x) => JSON.parse(x.body));
  const everything = a.map((x) => x.body).join('');
  check('Only approved free models are asked, at no cost, without training', bodies.every((b) => [b.model, ...(b.models || [])].filter(Boolean).every((m) => /^(z-ai\/glm-5\.3|google\/gemma-4-[\w-]+):free$/.test(m)) && b.provider.data_collection === 'deny' && b.provider.zdr === true && b.provider.max_price.prompt === 0));
  check('Name, email, phone and school are not sent', !/rohan|example\.com|98765|Example Institute/i.test(everything));
  check('Nine questions take two requests, not nine', a.length === 2, String(a.length));
  check('The key goes only to OpenRouter', (await asked(page)).every((x) => /openrouter\.ai/.test(x.url) || !JSON.stringify(x).includes(KEY)));
  check('“See what was sent” shows the real message', (await page.textContent('#co-sent')) === bodies.at(-1).messages[1].content);

  await page.evaluate(() => { self.__mode = 'lies'; });
  await page.fill('#co-own', 'What would your first project with us be?');
  await page.click('#co-ask');
  await page.waitForFunction(() => /Nothing usable came back/.test(document.querySelector('#co-card').textContent));
  check('An answer that claims Kubernetes experience is thrown away', !/5 years/.test(await page.evaluate(() => [...document.querySelectorAll('#co-card textarea')].map((t) => t.value).join(' '))));
  check('It gets one more try, then stops', (await asked(page)).filter((x) => /chat\/completions/.test(x.url)).length === 4);
  await page.evaluate(() => { self.__mode = 'good'; });

  const mine = 'I grew up above a corner shop, so this one is personal.';
  await page.fill('#co-company0', mine);
  await page.locator('#co-company0').blur();
  await until(async () => (await stored('companies'))?.globex?.answers['Why do you want to work here?']?.edited, 'edited answer saved');
  await page.locator('#company').screenshot({ path: path.join(OUT, 'company.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await wait(300);
  check('Section fits a phone-width window', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('#company').screenshot({ path: path.join(OUT, 'company-phone.png') });
  await page.setViewportSize({ width: 1200, height: 900 });

  const [download] = await Promise.all([page.waitForEvent('download'), page.click('text=Export backup')]);
  const backup = fs.readFileSync(await download.path(), 'utf8');
  check('A backup holds the company answers but not the key', backup.includes(mine) && !backup.includes(KEY));
  check('No errors on the setup page', !errors.length, errors.join(' | '));

  // ------------------------------------------------------------ on a job form
  await sw.evaluate(() => { self.__delay = 2500; });
  f = await openForm();
  check('The user’s own answer for this company is used at once', (await f.v('why')) === mine, await f.v('why'));
  const early = await f.v('contrib');
  await f.form.click('#self');
  await f.form.keyboard.type('Hi, ');
  await f.form.waitForFunction(() => /single query/.test(document.getElementById('contrib').value) && /^You need/.test(document.getElementById('contrib').value), null, { timeout: 12000 });
  check('An answer about the job replaces the draft when it arrives', true, early);
  check('A box the user has started is not touched', /^.*Hi, .*$/s.test(await f.v('self')) && !(await f.v('self')).startsWith('I like finding'), await f.v('self'));
  check('The cursor stays where the user was typing', (await f.form.evaluate(() => document.activeElement.id)) === 'self');
  const sentByForm = (await asked(sw)).filter((x) => /chat\/completions/.test(x.url)).map((x) => x.body).join('');
  check('Kubernetes, pay, “no AI” and “anything else” questions are not sent', sentByForm && !/Describe your experience with Kubernetes|What salary|ChatGPT|Anything else you/.test(sentByForm));
  const left = await Promise.all(['k8s', 'pay', 'human', 'else'].map(f.v));
  check('Those are left for the user', left.every((x) => x === ''), left.join(' / '));
  check('Email shown on the page is not passed on', !/rohan@|example\.com/i.test(sentByForm));
  await wait(6000);
  check('Next waits while answers are unread', await f.form.evaluate(() => [...document.querySelectorAll('textarea')].some((t) => [...t.attributes].some((x) => x.value === 'review'))));
  await f.form.screenshot({ path: path.join(OUT, 'form.png'), fullPage: true });
  await f.close();

  // ------------------------------------------------------------ when it can't be reached
  await sw.evaluate(() => { self.__delay = 50; self.__mode = 'limit'; });
  f = await openForm();
  await wait(2500);
  check('Free limit used up: the offline draft stays', /Kartwheel/.test(await f.v('fit')), await f.v('fit'));
  await f.close();
} catch (e) {
  check('Unexpected error', false, e.stack);
} finally {
  await ctx.close();
  server.kill();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}
