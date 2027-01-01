// Everything one hears: engine, tyres, steps, the city around, car radio. Recordings in sounds/, sources in credits.html.
import { onAir } from './motor.js';

const LOOPS = { skid: 1.9, city: 9, cars: 12.6, birds: 12.6, night: 9.9, fire: 9, river: 7.3, wind: 12.6 }, PAD = 0.25;      // seconds, as cut by tools/sounds.py
const SHOTS = ['start', 'pop', 'pop2', 'crash', 'crash2', 'splash', 'plop', 'door', 'horn', 'thud', 'punch0', 'punch1', 'heavy', 'swing', 'gasp0', 'gasp1', 'glass0', 'glass1', 'boom', 'boom2', 'dog', 'dog2', 'bird', 'bird2', 'hit0', 'hit1', 'hit2',
  ...[0, 1, 2, 3, 4].flatMap((i) => [`step${i}`, `grass${i}`])];
const song = (file, title, by, long) => ({ file, title, by, long });
export const STATIONS = [
  { name: 'Ночная', songs: [song('night-driving', 'Night Driving', 'HoliznaCC0', 131.4), song('back-in-the-80s', 'Back In The 80s', 'HoliznaCC0', 240)] },
  { name: 'Драйв', songs: [song('take-the-ride', 'Take the Ride', 'Bryan Teoh', 262), song('50-over-the-speed-limit', '50 Over The Speed Limit', 'HoliznaCC0', 130.7)] },
  { name: 'Восток', songs: [song('bollywood-groove', 'Bollywood Groove', 'Kevin MacLeod', 150.1), song('nomadic-sunset', 'Nomadic Sunset', 'Alexander Nakarada', 190.7)] },
];
const keep = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch { return null; } };
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), pick = (...l) => l[Math.floor(Math.random() * l.length)];
const url = (f) => new URL(`../sounds/${f}`, import.meta.url).href;

