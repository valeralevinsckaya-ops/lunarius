# Собирает страницы платных продуктов: совместимость пары, расшифровка натальной карты,
# подбор удачной даты, гороскоп на месяц (подписка и 12 месяцев).
# Шаблон, стили и пиксель берем из build_prognoz.py (без его сборки). После сборки: python3 scripts/apply_nav.py
import os, re, json
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(ROOT, 'scripts', 'build_prognoz.py'), encoding='utf-8').read()
ns = {'__file__': os.path.join(ROOT, 'scripts', 'build_prognoz.py')}
exec(src.split('BENEFITS = [')[0], ns)
page, CSS, SELLER, INN, MOSCOW = ns['page'], ns['CSS'], ns['SELLER'], ns['INN'], ns['MOSCOW']

EXTRA_CSS = (
    '.of fieldset{border:0;padding:0;margin:0 0 6px}.of legend{font-family:Oswald,sans-serif;font-size:20px;font-weight:500;text-transform:uppercase;color:#5B44BD;margin:8px 0 2px}'
    '.of select{width:100%;height:48px;border:1.5px solid rgba(110,86,207,.25);border-radius:14px;padding:0 12px;font:inherit;font-size:16px;color:#2A2340;background:#fff}'
    '.plans{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:4px 0 6px}.plans label{margin:0;display:block;padding:14px 14px 12px;border:1.5px solid rgba(110,86,207,.25);border-radius:16px;background:#fff;cursor:pointer;font-weight:400;color:#2A2340}'
    '.plans input{accent-color:#6E56CF;margin:0 6px 0 0}.plans b{font-family:Oswald,sans-serif;font-size:26px;color:#5B44BD;display:block;margin:4px 0 2px}.plans small{font-size:12.5px;color:#6B6380}'
    '.plans label:has(input:checked){border-color:#6E56CF;box-shadow:0 0 0 2px rgba(110,86,207,.2)}'
    '.others{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin:8px 0 0}.others a{display:block;padding:20px 22px;text-decoration:none;color:inherit}.others b{display:block;font-size:17px;margin:0 0 4px}.others span{font-size:14px;color:#5E5675}'
    '.pz{align-items:stretch}.pz .inc{display:flex;flex-direction:column}.pz .inc .price{margin-top:auto;padding-top:10px}'
    '.pv{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:6px 0 8px}.pv img{display:block;width:100%;height:auto;aspect-ratio:595/842;border-radius:12px;box-shadow:0 12px 30px rgba(62,44,143,.16);background:#fff}'
    '.pvc{font-size:13px;color:#6B6380;margin:0 0 16px}'
    '.evs{margin:4px 0 14px}.evs b{display:block;font-size:14px;margin:0 0 8px}.evs span{display:inline-block;padding:6px 12px;border-radius:999px;background:#F3ECFF;color:#5B44BD;font-size:13px;font-weight:600;margin:0 6px 6px 0}'
    '.per{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:4px 0 8px}.per label{margin:0;display:flex;align-items:center;justify-content:center;min-height:44px;border:1.5px solid rgba(110,86,207,.25);border-radius:999px;background:#fff;cursor:pointer;font-weight:600;color:#2A2340}'
    '.per input{position:absolute;opacity:0;pointer-events:none}.per label:has(input:checked){background:#6E56CF;border-color:#6E56CF;color:#fff}'
    '@media (max-width:640px){.plans,.others{grid-template-columns:1fr}}'
)

CONSENTS = '''<label class="ck"><input type="checkbox" id="ok1"><span>Я принимаю условия <a href="/oferta" target="_blank">публичной оферты</a></span></label>
<label class="ck"><input type="checkbox" id="ok2"><span>Я соглашаюсь с <a href="/privacy#policy" target="_blank">Политикой конфиденциальности</a> и даю <a href="/privacy#consent" target="_blank">согласие на обработку персональных данных</a></span></label>
<label class="ck"><input type="checkbox" id="ok3"><span>Хочу получать на почту новости, полезные материалы и предложения Lunarius и даю <a href="/privacy#marketing" target="_blank">согласие на получение рассылок</a> (по желанию, отписаться можно в любой момент)</span></label>'''


