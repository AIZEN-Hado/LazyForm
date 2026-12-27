"""Draws the moving pictures in the README: python3 docs/diagrams/animate.py (needs fonttools and the Inter font)

GitHub shows an SVG as a picture, so it can't load fonts or run scripts. Letters are stored as shapes and
movement is plain CSS. Without support for it, or with "reduce motion" on, the finished picture is shown.
"""
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

OUT = Path(__file__).resolve().parents[1] / 'assets'
FONTS = Path('/usr/share/fonts/opentype/inter')
WEIGHTS = {500: 'Inter-Medium.otf', 600: 'Inter-SemiBold.otf', 700: 'InterDisplay-Bold.otf'}
THEMES = {
    'light': dict(bg='#ffffff', card='#ffffff', panel='#f4f5f7', line='#dfe2e8', text='#0a0a0a', soft='#555b66', ink='#0a0a0a', on='#ffffff', ok='#16a34a', warn='#b45309', dot='#d9dce3', track='#cfd4dd'),
    'dark': dict(bg='#0d1117', card='#161b22', panel='#161b22', line='#303842', text='#f2f4f7', soft='#aab3bf', ink='#f2f4f7', on='#0d1117', ok='#4ade80', warn='#f5b84a', dot='#252c35', track='#3a434e'),
}
_fonts = {}


def font(weight):
    if weight not in _fonts:
        f = TTFont(FONTS / WEIGHTS[weight])
        _fonts[weight] = (f, f.getGlyphSet(), f.getBestCmap(), f['hmtx'], f['head'].unitsPerEm)
    return _fonts[weight]


def width(s, size, weight, track=0):
    _, _, cmap, hmtx, em = font(weight)
    return sum(hmtx[cmap[ord(c)]][0] for c in s) * size / em + track * size * (len(s) - 1)


