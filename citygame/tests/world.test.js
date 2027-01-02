import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, joinWays, area, clipSeg, buildQuery, buildingHeight, askAny, HALF } from '../js/osm.js';
import { World, stepCar, carSpeed, placePed, stepPed, collideCars } from '../js/world.js';
import { demoArea } from '../js/demo.js';
import { placeOf, settle, slot } from '../js/places.js';
import { gait, LEG } from '../js/gait.js';
import { sunAt, moodAt, Quality } from '../js/light.js';
import { utm, mgrs, gbaFile, mergeHouses, plantTrees, openCog } from '../js/sat.js';
import { Relief, decodePng } from '../js/relief.js';
import { deflateSync } from 'node:zlib';

const LAT = 38.56, LON = 68.78;
const city = parse(demoArea(LAT, LON), LAT, LON);
const car = (o) => ({ x: 0, z: 0, yaw: 0, vx: 0, vz: 0, steer: 0, spin: 0, ...o });
const empty = new World({ buildings: [], roads: [], areas: [], trees: [] });
import { newMotor, runMotor, squeal, onAir, GEARS } from '../js/motor.js';
import { Fight, RISE } from '../js/fight.js';
import { crush, limp, smoulder } from '../js/damage.js';
import { newMind, live, gossip, sorry, calm, remember, top } from '../js/mind.js';
import { Town, hours } from '../js/town.js';
import { phrase, SAY } from '../js/words.js';
import { readFileSync } from 'node:fs';

test('map answer becomes metres with north up', () => {
  const kx = 111320 * Math.cos(LAT * Math.PI / 180);
  const el = [{ type: 'way', id: 1, tags: { highway: 'residential', name: 'A' },
    geometry: [{ lat: LAT, lon: LON }, { lat: LAT + 100 / 110540, lon: LON + 50 / kx }] }];
  const { roads } = parse({ elements: el }, LAT, LON);
  assert.ok(Math.abs(roads[0].pts[1][0] - 50) < 1e-6 && Math.abs(roads[0].pts[1][1] + 100) < 1e-6);
});

test('query box is about 1.1 km wide in both directions', () => {
  const [s, w, n, e] = buildQuery(LAT, LON).match(/bbox:([^\]]+)/)[1].split(',').map(Number);
  assert.ok(Math.abs((n - s) * 110540 - 1120) < 2);
  assert.ok(Math.abs((e - w) * 111320 * Math.cos(LAT * Math.PI / 180) - 1120) < 2);
});

test('split multipolygon outlines are joined, holes kept', () => {
  assert.equal(joinWays([[[0, 0], [10, 0], [10, 10]], [[0, 0], [0, 10], [10, 10]]]).length, 1);
  const g = (pts) => pts.map(([x, z]) => ({ lat: LAT - z / 110540, lon: LON + x / 87000 }));
  const rel = { type: 'relation', id: 5, tags: { building: 'yes', height: '12 m' }, members: [
    { type: 'way', ref: 1, role: 'outer', geometry: g([[0, 0], [40, 0], [40, 40]]) },
    { type: 'way', ref: 2, role: 'outer', geometry: g([[40, 40], [0, 40], [0, 0]]) },
    { type: 'way', ref: 3, role: 'inner', geometry: g([[10, 10], [30, 10], [30, 30], [10, 30], [10, 10]]) }] };
  const c = parse({ elements: [rel] }, LAT, LON);
  assert.equal(c.buildings.length, 1);
  const b = c.buildings[0];
  assert.equal(b.height, 12);
  assert.ok(area(b.ring) > 0 && area(b.holes[0]) < 0);
  const w = new World(c);
  assert.ok(w.inside(5, 5) && !w.inside(20, 20));
});

test('odd tags do not break the parser', () => {
  assert.ok(buildingHeight({ building: 'yes', height: 'tall', 'building:levels': '3;4' }, 9) > 3);
  assert.doesNotThrow(() => parse({ elements: [{ type: 'way', id: 1, tags: { building: 'yes' } }, { type: 'relation', id: 2, tags: { building: 'yes' } },
    { type: 'way', id: 3, tags: { highway: 'residential' }, geometry: [null, { lat: LAT, lon: LON }] }] }, LAT, LON));
  assert.equal(clipSeg([600, 0], [700, 0], 560), null);
});

test('spawn point inside a building moves out of it', () => {
  const w = new World(city), b = city.buildings[0];
  const cx = (b.ring[0][0] + b.ring[2][0]) / 2, cz = (b.ring[0][1] + b.ring[2][1]) / 2;
  assert.ok(w.inside(cx, cz));
  const p = w.freeSpot(cx, cz);
  assert.ok(!w.inside(p.x, p.z));
});

test('car accelerates, steers right to the right, and stops', () => {
  const c = car();
  for (let i = 0; i < 180; i++) stepCar(c, { gas: 1, steer: 0, hand: false }, 1 / 60, empty);
  assert.ok(c.z > 25 && Math.abs(c.x) < 1e-6 && carSpeed(c) > 15);
  for (let i = 0; i < 30; i++) stepCar(c, { gas: 0, steer: 1, hand: false }, 1 / 60, empty);
  assert.ok(c.x < 0, 'facing south, right is west');
  for (let i = 0; i < 90; i++) stepCar(c, { gas: carSpeed(c) > 0.5 ? -1 : 0, steer: 0, hand: false }, 1 / 60, empty);
  assert.ok(Math.abs(carSpeed(c)) < 1);
});

test('full-speed car never ends up inside a building or outside the district', () => {
  const w = new World(city);
  let hits = 0;
  for (let k = 0; k < 40; k++) {
    const s = w.freeSpot(Math.cos(k) * 300, Math.sin(k * 2) * 300, 2.5);
    const c = car({ ...s, yaw: k });
    for (let i = 0; i < 600; i++) {
      if (stepCar(c, { gas: 1, steer: Math.sin(i / 40 + k), hand: i % 200 > 170 }, 1 / 60, w) > 3) hits++;
      assert.ok(!w.inside(c.x, c.z), `run ${k} step ${i}`);
      assert.ok(Math.abs(c.x) <= HALF && Math.abs(c.z) <= HALF);
    }
  }
  assert.ok(hits > 0);
});

test('a moving car shoves a parked one', () => {
  const a = car({ vz: 15 }), b = car({ z: 4 });
  for (let i = 0; i < 30; i++) { for (const c of [a, b]) stepCar(c, { gas: 0, steer: 0, hand: false }, 1 / 60, empty); collideCars([a, b]); }
  assert.ok(b.z > 5 && b.z - a.z > 3.5);
});

test('camera sight stops at walls but passes over low ones', () => {
  const w = new World(city), b = city.buildings[0], x = b.ring[0][0] - 10, z = (b.ring[0][1] + b.ring[2][1]) / 2;
  assert.ok(w.sight(x, 2, z, x + 40, 2, z) < 0.5);
  assert.equal(w.sight(x, 200, z, x + 40, 200, z), 1);
});

test('passers-by walk, stay out of buildings and dodge cars', () => {
  const w = new World(city), me = { x: 0, z: 0 };
  let moved = 0;
  for (let k = 0; k < 20; k++) {
    const p = {};
    assert.ok(placePed(p, w, me, 0, 400));
    const s = { x: p.x, z: p.z };
    for (let i = 0; i < 900 && p.alive; i++) { stepPed(p, 1 / 30, w, []); assert.ok(!w.inside(p.x, p.z)); }
    moved += Math.hypot(p.x - s.x, p.z - s.z);
  }
  assert.ok(moved / 20 > 8);
  const p = {};
  placePed(p, w, me, 0, 400);
  stepPed(p, 1 / 30, w, [{ x: p.x + 0.3, z: p.z - 8, vx: 0, vz: 15 }]);
  assert.ok(p.scared > 0);
});

