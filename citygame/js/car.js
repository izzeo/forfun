// The car: a smooth shell stretched over cross-sections, with separate glass,
// lights, trim and wheels. An invented model, no real brand.
import * as THREE from '../vendor/three.module.min.js';
import { dress } from './look.js';

export const Car = { axle: 1.36, track: 0.79, wheel: 0.345 };
const ARCH = 0.42;

// smooth curve through [z, value] points
const curve = (k) => (z) => {
  let i = 0; while (i < k.length - 2 && z > k[i + 1][0]) i++;
  const p = (j) => k[Math.max(0, Math.min(k.length - 1, j))], [z1, a] = p(i), [z2, b] = p(i + 1), t = Math.max(0, Math.min(1, (z - z1) / (z2 - z1)));
  const s1 = (b - p(i - 1)[1]) / (z2 - p(i - 1)[0] || 1), s2 = (p(i + 2)[1] - a) / (p(i + 2)[0] - z1 || 1), d = z2 - z1, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * s1 * d + (3 * t2 - 2 * t3) * b + (t3 - t2) * s2 * d;
};
const pow = (v, e) => Math.sign(v) * Math.abs(v) ** e;

// shell of rings: ring(z) gives points [x, y]; sort(x, y, z, nx, ny, nz) tells which part a triangle belongs to
function loft(zs, ring, sort = () => 'a') {
  const rows = zs.map((z) => ring(z).map(([x, y]) => new THREE.Vector3(x, y, z))), n = rows[0].length, N = rows.map((r) => r.map(() => new THREE.Vector3()));
  const quads = [], u = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 1; i < rows.length; i++) for (let j = 0; j < n; j++) {
    const k = (j + 1) % n;
    for (const t of [[[i - 1, j], [i, j], [i, k]], [[i - 1, j], [i, k], [i - 1, k]]]) {
      const [a, b, c] = t.map(([p, q]) => rows[p][q]);
      u.subVectors(b, a); v.subVectors(c, a); u.cross(v); if (u.length() < 1e-9) continue;
      for (const [p, q] of t) N[p][q].add(u);
      quads.push([t, u.clone().normalize()]);
    }
  }
  const out = {};
  for (const [t, f] of quads) {
    const c = t.reduce((s, [p, q]) => s.add(rows[p][q]), new THREE.Vector3()).divideScalar(3), o = (out[sort(c, f)] ??= { p: [], n: [] });
    for (const [p, q] of t) { const a = rows[p][q], b = u.copy(N[p][q]).normalize(); o.p.push(a.x, a.y, a.z); o.n.push(b.x, b.y, b.z); }
  }
  for (const k in out) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out[k].p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(out[k].n, 3)); out[k] = g; }
  return out;
}
const merge = (list) => {
  const g = new THREE.BufferGeometry(), l = list.map((q) => (q.index ? q.toNonIndexed() : q));
  for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.Float32BufferAttribute(l.flatMap((q) => [...q.attributes[k].array]), 3));
  return g;
};
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), both = (f) => [f(1), f(-1)];
const blob = (w, h, d, x, y, z, ry = 0) => new THREE.SphereGeometry(1, 12, 8).scale(w, h, d).rotateY(ry).translate(x, y, z);

// where the cabin is glass, decided for every pixel so that the edges are clean; vCab.w = depth under the roof line
const WINDOWS = `
  { vec3 n = normalize(vSide); vec4 c = vCab; float e = 0.006;
    float side = smoothstep(0.0, e, c.y - 0.985) * smoothstep(0.0, e, c.w - 0.06) * smoothstep(0.0, e, abs(c.z + 0.42) - 0.035) * smoothstep(0.0, e, c.z + 1.4) * smoothstep(0.0, e, 0.8 - c.z);
    float half_ = 0.62 - 0.3 * max(0.0, c.y - 0.95), ends = smoothstep(0.0, e, c.y - 0.965) * smoothstep(0.0, e, half_ - abs(c.x)) * max(smoothstep(0.0, e, c.z - 0.3), smoothstep(0.0, e, -0.95 - c.z));
    win = clamp(abs(n.x) > 0.62 ? side : ends, 0.0, 1.0); }`;

