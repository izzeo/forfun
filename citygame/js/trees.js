// Trees from a ready generator (EZ-Tree, MIT): a shape with real bark and twigs
// near by, a simpler one farther off and a flat picture in the distance.
import * as THREE from '../vendor/three.module.min.js';
import { U } from './look.js';

const DIR = new URL('../models/trees/', import.meta.url);

// which trees grow here; starts the downloads at once
export function grow({ lat = 40, lon = 0 }) {
  const dry = Math.abs(lat) < 46, names = dry ? ['poplar', 'ash', 'oak'] : ['oak', 'poplar', 'pine'];
  return Promise.all(names.map((k) => read(k).catch((e) => { console.warn('tree:', k, e.message); return null; }))).then((l) => l.filter(Boolean));
}

async function read(name) {
  const r = await fetch(new URL(`${name}.bin`, DIR));
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const b = await r.arrayBuffer(), h = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, h))), base = 4 + h;
  const part = (k, T) => new T(b, base + head.at[k][0], head.at[k][1] / T.BYTES_PER_ELEMENT);
  const image = async (k, wrap) => {
    const t = new THREE.Texture(await createImageBitmap(new Blob([part(k, Uint8Array)], { type: 'image/webp' }), { premultiplyAlpha: 'none', imageOrientation: 'flipY' }));
    t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.minFilter = THREE.LinearMipmapLinearFilter; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true;
    return t;
  };
  const [atlas, bark] = await Promise.all([image('atlas'), image('bark', true)]);
  const pos = new THREE.BufferAttribute(part('pos', Int16Array), 3), nor = new THREE.BufferAttribute(part('nor', Int8Array), 4, true), uv = new THREE.BufferAttribute(part('uv', Int16Array), 2, true);
  const shape = (k) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setAttribute('uv', uv); g.setIndex(new THREE.BufferAttribute(part(k, Uint16Array), 1)); return g; };
  return { name, head, atlas, bark, near: shape('near'), far: shape('far') };
}

const PICK = (head) => `vec4 q; bool card = vCard > 0.5;
  if (card) { q = texture2D(tAtlas, vec2(vT.x * 0.5, vT.y)); float lod = max(0.0, log2(max(length(dFdx(vT)), length(dFdy(vT))) * 512.0)); if (q.a * (1.0 + lod * 0.22) < 0.45) discard; }
  else q = texture2D(tBark, vT * vec2(${head.repeat.map((v) => v.toFixed(3)).join(', ')}));`;
// shape of a tree: bark and twigs in one material
function leafy(m, d, lit) {
  const { head } = d;
  m.customProgramCacheKey = () => `tree-${lit}-${head.repeat}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tAtlas: { value: d.atlas }, tBark: { value: d.bark }, uUv: { value: head.uvMax }, uSunDir: U.uSunDir, uTime: U.uTime });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n varying vec2 vT; varying float vCard; varying vec3 vP; attribute float lean; uniform float uUv, uTime;`)
      .replace('#include <begin_vertex>', `vec3 transformed = position / 5000.0; vT = uv * uUv; vCard = lean;
        { vec3 at = instanceMatrix[3].xyz; float w = transformed.y * transformed.y * 0.0022; transformed.x += w * sin(uTime * 1.1 + at.x * 0.3 + transformed.z); transformed.z += w * sin(uTime * 0.9 + at.z * 0.3 + transformed.x); vP = (instanceMatrix * vec4(transformed, 1.0)).xyz; }`);
    let f = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec2 vT; varying float vCard; varying vec3 vP; uniform sampler2D tAtlas, tBark; uniform vec3 uSunDir;');
    if (lit) f = f.replace('#include <color_fragment>', `${PICK(head)}
        vec3 tint = vec3(1.0);
        #ifdef USE_COLOR
          tint = vColor;
        #endif
        if (card) { float through = pow(max(dot(normalize(vP - cameraPosition), uSunDir), 0.0), 3.0); q.rgb *= tint * (1.25 + 0.9 * through); }
        diffuseColor.rgb *= q.rgb;`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    else f = f.replace('#include <map_fragment>', PICK(head));
    s.fragmentShader = f;
  };
  return m;
}
// the distant picture turns to the eye and is lit as a round crown
function flatTree(m, d) {
  const { width } = d.head;
  m.customProgramCacheKey = () => `tree-flat-${d.name}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tAtlas: { value: d.atlas } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec2 vT;')
      .replace('#include <beginnormal_vertex>', `vT = uv; vec2 e = cameraPosition.xz - instanceMatrix[3].xz; e /= max(length(e), 0.01); vec3 side = vec3(e.y, 0.0, -e.x); float sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz);
        vec3 objectNormal = normalize(side * (uv.x * 2.0 - 1.0) + vec3(0.0, uv.y * 1.5 - 0.65, 0.0) + vec3(e.x, 0.0, e.y) * 0.45);`)
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * objectNormal;')
      .replace('#include <begin_vertex>', 'vec3 transformed = position;')
      .replace('#include <project_vertex>', `vec4 at = vec4(instanceMatrix[3].xyz + side * ((uv.x - 0.5) * ${width.toFixed(3)}) * sx + vec3(0.0, uv.y * 5.35 * sy, 0.0), 1.0); vec4 mvPosition = viewMatrix * at; gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec2 vT; uniform sampler2D tAtlas;')
      .replace('#include <color_fragment>', 'vec4 q = texture2D(tAtlas, vec2(0.5 + vT.x * 0.5, vT.y)); if (q.a < 0.36) discard;\n #ifdef USE_COLOR\n q.rgb *= mix(vec3(1.0), vColor, step(q.r, q.g));\n #endif\n diffuseColor.rgb *= q.rgb * 1.8;');
  };
  return m;
}

