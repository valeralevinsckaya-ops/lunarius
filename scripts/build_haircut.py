# Собирает страницу /kalendar-strizhek (лунный календарь стрижек).
# Данные: node scripts/haircut_data.js 2026-12-01 2027-12-31  ->  docs/haircut_data.json
# Оформление со страницы стихий, как у разделов планет. После сборки: python3 scripts/apply_nav.py
import os, re, json, datetime
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'public')
DATA = json.load(open(os.path.join(ROOT, 'docs', 'haircut_data.json'), encoding='utf-8'))

LOC = {'oven': 'Овне', 'telec': 'Тельце', 'bliznecy': 'Близнецах', 'rak': 'Раке', 'lev': 'Льве', 'deva': 'Деве', 'vesy': 'Весах',
       'skorpion': 'Скорпионе', 'strelec': 'Стрельце', 'kozerog': 'Козероге', 'vodoley': 'Водолее', 'ryby': 'Рыбах'}
GOOD_SIGNS = {'telec', 'lev', 'deva', 'vesy', 'kozerog'}
BAD_SIGNS = {'rak', 'ryby'}
BAD_LD = {9, 15, 23, 29}
SIGN_TXT = {
    'oven': 'волосы отрастают быстро, но стрижка может не держать форму. Подходит для коротких смелых стрижек.',
    'telec': 'стрижка держит форму, волосы становятся гуще и крепче. Хороший день для любой стрижки.',
    'bliznecy': 'волосы растут быстрее, но могут путаться и сечься. Подходит для легкой стрижки кончиков.',
    'rak': 'волосы хуже слушаются, стрижка быстро теряет форму. Стрижку лучше перенести.',
    'lev': 'удачный день: волосы становятся крепче, стрижка выглядит объемнее и держит форму.',
    'deva': 'хороший день для стрижки и смены образа: волосы растут ровно, кончики меньше секутся.',
    'vesy': 'удачный день для красивой стрижки и укладки: результат легко повторить дома.',
    'skorpion': 'стрижка подходит для резкой смены образа, но волосы могут стать жестче.',
    'strelec': 'нейтральный день: волосы растут быстрее, хорошо для отращивания.',
    'kozerog': 'стрижка держит форму долго, волосы крепнут. Хорошо для классических стрижек.',
    'vodoley': 'результат непредсказуем: подходит для эксперимента, но не для важной стрижки.',
    'ryby': 'волосы ослаблены, стрижка может не получиться. Стрижку лучше перенести.',
}
MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь']
MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
MONTHS_PREP = ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре']
WD = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']


def rate(x):
    why = []
    if x['ecl']: why.append('затмение')
    if x['nm']: why.append('новолуние')
    if x['fm']: why.append('полнолуние')
    if x['ld'] in BAD_LD: why.append(f'{x["ld"]} лунный день')
    if x['sign'] in BAD_SIGNS: why.append(f'Луна в {LOC[x["sign"]]}')
    if why: return 'bad', why
    if x['sign'] in GOOD_SIGNS: return 'good', []
    return 'mid', []


for x in DATA:
    x['r'], x['why'] = rate(x)

# группировка по месяцам
months = {}
for x in DATA:
    months.setdefault(x['d'][:7], []).append(x)


def cal(ym, days):
    y, m = map(int, ym.split('-'))
    first = datetime.date(y, m, 1).weekday()
    cells = ['<span class="hc-e"></span>'] * first
    for x in days:
        dd = int(x['d'][8:])
        mark = '●' if x['nm'] else ('○' if x['fm'] else '')
        cells.append(f'<button type="button" class="hc-d hc-{x["r"]}" data-d="{x["d"]}">{dd}{f"<i>{mark}</i>" if mark else ""}</button>')
    while len(cells) % 7: cells.append('<span class="hc-e"></span>')
    good = [str(int(x['d'][8:])) for x in days if x['r'] == 'good']
    bad = [str(int(x['d'][8:])) for x in days if x['r'] == 'bad']
    nm = [int(x['d'][8:]) for x in days if x['nm']]
    fm = [int(x['d'][8:]) for x in days if x['fm']]
    ph = []
    if nm: ph.append('новолуние ' + ', '.join(f'{d} {MONTHS_GEN[m-1]}' for d in nm))
    if fm: ph.append('полнолуние ' + ', '.join(f'{d} {MONTHS_GEN[m-1]}' for d in fm))
    name = f'{MONTHS[m-1].capitalize()} {y}'
    return (f'<section class="hc-m glass" id="m{ym}" aria-label="Календарь стрижек: {name}">'
            f'<h2 class="hc-t">{name}</h2>'
            '<div class="hc-g">' + ''.join(f'<span class="hc-w{" hc-we" if i > 4 else ""}">{w}</span>' for i, w in enumerate(WD)) + ''.join(cells) + '</div>'
            f'<p class="hc-info" aria-live="polite"></p>'
            f'<p class="hc-s"><b class="hc-sg">Благоприятные дни:</b> {", ".join(good) or "нет"}</p>'
            f'<p class="hc-s"><b class="hc-sb">Неблагоприятные:</b> {", ".join(bad) or "нет"}</p>'
            + (f'<p class="hc-s hc-ph">{"; ".join(ph).capitalize()}</p>' if ph else '') +
            '</section>')


