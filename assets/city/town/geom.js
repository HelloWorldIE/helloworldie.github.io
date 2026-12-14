/* Shared geometry for the City's generated buildings: the seed, colour mixing and the basic shapes. */
import * as THREE from '../../vendor/three/three.module.min.js';

export function hash32(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
export function rng(seed) {      /* mulberry32 */
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const mix = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), clamp(k, 0, 1)).getHexString();

/* ---------- geometry helpers ---------- */
export function roundRect(w, d, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -d / 2; r = Math.max(0.01, Math.min(r, w / 2 - 0.01, d / 2 - 0.01));
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + d - r); s.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + d); s.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}
export function octa(w, d, c) {
  const s = new THREE.Shape(), x = w / 2, y = d / 2; c = Math.min(c, x - 0.05, y - 0.05);
  s.moveTo(-x + c, -y); s.lineTo(x - c, -y); s.lineTo(x, -y + c); s.lineTo(x, y - c); s.lineTo(x - c, y); s.lineTo(-x + c, y); s.lineTo(-x, y - c); s.lineTo(-x, -y + c); s.lineTo(-x + c, -y);
  return s;
}
/* a plan: { type: 'octa' | 'round' (a pill: ends fully rounded) | 'soft' | 'sharp', r } */
export function planShape(w, d, plan) {
  if (plan && plan.type === 'octa') return octa(w, d, Math.min(w, d) * 0.27);
  if (plan && plan.type === 'round') return roundRect(w, d, Math.min(w, d) / 2);
  return roundRect(w, d, typeof plan === 'number' ? plan : plan ? plan.r : 0.5);
}
export function slabGeo(w, h, d, plan = 0.5) {
  return new THREE.ExtrudeGeometry(planShape(w, d, plan), { depth: h, bevelEnabled: false, curveSegments: plan && plan.type === 'round' ? 8 : 3 }).rotateX(-Math.PI / 2);
}
/* The outline of a plan as segments, for windows, posts and balconies. Shape y is world -z. */
export function outline(w, d, plan) {
  const X = w / 2, Y = d / 2, segs = [];
  const line = (a, b) => segs.push({ line: true, a, b });
  if (plan.type === 'octa') {
    const c = Math.min(Math.min(w, d) * 0.27, X - 0.05, Y - 0.05);
    const P = [[-X + c, -Y], [X - c, -Y], [X, -Y + c], [X, Y - c], [X - c, Y], [-X + c, Y], [-X, Y - c], [-X, -Y + c]];
    P.forEach((p, i) => line(p, P[(i + 1) % 8]));
    return segs;
  }
  const r = Math.max(0.01, Math.min(plan.type === 'round' ? Math.min(w, d) / 2 : plan.r, X - 0.01, Y - 0.01));
  const arc = (cx, cy, a0, a1) => segs.push({ arc: true, c: [cx, cy], r, a0, a1 });
  line([-X + r, -Y], [X - r, -Y]); arc(X - r, -Y + r, -Math.PI / 2, 0);
  line([X, -Y + r], [X, Y - r]); arc(X - r, Y - r, 0, Math.PI / 2);
  line([X - r, Y], [-X + r, Y]); arc(-X + r, Y - r, Math.PI / 2, Math.PI);
  line([-X, Y - r], [-X, -Y + r]); arc(-X + r, -Y + r, Math.PI, Math.PI * 1.5);
  return segs;
}
/* evenly spaced points along each segment: [x, z, normal x, normal z, segment] in world terms */
export function along(segs, sp, margin = 0.7) {
  const out = [];
  segs.forEach((g, si) => {
    if (g.line) {
      const L = Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]); const n = Math.floor((L - margin * 2) / sp + 1e-6) + (L - margin * 2 >= sp * 0.55 ? 1 : 0);
      if (n < 1) return; const ux = (g.b[0] - g.a[0]) / L, uy = (g.b[1] - g.a[1]) / L; const nx = uy, ny = -ux;   /* outward for a counter-clockwise outline */
      for (let k = 0; k < n; k++) { const t = L / 2 + (k - (n - 1) / 2) * sp; out.push([g.a[0] + ux * t, -(g.a[1] + uy * t), nx, -ny, si, L]); }
    } else {
      const L = g.r * (g.a1 - g.a0); const n = Math.floor(L / sp); if (n < 1) return;
      for (let k = 0; k < n; k++) { const a = g.a0 + (g.a1 - g.a0) * (k + 0.5) / n; out.push([g.c[0] + Math.cos(a) * g.r, -(g.c[1] + Math.sin(a) * g.r), Math.cos(a), -Math.sin(a), si, L]); }
    }
  });
  return out;
}
export function prism(shape, depth) {      /* a 2D profile in x (across) and y (up), run along z */
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -depth / 2);
}
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
export const cyl = (r1, r2, h, n = 14) => new THREE.CylinderGeometry(r1, r2, h, n).translate(0, h / 2, 0);
