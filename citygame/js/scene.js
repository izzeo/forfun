// Everything that is drawn: turns the city data into meshes.
import * as THREE from '../vendor/three.module.min.js';
import { HALF, MARGIN, inRing, area } from './osm.js';
import { GRID, REACH } from './relief.js';
import { TYPES, facadeType, facadeMaterials, pitched, TINT } from './facade.js';
import { flatsMaterial, flatsWalls, OUT } from './flats.js';
import { GROUPS } from './places.js';
import { buildSigns, ASPECT } from './signs.js';
import { SHOT, roofColour } from './sat.js';
import { Camera2 } from './post.js';
import { Car, carParts } from './car.js';
import { plant } from './trees.js';
import { faithWalls, faithTop } from './faith.js';
import { U, unfilm, dress, makeSky, hazy, canvas, texture, noise, leafShade, contact, blot } from './look.js';
import { sunAt, moodAt, Quality } from './light.js';

const C = (h) => new THREE.Color(h);
// flames from the exhaust: brighter than white, so the camera makes them glow
function fire(scene) {
  const cone = (r, l, c) => { const g = new THREE.ConeGeometry(r, l, 8, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -l / 2), m = new THREE.MeshBasicMaterial({ ...KEEP, blendDst: THREE.OneFactor, transparent: true, depthWrite: false, fog: false }); m.color.setRGB(...c); return [-0.55, 0.55].map((x) => new THREE.Mesh(g, m).translateX(x).translateY(0.3)); };
  const g = new THREE.Group(); g.add(...cone(0.085, 0.75, [9, 2.6, 0.5]), ...cone(0.05, 0.42, [6, 8, 14]));
  g.matrixAutoUpdate = false; g.visible = false; g.traverse((m) => { m.frustumCulled = false; }); scene.add(g);
  return g;
}
// blending that leaves alpha alone: there the materials keep notes for the camera (post.js)
const KEEP = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const COLORS = { grass: 0x86a860, park: 0x7fa956, wood: 0x5f8f48, pitch: 0x5fa562, sand: 0xdcc796, water: 0x3f8fbd, parking: 0x6d7075, paved: 0xb9b2a6 };
// surface texture of each kind of ground and metres per picture
const SURFACE = { grass: ['grass', 3], park: ['grass', 3], wood: ['grass', 4], pitch: ['grass', 2.4], sand: ['soil', 3], parking: ['asphalt', 5], paved: ['tiles', 3.2] };
const ROOFS = [0x8a5a4a, 0x6f7a80, 0x93897a, 0x7c4c42, 0x5e6970];

