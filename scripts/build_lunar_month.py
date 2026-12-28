# Собирает статью /blog/lunnyy-kalendar-yanvar-2027: лунный календарь на январь 2027 по дням,
# благоприятные дни по делам, Луна в знаках, блоки платных продуктов, входящие ссылки (маркеры <!--lc-->).
# Данные: docs/lunar_2027_01.json (scripts/lunar_month_data.js, время московское). Повторный запуск безопасен.
import os, re, json, html, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_year_2027 as Y
import add_product_links as APL

P = Y.P
PATH = '/blog/lunnyy-kalendar-yanvar-2027'
REL = 'blog/lunnyy-kalendar-yanvar-2027.html'
PUB = '2026-12-28T12:00:00+03:00'
D = json.load(open(os.path.join(Y.ROOT, 'docs', 'lunar_2027_01.json'), encoding='utf-8'))
WD = ['пт', 'сб', 'вс', 'пн', 'вт', 'ср', 'чт']  # 1 января 2027 это пятница
SLUG = {'Овен': 'oven', 'Телец': 'telec', 'Близнецы': 'bliznecy', 'Рак': 'rak', 'Лев': 'lev', 'Дева': 'deva', 'Весы': 'vesy',
        'Скорпион': 'skorpion', 'Стрелец': 'strelec', 'Козерог': 'kozerog', 'Водолей': 'vodoley', 'Рыбы': 'ryby'}
LOC = {'Овен': 'Овне', 'Телец': 'Тельце', 'Близнецы': 'Близнецах', 'Рак': 'Раке', 'Лев': 'Льве', 'Дева': 'Деве', 'Весы': 'Весах',
       'Скорпион': 'Скорпионе', 'Стрелец': 'Стрельце', 'Козерог': 'Козероге', 'Водолей': 'Водолее', 'Рыбы': 'Рыбах'}
ACC = {'Овен': 'Овна', 'Телец': 'Тельца', 'Близнецы': 'Близнецов', 'Рак': 'Рака', 'Лев': 'Льва', 'Дева': 'Деву', 'Весы': 'Весы',
       'Скорпион': 'Скорпиона', 'Стрелец': 'Стрельца', 'Козерог': 'Козерога', 'Водолей': 'Водолея', 'Рыбы': 'Рыб'}

# ---------- расчет по дням ----------
def hm(t): return t[11:16]
def dm(t): return int(t[8:10])

LD = [x for x in D['ld']]
def lunar_day(d):
    """Лунные сутки на 12:00 мск и время начала следующих в этот календарный день (если есть)."""
    noon = f'2027-01-{d:02d} 12:00'
    cur = [x for x in LD if x['t'] <= noon][-1]
    nxt = [x for x in LD if x['t'] > noon and x['t'][:10] == noon[:10]]
    prev_today = [x for x in LD if x['t'][:10] == noon[:10] and x['t'] <= noon]
    return cur['n'], (prev_today[-1] if prev_today else None), (nxt[0] if nxt else None)

ING = {}
for x in D['ing']:
    if x['t'].startswith('2027-01'):
        ING[dm(x['t'])] = x

NM, FM, Q1, Q3 = 7, 22, 15, 29
GOOD_LD = {2, 3, 5, 6, 7, 10, 11, 12, 14, 17, 20, 21, 24, 27, 28}
BAD_LD = {9, 15, 19, 23, 29}

