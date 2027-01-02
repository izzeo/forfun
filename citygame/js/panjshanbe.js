// Panjshanbe in Khujand: the market of 1954-1964 with its painted portal and the hall inside, the mausoleum of Sheikh
// Muslihiddin, the mosque, the school, two minarets and the square. Built from photographs; sizes from OpenStreetMap
// and from the pictures, so heights are good to a metre or two. The pictures themselves are not used.
import * as THREE from '../vendor/three.module.min.js';
import { dress, texture, U } from './look.js';
import { Kit, C, round, keel, lift, band } from './kit.js';
import { MARKET as M, STALLS, KIOSKS, TOMB, octagon } from './landmarks.js';

const RED = 0xa85d4f, WHITE = 0xefe9dd, DARK = 0x1d2023, GOLD = 0xe0a21e, BRICK = 0xb79a72, BRICK2 = 0xa98b64, PEACH = 0xe3a47e, CREAM = 0xe9e2d2, OCHRE = 0xcfa668, LEMON = 0xddc27c, WOOD = 0x4a2f22, GREEN = 0x1f7f5c, TEAL = 0x2e9a90;

// ---- painted surfaces
const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = texture(c); t.anisotropy = 8; return t; };
const flower = (g, x, y, r, n, petal, heart) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; g.fillStyle = petal; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, r * 0.42, r * 0.2, a, 0, 7); g.fill(); } g.fillStyle = heart; g.beginPath(); g.arc(x, y, r * 0.24, 0, 7); g.fill(); };
const curl = (g, x, y, r, s, from) => { g.beginPath(); for (let i = 0; i <= 22; i++) { const a = from + s * i * 0.32, q = r * (1 - i / 25); i ? g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) : g.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.stroke(); };
function star(g, x, y, r, n, line, fill) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / n) * Math.PI, q = i % 2 ? r * 0.62 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } g.strokeStyle = line; g.stroke(); }

function pictures() {
  const coffer = paint(512, 512, (g, S) => {      // four painted caissons between dark beams
    g.fillStyle = '#35261c'; g.fillRect(0, 0, S, S);
    [['#1c6b57', '#8ec9a0', '#d8b35a'], ['#1d4f7c', '#79b7cf', '#e0c070'], ['#23705f', '#b5d6a0', '#c8654a'], ['#16556b', '#8fd0c2', '#e3c36a']].forEach(([back, leaf, heart], i) => {
      const x = (i % 2) * 256, y = (i >> 1) * 256; g.save(); g.translate(x + 128, y + 128);
      g.fillStyle = '#5d4630'; g.fillRect(-112, -112, 224, 224); g.fillStyle = back; g.fillRect(-102, -102, 204, 204);
      g.strokeStyle = '#d9cf9a'; g.lineWidth = 4; g.strokeRect(-94, -94, 188, 188);
      g.strokeStyle = leaf; g.lineWidth = 5; for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { curl(g, a * 62, b * 62, 26, a * b, a > 0 ? 3.1 : 0); flower(g, a * 62, b * 62, 11, 5, heart, '#efe6c8'); }
      star(g, 0, 0, 56, 8, '#efe6c8', back); flower(g, 0, 0, 44, 8, leaf, heart); g.restore();
    });
  });
  const mosaic = paint(256, 256, (g, S) => {      // blue and green stars
    g.fillStyle = '#1b6f63'; g.fillRect(0, 0, S, S); g.lineWidth = 4;
    for (const [x, y] of [[0, 0], [S, 0], [0, S], [S, S], [S / 2, S / 2]]) { star(g, x, y, 84, 8, '#9fd3b4', '#1e4f8a'); flower(g, x, y, 42, 8, '#4fb39a', '#e2b04e'); }
    for (const [x, y] of [[S / 2, 0], [0, S / 2], [S, S / 2], [S / 2, S]]) flower(g, x, y, 30, 6, '#d9dfc0', '#b8523c');
  });
  const scroll = paint(512, 512, (g, S) => {      // white plaster leaves on red
    g.fillStyle = '#b94a3a'; g.fillRect(0, 0, S, S); g.strokeStyle = '#f1ebdf'; g.lineCap = 'round';
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = i * 128 + 64, y = j * 128 + 64, s = (i + j) % 2 ? 1 : -1; g.lineWidth = 15; curl(g, x, y, 54, s, s > 0 ? 0 : 3.1); g.lineWidth = 8; curl(g, x + 46 * s, y + 46, 22, -s, 1.5); flower(g, x - 48 * s, y - 50, 19, 5, '#f1ebdf', '#b94a3a'); }
  });
  const panel = paint(256, 512, (g, w, h) => {      // tall green niche with a bush
    g.fillStyle = '#2f8a70'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d6ddb8'; g.lineWidth = 7; g.strokeRect(10, 10, w - 20, h - 20);
    g.beginPath(); g.moveTo(34, h - 30); g.lineTo(34, 190); g.quadraticCurveTo(38, 90, w / 2, 48); g.quadraticCurveTo(w - 38, 90, w - 34, 190); g.lineTo(w - 34, h - 30); g.closePath(); g.fillStyle = '#1c6a62'; g.fill(); g.stroke();
    g.strokeStyle = '#8fc9a4'; g.lineWidth = 5; for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { curl(g, w / 2 + s * 44, 180 + i * 62, 30, s, s > 0 ? 3.1 : 0); flower(g, w / 2 + s * 44, 180 + i * 62, 12, 5, '#e6c160', '#b8523c'); }
    g.beginPath(); g.moveTo(w / 2, h - 34); g.lineTo(w / 2, 110); g.stroke(); flower(g, w / 2, 110, 26, 8, '#dfe5c6', '#c8654a');
  });
  const sign = paint(1024, 256, (g, w, h) => {
    g.fillStyle = '#1f8f86'; g.fillRect(0, 0, w, h); g.strokeStyle = '#bfe0c8'; g.lineWidth = 4;
    for (let i = 0; i < 9; i++) for (const y of [46, 210]) { curl(g, 60 + i * 113, y, 34, i % 2 ? 1 : -1, 0); flower(g, 60 + i * 113, y, 13, 6, '#e6bd58', '#f4f0df'); }
    g.strokeStyle = '#f1ede0'; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12);
    const shape = (k) => { g.beginPath(); g.moveTo(130 - k, 128); g.quadraticCurveTo(210, 110, 240, 60 - k); g.lineTo(784, 60 - k); g.quadraticCurveTo(814, 110, 894 + k, 128); g.quadraticCurveTo(814, 146, 784, 196 + k); g.lineTo(240, 196 + k); g.quadraticCurveTo(210, 146, 130 - k, 128); g.closePath(); };
    shape(8); g.fillStyle = '#f4f0e4'; g.fill(); shape(0); g.fillStyle = '#1c3f9c'; g.fill();
    g.fillStyle = '#fbf9f0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'italic 700 118px "Snell Roundhand", "Segoe Script", Georgia, serif'; g.fillText('Панҷшанбе', w / 2, h / 2 + 4, 600);
  });
  const dome = paint(512, 256, (g, w, h) => {      // white lattice on pale blue tiles, fading to plain grey above
    const q = g.createLinearGradient(0, h, 0, 0); q.addColorStop(0, '#6f8ba0'); q.addColorStop(0.45, '#93a5ae'); q.addColorStop(1, '#a9aeaa'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(238,240,236,.85)'; g.lineWidth = 6; for (let i = 0; i < 4; i++) { const x = i * 128; for (const s of [0, 20, 40]) { g.beginPath(); g.moveTo(x + s, h - 52); g.lineTo(x + 64, h - 116 + s); g.lineTo(x + 128 - s, h - 52); g.lineTo(x + 64, h + 12 - s); g.closePath(); g.stroke(); } }
    g.fillStyle = '#54708a'; g.fillRect(0, h - 12, w, 12);
  });
  const scales = paint(256, 256, (g, S) => {      // the green dome
    g.fillStyle = '#12805f'; g.fillRect(0, 0, S, S);
    for (let j = 0; j < 9; j++) for (let i = -1; i < 9; i++) { const x = i * 32 + (j % 2) * 16, y = j * 32 - 16; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 16, y + 30); g.lineTo(x + 32, y); g.lineTo(x + 16, y - 30); g.closePath(); g.fillStyle = (i + j * 2) % 3 ? '#1c9a72' : '#2bb487'; g.fill(); g.strokeStyle = '#0c5f49'; g.lineWidth = 2.5; g.stroke(); }
  });
  const rosette = paint(256, 256, (g, S) => { g.fillStyle = '#c9ad83'; g.fillRect(0, 0, S, S); g.fillStyle = '#e7e0cf'; g.fillRect(0, 24, S, 208); g.lineWidth = 7; star(g, 128, 128, 92, 12, '#1f3f86', '#d9e2e2'); flower(g, 128, 128, 74, 12, '#1f4f9c', '#c05038'); });
  const lattice = paint(128, 128, (g, S) => { g.fillStyle = '#24211d'; g.fillRect(0, 0, S, S); g.lineWidth = 7; for (const [x, y] of [[0, 0], [S, 0], [0, S], [S, S], [64, 64]]) star(g, x, y, 40, 6, '#cfc0a0', null); });
  return { coffer, mosaic, scroll, panel, sign, dome, scales, rosette, lattice };
}

