// The residents: about two hundred people with a home, work, friends and a memory. The ones near the player
// walk the streets (45 at most), the rest live on as numbers: they rest, work and pass on the news. No graphics.
import { closest, placePed } from './world.js';
import { newMind, bold, calm, live, gossip, sorry, top } from './mind.js';
import { NAMES, phrase } from './words.js';

const SIZE = 200, NEAR = 190, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const seeded = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// the day: [from hour, share of people outside, where they go: work, food, shop, stroll, home]
const DAY = [[0, 0.3, 0, 1, 0, 2, 9], [5, 0.5, 4, 1, 1, 3, 1], [7, 0.95, 9, 2, 1, 1, 0], [10, 0.85, 3, 2, 4, 3, 1], [12, 1, 2, 7, 3, 2, 1], [14.5, 0.9, 3, 2, 4, 3, 2], [17, 1, 0, 3, 3, 2, 7], [20, 0.75, 0, 4, 1, 3, 6], [22.5, 0.4, 0, 2, 0, 2, 9]];
export const hours = (h) => { let d = DAY[0]; for (const q of DAY) if (h >= q[0]) d = q; return { share: d[1], go: { work: d[2], food: d[3], shop: d[4], stroll: d[5], home: d[6] } }; };
const LEISURE = /food|culture|sport|beauty/, ERRAND = /shop|pharmacy|bank|health|auto|state/;

export class Town {
  // on: say(ped, text, seconds), dress(ped, sex, seed), news(text)
  constructor(world, city, places, peds, me, on, { rnd = null, memory = null } = {}) {
    Object.assign(this, { world, peds, me, on, memory, t: 0, tick: 0, far: 0, ids: 1, hour: 12 });
    const key = `${(city.lat ?? 0).toFixed(3)},${(city.lon ?? 0).toFixed(3)}`; let s = 7; for (const c of key) s = (Math.imul(s, 31) + c.charCodeAt(0)) | 0;
    this.rnd = rnd || seeded(s); this.key = `district-${(s >>> 0).toString(36)}`;
    this.local = city.lat > 35 && city.lat < 46 && city.lon > 55 && city.lon < 80; this.hi = this.local ? 'Салом!' : 'Здравствуйте!';
    const spots = places.filter((p) => p.b && p.sign).map((p) => this.door(p.b, p.x, p.z, { group: p.group, title: !p.name ? p.label : p.name.toLowerCase().includes(p.label.toLowerCase()) ? p.name[0].toUpperCase() + p.name.slice(1) : `${p.label} «${p.name}»` })).filter(Boolean);
    const homes = [], all = city.buildings.filter((b) => !b.use && b.height > 2.9 && !/^(shed|garage|garages|kiosk|roof|hut|service|carport|greenhouse|industrial|warehouse)$/.test(b.kind || ''));
    const gap = Math.max(1, all.length / 150); for (let i = 0; i < all.length; i += gap) { const d = this.door(all[Math.floor(i)], null, null, { home: true, title: 'Дом' }); if (d) homes.push(d); }
    this.places = spots; this.homes = homes;
    this.people = world.edges.length ? Array.from({ length: SIZE }, (_, id) => this.born(id)) : [];
    for (const r of this.people) for (let k = 0; k < 3; k++) {      // friends live nearby
      let best = null, d = 1e9; for (let j = 0; j < 6; j++) { const q = this.people[Math.floor(this.rnd() * SIZE)], l = q === r || r.friends.has(q) ? 1e9 : r.home && q.home ? Math.hypot(r.home.x - q.home.x, r.home.z - q.home.z) : this.rnd() * 500; if (l < d) { d = l; best = q; } }
      if (best) { r.friends.add(best); best.friends.add(r); }
    }
    this.recall();
  }
  born(id) {
    const { rnd } = this, sex = rnd() < 0.5 ? 'f' : 'm', names = NAMES[this.local ? 'local' : 'other'][sex], any = (l) => l[Math.floor(rnd() * l.length)];
    return { id, sex, name: any(names), seed: Math.floor(rnd() * 1e6), home: any(this.homes) || null, work: rnd() < 0.72 ? any(this.places) || null : null, shift: (rnd() - 0.5) * 2, pace: 1.1 + rnd() * 0.6, mind: newMind(rnd), friends: new Set(), ped: null, inside: null, until: 0, met: -99, spoke: -99, talks: 0, chat: 0 };
  }
  // where a house is entered: the wall towards the nearest street
  door(b, x, z, o) {
    const { world } = this; if (x == null) { x = b.ring.reduce((s, p) => s + p[0], 0) / b.ring.length; z = b.ring.reduce((s, p) => s + p[1], 0) / b.ring.length; }
    const near = world.walks.near(x, z, 60); if (!near.length) return null; let [, , sx, sz] = near[0];
    let wall = null, w = 1e9; const fx = o.home ? sx : x, fz = o.home ? sz : z;
    b.ring.forEach((p, i) => { const q = b.ring[(i + 1) % b.ring.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < 1.6) return; let [cx, cz] = closest({ ax: p[0], az: p[1], bx: q[0], bz: q[1] }, fx, fz); const l = Math.hypot(cx - fx, cz - fz), k = clamp(((cx - p[0]) * (q[0] - p[0]) + (cz - p[1]) * (q[1] - p[1])) / len, 0.7, len - 0.7); cx = p[0] + ((q[0] - p[0]) * k) / len; cz = p[1] + ((q[1] - p[1]) * k) / len; if (l < w) { w = l; wall = [cx, cz, -(q[1] - p[1]) / len, (q[0] - p[0]) / len]; } });
    if (!wall) return null;
    let [wx, wz, nx, nz] = wall; if (world.inside(wx + nx * 0.5, wz + nz * 0.5)) { nx = -nx; nz = -nz; }
    const at = { x: wx + nx * 0.8, z: wz + nz * 0.8 }, y = world.relief.at(at.x, at.z);
    if (world.inside(at.x, at.z) || world.sea.wet(at.x, at.z)) return null;
    // the pavement it opens to: on this side of the street and with nothing in between
    const way = world.walks.near(at.x, at.z, 50).slice(0, 12).find((l) => l[1].len > 2 && !l[1].road.deck && world.sight(at.x, y + 1, at.z, l[2], y + 1, l[3]) === 1 && !world.walks.over(at.x, at.z, l[2], l[3])); if (!way) return null;
    const edge = way[1]; [, , sx, sz] = way;
    return { ...o, ...at, in: [wx - nx * 0.6, wz - nz * 0.6], edge, sx, sz };
  }

