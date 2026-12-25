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
    '.others{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;margin:8px 0 0}'
    '.others a{position:relative;display:flex;gap:22px;align-items:stretch;padding:0;overflow:hidden;text-decoration:none;color:inherit;border-radius:28px;transition:transform .2s,box-shadow .2s}'
    '.others a:hover{transform:translateY(-3px);box-shadow:0 18px 40px rgba(110,86,207,.18)}'
    '.others .ov{flex:0 0 150px;display:flex;align-items:center;justify-content:center;background:linear-gradient(150deg,#6E56CF,#9A6BF0 60%,#F2768A);padding:18px 0}'
    '.others .ov img{width:92px;height:auto;border-radius:6px;box-shadow:0 10px 24px rgba(30,20,60,.35);transform:rotate(-5deg);transition:transform .25s}'
    '.others a:hover .ov img{transform:rotate(0) scale(1.05)}'
    '.others .ot{flex:1;min-width:0;display:flex;flex-direction:column;padding:22px 24px 22px 0}'
    '.others .tg{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#6E56CF;margin:0 0 8px}'
    '.others b{display:block;font-family:Oswald,"Oswald Fallback",sans-serif;font-weight:500;font-size:22px;line-height:1.15;text-transform:uppercase;margin:0 0 8px;color:#2A2340}'
    '.others span{font-size:15px;line-height:1.5;color:#5E5675;margin:0 0 16px}'
    '.others .op{margin-top:auto;display:flex;align-items:center;justify-content:space-between;gap:12px}'
    '.others .pr{font-size:20px;font-weight:800;color:#2A2340}'
    '.others .go{display:inline-flex;align-items:center;min-height:40px;padding:0 18px;border-radius:999px;background:#2A2340;color:#fff;font-size:14px;font-weight:700}'
    '.others a:hover .go{background:#6E56CF}'
    '@media (max-width:640px){.others .ov{flex-basis:108px}.others .ov img{width:70px}.others .ot{padding:18px 18px 18px 0}.others b{font-size:19px}}'
    '.pz{align-items:stretch}.pz .inc{display:flex;flex-direction:column}.pz .inc .price{margin-top:auto;padding-top:10px}'
    '.pv{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:6px 0 8px}.pv img{display:block;width:100%;height:auto;aspect-ratio:595/842;border-radius:12px;box-shadow:0 12px 30px rgba(62,44,143,.16);background:#fff}'
    '.pvc{font-size:13px;color:#6B6380;margin:0 0 16px}'
    '.evs{margin:4px 0 14px}.evs b{display:block;font-size:14px;margin:0 0 8px}.evs span{display:inline-block;padding:6px 12px;border-radius:999px;background:#F3ECFF;color:#5B44BD;font-size:13px;font-weight:600;margin:0 6px 6px 0}'
    '.per{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:4px 0 8px}.per label{margin:0;display:flex;align-items:center;justify-content:center;min-height:44px;border:1.5px solid rgba(110,86,207,.25);border-radius:999px;background:#fff;cursor:pointer;font-weight:600;color:#2A2340}'
    '.per input{position:absolute;opacity:0;pointer-events:none}.per label:has(input:checked){background:#6E56CF;border-color:#6E56CF;color:#fff}'
    '@media (max-width:640px){.plans,.others{grid-template-columns:1fr}}'
)

