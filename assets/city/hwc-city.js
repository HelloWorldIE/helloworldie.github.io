/* ==========================================================================
   HelloWorld hub: the City (#/city).
   An ES module that hwc-ui.js loads only when someone opens the City, so the rest of the hub never
   downloads three.js. A calm architectural model on a paper table, at two levels:

     the town         every project in the account (Bryan, 2026-12-14: "go ahead and rebuild our
                      github city scape"). town/town.js builds it from what each project's files say
                      (the facts, read by city-facts.js in the viewer's browser): one long loop of
                      road, districts by stage from idea to live, a plot for each project with its
                      generated building, its people, its grounds and its state, and old lanes for
                      retired ones. Every object stands for something; the key (keyData) says what.
     inside           one project, or one of its folders: each file a building (form = file type),
                      fonts as columns, SVGs as statues, pictures carved in stone, folders as blocks
                      you can go into.

   The bot swims the ring road from stage to stage, in jellyfish strokes, with a light trail behind
   him, and swims to whatever is selected. Nothing is printed on the table itself (Bryan,
   2026-12-13). Violet means live, selected or now, and nothing else. Colour reaches this module
   only through the palette handler, light or dark; it never reads CSS, page globals or the
   sign-in token. It talks to hwc-ui.js only through the handlers given to mountCity() and the
   methods below.
   ========================================================================== */
import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/addons/controls/OrbitControls.js';
import { PointerLockControls } from '../vendor/three/addons/controls/PointerLockControls.js';
import { CSS2DRenderer, CSS2DObject } from '../vendor/three/addons/renderers/CSS2DRenderer.js';
import { mergeGeometries } from '../vendor/three/addons/utils/BufferGeometryUtils.js';
import { SVGLoader } from '../vendor/three/addons/loaders/SVGLoader.js';
import { variantGeometry, variantFor, fileTone, familyFor, extOf, signatureOf, KEY, KEY_GLYPH } from './city-architecture.js?v=1';
import { layoutPoly, plotToSite, blobPolygon, polyCentroid, inradiusAt, polyArea, seedPlan, roundPoly } from './city-plan.js?v=1';
import * as P from './city-props.js?v=2';
import { helloworld } from '../mascot/characters/helloworld.js';
import { fileFacts, shapeGeometry, fileMaterial, fileDepthMaterial, fileUniforms, setFileColours, thingGeometry, thingTheme, thingMaterial, insideKey, insidePicture, THEMES as TOWN_THEMES, MAX_CONES, FLOOR_H, THING } from './inside/inside.js?v=1';
import { buildTown, preloadKit, LINE_Y as TOWN_LINE_Y, HOOKS as TOWN_HOOKS, ICONS as TOWN_ICONS, KEY_SVG as TOWN_SVG, keyGlyph as townGlyph } from './town/town.js?v=5';
export { TOWN_SVG, townGlyph };

export { KEY, KEY_GLYPH };

const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');
const MAX_H = 26;
const BOT_W = 11;                   /* the bot's width in the world: about a small building in the town */
const WALK_EYE = 2.0, TOWN_EYE = 3.4;   /* the town's people are 2.8 tall */
const SLAB = 0.5;                  /* a district's plot, edge to top */
const BASE = 0.58;                 /* where buildings stand: on the plot and its lot */
const YAXIS = new THREE.Vector3(0, 1, 0);
/* The standard view: a calm three-quarter view from the south-west, about 32 degrees up. */
const VIEW_DIR = new THREE.Vector3(-0.486, 0.53, 0.695).normalize();
const FACE = Math.atan2(VIEW_DIR.x, VIEW_DIR.z);                    /* statues and boards turn to face it */
const DOWN_DIR = new THREE.Vector3(VIEW_DIR.x * 0.42, 0.9, VIEW_DIR.z * 0.42).normalize();   /* steeper, to see into a garden past tall neighbours */
const RIGHT = new THREE.Vector3(VIEW_DIR.z, 0, -VIEW_DIR.x).normalize();   /* the screen's right, on the table */
const FAR = new THREE.Vector3(-VIEW_DIR.x, 0, -VIEW_DIR.z).normalize();    /* the screen's top, on the table */
const PORTRAIT_DIR = new THREE.Vector3(-RIGHT.x, 0.82, -RIGHT.z).normalize();   /* a phone: along the road, steeper (about 55 degrees) */
const POINTED = { tower: 1, pavilion: 1, spire: 1, house: 1, silo: 1 };
const clamp = THREE.MathUtils.clamp;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const settle = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3.2);                       /* the brand's settle: fast out, long soft landing */
const backOut = (t, s = 1.4) => { t = clamp(t, 0, 1) - 1; return 1 + (s + 1) * t * t * t + s * t * t; };   /* the brand's "alive" ease, a little overshoot */
/* The jellyfish pulse, as an ease: a small gather back, one push that carries a little past, then a
   long settle. The same curve moves the camera and the bot. */
export function pulse(t, a = 0.02) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const g = 0.12, p = 0.6;
  if (t < g) return -a * (1 - Math.cos((t / g) * Math.PI / 2));
  if (t < g + p) { const k = (t - g) / p; return -a + (1 + 2 * a) * (1 - Math.pow(1 - k, 3)); }
  const k = (t - g - p) / (1 - g - p);
  return 1 + a - a * (0.5 - 0.5 * Math.cos(k * Math.PI));
}

/* What each form of main building is (the form comes from kind_details in the config). */
export const FORM = {
  tower:    { tier: [1, 3], crown: ['none', 'antenna'], h: [13, 26], plot: 5, foot: 11, label: 'Pill towers' },
  drum:     { tier: [0, 2], crown: ['none', 'lantern'], h: [6, 10], plot: 4, foot: 12, label: 'Round halls' },
  monolith: { tier: [0, 3], crown: ['flat', 'flat', 'vault', 'lantern'], h: [6, 18], plot: 3, foot: 10, label: 'Soft blocks' },
  pavilion: { tier: [1, 1], crown: ['none'], h: [7, 11], plot: 3, foot: 11, label: 'Domed pavilions' },
  spire:    { tier: [0, 2], crown: ['none', 'needle'], h: [9, 16], plot: 3, foot: 9, label: 'Stacked pills' },
  stele:    { tier: [0, 1], crown: ['none'], h: [6, 11], plot: 2, foot: 8, label: 'Slim slabs' },
  hall:     { tier: [1, 3], crown: ['flat', 'dome'], h: [6, 11], plot: 3, foot: 11, label: 'Columned halls' },
  works:    { tier: [0, 1], crown: ['none'], h: [4, 8], plot: 1.5, foot: 7, label: 'Workshops' },
  house:    { tier: [0, 1], crown: ['none'], h: [4, 7], plot: 1.2, foot: 6.5, label: 'Houses' },
  silo:     { tier: [0, 1], crown: ['none'], h: [6, 10], plot: 2.5, foot: 8, label: 'Silos' }
};