  // ---- what to do next
  aim(r, p) {
    const { go } = hours((this.hour + r.shift + 24) % 24), w = { ...go }; if (!r.work) w.work = 0; if (!r.home) w.home = 0; if (r.mind.fear > 0.5) w.home += 6; if (r.mind.sad > 0.5) w.home += 2;
    if (r.was) w[r.was] *= 0.25;
    let k = Math.random() * Object.values(w).reduce((a, b) => a + b, 0), kind = 'stroll'; for (const q in w) { k -= w[q]; if (k < 0) { kind = q; break; } }
    let l = []; if (kind === 'work') l = [r.work]; else if (kind === 'home') l = [r.home];
    else if (kind !== 'stroll') { const test = kind === 'food' ? LEISURE : ERRAND; l = this.places.filter((q) => test.test(q.group) && q !== r.last).map((q) => [Math.hypot(q.x - p.x, q.z - p.z) * (0.6 + Math.random()), q]).sort((a, b) => a[0] - b[0]).slice(0, 8).map((q) => q[1]); }
    p.goal = p.route = null; r.goalKind = 'stroll';
    for (const g of l) {      // on foot along the pavements, so a near house over the river may be a long way
      if (!g || Math.hypot(g.x - p.x, g.z - p.z) > 300) continue;
      const way = g.edge === p.edge ? [] : this.world.walks.route(p.to, g.edge); if (!way || way.some((e) => e.shut || e.wild) || way.reduce((s, e) => s + e.len, 0) > 600) continue;
      p.route = way; p.goal = g; r.goalKind = kind; return;
    }
    r.rove = this.t + 50 + Math.random() * 90;
  }
  // gives a body to somebody: on the street out of sight, or out of a door
  enter(p, early) {
    const { me } = this, free = this.people.filter((r) => !r.ped && r.until <= this.t); if (!free.length) { p.alive = false; return false; }
    let r = null, best = -1e9;
    for (let i = 0; i < 14; i++) { const q = free[Math.floor(Math.random() * free.length)], at = q.inside || q.home; let s = Math.random() * 120 + Math.abs(q.mind.bond) * 70; if (at) { const d = Math.hypot(at.x - me.x, at.z - me.z); s -= q.inside ? (d < 150 ? -60 : d) : d * 0.35; } if (s > best) { best = s; r = q; } }
    const d = r.inside; let ok = false; p.who = null;
    if (d && !early && Math.hypot(d.x - me.x, d.z - me.z) < 150) {
      const e = d.edge, f = Math.random() < 0.5;
      Object.assign(p, { from: f ? e.a : e.b, to: f ? e.b : e.a, edge: e, keep: 0.1 + Math.random() * 0.9, hold: 0, lost: false, down: 0, scared: 0, stuck: 0, stun: 0, pause: 0, foe: null, fear: null, vx: 0, vz: 0, vy: 0, goal: null, route: null, alive: true, turns: 0, x: d.in[0], z: d.in[1], yaw: Math.atan2(d.x - d.in[0], d.z - d.in[1]), via: [{ x: d.x, z: d.z, pass: true }, { x: d.sx, z: d.sz }] });
      p.y = this.world.floor(d.x, d.z); ok = true;
    } else for (let i = 0; i < 5 && !ok; i++) { ok = placePed(p, this.world, me, early ? 6 : 55, 150); if (ok && !early && i < 4 && this.seen(p)) ok = false; }
    if (!ok) { p.alive = false; return false; }
    Object.assign(p, { who: r, pace: r.pace, hp: 100, brave: bold(r.mind), gesture: null, face: null, entered: null, calls: 0, turns: 0 }); r.ped = p; r.inside = null; r.rove = 0; r.met = Math.max(r.met, this.t - 42);
    const s = this.free(); p.post = s; if (s) { Object.assign(p, { x: s[0], z: s[1], yaw: s[2], y: this.world.floor(s[0], s[1]), via: null, goal: null, route: null, gesture: s[3] ? 'talk' : null }); this.on.dress?.(p, r.sex, r.seed); return true; }
    this.on.dress?.(p, r.sex, r.seed); this.aim(r, p); return true;
  }
  // at a market people stand at the counters: a free place there, or null
  free() { if (!this.stands || Math.random() < 0.2) return null; const l = this.stands.filter((s) => !this.peds.some((q) => q.alive && q.post === s)).sort((a, b) => Math.hypot(a[0] - this.me.x, a[1] - this.me.z) - Math.hypot(b[0] - this.me.x, b[1] - this.me.z)).filter((s) => Math.hypot(s[0] - this.me.x, s[1] - this.me.z) > 5); return l[Math.floor(Math.random() * Math.min(l.length, 34))] || null; }
  seen(p) { const { me } = this, y = this.world.relief.at(p.x, p.z); return this.looking?.(p.x, p.z) !== false && Math.hypot(p.x - me.x, p.z - me.z) < 130 && this.world.sight(me.x, me.y + 1.7, me.z, p.x, y + 1.5, p.z) === 1; }
  leave(p) {
    const r = p.who; p.alive = false; p.who = null; if (!r) return;
    r.ped = null; r.chatting = null; r.inside = p.entered || null; r.last = p.entered || r.last; r.was = p.entered ? r.goalKind : null; p.entered = null;
    r.until = this.t + (r.inside ? (r.was === 'work' || r.was === 'home' ? 60 : 25) + Math.random() * 90 : 8 + Math.random() * 30);
  }
  start(hour) { this.hour = hour; const n = this.want(); this.peds.forEach((p, i) => (i < n ? this.enter(p, true) : (p.alive = false))); }
  want() { return Math.round(this.peds.length * hours(this.hour).share); }

