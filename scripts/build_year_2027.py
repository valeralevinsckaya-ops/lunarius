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
PUB = '2026-12-27T13:20:00+03:00'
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
            'datePublished': PUB, 'dateModified': PUB, 'author': {'@type': 'Organization', 'name': 'Lunarius', 'url': 'https://lunarius.ru/'},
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

MERC_CSS = """<style>
.hw{position:relative;z-index:6;width:100%;max-width:1248px;margin:0 auto;padding:0 24px;animation:quiet .6s .08s both}
header{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;padding:28px 0}
.logo{display:flex;align-items:center;gap:10px;text-decoration:none;color:#2A2340}
.logo b{font-family:'Oswald','Oswald Fallback',sans-serif;font-size:26px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;line-height:1;display:block}
.logo span{font-size:11px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#5B44BD;margin-top:4px;display:block}
.blk{padding:64px 18px 0}.blk.first{padding-top:30px}.in{max-width:1080px;margin:0 auto}
.mrest{background:radial-gradient(900px 600px at 0% 12%,rgba(197,178,247,.5),transparent 60%),radial-gradient(900px 600px at 100% 30%,rgba(242,180,120,.4),transparent 60%),radial-gradient(900px 700px at 0% 62%,rgba(242,118,138,.16),transparent 60%),radial-gradient(900px 600px at 100% 88%,rgba(197,178,247,.4),transparent 60%),#FBF8F3;padding-bottom:80px}
h2{font-family:'Oswald','Oswald Fallback',sans-serif;font-weight:600;text-transform:uppercase;font-size:clamp(30px,4.4vw,56px);line-height:1.05;margin:0 0 12px}
h2 em{font-style:normal;color:#6E56CF}
.sub{color:#5E5675;font-size:17px;line-height:1.6;max-width:680px;margin:0 0 26px}
.list{position:relative;display:grid;gap:16px}
.list::before{content:"";position:absolute;left:43px;top:30px;bottom:30px;width:1px;background:linear-gradient(180deg,rgba(110,86,207,0),rgba(110,86,207,.45) 12%,rgba(242,118,138,.45) 88%,rgba(242,118,138,0))}
.pcard{position:relative;display:grid;grid-template-columns:86px 210px 1fr;gap:22px;align-items:start;padding:26px 28px 26px 0;border-radius:26px;background:linear-gradient(135deg,rgba(255,255,255,.82),rgba(255,255,255,.55) 55%,rgba(255,255,255,.7));border:1.5px solid rgba(255,255,255,.98);box-shadow:0 20px 60px rgba(110,86,207,.10);transition:box-shadow .3s}
.pcard:hover{box-shadow:0 26px 70px rgba(110,86,207,.2)}
.pcard .ico{justify-self:center;width:54px;height:54px;border-radius:50%;position:relative;z-index:1;margin-top:4px}
.ico.k1{background:radial-gradient(circle at 35% 30%,#fff,#C9C4FF 45%,#7C7FE8);box-shadow:0 0 26px 6px rgba(124,127,232,.45)}
.ico.k2{background:radial-gradient(circle at 35% 30%,#fff,#FFD3A1 45%,#F2A25A);box-shadow:0 0 26px 6px rgba(242,162,90,.5)}
.ico.k3{background:radial-gradient(circle at 35% 30%,#fff,#FFB3BF 45%,#F2768A);box-shadow:0 0 26px 6px rgba(242,118,138,.5)}
.when .d{font-family:'Oswald','Oswald Fallback',sans-serif;font-weight:600;font-size:32px;line-height:1.05;text-transform:uppercase}
.when .t{margin-top:8px;font-size:14px;color:#5E5675}
.tag{display:inline-block;font-size:11.5px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#6E56CF;margin-bottom:6px}
.pcard h3{margin:0 0 8px;font-size:20px;font-weight:800}
.pcard p{margin:0;font-size:15.5px;line-height:1.6;color:#4A4363}
.meta{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
.meta span{font-size:13px;padding:6px 11px;border-radius:10px;background:rgba(110,86,207,.09);color:#5E5675}
.pcard .yn{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.pcard .yn p{padding:12px 14px;border-radius:14px;font-size:14.5px;background:rgba(46,156,107,.1)}
.pcard .yn p+p{background:rgba(242,118,138,.13)}
.pcard .yn b{display:block;font-size:11.5px;letter-spacing:.1em;text-transform:uppercase;color:#2E9C6B;margin-bottom:2px}.pcard .yn p+p b{color:#D9506A}
.signs{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 22px}
.signs button{font:600 14px Manrope,'Manrope Fallback',sans-serif;color:#2A2340;background:rgba(255,255,255,.7);border:1.5px solid #fff;box-shadow:0 4px 14px rgba(110,86,207,.08);border-radius:999px;padding:9px 15px;cursor:pointer;transition:all .2s}
.signs button:hover{background:#fff}
.signs button[aria-pressed=true]{color:#fff;background:linear-gradient(90deg,#F2768A,#FF9C7A);border-color:transparent;box-shadow:0 8px 22px rgba(242,118,138,.45)}
.sp{display:none}.sp.on{display:block}
.sp h3{margin:0 0 14px;font-family:'Oswald','Oswald Fallback',sans-serif;font-weight:500;font-size:24px;text-transform:uppercase;color:#5B44BD}
.sp ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.sp li{padding:20px 22px;border-radius:22px;background:linear-gradient(135deg,rgba(255,255,255,.82),rgba(255,255,255,.6));border:1.5px solid #fff;box-shadow:0 16px 44px rgba(110,86,207,.1);font-size:15px;line-height:1.6;color:#4A4363}
.sp li b{display:block;font-family:'Oswald','Oswald Fallback',sans-serif;font-weight:600;font-size:22px;text-transform:uppercase;color:#2A2340;margin-bottom:8px}
.sp p{margin:16px 0 0;font-size:15.5px;color:#5E5675}.sp p a,.also a{color:#5B44BD;text-decoration:underline}
.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.do{padding:26px 28px;border-radius:24px;background:rgba(255,255,255,.7);border:1.5px solid #fff;box-shadow:0 16px 44px rgba(110,86,207,.08)}
.do b{display:block;font-family:'Oswald','Oswald Fallback',sans-serif;font-weight:500;font-size:22px;text-transform:uppercase;margin-bottom:10px}
.do.yes b{color:#2E9C6B}.do.no b{color:#D9506A}
.do ul{margin:0;padding-left:20px;font-size:15.5px;line-height:1.7;color:#4A4363}
.pl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.pl div{padding:20px 22px;border-radius:22px;background:rgba(255,255,255,.7);border:1.5px solid #fff;box-shadow:0 12px 34px rgba(110,86,207,.08)}
.pl div:last-child{grid-column:1/-1}
.pl b{display:block;font-family:'Oswald','Oswald Fallback',sans-serif;font-weight:600;font-size:24px;text-transform:uppercase}
.pl small{display:block;font-size:13px;font-weight:800;color:#6E56CF;margin:4px 0 8px}
.pl span{font-size:15px;line-height:1.55;color:#4A4363}
.sec{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:26px 40px;padding:34px 40px;border-radius:28px;background:linear-gradient(135deg,rgba(255,255,255,.82),rgba(255,255,255,.55) 55%,rgba(255,255,255,.7));border:1.5px solid rgba(255,255,255,.98);box-shadow:0 20px 60px rgba(110,86,207,.10)}
.sec h3{margin:0 0 8px;font-family:'Oswald','Oswald Fallback',sans-serif;font-weight:500;font-size:22px;text-transform:uppercase;letter-spacing:.02em;color:#5B44BD}
.sec p{margin:0;font-size:15.5px;line-height:1.65;color:#4A4363}
.faq details{border-radius:18px;background:rgba(255,255,255,.72);border:1.5px solid #fff;padding:0 22px;margin-bottom:10px}
.faq summary{cursor:pointer;list-style:none;padding:18px 28px 18px 0;font-weight:800;font-size:17px;position:relative}
.faq summary::-webkit-details-marker{display:none}
.faq summary::after{content:"+";position:absolute;right:0;top:12px;font-size:26px;font-weight:400;color:#6E56CF;transition:transform .2s}
.faq details[open] summary::after{transform:rotate(45deg)}
.faq p{margin:0 0 18px;font-size:15.5px;line-height:1.65;color:#4A4363}
.also{margin:28px 0 0;font-size:15px;line-height:1.8;color:#5E5675}
.box{max-width:880px;margin:0 auto;padding:48px 28px;border-radius:32px;text-align:center;position:relative;overflow:hidden;background:radial-gradient(80% 120% at 50% 120%,rgba(242,118,138,.45) 0%,rgba(197,178,247,.5) 45%,rgba(197,178,247,0) 80%),rgba(255,255,255,.7);border:1.5px solid #fff;box-shadow:0 30px 80px rgba(110,86,207,.14)}
.box p{color:#5E5675;font-size:17px;line-height:1.6;max-width:580px;margin:0 auto 26px}
.ec-foot{background:#FBF8F3;padding:0 24px 60px}
footer{max-width:1200px;margin:0 auto;padding:28px 0 0;border-top:1px solid rgba(110,86,207,.2);font-size:13px;color:#6B6380;display:flex;flex-wrap:wrap;gap:16px;justify-content:space-between}
footer a{text-decoration:underline}
@media (max-width:860px){header{padding:18px 0}.blk{padding-top:48px}.list::before{display:none}.pcard{grid-template-columns:54px 1fr;padding:20px;gap:14px 16px}.pcard .body{grid-column:1/-1}.when .d{font-size:26px}.pcard .yn,.sp ul,.two,.pl,.sec{grid-template-columns:1fr}.sec{padding:24px 20px}.box{padding:36px 20px}}
</style>
<noscript><style>.sp{display:block;margin:0 0 24px}.signs{display:none}</style></noscript>"""


