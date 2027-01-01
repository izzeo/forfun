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

const LIMBS = [0, 1, 2, 4, 5].flatMap((k) => [6 + k, 14 + k]);      // from here to the next bone: collar, arms, legs
// -> { name: { frames, seconds, stride, m } } with a 3x4 matrix for each bone and frame
export function fit(f, name) {
  const j = f.joints[name]; if (!j) return {};
  const P = (l, i) => new THREE.Vector3(l[i * 3], l[i * 3 + 1], l[i * 3 + 2]), mine = [], turn = Array.from({ length: B }, () => new THREE.Quaternion()), k = j[1] / f.ref[1];
  for (let i = 0; i < B; i++) mine.push(P(j, i));
  // arms and legs of another body hang a little differently
  for (const i of LIMBS) turn[i].setFromUnitVectors(mine[i + 1].clone().sub(mine[i]).normalize(), P(f.ref, i + 1).sub(P(f.ref, i)).normalize());
  turn[9].copy(turn[8]); turn[17].copy(turn[16]);
  const out = {}, q = Array.from({ length: B }, () => new THREE.Quaternion()), at = Array.from({ length: B }, () => new THREE.Vector3()), v = new THREE.Vector3(), M = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  for (const [n, c] of Object.entries(f.clips)) {
    const sex = /_([mf])$/.exec(n); if (sex && sex[1] !== (name === 'hero' ? 'm' : name[0])) continue;
    const m = new Float32Array(c.frames * B * 12);
    for (let t = 0; t < c.frames; t++) {
      const o = (c.at + t) * B * 4, h = (c.at + t) * 3;
      for (let i = 0; i < B; i++) {
        q[i].set(f.q[o + i * 4], f.q[o + i * 4 + 1], f.q[o + i * 4 + 2], f.q[o + i * 4 + 3]).normalize().multiply(turn[i]);
        if (i) { const p = f.parent[i]; at[i].copy(mine[i]).sub(mine[p]).applyQuaternion(q[p]).add(at[p]); } else at[0].copy(mine[0]).add(v.set(f.h[h], f.h[h + 1], f.h[h + 2]).multiplyScalar(k / 8000));
        const e = M.compose(v.copy(mine[i]).applyQuaternion(q[i]).negate().add(at[i]), q[i], one).elements, w = (t * B + i) * 12;
        for (let r = 0; r < 3; r++) for (let s = 0; s < 4; s++) m[w + r * 4 + s] = e[s * 4 + r];
      }
    }
    out[sex ? n.slice(0, -2) : n] = { frames: c.frames, seconds: c.seconds, stride: c.stride * k, m, loop: c.stride > 0 || /guard|talk|angry/.test(n) };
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
