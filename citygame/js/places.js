// What is inside the houses: cafes, hospitals, schools, shops... with the names
// written on the map. Finds a house and a wall for each of them. No graphics here.
import { HALF, area, inRing } from './osm.js';
import { closest } from './world.js';

// group: colour of the sign, and whether it has a shop window
export const GROUPS = {
  health: { color: '#1f7a6d' }, pharmacy: { color: '#1f8a3f', shop: true }, food: { color: '#a8442a', shop: true }, shop: { color: '#2b4f77', shop: true },
  school: { color: '#2f63a8' }, bank: { color: '#1f5c46', shop: true }, hotel: { color: '#6b3f6f' }, culture: { color: '#7a3b52' }, worship: { color: '#2d6b7a' },
  state: { color: '#37475c' }, office: { color: '#4b5563' }, beauty: { color: '#a63f72', shop: true }, sport: { color: '#b0611a' }, auto: { color: '#3d4a52', shop: true },
  // these have no board on a wall: a bus stop, a crossroads, a park, what people call a part of the town
  stop: { color: '#1565c0', free: true }, sight: { color: '#7a5a1e', free: true },
};

const AMENITY = {
  hospital: ['health', 'Больница'], clinic: ['health', 'Клиника'], doctors: ['health', 'Врач'], dentist: ['health', 'Стоматология'], veterinary: ['health', 'Ветклиника'], pharmacy: ['pharmacy', 'Аптека'],
  cafe: ['food', 'Кафе'], restaurant: ['food', 'Ресторан'], fast_food: ['food', 'Быстрое питание'], bar: ['food', 'Бар'], pub: ['food', 'Паб'], ice_cream: ['food', 'Мороженое'], food_court: ['food', 'Фудкорт'], biergarten: ['food', 'Пивной сад'],
  school: ['school', 'Школа'], kindergarten: ['school', 'Детский сад'], university: ['school', 'Университет'], college: ['school', 'Колледж'], language_school: ['school', 'Языковая школа'], music_school: ['school', 'Музыкальная школа'], driving_school: ['school', 'Автошкола'],
  bank: ['bank', 'Банк'], bureau_de_change: ['bank', 'Обмен валют'], money_transfer: ['bank', 'Денежные переводы'], payment_centre: ['bank', 'Приём платежей'],
  library: ['culture', 'Библиотека'], theatre: ['culture', 'Театр'], cinema: ['culture', 'Кинотеатр'], arts_centre: ['culture', 'Центр искусств'], community_centre: ['culture', 'Дом культуры'], events_venue: ['culture', 'Зал торжеств'], nightclub: ['culture', 'Ночной клуб'], studio: ['culture', 'Студия'], conference_centre: ['culture', 'Конференц-зал'],
  police: ['state', 'Милиция'], courthouse: ['state', 'Суд'], townhall: ['state', 'Администрация'], post_office: ['state', 'Почта'], fire_station: ['state', 'Пожарная часть'], embassy: ['state', 'Посольство'], public_building: ['state', 'Учреждение'], social_facility: ['state', 'Социальный центр'], ranger_station: ['state', 'Лесничество'], prison: ['state', 'Тюрьма'],
  place_of_worship: ['worship', 'Храм'], fuel: ['auto', 'Заправка'], car_wash: ['auto', 'Автомойка'], car_rental: ['auto', 'Прокат машин'], marketplace: ['shop', 'Рынок'], internet_cafe: ['office', 'Интернет-кафе'], coworking_space: ['office', 'Коворкинг'], gym: ['sport', 'Спортзал'],
};
const SHOP = {
  supermarket: 'Супермаркет', convenience: 'Продукты', grocery: 'Продукты', greengrocer: 'Овощи и фрукты', bakery: 'Пекарня', butcher: 'Мясо', confectionery: 'Сладости', pastry: 'Кондитерская', alcohol: 'Напитки', beverages: 'Напитки', clothes: 'Одежда', shoes: 'Обувь', jewelry: 'Ювелирный', books: 'Книги', gift: 'Подарки', florist: 'Цветы', furniture: 'Мебель', electronics: 'Электроника', mobile_phone: 'Телефоны', computer: 'Компьютеры', hardware: 'Хозтовары', doityourself: 'Стройматериалы', cosmetics: 'Косметика', perfumery: 'Парфюмерия', mall: 'Торговый центр', department_store: 'Универмаг', toys: 'Игрушки', optician: 'Оптика', stationery: 'Канцтовары', fabric: 'Ткани', carpet: 'Ковры', sports: 'Спорттовары', travel_agency: 'Турагентство', watches: 'Часы', bag: 'Сумки', laundry: 'Прачечная', dry_cleaning: 'Химчистка', copyshop: 'Копицентр', photo: 'Фото', kiosk: 'Киоск', newsagent: 'Печать', bookmaker: 'Ставки', lottery: 'Лотерея', tobacco: 'Табак', pet: 'Зоомагазин',
};
const TOURISM = { hotel: 'Гостиница', hostel: 'Хостел', guest_house: 'Гостевой дом', motel: 'Мотель', apartment: 'Апартаменты' };
const BUILDING = {
  hospital: ['health', 'Больница'], clinic: ['health', 'Клиника'], school: ['school', 'Школа'], kindergarten: ['school', 'Детский сад'], university: ['school', 'Университет'], college: ['school', 'Колледж'], mosque: ['worship', 'Мечеть'], church: ['worship', 'Церковь'], cathedral: ['worship', 'Собор'], chapel: ['worship', 'Часовня'], synagogue: ['worship', 'Синагога'], temple: ['worship', 'Храм'],
  hotel: ['hotel', 'Гостиница'], supermarket: ['shop', 'Супермаркет'], retail: ['shop', 'Магазин'], kiosk: ['shop', 'Киоск'], government: ['state', 'Учреждение'], public: ['state', 'Учреждение'], civic: ['state', 'Учреждение'], train_station: ['state', 'Вокзал'], museum: ['culture', 'Музей'], theatre: ['culture', 'Театр'], sports_hall: ['sport', 'Спортзал'], stadium: ['sport', 'Стадион'], office: ['office', 'Офис'], commercial: ['office', 'Деловой центр'],
};
const GONE = /^(no|vacant|disused|abandoned|closed)$/;

