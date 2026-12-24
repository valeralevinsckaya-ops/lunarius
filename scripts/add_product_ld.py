# Разметка Product (schema.org) на страницах платных продуктов: название, описание, обложка, цена, продавец.
# /prognoz-2027 размечает add_meta.py. Повторный запуск безопасен (маркеры <!--pld-->). Вызывается из add_meta.py.
import os, re, json, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://lunarius.ru'
PRODUCTS = {
    'sovmestimost-pary': ('Подробная совместимость пары по натальным картам', '590', 'Астрологический отчет о совместимости пары (PDF)'),
    'rasshifrovka-natalnoy-karty': ('Полная расшифровка натальной карты', '790', 'Астрологический отчет по натальной карте (PDF)'),
    'podbor-daty': ('Подбор удачной даты по натальной карте', '490', 'Астрологический подбор даты (PDF)'),
    'goroskop-na-mesyac': ('Личный гороскоп на месяц по натальной карте', '290', 'Личный гороскоп (PDF)'),
}
n = 0
for slug, (name, price, cat) in PRODUCTS.items():
    p = os.path.join(ROOT, 'public', slug + '.html')
    if not os.path.exists(p):
        continue
    s = open(p, encoding='utf-8').read()
    d = re.search(r'<meta name="description" content="([^"]*)"', s)
    ld = {'@context': 'https://schema.org', '@type': 'Product', 'name': name,
          'description': html.unescape(d.group(1)) if d else name,
          'image': f'{SITE}/img/produkty/{slug}-1.webp', 'url': f'{SITE}/{slug}',
          'brand': {'@type': 'Brand', 'name': 'Lunarius'}, 'category': cat,
          'offers': {'@type': 'Offer', 'price': price, 'priceCurrency': 'RUB', 'availability': 'https://schema.org/InStock',
                     'url': f'{SITE}/{slug}', 'priceValidUntil': '2027-12-31',
                     'seller': {'@type': 'Organization', 'name': 'Lunarius', 'url': SITE + '/'}}}
    block = '<!--pld--><script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False) + '</script><!--/pld-->'
    s2 = re.sub(r'<!--pld-->.*?<!--/pld-->', '', s, flags=re.S)
    s2 = s2.replace('</head>', block + '</head>', 1)
    if s2 != s:
        open(p, 'w', encoding='utf-8').write(s2)
        n += 1
print('product ld:', n)
