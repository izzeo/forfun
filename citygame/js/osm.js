// Real map data: downloads OpenStreetMap objects around a point and turns them
// into plain game data in metres. x grows to the east, z grows to the south.

import { BARRIER } from './fences.js';
import { placeOf, PLACE_QUERY } from './places.js';

export const HALF = 500;          // the playable square is 1 x 1 km
export const MARGIN = 60;                // a little scenery behind the border
export const M_LAT = 110540, M_LON = 111320;
const WIDE = 1000;                       // water goes on to the edge of the terrain
const LEVEL = 3.1;

const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

export const projector = (lat0, lon0) => {
  const k = M_LON * Math.cos((lat0 * Math.PI) / 180);
  return (p) => [(p.lon - lon0) * k, -(p.lat - lat0) * M_LAT];
};

export function buildQuery(lat, lon, half = HALF + MARGIN) {
  const dLat = half / M_LAT, dLon = half / (M_LON * Math.cos((lat * Math.PI) / 180));
  const box = [lat - dLat, lon - dLon, lat + dLat, lon + dLon].map((v) => v.toFixed(6)).join(',');
  return `[out:json][timeout:25][bbox:${box}];(` +
    'way[building];relation[building][type=multipolygon];way[highway];' +
    'relation[natural=water];way[natural~"^(water|wood|sand|beach)$"];way[waterway~"^(river|canal|stream|riverbank)$"];' +
    'way[leisure~"^(park|garden|pitch|playground)$"];way[landuse~"^(grass|forest|meadow|cemetery|recreation_ground)$"];' +
    `way[amenity=parking];node[natural=tree];node[highway=crossing];way[barrier~"^(${Object.keys(BARRIER).join('|')})$"];node[barrier~"^(gate|lift_gate|swing_gate|entrance|kissing_gate)$"];` + PLACE_QUERY + ');out geom;';
}

async function ask(url, body, signal) {
  const r = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: body }), signal });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const json = await r.json();
  // Overpass reports its own timeouts inside a successful answer
  if (/error/i.test(json.remark || '')) throw new Error(json.remark);
  if (!Array.isArray(json.elements)) throw new Error('bad answer');
  return json;
}

// The free servers are often busy. Ask one; when it fails or stays silent for
// `patience` ms, ask the next as well. The first good answer wins.
export function askAny(servers, query, { patience = 5000, limit = 45000, onTry = () => {} } = {}) {
  return new Promise((resolve, reject) => {
    const ctl = new AbortController();
    let next = 0, failed = 0, timer = null, done = false;
    const finish = (fn, v) => { if (done) return; done = true; clearTimeout(timer); clearTimeout(end); fn(v); ctl.abort(); };
    const end = setTimeout(() => finish(reject, new Error('timeout')), limit);
    const start = () => {
      clearTimeout(timer);
      if (done || next >= servers.length) return;
      const url = servers[next++];
      onTry(next);
      timer = setTimeout(start, patience);
      ask(url, query, ctl.signal).then((j) => finish(resolve, j), (e) => {
        if (++failed === servers.length) finish(reject, e); else if (failed === next) start();
      });
    };
    start();
  });
}

export async function fetchArea(lat, lon, onTry = () => {}) {
  const query = buildQuery(lat, lon);
  const key = `/osm-cache/${lat.toFixed(4)},${lon.toFixed(4)}`;
  let store = null;
  try {
    store = await caches.open('citygame-osm-v5');
    const hit = await store.match(key);
    if (hit) return await hit.json();
  } catch { /* private mode or plain http: play without the cache */ }
  const json = await askAny(SERVERS, query, { onTry });
  try { await store?.put(key, new Response(JSON.stringify(json))); } catch { /* storage is full */ }
  return json;
}

// ------------------------------------------------------------------ geometry
const same = (a, b) => Math.abs(a[0] - b[0]) < 0.02 && Math.abs(a[1] - b[1]) < 0.02;

// signed area as seen from above with north up; positive = counter-clockwise
export function area(r) {
  let s = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * -r[i][1] - r[i][0] * -r[j][1];
  return s / 2;
}