// Layers of the ground lie exactly on the terrain triangles. They do not write
// depth and are pulled a little towards the camera, so they never flicker.
function flat(color, order, extra = {}, look = null) {
  const m = new THREE.MeshLambertMaterial({ color, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 - order, ...extra });
  if (look || U.tSea.value) dress(m, { ...look, shore: !!U.tSea.value });
  return (geo) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.renderOrder = order; mesh.receiveShadow = true; mesh.userData.ground = true;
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

function buildHouses(city, world, scene, photo, shot) {
  const relief = world.relief, dark = { p: [], c: [] }, spots = [];
  const chunks = new Map(), SIZE = 280, span = (HALF + MARGIN) * 2, v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  const bag = () => ({ p: [], n: [], c: [], u: [] });
  // the usual tint of the whole picture is dust and haze, not paint
  const cast = [0, 0, 0];
  if (shot) { for (let i = 0; i < shot.length; i++) cast[i % 3] += (shot[i] * 3) / shot.length; const m = (cast[0] + cast[1] + cast[2]) / 3; for (let k = 0; k < 3; k++) cast[k] -= m; }
  for (const b of city.buildings) {
    if (b.made) continue;      // drawn by hand, see landmarks.js
    const type = facadeType(b), { bay, colours, floor = 3.1 } = TYPES[type];
    const k = `${Math.floor(b.ring[0][0] / SIZE)},${Math.floor(b.ring[0][1] / SIZE)}`;
    if (!chunks.has(k)) chunks.set(k, {});
    const chunk = chunks.get(k), wall = (chunk[type] ??= bag()), roof = (chunk.roof ??= bag()), plain = (chunk.plain ??= bag());
    const seed = Math.abs((b.id * 2654435761) | 0);
    const wc = C(b.flats ? 0xc9c0b0 : b.color || TINT[b.use] || colours[seed % colours.length]).lerp(C(0xe9e2d4), b.color ? 0.45 : 0), rc = C(ROOFS[(seed >> 5) % ROOFS.length]);
    const seen = shot && roofColour(shot, b);
    if (seen) {      // 10 m pixels mix the roof with its yard, so the hue is brought out again
      const m = (seen[0] + seen[1] + seen[2]) / 3, [r, g, bl] = seen.map((v, k) => Math.max(0, Math.min(1, ((v + (v - m - cast[k]) * 1.8) * 0.9) / 255)));
      rc.lerp(new THREE.Color().setRGB(r, g, bl, THREE.SRGBColorSpace), 0.88);
    }
    const holy = b.faith === 'christian' || b.faith === 'muslim';
    const H = b.height, floors = type === 'shed' ? 1 : Math.max(1, Math.round(H / floor)), Y = b.top, L = b.low - 0.3;
    // shop windows only where the map knows a shop, a cafe and the like
    const shopHouse = type !== 'shed' && !b.signs && /^(retail|supermarket|kiosk)$/.test(b.kind), low = (chunk[type + '0'] ??= bag()), window0 = (chunk.shop ??= bag());
    if (photo) rc.set(0xffffff);
    if (b.flats) flatsWalls(b, seed, wall, plain, (x, z) => world.street(x, z, 60, (q) => q.drive)?.d ?? 60, (i, f0, f1) => { const [ax, az] = b.ring[i], [bx, bz] = b.ring[(i + 1) % b.ring.length], l = Math.hypot(bx - ax, bz - az); return (b.signs || []).some((s) => s.sign.i === i && GROUPS[s.group].shop && s.sign.at + s.sign.w * 0.3 > f0 * l && s.sign.at - s.sign.w * 0.3 < f1 * l); }, window0);
    for (const r of [b.ring, ...b.holes]) for (let i = 0; i < r.length; i++) {
      const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length], l = Math.hypot(bx - ax, bz - az);
      if (l < 0.01) continue;
      const nx = -(bz - az) / l, nz = (bx - ax) / l;
      const signs = r === b.ring ? (b.signs || []).filter((s) => s.sign.i === i) : [];
      const u = l < bay * 0.45 && !signs.length ? 0 : Math.max(1, Math.round(l / bay));      // whole windows only; short walls stay blank
      // where this wall starts in the picture: neighbours must not repeat each other
      const su = (seed + i * 3) % 4, sv = (seed >> 3) % 4;
      const quad = (d, y0, y1, a0, a1, v0, v1, s0, s1, f0 = 0, f1 = 1) => {
        const x0 = ax + (bx - ax) * f0, z0 = az + (bz - az) * f0, x1 = ax + (bx - ax) * f1, z1 = az + (bz - az) * f1;
        for (const [x, y, z, s, t, k] of [[x0, y0, z0, a0, v0, s0], [x1, y0, z1, a1, v0, s0], [x1, y1, z1, a1, v1, s1], [x0, y0, z0, a0, v0, s0], [x1, y1, z1, a1, v1, s1], [x0, y1, z0, a0, v1, s1]]) {
          d.p.push(x, y, z); d.n.push(nx, 0, nz); d.u.push(s, t); d.c.push(wc.r * k, wc.g * k, wc.b * k);
        }
      };
      const base = b.ground, first = base + H / floors, blank = [0.02, 0.03];
      quad(plain, L, base + 0.35, 0, 0, 0, 0, 0.42, 0.55);                                    // the footing
      if (b.flats);
      else if (!u || holy) { quad(plain, base + 0.35, Y, 0, 0, 0, 0, 0.8, 1); if (holy) faithWalls(plain, [ax, az], [bx, bz], [nx, nz], l, base, Y, wc, r === b.ring && i === (b.signs?.[0]?.sign.i ?? 0)); }
      else {
        const v = 0.35 / (H / floors);
        const step = l / u, glass = (k) => shopHouse || signs.some((s) => GROUPS[s.group].shop && s.sign.at + s.sign.w * 0.3 > k * step && s.sign.at - s.sign.w * 0.3 < (k + 1) * step);
        for (let k = 0; k < u;) {                                                             // runs of bays: with a shop window or without
          const g = glass(k); let e = k + 1;
          while (e < u && glass(e) === g) e++;
          quad(g ? window0 : low, base + 0.35, first, (su + k) / 4, (su + e) / 4, v, 1, 0.78, 0.96, k / u, e / u);
          k = e;
        }
        if (floors > 1) quad(wall, first, Y, su / 4, (su + u) / 4, sv / 4, (sv + floors - 1) / 4, 0.94, 1);
      }
      for (const s of signs.filter((q) => !q.sign.mute)) {                                                                // the sign: a board a little off the wall
        const { at, w } = s.sign, h = w / ASPECT, tx = (bx - ax) / l, tz = (bz - az) / l, o = b.flats ? OUT + 0.17 : 0.17, P = (k, q) => [ax + tx * k + nx * q, az + tz * k + nz * q];
        const y = Math.min(Math.max(base + (H / floors) * 0.86, relief.at(s.x, s.z) + 2.3), Y - h / 2 - 0.05), A = P(at - w / 2, o), D = P(at + w / 2, o), I = P(at - w / 2, 0), J = P(at + w / 2, 0);
        spots.push({ place: s, a: A, b: D, y, h, n: [nx, nz] });
        const side = (a, d, y0, y1, n) => { for (const [q, yy] of [[a, y0], [d, y0], [d, y1], [a, y0], [d, y1], [a, y1]]) { plain.p.push(q[0], yy, q[1]); plain.n.push(...n); plain.u.push(0, 0); plain.c.push(0.05, 0.055, 0.06); } };
        side(I, A, y - h / 2, y + h / 2, [-tx, 0, -tz]); side(D, J, y - h / 2, y + h / 2, [tx, 0, tz]);
        for (const [yy, ny] of [[y + h / 2, 1], [y - h / 2, -1]]) for (const q of [I, A, D, I, D, J]) { plain.p.push(q[0], yy, q[1]); plain.n.push(0, ny, 0); plain.u.push(0, 0); plain.c.push(0.05, 0.055, 0.06); }
      }
      if (H > 4 && type !== 'home' && !b.flats) {                                                         // the cornice
        const e = 0.22, ox = nx * e, oz = nz * e, y0 = Y - 0.22, y1 = Y + 0.4, tx = ((bx - ax) / l) * e, tz = ((bz - az) / l) * e;
        const A = [ax + ox - tx, az + oz - tz], D = [bx + ox + tx, bz + oz + tz], I = [ax - ox, az - oz], J = [bx - ox, bz - oz];
        const put = (pts, n, k) => { for (const q of [0, 1, 2, 0, 2, 3]) { plain.p.push(pts[q][0], pts[q][1], pts[q][2]); plain.n.push(...n); plain.c.push(wc.r * k, wc.g * k, wc.b * k); plain.u.push(0, 0); } };
        put([[A[0], y0, A[1]], [D[0], y0, D[1]], [D[0], y1, D[1]], [A[0], y1, A[1]]], [nx, 0, nz], 0.9);
        put([[A[0], y1, A[1]], [D[0], y1, D[1]], [J[0], y1, J[1]], [I[0], y1, I[1]]], [0, 1, 0], 0.9);
        put([[J[0], Y, J[1]], [I[0], Y, I[1]], [I[0], y1, I[1]], [J[0], y1, J[1]]], [-nx, 0, -nz], 0.7);
      }
      // darkness gathers where a wall meets the ground
      if (b.ground - b.low < 1.5) {
        const o = 1.5, g = (x, z) => relief.at(x, z) + 0.04;
        const P = [[ax, az, 0.42], [bx, bz, 0.42], [bx + nx * o, bz + nz * o, 0], [ax + nx * o, az + nz * o, 0]];
        for (const q of [0, 3, 2, 0, 2, 1]) { dark.p.push(P[q][0], g(P[q][0], P[q][1]), P[q][1]); dark.c.push(0, 0, 0, P[q][2]); }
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
    if (holy) faithTop(plain, b, Y, wc, rc);
    else
    // a lift house or a stair exit on tall flat roofs
    if (floors > 3) {
      const cx = b.ring.reduce((q, p) => q + p[0], 0) / b.ring.length, cz = b.ring.reduce((q, p) => q + p[1], 0) / b.ring.length;
      const [p, q] = b.ring, a = Math.atan2(q[0] - p[0], q[1] - p[1]), at = (f, r) => [cx + Math.sin(a) * f + Math.cos(a) * r, cz + Math.cos(a) * f - Math.sin(a) * r];
      const K = [at(2.6, 2), at(2.6, -2), at(-2.6, -2), at(-2.6, 2)];
      if (K.every(([x, z]) => inRing(x, z, b.ring) && !b.holes.some((h) => inRing(x, z, h)))) {
        const h = Y + 2.7, tri = (p0, p1, p2, n, k) => { for (const w of [p0, p1, p2]) { plain.p.push(...w); plain.n.push(...n); plain.u.push(0, 0); plain.c.push(wc.r * k, wc.g * k, wc.b * k); } };
        K.forEach((m, i) => { const w = K[(i + 1) % 4], d = Math.hypot(w[0] - m[0], w[1] - m[1]), n = [-(w[1] - m[1]) / d, 0, (w[0] - m[0]) / d];
          tri([m[0], Y, m[1]], [w[0], Y, w[1]], [w[0], h, w[1]], n, 0.88); tri([m[0], Y, m[1]], [w[0], h, w[1]], [m[0], h, m[1]], n, 0.88); });
        const [k0, k1, k2, k3] = K.map(([x, z]) => [x, h, z]); tri(k0, k1, k2, [0, 1, 0], 0.7); tri(k0, k2, k3, [0, 1, 0], 0.7);
      }
    }
  }
  buildSigns(spots.sort((a, b) => Math.hypot(...a.a) - Math.hypot(...b.a)), scene);
  const mats = facadeMaterials(); if (city.buildings.some((b) => b.flats)) mats.flats = flatsMaterial();
  mats.roof = new THREE.MeshLambertMaterial({ vertexColors: true, map: photo });
  if (!photo) dress(mats.roof, { detail: 'concrete', size: 4.5, strength: 0.8 });
  mats.plain = dress(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { detail: 'plaster', size: 3, strength: 0.8, bump: 0.6 });
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(dark.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(dark.c, 4));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -30, ...KEEP }));
    m.renderOrder = 31; if (dark.p.length) scene.add(m);
  }
  for (const chunk of chunks.values()) for (const [type, d] of Object.entries(chunk)) {
    if (!d.p.length) continue;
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
  for (let i = 0; i < SHOT * SHOT; i++) { const x = i % SHOT, y = (i / SHOT) | 0, w = 0.72 * Math.min(1, Math.min(x, y, SHOT - 1 - x, SHOT - 1 - y) / 7); for (let k = 0; k < 3; k++) d.data[i * 4 + k] = shot[i * 3 + k] * w + [186, 178, 160][k] * (1 - w); d.data[i * 4 + 3] = 255; }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildTerrain(relief, scene, photo, look) {
  const n = (REACH * 2) / GRID, p = [], idx = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push(i * GRID - REACH, relief.at(i * GRID - REACH, j * GRID - REACH), j * GRID - REACH);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if (Math.max(Math.abs(i * GRID - REACH), Math.abs((i + 1) * GRID - REACH), Math.abs(j * GRID - REACH), Math.abs((j + 1) * GRID - REACH)) < HALF + MARGIN) continue; const o = j * (n + 1) + i; idx.push(o, o + n + 1, o + 1, o + 1, o + n + 1, o + n + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(slopes(p, relief), 3));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, dress(new THREE.MeshLambertMaterial({ color: 0xbab2a0 }), { detail: 'soil', size: 5, bump: 0.5, shore: !!U.tSea.value }));
  mesh.userData.ground = true;  mesh.receiveShadow = true;
  scene.add(mesh);
  const f = new Flat(relief), h = HALF + MARGIN, span = h * 2, uv = [];
  f.tri([-h, -h], [-h, h], [h, -h]); f.tri([h, -h], [-h, h], [h, h]);
  for (let i = 0; i < f.p.length; i += 3) uv.push(f.p[i] / span + 0.5, 0.5 - f.p[i + 2] / span);
  const pg = f.geo();
  pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  scene.add(flat(photo ? 0xffffff : 0xbab2a0, 0, { map: photo, depthWrite: true, polygonOffset: false }, look)(pg));
}

