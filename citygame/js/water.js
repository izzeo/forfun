// Rivers, canals and ponds as real water below the ground, and the bridges over
// them. No graphics here, so all of it can be tested in Node.
import { Relief, GRID, REACH } from './relief.js';

export const BED = 1.5;                   // how deep one sinks
const S = REACH * 2, N = S / GRID, DROP = 1.3;       // one mark per metre; water stands this much below its banks
const key = (p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// polygons of a thick line: a piece for every stretch and a disc for every bend
export function ribbonRings(pts, w) {
  const h = w / 2, out = [];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az);
    if (l < 0.01) continue;
    const nx = ((bz - az) / l) * h, nz = (-(bx - ax) / l) * h;
    out.push([[ax + nx, az + nz], [ax - nx, az - nz], [bx - nx, bz - nz], [bx + nx, bz + nz]]);
  }
  for (const c of pts.slice(1, -1)) out.push(Array.from({ length: 12 }, (_, k) => [c[0] + Math.cos(k * 0.5236) * h, c[1] + Math.sin(k * 0.5236) * h]));
  return out;
}

export class Sea {
  constructor(city, relief) {
    this.relief = relief;
    this.bodies = city.areas.filter((a) => a.kind === 'water' && (a.ring || a.width >= 5));
    this.any = this.bodies.length > 0;
    for (const a of this.bodies) a.sunk = true;
    if (!this.any) return;
    this.mask = new Uint8Array(S * S);
    for (const a of this.bodies) {
      if (a.ring) this.stamp([a.ring, ...(a.holes || [])]);
      else for (const r of ribbonRings(a.line, a.width)) this.stamp([r]);
    }
    this.fill();
  }
  // marks the inside of the rings with 255 (or clears it), edges get a share
  stamp(rings, clear = false) {
    let lo = S, hi = 0;
    for (const r of rings) for (const p of r) { lo = Math.min(lo, p[1] + REACH); hi = Math.max(hi, p[1] + REACH); }
    lo = Math.max(0, Math.floor(lo)); hi = Math.min(S - 1, Math.ceil(hi));
    const row = new Float32Array(S + 1);
    for (let y = lo; y <= hi; y++) {
      row.fill(0); let any = false;
      for (let q = 0; q < 4; q++) {
        const z = y + (q + 0.5) / 4 - REACH, xs = [];
        for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
          const a = r[i], b = r[j];
          if (a[1] > z !== b[1] > z) xs.push(((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0] + REACH);
        }
        xs.sort((a, b) => a - b);
        for (let i = 0; i + 1 < xs.length; i += 2) {
          const a = Math.max(0, xs[i]), b = Math.min(S, xs[i + 1]);
          if (b <= a) continue;
          any = true;
          for (let x = Math.floor(a); x < b; x++) row[x] += (Math.min(b, x + 1) - Math.max(a, x)) / 4;
        }
      }
      if (!any) continue;
      for (let x = 0; x < S; x++) if (row[x]) {
        const i = y * S + x, v = Math.min(255, Math.round(row[x] * 255));
        this.mask[i] = clear ? Math.min(this.mask[i], 255 - v) : Math.max(this.mask[i], v);
      }
    }
  }
  wet(x, z) {
    if (!this.any) return false;
    const i = Math.floor(x + REACH), j = Math.floor(z + REACH);
    return i >= 0 && j >= 0 && i < S && j < S && this.mask[j * S + i] > 127;
  }
  // The surface: below every bank nearby and smooth along the river. The lowest
  // ground around, then an average over the same window, is never above the ground.
  fill() {
    const W = N + 1, src = this.relief, near = new Uint8Array(W * W), R = 2;
    for (let j = 0; j < S; j += 2) for (let i = 0; i < S; i += 2) if (this.mask[j * S + i]) {
      const o = Math.floor(j / GRID) * W + Math.floor(i / GRID);
      near[o] = near[o + 1] = near[o + W] = near[o + W + 1] = 1;
    }
    const pass = (from, fn) => {
      const to = new Float32Array(W * W).fill(Infinity);
      for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
        if (!near[j * W + i]) continue;
        const v = [];
        for (let b = Math.max(0, j - R); b <= Math.min(N, j + R); b++) for (let a = Math.max(0, i - R); a <= Math.min(N, i + R); a++) if (near[b * W + a]) v.push(from[b * W + a]);
        to[j * W + i] = fn(v);
      }
      return to;
    };
    const low = pass(src.h, (v) => Math.min(...v)), h = pass(low, (v) => v.reduce((s, q) => s + q, 0) / v.length - DROP);
    for (let k = 0; k < 3; k++) {      // goes on a little past the banks, so that slopes can be read at the edge
      const was = h.slice();
      for (let i = 0; i < h.length; i++) if (was[i] === Infinity) { const v = [i - 1, i + 1, i - W, i + W].map((q) => was[q]).filter((q) => q < Infinity); if (v.length) h[i] = v.reduce((t, q) => t + q, 0) / v.length; }
    }
    for (let i = 0; i < h.length; i++) if (h[i] === Infinity) h[i] = src.h[i] - DROP;
    this.level = Object.assign(new Relief(), { flat: false, h });
    this.cells = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (near[j * W + i] && near[j * W + i + 1] && near[j * W + W + i] && near[j * W + W + i + 1]) this.cells.push([i, j]);
  }
  // the edges between water and land, with the direction towards the land
  shores() {
    const out = [], edge = (a, b) => {
      const l = dist(a, b), n = Math.max(1, Math.round(l / 8));
      if (l < 0.05) return;
      const ox = (b[1] - a[1]) / l, oz = -(b[0] - a[0]) / l;
      for (let k = 0; k < n; k++) {
        const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], p = at(k / n), q = at((k + 1) / n), m = at((k + 0.5) / n);
        if (Math.max(Math.abs(m[0]), Math.abs(m[1])) > REACH - 2) continue;
        const r = this.wet(m[0] + ox * 1.1, m[1] + oz * 1.1), s = this.wet(m[0] - ox * 1.1, m[1] - oz * 1.1);
        if (r !== s) out.push({ a: p, b: q, n: r ? [-ox, -oz] : [ox, oz] });
      }
    };
    for (const a of this.bodies) {
      if (a.ring) for (const r of [a.ring, ...(a.holes || [])]) r.forEach((p, i) => edge(p, r[(i + 1) % r.length]));
      else for (const s of [1, -1]) { const o = offset(a.line, (a.width / 2) * s); for (let i = 1; i < o.length; i++) edge(o[i - 1], o[i]); }
    }
    return out;
  }
}

