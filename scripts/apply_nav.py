# Ставит единое меню сайта на все страницы public/**/*.html,
# где есть <nav aria-label="Основное меню">, и подключает его стили.
# Запускать после любой сборки страниц: python3 scripts/apply_nav.py
import glob, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

CARET = '<svg class="ln-caret" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'

# пока Robokassa не подтвердила подписку, новые продукты в меню не показываем (решение владелицы 23.12)
SHOW_PRODUCTS = False
PRODUCTS = [
    ('Прогноз на 2027 год', '/prognoz-2027'),
    ('Гороскоп на месяц', '/goroskop-na-mesyac'),
    ('Совместимость пары', '/sovmestimost-pary'),
    ('Расшифровка натальной карты', '/rasshifrovka-natalnoy-karty'),
    ('Подбор удачной даты', '/podbor-daty'),
]
GROUPS = [
    ('Совместимость', '/', [
        ('Подробный разбор пары', '/sovmestimost-pary', 'hl'),
        ('Спидометр совместимости', '/'),
        ('Все пары знаков', '/compat'),
    ]),
    ('Натальная карта', '/natal', [
        ('Полная расшифровка карты', '/rasshifrovka-natalnoy-karty', 'hl'),
        ('Рассчитать натальную карту', '/natal'),
        ('Асцендент', '/ascendant'),
        None,
        ('Луна в знаках', '/luna'),
        ('Венера в знаках', '/venera'),
        ('Марс в знаках', '/mars'),
        ('Меркурий в знаках', '/merkuriy'),
        ('Сатурн в знаках', '/saturn'),
        None,
        ('Дома в натальной карте', '/doma'),
    ]),
    ('Знаки', '/signs', [
        ('Гороскоп на месяц', '/goroskop-na-mesyac', 'hl'),
        ('12 знаков зодиака', '/signs'),
        ('Гороскоп на январь 2027', '/goroskop-na-yanvar-2027'),
        ('Стихии', '/elements'),
    ]),
    ('Календари', '/kalendar-strizhek', [
        ('Подбор удачной даты', '/podbor-daty', 'hl'),
        ('Лунный календарь стрижек', '/kalendar-strizhek'),
        ('Календарь затмений 2027', '/kalendar-zatmeniy-2027'),
        ('Ретроградный Меркурий 2027', '/retrogradnyy-merkuriy-2027'),
    ]),
]


def build_nav():
    items = []
    for title, href, links in GROUPS:
        sub = []
        for l in links:
            if l is None:
                sub.append('<li class="ln-sep" role="separator"></li>')
            else:
                sub.append(f'<li><a class="ln-hl" href="{l[1]}">{l[0]}</a></li>' if len(l) > 2 and l[2] == 'hl' else f'<li><a href="{l[1]}">{l[0]}</a></li>')
        items.append(
            f'<li class="ln-dd"><a class="ln-top" href="{href}">{title}{CARET}</a>'
            f'<ul class="ln-sub">{"".join(sub)}</ul></li>')
    items.append('<li><a class="ln-top" href="/blog">Статьи</a></li>')
    prod = ''.join(f'<li><a href="{h}">{t}</a></li>' for t, h in PRODUCTS)
    if SHOW_PRODUCTS:
        items.insert(0, f'<li class="ln-mob"><a class="ln-top" href="/prognoz-2027">Прогнозы</a><ul class="ln-sub">{prod}</ul></li>')
    cta = (f'<div class="ln-dd ln-ctd"><a class="ln-cta" href="/prognoz-2027"><span class="ln-full">Прогнозы</span><span class="ln-short">Прогнозы</span>{CARET}</a><ul class="ln-sub">{prod}</ul></div>'
           if SHOW_PRODUCTS else '<div class="ln-ctd"><a class="ln-cta" href="/prognoz-2027"><span class="ln-full">Прогноз на 2027</span><span class="ln-short">Прогноз 2027</span></a></div>')
    return ('<nav aria-label="Основное меню" class="ln">'
            '<input type="checkbox" id="ln-t" class="ln-t" aria-hidden="true" tabindex="-1">'
            '<label for="ln-t" class="ln-burger" aria-label="Открыть меню">'
            '<svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true"><path d="M1 1h16M1 7h16M1 13h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
            '<span>Меню</span></label>'
            f'<ul class="ln-list">{"".join(items)}</ul>'
            + cta +
            '</nav>')