export function cleanRing(pts, ccw) {
  const r = [];
  for (const p of pts) if (!r.length || !same(p, r[r.length - 1])) r.push(p);
  while (r.length > 1 && same(r[0], r[r.length - 1])) r.pop();
  if (r.length < 3) return null;
  const s = area(r);
  if (Math.abs(s) < 4) return null;
  if (s > 0 !== ccw) r.reverse();
  return r;
}

// multipolygon outlines may be split into several open ways: join them end to end
export function joinWays(ways) {
  const left = ways.filter((w) => w.length > 1).map((w) => w.slice());
  const rings = [];
  while (left.length) {
    let cur = left.pop();
    while (!same(cur[0], cur[cur.length - 1])) {
      const end = cur[cur.length - 1];
      const i = left.findIndex((w) => same(w[0], end) || same(w[w.length - 1], end));
      if (i < 0) break;
      const [w] = left.splice(i, 1);
      if (!same(w[0], end)) w.reverse();
      cur = cur.concat(w.slice(1));
    }
    if (same(cur[0], cur[cur.length - 1])) rings.push(cur);
  }
  return rings;
}

export function inRing(x, z, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, zi] = r[i], [xj, zj] = r[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

// cut a segment to the square |x|,|z| <= m; null when it lies outside
export function clipSeg(a, b, m) {
  let t0 = 0, t1 = 1;
  const d = [b[0] - a[0], b[1] - a[1]];
  for (let k = 0; k < 2; k++) {
    if (Math.abs(d[k]) < 1e-9) { if (Math.abs(a[k]) > m) return null; continue; }
    let u = (-m - a[k]) / d[k], v = (m - a[k]) / d[k];
    if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, v);
  }
  if (t0 >= t1) return null;
  const at = (t) => [a[0] + d[0] * t, a[1] + d[1] * t];
  return [t0 ? at(t0) : a, t1 < 1 ? at(t1) : b];
}

function clipLine(pts, m) {
  const out = [];
  let cur = null;
  for (let i = 1; i < pts.length; i++) {
    const s = clipSeg(pts[i - 1], pts[i], m);
    if (!s) { cur = null; continue; }
    if (cur && same(cur[cur.length - 1], s[0])) cur.push(s[1]);
    else out.push((cur = [s[0], s[1]]));
  }
  return out;
}

function clipRing(ring, m) {
  let r = ring;
  for (const [k, sign] of [[0, 1], [0, -1], [1, 1], [1, -1]]) {
    const inside = (p) => p[k] * sign <= m;
    const next = [];
    for (let i = 0; i < r.length; i++) {
      const a = r[(i + r.length - 1) % r.length], b = r[i];
      if (inside(a) !== inside(b)) {
        const t = (m * sign - a[k]) / (b[k] - a[k]);
        next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
      if (inside(b)) next.push(b);
    }
    r = next;
    if (r.length < 3) return null;
  }
  return r;
}

// ------------------------------------------------------------------ tags
const DRIVE = {
  motorway: 14, trunk: 14, primary: 13, secondary: 11, tertiary: 9, unclassified: 7, residential: 7,
  living_street: 6, service: 4.5, motorway_link: 6, trunk_link: 6, primary_link: 6, secondary_link: 6,
  tertiary_link: 6, road: 7, track: 3.5, busway: 7,
};
const WALK = { footway: 2.2, path: 1.6, pedestrian: 6, cycleway: 2.2, steps: 2.4, bridleway: 2, corridor: 0 };
const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };

export function buildingHeight(t, id) {
  const h = num(t.height);
  if (h > 1.5) return Math.min(h, 400);
  const lv = num(t['building:levels']);
  if (/^(church|cathedral|chapel|mosque|temple)$/.test(t.building) || t.amenity === 'place_of_worship') {      // high halls, not floors of flats
    const least = { chapel: 6, cathedral: 15, mosque: 8 }[t.building] || 10;
    return Math.min(60, Math.max(least, lv > 0 ? lv * 5 + 2 : 0));
  }
  if (lv > 0) return Math.min(lv, 120) * LEVEL + 0.8;
  const r = (id * 7919) % 97 / 97;   // not on the map: a stable guess from the kind of building
  const kind = t.building;
  if (/^(garage|garages|shed|kiosk|hut|service|carport|greenhouse)$/.test(kind)) return 2.8;
  if (/^(house|detached|bungalow|farm|cabin|semidetached_house|terrace)$/.test(kind)) return 4 + r * 3;
  if (/^(apartments|residential|dormitory|hotel|office)$/.test(kind)) return (4 + Math.floor(r * 6)) * LEVEL + 0.8;
  if (/^(industrial|warehouse|retail|supermarket|commercial)$/.test(kind)) return 6 + r * 4;
  return 4 + r * 6;
}

