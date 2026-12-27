/*
 * Builds the website into site/dist: npm run site
 * The guides come from docs/*.md, PRIVACY.md and SECURITY.md, so the site and the repository always agree.
 * The live demo uses the extension's own files. The build stops if a link leads nowhere.
 */
import { marked } from 'marked';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, '..');
const OUT = path.join(HERE, 'dist');
const URL_ = 'https://lazyform.fizzmoth.dev';
const REPO = 'https://github.com/AIZEN-Hado/LazyForm';
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
const write = (p, s) => { fs.mkdirSync(path.dirname(path.join(OUT, p)), { recursive: true }); fs.writeFileSync(path.join(OUT, p), s); };
const copy = (from, to) => { fs.mkdirSync(path.dirname(path.join(OUT, to)), { recursive: true }); fs.copyFileSync(path.join(ROOT, from), path.join(OUT, to)); };

fs.rmSync(OUT, { recursive: true, force: true });
const src = (f) => read('site', 'src', f);
for (const f of ['orb.js', 'home.js', 'styles.css', 'try.css', 'try.js']) write(f, src(f));
write('try.html', src('try.html'));
write('engine/shim.js', src('shim.js'));
for (const f of ['facts', 'model', 'matcher', 'filler']) copy(`extension/content/${f}.js`, `engine/${f}.js`);
for (const f of ['display', 'sans']) copy(`node_modules/@fontsource-variable/funnel-${f}/files/funnel-${f}-latin-wght-normal.woff2`, `fonts/funnel-${f}.woff2`);
copy('dist/lazyform-extension.zip', 'lazyform-extension.zip');
copy('docs/assets/walkthrough-dark.mp4', 'walkthrough.mp4');
copy('site/src/walkthrough.jpg', 'walkthrough.jpg');
copy('site/src/share.png', 'share.png');
copy('extension/icons/icon128.png', 'icon.png');

const version = JSON.parse(read('extension', 'manifest.json')).version;
const size = Math.round(fs.statSync(path.join(ROOT, 'dist/lazyform-extension.zip')).size / 1024 / 102.4) / 10 + ' MB';
// A new address for changed styles and scripts, so nobody keeps an old copy
const tag = createHash('sha256').update(fs.readdirSync(OUT).filter((f) => /\.(css|js)$/.test(f)).map((f) => fs.readFileSync(path.join(OUT, f))).join('')).digest('hex').slice(0, 8);

const page = ({ title, about, at, body, script = '', kind = '' }) => `<!doctype html>
<html lang="en"${kind}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${about}">
${at === null ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${URL_}${at}">`}
<meta property="og:title" content="${title}"><meta property="og:description" content="${about}"><meta property="og:type" content="website"><meta property="og:url" content="${URL_}${at || '/'}"><meta property="og:image" content="${URL_}/share.png"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#050507">
<link rel="icon" href="/icon.png" type="image/png">
<link rel="preload" href="/fonts/funnel-display.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css?${tag}">${script}
</head>
<body>
<a class="skip" href="#main">Skip to the page</a>
<header class="top"><nav aria-label="Main"><a class="logo" href="/"><i></i>LazyForm</a><a href="/docs/">Guides</a><a class="far" href="/docs/privacy/">Privacy</a><a class="far" href="${REPO}">GitHub</a><a class="button small" href="/lazyform-extension.zip" download>Download</a></nav></header>
${body}
<footer><div><span>Made by Yashsingh Chauhan</span><a href="/docs/">Guides</a><a href="/docs/privacy/">Privacy</a><a href="${REPO}">GitHub</a><a href="${REPO}/issues">Report a problem</a><a href="${REPO}/blob/main/LICENSE">MIT License</a></div></footer>
</body>
</html>
`;

write('index.html', page({
  title: 'LazyForm: fill in your details once',
  about: 'A free Chrome extension that fills in job applications for you. It leaves the hard questions and the Submit button to you.',
  at: '/', body: src('index.html').replace('{{version}}', version).replace('{{size}}', size),
  script: `\n<script type="module" src="/home.js?${tag}"></script>`,
}));
// home.js loads the orb by name, so give it the same new address
write('home.js', src('home.js').replace("'./orb.js'", `'./orb.js?${tag}'`));

// ---- Guides ----------------------------------------------------------------------------------
const GUIDES = [
  ['', 'site/src/install.md', 'Get started', 'How to install LazyForm in Chrome, fill your first application and update it.'],
  ['using', 'docs/using-lazyform.md', 'Using LazyForm', 'Shortcuts, what LazyForm fills, permissions and known limits.'],
  ['written-answers', 'docs/written-answers.md', 'Written answers', 'Drafts from your resume, answers about a company, and what an AI service gets.'],
  ['how-it-works', 'docs/how-it-works.md', 'How it works', 'The parts of LazyForm and how auto-apply decides what to do.'],
  ['accuracy', 'docs/accuracy.md', 'Accuracy', 'How often LazyForm gets an answer wrong, and how that was measured.'],
  ['privacy', 'PRIVACY.md', 'Privacy policy', 'What LazyForm stores, where, and what can leave your computer.'],
  ['security', 'SECURITY.md', 'Security', 'What LazyForm defends against, what it cannot, and how to report a problem.'],
  ['development', 'docs/development.md', 'Development', 'Tests, project structure and how the pictures and video are made.'],
];
const slug = (h) => h.replace(/<[^>]+>|&\w+;|&#\d+;/g, '').trim().toLowerCase().replace(/[^\w\- ]/g, '').replace(/ /g, '-');
const at = (g) => '/docs/' + (g[0] ? g[0] + '/' : '');

function link(href, from) {
  if (/^(https?:|#|\/|mailto:)/.test(href)) return href;
  const [file, hash] = href.split('#');
  const target = path.posix.normalize(path.posix.join(path.posix.dirname(from), file));
  const guide = GUIDES.find((g) => g[1] === target);
  if (guide) return at(guide) + (hash ? '#' + hash : '');
  if (!fs.existsSync(path.join(ROOT, target))) throw new Error(`${from}: ${href} doesn't exist`);
  return `${REPO}/${fs.statSync(path.join(ROOT, target)).isDirectory() ? 'tree' : 'blob'}/main/${target}${hash ? '#' + hash : ''}`;
}

