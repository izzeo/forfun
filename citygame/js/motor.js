// Gearbox and revs made from speed and throttle, tyre slip, the radio's clock. No audio here: it also times the exhaust flames.
export const GEARS = [9, 16, 24, 33, 46];        // m/s at the red line
const IDLE = 950, RED = 7200;

export const newMotor = () => ({ gear: 0, rpm: IDLE, load: 0, cut: 0, pops: 0, popT: 0, gas: 0 });

// returns 1 when the exhaust cracks in this step
export function runMotor(m, v, gas, dt) {
  const back = v < -0.5, s = Math.abs(v), push = back ? Math.max(0, -gas) : Math.max(0, gas);
  m.cut = Math.max(0, m.cut - dt);
  if (back) m.gear = 0;
  else if (!m.cut) {
    if (m.gear < GEARS.length - 1 && s > GEARS[m.gear] * (0.62 + 0.3 * push)) { m.gear++; m.cut = 0.16; if (push > 0.8) m.pops = 1; }
    else if (m.gear && s < GEARS[m.gear - 1] * (0.42 + 0.22 * push)) { m.gear--; m.cut = 0.1; }
  }
  // the clutch slips at low speed, so the revs may run ahead of the wheels
  const top = back ? 9 : GEARS[m.gear], wheel = (s / top) * RED, free = IDLE + push * 2300 * Math.max(0, 1 - s / 6);
  const want = m.cut && push ? Math.max(IDLE, wheel) * 0.94 : Math.max(free, wheel);
  m.rpm += (Math.min(RED + 300, want) - m.rpm) * Math.min(1, dt * (want > m.rpm ? 9 : 7));
  m.load += ((m.cut ? 0 : push) - m.load) * Math.min(1, dt * 12);
  if (m.gas > 0.5 && push < 0.2 && m.rpm > 4300) m.pops = 2 + Math.floor(Math.random() * 3);       // foot off the gas at high revs
  m.gas = push; m.popT -= dt;
  if (m.pops > 0 && m.popT <= 0) { m.pops--; m.popT = 0.07 + Math.random() * 0.16; return 1; }
  return 0;
}

// how loudly the tyres cry, 0..1
export function squeal(c, hand, gas) {
  const vs = Math.abs(c.vx * Math.cos(c.yaw) - c.vz * Math.sin(c.yaw)), vf = c.vx * Math.sin(c.yaw) + c.vz * Math.cos(c.yaw);
  const slide = (vs - 1.1) / 5, lock = hand && Math.abs(vf) > 4 ? 0.35 + Math.abs(vf) / 60 : 0, brake = gas < -0.5 && vf > 9 ? 0.3 : 0;
  return Math.max(0, Math.min(1, Math.max(slide, lock, brake)));
}

// stations never stop: one tunes in where the song is by now
export function onAir(songs, now) {
  let t = now % songs.reduce((s, q) => s + q.long, 0);
  for (let i = 0; i < songs.length; i++) { if (t < songs[i].long) return [i, t]; t -= songs[i].long; }
  return [0, 0];
}
