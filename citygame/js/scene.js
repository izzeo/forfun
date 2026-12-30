// Everything that is drawn: turns the city data into meshes.
import * as THREE from '../vendor/three.module.min.js';
import { HALF, MARGIN, inRing } from './osm.js';
import { GRID, REACH } from './relief.js';
import { TYPES, facadeType, facadeMaterials, pitched } from './facade.js';
import { SHOT, roofColour } from './sat.js';

const C = (h) => new THREE.Color(h);
const SKY = 0xbfe0ef;
const COLORS = { grass: 0x86a860, park: 0x7fa956, wood: 0x5f8f48, pitch: 0x5fa562, sand: 0xdcc796, water: 0x3f8fbd, parking: 0x6d7075, paved: 0xb9b2a6 };
const ROOFS = [0x8a5a4a, 0x6f7a80, 0x93897a, 0x7c4c42, 0x5e6970];

// Layers of the ground lie exactly on the terrain triangles. They do not write
// depth and are pulled a little towards the camera, so they never flicker.
function flat(color, order, extra = {}) {
  const m = new THREE.MeshLambertMaterial({ color, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 - order, ...extra });
  return (geo) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.renderOrder = order; mesh.receiveShadow = true;
    return mesh;
  };
}

// smooth normals taken from the terrain itself, the same for every layer
function slopes(p, relief) {
  const n = new Float32Array(p.length), v = new THREE.Vector3(), d = 12;
  for (let i = 0; i < p.length; i += 3) {
    if (relief.flat) { n[i + 1] = 1; continue; }
    const x = p[i], z = p[i + 2];
    v.set(relief.at(x - d, z) - relief.at(x + d, z), 2 * d, relief.at(x, z - d) - relief.at(x, z + d)).normalize();
    n[i] = v.x; n[i + 1] = v.y; n[i + 2] = v.z;
  }
  return n;
}

class Flat {
  constructor(relief) { this.p = []; this.relief = relief; }
  tri(a, b, c) {
    const put = (q) => this.p.push(q[0], this.relief.at(q[0], q[1]), q[1]);
    for (const q of this.relief.drape([a, b, c])) for (let i = 2; i < q.length; i++) { put(q[0]); put(q[i - 1]); put(q[i]); }
  }
  ribbon(pts, w) {
    const h = w / 2;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az);
      if (l < 0.01) continue;
      const nx = ((bz - az) / l) * h, nz = (-(bx - ax) / l) * h;
      const a1 = [ax + nx, az + nz], a2 = [ax - nx, az - nz], b1 = [bx + nx, bz + nz], b2 = [bx - nx, bz - nz];
      this.tri(a1, a2, b1); this.tri(b1, a2, b2);
    }
    const n = w > 5 ? 12 : 8;
    for (const c of pts) for (let k = 0; k < n; k++) {
      const u = (k / n) * Math.PI * 2, v = ((k + 1) / n) * Math.PI * 2;
      this.tri(c, [c[0] + Math.cos(v) * h, c[1] + Math.sin(v) * h], [c[0] + Math.cos(u) * h, c[1] + Math.sin(u) * h]);
    }
  }
  ring(r) {
    const v = r.map((p) => new THREE.Vector2(p[0], -p[1]));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v, [])) this.tri(r[a], r[b], r[c]);
  }
  geo() {
    const g = new THREE.BufferGeometry(), n = slopes(this.p, this.relief);
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    return g;
  }
}