TXT = {
    'Овен': ['День быстрых дел: начните то, что давно откладывали, и закончите до вечера.', 'Сил много, терпения мало. Спорт и короткие задачи вместо долгих переговоров.'],
    'Телец': ['Хороший день для денег, покупок и вкусной еды. Решения получаются устойчивыми.', 'Занимайтесь домом, телом и бюджетом. Спешка сегодня вредит.'],
    'Близнецы': ['День общения: звонки, письма, учеба, короткие поездки.', 'Много новостей и мелких дел. Составьте список, чтобы не распыляться.', 'Знакомьтесь и договаривайтесь. Важные документы перечитайте дважды.'],
    'Рак': ['День дома и семьи: готовьте, звоните родным, отдыхайте. К вечеру эмоции растут.'],
    'Лев': ['', 'День творчества, свиданий и выступлений. Спорить о главенстве не стоит.'],
    'Дева': ['Порядок в делах и доме: бумаги, планы, уборка.', 'Хороший день для здоровья: запись к врачу, режим, питание.', 'Доделывайте начатое и проверяйте детали.'],
    'Весы': ['', 'День красоты и встреч. Договариваться легко.', 'Мирите, знакомьте, выбирайте вещи для дома.'],
    'Скорпион': ['День глубоких разговоров и расставания с лишним.', 'Сильные эмоции. Избегайте ревности и резких слов.'],
    'Стрелец': ['День планов, учебы и поездок.', 'Смотрите шире: подведите итоги декабря.', 'Завершайте дела цикла: новолуние совсем близко.', 'Хороший день для учебы и планов на февраль.'],
    'Козерог': ['', 'Новый лунный месяц начался. Запишите цели на месяц и на год.'],
    'Водолей': ['День друзей, идей и техники.', 'Марс разворачивается назад: крупные старты отложите, пробуйте новое в малом.', 'Общайтесь в командах и сообществах, делитесь планами.'],
    'Рыбы': ['День отдыха, музыки и воды. Интуиция сильнее логики.', 'Не нагружайте себя. Хороши творчество и ранний сон.'],
}
SPECIAL = {
    1: 'Спокойный день после праздника: отдых, прогулки и встречи с близкими.',
    7: 'Новолуние в Козероге в 23:25. Днем завершайте дела и отдыхайте, новое начинайте с 8 января.',
    22: 'Полнолуние во Льве в 15:17. Эмоции на пике: празднуйте, но не выясняйте отношения.',
}

days, seen = [], {}
for x in D['days']:
    d, sign = x['d'], x['sign']
    n, started, nxt = lunar_day(d)
    wax = x['phase'] < 180
    k = seen.get(sign + str(d <= 6), 0) if sign in ('Скорпион', 'Стрелец') else seen.get(sign, 0)
    key = sign + str(d <= 6) if sign in ('Скорпион', 'Стрелец') else sign
    seen[key] = k + 1
    if sign == 'Стрелец' and d == 31:
        k = 3
    text = SPECIAL.get(d) or TXT[sign][min(k, len(TXT[sign]) - 1)]
    if d == NM: rate, why = 'bad', 'новолуние'
    elif d == FM: rate, why = 'bad', 'полнолуние'
    elif n in BAD_LD: rate, why = 'bad', f'{n} лунный день'
    elif n in GOOD_LD: rate, why = 'good', ''
    else: rate, why = 'mid', ''
    phase = 'Новолуние' if d == NM else 'Полнолуние' if d == FM else 'Первая четверть' if d == Q1 else 'Последняя четверть' if d == Q3 else ('Растущая' if wax else 'Убывающая')
    days.append(dict(d=d, wd=WD[(d - 1) % 7], sign=sign, n=n, started=started, nxt=nxt, wax=wax, ill=x['ill'], rate=rate, why=why, phase=phase, text=text, ing=ING.get(d)))

def dl(pred):
    return [x['d'] for x in days if pred(x)]
def fmt(ds):
    """1, 2, 3, 5 -> «1-3, 5»"""
    out, i = [], 0
    while i < len(ds):
        j = i
        while j + 1 < len(ds) and ds[j + 1] == ds[j] + 1: j += 1
        out.append(str(ds[i]) if j == i else (f'{ds[i]}-{ds[j]}' if j > i + 1 else f'{ds[i]}, {ds[j]}'))
        i = j + 1
    return ', '.join(out)

