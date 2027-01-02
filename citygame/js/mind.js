// What goes on in a resident's head: character, mood, memories, what they think of the player.
// Made after GENESIS (genesis/intelligence/psyche.py, genesis/memory/memory.py, genesis/civilization/social.py),
// but for one street and sixty times a second. Numbers only.
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const FADE = { fear: 45, anger: 240, joy: 150, sad: 500 };      // seconds until a mood is down to a third
const KEEP = 1500;      // the same for a memory
// kind: [what it does to the opinion, fear, anger]
export const EVENTS = { hit: [-0.3, 0.45, 0.5], felled: [-0.25, 0.7, 0.4], ran: [-0.6, 0.9, 0.5], blast: [-0.35, 1, 0.1], sorry: [0.35, -0.5, -0.6], kind: [0.12, -0.1, -0.1] };

export const newMind = (rnd) => ({
  hot: clamp(0.15 + rnd() * rnd() * 1.1), timid: clamp(0.1 + rnd() * 0.85), warm: rnd(), forgive: rnd(),      // character
  fear: 0, anger: 0, joy: rnd() * 0.3, sad: 0, bond: 0, mems: [],      // mood; bond: -1 hates the player .. 1 a friend
});
export const bold = (m) => m.hot * 0.9 + m.anger * 0.55 - m.timid * 0.45 - m.fear * 0.45 > 0.3;
export const vivid = (e, t) => e.mag * Math.exp(-(t - e.t) / KEEP) * (e.how === 'self' ? 1.5 : e.how === 'saw' ? 1 : 0.7);

// keeps the strongest memories, the palest go first
export function remember(m, e, t) {
  const same = m.mems.find((q) => q.id === e.id);
  if (same) { if (e.how === 'self' || same.how === 'heard') same.how = e.how; if (e.mag >= same.mag) same.kind = e.kind; same.mag = Math.min(1.5, Math.max(same.mag, e.mag)); same.t = t; return false; }
  m.mems.push({ ...e, t });
  if (m.mems.length > 8) m.mems.splice(m.mems.indexOf(m.mems.reduce((a, b) => (vivid(b, t) < vivid(a, t) ? b : a))), 1);
  return true;
}
// e: { id, kind, mag, place }; how: self | saw | heard; near: 1 for a stranger, more when a friend was hurt
export function live(m, e, how, t, near = 1) {
  const [b, f, a] = EVENTS[e.kind], k = e.mag * (how === 'self' ? 1 : how === 'saw' ? 0.5 * near : 0.25 * near), fresh = remember(m, { ...e, how }, t);
  if (!fresh && how === 'heard') return false;
  m.bond = clamp(m.bond + b * k, -1, 1); m.fear = clamp(m.fear + f * (how === 'heard' ? k * 0.4 : Math.sqrt(k)) * (0.5 + m.timid)); m.anger = clamp(m.anger + a * k * (0.5 + m.hot));
  if (b < 0) { m.joy *= 0.5; m.sad = clamp(m.sad + k * 0.3); if (how === 'self') { m.timid = clamp(m.timid + 0.03); m.hot = clamp(m.hot + (m.hot > 0.5 ? 0.02 : -0.02)); } } else m.joy = clamp(m.joy + 0.4 * k);
  return fresh;
}
export function calm(m, dt) {
  for (const k in FADE) m[k] *= Math.exp(-dt / FADE[k]);
  if (m.bond < 0) m.bond *= Math.exp(-dt / (1000 + 2600 * (1 - m.forgive)));
}
// the clearest thing known about the player; told: only what is worth telling
export const top = (m, t, told = false) => m.mems.filter((e) => !told || EVENTS[e.kind][0] < -0.1).reduce((a, b) => (!a || vivid(b, t) > vivid(a, t) ? b : a), null);

// one tells another the news; true when it was news
export function gossip(a, b, t, near = 1) {
  const e = top(a, t, true); if (!e || vivid(e, t) < 0.12) return false;
  return live(b, { id: e.id, kind: e.kind, mag: e.mag * (e.how === 'heard' ? 0.8 : 0.95), place: e.place, who: e.who }, 'heard', t, near);
}
// asking for forgiveness; true when it is given
export function sorry(m, t, luck) {
  const ok = luck < 0.35 + m.forgive * 0.6 - m.anger * 0.45 + Math.min(0, m.bond + 0.5) * 0.3;
  if (ok) { m.bond = Math.min(0.15, m.bond + 0.3 + m.forgive * 0.35); m.anger *= 0.3; m.fear *= 0.4; for (const e of m.mems) if (e.how === 'self') e.mag *= 0.5; } else m.bond = Math.min(0, m.bond + 0.05);
  return ok;
}
