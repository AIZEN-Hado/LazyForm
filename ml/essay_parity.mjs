// The browser's question network must give the same answers as the Python one.
//   node ml/essay_parity.mjs
import fs from 'node:fs';
import { kindOf } from '../extension/story/net.js';

const cases = JSON.parse(fs.readFileSync(new URL('./essay_parity.json', import.meta.url), 'utf8'));
const bad = cases.filter(([text, kind, best, p]) => {
  const got = kindOf(text, kind);
  const top = Object.keys(got).reduce((a, b) => (got[b] > got[a] ? b : a));
  return top !== best || Math.abs(got[top] - p) > 1e-4;
});
bad.slice(0, 5).forEach((c) => console.log('MISMATCH', JSON.stringify(c)));
console.log(`${cases.length - bad.length}/${cases.length} essay answers identical in Python and JavaScript`);
process.exit(bad.length || !cases.length ? 1 : 0);
