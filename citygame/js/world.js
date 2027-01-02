// Collisions, the street graph and the rules of movement. No graphics here,
// so all of it can be tested in Node.
import { Walks, small, calmStreet } from './walk.js';
import { HALF, inRing } from './osm.js';
import { Relief } from './relief.js';
import { Sea, buildDecks, BED } from './water.js';

const CELL = 16;
const key = (i, j) => i * 4096 + j;

export class Grid {
  constructor() { this.cells = new Map(); }
  add(s) {
    const c = (v) => Math.floor(v / CELL) + 2048;
    for (let i = c(Math.min(s.ax, s.bx)); i <= c(Math.max(s.ax, s.bx)); i++) {
      for (let j = c(Math.min(s.az, s.bz)); j <= c(Math.max(s.az, s.bz)); j++) {
        const k = key(i, j), l = this.cells.get(k);
        if (l) l.push(s); else this.cells.set(k, [s]);
      }
    }
  }
  each(x, z, r, fn) {
    const c = (v) => Math.floor(v / CELL) + 2048;
    for (let i = c(x - r); i <= c(x + r); i++) for (let j = c(z - r); j <= c(z + r); j++) {
      const l = this.cells.get(key(i, j));
      if (l) for (const s of l) fn(s);
    }
  }
}

export function closest(s, x, z) {
  const dx = s.bx - s.ax, dz = s.bz - s.az;
  const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1)));
  return [s.ax + dx * t, s.az + dz * t];
}