CSS = '''<style id="ln-css">
header{position:relative}
.ln{display:flex;align-items:center;gap:22px;font-family:'Manrope','Manrope Fallback',sans-serif;font-size:15px;font-weight:600;line-height:1.2}
.ln ul{list-style:none;margin:0;padding:0}
.ln a{color:#2A2340;text-decoration:none}
.ln-list{display:flex;align-items:center;gap:24px}
.ln-list>li{position:relative}
.ln-top{display:inline-flex;align-items:center;gap:6px;padding:10px 0}
.ln-top:hover{color:#5B44BD}
.ln-caret{opacity:.6;transition:transform .15s}
.ln-dd:hover .ln-caret,.ln-dd:focus-within .ln-caret{transform:rotate(180deg)}
.ln .ln-sub{display:none;position:absolute;top:100%;left:-14px;min-width:250px;background:#fff;border:1px solid #E7E0F5;border-radius:16px;box-shadow:0 14px 36px rgba(42,35,64,.14);padding:8px;z-index:60}
.ln .ln-dd:hover .ln-sub,.ln .ln-dd:focus-within .ln-sub{display:block}.ln-ctd .ln-sub{top:calc(100% + 4px)}.ln-ctd:before{content:'';position:absolute;left:0;right:0;top:100%;height:8px}
.ln-sub a{display:block;padding:9px 12px;border-radius:10px;font-weight:500;white-space:nowrap}
.ln-sub a:hover,.ln-sub a:focus{background:#F3ECFF;color:#5B44BD;outline:none}
.ln .ln-sub a.ln-hl{background:#6E56CF;color:#fff;font-weight:600;margin-bottom:4px}.ln .ln-sub a.ln-hl:hover,.ln .ln-sub a.ln-hl:focus{background:#5B44BD;color:#fff}
.ln-sep{height:1px;background:#EEE8F7;margin:6px 10px}
.ln-ctd{order:-1;position:relative}.ln-mob{display:none}.ln-cta .ln-caret{opacity:.9;margin-left:6px}.ln-cta{display:inline-flex;align-items:center;background:#6E56CF;color:#fff!important;padding:11px 20px;border-radius:999px;white-space:nowrap;box-shadow:0 6px 16px rgba(110,86,207,.25)}
.ln-cta:hover{background:#5B44BD}
.ln-short{display:none}
.ln-t{position:absolute;opacity:0;pointer-events:none;width:1px;height:1px}
.ln-burger{display:none}
@media (max-width:900px){
.ln{gap:8px}
.ln-burger{display:inline-flex;align-items:center;gap:8px;padding:9px 14px;border:1px solid #DDD3F2;border-radius:999px;background:#fff;color:#2A2340;cursor:pointer;-webkit-tap-highlight-color:transparent}
.ln .ln-list{display:none;position:absolute;left:0;right:0;top:calc(100% - 14px);flex-direction:column;align-items:stretch;gap:0;background:#fff;border:1px solid #E7E0F5;border-radius:18px;box-shadow:0 18px 40px rgba(42,35,64,.16);padding:6px 18px 10px;z-index:70;max-height:75vh;overflow-y:auto}
.ln .ln-t:checked~.ln-list{display:flex}
.ln-t:checked~.ln-burger{background:#F3ECFF;border-color:#C9B8F2}
.ln-list>li+li{border-top:1px solid #F0EAF8}
.ln-top{padding:14px 0 6px;font-size:16px;font-weight:700}
.ln-caret{display:none}
.ln .ln-sub{display:block;position:static;min-width:0;border:0;box-shadow:none;padding:0 0 8px;background:none}
.ln-sub a{padding:8px 0;white-space:normal}
.ln-sub a:hover{background:none}
.ln .ln-sub a.ln-hl{display:inline-block;padding:8px 14px;border-radius:999px;margin:2px 0 4px}
.ln-sep{display:none}.ln-mob{display:block}.ln .ln-ctd .ln-sub{display:none!important}.ln-cta .ln-caret{display:none}
.ln-cta{padding:10px 14px;font-size:14px;box-shadow:none}
}
@media (max-width:420px){.ln-full{display:none}.ln-short{display:inline}.ln-burger span{display:none}.ln-burger{padding:10px 12px}.ln-cta{padding:10px 12px;font-size:13px}}
</style>'''

NAV = build_nav()
NAV_RE = re.compile(r'<nav aria-label="Основное меню"[^>]*>.*?</nav>', re.S)
CSS_RE = re.compile(r'<style id="ln-css">.*?</style>', re.S)


def patch(s):
    if not NAV_RE.search(s):
        return s
    s = NAV_RE.sub(lambda m: NAV, s, count=1)
    if CSS_RE.search(s):
        s = CSS_RE.sub(lambda m: CSS, s, count=1)
    else:
        s = s.replace('</head>', CSS + '</head>', 1)
    return s


if __name__ == '__main__':
    n = 0
    for f in glob.glob(os.path.join(ROOT, 'public/**/*.html'), recursive=True):
        s = open(f, encoding='utf-8').read()
        t = patch(s)
        if t != s:
            open(f, 'w', encoding='utf-8').write(t)
            n += 1
    # исходники, чтобы пересборка не вернула старое меню
    for f in ['design/Main.dc.html', 'scripts/build_signs.py', 'scripts/build_blog.py']:
        p = os.path.join(ROOT, f)
        s = open(p, encoding='utf-8').read()
        t = NAV_RE.sub(lambda m: NAV, s, count=1)
        if t != s:
            open(p, 'w', encoding='utf-8').write(t)
    print('pages updated:', n)