// real mountains up to 30 km away, paler with distance
function buildHorizon(far, base, scene) {
  const A = 180, R = 34, p = [], c = [], haze = [], idx = [], col = new THREE.Color();
  for (let r = 0; r <= R; r++) for (let a = 0; a < A; a++) {
    const d = 950 * (30000 / 950) ** (r / R), t = (a / A) * Math.PI * 2, x = Math.cos(t) * d, z = Math.sin(t) * d;
    const h = far(x, z);
    p.push(x, h - base - (d * d) / 12742000 - (r ? 0 : 60), z);
    col.set(h > 3300 ? 0xf2f5f7 : h > 2300 ? 0x9b9a8c : 0x93a06f);
    haze.push(Math.min(0.86, 0.3 + d / 42000));
    c.push(col.r, col.g, col.b);
    if (r < R) { const o = r * A + a, q = r * A + (a + 1) % A; idx.push(o, q, o + A, q, q + A, o + A); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setAttribute('haze', new THREE.Float32BufferAttribute(haze, 1));
  g.setIndex(idx); g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, hazy(new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }))));
}

// What the map leaves blank: paved yards close to houses, grass farther off.
function yards(city, shot) {
  const S = 1024, span = (HALF + MARGIN) * 2, k = S / span, N = 48, near = new Float32Array(N * N), cell = span / N;
  for (const b of city.buildings) {
    const x = b.ring.reduce((s, p) => s + p[0], 0) / b.ring.length, z = b.ring.reduce((s, p) => s + p[1], 0) / b.ring.length, a = Math.abs(area(b.ring));
    const i = Math.floor((x + span / 2) / cell), j = Math.floor((z + span / 2) / cell);
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) if (i + u >= 0 && j + v >= 0 && i + u < N && j + v < N) near[(j + v) * N + i + u] += a / (25 * cell * cell);      // share of the land under houses
  }
  const dense = (x, z) => near[Math.min(N - 1, Math.max(0, Math.floor((z + span / 2) / cell))) * N + Math.min(N - 1, Math.max(0, Math.floor((x + span / 2) / cell)))];
  const trace = (g, r) => { g.beginPath(); r.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); };
  const sheet = (draw) => texture(canvas(S, S, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, S, S); draw(g); }), false, false);
  const paved = sheet((g) => {
    g.setTransform(k, 0, 0, k, S / 2, S / 2); g.strokeStyle = g.fillStyle = '#fff'; g.lineJoin = 'round';
    for (const b of city.buildings) { g.lineWidth = 3 + Math.min(1, Math.max(0, dense(...b.ring[0]) - 0.12) * 6) * 24; trace(g, b.ring); g.stroke(); g.fill(); }
  });
  const n = noise(256, 14, 4), lawn = sheet((g) => {
    const d = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let green = 0.5;
      if (shot) { const q = (Math.min(SHOT - 1, (y / S) * SHOT | 0) * SHOT + Math.min(SHOT - 1, (x / S) * SHOT | 0)) * 3; green = 0.5 + Math.max(-0.14, Math.min(0.2, (shot[q + 1] - (shot[q] + shot[q + 2]) / 2) / 60)); }
      const v = 128 + (n[(y >> 2) * 256 + (x >> 2)] - 1 + green + 0.06) * 900, i = (y * S + x) * 4;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.max(0, Math.min(255, v)); d.data[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
  });
  return { paved, lawn };
}

function buildGround(city, world, scene, photo) {
  const relief = world.relief;
  const add = (color, order, fill, look = null) => { const f = new Flat(relief); fill(f); if (f.p.length) scene.add(flat(color, order, {}, look)(f.geo())); };
  const asphalt = { detail: 'asphalt', size: 4, gloss: 'wet', bump: 0.55 }, tiles = { detail: 'tiles', size: 3.2, strength: 0.8, gloss: 'wet', bump: 0.5 };
  if (!photo) Object.keys(COLORS).forEach((kind, i) => add(COLORS[kind], 1 + i, (f) => {
    for (const a of city.areas) if (a.kind === kind && !a.sunk) a.line ? f.ribbon(a.line, a.width) : f.ring(a.ring);
  }, kind === 'water' ? { gloss: 'water' } : { detail: SURFACE[kind][0], size: SURFACE[kind][1], bump: 0.5, gloss: /parking|paved/.test(kind) ? 'wet' : null }));
  const foot = city.roads.filter((r) => !r.drive && !r.deck), drive = city.roads.filter((r) => r.drive && !r.deck);
  const small = (r) => /service|track/.test(r.kind);
  if (!photo) add(0xc9c3b6, 20, (f) => foot.forEach((r) => f.ribbon(r.pts, r.width)), tiles);
  if (!photo) add(0xc2bdb2, 21, (f) => drive.forEach((r) => small(r) || f.ribbon(r.pts, r.width + 4.2)), tiles);
  if (!photo) add(0x8b8c8d, 22, (f) => drive.forEach((r) => small(r) && f.ribbon(r.pts, r.width)), asphalt);
  if (!photo) add(0xe2ded3, 22.5, (f) => drive.forEach((r) => small(r) || f.ribbon(r.pts, r.width + 0.5)));      // kerbs
  add(0x74767a, 23, (f) => drive.forEach((r) => small(r) || f.ribbon(r.pts, r.width)), asphalt);
  add(0xf1eee2, 24, (f) => drive.forEach((r) => {
    if (small(r) || r.width < 6.5) return;
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], l = Math.hypot(bx - ax, bz - az);
      const dx = (bx - ax) / l, dz = (bz - az) / l;
      for (let s = r.width; s + 3 < l - r.width; s += 8) {
        if (world.walks.zebras.some((q) => Math.abs(q.x - ax - dx * (s + 1.5)) < 3.6 && Math.abs(q.z - az - dz * (s + 1.5)) < 3.6)) continue;
        const nx = dz * 0.09, nz = -dx * 0.09, a = [ax + dx * s, az + dz * s], b = [a[0] + dx * 3, a[1] + dz * 3];
        const a2 = [a[0] - nx, a[1] - nz], b1 = [b[0] + nx, b[1] + nz];
        f.tri([a[0] + nx, a[1] + nz], a2, b1); f.tri(b1, a2, [b[0] - nx, b[1] - nz]);
      }
    }
  }));
  // zebra crossings: the same ones people use
  add(0xf1eee2, 25, (f) => {
    for (const { x, z, dx, dz, w } of world.walks.zebras) for (let k = -w / 2 + 0.6; k < w / 2 - 0.4; k += 1.1) {
      const at = (s, t) => [x + dx * s + dz * (k + t), z + dz * s - dx * (k + t)];
      f.tri(at(-1.5, 0.5), at(-1.5, 0), at(1.5, 0.5)); f.tri(at(1.5, 0.5), at(-1.5, 0), at(1.5, 0));
    }
  });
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
    new THREE.MeshBasicMaterial({ color: 0xff7a3d, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, ...KEEP }));
  fence.renderOrder = 40;
  scene.add(fence);
}

