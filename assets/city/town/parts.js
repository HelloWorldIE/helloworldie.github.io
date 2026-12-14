/* The City's parts: one small model for every thing a project can be made of or can do, each read
   from its files (see the RULES in procedural.js). Every part is drawn in the building's own colour,
   its shades and the paper tones, matte, at the origin, standing on y = 0 and facing +z (out, or to
   the road). A part builder takes the kit (K), the colours (c: c.own(k) a shade of the building's
   colour, lighter for k > 0; c.T(role) a brand tone) and options (o: o.n a count, o.s a scale). */
import * as THREE from '../../vendor/three/three.module.min.js';
import { box, cyl, prism, roundRect, clamp } from './geom.js?v=1';

const sphere = (r, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h);
const dome = (r, n = 16) => new THREE.SphereGeometry(r, n, 8, 0, Math.PI * 2, 0, Math.PI / 2);
const torus = (r, t, n = 28) => new THREE.TorusGeometry(r, t, 6, n);
const cone = (r, h, n = 12) => new THREE.ConeGeometry(r, h, n).translate(0, h / 2, 0);
const tri = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.lineTo(-w / 2, 0); return s; };
const pole = (K, c, h, at = [0, 0, 0], r = 0.09) => K.add(cyl(r, r, h, 8), at, c.T('body2'));
const at = (K, x, y, z, ry = 0, f) => { K.push(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)); f(); K.pop(); };

/* footprints (the radius each part needs) */
export const SIZE = {
  dish: 1.3, chimney: 0.9, watertower: 1.6, clock: 1.2, chute: 1.0, atom: 1.3, globe: 1.2, rod: 0.6, turbine: 1.6, swirl: 1.0, vee: 1.1,
  rocket: 1.0, antennas: 1.5, barchart: 1.2, compass: 0.9, horn: 1.0, aidome: 1.4, belfry: 1.1, solar: 1.6, mast: 0.9, letters: 1.6,
  observatory: 1.5, pipes: 1.3, sensor: 0.9, pinwheel: 0.8, units: 1.2,
  puppet: 1.5, easel: 1.1, press: 1.4, camera: 1.2, silo: 1.6, net: 1.6, sundial: 0.9, flags: 1.6, cones: 1.5, obelisk: 1.0, garden: 0,
  notice: 1.4, containers: 2.0, conveyor: 2.4, crates: 1.3, sculpture: 1.3, cinema: 2.4, dock: 2.4, shed: 1.6, abacus: 1.1, greenhouse: 2.2, lectern: 0.8,
};