function hash32(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
const unit = (str, salt) => (hash32(str + '|' + salt) % 10000) / 10000;

export function fmtBytes(n) {
  if (!n) return 'empty';
  if (n < 1024) return n + ' bytes';
  if (n < 1048576) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
  return (n / 1048576).toFixed(1) + ' MB';
}
const FAMILY_LABEL = {}; KEY.forEach((k) => { FAMILY_LABEL[k.arch] = k.label; });
export function fileTypeLabel(path) {
  const fam = familyFor(path);
  if (fam === 'hall' && !/^(css|scss|sass|less)$/.test(extOf(path))) return 'Other';   /* unknown types are drawn as halls */
  return FAMILY_LABEL[fam] || 'Other';
}

/* File kinds that become props rather than buildings. */
const IS_FONT = /\.(woff2?|ttf|otf)$/i, IS_SVG = /\.svg$/i, IS_IMG = /\.(png|jpe?g|gif|webp)$/i;
const IS_TEST = /(^|\/)(tests?|spec|__tests__)\//i;
const IS_VENDOR = /(^|\/)(node_modules|vendor|dist|build|\.git|\.github)\//i;
const IS_JUNK = /(^|\/)(license|licence|license\.md|license\.txt|\.gitignore|\.gitattributes|\.editorconfig|package-lock\.json|composer\.lock|yarn\.lock|pnpm-lock\.yaml)$|\.min\.(js|css)$|\.map$/i;
/* A font file's name as people would say it, and how to draw with it. */
function fontInfo(path) {
  const base = path.split('/').pop().replace(/\.(woff2?|ttf|otf)$/i, '');
  const stem = base.split(/[-_]/)[0].toLowerCase();
  const title = base.replace(/[-_]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\b(latin|normal|ext)\b/gi, '').replace(/\s+/g, ' ').trim();
  const num = /(^|[-_ ])([1-9]00)([-_ ]|$)/.exec(base);
  const weight = num ? +num[2] : /black|heavy/i.test(base) ? 900 : /bold/i.test(base) ? 700 : /light/i.test(base) ? 300 : 400;
  const italic = /italic|oblique/i.test(base);
  return { stem, title: (title.charAt(0).toUpperCase() + title.slice(1)) || base, weight, italic };
}

/* A file list ({p: path, s: size, h: sha}) as a folder tree. */
function toTree(files) {
  const root = { dirs: new Map(), files: [], value: 0, count: 0 };
  files.forEach((f) => {
    const parts = f.p.split('/');
    const v = Math.max(120, f.s || 120);
    let node = root;
    node.value += v; node.count++;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!node.dirs.has(parts[i])) node.dirs.set(parts[i], { dirs: new Map(), files: [], value: 0, count: 0, name: parts[i] });
      node = node.dirs.get(parts[i]);
      node.value += v; node.count++;
    }
    node.files.push({ path: f.p, name: parts[parts.length - 1], size: f.s || 0, sha: f.h, value: v });
  });
  return root;
}
function descend(node, path) {
  let n = node;
  for (const p of path.split('/')) { if (!n || !n.dirs.has(p)) return null; n = n.dirs.get(p); }
  return n;
}
function inPoly(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
/* One material for every building. Floor lines are drawn in the shader from the building's real
   height. `aLit` turns the cap Signal Violet (1, hover) and tints the body too (2, selected); the
   change eases over about 0.6 s on the CPU side. No emission, no glow: matte paper. */
const TMP_C = new THREE.Color();
function towerMaterial(uniforms) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uAccent = uniforms.uAccent;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aLit; attribute float aH; attribute float aSeed;
        varying float vLit; varying float vH; varying float vSeed;
        varying vec3 vLocal; varying vec3 vObjN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLit = aLit; vH = aH; vSeed = aSeed; vLocal = position; vObjN = normal;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uAccent;
        varying float vLit; varying float vH; varying float vSeed;
        varying vec3 vLocal; varying vec3 vObjN;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float rows = max(2.0, floor(vH / 2.8));
        float band = fract(vLocal.y * rows + vSeed * 0.37);
        float floorLine = (1.0 - smoothstep(0.0, 0.07, band)) * (1.0 - step(0.5, abs(vObjN.y))) * step(0.06, vLocal.y);
        diffuseColor.rgb *= 1.0 - 0.035 * floorLine;
        diffuseColor.rgb *= mix(0.93, 1.0, clamp(vLocal.y * 3.0, 0.0, 1.0));
        float cap = smoothstep(0.74, 0.8, vLocal.y);
        float tint = max(clamp(vLit, 0.0, 1.0) * cap, clamp(vLit - 1.0, 0.0, 1.0) * 0.55);
        diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, tint);`);
  };
  mat.customProgramCacheKey = () => 'hwc-tower';
  return mat;
}

/* How the bot swims (assets/mascot/AGENTS.md 3.4, and Bryan, 2026-11-26: "once its momentum runs
   out it's already got everything ready to push on ... a jellyfish on a mission"). Speed is a row
   of pulses, each a quick push that peaks after 0.4 s and then coasts; the next push starts while
   the last is still carrying him (at about a third of its peak), so he never stops between them.
   A journey starts with a small gather (a pull back against the travel) and ends with one long
   glide that eases to rest. Returns the share of the way covered at any share of the time. */
function strideTable(n) {
  const SP = 1.25, X0 = 0.4, TAIL = 2.4, G = 0.32, N = 320;
  const D = G + (n - 1) * SP + TAIL, cum = new Float32Array(N + 1);
  let acc = 0, prev = 0;
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * D;
    let v = t < G ? -0.22 * Math.sin(Math.PI * t / G) : 0;                        /* gather */
    for (let k = 0; k < n; k++) { const x = (t - G - k * SP) / X0; if (x > 0) v += x * Math.exp(1 - x); }   /* pushes */
    const e = t / D;
    if (e > 0.78) { const q = (e - 0.78) / 0.22; v *= 1 - q * q * (3 - 2 * q); }    /* the last glide eases to rest */
    if (i) acc += (v + prev) / 2;
    cum[i] = acc; prev = v;
  }
  const total = cum[N] || 1;
  return { D, sAt(k) { const f = clamp(k, 0, 1) * N, i = Math.floor(f), j = Math.min(N, i + 1); return (cum[i] + (cum[j] - cum[i]) * (f - i)) / total; } };
}

/* Keyframes: [[seconds, value, ease of the segment that ends here], ...]; eases from the mascot engine. */
const EASE = {
  in: (k) => k * k, out: (k) => 1 - (1 - k) * (1 - k), io: (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2),
  sine: (k) => 0.5 - 0.5 * Math.cos(Math.PI * k), back: (k) => { const c = 2.2; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); }
};
function keyAt(f, t) {
  if (t <= f[0][0]) return f[0][1];
  for (let i = 1; i < f.length; i++) {
    if (t <= f[i][0]) { const k = (t - f[i - 1][0]) / Math.max(1e-6, f[i][0] - f[i - 1][0]); return f[i - 1][1] + (f[i][1] - f[i - 1][1]) * (EASE[f[i][2] || 'sine'])(k); }
  }
  return f[f.length - 1][1];
}
/* His routines at rest, from the mascot engine's expressions. Eyes in head widths, hops in body widths, turns in radians. */
const BOT_ACTS = {
  look:    { yaw: [[0, 0], [0.7, -0.55, 'sine'], [1.4, -0.55], [2.3, 0.55, 'sine'], [2.8, 0.55], [3.5, 0, 'sine']],
             eyeX: [[0, 0], [0.4, -0.04, 'out'], [1.4, -0.04], [1.8, 0.04, 'out'], [2.8, 0.04], [3.3, 0, 'sine']] },
  tilt:    { roll: [[0, 0], [0.8, 0.1, 'io'], [2.2, 0.1], [3.0, 0, 'io']], eyeY: [[0, 0], [0.5, 0.012, 'out'], [2.2, 0.012], [3.0, 0, 'io']] },
  bored:   { hop: [[0, 0], [0.9, -0.05, 'io'], [1.6, -0.05], [2.6, 0, 'io']], roll: [[0, 0], [0.9, -0.035, 'io'], [1.6, -0.035], [2.6, 0, 'io']],
             eyeSY: [[0, 1], [0.9, 0.7, 'io'], [1.6, 0.7], [2.6, 1, 'io']], eyeY: [[0, 0], [0.9, -0.02, 'io'], [1.6, -0.02], [2.6, 0, 'io']] },
  happy:   { eyeSY: [[0, 1], [0.34, 0.62, 'back'], [1.2, 0.62], [1.6, 1, 'sine']], eyeY: [[0, 0], [0.34, 0.02, 'back'], [1.2, 0.02], [1.6, 0, 'sine']],
             hop: [[0, 0], [0.25, 0.12, 'out'], [0.5, 0, 'in'], [0.62, 0.03, 'out'], [0.74, 0, 'in']] },
  nod:     { pitch: [[0, 0], [0.18, 0.2, 'out'], [0.36, 0, 'io'], [0.54, 0.15, 'out'], [0.78, 0, 'io']] },
  wink:    { eyeSYL: [[0, 1], [0.1, 0.12, 'in'], [0.45, 0.12], [0.6, 1, 'out']], eyeSYR: [[0, 1], [0.2, 0.8, 'out'], [0.45, 0.8], [0.6, 1, 'out']],
             roll: [[0, 0], [0.2, 0.07, 'out'], [0.5, 0.07], [0.75, 0, 'io']] },
  stretch: { sy: [[0, 1], [0.5, 1.07, 'out'], [0.85, 1.07], [1.35, 1, 'back']], sx: [[0, 1], [0.5, 0.97, 'out'], [0.85, 0.97], [1.35, 1, 'back']],
             eyeSY: [[0, 1], [0.5, 0.5, 'io'], [0.85, 0.5], [1.35, 1, 'io']] },
  spin:    { sy: [[0, 1], [0.14, 0.94, 'in'], [0.34, 1.04, 'out'], [0.55, 1, 'io']], hop: [[0, 0], [0.34, 0.1, 'out'], [0.95, 0.1], [1.25, 0, 'in']],
             yaw: [[0, 0], [0.25, 0], [1.25, Math.PI * 2, 'io']] }
};

/* The palette, as colours and numbers, so it can be eased from one theme to the other. */
const FACADE_FB = ['#f2a9b8', '#f6be94', '#f0d27e', '#9fd8b4', '#95c9ec', '#aab6f2', '#c6b0f2', '#ef9f8e', '#b7d2a0', '#8fd2ca'];
/* A project's own colour: the same in every view, picked from its name. */
const facadeOf = (key) => hash32(String(key) + '|facade') % FACADE_FB.length;
const C = (v, fb) => new THREE.Color(typeof v === 'string' || typeof v === 'number' ? v : fb);
const N = (v, fb) => (typeof v === 'number' && isFinite(v) ? v : fb);
function readPalette(p) {
  p = p || {};
  const t = p.tones || {}, out = { dark: !!p.dark, tones: {} };
  const fb = { body: '#ffffff', body2: '#efedf5', body3: '#e3e0ec', card: '#ffffff', edge: '#e2e0e8', lot: '#faf9fd', statue: '#cfcadb', ink: '#262430',
    accent: '#6d44e0', accentSoft: '#a98bff', accentFaint: '#d9cffb', lawn: '#f1eff7', tree: '#dedbe8', dim: '#e3e0ec', frame: '#ffffff', stone: '#ffffff' };
  P.TONES.forEach((n) => { out.tones[n] = C(t[n], fb[n]); });
  const pair = (a, c, i) => ({ color: C(a && a[0], c), i: N(a && a[1], i) });
  out.key = pair(p.key, '#ffffff', 1.25);
  out.fill = pair(p.fill, '#6d44e0', 0);
  out.hemi = { sky: C(p.hemi && p.hemi[0], '#ffffff'), ground: C(p.hemi && p.hemi[1], '#dcd9e4'), i: N(p.hemi && p.hemi[2], 2.3) };
  out.shadow = pair(p.shadow, '#262430', 0.14);
  out.link = pair(p.link, '#262430', 0.16);
  out.route = pair(p.route, '#6d44e0', 0.85);
  out.flags = (Array.isArray(p.flags) && p.flags.length ? p.flags : ['#262430', '#6b6880', '#a19fb0', '#cfcbdc']).map((c) => C(c, '#6b6880'));
  /* the buildings' own colours (Bryan, 2026-11-26: "colourful and diverse"): soft tones from the
     brand's confetti, one per project, its files in lighter shades of it */
  out.facades = (Array.isArray(p.facades) && p.facades.length ? p.facades : FACADE_FB).map((c) => C(c, '#ffffff'));
  return out;
}
function lerpPalette(a, b, k) {
  const out = { dark: k < 0.5 ? a.dark : b.dark, tones: {} };
  P.TONES.forEach((n) => { out.tones[n] = a.tones[n].clone().lerp(b.tones[n], k); });
  ['key', 'fill', 'shadow', 'link', 'route'].forEach((x) => { out[x] = { color: a[x].color.clone().lerp(b[x].color, k), i: a[x].i + (b[x].i - a[x].i) * k }; });
  out.hemi = { sky: a.hemi.sky.clone().lerp(b.hemi.sky, k), ground: a.hemi.ground.clone().lerp(b.hemi.ground, k), i: a.hemi.i + (b.hemi.i - a.hemi.i) * k };
  out.flags = b.flags.map((c, i) => (a.flags[i] ? a.flags[i].clone().lerp(c, k) : c.clone()));
  out.facades = b.facades.map((c, i) => (a.facades[i] ? a.facades[i].clone().lerp(c, k) : c.clone()));
  return out;
}

export class City {
  constructor(host, handlers = {}) {
    this.host = host;
    this.h = Object.assign({
      palette() { return {}; }, botSize() { return 48; },
      onSelect() {}, onLevel() {}, onWalk() {}, onOpen() {}, onOpenSite() {}, onTour() {}, onAnchor() {}, onTownProgress() {},
      fetchBlob() { return Promise.resolve(null); }, loadImage() { return Promise.resolve(null); }, preview() { return Promise.resolve(null); }
    }, handlers);
    this.items = []; this.hoods = []; this.platforms = []; this.sites = [];
    this.files = new Map(); this.roots = new Map(); this.sigs = new Map(); this.names = new Map();
    this.level = { kind: 'estate' };
    this.districts = []; this.towers = []; this.batches = new Map(); this.labels = [];
    this.pickables = []; this.anims = []; this.swings = []; this.later = []; this.movers = []; this.painters = []; this.roofs = [];
    this.filter = null; this._filterSig = null;
    this.town = null; this.townRepos = null; this.townSig = null; this.townJob = null; this.keyHint = new Set(); this.hoodHint = new Set();
    this.selected = null; this.hoodSel = null; this.hover = null; this.focusAt = null;
    this.linksOn = false; this.walking = false; this.interactive = true;
    this.running = false; this.userMoved = false; this.flight = null;
    this.pointer = new THREE.Vector2(-10, -10); this.hasPointer = false;
    this.plate = 160; this.frame = 0; this.gen = 0;
    this.jobs = []; this.active = 0; this.fontFaces = new Map(); this.fontBytes = 0;
    this.uniforms = { uTime: { value: 0 }, uAccent: { value: new THREE.Color(0x6d44e0) }, uTones: { value: P.TONES.map(() => new THREE.Color(1, 1, 1)) } };
    this.P = readPalette(this.h.palette());
    /* a project's own icon, for the flag on its roof: read by the page, with the viewer's access */
    TOWN_HOOKS.icon = (D) => Promise.resolve(this.h.loadImage(D.name, D.icon)).then((u) => { if (u) TOWN_ICONS[D.name] = u; return u; });
    this._initScene();
    this._paint();
    this._bind();
  }

  /* ================= scene ================= */
  _initScene() {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    r.setClearColor(0x000000, 0);          /* the sky is the page: paper and the violet corner light, or void */
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.NoToneMapping;
    r.domElement.className = 'hwc-gl';
    r.domElement.setAttribute('aria-hidden', 'true');      /* the Projects list is the accessible way in */
    this.host.appendChild(r.domElement);
    this.renderer = r;

    const l = new CSS2DRenderer();
    l.domElement.className = 'hwc-labels';
    l.domElement.setAttribute('aria-hidden', 'true');
    this.host.appendChild(l.domElement);
    this.labelRenderer = l;

    this.tip = document.createElement('div');
    this.tip.className = 'hwc-tip';
    this.tip.setAttribute('aria-hidden', 'true');
    document.body.appendChild(this.tip);
    this.hint = document.createElement('div');
    this.hint.className = 'hwc-hint';
    this.hint.textContent = 'To zoom, hold Ctrl and scroll, pinch, or use the + and − buttons.';
    this.host.appendChild(this.hint);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 1, 8000);     /* a narrow lens, so it reads as a model */
    this.camera.position.copy(VIEW_DIR).multiplyScalar(500);
    const c = new OrbitControls(this.camera, r.domElement);
    c.enableDamping = true; c.dampingFactor = 0.055;            /* drags coast and settle */
    c.rotateSpeed = 0.5; c.zoomSpeed = 0.8; c.panSpeed = 0.7;
    c.screenSpacePanning = false;
    c.minDistance = 8; c.maxDistance = 1600;
    c.minPolarAngle = 0.2; c.maxPolarAngle = Math.PI / 2 - 0.12;
    c.target.set(0, 4, 0);
    c.addEventListener('start', () => { this.userMoved = true; this.flight = null; if (this.tour && !this.tour.paused) this.pauseTour(true); });
    this.controls = c;

    /* one soft key light from the top-right (the brand's light corner), a paper hemisphere fill,
       and in dark a faint violet fill from the same corner */
    const key = new THREE.DirectionalLight(0xffffff, 1.25);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0008; key.shadow.normalBias = 0.35;
    key.shadow.intensity = 0.62;
    this.scene.add(key, key.target);
    this.key = key;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xdcd9e4, 2.3);
    this.scene.add(this.hemi);
    this.fill = new THREE.DirectionalLight(0x6d44e0, 0);
    this.scene.add(this.fill);

    /* the table: only its shadows are drawn, so it is exactly the page's own ground */
    this.shadowMat = new THREE.ShadowMaterial({ color: 0x262430, opacity: 0.14 });
    const table = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), this.shadowMat);
    table.rotation.x = -Math.PI / 2; table.receiveShadow = true;
    this.scene.add(table);

    this.rig = new THREE.Group();
    this.scene.add(this.rig);
    this.props = new THREE.Group();
    this.rig.add(this.props);

    /* the selection: one thin violet ring and one dashed ring round it (the films' orbit rings) */
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0x6d44e0, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1, 1.035, 96), this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.rig.add(this.ring);
    const dash = [];
    for (let i = 0; i <= 96; i++) { const a = (i / 96) * Math.PI * 2; dash.push(new THREE.Vector3(Math.cos(a) * 1.22, 0, Math.sin(a) * 1.22)); }
    this.dashMat = new THREE.LineDashedMaterial({ color: 0x6d44e0, dashSize: 0.05, gapSize: 0.045, transparent: true, opacity: 0 });
    this.dashRing = new THREE.Line(new THREE.BufferGeometry().setFromPoints(dash), this.dashMat);
    this.dashRing.computeLineDistances();
    this.rig.add(this.dashRing);
    this.ringA = 0; this.ringTarget = 0;

    this.towerMat = towerMaterial(this.uniforms);
    /* inside a project: file buildings with windows floor by floor, and the town's things */
    this.fileU = Object.assign({ uAccent: this.uniforms.uAccent }, fileUniforms());
    this.fileMat = fileMaterial(this.fileU); this.fileDepth = fileDepthMaterial(); this.thingMat = thingMaterial(this.uniforms);
    this.insideFacts = new Map();
    this.propMat = P.propMaterial(this.uniforms); this.propMat.userData.keep = true;
    this.propMat2 = P.propMaterial(this.uniforms, { side: THREE.DoubleSide }); this.propMat2.userData.keep = true;
    this.treeGeo = P.treeGeometry(); this.treeGeo.userData.keep = true;
    this.plinthGeo = P.plinthGeometry(); this.plinthGeo.userData.keep = true;
    this.eyesGeo = P.liveEyesGeometry(); this.eyesGeo.userData.keep = true;
    this.lockGeo = P.lockGeometry(); this.lockGeo.userData.keep = true;
    this.roofRingGeo = P.roofRingGeometry(); this.roofRingGeo.userData.keep = true;
    const cp = P.columnParts(); this.colRest = cp.rest; this.colShaft = cp.shaft; cp.rest.userData.keep = cp.shaft.userData.keep = true;
    /* single-colour materials that follow the palette */
    this.statueMat = this._toneMat('statue', { roughness: 0.82, side: THREE.DoubleSide }, true);
    this.accentMat = this._toneMat('accent', {}, true);
    this.softMat = this._toneMat('accentSoft', {}, true);
    this.faintMat = this._toneMat('accentFaint', {}, true);
    this.stoneMat = this._toneMat('body2', {}, true);
    this.edgeMat = new THREE.LineBasicMaterial({ color: 0xe2e0e8 });
    this.linkMat = new THREE.LineBasicMaterial({ color: 0x262430, transparent: true, opacity: 0.16, depthWrite: false });
    this.linkSelMat = new THREE.LineBasicMaterial({ color: 0x6d44e0, transparent: true, opacity: 0.85, depthWrite: false });
    this.routeMat = new THREE.LineDashedMaterial({ color: 0x6d44e0, dashSize: 1.4, gapSize: 1.0, transparent: true, opacity: 0.85 });
    this.raycaster = new THREE.Raycaster();

    /* the preview that rises over a demo building: its own picture, never the demo itself */
    const he = document.createElement('div');
    he.className = 'hwc-preview';
    he.innerHTML = '<div class="hwc-preview-in"><div class="hwc-preview-pic"></div><div class="hwc-preview-cap"></div></div>';
    this.prevObj = new CSS2DObject(he);
    this.prevObj.visible = false;
    this.scene.add(this.prevObj);
    this.prev = { el: he, pic: he.querySelector('.hwc-preview-pic'), cap: he.querySelector('.hwc-preview-cap'), t: null, a: 0, cache: new Map() };
    this._av = new THREE.Vector3();
    this._resize();
  }

  /* A material whose colour is one palette tone; `keep` survives rebuilds. */
  _toneMat(tone, opts, keep) {
    const m = new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.9, metalness: 0 }, opts || {}));
    m.userData.keep = !!keep;
    this._onPaint((Pl) => { m.color.copy(Pl.tones[tone]); }, keep);
    return m;
  }
  /* Register something to repaint when the palette changes. Kept painters live for the session;
     the others go with the level they were built for. */
  _onPaint(fn, keep) { this.painters.push({ fn, keep: !!keep, gen: this.gen }); if (this.P) fn(this.P); }

  /* ================= colour ================= */
  setPalette(raw) {
    const to = readPalette(raw);
    if (REDUCED.matches || !this.running) { this.fade = null; this.P = to; this._paint(); return; }
    this.fade = { from: this.P, to, t0: performance.now() };      /* the world cross-fades with the page, 0.25 s */
  }
  _paint() {
    const Pl = this.P;
    P.TONES.forEach((n, i) => this.uniforms.uTones.value[i].copy(Pl.tones[n]));
    this.uniforms.uAccent.value.copy(Pl.tones.accent);
    this.key.color.copy(Pl.key.color); this.key.intensity = Pl.key.i;
    this.fill.color.copy(Pl.fill.color); this.fill.intensity = Pl.fill.i;
    this.hemi.color.copy(Pl.hemi.sky); this.hemi.groundColor.copy(Pl.hemi.ground); this.hemi.intensity = Pl.hemi.i;
    this.shadowMat.color.copy(Pl.shadow.color); this.shadowMat.opacity = Pl.shadow.i;
    this.ringMat.color.copy(Pl.tones.accent); this.dashMat.color.copy(Pl.tones.accent);
    this.edgeMat.color.copy(Pl.tones.edge);
    this.linkMat.color.copy(Pl.link.color); this.linkMat.opacity = Pl.link.i;
    this.linkSelMat.color.copy(Pl.tones.accent);
    this.routeMat.color.copy(Pl.route.color); this.routeMat.opacity = Pl.route.i;
    this.painters.forEach((p) => p.fn(Pl));
    setFileColours(this.fileU, !!Pl.dark);
    this.batches.forEach((b) => { if (b.thing) thingTheme(b.mesh.geometry, !!Pl.dark); });
    if (this.town && this.town.world.parent && this._townDark !== !!Pl.dark) { this._townDark = !!Pl.dark; this.town.setTheme(this._townDark); }
    this._recolour();
  }
  /* A building's colour now: its paper tone, a small shade, and the faded tone when the search
     has sent it down. */
  _towerColour(t, out) {
    const Pl = this.P;
    if (t.inside) {
      /* a file: its project's own colour (as its building in the town), grey when copied in or
         minified; grimy when the project is retired, dusty when paused. A thing keeps its own colours. */
      if (t.thing) out.setRGB(1, 1, 1);
      else {
        out.copy(t.grey ? Pl.tones.statue : Pl.facades[t.facade % Pl.facades.length]);
        if (t.proj) { const th = TOWN_THEMES[Pl.dark ? 'dark' : 'light']; out.lerp(TMP_C.set(t.proj === 'retired' ? th.dirt : th.dust), t.proj === 'retired' ? 0.4 : 0.3); }
      }
      if (t.sinkE > 0.001) out.lerp(Pl.tones.dim, Math.min(1, t.sinkE) * 0.7);
      return out;
    }
    if (t.facade != null && t.tone !== 'dim' && Pl.facades && Pl.facades.length) {
      out.copy(Pl.facades[t.facade % Pl.facades.length]);
      if (t.mix) out.lerp(Pl.tones.body, t.mix);                  /* a file: a lighter shade of its project's colour */
      out.multiplyScalar(t.shade || 1);
    } else out.copy(Pl.tones[t.tone] || Pl.tones.body).multiplyScalar(t.shade || 1);
    if (t.sinkE > 0.001) out.lerp(Pl.tones.dim, Math.min(1, t.sinkE) * 0.7);
    return out;
  }
  _recolour() {
    const col = new THREE.Color();
    this.batches.forEach((b) => {
      if (b.toneBatch) return;
      for (let i = 0; i < b.n; i++) { const t = b.towers[i]; if (t) b.mesh.setColorAt(i, this._towerColour(t, col)); }
      if (b.mesh.instanceColor) b.mesh.instanceColor.needsUpdate = true;
    });
  }

  /* ================= data ================= */
  /* items: [{key, name, tagline, category, catLabel, kind, kindLabel, form, statusLabel, size, demo, works[], status,
              retired, archived, paused, private, live, runs[], cover, icon, recent, issues, guides, lastChange, stale}]
     hoods: [{id, label, icon, stage, stageLabel}] in stage order;  platforms: [{id, label}];  sites: [{id, name, count}] */
  setProjects(items, hoods, platforms, sites) {
    const sig = items.map((i) => [i.key, i.category, i.form, i.demo ? 1 : 0, Math.round((i.size || 0) / 4096), i.status, i.retired ? 1 : 0, i.private ? 1 : 0, i.live ? 1 : 0,
      (i.runs || []).join('+'), (i.works || []).join('+'), i.cover, i.icon, i.recent, i.issues, i.stale ? 1 : 0, i.guides ? 1 : 0].join(':')).sort().join('|') +
      '#' + (sites || []).map((s) => s.id).join(',') + '#' + (hoods || []).map((h) => h.id).join(',') + '#' + (platforms || []).map((p) => p.id).join(',');
    this.items = items; this.hoods = hoods; this.platforms = platforms || []; this.sites = sites || [];
    this.byKey = new Map(items.map((i) => [i.key, i]));
    items.forEach((i) => this.names.set(i.key, i.name));
    if (sig === this._sig) return false;
    this._sig = sig;
    if (this.level.kind === 'estate') this._build();
    return true;
  }
  /* A project's file list, kept for Look inside. The town reads its own facts (setTown). */
  addFiles(key, files) { if (files) this.files.set(key, files); }
  /* The town's facts: one entry per project, in the shape city-facts.js gives. `sig` changes when
     any project changes, and only then is the town built again. */
  setTown(repos, sig) {
    this.townRepos = repos; this.townSig = sig;
    if (this.town && this.town.sig === sig) return false;
    if (this.level.kind === 'estate') this._build();
    return true;
  }
  /* Start the town's models loading while the facts are read; progress goes to onTownProgress. */
  preloadTown() { if (!this._kitP) this._kitP = preloadKit((p) => { if (!this.town) this.h.onTownProgress(p); }).catch(() => null); return this._kitP; }
  /* What the town says about one project, in sections: what stands on its plot and why. */
  townNotes(key) { return this.town ? this.town.notes(key) : []; }
  /* The key: its sections and items with how many projects have each, a picture of each, and pointing
     at the projects that have one. */
  keyData() {
    if (this.level.kind !== 'estate') return this.insideKey_ || null;
    return this.town ? this.town.keyData() : null;
  }
  keyPicture(key) {
    if (this.level.kind !== 'estate') {
      const it = this._insideKeyItem(key);
      return it ? insidePicture(it, { dark: !!this.P.dark, fi: facadeOf(this.level.repo) }) : '';
    }
    return this.town ? this.town.keyPicture(key, this.bot3) : '';
  }
  _insideKeyItem(key) { for (const s of this.insideKey_ || []) for (const it of s.items) if (it.key === key) return it; return null; }
  keyHintAt(names) {
    this.keyHint = new Set(names || []);
    if (this.level.kind === 'estate') return;
    /* inside: the files that have it light up, as pointing at them does */
    this.towers.forEach((t) => { if (t.inside && t !== this.selected && !(this.hover && this.hover.tower === t)) t.litTarget = this.keyHint.has(t.item.path) ? 1 : 0; });
  }
  /* Go to the next project that has this, or do what the item does (the road: the whole town).
     Inside a project, the next file that has it. */
  keyGo(item, n) {
    if (this.level.kind !== 'estate') {
      if (!item.plots || !item.plots.length) return null;
      const path = item.plots[n % item.plots.length], t = this.towers.find((x) => x.inside && x.item.path === path);
      if (t) { this._selectFile(t.item, t); this._flyToFile(t); }
      return path;
    }
    if (!this.town) return null;
    if (item.plots && item.plots.length) { const name = item.plots[n % item.plots.length]; this.select(name); return name; }
    if (item.act === 'home') { this.clearSelection(); this.resetView(); }
    else if (item.act === 'district') { const ds = this.districts.filter((d) => d.town && !d.lane); if (ds.length) this.selectHood(ds[n % ds.length].hood.id); }
    else if (item.act === 'bot' && this.bot3) { this.clearSelection(); this.userMoved = true; this._flyTo(this.bot3.position.clone(), 70, 2200); }
    return null;
  }
  /* the reader's facts for a project arrive (a read finished): looking inside it, build it again with them */
  setInsideFacts(key, facts) {
    const was = this.insideFacts.get(key);
    if (!facts || !facts.facts || (was && was.facts === facts.facts)) return;
    this.insideFacts.set(key, facts);
    if (this.level.kind !== 'estate' && this.level.repo === key) this._build();
  }
  enterProject(key, files, name, facts) {
    this.insideFacts.set(key, facts || null);
    this.files.set(key, files || []);
    this.roots.set(key, toTree(files || []));
    this.sigs.set(key, signatureOf(key, files || []));
    if (name) this.names.set(key, name);
    this.go({ kind: 'repo', repo: key });
  }

  /* ================= levels ================= */
  go(level) {
    if (this.walking) this.exitWalk(true);
    this.level = level;
    this._build();
    this.resetView();
  }
  home() { this.go({ kind: 'estate' }); }
  up() {
    const lv = this.level;
    if (lv.kind === 'estate') return false;
    if (lv.kind === 'repo') { this.home(); return true; }
    const parts = lv.path.split('/'); parts.pop();
    this.go(parts.length ? { kind: 'dir', repo: lv.repo, path: parts.join('/') } : { kind: 'repo', repo: lv.repo });
    return true;
  }
  crumbs() {
    const lv = this.level, out = [{ label: 'The City', level: { kind: 'estate' } }];
    if (lv.kind === 'estate') return out;
    out.push({ label: this.names.get(lv.repo) || lv.repo, level: { kind: 'repo', repo: lv.repo } });
    if (lv.kind === 'dir') {
      const parts = lv.path.split('/');
      parts.forEach((p, i) => out.push({ label: p, level: { kind: 'dir', repo: lv.repo, path: parts.slice(0, i + 1).join('/') } }));
    }
    return out;
  }
  goCrumb(i) { const c = this.crumbs()[i]; if (c) this.go(c.level); }
  _summary() {
    if (this.level.kind === 'estate') {
      if (!this.town) return this.townRepos ? 'Building the town' : 'Reading the projects';
      /* count as the lists do (archived repos are not projects there); the retired come after */
      const n = this.districts.filter((d) => !d.lane).length, all = this.towers.filter((t) => t.type === 'project');
      const gone = all.filter((t) => t.retired).length, p = all.length - gone;
      return p + (p === 1 ? ' project' : ' projects') + ' in ' + n + (n === 1 ? ' district' : ' districts') +
        (gone ? ', and ' + gone + ' retired down the old lanes' : '');
    }
    const dirs = this.districts.filter((d) => d.target).length, f = this.towers.length + (this._propFiles || 0);
    return (dirs ? dirs + (dirs === 1 ? ' folder, ' : ' folders, ') : '') + f + (f === 1 ? ' file' : ' files');
  }

  _build() {
    this._clear();
    if (this.level.kind === 'estate') {
      if (this._buildTown()) {
        if (this.linksOn) this._buildLinks();
        if (this.filter) this._applyFilter(false);
        this._buildLine();
      }
    } else {
      this._buildInside();
      this._buildGround();
      this._buildTrees();
    }
    this._paint();
    if (!this.userMoved && !this.walking && !this.ride) this.resetView(true);
    this.h.onSelect(null);
    this.h.onLevel(this.crumbs(), this._summary(), this.level);
  }

  _setPlate(size) {
    this.plate = size;
    const s = size * 0.72, k = this.key;
    k.shadow.camera.left = -s; k.shadow.camera.right = s; k.shadow.camera.top = s; k.shadow.camera.bottom = -s;
    k.shadow.camera.near = 10; k.shadow.camera.far = size * 4;
    k.shadow.camera.updateProjectionMatrix();
    k.position.copy(RIGHT).multiplyScalar(0.5).addScaledVector(FAR, 0.55).multiplyScalar(size).setY(size * 1.15);
    k.target.position.set(0, 0, 0);
    this.fill.position.copy(k.position);
  }

  /* ---- the town: built once per set of facts (it takes a few seconds), kept while you look inside a
     project, and put back on the table when you come out ---- */
  _buildTown() {
    if (this.town && this.town.sig === this.townSig) { this._mountTown(); return true; }
    if (!this.townRepos) return false;                                   /* the page is still reading the facts */
    if (this.townJob && this.townJob.sig === this.townSig) return false; /* already on its way */
    const job = { sig: this.townSig };
    this.townJob = job;
    const progress = (p) => { if (this.townJob === job) this.h.onTownProgress(p); };
    buildTown({ repos: this.townRepos, dark: !!this.P.dark, onProgress: progress, stale: () => this.townJob !== job })
      .then((t) => {
        if (!t) return;
        if (this.townJob !== job) { t.dispose(); return; }
        this.townJob = null;
        const old = this.town;
        if (old) { if (old.world.parent) old.world.parent.remove(old.world); old.dispose(); }
        t.sig = job.sig; this.town = t; this._townDark = !!this.P.dark;
        if (this.level.kind === 'estate') this._build();
        this.h.onTownProgress({ step: 'ready', done: t.placed.length, total: t.placed.length });
      })
      .catch((e) => {
        if (this.townJob !== job) return;
        this.townJob = null;
        console.warn('City: the town could not be built', e);
        this.h.onTownProgress({ step: 'fail', error: String((e && e.message) || e) });
      });
    return false;
  }
  _mountTown() {
    const T = this.town, v = new THREE.Vector3();
    this.rig.add(T.world);
    if (this._townDark !== !!this.P.dark) { this._townDark = !!this.P.dark; T.setTheme(this._townDark); }
    this._setPlate(T.span / 0.72);
    this.key.shadow.mapSize.set(4096, 4096);                          /* a big table: a finer shadow map */
    if (this.key.shadow.map) { this.key.shadow.map.dispose(); this.key.shadow.map = null; }
    /* districts (one for each stage, along the ring road) and the old lanes, as labels you can pick */
    const dist = (D, lane) => {
      const d = { key: (lane ? 'lane:' : 'stage:') + D.k, hood: { id: (lane ? 'lane:' : 'stage:') + D.k, stageLabel: lane ? 'Retired' : D.label.split(':')[0] },
        label: D.label, plot: [D.at], cx: D.at[0], cz: D.at[1], radius: D.dist / 6.5, count: lane ? D.plots.length : D.here, towers: [], lots: [], t0: 0, town: D, lane };
      this.districts.push(d); this._hoodLabel(d);
      return d;
    };
    const byStage = new Map(), byLane = new Map();
    T.districts.forEach((D) => byStage.set(D.k, dist(D, false)));
    T.lanes.forEach((D) => byLane.set(D.k, dist(D, true)));
    /* each plot as a tower the rest of the City knows: labels, selection, search, tours, walking */
    T.placed.forEach((pl) => {
      const r = pl.q.r, g = T.plotsByName[r.name]; if (!g) return;
      const it = (this.byKey && this.byKey.get(r.name)) || { key: r.name, name: r.title || r.name, tagline: '', kindLabel: 'Project', retired: r.status === 'retired', live: !!r.live, demo: !!r.demo };
      g.updateMatrixWorld(true);
      g.localToWorld(v.set(g.userData.tagAt[0], 0, g.userData.tagAt[1]));
      const d = pl.road === 'lane' ? byLane.get(pl.k) : byStage.get(pl.k);
      const top = Math.min(g.userData.top || 6, 60);
      const t = { type: 'project', town: true, item: it, repo: r, g, district: d, x: v.x, z: v.z, px: pl.x, pz: pl.z, P: pl.P, rot: pl.rot,
        w: g.userData.foot || 6, dd: g.userData.foot || 6, h: top, curH: top, retired: r.status === 'retired',
        lit: 0, litTarget: 0, lift: 0, liftTarget: 0, sink: 0, sinkTarget: 0, sinkE: 0, extras: [] };
      T.setSink(r.name, 0);
      this.towers.push(t); if (d) d.towers.push(t);
      this._buildingLabel(t);
    });
    this.townByName = new Map(this.towers.map((t) => [t.item.key, t]));
  }
  /* A view of a plot that nothing taller stands in front of: turn round it, then rise, until the lot's
     middle, its front and the top of its building can all be seen. Returns where to look from. */
  _townView(t) {
    const g = t.g, half = t.P / 2, top = g.userData.top || 6;
    const target = new THREE.Vector3(t.px, Math.min(top, 30) * 0.45, t.pz);
    const dir = new THREE.Vector3(Math.sin(t.rot), 0, Math.cos(t.rot)).multiplyScalar(0.8).add(new THREE.Vector3(VIEW_DIR.x, 0, VIEW_DIR.z)).normalize();
    const dist = t.P * 2.6 + top * 1.4 + 18;
    const others = this.towers.filter((o) => o !== t && o.g && o.g.userData.building && !o.sinkTarget)
      .map((o) => o.box || (o.box = new THREE.Box3().setFromObject(o.g.userData.building).expandByScalar(0.6)));
    const look = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, half * 0.7), new THREE.Vector3(0, top * 0.9, -half * 0.2)].map((p) => g.localToWorld(p));
    const ray = new THREE.Ray(), hit = new THREE.Vector3();
    const clear = (cam) => look.every((p) => { const len = cam.distanceTo(p); ray.set(p, cam.clone().sub(p).normalize());
      return others.every((b) => !ray.intersectBox(b, hit) || hit.distanceTo(p) > len); });
    const at = (a, up) => target.clone().addScaledVector(dir.clone().applyAxisAngle(YAXIS, a), dist * 0.82).add(new THREE.Vector3(0, dist * up, 0));
    const tries = [];
    for (const up of [0.55, 0.8, 1.05, 1.3]) for (const deg of [0, 20, -20, 40, -40, 60, -60, 90, -90, 125, -125, 180]) tries.push({ deg, up, cost: Math.abs(deg) / 40 + (up - 0.55) / 0.25 });
    tries.sort((a, b) => a.cost - b.cost);
    let cam = null;
    for (const { deg, up } of tries) { const c = at(THREE.MathUtils.degToRad(deg), up); if (clear(c)) { cam = c; break; } }
    if (!cam) cam = at(0, 1.6);   /* nothing clear: look down on it */
    const off = cam.clone().sub(target);
    return { target, dist: off.length(), look: off.normalize() };
  }
  _flyToTown(t, ms = 2400) { const v = this._townView(t); this._flyTo(v.target, v.dist, ms, false, v.look); }
  /* Every frame in the town: its people, cars and moving parts, the chosen plot's ring, and the plots
     a search leaves out sinking (or rising back) one by one. */
  _stepTown(now, dt) {
    const T = this.town; if (!T || !T.world.parent) return;
    for (const t of this.towers) {
      if (!t.town || t.sink === t.sinkTarget || now < (t.sinkAt || 0)) continue;
      t.sink = REDUCED.matches ? t.sinkTarget : clamp(t.sink + Math.sign(t.sinkTarget - t.sink) * dt / 0.7, 0, 1);
      t.sinkE = t.sinkTarget ? settle(t.sink) : 1 - settle(1 - t.sink);
      T.setSink(t.item.key, t.sinkE);
    }
    const hint = new Set(this.keyHint);
    this.hoodHint.forEach((n) => hint.add(n));
    if (this.hover && this.hover.tower && this.hover.tower.town) hint.add(this.hover.tower.item.key);
    T.step(dt, { motion: !REDUCED.matches , camera: this.camera, selected: this.selected && this.selected.town ? this.selected.item.key : null, hint });
  }







  /* ---------------- props ---------------- */
  _pickable(obj, ref) { if (!ref.obj) ref.obj = obj; obj.traverse((o) => { if (o.isMesh) { o.userData.ref = ref; this.pickables.push(o); } }); }
  _pop(obj, t0) {
    obj.userData.full = obj.scale.clone();
    if (REDUCED.matches) return;
    obj.scale.multiplyScalar(0.001);
    this.anims.push({ o: obj, t0 });
  }
  _job(fn) {
    const gen = this.gen;
    this.jobs.push(() => fn().catch((e) => { if (gen === this.gen) console.warn('City: a prop could not load', e); }));
    this._pump();
  }
  /* Eight props at a time: each is a download of about a second and a few milliseconds of drawing. */
  _pump() {
    while (this.active < 8 && this.jobs.length) {
      const run = this.jobs.shift();
      this.active++;
      Promise.resolve().then(run).finally(() => { this.active--; this._pump(); });
    }
  }
  _ownerRef(owner, kindLabel, title, text, file) {
    return owner.main ? { type: 'project', main: owner.main, kindLabel, title, text, file } : { type: 'file', repo: owner.repo, kindLabel, title, text, file };
  }

  /* A font file: a fluted column, its own letters carved round the shaft. */
  _column(file, site, foot, t0, owner) {
    const fi = fontInfo(file.p);
    const h = 5 + clamp(Math.log2((file.s || 1) / 15000 + 1), 0, 4);
    const R = clamp(foot * 0.45, 0.7, 1.15);
    const css = (fam) => (fi.italic ? 'italic ' : '') + fi.weight + ' {size} ' + fam;
    const aspect = (h * 0.78) / (2 * Math.PI * R * 1.05);          /* shaft height over its circumference */
    const tex0 = P.carvedTexture(css('"Plus Jakarta Sans", sans-serif'), fi.title, aspect);
    const mat = new THREE.MeshStandardMaterial({ map: tex0.map, bumpMap: tex0.bump, bumpScale: 3.2, roughness: 0.8, metalness: 0 });
    this._onPaint((Pl) => { mat.color.copy(Pl.tones.stone); });
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(this.colRest, this.propMat), new THREE.Mesh(this.colShaft, mat));
    grp.children.forEach((m) => { m.castShadow = true; m.receiveShadow = true; });
    grp.scale.set(R * 2, h, R * 2);
    grp.position.set(site.x, BASE, site.z);
    grp.rotation.y = site.angle;
    this._pickable(grp, this._ownerRef(owner, 'Font column', fi.title, 'A font file in ' + (this.names.get(owner.repo) || 'this project') + ': ' + file.p, file));
    this._pop(grp, t0);
    this.props.add(grp);
    this._propFiles = (this._propFiles || 0) + 1;
    const gen = this.gen;
    this._loadFont(file, fi, owner.repo).then((family) => {
      if (!family || gen !== this.gen) return;
      const oldMap = mat.map, oldBump = mat.bumpMap, tex = P.carvedTexture(css('"' + family + '"'), fi.title, aspect);
      mat.map = tex.map; mat.bumpMap = tex.bump;
      mat.needsUpdate = true;
      if (oldMap) oldMap.dispose();
      if (oldBump) oldBump.dispose();
    });
  }
  /* One face per family name, the smallest file of each, and no more than about 4 MB in all. */
  _loadFont(file, fi, repo) {
    if (this.fontFaces.has(fi.stem)) return this.fontFaces.get(fi.stem);
    if ((file.s || 0) > 1400000 || this.fontBytes + (file.s || 0) > 4200000) return Promise.resolve(null);
    this.fontBytes += file.s || 0;
    /* fetched directly, not through the prop queue, so a rebuild never strands it */
    const p = this.h.fetchBlob(repo, file.h || null, file.p).then((buf) => {
      if (!buf) return null;
      const family = 'hwcf-' + (file.h || hash32(repo + file.p).toString(16)).slice(0, 10);
      return new FontFace(family, buf).load().then((f) => { document.fonts.add(f); return family; });
    }).catch(() => null);
    this.fontFaces.set(fi.stem, p);
    return p;
  }

  /* An SVG: made solid, on a plinth. `src` has a blob sha and a path in the repo. */
  _statue(src, site, t0, owner, size) {
    const grp = new THREE.Group();
    grp.position.set(site.x, BASE, site.z);
    const ped = new THREE.Mesh(this.plinthGeo, this.propMat);
    ped.scale.set(size * 0.55, size * 0.6, size * 0.55); ped.castShadow = true;
    grp.add(ped);
    const isIcon = owner.main && src.path === owner.main.item.icon;
    const ref = this._ownerRef(owner, isIcon ? 'The project’s icon' : 'Statue', src.path.split('/').pop(), 'An SVG picture in ' + (this.names.get(owner.repo) || 'this project') + ': ' + src.path, { p: src.path, s: 0, h: src.sha });
    this._pickable(grp, ref);
    this._pop(grp, t0);
    this.props.add(grp);
    this._propFiles = (this._propFiles || 0) + 1;
    const gen = this.gen;
    this._job(() => this.h.fetchBlob(owner.repo, src.sha || null, src.path).then((buf) => {
      if (!buf || gen !== this.gen) return;
      const text = typeof buf === 'string' ? buf : new TextDecoder().decode(buf);
      if (text.length > 200000) return;   /* a statue is a small icon; a huge SVG from a repo must not stall the City */
      const geo = P.svgGeometry(text);
      if (!geo) return;
      const st = new THREE.Mesh(geo, this.statueMat);
      st.scale.setScalar(size); st.position.y = size * 0.6; st.rotation.y = FACE; st.castShadow = true;
      grp.add(st);
      this._pickable(st, ref);
    }));
  }

  /* A picture from the repo, carved into a standing stone. */
  _stone(file, x, z, t0, owner, parent) {
    const holder = new THREE.Group();
    holder.position.set(x, BASE + (parent ? 0.06 : 0), z);
    holder.rotation.y = FACE;
    (parent || this.props).add(holder);
    if (!parent) this._propFiles = (this._propFiles || 0) + 1;
    const gen = this.gen;
    if ((file.s || 0) > 900000) return;
    this._job(() => this.h.fetchBlob(owner.repo, file.h || null, file.p).then((buf) => {
      if (!buf || gen !== this.gen) return null;
      const type = /\.png$/i.test(file.p) ? 'image/png' : /\.gif$/i.test(file.p) ? 'image/gif' : /\.webp$/i.test(file.p) ? 'image/webp' : 'image/jpeg';
      return P.engraveImage(new Blob([buf], { type }));
    }).then((tex) => {
      if (!tex || gen !== this.gen) return;
      const face = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
      this._onPaint((Pl) => { face.color.copy(Pl.tones.stone); });
      const st = P.carvedStone(tex, this.stoneMat, face);
      holder.add(st);
      this._pickable(st, this._ownerRef(owner, 'Carved stone', file.p.split('/').pop(), 'A picture in ' + (this.names.get(owner.repo) || 'this project') + ', carved in stone: ' + file.p, file));
      this._pop(st, performance.now());
    }));
  }


  /* ---- the HelloWorld line: the ring road, stage by stage, from idea to live, and round again ---- */
  _buildLine() {
    const T = this.town;
    if (!T) return;
    const stops = this.districts.filter((d) => d.town && !d.lane);
    if (!stops.length) return;
    /* the bot swims over the ring road, a little above the roofs beside it, rising gently between stops */
    const ring = T.ring, s0 = stops[0].town.stop, legs = stops.map((d) => ((d.town.stop - s0) % ring.len + ring.len) % ring.len).concat([ring.len]);
    const n = Math.max(60, Math.round(ring.len / 4)), pts = [];
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * ring.len, [x, z] = T.stopAt(s0 + u);
      let k = 0; while (k < legs.length - 2 && u > legs[k + 1]) k++;
      const f = (u - legs[k]) / Math.max(1e-6, legs[k + 1] - legs[k]);
      pts.push(new THREE.Vector3(x, TOWN_LINE_Y + Math.sin(Math.PI * clamp(f, 0, 1)) * 3, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const stopU = legs.map((u) => u / ring.len);
    const car = new THREE.Object3D();
    this.props.add(car);
    this._buildTrail();
    this.bot3 = this._makeBot();
    this.props.add(this.bot3);
    this.botMode = 'line'; this.botWant = ''; this.swim = null; this.botTo = null;
    const names = stops.map((d) => d.label), counts = stops.map((d) => d.count);
    this.cable = { curve, stopU, car, i: 0, dir: 1, loop: true, t0: performance.now(), phase: 'wait', u: 0, length: curve.getLength(),
      names: names.concat(names[0]), stages: names.map((x) => x.split(':')[0]).concat(names[0].split(':')[0]), counts: counts.concat(counts[0]), stops: stops.length };
    this._stepLine(performance.now());
  }
  /* ---- the bot, in 3D (Bryan, 2026-11-26: "can it be 3d?", reversing the brief's "never a 3D
     model of him"). Made from the mascot's own drawing (assets/mascot/characters/helloworld.js):
     the head outline extruded with soft bevels, the screen set back inside it, the two eye pills on
     the screen. He lives in the world, so he keeps his size against the buildings at every zoom,
     faces where he is going, leans into each push and bobs when he rests. ---- */
  _botGeometry() {
    if (this._botGeo) return this._botGeo;
    const C0 = 153, DEPTH = 28, BEV = 5;   /* front to back: a third of the first model (Bryan) */
    const flip = (pts, dy) => pts.map((q) => new THREE.Vector2(q.x - C0, C0 - (q.y + dy)));
    const data = new SVGLoader().parse('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 306 306"><path d="' + helloworld.head.paths[0].d + '"/></svg>');
    const raw = [];
    data.paths.forEach((pp) => SVGLoader.createShapes(pp).forEach((sh) => raw.push(sh)));
    /* one outline with the screen as its hole; if the loader gives two filled shapes, the smaller is the screen */
    let outer, holes;
    if (raw.length === 1 && raw[0].holes.length) { const ex = raw[0].extractPoints(10); outer = ex.shape; holes = ex.holes; }
    else {
      const ex = raw.map((sh) => sh.extractPoints(10).shape).sort((p1, p2) => Math.abs(THREE.ShapeUtils.area(p2)) - Math.abs(THREE.ShapeUtils.area(p1)));
      outer = ex[0]; holes = ex.slice(1, 2);
    }
    const ring = new THREE.Shape(flip(outer, 13.2));
    holes.forEach((h) => ring.holes.push(new THREE.Path(flip(h, 13.2))));
    const head = new THREE.ExtrudeGeometry(ring, { depth: DEPTH, bevelEnabled: true, bevelThickness: BEV, bevelSize: 5, bevelSegments: 4, curveSegments: 8 });
    const face = holes.length ? new THREE.ExtrudeGeometry(new THREE.Shape(flip(holes[0], 13.2)), { depth: DEPTH * 0.76, bevelEnabled: false }) : null;
    if (face) face.translate(0, 0, DEPTH * 0.12);
    /* one eye, centred on itself so it blinks and glances about its own middle; placed in _makeBot */
    const eye = new THREE.CapsuleGeometry(11, 36, 6, 14).scale(1, 1, 0.3).translate(0, 0, DEPTH * 0.88 + 2);
    [head, face, eye].forEach((g) => { if (!g) return; g.translate(0, 0, -DEPTH / 2); g.scale(1 / 306, 1 / 306, 1 / 306); g.computeVertexNormals(); g.userData.keep = true; });
    const at = (x) => ({ x: (x - C0) / 306, y: (C0 - 154.5) / 306 });
    this._botGeo = { head, face, eye, eyeAt: [at(306 * 0.382), at(306 * 0.618)] };
    return this._botGeo;
  }
  _makeBot() {
    const G = this._botGeometry();
    if (!this.botMats) {
      this.botMats = { head: this._toneMat('ink', { roughness: 0.42 }, true), face: this._toneMat('card', { roughness: 0.7 }, true), eyes: this._toneMat('accent', { roughness: 0.35 }, true) };
    }
    const grp = new THREE.Group(), body = new THREE.Group();
    const head = new THREE.Mesh(G.head, this.botMats.head); head.castShadow = true;
    body.add(head);
    if (G.face) body.add(new THREE.Mesh(G.face, this.botMats.face));
    const eyes = G.eyeAt.map((q) => { const m = new THREE.Mesh(G.eye, this.botMats.eyes); m.position.set(q.x, q.y, 0); body.add(m); return m; });
    body.scale.setScalar(BOT_W);
    grp.add(body);
    grp.userData = { body, eyes, eyeAt: G.eyeAt, yaw: 0, pitch: 0, last: null,
      acts: [], arousal: 0, nextBlink: 0, nextIdle: 0, nextDart: 0, restSince: 0, lastIdle: '', wasMoving: false };
    return grp;
  }
  /* ---- his life (Bryan, 2026-11-26: "the lifelike blinking, some kind of random animations when
     it rests"). The mascot engine's own behaviours (assets/mascot/life.js, expressions.js), done
     in 3D: an irregular human blink (more often when he is excited, sometimes a double blink),
     breathing and small eye glances at rest, and every 4 to 8 s at rest one of his routines: look
     around, a curious tilt, the bored squint, a happy squint with a hop, a nod, a wink, a sleepy
     stretch or a spin. Arriving at something you selected, he is pleased to find it. Everything
     happens in place: no squash or stretch while he travels. Each act is a few keyframes in
     seconds that add to his pose for as long as it runs. ---- */
  _botAct(name, now, frames, arouse) {
    const u = this.bot3.userData;
    const len = Math.max(...Object.values(frames).map((f) => f[f.length - 1][0]));
    u.acts = u.acts.filter((a) => a.name !== name);
    u.acts.push({ name, t0: now, ms: len * 1000, frames });
    if (arouse) u.arousal = clamp(u.arousal + arouse, 0, 2.6);
  }
  _botLife(now, moving) {
    const u = this.bot3.userData, R = Math.random;
    if (REDUCED.matches) { u.acts = []; return; }
    /* the blink: exponential gaps around 5.4 s, shorter when excited, never under 0.65 s */
    if (now >= u.nextBlink) {
      if (u.nextBlink) {
        const dbl = R() < 0.1 + 0.2 * Math.min(1, u.arousal);
        this._botAct('blink', now, { eyeSY: dbl
          ? [[0, 1], [0.08, 0.12, 'in'], [0.2, 1, 'out'], [0.27, 1], [0.35, 0.12, 'in'], [0.47, 1, 'out']]
          : [[0, 1], [0.09, 0.12, 'io'], [0.18, 1, 'io']] });
        u.arousal *= 0.8;
      }
      const mean = 5400 / (1 + u.arousal * 0.9), j = -Math.log(1 - R());
      u.nextBlink = now + Math.max(650, mean * (0.5 + 0.85 * j));
    }
    if (moving) { u.restSince = 0; u.wasMoving = true; return; }
    if (!u.restSince) {
      u.restSince = now; u.nextIdle = now + 1800 + R() * 2200; u.nextDart = now + 900 + R() * 1200;
      if (u.wasMoving && this.botMode === 'focus') this._botAct('found', now, BOT_ACTS.happy, 1.1);   /* he found what you chose */
      u.wasMoving = false;
    }
    const busy = u.acts.some((a) => a.name !== 'blink' && a.name !== 'dart');
    if (!busy && now >= u.nextDart) {                                        /* a glance */
      const dx = (R() < 0.5 ? -1 : 1) * (0.025 + R() * 0.02), dy = (R() - 0.5) * 0.02, hold = 0.5 + R() * 0.9;
      this._botAct('dart', now, { eyeX: [[0, 0], [0.22, dx, 'out'], [0.22 + hold, dx], [0.6 + hold, 0, 'io']], eyeY: [[0, 0], [0.22, dy, 'out'], [0.22 + hold, dy], [0.6 + hold, 0, 'io']] });
      u.nextDart = now + 2200 + R() * 3200;
    }
    if (!busy && now >= u.nextIdle) {                                        /* one of his routines */
      const pool = this.botMode === 'focus'
        ? [['tilt', 3], ['nod', 2], ['happy', 2], ['wink', 1.2], ['look', 1]]
        : [['look', 3], ['tilt', 2], ['bored', 2], ['happy', 1.4], ['nod', 1], ['stretch', 1.2], ['wink', 1], ['spin', 0.8]];
      const choices = pool.filter((c) => c[0] !== u.lastIdle), sum = choices.reduce((a, c) => a + c[1], 0);
      let r = R() * sum, pick = choices[0][0];
      for (const c of choices) { if ((r -= c[1]) <= 0) { pick = c[0]; break; } }
      u.lastIdle = pick;
      this._botAct(pick, now, BOT_ACTS[pick], { spin: 1.2, happy: 0.7, wink: 0.7, nod: 0.4, tilt: 0.4 }[pick] || 0);
      u.nextIdle = now + 3800 + R() * 4200;
    }
  }
  /* His pose this frame: the sum of the acts that are running. */
  _botPose(now) {
    const u = this.bot3.userData, pose = { eyeSY: 1, eyeSYL: 1, eyeSYR: 1, eyeX: 0, eyeY: 0, yaw: 0, roll: 0, pitch: 0, hop: 0, sx: 1, sy: 1 };
    u.acts = u.acts.filter((a) => now - a.t0 < a.ms);
    for (const a of u.acts) {
      const t = (now - a.t0) / 1000;
      for (const key in a.frames) {
        const v = keyAt(a.frames[key], t);
        if (key === 'eyeSY' || key === 'eyeSYL' || key === 'eyeSYR' || key === 'sx' || key === 'sy') pose[key] *= v; else pose[key] += v;
      }
    }
    return pose;
  }
  /* A journey of length L (world units) starting now: how far along it he is at each moment. */
  _plan(L, now, posAt, kind) {
    const n = clamp(Math.round(L / 15), kind === 'leg' ? 2 : 1, kind === 'leg' ? 7 : 4), tb = strideTable(n);
    return { t0: now, ms: tb.D * 1000, sAt: tb.sAt, posAt, kind };
  }
  _swimTo(target, now, kind) {
    const from = this.bot3.position.clone(), to = target.clone();
    const curve = new THREE.CatmullRomCurve3([from, ...this._arcPoints(from, to, 6), to], false, 'centripetal');
    this.swim = this._plan(curve.getLength(), now, (sv) => curve.getPointAt(clamp(sv, 0, 1)), kind);
    this.botTo = to;
  }
  _lineHome() { const c = this.cable; return c.curve.getPointAt(clamp(c.stopU[c.i], 0, 1)); }
  /* The highest roof near a point on the ground, with room for crowns, caps and antennas. */
  _roofAt(x, z, reach = 6) {
    let top = BASE;
    for (const t of this.towers) {
      const r = (t.w || 4) * 0.62 + reach, dx = t.x - x, dz = t.z - z;
      if (dx * dx + dz * dz < r * r) top = Math.max(top, BASE + (t.h || 0) + (t.pointed ? 6 : 3.5));
    }
    return top;
  }
  /* Points between a and b that clear every roof on the way by a margin, lifted into an arc that is
     highest midway; smoothed so the climb and the descent stay gentle. Ends not included. */
  _arcPoints(a, b, n = 8) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), lift = Math.max(4, d * 0.12), ys = [];
    for (let j = 0; j <= n; j++) {
      const k = j / n, x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
      const floor = j === 0 ? a.y : j === n ? b.y : Math.max(a.y + (b.y - a.y) * k, this._roofAt(x, z) + 4);
      ys.push(floor);
    }
    for (let pass = 0; pass < 3; pass++) {                    /* nothing lower than its neighbours' average: no dips between roofs */
      for (let j = 1; j < n; j++) ys[j] = Math.max(ys[j], (ys[j - 1] + ys[j + 1]) / 2);
    }
    const out = [];
    for (let j = 1; j < n; j++) {
      const k = j / n;
      out.push(new THREE.Vector3(a.x + (b.x - a.x) * k, ys[j] + Math.sin(Math.PI * k) * lift, a.z + (b.z - a.z) * k));
    }
    return out;
  }
  /* What he should go and look at: the selected building, district or thing, or nothing. He waits
     beside it (to the camera's right, so the preview rising over a demo building never hides him)
     and looks at it. The key is what was chosen, so a camera move does not send him off again. */
  _botFocus() {
    if (this.walking || !this.interactive) return null;
    let key = '', look = null, room = 4;
    if (this.focusAt) { key = 'at:' + this.focusAt.toArray().map((v) => v.toFixed(1)).join(','); look = this.focusAt.clone(); }
    else if (this.selected) { const t = this.selected; key = 'sel:' + (t.item && t.item.key) + ':' + (t.file ? t.file.p : ''); look = new THREE.Vector3(t.x, BASE + t.h, t.z); room = Math.max(4, (t.w || 4) * 0.6 + 3); }
    else if (this.hoodSel) { const d = this.districts.find((x) => x.hood && x.hood.id === this.hoodSel); if (d && d.label_) { key = 'hood:' + this.hoodSel; look = d.label_.position.clone(); } }
    if (!look) return null;
    if (key === this.botWant && this.botTo) return { key, point: this.botTo, look: this.botLook || look };
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).setY(0).normalize();
    return { key, point: look.clone().addScaledVector(right, room).add(new THREE.Vector3(0, 3, 0)), look };
  }
  _stepBot(now, dt) {
    const B = this.bot3, c = this.cable;
    if (!B || !c) return;
    /* where he is heading: something selected, back to the line, or along it */
    const want = this._botFocus();
    const key = want ? want.key : '';
    if (key !== this.botWant) {
      this.botWant = key;
      this.botLook = want ? want.look : null;
      if (want) { this.botMode = 'focus'; if (REDUCED.matches) { this.swim = null; this.botTo = want.point; } else this._swimTo(want.point, now, 'focus'); }
      else if (this.botMode !== 'line') { this.botMode = 'return'; if (REDUCED.matches) { this.swim = null; this.botMode = 'line'; } else this._swimTo(this._lineHome(), now, 'return'); }
    }
    const sw = this.swim, P = new THREE.Vector3(), V = new THREE.Vector3();
    let moving = false;
    if (sw && now < sw.t0 + sw.ms && (this.botMode !== 'line' || sw.kind === 'leg')) {
      const k = (now - sw.t0) / sw.ms;
      P.copy(sw.posAt(sw.sAt(k)));
      V.copy(sw.posAt(sw.sAt(k + 60 / sw.ms))).sub(P);                          /* where the next 60 ms take him */
      moving = V.lengthSq() > 1e-6;
    } else if (this.botMode === 'focus' && this.botTo) P.copy(this.botTo);
    else {
      if (this.botMode === 'return') { this.botMode = 'line'; c.phase = 'wait'; c.t0 = now; }
      P.copy(c.car.position);
    }
    /* face the way he swims; at rest, turn slowly toward the camera, as if to look at whoever is there */
    const u = B.userData, cam = this.camera.position;
    const L = this.botMode === 'focus' && this.botLook ? this.botLook : cam;          /* at rest: what he came to see, else the viewer */
    const yawWant = moving ? Math.atan2(V.x, V.z) : Math.atan2(L.x - P.x, L.z - P.z);
    let dy = yawWant - u.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const ease = REDUCED.matches ? 1 : 1 - Math.exp(-dt / (moving ? 0.35 : 1.4));
    u.yaw += dy * ease;
    const speed = moving ? V.length() / 0.06 : 0;                                  /* world units a second */
    const pitchWant = moving ? clamp(speed * 0.022, 0, 0.32) : (this.botMode === 'focus' ? 0.22 : 0);   /* leans into the push; looks down at what he came to see */
    u.pitch += (pitchWant - u.pitch) * ease;
    const bob = REDUCED.matches ? 0 : Math.sin(now * 0.0017) * (moving ? 0.08 : 0.22) * BOT_W / 4;
    this._botLife(now, moving);
    const pose = this._botPose(now);
    const breath = REDUCED.matches ? 1 : 1 + Math.sin(now * (Math.PI * 2 / 3000)) * (moving ? 0.004 : 0.014);   /* in place only */
    B.position.set(P.x, P.y + bob + pose.hop * BOT_W, P.z);
    B.rotation.set(u.pitch + pose.pitch, u.yaw + pose.yaw, -dy * 0.25 * (moving ? 1 : 0) + pose.roll, 'YXZ');
    u.body.scale.set(BOT_W * breath * pose.sx, BOT_W * breath * pose.sy, BOT_W * breath);
    u.eyes.forEach((m, i) => {
      m.position.set(u.eyeAt[i].x + pose.eyeX, u.eyeAt[i].y + pose.eyeY, 0);
      m.scale.y = pose.eyeSY * (i === 0 ? pose.eyeSYL : pose.eyeSYR);
    });
    this._stepTrail(now);
  }

  /* ---- the bot's light trail: a soft ribbon along the last 2.8 s of his path, facing the camera,
     narrowing and fading to nothing behind him. A faint wide band under a brighter core. It is
     worked out from the journey itself (where he was at each moment), not from past frames, so it
     is just as smooth on a slow machine. It starts just behind him, never across his face. ---- */
  _buildTrail() {
    const MAX = 96;
    const mk = () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX * 2 * 4), 4).setUsage(THREE.DynamicDrawUsage));
      const idx = [];
      for (let i = 0; i < MAX - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      g.setIndex(idx); g.setDrawRange(0, 0);
      const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false;
      this.props.add(mesh);
      return mesh;
    };
    this.trail = { MAX, halo: mk(), core: mk(), ms: 2800 };
  }
  _stepTrail(now) {
    const tr = this.trail, sw = this.swim;
    if (!tr) return;
    const hide = () => { tr.core.visible = false; tr.halo.visible = false; };
    if (!sw || REDUCED.matches || this.walking) return hide();
    const from = Math.max(sw.t0, now - tr.ms), to = Math.min(sw.t0 + sw.ms, now);
    if (to - from < 30) return hide();
    const n = tr.MAX, pts = [], at = this.bot3 ? this.bot3.position : null, R = BOT_W * 0.62;
    for (let j = 0; j < n; j++) {
      const tau = from + (to - from) * (j / (n - 1));
      const p = sw.posAt(sw.sAt((tau - sw.t0) / sw.ms));
      const edge = at ? clamp((p.distanceTo(at) - R) / (R * 1.2), 0, 1) : 1;         /* 0 inside him, 1 clear of him */
      pts.push({ p, life: 1 - (now - tau) / tr.ms, edge: edge * edge * (3 - 2 * edge) });
    }
    const Pl = this.P, head = Pl.tones.accent, tail = Pl.tones.accentSoft;
    const cam = this.camera.position, side = new THREE.Vector3(), tg = new THREE.Vector3(), view = new THREE.Vector3(), col = new THREE.Color();
    /* widths in screen pixels (half of each band), turned into world units at each point's distance */
    const perPx = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) / Math.max(1, this._h || 600);
    [[tr.core, 4, 1], [tr.halo, 13, 0.24]].forEach(([mesh, width, alpha]) => {
      const pos = mesh.geometry.attributes.position, cl = mesh.geometry.attributes.color;
      for (let i = 0; i < n; i++) {
        const p = pts[i].p, a = pts[Math.max(0, i - 1)].p, b = pts[Math.min(n - 1, i + 1)].p;
        tg.subVectors(b, a); if (tg.lengthSq() < 1e-8) tg.set(1, 0, 0);
        view.subVectors(cam, p);
        side.crossVectors(tg, view).normalize();
        const life = Math.max(0, pts[i].life);
        const w = width * perPx * view.length() * Math.pow(life, 0.8) * (0.35 + 0.65 * pts[i].edge);
        pos.setXYZ(i * 2, p.x + side.x * w, p.y + side.y * w, p.z + side.z * w);
        pos.setXYZ(i * 2 + 1, p.x - side.x * w, p.y - side.y * w, p.z - side.z * w);
        col.copy(tail).lerp(head, Math.pow(life, 1.4));
        const A = alpha * Math.pow(life, 1.5) * pts[i].edge;
        cl.setXYZW(i * 2, col.r, col.g, col.b, A); cl.setXYZW(i * 2 + 1, col.r, col.g, col.b, A);
      }
      mesh.geometry.setDrawRange(0, (n - 1) * 6);
      pos.needsUpdate = true; cl.needsUpdate = true;
      mesh.visible = true;
    });
  }

  /* ---- the line: he swims it district to district, idea to live, resting at each stop. While he
     has gone to look at something selected, the line waits for him. ---- */
  _stepLine(now) {
    const c = this.cable;
    if (!c) return;
    const wait = 2600;
    if (this.botMode && this.botMode !== 'line') { c.phase = 'wait'; c.t0 = now; return; }
    let u = c.stopU[c.i];
    if (!REDUCED.matches) {
      if (c.phase === 'wait' && now - c.t0 > wait) {
        if (c.loop && c.i >= c.stopU.length - 1) c.i = 0;                 /* round the loop: the last stop is the first */
        if (c.i + c.dir < 0 || c.i + c.dir >= c.stopU.length) c.dir = -c.dir;
        const a = c.stopU[c.i], b = c.stopU[c.i + c.dir];
        c.phase = 'move'; c.t0 = now; c.leg = { a, b };
        this.swim = this._plan(Math.abs(b - a) * c.length, now, (sv) => c.curve.getPointAt(clamp(a + (b - a) * sv, 0, 1)), 'leg');
      }
      if (c.phase === 'move' && c.leg && this.swim) {
        const k = (now - this.swim.t0) / this.swim.ms;
        u = c.leg.a + (c.leg.b - c.leg.a) * this.swim.sAt(Math.min(1, k));
        if (k >= 1) { c.i += c.dir; c.phase = 'wait'; c.t0 = now; u = c.leg.b; }
      }
    }
    const uu = clamp(u, 0, 1), p = c.curve.getPointAt(uu), tg = c.curve.getTangentAt(uu);
    c.u = uu;
    c.car.position.set(p.x, p.y, p.z);
    c.car.rotation.y = Math.atan2(tg.x, tg.z) - Math.PI / 2;
    if (this.ride) {
      /* ride along: sit just behind the car, looking down the line */
      const dir = tg.clone().multiplyScalar(c.dir), car = c.car.position;
      const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
      const eye = car.clone().addScaledVector(dir, -22).addScaledVector(side, 6); eye.y += 9;
      const look = car.clone().addScaledVector(dir, 30); look.y -= 11;
      const k = REDUCED.matches ? 1 : 0.06;
      this.camera.position.lerp(eye, k);
      this.controls.target.lerp(look, k);
      this.camera.lookAt(this.controls.target);
      const at = c.phase === 'wait' ? c.i : -1;
      if (at !== this.ride.at) {
        this.ride.at = at;
        const next = c.i + c.dir >= 0 && c.i + c.dir < c.names.length ? c.i + c.dir : c.i;
        const nStops = c.stops || c.stopU.length, here = at >= 0 ? at % nStops : -1;
        this.h.onTour({ kind: 'line', ride: true, i: Math.max(0, c.i % nStops), n: nStops, moving: at < 0,
          title: at < 0 ? 'On the way to ' + c.names[next] : c.names[at],
          kindLabel: at < 0 ? (c.stages[next] || '') : (c.stages[at] || ''),
          text: at < 0 ? 'The next stop on the road from idea to live.' : 'Stop ' + (here + 1) + ' of ' + nStops + (c.stages[at] ? ', ' + c.stages[at] : '') + ': ' + c.counts[at] + (c.counts[at] === 1 ? ' project' : ' projects') + ' here.' });
      }
    }
  }



  /* ---- inside a project: folders are blocks, files are buildings ---- */
  _plateFor(n) { return clamp(Math.sqrt(Math.max(1, n)) * 5.4, 72, 240); }

  _layoutSubtree(node, poly, out, depth = 0, lots = null) {
    const items = [];
    node.dirs.forEach((dd) => items.push({ kind: 'dir', node: dd, value: dd.value }));
    node.files.forEach((f) => items.push({ kind: 'file', file: f, value: f.value }));
    if (!items.length) return;
    items.sort((a, b) => b.value - a.value);
    const PL = this.plate, side = Math.sqrt(polyArea(poly));      /* a small folder's gaps are small too, so its files keep their room */
    layoutPoly(poly, items, (it, plot) => {
      if (it.kind === 'dir') { if (lots) lots.push({ poly: plot, depth, name: it.node.name }); this._layoutSubtree(it.node, plot, out, depth + 1, lots); }   /* a lot for each folder inside */
      else out.push({ file: it.file, site: plotToSite(plot) });
    }, { pad: Math.min(depth === 0 ? PL * 0.010 : PL * 0.005, side * 0.02), leafPad: Math.min(PL * 0.004, side * 0.012), jitter: 0.55 });
  }
  /* What the reader found for this project, for its files' notes */
  _insideCtx(repo) {
    const x = this.insideFacts.get(repo) || null, r = x && x.facts, d = r && r.deep, it = this.byKey && this.byKey.get(repo);
    const level = r && r.read ? r.read.level : 'list';
    return { lines: d && d.lines, dates: d && d.dates, datesBefore: d && d.datesBefore, now: Date.now() / 1000,
      read: !!d && level !== 'list', partial: level === 'partial', unread: x && x.unread, vendored: x && x.vendored,
      /* kept: facts this browser kept from an earlier visit, not checked against GitHub this time; stale when GitHub says it was pushed to since */
      readOn: r && r.read && r.read.readAt, kept: !!(x && x.kept),
      stale: !!(x && x.kept && x.pushedAt && r && r.read && r.read.readAt && Date.parse(x.pushedAt) > Date.parse(r.read.readAt)),
      retired: !!(it && it.retired) || (r && r.status === 'retired'), paused: !!(it && it.paused) || (r && r.status === 'paused') };
  }

  _buildInside() {
    const lv = this.level, root = this.roots.get(lv.repo);
    this.trees_ = [];
    this._propFiles = 0;
    this.insideKey_ = null;
    if (!root) return;
    const node = lv.kind === 'repo' ? root : descend(root, lv.path);
    if (!node) return;
    const items = [];
    node.dirs.forEach((dd, name) => items.push({ kind: 'dir', name, node: dd, value: dd.value }));
    if (node.files.length) items.push({ kind: 'files', name: lv.kind === 'repo' ? 'Top level' : 'In this folder', files: node.files, value: node.files.reduce((s, f) => s + f.value, 0) });
    if (!items.length) return;
    items.sort((a, b) => b.value - a.value);
    const PL = this._plateFor(node.count);
    this._setPlate(PL);
    const town = blobPolygon(PL * 0.47, 22, 0.14, 0x6D44E0);
    seedPlan(0x2B6D44E0);
    const ctx = this._insideCtx(lv.repo);
    const now = performance.now();
    let order = 0;
    layoutPoly(town, items, (it, plot) => {
      const cells = [], lots = [];
      if (it.kind === 'dir') this._layoutSubtree(it.node, plot, cells, 0, lots);
      else layoutPoly(plot, it.files.map((f) => ({ file: f, value: f.value })),
        (x, fp) => cells.push({ file: x.file, site: plotToSite(fp) }), { pad: PL * 0.010, leafPad: PL * 0.006, jitter: 0.55 });
      if (!cells.length) return;
      const c = polyCentroid(plot);
      const path = (lv.kind === 'repo' ? '' : lv.path + '/') + it.name;
      const d = {
        key: path, label: it.kind === 'dir' ? it.name + '/' : it.name,
        sub: ((n) => n + (n === 1 ? ' file' : ' files'))(it.kind === 'dir' ? it.node.count : it.files.length),
        loose: it.kind !== 'dir', plot, cx: c[0], cz: c[1],
        radius: Math.max(inradiusAt(plot, c), Math.sqrt(polyArea(plot)) * 0.42),
        target: it.kind === 'dir' ? { kind: 'dir', repo: lv.repo, path } : null,
        towers: [], lots, count: cells.length,
        t0: REDUCED.matches ? now - 9999 : now + order++ * 90
      };
      this.districts.push(d);
      this._addFiles(d, cells, ctx);
      this._dirLabel(d);
    }, { pad: PL * 0.020, leafPad: PL * 0.014, jitter: 0.42 });
    this._rankLabels();
    const files = this.towers.filter((t) => t.inside).map((t) => ({ key: t.item.path, F: t.F }));
    this.insideKey_ = insideKey(files);
  }

  _addFiles(d, cells, ctx) {
    const repo = this.level.repo, fi = facadeOf(repo), proj = ctx.retired ? 'retired' : ctx.paused ? 'paused' : '';
    const n = Math.max(1, cells.length);
    cells.forEach((c, k) => {
      const f = c.file, F = fileFacts(f, ctx);
      /* its plot: as big as the file (the layout gives bigger files bigger plots) */
      const foot = Math.min(13, Math.max(0.5, Math.min(Math.sqrt(c.site.area) * 0.62, c.site.r * 1.9)));
      const base = { type: 'file', inside: true, item: f, F, district: d, x: c.site.x, z: c.site.z, rot: c.site.angle, facade: fi, proj,
        order: k / n, seed: unit(f.path, 's'), jitter: unit(f.path, 'j') * 200 };
      if (F.thing) {
        const T = thingGeometry(F.thing, F.n, fi, proj);
        if (!T.geo) return;
        const w = foot * 0.86;
        this._place('th:' + F.thing + ':' + F.n + ':' + proj, Object.assign(base, { thing: F.thing, w, dd: w, h: Math.min(w * T.aspect, 14) }), () => this._thingGeo(T), { mat: this.thingMat, thing: true });
        return;
      }
      const w = F.todos ? foot * 0.82 : foot, h = F.floors * FLOOR_H;
      const t = this._place('in:' + F.shape, Object.assign(base, { grey: F.vendored || F.mini, w, dd: w, h,
        attrs: { aW: w, aFloors: F.floors, aForm: F.form, aState: F.state + (F.todos ? 4 : 0) } }), () => shapeGeometry(F.shape).clone(),   /* +4: it has a door (its cones stand at it) */
        { mat: this.fileMat, depth: this.fileDepth, extra: ['aW', 'aFloors', 'aForm', 'aState'] });
      if (F.todos) this._cones(t, Math.min(MAX_CONES, F.todos), fi, proj);
    });
  }
  _thingGeo(T) {
    const g = T.geo.clone();
    g.userData = { light: T.geo.userData.light, dark: T.geo.userData.dark, isDark: false };
    thingTheme(g, !!this.P.dark);
    return g;
  }
  /* a traffic cone for each TODO note, in a row at its door (the front, local +z), up to five */
  _cones(t, k, fi, proj) {
    const T = thingGeometry('cones', 1, fi, proj); if (!T.geo) return;
    const s = clamp(t.w * 0.2, 0.32, 0.7), gap = s * 1.15, cs = Math.cos(t.rot), sn = Math.sin(t.rot);
    for (let i = 0; i < k; i++) {
      const lx = (i - (k - 1) / 2) * gap, lz = t.w / 2 + s * 0.75;
      this._place('cone:' + proj, { type: 'cone', of: t, inside: true, thing: 'cones', district: t.district, x: t.x + lx * cs + lz * sn, z: t.z - lx * sn + lz * cs, rot: t.rot,
        w: s, dd: s, h: s * T.aspect, order: t.order, jitter: t.jitter }, () => this._thingGeo(T), { mat: this.thingMat, thing: true, quiet: true });
    }
  }

  /* Put one building into the instanced batch for its form. */
  _place(arch, t, geoFn, opts) {
    const b = this._batch(arch, 1, geoFn, opts);
    const i = b.n++;
    b.hs[i] = t.h; b.seeds[i] = t.seed || 0;
    if (t.attrs) for (const k in t.attrs) { if (b.extra[k]) { b.extra[k][i] = t.attrs[k]; b.mesh.geometry.getAttribute(k).needsUpdate = true; } }
    Object.assign(t, { batch: b, i, lit: 0, litTarget: 0, lift: 0, liftTarget: 0, sink: 0, sinkTarget: 0, sinkE: 0, curH: 0.03 });
    if (!b.toneBatch) b.mesh.setColorAt(i, this._towerColour(t, new THREE.Color()));
    b.towers[i] = t;
    if (!(opts && opts.quiet)) { t.district.towers.push(t); this.towers.push(t); }
    b.dirty = true;
    return t;
  }

  _batch(arch, want, geoFn, opts) {
    let b = this.batches.get(arch);
    const need = (b ? b.n : 0) + want;
    if (!b || b.cap < need) {
      const cap = Math.max(need * 2, 32);
      const geo = geoFn ? geoFn() : variantGeometry(arch).clone();
      const toneBatch = !!geoFn && !opts;                /* ruins are painted props, with no windows and no instance colour */
      const mesh = new THREE.InstancedMesh(geo, opts ? opts.mat : toneBatch ? this.propMat : this.towerMat, cap);
      if (opts && opts.depth) mesh.customDepthMaterial = opts.depth;
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      const lit = new Float32Array(cap), hs = new Float32Array(cap), seeds = new Float32Array(cap);
      geo.setAttribute('aLit', new THREE.InstancedBufferAttribute(lit, 1));
      geo.setAttribute('aH', new THREE.InstancedBufferAttribute(hs, 1));
      geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
      const extra = {};
      ((opts && opts.extra) || []).forEach((k) => { extra[k] = new Float32Array(cap); geo.setAttribute(k, new THREE.InstancedBufferAttribute(extra[k], 1)); });
      const next = { arch, mesh, cap, lit, hs, seeds, extra, towers: [], n: 0, litAttr: geo.getAttribute('aLit'), dirty: true, toneBatch, thing: !!(opts && opts.thing) };
      if (!toneBatch) mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      if (b) {
        const c = new THREE.Color();
        for (let i = 0; i < b.n; i++) {
          next.hs[i] = b.hs[i]; next.seeds[i] = b.seeds[i]; next.lit[i] = b.lit[i];
          for (const k in extra) if (b.extra && b.extra[k]) extra[k][i] = b.extra[k][i];
          next.towers[i] = b.towers[i]; b.towers[i].batch = next;
          if (!toneBatch) { b.mesh.getColorAt(i, c); mesh.setColorAt(i, c); }
        }
        next.n = b.n;
        this.rig.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh.dispose();
      }
      mesh.count = next.n;
      this.rig.add(mesh);
      this.batches.set(arch, next);
      b = next;
    }
    return b;
  }

  /* District plots like cards: rounded, low, soft-edged, with a hairline; a faint lot under each
     project and a square in the middle. */
  _buildGround() {
    const geos = [], edges = [];
    const slab = (poly, y0, depth, tone, rad, soft) => {
      if (!poly || poly.length < 3) return null;
      const rp = roundPoly(poly, rad, 4), shape = new THREE.Shape();
      rp.forEach((q, i) => (i ? shape.lineTo(q[0], q[1]) : shape.moveTo(q[0], q[1])));
      shape.closePath();
      const b = Math.min(soft, depth * 0.45);
      const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.01, depth - 2 * b), bevelEnabled: b > 0.005, bevelThickness: b, bevelSize: b * 1.6, bevelSegments: 2, curveSegments: 4 });
      g.rotateX(Math.PI / 2);
      g.translate(0, y0 + depth - b, 0);
      geos.push(P.paint(g, tone));
      return rp;
    };
    const estate = this.level.kind === 'estate';
    this.districts.forEach((d) => {
      const rp = slab(d.plot, 0, SLAB, d.loose ? 'lot' : 'card', estate ? 3.2 : 2, 0.12);
      if (rp) {
        const k = 1 + 0.1 / Math.max(1, d.radius);     /* the hairline sits just outside the top edge */
        rp.forEach((q, i) => {
          const b = rp[(i + 1) % rp.length];
          edges.push(d.cx + (q[0] - d.cx) * k, SLAB + 0.012, d.cz + (q[1] - d.cz) * k, d.cx + (b[0] - d.cx) * k, SLAB + 0.012, d.cz + (b[1] - d.cz) * k);
        });
      }
      if (estate) {
        d.lots.forEach((p) => slab(p, SLAB - 0.02, 0.1, 'lot', 1.2, 0.03));
        if (d.plaza) slab(d.plaza.plot, SLAB - 0.02, 0.12, 'lot', 1.2, 0.03);
      } else (d.lots || []).forEach((L) => {
        const top = SLAB + 0.014 * Math.min(5, L.depth + 1), rp = slab(L.poly, top - 0.06, 0.06, 'lot', 0.8, 0.015);
        if (rp) rp.forEach((q, i) => { const b = rp[(i + 1) % rp.length]; edges.push(q[0], top + 0.004, q[1], b[0], top + 0.004, b[1]); });
      });
    });
    if (!geos.length) return;
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) return;
    this.ground = new THREE.Mesh(merged, this.propMat);
    this.ground.receiveShadow = true; this.ground.castShadow = true;
    this.rig.add(this.ground);
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(edges, 3));
    this.groundEdge = new THREE.LineSegments(eg, this.edgeMat);
    this.rig.add(this.groundEdge);
  }

  _buildTrees() {
    const list = this.trees_ || [];
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(this.treeGeo, this.propMat, list.length);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    list.forEach((t, i) => {
      p.set(t.x, BASE, t.z); s.set(t.s, t.s, t.s); q.setFromAxisAngle(YAXIS, t.rnd * 6.28);
      m.compose(p, q, s); mesh.setMatrixAt(i, m);
    });
    this.treeMesh = mesh;
    this.rig.add(mesh);
    this._pickable(mesh, { type: 'info', kindLabel: 'A tree by the door', title: 'Step-by-step guides', text: 'A tree by a building’s door: that project has step-by-step guides on its page.' });
  }

  /* ================= labels ================= */
  _addLabel(el, x, y, z, data) {
    const o = new CSS2DObject(el);
    o.position.set(x, y, z);
    o.userData = Object.assign({ a: -1 }, data);
    el.style.visibility = 'hidden'; el.style.opacity = '0';
    this.rig.add(o); this.labels.push(o);
    return o;
  }
  _setA(o, a) {
    if (Math.abs(o.userData.a - a) < 0.02) return;
    o.userData.a = a;
    const s = o.element.style;
    s.opacity = a.toFixed(2);
    s.visibility = a > 0.02 ? 'visible' : 'hidden';
    s.pointerEvents = a > 0.5 && this.interactive ? 'auto' : 'none';
  }
  /* A district's name as a site eyebrow (the gradient pill, then sentence case), lying at the plot's
     front edge. */
  _hoodLabel(d) {
    const el = document.createElement('button');
    el.type = 'button';
    el.tabIndex = -1;
    el.className = 'hwc-eyebrow';
    el.innerHTML = '<span class="hwc-eb-pill" aria-hidden="true"></span><span class="hwc-eb-name"></span><span class="hwc-eb-n"></span>';
    el.querySelector('.hwc-eb-name').textContent = d.label;
    el.querySelector('.hwc-eb-n').textContent = d.count;
    el.addEventListener('click', (e) => { e.stopPropagation(); this.selectHood(d.hood.id); });
    d.label_ = this._addLabel(el, d.cx, SLAB + 0.2, d.cz, { role: 'hood', district: d });
    this._placeHoodLabel(d);
  }
  _placeHoodLabel(d) {
    if (!d.label_) return;
    if (d.town) {
      /* in the town: at its stop on the road, or moved in toward its plots until the whole label fits */
      const D = d.town, v = new THREE.Vector3(), el = d.label_.element;
      const w = (el.offsetWidth || d.label_.userData.ew || 170) / 2 + 6, h = (el.offsetHeight || 28) / 2 + 4;
      for (const k of [0, 0.3, 0.55, 0.8]) {
        const x = D.at[0] + (D.target[0] - D.at[0]) * k, z = D.at[1] + (D.target[1] - D.at[1]) * k;
        v.set(x, 0.4, z).project(this.camera);
        const sx = (v.x + 1) / 2 * this._w, sy = (1 - v.y) / 2 * this._h;
        if (v.z < 1 && sx - w > -4 && sx + w < this._w + 4 && sy - h > -4 && sy + h < this._h + 4) { d.label_.position.set(x, 0.4, z); return; }
      }
      d.label_.position.set(D.at[0], 0.4, D.at[1]);
      return;
    }
    const cam = this.camera.position, tg = this.controls.target;
    let vx = cam.x - tg.x, vz = cam.z - tg.z;
    const L = Math.hypot(vx, vz) || 1; vx /= L; vz /= L;
    let best = null, bv = -Infinity;
    d.plot.forEach((q) => { const v = (q[0] - d.cx) * vx + (q[1] - d.cz) * vz; if (v > bv) { bv = v; best = q; } });
    if (!best) return;
    const k = 0.86;
    d.label_.position.set(d.cx + (best[0] - d.cx) * k, SLAB + 0.2, d.cz + (best[1] - d.cz) * k);
  }
  /* A project's chip, like the films' orbit chips. Selected, it opens into a small card. */
  _buildingLabel(t) {
    const it = t.item, el = document.createElement('button');
    el.type = 'button';
    el.tabIndex = -1;
    el.className = 'hwc-chip hwc-chip-b' + (it.retired ? ' is-ruin' : '') + (it.paused ? ' is-paused' : '');
    el.innerHTML = '<span class="hwc-chip-cat"></span><span class="hwc-chip-row">' +
      (it.demo && !it.retired ? '<span class="hwc-play" aria-hidden="true"></span>' : '') +
      (it.live && !it.paused ? '<span class="hwc-dot" aria-hidden="true"></span>' : '') +
      '<span class="hwc-chip-name"></span></span><span class="hwc-chip-status"></span>';
    el.querySelector('.hwc-chip-name').textContent = it.name;
    el.querySelector('.hwc-chip-cat').textContent = it.catLabel || '';
    el.querySelector('.hwc-chip-status').textContent = it.statusLabel || '';
    el.addEventListener('click', (e) => { e.stopPropagation(); this.select(it.key); });
    t.label = this._addLabel(el, t.x, BASE + t.h + 2.4, t.z, { role: 'building', tower: t });
  }
  _dirLabel(d) {
    const el = document.createElement('button');
    el.type = 'button';
    el.tabIndex = -1;
    el.className = 'hwc-chip hwc-chip-dir' + (d.target ? '' : ' is-leaf');
    el.innerHTML = (d.target ? '<span class="hwc-folder" aria-hidden="true"></span>' : '') + '<span class="hwc-chip-name"></span><span class="hwc-chip-n"></span>';
    el.querySelector('.hwc-chip-name').textContent = d.label;
    el.querySelector('.hwc-chip-n').textContent = d.sub;
    el.addEventListener('click', (e) => { e.stopPropagation(); if (d.target) this.go(d.target); else this._flyTo(new THREE.Vector3(d.cx, 6, d.cz), Math.max(30, d.radius * 3.6)); });
    const top = d.towers.reduce((m, t) => Math.max(m, t.h), 0);
    d.label_ = this._addLabel(el, d.cx, BASE + Math.min(top, MAX_H * 0.6) + 3, d.cz, { role: 'dir', district: d, area: d.radius * d.radius });
  }

  _updateLabels() {
    const cam = this.camera.position, tg = this.controls.target;
    const dist = cam.distanceTo(tg);
    if (!this.interactive) {            /* a preview: the districts' names only */
      if (this.frame % 6 === 0 || !this._shown) {
        this.districts.forEach((d) => this._placeHoodLabel(d));
        this._shown = this._declutter(this.labels.filter((o) => o.userData.role === 'hood'));
      }
      this.labels.forEach((o) => this._setA(o, this._shown.has(o) ? 1 : 0));
      return;
    }
    if (this.walking) {
      if (this.frame % 6 === 0 || !this._shown) {
        const near = this.labels.filter((o) => o.userData.role === 'building')
          .map((o) => [o, Math.hypot(o.position.x - cam.x, o.position.z - cam.z)]).filter((x) => x[1] < 34)
          .sort((a, b) => a[1] - b[1]).map((x) => x[0]);
        this._shown = this._declutter(near);
      }
      this.labels.forEach((o) => this._setA(o, this._shown.has(o) ? 1 : 0));
      return;
    }
    if (this.level.kind === 'estate') {
      const CAP = this.plate;
      const hoodA = clamp((dist - CAP * 0.45) / (CAP * 0.3), 0, 1);
      if (this.frame % 6 === 0 || !this._shown) {
        this.districts.forEach((d) => this._placeHoodLabel(d));
        this.towers.forEach((t) => { if (t.label) t.label.position.y = BASE + (t.curH || t.h) + 2.4; });
        const want = [];
        const hov = this.hover && this.hover.tower;
        if (this.selected && this.selected.label) want.push(this.selected.label);
        if (hov && hov.label && hov !== this.selected) want.push(hov.label);
        const hoods = this.labels.filter((o) => o.userData.role === 'hood')
          .sort((a, b) => (this.hoodSel === b.userData.district.hood.id) - (this.hoodSel === a.userData.district.hood.id) || b.userData.district.count - a.userData.district.count);
        const hoodList = hoodA > 0.05 ? hoods : hoods.filter((o) => this.hoodSel === o.userData.district.hood.id);
        const sites = this.labels.filter((o) => o.userData.role === 'site').sort((a, b) => (b.userData.site.count || 0) - (a.userData.site.count || 0));
        let pool = this.towers.filter((t) => t.type === 'project');
        if (this.filter) pool = pool.filter((t) => this.filter[t.item.key]);
        const K = dist < CAP * 5 ? Math.round(clamp(5600 / dist, 4, 18)) : 0;
        const near = pool.map((t) => [t, Math.hypot(t.x - tg.x, t.z - tg.z)]).sort((a, b) => a[1] - b[1]);
        const bl = [];
        if (this.filter && pool.length <= 12) near.forEach(([t]) => bl.push(t.label));
        else near.slice(0, K).forEach(([t, dd]) => { if (dd < CAP * 0.5) bl.push(t.label); });
        const hubs = (this.hubLabels || []).slice().sort((a, b) => b.userData.count - a.userData.count);
        /* in the town the stretches of road and the old lanes are named first: they are how it reads */
        if (dist < CAP * 2.2 && !this.town) want.push(...bl, ...hubs, ...hoodList, ...sites); else want.push(...hubs, ...hoodList, ...bl, ...sites);
        this._shown = this._declutter(want);
      }
      (this.hubLabels || []).forEach((o) => this._setA(o, this._shown.has(o) ? 1 : 0));
      this.labels.forEach((o) => {
        const u = o.userData;
        if (!this._shown.has(o)) { this._setA(o, 0); return; }
        if (u.role === 'hood') {
          let a = this.hoodSel === u.district.hood.id ? 1 : hoodA;
          if (this.filter && !u.matches) a *= 0.5;
          this._setA(o, a);
        } else this._setA(o, 1);
      });
      return;
    }
    const k = Math.round(clamp(2400 / Math.max(dist, 1), 4, 30));
    const near = this.plate * 0.34;
    const hoverD = this.hover && this.hover.tower ? this.hover.tower.district : null;
    if (this.frame % 6 === 0 || !this._shown) {
      const want = this.labels.filter((o) => {
        const d2 = Math.hypot(o.position.x - tg.x, o.position.z - tg.z);
        return o.userData.district === hoverD || o.userData.rank < k || (dist < this.plate * 0.8 && d2 < near);
      }).sort((a, b) => (b.userData.district === hoverD) - (a.userData.district === hoverD) || a.userData.rank - b.userData.rank);
      this._shown = this._declutter(want);
    }
    const a = clamp((dist - 10) / 30, 0, 1);
    this.labels.forEach((o) => this._setA(o, this._shown.has(o) ? a : 0));
  }
  /* Keep labels from sitting on each other: earlier in the list wins. */
  _declutter(list) {
    const placed = [], ok = new Set(), v = new THREE.Vector3();
    for (const o of list) {
      if (!o || ok.has(o)) continue;
      v.copy(o.position).project(this.camera);
      if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) continue;
      const x = (v.x + 1) / 2 * this._w, y = (1 - v.y) / 2 * this._h;
      const el = o.element;
      if (el.offsetWidth) { o.userData.ew = el.offsetWidth; o.userData.eh = el.offsetHeight; }
      const w = (o.userData.ew || 150) / 2 + 3, h = (o.userData.eh || 28) / 2 + 2;
      const r = [x - w, y - h, x + w, y + h];
      if (r[0] < -8 || r[2] > this._w + 8 || r[1] < -8 || r[3] > this._h + 8) continue;
      if (placed.some((p) => r[0] < p[2] && r[2] > p[0] && r[1] < p[3] && r[3] > p[1])) continue;
      placed.push(r); ok.add(o);
    }
    return ok;
  }
  _rankLabels() {
    const dirs = this.labels.filter((o) => o.userData.role === 'dir').sort((a, b) => b.userData.area - a.userData.area);
    dirs.forEach((o, i) => { o.userData.rank = i; });
  }

  /* ================= selection ================= */
  select(key, fly = true) {
    if (this.tour || this.ride) this.stopTour(true), this.h.onTour(null);
    const t = this.towers.find((x) => x.type === 'project' && x.item.key === key) || null;
    this.hoodSel = null; this.focusAt = null; this.hoodHint = new Set();
    this._setSelected(t);
    if (!t) { this.h.onSelect(null); return; }
    if (fly) { if (t.town) this._flyToTown(t); else this._flyTo(new THREE.Vector3(t.x, BASE + t.h * 0.45, t.z), Math.max(56, t.h * 3.6 + 34), 2400); }
    this.h.onSelect({ type: 'project', key });
  }
  selectHood(id) {
    if (this.tour || this.ride) this.stopTour(true), this.h.onTour(null);
    const d = this.districts.find((x) => x.hood && x.hood.id === id);
    if (this.town && !d) {
      /* a category: its projects stand in several districts, so it lights them all and frames them */
      const hits = this.towers.filter((t) => t.town && (t.item.category || '_none') === id);
      if (!hits.length) return;
      this._setSelected(null);
      this.hoodSel = id; this.focusAt = null; this.hoodHint = new Set(hits.map((t) => t.item.key));
      this.userMoved = true;
      this._frameTowers(hits);
      this.h.onSelect({ type: 'hood', id });
      return;
    }
    if (!d) return;
    this._setSelected(null);
    this.hoodSel = id; this.focusAt = null; this.hoodHint = new Set(d.towers.map((t) => t.item.key));
    if (d.town) { this.userMoved = true; this._flyTo(new THREE.Vector3(d.town.target[0], 0, d.town.target[1]), d.town.dist, 2600, true); }
    else this._flyTo(new THREE.Vector3(d.cx, 4, d.cz), Math.max(110, d.radius * 6.5), 2600);
    this.h.onSelect({ type: 'hood', id });
  }
  _frameTowers(list) {
    const box = new THREE.Box3();
    list.forEach((t) => {
      const r = t.P ? t.P * 0.6 : t.w;
      box.expandByPoint(new THREE.Vector3((t.px ?? t.x) - r, 0, (t.pz ?? t.z) - r));
      box.expandByPoint(new THREE.Vector3((t.px ?? t.x) + r, t.h, (t.pz ?? t.z) + r));
    });
    const c = box.getCenter(new THREE.Vector3()); c.y = 0;
    this._flyTo(c, Math.max(box.getSize(new THREE.Vector3()).length() * 0.5, 30) * 3.2, 2400, true);
  }
  _selectFile(file, t) {
    const path = file.path || file.p, size = file.size != null ? file.size : file.s;
    if (t) { this.hoodSel = null; this.focusAt = null; this._setSelected(t); }
    const F = t && t.F, dir = path.split('/').slice(0, -1).join('/'), here = this.level.kind === 'dir' ? this.level.path : '';
    this.h.onSelect({ type: 'file', repo: this.level.repo, path, name: path.split('/').pop(), size, sizeText: fmtBytes(size), typeLabel: F ? F.label : fileTypeLabel(path),
      facts: F ? F.facts : null, notes: F ? F.notes : null, what: F ? (F.thing ? THING[F.thing].name : 'Building') : '', whatSay: F && F.thing ? THING[F.thing].say : '',
      folder: dir && dir !== here ? dir.split('/').pop() + '/' : '' });
  }
  /* from a chosen file in a folder inside this one, straight into its own folder */
  goFolderOfSelected() {
    const t = this.selected; if (!t || !t.inside) return;
    const dir = t.item.path.split('/').slice(0, -1).join('/');
    if (dir) this.go({ kind: 'dir', repo: this.level.repo, path: dir });
  }
  /* see a file clear of its neighbours, from a little above */
  _flyToFile(t, ms = 2000) {
    this.userMoved = true;
    const at = new THREE.Vector3(t.x, BASE + Math.min(t.h, 30) * 0.45, t.z);
    this._flyTo(at, this._clearView(at, Math.max(16, t.h * 1.6 + t.w * 2.4 + 8)), ms, false, DOWN_DIR);
  }
  clearSelection() { this._setSelected(null); this.hoodSel = null; this.focusAt = null; this.hoodHint = new Set(); if (!this.tour) this.tourRing = false; this.h.onSelect(null); }
  _setSelected(t) {
    if (this.selected && this.selected !== t) { this.selected.litTarget = 0; if (this.selected.label) this.selected.label.element.classList.remove('is-sel'); }
    this.selected = t;
    this._shown = null;
    if (t) {
      t.litTarget = 2; t.delay = 0;
      if (t.town) { if (!this.tourRing) this.ringTarget = 0; }       /* the town draws its own ring, round the lot */
      else this._ringAt(t.x, t.z, t.w * 0.82 + 1.6);
      if (t.label) t.label.element.classList.add('is-sel');
    } else if (!this.tourRing) this.ringTarget = 0;
    if (this.level.kind === 'estate') this._linkSel(t);
    this._previewPick();
  }
  _ringAt(x, z, r) {
    this.ring.position.set(x, BASE + 0.05, z); this.ring.scale.setScalar(r);
    this.dashRing.position.set(x, BASE + 0.06, z); this.dashRing.scale.setScalar(r);
    this.dashMat.dashSize = 0.05; this.dashMat.gapSize = 0.045;
    this.ringTarget = 1;
  }

  /* ================= the demo preview ================= */
  /* Point at a demo building (or select it) and its own picture rises over it, in a card. The demo
     never runs here: only Try the demo runs it, in the hub's sealed frame. */
  _previewPick() {
    const hov = this.hover && this.hover.tower;
    const sel = this.selected;
    const want = hov && hov.type === 'project' && hov.item.demo && !hov.item.retired ? hov : (sel && sel.type === 'project' && sel.item.demo ? sel : null);
    if (want === this.prev.t) return;
    this.prev.t = want;
    this.prev.a = 0;
    clearTimeout(this._prevT);
    if (!want) return;
    this.prev.cap.textContent = want.item.name;
    this.prev.pic.innerHTML = '<div class="hwc-preview-wait">Loading the preview</div>';
    this._prevT = setTimeout(() => this._previewFill(want), want === sel ? 0 : 280);
  }
  _previewFill(t) {
    const key = t.item.key, cached = this.prev.cache.get(key);
    const show = (node) => { if (this.prev.t !== t) return; this.prev.pic.textContent = ''; this.prev.pic.appendChild(node); };
    if (cached) { show(cached); return; }
    this.h.preview(key).then((pv) => {
      let node = null;
      if (pv && pv.img) { node = document.createElement('img'); node.alt = ''; node.src = pv.img; }   /* a picture only: pointing never runs a demo */
      if (!node) { node = document.createElement('div'); node.className = 'hwc-preview-wait'; node.textContent = 'Select the building, then Try the demo'; }
      this.prev.cache.set(key, node);
      show(node);
    }).catch(() => {});
  }
  _stepPreview(now, dt) {
    const H = this.prev, t = H.t;
    const visible = t && !this.walking && this.level.kind === 'estate' && this.interactive;
    H.a = clamp(H.a + (visible ? dt * 3.3 : -dt * 4), 0, 1);          /* fades in by opacity, about 0.3 s */
    const on = H.a > 0.01 && t;
    this.prevObj.visible = !!on;
    if (!on) { H.el.style.opacity = '0'; return; }
    const top = BASE + (t.curH || t.h) + 6;
    this.prevObj.position.set(t.x, top, t.z);
    H.el.style.opacity = String(settle(H.a));
    /* keep the card inside the stage: slide it down over the building if it would be cut off */
    const v = this.prevObj.position.clone().project(this.camera), y = (1 - v.y) / 2 * this._h;
    const inner = H.inner || (H.inner = H.el.firstElementChild), hh = inner.offsetHeight || 200;
    const shift = Math.max(0, 12 - (y - hh));
    if (Math.abs((H.shift || 0) - shift) > 0.5) { H.shift = shift; inner.style.transform = 'translateY(calc(-50% + ' + shift.toFixed(1) + 'px))'; }
  }

  /* ================= search ================= */
  setFilter(set) {
    const sig = set ? Object.keys(set).sort().join('|') : null;
    if (sig === this._filterSig) return;
    this._filterSig = sig;
    this.filter = set;
    if (this.level.kind !== 'estate') return;
    this._applyFilter(true);
  }
  /* Physical, like cards on air that is switched off for some of them: the ones that do not match
     let go at their own moment, sink and fade; the ones that come back rise into their plots one by one. */
  _applyFilter(animate) {
    const set = this.filter, now = performance.now();
    this.towers.forEach((t) => {
      const key = t.item && (t.main ? t.main.item.key : t.item.key);
      const out = !!set && !(t.type === 'project' ? set[t.item.key] : set[t.main ? t.main.item.key : '']);
      t.sinkTarget = out ? 1 : 0;
      t.sinkAt = now + (animate && !REDUCED.matches ? unit(String(key), 'sink') * 400 : 0);
      if (!animate || REDUCED.matches) { t.sink = t.sinkTarget; t.sinkE = t.sink; if (t.town && this.town) this.town.setSink(t.item.key, t.sinkE); }
    });
    this.districts.forEach((d) => {
      if (!d.label_) return;
      const m = set ? d.towers.filter((t) => t.type === 'project' && set[t.item.key]).length : d.count;
      d.label_.userData.matches = m;
      d.label_.element.querySelector('.hwc-eb-n').textContent = set ? m + ' of ' + d.count : d.count;
    });
    this.batches.forEach((b) => { b.dirty = true; });
    this._recolour();
    this._shown = null;
    if (set && animate) this.frameMatches();
  }
  frameMatches() {
    const projects = this.towers.filter((t) => t.type === 'project');
    const hits = projects.filter((t) => !this.filter || this.filter[t.item.key]);
    if (!hits.length || hits.length === projects.length) return;
    if (this.town) { this.userMoved = true; this._frameTowers(hits); return; }
    const box = new THREE.Box3();
    hits.forEach((t) => {
      box.expandByPoint(new THREE.Vector3(t.x - t.w, 0, t.z - t.w));
      box.expandByPoint(new THREE.Vector3(t.x + t.w, t.h, t.z + t.w));
    });
    const c = box.getCenter(new THREE.Vector3());
    this.userMoved = true;
    this._flyTo(c, Math.max(box.getSize(new THREE.Vector3()).length() * 0.5, 30) * 3.6, 2400);
  }

  /* ================= connections ================= */
  setLinks(on) {
    this.linksOn = !!on;
    if (this.level.kind !== 'estate') return;
    if (this.linksOn && !this.links) { this._buildLinks(); if (!this.userMoved && !this.selected) this.resetView(true); }
    if (!this.linksOn) this._clearLinks();
    this._shown = null;
  }
  /* Each shared tool is a point in the air round the town; a thin line runs to it from the roof of
     every project built with it. Lines are quiet ink; the selected project's lines turn violet. */
  _buildLinks() {
    this._clearLinks();
    const plats = this.platforms;
    if (!plats.length) return;
    const R = this.plate * 0.5, Y = this.town ? Math.max(MAX_H * 1.4, ...this.towers.map((t) => t.h)) + 14 : MAX_H * 1.4;   /* above the tallest roof */
    const hubs = plats.map((p, i) => {
      const a = (i / plats.length) * Math.PI * 2 - Math.PI / 2;
      return { ...p, pos: new THREE.Vector3(Math.cos(a) * R, Y + (i % 2) * 7, Math.sin(a) * R), count: 0 };
    });
    const byId = new Map(hubs.map((h) => [h.id, h]));
    const verts = [];
    this.linkCurves = [];
    this.towers.forEach((t) => {
      if (t.type !== 'project') return;
      (t.item.works || []).forEach((w) => {
        const hub = byId.get(w);
        if (!hub) return;
        hub.count++;
        const from = new THREE.Vector3(t.x, BASE + t.h, t.z);
        const mid = from.clone().lerp(hub.pos, 0.5); mid.y += 16;
        const pts = new THREE.QuadraticBezierCurve3(from, mid, hub.pos).getPoints(20);
        for (let k = 0; k < pts.length - 1; k++) verts.push(pts[k].x, pts[k].y, pts[k].z, pts[k + 1].x, pts[k + 1].y, pts[k + 1].z);
        this.linkCurves.push({ t, pts });
      });
    });
    if (!verts.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    this.links = new THREE.LineSegments(g, this.linkMat);
    this.links.frustumCulled = false;
    this.rig.add(this.links);
    this.hubLabels = [];
    hubs.filter((h) => h.count).forEach((h) => {
      const el = document.createElement('a');
      el.className = 'hwc-chip hwc-chip-hub';
      el.href = '#/with/' + encodeURIComponent(h.id);
      el.tabIndex = -1;
      el.innerHTML = '<span class="hwc-chip-name"></span><span class="hwc-chip-n">' + h.count + '</span>';
      el.querySelector('.hwc-chip-name').textContent = h.label;
      const o = new CSS2DObject(el);
      o.position.copy(h.pos);
      o.userData = { a: -1, role: 'hub', count: h.count };
      el.style.visibility = 'hidden';
      this.rig.add(o);
      this.hubLabels.push(o);
    });
    this._linkSel(this.selected);
  }
  _linkSel(t) {
    if (this.linkSel) { this.rig.remove(this.linkSel); this.linkSel.geometry.dispose(); this.linkSel = null; }
    if (!this.links || !t) return;
    const verts = [];
    this.linkCurves.forEach((c) => { if (c.t !== t) return; for (let k = 0; k < c.pts.length - 1; k++) verts.push(c.pts[k].x, c.pts[k].y, c.pts[k].z, c.pts[k + 1].x, c.pts[k + 1].y, c.pts[k + 1].z); });
    if (!verts.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    this.linkSel = new THREE.LineSegments(g, this.linkSelMat);
    this.linkSel.frustumCulled = false;
    this.rig.add(this.linkSel);
  }
  _clearLinks() {
    [this.links, this.linkSel].forEach((o) => { if (o) { this.rig.remove(o); o.geometry.dispose(); } });
    this.links = null; this.linkSel = null; this.linkCurves = null;
    (this.hubLabels || []).forEach((o) => { this.rig.remove(o); if (o.element.parentNode) o.element.remove(); });
    this.hubLabels = [];
  }

  /* ================= tours: the town's collections, one by one ================= */
  /* Inside a project each tour visits files, and each stop gives the file's own notes (inside.js). */
  _insideCollections() {
    const out = { recent: [], todo: [], tall: [], quiet: [], pictures: [], tests: [], starts: [] };
    const say = (t, re) => (t.F.notes.find((x) => re.test(x)) || '');
    this.towers.forEach((t) => {
      if (!t.inside) return;
      const F = t.F, it = { pos: new THREE.Vector3(t.x, BASE + t.h * 0.5, t.z), title: t.item.name, file: t, size: Math.max(6, t.h, t.w * 2) };
      if (F.state === 1) out.recent.push({ ...it, kindLabel: 'Changed in the last week', text: say(t, /^(Lilac|Changed in the last week|A lilac roof)/) + '.' });
      if (F.todos) out.todo.push({ ...it, kindLabel: F.todos === 1 ? 'One TODO mark' : F.todos + ' TODO marks', text: say(t, /traffic cone/) + '.' });
      if (!F.thing) out.tall.push({ ...it, kindLabel: F.floors === 1 ? 'One floor' : F.floors + ' floors', text: say(t, /^\d[\d,]* floors?:/) + '.' });
      if (F.state >= 2) out.quiet.push({ ...it, kindLabel: 'Quiet for a year', text: say(t, /over a year/) + '.' });
      if (F.thing === 'easel') out.pictures.push({ ...it, kindLabel: 'A picture', text: F.notes[0] + '.' });
      if (F.shape === 'test') out.tests.push({ ...it, kindLabel: 'A test', text: F.notes.slice(0, 1).concat(say(t, /^Eight-sided/)).join('. ') + '.' });
      if (F.shape === 'entry') out.starts.push({ ...it, kindLabel: 'Named like a starting point', text: say(t, /^Round, with a dome/) + '.' });
    });
    out.tall.sort((a, b) => b.file.F.floors - a.file.F.floors || b.file.item.size - a.file.item.size);
    out.tall = out.tall.filter((x) => x.file.F.floors > 1).slice(0, 12);
    out.todo.sort((a, b) => b.file.F.todos - a.file.F.todos);
    return out;
  }
  collections() {
    if (this.level.kind !== 'estate') return this._insideCollections();
    if (this.town && this.level.kind === 'estate') return this._townCollections();
    const out = { statues: [], stones: [], columns: [], gardens: [], demos: [], ruins: [], sites: [], cranes: [], clouds: [] };
    const seen = new Set();
    this.pickables.forEach((m) => {
      const r = m.userData.ref;
      if (!r || !r.obj || seen.has(r) || !m.parent) return;
      seen.add(r);
      const pos = r.at ? r.at.clone() : r.obj.getWorldPosition(new THREE.Vector3());
      const it = { pos, title: r.title, kindLabel: r.kindLabel, text: r.text, main: r.main || null, ref: r, size: 6 };
      if (/Statue|icon|District/.test(r.kindLabel || '')) out.statues.push({ ...it, size: r.type === 'hood' ? 9 : 5 });
      else if (r.kindLabel === 'Carved stone') out.stones.push({ ...it, size: 3.5 });
      else if (r.kindLabel === 'Font column') out.columns.push({ ...it, size: 7 });
      else if (r.kindLabel === 'Garden') out.gardens.push({ ...it, size: 7 });
      else if (r.kindLabel === 'Crane') out.cranes.push({ ...it, size: 16 });
      else if (r.kindLabel === 'A cloud') out.clouds.push({ ...it, size: 10 });
      else if (r.type === 'site') out.sites.push({ ...it, size: 16 });
    });
    this.towers.forEach((t) => {
      if (t.type !== 'project') return;
      const it = { pos: new THREE.Vector3(t.x, BASE + t.h * 0.5, t.z), title: t.item.name, text: t.item.tagline, main: t, size: Math.max(9, t.h) };
      if (t.item.demo && !t.item.retired) out.demos.push({ ...it, kindLabel: 'Demo to try' });
      if (t.item.retired) out.ruins.push({ ...it, kindLabel: 'Retired project' });
    });
    return out;
  }
  /* The town's tours: one list of projects for each, in the order they stand along the road. Each stop
     says what is on that plot in the town's own words (its notes), so a tour never claims more than
     the plot shows. */
  _townCollections() {
    const out = { demos: [], live: [], building: [], fix: [], quiet: [], ruins: [] };
    const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
    this.towers.forEach((t) => {
      if (!t.town) return;
      const r = t.repo, notes = this.town.notes(t.item.key).map((n) => (Array.isArray(n) ? n[1] : n));
      const said = (re) => notes.filter((n) => re.test(n));
      const it = { pos: new THREE.Vector3(t.px, t.h * 0.5, t.pz), title: t.item.name, main: t, size: Math.max(12, t.P) };
      const one = (re) => { const n = said(re)[0]; return n ? cap(n) + '.' : ''; };
      if (one(/^Bus stop/)) out.demos.push({ ...it, kindLabel: 'A demo to try', text: one(/^Bus stop/) });
      if (!t.retired && one(/^A tourist/)) out.live.push({ ...it, kindLabel: 'Live', text: one(/^A tourist/) });
      if (r.status === 'in-progress' && one(/scaffold|crane|still being built/i)) out.building.push({ ...it, kindLabel: 'In progress', text: one(/scaffold|crane|still being built/i) });
      const fires = said(/^Brazier/);
      if (fires.length) out.fix.push({ ...it, kindLabel: fires.length === 1 ? 'Something to fix' : fires.length + ' things to fix', text: fires.map(cap).join('. ') + '.' });
      if (!t.retired && t.item.stale && one(/^Shuttered windows/)) out.quiet.push({ ...it, kindLabel: 'Quiet for a year', text: one(/^Shuttered windows/) });
      if (t.retired) out.ruins.push({ ...it, kindLabel: 'Retired', text: one(/zombie/) || 'Retired: down its old lane, its lot gone to dirt.' });
    });
    return out;
  }
  /* One project in the town, as the page's panel shows it: its facts, where it stands, and its notes. */
  townInfo(key) {
    const t = this.townByName && this.townByName.get(key);
    if (!t || !this.town) return null;
    return { repo: t.repo, district: t.district ? t.district.label : '', retired: !!t.retired, notes: this.town.notes(key) };
  }
  tourCounts() {
    if (this.level.kind !== 'estate') { const c = this._insideCollections(), out = {}; Object.keys(c).forEach((k) => { out[k] = c[k].length; }); return out; }
    if (this.town && this.level.kind === 'estate') {
      const c = this._townCollections(), out = { line: this.cable ? (this.cable.stops || this.cable.stopU.length) : 0 };
      Object.keys(c).forEach((k) => { out[k] = c[k].length; });
      return out;
    }
    const c = this.collections();
    return { sculptures: c.statues.length + c.stones.length, columns: c.columns.length, demos: c.demos.length, gardens: c.gardens.length,
      ruins: c.ruins.length, sites: c.sites.length, clouds: c.clouds.length, line: this.cable ? this.cable.stopU.length : 0 };
  }
  startTour(kind) {
    this.stopTour(true);
    if (this.level.kind !== 'estate') {
      const list = this._insideCollections()[kind] || [];
      if (!list.length) return false;
      /* the tallest and the most to do come in that order; the rest as a path from the nearest */
      this.tour = { kind, list: kind === 'tall' || kind === 'todo' ? list : this._pathFrom(list), i: -1, t0: 0, paused: false };
      this.tourStep(1);
      return true;
    }
    if (kind === 'line') {
      if (!this.cable) return false;
      this.clearSelection();
      this.ride = { at: -2 };
      this.userMoved = true; this.flight = null;
      this.controls.enabled = false;
      return true;
    }
    const c = this.collections();
    let list = kind === 'sculptures' ? c.statues.concat(c.stones) : (c[kind] || []);
    if (!list.length) return false;
    if (this.town) { list.sort((a, b) => this.towers.indexOf(a.main) - this.towers.indexOf(b.main)); this.tour = { kind, list, i: -1, t0: 0, paused: false }; this.tourStep(1); return true; }
    this.tour = { kind, list: this._pathFrom(list), i: -1, t0: 0, paused: false };
    this.tourStep(1);
    return true;
  }
  /* a path, not a jumble: start nearest the view and always go on to the nearest next one */
  _pathFrom(list) {
    const tg = this.controls.target, path = [];
    let here = new THREE.Vector3(tg.x, 0, tg.z);
    list = list.slice();
    while (list.length) {
      let bi = 0, bd = Infinity;
      list.forEach((it, i) => { const d = Math.hypot(it.pos.x - here.x, it.pos.z - here.z); if (d < bd) { bd = d; bi = i; } });
      const it = list.splice(bi, 1)[0]; path.push(it); here = it.pos;
    }
    return path;
  }
  tourStep(d) {
    const T = this.tour;
    if (!T) return;
    T.i = (T.i + d + T.list.length) % T.list.length;
    T.t0 = performance.now();
    const it = T.list[T.i];
    this.userMoved = true;
    if (it.file) {                       /* inside a project every stop is a file: choose it, as clicking it does */
      this._selectFile(it.file.item, it.file);
      this._flyToFile(it.file, 2200);
      this._tourNotify();
      return;
    }
    if (this.town && it.main) {          /* in the town every stop is a project: select it and see it clear of its neighbours */
      this._setSelected(it.main); this.focusAt = null; this.hoodHint = new Set();
      this.h.onSelect({ type: 'project', key: it.main.item.key });
      this._flyToTown(it.main, 2200);
      this._tourNotify();
      return;
    }
    if (it.main && (T.kind === 'demos' || T.kind === 'ruins')) {
      this._setSelected(it.main); this.focusAt = null;
      this.h.onSelect({ type: 'project', key: it.main.item.key });
    } else {
      this._setSelected(null);
      this.h.onSelect(null);
      this._ringAt(it.pos.x, it.pos.z, it.size * 0.42 + 1.4);
      this.tourRing = true;
      this.focusAt = it.pos.clone().setY(it.pos.y + it.size * 0.5 + 1.5);
    }
    /* things on the ground (gardens, stones, statues, columns) are seen from higher up, so tall
       neighbours do not hide them; buildings and islands from the usual angle */
    const low = /^(gardens|sculptures|columns)$/.test(T.kind);
    const at = new THREE.Vector3(it.pos.x, Math.max(it.pos.y, 2), it.pos.z);
    this._flyTo(at, low ? this._clearView(at, Math.max(30, it.size * 5)) : Math.max(20, it.size * 3.4), 2200, false, low ? DOWN_DIR : null);
    this._tourNotify();
  }
  _tourNotify() {
    const T = this.tour;
    if (!T) return;
    const it = T.list[T.i];
    this.h.onTour({ kind: T.kind, i: T.i, n: T.list.length, paused: T.paused, title: it.title, kindLabel: it.kindLabel, text: it.text, key: it.main ? it.main.item.key : null });
  }
  pauseTour(p) { if (this.tour) { this.tour.paused = p; this.tour.t0 = performance.now(); this._tourNotify(); } }
  stopTour(quiet) {
    const was = this.tour || this.ride;
    if (this.ride) { this.ride = null; this.controls.enabled = this.interactive; }
    this.tour = null; this.focusAt = null;
    if (this.tourRing) { this.tourRing = false; if (!this.selected) this.ringTarget = 0; }
    if (was && !quiet) { this.h.onTour(null); this.resetView(); }
  }

  /* How far back to look down at a spot so the camera is above every building round it. */
  _clearView(at, dist) {
    const around = this.towers.reduce((m, t) => (Math.hypot(t.x - at.x, t.z - at.z) < 22 ? Math.max(m, t.h) : m), 0);
    return Math.max(dist, (BASE + around + 9 - at.y) / DOWN_DIR.y);
  }

  /* ================= search: things in the town, not only projects ================= */
  searchThings(q) {
    q = String(q || '').toLowerCase().trim();
    if (q.length < 2) return [];
    if (this.town && this.level.kind === 'estate') {
      /* every note in the town: "Wind turbine: styled with Tailwind" is found by "tailwind" */
      const out = [];
      this.towers.forEach((t) => {
        if (!t.town) return;
        this.town.notes(t.item.key).forEach((n) => {
          const [sec, text] = Array.isArray(n) ? n : ['Around it', n];
          if ((sec + ' ' + text + ' ' + t.item.name).toLowerCase().indexOf(q) < 0) return;
          const cut = text.indexOf(': ');
          out.push({ kindLabel: cut > 0 && cut < 60 ? text.slice(0, cut) : sec, title: t.item.name, text: cut > 0 && cut < 60 ? text.slice(cut + 2) : text, main: t, town: true });
        });
      });
      return out.slice(0, 60);
    }
    const out = [], seen = new Set();
    this.pickables.forEach((m) => {
      const r = m.userData.ref;
      if (!r || seen.has(r) || !r.title || !r.obj || r.type === 'flags' || r.type === 'info' || r.roof) return;   /* roof marks repeat the project */
      seen.add(r);
      if (((r.kindLabel || '') + ' ' + r.title + ' ' + (r.text || '')).toLowerCase().indexOf(q) >= 0) out.push(r);
    });
    this.towers.forEach((t) => {
      if (t.inside) {
        const p = t.item.path, inPath = p.toLowerCase().indexOf(q) >= 0, note = inPath ? '' : (t.F.notes.find((x) => x.toLowerCase().indexOf(q) >= 0) || '');
        if (inPath || note) out.push({ kindLabel: t.F.label, title: t.item.name, text: note ? note : p, tower: t, file: t });
        return;
      }
      if (t.type === 'file' && t.file && t.file.p.toLowerCase().indexOf(q) >= 0)
        out.push({ kindLabel: fileTypeLabel(t.file.p) + ' file', title: t.file.p.split('/').pop(), text: t.item.name + ': ' + t.file.p, tower: t, main: t.main });
    });
    return out.slice(0, 40);
  }
  focusThing(r) {
    if (!r) return;
    this.stopTour(true);
    if (r.town && r.main) { this.select(r.main.item.key); return; }
    if (r.file) { this._selectFile(r.file.item, r.file); this._flyToFile(r.file); return; }
    const pos = new THREE.Vector3();
    if (r.tower) pos.set(r.tower.x, BASE + r.tower.h * 0.5, r.tower.z);
    else if (r.at) pos.copy(r.at);
    else if (r.obj) r.obj.getWorldPosition(pos);
    if (r.type === 'hood') { this.selectHood(r.id); return; }
    if (r.main) { this._setSelected(r.main); this.h.onSelect({ type: 'project', key: r.main.item.key }); }
    this._ringAt(pos.x, pos.z, r.tower ? r.tower.w * 0.8 + 1.3 : 3.2);
    this.tourRing = true;
    this.focusAt = pos.clone().setY(pos.y + 3);
    this.userMoved = true;
    const at = new THREE.Vector3(pos.x, Math.max(pos.y, 2), pos.z);
    this._flyTo(at, r.type === 'site' ? 60 : this._clearView(at, 34), 2200, false, r.type === 'site' ? null : DOWN_DIR);
  }

  /* ================= camera ================= */
  /* Measure, don't estimate: project the town's rim, the tallest buildings and (with Connections
     on) the tools in the air, then move the camera until they fill the stage, centred. */
  _frame() {
    const pts = [], R = this.plate * 0.5;
    if (this.town && this.level.kind === 'estate') this.town.placed.forEach((p) => { const r = p.P * 0.6; [[-r, -r], [r, -r], [r, r], [-r, r]].forEach(([a, b]) => pts.push(new THREE.Vector3(p.x + a, 0, p.z + b))); });
    else for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R;
      pts.push(new THREE.Vector3(x, 0, z));
    }
    this.towers.slice().sort((a, b) => b.h - a.h).slice(0, 80)
      .forEach((t) => pts.push(new THREE.Vector3(t.x, BASE + t.h, t.z)));
    (this.hubLabels || []).forEach((o) => pts.push(o.position.clone().setY(o.position.y + 4)));
    const cam = this.camera.clone(), v = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3();
    const tanV = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const target = new THREE.Vector3(0, 0, 0);
    let dist = this.plate * 4;
    const vd = this._viewDir();
    for (let k = 0; k < 6; k++) {
      cam.position.copy(target).addScaledVector(vd, dist);
      cam.lookAt(target);
      cam.updateMatrixWorld(true);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      pts.forEach((p) => { v.copy(p).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); });
      up.setFromMatrixColumn(cam.matrixWorld, 1);
      target.y += ((y0 + y1) / 2) * tanV * dist / Math.max(0.3, up.y);
      if (vd !== VIEW_DIR) {                                       /* the portrait view: centre it side to side too */
        side.setFromMatrixColumn(cam.matrixWorld, 0);
        target.addScaledVector(side, ((x0 + x1) / 2) * tanV * cam.aspect * dist);
      }
      dist *= Math.max(Math.max(-x0, x1) / 0.92, ((y1 - y0) / 2) / 0.84);
    }
    this.controls.maxDistance = Math.max(200, dist * 1.7);       /* zoomed out, the town still fills a good part of the stage */
    return { target, dist: clamp(dist, this.controls.minDistance, this.controls.maxDistance) };
  }
  /* The usual view looks from the south-west, and the town's road runs across the screen. On a tall,
     narrow stage (a phone) that leaves a thin band, so there the whole-town view turns a quarter round,
     looks along the road and from higher up: the loop then runs up the screen and fills more of it. */
  _viewDir() {
    if (!this.town || this.level.kind !== 'estate' || (this._w || 1) / (this._h || 1) >= 0.8) return VIEW_DIR;
    return PORTRAIT_DIR;
  }
  resetView(soft) {
    this.userMoved = false;
    this.focusAt = null;
    const f = this._frame();
    this._flyTo(f.target, f.dist, soft ? 1800 : 2600, true);
  }
  zoom(f) {
    const tg = this.controls.target, dist = this.camera.position.distanceTo(tg);
    this.userMoved = true;
    this._flyTo(tg.clone(), clamp(dist * f, this.controls.minDistance, this.controls.maxDistance), 700, false, null, easeInOut);
  }
  /* Every focus move follows the jellyfish pulse; under reduced motion it is a cut. */
  _flyTo(target, dist, ms, standard, look, ease) {
    let dir = this.camera.position.clone().sub(this.controls.target).normalize();
    if (look) dir = look.clone();
    else if (standard || !isFinite(dir.x)) dir = this._viewDir().clone();
    if (dir.y < 0.3) { dir.y = 0.5; dir.normalize(); }
    this.flight = {
      t0: performance.now(), ms: REDUCED.matches ? 1 : (ms || 2400), ease: ease || ((t) => pulse(t, 0.015)),
      fromT: this.controls.target.clone(), toT: target.clone(),
      fromP: this.camera.position.clone(), toP: target.clone().addScaledVector(dir, dist)
    };
  }

  /* ================= walk the streets ================= */
  enterWalk() {
    if (this.walking || !this.towers.length || !this.interactive) return;
    if (!this.fp) {
      this.fp = new PointerLockControls(this.camera, this.renderer.domElement);
      this.scene.add(this.fp.object);
      this.keys = {};
      this._onKey = (e) => {
        const k = e.code;
        if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].indexOf(k) < 0) return;
        this.keys[k] = e.type === 'keydown';
        e.preventDefault();
      };
      this.fp.addEventListener('unlock', () => { if (this.walking) this.exitWalk(); });
    }
    this.stopTour(true); this.h.onTour(null);
    const t = this.controls.target, cp = this.camera.position;
    let sx = t.x + (cp.x - t.x) * 0.3, sz = t.z + (cp.z - t.z) * 0.3;
    const lim = this.plate * 0.44, dd = Math.hypot(sx, sz);
    if (dd > lim) { sx *= lim / dd; sz *= lim / dd; }
    const spot = this._freeSpotNear(sx, sz, 2.2);
    this.walking = true;
    this._shown = null;
    this.controls.enabled = false;
    this.flight = null;
    const eye = this._eye();
    this.camera.position.set(spot.x, eye, spot.z);
    this.camera.lookAt(t.x, eye + 1, t.z);
    this.camera.near = 0.3; this.camera.updateProjectionMatrix();
    document.addEventListener('keydown', this._onKey);
    document.addEventListener('keyup', this._onKey);
    try {                                   /* the browser may refuse pointer lock; walking still works with the keys */
      const el = this.renderer.domElement, p = el.requestPointerLock && el.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (e) { /* as above */ }
    this._setHover(null);
    this.h.onWalk(true);
  }
  exitWalk(quiet) {
    if (!this.walking) return;
    this.walking = false;
    this._shown = null;
    this.keys = {};
    document.removeEventListener('keydown', this._onKey);
    document.removeEventListener('keyup', this._onKey);
    if (this.fp && this.fp.isLocked) this.fp.unlock();
    this.controls.enabled = this.interactive;
    this.camera.near = 1; this.camera.updateProjectionMatrix();
    if (!quiet) this.resetView();
    this.h.onWalk(false);
  }
  _freeSpotNear(x, z, pad = 1.0) {
    for (let ring = 0; ring < 16; ring++) {
      const rad = ring * this.plate * 0.03, n = Math.max(1, ring * 6);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, px = x + Math.cos(a) * rad, pz = z + Math.sin(a) * rad;
        if (!this._blocked(px, pz, pad)) return { x: px, z: pz };
      }
    }
    return { x, z };
  }
  _blocked(x, z, pad) {
    for (const t of this.towers) {
      if (t.sinkTarget) continue;
      const half = t.w * 0.5 + pad;
      if (Math.abs(x - t.x) < half && Math.abs(z - t.z) < half) return true;
    }
    return false;
  }
  _stepWalk(dt) {
    const speed = (this.keys.ShiftLeft || this.keys.ShiftRight ? 30 : 13) * dt;
    let f = 0, r = 0;
    if (this.keys.KeyW || this.keys.ArrowUp) f += 1;
    if (this.keys.KeyS || this.keys.ArrowDown) f -= 1;
    if (this.keys.KeyD || this.keys.ArrowRight) r += 1;
    if (this.keys.KeyA || this.keys.ArrowLeft) r -= 1;
    if (!f && !r) return;
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir); dir.y = 0; dir.normalize();
    const side = new THREE.Vector3().crossVectors(dir, YAXIS).normalize();
    const step = dir.multiplyScalar(f).add(side.multiplyScalar(r)).normalize().multiplyScalar(speed);
    const p = this.camera.position;
    if (!this._blocked(p.x + step.x, p.z, 0.6)) p.x += step.x;
    if (!this._blocked(p.x, p.z + step.z, 0.6)) p.z += step.z;
    const lim = this.plate * 0.5, d = Math.hypot(p.x, p.z);
    if (d > lim) { p.x *= lim / d; p.z *= lim / d; }
    p.y = this._eye();
  }
  _eye() { return this.town && this.level.kind === 'estate' ? 0.35 + TOWN_EYE : BASE + WALK_EYE; }

  /* ================= interaction ================= */
  _bind() {
    const el = this.renderer.domElement;
    el.addEventListener('pointermove', (ev) => {
      const r = el.getBoundingClientRect();
      this.pointer.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
      this.pointer.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
      this.hasPointer = ev.pointerType === 'mouse' && this.interactive; this.lastEv = ev;
    });
    el.addEventListener('pointerleave', () => { this.hasPointer = false; this.pointer.set(-10, -10); this._setHover(null); });
    let down = null, moved = 0;
    el.addEventListener('pointerdown', (ev) => {
      down = { x: ev.clientX, y: ev.clientY }; moved = 0;
      if (ev.pointerType !== 'mouse') {
        const r = el.getBoundingClientRect();
        this.pointer.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
        this.pointer.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
      }
    });
    el.addEventListener('pointermove', (ev) => { if (down) moved = Math.max(moved, Math.hypot(ev.clientX - down.x, ev.clientY - down.y)); });
    el.addEventListener('pointerup', (ev) => {
      if (down && moved < 6 && !this.walking && this.interactive) {
        if (ev.pointerType !== 'mouse') this._pick();
        if (this.hover) this._activate(this.hover);
        else this.clearSelection();
        if (ev.pointerType !== 'mouse') this._setHover(null);
      }
      down = null;
    });
    el.addEventListener('dblclick', () => {
      if (this.walking || !this.hover || !this.interactive) return;
      const t = this.hover.tower;
      if (t && t.type === 'project') this.h.onOpen(t.item.key);
    });
    this.host.addEventListener('wheel', (e) => {
      if (this.walking || this.full || e.ctrlKey || e.metaKey || !this.interactive) { if (!this.interactive) e.stopPropagation(); return; }   /* full screen: nothing else to scroll, so the wheel zooms */
      e.stopPropagation();
      this.hint.classList.add('on');
      clearTimeout(this._hintT);
      this._hintT = setTimeout(() => this.hint.classList.remove('on'), 1500);
    }, { capture: true, passive: true });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.host.isConnected || !this.interactive) return;
      if (this.walking) { this.exitWalk(); return; }
      if (this.tour || this.ride) { this.stopTour(); return; }
      const tag = (e.target && e.target.tagName) || '';
      if (/INPUT|TEXTAREA|SELECT/.test(tag) || document.querySelector('dialog[open]')) return;
      if (this.selected || this.hoodSel) this.clearSelection();
      else this.up();
    });
    new ResizeObserver(() => this._resize()).observe(this.host);
    this._io = new IntersectionObserver((es) => { es.forEach((e) => { this.onScreen = e.isIntersecting; this._sync(); }); }, { rootMargin: '80px' });
    this._io.observe(this.host);
    document.addEventListener('visibilitychange', () => this._sync());
    this.onScreen = true;
    this._sync();
  }

  setFull(on) { this.full = !!on; }
  setInset(frac) { this.inset = frac || 0; this._applyInset(); }
  /* A preview (the Discover card) only watches: no picking, no dragging, no labels but the districts'. */
  setInteractive(on) {
    this.interactive = !!on;
    this.controls.enabled = this.interactive && !this.ride && !this.walking;
    this.renderer.domElement.style.pointerEvents = this.interactive ? '' : 'none';
    if (!on) { this._setHover(null); this.hasPointer = false; }
    this._shown = null;
    this.labels.forEach((o) => { o.userData.a = -1; });
  }
  _applyInset() {
    if (this.inset && this._w && this._h) this.camera.setViewOffset(this._w, this._h, 0, Math.round(this._h * this.inset * 0.66), this._w, this._h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }
  attach() {
    this._io.disconnect(); this._io.observe(this.host);
    this._resize(true); this._sync();
  }

  _activate(h) {
    const t = h.tower, ref = h.ref;
    if (ref) {
      if (ref.type === 'hood') return this.selectHood(ref.id);
      if (ref.type === 'site') return this.h.onOpenSite(ref.id);
      if (ref.type === 'flags') return ref.spot ? this.select(ref.spot.t.item.key) : null;
      if (ref.type === 'people' || ref.type === 'birds' || ref.type === 'boats') return t ? this.select(t.item.key) : null;
      if (ref.type === 'file' && ref.file) return this._selectFile(ref.file);
      if (ref.main) return this.select(ref.main.item.key);
      return null;
    }
    if (!t) return null;
    if (this.level.kind === 'estate') return this.select((t.main || t).item.key);
    if (t.district.target && !t.inside) return this.go(t.district.target);
    return this._selectFile(t.item, t);
  }
  _setHover(h) {
    const prev = this.hover;
    if (prev && h && prev.tower === h.tower && prev.ref === h.ref && prev.inst === h.inst && prev.file === h.file) { this._moveTip(); return; }
    if (prev && prev.tower && prev.tower !== this.selected) { prev.tower.litTarget = 0; prev.tower.liftTarget = 0; }
    this.hover = h;
    this._shown = null;
    if (h && h.tower) { if (h.tower !== this.selected) h.tower.litTarget = 1; h.tower.liftTarget = 1; }
    this.renderer.domElement.style.cursor = h ? 'pointer' : 'grab';
    this._previewPick();
    if (!h) { this.tip.classList.remove('on'); return; }
    const t = h.tower, ref = h.ref, file = h.file;
    let kind = '', title = '', text = '';
    if (ref && ref.type === 'flags') { if (ref.spot) { kind = 'Flag'; title = ref.spot.w; text = ref.spot.t.item.name + ' is built with ' + ref.spot.w + ', like other projects here.'; } }
    else if (ref && ref.type === 'people') { const w = ref.walkers[h.inst]; if (w) { kind = 'A recent change'; title = w.t.item.name; text = 'Each person is a change made in the last 30 days. ' + w.t.item.recent + (w.t.item.recent === 1 ? ' change' : ' changes') + ' here.'; } }
    else if (ref && ref.type === 'birds') { const b = ref.flock[h.inst]; if (b) { kind = 'Open issues'; title = b.t.item.name; text = b.t.item.issues + (b.t.item.issues === 1 ? ' issue or pull request is' : ' issues or pull requests are') + ' open. Each bird is one.'; } }
    else if (ref && ref.type === 'boats') { const tr = ref.trips[h.inst]; if (tr) { kind = 'Ferry to a live site'; title = tr.t.item.name; text = 'It runs at ' + tr.o.name + '.'; } }
    else if (ref && ref.type === 'town') {
      /* the part's own note ("Brazier: something to fix (...)"), else the project itself */
      const n = ref.note, line = Array.isArray(n) ? n[1] : n, cut = line ? line.indexOf(': ') : -1;
      title = t.item.name;
      if (line && cut > 0 && cut < 70) { kind = line.slice(0, cut); text = line.slice(cut + 2); text = text.charAt(0).toUpperCase() + text.slice(1); }
      else if (line) { kind = Array.isArray(n) ? n[0] : ''; text = line; }
      else { kind = t.retired ? 'Retired: no longer in use' : (t.item.kindLabel || 'Project') + (t.item.demo ? ' · demo to try' : ''); text = t.item.tagline || ''; }
    }
    else if (ref) { kind = ref.kindLabel || ''; title = ref.title || ''; text = ref.text || ''; }
    else if (file) { kind = fileTypeLabel(file.file.p) + ' file · ' + fmtBytes(file.file.s); title = t.item.name; text = file.file.p; }
    else if (t && t.type === 'project') { kind = t.item.retired ? 'Retired: no longer in use' : (t.item.kindLabel || 'Project') + (t.item.demo ? ' · demo to try' : ''); title = t.item.name; text = t.item.tagline || ''; }
    else if (t && t.F) { kind = t.F.label + ' · ' + fmtBytes(t.item.size); title = t.item.name; text = t.F.notes[0] + '. Choose it to see why it looks like this.'; }
    else if (t) { kind = fileTypeLabel(t.item.path) + ' · ' + fmtBytes(t.item.size); title = t.item.name; text = t.item.path; }
    this.tip.textContent = '';
    const em = document.createElement('em'), b = document.createElement('b'), p = document.createElement('span');
    em.textContent = kind; b.textContent = title; p.textContent = text;
    this.tip.append(em, b, p);
    this.tip.classList.add('on');
    this._moveTip();
  }
  _moveTip() {
    const ev = this.lastEv;
    if (!ev) return;
    const w = this.tip.offsetWidth, x = ev.clientX + 16 + w > innerWidth - 8 ? ev.clientX - w - 14 : ev.clientX + 16;
    this.tip.style.left = Math.max(8, x) + 'px';
    this.tip.style.top = Math.max(8, ev.clientY + 16) + 'px';
  }
  _pick() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const meshes = [];
    this.batches.forEach((b) => meshes.push(b.mesh));
    this.pickables.forEach((m) => { if (m.visible && m.parent) meshes.push(m); });
    if (this.town && this.town.world.parent) this.town.pickables.forEach((m) => meshes.push(m));
    const hit = this.raycaster.intersectObjects(meshes, false)[0];
    if (!hit) { this._setHover(null); return; }
    const tw = hit.object.userData.town;
    if (tw) {
      const t = this.townByName && this.townByName.get(tw.plot);
      if (!t || t.sinkTarget) { this._setHover(null); return; }
      this._setHover({ tower: t, ref: { type: 'town', main: t, note: tw.note, car: !!tw.car }, inst: tw.note });
      return;
    }
    const ref = hit.object.userData.ref;
    if (ref) {
      if (ref.type === 'flags') { const spot = ref.spots[hit.instanceId]; this._setHover({ tower: spot ? spot.t : null, ref: { type: 'flags', spot }, inst: hit.instanceId }); return; }
      if (ref.type === 'people' || ref.type === 'birds' || ref.type === 'boats') {
        const e = (ref.walkers || ref.flock || ref.trips)[hit.instanceId];
        this._setHover({ tower: e ? e.t : null, ref, inst: hit.instanceId });
        return;
      }
      this._setHover({ tower: ref.main || null, ref });
      return;
    }
    let batch = null;
    this.batches.forEach((b) => { if (b.mesh === hit.object) batch = b; });
    let t = batch && batch.towers[hit.instanceId];
    if (t && t.of) t = t.of;
    if (!t || t.sinkTarget) { this._setHover(null); return; }
    this._setHover(t.main ? { tower: t.main, file: t } : { tower: t });
  }

  /* ================= the bot's anchor ================= */
  /* Where the bot (drawn by the page, over the canvas) should be: over the selected thing, or on the
     line's car. Sent in stage pixels whenever it moves. */
  _anchorKind(out) {
    if (this.level.kind === 'estate' && this.bot3) { out.copy(this.bot3.position); return '3d'; }   /* he is in the world here */
    if (this.walking || !this.interactive) return null;
    if (this.focusAt) { out.copy(this.focusAt); return 'focus'; }
    if (this.selected) { const t = this.selected; out.set(t.x, BASE + (t.curH || t.h) + 2.4, t.z); return 'focus'; }
    if (this.hoodSel) { const d = this.districts.find((x) => x.hood && x.hood.id === this.hoodSel); if (d && d.label_) { out.copy(d.label_.position); return 'focus'; } }
    return null;
  }
  _emitAnchor() {
    const kind = this._anchorKind(this._av);
    let msg = null;
    if (kind && this._w) {
      const v = this._av.clone().project(this.camera);
      msg = { kind, x: (v.x + 1) / 2 * this._w, y: (1 - v.y) / 2 * this._h, front: v.z < 1, flying: !!this.flight, ride: !!this.ride };
    }
    const a = this._lastAnchor;
    if (!msg && !a) return;
    if (msg && a && msg.kind === '3d' && a.kind === '3d') return;               /* the page only needs to know once */
    if (msg && a && a.kind === msg.kind && Math.abs(a.x - msg.x) < 0.4 && Math.abs(a.y - msg.y) < 0.4 && a.flying === msg.flying && a.ride === msg.ride) return;
    this._lastAnchor = msg;
    this.h.onAnchor(msg);
  }

  /* ================= loop ================= */
  _resize(force) {
    const r = this.host.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (!force && w === this._w && h === this._h) return;
    this._w = w; this._h = h;
    this.renderer.setSize(w, h, false);
    this.labelRenderer.setSize(w, h);
    this.camera.aspect = w / h;
    this._applyInset();
    if (!this.userMoved && !this.walking && !this.ride) this.resetView(true);
  }
  _sync() {
    const want = this.onScreen && document.visibilityState === 'visible' && this.host.isConnected;
    if (want && !this.running) { this.running = true; this._last = performance.now(); this._loop(); }
    else if (!want && this.running) {
      this.running = false;
      this.tip.classList.remove('on');
      if (this.walking && !this.host.isConnected) this.exitWalk(true);
    }
  }
  _writeBatches(now, dt) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
    const kLift = 1 - Math.exp(-dt / 0.14), kLit = 1 - Math.exp(-dt / 0.17);
    this.batches.forEach((b) => {
      let animating = false, colours = false, lit = false;
      for (let i = 0; i < b.n; i++) {
        const t = b.towers[i];
        if (!t) continue;
        if (t.of) { t.sinkTarget = t.of.sinkTarget; t.sinkAt = t.of.sinkAt; t.litTarget = t.of.litTarget; }
        /* the cap eases to violet and back, about 0.6 s; the building lifts 5% under the pointer */
        const nl = t.lit + (t.litTarget - t.lit) * kLit;
        if (Math.abs(nl - t.lit) > 0.0005) { t.lit = nl; lit = true; } else if (t.lit !== t.litTarget && Math.abs(t.lit - t.litTarget) < 0.001) { t.lit = t.litTarget; lit = true; }
        b.lit[i] = t.lit;
        const nf = t.lift + (t.liftTarget - t.lift) * kLift;
        if (Math.abs(nf - t.lift) > 0.0005) { t.lift = nf; animating = true; }
        if (t.sink !== t.sinkTarget && now >= (t.sinkAt || 0)) {
          t.sink = REDUCED.matches ? t.sinkTarget : clamp(t.sink + Math.sign(t.sinkTarget - t.sink) * dt / 0.7, 0, 1);
          t.sinkE = t.sinkTarget ? settle(t.sink) : 1 - settle(1 - t.sink);
          animating = true; colours = true;
          if (t.extras) t.extras.forEach((o) => { o.visible = t.sink < 0.5; });
        }
        if (!b.dirty && !b.animating && !animating) continue;
        const intro = REDUCED.matches ? 1 : clamp((now - (t.t0 != null ? t.t0 : t.district.t0) - (t.jitter || 0)) / 1100, 0, 1);
        if (intro < 1) animating = true;
        const stg = clamp(intro * 1.6 - t.order * 0.4, 0, 1);
        const e = settle(stg);
        const hh = t.h * e * (1 + 0.05 * t.lift) * (1 - 0.58 * t.sinkE);
        t.curH = Math.max(0.03, hh);
        p.set(t.x, BASE, t.z);
        sc.set(t.w, t.curH, t.dd);
        q.setFromAxisAngle(YAXIS, t.rot || 0);
        m.compose(p, q, sc);
        b.mesh.setMatrixAt(i, m);
        if (t.roof) { t.roof.position.y = BASE + t.curH; const s = Math.max(0.001, backOut(clamp((e - 0.8) / 0.2, 0, 1))); if (Math.abs(t.roof.scale.x - s) > 0.0005) t.roof.scale.setScalar(s); }
        if (colours && !b.toneBatch) b.mesh.setColorAt(i, this._towerColour(t, col));
      }
      if (lit) b.litAttr.needsUpdate = true;
      if (!b.dirty && !b.animating && !animating) return;
      b.mesh.count = b.n;
      b.mesh.instanceMatrix.needsUpdate = true;
      if (b.mesh.instanceColor) b.mesh.instanceColor.needsUpdate = true;
      b.mesh.boundingSphere = null;              /* picking tests against it: work it out again once the buildings move */
      b.dirty = false; b.animating = animating;
    });
  }
  _loop() {
    if (!this.running) return;
    requestAnimationFrame(() => this._loop());
    const now = performance.now();
    const dt = Math.min(0.05, (now - (this._last || now)) / 1000);
    this.frame++;
    if (this.fade) {
      const k = clamp((now - this.fade.t0) / 250, 0, 1);
      this.P = k >= 1 ? this.fade.to : lerpPalette(this.fade.from, this.fade.to, (0.5 - 0.5 * Math.cos(k * Math.PI)));
      this._paint();
      if (k >= 1) this.fade = null;
    }
    if (this.walking) this._stepWalk(dt);
    else if (this.flight) {
      const f = this.flight, t = Math.min(1, (now - f.t0) / f.ms), e = f.ease(t);
      this.controls.target.lerpVectors(f.fromT, f.toT, e);
      this.camera.position.lerpVectors(f.fromP, f.toP, e);
      if (t >= 1) this.flight = null;
    } else if (!this.userMoved && !REDUCED.matches && !this.selected && !this.hoodSel && !this.ride && !this.focusAt) {
      /* idle: an almost still drift, a few degrees over about 18 s, eased in and out */
      const w = (Math.PI * 2) / 18000, a = 0.05 * (Math.sin(now * w) - Math.sin((now - dt * 1000) * w));
      const off = this.camera.position.clone().sub(this.controls.target);
      off.applyAxisAngle(YAXIS, a);
      this.camera.position.copy(this.controls.target).add(off);
    }
    this._last = now;
    if (!this.walking) {
      const tg = this.controls.target, lim = this.plate * 0.82, d = Math.hypot(tg.x, tg.z);
      if (d > lim) { tg.x *= lim / d; tg.z *= lim / d; }
      if (!this.ride) this.controls.update();
      /* the lowest view is street level: never under the table */
      if (tg.y < 0) tg.y = 0;
      const floor = this._eye();
      if (this.camera.position.y < floor) this.camera.position.y = floor;
    }
    for (let i = this.later.length - 1; i >= 0; i--) if (now >= this.later[i].at) { const j = this.later.splice(i, 1)[0]; j.fn(); }
    this._writeBatches(now, dt);
    if (!REDUCED.matches) {
      this.uniforms.uTime.value = now / 1000;
      this.swings.forEach((s) => { s.o.rotation.y = s.base + Math.sin(now * 0.00022 + s.ph) * 0.4; });   /* a crane's jib swings slowly, back and forth */
    }
    this._stepTown(now, dt);
    this._stepLine(now);
    this._stepBot(now, dt);
    for (let i = this.anims.length - 1; i >= 0; i--) {
      const a = this.anims[i], k = clamp((now - a.t0) / 550, 0, 1);
      if (k <= 0) continue;
      a.o.scale.copy(a.o.userData.full).multiplyScalar(Math.max(0.001, backOut(k)));
      if (k >= 1) { a.o.scale.copy(a.o.userData.full); this.anims.splice(i, 1); }
    }
    const rt = (this.selected || this.tourRing) ? this.ringTarget : 0;
    this.ringA += (rt - this.ringA) * (REDUCED.matches ? 1 : 1 - Math.exp(-dt / 0.2));
    this.ringMat.opacity = 0.28 * this.ringA; this.dashMat.opacity = 0.3 * this.ringA;
    if (this.tour && !this.tour.paused && !this.flight && now - this.tour.t0 > 7000) this.tourStep(1);
    if (this.hasPointer && !this.flight && !this.walking && this.frame % 2 === 0) this._pick();
    else if (this.hover && this.hasPointer) this._moveTip();
    this._stepPreview(now, dt);
    this._updateLabels();
    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);
    if (this.prevObj.visible) this.prev.el.style.zIndex = '100000';
    this._emitAnchor();
  }

  _clear() {
    if (this.tour || this.ride) { this.tour = null; this.ride = null; this.tourRing = false; this.controls.enabled = this.interactive; this.h.onTour(null); }
    this.gen++;
    this.jobs = [];
    this._propFiles = 0;
    this._clearLinks();
    if (this.town && this.town.world.parent) this.town.world.parent.remove(this.town.world);   /* kept for when you come back out */
    this.townByName = null; this.hoodHint = new Set(); this.keyHint = new Set();
    this.batches.forEach((b) => { this.rig.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh.dispose(); });
    this.batches.clear();
    if (this.ground) { this.rig.remove(this.ground); this.ground.geometry.dispose(); this.ground = null; }
    if (this.groundEdge) { this.rig.remove(this.groundEdge); this.groundEdge.geometry.dispose(); this.groundEdge = null; }
    if (this.treeMesh) { this.rig.remove(this.treeMesh); this.treeMesh.dispose(); this.treeMesh = null; }
    this.props.traverse((o) => {
      if (!o.isMesh && !o.isLineSegments && !o.isLine) return;
      if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose();
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
        if (!m || m.userData.keep || m === this.edgeMat || m === this.routeMat) return;
        if (m.map) m.map.dispose();
        if (m.bumpMap) m.bumpMap.dispose();
        m.dispose();
      });
    });
    this.rig.remove(this.props);
    this.props = new THREE.Group();
    this.rig.add(this.props);
    this.labels.forEach((o) => { this.rig.remove(o); if (o.element.parentNode) o.element.remove(); });
    this.painters = this.painters.filter((p) => p.keep);
    this.districts = []; this.towers = []; this.labels = []; this.pickables = []; this.anims = []; this.swings = []; this.later = []; this.movers = []; this.roofs = [];
    this.cable = null; this.trail = null; this.bot3 = null; this.swim = null; this.botMode = 'line'; this.botWant = ''; this.botTo = null; this.botLook = null;
    this.selected = null; this.hoodSel = null; this.hover = null; this._shown = null; this.focusAt = null;
    this.prev.t = null; this.prev.a = 0;
    this.ringTarget = 0; this.ringA = 0;
    this.tip.classList.remove('on');
  }
}

/* Returns null when the browser cannot draw WebGL; the page then points to the Map. */
export function mountCity(host, handlers) {
  try {
    const p = document.createElement('canvas');
    if (!(p.getContext('webgl2') || p.getContext('webgl'))) return null;
  } catch (e) { return null; }
  try { return new City(host, handlers); }
  catch (e) { console.warn('The City could not start:', e); return null; }
}
