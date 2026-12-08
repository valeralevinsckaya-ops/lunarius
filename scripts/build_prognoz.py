# Собирает страницы платного прогноза: /prognoz-2027 (продукт и форма заказа), /prognoz-2027/spasibo (после оплаты, noindex)
# и /oferta (публичная оферта). Оформление берется со страницы стихий.
import os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'public')
PRICE = 290
SELLER = 'Левинская Валерия Геннадьевна'
INN = '780435154510'
MOSCOW = 20

tpl = open(os.path.join(P, 'elements', 'index.html'), encoding='utf-8').read()
tpl = re.sub(r'<!--meta:start-->.*?<!--meta:end-->\n?', '', tpl, flags=re.S)
tpl = re.sub(r'<!--fontfb:start-->.*?<!--fontfb:end-->\n?', '', tpl, flags=re.S)
tpl = re.sub(r'<script type="application/ld\+json">.*?</script>\n?', '', tpl, flags=re.S)
HEAD, rest = tpl.split('</header>', 1)
FOOT = rest[rest.index('<footer'):]


def page(path, title, desc, canonical, body, css='', noindex=False):
    head = re.sub(r'<title>.*?</title>', f'<title>{title}</title>', HEAD, flags=re.S)
    head = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{desc}">', head)
    head = re.sub(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="https://lunarius.ru{canonical}">', head)
    if noindex:
        head = head.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex, nofollow">', 1)
    if css:
        head = head.replace('</head>', f'<style>{css}</style>\n</head>', 1)
    full = os.path.join(P, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    open(full, 'w', encoding='utf-8').write(head + '</header>' + body + FOOT)


CSS = (
    '.pz{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,460px);gap:32px;align-items:start;margin:8px 0 12px}'
    '.pz .inc{padding:32px 36px}.pz .inc ul{margin:0 0 18px;padding-left:20px;font-size:16px}.pz .inc li{margin:0 0 8px}'
    '.price{display:flex;align-items:baseline;gap:12px;margin:6px 0 4px}.price b{white-space:nowrap;font-family:Oswald,sans-serif;font-size:56px;font-weight:600;color:#5B44BD;line-height:1}.price span{font-size:15px;color:#6B6380}'
    '.of{padding:28px 30px}.of h2{margin:0 0 14px;font-size:28px}'
    '.of label{display:block;font-size:13px;font-weight:700;color:#5E5675;margin:12px 0 5px}'
    '.of input[type=date],.of input[type=time],.of input[type=text],.of input[type=email]{width:100%;height:48px;border:1.5px solid rgba(110,86,207,.25);border-radius:14px;padding:0 14px;font:inherit;font-size:16px;color:#2A2340;background:#fff}'
    '.of input:focus{outline:2px solid #6E56CF;outline-offset:1px}'
    '.of .two{display:grid;grid-template-columns:1fr 1fr;gap:12px}'
    '.of .ck{display:flex;gap:10px;align-items:flex-start;font-size:13px;font-weight:400;color:#5E5675;margin:10px 0 0}.of .ck input{margin-top:3px;accent-color:#6E56CF;flex:none}'
    '.of .tu{display:flex;gap:8px;align-items:center;font-size:13px;font-weight:400;margin:6px 0 0}'
    '.of button{width:100%;min-height:56px;margin-top:18px;border:0;border-radius:999px;background:linear-gradient(135deg,#6E56CF,#9A6BF0 60%,#F2768A);color:#fff;font:700 17px Manrope,sans-serif;cursor:pointer;box-shadow:0 12px 28px rgba(110,86,207,.35)}'
    '.of button:disabled{opacity:.6;cursor:wait}'
    '.of .err{color:#C2410C;font-size:14px;margin:10px 0 0;min-height:1em}'
    '.of .note{font-size:12.5px;color:#6B6380;margin:12px 0 0}'
    '.seller{font-size:13px;color:#6B6380;margin:28px 0 0}'
    '.doc{padding:36px 44px;font-size:15.5px}.doc h2{font-size:26px;margin:28px 0 10px}.doc h2:first-child{margin-top:0}.doc p{margin:0 0 10px}'
    '@media (max-width:980px){.pz{grid-template-columns:1fr}}'
    '@media (max-width:640px){.of,.pz .inc,.doc{padding:22px 20px;border-radius:24px}.of .two{grid-template-columns:1fr}.price b{font-size:44px}}'
)

INCLUDES = [
    'Ваша натальная карта: планеты в знаках и домах с расшифровкой Солнца, Луны, Меркурия, Венеры, Марса и Асцендента',
    'Главные темы вашего 2027 года по транзитам Юпитера, Сатурна, Урана, Нептуна и Плутона к вашей карте',
    'Любовь и отношения, работа и деньги, дом и семья, энергия и ритм года',
    'Прогноз по каждому из 12 месяцев с датами и астрологическим фоном месяца',
    'Благоприятные периоды и даты, когда лучше не спешить',
    'Ретроградные периоды и затмения 2027 года применительно к вашей карте',
    'Если указано время рождения: в какие сферы жизни (дома гороскопа) придут Юпитер и Сатурн',
    'Календарь всех значимых транзитов 2027 года к вашей карте',
]

FAQ = [
    ('Чем личный прогноз отличается от гороскопа по знаку?', 'Гороскоп по знаку один на всех людей с таким Солнцем, а это двенадцатая часть всех людей. Личный прогноз строится по вашей натальной карте: по положению Луны, Меркурия, Венеры, Марса, Асцендента и домов в минуту вашего рождения. Поэтому даты и темы в нем свои, у двух людей одного знака прогнозы будут разными.'),
    ('Как быстро я получу прогноз?', 'Через 1-2 минуты после оплаты: на странице появится кнопка «Скачать прогноз (PDF)». Копию мы также отправляем на почту, которую вы указали. Если что-то пошло не так, напишите нам на info@lunarius.ru.'),
    ('Что делать, если я не знаю время рождения?', 'Прогноз все равно будет: транзиты к Солнцу, Луне и планетам считаются по дате. Без времени в прогнозе не будет Асцендента и домов гороскопа, а положение Луны будет приблизительным. Время рождения можно найти в свидетельстве о рождении.'),
    ('Как составляется прогноз?', 'Программа рассчитывает положения планет на каждый день 2027 года по астрономическим эфемеридам и находит аспекты к вашей натальной карте. По этим расчетам текст прогноза пишет нейросеть по правилам, которые мы для нее составили: без запугивания и без выдуманных дат.'),
    ('Можно ли заказать прогноз в подарок?', 'Да. Укажите данные рождения того, кому дарите, и свою почту, а потом перешлите письмо с PDF. Указывая чужие данные, вы подтверждаете, что человек согласен на их обработку.'),
    ('Можно ли вернуть деньги?', 'Если прогноз не стал доступен в течение суток, вернем деньги полностью. Если в прогнозе ошибка из-за неверно указанных данных, один раз бесплатно пересчитаем в течение 7 дней. Подробно об этом в <a href="/oferta">оферте</a>.'),
]

FORM = f'''<form class="of glass" id="of" novalidate>
<h2>Заказать прогноз</h2>
<label for="nm">Имя <span style="font-weight:400">(будет в прогнозе, можно не указывать)</span></label><input type="text" id="nm" maxlength="40" autocomplete="given-name">
<div class="two"><div><label for="dt">Дата рождения</label><input type="date" id="dt" min="1900-01-01" max="2026-12-31" required></div>
<div><label for="tm">Время рождения</label><input type="time" id="tm"></div></div>
<label class="tu"><input type="checkbox" id="tu"> Не знаю точного времени</label>
<label for="ct">Город рождения</label><input type="text" id="ct" list="cl" autocomplete="off" placeholder="Начните вводить город">
<datalist id="cl"></datalist>
<label for="em">Почта для прогноза</label><input type="email" id="em" autocomplete="email" placeholder="name@example.ru">
<label class="ck"><input type="checkbox" id="ok1"><span>Я принимаю условия <a href="/oferta" target="_blank">публичной оферты</a></span></label>
<label class="ck"><input type="checkbox" id="ok2"><span>Я соглашаюсь с <a href="/privacy#policy" target="_blank">Политикой конфиденциальности</a> и даю <a href="/privacy#consent" target="_blank">согласие на обработку персональных данных</a></span></label>
<button type="submit" id="go">Оплатить {PRICE} ₽</button>
<p class="err" id="err" role="alert"></p>
<p class="note">Оплата картой или через СБП в сервисе Robokassa. После оплаты прогноз будет готов через 1-2 минуты: PDF можно скачать на странице, копия придет на почту.</p>
</form>'''

JS = '''<script>
(function () {
  var $ = function (i) { return document.getElementById(i); };
  var ids = {}; ids['москва'] = %d; var t;
  $('ct').addEventListener('input', function (e) {
    var q = e.target.value.trim(); clearTimeout(t);
    if (q.length < 2) return;
    t = setTimeout(function () {
      fetch('/api/cities?q=' + encodeURIComponent(q)).then(function (r) { return r.json(); }).then(function (list) {
        var dl = $('cl'); dl.innerHTML = '';
        list.forEach(function (c) { ids[c.label.toLowerCase()] = c.id; if (ids[c.name.toLowerCase()] == null) ids[c.name.toLowerCase()] = c.id; var o = document.createElement('option'); o.value = c.label; dl.appendChild(o); });
      }).catch(function () {});
    }, 200);
  });
  $('tu').addEventListener('change', function () { $('tm').disabled = this.checked; if (this.checked) $('tm').value = ''; });
  $('of').addEventListener('submit', function (e) {
    e.preventDefault(); $('err').textContent = '';
    var d = $('dt').value, tm = $('tu').checked ? '' : $('tm').value, city = ids[$('ct').value.trim().toLowerCase()], em = $('em').value.trim();
    if (!d) { $('err').textContent = 'Укажите дату рождения'; return; }
    if (!tm && !$('tu').checked) { $('err').textContent = 'Укажите время рождения или отметьте «Не знаю точного времени»'; return; }
    if (city == null) { $('err').textContent = 'Выберите город рождения из подсказок'; return; }
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(em)) { $('err').textContent = 'Проверьте адрес почты'; return; }
    if (!$('ok1').checked || !$('ok2').checked) { $('err').textContent = 'Отметьте согласие с офертой и на обработку данных'; return; }
    $('go').disabled = true;
    try { if (window.ym) ym(114224190, 'reachGoal', 'prognoz_order'); } catch (er) {}
    fetch('/api/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ consent: true, offer: true, email: em, person: { name: $('nm').value.trim(), date: d, time: tm || null, cityId: city } }) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Ошибка, попробуйте еще раз'); return j; }); })
      .then(function (j) { location.href = j.url; })
      .catch(function (er) { $('err').textContent = er.message; $('go').disabled = false; });
  });
})();
</script>''' % MOSCOW

body = (
    '<main>\n<p class="crumbs"><a href="/">Главная</a> · Прогноз на 2027 год</p>'
    '<h1 class="list">Личный прогноз <em style="font-style:normal;color:#6E56CF">на 2027 год</em></h1>'
    '<p class="lead">Прогноз на год по вашей натальной карте, а не по знаку зодиака. Мы рассчитываем, как планеты 2027 года пройдут по вашей карте рождения, и собираем из этого понятный текст: главные темы года, любовь, работа и деньги, прогноз по месяцам и даты, которые стоит отметить в календаре.</p>'
    '<div class="pz"><div class="inc glass"><h2 style="margin:0 0 14px;font-size:28px">Что внутри</h2><ul>'
    + ''.join(f'<li>{x}</li>' for x in INCLUDES) +
    f'</ul><div class="price"><b>{PRICE} ₽</b><span>PDF сразу после оплаты, 10-15 страниц</span></div>'
    '<p style="margin:8px 0 0;font-size:14px;color:#6B6380">Расчет по астрономическим эфемеридам с учетом часового пояса места рождения.</p></div>'
    + FORM + '</div>'
    '<h2>Как это <em>работает</em></h2><div class="sec glass">'
    '<div><h3>1. Данные рождения</h3><p>Укажите дату, время и город рождения. По ним строится натальная карта: где стояли Солнце, Луна и планеты в минуту вашего рождения.</p></div>'
    '<div><h3>2. Расчет года</h3><p>Программа проходит по каждому дню 2027 года и находит, когда Юпитер, Сатурн и дальние планеты образуют аспекты к вашим планетам, когда ретроградны Меркурий и Марс и куда попадают затмения.</p></div>'
    '<div><h3>3. Текст прогноза</h3><p>По найденным датам нейросеть пишет прогноз по нашим правилам: конкретно, с периодами и советами, без запугивания. Сложные транзиты описаны как задачи, гармоничные как возможности.</p></div>'
    '<div><h3>4. PDF сразу после оплаты</h3><p>Готовый прогноз можно скачать файлом PDF прямо на сайте, копия придет на почту. Его удобно читать с телефона, распечатать или переслать, если это подарок.</p></div>'
    '</div>'
    '<h2>Частые <em>вопросы</em></h2><section id="faq" class="sec glass">'
    + ''.join(f'<div class="wide"><h3>{q}</h3><p>{a}</p></div>' for q, a in FAQ) +
    '</section>'
    '<div class="cta"><b>Сначала посмотреть свою карту бесплатно</b><a href="/natal">Натальная карта</a></div>'
    f'<p class="seller">Исполнитель: {SELLER}, плательщик налога на профессиональный доход (самозанятая), ИНН {INN}. Почта: <a href="mailto:info@lunarius.ru">info@lunarius.ru</a>. Услуга оказывается по <a href="/oferta">публичной оферте</a>. Прогноз носит развлекательный и информационный характер.</p>'
    + JS + '</main>'
)
page('prognoz-2027/index.html', 'Личный прогноз на 2027 год по натальной карте | Lunarius',
     'Персональный астрологический прогноз на 2027 год по дате, времени и месту рождения: главные темы года, любовь, работа, прогноз по месяцам. PDF сразу после оплаты, 290 рублей.',
     '/prognoz-2027', body, CSS)

# --- после оплаты
THANKS = '''<main>
<p class="crumbs"><a href="/">Главная</a> · <a href="/prognoz-2027">Прогноз на 2027 год</a> · Оплата</p>
<h1 class="list" id="h">Спасибо за заказ</h1>
<div class="doc glass" style="max-width:760px">
<p id="msg">Оплата прошла. Составляем ваш личный прогноз на 2027 год: это занимает 1-2 минуты, не закрывайте страницу.</p>
<div id="pb" style="margin:6px 0 18px"><div style="display:flex;justify-content:space-between;font-size:14px;color:#5E5675;margin-bottom:6px"><span id="pst">Рассчитываем натальную карту и транзиты 2027 года</span><b id="pct" style="color:#5B44BD">5%</b></div><div style="height:12px;border-radius:999px;background:rgba(110,86,207,.15);overflow:hidden"><div id="pbar" style="height:100%;width:5%;border-radius:999px;background:linear-gradient(90deg,#6E56CF,#9A6BF0 60%,#F2768A);transition:width .8s ease"></div></div></div>
<p id="dl" hidden><a id="dla" class="btn" href="#" style="display:inline-block;padding:16px 28px;border-radius:999px;background:linear-gradient(135deg,#6E56CF,#9A6BF0 60%,#F2768A);color:#fff;font-weight:700;text-decoration:none">Скачать прогноз (PDF)</a></p>
<p id="note">Сохраните файл себе на телефон или компьютер. Копию мы также отправим на почту, которую вы указали.</p>
<p>Если что-то пошло не так, напишите нам на <a href="mailto:info@lunarius.ru">info@lunarius.ru</a>: укажите почту и время оплаты, мы пришлем прогноз.</p>
</div>
<script>
(function () {
  var $ = function (i) { return document.getElementById(i); };
  var q = {}; new URLSearchParams(location.search).forEach(function (v, k) { q[k] = v; });
  try {
    if (q.InvId && q.SignatureValue) { sessionStorage.setItem('lunPay', JSON.stringify(q)); try { if (window.ym) ym(114224190, 'reachGoal', 'prognoz_paid'); } catch (e) {} }
    else q = JSON.parse(sessionStorage.getItem('lunPay') || '{}');
  } catch (e) {}
  if (history.replaceState && location.search) history.replaceState(null, '', location.pathname);
  if (!q.InvId || !q.SignatureValue) { $('msg').textContent = 'Если оплата прошла, прогноз уже готовится.'; $('pb').hidden = true; return; }
  var n = 0, shown = 5, server = 5, t0 = Date.now();
  var stages = [[15, 'Рассчитываем натальную карту и транзиты 2027 года'], [53, 'Пишем главные темы года'], [91, 'Пишем прогноз по месяцам'], [100, 'Собираем PDF']];
  function draw(p) {
    shown = Math.max(shown, Math.min(99, Math.round(p)));
    $('pct').textContent = shown + '%'; $('pbar').style.width = shown + '%';
    for (var i = 0; i < stages.length; i++) if (shown < stages[i][0]) { $('pst').textContent = stages[i][1]; break; }
  }
  // плавно двигаем полосу между ответами сервера: текст ИИ пишется около минуты
  var tick = setInterval(function () { var est = 5 + (Date.now() - t0) / 700; draw(Math.min(server + 30, est, 94)); }, 700);
  function poll() {
    fetch('/api/prognoz-file', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(q) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j.elapsed && n === 0) t0 = Date.now() - j.elapsed * 1000;
        if (j.progress) { server = j.progress; draw(j.progress); }
        if (j.status === 'ready') {
          clearInterval(tick); shown = 100; $('pct').textContent = '100%'; $('pbar').style.width = '100%'; $('pst').textContent = 'Готово';
          $('h').textContent = 'Ваш прогноз готов';
          $('msg').textContent = 'Нажмите кнопку, чтобы скачать личный прогноз на 2027 год.';
          $('dla').href = '/api/prognoz-file?' + new URLSearchParams(q).toString();
          $('dl').hidden = false;
        } else if (j.status === 'denied') {
          clearInterval(tick); $('pb').hidden = true;
          $('msg').textContent = 'Не удалось проверить оплату. Напишите нам на info@lunarius.ru, мы пришлем прогноз.';
        } else if (++n < 90) setTimeout(poll, 3000);
        else { clearInterval(tick); $('msg').textContent = 'Прогноз готовится дольше обычного. Обновите страницу через пару минут или напишите нам на info@lunarius.ru.'; }
      })
      .catch(function () { if (++n < 90) setTimeout(poll, 3000); });
  }
  poll();
})();
</script>
</main>'''
page('prognoz-2027/spasibo.html', 'Оплата прогноза | Lunarius', 'Статус оплаты личного прогноза на 2027 год.', '/prognoz-2027/spasibo', THANKS, CSS, noindex=True)

FAIL = '''<main>
<p class="crumbs"><a href="/">Главная</a> · <a href="/prognoz-2027">Прогноз на 2027 год</a> · Оплата</p>
<h1 class="list">Оплата не прошла</h1>
<div class="doc glass" style="max-width:760px"><p>Платеж отменен или не завершен, деньги не списаны. Можно попробовать еще раз: данные в форме нужно будет ввести заново.</p>
<p><a href="/prognoz-2027">Вернуться к заказу</a></p>
<p>Если деньги списались, а вы видите эту страницу, напишите нам на <a href="mailto:info@lunarius.ru">info@lunarius.ru</a>: укажите почту и время оплаты, мы проверим платеж.</p></div>
</main>'''
page('prognoz-2027/oshibka.html', 'Оплата не прошла | Lunarius', 'Оплата личного прогноза на 2027 год не завершена.', '/prognoz-2027/oshibka', FAIL, CSS, noindex=True)

# --- оферта
OFERTA = [
    ('1. Общие положения', [
        f'1.1. Этот документ является публичной офертой (предложением) {SELLER}, плательщика налога на профессиональный доход, ИНН {INN} (далее - Исполнитель), заключить договор оказания услуги на изложенных ниже условиях с любым дееспособным лицом старше 18 лет (далее - Заказчик) в соответствии со статьей 437 Гражданского кодекса Российской Федерации.',
        '1.2. Акцептом оферты (согласием с ее условиями) является оплата услуги на сайте lunarius.ru (статья 438 ГК РФ). С момента оплаты договор считается заключенным.',
        '1.3. Перед оплатой Заказчик знакомится с этой офертой, <a href="/privacy">Политикой конфиденциальности и пользовательским соглашением</a> и подтверждает согласие с ними отметками в форме заказа.',
    ]),
    ('2. Предмет договора', [
        '2.1. Исполнитель оказывает услугу: составляет персональный астрологический прогноз на 2027 год в электронном виде (файл PDF) по данным, которые Заказчик указал в форме заказа (дата, время и место рождения, имя по желанию), и предоставляет его Заказчику для скачивания на сайте, а также направляет копию на адрес электронной почты Заказчика.',
        '2.2. Прогноз составляется на основе программного расчета положений планет и натальной карты; текст прогноза формируется с помощью нейросети по правилам Исполнителя. Состав прогноза описан на странице <a href="/prognoz-2027">lunarius.ru/prognoz-2027</a>.',
        '2.3. Услуга носит информационно-развлекательный характер. Прогноз не является медицинской, психологической, юридической или финансовой консультацией, не содержит гарантий наступления или ненаступления каких-либо событий и не должен служить единственным основанием для принятия решений.',
    ]),
    ('3. Стоимость и порядок оплаты', [
        f'3.1. Стоимость услуги указана на странице заказа и составляет {PRICE} (двести девяносто) рублей. НДС не облагается в связи с применением Исполнителем налога на профессиональный доход.',
        '3.2. Оплата производится полностью до оказания услуги через платежный сервис Robokassa (ООО «Робокасса») банковской картой, через СБП или другим доступным в сервисе способом.',
        '3.3. Чек формируется в приложении «Мой налог» (в том числе автоматически через сервис Robokassa) и направляется Заказчику на адрес электронной почты, указанный при заказе, в сроки, установленные законодательством для плательщиков налога на профессиональный доход.',
    ]),
    ('4. Порядок оказания услуги', [
        '4.1. После поступления оплаты прогноз составляется автоматически, как правило за 1-2 минуты, и становится доступен для скачивания на странице, на которую Заказчик возвращается после оплаты. Копия прогноза направляется на почту Заказчика. Срок оказания услуги: не позднее 24 часов с момента оплаты.',
        '4.2. Услуга считается оказанной в момент, когда прогноз стал доступен Заказчику для скачивания, или в момент отправки письма с прогнозом на адрес, указанный Заказчиком, в зависимости от того, что наступит раньше.',
        '4.3. Заказчик отвечает за правильность указанных данных рождения и адреса почты. Если прогноз составлен по ошибочным данным, Исполнитель по обращению Заказчика в течение 7 дней с момента оплаты один раз бесплатно составляет прогноз по исправленным данным.',
        '4.4. Если Заказчик не смог скачать прогноз или письмо не пришло, Заказчик сообщает об этом на info@lunarius.ru; Исполнитель направляет прогноз повторно.',
    ]),
    ('5. Возврат денежных средств', [
        '5.1. Если прогноз не был предоставлен Заказчику в течение 24 часов с момента оплаты, Исполнитель по требованию Заказчика возвращает оплату полностью.',
        '5.2. Заказчик вправе отказаться от услуги до ее оказания, направив письмо на info@lunarius.ru; в этом случае оплата возвращается полностью.',
        '5.3. Если прогноз не открывается или не соответствует указанным в заказе данным по вине Исполнителя, Исполнитель по выбору Заказчика составляет прогноз заново или возвращает оплату.',
        '5.4. Возврат производится тем же способом, которым была произведена оплата, в течение 10 дней с момента получения требования. Сроки зачисления средств зависят от банка Заказчика.',
    ]),
    ('6. Персональные данные', [
        '6.1. Данные, указанные в форме заказа, обрабатываются для исполнения договора в соответствии с <a href="/privacy#policy">Политикой обработки персональных данных</a>.',
        '6.2. Указывая данные рождения другого человека (например, при заказе прогноза в подарок), Заказчик подтверждает, что получил согласие этого человека на обработку его данных.',
    ]),
    ('7. Ответственность и разрешение споров', [
        '7.1. Исполнитель не несет ответственности за решения, принятые Заказчиком на основании прогноза, и за невозможность оказания услуги из-за неверно указанного адреса почты или ограничений почтового сервиса Заказчика.',
        '7.2. Споры решаются путем переговоров. Претензии направляются на info@lunarius.ru и рассматриваются в течение 10 дней. Если спор не удалось решить в претензионном порядке, он рассматривается в суде по законодательству Российской Федерации.',
        '7.3. Исполнитель вправе изменять условия оферты. Изменения не распространяются на заказы, оплаченные до публикации новой редакции.',
    ]),
    ('8. Сведения об Исполнителе', [
        f'{SELLER}<br>Плательщик налога на профессиональный доход, ИНН {INN}<br>Электронная почта: <a href="mailto:info@lunarius.ru">info@lunarius.ru</a><br>Сайт: <a href="https://lunarius.ru">lunarius.ru</a>',
    ]),
]
oferta_body = (
    '<main>\n<p class="crumbs"><a href="/">Главная</a> · Оферта</p>'
    '<h1 class="list">Публичная <em style="font-style:normal;color:#6E56CF">оферта</em></h1>'
    '<p class="lead">Договор оказания услуги «Персональный астрологический прогноз на 2027 год». Редакция от 09.12.2026.</p>'
    '<div class="doc glass">' + ''.join(f'<h2>{h}</h2>' + ''.join(f'<p>{p}</p>' for p in ps) for h, ps in OFERTA) + '</div>'
    '</main>'
)
page('oferta.html', 'Публичная оферта: прогноз на 2027 год | Lunarius', 'Публичная оферта на оказание услуги «Персональный астрологический прогноз на 2027 год»: стоимость, порядок оказания, возврат, сведения об исполнителе.', '/oferta', oferta_body, CSS)
print('prognoz ok')
