/*
 * Makes the walkthrough in the README: npm run walkthrough
 * 1. Drives the real extension through a made-up application and takes pictures of every step.
 * 2. stage.html puts those pictures in motion. render(t) draws any moment, so every frame is exact.
 * 3. ffmpeg turns the frames into docs/assets/walkthrough.mp4 and .gif
 * Add --dark for the website's version, docs/assets/walkthrough-dark.mp4
 */
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, '../..');
const TMP = path.join(ROOT, 'tests', 'out-walkthrough');
const EXT = path.join(TMP, 'ext');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const dark = process.argv.includes('--dark');
const args = process.argv.slice(2).filter((a) => a !== '--dark');
const only = args[0]; // "shots", "check" (a few frames) or nothing for everything

const PROFILE = {
  firstName: 'Riya', lastName: 'Mehta', email: 'riya.mehta@example.com', phone: '+91 90000 12345', city: 'Pune', state: 'Maharashtra', country: 'India',
  linkedin: 'https://linkedin.com/in/riya-example', github: 'https://github.com/riya-example', yearsExperience: '4', noticePeriod: '30 days',
  authorizedToWork: 'Yes', requireSponsorship: 'No', skills: 'TypeScript, React, Node.js, PostgreSQL',
  experience: [{ title: 'Software Engineer', company: 'Example Labs', startDate: '2022-01' }],
  education: [{ school: 'Example University', degree: 'B.E.', fieldOfStudy: 'Computer Engineering', endDate: '2021-06' }],
};
const RESUME = `Riya Mehta
EXPERIENCE
Software Engineer, Example Labs   Jan 2022 - Present
- The checkout page took 6 seconds to load, so I rebuilt it in React and got it down to 1 second
- Found and fixed slow PostgreSQL queries that made the order list time out
PROJECTS
BusLate
- Predicts late buses from two years of city data
- Reached 140 students in the first month
SKILLS
TypeScript, React, Node.js, PostgreSQL`;

