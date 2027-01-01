// Churches and mosques: tall arched windows, domes, drums and spires instead of rows of flats.
import * as THREE from '../vendor/three.module.min.js';
import { inRing } from './osm.js';
import { closest } from './world.js';

const C = (h) => new THREE.Color(h), GOLD = C(0xd2a03a), GLASS = C(0x4a5f70), DOOR = C(0x4a2f1e), TILE = C(0x2a9d97);

// an arch standing at the origin: outline from the left foot over the top to the right foot
function arch(w, h, n = 8) {
  const p = [[-w / 2, 0]], r = w / 2;
  for (let i = 0; i <= n; i++) { const a = Math.PI * (1 - i / n); p.push([Math.cos(a) * r, h - r + Math.sin(a) * r]); }
  p.push([w / 2, 0]);
  return p;
}
const put = (d, x, y, z, n, c, k = 1) => { d.p.push(x, y, z); d.n.push(...n); d.u.push(0, 0); d.c.push(c.r * k, c.g * k, c.b * k); };
// the arch on a wall: o is its foot, t the way along the wall, n the way out
function panel(d, o, t, n, shape, out, c, k) {
  for (let i = 1; i < shape.length - 1; i++) for (const [s, y] of [shape[0], shape[i + 1], shape[i]]) put(d, o[0] + t[0] * s + n[0] * out, o[1] + y, o[2] + t[1] * s + n[1] * out, [n[0], 0, n[1]], c, k);
}

export function faithWalls(d, a, b, n, l, base, top, wall, door) {
  const H = top - base, m = Math.floor(l / 4.2), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  if (!m) return;
  const tiers = H > 11 ? [[0.13, 0.34], [0.56, 0.3]] : [[0.2, 0.55]], pale = wall.clone().lerp(C(0xffffff), 0.6);
  for (let i = 0; i < m; i++) {
    const s = ((i + 0.5) / m) * l, at = (y) => [a[0] + t[0] * s, base + y, a[1] + t[1] * s];
    tiers.forEach(([y, h], q) => {
      if (door && !q && i === m >> 1) {
        const w = Math.min(2.2, l / m * 0.6), e = Math.min(3.6, H * 0.42);
        panel(d, at(0), t, n, arch(w + 0.7, e + 0.4), 0.05, pale, 1); panel(d, at(0), t, n, arch(w, e), 0.1, DOOR, 1);
        return;
      }
      const w = Math.min(1.5, H * 0.13);
      panel(d, at(H * y - 0.18), t, n, arch(w + 0.5, H * h + 0.43), 0.05, pale, 1); panel(d, at(H * y), t, n, arch(w, H * h), 0.1, GLASS, 1);
    });
  }
}

// the point farthest from the walls, so that a tower never hangs over the edge
function heart(b) {
  const xs = b.ring.map((p) => p[0]), zs = b.ring.map((p) => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, h = Math.max(...zs) - z0;
  let best = [0, 0, 0];
  for (let i = 1; i < 16; i++) for (let j = 1; j < 16; j++) {
    const x = x0 + (w * i) / 16, z = z0 + (h * j) / 16;
    if (!inRing(x, z, b.ring) || b.holes.some((r) => inRing(x, z, r))) continue;
    let d = 1e9;
    for (const r of [b.ring, ...b.holes]) r.forEach((p, k) => { const q = r[(k + 1) % r.length], [cx, cz] = closest({ ax: p[0], az: p[1], bx: q[0], bz: q[1] }, x, z); d = Math.min(d, Math.hypot(cx - x, cz - z)); });
    if (d > best[2]) best = [x, z, d];
  }
  return best;
}
const lathe = (pts, n = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y)), n);

