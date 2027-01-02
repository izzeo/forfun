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
      gone: [244834947, 288805595, 288806206], bare: [square, court, put(market, marketRing()), hall], paved: [court, square],
      counters: [...STALLS.map(([x, z, w, d]) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]]), ...KIOSKS.map(([x, z]) => [[x - 1.6, z - 1.1], [x + 1.6, z - 1.1], [x + 1.6, z + 1.1], [x - 1.6, z + 1.1]])].map((r) => put(market, r)),
      posts: [...MARKET.rows.flatMap((x) => [x, -x]).flatMap((x) => Array.from({ length: 23 }, (_, i) => [x, -18 - i * MARKET.step])), [4.9, 6], [-4.9, 6]].map((p) => market.at(...p)) };
  },
};

// ---- the old town: the fortress with the museum, the theatre, the poet's mausoleum; and Somoni across the river
const local = (P0) => ({ shift: (r) => r.map(([x, z]) => [x + P0[0], z + P0[1]]), F: (x, z, a, b) => frame(x + P0[0], z + P0[1], a, b) });
const disc = (x, z, r, n = 20) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * Math.PI * 2) * r, z + Math.sin(i / n * Math.PI * 2) * r]);
const clamp = (v) => Math.max(0, Math.min(1, v));
const FORTRESS = {
  name: 'fortress', lat: 40.2853, lon: 69.6178, load: () => import('./khujand.js'),
  plan(P0) {
    const { shift, F } = local(P0), gate = F(41.6, 17.15, 0.885, 0.466), put = (r) => r.map((p) => gate.at(...p));
    const towers = [[...gate.at(-10.1, 0), 4.7, 12.4], [...gate.at(10.1, 0), 4.7, 12.4], [...shift([[29.3, -42.7]])[0], 4.1, 10]];
    const keep = shift([[12.7, 14.7], [16, 26.7], [41.7, 19], [44.3, 14.8], [36.5, -11.3], [24.4, -7.6], [27.5, 3.5], [23.3, 11.2]]);
    const wall = shift([[-8.7, -109.5], [-4.5, -110.8], [-2.6, -104.5], [15.2, -45.1], [23.4, -47.6], [34.4, -10.7], [28.8, -9], [19.4, -40.3], [12.7, -38.3]]);
    const old = shift([[-22.1, -36.2], [-17, -37.7], [-18.2, -41.9], [-7.1, -45.1], [-5.6, -40.1], [-0.4, -41.6], [7.1, -15.5], [10.6, -16.4], [18.2, 10.1], [14, 11.4], [21.3, 37.1], [17.8, 38.1], [19, 42.5], [7, 46], [5.7, 41.5], [2.3, 42.5], [-5.1, 16.6], [-11.5, 18.4], [-18.7, -6.7], [-14, -8.1]].map(([x, z]) => [x - 134.1, z - 48.9]));
    const court = shift([[10, 29], [42, 17], [42, -12], [56, -18], [58, 12], [67, 33], [57, 43], [46, 50], [14, 41]]);
    return { gate, towers, keep, wall, old, court, lamps: [[-7, 9], [7, 9], [-16, 9], [16, 9]].map((p) => gate.at(...p)),
      houses: [{ id: 384966989, ring: keep, height: 7.8, kind: 'civic', use: 'museum' }, { ring: put([[-9, 1.2], [9, 1.2], [9, -3], [-9, -3]]), height: 8.2 }, { ring: put([[-4.3, 2.6], [4.3, 2.6], [3.4, 0], [-3.4, 0]]), height: 9.2 },
        ...towers.map(([x, z, r, h]) => ({ ring: disc(x, z, r - 0.5, 14), height: h })), { ring: wall, height: 5.6 }, { id: 1376079325, ring: old, height: 6.2 }],
      gone: [384966989, 384966990, 384966991, 1376079325, 384966992, 384966995], bare: [court], paved: [court],
      rise: (X, Z) => { const [x, z] = gate.to(X, Z); return 1.05 * Math.min(clamp((7.6 - z) / 2.4), clamp((8.6 - Math.abs(x)) / 1.6)) * (z > -4 ? 1 : 0); } };
  },
};
const THEATRE = {
  name: 'theatre', lat: 40.28368, lon: 69.61927, load: () => import('./khujand.js'),
  plan(P0) {
    const { shift, F } = local(P0), front = F(-2.75, -38.5, -0.08, -0.997), put = (r) => r.map((p) => front.at(...p)), [fx, fz] = shift([[-13.4, -113.9]])[0];
    const body = put([[-15, -2.4], [-10.4, -2.4], [-10.4, -5.6], [10.4, -5.6], [10.4, -2.4], [15, -2.4], [15, -76.6], [-15, -76.6]]), stairs = put([[-15, -3], [15, -3], [15, 7], [-15, 7]]);
    return { front, body, fountain: [fx, fz], houses: [{ id: 77766215, ring: body, height: 13.4, kind: 'civic', use: 'culture' }, { ring: disc(fx, fz, 8.1, 20), height: 0.95 }, { ring: disc(fx, fz, 3.7, 14), height: 2.2 }],
      gone: [77766215], bare: [stairs, disc(fx, fz, 11.5)], paved: [put([[-16, -2], [16, -2], [16, 9], [-16, 9]]), disc(fx, fz, 12.6, 28)],
      posts: [[-7.1, -1], [-4.3, -1], [-1.45, -1], [1.45, -1], [4.3, -1], [7.1, -1], [-10, -1], [10, -1]].map((p) => front.at(...p)),
      rise: (X, Z) => { const [x, z] = front.to(X, Z); return Math.abs(x) < 10.6 && z > -6 ? 2 * clamp((5.4 - z) / 4.6) : 0; } };
  },
};
const KAMOL = {
  name: 'kamol', lat: 40.28762, lon: 69.61372, load: () => import('./khujand.js'),
  plan(P0) {
    const { shift, F } = local(P0), yard = shift([[-5.8, -10.6], [3.3, -11.8], [10.6, -6.2], [11.8, 2.9], [6.2, 10.2], [-2.9, 11.3], [-10.2, 5.8], [-11.4, -3.3]]), axis = F(0.1, -0.3, 0.13, 0.99), [cx, cz] = [axis.ox, axis.oz];
    return { axis, yard, houses: [{ ring: octagon(cx, cz, 3.1, Math.PI / 8 - 0.13), height: 7.4, use: 'worship' }], gone: [1376080044], bare: [disc(cx, cz, 14)], paved: [disc(cx, cz, 13.2, 24)],
      posts: Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) * Math.PI / 4; return axis.at(Math.sin(a) * 7.5, Math.cos(a) * 7.5); }),
      rise: (X, Z) => 1.5 * clamp((11.9 - Math.hypot(X - cx, Z - cz)) / 2.9) };
  },
};
const SOMONI = {
  name: 'somoni', lat: 40.29535, lon: 69.61568, load: () => import('./khujand.js'),
  plan(P0) {
    const { F } = local(P0), axis = F(0, 0, 0.49, 0.87), sq = (r) => [[-r, -r], [r, -r], [r, r], [-r, r]].map((p) => axis.at(...p));
    return { axis, houses: [{ ring: sq(2.3), height: 12.6 }], gone: [], bare: [disc(...axis.at(0, 0), 15)], paved: [disc(...axis.at(0, 0), 13, 28)],
      rise: (X, Z) => { const [x, z] = axis.to(X, Z); return 0.9 * clamp((6.4 - Math.max(Math.abs(x), Math.abs(z))) / 1.8); } };
  },
};

