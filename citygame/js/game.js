// The game itself: player, cars, passers-by, camera and the on-screen panel.
import * as THREE from '../vendor/three.module.min.js';
import { HALF, inRing } from './osm.js';
import { World, stepCar, carSpeed, collideCars, placePed, stepPed, turnTo, closest, CAR_AXLE } from './world.js';
import { settle, GROUPS } from './places.js';
import { sunAt, TIMES } from './light.js';
import { U } from './look.js';
import { People } from './people.js';
import { Crowd, invite } from './crowd.js';
import { newMotor, runMotor, squeal } from './motor.js';
import { STATIONS } from './sound.js';
import { buildCity, Cars, makeStage } from './scene.js';

const $ = (s) => document.querySelector(s);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const PEDS = 45, CARS = 26, STEP = 1 / 60, REACH = 3.6;

export function startGame(city, input, { heading = null, relief, far = null, photo = null, sat = null, guests = null, trees = null, sound = null } = {}) {
  const world = new World(city, relief), H = (x, z) => world.floor(x, z, me.y + 0.5, true);      // what the eye sees under it
  const { renderer, scene, camera, light, watch, hour, quality, shoot } = makeStage($('#view'));
  const places = settle(city, world);
  buildCity(city, world, scene, { far, photo, sat, trees });
  // the real hour of the place, or the one chosen with the button
  let time = 0;
  const showTime = () => hour(TIMES[time][1] || sunAt(city.lat, city.lon));
  time = TIMES.findIndex((t) => t[0] === 'Вечер'); $('#time').textContent = 'Вечер';      // low warm sun first, the real hour is one tap away
  showTime(); setInterval(() => time || showTime(), 60000);
  const setTime = (i) => { time = i % TIMES.length; $('#time').textContent = TIMES[time][0]; showTime(); };
  $('#time').onclick = () => setTime(time + 1);
  const setWet = (on) => { U.uWet.value = on ? 1 : 0; $('#wet').textContent = on ? 'Мокро' : 'Сухо'; };
  $('#wet').onclick = () => setWet(!U.uWet.value);
  setWet(true);

  // the player appears at the real point, or beside the house that stands there
  const me = { ...world.freeSpot(0, 0), yaw: 0, vx: 0, vz: 0, phase: 0, amp: 0, car: null };
  me.y = world.relief.at(me.x, me.z);
  const near = world.street(me.x, me.z, 200);
  let camYaw = heading ?? (near ? near.yaw : 0), camPitch = 0.22, camDist = 5.5, idleLook = 9;
  me.yaw = camYaw;

  // ---- parked cars: the first one waits near the player
  const cars = [];
  const newCar = (o) => ({ yaw: 0, vx: 0, vz: 0, steer: 0, spin: 0, y: world.relief.at(o.x, o.z), ...o });
  const canPark = (x, z, yaw) => [CAR_AXLE, 0, -CAR_AXLE].every((k) => {
    const p = { x: x + Math.sin(yaw) * k, z: z + Math.cos(yaw) * k }, q = { ...p };
    return !world.inside(p.x, p.z) && !world.sea.wet(p.x, p.z) && !world.push(q, 1.1);
  }) && cars.every((c) => Math.hypot(c.x - x, c.z - z) > 7);
  const park = (s) => {
    const off = Math.max(0, s.road.width / 2 - 1.2);
    for (const side of [1, -1]) {
      const x = s.x + Math.cos(s.yaw) * off * side, z = s.z - Math.sin(s.yaw) * off * side;
      if (Math.hypot(x - me.x, z - me.z) < 3 || !canPark(x, z, s.yaw)) continue;
      cars.push(newCar({ x, z, yaw: side > 0 ? s.yaw : s.yaw + Math.PI }));
      return true;
    }
    return false;
  };
  const drive = (r) => r.drive && !r.deck;
  for (let d = 0; d < 160 && !cars.length; d += 6) for (let a = 0; a < 8 && !cars.length; a++) {
    const s = world.street(me.x + Math.cos(a * 0.785) * d, me.z + Math.sin(a * 0.785) * d, 40, drive);
    if (s) park(s);
  }
  const roads = world.edges.filter((e) => drive(e.road) && e.len > 8);
  for (let i = 0; i < 600 && cars.length < CARS && roads.length; i++) {
    const e = roads[Math.floor(Math.random() * roads.length)], t = 0.2 + Math.random() * 0.6;
    park({ road: e.road, x: e.a.x + (e.b.x - e.a.x) * t, z: e.a.z + (e.b.z - e.a.z) * t, yaw: Math.atan2(e.b.x - e.a.x, e.b.z - e.a.z) });
  }
  if (!cars.length) {   // no roads on the map at all
    for (let d = 5; d < 100 && !cars.length; d += 3) { const p = world.freeSpot(me.x + d, me.z, 2.6); if (canPark(p.x, p.z, 0)) cars.push(newCar(p)); }
  }
  if (heading === null && cars.length) {   // start facing the car, unless a wall is right behind the camera
    const to = Math.atan2(cars[0].x - me.x, cars[0].z - me.z), y = H(me.x, me.z) + 1.6;
    let best = -9;
    for (let i = 0; i < 16; i++) {
      const a = to + (i * Math.PI) / 8, score = world.sight(me.x, y, me.z, me.x - Math.sin(a) * 6, y + 1, me.z - Math.cos(a) * 6) + 0.3 * Math.cos(a - to);
      if (score > best + 1e-6) { best = score; camYaw = me.yaw = a; }
    }
  }
  const carView = new Cars(Math.max(1, cars.length), scene);
  showTime();
  // real models take a moment to arrive; should they not, simpler people made by code step in
  const crowd = new Crowd(PEDS + 1, scene, guests || invite(city)); let people = crowd;
  setTimeout(() => { if (!crowd.ready) { people = state.people = new People(PEDS + 1, scene, city); const t = setInterval(() => { if (crowd.ready) { clearInterval(t); people.remove(); people = state.people = crowd; } }, 700); setTimeout(() => clearInterval(t), 90000); } }, 7000);
  const peds = Array.from({ length: PEDS }, () => ({ phase: Math.random() * 6, alive: false }));
  peds.forEach((p) => placePed(p, world, me, 6, 150));

  // ---- panel
  const speedEl = $('#speed'), streetEl = $('#street'), placeEl = $('#place'), msg = $('#toast'), act = $('#act');
  let toastT = 0;
  const toast = (t, s = 2.5) => { msg.textContent = t; msg.classList.add('on'); toastT = s; };
  const nearestCar = () => {
    let best = null, bd = REACH;
    for (const c of cars) {
      if (Math.abs(c.y - me.y) > 2) continue;
      const s = { ax: c.x - Math.sin(c.yaw) * 2, az: c.z - Math.cos(c.yaw) * 2, bx: c.x + Math.sin(c.yaw) * 2, bz: c.z + Math.cos(c.yaw) * 2 };
      const [x, z] = closest(s, me.x, me.z), d = Math.hypot(me.x - x, me.z - z);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  };
  const motor = newMotor();
  const setCar = (c) => {
    me.car = c;
    document.body.classList.toggle('driving', !!c);
    act.textContent = c ? 'Выйти' : 'Сесть';
    Object.assign(motor, newMotor());
  };
  input.onAct = () => {
    if (!me.car) {
      const c = nearestCar();
      if (c) { setCar(c); idleLook = 9; sound?.enter(); sound?.radioOn(c); }
      return;
    }
    const c = me.car;
    if (Math.abs(carSpeed(c)) > 6) { toast('Сначала притормозите'); return; }
    // get out through the left door, or through any side that is free
    for (const [a, b] of [[1.6, 0.2], [-1.6, 0.2], [0, 3], [0, -3]]) {
      const p = { x: c.x + Math.cos(c.yaw) * a + Math.sin(c.yaw) * b, z: c.z - Math.sin(c.yaw) * a + Math.cos(c.yaw) * b };
      if (world.inside(p.x, p.z) || (p.y = world.floor(p.x, p.z, c.y)) < c.y - 1.2 || world.sight(c.x, c.y + 1, c.z, p.x, p.y + 1, p.z) < 1 || world.push({ ...p }, 0.36)) continue;
      Object.assign(me, p, { yaw: c.yaw });
      c.vx = c.vz = 0;
      setCar(null); sound?.leave();
      return;
    }
    toast('Здесь не выйти, отъезжайте от стены');
  };

  let shownPlace = null;
  // ---- map in the corner, drawn once
  const mini = $('#mini'), mg = mini.getContext('2d'), plan = document.createElement('canvas'), K = 1.5;
  plan.width = plan.height = HALF * 2 * K;
  {
    const g = plan.getContext('2d');
    g.fillStyle = '#e9e5d8'; g.fillRect(0, 0, plan.width, plan.height);
    g.setTransform(K, 0, 0, K, HALF * K, HALF * K); g.lineCap = g.lineJoin = 'round';
    const path = (pts, close) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); if (close) g.closePath(); }, rings = (l) => { g.beginPath(); for (const r of l) { r.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); } g.fill('evenodd'); };
    for (const a of city.areas) {
      const c = { water: '#6fb1d6', parking: '#d6d2c6', paved: '#dcd6c8', sand: '#e6d7ab' }[a.kind] || '#a9c886';
      if (a.line) { path(a.line); g.strokeStyle = c; g.lineWidth = a.width; g.stroke(); } else { g.fillStyle = c; rings([a.ring, ...(a.holes || [])]); }
    }
    g.fillStyle = '#b8a996';
    for (const b of city.buildings) { path(b.ring, true); g.fill(); }
    for (const r of city.roads) if (r.bridge) { path(r.pts); g.lineCap = 'butt'; g.strokeStyle = '#fff'; g.lineWidth = (r.drive ? Math.max(4, r.width) : 1.5) + 4; g.stroke(); g.lineCap = 'round'; }
    for (const r of city.roads) { path(r.pts); g.strokeStyle = r.drive ? '#5a5d63' : '#ab9f8c'; g.lineWidth = r.drive ? Math.max(4, r.width) : 1.5; g.stroke(); }
    g.lineWidth = 1.2; g.strokeStyle = '#fff';
    for (const p of places) { g.beginPath(); g.arc(p.x, p.z, 3, 0, 7); g.fillStyle = GROUPS[p.group].color; g.fill(); g.stroke(); }
  }
  const drawMini = (x, z, yaw) => {
    const s = mini.width, k = (s / 2) / 110;
    mg.setTransform(1, 0, 0, 1, 0, 0); mg.fillStyle = '#cfcab9'; mg.fillRect(0, 0, s, s);
    mg.translate(s / 2, s / 2); mg.rotate(yaw - Math.PI); mg.scale(k, k); mg.translate(-x, -z);
    mg.drawImage(plan, -HALF, -HALF, HALF * 2, HALF * 2);
    mg.fillStyle = '#d62828';
    for (const c of cars) if (c !== me.car) { mg.beginPath(); mg.arc(c.x, c.z, 3.2, 0, 7); mg.fill(); }
    mg.setTransform(1, 0, 0, 1, s / 2, s / 2);
    mg.rotate(yaw - (me.car ? me.car.yaw : me.yaw));
    mg.fillStyle = '#ff7a3d'; mg.strokeStyle = '#fff'; mg.lineWidth = 4;
    mg.beginPath(); mg.moveTo(0, -15); mg.lineTo(11, 12); mg.lineTo(0, 6); mg.lineTo(-11, 12); mg.closePath(); mg.stroke(); mg.fill();
  };

  // ---- one step of the simulation
  const trail = []; let trailT = 0, quiet = 0, wasWet = false, foot = 0;
  const bang = (v) => { if (v > 1.5 && quiet <= 0) { quiet = 0.22; sound?.hit(v); } };
  const greens = city.areas.filter((a) => a.ring && !['water', 'parking', 'paved'].includes(a.kind)), wets = city.areas.filter((a) => a.kind === 'water');
  const onGrass = (x, z, y) => { if (world.deck(x, z, y) !== null || !greens.some((a) => inRing(x, z, a.ring))) return false; const s = world.street(x, z, 12); return !s || Math.hypot(s.x - x, s.z - z) > s.road.width / 2; };
  function step(dt) {
    if (me.car) {
      const imp = stepCar(me.car, input.car(), dt, world);
      if (imp > 7) navigator.vibrate?.(60);
      bang(imp);
      me.x = me.car.x; me.z = me.car.z; me.y = me.car.y; me.vx = me.car.vx; me.vz = me.car.vz;
    } else {
      const [ix, iy] = input.axis(), l = Math.min(1, Math.hypot(ix, iy));
      const run = input.has('ShiftLeft', 'ShiftRight') || input.held.has('run');
      const v = l < 0.12 ? 0 : (run ? 7.2 : 1.6 + l * 2.2);
      let tx = 0, tz = 0;
      if (v) {
        const dx = (Math.sin(camYaw) * iy - Math.cos(camYaw) * ix) / l, dz = (Math.cos(camYaw) * iy + Math.sin(camYaw) * ix) / l;
        tx = dx * v; tz = dz * v;
        me.yaw = turnTo(me.yaw, Math.atan2(dx, dz), Math.min(1, dt * 12));
      }
      const k = Math.min(1, dt * 10);
      me.vx += (tx - me.vx) * k; me.vz += (tz - me.vz) * k;
      me.x += me.vx * dt; me.z += me.vz * dt;
      world.push(me, 0.36);
      for (const c of cars) {     // cannot walk through cars
        if (Math.abs(c.y - me.y) > 2) continue;
        const s = { ax: c.x - Math.sin(c.yaw) * 1.25, az: c.z - Math.cos(c.yaw) * 1.25, bx: c.x + Math.sin(c.yaw) * 1.25, bz: c.z + Math.cos(c.yaw) * 1.25 };
        const [x, z] = closest(s, me.x, me.z), dx = me.x - x, dz = me.z - z, d = Math.hypot(dx, dz);
        if (d < 1.25 && d > 1e-6) { me.x = x + (dx / d) * 1.25; me.z = z + (dz / d) * 1.25; }
      }
      world.push(me, 0.36);
      const sp = Math.hypot(me.vx, me.vz);
      me.phase += dt * (2.5 + sp * 1.5); me.amp += ((sp > 0.2 ? Math.min(0.92, 0.25 + sp * 0.13) : 0) - me.amp) * Math.min(1, dt * 10);
    }
    for (const c of cars) if (c !== me.car && (c.vx || c.vz)) {
      stepCar(c, { gas: 0, steer: 0, hand: false }, dt, world);
      const k = Math.exp(-1.2 * dt); c.vx *= k; c.vz *= k;
      if (Math.hypot(c.vx, c.vz) < 0.05) c.vx = c.vz = 0;
    }
    { const v = collideCars(cars); if (me.car) bang(v); }
    quiet -= dt;
    for (const c of cars) if (c === me.car || c.vx || c.vz || c.vy) world.settle(c, dt);
    const o = me.car || me;
    if (!me.car) {
      world.settle(me, dt);
      const f = Math.floor(me.phase / Math.PI);
      if (f !== foot) { foot = f; if (me.amp > 0.15 && !me.vy) { const sp = Math.hypot(me.vx, me.vz); sound?.step(onGrass(me.x, me.z, me.y), sp > 5 ? 1.5 : 1); } }
    }
    if (!!o.soaked !== wasWet) { wasWet = !!o.soaked; if (wasWet) sound?.play(me.car ? 'splash' : 'plop', 0.9); }
    if (o.soaked > 1.6) {      // back to the last dry place
      const p = trail[0] || world.freeSpot(o.x, o.z);
      Object.assign(o, { x: p.x, z: p.z, y: p.y ?? world.relief.at(p.x, p.z), yaw: p.yaw ?? o.yaw, vx: 0, vz: 0, vy: 0, soaked: 0 });
      trail.length = 0; toast('Вы упали в воду. Возвращаю на берег.', 3.5);
    } else if (!o.soaked && !o.vy && (trailT += dt) > 0.5) { trailT = 0; trail.push({ x: o.x, z: o.z, y: o.y, yaw: o.yaw }); if (trail.length > 4) trail.shift(); }
  }

  // people think at half the rate
  function stepPeople(dt) {
    const moving = cars.filter((c) => Math.hypot(c.vx, c.vz) > 2);
    for (const p of peds) {
      const d = p.alive ? Math.hypot(p.x - me.x, p.z - me.z) : 1e9;
      if (d > 190) { placePed(p, world, me, 60, 150); continue; }
      stepPed(p, dt, world, moving, cars);
      if (!me.car && p.down <= 0) {      // nor through the player
        const dx = p.x - me.x, dz = p.z - me.z, l = Math.hypot(dx, dz);
        if (l < 0.6 && l > 1e-6 && Math.abs(p.y - me.y) < 2) { p.x = me.x + (dx / l) * 0.6; p.z = me.z + (dz / l) * 0.6; world.push(p, 0.35); }
      }
      if (p.down <= 0) for (const c of moving) {
        const s = { ax: c.x - Math.sin(c.yaw) * 1.3, az: c.z - Math.cos(c.yaw) * 1.3, bx: c.x + Math.sin(c.yaw) * 1.3, bz: c.z + Math.cos(c.yaw) * 1.3 };
        const [x, z] = closest(s, p.x, p.z);
        if (Math.hypot(p.x - x, p.z - z) > 1.25 || Math.abs(p.y - c.y) > 2) continue;
        p.down = 4 + Math.random() * 2; p.vx = c.vx * 0.8; p.vz = c.vz * 0.8; p.fall = 0;
        c.vx *= 0.9; c.vz *= 0.9;
        if (c === me.car) navigator.vibrate?.(40);
        sound?.play('thud', 0.7, { x: p.x, z: p.z });
      }
      const f0 = Math.floor(p.phase / Math.PI);
      p.phase += dt * (2.5 + (p.speed || 0) * 1.7);
      if (d < 9 && !me.car && p.down <= 0 && p.speed > 0.3 && Math.floor(p.phase / Math.PI) !== f0) sound?.step(false, 0.45, { x: p.x, z: p.z });
      const sp = p.speed || 0;
      p.amp = (p.amp || 0) + ((p.down > 0 ? 0.12 : sp > 0.15 ? Math.min(0.9, 0.24 + sp * 0.16) : 0) - (p.amp || 0)) * Math.min(1, dt * 8);
      const lying = p.down > 0.8 ? 1 : 0;
      p.fall = (p.fall || 0) + (lying - (p.fall || 0)) * Math.min(1, dt * 7);
    }
  }

  // ---- camera
  const pos = new THREE.Vector3(), look = new THREE.Vector3();
  let shown = 5, camV = 0, groundY = me.y;
  function moveCamera(dt) {
    const [lx, ly] = input.takeLook(), c = me.car;
    if (lx || ly) { camYaw -= lx * 0.0055; camPitch = Math.max(-0.12, Math.min(1.25, camPitch + ly * 0.004)); idleLook = 0; } else idleLook += dt;
    const v = c ? carSpeed(c) : 0;
    camV += (Math.abs(v) - camV) * Math.min(1, dt * 3);
    if (c && idleLook > 1.2 && Math.abs(v) > 1.5) {
      camYaw = turnTo(camYaw, v > -1.5 ? c.yaw : c.yaw + Math.PI, Math.min(1, dt * 3.2));
      camPitch += (0.24 - camPitch) * Math.min(1, dt * 1.5);
    }
    const want = c ? 7.2 + camV * 0.09 : 4.6;
    camDist += (want - camDist) * Math.min(1, dt * 4);
    groundY += (me.y - groundY) * Math.min(1, dt * 14);
    const h = groundY + (c ? 1.35 : 1.55), cp = Math.cos(camPitch);
    const ex = me.x - Math.sin(camYaw) * cp * camDist, ez = me.z - Math.cos(camYaw) * cp * camDist;
    const ey = Math.max(H(ex, ez) + 0.4, h + Math.sin(camPitch) * camDist);
    const free = Math.max(0.12, world.sight(me.x, h, me.z, ex, ey, ez) - 0.35 / camDist);
    const d = Math.min(1, free) * camDist;
    shown = d < shown ? d : shown + (d - shown) * Math.min(1, dt * 5);   // in at once, back out smoothly
    const t = shown / camDist;
    pos.set(me.x + (ex - me.x) * t, h + (ey - h) * t, me.z + (ez - me.z) * t);
    pos.y = Math.max(pos.y, H(pos.x, pos.z) + 0.3);
    camera.position.copy(pos);
    camera.lookAt(look.set(me.x, h + (c ? 0.2 : 0.1), me.z));
  }

  // ---- what the street sounds like here: traffic, birds, crickets, the river
  const air = {};
  const listen = () => {
    const t = TIMES[time][1] || sunAt(city.lat, city.lon), dark = t.alt < -3, s = world.street(me.x, me.z, 60, (r) => r.drive);
    const big = s ? clamp01(s.road.width / 12) * (1 - Math.min(1, Math.hypot(s.x - me.x, s.z - me.z) / 70)) : 0;
    const green = greens.some((a) => inRing(me.x, me.z, a.ring)) ? 1 : 0;
    let water = 0;
    if (wets.length) for (const r of [60, 35, 18, 6]) for (let a = 0; a < 6.2 && water < 1 - r / 75; a += 0.785) if (world.sea.wet(me.x + Math.cos(a) * r, me.z + Math.sin(a) * r)) water = 1 - r / 75;
    Object.assign(air, { city: (0.18 + big * 0.7) * (dark ? 0.45 : 1), birds: dark ? 0 : 0.35 + green * 0.5 - big * 0.2, night: dark ? 0.75 - big * 0.3 : 0, river: water ** 2, wind: world.deck(me.x, me.z, me.y) === null ? 0.15 : 0.35 });
  };

  // ---- buttons of sound and radio
  const muteEl = $('#sound'), radioEl = $('#radio');
  const showSound = () => { muteEl.classList.toggle('mute', !!sound?.muted); muteEl.setAttribute('aria-pressed', String(!sound?.muted)); muteEl.setAttribute('aria-label', sound?.muted ? 'Включить звук' : 'Без звука'); radioEl.textContent = sound?.station >= 0 ? '♪ ' + STATIONS[sound.station].name : 'Радио'; };
  if (sound?.ctx) {
    muteEl.onclick = () => { sound.mute(!sound.muted); if (!sound.muted && me.car) sound.radioOn(me.car); showSound(); };
    radioEl.onclick = () => { if (!me.car) return; if (sound.muted) sound.mute(false); sound.nextStation(me.car); showSound(); };
    sound.onTune = (t) => toast(t, 3);
  } else muteEl.hidden = radioEl.hidden = true;
  showSound();

  // ---- frame
  let last = performance.now(), acc = 0, tick = 0;
  function draw(dt = 0) {
    people.begin?.(camera, dt);
    if (me.car) people.hide(0); else people.set(0, me.x, me.y, me.z, me.yaw, me.phase, me.amp);
    peds.forEach((p, i) => (p.alive ? people.set(i + 1, p.x, p.y, p.z, p.yaw, p.phase, p.amp || 0, p.fall || 0) : people.hide(i + 1)));
    people.flush();
    // flames go with the cracks of the exhaust: shifts at full throttle, foot off the gas at high revs
    const mine = me.car ? cars.indexOf(me.car) : -1, v = me.car ? carSpeed(me.car) : 0;
    const ctl = me.car && input.car();
    if (mine < 0) carView.fire.visible = false; else if (runMotor(motor, v, ctl.gas, dt) && !me.car.soaked) { carView.burn = 0.3; sound?.pop(); }
    sound?.update(dt, { x: me.x, z: me.z, yaw: camYaw, car: me.car, motor, skid: me.car ? squeal(me.car, ctl.hand, ctl.gas) : 0, wet: !!U.uWet.value, soaked: !!me.car?.soaked, air });
    carView.mine = mine; carView.burn = Math.max(0, carView.burn - dt);
    carView.begin(camera); cars.forEach((c, i) => carView.set(i, c, world)); carView.flush();
    light(me.x, me.y, me.z, me.car, dt);
    const near = cars.map((c) => [c === me.car ? 0 : Math.hypot(c.x - me.x, c.z - me.z), c]).sort((a, b) => a[0] - b[0]).slice(0, 6).map((q) => q[1]);
    shoot(me.x, me.z, world.deck(me.x, me.z, me.y) === null ? H : () => me.y, Math.max(Math.abs(v), ...near.map((c) => Math.abs(carSpeed(c)) * 0.8)), near, !!me.car);
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const real = (now - last) / 1000, dt = Math.min(0.1, real);
    last = now;
    if (document.hidden) return;
    acc += dt;
    while (acc >= STEP) { step(STEP); if (tick++ % 2) stepPeople(STEP * 2); acc -= STEP; }
    moveCamera(dt);
    draw(dt);
    if (real < 0.5) watch(real);
    if (toastT > 0 && (toastT -= dt) <= 0) msg.classList.remove('on');
    if (tick % 4 < 2) drawMini(me.x, me.z, camYaw);
    if (me.car) speedEl.textContent = Math.round(Math.abs(carSpeed(me.car)) * 3.6);
    act.classList.toggle('off', !me.car && !nearestCar());
  }
  setInterval(() => {
    if (sound) listen();
    const s = world.street(me.x, me.z, 40, (r) => r.name);
    streetEl.textContent = s ? s.road.name : '';
    streetEl.classList.toggle('on', !!s);
    // the place one stands at
    let by = null, d = me.car ? 20 : 13;
    for (const p of places) { const q = Math.hypot(p.x - me.x, p.z - me.z); if (q < d) { d = q; by = p; } }
    if (by !== shownPlace) {
      shownPlace = by;
      if (by) { placeEl.style.setProperty('--c', GROUPS[by.group].color); placeEl.firstElementChild.textContent = by.label; placeEl.lastElementChild.textContent = by.name === by.label ? '' : by.name; }
      placeEl.classList.toggle('on', !!by);
    }
  }, 500);
  for (let i = 0; i < 3; i++) moveCamera(1);
  draw();
  requestAnimationFrame((t) => { last = t; frame(t); });
  setCar(null); listen();
  const state = { me, cars, peds, people, places, world, city, renderer, camera, toast, setTime, setWet, carView, quality, sound, motor, air };
  return state;
}