// map tags -> { group, label, name, local } or null. `local` is the name as written on the map.
export function placeOf(t) {
  const g = (() => {
    if (t.amenity && Object.hasOwn(AMENITY, t.amenity)) {
      if (t.amenity !== 'place_of_worship') return AMENITY[t.amenity];
      return ['worship', { muslim: 'Мечеть', christian: 'Церковь', jewish: 'Синагога' }[t.religion] || 'Храм'];
    }
    if (t.healthcare && !GONE.test(t.healthcare)) return t.healthcare === 'pharmacy' ? AMENITY.pharmacy : ['health', 'Медцентр'];
    if (t.shop && !GONE.test(t.shop)) {
      if (/^(beauty|hairdresser|massage|tattoo|nail)/.test(t.shop)) return ['beauty', t.shop === 'hairdresser' ? 'Парикмахерская' : t.shop === 'massage' ? 'Массаж' : 'Салон красоты'];
      if (/^(car|car_repair|car_parts|tyres|motorcycle)$/.test(t.shop)) return ['auto', { car_repair: 'Автосервис', car_parts: 'Автозапчасти', tyres: 'Шины' }[t.shop] || 'Автосалон'];
      return ['shop', Object.hasOwn(SHOP, t.shop) ? SHOP[t.shop] : 'Магазин'];
    }
    if (Object.hasOwn(TOURISM, t.tourism || '')) return ['hotel', TOURISM[t.tourism]];
    if (t.tourism === 'museum' || t.tourism === 'gallery') return ['culture', t.tourism === 'museum' ? 'Музей' : 'Галерея'];
    if (/^(fitness_centre|sports_centre|sports_hall|stadium|swimming_pool)$/.test(t.leisure || '') && (t.name || t.leisure !== 'swimming_pool')) return ['sport', { fitness_centre: 'Фитнес', stadium: 'Стадион', swimming_pool: 'Бассейн' }[t.leisure] || 'Спорткомплекс'];
    if (t.office && !GONE.test(t.office)) return /^(government|diplomatic)$/.test(t.office) ? ['state', t.office === 'diplomatic' ? 'Посольство' : 'Учреждение'] : t.office === 'educational_institution' ? ['school', 'Учебный центр'] : ['office', { telecommunication: 'Связь', lawyer: 'Юрист', notary: 'Нотариус', insurance: 'Страхование', travel_agent: 'Турагентство', ngo: 'Организация' }[t.office] || 'Офис'];
    if (t.craft && !GONE.test(t.craft)) return ['shop', 'Мастерская'];
    if (t.building && Object.hasOwn(BUILDING, t.building)) { const b = BUILDING[t.building]; return t.name || !/^(office|state|shop)$/.test(b[0]) ? b : null; }
    return t.building && t.name && !/^(apartments|residential|house|detached|dormitory)$/.test(t.building) ? ['office', 'Здание'] : null;
  })();
  if (!g) return null;
  const tidy = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const local = tidy(t.name || t.brand || t['name:ru']), ru = tidy(t['name:ru']);
  return { group: g[0], label: g[1], local, name: ru || local, rite: g[0] === 'worship' && (/orthodox/.test(t.denomination || '') || (!t.denomination && /[а-яё]/i.test(local))) ? 'orthodox' : undefined, faith: g[0] === 'worship' ? t.religion || (t.building === 'mosque' ? 'muslim' : /church|cathedral|chapel/.test(t.building || '') ? 'christian' : '') : undefined };
}

