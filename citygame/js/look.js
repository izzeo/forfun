// The look: sky, surface textures and reflections. Everything is painted by code,
// nothing is downloaded. All materials share one set of uniforms.
import * as THREE from '../vendor/three.module.min.js';

export const U = {
  tSea: { value: null },      // where the ground is open and water shows
  uTime: { value: 0 }, uGlow: { value: 0 }, uStars: { value: 0 },
  uWet: { value: 1 }, uMirror: { value: 0 }, tMirror: { value: null }, uMirVP: { value: new THREE.Matrix4() }, uMirPlane: { value: new THREE.Vector4() },
  uTopL: { value: new THREE.Color() }, uHorL: { value: new THREE.Color() },       // the same colours as brightness before the film curve
  uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },       // sky colours as seen on screen
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() },
};

// Soft shadows: sharp where the thing touches the ground, softer the farther it is.
// First a few looks for what blocks the sun and how far it is, then a blur of that width.
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace('float getShadow(', `
  float softShadow(sampler2D map, vec2 size, vec2 uv, float z) {
    vec3 X = dFdx(vec3(uv, z)), Y = dFdy(vec3(uv, z)); float D = X.x * Y.y - X.y * Y.x;      // how the lit surface itself goes on around this point
    vec2 tilt = abs(D) > 1e-14 ? vec2(Y.y * X.z - X.y * Y.z, X.x * Y.z - Y.x * X.z) / D : vec2(0.0); tilt *= min(1.0, 2.2 / max(length(tilt), 1e-5));
    vec2 px = 1.0 / size; z -= dot(abs(tilt), px) * 0.6; float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.283, sum = 0.0, n = 0.0;
    for (int i = 0; i < 7; i++) { float t = turn + float(i) * 2.4; vec2 o = vec2(cos(t), sin(t)) * sqrt((float(i) + 0.5) / 7.0) * 7.0 * px; float d = unpackRGBAToDepth(texture2D(map, uv + o)) - dot(tilt, o); if (d < z) { sum += d; n += 1.0; } }
    if (n < 0.5) return 1.0;
    float w = clamp((z - sum / n) * 479.0 * 0.03 * size.x / 150.0, 1.0, 8.0), s = 0.0;
    for (int i = 0; i < 14; i++) { float t = turn + float(i) * 2.4; vec2 o = vec2(cos(t), sin(t)) * sqrt((float(i) + 0.5) / 14.0) * w * px; s += step(z, unpackRGBAToDepth(texture2D(map, uv + o)) - dot(tilt, o)); }
    return s / 14.0;
  }
  float getShadow(`).replace('#if defined( SHADOWMAP_TYPE_PCF )', '#if defined( SHADOWMAP_TYPE_PCF )\n shadow = softShadow(shadowMap, shadowMapSize, shadowCoord.xy, shadowCoord.z);\n#elif defined( SHADOWMAP_NEVER )');

