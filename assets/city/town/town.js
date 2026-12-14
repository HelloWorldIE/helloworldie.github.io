/* ==========================================================================
   HelloWorld hub: the town, the City's whole-account level (Bryan, 2026-12-14: "go ahead and rebuild
   our github city scape").

   Every project is a plot on one long loop of road, in districts by stage, idea to live. Its building
   is generated from what its files say (procedural.js), and round it stand the same few things for
   every project, each in its own numbers: its people (its stack), its grounds (history and size), its
   state (live, in progress, paused, retired) and what needs care. Nothing is decoration: every object
   stands for something in a project, and the key says what (KEY below).

   People and props are the City kit (kit/, made by bin/hw-citykit from ithappy studios' free packs:
   merged, cut down, textures baked to vertex colours). Built here, drawn and driven by hwc-city.js,
   which owns the renderer, the camera, the labels, the bot and every interaction. This module never
   touches the page, the token or GitHub: the facts come in as `repos` (city-facts.js, read in the
   viewer's browser with their own access).
   ========================================================================== */
import * as THREE from '../../vendor/three/three.module.min.js';
import { GLTFLoader } from '../../vendor/three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from '../../vendor/three/addons/utils/SkeletonUtils.js';
import { design, build, preview, FORM_KEY, FORM_TEXT, BLOCK_TEXT, PLAN_TEXT, hash32, rng, HOOKS } from './procedural.js?v=1';

export { HOOKS, FORM_KEY, FORM_TEXT };
export const ICONS = Object.create(null);   /* each project's icon address, once the hub has read it (for the key's picture) */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const VIEW_DIR = new THREE.Vector3(-0.486, 0.53, 0.695).normalize();

/* ---------- the kit: loaded once for the session, shared by every town ---------- */
const KIT_BASE = new URL('./kit/', import.meta.url).href;
let KIT = null;
const loader = new GLTFLoader();
const kitFiles = new Map(), cache = new Map();
const bytes = { files: Object.create(null), total: 0 };   /* what the kit's files have loaded so far, for the loading screen */
let onBytes = null;
function kitJson() {
  if (!KIT) KIT = fetch(KIT_BASE + 'kit.json').then(r => { if (!r.ok) throw new Error('The City kit did not load (' + r.status + ')'); return r.json(); });
  return KIT;
}
function kitFile(kit, file) {
  if (!kitFiles.has(file)) {
    kitFiles.set(file, loader.loadAsync(KIT_BASE + file, (e) => {
      bytes.files[file] = e.loaded; if (onBytes) onBytes();
    }).then(g => { bytes.files[file] = kit.files[file] || bytes.files[file]; if (onBytes) onBytes(); return g; }));
  }
  return kitFiles.get(file);
}
/* A model from the kit, in the shape a loaded file has ({ scene, animations }). A static model is a
   top-level node of its file, a rig is a whole file, and an outfit part is one mesh of the creative rig. */
async function kitModel(key) {
  const kit = await kitJson(), m = kit.models[key];
  if (!m) return null;
  const g = await kitFile(kit, m.file);
  if ('node' in m) return { scene: g.scene.children[m.node], animations: [] };
  if (!m.part) return { scene: g.scene, animations: g.animations };
  const scene = SkeletonUtils.clone(g.scene), rig = Object.values(kit.models).find(x => x.rig && x.file === m.file);
  rig.parts.filter(n => n !== m.part).forEach(n => { const o = scene.getObjectByName(n); if (o) o.removeFromParent(); });
  return { scene, animations: [] };
}
function gltf(key) {
  if (!cache.has(key)) {
    cache.set(key, kitModel(key).then(g => {
      if (!g) { console.warn('City: no model', key); return null; }
      g.skinned = false;
      g.scene.traverse(o => {
        if (o.isSkinnedMesh) g.skinned = true;
        if (!o.isMesh) return;
        if (o.geometry) o.geometry.userData.shared = true;          /* shared by every copy: a town never disposes it */
        [].concat(o.material).forEach(m => {
          if (!m || m.userData.matte) return; m.userData.matte = true; m.userData.shared = true;   /* the brand's finish: matte, no shine, no glow */
          if ('roughness' in m) { m.roughness = Math.max(m.roughness ?? 1, 0.85); m.metalness = 0; }
          if (m.emissive) m.emissive.set(0); m.envMapIntensity = 0;
        });
      });
      return g;
    }).catch(e => { console.warn('City: a model failed', key, e); return null; }));
  }
  return cache.get(key);
}
const findClip = (clips, name) => clips.find(c => c.name === name) || clips.find(c => c.name.startsWith(name)) || null;
/* Keep walks in place: the town moves the person, not the clip. */
const inPlace = new WeakSet();
function stripRootMotion(clip) {
  if (inPlace.has(clip)) return clip; inPlace.add(clip);
  clip.tracks.forEach(t => {
    if (!t.name.endsWith('.position') || !/hips|pelvis|root/i.test(t.name)) return;
    const v = t.values; for (let i = 0; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; }
  });
  return clip;
}

/* ---------- colour: the kit's colours softened towards the brand, and dead wood ---------- */
/* The packs' own colours are loud; the brand is soft. The kit has a third of the grey baked in already
   (hwSoft 'baked'); what is left is a small mix towards paper (or void), which follows the theme. */
const SOFT = { to: { value: new THREE.Color('#f7f6fb') }, grey: { value: 0.34 }, mix: { value: 0.16 } };
const BAKED = { value: 0 };
const DEAD = { to: { value: new THREE.Vector3(0.66, 0.5, 0.3) }, grey: { value: 1 }, mix: { value: 0.75 } };
function soften(root, themed) {
  root.traverse(o => {
    if (!o.isMesh || o.material === undefined) return;
    [].concat(o.material).forEach(m => {
      if (!m || m.userData.soft || !m.isMeshStandardMaterial || themed.has(m) || (m.vertexColors && m.userData.hwSoft !== 'baked')) return;
      m.userData.soft = true;
      const grey = m.userData.hwSoft === 'baked' ? BAKED : SOFT.grey;
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, { softTo: SOFT.to, softGrey: grey, softMix: SOFT.mix });
        sh.fragmentShader = 'uniform vec3 softTo; uniform float softGrey; uniform float softMix;\n' + sh.fragmentShader.replace('#include <dithering_fragment>',
          '#include <dithering_fragment>\n  { vec3 c = gl_FragColor.rgb; float l = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(c, vec3(l), softGrey); gl_FragColor.rgb = mix(c, softTo, softMix); }');
      };
      m.customProgramCacheKey = () => 'hw-soft' + (grey === BAKED ? '-b' : ''); m.needsUpdate = true;
    });
  });
}
function deaden(obj) {   /* the colour drained out and pulled towards dry brown, in the shader, so even green dies back */
  obj.traverse(o => { if (!o.isMesh) return;
    o.material = [].concat(o.material).map(m => { const n = m.clone(); n.userData.soft = true; n.userData.shared = false;
      n.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { deadTo: DEAD.to, deadGrey: DEAD.grey, deadMix: DEAD.mix });
        sh.fragmentShader = 'uniform vec3 deadTo; uniform float deadGrey; uniform float deadMix;\n' + sh.fragmentShader.replace('#include <dithering_fragment>',
          '#include <dithering_fragment>\n  { vec3 c = gl_FragColor.rgb; float l = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(c, vec3(l), deadGrey); gl_FragColor.rgb = mix(c, deadTo * (0.7 + l), deadMix); }'); };
      n.customProgramCacheKey = () => 'hw-dead'; return n; });
    if (o.material.length === 1) o.material = o.material[0]; });
}
function zombify(obj) {   /* green skin, grimy clothes, on its own copies of the materials */
  obj.traverse(o => { if (!o.isMesh) return; const skin = /Body|Face|emotion|basemesh/i.test(o.name);
    o.material = [].concat(o.material).map(m => { if (/Glass/i.test(m.name)) return m; const n = m.clone(); n.userData.shared = false; n.color = new THREE.Color(skin ? '#7fd67a' : '#b3a487'); return n; });
    if (o.material.length === 1) o.material = o.material[0]; });
}

/* ---------- the plan's vocabulary ---------- */
export const STAGE = {
  explore: { label: 'Explore: the grove' },
  build:   { label: 'Build: the works yard' },
  ship:    { label: 'Ship: downtown' },
  run:     { label: 'Run: base camp' },
};
export const ORDER = ['explore', 'build', 'ship', 'run'];
const SPECIES = { explore: 'Primrose', build: 'SpiderPlant', ship: 'Geranium', run: 'DwarfChin', games: 'ChristmassCactus' };
/* who stands at the door: the outfit for each stack, from the creative rig's parts, or a whole rig */
const C = (n) => 'Creative_Characters_Free/' + n;
const OUTFIT = {
  res_plain: [C('Body_010'), C('Male_emotion_usual_001'), C('Hairstyle_male_012'), C('T-Shirt_009'), C('Shorts_003'), C('Socks_008'), C('Shoe_Sneakers_009')],
  res_framework: [C('Body_010'), C('Male_emotion_happy_002'), C('Hairstyle_male_010'), C('Outwear_036'), C('Headphones_002'), C('Pants_014'), C('Shoe_Sneakers_009'), C('Glasses_004')],
  res_node: ['Casino_Free/1_Cashier'],
  res_wordpress: ['Casino_Free/36'],
  res_python: ['Apocalypse_Free/Adult_Woodcutter'],
  res_ruby_docs: [C('Body_010'), C('Male_emotion_usual_001'), C('Hairstyle_male_012'), C('Outwear_029'), C('Glasses_006'), C('Moustache_002'), C('Pants_010'), C('Shoe_Slippers_005')],
  res_3d: [C('Creative_Character_free')],
  res_device: [C('Body_010'), C('Male_emotion_usual_001'), C('Hat_057'), C('T-Shirt_009'), C('Gloves_014'), C('Pants_010'), C('Shoe_Sneakers_009')],
};
export const RESIDENT = {
  plain: { pick: 'res_plain', text: 'T-shirt and shorts: plain HTML, CSS and JavaScript', cycle: [['Idle_Relaxed', 5], ['Idle_Look_Around', 4]] },
  framework: { pick: 'res_framework', text: 'Hoodie and headphones: a JavaScript framework app', cycle: [['Idle_Relaxed', 4], ['Idle_Breathing', 4]] },
  framework_ts: { pick: 'res_framework', text: 'Hoodie, headphones and glasses: a framework app in TypeScript', cycle: [['Idle_Relaxed', 4], ['Idle_Look_Around', 4]] },
  node: { pick: 'res_node', text: 'The cashier: a Node server (Express or Fastify)', cycle: [['Adult_TalkGestureActive', 5], ['Adult_TalkGestureListen', 4]] },
  wordpress: { pick: 'res_wordpress', text: 'The gentleman in the purple suit: WordPress and PHP', cycle: [['Adult_TalkGestureListen', 5], ['Adult_Happy', 3]] },
  python: { pick: 'res_python', text: 'The woodcutter: Python', cycle: [['Adult_IdleLookAround', 5], ['Adult_Idle_Breathing', 4]] },
  ruby_docs: { pick: 'res_ruby_docs', text: 'The professor: a Ruby docs site', cycle: [['Idle_Relaxed', 5], ['Idle_Look_Around', 4]] },
  '3d': { pick: 'res_3d', text: 'The mascot in the mouse costume: three.js or A-Frame', cycle: [['Idle_Relaxed', 3], ['Jump_Start', 0.7], ['Jump_Loop', 0.2], ['Jump_End', 1.0], ['Idle_Look_Around', 3]] },
  device: { pick: 'res_device', text: 'The rider in a helmet and gloves: watch, phone or native code', cycle: [['Idle_Relaxed', 4], ['Idle_Look_Around', 4]] },
};
const SAD = { plain: ['Idle_Breathing', 6], framework: ['Idle_Breathing', 6], framework_ts: ['Idle_Breathing', 6], ruby_docs: ['Idle_Breathing', 6], device: ['Idle_Breathing', 6], '3d': ['Idle_Breathing', 6], node: ['Adult_Sad', 6], wordpress: ['Adult_Sad', 6], python: ['Adult_Idle_Breathing', 6] };
export const BIN = { '.pyc': ['Cartoon_City_Free/Trash_05', 'green bin: Python caches committed'], '.DS_Store': ['Cartoon_City_Free/Trash_04', 'blue bin: system files committed'], '.zip': ['Cartoon_City_Free/Trash_03', 'red bin: archives committed'] };
export const CAR = { vercel: ['Cartoon_City_Free/Futuristic_Car_1', 'Vercel'], pages: ['Cartoon_City_Free/Van', 'GitHub Pages'], own: ['Cartoon_City_Free/Car_19', 'its own server'] };
const K = 1.35, PH = 2.8, ZOMBIE_IN = 3.9;   /* K: props larger than life, PH: people's height, so both read from above; ZOMBIE_IN: how far in from the lot's edge the zombies walk */
const ROADH = 5.5, PAVE = 2.4, SPOKEH = 3.6, LANEH = 2.6, GAP = 16;
export const LINE_Y = 22;   /* the bot's line, over the ring road */

