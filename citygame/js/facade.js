// Facades by the kind of house. The look is invented, the choice follows what
// is known: purpose, height and footprint.
import * as THREE from '../vendor/three.module.min.js';
import { area } from './osm.js';
import { dress, texture, rnd } from './look.js';

// bay: metres of wall per picture, colours: walls that suit the type
export const TYPES = {
  home: { bay: 4.2, colours: [0xe8dcc3, 0xd8c3a0, 0xf0ebdf, 0xc9b08c, 0xcfd3c4, 0xbf9b7a] },
  panel: { bay: 6.4, colours: [0xd9d2c2, 0xcfc8ba, 0xe2d6bd, 0xc7cbc8, 0xdcc7a6] },
  tower: { bay: 7, colours: [0xf1ece2, 0xe6d3b3, 0xd9b592, 0xe9e4da, 0xc9a07c] },
  civic: { bay: 5, colours: [0xf3ecdc, 0xe9dfc8, 0xefe9e0, 0xdfd3bd] },
  flats: { bay: 3.2, floor: 3.2, colours: [0xc9c0b0] },      // see flats.js
  shed: { bay: 8, colours: [0xb9bdbd, 0xc9c2b2, 0xa9b2b5, 0xbfae98] },
  // high-rise and city blocks outside the lands of panel houses; floor: metres per storey
  glass: { bay: 6.4, floor: 3.9, colours: [0xa9bcc6, 0xbfc9c9, 0xc8b79d, 0x93a9b3, 0xd3d8d8, 0x8f9a9c] },
  stone: { bay: 6.2, floor: 3.6, colours: [0xe2d9c6, 0xd0c5b0, 0xe9e5db, 0xbfb3a0, 0xc9a98a, 0xb9bab6] },
  brick: { bay: 6.6, floor: 3.3, colours: [0xa8644c, 0x8f5543, 0xc2957a, 0xd6c6ac, 0xb47a5c, 0xcfcac0, 0x9a7361] },
};

// what a house is used for -> the kind of building it looks like
const USE = { health: 'hospital', school: 'school', hotel: 'hotel', culture: 'museum', worship: 'mosque', state: 'government', office: 'office', bank: 'bank', food: 'retail', shop: 'retail', pharmacy: 'retail', beauty: 'retail', auto: 'retail', sport: 'public' };
export const TINT = { health: 0xeef3f1, school: 0xf2dfa8, state: 0xe8e2d2, worship: 0xf3ede0, culture: 0xead2b4 };

// Glass, stone or brick, where a panel house would be out of place: offices and
// very tall towers anywhere, and every city block outside the former USSR.
function skyline(b) {
  const h = b.height, k = USE[b.use] || b.kind || 'yes', skin = b.skin || '', dice = (Math.abs((b.id * 2654435761) | 0) >> 7) % 10;
  if (b.faith || /^(garage|garages|shed|industrial|warehouse|hangar|service|carport|greenhouse|barn|kiosk|hut|house|detached|bungalow|farm|cabin|church|mosque|cathedral|school|hospital|museum|theatre|train_station)$/.test(b.faith ? 'church' : k) && h < 45) return null;
  const office = /^(office|commercial|hotel|bank|retail|government)$/.test(k);
  if (h > 24 && /glass|metal|steel|mirror/.test(skin)) return 'glass';
  if (b.east !== false) return (office && h > 34) || h > 100 ? (dice < 7 ? 'glass' : 'stone') : null;
  if (/brick/.test(skin) && h > 7) return 'brick';
  if (h > 110) return dice < 6 ? 'glass' : 'stone';
  if (h > 34) return office ? (dice < 5 ? 'glass' : 'stone') : dice < 2 ? 'glass' : dice < 6 ? 'stone' : 'brick';
  return h >= 9.5 ? (office && dice < 5 ? 'stone' : 'brick') : null;
}

