// A small box of bricks for buildings made by hand: shapes go in with their place, and come out as one mesh per material.
import * as THREE from '../vendor/three.module.min.js';

export const C = (h) => new THREE.Color(h);
const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), nm = new THREE.Matrix3();

export class Kit {
  constructor(mats) { this.mats = mats; this.bags = {}; this.own(null, 0); }
  // from here on shapes stand in this place's axes, at this height
  own(f, y) { this.base = new THREE.Matrix4().makeTranslation(0, y, 0); if (f) this.base.set(f.zz, 0, f.zx, f.ox, 0, 1, 0, y, -f.zx, 0, f.zz, f.oz, 0, 0, 0, 1); return this; }
  add(mat, geo, colour = 0xffffff, x = 0, y = 0, z = 0, ry = 0, rz = 0) {
    const b = (this.bags[mat] ||= { p: [], n: [], u: [], c: [] }), g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, V = g.attributes.uv, c = C(colour);
    m4.makeRotationFromEuler(new THREE.Euler(0, ry, rz, 'YXZ')).setPosition(x, y, z).premultiply(this.base); nm.setFromMatrix4(m4);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m4); b.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(nm); b.n.push(v.x, v.y, v.z);
      b.u.push(V ? V.getX(i) : 0, V ? V.getY(i) : 0); b.c.push(c.r, c.g, c.b);
    }
    geo.dispose(); return this;
  }
  // y is the bottom of the box, x and z its middle
  box(mat, w, h, d, c, x, y, z, ry = 0, rz = 0) { return this.add(mat, new THREE.BoxGeometry(w, h, d), c, x, y + h / 2, z, ry, rz); }
  // a flat outline [[x, y]...] with holes, its front face at z
  cut(mat, outline, holes, depth, c, x = 0, y = 0, z = 0, ry = 0) {
    const s = new THREE.Shape(outline.map((p) => new THREE.Vector2(...p)));
    for (const h of holes) s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(...p))));
    return this.add(mat, depth ? new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -depth) : new THREE.ShapeGeometry(s, 1), c, x, y, z, ry);
  }
  turn(mat, profile, n, c, x, y, z, ry = 0) { return this.add(mat, new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(Math.max(0.001, r), h)), n), c, x, y, z, ry); }
  meshes(shadow = true) {
    const g = new THREE.Group();
    for (const [name, b] of Object.entries(this.bags)) {
      const q = new THREE.BufferGeometry();
      q.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      q.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); q.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      const m = new THREE.Mesh(q, this.mats[name]); m.castShadow = m.receiveShadow = shadow; g.add(m);
    }
    this.bags = {}; return g;
  }
}
// arches: from the left foot over the top to the right foot
export const round = (w, spring, n = 12, flat = 1, x = 0) => [[x - w / 2, 0], ...Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (1 - i / n); return [x + Math.cos(a) * w / 2, spring + Math.sin(a) * (w / 2) * flat]; }), [x + w / 2, 0]];
// the pointed arch of the East: full shoulders, a keel at the top
export const keel = (w, spring, rise, n = 6, x = 0) => {
  const half = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [-(w / 2) * Math.cos(t * Math.PI / 2) ** 0.82, spring + rise * (0.86 * Math.sin(t * Math.PI / 2) + 0.14 * t * t)]; });
  return [[-w / 2, 0], ...half, ...half.slice(0, -1).reverse().map(([a, b]) => [-a, b]), [w / 2, 0]].filter((p, i, l) => !i || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 1e-4).map(([a, b]) => [a + x, b]);
};
export const lift = (shape, y) => shape.map(([a, b]) => [a, b + y]);
// what is between two outlines of the same number of points, as a ring
export const band = (outer, inner) => [...outer, ...inner.slice().reverse()];
