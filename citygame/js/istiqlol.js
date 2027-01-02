// The stele with the crown in Khujand («Тоҷ», the Istiqlol complex): six curved white legs with stars, the glass lift,
// the two decks and the golden crown of Somoni. Built from photographs, which are not used here; place from OpenStreetMap.
import * as THREE from '../vendor/three.module.min.js';
import { U } from './look.js';
import { stage, materials, paint, flower } from './khujand.js';
import { TAJ } from './landmarks.js';

const WHITE = 0xeeece6, GRANITE = 0xa67a66, GRANITE2 = 0x8a6150, GOLD = 0xe6b23a, STEEL = 0xd5d8d8, GLASS = 0x9fb9bd, DARK = 0x272220, TOP = 52.3;

function more() {
  const m = materials(); if (m.tile) return m;
  const lit = (map, o = {}) => new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide, ...o }), loop = (t, x = 1, y = 1) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(x, y); return t; };
  // white facing plates, about a metre and a bit each
  m.tile = lit(loop(paint(256, 256, (g, S) => { for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = ['#f3f2ee', '#eceae5', '#f0efeb', '#e7e6e1'][i * 2 + j]; g.fillRect(i * 128, j * 128, 128, 128); } g.fillStyle = '#b9b9b6'; for (const q of [0, 128]) { g.fillRect(q, 0, 4, S); g.fillRect(0, q, S, 4); } }), 0.42, 0.42), { emissive: 0xfff1dc, emissiveIntensity: 0 });
  m.grille = lit(loop(paint(128, 128, (g, S) => { g.clearRect(0, 0, S, S); g.strokeStyle = '#dcd8c8'; g.lineWidth = 11; for (let i = -1; i < 3; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64 + 64, S); g.moveTo(i * 64 + 64, 0); g.lineTo(i * 64, S); g.stroke(); } g.fillStyle = '#e8e5da'; g.fillRect(0, 0, S, 12); g.fillRect(0, S - 12, S, 12); })), { alphaTest: 0.35 });
  const crown = paint(512, 256, (g, w, h) => {      // gold leaves, open between them towards the top
    g.fillStyle = '#d9a440'; g.fillRect(0, 0, w, h); g.fillStyle = '#b57f28'; g.fillRect(0, h - 26, w, 5); g.fillRect(0, h - 74, w, 5);
    for (let x = 32; x < w; x += 64) { flower(g, x, h - 50, 19, 6, '#f0cf78', '#8d5d1a'); flower(g, x, h - 108, 30, 8, '#efca6c', '#8d5d1a'); flower(g, x + 32, h - 160, 26, 6, '#f2d27e', '#8d5d1a'); flower(g, x, h - 208, 28, 8, '#efca6c', '#8d5d1a'); }
    g.globalCompositeOperation = 'destination-out'; for (let x = 0; x < w; x += 64) for (const [dx, y] of [[0, 108], [32, 158], [0, 206]]) { g.beginPath(); g.ellipse((x + dx) % w, h - y, 8, 17, 0, 0, 7); g.fill(); }
  }); loop(crown);
  m.crown = new THREE.MeshStandardMaterial({ map: crown, vertexColors: true, metalness: 0.45, roughness: 0.42, envMapIntensity: 1.2, side: THREE.DoubleSide, alphaTest: 0.4, emissive: 0xffc25a, emissiveIntensity: 0 });
  m.gilt = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.5, roughness: 0.36, envMapIntensity: 1.3, side: THREE.DoubleSide, emissive: 0xffb93c, emissiveIntensity: 0 });
  m.sign = lit(paint(2048, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#f2f0ea'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 84px Arial, Helvetica, sans-serif'; g.fillText('МАҶМААИ ТАЪРИХӢ-ФАРҲАНГИИ «ИСТИҚЛОЛ»', w / 2, h / 2 + 4, w - 40); }), { transparent: true, depthWrite: false });
  return m;
}
const mix = (T, y) => { let i = 1; while (i < T.length - 1 && T[i][0] < y) i++; const [a, b] = [T[i - 1], T[i]], t = (y - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * t; };
// how far from the middle a leg's back reaches at each height
const LEG = [[0, 17], [1.1, 16.6], [1.9, 14.9], [4, 12.9], [7.7, 10.8], [12.9, 8.9], [18, 8], [20.5, 7.95], [23.2, 8.2], [26, 8.8], [28.4, 9.7], [30.4, 11], [32, 12.4]];
const star = (R, r, d) => { const P = [], ring = Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5, q = i % 2 ? r : R; return [Math.sin(a) * q, Math.cos(a) * q, 0]; }); for (const s of [1, -1]) ring.forEach((a, i) => { const b = ring[(i + 1) % 10]; P.push(...(s > 0 ? [0, 0, d, ...b, ...a] : [0, 0, -d, ...a, ...b])); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g; };
const rod = (k, m, a, b, r, c, n = 5) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length(), g = new THREE.CylinderGeometry(r, r, l, n, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); k.add(m, g, c, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); };
const around = (r, a, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
// a railing along points [x, y, z]
function rail(k, pts, fine, h = 1.1) {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(l / 1.3)), up = (p, q) => [p[0], p[1] + q, p[2]];
    for (const q of fine ? [0.35, 0.7, h] : [0.55, h]) rod(k, 'metal', up(a, q), up(b, q), q === h ? 0.045 : 0.025, STEEL, fine ? 5 : 3);
    for (let j = 0; j <= n; j += fine ? 1 : 2) { const t = j / n, p = [0, 1, 2].map((c) => a[c] + (b[c] - a[c]) * t); rod(k, 'metal', p, up(p, h), 0.035, STEEL, fine ? 5 : 3); }
  }
}
const plate = (k, m, ring, y0, y1, c) => k.add(m, new THREE.ExtrudeGeometry(new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: y1 - y0, bevelEnabled: false }).rotateX(-Math.PI / 2), c, 0, y0, 0);