// walls, fences and hedges: pieces from fences.js
export function buildFences(list, scene) {
  if (!list.length) return;
  const bag = {}, box = (k, p, w, lo, hi) => {      // a stretch of wall between two heights over the ground
    const g = (bag[k] ??= { p: [], n: [] }), l = Math.hypot(p.bx - p.ax, p.bz - p.az) || 1, nx = (-(p.bz - p.az) / l) * w, nz = ((p.bx - p.ax) / l) * w, A = (s, h) => [p.ax + nx * s, p.ya + h, p.az + nz * s], D = (s, h) => [p.bx + nx * s, p.yb + h, p.bz + nz * s];
    const quad = (a, b, c, d, n) => { for (const q of [a, b, c, a, c, d]) { g.p.push(...q); g.n.push(...n); } };
    for (const s of [1, -1]) quad(...(s > 0 ? [A(s, lo), D(s, lo), D(s, hi), A(s, hi)] : [D(s, lo), A(s, lo), A(s, hi), D(s, hi)]), [(nx / w) * s, 0, (nz / w) * s]);
    quad(A(1, hi), D(1, hi), D(-1, hi), A(-1, hi), [0, 1, 0]);
    const e = [(p.bx - p.ax) / l, 0, (p.bz - p.az) / l]; quad(D(1, lo), D(-1, lo), D(-1, hi), D(1, hi), e); quad(A(-1, lo), A(1, lo), A(1, hi), A(-1, hi), e.map((v) => -v));
  };
  let bars = 0;
  for (const p of list) {
    const l = Math.hypot(p.bx - p.ax, p.bz - p.az);
    if (p.kind === 'hedge') box('hedge', p, 0.35, -0.3, p.tall); else if (p.kind === 'guard_rail') { box('steel', p, 0.05, 0.42, p.tall); } else if (p.kind !== 'fence') { box('wall', p, 0.12, -0.5, p.tall - 0.08); box('cap', p, 0.17, p.tall - 0.08, p.tall); }
    else {
      box('steel', p, 0.02, 0.18, 0.24); box('steel', p, 0.02, p.tall - 0.16, p.tall - 0.1);
      const n = bars < 9000 ? Math.max(1, Math.round(l / 0.2)) : 2; bars += n;
      for (let i = 0; i < n; i++) { const at = (i + 0.5) / n, x = p.ax + (p.bx - p.ax) * at, z = p.az + (p.bz - p.az) * at, y = p.ya + (p.yb - p.ya) * at, d = 0.011 / l; box('steel', { ax: x - (p.bx - p.ax) * d, az: z - (p.bz - p.az) * d, bx: x + (p.bx - p.ax) * d, bz: z + (p.bz - p.az) * d, ya: y, yb: y }, 0.011, 0.02, p.tall); }
    }
  }
  const mats = { hedge: dress(new THREE.MeshLambertMaterial({ color: 0x47602f }), { detail: 'grass', size: 1.6, strength: 1.3 }), wall: dress(new THREE.MeshLambertMaterial({ color: 0xc9bda8 }), { detail: 'plaster', size: 3 }), cap: dress(new THREE.MeshLambertMaterial({ color: 0x9c958a }), { detail: 'concrete', size: 2 }), steel: new THREE.MeshLambertMaterial({ color: 0x2f4a3f, side: THREE.DoubleSide }) };
  for (const k in bag) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(bag[k].p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(bag[k].n, 3)); const m = new THREE.Mesh(g, mats[k]); m.castShadow = m.receiveShadow = true; scene.add(m); }
}

