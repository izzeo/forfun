// What satellites and the neural networks trained on them know about the place.
// All of it is open data on AWS, read straight from the browser in small pieces:
//  - houses with estimated heights: GlobalBuildingAtlas LoD1 (TU Munich)
//  - tree heights, 1.2 m per pixel: Canopy Height Map v2 (Meta)
//  - colours of roofs and ground, 10 m per pixel: Sentinel-2 mosaics (Copernicus)
import { M_LAT, M_LON, HALF, MARGIN, area, inRing, cleanRing, projector } from './osm.js';
import { tileXY } from './relief.js';

const ROOT = 'https://s3.us-west-2.amazonaws.com/us-west-2.opendata.source.coop/tge-labs/';
const SPAN = HALF + MARGIN;
const RAD = Math.PI / 180;

const inflate = async (buf) => (await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());

async function bytes(url, from, to, signal) {
  const r = await fetch(url, { headers: { Range: `bytes=${from}-${to - 1}` }, signal });
  if (r.status !== 206) throw new Error(`HTTP ${r.status}`);
  return r.arrayBuffer();
}

// ------------------------------------------------------------------ raster
// A small reader of cloud-optimised GeoTIFF: one band, deflate, tiled.
export async function openCog(url, signal, get = bytes) {
  const head = await get(url, 0, 65536, signal), d = new DataView(head);
  const le = d.getUint16(0) === 0x4949, u16 = (o) => d.getUint16(o, le), u32 = (o) => d.getUint32(o, le);
  if (u16(2) !== 42) throw new Error('unsupported tiff');
  const tags = {}, at = u32(4), size = { 3: 2, 4: 4, 12: 8 };
  for (let i = 0; i < u16(at); i++) {
    const p = at + 2 + i * 12, type = u16(p + 2), n = u32(p + 4), w = size[type];
    if (!w) continue;
    const o = n * w > 4 ? u32(p + 8) : p + 8;
    if (o + n * w > head.byteLength) throw new Error('long tiff header');
    tags[u16(p)] = Array.from({ length: n }, (_, k) => (w === 2 ? u16(o + k * 2) : w === 4 ? u32(o + k * 4) : d.getFloat64(o + k * 8, le)));
  }
  const one = (t, def) => tags[t]?.[0] ?? def;
  const T = one(322), bits = one(258), pred = one(317, 1), W = one(256), H = one(257);
  if (one(259) !== 8 || one(277, 1) !== 1 || T !== one(323) || ![8, 16].includes(bits) || pred > 2) throw new Error('unsupported tiff layout');
  const [sx, sy] = tags[33550], tie = tags[33922], across = Math.ceil(W / T);
  return {
    // map coordinates -> pixel
    px: (x, y) => [(x - tie[3]) / sx + tie[0], (tie[4] - y) / sy + tie[1]],
    async read(x0, y0, x1, y1, empty) {
      x0 = Math.floor(x0); y0 = Math.floor(y0); x1 = Math.ceil(x1); y1 = Math.ceil(y1);
      const w = x1 - x0, h = y1 - y0, data = new Float32Array(w * h).fill(empty), jobs = [];
      for (let j = Math.max(0, Math.floor(y0 / T)); j * T < Math.min(H, y1); j++) for (let i = Math.max(0, Math.floor(x0 / T)); i * T < Math.min(W, x1); i++) {
        const k = j * across + i, off = tags[324][k], len = tags[325][k];
        if (!len) continue;
        jobs.push(get(url, off, off + len, signal).then(inflate).then((buf) => {
          const v = bits === 8 ? new Uint8Array(buf) : new Int16Array(buf);
          if (pred === 2) for (let r = 0; r < T; r++) for (let c = 1; c < T; c++) v[r * T + c] += v[r * T + c - 1];
          for (let r = Math.max(0, y0 - j * T); r < Math.min(T, y1 - j * T); r++) for (let c = Math.max(0, x0 - i * T); c < Math.min(T, x1 - i * T); c++) {
            data[(j * T + r - y0) * w + (i * T + c - x0)] = v[r * T + c];
          }
        }));
      }
      await Promise.all(jobs);
      const nearest = (x, y) => { const c = Math.floor(x) - x0, r = Math.floor(y) - y0; return c < 0 || r < 0 || c >= w || r >= h ? empty : data[r * w + c]; };
      return { nearest };
    },
  };
}

