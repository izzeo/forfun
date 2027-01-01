// Time of day and picture quality as plain numbers, no graphics here.
const RAD = Math.PI / 180;

// where the sun really is: height above the horizon and compass direction, degrees
export function sunAt(lat, lon, date = new Date()) {
  const d = date.getTime() / 86400000 - 10957.5;                       // days since noon of 1 Jan 2000
  const g = (357.529 + 0.98560028 * d) * RAD, l = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, e = 23.439 * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l));
  const h = (280.46062 + 360.98564737 * d + lon) * RAD - ra, f = lat * RAD;
  const alt = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(h));
  const az = Math.atan2(-Math.sin(h) * Math.cos(dec), Math.sin(dec) * Math.cos(f) - Math.cos(dec) * Math.cos(h) * Math.sin(f));
  return { alt: alt / RAD, az: (az / RAD + 360) % 360 };
}

export const TIMES = [['Сейчас', null], ['Утро', { alt: 9, az: 110 }], ['День', { alt: 48, az: 200 }], ['Вечер', { alt: 14, az: 238 }], ['Закат', { alt: 3.5, az: 245 }], ['Ночь', { alt: -20, az: 300 }]];

// sun height -> colours (0..1, as seen on screen) and strength of the light
const KEYS = [
  { alt: -14, mist: 0.0015, top: [0.035, 0.06, 0.15], hor: [0.13, 0.19, 0.32], sun: [0.7, 0.78, 1], power: 0.75, sky: [0.5, 0.56, 0.76], ground: [0.36, 0.35, 0.38], fill: 1.9, glow: 1, stars: 1 },
  { alt: -5, mist: 0.002, top: [0.09, 0.15, 0.32], hor: [0.52, 0.4, 0.44], sun: [0.75, 0.75, 1], power: 0.5, sky: [0.55, 0.58, 0.8], ground: [0.4, 0.36, 0.34], fill: 1.4, glow: 1, stars: 0.35 },
  { alt: 2, mist: 0.0032, top: [0.24, 0.42, 0.68], hor: [0.98, 0.72, 0.5], sun: [1, 0.6, 0.32], power: 2.4, sky: [0.75, 0.78, 0.95], ground: [0.6, 0.5, 0.42], fill: 1.5, glow: 0.65, stars: 0 },
  { alt: 14, mist: 0.0022, top: [0.33, 0.49, 0.72], hor: [0.95, 0.8, 0.6], sun: [1, 0.74, 0.44], power: 3.9, sky: [0.78, 0.8, 0.95], ground: [0.68, 0.56, 0.44], fill: 1.35, glow: 0.12, stars: 0 },
  { alt: 26, mist: 0.0012, top: [0.25, 0.52, 0.83], hor: [0.85, 0.88, 0.86], sun: [1, 0.88, 0.7], power: 3.4, sky: [0.8, 0.9, 1], ground: [0.68, 0.62, 0.52], fill: 1.5, glow: 0, stars: 0 },
  { alt: 35, mist: 0.0006, top: [0.2, 0.49, 0.84], hor: [0.77, 0.88, 0.95], sun: [1, 0.94, 0.82], power: 3.3, sky: [0.82, 0.92, 1], ground: [0.68, 0.63, 0.53], fill: 1.55, glow: 0, stars: 0 },
];
export function moodAt(alt) {
  let i = 0;
  while (i < KEYS.length - 2 && alt > KEYS[i + 1].alt) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = Math.max(0, Math.min(1, (alt - a.alt) / (b.alt - a.alt)));
  const mix = (x, y) => (Array.isArray(x) ? x.map((v, k) => v + (y[k] - v) * t) : x + (y - x) * t);
  return Object.fromEntries(Object.keys(a).map((k) => [k, mix(a[k], b[k])]));
}

// Keeps the game smooth: steps the picture down while the phone is late, and goes
// back when a step did not help (a phone in low power mode shows 30 frames anyway).
export class Quality {
  constructor(levels) { this.levels = levels; this.level = 0; this.t = 0; this.n = 0; this.before = 0; this.rest = 2; this.capped = false; }
  // returns true when the level has changed
  frame(dt) {
    if (this.rest > 0) { this.rest -= dt; return false; }
    this.t += dt; this.n++;
    if (this.t < 2) return false;
    const mean = this.t / this.n;
    this.t = this.n = 0;
    if (this.before) {
      const helped = mean < this.before * 0.93;
      const cap = !helped && Math.abs(mean - 1 / 30) < 0.0015;
      this.before = 0;
      if (cap) { this.level--; this.capped = true; this.rest = 1; return true; }
    }
    if (mean < (this.capped ? 1 / 27 : 1 / 42) || this.level >= this.levels - 1) return false;
    this.before = mean; this.level++; this.rest = 1;
    return true;
  }
}
