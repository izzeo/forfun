// The camera: the scene is drawn into a picture with real brightness, then
// reflections, haze, light shafts, glow, motion blur and film tones are added.
// Alpha of that picture is a note from the materials: below 1 - a wet surface
// that mirrors with strength 1 - a; 2 - a car, which must stay sharp.
import * as THREE from '../vendor/three.module.min.js';
import { U } from './look.js';

const VERT = 'varying vec2 uv0; void main() { uv0 = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const POS = `uniform sampler2D tDepth; uniform mat4 uInv; uniform vec3 uEye;
  vec3 at(vec2 uv, float d) { vec4 q = uInv * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return q.xyz / q.w; }
  float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

export class Camera2 {
  constructor(renderer) {
    this.r = renderer;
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
    // ambient shade, mirror of the wet road, haze that lies near the ground
    this.mix = pass({ tCol: tex(), tAO: tex(), uAO: num(1), uSteps: num(16), uMist: num(0), uBase: num(0), uNear: near }, `${POS}
      uniform sampler2D tCol, tAO; uniform mat4 uVP; uniform vec2 uTexel, uNear; uniform float uAO, uMist, uBase, uWet; uniform int uSteps; uniform vec3 uHorL, uSunDir, uSunCol;
      float dist(float d) { float z = d * 2.0 - 1.0; return 2.0 * uNear.x * uNear.y / (uNear.y + uNear.x - z * (uNear.y - uNear.x)); }
      void main() {
        vec4 c = texture2D(tCol, uv0); float d = texture2D(tDepth, uv0).r;
        if (d >= 1.0) { gl_FragColor = c; return; }
        vec3 p = at(uv0, d), v = p - uEye; float far = length(v); v /= far;
        if (uAO > 0.0) { float a = 0.0; for (int i = 0; i < 4; i++) a += texture2D(tAO, uv0 + (vec2(i & 1, i >> 1) * 2.0 - 1.0) * uTexel * 2.0).r; c.rgb *= mix(1.0, a * 0.25, uAO); }
        float k = 1.0 - c.a;
        if (k > 0.02 && uSteps > 0 && far < 140.0) {
          vec3 r = reflect(v, vec3(0.0, 1.0, 0.0)); float j = dither(gl_FragCoord.xy), t = 0.2 + 0.08 * j, was = 0.0, hit = -1.0;
          r = normalize(r + (1.0 - min(1.0, k * 2.0)) * 0.03 * vec3(j - 0.5, 0.0, fract(j * 7.0) - 0.5));
          for (int i = 0; i < 20; i++) {
            if (i >= uSteps) break;
            vec4 q = uVP * vec4(p + r * t, 1.0); vec2 s = q.xy / q.w * 0.5 + 0.5;
            if (q.w < 0.0 || s.x < 0.0 || s.x > 1.0 || s.y > 1.0) break;
            float over = q.w - dist(texture2D(tDepth, s).r);
            if (over > 0.0 && over < 0.5 + t * 0.4) { hit = t; break; }
            was = t; t *= uSteps > 12 ? 1.44 : 1.8;
          }
          if (hit > 0.0) {
            float lo = was, hi = hit;
            for (int i = 0; i < 4; i++) { float m = (lo + hi) * 0.5; vec4 q = uVP * vec4(p + r * m, 1.0); if (q.w > dist(texture2D(tDepth, q.xy / q.w * 0.5 + 0.5).r)) hi = m; else lo = m; }
            vec4 q = uVP * vec4(p + r * hi, 1.0); vec2 s = q.xy / q.w * 0.5 + 0.5, e = smoothstep(vec2(0.0), vec2(0.08), s) * smoothstep(vec2(0.0), vec2(0.08), 1.0 - s);
            vec3 h = min(texture2D(tCol, s).rgb, vec3(1.3));
            c.rgb = mix(c.rgb, h, k * e.x * e.y);
          }
        }
        float b = 0.055, dy = p.y - uEye.y, h0 = exp(-b * max(0.0, uEye.y - uBase)), f = uMist * h0 * far * (abs(dy) < 0.5 ? 1.0 - 0.5 * b * dy : (1.0 - exp(-b * dy)) / (b * dy));
        float s = max(dot(v, uSunDir), 0.0);
        c.rgb = mix(c.rgb, uHorL * 0.85 + uSunCol * (0.7 * pow(s, 5.0) + 0.5 * pow(s, 40.0)), min(0.72, 1.0 - exp(-max(0.0, f))));
        gl_FragColor = c;
      }`);
    // what is brighter than white, and the open sky near the sun for the shafts
    this.bright = pass({ tCol: tex() }, `${POS} uniform sampler2D tCol; uniform vec2 uTexel; uniform vec3 uSunDir;
      void main() {
        vec3 c = vec3(0.0);
        for (int i = 0; i < 4; i++) { vec3 q = min(texture2D(tCol, uv0 + (vec2(i & 1, i >> 1) * 2.0 - 1.0) * uTexel).rgb, vec3(14.0)); float l = max(q.r, max(q.g, q.b)); c += q * max(0.0, l - 1.15) / max(l, 1e-4) * 0.25; }
        float d = texture2D(tDepth, uv0).r, s = max(dot(normalize(at(uv0, d) - uEye), uSunDir), 0.0);
        gl_FragColor = vec4(c, d >= 1.0 ? pow(s, 24.0) : 0.0);
      }`);
    this.blur = pass({ tCol: tex(), uStep: { value: new THREE.Vector2() } }, `uniform sampler2D tCol; uniform vec2 uStep;
      void main() { vec4 c = texture2D(tCol, uv0) * 0.227; c += (texture2D(tCol, uv0 + uStep * 1.385) + texture2D(tCol, uv0 - uStep * 1.385)) * 0.3162; c += (texture2D(tCol, uv0 + uStep * 3.231) + texture2D(tCol, uv0 - uStep * 3.231)) * 0.0703; gl_FragColor = c; }`);
    this.rays = pass({ tCol: tex(), uSun: { value: new THREE.Vector2() } }, `uniform sampler2D tCol; uniform vec2 uSun; float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main() { vec2 s = (uSun - uv0) / 20.0, q = uv0 + s * dither(gl_FragCoord.xy); float a = 0.0, w = 1.0; for (int i = 0; i < 20; i++) { a += texture2D(tCol, q).a * w; w *= 0.95; q += s; } gl_FragColor = vec4(vec3(a / 12.8), 1.0); }`);
    this.film = pass({ tCol: tex(), tB1: tex(), tB2: tex(), tB3: tex(), tRays: tex(), uBlur: num(0), uRays: num(0) }, `${POS}
      uniform sampler2D tCol, tB1, tB2, tB3, tRays; uniform mat4 uOld; uniform float uBlur, uRays; uniform vec3 uSunCol;
      vec3 film(vec3 c) {
        c = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * (c / 0.6);
        c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.432951) + 0.238081);
        return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0);
      }
      void main() {
        vec4 c = texture2D(tCol, uv0);
        if (uBlur > 0.0 && c.a < 1.5) {
          vec3 p = at(uv0, texture2D(tDepth, uv0).r); vec4 q = uOld * vec4(p, 1.0); vec2 v = (uv0 - (q.xy / q.w * 0.5 + 0.5)) * uBlur; float l = length(v); v *= min(1.0, 0.035 / max(l, 1e-5));
          if (l > 0.0012 && q.w > 0.0) {
            vec3 s = c.rgb; float n = 1.0, j = dither(gl_FragCoord.xy) - 0.5;
            for (int i = 0; i < 7; i++) { vec4 t = texture2D(tCol, uv0 + v * ((float(i) + 0.5 + j) / 7.0 - 0.5)); if (t.a < 1.5) { s += t.rgb; n += 1.0; } }
            c.rgb = s / n;
          }
        }
        c.rgb += texture2D(tB1, uv0).rgb * 0.35 + texture2D(tB2, uv0).rgb * 0.3 + texture2D(tB3, uv0).rgb * 0.3;
        if (uRays > 0.0) c.rgb += uSunCol * texture2D(tRays, uv0).r * uRays;
        vec2 e = uv0 - 0.5; c.rgb *= 1.0 - 0.55 * dot(e, e);
        c.rgb = film(c.rgb); c.rgb = mix(1.055 * pow(c.rgb, vec3(0.41667)) - 0.055, c.rgb * 12.92, step(c.rgb, vec3(0.0031308)));
        gl_FragColor = vec4(c.rgb + (dither(gl_FragCoord.xy) - 0.5) / 200.0, 1.0);
      }`);
  }

