// Places and house numbers collected by local people (data/, cut by tools/places/pack.py).
// The phone loads only the squares it stands on; outside the covered cities nothing but the index.
import { HALF, M_LAT, projector, inRing } from './osm.js';
import { closest } from './world.js';

const STEP = 2000, BASE = new URL('../data/sogd/', import.meta.url);      // squares of 0.02 degrees

// names of the squares around a point
export function squares(lat, lon, half = HALF + 30) {
  const dLat = half / M_LAT, dLon = dLat / Math.cos((lat * Math.PI) / 180), at = (v) => Math.floor((v * 1e5) / STEP), out = [];
  for (let i = at(lat - dLat); i <= at(lat + dLat); i++) for (let j = at(lon - dLon); j <= at(lon + dLon); j++) out.push(`${i}_${j}`);
  return out;
}

// one square -> { places, homes } in metres from the start
export function unpack(name, t, P) {
  const [i, j] = name.split('_').map(Number), at = (a, o) => P({ lat: (i * STEP + a) / 1e5, lon: (j * STEP + o) / 1e5 });
  return {
    places: t.p.map(([group, label, name, a, o]) => { const [x, z] = at(a, o); return { group, label, name, local: name, x, z, house: null, ring: null, own: true }; }),
    homes: t.a.map(([s, number, a, o]) => { const [x, z] = at(a, o); return { street: t.s[s], number, x, z }; }),
  };
}

// never throws: without this data the game is as it was
export async function loadLocal(lat, lon, { base = BASE, ms = 8000 } = {}) {
  try {
    const get = async (f) => { const r = await fetch(new URL(f + '.json', base), { signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); };
    if (!(lat > 38 && lat < 42 && lon > 66 && lon < 72)) return null;
    const want = squares(lat, lon);
    const have = new Set(await get('index')), P = projector(lat, lon);
    const parts = await Promise.all(want.filter((n) => have.has(n)).map(async (n) => unpack(n, await get(n), P)));
    if (!parts.length) return null;
    const M = HALF + 20, here = (p) => Math.abs(p.x) < M && Math.abs(p.z) < M;
    return { places: parts.flatMap((p) => p.places).filter(here), homes: parts.flatMap((p) => p.homes).filter(here) };
  } catch (e) { console.warn('local places:', e); return null; }
}

// ---- the same place on two maps
const LATIN = { а: 'a', б: 'b', в: 'v', г: 'g', ғ: 'g', д: 'd', е: 'e', ё: 'e', ж: 'j', з: 'z', и: 'i', ӣ: 'i', й: 'i', к: 'k', қ: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ӯ: 'u', ф: 'f', х: 'h', ҳ: 'h', ц: 'c', ч: 'c', ҷ: 'j', ш: 'sh', щ: 'sh', ъ: '', ь: '', ы: 'i', э: 'e', ю: 'u', я: 'a' };
const PLAIN = /^(magoza\w*|kahvahona\w*|oshhona\w*|tarabhona\w*|c[ao]ih[ao]na\w*|doruhona\w*|sartaroshhona\w*|masjid\w*|gimnazi\w*|bibliotek\w*|kitobhona\w*|muze\w*|maktab\w*|kudakiston\w*|bozor\w*|mehmonhona\w*|klinika\w*|hotel|cafe|kafe|restoran|magazin|apteka|shkola|supermarket|market|bank|bonk|istgoh\w*|tolori|husn\w*|hurokvori|minimarket|ostanovka|mecet|rinok|detskii|sad|salon\w*|centr|markaz\w*)$/;
export const core = (s) => [...(s || '').toLowerCase().replace(/дж/g, 'ҷ')].map((c) => LATIN[c] ?? c).join('').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((w) => w && !PLAIN.test(w));
const alike = (v, w) => v === w || (v.length > 5 && w.length > 5 && v.slice(0, 6) === w.slice(0, 6));
export function samePlace(p, q) {
  const d = Math.hypot(p.x - q.x, p.z - q.z);
  if (d > 70) return false;
  const a = core(p.name), lists = [core(q.local), core(q.name)];
  return lists.some((b) => {
    if (!a.length || !b.length) return !a.length && !b.length && p.label === q.label && d < 40;      // «Мактаб» and «Школа»
    const [s, l] = a.length < b.length ? [a, b] : [b, a];
    if (s.join('') === l.join('') && p.group === q.group) return true;      // «РамсиКип» and «Рамси Кип»
    return s.join('').length > 2 ? s.every((w) => l.some((v) => alike(v, w))) && (p.group === q.group || s.length === l.length) : false;
  });
}

export function mergeLocal(city, local) {
  const known = city.places.slice(); let added = 0;
  for (const p of local.places) if (!known.some((q) => samePlace(p, q))) { city.places.push(p); added++; }
  return { added, skipped: local.places.length - added };
}

// Gives houses their number and street. What the map itself says about a house comes first.
export function numberHouses(city, homes) {
  const boxes = city.buildings.map((b) => { const x = b.ring.map((p) => p[0]), z = b.ring.map((p) => p[1]); return [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)]; });
  const best = new Map(), R = 12;
  for (const h of homes) {
    let to = null, d = R;
    city.buildings.forEach((b, i) => {
      const q = boxes[i];
      if (d < 0 || h.x < q[0] - R || h.x > q[2] + R || h.z < q[1] - R || h.z > q[3] + R) return;
      if (inRing(h.x, h.z, b.ring)) { to = b; d = -1; return; }
      b.ring.forEach((p, k) => { const n = b.ring[(k + 1) % b.ring.length], [cx, cz] = closest({ ax: p[0], az: p[1], bx: n[0], bz: n[1] }, h.x, h.z), l = Math.hypot(cx - h.x, cz - h.z); if (l < d) { d = l; to = b; } });
    });
    if (!to || to.number || /^(garage|garages|shed|hut|carport|greenhouse)$/.test(to.kind)) continue;
    const q = boxes[city.buildings.indexOf(to)], away = d < 0 ? Math.hypot(h.x - (q[0] + q[2]) / 2, h.z - (q[1] + q[3]) / 2) / 1e3 : d;
    if (!best.has(to) || best.get(to).away > away) best.set(to, { h, away });
  }
  for (const [b, { h }] of best) { b.number = h.number; b.street = h.street; }
  return best.size;
}

