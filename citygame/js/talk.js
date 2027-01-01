// Words over people's heads: a few labels that follow those who speak.
import * as THREE from '../vendor/three.module.min.js';

export class Bubbles {
  constructor(box, camera, most = 3) { this.camera = camera; this.v = new THREE.Vector3(); this.list = Array.from({ length: most }, () => { const el = document.createElement('div'); el.className = 'say'; el.innerHTML = '<b></b><span></span>'; box.prepend(el); return { el, p: null, t: 0 }; }); }
  say(p, name, text, seconds) {
    const b = this.list.find((q) => q.p === p) || this.list.find((q) => !q.p) || this.list.reduce((a, q) => (q.t < a.t ? q : a));
    Object.assign(b, { p, who: p.who, t: seconds }); b.el.firstChild.textContent = name; b.el.lastChild.textContent = text; b.w = 0;
  }
  update(dt, me) {
    const W = window.innerWidth, H = window.innerHeight, set = [];
    for (const b of this.list) {
      const p = b.p; if (!p) continue; b.t -= dt;
      const d = Math.hypot(p.x - me.x, p.z - me.z);
      if (b.t <= 0 || !p.alive || p.who !== b.who || d > 24) { b.p = null; b.el.classList.remove('on'); continue; }
      this.v.set(p.x, p.y + (p.down > 0 ? 0.7 : 2.02), p.z).project(this.camera);
      const on = this.v.z < 1 && Math.abs(this.v.x) < 1.05 && Math.abs(this.v.y) < 1.05; b.el.classList.toggle('on', on); if (!on) continue;
      if (!b.w) { b.w = b.el.offsetWidth; b.h = b.el.offsetHeight; }
      const k = Math.max(0.78, Math.min(1, 1.1 - d / 45)), x = Math.max(b.w / 2 + 8, Math.min(W - b.w / 2 - 8, (this.v.x * 0.5 + 0.5) * W)); let y = Math.max(b.h + 8, (0.5 - this.v.y * 0.5) * H);
      for (const q of set) if (Math.abs(q.x - x) < (q.w + b.w) / 2 && Math.abs(q.y - y) < (q.h + b.h) / 2 + 4) y = q.y - q.h - 6;      // one over the other
      set.push({ x, y, w: b.w, h: b.h }); b.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%) scale(${k.toFixed(2)})`;
    }
  }
}
