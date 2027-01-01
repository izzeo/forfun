// People: bodies of smooth parts on joints, drawn as instances, so that fifty
// of them cost about as much as one house.
import * as THREE from '../vendor/three.module.min.js';
import { gait, LEG } from './gait.js';
import { contact } from './look.js';

const C = (h) => new THREE.Color(h), V = (x, y) => new THREE.Vector2(x, y);
const SKIN = [0xf0c8a0, 0xe3b48a, 0xd9a577, 0xc48e63, 0x9a6844], HAIR = [0x1a130e, 0x2a1d14, 0x3d2a1c, 0x111111, 0x6b4c30, 0x8d8a86];
const COAT = [0x2f3b4c, 0x5a2d2d, 0x3f4a3a, 0x6b5a44, 0x1f2226, 0x7d8790, 0xa8482f, 0x2e6f95, 0xc9b18a, 0x4b3a5e], SHIRT = [0xf1efe8, 0xd1495b, 0x2e6f95, 0xedae49, 0x3c6e47, 0x9fb7c9, 0xe07a5f, 0x33415c];
const LEGS = [0x2b2d42, 0x39404d, 0x4a4438, 0x1f3a5f, 0x26262a, 0x6d6a60], BRIGHT = [0xb3263f, 0x176f6b, 0xc77a1d, 0x5b2a86, 0x20518f, 0x2f7a43, 0xd25b8b], SHOE = [0x1c1a19, 0x3a2a20, 0xe9e7e1, 0x2b3038];

// a part of the body turned on a lathe: pairs [radius, height] from bottom to top
const turn = (pts, seg = 10, sx = 1, sz = 1, from = 0, len = Math.PI * 2) => new THREE.LatheGeometry(pts.map(([r, y]) => V(Math.max(0.0001, r), y)), seg, from, len).scale(sx, 1, sz);
const limb = (r1, r2, len, seg = 8) => turn([[0, -len - r2 * 0.9], [r2 * 0.75, -len - r2 * 0.55], [r2, -len], [(r1 + r2) / 2 * 1.04, -len * 0.45], [r1, 0], [r1 * 0.75, r1 * 0.6], [0, r1 * 0.95]], seg);
const ball = (r, sx, sy, sz, x, y, z, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h).scale(sx, sy, sz).translate(x, y, z);

