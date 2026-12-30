// The look: sky, surface textures and reflections. Everything is painted by code,
// nothing is downloaded. All materials share one set of uniforms.
import * as THREE from '../vendor/three.module.min.js';

export const U = {
  uTime: { value: 0 }, uGlow: { value: 0 }, uStars: { value: 0 },
  uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },       // sky colours as seen on screen
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() },
};

let seed = 7;
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}
export function texture(c, colour = true, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// seamless value noise, several octaves, 0..1
export function noise(size, cells, octaves = 4) {
  const out = new Float32Array(size * size);
  let amp = 0.5, sum = 0;
  for (let o = 0; o < octaves; o++, cells *= 2, amp *= 0.55) {
    const g = Float32Array.from({ length: cells * cells }, rnd), s = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells, fy = (y / size) * cells, i = fx | 0, j = fy | 0, u = s(fx - i), v = s(fy - j), i1 = (i + 1) % cells, j1 = (j + 1) % cells;
      const a = g[j * cells + i], b = g[j * cells + i1], c = g[j1 * cells + i], d = g[j1 * cells + i1];
      out[y * size + x] += amp * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
    }
    sum += amp;
  }
  return out.map((v) => v / sum);
}
const grey = (size, f) => canvas(size, size, (g) => {
  const d = g.createImageData(size, size);
  for (let i = 0; i < size * size; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = Math.max(0, Math.min(255, f(i % size, (i / size) | 0, i))); d.data[i * 4 + 3] = 255; }
  g.putImageData(d, 0, 0);
});

// Surfaces: grey pictures where 128 means "leave the colour alone".
let maps = null;
export function surfaces() {
  if (maps) return maps;
  const S = 256, big = noise(S, 4, 5), fine = noise(S, 32, 3);
  const cloudy = texture(grey(S, (x, y, i) => big[i] * 255), false);
  const speck = (k, soft) => texture(grey(S, (x, y, i) => 128 + (rnd() - 0.5) * k + (fine[i] - 0.5) * soft), false);
  const asphalt = canvas(S, S, (g) => {
    g.drawImage(grey(S, (x, y, i) => 128 + (rnd() - 0.5) * 62 + (fine[i] - 0.5) * 40), 0, 0);
    g.strokeStyle = 'rgba(40,40,40,.5)'; g.lineWidth = 1;
    for (let k = 0; k < 3; k++) { let x = rnd() * S, y = rnd() * S; g.beginPath(); g.moveTo(x, y); for (let q = 0; q < 9; q++) g.lineTo(x += (rnd() - 0.4) * 22, y += (rnd() - 0.4) * 22); g.stroke(); }
  });
  const tiles = canvas(S, S, (g) => {
    const n = 8, s = S / n;
    for (let j = 0; j < n; j++) for (let i = -1; i < n; i++) { const v = 118 + rnd() * 26 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect((i + (j % 2) / 2) * s, j * s, s, s); if (i === -1) continue; g.fillStyle = '#5c5c5c'; g.fillRect((i + (j % 2) / 2) * s, j * s, 2, s); }
    g.fillStyle = '#5c5c5c'; for (let j = 0; j < n; j++) g.fillRect(0, j * s, S, 2);
  });
  const grass = canvas(S, S, (g) => {
    g.fillStyle = '#767676'; g.fillRect(0, 0, S, S);
    for (let k = 0; k < 5200; k++) { const v = 70 + rnd() * 125 | 0, x = rnd() * S, y = rnd() * S; g.strokeStyle = `rgba(${v},${v},${v},.6)`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 5, y - 2 - rnd() * 7); g.stroke(); }
  });
  const leaves = canvas(S, S, (g) => {
    g.fillStyle = '#2a2a2a'; g.fillRect(0, 0, S, S);
    for (let k = 0; k < 2600; k++) {
      const v = Math.min(235, 60 + (k / 2600) * 130 + rnd() * 50) | 0, x = rnd() * S, y = rnd() * S, a = rnd() * 6.3;
      g.fillStyle = `rgb(${v},${v},${v})`;
      for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { g.beginPath(); g.ellipse(x + dx, y + dy, 7.5, 3.4, a, 0, 7); g.fill(); }
    }
  });
  maps = { cloudy, leaves: texture(leaves, false), asphalt: texture(asphalt, false), tiles: texture(tiles, false), grass: texture(grass, false), soil: speck(46, 90), plaster: speck(22, 34) };
  return maps;
}

