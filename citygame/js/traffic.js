// Traffic: cars that drive by themselves. They keep to their lane, mind the gap,
// slow down for bends, take turns at junctions, let people cross and go round
// what stands in the way. No graphics here, so all of it can be tested in Node.
import { small } from './walk.js';

const LIM = 540, FAR = 190, STEP = 2, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const MAIN = /^(motorway|trunk|primary|secondary)/;
export const carries = (r) => r.drive && !small(r) && r.kind !== 'busway' && r.width >= (r.way ? 3.4 : 5.2);
// where the lanes of a street lie: metres to the right of its axis for those who go one way
// inner: how far the axis is from the middle of the whole street, when the other way has a carriageway of its own beside it
export function lanes(r, inner = 99) {
  const kerb = r.width >= 11 ? 2.2 : 0, hi = r.width / 2 - kerb, lo = r.way ? Math.max(-hi, 0.1 - inner) : 0;      // kerb: room for parked cars
  const u = Math.max(1.9, hi - lo), n = clamp(Math.floor(u / 3.1), 1, r.way ? 4 : 3); return Array.from({ length: n }, (_, i) => hi - u + ((i + 0.5) * u) / n);
}

export class Traffic {
  // cars: the shared list; pool: how many of its last ones are ours; on: { horn(c) }
  constructor(world, cars, { left = false, on = {}, random = Math.random } = {}) {
    Object.assign(this, { world, cars, left, on, random }); this.pool = []; this.t = 0; this.turn = 0;
    // a street on which a house of the map stands is of no use
    this.blind = new Set(world.edges.filter((e) => carries(e.road) && this.lanes(e).some((o) => { for (let s = 2; s < e.len; s += 5) { const x = (e.b.x - e.a.x) / e.len, z = (e.b.z - e.a.z) / e.len; for (const k of e.road.way ? [o] : [o, -o]) if (world.inside(e.a.x + x * s - z * k, e.a.z + z * s + x * k)) return true; } return false; })));
    this.roads = world.edges.filter((e) => carries(e.road) && e.len > 6 && !this.blind.has(e));
    for (const e of this.roads) { e.load = e.len * this.lanes(e).length * (MAIN.test(e.road.kind) ? 2 : 1); }
    this.total = this.roads.reduce((s, e) => s + e.load, 0);
    // junctions; those a few metres apart, as on a street with two carriageways, work as one
    this.hubs = new Map(); const big = [...world.nodes.values()].filter((n) => n.out.filter((e) => carries(e.road)).length > 2);
    for (const n of big) if (!this.hubs.has(n)) { const all = [n]; for (let i = 0; i < all.length && all.length < 12; i++) for (const q of big) if (!all.includes(q) && !this.hubs.has(q) && Math.hypot(q.x - all[i].x, q.z - all[i].z) < 17) all.push(q);
      const x = all.reduce((s, q) => s + q.x, 0) / all.length, z = all.reduce((s, q) => s + q.z, 0) / all.length, arm = (q) => Math.max(...q.out.filter((e) => carries(e.road)).map((e) => e.road.width)) / 2 + 6.6;
      const hub = { x, z, lock: new Map(), queue: new Map(), room: Math.max(...all.map((q) => Math.hypot(q.x - x, q.z - z) + arm(q))), arm: new Map(all.map((q) => [q, arm(q)])) }; for (const q of all) this.hubs.set(q, hub); }
    this.zebras = world.walks.zebras.map((z) => ({ ...z, busy: false }));
  }
  lanes(e) {
    if (e.lanes) return e.lanes; let gap = 99;
    if (e.road.way) {
      const w = e.road.way / e.len, x = (e.b.x - e.a.x) * w, z = (e.b.z - e.a.z) * w, mx = (e.a.x + e.b.x) / 2, mz = (e.a.z + e.b.z) / 2;
      this.world.streets.each(mx, mz, 16, (s) => { const r = s.road; if (r === e.road || !r.way || !carries(r)) return; const l = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1, ux = ((s.bx - s.ax) / l) * r.way, uz = ((s.bz - s.az) / l) * r.way; if (ux * x + uz * z > -0.85) return;
        const t = (mx - s.ax) * ux * r.way + (mz - s.az) * uz * r.way; if (t < -2 || t > l + 2) return; const side = (-(s.ax - mx) * z + (s.az - mz) * x) * (this.left ? -1 : 1); if (side < 0) gap = Math.min(gap, -side / 2); });
    }
    return (e.lanes = lanes(e.road, gap));
  }
  // how many cars suit the streets around
  static suits(world, most) { const l = world.edges.filter((e) => carries(e.road)).reduce((s, e) => s + e.len * lanes(e.road).length, 0); return Math.min(most, Math.round(l / 260)); }
  add(c) { this.pool.push(c); this.park(c); }
  park(c) { this.drop(c); Object.assign(c, { x: 1e5, z: 1e5, vx: 0, vz: 0, vy: 0, ai: null, off: true }); }
  drop(c) { const ai = c.ai; if (ai) for (const n of ai.locks) n.lock.delete(c); if (ai) ai.locks.clear(); }
  drives(c) { return !!c.ai && c.ai.loose <= 0; }
  // the player takes the wheel: from now on it is an ordinary car
  release(c) { this.drop(c); const was = !!c.ai; c.ai = null; return was; }