test('busy, silent and broken map servers are skipped', async (t) => {
  const asked = [];
  t.mock.method(globalThis, 'fetch', (url, { signal }) => {
    asked.push(url);
    if (url === 'busy') return Promise.resolve({ ok: false, status: 504 });
    if (url === 'silent') return new Promise((_, no) => signal.addEventListener('abort', () => no(new Error('aborted'))));
    if (url === 'partial') return Promise.resolve({ ok: true, json: async () => ({ remark: 'runtime error: timed out', elements: [] }) });
    return Promise.resolve({ ok: true, json: async () => ({ elements: [1] }) });
  });
  assert.deepEqual((await askAny(['busy', 'silent', 'partial', 'good'], 'q', { patience: 20 })).elements, [1]);
  assert.deepEqual(asked, ['busy', 'silent', 'partial', 'good']);
  await assert.rejects(askAny(['busy', 'partial'], 'q', { patience: 20 }));
});

// ------------------------------------------------------------------ relief
const hill = new Relief((x, z) => 800 + 30 * Math.sin(x / 90) + 20 * Math.cos(z / 70));

test('relief is zero at the start point and continuous', () => {
  assert.ok(Math.abs(hill.at(0, 0)) < 1e-4);
  for (let x = -400; x < 400; x += 0.7) assert.ok(Math.abs(hill.at(x + 0.01, x * 0.6) - hill.at(x, x * 0.6)) < 0.02);
});

test('draped pieces keep the area and lie flat on the terrain', () => {
  const tri = [[-33, 12], [71, 95], [48, -57]], size = (q) => { let s = 0; q.forEach((a, i) => { const b = q[(i + 1) % q.length]; s += a[0] * b[1] - b[0] * a[1]; }); return Math.abs(s / 2); };
  const parts = hill.drape(tri);
  assert.ok(parts.length > 20 && Math.abs(parts.reduce((s, q) => s + size(q), 0) - size(tri)) < 1e-6);
  for (const q of parts) {
    const c = [0, 1].map((k) => q.reduce((s, p) => s + p[k], 0) / q.length), mean = q.reduce((s, p) => s + hill.at(...p), 0) / q.length;
    assert.ok(Math.abs(hill.at(...c) - mean) < 1e-3);
  }
});

test('hills slow the car down, houses reach the ground at every corner', () => {
  const run = (k) => { const c = car(), w = new World({ buildings: [], roads: [], areas: [], trees: [] }, new Relief((x, z) => z * k)); for (let i = 0; i < 240; i++) stepCar(c, { gas: 1, steer: 0, hand: false }, 1 / 60, w); return c.z; };
  assert.ok(run(0.15) < run(0) - 3 && run(-0.15) > run(0) + 3);
  const c = parse(demoArea(LAT, LON), LAT, LON);
  new World(c, hill);
  for (const b of c.buildings) for (const p of b.ring) assert.ok(b.low <= hill.at(...p) && b.top > b.low);
});

test('elevation png is read exactly, with every row filter', async () => {
  const w = 5, h = 5, px = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => [131, (x * 37 + y * 91) % 256, (x * y * 53) % 256]).flat());
  const rows = px.map((r, y) => { const f = y; return [f, ...r.map((v, i) => { const a = i > 2 ? r[i - 3] : 0, b = y ? px[y - 1][i] : 0, c = i > 2 && y ? px[y - 1][i - 3] : 0;
    const q = a + b - c, d = [a, b, c].map((t) => Math.abs(q - t)), paeth = d[0] <= d[1] && d[0] <= d[2] ? a : d[1] <= d[2] ? b : c;
    return (v - [0, a, b, (a + b) >> 1, paeth][f]) & 255; })]; });
  const chunk = (t, d) => { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length); o.write(t, 4); d.copy(o, 8); return o; };
  const ihdr = Buffer.from([0, 0, 0, w, 0, 0, 0, h, 8, 2, 0, 0, 0]);
  const png = Buffer.concat([Buffer.alloc(8), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.from(rows.flat()))), chunk('IEND', Buffer.alloc(0))]);
  const { data } = await decodePng(new Uint8Array(png).buffer);
  px.forEach((r, y) => { for (let x = 0; x < w; x++) assert.equal(data[y * w + x], r[x * 3] * 256 + r[x * 3 + 1] + r[x * 3 + 2] / 256 - 32768); });
});

// ------------------------------------------------------------------ satellite data
test('satellite tiles are addressed correctly', () => {
  assert.equal(mgrs(38.5737, 68.7864), '42SVH');
  assert.equal(mgrs(55.76, 37.6185), '37UDB');
  assert.equal(mgrs(-33.8688, 151.2093), '56HLH');
  const { E, N } = utm(55.76, 37.6185);
  assert.ok(Math.abs(E - 413340) < 60 && Math.abs(N - 6180270) < 400, `${E} ${N}`);
  assert.equal(gbaFile(38.57, 68.78), 'e065_n40_e070_n35.parquet');
  assert.equal(gbaFile(-1.2, -2), 'w005_n00_e000_s05.parquet');
});

test('houses from space fill gaps, never contradict the map', () => {
  const sq = (x, z, s) => [[x, z], [x + s, z], [x + s, z + s], [x, z + s]];
  const b = (id, ring, guessed) => ({ id, ring: [...ring].reverse(), holes: [], height: 6, guessed, kind: 'yes' });
  const c = { buildings: [b(1, sq(0, 0, 10), true), b(2, sq(50, 0, 10), false)], roads: [{ pts: [[-100, 100], [100, 100]], width: 8, drive: true }], areas: [] };
  const r = mergeHouses(c, [{ osm: 1, h: 17, ring: sq(0, 0, 10) }, { osm: 2, h: 40, ring: sq(50, 0, 10) }, { osm: 77, h: 9, ring: sq(-50, 0, 10) },
    { osm: null, h: 5, ring: sq(4, 4, 10) }, { osm: null, h: 5, ring: sq(0, 95, 10) }, { osm: null, h: 0, ring: sq(0, 40, 10) }]);
  assert.deepEqual(r, { heights: 1, added: 1 });
  assert.deepEqual(c.buildings.map((q) => q.height), [17, 6, 4]);
});

test('trees stand on crowns only', () => {
  const t = plantTrees((x, z) => (Math.hypot(x - 100, z + 50) < 6 ? 12 : 0));
  assert.ok(t.length >= 1 && t.length <= 9 && t.every(([x, z, h]) => Math.hypot(x - 100, z + 50) < 6.1 && h === 12));
});