  // ---- events: who: victim, by: 'me'
  place(x, z) { let b = null, d = 70; for (const q of this.places) { const l = Math.hypot(q.x - x, q.z - z); if (l < d) { d = l; b = q; } } return b ? b.title : this.world.street(x, z, 60, (r) => r.name)?.road.name || 'соседний двор'; }
  event(kind, p, x, z, mag = 1) {
    const old = p?.who?.case, id = old && this.t - old.t < 30 ? old.id : ++this.ids; if (p?.who) p.who.case = { id, t: this.t };
    const e = { id, kind, mag, place: this.place(x, z), who: p?.who?.id }, r = p?.who;
    if (r) { if (p.began) e.mag *= 0.35; live(r.mind, e, 'self', this.t); r.chatting = null; p.brave = bold(r.mind); r.met = this.t; }
    let cry = 0;
    for (const q of this.peds) {
      const w = q.who; if (!q.alive || !w || q === p || q.down > 0) continue; const d = Math.hypot(q.x - x, q.z - z); if (d > (kind === 'blast' ? 60 : 24) || this.world.sight(x, q.y + 1.5, z, q.x, q.y + 1.5, q.z) < 1) continue;
      const mate = r && w.friends.has(r); live(w.mind, e, 'saw', this.t, mate ? 2.2 : 1); w.chatting = null; w.met = this.t;
      if (mate && !this.me.car && kind !== 'blast' && !q.foe && bold(w.mind)) { q.foe = this.me; q.wait = 0.5; q.scared = 0; this.say(q, r.sex === 'f' ? 'defendF' : 'defend', 3); } else if (cry < 2 && d < 16 && Math.random() < 0.5) { cry++; this.say(q, 'saw', 2.2); }
    }
    this.fame();
  }
  // what the district thinks; speaks up when it changes
  fame() {
    let n = 0, s = 0; for (const r of this.people) if (r.mind.mems.length) { n++; s += r.mind.bond; } const mean = n ? s / n : 0, now = n < 12 ? 0 : mean < -0.3 && n > 35 ? -2 : mean < -0.06 ? -1 : mean > 0.1 ? 1 : 0;
    if (now !== this.known && this.known !== undefined && now) this.on.news?.({ '-1': 'По району о вас пошла дурная слава', '-2': 'Вас боится весь район', 1: 'О вас в районе говорят хорошее' }[now]);
    this.known = now; return { n, mean };
  }

