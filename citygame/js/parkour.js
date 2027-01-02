// Jumping over things and climbing onto them. Finds what is in front of the player and leads
// the body over it; the movements themselves are in moves.js. No graphics.
export const REACH_UP = 3.3, VAULT = 1.35;      // how high a ledge can be caught; what is taken without hands over the head
// the shape of a car from the boot to the bonnet: [along, height]
const BODY = [[-2.1, 0.85], [-1.5, 0.95], [-0.7, 1.25], [0.35, 1.25], [1, 0.86], [2.1, 0.62]];
export function carTop(c, x, z) {
  const s = Math.sin(c.yaw), k = Math.cos(c.yaw), dx = x - c.x, dz = z - c.z, u = dx * k - dz * s, v = dx * s + dz * k;
  if (Math.abs(u) > 0.92 || Math.abs(v) > 2.1) return null;
  for (let i = 1; i < BODY.length; i++) if (v <= BODY[i][0]) { const [a, h] = BODY[i - 1], [b, g] = BODY[i]; return c.y + (h + ((g - h) * (v - a)) / (b - a)) * (c.dmg?.wreck ? 0.85 : 1); }
  return null;
}
export const onCar = (cars, x, z, y) => { let best = null; for (const c of cars) { if (Math.abs(c.x - x) > 3 || Math.abs(c.z - z) > 3) continue; const h = carTop(c, x, z); if (h !== null && h <= y + 0.45 && (best === null || h > best)) best = h; } return best; };

const ground = (world, cars, x, z, y) => Math.max(world.floor(x, z, y), onCar(cars, x, z, y) ?? -Infinity);
// what stands in the way within `far` metres: null or a plan { kind: hop | vault | climb, top, from, over, to, seconds }
export function probe(world, cars, me, far = 1.1) {
  const ux = Math.sin(me.yaw), uz = Math.cos(me.yaw), bx = me.x + ux * far, bz = me.z + uz * far;
  let d = far, top = null, thin = false;
  world.walls.each(me.x, me.z, far + 0.3, (s) => {
    if ((s.r && !s.fence) || s.h === undefined || (s.lo ?? -1e9) > me.y + 1 || s.h < me.y + 0.3) return;
    const ex = s.bx - s.ax, ez = s.bz - s.az, den = ux * ez - uz * ex; if (Math.abs(den) < 1e-6) return;
    const t = ((s.ax - me.x) * ez - (s.az - me.z) * ex) / den, u = ((s.ax - me.x) * uz - (s.az - me.z) * ux) / den;
    if (t > -0.05 && t < d && u >= -0.02 && u <= 1.02) { d = t; top = s.h; thin = !!s.rail; }
  });
  for (let t = 0.1; t <= d; t += 0.1) { const x = me.x + ux * t, z = me.z + uz * t; let hit = null; for (const c of cars) if (Math.hypot(c.x - x, c.z - z) < 3 && Math.abs(c.y - me.y) < 3) hit = carTop(c, x, z) ?? hit; if (hit !== null && hit > me.y + 0.35) { d = t; top = hit; thin = false; break; } }
  if (top === null) return null;
  const dh = top - me.y; if (dh > REACH_UP) return { kind: 'high', top };
  const wall = { x: me.x + ux * Math.max(0, d - 0.42), z: me.z + uz * Math.max(0, d - 0.42) }, free = (x, z, y) => { const p = { x, z, y }; world.push(p, 0.3); return Math.hypot(p.x - x, p.z - z) < 0.12 && !(world.inside(x, z) && world.roof(x, z, y) === null); };
  // a thin thing is crossed, a wide one is stood upon
  for (const go of thin ? [0.85, 1.2, 0.6] : [0.55, 0.4, 0.8]) {
    const x = me.x + ux * (d + go), z = me.z + uz * (d + go), y = ground(world, cars, x, z, top + 0.35);
    if (Math.abs(x) > 498 || Math.abs(z) > 498 || world.sea.wet(x, z) && y < world.sea.level.at(x, z)) continue;
    if (!thin && Math.abs(y - top) > 0.6) continue;
    if (thin && y > top + 0.3) continue;
    if (!free(x, z, y)) continue;
    const kind = dh > VAULT ? 'climb' : thin ? 'vault' : 'hop';
    return { kind, top, from: { x: me.x, z: me.z, y: me.y }, wall, over: { x: me.x + ux * d, z: me.z + uz * d }, to: { x, z, y }, yaw: me.yaw, seconds: kind === 'climb' ? 1.25 + Math.max(0, dh - 2) * 0.25 : kind === 'vault' ? 0.62 : 0.55 };
  }
  return { kind: 'high', top };
}
const ease = (t) => t * t * (3 - 2 * t), part = (t, a, b) => ease(Math.max(0, Math.min(1, (t - a) / (b - a)))), mix = (a, b, t) => a + (b - a) * t;
// where the body is at the moment t (0..1) of a plan
export function along(p, t) {
  if (p.kind === 'climb') {      // to the wall, hands on the ledge, pull up, step over
    const hang = Math.max(p.from.y, p.top - 2.05), a = part(t, 0, 0.16), b = part(t, 0.2, 0.62), c = part(t, 0.58, 0.9), drop = p.to.y < p.top - 0.3;
    const y = drop ? mix(mix(mix(p.from.y, hang, a), p.top - 0.5, b), p.top + 0.02, part(t, 0.55, 0.72)) : mix(mix(mix(p.from.y, hang, a), p.top - 0.75, b), p.to.y, part(t, 0.58, 0.82));
    const x = mix(mix(p.from.x, p.wall.x, a), p.to.x, c), z = mix(mix(p.from.z, p.wall.z, a), p.to.z, c); return { x, z, y };
  }
  const k = mix(t, ease(t), 0.4), up = Math.max(p.top - p.from.y, 0.3) + 0.12, s = 4 * t * (1 - t);
  if (p.kind === 'vault') return { x: mix(p.from.x, p.to.x, k), z: mix(p.from.z, p.to.z, k), y: mix(p.from.y, p.to.y, t) + up * s * 0.75 };
  return { x: mix(p.from.x, p.to.x, k), z: mix(p.from.z, p.to.z, k), y: mix(p.from.y, p.to.y, part(t, 0, 0.75)) + 0.25 * s };
}