let mats = null;
function materials() {
  if (mats) return mats;
  const P = pictures(), D = THREE.DoubleSide, lit = (map, side = THREE.FrontSide) => new THREE.MeshLambertMaterial({ map, vertexColors: true, side }), rep = (t, x, y) => { t.repeat.set(x, y); return t; };
  rep(P.scroll, 0.2, 0.2); rep(P.mosaic, 0.45, 0.45); rep(P.lattice, 0.9, 0.9);
  mats = {
    plaster: dress(new THREE.MeshLambertMaterial({ vertexColors: true, side: D }), { detail: 'plaster', size: 3, strength: 0.7, bump: 0.5 }),
    brick: dress(new THREE.MeshLambertMaterial({ vertexColors: true, side: D }), { detail: 'brick', size: 1.5, strength: 1.5, bump: 1 }),
    floor: dress(new THREE.MeshLambertMaterial({ vertexColors: true }), { detail: 'tiles', size: 4, strength: 0.9, bump: 0.4 }),
    roof: dress(new THREE.MeshLambertMaterial({ vertexColors: true, side: D }), { detail: 'concrete', size: 4.5, strength: 0.7 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.55, roughness: 0.38, envMapIntensity: 1.1 }),
    sky: new THREE.MeshBasicMaterial({ vertexColors: true, side: D }), glow: new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffdfa8, emissiveIntensity: 0 }),
    coffer: lit(P.coffer, D), mosaic: lit(P.mosaic, D), scroll: lit(P.scroll), panel: lit(P.panel, D), sign: lit(P.sign), dome: lit(P.dome), scales: lit(P.scales), rosette: lit(P.rosette), lattice: lit(P.lattice, D),
  };
  for (const k of ['coffer', 'mosaic', 'panel']) { mats[k].emissive.setHex(0xffffff); mats[k].emissiveMap = mats[k].map; mats[k].emissiveIntensity = 0.05; }
  return mats;
}

// ---- the market
function statue(k, x, y, z, woman) {
  const g = (p, n = 12, dx = 0, dy = 0, dz = 0) => k.turn('gold', p, n, GOLD, x + dx, y + dy, z + dz);
  const limb = (a, b, r) => { const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), q = new THREE.CapsuleGeometry(r, d.length(), 3, 8); q.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); k.add('gold', q, GOLD, x + (a[0] + b[0]) / 2, y + (a[1] + b[1]) / 2, z + (a[2] + b[2]) / 2); };
  g([[0.95, 0], [1, 0.25], [0.8, 0.4], [0, 0.42]]);
  g(woman ? [[0.78, 0.4], [0.62, 1], [0.5, 1.9], [0.4, 2.5], [0.46, 2.9], [0.5, 3.3], [0.3, 3.6], [0.13, 3.7], [0.13, 3.9]] : [[0.66, 0.4], [0.62, 1.2], [0.56, 2.1], [0.5, 2.6], [0.56, 3.1], [0.58, 3.45], [0.3, 3.7], [0.15, 3.78], [0.15, 3.95]]);
  k.add('gold', new THREE.SphereGeometry(0.29, 12, 9), GOLD, x, y + 4.12, z + 0.02);
  if (woman) { limb([0.45, 3.35, 0], [0.85, 4, 0.1], 0.13); limb([0.85, 4, 0.1], [0.3, 4.65, 0.1], 0.11); limb([-0.45, 3.35, 0], [-0.75, 4, 0.1], 0.13); limb([-0.75, 4, 0.1], [-0.35, 4.65, 0.1], 0.11); g([[0.3, 0], [0.5, 0.5], [0.56, 0.62], [0.3, 0.8], [0, 0.86]], 12, -0.1, 4.45, 0.05); } else { k.turn('gold', [[0.3, 0], [0.34, 0.14], [0.24, 0.3], [0, 0.34]], 10, GOLD, x, y + 4.28, z); limb([0.5, 3.3, 0], [0.78, 2.6, 0.3], 0.15); limb([0.78, 2.6, 0.3], [0.1, 2.5, 0.62], 0.12); limb([-0.5, 3.3, 0], [-0.8, 2.6, 0.1], 0.15); limb([-0.8, 2.6, 0.1], [-0.72, 1.9, 0.3], 0.12); g([[0.14, 0], [0.2, 0.7], [0.42, 1.25], [0.3, 1.5], [0, 1.55]], 9, 0.3, 2.1, 0.66); }
}
const urn = (k, x, y, z, s = 1) => { k.box('plaster', 0.9 * s, 0.7 * s, 0.9 * s, WHITE, x, y, z); k.turn('plaster', [[0.16, 0], [0.14, 0.2], [0.42, 0.55], [0.46, 0.9], [0.56, 1]].map((p) => [p[0] * s, p[1] * s]), 10, WHITE, x, y + 0.7 * s, z); };
const pendant = (k, x, y, z) => k.turn('plaster', [[0.04, 0], [0.16, 0.25], [0.07, 0.5], [0.34, 0.95], [0.36, 1.3], [0.62, 1.7], [0.66, 2.1], [0.9, 2.5], [0.95, 3], [1.05, 3.1], [1.05, 3.5]], 8, WHITE, x, y, z);