test('cog reader finds the right pixels across tiles', async () => {
  const T = 16, W = 32, val = (x, y) => x * 100 + y, blocks = [];
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
    const a = new Int16Array(T * T);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) a[y * T + x] = val(i * T + x, j * T + y) - (x ? val(i * T + x - 1, j * T + y) : 0);
    blocks.push(deflateSync(Buffer.from(a.buffer)));
  }
  const f = Buffer.alloc(65536 + 8192);
  let pos = 65536;
  const offs = blocks.map((q) => { q.copy(f, pos); pos += q.length; return pos - q.length; });
  f.write('II'); f.writeUInt16LE(42, 2); f.writeUInt32LE(8, 4);
  const tags = [[256, 3, [W]], [257, 3, [W]], [258, 3, [16]], [259, 3, [8]], [317, 3, [2]], [322, 3, [T]], [323, 3, [T]], [324, 4, offs], [325, 4, blocks.map((q) => q.length)], [33550, 12, [10, 10, 0]], [33922, 12, [0, 0, 0, 5000, 9000, 0]]];
  f.writeUInt16LE(tags.length, 8);
  let ext = 400;
  tags.forEach(([t, ty, v], i) => {
    const p = 10 + i * 12, w = { 3: 2, 4: 4, 12: 8 }[ty], put = (o) => v.forEach((q, k) => (ty === 3 ? f.writeUInt16LE(q, o + k * 2) : ty === 4 ? f.writeUInt32LE(q, o + k * 4) : f.writeDoubleLE(q, o + k * 8)));
    f.writeUInt16LE(t, p); f.writeUInt16LE(ty, p + 2); f.writeUInt32LE(v.length, p + 4);
    if (v.length * w <= 4) put(p + 8); else { f.writeUInt32LE(ext, p + 8); put(ext); ext += v.length * w; }
  });
  const cog = await openCog('x', null, async (u, a, b) => new Uint8Array(f.subarray(a, b)).buffer);
  assert.deepEqual(cog.px(5000 + 175, 9000 - 85), [17.5, 8.5]);
  const img = await cog.read(10, 3, 30, 25, -1);
  for (const [x, y] of [[10, 3], [15, 15], [16, 16], [29, 24], [17, 8]]) assert.equal(img.nearest(x + 0.5, y + 0.5), val(x, y));
  assert.equal(img.nearest(31, 4), -1);
});

// ------------------------------------------------------------------ light and quality
test('the sun stands where it should', () => {
  const noon = sunAt(38.56, 68.78, new Date('2026-06-21T07:27:00Z'));      // local solar noon in Dushanbe
  assert.ok(Math.abs(noon.alt - (90 - 38.56 + 23.44)) < 0.3 && Math.abs(noon.az - 180) < 3, JSON.stringify(noon));
  assert.ok(sunAt(38.56, 68.78, new Date('2026-12-30T01:00:00Z')).alt < -10, 'six in the morning in winter is dark');
  const rise = sunAt(38.56, 68.78, new Date('2026-12-30T02:49:00Z'));      // about sunrise
  assert.ok(Math.abs(rise.alt) < 2 && Math.abs(rise.az - 120) < 4, JSON.stringify(rise));
  assert.ok(moodAt(-30).glow === 1 && moodAt(60).glow === 0 && moodAt(5).top.every((v) => v >= 0 && v <= 1));
});

test('quality drops for a slow phone and returns under a 30 fps cap', () => {
  const run = (cost, secs) => { const q = new Quality(4); for (let t = 0; t < secs;) { const d = cost(q.level); q.frame(d); t += d; } return q.level; };
  assert.equal(run(() => 1 / 60, 30), 0);
  assert.equal(run((l) => [0.036, 0.028, 0.017, 0.012][l], 40), 2);
  assert.equal(run(() => 1 / 30, 60), 0, 'low power mode keeps the full picture');
  assert.equal(run(() => 0.06, 60), 3);
});

// ------------------------------------------------------------------ walking
test('a walking person keeps a foot on the ground', () => {
  for (const amp of [0, 0.25, 0.45, 0.9]) for (let p = 0; p < 6.3; p += 0.1) {
    const g = gait(p, amp), low = (k) => g.y - LEG.thigh * Math.cos(k.thigh) - LEG.shin * Math.cos(k.thigh + k.knee) - LEG.sole;
    const m = Math.min(low(g.L), low(g.R));
    assert.ok(m > -1e-9 && m < (amp > 0.5 ? 0.06 : 1e-9), `amp ${amp} phase ${p}: ${m}`);
    assert.ok(g.L.knee > 0 && g.R.knee > 0 && g.elbowL < 0 && g.elbowR < 0, 'joints bend the right way');
  }
});

// ------------------------------------------------------------------ places
test('places are read from map tags', () => {
  assert.deepEqual(placeOf({ amenity: 'cafe', name: 'Қаҳвахона', 'name:ru': 'Кофейня' }), { group: 'food', label: 'Кафе', local: 'Қаҳвахона', name: 'Кофейня', rite: undefined, faith: undefined });
  assert.equal(placeOf({ building: 'yes', amenity: 'hospital' }).label, 'Больница');
  assert.equal(placeOf({ amenity: 'place_of_worship', religion: 'muslim' }).faith, 'muslim');
  assert.equal(placeOf({ building: 'cathedral', amenity: 'place_of_worship', religion: 'christian', denomination: 'russian_orthodox' }).rite, 'orthodox');
  assert.ok(buildingHeight({ building: 'cathedral', 'building:levels': '2' }, 1) >= 15);
  for (const t of [{ amenity: 'bench' }, { amenity: 'constructor' }, { shop: 'vacant', name: 'x' }, { building: 'apartments', name: 'Дом 5' }, { building: 'yes' }, { tourism: 'artwork' }]) assert.equal(placeOf(t), null, JSON.stringify(t));
});

test('every sign gets its own stretch of a street wall', () => {
  const ring = [[0, 0], [0, 12], [20, 12], [20, 0]];          // the south wall (z = 12) faces the street
  const pl = (name, x, z, o = {}) => ({ group: 'shop', label: 'Магазин', local: name, name, x, z, house: null, ring: null, ...o });
  const c = { buildings: [{ id: 5, ring, holes: [], height: 9, kind: 'yes' }], roads: [{ pts: [[-90, 24], [90, 24]], width: 8, drive: true, kind: 'residential' }], areas: [], trees: [],
    places: [pl('A', 10, 10), pl('B', 10.5, 10), pl('B', 11, 10), pl('C', 9, 11), pl('far', 200, 200), pl('School', 10, 6, { group: 'school', house: 5 })] };
  const l = settle(c, new World(c));
  assert.equal(l.length, 5, 'a repeated name is dropped');
  const on = l.filter((p) => p.sign);
  assert.equal(on.length, 4); assert.equal(c.buildings[0].use, 'school');
  for (const p of on) for (const q of on) if (p !== q && p.sign.i === q.sign.i) assert.ok(Math.abs(p.sign.at - q.sign.at) >= (p.sign.w + q.sign.w) / 2, 'signs overlap');
  assert.ok(on.filter((p) => p.z > 12).length >= 3, 'the street side is filled first');
  assert.equal(slot([[1, 9]], 5, 4, 10), null);
});

test('nobody walks through a standing car', () => {
  const w = new World(parse(demoArea(0, 0), 0, 0)), e = w.edges.find((q) => q.len > 40 && q.road.drive);
  const at = (t) => [e.a.x + (e.b.x - e.a.x) * t, e.a.z + (e.b.z - e.a.z) * t], yaw = Math.atan2(e.b.x - e.a.x, e.b.z - e.a.z);
  const off = e.road.width / 2 + 1.1, dx = Math.sin(yaw), dz = Math.cos(yaw);
  for (const turn of [0, 0.5, Math.PI / 2, 2.4]) for (const shift of [-0.9, 0, 0.9]) {
    const [x, z] = at(0.5), side = [-dz * off, dx * off];
    const car = { x: x + side[0] + dz * shift, z: z + side[1] - dx * shift, yaw: yaw + turn, vx: 0, vz: 0 };
    const [px, pz] = at(0.5 - 8 / e.len), p = { x: px + side[0], z: pz + side[1], from: e.a, to: e.b, edge: e, side: 1, pace: 1.4, down: 0, scared: 0, stuck: 0, yaw, alive: true };
    let past = false;
    for (let i = 0; i < 540 && !past; i++) {
      stepPed(p, 1 / 30, w, [], [car]);
      const s = Math.sin(car.yaw), c = Math.cos(car.yaw), u = (p.x - car.x) * c - (p.z - car.z) * s, v = (p.x - car.x) * s + (p.z - car.z) * c;
      assert.ok(Math.abs(u) > 0.95 || Math.abs(v) > 2.1, `inside the car at step ${i}`);
      past = (p.x - car.x) * dx + (p.z - car.z) * dz > 4;
    }
    assert.ok(past, `stuck behind the car, turn ${turn}, shift ${shift}`);
  }
});