export class Parkour {
  // on: play(clip, options), sound(name), hurt(points, hard), tell(text)
  constructor(me, world, cars, on) { Object.assign(this, { me, world, cars, on, plan: null, t: 0, air: 0, rest: 0, fall: 0 }); }
  get busy() { return !!this.plan || this.air > 0 || this.rest > 0; }
  look() { const { me } = this; return me.car || me.down > 0 || this.plan || me.vy ? null : probe(this.world, this.cars, me, 1.25 + Math.min(0.9, Math.hypot(me.vx, me.vz) * 0.13)); }
  jump() {
    const { me, on } = this; if (me.car || me.down > 0 || this.plan || me.vy || me.soaked || me.stun > 0) return false;
    const p = this.look();
    if (p && p.kind !== 'high') {
      this.plan = p; this.t = 0; this.v = Math.hypot(me.vx, me.vz); me.vx = me.vz = 0; this.rest = 0;
      on.play(p.kind === 'climb' ? 'climb' : p.kind === 'vault' ? 'vault' : 'mount', { time: p.seconds, again: true }); on.sound('swing'); return p.kind;
    }
    if (p && Math.hypot(me.vx, me.vz) < 2) on.tell('Слишком высоко, не дотянуться');
    me.vy = 6; me.y += 0.02; this.air = 0.001; this.rest = 0; on.play('air', { again: true, grow: 0.1 }); on.sound('swing'); return 'jump';
  }
  // true while it moves the body itself
  step(dt) {
    const { me, on } = this, p = this.plan; if (this.rest > 0 && (this.rest -= dt) <= 0) on.play(null);
    if (!p) return false;
    this.t += dt / p.seconds; const q = along(p, Math.min(1, this.t)); me.x = q.x; me.z = q.z; me.y = q.y; me.yaw = p.yaw; me.vy = 0;
    if (this.t >= 1) {
      this.plan = null; const s = Math.sin(p.yaw), c = Math.cos(p.yaw), v = p.kind === 'vault' ? Math.max(2.2, this.v) : 0; me.vx = s * v; me.vz = c * v; on.play(null);
      if (me.y > ground(this.world, this.cars, me.x, me.z, me.y + 0.1) + 0.5) { this.air = 0.001; me.vy = -0.5; on.play('air', { again: true }); } else on.sound('land');
    }
    return true;
  }
  // call around the step of falling: what the feet stand on, and how the flight ended
  feet() { const { me } = this; return onCar(this.cars, me.x, me.z, me.y) ?? -Infinity; }
  landed(was) {
    const { me, on } = this;
    if (me.vy) { if (!this.air && me.vy < -2.5 && !(me.down > 0)) on.play('air', { again: true, grow: 0.25 }); this.air += 1 / 60; return; }
    if (!this.air) return; this.air = 0; if (me.down > 0 || me.soaked) { on.play(null); return; }
    const v = -was; on.sound(v > 9 ? 'thud' : 'land');
    if (v > 15.5) { on.hurt((v - 10) * 7, true); return; }
    if (v > 11) { on.hurt((v - 10.5) * 6, false); this.rest = 0.75; on.play('roll', { time: 1.05, again: true }); const k = Math.max(3, Math.hypot(me.vx, me.vz)); me.vx = Math.sin(me.yaw) * k; me.vz = Math.cos(me.yaw) * k; return; }
    const still = Math.hypot(me.vx, me.vz) < 2.5; this.rest = still || v > 8 ? 0.3 : 0.05; if (this.rest > 0.1) on.play('land', { time: 0.8, again: true });
  }
}