// joins shapes and paints each with its own shade; the instance colour multiplies it
function join(list) {
  const p = [], n = [], c = [], col = new THREE.Color();
  for (const [geo, shade = 0xffffff] of list) {
    const g = geo.index ? geo.toNonIndexed() : geo, a = g.attributes.position, b = g.attributes.normal;
    for (let i = 0; i < a.count; i++) {
      p.push(a.getX(i), a.getY(i), a.getZ(i)); n.push(b.getX(i), b.getY(i), b.getZ(i));
      col.set(typeof shade === 'function' ? shade(a.getX(i), a.getY(i), a.getZ(i), i) : shade); c.push(col.r, col.g, col.b);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [k, v] of [['position', p], ['normal', n], ['color', c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3));
  return g;
}

function shapes() {
  const eye = (x) => [ball(0.0135, 1.15, 0.85, 0.6, x, 0.018, 0.104, 6, 4), 0x1a1512], white = (x) => [ball(0.02, 1.2, 0.72, 0.5, x, 0.018, 0.0985, 6, 4), 0xffffff];
  const brow = (x) => [new THREE.BoxGeometry(0.042, 0.008, 0.012).rotateZ(x > 0 ? -0.03 : 0.03).translate(x, 0.05, 0.104), 0x3a2c22];
  const torso = [[0.168, -0.14], [0.174, -0.08], [0.17, 0.02], [0.155, 0.13], [0.156, 0.24], [0.178, 0.36], [0.182, 0.44], [0.155, 0.51], [0.085, 0.555], [0.06, 0.575]];
  const weave = (x, y, z, i) => { const k = (i / 3) | 0; return y > 0.5 ? 0xd8d8d8 : [0xffffff, 0xffffff, 0xa8a8a8, 0xffffff, 0xffffff, 0xe9d9a0][k % 6]; };      // a woven pattern, whole triangles
  return {
    // name: [geometry, joint, casts a shadow]
    hips: [join([[turn([[0, -0.13], [0.1, -0.12], [0.152, -0.06], [0.145, 0.03], [0.13, 0.09]], 10, 1.1, 0.72)]]), 'pelvis', true],
    torso: [join([[turn(torso, 12, 1.15, 0.72), (x, y) => (y < -0.12 ? 0xb8b8b8 : 0xffffff)], [turn([[0.075, 0.53], [0.082, 0.585]], 10, 1.05, 0.9), 0xd0d0d0]]), 'chest', true],
    front: [turn(torso.slice(0, 9).map(([r, y]) => [r + 0.004, y]), 3, 1.15, 0.73, -0.24, 0.48), 'chest', false],
    coat: [join([[turn([[0.215, -0.34], [0.2, -0.1], [0.185, 0.04], [0.172, 0.14], [0.176, 0.26], [0.196, 0.38], [0.196, 0.45], [0.165, 0.52], [0.1, 0.565]], 12, 1.13, 0.76, 0.12, Math.PI * 2 - 0.24)], [turn([[0.09, 0.53], [0.108, 0.6]], 10, 1.05, 0.95, 0.35, Math.PI * 2 - 0.7), 0xc4c4c4]]), 'chest', true],
    dress: [join([[turn([[0.27, -0.52], [0.25, -0.38], [0.205, -0.12], [0.165, 0.08], [0.158, 0.15], [0.17, 0.28], [0.19, 0.38], [0.186, 0.45], [0.155, 0.515], [0.08, 0.56]], 16, 1.1, 0.8), weave]]), 'chest', true],
    neck: [turn([[0.055, 0.5], [0.05, 0.58], [0.052, 0.66]], 8), 'chest', false],
    head: [join([[ball(0.118, 0.9, 1.12, 0.98, 0, 0.02, 0, 12, 10)], [ball(0.075, 1, 0.8, 0.95, 0, -0.07, 0.025)], [ball(0.018, 0.85, 1.25, 1.2, 0, -0.012, 0.118, 6, 5), 0xf6e4d8],
      ...[-0.108, 0.108].map((x) => [ball(0.024, 0.5, 1.2, 0.9, x, 0, -0.005, 6, 5), 0xeed8ca]), white(0.042), white(-0.042), eye(0.042), eye(-0.042), brow(0.042), brow(-0.042),
      [ball(0.022, 1.25, 0.32, 0.5, 0, -0.062, 0.0985, 6, 4), 0xb5695c]]), 'head', true],
    short: [join([[turn([[0.108, 0], [0.118, 0.045], [0.113, 0.09], [0.092, 0.13], [0.052, 0.154], [0, 0.162]], 12, 0.93, 1).rotateX(-0.2).translate(0, 0.012, -0.012)], [ball(0.11, 0.95, 0.8, 0.6, 0, -0.005, -0.06)]]), 'head', false],
    long: [join([[turn([[0.112, 0.01], [0.124, 0.055], [0.116, 0.108], [0.08, 0.152], [0, 0.17]], 12, 0.95, 1).rotateX(-0.18).translate(0, 0.012, -0.012)], [turn([[0.125, -0.27], [0.135, -0.16], [0.13, -0.02], [0.115, 0.08]], 10, 0.98, 0.95, 1.25, Math.PI * 2 - 2.5), 0xe2e2e2]]), 'head', false],
    scarf: [join([[turn([[0.114, 0.03], [0.128, 0.06], [0.12, 0.112], [0.084, 0.158], [0, 0.176]], 12, 0.97, 1).rotateX(-0.12).translate(0, 0.008, -0.008)], [turn([[0.17, -0.25], [0.135, -0.18], [0.12, -0.11], [0.13, -0.02], [0.127, 0.08]], 12, 1, 0.98, 0.72, Math.PI * 2 - 1.44)], [turn([[0.15, -0.24], [0.115, -0.15], [0.09, -0.118]], 10, 1.05, 1), 0xdadada]]), 'head', false],
    cap: [join([[turn([[0.116, 0.07], [0.112, 0.14], [0.095, 0.165], [0, 0.172]], 16, 0.98, 1.03), (x, y, z) => (Math.abs(y - 0.105) < 0.036 && Math.sin(Math.atan2(x, z) * 8) > 0.3 ? 0xffffff : 0x7a7a7a)]]), 'head', false],
    beanie: [join([[turn([[0.12, 0.035], [0.126, 0.05], [0.122, 0.085]], 12, 0.98, 1.02), 0xc8c8c8], [turn([[0.12, 0.08], [0.112, 0.13], [0.075, 0.175], [0, 0.192]], 12, 0.98, 1.02)]]), 'head', false],
    beard: [turn([[0.02, -0.142], [0.07, -0.125], [0.094, -0.07], [0.1, -0.02]], 8, 0.93, 1.05, -1.25, 2.5), 'head', false],
    pack: [join([[new THREE.CapsuleGeometry(0.12, 0.17, 3, 8).scale(1.1, 1, 0.62).translate(0, 0.3, -0.2)], [new THREE.CapsuleGeometry(0.08, 0.06, 2, 6).scale(1.1, 1, 0.5).translate(0, 0.22, -0.275), 0xc0c0c0]]), 'chest', true],
    bag: [join([[new THREE.BoxGeometry(0.075, 0.2, 0.26).translate(0.045, -0.42, 0)], [new THREE.TorusGeometry(0.08, 0.009, 4, 10, Math.PI).rotateY(Math.PI / 2).translate(0.045, -0.32, 0), 0x909090]]), 'foreL', true],
    thighL: [limb(0.084, 0.062, LEG.thigh), 'thighL', true], shinL: [limb(0.062, 0.043, LEG.shin - 0.03), 'shinL', true],
    armL: [limb(0.063, 0.047, 0.27), 'armL', true], foreL: [limb(0.047, 0.036, 0.215), 'foreL', true],
    handL: [join([[ball(0.041, 0.62, 1.25, 0.95, 0, -0.27, 0.004)], [ball(0.016, 0.8, 1.7, 0.9, 0, -0.255, 0.038, 5, 4)]]), 'foreL', false],
    shoeL: [join([[ball(0.056, 0.85, 0.72, 1.05, 0, -0.012, -0.02)], [new THREE.CapsuleGeometry(0.046, 0.13, 3, 8).rotateX(Math.PI / 2).scale(1, 0.74, 1).translate(0, -0.03, 0.062)], [new THREE.BoxGeometry(0.088, 0.018, 0.255).translate(0, -0.06, 0.045), 0x8a8a8a]]), 'footL', false],
  };
}

const pick = (l) => l[Math.floor(Math.random() * l.length)], chance = (p) => Math.random() < p;
// what one person looks like: colours by part; a part that is not named is not drawn
function dressUp({ winter, local }) {
  const woman = chance(0.5), skin = C(pick(SKIN)), hair = C(pick(HAIR)), top = C(pick(SHIRT)), leg = C(pick(LEGS)), coat = C(pick(COAT)), child = chance(0.12);
  const look = { woman, size: child ? 0.68 + Math.random() * 0.14 : (woman ? 0.94 : 1.0) * (0.95 + Math.random() * 0.1), wide: child ? 0.95 : (woman ? 0.92 : 1) * (0.94 + Math.random() * 0.16) };
  const p = { hips: leg, thigh: leg, shin: leg, shoe: C(pick(SHOE)), torso: top, arm: top, fore: chance(0.55) || winter ? top : skin, hand: skin, neck: skin, head: skin };
  if (woman && chance(local ? 0.65 : 0.25)) {
    p.dress = C(pick(BRIGHT)); p.arm = p.fore = p.dress.clone(); delete p.torso;
    if (!local) { p.thigh = p.shin = p.hips = chance(0.5) ? C(0x26262a) : skin; } else p.thigh = p.shin = p.hips = p.dress.clone().multiplyScalar(0.7);
  }
  if (!p.dress && chance(winter ? 0.8 : 0.22)) { p.coat = coat; p.arm = p.fore = coat; p.front = top; } else if (p.torso) p.front = top.clone().multiplyScalar(0.82);
  if (woman) { if (chance(local ? 0.5 : 0.08)) p.scarf = C(pick([...BRIGHT, 0xf1efe8, 0x26262a])); else p.long = hair; }
  else {
    p.short = hair;
    if (winter && chance(0.4)) { p.beanie = C(pick(COAT)); } else if (local && chance(0.22)) p.cap = C(0x3a3a44);
    if (!child && chance(0.28)) p.beard = hair;
  }
  if (chance(0.16)) p.pack = C(pick(COAT)); else if (chance(woman ? 0.4 : 0.12)) p.bag = C(pick([...COAT, ...BRIGHT]));
  return { ...look, p };
}

export class People {
  constructor(n, scene, place = {}) {
    const month = (place.date || new Date()).getMonth(), north = (place.lat ?? 40) > 0;
    const winter = Math.abs(place.lat ?? 40) > 25 && (north ? month < 2 || month > 10 : month > 4 && month < 8);
    const local = place.lat > 35 && place.lat < 44 && place.lon > 55 && place.lon < 76;         // Central Asia: tunics, scarves, skullcaps
    this.looks = Array.from({ length: n }, () => dressUp({ winter, local }));
    const orange = C(0xff7a3d), jeans = C(0x2a4a75), skin = C(0xe3b48a), hair = C(0x1a130e);
    this.looks[0] = { size: 1, wide: 1, p: { hips: jeans, thigh: jeans, shin: jeans, shoe: C(0xf4f2ec), torso: C(0xf1efe8), front: C(0xf1efe8), coat: orange, arm: orange, fore: orange, hand: skin, neck: skin, head: skin, short: hair } };
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), bare = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    this.parts = [];
    const add = (geo, joint, shadow, key) => {
      const m = geo.attributes.color ? mat : bare, who = this.looks.flatMap((l, i) => (l.p[key] ? [i] : []));
      if (!who.length) return;
      const mesh = new THREE.InstancedMesh(geo, m, who.length), slot = new Int16Array(n).fill(-1);       // only those who wear it
      mesh.frustumCulled = false; mesh.castShadow = shadow; mesh.receiveShadow = false;
      who.forEach((i, k) => { slot[i] = k; mesh.setColorAt(k, this.looks[i].p[key]); });
      scene.add(mesh);
      this.parts.push({ mesh, joint, slot });
    };
    mat.side = THREE.DoubleSide;
    for (const [name, [geo, joint, shadow]] of Object.entries(shapes())) {
      if (!/L$/.test(name)) { add(geo, joint, shadow, name); continue; }
      add(geo, joint, shadow, name.slice(0, -1));
      add(geo, joint.replace('L', 'R'), shadow, name.slice(0, -1));          // limbs are round: the right one is the same shape
    }
    this.j = Object.fromEntries(['pelvis', 'chest', 'head', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'armL', 'armR', 'foreL', 'foreR'].map((k) => [k, new THREE.Matrix4()]));
    this.under = contact(n * 3); scene.add(this.under);      // one under the body, one under each foot
    this.base = new THREE.Matrix4(); this.t = new THREE.Matrix4(); this.e = new THREE.Euler();
    this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3(); this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
  }
  remove() { for (const p of this.parts) p.mesh.removeFromParent(); this.under.removeFromParent(); }
  // fall: 0 standing .. 1 lying on the ground
  set(i, x, y, z, yaw, phase, amp, fall = 0) {
    const l = this.looks[i], g = gait(phase, amp), J = this.j, t = this.t, e = this.e, now = performance.now() / 1000 + i * 1.7;
    const still = Math.max(0, 1 - amp * 5), breath = Math.sin(now * 1.6) * still;
    const joint = (name, parent, px, py, pz, rx, ry = 0, rz = 0) => J[name].copy(parent).multiply(t.makeRotationFromEuler(e.set(rx, ry, rz)).setPosition(px, py, pz));
    this.base.compose(this.v.set(x, y + fall * 0.13, z), this.q.setFromEuler(e.set(-fall * 1.5, yaw, 0, 'YXZ')), this.s.set(l.size * l.wide, l.size, l.size * l.wide));
    e.order = 'XYZ';
    joint('pelvis', this.base, 0, g.y, 0, 0, -g.twist * 0.6);
    joint('chest', J.pelvis, 0, 0.04, 0, g.lean + breath * 0.008, g.twist * 1.6);
    joint('head', J.chest, 0, 0.7, 0.012, -g.lean * 0.8, -g.twist + Math.sin(now * 0.45) * 0.35 * still);
    for (const [s, k, a, el] of [[1, 'L', g.armL, g.elbowL], [-1, 'R', g.armR, g.elbowR]]) {
      joint('thigh' + k, J.pelvis, s * 0.088, 0, 0, g[k].thigh, 0, s * 0.02);
      joint('shin' + k, J['thigh' + k], 0, -LEG.thigh, 0, g[k].knee);
      joint('foot' + k, J['shin' + k], 0, -LEG.shin, 0, g[k].foot, s * 0.12);
      joint('arm' + k, J.chest, s * 0.205, 0.435, 0, a + breath * 0.02 + fall * 0.5, 0, s * (0.1 + fall * 0.7));
      joint('fore' + k, J['arm' + k], 0, -0.27, 0, el);
    }
    for (const p of this.parts) if (p.slot[i] >= 0) p.mesh.setMatrixAt(p.slot[i], J[p.joint]);
    const sn = Math.sin(yaw), cs = Math.cos(yaw), spot = (k, px, pz, w, d) => this.under.setMatrixAt(i * 3 + k, t.makeRotationY(yaw).scale(this.v.set(w, 1, d)).setPosition(px, y + 0.02, pz));
    spot(0, x - sn * fall * 0.75, z - cs * fall * 0.75, 0.95 * l.size, (0.8 + fall * 1.3) * l.size);
    ['footL', 'footR'].forEach((f, k) => { const q = J[f].elements, up = Math.max(0, 1 - Math.max(0, q[13] - y - 0.07 * l.size) * 4) * (1 - fall); spot(1 + k, q[12] + sn * 0.045, q[14] + cs * 0.045, 0.24 * up, 0.44 * up); });
  }
  hide(i) { for (const p of this.parts) if (p.slot[i] >= 0) p.mesh.setMatrixAt(p.slot[i], this.zero); for (let k = 0; k < 3; k++) this.under.setMatrixAt(i * 3 + k, this.zero); }
  flush() { for (const p of this.parts) p.mesh.instanceMatrix.needsUpdate = true; this.under.instanceMatrix.needsUpdate = true; }
}