def person_fields(p, legend=None, name_label='Имя <span style="font-weight:400">(будет в PDF, можно не указывать)</span>'):
    return ((f'<fieldset><legend>{legend}</legend>' if legend else '<fieldset>') +
            f'<label for="{p}nm">{name_label}</label><input type="text" id="{p}nm" maxlength="40">'
            f'<div class="two"><div><label for="{p}dt">Дата рождения</label><input type="date" id="{p}dt" min="1900-01-01" max="2026-12-31"></div>'
            f'<div><label for="{p}tm">Время рождения</label><input type="time" id="{p}tm"></div></div>'
            f'<label class="tu"><input type="checkbox" id="{p}tu"> Не знаю точного времени</label>'
            f'<label for="{p}ct">Город рождения</label><input type="text" id="{p}ct" list="{p}cl" autocomplete="off" placeholder="Начните вводить город"><datalist id="{p}cl"></datalist>'
            '</fieldset>')


# общий скрипт формы: подсказки городов, проверка, заказ
JS = '''<script>
(function () {
  var $ = function (i) { return document.getElementById(i); };
  var CFG = %s;
  var ids = {}; ids['москва'] = %d;
  CFG.people.forEach(function (p) {
    var t;
    $(p + 'ct').addEventListener('input', function (e) {
      var q = e.target.value.trim(); clearTimeout(t); if (q.length < 2) return;
      t = setTimeout(function () {
        fetch('/api/cities?q=' + encodeURIComponent(q)).then(function (r) { return r.json(); }).then(function (list) {
          var dl = $(p + 'cl'); dl.innerHTML = '';
          list.forEach(function (c) { ids[c.label.toLowerCase()] = c.id; if (ids[c.name.toLowerCase()] == null) ids[c.name.toLowerCase()] = c.id; var o = document.createElement('option'); o.value = c.label; dl.appendChild(o); });
        }).catch(function () {});
      }, 200);
    });
    $(p + 'tu').addEventListener('change', function () { $(p + 'tm').disabled = this.checked; if (this.checked) $(p + 'tm').value = ''; });
  });
  // если человек уже считал совместимость на главной, подставляем даты, время и города
  try {
    var sv = JSON.parse(sessionStorage.getItem('lnPair') || 'null');
    if (sv) [['a', sv.a], ['b', sv.b]].forEach(function (x) {
      var p = x[0], v = x[1]; if (!v || !$(p + 'dt') || CFG.people.indexOf(p) < 0 || $(p + 'dt').value) return;
      $(p + 'dt').value = v.date || '';
      if (v.tu || !v.time) { $(p + 'tu').checked = !!v.tu; $(p + 'tm').disabled = !!v.tu; } else $(p + 'tm').value = v.time;
      if (v.city && v.cityId != null) { $(p + 'ct').value = v.city; ids[v.city.trim().toLowerCase()] = v.cityId; }
    });
  } catch (er) {}
  var goal = function (g) { try { if (window.ym) ym(114224190, 'reachGoal', g); } catch (er) {} try { (window._tmr = window._tmr || []).push({ type: 'reachGoal', id: 3830857, goal: g }); } catch (er) {} };
  var started = false;
  $('of').addEventListener('focusin', function () { if (!started) { started = true; goal(CFG.goal + '_form_start'); } });
  [].forEach.call(document.querySelectorAll('a[href="#order"]'), function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); goal(CFG.goal + '_cta'); $('of').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  });
  var plan = function () { var r = document.querySelector('input[name=plan]:checked'); return r ? r.value : CFG.product; };
  [].forEach.call(document.querySelectorAll('input[name=plan]'), function (r) { r.addEventListener('change', function () {
    $('go').textContent = r.getAttribute('data-btn'); var ar = $('okr'); if (ar) ar.parentNode.hidden = plan() !== 'sub';
  }); });
  if ($('from')) { var d0 = new Date(Date.now() + 864e5); $('from').value = d0.toISOString().slice(0, 10); $('from').min = new Date().toISOString().slice(0, 10); }
  function person(p, who) {
    var d = $(p + 'dt').value, tm = $(p + 'tu').checked ? '' : $(p + 'tm').value, city = ids[$(p + 'ct').value.trim().toLowerCase()];
    if (!d) throw new Error(who + 'укажите дату рождения');
    if (!tm && !$(p + 'tu').checked) throw new Error(who + 'укажите время рождения или отметьте «Не знаю точного времени»');
    if (city == null) throw new Error(who + 'выберите город рождения из подсказок');
    return { name: $(p + 'nm').value.trim(), date: d, time: tm || null, cityId: city };
  }
  $('of').addEventListener('submit', function (e) {
    e.preventDefault(); $('err').textContent = '';
    var body = { consent: true, offer: true, marketing: $('ok3').checked, product: plan() };
    try {
      body.person = person(CFG.people[0], CFG.people.length > 1 ? 'Ваши данные: ' : '');
      if (CFG.people.length > 1) body.person2 = person(CFG.people[1], 'Партнер: ');
      if (CFG.names) { if (!body.person.name) throw new Error('Укажите ваше имя: оно будет в отчете'); if (!body.person2.name) throw new Error('Укажите имя партнера: оно будет в отчете'); }
      if ($('ev')) { body.ev = $('ev').value; if (!body.ev) throw new Error('Выберите событие'); body.from = $('from').value; var pr = document.querySelector('input[name=per]:checked'); body.months = pr ? +pr.value : 3; if (!body.from) throw new Error('Укажите, с какой даты подбирать'); }
      body.email = $('em').value.trim();
      if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(body.email)) throw new Error('Проверьте адрес почты');
      if (!$('ok1').checked || !$('ok2').checked) throw new Error('Отметьте согласие с офертой и на обработку данных');
      if (body.product === 'sub' && !$('okr').checked) throw new Error('Отметьте согласие на ежемесячное списание');
    } catch (er) { $('err').textContent = er.message; return; }
    $('go').disabled = true; goal(CFG.goal + '_order');
    fetch('/api/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Ошибка, попробуйте еще раз'); return j; }); })
      .then(function (j) { location.href = j.url; })
      .catch(function (er) { $('err').textContent = er.message; $('go').disabled = false; });
  });
})();
</script>'''