ok = lambda x: x['rate'] != 'bad'
PURPOSE = [
    ('Новые дела и планы', dl(lambda x: x['wax'] and x['rate'] == 'good' and x['sign'] not in ('Рыбы',)),
     'Растущая Луна и спокойные лунные сутки. С 10 января Марс идет назад, поэтому крупные проекты разгоняются медленнее: начинайте с подготовки.'),
    ('Деньги, покупки, сделки', dl(lambda x: ok(x) and x['sign'] in ('Телец', 'Дева', 'Козерог', 'Лев')),
     'Луна в Тельце, Деве, Козероге и Льве: знаки, где решения о деньгах получаются взвешенными.'),
    ('Свидания и знакомства', dl(lambda x: ok(x) and x['sign'] in ('Весы', 'Телец', 'Лев', 'Близнецы')),
     'Луна в знаках общения и симпатии: Весах, Тельце, Льве и Близнецах.'),
    ('Стрижка и красота', None, ''),
    ('Здоровье, спорт, новый режим', dl(lambda x: ok(x) and x['sign'] in ('Дева', 'Овен', 'Козерог', 'Стрелец') and x['d'] != 1),
     'Луна в Деве помогает наладить режим и питание, в Овне и Стрельце дает силы на спорт, в Козероге дисциплину.'),
    ('Уборка, ремонт, расставание с лишним', dl(lambda x: ok(x) and not x['wax'] and x['sign'] in ('Дева', 'Скорпион', 'Стрелец', 'Весы')),
     'Убывающая Луна: все, от чего хотите избавиться, уходит легче. Разбирайте шкафы, закрывайте долги, заканчивайте проекты.'),
    ('Комнатные растения и рассада', dl(lambda x: ok(x) and x['sign'] in ('Рак', 'Скорпион', 'Рыбы', 'Телец', 'Козерог', 'Весы')),
     'Луна в плодородных знаках: Раке, Скорпионе, Рыбах, Тельце, Козероге и Весах. В дни новолуния и полнолуния растения не трогают.'),
]
# стрижка: те же правила, что в календаре стрижек
import importlib.util
HC = json.load(open(os.path.join(Y.ROOT, 'docs', 'haircut_data.json'), encoding='utf-8'))
HG = {'telec', 'lev', 'deva', 'vesy', 'kozerog'}; HB = {'rak', 'ryby'}; HBL = {9, 15, 23, 29}
hair = [int(x['d'][8:]) for x in HC if x['d'].startswith('2027-01') and x['sign'] in HG and x['ld'] not in HBL and not x['nm'] and not x['fm'] and not x['ecl']]
hair = [d for d in hair if next(x for x in days if x['d'] == d)['rate'] != 'bad']
PURPOSE[3] = ('Стрижка и красота', hair, 'Луна в Тельце, Льве, Деве, Весах и Козероге. Полный список с пояснениями есть в <a href="/kalendar-strizhek">лунном календаре стрижек</a>.')
BAD = [(x['d'], x['why']) for x in days if x['rate'] == 'bad']