// ------------------------------------------------------------------ trees
export const quadkey = (x, y, z) => { let s = ''; for (let i = z - 1; i >= 0; i--) s += ((x >> i) & 1) + 2 * ((y >> i) & 1); return s; };

// one tree per cell of 8 m, on the tallest spot of the crown map: [x, z, height]
export function plantTrees(canopy, cell = 8) {
  const out = [];
  for (let z = -SPAN; z < SPAN; z += cell) for (let x = -SPAN; x < SPAN; x += cell) {
    let h = 0, bx = 0, bz = 0, n = 0;
    for (let b = 0.6; b < cell; b += 1.2) for (let a = 0.6; a < cell; a += 1.2) {
      const v = canopy(x + a, z + b);
      if (v >= 3) n++;
      if (v > h) { h = v; bx = x + a; bz = z + b; }
    }
    if (h >= 3 && n >= 4) out.push([bx, bz, h]);
  }
  return out;
}

async function trees(lat, lon, signal) {
  const Z = 10, R = 6378137, k = 1 / Math.cos(lat * RAD), n = 2 ** Z;
  const X = lon * RAD * R, Y = Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2)) * R, half = SPAN * k;
  const [cx, cy] = tileXY(lat, lon, Z), d = half / ((2 * Math.PI * R) / n), parts = [];
  for (let i = Math.floor(cx - d); i <= Math.floor(cx + d); i++) for (let j = Math.floor(cy - d); j <= Math.floor(cy + d); j++) {
    parts.push((async () => {
      const cog = await openCog(`${ROOT}meta-chm-v2/chm/${quadkey(i, j, Z)}.tif`, signal);
      const [a, b] = cog.px(X - half, Y + half), [c, e] = cog.px(X + half, Y - half);
      const img = await cog.read(a, b, c, e, 255);
      return (x, z) => img.nearest(...cog.px(X + x * k, Y - z * k));
    })());
  }
  const ok = (await Promise.allSettled(parts)).filter((r) => r.status === 'fulfilled').map((r) => r.value);
  if (!ok.length) throw new Error('no canopy map');
  return plantTrees((x, z) => { for (const f of ok) { const v = f(x, z); if (v !== 255) return v; } return 0; });
}

// ------------------------------------------------------------------ colours
export function utm(lat, lon) {
  const zone = Math.floor((lon + 180) / 6) + 1, e2 = 0.00669438, ep = e2 / (1 - e2), a = 6378137;
  const f = lat * RAD, l = (lon - (zone * 6 - 183)) * RAD, s = Math.sin(f), c = Math.cos(f);
  const N = a / Math.sqrt(1 - e2 * s * s), T = Math.tan(f) ** 2, C = ep * c * c, A = c * l;
  const M = a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * f - ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * f)
    + ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * f) - ((35 * e2 ** 3) / 3072) * Math.sin(6 * f));
  const E = 0.9996 * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * ep) * A ** 5) / 120) + 500000;
  const Y = 0.9996 * (M + N * Math.tan(f) * (A * A / 2 + ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * ep) * A ** 6) / 720));
  return { zone, E, N: lat < 0 ? Y + 1e7 : Y };
}
export function mgrs(lat, lon) {
  const { zone, E, N } = utm(lat, lon);
  return String(zone).padStart(2, '0') + 'CDEFGHJKLMNPQRSTUVWXX'[Math.floor((lat + 80) / 8)]
    + ['ABCDEFGH', 'JKLMNPQR', 'STUVWXYZ'][(zone - 1) % 3][Math.floor(E / 1e5) - 1]
    + 'ABCDEFGHJKLMNPQRSTUV'[(Math.floor(N / 1e5) + (zone % 2 ? 0 : 5)) % 20];
}