function stele(k, p, H, fine, spots) {
  const f = p.axis, y0 = H(...f.at(0, TAJ.front + 1)), P = TAJ.podium; k.own(f, y0);
  // the podium of red granite
  const R = TAJ.ring; plate(k, 'stone', R, -1.5, P - 0.35, GRANITE); plate(k, 'stone', R.map(([x, z]) => [x * 1.012, z * 1.012]), P - 0.35, P, 0xc3a596);
  const z = TAJ.front;
  for (const [x, w] of [[-7.6, 6.2], [0, 7.4], [7.6, 6.2]]) {
    k.box('dark', w, 3.2, 0.16, DARK, x, 0.05, z); k.box('metal', w, 0.12, 0.24, 0x54463d, x, 2.45, z);
    for (let i = 0; i <= 5; i++) k.box('metal', 0.1, 3.2, 0.24, 0x54463d, x - w / 2 + i * w / 5, 0.05, z);
  }
  k.box('dark', 1.9, 2.3, 0.2, 0x12100f, 0, 0.05, z); for (const s of [1, -1]) { k.box('stone', 0.9, 3.5, 0.5, GRANITE2, s * 4.1, 0, z); k.box('plaster', 0.6, 0.9, 0.06, 0x86a7b4, s * 4.1, 1.8, z + 0.27); k.box('stone', 0.5, 4.2, 0.35, GRANITE2, s * 11.4, 0, z); k.turn('stone', [[0.3, 0], [0.55, 0.5], [0.62, 0.55]], 10, 0x8b8379, s * 4.1, 0, z + 1.1); k.add('plaster', new THREE.SphereGeometry(0.5, 8, 5).scale(1, 0.6, 1), 0x6f9448, s * 4.1, 0.65, z + 1.1); k.box('steps', 23, 0.05, 0.1, GRANITE2, 0, 0, z + 0.2); }
  k.add('sign', new THREE.PlaneGeometry(16.5, 1.03), 0xffffff, 0, 3.72, z + 0.05);
  // the stairs on both sides
  const [sx, ex, za, zb] = TAJ.stair, mid = (za + zb) / 2, n = fine ? 28 : 12;
  for (const s of [1, -1]) {
    for (let i = 0; i < n; i++) { const x1 = ex - (ex - sx) * i / n; k.box('steps', x1 - sx + 0.02, P / n + 0.01, zb - za, 0xb98f7c, s * (sx + x1) / 2, i * P / n, mid); }
    for (const q of [za, zb]) { k.cut('stone', [[sx - 0.5, -1.2], [ex + 0.5, -1.2], [ex + 0.5, 0.35], [sx, P + 0.15], [sx - 0.5, P + 0.15]].map(([x, y]) => [s * x, y]), [], 0.35, GRANITE, 0, 0, q + 0.17); rail(k, [[s * sx, P + 0.1, q], [s * ex, 0.3, q]], fine, 0.95); }
  }
  { const edge = R.map(([x, q]) => [x * 0.985, P, q * 0.985]), q = TAJ.gap; rail(k, edge.slice(q[0], q[1] + 1), fine); rail(k, [...edge.slice(q[2]), edge[0], edge[1]].slice(0, q[3]), fine); }
  spots(f.at(0, 10));

  // six legs, three to a side
  k.own(f, y0 + P); const ys = Array.from({ length: fine ? 41 : 17 }, (_, i) => 32 * i / ((fine ? 41 : 17) - 1)), back = ys.map((y) => [mix(LEG, y), y]), T = 2.4;
  const shape = [[3.7, -0.2], [17, -0.2], ...back, [12.4, 32.5], [7.3, 32.5], [7.3, 29.7], [3.7, 29.7]];
  for (const a of TAJ.legs) {
    const ry = a - Math.PI / 2, side = [Math.sin(ry) * T / 2, Math.cos(ry) * T / 2];
    k.cut('tile', shape, [[[7.5, 1.3], [7.5, 5.8], [8.6, 3.9], [11.2, 1.3]]], T, WHITE, side[0], 0, side[1], ry);
    // the channel down the back of a leg
    for (let i = 1; i < back.length; i++) { const [r0, h0] = back[i - 1], [r1, h1] = back[i], l = Math.hypot(r1 - r0, h1 - h0), q = (r0 + r1) / 2 + 0.01; k.box('plaster', 0.07, l + 0.05, 0.5, 0xaebccb, Math.sin(a) * q, (h0 + h1) / 2 - (l + 0.05) / 2, Math.cos(a) * q, ry, Math.atan2(r0 - r1, h1 - h0)); }
    { const [x, , q] = around(9.9, a, 0); k.box('tile', 5.9, 0.55, 2.9, WHITE, x, 32.3, q, ry); }
    const [x, , q] = around(11.3, a, 0); k.turn('metal', [[0.3, 0], [0.16, 0.25], [0.12, 1.7]], 8, 0xc9ccca, x, 32.8, q); k.add('gilt', star(1.85, 0.8, 0.5), GOLD, x, 35.9, q, a);
  }
  // the glass lift and its white hoops
  k.turn('dark', [[2, 0], [2, 29]], fine ? 24 : 12, GLASS, 0, 0, 0); k.turn('dark', [[1.2, 0], [1.2, 28]], 8, 0x5f6f72, 0, 0, 0);
  for (let y = 0.3; y < 28.6; y += 1.75) k.turn('plaster', [[2.02, 0], [2.16, 0], [2.16, 0.3], [2.02, 0.3]], fine ? 24 : 12, WHITE, 0, y, 0);
  for (let i = 0; i < 12; i++) { const [x, , q] = around(2.08, i * Math.PI / 6, 0); k.box('plaster', 0.12, 28.6, 0.12, WHITE, x, 0, q, i * Math.PI / 6); }
  // two decks with eight corners
  const oct = (r) => Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) * Math.PI / 4; return [Math.sin(a) * r, Math.cos(a) * r]; }), ring = (r, y) => [...oct(r), oct(r)[0]].map(([x, q]) => [x, y, q]), deck = (r, a, b) => plate(k, 'tile', oct(r), a, b, WHITE);
  deck(4.2, 16.4, 16.9); deck(4.9, 16.9, 18); k.turn('dark', [[4.55, 18], [4.55, 21]], 8, 0x4a5e63, 0, 0, 0, Math.PI / 8); deck(4.95, 20.9, 21.9); rail(k, ring(4.8, 21.9), fine, 1.4);
  oct(4.6).forEach(([x, q], i, l) => { const o = l[(i + 1) % 8]; for (const t of [0, 1 / 3, 2 / 3]) rod(k, 'plaster', [x + (o[0] - x) * t, 18, q + (o[1] - q) * t], [x + (o[0] - x) * t, 21, q + (o[1] - q) * t], 0.07, WHITE, 4); rod(k, 'plaster', [x, 19.1, q], [o[0], 19.1, o[1]], 0.05, WHITE, 4); });
  deck(4.3, 28.1, 28.7); deck(5, 28.7, 29.7); rail(k, ring(4.85, 29.7), fine, 1.4); k.box('tile', 2.2, 0.8, 3.2, WHITE, 0, 28.9, -5.6);
  spots(f.at(0, 0));

  // columns with gilded ends, and the drum they carry
  for (const a of [...TAJ.legs, Math.PI]) { const [x, , q] = around(6.3, a, 0); k.turn('plaster', [[0.5, 29.7], [0.5, 29.9], [0.42, 30], [0.42, 40.6]], fine ? 18 : 9, WHITE, x, 0, q); for (const [y, s] of [[30, 1], [37.9, 1.12]]) { k.turn('gilt', [[0.46 * s, 0], [0.56 * s, 0.1], [0.5 * s, 0.25], [0.5 * s, 1.3], [0.58 * s, 1.45], [0.46 * s, 1.55]], fine ? 14 : 8, 0xcf9f62, x, y, q); if (fine) for (let i = 0; i < 9; i++) { const b = i * Math.PI * 2 / 9; for (const h of [0.5, 1]) k.add('plaster', new THREE.SphereGeometry(0.1, 5, 4), 0xf1e6cf, x + Math.sin(b) * 0.5 * s, y + h, q + Math.cos(b) * 0.5 * s); } } }
  const hoop = (r, y, t, c = WHITE) => k.add('plaster', new THREE.TorusGeometry(r, t, 6, fine ? 56 : 28).rotateX(Math.PI / 2), c, 0, y, 0);
  const wall = (m, r, y, h, rep) => { const g = new THREE.CylinderGeometry(r, r, h, 56, 1, true), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * rep); k.add(m, g, 0xffffff, 0, y + h / 2, 0); };
  wall('grille', 7.2, 40.6, 2.7, 36); wall('grille', 6.5, 40.6, 2.7, 32); hoop(7.2, 40.6, 0.13); hoop(7.2, 43.3, 0.13); k.add('plaster', new THREE.RingGeometry(6.4, 7.25, 48).rotateX(-Math.PI / 2), WHITE, 0, 40.65, 0); hoop(5.8, 39, 0.11);
  const zig = (r0, h0, r1, h1, n) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 0.5) / n * Math.PI * 2, c = (i + 1) / n * Math.PI * 2; rod(k, 'plaster', around(r0, a, h0), around(r1, b, h1), 0.07, WHITE, 4); rod(k, 'plaster', around(r1, b, h1), around(r0, c, h0), 0.07, WHITE, 4); } };
  zig(5.8, 39, 6.5, 40.7, 24); zig(6.9, 43.3, 6.9, 45.2, 21); hoop(6.9, 45.1, 0.1); for (let i = 0; i < 14; i++) { const a = (i + 0.5) / 14 * Math.PI * 2; rod(k, 'plaster', around(6.6, a, 43.3), around(6.6, a, 45.3), 0.13, WHITE, 6); }
  // the crown: seven points, the front one on a stem
  const N = fine ? 168 : 84, M = 6, pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const a = i / N * Math.PI * 2, u = (a / (Math.PI * 2 / 7)) % 1, e = Math.abs(u - 0.5) * 2, front = Math.min(a, Math.PI * 2 - a) < Math.PI / 7, h = 2.1 + 1.9 * Math.pow(e, 2.6) * (front ? 1.25 : 1), low = -0.25 * Math.pow(e, 2);
    for (let j = 0; j <= M; j++) { const t = j / M, r = 7 + 0.55 * t * t + 0.75 * Math.pow(e, 5) * t * t; pos.push(Math.sin(a) * r, 45.2 + low + (h - low) * t, Math.cos(a) * r); uv.push(i / N * 7, t * h / 4.6); if (i < N && j < M) { const q = i * (M + 1) + j, w = q + M + 1; idx.push(q, w, q + 1, w, w + 1, q + 1); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); k.add('crown', g, 0xffffff); hoop(7.02, 45.15, 0.1, 0xb98a35);
  const half = [[1.5, 48.1], [0.95, 48.6], [0.6, 49.3], [0.42, 50.1], [0.4, 50.7], [0.6, 51.05], [0.95, 51.05], [1.5, 50.75], [1.35, 51.4], [0.95, 51.9], [0.5, 52.2], [0, TOP]];
  k.cut('gilt', [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y])], [[[0, 51.1], [0.28, 51.45], [0, 51.85], [-0.28, 51.45]]], 0.3, GOLD, 0, 0, 8.2);
  spots(f.at(0, 1));
  for (const [X, Z] of p.lamps) { k.own(null, H(X, Z)); k.turn('metal', [[0.34, 0], [0.3, 0.35], [0.12, 0.5], [0.07, 0.9], [0.055, 3.3], [0.09, 3.4]], 8, 0x17191a, X, 0, Z); for (const [a, b] of [[0, 0.4], [0.42, 0], [-0.42, 0]]) k.add('lamp', new THREE.SphereGeometry(0.19, 10, 8), 0xf3ead2, X + a, 3.6 + b, Z); k.box('metal', 0.85, 0.05, 0.05, 0x17191a, X, 3.35, Z); }
  spots(f.at(0, 35));
}
export const build = (place, world, scene) => {
  const m = more(), s = stage(place, world, scene, stele);
  // at night the white legs and the crown are lit from below
  return { ...s, update: (x, z) => { const g = U.uGlow.value; m.tile.emissiveIntensity = g * 0.13; m.crown.emissiveIntensity = m.gilt.emissiveIntensity = g * 0.4; return s.update(x, z); } };
};
