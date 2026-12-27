// Captures the 1280 x 800 pictures for the Chrome Web Store from the real extension, with a made-up person and company.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'docs', 'store');
const TMP = path.join(ROOT, 'tests', 'out-store');
const EXT = path.join(TMP, 'ext');
fs.rmSync(TMP, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'extension'), EXT, { recursive: true });
const mf = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json')));
Object.assign(mf, { host_permissions: ['<all_urls>'], version_name: 'test' }); // headless can't click Chrome's own prompts
fs.writeFileSync(path.join(EXT, 'manifest.json'), JSON.stringify(mf));
const srv = spawn('python3', ['-m', 'http.server', '8932', '--bind', '127.0.0.1', '-d', path.join(ROOT, 'tests', 'fixtures2')], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const PROFILE = {
  firstName: 'Riya', lastName: 'Mehta', email: 'riya.mehta@example.com', phone: '+91 90000 12345', city: 'Pune', state: 'Maharashtra', country: 'India',
  linkedin: 'https://linkedin.com/in/riya-example', github: 'https://github.com/riya-example', yearsExperience: '4', noticePeriod: '30 days',
  authorizedToWork: 'Yes', requireSponsorship: 'No', skills: 'TypeScript, React, Node.js, PostgreSQL',
  experience: [{ title: 'Software Engineer', company: 'Example Labs', startDate: '2022-01' }, { title: 'Frontend Intern', company: 'Demo Studio', startDate: '2021-01', endDate: '2021-12' }],
  education: [{ school: 'Example University', degree: 'B.E.', fieldOfStudy: 'Computer Engineering', endDate: '2021-06' }],
};
const RESUME = `Riya Mehta
EXPERIENCE
Software Engineer, Example Labs   Jan 2022 - Present
- Rebuilt the checkout page in React so it loads in 1 second instead of 6
- Found and fixed slow PostgreSQL queries that made the order list time out
Frontend Intern, Demo Studio   Jan 2021 - Dec 2021
- Built a booking calendar used by 40 clinics
PROJECTS
BusLate
- Predicts late buses from two years of city data
- Reached 140 students in the first month
SKILLS
TypeScript, React, Node.js, PostgreSQL`;
const COMPANY = { globex: { name: 'Globex', title: 'Full-stack Engineer', at: Date.now(), answers: {}, facts: [{ text: 'Globex makes delivery software for 9,000 small grocery shops.' }, { text: 'Our mission is to help corner shops deliver as fast as the big chains.' }],
  needs: [{ text: 'Experience making slow pages and database queries faster' }, { text: 'React and TypeScript' }, { text: 'Experience with Kubernetes' }] } };

const ctx = await chromium.launchPersistentContext('', { channel: 'chromium', headless: true, colorScheme: 'light', viewport: { width: 1280, height: 800 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
try {
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = new URL(sw.url()).host;
  await sw.evaluate((d) => chrome.storage.local.set(d), { profile: PROFILE, companies: COMPANY, ai: { on: true, provider: 'openai', key: '', model: '', list: [] } });

  const form = await ctx.newPage();
  await form.goto('http://127.0.0.1:8932/career.html');
  const tabId = await sw.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url?.includes('career.html')).id);
  const pop = await ctx.newPage();
  await pop.goto(`chrome-extension://${id}/popup.html?tabId=${tabId}`);
  await pop.click('#auto-start');
  await pop.waitForSelector('#auto-stop');
  await form.waitForFunction(() => document.getElementById('em').value !== '');
  await form.click('#next1');
  await form.waitForFunction(() => document.getElementById('t0').value !== '');
  await wait(1500);
  await form.bringToFront();
  await form.screenshot({ path: path.join(OUT, '1-fill.png') });
  await pop.close();
  await form.close();

  const page = await ctx.newPage();
  await page.goto(`chrome-extension://${id}/options.html`);
  await page.waitForSelector('#f-firstName');
  await wait(600);
  await page.screenshot({ path: path.join(OUT, '2-setup.png') });
  const cv = path.join(TMP, 'Riya_Mehta.txt');
  fs.writeFileSync(cv, RESUME);
  await page.setInputFiles('#resume-file', cv);
  await page.waitForFunction(() => /^Trained on/.test(document.querySelector('.story-status')?.textContent || ''), null, { timeout: 20000 });
  await wait(3500); // the message at the bottom goes away
  const show = async (what, name) => { await page.evaluate((q) => window.scrollTo({ top: document.querySelector(q).getBoundingClientRect().top + scrollY - 24, behavior: 'instant' }), what); await wait(400); await page.screenshot({ path: path.join(OUT, name) }); };
  await show('.story-answer:has(#ans-challenge)', '3-story.png');
  await show('#co-card', '4-company.png');
  await show('#company', '5-ai.png');
} finally { await ctx.close(); srv.kill(); }
