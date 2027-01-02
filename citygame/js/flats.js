// The blocks of Khujand, drawn by code after a resident's photographs. Five storeys: long and narrow, orange walls with
// scalloped strips between the windows and yellow stacks of loggias under arches. Nine storeys: short towers, loggias at
// the corners and the stairs between them, lit by narrow slots. Place and shape come from the map; which house wears
// which paint is a guess, but for those on the photographs.
import * as THREE from '../vendor/three.module.min.js';
import { area } from './osm.js';
import { Painter, facadeType } from './facade.js';
import { dress, texture, rnd } from './look.js';

export const ATTIC = 1.15, OUT = 0.95;
const STOREY = 3, B = 256, ROWS = 6;
// wall and loggias; the first pair is the one on the photograph, so it is the most frequent
const PAINT = [[0xd2906c, 0xead596], [0xd2906c, 0xead596], [0xd69c78, 0xeadcae], [0xd69c78, 0xefe3c0], [0xcf9a6a, 0xeadfc2], [0xd8b98c, 0xd98f62], [0xdccba6, 0xe0b27e]];
// towers: loggias, the wall of the stairs, windows at the back
const TALL = [[0xd4a06e, 0xd8b76a, 0xd8b76a], [0xe4d092, 0x9c6f58, 0xe0cc98], [0xe2ce90, 0xd09a78, 0xd09a78]];
const SEEN = { 1180428635: 0, 266073694: 0, 266073794: 1, 266073804: 2 };      // on the photographs: 13th microdistrict, 17, 36, 35 and 34
export const sughdFlats = (lat, lon) => lat > 40.17 && lat < 40.4 && lon > 69.5 && lon < 69.82;

// length and width of a strip with this outline, also when it turns corners
export function size(ring) {
  const A = Math.abs(area(ring)), S = ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0) / 2, W = (S - Math.sqrt(Math.max(0, S * S - 4 * A))) / 2;
  return { L: S - W, W };
}
// Is it such a block, and of how many storeys: 5, 9 or 0? By its outline; its storeys count where the map knows them.
export function blockOf(b) {
  if (b.made || b.holes.length || b.faith || b.color || (b.use && !/^(shop|food|pharmacy|beauty|bank|office|auto)$/.test(b.use)) || !/^(yes|apartments|residential|dormitory)$/.test(b.kind || 'yes')) return 0;
  const flat = /^(apartments|residential|dormitory)$/.test(b.kind), { L, W } = size(b.ring);
  if (b.tagged ? b.height > 24 && b.height < 32.5 && L > 17 && W > 9.5 && W < 17.5 && b.ring.length < 13 : L > 17.5 && L < 24.8 && W > 9.8 && W < 13.6 && (flat || (!b.guessed && b.height > 15))) return 9;
  if (L < (flat ? 20 : 34) || W < 8.5 || W > 17.5 || L < W * 1.5 || b.ring.length > 24) return 0;
  return (b.tagged ? b.height > 11.5 && b.height < 18.5 : flat ? b.guessed || b.height < 24 : !b.guessed && b.height > 9 && b.height < 24) ? 5 : 0;      // heights seen from above are off by up to 10 m
}
export function settleFlats(city) {
  if (!sughdFlats(city.lat, city.lon)) return 0; let n = 0;
  for (const b of city.buildings) if ((b.flats = blockOf(b))) { if (!b.tagged) b.height = b.flats * STOREY + ATTIC; n++; }
  return n;
}