// ---- rivers and bridges
const river = (extra = []) => {
  const at = (x, z) => ({ lat: -z / 110540, lon: x / 111320 }), way = (tags, pts) => ({ type: 'way', id: 1000 + pts[0][0] * 7 + pts[0][1], tags, geometry: pts.map((p) => at(...p)) });
  return parse({ elements: [
    { type: 'relation', id: 1, tags: { natural: 'water' }, members: [
      { type: 'way', ref: 1, role: 'outer', geometry: [[-3000, -40], [3000, -40], [3000, 40]].map((p) => at(...p)) },
      { type: 'way', ref: 2, role: 'outer', geometry: [[3000, 40], [-3000, 40], [-3000, -40]].map((p) => at(...p)) },
      { type: 'way', ref: 3, role: 'inner', geometry: [[200, -10], [240, -10], [240, 10], [200, 10], [200, -10]].map((p) => at(...p)) }] },
    way({ highway: 'primary' }, [[0, -200], [0, -50]]), way({ highway: 'primary', bridge: 'yes', layer: '1' }, [[0, -50], [0, 50]]), way({ highway: 'primary' }, [[0, 50], [0, 200]]),
    way({ highway: 'residential' }, [[-150, -200], [-150, 200]]), ...extra.map((e) => way(...e)),
  ] }, 0, 0);
};

test('a river has its real width, goes on to the edge and keeps its islands', () => {
  const w = new World(river());
  assert.ok(w.sea.wet(50, 35) && w.sea.wet(-900, -35) && !w.sea.wet(50, 45) && !w.sea.wet(220, 0));
  assert.ok(w.sea.level.at(50, 0) < -1 && w.sea.shores().length > 400);
});

test('bridges stand above the water, also where the map forgot the tag', () => {
  const w = new World(river());
  assert.equal(w.decks.length, 2);
  for (const x of [0, -150]) assert.ok(w.deck(x, 0) > w.sea.level.at(x, 0) + 2, `bridge at ${x}`);
  const c = { x: 0, z: -190, y: 0, yaw: 0, vx: 0, vz: 0, steer: 0, spin: 0 };
  let top = 0;
  for (let i = 0; i < 60 * 40 && c.z < 190; i++) { stepCar(c, { gas: 1, steer: 0, hand: false }, 1 / 60, w); w.settle(c, 1 / 60); top = Math.max(top, c.y); assert.ok(!c.soaked); }
  assert.ok(c.z >= 190 && top > 1 && Math.abs(c.y) < 0.2);
});

test('a car that leaves the bank falls into the water, a passer-by does not', () => {
  const w = new World(river()), c = { x: 60, z: 70, y: 0, yaw: Math.PI, vx: 0, vz: -12, steer: 0, spin: 0 };
  for (let i = 0; i < 240; i++) { stepCar(c, { gas: 1, steer: 0, hand: false }, 1 / 60, w); w.settle(c, 1 / 60); }
  assert.ok(c.soaked > 0.5 && c.y < -2);
  for (let k = 0; k < 40; k++) {
    const p = {}; placePed(p, w, { x: 0, z: 0 }, 0, 300);
    for (let i = 0; i < 1500; i++) { stepPed(p, 1 / 30, w, []); assert.ok(!w.sea.wet(p.x, p.z) || p.y > w.sea.level.at(p.x, p.z)); }
  }
});

test('a street under a bridge stays open', () => {
  const at = [[{ highway: 'primary', bridge: 'yes', layer: '1' }, [[300, 120], [420, 120]]], [{ highway: 'primary' }, [[180, 120], [300, 120]]], [{ highway: 'primary' }, [[420, 120], [499, 120]]], [{ highway: 'residential' }, [[360, 60], [360, 200]]]];
  const w = new World(river(at)), c = { x: 360, z: 70, y: 0, yaw: 0, vx: 0, vz: 0, steer: 0, spin: 0 };
  assert.ok(w.deck(360, 120) > 4.3);
  for (let i = 0; i < 60 * 15 && c.z < 180; i++) { stepCar(c, { gas: 1, steer: 0, hand: false }, 1 / 60, w); w.settle(c, 1 / 60); assert.ok(c.y < 0.3); }
  assert.ok(c.z >= 180);
});

test('revs follow throttle and speed through all gears', () => {
  const m = newMotor(); let v = 0, cracks = 0, drops = 0, was = 0;
  for (let i = 0; i < 60 * 3; i++) runMotor(m, 0, 0, 1 / 60);
  assert.ok(Math.abs(m.rpm - 950) < 20 && m.load < 0.01);
  for (let i = 0; i < 60 * 14; i++) { v += 9.5 * (1 - v / 40) / 60; cracks += runMotor(m, v, 1, 1 / 60); if (m.gear > was) { was = m.gear; drops++; } assert.ok(m.rpm > 900 && m.rpm < 7600); }
  assert.equal(drops, GEARS.length - 1); assert.ok(m.load > 0.9 && cracks >= 3);
  const high = m.rpm; cracks = 0;
  for (let i = 0; i < 60; i++) cracks += runMotor(m, v, 0, 1 / 60);
  assert.ok(cracks >= 2 && m.load < 0.05);
  for (let i = 0; i < 60 * 12; i++) { v *= Math.exp(-0.55 / 60); runMotor(m, v, 0, 1 / 60); }
  assert.ok(m.gear === 0 && m.rpm < high / 3);
  for (let i = 0; i < 60; i++) runMotor(m, -5, -1, 1 / 60);
  assert.ok(m.gear === 0 && m.rpm > 3000);
});

test('gears do not hunt at a steady speed', () => {
  for (let v = 1; v < 38; v += 0.5) for (const gas of [0, 0.5, 1]) {
    const m = newMotor(); let turns = 0, g = 0;
    for (let i = 0; i < 900; i++) { runMotor(m, v, gas, 1 / 60); if (m.gear !== g) { g = m.gear; if (i > 400) turns++; } }
    assert.equal(turns, 0, `${v} m/s, gas ${gas}`);
  }
});

test('tyres are silent in a calm drive and cry in a slide', () => {
  assert.equal(squeal({ vx: 0, vz: 12, yaw: 0 }, false, 1), 0);
  assert.ok(squeal({ vx: 5, vz: 12, yaw: 0 }, false, 1) > 0.6 && squeal({ vx: 0, vz: 12, yaw: 0 }, true, 0) > 0.3);
});

test('the radio goes on by the clock', () => {
  const songs = [{ long: 10 }, { long: 20 }];
  assert.deepEqual(onAir(songs, 65), [0, 5]); assert.deepEqual(onAir(songs, 75), [1, 5]);
});

