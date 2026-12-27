# Собирает бесплатные страницы «Гороскоп на январь 2027» по знакам:
#   /goroskop-na-yanvar-2027 (общая) и /goroskop-na-yanvar-2027/<знак> (12 страниц).
# Тексты: docs/goroskop_2027_01.py. Оформление, шапка и подвал берутся со страницы знака /signs/oven.
# Цвет дней: благоприятные = Луна в знаке той же стихии, напряженные = Луна в противоположном знаке.
# Дни 7 (новолуние), 10 (разворот Марса) и 22 (полнолуние) отмечены отдельно и в списки не входят.
# После сборки: в копии репозитория add_meta.py (og-теги), затем apply_nav.py и build_sitemap.py.
import os, re, sys, json, html
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'public')
sys.path.insert(0, os.path.join(ROOT, 'docs'))
import goroskop_2027_01 as D

SITE = 'https://lunarius.ru'
BASE = '/goroskop-na-yanvar-2027'
ORDER = [s[0] for s in D.SIGNS]
IDX = {s[0]: i for i, s in enumerate(D.SIGNS)}
ELEM = ['Огонь', 'Земля', 'Воздух', 'Вода']
MGEN = 'января'
# знак Луны в полдень по Москве, январь 2027 (astronomy-engine)
MOON = [None, 6, 7, 7, 8, 8, 8, 9, 9, 10, 10, 10, 11, 11, 0, 0, 1, 1, 2, 2, 2, 3, 4, 4, 5, 5, 5, 6, 6, 7, 7, 8]
SPECIAL = {7: ('nm', 'Новолуние в Козероге, 23:25'), 10: ('st', 'Марс разворачивается назад'), 22: ('fm', 'Полнолуние во Льве, 15:17')}
HOUSE = ['личности и самоощущения', 'денег и ценностей', 'общения и учебы', 'дома и семьи', 'любви и творчества', 'работы и здоровья',
         'партнерства', 'общих ресурсов и близости', 'поездок и учебы', 'карьеры и статуса', 'друзей и планов', 'отдыха и тишины']
DM = {9: 'Козероге', 10: 'Водолее', 8: 'Стрельце', 5: 'Деве', 4: 'Льве', 0: 'Овне'}


def house(sign_i, planet_sign):
    return (planet_sign - sign_i) % 12 + 1


def days_of(i):
    good = [d for d in range(1, 32) if d not in SPECIAL and MOON[d] % 4 == i % 4]
    bad = [d for d in range(1, 32) if d not in SPECIAL and MOON[d] == (i + 6) % 12]
    return good, bad


def dlist(ds):
    ds = list(ds)
    if not ds:
        return ''
    return (', '.join(map(str, ds[:-1])) + ' и ' + str(ds[-1]) if len(ds) > 1 else str(ds[0])) + ' ' + MGEN


def key_dates(i):
    h = lambda ps: house(i, ps)
    return [
        ('7 января', f'Новолуние в Козероге, в вашем {h(9)} доме, сфере {HOUSE[h(9)-1]}. Время загадать цели и начать новое.'),
        ('7 января', f'Венера переходит в Стрелец, в ваш {h(8)} дом: тема {HOUSE[h(8)-1]} становится теплее.'),
        ('10 января', f'Марс разворачивается назад в Деве, в вашем {h(5)} доме, до 1 апреля. В сфере {HOUSE[h(5)-1]} дела идут медленнее.'),
        ('13 января', f'Меркурий входит в Водолей, в ваш {h(10)} дом: больше разговоров и идей в сфере {HOUSE[h(10)-1]}.'),
        ('17 января', 'Венера в квадрате к Марсу: легко поссориться из-за мелочей. Не выясняйте отношения на эмоциях.'),
        ('20 января', f'Солнце входит в Водолей, в ваш {h(10)} дом. Фокус месяца смещается на сферу {HOUSE[h(10)-1]}.'),
        ('22 января', f'Полнолуние во Льве, в вашем {h(4)} доме, сфере {HOUSE[h(4)-1]}. Итоги и пик эмоций.'),
        ('29 января', 'Венера в гармонии с Юпитером: день для свиданий, подарков и примирений.'),
    ]