// How a wall is divided: windows (O) and stacks of loggias (Y) in turn, in parts of its length.
export function split(l) {
  if (l < 15) return null;
  const n = Math.max(1, Math.round((l - 6.4) / 15.2)), k = l / (n * 15.2 + 6.4), out = []; let at = 0;
  for (let i = 0; i <= 2 * n; i++) { const w = (i % 2 ? 8.8 : 6.4) * k; out.push({ out: i % 2 === 1, a: at / l, b: (at + w) / l, n: i % 2 ? 3 : 2 }); at += w; }
  return out;
}
// a tower: two stacks of loggias, the stairs or windows (north: the stairs), two stacks again
export function tall(l, north) {
  if (l < 15) return null; const n = Math.max(1, Math.round(l / 21.5)), out = [];
  for (let i = 0; i < n; i++) for (const [a, b, o] of [[0, 0.32, 1], [0.32, 0.68, 0], [0.68, 1, 1]]) out.push({ out: !!o, a: (i + a) / n, b: (i + b) / n, n: 2, stairs: !o && north });
  return out;
}
const sides = (b) => b.ring.map((p, i) => { const q = b.ring[(i + 1) % b.ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return { i, p, q, l, n: [-(q[1] - p[1]) / l, (q[0] - p[0]) / l], parts: b.flats === 9 ? tall(l, q[0] < p[0]) : split(l) }; });
// loggias stand out of the outline, and nobody walks through them
export function wallLoggias(city, world) {
  for (const b of city.buildings) if (b.flats) for (const { p, q, n, parts } of sides(b)) for (const o of parts || []) if (o.out) {
    const at = (t, d) => [p[0] + (q[0] - p[0]) * t + n[0] * d, p[1] + (q[1] - p[1]) * t + n[1] * d], r = [at(o.a, 0), at(o.a, OUT), at(o.b, OUT), at(o.b, 0)];
    for (let i = 1; i < 4; i++) world.walls.add({ ax: r[i - 1][0], az: r[i - 1][1], bx: r[i][0], bz: r[i][1], h: b.top });
  }
}

// ---- the picture: 4 x 6 cells. Blue in the info marks where the paint of the house goes; the rest keeps its own colour.
function picture() {
  const p = new Painter(ROWS), g = p.g, m = p.m;
  const coat = (x, y, w, h, c = '#fff') => { p.rect(c, x, y, w, h); m.fillStyle = '#00f'; m.fillRect(x, y, w, h); };
  const bare = (c, x, y, w, h) => { p.rect(c, x, y, w, h); m.fillStyle = '#000'; m.fillRect(x, y, w, h); };
  const both = (path, draw) => { for (const c of [g, m]) { c.save(); c.beginPath(); path(c); c.clip(); } draw(); for (const c of [g, m]) c.restore(); };
  // old whitewash showing through the paint
  const worn = (x, y, w, h, n) => { for (let i = 0; i < n; i++) { const a = x + rnd() * w, b = y + rnd() * h, s = 2 + rnd() * rnd() * 15, pts = Array.from({ length: 9 }, (_, k) => { const t = k / 9 * 6.283, q = s * (0.45 + rnd() * 0.8); return [a + Math.cos(t) * q * 1.3, b + Math.sin(t) * q]; }); for (const [c, col] of [[g, ['#ddd0bd', '#e6dccb', '#cfc0ab'][i % 3]], [m, '#000']]) { c.fillStyle = col; c.beginPath(); pts.forEach((q) => c.lineTo(...q)); c.fill(); } } };
  const grime = (x, y, w, h) => { const t = g.createLinearGradient(x, y, x, y + h); t.addColorStop(0, 'rgba(60,45,30,.22)'); t.addColorStop(1, 'rgba(60,45,30,0)'); g.fillStyle = t; g.fillRect(x, y, w, h); };
  // white plastic window of some panes
  const pane = (x, y, w, h, n, lit = rnd() < 0.42, top = 0) => { p.shadow(x - 5, y - 5, w + 10, h + 10, 10, 4); bare('#eceae4', x - 5, y - 5, w + 10, h + 10); const s = (w - (n - 1) * 5) / n; for (let i = 0; i < n; i++) { if (top) p.glass(x + i * (s + 5), y, s, top - 5, lit); p.glass(x + i * (s + 5), y + top, s, h - top, lit); } bare('#b9b2a5', x - 9, y + h + 5, w + 18, 5); };
  const cooler = (x, y) => { m.fillStyle = '#000'; m.fillRect(x, y, 52, 36); p.aircon(x, y); };
  const canopy = (x, y, w) => { p.shadow(x, y, w, 9, 10, 10); bare('#77746d', x, y, w, 9); g.fillStyle = 'rgba(0,0,0,.28)'; for (let i = 0; i < w; i += 7) g.fillRect(x + i, y, 3, 9); };
  const scales = (x, y, h) => { g.fillStyle = 'rgba(70,25,5,.20)'; g.fillRect(x, y, 32, h); g.lineWidth = 3; for (let k = 6; k < h - 4; k += 11) { g.strokeStyle = 'rgba(60,20,5,.55)'; g.beginPath(); g.arc(x + 16, y + k - 7, 15, 0.35, 2.8); g.stroke(); g.strokeStyle = 'rgba(255,235,215,.5)'; g.beginPath(); g.arc(x + 16, y + k - 10, 15, 0.45, 2.7); g.stroke(); } };
  const arch = (x, y, w, h, spring) => (c) => { c.moveTo(x, y + h); c.lineTo(x, y + spring); c.bezierCurveTo(x + w * 0.1, y - spring * 0.12, x + w * 0.9, y - spring * 0.12, x + w, y + spring); c.lineTo(x + w, y + h); c.closePath(); };
  const trough = (x, y, w, h) => { const d = (o) => { g.beginPath(); g.moveTo(x, y + o); g.lineTo(x, y + h - 34 + o); g.quadraticCurveTo(x + 2, y + h + o, x + 38, y + h + o); g.lineTo(x + w - 38, y + h + o); g.quadraticCurveTo(x + w - 2, y + h + o, x + w, y + h - 34 + o); g.lineTo(x + w, y + o); g.stroke(); }; g.lineWidth = 5; g.strokeStyle = 'rgba(90,70,30,.38)'; d(3); g.lineWidth = 3; g.strokeStyle = 'rgba(255,250,225,.7)'; d(0); };

  for (let i = 0; i < 4; i++) {      // windows in the painted wall
    const x = i * B; coat(x, 0, B, B); worn(x + 46, 10, 166, 240, 7 + i * 3); grime(x, 0, B, 26); worn(x, 236, B, 18, 5);
    scales(x + 10, 16, 218); scales(x + 214, 16, 218); pane(x + 70, 70, 116, 118, 2 + (i % 2));
    if (i === 1) canopy(x + 54, 48, 148); if (i === 0 || i === 3) cooler(x + (i ? 142 : 62), 200);
  }
  const stack = (i, y) => { const x = i * B; coat(x, y, B, B); bare('#dcd3c0', x, y, 11, B); bare('#dcd3c0', x + 245, y, 11, B); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x + 11, y, 5, B); grime(x + 11, y, 234, 22); return x; };
  for (let i = 0; i < 4; i++) {      // the glazed loggia under a wide arch
    const y = B, x = stack(i, y), lit = rnd() < 0.45; worn(x + 20, y + 6, 216, 30, 6);
    p.shadow(x + 24, y + 100, 208, 70, 14, 4);
    both(arch(x + 18, y + 34, 220, 142, 74), () => { bare('#e9e6df', x + 18, y + 30, 220, 150); const n = [4, 5, 6, 5][i], s = 212 / n; for (let k = 0; k < n; k++) { p.glass(x + 22 + k * s, y + 40, s - 5, 62, lit); p.glass(x + 22 + k * s, y + 109, s - 5, 62, lit); } });
    g.strokeStyle = 'rgba(70,55,30,.5)'; g.lineWidth = 4; g.beginPath(); arch(x + 16, y + 31, 224, 146, 74)(g); g.stroke();
    both((c) => { c.moveTo(x + 18, y + 178); c.lineTo(x + 238, y + 178); c.lineTo(x + 238, y + 200); c.quadraticCurveTo(x + 232, y + 226, x + 200, y + 226); c.lineTo(x + 56, y + 226); c.quadraticCurveTo(x + 24, y + 226, x + 18, y + 200); c.closePath(); }, () => { bare('#ddd4c0', x + 18, y + 176, 220, 52); g.fillStyle = 'rgba(80,65,40,.28)'; for (let k = 0; k < 220; k += 13) g.fillRect(x + 18 + k, y + 178, 2, 48); });
    p.rect('rgba(50,40,25,.4)', x + 18, y + 176, 220, 4); worn(x + 20, y + 226, 216, 24, 4); if (i === 2) canopy(x + 8, y + 12, 240);
  }
  for (let i = 0; i < 3; i++) {      // a loggia that was bricked up, with a smaller window
    const y = 2 * B, x = stack(i, y); worn(x + 24, y + 12, 208, 210, 12); trough(x + 30, y + 96, 196, 116);
    if (i < 2) { g.strokeStyle = 'rgba(90,70,30,.3)'; g.lineWidth = 3; g.beginPath(); g.ellipse(x + 128, y + 96, 98, 66, 0, Math.PI, 0); g.stroke(); p.shadow(x + 82, y + 80, 96, 90, 12, 4); both(arch(x + 70, y + 56, 118, 118, 30), () => { bare('#eceae4', x + 70, y + 50, 118, 126); const lit = rnd() < 0.5; for (let k = 0; k < 3; k++) { p.glass(x + 76 + k * 37, y + 62, 32, 28, lit); p.glass(x + 76 + k * 37, y + 95, 32, 74, lit); } }); if (i) { canopy(x + 54, y + 36, 150); cooler(x + 34, y + 184); } }
    else pane(x + 76, y + 66, 104, 98, 3);
  }
  { const x = 3 * B, y = 2 * B; coat(x, y, B, B); worn(x, y, B, B, 15); grime(x, y, B, 20); }                     // plain wall
  { const y = 3 * B; coat(0, y, B, B); grime(0, y, B, 20); worn(10, y + 190, 236, 60, 9);                          // the way in
    p.shadow(58, y + 84, 140, 172, 16, 8); bare('#4a3a30', 58, y + 84, 140, 172); for (const k of [0, 1]) { bare('#3a241b', 64 + k * 66, y + 92, 62, 164); g.strokeStyle = '#6d4a38'; g.lineWidth = 3; for (const q of [0, 1]) g.strokeRect(74 + k * 66, y + 104 + q * 74, 42, 62); } canopy(36, y + 62, 184); m.fillStyle = 'rgb(0,230,40)'; m.fillRect(119, y + 73, 18, 7); bare('#d9d4c6', 112, y + 30, 32, 16);
    const x = B; coat(x, y, B, B); grime(x, y, B, 20); worn(x, y + 200, B, 50, 9); p.shadow(x + 46, y + 80, 164, 90, 12, 4); both(arch(x + 38, y + 44, 180, 142, 56), () => { bare('#eceae4', x + 38, y + 40, 180, 150); for (let k = 0; k < 4; k++) { p.glass(x + 44 + k * 43, y + 52, 38, 50, k < 2); p.glass(x + 44 + k * 43, y + 108, 38, 72, k < 2); } }); g.strokeStyle = 'rgba(35,33,32,.75)'; g.lineWidth = 3; for (let k = 0; k < 13; k++) { g.beginPath(); g.moveTo(x + 44 + k * 14, y + 96); g.lineTo(x + 44 + k * 14, y + 186); g.stroke(); } trough(x + 26, y + 196, 204, 40);      // behind bars
    const q = 2 * B; coat(q, y, B, B); worn(q, y, B, B, 10); for (const o of [0, 128]) { p.rect('rgba(0,0,0,.3)', q + o + 28, y + 96, 78, 46); bare('#1f1b18', q + o + 31, y + 102, 72, 40); } grime(q, y, B, 70);      // slits of the attic
    const r = 3 * B; coat(r, y, B, B); worn(r + 46, y + 10, 166, 236, 10); scales(r + 10, y + 16, 150); scales(r + 214, y + 16, 150); pane(r + 70, y + 66, 116, 112, 3); g.strokeStyle = 'rgba(35,33,32,.75)'; g.lineWidth = 3; for (let k = 0; k < 9; k++) { g.beginPath(); g.moveTo(r + 72 + k * 14, y + 64); g.lineTo(r + 72 + k * 14, y + 180); g.stroke(); } }
  const slots = (x, y, list) => { for (const o of list) { p.rect('rgba(40,28,10,.35)', x + 62, y + o - 7, 132, 8); bare('#8a7350', x + 62, y + o, 132, 36); const k = rnd(); p.glass(x + 68, y + o + 6, 58, 24, false); p.glass(x + 131, y + o + 6, 57, 24, k < 0.3); p.rect('rgba(255,240,205,.5)', x + 60, y + o + 36, 136, 4); } };
  for (let i = 0; i < 2; i++) { const x = i * B, y = 4 * B; coat(x, y, B, B); p.rect('rgba(60,40,15,.25)', x, y, B, 4); p.rect('rgba(60,40,15,.16)', x + 252, y, 4, B); worn(x, y, B, B, i ? 16 : 3); slots(x, y, [44, 172]); }      // the stairs
  for (let i = 2; i < 4; i++) {      // a loggia walled up with bare bricks
    const x = i * B, y = 4 * B; coat(x, y, B, B); grime(x, y, B, 20); worn(x + 20, y + 10, 216, 230, 7);
    both((c) => { c.ellipse(x + 128, y + 118, 112, 82, 0, Math.PI, 0); c.lineTo(x + 240, y + 176); c.lineTo(x + 16, y + 176); c.closePath(); }, () => { bare('#a99a86', x + 10, y + 30, 236, 150); for (let r = 0; r < 15; r++) for (let k = -1; k < 11; k++) p.rect(['#b98f6c', '#a87c5c', '#c49d78', '#9c8d7c'][(rnd() * 4) | 0], x + 12 + k * 23 + (r % 2) * 11, y + 34 + r * 10, 21, 8); p.rect('rgba(0,0,0,.25)', x + 10, y + 30, 236, 12); });
    trough(x + 18, y + 110, 220, 102); pane(x + 92, y + 78, 72, 94, 2); if (i === 3) cooler(x + 78, y + 186);
  }
  { const y = 5 * B; coat(0, y, B, B); worn(0, y + 150, B, 100, 12); p.shadow(70, y + 92, 116, 164, 14, 8); bare('#54504a', 70, y + 92, 116, 164); for (const k of [0, 1]) bare('#3d4a50', 76 + k * 55, y + 98, 50, 158); canopy(44, y + 68, 168); m.fillStyle = 'rgb(0,230,40)'; m.fillRect(119, y + 79, 18, 7);      // the door under the stairs
    const x = B; coat(x, y, B, B); worn(x, y, B, B, 8); for (const o of [20, 84, 148, 212]) { p.rect('rgba(0,0,0,.25)', x + o - 2, y + 106, 30, 34); bare('#2a221a', x + o, y + 110, 26, 28); } grime(x, y, B, 50);      // small vents
    for (let i = 2; i < 4; i++) { const q = i * B; coat(q, y, B, B); grime(q, y, B, 20); worn(q + 14, y + 10, 228, 230, 9); trough(q + 18, y + 104, 220, 108); g.strokeStyle = 'rgba(90,60,25,.35)'; g.lineWidth = 3; g.beginPath(); g.ellipse(q + 128, y + 104, 108, 76, 0, Math.PI, 0); g.stroke(); p.shadow(q + 62, y + 84, 132, 90, 12, 4); both(arch(q + 48, y + 52, 160, 124, 36), () => { bare('#eceae4', q + 48, y + 44, 160, 134); const lit = rnd() < 0.45; for (let k = 0; k < 3; k++) { p.glass(q + 55 + k * 51, y + 58, 45, 30, lit); p.glass(q + 55 + k * 51, y + 94, 45, 76, lit); } }); if (i === 3) cooler(q + 130, y + 182); } }      // the wide window of a tower
  return p;
}
export function flatsMaterial() {
  const p = picture(); return dress(new THREE.MeshLambertMaterial({ vertexColors: true, map: texture(p.a) }), { gloss: 'glass', info: texture(p.i, false), coat: true, detail: 'plaster', size: 2.8, strength: 1, bump: 0.8 });
}

