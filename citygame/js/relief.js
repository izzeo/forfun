// Real heights: open elevation tiles (SRTM and others, hosted by AWS Open Data).
// Heights are in metres relative to the ground where the player starts.
import { M_LAT, M_LON } from './osm.js';

const TILE = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
export const GRID = 20, REACH = 1000;    // terrain triangles of 20 m, 1 km to every side
const N = (REACH * 2) / GRID;

// place on the global web map, in tiles
export const tileXY = (lat, lon, z) => {
  const n = 2 ** z, r = (lat * Math.PI) / 180;
  return [((lon + 180) / 360) * n, ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n];
};

// Reads the PNG itself: private modes of some browsers add noise to canvas
// pixels, and one step of the red channel is 256 metres.
export async function decodePng(buf) {
  const d = new DataView(buf), parts = [];
  let w = 0, h = 0, ch = 0;
  for (let p = 8; p < d.byteLength;) {
    const len = d.getUint32(p), type = d.getUint32(p + 4);
    if (type === 0x49484452) {
      w = d.getUint32(p + 8); h = d.getUint32(p + 12);
      ch = { 2: 3, 6: 4 }[d.getUint8(p + 17)];
      if (d.getUint8(p + 16) !== 8 || !ch || d.getUint8(p + 20)) throw new Error('unsupported png');
    } else if (type === 0x49444154) parts.push(new Uint8Array(buf, p + 8, len));
    p += len + 12;
  }
  const raw = new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const row = w * ch, px = new Uint8Array(row * h);
  if (raw.length !== (row + 1) * h) throw new Error('broken png');
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)], s = y * (row + 1) + 1, o = y * row;
    for (let i = 0; i < row; i++) {
      const a = i >= ch ? px[o + i - ch] : 0, b = y ? px[o + i - row] : 0, c = i >= ch && y ? px[o + i - row - ch] : 0;
      let add = 0;
      if (f === 1) add = a; else if (f === 2) add = b; else if (f === 3) add = (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, qa = Math.abs(q - a), qb = Math.abs(q - b), qc = Math.abs(q - c); add = qa <= qb && qa <= qc ? a : qb <= qc ? b : c; }
      px[o + i] = raw[s + i] + add;
    }
  }
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = px[i * ch] * 256 + px[i * ch + 1] + px[i * ch + 2] / 256 - 32768;
  return { w, h, data: out };
}

// loads every tile around the point and returns height(x, z) in metres above the sea
async function sampler(lat, lon, reach, z, signal) {
  const kx = M_LON * Math.cos((lat * Math.PI) / 180);
  const at = (x, zz) => tileXY(lat - zz / M_LAT, lon + x / kx, z);
  const [x0, y0] = at(-reach, -reach).map((v) => Math.floor(v - 0.01)), [x1, y1] = at(reach, reach).map((v) => Math.floor(v + 0.01));
  const tiles = new Map(), n = 2 ** z;
  const jobs = [];
  for (let i = x0; i <= x1; i++) for (let j = Math.max(0, y0); j <= Math.min(n - 1, y1); j++) {
    jobs.push(fetch(TILE(z, ((i % n) + n) % n, j), { signal }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); })
      .then(decodePng).then((t) => tiles.set(`${i},${j}`, t)));
  }
  await Promise.all(jobs);
  const px = (i, j) => {
    const t = tiles.get(`${Math.floor(i / 256)},${Math.floor(j / 256)}`);
    return t ? t.data[(((j % 256) + 256) % 256) * 256 + (((i % 256) + 256) % 256)] : 0;
  };
  return (x, zz) => {
    const [u, v] = at(x, zz).map((q) => q * 256 - 0.5), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    return (px(i, j) * (1 - a) + px(i + 1, j) * a) * (1 - b) + (px(i, j + 1) * (1 - a) + px(i + 1, j + 1) * a) * b;
  };
}

export class Relief {
  // read(x, z): raw height; without it the ground is flat
  constructor(read = null) {
    this.flat = !read;
    this.h = new Float32Array((N + 1) * (N + 1));
    this.base = 0;
    if (!read) return;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) this.h[j * (N + 1) + i] = read(i * GRID - REACH, j * GRID - REACH);
    // the radar also saw roofs and trees: soften bumps smaller than a block
    const k = [0.06, 0.12, 0.2, 0.24, 0.2, 0.12, 0.06];
    for (const step of [1, N + 1]) {
      const src = this.h.slice();
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
        const c = step === 1 ? i : j;
        let s = 0;
        k.forEach((w, q) => { s += w * src[j * (N + 1) + i + (Math.max(0, Math.min(N, c + q - 3)) - c) * step]; });
        this.h[j * (N + 1) + i] = s;
      }
    }
    this.base = this.at(0, 0);
    for (let i = 0; i < this.h.length; i++) this.h[i] -= this.base;
  }
  // exactly the drawn surface: every cell is two triangles split along x + z = const
  at(x, z) {
    if (this.flat) return 0;
    const u = Math.max(0, Math.min(N - 1e-4, (x + REACH) / GRID)), v = Math.max(0, Math.min(N - 1e-4, (z + REACH) / GRID));
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * (N + 1) + i, h = this.h;
    return a + b <= 1 ? h[o] + (h[o + 1] - h[o]) * a + (h[o + N + 1] - h[o]) * b
      : h[o + N + 2] + (h[o + N + 1] - h[o + N + 2]) * (1 - a) + (h[o + 1] - h[o + N + 2]) * (1 - b);
  }
  // cut a triangle so that each piece lies within one terrain triangle
  drape(tri) {
    if (this.flat) return [tri];
    let list = [tri];
    for (const f of [(p) => p[0], (p) => p[1], (p) => p[0] + p[1]]) {
      const next = [];
      for (let poly of list) {
        const v = poly.map(f), lo = Math.min(...v), hi = Math.max(...v);
        for (let c = (Math.floor(lo / GRID + 1e-6) + 1) * GRID; c < hi - 1e-6; c += GRID) {
          const low = [], high = [];
          for (let i = 0; i < poly.length; i++) {
            const p = poly[i], q = poly[(i + 1) % poly.length], fp = f(p) - c, fq = f(q) - c;
            if (fp <= 0) low.push(p);
            if (fp >= 0) high.push(p);
            if ((fp < 0 && fq > 0) || (fp > 0 && fq < 0)) {
              const t = fp / (fp - fq), m = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
              low.push(m); high.push(m);
            }
          }
          if (low.length > 2) next.push(low);
          poly = high;
        }
        if (poly.length > 2) next.push(poly);
      }
      list = next;
    }
    return list;
  }
}

// near ground and the mountains on the horizon; null parts simply stay flat
export async function loadRelief(lat, lon, ms = 12000) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ms);
  const quiet = (p) => p.catch((e) => { console.warn('relief:', e); return null; });
  const [near, far] = await Promise.all([quiet(sampler(lat, lon, REACH + 40, 14, ctl.signal)), quiet(sampler(lat, lon, 30000, 9, ctl.signal))]);
  clearTimeout(timer);
  return { relief: new Relief(near), far: near && far };
}