function buildHouses(city, scene, photo, shot) {
  const chunks = new Map(), SIZE = 280, span = (HALF + MARGIN) * 2, v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  const bag = () => ({ p: [], n: [], c: [], u: [] });
  // the usual tint of the whole picture is dust and haze, not paint
  const cast = [0, 0, 0];
  if (shot) { for (let i = 0; i < shot.length; i++) cast[i % 3] += (shot[i] * 3) / shot.length; const m = (cast[0] + cast[1] + cast[2]) / 3; for (let k = 0; k < 3; k++) cast[k] -= m; }
  for (const b of city.buildings) {
    const type = facadeType(b), { bay, colours } = TYPES[type];
    const k = `${Math.floor(b.ring[0][0] / SIZE)},${Math.floor(b.ring[0][1] / SIZE)}`;
    if (!chunks.has(k)) chunks.set(k, {});
    const chunk = chunks.get(k), wall = (chunk[type] ??= bag()), roof = (chunk.roof ??= bag());
    const seed = Math.abs((b.id * 2654435761) | 0);
    const wc = C(b.color || colours[seed % colours.length]).lerp(C(0xe9e2d4), b.color ? 0.45 : 0), rc = C(ROOFS[(seed >> 5) % ROOFS.length]);
    const seen = shot && roofColour(shot, b);
    if (seen) {      // 10 m pixels mix the roof with its yard, so the hue is brought out again
      const m = (seen[0] + seen[1] + seen[2]) / 3, [r, g, bl] = seen.map((v, k) => Math.max(0, Math.min(1, ((v + (v - m - cast[k]) * 1.8) * 0.9) / 255)));
      rc.lerp(new THREE.Color().setRGB(r, g, bl, THREE.SRGBColorSpace), 0.88);
    }
    const H = b.height, floors = type === 'shed' ? 1 : Math.max(1, Math.round(H / 3.1)), Y = b.top, L = b.low - 0.3, v0 = (floors * (L - b.ground)) / H;
    if (photo) rc.set(0xffffff);
    for (const r of [b.ring, ...b.holes]) for (let i = 0; i < r.length; i++) {
      const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length], l = Math.hypot(bx - ax, bz - az);
      if (l < 0.01) continue;
      const nx = -(bz - az) / l, nz = (bx - ax) / l;
      const u = l < bay * 0.45 ? 0 : Math.max(1, Math.round(l / bay));      // whole windows only; short walls stay blank
      const q = [[ax, L, az, 0, v0], [bx, L, bz, u, v0], [bx, Y, bz, u, floors], [ax, L, az, 0, v0], [bx, Y, bz, u, floors], [ax, Y, az, 0, floors]];
      for (const [x, y, z, s, t] of q) {
        wall.p.push(x, y, z); wall.n.push(nx, 0, nz); wall.u.push(u ? s : 0.12, u ? t : 0.12);
        const d = y === Y ? 1 : 0.8;       // a little darker near the ground
        wall.c.push(wc.r * d, wc.g * d, wc.b * d);
      }
    }
    const top = (x, y, z, nx, ny, nz, c = rc) => {
      roof.p.push(x, y, z); roof.n.push(nx, ny, nz); roof.c.push(c.r, c.g, c.b);
      if (photo) roof.u.push(x / span + 0.5, 0.5 - z / span);
    };
    const slopes3 = type === 'home' ? pitched(b) : null;
    if (slopes3) {
      slopes3.forEach((t, i) => {
        v1.set(t[1][0] - t[0][0], t[1][1] - t[0][1], t[1][2] - t[0][2]); v2.set(t[2][0] - t[0][0], t[2][1] - t[0][1], t[2][2] - t[0][2]);
        v1.cross(v2).normalize();
        for (const p of t) top(...p, v1.x, v1.y, v1.z, i > 3 && !photo ? wc : rc);
      });
      continue;
    }
    const all = [b.ring, ...b.holes].flat();
    const V = (r) => r.map((p) => new THREE.Vector2(p[0], -p[1]));
    for (const f of THREE.ShapeUtils.triangulateShape(V(b.ring), b.holes.map(V))) for (const i of f) if (all[i]) top(all[i][0], Y, all[i][1], 0, 1, 0);
  }
  const mats = facadeMaterials();
  mats.roof = new THREE.MeshLambertMaterial({ vertexColors: true, map: photo });
  for (const chunk of chunks.values()) for (const [type, d] of Object.entries(chunk)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(d.c, 3));
    if (d.u.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(d.u, 2));
    const mesh = new THREE.Mesh(g, mats[type]);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