export function faithTop(d, b, Y, wall, roof) {
  const [cx, cz, room] = heart(b), R = Math.min(5.5, room * (b.faith === 'muslim' ? 0.62 : 0.5));
  if (R < 0.7) return;
  const add = (g, c, y = 0) => { const q = g.index ? g.toNonIndexed() : g, P = q.attributes.position, N = q.attributes.normal; for (let i = 0; i < P.count; i++) put(d, P.getX(i) + cx, P.getY(i) + Y + y, P.getZ(i) + cz, [N.getX(i), N.getY(i), N.getZ(i)], c); };
  const bar = (w, h, y, tilt = 0) => add(new THREE.BoxGeometry(w, h, h).rotateZ(tilt), GOLD, y);
  const windows = (r, y, h, w, n) => { for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2, s = [Math.sin(a), Math.cos(a)], k = Math.cos(Math.PI / n) * r; panel(d, [cx + s[0] * k, Y + y, cz + s[1] * k], [s[1], -s[0]], s, arch(w, h), 0.06, GLASS, 1); } };
  if (b.faith === 'muslim') {
    add(new THREE.CylinderGeometry(R * 1.02, R * 1.05, R * 0.6, 12), wall, R * 0.3); windows(R * 1.04, R * 0.14, R * 0.36, R * 0.2, 12);
    add(lathe([[R * 1.06, 0], [R * 1.08, R * 0.22], [R, R * 0.55], [R * 0.78, R * 0.9], [R * 0.42, R * 1.18], [R * 0.12, R * 1.34], [0, R * 1.42]]), TILE, R * 0.6);
    add(new THREE.CylinderGeometry(R * 0.02, R * 0.04, R * 0.35, 6), GOLD, R * 2.15);
    add(new THREE.TorusGeometry(R * 0.1, R * 0.025, 5, 14, 4.6).rotateZ(-0.75), GOLD, R * 2.42);
    return;
  }
  if (b.rite !== 'orthodox') {      // a tower with a spire
    const w = R * 1.25, h = Math.max(5, b.height * 0.55);
    add(new THREE.BoxGeometry(w, h, w), wall, h / 2);
    for (const s of [[0, 1], [0, -1], [1, 0], [-1, 0]]) panel(d, [cx + s[0] * w / 2, Y + h * 0.45, cz + s[1] * w / 2], [s[1], -s[0]], s, arch(w * 0.36, h * 0.4), 0.06, GLASS, 1);
    add(new THREE.ConeGeometry(w * 0.76, h * 1.15, 4).rotateY(Math.PI / 4), C(0x4d5a60), h * 1.575);
    bar(0.1, h * 0.2, h * 2.2); bar(h * 0.11, 0.1, h * 2.24);
    return;
  }
  // a stepped base, a drum with windows, an onion and a cross
  const D = Math.max(R * 1.9, b.height * 0.32), o = D + R * 0.45;
  add(new THREE.CylinderGeometry(R * 1.08, R * 1.75, R * 0.5, 8), roof, R * 0.25);
  add(new THREE.CylinderGeometry(R, R, D, 8).rotateY(Math.PI / 8), wall, R * 0.4 + D / 2); windows(R, R * 0.55 + D * 0.12, D * 0.66, R * 0.3, 8);
  add(new THREE.CylinderGeometry(R * 1.13, R * 1.04, R * 0.14, 24), wall.clone().lerp(C(0xffffff), 0.6), o);
  add(lathe([[R * 0.9, 0], [R * 1.06, R * 0.16], [R * 1.17, R * 0.42], [R * 1.13, R * 0.72], [R * 0.92, R * 1.04], [R * 0.58, R * 1.36], [R * 0.27, R * 1.66], [R * 0.1, R * 1.95], [0.03, R * 2.2]]), GOLD, o + R * 0.07);
  const q = o + R * 2.2, k = Math.max(1.4, R * 0.8), v = k * 0.055;
  add(new THREE.SphereGeometry(k * 0.09, 8, 6), GOLD, q); add(new THREE.BoxGeometry(v, k, v), GOLD, q + k * 0.5);
  bar(k * 0.5, v, q + k * 0.68); bar(k * 0.26, v, q + k * 0.84); bar(k * 0.3, v, q + k * 0.36, 0.4);
}
