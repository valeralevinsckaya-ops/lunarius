# Собирает страницы о 2027 годе:
#   /goroskop-na-2027-god/<знак> (12 страниц), статью /blog/god-ognennoy-kozy-2027 и календарь /retrogradnyy-merkuriy-2027.
# Тексты и данные: docs/year_2027.py. Шапка, подвал и стили берутся со страницы знака /signs/oven и статьи /blog/natalnaya-karta.
# Также ставит карточку статьи в /blog и ссылки на новые страницы со страниц знаков, гороскопа на январь и календарей
# (маркеры <!--y27-->, повторный запуск безопасен).
# После сборки: python3 scripts/apply_nav.py && python3 scripts/build_sitemap.py
import os, re, sys, json, html, datetime
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'public')
sys.path.insert(0, os.path.join(ROOT, 'docs'))
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
import year_2027 as D
import build_goroskop_month as G
import add_product_links as APL

SITE = 'https://lunarius.ru'
BASE = '/goroskop-na-2027-god'
ART = '/blog/god-ognennoy-kozy-2027'
MERC = '/retrogradnyy-merkuriy-2027'
ECL = '/kalendar-zatmeniy-2027'
PUB = '2026-12-26'
IDX = {s[0]: i for i, s in enumerate(D.SIGNS)}
START, END = '<!--meta:start-->', '<!--meta:end-->'
LEO, VIRGO, ARIES, GEMINI, AQUA = 4, 5, 0, 2, 10

VENUS = ['20 апреля - 15 мая', '15 мая - 8 июня', '8 июня - 3 июля', '3 - 27 июля', '27 июля - 20 августа', '20 августа - 14 сентября',
         '14 сентября - 8 октября', '8 октября - 1 ноября', '7 января - 3 февраля и 1 - 25 ноября',
         '3 февраля - 1 марта и 25 ноября - 19 декабря', '1 - 26 марта и с 19 декабря', '26 марта - 20 апреля']

# события по месяцам: (текст, вид, знак события). Виды: new, full, retro, slow, jup, plain
MONTHS = [
    ('Январь', [('7 января новолуние в Козероге', 'new', 9), ('С 10 января Марс идет назад в Деве', 'slow', 5)]),
    ('Февраль', [('6 февраля солнечное затмение в Водолее', 'new', 10), ('С 9 февраля по 3 марта Меркурий идет назад в Рыбах и Водолее', 'retro', 11)]),
    ('Март', [('8 марта новолуние в Рыбах', 'new', 11), ('22 марта полнолуние в Весах', 'full', 6)]),
    ('Апрель', [('1 апреля Марс идет вперед, 13 апреля разворачивается Юпитер: дела, которые стояли с января, сдвигаются с места', 'plain', None), ('7 апреля новолуние в Овне', 'new', 0)]),
    ('Май', [('6 мая новолуние в Тельце', 'new', 1), ('20 мая полнолуние в Скорпионе', 'full', 7)]),
    ('Июнь', [('4 июня новолуние в Близнецах', 'new', 2), ('С 10 июня по 4 июля Меркурий идет назад в Раке и Близнецах', 'retro', 3)]),
    ('Июль', [('18 июля лунное затмение в Козероге', 'full', 9), ('26 июля Юпитер входит в Деву', 'jup', 5)]),
    ('Август', [('2 августа полное солнечное затмение во Льве', 'new', 4), ('17 августа лунное затмение в Водолее', 'full', 10)]),
    ('Сентябрь', [('16 сентября полнолуние в Рыбах', 'full', 11), ('30 сентября новолуние в Весах', 'new', 6)]),
    ('Октябрь', [('С 7 по 28 октября Меркурий идет назад в Скорпионе и Весах', 'retro', 7), ('15 октября полнолуние в Овне', 'full', 0)]),
    ('Ноябрь', [('14 ноября полнолуние в Тельце', 'full', 1), ('28 ноября новолуние в Стрельце', 'new', 8)]),
    ('Декабрь', [('13 декабря полнолуние в Близнецах', 'full', 2), ('27 декабря новолуние в Козероге', 'new', 9)]),
]


def house(i, s):
    return (s - i) % 12 + 1


def event_text(i, ev):
    text, kind, s = ev
    if kind == 'plain':
        return text + '.'
    h = house(i, s)
    tip = {'new': D.NEW, 'full': D.FULL, 'retro': D.RETRO}.get(kind)
    if tip:
        return f'{text}, ваш {h} дом: {tip[h - 1]}.'
    if kind == 'slow':
        return f'{text}, ваш {h} дом: в сфере {D.HOUSE[h - 1]} дела идут медленнее до 1 апреля.'
    if kind == 'jup':
        return f'{text}, ваш {h} дом: удача на год переходит в сферу {D.HOUSE[h - 1]}.'


CSS = G.CSS + '''<style>
.y27-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.y27-two div{padding:24px 28px;border-radius:28px;background:rgba(255,255,255,.62);border:1px solid rgba(255,255,255,.9);font-size:15.5px}
.y27-two b{display:block;font-family:'Oswald','Oswald Fallback',sans-serif;font-weight:600;font-size:22px;text-transform:uppercase;margin:0 0 8px;color:#5B44BD}
.sec ul.y27-m,.sec .mr-sp ul{padding:0}.y27-m{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.y27-m li{padding:16px 20px;border-radius:20px;background:rgba(255,255,255,.62);font-size:15px}
.y27-m li b{display:block;font-family:'Oswald','Oswald Fallback',sans-serif;font-weight:600;font-size:18px;text-transform:uppercase;color:#5B44BD;margin:0 0 6px}
.y27-m li span{display:block}.y27-m li span+span{margin-top:6px}
.y27-pick{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:16px 0 0}
.y27-pick div{padding:14px 18px;border-radius:18px;background:rgba(255,255,255,.62);font-size:15px}
.y27-pick b{display:block;font-size:13px;text-transform:uppercase;letter-spacing:.04em;margin:0 0 4px}
.y27-l{margin:20px 0 0;font-size:15.5px;line-height:1.8}.y27-l a{color:#5B44BD}
@media (max-width:760px){.y27-two,.y27-m,.y27-pick{grid-template-columns:1fr}.y27-two div{padding:20px}}
</style>'''

TPL = open(os.path.join(P, 'signs', 'oven.html'), encoding='utf-8').read()
BLOG_TPL = open(os.path.join(P, 'blog', 'natalnaya-karta.html'), encoding='utf-8').read()