function buildTrees(city, world, scene, crowns, kinds) {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // the crown map knows where trees really stand; without it parks are planted at random
  const list = [];
  const signed = city.buildings.flatMap((b) => b.signs || []);      // names stay readable
  const clear = (x, z) => {
    const s = world.street(x, z, 16, (r) => r.drive);
    return !(s && s.d < s.road.width / 2 + 0.6) && !(city.bare || []).some((r) => inRing(x, z, r)) && !world.inside(x, z) && !signed.some((p) => Math.hypot(p.x - x, p.z - z) < 5) && !world.sea.wet(x, z) && world.deck(x, z) === null;
  };
  for (const [x, z, h] of crowns || []) if (list.length < 6000 && clear(x, z)) list.push([x, z, h]);
  if (!list.length) list.push(...city.trees.slice(0, 2500));
  else crowns = list;
  list.push(...(city.giants || []));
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
      if (world.sea.wet(x, z) || world.deck(x, z) !== null) continue;
      list.push([x, z]);
    }
  }
  if (!list.length) return;
  for (const [x, z, h] of list) world.post(x, z, h ? Math.min(0.5, 0.1 + h * 0.025) : 0.25);
  if (kinds?.length) return plant(list, kinds, world, scene, rnd);
  // models did not arrive: trees made by code. Near ones have a crown of several clumps, distant ones a single ball
  const trunk = new THREE.CylinderGeometry(0.13, 0.22, 2.9, 6).translate(0, 1.45, 0);
  const crown = (blobs, detail, twigs) => {
    const p = [], n = [], c = [], v = new THREE.Vector3();
    for (const [x, y, z, r] of blobs) {
      const g = new THREE.IcosahedronGeometry(r, detail).attributes.position;
      for (let i = 0; i < g.count; i++) {
        v.fromBufferAttribute(g, i);
        const w = 1 + 0.13 * Math.sin(v.x * 9.1 + v.y * 5.3 + x * 7) * Math.sin(v.z * 8.3 + v.y * 3.1);
        v.multiplyScalar(w);
        p.push(v.x + x, v.y + y, v.z + z);
        const k = Math.max(0, Math.min(1, (v.y + y - 1.9) / 3.4)), s = 0.5 + 0.62 * k;       // dark inside and below, light on top
        c.push(s, s, s * 0.92);
        v.set(v.x + x * 0.8, v.y + (y - 3.4) * 0.8, v.z + z * 0.8).normalize(); n.push(v.x, v.y, v.z);
      }
    }
    const card = new Array((p.length / 3) * 2).fill(-1), X = new THREE.Vector3(), Z = new THREE.Vector3();
    for (let i = 0; i < twigs; i++) {      // twigs stick out of the crown on all sides
      const [x, y, z, r] = blobs[i % blobs.length], h = 1 - 2 * ((i + 0.5) / twigs), a = i * 2.4, q = Math.sqrt(1 - h * h), w = r * (0.56 + rnd() * 0.25);
      v.set(Math.cos(a) * q, h * 0.9, Math.sin(a) * q); X.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(v).normalize(); Z.crossVectors(v, X).addScaledVector(v, rnd() - 0.5).normalize();
      const cx = x + v.x * r * 0.97, cy = y + v.y * r * 0.97, cz = z + v.z * r * 0.97, s = 0.55 + 0.6 * Math.max(0, Math.min(1, (cy - 1.9) / 3.4)) + rnd() * 0.15;
      for (const [s0, t0] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
        const e = (s0 * 2 - 1) * w, o = (t0 * 2 - 1) * w;
        p.push(cx + X.x * e + Z.x * o, cy + X.y * e + Z.y * o, cz + X.z * e + Z.z * o); n.push(v.x, v.y * 0.8 + 0.2, v.z); c.push(s, s, s * 0.9); card.push(s0, t0);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.setAttribute('card', new THREE.Float32BufferAttribute(card, 2));
    return g;
  };
  const rich = crown([[0, 4.1, 0, 1.25], [0.85, 3.3, 0.25, 0.95], [-0.7, 3.2, 0.6, 1], [0.05, 3.1, -0.85, 1], [-0.45, 3.9, -0.4, 0.95]], 0, 70), plain = crown([[0, 3.6, 0, 1.6]], 0, 14);
  const mt = new THREE.MeshLambertMaterial({ color: 0x6e5a45 }), mc = dress(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { gloss: 'leaf', detail: 'leaves', size: 3.2 });
  const shade = leafShade(), o = new THREE.Object3D(), c = new THREE.Color(), cells = new Map(), S = 120, parts = [];
  for (const t of list) { const k = `${Math.floor(t[0] / S)},${Math.floor(t[1] / S)}`; if (cells.has(k)) cells.get(k).push(t); else cells.set(k, [t]); }
  for (const [key, part] of cells) {          // squares, so that trees behind the camera cost nothing
    const T = new THREE.InstancedMesh(trunk, mt, part.length), K = new THREE.InstancedMesh(rich, mc, part.length), F = new THREE.InstancedMesh(plain, mc, part.length);
    part.forEach(([x, z, h], i) => {
      const s = h ? Math.min(4.2, h / 5.3) : 0.8 + rnd() * 0.8, w = h ? 0.55 * s + 0.6 : s;      // real height; tall trees are slimmer
      o.position.set(x, world.relief.at(x, z), z); o.rotation.y = rnd() * 6; o.scale.set(w, s, w); o.updateMatrix(); K.setMatrixAt(i, o.matrix);
      const t = 0.7 + w * 0.3; o.scale.set(t, s, t); o.updateMatrix(); T.setMatrixAt(i, o.matrix);      // the trunk thickens slower than the crown
      K.setColorAt(i, c.setHSL(0.235 + rnd() * 0.075, 0.36 + rnd() * 0.14, 0.27 + rnd() * 0.11));
    });
    F.instanceMatrix = K.instanceMatrix; F.instanceColor = K.instanceColor;
    K.castShadow = T.castShadow = true; K.customDepthMaterial = shade;
    const [i, j] = key.split(',').map(Number);
    parts.push({ K, F, x: (i + 0.5) * S, z: (j + 0.5) * S });
    scene.add(T, K, F);
  }
  return (x, z, near) => { for (const p of parts) { const d = Math.max(Math.abs(p.x - x), Math.abs(p.z - z)) - S / 2 < near; p.K.visible = d; p.F.visible = !d; } };
}

// street lamps along real streets; at night each lights a pool on the ground
function buildLamps(city, world, scene) {
  const spots = [];
  for (const r of city.roads) {
    if (!r.drive || /service|track/.test(r.kind)) continue;
    let rest = 14, side = 1;
    for (let i = 1; i < r.pts.length && spots.length < 700; i++) {
      const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l;
      for (; rest < l; rest += 28) {
        const o = r.width / 2 + 0.7, x = ax + dx * rest + dz * o * side, z = az + dz * rest - dx * o * side;
        side = -side;
        const s = world.street(x, z, 14, (q) => q.drive);
        if (Math.abs(x) > HALF || Math.abs(z) > HALF || world.inside(x, z) || (s && s.d < s.road.width / 2 + 0.3)) continue;
        const up = r.deck ? world.deck(x, z) : null;
        if (up === null && world.sea.wet(x, z)) continue;
        spots.push([x, z, Math.atan2(dz * side, -dx * side), up]);
      }
      rest -= l;
    }
  }
  if (!spots.length) return;
  const n = spots.length, pole = new THREE.CylinderGeometry(0.05, 0.09, 6.4, 6).translate(0, 3.2, 0), arm = new THREE.BoxGeometry(1.7, 0.07, 0.07).translate(0.8, 6.4, 0), head = new THREE.BoxGeometry(0.62, 0.1, 0.24).translate(1.6, 6.36, 0);
  const metal = new THREE.MeshLambertMaterial({ color: 0x6f767a }), bulb = new THREE.MeshBasicMaterial({ color: 0xffe2ae, toneMapped: false });
  const spot = blot(128, [254, 192, 112], [[0, 0.95], [0.4, 0.42], [1, 0]]);
  const pool = new THREE.MeshBasicMaterial({ map: spot, transparent: true, ...KEEP, blendDst: THREE.OneFactor, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -60, fog: false, toneMapped: false });
  const o = new THREE.Object3D(), v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), at = world.relief;
  const M = [[pole, metal], [arm, metal], [head, bulb], [new THREE.PlaneGeometry(17, 17).rotateX(-Math.PI / 2), pool]].map(([g, m]) => { const q = new THREE.InstancedMesh(g, m, n); q.frustumCulled = false; scene.add(q); return q; });
  spots.forEach(([x, z, yaw, up], i) => {
    const y = up ?? at.at(x, z);
    o.position.set(x, y, z); o.rotation.set(0, yaw, 0); o.updateMatrix(); world.post(x, z, 0.1, up);
    for (let k = 0; k < 3; k++) M[k].setMatrixAt(i, o.matrix);
    v.set(at.at(x - 5, z) - at.at(x + 5, z), 10, at.at(x, z - 5) - at.at(x, z + 5)).normalize();
    if (up !== null) v.set(0, 1, 0);
    const px = x + Math.cos(yaw) * 2.2, pz = z - Math.sin(yaw) * 2.2;
    o.position.set(px, (up ?? at.at(px, pz)) + 0.06, pz); o.quaternion.setFromUnitVectors(Y, v); o.updateMatrix(); M[3].setMatrixAt(i, o.matrix);
  });
  M[3].renderOrder = 32;
  scene.userData.lamps = { pools: M[3], bulb };
}