function marketFront(k, fine) {
  const H = 17, N = 4, P0 = M.portal, B = (M.half - P0) / N;
  for (const s of [1, -1]) {
    const bays = Array.from({ length: N }, (_, i) => s * (P0 + (i + 0.5) * B)), x0 = s * P0, x1 = s * M.half, mid = (x0 + x1) / 2, L = M.half - P0;
    // two floors of shops behind four wide arches
    k.cut('plaster', [[Math.min(x0, x1), 0], [Math.max(x0, x1), 0], [Math.max(x0, x1), H], [Math.min(x0, x1), H]], bays.map((x) => round(5.3, 7.7, 12, 0.95, x)), 0.8, RED);
    k.box('plaster', L, H, 0.3, 0x9b6a56, mid, 0, -2.6);
    for (const x of bays) {
      k.box('plaster', 5.3, 0.45, 2.3, WHITE, x, 4.5, -1.5); k.box('sky', 4.5, 3.2, 0.1, DARK, x, 0.3, -2.42); k.box('sky', 4.7, 3.1, 0.1, 0x262b2e, x, 5.1, -2.42); k.box('plaster', 5.3, 0.3, 2, CREAM, x, 10.2, -1.6);
      if (!fine) continue;
      for (const d of [-1.5, 0, 1.5]) { k.box('plaster', 0.1, 3.2, 0.14, WHITE, x + d, 0.3, -2.36); k.box('plaster', 0.1, 3.1, 0.14, WHITE, x + d, 5.1, -2.36); }
      k.box('plaster', 5.3, 0.09, 0.08, 0x3d7f78, x, 5.95, -0.5); for (let d = -2.5; d < 2.6; d += 0.5) k.box('plaster', 0.06, 1, 0.06, 0x3d7f78, x + d, 4.95, -0.5);
      k.cut('plaster', band(round(5.9, 7.7, 12, 0.95, x), round(5.3, 7.7, 12, 0.95, x)), [], 0.2, WHITE, 0, 0, 0.14);
    }
    for (let i = 0; i <= N; i++) for (const d of [-0.42, 0.42]) { const x = s * (P0 + i * B) + d; if (Math.abs(x) < P0 || Math.abs(x) > M.half) continue; k.box('plaster', 0.4, 11, 0.24, WHITE, x, 0, 0.12); }
    k.box('plaster', L, 0.5, 0.5, WHITE, mid, 11, 0.2); k.box('plaster', L, 0.3, 0.3, WHITE, mid, 14.8, 0.12);
    k.box('plaster', L, 0.55, 0.7, WHITE, mid, 15.5, 0.3); k.box('plaster', L, 0.95, 1.2, WHITE, mid, 16.05, 0.5); k.box('roof', L, 0.12, 1.4, 0x6c6e70, mid, 17, 0.5);
    if (!fine) { k.box('plaster', L, 2.4, 0.06, 0xd89a8b, mid, 11.9, 0.05); continue; }
    for (let x = P0 + 0.4; x < M.half - 0.2; x += 0.7) k.box('plaster', 0.32, 0.34, 0.5, WHITE, s * x, 15.15, 0.28);      // teeth under the cornice
    for (const x of bays) {      // the plaster lace: a medal between little arches
      k.add('plaster', new THREE.CylinderGeometry(1.12, 1.12, 0.2, 24).rotateX(Math.PI / 2), WHITE, x, 13.2, 0.06); k.add('plaster', new THREE.TorusGeometry(0.8, 0.1, 6, 24), 0xd8cfc0, x, 13.2, 0.17);
      k.add('plaster', new THREE.SphereGeometry(0.42, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.4), 0xded6c8, x, 13.2, 0.16);
      for (const q of [-1, 1]) for (let i = 0; i < 2; i++) { const c = x + q * (1.72 + i * 1.02); k.cut('plaster', [[-0.49, 0], [0.49, 0], [0.49, 2.7], [-0.49, 2.7]], [keel(0.62, 1.55, 0.6, 4).map(([a, b]) => [a, b + 0.16])], 0.16, WHITE, c, 11.85, 0.16); k.box('plaster', 0.34, 1.3, 0.1, 0xe7d9cc, c, 12.05, 0.05); }
    }
  }
  // the corner blocks step forward
  for (const s of [1, -1]) { k.box('plaster', 5.5, 12, 11.5, RED, s * 43.75, 0, -0.75); for (const d of [-2.6, 2.6]) k.box('plaster', 0.5, 12, 0.3, WHITE, s * 43.75 + d, 0, 5.05); k.box('plaster', 6, 0.8, 12, WHITE, s * 43.75, 11.6, -0.75); k.box('sky', 3.2, 3, 0.1, DARK, s * 43.75, 0.3, 5.04); k.box('sky', 2, 3, 0.1, 0x262b2e, s * 43.75, 6, 5.04); }

  // the portal: a gable with a great arch
  const W = M.portal, r = M.niche, S = 14.6, E = 0.9, sh = 22.9, top = 28.7, slope = Math.atan2(top - sh, W), run = Math.hypot(top - sh, W);
  k.cut('plaster', [[-W, 0], [W, 0], [W, sh], [0, top], [-W, sh]], [round(r * 2, S, 32, E)], 2.2, WHITE, 0, 0, 0.6);
  k.cut('scroll', [[-W + 1.5, 14.5], [-r - 0.95, 14.5], ...round((r + 0.95) * 2, S, 32, E).slice(1, -1), [r + 0.95, 14.5], [W - 1.5, 14.5], [W - 1.5, sh - 1.15], [0, top - 1.7], [-W + 1.5, sh - 1.15]].filter((p, i, l) => !i || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 0.01), [], 0, 0xffffff, 0, 0, 0.68);
  k.cut('plaster', band(round((r + 0.95) * 2, S, 32, E), round(r * 2, S, 32, E)), [], 0.35, WHITE, 0, 0, 0.92);
  for (const s of [1, -1]) {
    for (const [off, t, d] of [[0, 0.5, 1.9], [-0.55, 0.45, 1.3], [-1.05, 0.35, 0.9]]) k.box(t > 0.4 && !off ? 'roof' : 'plaster', run + 0.7, t, d + 1.4, off ? WHITE : 0xd9d5cb, s * (W / 2 + 0.1), (sh + top) / 2 + off - 0.1, 0.2 + d / 2 - 0.5, 0, -s * slope);
    if (fine) for (let i = 1; i < 19; i++) { const x = (i / 19) * W; k.box('plaster', 0.28, 0.3, 0.3, WHITE, s * x, top - 1.72 - x * Math.tan(slope), 1.25); }
    k.box('plaster', 1.25, 22, 0.3, 0xe3dccf, s * (W - 0.62), 0, 0.72); k.box('plaster', 1.6, 1.2, 1.2, WHITE, s * (W - 0.6), sh - 1.5, 0.7);
    k.box('plaster', 2.2, sh, 2.6, RED, s * (W - 1.1), 0, -2.9);
  }
  k.turn('gold', [[0, 0], [0.5, 0.05], [0.72, 0.16], [0.8, 0.3]], 18, GOLD, 0, 25.6, 1.3); k.add('gold', new THREE.SphereGeometry(0.72, 16, 10).scale(1, 1.15, 0.4), GOLD, 0, top - 2.5, 1.02); k.add('plaster', new THREE.TorusGeometry(0.95, 0.16, 6, 20).scale(1, 1.12, 1), WHITE, 0, top - 2.5, 0.82);
  for (const s of [1, -1]) k.add('gold', new THREE.CapsuleGeometry(0.2, 1.5, 3, 8).rotateZ(Math.PI / 2 - s * 0.45), GOLD, s * 0.85, top + 0.15, 1.1); k.add('gold', new THREE.SphereGeometry(0.42, 10, 8), GOLD, 0, top + 0.5, 1.1);
  k.add('plaster', new THREE.CylinderGeometry(0.05, 0.07, 3.6, 6), 0x8a8d90, 0, top + 2.2, 0);
  if (fine) { const c = paintYear(); mats.year ||= new THREE.MeshLambertMaterial({ map: c, transparent: true, vertexColors: true }); for (const [i, x] of [[0, -2.5], [1, 2.5]]) { const g = new THREE.PlaneGeometry(2.2, 1.1), uv = g.attributes.uv; for (let q = 0; q < 4; q++) uv.setX(q, uv.getX(q) / 2 + i / 2); k.add('year', g, 0xffffff, x, top - 2.85 - 0.36, 0.72, 0, x < 0 ? slope * 0.55 : -slope * 0.55); } }

  // the painted shell
  const flip = (g) => { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); return g; }, scale = (g, x, y) => { const q = g.attributes.uv; for (let i = 0; i < q.count; i++) q.setXY(i, q.getX(i) * x, q.getY(i) * y); return g; };
  k.add('coffer', scale(flip(new THREE.SphereGeometry(r, fine ? 36 : 18, fine ? 16 : 9, Math.PI, Math.PI, 0, Math.PI / 2).scale(1, E, 1)), 7, 3.5), 0xd6d2c6, 0, S, M.nicheZ);
  { const g = new THREE.CylinderGeometry(r, r, 2, 32, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(1, E, 1); k.add('mosaic', scale(flip(g), 74, 4.4), 0xffffff, 0, S, -2.55); for (const s of [1, -1]) k.add('mosaic', scale(new THREE.PlaneGeometry(2.1, S).rotateY(-s * Math.PI / 2), 4.6, 33), 0xffffff, s * r, S / 2, -2.5); }
  if (fine) for (let i = 0; i <= 14; i++) { const a = Math.PI + (i / 14) * Math.PI; k.add('plaster', new THREE.TorusGeometry(r - 0.05, 0.11, 4, 14, Math.PI / 2).rotateY(-a).scale(1, E, 1), 0x3b2a1f, 0, S, M.nicheZ); }
  if (fine) for (let j = 1; j < 7; j++) { const t = (j / 7) * Math.PI / 2; k.add('plaster', new THREE.TorusGeometry(Math.cos(t) * r, 0.11, 4, 30, Math.PI).rotateX(-Math.PI / 2), 0x3b2a1f, 0, S + Math.sin(t) * (r - 0.05) * E, M.nicheZ); }
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI, x = Math.cos(a) * r, z = M.nicheZ - Math.sin(a) * r, w = 2 * r * Math.tan(Math.PI / n / 2) + 0.02, ry = Math.atan2(-Math.cos(a), Math.sin(a)), door = Math.abs(x) < M.door + 0.4;
    k.add('panel', new THREE.PlaneGeometry(w, 7.6), 0xffffff, x, 11.2, z, ry); k.box('plaster', w, 0.5, 0.5, CREAM, x, 7, z, ry);
    if (!door) k.add('plaster', new THREE.PlaneGeometry(w, 7), CREAM, x, 3.5, z, ry); else k.add('plaster', new THREE.PlaneGeometry(w, 1.8), CREAM, x, 6.1, z, ry);
  }
  k.add('roof', new THREE.SphereGeometry(r + 1, 24, 10, Math.PI, Math.PI, 0, Math.PI / 2).scale(1, E, 1), 0xb39c7c, 0, S + 0.4, M.nicheZ);

  // the box over the entrance, with the name
  for (const s of [1, -1]) { k.box('plaster', 1, 5.4, 1, RED, s * 4.9, 0, 6); k.turn('plaster', [[0.5, 0], [0.55, 0.3], [0.5, 0.4], [0.72, 1], [0.8, 1.2]], 10, WHITE, s * 4.9, 5.4, 6); k.box('plaster', 0.4, 6.7, 5.5, RED, s * 5.25, 6.6, 3.5); }
  k.box('plaster', 11, 0.4, 6.4, WHITE, 0, 6.4, 3.4); k.add('sign', new THREE.PlaneGeometry(10.8, 2.6), 0xffffff, 0, 8, 6.66); k.box('plaster', 11, 2.7, 0.3, WHITE, 0, 6.6, 6.48); k.box('sky', 10.2, 3.2, 0.1, 0x2a2422, 0, 9.3, 5.9);
  k.cut('plaster', [[-5.4, 0], [5.4, 0], [5.4, 3.3], [-5.4, 3.3]], [-4, -2, 0, 2, 4].map((x) => lift(keel(0.95, 1.7, 0.85, 4, x), 0.15)), 0.4, RED, 0, 9.3, 6.6);
  for (const x of [-5.1, -3, -1, 1, 3, 5.1]) k.box('plaster', 0.42, 3.3, 0.2, WHITE, x, 9.3, 6.7);
  if (fine) for (const x of [-4, -2, 0, 2, 4]) k.cut('plaster', band(lift(keel(1.2, 1.7, 1, 4, x), 0), lift(keel(0.95, 1.7, 0.85, 4, x), 0)), [], 0.1, WHITE, 0, 9.45, 6.7);
  for (const s of [1, -1]) k.box('plaster', 0.15, 3.3, 5.8, WHITE, s * 5.46, 9.6, 3.6);
  k.box('plaster', 11.6, 0.5, 6.8, WHITE, 0, 12.6, 3.6); k.box('plaster', 12.2, 0.4, 7.4, WHITE, 0, 13.1, 3.6); k.box('roof', 11.8, 0.1, 7, 0x8d8a84, 0, 13.5, 3.6);
  for (const s of [1, -1]) urn(k, s * 4.9, 13.5, 6.2, 1.15);

  // bastions with the two golden people
  for (const s of [1, -1]) {
    const x = s * 17, z = 1.4, oct = (R, h, c, y, m = 'plaster') => k.add(m, new THREE.CylinderGeometry(R, R, h, 8).rotateY(Math.PI / 8), c, x, y + h / 2, z);
    oct(5.6, 9.6, RED, 0); oct(5.95, 0.35, 0x7d7b78, 9.6); oct(5.8, 0.5, WHITE, 9.1); oct(3.6, 1.2, WHITE, 9.95); oct(3.9, 0.25, 0x8a8782, 11.1); oct(1.9, 0.9, WHITE, 11.35); oct(5.75, 0.7, 0x8f8a82, 0);
    for (const [a, b] of octagon(x, z, 5.62)) k.box('plaster', 0.42, 9.3, 0.42, WHITE, a, 0, b, Math.PI / 4);
    if (fine) for (const a of [-Math.PI / 4, 0, Math.PI / 4]) pendant(k, x + Math.sin(a) * 5.3, 5.3, z + Math.cos(a) * 5.3);
    k.box('sky', 2, 1.3, 0.1, DARK, x, 1.1, z + 5.2); statue(k, x, 12.25, z + 0.6, s > 0);
  }
  // what one sees from the yards behind
  for (const s of [1, -1]) { k.box('plaster', 0.6, H, -M.deep, 0xcfa98f, s * (M.half - 0.3), 0, M.deep / 2); k.box('plaster', 1, 0.7, -M.deep, WHITE, s * M.half, 16.3, M.deep / 2); for (let z = -8; z > M.deep + 4; z -= 6.5) for (const y of [1, 5.6, 10.6]) { k.box('sky', 0.1, 2.6, 2.6, 0x2b3236, s * (M.half + 0.02), y, z); if (fine) k.box('plaster', 0.16, 0.2, 3, WHITE, s * (M.half + 0.04), y - 0.25, z); } }
  k.box('plaster', M.half * 2, H, 0.6, 0xcfa98f, 0, 0, M.deep + 0.3);
  for (const s of [1, -1]) k.box('roof', M.half - 5.6 - 1, 0.3, -M.deep - 1, 0x8f8b84, s * (M.half + 5.6) / 2, 16.7, M.deep / 2 - 0.5);      // flat roofs on both sides of the middle vault
  k.box('roof', 13.2, 0.2, 110, 0x9ba6a8, 0, 16.55, -70);
  k.box('roof', 13.2, 0.3, 24, 0x8f8b84, 0, 16.6, -13.2 + 12 - 11.5); k.box('roof', 13.2, 0.3, 15, 0x8f8b84, 0, 16.7, -129.5);
}
let year = null;
const paintYear = () => year ||= paint(256, 64, (g) => { g.clearRect(0, 0, 256, 64); g.font = '700 58px Georgia, serif'; g.fillStyle = '#d9a021'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [s, x] of [['1', 34], ['9', 94], ['5', 162], ['4', 222]]) g.fillText(s, x, 34); });

