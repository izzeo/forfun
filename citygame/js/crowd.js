// People made from real 3D models (Microsoft Rocketbox, MIT), packed for a phone:
// a shape, a picture and three movements in one file. Same calls as People.
import * as THREE from '../vendor/three.module.min.js';
import { contact } from './look.js';
import { moves, fit, lead } from './moves.js';

const BONES = 22, FOOT = [12, 20];
const DIR = new URL('../models/people/', import.meta.url);
// grown-ups only: there are fights and crashes in the game
const MILD = ['f_01', 'f_03', 'f_08', 'f_09', 'f_13', 'f_17', 'm_01', 'm_06', 'm_08', 'm_09', 'm_11', 'm_14', 'm_16'];
const COLD = ['f_04', 'f_05', 'f_07', 'f_09', 'f_14', 'f_15', 'm_02', 'm_03', 'm_05', 'm_07', 'm_12', 'm_13', 'm_17', 'm_18'];
const LOCAL = ['f_06'];      // Central Asia: scarves and long dresses are common

function choose({ lat = 40, lon = 0, date = new Date() }) {
  const month = date.getMonth(), winter = Math.abs(lat) > 25 && (lat > 0 ? month < 3 || month > 9 : month > 3 && month < 9);
  const list = (winter ? COLD : MILD).slice();
  for (let i = list.length; i > 1;) { const j = Math.floor(Math.random() * i--); [list[i], list[j]] = [list[j], list[i]]; }
  const own = lat > 35 && lat < 44 && lon > 55 && lon < 76 ? LOCAL : [];
  return [...own, ...list.slice(0, 11 - own.length)];
}

// on a weak line fewer different faces are fetched; judged by how fast the page itself came
export function weak(list = performance.getEntriesByType('resource')) {
  const l = list.filter((e) => e.transferSize > 15000); if (l.length < 2) return false;
  return l.reduce((s, e) => s + e.transferSize, 0) / Math.max(1, Math.max(...l.map((e) => e.responseEnd)) - Math.min(...l.map((e) => e.startTime))) < 150;      // bytes a millisecond
}
// starts the downloads while the map is still loading
export function invite(place) {
  const names = choose(place).slice(0, weak() ? 5 : 11), files = ['hero', ...names].map((k) => read(k).catch((e) => { console.warn('person:', k, e.message); return null; }));
  return { files, all: Promise.all(files) };
}

// one file -> shape, picture, movements
async function read(name) {
  const more = moves().catch((e) => { console.warn(e.message); return null; }), r = await fetch(new URL(`${name}.bin`, DIR));
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
  const b = await r.arrayBuffer(), h = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, h))), base = 4 + h;
  const part = (k, T) => new T(b, base + head.at[k][0], head.at[k][1] / T.BYTES_PER_ELEMENT);
  const map = new THREE.Texture(await createImageBitmap(new Blob([part('image', Uint8Array)], { type: 'image/webp' }), { premultiplyAlpha: 'none' }));
  map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.needsUpdate = true;
  const clips = {}, q = new THREE.Quaternion(), t = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), m = new THREE.Matrix4();
  for (const [k, a] of Object.entries(head.anim)) {
    const d = part(k, Int16Array), out = new Float32Array(a.frames * BONES * 12);
    for (let i = 0; i < a.frames * BONES; i++) {
      q.set(d[i * 7], d[i * 7 + 1], d[i * 7 + 2], d[i * 7 + 3]).normalize(); t.set(d[i * 7 + 4], d[i * 7 + 5], d[i * 7 + 6]).multiplyScalar(1 / 8000);
      const e = m.compose(t, q, one).elements;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out[i * 12 + r * 4 + c] = e[c * 4 + r];
    }
    clips[k] = { ...a, m: out };
  }
  const pos = part('pos', Int16Array), ji = part('ji', Uint8Array);
  const feet = FOOT.map((f) => { const s = [0, 0, 0]; let n = 0; for (let i = 0; i < head.verts; i++) if (ji[i * 4] === f) { for (let k = 0; k < 3; k++) s[k] += pos[i * 3 + k] / 15000; n++; } return s.map((v) => v / Math.max(1, n)); });
  const shared = await more; if (shared) Object.assign(clips, fit(shared, name));
  clips.fast ||= clips.run;
  for (const k of ['walk', 'run', 'fast']) clips[k].lead = lead(clips[k], feet[0]);
  const shape = (k) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(part('nor', Int8Array), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(part('uv', Uint16Array), 2, true));
    g.setAttribute('ji', new THREE.BufferAttribute(ji, 4)); g.setAttribute('wi', new THREE.BufferAttribute(part('wi', Uint8Array), 4, true)); g.setIndex(new THREE.BufferAttribute(part(k, Uint16Array), 1));
    return g;
  };
  return { name, clips, hip: clips.run.hip, feet, map, near: shape('near'), far: shape('far') };
}