CONSENTS = '''<label class="ck"><input type="checkbox" id="ok2" checked><span>Я соглашаюсь с <a href="/privacy#policy" target="_blank">Политикой конфиденциальности</a> и даю <a href="/privacy#consent" target="_blank">согласие на обработку персональных данных</a></span></label>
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
  if ($('ym')) {
    var MN = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
    var nd = new Date(Date.now() + 3 * 3600000), y0 = nd.getUTCFullYear(), m0 = nd.getUTCMonth();
    for (var i = 0; i < 12; i++) { var yy = y0 + Math.floor((m0 + i) / 12), mm = (m0 + i) %% 12; var o = document.createElement('option'); o.value = yy + '-' + (mm < 9 ? '0' : '') + (mm + 1); o.textContent = MN[mm].charAt(0).toUpperCase() + MN[mm].slice(1) + ' ' + yy; $('ym').appendChild(o); }
    if (nd.getUTCDate() > 20) $('ym').selectedIndex = 1;
  }
  var goal = function (g) { try { if (window.ym) ym(114224190, 'reachGoal', g); } catch (er) {} try { (window._tmr = window._tmr || []).push({ type: 'reachGoal', id: 3830857, goal: g }); } catch (er) {} };
  var started = false;
  $('of').addEventListener('focusin', function () { if (!started) { started = true; goal(CFG.goal + '_form_start'); } });
  [].forEach.call(document.querySelectorAll('a[href="#order"]'), function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); if (a.hasAttribute('data-bundle')) { setBundle(true); goal('prognoz_bundle'); } else goal(CFG.goal + '_cta'); $('of').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  });
  var bundle = false;
  function setBundle(on) { var b = $('bx'); if (!b) return; bundle = on; b.checked = on; $('bxl').classList.toggle('on', on); $('go').textContent = 'Оплатить ' + (on ? b.getAttribute('data-b') : b.getAttribute('data-p')) + ' ₽'; }
  if ($('bx')) { $('bx').addEventListener('change', function () { setBundle(this.checked); if (this.checked) goal('prognoz_bundle'); }); if (/[?&]nabor=1(&|$)/.test(location.search) || location.hash === '#nabor') setBundle(true); }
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
      if ($('ym')) { body.ym = $('ym').value; if (!body.ym) throw new Error('Выберите месяц'); }
      if ($('ev')) { body.ev = $('ev').value; if (!body.ev) throw new Error('Выберите событие'); body.from = $('from').value; var pr = document.querySelector('input[name=per]:checked'); body.months = pr ? +pr.value : 3; if (!body.from) throw new Error('Укажите, с какой даты подбирать'); }
      body.email = $('em').value.trim();
      if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(body.email)) throw new Error('Проверьте адрес почты');
      if (!$('ok2').checked) throw new Error('Отметьте согласие на обработку персональных данных');
      if (body.product === 'sub' && !$('okr').checked) throw new Error('Отметьте согласие на ежемесячное списание');
    } catch (er) { $('err').textContent = er.message; return; }
    if (bundle) { body.product = 'prognoz'; body.bundle = true; }
    $('go').disabled = true; goal(CFG.goal + '_order');
    fetch('/api/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Ошибка, попробуйте еще раз'); return j; }); })
      .then(function (j) { location.href = j.url; })
      .catch(function (er) { $('err').textContent = er.message; $('go').disabled = false; });
  });
})();
</script>'''

OTHERS = {
    'sovmestimost-pary': ('Совместимость пары', 'Разбор отношений по двум натальным картам: где легко, где нужна работа', '590 ₽', 'PDF · 10 страниц', '/img/produkty/sovmestimost-pary-1.webp'),
    'rasshifrovka-natalnoy-karty': ('Расшифровка натальной карты', 'Характер, любовь, деньги и призвание с советами по каждой сфере', '790 ₽', 'PDF · 12 страниц', '/img/produkty/rasshifrovka-natalnoy-karty-1.webp'),
    'podbor-daty': ('Подбор удачной даты', 'Свадьба, переезд, договор или запуск: 5 лучших дат по вашей карте', '490 ₽', '11 событий', '/img/produkty/podbor-daty-1.webp'),
    'goroskop-na-mesyac': ('Гороскоп на месяц', 'Календарь удачных дней и прогноз по неделям на выбранный месяц', '290 ₽', 'PDF · 4 страницы', '/img/produkty/goroskop-na-mesyac-1.webp'),
    'prognoz-2027': ('Прогноз на 2027 год', 'Лучшие месяцы для любви, работы и денег на весь год', '490 ₽', 'PDF + январь в подарок', '/prognoz-2027/primer-1.webp'),
}

