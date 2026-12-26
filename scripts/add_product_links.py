# Перелинковка на платные продукты: баннер по теме страницы посередине текста
# и блок «Личные разборы по вашей карте» с карточками продуктов в конце страницы.
# Повторный запуск безопасен (маркеры <!--pp-->, <!--pc-->). Вызывается из add_meta.py после add_prognoz_cta.
import os, re, glob
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'public')

PROD = {
    'pair': {'url': '/sovmestimost-pary', 'name': 'Разбор пары', 'price': '590 ₽',
             'short': 'Любовь, быт, конфликты и советы по двум натальным картам',
             'title': 'Подробный разбор вашей пары по двум натальным картам',
             'text': 'Что каждый из вас приносит в отношения, где вам легко, а где нужна работа, и конкретные советы для пары. PDF около 10 страниц через 2 минуты.',
             'btn': 'Разбор пары за 590 ₽'},
    'natal': {'url': '/rasshifrovka-natalnoy-karty', 'name': 'Расшифровка натальной карты', 'price': '790 ₽',
              'short': 'Характер, любовь, деньги, призвание и советы',
              'title': 'Полная расшифровка вашей натальной карты',
              'text': 'Характер, любовь, деньги, призвание, дом и семья с конкретными советами по каждой сфере. Колесо карты, таблицы планет и домов. PDF около 12 страниц.',
              'btn': 'Расшифровка за 790 ₽'},
    'month': {'url': '/goroskop-na-mesyac', 'name': 'Гороскоп на месяц', 'price': '290 ₽',
              'short': 'Календарь удачных дней и прогноз по неделям',
              'title': 'Личный гороскоп на месяц по вашей натальной карте',
              'text': 'Не по знаку, а по дате, времени и городу рождения: календарь удачных и сложных дней, прогноз по неделям, лучшие дни для любви, работы и денег.',
              'btn': 'Гороскоп за 290 ₽'},
    'date': {'url': '/podbor-daty', 'name': 'Подбор удачной даты', 'price': '490 ₽',
             'short': 'Свадьба, переезд, договор, экзамен: 5 лучших дат',
             'title': 'Подберем удачную дату для важного дела',
             'text': 'Свадьба, свидание, переезд, договор, собеседование или экзамен: 5 лучших дат по вашей натальной карте на 1, 3 или 6 месяцев.',
             'btn': 'Подобрать дату за 490 ₽'},
    'prognoz': {'url': '/prognoz-2027', 'name': 'Прогноз на 2027 год', 'price': '490 ₽',
                'short': 'Лучшие месяцы для любви, работы и денег',
                'title': 'Гороскоп по знаку общий. Ваш 2027 год покажет личный прогноз',
                'text': 'По дате, времени и городу рождения: календарь удачных и сложных дней на весь год, лучшие месяцы для любви, работы и денег. PDF через 2 минуты, гороскоп на январь в подарок.',
                'btn': 'Прогноз на 2027 за 490 ₽'},
}
ORDER = ['natal', 'pair', 'month', 'date', 'prognoz']

# заголовок баннера под тему раздела
LEAD = {
    'luna': 'Где стоит ваша Луна и что она говорит о ваших чувствах, любви и доме?',
    'venera': 'Как ваша Венера влияет на любовь, деньги и выбор партнера?',
    'mars': 'Как ваш Марс проявляется в работе, спорах и страсти?',
    'merkuriy': 'Как ваш Меркурий помогает в учебе, работе и общении?',
    'saturn': 'Где ваш Сатурн и в чем вы со временем станете мастером?',
    'ascendant': 'Асцендент только часть картины. Узнайте всю свою карту',
    'doma': 'Какие сферы жизни главные в вашей карте?',
    'elements': 'Какая стихия ведет вашу карту и что она вам дает?',
    'natal': 'Хотите не таблицу, а понятный разбор с советами?',
}

def page_product(rel):
    """Какой продукт рекомендовать на странице (rel: путь от public)."""
    d = rel.split('/')[0] if '/' in rel else ''
    name = os.path.basename(rel)
    if d == 'goroskop-na-2027-god' or name == 'god-ognennoy-kozy-2027.html':
        return 'prognoz'  # страницы собирает build_year_2027.py, баннер и карточки ставит он же
    if rel == 'retrogradnyy-merkuriy-2027.html':
        return 'date'
    if d == 'compat':
        return 'pair'
    if d == 'signs' or d.startswith('goroskop-na-'):
        return 'month'
    if d in ('ascendant', 'luna', 'venera', 'mars', 'merkuriy', 'saturn', 'doma', 'elements'):
        return 'natal'
    if d == 'blog':
        if name == 'index.html':
            return None
        if re.search(r'sinastri|sovmestimost|venera|lilit|luna-v|solnce', name):
            return 'pair'
        return 'natal'
    if rel == 'natal.html':
        return 'natal'
    if rel == 'kalendar-strizhek.html':
        return 'date'
    return None

