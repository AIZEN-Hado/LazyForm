// Does the network trained on one person's material find the right job or project?
// Compared with plain word matching, on made-up people.   node ml/story_eval.mjs [--show]
import fs from 'node:fs';
import { train, itemOf, contentWords, stem, meaning, alike } from '../extension/story/net.js';
import { draft, examples, faithful, COMMON } from '../extension/story/write.js';
import people from './story_cases.mjs';

const show = process.argv.includes('--show');
const best = (o) => Object.keys(o).reduce((a, b) => (o[b] > o[a] ? b : a));
const blank = () => ({ questions: 0, both: 0, network: 0, nearest_meaning: 0, word_matching: 0 });
const res = { same_words: blank(), other_words: blank(), never_done: { questions: 0, drafted: 0 }, drafts: 0, drafts_with_new_numbers_or_names: 0 };
let ms = 0;
for (const person of people) {
  const story = { ...person, answers: {} };
  const t = performance.now();
  story.net = await train(examples(story), story.items.map((i) => i.id));
  ms = Math.max(ms, performance.now() - t);
  const lines = story.items.flatMap((i) => [...i.lines, [i.name, i.role].filter(Boolean).join(' ')].map((l) => ({ id: i.id, m: meaning(contentWords(l).join(' ')) })));
  const words = Object.fromEntries(story.items.map((i) => [i.id, new Set(contentWords([i.name, i.role, i.tech, ...i.lines].join(' ')).map(stem))]));
  for (const [group, list] of [['same_words', person.ask], ['other_words', person.other]]) {
    for (const [q, want] of list) {
      const net = itemOf(story.net, q);
      const m = meaning(contentWords(q).join(' '));
      const near = {};
      lines.forEach((l) => { near[l.id] = Math.max(near[l.id] ?? -1, alike(m, l.m)); });
      const both = Object.fromEntries(Object.keys(near).map((k) => [k, Math.log(net[k] + 0.05) + 6 * near[k]]));
      const qs = contentWords(q).map(stem);
      const over = Object.entries(words).map(([id, s]) => [id, qs.filter((w) => s.has(w)).length]).sort((a, b) => b[1] - a[1]);
      const r = res[group];
      r.questions++; r.both += best(both) === want; r.network += best(net) === want; r.nearest_meaning += best(near) === want;
      r.word_matching += over[0][1] > (over[1]?.[1] ?? 0) && over[0][0] === want;
    }
  }
  const all = [...story.items.flatMap((i) => [i.name, i.role, ...i.lines]), story.goal, 'Globex'].join(' ');
  for (const q of [...COMMON.map((c) => c[1]), 'Why do you want to work at Globex?', ...person.ask.map((a) => a[0]), ...person.other.map((a) => a[0]), ...person.never]) {
    const d = draft(q, story);
    if (d?.text) { res.drafts++; if (!faithful(d.text, all)) { res.drafts_with_new_numbers_or_names++; console.log('NEW FACT?', d.text); } }
    if (person.never.includes(q)) { res.never_done.questions++; res.never_done.drafted += !!d?.text; }
    if (show) console.log(`\n${person.never.includes(q) ? 'NEVER ' : ''}Q ${q}\n${d ? d.text ? 'A ' + d.text : '— ' + d.reason : '— (left alone)'}`);
  }
}
const text = JSON.stringify(res, null, 1) + '\n';
const file = new URL('./story_results.json', import.meta.url);
if (process.argv.includes('--check')) {
  const same = fs.readFileSync(file, 'utf8') === text;
  console.log(same ? 'Story results match story_results.json' : 'Story results differ from story_results.json:\n' + text);
  process.exit(same ? 0 : 1);
}
fs.writeFileSync(file, text);
console.log(text, `slowest training ${Math.round(ms)} ms`);