// the hall: three vaults on rows of columns, light from above
function hall(k) {
  const z0 = M.front, z1 = M.back, L = z0 - z1, zc = (z0 + z1) / 2, y = 9, r = 5.6, bays = Math.round(L / M.step);
  const vault = (R, a0, a1, len, c) => { const g = new THREE.CylinderGeometry(R, R, len, 12, 1, true, a0, a1 - a0).rotateX(-Math.PI / 2); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), 0); return [g, c]; };
  const arc = (x, a0, a1, c) => { const [g] = vault(r, a0, a1, L); k.add('plaster', g, c, x, y, zc); };
  arc(0, -Math.PI / 2, -0.28, 0xefeadd); arc(0, 0.28, Math.PI / 2, 0xefeadd); arc(-11.2, -Math.PI / 2, Math.PI / 2, CREAM); arc(11.2, -Math.PI / 2, Math.PI / 2, CREAM);
  k.box('sky', 3.2, 0.05, L, 0xffffff, 0, y + r - 0.05, zc);
  for (let i = 0; i <= bays; i++) {
    const z = z0 - 3.6 - i * M.step + 0; if (z < z1) break;
    for (const [x, c] of [[0, PEACH], [-11.2, PEACH], [11.2, 0xe9b494]]) k.add('plaster', new THREE.TorusGeometry(r - 0.08, 0.17, 5, 18, Math.PI), c, x, y, z);
    for (const d of [0, 1.5, 3]) k.box('plaster', 3.1, 0.22, 0.12, WHITE, 0, y + r - 0.35, z - d);
  }
  for (const x of M.rows.flatMap((q) => [q, -q])) k.box('plaster', 0.8, 1, L, CREAM, x, 8.2, zc);
  for (const s of [1, -1]) {
    k.box('plaster', 7.2, 0.25, L, CREAM, s * 20.4, y, zc);
    // shops in two floors along the sides
    const n = bays, w = L / n, holes = []; for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * w; holes.push(lift(round(3.3, 2, 8, 0.9, x), 4.9)); if (i % 2) holes.push(lift([[x - 1.5, 0], [x - 1.5, 2.9], [x + 1.5, 2.9], [x + 1.5, 0]], 0.1)); }
    k.cut('plaster', [[-L / 2, 0], [L / 2, 0], [L / 2, y + 0.2], [-L / 2, y + 0.2]], holes, 0.5, 0xd99a78, s * 23.9, 0, zc, -s * Math.PI / 2); k.box('sky', 0.1, y, L, 0x2b2420, s * 24.45, 0, zc);
    k.box('plaster', 0.3, 0.3, L, WHITE, s * 23.8, 4.35, zc); k.box('plaster', 0.08, 0.1, L, TEAL, s * 23.8, 5.75, zc); for (let z = z0 - 0.4; z > z1; z -= 0.75) k.box('plaster', 0.06, 1, 0.1, TEAL, s * 23.8, 4.75, z);
  }
  for (const [z, d] of [[z0, 1], [z1, -1]]) {      // the end walls
    k.cut('plaster', [[-24, 0], [24, 0], [24, y + 0.2], [5.6, y + 0.2], ...round(11.2, y, 12).slice(1, -1).reverse().map(([a, b]) => [a, b]), [-5.6, y + 0.2], [-24, y + 0.2]].filter((p, i, l) => !i || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 0.02), d > 0 ? [[[-3.5, 0.02], [-3.5, 5.2], [3.5, 5.2], [3.5, 0.02]]] : [], 0.3, 0xe2b08f, 0, 0, d > 0 ? z : z + 0.3);
    for (const x of [-11.2, 11.2]) k.cut('plaster', round(11.2, y, 12, 1, x).slice(1, -1), [], 0.2, 0xe2b08f, 0, 0, d > 0 ? z : z + 0.3);
  }
}