const POSE = `attribute vec4 ji, wi; attribute float row; uniform highp sampler2D tPose;
  mat4 bone(float b) { int x = int(b + 0.5) * 3, y = int(row + 0.5); vec4 r0 = texelFetch(tPose, ivec2(x, y), 0), r1 = texelFetch(tPose, ivec2(x + 1, y), 0), r2 = texelFetch(tPose, ivec2(x + 2, y), 0);
    return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0); }`;
const SKIN = 'mat4 pose = bone(ji.x) * wi.x; if (wi.y > 0.0) pose += bone(ji.y) * wi.y; if (wi.z > 0.0) pose += bone(ji.z) * wi.z; if (wi.w > 0.0) pose += bone(ji.w) * wi.w;';
function posed(m, tPose, lit) {
  m.customProgramCacheKey = () => `crowd-${lit}`;
  m.onBeforeCompile = (s) => {
    s.uniforms.tPose = tPose;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${POSE}`);
    if (lit) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `${SKIN}\n vec3 objectNormal = mat3(pose) * normal.xyz;`).replace('#include <begin_vertex>', 'vec3 transformed = (pose * vec4(position / 15000.0, 1.0)).xyz;');
    else s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `${SKIN}\n vec3 transformed = (pose * vec4(position / 15000.0, 1.0)).xyz;`);
  };
  return m;
}

export class Crowd {
  // starts loading at once; `ready` is true once the player and some passers-by are here
  constructor(n, scene, guests) {
    this.n = n; this.scene = scene; this.kinds = []; this.ready = false; this.eye = new THREE.Vector3(); this.dir = new THREE.Vector3();
    this.data = new Float32Array(BONES * 3 * n * 4);
    this.tex = new THREE.DataTexture(this.data, BONES * 3, n, THREE.RGBAFormat, THREE.FloatType); this.pose = { value: this.tex };
    this.who = Array.from({ length: n }, (_, i) => ({ kind: null, x: 0, z: 0, v: 0, step: Math.random(), rest: Math.random() * 9, size: i ? 0.95 + Math.random() * 0.1 : 1, tint: i ? 0.82 + Math.random() * 0.22 : 1, seen: false, acts: [] }));
    this.under = contact(n * 3); this.under.visible = false; scene.add(this.under);
    this.m = new THREE.Matrix4(); this.t = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.v = new THREE.Vector3(); this.s = new THREE.Vector3(); this.zero = new THREE.Matrix4().makeScale(0, 0, 0); this.c = new THREE.Color();
    for (let i = 0; i < n * 3; i++) this.under.setMatrixAt(i, this.zero);
    guests.files[0].then((d) => { if (!d) return; this.add(d); this.who[0].kind = this.kinds[0]; for (const f of guests.files.slice(1)) f.then((q) => q && this.add(q)); guests.all.then(() => this.share()); });
  }
  add(d) {
    const mk = (shape) => {
      const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(shape.attributes)) g.setAttribute(k, a); g.setIndex(shape.index);      // repeated people share the data
      const row = new THREE.InstancedBufferAttribute(new Float32Array(this.n), 1); row.setUsage(THREE.DynamicDrawUsage); g.setAttribute('row', row);
      const mat = posed(new THREE.MeshLambertMaterial({ map: d.map, alphaTest: 0.45, side: THREE.DoubleSide }), this.pose, true), mesh = new THREE.InstancedMesh(g, mat, this.n);
      mesh.customDepthMaterial = posed(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), this.pose, false);
      mesh.setColorAt(0, this.c.set(0xffffff)); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.count = 0; this.scene.add(mesh);
      return { mesh, row, n: 0 };
    };
    this.kinds.push({ ...d, near: mk(d.near), far: mk(d.far) });
    if (this.kinds.length > 4 && !this.ready) this.share();
  }
  share() {
    const k = this.kinds.slice(1);
    if (k.length) this.who.forEach((w, i) => { if (i) w.kind = w.as ? this.body(w.as) : k[(i * 7) % k.length]; });
    this.ready = this.kinds.length > 1 && !!this.who[0].kind; this.under.visible = this.ready;
  }
  // the same person always gets the same body; seed: any number
  body({ sex, seed }) { const k = this.kinds.slice(1), l = k.filter((q) => q.name[0] === sex), s = l.length ? l : k; return s[seed % s.length]; }
  dress(i, sex, seed) { const w = this.who[i]; Object.assign(w, { as: { sex, seed }, v: 0, size: 0.95 + ((seed >> 4) % 100) / 1000, tint: 0.82 + ((seed >> 7) % 100) / 450 }); w.acts.length = 0; if (this.ready && this.kinds.length > 1) w.kind = this.body(w.as); }
  begin(camera, dt) { this.eye.copy(camera.position); camera.getWorldDirection(this.dir); this.dt = dt; for (const k of this.kinds) k.near.n = k.far.n = 0; }
  set(i, x, y, z, yaw, phase, amp, fall = 0) {
    const w = this.who[i], k = w.kind, dt = this.dt; if (!k) return;
    const d = Math.hypot(x - w.x, z - w.z); w.x = x; w.z = z;
    if (dt > 0) w.v += ((d < 1.5 && fall < 0.3 ? d / dt : 0) - w.v) * Math.min(1, dt * 9);
    const ex = x - this.eye.x, ez = z - this.eye.z, far = Math.hypot(ex, ez);
    if (far > 170 || (far > 12 && ex * this.dir.x + ez * this.dir.z < 0)) { for (let j = 0; j < 3; j++) this.under.setMatrixAt(i * 3 + j, this.zero); return; }
    // how much of standing, walking and running there is in this moment
    const { idle, walk, run, fast } = k.clips, S = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); }, r = S(2.1, 3.1, w.v), s = S(4.6, 6.2, w.v), still = 1 - S(0.1, 0.8, w.v);
    const stride = (walk.stride * (0.72 + 0.28 * Math.min(1.7, w.v / 1.2))) * (1 - r) + (run.stride * (0.72 + 0.28 * Math.min(1.5, w.v / 3.1)) * (1 - s) + fast.stride * s) * r;
    w.step = (w.step + (w.v * dt) / stride / w.size) % 1; w.rest = (w.rest + dt / idle.seconds) % 1;
    const row = i * BONES * 12, out = this.data; out.fill(0, row, row + BONES * 12);
    // blows, falls and gestures lie over the walk; a new one grows while the old one fades
    let base = 1; const acts = [];
    for (let q = w.acts.length; q--;) {
      const g = w.acts[q], top = q === w.acts.length - 1 && !g.off; g.t += dt * g.rate; if (top && !g.loop && !g.hold && g.t > g.c.seconds - 0.12) g.off = true;
      const under = q < w.acts.length - 1, over = w.acts[q + 1];      // the one below waits at full weight until it is covered
      if (under && !g.off && over.a >= 1) { w.acts.splice(q, 1); continue; } if (under && over.off) g.off = true;
      if (!under || g.off) g.a = Math.max(0, Math.min(1, g.a + (g.off ? -dt / 0.22 : dt / g.grow))); if (g.a <= 0 && g.off) { w.acts.splice(q, 1); continue; }
      const a = g.a * base; base -= a; acts.push([g.c, a, g.loop ? (g.t / g.c.seconds) % 1 : Math.min(g.t / g.c.seconds, 1), !g.loop]);
    }
    for (const [c, a, at, once] of [[idle, still * base, w.rest], [walk, (1 - still) * (1 - r) * base, (w.step + walk.lead) % 1], [run, (1 - still) * r * (1 - s) * base, (w.step + run.lead) % 1], [fast, (1 - still) * r * s * base, (w.step + fast.lead) % 1], ...acts]) {
      if (a < 0.002) continue;
      const f = at * (once ? c.frames - 1 : c.frames), f0 = Math.min(c.frames - 1, Math.floor(f)) , u = f - Math.floor(f), A = f0 * BONES * 12, B = (once ? Math.min(c.frames - 1, f0 + 1) : (f0 + 1) % c.frames) * BONES * 12, a0 = a * (1 - u), a1 = a * u, m = c.m;
      for (let j = 0; j < BONES * 12; j++) out[row + j] += m[A + j] * a0 + m[B + j] * a1;
    }
    if (k.hip) { const o = row, p = k.hip; fall = Math.max(0, Math.min(1, 1.25 - 1.25 * (out[o + 4] * p.x + out[o + 5] * p.y + out[o + 6] * p.z + out[o + 7]) / p.y)); }      // how low the body is
    const tilt = k.hip ? 0 : fall;
    this.m.compose(this.v.set(x, y + tilt * 0.16, z), this.q.setFromEuler(this.e.set(-tilt * 1.5, yaw, 0)), this.s.setScalar(w.size));
    const l = far < 14 ? k.near : k.far, n = l.n++; l.mesh.setMatrixAt(n, this.m); l.mesh.setColorAt(n, this.c.setScalar(w.tint)); l.row.array[n] = i;
    // soft dark under the body and under each foot
    const sn = Math.sin(yaw), cs = Math.cos(yaw), spot = (j, px, pz, a, b) => this.under.setMatrixAt(i * 3 + j, this.t.makeRotationY(yaw).scale(this.v.set(a, 1, b)).setPosition(px, y + 0.02, pz));
    spot(0, x - sn * fall * (k.hip ? 0.1 : 0.8), z - cs * fall * (k.hip ? 0.1 : 0.8), 0.9, 0.75 + fall * 1.3);
    FOOT.forEach((b, j) => { const o = row + b * 12, p = k.feet[j]; this.v.set(...p); const g = (q) => out[o + q * 4] * p[0] + out[o + q * 4 + 1] * p[1] + out[o + q * 4 + 2] * p[2] + out[o + q * 4 + 3], lx = g(0), ly = g(1), lz = g(2), up = Math.max(0, 1 - Math.max(0, ly - p[1]) * 4) * (1 - fall); spot(1 + j, x + (lx * cs + lz * sn) * w.size, z + (lz * cs - lx * sn) * w.size, 0.22 * up, 0.42 * up); });
  }
  // starts a movement by name; null lets the person walk on. hold: stay in the last pose
  play(i, name, { time = 0, rate = 1, from = 0, hold = false, again = false, grow = 0.12 } = {}) {
    const w = this.who[i], top = w.acts.at(-1); if (!name) { if (top) top.off = true; return; }
    if (top && top.name === name && !top.off && !again) return;
    const c = w.kind?.clips[name]; if (!c) return;
    w.acts.push({ name, c, t: from, rate: time ? c.seconds / time : rate, hold, loop: c.loop, a: 0, grow, off: false }); if (w.acts.length > 3) w.acts.shift();
  }
  hide(i) { this.who[i].v = 0; this.who[i].acts.length = 0; for (let j = 0; j < 3; j++) this.under.setMatrixAt(i * 3 + j, this.zero); }
  flush() {
    this.tex.needsUpdate = true; this.under.instanceMatrix.needsUpdate = true;
    for (const k of this.kinds) for (const l of [k.near, k.far]) { l.mesh.count = l.n; l.mesh.visible = l.n > 0; l.mesh.instanceMatrix.needsUpdate = l.row.needsUpdate = true; l.mesh.instanceColor.needsUpdate = true; }
  }
}
