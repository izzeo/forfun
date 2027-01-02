// The game itself: player, cars, passers-by, camera and the on-screen panel.
import * as THREE from '../vendor/three.module.min.js';
import { HALF, inRing, keepLeft } from './osm.js';
import { Traffic, carries } from './traffic.js';
import { World, stepCar, carSpeed, collideCars, stepPed, turnTo, closest, CAR_AXLE } from './world.js';
import { fenceOff } from './landmarks.js';
import { plates } from './local.js';
import { buildPlates } from './signs.js';
import { settle, GROUPS } from './places.js';
import { sunAt, TIMES } from './light.js';
import { U } from './look.js';
import { People } from './people.js';
import { Crowd, invite } from './crowd.js';
import { newMotor, runMotor, squeal } from './motor.js';
import { Parkour, onCar } from './parkour.js';
import { raise } from './fences.js';
import { Fight, RISE } from './fight.js';
import { crush, limp, smoulder, fresh } from './damage.js';
import { Fx } from './fx.js';
import { Town } from './town.js';
import { Bubbles } from './talk.js';
import { STATIONS } from './sound.js';
import { buildCity, buildFences, Cars, makeStage } from './scene.js';
import { pitched, facadeType } from './facade.js';
import { wallLoggias } from './flats.js';

const $ = (s) => document.querySelector(s);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const PEDS = 45, CARS = 24, TRAFFIC = 18, STEP = 1 / 60, REACH = 3.6;