// Undoes the film curve (ACES) of post.js: the sky is chosen as it must look on screen.
export const UNFILM = `vec3 unfilm(vec3 c) {
  c = max(c, 0.0); c *= min(1.0, 0.94 / max(c.r, max(c.g, c.b))); c = mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, step(c, vec3(0.04045)));
  c = clamp(inverse(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602)) * c, 0.0, 0.97);
  vec3 a = 1.0 - 0.983729 * c, b = 0.0245786 - 0.432951 * c, k = -(0.000090537 + 0.238081 * c);
  return max(vec3(0.0), inverse(mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777)) * ((-b + sqrt(b * b - 4.0 * a * k)) / (2.0 * a))) * 0.6;
}`;
export function unfilm(rgb) {
  const M = (...v) => new THREE.Matrix3().set(...v).invert(), lin = rgb.map((v) => { v = Math.min(0.94, v); return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const v = new THREE.Vector3(...lin).applyMatrix3(M(1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602));
  const back = (y) => { y = Math.max(0, Math.min(0.97, y)); const a = 1 - 0.983729 * y, b = 0.0245786 - 0.432951 * y, k = -(0.000090537 + 0.238081 * y); return (-b + Math.sqrt(b * b - 4 * a * k)) / (2 * a); };
  v.set(back(v.x), back(v.y), back(v.z)).applyMatrix3(M(0.59719, 0.35458, 0.04823, 0.076, 0.90834, 0.01566, 0.0284, 0.13383, 0.83777)).multiplyScalar(0.6);
  return [v.x, v.y, v.z].map((q) => Math.max(0, q));
}

let seed = 7;
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  // Safari adds a little noise to canvases against tracking; pure 255 then wraps round to 0 and leaves coloured specks, so stay off the ends
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-atop'; g.shadowColor = 'transparent'; g.fillStyle = 'rgba(128,128,128,.025)'; g.fillRect(0, 0, w, h);
  return c;
}
// a soft round spot, fading through [distance, opacity] steps. Made of plain numbers, not of a canvas, see above
export function blot(size, [r, g, b], steps) {
  const d = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const q = Math.hypot((i % size) + 0.5 - size / 2, ((i / size) | 0) + 0.5 - size / 2) / (size / 2); let a = 0;
    for (let k = 1; k < steps.length; k++) if (q >= steps[k - 1][0] && q < steps[k][0]) a = steps[k - 1][1] + (steps[k][1] - steps[k - 1][1]) * (q - steps[k - 1][0]) / (steps[k][0] - steps[k - 1][0]);
    d.set([r, g, b, a * 255], i * 4);
  }
  const t = new THREE.DataTexture(d, size, size); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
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

// height picture -> red and green: slope, blue: height
function relief(src, k = 2.2) {
  const S = src.width, d = src.getContext('2d').getImageData(0, 0, S, S).data, h = (x, y) => d[(((y + S) % S) * S + ((x + S) % S)) * 4] / 255;
  return canvas(S, S, (g) => {
    const o = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4; o.data[i] = 128 + (h(x - 1, y) - h(x + 1, y)) * 64 * k; o.data[i + 1] = 128 + (h(x, y + 1) - h(x, y - 1)) * 64 * k; o.data[i + 2] = d[i]; o.data[i + 3] = 255;
    }
    g.putImageData(o, 0, 0);
  });
}

// walls photographed for Poly Haven (CC0), packed the same way; the painted one serves until it arrives
function photo(name, t) {
  new THREE.ImageLoader().load(new URL(`../models/walls/${name}.webp`, import.meta.url).href, (i) => { t.dispose(); t.image = i; t.needsUpdate = true; }, undefined, () => console.warn('wall:', name));
  return t;
}

// Surfaces: grey pictures where 128 means "leave the colour alone".
let maps = null;
export function surfaces() {
  if (maps) return maps;
  const S = 256, big = noise(S, 4, 5), fine = noise(S, 32, 3);
  const cloudy = texture(grey(S, (x, y, i) => big[i] * 255), false);
  const speck = (k, soft) => texture(relief(grey(S, (x, y, i) => 128 + (rnd() - 0.5) * k + (fine[i] - 0.5) * soft)), false);
  const asphalt = canvas(S, S, (g) => {
    g.drawImage(grey(S, (x, y, i) => 128 + (rnd() - 0.5) * 62 + (fine[i] - 0.5) * 40), 0, 0);
    g.strokeStyle = 'rgba(24,24,24,.75)'; g.lineWidth = 1.3;
    for (let k = 0; k < 5; k++) { let x = rnd() * S, y = rnd() * S; g.beginPath(); g.moveTo(x, y); for (let q = 0; q < 9; q++) g.lineTo(x += (rnd() - 0.4) * 22, y += (rnd() - 0.4) * 22); g.stroke(); }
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
  maps = { cloudy, leaves: texture(leaves, false), asphalt: texture(relief(asphalt, 3), false), tiles: texture(relief(tiles, 3), false), grass: texture(relief(grass), false), soil: speck(46, 46), plaster: photo('plaster', speck(22, 34)), concrete: photo('concrete', speck(22, 34)), brick: photo('brick', speck(22, 34)) };
  return maps;
}

// a twig with leaves on a clear ground
let twig = null;
export function sprig() {
  return twig ||= texture(canvas(256, 256, (g) => {
    for (let k = 0; k < 300; k++) {
      const a = rnd() * 6.3, r = Math.sqrt(rnd()) * 112, v = 70 + (k / 300) * 90 + rnd() * 70 | 0;
      g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 12, 5.2, rnd() * 6.3, 0, 7); g.fill();
    }
  }), false, false);
}
// the same twigs for the shadow
export function leafShade() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uSprig = { value: sprig() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 card; varying vec2 vCard;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCard = card;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uSprig; varying vec2 vCard;').replace('#include <map_fragment>', 'if (vCard.x >= 0.0 && texture2D(uSprig, vCard).a < 0.4) discard;');
  };
  return m;
}
// soft dark spots where things stand on the ground
export function contact(n) {
  const t = blot(64, [0, 0, 0], [[0, 0.66], [0.45, 0.36], [1, 0]]);
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -60,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }), n);
  m.frustumCulled = false; m.renderOrder = 33; m.userData.ground = true;
  return m;
}

