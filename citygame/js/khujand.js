// Khujand beyond Panjshanbe: the fortress with the museum, the Kamol Khujandi theatre and its fountain, the poet's
// mausoleum, the monument to Ismoil Somoni. Built from photographs, which are not used here; outlines from OpenStreetMap.
import * as THREE from '../vendor/three.module.min.js';
import { dress, texture, U } from './look.js';
import { Kit, round, keel, band } from './kit.js';

const SAND = 0xcbab89, SAND2 = 0xb99a7a, STONE = 0xc79f8c, GREY = 0xb5a897, GREY2 = 0x9c9082, CREAM = 0xe6d6ab, TILE = 0x6cab9b, GOLD = 0xe3ab33, BRONZE = 0x8c7443, DARKB = 0x2b2a28, DARK = 0x1b1e20, GRANITE = 0xae7867, WOOD = 0x8a5527;
export const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = texture(c); t.anisotropy = 8; return t; };
export const flower = (g, x, y, r, n, petal, heart) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; g.fillStyle = petal; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, r * 0.42, r * 0.2, a, 0, 7); g.fill(); } g.fillStyle = heart; g.beginPath(); g.arc(x, y, r * 0.24, 0, 7); g.fill(); };
const uvs = (g, x, y) => { const q = g.attributes.uv; for (let i = 0; i < q.count; i++) q.setXY(i, q.getX(i) * x, q.getY(i) * y); return g; };

let mats = null;
export function materials() {
  if (mats) return mats;
  const D = THREE.DoubleSide, lit = (map, more = {}) => new THREE.MeshLambertMaterial({ map, vertexColors: true, ...more }), plain = (detail, size, strength, bump) => dress(new THREE.MeshLambertMaterial({ vertexColors: true, side: D }), { detail, size, strength, bump });
  const words = paint(512, 512, (g, w) => {
    g.clearRect(0, 0, w, w); g.fillStyle = '#6d4f2c'; g.textAlign = 'center'; g.font = '700 52px Georgia, "Times New Roman", serif';
    ['ОСОРХОНАИ ТАЪРИХИИ', 'ВИЛОЯТИ СУҒД', '', 'ИСТОРИЧЕСКИЙ МУЗЕЙ', 'СОГДИЙСКОЙ ОБЛАСТИ', '', 'HISTORICAL MUSEUM', 'OF SUGHD REGION'].forEach((s, i) => g.fillText(s, w / 2, 62 + i * 60, 490));
  });
  const door = paint(256, 256, (g, S) => {
    g.fillStyle = '#7a4a22'; g.fillRect(0, 0, S, S); g.strokeStyle = '#4b2b12'; g.lineWidth = 6; g.strokeRect(8, 8, 112, 240); g.strokeRect(136, 8, 112, 240);
    for (const x of [64, 192]) for (const y of [50, 128, 206]) { g.strokeStyle = '#a36a34'; g.lineWidth = 5; g.strokeRect(x - 42, y - 32, 84, 64); flower(g, x, y, 27, 8, '#b67a3e', '#5a3517'); }
  });
  const belt = paint(1024, 128, (g, w, h) => {      // white stars on dark green, round the dome
    g.fillStyle = '#244f4b'; g.fillRect(0, 0, w, h); g.fillStyle = '#d9d2b0'; g.fillRect(0, 4, w, 6); g.fillRect(0, h - 10, w, 6);
    for (let i = 0; i < 16; i++) { const x = i * 64 + 32; g.strokeStyle = '#dfe8dc'; g.lineWidth = 5; g.beginPath(); for (const [a, b] of [[0, -40], [27, 0], [0, 40], [-27, 0], [0, -40]]) g.lineTo(x + a, 64 + b); g.stroke(); flower(g, x, 64, 20, 6, '#e6ece2', '#7fb7a6'); flower(g, x + 32, 30, 9, 4, '#8cc3b0', '#dfe8dc'); flower(g, x + 32, 98, 9, 4, '#8cc3b0', '#dfe8dc'); }
  });
  const tiles = paint(256, 512, (g, w, h) => {      // blue glazed panel with a niche
    g.fillStyle = '#e2d2a4'; g.fillRect(0, 0, w, h); g.fillStyle = '#2d5f8e'; g.fillRect(18, 18, w - 36, h - 36);
    for (let y = 46; y < h - 30; y += 42) for (const x of [42, w - 42]) flower(g, x, y, 17, 6, '#d6e3e4', '#d9a441'); for (let x = 42; x < w; x += 43) flower(g, x, 42, 17, 6, '#d6e3e4', '#d9a441');
    g.fillStyle = '#ead9a8'; g.beginPath(); g.moveTo(68, h - 20); g.lineTo(68, 190); g.quadraticCurveTo(72, 110, w / 2, 76); g.quadraticCurveTo(w - 72, 110, w - 68, 190); g.lineTo(w - 68, h - 20); g.closePath(); g.fill();
    g.strokeStyle = '#b9945a'; g.lineWidth = 5; g.stroke(); g.fillStyle = '#b08b56'; for (let y = 220; y < h - 40; y += 44) for (let x = 92; x < w - 76; x += 36) { g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); }
  });
  const spray = paint(64, 256, (g, w, h) => { g.clearRect(0, 0, w, h); for (let i = 0; i < 260; i++) { const y = (i * 97) % h, x = 32 + Math.sin(i * 12.9) * 22 * Math.abs(Math.sin(i * 4.1)); g.fillStyle = `rgba(240,247,250,${0.25 + ((i * 37) % 60) / 100})`; g.fillRect(x, y, 2 + (i % 3) * 2, 5 + (i % 7) * 3); } });
  return mats = {
    brick: plain('brick', 1.6, 1.3, 1), rough: plain('concrete', 1.6, 1.4, 1.2), stone: plain('concrete', 3.5, 0.9, 0.5), plaster: plain('plaster', 3, 0.5, 0.35), steps: plain('tiles', 3, 0.7, 0.4),
    dark: new THREE.MeshBasicMaterial({ vertexColors: true, side: D }), metal: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.45, envMapIntensity: 1.1, side: D }),
    glaze: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.05, roughness: 0.3, envMapIntensity: 0.9 }), lamp: new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffdfa8, emissiveIntensity: 0 }),
    water: dress(new THREE.MeshLambertMaterial({ vertexColors: true }), { gloss: 'water' }),
    words: lit(words, { transparent: true, depthWrite: false }), door: lit(door), belt: lit(belt), tiles: lit(tiles), spray: new THREE.MeshBasicMaterial({ map: spray, vertexColors: true, transparent: true, depthWrite: false, side: D, opacity: 0.75 }),
  };
}