const ring = (brave) => {
  const me = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0 }, p = { x: 0, y: 0, z: 1.2, yaw: 0, vx: 0, vz: 0, alive: true, hp: 100, down: 0, stun: 0, brave }, seen = [];
  const f = new Fight(me, [p], { play: (w, n) => seen.push(n), sound() {}, tell() {}, car() {} });
  const run = (s) => { for (let t = 0; t < s; t += 1 / 60) { f.step(1 / 60); if (p.down > 0) p.down -= 1 / 60; if (p.stun > 0) p.stun -= 1 / 60; } };
  return { me, p, f, run, seen };
};
test('three blows knock a person down, then they get up and run', () => {
  const { p, f, run, seen } = ring(false);
  for (let i = 0; i < 3; i++) { assert.ok(f.swing()); assert.ok(!f.swing()); run(0.65); }
  assert.ok(p.down > 0 && p.scared > 0 && !p.foe); assert.ok(['jab', 'cross', 'kick', 'fall'].every((n) => seen.includes(n)));
  run(RISE + 2); assert.ok(p.down <= 0 && seen.includes('rise'));
});
test('a brave one hits back, a blow into the air harms nobody', () => {
  const { me, p, f, run } = ring(true); f.swing(); run(8); assert.ok(me.hp < 100 || me.down > 0);
  const e = ring(true); e.p.z = 9; e.f.swing(); e.run(1); assert.equal(e.p.hp, 100); assert.equal(p.hp, 84);
});
test('a crash crushes the struck side, the car fails, burns and blows up once', () => {
  const c = { yaw: Math.PI / 2 };      // looks east
  assert.equal(crush(c, 2, 2, 0), null); assert.equal(crush(c, 14, 2, 0).side, 'front'); assert.equal(crush(c, 14, 0, -1).side, 'right'); assert.equal(crush(c, 14, 0, 1).side, 'left');
  assert.ok(c.dmg.front > 0.5 && c.dmg.back === 0 && limp(c)[0] < 1); assert.deepEqual(limp({}), [1, 0]);
  crush(c, 40, 2, 0); crush(c, 40, 2, 0); assert.equal(limp(c)[0], 0);
  const said = []; for (let t = 0; t < 12; t += 0.1) { const e = smoulder(c, 0.1); if (e) said.push(e); }
  assert.deepEqual(said, ['fire', 'boom']); assert.ok(c.dmg.wreck);
});
test('the file of movements is whole', () => {
  const b = readFileSync(new URL('../models/people/moves.bin', import.meta.url)), n = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + n).toString()), all = Object.values(h.clips).reduce((s, c) => s + c.frames, 0);
  assert.equal(b.length, 4 + n + all * 22 * 8 + all * 6); assert.equal(h.parent.length, 22); assert.equal(Object.keys(h.joints).length, 28);
  for (const [k, c] of Object.entries(h.clips)) assert.ok(c.seconds > 0.2 && c.frames > 2, k);
});

const half = () => 0.5;
test('a blow is remembered, retold weaker, forgiven with time', () => {
  const a = newMind(half), b = newMind(half), e = { id: 1, kind: 'ran', mag: 1, place: 'Кафе' };
  assert.ok(live(a, e, 'self', 0)); assert.ok(a.bond < -0.5 && a.fear > 0.5);
  assert.ok(gossip(a, b, 1)); assert.ok(b.bond < 0 && b.bond > a.bond); assert.ok(!gossip(a, b, 2)); assert.equal(top(b, 2).how, 'heard');
  const was = a.bond; calm(a, 600); assert.ok(a.bond > was && a.fear < 0.01); assert.ok(sorry(a, 600, 0)); assert.ok(a.bond > -0.1);
  for (let i = 2; i < 30; i++) remember(b, { id: i, kind: 'hit', mag: i / 30, how: 'saw' }, i); assert.equal(b.mems.length, 8);
});
test('phrases have no holes', () => { for (const k in SAY) for (let i = 0; i < 12; i++) for (const sex of ['f', 'm']) assert.doesNotMatch(phrase(k, { sex, hi: 'Салом!', news: 'а', place: 'б', goal: 'в', work: 'г' }), /[{}]|undefined/); });
const district = (memory = null) => {
  const c = parse(demoArea(LAT, LON), LAT, LON); c.lat = LAT; c.lon = LON; const w = new World(c), me = { ...w.freeSpot(0, 0), y: 0, yaw: 0, down: 0, car: null }, peds = Array.from({ length: 30 }, () => ({ alive: false }));
  const t = new Town(w, c, [], peds, me, {}, { memory }); t.start(13); return { w, me, peds, t, run: (s, each) => { for (let i = 0; i < s * 30; i++) { t.step(1 / 30); for (const p of peds) if (p.alive) { stepPed(p, 1 / 30, w, [], [], peds); each?.(p); } } } };
};
test('residents walk home round trees, go in and come out again', () => {
  const { w, peds, t, run } = district(), posts = []; for (const e of w.edges) for (let d = 9; d < e.len; d += 20) { const o = e.road.width / 2 + 1.1, x = e.a.x + ((e.b.x - e.a.x) * d - (e.b.z - e.a.z) * o) / e.len, z = e.a.z + ((e.b.z - e.a.z) * d + (e.b.x - e.a.x) * o) / e.len; if (!w.inside(x, z)) { w.post(x, z, 0.2); posts.push([x, z]); } }
  t.start(23.9); let went = 0, hit = 0, n = 0; const leave = t.leave.bind(t); t.leave = (p) => { if (p.entered) went++; leave(p); };
  run(260, (p) => { n++; if (!p.via) assert.ok(!w.inside(p.x, p.z)); if (p.stuck > 1) hit++; });
  assert.ok(went > 0, `went ${went}`); assert.ok(hit / n < 0.02); assert.ok(peds.filter((p) => p.alive).length >= t.want() - 2); assert.ok(hours(13).share > hours(3).share);
});
test('the district learns what the player did and remembers it next time', () => {
  const box = new Map(), memory = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }, { peds, t, run } = district(memory), p = peds.find((q) => q.alive && !q.via), r = p.who;
  t.event('ran', p, p.x, p.z, 1); assert.ok(r.mind.bond < -0.4 && t.guilty(r)); run(120);
  const know = t.people.filter((q) => q.mind.mems.length).length; assert.ok(know > 5, `know ${know}`); t.save();
  const next = district(memory).t; assert.equal(next.people[r.id].name, r.name); assert.ok(next.people[r.id].mind.bond < -0.2);
});
test('the way along the streets joins up', () => {
  const { w } = district(), from = w.walks.good[0].a, goal = w.walks.good.filter((e) => w.walks.route(from, e)).at(-1), way = w.walks.route(from, goal); let n = from; assert.ok(way.length > 3); assert.equal(way.at(-1), goal);
  for (const e of way) { assert.ok(n.out.includes(e)); n = e.a === n ? e.b : e.a; }
});

// ---- jumping and climbing
import { Parkour, probe, along, carTop } from '../js/parkour.js';
import { raise } from '../js/fences.js';
const wallAt = (h, rail = true, c = null) => { const w = new World(c || { buildings: [], roads: [], areas: [], trees: [] }); w.walls.add({ ax: -3, az: 1, bx: 3, bz: 1, rail, fence: rail, lo: -1e9, h, r: 0.1 }); return w; };
const man = (o) => ({ x: 0, z: 0, y: 0, yaw: 0, vx: 0, vz: 0, down: 0, ...o });
const mover = (w, me, cars = []) => { const log = [], p = new Parkour(me, w, cars, { play: (c) => c && log.push(c), sound: () => {}, tell: () => log.push('high'), hurt: (v, hard) => log.push(hard ? 'hard' : 'hurt') }); p.log = log;
  p.run = (s) => { for (let i = 0; i < s * 60; i++) { if (!p.step(1 / 60)) { me.x += me.vx / 60; me.z += me.vz / 60; w.push(me, 0.36); } if (!p.plan) { const was = me.vy || 0; w.settle(me, 1 / 60, p.feet()); p.landed(was); } } return me; }; return p; };