export const PARTS = {
  /* ---------- on the roof ---------- */
  dish(K, c, o) {          // a satellite dish for each AI it talks to
    pole(K, c, 1.0, [0, 0, 0], 0.14);
    at(K, 0, 1.0, 0, 0, () => {
      const g = new THREE.SphereGeometry(1.05, 18, 6, 0, Math.PI * 2, 0, 0.75).rotateX(-Math.PI / 2 - 0.6).translate(0, 0.6, 0.3);
      K.add(g, null, c.T('body'));
      /* its inside: the bowl drawn again, mirrored (so it faces in) with its normals turned in, so it shows from the open side too */
      const inner = g.clone().scale(-1, 1, 1), nm = inner.getAttribute('normal').array;
      for (let i = 0; i < nm.length; i++) nm[i] = -nm[i];
      K.add(inner, null, c.T('body2'));
      K.add(cyl(0.05, 0.05, 1.0, 6).rotateX(-0.95), [0, 0.55, 0.35], c.own(-0.35));
      K.add(sphere(0.12), [0, 1.2, 0.95], c.own(-0.35));
    });
  },
  chimney(K, c) {          // it runs its own server: a chimney, with steam
    K.add(cyl(0.55, 0.62, 2.8, 14), null, c.own(-0.22));
    K.add(cyl(0.68, 0.68, 0.25, 14), [0, 2.8, 0], c.T('body'));
    [[0, 3.6, 0.55], [0.25, 4.35, 0.42], [-0.1, 5.0, 0.32]].forEach(([x, y, r]) => K.add(sphere(r, 10, 8), [x, y, 0], c.T('body')));
  },
  watertower(K, c, o) {    // a database: one ring for each table (up to twelve)
    const h = 2.0 + Math.min(12, o.n || 0) * 0.12, r = 1.05;
    for (const [x, z] of [[-0.7, -0.7], [0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]]) K.add(cyl(0.08, 0.08, 1.4, 6), [x, 0, z], c.own(-0.4));
    K.add(cyl(r, r, h, 20), [0, 1.4, 0], c.own(0.1));
    const rings = Math.min(12, o.n || 0);   /* a ring for each table; none when it does not say */
    for (let i = 0; i < rings; i++) K.add(torus(r + 0.03, 0.045, 24).rotateX(Math.PI / 2), [0, 1.4 + (i + 0.5) * h / rings, 0], c.own(-0.35));
    K.add(cone(r * 1.12, 0.8, 20), [0, 1.4 + h, 0], c.own(-0.25));
  },
  clock(K, c) {            // it runs jobs on a schedule: a clock
    K.add(box(0.5, 1.4, 0.5), null, c.own(-0.25));
    K.add(cyl(0.95, 0.95, 0.2, 28).rotateX(Math.PI / 2), [0, 2.2, 0], c.own(-0.3));
    K.add(cyl(0.82, 0.82, 0.22, 28).rotateX(Math.PI / 2), [0, 2.2, 0.02], c.T('body'));
    K.add(box(0.09, 0.6, 0.05), [0, 2.2, 0.15], c.T('door'));
    K.add(box(0.45, 0.09, 0.05).translate(0.2, 0, 0), [0, 2.2, 0.15], c.T('door'));
  },
  chute(K, c) {            // it takes uploads: a hopper
    K.add(box(0.9, 0.9, 0.9), null, c.own(-0.2));
    K.add(new THREE.CylinderGeometry(0.95, 0.35, 1.0, 4, 1, true).rotateY(Math.PI / 4).translate(0, 1.4, 0), null, c.own(0.15));
  },
  atom(K, c) {             // React: an atom
    K.add(cyl(0.35, 0.45, 0.5, 12), null, c.T('body2'));
    K.add(sphere(0.28), [0, 1.5, 0], c.own(-0.35));
    for (let i = 0; i < 3; i++) K.add(torus(1.0, 0.06, 40).scale(1, 0.38, 1).rotateZ(i * Math.PI / 3).rotateX(Math.PI / 2), [0, 1.5, 0], c.own(-0.25));
  },
  globe(K, c) {            // it draws in 3D: a globe on a stand
    K.add(cyl(0.45, 0.55, 0.3, 14), null, c.T('body2')); K.add(cyl(0.07, 0.07, 0.6, 8), [0, 0.3, 0], c.own(-0.3));
    K.add(new THREE.IcosahedronGeometry(0.85, 1), [0, 1.65, 0], c.own(0.25));
    K.add(torus(1.0, 0.06, 36).rotateY(Math.PI / 2).rotateX(0.4), [0, 1.65, 0], c.own(-0.3));
  },
  rod(K, c) {              // built with Vite: a lightning rod
    K.add(cyl(0.08, 0.1, 3.0, 8), null, c.own(-0.35));
    const s = new THREE.Shape(); [[0.1, 0], [-0.25, 0.55], [0.02, 0.55], [-0.15, 1.1], [0.3, 0.4], [0.03, 0.4], [0.25, 0]].forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y));
    K.add(prism(s, 0.12), [0, 2.4, 0], c.own(-0.2));
  },
  turbine(K, c, o) {       // styled with Tailwind: a wind turbine (its blades turn)
    K.add(cyl(0.09, 0.16, 3.4, 10), null, c.T('body'));
    K.add(box(0.36, 0.36, 0.7), [0, 3.25, 0], c.T('body'));
    K.mover('turbine', [0, 3.43, 0.4], 'z', 1.1, () => {
      K.add(sphere(0.16), null, c.T('body2'));
      for (let i = 0; i < 3; i++) K.add(box(0.16, 1.55, 0.05).translate(0, 0.1, 0).rotateZ(i * Math.PI * 2 / 3), null, c.T('body'));
    });
  },
  swirl(K, c) {            // Svelte: a swirl
    const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * Math.PI * 2.2; pts.push(new THREE.Vector3(Math.sin(a) * 0.7 * (1 - t * 0.3), 0.4 + t * 2.0, Math.cos(a) * 0.25)); }
    K.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.17, 8), null, c.own(-0.2));
    K.add(cyl(0.45, 0.5, 0.35, 12), null, c.T('body2'));
  },
  vee(K, c) {              // Vue: a V
    K.add(box(1.4, 0.3, 0.6), null, c.T('body2'));
    K.add(box(0.32, 1.8, 0.32).rotateZ(0.42), [-0.38, 0.25, 0], c.own(-0.25)); K.add(box(0.32, 1.8, 0.32).rotateZ(-0.42), [0.38, 0.25, 0], c.own(0.05));
  },
  rocket(K, c) {           // Astro: a rocket on its pad
    K.add(cyl(0.9, 0.9, 0.2, 16), null, c.T('body2'));
    K.add(cyl(0.38, 0.38, 1.8, 16), [0, 0.5, 0], c.T('body')); K.add(cone(0.38, 0.8, 16), [0, 2.3, 0], c.own(-0.3));
    for (let i = 0; i < 3; i++) K.add(prism(tri(0.6, 0.7), 0.08).rotateY(i * Math.PI * 2 / 3).translate(0, 0.5, 0), null, c.own(-0.3));
    K.add(cyl(0.12, 0.12, 0.05, 12).rotateX(Math.PI / 2), [0, 1.7, 0.39], c.T('glass'));
  },
  antennas(K, c) {         // it talks live (WebSockets): two masts and a link
    K.add(cyl(0.07, 0.1, 2.6, 8), [-0.9, 0, 0], c.own(-0.3)); K.add(cyl(0.07, 0.1, 2.0, 8), [0.9, 0, 0], c.own(-0.3));
    K.add(sphere(0.18), [-0.9, 2.6, 0], c.T('body')); K.add(sphere(0.18), [0.9, 2.0, 0], c.T('body'));
    K.add(cyl(0.025, 0.025, 1.9, 4).rotateZ(Math.PI / 2 - 0.32), [0, 2.3, 0], c.T('body3'));
  },
  barchart(K, c) {         // it draws charts
    K.add(box(1.9, 0.18, 0.8), null, c.T('body2'));
    [[0.6, -0.6], [1.2, 0], [1.75, 0.6]].forEach(([h, x], i) => K.add(box(0.42, h, 0.5), [x, 0.18, 0], c.own(-0.1 - i * 0.12)));
  },
  compass(K, c) {          // it shows maps, or knows where you are: a weathervane
    K.add(cyl(0.06, 0.08, 2.6, 8), null, c.own(-0.35));
    K.add(box(1.4, 0.07, 0.07), [0, 2.1, 0], c.own(-0.35)); K.add(box(0.07, 0.07, 1.4), [0, 2.1, 0], c.own(-0.35));
    const s = new THREE.Shape(); [[-0.8, 0.06], [0.35, 0.06], [0.35, 0.22], [0.8, 0], [0.35, -0.22], [0.35, -0.06], [-0.8, -0.06], [-0.95, -0.25], [-0.95, 0.25]].forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y));
    K.add(new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }).translate(0, 0, -0.03), [0, 2.6, 0], c.own(-0.2));
  },
  horn(K, c) {             // it speaks or plays sound: a loudspeaker horn
    pole(K, c, 1.7, [0, 0, 0], 0.09);
    K.add(new THREE.CylinderGeometry(0.75, 0.14, 1.2, 18, 1, true).rotateX(Math.PI / 2 + 0.3), [0, 1.85, 0.35], c.T('body'));
    K.add(cyl(0.2, 0.2, 0.45, 10).rotateX(Math.PI / 2 + 0.3), [0, 1.65, -0.15], c.own(-0.3));
  },
  aidome(K, c) {           // it runs AI models on the machine
    K.add(cyl(1.15, 1.15, 0.5, 24), null, c.T('body2'));
    K.add(dome(1.05, 24), [0, 0.5, 0], c.own(0.2));
    K.add(torus(1.06, 0.06, 32).rotateX(Math.PI / 2), [0, 0.9, 0], c.own(-0.3)); K.add(torus(0.75, 0.05, 28).rotateX(Math.PI / 2), [0, 1.25, 0], c.own(-0.3));
  },
  belfry(K, c) {           // it is a chat bot: a bell tower
    for (const [x, z] of [[-0.55, -0.55], [0.55, -0.55], [0.55, 0.55], [-0.55, 0.55]]) K.add(box(0.18, 1.6, 0.18), [x, 0, z], c.own(-0.2));
    K.add(new THREE.ConeGeometry(1.0, 0.9, 4).rotateY(Math.PI / 4).translate(0, 2.05, 0), null, c.own(-0.3));
    const p = []; [[0, 0.62], [0.2, 0.6], [0.3, 0.4], [0.36, 0.1], [0.46, 0]].forEach(([x, y]) => p.push(new THREE.Vector2(x, y)));
    K.add(new THREE.LatheGeometry(p, 16), [0, 0.85, 0], c.own(-0.35));
  },
  solar(K, c, o) {         // it works offline: solar panels, its own power
    const n = clamp(o.n || 1, 1, 3);
    for (let i = 0; i < n; i++) at(K, (i - (n - 1) / 2) * 1.15, 0, 0, 0, () => {
      K.add(box(0.1, 0.5, 0.1), [0, 0, -0.3], c.T('body2'));
      K.add(box(1.0, 0.06, 1.5).rotateX(-0.45), [0, 0.55, 0], c.T('glass'));
      K.add(box(1.05, 0.04, 0.05).rotateX(-0.45), [0, 0.56, 0], c.T('body'));
    });
  },
  mast(K, c, o) {          // the outside services its code calls: a pennant for each
    const n = clamp(o.n || 1, 1, 7), h = 2.2 + n * 0.55;
    K.add(cyl(0.07, 0.1, h, 8), null, c.own(-0.35));
    for (let i = 0; i < n; i++) K.add(prism(tri(0.42, 0.85), 0.04).rotateZ(-Math.PI / 2), [0.04, h - 0.25 - i * 0.55, 0], c.own(i % 2 ? 0.25 : -0.15));
  },
  letters(K, c) {          // it carries its own fonts: a letter sign, "Aa"
    const A = new THREE.Shape(); [[-0.75, 0], [-0.45, 0], [-0.32, 0.42], [0.32, 0.42], [0.45, 0], [0.75, 0], [0.18, 1.6], [-0.18, 1.6]].forEach(([x, y], i) => i ? A.lineTo(x, y) : A.moveTo(x, y));
    const hole = new THREE.Path(); [[-0.2, 0.7], [0.2, 0.7], [0, 1.2]].forEach(([x, y], i) => i ? hole.lineTo(x, y) : hole.moveTo(x, y)); A.holes.push(hole);
    K.add(new THREE.ExtrudeGeometry(A, { depth: 0.22, bevelEnabled: false }), [-0.55, 0.25, 0], c.own(-0.3));
    K.add(torus(0.36, 0.12, 20), [0.75, 0.25 + 0.4, 0.11], c.own(-0.3)); K.add(box(0.22, 0.78, 0.22), [1.05, 0.25, 0.11], c.own(-0.3));
    K.add(box(2.8, 0.25, 0.5), [0.1, 0, 0.1], c.T('body2'));
  },
  observatory(K, c) {      // it keeps notebooks: an observatory
    K.add(cyl(1.1, 1.1, 0.8, 24), null, c.T('body'));
    K.add(new THREE.SphereGeometry(1.08, 24, 8, 0.25, Math.PI * 2 - 0.5, 0, Math.PI / 2), [0, 0.8, 0], c.own(0.15));
    K.add(cyl(0.2, 0.25, 1.3, 10).rotateX(-0.7), [0, 1.0, 0.25], c.own(-0.35));
  },
  pipes(K, c, o) {         // its npm scripts: a vent pipe for each
    const n = clamp(o.n || 1, 1, 8);
    for (let i = 0; i < n; i++) {
      const x = (i % 4 - 1.5) * 0.55, z = Math.floor(i / 4) * 0.6 - 0.3, h = 1.2;
      K.add(cyl(0.13, 0.13, h, 8), [x, 0, z], c.T('body2'));
      K.add(new THREE.TorusGeometry(0.22, 0.13, 6, 8, Math.PI / 2).rotateY(Math.PI / 2).translate(0, 0, -0.22).rotateX(0), [x, h, z + 0.22], c.T('body2'));
    }
  },
  sensor(K, c) {           // it reads a device: an anemometer (its cups turn)
    K.add(cyl(0.06, 0.08, 2.2, 8), null, c.own(-0.35));
    K.mover('sensor', [0, 2.2, 0], 'y', 2.2, () => {
      for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; K.add(box(0.6, 0.04, 0.04).translate(0.3, 0, 0).rotateY(a), null, c.own(-0.35)); K.add(dome(0.14, 10).rotateZ(Math.PI / 2).rotateY(a), [Math.cos(a) * 0.62, 0, -Math.sin(a) * 0.62], c.T('body')); }
    });
  },
  pinwheel(K, c) {         // it animates: a pinwheel (it turns)
    K.add(cyl(0.05, 0.06, 1.8, 6), null, c.T('body2'));
    K.mover('pinwheel', [0, 1.8, 0.1], 'z', 1.6, () => {
      for (let i = 0; i < 4; i++) K.add(prism(tri(0.5, 0.6), 0.03).rotateZ(i * Math.PI / 2), null, c.own(i % 2 ? 0.25 : -0.2));
    });
  },
  units(K, c, o) {         // its other dependencies: a roof unit for every ten
    const n = clamp(o.n || 1, 1, 4);
    for (let i = 0; i < n; i++) { const x = (i % 2 - 0.5) * 1.15, z = (Math.floor(i / 2) - 0.5) * 1.15 * (n > 2 ? 1 : 0); K.add(box(0.95, 0.7, 0.95), [x, 0, z], c.T('body3')); K.add(cyl(0.3, 0.3, 0.1, 10), [x, 0.7, z], c.T('body2')); }
  },

  /* ---------- in the yard ---------- */
  puppet(K, c) {           // it drives a web browser by itself: a puppet booth
    K.add(box(1.7, 1.2, 1.0), null, c.own(-0.15));
    K.add(box(1.7, 1.1, 0.12), [0, 1.2, -0.44], c.own(-0.15)); K.add(box(0.15, 1.1, 1.0), [-0.78, 1.2, 0], c.own(-0.15)); K.add(box(0.15, 1.1, 1.0), [0.78, 1.2, 0], c.own(-0.15));
    for (let i = 0; i < 6; i++) K.add(box(1.8 / 6, 0.5, 0.14), [-0.75 + i * 0.3, 2.3, 0.45], i % 2 ? c.T('body') : c.own(-0.3));
    K.add(sphere(0.2), [0.1, 1.55, 0.1], c.T('body')); K.add(box(0.3, 0.32, 0.18), [0.1, 1.2, 0.1], c.own(0.3));
  },
  easel(K, c) {            // it makes or draws pictures: an easel
    K.add(box(0.08, 2.1, 0.08).rotateX(0.18).rotateZ(0.16), [-0.4, 0, 0.1], c.own(-0.4)); K.add(box(0.08, 2.1, 0.08).rotateX(0.18).rotateZ(-0.16), [0.4, 0, 0.1], c.own(-0.4));
    K.add(box(0.08, 2.0, 0.08).rotateX(-0.35), [0, 0, -0.35], c.own(-0.4));
    K.add(box(1.1, 0.85, 0.06).rotateX(-0.18), [0, 1.0, 0.12], c.T('body'));
    K.add(prism(tri(0.7, 0.4), 0.03).rotateX(-0.18), [0.05, 1.12, 0.17], c.own(-0.1)); K.add(sphere(0.1), [0.28, 1.65, 0.22], c.own(-0.3));
  },
  press(K, c) {            // it turns text into pages (PDFs, Markdown): a printing press
    K.add(box(1.6, 0.9, 1.0), null, c.own(-0.25));
    K.add(cyl(0.22, 0.22, 1.7, 12).rotateZ(Math.PI / 2), [0, 1.12, -0.15], c.T('body2')); K.add(cyl(0.22, 0.22, 1.7, 12).rotateZ(Math.PI / 2), [0, 1.12, 0.3], c.T('body2'));
    K.add(box(1.0, 0.03, 0.9), [0, 0.9, 0.85], c.T('body')); K.add(box(1.0, 0.03, 0.9), [0, 0.93, 0.8], c.T('body'));
  },
  camera(K, c) {           // it makes video: a film camera on a tripod
    for (let i = 0; i < 3; i++) K.add(box(0.07, 1.6, 0.07).rotateX(0.3).rotateY(i * Math.PI * 2 / 3), null, c.own(-0.4));
    K.add(box(0.55, 0.5, 0.85), [0, 1.5, 0], c.own(-0.35)); K.add(cyl(0.18, 0.22, 0.5, 12).rotateX(Math.PI / 2), [0, 1.75, 0.6], c.T('door'));
    K.add(cyl(0.35, 0.35, 0.12, 16).rotateZ(Math.PI / 2), [0, 2.35, -0.1], c.T('body')); K.add(cyl(0.3, 0.3, 0.12, 16).rotateZ(Math.PI / 2), [0, 2.25, -0.65], c.T('body'));
  },
  silo(K, c) {             // it crunches numbers: a grain silo
    K.add(cyl(1.0, 1.0, 3.6, 20), null, c.own(0.2)); K.add(dome(1.0, 20), [0, 3.6, 0], c.own(-0.15));
    for (let i = 1; i < 4; i++) K.add(torus(1.02, 0.05, 24).rotateX(Math.PI / 2), [0, i * 0.9, 0], c.own(-0.25));
    K.add(box(0.06, 3.6, 0.06), [0.25, 0, 1.03], c.T('body2')); K.add(box(0.06, 3.6, 0.06), [-0.25, 0, 1.03], c.T('body2'));
  },
  net(K, c) {              // it reads other websites or feeds: a fishing net on a frame
    K.add(box(0.1, 2.0, 0.1), [-1.2, 0, 0], c.own(-0.4)); K.add(box(0.1, 2.0, 0.1), [1.2, 0, 0], c.own(-0.4)); K.add(box(2.5, 0.1, 0.1), [0, 1.95, 0], c.own(-0.4));
    for (let i = 0; i < 6; i++) K.add(box(0.03, 1.5, 0.03), [-0.95 + i * 0.38, 0.4, 0], c.T('body3'));
    for (let j = 0; j < 4; j++) K.add(box(2.3, 0.03, 0.03), [0, 0.5 + j * 0.42, 0], c.T('body3'));
    [[-0.6, 0.9], [0.3, 1.4], [0.7, 0.6]].forEach(([x, y]) => K.add(sphere(0.12), [x, y, 0.05], c.T('body')));
  },
  sundial(K, c) {          // it works with dates: a sundial
    K.add(cyl(0.3, 0.38, 0.9, 10), null, c.T('body2')); K.add(cyl(0.65, 0.65, 0.12, 24), [0, 0.9, 0], c.T('body'));
    K.add(prism(tri(0.9, 0.5), 0.04).rotateY(Math.PI / 2), [0, 1.02, 0], c.own(-0.35));
  },
  flags(K, c, o) {         // it speaks more than one language: a row of flags
    const n = clamp(o.n || 2, 1, 6);   /* a flag for each language */
    for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 1.0; K.add(cyl(0.04, 0.05, 2.4, 6), [x, 0, 0], c.T('body2')); K.add(box(0.6, 0.4, 0.03), [x + 0.32, 1.95, 0], c.own([-0.2, 0.2, 0.45, -0.05, 0.32, 0.1][i])); }
  },
  cones(K, c, o) {         // TODO and FIXME notes in its code: a cone for every five
    const n = clamp(o.n || 1, 1, 10);
    for (let i = 0; i < n; i++) { const x = (i % 5 - 2) * 0.55, z = Math.floor(i / 5) * 0.6; K.add(box(0.55, 0.05, 0.55), [x, 0, z], c.T('door')); K.add(cone(0.22, 0.75, 10), [x, 0.05, z], c.T('body')); K.add(cyl(0.16, 0.18, 0.12, 10), [x, 0.35, z], c.own(-0.35)); }
  },
  obelisk(K, c, o) {       // its longest file, as an obelisk: taller for more lines
    const h = o.h || 3;
    K.add(box(0.9, 0.3, 0.9), null, c.T('body2'));
    K.add(new THREE.CylinderGeometry(0.3, 0.42, h, 4).rotateY(Math.PI / 4).translate(0, h / 2 + 0.3, 0), null, c.own(-0.18));
    K.add(new THREE.ConeGeometry(0.3, 0.5, 4).rotateY(Math.PI / 4).translate(0, h + 0.55, 0), null, c.own(-0.3));
  },
  shrub(K, c, o) {         // its commits: a garden that grows by one shrub for every ten
    const s = o.s || 1;
    K.add(new THREE.IcosahedronGeometry(0.55 * s, 1), [0, 0.45 * s, 0], c.own(0.42));
    K.add(new THREE.IcosahedronGeometry(0.38 * s, 1), [0.35 * s, 0.35 * s, 0.15], c.own(0.3));
  },
  notice(K, c, o) {        // its documents and slides: a notice board, a paper for each (up to twelve)
    K.add(box(0.1, 1.8, 0.1), [-0.95, 0, 0], c.own(-0.4)); K.add(box(0.1, 1.8, 0.1), [0.95, 0, 0], c.own(-0.4));
    K.add(box(2.1, 1.25, 0.12), [0, 0.85, 0], c.own(-0.2));
    const n = clamp(o.n || 1, 1, 12);
    for (let i = 0; i < n; i++) K.add(box(0.38, 0.48, 0.02), [-0.72 + (i % 4) * 0.48, 1.68 - Math.floor(i / 4) * 0.52 - 0.48, 0.07], c.T('body'));
  },
  containers(K, c, o) {    // it runs in Docker: shipping containers
    const n = clamp(o.n || 1, 1, 4);
    for (let i = 0; i < n; i++) {
      const y = Math.floor(i / 2) * 1.25, x = (i % 2 - (n > 1 ? 0.5 : 0)) * 1.3, col = c.own(i % 2 ? -0.1 : -0.3);
      K.add(box(1.2, 1.2, 2.6), [x, y, 0], col);
      for (let k = 0; k < 5; k++) K.add(box(1.24, 1.0, 0.05), [x, y + 0.1, -1.0 + k * 0.5], col);
    }
  },
  conveyor(K, c, o) {      // it has a build pipeline: a conveyor belt with parcels
    const L = 2.6 + Math.min(4, o.n || 1) * 0.5;
    K.add(box(L, 0.12, 0.9), [0, 0.7, 0], c.T('door'));
    for (let i = 0; i < 4; i++) K.add(box(0.12, 0.7, 0.9), [-L / 2 + 0.2 + i * (L - 0.4) / 3, 0, 0], c.T('body2'));
    for (let i = 0; i < Math.min(4, o.n || 1); i++) K.add(box(0.5, 0.45, 0.5), [-L / 2 + 0.6 + i * 0.85, 0.82, 0], c.own(0.1 - i * 0.12));
  },
  crates(K, c, o) {        // it keeps spreadsheets: crates of ledgers
    const n = clamp(o.n || 1, 1, 5);
    [[0, 0, 0], [0.95, 0, 0.1], [0.45, 0.85, 0.05], [-0.9, 0, -0.1], [-0.45, 0.85, 0]].slice(0, n).forEach(([x, y, z]) => { K.add(box(0.85, 0.85, 0.85), [x, y, z], c.own(-0.3)); K.add(box(0.9, 0.12, 0.9), [x, y + 0.55, z], c.own(-0.45)); });
  },
  sculpture(K, c) {        // it holds 3D models: a sculpture
    K.add(box(1.2, 1.0, 1.2), null, c.T('body2'));
    K.add(new THREE.TorusKnotGeometry(0.5, 0.15, 64, 8), [0, 1.75, 0], c.own(-0.15));
  },
  cinema(K, c, o) {        // it holds videos (or brings films): an open-air screen
    const w = clamp(2.4 + Math.log2(1 + (o.n || 1)) * 0.35, 2.4, 4.2), h = w * 0.56;
    K.add(box(0.12, 1.1, 0.12), [-w * 0.42, 0, 0], c.own(-0.4)); K.add(box(0.12, 1.1, 0.12), [w * 0.42, 0, 0], c.own(-0.4));
    K.add(box(w + 0.25, h + 0.25, 0.14), [0, 1.0, 0], c.T('body')); K.add(box(w, h, 0.05), [0, 1.12, 0.08], c.T('door'));
    K.add(prism(tri(0.55, 0.6), 0.04).rotateZ(-Math.PI / 2), [-0.15, 1.12 + h / 2, 0.12], c.T('body'));
  },
  dock(K, c, o) {          // it carries other people's code: a loading dock with crates
    K.add(box(3.0, 0.7, 1.8), null, c.T('body2'));
    K.add(box(1.2, 0.1, 1.2).rotateX(0.5), [1.2, 0.3, 1.25], c.T('body3'));
    [[-1.0, 0, 0.1], [-0.25, 0, -0.3], [0.5, 0, 0.2], [-0.6, 0.62, -0.1]].slice(0, clamp(o.n || 2, 1, 4)).forEach(([x, y, z]) => K.add(box(0.62, 0.62, 0.62), [x, 0.7 + y, z], c.T('body3')));
  },
  shed(K, c) {             // it keeps things in your browser: a garden shed
    K.add(box(1.6, 1.4, 1.3), null, c.own(0.25));
    K.add(prism(tri(1.9, 0.75), 1.5), [0, 1.4, 0], c.own(-0.25));
    K.add(box(0.55, 1.05, 0.05), [0.25, 0, 0.66], c.T('door'));
  },
  abacus(K, c) {           // it counts AI tokens: an abacus
    K.add(box(0.1, 1.3, 0.1), [-0.75, 0, 0], c.own(-0.4)); K.add(box(0.1, 1.3, 0.1), [0.75, 0, 0], c.own(-0.4)); K.add(box(1.6, 0.1, 0.12), [0, 1.25, 0], c.own(-0.4)); K.add(box(1.6, 0.1, 0.12), [0, 0.2, 0], c.own(-0.4));
    for (let r = 0; r < 4; r++) { K.add(box(1.45, 0.03, 0.03), [0, 0.45 + r * 0.24, 0], c.T('body3')); for (let b = 0; b < 5; b++) K.add(sphere(0.08, 8, 6), [-0.55 + ((b + r * 2) % 7) * 0.18, 0.45 + r * 0.24, 0], b % 2 ? c.T('body') : c.own(-0.2)); }
  },
  greenhouse(K, c, o) {    // it has tests (scattered through its code): a small glasshouse
    const W = 2.4, D = 1.8;
    K.add(box(W, 1.3, D), null, c.own(0.55)); K.add(prism(tri(W, 0.7), D), [0, 1.3, 0], c.own(0.55));
    for (let k = 0; k <= 3; k++) { K.add(box(0.07, 1.35, 0.07), [-W / 2 + k * W / 3, 0, D / 2], c.T('body')); K.add(box(0.07, 1.35, 0.07), [-W / 2 + k * W / 3, 0, -D / 2], c.T('body')); }
  },
  lectern(K, c) {          // it holds slides: a lectern
    K.add(box(0.5, 1.0, 0.4), null, c.own(-0.3)); K.add(box(0.7, 0.06, 0.5).rotateX(0.35), [0, 1.08, 0], c.own(-0.15));
  },
};