OTHERS = {
    'sovmestimost-pary': ('Совместимость пары, 590 ₽', 'Разбор отношений по двум натальным картам'),
    'rasshifrovka-natalnoy-karty': ('Расшифровка натальной карты, 790 ₽', 'Характер, любовь, деньги и призвание'),
    'podbor-daty': ('Подбор удачной даты, 490 ₽', 'Свадьба, переезд, договор или запуск'),
    'goroskop-na-mesyac': ('Гороскоп на месяц, от 166 ₽', 'Подписка: личный прогноз каждый месяц'),
    'prognoz-2027': ('Прогноз на 2027 год, 490 ₽', 'Лучшие месяцы для любви, работы и денег'),
}

# страницы, открытые на сайте; остальные не собираются, пока Robokassa/владелица не разрешит
LIVE = {'sovmestimost-pary', 'prognoz-2027', 'podbor-daty', 'rasshifrovka-natalnoy-karty'}

# дополнительный блок под превью (по странице)
EVENTS_LIST = ['Свадьба', 'Свидание или важный разговор', 'Переезд', 'Ремонт и новоселье', 'Подписание договора', 'Собеседование и переговоры', 'Новая работа', 'Запуск дела', 'Крупная покупка', 'Учеба и экзамены', 'Поездка или отпуск']
EXTRA_BLOCK = {'podbor-daty': '<div class="evs"><b>Для каких событий</b>' + ''.join(f'<span>{e}</span>' for e in EVENTS_LIST) + '</div>'}