CSS = '''<style>
.gm-cal{padding:30px 34px}
.gm-cal .hd{display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap;margin:0 0 14px}
.gm-cal .hd b{font-family:'Oswald','Oswald Fallback',sans-serif;font-weight:600;font-size:26px;text-transform:uppercase}
.gm-g{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}
.gm-g .w{font-size:12px;font-weight:700;color:#6B6380;text-align:center;padding:4px 0}
.gm-g .d{position:relative;aspect-ratio:1.25;border-radius:14px;background:rgba(255,255,255,.6);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:16px}
.gm-g .d.g{background:#DDF3E6;color:#1E7A4A}
.gm-g .d.r{background:#FBE1E4;color:#B2384B}
.gm-g .d.nm,.gm-g .d.fm,.gm-g .d.st{background:#E9E2FB;color:#5B44BD}
.gm-g .d i{position:absolute;bottom:4px;left:50%;transform:translateX(-50%);font-style:normal;font-size:11px;line-height:1}
.gm-lg{display:flex;flex-wrap:wrap;gap:8px 18px;margin:14px 0 0;font-size:13px;color:#5E5675}
.gm-lg span{display:inline-flex;align-items:center;gap:6px}
.gm-lg u{display:inline-block;width:14px;height:14px;border-radius:5px}
.gm-days{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:16px 0 0}
.gm-days div{padding:14px 16px;border-radius:18px;background:rgba(255,255,255,.6);font-size:15px}
.gm-days b{display:block;font-size:13px;text-transform:uppercase;letter-spacing:.04em;margin:0 0 4px}
.gm-kd{list-style:none;padding:0;margin:0;display:grid;gap:10px}
.gm-kd li{display:grid;grid-template-columns:110px minmax(0,1fr);gap:14px;padding:12px 16px;border-radius:18px;background:rgba(255,255,255,.6);font-size:15px}
.gm-kd li b{color:#5B44BD}
.gm-adv{padding:28px 34px;background:linear-gradient(135deg,#6E56CF,#9A6BF0 60%,#F2768A);color:#fff;border-radius:32px;font-size:19px;line-height:1.5;font-weight:600}
.gm-adv span{display:block;font-size:12px;text-transform:uppercase;letter-spacing:.08em;opacity:.85;margin:0 0 8px;font-weight:700}
.gm-sky{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.gm-sky div{padding:16px 18px;border-radius:20px;background:rgba(255,255,255,.6);font-size:15px}
.gm-sky b{display:block;color:#5B44BD;margin:0 0 4px}
.gm-hub .card p{margin:4px 0 0;font-size:14px;color:#5E5675}
@media (max-width:760px){.gm-cal{padding:20px 16px}.gm-g{gap:4px}.gm-g .d{font-size:14px;border-radius:10px}.gm-days{grid-template-columns:1fr}.gm-kd li{grid-template-columns:1fr;gap:2px}.gm-adv{padding:22px 20px;font-size:17px}.gm-sky{grid-template-columns:1fr}}
</style>'''

TPL = open(os.path.join(P, 'signs', 'oven.html'), encoding='utf-8').read()