// the ground as the satellite saw it: soft patches of real colour
function groundTint(shot) {
  const c = document.createElement('canvas');
  c.width = c.height = SHOT;
  const g = c.getContext('2d'), d = g.createImageData(SHOT, SHOT);
  for (let i = 0; i < SHOT * SHOT; i++) { for (let k = 0; k < 3; k++) d.data[i * 4 + k] = shot[i * 3 + k] * 0.72 + [183, 181, 150][k] * 0.28; d.data[i * 4 + 3] = 255; }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildTerrain(relief, scene, photo) {
  const n = (REACH * 2) / GRID, p = [], idx = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push(i * GRID - REACH, relief.at(i * GRID - REACH, j * GRID - REACH), j * GRID - REACH);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * (n + 1) + i; idx.push(o, o + n + 1, o + 1, o + 1, o + n + 1, o + n + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(slopes(p, relief), 3));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xb7b596 }));
  mesh.receiveShadow = true;
  scene.add(mesh);
  if (!photo) return;
  const f = new Flat(relief), h = HALF + MARGIN, span = h * 2, uv = [];
  f.tri([-h, -h], [-h, h], [h, -h]); f.tri([h, -h], [-h, h], [h, h]);
  for (let i = 0; i < f.p.length; i += 3) uv.push(f.p[i] / span + 0.5, 0.5 - f.p[i + 2] / span);
  const pg = f.geo();
  pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  scene.add(flat(0xffffff, 1, { map: photo })(pg));
}

// real mountains up to 30 km away, paler with distance
function buildHorizon(far, base, scene, sky) {
  const A = 180, R = 34, p = [], c = [], idx = [], S = C(sky), col = new THREE.Color();
  for (let r = 0; r <= R; r++) for (let a = 0; a < A; a++) {
    const d = 950 * (30000 / 950) ** (r / R), t = (a / A) * Math.PI * 2, x = Math.cos(t) * d, z = Math.sin(t) * d;
    const h = far(x, z);
    p.push(x, h - base - (d * d) / 12742000 - (r ? 0 : 60), z);
    col.set(h > 3300 ? 0xf2f5f7 : h > 2300 ? 0x9b9a8c : 0x93a06f).lerp(S, Math.min(0.86, 0.35 + d / 42000));
    c.push(col.r, col.g, col.b);
    if (r < R) { const o = r * A + a, q = r * A + (a + 1) % A; idx.push(o, q, o + A, q, q + A, o + A); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(idx); g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })));
}

function buildGround(city, relief, scene, photo) {
  const add = (color, order, fill) => { const f = new Flat(relief); fill(f); if (f.p.length) scene.add(flat(color, order)(f.geo())); };
  if (!photo) Object.keys(COLORS).forEach((kind, i) => add(COLORS[kind], 1 + i, (f) => {
    for (const a of city.areas) if (a.kind === kind) a.line ? f.ribbon(a.line, a.width) : f.ring(a.ring);
  }));
  const foot = city.roads.filter((r) => !r.drive), drive = city.roads.filter((r) => r.drive);
  const small = (r) => /service|track/.test(r.kind);
  if (!photo) add(0xc9c3b6, 20, (f) => foot.forEach((r) => f.ribbon(r.pts, r.width)));
  if (!photo) add(0xc2bdb2, 21, (f) => drive.forEach((r) => small(r) || f.ribbon(r.pts, r.width + 4.2)));
  if (!photo) add(0x7b7d80, 22, (f) => drive.forEach((r) => small(r) && f.ribbon(r.pts, r.width)));
  add(0x55585d, 23, (f) => drive.forEach((r) => small(r) || f.ribbon(r.pts, r.width)));
  add(0xf1eee2, 24, (f) => drive.forEach((r) => {
    if (small(r) || r.width < 6.5) return;
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], l = Math.hypot(bx - ax, bz - az);
      const dx = (bx - ax) / l, dz = (bz - az) / l;
      for (let s = r.width; s + 3 < l - r.width; s += 8) {
        const nx = dz * 0.09, nz = -dx * 0.09, a = [ax + dx * s, az + dz * s], b = [a[0] + dx * 3, a[1] + dz * 3];
        const a2 = [a[0] - nx, a[1] - nz], b1 = [b[0] + nx, b[1] + nz];
        f.tri([a[0] + nx, a[1] + nz], a2, b1); f.tri(b1, a2, [b[0] - nx, b[1] - nz]);
      }
    }
  }));
  // the border of the district
  const line = [], q = [];
  for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
    for (let i = 0; i < 50; i++) line.push([(ax + ((bx - ax) * i) / 50) * HALF, (az + ((bz - az) * i) / 50) * HALF]);
  }
  line.forEach((a, i) => {
    const b = line[(i + 1) % line.length], ha = relief.at(...a), hb = relief.at(...b);
    q.push(a[0], ha - 1, a[1], b[0], hb - 1, b[1], b[0], hb + 5, b[1], a[0], ha - 1, a[1], b[0], hb + 5, b[1], a[0], ha + 5, a[1]);
  });
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(q, 3));
  const fence = new THREE.Mesh(fg,
    new THREE.MeshBasicMaterial({ color: 0xff7a3d, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }));
  fence.renderOrder = 40;
  scene.add(fence);
}

