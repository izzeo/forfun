// The palace of culture Arbob near Khujand: the portico, the long ranges, the corner pavilions, the cascade and the
// peacock fountain. Built from photographs, which are not used here; the outline from OpenStreetMap.
import * as THREE from '../vendor/three.module.min.js';
import { keel } from './kit.js';
import { stage, materials, paint, flower, wave } from './khujand.js';

const YELLOW = 0xd7a951, WHITE = 0xefebe0, BROWN = 0x80604f, ROOF = 0x4b8d77, GREEN = 0x44705e, GOLD = 0xd9a53c, GLASS = 0x37444b, STONE = 0xc9bfb2, BLUE = 0x5c86c9, HEDGE = 0x8c9f78;

function more() {
  const m = materials(); if (m.feather) return m;
  const lit = (map, o = {}) => new THREE.MeshLambertMaterial({ map, vertexColors: true, ...o });
  m.feather = lit(paint(512, 512, (g, S) => {      // a peacock's open tail
    g.fillStyle = '#e9e4d4'; g.fillRect(0, 0, S, S); g.fillStyle = '#1e5a55'; g.beginPath(); g.moveTo(40, S); g.quadraticCurveTo(-10, 60, S / 2, 20); g.quadraticCurveTo(S + 10, 60, S - 40, S); g.fill();
    for (let r = 5; r > 0; r--) for (let i = 0; i <= 4 + r * 2; i++) { const a = Math.PI * (0.06 + 0.88 * i / (4 + r * 2)), R = 70 + r * 68, x = S / 2 + Math.cos(a) * R * 0.62, y = S - 60 - Math.sin(a) * R; for (const [q, c] of [[33, '#b5562f'], [25, '#d79a3a'], [17, '#2f8f86'], [9, '#1d2f6b']]) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, q * 0.8, q, Math.PI / 2 - a, 0, 7); g.fill(); } }
    g.fillStyle = '#1d4f8c'; g.beginPath(); g.ellipse(S / 2, S - 70, 42, 72, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(S / 2, S - 170, 20, 52, 0, 0, 7); g.fill(); g.beginPath(); g.arc(S / 2, S - 222, 22, 0, 7); g.fill(); g.fillStyle = '#e0a53a'; g.fillRect(S / 2 - 4, S - 224, 30, 9);
  }));
  m.mosaic = lit(paint(128, 128, (g, S) => { g.fillStyle = '#7c9fda'; g.fillRect(0, 0, S, S); for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { g.fillStyle = ['#4f7bc8', '#86a8e0', '#a9c3ec', '#3f68b4', '#6d93d6'][(i * 7 + j * 11 + i * j) % 5]; g.fillRect(i * 8 + 1, j * 8 + 1, 6, 6); } }), { side: THREE.DoubleSide });
  m.border = lit(paint(128, 128, (g, S) => { g.fillStyle = '#6b3527'; g.fillRect(0, 0, S, S); flower(g, 64, 64, 46, 8, '#d8b98a', '#e0a53a'); for (const [x, y] of [[0, 0], [S, 0], [0, S], [S, S]]) flower(g, x, y, 30, 4, '#c98b55', '#e9dcc0'); }));
  m.lace = lit(paint(256, 384, (g, w, h) => { g.fillStyle = '#efe9da'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c9b98f'; g.lineWidth = 8; g.strokeRect(12, 12, w - 24, h - 24); for (let y = 54; y < h; y += 56) for (let x = 50; x < w; x += 52) flower(g, x + ((y / 56 | 0) % 2 ? 0 : 0), y, 23, 8, '#d3c49c', '#a98d55'); }));
  for (const k of ['mosaic', 'border']) m[k].map.wrapS = m[k].map.wrapT = THREE.RepeatWrapping;
  return m;
}
// boxes in the axes of the place; a wall looks to ry, d runs to its right, q outwards
const wall = (k, x, z, ry) => { const at = (d, q) => [x + Math.cos(ry) * d + Math.sin(ry) * q, z - Math.sin(ry) * d + Math.cos(ry) * q]; return { at, box: (m, w, h, t, c, d, y, q) => { const [a, b] = at(d, q); k.box(m, w, h, t, c, a, y, b, ry); }, cut: (m, o, t, c, d, y, q) => { const [a, b] = at(d, q); k.cut(m, o, [], t, c, a, y, b, ry); }, pic: (m, w, h, d, y, q, r = 1) => { const [a, b] = at(d, q), g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; if (r !== 1) for (let i = 0; i < 4; i++) u.setX(i, u.getX(i) * r); k.add(m, g, 0xffffff, a, y + h / 2, b, ry); } }; };

// one side of a range: windows in two rows, white pilasters, a brown foot
function side(k, x, z, ry, len, H, fine, bay = 3.1) {
  const w = wall(k, x, z, ry), n = Math.max(1, Math.round(len / bay)), b = len / n;
  w.box('stone', len + 0.2, 2.6, 0.3, BROWN, 0, -1.4, 0.05); w.box('plaster', len + 0.3, 0.28, 0.35, WHITE, 0, 4.4, 0.05); w.box('plaster', len + 0.5, 0.5, 0.8, WHITE, 0, H - 0.5, 0.2);
  for (let i = 0; i < n; i++) {
    const d = -len / 2 + (i + 0.5) * b;
    w.box('plaster', 1.5, 1.9, 0.12, WHITE, d, 1.9, 0.02); w.box('dark', 1.2, 1.6, 0.14, GLASS, d, 2.05, 0.04);
    w.cut('plaster', keel(2.1, 2, 0.5, 4), 0.14, WHITE, d, 4.9, 0.14); w.cut('dark', keel(1.35, 1.65, 0.4, 4), 0, GLASS, d, 5.1, 0.17);
    if (fine) { w.box('plaster', 0.08, 1.95, 0.08, WHITE, d, 5.1, 0.17); w.box('plaster', 1.35, 0.08, 0.08, WHITE, d, 6.25, 0.17); w.box('plaster', 0.08, 1.6, 0.1, WHITE, d, 2.05, 0.1); w.box('plaster', 1.7, 0.14, 0.3, WHITE, d, 1.8, 0.1); }
    w.box('plaster', 0.34, H - 5.2, 0.18, WHITE, d - b / 2 + 0.17, 4.7, 0.06);
  }
}
function gable(k, x, z, ry, W, y, rise, fine, deep) {      // a flat pediment on a wall
  const w = wall(k, x, z, ry), a = Math.atan2(rise, W / 2), run = Math.hypot(rise, W / 2); w.cut('plaster', [[-W / 2, 0], [W / 2, 0], [0, rise]], deep, YELLOW, 0, y, 0.1);
  for (const s of [1, -1]) { const [c, d] = w.at(s * W / 4, 0.1); k.box('plaster', run + 0.5, 0.35, 0.9, WHITE, c, y + rise / 2, d, ry, -s * a); }
  w.box('plaster', W + 0.6, 0.35, 0.7, WHITE, 0, y - 0.3, 0.1); if (fine) { const [c, d] = w.at(0, 0.14); k.add('plaster', new THREE.TorusGeometry(0.42, 0.1, 6, 18), WHITE, c, y + rise * 0.4, d, ry); }
}
// a hipped or plain roof of green iron over a box x0..x1, z0..z1
function roof(k, x0, z0, x1, z1, y, h) {
  const A = [x0 - 0.5, y, z0 - 0.5], B = [x1 + 0.5, y, z0 - 0.5], C = [x1 + 0.5, y, z1 + 0.5], D = [x0 - 0.5, y, z1 + 0.5], long = x1 - x0 > z1 - z0, e = Math.min(x1 - x0, z1 - z0) / 2, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
  const E = long ? [x0 + e, y + h, mz] : [mx, y + h, z0 + e], F = long ? [x1 - e, y + h, mz] : [mx, y + h, z1 - e], t = long ? [B, A, E, B, E, F, C, B, F, D, C, F, D, F, E, A, D, E] : [B, A, E, C, B, E, C, E, F, D, C, F, A, D, F, A, F, E], g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(t.flat(), 3)); g.computeVertexNormals(); k.add('roof', g, ROOF);
}
function column(k, x, z, y, h, r, fine) {
  k.box('stone', r * 2.9, 0.45, r * 2.9, BROWN, x, y, z); k.turn('plaster', [[r * 1.3, 0.45], [r * 1.3, 0.6], [r * 1.02, 0.75], [r, h * 0.4], [r * 0.84, h - 0.95]], fine ? 20 : 9, WHITE, x, y, z);
  k.turn('metal', [[r * 0.86, h - 0.95], [r, h - 0.85], [r * 0.95, h - 0.7], [r * 1.5, h - 0.1]], 10, GOLD, x, y, z); k.box('plaster', r * 3.2, 0.14, r * 3.2, WHITE, x, y + h - 0.12, z); if (fine) for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; k.add('metal', new THREE.SphereGeometry(r * 0.36, 6, 5).scale(1, 1.6, 1), GOLD, x + Math.sin(a) * r * 1.2, y + h - 0.45, z + Math.cos(a) * r * 1.2); }
}
const bowl = (k, x, y, z, s = 1) => { k.box('stone', 0.8 * s, 0.7 * s, 0.8 * s, BROWN, x, y, z); k.turn('stone', [[0.24, 0], [0.18, 0.2], [0.55, 0.45], [0.72, 0.72], [0.66, 0.78]].map(([a, b]) => [a * s, b * s]), 12, 0x6c5a4c, x, y + 0.7 * s, z); k.add('plaster', new THREE.SphereGeometry(0.6 * s, 8, 5, 0, 7, 0, 1.5).scale(1, 0.7, 1), 0xb4573c, x, y + 1.35 * s, z); };
function rail(k, a, b, y, fine) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2; k.box('plaster', l, 0.16, 0.34, WHITE, x, y, z, ry); k.box('plaster', l, 0.16, 0.36, WHITE, x, y + 0.84, z, ry); const n = Math.round(l / (fine ? 0.45 : 1.5)); for (let i = 0; i <= n; i++) { const t = i / n, c = a[0] + (b[0] - a[0]) * t, d = a[1] + (b[1] - a[1]) * t; if (fine) k.turn('plaster', [[0.08, 0], [0.13, 0.2], [0.06, 0.45], [0.09, 0.68]], 6, WHITE, c, y + 0.16, d); else k.box('plaster', 0.15, 0.7, 0.15, WHITE, c, y + 0.14, d); } }