def page(path, title, desc, main, ld):
    s = TPL
    head, rest = s.split('</head>', 1)
    head = re.sub(r'<title>.*?</title>', f'<title>{html.escape(title)}</title>', head, flags=re.S)
    head = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{html.escape(desc)}">', head)
    head = re.sub(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="{SITE}{path}">', head)
    head = re.sub(r'\s*<meta (property="og:[^"]*"|name="twitter:[^"]*")[^>]*>', '', head)
    head = re.sub(r'\s*<script type="application/ld\+json">.*?</script>', '', head, flags=re.S)
    head += CSS + '\n' + ''.join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>\n' for x in ld)
    body = rest
    i, j = body.find('<main>'), body.find('</main>')
    body = body[:i] + '<main>\n' + main + '\n' + body[j:]
    body = re.sub(r'<script src="/js/znaki-video\.js[^"]*" defer></script>\n?', '', body)
    out = head + '</head>' + body
    fp = os.path.join(P, path.strip('/') + '.html') if path.count('/') > 1 else os.path.join(P, path.strip('/'), 'index.html')
    os.makedirs(os.path.dirname(fp), exist_ok=True)
    open(fp, 'w', encoding='utf-8').write(out)
    return fp


def calendar(i):
    good, bad = days_of(i)
    cells = ''.join(f'<div class="w">{w}</div>' for w in ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'])
    cells += '<div></div>' * 4  # 1 января 2027 пятница
    for d in range(1, 32):
        if d in SPECIAL:
            k, t = SPECIAL[d]
            mark = {'nm': '●', 'fm': '○', 'st': '♂'}[k]
            cells += f'<div class="d {k}" title="{t}">{d}<i>{mark}</i></div>'
        else:
            k = 'g' if d in good else 'r' if d in bad else ''
            cells += f'<div class="d {k}">{d}</div>'
    legend = ('<div class="gm-lg"><span><u style="background:#DDF3E6"></u>Благоприятный день</span><span><u style="background:#FBE1E4"></u>Напряженный день</span>'
              '<span><u style="background:#E9E2FB"></u>● новолуние 7, ○ полнолуние 22, ♂ Марс назад 10</span></div>')
    return f'<section class="gm-cal glass"><div class="hd"><b>Январь 2027</b><span>Луна по дням, время московское</span></div><div class="gm-g">{cells}</div>{legend}</section>', good, bad


def sign_page(slug):
    i = IDX[slug]
    _, name, gen, dat, prep, img, dates = D.SIGNS[i]
    t = D.T[slug]
    cal, good, bad = calendar(i)
    path = f'{BASE}/{slug}'
    title = f'Гороскоп на январь 2027 для {gen}: любовь, работа, удачные дни'
    h1 = f'Гороскоп на январь 2027: {name}'
    desc = f'Гороскоп на январь 2027 для знака {name}: любовь, работа, деньги и здоровье, благоприятные и напряженные дни, ключевые даты месяца.'
    if len(desc) > 160:
        desc = desc[:157].rsplit(' ', 1)[0] + '...'
    kd = ''.join(f'<li><b>{d}</b><span>{x}</span></li>' for d, x in key_dates(i))
    faq = [
        t['q'],
        (f'Какие дни благоприятны для {gen} в январе 2027?',
         f'Благоприятные дни: {dlist(good)}. В эти дни Луна идет по знакам вашей стихии, и дела складываются легче. Напряженные дни: {dlist(bad)}, Луна в противоположном знаке.'),
        ('Когда ретроградный Марс в 2027 году?',
         'Марс идет назад с 10 января по 1 апреля 2027 года в знаке Девы. В это время лучше доделывать начатое, а новые крупные проекты, покупки техники и операции переносить на апрель.'),
        (f'Чем личный гороскоп отличается от гороскопа для {gen}?',
         'Гороскоп по знаку учитывает только положение Солнца в день рождения и одинаков для всех представителей знака. Личный гороскоп строится по дате, времени и городу рождения: в нем видно, какие события касаются именно вас.'.replace('именно вас', 'вас лично')),
    ]
    others = ''.join(
        f'<a class="card glass" href="{BASE}/{s[0]}"><img src="/img/{s[5]}.webp" alt="{s[1]}" loading="lazy"><div><h3>{s[1]}</h3><p>{D.THEME[s[0]]}</p></div></a>'
        for s in D.SIGNS if s[0] != slug)
    main = (
        f'<p class="crumbs"><a href="/">Главная</a> · <a href="{BASE}">Гороскоп на январь 2027</a> · {name}</p>'
        f'<section class="hero glass"><img src="/img/{img}.webp" alt="Знак зодиака {name}"><div><h1>Гороскоп на январь 2027: <em>{name}</em></h1>'
        f'<div class="meta"><span>{dates}</span><span>Тема месяца: <b>{D.THEME[slug].lower()}</b></span><span>Ключевые дни: <b>7, 22 и 29 января</b></span></div>'
        f'<p class="intro">{t["intro"]}</p></div></section>'
        f'<h2 id="kalendar">Календарь {gen} <em>на январь</em></h2>{cal}'
        f'<div class="gm-days"><div><b style="color:#1E7A4A">Благоприятные дни</b>{dlist(good)}</div><div><b style="color:#B2384B">Напряженные дни</b>{dlist(bad)}</div></div>'
        f'<h2 id="lyubov">Любовь и <em>отношения</em></h2><section class="sec glass"><div class="wide"><p>{t["love"]}</p></div></section>'
        f'<h2 id="rabota">Работа и <em>деньги</em></h2><section class="sec glass"><div class="wide"><p>{t["work"]}</p></div></section>'
        f'<h2 id="zdorove">Здоровье и <em>энергия</em></h2><section class="sec glass"><div class="wide"><p>{t["health"]}</p></div></section>'
        f'<h2 id="daty">Ключевые даты <em>января</em></h2><section class="sec glass"><div class="wide"><ul class="gm-kd">{kd}</ul></div></section>'
        f'<h2 id="sovet">Совет <em>месяца</em></h2><div class="gm-adv"><span>{name}, январь 2027</span>{t["advice"]}</div>'
        f'<h2 id="voprosy">Вопросы о январе <em>для {gen}</em></h2><section id="faq" class="sec glass">'
        + ''.join(f'<div class="wide"><h3>{q}</h3><p>{a}</p></div>' for q, a in faq) +
        f'</section><h2>Январь для других <em>знаков</em></h2><div class="grid gm-hub">{others}</div>'
    )
    ld = [
        {'@context': 'https://schema.org', '@type': 'Article', 'headline': h1, 'description': desc, 'inLanguage': 'ru',
         'datePublished': '2026-12-24T12:00:00+03:00', 'dateModified': '2026-12-24T12:00:00+03:00', 'author': {'@type': 'Organization', 'name': 'Lunarius', 'url': 'https://lunarius.ru/'},
         'publisher': {'@type': 'Organization', 'name': 'Lunarius', 'url': SITE}, 'mainEntityOfPage': SITE + path, 'image': f'{SITE}/img/{img}.webp'},
        {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in faq]},
        {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Главная', 'item': SITE + '/'},
            {'@type': 'ListItem', 'position': 2, 'name': 'Гороскоп на январь 2027', 'item': SITE + BASE},
            {'@type': 'ListItem', 'position': 3, 'name': name, 'item': SITE + path}]},
    ]
    return page(path, title, desc, main, ld)