# страницы, открытые на сайте; остальные не собираются, пока Robokassa/владелица не разрешит
LIVE = {'sovmestimost-pary', 'prognoz-2027', 'podbor-daty', 'rasshifrovka-natalnoy-karty', 'goroskop-na-mesyac'}

# дополнительный блок под превью (по странице)
EVENTS_LIST = ['Свадьба', 'Свидание или важный разговор', 'Переезд', 'Ремонт и новоселье', 'Подписание договора', 'Собеседование и переговоры', 'Новая работа', 'Запуск дела', 'Крупная покупка', 'Учеба и экзамены', 'Поездка или отпуск']
# блок набора после формы (по странице): ведет на /prognoz-2027 с отмеченным набором
AFTER_FORM = {'rasshifrovka-natalnoy-karty': '<div class="bnd glass" id="nabor"><div class="cv"><img src="/img/produkty/rasshifrovka-natalnoy-karty-1.webp" alt="Обложка расшифровки натальной карты" width="595" height="842" loading="lazy"><img src="/prognoz-2027/primer-1.webp" alt="Обложка прогноза на 2027 год" width="595" height="842" loading="lazy"></div><div><span class="tg">Акция</span><h2>Расшифровка карты <em>и прогноз на 2027 год</em></h2><p>Расшифровка объяснит ваш характер, ваши сильные стороны и ваш стиль в любви и в деньгах, а прогноз покажет, что вас ждет в 2027 году. Оба PDF строятся по одной дате рождения и приходят сразу после оплаты. В подарок подробный гороскоп на январь.</p></div><div class="act"><div class="pr"><b>990 ₽</b><s>1\xa0280 ₽</s></div><a class="btn-buy" href="#order" data-bundle>Забрать со скидкой</a></div></div>'}
FORM_EXTRA = {'rasshifrovka-natalnoy-karty': '<label class="bx" id="bxl"><input type="checkbox" id="bx" data-p="790" data-b="990"><span><b>Добавьте прогноз на 2027 год</b>Второй PDF по той же дате рождения: главные темы года по месяцам. Набор за <span class="pp">990 ₽</span> вместо <s>1 280 ₽</s></span></label>'}
BX_CSS = ".of label.bx{display:flex;gap:12px;align-items:flex-start;margin:16px 0 0;padding:14px 16px;border:1.5px solid rgba(110,86,207,.28);border-radius:16px;background:linear-gradient(135deg,rgba(110,86,207,.07),rgba(242,118,138,.08));cursor:pointer;font-size:14px;font-weight:400;color:#4A4166;transition:border-color .2s,box-shadow .2s}.of label.bx input{margin-top:3px;accent-color:#6E56CF;flex:none;width:18px;height:18px}.bx b{display:block;color:#2A2340;font-size:15px;margin:0 0 2px}.bx s{color:#8A82A0;white-space:nowrap}.bx .pp{color:#5B44BD;font-weight:800;white-space:nowrap}.of label.bx.on{border-color:#6E56CF;box-shadow:0 8px 22px rgba(110,86,207,.18)}"
BUNDLE_CSS = BX_CSS + ".bnd{margin:28px 0 0;padding:30px 34px;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:18px 34px;align-items:center}.bnd .cv{display:flex;align-items:center}.bnd .cv img{width:118px;height:auto;border-radius:10px;box-shadow:0 14px 30px rgba(62,44,143,.22);background:#fff}.bnd .cv img+img{margin-left:-34px;transform:rotate(5deg) translateY(6px)}.bnd .tg{display:inline-block;padding:5px 12px;border-radius:999px;background:#2A2340;color:#fff;font-size:12px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;margin:0 0 10px}.bnd h2{margin:0 0 8px;font-size:26px}.bnd p{margin:0;font-size:15.5px;color:#4A4166}.bnd .pr{display:flex;align-items:baseline;gap:10px;margin:0 0 10px;justify-content:flex-end}.bnd .pr b{font-family:'Oswald','Oswald Fallback',sans-serif;font-size:44px;font-weight:600;color:#5B44BD;line-height:1;white-space:nowrap}.bnd .pr s{font-size:18px;color:#8A82A0;white-space:nowrap}.bnd .act{text-align:right}@media (max-width:980px){.bnd{grid-template-columns:auto minmax(0,1fr)}.bnd .act{grid-column:1/-1;text-align:left}.bnd .pr{justify-content:flex-start}}@media (max-width:640px){.bnd{grid-template-columns:1fr;padding:22px 20px;border-radius:24px}.bnd h2{font-size:26px}.bnd .act .btn-buy{width:100%;display:flex;align-items:center;justify-content:center;text-align:center}}"
EXTRA_BLOCK = {'podbor-daty': '<div class="evs"><b>Для каких событий</b>' + ''.join(f'<span>{e}</span>' for e in EVENTS_LIST) + '</div>'}