export const SHOT = 112;      // the colour picture is SHOT x SHOT pixels of 10 m, north up
async function colours(lat, lon, signal) {
  const at = `${ROOT}sentinel-2-quarterly-cloudless-mosaics/2025/Q3/${mgrs(lat, lon)}_0_0/`, kx = M_LON * Math.cos(lat * RAD), zone = utm(lat, lon).zone;
  const bands = await Promise.all(['B04', 'B03', 'B02'].map(async (b) => {
    const cog = await openCog(`${at}${b}.tif`, signal), c = utm(lat, lon), [px, py] = cog.px(c.E, c.N), r = SPAN / 10 + 6;
    return { cog, img: await cog.read(px - r, py - r, px + r, py + r, -32768) };
  }));
  const out = new Uint8Array(SHOT * SHOT * 3);
  for (let j = 0; j < SHOT; j++) for (let i = 0; i < SHOT; i++) {
    const x = ((i + 0.5) / SHOT) * 2 * SPAN - SPAN, z = ((j + 0.5) / SHOT) * 2 * SPAN - SPAN, p = utm(lat - z / M_LAT, lon + x / kx);
    if (p.zone !== zone) throw new Error('zone border');
    bands.forEach(({ cog, img }, k) => {
      const v = img.nearest(...cog.px(p.E, p.N));
      if (v < -30000) throw new Error('no colour here');
      out[(j * SHOT + i) * 3 + k] = Math.round(255 * Math.sqrt(Math.max(0, Math.min(1, v / 3400))));
    });
  }
  return out;
}

// mean colour under a house, 0..255
export function roofColour(shot, b) {
  const xs = b.ring.map((p) => p[0]), zs = b.ring.map((p) => p[1]), sum = [0, 0, 0];
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  let n = 0;
  const add = (x, z) => {
    const i = Math.floor(((x + SPAN) / (2 * SPAN)) * SHOT), j = Math.floor(((z + SPAN) / (2 * SPAN)) * SHOT);
    if (i < 0 || j < 0 || i >= SHOT || j >= SHOT) return;
    for (let k = 0; k < 3; k++) sum[k] += shot[(j * SHOT + i) * 3 + k];
    n++;
  };
  const s = Math.max(4, Math.max(x1 - x0, z1 - z0) / 12);
  for (let x = x0 + s / 2; x < x1; x += s) for (let z = z0 + s / 2; z < z1; z += s) if (inRing(x, z, b.ring)) add(x, z);
  if (!n) add((x0 + x1) / 2, (z0 + z1) / 2);
  return n ? sum.map((v) => v / n) : null;
}

// ------------------------------------------------------------------ houses
export function gbaFile(lat, lon) {
  const w = Math.floor(lon / 5) * 5, n = Math.floor(lat / 5) * 5 + 5;
  const ew = (v) => (v < 0 ? 'w' : 'e') + String(Math.abs(v)).padStart(3, '0'), ns = (v) => (v < 0 ? 's' : 'n') + String(Math.abs(v)).padStart(2, '0');
  return `${ew(w)}_${ns(n)}_${ew(w + 5)}_${ns(n - 5)}.parquet`;
}

async function houses(lat, lon, signal) {
  const { parquetReadObjects, parquetMetadataAsync, decompress } = await import('../vendor/parquet.min.js');
  const url = `${ROOT}globalbuildingatlas-lod1/${gbaFile(lat, lon)}`;
  const tail = await fetch(url, { headers: { Range: 'bytes=0-3' }, signal });
  const byteLength = +(tail.headers.get('Content-Range') || '').split('/')[1];
  if (!byteLength) throw new Error('no size');
  const file = { byteLength, slice: (a, b = byteLength) => bytes(url, a, b, signal) };
  const metadata = await parquetMetadataAsync(file, { initialFetchSize: 1 << 20 });
  const dy = SPAN / M_LAT, dx = SPAN / (M_LON * Math.cos(lat * RAD)), P = projector(lat, lon);
  // whole groups of rows are skipped by the bounds written in the file
  const names = metadata.row_groups[0].columns.map((c) => c.meta_data.path_in_schema.join('.'));
  const stat = (g, name) => g.columns[names.indexOf(name)].meta_data.statistics;
  const rows = [];
  let start = 0;
  const jobs = [];
  for (const g of metadata.row_groups) {
    const end = start + Number(g.num_rows);
    if (stat(g, 'bbox.xmin').min_value < lon + dx && stat(g, 'bbox.xmax').max_value > lon - dx && stat(g, 'bbox.ymin').min_value < lat + dy && stat(g, 'bbox.ymax').max_value > lat - dy) {
      jobs.push(parquetReadObjects({ file, metadata, rowStart: start, rowEnd: end, columns: ['source', 'id', 'height', 'geometry'],
        compressors: { ZSTD: (input, size) => decompress(input, new Uint8Array(size)) } }).then((r) => { for (const q of r) rows.push(q); }));
    }
    start = end;
  }
  await Promise.all(jobs);
  const out = [];
  for (const r of rows) {
    const g = r.geometry, ring = g?.type === 'Polygon' ? g.coordinates[0] : g?.type === 'MultiPolygon' ? g.coordinates[0][0] : null;
    if (!ring || Math.abs(ring[0][0] - lon) > dx || Math.abs(ring[0][1] - lat) > dy) continue;
    out.push({ osm: r.source === 'osm' ? +r.id : null, h: Math.round((r.height || 0) * 10) / 10, ring: ring.map(([x, y]) => P({ lon: x, lat: y }).map((v) => Math.round(v * 10) / 10)) });
  }
  return out;
}