const VERT = `vec4 wp4 = vec4(transformed, 1.0); vec3 wn3 = objectNormal;
#ifdef USE_INSTANCING
  wp4 = instanceMatrix * wp4; wn3 = mat3(instanceMatrix) * wn3;
#endif
  vWP = (modelMatrix * wp4).xyz; vWN = wn3;`;
const SKYFN = `
  vec3 lin(vec3 c) { c = mix(vec3(dot(c, vec3(0.33))), c, 0.75); return c * c * (0.35 + 0.65 * c); }
  vec3 skyAt(vec3 d) { float h = max(d.y, 0.0); return lin(mix(uHor, uTop, 1.0 - exp(-h * 4.0))) + uSunCol * pow(max(dot(d, uSunDir), 0.0), 220.0) * 0.7; }`;

// Adds a surface or a reflection to an ordinary material.
//   detail: name of the surface, size: metres per picture
//   gloss: 'paint' | 'water' | 'glass' (glass reads the mask texture `info`)
export function dress(m, { detail = null, size = 4, strength = 1, gloss = null, info = null } = {}) {
  const map = detail && { value: surfaces()[detail] }, cloudy = { value: surfaces().cloudy };
  m.customProgramCacheKey = () => `look-${!!detail}-${gloss}`;
  const mine = { uSize: { value: size }, uStrength: { value: strength }, uCloudy: cloudy };
  if (map) mine.uDetail = map;
  if (info) mine.uInfo = { value: info };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, mine);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN;${gloss === 'glass' ? ' varying vec2 vInfo;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT}${gloss === 'glass' ? ' vInfo = uv;' : ''}`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; varying vec3 vWN; uniform float uTime, uGlow, uSize, uStrength; uniform vec3 uTop, uHor, uSunDir, uSunCol; uniform sampler2D uCloudy;
      ${detail ? 'uniform sampler2D uDetail;' : ''} ${gloss === 'glass' ? 'uniform sampler2D uInfo; varying vec2 vInfo;' : ''} ${gloss && gloss !== 'leaf' ? SKYFN : ''}`);
    if (detail && gloss !== 'leaf') f = f.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 at = abs(normalize(vWN).y) < 0.5 ? vec2(vWP.x + vWP.z, vWP.y) : vWP.xz;      // walls are painted along the wall
        float d = texture2D(uDetail, at / uSize).g, far = texture2D(uCloudy, vWP.xz / 61.0).g, mid = texture2D(uCloudy, vWP.zx / 9.7).g;
        diffuseColor.rgb *= 1.0 + uStrength * ((d - 0.5) * 1.5 + (far - 0.5) * 0.75 + (mid - 0.5) * 0.45); }`);
    if (gloss === 'leaf') f = f.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 n = normalize(vWN), v = normalize(cameraPosition - vWP);
        vec3 w = abs(n); vec2 at = w.y > w.x && w.y > w.z ? vWP.xz : w.x > w.z ? vWP.zy : vWP.xy;
        float l = texture2D(uDetail, at / uSize).g, far = texture2D(uCloudy, at / 9.0).g;
        if (l < 0.62 - 1.7 * abs(dot(n, v))) discard;                    // ragged edge of the crown
        diffuseColor.rgb *= (0.25 + 1.45 * l) * (0.7 + 0.6 * far); }`);
    if (gloss === 'glass') f = f.replace('#include <opaque_fragment>', `
      { vec3 i3 = texture2D(uInfo, vInfo).rgb, v = normalize(vWP - cameraPosition), n = normalize(vWN), r = reflect(v, n);
        float k = 0.22 + 0.7 * pow(1.0 - max(dot(-v, n), 0.0), 3.0), shine = texture2D(uCloudy, r.xy * 0.35 + vWP.xz * 0.004).g;
        r.y = abs(r.y) + 0.05;
        outgoingLight = mix(outgoingLight, skyAt(r) * (0.55 + 0.9 * shine), i3.r * k);
        vec3 lamp = mix(vec3(1.0, 0.56, 0.2), vec3(0.75, 0.85, 1.0), i3.b);
        outgoingLight += lamp * i3.g * i3.g * uGlow * 1.25; }
      #include <opaque_fragment>`);
    if (gloss === 'paint') f = f.replace('#include <opaque_fragment>', `
      { vec3 v = normalize(vWP - cameraPosition), n = normalize(vWN), r = reflect(v, n);
        float k = uStrength * (0.05 + 0.6 * pow(1.0 - max(dot(-v, n), 0.0), 4.0));
        outgoingLight = mix(outgoingLight, r.y > 0.0 ? skyAt(r) : lin(uHor) * 0.25, k); }
      #include <opaque_fragment>`);
    if (gloss === 'water') f = f.replace('#include <opaque_fragment>', `
      { vec2 q = vWP.xz; float a = texture2D(uCloudy, q / 17.0 + uTime * vec2(0.012, 0.007)).g, b = texture2D(uCloudy, q.yx / 11.0 - uTime * vec2(0.009, 0.013)).g;
        vec3 v = normalize(vWP - cameraPosition), n = normalize(vec3((a - 0.5) * 0.35, 1.0, (b - 0.5) * 0.35)), r = reflect(v, n);
        outgoingLight = mix(outgoingLight * (0.75 + 0.5 * a), skyAt(vec3(r.x, abs(r.y), r.z)), 0.12 + 0.8 * pow(1.0 - max(dot(-v, n), 0.0), 3.0)); }
      #include <opaque_fragment>`);
    s.fragmentShader = f;
  };
  return m;
}