/* ---------- its grounds: the same few objects for every project, in its own numbers, each from its own data.
   Nothing here is decoration (Bryan, 2026-12-13). ---------- */
const TREE = { explore: ['Fantasy_Free/tree_001'], build: ['Fantasy_Free/fir_001'], ship: ['Cartoon_City_Free/Palm_03'],   /* one kind of tree for each district */
  run: ['Apocalypse_Free/Pine_01'], games: ['Fantasy_Free/tree_001'], retired: ['Apocalypse_Free/Pine_01'] };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = (ym) => { const [y, m] = ym.split('-'); return `${MONTHS[+m - 1]} ${y}`; };
const n_ = (n, one, many = one + 's') => `${n.toLocaleString('en-IE')} ${n === 1 ? one : many}`;
export function grounds(r) {
  const d = r.deep || {}, out = [], H = 'Its history', G = 'Its grounds';
  const months = (d.months || []).slice(-10), retiredK = r.status === 'retired' ? 'retired' : r.category === 'games' ? 'games' : r.stage;
  if (months.length) {           /* an orchard: a tree for each month someone worked on it, taller for more commits that month */
    const sp = TREE[retiredK] || TREE.build;
    const dead = r.status === 'retired';
    months.forEach(([ym, c], i) => out.push({ key: sp[0], rad: 1.9, h: Math.min(13, 4.2 + Math.log2(1 + c) * 1.35), sec: H, first: i === 0, dead,
      note: `${months.length === 1 ? 'A tree' : `An orchard of ${months.length} trees`}, one for each month someone worked on it, taller for more commits: ${months.map(([m, k]) => `${monthName(m)} (${k})`).join(', ')}${dead ? `. ${months.length === 1 ? 'It has' : 'They have'} died back: retired` : ''}` }));
  }
  if (d.people) for (let i = 0; i < Math.min(4, d.people); i++) out.push({ key: 'Cartoon_City_Free/Bush_06', rad: 1.0, h: 1.6, sec: H, first: i === 0, dead: r.status === 'retired',
    note: `${d.people === 1 ? 'A bush' : n_(d.people, 'bush', 'bushes')}, one for each person who has committed to it${d.people > 4 ? ' (up to four)' : ''}${r.status === 'retired' ? `, ${d.people === 1 ? 'dead' : 'all dead'}: retired` : ''}` });
  const loc = Object.values(d.loc || {}).reduce((a, b) => a + b, 0);
  if (loc) out.push({ key: 'Fantasy_Free/log_001', rad: 1.7, h: 0.9, stack: Math.min(6, Math.ceil(loc / 5000)), sec: G, first: true,
    note: `A woodpile of ${n_(Math.min(6, Math.ceil(loc / 5000)), 'log')}: ${n_(loc, 'line')} of code (a log for every 5,000${loc > 30000 ? ', up to six' : ''})` });
  const mb = (r.bytes || 0) / 1e6, rocks = Math.min(5, Math.floor(mb / 20));
  for (let i = 0; i < rocks; i++) out.push({ key: 'Inferno_World_Free/RockBig_003', rad: 1.6, h: 2.4, sec: G, first: i === 0,
    note: `${rocks === 1 ? 'A boulder' : n_(rocks, 'boulder')}: it weighs ${Math.round(mb)} MB on disk (a boulder for every 20 MB${mb >= 120 ? ', up to five' : ''})` });
  const data = (d.kinds || {}).data || 0;
  if (data) out.push({ key: 'Fantasy_Free/box_001', rad: 1.3, h: 1.1, stack: Math.min(5, Math.ceil(data / 10)), sec: G, first: true,
    note: `${Math.ceil(data / 10) === 1 ? 'A box' : `A stack of ${n_(Math.min(5, Math.ceil(data / 10)), 'box', 'boxes')}`}: ${n_(data, 'data file')} (JSON, YAML, SQL and the like; a box for every ten${data > 50 ? ', up to five' : ''})` });
  const fetches = (d.code || {}).fetch || 0;
  if (fetches) out.push({ key: 'Fantasy_Free/cart_001', rad: 1.6, h: 1.6, sec: G, first: true, note: `A handcart: its code fetches from other servers (${n_(fetches, 'fetch call')} in its code)` });
  if (r.status === 'retired') {   /* what a dead project leaves on its lot */
    const nd = r.deps || 0;
    const ng = Math.min(8, nd);
    if (ng) out.push({ grave: ng, rad: ng > 4 ? 3.3 : ng > 2 ? 2.9 : 1.9, sec: G, first: true,
      note: `A graveyard: ${nd === 1 ? 'a headstone for the one dependency' : `a headstone for each of the ${nd} dependencies`} it left behind${nd > 8 ? ' (up to eight)' : ''}${(r.depnames || []).length ? `: ${r.depnames.slice(0, 8).join(', ')}${r.depnames.length > 8 ? ' and others' : ''}` : ''}` });
    if (/^(web-app|website)$/.test(r.kind || '')) out.push({ key: 'Apocalypse_Free/Apocalypse_Car', rad: 2.7, h: 1.9, fit: 5, sec: G, first: true,
      note: `A wrecked car: it was made to run on the web (a ${r.kind === 'website' ? 'website' : 'web app'}) and runs nowhere now. Cars on the road are the live ones` });
  }
  const month = d.month || 0, lamps = Math.min(4, Math.ceil(month / 50));
  if (lamps && r.status !== 'retired') for (let i = 0; i < lamps; i++) out.push({ key: 'Cartoon_City_Free/Spotlight_02', lamp: true, h: 6.5, sec: G, first: i === 0,
    note: `${lamps === 1 ? 'A street lamp' : n_(lamps, 'street lamp')} at its gate: ${n_(month, 'file')} changed in the last month (a lamp for every 50${month > 200 ? ', up to four' : ''})` });
  return out;
}
const groundsRoom = (r) => grounds(r).filter(x => !x.lamp).reduce((a, x) => a + (2 * x.rad + 1) ** 2, 0);   /* the floor area they need */

/* ---------- curves: roads are sampled paths ---------- */
class Path {
  constructor(ctrl, closed, step = 2) {
    const c = new THREE.CatmullRomCurve3(ctrl.map(([x, z]) => new THREE.Vector3(x, 0, z)), closed, 'centripetal');
    this.closed = closed; this.len = c.getLength();
    const n = Math.max(8, Math.round(this.len / step)); this.step = this.len / n;
    const pts = c.getSpacedPoints(n); if (closed) pts.pop();
    this.p = pts.map(v => [v.x, v.z]); const N = this.N = this.p.length;
    this.t = this.p.map((_, i) => {
      const a = this.p[closed ? (i - 1 + N) % N : Math.max(0, i - 1)], b = this.p[closed ? (i + 1) % N : Math.min(N - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l];
    });
  }
  at(s) {
    const N = this.N; let f = s / this.step;
    f = this.closed ? ((f % N) + N) % N : Math.max(0, Math.min(N - 1.001, f));
    const i = Math.floor(f), j = this.closed ? (i + 1) % N : Math.min(N - 1, i + 1), u = f - i;
    const p = [this.p[i][0] + (this.p[j][0] - this.p[i][0]) * u, this.p[i][1] + (this.p[j][1] - this.p[i][1]) * u];
    let t = [this.t[i][0] + (this.t[j][0] - this.t[i][0]) * u, this.t[i][1] + (this.t[j][1] - this.t[i][1]) * u]; const l = Math.hypot(t[0], t[1]) || 1; t = [t[0] / l, t[1] / l];
    return { p, t, left: [t[1], -t[0]] };
  }
  nearest(x, z) { let best = Infinity, bi = 0; for (let i = 0; i < this.N; i++) { const d = (this.p[i][0] - x) ** 2 + (this.p[i][1] - z) ** 2; if (d < best) { best = d; bi = i; } } return { d: Math.sqrt(best), i: bi, s: bi * this.step }; }
}

/* ---------- people ---------- */
class Actor {
  constructor(wrap, roots, clips) { this.wrap = wrap; this.clips = clips; this.mixers = roots.map(r => new THREE.AnimationMixer(r)); this.acts = null; this.cur = ''; }
  play(name, fade = 0.35) {
    if (this.cur === name) return; const clip = findClip(this.clips, name); if (!clip) return;
    const next = this.mixers.map(m => m.clipAction(clip));
    const once = /_Start$|_End$/.test(clip.name);   /* a take-off or a landing: once, held, never looped back to the ground */
    next.forEach(a => { a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = once; a.setEffectiveWeight(1); a.timeScale = this.speed || 1; a.fadeIn(fade); a.play(); });
    if (this.acts) this.acts.forEach(a => a.fadeOut(fade));
    this.acts = next; this.cur = name;
  }
  update(dt) { if (this.posed) this.pose(true); this.mixers.forEach(m => m.update(dt)); if (this.brain) this.brain(dt); if (this.pose) { this.pose(false); this.posed = true; } }   /* a pose on top of the clip, taken off again first */
}
/* a zombie: arms held out in front, head hung. Worked out in world space after the clip (so it fits any rig), then undone before the next frame */
const _za = new THREE.Vector3(), _zb = new THREE.Vector3(), _zq = new THREE.Quaternion(), _zp = new THREE.Quaternion(), _zf = new THREE.Vector3(), _zw = new THREE.Vector3(), _zs = new THREE.Vector3();
function turnWorld(bone, q) { bone.parent.getWorldQuaternion(_zp); bone.quaternion.premultiply(_zp).premultiply(q).premultiply(_zp.invert()); bone.updateMatrixWorld(true); }
function aim(bone, tip, want) { bone.getWorldPosition(_za); tip.getWorldPosition(_zb); _zb.sub(_za).normalize(); turnWorld(bone, _zq.setFromUnitVectors(_zb, want)); }
function zombieArms(actor, roots) {
  const rigs = roots.map(r => { const b = {}; r.traverse(o => { if (o.isBone && !b[o.name]) b[o.name] = o; }); return b; })
    .filter(b => b.LeftArm && b.LeftForeArm && b.RightArm && b.RightForeArm);
  const touched = rigs.flatMap(b => ['LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm', 'Head'].filter(n => b[n]).map(n => b[n]));
  const saved = touched.map(() => new THREE.Quaternion());
  const UP = new THREE.Vector3(0, 1, 0);
  actor.pose = (off) => {
    if (off) { touched.forEach((b, i) => b.quaternion.copy(saved[i])); return; }
    touched.forEach((b, i) => saved[i].copy(b.quaternion));
    actor.wrap.updateMatrixWorld(true);
    actor.wrap.getWorldDirection(_zf); _zf.y = 0; _zf.normalize();
    _zw.copy(_zf).multiplyScalar(0.97).addScaledVector(UP, -0.24).normalize();
    _zs.crossVectors(UP, _zf).normalize();
    rigs.forEach(b => {
      aim(b.LeftArm, b.LeftForeArm, _zw); if (b.LeftHand) aim(b.LeftForeArm, b.LeftHand, _zw);
      aim(b.RightArm, b.RightForeArm, _zw); if (b.RightHand) aim(b.RightForeArm, b.RightHand, _zw);
      if (b.Head) turnWorld(b.Head, _zq.setFromAxisAngle(_zs, 0.32));
    });
  };
}
/* the clip this rig has for the job: the names asked for first, then the first that fits */
const pickClip = (clips, names, re, not) => names.map(n => n && clips.find(c => c.name === n)).find(Boolean)
  || clips.find(c => re.test(c.name) && !(not && not.test(c.name))) || null;
/* how fast a walk carries the body: the speed its planted foot pushes back, measured from the clip on
   its own rig, so the feet stay put on the ground and nobody glides */
const strides = new Map();
function strideOf(actor, clip) {
  const root = actor.mixers[0].getRoot(), w = actor.wrap, key = clip.uuid + ':' + w.scale.x.toFixed(4);
  if (strides.has(key)) return strides.get(key);
  const feet = {}; root.traverse(o => { if (o.isBone && /(Left|Right)Foot$/i.test(o.name)) feet[/left/i.test(o.name) ? 'L' : 'R'] ||= o; });
  let v = 0;
  if (feet.L && feet.R) {
    const m = new THREE.AnimationMixer(root), act = m.clipAction(clip), N = 60, dt = clip.duration / N, zs = [], p = new THREE.Vector3();
    act.play();
    for (let k = 0; k <= N; k++) { m.setTime(k * dt); w.updateMatrixWorld(true); zs.push([feet.L, feet.R].map(f => w.worldToLocal(f.getWorldPosition(p)).z)); }
    act.stop(); m.uncacheRoot(root);
    const back = []; for (let k = 0; k < N; k++) back.push(Math.max(zs[k][0] - zs[k + 1][0], zs[k][1] - zs[k + 1][1]) / dt);
    back.sort((a, b) => a - b); v = Math.max(0, back[N >> 1]) * w.scale.x;
  }
  strides.set(key, v); return v;
}
function wrapModel(obj, { at = [0, 0], y = 0, rot = 0, h = null, s = 1, fit = null }) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj); const size = box.getSize(new THREE.Vector3()); const mid = box.getCenter(new THREE.Vector3());
  let k = s;
  if (h) k = h / Math.max(size.y, 1e-3);
  if (fit) k = Math.min(k, fit / Math.max(size.x, size.z, 1e-3));
  const wrap = new THREE.Group(), pivot = new THREE.Group();
  obj.position.sub(mid); pivot.position.set(0, size.y / 2, 0); pivot.add(obj); wrap.add(pivot);
  wrap.scale.setScalar(k); wrap.position.set(at[0], y, at[1]); wrap.rotation.y = rot;
  wrap.userData = { pivot, height: size.y * k, width: Math.max(size.x, size.z) * k };
  return wrap;
}
const shadows = (obj) => obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