function buildTrees(city, world, scene, crowns) {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // the crown map knows where trees really stand; without it parks are planted at random
  const list = [];
  const water = city.areas.filter((a) => a.kind === 'water' && a.ring);
  const clear = (x, z) => {
    const s = world.street(x, z, 16, (r) => r.drive);
    return !(s && s.d < s.road.width / 2 + 0.6) && !world.inside(x, z) && !water.some((a) => inRing(x, z, a.ring));
  };
  for (const [x, z, h] of crowns || []) if (list.length < 6000 && clear(x, z)) list.push([x, z, h]);
  if (!list.length) list.push(...city.trees.slice(0, 2500));
  else crowns = list;
  if (crowns !== list) for (const a of city.areas) {
    if (!a.ring || !/park|wood/.test(a.kind)) continue;
    const xs = a.ring.map((p) => p[0]), zs = a.ring.map((p) => p[1]);
    const x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, d = Math.max(...zs) - z0;
    const n = Math.min(500, (w * d) / (a.kind === 'wood' ? 70 : 170));
    for (let i = 0; i < n && list.length < 3500; i++) {
      const x = x0 + rnd() * w, z = z0 + rnd() * d;
      if (!inRing(x, z, a.ring) || world.inside(x, z)) continue;
      const s = world.street(x, z, 20);
      if (s && s.d < s.road.width / 2 + 2.5) continue;
      if (city.areas.some((q) => q.kind === 'water' && q.ring && inRing(x, z, q.ring))) continue;
      list.push([x, z]);
    }
  }
  if (!list.length) return;
  const trunk = new THREE.CylinderGeometry(0.14, 0.2, 2.4, 5).translate(0, 1.2, 0), crown = new THREE.IcosahedronGeometry(1.7, 1).translate(0, 3.6, 0);
  const mt = new THREE.MeshLambertMaterial({ color: 0x6e5238 }), mc = new THREE.MeshLambertMaterial({ flatShading: true });
  const o = new THREE.Object3D(), c = new THREE.Color(), cells = new Map();
  for (const t of list) { const k = `${Math.floor(t[0] / 190)},${Math.floor(t[1] / 190)}`; if (cells.has(k)) cells.get(k).push(t); else cells.set(k, [t]); }
  for (const part of cells.values()) {          // squares, so that trees behind the camera cost nothing
    const T = new THREE.InstancedMesh(trunk, mt, part.length), K = new THREE.InstancedMesh(crown, mc, part.length);
    part.forEach(([x, z, h], i) => {
      const s = h ? Math.min(4.2, h / 5.3) : 0.8 + rnd() * 0.8, w = h ? 0.55 * s + 0.6 : s;      // real height; tall trees are slimmer
      o.position.set(x, world.relief.at(x, z), z); o.rotation.y = rnd() * 6; o.scale.set(w, s, w); o.updateMatrix(); K.setMatrixAt(i, o.matrix);
      const t = 0.7 + w * 0.3; o.scale.set(t, s, t); o.updateMatrix(); T.setMatrixAt(i, o.matrix);      // the trunk thickens slower than the crown
      K.setColorAt(i, c.setHSL(0.25 + rnd() * 0.08, 0.4, 0.3 + rnd() * 0.1));
    });
    K.castShadow = true;
    scene.add(T, K);
  }
}

export function buildCity(city, world, scene, { far = null, photo = null, sat = null } = {}) {
  let map = null;
  if (photo) { map = new THREE.CanvasTexture(photo); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; }
  buildTerrain(world.relief, scene, map || (sat?.shot ? groundTint(sat.shot) : null));
  if (far) buildHorizon(far, world.relief.base, scene, SKY);
  buildGround(city, world.relief, scene, map);
  buildHouses(city, scene, map, sat?.shot);
  buildTrees(city, world, scene, sat?.trees);
}

