#!/usr/bin/env python3
"""Cuts the list of places and addresses of Sughd into small squares for the game.

  python3 -I tools/places/pack.py sogd_landmarks.json data/sogd

Squares of 0.02 degrees: {"s": streets, "a": [street, number, lat, lon], "p": [group, label, name, lat, lon]},
lat and lon in 1e-5 degrees from the corner of the square. OpenStreetMap points are left
out (the game reads them itself), so are phones, mail and the homes of named people.
"""
import collections, glob, json, os, re, sys

STEP = 2000  # 1e-5 degrees
HOME = re.compile(r'^(участкаи нав )?(хонаи (?!пиронсолон|фасон|ман |бачагона|нобино|дуо|ақди|кӯдакон|савдо)|\S+ хонаи$)|\bхонаи \d|^\d+ маҳалла хонаи|^хонаҳои (?!болои)', re.I)
ARMY = re.compile(r'қисми ҳарб|harbi|воинск', re.I)  # army bases do not belong in a public file
RULES = [  # group, label, what the name says; the first match wins
    ('stop', 'Остановка', r'\bистгоҳ|остановка|автовокзал|вокзал'),
    ('sight', 'Перекрёсток', r'светофор|чорроҳа|^круг|гардиш'),
    ('school', 'Детский сад', r'кӯдакистон|кудакистон|детск\w+ сад|детсад'),
    ('school', 'Школа', r'мактаб|гимнази|литсе|лицей|школа'),
    ('school', 'Вуз или колледж', r'донишгоҳ|донишкада|коллеҷ|факулт|хгу|тгу|академия|институт|политех'),
    ('school', 'Учебный центр', r'омӯзиш|таълим|курси|курсҳо|савод'),
    ('sight', 'Общежитие', r'хобгоҳ'),
    ('pharmacy', 'Аптека', r'дорухона|аптека|фарма'),
    ('health', 'Стоматология', r'дандон|стоматолог|dental|дентал'),
    ('health', 'Больница', r'беморхона|госпитал|роддом|таваллуд|больниц'),
    ('health', 'Клиника', r'клиника|дармонгоҳ|тибб|лаборатори|диагност|шифо|поликлиник|саломатӣ|эндоскоп'),
    ('worship', 'Мечеть', r'масҷид|мечет'), ('worship', 'Церковь', r'калисо|церков'),
    ('bank', 'Банк', r'бонк|банк|нфс|нфб|қарзи|ивази|амонат|ташкилоти молияв|молиявии хурд'),
    ('beauty', 'Парикмахерская', r'сартарош|барбер|barber|толори мардона'),
    ('beauty', 'Салон красоты', r'ҳусн|beauty|салони зебо|косметолог|массаж|масҳ'),
    ('auto', 'Автомойка', r'шустушӯи|мойка'), ('auto', 'Заправка', r'азс|газойл|сузишворӣ|заправк|фурӯши газ|гпс'),
    ('auto', 'Автосервис', r'қисмҳои эҳт|эҳтиёт|равған\w* (мош|ав)|ивази равған|автосервис|сто\b|таъмири (мош|авто|муҳар)|вулкан|шиномонтаж|автомобил|автосалон'),
    ('office', 'Пункт выдачи', r'супоридани'), ('bank', 'Ломбард', r'ломбард'), ('office', 'Касса', r'авиакасса|аэрокасса|кассаи|чиптаҳо'), ('office', 'Химчистка', r'қимётозакун'),
    ('sport', 'Игры для детей', r'фароғатии|олами кӯдакон|клуби кӯдакона|kids'), ('beauty', 'Баня', r'ҳаммом|сауна'), ('office', 'Организация', r'ҷамъият|суғурта|турагент'), ('hotel', 'Санаторий', r'осоишгоҳ|истироҳатгоҳ'),
    ('hotel', 'Гостиница', r'меҳмонхона|мехмонхона|hotel|хостел|hostel|отел'),
    ('food', 'Чайхана', r'чойхона'), ('food', 'Ошхона', r'ошхона'), ('food', 'Самбуса', r'самбӯса|самбуса'),
    ('food', 'Шашлык', r'сихкабоб|кабоб|мангал|шашлик'), ('food', 'Мороженое', r'яхмос'),
    ('food', 'Ресторан', r'тарабхона|ресторан'), ('food', 'Бар', r'\bбар\b|\bбари\b|қалён'),
    ('food', 'Кафе', r'қаҳвахона|қахвахона|кафе|хӯроки|зудтайёр|бургер|пицц|суши|донер|лаваш|coffee|кофе'),
    ('shop', 'Пекарня', r'нонвой|нонпаз'), ('shop', 'Сладости', r'қаннод|ширинӣ|шириниҳо|торт'),
    ('culture', 'Музей', r'музе|осорхона'), ('culture', 'Театр', r'театр'), ('culture', 'Кинотеатр', r'\bкино|синамо'), ('culture', 'Библиотека', r'китобхона'),
    ('culture', 'Дворец культуры', r'\bкохи\b|қасри'),
    ('state', 'Милиция', r'милис|вкд|шкд|полис|ғаи|бда'), ('state', 'Суд', r'\bсуди?\b'), ('state', 'Прокуратура', r'прокуратур'),
    ('state', 'Почта', r'почта'), ('state', 'Учреждение', r'раёсат|кумита|идора|шӯъба|шуъба|вазорат|нозирот|ҳукумат|мақомот|ҷамоат|гумрук|саҳш|агентии|хадамоти|маъмур|палатаи|муассиса'),
    ('sport', 'Спорт', r'варзиш|футбол|стадион|майдони|фитнес|fitness|теннис|\bgym|ҳавзи|бассейн|шиноварӣ|бокс|тренаж'),
    ('sport', 'Игровой клуб', r'бозиҳо|компютер\w* (клуб|маркази)|букмекер|playstation|бильярд'),
    ('sight', 'Кладбище', r'оромгоҳ|қабристон'), ('sight', 'Памятник', r'ҳайкал|муҷассама|ёдгор|қалъа'), ('sight', 'Парк', r'\bбоғи?\b|гулгашт|хиёбон'),
    ('sight', 'Мост', r'\bпул\w*\b|купрук'), ('sight', 'Жилой комплекс', r'истиқомат|резиденс|residence'),
    ('shop', 'Рынок', r'бозор'), ('shop', 'Одежда', r'либос|пойафзол|арӯс'), ('shop', 'Мебель', r'мебел'), ('shop', 'Цветы', r'\bгул(ҳо|фурӯш)'),
    ('shop', 'Телефоны', r'телефон|чехол|мобил'), ('shop', 'Стройматериалы', r'сохтмон\w* мағоза|масолеҳ|лавозимоти сохт'),
    ('shop', 'Торговый центр', r'универмаг|маркази савдо|маркази тиҷорат|\bмолл?\b|\bтц\b|маҷмааи савдо|гипермаркет'),
    ('shop', 'Магазин', r'мағоза|дӯкон|супермаркет|маркет|market|косметик|faberlic|фурӯш|хӯрокворӣ'),
    ('office', 'Ателье', r'дӯзандаг|\bсехи? либос'), ('office', 'Производство', r'завод|фабрик|корхона|\bсехи?\b|комбинат|коргоҳ'),
    ('office', 'Мастерская', r'устохона|таъмир'), ('office', 'Студия', r'студия|реклама|чопхона|типограф|фото|суратгир'),
    ('office', 'Перевозки', r'нақлиёт|такси|боркаш|карго|cargo'), ('office', 'Компания', r'ширкат|ҷдмм|хизматрасон'),
]
RULES = [(g, l, re.compile(r, re.I)) for g, l, r in RULES]
CATEGORY = {'Магазины и торговля': ('shop', 'Магазин'), 'Кафе и рестораны': ('food', 'Кафе'), 'Медицина и аптеки': ('health', 'Клиника'), 'Образование': ('school', 'Учебный центр'),
            'Остановки транспорта': ('stop', 'Остановка'), 'Отели и туризм': ('hotel', 'Гостиница'), 'АЗС и заправки': ('auto', 'Заправка'), 'Религия и мечети': ('worship', 'Мечеть'), 'Стоянки и транспорт': ('sight', 'Стоянка')}