def text(s, x, y, size, fill, weight=500, align='left', track=-0.012, cls=''):
    _, glyphs, cmap, hmtx, em = font(weight)
    k = size / em
    w = width(s, size, weight, track)
    x -= {'left': 0, 'center': w / 2, 'right': w}[align]
    pen = SVGPathPen(glyphs, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.'))
    for c in s:
        name = cmap[ord(c)]
        glyphs[name].draw(TransformPen(pen, (k, 0, 0, -k, x, y)))
        x += hmtx[name][0] * k + track * size
    return f'<path{f" class={chr(34)}{cls}{chr(34)}" if cls else ""} fill="{fill}" d="{pen.getCommands()}"/>'


ORB = '''<radialGradient id="o1"><stop offset="0" stop-color="#ffd9b0"/><stop offset="1" stop-color="#ffd9b0" stop-opacity="0"/></radialGradient>
<radialGradient id="o2"><stop offset="0" stop-color="#ffb0d3"/><stop offset="1" stop-color="#ffb0d3" stop-opacity="0"/></radialGradient>
<radialGradient id="o3"><stop offset="0" stop-color="#b4c8ff"/><stop offset="1" stop-color="#b4c8ff" stop-opacity="0"/></radialGradient>
<linearGradient id="o0" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cfe4ff"/><stop offset="1" stop-color="#bfb2ff"/></linearGradient>'''


def orb(x, y, r, n=0):
    return f'''<clipPath id="oc{n}"><circle cx="{x}" cy="{y}" r="{r}"/></clipPath><g clip-path="url(#oc{n})"><circle cx="{x}" cy="{y}" r="{r}" fill="url(#o0)"/>
<g class="spin" style="transform-origin:{x}px {y}px"><circle cx="{x - r * .4}" cy="{y - r * .4}" r="{r * .95}" fill="url(#o1)"/><circle cx="{x - r * .05}" cy="{y + r * .6}" r="{r * .95}" fill="url(#o2)"/><circle cx="{x + r * .55}" cy="{y - r * .25}" r="{r * .95}" fill="url(#o3)"/></g></g>'''


def tick(x, y, r, color, on):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{color}"/><path d="M{x - r * .42:.1f} {y + r * .04:.1f}l{r * .3:.1f} {r * .32:.1f} {r * .56:.1f}-{r * .64:.1f}" fill="none" stroke="{on}" stroke-width="{r * .2:.1f}" stroke-linecap="round" stroke-linejoin="round"/>'


def svg(name, w, h, title, body, css, theme):
    t = THEMES[theme]
    (OUT / f'{name}-{theme}.svg').write_text(f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" role="img" aria-label="{title}"><title>{title}</title>
<defs>{ORB}<pattern id="dots" width="32" height="32" patternUnits="userSpaceOnUse"><circle cx="16" cy="16" r="1.1" fill="{t['dot']}"/></pattern></defs>
<style>.spin{{animation:spin 16s linear infinite}}@keyframes spin{{to{{transform:rotate(360deg)}}}}{css}@media (prefers-reduced-motion:reduce){{*{{animation:none!important}}}}</style>
<rect width="{w}" height="{h}" rx="20" fill="{t['bg']}"/>{body}</svg>\n''')


def hero(theme):
    """Empty boxes fill themselves around the orb, stay a while, and start again."""
    t = THEMES[theme]
    W, H, LOOP = 1280, 440, 9
    fields = [(628, 74, 'First name', 'Riya'), (964, 42, 'Email', 'riya@example.com'), (1010, 186, 'Resume', 'Riya_CV.pdf'), (612, 282, 'Authorized to work?', 'Yes'), (960, 326, 'Years of experience', '3–5 years')]
    css = f'.v{{animation:v {LOOP}s ease-out infinite both}}.k{{transform-box:fill-box;transform-origin:center;animation:k {LOOP}s ease-out infinite both}}.b{{animation:b {LOOP}s ease-out infinite both}}'
    css += '@keyframes v{0%,2%{opacity:0;transform:translateX(-8px)}6%,94%{opacity:1;transform:none}98%,100%{opacity:0}}'
    css += '@keyframes k{0%,4%{opacity:0;transform:scale(.3)}7%{opacity:1;transform:scale(1.18)}9%,94%{opacity:1;transform:none}98%,100%{opacity:0}}'
    css += '@keyframes b{0%,3%{opacity:0}7%,94%{opacity:1}98%,100%{opacity:0}}'
    css += '.breathe{transform-box:fill-box;transform-origin:center;animation:br 6s ease-in-out infinite}@keyframes br{50%{transform:scale(1.035)}}'
    body = f'<rect width="{W}" height="{H}" rx="20" fill="url(#dots)"/>'
    body += text('LazyForm', 78, 190, 92, t['text'], 700, track=-.035)
    body += text('Fill in your details once.', 82, 246, 31, t['text'], 500, track=-.02)
    body += text('Job applications fill themselves.', 82, 286, 31, t['soft'], 500, track=-.02)
    x = 82
    for i, s in enumerate(['Free and open source', 'Never submits for you']):
        w = width(s, 17, 600) + 34
        body += f'<rect x="{x}" y="322" width="{w:.0f}" height="38" rx="19" fill="{t["ink"] if i == 0 else t["panel"]}"/>' + text(s, x + 17, 347, 17, t['on'] if i == 0 else t['text'], 600)
        x += w + 12
    body += f'<g class="breathe">{orb(912, 220, 122)}</g>'
    for i, (x, y, label, value) in enumerate(fields):
        d = f'animation-delay:{i * .55 + .3:.2f}s'
        w = 236
        body += f'<rect x="{x}" y="{y}" width="{w}" height="72" rx="15" fill="{t["card"]}" stroke="{t["line"]}" stroke-width="1.5"/>'
        body += f'<rect class="b" style="{d}" x="{x}" y="{y}" width="{w}" height="72" rx="15" fill="none" stroke="{t["ok"]}" stroke-width="2.5"/>'
        body += text(label, x + 18, y + 28, 15, t['soft']) + f'<g class="v" style="{d}">' + text(value, x + 18, y + 54, 19, t['text'], 600) + '</g>'
        body += f'<g class="k" style="{d}">' + tick(x + w - 24, y + 24, 11, t['ok'], t['card']) + '</g>'
    svg('hero', W, H, 'LazyForm. Fill in your details once. Job applications fill themselves.', body, css, theme)


def flow(theme):
    """A light runs from step to step."""
    t = THEMES[theme]
    W, H, LOOP = 1280, 250, 8
    steps = [('Reads', 'every question'), ('Matches', 'your saved details'), ('Fills', 'what it’s sure of'), ('Leaves', 'the rest to you')]
    n = len(steps)
    css = f'.r{{animation:r {LOOP}s linear infinite both}}.run{{animation:run {LOOP}s cubic-bezier(.6,0,.4,1) infinite both}}@keyframes r{{0%{{opacity:0}}3%,20%{{opacity:1}}27%,100%{{opacity:0}}}}'
    gap = 306
    stops = ''.join(f'{i * 25 + 2}%,{i * 25 + 17}%{{transform:translateX({i * gap}px)}}' for i in range(n))
    css += f'@keyframes run{{0%{{transform:none}}{stops}100%{{transform:translateX({(n - 1) * gap}px)}}}}'
    body = f'<path d="M181 76H{181 + gap * 3}" stroke="{t["track"]}" stroke-width="3" stroke-dasharray="2 10" stroke-linecap="round"/>'
    body += f'<g class="run">{orb(181, 76, 15)}</g>'
    icons = [
        '<path d="M-13-9h26M-13 0h26M-13 9h15"/>',
        '<circle cx="-3" cy="-3" r="10"/><path d="M5 5l9 9"/>',
        '<path d="M-13 1l8 9L13-10"/>',
        '<circle cy="-6" r="6"/><path d="M-12 14c1-8 23-8 24 0"/>',
    ]
    for i, (a, b) in enumerate(steps):
        x = 181 + i * gap
        color = t['warn'] if i == 3 else t['ok'] if i == 2 else t['text']
        body += f'<circle cx="{x}" cy="76" r="40" fill="{t["card"]}" stroke="{t["line"]}" stroke-width="2"/>'
        body += f'<circle class="r" style="animation-delay:{i * LOOP / n}s" cx="{x}" cy="76" r="40" fill="none" stroke="{color}" stroke-width="4"/>'
        body += f'<g transform="translate({x} 76)" fill="none" stroke="{color}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">{icons[i]}</g>'
        body += text(a, x, 168, 31, t['text'], 700, 'center', -.02) + text(b, x, 202, 21, t['soft'], 500, 'center')
    svg('flow', W, H, 'LazyForm reads every question, matches your saved details, fills what it is sure of, and leaves the rest to you.', body, css, theme)


def privacy(theme):
    """Your details stay inside the box. Only what you choose goes through the gate."""
    t = THEMES[theme]
    W, H = 1280, 320
    css = '.f{animation:f 5s ease-in-out infinite}@keyframes f{50%{transform:translateY(-6px)}}.go{animation:go 5s ease-in-out infinite both}@keyframes go{0%,15%{transform:none;opacity:0}25%{opacity:1}70%{opacity:1}85%,100%{transform:translateX(232px);opacity:0}}'
    body = f'<rect x="40" y="36" width="700" height="248" rx="24" fill="{t["panel"]}" stroke="{t["line"]}" stroke-width="2"/>'
    body += text('Your browser', 72, 84, 25, t['text'], 700, track=-.02) + text('Everything you save stays here. There is no LazyForm server.', 72, 114, 19, t['soft'])
    for i, s in enumerate(['Profile', 'Resume', 'Saved answers', 'AI key']):
        x, y = 72 + (i % 2) * 324, 142 + (i // 2) * 66
        body += f'<g class="f" style="animation-delay:{-i * .8}s"><rect x="{x}" y="{y}" width="304" height="52" rx="13" fill="{t["card"] if theme == "light" else "#1f262e"}" stroke="{t["line"]}" stroke-width="1.5"/>' + text(s, x + 20, y + 33, 20, t['text'], 600) + tick(x + 276, y + 26, 11, t['ok'], t['bg']) + '</g>'
    body += f'<path d="M756 160H1000" stroke="{t["track"]}" stroke-width="3" stroke-dasharray="2 10" stroke-linecap="round"/>'
    body += text('only if you', 878, 122, 19, t['soft'], 500, 'center') + text('switch it on', 878, 146, 19, t['soft'], 500, 'center')
    body += f'<g class="go">{orb(764, 160, 11)}</g>'
    body += f'<rect x="1012" y="92" width="228" height="136" rx="24" fill="none" stroke="{t["track"]}" stroke-width="2" stroke-dasharray="7 7"/>'
    body += text('Your AI service', 1126, 152, 23, t['text'], 700, 'center', -.02) + text('with your own key', 1126, 182, 18, t['soft'], 500, 'center')
    svg('privacy', W, H, 'Your profile, resume, saved answers and AI key stay in your browser. Text goes to an AI service only if you switch that on with your own key. There is no LazyForm server.', body, css, theme)


for theme in THEMES:
    hero(theme)
    flow(theme)
    privacy(theme)
print(*(f'{p.name} {p.stat().st_size // 1024} KB' for p in sorted(OUT.glob('*.svg'))), sep='\n')
