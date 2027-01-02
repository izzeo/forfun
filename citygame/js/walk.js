// Where people walk: pavements on both sides of every street, corners, footpaths and crossings.
// Crossings come from the map; where it has none they are at the junctions. Numbers only, zebras are drawn in scene.js.
import { inRing } from './osm.js';
export const small = (r) => /service|track/.test(r.kind || ''), calmStreet = (r) => small(r) || r.kind === 'living_street';
const LIM = 500, PAVE = 1.1;
const key = (x, z) => `${x.toFixed(1)},${z.toFixed(1)}`;
// how far from the axis of a street its walkers are
export const offset = (r) => Math.min(r.width / 2 + (small(r) ? 0.1 : PAVE), r.deck ? r.half - 0.5 : 99);

export class Walks {
  constructor(world) {
    this.world = world; this.links = []; this.zebras = []; this.cells = new Map(); this.blocks = new Map();
    world.boxes.forEach((q, i) => { for (let x = Math.floor((q[0] - 1) / 24); x <= Math.floor((q[2] + 1) / 24); x++) for (let z = Math.floor((q[1] - 1) / 24); z <= Math.floor((q[3] + 1) / 24); z++) { const k = `${x},${z}`; if (this.blocks.has(k)) this.blocks.get(k).push(i); else this.blocks.set(k, [i]); } });
    const marks = new Map(); for (const [x, z, kind] of world.city.crossings || []) marks.set(key(x, z), kind);
    const joints = new Map(), cuts = new Map(), at = (x, z) => ({ x, z, out: [] });
    const dir = (e, n) => { const o = e.a === n ? e.b : e.a; return [(o.x - n.x) / e.len, (o.z - n.z) / e.len]; };
    const isNear = (x, z, map = false) => this.zebras.some((q) => { if (map && !q.map) return false; const a = x - q.x, b = z - q.z; return Math.abs(a) < 22 && Math.abs(b) < 22 && Math.abs(a * q.dx + b * q.dz) < (q.map ? 18 : 6) && Math.abs(a * q.dz - b * q.dx) < 2.5; });
    const later = [], cross = (p, q, road, zebra, extra) => this.join(p, q, 'cross', road, extra, zebra);

    // corners: between two neighbouring streets of a node lies one corner, shared by their pavements
    for (const n of world.nodes.values()) {
      const arms = n.out.filter((e) => e.road.drive).map((e) => { const [x, z] = dir(e, n); return { e, x, z, f: Math.atan2(z, x), o: offset(e.road) }; }).sort((a, b) => a.f - b.f);
      const ports = new Map(), feet = n.out.filter((e) => !e.road.drive), paths = []; joints.set(n, { ports, paths });
      if (!arms.length) { paths.push({ p: this.clear(at(n.x, n.z)) }); continue; }
      const sectors = arms.map((a, i) => {
        const b = arms[(i + 1) % arms.length], turn = arms.length === 1 ? Math.PI * 2 : (b.f - a.f + Math.PI * 2) % (Math.PI * 2), s = Math.sin(turn); let p, q;
        if (turn > 5.2 || (arms.length > 1 && turn < 0.35)) {      // the end of a street, or two that run almost together: each keeps its own corner
          p = at(n.x - a.z * a.o, n.z + a.x * a.o); q = at(n.x + b.z * b.o, n.z - b.x * b.o); if (turn > 5.2) this.join(p, q, 'walk', a.e.road, 0);
        } else {
          let x, z; if (Math.abs(s) < 0.3) { const o = Math.max(a.o, b.o), l = Math.hypot(a.x - b.x, a.z - b.z) || 1; x = (-(a.z - b.z) / l) * o; z = ((a.x - b.x) / l) * o; } else { x = (b.o * a.x + a.o * b.x) / s; z = (b.o * a.z + a.o * b.z) / s; }
          const l = Math.hypot(x, z), most = 2.2 * Math.max(a.o, b.o); if (l > most) { x *= most / l; z *= most / l; }
          const k = [0, 0.65, 1.4, 2, 2.7].map((v) => 1 - v / Math.max(3, a.o)).find((m) => !this.house(n.x + x * m, n.z + z * m)) ?? 1; p = q = at(n.x + x * k, n.z + z * k);      // a house stands on the corner: closer to the street
        }
        ports.set(a.e, { ...ports.get(a.e), plus: p }); ports.set(b.e, { ...ports.get(b.e), minus: q }); return { a, turn, p, q };
      });
      const seen = new Set();
      for (const e of feet) { const [x, z] = dir(e, n), f = Math.atan2(z, x), s = sectors.find((c) => (f - c.a.f + Math.PI * 4) % (Math.PI * 2) <= c.turn + 1e-9) || sectors[0]; paths.push({ e, p: (f - s.a.f + Math.PI * 4) % (Math.PI * 2) < s.turn / 2 ? s.p : s.q }); seen.add(s); }
      if (arms.some((a) => a.e.road.deck)) continue;
      const mark = marks.get(key(n.x, n.z)), real = arms.filter((a) => !small(a.e.road));
      if (arms.length === 2 && sectors.every((s) => s.p === s.q)) {
        const [a, b] = arms, r = a.e.road.width > b.e.road.width ? a.e.road : b.e.road, l = Math.hypot(a.x - b.x, a.z - b.z) || 1;
        if (mark || seen.size > 1) { const zebra = r.width >= 5 && !calmStreet(r) && mark !== 'plain' && (mark === 'zebra' || !isNear(n.x, n.z)); if (zebra) this.zebras.push({ x: n.x, z: n.z, dx: (a.x - b.x) / l, dz: (a.z - b.z) / l, w: r.width, map: !!mark }); cross(sectors[0].p, sectors[1].p, r, zebra, zebra || calmStreet(r) ? 0 : 12); }
        else if (calmStreet(r)) cross(sectors[0].p, sectors[1].p, r, false, 8);
      } else if (arms.length > 2) later.push([n, arms, real, ports]);
    }
    // junctions: a zebra on every big street, a little away from the corner
    for (const [n, arms, real, ports] of later) for (const a of arms) {
      const r = a.e.road, { plus, minus } = ports.get(a.e); if (plus === minus) continue;
      if (calmStreet(r)) { cross(plus, minus, r, false, 2); continue; }
      const s = Math.max(...arms.filter((b) => b !== a).map((b) => b.e.road.width)) / 2 + 4.1, x = n.x + a.x * s, z = n.z + a.z * s, fits = real.length > 2 && s + 2 < a.e.len;
      if (fits && isNear(x, z, true)) continue;
      if (!fits) { cross(plus, minus, r, false, real.length > 2 ? 50 : 90); continue; }
      const p = at(x - a.z * a.o, z + a.x * a.o), q = at(x + a.z * a.o, z - a.x * a.o), same = a.e.a === n;
      if (!this.zebras.some((o) => Math.hypot(o.x - x, o.z - z) < (o.w + r.width) * 0.42)) this.zebras.push({ x, z, dx: a.x, dz: a.z, w: r.width }); cross(p, q, r, true, 0);
      if (!cuts.has(a.e)) cuts.set(a.e, []); cuts.get(a.e).push({ s: same ? s : a.e.len - s, plus: same ? p : q, minus: same ? q : p });
    }
    // pavements and footpaths between the corners
    for (const n of world.nodes.values()) for (const e of n.out) {
      if (e.a !== n) continue; const A = joints.get(e.a), B = joints.get(e.b);
      if (e.road.drive) {
        const c = (cuts.get(e) || []).sort((p, q) => p.s - q.s), a = A.ports.get(e), b = B.ports.get(e); if (!a || !b) continue;
        for (const [side, other] of [['plus', 'minus'], ['minus', 'plus']]) { const l = [a[side]]; for (const q of [...c.map((u) => u[side]), b[other]]) { const p = l.at(-1), m = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 30); for (let i = 1; i < m; i++) { const x = p.x + ((q.x - p.x) * i) / m, z = p.z + ((q.z - p.z) * i) / m, s = (side === 'plus' ? 1 : -1) / e.len, nx = (e.b.z - e.a.z) * s, nz = -(e.b.x - e.a.x) * s, k = [0, 0.65, 1.3, 2, 2.7].find((v) => !this.house(x + nx * v, z + nz * v)) ?? 0; l.push({ x: x + nx * k, z: z + nz * k, out: [] }); } l.push(q); } for (let i = 1; i < l.length; i++) this.pave(l[i - 1], l[i], e); }
      } else {       // from the corner first onto the line of the path, then along it: a footbridge has rails
        const end = (J) => (J.paths.find((q) => q.e === e) || J.paths[0])?.p, l = [end(A), null, null, end(B)]; if (!l[0] || !l[3]) continue;
        [[e.a, e.b, A, 1], [e.b, e.a, B, 2]].forEach(([n, o, J, i]) => { const p = l[i === 1 ? 0 : 3], d = J.ports.size ? Math.max(1.5, Math.hypot(p.x - n.x, p.z - n.z)) : 0; if (d && d < e.len * 0.45) l[i] = { x: n.x + ((o.x - n.x) * d) / e.len, z: n.z + ((o.z - n.z) * d) / e.len, out: [] }; });
        const m = l.filter(Boolean); for (let i = 1; i < m.length; i++) this.join(m[i - 1], m[i], 'path', e.road, 0);
      }
    }
    for (const l of this.links) { l.a.out.push(l); l.b.out.push(l); this.file(l); }
    this.good = this.links.filter((l) => l.kind !== 'cross' && !l.bad && l.len > 1);
  }
  house(x, z, r = 0.38) { const l = this.blocks.get(`${Math.floor(x / 24)},${Math.floor(z / 24)}`); return !!l && l.some((i) => { const q = this.world.boxes[i], b = this.world.city.buildings[i]; if (x < q[0] - r || x > q[2] + r || z < q[1] - r || z > q[3] + r) return false; return [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([u, v]) => inRing(x + u, z + v, b.ring) && !b.holes.some((h) => inRing(x + u, z + v, h))); }); }
  // a pavement; where a house stands on it people pass closer to the street, or along its edge
  pave(a, b, e) {
    const len = Math.hypot(b.x - a.x, b.z - a.z), bad = (p, q) => { const l = Math.hypot(q.x - p.x, q.z - p.z), n = Math.max(1, Math.ceil(l)); for (let i = 0; i <= n; i++) if (this.house(p.x + ((q.x - p.x) * i) / n, p.z + ((q.z - p.z) * i) / n)) return true; return false; };
    if (len > 4 && !e.road.deck && bad(a, b)) {
      const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len, s = Math.sign(((e.a.x + e.b.x) / 2 - a.x) * -uz + ((e.a.z + e.b.z) / 2 - a.z) * ux) || 1;
      for (const k of [0.65, 1.3, 2, 2.7]) { const p = { x: a.x + ux - uz * s * k, z: a.z + uz + ux * s * k, out: [] }, q = { x: b.x - ux - uz * s * k, z: b.z - uz + ux * s * k, out: [] }; if (bad(p, q)) continue; this.join(a, p, 'walk', e.road, 0); this.join(p, q, 'walk', e.road, 0); this.join(q, b, 'walk', e.road, 0); return; }
    }
    this.join(a, b, 'walk', e.road, 0);
  }
  busy(x, z, slack = 0.1) { const s = this.world.street(x, z, 16, (r) => r.drive && !small(r) && !r.deck); return s && s.d < s.road.width / 2 - slack ? s : null; }
  // a footpath of the map may lie on our wide street: move it to the pavement
  clear(p) { for (let i = 0; i < 2; i++) { const s = this.world.street(p.x, p.z, 16, (r) => r.drive && !small(r) && !r.deck), o = s && s.road.width / 2 + PAVE; if (!s || s.d > o - 0.5 || s.d < 0.3) break; p.x = s.x + ((p.x - s.x) / s.d) * o; p.z = s.z + ((p.z - s.z) / s.d) * o; } return p; }
  join(a, b, kind, road, extra, zebra = false) {
    if (a === b || [a, b].some((p) => Math.abs(p.x) > LIM || Math.abs(p.z) > LIM)) return;
    const len = Math.hypot(b.x - a.x, b.z - a.z), { world } = this; if (len < 0.05) return;
    const n = Math.max(2, Math.ceil(len / 3)); let on = 0, shut = false;
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
      if (!road.deck && ((world.sea.wet(x, z) && world.deck(x, z) === null) || (kind !== 'cross' && this.house(x, z, 0.3)))) shut = true;
      if (kind !== 'cross' && !road.deck && this.busy(x, z, 0.5)) on++;
    }
    let bad = shut || on > 0;
    if (kind !== 'cross' && on && !shut && (on / n) * len < 32) { kind = 'cross'; bad = false; extra += road.cross ? 0 : 50; }      // the way itself goes over a street
    zebra ||= kind === 'cross' && !!road.cross; const wild = kind === 'cross' && !zebra && road.width > 7.5 && !calmStreet(road) && extra >= 50;      // wild: a wide street without a zebra, only for those who run away
    this.links.push({ a, b, len, kind, road, bad, shut, zebra, wild, cost: len * (shut ? 30 : bad ? 8 : 1) + extra + (wild ? 400 : kind === 'cross' && !small(road) ? 10 : 0) });
  }
  file(l) { const C = 24, n = Math.ceil(l.len / C); let last; for (let i = 0; i <= n; i++) { const k = `${Math.floor((l.a.x + ((l.b.x - l.a.x) * i) / (n || 1)) / C)},${Math.floor((l.a.z + ((l.b.z - l.a.z) * i) / (n || 1)) / C)}`; if (k === last) continue; last = k; if (!this.cells.has(k)) this.cells.set(k, new Set()); this.cells.get(k).add(l); } }
  // pavements and paths round a point, the nearest first: [distance, link, x, z]
  near(x, z, far = 45) {
    const C = 24, out = [], seen = new Set(), i0 = Math.floor((x - far) / C), i1 = Math.floor((x + far) / C), j0 = Math.floor((z - far) / C), j1 = Math.floor((z + far) / C);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const l of this.cells.get(`${i},${j}`) || []) {
      if (seen.has(l) || l.kind === 'cross' || l.bad) continue; seen.add(l);
      const t = Math.max(0, Math.min(1, ((x - l.a.x) * (l.b.x - l.a.x) + (z - l.a.z) * (l.b.z - l.a.z)) / l.len ** 2)), cx = l.a.x + (l.b.x - l.a.x) * t, cz = l.a.z + (l.b.z - l.a.z) * t, d = Math.hypot(cx - x, cz - z); if (d <= far) out.push([d, l, cx, cz]);
    }
    return out.sort((a, b) => a[0] - b[0]);
  }
  // does the straight way from a to b lead over a street?
  over(ax, az, bx, bz) { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5); for (let i = 1; i < n; i++) if (this.busy(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return true; return false; }
  // the cheapest way from a corner to a link: a list of links, or null
  route(from, goal, most = 4000) {
    const cost = new Map([[from, 0]]), came = new Map(), heap = [[0, from]], h = (n) => Math.hypot(n.x - goal.a.x, n.z - goal.a.z), done = new Set();
    const put = (v) => { let i = heap.push(v) - 1; while (i) { const j = (i - 1) >> 1; if (heap[j][0] <= v[0]) break; heap[i] = heap[j]; i = j; } heap[i] = v; };
    const take = () => { const t = heap[0], v = heap.pop(); if (heap.length) { let i = 0; for (;;) { let j = 2 * i + 1; if (j >= heap.length) break; if (j + 1 < heap.length && heap[j + 1][0] < heap[j][0]) j++; if (heap[j][0] >= v[0]) break; heap[i] = heap[j]; i = j; } heap[i] = v; } return t; };
    while (heap.length && most--) {
      const [, n] = take(); if (done.has(n)) continue; done.add(n);
      if (n === goal.a || n === goal.b) { const way = [goal]; for (let q = n; came.has(q);) { const e = came.get(q); way.unshift(e); q = e.a === q ? e.b : e.a; } return way; }
      for (const e of n.out) { const o = e.a === n ? e.b : e.a, c = cost.get(n) + e.cost; if (e !== goal && c < (cost.get(o) ?? Infinity)) { cost.set(o, c); came.set(o, e); put([c + h(o) * 0.95, o]); } }
    }
    return null;
  }
  // where a stroller turns: rather on along the pavement than over the street
  turn(p) {
    const l = p.to.out.filter((e) => e !== p.edge), w = l.map((e) => (e.wild ? 0 : e.shut ? 0.0005 : e.bad ? 0.01 : e.kind !== 'cross' ? 1 : p.edge.kind === 'cross' ? 0.15 : e.zebra ? 0.4 : calmStreet(e.road) ? 0.5 : 0.01)); let k = Math.random() * w.reduce((a, b) => a + b, p.edge.kind === 'cross' ? 0 : 0.05);      // or back the same way
    for (let i = 0; i < l.length; i++) if ((k -= w[i]) < 0) return l[i]; return p.edge;
  }
  // somebody could not get through here: after the second time nobody tries
  jam(l) { l.jam = (l.jam || 0) + 1; if (l.jam > 1 && !l.shut) { l.shut = l.bad = true; l.cost += l.len * 30; } }
  // may one step onto the crossing now? cars: those on the move
  free(l, cars) {
    const x = (l.a.x + l.b.x) / 2, z = (l.a.z + l.b.z) / 2;
    return !cars.some((c) => { const v = Math.hypot(c.vx, c.vz); if (v < 1.5) return false; const ex = x - c.x, ez = z - c.z, t = (ex * c.vx + ez * c.vz) / (v * v), miss = Math.abs(ex * c.vz - ez * c.vx) / v; return t > -0.3 && t < 1.5 + l.len / 1.5 && miss < l.len / 2 + 2; });
  }
}