export class Sound {
  constructor() {
    this.muted = keep('citygame-muted') === true; this.station = clamp(keep('citygame-radio') ?? 0, -1, STATIONS.length - 1);
    this.buf = {}; this.loops = {}; this.ears = { x: 0, z: 0, yaw: 0 }; this.air = { city: 0, birds: 0, night: 0, river: 0, wind: 0 }; this.nextCall = 6; this.radioAt = null; this.failed = 0;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC({ latencyHint: 'interactive' }); } catch { return; }
    const c = this.ctx;
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 1;
    const guard = c.createDynamicsCompressor(); guard.threshold.value = -14; guard.ratio.value = 5; guard.release.value = 0.2;
    this.out.connect(guard).connect(c.destination);
    this.world = c.createGain(); this.world.connect(this.out);         // muffled while one sits in the car
    this.cabin = c.createBiquadFilter(); this.cabin.type = 'lowpass'; this.cabin.frequency.value = 18000; this.cabin.connect(this.world);
    // phones only let a page sound from inside a tap: pointerdown is not enough for them, so listen to all that count
    const wake = () => this.wake();
    for (const e of ['touchend', 'pointerup', 'click', 'keydown']) window.addEventListener(e, wake, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.radio?.pause(); c.suspend(); } else this.wake(); });
  }

  wake() {
    const c = this.ctx;
    if (!c || this.muted || document.hidden) return;
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch { /* iPhone only: sounds with the silent switch on */ }
    if (c.state !== 'running') c.resume().catch(() => {});
    if (!this.radio) {
      const a = this.radio = new Audio(); a.preload = 'none'; a.setAttribute('playsinline', '');
      this.tone = c.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 16000;
      this.radioOut = c.createGain(); this.radioOut.gain.value = 0;
      c.createMediaElementSource(a).connect(this.tone).connect(this.radioOut).connect(this.out);
      a.onended = () => this.tune();
      a.onplaying = () => { this.failed = 0; };
      a.onerror = () => { if (this.hush) return; if (this.failed++ < 2) setTimeout(() => this.tune(), 1500); else this.onTune?.('Радио сейчас не отвечает'); };
      // a silent moment inside the tap lets the radio start by itself later
      this.hush = true; a.src = 'data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==';
      const ready = () => { this.hush = false; if (this.radioAt) this.tune(); };
      a.play().then(ready, ready);
    } else if (this.radioAt && this.radio.paused && !this.hush) this.tune();
  }

  // fetch early, a car may be sat in at once
  async load() {
    if (!this.ctx || this.loading) return this.loading;
    const get = async (name, file) => {
      try {
        const r = await fetch(url(file)); if (!r.ok) throw new Error(r.status);
        const data = await r.arrayBuffer();
        this.buf[name] = await new Promise((ok, no) => this.ctx.decodeAudioData(data, ok, no));
      } catch (e) { console.warn('sound:', name, e?.message || e); }
    };
    return this.loading = (async () => {
      await Promise.all([get('low', 'engine-low.wav'), get('high', 'engine-high.wav'), get('start', 'start.mp3'), ...['step0', 'step1', 'door'].map((n) => get(n, n + '.mp3'))]);
      this.makeMotor();
      await Promise.all([...Object.keys(LOOPS), ...SHOTS].filter((n) => !this.buf[n]).map((n) => get(n, n + '.mp3')));
      for (const n of Object.keys(LOOPS)) this.loop(n, n === 'skid' ? this.out : this.cabin, n, PAD, LOOPS[n]);
      this.makeRoad();
    })();
  }

  loop(name, to, from = name, at = 0, long = 0) {
    if (!this.buf[from]) return null;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = this.buf[from]; s.loop = true; g.gain.value = 0;
    if (long) { s.loopStart = at; s.loopEnd = at + long; }
    s.connect(g).connect(to); s.start(0, at + Math.random() * (long || s.buffer.duration));
    return this.loops[name] = { rate: s.playbackRate, gain: g.gain };
  }

  makeMotor() {
    const c = this.ctx, drive = c.createWaveShaper(), curve = new Float32Array(1025);
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 512 - 1) * 2.2) * 0.8;
    drive.curve = curve;
    this.pipe = c.createBiquadFilter(); this.pipe.type = 'lowpass'; this.pipe.frequency.value = 600; this.pipe.Q.value = 0.8;
    const body = c.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 170; body.Q.value = 0.9; body.gain.value = 5;      // what a phone can still play of the bass
    this.motorOut = c.createGain(); this.motorOut.gain.value = 0;
    drive.connect(this.pipe).connect(body).connect(this.motorOut).connect(this.out);
    this.loop('low', drive); this.loop('high', drive);
  }

  // wheels on the road and air around the car: noise made here, louder with speed
  makeRoad() {
    const c = this.ctx, b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.5;
    this.buf.noise = b;
    this.roll = c.createBiquadFilter(); this.roll.type = 'lowpass'; this.roll.frequency.value = 300; this.roll.connect(this.out);
    const hiss = c.createBiquadFilter(); hiss.type = 'bandpass'; hiss.frequency.value = 3800; hiss.Q.value = 0.5; hiss.connect(this.out);
    this.loop('roll', this.roll, 'noise'); this.loop('wetRoad', hiss, 'noise');
  }

  set(p, v, t = 0.06) { p.setTargetAtTime(v, this.ctx.currentTime, t); }
  get live() { return !!this.ctx && !this.muted && this.ctx.state === 'running'; }

  // one short sound, optionally from a point of the street
  play(name, gain = 1, { rate = 1, x, z, far = 30, tone = 0 } = {}) {
    const b = this.buf[name], c = this.ctx;
    if (!b || !this.live || gain < 0.01) return;
    const s = c.createBufferSource(), g = c.createGain();
    s.buffer = b; s.playbackRate.value = rate; let end = s.connect(g);
    if (x !== undefined) {
      const dx = x - this.ears.x, dz = z - this.ears.z, d = Math.hypot(dx, dz);
      if (d > far) return;
      gain *= (1 - d / far) / (1 + d * 0.12);
      if (c.createStereoPanner && d > 0.5) { const p = c.createStereoPanner(); p.pan.value = clamp((-dx * Math.cos(this.ears.yaw) + dz * Math.sin(this.ears.yaw)) / d, -1, 1) * 0.8; end = end.connect(p); }
    }
    if (tone) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = tone; end = end.connect(f); }
    g.gain.value = gain; end.connect(this.out); s.start();
  }

  step(grass, hard = 1, at = {}) { this.play((grass ? 'grass' : 'step') + pick(0, 1, 2, 3, 4), (grass ? 0.25 : 0.45) * hard, { rate: 0.88 + Math.random() * 0.24, far: 11, ...at }); }
  pop() { this.play(pick('pop', 'pop', 'pop2'), 0.35 + Math.random() * 0.35, { rate: 0.75 + Math.random() * 0.5, tone: 2600 }); }
  hit(v) { if (v > 9) this.play(pick('crash', 'crash2'), clamp(v / 18, 0.4, 1)); if (v > 1.5) this.play(pick('hit0', 'hit1', 'hit2'), clamp(v / 12, 0.12, 0.9), { rate: 0.6 + Math.random() * 0.25 }); }

  fight(what, at) { this.play(what === 'punch' ? pick('punch0', 'punch1') : what === 'gasp' ? pick('gasp0', 'gasp1') : what, { swing: 0.4, gasp: 0.45 }[what] ?? 0.9, { rate: 0.9 + Math.random() * 0.2, x: at.x, z: at.z, far: 26 }); }
  glass(at) { this.play(pick('glass0', 'glass1'), 0.6, { x: at.x, z: at.z, far: 45 }); }
  boom(at) { this.play('boom', 1.5, { x: at.x, z: at.z, far: 260 }); this.play('boom2', 1, { x: at.x, z: at.z, far: 200, rate: 0.7 }); }
  enter() { this.play('door', 0.6); this.play('start', 0.42); this.cold = 1.1; }
  leave() { this.play('door', 0.7); }

  // every frame; `car` is null on foot
  update(dt, { x, z, yaw, car, motor, skid = 0, wet = false, soaked = false, dead = false, fire = 0, air }) {
    this.ears = { x, z, yaw };
    if (!this.live) return;
    const L = this.loops; this.cold = car ? Math.max(0, (this.cold || 0) - dt) : 0;
    if (this.motorOut) {
      const on = car && !soaked && !dead && !this.cold, r = motor.rpm, mix = clamp((r - 1900) / 2300), load = motor.load;
      this.set(this.motorOut.gain, on ? 0.13 + 0.2 * load + 0.1 * clamp(r / 7000) : 0, on ? 0.05 : 0.12);
      if (L.low) { this.set(L.low.rate, r / 1284, 0.03); this.set(L.low.gain, Math.cos(mix * Math.PI / 2)); }       // revs at which each loop was recorded
      if (L.high) { this.set(L.high.rate, r / 4390, 0.03); this.set(L.high.gain, Math.sin(mix * Math.PI / 2)); }
      this.set(this.pipe.frequency, 380 + r * 0.16 + load * (900 + r * 0.75), 0.05);      // open throttle is bright, a closed one dull
    }
    const v = car ? Math.hypot(car.vx, car.vz) : 0;
    if (L.skid) { this.set(L.skid.gain, soaked ? 0 : skid * (wet ? 0.55 : 1.1), 0.05); this.set(L.skid.rate, 0.82 + Math.min(0.35, v / 70)); }
    if (L.roll) { this.set(L.roll.gain, soaked ? 0 : clamp(v / 40) * 0.42, 0.15); this.set(this.roll.frequency, 180 + v * 22, 0.15); this.set(L.wetRoad.gain, wet && !soaked ? clamp(v / 30) * 0.13 : 0, 0.15); }
    if (L.fire) this.set(L.fire.gain, fire * 0.9, 0.3);
    if (air) for (const k of Object.keys(this.air)) this.air[k] = air[k] || 0;
    if (L.city) for (const [n, k, g] of [['city', 'city', 0.3], ['cars', 'city', 0.55], ['birds', 'birds', 0.5], ['night', 'night', 0.4], ['river', 'river', 0.5], ['wind', 'wind', 0.5]]) if (L[n]) this.set(L[n].gain, this.air[k] * g * (car ? 0.45 : 1), 0.8);
    this.set(this.cabin.frequency, car ? 1800 : 18000, 0.2);
    // something far away now and then
    if ((this.nextCall -= dt) < 0) {
      this.nextCall = 7 + Math.random() * 16;
      const a = Math.random() * 6.3, at = { x: x + Math.cos(a) * 20, z: z + Math.sin(a) * 20, far: 60, rate: 0.9 + Math.random() * 0.2 }, e = this.air;
      const n = Math.random() * (e.birds + e.night + e.city);
      if (n < e.birds) this.play(pick('bird', 'bird2'), 0.5, at); else if (n < e.birds + e.night) { const d = pick('dog', 'dog2'); for (let i = pick(1, 2, 3); i--;) setTimeout(() => this.play(d, 0.5, { ...at, tone: 1800 }), i * 420); } else this.play('horn', 0.35, { ...at, tone: 1500 });
    }
    // the radio plays on in the car one has left, until one walks away
    if (this.radio && this.radioAt) {
      const d = car ? 0 : Math.hypot(this.radioAt.x - x, this.radioAt.z - z);
      if (car) this.radioAt = car;
      if (d > 22) { this.radioAt = null; this.radio.pause(); } else { this.set(this.radioOut.gain, car ? 0.5 : 0.22 * (1 - d / 22) ** 2, 0.15); this.set(this.tone.frequency, car ? 16000 : 750, 0.15); }
    }
  }

  // ---- radio
  radioOn(car) { this.radioAt = car; if (this.station >= 0) this.tune(true); else this.radioAt = null; }
  nextStation(car) {
    this.station = this.station + 1 >= STATIONS.length ? -1 : this.station + 1; keep('citygame-radio', this.station);
    if (this.station < 0) { this.radio?.pause(); this.radioAt = null; this.onTune?.('Радио выключено'); } else {
      const c = this.ctx, g = c?.createGain();      // crackle between stations
      if (this.live && this.buf.noise) { const s = c.createBufferSource(); s.buffer = this.buf.noise; g.gain.value = 0.12; g.gain.setTargetAtTime(0, c.currentTime + 0.18, 0.05); s.connect(g).connect(this.out); s.start(0, Math.random()); s.stop(c.currentTime + 0.5); }
      this.radioAt = car; this.tune(true);
    }
    this.onStation?.();
  }
  tune(say = false) {
    const a = this.radio, st = STATIONS[this.station];
    if (!st || !this.radioAt) return;
    const now = () => onAir(st.songs, Date.now() / 1000), [i] = now(), s = st.songs[i];
    if (say) this.onTune?.(`${st.name}: ${s.by}, ${s.title}`);
    if (!a || this.hush || this.muted) return;
    const seek = () => { const [j, t] = now(); if (j === i && a.seekable.length && Math.abs(a.currentTime - t) > 2) a.currentTime = Math.min(t, a.duration - 1 || t); };
    const src = url(`radio/${s.file}.mp3`);
    if (a.src !== src) { a.src = src; a.addEventListener('loadedmetadata', seek, { once: true }); } else seek();
    a.play().catch(() => {});       // refused until the next tap, wake() tries again
  }

  mute(on) {
    this.muted = on; keep('citygame-muted', on);
    if (!this.ctx) return;
    this.out.gain.cancelScheduledValues(0); this.out.gain.value = on ? 0 : 1;
    if (on) { this.radio?.pause(); this.ctx.suspend(); try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch { /* not an iPhone */ } } else this.wake();
  }
}