def banner(key, rel):
    p = PROD[key]
    d = rel.split('/')[0] if '/' in rel else rel.replace('.html', '')
    title = LEAD.get(d, p['title']) if key == 'natal' else p['title']
    return ('<!--pp--><div style="margin:28px 0;padding:26px 30px;border-radius:24px;background:linear-gradient(135deg,#6E56CF,#9A6BF0 60%,#F2768A);color:#fff;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px">'
            f'<div style="flex:1 1 320px"><b style="display:block;font-family:Oswald,\'Oswald Fallback\',sans-serif;font-size:24px;font-weight:500;text-transform:uppercase;line-height:1.15;margin-bottom:8px">{title}</b>'
            f'<span style="font-size:15px;line-height:1.55">{p["text"]}</span></div>'
            f'<a href="{p["url"]}" onclick="try{{ym(114224190,\'reachGoal\',\'promo_banner\')}}catch(e){{}}" style="display:inline-flex;align-items:center;min-height:52px;padding:0 28px;border-radius:999px;background:#2A2340;color:#FBF8F3;text-decoration:none;font-weight:700;white-space:nowrap">{p["btn"]}</a></div><!--/pp-->')

COVER = {'pair': '/img/produkty/sovmestimost-pary-1.webp', 'natal': '/img/produkty/rasshifrovka-natalnoy-karty-1.webp',
         'date': '/img/produkty/podbor-daty-1.webp', 'month': '/img/produkty/goroskop-na-mesyac-1.webp',
         'prognoz': '/prognoz-2027/primer-1.webp'}
TAG = {'pair': 'PDF · 10 страниц', 'natal': 'PDF · 12 страниц', 'date': '11 событий', 'month': 'PDF · 4 страницы',
       'prognoz': 'PDF + январь в подарок'}
PC_CSS = ('<style>.lnpc{margin:40px 0 0}.lnpc h2{margin:0 0 16px}'
          '.lnpc .g{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}'
          '.lnpc a{display:flex;align-items:stretch;overflow:hidden;border-radius:28px;background:rgba(255,255,255,.8);border:1px solid #E4DDF5;'
          'box-shadow:0 14px 34px rgba(91,68,189,.12);text-decoration:none;color:#2A2340;transition:transform .2s,box-shadow .2s}'
          '.lnpc a:hover{transform:translateY(-3px);box-shadow:0 18px 40px rgba(110,86,207,.2)}'
          '.lnpc .ov{flex:0 0 140px;display:flex;align-items:center;justify-content:center;padding:18px 0;background:linear-gradient(150deg,#6E56CF,#9A6BF0 60%,#F2768A)}'
          '.lnpc .ov img{width:86px;height:auto;border-radius:6px;box-shadow:0 10px 24px rgba(30,20,60,.35);transform:rotate(-5deg);transition:transform .25s}'
          '.lnpc a:hover .ov img{transform:rotate(0) scale(1.05)}'
          '.lnpc .ot{flex:1;min-width:0;display:flex;flex-direction:column;padding:20px 22px}'
          '.lnpc .tg{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#6E56CF;margin:0 0 8px}'
          '.lnpc b{font-family:Oswald,"Oswald Fallback",sans-serif;font-weight:500;font-size:21px;line-height:1.15;text-transform:uppercase;margin:0 0 8px}'
          '.lnpc .ds{font-size:15px;line-height:1.5;color:#5E5675;margin:0 0 16px}'
          '.lnpc .op{margin-top:auto;display:flex;align-items:center;justify-content:space-between;gap:12px}'
          '.lnpc .pr{font-size:20px;font-weight:800}'
          '.lnpc .go{display:inline-flex;align-items:center;min-height:40px;padding:0 18px;border-radius:999px;background:#2A2340;color:#fff;font-size:14px;font-weight:700}'
          '.lnpc a:hover .go{background:#6E56CF}'
          '@media (max-width:760px){.lnpc .g{grid-template-columns:minmax(0,1fr)}.lnpc .ov{flex-basis:104px}.lnpc .ov img{width:66px}.lnpc .ot{padding:18px}.lnpc b{font-size:19px}}</style>')

