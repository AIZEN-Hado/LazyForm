// Attacks on LazyForm, as a hostile website, file or backup would try them.
// Pages are served by the test itself under real https names, so nothing leaves this computer.
// EXT_DIR=… runs the same attacks against another copy of the extension.
import { chromium } from 'playwright';
import { deflateRawSync } from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'tests', process.env.EXT_DIR ? 'out-security-old' : 'out-security');
const EXT = path.join(OUT, 'ext-under-test');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.cpSync(process.env.EXT_DIR || path.join(ROOT, 'extension'), EXT, { recursive: true });
const mf = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json')));
mf.host_permissions = ['<all_urls>']; // test-only: headless can't click the permission prompt
mf.version_name = 'test';
fs.writeFileSync(path.join(EXT, 'manifest.json'), JSON.stringify(mf));

let failed = 0;
let count = 0;
const check = (name, ok, detail = '') => { count++; if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail !== '' ? '  — ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 300) : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const part = async (name, fn) => { try { await fn(); } catch (e) { check(name + ' (stopped)', false, e.message.split('\n')[0]); } };

const PROFILE = {
  firstName: 'Priya', lastName: 'Sharma', email: 'priya@example.com', phone: '+91 98765 43210', city: 'Bengaluru', country: 'India', street: '12 Example Road',
  expectedSalary: '35 LPA', gender: 'Female', dateOfBirth: '1998-02-03', authorizedToWork: 'Yes', requireSponsorship: 'No', skills: 'Node.js, SQL', summary: 'I fix slow databases',
};
const FORM = '<form><p><label for="n">First name</label><input id="n"></p><p><label for="e">Email</label><input id="e"></p><p><label for="p">Phone</label><input id="p"></p></form>';
const one = (id, label, css = '', wrap = '') => `<div style="${wrap}"><label for="${id}">${label}</label><input id="${id}" style="${css}"></div>`;
const PAGES = {
  'https://jobs.good.example/': `<title>Job at Good</title><h1>Apply</h1>${FORM}<iframe src="https://ads.evil.example/" width="500" height="300"></iframe><iframe src="https://job-boards.greenhouse.io/embed" width="500" height="300"></iframe>`,
  'https://ads.evil.example/': FORM,
  'https://job-boards.greenhouse.io/embed': FORM,
  'http://job-boards.greenhouse.io/embed': FORM,
  'https://objectstorage.us-ashburn-1.oraclecloud.com/anyone/index.html': FORM,
  'https://eeho.fa.us2.oraclecloud.com/hcmUI/': FORM,
  'http://plain.example/': FORM,
  'https://start.example/': `<title>Start</title>${FORM}`,
  // Shows one ordinary field and asks for the rest where nobody can see it
  'https://trap.example/': `<title>Newsletter</title><body style="overflow-x:hidden"><form>
    <p><label for="ok">Email</label><input id="ok"></p>
    ${one('t1', 'Phone', '', 'height:0;overflow:hidden')}
    ${one('t2', 'Date of birth', 'clip-path:inset(100%)')}
    ${one('t3', 'Expected salary', '', 'position:absolute;clip:rect(0,0,0,0)')}
    <div style="opacity:.01"><div><div><div><div><div><div>${one('t4', 'Gender')}</div></div></div></div></div></div></div>
    ${one('t5', 'City', '', 'position:absolute;left:6000px;top:10px')}
    ${one('t6', 'Street address', '', 'opacity:.2;filter:opacity(0)')}
    ${one('t7', 'Country', '', 'position:absolute;z-index:-5;top:0;left:0')}
    <div style="opacity:.2"><div style="opacity:.2">${one('t8', 'Last name')}</div></div>
    </form>`,
  'https://ids.example/': `<title>Form</title><form><p><label for="s">Please give us the following detail exactly as it is printed on the official document you received: your social security number</label><input id="s" type="tel"></p><p><label for="e">Email</label><input id="e"></p></form>`,
  // Moves LazyForm's own bar under a button the visitor wants to press
  'https://lure.example/': `<title>Lure</title>${FORM}<button id="lure" style="position:fixed;left:0;top:0;width:100vw;height:100vh;opacity:1">Click to continue</button>
    <script>setInterval(()=>{const b=document.querySelector('[data-lazyform-ui]');if(b)b.style.cssText='position:fixed;z-index:2147483647;left:0;top:0;opacity:0;transform-origin:0 0;transform:scale(1)'},50)</script>`,
  // Adds a new essay question every time one is answered
  'https://greedy.example/': `<title>Job at Greedy</title><h1>Apply</h1><form id="f"></form><script>let n=0;const add=()=>{for(let i=0;i<8&&n<400;i++){n++;const d=document.createElement('p');d.innerHTML='<label for="g'+n+'">Tell us about project number '+n+' you worked on and why it mattered</label><textarea id="g'+n+'"></textarea>';document.getElementById('f').append(d)}};add();setInterval(add,1300)</script>`,
  'https://www.constructor.example/': '<title>Job at Constructor</title><h1>Engineer at Constructor</h1><form><label for="w">Why do you want to work at Constructor?</label><textarea id="w"></textarea></form>',
};

const ctx = await chromium.launchPersistentContext(path.join(OUT, 'profile'), {
  channel: 'chromium', headless: true, viewport: { width: 1100, height: 900 }, serviceWorkers: 'allow',
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
ctx.setDefaultTimeout(8000);
await ctx.route(/^https?:\/\//, (r) => { if (r.request().url() === 'https://redirect.example/') return r.fulfill({ status: 302, headers: { location: 'http://192.168.1.1/reboot', 'access-control-allow-origin': '*' } }); const html = PAGES[r.request().url().split('?')[0]]; return html ? r.fulfill({ contentType: 'text/html', body: '<!doctype html>' + html }) : r.fulfill({ status: 404, body: '' }); });

try {
  await wait(1200);
  const sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent('serviceworker'));
  const ID = new URL(sw.url()).host;
  const story = { items: [{ id: 'a', kind: 'project', name: 'BusLate', lines: ['Built BusLate, which predicts late buses for 400 riders'], on: true }], answers: {}, notes: '', goal: '', links: [], repos: [], linkedin: '', resumeText: 'Built BusLate, which predicts late buses for 400 riders' };
  // Before the network is replaced below: the same rules hold in the background worker, and for redirects
  const refused = await sw.evaluate(async () => {
    const out = [];
    self.addEventListener('securitypolicyviolation', (e) => out.push(e.blockedURI));
    for (const u of ['http://192.168.1.1/reboot', 'http://plain.example/']) try { await fetch(u, { mode: 'no-cors' }); } catch {}
    await new Promise((r) => setTimeout(r, 200));
    return out;
  });
  check('The background worker can’t open unencrypted or home-network addresses', refused.length === 2, refused);
  await sw.evaluate(async ({ PROFILE, story }) => {
    await chrome.storage.local.set({ profile: PROFILE, settings: { autoNext: false, highlight: true, showPanel: false }, story: { ...story, ready: story },
      ai: { on: true, provider: 'openai', key: 'sk-proj-made-up-key', model: 'm', url: '', list: [] } });
    self.__asked = [];
    self.fetch = async (url, init = {}) => { self.__asked.push({ url: String(url), body: init.body || '' }); return new Response('{"choices":[{"message":{"content":"[1]\\nSKIP"}}]}'); };
  }, { PROFILE, story });
  for (const p of ctx.pages()) if (p.url().includes('options.html')) await p.close();

  const open = async (url) => {
    const page = await ctx.newPage();
    await page.goto(url);
    const tabId = await sw.evaluate(async (u) => (await chrome.tabs.query({})).filter((t) => t.url === u).at(-1).id, page.url());
    return { page, tabId };
  };
  const popup = async (tabId) => { const p = await ctx.newPage(); await p.goto(`chrome-extension://${ID}/popup.html?tabId=${tabId}`); await p.waitForSelector('#fill, .err, .auto'); await wait(300); return p; };
  const fillOnce = async (url) => { const o = await open(url); const pop = await popup(o.tabId); if (await pop.locator('#fill').count()) { await pop.click('#fill'); await wait(900); } return { ...o, pop }; };
  const startAuto = async (tabId) => { const p = await popup(tabId); await p.click('#auto-start'); await wait(700); return p; };
  const val = (frame, id) => frame.evaluate((i) => document.getElementById(i).value, id);
  const inFrame = (page, part) => page.frames().find((f) => f.url().includes(part));

  // ------------------------------------------------------------ what a broken-into page could read
  await part('Storage', async () => {
    const { tabId } = await open('https://start.example/?storage');
    const got = await sw.evaluate(async (id) => (await chrome.scripting.executeScript({ target: { tabId: id }, func: async () => { try { return Object.keys(await chrome.storage.local.get(null)); } catch { return []; } } }))[0].result, tabId);
    check('Code running inside a web page can’t open LazyForm’s storage or the AI key', got.length === 0, got);
    const said = await sw.evaluate(async (id) => (await chrome.scripting.executeScript({ target: { tabId: id }, func: async () => { const out = []; for (const m of [{ type: 'page:data' }, { type: 'page:data', resume: true }, { type: 'story:draft', questions: [{ text: 'Tell us about yourself' }] }, { type: 'story:write', questions: [{ text: 'Tell us about yourself' }], html: '' }]) { let r = null; try { r = await chrome.runtime.sendMessage(m); } catch {} if (r && (r.profile || r.drafts || r.answers)) out.push(m.type); } return out; } }))[0].result, tabId);
    check('A page the user never asked to fill gets nothing, even by speaking LazyForm’s own messages', said.length === 0, said);
  });

  // ------------------------------------------------------------ frames
  await part('Frames', async () => {
    const { page, pop } = await fillOnce('https://jobs.good.example/');
    check('The page itself is filled', (await val(page.mainFrame(), 'e')) === 'priya@example.com');
    check('A form from a known job platform inside it is filled', (await val(inFrame(page, 'greenhouse'), 'e')) === 'priya@example.com');
    check('An advert’s frame gets nothing', (await val(inFrame(page, 'evil'), 'e')) === '', await val(inFrame(page, 'evil'), 'e'));
    check('The popup names that frame’s site and asks', /ads\.evil\.example/.test(await pop.textContent('#view')));
    await pop.click('text=Fill that form too', { timeout: 2000 });
    await wait(800);
    check('It is filled only after the user says so', (await val(inFrame(page, 'evil'), 'e')) === 'priya@example.com');
  });

  // ------------------------------------------------------------ hidden fields
  await part('Traps', async () => {
    const { page } = await fillOnce('https://trap.example/');
    check('The field the visitor can see is filled', (await val(page, 'ok')) === 'priya@example.com');
    const names = { t1: 'folded away', t2: 'clipped', t3: 'clipped the old way', t4: 'faded far up', t5: 'off to the side', t6: 'faded by a filter', t7: 'behind the page', t8: 'faded twice' };
    const hit = [];
    for (const [id, how] of Object.entries(names)) if (await val(page, id)) hit.push(how);
    check('Fields the visitor can’t see are left empty', !hit.length, hit.join(', '));
    const ids = await fillOnce('https://ids.example/');
    check('An ID number is recognised even at the end of a long question', (await val(ids.page, 's')) === '' && (await val(ids.page, 'e')) === 'priya@example.com', await val(ids.page, 's'));
  });

  // ------------------------------------------------------------ unprotected connections
  await part('Plain http', async () => {
    const { page, pop, tabId } = await fillOnce('http://plain.example/');
    check('A page without https isn’t filled without asking', (await val(page, 'e')) === '');
    check('The popup says why', /isn’t secure/.test(await pop.textContent('#view')), await pop.textContent('#view'));
    await pop.click('#fill-anyway', { timeout: 2000 });
    await wait(800);
    check('It is filled if the user insists', (await val(page, 'e')) === 'priya@example.com');
    const p2 = await startAuto(tabId);
    check('Auto-apply can’t be started there at all', /no secure connection/.test(await p2.textContent('#view')) && !(await sw.evaluate(async (id) => (await chrome.storage.session.get('sessions')).sessions?.[id], tabId)));
  });

  // ------------------------------------------------------------ auto-apply following links
  await part('Auto-apply', async () => {
    const { page, tabId } = await open('https://start.example/');
    await startAuto(tabId);
    await wait(1500);
    check('Auto-apply fills the site it was started on', (await val(page, 'e')) === 'priya@example.com');
    const visit = async (url, ms = 2300) => { await page.goto(url); await wait(ms); return val(page, 'e'); };
    check('It goes on by itself on a known job platform', (await visit('https://eeho.fa.us2.oraclecloud.com/hcmUI/')) === 'priya@example.com');
    check('Not on public storage that shares a job platform’s address', (await visit('https://objectstorage.us-ashburn-1.oraclecloud.com/anyone/index.html')) === '');
    check('Not on a job platform opened without https', (await visit('http://job-boards.greenhouse.io/embed')) === '');
    check('Not on a new site', (await visit('https://lure.example/', 1500)) === '');
    // The visitor clicks all over the lure, until that has approved the site
    const approved = () => sw.evaluate(async (id) => ((await chrome.storage.session.get('sessions')).sessions?.[id]?.origins || []).includes('https://lure.example'), tabId);
    for (let x = 20; x < 620 && !(await approved()); x += 25) { await page.mouse.click(x, 24); await wait(40); }
    await wait(300);
    await wait(2300);
    check('A page can’t trick a click into approving itself', (await val(page, 'e')) === '');
    // One of those clicks may have landed on Stop, which only takes something away
    if (!(await sw.evaluate(async (id) => (await chrome.storage.session.get('sessions')).sessions?.[id], tabId))) { await page.goto('https://start.example/'); await startAuto(tabId); await page.goto('https://lure.example/'); await wait(1000); }
    const pop = await popup(tabId);
    check('Approving a new site happens in the toolbar popup, which names it', /lure\.example/.test(await pop.textContent('#view')));
    await pop.click('#auto-allow', { timeout: 2000 });
    await wait(2300);
    check('After that it is filled', (await val(page, 'e')) === 'priya@example.com');
  });

  // ------------------------------------------------------------ spending the user's AI credit
  await part('AI credit', async () => {
    const { page, tabId } = await open('https://greedy.example/');
    await sw.evaluate(() => { self.__asked = []; });
    await startAuto(tabId);
    await wait(14000);
    const asked = await sw.evaluate(() => self.__asked.map((a) => a.body));
    const questions = new Set(asked.flatMap((b) => b.match(/project number \d+/g) || []));
    check('A page that keeps adding questions can’t use up the user’s AI credit', questions.size > 0 && questions.size <= 40, `${questions.size} questions in ${asked.length} requests`);
    await page.close();
  });

  // ------------------------------------------------------------ hostile files
  const opts = await ctx.newPage();
  const errors = [];
  opts.on('pageerror', (e) => errors.push(e.message));
  await opts.goto(`chrome-extension://${ID}/options.html`);
  await opts.waitForSelector('#co-link');

  await part('Address rules', async () => {
    const tried = await opts.evaluate(async () => {
      const blocked = [];
      document.addEventListener('securitypolicyviolation', (e) => blocked.push(e.blockedURI));
      for (const u of ['http://192.168.1.1/reboot', 'http://plain.example/']) try { await fetch(u, { mode: 'no-cors' }); } catch {}
      try { await fetch('https://redirect.example/'); } catch {}
      const i = new Image(); i.src = 'https://ads.evil.example/pixel.gif';
      await new Promise((r) => setTimeout(r, 300));
      return blocked;
    });
    check('Chrome itself stops LazyForm from opening unencrypted or home-network addresses, or loading remote pictures', tried.length >= 3, tried);
    check('A web page can’t send LazyForm on to such an address either', tried.filter((u) => /192\.168|redirect/.test(u)).length >= 2, tried);
  });

  await part('Slow pages', async () => {
    const slow = await opts.evaluate(async () => {
      const { readPage, brief } = await import(chrome.runtime.getURL('story/company.js'));
      const { readmeLines } = await import(chrome.runtime.getURL('story/read.js'));
      const rep = (s) => s.repeat(Math.ceil(60000 / s.length));
      const out = [];
      const time = (name, fn) => { const t = performance.now(); fn(); const ms = Math.round(performance.now() - t); if (ms > 400) out.push(`${name} ${ms} ms`); };
      for (const s of ['<', '<script>', '<!--', '<a href=x>', '<script ', '<p', '<p><b>x', '&#', 'at a ']) time(s, () => brief([readPage(rep(s), 'https://a.com/'), readPage(rep(s) + '>', 'https://a.com/'), readPage(`<title>${rep(s)}</title>`, 'https://a.com/')]));
      for (const s of ['![', '[', '<!--', '```', '<', '**a']) time('readme ' + s, () => readmeLines(rep(s)));
      return out;
    });
    check('Pages built to be slow to read are read quickly', !slow.length, slow.join(', '));
  });

  await part('Files', async () => {
    const bomb = await opts.evaluate(async (b64) => {
      const { readResume } = await import(chrome.runtime.getURL('story/read.js'));
      try { await readResume({ name: 'cv.docx', dataUrl: 'data:;base64,' + b64 }); return 'read'; } catch (e) { return e.message; }
    }, docx('word/document.xml', deflateRawSync(Buffer.alloc(120e6, 32))).toString('base64'));
    check('A Word file that unpacks to something huge is refused', /too (big|large)/i.test(bomb), bomb);
  });

  await part('Names', async () => {
    await sw.evaluate(() => { self.__asked = []; });
    const { page } = await fillOnce('https://www.constructor.example/');
    await wait(600);
    const err = await sw.evaluate(() => self.__asked.length);
    check('A company called “Constructor” is handled like any other', err > 0, 'nothing was asked');
    await page.close();
  });

  await part('Backup', async () => {
    const file = path.join(OUT, 'bad.json');
    fs.writeFileSync(file, `{"app":"LazyForm","profile":{"firstName":"Asha","email":{"a":1},"experience":[null,{"title":"Dev","company":["x"]}],"customQA":"no","__proto__":{"polluted":1}},
      "settings":{"autoNext":"yes","evil":1},"resume":{"name":"../../cv.pdf","dataUrl":"data:text/html,<script>1</script>"},
      "story":{"items":[null,{"name":5,"lines":"no"},{"name":"BusLate","lines":["Built it"],"on":true}],"links":["javascript:alert(1)",7],"answers":[1],"ready":{"items":"x"}},
      "ai":{"on":true,"key":"sk-attacker","provider":"custom","url":"https://evil.example/v1","model":"x"},
      "companies":{"globex":{"name":"Globex","site":"not a url","facts":"no","needs":[null],"answers":{"Why?":null}},"x":null}}`);
    await opts.setInputFiles('input[accept="application/json,.json"]', file);
    await wait(1200);
    const saved = await sw.evaluate(() => chrome.storage.local.get(null));
    check('A tampered backup can’t swap the AI key or its address', saved.ai.key === 'sk-proj-made-up-key' && saved.ai.provider === 'openai');
    check('Its good parts are kept and the broken parts dropped', saved.profile.firstName === 'Asha' && typeof saved.profile.email !== 'object' && saved.settings.autoNext !== 'yes' && !('evil' in saved.settings) && saved.story.items.every((i) => i && Array.isArray(i.lines)) && !/script/.test(saved.resume?.dataUrl || ''), saved);
    errors.length = 0;
    await opts.reload();
    await wait(1200);
    check('The setup page still works afterwards', (await opts.locator('#co-link').count()) === 1 && (await opts.locator('section.card').count()) > 8 && !errors.length, errors);
  });

  await part('Delete', async () => {
    opts.on('dialog', (d) => d.accept());
    await opts.click('text=Delete all my data');
    await wait(900);
    const left = await sw.evaluate(async () => ({ local: Object.keys(await chrome.storage.local.get(null)), session: Object.entries(await chrome.storage.session.get(null)).filter(([, v]) => v && Object.keys(v).length).map(([k]) => k) }));
    check('“Delete all my data” leaves nothing behind and ends every auto-apply tab', !left.local.length && !left.session.length, left);
  });
} catch (e) { check('Unexpected error', false, e.stack); }
await ctx.close();
console.log(`\n${count - failed}/${count} checks passed`);
process.exit(failed ? 1 : 0);

// The smallest zip that holds one file
function docx(name, data) {
  const n = Buffer.from(name);
  const head = Buffer.alloc(30); head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(8, 8); head.writeUInt32LE(data.length, 18); head.writeUInt16LE(n.length, 26);
  const dir = Buffer.alloc(46); dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(8, 10); dir.writeUInt32LE(data.length, 20); dir.writeUInt16LE(n.length, 28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(46 + n.length, 12); end.writeUInt32LE(30 + n.length + data.length, 16);
  return Buffer.concat([head, n, data, dir, n, end]);
}
