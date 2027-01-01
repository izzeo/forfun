// Things that fly and burn: glass and metal bits, smoke, fire, a blast.
import * as THREE from '../vendor/three.module.min.js';

const BITS = 170, PUFFS = 130, rand = (a, b) => a + Math.random() * (b - a);

export class Fx {
  constructor(scene, floor, wheel) {      // wheel: the parts of a car wheel, [geometry, material]
    this.floor = floor; this.bits = []; this.puffs = []; this.nb = this.np = 0; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3(); this.c = new THREE.Color();
    // one solid for metal and glass, one for lost wheels
    const solid = (g, n, o = {}) => { const k = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.3, ...o }), n); k.frustumCulled = false; k.castShadow = true; k.count = 0; k.visible = false; k.setColorAt(0, this.c.set(0xffffff)); scene.add(k); return k; };
    this.solid = solid(new THREE.BoxGeometry(1, 1, 1), BITS); this.tyres = wheel.map(([g, m]) => { const k = new THREE.InstancedMesh(g, m, 12); k.frustumCulled = false; k.castShadow = true; k.count = 0; k.visible = false; scene.add(k); return k; });
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (k, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    this.at = at('at', 4); this.tone = at('tone', 4); this.twist = at('twist', 2);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: 'attribute vec4 at, tone; attribute vec2 twist; varying vec4 vTone; varying vec2 q; varying float seed; void main() { vTone = tone; seed = twist.y; q = position.xy; float s = sin(twist.x), c = cos(twist.x); vec4 p = viewMatrix * vec4(at.xyz, 1.0); p.xy += mat2(c, s, -s, c) * position.xy * at.w; gl_Position = projectionMatrix * p; }',
      // tone: colour and how solid; brightness above one means fire, which adds light instead of hiding
      fragmentShader: `varying vec4 vTone; varying vec2 q; varying float seed; float n(vec2 p) { return sin(p.x * 3.1 + seed) * sin(p.y * 2.7 - seed * 1.7) * 0.5 + sin(p.x * 6.3 - p.y * 4.1 + seed * 2.3) * 0.3 + sin(p.y * 9.1 + p.x * 7.7 + seed) * 0.2; }
        void main() { float r = length(q) + n(q * 1.6) * 0.22, a = smoothstep(1.0, 0.25, r) * vTone.a; if (a < 0.004) discard; float hot = step(1.01, max(vTone.r, vTone.g)); gl_FragColor = vec4(vTone.rgb * a, a * (1.0 - hot * 0.75)); }` });
    this.smoke = new THREE.Mesh(g, mat); this.smoke.frustumCulled = false; this.smoke.renderOrder = 60; this.smoke.visible = false; scene.add(this.smoke);
  }

  bit(x, y, z, vx, vy, vz, size, color, life = 14, tyre = false) {
    const b = { x, y, z, vx, vy, vz, size, color, life, tyre, a: rand(0, 6), b: rand(0, 6), wa: rand(-12, 12), wb: rand(-12, 12), lie: false };
    if (this.bits.length >= BITS) this.bits.shift(); this.bits.push(b);
  }
  puff(x, y, z, o) { if (this.puffs.length >= PUFFS) this.puffs.shift(); this.puffs.push({ x, y, z, vx: 0, vy: 1, vz: 0, size: 0.4, grow: 0.6, tone: [0.3, 0.3, 0.3], solid: 0.4, life: 1.6, t: 0, a: rand(0, 6), w: rand(-0.6, 0.6), seed: rand(0, 50), ...o }); }

  // a crash: hit = { side, hard, lost, glass } from damage.js, (px, pz) the struck point
  crash(c, hit, px, pz, paint) {
    const y = c.y + 0.55, out = Math.hypot(px - c.x, pz - c.z) || 1, nx = (px - c.x) / out, nz = (pz - c.z) / out, n = Math.round(4 + hit.hard * 22);
    for (let i = 0; i < n; i++) { const m = i % 3; this.bit(px + rand(-0.4, 0.4), y + rand(-0.2, 0.3), pz + rand(-0.4, 0.4), c.vx * 0.5 + nx * rand(-1, 4) * (0.4 + hit.hard) + rand(-2, 2), rand(1, 4 + hit.hard * 4), c.vz * 0.5 + nz * rand(-1, 4) * (0.4 + hit.hard) + rand(-2, 2), m ? [rand(0.03, 0.12), 0.012, rand(0.05, 0.2)] : [rand(0.06, 0.2), rand(0.02, 0.05), rand(0.15, 0.6) * (0.4 + hit.hard)], m === 0 ? paint : m === 1 ? 0x222326 : 0x8d9398); }
    if (hit.glass) for (let i = 0; i < 26; i++) this.bit(c.x + rand(-0.6, 0.6), c.y + rand(0.9, 1.2), c.z + rand(-0.6, 0.6), c.vx * 0.6 + nx * rand(0, 4) + rand(-2, 2), rand(0.5, 4), c.vz * 0.6 + nz * rand(0, 4) + rand(-2, 2), [rand(0.015, 0.05), 0.008, rand(0.015, 0.05)], 0xcfe4e4, 9);
    for (const i of hit.lost) { const u = i % 2 ? -0.85 : 0.85, w = i < 2 ? 1.24 : -1.24, s = Math.sin(c.yaw), k = Math.cos(c.yaw); this.bit(c.x + u * k + w * s, c.y + 0.4, c.z - u * s + w * k, c.vx * 0.9 + u * k * 4, 3.5, c.vz * 0.9 - u * s * 4, 1, 0x151516, 25, true); }
    for (let i = 0; i < 3 + hit.hard * 5; i++) this.puff(px + rand(-0.3, 0.3), c.y + 0.4, pz + rand(-0.3, 0.3), { vx: rand(-1, 1), vy: rand(0.3, 1), vz: rand(-1, 1), size: 0.3, grow: 1.1, tone: [0.35, 0.33, 0.3], solid: 0.3, life: 1 });
  }
  blast(c, paint) {
    for (let i = 0; i < 16; i++) { const a = rand(0, 6.3), v = rand(1, 7); this.puff(c.x + Math.cos(a) * 0.6, c.y + 0.7, c.z + Math.sin(a) * 0.6, { vx: Math.cos(a) * v, vy: rand(1, 7), vz: Math.sin(a) * v, size: rand(0.7, 1.4), grow: 3.2, tone: [9, 3.4, 0.7], solid: 0.8, life: rand(0.45, 0.9), fade: [0.05, 0.045, 0.04] }); }
    for (let i = 0; i < 18; i++) { const a = rand(0, 6.3), v = rand(0.5, 3.5); this.puff(c.x + Math.cos(a), c.y + rand(0.5, 2), c.z + Math.sin(a), { vx: Math.cos(a) * v, vy: rand(1.5, 4.5), vz: Math.sin(a) * v, size: rand(0.8, 1.5), grow: 1.5, tone: [0.035, 0.032, 0.03], solid: 0.75, life: rand(2, 4) }); }
    for (let i = 0; i < 46; i++) { const a = rand(0, 6.3), v = rand(3, 13); this.bit(c.x, c.y + 0.8, c.z, Math.cos(a) * v, rand(4, 13), Math.sin(a) * v, [rand(0.06, 0.4), rand(0.015, 0.05), rand(0.1, 0.7)], i % 3 ? 0x171615 : paint, 12); }
    (c.dmg.wheels).forEach((w, i) => { if (w && i % 3 !== 1) { c.dmg.wheels[i] = false; const a = rand(0, 6.3); this.bit(c.x, c.y + 0.6, c.z, Math.cos(a) * 6, 8, Math.sin(a) * 6, 1, 0x101010, 25, true); } });
  }
  // what a hurt car gives off all the time
  trail(c, dt) {
    const d = c.dmg; if (!d || d.hp > 55 || (d.wreck && d.dead > 40)) return;
    const s = Math.sin(c.yaw), k = Math.cos(c.yaw), x = c.x + s * 1.35, z = c.z + k * 1.35, y = c.y + 0.85, hot = d.hp <= 0 && (!d.wreck || d.dead < 14), rate = hot ? 20 : d.wreck ? 5 : d.hp < 30 ? 9 : 4;
    if (Math.random() > rate * dt) return;
    const black = d.hp < 30 ? 0.05 : 0.5;
    if (hot && Math.random() < 0.62) this.puff(x - s * (d.wreck ? rand(0, 2.4) : rand(0, 0.6)) + rand(-0.45, 0.45), y - 0.1, z - k * (d.wreck ? rand(0, 2.4) : rand(0, 0.6)) + rand(-0.45, 0.45), { vy: rand(1.2, 2.4), size: rand(0.22, 0.42), grow: -0.12, tone: [7, 2.3, 0.4], solid: 0.65, life: rand(0.4, 0.8) });
    else this.puff(x + rand(-0.3, 0.3), y + (hot ? 0.7 : 0), z + rand(-0.3, 0.3), { vx: rand(-0.2, 0.5), vy: rand(1, 1.9), vz: rand(-0.2, 0.3), size: rand(0.18, 0.3), grow: 0.6, tone: [black, black, black], solid: d.hp < 30 ? 0.5 : 0.25, life: rand(1.5, 2.8) });
  }

  // light: brightness of the day, smoke has no light of its own
  update(dt, light = 1) {
    let n = 0, w = 0;
    this.bits = this.bits.filter((b) => (b.life -= dt) > 0);
    for (const b of this.bits) {
      if (!b.lie) {
        b.vy -= 15 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a += b.wa * dt; b.b += b.wb * dt;
        const low = this.floor(b.x, b.z, b.y + 0.6) + (b.tyre ? 0.3 : 0.02);
        if (b.y < low) { b.y = low; if (Math.abs(b.vy) < 1.2) { b.lie = Math.hypot(b.vx, b.vz) < 0.5; b.vy = 0; if (!b.tyre || b.lie) { b.a = 0; if (b.tyre) { b.b = 0; b.y -= 0.17; } } } else b.vy *= -0.38; const k = b.tyre ? 0.8 : 0.55; b.vx *= k; b.vz *= k; b.wa *= 0.5; b.wb *= 0.5; }
      }
      const s = Math.min(1, b.life);
      if (b.tyre) { if (w < 12) { this.m.compose(this.v.set(b.x, b.y, b.z), this.q.setFromEuler(this.e.set(b.a, b.b, b.lie ? Math.PI / 2 : 0)), this.s.setScalar(s)); for (const k of this.tyres) k.setMatrixAt(w, this.m); w++; } continue; }
      this.m.compose(this.v.set(b.x, b.y, b.z), this.q.setFromEuler(this.e.set(b.a, b.b, 0)), this.s.set(b.size[0] * s, b.size[1] * s, b.size[2] * s)); this.solid.setMatrixAt(n, this.m); this.solid.setColorAt(n++, this.c.set(b.color));
    }
    for (const [k, c] of [[this.solid, n], ...this.tyres.map((k) => [k, w])]) { k.count = c; k.visible = c > 0; if (c) { k.instanceMatrix.needsUpdate = true; if (k.instanceColor) k.instanceColor.needsUpdate = true; } }
    this.puffs = this.puffs.filter((p) => (p.t += dt) < p.life); let i = 0;
    for (const p of this.puffs) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const d = Math.exp(-1.3 * dt); p.vx *= d; p.vz *= d; p.size = Math.max(0.03, p.size + p.grow * dt); p.a += p.w * dt;
      const u = p.t / p.life, hot = p.tone[0] > 1, k = hot ? 1 - u * 0.6 : light;
      this.at.setXYZW(i, p.x, p.y, p.z, p.size); this.tone.setXYZW(i, p.tone[0] * k, p.tone[1] * k * (hot ? 1 - u * 0.4 : 1), p.tone[2] * k, p.solid * Math.min(1, u * 8) * (1 - u)); this.twist.setXY(i++, p.a, p.seed);
    }
    this.smoke.geometry.instanceCount = i; this.smoke.visible = i > 0; if (i) this.at.needsUpdate = this.tone.needsUpdate = this.twist.needsUpdate = true;
  }
}