// things repeated many times: one shape, many places
function crowdOf(group, geo, mat, list, f, y) {
  const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(); o.rotation.order = 'YXZ';
  list.forEach(([x, h, z, c, s = 1, ry = 0, sy = s], i) => { const p = f ? f.at(x, z) : [x, z]; o.position.set(p[0], (typeof y === 'function' ? y(...p) : y) + h, p[1]); o.rotation.set(0, ry + (f ? Math.atan2(f.zx, f.zz) : 0), 0); o.scale.set(s, sy, s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, C(c)); });
  m.castShadow = list.length < 120; m.receiveShadow = true; m.computeBoundingSphere(); group.add(m); return m;
}
const white = (g) => { const n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3)); return g; };
function trade(group, f, H) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, any = (l) => l[Math.floor(rnd() * l.length)], m = materials();
  const shaft = white(new THREE.LatheGeometry([[0.5, 0], [0.5, 0.35], [0.4, 0.5], [0.33, 7.2], [0.44, 7.3], [0.44, 7.45], [0.36, 7.5], [0.52, 8.2], [0.58, 8.25]].map((p) => new THREE.Vector2(...p)), 12));
  const cols = []; for (const x of M.rows.flatMap((q) => [q, -q])) for (let i = 0; i < 23; i++) cols.push([x, 0, -18 - i * M.step, x < 0 ? PEACH : WHITE]); crowdOf(group, shaft, m.plaster, cols, f, H);
  const box = white(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)), counters = [], boards = [], heaps = [], sacks = [], rolls = [];
  const FRUIT = [0xc63a22, 0xd9822b, 0xe2b33a, 0x6f9a3a, 0x8c3b52, 0xb6542f, 0x9fb24a, 0xd94f38], NUTS = [0xb98a55, 0x8f5f38, 0xcfae78, 0x70452c, 0xd9b98a], SPICE = [0xb3361f, 0xd99a24, 0x7c5226, 0xa7772f, 0x4f5f2c];
  for (const [x, z, w, d] of STALLS) {
    const kind = any([FRUIT, NUTS, SPICE, FRUIT]), tone = any([0xd8d2c4, 0x5f9c93, 0x8a5a3c, 0xc98f7a, 0x6f93a6]);
    counters.push([x, 0, z, tone, w]);
    const nx = Math.round(w / 0.72), nz = Math.round(d / 0.72); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { if (rnd() < 0.1) continue; heaps.push([x - w / 2 + ((i + 0.5) / nx) * w, 0.92, z - d / 2 + ((j + 0.5) / nz) * d, any(kind), 0.3 + rnd() * 0.05, rnd() * 6, 0.2 + rnd() * 0.16]); }
    for (let i = 0; i < 2; i++) sacks.push([x + (i ? 1 : -1) * (w / 2 + 0.35), 0, z + (rnd() - 0.5) * 4, any([0xded6c4, 0xcdbfa2, 0xe8e6de]), 0.45 + rnd() * 0.15]);
    if (rnd() < 0.35) for (let i = 0; i < 7; i++) rolls.push([x - w / 2 + 0.6 + (i % 4) * 0.6, 1.3 + (i >> 2) * 0.12, z + d / 2 - 1.7, 0xc98a3f, 1]);
  }
  const o = new THREE.Object3D(), a = Math.atan2(f.zx, f.zz), place = (geo, list, size) => { const q = new THREE.InstancedMesh(geo, m.plaster, list.length); list.forEach((c, i) => { const [x, z, w, d] = size(i), p = f.at(x, z); o.position.set(p[0], H(...p) + (c[2] || 0), p[1]); o.rotation.set(0, a, 0); o.scale.set(w, c[1], d); o.updateMatrix(); q.setMatrixAt(i, o.matrix); q.setColorAt(i, C(c[0])); }); q.receiveShadow = true; q.computeBoundingSphere(); group.add(q); };
  place(box, counters.map((c) => [c[3], 0.86]), (i) => STALLS[i]);
  place(box, counters.map(() => [0xe6e0d2, 0.08, 0.86]), (i) => { const [x, z, w, d] = STALLS[i]; return [x, z, w + 0.16, d + 0.16]; });
  crowdOf(group, white(new THREE.LatheGeometry([[1, 0], [0.72, 0.5], [0.3, 0.88], [0, 1]].map((p) => new THREE.Vector2(...p)), 8)), m.plaster, heaps, f, H);
  crowdOf(group, white(new THREE.LatheGeometry([[0.5, 0], [0.62, 0.3], [0.56, 0.9], [0.3, 1.15], [0.34, 1.3]].map((p) => new THREE.Vector2(...p)), 9)), m.plaster, sacks, f, H);
  if (rolls.length) crowdOf(group, white(new THREE.TorusGeometry(0.17, 0.09, 6, 12).rotateX(Math.PI / 2)), m.plaster, rolls, f, H);
}