/* ==========================================================================
   buildTown: lay out and build the whole town for these projects. `repos` are the facts in the shape
   city-facts.js gives (one per project). Resolves to the town's handle; progress goes to onProgress.
   ========================================================================== */
export async function buildTown({ repos, dark = false, onProgress = () => {}, stale = () => false }) {
  const kit = await kitJson();
  const say = (p) => { try { onProgress(p); } catch (e) { /* the page's business */ } };
  /* every kit file starts loading now (if it has not already), in parallel with the layout */
  watchKit(kit, say);

  /* ---------- the theme: every themed surface registers its light and dark colour ---------- */
  const themed = new Map();
  const tmat = (light, darkC, extra = {}) => { const m = new THREE.MeshStandardMaterial({ color: light, roughness: 0.92, metalness: 0, ...extra }); themed.set(m, [light, darkC]); return m; };
  const tline = (light, darkC) => { const m = new THREE.LineBasicMaterial({ color: light }); themed.set(m, [light, darkC]); return m; };
  const TONE = {
    card: ['#ffffff', '#1b1726'], edge: ['#e1dfe7', '#3a3646'], lot: ['#faf9fd', '#211c2e'],
    street: ['#e6e3ee', '#262035'], lane: ['#cfc2ab', '#352d25'], walk: ['#f1eff7', '#2a2438'],
    oldLot: ['#e6dfd2', '#29231f'], dirt: ['#dcd2c0', '#2d2621'],
  };

  const world = new THREE.Group(); world.name = 'town';
  const actors = [], spinners = [], cars = [], buildings = [], pickables = [];
  const plotsByName = Object.create(null);

  /* ---------- each project's plot, worked out before the town is laid out ---------- */
  repos = repos.filter(r => r && r.name).map(r => ({ ...r, stage: STAGE[r.stage] ? r.stage : 'build', residents: r.residents || [], problems: r.problems || [], rubbish: r.rubbish || {} }));
  function prepare(r) {
    const room = groundsRoom(r), more = (P) => Math.ceil(P + room / (2 * P));   /* widen the lot by a band that holds them */
    if (r.nocode) return { r, P: more(14), type: 'seed' };
    if (r.category === 'games') return { r, P: more(20), type: 'casino' };
    const D = design(r); const B = build(D);
    const W = B.ext.maxX - B.ext.minX, Dp = B.ext.maxZ - B.ext.minZ;
    return { r, D, B, type: 'building', P: more(Math.ceil(Math.max(16, W + 9, Dp + 9.5))) };
  }
  const prepared = [];
  for (let i = 0; i < repos.length; i++) {
    prepared.push(prepare(repos[i]));
    say({ step: 'design', done: i + 1, total: repos.length, name: repos[i].title || repos[i].name });
    if (i % 4 === 3) { await new Promise(r => setTimeout(r, 0)); if (stale()) return null; }   /* let the page breathe and the screen show where it is */
  }
  const byStage = { explore: [], build: [], ship: [], run: [] };
  prepared.forEach(q => byStage[q.r.stage].push(q));

  /* ---------- the layout: one long, gently bent loop of road, districts along it in stage order, from
     idea to live. The loop's two arms are close enough that the plots on their inner sides back onto
     each other, so the town has no empty middle. ---------- */
  const DEPTH = ROADH + PAVE + 2.5;
  const inRatio = () => 0.82;   /* the inside row loses the tight ends of the loop */
  function rows(k) {     /* which plots go outside the ring and which inside, by the room each row really has */
    const act = byStage[k].filter(q => q.r.status !== 'retired'), out = [], inn = []; let uo = 0, ui = 0;
    act.slice().sort((a, b) => b.P - a.P).forEach(q => { const w = q.P + 5; const wi = w / inRatio(); if (uo + w <= ui + wi) { out.push(q); uo += w; } else { inn.push(q); ui += wi; } });
    const order = (l) => act.filter(q => l.includes(q));
    return { out: order(out), inn: order(inn), len: Math.max(uo, ui) };
  }
  const AX = (() => { const f = VIEW_DIR.clone().negate(); const r = [-f.z, f.x], L = Math.hypot(...r); return [r[0] / L, r[1] / L]; })();
  const AN = [-AX[1], AX[0]];
  const toWorld = (u, v) => [u * AX[0] + v * AN[0], u * AX[1] + v * AN[1]];
  const actP = prepared.filter(q => q.r.status !== 'retired').map(q => q.P).sort((a, b) => a - b);
  const HALF = 10.8 + 1.06 * (actP[Math.floor(actP.length * 0.75)] || 30);   /* the inside rows of the two arms just meet */
  function layout(need, H) {
    const R0 = rng(hash32('the city'));
    const B = HALF, bend = B * 0.32, span = H + B;
    const bend0 = (u, v) => toWorld(u, v + bend * Math.sin(Math.PI * u / span));
    const bent = (u, v) => bend0(u, v + (R0() - 0.5) * B * 0.05);
    const ctrl = [];
    for (let a = Math.PI; a < Math.PI * 1.5 - 1e-6; a += Math.PI / 4) ctrl.push(bent(-H + B * Math.cos(a), B * Math.sin(a)));
    const nArm = Math.max(2, Math.round(2 * H / 55));
    for (let i = 0; i <= nArm; i++) ctrl.push(bent(-H + 2 * H * i / nArm, -B));
    for (let a = -Math.PI / 4; a < Math.PI / 2 - 1e-6; a += Math.PI / 4) ctrl.push(bent(H + B * Math.cos(a), B * Math.sin(a)));
    for (let i = 0; i <= nArm; i++) ctrl.push(bent(H - 2 * H * i / nArm, B));
    for (let a = Math.PI * 0.75; a < Math.PI - 1e-6; a += Math.PI / 4) ctrl.push(bent(-H + B * Math.cos(a), B * Math.sin(a)));
    const ring = new Path(ctrl, true, 1.5);
    const out0 = ring.at(0); const outSign = (out0.left[0] * out0.p[0] + out0.left[1] * out0.p[1]) > 0 ? 1 : -1;
    const gap = GAP, sumNeed = ORDER.reduce((s, k) => s + need[k], 0), grow = Math.max(1, (ring.len - gap * 4) / sumNeed);
    const stretch = {}; let cur = gap / 2;
    ORDER.forEach(k => { const len = need[k] * grow; stretch[k] = [cur, cur + len]; cur += len + gap; });
    const spokes = [];
    const lanes = {};   /* the retired lanes: dirt roads out of the town, one for each district that has retired projects */
    ORDER.forEach(k => {
      const old = byStage[k].filter(q => q.r.status === 'retired'); if (!old.length) return;
      const s = stretch[k][0] + (stretch[k][1] - stretch[k][0]) * 0.7; const a = ring.at(s);
      const o = [a.left[0] * outSign, a.left[1] * outSign], t = a.t;
      const L = 46 + old.reduce((x, q) => x + q.P + 6, 0) * 0.62;
      const pt = (d, w) => [a.p[0] + o[0] * d + t[0] * w, a.p[1] + o[1] * d + t[1] * w];
      lanes[k] = { path: new Path([pt(ROADH, 0), pt(22, (R0() - 0.5) * 10), pt(22 + L * 0.5, (R0() - 0.5) * 22), pt(22 + L, (R0() - 0.5) * 14)], false, 1.5), old, plots: [] };
    });
    const placed = []; const roadsAll = () => [...spokes.map(p => [p, SPOKEH + 0.5]), ...Object.values(lanes).map(l => [l.path, LANEH + 0.5])];
    const free = (x, z, P, ownPath) => {
      for (const q of placed) if (Math.hypot(q.x - x, q.z - z) < 0.56 * (q.P + P) + 1.2) return false;
      if (ownPath !== ring && ring.nearest(x, z).d < ROADH + PAVE + P * 0.72) return false;
      if (ownPath === ring && ring.nearest(x, z).d < ROADH + PAVE + P * 0.5 + 0.4) return false;
      for (const [path, hw] of roadsAll()) if (path !== ownPath && path.nearest(x, z).d < hw + P * 0.72) return false;
      return true;
    };
    const overflow = {};
    ORDER.forEach(k => {
      const rw = rows(k); const sides = [rw.out, rw.inn];
      let end = stretch[k][0];
      sides.forEach((list, si) => {
        const sgn = si === 0 ? outSign : -outSign; let s = stretch[k][0] + 4;
        list.forEach(q => {
          const set = 1 + R0() * 2.6; let sc = s + q.P / 2, x, z, tries = 0;
          for (; tries < 400; tries++, sc += 1.5) {
            const a = ring.at(sc); const dd = ROADH + PAVE + set + q.P / 2;
            x = a.p[0] + a.left[0] * sgn * dd; z = a.p[1] + a.left[1] * sgn * dd;
            if (free(x, z, q.P, ring)) break;
          }
          const a = ring.at(sc); const dir = [a.p[0] - x, a.p[1] - z];
          placed.push({ q, x, z, P: q.P, rot: Math.atan2(dir[0], dir[1]) + (R0() - 0.5) * 0.14, set, road: 'ring', k, s: sc, side: sgn, far: ROADH + PAVE + set + q.P });
          s = sc + q.P / 2 + 1.5 + R0() * 3; end = Math.max(end, s);
        });
      });
      overflow[k] = Math.max(0, end - stretch[k][1] - gap * 0.5);
    });
    Object.entries(lanes).forEach(([k, lane]) => {
      let s = 10, side = R0() < 0.5 ? 1 : -1;
      lane.old.forEach(q => {
        const set = 1 + R0() * 2; let sc = s + q.P / 2, x, z;
        for (let tries = 0; tries < 400; tries++, sc += 1.5) {
          const a = lane.path.at(sc); const dd = LANEH + set + q.P / 2;
          x = a.p[0] + a.left[0] * side * dd; z = a.p[1] + a.left[1] * side * dd;
          if (free(x, z, q.P, lane.path)) break;
        }
        const a = lane.path.at(sc); const dir = [a.p[0] - x, a.p[1] - z];
        const pl = { q, x, z, P: q.P, rot: Math.atan2(dir[0], dir[1]) + (R0() - 0.5) * 0.3, set, road: 'lane', k, s: sc, side, far: LANEH + set + q.P }; placed.push(pl); lane.plots.push(pl);
        s = sc + q.P * 0.3; side = -side;
      });
    });
    return { ring, R: H + HALF, stretch, spokes, lanes, placed, overflow, outSign, gap };
  }
  let L, Ht;
  {
    const need = {}; ORDER.forEach(k => { need[k] = Math.max(rows(k).len, byStage[k].length ? 14 : 0) + 4; });
    const total = ORDER.reduce((s, k) => s + need[k], 0) + GAP * 4;
    Ht = Math.max(40, (total - 2 * Math.PI * HALF) / 4);
    for (let it = 0; it < 40; it++) {
      L = layout(need, Ht);
      if (!Object.values(L.overflow).some(v => v > 0)) break;
      ORDER.forEach(k => { need[k] += Math.min(L.overflow[k], 40) * 0.5; });
      Ht += Math.min(Math.max(...Object.values(L.overflow)), 60) * 0.25 + 4;
    }
  }
  const { ring, R, stretch, spokes, lanes, placed, outSign } = L;
  say({ step: 'layout', done: placed.length, total: repos.length });
  const span = Math.max(...placed.map(p => Math.hypot(p.x, p.z) + p.P * 0.75), R + 40) + 20;

  /* ---------- the table: white district cards with a hairline edge, mist streets ---------- */
  function ribbon(path, from, to, hw, y, mat) {     /* a strip along a path, from and to in samples */
    const pos = [], idx = []; const N = path.N; let k = 0;
    for (let i = from; i <= to; i++, k++) {
      const j = path.closed ? ((i % N) + N) % N : Math.max(0, Math.min(N - 1, i));
      const p = path.p[j], t = path.t[j], l = [t[1], -t[0]], w = hw;
      pos.push(p[0] + l[0] * w, y, p[1] + l[1] * w, p[0] - l[0] * w, y, p[1] - l[1] * w);
      if (i > from) { const a = (k - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; world.add(m); return m;
  }
  function card(points, toneCard, h = 0.25, y = 0) {     /* a raised card: a shape on the table, 0.25 high, with a hairline round it */
    const sh = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 6 }).rotateX(-Math.PI / 2).translate(0, y, 0);
    const m = new THREE.Mesh(g, tmat(...toneCard)); m.receiveShadow = true; world.add(m);
    world.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), tline(...TONE.edge)));
    return m;
  }
  const smooth = (u) => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
  function sideCard(path, list, sgn, s0, s1, inner, color) {   /* district cards follow the road on each side, as deep as the plots on them */
    const n0 = Math.floor(s0 / path.step), n1 = Math.ceil(s1 / path.step), depth = [];
    for (let i = n0; i <= n1; i++) {
      const s = i * path.step; let d = inner + 10;
      list.forEach(p => { const k = Math.abs(p.s - s); if (k < p.P * 0.75 + 4) d = Math.max(d, p.far + 2.5 - Math.max(0, k - p.P * 0.55) * 0.5); });
      depth.push(d);
    }
    const sm = depth.map((_, i) => { let a = 0, c = 0; for (let j = Math.max(0, i - 6); j <= Math.min(depth.length - 1, i + 6); j++) { a += depth[j]; c++; } return a / c; });
    const n = sm.length, nearE = [], farE = [];
    for (let k = 0; k < n; k++) {
      const i = n0 + k, j = path.closed ? ((i % path.N) + path.N) % path.N : Math.max(0, Math.min(path.N - 1, i));
      const p = path.p[j], t = path.t[j], l = [t[1] * sgn, -t[0] * sgn];
      const end = smooth(Math.min(k, n - 1 - k) / 8);
      const dIn = inner + (1 - end) * (sm[k] - inner) * 0.5, dOut = inner + (sm[k] - inner) * (0.5 + 0.5 * end);
      nearE.push([p[0] + l[0] * dIn, p[1] + l[1] * dIn]); farE.push([p[0] + l[0] * dOut, p[1] + l[1] * dOut]);
    }
    return card(nearE.concat(farE.reverse()), color);
  }
  ORDER.forEach(k => {
    for (const sgn of [outSign, -outSign]) {
      const list = placed.filter(p => p.k === k && p.road === 'ring' && p.side === sgn);
      if (!list.length) continue;
      const a = Math.min(...list.map(p => p.s - p.P / 2)) - 5, b = Math.max(...list.map(p => p.s + p.P / 2)) + 5;
      sideCard(ring, list, sgn, a, b, ROADH + 0.9, TONE.card);
    }
  });
  Object.values(lanes).forEach(l => {
    for (const sgn of [1, -1]) {
      const list = l.plots.filter(p => p.side === sgn); if (!list.length) continue;
      const a = Math.max(2, Math.min(...list.map(p => p.s - p.P / 2)) - 4), b = Math.min(l.path.len - 1, Math.max(...list.map(p => p.s + p.P / 2)) + 4);
      sideCard(l.path, list, sgn, a, b, LANEH + 0.6, TONE.oldLot);
    }
  });
  ribbon(ring, 0, ring.N, ROADH, 0.06, tmat(...TONE.street));
  Object.values(lanes).forEach(l => ribbon(l.path, 0, l.path.N - 1, LANEH, 0.055, tmat(...TONE.lane)));
  /* No marks on the table itself (Bryan, 2026-12-13: no mascot or eyes printed on the ground). */

  /* ---------- placing a model ---------- */
  async function place(parent, key, opts = {}) {
    const g = await gltf(key); if (!g) return null;
    const obj = g.skinned ? SkeletonUtils.clone(g.scene) : g.scene.clone(true);
    shadows(obj); if (opts.dead) deaden(obj);
    const wrap = wrapModel(obj, opts); wrap.userData.model = key; if (opts.tip || opts.note) wrap.userData.note = opts.tip || opts.note; parent.add(wrap);
    if (opts.note && parent.userData.notes) parent.userData.notes.push(opts.note);
    return wrap;
  }
  function finishActor(actor, { cycle, walk, pace }) {
    actors.push(actor); if (pace) actor.speed = pace;
    if (cycle) {   /* a loop of [clip, seconds] */
      let i = Math.floor(Math.random() * cycle.length), t = Math.random() * cycle[i][1];
      if (/^Jump_/.test(cycle[i][0])) { i = 0; t = 0; }   /* never start in mid-air */
      actor.play(cycle[i][0], 0);
      actor.mixers.forEach(m => m.update(Math.random() * 3));
      actor.brain = dt => { t += dt; if (t > cycle[i][1]) { t = 0; i = (i + 1) % cycle.length; actor.play(cycle[i][0]); } };
    }
    if (walk) {    /* { path: [[x,z],...] in the parent's frame, clip, idle, pause }: it walks at the pace its own feet set */
      const P = walk.path.map(p => new THREE.Vector3(p[0], walk.y || 0, p[1]));
      const clip = pickClip(actor.clips, [walk.clip, 'Walk_Forward', 'Adult_Walk', 'Plus-sizeAdult_Walk'], /walk/i, /back|left|right|carry|phone|talk|crouch|fast/i);
      const idle = pickClip(actor.clips, [walk.idle, 'Idle_Breathing', 'Adult_Idle_Breathing', 'Idle_Relaxed'], /idle/i);
      let i = 0, wait = Math.random() * 2, go = 0; const w = actor.wrap;
      w.position.copy(P[0]); if (idle) actor.play(idle.name, 0);
      const speed = (clip && strideOf(actor, clip)) * (actor.speed || 1) || walk.speed || 1;
      actor.brain = dt => {
        const to = P[(i + 1) % P.length]; const d = to.clone().sub(w.position); d.y = 0; const len = d.length();
        let dr = Math.atan2(d.x, d.z) - w.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
        w.rotation.y += dr * Math.min(1, dt * 4);                          /* it turns to face the way it goes */
        if (wait > 0 || Math.abs(dr) > 0.3) {                                /* standing: it turns on the spot before it sets off */
          wait -= dt; go = 0; if (idle && actor.cur !== idle.name) actor.play(idle.name); return;
        }
        if (clip && actor.cur !== clip.name) actor.play(clip.name);
        go = Math.min(1, go + dt / 0.35);                                    /* in step with the walk fading in */
        const step = speed * dt * go * Math.max(0, Math.cos(dr));             /* only the way it faces, never sideways */
        if (len <= step) { w.position.copy(to); i = (i + 1) % P.length; if (walk.pause) wait = walk.pause * (0.6 + Math.random() * 0.8); }
        else w.position.addScaledVector(d.normalize(), step);
      };
    }
    return actor;
  }
  async function person(parent, key, opts) {
    const g = await gltf(key); if (!g) return null;
    const obj = SkeletonUtils.clone(g.scene); shadows(obj); if (opts.zombie) zombify(obj);
    const wrap = wrapModel(obj, { h: opts.h || 2, at: opts.at, rot: opts.rot || 0, y: opts.y || 0 }); wrap.userData.model = key; wrap.userData.note = opts.note; parent.add(wrap);
    const actor = new Actor(wrap, [obj], g.animations.map(stripRootMotion));
    if (opts.zombie) { wrap.userData.zombie = true; zombieArms(actor, [obj]); }
    if (opts.note && parent.userData.notes) parent.userData.notes.push(opts.note);
    return finishActor(actor, opts);
  }
  async function dressed(parent, parts, opts) {
    const base = await gltf(C('Creative_Character_free')); if (!base) return null;
    const group = new THREE.Group(); const roots = [];
    for (const p of parts) {
      const g = await gltf(p); if (!g) continue;
      const o = SkeletonUtils.clone(g.scene); shadows(o); if (opts.zombie) zombify(o); group.add(o); roots.push(o);
    }
    const wrap = wrapModel(group, { h: opts.h || 2, at: opts.at, rot: opts.rot || 0, y: opts.y || 0 }); wrap.userData.model = 'resident:' + parts[0]; wrap.userData.note = opts.note; parent.add(wrap);
    const actor = new Actor(wrap, roots, base.animations.map(stripRootMotion));
    if (opts.zombie) { wrap.userData.zombie = true; zombieArms(actor, roots); }
    if (opts.note && parent.userData.notes) parent.userData.notes.push(opts.note);
    return finishActor(actor, opts);
  }
  let GRAVE = null;
  function graveyard(n, seed) {   /* a headstone on a mound for each, a few askew; rows of four facing the gate */
    if (!GRAVE) {
      const top = new THREE.Shape(); top.moveTo(-0.34, 0); top.lineTo(0.34, 0); top.lineTo(0.34, 0.6); top.absarc(0, 0.6, 0.34, 0, Math.PI, false); top.lineTo(-0.34, 0);
      GRAVE = { stone: new THREE.ExtrudeGeometry(top, { depth: 0.16, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 10 }).translate(0, 0, -0.08),
        mound: new THREE.SphereGeometry(0.5, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.8, 0.3, 1.3),
        mats: { stone: tmat('#c4c0cd', '#4c4759'), mound: tmat('#bba98a', '#3b3129') } };
    }
    const g = new THREE.Group(), R2 = rng(seed), rowsN = Math.ceil(n / 4);
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / 4), inRow = Math.min(4, n - row * 4), one = new THREE.Group();
      one.position.set(((i % 4) - (inRow - 1) / 2) * 1.35 + (R2() - 0.5) * 0.2, 0, (row - (rowsN - 1) / 2) * 2.1);
      const s = new THREE.Group(); s.add(new THREE.Mesh(GRAVE.stone, GRAVE.mats.stone));
      s.position.z = -0.62; s.rotation.z = (R2() - 0.5) * 0.34; s.rotation.x = (R2() - 0.5) * 0.3;
      one.add(s); const m = new THREE.Mesh(GRAVE.mound, GRAVE.mats.mound); m.position.z = 0.12; one.add(m);
      g.add(one);
    }
    shadows(g);
    return g;
  }

  /* ---------- a plot ---------- */
  const lotGeo = new Map();
  const lotShape = (P) => {
    if (!lotGeo.has(P)) lotGeo.set(P, new THREE.ExtrudeGeometry((() => { const s = new THREE.Shape(), w = P, rr = 2.6, x0 = -w / 2, y0 = -w / 2; s.moveTo(x0 + rr, y0); s.lineTo(x0 + w - rr, y0); s.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + rr); s.lineTo(x0 + w, y0 + w - rr); s.quadraticCurveTo(x0 + w, y0 + w, x0 + w - rr, y0 + w); s.lineTo(x0 + rr, y0 + w); s.quadraticCurveTo(x0, y0 + w, x0, y0 + w - rr); s.lineTo(x0, y0 + rr); s.quadraticCurveTo(x0, y0, x0 + rr, y0); return s; })(), { depth: 0.35, bevelEnabled: false }).rotateX(-Math.PI / 2));
    return lotGeo.get(P);
  };
  const lotMat = tmat(...TONE.lot), dirtMat = tmat(...TONE.dirt), walkMat = tmat(...TONE.walk), edgeMat = tline(...TONE.edge);
  async function plot(pl) {
    const { q, x: px, z: pz, rot: facing, P, set } = pl; const r = q.r; const half = P / 2;
    const g = new THREE.Group(); g.position.set(px, 0, pz); g.rotation.y = facing; world.add(g);
    const body = new THREE.Group(); g.add(body);   /* everything on the lot: it sinks when a search leaves the project out */
    g.userData = { repo: r, notes: [], plan: pl, body }; body.userData = { notes: g.userData.notes }; plotsByName[r.name] = g;
    const retired = r.status === 'retired';
    const lot = lotShape(P);
    const base = new THREE.Mesh(lot, retired ? dirtMat : lotMat);   /* a retired lot has gone to dirt */
    base.receiveShadow = true; g.add(base);
    g.add(new THREE.LineSegments(new THREE.EdgesGeometry(lot, 30), edgeMat));
    /* the selection ring: violet, round the lot, eased in when chosen */
    const selMat = new THREE.MeshBasicMaterial({ color: dark ? '#a98bff' : '#6d44e0', transparent: true, opacity: 0, depthWrite: false });
    const sel = new THREE.Mesh(new THREE.RingGeometry(P * 0.5 + 0.6, P * 0.5 + 1.3, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2), selMat); sel.scale.set(1.414, 1, 1.414); sel.position.y = 0.4; sel.visible = false; g.add(sel);
    g.userData.sel = { m: selMat, k: 0, mesh: sel };
    const Y = 0.35, at = (x, z) => [x, z];
    /* a path from the door out to the road */
    const walk = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 7), walkMat);
    walk.position.set(0, Y + 0.02, half - 3.5); walk.receiveShadow = true; body.add(walk);
    const ext = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, set + 1.6), walkMat); ext.position.set(0, 0.28, half + (set + 1.6) / 2); body.add(ext);

    const tasks = [];
    const put = (key, o) => tasks.push(place(body, key, { y: Y, ...o, h: o.h ? o.h * K : o.h, fit: o.fit ? o.fit * K : o.fit }));
    let top = 6, tagAt = [0, -2], foot = 6;
    if (q.type === 'building') {
      const B = q.B; const bx = -(B.ext.minX + B.ext.maxX) / 2, bz = half - 7 - B.ext.maxZ; tagAt = [bx, bz];
      B.group.position.set(bx, Y, bz); body.add(B.group); buildings.push(B.group); top = B.height + Y; g.userData.building = B.group;
      foot = Math.max(B.ext.maxX - B.ext.minX, B.ext.maxZ - B.ext.minZ);
      B.notes.forEach(n => g.userData.notes.push(n));
      B.group.userData.note = ['The building', 'Its shape comes from its files, kind and stage'];
      (B.group.userData.movers || []).forEach(m => spinners.push(m));   /* turbines, pinwheels, anemometers, the crane's arm */
    } else if (q.type === 'casino') {
      const files = (r.deep && r.deep.files) || r.files || 1, n = clamp(Math.ceil(files / 10), 1, 6);
      const note = `The games floor under a neon sign: a game, with ${n_(n, 'slot machine')}, one for every ten of its ${n_(files, 'file')}${files > 60 ? ' (up to six)' : ''}`;
      for (let i = 0; i < n; i++) { const x = n > 1 ? -5 + i * (10 / (n - 1)) : 0; put('Casino_Free/Floor_01', { at: at(x, -5.5), s: 1, y: Y + 0.01, tip: note }); put('Casino_Free/Slot_Machine_01', { at: at(x, -6.5), h: 2.6, tip: note }); }
      put('Casino_Free/Neon_Sign_01', { at: at(0, -9), h: 3, note });
      top = 4; foot = 11;
    } else {
      const note = 'Soil and a seed packet: notes or a plan, no code yet';
      put('Indoor_Plants_Free/Soil_01', { at: at(0, -2), h: 0.6, fit: 4, tip: note });
      put(`Indoor_Plants_Free/Seeds_${SPECIES[r.stage] === 'ChristmassCactus' ? 'SpiderPlant' : SPECIES[r.stage]}_01`, { at: at(0.6, 0.6), h: 1.4, rot: 0.3, note });
      top = 3; foot = 4;
    }
    g.userData.top = top; g.userData.tagAt = tagAt; g.userData.foot = foot;
    /* age: a pot plant by the door */
    const stage = r.category === 'games' ? 'games' : r.stage; const sp = SPECIES[stage];
    const grow = r.age < 90 ? 'Seedling' : r.age < 365 ? 'Growing' : 'Mature';
    const withered = retired || r.status === 'paused';
    if (!r.nocode) put(`Indoor_Plants_Free/${sp}_${grow}${withered ? '_Withered' : ''}`, { at: at(-half + 2.2, half - 2.2), h: grow === 'Seedling' ? 1.1 : grow === 'Growing' ? 1.5 : 1.9, note: `${sp.replace('Christmass', 'Christmas ').replace('DwarfChin', 'Cactus').replace('SpiderPlant', 'Spider plant')} ${grow.toLowerCase()}${withered ? ', withered' : ''}: made ${r.created}, ${r.age} days ago${withered ? (retired ? '; no longer worked on' : '; paused') : ''}. The kind of plant is its ${stage === 'games' ? 'category, games' : `district, ${STAGE[r.stage].label}`}` });

    /* status, on the ground */
    if (r.status === 'experimental') put('Military_Free/Tent_002', { at: at(half - 3.4, half - 3), h: 3, fit: 5, rot: -0.5, note: 'Tent: experimental' });
    if (r.status === 'paused') put('Apocalypse_Free/Road_Barrier_01', { at: at(0, half - 0.8), h: 1.2, fit: 6, note: 'Barrier across the path: paused' });
    if (retired) put('Apocalypse_Free/Concrete_Fence', { at: at(-half + 3.5, half - 1), h: 1.5, rot: 0.15, note: 'A barricade at the gate: retired, out on the old lane' });
    /* residents: one per stack, two when it has two */
    const front = half - 4.2;
    r.residents.forEach((id, k) => {
      const Rz = RESIDENT[id]; if (!Rz) return; const models = OUTFIT[Rz.pick]; const x = r.residents.length > 1 ? (k ? 1.7 : -1.7) : 0;
      let opts = { y: Y, at: at(x + (r.residents.length > 1 ? 0 : 1.9), front), rot: k ? -0.25 : 0.25 * (r.residents.length > 1), h: PH, cycle: Rz.cycle, note: Rz.text };
      if (retired) {   /* its people shamble round the lot as zombies: the code is still there, nobody works on it */
        const Lp = half - ZOMBIE_IN, loop = [[-Lp, Lp], [Lp, Lp], [Lp, -Lp], [-Lp, -Lp]], from = k * 2;
        opts = { y: Y, h: PH, zombie: true, pace: 0.45, note: `${Rz.text}, a zombie now, shambling round the lot: retired, its code still on GitHub but nobody working on it`,
          walk: { y: Y, path: [...loop.slice(from), ...loop.slice(0, from)], idle: SAD[id][0], pause: 2.5 } };
      }
      tasks.push(models.length > 1 ? dressed(body, models, opts) : person(body, models[0], opts));
    });
    /* who comes and goes */
    if (r.live) {
      const Lp = half - 1.6;
      const loop = [[-Lp, Lp], [Lp, Lp], [Lp, -Lp], [-Lp, -Lp]];
      tasks.push(person(body, 'Casino_Free/75', { h: PH * 0.97, note: `A tourist walking round: live at a public address (${r.host === 'vercel' ? 'Vercel' : r.host === 'pages' ? 'GitHub Pages' : 'our own server'})`, y: Y, walk: { y: Y, path: loop, clip: 'Plus-sizeAdult_Walk', idle: 'Plus-sizeAdult_TalkGestureActive', pause: 2.5 } }));
    }
    if (r.guard) tasks.push(person(body, 'Casino_Free/18_Security', { y: Y, at: at(-3.4, half - 2.4), rot: 0.35, h: PH * 1.02, cycle: [['Adult_Security_Idle_1', 6], ['Adult_Security_Call', 3]], note: 'Security guard at the gate: it needs keys (it has a .env.example)' }));
    if (r.demo) put('Cartoon_City_Free/Bus_Stop_02', { at: at(-half + 6.5, half - 1.6), h: 2.6, fit: 5, note: 'Bus stop: it has a demo you can try in the hub' });
    /* what needs care: braziers and bins down the right side */
    r.problems.forEach((p, k) => put('Inferno_World_Free/Brazier_002', { at: at(half - 1.8, -half + 2 + k * 2.2), h: 1.6, note: `Brazier: something to fix (${p})` }));
    Object.entries(r.rubbish).forEach(([ext, n], k) => {
      const [key, text] = BIN[ext] || []; if (!key) return;
      put(key, { at: at(half - 1.8, -half + 2.6 + r.problems.length * 2.2 + k * 2), h: 1.4, rot: -Math.PI / 2, note: `${text[0].toUpperCase() + text.slice(1)} (${n} ${ext})` });
    });

    /* its grounds: in the space that is left, seeded by its name so they always stand in the same places */
    {
      const R2 = rng(hash32(r.name + '|grounds')), taken = [];
      const bx0 = q.type === 'building' ? q.B.ext.minX - (q.B.ext.minX + q.B.ext.maxX) / 2 : -4, bx1 = q.type === 'building' ? -bx0 : 4;
      const bz1 = q.type === 'building' ? half - 7 : -half + 12, bz0 = q.type === 'building' ? bz1 - (q.B.ext.maxZ - q.B.ext.minZ) : -half + 1;
      const busy = [[-half + 2.2, half - 2.2, 1.6], [0, half - 4.2, 3.6], [half - 3.4, half - 3, 3], [-half + 3.5, half - 1, 2.6], [-3.4, half - 2.4, 1.3], [-half + 6.5, half - 1.6, 3.6]];
      r.problems.forEach((_, k) => busy.push([half - 1.8, -half + 2 + k * 2.2, 1.2])); Object.keys(r.rubbish).forEach((_, k) => busy.push([half - 1.8, -half + 2.6 + r.problems.length * 2.2 + k * 2, 1.2]));
      const clear = (x, z, rad, slack) => {
        if (x + rad > bx0 - 0.8 + slack && x - rad < bx1 + 0.8 - slack && z + rad > bz0 - 0.8 + slack && z - rad < bz1 + 0.8 - slack) return false;
        if (Math.abs(x) < 4.5 + rad - slack && z + rad > bz1 - 0.5) return false;
        if (r.live && Math.max(Math.abs(x), Math.abs(z)) + rad > half - 2.8 + slack) return false;
        if (retired && Math.abs(Math.max(Math.abs(x), Math.abs(z)) - (half - ZOMBIE_IN)) < rad + 0.9 - slack) return false;
        return busy.concat(taken).every(([a, b, c]) => Math.hypot(a - x, b - z) >= c + rad + 0.3 - slack);
      };
      const spot = (rad) => {
        for (let pass = 0; pass < 4; pass++) for (let t = 0; t < 250; t++) {
          const lim = half - 1 - rad, x = (R2() * 2 - 1) * lim, z = (R2() * 2 - 1) * lim;
          if (clear(x, z, rad, pass * 0.6)) { taken.push([x, z, rad]); return [x, z]; }
        }
        return null;
      };
      let lampK = 0;
      grounds(r).forEach(o => {
        if (o.first && o.note) g.userData.notes.push([o.sec, o.note]);
        const tip = [o.sec, o.note];
        if (o.lamp) {          /* lamps stand along the gate, either side of the path, facing it */
          const sd = lampK % 2 ? 1 : -1, x = sd * (3.4 + Math.floor(lampK / 2) * 4.2); lampK++;
          tasks.push(place(body, o.key, { y: Y, at: [x, half - 0.9], h: o.h, rot: sd > 0 ? -Math.PI / 2 : Math.PI / 2, tip })); return;
        }
        const at2 = spot(o.rad); if (!at2) return;
        if (o.grave) { const yard = graveyard(o.grave, hash32(r.name + '|graves')); yard.position.set(at2[0], Y, at2[1]); yard.userData.model = 'made:graveyard'; yard.userData.note = tip; body.add(yard); return; }
        const rot = R2() * 6.28;
        if (o.stack) for (let k = 0; k < o.stack; k++) {   /* logs and boxes stack up: a row of three, then up */
          const row = Math.floor(k / 3), col = k % 3, n = Math.min(3, o.stack - row * 3);
          tasks.push(place(body, o.key, { y: Y + row * o.h * 0.95, at: [at2[0] + (col - (n - 1) / 2) * o.rad * 0.62 * Math.cos(rot), at2[1] - (col - (n - 1) / 2) * o.rad * 0.62 * Math.sin(rot)], h: o.h, rot, tip }));
        }
        else tasks.push(place(body, o.key, { y: Y, at: at2, h: o.h, fit: o.fit, rot, dead: retired && o.dead, tip }));
      });
    }
    await Promise.all(tasks);
    /* what each part says when pointed at: its own note, else the project's */
    g.traverse(o => {
      if (!o.isMesh) return;
      let n = o, note = null; while (n && n !== g && !note) { note = n.userData && n.userData.note; n = n.parent; }
      o.userData.town = { plot: r.name, note: note || null };
      pickables.push(o);
    });
    return g;
  }

  /* the plots, a few at a time so the page can say how far it has got */
  let built = 0;
  const ordered = placed.slice();
  for (let i = 0; i < ordered.length; i += 4) {
    await Promise.all(ordered.slice(i, i + 4).map(pl => plot(pl).then(() => { built++; say({ step: 'plots', done: built, total: ordered.length, name: pl.q.r.title || pl.q.r.name }); })));
    if (stale()) return null;
  }

  /* cars: one per live project, setting off from its own plot and driving the way of the road, from idea to
     live; the car says where it runs, and it drives faster the more of its files changed in the last month */
  const LANES = [2.6, -2.6], CAR_GAP = 10;   /* keep left; the other lane is for overtaking */
  const gapTo = (a, b) => (b.s - a.s + ring.len) % ring.len;
  const inLane = (o, off) => Math.abs(o.off - off) < 3;
  const laneClear = (c, off) => cars.every(o => o === c || !o.w.visible || !inLane(o, off) || Math.min(gapTo(c, o), gapTo(o, c)) > CAR_GAP);
  function spaceCars() {
    cars.sort((a, b) => a.s - b.s);
    cars.forEach((c, k) => { for (let n = 0; n < 40 && !cars.slice(0, k).every(o => !inLane(o, c.off) || Math.min(gapTo(c, o), gapTo(o, c)) > CAR_GAP); n++) {
      if (c.lane === 0) { c.lane = 1; c.off = LANES[1]; } else { c.lane = 0; c.off = LANES[0]; c.s = (c.s - 3 + ring.len) % ring.len; } } });
  }
  const _wq = new THREE.Quaternion();
  function driveCar(c, dt) {
    if (!c.w.visible) return;
    let ahead = null, gp = Infinity;
    cars.forEach(o => { if (o !== c && o.w.visible && inLane(o, c.off)) { const d = gapTo(c, o); if (d < gp) { gp = d; ahead = o; } } });
    let want = c.speed;
    if (ahead && gp < CAR_GAP * 1.8 && ahead.v < c.speed - 0.2) {
      const other = 1 - c.lane;
      if (c.lane === 0 && laneClear(c, LANES[other])) c.lane = other;
      else want = Math.min(want, ahead.v * (gp < CAR_GAP ? 0.8 : 1));
    } else if (ahead && gp < CAR_GAP) want = Math.min(want, ahead.v * 0.8);
    if (c.lane === 1 && Math.abs(c.off - LANES[1]) < 0.1 && laneClear(c, LANES[0])) c.lane = 0;
    c.v += clamp(want - c.v, -8 * dt, 3 * dt);
    const ds = c.v * dt, shift = clamp(LANES[c.lane] - c.off, -2.4 * dt, 2.4 * dt); c.off += shift;
    c.s = (c.s + ds) % ring.len; posCar(c, shift, ds);
    c.roll += ds;   /* the wheels roll exactly as far as the car goes */
    c.wheels.forEach(h => h.o.quaternion.copy(h.q0).multiply(_wq.setFromAxisAngle(h.axis, h.flip * c.roll / h.r)));
  }
  function posCar(c, shift = 0, ds = 1) {
    const a = ring.at(c.s);
    c.w.position.set(a.p[0] + a.left[0] * c.off, 0.1, a.p[1] + a.left[1] * c.off);
    c.w.rotation.y = Math.atan2(a.t[0], a.t[1]) + Math.atan2(shift, Math.max(ds, 1e-4));
  }
  {
    const live = repos.filter(r => r.live && CAR[r.host]); let k = 0;
    for (const r of live) {
      const [key, where] = CAR[r.host];
      const w = await place(world, key, { at: [0, 0], h: 2.4, fit: 6, y: 0.1 }); if (!w) continue;
      const home = placed.find(p => p.q.r.name === r.name && p.road === 'ring'), month = (r.deep && r.deep.month) || 0;
      const note = ['Around it', `A car on the ring road: it runs on ${where}. It sets off from its plot and drives ${month >= 64 ? 'fast' : month >= 8 ? 'steadily' : 'slowly'}: ${n_(month, 'file')} changed in the last month`];
      w.userData.note = note; w.traverse(o => { if (o.isMesh) { o.userData.town = { plot: r.name, note, car: true }; pickables.push(o); } });
      w.updateMatrixWorld(true);
      const wheels = []; w.traverse(o => { if (!/Wheel/i.test(o.name) || o.isMesh) return;   /* each wheel rolls round its own axle */
        const b = new THREE.Box3().setFromObject(o), a0 = o.worldToLocal(w.localToWorld(new THREE.Vector3())), a1 = o.worldToLocal(w.localToWorld(new THREE.Vector3(1, 0, 0)));
        wheels.push({ o, q0: o.quaternion.clone(), axis: a1.sub(a0).normalize(), r: Math.max(0.1, (b.max.y - b.min.y) / 2), flip: o.matrixWorld.determinant() < 0 ? -1 : 1 }); });
      const speed = 5 + 5 * clamp(Math.log2(1 + month) / 8, 0, 1);
      cars.push({ w, name: r.name, s: home ? home.s : (k * ring.len / live.length) % ring.len, speed, v: speed, lane: 0, off: LANES[0], roll: 0, wheels });
      const g = plotsByName[r.name]; if (g) g.userData.notes.push(note);
      k++;
    }
    spaceCars(); cars.forEach(c => posCar(c));
  }
  soften(world, themed);

  /* ---------- the districts, the lanes and the stops of the bot's line ---------- */
  const districts = ORDER.filter(k => byStage[k].length).map(k => {
    const [s0, s1] = stretch[k]; const a = ring.at((s0 + s1) / 2);
    const mine = placed.filter(p => p.k === k && p.road === 'ring');
    const deep = Math.max(16, ...mine.map(p => p.P));
    const o = [a.left[0] * outSign, a.left[1] * outSign];
    let target, dist;
    if (mine.length) {
      const cx = mine.reduce((t, p) => t + p.x, 0) / mine.length, cz = mine.reduce((t, p) => t + p.z, 0) / mine.length;
      const spread = Math.max(...mine.map(p => Math.hypot(p.x - cx, p.z - cz) + p.P * 0.75));
      target = [cx, cz]; dist = spread * 2.6 + 40;
    } else { target = [a.p[0], a.p[1]]; dist = (s1 - s0) * 0.75 + 70; }
    return { k, label: STAGE[k].label, here: mine.length, retired: byStage[k].length - mine.length, at: [a.p[0] + o[0] * (deep + 14), a.p[1] + o[1] * (deep + 14)], target, dist, stop: (s0 + s1) / 2,
      plots: byStage[k].map(q => q.r.name) };
  });
  const laneList = Object.entries(lanes).map(([k, l]) => { const e = l.path.at(l.path.len * 0.55);
    const xs = l.plots.map(p => p.x), zs = l.plots.map(p => p.z);
    const cx = xs.reduce((a, b) => a + b, 0) / xs.length, cz = zs.reduce((a, b) => a + b, 0) / zs.length;
    return { k, label: 'Retired: the lane off ' + STAGE[k].label.split(':')[0], at: [e.p[0], e.p[1]], target: [cx, cz], dist: Math.max(...l.plots.map(p => Math.hypot(p.x - cx, p.z - cz) + p.P)) * 2.4 + 40, plots: l.plots.map(p => p.q.r.name) }; });

  /* ---------- theme ---------- */
  function setTheme(d) {
    dark = !!d;
    themed.forEach(([l, dk], m) => m.color.set(dark ? dk : l));
    buildings.forEach(b => b.userData.setTheme(dark ? 'dark' : 'light'));
    SOFT.to.value.set(dark ? '#2c2738' : '#f7f6fb'); SOFT.mix.value = dark ? 0.22 : 0.16;
    DEAD.to.value.set(...(dark ? [0.36, 0.28, 0.2] : [0.66, 0.5, 0.3])); DEAD.mix.value = dark ? 0.8 : 0.75;   /* dead wood, dimmer at night */
    Object.values(plotsByName).forEach(g => g.userData.sel.m.color.set(dark ? '#a98bff' : '#6d44e0'));
  }
  setTheme(dark);

  /* ---------- every frame ---------- */
  let time = 0;
  function step(dt, { motion = true, camera = null, selected = null, hint = null } = {}) {
    if (motion) {
      time += dt;
      actors.forEach(a => { if (a.wrap.parent && a.wrap.parent.visible) a.update(dt); });
      spinners.forEach(s => { if (s.axis) s.obj.rotation[s.axis] += s.speed * dt; else s.obj.rotation.y = s.base + Math.sin(time * s.speed + s.phase) * s.swing; });
      cars.forEach(c => driveCar(c, dt));
    }
    /* live penthouses: their two eyes turn, slowly, to look at you */
    if (camera) buildings.forEach(b => { const e = b.userData.eyes; if (!e) return; const c = b.worldToLocal(camera.position.clone()).sub(e.position);
      const want = Math.atan2(c.x, c.z); let d = want - e.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); e.rotation.y += motion ? d * Math.min(1, dt * 2.5) : d; });
    /* the chosen building: its crown eases to violet and a violet ring rises round its lot, over 0.6 s */
    for (const name in plotsByName) {
      const g = plotsByName[name], s = g.userData.sel, want = name === selected ? 1 : hint && hint.has(name) ? 0.5 : 0;
      if (s.k !== want) {
        s.k = motion ? s.k + Math.sign(want - s.k) * Math.min(Math.abs(want - s.k), dt / 0.6) : want;
        s.m.opacity = s.k * 0.9; s.mesh.visible = s.k > 0.001;
        if (g.userData.building) g.userData.building.userData.setSelected(s.k);
      }
    }
  }
  /* a search leaves this project out (k 1) or brings it back (k 0): its lot stays, what stands on it sinks */
  function setSink(name, k) {
    const g = plotsByName[name]; if (!g) return;
    const b = g.userData.body, top = g.userData.top || 6;
    b.position.y = -k * (top + 1.5); b.visible = k < 0.999;
    cars.forEach(c => { if (c.name === name) c.w.visible = k < 0.5; });
  }

  /* ---------- the key: every kind of object, a picture of it, what it stands for, and where it stands ---------- */
  const PLOTS = placed.map(p => plotsByName[p.q.r.name]).filter(Boolean);
  const said = (re) => (g) => g.userData.notes.some(n => re.test(Array.isArray(n) ? n[1] : n));
  const Dq = (g) => g.userData.plan.q.D || null;
  const repoOf = (g) => g.userData.repo;
  const part = (where, id, name, means) => ({ key: `${where}:${id}`, name, means, thumb: { [where]: id }, has: g => !!(Dq(g) && Dq(g).parts[where].some(p => p.id === id)) });
  const inPlot = (test) => ({ find: test });
  const modelIs = (key) => (o) => o.userData.model === key;
  const KEY = [
    { id: 'building', title: 'The building', intro: 'Its shape comes from its files, kind and stage.', items: [
      { key: 'floors', name: 'Floors and footprint', means: 'More files, more floors. A bigger project, a wider footprint.', thumb: { example: true }, has: g => !!Dq(g) },
      ...[['round', 'Products and platforms, or WordPress (a theme keeps its dome\'s round plan).'], ['octa', 'AI and automation, or experiments and learning.'],
        ['soft', 'Tools and utilities (and every mobile or watch app, a slim slab).'], ['sharp', 'Client work, websites, or hosting and operations.']].map(([t, means]) =>
        ({ key: 'plan:' + t, name: 'Floor plan: ' + PLAN_TEXT[t], means: 'Its category, as on its hub card. ' + means, thumb: { svg: 'plan:' + t }, has: g => !!Dq(g) && Dq(g).plan.type === t })),
      { key: 'fh', name: 'Floor height', means: 'Taller floors for longer files: the lines of code in an average file.', thumb: { example: true }, has: said(/^Its floor height/) },
      { key: 'pace', name: 'Moving parts', means: 'Turbines, pinwheels, sensors and the crane turn faster the more of its files changed in the last month, and stand still when none did.', thumb: { roof: 'turbine' }, has: said(/^Its moving parts/) },
      { key: 'colour', name: 'Its own colour', means: 'Picked from its name, the same colour as its card in the hub.', thumb: { example: 3 }, has: g => !!Dq(g) },
      ...[['web-app', 'Pill-shaped penthouse', 'A web app, or a game.'], ['website', 'Pitched roof', 'A website.'], ['theme', 'Dome', 'A WordPress theme.'], ['plugin', 'Flat roof with a plug box', 'A plugin.'],
        ['docs', 'Vaulted roof', 'Documents.'], ['template', 'Stepped top', 'A template, made to be copied.'], ['scripts', 'Sawtooth roof', 'Scripts and a command line, a tooth for each of its scripts, up to six.'],
        ['mobile', 'Slim slab with a camera bump', 'A mobile or watch app.']].map(([k, name, means]) =>
        ({ key: 'kind:' + k, name, means: 'Its roof shows its kind: ' + means[0].toLowerCase() + means.slice(1), thumb: { example: true }, has: g => !!Dq(g) && (Dq(g).kind === k || (k === 'web-app' && Dq(g).kind === 'game')) })),
      ...[['explore', 'Crooked and half-timbered', 'Explore: a lab that grew as it went.'], ['build', 'Balconies and a solid base', 'Build: still being fitted out, balconies on every other floor.'],
        ['ship', 'Clean, stepping in', 'Ship: ready for people. It steps in wherever its language changes.'], ['run', 'Plain and solid', 'Run: built to last.']].map(([k, name, means]) =>
        ({ key: 'finish:' + k, name, means: 'The finish shows its stage. ' + means, thumb: { example: true }, has: g => !!Dq(g) && repoOf(g).stage === k && repoOf(g).category !== 'games' })),
      ...FORM_KEY.map(([f, lang]) => ({ key: 'form:' + f, name: FORM_TEXT[f][0].toUpperCase() + FORM_TEXT[f].slice(1), means: `${lang}. Its languages go up the building floor by floor, a window shape for each.`, thumb: { glyph: f }, has: g => !!Dq(g) && Dq(g).share.some(s => s.form === f) })),
      { key: 'win:now', name: 'Lilac windows', means: 'Files changed this week, a window for each share of them. Violet means now.', thumb: { block: 'code', b: { week: 6, now: 0.5 } }, has: said(/^Lilac windows/) },
      { key: 'win:old', name: 'Shuttered windows', means: 'Files nobody has touched for over a year.', thumb: { block: 'code', b: { shut: 0.55 } }, has: said(/^Shuttered windows/) },
      { key: 'frames', name: 'Picture frames', means: 'On the first floor: the pictures it holds.', thumb: { example: true }, has: said(/picture frames? on the first floor/) },
      { key: 'doors', name: 'Extra doors', means: 'Round the ground floor: one for every six web addresses it answers, up to eight.', thumb: { example: true }, has: said(/doors round the ground floor/) },
      { key: 'flag', name: 'A flag with its icon', means: 'Its own icon, flying on the roof.', thumb: { icon: true }, has: said(/A flag with its own icon/) },
    ] },
    { id: 'folders', title: 'Its folders', intro: 'A block round the tower for each of its main folders, sized by their files.', items:
      [['code', 'Block of code', 'A folder of code, its windows in the shape of its language.'], ['library', 'Library', 'A folder of documents: two storeys when it has over forty files.'], ['greenhouse', 'Glasshouse', 'A folder of tests.'],
       ['workshop', 'Workshop', 'Scripts and tools: a roof tooth for every six files.'], ['gallery', 'Gallery', 'Pictures and files to show: a picture for each image, up to four.'], ['store', 'Store', 'Data and old things: a silo for every ten data files, up to three.'], ['plant', 'Plant room', 'Config and deployment: a tank for every four files.'],
       ['dock', 'Loading dock', 'Other people\'s code, copied in: a crate for every hundred files.'], ['cinema', 'Cinema', 'Videos.'], ['studio', 'Studio', '3D models.']].map(([t, name, means]) =>
        ({ key: 'block:' + t, name, means, thumb: { block: t, b: t === 'code' ? { week: 0, now: 0 } : {} }, has: said(new RegExp(': ' + BLOCK_TEXT[t].replace(/[()]/g, '\\$&'))) })) },
    { id: 'roof', title: 'On the roof', intro: 'What its code uses, read from its files and dependencies.', items: [
      part('roof', 'dish', 'Satellite dish', 'One for each AI service it talks to.'),
      part('roof', 'chimney', 'Chimney', 'It runs its own server.'),
      part('roof', 'watertower', 'Water tower', 'It keeps a database: a ring for each table.'),
      part('roof', 'mast', 'Mast with pennants', 'A pennant for each outside service it uses.'),
      part('roof', 'pipes', 'Vent pipes', 'One for each of its npm scripts.'),
      { key: 'roof:units', name: 'Roof units', means: 'Its other dependencies: a unit for every ten.', thumb: { roof: 'units' }, has: g => !!Dq(g) && Dq(g).units > 0 },
      part('roof', 'clock', 'Clock', 'It runs jobs on a schedule.'),
      part('roof', 'chute', 'Hopper', 'It takes uploads.'),
      part('roof', 'atom', 'Atom', 'Built with React or Preact.'),
      part('roof', 'swirl', 'Swirl', 'Built with Svelte.'),
      part('roof', 'vee', 'A V', 'Built with Vue.'),
      part('roof', 'rocket', 'Rocket', 'Built with Astro.'),
      part('roof', 'rod', 'Lightning rod', 'Built with Vite.'),
      part('roof', 'turbine', 'Wind turbine', 'Styled with Tailwind.'),
      part('roof', 'globe', 'Globe', 'It draws in 3D.'),
      part('roof', 'antennas', 'Two linked masts', 'It talks live, as things happen.'),
      part('roof', 'barchart', 'Bar chart', 'It draws charts.'),
      part('roof', 'compass', 'Weathervane', 'It uses maps or where you are.'),
      part('roof', 'horn', 'Loudspeaker', 'It speaks, listens or plays sound.'),
      part('roof', 'aidome', 'Dome', 'It runs AI models on the machine itself.'),
      part('roof', 'belfry', 'Bell tower', 'It is a chat bot.'),
      part('roof', 'solar', 'Solar panel', 'It works offline, on its own power.'),
      part('roof', 'letters', 'Letter sign', 'It carries its own fonts.'),
      part('roof', 'observatory', 'Observatory', 'It keeps notebooks.'),
      part('roof', 'sensor', 'Anemometer', 'It reads a device or its sensors.'),
      part('roof', 'pinwheel', 'Pinwheel', 'It animates.'),
      { ...part('door', 'bunting', 'Bunting', 'It throws confetti.'), key: 'roof:bunting' },
    ] },
    { id: 'door', title: 'At the door', intro: 'How people come in and what it asks of them.', items: [
      part('door', 'padlock', 'Padlock', 'People sign in.'),
      part('door', 'awning', 'Striped awning', 'It takes payments.'),
      part('door', 'postbox', 'Pillar box', 'It sends or reads email.'),
      part('door', 'letterbox', 'Letterbox', 'It has forms to fill in.'),
      part('door', 'readme', 'Sign on the path', 'Its README: bigger for more words, a line for each heading.'),
      part('door', 'plaque', 'Plaque', 'Its licence.'),
      part('door', 'topiary', 'Clipped hedges', 'It keeps its code tidy (a linter or formatter).'),
      part('door', 'bollards', 'Bollards', 'It guards its door against attacks.'),
      part('door', 'ramp', 'Ramp', 'It is tested for accessibility.'),
      part('door', 'cctv', 'Camera on the corner', 'It uses your camera.'),
    ] },
    { id: 'yard', title: 'In the yard', intro: 'What it makes and keeps.', items: [
      part('yard', 'obelisk', 'Obelisk', 'As tall as its longest file.'),
      part('yard', 'cones', 'Cones', 'Its TODO and FIXME notes: a cone for every five.'),
      part('yard', 'notice', 'Notice board', 'Its documents and slides.'),
      part('yard', 'puppet', 'Puppet booth', 'It drives a web browser by itself.'),
      part('yard', 'easel', 'Easel', 'It makes pictures.'),
      part('yard', 'press', 'Printing press', 'It turns text into pages.'),
      part('yard', 'camera', 'Film camera', 'It makes video.'),
      part('yard', 'silo', 'Silo', 'It crunches numbers.'),
      part('yard', 'net', 'Net', 'It reads other websites, feeds or mail.'),
      part('yard', 'sundial', 'Sundial', 'It works with dates.'),
      part('yard', 'flags', 'Flags', 'It speaks more than one language: a flag for each language file, or two when its code does not say how many.'),
      part('yard', 'containers', 'Shipping containers', 'It runs in Docker.'),
      part('yard', 'conveyor', 'Conveyor belt', 'It has a build pipeline: a parcel for each workflow.'),
      part('yard', 'crates', 'Crates of ledgers', 'It keeps spreadsheets.'),
      part('yard', 'sculpture', 'Sculpture', 'It holds 3D models.'),
      part('yard', 'cinema', 'Open-air screen', 'It holds videos, or brings films into a media app.'),
      part('yard', 'dock', 'Loading dock', 'It carries other people\'s code: a crate for every hundred files.'),
      part('yard', 'shed', 'Garden shed', 'It keeps things in your browser.'),
      part('yard', 'abacus', 'Abacus', 'It counts AI tokens.'),
      part('yard', 'greenhouse', 'Small glasshouse', 'Test files kept among its code.'),
    ] },
    { id: 'grounds', title: 'Its grounds', intro: 'The same few things for every project, in its own numbers.', items: [
      { key: 'g:tree', name: 'Trees', means: 'One for each month someone worked on it (the last ten), taller for more commits that month. The kind of tree is its district. Dead brown on a retired lot.', thumb: inPlot(o => /tree_001|fir_001|Palm_03|Pine_01/.test(o.userData.model || '')), has: g => grounds(repoOf(g)).some(x => x.sec === 'Its history' && /tree|Palm|Pine/.test(x.key)) },
      { key: 'g:bush', name: 'Bushes', means: 'One for each person who has committed to it, up to four. Dead brown on a retired lot.', thumb: inPlot(o => /Bush_/.test(o.userData.model || '')), has: g => grounds(repoOf(g)).some(x => /Bush_/.test(x.key)) },
      { key: 'g:logs', name: 'Woodpile', means: 'A log for every 5,000 lines of code, up to six.', thumb: inPlot(modelIs('Fantasy_Free/log_001')), has: g => grounds(repoOf(g)).some(x => /log_001/.test(x.key)) },
      { key: 'g:rock', name: 'Boulders', means: 'One for every 20 MB on disk, up to five.', thumb: inPlot(o => /Rock/.test(o.userData.model || '')), has: g => grounds(repoOf(g)).some(x => /Rock/.test(x.key)) },
      { key: 'g:box', name: 'Boxes', means: 'One for every ten data files (JSON, YAML, SQL), up to five.', thumb: inPlot(modelIs('Fantasy_Free/box_001')), has: g => grounds(repoOf(g)).some(x => /box_001/.test(x.key)) },
      { key: 'g:cart', name: 'Handcart', means: 'Its code fetches from other servers.', thumb: inPlot(modelIs('Fantasy_Free/cart_001')), has: g => grounds(repoOf(g)).some(x => /cart_001/.test(x.key)) },
      { key: 'g:graves', name: 'Graveyard', means: 'Retired: a headstone for each dependency it left behind, up to eight, named in its panel.', thumb: inPlot(modelIs('made:graveyard')), has: g => grounds(repoOf(g)).some(x => x.grave) },
      { key: 'g:wreck', name: 'Wrecked car', means: 'Retired, and made for the web (a web app or a website): it runs nowhere now.', thumb: inPlot(modelIs('Apocalypse_Free/Apocalypse_Car')), has: g => grounds(repoOf(g)).some(x => /Apocalypse_Car/.test(x.key || '')) },
      { key: 'g:lamp', name: 'Street lamps', means: 'At its gate: one for every 50 files changed in the last month, up to four.', thumb: inPlot(modelIs('Cartoon_City_Free/Spotlight_02')), has: g => grounds(repoOf(g)).some(x => x.lamp) },
    ] },
    { id: 'people', title: 'Its people', intro: 'The person at the door is its stack.', items: [
      ...Object.entries(RESIDENT).map(([id, Rz]) => { const [who, what] = Rz.text.split(': '); return { key: 'res:' + id, name: who, means: what[0].toUpperCase() + what.slice(1) + '.',
        thumb: inPlot(o => o.userData.model === OUTFIT[Rz.pick][0] || o.userData.model === 'resident:' + OUTFIT[Rz.pick][0]), has: g => repoOf(g).residents.includes(id) }; }),
      { key: 'tourists', name: 'Tourist', means: 'Walking round: it is live at a public address.', thumb: inPlot(modelIs('Casino_Free/75')), has: g => !!repoOf(g).live },
      { key: 'zombies', name: 'Zombies', means: 'Its own people, green, arms out, shambling round the lot: retired, its code still on GitHub but nobody working on it.', thumb: inPlot(o => !!o.userData.zombie), has: g => repoOf(g).status === 'retired' && repoOf(g).residents.length > 0 },
      { key: 'guard', name: 'Security guard', means: 'At the gate: it needs keys (it has a .env.example).', thumb: inPlot(modelIs('Casino_Free/18_Security')), has: g => !!repoOf(g).guard },
    ] },
    { id: 'state', title: 'Its state', intro: 'Violet means live, in progress or now. Dust means paused. Grime, ivy and zombies mean retired.', items: [
      { key: 'eyes', name: 'Two violet eyes', means: 'Its status is live: on a web app\'s penthouse, turning to look at you; standing on other roofs. A tourist and a car come only when it also has a public address.', thumb: { eyes: true }, has: said(/violet eyes/) },
      { key: 'crane', name: 'Floors going up, scaffolding and a crane', means: 'In progress: its top floors are still being built, with scaffolding round them, a tower crane and a lilac ring.', thumb: { crane: true }, has: g => repoOf(g).status === 'in-progress' && !!g.userData.building && !['seed', 'casino'].includes(g.userData.plan.q.type) },
      { key: 'tent', name: 'Tent', means: 'Experimental, with a pale lilac ring on the roof.', thumb: inPlot(modelIs('Military_Free/Tent_002')), has: g => repoOf(g).status === 'experimental' },
      { key: 'barrier', name: 'Barrier and shutters', means: 'Paused: a barrier across the path, shutters on every window, its colours gathering dust.', thumb: inPlot(modelIs('Apocalypse_Free/Road_Barrier_01')), has: g => repoOf(g).status === 'paused' },
      { key: 'retired', name: 'Barricade, down a dirt lane', means: 'Retired: a barricade at the gate, its lot gone to dirt.', thumb: inPlot(modelIs('Apocalypse_Free/Concrete_Fence')), has: g => repoOf(g).status === 'retired' },
      { key: 'ruin', name: 'Grimy, boarded up and overgrown', means: 'Retired: its colours gone grimy and its top floor broken open, a floor fallen in for every two years since it was made, with a heap of rubble for each. Its windows boarded up in the same share as its files untouched for a year, the rest broken, and ivy as high.', thumb: { tower: D => D.win.shut || 0 }, has: g => repoOf(g).status === 'retired' && !repoOf(g).nocode && !!g.userData.building && !['seed', 'casino'].includes(g.userData.plan.q.type) },
      ...[['Seedling', 'Seedling', 'Under 90 days old.'], ['Growing', 'Growing plant', 'Under a year old.'], ['Mature', 'Mature plant', 'A year old or more.']].map(([k, name, means]) =>
        ({ key: 'plant:' + k, name, means: 'A pot plant by the door shows its age. ' + means, thumb: inPlot(o => new RegExp(`_${k}$`).test(o.userData.model || '')), has: g => !repoOf(g).nocode && !(repoOf(g).status === 'retired' || repoOf(g).status === 'paused') && (k === 'Seedling' ? repoOf(g).age < 90 : k === 'Growing' ? repoOf(g).age >= 90 && repoOf(g).age < 365 : repoOf(g).age >= 365) })),
      { key: 'plant:withered', name: 'Withered plant', means: 'Paused or retired. The kind of plant is its district.', thumb: inPlot(o => /_Withered$/.test(o.userData.model || '')), has: g => !repoOf(g).nocode && (repoOf(g).status === 'retired' || repoOf(g).status === 'paused') },
      { key: 'brazier', name: 'Brazier', means: 'Something to fix.', thumb: inPlot(modelIs('Inferno_World_Free/Brazier_002')), has: g => repoOf(g).problems.length > 0 },
      ...Object.entries(BIN).map(([ext, [key, text]]) => { const [bin, what] = text.split(': '); return { key: 'bin:' + ext, name: bin[0].toUpperCase() + bin.slice(1), means: what[0].toUpperCase() + what.slice(1) + ` (${ext}).`, thumb: inPlot(modelIs(key)), has: g => !!repoOf(g).rubbish[ext] }; }),
      { key: 'busstop', name: 'Bus stop', means: 'It has a demo you can try in the hub.', thumb: inPlot(modelIs('Cartoon_City_Free/Bus_Stop_02')), has: g => !!repoOf(g).demo },
      { key: 'casino', name: 'Slot machines under a neon sign', means: 'A game: a machine for every ten of its files, up to six.', thumb: inPlot(o => /Slot_Machine_01/.test(o.userData.model || '')), has: g => g.userData.plan.q.type === 'casino' },
      { key: 'unread', name: 'An empty shell', means: 'Not read yet: one floor and none of its own people, until its files are read. Its panel says why.', thumb: { tower: () => 0 }, has: g => !!(repoOf(g).read && repoOf(g).read.level === 'list') },
      { key: 'seed', name: 'Soil and a seed packet', means: 'Notes or a plan, no code yet.', thumb: inPlot(o => /Seeds_/.test(o.userData.model || '')), has: g => g.userData.plan.q.type === 'seed' },
    ] },
    { id: 'town', title: 'The town', intro: 'Nothing is there for decoration.', items: [
      { key: 'path', name: 'Its plot and path', means: 'Each project has its own plot, sized to fit what stands on it, and a path from its door to the road. Where it joins the road is its stage; one with no category on its card yet joins Build, and its panel says so.', thumb: { svg: 'path' } },
      { key: 'road', name: 'The road', means: 'The way from idea to live, a stretch for each stage. Pick it to see the whole City.', thumb: { svg: 'road' }, act: 'home' },
      { key: 'cards', name: 'District cards', means: 'The four stages: Explore, Build, Ship and Run.', thumb: { svg: 'card' }, act: 'district' },
      { key: 'lanes', name: 'Dirt lanes', means: 'Off the road: where retired projects go.', thumb: { svg: 'lane' }, has: g => repoOf(g).status === 'retired' },
      ...Object.entries(CAR).map(([host, [key, where]]) => ({ key: 'car:' + host, name: { vercel: 'Futuristic car', pages: 'Van', own: 'Car' }[host], means: `On the road: a live project that runs on ${where}. It sets off from its own plot, drives faster the more of its files changed in the last month (passing slower cars in the other lane), and takes you to its project when picked.`, thumb: { car: key }, has: g => !!repoOf(g).live && repoOf(g).host === host })),
      { key: 'bot', name: 'The bot', means: 'HelloWorld itself, your guide. It swims the road from stage to stage and comes to whatever you pick.', thumb: { bot: true }, act: 'bot' },
    ] },
  ];
  KEY.forEach(s => s.items.forEach(it => { it.plots = it.has ? PLOTS.filter(g => { try { return it.has(g); } catch (e) { return false; } }) : null; }));
  const byKey = Object.create(null); KEY.forEach(s => s.items.forEach(it => { byKey[it.key] = it; }));

  /* the key's pictures: a small renderer of its own, with the City's light, drawn on demand and kept per theme */
  let thumbR = null, tScene = null, tCam = null, tSun = null, tHemi = null;
  const thumbs = Object.create(null);
  const exampleOf = (it, k = 0) => { const ok = (it.plots || []).filter(g => repoOf(g).status !== 'retired' && repoOf(g).status !== 'paused' && g.userData.building); return ok[k % Math.max(1, ok.length)] || (it.plots || []).find(g => g.userData.building); };
  function snap(obj, side = 0.35, focus = null, wide = 1) {
    obj.updateMatrixWorld(true);
    const box = focus && focus.isBox3 ? focus.clone().applyMatrix4(obj.matrixWorld) : new THREE.Box3().setFromObject(focus || obj); if (box.isEmpty()) return '';
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const dir = VIEW_DIR.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), side).normalize();
    const r = Math.max(size.x, size.y, size.z) * 0.62 * wide + 0.05;
    const dist = r / Math.tan(THREE.MathUtils.degToRad(tCam.fov / 2));
    tCam.position.copy(c).addScaledVector(dir, dist); tCam.near = dist / 20; tCam.far = dist * 4; tCam.updateProjectionMatrix(); tCam.lookAt(c);
    tSun.position.copy(c).add(new THREE.Vector3(0.6, 1, 0.45).multiplyScalar(dist)); tSun.target.position.copy(c); tSun.target.updateMatrixWorld();
    thumbR.render(tScene, tCam);
    return thumbR.domElement.toDataURL('image/png');
  }
  function borrow(obj, side, focus, wide) {   /* draw a real object from the City: borrow it for a moment, then put it back where it was */
    const parent = obj.parent, i = parent ? parent.children.indexOf(obj) : -1, vis = obj.visible;
    obj.visible = true; tScene.add(obj); const url = snap(obj, side, focus, wide); obj.visible = vis;
    if (parent) { parent.add(obj); parent.children.splice(parent.children.length - 1, 1); parent.children.splice(i, 0, obj); }
    return url;
  }
  function findIn(root, test) { let hit = null; root.traverse(o => { if (!hit && o !== root && test(o)) hit = o; }); return hit; }
  function drawThumb(it, botObj) {
    const T = it.thumb || {}, theme = dark ? 'dark' : 'light';
    if (T.glyph || T.svg) return '';
    if (T.roof || T.yard || T.door || T.block || T.crane) { const g = preview(T, theme); if (!g) return ''; tScene.add(g); const url = snap(g, T.side ?? 0.35); tScene.remove(g); g.userData.dispose(); return url; }
    if (T.eyes) { const g = exampleOf(it), e = g && g.userData.building.userData.eyes; return e ? borrow(g.userData.building, 0.15, e, 3.4) : ''; }
    if (T.example) { const g = exampleOf(it, T.example === true ? 0 : T.example); return g ? borrow(g.userData.building, 0.2) : ''; }
    if (T.tower) {   /* just its tower, not its blocks: the one that shows it best */
      const g = (it.plots || []).filter(x => Dq(x)).sort((a, b) => T.tower(Dq(b)) - T.tower(Dq(a)))[0]; if (!g) return '';
      const D = Dq(g), b = g.userData.building, topY = new THREE.Box3().setFromObject(b.children[0]).max.y - b.getWorldPosition(new THREE.Vector3()).y;
      return borrow(b, 0.25, new THREE.Box3(new THREE.Vector3(-D.w / 2, 0, -D.d / 2), new THREE.Vector3(D.w / 2, topY, D.d / 2)), 1.05);
    }
    if (T.icon) { const g = exampleOf(it); return g ? ICONS[repoOf(g).name] || '' : ''; }
    if (T.find) { for (const g of it.plots || []) { const o = findIn(g, T.find); if (o) return borrow(o); } return ''; }
    if (T.car) { const c = cars.find(x => x.w.userData.model === T.car); return c ? borrow(c.w) : ''; }
    if (T.bot && botObj) return borrow(botObj, 0.1);
    return '';
  }
  function keyPicture(key, botObj) {
    const it = byKey[key]; if (!it) return '';
    const id = key + '|' + (dark ? 'dark' : 'light');
    if (id in thumbs) return thumbs[id];
    if (!thumbR) {
      thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      thumbR.setPixelRatio(1); thumbR.setSize(120, 120); thumbR.setClearColor(0x000000, 0); thumbR.toneMapping = THREE.NoToneMapping;
      tScene = new THREE.Scene(); tCam = new THREE.PerspectiveCamera(24, 1, 0.05, 2000);
      tHemi = new THREE.HemisphereLight('#ffffff', '#d9d6e3', 2.25); tSun = new THREE.DirectionalLight('#ffffff', 1.3);
      tSun.position.set(0.6, 1, 0.45); tScene.add(tHemi, tSun, tSun.target);
    }
    tHemi.color.set(dark ? '#c4bce6' : '#ffffff'); tHemi.groundColor.set(dark ? '#241f34' : '#d9d6e3');
    let url = '';
    try { url = drawThumb(it, botObj); } catch (e) { console.warn('City: key picture', key, e); }
    return (thumbs[id] = url);
  }
  /* the key, for the page: sections and items with how many projects have each, in the order they stand along the road */
  function keyData() {
    return KEY.map(s => ({ id: s.id, title: s.title, intro: s.intro, items: s.items.map(it => ({ key: it.key, name: it.name, means: it.means,
      n: it.plots ? it.plots.length : null, plots: it.plots ? it.plots.map(g => repoOf(g).name) : null, act: it.act || null,
      glyph: (it.thumb && it.thumb.glyph) || null, svg: (it.thumb && it.thumb.svg) || null })) }));
  }

  function dispose() {
    /* only what this town made: the kit's models and the generator's shared material stay for the next one */
    world.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
    themed.forEach((_, m) => m.dispose());
    Object.values(plotsByName).forEach(g => g.userData.sel.m.dispose());
    if (thumbR) { thumbR.dispose(); thumbR.forceContextLoss(); thumbR = null; }
    actors.length = 0; cars.length = 0;
  }

  say({ step: 'done', done: placed.length, total: placed.length });
  return {
    world, span, ring, plotsByName, placed, districts, lanes: laneList, cars, actors, pickables, buildings,
    stopAt: (s) => { const a = ring.at(s); return [a.p[0], a.p[1]]; },
    step, setTheme, setSink, keyData, keyPicture,
    notes: (name) => { const g = plotsByName[name]; return g ? g.userData.notes.slice() : []; },
    dispose,
  };
}