// list: [x, z, height?]. Returns what to call when the player moves: (x, z, near)
export function plant(list, kinds, world, scene, rnd) {
  const c = new THREE.Color(), o = new THREE.Object3D(), all = kinds.map(() => []);
  for (const [x, z, h] of list) {
    // tall slim crowns are poplars; the rest is mixed in groups
    const s = h ? Math.min(4.2, Math.max(0.7, h / 5.3)) : 0.9 + rnd() * 0.8, w = Math.min(s, 0.6 * s + 0.7) * (0.9 + rnd() * 0.25), patch = Math.abs(Math.sin(Math.floor(x / 45) * 12.9 + Math.floor(z / 45) * 78.2) * 43758.5) % 1;
    const k = s > 2 && kinds[0].name === 'poplar' && rnd() < 0.5 ? 0 : Math.floor((rnd() < 0.65 ? patch : rnd()) * kinds.length);
    o.position.set(x, world.relief.at(x, z) - 0.08, z); o.rotation.y = rnd() * 6.283; o.scale.set(w, s, w); o.updateMatrix();
    all[k].push({ x, z, m: o.matrix.clone(), c: c.setHSL(0.2 + rnd() * 0.09, 0.3 * rnd(), 0.72 + rnd() * 0.22).clone() });
  }
  const sets = kinds.map((d, i) => {
    const mine = all[i], n = mine.length; if (!n) return null;
    const lean = new THREE.BufferAttribute(Float32Array.from({ length: d.head.verts }, (_, j) => (d.near.attributes.normal.array[j * 4 + 3] > 0 ? 1 : 0)), 1);
    d.near.setAttribute('lean', lean); d.far.setAttribute('lean', lean);
    const mk = (g, m, max) => { const q = new THREE.InstancedMesh(g, m, Math.min(n, max)); q.setColorAt(0, c.set(0xffffff)); q.frustumCulled = false; q.count = 0; q.receiveShadow = true; scene.add(q); return q; };
    const mat = leafy(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), d, true);
    const near = mk(d.near, mat, 60), far = mk(d.far, mat, 500), flat = mk(new THREE.PlaneGeometry(1, 1), flatTree(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), d), n);
    flat.receiveShadow = false;
    // shadows are thrown by the simpler shape alone
    const shade = mk(d.far, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), 300);
    shade.castShadow = true; shade.customDepthMaterial = leafy(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), d, false);
    return { mine, near, far, flat, shade };
  }).filter(Boolean);
  return (x, z, reach) => {
    const a = reach * 0.3, b = Math.max(25, reach);
    for (const { mine, near, far, flat, shade } of sets) {
      for (const q of [near, far, flat, shade]) q.count = 0;
      const put = (q, t) => { if (q.count >= q.instanceMatrix.count) return false; q.setMatrixAt(q.count, t.m); q.setColorAt(q.count++, t.c); return true; };
      for (const t of mine) {
        const d = Math.hypot(t.x - x, t.z - z);
        if (d < 85) put(shade, t);
        if (!((d < a && put(near, t)) || (d < b && put(far, t)))) put(flat, t);
      }
      for (const q of [near, far, flat, shade]) { q.visible = q.count > 0; q.instanceMatrix.needsUpdate = q.instanceColor.needsUpdate = true; }
    }
  };
}