export function facadeType(b) {
  if (b.flats) return 'flats';
  const high = skyline(b); if (high) return high;
  const h = b.height, s = Math.abs(area(b.ring)), k = (!(b.use === 'hotel' && s < 260) && USE[b.use]) || b.kind || 'yes';
  if (/^(garage|garages|shed|industrial|warehouse|hangar|service|carport|greenhouse|barn|kiosk|hut)$/.test(k) || h < 2.95) return 'shed';
  if (/^(house|detached|bungalow|farm|cabin|semidetached_house|terrace)$/.test(k)) return 'home';
  if (/^(school|university|college|hospital|government|public|civic|theatre|museum|train_station|commercial|office|retail|supermarket|hotel|mosque|church|cathedral|kindergarten|bank)$/.test(k)) return h > 32 ? 'tower' : 'civic';
  if (h > 29) return 'tower';
  if (h >= 11) return 'panel';
  if (s < 420 && h < 9.5) return 'home';
  return k === 'apartments' || k === 'residential' ? 'panel' : s > 2500 && h < 7 ? 'shed' : 'civic';
}

// Every type has two pictures: the storeys (4 bays x 4 storeys, all windows a little
// different) and the ground floor (4 bays). A second picture `info` tells the
// shader what each spot is: red - glass, green - light at night, blue - its tint.
const B = 256;

