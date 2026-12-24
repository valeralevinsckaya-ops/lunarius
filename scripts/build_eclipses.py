# Собирает страницу /kalendar-zatmeniy-2027 (календарь затмений 2027).
# Оформление: docs/eclipses_tpl.html (первый экран со своим фоном на всю ширину, поэтому общий CSS сайта сюда не берем,
# только шрифты, счетчик и меню). После сборки: python3 scripts/apply_nav.py
# Даты, время и градусы посчитаны astronomy-engine (SearchGlobalSolarEclipse, SearchLunarEclipse), время московское.
import os, re, json, html
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'public')
SITE = 'https://lunarius.ru'
PATH = '/kalendar-zatmeniy-2027'
TITLE = 'Календарь затмений на 2027 год: даты, время и влияние | Lunarius'
DESC = 'Солнечные и лунные затмения 2027 года: точные даты и время по Москве, знак и градус, коридоры затмений. Выберите свой знак и узнайте, какую сферу жизни заденет каждое затмение.'

E = [
    dict(d='6 февраля', wd='суббота', t='19:00', iso='2027-02-06T15:59:33Z', k='annular', ks='Кольцевое солнечное', s=10, deg='18° Водолея',
         h='Новое начало в дружбе и планах', p='Время задумать перемены и по-новому посмотреть на свои цели. Резкие решения лучше отложить на неделю.',
         vis='Видно: Южная Америка, Атлантика, Западная Африка', str='Водолей, Лев, Телец, Скорпион'),
    dict(d='21 февраля', wd='воскресенье', t='02:13', iso='2027-02-20T23:12:44Z', k='lunar', ks='Полутеневое лунное', s=5, deg='2° Девы',
         h='Итог в работе и режиме дня', p='Видно, какие дела и привычки пора отпустить. Хорошо навести порядок и заняться здоровьем.',
         vis='Луна слегка темнеет', str='Дева, Рыбы, Близнецы, Стрелец'),
    dict(d='18 июля', wd='воскресенье', t='19:03', iso='2027-07-18T16:02:55Z', k='lunar', ks='Полутеневое лунное', s=9, deg='26° Козерога',
         h='Точка в теме обязательств', p='Слабое затмение, фон мягкий. Подходит, чтобы закрыть старые долги и обещания.',
         vis='Почти незаметно глазу', str='Козерог, Рак, Овен, Весы'),
    dict(d='2 августа', wd='понедельник', t='13:07', iso='2027-08-02T10:06:35Z', k='total', ks='Полное солнечное', s=4, deg='10° Льва', main=1,
         h='Главное затмение года', p='Новый виток в любви, творчестве и умении заявить о себе. То, что начнется рядом с этой датой, задаст тон на полгода вперед.',
         vis='Видно: Испания, Северная Африка, Египет. Полная фаза до 6 минут 23 секунд', str='Лев, Водолей, Телец, Скорпион'),
    dict(d='17 августа', wd='вторник', t='10:14', iso='2027-08-17T07:13:45Z', k='lunar', ks='Полутеневое лунное', s=10, deg='24° Водолея',
         h='Завершение в общих проектах', p='Проясняется, с кем вам по пути. Часть связей и коллективных дел подходит к финалу.',
         vis='Луна слегка темнеет', str='Водолей, Лев, Телец, Скорпион'),
]
U = {'annular': 'u-ring', 'total': 'u-sun', 'lunar': 'u-moon'}
FAQ = [
    ('Сколько затмений будет в 2027 году?', 'Пять: кольцевое солнечное 6 февраля, полутеневые лунные 21 февраля, 18 июля и 17 августа, полное солнечное 2 августа.'),
    ('Когда солнечное затмение в августе 2027 года?', '2 августа 2027 года, максимум в 13:07 по московскому времени. Затмение полное, в 10 градусе Льва. Полную фазу увидят в Испании, Северной Африке и Египте, она продлится до 6 минут 23 секунд.'),
    ('Затмение действует, если его не видно в моем городе?', 'В астрологии да. Влияние связывают с положением Солнца и Луны в знаках и домах карты, а не с тем, видно ли затмение на небе.'),
    ('Что такое коридор затмений?', 'Период между двумя соседними затмениями. В 2027 году это 6-21 февраля и 18 июля - 17 августа. На эти дни не советуют назначать важные начинания.'),
    ('Как узнать, как затмение повлияет на меня?', 'Нужна натальная карта с датой, временем и городом рождения. По ней видно, в какой дом попадает каждое затмение и какие планеты оно задевает. В личном прогнозе на 2027 год это уже посчитано.'),
]