// a figure of bronze or stone, in metres of its own height: s scales all of it
function person(k, mat, c, x, y, z, s, o = {}) {
  const limb = (a, b, r0, r1 = r0) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r1, r0, d.length(), 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); k.add(mat, g.scale(s, s, s), c, x + (A.x + B.x) / 2 * s, y + (A.y + B.y) / 2 * s, z + (A.z + B.z) / 2 * s); k.add(mat, new THREE.SphereGeometry(r1 * s, 8, 6), c, x + B.x * s, y + B.y * s, z + B.z * s); };
  const ball = (r, a, sc = [1, 1, 1], col = c, m = mat) => k.add(m, new THREE.SphereGeometry(r * s, 14, 10).scale(...sc), col, x + a[0] * s, y + a[1] * s, z + a[2] * s);
  const robe = (profile, folds, deep, flat) => { const g = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r * s, h * s)), o.fine ? 48 : 16), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), h = p.getY(i) / s, w = 1 + Math.sin(a * folds + h * 2) * deep * Math.max(0, 1 - h / 1.25); p.setXYZ(i, p.getX(i) * w, p.getY(i), p.getZ(i) * w * flat); } g.computeVertexNormals(); k.add(mat, g, c, x, y, z); };
  robe(o.slim ? [[0.2, 0], [0.19, 0.3], [0.17, 0.55], [0.185, 0.85], [0.2, 0.95], [0.14, 1.12], [0.17, 1.3], [0.19, 1.42], [0.06, 1.5], [0.055, 1.56]] : [[0.3, 0], [0.28, 0.3], [0.25, 0.7], [0.22, 1], [0.215, 1.1], [0.25, 1.3], [0.26, 1.42], [0.16, 1.5], [0.07, 1.53], [0.065, 1.58]], 9, 0.07, 0.72);
  ball(0.1, [0, 1.67, 0.01], [0.88, 1.15, 1]); ball(0.03, [0, 1.66, 0.1]);
  return { limb, ball };
}