// ------------------------------------------------------------------ sky
export function makeSky(scene) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: { ...U, uCloudy: { value: surfaces().cloudy } },
    vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 uTop, uHor, uSunDir, uSunCol; uniform float uTime, uStars, uGlow; uniform sampler2D uCloudy;
      void main() {
        vec3 r = normalize(d); float h = max(r.y, 0.0), s = max(dot(r, uSunDir), 0.0);
        vec3 c = mix(uHor, uTop, 1.0 - exp(-h * 4.0));
        c += uSunCol * (0.30 * pow(s, 9.0) * (1.0 - h) + 0.35 * pow(s, 90.0)) * (1.0 - uStars * 0.6);
        c = mix(c, min(uSunCol * 1.3 + 0.15, vec3(1.0)), smoothstep(0.99955, 0.9998, s));
        if (h > 0.015) {
          vec2 q = r.xz / (h + 0.12);
          float a = texture2D(uCloudy, q * 0.21 + uTime * 0.0006).g, b = texture2D(uCloudy, q * 0.77 - uTime * 0.0009).g;
          float k = smoothstep(0.52, 0.76, a * 0.72 + b * 0.28) * smoothstep(0.015, 0.2, h);
          vec3 lit = mix(uHor, vec3(1.0), 0.55 * (1.0 - uStars)) + uSunCol * 0.18 * pow(s, 3.0);
          c = mix(c, mix(lit, uTop, 0.25 * b), k * (0.8 - 0.45 * uStars));
          vec2 g = floor(r.xz / (h + 0.3) * 240.0); float n = fract(sin(dot(g, vec2(12.9898, 78.233))) * 43758.5453);
          c += step(0.9972, n) * uStars * (1.0 - k) * smoothstep(0.03, 0.25, h) * (0.4 + 0.6 * fract(n * 91.0));
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), m);
  sky.frustumCulled = false; sky.renderOrder = 30;
  scene.add(sky);
}

// mountains dissolve in the colour of the sky, whatever the hour
export function hazy(m) {
  m.customProgramCacheKey = () => 'look-haze';
  m.onBeforeCompile = (s) => {
    s.uniforms.uHor = U.uHor;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float haze; varying float vHaze;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHaze = haze;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHaze; uniform vec3 uHor;')
      .replace('#include <dithering_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, uHor, vHaze);');
  };
  return m;
}