def cards(skip):
    items = [k for k in ORDER if k != skip][:4]
    out = ['<!--pc-->' + PC_CSS + '<section class="lnpc"><h2>Личные разборы <span style="color:#6E56CF">по вашей карте</span></h2><div class="g">']
    for k in items:
        p = PROD[k]
        out.append(f'<a href="{p["url"]}" onclick="try{{ym(114224190,\'reachGoal\',\'promo_card\')}}catch(e){{}}">'
                   f'<span class="ov"><img src="{COVER[k]}" alt="" width="86" height="122" loading="lazy"></span>'
                   f'<span class="ot"><span class="tg">{TAG[k]}</span><b>{p["name"]}</b><span class="ds">{p["short"]}</span>'
                   f'<span class="op"><span class="pr">{p["price"]}</span><span class="go">Подробнее</span></span></span></a>')
    out.append('</div></section><!--/pc-->')
    return ''.join(out)

from html.parser import HTMLParser as _HP

VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'}

def free_h2(s, start):
    """Позиции h2 внутри main, которые не лежат в ссылке, карточке, сетке или flex-ряду.
    На страницах-разделах заголовки стоят внутри карточек: туда баннер ставить нельзя."""
    lines = [0]
    for ln in s.splitlines(keepends=True):
        lines.append(lines[-1] + len(ln))
    out = []

    class P(_HP):
        def __init__(self):
            super().__init__(convert_charrefs=False)
            self.st = []
        def handle_starttag(self, tag, attrs):
            if tag in VOID:
                return
            a = dict(attrs)
            if tag == 'h2':
                ln, col = self.getpos()
                pos = lines[ln - 1] + col
                bad = any(t == 'a' or 'grid' in c or 'card' in c or 'flex' in st or 'grid' in st for t, c, st in self.st)
                if pos >= start and not bad and any(t == 'main' for t, _, _ in self.st):
                    out.append(pos)
            self.st.append((tag, a.get('class') or '', (a.get('style') or '').replace(' ', '')))
        def handle_endtag(self, tag):
            for k in range(len(self.st) - 1, -1, -1):
                if self.st[k][0] == tag:
                    del self.st[k:]
                    break

    P().feed(s)
    return out

def insert_banner(s, html, rel=''):
    """Баннер посередине: перед средним заголовком h2 в main, иначе перед первым блоком .cta, иначе в конце main.
    В календаре стрижек заголовки месяцев внутри сетки, поэтому баннер ставим сразу после сетки (перед первым h2 вне нее)."""
    main = s.find('<main')
    if rel == 'kalendar-strizhek.html':
        m = re.search(r'<h2(?![^>]*hc-t)[\s>]', s[main:])
        if m:
            i = main + m.start()
            return s[:i] + html + s[i:]
    hs = free_h2(s, main) if main >= 0 else []
    if len(hs) >= 3:
        i = hs[len(hs) // 2]
        return s[:i] + html + s[i:]
    if hs:
        i = hs[-1]
        return s[:i] + html + s[i:]
    m = re.search(r'<div class="cta"', s)
    if m:
        return s[:m.start()] + html + s[m.start():]
    i = s.rfind('</main>')
    return s[:i] + html + s[i:] if i >= 0 else s

def run():
    files = []
    for d in ['blog', 'compat', 'signs', 'ascendant', 'luna', 'venera', 'mars', 'merkuriy', 'saturn', 'doma', 'elements', 'goroskop-na-yanvar-2027']:
        files += glob.glob(os.path.join(P, d, '*.html'))
    files += [os.path.join(P, f) for f in ['natal.html', 'kalendar-strizhek.html', 'index.html']]
    n = 0
    for f in files:
        if not os.path.exists(f):
            continue
        rel = os.path.relpath(f, P).replace(os.sep, '/')
        s = open(f, encoding='utf-8').read()
        s0 = s
        s = re.sub(r'<!--pp-->.*?<!--/pp-->', '', s, flags=re.S)
        s = re.sub(r'<!--pc-->.*?<!--/pc-->', '', s, flags=re.S)
        key = page_product(rel)
        if key:
            s = insert_banner(s, banner(key, rel), rel)
        i = s.rfind('</main>')
        if i >= 0:
            s = s[:i] + cards(key) + s[i:]
        for w in ['очень', 'самый', 'особенно', 'именно', 'одна из', 'настоящий', 'идеальный', 'сейчас', 'обычно', 'ё', '—']:
            assert w not in (re.sub(r'<[^>]+>', ' ', ''.join(re.findall(r'<!--p[pc]-->.*?<!--/p[pc]-->', s, re.S))).lower()), (rel, w)
        if s != s0:
            open(f, 'w', encoding='utf-8').write(s)
            n += 1
    return n

if __name__ == '__main__':
    print('product links:', run())