export function startGame(city, input, { heading = null, relief, far = null, photo = null, sat = null, guests = null, trees = null, sound = null } = {}) {
  const world = new World(city, relief), H = (x, z) => world.floor(x, z, me.y + 0.5, true);      // what the eye sees under it
  const { renderer, scene, camera, light, watch, hour, quality, shoot } = makeStage($('#view'));
  const places = settle(city, world);
  const slopes = new Map(); world.roofs = (b) => { if (!slopes.has(b)) slopes.set(b, facadeType(b) === 'home' ? pitched(b) : null); return slopes.get(b); };
  const fences = raise(city, world); fenceOff(city, world); wallLoggias(city, world);
  buildCity(city, world, scene, { far, photo, sat, trees }); buildFences(fences, scene);
  const doors = plates(city, world); buildPlates(doors, scene);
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
  const drive = (r) => r.drive && !r.deck, calm = (e) => !carries(e.road) || e.road.width >= 11;      // on narrow streets with traffic nobody parks
  for (let d = 0; d < 160 && !cars.length; d += 6) for (let a = 0; a < 8 && !cars.length; a++) {
    const s = world.street(me.x + Math.cos(a * 0.785) * d, me.z + Math.sin(a * 0.785) * d, 40, drive);
    if (s) park(s);
  }
  const roads = world.edges.filter((e) => drive(e.road) && e.len > 8 && calm(e));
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
  const traffic = new Traffic(world, cars, { left: keepLeft(city.lat, city.lon), on: { horn: (c) => sound?.play('horn', 0.8, { x: c.x, z: c.z, far: 60, rate: 0.92 + (cars.indexOf(c) % 5) * 0.05 }) } });
  for (let i = Traffic.suits(world, TRAFFIC); i > 0; i--) { const c = newCar({ x: 1e5, z: 1e5, y: 0 }); cars.push(c); traffic.add(c); traffic.spawn(c, me, null, 22); }
  // would a car that appears or goes away there be noticed?
  const hidden = (x, z, d) => d > 165 || (x - camera.position.x) * Math.sin(camYaw) + (z - camera.position.z) * Math.cos(camYaw) < 0 || (d > 45 && world.sight(camera.position.x, camera.position.y, camera.position.z, x, H(x, z) + 1.2, z) < 0.98);
  const carView = new Cars(Math.max(1, cars.length), scene);
  showTime();
  // real models take a moment to arrive; should they not, simpler people made by code step in
  const crowd = new Crowd(PEDS + 1, scene, guests || invite(city)); let people = crowd;
  setTimeout(() => { if (!crowd.ready) { people = state.people = new People(PEDS + 1, scene, city); const t = setInterval(() => { if (crowd.ready) { clearInterval(t); people.remove(); people = state.people = crowd; } }, 700); setTimeout(() => clearInterval(t), 90000); } }, 7000);
  const peds = Array.from({ length: PEDS }, () => ({ phase: Math.random() * 6, alive: false })), walkers = [...peds, me];
  // the district: who lives here, remembers, talks (the hour comes from the button, or from the sun)
  const bubbles = new Bubbles($('#hud'), camera);
  const store = (() => { try { return window.localStorage; } catch { return null; } })();
  const clock = () => { if (time) return [0, 8, 13, 18, 19.5, 23.5][time]; const d = new Date(); return (d.getUTCHours() + d.getUTCMinutes() / 60 + city.lon / 15 + 24) % 24; };
  const town = new Town(world, city, places, peds, me, { say: (p, text, s) => { if (Math.hypot(p.x - me.x, p.z - me.z) < 20) bubbles.say(p, p.who.name, text, s); }, dress: (p, sex, seed) => people.dress(peds.indexOf(p) + 1, sex, seed), news: (t) => toast(t, 4) }, { memory: store });
  town.looking = (x, z) => (x - camera.position.x) * Math.sin(camYaw) + (z - camera.position.z) * Math.cos(camYaw) > 0;
  town.start(clock()); window.addEventListener('pagehide', () => town.save());

  // ---- panel
  const speedEl = $('#speed'), streetEl = $('#street'), placeEl = $('#place'), msg = $('#toast'), act = $('#act');
  let toastT = 0;
  const toast = (t, s = 2.5) => { msg.textContent = t; msg.classList.add('on'); toastT = s; };
  const nearestCar = () => {
    let best = null, bd = REACH;
    for (const c of cars) {
      if (Math.abs(c.y - me.y) > 2 || c.dmg?.wreck) continue;
      const s = { ax: c.x - Math.sin(c.yaw) * 2, az: c.z - Math.cos(c.yaw) * 2, bx: c.x + Math.sin(c.yaw) * 2, bz: c.z + Math.cos(c.yaw) * 2 };
      const [x, z] = closest(s, me.x, me.z), d = Math.hypot(me.x - x, me.z - z);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  };
  const carNear = () => Math.min(...cars.map((c) => { const [x, z] = closest({ ax: c.x - Math.sin(c.yaw) * 1.3, az: c.z - Math.cos(c.yaw) * 1.3, bx: c.x + Math.sin(c.yaw) * 1.3, bz: c.z + Math.cos(c.yaw) * 1.3 }, me.x, me.z); return Math.hypot(me.x - x, me.z - z) - 0.95; }));
  const motor = newMotor();
  const setCar = (c) => {
    me.car = c;
    document.body.classList.toggle('driving', !!c);
    act.textContent = c ? 'Выйти' : 'Сесть';
    Object.assign(motor, newMotor());
  };
  input.onAct = () => {
    if (me.down > 0 || parkour.busy) return;
    if (!me.car) {
      const p = town.partner(); if (p && !(nearestCar() && carNear() < Math.hypot(p.x - me.x, p.z - me.z))) { me.yaw = Math.atan2(p.x - me.x, p.z - me.z); me.talk = 1.8; town.talk(p); return; }
      const c = nearestCar();
      if (c?.dmg?.hp <= 0) { toast('Эта машина разбита'); return; }
      if (c && Math.hypot(c.vx, c.vz) > 4) { toast('Машина ещё едет'); return; }
      if (c) { if (traffic.release(c)) { toast('Водитель уступил вам машину'); } setCar(c); idleLook = 9; sound?.enter(); sound?.radioOn(c); }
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

  let shownPlace = null, shownHp = 100; const hpEl = $('#hp'), jumpEl = $('#jump');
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
  // a tap opens the map wide, with more names; another tap closes it
  let wide = false; const dot = window.devicePixelRatio > 1.5 ? 2 : 1.5;
  const sizeMini = () => { const w = mini.clientWidth; if (w) mini.width = mini.height = Math.max(200, Math.round(w * dot)); };
  mini.addEventListener('click', () => { wide = !wide; mini.classList.toggle('wide', wide); sizeMini(); }); addEventListener('resize', sizeMini); sizeMini();
  const KINDS = /(^| )(мағоза\S*|қаҳвахона\S*|қахвахона\S*|тарабхона\S*|чойхона\S*|ошхона\S*|дорухона\S*|меҳмонхона\S*|масҷид\S*|бонк|ширкат\S*|толори ҳусн|маҷмааи истиқоматӣ|хӯроки зудтайёр|муассисаи \S+|маркази (?=\S))/gi;      // the colour tells it
  const nameOf = (p) => { const f = (p.name || p.label).replace(/\s*\([^)]*\)?/g, '').trim() || p.label, s = f.replace(KINDS, ' ').replace(/\s+/g, ' ').trim() || f, n = wide ? 18 : 13; return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
  const drawNames = (x, z, yaw, s, k) => {
    const R = s / 2, size = (wide ? 11.5 : 9) * dot, far = (R / k) * 0.92, c = Math.cos(yaw - Math.PI), q = Math.sin(yaw - Math.PI), taken = [[R - 9 * dot, R - 9 * dot, R + 9 * dot, R + 9 * dot]];
    mg.setTransform(1, 0, 0, 1, 0, 0); mg.font = `700 ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`; mg.textAlign = 'center'; mg.textBaseline = 'middle'; mg.lineJoin = 'round';
    let left = wide ? 26 : 4;
    for (const [, p] of places.map((p) => [Math.hypot(p.x - x, p.z - z), p]).filter((a) => a[0] < far).sort((a, b) => a[0] - b[0])) {
      const dx = (p.x - x) * k, dz = (p.z - z) * k, u = R + dx * c - dz * q, v0 = R + dx * q + dz * c, t = nameOf(p), w = mg.measureText(t).width / 2 + 2, h = size * 0.5;
      const v = [v0 + size * 0.95, v0 - size * 0.95].find((v) => Math.hypot(Math.abs(u - R) + w, Math.abs(v - R) + h) < R - 3 * dot && !taken.some((b) => u - w < b[2] && u + w > b[0] && v - h < b[3] && v + h > b[1])); if (v === undefined) continue;
      taken.push([u - w, v - h, u + w, v + h]);
      mg.strokeStyle = '#fffdf8'; mg.lineWidth = 3 * dot; mg.strokeText(t, u, v); mg.fillStyle = GROUPS[p.group].color; mg.fillText(t, u, v);
      if (!--left) break;
    }
  };
  const drawMini = (x, z, yaw) => {
    const s = mini.width, k = (s / 2) / (wide ? 190 : 110);
    mg.setTransform(1, 0, 0, 1, 0, 0); mg.fillStyle = '#cfcab9'; mg.fillRect(0, 0, s, s);
    mg.translate(s / 2, s / 2); mg.rotate(yaw - Math.PI); mg.scale(k, k); mg.translate(-x, -z);
    mg.drawImage(plan, -HALF, -HALF, HALF * 2, HALF * 2);
    mg.fillStyle = '#d62828';
    for (const c of cars) if (c !== me.car) { mg.beginPath(); mg.arc(c.x, c.z, 3.2, 0, 7); mg.fill(); }
    drawNames(x, z, yaw, s, k);
    mg.setTransform(dot / 2.2, 0, 0, dot / 2.2, s / 2, s / 2);
    mg.rotate(yaw - (me.car ? me.car.yaw : me.yaw));
    mg.fillStyle = '#ff7a3d'; mg.strokeStyle = '#fff'; mg.lineWidth = 4;
    mg.beginPath(); mg.moveTo(0, -15); mg.lineTo(11, 12); mg.lineTo(0, 6); mg.lineTo(-11, 12); mg.closePath(); mg.stroke(); mg.fill();
  };

  // ---- fights and crashes
  const fx = new Fx(scene, (x, z, y) => world.floor(x, z, y), carView.kinds[0].parts.filter((p) => p.wheel).map((p) => [p.mesh.geometry, p.mesh.material])), who = (p) => (p === me ? 0 : peds.indexOf(p) + 1); let shake = 0;
  const colour = (c) => carView.paint[cars.indexOf(c)].getHex();
  const wound = (c, v, k, strength) => {      // k: the struck point from the middle of the car
    const h = crush(c, v, k[0], k[1], strength); if (!h) return; c.mine = true;      // nobody but the player drives or kicks here
    fx.crash(c, h, c.x + k[0], c.z + k[1], colour(c)); if (h.glass) sound?.glass(c);
    if (c === me.car) shake = Math.max(shake, h.hard * 0.5);
  };
  const fight = new Fight(me, peds, { play: (p, name, o) => people.play(who(p), name, o), sound: (n, at) => sound?.fight(n, at), tell: (t) => toast(t, 3),
    blow: (p, b) => { const first = !p.foe; if (p.who) p.began ||= !first && p.hp > 99; town.event(b.fell ? 'felled' : 'hit', p, p.x, p.z, b.fell ? 1 : 0.7); if (Math.hypot(p.x - me.x, p.z - me.z) < 20) town.say(p, p.brave ? 'hitBack' : 'hitRun', 2); },
    paid: (p, out) => { const m = p.who?.mind; if (!m) return; m.anger *= 0.7; if (out) { m.bond = Math.min(0, m.bond + 0.25); m.anger *= 0.3; town.say(p, 'even', 3); } },
    car: (c, b) => { const dx = me.x - c.x, dz = me.z - c.z, l = Math.hypot(dx, dz) || 1; sound?.hit(4); wound(c, 5.5, [(dx / l) * 1.2, (dz / l) * 1.2]); } });
  const parkour = new Parkour(me, world, cars, { play: (n, o) => people.play(0, n, o), sound: (n) => (n === 'land' ? sound?.step(false, 1.6) : sound?.play(n, n === 'thud' ? 0.8 : 0.3, { x: me.x, z: me.z })), tell: (t) => toast(t, 2),
    hurt: (v, hard) => { me.hp = Math.max(8, me.hp - v); shake = Math.max(shake, 0.3); navigator.vibrate?.(hard ? 120 : 40); if (hard) { fight.fell(me, Math.sin(me.yaw), Math.cos(me.yaw), 1, me.hp < 15 ? 3 : 1.5); me.yaw += Math.PI; } } });
  input.onJump = () => parkour.jump();
  input.onHit = () => { if (!me.car && !parkour.busy) fight.swing(cars); };
  const leave = (c) => {      // thrown out of a burning car
    setCar(null); sound?.leave(); Object.assign(me, { x: c.x + Math.cos(c.yaw) * 2.2, z: c.z - Math.sin(c.yaw) * 2.2, y: c.y }); world.push(me, 0.36);
  };
  const boom = (c) => {
    fx.blast(c, colour(c)); sound?.boom(c); c.vy = 5.5; c.y += 0.1; if (c === me.car) leave(c);
    shake = Math.max(shake, 1.2 * Math.max(0, 1 - Math.hypot(c.x - me.x, c.z - me.z) / 40)); navigator.vibrate?.(200);
    for (const q of cars) if (q !== c) { const dx = q.x - c.x, dz = q.z - c.z, d = Math.hypot(dx, dz); if (d < 9) { wound(q, 24 * (1 - d / 10), [-dx / d * 1.5, -dz / d * 1.5]); q.vx += (dx / d) * (9 - d); q.vz += (dz / d) * (9 - d); } }
    for (const p of [me, ...peds]) { if (p === me ? me.car : !p.alive) continue; const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz); if (d < 8) { fight.fell(p, dx, dz, 9 - d, 3, 5 - d * 0.5); if (p === me) me.hp = Math.max(10, me.hp - 90 * (1 - d / 9)); } }
    if (c.mine) town.event('blast', null, c.x, c.z, 0.8); fight.alarm(c.x, c.z, 45, c);
  };
  const ruin = (dt) => {
    for (const c of cars) {
      if (!c.dmg) continue;
      const e = smoulder(c, dt); if (e === 'boom') boom(c); else if (e === 'fire') { toast(c === me.car ? 'Машина горит, выходите!' : 'Машина горит, отойдите!', 4); fight.alarm(c.x, c.z, 20, c); }
      if (c.dmg.wreck && c.dmg.dead > 40 && Math.hypot(c.x - me.x, c.z - me.z) > 90) c.dmg = null;      // a new car stands there when nobody looks
    }
  };

  // ---- one step of the simulation
  const trail = []; let trailT = 0, quiet = 0, wasWet = false, foot = 0;
  const bang = (v) => { if (v > 1.5 && quiet <= 0) { quiet = 0.22; sound?.hit(v); } };
  const greens = city.areas.filter((a) => a.ring && !['water', 'parking', 'paved'].includes(a.kind)), wets = city.areas.filter((a) => a.kind === 'water');
  const onGrass = (x, z, y) => { if (world.deck(x, z, y) !== null || !greens.some((a) => inRing(x, z, a.ring))) return false; const s = world.street(x, z, 12); return !s || Math.hypot(s.x - x, s.z - z) > s.road.width / 2; };
  function step(dt) {
    me.act = parkour.busy;
    if (me.car) {
      const ctl = input.car(), [power, pull] = limp(me.car), moving = Math.min(1, Math.abs(carSpeed(me.car)) / 5);
      const imp = stepCar(me.car, { ...ctl, gas: ctl.gas > 0 || Math.abs(carSpeed(me.car)) < 1 ? ctl.gas * power : ctl.gas, steer: Math.max(-1, Math.min(1, ctl.steer + pull * moving)) }, dt, world);
      if (me.car.knock) wound(me.car, imp, me.car.knock);
      if (imp > 7) navigator.vibrate?.(60);
      bang(imp);
      me.x = me.car.x; me.z = me.car.z; me.y = me.car.y; me.vx = me.car.vx; me.vz = me.car.vz;
    } else {
      const held = fight.busy, [ix, iy] = held ? [0, 0] : input.axis(), l = Math.min(1, Math.hypot(ix, iy));
      const run = input.has('ShiftLeft', 'ShiftRight') || input.held.has('run');
      const v = l < 0.12 ? 0 : (run ? 7.2 : 1.6 + l * 2.2);
      let tx = 0, tz = 0;
      if (v) {
        const dx = (Math.sin(camYaw) * iy - Math.cos(camYaw) * ix) / l, dz = (Math.cos(camYaw) * iy + Math.sin(camYaw) * ix) / l;
        tx = dx * v; tz = dz * v;
        me.yaw = turnTo(me.yaw, Math.atan2(dx, dz), Math.min(1, dt * 12));
      }
      const k = Math.min(1, dt * (parkour.air ? 1.3 : me.down > 0 ? (me.vy ? 0.4 : 2.5) : held ? 6 : 10));
      me.vx += (tx - me.vx) * k; me.vz += (tz - me.vz) * k;
      if (!parkour.step(dt)) { me.x += me.vx * dt; me.z += me.vz * dt; world.push(me, 0.36); }
      if (me.vy > 0 && !parkour.air) me.y += me.vy * dt;
      for (const c of cars) {     // cannot walk through cars
        if (Math.abs(c.y - me.y) > 2 || parkour.plan || onCar([c], me.x, me.z, me.y) !== null || me.y > c.y + 1.1) continue;
        const s = { ax: c.x - Math.sin(c.yaw) * 1.25, az: c.z - Math.cos(c.yaw) * 1.25, bx: c.x + Math.sin(c.yaw) * 1.25, bz: c.z + Math.cos(c.yaw) * 1.25 };
        const [x, z] = closest(s, me.x, me.z), dx = me.x - x, dz = me.z - z, d = Math.hypot(dx, dz);
        if (d < 1.25 && d > 1e-6) { me.x = x + (dx / d) * 1.25; me.z = z + (dz / d) * 1.25; }
      }
      world.push(me, 0.36);
      const sp = Math.hypot(me.vx, me.vz);
      me.phase += dt * (2.5 + sp * 1.5); me.amp += ((sp > 0.2 ? Math.min(0.92, 0.25 + sp * 0.13) : 0) - me.amp) * Math.min(1, dt * 10);
    }
    me.hx = me.car ? 0 : me.vx; me.hz = me.car ? 0 : me.vz; traffic.step(dt, walkers, me, hidden);
    for (const c of cars) if (c !== me.car && (c.vx || c.vz) && !traffic.drives(c)) {
      stepCar(c, { gas: 0, steer: 0, hand: false }, dt, world);
      const k = Math.exp(-1.2 * dt); c.vx *= k; c.vz *= k;
      if (Math.hypot(c.vx, c.vz) < 0.05) c.vx = c.vz = 0;
    }
    { const v = collideCars(cars, (a, b, v, p, q) => { if (v > 3.2) { const own = [a, b].some((c) => c === me.car || c.mine), was = [a.mine, b.mine]; wound(a, v, p, 1.5); wound(b, v, q, 1.5); if (!own) [a.mine, b.mine] = was; } }); if (me.car || v > 2) bang(v); }
    fight.step(dt); ruin(dt);
    quiet -= dt;
    for (const c of cars) if (c === me.car || c.vx || c.vz || c.vy) world.settle(c, dt);
    const o = me.car || me;
    if (!me.car) {
      if (!parkour.plan) { const was = me.vy || 0; world.settle(me, dt, parkour.feet()); parkour.landed(was); }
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
    town.hour = clock(); town.step(dt); const folk = me.car ? peds : [...peds, Object.assign(me, { hx: me.vx, hz: me.vz })];
    const moving = cars.filter((c) => Math.hypot(c.vx, c.vz) > 2 && !(c.vy > 0));
    for (const p of peds) {
      const d = p.alive ? Math.hypot(p.x - me.x, p.z - me.z) : 1e9;
      if (!p.alive) continue;
      stepPed(p, dt, world, moving, cars, folk);
      if (!me.car && p.down <= 0) {      // nor through the player
        const dx = p.x - me.x, dz = p.z - me.z, l = Math.hypot(dx, dz);
        if (l < 0.6 && l > 1e-6 && Math.abs(p.y - me.y) < 2) { p.x = me.x + (dx / l) * 0.6; p.z = me.z + (dz / l) * 0.6; world.push(p, 0.35); }
      }
      if (p.down <= 0) for (const c of moving) {
        const s = { ax: c.x - Math.sin(c.yaw) * 1.3, az: c.z - Math.cos(c.yaw) * 1.3, bx: c.x + Math.sin(c.yaw) * 1.3, bz: c.z + Math.cos(c.yaw) * 1.3 };
        const [x, z] = closest(s, p.x, p.z);
        if (Math.hypot(p.x - x, p.z - z) > 1.25 || Math.abs(p.y - c.y) > 2) continue;
        const v = Math.hypot(c.vx, c.vz); fight.fell(p, c.vx, c.vz, v * 0.85, 1.5 + Math.random() * 2 + v * 0.06, Math.min(5.5, v * 0.28)); p.hp = 60; p.foe = null; p.fall = 0; if (v > 7) { p.brave = false; wound(c, 3.4 + v * 0.1, [Math.sin(c.yaw) * 2, Math.cos(c.yaw) * 2], 0.4); } fight.alarm(p.x, p.z, 18, c); if (c === me.car) town.event('ran', p, p.x, p.z, Math.min(1, 0.35 + v / 20));
        c.vx *= 0.9; c.vz *= 0.9;
        if (c === me.car) navigator.vibrate?.(40);
        sound?.play('thud', 0.7, { x: p.x, z: p.z });
      }
      const f0 = Math.floor(p.phase / Math.PI);
      p.phase += dt * (2.5 + (p.speed || 0) * 1.7);
      if (d < 9 && !me.car && p.down <= 0 && p.speed > 0.3 && Math.floor(p.phase / Math.PI) !== f0) sound?.step(false, 0.45, { x: p.x, z: p.z });
      const sp = p.speed || 0;
      p.amp = (p.amp || 0) + ((p.down > 0 ? 0.12 : sp > 0.15 ? Math.min(0.9, 0.24 + sp * 0.16) : 0) - (p.amp || 0)) * Math.min(1, dt * 8);
      const lying = p.down > RISE * 0.6 ? 1 : 0;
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
    if (shake > 0.01) { camera.position.x += (Math.random() - 0.5) * shake * 0.5; camera.position.y += (Math.random() - 0.5) * shake * 0.4; shake *= Math.exp(-5 * dt); }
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
    if (me.car) people.hide(0); else people.set(0, me.x, me.y, me.z, me.yaw, me.phase, me.amp, me.down > RISE * 0.6 ? 1 : 0);
    peds.forEach((p, i) => (p.alive ? people.set(i + 1, p.x, p.y, p.z, p.yaw, p.phase, p.amp || 0, p.fall || 0) : people.hide(i + 1)));
    people.flush();
    // flames go with the cracks of the exhaust: shifts at full throttle, foot off the gas at high revs
    const mine = me.car ? cars.indexOf(me.car) : -1, v = me.car ? carSpeed(me.car) : 0;
    const ctl = me.car && input.car();
    if (mine < 0) carView.fire.visible = false; else if (runMotor(motor, v, ctl.gas, dt) && !me.car.soaked && !(me.car.dmg?.hp <= 0)) { carView.burn = 0.3; sound?.pop(); }
    sound?.update(dt, { x: me.x, z: me.z, yaw: camYaw, car: me.car, motor, skid: me.car ? squeal(me.car, ctl.hand, ctl.gas) : 0, wet: !!U.uWet.value, soaked: !!me.car?.soaked, dead: me.car?.dmg?.hp <= 0, fire: cars.reduce((s, c) => (c.dmg?.hp <= 0 && !(c.dmg.dead > 14) ? Math.max(s, 1 - Math.hypot(c.x - me.x, c.z - me.z) / 35) : s), 0), air });
    for (const c of cars) if (c.dmg) fx.trail(c, dt);
    fx.update(dt, 0.25 + 0.75 * (1 - Math.min(1, U.uGlow.value)));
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
    { const h = me.car ? me.car.dmg?.hp ?? 100 : me.hp, k = Math.round(h); if (k !== shownHp) { shownHp = k; hpEl.classList.toggle('on', k < 100); hpEl.classList.toggle('low', k < 35); hpEl.firstElementChild.style.width = k + '%'; } }
    { const p = !me.car && town.partner(), c = !me.car && nearestCar(), t = me.car ? 'Выйти' : p && !(c && carNear() < Math.hypot(p.x - me.x, p.z - me.z)) ? (town.guilty(p.who) ? 'Извиниться' : 'Привет') : 'Сесть'; if (act.textContent !== t) { act.textContent = t; act.classList.toggle('long', t.length > 7); } act.classList.toggle('off', !me.car && !c && t === 'Сесть'); }
    bubbles.update(dt, me);
    if (!me.car) { const p = parkour.look(), t = p && p.kind !== 'high' ? (p.kind === 'vault' ? 'Через' : 'Влезть') : 'Прыжок'; if (jumpEl.textContent !== t) jumpEl.textContent = t; }
  }
  // real places arrive after the game has begun, when one is near
  const sights = (city.landmarks || []).map((l) => ({ l, made: null, busy: false }));
  const visit = () => { town.stands = null; sights.forEach((s) => {
    if (s.made) { if (s.made.update(me.x, me.z)) town.stands = s.l.plan.stands; return; }
    if (s.busy || Math.hypot(s.l.at[0] - me.x, s.l.at[1] - me.z) > 700) return;
    s.busy = true; s.l.load().then((m) => { s.made = m.build(s.l, world, scene); visit(); }).catch((e) => { console.error('landmark:', e); setTimeout(() => { s.busy = false; }, 8000); });
  }); }; visit();
  setInterval(() => {
    visit(); if (sound) listen();
    const s = world.street(me.x, me.z, 40, (r) => r.name);
    // on foot the house one stands at, otherwise the street
    let door = null, dd = 14;
    if (!me.car) for (const p of doors) { const q = Math.hypot(p.x - me.x, p.z - me.z); if (q < dd) { dd = q; door = p; } }
    const where = door ? `${door.street || s?.road.name || 'Дом'}, ${door.text}` : s ? s.road.name : '';
    if (where) streetEl.textContent = where;
    streetEl.classList.toggle('on', !!where);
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
  const state = { me, cars, peds, people, places, doors, sights, scene, world, city, renderer, camera, toast, setTime, setWet, carView, quality, sound, motor, air, fight, traffic, fx, wound, boom, town, parkour, fences };
  return state;
}