  exits(n, from) { return n.out.filter((e) => carries(e.road) && e !== from && (!e.road.way || (e.a === n) === (e.road.way > 0))); }
  link(e, dir, i) { const l = this.lanes(e), k = clamp(i, 0, l.length - 1), [a, b] = dir > 0 ? [e.a, e.b] : [e.b, e.a], s = this.left ? -1 : 1; return { e, dir, i: k, off: l[k] * s, a, b, x: (b.x - a.x) / e.len, z: (b.z - a.z) / e.len, len: e.len }; }
  next(l, head = l) {      // straight on more often than not, into big streets rather than small ones
    let out = this.exits(l.b, l.e); if (!out.length) return null; if (out.some((e) => !this.blind.has(e))) out = out.filter((e) => !this.blind.has(e));
    const w = out.map((e) => { const d = e.a === l.b ? 1 : -1, c = (((e.b.x - e.a.x) * l.x + (e.b.z - e.a.z) * l.z) * d) / e.len; const back = ((e.b.x - e.a.x) * head.x + (e.b.z - e.a.z) * head.z) * d / e.len; return c < -0.85 || back < -0.6 ? 0.002 : (0.35 + Math.max(0, c) * 2) * (MAIN.test(e.road.kind) ? 2 : 1) * (e.len < 4 && out.length > 1 ? 0.6 : 1); });
    let r = this.random() * w.reduce((s, v) => s + v, 0), i = 0; while (i < w.length - 1 && (r -= w[i]) > 0) i++;
    const e = out[i], d = e.a === l.b ? 1 : -1, x = ((e.b.x - e.a.x) * d) / e.len, z = ((e.b.z - e.a.z) * d) / e.len, turn = l.x * z - l.z * x, n = this.lanes(e).length;
    return this.link(e, d, Math.abs(turn) < 0.5 ? l.i : (turn > 0) === !this.left ? n - 1 : 0);
  }
  // the line a car follows: points in the middle of its lane, each with the speed allowed there
  grow(ai, need = 48) {
    const L = ai.line; let have = 0; for (let i = 1; i < L.length; i++) have += L[i].d;
    const put = (x, z, lim, l, node = null, turn = 0) => { const p = L.at(-1), d = Math.hypot(x - p.x, z - p.z);
      if (L.length > 1 && Math.abs(turn) < 2.6 && (x - p.x) * p.l.x + (z - p.z) * p.l.z < 1) { p.l = l; p.lim = Math.min(p.lim, lim); if (node && !p.node) { p.node = node; p.turn = turn; } return; }      // the line never folds back
      L.push({ x, z, lim, l, node, turn, d }); have += d; };
    while (have < need && !ai.end) {
      const A = ai.last, n = A.b; if (A.len > 14) ai.head = A; let B = this.next(A, ai.head);
      if (!B) { const e = A.e, far = Math.max(Math.abs(n.x), Math.abs(n.z)) > LIM; if (e.road.way || far) { put(n.x - A.z * A.off, n.z + A.x * A.off, far ? 9 : 0, A); ai.end = true; break; } B = this.link(e, -A.dir, 0); }
      const ax = n.x - A.z * A.off, az = n.z + A.x * A.off, bx = n.x - B.z * B.off, bz = n.z + B.x * B.off, s = A.x * B.z - A.z * B.x, turn = Math.atan2(s, A.x * B.x + A.z * B.z), f = Math.abs(turn);
      const node = this.hubs.has(n) ? n : null, lim = f < 0.25 ? 99 : Math.max(3.4, 10 - 3.9 * f);
      if (f > 2.6) { put(ax, az, 2.4, A, node, turn); put(bx, bz, 2.4, B); }
      else {
        const t = Math.abs(s) > 0.12 ? ((bx - ax) * B.z - (bz - az) * B.x) / s : 1e9;
        if (Math.abs(t) < Math.min(Math.abs(s) > 0.5 ? 14 : 5, 0.8 * A.len)) put(ax + A.x * t, az + A.z * t, lim, B, node, turn); else put((ax + bx) / 2, (az + bz) / 2, lim, B, node, turn);
      }
      ai.last = B;
    }
  }
  start(c, e, dir, t, lane) {
    const l = this.link(e, dir, lane), s = e.len * t, x = l.a.x + l.x * s - l.z * l.off, z = l.a.z + l.z * s + l.x * l.off;
    const r = e.road, v = (MAIN.test(r.kind) ? 12.5 : r.kind === 'living_street' ? 4 : 8.5) * (0.85 + this.random() * 0.3);
    c.ai = { line: [{ x, z, lim: 99, l, d: 0 }], last: l, v: v * 0.7, pace: 0.85 + this.random() * 0.3, want: v, side: 0, aim: 0, loose: 0, wait: 0, honk: 0, end: false, locks: new Set(), slot: this.turn++ % 6 };
    this.grow(c.ai); return [x, z, Math.atan2(l.x, l.z)];
  }
  // puts a car on a street near the player, where nobody sees it appear
  spawn(c, me, hidden, least = 70) {
    if (!this.roads.length) return false;
    for (let k = 0; k < 14; k++) {
      let r = this.random() * this.total, i = 0; while (i < this.roads.length - 1 && (r -= this.roads[i].load) > 0) i++;
      const e = this.roads[i], t = 0.15 + this.random() * 0.7, x = e.a.x + (e.b.x - e.a.x) * t, z = e.a.z + (e.b.z - e.a.z) * t, d = Math.hypot(x - me.x, z - me.z);
      if (d < least || d > FAR - 15 || (hidden && !hidden(x, z, d)) || this.cars.some((q) => Math.hypot(q.x - x, q.z - z) < 13)) continue;
      const [px, pz, yaw] = this.start(c, e, e.road.way || (this.random() < 0.5 ? 1 : -1), t, Math.floor(this.random() * 4));
      Object.assign(c, { x: px, z: pz, yaw, steer: 0, vx: Math.sin(yaw) * c.ai.v, vz: Math.cos(yaw) * c.ai.v, vy: 0, dmg: null, mine: false, off: false, soaked: 0, y: this.world.relief.at(px, pz) }); c.y = this.world.floor(px, pz, c.y + 7);
      return true;
    }
    return false;
  }
  // after a knock: back to the nearest lane that leads the way the car looks
  attach(c) {
    let best = null, least = 9;
    for (const e of this.roads) { const ux = (e.b.x - e.a.x) / e.len, uz = (e.b.z - e.a.z) / e.len, s = clamp((c.x - e.a.x) * ux + (c.z - e.a.z) * uz, 0, e.len), d = Math.hypot(e.a.x + ux * s - c.x, e.a.z + uz * s - c.z), f = ux * Math.sin(c.yaw) + uz * Math.cos(c.yaw), dir = e.road.way || (f > 0 ? 1 : -1), m = d + (f * dir < 0 ? 4 : 0); if (m < least) { least = m; best = [e, dir, dir > 0 ? s / e.len : 1 - s / e.len]; } }
    this.drop(c); if (!best) { c.ai = null; return; }
    this.start(c, best[0], best[1], clamp(best[2] + 3 / best[0].len, 0, 1), 0); c.ai.v = 0;
  }