// A stretch of wall for the plate: on the side of the street, beside the corner, clear of the signs.
export function plates(city, world) {
  const out = [], W = 0.84;
  for (const b of city.buildings) {
    if (!b.number || b.top - b.ground < 2) continue;
    let w = null, score = 1e9;
    b.ring.forEach((p, i) => {
      const n = b.ring[(i + 1) % b.ring.length], l = Math.hypot(n[0] - p[0], n[1] - p[1]);
      if (l < 2.2) return;
      const nx = -(n[1] - p[1]) / l, nz = (n[0] - p[0]) / l, cx = (p[0] + n[0]) / 2, cz = (p[1] + n[1]) / 2, s = world.street(cx + nx, cz + nz, 45, (r) => r.drive);
      const away = (s && (s.x - cx) * nx + (s.z - cz) * nz > 0 ? s.d : 60) - Math.min(l, 20) * 0.2;
      if (away < score && !world.inside(cx + nx * 1.2, cz + nz * 1.2)) { score = away; w = { i, p, l, nx, nz, tx: (n[0] - p[0]) / l, tz: (n[1] - p[1]) / l }; }
    });
    if (!w) continue;
    const used = (b.signs || []).filter((s) => s.sign.i === w.i).map((s) => [s.sign.at - s.sign.w / 2, s.sign.at + s.sign.w / 2]), side = Math.min(0.5, w.l / 2 - W / 2);
    const at = [w.l - side - W / 2, side + W / 2].find((c) => used.every(([u, v]) => c + W / 2 < u || c - W / 2 > v));
    const x = w.p[0] + w.tx * (at ?? w.l / 2), z = w.p[1] + w.tz * (at ?? w.l / 2), h = W / 2;
    // over a wall full of signs there is no room beside them, so the plate hangs below
    const y = Math.min(Math.max(b.ground + (at === undefined ? 1.7 : 2.5), world.relief.at(x + w.nx, z + w.nz) + (at === undefined ? 1.6 : 2.3)), b.top - h / 2 - 0.15);
    out.push({ text: b.number, street: b.street || '', x: x + w.nx * 0.07, z: z + w.nz * 0.07, y, w: W, h, n: [w.nx, w.nz], t: [w.tx, w.tz] });
  }
  return out;
}