const VERT = `vec4 wp4 = vec4(transformed, 1.0); vec3 wn3 = normal;
#ifdef USE_INSTANCING
  wp4 = instanceMatrix * wp4; wn3 = mat3(instanceMatrix) * wn3;
#endif
  vWP = (modelMatrix * wp4).xyz; vWN = wn3;`;
const SKYFN = `
  vec3 skyAt(vec3 d) { float h = max(d.y, 0.0); float s = max(dot(d, uSunDir), 0.0); return mix(uHorL, uTopL, 1.0 - exp(-h * 4.0)) + uSunCol * (0.5 * pow(s, 12.0) + 4.0 * pow(s, 400.0)); }`;

// Adds a surface or a reflection to an ordinary material.
//   detail: name of the surface, size: metres per picture
//   gloss: 'wet' | 'water' | 'glass' | 'leaf' (glass reads the mask texture `info`)
export function dress(m, { detail = null, size = 4, strength = 1, gloss = null, info = null, mark = false, bump = 0, cabin = false, yard = null, shore = false, coat = false } = {}) {
  const leaf = gloss === 'leaf', map = detail && { value: surfaces()[detail] }, cloudy = { value: surfaces().cloudy };
  m.customProgramCacheKey = () => `look-${!!detail}-${gloss}-${mark}-${bump}-${cabin}-${!!yard}-${shore}-${coat}`;
  const mine = { uSize: { value: size }, uStrength: { value: strength }, uBump: { value: bump }, uCloudy: cloudy };
  if (map) mine.uDetail = map;
  if (leaf) mine.uSprig = { value: sprig() };
  if (yard) Object.assign(mine, { uPaved: { value: yard.paved }, uLawn: { value: yard.lawn }, uSoil: { value: surfaces().soil }, uGrass: { value: surfaces().grass }, uSpan: { value: yard.span } });
  if (info) mine.uInfo = { value: info };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, mine);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN;${cabin ? ' varying vec4 vCab; varying vec3 vSide;' : ''}${gloss === 'glass' ? ' varying vec2 vInfo;' : ''}${leaf ? ' attribute vec2 card; varying vec2 vCard;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT}${gloss === 'glass' ? ' vInfo = uv;' : ''}${leaf ? ' vCard = card;' : ''}${cabin ? ' vCab = vec4(position, uv.x); vSide = normal;' : ''}`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; varying vec3 vWN; uniform float uTime, uGlow, uSize, uStrength; uniform vec3 uTopL, uHorL, uSunDir, uSunCol; uniform sampler2D uCloudy; uniform float uWet, uBump, uStars, uMirror; uniform sampler2D tMirror; uniform mat4 uMirVP; uniform vec4 uMirPlane; vec3 dTex; float paved = 1.0, pud = 0.0, damp = 0.0, rough = 0.85;
      ${detail ? 'uniform sampler2D uDetail;' : ''} ${leaf ? 'uniform sampler2D uSprig; varying vec2 vCard;' : ''} ${gloss === 'glass' ? 'uniform sampler2D uInfo; varying vec2 vInfo;' : ''} ${gloss && gloss !== 'leaf' ? SKYFN : ''} ${yard ? `uniform sampler2D uPaved, uLawn, uSoil, uGrass; uniform float uSpan; float lawn = 0.0;      // one surface made of three
      vec3 ground(vec2 q, vec2 dx, vec2 dy) { return paved > 0.5 ? textureGrad(uDetail, q, dx, dy).rgb : lawn > 0.5 ? textureGrad(uGrass, q * 1.67, dx * 1.67, dy * 1.67).rgb : textureGrad(uSoil, q, dx, dy).rgb; }` : ''} ${cabin ? 'varying vec4 vCab; varying vec3 vSide; float win = 0.0; vec3 emit = vec3(0.0);' : ''}`);
    if (cabin) f = f.replace('#include <color_fragment>', `#include <color_fragment>
      ${cabin}
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.004, 0.007, 0.01), win);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.05, win);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor *= 1.0 - win;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += emit;');
    if (detail && gloss !== 'leaf') f = f.replace('#include <color_fragment>', `#include <color_fragment>
      { float up = abs(normalize(vWN).y); vec3 wall = normalize(vWN + vec3(1e-5, 0.0, 0.0)); vec2 at = up < 0.5 ? vec2(dot(vWP.xz, normalize(vec2(wall.z, -wall.x))), vWP.y) : vWP.xz;      // walls are painted along the wall
        float far = texture2D(uCloudy, vWP.xz / 61.0, 2.0).g, mid = texture2D(uCloudy, vWP.zx / 9.7, 2.0).g;
        ${yard ? `vec2 yq = vec2(0.5 + vWP.x / uSpan, 0.5 - vWP.z / uSpan); paved = smoothstep(0.48, 0.52, texture2D(uPaved, yq).g); lawn = (1.0 - paved) * smoothstep(0.44, 0.56, texture2D(uLawn, yq).g);
        vec2 q = at / uSize, qx = dFdx(q), qy = dFdy(q); dTex = ground(q, qx, qy);
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.262, 0.323, 0.122), lawn * 0.75), vec3(0.407, 0.371, 0.318), paved * 0.8);` : 'dTex = texture2D(uDetail, at / uSize).rgb;'}
        ${detail !== 'tiles' ? `if (up >= 0.5) {      // the same picture turned and stretched, mixed in by patches: the eye finds no repeats
          const mat2 T = mat2(0.799, 0.602, -0.602, 0.799); vec3 o = ${yard ? 'ground(T * q / 1.43 + 0.37, T * qx / 1.43, T * qy / 1.43)' : 'texture2D(uDetail, T * at / (uSize * 1.43) + 0.37).rgb'}; o.rg = (o.rg - 0.5) * T + 0.5;
          dTex = mix(dTex, o, smoothstep(0.42, 0.58, texture2D(uCloudy, vWP.zx / 23.0).g)); }` : ''}
        float d = dTex.b;
        ${gloss === 'glass' ? 'float bare = 1.0 - smoothstep(0.1, 0.4, texture2D(uInfo, vInfo).r); d = mix(0.5, d, bare); dTex.rg = mix(vec2(0.5), dTex.rg, bare);      // glass keeps clean' : ''}
        diffuseColor.rgb *= 1.0 + uStrength * ((d - 0.5) * 1.5 + (far - 0.5) * 0.9 + (mid - 0.5) * 0.5);
        ${gloss === 'wet' ? `// roughness: dry asphalt 0.85, damp 0.2, puddles near 0
        float w1 = texture2D(uCloudy, vWP.xz / 27.0, 2.0).g * 0.68 + texture2D(uCloudy, vWP.zx / 7.3, 3.0).g * 0.32 + (0.5 - d) * 0.05;      // whole puddles, no drops
        damp = smoothstep(0.34, 0.47, w1) * uWet${yard ? ' * paved * 0.4' : ''}; pud = smoothstep(${yard ? '0.6, 0.63' : '0.565, 0.61'}, w1) * uWet${yard ? ' * paved' : ''}; rough = mix(mix(0.85, 0.2, damp), 0.02, pud);
        diffuseColor.rgb *= 1.0 - 0.38 * damp - 0.22 * pud;` : ''} }`);
    // paint only where the picture says so: frames, sills and bared whitewash keep their own colour
    if (coat) f = f.replace('#include <color_fragment>', '{ vec3 q = texture2D(uInfo, vInfo).rgb; diffuseColor.rgb *= mix(vec3(0.94), vColor, smoothstep(0.25, 0.75, q.b) * (1.0 - smoothstep(0.1, 0.4, max(q.r, q.g)))); }');
    // grains and cracks catch the light
    if (detail && bump && gloss !== 'leaf') f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (abs(normalize(vWN).y) < 0.5) { vec2 w = normalize(vWN.xz + 1e-5); normal = normalize(normal + mat3(viewMatrix) * (vec3(w.y, 0.0, -w.x) * (dTex.r - 0.5) + vec3(0.0, dTex.g - 0.5, 0.0)) * 2.0 * uBump); }
      else normal = normalize(normal + mat3(viewMatrix) * vec3(dTex.r - 0.5, 0.0, dTex.g - 0.5) * 2.0 * uBump * smoothstep(-0.1, 0.6, uSunDir.y) * (1.0 - ${gloss === 'wet' ? 'pud' : '0.0'}));`);
    if (gloss === 'wet') f = f.replace('#include <opaque_fragment>', `
      { vec3 v = normalize(vWP - cameraPosition), up = normalize(vWN), n = normalize(up + vec3(dTex.r - 0.5, 0.0, dTex.g - 0.5) * mix(1.1, 0.3, damp) * (1.0 - pud)), r = reflect(v, n), h = normalize(uSunDir - v);
        vec3 E = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(0.01)) * 3.1416;      // light that got past the shadows
        float a = max(rough * rough, 0.012), nh = max(dot(n, h), 0.0), lh = max(dot(uSunDir, h), 0.0), q = nh * nh * (a * a - 1.0) + 1.0;
        float sun = a * a / (3.1416 * q * q * max(0.1, lh * lh) * (rough * 4.0 + 2.0)) * (0.04 + 0.96 * pow(1.0 - lh, 5.0));
        float mir = (0.04 + max(0.0, 0.96 - rough) * pow(1.0 - max(dot(-v, up), 0.0), 5.0)) * mix(1.0, 1.35, damp) + 0.06 * pud;${yard ? ' mir *= paved; sun *= paved;' : ''}
        vec3 sky = mix(uHorL, mix(vec3(dot(uTopL, vec3(0.33))), uTopL, 0.6), 1.0 - exp(-abs(r.y) * 3.0)), c = sky;
        if (uMirror > 0.0 && damp > 0.0) {      // the scene drawn by a camera under the road; rougher places read a softer copy
          float e = dot(vWP, uMirPlane.xyz) - uMirPlane.w; vec4 m = uMirVP * vec4(vWP + reflect(v, uMirPlane.xyz) * 8.0, 1.0);
          vec2 s = m.xy / m.w + (n.xz - up.xz) * vec2(0.10, 0.16); float lod = clamp(rough * 13.0, 0.0, 4.5), st = (0.002 + rough * 0.05);
          vec3 g = textureLod(tMirror, s, lod).rgb * 0.4 + (textureLod(tMirror, s + vec2(0.0, st), lod).rgb + textureLod(tMirror, s - vec2(0.0, st), lod).rgb) * 0.3;
          vec2 k = smoothstep(vec2(-0.35), vec2(-0.05), s) * smoothstep(vec2(-0.35), vec2(-0.05), 1.0 - s);
          c = mix(sky, g, k.x * k.y * (1.0 - smoothstep(1.5, 5.0, abs(e)))); }
        outgoingLight = mix(outgoingLight, c, clamp(mir, 0.0, 0.9));
        outgoingLight += min(E * sun, vec3(9.0)) * (1.0 - 0.85 * uStars); }
      #include <opaque_fragment>`);
    if (shore) f = f.replace('#include <common>', '#include <common>\nuniform sampler2D tSea;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (texture2D(tSea, vWP.xz / 2000.0 + 0.5).r > 0.5) discard;');
    if (mark) f = f.replace('#include <dithering_fragment>', 'gl_FragColor.a = 2.0;');
    if (gloss === 'leaf') f = f.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 n = normalize(vWN), v = normalize(cameraPosition - vWP);
        vec3 w = abs(n); vec2 at = w.y > w.x && w.y > w.z ? vWP.xz : w.x > w.z ? vWP.zy : vWP.xy;
        float l = texture2D(uDetail, at / uSize).g, far = texture2D(uCloudy, at / 9.0).g;
        if (vCard.x >= 0.0) { vec4 q = texture2D(uSprig, vCard); if (q.a < 0.4) discard; l = q.g; }      // a twig with leaves
        else if (l < 0.62 - 1.7 * abs(dot(n, v))) discard;                    // ragged edge of the crown
        else l *= 0.75;
        float through = pow(max(dot(-v, uSunDir), 0.0), 3.0);      // leaves against the sun glow through
        diffuseColor.rgb *= (0.16 + 1.5 * l) * (0.75 + 0.5 * far) * (1.0 + 0.7 * through); }`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');      // both sides of a twig are lit as the crown is
    if (gloss === 'glass') f = f.replace('#include <opaque_fragment>', `
      { vec3 i3 = texture2D(uInfo, vInfo).rgb, v = normalize(vWP - cameraPosition), n = normalize(vWN), r = reflect(v, n);
        float k = 0.22 + 0.7 * pow(1.0 - max(dot(-v, n), 0.0), 3.0), shine = texture2D(uCloudy, r.xy * 0.35 + vWP.xz * 0.004).g;
        r.y = abs(r.y) + 0.05;
        outgoingLight = mix(outgoingLight, min(skyAt(r), vec3(5.0)) * (0.55 + 0.9 * shine), i3.r * k);      // the sun in a window is bright, not endless
        vec3 lamp = mix(vec3(1.0, 0.56, 0.2), vec3(0.75, 0.85, 1.0), i3.b);
        outgoingLight += lamp * i3.g * i3.g * uGlow * 1.25; }
      #include <opaque_fragment>`);
    if (gloss === 'water') f = f.replace('#include <opaque_fragment>', `
      { vec2 q = vWP.xz; float a = texture2D(uCloudy, q / 17.0 + uTime * vec2(0.012, 0.007)).g, b = texture2D(uCloudy, q.yx / 11.0 - uTime * vec2(0.009, 0.013)).g;
        vec3 v = normalize(vWP - cameraPosition), n = normalize(vec3((a - 0.5) * 0.35, 1.0, (b - 0.5) * 0.35)), r = reflect(v, n);
        outgoingLight = mix(outgoingLight * (0.75 + 0.5 * a), skyAt(vec3(r.x, abs(r.y), r.z)), 0.1 + 0.8 * pow(1.0 - max(dot(-v, n), 0.0), 3.5)); }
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
    fragmentShader: `${UNFILM} varying vec3 d; uniform vec3 uTop, uHor, uSunDir, uSunCol; uniform float uTime, uStars, uGlow; uniform sampler2D uCloudy;
      // stars: one at a random place in some of the cells of an even net over the sky; whole numbers give the same answer on every phone
      uvec3 mixed(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
      vec3 stars(vec3 r, float n, float share, float size) {
        vec2 p = r.xz / (abs(r.x) + r.y + abs(r.z)) * n, c = floor(p); uvec3 h = mixed(uvec3(ivec3(ivec2(c) + 4096, int(n)))); vec3 a = vec3(h & 65535u) / 65535.0, b = vec3(mixed(h) & 65535u) / 65535.0;
        if (a.z > share) return vec3(0.0);
        float l = length(p - c - 0.15 - 0.7 * a.xy) / n, m = pow(b.x, 3.0);      // few are bright
        return mix(vec3(1.0, 0.86, 0.72), vec3(0.78, 0.87, 1.0), b.y) * smoothstep(size * (0.7 + 0.6 * m), 0.0, l) * (0.35 + 1.1 * m) * (0.85 + 0.15 * sin(uTime * (1.5 + 3.0 * b.z) + b.y * 40.0)); }
      void main() {
        vec3 r = normalize(d); float h = max(r.y, 0.0), s = max(dot(r, uSunDir), 0.0);
        vec3 c = mix(uHor, uTop, 1.0 - exp(-h * 4.0));
        c += uSunCol * (0.30 * pow(s, 9.0) * (1.0 - h) + 0.35 * pow(s, 90.0)) * (1.0 - uStars * 0.6);
        if (h > 0.015) {
          vec2 q = r.xz / (h + 0.12);
          float a = texture2D(uCloudy, q * 0.21 + uTime * 0.0006).g, b = texture2D(uCloudy, q * 0.77 - uTime * 0.0009).g;
          float k = smoothstep(0.52, 0.76, a * 0.72 + b * 0.28) * smoothstep(0.015, 0.2, h);
          vec3 lit = mix(uHor, vec3(1.0), 0.55 * (1.0 - uStars)) + uSunCol * 0.18 * pow(s, 3.0);
          c = mix(c, mix(lit, uTop, 0.25 * b), k * (0.8 - 0.45 * uStars));
          if (uStars > 0.0) c += (stars(r, 26.0, 0.3, 0.0034) + stars(r, 61.0, 0.42, 0.0022) * 0.75) * uStars * (1.0 - k) * smoothstep(0.02, 0.3, h);
        }
        gl_FragColor = vec4(unfilm(c) + uSunCol * (smoothstep(0.99955, 0.9998, s) * 22.0 + pow(s, 900.0) * 2.5) * (1.0 - uStars * 0.85), 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), m);
  sky.frustumCulled = false; sky.renderOrder = 30;
  scene.add(sky);
  return sky;
}

// mountains dissolve in the colour of the sky, whatever the hour
export function hazy(m) {
  m.customProgramCacheKey = () => 'look-haze';
  m.onBeforeCompile = (s) => {
    s.uniforms.uHorL = U.uHorL;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float haze; varying float vHaze;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHaze = haze;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHaze; uniform vec3 uHorL;')
      .replace('#include <dithering_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, uHorL, vHaze);');
  };
  return m;
}
