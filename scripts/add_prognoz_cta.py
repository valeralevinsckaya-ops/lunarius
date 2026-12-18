# Блок «Каким будет ваш 2027 год?» со ссылкой на платный прогноз: ставится после первого блока .cta
# в статьях блога, на страницах асцендентов, знаков, планет в знаках, домов и стихий.
# Повторный запуск безопасен (маркеры <!--pz-->). Вызывается из add_meta.py.
import os, re, glob
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'public')
DIRS = ['blog', 'ascendant', 'signs', 'luna', 'venera', 'mars', 'merkuriy', 'saturn', 'doma', 'elements']

LEAD = {
    'blog': 'Как 2027 год пройдет по вашей натальной карте?',
    'ascendant': 'Асцендент описывает вас. А каким будет ваш 2027 год?',
    'signs': 'Знак один у миллионов людей. Ваш 2027 год только ваш',
    'doma': 'Какие дома вашей карты оживут в 2027 году?',
    'elements': 'Каким будет ваш 2027 год?',
}
PLANET = 'Где эта планета стоит у вас и что она принесет в 2027 году?'
TEXT = ('Личный прогноз по дате, времени и городу рождения: календарь удачных и сложных дней на весь год, '
        'лучшие месяцы для любви, работы и денег, окна для отпуска и где встретить день рождения. PDF через 2 минуты.')

def block(d):
    lead = LEAD.get(d, PLANET)
    return ('<!--pz--><div class="cta" style="margin-top:16px;background:#F3EEFF;color:#2A2340;border:1px solid #E4DDF5">'
            f'<div style="flex:1 1 320px"><b style="display:block;margin-bottom:6px">{lead}</b>'
            f'<span style="font-size:15px;line-height:1.5;color:#5E5675">{TEXT}</span></div>'
            '<a href="/prognoz-2027" style="background:#6E56CF;color:#fff;white-space:nowrap">Прогноз на 2027 за 290 ₽</a></div><!--/pz-->')

def run():
    n = 0
    for d in DIRS:
        for f in glob.glob(os.path.join(P, d, '*.html')):
            s = open(f, encoding='utf-8').read()
            s0 = s
            s = re.sub(r'<!--pz-->.*?<!--/pz-->', '', s, flags=re.S)
            m = re.search(r'<div class="cta"[^>]*>.*?</div>', s, re.S)
            if not m:
                continue
            s = s[:m.end()] + block(d) + s[m.end():]
            if s != s0:
                open(f, 'w', encoding='utf-8').write(s)
                n += 1
    return n

if __name__ == '__main__':
    print('prognoz cta:', run())