function arbob(k, p, H, fine, spots) {
  const f = p.axis, h = (x, z) => H(...f.at(x, z)), y0 = h(0, 1); k.own(f, y0);
  const F = 1.4, E = 9.5, top = 14.8;
  // the hall behind
  k.box('plaster', 26, E + 2, 16, YELLOW, 0, -1.5, -12.5); k.box('plaster', 25.6, 12, 48, YELLOW, 0, -1.5, -41); k.box('plaster', 31, 11.5, 13.5, YELLOW, -0.5, -1.5, -71.7); roof(k, -13, -65, 13, -17, 10.4, 3); roof(k, -16, -78.5, 15, -65, 9.9, 2.4);
  for (const s of [1, -1]) side(k, s * 12.95, -41, s * Math.PI / 2, 47, 10.2, fine, 4.2); side(k, -0.5, -78.5, Math.PI, 31, 10, fine, 4);
  // the portico
  for (const s of [1, -1]) {
    k.box('plaster', 4.6, E + 1.5, 4.8, YELLOW, s * 10.7, -1.5, -2.4); k.box('stone', 4.9, 2.9, 5.1, BROWN, s * 10.7, -1.5, -2.4); k.box('plaster', 5, 1, 0.3, WHITE, s * 10.7, E - 1.1, 0.1);
    const w = wall(k, s * 10.9, 0, 0); w.pic('lace', 2.9, 4.1, 0, 3.6, 0.06); w.box('plaster', 3.2, 0.16, 0.16, WHITE, 0, 7.7, 0.04); w.box('plaster', 3.2, 0.16, 0.16, WHITE, 0, 3.45, 0.04); w.box('metal', 1.1, 0.9, 0.06, 0x8c6a3c, 0, 2.1, 0.05);
    { const q = wall(k, s * 8.55, 0.1, 0); q.pic('border', 0.55, 7.6, 0, F, 0.05); } const sl = Math.atan2(top - E, 13.4), run = Math.hypot(top - E, 13.4);
    k.box('roof', run + 1, 0.24, 20.5, ROOF, s * 6.7, (E + top) / 2 + 0.1, -9.4, 0, -s * sl); k.box('plaster', run + 0.9, 0.5, 1, WHITE, s * 6.65, (E + top) / 2 - 0.35, 0.45, 0, -s * sl);
    { const g = new THREE.PlaneGeometry(run * 0.66, 0.55), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setX(i, u.getX(i) * 16); k.add('border', g, 0xffffff, s * 4.45, E + 2.55, 0.16, 0, -s * sl); }
  }
  // the wall over the columns ends in five pointed arches
  const low = []; for (let i = 0; i < 5; i++) { const x = -6.4 + i * 3.2; for (const [a, b] of [[-1.6, 8.35], [-1.15, 8.35], [-0.95, 8.9], [0, 9.55], [0.95, 8.9], [1.15, 8.35]]) low.push([x + a, b]); } low.push([8, 8.35]);
  k.cut('plaster', [...low, [13.2, 8.35], [13.2, E], [0, top - 0.3], [-13.2, E], [-13.2, 8.35]], [], 0.9, YELLOW, 0, 0, 0.05); k.cut('plaster', [[-13, E - 0.5], [13, E - 0.5], [0, top - 0.4]], [], 0.3, YELLOW, 0, 0, -17.9);
  for (let i = 0; i < 5; i++) { const x = -6.4 + i * 3.2, pts = [[-1.5, 8.38], [-1.05, 8.43], [-0.9, 8.95], [0, 9.6], [0.9, 8.95], [1.05, 8.43], [1.5, 8.38]]; for (let j = 1; j < pts.length; j++) { const [a, b] = pts[j - 1], [c, d] = pts[j]; k.box('plaster', Math.hypot(c - a, d - b) + 0.08, 0.16, 0.14, WHITE, x + (a + c) / 2, (b + d) / 2, 0.1, 0, Math.atan2(d - b, c - a)); } }
  for (const x of [-8, -4.8, -1.6, 1.6, 4.8, 8]) column(k, x, -0.8, F, 7, 0.44, fine);
  k.box('plaster', 17, 9, 0.3, YELLOW, 0, F, -4.5); k.box('plaster', 17, 0.2, 4.4, WHITE, 0, 9.6, -2.6);
  for (let i = 0; i < 5; i++) { const x = -6.4 + i * 3.2, door = i > 0 && i < 4; k.box('plaster', 2, door ? 3.3 : 2.5, 0.2, WHITE, x, door ? F : F + 0.9, -4.3); k.box('dark', 1.6, door ? 3 : 2.1, 0.22, door ? 0x6a2f22 : GLASS, x, door ? F : F + 1.1, -4.26); k.cut('plaster', keel(2, 2, 0.5, 4), [], 0.14, WHITE, x, 5.7, -4.18); k.cut('dark', keel(1.5, 1.8, 0.4, 4), [], 0, GLASS, x, 5.85, -4.15); if (fine) { k.box('plaster', 0.08, 2.2, 0.06, WHITE, x, 5.85, -4.13); k.box('plaster', 0.1, door ? 3 : 2.1, 0.06, door ? 0x8e4a34 : WHITE, x, door ? F : F + 1.1, -4.13); } }
  // the plaster garland in the gable
  k.add('plaster', new THREE.TorusGeometry(0.52, 0.12, 6, 20), WHITE, 0, 11.7, 0.12); k.add('plaster', new THREE.SphereGeometry(0.34, 10, 8).scale(1, 1, 0.4), WHITE, 0, 11.7, 0.12); for (const s of [1, -1]) for (let i = 0; i < 7; i++) k.add('plaster', new THREE.TorusGeometry(0.34 - i * 0.025, 0.075, 5, 12, 4.4), WHITE, s * (0.85 + i * 0.27), 11.55 + Math.sin(i * 1.5) * 0.24, 0.1, 0, i * 1.1);
  k.box('steps', 17, F + 1, 4.8, STONE, 0, -1, -2.3); for (let i = 0; i < 9; i++) k.box('steps', 18 + 0.2, F / 9 + 0.02, 4.6 - i * 0.38, 0x94675a, 0, i * F / 9, (4.6 - i * 0.38) / 2); for (const s of [1, -1]) { k.box('stone', 1.4, 1.6, 4.2, BROWN, s * 9.6, -0.3, 2); k.add('stone', new THREE.CapsuleGeometry(0.42, 1.3, 3, 8).rotateX(0.6), 0x4d4139, s * 9.6, 2.2, 1.9); k.add('stone', new THREE.SphereGeometry(0.5, 10, 8), 0x4d4139, s * 9.6, 3.15, 2.45); k.box('stone', 0.8, 0.4, 1.5, 0x4d4139, s * 9.6, 1.3, 2.4); }
  k.turn('metal', [[0.07, 0], [0.05, 6], [0, 6.05]], 6, 0xb9bdc0, 0, top, -1); for (const [j, c] of [[0, 0x2f7d46], [1, 0xf2f1ec], [2, 0xc4372f]]) k.add('plaster', wave(2.3, 0.38), c, 1.2, top + 4.9 + j * 0.38, -1);
  spots(f.at(0, 0));

  for (const s of [1, -1]) {      // the ranges, the wings, the corner pavilions
    const yw = Math.min(h(s * 44, 27), h(s * 44, 10), y0); k.own(f, y0); const R = 8.4, foot = -1.5 + Math.min(0, yw - y0), B = (x0, z0, x1, z1, H) => k.box('plaster', Math.abs(x1 - x0), H - foot, z1 - z0, YELLOW, (x0 + x1) / 2, foot, (z0 + z1) / 2);
    B(s * 13, -18.5, s * 50.8, -2.7, R); B(s * 38.2, -4, s * 50.8, 22.5, R); B(s * 34.8, 22, s * 54.6, 33, 9);
    side(k, s * 25.6, -2.7, 0, 25, R, fine); side(k, s * 31.9, -18.5, Math.PI, 37.6, R, fine); side(k, s * 38.2, 9.6, -s * Math.PI / 2, 24.4, R, fine); side(k, s * 50.8, 1.7, s * Math.PI / 2, 40.5, R, fine);
    roof(k, Math.min(s * 13, s * 50.8), -18.5, Math.max(s * 13, s * 50.8), -2.7, R, 2.2); roof(k, Math.min(s * 38.2, s * 50.8), -10, Math.max(s * 38.2, s * 50.8), 24, R, 2.1); roof(k, Math.min(s * 34.8, s * 54.6), 22, Math.max(s * 34.8, s * 54.6), 33, 9, 2.6);
    if (foot < -2) for (const [x, z, w, d] of [[s * 44.7, 27.5, 20.1, 11.3], [s * 44.5, 9.6, 12.9, 25]]) k.box('stone', w, 1.2 - foot, d, BROWN, x, foot, z);
    side(k, s * 44.7, 33, 0, 19.8, 9, fine, 3.3); side(k, s * 54.6, 27.5, s * Math.PI / 2, 11, 9, fine, 3.6); gable(k, s * 44.7, 33, 0, 12, 9, 2.5, fine, 3); gable(k, s * 34.8, 27.5, -s * Math.PI / 2, 10.6, 9, 2.4, fine, 3);
    for (const z of [23.4, 26.1, 28.9, 31.6]) column(k, s * 34.1, z, 1, 7.7, 0.36, fine); k.box('stone', 1.7, 2.5, 10.8, BROWN, s * 34.1, -1.5, 27.5); k.box('plaster', 1.6, 0.5, 10.8, WHITE, s * 34.1, 8.6, 27.5); for (const z of [24.8, 27.5, 30.2]) { k.box('dark', 0.1, 2.4, 1.2, GLASS, s * 34.74, 1.6, z); k.box('dark', 0.1, 2.3, 1.2, GLASS, s * 34.74, 5.4, z); }
    spots(f.at(s * 44, 15));
  }
  // the garden: silver hedges, bowls of flowers, lamps
  const put = (x, z) => k.own(f, h(x, z));
  for (const s of [1, -1]) { for (const [x0, x1, z] of [[9, 31, 12], [9, 31, 19], [12, 28, 27], [9, 33, 40], [12, 30, 48], [9, 33, 62]]) for (let x = x0; x < x1; x += 2) { const q = Math.abs(((x - x0) / 2) % 4 - 2) * 0.6, X = s * (x + 1), Z = z + q; put(X, Z); for (let c = 0; c < (fine ? 4 : 2); c++) { const e = Math.sin((x + c) * 91 + z * 7) * 0.5, r = (fine ? 0.5 : 0.75) + e * 0.16; k.add('plaster', new THREE.IcosahedronGeometry(r, 1).scale(1.15, 1, 1), c % 2 ? HEDGE : 0x7c9069, X + (c / (fine ? 4 : 2) - 0.4) * 2.1, 0.3 + e * 0.12, Z + e * 0.3, e * 5); } }
    for (let z = 9; z < 74; z += 8) { put(s * 6.4, z); bowl(k, s * 6.4, 0, z); } for (let z = 84; z < 128; z += 7) { const x = s > 0 ? 8.2 : -11.2; put(x, z); bowl(k, x, 0, z, 0.9); } }
  for (const [X, Z] of p.lamps) { k.own(null, H(X, Z)); k.turn('metal', [[0.34, 0], [0.3, 0.35], [0.12, 0.5], [0.07, 0.9], [0.055, 3.3], [0.09, 3.4]], 8, 0x17191a, X, 0, Z); for (const [a, b] of [[0, 0.4], [0.42, 0], [-0.42, 0]]) k.add('lamp', new THREE.SphereGeometry(0.19, 10, 8), 0xf3ead2, X + a, 3.6 + b, Z); k.box('metal', 0.85, 0.05, 0.05, 0x17191a, X, 3.35, Z); }
  spots(f.at(0, 45));
  // the cascade down the hill
  [96, 104, 112, 120].forEach((z, i) => { const x = -1.5, y = Math.max(h(x, z - 2.8), h(x, z + 2.8), h(x, z)); k.own(f, y); k.box('stone', 6, 1.9, 5.6, BROWN, x, -1.35, z); k.box('mosaic', 5.4, 0.1, 5, 0xffffff, x, 0.47, z); k.add('water', new THREE.PlaneGeometry(5.2, 4.8).rotateX(-Math.PI / 2), 0x5b8f9c, x, 0.6, z); for (const s of [1, -1]) { k.box('plaster', 0.4, 0.5, 5.8, WHITE, x + s * 3, 0.4, z); if (i % 2) k.turn('metal', [[0.3, 0], [0.22, 0.3], [0.3, 1.1], [0.42, 1.5], [0.3, 1.6]], 10, 0x8c7a52, x + s * 1.2, 0.5, z + 1.6); }
    if (i) { const g = new THREE.PlaneGeometry(5, 1.1), u = g.attributes.uv; for (let q = 0; q < 4; q++) u.setXY(q, u.getX(q) * 6, u.getY(q)); k.add('spray', g, 0xffffff, x, 0.25, z - 2.82); } });
  { const y = h(-1.5, 91); k.own(f, y); rail(k, [-5, 92], [2, 92], 0, fine); } spots(f.at(-1.5, 108));
  // the peacock fountain
  const [X, Z] = p.vase, yv = H(X, Z); k.own(null, yv); const petal = (r, m, a, b) => { const n = 72, s = new THREE.Shape(Array.from({ length: n }, (_, i) => { const t = i / n * Math.PI * 2, q = r * (0.9 + 0.1 * Math.abs(Math.cos(t * 4))); return new THREE.Vector2(Math.cos(t) * q, Math.sin(t) * q); })); k.add(m, new THREE.ExtrudeGeometry(s, { depth: b - a, bevelEnabled: false }).rotateX(-Math.PI / 2), m === 'mosaic' ? 0xffffff : 0x8d5d4c, X, a, Z); };
  for (const [r, c, y, t] of [[14, BROWN, 0, 0.5], [13.4, STONE, 0.42, 0.14]]) k.add('stone', new THREE.TorusGeometry(r, t, 4, 48).rotateX(Math.PI / 2).scale(1, 0.9, 1), c, X, y + 0.1, Z);
  petal(6.2, 'stone', -0.6, 1.35); petal(6.7, 'mosaic', 1.35, 1.62); k.add('water', new THREE.CircleGeometry(5.7, 32).rotateX(-Math.PI / 2), 0x6f9fb0, X, 1.66, Z);
  k.add('stone', new THREE.CylinderGeometry(1.5, 1.6, 0.9, 8), 0xa9c9bd, X, 2, Z); k.turn('stone', [[1.1, 0], [1.1, 0.5], [0.8, 0.75], [0.72, 1.1], [1.25, 1.5], [1.3, 1.85], [1.1, 1.95]], fine ? 28 : 14, 0xc3d9ce, X, 2.4, Z);
  const g = new THREE.LatheGeometry([[1.05, 0], [1.3, 0.7], [1.4, 1.6], [1.5, 2.6], [1.75, 3.6], [2.35, 4.7], [2.2, 4.72], [1.5, 3.9], [0, 3.8]].map((q) => new THREE.Vector2(...q)), 64), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const t = Math.atan2(a.getX(i), a.getZ(i)), q = 1 + (0.03 + 0.09 * Math.max(0, a.getY(i) / 4.7 - 0.4)) * (Math.abs(Math.cos(t * 5)) - 0.6); a.setX(i, a.getX(i) * q); a.setZ(i, a.getZ(i) * q); if (a.getY(i) > 4.5) a.setY(i, a.getY(i) + (Math.abs(Math.cos(t * 5)) - 0.5) * 0.35); } g.computeVertexNormals(); k.add('stone', g, 0xeae6db, X, 4.3, Z);
  for (let i = 0; i < 4; i++) k.add('feather', new THREE.CylinderGeometry(1.58, 1.3, 2.9, 10, 1, true, i * Math.PI / 2 + 0.13, Math.PI / 2 - 0.26), 0xffffff, X, 5.85, Z);
  if (fine) for (let i = 0; i < 24; i++) { const t = i / 24 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), P = [], T = []; for (let j = 0; j < 8; j++) for (const [e, q] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]]) { const u = (j + e) / 8, r = 6.6 - u * 3.6; P.push(X + s * r + c * q * 0.07, 1.7 + 9 * u * (1 - u), Z + c * r - s * q * 0.07); T.push((q + 1) / 2, u * 1.4); } const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); w.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length).fill(0.577), 3)); w.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); k.add('spray', w, 0xffffff); }
  spots(p.vase);
}
export const build = (place, world, scene) => { const m = more(); m.roof ||= m.stone; return stage(place, world, scene, arbob); };