def build(slug, crumb, h1, h1em, lead, chips, price_line, benefits, form_inner, btn, trust, faq, how, title, desc, cfg, cta_text):
    others = ''.join(f'<a class="glass" href="/{s}"><div class="ov"><img src="{im}" alt="" width="92" height="130" loading="lazy"></div>'
                     f'<div class="ot"><p class="tg">{tg}</p><b>{t}</b><span>{d}</span><div class="op"><em class="pr" style="font-style:normal">{pr}</em><i class="go" style="font-style:normal">Подробнее</i></div></div></a>'
                     for s, (t, d, pr, tg, im) in OTHERS.items() if s != slug and (s in LIVE or s == 'prognoz-2027'))
    form = (f'<form class="of glass" id="of" novalidate><h2 id="order">Заказать</h2>{form_inner}'
            f'<label for="em">Почта для PDF</label><input type="email" id="em" autocomplete="email" placeholder="name@example.ru">'
            f'{FORM_EXTRA.get(slug, "")}{CONSENTS}<button type="submit" id="go">{btn}</button><p class="ofr" style="font-size:13px;line-height:1.4;color:#6B6480;margin:8px 0 0;text-align:center">Нажимая «Оплатить», вы принимаете условия <a href="/oferta" target="_blank">публичной оферты</a></p><p class="err" id="err" role="alert"></p>'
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
        f'<div class="price">{price_line}</div></div>' + form + '</div>' + AFTER_FORM.get(slug, '') +
        '<h2>Как это <em>работает</em></h2><div class="sec glass">'
        + ''.join(f'<div><h3>{i + 1}. {a}</h3><p>{b}</p></div>' for i, (a, b) in enumerate(how)) + '</div>'
        '<h2>Частые <em>вопросы</em></h2><section id="faq" class="sec glass">'
        + ''.join(f'<div class="wide"><h3>{q}</h3><p>{a}</p></div>' for q, a in faq) + '</section>'
        '<h2>Другие <em>прогнозы</em></h2><div class="others">' + others + '</div>'
        f'<p class="seller">Исполнитель: {SELLER}, плательщик налога на профессиональный доход (самозанятая), ИНН {INN}. Почта: <a href="mailto:info@lunarius.ru">info@lunarius.ru</a>. Услуга оказывается по <a href="/oferta">публичной оферте</a>. Материал носит развлекательный и информационный характер.</p>'
        f'<div class="sticky" id="sticky"><a class="btn-buy" href="#order">{cta_text}</a></div>'
        + (JS % (json.dumps(cfg, ensure_ascii=False), MOSCOW)) + '</main>'
    )
    # FAQPage добавляет add_meta.py по блоку #faq (второй такой же блок давал дубль разметки)
    for w in ['очень', 'самый', 'особенно', 'именно', 'одна из', 'настоящий', 'идеальный', 'сейчас', 'обычно', 'ё', '—']:
        assert w not in re.sub('<[^>]+>', ' ', body).lower(), (slug, w)
    if slug not in LIVE:
        return
    page(f'{slug}.html', title, desc, '/' + slug, body, CSS + EXTRA_CSS + (BUNDLE_CSS if slug in AFTER_FORM else ''))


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
      'Совместимость пары по натальным картам: подробный разбор | Lunarius',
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
      'Подбор удачной даты по натальной карте: свадьба, переезд | Lunarius',
      'Подбор благоприятной даты по натальной карте: свадьба, переезд, договор, новая работа, покупка. 5 лучших дат на 1, 3 или 6 месяцев, PDF за 490 рублей.',
      {'product': 'date', 'people': ['a'], 'goal': 'date'}, 'Подобрать дату за 490 ₽')

