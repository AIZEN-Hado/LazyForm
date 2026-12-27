/*
 * On-device question matcher.
 * Runs the small model in model.js: text in, profile key + confidence out.
 * Plain arithmetic on this page. Nothing is downloaded and nothing is sent.
 * Mirrors ml/features.py; ml/parity.mjs checks that both give the same numbers.
 */
(() => {
  if (window.__lazyFormMatcher || !window.__lazyFormModel) return;
  const M = window.__lazyFormModel;
  const K = M.classes.length;
  const vocab = new Map(M.vocab.split('\n').map((f, i) => [f, i]));
  const raw = atob(M.weights);
  const W = new Int8Array(raw.length);
  for (let i = 0; i < raw.length; i++) W[i] = raw.charCodeAt(i);

  const normalise = (text) =>
    String(text || '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[^A-Za-z0-9]+/g, ' ')
      .toLowerCase()
      .trim()
      .slice(0, 400);

  function features(text, kind) {
    const words = normalise(text).split(' ').filter(Boolean);
    const out = new Set();
    words.forEach((w, i) => {
      out.add('w ' + w);
      if (i) out.add('b ' + words[i - 1] + ' ' + w);
      const padded = ' ' + w + ' ';
      for (let n = 3; n <= 5; n++) for (let j = 0; j + n <= padded.length; j++) out.add('c' + padded.slice(j, j + n));
    });
    if (words.length) out.add('n ' + (words.length <= 3 ? 1 : words.length <= 8 ? 2 : 3));
    if (kind) out.add('k ' + kind);
    return out;
  }

  const cache = new Map();

  // → { key, p, prob(key) } or null when there is no text to read
  function match(text, kind = '') {
    const id = kind + '|' + text;
    if (cache.has(id)) return cache.get(id);
    const fs = features(text, kind);
    let result = null;
    if (normalise(text)) {
      const z = new Float64Array(K);
      for (const f of fs) {
        const row = vocab.get(f);
        if (row === undefined) continue;
        for (let k = 0; k < K; k++) z[k] += W[row * K + k];
      }
      const norm = M.scale / Math.sqrt(fs.size);
      let max = -Infinity;
      for (let k = 0; k < K; k++) { z[k] = (z[k] * norm + M.bias[k]) / M.temperature; max = Math.max(max, z[k]); }
      let sum = 0;
      for (let k = 0; k < K; k++) { z[k] = Math.exp(z[k] - max); sum += z[k]; }
      let best = 0;
      for (let k = 0; k < K; k++) { z[k] /= sum; if (z[k] > z[best]) best = k; }
      result = { key: M.classes[best], p: z[best], prob: (key) => { const i = M.classes.indexOf(key); return i < 0 ? null : z[i]; } };
    }
    if (cache.size > 2000) cache.clear();
    cache.set(id, result);
    return result;
  }

  window.__lazyFormMatcher = { match, thresholds: M.thresholds };
})();
