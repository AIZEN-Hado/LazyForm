// Does LazyForm link a job's requirements to the right job or project, and leave the rest as gaps?
//   node ml/company_eval.mjs [--show | --check]
import fs from 'node:fs';
import people from './story_cases.mjs';
import cases from './company_cases.mjs';
import { match, MATCH } from '../extension/story/company.js';

const show = process.argv.includes('--show');
const res = { threshold: MATCH, can_do: 0, right: 0, wrong: 0, missed: 0, cannot_do: 0, claimed_anyway: 0 };
people.forEach((person, i) => {
  match(cases[i].map(([text]) => ({ text })), person.items).forEach((m, k) => {
    const want = cases[i][k][1];
    const got = m.item?.id || null;
    if (want) { res.can_do++; res[got === want ? 'right' : got ? 'wrong' : 'missed']++; } else { res.cannot_do++; res.claimed_anyway += !!got; }
    if (show) console.log(got === want ? '   ' : 'XXX', m.score.toFixed(2), String(want).padEnd(7), String(got).padEnd(7), cases[i][k][0], '→', m.line.slice(0, 60));
  });
});
const text = JSON.stringify(res, null, 1) + '\n';
const file = new URL('./company_results.json', import.meta.url);
if (process.argv.includes('--check')) {
  const same = fs.readFileSync(file, 'utf8') === text;
  console.log(same ? 'Company results match company_results.json' : 'Company results differ from company_results.json:\n' + text);
  process.exit(same ? 0 : 1);
}
if (!show) fs.writeFileSync(file, text);
console.log(text);