  // looks ahead ten times a second: how fast may it go, and on which side
  plan(c, people, me) {
    const ai = c.ai, L = ai.line; this.grow(ai, 30 + ai.v * 2 + Math.hypot(c.x - L[0].x, c.z - L[0].z));
    // points along the way, two metres apart, measured from the middle of the car
    const px = L[1] ? L[1].x - L[0].x : 0, pz = L[1] ? L[1].z - L[0].z : 1, pl = Math.hypot(px, pz) || 1, s0 = clamp(((c.x - L[0].x) * px + (c.z - L[0].z) * pz) / pl, 0, pl);
    const D = Math.min(44, 12 + ai.v * ai.v / 5 + ai.v), way = []; let i = 0, acc = -s0;
    for (let d = -4; d <= D; d += STEP) {
      while (i < L.length - 2 && acc + L[i + 1].d < d) acc += L[++i].d;
      if (i >= L.length - 1) break; const a = L[i], b = L[i + 1], l = b.d || 1, x = (b.x - a.x) / l, z = (b.z - a.z) / l, k = d - acc; if (k > l + 0.5) break; way.push({ d, x: a.x + x * k, z: a.z + z * k, ux: x, uz: z, road: a.l.e.road, off: a.l.off });
    }
    ai.way = way; const r = L[0].l.e.road; let v = (MAIN.test(r.kind) ? 13 : r.kind === 'living_street' ? 4.5 : 9) * ai.pace, block = null; const stop = (gap, v0 = 0, who = null) => { const q = gap <= 0 ? 0 : Math.sqrt(v0 * v0 + 2 * 2.6 * gap); if (q < v) { v = q; block = who; } };
    // bends, junctions
    let d = -s0;
    for (let j = 1; j < L.length; j++) {
      d += L[j].d; const p = L[j]; if (d > D) break; if (p.lim < 90) { const q = Math.sqrt(p.lim ** 2 + 2 * 2.4 * Math.max(0, d - 5)); if (q < v) v = q; }
      if (!p.node) continue;
      const n = this.hubs.get(p.node), R = n.arm.get(p.node); if (d > R + 5 + ai.v * ai.v / 5 || ai.locks.has(n)) continue;
      const turn = L.reduce((m, q, i) => (i >= j && q.node && this.hubs.get(q.node) === n && Math.abs(q.turn) > Math.abs(m) ? q.turn : m), 0);      // the sharpest bend inside
      if (d < R - 5 || ai.wait > 7 || this.enter(n, c, L[j - 1].l, turn)) { n.queue.delete(c); n.lock.set(c, { x: L[j - 1].l.x, z: L[j - 1].l.z, off: L[j - 1].l.off, turn }); ai.locks.add(n); } else stop(d - R - 2.2, 0, n);
    }
    for (const n of ai.locks) if (!L.some((p, j) => j && p.node && this.hubs.get(p.node) === n) && Math.hypot(c.x - n.x, c.z - n.z) > n.room - 3) { ai.locks.delete(n); n.lock.delete(c); }
    // who stands or drives on my way
    let aim = 0, tight = false; const shut = [];
    const reach = D + 8, sin0 = Math.sin(c.yaw), cos0 = Math.cos(c.yaw);
    for (const q of this.cars) {
      if (q === c || q.off || Math.abs(q.x - c.x) > reach || Math.abs(q.z - c.z) > reach || Math.abs((q.y || 0) - c.y) > 2.2) continue;
      const sn = Math.sin(q.yaw), cs = Math.cos(q.yaw), qv = Math.hypot(q.vx, q.vz), still = qv < 0.6 && !this.drives(q);
      // two ways that meet further on: who gets there first goes first
      if (q.ai?.way && this.drives(q) && qv > 0.5) {
        let dm = 0, dq = 0, m = null; const Q = q.ai.way, late = this.cars.indexOf(q) < this.cars.indexOf(c);
        find: for (const w of way) { if (w.d < 3) continue; for (let i = 2; i < Q.length; i++) { const ex = Q[i].x - w.x, ez = Q[i].z - w.z; if (ex * ex + ez * ez < 3.8) { dm = w.d; dq = Q[i].d; m = w; break find; } } }
        if (m) { const tm = dm / Math.max(ai.v, 2), tq = dq / qv; if (tm - tq < 3 && (Math.abs(tm - tq) < 0.35 ? late : tq < tm)) stop(dm - 5.4, Math.max(0, q.vx * m.ux + q.vz * m.uz), q); }
      }
      let hit = null, lat = 0, near = 2.05;
      for (const w of way) {
        if (w.d < (still ? -4 : 0.5)) continue;
        for (const k of [1.35, 0, -1.35]) { const ex = q.x + sn * k - w.x, ez = q.z + cs * k - w.z, along = ex * w.ux + ez * w.uz, l = -ex * w.uz + ez * w.ux; if (Math.abs(along) > 1.3) continue; if (still ? Math.abs(l) < 2.05 : Math.abs(l - ai.side) < near) { if (!hit || Math.abs(l) < Math.abs(lat)) lat = l; hit ??= w; } }
        if (hit && w.d > hit.d + 4) break;
      }
      if (!hit) { if (!still && qv > 2 && (!q.ai || this.cars.indexOf(q) < this.cars.indexOf(c)) && Math.abs(q.vx * sin0 + q.vz * cos0) < 0.8 * qv) { for (const w of way) { if (w.d < 2) continue; const t = Math.min(2.2, w.d / Math.max(4, ai.v)), ex = q.x + q.vx * t - w.x, ez = q.z + q.vz * t - w.z; if (ex * ex + ez * ez < 5) { stop(w.d - 5, 0, q); break; } } } continue; }      // the player is about to cross
      if (still) { shut.push([hit, lat, q]); continue; }
      const va = q.vx * hit.ux + q.vz * hit.uz; if (q.ai?.block === c && this.cars.indexOf(c) < this.cars.indexOf(q) && ai.v < 1 && qv < 1) { shut.push([hit, lat, q]); continue; }      // both wait for each other: one goes round
      stop(hit.d - (va > 0.5 || Math.abs(sn * hit.ux + cs * hit.uz) > 0.7 ? 4.6 : 3.6) - (va < -1 ? 3 : 0) - 0.15 * ai.v, Math.max(0, va), q);
    }
    const halt = ai.wait > 4;      // somebody just stands on the road: round them too
    for (const p of halt ? people : []) { if (p.alive === false || p.car || Math.hypot(p.x - c.x, p.z - c.z) > 12 || Math.hypot(p.hx || 0, p.hz || 0) > 0.4) continue; let best = null, lat = 0; for (const w of way) { const ex = p.x - w.x, ez = p.z - w.z, l = -ex * w.uz + ez * w.ux; if (Math.abs(ex * w.ux + ez * w.uz) < 1.1 && Math.abs(l) < 1.7) { best = w; lat = l; break; } } if (best) shut.push([best, lat, p]); }
    // parked or left there: round it, if nobody comes towards
    for (const [w, lat, q] of shut) {
      const room = w.road.width / 2 - 0.95, can = [lat - 2.15, lat + 2.15].filter((s) => Math.abs(w.off + s) <= room + 0.25).sort((a, b) => Math.abs(a) - Math.abs(b)), s = can[0];
      if (s === undefined) { if (w.d > 0) stop(w.d - 4.8, 0, q); continue; }
      const over = (w.off + s) * (this.left ? -1 : 1) < 0.9 && !w.road.way && Math.abs(ai.side - s) > 0.5;
      if (over && this.cars.some((o) => { if (o === c || o === q || o.off) return false; const ex = o.x - c.x, ez = o.z - c.z, a = ex * w.ux + ez * w.uz; return a > 0 && a < 38 && Math.abs(-ex * w.uz + ez * w.ux) < 6 && o.vx * w.ux + o.vz * w.uz < -0.8; })) { stop(w.d - 6.5, 0, q); continue; }
      if (Math.abs(s) > Math.abs(aim)) aim = s; tight = true; if (w.d > 0 && Math.abs(ai.side - s) > 0.6) stop(w.d - 3.6, 2.2, q);
    }
    ai.aim = aim; if (tight) v = Math.min(v, 5);
    // people on the road ahead and those who wait at a zebra
    for (const p of people) {
      if (p.alive === false || p.car || Math.abs(p.x - c.x) > reach || Math.abs(p.z - c.z) > reach || Math.abs((p.y ?? c.y) - c.y) > 2.5) continue;
      for (const w of way) { if (w.d < 1) continue; const ex = p.x - w.x, ez = p.z - w.z, l = -ex * w.uz + ez * w.ux - ai.side, a = ex * w.ux + ez * w.uz; if (Math.abs(a) > 1.1) continue; const lv = -(p.hx || 0) * w.uz + (p.hz || 0) * w.ux, t = Math.min(1.8, w.d / Math.max(3, ai.v)), m = l + lv * t; if (Math.abs(l) < 1.55 || Math.abs(m) < 1.45 || l * m < 0) { stop(w.d - 4.3, 0, p); break; } }
    }
    for (const z of this.zebras) {
      if (!z.busy || Math.abs(z.x - c.x) > reach || Math.abs(z.z - c.z) > reach) continue;
      for (const w of way) { const a = (z.x - w.x) * w.ux + (z.z - w.z) * w.uz; if (Math.abs(a) > 1.05 || Math.abs(w.ux * z.dx + w.uz * z.dz) < 0.7 || Math.abs(-(z.x - w.x) * w.uz + (z.z - w.z) * w.ux) > z.w / 2 + 1) continue; const gap = w.d + a - 5.4; if (gap > (ai.v * ai.v) / 14 - 1) stop(Math.max(0, gap), 0, z); break; }
    }
    ai.want = v; ai.block = block;
  }
  // may this car go into the junction now? Those who came first go first; opposite ones may go together.
  enter(n, c, l, turn) {
    const easy = (t) => Math.abs(t) < 0.5 || (t > 0) === !this.left, wait = n.queue; if (!wait.has(c)) wait.set(c, this.t);
    for (const [q] of wait) if (!q.ai || q.off) wait.delete(q);
    for (const [q, at] of n.lock) { if (!q.ai || q.off) { n.lock.delete(q); continue; } const same = Math.abs(at.x * l.x + at.z * l.z) > 0.9; if (!(same && easy(at.turn) && easy(turn)) && !(at.x * l.x + at.z * l.z > 0.9 && (Math.abs(at.off - l.off) < 1 || (Math.abs(at.turn) < 0.15 && Math.abs(turn) < 0.15)))) return false; }
    for (const [q, t] of wait) if (q !== c && this.t - t > 5 && t < wait.get(c) && Math.abs(q.yaw - c.yaw) > 0.5 && n.lock.size) return false;
    wait.delete(c); return true;
  }

