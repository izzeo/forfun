import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, joinWays, area, clipSeg, buildQuery, buildingHeight, askAny, HALF } from '../js/osm.js';
import { World, stepCar, carSpeed, placePed, stepPed, collideCars } from '../js/world.js';
import { demoArea } from '../js/demo.js';
import { Relief, decodePng } from '../js/relief.js';
import { deflateSync } from 'node:zlib';

const LAT = 38.56, LON = 68.78;
const city = parse(demoArea(LAT, LON), LAT, LON);
const car = (o) => ({ x: 0, z: 0, yaw: 0, vx: 0, vz: 0, steer: 0, spin: 0, ...o });
const empty = new World({ buildings: [], roads: [], areas: [], trees: [] });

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