test('a low fence is vaulted, a higher wall is climbed, a tall one is out of reach', () => {
  for (const [h, kind, clip] of [[1, 'vault', 'vault'], [2, 'climb', 'climb'], [3, 'climb', 'climb']]) {
    const me = man(), p = mover(wallAt(h), me); assert.equal(probe(p.world, [], me).kind, kind); assert.equal(p.jump(), kind); p.run(4);
    assert.ok(me.z > 1.3 && Math.abs(me.y) < 1e-6 && !p.busy, `${h}: z ${me.z} y ${me.y}`); assert.equal(p.log[0], clip);
  }
  const me = man(), p = mover(wallAt(4), me); assert.equal(p.jump(), 'jump'); p.run(2); assert.ok(me.z < 1 && p.log[0] === 'high');
  assert.equal(probe(wallAt(1), [], man({ yaw: Math.PI })), null);
  for (const h of [1, 2, 3]) { const q = probe(wallAt(h), [], man()), a = along(q, 0), b = along(q, 1); assert.ok(Math.hypot(a.x, a.y, a.z) < 1e-6 && Math.abs(b.z - q.to.z) < 1e-6); }
});

test('a jump on the spot rises about a metre and a running one carries over the ground', () => {
  const me = man({ vz: 5 }), p = mover(empty, me); let top = 0; p.jump(); for (let i = 0; i < 60; i++) { p.run(1 / 60); top = Math.max(top, me.y); }
  assert.ok(top > 0.8 && top < 1.2, `${top}`); assert.equal(me.y, 0); assert.ok(me.z > 3);
});

test('a fall: a low one is free, a higher one hurts, a very high one knocks down', () => {
  for (const [h, want] of [[2, null], [5, 'hurt'], [9, 'hard']]) { const me = man({ y: h, vy: -0.1 }), p = mover(empty, me); p.run(3); assert.equal(p.log.find((l) => l === 'hurt' || l === 'hard') ?? null, want, `${h}`); assert.ok(me.y === 0 && !p.busy); }
});

test('one can stand on a car and on a low flat roof and get down again', () => {
  const c = { ...car(), x: 1.5, y: 0 }, me = man({ yaw: Math.PI / 2 }), p = mover(empty, me, [c]); assert.equal(p.jump(), 'hop'); p.run(2);
  assert.ok(Math.abs(me.y - carTop(c, me.x, me.z)) < 0.05, `${me.y}`);
  const b = { ring: [[-5, 1], [5, 1], [5, 11], [-5, 11]], holes: [], height: 3 }, w = new World({ buildings: [b], roads: [], areas: [], trees: [] }); w.roofs = () => null;
  const he = man(), q = mover(w, he); assert.equal(q.jump(), 'climb'); q.run(3); assert.ok(Math.abs(he.y - 3) < 0.01 && he.z > 1, `${he.y}`);
  he.yaw = Math.PI; he.vz = -3; q.run(3); assert.ok(he.y === 0 && he.z < 0.7, `${he.y} ${he.z}`);
});

test('fences from the map stop at streets and gates', () => {
  const road = { pts: [[0, -50], [0, 50]], width: 6, drive: true, type: 'residential' }, c = { buildings: [], roads: [road], areas: [], trees: [], fences: [{ pts: [[-30, 0], [30, 0]], kind: 'fence', height: 1.6 }], gates: [[20, 0]] }, w = new World(c), l = raise(c, w);
  assert.ok(l.length > 8); for (const p of l) { const x = (p.ax + p.bx) / 2; assert.ok(Math.abs(x) > 3 && Math.abs(x - 20) > 2, `${x}`); }
});

// ---- pavements and crossings
import { Walks, small } from '../js/walk.js';
const cityOf = (roads, more = {}) => new World({ buildings: [], areas: [], trees: [], roads: roads.map((r) => ({ width: 9, drive: true, kind: 'residential', name: '', ...r })), ...more });
const walker = (w, l, o = {}) => ({ x: l.a.x, z: l.a.z, y: 0, yaw: 0, from: l.a, to: l.b, edge: l, keep: 0.5, pace: 1.4, down: 0, scared: 0, stuck: 0, stun: 0, pause: 0, vx: 0, vz: 0, alive: true, hp: 100, ...o });

test('a street has two pavements; one gets over only at the junction', () => {
  const w = cityOf([{ pts: [[-600, 0], [0, 0]] }, { pts: [[0, 0], [600, 0]] }, { pts: [[0, 0], [0, 600]] }]), k = w.walks;
  assert.equal(k.zebras.length, 3); for (const l of k.good) for (const t of [0.1, 0.5, 0.9]) assert.ok(!k.busy(l.a.x + (l.b.x - l.a.x) * t, l.a.z + (l.b.z - l.a.z) * t));
  const a = k.near(-80, 6)[0][1], b = k.near(-80, -6)[0][1]; assert.notEqual(a, b); const way = k.route(a.a, b); assert.equal(way.filter((l) => l.kind === 'cross').length, 1); assert.ok(way.find((l) => l.kind === 'cross').zebra);
});
test('a crossing from the map is used in the middle of a street, an unpainted one has no zebra', () => {
  for (const [kind, n] of [['zebra', 1], ['plain', 0]]) { const w = cityOf([{ pts: [[-600, 0], [0, 0], [600, 0]] }], { crossings: [[0, 0, kind]] }); assert.equal(w.walks.zebras.length, n); assert.equal(w.walks.links.filter((l) => l.kind === 'cross').length, 1); }
  const c = parse({ elements: [{ type: 'node', lat: 38, lon: 68, tags: { highway: 'crossing', crossing: 'uncontrolled' } }] }, 38, 68); assert.equal(c.crossings[0][2], 'zebra'); assert.match(buildQuery(38, 68), /highway=crossing/);
});
test('at the kerb one waits for a car and then crosses', () => {
  const w = cityOf([{ pts: [[-600, 0], [0, 0], [600, 0]] }], { crossings: [[0, 0, 'zebra']] }), l = w.walks.links.find((e) => e.kind === 'cross'), p = walker(w, l, { hold: 0.2, held: 0 }), c = car({ x: -25, z: 0, yaw: Math.PI / 2, vx: 9 });
  for (let i = 0; i < 60; i++) { c.x += c.vx / 30; stepPed(p, 1 / 30, w, [c], [], []); } assert.ok(Math.hypot(p.x - l.a.x, p.z - l.a.z) < 0.2, 'waits');
  for (let i = 0; i < 300 && p.edge === l; i++) stepPed(p, 1 / 30, w, [], [], []); assert.notEqual(p.edge, l); assert.ok(Math.hypot(p.x - l.b.x, p.z - l.b.z) < 2.5);
});
test('residents keep off the roadway except on crossings', () => {
  const { w, run } = district(); let n = 0, on = 0; run(120, (p) => { n++; if (p.edge.kind !== 'cross' && w.walks.busy(p.x, p.z, 0.5)) on++; }); assert.ok(on / n < 0.01, `${on} of ${n}`);
});
test('after a fright people come back to the pavement', () => {
  const w = cityOf([{ pts: [[-600, 0], [600, 0]] }]), l = w.walks.good[0], p = walker(w, l, { x: 3, z: 0.5, lost: true }); for (let i = 0; i < 240; i++) stepPed(p, 1 / 30, w, [], [], []); assert.ok(!w.walks.busy(p.x, p.z), `${p.x} ${p.z}`);
});

// ---- traffic and city houses
import { Traffic, lanes } from '../js/traffic.js';
import { panelLand, keepLeft } from '../js/osm.js';