grid = ''.join(cal(ym, days) for ym, days in months.items())

# сводка «лучшие дни по месяцам» для текста
def good_list(ym):
    return ', '.join(str(int(x['d'][8:])) for x in months[ym] if x['r'] == 'good')

JS_DATA = json.dumps([[x['d'], x['sign'], x['ld'], 1 if x['wax'] else 0, x['r'], ', '.join(w for w in x['why'] if not w.startswith('Луна в'))] for x in DATA], ensure_ascii=False, separators=(',', ':'))
JS_SIGN = json.dumps({k: [LOC[k], v] for k, v in SIGN_TXT.items()}, ensure_ascii=False)

tpl = open(os.path.join(P, 'elements', 'index.html'), encoding='utf-8').read()
tpl = re.sub(r'<!--meta:start-->.*?<!--meta:end-->\n?', '', tpl, flags=re.S)
tpl = re.sub(r'<script type="application/ld\+json">.*?</script>\n?', '', tpl, flags=re.S)
HEAD, rest = tpl.split('</header>', 1)
FOOT = rest[rest.index('<footer'):]

TITLE = 'Лунный календарь стрижек на 2027 год: благоприятные дни | Lunarius'
DESC = 'Лунный календарь стрижек на 2027 год и декабрь 2026: благоприятные и неблагоприятные дни для стрижки по месяцам, знак Луны и лунный день на каждый день.'
PATH = '/kalendar-strizhek'

CSS = '''<style>
.hc-today{display:flex;flex-wrap:wrap;gap:14px 28px;align-items:center;margin:28px 0 0;padding:22px 28px}
.hc-today .hc-lbl{font-family:'Oswald','Oswald Fallback',sans-serif;font-weight:500;font-size:22px;text-transform:uppercase;letter-spacing:.02em}
.hc-today p{margin:0;font-size:15.5px;flex:1 1 320px}
.hc-leg{display:flex;flex-wrap:wrap;gap:10px 22px;margin:22px 0 0;font-size:14.5px;color:#4A4262}
.hc-leg span{display:inline-flex;align-items:center;gap:8px}
.hc-leg i{display:inline-block;width:18px;height:18px;border-radius:6px}
.hc-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:22px;margin:26px 0 0}
.hc-m{padding:20px 20px 18px}
.hc-t{margin:0 0 12px!important;font-size:24px!important;text-align:center}
.hc-g{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
.hc-w{font-size:12px;font-weight:600;color:#8C84A3;text-align:center;padding:2px 0 4px;text-transform:uppercase}
.hc-we{color:#C24D6B}
.hc-d{position:relative;aspect-ratio:1;border:0;border-radius:10px;font:600 15px/1 'Manrope','Manrope Fallback',sans-serif;color:#2A2340;background:rgba(255,255,255,.6);cursor:pointer;padding:0}
.hc-d i{position:absolute;top:2px;right:4px;font-style:normal;font-size:9px;color:#5B44BD}
.hc-good{background:#D9F2E2;color:#17663A}
.hc-bad{background:#FBE1E4;color:#B4283F}
.hc-d:hover,.hc-d:focus-visible{outline:2px solid #6E56CF;outline-offset:1px}
.hc-d.hc-now{box-shadow:inset 0 0 0 2px #2A2340}
.hc-d.hc-sel{outline:2px solid #6E56CF}
.hc-info{margin:10px 0 0;font-size:14px;line-height:1.45;min-height:0}
.hc-info:empty{display:none}
.hc-s{margin:8px 0 0;font-size:14px;line-height:1.45}
.hc-sg{color:#17663A}.hc-sb{color:#B4283F}.hc-ph{color:#5E5675}
@media (max-width:1100px){.hc-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:640px){.hc-grid{grid-template-columns:1fr}.hc-today{padding:18px 20px}}
</style>'''