// ------------------------------------------------------------------ people
const SKIN = [0xf0c8a0, 0xd9a577, 0xb67b50, 0x8a5a3a], CLOTH = [0xd1495b, 0x2e6f95, 0xedae49, 0x3c6e47, 0x7a5195, 0xf4f1de, 0x33415c, 0xe07a5f];
const TROUSERS = [0x2b2d42, 0x4a4e69, 0x5c4b3a, 0x1f3a5f], HAIR = [0x2a1d14, 0x4b3221, 0x111111, 0x8a6a42];
const box = (w, h, d, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(0, y, z);

export class People {
  constructor(n, scene) {
    // name: geometry, joint [x, y], how far it swings
    const parts = {
      torso: [new THREE.CapsuleGeometry(0.2, 0.34, 3, 8).scale(1.15, 1, 0.75), 0, 1.13, 0],
      head: [new THREE.SphereGeometry(0.135, 10, 8).scale(1, 1.15, 1), 0, 1.62, 0],
      hair: [new THREE.SphereGeometry(0.147, 12, 6, 0, 6.3, 0, 1.75).scale(1, 1.1, 1).translate(0, 0.025, -0.028), 0, 1.62, 0],
      legL: [box(0.16, 0.82, 0.18, -0.41), 0.105, 0.84, 1], legR: [box(0.16, 0.82, 0.18, -0.41), -0.105, 0.84, -1],
      shoeL: [box(0.15, 0.1, 0.27, -0.8, 0.05), 0.105, 0.84, 1], shoeR: [box(0.15, 0.1, 0.27, -0.8, 0.05), -0.105, 0.84, -1],
      armL: [box(0.11, 0.6, 0.13, -0.27), 0.262, 1.39, -0.9], armR: [box(0.11, 0.6, 0.13, -0.27), -0.262, 1.39, 0.9],
    };
    const pick = (l) => C(l[Math.floor(Math.random() * l.length)]);
    const looks = Array.from({ length: n }, () => {
      const top = pick(CLOTH), leg = pick(TROUSERS);
      return { torso: top, armL: top, armR: top, legL: leg, legR: leg, head: pick(SKIN), hair: pick(HAIR), shoeL: C(0x222222), shoeR: C(0x222222) };
    });
    Object.assign(looks[0], { torso: C(0xff7a3d), armL: C(0xff7a3d), armR: C(0xff7a3d), legL: C(0x1f3a5f), legR: C(0x1f3a5f), shoeL: C(0xffffff), shoeR: C(0xffffff) });
    this.parts = Object.entries(parts).map(([name, [geo, x, y, swing]]) => {
      const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial(), n);
      mesh.frustumCulled = false; mesh.castShadow = !/hair|shoe/.test(name);
      looks.forEach((l, i) => mesh.setColorAt(i, l[name]));
      scene.add(mesh);
      return { mesh, x, y, swing };
    });
    this.base = new THREE.Matrix4(); this.joint = new THREE.Matrix4(); this.e = new THREE.Euler();
    this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1);
    this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
  }
  // fall: 0 standing .. 1 lying on the ground
  set(i, x, y, z, yaw, phase, amp, fall = 0) {
    this.base.compose(this.v.set(x, y + fall * 0.18, z), this.q.setFromEuler(this.e.set(-fall * 1.5, yaw, 0, 'YXZ')), this.one);
    for (const p of this.parts) {
      this.joint.makeRotationX(Math.sin(phase) * amp * p.swing).setPosition(p.x, p.y + Math.abs(Math.cos(phase)) * amp * 0.05, 0);
      p.mesh.setMatrixAt(i, this.joint.premultiply(this.base));
    }
  }
  hide(i) { for (const p of this.parts) p.mesh.setMatrixAt(i, this.zero); }
  flush() { for (const p of this.parts) p.mesh.instanceMatrix.needsUpdate = true; }
}

