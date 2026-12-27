// What does LazyForm actually type into real questions?
//
// Renders every collected question as a form field in Chromium, runs the real
// content scripts with a complete made-up profile, and records which profile
// key (if any) ended up in each field. Used for both the old and the new engine.
//
//   node ml/browser_eval.mjs <extension-dir> <out.json> <split,split> [options]
//     --model=<file>        use this model.js instead of the extension's
//     --grid=[[keep,add]…]  try several thresholds; the output is keyed by "keep,add"
//     --scores=<file>       take probabilities from a file (used for the MiniLM comparison)
//     --no-rules            switch the regex rules off, so the model decides alone
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const args = process.argv.slice(2);
const [extDir, outFile, splits] = args.filter((a) => !a.startsWith('--'));
const opt = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const grid = JSON.parse(opt('grid') || '[null]');
const scores = opt('scores') && JSON.parse(fs.readFileSync(opt('scores'), 'utf8'));
const wanted = new Set(splits.split(','));
const rows = fs.readFileSync(path.join(HERE, 'data/raw/dataset.jsonl'), 'utf8').trim().split('\n').map(JSON.parse)
  .filter((r) => wanted.has(r.split));

// Every field is filled in, so a wrong match shows up as a wrong value
const PROFILE = {
  firstName: 'Priya', middleName: 'Anand', lastName: 'Sharma', preferredName: 'Pri', email: 'priya@example.com',
  phone: '+1 415 555 0100', phoneCountryCode: '+1', pronouns: 'She/her', dateOfBirth: '1996-04-02',
  street: '12 Example Street', street2: 'Apt 4', city: 'San Francisco', state: 'California', postalCode: '94105',
  country: 'United States', nationality: 'United States',
  linkedin: 'https://linkedin.com/in/priya-example', github: 'https://github.com/priya-example',
  portfolio: 'https://priya.example.com', twitter: 'https://x.com/priya-example',
  currentTitle: 'Software Engineer', currentCompany: 'Example Payments', yearsExperience: '6', noticePeriod: '30 days',
  availableStartDate: '2027-02-01', workMode: 'Hybrid', currentSalary: '150000', expectedSalary: '170000',
  skills: 'Python, SQL', languages: 'English, Spanish', summary: 'Backend engineer.', coverLetter: 'Dear hiring team',
  howHeard: 'LinkedIn', authorizedToWork: 'Yes', requireSponsorship: 'No', willingToRelocate: 'Yes', over18: 'Yes',
  gender: 'Female', hispanic: 'No', race: 'Asian', ethnicityDetail: 'South Asian', veteran: 'I am not a protected veteran',
  disability: 'No, I do not have a disability',
  experience: [{ title: 'Software Engineer', company: 'Example Payments', startDate: '2022-03' }],
  education: [{ school: 'Example University', degree: "Bachelor's Degree", fieldOfStudy: 'Computer Science', startDate: '2014-08', endDate: '2018-06', gpa: '3.8' }],
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const field = (r) => {
  const q = esc(r.text.replaceAll('[company]', 'Acme')) + (r.required ? ' *' : '');
  const id = `question_${r.id}`;
  if (r.type === 'multi_value_multi_select') {
    return `<fieldset data-row="${r.id}"><legend>${q}</legend>${r.options.map((o, i) =>
      `<div><input type="checkbox" name="${id}[]" id="${id}_${i}" value="${i}"><label for="${id}_${i}">${esc(o)}</label></div>`).join('')}</fieldset>`;
  }
  const control = r.type === 'multi_value_single_select'
    ? `<select id="${id}" name="${id}" data-row="${r.id}"><option value="">Select...</option>${r.options.map((o, i) => `<option value="${i + 1}">${esc(o)}</option>`).join('')}</select>`
    : r.type === 'textarea' ? `<textarea id="${id}" name="${id}" data-row="${r.id}"></textarea>`
      : `<input type="text" id="${id}" name="${id}" data-row="${r.id}">`;
  return `<div class="field"><label for="${id}">${q}</label>${control}</div>`;
};

const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');
const swap = (src, from, to) => {
  if (!src.includes(from)) throw new Error(`filler.js no longer contains: ${from}`);
  return src.replace(from, to);
};
let engine = read(path.join(extDir, 'content/filler.js'));
if (args.includes('--no-rules')) {
  engine = swap(engine, 'const byRule = classifyByRule(el, d, section);', 'const byRule = null;');
  engine = swap(engine, 'unsure: HIGH_STAKES.has(guess.key)', 'unsure: false');
}
const model = read(opt('model') || path.join(extDir, 'content/model.js'));
// Stand-in matcher that looks up probabilities worked out in Python
const lookup = (table) => {
  const norm = (t) => t.replace(/[^A-Za-z0-9]+/g, '').toLowerCase().slice(0, 300);
  window.__lazyFormMatcher = {
    thresholds: table.thresholds,
    match: (text, kind = '') => {
      const p = table.rows[norm(text)];
      if (!p) return null;
      let best = 0;
      p.forEach((x, i) => { if (x > p[best]) best = i; });
      return { key: table.classes[best], p: p[best], prob: (key) => { const i = table.classes.indexOf(key); return i < 0 ? null : p[i]; } };
    },
  };
};
const browser = await chromium.launch();
const results = {};
for (const thresholds of grid) {
const out = results[String(thresholds)] = {};
const chunks = [];
for (let i = 0; i < rows.length; i += 120) chunks.push(rows.slice(i, i + 120));
let next = 0;
await Promise.all([0, 1, 2].map(async () => {
  const page = await browser.newPage();
  while (next < chunks.length) {
    const chunk = chunks[next++];
    await page.setContent(`<!doctype html><title>Apply</title><form>${chunk.map(field).join('\n')}</form>`);
    await page.evaluate((profile) => {
      window.chrome = { storage: { local: { get: async () => ({ profile, settings: { showPanel: false }, resume: null }) } } };
    }, PROFILE);
    if (scores) await page.evaluate(lookup, scores);
    else if (model) {
      await page.addScriptTag({ content: model });
      await page.addScriptTag({ content: read(path.join(extDir, 'content/matcher.js')) });
    }
    if (thresholds) await page.evaluate(([keep, add]) => Object.assign(window.__lazyFormMatcher.thresholds, { keep, add }), thresholds);
    const facts = read(path.join(extDir, 'content/facts.js'));
    if (facts) await page.addScriptTag({ content: facts });
    await page.addScriptTag({ content: engine });
    const got = await page.evaluate(async () => {
      const res = await window.__lazyForm.fill({ silent: true });
      const marked = [...document.querySelectorAll('[data-lazyform]')];
      const id = (el) => Number(el.dataset.row ?? el.querySelector('[data-row]')?.dataset.row);
      const filled = marked.filter((el) => el.dataset.lazyform === 'filled').map(id);
      return { filled, info: res.filled, review: marked.filter((el) => el.dataset.lazyform === 'review').map(id) };
    });
    if (got.filled.length !== got.info.length) throw new Error(`marks ${got.filled.length} ≠ filled ${got.info.length}`);
    for (const r of chunk) out[r.id] = { hash: r.hash, key: null, review: false };
    got.filled.forEach((id, i) => { out[id].key = got.info[i].key; out[id].value = got.info[i].value; });
    got.review.forEach((id) => { out[id].review = true; });
  }
  await page.close();
}));
}
await browser.close();
const only = opt('grid') ? results : results[String(null)];
fs.writeFileSync(outFile, JSON.stringify(only));
const v = Object.values(opt('grid') ? Object.values(results)[0] : only);
console.log(`${v.length} fields, ${v.filter((x) => x.key).length} filled, ${v.filter((x) => x.review).length} flagged for review`);
