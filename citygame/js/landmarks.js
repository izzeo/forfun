// Real places built by hand from photographs. Here are only their plots: what they replace on the map
// and where one can walk. The shapes are in their own files and arrive when the place is near.
import { projector, cleanRing, inRing, HALF } from './osm.js';

// a place has its own axes: z towards the viewer who faces the front, x to their right, y up
export function frame(ox, oz, outX, outZ) {
  const l = Math.hypot(outX, outZ), zx = outX / l, zz = outZ / l;
  return { ox, oz, zx, zz, at: (x, z) => [ox + zz * x + zx * z, oz - zx * x + zz * z], to: (X, Z) => [(X - ox) * zz - (Z - oz) * zx, (X - ox) * zx + (Z - oz) * zz] };
}
export const octagon = (x, z, r, turn = Math.PI / 8) => Array.from({ length: 8 }, (_, i) => [x + Math.cos(i * Math.PI / 4 + turn) * r, z + Math.sin(i * Math.PI / 4 + turn) * r]);

// ---- Panjshanbe square in Khujand. Metres from this point, as OpenStreetMap has them.
const AT = { lat: 40.2787, lon: 69.6318 };
export const MARKET = { half: 41, portal: 12.5, hall: 24, front: -14.4, back: -122, deep: -137, door: 3.5, niche: 10.6, nicheZ: -3.5, rows: [5.6, 16.8], step: 4.5 };
export function marketRing() {
  const m = MARKET, side = (s) => {
    const p = [[s * m.half, 0], [s * m.portal, 0], [s * m.niche, -1.6]];
    for (let a = 0; a <= 70; a += 10) p.push([s * Math.cos(a * Math.PI / 180) * m.niche, m.nicheZ - Math.sin(a * Math.PI / 180) * m.niche]);
    return [...p, [s * m.door, m.front], [s * m.hall, m.front], [s * m.hall, m.back]];
  };
  return [...side(1), ...side(-1).reverse(), [-m.half, m.deep], [m.half, m.deep]];
}
export const TOMB = [[8.4, 18.3], [11.5, 12], [11.5, -12], [8.4, -18.3], [-8.4, -18.3], [-11.5, -12], [-11.5, 12], [-8.4, 18.3]];
export const STALLS = (() => {      // counters inside the hall: x, z, width, depth
  const out = [];
  for (let z = -23; z > -118; z -= 9) for (const [x, w] of [[0, 4.6], [-11.2, 5.4], [11.2, 5.4]]) out.push([x, z, w, 5.6]);
  for (let z = -20.5; z > -118; z -= 9) for (const s of [-1, 1]) out.push([s * 22.4, z, 1.6, 5.4]);
  return out;
})();
export const KIOSKS = [-36, -30, -24, -18, 18, 24, 30, 36].map((x) => [x, 13.6]);      // the green roofs before the market