  // ---- talk
  say(p, key, s = 3, more = {}) { const r = p.who; if (r) this.on.say?.(p, phrase(key, { hi: this.hi, sex: r.sex, ...more }), s); }
  news(e) { return phrase(e.kind, { place: e.place }); }
  // the one the player can talk to
  partner() {
    const { me } = this; let best = null, d = 2.4; if (me.car || me.down > 0) return null;
    for (const p of this.peds) { if (!p.alive || !p.who || p.foe || p.scared || p.down > 0 || p.stun > 0 || (p.via && p.via[0]?.pass)) continue; const l = Math.hypot(p.x - me.x, p.z - me.z), a = Math.atan2(p.x - me.x, p.z - me.z) - me.yaw; if (l < d && Math.cos(a) > -0.2 && Math.abs(p.y - me.y) < 1.5) { d = l; best = p; } }
    return best;
  }
  guilty(r) { return r.mind.bond < -0.1; }
  talk(p) {
    const r = p.who, m = r.mind, { t } = this; p.pause = 4.5; p.face = this.me; p.gesture = 'talk'; r.chatting = null; r.met = t;
    if (this.guilty(r)) {
      if (t - r.spoke < 12) { this.say(p, 'refuse', 3); return 'no'; }
      r.spoke = t; const ok = sorry(m, t, Math.random()); p.gesture = ok ? 'talk' : 'angry'; this.say(p, ok ? 'sorry' : 'refuse', 3.5); return ok ? 'yes' : 'no';
    }
    if (t - r.spoke < 25 && r.talks % 3 === 0 && r.talks) { this.say(p, 'busy', 2.5); p.pause = 1.5; return 'busy'; }
    const n = r.talks++ % 3; if (n === 0 || t - r.spoke > 60) live(m, { id: `kind${Math.floor(t / 60)}`, kind: 'kind', mag: 1, place: '' }, 'self', t); r.spoke = t;
    const e = top(m, t, true);
    if (n === 0) this.say(p, m.bond > 0.3 ? 'friend' : 'hello', 3.5);
    else if (e && n === 1) this.say(p, e.how === 'heard' ? 'suspect' : 'warn', 4.5, { news: this.news(e), place: e.place });
    else if (n === 1 && p.goal) this.say(p, p.goal === r.home ? 'home' : 'goal', 4, { goal: p.goal.title });
    else if (r.work && n === 2) this.say(p, 'work', 4, { work: r.work.title }); else this.say(p, 'stroll', 3.5);
    return 'hi';
  }
  // two who met in the street stop for a word, and the news goes round
  meet(p, q) {
    const a = p.who, b = q.who, long = 7 + Math.random() * 7, c = { p, q, end: this.t + long, turn: 0, next: this.t + 0.8, news: null };
    const e = top(a.mind, this.t, true), f = top(b.mind, this.t, true); if (!e && f) [c.p, c.q] = [q, p];
    for (const [x, y] of [[p, q], [q, p]]) { x.pause = long; x.face = y; x.gesture = 'idle'; x.who.chatting = c; x.who.chat = this.t + 50 + Math.random() * 60; }
  }
  chat(c) {
    const ok = (p) => p.alive && p.who && p.who.chatting === c && !p.scared && !p.foe && p.down <= 0; if (!ok(c.p) || !ok(c.q) || this.t > c.end) { for (const p of [c.p, c.q]) if (p.who?.chatting === c) { p.who.chatting = null; p.face = null; p.pause = 0; p.gesture = null; } return; }
    if (this.t < c.next) return; c.next = this.t + 2.8;
    const [x, y] = c.turn++ % 2 ? [c.q, c.p] : [c.p, c.q], a = x.who, b = y.who; x.gesture = 'talk'; y.gesture = 'idle';
    const near = Math.hypot(x.x - this.me.x, x.z - this.me.z) < 17, e = top(a.mind, this.t, true);
    if (c.turn === 1 && e && gossip(a.mind, b.mind, this.t, a.friends.has(b) ? 1.2 : 1)) { c.news = e; if (near) this.say(x, 'ask', 3.4, { news: this.news(e) }); return; }
    if (near) this.say(x, c.turn === 2 && c.news ? 'reply' : c.turn % 2 ? (x.goal && /food|shop|beauty|sport|culture/.test(x.goal.group) && Math.random() < 0.35 ? 'chatGoal' : 'chat') : 'chatReply', 2.7, { goal: x.goal?.title });
  }
  // somebody notices the player
  react(p, d) {
    const r = p.who, m = r.mind, e = top(m, this.t, true); r.met = this.t;
    if (m.bond < -0.2 && e) {
      if (e.how !== 'heard' && bold(m) && !this.me.car) { p.foe = this.me; p.began = false; p.wait = 0.9; r.chatting = null; this.say(p, 'revenge', 3); }
      else { p.scared = 7; p.fear = this.me; p.pause = 0; r.chatting = null; m.fear = Math.max(m.fear, 0.4); this.say(p, e.how === 'heard' ? 'heardAfraid' : 'afraid', 2.6); }
    } else if (m.bond < -0.07 && e) { p.pause = 2.5; p.face = this.me; p.gesture = 'idle'; this.say(p, 'heardAfraid', 2.6); } else if (m.bond > 0.1 && d < 7) { p.pause = 2.6; p.face = this.me; p.gesture = 'talk'; this.say(p, m.bond > 0.3 ? 'friend' : 'hello', 3); }
  }