// ---- the fortress
const merlon = (k, x, y, z, ry, w) => { k.box('brick', w, 0.55, 0.42, SAND, x, y, z, ry); k.add('brick', new THREE.CylinderGeometry(w / 2, w / 2, 0.42, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), SAND, x, y + 0.55, z, ry); };
function rampart(k, r, h, fine, tooth = 1.5) {
  const turn = r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? r : [...r].reverse();
  turn.forEach((a, i) => {
    const b = turn[(i + 1) % turn.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, nx = uz, nz = -ux, ry = Math.atan2(nx, nz), at = (d, o) => [a[0] + ux * d + nx * o, a[1] + uz * d + nz * o];
    const [x, z] = at(l / 2, -0.3), n = Math.max(1, Math.round(l / tooth)); k.box('brick', l, h + 1.5, 0.6, SAND, x, -1.5, z, ry);
    { const [c, d] = at(l / 2, 0.02); k.box('rough', l + 0.2, 2.1, 0.3, STONE, c, -1.5, d, ry); }
    for (let j = 0; j < n; j++) { const [c, d] = at(((j + 0.5) / n) * l, -0.25); if (fine) merlon(k, c, h, d, ry, l / n * 0.68); else k.box('brick', l / n * 0.68, 0.95, 0.42, SAND, c, h, d, ry); }
    if (fine && l > 7) for (let j = 2; j < n - 1; j += 3) { const [c, d] = at((j / n) * l, 0.01); k.box('dark', 0.26, 0.62, 0.06, DARK, c, h - 0.95, d, ry); }
  });
  k.add('stone', new THREE.ShapeGeometry(new THREE.Shape(r.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2), SAND2, 0, h - 0.9, 0);
}
function tower(k, x, z, r, h, fine) {
  const top = r * 0.66, at = (y) => r + (top - r) * Math.pow(Math.max(0, y) / h, 0.85);
  k.turn('brick', [[r, -1.5], ...Array.from({ length: 9 }, (_, i) => [at(h * i / 8), h * i / 8])], fine ? 36 : 16, SAND, x, 0, z); k.turn('stone', [[0, h - 0.9], [top, h - 0.9]], 16, SAND2, x, 0, z);
  k.turn('rough', [[r + 0.3, -1.5], [r + 0.3, 0.8], [r + 0.12, 1], [r - 0.2, 1]], fine ? 30 : 14, STONE, x, 0, z);
  const n = 15; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, w = (2 * Math.PI * top / n) * 0.7, q = top - 0.2; if (fine) merlon(k, x + Math.sin(a) * q, h, z + Math.cos(a) * q, a, w); else k.box('brick', w, 0.95, 0.42, SAND, x + Math.sin(a) * q, h, z + Math.cos(a) * q, a); }
  for (const [y, m, t] of [[h - 1.5, 12, 0.7], [h * 0.52, 12, 0.75]]) for (let i = 0; i < m; i++) { const a = ((i + 0.5) / m) * Math.PI * 2, q = at(y + 0.3) - 0.01; k.box('dark', 0.3, t, 0.14, DARK, x + Math.sin(a) * q, y, z + Math.cos(a) * q, a); }
}
function fortress(k, p, H, fine, spots) {
  const y = Math.min(...p.keep.map((q) => H(...q)), H(...p.gate.at(0, 4)));
  k.own(null, y); rampart(k, p.keep, 7.4, fine); spots(p.gate.at(0, 0));
  for (const [x, z, r, h] of p.towers) { k.own(null, H(x, z)); tower(k, x, z, r, h, fine); }
  k.own(p.gate, H(...p.gate.at(0, 5)));
  // the curtain between the towers
  k.box('brick', 18, 9.9, 3.8, SAND, 0, -1.5, -0.75); k.box('stone', 18, 0.2, 3.4, SAND2, 0, 8.4, -0.9);
  for (let x = -6.2; x < 6.5; x += 1.25) if (Math.abs(x) > 2.9) { merlon(k, x, 8.4, 0.95, 0, 0.86); k.box('dark', 0.28, 0.66, 0.06, DARK, x + 0.6, 7.3, 1.16); }
  // the gate block spreads like the foot of a tree
  const edge = Array.from({ length: 11 }, (_, i) => { const t = i / 10; return [2.45 + 2.1 * Math.pow(1 - t, 2.6), 1.05 + t * 8.15]; });
  k.cut('brick', [[-4.55, -1], [4.55, -1], ...edge, ...edge.slice().reverse().map(([a, b]) => [-a, b])], [[[-1.65, 1.05], [-1.65, 4.7], [1.65, 4.7], [1.65, 1.05]]], 2.2, SAND, 0, 0, 3.2);
  for (let i = 0; i < 4; i++) { merlon(k, -1.84 + i * 1.23, 9.2, 2.95, 0, 0.84); if (i < 3) k.box('dark', 0.28, 0.66, 0.06, DARK, -1.23 + i * 1.23, 8.1, 3.21); } for (const s of [1, -1]) merlon(k, s * 2.25, 9.2, 2, Math.PI / 2, 0.84);
  k.box('dark', 3.3, 3.65, 0.1, 0x1a130d, 0, 1.05, 1.5); k.box('metal', 3.5, 0.25, 0.4, WOOD, 0, 4.6, 2.95);
  k.add('door', new THREE.PlaneGeometry(3.1, 3.6), 0xffffff, 0, 2.85, 1.95);
  k.add('words', new THREE.PlaneGeometry(3.9, 2.9), 0xffffff, 0, 6.45, 3.23);
  for (let i = 0; i < 7; i++) { const t = i * 0.4; k.box('steps', 17.2 - i * 0.1, 0.16, 7.6 - t - 1, 0xc3bdb4, 0, i * 0.15, 1 + (7.6 - t - 1) / 2); } for (const s of [1, -1]) { k.box('steps', 1.3, 0.55, 1.3, 0xb8b0a5, s * 2.5, 1.05, 4.2); k.turn('metal', [[0.22, 0], [0.16, 0.25], [0.5, 0.62], [0.55, 0.7]], 12, 0xd9a63a, s * 2.5, 1.6, 4.2); k.add('plaster', new THREE.SphereGeometry(0.48, 9, 6, 0, 7, 0, 1.6), 0x5f8a3a, s * 2.5, 2.3, 4.2); }
  // the flag
  k.turn('metal', [[0.06, 0], [0.04, 5.2], [0, 5.25]], 6, 0xb9bdc0, 0, 9, 0.4); for (const [j, c] of [[0, 0x2f7d46], [1, 0xf2f1ec], [2, 0xc4372f]]) k.add('plaster', wave(2.3, 0.38), c, 1.2, 13 + j * 0.38, 0.4);
  for (const [x, z] of p.lamps) { k.own(null, H(x, z)); k.turn('metal', [[0.34, 0], [0.3, 0.35], [0.12, 0.5], [0.07, 0.9], [0.055, 3.1], [0.09, 3.2]], 8, 0x17191a, x, 0, z); for (const [a, b] of [[0, 0.42], [0.4, 0], [-0.4, 0]]) { k.turn('lamp', [[0.07, 0], [0.13, 0.34], [0.02, 0.38]], 6, 0xf1e6c8, x + a, 3.15 + b, z); k.turn('metal', [[0.17, 0.36], [0.03, 0.56], [0, 0.62]], 6, 0x17191a, x + a, 3.15 + b, z); } k.box('metal', 0.8, 0.05, 0.05, 0x17191a, x, 3.1, z); }
  { const at = p.wall.reduce((s, q) => [s[0] + q[0] / p.wall.length, s[1] + q[1] / p.wall.length], [0, 0]); k.own(null, Math.min(...p.wall.map((q) => H(...q)))); rampart(k, p.wall, 5.6, fine); spots(at); }
  { k.own(null, Math.min(...p.old.map((q) => H(...q)))); rampart(k, p.old, 6.2, fine, 1.8); spots(p.old[0]); }
}
export const wave = (w, h) => { const g = new THREE.PlaneGeometry(w, h, 10, 1), q = g.attributes.position; for (let i = 0; i < q.count; i++) q.setZ(i, Math.sin(q.getX(i) * 3) * 0.12 * (q.getX(i) / w + 0.5)); g.computeVertexNormals(); return g; };

// ---- the theatre: six columns, and dancers carved above them
function theatre(k, p, H, fine, spots) {
  const [fx, fz] = p.fountain, y0 = H(...p.front.at(0, 1)); k.own(p.front, y0);
  const box = (w, h, d, c, x, y, z, m = 'stone') => k.box(m, w, h, d, c, x, y, z);
  // the hall behind and its sides
  box(30, 14.4, 66, GREY, 0, -1, -43.6); box(21, 16.5, 30, GREY, 0, 0, -22); box(18, 20, 20, GREY, 0, 0, -58); box(30.7, 0.5, 66.5, GREY2, 0, 12.1, -43.6);
  for (const s of [1, -1]) {
    box(0.25, 1, 64, GREY, s * 14.9, 13.6, -43); for (let z = -12; z > -76; z -= 4) { box(0.5, 1.25, 0.6, GREY, s * 14.9, 13.4, z); }
    for (let z = -14; z > -74; z -= 4.3) { k.box('dark', 0.1, 3.4, 1.7, 0x2a3033, s * 15.02, 1.6, z); k.box('dark', 0.1, 3.2, 1.7, 0x2a3033, s * 15.02, 7, z); if (fine) { box(0.35, 11, 0.7, GREY, s * 15.05, 0.5, z + 2.15); k.box('plaster', 0.16, 0.2, 2.2, 0xcabba9, s * 15.05, 5.1, z); k.box('plaster', 0.16, 0.2, 2.2, 0xcabba9, s * 15.05, 10.3, z); } }
    // the wing beside the portico: a deep arch, three slots, a frieze
    k.cut('stone', [[-2.35, -1], [2.35, -1], [2.35, 11.4], [-2.35, 11.4]], [-1.25, 0, 1.25].map((x) => round(0.72, 6.6, 8, 1, x).map(([a, b]) => [a, b + 1.7])), 1.2, GREY, s * 12.65, 0, -2.4);
    k.box('dark', 4.4, 8, 0.1, 0x201d1b, s * 12.65, 1.5, -3.4); box(5.1, 0.5, 5.6, GREY2, s * 12.65, 11.1, -4.6); box(4.9, 0.9, 5.4, GREY, s * 12.65, 11.6, -4.7);
    k.cut('stone', [[-4, -1], [4, -1], [4, 11.4], [-4, 11.4]], [round(3.4, 6.2, 12, 1).map(([a, b]) => [a, b + 1.2])], 1, GREY, s * 15.01, 0, -6.4, s * Math.PI / 2); k.box('dark', 0.1, 9.3, 3.6, 0x201d1b, s * 14.1, 1, -6.4);
    if (fine) { box(4.5, 0.8, 0.1, 0xc4b4a2, s * 12.65, 9.9, -2.35); for (let i = 0; i < 8; i++) k.add('stone', new THREE.TorusGeometry(0.2, 0.06, 5, 10), GREY2, s * 12.65 - 1.95 + i * 0.56, 10.3, -2.28); for (let x = 10.6; x < 15; x += 0.55) k.turn('stone', [[0.1, 0], [0.16, 0.3], [0.07, 0.7], [0.12, 0.85]], 6, GREY, s * x, 12.5, -2.3); box(4.9, 0.18, 0.4, GREY, s * 12.65, 13.35, -2.3); }
  }
  // the portico
  box(21, 3, 6.2, GREY2, 0, -1, -3.2, 'steps'); for (let i = 0; i < 12; i++) box(17.5, 0.17, 5.4 - i * 0.4, 0xaaa196, 0, i * 0.167, (5.4 - i * 0.4) / 2, 'steps');
  for (const s of [1, -1]) { box(1.9, 2.1, 4.6, GREY, s * 9.6, -0.1, 2.2); box(2.1, 0.2, 4.8, GREY2, s * 9.6, 2, 2.2); }
  box(21, 11, 0.5, 0x8f7f70, 0, 1.5, -5.6);
  for (const x of [-5.75, -2.9, 0, 2.9, 5.75]) { const mid = Math.abs(x) < 3; k.box('dark', 1.7, mid ? 3.6 : 2.6, 0.1, 0x181a1b, x, mid ? 2 : 2.9, -5.3); k.box('dark', 1.6, 2.3, 0.1, 0x2b3236, x, 6.9, -5.3); k.add('stone', new THREE.TorusGeometry(0.62, 0.12, 6, 16), GREY, x, 10.2, -5.3); if (fine) { for (const d of [-0.95, 0.95]) box(0.2, 3.8, 0.2, GREY, x + d, 2, -5.28); box(2.4, 0.3, 0.5, GREY, x, 6.2, -5.2); box(2.1, 0.22, 0.4, GREY, x, 9.3, -5.25); } }
  const column = (x) => { const n = fine ? 32 : 10, g = new THREE.LatheGeometry([[0.56, 2.55], [0.52, 5.5], [0.44, 9.9]].map((q) => new THREE.Vector2(...q)), n), q = g.attributes.position; if (fine) for (let i = 0; i < q.count; i++) { const a = Math.floor(i / 3) % 2 ? 0.92 : 1.02; q.setX(i, q.getX(i) * a); q.setZ(i, q.getZ(i) * a); } g.computeVertexNormals(); k.add('stone', g, GREY, x, 0, -1); box(1.35, 0.35, 1.35, GREY2, x, 2, -1); k.turn('stone', [[0.66, 2.35], [0.68, 2.45], [0.56, 2.6]], 16, GREY, x, 0, -1);
    k.turn('stone', [[0.46, 9.85], [0.52, 10], [0.48, 10.1], [0.72, 11]], 10, 0xc3b3a0, x, 0, -1); box(1.5, 0.25, 1.5, GREY, x, 11, -1); if (fine) for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; k.add('stone', new THREE.SphereGeometry(0.19, 6, 5).scale(1, 1.7, 1), 0xc3b3a0, x + Math.sin(a) * 0.58, 10.5, -1 + Math.cos(a) * 0.58); } };
  for (const x of [-7.1, -4.3, -1.45, 1.45, 4.3, 7.1]) column(x);
  for (const s of [1, -1]) { box(1.1, 9.2, 1.1, GREY, s * 9.9, 2, -1); box(1.35, 0.5, 1.35, 0xc3b3a0, s * 9.9, 10.7, -1); box(1.9, 9.2, 0.4, GREY, s * 8.6, 2, -2); if (fine) for (let i = 0; i < 5; i++) box(0.2, 9, 0.2, 0xc4b4a2, s * (7.9 + i * 0.36), 2, -1.75); }
  box(21.2, 1, 6.2, GREY, 0, 11.25, -3.1); box(21.9, 0.35, 6.9, 0xc3b3a0, 0, 12.25, -3.1); box(21.3, 3.9, 5.9, GREY, 0, 12.6, -3.2); box(21.9, 0.35, 6.5, 0xc3b3a0, 0, 16.5, -3.2);
  if (fine) { for (let x = -10.2; x < 10.5; x += 0.6) box(0.3, 0.25, 0.3, 0xc3b3a0, x, 11.98, 0.05); }
  box(20.2, 0.2, 0.2, 0xc3b3a0, 0, 12.95, -0.2); box(20.2, 0.2, 0.2, 0xc3b3a0, 0, 16.1, -0.2);
  const lean = [-8.6, -7.6, -4.2, -3.2, -2.4, -1.2, -0.3, 0.7, 1.9, 2.8, 3.8, 7.4, 8.4];      // the dancers
  lean.forEach((x, i) => { const w = (a, b, r) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]); k.add('stone', new THREE.CapsuleGeometry(r, d, 2, 6).scale(1, 1, 0.55), 0xc8b8a5, x + (a[0] + b[0]) / 2, 13.15 + (a[1] + b[1]) / 2, -0.22, 0, Math.atan2(b[0] - a[0], b[1] - a[1]) * -1); }, t = ((i * 7) % 5 - 2) * 0.13;
    w([0, 1.15], [t, 1.9], 0.23); k.add('stone', new THREE.SphereGeometry(0.19, 8, 6).scale(1, 1.15, 0.6), 0xc8b8a5, x + t * 1.3, 15.62, -0.2); w([0, 1.1], [-0.25 - t, 0.15], 0.16); w([0, 1.1], [0.3 - t, 0.15], 0.15); if (fine) { w([t, 1.95], [t + 0.55, 1.75 + (i % 3) * 0.3], 0.09); w([t, 1.95], [t - 0.5, 1.5 + (i % 2) * 0.75], 0.09); } });
  k.turn('metal', [[0.06, 0], [0.04, 4], [0, 4.05]], 6, 0xb9bdc0, 0, 16.8, -3); for (const [j, c] of [[0, 0x2f7d46], [1, 0xf2f1ec], [2, 0xc4372f]]) k.add('plaster', wave(1.8, 0.3), c, 0.95, 20 + j * 0.3, -3);
  spots(p.front.at(0, 0));

  // the fountain before it
  k.own(null, H(fx, fz));
  const cyl = (R, h, c, y, m = 'rough', open = false) => k.add(m, new THREE.CylinderGeometry(R, R, h, fine ? 48 : 20, 1, open), c, fx, y + h / 2, fz);
  cyl(8, 1.3, 0xa29a8c, -0.5); k.add('water', new THREE.CircleGeometry(7.5, 32).rotateX(-Math.PI / 2), 0x5b8f86, fx, 0.83, fz); k.add('rough', new THREE.TorusGeometry(7.85, 0.28, 6, 40).rotateX(Math.PI / 2), 0x3a3b3c, fx, 0.88, fz);
  cyl(3.7, 1.5, 0x6e6a5c, 0.5); k.add('water', new THREE.CircleGeometry(3.5, 24).rotateX(-Math.PI / 2), 0x5b8f86, fx, 2.06, fz); k.add('rough', new THREE.TorusGeometry(3.65, 0.17, 6, 32).rotateX(Math.PI / 2), 0x3a3b3c, fx, 2.06, fz);
  if (fine) { for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; k.add('rough', new THREE.SphereGeometry(0.42, 8, 5).scale(1, 0.5, 1), 0x46484a, fx + Math.sin(a) * 8, 1, fz + Math.cos(a) * 8); } for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2; k.add('rough', new THREE.SphereGeometry(0.3, 7, 5).scale(1, 0.5, 1), 0x46484a, fx + Math.sin(a) * 3.72, 2.13, fz + Math.cos(a) * 3.72); } }
  for (const [r, h, y] of [[1.5, 0.3, 2], [1.15, 0.3, 2.3], [0.85, 0.35, 2.6]]) cyl(r, h, 0x3a3b3c, y, 'rough');
  { const q = person(k, 'metal', DARKB, fx, 2.95, fz, 1.75, { slim: true, fine }); q.limb([0.18, 1.4, 0], [0.3, 1.18, 0.06], 0.05, 0.045); q.limb([0.3, 1.18, 0.06], [0.1, 1.08, 0.2], 0.042, 0.035); q.limb([-0.18, 1.4, 0], [-0.33, 1.28, 0.04], 0.05, 0.045); q.limb([-0.33, 1.28, 0.04], [-0.36, 1.55, 0.06], 0.042, 0.035); q.ball(0.09, [0, 1.72, -0.07]); q.ball(0.11, [0.02, 1.05, 0.2], [1, 0.6, 1]); k.add('metal', new THREE.TorusGeometry(0.62, 0.035, 6, 24, Math.PI * 1.15), DARKB, fx - 0.95, 4.9, fz); }
  // jets: paths of thrown water
  const jet = (a, r0, y0, out, up, wide) => { const n = 9, p = [], t = [], c = Math.cos(a), s = Math.sin(a), end = (up + Math.sqrt(up * up + 2 * 9.8 * (y0 - 0.85))) / 9.8, at = (i, q) => { const u = (i / n) * end, r = r0 + out * u, w = wide * (0.4 + i / n) * q; return [fx + s * r + c * w, y0 + up * u - 4.9 * u * u, fz + c * r - s * w]; };
    for (let i = 0; i < n; i++) for (const [e, q] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]]) { p.push(...at(i + e, q)); t.push((q + 1) / 2, (i + e) / n * 1.6); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(p.length).fill(0.577), 3)); k.add('spray', g, 0xffffff); };
  for (let i = 0; i < 28; i++) jet(i / 28 * Math.PI * 2, 3.7, 2.1, 2.9, 2.4, 0.1); for (let i = 0; i < 20; i++) jet((i + 0.5) / 20 * Math.PI * 2, 2.9, 2.05, i % 2 ? 0.9 : -0.3, 6.2, 0.16);
  spots(p.fountain);
}

