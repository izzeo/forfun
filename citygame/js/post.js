// The camera: the scene is drawn into a picture with real brightness, then
// ambient shade, haze, light shafts, glow, motion blur and film tones are added.
// Before that a second camera under the road draws what wet asphalt mirrors.
// Alpha of that picture is a note from the materials: 2 means a car; cars are
// blurred by their own movement, so the player's one stays sharp.
import * as THREE from '../vendor/three.module.min.js';
import { U } from './look.js';

const VERT = 'varying vec2 uv0; void main() { uv0 = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const POS = `uniform sampler2D tDepth; uniform mat4 uInv; uniform vec3 uEye;
  vec3 at(vec2 uv, float d) { vec4 q = uInv * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return q.xyz / q.w; }
  float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

export class Camera2 {
  constructor(renderer) {
    this.r = renderer;
    this.cars = Array.from({ length: 6 }, () => ({ at: new THREE.Vector4(), move: new THREE.Vector3() }));      // nearest moving cars: x, y, z, size; step since the last frame
    this.under = new THREE.PerspectiveCamera(); this.hidden = null; this.flat = new THREE.Vector3(0, 1, 0);
    renderer.toneMapping = THREE.NoToneMapping;       // the film curve is applied at the very end
    this.cam = new THREE.Camera();
    this.tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)));
    this.tri.frustumCulled = false;
    this.stage = new THREE.Scene(); this.stage.add(this.tri);
    const common = { tDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uVP: { value: new THREE.Matrix4() }, uOld: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uTexel: { value: new THREE.Vector2() } };
    this.u = common;
    const pass = (uniforms, frag) => new THREE.ShaderMaterial({ uniforms: { ...common, ...U, ...uniforms }, vertexShader: VERT, fragmentShader: `varying vec2 uv0;\n${frag}`, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
    const tex = () => ({ value: null }), num = (v = 0) => ({ value: v }), near = { value: new THREE.Vector2(0.3, 34000) };
    // darkness in corners, from depth only
    this.ao = pass({ uTan: { value: new THREE.Vector2() }, uNear: near }, `uniform sampler2D tDepth; uniform vec2 uTexel, uTan, uNear;
      // positions as the camera sees them: world coordinates are too coarse for such small steps
      vec3 at(vec2 uv) { uv = (floor(uv / uTexel) + 0.5) * uTexel; float z = texture2D(tDepth, uv).r * 2.0 - 1.0; z = 2.0 * uNear.x * uNear.y / (uNear.y + uNear.x - z * (uNear.y - uNear.x)); return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
      void main() {
        gl_FragColor = vec4(1.0); vec2 uv = uv0 + uTexel * 0.25; vec3 p = at(uv); float far = -p.z; if (far > 70.0) return;
        vec2 X = vec2(uTexel.x, 0.0), Y = vec2(0.0, uTexel.y);
        vec3 a = at(uv + X) - p, b = p - at(uv - X), c = at(uv + Y) - p, e = p - at(uv - Y), n = normalize(cross(dot(a, a) < dot(b, b) ? a : b, dot(c, c) < dot(e, e) ? c : e));
        vec2 g = gl_FragCoord.xy - 0.5; float s = 0.0, turn = (mod(g.x, 4.0) * 4.0 + mod(mod(g.x, 2.0) * 2.0 + g.y, 4.0)) / 16.0 * 6.283, R = 0.75;
        vec2 r = R / (far * uTan * 2.0);
        for (int i = 0; i < 9; i++) {
          float k = (float(i) + 0.5) / 9.0, t = turn + float(i) * 2.4; vec3 v = at(uv + vec2(cos(t), sin(t)) * r * k) - p; float l = length(v);
          s += max(0.0, dot(n, v) / (l + 1e-4) - 0.12) * smoothstep(R * 1.6, R * 0.5, l);
        }
        gl_FragColor = vec4(vec3(mix(1.0 - min(0.75, s / 9.0 * 1.9), 1.0, smoothstep(40.0, 70.0, far))), 1.0);
      }`);
    // ambient shade and haze that lies near the ground
    this.mix = pass({ tCol: tex(), tAO: tex(), uAO: num(1), uMist: num(0), uBase: num(0), uNear: near }, `${POS}
      uniform sampler2D tCol, tAO; uniform mat4 uVP; uniform vec2 uTexel, uNear; uniform float uAO, uMist, uBase; uniform vec3 uHorL, uSunDir, uSunCol;
      void main() {
        vec4 c = texture2D(tCol, uv0); float d = texture2D(tDepth, uv0).r;
        if (d >= 1.0) { gl_FragColor = c; return; }
        vec3 p = at(uv0, d), v = p - uEye; float far = length(v); v /= far; float thick = far * far / (far + 70.0);      // what is near stays clear
        if (uAO > 0.0) { float a = 0.0; for (int i = 0; i < 4; i++) a += texture2D(tAO, uv0 + (vec2(i & 1, i >> 1) * 2.0 - 1.0) * uTexel * 2.0).r; c.rgb *= mix(1.0, a * 0.25, uAO); }
        float b = 0.055, dy = p.y - uEye.y, h0 = exp(-b * max(0.0, uEye.y - uBase)), f = uMist * h0 * thick * (abs(dy) < 0.5 ? 1.0 - 0.5 * b * dy : (1.0 - exp(-b * dy)) / (b * dy));
        float s = max(dot(v, uSunDir), 0.0);
        c.rgb = mix(c.rgb, uHorL * 0.85 + uSunCol * (0.7 * pow(s, 5.0) + 0.5 * pow(s, 40.0)), min(0.72, 1.0 - exp(-max(0.0, f))));
        gl_FragColor = c;
      }`);
    // what is brighter than white, and the open sky near the sun for the shafts
    this.bright = pass({ tCol: tex() }, `${POS} uniform sampler2D tCol; uniform vec2 uTexel; uniform vec3 uSunDir;
      void main() {
        vec3 c = vec3(0.0);
        for (int i = 0; i < 4; i++) { vec3 q = min(texture2D(tCol, uv0 + (vec2(i & 1, i >> 1) * 2.0 - 1.0) * uTexel).rgb, vec3(14.0)); float l = max(q.r, max(q.g, q.b)); c += q * max(0.0, l - 3.8) / max(l, 1e-4) * 0.25; }
        float d = texture2D(tDepth, uv0).r, s = max(dot(normalize(at(uv0, d) - uEye), uSunDir), 0.0);
        gl_FragColor = vec4(c, d >= 1.0 ? pow(s, 24.0) : 0.0);
      }`);
    this.blur = pass({ tCol: tex(), uStep: { value: new THREE.Vector2() } }, `uniform sampler2D tCol; uniform vec2 uStep;
      void main() { vec4 c = texture2D(tCol, uv0) * 0.227; c += (texture2D(tCol, uv0 + uStep * 1.385) + texture2D(tCol, uv0 - uStep * 1.385)) * 0.3162; c += (texture2D(tCol, uv0 + uStep * 3.231) + texture2D(tCol, uv0 - uStep * 3.231)) * 0.0703; gl_FragColor = c; }`);
    this.rays = pass({ tCol: tex(), uSun: { value: new THREE.Vector2() } }, `uniform sampler2D tCol; uniform vec2 uSun; float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main() { vec2 s = (uSun - uv0) / 20.0, q = uv0 + s * dither(gl_FragCoord.xy); float a = 0.0, w = 1.0; for (int i = 0; i < 20; i++) { a += texture2D(tCol, q).a * w; w *= 0.95; q += s; } gl_FragColor = vec4(vec3(a / 12.8), 1.0); }`);
    this.film = pass({ tCol: tex(), tB1: tex(), tB2: tex(), tB3: tex(), tRays: tex(), uBlur: num(0), uRays: num(0), uMine: num(0), uCar: { value: this.cars.map((c) => c.at) }, uMove: { value: this.cars.map((c) => c.move) } }, `${POS}
      uniform sampler2D tCol, tB1, tB2, tB3, tRays; uniform mat4 uOld; uniform float uBlur, uRays, uMine; uniform vec4 uCar[6]; uniform vec3 uMove[6]; uniform vec3 uSunCol;
      vec3 film(vec3 c) {
        c = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * (c / 0.6);
        c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.432951) + 0.238081);
        return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0);
      }
      void main() {
        vec4 c = texture2D(tCol, uv0);
        if (uBlur > 0.0) { bool car = c.a > 1.5, still = false;
          vec3 p = at(uv0, texture2D(tDepth, uv0).r); if (car) for (int i = 0; i < 6; i++) { vec3 o = p - uCar[i].xyz; if (dot(o, o) < uCar[i].w) { p -= uMove[i]; still = i == 0 && uMine > 0.5; break; } }
          vec4 q = uOld * vec4(p, 1.0); vec2 v = (uv0 - (q.xy / q.w * 0.5 + 0.5)) * uBlur; float l = length(v); v *= min(1.0, 0.035 / max(l, 1e-5));
          if (!still && l > 0.0012 && q.w > 0.0) {
            vec3 s = c.rgb; float n = 1.0, j = dither(gl_FragCoord.xy) - 0.5;
            for (int i = 0; i < 7; i++) { vec4 t = texture2D(tCol, uv0 + v * ((float(i) + 0.5 + j) / 7.0 - 0.5)); if ((t.a > 1.5) == car) { s += t.rgb; n += 1.0; } }
            c.rgb = s / n;
          }
        }
        c.rgb += texture2D(tB1, uv0).rgb * 0.35 + texture2D(tB2, uv0).rgb * 0.3 + texture2D(tB3, uv0).rgb * 0.3;
        if (uRays > 0.0) { float d = length(at(uv0, texture2D(tDepth, uv0).r) - uEye); c.rgb += uSunCol * texture2D(tRays, uv0).r * uRays * mix(0.12, 1.0, smoothstep(6.0, 140.0, d)); }      // shafts hang in the air between, not on what is near
        vec2 e = uv0 - 0.5; c.rgb *= 1.0 - 0.55 * dot(e, e);
        c.rgb = film(c.rgb); c.rgb = mix(1.055 * pow(c.rgb, vec3(0.41667)) - 0.055, c.rgb * 12.92, step(c.rgb, vec3(0.0031308)));
        gl_FragColor = vec4(c.rgb + (dither(gl_FragCoord.xy) - 0.5) / 200.0, dot(c.rgb, vec3(0.3, 0.59, 0.11)));
      }`);
    // Bright light against a dark edge leaves steps that multisampling cannot hide: the finished picture is smoothed along its edges.
    this.edge = pass({ tCol: tex() }, `uniform sampler2D tCol; uniform vec2 uTexel;
      void main() {
        vec2 t = uTexel; vec4 c = texture2D(tCol, uv0); float m = c.a, a = texture2D(tCol, uv0 - t).a, b = texture2D(tCol, uv0 + vec2(t.x, -t.y)).a, d = texture2D(tCol, uv0 + vec2(-t.x, t.y)).a, e = texture2D(tCol, uv0 + t).a;
        float lo = min(m, min(min(a, b), min(d, e))), hi = max(m, max(max(a, b), max(d, e)));
        if (hi - lo > max(0.04, hi * 0.1)) {
          vec2 v = vec2(d + e - a - b, a + d - b - e); v = clamp(v / (min(abs(v.x), abs(v.y)) + max((a + b + d + e) * 0.03, 0.008)), -8.0, 8.0) * t;
          vec4 p = 0.5 * (texture2D(tCol, uv0 - v / 6.0) + texture2D(tCol, uv0 + v / 6.0)), q = p * 0.5 + 0.25 * (texture2D(tCol, uv0 - v * 0.5) + texture2D(tCol, uv0 + v * 0.5));
          c = q.a < lo || q.a > hi ? p : q;
        }
        gl_FragColor = vec4(c.rgb, 1.0);
      }`);
  }

  size(level) {
    const s = this.r.getDrawingBufferSize(new THREE.Vector2());
    for (const t of this.all || []) t.dispose();
    this.q = level;
    const make = (k, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, Math.round(s.x / k)), Math.max(2, Math.round(s.y / k)), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.scene = make(1, { depthBuffer: true, samples: level.samples });
    this.scene.depthTexture = new THREE.DepthTexture(s.x, s.y, THREE.UnsignedIntType);
    this.mirror = level.mirror ? make(1 / level.mirror, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }) : null;
    this.done = make(1, { type: THREE.UnsignedByteType }); this.a = make(1); this.half = level.ao ? make(2) : null;
    this.b = [4, 8, 16].map((k) => [make(k), make(k)]); this.ray = level.rays ? make(4) : null;
    this.all = [this.scene, this.a, this.done, this.mirror, this.half, this.ray, ...this.b.flat()].filter(Boolean);
    this.u.uTexel.value.set(1 / s.x, 1 / s.y);
  }
  // what the wet road mirrors: the same scene from below the road plane, without the ground itself
  reflect(scene, camera, at, n) {
    const on = this.mirror && U.uWet.value > 0;
    U.uMirror.value = on ? 1 : 0; U.tMirror.value = this.mirror?.texture || null;
    if (!on) return false;
    const c = this.under, v = new THREE.Vector3(), w = this.flat.lerp(n, 0.15).normalize(), d = w.dot(at), side = (p) => p.addScaledVector(w, -2 * (w.dot(p) - d));
    if (w.dot(camera.position) - d < 0.05) { U.uMirror.value = 0; return false; }
    const look = camera.getWorldDirection(new THREE.Vector3()).add(camera.position);
    c.position.copy(side(v.copy(camera.position))); c.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(w); c.lookAt(side(look));
    c.projectionMatrix.copy(camera.projectionMatrix); c.updateMatrixWorld();
    U.uMirVP.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); U.uMirPlane.value.set(w.x, w.y, w.z, d);
    // the near side of the view is cut along the road
    const P = c.projectionMatrix.elements, pl = new THREE.Plane(w.clone(), -d - 0.02).applyMatrix4(c.matrixWorldInverse), k = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant);
    const q = new THREE.Vector4((Math.sign(k.x) + P[8]) / P[0], (Math.sign(k.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); k.multiplyScalar(2 / k.dot(q));
    P[2] = k.x; P[6] = k.y; P[10] = k.z + 1; P[14] = k.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    this.hidden ??= (() => { const l = []; scene.traverse((m) => m.userData.ground && l.push(m)); return l; })();
    const was = this.hidden.map((m) => m.visible); this.hidden.forEach((m) => { m.visible = false; });
    U.tMirror.value = null; this.r.setRenderTarget(this.mirror); this.r.render(scene, c); U.tMirror.value = this.mirror.texture;
    this.hidden.forEach((m, i) => { m.visible = was[i]; });
    return true;
  }
  run(mat, to) { this.tri.material = mat; this.r.setRenderTarget(to); this.r.render(this.stage, this.cam); }

  // look for this frame: { mist, blur, at: a point of the road, up: its slope }
  render(scene, camera, { mist = 0, blur = 0, at, up, mine = false } = {}) {
    const { u, r, q } = this;
    r.info.autoReset = false; r.info.reset();
    camera.updateMatrixWorld();
    const drawn = this.reflect(scene, camera, at, up);      // shadows are drawn with it, no need to repeat
    r.shadowMap.autoUpdate = !drawn; r.setRenderTarget(this.scene); r.render(scene, camera); r.shadowMap.autoUpdate = true;
    u.uVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); u.uInv.value.copy(u.uVP.value).invert(); u.uEye.value.copy(camera.position); u.tDepth.value = this.scene.depthTexture;
    const m = this.mix.uniforms, P = camera.projectionMatrix.elements; m.uNear.value.set(camera.near, camera.far);
    if (q.ao) { this.ao.uniforms.uTan.value.set(1 / P[0], 1 / P[5]); this.run(this.ao, this.half); }
    m.tCol.value = this.scene.texture; m.tAO.value = this.half?.texture || null; m.uAO.value = q.ao ? 0.9 : 0; m.uMist.value = mist; m.uBase.value = at.y;
    this.run(this.mix, this.a);
    this.bright.uniforms.tCol.value = this.a.texture; this.run(this.bright, this.b[0][0]);
    if (this.ray) {
      const s = this.s ??= new THREE.Vector4(), d = U.uSunDir.value; s.set(d.x, d.y, d.z, 0).applyMatrix4(u.uVP.value);
      const on = s.w > 0.05; this.film.uniforms.uRays.value = on ? 0.6 * Math.min(1, s.w * 2) : 0;
      if (on) { this.rays.uniforms.tCol.value = this.b[0][0].texture; this.rays.uniforms.uSun.value.set(s.x / s.w / 2 + 0.5, s.y / s.w / 2 + 0.5); this.run(this.rays, this.ray); }
    } else this.film.uniforms.uRays.value = 0;
    const B = this.blur.uniforms;
    let from = this.b[0][0];
    for (const [x, y] of this.b) {
      B.tCol.value = from.texture; B.uStep.value.set(1 / x.width, 0); this.run(this.blur, from === x ? y : x);
      if (from === x) { B.tCol.value = y.texture; B.uStep.value.set(0, 1 / x.height); this.run(this.blur, x); from = x; } else { B.tCol.value = x.texture; B.uStep.value.set(0, 1 / x.height); this.run(this.blur, y); from = y; }
    }
    const f = this.film.uniforms; f.tCol.value = this.a.texture; f.tB1.value = this.b[0][0].texture; f.tB2.value = this.b[1][1].texture; f.tB3.value = this.b[2][1].texture; f.tRays.value = this.ray?.texture || null; f.uBlur.value = q.blur ? blur : 0; f.uMine.value = mine ? 1 : 0;      // the car being driven is never blurred
    this.run(this.film, this.done); this.edge.uniforms.tCol.value = this.done.texture; this.run(this.edge, null);
    u.uOld.value.copy(u.uVP.value);
  }
}