const PANJSHANBE = {
  name: 'panjshanbe', ...AT, reach: 260, load: () => import('./panjshanbe.js'),
  plan(P0) {
    const shift = (r) => r.map(([x, z]) => [x + P0[0], z + P0[1]]), F = (x, z, a, b) => frame(x + P0[0], z + P0[1], a, b);
    const market = F(50.5, -76.7, -0.995, -0.1), tomb = F(-87.6, -77.9, 0.961, -0.276), mosque = F(-82.5, -14.5, -0.238, -0.971), put = (f, r) => r.map((p) => f.at(...p));
    const school = shift([[-124, -128], [-83, -139], [-79, -124], [-120, -113]]);
    const prayer = shift([[-143.9, -44.7], [-129.5, 13.6], [-109.3, 8.6], [-108, 13.6], [-60.3, 1.9], [-59.4, 5.5], [-49.8, 3.2], [-55.4, -19.4], [-66, -16.8], [-97.5, -9.2], [-102, -8.1], [-109.1, -36.9], [-75.3, -45.1], [-79.1, -60.5], [-99.1, -55.7]]);
    const minarets = [[-62, -23], [-101.1, -98]].map(([x, z]) => shift([[x, z]])[0]), fountain = shift([[-7.5, -65]])[0], pool = shift([[-73.1, -31.2]])[0];
    const houses = [
      { id: 244834947, ring: put(market, marketRing()), height: 17, kind: 'retail', use: 'shop' },
      ...[1, -1].map((s) => ({ ring: put(market, octagon(s * 17, 1.4, 5.6)), height: 10 })),
      ...[1, -1].map((s) => ({ ring: put(market, [[s * 41, 5], [s * 46.5, 5], [s * 46.5, -6.5], [s * 41, -6.5]]), height: 12 })),
      { id: 591294642, ring: put(tomb, TOMB), height: 8.6, kind: 'civic', use: 'worship' },
      { id: 288805595, ring: prayer, height: 8.4, kind: 'mosque', use: 'worship', faith: 'muslim' },
      { id: 288806206, ring: school, height: 8.6, kind: 'university', use: 'school' },
      ...minarets.map(([x, z]) => ({ ring: octagon(x, z, 2.3), height: 18, kind: 'tower' })),
      { ring: octagon(...fountain, 8.6), height: 0.75 }, { ring: octagon(...pool, 3.3), height: 0.7 },
    ];
    const square = shift([[-36.5, -4.9], [24.1, 3.7], [46.4, -36], [54.6, -117.4], [40, -126.6], [-52.8, -126.4], [-55.8, -99.4]]);
    const court = shift([[-148.5, -80.4], [-159.4, -116.9], [-123.9, -128.4], [-82.8, -139.2], [-71.7, -143.1], [-62.7, -121.9], [-55.8, -99.4], [-36.5, -4.9], [-38.9, 0.8], [-46.8, 8.3], [-145, 24], [-165, -33.5]]);
    const hall = put(market, [[24, -14.4], [24, -122], [-24, -122], [-24, -14.4]]);
    const mast = [[-34, -18], [-34, -52], [-34, -86], [-30, -112], [6, -18], [10, -112]].map((p) => shift([p])[0]);
    const look = (x, z, dx, dz, seller) => { const a = market.at(x, z), b = market.at(x + dx, z + dz); return [...a, Math.atan2(b[0] - a[0], b[1] - a[1]), seller]; };
    const stands = STALLS.flatMap(([x, z, w, d], i) => Math.abs(x) > 20 ? [look(x - Math.sign(x) * 1.5, z + 1, Math.sign(x), 0, 0)] : [look(x - 1, z - d / 2 - 0.55, 0, 1, 1), ...(i % 2 ? [look(x + 1.2, z - d / 2 - 0.55, 0, 1, 1)] : []), look(x + (i % 3 ? 1 : -1) * (w / 2 + 0.6), z + (i % 5) - 2, i % 3 ? -1 : 1, 0, 0)]);
    return { market, tomb, stands, mosque, school, prayer, minarets, fountain, pool, houses, square, court, hall, mast, mulberry: shift([[-41.1, 10.1]])[0],
      gone: [244834947, 288805595, 288806206], bare: [square, court, put(market, marketRing()), hall],
      counters: [...STALLS.map(([x, z, w, d]) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]]), ...KIOSKS.map(([x, z]) => [[x - 1.6, z - 1.1], [x + 1.6, z - 1.1], [x + 1.6, z + 1.1], [x - 1.6, z + 1.1]])].map((r) => put(market, r)),
      posts: [...MARKET.rows.flatMap((x) => [x, -x]).flatMap((x) => Array.from({ length: 23 }, (_, i) => [x, -18 - i * MARKET.step])), [4.9, 6], [-4.9, 6]].map((p) => market.at(...p)) };
  },
};
export const LANDMARKS = [PANJSHANBE];

// Takes the plots of the places out of the map data and puts their own walls there.
export function claim(city) {
  const P = projector(city.lat, city.lon); city.landmarks = []; city.bare = [];
  for (const m of LANDMARKS) {
    const at = P(m);
    if (Math.abs(at[0]) > HALF + 120 || Math.abs(at[1]) > HALF + 120) continue;
    const plan = m.plan(at), mid = (r) => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
    city.buildings = city.buildings.filter((b) => !plan.gone.includes(b.id) && !(b.found && plan.bare.some((r) => inRing(...mid(b.ring), r) || b.ring.some((p) => inRing(...p, r)))));
    plan.houses.forEach((h, i) => city.buildings.push({ id: 9e9 + i, holes: [], kind: 'yes', color: null, skin: '', number: '', street: '', ...h, ring: cleanRing(h.ring, true), made: true }));
    city.areas.push({ kind: 'paved', ring: cleanRing(plan.court, true) }, { kind: 'paved', ring: cleanRing(plan.square, true) });
    city.trees = city.trees.filter(([x, z]) => !inRing(x, z, plan.hall)); city.bare.push(plan.hall);
    (city.giants ||= []).push([...plan.mulberry, 13]);
    city.landmarks.push({ ...m, at, plan });
  }
  return city.landmarks.length;
}
// counters and columns one cannot walk through
export function fenceOff(city, world) {
  for (const { plan } of city.landmarks || []) {
    for (const r of plan.counters) r.forEach((p, i) => { const q = r[(i + 1) % r.length]; world.walls.add({ ax: p[0], az: p[1], bx: q[0], bz: q[1], rail: true, lo: -1e9, h: world.relief.at(...p) + 1.05 }); });
    for (const [x, z] of plan.posts) world.post(x, z, 0.42, world.relief.at(x, z));
    for (const [x, z] of plan.mast) world.post(x, z, 0.16, world.relief.at(x, z));
  }
}