// ---- the poet's mausoleum
function kamol(k, p, H, fine, spots) {
  k.own(p.axis, H(p.axis.ox, p.axis.oz)); const oct = (m, R0, R1, h, c, y, open = false) => k.add(m, new THREE.CylinderGeometry(R1, R0, h, 8, 1, open).rotateY(Math.PI / 8), c, 0, y + h / 2, 0), B = 1.5, seg = fine ? 48 : 20;
  for (let i = 0; i < 10; i++) oct('steps', 12 - i * 0.3, 12 - i * 0.3, 0.15 + (i ? 0 : 1), i % 2 ? 0xb9b4ac : 0xa9a49c, i * 0.15 - (i ? 0 : 1));
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * Math.PI / 4, n = i * Math.PI / 4, R = 7.5;
    for (const s of [-1, 1]) { const x = Math.sin(a) * R + Math.cos(a) * s * 0.48, z = Math.cos(a) * R - Math.sin(a) * s * 0.48; k.box('stone', 0.8, 0.55, 0.8, 0xb48a72, x, B, z, a); k.turn('plaster', [[0.36, 0.5], [0.38, 0.65], [0.26, 0.8], [0.36, 1.15], [0.34, 1.35], [0.29, 1.5], [0.27, 6.1], [0.36, 6.3], [0.3, 6.45], [0.42, 7]], fine ? 14 : 8, CREAM, x, B, z); k.box('plaster', 0.85, 0.3, 0.85, CREAM, x, B + 6.9, z, a); }
    const L = 2 * R * Math.sin(Math.PI / 8), D = R * Math.cos(Math.PI / 8), q = [[-L / 2, 7.9], [-L / 2, 6.95]]; const N = 5, w = (L - 1.7) / N; for (let j = 0; j < N; j++) { const x0 = -L / 2 + 0.85 + j * w; for (let t = 0; t <= 6; t++) q.push([x0 + w * t / 6, 6.95 + Math.sin(Math.PI * t / 6) * 0.55]); } q.push([L / 2, 6.95], [L / 2, 7.9]);      // a hem of small arches
    k.cut('plaster', q.reverse(), [], 0.5, CREAM, Math.sin(n) * (D + 0.25), B, Math.cos(n) * (D + 0.25), n);
  }
  oct('plaster', 7.9, 8.15, 0.5, CREAM, B + 7.4); oct('plaster', 8.3, 8.3, 0.9, 0xeadcb5, B + 7.9); oct('plaster', 8.5, 8.9, 0.4, CREAM, B + 8.8); oct('plaster', 8.9, 7, 0.35, 0xd8cba6, B + 9.2);
  k.turn('plaster', [[7, 9.5], [6.9, 9.7], [6.75, 10.4], [6.35, 10.45]], seg, 0xe9e7e0, 0, B, 0);
  k.add('belt', uvs(new THREE.CylinderGeometry(5.98, 6.3, 1, seg, 1, true), 3, 1), 0xffffff, 0, B + 10.9, 0);
  k.turn('glaze', [[5.99, 11.38], [5.65, 12.4], [5, 13.5], [3.9, 14.5], [2.5, 15.15], [1.1, 15.45], [0, 15.5]], seg, TILE, 0, B, 0); k.add('plaster', new THREE.SphereGeometry(6.2, 24, 8, 0, 7, 0, 1.2).scale(1, 0.55, 1), 0xd9c795, 0, B + 8.6, 0);
  // the tomb within
  oct('stone', 3.5, 3.5, 0.4, 0xa58672, B); oct('plaster', 3, 3, 3.9, CREAM, B + 0.4);
  for (let i = 0; i < 8; i++) { const n = i * Math.PI / 4, D = 3 * Math.cos(Math.PI / 8) + 0.02, a = n + Math.PI / 8; k.add('tiles', new THREE.PlaneGeometry(1.95, 3.4), 0xffffff, Math.sin(n) * D, B + 2.35, Math.cos(n) * D, n); k.turn('plaster', [[0.2, 0.4], [0.2, 0.7], [0.13, 0.8], [0.13, 3.8], [0.22, 4.1]], 8, 0xd9c48f, Math.sin(a) * 3, B, Math.cos(a) * 3); }
  k.box('dark', 0.85, 2.2, 0.08, 0x3a2717, 0, B + 0.5, 3 * Math.cos(Math.PI / 8) + 0.03);
  oct('plaster', 3.1, 3.35, 0.45, 0xdcc88f, B + 4.3); oct('plaster', 2.3, 2.2, 0.8, CREAM, B + 4.75); k.turn('plaster', [[2.2, 5.5], [2.3, 6], [2.1, 6.9], [1.4, 7.7], [0.5, 8.1], [0, 8.2]], fine ? 28 : 12, 0xd8b667, 0, B, 0);
  spots([p.axis.ox, p.axis.oz]);
}

