// Signs with the names from the map: one picture holds them all.
import * as THREE from '../vendor/three.module.min.js';
import { GROUPS } from './places.js';
import { texture } from './look.js';

const COLUMNS = 'M12 3 2 8v2h20V8zM4 11h3v7H4zM10.5 11h3v7h-3zM17 11h3v7h-3zM2 19h20v2H2z', CROSS = 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z';
const ICON = {
  health: CROSS, pharmacy: CROSS, bank: COLUMNS, state: COLUMNS, culture: COLUMNS,
  food: 'M4 8h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 9h2a3 3 0 0 1 0 6h-2v-2h2a1 1 0 0 0 0-2h-2zM3 20h14v2H3z',
  shop: 'M5 8h14l1 13H4zM8 8a4 4 0 0 1 8 0h-2a2 2 0 0 0-4 0z', school: 'M12 4 1 9l11 5 11-5zM5 12.5V17c0 2.6 14 2.6 14 0v-4.5l-7 3z',
  hotel: 'M2 5h2v8h7V8h7a4 4 0 0 1 4 4v7h-2v-3H4v3H2z', beauty: 'M12 2l3 7 7 .6-5.3 4.7L18.4 22 12 17.8 5.6 22l1.7-7.7L2 9.6 9 9z',
  sport: 'M2 9h2V6h3v5h10V6h3v3h2v6h-2v3h-3v-5H7v5H4v-3H2z', auto: 'M3 12l2-6h14l2 6v7h-3v-2H6v2H3zM6.5 8 5.5 12h13l-1-4z', office: 'M9 4h6v3h6v13H3V7h6zM11 6v1h2V6z', worship: 'M12 2c0 3-6 4-6 10v9h12v-9c0-6-6-7-6-10z',
};
const W = 408, H = 56, COLS = 5;
export const ASPECT = W / H;

// splits a name in two lines of about the same length
function halves(s) {
  const gaps = [...s].flatMap((c, i) => (c === ' ' ? [i] : []));
  if (!gaps.length) return [s];
  const k = gaps.sort((a, b) => Math.abs(a - s.length / 2) - Math.abs(b - s.length / 2))[0];
  return [s.slice(0, k), s.slice(k + 1)];
}

function paint(g, p, x, y) {
  const c = GROUPS[p.group].color, room = W - 74, font = (n) => { g.font = `700 ${n}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`; };
  g.fillStyle = c; g.fillRect(x, y, W, H);
  g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x, y, 54, H);
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2; g.strokeRect(x + 2, y + 2, W - 4, H - 4);
  g.fillStyle = '#fffaf0';
  g.save(); g.translate(x + 11, y + 12); g.scale(1.33, 1.33); g.fill(new Path2D(ICON[p.group]), 'evenodd'); g.restore();
  const text = p.local || p.label, fits = (s, n) => { font(n); return g.measureText(s).width <= room; };
  g.textBaseline = 'middle'; g.textAlign = 'center';
  let lines = [text], size = 33;
  while (size > 21 && !fits(text, size)) size -= 2;
  if (!fits(text, size)) { lines = halves(text); size = 22; while (size > 15 && !lines.every((s) => fits(s, size))) size--; }
  font(size);
  lines = lines.map((s) => { if (g.measureText(s).width <= room) return s; while (s.length > 3 && g.measureText(s + '…').width > room) s = s.slice(0, -1); return s.trimEnd() + '…'; });
  lines.forEach((s, i) => g.fillText(s, x + 54 + (W - 54) / 2, y + H / 2 + 1 + (i - (lines.length - 1) / 2) * (size + 2)));
}

// spots: [{ place, a: [x, z], b: [x, z], y, h, n: [nx, nz] }], a is the left end seen from the street
export function buildSigns(spots, scene) {
  if (!spots.length) return;
  const c = document.createElement('canvas'), rows = Math.ceil(spots.length / COLS);
  c.width = 2048; c.height = rows * H;
  const g = c.getContext('2d'), p = [], n = [], u = [];
  spots.forEach((s, k) => {
    const x = (k % COLS) * W, y = Math.floor(k / COLS) * H, e = 1.5;
    paint(g, s.place, x, y);
    const u0 = (x + e) / c.width, u1 = (x + W - e) / c.width, v1 = 1 - (y + e) / c.height, v0 = 1 - (y + H - e) / c.height;
    for (const [q, h, a, b] of [[s.a, 0, u0, v0], [s.b, 0, u1, v0], [s.b, 1, u1, v1], [s.a, 0, u0, v0], [s.b, 1, u1, v1], [s.a, 1, u0, v1]]) { p.push(q[0], s.y + (h - 0.5) * s.h, q[1]); n.push(s.n[0], 0, s.n[1]); u.push(a, b); }
  });
  const geo = new THREE.BufferGeometry(), map = texture(c, true, false);
  map.anisotropy = 8;
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  const m = new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0 });
  scene.add(new THREE.Mesh(geo, m));
  scene.userData.signs = m;
}

// All plates are one mesh; equal numbers share one cell of the picture.
export function buildPlates(list, scene) {
  if (!list.length) return null;
  const CW = 128, CH = 64, COLS = 8, cells = new Map(list.map((p) => [p.text, 0]));
  [...cells.keys()].forEach((k, i) => cells.set(k, i));
  const rows = Math.ceil(cells.size / COLS), c = document.createElement('canvas'), k = Math.min(1, 4096 / (rows * CH));
  c.width = COLS * CW; c.height = Math.round(rows * CH * k);
  const g = c.getContext('2d'); g.scale(1, k); g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [s, i] of cells) {
    const x = (i % COLS) * CW, y = Math.floor(i / COLS) * CH;
    g.fillStyle = '#1d4f9c'; g.fillRect(x, y, CW, CH);
    g.strokeStyle = '#f4f6fa'; g.lineWidth = 3; g.strokeRect(x + 5, y + 5, CW - 10, CH - 10);
    g.fillStyle = '#fbfcff'; let size = 46; do g.font = `700 ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`; while (g.measureText(s).width > CW - 24 && --size > 14);
    g.fillText(s, x + CW / 2, y + CH / 2 + 2);
  }
  const p = [], n = [], u = [];
  for (const q of list) {
    const i = cells.get(q.text), x = (i % COLS) / COLS, y = Math.floor(i / COLS) / rows, e = 1 / 128 / COLS, f = 1 / 64 / rows;
    const X = [q.x - (q.t[0] * q.w) / 2, q.x + (q.t[0] * q.w) / 2], Z = [q.z - (q.t[1] * q.w) / 2, q.z + (q.t[1] * q.w) / 2], U = [x + e, x + 1 / COLS - e], V = [1 - y - 1 / rows + f, 1 - y - f];
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { p.push(X[a], q.y + (b - 0.5) * q.h, Z[a]); n.push(q.n[0], 0, q.n[1]); u.push(U[a], V[b]); }
  }
  const geo = new THREE.BufferGeometry(), map = texture(c, true, false); map.anisotropy = 8;
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.06 }));
  scene.add(mesh); return mesh;
}