// the palace of Arbob on its hill, with the cascade and the peacock fountain in the park
const ARBOB = {
  name: 'arbob', lat: 40.26926, lon: 69.69203, load: () => import('./arbob.js'),
  plan(P0) {
    const { F } = local(P0), axis = F(-0.3, -4.15, -0.644, -0.765), put = (r) => r.map((p) => axis.at(...p)), box = (a, b, c, d) => put([[a, b], [c, b], [c, d], [a, d]]), vase = axis.at(-1.5, 148);
    const lamps = [[-7, 14], [7, 14], [-7, 34], [7, 34], [-7, 56], [7, 56], [-12, 80], [9, 80], [-12, 104], [9, 104], [-12, 124], [9, 124]].map((p) => axis.at(...p)), pools = [96, 104, 112, 120].map((z) => box(-4.5, z - 2.8, 1.5, z + 2.8));
    return { axis, vase, lamps, pools, houses: [
      { id: 342876311, ring: put([[-13, -4.5], [13, -4.5], [13, -17.5], [12.5, -65], [15, -65], [15, -78.5], [-16, -78.5], [-16, -65], [-13, -65], [-13, -17.5]]), height: 10.5, kind: 'civic', use: 'culture' },
      ...[1, -1].flatMap((s) => [{ ring: box(s * 13, -2.7, s * 50.8, -18.5), height: 8.4 }, { ring: box(s * 38.2, -2.7, s * 50.8, 22), height: 8.4 }, { ring: box(s * 34.8, 22, s * 54.6, 33), height: 9 }, { ring: box(s * 8.4, -4.5, s * 13, 0), height: 10 }]),
      ...pools.map((ring) => ({ ring, height: 0.55 })), { ring: disc(...vase, 6.4, 20), height: 1.5 }],
      gone: [342876311], lawn: [box(5.5, 7, 37, 74), box(-37, 7, -5.5, 74)], bare: [box(-38, -3, 38, 76), box(-32, 72, 32, 82), box(-11, 76, 8, 128), disc(...vase, 15)], paved: [box(-5.5, 0, 5.5, 78), box(-30, 74, 30, 80), box(-11, 78, 8, 130), disc(...vase, 21, 32), box(-34, 2, 34, 7)],
      posts: [-8, -4.8, -1.6, 1.6, 4.8, 8].map((x) => axis.at(x, -0.8)),
      rise: (X, Z) => { const [x, z] = axis.to(X, Z); return Math.abs(x) < 9 && z > -5 && z < 6 ? 1.4 * clamp((4.6 - z) / 3.4) : 0; } };
  },
};
// the stele with the crown («Тоҷ», the Istiqlol complex) in the middle of its roundabout
export const TAJ = { podium: 4.5, front: 17, stair: [19, 29, 10.4, 14.5], legs: [45, 90, 135, 225, 270, 315].map((a) => a * Math.PI / 180), gap: [1, 9, 10, 99],
  ring: [[14.5, 17], [19, 14.5], [19.6, 10.4], [22, 5], [22, -5], [18, -14], [9, -20], [-9, -20], [-18, -14], [-22, -5], [-22, 5], [-19.6, 10.4], [-19, 14.5], [-14.5, 17]] };