  size(level) {
    const s = this.r.getDrawingBufferSize(new THREE.Vector2());
    for (const t of this.all || []) t.dispose();
    this.q = level;
    const make = (k, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, Math.round(s.x / k)), Math.max(2, Math.round(s.y / k)), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.scene = make(1, { depthBuffer: true, samples: level.samples });
    this.scene.depthTexture = new THREE.DepthTexture(s.x, s.y, THREE.UnsignedIntType);
    this.a = make(1); this.half = level.ao ? make(2) : null;
    this.b = [4, 8, 16].map((k) => [make(k), make(k)]); this.ray = level.rays ? make(4) : null;
    this.all = [this.scene, this.a, this.half, this.ray, ...this.b.flat()].filter(Boolean);
    this.u.uTexel.value.set(1 / s.x, 1 / s.y);
  }
  run(mat, to) { this.tri.material = mat; this.r.setRenderTarget(to); this.r.render(this.stage, this.cam); }

  // look: { mist, base, blur } for this frame
  render(scene, camera, { mist = 0, base = 0, blur = 0 } = {}) {
    const { u, r, q } = this;
    r.info.autoReset = false; r.info.reset();
    r.setRenderTarget(this.scene); r.render(scene, camera);
    u.uVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); u.uInv.value.copy(u.uVP.value).invert(); u.uEye.value.copy(camera.position); u.tDepth.value = this.scene.depthTexture;
    const m = this.mix.uniforms, P = camera.projectionMatrix.elements; m.uNear.value.set(camera.near, camera.far);
    if (q.ao) { this.ao.uniforms.uTan.value.set(1 / P[0], 1 / P[5]); this.run(this.ao, this.half); }
    m.tCol.value = this.scene.texture; m.tAO.value = this.half?.texture || null; m.uAO.value = q.ao ? 0.9 : 0; m.uSteps.value = U.uWet.value > 0 ? q.mirror : 0; m.uMist.value = mist; m.uBase.value = base;
    this.run(this.mix, this.a);
    this.bright.uniforms.tCol.value = this.a.texture; this.run(this.bright, this.b[0][0]);
    if (this.ray) {
      const s = this.s ??= new THREE.Vector4(), d = U.uSunDir.value; s.set(d.x, d.y, d.z, 0).applyMatrix4(u.uVP.value);
      const on = s.w > 0.05; this.film.uniforms.uRays.value = on ? 0.75 * Math.min(1, s.w * 2) : 0;
      if (on) { this.rays.uniforms.tCol.value = this.b[0][0].texture; this.rays.uniforms.uSun.value.set(s.x / s.w / 2 + 0.5, s.y / s.w / 2 + 0.5); this.run(this.rays, this.ray); }
    } else this.film.uniforms.uRays.value = 0;
    const B = this.blur.uniforms;
    let from = this.b[0][0];
    for (const [x, y] of this.b) {
      B.tCol.value = from.texture; B.uStep.value.set(1 / x.width, 0); this.run(this.blur, from === x ? y : x);
      if (from === x) { B.tCol.value = y.texture; B.uStep.value.set(0, 1 / x.height); this.run(this.blur, x); from = x; } else { B.tCol.value = x.texture; B.uStep.value.set(0, 1 / x.height); this.run(this.blur, y); from = y; }
    }
    const f = this.film.uniforms; f.tCol.value = this.a.texture; f.tB1.value = this.b[0][0].texture; f.tB2.value = this.b[1][1].texture; f.tB3.value = this.b[2][1].texture; f.tRays.value = this.ray?.texture || null; f.uBlur.value = q.blur ? blur : 0;
    this.run(this.film, null);
    u.uOld.value.copy(u.uVP.value);
  }
}