// lands where blocks of flats are mostly panel houses: the former USSR, roughly
export const panelLand = (lat, lon) => (lat > 53.9 && lon > 20.9 && lon < 27.5) || (lat > 45.4 && lon >= 27.5 && lon < 88 && !(lat < 47.5 && lon < 28.2)) || (lat > 50 && lon >= 88) || (lat > 42.3 && lon > 130.6 && lon < 139) || (lat > 41.3 && lon > 41.5 && lon < 80.5) || (lat > 38.4 && lon > 43.6 && lon < 50.5) || (lat > 36.6 && lon > 53.5 && lon < 75);

// lands where one drives on the left, roughly
export const keepLeft = (lat, lon) => (lat > 49.9 && lat < 61 && lon > -11 && lon < 1.8 && !(lat < 51.1 && lon > 1.45)) || (lat > 30 && lat < 46 && lon > 129.5 && lon < 146 && !(lat > 42.3 && lon < 139)) || (lat > 5 && lat < 30 && lon > 68.2 && lon < 92.6) || (lat > 24 && lat < 35 && lon > 66 && lon < 77) || (lat > 5.6 && lat < 20.5 && lon > 97.3 && lon < 105.6 && !(lat > 17.9 && lon > 102)) || (lat > -11 && lat < 7.5 && lon > 95 && lon < 141) || (lat < -10 && lon > 112) || (lat < 5 && lat > -35 && lon > 29 && lon < 42) || (lat < -17 && lon > 11.7 && lon < 33);

function areaKind(t) {
  if (t.natural === 'water' || t.waterway === 'riverbank') return 'water';
  if (t.natural === 'sand' || t.natural === 'beach' || t.leisure === 'playground') return 'sand';
  if (t.natural === 'wood' || t.landuse === 'forest') return 'wood';
  if (t.leisure === 'park' || t.leisure === 'garden' || t.landuse === 'cemetery') return 'park';
  if (t.leisure === 'pitch') return 'pitch';
  if (t.landuse) return 'grass';
  if (t.amenity === 'parking') return 'parking';
  return null;
}