// ------------------------------------------------------------------ rivers and bridges
// collects flat pieces: four corners, a normal, a colour
class Bits {
  constructor() { this.p = []; this.n = []; this.c = []; }
  quad(a, b, c, d, n, k) { for (const q of [a, b, c, a, c, d]) { this.p.push(...q); this.n.push(...n); this.c.push(...k); } }
  // a beam from a to b: w wide, h high, standing on the line
  beam(a, b, w, h, k, ends = false) {
    const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l, o = w / 2;
    const at = (q, s, y) => [q[0] + nx * o * s, q[1] + y, q[2] + nz * o * s];
    this.quad(at(a, 1, 0), at(b, 1, 0), at(b, 1, h), at(a, 1, h), [nx, 0, nz], k); this.quad(at(b, -1, 0), at(a, -1, 0), at(a, -1, h), at(b, -1, h), [-nx, 0, -nz], k);
    this.quad(at(a, 1, h), at(b, 1, h), at(b, -1, h), at(a, -1, h), [0, 1, 0], k); this.quad(at(a, -1, 0), at(b, -1, 0), at(b, 1, 0), at(a, 1, 0), [0, -1, 0], k);
    if (ends) { this.quad(at(a, -1, 0), at(a, 1, 0), at(a, 1, h), at(a, -1, h), [-dx / l, 0, -dz / l], k); this.quad(at(b, 1, 0), at(b, -1, 0), at(b, -1, h), at(b, 1, h), [dx / l, 0, dz / l], k); }
  }
  geo() {
    const g = new THREE.BufferGeometry();
    for (const [k, v] of [['position', this.p], ['normal', this.n], ['color', this.c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3));
    return g;
  }
}
const solid = (bits, scene, look, cast = true) => {
  if (!bits.p.length) return;
  const m = new THREE.Mesh(bits.geo(), dress(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), look));
  m.castShadow = cast; m.receiveShadow = true; scene.add(m);
};

function buildWater(city, world, scene) {
  const { sea, relief } = world, p = [], L = (i, j) => [i * GRID - REACH, sea.level.h[j * ((REACH * 2) / GRID + 1) + i], j * GRID - REACH];
  for (const [i, j] of sea.cells) for (const q of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]]) p.push(...L(i + q[0], j + q[1]));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(slopes(p, sea.level), 3));
  const m = new THREE.Mesh(g, dress(new THREE.MeshLambertMaterial({ color: 0x3c6f70 }), { gloss: 'water' }));      // the sheet lies below the land and shows where the land is open
  m.receiveShadow = true; m.userData.ground = true; scene.add(m);
  // banks: a stone edge in town, a slope of earth elsewhere
  const bank = new Bits(), stone = [0.42, 0.4, 0.36], earth = [0.3, 0.26, 0.17];
  for (const { a, b, n } of sea.shores()) {
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, town = world.street(mx, mz, 30), k = town ? stone : earth, dark = k.map((v) => v * 0.7);
    const at = (q, o, y) => [q[0] + n[0] * o, y, q[1] + n[1] * o], ha = relief.at(...a), hb = relief.at(...b), la = sea.level.at(...a), lb = sea.level.at(...b);
    const out = town ? 0.5 : 0.9, up = town ? 0.1 : 0.03, run = (town ? 0.25 : 0.9) * Math.min(3, Math.max(ha - la, hb - lb) + 0.5);
    bank.quad(at(a, out, ha + up), at(b, out, hb + up), at(b, -0.3, hb + up), at(a, -0.3, ha + up), [0, 1, 0], k);
    bank.quad(at(a, out, ha - 0.3), at(b, out, hb - 0.3), at(b, out, hb + up), at(a, out, ha + up), [n[0], 0, n[1]], k);
    bank.quad(at(a, -0.3, ha + up), at(b, -0.3, hb + up), at(b, -0.3 - run, lb - 0.5), at(a, -0.3 - run, la - 0.5), [-n[0] * 0.8, 0.6, -n[1] * 0.8], dark);
  }
  solid(bank, scene, { detail: 'soil', size: 3, strength: 0.9 }, false);
}

function buildDecks(world, scene) {
  if (!world.decks.length) return;
  const road = new Bits(), walk = new Bits(), paint = new Bits(), body = new Bits(), one = [1, 1, 1], up = [0, 1, 0], stone = [0.5, 0.49, 0.46], rail = [0.55, 0.6, 0.62];
  for (const d of world.decks) {
    const w = d.way, drive = d.road.drive, half = d.half, inner = drive ? d.width / 2 : 0, thick = d.length > 20 ? 0.9 : 0.4;
    // sideways direction at every point, so that neighbouring pieces meet
    const side = w.map((q, i) => { const a = w[Math.max(0, i - 1)].p, b = w[Math.min(w.length - 1, i + 1)].p, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
    const at = (i, o, y = 0) => [w[i].p[0] + side[i][0] * o, w[i].h + y - d.sink, w[i].p[1] + side[i][1] * o];
    let pier = 12, dash = 0;
    for (let i = 1; i < w.length; i++) {
      const j = i - 1, l = w[i].s - w[j].s, hard = w[j].solid || w[i].solid, lift = Math.max(w[j].h - w[j].g, w[i].h - w[i].g), strip = (bag, a, b, y = 0) => bag.quad(at(j, a, y), at(i, a, y), at(i, b, y), at(j, b, y), up, one);
      if (drive) {
        strip(road, -inner, inner);
        for (const s of [1, -1]) { strip(walk, s * (inner + 0.25), s * half, d.beside.length ? -0.035 : 0); strip(paint, s * inner, s * (inner + 0.25), 0.01); }
        if (inner > 3.2 && (dash = (dash + 1) % 2)) strip(paint, -0.09, 0.09, 0.015);
      } else strip(walk, -half, half);
      for (const s of [1, -1]) {
        if (w[i].open[s > 0 ? 0 : 1]) continue;
        const o = s * half, n = [side[i][0] * s, 0, side[i][1] * s], low = (k) => (hard ? w[k].g - w[k].h - 0.5 : -thick);
        body.quad(at(j, o, low(j)), at(i, o, low(i)), at(i, o, 0.12), at(j, o, 0.12), n, stone);
        body.quad(at(j, o, 0.12), at(i, o, 0.12), at(i, o - s * 0.25, 0.12), at(j, o - s * 0.25, 0.12), up, stone);
        if (hard && lift < 0.8) continue;
        const q = o - s * 0.12;
        body.beam(at(j, q, 0.98), at(i, q, 0.98), 0.09, 0.09, rail); body.beam(at(j, q, 0.55), at(i, q, 0.55), 0.045, 0.045, rail);
        for (let k = Math.ceil(l / 2.1), e = 0; e < k; e++) { const t = e / k, A = at(j, q, 0.1), B = at(i, q, 0.1), c = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]; body.beam([c[0] - 0.03, c[1], c[2]], [c[0] + 0.03, c[1], c[2]], 0.06, 0.9, rail); }
      }
      if (hard) { if (w[j].solid !== w[i].solid) { const k = w[j].solid ? i : j; body.quad(at(k, -half, w[k].g - w[k].h - 0.5), at(k, half, w[k].g - w[k].h - 0.5), at(k, half, -0.05), at(k, -half, -0.05), [(w[i].p[0] - w[j].p[0]) / l, 0, (w[i].p[1] - w[j].p[1]) / l], stone); } continue; }
      body.quad(at(j, half, -thick), at(i, half, -thick), at(i, -half, -thick), at(j, -half, -thick), [0, -1, 0], stone);
      // piers stand in the water or beside the streets below
      if ((pier += l) < 24 || i > w.length - 4) continue;
      const wet = world.sea.wet(...w[i].p), foot = wet ? world.sea.level.at(...w[i].p) - 1 : w[i].g - 0.5, below = world.street(...w[i].p, 20, (r) => !r.deck);
      if (w[i].h - foot < 3 || (below && below.d < below.road.width / 2 + 1.2)) continue;
      pier = 0;
      const a = at(i, half * 0.8), b = at(i, -half * 0.8); a[1] = b[1] = foot; body.beam(a, b, 1.2, w[i].h - thick - foot, stone, true);
      const c = at(i, half * 0.98, -thick - 0.6), e = at(i, -half * 0.98, -thick - 0.6); body.beam(c, e, 1.8, 0.6, stone, true);
    }
  }
  const sheet = (bits, color, look) => { if (!bits.p.length) return; const m = new THREE.Mesh(bits.geo(), dress(new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }), look)); m.receiveShadow = true; m.userData.ground = true; scene.add(m); };
  sheet(road, 0x74767a, { detail: 'asphalt', size: 4, gloss: 'wet', bump: 0.55 }); sheet(walk, 0xc2bdb2, { detail: 'tiles', size: 3.2, strength: 0.8, gloss: 'wet', bump: 0.5 }); sheet(paint, 0xe9e5da, {});
  solid(body, scene, { detail: 'concrete', size: 3, strength: 0.9, bump: 0.6 });
}

