// The browser code must give the same answers as the Python code it was trained with.
//   node ml/parity.mjs
import fs from 'node:fs';
import vm from 'node:vm';

const at = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const window = {};
const ctx = vm.createContext({ window, atob });
vm.runInContext(at('../extension/content/model.js'), ctx);
vm.runInContext(at('../extension/content/matcher.js'), ctx);

const cases = JSON.parse(at('./parity.json'));
const bad = cases.filter(({ text, kind, answer }) => {
  const got = window.__lazyFormMatcher.match(text, kind);
  if (!got || !answer) return Boolean(got) !== Boolean(answer);
  return got.key !== answer[0] || Math.abs(got.p - answer[1]) > 1e-5;
});
bad.slice(0, 5).forEach((c) => console.log('MISMATCH', JSON.stringify(c), JSON.stringify(window.__lazyFormMatcher.match(c.text, c.kind))));
console.log(`${cases.length - bad.length}/${cases.length} answers identical in Python and JavaScript`);
process.exit(bad.length || !cases.length ? 1 : 0);
