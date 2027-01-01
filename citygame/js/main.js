// Start screens: where to play, loading the map, errors.
import { fetchArea, parse } from './osm.js';
import { demoArea } from './demo.js';
import { loadRelief } from './relief.js';
import { loadPhoto } from './photo.js';
import { loadSat, mergeHouses } from './sat.js';
import { ARCGIS_KEY } from './config.js';
import { Input } from './input.js';
import { invite } from './crowd.js';
import { grow } from './trees.js';
import { Sound } from './sound.js';

const $ = (s) => document.querySelector(s);
const show = (id) => { for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id; };
const remember = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch { return null; } };
const input = new Input(), sound = new Sound();
let map = null, target = null, broken = false;
// The game itself is fetched at once, together with this page: files of two versions must never meet.
const engine = import('./game.js'); engine.catch(() => {});
const session = (k, v) => { try { const old = sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else if (v !== undefined) sessionStorage.setItem(k, v); return old; } catch { return 'off'; } };

{ // windows on the title picture
  let s = '';
  for (const [x, y, w, h] of [[40, 190, 130, 150], [190, 240, 140, 100], [470, 215, 150, 125], [640, 160, 120, 180]]) {
    for (let a = x + 16; a < x + w - 16; a += 26) for (let b = y + 16; b < y + h - 16; b += 30) s += `<path d="M${a} ${b}h14v18h-14z"/>`;
  }
  $('#wins').innerHTML = s;
}

function stage(title, detail = '', failed = false) {
  show('load');
  $('#load').classList.toggle('failed', failed);
  $('#stage').textContent = title; $('#detail').textContent = detail; $('#fix').hidden = !failed;
}

function locate() {
  target = null;
  stage('Ищу вас на карте', 'Разрешите доступ к геопозиции, если телефон спросит.');
  const fail = (e) => stage('Не получилось узнать, где вы',
    e?.code === 1 ? 'Доступ к геопозиции закрыт. На iPhone его можно включить в Настройки → Конфиденциальность и безопасность → Службы геолокации → Safari. Или выберите место вручную.'
      : 'Телефон не ответил вовремя или не поддерживает геопозицию в этом окне. Попробуйте открыть ссылку в Safari или выберите место вручную.', true);
  if (!navigator.geolocation) return fail();
  navigator.geolocation.getCurrentPosition((p) => load(p.coords.latitude, p.coords.longitude), fail, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
}

const paint = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));

async function load(lat, lon) {
  target = [lat, lon];
  stage('Загружаю карту', 'Улицы и дома вокруг, квадрат 1 × 1 км. Обычно это 5–20 секунд.');
  let json;
  const guests = invite({ lat, lon }), garden = grow({ lat, lon });
  // heights and photos are extras: without them the game still starts
  const extras = Promise.all([loadRelief(lat, lon), ARCGIS_KEY ? loadPhoto(lat, lon, ARCGIS_KEY) : null, loadSat(lat, lon)]);
  try {
    json = await fetchArea(lat, lon, (i) => { if (i > 1) $('#detail').textContent = 'Сервер карты занят, пробую запасной.'; });
  } catch (e) {
    console.warn('map:', e);
    return stage('Серверы карты не ответили', 'Они бесплатные и иногда перегружены. Подождите минуту и повторите.', true);
  }
  const city = parse(json, lat, lon);
  if (city.buildings.length + city.roads.length < 5) {
    return stage('Здесь почти ничего нет на карте', 'В OpenStreetMap для этого места нет улиц и домов. Выберите точку в городе.', true);
  }
  remember('citygame-place', [lat, lon]);
  $('#detail').textContent = 'Улицы готовы, загружаю рельеф и данные со спутника.';
  const [ground, photo, sat] = await extras;
  if (sat.houses) mergeHouses(city, sat.houses);
  $('#detail').textContent = 'Почти готово, встречаю прохожих.';
  const [, trees] = await Promise.race([Promise.all([guests.all, garden]), new Promise((r) => setTimeout(async () => r([0, await Promise.race([garden, null])]), 7000))]);
  play(city, { ...ground, photo, sat, guests, trees });
}