const STELE = {
  name: 'istiqlol', lat: 40.30205, lon: 69.61408, load: () => import('./istiqlol.js'),
  plan(P0) {
    const { F } = local(P0), axis = F(-1, -2.5, 0.18, 1), put = (r) => r.map((p) => axis.at(...p)), [sx, ex, za, zb] = TAJ.stair;
    const strip = (a, r0, r1, w) => { const s = Math.sin(a), c = Math.cos(a); return put([[r0, w], [r1, w], [r1, -w], [r0, -w]].map(([r, d]) => [s * r + c * d, c * r - s * d])); };
    const lamps = [[-13, 27], [13, 27], [-9, 41], [9, 41], [-31, 18], [31, 18], [-30, -14], [30, -14]].map((p) => axis.at(...p));
    return { axis, lamps, houses: [{ ring: put(TAJ.ring), height: TAJ.podium, kind: 'civic' }, ...TAJ.legs.map((a) => ({ ring: strip(a, 3.7, 16.9, 1.2), height: 37 })), { ring: disc(...axis.at(0, 0), 2.2, 12), height: 50 }],
      gone: [], bare: [disc(...axis.at(0, 0), 33), put([[-14, 15], [14, 15], [14, 50], [-14, 50]])], paved: [disc(...axis.at(0, 0), 31, 36), put([[-12, 20], [12, 20], [12, 49], [-12, 49]])],
      posts: lamps, counters: [1, -1].flatMap((s) => [za, zb].map((z) => put([[s * sx, z - 0.1], [s * ex, z - 0.1], [s * ex, z + 0.1], [s * sx, z + 0.1]]))),
      // a little over the edge, so that uneven ground does not stop anyone at the top step
      rise: (X, Z) => { const [x, z] = axis.to(X, Z), a = Math.abs(x); return a > 18 && z > za && z < zb ? (TAJ.podium + 0.2) * clamp((ex - a) / (ex - sx - 0.6)) : 0; } };
  },
};
export const LANDMARKS = [PANJSHANBE, FORTRESS, THEATRE, KAMOL, SOMONI, ARBOB, STELE];

// Takes the plots of the places out of the map data and puts their own walls there.
export function claim(city) {
  const P = projector(city.lat, city.lon); city.landmarks = []; city.bare = [];
  for (const m of LANDMARKS) {
    const at = P(m);
    if (Math.abs(at[0]) > HALF + 120 || Math.abs(at[1]) > HALF + 120) continue;
    const plan = m.plan(at), mid = (r) => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
    city.buildings = city.buildings.filter((b) => !plan.gone.includes(b.id) && !(b.found && plan.bare.some((r) => inRing(...mid(b.ring), r) || b.ring.some((p) => inRing(...p, r)))));
    plan.houses.forEach((h, i) => city.buildings.push({ id: 9e9 + city.landmarks.length * 100 + i, holes: [], kind: 'yes', color: null, skin: '', number: '', street: '', ...h, ring: cleanRing(h.ring, true), made: true }));
    for (const r of plan.lawn || []) city.areas.push({ kind: 'grass', ring: cleanRing(r, true) });
    for (const r of plan.paved) city.areas.push({ kind: 'paved', ring: cleanRing(r, true) });
    city.fences = (city.fences || []).filter((f) => !plan.gone.includes(f.id));
    const clear = plan.hall ? [plan.hall] : plan.bare; city.trees = city.trees.filter(([x, z]) => !clear.some((r) => inRing(x, z, r))); city.bare.push(...clear);
    if (plan.mulberry) (city.giants ||= []).push([...plan.mulberry, 13]);
    city.landmarks.push({ ...m, at, plan });
  }
  return city.landmarks.length;
}
// counters and columns one cannot walk through
export function fenceOff(city, world) {
  for (const { plan } of city.landmarks || []) {
    if (plan.rise) (world.rises ||= []).push(plan.rise);
    for (const r of plan.counters || []) r.forEach((p, i) => { const q = r[(i + 1) % r.length]; world.walls.add({ ax: p[0], az: p[1], bx: q[0], bz: q[1], rail: true, lo: -1e9, h: world.relief.at(...p) + 1.05 }); });
    for (const [x, z] of plan.posts || []) world.post(x, z, 0.42, world.relief.at(x, z));
    for (const [x, z] of plan.mast || []) world.post(x, z, 0.16, world.relief.at(x, z));
  }
}