/* ---------- in progress: a tower crane standing on the unfinished floors ---------- */
export function crane(K, c, o) {     // o.h: mast height; o.jib: reach. The mast is fixed; only the top swings, round the mast
  const h = o.h, jib = o.jib, cj = jib * 0.35, mast = c.own(-0.38), steel = c.T('body2');
  K.add(box(2.0, 0.35, 2.0), null, c.T('body3'));                                   // its footing on the floor slab
  for (const [x, z] of [[-0.42, -0.42], [0.42, -0.42], [0.42, 0.42], [-0.42, 0.42]]) K.add(box(0.13, h, 0.13), [x, 0.35, z], mast);
  for (let y = 1.2; y < h; y += 1.4) {                                                 // the lattice: a brace on each face
    K.add(box(0.95, 0.08, 0.08), [0, y, 0.42], mast); K.add(box(0.95, 0.08, 0.08), [0, y, -0.42], mast);
    K.add(box(0.08, 0.08, 0.95), [0.42, y, 0], mast); K.add(box(0.08, 0.08, 0.95), [-0.42, y, 0], mast);
  }
  K.mover('crane', [0, h + 0.35, 0], 'y', 0.22, () => {
    K.add(cyl(0.6, 0.6, 0.3, 16), null, steel);                                        // the slewing ring
    K.add(box(1.1, 0.95, 1.1), [0, 0.3, 0.75], c.T('body'));                           // the cab
    K.add(box(0.95, 0.12, 0.08), [0, 0.85, 1.31], c.T('glass'));
    K.add(box(jib, 0.3, 0.5), [jib / 2, 0.45, 0], mast);                               // the jib
    K.add(box(cj, 0.3, 0.6), [-cj / 2, 0.45, 0], mast);                                // the counter-jib
    K.add(box(1.2, 1.0, 0.9), [-cj + 0.6, -0.4, 0], c.T('body3'));                     // the counterweight
    K.add(box(0.28, 2.2, 0.28), [0, 0.75, 0], mast);                                   // the apex
    const tie = (x1, y1, x2, y2) => { const L = Math.hypot(x2 - x1, y2 - y1), a = Math.atan2(y2 - y1, x2 - x1);
      K.add(new THREE.BoxGeometry(L, 0.05, 0.05).rotateZ(a), [(x1 + x2) / 2, (y1 + y2) / 2, 0], steel); };
    tie(0, 2.95, jib * 0.92, 0.6); tie(0, 2.95, -cj * 0.95, 0.6);
    const tx = jib * 0.62;                                                              // the trolley, its line and hook
    K.add(box(0.6, 0.25, 0.6), [tx, 0.18, 0], steel);
    K.add(cyl(0.025, 0.025, 3.2, 6), [tx, -3.0, 0], c.T('ink'));
    K.add(box(0.35, 0.35, 0.35), [tx, -3.35, 0], c.own(-0.2));
  }, 0.55);
}