/* The kit's files and their sizes, for the loading screen before anything is built. */
/* ---------- the key's drawn pictures (the page shows them; their colours are the page's CSS variables) ---------- */
export const keyGlyph = (f, size = 14) => {
  const s = { pill: '<rect x="7" y="2" width="6" height="15" rx="3"/>', pills: '<rect x="2.5" y="2" width="6" height="15" rx="3"/><rect x="11.5" y="2" width="6" height="15" rx="3"/>', arch: '<path d="M5 18V8a5 5 0 0 1 10 0v10z"/>',
    slit: '<rect x="8.5" y="1" width="3" height="18" rx="1"/>', square: '<rect x="4" y="4" width="12" height="12" rx="2"/>', round: '<circle cx="10" cy="10" r="6.5"/>', strip: '<rect x="1" y="7" width="18" height="6" rx="3"/>' }[f];
  return `<svg viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true">${s}</svg>`;
};
export const KEY_SVG = {
  road: '<svg viewBox="0 0 56 56"><path d="M6 40c10-20 34-28 44-18" fill="none" stroke="var(--road)" stroke-width="9" stroke-linecap="round"/></svg>',
  lane: '<svg viewBox="0 0 56 56"><path d="M8 44c14-6 26-18 40-30" fill="none" stroke="var(--mist)" stroke-width="6" stroke-linecap="round"/><path d="M8 44c14-6 26-18 40-30" fill="none" stroke="var(--dim)" stroke-width="1" stroke-dasharray="3 4" opacity=".6"/></svg>',
  'plan:round': '<svg viewBox="0 0 56 56"><circle cx="28" cy="28" r="19" fill="var(--card)" stroke="var(--line-solid)" stroke-width="2"/></svg>',
  'plan:octa': '<svg viewBox="0 0 56 56"><path d="M20 9h16l11 11v16L36 47H20L9 36V20z" fill="var(--card)" stroke="var(--line-solid)" stroke-width="2"/></svg>',
  'plan:soft': '<svg viewBox="0 0 56 56"><rect x="9" y="12" width="38" height="32" rx="9" fill="var(--card)" stroke="var(--line-solid)" stroke-width="2"/></svg>',
  'plan:sharp': '<svg viewBox="0 0 56 56"><rect x="9" y="12" width="38" height="32" rx="1.5" fill="var(--card)" stroke="var(--line-solid)" stroke-width="2"/></svg>',
  path: '<svg viewBox="0 0 56 56"><rect x="18" y="8" width="20" height="14" rx="2" fill="var(--card)" stroke="var(--line-solid)"/><rect x="24" y="22" width="8" height="28" fill="var(--mist)"/><rect x="4" y="48" width="48" height="6" rx="3" fill="var(--road)"/></svg>',
  card: '<svg viewBox="0 0 56 56"><rect x="6" y="16" width="44" height="24" rx="12" fill="var(--card)" stroke="var(--line-solid)"/><rect x="13" y="25" width="10" height="5" rx="2.5" fill="#6d44e0"/><rect x="26" y="25" width="17" height="5" rx="2.5" fill="var(--text)" opacity=".7"/></svg>',
};

/* Start the kit's files loading before the town is built (while the facts are read), with progress. */
export async function preloadKit(onProgress = () => {}) {
  const kit = await kitJson();
  watchKit(kit, onProgress);
  return kitInfo();
}
function watchKit(kit, say) {
  const kitTotal = Object.values(kit.files).reduce((a, b) => a + b, 0);
  onBytes = () => { const got = Object.values(bytes.files).reduce((a, b) => a + b, 0); try { say({ step: 'models', done: Math.min(got, kitTotal), total: kitTotal, files: Object.keys(kit.files).length, loaded: Object.keys(bytes.files).filter(f => bytes.files[f] >= kit.files[f]).length }); } catch (e) { /* the page's business */ } };
  Object.keys(kit.files).forEach(f => kitFile(kit, f).catch(() => {}));
  onBytes();
}
export async function kitInfo() { const k = await kitJson(); return { files: k.files, total: Object.values(k.files).reduce((a, b) => a + b, 0) }; }
