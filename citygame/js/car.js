// The car: a smooth shell stretched over cross-sections, clear coat over the
// paint, real glass, lights, trim and wheels. An invented model, no real brand.
import * as THREE from '../vendor/three.module.min.js';
import { dress, canvas, texture } from './look.js';

export const Car = { axle: 1.24, track: 0.775, wheel: 0.345 };
const ARCH = 0.39;

// smooth curve through [z, value] points
const curve = (k) => (z) => {
  let i = 0; while (i < k.length - 2 && z > k[i + 1][0]) i++;
  const p = (j) => k[Math.max(0, Math.min(k.length - 1, j))], [z1, a] = p(i), [z2, b] = p(i + 1), t = Math.max(0, Math.min(1, (z - z1) / (z2 - z1)));
  const s1 = (b - p(i - 1)[1]) / (z2 - p(i - 1)[0] || 1), s2 = (p(i + 2)[1] - a) / (p(i + 2)[0] - z1 || 1), d = z2 - z1, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * s1 * d + (3 * t2 - 2 * t3) * b + (t3 - t2) * s2 * d;
};
// smooth line through points [x, y], n steps between each two
const line = (p, n) => p.slice(0, -1).flatMap((_, i) => Array.from({ length: n }, (_, k) => {
  const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], t = k / n;
  return [0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3));
})).concat([p[p.length - 1]]);