export class Painter {
  constructor(rows, k) {
    this.k = k;
    this.a = document.createElement('canvas'); this.i = document.createElement('canvas');
    this.a.width = 4 * B; this.a.height = rows * B; this.i.width = 2 * B; this.i.height = (rows * B) / 2;
    this.g = this.a.getContext('2d'); this.m = this.i.getContext('2d'); this.m.scale(0.5, 0.5);
    this.g.fillStyle = '#fff'; this.g.fillRect(0, 0, 4 * B, rows * B);
    this.m.fillStyle = '#000'; this.m.fillRect(0, 0, 4 * B, rows * B);
  }
  rect(c, x, y, w, h) { this.g.fillStyle = c; this.g.fillRect(x, y, w, h); }
  shadow(x, y, w, h, blur = 14, dy = 6) { const g = this.g; g.save(); g.shadowColor = 'rgba(30,25,20,.5)'; g.shadowBlur = blur; g.shadowOffsetY = dy; g.fillStyle = '#777'; g.fillRect(x, y, w, h); g.restore(); }
  glass(x, y, w, h, lit = rnd() < 0.42) {
    const g = this.g, t = g.createLinearGradient(x, y, x, y + h), warm = rnd();
    t.addColorStop(0, '#25323b'); t.addColorStop(1, '#4b5b64');
    g.fillStyle = t; g.fillRect(x, y, w, h);
    const cur = rnd();
    if (cur < 0.55) {      // curtains
      g.fillStyle = ['rgba(236,228,210,.62)', 'rgba(214,196,170,.55)', 'rgba(196,208,206,.5)'][(cur * 5.4) | 0];
      const s = w * (0.16 + rnd() * 0.24); g.fillRect(x, y, s, h); g.fillRect(x + w - s, y, s, h);
    }
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, y, w, h * 0.09);
    const m = this.m, l = lit ? 110 + rnd() * 145 : 0, b = warm > 0.82 ? 210 : warm * 70;
    m.fillStyle = `rgb(${cur < 0.55 ? 175 : 235},${l | 0},${b | 0})`; m.fillRect(x, y, w, h);
    if (lit) { const q = m.createLinearGradient(x, y, x, y + h); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, `rgba(150,${(l * 0.45) | 0},${b | 0},.8)`); m.fillStyle = q; m.fillRect(x, y, w, h); }
  }
  frame(x, y, w, h, n = 2, c = '#f4f2ec', lit) {
    this.shadow(x - 7, y - 7, w + 14, h + 14);
    this.rect(c, x - 7, y - 7, w + 14, h + 14);
    const s = (w - (n - 1) * 6) / n;
    lit ??= rnd() < 0.42;
    for (let i = 0; i < n; i++) this.glass(x + i * (s + 6), y, s, h, lit);
    this.rect('#a89f90', x - 12, y + h + 7, w + 24, 7);
  }
  aircon(x, y) {
    this.shadow(x, y, 52, 36, 10, 8);
    this.rect('#e4e4df', x, y, 52, 36); this.g.fillStyle = '#8f9291'; this.g.beginPath(); this.g.arc(x + 20, y + 18, 13, 0, 7); this.g.fill();
    this.g.strokeStyle = '#dcdcd8'; this.g.lineWidth = 2; for (let k = 0; k < 3; k++) { this.g.beginPath(); this.g.arc(x + 20, y + 18, 4 + k * 4, 0, 7); this.g.stroke(); }
    this.rect('#8a8a86', x + 38, y + 6, 10, 24);
  }
  // one sheet of office glass: clear, no curtains, sometimes a blind; ceiling lamps show at night
  pane(x, y, w, h, lit, shine = 255) {
    const g = this.g, t = g.createLinearGradient(x, y, x, y + h), v = rnd() * 16; t.addColorStop(0, `rgb(${58 + v | 0},${74 + v | 0},${84 + v | 0})`); t.addColorStop(1, `rgb(${82 + v | 0},${98 + v | 0},${106 + v | 0})`);
    g.fillStyle = t; g.fillRect(x, y, w, h);
    const blind = rnd() < 0.22 ? h * (0.2 + rnd() * 0.5) : 0; if (blind) { g.fillStyle = 'rgba(214,214,206,.5)'; g.fillRect(x, y, w, blind); }
    const m = this.m; m.fillStyle = `rgb(${blind ? 200 : shine},${lit ? 70 + rnd() * 40 | 0 : 0},${lit ? 90 : 0})`; m.fillRect(x, y, w, h);
    if (lit) { m.fillStyle = `rgb(${shine},190,110)`; m.fillRect(x + 3, y + h * 0.1, w - 6, h * 0.07); m.fillRect(x + 3, y + h * 0.26, w - 6, h * 0.04); }
  }
  door(x, y, w, h, c = '#5b4636') {
    this.shadow(x - 8, y - 8, w + 16, h + 8);
    this.rect('#cfc8ba', x - 8, y - 8, w + 16, h + 8); this.rect(c, x, y, w, h);
    this.rect('rgba(0,0,0,.25)', x + w / 2 - 1, y, 2, h); this.glass(x + 8, y + 12, w / 2 - 14, h * 0.32, true); this.glass(x + w / 2 + 6, y + 12, w / 2 - 14, h * 0.32, true);
    this.rect('#d8c48a', x + w / 2 + 4, y + h * 0.55, 4, 12);
  }
  // a canopy with a lamp above the entrance
  porch(x, y, w) { this.shadow(x, y, w, 16, 16, 12); this.rect('#8d8a85', x, y, w, 16); this.m.fillStyle = 'rgb(0,230,40)'; this.m.fillRect(x + w / 2 - 9, y + 17, 18, 7); }
  shop(x, c) {
    this.rect('#4a4d50', x + 8, 62, B - 16, B - 62);
    this.glass(x + 16, 72, 130, 158, true); this.glass(x + 156, 72, 78, 176, true);
    this.rect('#33373a', x + 192, 72, 5, 176); this.rect('#d6d8d8', x + 184, 150, 4, 34);
    for (let k = 0; k < 7; k++) this.rect(['#c8553d', '#e0b04a', '#4f7f6b', '#d9d4c5'][(rnd() * 4) | 0], x + 24 + k * 17, 176 + rnd() * 18, 11, 48);
    this.shadow(x + 4, 14, B - 8, 44, 12, 8); this.rect(c, x + 4, 14, B - 8, 44);
    this.m.fillStyle = 'rgb(0,95,120)'; this.m.fillRect(x + 4, 14, B - 8, 44);
  }
}