track = ''.join(f'<div class="it"{"" if r == 0 else " aria-hidden=\"true\""}><u class="{U[e["k"]]}"></u>{e["d"]} <em>{e["ks"].lower()}</em></div>' for r in range(4) for e in E)
cards = ''.join(
    f'<article class="card{" main" if e.get("main") else ""}"><div class="ico {e["k"]}"></div><div class="when"><div class="d">{e["d"]}</div><div class="t">{e["wd"]}, {e["t"]} мск</div></div>'
    f'<div class="body"><span class="tag">{e["ks"]} · {e["deg"]}</span><h3>{e["h"]}</h3><p>{e["p"]}</p><div class="meta"><span>{e["vis"]}</span><span>Сильнее всего: {e["str"]}</span></div><div class="you" data-i="{i}"></div></div></article>'
    for i, e in enumerate(E))
edata = json.dumps([{'iso': e['iso'], 's': e['s']} for e in E], separators=(',', ':'))

SCRIPT = '''<script>
var E=''' + edata + ''';
var S=['Овен','Телец','Близнецы','Рак','Лев','Дева','Весы','Скорпион','Стрелец','Козерог','Водолей','Рыбы'];
var H=['вы сами: внешность, планы, самоощущение','деньги и заработок','общение, учеба, короткие поездки','дом и семья','любовь, дети, творчество','работа и здоровье','партнер и брак','общие деньги, долги, близость','дальние поездки, учеба, взгляды','карьера и статус','друзья и большие цели','отдых, уединение, завершение старого'];
(function(){var io=new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting){x.target.classList.add('in-view');io.unobserve(x.target)}})},{threshold:.15});
  document.querySelectorAll('.card').forEach(function(c){io.observe(c)});})();
(function(){var box=document.getElementById('signs'),list=document.getElementById('list');
  S.forEach(function(n,i){var b=document.createElement('button');b.type='button';b.textContent=n;b.addEventListener('click',function(){
    [].forEach.call(box.children,function(c){c.classList.remove('on')});b.classList.add('on');list.classList.add('has-sign');
    document.querySelectorAll('.you').forEach(function(y){var e=E[+y.dataset.i],house=(e.s-i+12)%12;
      y.innerHTML='Для знака '+n+': <b>'+(house+1)+' дом</b>, '+H[house]+'.';});
    if(window.ym)ym(114224190,'reachGoal','eclipse_sign');
  });box.appendChild(b);});})();
(function(){var el=document.getElementById('cd');function w(n,a,b,c){var m=n%100,k=n%10;return n+' '+((m>10&&m<20)?c:k===1?a:(k>1&&k<5)?b:c)}
  function tick(){var now=Date.now(),nx=null;for(var i=0;i<E.length;i++){var t=Date.parse(E[i].iso);if(t>now){nx=t;break}}
    if(!nx){el.textContent='следующее в 2028 году';return}
    var s=Math.floor((nx-now)/1000),d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60);
    el.textContent=w(d,'день','дня','дней')+' '+w(h,'час','часа','часов')+' '+w(m,'минута','минуты','минут');}
  tick();setInterval(tick,30000);})();
(function(){var c=document.getElementById('sky'),x=c.getContext('2d'),st=[],W,H2,dpr=Math.min(2,devicePixelRatio||1),still=matchMedia('(prefers-reduced-motion:reduce)').matches;
  function size(){W=c.clientWidth;H2=c.clientHeight;c.width=W*dpr;c.height=H2*dpr;x.setTransform(dpr,0,0,dpr,0,0);st=[];var n=Math.round(W*H2/5000);
    for(var i=0;i<n;i++)st.push({x:Math.random()*W,y:Math.random()*H2*.8,r:Math.random()*1.2+.2,p:Math.random()*6.28,s:Math.random()*.9+.3});}
  function draw(t){x.clearRect(0,0,W,H2);for(var i=0;i<st.length;i++){var o=st[i];x.globalAlpha=(.25+.75*Math.abs(Math.sin(o.p+t*.001*o.s)))*(1-o.y/H2*.6);x.fillStyle=i%3===0?'#D9A441':'#8E79E0';x.beginPath();x.arc(o.x,o.y,o.r,0,6.28);x.fill();}
    if(!still)requestAnimationFrame(draw);}
  size();addEventListener('resize',size);requestAnimationFrame(draw);})();
</script>'''