// ---- Ismoil Somoni on his red pillar
function somoni(k, p, H, fine, spots) {
  k.own(p.axis, H(p.axis.ox, p.axis.oz)); const turn = 0.0, sq = (w, h, c, y, m = 'stone') => k.box(m, w, h, w, c, 0, y, 0, turn);
  for (let i = 0; i < 6; i++) sq(12.8 - i * 0.6, 0.16 + (i ? 0 : 1), 0xb9a79c, i * 0.15 - (i ? 0 : 1), 'steps');
  sq(5, 0.5, 0x8b5b4d, 0.9); sq(3.8, 11, GRANITE, 1.3); sq(4.1, 0.25, 0x946253, 12.2); sq(3.95, 1.7, 0x6f5a3b, 3.2, 'metal'); for (const y of [3.05, 4.85]) sq(4.05, 0.16, 0x8f7440, y, 'metal');
  if (fine) { for (let f = 0; f < 4; f++) for (let i = 0; i < 7; i++) { const a = f * Math.PI / 2, d = -1.55 + i * 0.52, x = Math.sin(a) * 1.99 + Math.cos(a) * d, z = Math.cos(a) * 1.99 - Math.sin(a) * d; k.add('metal', new THREE.CapsuleGeometry(0.12, 0.7, 2, 6).scale(1, 1, 0.5), BRONZE, x, 3.85, z, a); k.add('metal', new THREE.SphereGeometry(0.13, 7, 5), BRONZE, x, 4.5, z); }
    for (let y = 2.4; y < 12.2; y += 1.24) k.box('stone', 3.83, 0.03, 3.83, 0x8d5d50, 0, y, 0); }
  const s = 5.5, y = 12.45, q = person(k, 'metal', BRONZE, 0, y, 0, s, { fine });
  // the cloak, open in front
  { const g = new THREE.CylinderGeometry(0.27 * s, 0.4 * s, 1.42 * s, fine ? 40 : 14, 6, true, 0.55, Math.PI * 2 - 1.1), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const t = Math.atan2(a.getX(i), a.getZ(i)), f = 1 + Math.sin(t * 13) * 0.045 * (0.5 - a.getY(i) / (1.42 * s)); a.setXYZ(i, a.getX(i) * f, a.getY(i), a.getZ(i) * f * 0.78 - 0.04 * s); } g.computeVertexNormals(); k.add('metal', g, 0x7d6637, 0, y + 0.73 * s, 0); }
  k.add('metal', new THREE.TorusGeometry(0.19 * s, 0.05 * s, 8, 20).rotateX(Math.PI / 2).scale(1.25, 1, 0.85), 0xa08349, 0, y + 1.44 * s, 0); k.add('metal', new THREE.TorusGeometry(0.215 * s, 0.018 * s, 6, 24).rotateX(Math.PI / 2).scale(1, 1, 0.74), GOLD, 0, y + 1.06 * s, 0);
  q.limb([-0.22, 1.42, 0], [-0.43, 1.3, 0.06], 0.085, 0.07); q.limb([-0.43, 1.3, 0.06], [-0.47, 1.66, 0.12], 0.068, 0.045); q.ball(0.055, [-0.47, 1.71, 0.12]); q.limb([0.23, 1.42, 0], [0.34, 1.12, 0], 0.085, 0.07); q.limb([0.34, 1.12, 0], [0.46, 0.84, 0.1], 0.065, 0.042); q.ball(0.055, [0.48, 0.8, 0.11]);
  q.ball(0.088, [0, 1.58, 0.05], [0.8, 1.1, 0.8]);      // the beard
  k.turn('metal', [[0.095, 0], [0.11, 0.05], [0.1, 0.09], [0.06, 0.14], [0, 0.16]].map(([a, b]) => [a * s, b * s]), 16, GOLD, 0, y + 1.72 * s, 0); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; k.add('metal', new THREE.ConeGeometry(0.02 * s, 0.08 * s, 4), GOLD, Math.sin(a) * 0.1 * s, y + 1.84 * s, Math.cos(a) * 0.1 * s); }
  k.turn('metal', [[0.018, 1.6], [0.018, 1.92], [0, 1.93]].map(([a, b]) => [a * s, b * s]), 6, GOLD, -0.47 * s, y, 0.12 * s);      // the staff with the sun of seven stars
  k.add('metal', new THREE.TorusGeometry(0.07 * s, 0.014 * s, 6, 18, Math.PI), GOLD, -0.47 * s, y + 1.92 * s, 0.12 * s); for (let i = 0; i < 7; i++) { const a = i / 6 * Math.PI; k.add('metal', new THREE.SphereGeometry(0.02 * s, 7, 5), GOLD, (-0.47 - Math.cos(a) * 0.1) * s, y + (1.92 + Math.sin(a) * 0.1) * s, 0.12 * s); }
  spots([p.axis.ox, p.axis.oz]);
}