  // one step; people: everybody on foot; me: the player; hidden(x, z, d): does nobody see that place
  step(dt, people, me, hidden) {
    this.t += dt; const tick = (this.ticks = (this.ticks || 0) + 1) % 6;
    if (tick === 0) for (const z of this.zebras) { z.busy = false; if (Math.abs(z.x - me.x) < 220 && Math.abs(z.z - me.z) < 220) for (const p of people) { if (p.alive === false || p.car) continue; const ex = p.x - z.x, ez = p.z - z.z, a = Math.abs(ex * z.dx + ez * z.dz), b = Math.abs(-ex * z.dz + ez * z.dx); if (a < 2.6 && b < z.w / 2 + 1.6 && (b < z.w / 2 - 0.1 || p.hold > 0 || p.edge?.kind === 'cross')) { z.busy = true; break; } } }
    for (const c of this.pool) {
      if (c === me.car) continue;
      const d = Math.hypot(c.x - me.x, c.z - me.z);
      if (c.off) { if ((this.again = (this.again || 0) - dt) <= 0) { this.again = 0.35; this.spawn(c, me, hidden); } continue; }
      if (d > FAR && (!hidden || hidden(c.x, c.z, d)) || d > 330) { this.park(c); continue; }
      const ai = c.ai; if (!ai) continue;
      if (c.dmg?.hp <= 25 || c.soaked > 0.2) { this.release(c); continue; }
      const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), vf = c.vx * sn + c.vz * cs, vs = -c.vx * cs + c.vz * sn;
      if (ai.loose > 0) { ai.loose -= dt; if (ai.loose <= 0 && Math.hypot(c.vx, c.vz) > 2) ai.loose = 0.3; if (ai.loose <= 0) this.attach(c); continue; }
      if (Math.abs(vs) > 1.2 || Math.abs(vf - ai.v) > 1.6 || c.vy > 1) { ai.loose = 1.6; this.on.horn?.(c); continue; }      // somebody struck it
      if (ai.slot === tick) this.plan(c, people, me);
      ai.v += clamp(ai.want - ai.v, -(ai.want < ai.v - 4 ? 9 : 5) * dt, 2.6 * dt); if (ai.v < 0.05 && ai.want < 0.4) ai.v = 0;
      if (ai.v < 0.3) { ai.wait += dt; if (ai.wait > 2.5 && (ai.honk -= dt) <= 0 && ai.block && (ai.block === me || ai.block === me.car)) { ai.honk = 4 + this.random() * 4; this.on.horn?.(c); } if (ai.wait > 20 && (!hidden || hidden(c.x, c.z, d)) && d > 15) { this.park(c); continue; } } else if (ai.v > 2) ai.wait = 0;
      // nose to nose: one of the two backs off a little
      if (ai.back > 0 || (ai.wait > 3.5 && ai.v === 0 && ai.slot === tick && ai.block?.ai && ai.block.ai.v < 0.8 && Math.hypot(ai.block.x - c.x, ai.block.z - c.z) < 7 && !(ai.block.ai.back > 0) && (ai.backed = !ai.backed))) {
        if (!(ai.back > 0)) { ai.back = 2.4; ai.wait = 0; }
        ai.back -= dt; const clear = !this.cars.some((q) => { if (q === c || q.off) return false; const ex = q.x - c.x, ez = q.z - c.z, a = ex * sn + ez * cs; return a < 0 && a > -6.5 && Math.abs(-ex * cs + ez * sn) < 2.6; }) && !people.some((p) => p.alive !== false && !p.car && Math.hypot(p.x - c.x + sn * 3, p.z - c.z + cs * 3) < 2);
        ai.v = clear && ai.back > 0.1 ? -1.6 : 0; c.vx = sn * ai.v; c.vz = cs * ai.v; c.x += c.vx * dt; c.z += c.vz * dt; c.spin += (ai.v * dt) / 0.34; continue;
      }
      // steer towards a point of the line a little ahead
      const L = ai.line; while (L.length > 2) { const a = L[0], b = L[1], l = b.d || 1; if (((c.x - a.x) * (b.x - a.x) + (c.z - a.z) * (b.z - a.z)) / l < l) break; L.shift(); }
      if (ai.end && L.length < 3 && Math.hypot(L.at(-1).x - c.x, L.at(-1).z - c.z) < 4) { if (d > 60 || !hidden || hidden(c.x, c.z, d)) this.park(c); else this.release(c); continue; }
      ai.side += clamp(ai.aim - ai.side, -dt * (0.5 + ai.v * 0.35), dt * (0.5 + ai.v * 0.35));
      const a0 = L[0], b0 = L[1], l0 = b0.d || 1, s = ((c.x - a0.x) * (b0.x - a0.x) + (c.z - a0.z) * (b0.z - a0.z)) / l0; let look = s + 3.2 + ai.v * 0.45, i = 0;
      while (i < L.length - 2 && look > L[i + 1].d) look -= L[++i].d;
      const a = L[i], b = L[i + 1], l = b.d || 1, ux = (b.x - a.x) / l, uz = (b.z - a.z) / l, tx = a.x + ux * look - uz * ai.side - c.x, tz = a.z + uz * look + ux * ai.side - c.z, far = Math.hypot(tx, tz) || 1;
      const k = clamp((2 * Math.sin(clamp(wrap(Math.atan2(tx, tz) - c.yaw), -1.5, 1.5))) / far, -0.22, 0.22);
      c.yaw = wrap(c.yaw + ai.v * k * dt); c.steer += (clamp(-Math.atan(2.7 * k) / 0.5, -1, 1) - c.steer) * Math.min(1, dt * 8);
      c.vx = Math.sin(c.yaw) * ai.v; c.vz = Math.cos(c.yaw) * ai.v; c.x += c.vx * dt; c.z += c.vz * dt; c.spin += (ai.v * dt) / 0.34;
    }
  }
}