def hub():
    title = 'Гороскоп на январь 2027 для всех знаков зодиака'
    desc = 'Гороскоп на январь 2027 для 12 знаков: новолуние 7 января, полнолуние 22 января, ретроградный Марс с 10 января. Любовь, работа и удачные дни.'
    cards = ''.join(
        f'<a class="card glass" href="{BASE}/{s[0]}"><img src="/img/{s[5]}.webp" alt="Гороскоп на январь 2027: {s[1]}" loading="lazy"><div><h3>{s[1]}</h3><p>{D.THEME[s[0]]}</p></div></a>'
        for s in D.SIGNS)
    sky = [
        ('Солнце', 'В Козероге до 20 января, затем в Водолее. Первая половина месяца про цели и порядок, вторая про идеи и друзей.'),
        ('Новолуние 7 января', 'В Козероге, 23:25 по Москве. Лучший момент года, чтобы записать цели и начать долгий проект.'),
        ('Ретроградный Марс', 'С 10 января по 1 апреля в Деве. Доделываем старое, крупные покупки и операции переносим на весну.'),
        ('Венера в Стрельце', 'С 7 января. Хочется впечатлений, поездок и легких отношений. 29 января день для свиданий.'),
        ('Полнолуние 22 января', 'Во Льве, 15:17 по Москве. Пик эмоций и итоги в теме любви, творчества и признания.'),
        ('Юпитер назад', 'Во Льве до 13 апреля. Время пересмотреть планы и вернуться к тому, что бросили.'),
    ]
    faq = [
        ('Когда новолуние и полнолуние в январе 2027?', 'Новолуние 7 января в 23:25 по Москве в знаке Козерога. Полнолуние 22 января в 15:17 по Москве в знаке Льва.'),
        ('Есть ли ретроградные планеты в январе 2027?', 'Да. Марс идет назад с 10 января по 1 апреля в Деве, Юпитер во Льве до 13 апреля, Уран в Близнецах до 8 февраля. Меркурий в январе идет прямо.'),
        ('Будут ли затмения в январе 2027?', 'Нет. Ближайшие затмения 6 февраля (кольцевое солнечное в Водолее) и 21 февраля (полутеневое лунное в Деве).'),
        ('Как узнать гороскоп на январь лично для себя?', 'Гороскоп по знаку общий для всех, кто родился под этим знаком. Личный гороскоп на месяц строится по дате, времени и городу рождения и показывает ваши дни и события.'),
    ]
    main = (
        f'<p class="crumbs"><a href="/">Главная</a> · Гороскоп на январь 2027</p>'
        f'<section class="sec glass" style="display:block"><h1 style="margin:0 0 14px">Гороскоп на январь <em>2027</em></h1>'
        f'<p class="intro">Январь 2027 начинается с энергии Козерога: время ставить цели и браться за долгие дела. Новолуние 7 января дает старт году, '
        f'а с 10 января Марс разворачивается назад и до апреля просит не спешить. Ниже общий фон месяца и гороскоп для каждого знака: любовь, работа, '
        f'деньги, благоприятные и напряженные дни.</p></section>'
        f'<h2 id="znaki">Выберите <em>свой знак</em></h2><div class="grid gm-hub">{cards}</div>'
        f'<h2 id="nebo">Небо января <em>2027</em></h2><section class="sec glass"><div class="wide"><div class="gm-sky">'
        + ''.join(f'<div><b>{a}</b>{b}</div>' for a, b in sky) +
        f'</div></div></section>'
        f'<h2 id="voprosy">Вопросы о <em>январе 2027</em></h2><section id="faq" class="sec glass">'
        + ''.join(f'<div class="wide"><h3>{q}</h3><p>{a}</p></div>' for q, a in faq) + '</section>'
    )
    ld = [
        {'@context': 'https://schema.org', '@type': 'CollectionPage', 'name': title, 'description': desc, 'url': SITE + BASE, 'inLanguage': 'ru'},
        {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in faq]},
        {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Главная', 'item': SITE + '/'},
            {'@type': 'ListItem', 'position': 2, 'name': 'Гороскоп на январь 2027', 'item': SITE + BASE}]},
    ]
    return page(BASE, title, desc, main, ld)


if __name__ == '__main__':
    out = [hub()] + [sign_page(s) for s in ORDER]
    BAN = ['очень', 'самый', 'самая', 'самое', 'самые', 'особенно', 'именно', 'одна из', 'настоящий', 'идеальн', 'сейчас', 'обычно', '—', 'ё']
    for f in out:
        s = open(f, encoding='utf-8').read()
        m = s[s.find('<main>'):s.find('</main>')].lower() + re.search(r'<title>(.*?)</title>', s).group(1).lower()
        bad = [w for w in BAN if w in re.sub(r'<[^>]+>', ' ', m)]
        assert not bad, (f, bad)
    print('goroskop pages:', len(out))