/* ---------- at the door: these are placed by the building itself, against its front ---------- */
export const DOOR = {
  awning(K, c, w) {        // it takes payments: a striped awning (Stripe)
    const n = 7, sw = w / n;
    for (let i = 0; i < n; i++) K.add(box(sw, 0.16, 1.5).rotateX(0.32), [-w / 2 + sw * (i + 0.5), 3.05, 0.6], i % 2 ? c.T('body') : c.own(-0.32));
  },
  padlock(K, c) {          // people sign in: a padlock on the door
    K.add(box(0.55, 0.48, 0.2), [0, 1.0, 0.1], c.own(-0.4)); K.add(torus(0.18, 0.05, 12).scale(1, 1.2, 1), [0, 1.62, 0.1], c.T('body2'));
  },
  postbox(K, c) {          // it sends or reads email: a pillar box
    K.add(cyl(0.38, 0.38, 1.3, 16), null, c.own(-0.38)); K.add(dome(0.42, 16), [0, 1.3, 0], c.own(-0.38)); K.add(box(0.4, 0.07, 0.05), [0, 1.08, 0.37], c.T('door'));
  },
  letterbox(K, c) {        // it has forms to fill in: a letterbox on a post
    K.add(box(0.12, 1.1, 0.12), null, c.own(-0.4));
    K.add(box(0.5, 0.42, 0.75), [0, 1.1, 0], c.T('body')); K.add(cyl(0.25, 0.25, 0.75, 12, ).rotateX(Math.PI / 2), [0, 1.52, 0], c.T('body'));
    K.add(box(0.05, 0.45, 0.07), [0.28, 1.35, -0.2], c.own(-0.35));
  },
  topiary(K, c) {          // it keeps its code tidy (linters, formatters): clipped hedges
    K.add(cyl(0.32, 0.25, 0.55, 10), null, c.T('body2')); K.add(cyl(0.04, 0.04, 0.5, 6), [0, 0.55, 0], c.own(-0.4));
    K.add(new THREE.IcosahedronGeometry(0.45, 2), [0, 1.35, 0], c.own(0.4));
  },
  plaque(K, c) {           // it has a licence: a plaque by the door
    K.add(box(0.7, 0.5, 0.08), [0, 1.5, 0.04], c.own(-0.35)); K.add(box(0.56, 0.36, 0.04), [0, 1.57, 0.1], c.T('body'));
  },
  readme(K, c, o) {        // its README: a signboard on the path, bigger for more words, a line for each heading
    const w = clamp(0.9 + Math.log10(1 + (o.words || 0)) * 0.35, 0.9, 2.2), h = w * 0.65;
    K.add(box(0.1, 1.2, 0.1), [-w * 0.4, 0, 0], c.own(-0.4)); K.add(box(0.1, 1.2, 0.1), [w * 0.4, 0, 0], c.own(-0.4));
    K.add(box(w, h, 0.1), [0, 1.1, 0], c.T('body'));
    const lines = clamp(o.headings || 1, 1, 6);
    for (let i = 0; i < lines; i++) K.add(box(w * (i ? 0.62 : 0.78), 0.06, 0.03), [i ? -w * 0.08 : 0, 1.1 + h - 0.16 - i * (h - 0.25) / lines, 0.06], i ? c.T('body3') : c.own(-0.35));
  },
  bollards(K, c) {         // it guards its door (security headers, rate limits): bollards
    for (const x of [-1.8, -1.1, 1.1, 1.8]) { K.add(cyl(0.16, 0.18, 0.85, 10), [x, 0, 0], c.own(-0.35)); K.add(dome(0.16, 10), [x, 0.85, 0], c.own(-0.35)); }
  },
  ramp(K, c) {             // it is tested for accessibility: a ramp to the door
    K.add(box(1.6, 0.1, 2.4).rotateX(0.1), [2.4, 0.05, 0.9], c.T('body2'));
    K.add(box(0.06, 0.9, 2.2).rotateX(0.1), [3.2, 0.1, 0.9], c.own(-0.35));
  },
  cctv(K, c) {             // it uses the camera: a camera on the corner
    K.add(box(0.1, 0.1, 0.6), [0, 0, 0.3], c.T('body2'));
    K.add(box(0.36, 0.3, 0.6).rotateX(0.4), [0, -0.15, 0.65], c.T('body')); K.add(cyl(0.1, 0.1, 0.06, 10).rotateX(Math.PI / 2 + 0.4), [0, -0.27, 0.96], c.T('door'));
  },
  bunting(K, c, w) {       // it throws confetti: bunting along the front of the roof
    const n = Math.max(4, Math.floor(w / 0.7));
    for (let i = 0; i < n; i++) K.add(prism(tri(0.42, 0.5), 0.03).rotateZ(Math.PI), [-w / 2 + (i + 0.5) * w / n, 0.05, 0], c.own(i % 3 === 0 ? -0.3 : i % 3 === 1 ? 0.2 : 0.45));
  },
};