const MAKE = { fortress, theatre, kamol, somoni };
export const build = (place, world, scene) => stage(place, world, scene, MAKE[place.name]);
export function stage(place, world, scene, draw) {
  const m = materials(), plan = place.plan, H = (x, z) => world.relief.at(x, z), group = new THREE.Group(), spots = [];
  const shape = (fine) => { const k = new Kit(m), g = new THREE.Group(); draw(k, plan, H, fine, (at) => { if (!fine) spots.push(at); g.add(k.meshes()); });
    g.traverse((o) => { if (o.material === m.spray) { o.castShadow = o.receiveShadow = false; o.onBeforeRender = () => { const t = m.spray.map; t.offset.y = -(U.uTime.value * 0.9) % 1; }; } }); return g; };
  m.spray.map.wrapS = m.spray.map.wrapT = THREE.RepeatWrapping;
  const far = shape(false); group.add(far); scene.add(group); let near = null;
  const update = (x, z) => {
    const d = Math.min(...spots.map((p) => Math.hypot(p[0] - x, p[1] - z))); if (d < 120 && !near) { near = shape(true); group.add(near); }
    const fine = !!near && d < 140; if (near) near.visible = fine; far.visible = !fine; m.lamp.emissiveIntensity = U.uGlow.value * 2.2; return false;
  };
  return { group, update };
}