async function play(city, extra = {}) {
  stage('Строю город', `Домов: ${city.buildings.length}, участков дорог: ${city.roads.length}`);
  await paint();
  sound.load();
  try {
    const { startGame } = await engine;
    $('#hud').hidden = false;
    const game = startGame(city, input, { ...extra, sound });
    input.attach($('#view'), $('#stick'), $('#stick i'));
    for (const n of ['run', 'gas', 'brake', 'hand', 'hit', 'jump', 'act']) input.button($('#' + n), n);
    $('#hint').textContent = 'WASD или стрелки: движение · Shift: бег · E: сесть, выйти, заговорить · Q: удар · Пробел: прыжок · R: радио · M: звук · Пробел: занос · мышь: камера';
    setTimeout(() => { $('#hint').hidden = true; }, 12000);
    show(null);
    const by = ['© OpenStreetMap', extra.relief && !extra.relief.flat && 'USGS', extra.photo && 'Powered by Esri', extra.sat?.houses && 'TUM', extra.sat?.trees && 'Meta', extra.sat?.shot && 'Copernicus'];
    $('#credit').textContent = by.filter(Boolean).join(' · ');
    window.__game = game; session('citygame-retry', null);
    game.toast('Подойдите к машине и сядьте за руль. Машины отмечены на карте красным.', 6);
  } catch (e) {
    console.error(e);
    $('#hud').hidden = true;
    // the first time open the page anew and go on by itself: a fresh page has all files of one version and free memory
    if (target && !session('citygame-retry')) { session('citygame-retry', JSON.stringify(target)); session('citygame-go', '1'); if (session('citygame-go') === '1') return location.reload(); }
    session('citygame-retry', null); broken = true;
    const gl = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })(), at = /([\w-]+\.js)[^:]*:(\d+)/.exec(e?.stack || '');
    stage('Игра не запустилась', `${gl ? 'Закройте лишние вкладки и нажмите «Повторить».' : 'Браузер сейчас не даёт 3D (WebGL 2). Закройте лишние вкладки или перезапустите браузер.'}\n\nПричина: ${e?.message || e}${at ? ` (${at[1]}:${at[2]})` : ''}\nВерсия: ${document.lastModified}`, true);
  }
}

function openMap() {
  show('pick');
  if (!map) {
    map = L.map('map', { zoomControl: false, attributionControl: true }).setView([45, 60], 3);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(map);
    const at = target || remember('citygame-place');
    if (at) map.setView(at, 16);
  }
  setTimeout(() => map.invalidateSize(), 50);
}

$('#here').onclick = locate;
$('#choose').onclick = $('#other').onclick = openMap;
$('#back').onclick = () => show('home');
$('#again').onclick = () => (broken ? location.reload() : target ? load(...target) : locate());
$('#demo').onclick = async () => {
  const at = { lat: 38.56, lon: 68.78 }, garden = grow(at);
  stage('Строю город');
  play(parse(demoArea(at.lat, at.lon), at.lat, at.lon), { trees: await Promise.race([garden, new Promise((r) => setTimeout(r, 5000))]) });
};
$('#menu').onclick = () => location.reload();
$('#go').onclick = () => {
  if (map.getZoom() < 13) { map.setZoom(15); $('#go').textContent = 'Приблизьте и нажмите ещё раз'; return; }
  $('#go').textContent = 'Играть здесь';
  const c = map.getCenter().wrap(); load(c.lat, c.lng);
};
$('#find').onsubmit = async (e) => {
  e.preventDefault();
  const q = $('#q').value.trim(), b = $('#find button');
  if (!q || b.disabled) return;
  $('#q').blur(); b.disabled = true; b.textContent = '…';
  try {
    const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=ru&q=' + encodeURIComponent(q));
    const [p] = await r.json();
    if (p) map.setView([+p.lat, +p.lon], 16);
    b.textContent = p ? 'Найти' : 'Нет такого';
  } catch { b.textContent = 'Ошибка'; }
  setTimeout(() => { b.disabled = false; b.textContent = 'Найти'; }, 1200);
};
if (session('citygame-go', null) === '1') { const at = JSON.parse(session('citygame-retry') || 'null'); if (at) load(...at); }      // after a restart of the page
