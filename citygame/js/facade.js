// Facades by the kind of house. The look is invented, the choice follows what
// is known: purpose, height and footprint.
import * as THREE from '../vendor/three.module.min.js';
import { area } from './osm.js';

// bay: metres of wall per picture, colours: walls that suit the type
export const TYPES = {
  home: { bay: 4.2, colours: [0xe8dcc3, 0xd8c3a0, 0xf0ebdf, 0xc9b08c, 0xcfd3c4, 0xbf9b7a] },
  panel: { bay: 6.4, colours: [0xd9d2c2, 0xcfc8ba, 0xe2d6bd, 0xc7cbc8, 0xdcc7a6] },
  tower: { bay: 7, colours: [0xf1ece2, 0xe6d3b3, 0xd9b592, 0xe9e4da, 0xc9a07c] },
  civic: { bay: 5, colours: [0xf3ecdc, 0xe9dfc8, 0xefe9e0, 0xdfd3bd] },
  shed: { bay: 8, colours: [0xb9bdbd, 0xc9c2b2, 0xa9b2b5, 0xbfae98] },
};

export function facadeType(b) {
  const k = b.kind || 'yes', h = b.height, s = Math.abs(area(b.ring));
  if (/^(garage|garages|shed|industrial|warehouse|hangar|service|carport|greenhouse|barn|kiosk|hut)$/.test(k) || h < 2.95) return 'shed';
  if (/^(house|detached|bungalow|farm|cabin|semidetached_house|terrace)$/.test(k)) return 'home';
  if (/^(school|university|college|hospital|government|public|civic|theatre|museum|train_station|commercial|office|retail|supermarket|hotel|mosque|church|cathedral|kindergarten|bank)$/.test(k)) return h > 32 ? 'tower' : 'civic';
  if (h > 29) return 'tower';
  if (h >= 11) return 'panel';
  if (s < 420 && h < 9.5) return 'home';
  return k === 'apartments' || k === 'residential' ? 'panel' : s > 2500 && h < 7 ? 'shed' : 'civic';
}

const glass = (g, x, y, w, h) => {
  g.fillStyle = '#4f6575'; g.fillRect(x, y, w, h);
  g.fillStyle = '#87a1b0'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w * 0.75, y); g.lineTo(x + w * 0.2, y + h); g.lineTo(x, y + h); g.fill();
};
const frame = (g, x, y, w, h, n = 2) => {
  g.fillStyle = '#fbfaf6'; g.fillRect(x - 5, y - 5, w + 10, h + 10);
  const s = (w - (n - 1) * 5) / n;
  for (let i = 0; i < n; i++) glass(g, x + i * (s + 5), y, s, h);
};
// each picture is one storey high and one bay wide; white takes the wall colour
const DRAW = {
  home(g) {
    frame(g, 78, 70, 100, 100, 2);
    g.fillStyle = '#b9ab95'; g.fillRect(68, 178, 120, 9);
    g.fillStyle = '#e6e2d8'; g.fillRect(0, 0, 256, 8);
  },
  panel(g) {
    g.fillStyle = '#c4c0b6'; g.fillRect(0, 0, 256, 4); g.fillRect(0, 252, 256, 4); g.fillRect(0, 0, 4, 256); g.fillRect(126, 0, 4, 256);
    frame(g, 30, 66, 70, 104, 2);
    // a glazed balcony in every second panel
    g.fillStyle = '#8d8a84'; g.fillRect(140, 232, 106, 12);
    g.fillStyle = '#fbfaf6'; g.fillRect(142, 52, 102, 96);
    for (let i = 0; i < 3; i++) glass(g, 147 + i * 32, 58, 28, 84);
    g.fillStyle = '#d5d0c4'; g.fillRect(142, 148, 102, 84);
    g.fillStyle = '#bdb8ac'; for (let i = 0; i < 6; i++) g.fillRect(150 + i * 16, 152, 3, 76);
  },
  tower(g) {
    g.fillStyle = '#dedad1'; g.fillRect(0, 244, 256, 12);
    frame(g, 20, 40, 76, 176, 2);
    g.fillStyle = '#a9b4b8'; g.fillRect(128, 0, 108, 256);
    for (let i = 0; i < 3; i++) glass(g, 133 + i * 34, 30, 30, 206);
    g.fillStyle = '#f3f1ec'; g.fillRect(122, 238, 120, 18);
  },
  civic(g) {
    g.fillStyle = '#d9d4c7'; g.fillRect(0, 0, 22, 256); g.fillRect(234, 0, 22, 256); g.fillRect(0, 240, 256, 16);
    frame(g, 62, 44, 132, 160, 3);
    g.fillStyle = '#cbc5b6'; g.fillRect(50, 210, 156, 10); g.fillRect(50, 28, 156, 9);
  },
  shed(g) {
    g.fillStyle = '#d7d8d6'; for (let i = 0; i < 16; i++) g.fillRect(i * 16, 0, 5, 256);
    g.fillStyle = '#6d7f89'; g.fillRect(70, 40, 116, 38);
    g.fillStyle = '#e9e9e6'; for (let i = 1; i < 4; i++) g.fillRect(70 + i * 29, 40, 3, 38);
  },
};

export function facadeMaterials() {
  return Object.fromEntries(Object.entries(DRAW).map(([name, draw]) => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
    draw(g);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return [name, new THREE.MeshLambertMaterial({ vertexColors: true, map: t })];
  }));
}

// A pitched roof for a small four-cornered house: two slopes and two gables.
// Returns triangles [[x, y, z] x 3], or null when the outline does not suit.
export function pitched(b) {
  let r = b.ring.slice();
  if (b.holes.length) return null;
  for (let i = 0; i < r.length && r.length > 4;) {      // points in the middle of a straight wall
    const p = r[(i + r.length - 1) % r.length], q = r[i], n = r[(i + 1) % r.length];
    const cross = (q[0] - p[0]) * (n[1] - q[1]) - (q[1] - p[1]) * (n[0] - q[0]);
    if (Math.abs(cross) < 0.08 * Math.hypot(q[0] - p[0], q[1] - p[1]) * Math.hypot(n[0] - q[0], n[1] - q[1])) r.splice(i, 1); else i++;
  }
  if (r.length !== 4) return null;
  const len = (i) => Math.hypot(r[(i + 1) % 4][0] - r[i][0], r[(i + 1) % 4][1] - r[i][1]);
  for (let i = 0; i < 4; i++) {                          // corners must be nearly square
    const a = r[i], p = r[(i + 3) % 4], n = r[(i + 1) % 4];
    if (Math.abs((p[0] - a[0]) * (n[0] - a[0]) + (p[1] - a[1]) * (n[1] - a[1])) > 0.35 * len(i) * len((i + 3) % 4)) return null;
  }
  if (len(0) + len(2) < len(1) + len(3)) r = [r[1], r[2], r[3], r[0]];
  const wide = (len(1) + len(3)) / 2;                    // sides 0 and 2 are now the long ones
  if (wide > 16) return null;
  const y = b.top, up = y + Math.min(3.2, wide * 0.3), at = (p, h) => [p[0], h, p[1]];
  const mid = (p, q) => [(p[0] + q[0]) / 2, up, (p[1] + q[1]) / 2];
  const [A, B, D, E] = r, m1 = mid(B, D), m2 = mid(E, A);
  return [[at(A, y), at(B, y), m1], [at(A, y), m1, m2], [at(D, y), at(E, y), m2], [at(D, y), m2, m1], [at(B, y), at(D, y), m1], [at(E, y), at(A, y), m2]];
}