export class World {
  constructor(city, relief = new Relief()) {
    this.city = city; this.relief = relief;
    this.sea = city.sea ||= new Sea(city, relief);
    this.decks = city.decks ||= buildDecks(city, relief, this.sea);
    this.walls = new Grid(); this.planks = new Grid();
    this.streets = new Grid();
    this.boxes = city.buildings.map((b) => {
      const xs = b.ring.map((p) => p[0]), zs = b.ring.map((p) => p[1]);
      return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    });
    for (const b of city.buildings) {
      // a house stands level: from its lowest corner up to its height above the middle ground
      const hs = b.ring.map((p) => relief.at(p[0], p[1]));
      b.low = Math.min(...hs); b.ground = hs.reduce((s, h) => s + h, 0) / hs.length; b.top = b.ground + b.height;
    }
    for (const b of city.buildings) for (const r of [b.ring, ...b.holes]) {
      for (let i = 0; i < r.length; i++) {
        const p = r[i], q = r[(i + 1) % r.length];
        this.walls.add({ ax: p[0], az: p[1], bx: q[0], bz: q[1], h: b.top });
      }
    }
    for (const d of this.decks) d.way.forEach((q, i) => {
      if (!i) return;
      const p = d.way[i - 1], l = Math.hypot(q.p[0] - p.p[0], q.p[1] - p.p[1]) || 1, nx = ((q.p[1] - p.p[1]) / l) * d.half, nz = (-(q.p[0] - p.p[0]) / l) * d.half;
      const seg = { ax: p.p[0], az: p.p[1], bx: q.p[0], bz: q.p[1] }, solid = p.solid || q.solid, top = Math.max(p.h, q.h), up = top - Math.min(p.g, q.g);
      this.planks.add({ ...seg, d, h0: p.h, h1: q.h });
      if (!solid || up > 0.5) for (const s of [1, -1]) if (!q.open[s > 0 ? 0 : 1]) this.walls.add({ ax: seg.ax + nx * s, az: seg.az + nz * s, bx: seg.bx + nx * s, bz: seg.bz + nz * s, rail: true, lo: solid ? -1e9 : top - 0.9, h: top + (!solid || up > 0.8 ? 1.1 : 0) });
      if (p.solid !== q.solid && up > 2) this.walls.add({ ax: seg.ax + nx, az: seg.az + nz, bx: seg.ax - nx, bz: seg.az - nz, rail: true, lo: -1e9, h: top - 0.9 });
    });
    // street graph: OSM ways that meet share the very same point
    this.nodes = new Map();
    this.edges = [];
    const node = (p) => {
      const k = `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
      if (!this.nodes.has(k)) this.nodes.set(k, { x: p[0], z: p[1], out: [] });
      return this.nodes.get(k);
    };
    for (const r of city.roads) for (let i = 1; i < r.pts.length; i++) {
      const p = r.pts[i - 1], q = r.pts[i];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      this.streets.add({ ax: p[0], az: p[1], bx: q[0], bz: q[1], road: r });
      if (len < 0.3) continue;
      const a = node(p), b = node(q);
      const e = { a, b, len, road: r };
      a.out.push(e); b.out.push(e);
      if ([p, q].every(([x, z]) => Math.abs(x) < HALF && Math.abs(z) < HALF)) this.edges.push(e);
    }
  }

  inside(x, z) {
    return this.city.buildings.some((b, i) => {
      const q = this.boxes[i];
      return x > q[0] && x < q[2] && z > q[1] && z < q[3] && inRing(x, z, b.ring) && !b.holes.some((h) => inRing(x, z, h));
    });
  }

  // height of the bridge over (x, z) that someone at height y stands on or can step onto
  deck(x, z, y = Infinity) {
    let best = null;
    this.planks.each(x, z, 12, (s) => {
      const dx = s.bx - s.ax, dz = s.bz - s.az, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(x - s.ax - dx * t, z - s.az - dz * t) > s.d.half) return;
      const h = s.h0 + (s.h1 - s.h0) * t;
      if (h <= y + 1 && (best === null || h > best)) best = h;
    });
    return best;
  }
  // what is under the feet: a bridge, the ground or the bottom of a river; surface: the water itself instead
  floor(x, z, y = this.relief.at(x, z), surface = false) {
    const d = this.decks.length ? this.deck(x, z, y) : null, wet = this.sea.wet(x, z), g = wet ? this.sea.level.at(x, z) - (surface ? 0 : BED) : this.relief.at(x, z) + (this.rises ? this.rise(x, z) : 0);
    const r = y > g + 1.8 && this.roofs ? this.roof(x, z, y) : null; if (r !== null) return r;
    return d === null ? g : wet ? d : Math.max(d, g);
  }
  // steps and platforms of the places made by hand, above the ground
  rise(x, z) { let h = 0; for (const f of this.rises) h = Math.max(h, f(x, z)); return h; }
  // the roof under (x, z) for someone as high as y; null when there is none or it is overhead
  roof(x, z, y) {
    for (let i = 0; i < this.boxes.length; i++) {
      const q = this.boxes[i], b = this.city.buildings[i]; if (x < q[0] || x > q[2] || z < q[1] || z > q[3] || b.top > y + 1 || !inRing(x, z, b.ring) || b.holes.some((h) => inRing(x, z, h))) continue;
      let h = b.top; for (const [p, r, s] of this.roofs?.(b) || []) { const d = (r[2] - s[2]) * (p[0] - s[0]) + (s[0] - r[0]) * (p[2] - s[2]); if (Math.abs(d) < 1e-6) continue; const u = ((r[2] - s[2]) * (x - s[0]) + (s[0] - r[0]) * (z - s[2])) / d, v = ((s[2] - p[2]) * (x - s[0]) + (p[0] - s[0]) * (z - s[2])) / d; if (u > -0.01 && v > -0.01 && u + v < 1.01) h = Math.max(h, u * p[1] + v * r[1] + (1 - u - v) * s[1]); }
      return h;
    }
    return null;
  }
  // one step of standing, falling or sinking; o.soaked counts seconds in the water
  settle(o, dt, base = -Infinity) {
    const f = Math.max(base, this.floor(o.x, o.z, o.y));
    o.y ??= f;
    const level = this.sea.wet(o.x, o.z) ? this.sea.level.at(o.x, o.z) : -Infinity, in0 = o.y < level - 0.1;
    if (o.y > f + 0.5 || (o.vy && o.y > f)) { o.vy = in0 ? -1.1 : (o.vy || 0) - 18 * dt; o.y += o.vy * dt; }
    const k = (2.5 + Math.hypot(o.vx, o.vz) * 0.4) * dt;      // kerbs and joints are taken softly
    if (o.y <= f || !o.vy) { o.y = o.vy ? f : Math.max(Math.min(f, o.y + k), o.y - k); o.vy = 0; }
    o.soaked = in0 ? (o.soaked || 0) + dt : 0;
    if (in0) { const k = Math.exp(-3 * dt); o.vx *= k; o.vz *= k; }
  }

  // keep a circle out of walls and inside the district; returns the push direction or null
  push(o, r) {
    let nx = 0, nz = 0, hit = false;
    this.walls.each(o.x, o.z, r + 0.5, (s) => {
      if (!s.rail && o.y !== undefined && s.h !== undefined && o.y > s.h - 0.15) return;      // on the roof
      if (s.rail) { const y = o.y ?? this.relief.at(o.x, o.z); if (y > s.h - 0.15 || y + 1.6 < s.lo) return; }      // above or below it
      const [cx, cz] = closest(s, o.x, o.z);
      const dx = o.x - cx, dz = o.z - cz, d = Math.hypot(dx, dz), R = r + (s.r || 0);
      if (d >= R || d < 1e-6) return;
      const k = (R - d) / d;
      o.x += dx * k; o.z += dz * k;
      nx += dx / d; nz += dz / d; hit = true;
    });
    const lim = HALF - r;
    if (o.x > lim) { o.x = lim; nx--; hit = true; } else if (o.x < -lim) { o.x = -lim; nx++; hit = true; }
    if (o.z > lim) { o.z = lim; nz--; hit = true; } else if (o.z < -lim) { o.z = -lim; nz++; hit = true; }
    const n = Math.hypot(nx, nz);
    return hit && n > 1e-6 ? [nx / n, nz / n] : null;
  }

  // how much of the way from a to b (0..1) is free of walls; heights are linear along the way
  // a tree trunk or a lamp post; y: what it stands on, when that is a bridge
  post(x, z, r, y = null) { const s = { ax: x, az: z, bx: x, bz: z, r }; this.walls.add(y === null ? s : { ...s, rail: true, lo: y - 1, h: y + 6 }); }

  get walks() { return (this.paths ??= new Walks(this)); }

  sight(ax, ay, az, bx, by, bz) {
    let best = 1;
    const dx = bx - ax, dz = bz - az;
    this.walls.each((ax + bx) / 2, (az + bz) / 2, Math.max(Math.abs(dx), Math.abs(dz)) / 2 + 0.1, (s) => {
      if (s.rail) return;
      const ex = s.bx - s.ax, ez = s.bz - s.az, den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-9) return;
      const t = ((s.ax - ax) * ez - (s.az - az) * ex) / den;
      const u = ((s.ax - ax) * dz - (s.az - az) * dx) / den;
      if (t > 0 && t < best && u >= 0 && u <= 1 && ay + (by - ay) * t < s.h) best = t;
    });
    return best;
  }

  street(x, z, r = 30, test = () => true) {
    let best = null, bd = r;
    this.streets.each(x, z, r, (s) => {
      if (!test(s.road)) return;
      const [cx, cz] = closest(s, x, z), d = Math.hypot(x - cx, z - cz);
      if (d < bd) { bd = d; best = { road: s.road, x: cx, z: cz, d, yaw: Math.atan2(s.bx - s.ax, s.bz - s.az) }; }
    });
    return best;
  }

  // the nearest point to (x, z) where a person can stand
  freeSpot(x, z, r = 0.8) {
    for (let d = 0; d < 700; d += 2) {
      const n = Math.max(1, Math.round(d * 1.5));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, p = { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d };
        if (Math.abs(p.x) > HALF - r || Math.abs(p.z) > HALF - r || this.inside(p.x, p.z) || this.sea.wet(p.x, p.z)) continue;
        const q = { ...p };
        this.push(q, r);
        if (Math.hypot(p.x - q.x, p.z - q.z) < 0.01) return p;
      }
    }
    return { x, z };
  }
}

// ------------------------------------------------------------------ car
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const turnTo = (a, b, k) => a + wrap(b - a) * k;
export const CAR_R = 0.95, CAR_AXLE = 1.35;

export function stepCar(c, ctl, dt, world) {
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);        // forward
  let vf = c.vx * fx + c.vz * fz;                          // speed along the car
  let vs = c.vx * -fz + c.vz * fx;                         // slip to the right
  if (ctl.gas > 0) vf += (vf < 0 ? 20 : 9.5 * Math.max(0, 1 - vf / 40)) * ctl.gas * dt;
  if (ctl.gas < 0) vf += (vf > 0.5 ? 22 : 7 * Math.max(0, 1 + vf / 9)) * ctl.gas * dt;
  // hills: slower up, faster down; a car left alone on a slope holds its brake
  if (ctl.gas || Math.abs(vf) > 0.6) vf -= 6 * Math.max(-0.3, Math.min(0.3, (world.floor(c.x + fx, c.z + fz, c.y) - world.floor(c.x - fx, c.z - fz, c.y)) / 2)) * dt;
  const drag = (ctl.gas ? 0.05 : 0.55) + (ctl.hand ? 0.9 : 0);
  vf *= Math.exp(-drag * dt);
  if (!ctl.gas && Math.abs(vf) < 0.15) vf = 0;
  vs *= Math.exp(-(ctl.hand ? 1.4 : 9) * dt);
  c.steer += (ctl.steer - c.steer) * Math.min(1, dt * 9);
  const angle = (c.steer * 0.62) / (1 + Math.abs(vf) / 13);
  c.yaw = wrap(c.yaw - (vf * Math.tan(angle) / 2.7) * (ctl.hand ? 1.5 : 1) * dt);
  c.vx = vf * fx - vs * fz; c.vz = vf * fz + vs * fx;
  c.x += c.vx * dt; c.z += c.vz * dt;
  c.spin += vf * dt / 0.34;
  // three circles along the body stand for its shape
  let impact = 0; c.knock = null;
  for (const k of [CAR_AXLE, 0, -CAR_AXLE]) {
    const sx = Math.sin(c.yaw) * k, sz = Math.cos(c.yaw) * k;
    const p = { x: c.x + sx, z: c.z + sz, y: c.y };
    const n = world.push(p, CAR_R);
    if (!n) continue;
    c.x = p.x - sx; c.z = p.z - sz;
    const into = c.vx * n[0] + c.vz * n[1];
    if (into < 0) {
      if (-into > impact) { impact = -into; c.knock = [sx - n[0] * CAR_R, sz - n[1] * CAR_R]; }      // where it was struck, from the middle
      c.vx -= n[0] * into * 1.25; c.vz -= n[1] * into * 1.25;
      if (k) c.yaw = wrap(c.yaw + (n[0] * sz - n[1] * sx) * Math.min(1.5, -into) * 0.02);
    }
  }
  return impact;
}

export const carSpeed = (c) => c.vx * Math.sin(c.yaw) + c.vz * Math.cos(c.yaw);

// cars push each other apart and share speed
export function collideCars(cars, struck = null) {
  let impact = 0;
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j];
    if (Math.abs(a.x - b.x) > 6 || Math.abs(a.z - b.z) > 6 || Math.abs((a.y || 0) - (b.y || 0)) > 2) continue;
    for (const p of [CAR_AXLE, 0, -CAR_AXLE]) for (const q of [CAR_AXLE, 0, -CAR_AXLE]) {
      const dx = b.x + Math.sin(b.yaw) * q - a.x - Math.sin(a.yaw) * p;
      const dz = b.z + Math.cos(b.yaw) * q - a.z - Math.cos(a.yaw) * p;
      const d = Math.hypot(dx, dz);
      if (d >= CAR_R * 2 || d < 1e-6) continue;
      const nx = dx / d, nz = dz / d, half = (CAR_R * 2 - d) / 2;
      a.x -= nx * half; a.z -= nz * half; b.x += nx * half; b.z += nz * half;
      const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (rel >= 0) continue;
      impact = Math.max(impact, -rel);
      struck?.(a, b, -rel, [Math.sin(a.yaw) * p + nx * CAR_R, Math.cos(a.yaw) * p + nz * CAR_R], [Math.sin(b.yaw) * q - nx * CAR_R, Math.cos(b.yaw) * q - nz * CAR_R]);
      a.vx += nx * rel * 0.6; a.vz += nz * rel * 0.6; b.vx -= nx * rel * 0.6; b.vz -= nz * rel * 0.6;
    }
  }
  return impact;
}

// ------------------------------------------------------------------ passers-by
export const PED_R = 0.35;
const HALF_W = 0.95, HALF_L = 2.1;       // the body of a car seen from above
const local = (c, x, z) => { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), dx = x - c.x, dz = z - c.z; return [dx * k - dz * s, dx * s + dz * k]; };
const back = (c, u, v) => { const s = Math.sin(c.yaw), k = Math.cos(c.yaw); return [c.x + u * k + v * s, c.z - u * s + v * k]; };

// moves a person out of the body of a car; true when it was needed
export function pushFromCar(p, c, r = PED_R) {
  if (Math.abs(p.x - c.x) > 4 || Math.abs(p.z - c.z) > 4) return false;
  const [u, v] = local(c, p.x, p.z), W = HALF_W + r, L = HALF_L + r, a = W - Math.abs(u), b = L - Math.abs(v);
  if (a <= 0 || b <= 0) return false;
  [p.x, p.z] = a < b ? back(c, W * (u < 0 ? -1 : 1), v) : back(c, u, L * (v < 0 ? -1 : 1));
  return true;
}
// does the straight way from a to b (in the axes of the car) cross its body?
function crosses(a, b, W, L) {
  let t0 = 0, t1 = 1;
  for (const [s, d, h] of [[a[0], b[0] - a[0], W], [a[1], b[1] - a[1], L]]) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(s) >= h) return false; continue; }
    const p = (-h - s) / d, q = (h - s) / d; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
  }
  return t0 < t1;
}
// where to walk to get round a car that stands in the way: the corner with the shortest detour
function around(p, x, z, cars, world) {
  for (const c of cars) {
    if (Math.abs(p.x - c.x) > 7 || Math.abs(p.z - c.z) > 7) continue;
    const a = local(c, p.x, p.z), b = local(c, x, z), W = HALF_W + PED_R - 0.01, L = HALF_L + PED_R - 0.01;
    if (!crosses(a, b, W, L)) continue;
    let best = null, least = 1e9;
    const far = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1]), corners = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([i, j]) => [i * (W + 0.2), j * (L + 0.2)]);
    for (const k of corners) {
      const d = far(k, a), rest = crosses(k, b, W, L) ? Math.min(...corners.map((m) => (m === k || crosses(k, m, W, L) ? 1e3 : far(k, m) + far(m, b)))) : far(k, b);
      if (d < 0.1 || crosses(a, k, W, L)) continue;
      const at = back(c, ...k), way = d + rest + (world.inside(...at) ? 50 : 0);
      if (way < least) { least = way; best = at; }
    }
    if (best) return best;
  }
  return [x, z];
}
const pick = (l) => l[Math.floor(Math.random() * l.length)];

// Looks a few steps ahead and bends the way round walls, trees, posts, water and other people.
// (dx, dz): where one wants to go; returns the direction to take
const TURNS = [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2], LOOK = [0.35, 0.75, 1.2, 1.7, 2.3];
export function steer(p, dx, dz, speed, dt, world, people, cars) {
  p.think = (p.think || 0) - dt;
  if (p.think <= 0) {
    p.think = 0.1 + Math.random() * 0.06;
    const near = [], R = PED_R + 0.1;
    world.walls.each(p.x, p.z, 2.8, (s) => { if (s.rail && (p.y > s.h - 0.15 || p.y + 1.6 < s.lo)) return; const [cx, cz] = closest(s, p.x, p.z), d = Math.hypot(cx - p.x, cz - p.z) - (s.r || 0); if (d < 2.9 && !near.some((q) => q.s === s)) near.push({ s, d, r: R + (s.r || 0) }); });
    const folk = people.filter((q) => q !== p && q !== p.foe && q.alive !== false && Math.abs(q.x - p.x) < 4 && Math.abs(q.z - p.z) < 4 && Math.abs((q.y ?? p.y) - p.y) < 2 && !(q.car));
    const park = cars.filter((c) => Math.abs(c.x - p.x) < 5 && Math.abs(c.z - p.z) < 5), sea = world.sea.any, v = Math.max(1, speed);
    let best = -1e9, turn = 0;
    if (near.length || folk.length || park.length || sea) for (const a of TURNS) {
      const s = Math.sin(a), c = Math.cos(a), ux = dx * c - dz * s, uz = dz * c + dx * s; let free = LOOK.length;
      for (let i = 0; i < LOOK.length && free === LOOK.length; i++) {
        const l = LOOK[i], x = p.x + ux * l, z = p.z + uz * l;
        if (near.some((o) => { const [cx, cz] = closest(o.s, x, z), d = Math.hypot(cx - x, cz - z); return d < o.r && d - (o.s.r || 0) < o.d - l * 0.05; })
          || folk.some((q) => { const t = l / v, qx = q.x + (q.hx || 0) * t, qz = q.z + (q.hz || 0) * t, d = Math.hypot(qx - x, qz - z); return d < 0.72 && d < Math.hypot(q.x - p.x, q.z - p.z); })
          || park.some((q) => { const [u, w] = local(q, x, z), [u0, w0] = local(q, p.x, p.z); return Math.abs(u) < HALF_W + 0.3 && Math.abs(w) < HALF_L + 0.3 && !(Math.abs(u0) < HALF_W + 0.32 && Math.abs(w0) < HALF_L + 0.32); })
          || (sea && world.sea.wet(x, z) && world.deck(x, z, p.y) === null)) free = i;
      }
      const score = (free === LOOK.length ? 1.25 : LOOK[free] / 2.3) * 2.2 - Math.abs(a) * 0.75 - Math.abs(a - (p.bend || 0)) * 0.18;
      if (score > best) { best = score; turn = a; }
    }
    p.bend = turn;
  }
  p.bent = (p.bent || 0) + ((p.bend || 0) - (p.bent || 0)) * Math.min(1, dt * 9);
  const s = Math.sin(p.bent), c = Math.cos(p.bent); return [dx * c - dz * s, dz * c + dx * s];
}

export function placePed(p, world, me, minD, maxD) {
  for (let i = 0; i < 60 && world.walks.good.length; i++) {
    const e = pick(world.walks.good), t = Math.random();
    const x = e.a.x + (e.b.x - e.a.x) * t, z = e.a.z + (e.b.z - e.a.z) * t;
    const d = Math.hypot(x - me.x, z - me.z);
    if (d < minD || d > maxD) continue;
    const fwd = Math.random() < 0.5;
    Object.assign(p, { from: fwd ? e.a : e.b, to: fwd ? e.b : e.a, edge: e, keep: 0.1 + Math.random() * 0.9, hold: 0, lost: false,
      pace: 1.1 + Math.random() * 0.7, down: 0, scared: 0, stuck: 0, stun: 0, pause: 0, foe: null, fear: null, hp: 100, brave: Math.random() < 0.35, route: null, goal: null, via: null, think: 0, bend: 0, bent: 0, hx: 0, hz: 0, vy: 0, vx: 0, vz: 0, alive: true });
    const [ox, oz] = lane(p);
    p.x = x + ox; p.z = z + oz;
    p.y = world.floor(p.x, p.z, e.road.deck ? Infinity : undefined);
    if (world.inside(p.x, p.z) || (world.sea.wet(p.x, p.z) && world.deck(p.x, p.z) === null)) continue;
    p.yaw = Math.atan2(p.to.x - p.from.x, p.to.z - p.from.z);
    return true;
  }
  p.alive = false;
  return false;
}

// people do not walk in single file: everyone keeps a little to one side, and to the right of those who come the other way
function lane(p) {
  const e = p.edge, w = (e.road.deck ? 0.2 : e.kind === 'cross' ? 1.2 : e.kind === 'path' ? Math.min(1, e.road.width * 0.3) : small(e.road) ? 0.2 : 0.55) * (p.keep ?? 0.5);
  return [(-(p.to.z - p.from.z) / e.len) * w, ((p.to.x - p.from.x) / e.len) * w];
}
// back to the nearest pavement after a fright or a fight
function attach(p, world) {
  const l = world.walks.near(p.x, p.z)[0]; p.route = p.goal = p.via = null; p.lost = false; if (!l) return;
  const e = l[1], f = (e.b.x - e.a.x) * Math.sin(p.yaw) + (e.b.z - e.a.z) * Math.cos(p.yaw) > 0; Object.assign(p, { edge: e, from: f ? e.a : e.b, to: f ? e.b : e.a });
}

// threats: cars on the move, people jump aside; cars: everything they cannot walk through
export function stepPed(p, dt, world, threats, cars = [], people = []) {
  p.hx = p.hz = 0;
  if (p.down > 0) {
    p.down -= dt;
    p.x += p.vx * dt; p.z += p.vz * dt;
    const ground = world.floor(p.x, p.z, p.y); if (p.vy > 0 || p.y > ground + 0.05) { p.vy = (p.vy || 0) - 14 * dt; p.y = Math.max(ground, p.y + p.vy * dt); if (p.y === ground) p.vy = 0; } else p.y = ground;
    const k = Math.exp((p.vy ? -0.4 : -2.5) * dt); p.vx *= k; p.vz *= k;
    for (const c of cars) if (!threats.includes(c)) pushFromCar(p, c);
    world.push(p, PED_R);
    if (p.down <= 0 && !p.foe) p.scared = 6;
    return;
  }
  let dx, dz, speed = p.pace; if (p.foe) p.lost = true;
  p.scared = Math.max(0, p.scared - dt);
  if (p.stun > 0) { p.stun -= dt; p.x += p.vx * dt; p.z += p.vz * dt; const k = Math.exp(-6 * dt); p.vx *= k; p.vz *= k; world.push(p, PED_R); p.speed = 0; return; }
  if (p.pause > 0 && !p.scared && !p.foe) { p.pause -= dt; p.speed = 0; if (p.face) p.yaw = turnTo(p.yaw, Math.atan2(p.face.x - p.x, p.face.z - p.z), Math.min(1, dt * 7)); if (!threats.length) return; }      // stands and talks
  if (p.post && !p.scared && !p.foe) { p.speed = 0; if (!(p.pause > 0)) p.yaw = turnTo(p.yaw, p.post[2], Math.min(1, dt * 3)); return; }      // at a counter
  let flee = null, pass = false;
  for (const c of threats) {
    if (c.ai && c.ai.loose <= 0) continue;      // a car that keeps to its lane frightens nobody
    const ex = p.x - c.x, ez = p.z - c.z, d = Math.hypot(ex, ez), v = Math.hypot(c.vx, c.vz);
    if (v > 5 && d < 5 + v * 0.7 && c.vx * ex + c.vz * ez > 0 && Math.abs(c.vz * ex - c.vx * ez) / v < 3.2) { flee = [ex, ez, c]; break; }
  }
  if (flee) {
    // jump aside, across the path of the car
    const [ex, ez, c] = flee, s = Math.sign(c.vx * ez - c.vz * ex) || 1, v = Math.hypot(c.vx, c.vz);
    dx = (-c.vz / v) * s; dz = (c.vx / v) * s; speed = 4.6; p.scared = 3;
  } else if (p.foe) {      // goes for the one who started it
    const ex = p.foe.x - p.x, ez = p.foe.z - p.z, d = Math.hypot(ex, ez) || 1; dx = ex / d; dz = ez / d;
    speed = d > 1.15 ? Math.min(4.2, 1.2 + d) : 0;
  } else if (p.via?.length && (!p.scared || p.via[0].pass)) {      // from a door to the street, or from the street to a door
    const v = p.via[0], d = Math.hypot(v.x - p.x, v.z - p.z); dx = (v.x - p.x) / (d || 1); dz = (v.z - p.z) / (d || 1); pass = !!v.pass; speed = Math.min(speed, 1.5);
    if (d < (pass ? 0.12 : 0.55)) { p.via.shift(); if (!p.via.length && p.goal?.in) { p.alive = false; p.entered = p.goal; } return; }
    if (!pass && p.stuck > 1.2) { p.stuck = 0; p.via = null; p.goal = p.route = null; return; }
  } else {
    if (p.scared) { p.via = null; p.lost = true; } else if (p.lost) attach(p, world);
    const g = p.goal, [ox, oz] = lane(p);
    if (g && p.edge === g.edge && !p.scared && Math.abs((g.sx - p.x) * (p.to.x - p.from.x) + (g.sz - p.z) * (p.to.z - p.from.z)) / p.edge.len < 1) { p.via = [{ x: g.x, z: g.z }, { x: g.in[0], z: g.in[1], pass: true }]; return; }
    // along the pavement: to a point a few steps ahead on its line, so that one comes back after going round something
    const ux = (p.to.x - p.from.x) / p.edge.len, uz = (p.to.z - p.from.z) / p.edge.len, left = (p.to.x - p.x) * ux + (p.to.z - p.z) * uz, k = Math.max(0, Math.min(p.edge.len, left) - 3.5);
    if (p.hold > 0) {      // at the kerb: look round and let the cars pass
      p.hold -= dt; p.held = (p.held || 0) + dt; p.speed = 0; p.yaw = turnTo(p.yaw, Math.atan2(ux, uz), Math.min(1, dt * 6));
      if (p.hold <= 0 && p.held < 15 && !p.scared && !world.walks.free(p.edge, threats)) p.hold = 0.5; if (p.hold > 0 && !p.scared) return; p.hold = 0;
    }
    if (p.edge.kind === 'cross') speed *= 1.15;
    dx = p.to.x + ox - ux * k - p.x; dz = p.to.z + oz - uz * k - p.z;
    const d = Math.hypot(dx, dz);
    if (left < 0.5 && d < 1.8 || d < 0.45) {
      if (p.scared) p.route = null;
      const next = p.route?.shift(), e = next && p.to.out.includes(next) ? next : world.walks.turn(p); if (next !== e) p.route = null;
      const from = p.to;
      p.from = from; p.to = e.a === from ? e.b : e.a; if (e.kind === 'cross' && p.edge.kind !== 'cross' && !p.scared) { p.hold = calmStreet(e.road) ? 0.05 : 0.3 + Math.random() * 0.6; p.held = 0; } p.edge = e;
      if (!p.scared && !p.who && Math.random() < 0.3) p.pause = 5 + Math.random() * 12;
      return;
    }
    dx /= d; dz /= d;
    if (!people.length) { const [gx, gz] = around(p, p.x + dx * d, p.z + dz * d, cars, world), g = Math.hypot(gx - p.x, gz - p.z);
    if (g > 1e-3) { dx = (gx - p.x) / g; dz = (gz - p.z) / g; } }
    if (p.scared > 0) speed = p.fear ? 4.4 : 3.4;
    if (p.scared > 0 && p.fear) {      // away from the fight, leaning to the street
      const ex = p.x - p.fear.x, ez = p.z - p.fear.z, l = Math.hypot(ex, ez) || 1; if (l < 30) { dx = dx * 0.35 + ex / l; dz = dz * 0.35 + ez / l; const q = Math.hypot(dx, dz) || 1; dx /= q; dz /= q; }
    } else if (!p.scared) p.fear = null;
  }
  if (people.length && !pass && speed) [dx, dz] = steer(p, dx, dz, speed, dt, world, people, cars);
  p.yaw = turnTo(p.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
  const x0 = p.x, z0 = p.z; p.hx = dx * speed; p.hz = dz * speed;
  p.x += dx * speed * dt; p.z += dz * speed * dt;
  for (const c of cars) if (!threats.includes(c)) pushFromCar(p, c);      // a fast car knocks down instead, see game.js
  for (const q of people) {      // shoulders do not pass through each other
    if (q === p || q.alive === false || q.car || q.down > 0) continue; const ex = p.x - q.x, ez = p.z - q.z; if (Math.abs(ex) > 0.6 || Math.abs(ez) > 0.6) continue;
    const d = Math.hypot(ex, ez); if (d < 0.6 && d > 1e-6 && Math.abs((q.y ?? p.y) - p.y) < 2) { p.x += (ex / d) * (0.6 - d) * 0.5; p.z += (ez / d) * (0.6 - d) * 0.5; }
  }
  if (!pass) world.push(p, PED_R);
  const y = world.floor(p.x, p.z, p.y);
  if (world.sea.wet(p.x, p.z) && y < world.sea.level.at(p.x, p.z)) { p.x = x0; p.z = z0; } else p.y = y;      // nobody walks into a river
  p.speed = Math.hypot(p.x - x0, p.z - z0) / dt;
  p.stuck = !p.foe && p.speed < speed * 0.3 ? p.stuck + dt : 0;
  if (p.stuck > 1.5) { if (!p.scared && p.edge && !p.via) world.walks.jam(p.edge); p.goal = null; [p.from, p.to] = [p.to, p.from]; p.stuck = 0; p.route = null; p.turns = (p.turns || 0) + 1; }
  if (p.turns > 3) { p.turns = 0; p.alive = false; }
}