# ---------- верстка ----------
CSS = Y.ART_CSS + '''<style>
.lc-f{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:0 0 14px}
.lc-f div{padding:16px 18px;border-radius:20px;background:rgba(226,213,250,.45);font-size:14px;line-height:1.45}
.lc-f b{display:block;font-family:'Oswald','Oswald Fallback',sans-serif;font-weight:500;font-size:21px;text-transform:uppercase;color:#5B44BD;line-height:1.1;margin:0 0 4px}
.lc-f i{display:block;font-style:normal;font-size:22px;line-height:1;margin:0 0 8px}
.lc-g{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;margin:0 0 10px}
.lc-g span{font-size:12px;font-weight:700;color:#6B6380;text-align:center;text-transform:uppercase;padding:2px 0}
.lc-g a,.lc-g em{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:62px;border-radius:14px;background:rgba(255,255,255,.7);border:1px solid #E4DDF5;text-decoration:none;color:#2A2340;font-style:normal;transition:transform .15s,box-shadow .15s}
.lc-g a:hover{transform:translateY(-2px);box-shadow:0 10px 22px rgba(110,86,207,.18)}
.lc-g b{font-family:'Oswald','Oswald Fallback',sans-serif;font-weight:500;font-size:20px;line-height:1}
.lc-g small{font-size:11px;color:#6B6380;line-height:1.1;text-align:center}
.lc-g .good{background:rgba(203,236,214,.75);border-color:#A9D9BB}
.lc-g .bad{background:rgba(252,214,200,.8);border-color:#F2B39B}
.lc-g .ph{box-shadow:inset 0 0 0 2px #6E56CF}
.lc-g em{background:none;border:0}
.lc-l{display:flex;flex-wrap:wrap;gap:8px 18px;margin:0 0 18px;font-size:13px;color:#4A4166}
.lc-l i{display:inline-block;width:12px;height:12px;border-radius:4px;margin-right:6px;vertical-align:-1px}
.lc-d td:first-child{white-space:nowrap}
.lc-d tr[id]{scroll-margin-top:90px}
.lc-d .dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px}
.lc-p{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:0 0 14px}
.lc-p div:last-child:nth-child(odd){grid-column:1/-1}
.lc-p div{padding:18px 20px;border-radius:20px;background:rgba(255,255,255,.7);border:1px solid #E4DDF5}
.lc-p b{display:block;font-family:'Oswald','Oswald Fallback',sans-serif;font-weight:500;font-size:19px;text-transform:uppercase;line-height:1.15}
.lc-p strong{display:block;margin:6px 0;font-size:20px;color:#5B44BD;font-weight:800}
.lc-p span{display:block;font-size:14px;line-height:1.5;color:#4A4166}
.lc-up{margin:28px 0;padding:26px 28px;border-radius:28px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:16px 26px;align-items:center;color:#2A2340;background:linear-gradient(135deg,rgba(255,255,255,.86) 0%,rgba(255,255,255,.6) 55%,rgba(255,255,255,.76) 100%);border:1.5px solid rgba(255,255,255,.98);box-shadow:inset 0 1px 0 #fff,inset 0 24px 48px rgba(255,255,255,.3),0 30px 70px rgba(62,44,143,.2),0 4px 10px rgba(62,44,143,.08)}
.lc-up .cv{display:flex;align-items:center}
.lc-up .cv img{width:100px;height:auto;border-radius:10px;background:#fff;box-shadow:0 14px 30px rgba(62,44,143,.24)}
.lc-up .cv img+img{margin-left:-30px;transform:rotate(5deg) translateY(6px)}
.lc-up .tg{display:inline-block;padding:5px 12px;border-radius:999px;background:rgba(110,86,207,.14);color:#5B44BD;font-size:12px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;margin:0 0 10px}
.lc-up h3{margin:0 0 8px;font-family:'Oswald','Oswald Fallback',sans-serif;font-size:24px;font-weight:500;text-transform:uppercase;line-height:1.12;letter-spacing:0}
.lc-up h3 em{font-style:normal;color:#6E56CF}
.lc-up p{margin:0;font-size:15px;line-height:1.5;color:#4A4166}
.lc-up .act{grid-column:1/-1;display:flex;align-items:center;gap:18px;margin-top:2px}
.lc-up .pr{font-family:'Oswald','Oswald Fallback',sans-serif;font-size:38px;font-weight:600;color:#5B44BD;line-height:1;white-space:nowrap}
.lc-up .lc-buy{flex:1;display:inline-flex;align-items:center;justify-content:center;min-height:56px;padding:0 28px;border-radius:999px;background:linear-gradient(135deg,#6E56CF,#9A6BF0 60%,#F2768A);color:#fff;font-weight:700;font-size:16px;text-decoration:none;box-shadow:0 12px 28px rgba(110,86,207,.35);transition:transform .15s,box-shadow .15s}
.lc-up .lc-buy:hover{transform:translateY(-2px);box-shadow:0 16px 34px rgba(110,86,207,.42)}
@media (max-width:820px){.lc-f{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:640px){.lc-d{overflow:visible}.lc-d table,.lc-d tbody,.lc-d tr,.lc-d td{display:block;width:auto}.lc-d tr:first-child{display:none}.lc-d tr{padding:12px 14px;border:1px solid #D8CDEE;border-radius:16px;margin:0 0 8px;background:rgba(255,255,255,.65)}.lc-d td{border:0;padding:1px 0;font-size:14px}.lc-d td:first-child{font-size:16px;margin:0 0 4px}.lc-d td[data-l]:before{content:attr(data-l) ': ';color:#6B6380;font-size:12.5px}.lc-d td br{display:none}.lc-d td small{margin-left:6px;color:#6B6380}.lc-d td.adv{margin-top:6px;font-size:15px}.lc-p{grid-template-columns:1fr}.lc-g{gap:4px}.lc-g a,.lc-g em{min-height:52px;border-radius:11px}.lc-g small{display:none}.lc-up{grid-template-columns:1fr;padding:22px 20px;border-radius:24px}.lc-up .cv img{width:88px}.lc-up .act{flex-direction:column;align-items:stretch;gap:10px}.lc-up h3{font-size:22px}}
</style>'''

def up(key, tag, title, text, imgs, btn):
    p = APL.PROD[key]
    return ('<div class="lc-up"><div class="cv">' + ''.join(f'<img src="{i}" alt="" width="595" height="842" loading="lazy">' for i in imgs) + '</div>'
            f'<div><span class="tg">{tag}</span><h3>{title}</h3><p>{text}</p></div>'
            f'<div class="act"><span class="pr">{p["price"]}</span><a class="lc-buy" data-p="{key}" href="{p["url"]}">{btn}</a></div></div>')