# 4. Гороскоп на месяц: разовая покупка на выбранный месяц (решение владелицы 23.12: без подписки)
build('goroskop-na-mesyac', 'Гороскоп на месяц', 'Личный гороскоп на месяц', 'по натальной карте',
      'Календарь удачных и сложных дней, прогноз по неделям, лучшие дни для любви, работы и денег на выбранный месяц. Составлен по вашей натальной карте, а не по знаку зодиака.',
      ['PDF через 2 минуты', 'около 4 страниц', 'без подписки'],
      '<b>290 ₽</b><span>за один месяц, разовая оплата без подписки</span>',
      ['<b>Ваш месяц на одном листе:</b> календарь с удачными и сложными днями',
       '<b>Неделя за неделей:</b> чего ждать и на что направить силы',
       '<b>Лучшие дни</b> для любви и свиданий, работы и переговоров, денег и покупок',
       '<b>Ключевые даты месяца:</b> аспекты планет к вашей карте, новолуние и полнолуние',
       '<b>Любовь, работа и деньги, энергия</b> и совет месяца',
       '<b>Любой месяц на выбор:</b> текущий или до года вперед'],
      person_fields('a') + '<label for="ym">На какой месяц</label><select id="ym"></select>', 'Оплатить 290 ₽', TRUST,
      [('На какой месяц можно заказать?', 'На текущий месяц или любой из 11 следующих. После 20 числа по умолчанию выбран следующий месяц, но можно выбрать текущий.'),
       ('Это подписка?', 'Нет. Вы платите один раз 290 ₽ и получаете один PDF на выбранный месяц. Никаких автоматических списаний.'),
       ('Чем это отличается от гороскопа по знаку зодиака?', 'Гороскоп по знаку пишут сразу для всех людей одного знака. Здесь расчет по вашей натальной карте: дата, время и место рождения, поэтому удачные дни свои у каждого человека.'),
       ('Можно подарить?', 'Да. Укажите данные рождения того, кому дарите, и его имя для обложки. PDF придет на вашу почту.'), NOTIME, REFUND],
      [('Данные рождения', 'Дата, время и город рождения.'), ('Месяц', 'Выберите текущий месяц или любой из следующих 11.'),
       ('Расчет', 'Программа проверяет каждый день месяца: аспекты планет к вашей карте, фазы Луны, ретроградные планеты.'), ('PDF', 'Файл можно скачать сразу после оплаты, копия придет на почту.')],
      'Личный гороскоп на месяц по натальной карте | Lunarius',
      'Личный гороскоп на месяц по дате рождения: календарь удачных дней, прогноз по неделям, лучшие дни для любви, работы и денег. PDF за 290 рублей, без подписки.',
      {'product': 'month', 'people': ['a'], 'goal': 'month'}, 'Получить гороскоп за 290 ₽')
print('products ok')
