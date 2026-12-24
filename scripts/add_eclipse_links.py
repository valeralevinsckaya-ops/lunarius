# Ссылки на «Календарь затмений 2027» из текста страниц, где затмения по теме:
# прогноз, календарь стрижек, подбор даты, гороскоп на месяц и шесть знаков, которых затмения 2027 задевают.
# Повторный запуск безопасен: ссылка в тексте стоит в маркерах <!--el-->, абзац в маркерах <!--elp-->.
# Вызывается из add_meta.py.
import os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'public')
URL = '/kalendar-zatmeniy-2027'
A = 'style="color:#5B44BD;text-decoration:underline"'

# ссылка внутри готового текста: (файл, фраза, слова-анкор внутри фразы)
INLINE = [
    ('kalendar-strizhek.html', 'а также дни затмений считаются неблагоприятными', 'дни затмений'),
    ('podbor-daty.html', 'Программа проверяет Луну, ретроградные планеты, затмения и аспекты', 'затмения'),
]
# абзац перед концом страницы: (файл, текст до ссылки, анкор, текст после)
BLOCK_END = [
    ('prognoz-2027/index.html', 'Когда затмения в 2027 году и какие знаки они заденут, смотрите в ', 'календаре затмений 2027', '.'),
    ('goroskop-na-mesyac.html', 'В феврале, июле и августе 2027 года проходят затмения. Точные даты и время есть в ', 'календаре затмений 2027', '.'),
    ('kalendar-strizhek.html', 'Все пять затмений года с датами и временем по Москве собраны в ', 'календаре затмений 2027', '.'),
]
# знаки: абзац перед строкой «Читайте также»
SIGNS = {
    'lev': ('2 августа 2027 года во Льве пройдет полное солнечное затмение, главное затмение года. Что оно меняет и когда ждать событий, читайте в ', 'календаре затмений 2027', '.'),
    'vodoley': ('В 2027 году в Водолее два затмения: солнечное 6 февраля и лунное 17 августа. Даты, время и сферы жизни собраны в ', 'календаре затмений 2027', '.'),
    'deva': ('21 февраля 2027 года в Деве пройдет лунное затмение. Что оно завершает и на какие дни приходится коридор, читайте в ', 'календаре затмений 2027', '.'),
    'kozerog': ('18 июля 2027 года в Козероге пройдет лунное затмение. Оно слабое, но открывает летний коридор. Подробности в ', 'календаре затмений 2027', '.'),
    'telec': ('Затмения 2027 года проходят во Льве и Водолее и задевают Тельца сильнее многих знаков. Даты и влияние есть в ', 'календаре затмений 2027', '.'),
    'skorpion': ('Затмения 2027 года проходят во Льве и Водолее и задевают Скорпиона сильнее многих знаков. Даты и влияние есть в ', 'календаре затмений 2027', '.'),
}
ALSO = '<p style="margin:12px 0 0;font-size:15px;line-height:1.9">Читайте также'


def clean(s):
    s = re.sub(r'<!--elp-->.*?<!--/elp-->', '', s, flags=re.S)
    return re.sub(r'<!--el--><a [^>]*>(.*?)</a><!--/el-->', r'\1', s, flags=re.S)


def para(t, style='margin:24px 0 0;font-size:15.5px'):
    return f'<!--elp--><p style="{style}">{t[0]}<a href="{URL}" {A}>{t[1]}</a>{t[2]}</p><!--/elp-->'


def run():
    files = {}
    def load(rel):
        if rel not in files:
            p = os.path.join(P, rel)
            if not os.path.exists(p):
                return None
            s = open(p, encoding='utf-8').read()
            files[rel] = [s, clean(s)]
        return files[rel]
    for rel, phrase, anchor in INLINE:
        f = load(rel)
        if f and phrase in f[1]:
            f[1] = f[1].replace(phrase, phrase.replace(anchor, f'<!--el--><a href="{URL}" {A}>{anchor}</a><!--/el-->', 1), 1)
    for rel, a, anchor, b in BLOCK_END:
        f = load(rel)
        if f and '</main>' in f[1]:
            i = f[1].rindex('</main>')
            f[1] = f[1][:i] + para((a, anchor, b)) + f[1][i:]
    for slug, t in SIGNS.items():
        f = load(f'signs/{slug}.html')
        if f and ALSO in f[1]:
            f[1] = f[1].replace(ALSO, para(t, 'margin:12px 0 0;font-size:15px;line-height:1.9') + ALSO, 1)
    n = 0
    for rel, (old, new) in files.items():
        if new != old:
            open(os.path.join(P, rel), 'w', encoding='utf-8').write(new)
            n += 1
    return n


if __name__ == '__main__':
    print('eclipse links:', run())