async function shots() {
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'extension'), EXT, { recursive: true });
  const mf = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json')));
  Object.assign(mf, { host_permissions: ['<all_urls>'], version_name: 'test' }); // headless can't click Chrome's own prompt
  fs.writeFileSync(path.join(EXT, 'manifest.json'), JSON.stringify(mf));
  const srv = spawn('python3', ['-m', 'http.server', '8933', '--bind', '127.0.0.1', '-d', HERE], { stdio: 'ignore' });
  const ctx = await chromium.launchPersistentContext('', { channel: 'chromium', headless: true, colorScheme: dark ? 'dark' : 'light', deviceScaleFactor: 2.5, viewport: { width: 896, height: 442 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const rects = {};
  try {
    const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
    const id = new URL(sw.url()).host;
    await wait(1000);
    for (const p of ctx.pages()) if (p.url().includes('options')) await p.close();
    const snap = (p, name) => p.screenshot({ path: path.join(TMP, name + '.jpg'), type: 'jpeg', quality: 95 });

    // Setup: empty, then the details appear, then the resume
    const setup = await ctx.newPage();
    await setup.goto(`chrome-extension://${id}/options.html`);
    await setup.waitForSelector('#f-firstName');
    const down = () => setup.evaluate(() => scrollTo({ top: 170, behavior: 'instant' }));
    await down();
    await wait(500);
    await snap(setup, 'setup-0');
    const boxes = (p, sel) => p.evaluate((q) => [...document.querySelectorAll(q)].filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); }).filter((r) => r[1] < innerHeight), sel);
    await sw.evaluate((p) => chrome.storage.local.set({ profile: p, settings: { highlight: true, showPanel: false } }), PROFILE);
    await setup.reload();
    await setup.waitForSelector('#f-firstName');
    await down();
    await wait(500);
    await snap(setup, 'setup-1');
    rects.setup = await boxes(setup, '.field input, .field select');
    const cv = path.join(TMP, 'Riya_Mehta.txt');
    fs.writeFileSync(cv, RESUME);
    await setup.setInputFiles('#resume-file', cv);
    await setup.waitForFunction(() => /^Trained on/.test(document.querySelector('.story-status')?.textContent || ''), null, { timeout: 20000 });
    await wait(3500);
    await setup.evaluate(() => scrollTo({ top: document.querySelector('.story-answer:has(#ans-challenge)').getBoundingClientRect().top + scrollY - 60, behavior: 'instant' }));
    await wait(400);
    await snap(setup, 'story');
    await setup.close();

    // A job application, in auto-apply
    const form = await ctx.newPage();
    await form.goto('http://127.0.0.1:8933/demo.html');
    await form.waitForSelector('#fn');
    for (const n of [1, 2, 3]) {
      await form.evaluate((x) => go(x), n);
      await snap(form, `form-${n}-empty`);
      rects['form' + n] = await boxes(form, `#s${n} .f`);
      rects['btn' + n] = (await boxes(form, `#s${n} button`))[0];
    }
    await form.evaluate(() => go(1));
    const tabId = await sw.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url?.includes('demo.html')).id);
    const pop = await ctx.newPage();
    await pop.setViewportSize({ width: 360, height: 420 });
    await pop.goto(`chrome-extension://${id}/popup.html?tabId=${tabId}`);
    await pop.waitForSelector('#auto-start');
    await wait(700);
    const height = await pop.evaluate(() => Math.ceil(Math.max(...[...document.querySelectorAll('#view *')].map((e) => e.getBoundingClientRect().bottom))) + 16);
    await pop.setViewportSize({ width: 360, height });
    rects.popup = [360, height];
    rects.start = (await boxes(pop, '#auto-start'))[0];
    await snap(pop, 'popup');
    await pop.click('#auto-start');
    await pop.waitForSelector('#auto-stop');
    await form.bringToFront();
    for (const [n, field] of [[1, 'em'], [2, 't0'], [3, 'ch']]) {
      await form.waitForFunction((f) => document.getElementById(f).value !== '', field, { timeout: 15000 });
      await wait(n === 3 ? 2500 : 900);
      await snap(form, `form-${n}-full`);
    }
  } finally { await ctx.close(); srv.kill(); }
  fs.writeFileSync(path.join(TMP, 'rects.js'), 'window.RECTS = ' + JSON.stringify(rects));
  console.log(rects);
}

const FPS = 30;
async function frames(list, dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const todo = [...list];
  await Promise.all([0, 1, 2, 3].map(async () => {
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
    await page.goto('file://' + path.join(HERE, 'stage.html') + (dark ? '#dark' : ''));
    await page.evaluate(() => window.ready);
    for (let f = todo.shift(); f !== undefined; f = todo.shift()) {
      await page.evaluate((t) => window.render(t), f / FPS);
      await page.screenshot({ path: path.join(dir, String(f).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 96 });
    }
    await browser.close();
  }));
}

if (only !== 'check' && only !== 'video') await shots();
if (only === 'shots') process.exit();
const length = Number(fs.readFileSync(path.join(HERE, 'stage.html'), 'utf8').match(/const LENGTH = ([\d.]+)/)[1]);
if (only === 'check') { await frames(args.slice(1).map((t) => Math.round(t * FPS)), path.join(TMP, 'check')); process.exit(); }
const dir = path.join(TMP, 'frames');
await frames(Array.from({ length: Math.round(length * FPS) }, (_, i) => i), dir);
const out = path.join(ROOT, 'docs', 'assets', dark ? 'walkthrough-dark' : 'walkthrough');
const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(dir, '%05d.jpg'), ...a]);
ff('-c:v', 'libx264', '-crf', '21', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out + '.mp4');
if (!dark) ff('-vf', 'fps=12,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle', out + '.gif');
for (const x of dark ? ['.mp4'] : ['.mp4', '.gif']) console.log(x, Math.round(fs.statSync(out + x).size / 1024), 'KB');
