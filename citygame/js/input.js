// One set of controls for keyboard, mouse and touch.
export class Input {
  constructor() {
    this.keys = new Set(); this.stick = [0, 0]; this.held = new Set();
    this.look = [0, 0]; this.onAct = () => {}; this.onHit = () => {}; this.onJump = () => {};
    window.addEventListener('keydown', (e) => {
      if (e.target.closest?.('input')) return;
      if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
      if (!e.repeat && (e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'Enter')) this.onAct();
      if (!e.repeat && e.code === 'Space') this.onJump();
      if (!e.repeat && e.code === 'KeyQ') this.onHit();
      if (!e.repeat && e.code === 'KeyM') document.querySelector('#sound').click();
      if (!e.repeat && e.code === 'KeyR') document.querySelector('#radio').click();
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.reset());
    document.addEventListener('visibilitychange', () => this.reset());
    // iOS: no page zoom and no text loupe during the game
    for (const t of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(t, (e) => { if (!e.target.closest('#map,input')) e.preventDefault(); });
  }
  reset() { this.keys.clear(); this.held.clear(); this.stick = [0, 0]; this.release?.(); document.querySelectorAll('.pad.on').forEach((b) => b.classList.remove('on')); }

  attach(view, base, knob) {
    let look = null, move = null;
    const R = 52;
    this.release = () => { look = move = null; base.classList.remove('on'); base.style.left = base.style.top = ''; knob.style.transform = ''; };
    view.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      view.setPointerCapture(e.pointerId);
      const left = e.pointerType !== 'mouse' && e.clientX < window.innerWidth * 0.45 && e.clientY > window.innerHeight * 0.3;
      if (left && !move) {
        move = { id: e.pointerId, x: e.clientX, y: e.clientY };
        base.style.left = `${e.clientX}px`; base.style.top = `${e.clientY}px`; base.classList.add('on');
      } else if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    view.addEventListener('pointermove', (e) => {
      if (look?.id === e.pointerId) {
        this.look[0] += e.clientX - look.x; this.look[1] += e.clientY - look.y;
        look.x = e.clientX; look.y = e.clientY;
      } else if (move?.id === e.pointerId) {
        let x = (e.clientX - move.x) / R, y = (e.clientY - move.y) / R;
        const l = Math.hypot(x, y);
        if (l > 1) { x /= l; y /= l; }
        this.stick = [x, -y];
        knob.style.transform = `translate(${x * R}px,${y * R}px)`;
      }
    });
    const end = (e) => {
      if (look?.id === e.pointerId) look = null;
      if (move?.id === e.pointerId) { this.stick = [0, 0]; this.release(); }
    };
    view.addEventListener('pointerup', end); view.addEventListener('pointercancel', end);
  }

  button(el, name) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('on');
      if (name === 'act') this.onAct(); else if (name === 'hit') this.onHit(); else if (name === 'jump') this.onJump(); else this.held.add(name);
    });
    const up = () => { el.classList.remove('on'); this.held.delete(name); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }

  has(...c) { return c.some((k) => this.keys.has(k)); }
  axis() {
    const x = this.has('KeyD', 'ArrowRight') - this.has('KeyA', 'ArrowLeft'), y = this.has('KeyW', 'ArrowUp') - this.has('KeyS', 'ArrowDown');
    if (!x && !y) return this.stick;
    const l = Math.hypot(x, y);
    return [x / l, y / l];
  }
  car() {
    const k = this.has('KeyW', 'ArrowUp') - this.has('KeyS', 'ArrowDown'), b = this.held.has('gas') - this.held.has('brake');
    const s = this.has('KeyD', 'ArrowRight') - this.has('KeyA', 'ArrowLeft');
    return { gas: Math.max(-1, Math.min(1, k + b)), steer: s || this.stick[0], hand: this.has('Space') || this.held.has('hand') };
  }
  takeLook() { const l = this.look; this.look = [0, 0]; return l; }
}