const avenue = (extra = {}) => {      // one straight street along the x axis, 14 m wide
  const city = parse({ elements: [{ type: 'way', id: 1, tags: { highway: 'primary', lanes: '4', ...extra }, geometry: [{ lat: 38.56, lon: 68.776 }, { lat: 38.56, lon: 68.784 }] }] }, 38.56, 68.78);
  return new World(city);
};
const run = (w, at, people = [], s = 12, opt = {}) => {
  let seed = 5; const cars = [], t = new Traffic(w, cars, { random: () => (seed = (seed * 16807) % 2147483647) / 2147483647, ...opt }), me = { x: 0, z: 200, y: 0 };
  for (const [e, dir, k, lane] of at) { const c = { x: 1e5, z: 1e5, y: 0, yaw: 0, vx: 0, vz: 0, steer: 0, spin: 0 }; cars.push(c); t.pool.push(c); const [x, z, yaw] = t.start(c, w.edges[e], dir, k, lane); Object.assign(c, { x, z, yaw, vx: Math.sin(yaw) * c.ai.v, vz: Math.cos(yaw) * c.ai.v }); }
  let hits = 0; for (let i = 0; i < s * 60; i++) { t.step(1 / 60, people, me, () => false); collideCars(cars, () => hits++); }
  return { cars, hits, t };
};

test('traffic keeps to its side of the street, and to the other one where that is the law', () => {
  const w = avenue(), { cars: [c] } = run(w, [[0, 1, 0.2, 0]], [], 8);
  assert.ok(c.x > -270 && c.ai.v > 5, 'it drives'); assert.ok(c.z > 0.8 && c.z < 6, `on the right, ${c.z}`);      // eastwards: the right hand is south
  const { cars: [q] } = run(w, [[0, 1, 0.2, 0]], [], 8, { left: true }); assert.ok(q.z < -0.8, `on the left, ${q.z}`);
  assert.ok(keepLeft(51.5, -0.12) && keepLeft(35.7, 139.7) && !keepLeft(38.56, 68.78) && !keepLeft(48.85, 2.35) && !keepLeft(40.75, -73.98));
});
test('a car stops before a person on the road and does not run into the one ahead', () => {
  const w = avenue(), man = { x: 0, z: lanes(w.edges[0].road)[0], y: 0, hx: 0, hz: 0 };
  const { cars, hits } = run(w, [[0, 1, 0.38, 0], [0, 1, 0.33, 0], [0, 1, 0.28, 0]], [man], 9);
  assert.equal(hits, 0); for (const c of cars) assert.ok(Math.hypot(c.x - man.x, c.z - man.z) > 2.3, 'nobody is touched');
});
test('a car left on the road is passed by', () => {
  const w = avenue(), z = lanes(w.edges[0].road)[0], left = { x: -60, z, y: 0, yaw: Math.PI / 2, vx: 0, vz: 0 };
  let seed = 9; const cars = [left], t = new Traffic(w, cars, { random: () => (seed = (seed * 16807) % 2147483647) / 2147483647 }), c = { x: 0, z: 0, y: 0, yaw: 0, vx: 0, vz: 0, steer: 0, spin: 0 };
  cars.push(c); t.pool.push(c); const [x, z0, yaw] = t.start(c, w.edges[0], 1, 0.3, 0); Object.assign(c, { x, z: z0, yaw, vx: Math.sin(yaw) * c.ai.v, vz: Math.cos(yaw) * c.ai.v });
  let hits = 0; for (let i = 0; i < 1200; i++) { t.step(1 / 60, [], { x: 0, z: 200 }, () => false); collideCars(cars, () => hits++); if (c.x > 0) break; }
  assert.equal(hits, 0); assert.ok(c.x > -50, `it went on, ${c.x}`);
});
test('panel houses belong to the former USSR only', () => {
  for (const p of [[38.56, 68.78], [55.75, 37.6], [41.3, 69.25], [59.4, 24.7], [43.1, 131.9]]) assert.ok(panelLand(...p), String(p));
  for (const p of [[40.75, -73.98], [48.85, 2.35], [41.0, 28.97], [35.7, 51.4], [39.9, 116.4], [25.2, 55.3]]) assert.ok(!panelLand(...p), String(p));
});

// ---- places and numbers collected by local people
import { squares, unpack, mergeLocal, numberHouses, samePlace, plates } from '../js/local.js';
import { projector } from '../js/osm.js';
import { existsSync } from 'node:fs';
import { GROUPS } from '../js/places.js';
test('local data: squares around the player, sane contents, no phones and no homes of named people', () => {
  const [lat, lon] = [40.2905, 69.6195], dir = new URL('../data/sogd/', import.meta.url), P = projector(lat, lon), names = squares(lat, lon);
  assert.ok(names.length >= 1 && names.length <= 4);
  const all = names.filter((n) => existsSync(new URL(n + '.json', dir))).map((n) => unpack(n, JSON.parse(readFileSync(new URL(n + '.json', dir))), P));
  const places = all.flatMap((a) => a.places), homes = all.flatMap((a) => a.homes);
  assert.ok(places.length > 50 && homes.length > 200);
  for (const p of places) { assert.ok(GROUPS[p.group], p.group); assert.ok(Math.abs(p.x) < 4000 && Math.abs(p.z) < 4000); }
  for (const n of JSON.parse(readFileSync(new URL('index.json', dir)))) for (const p of JSON.parse(readFileSync(new URL(n + '.json', dir))).p) {
    assert.doesNotMatch(p[2], /@|\d{7,}/); assert.doesNotMatch(p[2], /^Хонаи (Фирдавс|духтур|Болтухон)/); assert.ok(GROUPS[p[0]], p[0]);
  }
});
test('the same place on two maps is one place', () => {
  const q = { name: 'Саодат', local: 'Саодат', label: 'Аптека', group: 'pharmacy', x: 0, z: 0 }, p = (name, x, group = 'pharmacy', label = 'Аптека') => ({ name, x, z: 0, group, label });
  assert.ok(samePlace(p('Саодат дорухона', 30), q));
  assert.ok(!samePlace(p('Саодат дорухона', 200), q));
  assert.ok(!samePlace(p('Сино дорухона', 5), q));
  assert.ok(samePlace(p('Масҷид', 10, 'worship', 'Мечеть'), { name: 'Мечеть', local: 'Мечеть', label: 'Мечеть', group: 'worship', x: 0, z: 0 }));
  const c = { places: [q] };
  assert.deepEqual(mergeLocal(c, { places: [p('Саодат дорухона', 30), p('Сино дорухона', 5)] }), { added: 1, skipped: 1 });
});
test('a house takes the nearest number, and what the map says stays; the plate looks at the street', () => {
  const house = (id, x, number = '') => ({ id, ring: [[x, -20], [x, -10], [x + 10, -10], [x + 10, -20]], holes: [], height: 6, kind: 'yes', number, street: '' });
  const c = { buildings: [house(1, 0), house(2, 30, '5'), house(3, 60)], roads: [{ pts: [[-50, 0], [100, 0]], width: 7, drive: true, kind: 'residential', name: 'Ленин' }], areas: [], trees: [], places: [], fences: [], gates: [], crossings: [] };
  numberHouses(c, [{ number: '3', street: 'Ленин', x: 5, z: -14 }, { number: '3А', street: 'Ленин', x: -6, z: -14 }, { number: '77', street: 'Ленин', x: 35, z: -15 }, { number: '9', street: 'Ленин', x: 65, z: 30 }]);
  assert.deepEqual(c.buildings.map((b) => b.number), ['3', '5', '']);
  const l = plates(c, new World(c));
  assert.equal(l.length, 2); for (const p of l) { assert.ok(p.n[1] > 0.99, JSON.stringify(p.n)); assert.ok(p.z > -10 && p.z < -9.8); assert.ok(p.y > 2); }
});

