// Recorded movements shared by everybody: turns of 22 bones, fitted to each body when it arrives.
// Sources: Microsoft Rocketbox (runs, talk), Quaternius (punches, fall), CMU (kick, getting up); packed by tools/moves/.
import * as THREE from '../vendor/three.module.min.js';

const B = 22;
let file = null;
export const moves = () => (file ||= fetch(new URL('../models/people/moves.bin', import.meta.url)).then(async (r) => {
  if (!r.ok) throw new Error(`moves: HTTP ${r.status}`);
  const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), all = Object.values(head.clips).reduce((s, c) => s + c.frames, 0);
  return { ...head, q: new Int16Array(b, 4 + n, all * B * 4), h: new Int16Array(b, 4 + n + all * B * 8, all * 3) };
}));

// Climbing and vaulting are set by hand as a few poses: degrees about the sideways axis, + is forward and up.
// body: pelvis, spine, chest, head; arm: upper, fore (left, right); leg: thigh, shin; y: height of the hips in metres
const POSES = {
  hang: { body: [4, 2, -6, -22], arm: [172, 168, 176, 172], leg: [14, -22, -2, -30], y: 0 },
  pull: { body: [12, 16, 14, -10], arm: [112, 172, 104, 168], leg: [88, -18, 4, -38], y: 0.02 },
  press: { body: [38, 46, 42, 8], arm: [6, 14, 2, 10], leg: [104, -28, -8, -30], y: 0.02 },
  crouch: { body: [34, 40, 34, 4], arm: [34, 62, 26, 54], leg: [88, -42, 52, -62], y: -0.36 },
  stand: { body: [0, 0, 0, 0], arm: [4, 10, 4, 10], leg: [2, -2, -2, -6], y: 0 },
  plant: { body: [28, 34, 30, 6], arm: [62, 74, 18, 40], leg: [52, -42, -24, -62], y: -0.06 },
  tuck: { body: [34, 42, 40, 10], arm: [24, 30, -18, 20], leg: [104, 12, 92, -18], y: 0.06 },
  reach: { body: [8, 12, 12, 2], arm: [30, 50, 26, 56], leg: [38, 6, 6, -28], y: 0 },
};
const MADE = { climb: [[0, 'stand'], [0.13, 'hang'], [0.24, 'hang'], [0.44, 'pull'], [0.62, 'press'], [0.8, 'crouch'], [1, 'stand']], vault: [[0, 'reach'], [0.25, 'plant'], [0.52, 'tuck'], [0.8, 'reach'], [1, 'stand']], mount: [[0, 'plant'], [0.35, 'press'], [0.7, 'crouch'], [1, 'stand']] };
function made(keys, frames = 24) {      // -> turns and heights like those in the file
  const q = new Float32Array(frames * B * 4), h = new Float32Array(frames * 3), one = (p) => [p.body[0], p.body[0], p.body[1], p.body[2], p.body[2] * 0.5 + p.body[3] * 0.5, p.body[3], ...[0, 1].flatMap((s) => [p.body[2], p.arm[s * 2], p.arm[s * 2 + 1], p.arm[s * 2 + 1], p.leg[s * 2], p.leg[s * 2 + 1], p.leg[s * 2 + 1] * 0.6, p.leg[s * 2 + 1] * 0.5])];
  for (let t = 0; t < frames; t++) {
    const u = t / (frames - 1); let i = 1; while (i < keys.length - 1 && u > keys[i][0]) i++;
    const [a, A] = keys[i - 1], [b, C] = keys[i], w = Math.max(0, Math.min(1, (u - a) / (b - a))), s = w * w * (3 - 2 * w), x = one(POSES[A]), y = one(POSES[C]);
    for (let k = 0; k < B; k++) { const r = -((x[k] + (y[k] - x[k]) * s) * Math.PI) / 360 * (k < 6 || k === 6 || k === 14 ? -1 : 1); q.set([Math.sin(r), 0, 0, Math.cos(r)], (t * B + k) * 4); }
    h[t * 3 + 1] = (POSES[A].y + (POSES[C].y - POSES[A].y) * s) * 8000;
  }
  return { frames, q, h };
}
const LIMBS = [0, 1, 2, 4, 5].flatMap((k) => [6 + k, 14 + k]);      // from here to the next bone: collar, arms, legs
// -> { name: { frames, seconds, stride, m } } with a 3x4 matrix for each bone and frame
export function fit(f, name) {
  const j = f.joints[name]; if (!j) return {};
  const P = (l, i) => new THREE.Vector3(l[i * 3], l[i * 3 + 1], l[i * 3 + 2]), mine = [], turn = Array.from({ length: B }, () => new THREE.Quaternion()), k = j[1] / f.ref[1];
  for (let i = 0; i < B; i++) mine.push(P(j, i));
  // arms and legs of another body hang a little differently
  for (const i of LIMBS) turn[i].setFromUnitVectors(mine[i + 1].clone().sub(mine[i]).normalize(), P(f.ref, i + 1).sub(P(f.ref, i)).normalize());
  turn[9].copy(turn[8]); turn[17].copy(turn[16]);
  const own = name === 'hero' ? Object.entries(MADE).map(([n, k]) => [n, { ...made(k), at: 0, seconds: 1, stride: 0 }]) : [], out = {}, q = Array.from({ length: B }, () => new THREE.Quaternion()), at = Array.from({ length: B }, () => new THREE.Vector3()), v = new THREE.Vector3(), M = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  for (const [n, c] of [...Object.entries(f.clips), ...own]) {
    const fq = c.q || f.q, fh = c.h || f.h;
    const sex = /_([mf])$/.exec(n); if (sex && sex[1] !== (name === 'hero' ? 'm' : name[0])) continue;
    const m = new Float32Array(c.frames * B * 12);
    for (let t = 0; t < c.frames; t++) {
      const o = (c.at + t) * B * 4, h = (c.at + t) * 3;
      for (let i = 0; i < B; i++) {
        q[i].set(fq[o + i * 4], fq[o + i * 4 + 1], fq[o + i * 4 + 2], fq[o + i * 4 + 3]).normalize().multiply(turn[i]);
        if (i) { const p = f.parent[i]; at[i].copy(mine[i]).sub(mine[p]).applyQuaternion(q[p]).add(at[p]); } else at[0].copy(mine[0]).add(v.set(fh[h], fh[h + 1], fh[h + 2]).multiplyScalar(k / 8000));
        const e = M.compose(v.copy(mine[i]).applyQuaternion(q[i]).negate().add(at[i]), q[i], one).elements, w = (t * B + i) * 12;
        for (let r = 0; r < 3; r++) for (let s = 0; s < 4; s++) m[w + r * 4 + s] = e[s * 4 + r];
      }
    }
    out[sex ? n.slice(0, -2) : n] = { frames: c.frames, seconds: c.seconds, stride: c.stride * k, m, loop: c.stride > 0 || /guard|talk|angry|air/.test(n) };
  }
  for (const c of Object.values(out)) c.hip = mine[0];
  return out;
}

// the moment of a step when the left foot is farthest ahead, so that walk and run can be mixed
export function lead(c, foot) {
  let best = -9, at = 0;
  for (let t = 0; t < c.frames; t++) { const o = (t * B + 12) * 12, z = c.m[o + 8] * foot[0] + c.m[o + 9] * foot[1] + c.m[o + 10] * foot[2] + c.m[o + 11]; if (z > best) { best = z; at = t; } }
  return at / c.frames;
}