  step(dt) {
    const { me, peds } = this; this.t += dt;
    for (const p of peds) {      // bodies that went in, went far or were never here
      if (p.alive && Math.hypot(p.x - me.x, p.z - me.z) > NEAR) this.leave(p); else if (!p.alive && p.who) this.leave(p);
    }
    if ((this.tick += dt) < 0.25) return; const T = this.tick; this.tick = 0;
    if (this.stands && peds.filter((q) => q.alive && q.post).length < this.want() * 0.75) { const p = peds.find((q) => q.alive && (!q.post || Math.hypot(q.x - me.x, q.z - me.z) > 60) && !q.foe && !q.who?.chatting && (Math.hypot(q.x - me.x, q.z - me.z) > 40 || !this.seen(q))); if (p) this.leave(p); }
    let n = 0; for (const p of peds) if (p.alive) n++;
    if (n < this.want()) { const p = peds.find((q) => !q.alive); if (p) this.enter(p, false); }
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i], r = p.who; if (!p.alive || !r) continue;
      if (p.post && (p.foe || p.scared)) p.post = null; if (!p.post && !p.foe && !p.goal && !p.via && !p.scared && p.down <= 0 && this.t > r.rove) { r.was = r.goalKind === 'stroll' ? 'stroll' : null; this.aim(r, p); }
      if (r.chatting) { if (r.chatting.p === p) this.chat(r.chatting); continue; } if (p.pause <= 0) { p.face = null; p.gesture = p.post?.[3] && (this.t * 0.11 + i) % 1 < 0.5 ? 'talk' : null; }
      if (p.foe || p.scared || p.down > 0 || p.via) continue;
      const d = Math.hypot(p.x - me.x, p.z - me.z);
      if (d < 13 && !me.car && this.t - r.met > 45 && Math.cos(Math.atan2(me.x - p.x, me.z - p.z) - p.yaw) > 0.1 && this.world.sight(me.x, me.y + 1.5, me.z, p.x, p.y + 1.5, p.z) === 1) { this.react(p, d); if (r.met === this.t && (p.foe || p.scared || p.pause > 0)) continue; }
      if (p.post || p.pause > 0 || this.t < r.chat || p.edge.road.deck) continue;
      for (let j = i + 1; j < peds.length; j++) {
        const q = peds[j], o = q.who; if (!q.alive || !o || o.chatting || q.pause > 0 || q.foe || q.scared || q.down > 0 || q.via || this.t < o.chat || Math.abs(p.x - q.x) > 2.6 || Math.abs(p.z - q.z) > 2.6 || Math.abs(p.y - q.y) > 1) continue;
        if (p.edge.kind === 'cross' || q.edge.kind === 'cross' || this.world.walks.busy(p.x, p.z) || this.world.walks.busy(q.x, q.z)) continue;      // not in the middle of the road
        if (Math.random() < (r.friends.has(o) ? 0.9 : 0.25 + 0.35 * (r.mind.warm + o.mind.warm) / 2 + (top(r.mind, this.t, true) ? 0.25 : 0))) this.meet(p, q); else r.chat = o.chat = this.t + 8; break;
      }
    }
    if ((this.far += T) > 3) {      // the rest of the district
      for (const r of this.people) { calm(r.mind, this.far); if (r.ped && !r.ped.foe) r.ped.brave = bold(r.mind); }
      const aware = this.people.filter((r) => top(r.mind, this.t, true));      // news travels from friend to friend, loud news faster
      for (let i = 0; i < 2 && aware.length; i++) { const a = aware[Math.floor(Math.random() * aware.length)], l = [...a.friends], b = l[Math.floor(Math.random() * l.length)]; if (b && !a.chatting && Math.random() < 0.3 + top(a.mind, this.t, true).mag * 0.6) gossip(a.mind, b.mind, this.t, 1.2); }
      this.far = 0; this.fame(); if (this.t > (this.saveAt || 20)) { this.saveAt = this.t + 20; this.save(); }
    }
  }

  // ---- the district remembers after the game is closed
  save() {
    if (!this.memory) return; const r = {}; for (const q of this.people) if (q.mind.mems.length) { const m = q.mind; r[q.id] = [+m.bond.toFixed(3), +m.hot.toFixed(3), +m.timid.toFixed(3), m.mems.map((e) => ({ ...e, t: Math.round(e.t - this.t) })).sort((a, b) => b.mag - a.mag).slice(0, 4), q.talks]; }
    try { this.memory.setItem(this.key, JSON.stringify({ v: 1, at: Date.now(), ids: this.ids, r })); } catch { /* private mode or no room: they simply forget */ }
  }
  recall() {
    try {
      const d = JSON.parse(this.memory?.getItem(this.key) || 'null'); if (d?.v !== 1) return; const days = Math.max(0, (Date.now() - d.at) / 86400000), k = 0.8 ** days; this.ids = (d.ids || 0) + 1;
      for (const [id, [bond, hot, timid, mems, talks]] of Object.entries(d.r)) { const q = this.people[id]; if (q) { Object.assign(q.mind, { bond: clamp(bond * k, -1, 1), hot, timid, mems: mems.map((e) => ({ ...e, t: e.t - days * 600 })) }); q.talks = talks || 0; } }
    } catch { /* a spoilt record is the same as none */ }
  }
}