const UPPER = {
  home(p, x, y) {
    p.frame(x + 78, y + 72, 100, 98, 2);
    p.rect('#e6e0d2', x + 62, y + 50, 132, 9);
  },
  panel(p, x, y, i) {
    p.rect('#a8a398', x, y, B, 4); p.rect('#a8a398', x, y, 4, B); p.rect('#a8a398', x + 126, y, 4, B);
    p.frame(x + 28, y + 66, 72, 104, 2);
    if (rnd() < 0.3) p.aircon(x + 34, y + 194);
    p.shadow(x + 140, y + 140, 106, 98, 18, 10);
    const open = rnd() < 0.3;
    if (open) { p.rect('#6d675e', x + 142, y + 46, 102, 100); p.frame(x + 156, y + 58, 40, 88, 1); for (let k = 0; k < 4; k++) p.rect(['#c65b4a', '#e9e6df', '#4d7ea0', '#d8b45a'][(rnd() * 4) | 0], x + 200 + k * 11, y + 62, 9, 26 + rnd() * 16); }
    else { p.rect('#efeee9', x + 142, y + 46, 102, 100); const l = rnd() < 0.4; for (let k = 0; k < 3; k++) p.glass(x + 147 + k * 32, y + 52, 28, 88, l); }
    p.rect(['#cfc7b4', '#b9c2bd', '#cdb49a', '#c9c9c4'][(i * 7 + (rnd() * 2 | 0)) % 4], x + 142, y + 146, 102, 90);
    p.g.fillStyle = 'rgba(0,0,0,.13)'; for (let k = 0; k < 8; k++) p.g.fillRect(x + 148 + k * 12, y + 150, 3, 82);
    p.rect('#7f7b73', x + 138, y + 236, 110, 9);
  },
  tower(p, x, y) {
    p.rect('#cdc7ba', x, y + 242, B, 14); p.rect('rgba(0,0,0,.18)', x, y, B, 6);
    p.frame(x + 20, y + 42, 78, 170, 2, '#4d5154');
    if (rnd() < 0.25) p.aircon(x + 34, y + 218);
    p.shadow(x + 126, y + 4, 110, 240, 16, 4); p.rect('#dedbd3', x + 124, y, 116, B);
    const l = rnd() < 0.45; for (let k = 0; k < 3; k++) p.glass(x + 131 + k * 35, y + 24, 31, 150, l);
    p.g.fillStyle = 'rgba(120,140,145,.75)'; p.g.fillRect(x + 131, y + 180, 101, 52); p.rect('#bdb8ac', x + 122, y + 238, 120, 18);
  },
  civic(p, x, y) {
    p.rect('#e4decf', x, y, 26, B); p.rect('rgba(0,0,0,.14)', x + 26, y, 6, B); p.rect('#e4decf', x + 230, y, 26, B); p.rect('rgba(0,0,0,.06)', x + 224, y, 6, B);
    p.rect('#d3cbb9', x, y + 238, B, 18); p.rect('rgba(0,0,0,.16)', x, y, B, 6);
    p.frame(x + 66, y + 48, 124, 150, 3);
    p.rect('#e9e3d5', x + 52, y + 24, 152, 12);
  },
  shed(p, x, y) {
    p.g.fillStyle = 'rgba(0,0,0,.10)'; for (let i = 0; i < 16; i++) p.g.fillRect(x + i * 16, y, 5, B);
    p.g.fillStyle = 'rgba(255,255,255,.25)'; for (let i = 0; i < 16; i++) p.g.fillRect(x + i * 16 + 6, y, 3, B);
    p.frame(x + 66, y + 40, 124, 38, 4, '#8b9194');
  },
};
// three kinds for big cities
Object.assign(UPPER, {
  glass(p, x, y) {
    const lit = rnd() < 0.45;
    for (let k = 0; k < 4; k++) { p.pane(x + k * 64, y, 64, 196, lit && rnd() < 0.85); p.pane(x + k * 64, y + 196, 64, 60, false, 190); p.rect('rgba(20,28,32,.45)', x + k * 64, y + 196, 64, 60); }
    p.rect('#c9cfd0', x, y + 194, B, 5); p.rect('rgba(0,0,0,.4)', x, y + 199, B, 4);
    for (let k = 0; k < 4; k++) { const w = k ? 5 : 11; p.rect('#d5dadb', x + k * 64 - (k ? 2 : 0), y, w, B); p.rect('rgba(0,0,0,.35)', x + k * 64 - (k ? 2 : 0) + w, y, 4, B); p.m.fillStyle = '#300'; p.m.fillRect(x + k * 64, y, w, B); }
  },
  stone(p, x, y) {
    for (const o of [42, 150]) {
      p.shadow(x + o - 2, y, 68, B, 12, 0); p.rect('#8d8a83', x + o - 2, y, 68, B);      // windows lie deep between piers that run to the top
      p.rect('#6d6a64', x + o - 2, y, 8, B); p.rect('#a9a59b', x + o + 4, y + 206, 56, 42); p.rect('rgba(0,0,0,.3)', x + o + 4, y + 244, 62, 6);
      p.rect('#3d4143', x + o + 4, y + 20, 60, 178); const lit = rnd() < 0.42;
      p.pane(x + o + 8, y + 24, 52, 82, lit); p.pane(x + o + 8, y + 111, 52, 83, lit);
    }
    p.rect('rgba(255,255,255,.35)', x + 108, y, 5, B); p.rect('rgba(0,0,0,.10)', x + 128, y, 3, B); p.rect('rgba(0,0,0,.10)', x, y, 3, B);
  },
  brick(p, x, y) {
    for (const o of [22, 102, 182]) {
      p.shadow(x + o - 4, y + 44, 60, 146, 10, 4); p.rect('#e7e2d6', x + o - 4, y + 44, 60, 146);
      const lit = rnd() < 0.42; p.glass(x + o + 1, y + 49, 50, 64, lit); p.glass(x + o + 1, y + 118, 50, 67, lit);
      p.rect('#dcd5c6', x + o - 9, y + 26, 70, 17); p.rect('#cfc8b9', x + o - 9, y + 190, 70, 10); p.rect('rgba(0,0,0,.28)', x + o - 9, y + 200, 70, 5);
      if (rnd() < 0.14) { p.shadow(x + o + 4, y + 152, 44, 32, 8, 8); p.rect('#cfd0cc', x + o + 4, y + 152, 44, 32); for (let k = 0; k < 5; k++) p.rect('#8e9190', x + o + 7, y + 157 + k * 5, 38, 2); }
    }
  },
});
const LOWER = {
  glass(p, i) {
    const x = i * B; p.rect('#6d7375', x, 0, B, B); p.rect('#d5dadb', x, 0, B, 26);
    for (let k = 0; k < 3; k++) p.pane(x + 10 + k * 82, 34, 76, 214, true);
    if (i === 1) { p.shadow(x + 76, 52, 104, 12, 14, 12); p.rect('#c3c8c9', x + 76, 52, 104, 12); p.rect('#2b2f31', x + 126, 64, 4, 190); p.rect('#d9dddd', x + 116, 140, 3, 44); p.rect('#d9dddd', x + 137, 140, 3, 44); }
    p.rect('#4b4f50', x, 0, 10, B);
  },
  stone(p, i) {
    const x = i * B; p.rect('#d9d4c8', x, 0, B, B); p.rect('rgba(0,0,0,.25)', x, 30, B, 7); for (let k = 1; k < 5; k++) p.rect('rgba(0,0,0,.10)', x, 30 + k * 45, B, 3);
    if (i === 2) { p.door(x + 76, 66, 104, 190, '#54483a'); p.porch(x + 48, 40, 160); } else { p.shadow(x + 34, 56, 188, 176); p.rect('#33383a', x + 34, 56, 188, 176); for (let k = 0; k < 3; k++) p.pane(x + 40 + k * 60, 62, 56, 164, true); }
  },
  brick(p, i) {
    const x = i * B; p.rect('#cfc8b9', x, 0, B, 14); p.rect('rgba(0,0,0,.3)', x, 14, B, 6);
    if (i % 3 === 1) { p.door(x + 86, 64, 84, 192, ['#3d4b43', '#4f2f29'][i >> 2]); p.porch(x + 64, 42, 128); } else { p.shadow(x + 20, 52, 216, 160); p.rect('#e7e2d6', x + 20, 52, 216, 160); for (let k = 0; k < 3; k++) p.glass(x + 27 + k * 69, 60, 63, 144, k < 2); }
  },
  home(p, i) { if (i === 1) { p.door(i * B + 88, 58, 80, 198, '#6b4a34'); p.porch(i * B + 62, 34, 132); } else UPPER.home(p, i * B, 0); },
  panel(p, i) {
    p.rect('#a8a398', i * B, 0, B, 4); p.rect('#a8a398', i * B, 0, 4, B); p.rect('#a8a398', i * B + 126, 0, 4, B);
    p.frame(i * B + 28, 60, 72, 100, 2);
    if (i === 2) { p.door(i * B + 146, 66, 92, 190, '#59616a'); p.porch(i * B + 132, 40, 120); } else p.frame(i * B + 150, 60, 80, 100, 2);
    p.g.strokeStyle = 'rgba(60,60,60,.8)'; p.g.lineWidth = 3; for (let k = 0; k < 6; k++) { p.g.beginPath(); p.g.moveTo(i * B + 30 + k * 14, 60); p.g.lineTo(i * B + 30 + k * 14, 160); p.g.stroke(); }
  },
  tower(p, i) { p.rect('#77736c', i * B, 0, B, B); if (i === 1) { p.door(i * B + 70, 60, 116, 196, '#3a4046'); p.porch(i * B + 40, 32, 176); } else p.frame(i * B + 40, 50, 176, 150, 4, '#3f4346', rnd() < 0.7); },
  civic(p, i) { if (i === 2) { p.rect('#e4decf', i * B, 0, 26, B); p.door(i * B + 74, 62, 108, 194, '#6a4b35'); p.porch(i * B + 44, 32, 168); } else UPPER.civic(p, i * B, 0); },
  shed(p, i) { UPPER.shed(p, i * B, 0); if (i % 2) { p.shadow(i * B + 34, 60, 188, 196); p.rect('#8f979b', i * B + 34, 60, 188, 196); p.g.fillStyle = 'rgba(0,0,0,.2)'; for (let k = 0; k < 12; k++) p.g.fillRect(i * B + 34, 66 + k * 16, 188, 3); } },
  shop(p, i) { p.shop(i * B, ['#9c3b30', '#2f6656', '#2b4f77', '#b07a2a'][i]); },
};