import { claim, fenceOff, LANDMARKS, MARKET, STALLS } from '../js/landmarks.js';
test('a handmade place takes its plot, one can walk into the market, and counters stop you', () => {
  const at = LANDMARKS[0], c = parse({ elements: [{ type: 'way', id: 244834947, tags: { building: 'yes' }, geometry: [[0.0001, 0.0006], [0.0001, 0.001], [-0.0005, 0.001], [-0.0005, 0.0006]].map(([a, b]) => ({ lat: at.lat + a, lon: at.lon + b })) }] }, at.lat, at.lon);
  c.lat = at.lat; c.lon = at.lon; assert.equal(claim(c), 1);
  const mine = c.buildings.filter((b) => b.id === 244834947); assert.equal(mine.length, 1); assert.ok(mine[0].made);
  const w = new World(c); fenceOff(c, w); const { market, stands } = c.landmarks[0].plan;
  const walk = (x, z, dx, dz, n) => { const [a, b] = market.at(x, z), o = { x: a, z: b, y: 0 }, p = market.at(0, 0), q = market.at(dx, dz); for (let i = 0; i < n; i++) { o.x += (q[0] - p[0]) * 0.05; o.z += (q[1] - p[1]) * 0.05; w.push(o, 0.36); } return market.to(o.x, o.z); };
  assert.ok(walk(3.2, 30, 0, -1, 1500)[1] < -40, 'through the portal into the hall');
  assert.ok(walk(-30, 20, 0, -1, 800)[1] > 0, 'the front is solid');
  const s = STALLS[0]; assert.ok(walk(s[0], s[1] + 5.5, 0, -1, 200)[1] > s[1] + s[3] / 2, 'a counter is solid');
  for (const [x, z] of stands) { const o = { x, z, y: 0 }; w.push(o, 0.3); assert.ok(Math.hypot(o.x - x, o.z - z) < 0.4, 'people stand clear of the counters'); const [a, b] = market.to(x, z); assert.ok(Math.abs(a) < MARKET.hall && b < MARKET.front); }
});
test('elsewhere no place is claimed', () => { const c = parse(demoArea(LAT, LON), LAT, LON); c.lat = LAT; c.lon = LON; const n = c.buildings.length; assert.equal(claim(c), 0); assert.equal(c.buildings.length, n); });
test('the old town of Khujand: every place is solid where it should be and its steps can be climbed', () => {
  for (const [name, axis, from, stop, up] of [['fortress', 'gate', 15, 2.6, 0.5], ['theatre', 'front', 12, -5.6, 1.9], ['kamol', 'axis', 18, 2.8, 1.2], ['somoni', 'axis', 12, 2.3, 0.8], ['arbob', 'axis', 12, -4.1, 1.3]]) {
    const at = LANDMARKS.find((l) => l.name === name), c = parse({ elements: [] }, at.lat, at.lon); c.lat = at.lat; c.lon = at.lon; claim(c);
    const w = new World(c); fenceOff(c, w); const f = c.landmarks.find((l) => l.name === name).plan[axis], [x, z] = f.at(0, from), o = { x, z, y: 0, vx: 0, vz: 0 }, p = f.at(0, 0), q = f.at(0, -1);
    for (let i = 0; i < 500; i++) { o.x += (q[0] - p[0]) * 0.05; o.z += (q[1] - p[1]) * 0.05; w.push(o, 0.36); w.settle(o, 0.016); }
    assert.ok(Math.abs(f.to(o.x, o.z)[1] - stop) < 0.7, `${name}: stopped at ${f.to(o.x, o.z)}`); assert.ok(o.y > up, `${name}: height ${o.y}`);
  }
});
test('the stele with the crown: its stairs lead up to the podium, its front and its legs are solid', () => {
  const at = LANDMARKS.find((l) => l.name === 'istiqlol'), c = parse({ elements: [] }, at.lat, at.lon); c.lat = at.lat; c.lon = at.lon; claim(c);
  const w = new World(c); w.roofs = () => []; fenceOff(c, w); const f = c.landmarks.find((l) => l.name === 'istiqlol').plan.axis;
  const walk = (x, z, dx, dz, n) => { const [a, b] = f.at(x, z), o = { x: a, z: b, y: 0, vx: 0, vz: 0 }, p = f.at(0, 0), q = f.at(dx, dz); for (let i = 0; i < n; i++) { o.x += (q[0] - p[0]) * 0.05; o.z += (q[1] - p[1]) * 0.05; w.push(o, 0.36); w.settle(o, 0.016); } return [...f.to(o.x, o.z), o.y]; };
  for (const s of [1, -1]) { const e = walk(s * 31, 12.4, -s, 0, 380); assert.ok(Math.abs(e[0]) < 16 && Math.abs(e[2] - 4.5) < 0.1, `up the stairs: ${e}`); }
  const e = walk(0, 30, 0, -1, 500); assert.ok(e[1] > 17 && e[2] < 0.1, `the front: ${e}`);
});
import { settleFlats, wallLoggias, split, size } from '../js/flats.js';
test('long narrow blocks of Khujand become its five- and nine-storey houses, others and other towns do not', () => {
  const town = (lat, lon) => { const b = (id, x, z, l, w, more = {}) => ({ id, ring: [[x, z + w], [x + l, z + w], [x + l, z], [x, z]], holes: [], kind: 'apartments', height: 19, guessed: true, tagged: false, ...more });
    return { lat, lon, roads: [], areas: [], trees: [], places: [], fences: [], crossings: [], gates: [], buildings: [b(1, 0, 0, 72, 12), b(2, 0, 40, 72, 12, { tagged: true, guessed: false, height: 28 }), b(3, 0, 80, 20, 20), b(4, 0, 120, 60, 12, { kind: 'school' }), b(5, 0, 160, 50, 12, { tagged: true, guessed: false, height: 13.2 }), b(6, 0, 200, 21.2, 10.8)] }; };
  const c = town(40.2933, 69.5935); assert.equal(settleFlats(c), 4); assert.deepEqual(c.buildings.map((b) => b.flats), [5, 9, 0, 0, 5, 9]); assert.ok(c.buildings[5].height > 27 && c.buildings[1].height === 28);
  assert.ok(Math.abs(c.buildings[0].height - 16.15) < 0.01); assert.equal(c.buildings[4].height, 13.2, 'known storeys stay'); assert.equal(settleFlats(town(38.57, 68.78)), 0);
  const s = size([[0, 0], [60, 0], [60, 12], [12, 12], [12, 60], [0, 60]]); assert.ok(Math.abs(s.W - 12.5) < 1.5, 'the width of a block with a corner');
  const p = split(72); assert.ok(p[0].a === 0 && Math.abs(p.at(-1).b - 1) < 1e-9 && !p[0].out && p[1].out); assert.equal(split(10), null);
  const w = new World(c); wallLoggias(c, w); const o = { x: 72 * (p[1].a + p[1].b) / 2, z: 15, y: 0 }; for (let i = 0; i < 90; i++) { o.z -= 0.05; w.push(o, 0.3); } assert.ok(o.z > 13.1, 'a loggia is solid');
});
import { weak } from '../js/crowd.js';
test('a weak line is noticed', () => {
  const e = (kb, a, b) => ({ transferSize: kb * 1000, startTime: a, responseEnd: b });
  assert.equal(weak([e(160, 0, 300), e(170, 100, 700)]), false); assert.equal(weak([e(160, 0, 3000), e(170, 100, 5000)]), true); assert.equal(weak([e(0, 0, 9), e(0, 0, 9)]), false);
});