export function buildCity(city, world, scene, { far = null, photo = null, sat = null, trees = null } = {}) {
  const sea = world.sea; let map = null;
  U.tSea.value = null;
  if (sea.any) { const t = U.tSea.value = new THREE.DataTexture(sea.mask, 2000, 2000, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; }
  if (photo) { map = new THREE.CanvasTexture(photo); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; }
  buildTerrain(world.relief, scene, map || (sat?.shot ? groundTint(sat.shot) : null), map ? null : { detail: 'asphalt', size: 5, bump: 0.5, gloss: 'wet', yard: { ...yards(city, sat?.shot), span: (HALF + MARGIN) * 2 } });
  if (far) buildHorizon(far, world.relief.base, scene);
  buildGround(city, world, scene, map);
  if (sea.any) buildWater(city, world, scene);
  buildDecks(world, scene);
  buildLamps(city, world, scene);
  buildHouses(city, world, scene, map, sat?.shot);
  scene.userData.trees = buildTrees(city, world, scene, sat?.trees, trees);
}

// ------------------------------------------------------------------ cars
const PAINT = [0x0d4fd6, 0xd62828, 0xf4f4f2, 0x1d3557, 0x2a9d8f, 0xf2b705, 0x30343b, 0xa8b0b8, 0x7b2cbf];
export class Cars {
  constructor(n, scene) {
    this.kinds = [true, false].map((fine) => ({ n: 0, parts: carParts(fine).map(({ geo, mat, tint, wheel, shadow = false }) => {
      const mesh = new THREE.InstancedMesh(geo, mat, wheel ? n * 4 : n);
      mesh.frustumCulled = false; mesh.castShadow = shadow;
      if (tint) mesh.setColorAt(0, C(0xffffff));
      let hurt = null, wear = null;
      if (!wheel) { hurt = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); wear = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); geo.setAttribute('hurt', hurt); geo.setAttribute('wear', wear); }
      scene.add(mesh);
      return { mesh, tint, wheel, hurt, wear };
    }) }));
    scene.userData.air = (t) => { for (const { parts } of this.kinds) for (const { mesh: { material: m } } of parts) if (m.isMeshStandardMaterial) m.envMap = t; };
    this.under = contact(n); scene.add(this.under);
    this.fire = fire(scene); this.burn = 0;
    this.paint = Array.from({ length: n }, (_, i) => C(PAINT[i % PAINT.length]));
    this.m = new THREE.Matrix4(); this.w = new THREE.Matrix4(); this.e = new THREE.Euler(); this.none = new THREE.Matrix4().makeScale(0, 0, 0);
  }
  // only cars that can be seen are drawn: call begin, then set for each, then flush
  begin(camera) { for (const k of this.kinds) k.n = 0; this.dark = 0; this.eye = camera.position; this.dir = camera.getWorldDirection(this.dir || new THREE.Vector3()); }
  set(i, c, world) {
    const ex = c.x - this.eye.x, ez = c.z - this.eye.z, d = Math.hypot(ex, ez);
    if (d > 420 || (d > 30 && ex * this.dir.x + ez * this.dir.z < 0)) return;
    // stand on the slope: heights under the bumpers and under the doors
    const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), air = c.vy ? 1e9 : 0, at = (f, l) => (air ? c.y : Math.max(c.y - 0.8, Math.min(c.y + 0.8, world.floor(c.x + sn * f + cs * l, c.z + cs * f - sn * l, c.y))));
    const f = at(1.35, 0), b = at(-1.35, 0), kind = this.kinds[d < 32 ? 0 : 1], k = kind.n++, { parts } = kind;
    this.e.set(Math.atan2(b - f, 2.7), c.yaw, Math.atan2(at(0, 0.8) - at(0, -0.8), 1.6), 'YXZ');
    this.m.makeRotationFromEuler(this.e).setPosition(c.x, (f + b) / 2, c.z);
    this.under.setMatrixAt(this.dark++, this.w.makeScale(2.5, 1, 5.3).setPosition(0, 0.03, 0).premultiply(this.m));
    const D = c.dmg, lost = D ? D.wheels.map((w) => !w) : null;
    if (lost) { const r = (lost[2] + lost[3] - lost[0] - lost[1]) * -0.045, q = (lost[1] + lost[3] - lost[0] - lost[2]) * 0.07; if (r || q || lost.some(Boolean)) this.m.multiply(this.w.makeRotationFromEuler(this.e.set(r, 0, q))).multiply(this.w.makeTranslation(0, -0.05 * lost.filter(Boolean).length, 0)); }      // leans on the lost wheel
    for (const p of parts) if (!p.wheel) { if (D) { p.hurt.setXYZW(k, D.front, D.back, D.right, D.left); p.wear.setXY(k, D.wreck ? 1 : 0, D.hp <= 0 || D.front > 0.8 ? 1 : 0); } else { p.hurt.setXYZW(k, 0, 0, 0, 0); p.wear.setXY(k, 0, 0); } p.mesh.setMatrixAt(k, this.m); if (p.tint) p.mesh.setColorAt(k, this.paint[i]); }
    if (i === this.mine) { this.fire.visible = this.burn > 0; if (this.burn > 0) { const s = 0.5 + Math.random() * 0.7; this.fire.matrix.copy(this.m).multiply(this.w.makeScale(1, 1, s * Math.min(1, this.burn * 4)).setPosition(0, 0, -2.06)); } }
    let q = k * 4, wi = 0;
    for (const z of [Car.axle, -Car.axle]) for (const x of [Car.track, -Car.track]) {
      this.w.makeRotationFromEuler(this.e.set(x > 0 ? c.spin : -c.spin, (z > 0 ? -c.steer * 0.5 : 0) + (x > 0 ? 0 : Math.PI), 0, 'YXZ')).setPosition(x, Car.wheel, z).premultiply(this.m);
      for (const p of parts) if (p.wheel) p.mesh.setMatrixAt(q, lost?.[wi] ? this.none : this.w);
      q++; wi++;
    }
  }
  flush() { this.under.count = this.dark; this.under.instanceMatrix.needsUpdate = true; for (const { n, parts } of this.kinds) for (const { mesh, tint, wheel, hurt, wear } of parts) { if (hurt) hurt.needsUpdate = wear.needsUpdate = true; mesh.count = n * (wheel ? 4 : 1); mesh.instanceMatrix.needsUpdate = true; if (tint) mesh.instanceColor.needsUpdate = true; } }
}

