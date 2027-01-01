// Fist fights: who reaches whom, who falls, runs away or hits back. Rules only, no graphics.
export const RISE = 2.7;       // seconds to get up
export const BLOWS = {      // clip: speed, start, moment of contact, whole length, reach, harm
  jab: { rate: 1.6, from: 0.08, at: 0.17, len: 0.44, reach: 1.5, harm: 16 },
  cross: { rate: 1.6, from: 0.1, at: 0.24, len: 0.52, reach: 1.5, harm: 24 },
  kick: { rate: 1.35, from: 0.4, at: 0.3, len: 0.6, reach: 1.75, harm: 38, fell: true },
};
const CHAIN = ['jab', 'cross', 'kick'], turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export class Fight {
  // on: play(who, clip, options), sound(name, who), tell(text), car(c, blow): a blow on a car
  constructor(me, peds, on) { this.me = me; this.peds = peds; this.on = on; this.blow = null; this.chain = 0; this.calm = 9; me.hp = 100; me.down = 0; me.stun = 0; }

  get busy() { return !!this.blow || this.me.down > 0 || this.me.stun > 0; }
  near(r, q = this.me) { return this.peds.filter((p) => p.alive && p.down <= 0 && Math.abs(p.y - q.y) < 1.5 && Math.hypot(p.x - q.x, p.z - q.z) < r); }

  // the player strikes; cars: what else can be struck
  swing(cars = []) {
    const { me } = this; if (me.car || this.busy) return false;
    let best = null, least = 1e9;
    for (const p of this.near(2.6)) { const a = Math.abs(turn(me.yaw, Math.atan2(p.x - me.x, p.z - me.z))), d = Math.hypot(p.x - me.x, p.z - me.z) + a * 0.5 - (p.foe ? 0.7 : 0); if (a < 2.2 && d < least) { least = d; best = p; } }
    let car = null;
    if (!best) for (const c of cars) { const d = Math.hypot(c.x - me.x, c.z - me.z); if (d < 3.2 && Math.abs(turn(me.yaw, Math.atan2(c.x - me.x, c.z - me.z))) < 1.5) car = c; }
    if (best) me.yaw = Math.atan2(best.x - me.x, best.z - me.z);
    if (this.calm > 1.4) this.chain = 0;
    const name = car ? 'kick' : CHAIN[this.chain++ % 3], b = BLOWS[name];
    this.blow = { ...b, name, t: 0, mark: best, car }; this.calm = 0;
    this.on.play(me, name, { rate: b.rate, from: b.from, again: true }); this.on.sound('swing', me);
    return true;
  }

  // knocks somebody down; (dx, dz): where to
  fell(p, dx, dz, speed = 3, time = 1.6, up = 0) {
    const l = Math.hypot(dx, dz) || 1; p.vx = (dx / l) * speed; p.vz = (dz / l) * speed; p.yaw = Math.atan2(-dx, -dz); p.vy = up; p.down = time + RISE; p.stun = 0; p.fell = false; p.pause = 0;
    this.on.play(p, 'fall', { rate: 1.5, from: 0.25, hold: true, again: true });
  }

  strike(p, from, b) {      // p gets a blow
    if (from === this.me) this.on.blow?.(p, b); else if (p === this.me) this.on.paid?.(from, b.harm * 0.5 >= p.hp);
    const dx = p.x - from.x, dz = p.z - from.z, me = p === this.me; p.hp -= me ? b.harm * 0.5 : b.harm; this.on.sound(b.fell ? 'heavy' : 'punch', p);
    if (b.fell || p.hp <= 0) {
      const out = p.hp <= 0; this.fell(p, dx, dz, 2.6, out ? (me ? 2.2 : 7) : 1.2);
      if (out) { p.hp = me ? 100 : 60; if (!me) { p.foe = null; p.brave = false; } else { for (const q of this.peds) q.foe = null; this.on.tell('Вас сбили с ног'); } }
    } else { p.stun = 0.35; p.vx = (dx / (Math.hypot(dx, dz) || 1)) * 2.2; p.vz = (dz / (Math.hypot(dx, dz) || 1)) * 2.2; p.yaw = Math.atan2(-dx, -dz); this.on.play(p, 'hit', { again: true }); }
    if (me) return;
    if (p.brave && p.hp > 25) { if (!p.foe) { p.foe = from; p.wait = 0.7; } } else { p.foe = null; p.scared = 12; p.fear = from; }
  }

  alarm(x, z, r, from) {      // everybody near runs
    for (const p of this.peds) if (p.alive && p.down <= 0 && !p.foe && Math.hypot(p.x - x, p.z - z) < r) { if (!p.scared && Math.random() < 0.3) this.on.sound('gasp', p); p.scared = 6 + Math.random() * 6; p.fear = { x: from?.x ?? x, z: from?.z ?? z }; p.pause = 0; }
  }

  step(dt) {
    const { me, on } = this, b = this.blow; this.calm += dt;
    if (b) {
      b.t += dt;
      if (!b.done && b.t >= b.at) {
        b.done = true;
        const hit = this.near(b.reach).filter((p) => p === b.mark || Math.abs(turn(me.yaw, Math.atan2(p.x - me.x, p.z - me.z))) < 0.8)[0];
        if (hit) { this.strike(hit, me, b); this.alarm(me.x, me.z, 16, me); } else if (b.car && Math.hypot(b.car.x - me.x, b.car.z - me.z) < 3.3) { on.car(b.car, b); this.alarm(me.x, me.z, 10, me); }
      }
      if (b.t >= b.len) this.blow = null;
    }
    // the player on the ground and back up
    if (me.down > 0) { me.down -= dt; if (me.down <= RISE && !me.fell) { me.fell = true; on.play(me, 'rise', { rate: 3.9 / RISE, grow: 0.3 }); } if (me.down <= 0) on.play(me, null); }
    else if (me.stun > 0) me.stun -= dt;
    me.safe = me.hp < (this.was ?? 100) ? 0 : (me.safe ?? 9) + dt; if (me.safe > 5) me.hp = Math.min(100, me.hp + 9 * dt); this.was = me.hp;
    let foes = 0;
    for (const p of this.peds) {
      if (!p.alive) { p.foe = null; continue; }
      if (p.down > 0) { if (p.down <= RISE && !p.fell) { p.fell = true; on.play(p, 'rise', { rate: 3.9 / RISE, grow: 0.3 }); } p.was = 'down'; continue; }
      if (p.was === 'down') { p.was = null; on.play(p, null); }
      if (p.foe) {
        const d = Math.hypot(me.x - p.x, me.z - p.z); foes++;
        if (d > 28 || me.car) { p.foe = null; on.play(p, null); continue; }
        if (p.stun > 0) continue;
        if (p.hitIn > 0 && (p.hitIn -= dt) <= 0 && d < 1.6 && me.down <= 0) this.strike(me, p, p.blow);
        p.wait = (p.wait ?? 1) - dt;
        if (d < 1.45 && p.wait <= 0 && me.down <= 0) { const n = Math.random() < 0.6 ? 'jab' : 'cross'; p.blow = BLOWS[n]; p.hitIn = p.blow.at; p.wait = 1.1 + Math.random() * 1.1; p.guard = 0.6; on.play(p, n, { rate: p.blow.rate, from: p.blow.from, again: true }); on.sound('swing', p); }
        else if ((p.guard = (p.guard ?? 0) - dt) <= 0) on.play(p, d < 2.6 ? 'guard' : null);
        continue;
      }
      // those who stand make gestures
      const want = p.pause > 0 && !p.scared ? (p.gesture === 'idle' ? null : (p.gesture ||= ['talk', 'talk', 'angry'][Math.floor(Math.random() * 3)])) : null;
      if (want !== p.shown && p.stun <= 0) { p.shown = want; on.play(p, want, { grow: 0.4 }); }
    }
    // fists stay up while somebody is after the player
    const ready = !this.busy && !me.car && (foes > 0 || this.calm < 2.5) && Math.hypot(me.vx, me.vz) < 0.6;
    if (!this.busy && !me.act) { me.talk = Math.hypot(me.vx, me.vz) < 0.4 ? Math.max(0, (me.talk || 0) - dt) : 0; on.play(me, ready ? 'guard' : me.talk > 0 ? 'talk' : null); }
  }
}