// ---- the mausoleum
function tomb(k, fine) {
  const wall = (ax, az, bx, bz, h, draw) => { const l = Math.hypot(bx - ax, bz - az), ry = Math.atan2(-(bz - az), bx - ax); draw(l, (ax + bx) / 2, (az + bz) / 2, ry); };
  const ring = [...TOMB].reverse();      // seen from above so that every wall faces out
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % 8]; if (Math.abs(p[1] - 18.3) < 0.1 && Math.abs(q[1] - 18.3) < 0.1) return;
    wall(...p, ...q, 8.6, (l, x, z, ry) => {
      const long = l > 15, n = long ? 5 : l > 12 ? 3 : 1, w = l / n, nx = Math.sin(ry), nz = Math.cos(ry), at = (d, o = 0) => [x + Math.cos(ry) * d + nx * o, z - Math.sin(ry) * d + nz * o], holes = [];
      for (let j = 0; j < n; j++) { const d = -l / 2 + (j + 0.5) * w, open = n === 1; if (open) holes.push(lift(keel(Math.min(3, w * 0.55), 1.9, 1.15, 6, d), 4.5)); holes.push(lift(keel(Math.min(3, w * 0.58), open ? 1.9 : 4.9, 1.15, 6, d), open ? 0.5 : 1)); }
      k.cut('brick', [[-l / 2, 0], [l / 2, 0], [l / 2, 8.6], [-l / 2, 8.6]], holes, 0.9, BRICK, x, 0, z, ry);
      { const [a, b] = at(0, -1); k.box('brick', l - 0.5, 8.4, 0.2, BRICK2, a, 0, b, ry); }
      if (n > 1) for (let j = 0; j < n; j++) { const d = -l / 2 + (j + 0.5) * w, [a, b] = at(d, -0.84); if (j % 2 === 0) k.cut('lattice', keel(1, 2.2, 0.6, 5), [], 0, 0xffffff, a, 2.6, b, ry); }
      if (fine) { for (const [y, h, o] of [[7.5, 0.22, 0.08], [8.35, 0.28, 0.16], [0, 0.9, 0.14]]) { const [a, b] = at(0, o / 2); k.box('brick', l + o, h, 0.24, y ? BRICK : 0xa47b55, a, y, b, ry); } for (let j = 0; j <= n; j++) { const [a, b] = at(-l / 2 + j * w, 0.02); k.box('brick', 0.5, 8.3, 0.24, BRICK, a, 0, b, ry); } }
    });
  });
  // the front: a high portal and two-storeyed wings
  const F = 18.3, pw = 4.3, H = 11.2, wing = (8.4 - pw);
  k.cut('brick', [[-pw, 0], [pw, 0], [pw, H], [-pw, H]], [keel(5.5, 4.6, 2.9, 10)], 3.6, BRICK, 0, 0, F + 0.35);
  k.cut('brick', keel(5.5, 4.6, 2.9, 10), [], 0.2, BRICK2, 0, 0, F - 3.1); k.box('plaster', 1.7, 2.5, 0.16, WOOD, 0, 0.3, F - 3.05); k.cut('lattice', keel(1.5, 1.6, 0.7, 6), [], 0, 0xffffff, 0, 3.7, F - 3.07); k.box('plaster', 0.9, 0.55, 0.1, 0x26292b, 0, 2.95, F - 3.04);
  for (const s of [1, -1]) {
    const c = s * (pw + wing / 2);
    k.cut('brick', [[c - wing / 2, 0], [c + wing / 2, 0], [c + wing / 2, 8.7], [c - wing / 2, 8.7]], [lift(keel(2.15, 1.9, 1, 7, c), 0.35), lift(keel(2.15, 1.7, 1, 7, c), 4.75)], 1.7, BRICK, 0, 0, F);
    k.box('brick', wing, 8.5, 0.2, BRICK2, c, 0, F - 1.75);
    for (const [y, h] of [[0.35, 1.7], [4.75, 1.25]]) { k.box('plaster', 1, h, 0.12, WOOD, c, y, F - 1.6); k.cut('lattice', keel(0.72, 0.5, 0.36, 5), [], 0, 0xffffff, c, y + h + 0.18, F - 1.62); }
    if (fine) {
      for (const d of [-1.55, 1.55]) for (const [y, h] of [[1.2, 1.9], [4, 0.1], [5.2, 1.6], [7.5, 0.1]]) { k.cut('brick', band(lift(keel(0.72, h, 0.5, 4, c + d), y), lift(keel(0.52, h, 0.38, 4, c + d), y + 0.04)), [], 0.1, 0xc9ad84, 0, 0, F + 0.08); }
      for (const [y, h] of [[3.95, 0.3], [4.45, 0.14], [8.45, 0.3]]) k.box('brick', wing, h, 0.3, BRICK, c, y, F + 0.06);
      k.turn('brick', [[0.2, 0], [0.16, 0.3], [0.16, 8.7], [0.3, 8.9], [0.18, 9.1], [0.3, 9.4], [0.1, 9.8], [0, 9.9]], 8, BRICK, s * 8.4, 0, F);
      for (const [y, h] of [[1, 2.2], [4, 2.5], [7.3, 2]]) k.cut('brick', band(lift(keel(0.85, h, 0.55, 4, s * 3.5), y), lift(keel(0.6, h, 0.4, 4, s * 3.5), y + 0.05)), [], 0.1, 0xc9ad84, 0, 0, F + 0.43);
    }
  }
  if (fine) { for (const [y, h, d] of [[8.9, 0.14, 0.1], [10.1, 0.14, 0.1], [10.9, 0.4, 0.25]]) k.box('brick', pw * 2 + d, h, 0.3, BRICK, 0, y, F + 0.4); k.box('plaster', 7.6, 0.3, 0.08, 0x7f93a0, 0, 10.45, F + 0.38); }
  { const s = new THREE.Shape(TOMB.map(([x, z]) => new THREE.Vector2(x * 0.97, -z * 0.985))); k.add('roof', new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), 0xa8916d, 0, 8.3, 0); }
  for (const [z, r, top] of [[9.2, 3.8, 15], [-4, 4.1, 15.4]]) {
    k.turn('brick', [[r + 0.5, 8], [r + 0.5, 9.4], [r, 9.5], [r, top - 0.25], [r + 0.16, top - 0.2], [r + 0.16, top]], fine ? 28 : 14, BRICK, 0, 0, z); k.box('sky', 0.9, 1.5, 0.3, 0x15130f, 0, top - 2.6, z + r - 0.08, 0);
    const pr = [[1.02, 0], [1.04, 0.12], [1, 0.3], [0.9, 0.5], [0.74, 0.66], [0.5, 0.8], [0.22, 0.91], [0.03, 0.98]], g = new THREE.LatheGeometry(pr.map(([a, b]) => new THREE.Vector2(a * r, b * r * 0.95)), fine ? 36 : 16), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 4);
    k.add('dome', g, 0xffffff, 0, top, z); k.turn('plaster', [[0.1, 0], [0.12, 0.2], [0.42, 0.45], [0.3, 0.8], [0.1, 0.95], [0.28, 1.2], [0.1, 1.45], [0.18, 1.6], [0.04, 1.85], [0.03, 2.4], [0, 2.45]], 10, 0x6f7f88, 0, top + r * 0.92, z);
  }
  k.box('floor', 25, 0.25, 39, 0xb9b0a0, 0, 0, 0);
}

function minaret(k, x, z, tiled, fine) {
  const n = fine ? 24 : 12, c = tiled ? BRICK : 0xcdb188;
  k.turn('brick', [[2.9, 0], [2.9, 0.35], [2.5, 0.4], [2.5, 0.8], [2.12, 0.85], [1.68, 13.2], [1.9, 13.5], [2, 13.9], [1.95, 14.1]], n, c, x, 0, z);
  { const g = new THREE.CylinderGeometry(1.74, 1.77, 1, n, 1, true), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 11); k.add(tiled ? 'rosette' : 'plaster', g, tiled ? 0xffffff : 0xa9a08e, x, 12.6, z); }
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; k.cut('brick', [[-0.68, 0], [0.68, 0], [0.68, 2.7], [-0.68, 2.7]], [lift(keel(0.72, 1.1, 0.5, 5), 0.5)], 0.3, c, x + Math.sin(a) * 1.64, 14, z + Math.cos(a) * 1.64, a); }
  k.turn('sky', [[1.1, 14], [1.1, 16.6]], 8, 0x2a241d, x, 0, z); k.turn('brick', [[1.72, 16.6], [1.95, 16.75], [1.95, 17], [1.6, 17.05]], n, c, x, 0, z);
  k.turn('plaster', [[1.66, 17], [1.6, 17.5], [1.3, 18.05], [0.75, 18.45], [0, 18.6]], n, tiled ? TEAL : 0xa98a63, x, 0, z);
  if (tiled) for (const [a, y] of [[0.4, 12], [1.9, 12], [3.5, 12], [5, 12], [1.3, 11.3], [4.2, 11.3]]) k.box('plaster', 0.14, 0.14, 1.6, WOOD, x + Math.sin(a) * 2.2, y, z + Math.cos(a) * 2.2, a);
  for (const [a, y] of [[0.3, 5], [2.4, 8], [4.4, 6.6]]) k.box('sky', 0.28, 0.55, 0.2, 0x17130f, x + Math.sin(a) * 1.92, y, z + Math.cos(a) * 1.92, a);
}