GUIDES.forEach((g, n) => {
  const [, file, name, about] = g;
  const md = read(file)
    .replace(/^\[← Back.*\n/m, '')
    .replace(/<details>[\s\S]*?```mermaid[\s\S]*?<\/details>/g, '') // GitHub draws this one, and the picture above it says the same
    .replace(/<picture>[\s\S]*?srcset="([^"]+-dark\.\w+)"[\s\S]*?alt="([^"]*)"[\s\S]*?<\/picture>/g, '<img src="$1" alt="$2">');
  const heads = [];
  let html = marked.parse(md)
    .replace(/<h([23])>([\s\S]*?)<\/h\1>/g, (_, l, t) => { const id = slug(t); if (l === '2') heads.push([id, t.replace(/<[^>]+>/g, '')]); return `<h${l} id="${id}">${t}</h${l}>`; })
    .replace(/<table>[\s\S]*?<\/table>/g, '<div class="table" tabindex="0" role="region" aria-label="Table">$&</div>')
    .replace(/<a href="([^"]+)"/g, (_, h) => `<a href="${link(h, file)}"`)
    .replace(/<img src="([^"]+)"/g, (_, s) => {
      const f = path.posix.join(path.posix.dirname(file), s);
      copy(f, 'media/' + path.basename(f));
      const b = fs.readFileSync(path.join(ROOT, f)); // a PNG keeps its size here
      return `<img loading="lazy" width="${b.readUInt32BE(16)}" height="${b.readUInt32BE(20)}" src="/media/${path.basename(f)}"`;
    })
    .replace(/ width="\d+%"/g, '');
  const nav = GUIDES.map((x) => `<li><a href="${at(x)}"${x === g ? ' aria-current="page"' : ''}>${x[2]}</a>${x === g && heads.length > 1 ? `<ul>${heads.map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join('')}</ul>` : ''}</li>`).join('');
  const turn = [GUIDES[n - 1], GUIDES[n + 1]].map((x, i) => (x ? `<a href="${at(x)}">${i ? `${x[2]} →` : `← ${x[2]}`}</a>` : '')).join('');
  write(at(g).slice(1) + 'index.html', page({
    title: `${name} · LazyForm`, about, at: at(g), script: `\n<script type="module" src="/docs.js?${tag}"></script>`,
    body: `<div class="docs"><nav class="side" aria-label="Guides"><details open><summary>All guides</summary><ul>${nav}</ul></details></nav><main id="main"><article>${html}</article><div class="turn">${turn}</div></main></div>`,
  }));
});
write('docs.js', "// On a small screen the list of guides starts closed\nif (matchMedia('(max-width:1000px)').matches) document.querySelector('.side details').open = false;\n");

write('404.html', page({ title: 'Page not found · LazyForm', about: 'This page does not exist.', at: null, body: '<main id="main" class="lost"><h1>Nothing to fill in here</h1><p class="lead">This page doesn\'t exist. It may have moved.</p><a class="button" href="/">Go to the home page</a></main>' }));
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${URL_}/sitemap.xml\n`);
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', ...GUIDES.map(at)].map((p) => `<url><loc>${URL_}${p}</loc></url>`).join('')}</urlset>\n`);
// no-transform keeps Cloudflare from adding its own analytics script to the pages
write('_headers', `/*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; media-src 'self'; frame-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'self'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Strict-Transport-Security: max-age=31536000
${['/', '/try', '/docs/*'].map((p) => `${p}\n  Cache-Control: public, max-age=0, must-revalidate, no-transform\n`).join('')}/fonts/*
  Cache-Control: public, max-age=31536000, immutable
/lazyform-extension.zip
  Content-Disposition: attachment; filename="lazyform-extension.zip"
`);

// ---- Every link must lead somewhere ------------------------------------------------------------
const all = fs.readdirSync(OUT, { recursive: true }).map(String);
const bad = [];
for (const f of all.filter((x) => x.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(OUT, f), 'utf8');
  for (const [, u] of html.matchAll(/(?:href|src|poster)="([^"]+)"/g)) {
    if (/^https?:/.test(u)) continue;
    const [p, hash] = u.split('#');
    const file = p.split('?')[0];
    const real = !file ? f : file.endsWith('/') ? file.slice(1) + 'index.html' : fs.existsSync(path.join(OUT, file)) ? file.slice(1) : file.slice(1) + '.html';
    if (!fs.existsSync(path.join(OUT, real))) bad.push(`${f}: ${u}`);
    else if (hash && !fs.readFileSync(path.join(OUT, real), 'utf8').includes(`id="${hash}"`)) bad.push(`${f}: ${u}`);
  }
}
if (bad.length) { console.error('Links that lead nowhere:\n' + bad.join('\n')); process.exit(1); }
console.log(`site/dist: ${all.filter((f) => f.endsWith('.html')).length} pages, version ${version}`);