# шапка сайта: мета, шрифты, счетчик и меню из готовой страницы
tpl = open(os.path.join(P, 'elements', 'index.html'), encoding='utf-8').read()
tpl = re.sub(r'<!--meta:start-->.*?<!--meta:end-->\n?', '', tpl, flags=re.S)
tpl = re.sub(r'<script type="application/ld\+json">.*?</script>\n?', '', tpl, flags=re.S)
head = tpl[:tpl.index('</head>')]
# из стилей оставляем шрифты, запасные шрифты и стили меню
keep = lambda m: m.group(0) if ('@font-face' in m.group(2) or 'ln-css' in m.group(1)) else ''
head = re.sub(r'<style([^>]*)>(.*?)</style>\n?', keep, head, flags=re.S)
head = re.sub(r'<meta (?:property="og:|name="twitter:)[^>]*>\n?', '', head)
head = re.sub(r'<title>.*?</title>', f'<title>{TITLE}</title>', head, flags=re.S)
head = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{DESC}">', head)
head = re.sub(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="{SITE}{PATH}">', head)
assert TITLE in head and DESC in head and PATH in head and 'metrika' in head and 'ln-css' in head
header = tpl[tpl.index('<header>'):tpl.index('</header>') + 9]
footer = re.search(r'<footer>.*?</footer>', tpl, re.S).group(0)

esc = lambda t: html.escape(t, quote=True)
t_short = TITLE.replace(' | Lunarius', '')
ld = [
    {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': 'Главная', 'item': SITE + '/'},
        {'@type': 'ListItem', 'position': 2, 'name': 'Календарь затмений 2027', 'item': SITE + PATH}]},
    {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [
        {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in FAQ]},
]
meta = '\n'.join([
    '<!--meta:start-->',
    '<meta property="og:type" content="website">', '<meta property="og:site_name" content="Lunarius">', '<meta property="og:locale" content="ru_RU">',
    f'<meta property="og:title" content="{esc(t_short)}">', f'<meta property="og:description" content="{esc(DESC)}">',
    f'<meta property="og:url" content="{SITE}{PATH}">', f'<meta property="og:image" content="{SITE}/og-image.jpg">',
    '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">', '<meta name="twitter:card" content="summary_large_image">',
] + ['<script type="application/ld+json">' + json.dumps(ld[0], ensure_ascii=False) + '</script>', '<!--meta:end-->',
   # разметка вопросов стоит вне блока meta: add_meta.py пересоздает блок и не знает про эти вопросы
   '<script type="application/ld+json">' + json.dumps(ld[1], ensure_ascii=False) + '</script>']) + '\n'

src = open(os.path.join(ROOT, 'docs', 'eclipses_tpl.html'), encoding='utf-8').read()
css, body = src.split('\n@@BODY@@\n', 1)
# вопросы в шаблоне должны совпадать с разметкой
for q, a in FAQ:
    assert q in body and a in body, q
for k, v in (('{{HEADER}}', header), ('{{TRACK}}', track), ('{{CARDS}}', cards), ('{{SCRIPT}}', SCRIPT), ('{{FOOTER}}', footer)):
    assert k in body, k
    body = body.replace(k, v)
page = head + css + '\n' + meta + '</head>\n<body>\n' + body + '</body>\n</html>\n'
assert 'ё' not in page and '—' not in page and '→' not in page and '{{' not in page
low = re.sub(r'<(script|style)[^>]*>.*?</\1>', ' ', body, flags=re.S).lower()
for w in ['очень', 'самый', 'особенно', 'именно', 'одна из', 'настоящий', 'идеальный', 'сейчас', 'обычно']:
    assert w not in low, w
open(os.path.join(P, PATH[1:] + '.html'), 'w', encoding='utf-8').write(page)
print(PATH[1:] + '.html', len(page) // 1024, 'KB')