// shell over half sections: half(z) gives points from the lower edge over the side to the middle of the top
function loft(zs, half, bend = (x, z) => z) {
  const rows = zs.map((z) => { const h = half(z), all = [...h, ...h.slice(0, -1).reverse().map(([x, y]) => [-x, y])]; return all.map(([x, y]) => new THREE.Vector3(x, y, bend(x, z))); });
  const n = rows[0].length, p = [], idx = [];
  for (const r of rows) for (const q of r) p.push(q.x, q.y, q.z);
  for (let i = 1; i < rows.length; i++) for (let j = 0; j < n - 1; j++) { const a = (i - 1) * n + j, b = i * n + j; idx.push(a, a + 1, b + 1, a, b + 1, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const merge = (list) => {
  const g = new THREE.BufferGeometry(), l = list.map((q) => (q.index ? q.toNonIndexed() : q));
  for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.Float32BufferAttribute(l.flatMap((q) => [...q.attributes[k].array]), 3));
  return g;
};
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), both = (f) => [f(1), f(-1)];
const blob = (w, h, d, x, y, z, rx = 0, ry = 0) => new THREE.SphereGeometry(1, 16, 10).scale(w, h, d).rotateX(rx).rotateY(ry).translate(x, y, z);
const tube = (r, l, x, y, z, n = 14) => new THREE.CylinderGeometry(r, r, l, n, 1, true).rotateX(Math.PI / 2).translate(x, y, z);

// painted for every pixel, so the edges are clean. c: place on the car; win: glass; emit: own light
const WINDOWS = `
  { vec3 n = normalize(vSide); vec4 c = vCab; float e = 0.005, ax = abs(c.x);
    float side = smoothstep(0.0, e, c.y - 0.905) * smoothstep(0.0, e, c.w - 0.05) * smoothstep(0.0, e, abs(c.z + 0.34) - 0.014) * smoothstep(0.0, e, c.z + 1.02) * smoothstep(0.0, e, 0.66 - c.z);
    float ends = smoothstep(0.0, e, c.y - 0.9) * smoothstep(0.0, e, c.w < -0.02 ? 0.0 : 0.66 - 0.36 * max(0.0, c.y - 0.9) - ax) * max(smoothstep(0.0, e, c.z - 0.3), smoothstep(0.0, e, -0.62 - c.z) * smoothstep(0.0, e, c.z + 1.42));
    win = clamp(abs(n.x) > 0.6 ? side : ends, 0.0, 1.0);
    // vents behind the rear window
    if (c.z < -1.46 && c.z > -1.74 && ax < 0.4) { float s = abs(fract((c.z + 1.74) / 0.056) - 0.5); diffuseColor.rgb = mix(vec3(0.005), diffuseColor.rgb, smoothstep(0.24, 0.3, s)); } }`;
const PANELS = `
  { vec4 c = vCab; float ax = abs(c.x), e = 0.005, d = 1.0;
    if (ax > 0.7 && c.y > 0.3) { d = min(abs(c.z - 0.66 - 0.05 * (c.y - 0.5)), abs(c.z + 0.56)); if (c.z > 0.66 || c.z < -0.56) d = max(d, 0.0); if (c.z > -0.56 && c.z < 0.66) d = min(d, abs(c.y - 0.31)); }
    if (c.z > 0.98 && ax < 0.62) d = min(d, abs(ax - 0.5 - 0.06 * (c.z - 1.0) + 0.12 * smoothstep(1.5, 2.0, c.z)));
    if (c.z < -1.66) d = min(d, abs(c.y - 0.6) + (ax > 0.4 ? 0.0 : 0.02));
    if (c.z > 1.7) d = min(d, abs(c.y - 0.53 - 0.03 * ax));
    diffuseColor.rgb *= mix(0.12, 1.0, smoothstep(0.003, 0.008, d));
    // tail lamps: dark red glass, a bright line inside, a thin strip between them
    if (c.z < -1.7) {
      float t = clamp((ax - 0.36) / 0.46, 0.0, 1.0), h = 0.016 + 0.03 * smoothstep(0.0, 0.8, t), y = c.y - 0.715 - 0.018 * t, lamp = smoothstep(0.0, e, h - abs(y)) * smoothstep(0.0, e, ax - 0.36) * smoothstep(0.0, e, 0.84 - ax);
      float strip = smoothstep(0.0, e, 0.009 - abs(c.y - 0.715)) * step(ax, 0.37);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.002, 0.002), max(lamp, strip)); win = max(lamp, strip);
      emit = vec3(1.0, 0.035, 0.02) * (lamp * (0.35 + 5.5 * smoothstep(0.011, 0.005, abs(abs(y) - h * 0.45))) + strip * 2.2);
      if (c.y < 0.415) diffuseColor.rgb = vec3(0.008);
      if (ax > 0.5 && ax < 0.78 && abs(c.y - 0.475) < 0.012) { diffuseColor.rgb = vec3(0.2, 0.004, 0.004); }
    }
    // air intakes in the front bumper
    if (c.z > 1.7) {
      vec2 m = abs(vec2(c.x, c.y - 0.3)) - vec2(0.33 - 0.5 * (0.3 - c.y), 0.036), o = abs(vec2(ax - 0.57, c.y - 0.315)) - vec2(0.1 - 0.25 * (c.y - 0.315), 0.052);
      float k = min(length(max(m, 0.0)) + min(max(m.x, m.y), 0.0), length(max(o, 0.0)) + min(max(o.x, o.y), 0.0)) - 0.012, s = abs(fract(c.y / 0.024) - 0.5);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.03), vec3(0.005 + 0.03 * smoothstep(0.34, 0.4, s)), smoothstep(-0.006, -0.011, k)), smoothstep(0.003, -0.002, k));
      // day lights: a thin bright line above the side intakes
      float l = smoothstep(0.0, e, 0.006 - abs(c.y - 0.392 - 0.06 * (ax - 0.5))) * smoothstep(0.0, e, 0.1 - abs(ax - 0.58)); win = max(win, l); emit = mix(emit, vec3(2.6, 2.5, 2.3), l);
      diffuseColor.rgb = mix(vec3(0.012), diffuseColor.rgb, smoothstep(0.222, 0.228, c.y)); } }`;

// Dents: the body gives way where it was struck, the bonnet folds, glass cracks, a burnt car is black.
// hurt: front, back, right, left; wear: soot, lamps out
const CRUMPLE = `attribute vec4 hurt; attribute vec2 wear; varying vec2 vWear; varying float vHurt, vDent;
  float crease(vec3 p) { return sin(p.x * 7.3 + p.z * 4.1) * sin(p.y * 9.7 + p.x * 3.3) * 0.5 + sin(p.z * 13.0 + p.x * 11.0) * 0.3 + sin(p.y * 17.0 + p.z * 5.0) * 0.2; }
  vec3 crumple(vec3 p) {
    float f = smoothstep(0.5, 2.1, p.z) * hurt.x, b = smoothstep(0.7, 2.1, -p.z) * hurt.y, m = 1.0 - smoothstep(0.9, 1.8, abs(p.z)), r = smoothstep(0.2, 0.9, p.x) * hurt.z * m, l = smoothstep(0.2, 0.9, -p.x) * hurt.w * m, n = crease(p), mid = 1.0 - 0.45 * abs(p.x);
    p.z += b * (0.5 + 0.22 * n) - f * (0.58 + 0.24 * n); p.y += f * smoothstep(0.5, 0.8, p.y) * mid * (0.06 + 0.26 * abs(sin(p.z * 4.6))) + b * smoothstep(0.55, 0.9, p.y) * mid * 0.16 * abs(sin(p.z * 5.5));
    p.x += (l - r) * (0.24 + 0.12 * n) + (f + b) * 0.05 * n; p.y += (r + l) * 0.05 * n - smoothstep(0.95, 1.25, p.y) * (0.16 + 0.07 * n) * max(wear.x, (r + l) * 0.5);
    return p; }`;
function hurtable(m, body) {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.customProgramCacheKey = () => `${key.call(m)}-hurt-${body}`;
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${CRUMPLE}`)
      .replace('#include <begin_vertex>', 'vWear = wear; vHurt = max(max(hurt.x, hurt.y), max(hurt.z, hurt.w)); vec3 transformed = vHurt + wear.x > 0.0 ? crumple(position) : position; vDent = length(transformed - position);')
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal = normal;
        if (hurt.x + hurt.y + hurt.z + hurt.w > 0.0) { vec3 t = normalize(cross(normal, vec3(0.31, 0.9, 0.2))), u = cross(normal, t), o = crumple(position), n = cross(crumple(position + t * 0.04) - o, crumple(position + u * 0.04) - o); objectNormal = normalize(dot(n, normal) < 0.0 ? -n : n); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWear; varying float vHurt, vDent;')
      .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
        ${body ? `{ vec3 p = vCab.xyz; float n = sin(p.x * 41.0 + sin(p.z * 23.0) * 2.0) * sin(p.y * 37.0 + sin(p.x * 19.0) * 2.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.068, 0.066), (1.0 - win) * smoothstep(0.12, 0.35, vDent) * smoothstep(0.5, 0.75, n) * 0.75);      // paint comes off the folds
          if (win > 0.5 && vHurt > 0.22 && p.y > 0.85) { vec2 g = vec2(p.x + p.z, p.y * 1.5) + vec2(0.35, 0.1), q = (fract(g / 0.95) - 0.5) * 0.95; float a = atan(q.y, q.x) + sin(length(q) * 9.0) * 0.12, r = length(q), w = length(fwidth(p.xy + p.zz)), k = min(abs(sin(a * 5.5)) * r / 5.5, abs(sin(r * 15.0 + sin(a * 5.5) * 0.9)) / 15.0 + 0.004 * r);
            win = vHurt > 0.7 ? 0.0 : win; diffuseColor.rgb = vHurt > 0.7 ? vec3(0.004) : diffuseColor.rgb; emit += vHurt > 0.7 ? vec3(0.0) : vec3(0.16, 0.18, 0.19) * (1.0 - smoothstep(0.002, 0.004 + w, k)) * min(1.0, 0.006 / (w + 0.002)) * smoothstep(0.6, 0.1, r) * (0.15 + uSunDir.y); }
          emit *= (1.0 - vWear.y) * (1.0 - vWear.x); }` : 'diffuseColor.rgb *= 1.0 - vWear.y;'}
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.011, 0.01), vWear.x * 0.97);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, vWear.x);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= 1.0 - vWear.x;\n#endif\nmaterial.specularColor *= 1.0 - 0.8 * vWear.x;');
  };
  return m;
}

// fine: the full model; otherwise a light one for cars far away
let MATS = null;
export function carParts(fine = true) {
  const low = curve([[-2.15, 0.46], [-2.08, 0.34], [-1.7, 0.25], [1.7, 0.2], [2.05, 0.19], [2.15, 0.225]]);
  const mid = curve([[-2.15, 0.6], [-2.11, 0.73], [-1.98, 0.83], [-1.6, 0.925], [-1, 0.965], [-0.3, 0.95], [0.6, 0.925], [1, 0.86], [1.5, 0.76], [1.88, 0.65], [2.07, 0.565], [2.15, 0.49]]);
  const edge = curve([[-2.15, 0.57], [-2.11, 0.68], [-1.98, 0.765], [-1.6, 0.83], [-1.24, 0.865], [-0.5, 0.84], [0.3, 0.83], [0.9, 0.825], [1.24, 0.815], [1.6, 0.755], [1.88, 0.62], [2.07, 0.525], [2.15, 0.455]]);
  const wide = curve([[-2.15, 0.76], [-2.05, 0.83], [-1.7, 0.905], [-1.24, 0.94], [-0.55, 0.885], [0.3, 0.875], [1.24, 0.935], [1.7, 0.885], [2, 0.79], [2.15, 0.7]]);
  const A = fine ? 14 : 5, zs = fine ? [-2.15, -2.135, -2.11, -2.06, -1.98, -1.86, -1.74, -0.7, -0.5, -0.3, -0.1, 0.1, 0.3, 0.5, 0.7, 1.72, 1.8, 1.88, 1.96, 2.03, 2.08, 2.12, 2.15] : [-2.15, -2.11, -1.98, -1.74, 0, 1.74, 1.96, 2.12, 2.15];
  for (const c of [-Car.axle, Car.axle]) for (let i = 0; i <= A; i++) zs.push(c - Math.cos((i / A) * Math.PI) * ARCH);
  zs.sort((a, b) => a - b);
  const half = (z) => {
    const w = wide(z), ys = edge(z), ym = mid(z), y0 = low(z), g = Math.min(Math.abs(z - Car.axle), Math.abs(z + Car.axle)), yb = Math.max(y0, g < ARCH ? Car.wheel + Math.sqrt(ARCH * ARCH - g * g) : 0);
    const x = (y) => { const u = Math.max(0, Math.min(1, (y - y0) / (ys - y0))); return w * (0.945 + 0.055 * Math.sin(Math.min(1, u / 0.5) * Math.PI / 2) - 0.07 * Math.max(0, (u - 0.5) / 0.5) ** 2); };
    const S = fine ? 9 : 4, side = Array.from({ length: S }, (_, i) => { const y = yb + (ys - yb) * (i / S); return [x(y), y]; });
    return [[x(yb) - 0.07, yb + 0.004], [x(yb) - 0.012, yb - 0.004], ...side, ...line([[x(ys), ys], [w * 0.84, ys + Math.max(0.035, (ym - ys) * 0.55)], [w * 0.5, ym - 0.008], [0, ym]], fine ? 4 : 2)];
  };
  // bumpers are round when seen from above
  const shell = loft(zs, half, (x, z) => z - Math.sign(z) * 0.2 * (Math.abs(x) / 0.9) ** 2.4 * Math.max(0, Math.min(1, (Math.abs(z) - 1.66) / 0.45)));
  // end caps
  const cap = (s) => loft([0, 1].map((k) => s * (2.15 + k * 0.008)).sort((a, b) => a - b), (z) => { const k = Math.abs(z) > 2.151 ? 0.02 : 1, q = Math.sign(z) * 2.15, m = (low(q) + mid(q)) / 2, h = half(q), y0 = low(q); return [...[0, 0.33, 0.66].map((t) => [h[0][0] * t, y0]), ...h].map(([x, y]) => [x * k, m + (y - m) * k]); }, (x, z) => z - Math.sign(z) * 0.2 * (Math.abs(x) / 0.9) ** 2.4);
  const body = merge([shell, cap(1), cap(-1)]);
  const roof = curve([[-1.86, 0.88], [-1.5, 1.005], [-1, 1.16], [-0.5, 1.262], [-0.08, 1.295], [0.24, 1.275], [0.58, 1.14], [1.02, 0.89]]);
  const base = curve([[-1.86, 0.5], [-1.3, 0.69], [-0.5, 0.765], [0.3, 0.765], [0.8, 0.72], [1.02, 0.66]]);
  const zc = Array.from({ length: fine ? 34 : 11 }, (_, i, n = fine ? 33 : 10) => -1.86 + (i / n) * 2.88);
  const cabin = loft(zc, (z) => {
    const y = roof(z), b = base(z), h = Math.max(0.02, y - 0.84), r = b - h * 0.42;
    return line([[b, 0.84], [(b + r) / 2 + h * 0.05, 0.84 + h * 0.5], [r, 0.84 + h * 0.86], [r * 0.66, 0.84 + h * 0.975], [0, y]], fine ? 5 : 2);
  }).toNonIndexed(), cp = cabin.attributes.position;
  cabin.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: cp.count * 2 }, (_, i) => (i % 2 ? 0 : roof(cp.getZ(i >> 1)) - cp.getY(i >> 1))), 2));
  const trim = merge([
    box(1.3, 0.14, 3.9, 0, 0.28, -0.05), ...(fine ? [loft([1.78, 2.0, 2.12, 2.175], (z) => [[0.8 - 0.35 * (z - 1.78), 0.186], ...[1, 0.75, 0.5, 0.25, 0].map((k) => [k * (0.8 - 0.35 * (z - 1.78)), 0.2])], (x, z) => z - 0.2 * (Math.abs(x) / 0.9) ** 2.4), box(0.012, 0.05, 0.1, 0.2, 0.28, 2.1)] : []), ...both((s) => box(0.05, 0.05, 1.66, s * 0.83, 0.215, 0)),
    ...both((s) => blob(0.1, 0.06, 0.06, s * 0.93, 0.965, 0.6, 0, s * 0.2)), ...both((s) => box(0.14, 0.02, 0.04, s * 0.83, 0.925, 0.6)),
    ...(fine ? [-1, 1].flatMap((s) => [1, -1].map((e) => new THREE.CylinderGeometry(ARCH + 0.01, ARCH + 0.01, 0.26, 22).rotateZ(Math.PI / 2).translate(s * 0.62, Car.wheel, e * Car.axle))) : []),
    ...(fine ? [-1, 1].flatMap((s) => [1, -1].map((e) => { const g = new THREE.CylinderGeometry(ARCH + 0.004, ARCH + 0.004, 0.16, 22, 1, true).rotateZ(Math.PI / 2).translate(s * 0.79, Car.wheel, e * Car.axle).toNonIndexed(), a = g.attributes.position; for (let i = 0; i < a.count; i += 3) { const p = [a.getX(i), a.getY(i), a.getZ(i)]; a.setXYZ(i, a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)); a.setXYZ(i + 1, ...p); } g.computeVertexNormals(); return g; })) : []),
    box(1.0, 0.05, 0.12, 0, 0.255, -2.06), ...[-0.3, 0, 0.3].map((x) => box(0.02, 0.09, 0.16, x, 0.27, -2.06)), ...both((s) => box(0.3, 0.02, 0.05, s * 0.24, 0.893, 0.93)),
  ]);
  const chrome = merge([...[-0.6, -0.5, 0.5, 0.6].flatMap((x) => (fine ? [tube(0.044, 0.2, x, 0.315, -1.99), tube(0.037, 0.2, x, 0.315, -1.99).scale(1, 1, -1).translate(0, 0, -3.98), new THREE.TorusGeometry(0.0405, 0.005, 6, 16).translate(x, 0.315, -2.09)] : [box(0.08, 0.08, 0.1, x, 0.315, -2.04)])),
    ...both((s) => blob(0.012, 0.012, 0.085, s * 0.888, 0.735, -0.42))]);
  const plates = [[2.163, 0.428, 1], [-2.166, 0.5, -1]].map(([z, y, s]) => new THREE.PlaneGeometry(0.46, 0.115).rotateY(s > 0 ? 0 : Math.PI).translate(0, y, z));
  const plate = merge(plates); plate.setAttribute('uv', new THREE.Float32BufferAttribute(plates.flatMap((p) => [...p.toNonIndexed().attributes.uv.array]), 2));
  // round head lamps set into the fenders: a chrome ring, clear glass, a bright core
  const lampAt = (f) => both((s) => f(s * 0.66, 0.735, 1.735, -0.62, s * 0.3));
  const front = merge(lampAt((x, y, z, a, b) => blob(0.072, 0.072, 0.03, x, y + 0.012, z + 0.018, a, b))), lens = merge(lampAt((x, y, z, a, b) => blob(0.118, 0.118, 0.045, x, y, z, a, b)));
  const ring = merge(lampAt((x, y, z, a, b) => new THREE.TorusGeometry(0.118, 0.012, 8, 28).rotateX(a).rotateY(b).translate(x, y, z)));
  // wheels: rounded tyre, rim with five double spokes, brake disc with a red caliper
  const W = Car.wheel, tyre = new THREE.LatheGeometry((fine ? [[0.25, -0.088], [0.268, -0.101], [0.315, -0.107], [W - 0.02, -0.1], [W - 0.005, -0.084], ...[-0.05, 0, 0.05].flatMap((y) => [[W, y - 0.011], [W - 0.014, y - 0.006], [W - 0.014, y + 0.006], [W, y + 0.011]]), [W - 0.005, 0.084], [W - 0.02, 0.1], [0.315, 0.107], [0.268, 0.101], [0.25, 0.088]] : [[0.25, -0.1], [W, -0.1], [W, 0.1], [0.25, 0.1]]).map(([r, y]) => new THREE.Vector2(r, y)), fine ? 32 : 10).rotateZ(-Math.PI / 2);
  const spokes = Array.from({ length: 10 }, (_, i) => box(0.026, 0.205, 0.026, 0.085, 0.145, 0).rotateX(((i >> 1) / 5) * Math.PI * 2 + (i % 2 ? 0.15 : -0.15)));
  const rim = !fine ? new THREE.CylinderGeometry(0.22, 0.22, 0.21, 5).rotateZ(Math.PI / 2) : merge([...spokes, new THREE.CylinderGeometry(0.05, 0.06, 0.05, 14).rotateZ(Math.PI / 2).translate(0.085, 0, 0), new THREE.TorusGeometry(0.247, 0.013, 8, 36).rotateY(Math.PI / 2).translate(0.1, 0, 0)]);
  const disc = new THREE.CylinderGeometry(0.19, 0.19, 0.1, 24).rotateZ(Math.PI / 2), barrel = new THREE.CylinderGeometry(0.25, 0.25, 0.1, 24, 1).rotateZ(Math.PI / 2).translate(-0.03, 0, 0);

  const coat = (cabin) => dress(new THREE.MeshPhysicalMaterial({ roughness: 0.42, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1 }), { mark: true, cabin });
  const plain = (color) => dress(new THREE.MeshLambertMaterial({ color }), { mark: true }), metal = (color, roughness) => dress(new THREE.MeshStandardMaterial({ color, roughness, metalness: 1 }), { mark: true });
  const light = (r, g, b) => { const m = new THREE.MeshBasicMaterial(); m.color.setRGB(r, g, b); return dress(m, { mark: true }); };
  const number = () => texture(canvas(256, 64, (g) => { g.fillStyle = '#f3f3ee'; g.fillRect(0, 0, 256, 64); g.strokeStyle = '#222'; g.lineWidth = 4; g.strokeRect(4, 4, 248, 56); g.fillStyle = '#1a1a1a'; g.font = '700 42px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('777 МР 01', 128, 35); }), true, false);
  const M = (MATS ??= { paint: coat(PANELS), cabin: coat(WINDOWS), trim: plain(0x131416), chrome: metal(0xd8dadd, 0.12), plate: dress(new THREE.MeshLambertMaterial({ map: number() }), { mark: true }), front: light(6.5, 6.1, 5.2),
    lens: dress(new THREE.MeshPhysicalMaterial({ color: 0x8a9096, roughness: 0.08, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.02 }), { mark: true }), tyre: plain(0x1a1a1b), rim: metal(0xb4b9be, 0.25), disc: metal(0x6e7174, 0.45), barrel: plain(0x0c0c0d) });
  for (const [k, m] of Object.entries(M)) if (!m.userData.hurt && !['tyre', 'rim', 'disc', 'barrel'].includes(k)) { m.userData.hurt = true; hurtable(m, k === 'paint' || k === 'cabin'); }
  return [
    { geo: body, mat: M.paint, tint: true, shadow: true }, { geo: cabin, mat: M.cabin, tint: true, shadow: true }, { geo: trim, mat: M.trim, shadow: fine }, { geo: front, mat: M.front },
    { geo: tyre, mat: M.tyre, wheel: true, shadow: fine }, { geo: rim, mat: M.rim, wheel: true },
    ...(fine ? [{ geo: plate, mat: M.plate }, { geo: chrome, mat: M.chrome }, { geo: lens, mat: M.lens }, { geo: ring, mat: M.chrome }, { geo: disc, mat: M.disc, wheel: true }, { geo: barrel, mat: M.barrel, wheel: true }] : []),
  ];
}