def meta_block(title, desc, path, ld, og_type='article', image='/og-image.jpg'):
    e = html.escape
    return (START + '\n'
            f'<meta property="og:type" content="{og_type}">\n<meta property="og:site_name" content="Lunarius">\n<meta property="og:locale" content="ru_RU">\n'
            f'<meta property="og:title" content="{e(title)}">\n<meta property="og:description" content="{e(desc)}">\n'
            f'<meta property="og:url" content="{SITE}{path}">\n<meta property="og:image" content="{SITE}{image}">\n'
            '<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta name="twitter:card" content="summary_large_image">\n'
            + ''.join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>\n' for x in ld) + END)


def set_head(s, title, desc, path, ld, css='', og_type='article'):
    head, rest = s.split('</head>', 1)
    head = re.sub(re.escape(START) + r'.*?' + re.escape(END), '', head, flags=re.S)
    head = re.sub(r'<title>.*?</title>', lambda m: f'<title>{html.escape(title)}</title>', head, flags=re.S)
    head = re.sub(r'<meta name="description" content="[^"]*">', lambda m: f'<meta name="description" content="{html.escape(desc)}">', head)
    head = re.sub(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="{SITE}{path}">', head)
    head = re.sub(r'\s*<meta (property="og:[^"]*"|name="twitter:[^"]*")[^>]*>', '', head)
    head = re.sub(r'\s*<script type="application/ld\+json">.*?</script>', '', head, flags=re.S)
    return head.rstrip() + '\n' + css + '\n' + meta_block(title, desc, path, ld, og_type) + '\n</head>' + rest


def write(rel, s):
    fp = os.path.join(P, rel)
    os.makedirs(os.path.dirname(fp), exist_ok=True)
    open(fp, 'w', encoding='utf-8').write(s)
    return fp


def sign_shell(path, title, desc, main, ld, css=CSS):
    s = set_head(TPL, title, desc, path, ld, css)
    i, j = s.find('<main>'), s.find('</main>')
    return s[:i] + '<main>\n' + main + '\n' + s[j:]


def crumbs_ld(items):
    return {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': n + 1, 'name': name, 'item': SITE + url} for n, (name, url) in enumerate(items)]}


def faq_ld(faq):
    return {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [
        {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': re.sub(r'<[^>]+>', '', a)}} for q, a in faq]}


def article_ld(h1, desc, path, image='/og-image.jpg'):
    return {'@context': 'https://schema.org', '@type': 'Article', 'headline': h1, 'description': desc, 'inLanguage': 'ru',
            'datePublished': PUB, 'dateModified': PUB, 'author': {'@type': 'Organization', 'name': 'Lunarius'},
            'publisher': {'@type': 'Organization', 'name': 'Lunarius', 'url': SITE}, 'mainEntityOfPage': SITE + path, 'image': SITE + image}


def two(t):
    """Длинный текст делим на два абзаца по границе предложений ближе к середине."""
    parts = re.split(r'(?<=[.!?]) (?=[А-ЯA-Z0-9])', t)
    if len(parts) < 4:
        return f'<p>{t}</p>'
    k = len(parts) // 2
    return f'<p>{" ".join(parts[:k])}</p><p style="margin-top:12px">{" ".join(parts[k:])}</p>'


def prognoz_banner(rel):
    return APL.banner('prognoz', rel)


# ---------- 12 страниц знаков ----------
def sign_page(slug):
    i = IDX[slug]
    _, name, gen, dat, prep, img, dates = D.SIGNS[i]
    t = D.T[slug]
    path = f'{BASE}/{slug}'
    rel = path.strip('/') + '.html'
    title = f'Гороскоп на 2027 год для {gen}: любовь, деньги, работа'
    h1 = f'Гороскоп на 2027 год: {name}'
    desc = f'Гороскоп на 2027 год для знака {name}: любовь, работа и деньги, здоровье, прогноз для женщин и мужчин, события по месяцам и удачные периоды.'
    hl, hv, hs, hu, ha = house(i, LEO), house(i, VIRGO), house(i, ARIES), house(i, GEMINI), house(i, AQUA)
    cards = [
        (f'Юпитер во Льве до 26 июля, {hl} дом', D.JUP[hl - 1]),
        (f'Юпитер в Деве с 26 июля, {hv} дом', D.JUP[hv - 1]),
        (f'Сатурн в Овне весь год, {hs} дом', D.SAT[hs - 1]),
        (f'Уран в Близнецах, {hu} дом', D.URA[hu - 1]),
        (f'Затмения, {ha} и {hl} дома', f'Затмения 6 февраля, 2 и 17 августа меняют сферу {D.HOUSE[ha - 1]} и сферу {D.HOUSE[hl - 1]}. Даты и время есть в <a href="{ECL}">календаре затмений 2027</a>.'),
        ('Венера в вашем знаке', f'{VENUS[i]}. Время свиданий, покупок для себя и перемен во внешности.'),
    ]
    months = ''.join(f'<li><b>{m}</b>' + ''.join(f'<span>{event_text(i, e)}</span>' for e in evs) + '</li>' for m, evs in MONTHS)
    mh = [(house(i, 11), house(i, 10)), (house(i, 3), house(i, 2)), (house(i, 7), house(i, 6))]
    faq = [
        t['q'],
        (f'Какие месяцы 2027 года удачны для {gen}?',
         f'Удачные месяцы: {t["best"]}. Больше осторожности нужно в периоды: {t["care"]}. Венера идет по знаку {gen}: {VENUS[i]}.'),
        (f'Когда ретроградный Меркурий в 2027 году и как он влияет на {gen}?',
         f'Три периода: 9 февраля - 3 марта, 10 июня - 4 июля и 7 - 28 октября. У {gen} они проходят по домам {mh[0][0]} и {mh[0][1]}, {mh[1][0]} и {mh[1][1]}, {mh[2][0]} и {mh[2][1]}. '
         'В эти дни перепроверяйте документы и не спешите с покупками техники.'),
        (f'Чем личный прогноз отличается от гороскопа для {gen}?',
         f'Гороскоп для {gen} учитывает только положение Солнца в день рождения. Личный прогноз строится по дате, времени и городу рождения: '
         'в нем видно, какие события года касаются вас и в какие дни их ждать.'),
    ]
    others = ''.join(
        f'<a class="card glass" href="{BASE}/{s[0]}"><img src="/img/{s[5]}.webp" alt="Гороскоп на 2027 год: {s[1]}" loading="lazy"><div><h3>{s[1]}</h3><p>{D.THEME[s[0]]}</p></div></a>'
        for s in D.SIGNS if s[0] != slug)
    main = (
        f'<p class="crumbs"><a href="/">Главная</a> · <a href="{ART}">Год Огненной Козы 2027</a> · {name}</p>'
        f'<section class="hero glass"><img src="/img/{img}.webp" alt="Знак зодиака {name}"><div><h1>Гороскоп на 2027 год: <em>{name}</em></h1>'
        f'<div class="meta"><span>{dates}</span><span>Тема года: <b>{D.THEME[slug][0].lower() + D.THEME[slug][1:]}</b></span></div>'
        f'<p class="intro">{t["intro"]}</p></div></section>'
        f'<div class="y27-pick"><div><b style="color:#1E7A4A">Удачные месяцы</b>{t["best"].capitalize()}</div><div><b style="color:#B2384B">Осторожные периоды</b>{t["care"].capitalize()}</div></div>'
        f'<h2 id="sobytiya">Главные события года <em>для {gen}</em></h2><section class="sec glass"><div class="wide"><div class="gm-sky">'
        + ''.join(f'<div><b>{a}</b>{b}</div>' for a, b in cards) + '</div></div></section>'
        f'<h2 id="lyubov">Любовь и <em>отношения</em></h2><section class="sec glass"><div class="wide">{two(t["love"])}</div></section>'
        f'<h2 id="rabota">Работа и <em>деньги</em></h2><section class="sec glass"><div class="wide">{two(t["work"])}</div></section>'
        + prognoz_banner(rel) +
        f'<h2 id="zdorove">Здоровье и <em>энергия</em></h2><section class="sec glass"><div class="wide"><p>{t["health"]}</p></div></section>'
        f'<h2 id="zhenshchina-muzhchina">{name} в 2027 году: <em>женщина и мужчина</em></h2>'
        f'<div class="y27-two"><div><b>{D.WOMAN[i]}</b>{t["woman"]}</div><div><b>{D.MAN[i]}</b>{t["man"]}</div></div>'
        f'<h2 id="mesyacy">Гороскоп {gen} <em>по месяцам</em></h2><section class="sec glass"><div class="wide"><ul class="y27-m">{months}</ul>'
        f'<p class="y27-l">Дома считаются от знака Солнца. Периоды, когда Меркурий идет назад, разобраны в <a href="{MERC}">календаре ретроградного Меркурия 2027</a>.</p></div></section>'
        f'<h2 id="sovet">Совет <em>года</em></h2><div class="gm-adv"><span>{name}, 2027 год</span>{t["advice"]}</div>'
        f'<h2 id="voprosy">Вопросы о 2027 годе <em>для {gen}</em></h2><section id="faq" class="sec glass">'
        + ''.join(f'<div class="wide"><h3>{q}</h3><p>{a}</p></div>' for q, a in faq) + '</section>'
        f'<p class="y27-l">Читайте также: <a href="{ART}">год Огненной Козы 2027: что ждет знаки</a>, <a href="/goroskop-na-yanvar-2027/{slug}">гороскоп на январь 2027 для {gen}</a>, '
        f'<a href="/signs/{slug}">характеристика знака {name}</a>, <a href="{MERC}">ретроградный Меркурий 2027</a>.</p>'
        f'<h2>2027 год для других <em>знаков</em></h2><div class="grid gm-hub">{others}</div>'
        + APL.cards('prognoz')
    )
    ld = [article_ld(h1, desc, path, f'/img/{img}.webp'), faq_ld(faq),
          crumbs_ld([('Главная', '/'), ('Год Огненной Козы 2027', ART), (name, path)])]
    return write(rel, sign_shell(path, title, desc, main, ld))


# ---------- ретроградный Меркурий ----------
# (начало тени, разворот назад, разворот вперед, конец тени) по Москве
MERCURY = [
    dict(n=1, pre='2027-01-25', r='2027-02-09T20:35', d='2027-03-03T15:34', post='2027-03-23', dates='9 февраля - 3 марта',
         signs='Рыбы и Водолей', s=(11, 10), deg='от 5° Рыб до 20° Водолея', back='18 февраля Меркурий возвращается в Водолей',
         days=22, tone='Чувства, мечты, планы и техника',
         text='Период начинается в Рыбах: путаются чувства, обещания и сроки. С 18 февраля Меркурий возвращается в Водолей, и сбои переходят в технику, сети и общие планы. На эти же недели выпадают два затмения, 6 и 21 февраля, поэтому февраль выходит нервным.',
         do='Перечитать старые планы, восстановить связи с друзьями, сделать резервные копии.',
         dont='Покупать телефон и компьютер, запускать сайт, давать обещания на эмоциях.'),
    dict(n=2, pre='2027-05-26', r='2027-06-10T21:18', d='2027-07-04T22:40', post='2027-07-19', dates='10 июня - 4 июля',
         signs='Рак и Близнецы', s=(3, 2), deg='от 6° Рака до 27° Близнецов', back='26 июня Меркурий возвращается в Близнецы',
         days=24, tone='Семья, дом, переписка и поездки',
         text='Летний период длиннее других. В Раке он поднимает семейные разговоры, вопросы жилья и воспоминания. С 26 июня Меркурий идет по Близнецам, своему знаку: теряются письма, срываются встречи, путаются билеты. Отпуск в эти дни лучше планировать с запасом по времени.',
         do='Навестить родных, разобрать фото и бумаги, вернуться к брошенной учебе.',
         dont='Подписывать ипотеку и аренду, покупать билеты впритык, спорить в переписке.'),
    dict(n=3, pre='2027-09-17', r='2027-10-07T17:40', d='2027-10-28T17:10', post='2027-11-13', dates='7 - 28 октября',
         signs='Скорпион и Весы', s=(7, 6), deg='от 4° Скорпиона до 19° Весов', back='16 октября Меркурий возвращается в Весы',
         days=21, tone='Деньги, доверие, договоры и отношения',
         text='Осенний период начинается в Скорпионе: всплывают тайны, долги и вопросы доверия. С 16 октября Меркурий возвращается в Весы и проверяет договоры и отношения. Возвращаются бывшие партнеры, в делах и в любви. Решения о браке и разводе отложите до ноября.',
         do='Сверить счета и налоги, вернуть долги, честно поговорить с партнером.',
         dont='Брать кредит, подписывать партнерские договоры, начинать отношения в спешке.'),
]
OTHER_RETRO = [
    ('Марс', '10 января - 1 апреля', 'Дева и Лев', 'Силы и скорость снижаются. Доделывайте начатое, большие старты переносите на апрель.'),
    ('Юпитер', 'до 13 апреля', 'Лев', 'Пересмотр целей и планов роста. С 13 апреля удача идет вперед.'),
    ('Плутон', '8 мая - 18 октября', 'Водолей', 'Глубокие перемены идут внутри. Время расставаться с тем, что отжило.'),
    ('Нептун', '10 июля - 15 декабря', 'Овен', 'Спадают иллюзии. Вы яснее видите, во что верите.'),
    ('Сатурн', '9 августа - 24 декабря', 'Овен', 'Проверка обязательств. Возвращаются дела, которые вы не довели до конца.'),
    ('Уран', 'до 8 февраля и с 15 сентября', 'Близнецы', 'Перемены зреют внутри и выходят наружу после разворота.'),
    ('Венера', 'в 2027 году назад не идет', '', 'Год без ретроградной Венеры: для свадеб и перемен во внешности нет долгих запретных периодов.'),
]

MERC_CSS = '''<style>
.mr-hero{padding:44px 48px;display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:40px;align-items:center;overflow:hidden}
.mr-hero h1{margin:0 0 16px;font-family:'Oswald','Oswald Fallback',sans-serif;font-weight:600;font-size:60px;line-height:1;text-transform:uppercase}
.mr-hero h1 em{font-style:normal;color:#6E56CF}
.mr-hero p{margin:0;font-size:17px;max-width:620px}
.mr-hero .mr-now{display:inline-flex;align-items:center;gap:10px;margin:0 0 18px;padding:8px 16px;border-radius:999px;background:#fff;border:1px solid #E4DDF5;font-size:14px;line-height:1.3;font-weight:700}
.mr-now i{flex:none;width:10px;height:10px;border-radius:50%;background:#2FA36B;box-shadow:0 0 0 4px rgba(47,163,107,.2)}
.mr-now.r i{background:#E0506A;box-shadow:0 0 0 4px rgba(224,80,106,.2)}.mr-now.s i{background:#E7A63B;box-shadow:0 0 0 4px rgba(231,166,59,.2)}
.mr-pl{position:relative;width:260px;height:260px;margin:0 auto}
.mr-pl .orb{position:absolute;inset:0;border-radius:50%;border:1.5px dashed rgba(110,86,207,.4)}
.mr-pl .sun{position:absolute;left:50%;top:50%;width:92px;height:92px;margin:-46px 0 0 -46px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#FFE7B0,#F7B25A 55%,#F2768A);box-shadow:0 0 60px rgba(247,178,90,.7)}
.mr-pl .me{position:absolute;inset:0;animation:mr-spin 14s linear infinite reverse}
.mr-pl .me:after{content:'';position:absolute;left:50%;top:-15px;width:30px;height:30px;margin-left:-15px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#D9CCFB,#6E56CF 65%,#3E2C8F);box-shadow:0 6px 18px rgba(62,44,143,.45)}
@keyframes mr-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.mr-pl .me{animation:none}}
.mr-tl{padding:30px 34px}
.mr-tl .bar{position:relative;height:54px;border-radius:16px;background:rgba(255,255,255,.7);overflow:hidden}
.mr-tl .bar u{position:absolute;top:0;bottom:0;background:rgba(110,86,207,.16)}
.mr-tl .bar b{position:absolute;top:0;bottom:0;background:linear-gradient(135deg,#6E56CF,#F2768A);display:flex;align-items:center;justify-content:center;color:#fff;font-size:13px;font-weight:800}
.mr-tl .bar s{position:absolute;top:0;bottom:0;width:1px;background:rgba(42,35,64,.1)}
.mr-tl .bar em{position:absolute;top:-2px;bottom:-2px;width:3px;margin-left:-1px;background:#2A2340;border-radius:2px;display:none}
.mr-tl .ms{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));margin:8px 0 0;font-size:12px;font-weight:700;color:#6B6380;text-align:center}
.mr-tl .lg{display:flex;flex-wrap:wrap;gap:8px 20px;margin:14px 0 0;font-size:13px;color:#5E5675}
.mr-tl .lg span{display:inline-flex;align-items:center;gap:7px}.mr-tl .lg i{display:inline-block;width:16px;height:12px;border-radius:4px}
.mr-c{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px}
.mr-c article{padding:28px 28px 26px;display:flex;flex-direction:column}
.mr-c .no{font-size:12px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#6E56CF;margin:0 0 10px}
.mr-c h3{margin:0 0 6px;font-family:'Oswald','Oswald Fallback',sans-serif;font-weight:600;font-size:30px;line-height:1.05;text-transform:uppercase}
.mr-c .sg{font-weight:700;color:#5B44BD;margin:0 0 12px}
.mr-c p{margin:0 0 12px;font-size:15px}
.mr-c dl{margin:auto 0 0;display:grid;gap:8px;font-size:14px}
.mr-c dl div{padding:10px 14px;border-radius:14px;background:rgba(255,255,255,.7)}
.mr-c dt{font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#6B6380;margin:0 0 2px}.mr-c dd{margin:0}
.mr-dd{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.mr-dd div{padding:24px 28px;border-radius:28px;background:rgba(255,255,255,.62);border:1px solid rgba(255,255,255,.9)}
.mr-dd b{display:block;font-family:'Oswald','Oswald Fallback',sans-serif;font-weight:600;font-size:22px;text-transform:uppercase;margin:0 0 10px}
.mr-dd ul{margin:0;padding-left:20px;font-size:15.5px;line-height:1.7}
.mr-sg{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px}
.mr-sg button{font:inherit;font-size:14px;font-weight:700;padding:9px 16px;border-radius:999px;border:1px solid #DDD3F2;background:#fff;color:#2A2340;cursor:pointer}
.mr-sg button[aria-pressed=true]{background:#6E56CF;border-color:#6E56CF;color:#fff}
.mr-sp{display:none}.mr-sp.on{display:block}
.mr-sp h3{margin:0 0 12px;font-family:'Oswald','Oswald Fallback',sans-serif;font-weight:600;font-size:24px;text-transform:uppercase}
.mr-sp ul{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.mr-sp li{display:grid;grid-template-columns:170px minmax(0,1fr);gap:14px;padding:12px 16px;border-radius:18px;background:rgba(255,255,255,.62);font-size:15px}
.mr-sp li b{color:#5B44BD}
.mr-sp p{margin:14px 0 0;font-size:15px}
.mr-t{overflow:auto}.mr-t table{border-collapse:collapse;width:100%;font-size:15px}
.mr-t th,.mr-t td{padding:12px 14px;border-bottom:1px solid rgba(110,86,207,.16);text-align:left;vertical-align:top}
.mr-t th{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#6B6380}.mr-t td:first-child{font-weight:800;color:#5B44BD;white-space:nowrap}
@media (max-width:1000px){.mr-c{grid-template-columns:1fr}.mr-hero{grid-template-columns:1fr}.mr-pl{width:180px;height:180px;order:-1}.mr-pl .sun{width:64px;height:64px;margin:-32px 0 0 -32px}}
@media (max-width:760px){.mr-hero .mr-now{font-size:13px;padding:7px 12px;gap:8px;margin-bottom:14px}.mr-tl .ms{font-size:10px}.mr-t table,.mr-t tbody,.mr-t tr,.mr-t td{display:block;width:100%}.mr-t tr:first-child{display:none}.mr-t tr{padding:12px 0;border-bottom:1px solid rgba(110,86,207,.16)}.mr-t td{padding:2px 0;border:0}.mr-hero{padding:26px 20px}.mr-hero h1{font-size:36px}.mr-tl{padding:20px 16px}.mr-tl .bar b{font-size:0}.mr-dd{grid-template-columns:1fr}.mr-dd div{padding:20px}.mr-sp li{grid-template-columns:1fr;gap:2px}.mr-c article{padding:22px 20px}}
</style>
<noscript><style>.mr-sp{display:block;margin:0 0 24px}.mr-sg,.mr-now{display:none}</style></noscript>'''


def yfrac(s):
    d = datetime.datetime.fromisoformat(s)
    return (d - datetime.datetime(2027, 1, 1)).total_seconds() / (365 * 86400) * 100


def mercury_page():
    path = MERC
    rel = 'retrogradnyy-merkuriy-2027.html'
    title = 'Ретроградный Меркурий 2027: даты, периоды, что делать'
    h1 = 'Ретроградный Меркурий 2027'
    desc = 'Ретроградный Меркурий в 2027 году: 9 февраля - 3 марта, 10 июня - 4 июля, 7 - 28 октября. Точное время по Москве, теневые периоды, влияние на знаки.'
    bands = ''
    for m in MERCURY:
        a, b, c, d = yfrac(m['pre']), yfrac(m['r']), yfrac(m['d']), yfrac(m['post'] + 'T23:59')
        bands += f'<u style="left:{a:.2f}%;width:{d - a:.2f}%"></u><b style="left:{b:.2f}%;width:{c - b:.2f}%">{m["n"]}</b>'
    ticks = ''.join(f'<s style="left:{yfrac(f"2027-{k:02d}-01"):.2f}%"></s>' for k in range(2, 13))
    ms = ''.join(f'<span>{x}</span>' for x in ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'])
    fmt = lambda s: f'{int(s[8:10])} {["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"][int(s[5:7]) - 1]}'
    cards = ''.join(
        f'<article class="glass"><p class="no">Период {m["n"]} · {m["days"]} {"день" if m["days"] == 21 else "дня"}</p><h3>{m["dates"]}</h3><p class="sg">{m["signs"]}: {m["tone"].lower()}</p>'
        f'<p>{m["text"]}</p><dl>'
        f'<div><dt>Разворот назад</dt><dd>{fmt(m["r"])}, {m["r"][11:]} по Москве</dd></div>'
        f'<div><dt>Разворот вперед</dt><dd>{fmt(m["d"])}, {m["d"][11:]} по Москве</dd></div>'
        f'<div><dt>Путь</dt><dd>{m["deg"]}</dd></div>'
        f'<div><dt>Тень до и после</dt><dd>с {fmt(m["pre"])} по {fmt(m["post"])}</dd></div>'
        f'<div><dt>Полезно</dt><dd>{m["do"]}</dd></div><div><dt>Отложить</dt><dd>{m["dont"]}</dd></div></dl></article>'
        for m in MERCURY)
    btns = ''.join(f'<button type="button" data-s="{s[0]}" aria-pressed="{"true" if k == 0 else "false"}">{s[1]}</button>' for k, s in enumerate(D.SIGNS))
    panels = ''
    for k, s in enumerate(D.SIGNS):
        rows = ''
        for m in MERCURY:
            h1_, h2_ = house(k, m['s'][0]), house(k, m['s'][1])
            cap = lambda x: x[0].upper() + x[1:]
            rows += (f'<li><b>{m["dates"]}</b><span>{h1_} дом, сфера {D.HOUSE[h1_ - 1]}. {cap(D.RETRO[h1_ - 1])}. '
                     f'Затем {h2_} дом, сфера {D.HOUSE[h2_ - 1]}: {D.RETRO[h2_ - 1]}.</span></li>')
        panels += (f'<div class="mr-sp{" on" if k == 0 else ""}" data-s="{s[0]}"><h3>{s[1]}: ретроградный Меркурий в 2027 году</h3><ul>{rows}</ul>'
                   f'<p>Весь год для знака: <a href="{BASE}/{s[0]}">гороскоп на 2027 год для {s[2]}</a>.</p></div>')
    other = ''.join(f'<tr><td>{a}</td><td>{b}{", " + c if c else ""}</td><td>{d}</td></tr>' for a, b, c, d in OTHER_RETRO)
    faq = [
        ('Когда ретроградный Меркурий в 2027 году?',
         'В 2027 году три периода: с 9 февраля по 3 марта в Рыбах и Водолее, с 10 июня по 4 июля в Раке и Близнецах, с 7 по 28 октября в Скорпионе и Весах. Всего 67 дней.'),
        ('Что нельзя делать в ретроградный Меркурий?',
         'Астрологи советуют не подписывать важные договоры, не покупать технику и транспорт, не запускать новые проекты и не начинать ремонт. Если отложить нельзя, перечитайте документы дважды и сохраните чеки.'),
        ('Что такое тень ретроградного Меркурия?',
         'Это две-три недели до разворота и после него. Меркурий в эти дни идет по тем же градусам, что и в ретро период. До разворота появляются темы, к которым вы вернетесь, после него дела приходят в порядок.'),
        ('Можно ли играть свадьбу в ретроградный Меркурий?',
         'Запрета нет: за любовь и брак отвечает Венера, а в 2027 году она назад не идет. Меркурий влияет на документы и организацию. Проверьте бронь, списки гостей и паспорта заранее.'),
        ('Когда следующий ретроградный Меркурий после 2027 года?',
         'Первый период 2028 года начнется 24 января и закончится 14 февраля. Меркурий пройдет его в Водолее.'),
    ]
    periods_js = json.dumps([[m['pre'] + 'T00:00', m['r'], m['d'], m['post'] + 'T23:59', m['dates']] for m in MERCURY], ensure_ascii=False)
    main = (
        f'<p class="crumbs"><a href="/">Главная</a> · Ретроградный Меркурий 2027</p>'
        '<section class="mr-hero glass"><div><p class="mr-now" id="mr-now" style="display:none"><i></i><span></span></p>'
        '<h1>Ретроградный Меркурий <em>2027</em></h1>'
        '<p>В 2027 году Меркурий идет назад три раза: в феврале, июне и октябре. В эти недели срываются договоренности, теряются письма и ломается техника. '
        'Ниже точные даты по московскому времени, теневые периоды и влияние на каждый знак зодиака.</p></div>'
        '<div class="mr-pl" aria-hidden="true"><div class="orb"></div><div class="sun"></div><div class="me"></div></div></section>'
        '<h2 id="daty">Даты ретроградного Меркурия <em>в 2027 году</em></h2>'
        f'<section class="mr-tl glass"><div class="bar">{ticks}{bands}<em id="mr-today"></em></div><div class="ms">{ms}</div>'
        '<div class="lg"><span><i style="background:linear-gradient(135deg,#6E56CF,#F2768A)"></i>Меркурий идет назад</span>'
        '<span><i style="background:rgba(110,86,207,.22)"></i>Теневой период</span><span id="mr-lg" style="display:none"><i style="background:#2A2340;width:3px"></i>Сегодня</span></div></section>'
        f'<h2 id="periody">Три периода: <em>даты и время</em></h2><div class="mr-c">{cards}</div>'
        '<h2 id="chto-delat">Что делать и <em>что отложить</em></h2><div class="mr-dd">'
        '<div><b style="color:#1E7A4A">Полезно</b><ul><li>Доделывать начатое и возвращаться к брошенным делам.</li><li>Перечитывать договоры, сверять счета и расписание.</li>'
        '<li>Чистить почту, архивы и память телефона.</li><li>Мириться, возвращать долги, встречаться со старыми друзьями.</li><li>Делать резервные копии важных файлов.</li></ul></div>'
        '<div><b style="color:#B2384B">Лучше отложить</b><ul><li>Подписание договоров, сделки с жильем и кредиты.</li><li>Покупку телефона, компьютера и автомобиля.</li>'
        '<li>Запуск проекта, сайта или рекламы.</li><li>Выход на новую работу, если дату можно сдвинуть.</li><li>Важные разговоры в переписке.</li></ul></div></div>'
        + APL.banner('date', rel) +
        '<h2 id="znaki">Влияние на <em>ваш знак</em></h2><section class="sec glass"><div class="wide">'
        f'<div class="mr-sg" role="group" aria-label="Знак зодиака">{btns}</div>{panels}</div></section>'
        '<h2 id="planety">Другие ретроградные планеты <em>2027 года</em></h2><section class="sec glass"><div class="wide mr-t"><table>'
        f'<tr><th>Планета</th><th>Когда и где</th><th>Что значит</th></tr>{other}</table></div></section>'
        '<h2 id="chto-eto">Что такое <em>ретроградный Меркурий</em></h2><section class="sec glass"><div class="wide">'
        '<p>Меркурий обращается вокруг Солнца за 88 дней и три-четыре раза в год обгоняет Землю. В эти недели с Земли кажется, что планета замедляется, останавливается и идет по небу назад. '
        'На деле Меркурий курса не меняет: это обман зрения, похожий на вид из окна поезда, который обгоняет соседний состав.</p>'
        '<p style="margin-top:12px">В астрологии Меркурий отвечает за слова, документы, торговлю, дороги и технику. Когда он идет назад, эти сферы дают сбои. '
        'Зато ретро период помогает исправлять ошибки: приставка «пере» работает на вас. Перечитать, переделать, пересмотреть, передоговориться.</p>'
        '<p style="margin-top:12px">Сильнее других ретроградный Меркурий чувствуют Близнецы и Девы, которыми он управляет. В 2027 году к ним добавляются знаки, по которым он идет назад: '
        'Рыбы, Водолей, Рак, Скорпион и Весы. Дни разворота, когда планета стоит на месте, считаются напряженнее всего периода: 9 февраля, 3 марта, 10 июня, 4 июля, 7 и 28 октября.</p>'
        f'<p class="y27-l">Февральский период совпадает с затмениями 6 и 21 февраля: даты и время есть в <a href="{ECL}">календаре затмений 2027</a>. '
        f'Общий прогноз года читайте в статье <a href="{ART}">«Год Огненной Козы 2027: что ждет знаки»</a>, а дни для стрижки в <a href="/kalendar-strizhek">лунном календаре стрижек</a>. '
        'Как эти периоды пройдут по вашей карте, покажет <a href="/prognoz-2027">личный прогноз на 2027 год</a>.</p></div></section>'
        '<h2 id="voprosy">Вопросы о ретроградном <em>Меркурии</em></h2><section id="faq" class="sec glass">'
        + ''.join(f'<div class="wide"><h3>{q}</h3><p>{a}</p></div>' for q, a in faq) + '</section>'
        + APL.cards('date') +
        '<script>(function(){var P=' + periods_js + ';var now=new Date(),t=function(s){return new Date(s+":00+03:00")};'
        'var y0=t("2027-01-01T00:00"),y1=t("2028-01-01T00:00");var el=document.getElementById("mr-now"),tx=el.querySelector("span"),cls="",msg="";'
        'var days=function(a,b){return Math.max(1,Math.ceil((a-b)/864e5))};var w=function(n){var a=n%10,b=n%100;return n+" "+(a==1&&b!=11?"день":a>=2&&a<=4&&(b<10||b>=20)?"дня":"дней")};'
        'for(var i=0;i<P.length;i++){var p=P[i];if(now>=t(p[1])&&now<t(p[2])){cls="r";msg="Меркурий ретроградный до "+p[4].split(" - ")[1];break}'
        'if(now<t(p[1])){msg="Меркурий идет прямо. До ретро периода "+w(days(t(p[1]),now));if(now>=t(p[0])){cls="s";msg="Теневой период. До разворота "+w(days(t(p[1]),now))}break}'
        'if(now>=t(p[2])&&now<=t(p[3])){cls="s";msg="Меркурий идет прямо, тень до "+p[3].slice(8,10).replace(/^0/,"")+"."+p[3].slice(5,7);break}}'
        'if(!msg)msg="Периоды 2027 года завершены";if(cls)el.classList.add(cls);tx.textContent=msg;el.style.display="";'
        'if(now>=y0&&now<y1){var m=document.getElementById("mr-today");m.style.left=((now-y0)/(y1-y0)*100)+"%";m.style.display="block";document.getElementById("mr-lg").style.display=""}'
        'var bs=document.querySelectorAll(".mr-sg button"),ps=document.querySelectorAll(".mr-sp");[].forEach.call(bs,function(b){b.addEventListener("click",function(){'
        '[].forEach.call(bs,function(x){x.setAttribute("aria-pressed",x===b?"true":"false")});[].forEach.call(ps,function(x){x.classList.toggle("on",x.getAttribute("data-s")===b.getAttribute("data-s"))});'
        'try{ym(114224190,"reachGoal","mercury_sign")}catch(e){}})})})();</script>'
    )
    ld = [article_ld(h1, desc, path), faq_ld(faq), crumbs_ld([('Главная', '/'), ('Ретроградный Меркурий 2027', path)])]
    s = sign_shell(path, title, desc, main, ld, CSS + MERC_CSS)
    s = re.sub(r'<script src="/js/znaki-video\.js[^"]*" defer></script>\n?', '', s)
    return write(rel, s)


# ---------- статья о годе Козы ----------
ART_CSS = '''<style>
.y27-s{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:0 0 14px}
.y27-s a{display:grid;grid-template-columns:76px minmax(0,1fr);gap:14px;align-items:center;padding:14px 16px;border-radius:22px;background:rgba(255,255,255,.7);border:1px solid #E4DDF5;text-decoration:none;color:#2A2340;transition:transform .2s,box-shadow .2s}
.y27-s a:hover{transform:translateY(-2px);box-shadow:0 12px 28px rgba(110,86,207,.18)}
.y27-s img{width:76px;height:76px;border-radius:16px;object-fit:cover;object-position:50% 25%;display:block}
.y27-s b{display:block;font-family:'Oswald',sans-serif;font-weight:500;font-size:20px;text-transform:uppercase;line-height:1.1}
.y27-s small{display:block;font-size:12px;color:#6B6380;margin:2px 0 6px}
.y27-s span{display:block;font-size:14px;line-height:1.5}
.y27-s i{display:inline-block;margin-top:6px;font-style:normal;font-size:13px;font-weight:700;color:#5B44BD}
.y27-f{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:0 0 14px}
.y27-f div{padding:16px 18px;border-radius:20px;background:rgba(226,213,250,.45);font-size:14px}
.y27-f b{display:block;font-family:'Oswald',sans-serif;font-weight:500;font-size:22px;text-transform:uppercase;color:#5B44BD;line-height:1.1;margin:0 0 4px}
@media (max-width:640px){.y27-s,.y27-f{grid-template-columns:1fr}}
</style>'''


def article_page():
    path = ART
    rel = 'blog/god-ognennoy-kozy-2027.html'
    title = 'Год Огненной Козы 2027: что ждет знаки зодиака'
    h1 = 'Год Огненной Козы 2027: что ждет знаки'
    desc = 'Год Огненной Козы начнется 6 февраля 2027 года. Характер года, главные события, прогноз для 12 знаков зодиака и по году рождения.'
    signs = ''.join(
        f'<a href="{BASE}/{s[0]}"><img src="/img/{s[5]}.webp" alt="Знак зодиака {s[1]}" loading="lazy" width="76" height="76"><div><b>{s[1]}</b><small>{s[6]}</small>'
        f'<span>{D.SHORT[s[0]]}</span><i>Гороскоп на 2027 год для {s[2]}</i></div></a>' for s in D.SIGNS)
    animals = ''.join(f'<tr><td><b>{a}</b></td><td>{y}</td><td>{t}</td></tr>' for a, y, t in D.ANIMALS)
    faq = [
        ('Когда начинается год Козы 2027?', 'Год Огненной Козы начинается 6 февраля 2027 года и заканчивается 25 января 2028 года. До 6 февраля продолжается год Огненной Лошади.'),
        ('Какого цвета Коза 2027 года?', 'Стихия года Огонь, поэтому Козу 2027 года называют Красной или Огненной. Цвета года: красный, алый, оранжевый и теплый розовый.'),
        ('Кому повезет в год Козы?', 'По восточной традиции Коза дружит с Кроликом, Свиньей и Лошадью: этим знакам год дается легко. Больше осторожности нужно Быку, Крысе и Собаке.'),
        ('Какие годы считаются годами Козы?', '1931, 1943, 1955, 1967, 1979, 1991, 2003, 2015 и 2027. Прошлый год Огненной Козы был в 1967 году.'),
        ('Какой год наступит после года Козы?', '26 января 2028 года начнется год Земляной Обезьяны.'),
    ]
    body = (
        '<p>2027 год по восточному календарю проходит под знаком Огненной Козы. После стремительного года Огненной Лошади темп снижается: Коза ценит дом, семью, красоту и мир. '
        'В статье собрано главное: когда начинается год, каков его характер, что ждет каждый знак зодиака и чего ждать по году рождения.</p>'
        '<div class="y27-f"><div><b>6 февраля 2027</b>Начало года Козы</div><div><b>25 января 2028</b>Последний день года</div><div><b>Огонь инь</b>Стихия года, цвет красный</div></div>'
        '<h2>Когда начинается год Огненной Козы</h2>'
        '<p>Восточный новый год привязан к Луне и наступает во второе новолуние после зимнего солнцестояния. В 2027 году это новолуние выпадает на 6 февраля. '
        'Год Козы продлится до 25 января 2028 года, а 26 января его сменит год Земляной Обезьяны.</p>'
        f'<p>У начала года есть редкая черта: в день новолуния 6 февраля проходит кольцевое солнечное затмение в Водолее. Затмение усиливает новолуние, поэтому год стартует резко и меняет планы многих людей. '
        f'Даты и время всех пяти затмений есть в <a href="{ECL}">календаре затмений 2027</a>.</p>'
        '<p>Те, кто родился в январе или в первых числах февраля, относятся к знаку прошлого года. Например, человек с датой рождения 20 января 1991 года по восточному календарю Лошадь, а не Коза.</p>'
        '<h2>Характер года: Коза и Огонь</h2>'
        '<p>Коза восьмой знак восточного цикла. Она мягкая, артистичная и привязана к дому. В годы Козы люди чаще женятся, обустраивают жилье, рожают детей и занимаются творчеством. '
        'Коза не любит давления и спешки: дела в такой год продвигаются уговорами, а не напором.</p>'
        '<p>Стихия 2027 года Огонь в форме инь. Это не пожар, а огонь очага и свечи: он греет, собирает людей вокруг себя и дает свет. '
        'Огонь добавляет Козе смелости и желания быть на виду. Прошлый такой год был в 1967 году.</p>'
        '<h2>Что несет год Огненной Козы</h2>'
        '<ul><li><b>Семья и дом.</b> Удачны свадьбы, переезды к близким, ремонт и покупка жилья.</li>'
        '<li><b>Творчество.</b> Год поддерживает художников, музыкантов, дизайнеров и всех, кто делает красивые вещи.</li>'
        '<li><b>Мир вместо спора.</b> Выигрывает тот, кто договаривается. Жесткие решения встречают сопротивление.</li>'
        '<li><b>Забота.</b> Растет интерес к здоровью, питанию, помощи другим.</li>'
        '<li><b>Деньги.</b> Коза тратит легко. Год просит вести бюджет и не жить в долг.</li></ul>'
        '<h2>Главные события 2027 года на небе</h2>'
        '<p>Восточный гороскоп описывает общий тон года, а западная астрология показывает даты. В 2027 году их задают пять событий.</p>'
        '<ul><li><b>Юпитер во Льве до 26 июля, затем в Деве.</b> Первая половина года про смелость и творчество, вторая про труд, порядок и здоровье.</li>'
        '<li><b>Сатурн и Нептун в Овне.</b> Время начинать долгие дела и брать за них ответственность.</li>'
        f'<li><b>Пять затмений.</b> 6 и 21 февраля, 18 июля, 2 и 17 августа. Полное солнечное затмение 2 августа во Льве считается главным событием года. Подробности в <a href="{ECL}">календаре затмений</a>.</li>'
        f'<li><b>Три периода ретроградного Меркурия.</b> 9 февраля - 3 марта, 10 июня - 4 июля, 7 - 28 октября. Что делать в эти дни, читайте на странице <a href="{MERC}">«Ретроградный Меркурий 2027»</a>.</li>'
        '<li><b>Ретроградный Марс с 10 января по 1 апреля.</b> Начало года медленное: большие старты лучше перенести на апрель.</li></ul>'
        '<h2>Что ждет знаки зодиака в 2027 году</h2>'
        '<p>Ниже коротко о главном для каждого знака. По ссылке открывается полный гороскоп: любовь, работа и деньги, здоровье, прогноз для женщин и мужчин и события по месяцам.</p>'
        f'<div class="y27-s">{signs}</div>'
        + APL.banner('prognoz', rel) +
        '<h2>Что ждет в год Козы по году рождения</h2>'
        '<p>Восточная традиция оценивает год по отношениям знаков между собой. Найдите свой год рождения в таблице. Если вы родились в январе или начале февраля, смотрите строку выше.</p>'
        f'<div class="tbl"><table><tr><td>Знак</td><td>Годы рождения</td><td>Что ждет в год Козы</td></tr>{animals}</table></div>'
        '<h2>Как встречать год Огненной Козы</h2>'
        '<p>В России год Козы встречают дважды: в ночь на 1 января по привычке и 6 февраля по календарю. Правила простые и добрые.</p>'
        '<ul><li><b>Цвета.</b> Красный, оранжевый, теплый розовый и золотой. Подойдут натуральные ткани: шерсть, хлопок, лен.</li>'
        '<li><b>Стол.</b> Овощи, зелень, сыр, молочные блюда, выпечка и фрукты. Баранину и козлятину по традиции не подают.</li>'
        '<li><b>Дом.</b> Свечи, живые ветки, пледы и все, что делает дом теплым.</li>'
        '<li><b>Компания.</b> Коза семейный знак: встречайте год с близкими и без ссор.</li></ul>'
        '<h2>Частые вопросы</h2><section id="faq">' + ''.join(f'<h3>{q}</h3><p>{a}</p>' for q, a in faq) + '</section>'
        '<h2>Общий гороскоп и личный прогноз</h2>'
        '<p>Гороскоп по знаку и по году рождения описывает фон, общий для миллионов людей. Ваш год зависит от того, где стояли планеты в момент вашего рождения. '
        'Личный прогноз считает это по дате, времени и городу рождения и показывает ваши удачные месяцы и дни.</p>'
    )
    cta = '<div class="cta"><b>Каким будет ваш 2027 год?</b><a href="/prognoz-2027">Прогноз на 2027 за 490 ₽</a></div>'
    rel_cards = ''.join(
        f'<a class="cardl glass" href="{u}"><img src="/img/{im}.webp" alt="{html.escape(t)}" loading="lazy"><div><span class="tag" style="margin:0;align-self:flex-start">{tg}</span><h3>{t}</h3><p>{d}</p><span class="more">Открыть</span></div></a>'
        for u, im, tg, t, d in [
            (MERC, 'gemini', 'Календарь', 'Ретроградный Меркурий 2027', 'Три периода года с точным временем по Москве, теневые дни и влияние на каждый знак.'),
            (ECL, 'leo', 'Календарь', 'Календарь затмений 2027', 'Пять затмений года: даты, время и сферы жизни, которые они меняют.'),
            ('/goroskop-na-yanvar-2027', 'capricorn', 'Гороскоп', 'Гороскоп на январь 2027', 'Первый месяц года для 12 знаков: любовь, работа и удачные дни.')])
    s = set_head(BLOG_TPL, title, desc, path, [article_ld(h1, desc, path), faq_ld(faq),
                 crumbs_ld([('Главная', '/'), ('Статьи', '/blog'), (h1, path)])], ART_CSS)
    i, j = s.find('<main>'), s.find('</main>')
    main = (f'<p class="crumbs"><a href="/">Главная</a> · <a href="/blog">Статьи</a></p>'
            f'<article class="glass"><span class="tag">2027 год</span><h1>{h1}</h1>\n{body}\n{cta}</article>'
            f'<section class="rel"><h2>Читайте также</h2><div class="grid">{rel_cards}</div></section>'
            '<p style="margin:24px 0 0;font-size:15px;line-height:1.9;color:#5E5675">Инструменты и разделы: '
            '<a href="/">спидометр совместимости</a>, <a href="/natal">натальная карта онлайн</a>, <a href="/ascendant">расчет Асцендента</a>, '
            '<a href="/signs">знаки зодиака</a>, <a href="/compat">совместимость знаков</a>, <a href="/kalendar-strizhek">лунный календарь стрижек</a>.</p>'
            + APL.cards('prognoz'))
    s = s[:i] + '<main>\n' + main + '\n' + s[j:]
    s = re.sub(r'<table>\s*<tr>(.*?)</tr>', lambda m: '<table><tr>' + m.group(1).replace('<td>', '<th>').replace('</td>', '</th>') + '</tr>', s, count=1, flags=re.S)
    s = re.sub(r'<script src="/js/znaki-video\.js[^"]*" defer></script>\n?', '', s)
    return write(rel, s), title, desc, h1


# ---------- ссылки с существующих страниц ----------
A_ST = 'style="color:#5B44BD;text-decoration:underline"'


def put(rel, htm, before=('<!--pc-->', '</main>')):
    f = os.path.join(P, rel)
    s = open(f, encoding='utf-8').read()
    s0 = s
    s = re.sub(r'<!--y27-->.*?<!--/y27-->', '', s, flags=re.S)
    for b in before:
        k = s.find(b)
        if k >= 0:
            s = s[:k] + '<!--y27-->' + htm + '<!--/y27-->' + s[k:]
            break
    if s != s0:
        open(f, 'w', encoding='utf-8').write(s)
        return 1
    return 0


def links(card):
    n = 0
    para = lambda t: f'<p style="margin:24px 0 0;font-size:15.5px;line-height:1.7">{t}</p>'
    for s in D.SIGNS:
        n += put(f'signs/{s[0]}.html', para(f'Что ждет {s[2]} в новом году: <a {A_ST} href="{BASE}/{s[0]}">гороскоп на 2027 год для {s[2]}</a> с прогнозом по месяцам.'))
        n += put(f'goroskop-na-yanvar-2027/{s[0]}.html', para(f'Январь открывает год. Весь прогноз читайте здесь: <a {A_ST} href="{BASE}/{s[0]}">гороскоп на 2027 год для {s[2]}</a>.'))
    n += put('goroskop-na-yanvar-2027/index.html', para(f'Общий прогноз года собран в статье <a {A_ST} href="{ART}">«Год Огненной Козы 2027: что ждет знаки»</a>. Когда Меркурий идет назад, смотрите в <a {A_ST} href="{MERC}">календаре ретроградного Меркурия 2027</a>.'))
    n += put('kalendar-strizhek.html', para(f'Для важных дел и покупок полезно знать еще одни даты: <a {A_ST} href="{MERC}">ретроградный Меркурий в 2027 году</a>.'))
    n += put('kalendar-zatmeniy-2027.html', f'<p style="max-width:820px;margin:28px auto 0;padding:0 24px;font-size:15.5px;line-height:1.7">Февральские затмения совпадают с первым ретро периодом Меркурия: даты есть в <a {A_ST} href="{MERC}">календаре ретроградного Меркурия 2027</a>. '
             f'Что год несет вашему знаку, читайте в статье <a {A_ST} href="{ART}">«Год Огненной Козы 2027: что ждет знаки»</a>.</p>')
    # карточка статьи первой в списке /blog
    f = os.path.join(P, 'blog', 'index.html')
    s = open(f, encoding='utf-8').read()
    s0 = s
    s = re.sub(r'<!--y27-->.*?<!--/y27-->', '', s, flags=re.S)
    k = s.find('<div class="grid">')
    assert k >= 0
    k += len('<div class="grid">')
    s = s[:k] + '<!--y27-->' + card + '<!--/y27-->' + s[k:]
    if s != s0:
        open(f, 'w', encoding='utf-8').write(s)
        n += 1
    return n


BAN = ['очень', 'самый', 'самая', 'самое', 'самые', 'особенно', 'именно', 'одна из', 'настоящ', 'идеальн', 'сейчас', 'обычно', '—', 'ё', '→']

if __name__ == '__main__':
    out = [sign_page(s[0]) for s in D.SIGNS]
    out.append(mercury_page())
    fp, title, desc, h1 = article_page()
    out.append(fp)
    card = (f'<a class="cardl glass" href="{ART}"><img src="/img/capricorn.webp" alt="Год Огненной Козы 2027" loading="lazy"><div>'
            f'<span class="tag" style="margin:0;align-self:flex-start">2027 год</span><h3>{h1}</h3>'
            f'<p>Когда начинается год Козы, каков его характер и что ждет каждый знак зодиака: любовь, работа, деньги.</p><span class="more">Читать статью</span></div></a>')
    for f in out:
        s = open(f, encoding='utf-8').read()
        m = re.sub(r'<script.*?</script>|<style.*?</style>', ' ', s[s.find('<main>'):s.find('</main>')], flags=re.S)
        m = re.sub(r'<[^>]+>', ' ', m).lower() + ' ' + re.search(r'<title>(.*?)</title>', s).group(1).lower()
        bad = [w for w in BAN if w in m]
        assert not bad, (f, bad, [m[max(0, m.find(w) - 40):m.find(w) + 40] for w in bad])
        t = re.search(r'<title>(.*?)</title>', s).group(1)
        d = re.search(r'<meta name="description" content="([^"]*)"', s).group(1)
        assert len(html.unescape(t)) <= 65 and len(html.unescape(d)) <= 165, (f, len(t), len(d))
        assert s.count('<h1') == 1, f
    print('year 2027 pages:', len(out), '| inbound links:', links(card))