// the line moved sideways, corners kept
export function offset(pts, d) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = dist(a, b) || 1;
    return [p[0] + ((b[1] - a[1]) / l) * d, p[1] - ((b[0] - a[0]) / l) * d];
  });
}

// ------------------------------------------------------------------ bridges
const small = (r) => /service|track/.test(r.kind);
const length = (pts) => pts.slice(1).reduce((s, p, i) => s + dist(p, pts[i]), 0);

// cut a line at distances from its start
function cutLine(pts, at) {
  const out = [], rest = [...at];
  let cur = [pts[0]], s = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = dist(a, b);
    while (rest.length && rest[0] < s + l - 0.05) {
      const t = (rest.shift() - s) / l, m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (t > 0.01) { cur.push(m); out.push(cur); cur = [m]; }
    }
    cur.push(b); s += l;
  }
  return [...out, cur];
}
// points no more than `step` apart; s is the way from the start
function walk(pts, step) {
  const out = [{ p: pts[0], s: 0 }];
  let s = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = dist(a, b), n = Math.max(1, Math.ceil(l / step));
    for (let k = 1; k <= n; k++) out.push({ p: [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], s: s + (l * k) / n });
    s += l;
  }
  return out;
}

// A street that simply crosses water on the map must have a bridge there too
function guessBridges(city, sea) {
  city.roads = city.roads.flatMap((r) => {
    if (r.bridge) return [r];
    const way = walk(r.pts, 2), cuts = [];
    let from = -1;
    way.forEach(({ p }, i) => {
      const wet = sea.wet(...p);
      if (wet && from < 0) from = i;
      if (wet || from < 0) return;
      const a = way[from], b = way[i - 1], m = way[(from + i - 1) >> 1], q = way[Math.min(way.length - 1, ((from + i - 1) >> 1) + 1)], l = dist(m.p, q.p) || 1, w = r.width / 2 + 2.5;
      const ox = ((q.p[1] - m.p[1]) / l) * w, oz = (-(q.p[0] - m.p[0]) / l) * w;
      if (from > 0 && b.s - a.s >= 6 && sea.wet(m.p[0] + ox, m.p[1] + oz) && sea.wet(m.p[0] - ox, m.p[1] - oz)) cuts.push([Math.max(0.1, a.s - 3), Math.min(way.at(-1).s - 0.1, b.s + 3)]);
      from = -1;
    });
    if (!cuts.length) return [r];
    const marks = [];
    for (const c of cuts) if (marks.length && c[0] <= marks.at(-1)[1] + 2) marks.at(-1)[1] = c[1]; else marks.push(c);
    return cutLine(r.pts, marks.flat()).map((pts) => {
      const mid = walk(r.pts, 2).find((w) => dist(w.p, pts[0]) < 1.2)?.s ?? 0;
      return { ...r, pts, bridge: marks.some((m) => mid >= m[0] - 1.3 && mid < m[1] - 1.3) };
    });
  });
}

