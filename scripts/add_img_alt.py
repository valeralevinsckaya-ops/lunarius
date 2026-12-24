# Подписи (alt) к картинкам, у которых alt="": обложки платных продуктов, пример прогноза, картинки знаков.
# Подпись берется по адресу картинки. Повторный запуск безопасен. Вызывается из add_meta.py.
import os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public')
ALT = {
    '/prognoz-2027/primer-1.webp': 'Пример страницы личного прогноза на 2027 год',
    '/img/produkty/podbor-daty-1.webp': 'Обложка отчета «Подбор удачной даты»',
    '/img/produkty/goroskop-na-mesyac-1.webp': 'Обложка отчета «Гороскоп на месяц»',
    '/img/produkty/sovmestimost-pary-1.webp': 'Обложка отчета «Совместимость пары»',
    '/img/produkty/rasshifrovka-natalnoy-karty-1.webp': 'Обложка отчета «Расшифровка натальной карты»',
}
SIGNS = {'aries': 'Овен', 'taurus': 'Телец', 'gemini': 'Близнецы', 'cancer': 'Рак', 'leo': 'Лев', 'virgo': 'Дева',
         'libra': 'Весы', 'scorpio': 'Скорпион', 'sagittarius': 'Стрелец', 'capricorn': 'Козерог', 'aquarius': 'Водолей', 'pisces': 'Рыбы'}
for k, v in SIGNS.items():
    ALT[f'/img/{k}.webp'] = f'Знак зодиака {v}'

def fix(m):
    tag = m.group(0)
    src = re.search(r'src="([^"?]+)', tag)
    if not src or src.group(1) not in ALT:
        return tag
    return tag.replace('alt=""', f'alt="{ALT[src.group(1)]}"', 1)

n = 0
for d, _, files in os.walk(PUB):
    for fn in files:
        if not fn.endswith('.html'):
            continue
        p = os.path.join(d, fn)
        s = open(p, encoding='utf-8').read()
        s2 = re.sub(r'<img [^>]*alt=""[^>]*>', fix, s)
        if s2 != s:
            open(p, 'w', encoding='utf-8').write(s2)
            n += 1
print('img alt:', n, 'pages')