// ------------------------------------------------------------------ stage
const LEVELS = [
  { ratio: 2, shadow: 2048, near: 100, samples: 4, ao: true, mirror: 0.5, rays: true, blur: true },
  { ratio: 1.6, shadow: 2048, near: 60, samples: 4, ao: true, mirror: 0.36, rays: true, blur: true },
  { ratio: 1.3, shadow: 1024, near: 30, samples: 2, ao: false, mirror: 0.28, rays: true, blur: true },
  { ratio: 1, shadow: 1024, near: 0, samples: 0, ao: false, mirror: 0, rays: false, blur: false },
];
// What shiny things see around them: the real sky, dark ground and a line of roofs.
function makeAir(renderer, sky) {
  const world = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), sky);
  const ground = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false }), roofs = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false });
  dome.frustumCulled = false; world.add(dome, new THREE.Mesh(new THREE.CircleGeometry(90, 32).rotateX(-Math.PI / 2).translate(0, -1, 0), ground));
  for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283, h = 5 + ((i * 37) % 11); world.add(new THREE.Mesh(new THREE.BoxGeometry(13 + (i * 5) % 7, h, 2).translate(0, h / 2 - 1, -55).rotateY(a), roofs)); }
  let last = null;
  return (m) => {
    ground.color.setRGB(...m.ground.map((v, i) => 0.09 * v * (m.fill + m.power * 0.4 * m.sun[i]) )); roofs.color.copy(U.uHorL.value).multiplyScalar(0.22);
    const t = pm.fromScene(world, 0, 0.1, 200); last?.dispose(); last = t;
    return t.texture;
  };
}
export function makeStage(view) {
  const renderer = new THREE.WebGLRenderer({ canvas: view, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const post = new Camera2(renderer);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xffffff, 120, 1900);
  const sky = makeSky(scene), env = makeAir(renderer, sky.material);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 34000);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1), sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 1, far: 480 });
  sun.shadow.bias = -0.00012; sun.shadow.normalBias = 0.04; 
  // headlights of the player's car
  const beam = new THREE.SpotLight(0xfff0cf, 0, 55, 0.55, 0.7, 1.1);
  beam.visible = false;
  scene.add(hemi, sun, sun.target, beam, beam.target);
  const quality = new Quality(LEVELS.length), dir = new THREE.Vector3(0, 1, 0);
  const resize = () => {
    const w = window.innerWidth, h = window.innerHeight, q = LEVELS[quality.level];
    renderer.setPixelRatio(Math.min(q.ratio, window.devicePixelRatio || 1)); renderer.setSize(w, h, false);
    if (sun.shadow.mapSize.x !== q.shadow) { sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    post.size(q);
    camera.aspect = w / h; camera.fov = w < h ? 74 : 60; camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize); resize();

  // the hour: where the sun stands decides every colour
  const srgb = (c, v) => c.setRGB(v[0], v[1], v[2], THREE.SRGBColorSpace);
  const hour = ({ alt, az }) => {
    const m = moodAt(alt), up = (a, b) => dir.set(Math.sin(b * Math.PI / 180) * Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180), -Math.cos(b * Math.PI / 180) * Math.cos(a * Math.PI / 180));
    if (alt > -3) U.uSunDir.value.copy(up(alt, az)); else U.uSunDir.value.copy(up(38, 160));       // later the moon takes over
    up(alt > -3 ? Math.max(11, alt) : 38, alt > -3 ? az : 160);
    U.uTop.value.setRGB(...m.top); U.uHor.value.setRGB(...m.hor); U.uSunCol.value.setRGB(...m.sun).multiplyScalar(alt > -3 ? 1 : 0.45);
    U.uGlow.value = m.glow; U.uStars.value = m.stars;
    U.uTopL.value.setRGB(...unfilm(m.top)); U.uHorL.value.setRGB(...unfilm(m.hor)); scene.fog.color.copy(U.uHorL.value);
    mist = m.mist;
    srgb(hemi.color, m.sky); srgb(hemi.groundColor, m.ground); srgb(sun.color, m.sun);
    scene.userData.air?.(env(m));
    hemi.intensity = m.fill; sun.intensity = m.power;
    beam.intensity = m.glow * 170; beam.visible = m.glow > 0.3;
    document.querySelector('#hud').classList.toggle('dark', m.glow > 0.6);
    const l = scene.userData.lamps, signs = scene.userData.signs;
    if (signs) signs.emissiveIntensity = m.glow * 0.85;
    if (l) { l.pools.visible = m.glow > 0.05; l.pools.material.opacity = m.glow * 0.6; l.bulb.color.setHex(m.glow > 0.3 ? 0xffd08a : 0x9aa0a2); if (m.glow > 0.3) l.bulb.color.multiplyScalar(9); }
  };
  // the shadow window follows the player in whole steps, otherwise shadow edges crawl
  let cell = '';
  const light = (x, y, z, car, dt) => {
    U.uTime.value += dt;
    const k = `${Math.round(x / 8)},${Math.round(z / 8)},${quality.level}`;
    if (k !== cell) { cell = k; scene.userData.trees?.(x, z, LEVELS[quality.level].near); }
    if (beam.visible) {
      const sn = car ? Math.sin(car.yaw) : 0, cs = car ? Math.cos(car.yaw) : 0;
      beam.intensity = car && !(car.dmg && (car.dmg.hp <= 0 || car.dmg.front > 0.8)) ? U.uGlow.value * 170 : 0;
      beam.position.set(x + sn * 1.9, y + 0.85, z + cs * 1.9); beam.target.position.set(x + sn * 16, y - 0.4, z + cs * 16);
    }
    x = Math.round(x / 4) * 4; z = Math.round(z / 4) * 4; y = Math.round(y / 4) * 4;
    sun.target.position.set(x, y, z); sun.position.set(x, y, z).addScaledVector(dir, 235);
  };
  let mist = 0;
  const road = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const shoot = (x, z, H, speed, cars = [], mine = false) => {
    road.set(x, H(x, z) + 0.06, z); up.set(H(x - 5, z) - H(x + 5, z), 10, H(x, z - 5) - H(x, z + 5)).normalize();
    post.cars.forEach((c, i) => { const q = cars[i]; if (q) { c.at.set(q.x, H(q.x, q.z) + 0.6, q.z, 7); c.move.set(q.x - (q.ox ?? q.x), 0, q.z - (q.oz ?? q.z)); } else c.at.w = 0; });
    for (const q of cars) { q.ox = q.x; q.oz = q.z; }
    post.render(scene, camera, { mist: mist * (1 + 0.5 * U.uWet.value), at: road, up, mine, blur: Math.min(1, Math.max(0, speed - 4) / 10) });
  };
  const watch = (dt) => { if (quality.frame(dt)) resize(); };
  return { renderer, scene, camera, light, watch, hour, sunAt, quality, shoot };
}
