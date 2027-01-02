// What a crash does to a car: crushed sides, lost wheels, failing engine, fire. Numbers only, drawn in scene.js and fx.js.
export const fresh = () => ({ hp: 100, front: 0, back: 0, right: 0, left: 0, wheels: [true, true, true, true], burn: 0, wreck: false, dead: 0 });
const MIN = 3.2;      // m/s: slower touches leave no mark

// v: speed of the blow; (dx, dz): the struck point from the middle of the car. Returns how hard it was, 0..1, with the side
export function crush(c, v, dx, dz, strength = 1) {
  const d = (c.dmg ||= fresh()); if (v < MIN) return null;
  const s = Math.sin(c.yaw), k = Math.cos(c.yaw), u = dx * k - dz * s, w = dx * s + dz * k, hard = Math.min(1, ((v - MIN) / 15) * strength);
  const side = Math.abs(w) / 2.1 > Math.abs(u) / 1.05 ? (w > 0 ? 'front' : 'back') : u > 0 ? 'right' : 'left', lost = [];
  d[side] = Math.min(1, d[side] + 0.08 + hard * 0.85);
  d.hp = Math.max(0, d.hp - hard * (side === 'front' ? 74 : 60));
  // wheel order: front +x, front -x, back +x, back -x
  if (hard > 0.32) { const near = { front: [0, 1], back: [2, 3], right: [0, 2], left: [1, 3] }[side], i = near[Math.random() < 0.5 ? 0 : 1]; if (d[side] > 0.75 && d.wheels[i]) { d.wheels[i] = false; lost.push(i); } }
  return { side, hard, lost, glass: hard > 0.18 };
}
// share of power left and the pull to a side from bent axles
export function limp(c) {
  const d = c.dmg; if (!d) return [1, 0];
  const pull = (d.right - d.left) * 0.14 + (d.wheels[0] ? 0 : 0.16) - (d.wheels[1] ? 0 : 0.16), gone = d.wheels.filter((w) => !w).length;
  return [d.hp <= 0 ? 0 : (d.hp < 35 ? 0.55 : d.hp < 65 ? 0.8 : 1) * (1 - gone * 0.22), Math.max(-0.4, Math.min(0.4, pull))];
}
// returns 'fire' once when it starts to burn and 'boom' once when it blows up
export function smoulder(c, dt) {
  const d = c.dmg; if (!d) return null;
  if (d.wreck) { d.dead += dt; return null; }
  if (d.hp > 0) return null;
  const first = d.burn === 0; d.burn += dt;
  if (d.burn > 6) { Object.assign(d, { wreck: true, dead: 0, front: 1, back: Math.max(0.7, d.back), left: Math.max(0.5, d.left), right: Math.max(0.5, d.right) }); return 'boom'; }
  return first ? 'fire' : null;
}