// fine: the full model; otherwise a light one for cars far away
let MATS = null;
export function carParts(fine = true) {
  const top = curve([[-2.2, 0.74], [-2.14, 0.9], [-2.0, 0.965], [-1.5, 0.985], [-0.6, 0.96], [0.7, 0.95], [1.1, 0.925], [1.7, 0.83], [2.05, 0.71], [2.18, 0.6]]);
  const wide = curve([[-2.2, 0.7], [-2.12, 0.79], [-1.9, 0.86], [-1.36, 0.915], [-0.5, 0.885], [0.5, 0.885], [1.36, 0.915], [1.85, 0.85], [2.08, 0.74], [2.18, 0.6]]);
  const low = curve([[-2.2, 0.42], [-2.1, 0.3], [-1.7, 0.24], [1.7, 0.22], [2.05, 0.26], [2.18, 0.36]]);
  const R = fine ? 24 : 12, A = fine ? 10 : 4, zs = [-2.2, -2.17, -2.12, -2.04, -1.92];
  for (const c of [-Car.axle, Car.axle]) for (let i = 0; i <= A; i++) zs.push(c - Math.cos((i / A) * Math.PI) * ARCH);
  zs.push(-2.206, 1.9, 2.08, 2.18, 2.186); if (fine) zs.push(-0.7, -0.45, -0.2, 0.05, 0.3, 0.55, 0.75, 2.0, 2.14); zs.sort((a, b) => a - b);
  const body = loft(zs, (z) => {
    const shut = z < -2.2 || z > 2.18 ? 0.03 : 1, w = wide(z) * shut, y1 = top(z), y0 = low(z), mid = (y0 + y1) / 2, h = ((y1 - y0) / 2) * shut;
    const gap = Math.min(...[-1, 1].map((s) => Math.abs(z - s * Car.axle))), arch = gap < ARCH ? Car.wheel + Math.sqrt(ARCH * ARCH - gap * gap) : 0;
    return Array.from({ length: R }, (_, i) => {
      const a = ((i + 0.5) / R) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), x = pow(c, 0.42) * w, y = mid + pow(s, 0.62) * h;
      const waist = 1 - 0.035 * Math.max(0, (y - mid) / h) - 0.03 * Math.max(0, (mid - y) / h);
      return [x * waist, Math.abs(x) > 0.5 ? Math.max(y, arch) : y];
    }).reverse();
  }).a;
  const roof = curve([[-1.98, 0.9], [-1.55, 1.12], [-1.1, 1.33], [-0.6, 1.435], [-0.1, 1.45], [0.25, 1.4], [0.65, 1.22], [1.12, 0.9]]);
  const zc = Array.from({ length: fine ? 26 : 11 }, (_, i) => -1.98 + (i / (fine ? 25 : 10)) * 3.1), N = fine ? 24 : 12;
  const cabin = loft(zc, (z) => {
    const y1 = roof(z), y0 = 0.84, t = Math.min(1, (1.16 - z) / 0.5, (z + 2.05) / 0.5), w = 0.79 * (0.9 + 0.1 * Math.max(0, t));
    return Array.from({ length: N }, (_, i) => {
      const a = ((i + 0.5) / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), y = y0 + (y1 - y0) * (0.5 + 0.5 * pow(s, 0.7));
      return [pow(c, 0.5) * w * (1 - 0.3 * Math.max(0, (y - 0.95) / 0.5)), y];
    }).reverse();
  }).a, cp = cabin.attributes.position;
  cabin.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: cp.count * 2 }, (_, i) => (i % 2 ? 0 : roof(cp.getZ(i >> 1)) - cp.getY(i >> 1))), 2));
  const trim = merge([
    box(1.5, 0.12, 3.9, 0, 0.27, 0), box(1.0, 0.1, 0.1, 0, 0.35, 2.12), box(1.06, 0.12, 0.1, 0, 0.37, -2.14), box(0.66, 0.08, 0.06, 0, 0.545, 2.165),
    ...both((s) => box(0.03, 0.07, 1.86, s * 0.868, 0.3, 0)), ...both((s) => blob(0.11, 0.065, 0.075, s * 0.94, 1.0, 0.66)), ...both((s) => box(0.14, 0.025, 0.04, s * 0.85, 0.96, 0.66)),
    ...both((s) => box(0.012, 0.022, 0.16, s * 0.882, 0.8, -0.62)), ...both((s) => box(0.012, 0.022, 0.16, s * 0.882, 0.8, 0.25)),
    ...(fine ? [-1, 1] : []).flatMap((s) => [1, -1].map((e) => new THREE.CylinderGeometry(ARCH, ARCH, 0.3, 18).rotateZ(Math.PI / 2).translate(s * 0.6, Car.wheel, e * Car.axle))),
    ...both((s) => new THREE.CylinderGeometry(0.045, 0.045, 0.14, 10).rotateX(Math.PI / 2).translate(s * 0.5, 0.33, -2.17)),
  ]);
  const plate = merge([box(0.5, 0.11, 0.02, 0, 0.43, 2.19), box(0.5, 0.11, 0.02, 0, 0.6, -2.215)]);
  const front = merge(both((s) => blob(0.2, 0.06, 0.1, s * 0.56, 0.655, 2.04, s * 0.45))), rear = merge([...both((s) => blob(0.23, 0.055, 0.07, s * 0.58, 0.79, -2.13, -s * 0.3)), box(0.8, 0.022, 0.03, 0, 0.79, -2.185)]);
  // wheels: rounded tyre, rim with five double spokes, brake disc
  const W = Car.wheel, tyre = new THREE.LatheGeometry([[0.235, -0.1], [0.31, -0.115], [W - 0.012, -0.095], [W, -0.05], [W, 0.05], [W - 0.012, 0.095], [0.31, 0.115], [0.235, 0.1]].map(([r, y]) => new THREE.Vector2(r, y)), fine ? 26 : 10).rotateZ(-Math.PI / 2);
  const spokes = Array.from({ length: 10 }, (_, i) => box(0.022, 0.19, 0.03, 0.085, 0.135, 0).rotateX(((i >> 1) / 5) * Math.PI * 2 + (i % 2 ? 0.17 : -0.17)));
  const rim = !fine ? new THREE.CylinderGeometry(0.2, 0.2, 0.2, 5).rotateZ(Math.PI / 2) : merge([...spokes, new THREE.CylinderGeometry(0.052, 0.06, 0.05, 12).rotateZ(Math.PI / 2).translate(0.08, 0, 0), new THREE.TorusGeometry(0.232, 0.014, 6, 26).rotateY(Math.PI / 2).translate(0.1, 0, 0)]);
  const disc = new THREE.CylinderGeometry(0.235, 0.235, 0.12, 20).rotateZ(Math.PI / 2);
  const gloss = (o, strength, cabin) => dress(new THREE.MeshPhongMaterial({ shininess: 140, specular: 0x666666, ...o }), { gloss: 'paint', strength, mark: true, cabin });
  const plain = (color) => dress(new THREE.MeshLambertMaterial({ color }), { mark: true }), lamp = (r, g, b) => { const m = new THREE.MeshBasicMaterial(); m.color.setRGB(r, g, b); return dress(m, { mark: true }); };
  const M = (MATS ??= { paint: gloss({}, 1), cabin: gloss({}, 1, WINDOWS), trim: plain(0x17191b), plate: plain(0xeeeeea), front: lamp(2.2, 2.1, 1.8), rear: lamp(2.6, 0.12, 0.07), tyre: plain(0x1a1a1b), rim: gloss({ color: 0xbfc5ca }, 1.2), disc: plain(0x2c2e30) });
  return [
    { geo: body, mat: M.paint, tint: true, shadow: true }, { geo: cabin, mat: M.cabin, tint: true, shadow: true }, { geo: trim, mat: M.trim }, { geo: plate, mat: M.plate }, { geo: front, mat: M.front }, { geo: rear, mat: M.rear },
    { geo: tyre, mat: M.tyre, wheel: true, shadow: fine }, { geo: rim, mat: M.rim, wheel: true }, ...(fine ? [{ geo: disc, mat: M.disc, wheel: true }] : []),
  ];
}