def build(slug, crumb, h1, h1em, lead, chips, price_line, benefits, form_inner, btn, trust, faq, how, title, desc, cfg, cta_text):
    others = ''.join(f'<a class="glass" href="/{s}"><b>{t}</b><span>{d}</span></a>' for s, (t, d) in OTHERS.items() if s != slug and s in LIVE)
    form = (f'<form class="of glass" id="of" novalidate><h2 id="order">Заказать</h2>{form_inner}'
            f'<label for="em">Почта для PDF</label><input type="email" id="em" autocomplete="email" placeholder="name@example.ru">'
            f'{CONSENTS}<button type="submit" id="go">{btn}</button><p class="err" id="err" role="alert"></p>'
            '<ul class="trust">' + ''.join(f'<li>{x}</li>' for x in trust) + '</ul></form>')
    body = (
        f'<main>\n<p class="crumbs"><a href="/">Главная</a> · {crumb}</p>'
        f'<h1 class="list">{h1} <em style="font-style:normal;color:#6E56CF">{h1em}</em></h1>'
        f'<p class="lead">{lead}</p>'
        f'<div class="hero-cta" id="hc"><a class="btn-buy" href="#order">{cta_text}</a>'
        '<div class="chips">' + ''.join(f'<span>{c}</span>' for c in chips) + '</div></div>'
        '<div class="pz"><div class="inc glass"><h2 style="margin:0 0 16px;font-size:28px">Что вы получите</h2><ul class="ben">'
        + ''.join(f'<li>{x}</li>' for x in benefits) +
        f'</ul><div class="pv">' + ''.join(f'<img src="/img/produkty/{slug}-{n}.webp" alt="Пример PDF, страница {n}" width="397" height="561" loading="lazy">' for n in PV[slug]) + '</div>'
        '<p class="pvc">Пример PDF для вымышленной Анны. В вашем файле будут ваши данные и расчеты.</p>' + EXTRA_BLOCK.get(slug, '') +
        f'<div class="price">{price_line}</div></div>' + form + '</div>'
        '<h2>Как это <em>работает</em></h2><div class="sec glass">'
        + ''.join(f'<div><h3>{i + 1}. {a}</h3><p>{b}</p></div>' for i, (a, b) in enumerate(how)) + '</div>'
        '<h2>Частые <em>вопросы</em></h2><section id="faq" class="sec glass">'
        + ''.join(f'<div class="wide"><h3>{q}</h3><p>{a}</p></div>' for q, a in faq) + '</section>'
        '<h2>Другие <em>прогнозы</em></h2><div class="others">' + others + '</div>'
        f'<p class="seller">Исполнитель: {SELLER}, плательщик налога на профессиональный доход (самозанятая), ИНН {INN}. Почта: <a href="mailto:info@lunarius.ru">info@lunarius.ru</a>. Услуга оказывается по <a href="/oferta">публичной оферте</a>. Материал носит развлекательный и информационный характер.</p>'
        f'<div class="sticky" id="sticky"><a class="btn-buy" href="#order">{cta_text}</a></div>'
        + (JS % (json.dumps(cfg, ensure_ascii=False), MOSCOW)) + '</main>'
    )
    ld = {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': re.sub('<[^>]+>', '', a)}} for q, a in faq]}
    body = body.replace('</main>', f'</main><script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>', 1)
    for w in ['очень', 'самый', 'особенно', 'именно', 'одна из', 'настоящий', 'идеальный', 'сейчас', 'обычно', 'ё', '—']:
        assert w not in re.sub('<[^>]+>', ' ', body).lower(), (slug, w)
    if slug not in LIVE:
        return
    page(f'{slug}.html', title, desc, '/' + slug, body, CSS + EXTRA_CSS)


PV = {'sovmestimost-pary': (1, 3), 'rasshifrovka-natalnoy-karty': (1, 2), 'podbor-daty': (1, 2), 'goroskop-na-mesyac': (1, 2)}
TRUST = ['Разовая оплата, без подписок', 'PDF через 1-2 минуты на странице и копия на почту', 'Вернем деньги, если PDF не придет за сутки', 'Оплата картой или СБП через Robokassa, чек от самозанятой']
REFUND = ('Можно ли вернуть деньги?', 'Если PDF не стал доступен в течение суток, вернем деньги полностью. Если в данных была ошибка, один раз бесплатно пересчитаем в течение 7 дней. Подробно в <a href="/oferta">оферте</a>.')
NOTIME = ('Что делать, если неизвестно время рождения?', 'Расчет все равно будет: планеты считаются по дате. Без времени не будет Асцендента и домов гороскопа, а положение Луны будет приблизительным. Время рождения можно найти в свидетельстве о рождении.')

# 1. Совместимость пары
build('sovmestimost-pary', 'Совместимость пары', 'Совместимость пары', 'по натальным картам',
      'Подробный разбор ваших отношений по датам рождения обоих партнеров: что вас притягивает, где будут споры и как их решать. Расчет по двум натальным картам, а не по знакам зодиака.',
      ['PDF через 2 минуты', 'около 10 страниц', 'Можно подарить'],
      '<b>590 ₽</b><span>PDF, около 10 страниц, сразу после оплаты</span>',
      ['<b>Итог по спидометру совместимости</b> для каждого из вас и общая тенденция пары',
       '<b>Любовь и притяжение:</b> что вас тянет друг к другу и как сохранить искру',
       '<b>Быт и совместная жизнь:</b> деньги, планы, отдых и общие ценности',
       '<b>Конфликты и как их решать:</b> главные зоны напряжения и что с ними делать',
       '<b>Шесть сфер отношений</b> с оценкой: притяжение, эмоции, общение, ценности, устойчивость, рост вместе',
       '<b>Знаки Солнца, Луны, Венеры и Марса</b> у обоих и как они сочетаются',
       '<b>Главные связи между картами</b> с подробным описанием каждой',
       '<b>Планеты партнера в ваших домах</b> и ваши в его (если известно время рождения)',
       '<b>Советы паре</b> по вашим картам'],
      person_fields('a', 'Вы', 'Ваше имя <span style="font-weight:400">(будет в отчете)</span>') + person_fields('b', 'Партнер', 'Имя партнера <span style="font-weight:400">(будет в отчете)</span>'),
      'Оплатить 590 ₽', TRUST,
      [('Чем платный разбор отличается от бесплатного спидометра?', 'Спидометр на главной показывает оценку и главные связи. В PDF подробный текстовый разбор пары по разделам: любовь, быт, конфликты и советы, плюс все связи между картами, сферы отношений и планеты в домах. Файл удобно сохранить и перечитать.'),
       ('Нужно ли согласие партнера?', 'Указывая данные рождения другого человека, вы подтверждаете, что он согласен на их обработку. Можно оформить разбор вместе или в подарок паре.'),
       NOTIME, REFUND],
      [('Данные обоих', 'Укажите даты, время и города рождения: свои и партнера.'), ('Две карты', 'Программа строит обе натальные карты и находит все аспекты между планетами.'),
       ('Разбор', 'По расчетам собирается понятный текст: что поддерживает пару и где нужна работа.'), ('PDF', 'Файл можно скачать сразу после оплаты, копия придет на почту.')],
      'Совместимость пары по натальным картам: подробный разбор в PDF | Lunarius',
      'Подробная совместимость пары по датам рождения: любовь, быт, конфликты и советы по двум натальным картам. PDF через 2 минуты, 590 рублей.',
      {'product': 'pair', 'names': True, 'people': ['a', 'b'], 'goal': 'pair'}, 'Получить разбор за 590 ₽')

# 2. Расшифровка натальной карты
build('rasshifrovka-natalnoy-karty', 'Расшифровка натальной карты', 'Полная расшифровка', 'натальной карты',
      'Личный разбор вашей натальной карты в PDF: характер, любовь, деньги, призвание, дом и семья. С конкретными советами по каждой сфере, а не только описанием планет.',
      ['PDF через 2 минуты', 'около 12 страниц', 'Можно подарить'],
      '<b>790 ₽</b><span>PDF, около 12 страниц, сразу после оплаты</span>',
      ['<b>Колесо вашей карты</b> и таблицы: планеты, дома, аспекты',
       '<b>Карта в цифрах:</b> стихии, сильная планета, скопления планет и что они дают',
       '<b>Главное о вас:</b> характер, сильные стороны и над чем работать',
       '<b>Любовь:</b> какой партнер вам подходит и что вам нужно в паре',
       '<b>Деньги:</b> ваш денежный стиль и где ваша удача',
       '<b>Призвание:</b> профессии и роли, которые вам подходят',
       '<b>Дом, семья и жизненная задача</b>',
       '<b>Советы «Что делать»</b> в каждой сфере и главное в 2027 году'],
      person_fields('a'), 'Оплатить 790 ₽', TRUST,
      [('Чем это отличается от бесплатной натальной карты на сайте?', 'Бесплатная карта показывает положения планет и короткие описания. В PDF личный связный разбор по разделам: характер, любовь, деньги, призвание, сильные стороны и задачи, плюс полные описания каждой планеты, дома и аспекта.'),
       ('Можно подарить?', 'Да. Укажите данные рождения того, кому дарите, и его имя для обложки. PDF придет на вашу почту.'), NOTIME, REFUND],
      [('Данные рождения', 'Дата, время и город рождения.'), ('Натальная карта', 'Программа рассчитывает положения планет, домов и аспектов на момент рождения.'),
       ('Разбор', 'По карте собирается личный текст: характер, любовь, деньги, призвание.'), ('PDF', 'Файл можно скачать сразу после оплаты, копия придет на почту.')],
      'Расшифровка натальной карты: полный разбор в PDF | Lunarius',
      'Полная расшифровка натальной карты по дате рождения: характер, любовь, деньги и призвание, планеты в знаках и домах, аспекты. PDF через 2 минуты, 790 рублей.',
      {'product': 'natal', 'people': ['a'], 'goal': 'natal'}, 'Получить разбор за 790 ₽')

# 3. Подбор удачной даты
EV_OPTS = ''.join(f'<option value="{k}">{v}</option>' for k, v in [('', 'Выберите событие'), ('wedding', 'Свадьба'), ('romance', 'Свидание или важный разговор'), ('move', 'Переезд'), ('renovation', 'Ремонт и новоселье'), ('contract', 'Подписание договора'), ('interview', 'Собеседование и переговоры'), ('job', 'Новая работа'), ('launch', 'Запуск проекта или начало дела'), ('purchase', 'Крупная покупка'), ('study', 'Учеба и экзамены'), ('trip', 'Поездка или отпуск')])
build('podbor-daty', 'Подбор удачной даты', 'Подбор удачной даты', 'по натальной карте',
      'Пять лучших дат для свадьбы, свидания, переезда, ремонта, договора, собеседования, экзамена или крупной покупки на 1, 3 или 6 месяцев. Расчет по вашей натальной карте и небу на каждый день.',
      ['PDF через 2 минуты', 'период 1, 3 или 6 месяцев', '5 лучших дат'],
      '<b>490 ₽</b><span>PDF с датами и календарем периода, сразу после оплаты</span>',
      ['<b>5 лучших дат</b> для вашего события с пояснением, что их поддерживает',
       '<b>Даты, которых лучше избегать:</b> новолуния, полнолуния, затмения, ретроградные планеты',
       '<b>Календарь периода:</b> каждый день выбранного срока с хорошими и сложными днями',
       '<b>Личный расчет:</b> учитываем аспекты планет к вашей натальной карте',
       '<b>Объяснение,</b> как выбирались даты'],
      person_fields('a') + f'<label for="ev">Событие</label><select id="ev">{EV_OPTS}</select><label for="from">С какой даты подбирать</label><input type="date" id="from">'
      '<label>На какой срок</label><div class="per"><label><input type="radio" name="per" value="1">1 месяц</label><label><input type="radio" name="per" value="3" checked>3 месяца</label><label><input type="radio" name="per" value="6">6 месяцев</label></div>',
      'Оплатить 490 ₽', TRUST,
      [('На какой срок подбираются даты?', 'На 1, 3 или 6 месяцев на выбор, начиная с даты, которую вы укажете. Можно начать с завтрашнего дня или с даты в будущем, но не дальше года. Если в коротком сроке хороших дней меньше пяти, отчет покажет ближайшие хорошие даты после него.'),
       ('Можно подобрать дату для свадьбы пары?', 'Даты подбираются по карте одного человека. Для свадьбы укажите данные невесты или жениха, по желанию закажите подбор для обоих и выберите совпадающие дни.'),
       ('Что если удобная дата попала в сложные дни?', 'Календарь подсказывает, а не запрещает. Если дата уже выбрана, отнеситесь к делу внимательнее: проверьте документы и не спешите с решениями.'), NOTIME, REFUND],
      [('Данные и событие', 'Укажите данные рождения, событие, дату начала и срок: 1, 3 или 6 месяцев.'), ('Расчет каждого дня', 'Программа проверяет Луну, ретроградные планеты, затмения и аспекты к вашей карте на каждый день срока.'),
       ('Лучшие даты', 'Выбираем 5 дней без сильных помех, с наибольшей поддержкой для вашего события.'), ('PDF', 'Файл можно скачать сразу после оплаты, копия придет на почту.')],
      'Подбор удачной даты по натальной карте: свадьба, переезд, договор | Lunarius',
      'Подбор благоприятной даты по натальной карте: свадьба, переезд, договор, новая работа, покупка. 5 лучших дат на 1, 3 или 6 месяцев, PDF за 490 рублей.',
      {'product': 'date', 'people': ['a'], 'goal': 'date'}, 'Подобрать дату за 490 ₽')

# 4. Гороскоп на месяц: подписка и 12 месяцев
# пока Robokassa не подтвердила подписку и нет хранилища подписчиков, оформление закрыто
SUB_OPEN = False
PLANS = ('<div class="plans">'
         '<label><input type="radio" name="plan" value="sub" checked data-btn="Оформить подписку за 290 ₽">Каждый месяц<b>290 ₽</b><small>в месяц, списание раз в месяц, отменить можно в любой момент</small></label>'
         '<label><input type="radio" name="plan" value="year12" data-btn="Оплатить 1 990 ₽">12 месяцев<b>1 990 ₽</b><small>разовый платеж, 166 ₽ за месяц</small></label></div>')
AUTOPAY = '<label class="ck"><input type="checkbox" id="okr"><span>Даю согласие на ежемесячное автоматическое списание 290 ₽ за гороскоп на следующий месяц до отмены подписки. Отменить можно в любой момент по ссылке в письме или написав на info@lunarius.ru (<a href="/oferta#podpiska" target="_blank">условия подписки</a>)</span></label>'
build('goroskop-na-mesyac', 'Гороскоп на месяц', 'Личный гороскоп на месяц', 'по натальной карте',
      'Каждый месяц на почту: календарь удачных и сложных дней, прогноз по неделям, лучшие дни для любви, работы и денег. Составлен по вашей натальной карте, а не по знаку зодиака.',
      ['PDF каждый месяц', 'около 5 страниц', 'отмена в любой момент'],
      '<b>290 ₽</b><span>в месяц или 1 990 ₽ за 12 месяцев</span>',
      ['<b>Ваш месяц на одном листе:</b> календарь с удачными и сложными днями',
       '<b>Неделя за неделей:</b> чего ждать и на что направить силы',
       '<b>Лучшие дни</b> для любви и свиданий, работы и переговоров, денег и покупок',
       '<b>Ключевые даты месяца:</b> аспекты планет к вашей карте, новолуние и полнолуние',
       '<b>Любовь, работа и деньги, энергия</b> и совет месяца',
       '<b>Первый гороскоп сразу после оплаты</b>, следующие приходят на почту в конце каждого месяца'],
      PLANS + person_fields('a') + AUTOPAY + ('' if SUB_OPEN else '<p class="note" style="font-weight:700;color:#5B44BD">Оформление откроется в ближайшие дни.</p>'), 'Оформить подписку за 290 ₽' if SUB_OPEN else 'Скоро',
      ['Первый PDF через 1-2 минуты, копия на почту', 'Следующие гороскопы приходят в конце каждого месяца', 'Отмена подписки в любой момент', 'Оплата картой через Robokassa, чек от самозанятой'],
      [('Как работает подписка?', 'После оплаты вы сразу получаете гороскоп на ближайший месяц: до 20 числа на текущий, позже на следующий. Дальше раз в месяц с карты списывается 290 ₽, и в конце месяца на почту приходит гороскоп на следующий месяц.'),
       ('Как отменить подписку?', 'По ссылке «Отменить подписку» в любом письме с гороскопом или написав на info@lunarius.ru. После отмены списаний больше не будет, уже оплаченный месяц придет.'),
       ('Чем отличается вариант на 12 месяцев?', 'Это разовый платеж 1 990 ₽ без автосписаний. Вы получаете гороскоп на ближайший месяц сразу и еще 11 гороскопов на почту в конце каждого месяца. Выходит 166 ₽ за месяц.'),
       NOTIME, ('Можно ли вернуть деньги?', 'Если гороскоп не пришел в течение суток после оплаты или списания, вернем деньги за этот месяц. Подробно в <a href="/oferta">оферте</a>.')],
      [('Данные рождения', 'Дата, время и город рождения.'), ('Расчет месяца', 'Программа проверяет каждый день месяца: аспекты планет к вашей карте, фазы Луны, ретроградные планеты.'),
       ('Гороскоп', 'По расчетам собирается текст по неделям и календарь удачных дней.'), ('Каждый месяц', 'Первый PDF сразу, следующие приходят на почту в конце месяца.')],
      'Личный гороскоп на месяц по натальной карте: подписка | Lunarius',
      'Личный гороскоп на каждый месяц по дате рождения: календарь удачных дней, прогноз по неделям, лучшие дни для любви, работы и денег. 290 рублей в месяц.',
      {'product': 'sub', 'people': ['a'], 'goal': 'month'}, 'Оформить за 290 ₽')
if not SUB_OPEN and 'goroskop-na-mesyac' in LIVE:
    f = os.path.join(ROOT, 'public', 'goroskop-na-mesyac.html')
    h = open(f, encoding='utf-8').read().replace('<button type="submit" id="go">Скоро</button>', '<button type="submit" id="go" disabled>Скоро</button>')
    open(f, 'w', encoding='utf-8').write(h)
print('products ok')
