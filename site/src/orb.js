/*
 * The LazyForm orb. One canvas that travels down the page: it rests at each [data-orb] element
 * and moves to the next one as you scroll. Falls back to a plain CSS gradient without WebGL,
 * and stands still for people who switch off motion.
 */
const FRAG = `
precision highp float;
uniform float size, time, energy; uniform vec2 look;
const vec3 PEACH = vec3(1., .62, .36), PINK = vec3(1., .36, .67), BLUE = vec3(.36, .42, 1.), SKY = vec3(.35, .82, 1.);
void main() {
  vec2 p = (gl_FragCoord.xy * 2. - size) / size / 0.6;
  float d = length(p), z = sqrt(max(0., 1. - d * d));
  vec3 n = vec3(p, z), q = n * 1.15 + vec3(look * .35, 0.);
  for (float i = 1.; i < 5.; i++) q += (.46 + energy * .16) * sin(q.yzx * 1.55 + time * .22 + i * 1.7);
  vec3 c = mix(BLUE, PINK, smoothstep(.15, .85, .5 + .5 * sin(q.x * 1.25 + q.y)));
  c = mix(c, PEACH, smoothstep(.12, .9, .5 + .5 * sin(q.y * 1.4 - q.z)));
  c = mix(c, SKY, .7 * smoothstep(.66, 1., .5 + .5 * sin(q.z * 1.3 + q.x * .8 + 2.)));
  float light = dot(n, normalize(vec3(-.45 + look.x * .3, .62 + look.y * .3, .62)));
  vec3 ball = c * mix(.05, 1.18, smoothstep(-.55, .85, light));
  ball += pow(max(0., light), 14.) * .22;
  ball += pow(1. - z, 3.2) * mix(BLUE, PINK, .5 + .5 * p.x) * .75;
  float in_ = 1. - smoothstep(.988, 1., d);
  float halo = exp(-max(0., d - 1.) * 6.5) * (.2 + energy * .25) * smoothstep(1.66, 1.1, d);
  vec3 hc = mix(BLUE, PINK, .5 + .5 * sin(atan(p.y, p.x) + time * .15));
  gl_FragColor = vec4(mix(hc * halo, min(ball, 1.), in_), mix(halo, 1., in_));
}`;

const still = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = document.getElementById('orb');
const stops = [...document.querySelectorAll('[data-orb]')];
let energy = 0;
export const pulse = () => { energy = 1; };

function setup() {
  const px = innerWidth < 700 ? 640 : 1100;
  canvas.width = canvas.height = px;
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }'], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(['size', 'time', 'energy', 'look'].map((k) => [k, gl.getUniformLocation(prog, k)]));
  gl.uniform1f(u.size, px);
  return (time, look) => {
    gl.uniform1f(u.time, time);
    gl.uniform1f(u.energy, energy);
    gl.uniform2f(u.look, look[0], look[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

const ease = (x) => x * x * (3 - 2 * x);

// Where the orb is now: resting at a stop, or on its way between two
function place() {
  const vh = innerHeight;
  const at = stops.map((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };
  });
  const rest = vh * .5; // how far from the middle of the screen a stop still holds the orb
  let i = at.findIndex((s) => s.y > vh / 2 - rest);
  if (i < 0) i = at.length - 1;
  const next = at[i], prev = at[i - 1];
  // The last stop may never reach the middle, because the page ends first
  const end = i === at.length - 1 ? next.y - (document.documentElement.scrollHeight - vh - scrollY) : 0;
  const edge = Math.max(vh / 2 + rest, end + 60);
  const until = next.y - edge;
  if (!prev || until <= 0) return next;
  const gap = next.y - prev.y - rest + vh / 2 - edge;
  const t = Math.min(1, Math.max(0, 1 - until / Math.max(1, gap)));
  // Far apart: it fades out near one stop and back in near the other, so it never covers what is between
  const dip = gap > vh * .4 ? Math.max(0, Math.abs(t - .5) * 2 - .55) / .45 : 1;
  const k = ease(t);
  return { x: prev.x + (next.x - prev.x) * k, y: prev.y + (next.y - prev.y) * k, w: (prev.w + (next.w - prev.w) * k) * (.4 + .6 * dip), o: dip };
}

const draw = canvas && stops.length ? setup() : null;
if (!draw) document.documentElement.classList.add('plain-orb');
else {
  const look = [0, 0], want = [0, 0];
  addEventListener('pointermove', (e) => { want[0] = e.clientX / innerWidth * 2 - 1; want[1] = 1 - e.clientY / innerHeight * 2; }, { passive: true });
  const base = 1000; // the canvas is this wide on the page before it is scaled
  let from = performance.now();
  const frame = (now) => {
    const p = place();
    const half = p.w / .6 / 2;
    const seen = p.o !== 0 && p.y + half > 0 && p.y - half < innerHeight;
    canvas.style.opacity = seen ? p.o ?? 1 : 0;
    if (seen) {
      canvas.style.transform = `translate(${p.x - base / 2}px, ${p.y - base / 2}px) scale(${p.w / .6 / base})`;
      if (!still.matches) for (const j of [0, 1]) look[j] += (want[j] - look[j]) * .04;
      energy *= .955;
      draw(still.matches ? 8 : 8 + (now - from) / 1000, look);
    }
    if (!still.matches) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  if (still.matches) for (const e of ['scroll', 'resize']) addEventListener(e, () => requestAnimationFrame(frame), { passive: true });
}