// Part of the download that brings the places; houses come with their own tags.
export const PLACE_QUERY = `nwr[amenity~"^(${Object.keys(AMENITY).join('|')})$"];nwr[shop];nwr[healthcare];nwr[office];nwr[craft];`
  + 'nwr[tourism~"^(hotel|hostel|guest_house|motel|apartment|museum|gallery)$"];nwr[leisure~"^(fitness_centre|sports_centre|sports_hall|stadium)$"];';

export const MOST_SIGNS = 360;
const mid = (r) => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];

// Gives every place a house, every house its use, and every place a stretch of wall for the sign.
// After it a place has: b (house), sign { i, at, w } (wall number, centre in metres along it, width), x, z (in front of it).
export function settle(city, world) {
  const list = [], seen = new Set(), M = HALF + 20;
  const houseAt = (x, z) => {
    let best = null, d = 14;
    city.buildings.forEach((b, i) => {
      const q = world.boxes[i];
      if (x < q[0] - d || x > q[2] + d || z < q[1] - d || z > q[3] + d) return;
      if (inRing(x, z, b.ring)) { if (d >= 0) { best = b; d = -1; } return; }
      b.ring.forEach((p, k) => { const n = b.ring[(k + 1) % b.ring.length], [cx, cz] = closest({ ax: p[0], az: p[1], bx: n[0], bz: n[1] }, x, z), l = Math.hypot(cx - x, cz - z); if (l < d) { d = l; best = b; } });
    });
    return best;
  };
  const byId = new Map();
  for (const b of city.buildings) if (!byId.has(b.id)) byId.set(b.id, b);
  // what is said about the house itself comes before what is said about a room in it
  const rank = (p) => (p.house ? 0 : p.ring ? 1 : 2);
  for (const p of [...(city.places || [])].sort((u, v) => rank(u) - rank(v))) {
    let b = p.house ? byId.get(p.house) : null;
    if (!b && p.ring) {                 // a fenced yard, as schools and hospitals have: its houses share the use
      const own = city.buildings.filter((h) => inRing(...mid(h.ring), p.ring)).sort((u, v) => Math.abs(area(v.ring)) - Math.abs(area(u.ring)));
      if (own.length < 40) for (const h of own) h.use ??= p.group;
      b = own[0];
    }
    if (!GROUPS[p.group].free) b ||= houseAt(p.x, p.z);
    const key = `${p.name || p.label}|${b ? b.id : `${Math.round(p.x / 25)},${Math.round(p.z / 25)}`}`.toLowerCase();
    if (Math.abs(p.x) > M || Math.abs(p.z) > M || seen.has(key)) continue;
    seen.add(key);
    if (b && (p.house || p.ring || Math.abs(area(b.ring)) < 500)) b.use ??= p.group;
    if (b && p.faith) { b.faith = p.faith; b.rite = p.rite; }
    list.push({ ...p, b });
  }
  // "School" beside "School No. 1" in the same house says nothing new
  for (let i = list.length; i--;) { const p = list[i]; if (p.b && !p.name && list.some((q) => q !== p && q.b === p.b && q.label === p.label && q.name)) list.splice(i, 1); }
  // the nearest to the start get the best walls; houses with a lot of text inside run out of wall
  list.sort((u, v) => Math.hypot(u.x, u.z) - Math.hypot(v.x, v.z));
  for (const b of new Set(list.map((p) => p.b))) {
    if (!b) continue;
    const walls = b.ring.map((p, i) => {
      const n = b.ring[(i + 1) % b.ring.length], l = Math.hypot(n[0] - p[0], n[1] - p[1]), nx = -(n[1] - p[1]) / l, nz = (n[0] - p[0]) / l;
      const cx = (p[0] + n[0]) / 2, cz = (p[1] + n[1]) / 2, s = l > 2.4 && world.street(cx + nx, cz + nz, 45, (r) => r.drive || r.width > 2);
      const facing = s && (s.x - cx) * nx + (s.z - cz) * nz > 0;
      return { i, p, n, l, nx, nz, away: facing ? s.d : 60, shut: l < 2.4 || world.inside(cx + nx * 1.2, cz + nz * 1.2), used: [] };
    }).filter((w) => !w.shut);
    for (const p of list) {
      if (p.b !== b) continue;
      const whole = p.house || p.ring, want = Math.min(7, whole ? 6.4 : 4.4);
      const score = (w) => { const [cx, cz] = closest({ ax: w.p[0], az: w.p[1], bx: w.n[0], bz: w.n[1] }, p.x, p.z); return (whole ? 0 : Math.hypot(cx - p.x, cz - p.z)) + w.away * 0.6 - Math.min(w.l, 30) * (whole ? 0.5 : 0.05); };
      for (const w of [...walls].sort((u, v) => score(u) - score(v))) {
        const width = Math.min(want, w.l - 0.4), along = whole ? w.l / 2 : ((p.x - w.p[0]) * (w.n[0] - w.p[0]) + (p.z - w.p[1]) * (w.n[1] - w.p[1])) / w.l;
        const at = slot(w.used, along, width, w.l);
        if (at === null) continue;
        w.used.push([at - width / 2, at + width / 2]);
        p.sign = { i: w.i, at, w: width };
        const k = at / w.l;
        p.x = w.p[0] + (w.n[0] - w.p[0]) * k + w.nx * 1.5; p.z = w.p[1] + (w.n[1] - w.p[1]) * k + w.nz * 1.5;
        (b.signs ??= []).push(p);
        break;
      }
    }
  }
  // in a city centre there are more names than one picture can hold: distant ones keep only the shop window
  list.filter((p) => p.sign).slice(MOST_SIGNS).forEach((p) => { p.sign.mute = true; });
  return list;
}

// the free centre closest to `want` for a sign of width w on a wall of length l, or null
export function slot(used, want, w, l) {
  const gap = 0.3, ok = (c) => c - w / 2 >= 0.1 && c + w / 2 <= l - 0.1 && used.every(([a, b]) => c + w / 2 + gap <= a + 1e-6 || c - w / 2 - gap >= b - 1e-6);
  const tries = [Math.max(w / 2 + 0.1, Math.min(l - w / 2 - 0.1, want)), ...used.flatMap(([a, b]) => [a - gap - w / 2, b + gap + w / 2])];
  return tries.filter(ok).sort((u, v) => Math.abs(u - want) - Math.abs(v - want))[0] ?? null;
}