// Heights for houses whose height is not on the map, and houses missing from it.
// The map wins every argument: it is drawn by people and usually newer.
export function mergeHouses(city, list) {
  const known = new Map(city.buildings.map((b) => [b.id, b]));
  const box = (r) => { const x = r.map((p) => p[0]), z = r.map((p) => p[1]); return [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)]; };
  const mid = (q) => [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2];
  const taken = city.buildings.map((b) => ({ ring: b.ring, q: box(b.ring) }));
  const stats = { heights: 0, added: 0 };
  const drive = city.roads.filter((r) => r.drive);
  const onRoad = (x, z) => drive.some((r) => r.pts.some((p, i) => {
    if (!i) return false;
    const [ax, az] = r.pts[i - 1], ex = p[0] - ax, ez = p[1] - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
    return Math.hypot(x - ax - ex * t, z - az - ez * t) < r.width / 2 + 1;
  }));
  const wet = city.areas.filter((a) => a.kind === 'water' && a.ring);
  for (const it of list) {
    if (it.osm) {
      const b = known.get(it.osm);
      if (b?.guessed && it.h > 1 && !/^(garage|garages|shed|kiosk|hut|carport|greenhouse)$/.test(b.kind)) { b.height = Math.max(3, it.h); b.guessed = false; stats.heights++; }
      continue;    // an OSM house that is gone from the fresh map was demolished
    }
    const ring = cleanRing(it.ring, true);
    if (!ring || area(ring) < 14) continue;
    const q = box(ring), [x, z] = mid(q);
    const hit = taken.some((t) => {
      if (t.q[0] > q[2] || t.q[2] < q[0] || t.q[1] > q[3] || t.q[3] < q[1]) return false;
      const [tx, tz] = mid(t.q);
      return inRing(x, z, t.ring) || inRing(tx, tz, ring) || ring.some((p) => inRing(p[0], p[1], t.ring)) || t.ring.some((p) => inRing(p[0], p[1], ring));
    });
    if (hit || wet.some((a) => inRing(x, z, a.ring)) || onRoad(x, z) || ring.some((p) => onRoad(p[0], p[1]))) continue;
    taken.push({ ring, q });
    city.buildings.push({ id: Math.abs(Math.round(x * 131 + z * 7177)) + 1, ring, holes: [], height: Math.max(3, it.h || 4), kind: 'yes', color: null, found: true });
    stats.added++;
  }
  return stats;
}

// everything at once; each part may fail on its own and is then null
export async function loadSat(lat, lon, ms = 15000) {
  const key = `/sat-cache/${lat.toFixed(4)},${lon.toFixed(4)}`;
  let store = null;
  try {
    store = await caches.open('citygame-sat-v1');
    const hit = await store.match(key);
    if (hit) { const j = await hit.json(); return { ...j, shot: j.shot && Uint8Array.from(j.shot) }; }
  } catch { /* no cache in private mode */ }
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ms);
  const quiet = (name, p) => p.catch((e) => { console.warn(`${name}:`, e); return null; });
  const [h, t, shot] = await Promise.all([quiet('houses', houses(lat, lon, ctl.signal)), quiet('trees', trees(lat, lon, ctl.signal)), quiet('colours', colours(lat, lon, ctl.signal))]);
  clearTimeout(timer);
  const res = { houses: h, trees: t, shot };
  if (h && t && shot) try { await store?.put(key, new Response(JSON.stringify({ ...res, shot: [...shot] }))); } catch { /* storage is full */ }
  return res;
}
