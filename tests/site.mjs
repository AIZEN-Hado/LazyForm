/* The website: npm run test:site. Serves site/dist with its real security rules and uses it like a visitor. */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import worker from '../site/worker.js';

const DIST = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../site/dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2' };
const CSP = fs.readFileSync(path.join(DIST, '_headers'), 'utf8').match(/Content-Security-Policy: (.*)/)[1];
const server = http.createServer((req, res) => {
  let p = new URL(req.url, 'http://x').pathname;
  if (p.endsWith('/')) p += 'index.html';
  const file = [p, p + '.html'].map((x) => path.join(DIST, path.normalize(x))).find((f) => fs.existsSync(f));
  res.writeHead(file ? 200 : 404, { 'content-type': TYPES[path.extname(file || '.html')] || 'application/octet-stream', 'content-security-policy': CSP });
  res.end(fs.readFileSync(file || path.join(DIST, '404.html')));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

let failed = 0, passed = 0;
const check = (name, ok, got = '') => { ok ? passed++ : failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : '\n     ' + JSON.stringify(got)}`); };
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  const errors = [], outside = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('data:')) outside.push(r.url()); });
  const score = (t) => page.waitForFunction((x) => document.querySelector('#score').textContent === x, t, { timeout: 8000 }).then(() => true, () => page.textContent('#score'));
  const form = () => page.frames().find((f) => f.url().endsWith('/try')).evaluate(() => Object.fromEntries([...document.querySelectorAll('.row')].map((r) => { const e = r.querySelector('input,select,textarea'); return [r.querySelector('label').textContent.replace(' *', ''), e.type === 'checkbox' ? e.checked : e.value]; })));

  await page.goto(base);
  await page.locator('.screen').scrollIntoViewIfNeeded();
  let s = await score('6 filled in, 1 left to you');
  check('S1 The demo fills the first form and leaves the consent box', s === true && (await form())['I agree to the terms and certify that my answers are true'] === false, s);
  await page.click('#tab-northwind');
  s = await score('5 filled in, 1 left to you');
  let f = await form();
  check('S2 Different wording, same details', s === true && f['Legal name'] === 'Riya Mehta' && f['Where are you currently based?'] === 'Pune, India', [s, f]);
  check('S3 Email marketing isn\'t an email address', f['What is your experience with email marketing?'] === '', f);
  check('S4 No sponsorship needed: "without sponsorship?" is Yes', f['Are you authorized to work here without sponsorship?'] === 'Yes', f);
  await page.getByText('Yes', { exact: true }).click();
  await page.fill('[name=firstName]', 'Sam');
  await page.waitForTimeout(700);
  f = await form();
  check('S5 Changing the details changes the form', f['Legal name'] === 'Sam Mehta' && f['Are you authorized to work here without sponsorship?'] === 'No', f);
  check('S6 Filling doesn\'t take the cursor away', (await page.evaluate(() => document.activeElement.name)) === 'firstName');
  await page.click('#tab-umbra');
  s = await score('5 filled in, 2 left to you');
  check('S7 It never fills a social security number', s === true && (await form())['Social security number'] === '', s);
  await page.fill('#own', 'Which town are you in?');
  await page.click('#ask button');
  s = await score('LazyForm would fill this in.');
  check('S8 A visitor\'s own question', s === true && (await form())['Which town are you in?'] === 'Pune', s);
  await page.click('[data-v=old]');
  check('S9 The test results match the model card', (await page.textContent('#count')) === '88 wrong out of 1,010 filled' && /\| 88 of 1010 \|[\s\S]*\| 16 of 958 \|/.test(fs.readFileSync(path.join(DIST, '../../docs/accuracy.md'), 'utf8')));
  const zip = (p) => fs.readFileSync(path.join(DIST, p));
  check('S10 The download is the released extension', zip('lazyform-extension.zip').equals(zip('../../dist/lazyform-extension.zip')));

  const video = fs.readFileSync(path.join(DIST, 'walkthrough.mp4'));
  const part = async (range) => { const r = await worker.fetch(new Request('https://x/walkthrough.mp4', range ? { headers: { Range: range } } : {}), { ASSETS: { fetch: async () => new Response(video) } }); return [r.status, r.headers.get('Content-Range'), Buffer.from(await r.arrayBuffer())]; };
  const n = video.length;
  const parts = [['bytes=0-1', 206, `bytes 0-1/${n}`, video.subarray(0, 2)], [`bytes=${n - 5}-`, 206, `bytes ${n - 5}-${n - 1}/${n}`, video.subarray(-5)], ['bytes=-7', 206, `bytes ${n - 7}-${n - 1}/${n}`, video.subarray(-7)], [`bytes=${n}-`, 416, `bytes */${n}`, Buffer.alloc(0)], ['', 200, null, video]];
  const off = [];
  for (const [ask, status, range, body] of parts) { const got = await part(ask); if (got[0] !== status || got[1] !== range || !got[2].equals(body)) off.push([ask, got[0], got[1], got[2].length]); }
  check('S14 The video can be sent in parts, which Safari needs', !off.length, off);

  const pages = fs.readdirSync(DIST, { recursive: true }).map(String).filter((x) => x.endsWith('index.html'));
  const wide = [];
  for (const width of [360, 820, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const p of pages) {
      await page.goto(`${base}/${p.replace('index.html', '')}`);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 0) wide.push([p, width, over]);
    }
  }
  check('S11 No page is wider than the screen', !wide.length, wide);
  check('S12 No errors, and nothing blocked by the security rules', !errors.length, errors);
  check('S13 The site asks nothing of any other site', !outside.length, outside);
} finally { await browser.close(); server.close(); }
console.log(`${passed} of ${passed + failed} checks passed`);
process.exit(failed ? 1 : 0);