// The walls of one house into the bag of triangles; plain: bare walls, edges and roofs of the loggias.
// street(x, z): how far the nearest road is; shop(i, a, b): is there a shop behind this piece of the wall
export function flatsWalls(b, seed, d, plain, street, shop, shops) {
  const col = (h) => new THREE.Color(h), nine = b.flats === 9, set = nine ? TALL : PAINT, hues = set[SEEN[b.id] ?? seed % set.length].map(col), [oc, yc, sc] = nine ? [hues[2], hues[0], hues[1]] : hues, peach = oc.clone().lerp(col(0xf3dcc8), 0.45), edge = col(0x6b6660), pale = col(0xd8cfbc);
  const base = b.ground, Y = b.top, n = Math.max(2, Math.round((b.height - ATTIC) / STOREY)), fh = (Y - ATTIC - base) / n, E = 0.004, W = sides(b), dice = (i) => Math.abs(Math.sin(seed * 0.0137 + i * 12.9898) * 43758.5453) % 1;
  const face = (bag, p, q, y0, y1, nr, c, cell, k0 = 1, k1 = 1, part = [0, 1, 0, 1]) => {
    const u0 = (cell[0] + part[0]) / 4 + E, u1 = (cell[0] + part[1]) / 4 - E, v0 = 1 - (cell[1] + 1 - part[2]) / ROWS + E, v1 = 1 - (cell[1] + 1 - part[3]) / ROWS - E;
    for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const k = t ? k1 : k0, a = s ? q : p; bag.p.push(a[0], t ? y1 : y0, a[1]); bag.n.push(...nr); bag.u.push(s ? u1 : u0, t ? v1 : v0); bag.c.push(c.r * k, c.g * k, c.b * k); }
  };
  const slab = (r, y0, y1, c) => { r.forEach((p, i) => { const q = r[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]); face(plain, p, q, y0, y1, [-(q[1] - p[1]) / l, 0, (q[0] - p[0]) / l], c, [0, 0]); }); for (const [y, s, k] of [[y1, 1, 1], [y0, -1, 0.5]]) for (const i of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { plain.p.push(r[i][0], y, r[i][1]); plain.n.push(0, s, 0); plain.u.push(0, 0); plain.c.push(c.r * k, c.g * k, c.b * k); } };
  const wide = size(b.ring).W, looks = ({ p, q, n: m, parts }) => { const x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2, o = wide + 8; return parts && street(x + m[0] * 8, z + m[1] * 8) < street(x - m[0] * o, z - m[1] * o); };      // the doors are on the side of the road
  for (const w of W) {
    const { i, p, q, l, n: [nx, nz], parts } = w, front = looks(w); if (l < 0.01) continue;
    const N = [nx, 0, nz], at = (t, o = 0) => [p[0] + (q[0] - p[0]) * t + nx * o, p[1] + (q[1] - p[1]) * t + nz * o], m = Math.max(1, Math.round(l / 3.2));
    for (let k = 0; k < m; k++) face(d, at(k / m), at((k + 1) / m), Y - ATTIC, Y, N, oc, nine ? [1, 5] : [2, 3], 1, 1, [0, 1, 0.28, 0.72]);      // the attic and its slits
    { const o = 0.38, tx = (q[0] - p[0]) / l * o, tz = (q[1] - p[1]) / l * o, r = [at(0, -0.3), at(1, -0.3), at(1, o), at(0, o)]; slab([[r[3][0] - tx, r[3][1] - tz], [r[2][0] + tx, r[2][1] + tz], r[1], r[0]], Y - 0.06, Y + 0.14, edge); }      // the dark edge of the roof
    if (!parts) { for (let f = 0; f < n; f++) for (let k = 0; k < m; k++) face(d, at(k / m), at((k + 1) / m), f ? base + f * fh : base + 0.35, base + (f + 1) * fh, N, oc, [3, 2], f ? 0.97 : 0.8, 1, dice(f * 9 + k + i) < 0.5 ? [0, 1, 0, 1] : [1, 0, 0, 1]); continue; }
    parts.forEach((o, j) => {
      const D = o.out ? OUT : 0, top = base + n * fh + 0.12;
      for (let k = 0; k < o.n; k++) {
        const a = o.a + (o.b - o.a) * k / o.n, e = o.a + (o.b - o.a) * (k + 1) / o.n, P = at(a, D), Q = at(e, D), door = o.out && front && k === 1 && !nine, crop = nine && o.out ? [0.05, 0.95] : [0, 1];
        for (let f = 0; f < n; f++) {
          const y0 = f ? base + f * fh : base + 0.35, y1 = base + (f + 1) * fh, r = dice(f * 31 + k * 7 + j * 101 + i * 1009), sale = !f && !door && shop(i, a, e);
          if (sale) { const u = (k + j) % 4; for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const w = s ? Q : P; shops.p.push(w[0], t ? y1 : y0, w[1]); shops.n.push(...N); shops.u.push((u + s) / 4, t ? 1 : 0.12); shops.c.push(pale.r, pale.g, pale.b); } continue; }
          if (o.stairs) { face(d, P, Q, y0, y1, N, sc, f ? [r < 0.35 ? 1 : 0, 4] : k ? [3, 2] : [0, 5], f ? 0.97 : 0.8, 1, f ? [0, 1, 0, 1] : [0, 1, 0.35 / fh, 1]); continue; }
          const cell = nine && o.out ? (!f ? [1, 3] : r < 0.5 ? [r < 0.33 ? 2 : 3, 5] : r < 0.68 ? [(r * 50 | 0) % 2, 2] : r < 0.82 ? [2 + (r * 50 | 0) % 2, 4] : [(r * 50 | 0) % 4, 1]) : !o.out ? (f ? [(r * 4) | 0, 0] : [3, 3]) : door && !f ? [0, 3] : !f ? [1, 3] : door && f === 1 ? [2, 2] : r < 0.66 ? [(r * 6.06) | 0, 1] : [((r - 0.66) * 8.8) | 0, 2];
          face(d, P, Q, y0, y1, N, !o.out ? oc : (!f && !nine) || (door && f === 1) ? peach : yc, cell, f ? 0.97 : 0.8, 1, [...crop, f ? 0 : 0.35 / fh, 1]);
        }
        if (o.out) face(plain, P, Q, b.low - 0.3, base + 0.35, N, peach, [0, 0], 0.42, 0.6);
      }
      if (!o.out) return;
      const L = (q[0] - p[0]) / l, M = (q[1] - p[1]) / l;
      for (const [t, s] of [[o.a, -1], [o.b, 1]]) { const I = at(t, 0), O = at(t, D), [P, Q] = s < 0 ? [I, O] : [O, I]; for (let f = 0; f < n; f++) face(d, P, Q, f ? base + f * fh : b.low - 0.3, base + (f + 1) * fh, [L * s, 0, M * s], f || nine ? yc : peach, [3, 2], 0.86, 0.92, [0.1, 0.4, 0, 1]); }
      const g = 0.16, A = at(o.a, D + g), C = at(o.b, D + g), F = at(o.b), G = at(o.a); slab([[A[0] - L * g, A[1] - M * g], [C[0] + L * g, C[1] + M * g], [F[0] + L * g, F[1] + M * g], [G[0] - L * g, G[1] - M * g]], top, top + 0.16, edge);
      if (nine) for (let f = 2; f < n; f++) if (dice(f * 17 + j * 5 + i) < 0.2) slab([at(o.a, D + 0.4), at(o.b, D + 0.4), at(o.b, D), at(o.a, D)], base + f * fh - 0.05, base + f * fh + 0.03, edge);      // tin awnings over a storey
    });
  }
}
