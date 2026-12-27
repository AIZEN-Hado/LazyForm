// “Company answers”: reads a job post and a company site, matches the story, and asks stand-ins for AI services.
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
STORY.resumeText = 'Rohan Example\nrohan@example.com | +91 98765 43210\nDate of Birth: 01/02/2003\nEXPERIENCE\nBackend intern, Kartwheel, 2024\nEDUCATION\nB.Tech, Riverside Institute, 2021-2025\nACHIEVEMENTS\nWon the 2023 campus hackathon with a queue simulator';
STORY.linkedin = 'Rohan Example\nBackend intern who likes slow problems';
STORY.repos = ['BusLate: bus delays (Dart)', 'queue-sim: a queue simulator (Rust)'];
STORY.ready = { items: STORY.items, goal: STORY.goal, net: null, answers: {}, resumeText: STORY.resumeText, linkedin: STORY.linkedin, repos: STORY.repos };
const PROFILE = { firstName: 'Rohan', lastName: 'Example', email: 'rohan@example.com', phone: '+91 98765 43210', skills: 'Python, Dart, SQL', education: [{ school: 'Riverside Institute', degree: 'B.Tech', fieldOfStudy: 'Computer Science' }] };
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
    const auth = init.headers?.Authorization || init.headers?.['x-api-key'] || '';
    if (url === 'https://openrouter.ai/api/v1/models') return new Response(JSON.stringify({ data: [{ id: 'maker/big-writer', name: 'Maker: Big Writer', created: 5 }, { id: 'maker/other:free', name: 'Trains on you', created: 9 }, { id: 'maker/draws', architecture: { output_modalities: ['image'] } }] }));
    if (url === 'https://api.openai.com/v1/models') return /sk-proj-made-up$/.test(auth) ? new Response(JSON.stringify({ data: [{ id: 'gpt-6.2-sol', created: 3 }, { id: 'gpt-6.1-terra', created: 2 }, { id: 'text-embedding-3-large', created: 9 }] })) : new Response(JSON.stringify({ error: { message: `Incorrect API key provided: ${auth}` } }), { status: 401 });
    if (url === 'https://api.anthropic.com/v1/models?limit=100') return new Response(JSON.stringify({ data: [{ id: 'claude-sonnet-5-6', display_name: 'Claude Sonnet 5.6', created_at: '2026-11-01T00:00:00Z' }, { id: 'claude-opus-5-6', display_name: 'Claude Opus 5.6', created_at: '2026-11-01T00:00:00Z' }] }));
    if (url === 'http://localhost:11434/v1/models') return new Response(JSON.stringify({ object: 'list', data: [{ id: 'llama-made-up:8b' }] }));
    if (url === 'https://api.anthropic.com/v1/messages') {
      const said = JSON.parse(init.body).messages[0].content[1].text.match(/^\[\d+\]/gm).map((n) => `${n}\n${good.any}`).join('\n');
      return new Response([{ type: 'message_start' }, { type: 'content_block_delta', delta: { type: 'text_delta', text: said } }, { type: 'message_delta', delta: { stop_reason: 'end_turn' } }].map((d) => `event: ${d.type}\ndata: ${JSON.stringify(d)}\n\n`).join(''));
    }
    if (/^(https:\/\/(openrouter\.ai\/api|api\.openai\.com)|http:\/\/localhost:11434)\/v1\/chat\/completions$/.test(url)) {
      if (init.body.length > (self.__fits || Infinity)) return new Response(JSON.stringify({ error: { message: 'This model’s maximum context length is 8192 tokens' } }), { status: 400 });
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
  const offered = () => page.$$eval('#ai-models option', (o) => o.map((x) => x.value).join());
  check('OpenRouter: the two checked free models come first, and free ones that may train on a resume aren’t offered', (await offered()) === 'free:private,free:fast,maker/big-writer' && (await page.inputValue('#ai-models')) === 'free:private', await offered());
  await page.locator('#ai-preview > summary').click();
  await page.waitForFunction(() => document.querySelector('#ai-preview-text').textContent); // filled in just after it opens
  const shown = await page.textContent('#ai-preview-text');
  check('Everything it will get can be read beforehand: resume, LinkedIn, GitHub and notes', /campus hackathon/.test(shown) && /likes slow problems/.test(shown) && /queue-sim/.test(shown) && /finding out why/.test(shown), shown);

  await page.click('#co-write-company');
  await page.waitForFunction(() => /corner shops/.test(document.querySelector('#co-company0')?.value || ''));
  await page.waitForFunction(() => document.querySelector('#co-write-company')?.textContent === 'Write all of these');
  a = (await asked(page)).filter((x) => /chat\/completions/.test(x.url));
  const bodies = a.map((x) => JSON.parse(x.body));
  const everything = a.map((x) => x.body).join('');
  check('Only approved free models are asked, at no cost, without training', bodies.every((b) => [b.model, ...(b.models || [])].filter(Boolean).every((m) => /^(z-ai\/glm-5\.3|google\/gemma-4-[\w-]+):free$/.test(m)) && b.provider.data_collection === 'deny' && b.provider.zdr === true && b.provider.max_price.prompt === 0));
  check('The whole resume, LinkedIn and GitHub go along', bodies.every((b) => /campus hackathon/.test(b.messages[1].content) && /Riverside Institute/.test(b.messages[1].content) && /likes slow problems/.test(b.messages[1].content) && /queue-sim/.test(b.messages[1].content)));
  check('Name, email, phone and birth date are not sent', !/rohan|example\.com|98765|01\/02\/2003/i.test(everything));
  check('The background comes first and is the same each time, so services can remember it', new Set(bodies.map((b) => b.messages[1].content.split('</about_me>')[0])).size === 1);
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

  // ---------------------------------------------------------- other people's keys
  const askOne = async (q) => { const before = (await asked(page)).length; await page.fill('#co-own', q); await page.click('#co-ask'); await page.waitForFunction((t) => [...document.querySelectorAll('#co-card label')].some((l) => l.textContent.includes(t)) && document.querySelector('#co-ask').textContent !== 'Writing…', q); await until(async () => (await asked(page)).length > before, 'asked'); await wait(300); return (await asked(page)).slice(before); };
  const say = () => page.evaluate(() => document.querySelector('.ai-setup').textContent);
  await page.fill('#ai-key', 'sk-proj-wrong');
  check('A pasted OpenAI key picks OpenAI by itself', (await page.inputValue('#ai-provider')) === 'openai');
  await page.click('#ai-check');
  await page.waitForFunction(() => /OpenAI didn’t accept that key/.test(document.querySelector('.ai-setup').textContent));
  check('An error never repeats the key', !(await say()).includes('sk-proj-wrong'));
  await page.fill('#ai-key', 'sk-proj-made-up');
  await page.click('#ai-check');
  await page.waitForFunction(() => /Connected to OpenAI/.test(document.querySelector('.ai-setup').textContent));
  check('OpenAI: models that can’t write are left out, and a sensible one is picked', (await offered()) === 'gpt-6.2-sol,gpt-6.1-terra' && (await page.inputValue('#ai-models')) === 'gpt-6.1-terra', await offered());
  let one = (await askOne('What do you like fixing?'))[0];
  let sentBody = JSON.parse(one.body);
  check('OpenAI: asked in the plain format every such service accepts', one.url === 'https://api.openai.com/v1/chat/completions' && one.headers.Authorization === 'Bearer sk-proj-made-up' && Object.keys(sentBody).sort().join() === 'messages,model,stream', Object.keys(sentBody).join());

  const fits = one.body.length - 150;
  await page.evaluate((n) => { self.__fits = n; }, fits);
  const tries = await askOne('What slow thing are you proud of fixing?');
  const sizes = tries.map((x) => x.body.length);
  check('Too long for the model: tried again with less, and it still answers', sizes.length >= 2 && sizes.at(-1) <= fits && /finding out why/.test(tries.at(-1).body) && sizes.every((n, i) => !i || n < sizes[i - 1]), sizes.join());
  await page.evaluate(() => { self.__fits = 0; });

  await page.fill('#ai-key', 'sk-ant-made-up');
  await page.click('#ai-check');
  await page.waitForFunction(() => /Connected to Anthropic/.test(document.querySelector('.ai-setup').textContent));
  one = (await askOne('What kind of bug do you enjoy?'))[0];
  sentBody = JSON.parse(one.body);
  check('Claude: asked in its own format, with the background marked to be remembered', one.url === 'https://api.anthropic.com/v1/messages' && one.headers['x-api-key'] === 'sk-ant-made-up' && !one.headers.Authorization && one.headers['anthropic-version'] && sentBody.model === 'claude-opus-5-6' && sentBody.max_tokens > 0 && !('temperature' in sentBody) && sentBody.messages[0].content[0].cache_control && /<about_me>/.test(sentBody.messages[0].content[0].text), one.body.slice(0, 200));

  await page.selectOption('#ai-provider', 'custom');
  check('Changing the service empties the key box', (await page.inputValue('#ai-key')) === '' && await page.isVisible('#ai-url'));
  await page.fill('#ai-url', 'http://example.com/v1');
  await page.click('#ai-check');
  await page.waitForFunction(() => /has to start with https/.test(document.querySelector('.ai-setup').textContent));
  await page.fill('#ai-url', 'localhost:11434/v1');
  await page.click('#ai-check');
  await page.waitForFunction(() => /Connected to localhost/.test(document.querySelector('.ai-setup').textContent));
  one = (await askOne('What is the last thing you made faster?'))[0];
  check('A model on this computer works without a key', one.url === 'http://localhost:11434/v1/chat/completions' && !one.headers.Authorization && JSON.parse(one.body).model === 'llama-made-up:8b');
  const where = { 'sk-proj-': 'api.openai.com', 'sk-ant-': 'api.anthropic.com', 'sk-or-': 'openrouter.ai' };
  check('Each key went only to its own service', (await asked(page)).every((x) => Object.entries(where).every(([k, host]) => !JSON.stringify(x.headers).includes(k) || new URL(x.url).host === host)));
  await page.locator('.ai-setup').screenshot({ path: path.join(OUT, 'ai-setup.png') });

  await page.selectOption('#ai-provider', 'openrouter');
  await page.fill('#ai-key', KEY);
  await page.click('#ai-check');
  await page.waitForFunction(() => /42 free requests left/.test(document.querySelector('#company').textContent));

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
  await sw.evaluate(async () => {
    self.__delay = 2500;
    const { companies } = await chrome.storage.local.get('companies');
    // so these have to be written on the form
    ['How would you contribute to our team?', 'How are you a good fit for this role?'].forEach((q) => delete companies.globex.answers[q]);
    await chrome.storage.local.set({ companies });
  });
  f = await openForm();
  check('The user’s own answer for this company is used at once', (await f.v('why')) === mine, await f.v('why'));
  const early = await f.v('fit');
  await f.form.click('#self');
  await f.form.keyboard.type('Hi, ');
  await f.form.waitForFunction(() => ['fit', 'contrib'].every((id) => /^You need/.test(document.getElementById(id).value)), null, { timeout: 12000 });
  check('An answer about the job replaces the draft when it arrives', early.length > 20 && !/^You need/.test(early), early);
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
  check('Free limit used up: the offline draft stays', /Kartwheel/.test(await f.v('fit')) && !/^You need/.test(await f.v('fit')), await f.v('fit'));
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