def mercury_page():
    path = MERC
    rel = 'retrogradnyy-merkuriy-2027.html'
    title = 'Ретроградный Меркурий 2027: даты, периоды, что делать'
    desc = 'Ретроградный Меркурий в 2027 году: 9 февраля - 3 марта, 10 июня - 4 июля, 7 - 28 октября. Точное время по Москве, теневые периоды, влияние на знаки.'
    mg = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
    fmt = lambda s: f'{int(s[8:10])} {mg[int(s[5:7]) - 1]}'
    cards = ''.join(
        f'<article class="pcard"><div class="ico k{m["n"]}"></div><div class="when"><div class="d">{m["dates"]}</div><div class="t">{m["days"]} {"день" if m["days"] == 21 else "дня"} · {m["signs"]}</div></div>'
        f'<div class="body"><span class="tag">Период {m["n"]}</span><h3>{m["tone"]}</h3><p>{m["text"]}</p>'
        f'<div class="meta"><span>Разворот назад: {fmt(m["r"])}, {m["r"][11:]} мск</span><span>Разворот вперед: {fmt(m["d"])}, {m["d"][11:]} мск</span>'
        f'<span>Путь: {m["deg"]}</span><span>Тень: с {fmt(m["pre"])} по {fmt(m["post"])}</span></div>'
        f'<div class="yn"><p><b>Полезно</b>{m["do"]}</p><p><b>Отложить</b>{m["dont"]}</p></div></div></article>'
        for m in MERCURY)
    btns = ''.join(f'<button type="button" data-s="{s[0]}" aria-pressed="{"true" if k == 0 else "false"}">{s[1]}</button>' for k, s in enumerate(D.SIGNS))
    cap = lambda x: x[0].upper() + x[1:]
    panels = ''
    for k, s in enumerate(D.SIGNS):
        rows = ''
        for m in MERCURY:
            a, b = house(k, m['s'][0]), house(k, m['s'][1])
            rows += (f'<li><b>{m["dates"]}</b>{a} дом, сфера {D.HOUSE[a - 1]}. {cap(D.RETRO[a - 1])}. '
                     f'Затем {b} дом, сфера {D.HOUSE[b - 1]}: {D.RETRO[b - 1]}.</li>')
        panels += (f'<div class="sp{" on" if k == 0 else ""}" data-s="{s[0]}"><h3>{s[1]}: ретроградный Меркурий в 2027 году</h3><ul>{rows}</ul>'
                   f'<p>Весь год для знака: <a href="{BASE}/{s[0]}">гороскоп на 2027 год для {s[2]}</a>.</p></div>')
    other = ''.join(f'<div><b>{a}</b><small>{b}{", " + c if c else ""}</small><span>{d}</span></div>' for a, b, c, d in OTHER_RETRO)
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
    goal = lambda g: f"onclick=\"try{{ym(114224190,'reachGoal','{g}')}}catch(e){{}}\""
    rest = (
        '<div class="mrest">'
        '<section class="blk first" id="periody"><div class="in"><h2>Три периода: <em>даты и время</em></h2>'
        '<p class="sub">Точное время разворотов по Москве, путь Меркурия по знакам и теневые дни до и после каждого периода.</p>'
        f'<div class="list">{cards}</div></div></section>'
        '<section class="blk" id="znaki"><div class="in"><h2>Влияние на <em>ваш знак</em></h2>'
        '<p class="sub">Выберите знак зодиака и посмотрите, какие сферы жизни заденет каждый период. Дома считаются от знака Солнца.</p>'
        f'<div class="signs" id="signs" role="group" aria-label="Знак зодиака">{btns}</div>{panels}</div></section>'
        '<section class="blk" id="chto-delat"><div class="in"><h2>Что делать и <em>что отложить</em></h2><div class="two">'
        '<div class="do yes"><b>Полезно</b><ul><li>доделывать начатое и возвращаться к брошенным делам</li><li>перечитывать договоры, сверять счета и расписание</li>'
        '<li>чистить почту, архивы и память телефона</li><li>мириться, возвращать долги, встречаться со старыми друзьями</li><li>делать резервные копии важных файлов</li></ul></div>'
        '<div class="do no"><b>Лучше отложить</b><ul><li>подписание договоров, сделки с жильем и кредиты</li><li>покупку телефона, компьютера и автомобиля</li>'
        '<li>запуск проекта, сайта или рекламы</li><li>выход на новую работу, если дату можно сдвинуть</li><li>важные разговоры в переписке</li></ul></div></div></div></section>'
        '<section class="blk"><div class="box"><h2>Дело выпадает на <em>ретро период?</em></h2>'
        '<p>Свадьба, переезд, договор или собеседование: подберем 5 удачных дат по вашей натальной карте и обойдем дни, когда Меркурий идет назад.</p>'
        f'<a class="btn btn--primary" href="/podbor-daty" {goal("mercury_date")}>Подобрать дату за 490 ₽</a></div></section>'
        '<section class="blk" id="planety"><div class="in"><h2>Другие ретроградные планеты <em>2027 года</em></h2>'
        f'<p class="sub">Меркурий не единственный, кто идет назад. Вот остальные планеты и их периоды.</p><div class="pl">{other}</div></div></section>'
        '<section class="blk" id="chto-eto"><div class="in"><h2>Что такое <em>ретроградный Меркурий</em></h2><div class="sec">'
        '<div><h3>Что происходит на небе</h3><p>Меркурий обращается вокруг Солнца за 88 дней и три-четыре раза в год обгоняет Землю. В эти недели с Земли кажется, что планета замедляется, останавливается и идет по небу назад. '
        'На деле Меркурий курса не меняет: это обман зрения, похожий на вид из окна поезда, который обгоняет соседний состав.</p></div>'
        '<div><h3>За что отвечает Меркурий</h3><p>В астрологии Меркурий отвечает за слова, документы, торговлю, дороги и технику. Когда он идет назад, эти сферы дают сбои. '
        'Зато ретро период помогает исправлять ошибки: приставка «пере» работает на вас. Перечитать, переделать, пересмотреть, передоговориться.</p></div>'
        '<div><h3>Кто чувствует сильнее</h3><p>Сильнее других ретроградный Меркурий чувствуют Близнецы и Девы, которыми он управляет. В 2027 году к ним добавляются знаки, по которым он идет назад: '
        'Рыбы, Водолей, Рак, Скорпион и Весы.</p></div>'
        '<div><h3>Дни разворота и тень</h3><p>Дни разворота, когда планета стоит на месте, считаются напряженнее всего периода: 9 февраля, 3 марта, 10 июня, 4 июля, 7 и 28 октября. '
        'Две-три недели до и после разворота называют тенью: Меркурий идет по тем же градусам, и темы периода звучат фоном.</p></div></div></div></section>'
        '<section class="blk" id="faq"><div class="in"><h2>Частые <em>вопросы</em></h2><div class="faq">'
        + ''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q, a in faq) + '</div>'
        f'<p class="also">Читайте также: <a href="{ECL}">календарь затмений 2027</a> (февральский период совпадает с затмениями 6 и 21 февраля), '
        f'<a href="{ART}">год Огненной Козы 2027: что ждет знаки</a>, <a href="/kalendar-strizhek">лунный календарь стрижек</a>, <a href="/natal">натальная карта онлайн</a>.</p></div></section>'
        '<section class="blk" id="cta"><div class="box"><h2>Как периоды пройдут <em>по вашей карте</em></h2>'
        '<p>Личный прогноз на 2027 год показывает, в какие дома вашей натальной карты попадает каждый ретро период и какие дни года для вас удачны.</p>'
        f'<a class="btn btn--primary" href="/prognoz-2027" {goal("mercury_prognoz")}>Заказать прогноз за 490 ₽</a></div></section>'
        f'<section class="blk"><div class="in">{APL.cards("date")}</div></section>'
        '</div>'
    )
    # первый экран: стили, разметка и скрипт из docs/mercury_hero.html (прототип, согласованный с владелицей 27.12)
    src = open(os.path.join(ROOT, 'docs', 'mercury_hero.html'), encoding='utf-8').read()
    root_css = re.search(r'<style>\n(/\* План.*?)</style>', src, re.S).group(1)
    root_css = root_css.replace("'Oswald','Arial Narrow',sans-serif", "'Oswald','Oswald Fallback',sans-serif").replace("'Manrope',system-ui,sans-serif", "'Manrope','Manrope Fallback',sans-serif")
    a, b = src.index('<style>\n.page{position:relative'), src.index('<style>\n.rest{')
    hero = src[a:b]
    hero = re.sub(r'<div class="nav">.*?</div></div>\n', '<div class="hw">{{HEADER}}</div>\n', hero, count=1, flags=re.S)
    assert '{{HEADER}}' in hero
    hero = hero.replace('<a class="btn btn--primary" href="#periody">', f'<a class="btn btn--primary" href="/prognoz-2027" {goal("mercury_prognoz")}>')
    js = re.search(r'<script>\n(/\* Долгота.*?)</script>', src, re.S).group(1)
    js += ("(function(){var bs=document.querySelectorAll('#signs button'),ps=document.querySelectorAll('.sp');[].forEach.call(bs,function(b){b.addEventListener('click',function(){"
           "[].forEach.call(bs,function(x){x.setAttribute('aria-pressed',x===b?'true':'false')});[].forEach.call(ps,function(x){x.classList.toggle('on',x.getAttribute('data-s')===b.getAttribute('data-s'))});"
           "try{ym(114224190,'reachGoal','mercury_sign')}catch(e){}})})})();\n")
    # шапка сайта: мета, шрифты, счетчик и меню из готовой страницы (как в build_eclipses.py)
    tpl = open(os.path.join(P, 'elements', 'index.html'), encoding='utf-8').read()
    tpl = re.sub(re.escape(START) + r'.*?' + re.escape(END) + r'\n?', '', tpl, flags=re.S)
    tpl = re.sub(r'<script type="application/ld\+json">.*?</script>\n?', '', tpl, flags=re.S)
    head = tpl[:tpl.index('</head>')]
    keep = lambda m: m.group(0) if ('@font-face' in m.group(2) or 'ln-css' in m.group(1)) else ''
    head = re.sub(r'<style([^>]*)>(.*?)</style>\n?', keep, head, flags=re.S)
    head = re.sub(r'<meta (?:property="og:|name="twitter:)[^>]*>\n?', '', head)
    head = re.sub(r'<title>.*?</title>', f'<title>{title}</title>', head, flags=re.S)
    head = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{desc}">', head)
    head = re.sub(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="{SITE}{path}">', head)
    assert title in head and desc in head and path in head and 'metrika' in head and 'ln-css' in head
    header = tpl[tpl.index('<header>'):tpl.index('</header>') + 9]
    footer = re.search(r'<footer>.*?</footer>', tpl, re.S).group(0)
    meta = (meta_block(title, desc, path, [crumbs_ld([('Главная', '/'), ('Ретроградный Меркурий 2027', path)])], 'website')
            + '\n<script type="application/ld+json">' + json.dumps(faq_ld(faq), ensure_ascii=False) + '</script>\n')
    page = (head.rstrip() + '\n<style>\n' + root_css + '</style>\n' + MERC_CSS + '\n' + meta + '</head>\n<body>\n<main>\n'
            + hero.replace('{{HEADER}}', header) + rest + '</main>\n<div class="ec-foot">' + footer + '</div>\n<script>\n' + js + '</script>\n</body>\n</html>\n')
    assert '{{' not in page and '/*LON*/' not in page
    return write(rel, page)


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