// Joins the pieces of every bridge, finds how high it must be and raises the
// streets that lead to it. Returns decks: { way: [{p, s, h, solid}], half, road }.
export function buildDecks(city, relief, sea) {
  if (sea.any) guessBridges(city, sea);
  const ends = new Map(), uses = new Map(), put = (m, k, v) => { if (m.has(k)) m.get(k).push(v); else m.set(k, [v]); };
  const index = (r) => { put(ends, key(r.pts[0]), r); put(ends, key(r.pts.at(-1)), r); for (const p of r.pts) uses.set(key(p), (uses.get(key(p)) || 0) + 1); };
  city.roads.forEach(index);
  const taken = new Set(), decks = [];
  const flat = (p) => Math.max(Math.abs(p[0]), Math.abs(p[1])) > 558;      // cut by the edge of the map, not a real end
  for (const first of city.roads.filter((r) => r.bridge)) {
    if (taken.has(first)) continue;
    taken.add(first);
    const roads = [first];
    let pts = first.pts.slice();
    for (let side = 0; side < 2; side++) {      // the same bridge may be drawn in several pieces
      for (;;) {
        const k = key(pts.at(-1)), next = (ends.get(k) || []).filter((r) => r.bridge && !taken.has(r) && r.drive === first.drive);
        if (next.length !== 1) break;
        const r = next[0]; taken.add(r); roads.push(r);
        pts = pts.concat((key(r.pts[0]) === k ? r.pts : r.pts.slice().reverse()).slice(1));
      }
      pts.reverse();
    }
    const L = length(pts), g = first.drive ? 0.065 : 0.2, steep = first.drive ? 0.12 : 0.5, way = walk(pts, 4);
    // how high it must be over what it crosses
    const needs = [];
    for (const { p, s } of way) if (sea.wet(...p)) needs.push([s, sea.level.at(...p) + (L > 40 ? 3 : 1.25)]);
    for (const r of city.roads) {
      if (roads.includes(r) || (r.bridge && r.layer >= first.layer)) continue;
      let s = 0;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
        for (let j = 1; j < r.pts.length; j++) {
          const c = r.pts[j - 1], d = r.pts[j], ex = d[0] - c[0], ez = d[1] - c[1], den = dx * ez - dz * ex;
          if (Math.abs(den) < 1e-6) continue;
          const t = ((c[0] - a[0]) * ez - (c[1] - a[1]) * ex) / den, u = ((c[0] - a[0]) * dz - (c[1] - a[1]) * dx) / den;
          if (t < 0 || t > 1 || u < 0 || u > 1 || s + l * t < 2 || s + l * t > L - 2) continue;
          const x = [a[0] + dx * t, a[1] + dz * t], need = relief.at(...x) + (r.drive ? 5 : 3.2);
          for (const o of [-1, 1]) needs.push([s + l * t + (o * r.width) / 2, need]);
        }
        s += l;
      }
    }
    // streets that lead up to it
    const ramp = [0, 0];
    for (let side = 0; side < 2; side++) {
      const end = side ? pts.at(-1) : pts[0], up = Math.max(0, ...needs.map(([s, h]) => h - g * (side ? L - s : s))) - relief.at(...end);
      let want = up > 0.3 && !flat(end) ? Math.min(110, up / g + 6) : 0, at = end;
      while (want > 4) {
        const k = key(at), r = (ends.get(k) || []).filter((q) => !taken.has(q));
        if (r.length !== 1 || uses.get(k) !== 2 || r[0].drive !== first.drive || r[0].bridge) break;
        const road = r[0], line = key(road.pts[0]) === k ? road.pts : road.pts.slice().reverse();
        let s = 0, stop = length(line);
        for (let i = 1; i < line.length - 1; i++) { s += dist(line[i - 1], line[i]); if (uses.get(key(line[i])) > 1) { stop = s; break; } }      // a junction stays on the ground
        const cut = Math.min(want, stop);
        if (cut < 2) break;
        const [part, rest] = cut < length(line) - 2 ? cutLine(line, [cut]) : [line, null];
        city.roads.splice(city.roads.indexOf(road), 1);
        const up1 = { ...road, pts: part, ramp: true };
        taken.add(up1); roads.push(up1); city.roads.push(up1);
        if (rest) { const q = { ...road, pts: rest }, e = key(line.at(-1)); city.roads.push(q); ends.set(e, ends.get(e).map((z) => (z === road ? q : z))); put(ends, key(rest[0]), q); uses.set(key(rest[0]), 2); }
        const l = length(part);
        ramp[side] += l; want -= l; at = part.at(-1);
        pts = side ? pts.concat(part.slice(1)) : part.slice().reverse().concat(pts.slice(1));
        if (rest || cut === stop && stop < length(line) - 0.1) break;
      }
    }
    // heights along the whole way
    const full = walk(pts, 4), A = ramp[0], T = full.at(-1).s, B = T - ramp[1], ground = ({ p }) => relief.at(...p);
    const near = (s) => full.reduce((b, q) => (Math.abs(q.s - s) < Math.abs(b.s - s) ? q : b));
    const free = [flat(pts[0]), flat(pts.at(-1))], zA = ground(near(A)), zB = ground(near(B));
    const shape = full.map((q) => {
      q.solid = q.s < A - 0.01 || q.s > B + 0.01; q.g = ground(q);
      const line = q.solid ? q.g : zA + ((zB - zA) * (q.s - A)) / Math.max(1, B - A);
      q.low = sea.wet(...q.p) ? -1e9 : q.g + 0.05;
      return Math.max(line, q.low, ...needs.map(([s, h]) => h - g * Math.abs(q.s - A - s)));
    });
    const base = [ground(full[0]), ground(full.at(-1))], cap = (h, q) => Math.max(q.low, Math.min(h, free[0] ? 1e9 : base[0] + 0.05 + steep * q.s, free[1] ? 1e9 : base[1] + 0.05 + steep * (T - q.s)));
    let h = shape.map((v, i) => cap(v, full[i]));
    for (let k = 0; k < 5; k++) h = h.map((v, i) => (i && i < h.length - 1 ? Math.max(full[i].low, (h[i - 1] + v * 2 + h[i + 1]) / 4) : v));
    full.forEach((q, i) => { q.h = h[i]; });
    const width = Math.max(...roads.map((r) => r.width)), half = first.drive ? width / 2 + (small(first) ? 0.5 : 2) : width / 2 + 0.4;
    for (const r of roads) { r.deck = true; r.half = half; }
    decks.push({ way: full, half, width, road: first, length: B - A, cap, base });
  }
  // twin bridges and the paths beside them stand at one height and have no fence in between
  const over = (d, p, gap) => {
    let best = null, least = d.half + gap;
    for (let i = 1; i < d.way.length; i++) {
      const a = d.way[i - 1], b = d.way[i], dx = b.p[0] - a.p[0], dz = b.p[1] - a.p[1], t = Math.max(0, Math.min(1, ((p[0] - a.p[0]) * dx + (p[1] - a.p[1]) * dz) / (dx * dx + dz * dz || 1)));
      const l = Math.hypot(p[0] - a.p[0] - dx * t, p[1] - a.p[1] - dz * t);
      if (l < least) { least = l; best = a.h + (b.h - a.h) * t; }
    }
    return best;
  };
  const along = (a, b) => a.way.filter((q) => over(b, q.p, a.half + 1.5) !== null).length > a.way.length * 0.4;
  decks.forEach((d, n) => { d.beside = decks.filter((e) => e !== d && (along(d, e) || along(e, d))); d.sink = !d.beside.length ? 0 : d.road.drive ? (n % 4) * 0.008 : 0.06; });
  for (let k = 0; k < 3; k++) for (const d of decks) if (d.beside.length) {
    [d.way[0], d.way.at(-1)].forEach((q, i) => { for (const e of d.beside) if (e.half > d.half) d.base[i] = Math.max(d.base[i], over(e, q.p, d.half + 1.5) ?? -1e9); });      // a path that starts from the bridge itself
    let h = d.way.map((q) => d.cap(Math.max(q.h, ...d.beside.map((e) => over(e, q.p, d.half + 1.5) ?? -1e9)), q));
    for (let j = 0; j < 3; j++) h = h.map((v, i) => (i && i < h.length - 1 ? Math.max(d.way[i].low, (h[i - 1] + v * 2 + h[i + 1]) / 4) : v));
    d.way.forEach((q, i) => { q.h = h[i]; });
  }
  for (const d of decks) for (let i = 1; i < d.way.length; i++) {
    const a = d.way[i - 1], b = d.way[i], l = dist(a.p, b.p) || 1, o = d.half + 0.3, m = [(a.p[0] + b.p[0]) / 2, (a.p[1] + b.p[1]) / 2], h = (a.h + b.h) / 2;
    b.open = [1, -1].map((s) => d.beside.some((e) => Math.abs((over(e, [m[0] + ((b.p[1] - a.p[1]) / l) * o * s, m[1] - ((b.p[0] - a.p[0]) / l) * o * s], 0) ?? 1e9) - h) < 0.35));
  }
  // ordinary streets and embankments are land
  if (sea.any) for (const r of city.roads) if (!r.deck || r.ramp) for (const q of ribbonRings(r.pts, r.ramp ? r.half * 2 + 1 : r.width + (r.drive && !small(r) ? 4.6 : 1.5))) sea.stamp([q], true);
  return decks;
}