// plain houses with their own windows, along the walls of the plot; w: { wall, trim, h, tier(k, x, y, z, ry, fine) }
function house(k, r, w, fine) {
  const turn = r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? r : [...r].reverse();      // the outside to the left hand
  turn.forEach((a, i) => {
    const b = turn[(i + 1) % turn.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.4) return;
    const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, nx = uz, nz = -ux, ry = Math.atan2(nx, nz), at = (d, o) => [a[0] + ux * d + nx * o, a[1] + uz * d + nz * o], n = Math.max(1, Math.round(l / w.bay));
    const [mx, mz] = at(l / 2, -0.25); k.box(w.mat || 'plaster', l, w.h, 0.5, w.wall, mx, 0, mz, ry);
    { const [x, z] = at(l / 2, 0.06); k.box('plaster', l + 0.3, 0.5, 0.5, w.trim, x, w.h - 0.9, z, ry); k.box('plaster', l + 0.3, 0.7, 0.2, 0x9a8f7e, x, 0, z, ry); k.box('plaster', l + 0.1, 0.25, 0.7, w.wall, x, w.h - 0.2, z, ry); }
    if (l > 3) for (let j = 0; j < n; j++) { const [x, z] = at(((j + 0.5) / n) * l, 0.03); w.bayOf(k, x, z, ry, fine, l / n); }
  });
  const s = new THREE.Shape(r.map(([x, z]) => new THREE.Vector2(x, -z))); k.add('roof', new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), w.roof, 0, w.h - 0.15, 0);
}
const pane = (k, x, y, z, ry, w, h, fine) => {
  const o = (d, e, q) => [x + Math.cos(ry) * d + Math.sin(ry) * q, y + e, z - Math.sin(ry) * d + Math.cos(ry) * q];
  k.box('plaster', w + 0.3, h + 0.3, 0.12, WHITE, ...o(0, -0.15, 0.03), ry); k.box('sky', w, h, 0.14, 0x3a4a52, ...o(0, 0, 0.05), ry);
  if (fine) { k.box('plaster', 0.07, h, 0.18, WHITE, ...o(0, 0, 0.06), ry); k.box('plaster', w, 0.07, 0.18, WHITE, ...o(0, h * 0.62, 0.06), ry); }
};
const PRAYER = { wall: OCHRE, trim: 0xe9dcc0, h: 8.4, bay: 3.9, roof: 0x7f98a3, bayOf: (k, x, z, ry, fine) => { pane(k, x, 1, z, ry, 1.5, 2.9, fine); pane(k, x, 5.1, z, ry, 1.5, 1.7, fine); } };
const SCHOOL = { wall: LEMON, trim: 0xe3cf95, h: 8.6, bay: 3.9, roof: 0xa59c88, mat: 'brick', bayOf: (k, x, z, ry, fine) => {
  const o = (q) => [x + Math.sin(ry) * q, z + Math.cos(ry) * q];
  for (const y of [0.9, 4.6]) { const [a, b] = o(0.06), [c, d] = o(0.1); k.cut('mosaic', [[-1.25, 1.1], [1.25, 1.1], [1.25, 2.9], [-1.25, 2.9]], [], 0, 0xb9c6e6, a, y, b, ry); k.cut('plaster', keel(2, 1.2, 0.95, 6), [], 0, LEMON, c, y, d, ry); const [e, f] = o(0.13); k.cut('sky', keel(1.8, 1.2, 0.85, 6), [], 0, 0x1b1d1f, e, y, f, ry); }
} };

function veranda(k, fine) {      // carved columns and a blue iron roof before the prayer hall
  const x0 = -16.5, x1 = 15.8, n = 9, w = (x1 - x0) / n;
  k.box('plaster', x1 - x0, 0.5, 4.4, 0xa49a88, (x0 + x1) / 2, 0, 0.5);
  for (let i = 0; i <= n; i++) { const x = x0 + 0.3 + i * (w - 0.06); k.turn('plaster', [[0.34, 0.5], [0.34, 0.8], [0.2, 0.95], [0.3, 1.5], [0.2, 2.1], [0.17, 5.7], [0.28, 5.9], [0.2, 6]], 8, WOOD, x, 0, 2.1); k.box('plaster', 1.5, 0.26, 0.3, WOOD, x, 6, 2.1); }
  k.box('plaster', x1 - x0 + 0.6, 0.45, 0.4, WOOD, (x0 + x1) / 2, 6.25, 2.1); k.box('plaster', x1 - x0 + 0.8, 0.2, 4.9, 0x5c3b2a, (x0 + x1) / 2, 6.7, 0.7);
  if (fine) for (let x = x0; x < x1; x += 1.1) k.box('plaster', 0.14, 0.18, 4.7, 0x43291d, x, 6.55, 0.6);
  // the iron roof over the whole hall
  const za = 3.2, zb = -21.4, xa = -17, xb = 31.5, y = 8.5, top = 11.6, mid = (za + zb) / 2, g = new THREE.BufferGeometry(), tri = (...p) => p.flat();
  const A = [xa, 6.9, za], B = [xb, 6.9, za], Cc = [xb, y, zb], D = [xa, y, zb], E = [xa + 7, top, mid], F = [xb - 7, top, mid];
  g.setAttribute('position', new THREE.Float32BufferAttribute(tri(A, B, F, A, F, E, B, Cc, F, Cc, D, E, Cc, E, F, D, A, E), 3)); g.computeVertexNormals(); k.add('roof', g, 0x86a7b8);
  if (fine) for (let x = xa + 8; x < xb - 7; x += 1.6) { const l = Math.hypot(top - 6.9, za - mid); k.add('roof', new THREE.BoxGeometry(0.06, 0.08, l).rotateX(Math.atan2(top - 6.9, za - mid)), 0x6c8fa2, x, (top + 6.9) / 2 + 0.04, (za + mid) / 2); }
}