def main(src, out):
    data = json.load(open(src, encoding='utf-8'))
    tiles = collections.defaultdict(lambda: {'s': [], 'a': [], 'p': []})
    seen, drop, kinds = {}, collections.Counter(), collections.Counter()
    for x in data:
        name = re.sub(r'\s+', ' ', x['name']).strip()
        layer, cat = x.get('layer'), x['category']
        if layer in ('osm_poi', 'barriers'):
            drop[layer] += 1; continue
        la, lo = round(float(x['lat']) * 1e5), round(float(x['lon']) * 1e5)
        t = tiles[(la // STEP, lo // STEP)]
        dy, dx = la % STEP, lo % STEP
        if cat == 'Адреса и дома':
            street, _, no = name.rpartition(',')
            street = re.sub(r'^(кӯчаи|кучаи|улица|ул\.) ', '', street.strip(), flags=re.I)
            no = no.strip().replace('//', '/').upper()
            if name.startswith('д. '): street, no = '', name[3:].strip().upper()
            if not re.fullmatch(r'\d{1,4}([А-Я]?(/\d{0,3}[А-Я]?)?|[А-Я]\d{1,3})', no) or street == 'NONE':
                drop['no number'] += 1; continue
            key = (street.lower(), no)
            if any(abs(a - la) < 30 and abs(b - lo) < 40 for a, b in seen.get(key, [])):
                drop['same address'] += 1; continue
            seen.setdefault(key, []).append((la, lo))
            if street not in t['s']: t['s'].append(street)
            t['a'].append([t['s'].index(street), no, dy, dx])
        else:
            if HOME.search(name):
                drop['home'] += 1; print('home:', name); continue
            if ARMY.search(name):
                drop['army'] += 1; continue
            # «Автовокзал қаҳвахона» is a cafe: the last word says what a place is, then the whole name
            bare = re.sub(r'\s*\([^)]*\)?', '', name).strip() or name
            g, l = next(((g, l) for text in (bare.split()[-1], bare) for g, l, r in RULES if r.search(text)), None) or CATEGORY.get(cat, ('sight', 'Ориентир'))
            key = name.lower()
            if any(abs(a - la) < 30 and abs(b - lo) < 40 for a, b in seen.get(key, [])):
                drop['same place'] += 1; continue
            seen.setdefault(key, []).append((la, lo)); kinds[g, l] += 1
            t['p'].append([g, l, name, dy, dx])
    os.makedirs(out, exist_ok=True)
    for f in glob.glob(out + '/*.json'): os.remove(f)
    for (i, j), t in tiles.items():
        if t['a'] or t['p']: json.dump(t, open(f'{out}/{i}_{j}.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    have = sorted(f'{i}_{j}' for (i, j), t in tiles.items() if t['a'] or t['p'])
    json.dump(have, open(f'{out}/index.json', 'w'), separators=(',', ':'))
    print(dict(drop)); print(kinds.most_common()); print(len(have), 'squares,', sum(len(t['a']) for t in tiles.values()), 'addresses,', sum(len(t['p']) for t in tiles.values()), 'places')


main(*sys.argv[1:3])