// the surface between the windows, metres per picture
const WALL = { home: { detail: 'plaster', size: 2.6, strength: 0.9, bump: 0.7 }, panel: { detail: 'concrete', size: 3.1, strength: 0.9, bump: 0.7 }, tower: { detail: 'plaster', size: 3.4, strength: 0.7, bump: 0.5 }, civic: { detail: 'plaster', size: 3, strength: 0.9, bump: 0.7 }, shed: { detail: 'brick', size: 2.2, strength: 0.9, bump: 0.8 }, glass: { detail: 'plaster', size: 4, strength: 0.15, bump: 0.1 }, stone: { detail: 'concrete', size: 3.6, strength: 0.7, bump: 0.5 }, brick: { detail: 'brick', size: 2.2, strength: 1, bump: 0.8 }, shop: { detail: 'plaster', size: 3, strength: 0.8, bump: 0.5 } };

// { home: material, home0: its ground floor, ..., shop: shops on the ground floor, wall: bare plaster }
export function facadeMaterials() {
  const out = {};
  const make = (name, rows, paint) => {
    const p = new Painter(rows);
    paint(p);
    const map = texture(p.a), info = texture(p.i, false);
    out[name] = dress(new THREE.MeshLambertMaterial({ vertexColors: true, map }), { gloss: 'glass', info, ...WALL[name.replace('0', '')] });
  };
  for (const [name, f] of Object.entries(UPPER)) make(name, 4, (p) => { for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) f(p, i * B, j * B, j * 4 + i); });
  for (const [name, f] of Object.entries(LOWER)) make(name === 'shop' ? name : name + '0', 1, (p) => { for (let i = 0; i < 4; i++) f(p, i); });
  return out;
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