// ---- the square
function square(k, plan, H, fine) {
  const ground = (f, x, z) => H(...f.at(x, z)), f = plan.market;
  { const [x, z] = plan.fountain; k.own(null, H(x, z));      // the star of granite with bronze bowls
    const ring = (R, h, c, y) => k.add('roof', new THREE.CylinderGeometry(R, R, h, 8, 1, false).rotateY(Math.PI / 8), c, x, y + h / 2, z);
    ring(8.7, 0.62, 0x9b8b80, 0); ring(8.9, 0.13, 0xb3a59a, 0.62); k.add('water', new THREE.CircleGeometry(7.6, 24).rotateX(-Math.PI / 2), 0x4f7f8c, x, 0.79, z);
    for (const [a, b, s] of [[0, 0, 1], [3.6, 3.6, 0.68], [-3.6, 3.6, 0.68], [3.6, -3.6, 0.68], [-3.6, -3.6, 0.68]]) k.turn('roof', [[0.5, 0], [0.3, 0.2], [0.16, 0.6], [0.2, 0.9], [0.95, 1.3], [1, 1.42], [0.2, 1.36], [0.1, 1.8], [0.42, 2.05], [0.44, 2.12], [0.06, 2.1], [0, 2.5]].map((p) => [p[0] * s, p[1] * s]), 14, 0x6a6d5e, x + a, 0.7, z + b); }
  { const [x, z] = plan.pool; k.own(null, H(x, z)); k.add('roof', new THREE.CylinderGeometry(3.3, 3.3, 0.7, 16), 0xc9c4ba, x, 0.35, z); k.add('water', new THREE.CircleGeometry(2.9, 20).rotateX(-Math.PI / 2), 0x4f7f8c, x, 0.72, z); k.turn('plaster', [[0.3, 0], [0.2, 0.5], [0.9, 0.7], [0.95, 0.8], [0.14, 0.78], [0.12, 1.2], [0.5, 1.35], [0.52, 1.42], [0, 1.45]], 14, WHITE, x, 0.7, z); }
  for (const [x, z] of plan.mast) { k.own(null, H(x, z)); k.turn('plaster', [[0.2, 0], [0.16, 0.5], [0.1, 0.6], [0.1, 1.9]], 8, 0x2f6fb3, x, 0, z); k.turn('plaster', [[0.09, 1.9], [0.07, 9.4]], 8, WHITE, x, 0, z); for (const s of [1, -1]) { k.box('plaster', 1.5, 0.07, 0.07, WHITE, x + s * 0.75, 8.3, z, 0, s * 0.35); k.add('glow', new THREE.SphereGeometry(0.26, 10, 8).scale(1.5, 0.6, 1), 0xf3ead2, x + s * 1.5, 8.55, z); } k.add('gold', new THREE.TorusGeometry(0.34, 0.05, 5, 14), GOLD, x, 9.7, z); }
  for (const [x, z] of KIOSKS) {
    k.own(f, ground(f, x, z)); for (const a of [-1.45, 1.45]) for (const b of [-0.95, 0.95]) k.box('plaster', 0.1, 2.5, 0.1, 0x2d3a36, x + a, 0, z + b);
    k.box('plaster', 3.2, 0.9, 2.2, 0xcfd6cf, x, 0, z); k.add('roof', new THREE.ConeGeometry(2.9, 1.3, 4).rotateY(Math.PI / 4).scale(1, 1, 0.78), 0x3f9f86, x, 3.1, z);
    if (fine) for (let i = 0; i < 6; i++) k.box('plaster', 0.42, 0.35, 0.9, [0xb8452f, 0x2f5fa3, 0xe0b23c, 0x6d8f3c, 0xa33c6b, 0xe7e2d6][i], x - 1.25 + i * 0.5, 0.9, z + 0.3);
  }
  for (const [a, b] of [[-41, -14.5], [14.5, 41]]) { k.own(f, ground(f, (a + b) / 2, 11)); k.box('roof', b - a, 0.09, 3.6, 0x1f8f5f, (a + b) / 2, 3.2, 10, 0); k.box('roof', b - a, 0.4, 0.06, 0x1a7d53, (a + b) / 2, 2.8, 11.8); for (let x = a + 0.2; x <= b; x += 4.4) k.box('plaster', 0.09, 3.2, 0.09, 0x35403c, x, 0, 11.7); }
  if (fine) for (const [a, b] of [[-41, -5], [5, 41]]) for (let x = a; x <= b; x += 3) { k.own(f, ground(f, x, 20)); k.box('plaster', 0.14, 1.9, 0.14, 0x1c1f21, x, 0, 20); if (x + 3 <= b) { for (const y of [0.25, 1.6]) k.box('plaster', 3, 0.05, 0.05, 0x1c1f21, x + 1.5, y, 20); for (let d = 0.3; d < 3; d += 0.3) k.box('plaster', 0.035, 1.5, 0.035, 0x1c1f21, x + d, 0.2, 20); } }
}

// everything that stands there: { group, update(x, z) }
export function build(place, world, scene) {
  const m = materials(), plan = place.plan, H = (x, z) => world.relief.at(x, z), group = new THREE.Group(), base = (r) => r.reduce((s, p) => s + H(...p), 0) / r.length;
  m.water ||= dress(new THREE.MeshLambertMaterial({ vertexColors: true }), { gloss: 'water' });
  const yM = H(...plan.market.at(0, 6)) - 0.02, yT = base([plan.tomb.at(0, 20), plan.tomb.at(0, 0)]), yP = base(plan.prayer), yS = base(plan.school);
  const shape = (fine) => {
    const k = new Kit(m), g = new THREE.Group(), keep = (x, z, h = 0) => { const q = k.meshes(); q.userData.at = [x, z]; g.add(q); return q; };
    k.own(plan.market, yM); marketFront(k, fine); keep(...plan.market.at(0, 0));
    k.own(plan.tomb, yT); tomb(k, fine); k.own(null, yT); minaret(k, ...plan.minarets[1], false, fine);
    k.own(null, yS); house(k, plan.school, SCHOOL, fine);
    { const a = plan.school[0], b = plan.school[3], x = (a[0] + b[0]) / 2 + 7, z = (a[1] + b[1]) / 2 - 0.5; k.add('brick', new THREE.CylinderGeometry(4.6, 4.6, 4.2, 8), LEMON, x, 10.6, z); for (let i = 0; i < 8; i++) { const q = (i + 0.5) * Math.PI / 4; k.cut('mosaic', keel(1.5, 1.4, 0.8, 5), [], 0, 0xffffff, x + Math.sin(q) * 4.3, 9.6, z + Math.cos(q) * 4.3, q); }
      const d = new THREE.LatheGeometry([[3.9, 0], [4.15, 0.7], [4.25, 1.7], [3.95, 3], [3.1, 4.3], [1.7, 5.3], [0.4, 5.9], [0, 6]].map((p) => new THREE.Vector2(...p)), fine ? 32 : 16), uv = d.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 7, uv.getY(i) * 3); k.add('scales', d, 0xffffff, x, 12.7, z); k.turn('gold', [[0.12, 0], [0.2, 0.3], [0.05, 0.6], [0.03, 1.7], [0, 1.75]], 8, GOLD, x, 18.6, z); }
    k.own(null, yP); house(k, plan.prayer, PRAYER, fine); minaret(k, ...plan.minarets[0], true, fine); k.own(plan.mosque, yP); veranda(k, fine);
    keep(...plan.tomb.at(0, 0)); square(k, plan, H, fine); keep(...plan.fountain);
    return g;
  };
  const far = shape(false); group.add(far); scene.add(group);
  let near = null, inside = null, goods = null;
  const hallFloor = () => {
    const n = 12, l = 27, p = [], c = [], nn = [], at = (i, j) => { const [x, z] = plan.market.at(-24 + (48 * i) / n, -2 + ((M.back + 2) * j) / l); return [x, H(x, z) + 0.06, z]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < l; j++) { if (j < 3 && (i < 3 || i > 8)) continue; for (const [a, b] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]) { p.push(...at(i + a, j + b)); nn.push(0, 1, 0); c.push(0.6, 0.58, 0.54); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const q = new THREE.Mesh(g, m.floor); q.material.side = THREE.DoubleSide; q.receiveShadow = true; return q;
  };
  const update = (x, z) => {
    const d = Math.min(...[plan.market.at(0, 0), plan.tomb.at(0, 0), plan.fountain].map((p) => Math.hypot(p[0] - x, p[1] - z))), [u, v] = plan.market.to(x, z), hallNear = Math.abs(u) < 60 && v < 75 && v > M.deep - 20;
    if (d < 130 && !near) { near = shape(true); group.add(near); }
    if (hallNear && !inside) { inside = new THREE.Group(); const k = new Kit(m).own(plan.market, yM); hall(k); goods = new THREE.Group(); inside.add(k.meshes(), hallFloor(), goods); trade(goods, plan.market, H); group.add(inside); }
    const fine = !!near && (d < 150 || hallNear); if (near) near.visible = fine; far.visible = !fine; if (inside) { inside.visible = hallNear && v < 55; goods.visible = v < 26; }
    m.glow.emissiveIntensity = U.uGlow.value * 2.2; const dusk = 0.05 + U.uGlow.value * 0.22; for (const q of ['coffer', 'mosaic', 'panel']) m[q].emissiveIntensity = dusk;
    return hallNear;
  };
  return { group, update };
}