export function parse(json, lat0, lon0) {
  const P = projector(lat0, lon0), M = HALF + MARGIN;
  const city = { lat: lat0, lon: lon0, buildings: [], roads: [], areas: [], trees: [], places: [], fences: [], gates: [], crossings: [] };
  const east = panelLand(lat0, lon0), line = (g) => (g || []).filter(Boolean).map(P);
  const near = (r) => r.some((p) => Math.abs(p[0]) < M && Math.abs(p[1]) < M);
  const partOf = new Set();

  const addBuilding = (t, id, outer, holes) => {
    if (t.building === 'no' || t.building === 'roof' || t.location === 'underground') return;
    const ring = cleanRing(outer, true);
    if (!ring || !near(ring)) return;
    city.buildings.push({
      id, ring, holes: holes.map((h) => cleanRing(h, false)).filter(Boolean), number: (t['addr:housenumber'] || '').trim().slice(0, 8), street: (t['addr:street'] || '').trim(), height: buildingHeight(t, id), guessed: !(num(t.height) > 1.5 || num(t['building:levels']) > 0), tagged: num(t.height) > 1.5 || num(t['building:levels']) > 0,
      kind: t.building, east, skin: t['building:material'] || t['building:facade:material'] || '', color: /^#[0-9a-f]{6}$/i.test(t['building:colour'] || '') ? t['building:colour'] : null,
    });
  };

  // places: cafes, schools, shops... a point, a house or a fenced yard
  for (const e of json.elements) {
    const q = e.tags && placeOf(e.tags);
    if (!q) continue;
    const ring = e.type === 'way' ? line(e.geometry) : null, k = e.bounds;
    const c = e.type === 'node' ? P(e) : ring?.length ? [0, 1].map((i) => ring.reduce((s, p) => s + p[i], 0) / ring.length) : k && P({ lat: (k.minlat + k.maxlat) / 2, lon: (k.minlon + k.maxlon) / 2 });
    if (c) city.places.push({ ...q, x: c[0], z: c[1], house: e.tags.building ? e.id : null, ring: !e.tags.building && ring?.length > 3 ? ring : null });
  }
  for (const e of json.elements) {
    const t = e.tags || {};
    if (e.type !== 'relation' || !(t.building || t.natural === 'water')) continue;
    const ms = (role) => joinWays((e.members || []).filter((m) => m.type === 'way' && (m.role || 'outer') === role).map((m) => line(m.geometry)));
    const inner = ms('inner');
    if (!t.building) {      // wide rivers and lakes: their banks are drawn in many pieces
      for (const o of ms('outer')) {
        const r = cleanRing(o, true), c = r && clipRing(r, WIDE);
        if (c) city.areas.push({ kind: 'water', ring: c, holes: inner.filter((h) => inRing(h[0][0], h[0][1], o)).map((h) => cleanRing(h, false)).map((h) => h && clipRing(h, WIDE)).filter(Boolean) });
      }
      continue;
    }
    (e.members || []).forEach((m) => partOf.add(m.ref));
    for (const o of ms('outer')) addBuilding(t, e.id, o, inner.filter((h) => inRing(h[0][0], h[0][1], o)));
  }
  for (const e of json.elements) {
    const t = e.tags || {};
    if (e.type === 'node') {
      const [x, z] = P(e);
      if (t.natural === 'tree' && Math.abs(x) < M && Math.abs(z) < M) city.trees.push([x, z]);
      if (t.highway === 'crossing' && t.crossing !== 'no') city.crossings.push([x, z, t.crossing === 'unmarked' || t['crossing:markings'] === 'no' ? 'plain' : 'zebra']);
      if (/gate|entrance/.test(t.barrier || '')) city.gates.push([x, z]);
      continue;
    }
    if (e.type !== 'way') continue;
    const pts = line(e.geometry);
    if (pts.length < 2) continue;
    if (t.building) { if (!partOf.has(e.id)) addBuilding(t, e.id, pts, []); continue; }
    if (t.highway) {
      if ((t.tunnel && t.tunnel !== 'no') || t.indoor === 'yes') continue;
      const drive = t.highway in DRIVE;
      const base = DRIVE[t.highway] ?? WALK[t.highway];
      if (!base) continue;
      if (t.area === 'yes') {
        const r = cleanRing(pts, true), c = r && clipRing(r, M);
        if (c) city.areas.push({ kind: 'paved', ring: c });
        continue;
      }
      const lanes = num(t.lanes);
      const width = Math.min(30, Math.max(1.2, num(t.width) || (drive && lanes ? lanes * 3.3 + 0.6 : base)));
      for (const part of clipLine(pts, M)) {
        city.roads.push({ pts: part, width, drive, way: t.oneway === '-1' ? -1 : /^(yes|true|1)$/.test(t.oneway || '') || /roundabout|circular/.test(t.junction || '') || (t.highway === 'motorway' && t.oneway !== 'no') ? 1 : 0, kind: t.highway, name: t['name:ru'] || t.name || '', cross: t.footway === 'crossing' || t.path === 'crossing', bridge: !!t.bridge && t.bridge !== 'no', layer: num(t.layer) ?? (t.bridge ? 1 : 0) });
      }
      continue;
    }
    if (Object.hasOwn(BARRIER, t.barrier || '')) { const h = Math.min(6, Math.max(0.5, num(t.height) || BARRIER[t.barrier])); for (const part of clipLine(pts, HALF)) city.fences.push({ id: e.id, pts: part, kind: t.barrier, height: h }); if (!areaKind(t)) continue; }
    const kind = areaKind(t);
    if (kind && same(pts[0], pts[pts.length - 1])) {
      const r = cleanRing(pts, true), c = r && clipRing(r, kind === 'water' ? WIDE : M);
      if (c) city.areas.push({ kind, ring: c });
    } else if (t.waterway && t.waterway !== 'riverbank' && !(t.tunnel && t.tunnel !== 'no')) {
      const width = num(t.width) || { river: 16, canal: 7, stream: 2.5 }[t.waterway];
      for (const part of clipLine(pts, WIDE)) city.areas.push({ kind: 'water', line: part, width });
    }
  }
  return city;
}
