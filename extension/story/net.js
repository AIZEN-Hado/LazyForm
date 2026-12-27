/*
 * The two small neural networks behind drafted answers.
 *  1. Question network (essay-model.js, trained in ml/): what kind of question or resume line is this?
 *  2. Your network (trained here, in this browser, on your own material): which of your jobs
 *     or projects does this question belong to?
 * Plain arithmetic. Nothing is downloaded and nothing is sent.
 */
import MODEL from './essay-model.js';
import WORDS from './words.js';

const bytes = (b64) => Int8Array.from(atob(b64), (c) => c.charCodeAt(0));

// Mirrors ml/features.py; ml/essay_parity.mjs checks that both agree
export const normalise = (text) =>
  String(text || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[^A-Za-z0-9]+/g, ' ').toLowerCase().trim();

function features(text, kind, limit = 400) {
  const words = normalise(text).slice(0, limit).split(' ').filter(Boolean);
  const out = new Set();
  words.forEach((w, i) => { out.add('w ' + w); if (i) out.add('b ' + words[i - 1] + ' ' + w); });
  if (words.length) out.add('n ' + (words.length <= 3 ? 1 : words.length <= 8 ? 2 : 3));
  if (kind) out.add('k ' + kind);
  return out;
}

function softmax(z) {
  const max = Math.max(...z);
  const e = Array.from(z, (v) => Math.exp(v - max));
  const sum = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / sum);
}

// Sparse input, scaled to a fixed length
function vector(fs, vocab, idf, scale) {
  const x = [];
  let n = 0;
  for (const f of fs) { const i = vocab.get(f); if (i !== undefined) { x.push([i, idf[i]]); n += idf[i] ** 2; } }
  const k = scale / Math.max(Math.sqrt(n), 1e-6);
  return x.map(([i, v]) => [i, v * k]);
}

// ------------------------------------------------------------ 1. question network
const V = new Map(MODEL.vocab.split('\n').map((f, i) => [f, i]));
const NETS = MODEL.nets.map((n) => ({ ...n, A: bytes(n.A), B: bytes(n.B) }));

// kind: 'ask' for a question, 'line' for a resume line → { why: 0.7, project: 0.1, … }
export function kindOf(text, kind = 'ask') {
  const x = vector(features(text, kind), V, MODEL.idf, MODEL.scale);
  const K = MODEL.classes.length;
  const total = new Array(K).fill(0);
  for (const net of NETS) {
    const H = net.a.length;
    const h = Float64Array.from(net.a);
    for (const [i, v] of x) for (let j = 0; j < H; j++) h[j] += v * net.A[i * H + j] * net.sa;
    const z = Float64Array.from(net.b);
    for (let j = 0; j < H; j++) if (h[j] > 0) for (let k = 0; k < K; k++) z[k] += h[j] * net.B[j * K + k] * net.sb;
    softmax(z).forEach((p, k) => { total[k] += p / NETS.length; });
  }
  return Object.fromEntries(MODEL.classes.map((c, k) => [c, total[k]]));
}

export function askKind(question) {
  const p = kindOf(question, 'ask');
  const best = Object.keys(p).reduce((a, b) => (p[b] > p[a] ? b : a));
  return { kind: p[best] >= MODEL.threshold ? best : 'none', p: p[best] };
}

// ------------------------------------------------------------ word meanings
let table = null;
function pieces(word) { // the longest known pieces, as in BERT
  const out = [];
  for (let i = 0; i < word.length;) {
    let j = word.length;
    while (j > i && !table.vocab.has((i ? '##' : '') + word.slice(i, j))) j--;
    if (j === i) return [];
    out.push(table.vocab.get((i ? '##' : '') + word.slice(i, j)));
    i = j;
  }
  return out;
}

// One 64-number vector, length 1: texts about similar things point the same way
export function meaning(text) {
  table = table || { vocab: new Map(WORDS.vocab.split(' ').map((w, i) => [w, i])), E: bytes(WORDS.E) };
  const v = new Array(WORDS.dim).fill(0);
  for (const w of normalise(text).split(' ')) for (const id of pieces(w)) for (let d = 0; d < WORDS.dim; d++) v[d] += table.E[id * WORDS.dim + d];
  const n = Math.max(Math.hypot(...v), 1e-6);
  return v.map((x) => x / n);
}
export const alike = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);

// ------------------------------------------------------------ 2. your network
export const STOP = new Set(('a an and are as at be been but by can could did do does for from had has have how i if in into is it its me my not of on or our '
  + 'please so some tell than that the their them there they this time to us was we were what when where which who why will with work worked working would you your '
  + 'about describe example experience give any more most one project projects role team using use used share explain walk through something question answer company job '
  + 'built build made make got get led developed created').split(' '));
export const contentWords = (text) => [...new Set(normalise(text).split(' ').filter((w) => (w.length > 1 || w === 'c' || w === 'r') && !STOP.has(w)))];
// "payments" and "payment", "deploying" and "deploy"
export const stem = (w) => (w.length > 5 ? w.replace(/(ing|ment|ments|ed|es|s)$/, '') : w.length > 3 ? w.replace(/s$/, '') : w);
const mine = (text) => {
  const w = contentWords(text).map(stem);
  return new Set(w.concat(w.slice(1).map((x, i) => w[i] + ' ' + x)));
};