// ------------------------------------------------------------------ cars
const PAINT = [0xd62828, 0xf4f4f2, 0x1d3557, 0x2a9d8f, 0xf2b705, 0x30343b, 0xa8b0b8, 0x7b2cbf];
export class Cars {
  constructor(n, scene) {
    const side = (pts, width, bevel) => {
      const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
      return new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 })
        .translate(0, 0, -width / 2 + bevel).rotateY(-Math.PI / 2);
    };
    const mat = (o) => new THREE.MeshPhongMaterial({ shininess: 70, specular: 0x555555, ...o });
    const make = (geo, m, count = n) => {
      const mesh = new THREE.InstancedMesh(geo, m, count);
      mesh.frustumCulled = false; mesh.castShadow = true; scene.add(mesh);
      return mesh;
    };
    const body = side([[-2.05, 0.38], [2.08, 0.38], [2.1, 0.66], [1.95, 0.82], [0.95, 0.93], [-1.55, 0.97], [-2.08, 0.9]], 1.78, 0.07);
    const cabin = side([[0.85, 0.95], [0.12, 1.4], [-1.05, 1.42], [-1.65, 0.97]], 1.5, 0.08);
    const roof = new THREE.BoxGeometry(1.3, 0.05, 1.1).translate(0, 1.5, -0.47);
    const lamps = (z) => [0.62, -0.62].map((x) => new THREE.BoxGeometry(0.34, 0.13, 0.05).translate(x, 0.7, z));
    const [f1, f2] = lamps(2.16), [r1, r2] = lamps(-2.13);
    this.whole = [make(body, mat()), make(roof, mat()), make(cabin, mat({ color: 0x1c2a33 }))];
    for (const g of [f1, f2]) this.whole.push(make(g, new THREE.MeshBasicMaterial({ color: 0xfff6d8 })));
    for (const g of [r1, r2]) this.whole.push(make(g, new THREE.MeshBasicMaterial({ color: 0xc81e1e })));
    const paint = Array.from({ length: n }, (_, i) => C(PAINT[i % PAINT.length]));
    for (const m of this.whole.slice(0, 2)) paint.forEach((c, i) => m.setColorAt(i, c));
    this.tyre = make(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x1b1b1d }), n * 4);
    this.rim = make(new THREE.CylinderGeometry(0.19, 0.19, 0.26, 5).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xc9ced3, flatShading: true }), n * 4);
    this.m = new THREE.Matrix4(); this.w = new THREE.Matrix4(); this.e = new THREE.Euler();
  }
  set(i, c, relief) {
    // stand on the slope: heights under the bumpers and under the doors
    const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), at = (f, l) => relief.at(c.x + sn * f + cs * l, c.z + cs * f - sn * l);
    const f = at(1.35, 0), b = at(-1.35, 0);
    this.e.set(Math.atan2(b - f, 2.7), c.yaw, Math.atan2(at(0, 0.8) - at(0, -0.8), 1.6), 'YXZ');
    this.m.makeRotationFromEuler(this.e).setPosition(c.x, (f + b) / 2, c.z);
    for (const p of this.whole) p.setMatrixAt(i, this.m);
    let k = i * 4;
    for (const z of [1.33, -1.33]) for (const x of [0.8, -0.8]) {
      this.w.makeRotationFromEuler(this.e.set(c.spin, z > 0 ? -c.steer * 0.5 : 0, 0, 'YXZ')).setPosition(x, 0.34, z).premultiply(this.m);
      this.tyre.setMatrixAt(k, this.w); this.rim.setMatrixAt(k++, this.w);
    }
  }
  flush() { for (const m of [...this.whole, this.tyre, this.rim]) m.instanceMatrix.needsUpdate = true; }
}

// ------------------------------------------------------------------ stage
export function makeStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), sky = SKY;
  scene.background = C(sky);
  scene.fog = new THREE.Fog(sky, 220, 2200);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 34000);
  scene.add(new THREE.HemisphereLight(0xe6f3ff, 0xa39a80, 1.7));
  const sun = new THREE.DirectionalLight(0xfff0d2, 2.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 420 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.08;
  scene.add(sun, sun.target);
  let ratio = Math.min(2, window.devicePixelRatio || 1);
  const resize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = w < h ? 74 : 60; camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize); resize();
  // the shadow window follows the player in whole steps, otherwise shadow edges crawl
  const light = (x, y, z) => {
    x = Math.round(x / 4) * 4; z = Math.round(z / 4) * 4; y = Math.round(y / 4) * 4;
    sun.target.position.set(x, y, z); sun.position.set(x + 110, y + 190, z + 80);
  };
  let slow = 0;
  const watch = (dt) => {        // drop the resolution when the phone cannot keep up
    slow = dt > 1 / 38 ? slow + dt : Math.max(0, slow - dt * 2);
    if (slow > 2.5 && ratio > 1) { ratio = Math.max(1, ratio - 0.35); slow = 0; resize(); }
  };
  return { renderer, scene, camera, light, watch };
}