def page():
    title = 'Лунный календарь на январь 2027: фазы Луны, удачные дни'
    h1 = 'Лунный календарь на январь 2027'
    desc = 'Лунный календарь на январь 2027 по дням: фазы и знаки Луны, лунные сутки, новолуние 7 и полнолуние 22 января. Благоприятные дни для дел, денег и красоты.'
    # сетка месяца: 1 января пятница, перед ним 4 пустые ячейки
    cells = ''.join(f'<span>{w}</span>' for w in ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']) + '<em></em>' * 4
    for x in days:
        cls = ('good' if x['rate'] == 'good' else 'bad' if x['rate'] == 'bad' else '') + (' ph' if x['d'] in (NM, FM, Q1, Q3) else '')
        cells += f'<a class="{cls.strip()}" href="#d{x["d"]}" title="{x["d"]} января: {x["phase"].lower()}, Луна в {LOC[x["sign"]]}"><b>{x["d"]}</b><small>{x["sign"]}</small></a>'
    rows = ''
    col = {'good': '#4FA873', 'bad': '#E8762E', 'mid': '#B9ABDD'}
    for x in days:
        sign = f'<a href="/luna/{SLUG[x["sign"]]}">{x["sign"]}</a>'
        if x['ing']:
            sign = f'{sign}<br><small>с {hm(x["ing"]["t"])}</small>' if x['ing']['sign'] == x['sign'] else f'{sign}<br><small>с {hm(x["ing"]["t"])} {x["ing"]["sign"]}</small>'
        ld = f'<b>{x["n"]}-е</b>'
        if x['started'] and x['started']['n'] == x['n']:
            ld += f'<br><small>с {hm(x["started"]["t"])}</small>'
        if x['nxt']:
            ld += f'<br><small>с {hm(x["nxt"]["t"])}: {x["nxt"]["n"]}-е</small>'
        ph = x['phase'] + ((f'<br><small>{x["ill"]}% диска</small>' if x['ill'] else '<br><small>тонкий серп</small>') if x['d'] not in (NM, FM) else f'<br><small>в {"23:25" if x["d"] == NM else "15:17"}</small>')
        rows += (f'<tr id="d{x["d"]}"><td><span class="dot" style="background:{col[x["rate"]]}"></span><b>{x["d"]}</b> {x["wd"]}</td>'
                 f'<td data-l="Фаза">{ph}</td><td data-l="Луна в знаке">{sign}</td><td data-l="Лунные сутки">{ld}</td><td class="adv">{x["text"]}</td></tr>')
    purposes = ''.join(f'<div><b>{t}</b><strong>{fmt(ds)} января</strong><span>{note}</span></div>' for t, ds, note in PURPOSE)
    bad = ''.join(f'<li><b>{d} января</b>: {w}.</li>' for d, w in BAD)
    ing = ''.join(
        f'<li><b>{dm(x["t"])} января, {hm(x["t"])}.</b> Луна входит в знак <a href="/luna/{SLUG[x["sign"]]}">{x["sign"]}</a>: {t}</li>'
        for x, t in zip([x for x in D['ing'] if x['t'].startswith('2027-01')], [
            'время честных разговоров и сильных чувств.', 'планы, учеба, поездки.', 'работа, цели, порядок в делах. Здесь же 7 января пройдет новолуние.',
            'друзья, идеи, техника.', 'отдых, творчество, интуиция.', 'быстрые решения и спорт.', 'деньги, еда, комфорт.', 'общение и новости.',
            'дом и семья.', 'праздник и творчество. Полнолуние 22 января.', 'порядок, здоровье, детали.', 'красота и отношения.', 'перемены и расставание с лишним.', 'планы на февраль.']))
    faq = [
        ('Когда новолуние в январе 2027 года?', 'Новолуние наступит 7 января 2027 года в 23:25 по московскому времени. Луна будет в знаке Козерог, с этого момента начинается новый лунный месяц.'),
        ('Когда полнолуние в январе 2027 года?', 'Полнолуние придется на 22 января 2027 года, 15:17 по Москве. Луна в это время стоит в знаке Лев.'),
        ('Когда в январе 2027 растущая Луна?', 'Луна растет с 8 по 21 января. Убывающая Луна длится с 1 по 6 января и с 23 по 31 января.'),
        ('Какие дни января 2027 благоприятные?', f'Для новых дел подходят {fmt(PURPOSE[0][1])} января, для денег и покупок {fmt(PURPOSE[1][1])} января. Осторожнее стоит быть {fmt([d for d, _ in BAD])} января.'),
        ('Когда лучше стричься в январе 2027?', f'По лунному календарю для стрижки подходят {fmt(hair)} января: Луна в эти дни стоит в Тельце, Льве, Деве, Весах или Козероге.'),
        ('По какому времени рассчитан календарь?', 'Все время московское. Фазы и вход Луны в знаки одинаковы для всей России, нужно только прибавить разницу с Москвой. Лунные сутки считаются от восхода Луны, поэтому в других городах их границы сдвигаются на несколько минут или часов.'),
    ]
    body = (
        '<p>В январе 2027 года лунный месяц начинается 7 января: новолуние в Козероге открывает первый полный цикл года. Полнолуние придет 22 января во Льве. '
        'Ниже календарь на каждый день: фаза, знак Луны, лунные сутки и короткий совет. Время везде московское.</p>'
        '<div class="lc-f"><div><i>🌑</i><b>7 января, 23:25</b>Новолуние в Козероге</div><div><i>🌓</i><b>15 января, 23:35</b>Первая четверть в Овне</div>'
        '<div><i>🌕</i><b>22 января, 15:17</b>Полнолуние во Льве</div><div><i>🌗</i><b>29 января, 13:56</b>Последняя четверть в Скорпионе</div></div>'
        '<h2>Календарь на месяц</h2>'
        '<p>Зеленым отмечены благоприятные дни, оранжевым осторожные, рамкой дни смены фазы. Нажмите на число, чтобы перейти к описанию дня.</p>'
        f'<div class="lc-g">{cells}</div>'
        '<div class="lc-l"><span><i style="background:#CBECD6"></i>благоприятный день</span><span><i style="background:#FCD6C8"></i>осторожный день</span><span><i style="box-shadow:inset 0 0 0 2px #6E56CF"></i>смена фазы</span></div>'
        '<h2>Фазы Луны в январе 2027</h2>'
        '<ul><li><b>1-6 января, убывающая Луна.</b> Конец старого цикла. Завершайте дела, отдыхайте после праздников, наводите порядок.</li>'
        '<li><b>7 января, новолуние.</b> Точное время 23:25. День тишины: сил мало, зато хорошо думается о целях. Новолуние совпадает с Рождеством.</li>'
        '<li><b>8-21 января, растущая Луна.</b> Время начинать, договариваться, копить и набирать форму. 15 января первая четверть: первые препятствия покажут, что поправить в планах.</li>'
        '<li><b>22 января, полнолуние.</b> Пик месяца в 15:17. Эмоции сильнее, сон хуже, зато видны результаты начатого после новолуния.</li>'
        '<li><b>23-31 января, убывающая Луна.</b> Доделывайте, отдавайте долги, избавляйтесь от лишнего. 29 января последняя четверть: пора подводить итоги.</li></ul>'
        '<h2>Лунный календарь на январь 2027 по дням</h2>'
        '<p>Знак Луны и лунные сутки указаны на полдень. Если в течение дня Луна меняет знак или начинаются новые лунные сутки, в ячейке стоит время.</p>'
        f'<div class="tbl lc-d"><table><tr><th>Дата</th><th>Фаза</th><th>Луна в знаке</th><th>Лунные сутки</th><th>Чем заняться</th></tr>{rows}</table></div>'
        + up('month', 'Личный гороскоп на январь', 'Календарь общий. <em>Ваши дни</em> покажет личный гороскоп',
             'Лунный календарь один для всех. Личный гороскоп на месяц считается по вашей дате, времени и городу рождения: календарь ваших удачных и сложных дней, прогноз по неделям, лучшие дни для любви, работы и денег.',
             ['/img/produkty/goroskop-na-mesyac-1.webp', '/img/produkty/goroskop-na-mesyac-2.webp'], 'Получить гороскоп на январь') +
        '<h2>Благоприятные дни января 2027</h2>'
        '<p>Дни подобраны по фазе, знаку Луны и лунным суткам. Из списков убраны новолуние, полнолуние и тяжелые лунные сутки.</p>'
        f'<div class="lc-p">{purposes}</div>'
        '<h3>Неблагоприятные дни января 2027</h3>'
        f'<ul>{bad}</ul>'
        '<p>В такие дни не планируют важных стартов, операций по желанию, крупных покупок и трудных разговоров. Для привычных дел ограничений нет.</p>'
        + up('date', 'Подбор даты по вашей карте', 'Нужен <em>один точный день</em> для важного дела?',
             'Свадьба, переезд, договор, собеседование или экзамен. Подберем 5 лучших дат по вашей натальной карте на 1, 3 или 6 месяцев: общий календарь не знает, как Луна ложится на вашу карту.',
             ['/img/produkty/podbor-daty-1.webp', '/img/produkty/podbor-daty-2.webp'], 'Подобрать дату') +
        '<h2>Луна в знаках зодиака в январе 2027</h2>'
        '<p>Луна проходит знак за два с половиной дня и каждый раз меняет общий настрой. Время входа в знак московское.</p>'
        f'<ul>{ing}</ul>'
        '<p>Как Луна в каждом знаке проявляется в характере человека, читайте в разделе <a href="/luna">Луна в знаках зодиака</a>. Свой знак Луны можно узнать в <a href="/natal">натальной карте онлайн</a>.</p>'
        '<h2>Как считаются лунные сутки</h2>'
        '<p>Первые лунные сутки начинаются в момент новолуния и длятся до первого восхода Луны. Дальше каждые новые сутки начинаются с восходом. Поэтому лунные сутки не совпадают с календарными и бывают разной длины: '
        'в январе 2027 первые сутки идут с 23:25 7 января до 09:42 8 января. В календаре восходы рассчитаны для Москвы.</p>'
        '<p>Спокойными считаются 2, 3, 5, 6, 7, 10, 12, 14, 17, 20, 21, 24, 27 и 28 лунные сутки. Тяжелыми традиция называет 9, 15, 19, 23 и 29 сутки: в них больше усталости и конфликтов.</p>'
        '<h2>Что еще происходит на небе в январе</h2>'
        '<ul><li><b>7 января</b> Венера входит в Стрелец: в любви хочется свободы и поездок.</li>'
        '<li><b>10 января</b> Марс разворачивается назад и идет так до 1 апреля. Старые дела возвращаются, новые разгоняются медленно.</li>'
        '<li><b>13 января</b> Меркурий входит в Водолей, <b>20 января</b> туда же переходит Солнце: время идей и планов на год.</li>'
        f'<li><b>25 января</b> начинается теневой период перед первым ретроградным Меркурием года. Даты есть в <a href="{Y.MERC}">календаре ретроградного Меркурия 2027</a>.</li>'
        f'<li><b>6 февраля</b> следующее новолуние совпадает с солнечным затмением и началом года Козы. Подробности в <a href="{Y.ECL}">календаре затмений 2027</a> и в статье <a href="{Y.ART}">«Год Огненной Козы 2027»</a>.</li></ul>'
        '<p>Что январь несет вашему знаку, читайте в <a href="/goroskop-na-yanvar-2027">гороскопе на январь 2027</a> для 12 знаков.</p>'
        '<h2>Частые вопросы</h2><section id="faq">' + ''.join(f'<h3>{q}</h3><p>{a}</p>' for q, a in faq) + '</section>'
        + up('prognoz', 'Личный прогноз на год', 'Январь только начало. <em>Каким будет ваш 2027 год?</em>',
             'Прогноз по дате, времени и городу рождения: календарь удачных и сложных дней на весь год, лучшие месяцы для любви, работы и денег. Гороскоп на январь в подарок.',
             ['/prognoz-2027/primer-1.webp', '/prognoz-2027/primer-2.webp'], 'Получить прогноз на 2027')
    )
    rel_cards = ''.join(
        f'<a class="cardl glass" href="{u}"><img src="/img/{im}.webp" alt="{html.escape(t)}" loading="lazy"><div><span class="tag" style="margin:0;align-self:flex-start">{tg}</span><h3>{t}</h3><p>{d}</p><span class="more">Открыть</span></div></a>'
        for u, im, tg, t, d in [
            ('/goroskop-na-yanvar-2027', 'capricorn', 'Гороскоп', 'Гороскоп на январь 2027', 'Первый месяц года для 12 знаков: любовь, работа и удачные дни.'),
            ('/kalendar-strizhek', 'libra', 'Календарь', 'Лунный календарь стрижек 2027', 'Благоприятные дни для стрижки и окрашивания по месяцам.'),
            (Y.ECL, 'leo', 'Календарь', 'Календарь затмений 2027', 'Пять затмений года: даты, время и сферы жизни, которые они меняют.')])
    ld = [dict(Y.article_ld(h1, desc, PATH), datePublished=PUB, dateModified=PUB), Y.faq_ld(faq), Y.crumbs_ld([('Главная', '/'), ('Статьи', '/blog'), (h1, PATH)])]
    s = Y.set_head(Y.BLOG_TPL, title, desc, PATH, ld, CSS)
    i, j = s.find('<main>'), s.find('</main>')
    goal = ("<script>document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('.lc-buy');"
            "if(a){try{ym(114224190,'reachGoal','lunar_product',{product:a.getAttribute('data-p')})}catch(x){}}});</script>")
    main = (f'<p class="crumbs"><a href="/">Главная</a> · <a href="/blog">Статьи</a></p>'
            f'<article class="glass"><span class="tag">Январь 2027</span><h1>{h1}</h1>\n{body}\n</article>'
            f'<section class="rel"><h2>Читайте также</h2><div class="grid">{rel_cards}</div></section>'
            '<p style="margin:24px 0 0;font-size:15px;line-height:1.9;color:#5E5675">Инструменты и разделы: '
            '<a href="/">спидометр совместимости</a>, <a href="/natal">натальная карта онлайн</a>, <a href="/ascendant">расчет Асцендента</a>, '
            '<a href="/signs">знаки зодиака</a>, <a href="/luna">Луна в знаках</a>, <a href="/compat">совместимость знаков</a>.</p>'
            + APL.cards('month') + goal)
    s = s[:i] + '<main>\n' + main + '\n' + s[j:]
    s = re.sub(r'<script src="/js/znaki-video\.js[^"]*" defer></script>\n?', '', s)
    Y.write(REL, s)
    return title, desc, h1


A_ST = Y.A_ST
def put(rel, htm, before=('<!--y27-->', '<!--pc-->', '</main>')):
    f = os.path.join(P, rel)
    s = open(f, encoding='utf-8').read()
    s0 = s
    s = re.sub(r'<!--lc-->.*?<!--/lc-->', '', s, flags=re.S)
    for b in before:
        k = s.find(b)
        if k >= 0:
            s = s[:k] + '<!--lc-->' + htm + '<!--/lc-->' + s[k:]
            break
    if s != s0:
        open(f, 'w', encoding='utf-8').write(s)
        return 1
    return 0


def links(h1):
    n = 0
    para = lambda t: f'<p style="margin:24px 0 0;font-size:15.5px;line-height:1.7">{t}</p>'
    a = f'<a {A_ST} href="{PATH}">'
    n += put('kalendar-strizhek.html', para(f'Фазы, знаки Луны и благоприятные дни для любых дел, не только для стрижки: {a}лунный календарь на январь 2027</a>.'))
    n += put('goroskop-na-yanvar-2027/index.html', para(f'Какая Луна в каждый день месяца и какие дни благоприятные, смотрите в статье {a}«Лунный календарь на январь 2027»</a>.'))
    for s in Y.D.SIGNS:
        n += put(f'goroskop-na-yanvar-2027/{s[0]}.html', para(f'Фазы Луны и благоприятные дни месяца для всех знаков: {a}лунный календарь на январь 2027</a>.'))
    n += put('luna/index.html', para(f'Где Луна стоит в каждый день января и когда она меняет знак: {a}лунный календарь на январь 2027</a>.'))
    n += put('kalendar-zatmeniy-2027.html', f'<p style="max-width:820px;margin:16px auto 0;padding:0 24px;font-size:15.5px;line-height:1.7">Новолуния и полнолуния до первого затмения года: {a}лунный календарь на январь 2027</a>.</p>')
    # карточка статьи первой в списке /blog
    card = (f'<a class="cardl glass" href="{PATH}"><img src="/img/cancer.webp" alt="Лунный календарь на январь 2027" loading="lazy"><div>'
            f'<span class="tag" style="margin:0;align-self:flex-start">Январь 2027</span><h3>{h1}</h3>'
            f'<p>Фазы и знаки Луны на каждый день, лунные сутки, новолуние и полнолуние, благоприятные дни для дел, денег и красоты.</p><span class="more">Читать статью</span></div></a>')
    f = os.path.join(P, 'blog', 'index.html')
    s = open(f, encoding='utf-8').read(); s0 = s
    s = re.sub(r'<!--lc-->.*?<!--/lc-->', '', s, flags=re.S)
    k = s.find('<div class="grid">'); assert k >= 0
    k += len('<div class="grid">')
    s = s[:k] + '<!--lc-->' + card + '<!--/lc-->' + s[k:]
    if s != s0:
        open(f, 'w', encoding='utf-8').write(s); n += 1
    return n


if __name__ == '__main__':
    title, desc, h1 = page()
    s = open(os.path.join(P, REL), encoding='utf-8').read()
    m = re.sub(r'<script.*?</script>|<style.*?</style>', ' ', s[s.find('<main>'):s.find('</main>')], flags=re.S)
    m = re.sub(r'<[^>]+>', ' ', m).lower() + ' ' + title.lower()
    bad = [w for w in Y.BAN if w in m]
    assert not bad, (bad, [m[max(0, m.find(w) - 40):m.find(w) + 40] for w in bad])
    assert len(title) <= 65 and len(desc) <= 165, (len(title), len(desc))
    assert s.count('<h1') == 1
    print('lunar month page ok | title', len(title), 'desc', len(desc), '| inbound links:', links(h1))
    for t, ds, _ in PURPOSE: print(' ', t, ':', fmt(ds))
    print('  bad:', BAD)
