import { pulse } from './orb.js';
const $ = (q) => document.querySelector(q);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- The live demo -------------------------------------------------------------------------
const you = $('#you'), frame = $('#form iframe'), score = $('#score'), ask = $('#ask');
const START = { firstName: 'Riya', lastName: 'Mehta', email: 'riya@example.com', city: 'Pune', country: 'India', yearsExperience: '4' };
for (const [k, v] of Object.entries(START)) you.elements[k].value = v;
let company = 'globex', own = '', ready = false, seen = false, tall = 0;

const profile = () => {
  const p = Object.fromEntries([...new FormData(you)].map(([k, v]) => [k, v.trim()]));
  return { ...p, authorizedToWork: 'Yes' };
};
async function run(play) {
  if (!ready || !seen) return;
  if (play) pulse();
  const r = await frame.contentWindow.show(company, profile(), company === 'own' ? own : '', play && !still);
  if (company !== 'own') tall = Math.max(tall, r.height); // the page below doesn't jump when you change forms
  frame.style.height = Math.max(tall, r.height) + 'px';
  score.textContent = company === 'own'
    ? (r.filled ? 'LazyForm would fill this in.' : r.missing ? 'LazyForm knows this one, once you save the answer.' : 'LazyForm would leave this to you.')
    : `${r.filled} filled in, ${r.left} left to you`;
}
const boot = () => { if (frame.contentWindow?.show) { ready = true; run(true); } };
frame.addEventListener('load', boot);
boot();
new IntersectionObserver((e, o) => { if (e.some((x) => x.isIntersecting)) { o.disconnect(); seen = true; run(true); } }, { threshold: .25 }).observe($('.screen'));

let timer;
you.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 160); });
you.addEventListener('submit', (e) => e.preventDefault());

const tabs = [...document.querySelectorAll('.tabs [role=tab]')];
function open(tab, focus) {
  for (const t of tabs) { t.setAttribute('aria-selected', t === tab); t.tabIndex = t === tab ? 0 : -1; }
  $('#form').setAttribute('aria-labelledby', tab.id);
  company = tab.dataset.form;
  if (focus) tab.focus();
  run(true);
}
$('.tabs').addEventListener('click', (e) => { const t = e.target.closest('[role=tab]'); if (t) open(t); });
$('.tabs').addEventListener('keydown', (e) => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const shown = tabs.filter((t) => !t.hidden);
  open(shown[(shown.indexOf(document.activeElement) + step + shown.length) % shown.length], true);
});
ask.addEventListener('submit', (e) => {
  e.preventDefault();
  own = ($('#own').value.trim() || $('#own').placeholder);
  $('#own').value = own;
  seen = true;
  $('#tab-own').hidden = false;
  open($('#tab-own'));
  $('.screen').scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
});

// ---- The video plays while it is on screen ---------------------------------------------------
const film = $('#film');
if (!still) {
  let paused = false; // by the visitor
  let mine = false;
  film.addEventListener('pause', () => { if (!mine) paused = true; mine = false; });
  film.addEventListener('play', () => { paused = false; });
  new IntersectionObserver(([x]) => {
    if (x.isIntersecting && !paused) film.play().catch(() => {});
    else if (!x.isIntersecting && !film.paused) { mine = true; film.pause(); }
  }, { threshold: .4 }).observe(film);
}

// ---- One dot for every answer in the test ----------------------------------------------------
const RUNS = { old: { filled: 1010, wrong: 88 }, new: { filled: 958, wrong: 16 } };
const dots = $('#dots'), pen = dots.getContext('2d');
// The same shuffled order every time, so the dots that turn right are easy to follow
const order = Array.from({ length: 1010 }, (_, i) => i);
let seed = 7;
for (let i = order.length - 1; i > 0; i--) { seed = (seed * 16807) % 2147483647; const j = seed % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
const rank = []; order.forEach((d, r) => { rank[d] = r; });
const state = (run, i) => { const r = rank[i]; return r < RUNS[run].wrong ? 2 : r >= RUNS[run].filled ? 0 : 1; };
let shown = 'new', before = 'new', began = 0;
function dotsAt(now) {
  const w = dots.clientWidth, dpr = Math.min(2, devicePixelRatio || 1);
  const cols = w < 420 ? 26 : 34, cell = w / cols, h = Math.ceil(1010 / cols) * cell;
  if (dots.width !== Math.round(w * dpr) || dots.height !== Math.round(h * dpr)) { dots.width = Math.round(w * dpr); dots.height = Math.round(h * dpr); dots.style.height = h + 'px'; }
  pen.setTransform(dpr, 0, 0, dpr, 0, 0);
  pen.clearRect(0, 0, w, h);
  let busy = false;
  const look = [[.06, 48, 48, 58], [.16, 92, 92, 112], [.3, 255, 176, 58]]; // size, colour
  for (let i = 0; i < 1010; i++) {
    const t = still ? 1 : Math.min(1, Math.max(0, (now - began - (i % cols) * 14 - (rank[i] % 9) * 22) / 380));
    if (t < 1) busy = true;
    const a = look[state(before, i)], b = look[state(shown, i)], k = t * t * (3 - 2 * t);
    const v = a.map((x, j) => x + (b[j] - x) * k);
    pen.fillStyle = `rgb(${v[1]},${v[2]},${v[3]})`;
    pen.beginPath();
    pen.arc((i % cols + .5) * cell, (Math.floor(i / cols) + .5) * cell, v[0] * cell, 0, 7);
    pen.fill();
  }
  if (busy) requestAnimationFrame(dotsAt);
}
function compare(v) {
  if (v === shown) return;
  before = shown; shown = v; began = performance.now();
  const { filled, wrong } = RUNS[v];
  $('#count').innerHTML = `<strong>${wrong} wrong</strong> out of ${filled.toLocaleString('en')} filled`;
  for (const b of document.querySelectorAll('.switch button')) b.setAttribute('aria-pressed', b.dataset.v === v);
  requestAnimationFrame(dotsAt);
}
$('.switch').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { touched = true; compare(b.dataset.v); } });
let touched = false;
dotsAt(1e9);
addEventListener('resize', () => dotsAt(1e9 + performance.now()));
// The first time it is seen, it starts with the old version and changes to the new one
if (!still) {
  compare('old');
  new IntersectionObserver((e, o) => { if (e.some((x) => x.isIntersecting)) { o.disconnect(); setTimeout(() => { if (!touched) compare('new'); }, 1100); } }, { threshold: .55 }).observe(dots);
}