def head():
    h = re.sub(r'<title>.*?</title>', f'<title>{TITLE}</title>', HEAD, flags=re.S)
    h = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{DESC}">', h)
    h = re.sub(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="https://lunarius.ru{PATH}">', h)
    h = re.sub(r'<meta property="og:title" content="[^"]*">', f'<meta property="og:title" content="{TITLE}">', h)
    h = re.sub(r'<meta property="og:description" content="[^"]*">', f'<meta property="og:description" content="{DESC}">', h)
    h = re.sub(r'<meta property="og:url" content="[^"]*">', f'<meta property="og:url" content="https://lunarius.ru{PATH}">', h)
    # в шаблоне HEAD нет og:title/description/url: добавляем, если их нет
    if 'og:title' not in h:
        h = h.replace('<meta property="og:image"', f'<meta property="og:title" content="{TITLE}">\n<meta property="og:description" content="{DESC}">\n<meta property="og:url" content="https://lunarius.ru{PATH}">\n<meta property="og:image"', 1)
    return h.replace('</head>', CSS + '\n</head>', 1) + '</header>'

FAQ = [
    ('Когда лучше стричься, на растущую или убывающую Луну?',
     'Считается, что на растущую Луну волосы после стрижки отрастают быстрее, поэтому этот период выбирают те, кто отращивает волосы. На убывающую Луну стрижка дольше держит форму, этот период подходит для коротких стрижек и укрепления волос.'),
    ('Почему нельзя стричься в новолуние и полнолуние?',
     'По лунному календарю в эти дни организм перестраивается под смену фазы, и стрижка, по традиции, может ослабить волосы. Мы отмечаем эти дни как неблагоприятные, как и дни затмений.'),
    ('В каком знаке Луны лучше стричься?',
     'Благоприятными считаются Луна в Тельце, Льве, Деве, Весах и Козероге: стрижка держит форму, волосы крепнут. Луну в Раке и Рыбах для стрижки обходят стороной. Остальные знаки нейтральные.'),
    ('По какому времени составлен календарь?',
     'По московскому времени: знак Луны и лунный день взяты на 12:00 по Москве, лунные сутки считаются по восходам Луны в Москве. В других часовых поясах знак Луны в день смены может отличаться.'),
    ('Можно ли стричься в неблагоприятный день?',
     'Можно, если стрижка нужна. Лунный календарь носит рекомендательный характер: он помогает выбрать день, когда есть выбор.'),
]
faq_html = '<section id="faq" class="sec glass">' + ''.join(f'<div class="wide"><h3>{q}</h3><p>{a}</p></div>' for q, a in FAQ) + '</section>'
ld = json.dumps({'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in FAQ]}, ensure_ascii=False)

ld_bc = json.dumps({'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
    {'@type': 'ListItem', 'position': 1, 'name': 'Главная', 'item': 'https://lunarius.ru/'},
    {'@type': 'ListItem', 'position': 2, 'name': 'Лунный календарь стрижек', 'item': 'https://lunarius.ru' + PATH}]}, ensure_ascii=False)

signs_rows = ''.join(
    f'<li><b>Луна в {LOC[k]}</b> ({"благоприятно" if k in GOOD_SIGNS else ("неблагоприятно" if k in BAD_SIGNS else "нейтрально")}): {v}</li>'
    for k, v in SIGN_TXT.items())

y27 = [ym for ym in months if ym.startswith('2027')]
best = ''.join(f'<li><b>{MONTHS_PREP[int(ym[5:])-1].capitalize()}:</b> {good_list(ym)}</li>' for ym in y27)

body = f'''<main>
<p class="crumbs"><a href="/">Главная</a> · Лунный календарь стрижек</p>
<h1 class="list">Лунный календарь стрижек <span style="color:#6E56CF">на 2027 год</span></h1>
<p class="lead">Благоприятные и неблагоприятные дни для стрижки на каждый месяц 2027 года и декабрь 2026. Зеленые дни подходят для стрижки, красные лучше пропустить. Нажмите на дату, чтобы увидеть знак Луны, фазу и лунный день.</p>
<div class="hc-today glass" id="hc-today"><span class="hc-lbl">Сегодня</span><p>Календарь показывает дни с декабря 2026 по декабрь 2027.</p></div>
<div class="hc-leg"><span><i style="background:#D9F2E2"></i>благоприятный день</span><span><i style="background:#FBE1E4"></i>неблагоприятный день</span><span><i style="background:rgba(255,255,255,.9);border:1px solid #E2DCEF"></i>нейтральный день</span><span>● новолуние</span><span>○ полнолуние</span></div>
<div class="hc-grid">{grid}</div>

<h2 id="kak">Как составлен <em>календарь стрижек</em></h2>
<div class="sec glass">
<div><h3>Фаза Луны</h3><p>На растущую Луну, от новолуния до полнолуния, волосы после стрижки отрастают быстрее. На убывающую Луну стрижка дольше держит форму. Сами дни новолуния и полнолуния, а также дни затмений считаются неблагоприятными.</p></div>
<div><h3>Знак Луны</h3><p>Луна проходит знак зодиака за 2-3 дня. Для стрижки удачны Телец, Лев, Дева, Весы и Козерог, неудачны Рак и Рыбы. Знак берем на полдень по Москве.</p></div>
<div><h3>Лунный день</h3><p>Лунные сутки начинаются с восхода Луны. 9, 15, 23 и 29 лунные дни традиционно считаются неудачными для стрижки, мы отмечаем их красным.</p></div>
<div><h3>Итог дня</h3><p>Зеленый день: Луна в благоприятном знаке и нет неудачных факторов. Красный: есть хотя бы один неудачный фактор. Остальные дни нейтральные.</p></div>
</div>

<h2 id="luchshie">Лучшие дни для стрижки <em>в 2027 году</em></h2>
<div class="sec glass"><div class="wide"><ul>{best}</ul></div></div>

<h2 id="znaki">Знак Луны <em>и стрижка</em></h2>
<div class="sec glass"><div class="wide"><ul>{signs_rows}</ul></div></div>

<h2 id="voprosy">Частые <em>вопросы</em></h2>
{faq_html}
<div class="cta" style="margin-top:36px"><b>Узнайте, каким будет ваш 2027 год</b><a href="/prognoz-2027">Личный прогноз на 2027</a></div>
<p style="margin:24px 0 0;font-size:15px;color:#5E5675">Читайте также: <a href="/luna">Луна в знаках зодиака</a>, <a href="/natal">натальная карта онлайн</a>, <a href="/">совместимость по дате рождения</a>, <a href="/signs">знаки зодиака</a>.</p>
</main>
<script type="application/ld+json">{ld_bc}</script>
<script type="application/ld+json">{ld}</script>
<script>
(function(){{
var D={JS_DATA},S={JS_SIGN},M={json.dumps(MONTHS_GEN, ensure_ascii=False)},W=['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'];
var by={{}};D.forEach(function(r){{by[r[0]]=r}});
function txt(r){{var d=new Date(r[0]+'T12:00:00'),s=S[r[1]];
var v=r[4]=='good'?'Благоприятный день для стрижки':(r[4]=='bad'?'Неблагоприятный день для стрижки':'Нейтральный день');
return '<b>'+d.getDate()+' '+M[d.getMonth()]+', '+W[d.getDay()]+'.</b> '+v+(r[5]?' ('+r[5]+')':'')+'. Луна '+(r[1]=='lev'?'во ':'в ')+s[0]+', '+(r[3]?'растущая':'убывающая')+(r[5].indexOf('лунный')<0?', '+r[2]+' лунный день':'')+': '+s[1]}}
document.querySelectorAll('.hc-d').forEach(function(b){{b.addEventListener('click',function(){{
var r=by[b.dataset.d],m=b.closest('.hc-m');document.querySelectorAll('.hc-sel').forEach(function(x){{x.classList.remove('hc-sel')}});
b.classList.add('hc-sel');m.querySelector('.hc-info').innerHTML=txt(r);}})}});
var n=new Date(),k=new Date(n.getTime()+(n.getTimezoneOffset()+180)*6e4).toISOString().slice(0,10),r=by[k],t=document.getElementById('hc-today');
if(r){{var b=document.querySelector('.hc-d[data-d="'+k+'"]');if(b)b.classList.add('hc-now');
var nx=D.filter(function(x){{return x[0]>k&&x[4]=='good'}})[0],h='<span class="hc-lbl">Сегодня</span><p>'+txt(r);
if(r[4]!='good'&&nx){{var d=new Date(nx[0]+'T12:00:00');h+=' Ближайший благоприятный день: '+d.getDate()+' '+M[d.getMonth()]+'.'}}
t.innerHTML=h+'</p>';}}
}})();
</script>
'''

page = head() + body + FOOT
page = re.sub(r'(?<![а-яА-Я])([вВ]) Льве', r'\1о Льве', page)
assert 'ё' not in page and '—' not in page
for w in ['очень', 'самый', 'особенно', 'именно', 'одна из', 'настоящий', 'идеальный', 'сейчас', 'обычно']:
    assert w not in body.lower(), w
open(os.path.join(P, 'kalendar-strizhek.html'), 'w', encoding='utf-8').write(page)
cnt = {k: sum(1 for x in DATA if x['r'] == k) for k in ('good', 'mid', 'bad')}
print('kalendar-strizhek.html', len(page) // 1024, 'KB', cnt)