function random(seed) { // same material → same network
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const HIDDEN = 24;
const MEANING = 3; // how loudly the meaning speaks next to the exact words
const input = (words, vocab, idf, exact = true) => {
  const x = exact ? vector(words, vocab, idf, 3) : [];
  meaning([...words].filter((w) => !w.includes(' ')).join(' ')).forEach((v, d) => x.push([vocab.size + d, v * MEANING]));
  return x;
};

// examples: [{ text, item }]. Learns text → item. onProgress(0…1) is optional.
export async function train(examples, items, onProgress) {
  const rows = examples.map((e) => ({ fs: [...mine(e.text)], y: items.indexOf(e.item) })).filter((r) => r.fs.length && r.y >= 0);
  const K = items.length;
  if (K < 2 || !rows.length) return null;
  // A word found under every job tells you nothing about which job
  const where = new Map();
  rows.forEach((r) => r.fs.forEach((f) => { if (!where.has(f)) where.set(f, new Set()); where.get(f).add(r.y); }));
  const names = [...where.keys()].sort().slice(0, 4000);
  const vocab = new Map(names.map((f, i) => [f, i]));
  const idf = names.map((f) => Math.round((Math.log(K / where.get(f).size) + 0.2) * 1000) / 1000);
  const D = names.length + WORDS.dim;
  const H = HIDDEN;
  const rnd = random(names.length * 7919 + rows.length);
  const init = (n, r) => Float32Array.from({ length: n }, () => (rnd() * 2 - 1) * r);
  const P = [init(D * H, 0.12), init(H, 0.01), init(H * K, 0.35), new Float32Array(K)];
  const G = P.map((p) => new Float32Array(p.length));
  const M = P.map((p) => new Float32Array(p.length));
  const S = P.map((p) => new Float32Array(p.length));
  const counts = new Array(K).fill(0);
  rows.forEach((r) => counts[r.y]++);

  const STEPS = 240;
  const BATCH = 24;
  let loss = 0;
  for (let t = 1; t <= STEPS; t++) {
    G.forEach((g) => g.fill(0));
    loss = 0;
    for (let b = 0; b < BATCH; b++) {
      // Every job gets an equal say, however long its description is
      const y = Math.floor(rnd() * K);
      const pool = counts[y] ? rows.filter((r) => r.y === y) : rows;
      const row = pool[Math.floor(rnd() * pool.length)];
      // Questions mention only a word or two, so practise on scraps of each line
      const keep = 0.15 + rnd() * 0.85;
      let part = row.fs.filter(() => rnd() < keep);
      if (!part.length) part = [row.fs[Math.floor(rnd() * row.fs.length)]];
      // Half the time the exact words are hidden, so it also has to learn from meaning
      const x = input(part, vocab, idf, rnd() < 0.5);
      const h = Float32Array.from(P[1]);
      for (const [i, v] of x) for (let j = 0; j < H; j++) h[j] += v * P[0][i * H + j];
      const z = Float32Array.from(P[3]);
      for (let j = 0; j < H; j++) { h[j] = Math.tanh(h[j]); for (let k = 0; k < K; k++) z[k] += h[j] * P[2][j * K + k]; }
      const p = softmax(z);
      loss -= Math.log(Math.max(p[row.y], 1e-9)) / BATCH;
      const dh = new Float32Array(H);
      for (let k = 0; k < K; k++) {
        const d = (p[k] - (k === row.y ? 1 : 0)) / BATCH;
        G[3][k] += d;
        for (let j = 0; j < H; j++) { G[2][j * K + k] += d * h[j]; dh[j] += d * P[2][j * K + k]; }
      }
      for (let j = 0; j < H; j++) {
        dh[j] *= 1 - h[j] * h[j];
        G[1][j] += dh[j];
        for (const [i, v] of x) G[0][i * H + j] += dh[j] * v;
      }
    }
    const c1 = 1 - 0.9 ** t;
    const c2 = 1 - 0.999 ** t;
    P.forEach((p, n) => { // Adam with a little weight decay
      for (let i = 0; i < p.length; i++) {
        const g = G[n][i];
        M[n][i] = 0.9 * M[n][i] + 0.1 * g;
        S[n][i] = 0.999 * S[n][i] + 0.001 * g * g;
        if (M[n][i]) p[i] -= 0.02 * ((M[n][i] / c1) / (Math.sqrt(S[n][i] / c2) + 1e-8) + 0.01 * p[i]);
      }
    });
    if (t % 24 === 0) { onProgress?.(t / STEPS); await new Promise((r) => setTimeout(r)); }
  }
  const small = (a) => Array.from(a, (v) => Math.round(v * 1000) / 1000);
  return { items, vocab: names, idf, w: P.map(small), loss: Math.round(loss * 1000) / 1000, rows: rows.length };
}

// → { item: probability } or null when the question names no subject
export function itemOf(net, text) {
  if (!net) return null;
  const words = mine(text);
  if (!words.size) return null;
  const x = input(words, new Map(net.vocab.map((f, i) => [f, i])), net.idf);
  const [A, a, B, b] = net.w;
  const H = a.length;
  const K = net.items.length;
  const h = Float64Array.from(a);
  for (const [i, v] of x) for (let j = 0; j < H; j++) h[j] += v * A[i * H + j];
  const z = Float64Array.from(b);
  for (let j = 0; j < H; j++) for (let k = 0; k < K; k++) z[k] += Math.tanh(h[j]) * B[j * K + k];
  return Object.fromEntries(softmax(z).map((p, k) => [net.items[k], p]));
}
