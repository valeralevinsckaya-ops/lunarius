# Собирает страницы платного прогноза: /prognoz-2027 (продукт и форма заказа), /prognoz-2027/spasibo (после оплаты, noindex)
# и /oferta (публичная оферта). Оформление берется со страницы стихий.
import os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'public')
PRICE = 490
BUNDLE_PRICE = 990  # набор: прогноз на 2027 + расшифровка натальной карты (решение владелицы 25.12)
NATAL_PRICE = 790
GIFT_PRICE = 490  # прогноз в подарок: та же цена, что и обычный (решение владелицы 23.12)
SELLER = 'Левинская Валерия Геннадьевна'
INN = '780435154510'
MOSCOW = 20

tpl = open(os.path.join(P, 'elements', 'index.html'), encoding='utf-8').read()
tpl = re.sub(r'<!--meta:start-->.*?<!--meta:end-->\n?', '', tpl, flags=re.S)
tpl = re.sub(r'<!--fontfb:start-->.*?<!--fontfb:end-->\n?', '', tpl, flags=re.S)
tpl = re.sub(r'<script type="application/ld\+json">.*?</script>\n?', '', tpl, flags=re.S)
HEAD, rest = tpl.split('</header>', 1)
FOOT = rest[rest.index('<footer'):]


# Пиксель VK Рекламы (Top.Mail.Ru), кабинет «Валерия МТ», ID 3830857. Цели: prognoz_order (нажал «Оплатить»), prognoz_paid (оплата прошла).
VK_PIXEL = (
    '<script type="text/javascript">var _tmr=window._tmr||(window._tmr=[]);'
    '_tmr.push({id:"3830857",type:"pageView",start:(new Date()).getTime()});'
    '(function(d,w,id){if(d.getElementById(id))return;var ts=d.createElement("script");ts.type="text/javascript";ts.async=true;ts.id=id;'
    'ts.src="https://top-fwz1.mail.ru/js/code.js";var f=function(){var s=d.getElementsByTagName("script")[0];s.parentNode.insertBefore(ts,s);};'
    'if(w.opera=="[object Opera]"){d.addEventListener("DOMContentLoaded",f,false);}else{f();}})(document,window,"tmr-code");</script>'
    '<noscript><div><img src="https://top-fwz1.mail.ru/counter?id=3830857;js=na" style="position:absolute;left:-9999px;" alt="Top.Mail.Ru"></div></noscript>\n'
)


def page(path, title, desc, canonical, body, css='', noindex=False):
    head = re.sub(r'<title>.*?</title>', f'<title>{title}</title>', HEAD, flags=re.S)
    head = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{desc}">', head)
    head = re.sub(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="https://lunarius.ru{canonical}">', head)
    if noindex:
        head = head.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex, nofollow">', 1)
    if css:
        head = head.replace('</head>', f'<style>{css}</style>\n</head>', 1)
    head = head.replace('</head>', VK_PIXEL + '</head>', 1)
    full = os.path.join(P, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    open(full, 'w', encoding='utf-8').write(head + '</header>' + body + FOOT)


CSS = (
    '.pz{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,460px);gap:32px;align-items:stretch;margin:8px 0 12px}'
    '.pz .inc{padding:32px 36px;display:flex;flex-direction:column}.pz .inc .price{margin-top:auto;padding-top:18px}.pz .inc ul{margin:0 0 18px;padding-left:20px;font-size:16px}.pz .inc li{margin:0 0 8px}'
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
    '.hero-cta{display:flex;flex-wrap:wrap;align-items:center;gap:12px 18px;margin:-12px 0 36px}'
    '.btn-buy{display:inline-flex;align-items:center;justify-content:center;min-height:58px;padding:0 32px;border-radius:999px;background:linear-gradient(135deg,#6E56CF,#9A6BF0 60%,#F2768A);color:#fff;font:700 17px Manrope,sans-serif;text-decoration:none;box-shadow:0 12px 28px rgba(110,86,207,.35);border:0;cursor:pointer}'
    '.chips{display:flex;flex-wrap:wrap;gap:8px}.chips span{padding:7px 13px;border-radius:999px;background:rgba(255,255,255,.7);font-size:13px;font-weight:700;color:#4A4166}'
    '.pz .inc ul.ben{list-style:none;padding:0}.pz .inc ul.ben li{position:relative;padding-left:30px;margin:0 0 12px}'
    '.pz .inc ul.ben li:before{content:"";position:absolute;left:0;top:5px;width:18px;height:18px;border-radius:50%;background:linear-gradient(135deg,#6E56CF,#F2768A)}'
    '.pz .inc ul.ben li:after{content:"";position:absolute;left:6px;top:9px;width:5px;height:8px;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(45deg)}'
    '.pz .inc ul.ben b{color:#2A2340}'
    '.astro{margin:4px 0 18px;font-size:14px;color:#5E5675}.astro summary{cursor:pointer;font-weight:700;color:#5B44BD}.astro ul{margin:10px 0 0;padding-left:20px;font-size:14px}'
    '.cmp{margin:8px 0 0;font-size:14px;color:#6B6380}'
    '.trust{list-style:none;padding:0;margin:14px 0 0;font-size:13.5px;color:#4A4166}.trust li{position:relative;padding-left:24px;margin:0 0 6px}'
    '.trust li:before{content:"";position:absolute;left:3px;top:4px;width:5px;height:9px;border:solid #2E9E6B;border-width:0 2.5px 2.5px 0;transform:rotate(45deg)}'
    '.sample{padding:32px 36px}.sample .pages{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;margin:0 0 20px}'
    '.sample .pages a{display:block;border-radius:14px;overflow:hidden;box-shadow:0 14px 34px rgba(62,44,143,.18);background:#fff}'
    '.sample .pages img{display:block;width:100%;height:auto;aspect-ratio:595/842}'
    '.sample .foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 20px}.sample .foot p{margin:0;font-size:14px;color:#5E5675;max-width:620px}'
    '.btn-line{display:inline-flex;align-items:center;min-height:50px;padding:0 24px;border-radius:999px;border:2px solid #6E56CF;color:#5B44BD;font-weight:700;text-decoration:none;background:rgba(255,255,255,.6)}'
    '.gift{margin:28px 0 0;padding:30px 34px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:16px 32px;align-items:center}'
    '.gift h2{margin:0 0 8px;font-size:32px}.gift p{margin:0;font-size:15.5px;color:#4A4166}'
    '.of label.bx{display:flex;gap:12px;align-items:flex-start;margin:16px 0 0;padding:14px 16px;border:1.5px solid rgba(110,86,207,.28);border-radius:16px;background:linear-gradient(135deg,rgba(110,86,207,.07),rgba(242,118,138,.08));cursor:pointer;font-size:14px;font-weight:400;color:#4A4166;transition:border-color .2s,box-shadow .2s}'
    '.of label.bx input{margin-top:3px;accent-color:#6E56CF;flex:none;width:18px;height:18px}.bx b{display:block;color:#2A2340;font-size:15px;margin:0 0 2px}.bx s{color:#8A82A0}.bx .pp{color:#5B44BD;font-weight:800;white-space:nowrap}'
    '.of label.bx.on{border-color:#6E56CF;box-shadow:0 8px 22px rgba(110,86,207,.18)}'
    '.bnd{margin:28px 0 0;padding:30px 34px;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:18px 34px;align-items:center}'
    '.bnd .cv{display:flex;align-items:center}.bnd .cv img{width:118px;height:auto;border-radius:10px;box-shadow:0 14px 30px rgba(62,44,143,.22);background:#fff}.bnd .cv img+img{margin-left:-34px;transform:rotate(5deg) translateY(6px)}'
    '.bnd .tg{display:inline-block;padding:5px 12px;border-radius:999px;background:#2A2340;color:#fff;font-size:12px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;margin:0 0 10px}'
    '.bnd h2{margin:0 0 8px;font-size:30px}.bnd p{margin:0;font-size:15.5px;color:#4A4166}.bnd .pr{display:flex;align-items:baseline;gap:10px;margin:0 0 10px;justify-content:flex-end}.bnd .pr b{font-family:\'Oswald\',\'Oswald Fallback\',sans-serif;font-size:44px;font-weight:600;color:#5B44BD;line-height:1;white-space:nowrap}.bnd .pr s{font-size:18px;color:#8A82A0;white-space:nowrap}.bnd .act{text-align:right}'
    '.sticky{display:none}'
    '@media (max-width:980px){.pz{grid-template-columns:1fr}.gift{grid-template-columns:1fr}.bnd{grid-template-columns:auto minmax(0,1fr)}.bnd .act{grid-column:1/-1;text-align:left}.bnd .pr{justify-content:flex-start}}'
    '@media (max-width:640px){.sample .foot .btn-line{width:100%;justify-content:center;text-align:center;padding:10px 20px}.price{flex-direction:column;align-items:flex-start;gap:6px}.of,.pz .inc,.doc,.sample,.gift{padding:22px 20px;border-radius:24px}.of .two{grid-template-columns:1fr}.price b{font-size:44px}'
    '.hero-cta{margin:-16px 0 28px}.hero-cta .btn-buy{width:100%}'
    '.sample .pages{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:12px;margin:0 -20px 18px;padding:4px 20px 14px}.sample .pages a{flex:0 0 72%;scroll-snap-align:center}'
    '.gift h2{font-size:26px}.bnd{grid-template-columns:1fr;padding:22px 20px;border-radius:24px}.bnd h2{font-size:26px}.bnd .act .btn-buy{width:100%}.gift .btn-buy{width:100%}'
    '.sticky{display:block;position:fixed;left:12px;right:12px;bottom:12px;z-index:50;transform:translateY(140%);transition:transform .25s ease}.sticky.on{transform:none}.sticky .btn-buy{width:100%;min-height:54px}'
    'footer{padding-bottom:84px}}'
)

BENEFITS = [
    '<b>Главные темы вашего года:</b> где ждать роста, а где придется потрудиться',
    '<b>Любовь и отношения:</b> в какие месяцы легче знакомиться и сближаться, а когда не стоит выяснять отношения',
    '<b>Работа и деньги:</b> удачные периоды для смены работы, переговоров и крупных покупок',
    '<b>Ваш 2027 год на одном листе:</b> календарь всех 12 месяцев с удачными и сложными днями, лучшие месяцы для любви, работы и денег',
    '<b>Прогноз на каждый из 12 месяцев</b> с конкретными датами: какие дни подходят для встреч, переговоров и покупок',
    '<b>Окна для отпуска:</b> три периода года, когда отдых пройдет спокойнее всего',
    '<b>Где встретить день рождения:</b> города, где ваш личный год сложится удачнее (если указано время рождения)',
    '<b>Даты, когда лучше не спешить:</b> ретроградный Меркурий и затмения 2027 года',
    '<b>Ваша натальная карта:</b> положения планет, ваш портрет, Асцендент и призвание',
    '<b>Календарь транзитов 2027 года</b>, который можно сохранить или распечатать',
    '<b>+ подробный гороскоп на январь 2027</b> по вашей карте, по неделям, с календарем удачных и сложных дней',
]

# подробности для тех, кто знаком с астрологией
INCLUDES = [
    'Транзиты Юпитера, Сатурна, Урана, Нептуна и Плутона к планетам вашей натальной карты с датами точного аспекта',
    'Если указано время рождения: в какие дома гороскопа придут Юпитер и Сатурн',
    'Ретроградные периоды Меркурия, Венеры и Марса и затмения 2027 года применительно к вашей карте',
    'Транзиты Марса по месяцам',
    'Соляр 2027 года: момент возвращения Солнца и его карта в 60 городах России и мира (нужно время рождения)',
    'Расчет по астрономическим эфемеридам с учетом часового пояса места рождения',
]

FAQ = [
    ('Чем личный прогноз отличается от гороскопа по знаку?', 'Гороскоп по знаку один на всех людей с таким Солнцем, а это двенадцатая часть всех людей. Личный прогноз строится по вашей натальной карте: по положению Луны, Меркурия, Венеры, Марса, Асцендента и домов в минуту вашего рождения. Поэтому даты и темы в нем свои, у двух людей одного знака прогнозы будут разными.'),
    ('Можно ли заказать прогноз в подарок?', 'Да, это хороший новогодний подарок. Укажите данные рождения того, кому дарите, его имя для обложки и свою почту. PDF придет вам: его можно переслать или распечатать. Указывая чужие данные, вы подтверждаете, что человек согласен на их обработку.'),
    ('Как быстро я получу прогноз?', 'Через 1-2 минуты после оплаты: на странице появится кнопка «Скачать прогноз (PDF)» и вторая кнопка для подробного гороскопа на январь. Копию мы также отправляем на почту, которую вы указали. Если что-то пошло не так, напишите нам на info@lunarius.ru.'),
    ('Что делать, если я не знаю время рождения?', 'Прогноз все равно будет: транзиты к Солнцу, Луне и планетам считаются по дате. Без времени в прогнозе не будет Асцендента и домов гороскопа, а положение Луны будет приблизительным. Время рождения можно найти в свидетельстве о рождении.'),
    ('Как составляется прогноз?', 'Программа рассчитывает положения планет на каждый день 2027 года по астрономическим эфемеридам и находит аспекты к вашей натальной карте. По этим расчетам текст прогноза пишет нейросеть по правилам, которые мы для нее составили: только по рассчитанным датам, без запугивания и без выдуманных событий.'),
    ('Можно ли вернуть деньги?', 'Если прогноз не стал доступен в течение суток, вернем деньги полностью. Если в прогнозе ошибка из-за неверно указанных данных, один раз бесплатно пересчитаем в течение 7 дней. Подробно об этом в <a href="/oferta">оферте</a>.'),
]

FORM = f'''<form class="of glass" id="of" novalidate>
<h2 id="order">Заказать прогноз</h2>
<label for="nm" id="nml">Имя <span style="font-weight:400">(будет в прогнозе, можно не указывать)</span></label><input type="text" id="nm" maxlength="40" autocomplete="given-name">
<div class="two"><div><label for="dt">Дата рождения</label><input type="date" id="dt" min="1900-01-01" max="2026-12-31" required></div>
<div><label for="tm">Время рождения</label><input type="time" id="tm"></div></div>
<label class="tu"><input type="checkbox" id="tu"> Не знаю точного времени</label>
<label for="ct">Город рождения</label><input type="text" id="ct" list="cl" autocomplete="off" placeholder="Начните вводить город">
<datalist id="cl"></datalist>
<label for="em">Почта для прогноза</label><input type="email" id="em" autocomplete="email" placeholder="name@example.ru">
<label class="ck"><input type="checkbox" id="ok2" checked><span>Я соглашаюсь с <a href="/privacy#policy" target="_blank">Политикой конфиденциальности</a> и даю <a href="/privacy#consent" target="_blank">согласие на обработку персональных данных</a></span></label>
<label class="ck"><input type="checkbox" id="ok3"><span>Хочу получать на почту новости, полезные материалы и предложения Lunarius и даю <a href="/privacy#marketing" target="_blank">согласие на получение рассылок</a> (по желанию, отписаться можно в любой момент)</span></label>
<label class="bx" id="bxl"><input type="checkbox" id="bx"><span><b>Добавьте расшифровку натальной карты</b>Второй PDF по той же дате рождения: характер, таланты, отношения и деньги. Набор за <span class="pp">{BUNDLE_PRICE} ₽</span> вместо <s>{f"{PRICE + NATAL_PRICE:,}".replace(",", "\u00a0")} ₽</s></span></label>
<button type="submit" id="go" data-gp="Оплатить {GIFT_PRICE} ₽">Оплатить {PRICE} ₽</button><p class="ofr" style="font-size:13px;line-height:1.4;color:#6B6480;margin:8px 0 0;text-align:center">Нажимая «Оплатить», вы принимаете условия <a href="/oferta" target="_blank">публичной оферты</a></p>
<p class="err" id="err" role="alert"></p>
<ul class="trust"><li>Разовая оплата, без подписок</li><li>PDF через 1-2 минуты на странице и копия на почту</li><li>Вернем деньги, если прогноз не придет за сутки</li><li>Оплата картой или СБП через Robokassa, чек от самозанятой</li></ul>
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
  var goal = function (g) { try { if (window.ym) ym(114224190, 'reachGoal', g); } catch (er) {} try { (window._tmr = window._tmr || []).push({ type: 'reachGoal', id: 3830857, goal: g }); } catch (er) {} };
  var started = false;
  $('of').addEventListener('focusin', function () { if (!started) { started = true; goal('prognoz_form_start'); } });
  [].forEach.call(document.querySelectorAll('[data-goal]'), function (a) { a.addEventListener('click', function () { goal(a.getAttribute('data-goal')); }); });
  var gift = false, bundle = false;
  function setBundle(on) {
    bundle = on; $('bx').checked = on; $('bxl').classList.toggle('on', on);
    $('go').textContent = on ? 'Оплатить %d ₽' : (gift ? $('go').getAttribute('data-gp') : 'Оплатить %d ₽');
  }
  $('bx').addEventListener('change', function () { setBundle(this.checked); if (this.checked) goal('prognoz_bundle'); });
  if (/[?&]nabor=1(&|$)/.test(location.search) || location.hash === '#nabor') setBundle(true);
  function giftMode() {
    gift = true;
    $('nml').innerHTML = 'Имя того, кому дарите <span style="font-weight:400">(будет на обложке)</span>';
    $('em').previousElementSibling.textContent = 'Ваша почта: пришлем PDF вам';
    if (!bundle) $('go').textContent = $('go').getAttribute('data-gp');
  }
  if (/[?&]gift=1(&|$)/.test(location.search) || location.hash === '#podarok') giftMode();
  [].forEach.call(document.querySelectorAll('a[href="#order"]'), function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      if (a.hasAttribute('data-gift')) giftMode();
      if (a.hasAttribute('data-bundle')) setBundle(true);
      $('of').scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(function () { try { $(a.hasAttribute('data-gift') ? 'nm' : 'dt').focus({ preventScroll: true }); } catch (er) {} }, 500);
    });
  });
  var st = $('sticky');
  if (st && 'IntersectionObserver' in window) {
    var vis = {};
    var io = new IntersectionObserver(function (es) { es.forEach(function (x) { vis[x.target.id] = x.isIntersecting; }); st.classList.toggle('on', !vis.hc && !vis.of); }, { threshold: 0 });
    io.observe($('hc')); io.observe($('of'));
  }
  $('tu').addEventListener('change', function () { $('tm').disabled = this.checked; if (this.checked) $('tm').value = ''; });
  $('of').addEventListener('submit', function (e) {
    e.preventDefault(); $('err').textContent = '';
    var d = $('dt').value, tm = $('tu').checked ? '' : $('tm').value, city = ids[$('ct').value.trim().toLowerCase()], em = $('em').value.trim();
    if (!d) { $('err').textContent = 'Укажите дату рождения'; return; }
    if (!tm && !$('tu').checked) { $('err').textContent = 'Укажите время рождения или отметьте «Не знаю точного времени»'; return; }
    if (city == null) { $('err').textContent = 'Выберите город рождения из подсказок'; return; }
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(em)) { $('err').textContent = 'Проверьте адрес почты'; return; }
    if (!$('ok2').checked) { $('err').textContent = 'Отметьте согласие на обработку персональных данных'; return; }
    $('go').disabled = true;
    try { if (window.ym) ym(114224190, 'reachGoal', 'prognoz_order'); } catch (er) {} try { (window._tmr = window._tmr || []).push({ type: 'reachGoal', id: 3830857, goal: 'prognoz_order' }); } catch (er) {}
    fetch('/api/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ consent: true, offer: true, gift: gift, bundle: bundle, marketing: $('ok3').checked, email: em, person: { name: $('nm').value.trim(), date: d, time: tm || null, cityId: city } }) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Ошибка, попробуйте еще раз'); return j; }); })
      .then(function (j) { location.href = j.url; })
      .catch(function (er) { $('err').textContent = er.message; $('go').disabled = false; });
  });
})();
</script>''' % (MOSCOW, BUNDLE_PRICE, PRICE)

SAMPLE = os.path.exists(os.path.join(P, 'prognoz-2027', 'primer.pdf'))
sample_html = ''
if SAMPLE:
    sample_html = (
        '<h2>Как выглядит <em>прогноз</em></h2><div class="sample glass"><div class="pages">'
        + ''.join(f'<a href="/prognoz-2027/primer.pdf" target="_blank" data-goal="prognoz_sample"><img src="/prognoz-2027/primer-{i}.webp" alt="Пример прогноза на 2027 год, страница {i}" width="595" height="842" loading="lazy"></a>' for i in (1, 2, 3)) +
        '</div><div class="foot"><p>Пример для вымышленной Анны, родившейся 14 марта 1992 года в Москве. Ваш прогноз рассчитывается по вашим данным, поэтому темы и даты в нем будут свои.</p>'
        '<a class="btn-line" href="/prognoz-2027/primer.pdf" target="_blank" data-goal="prognoz_sample">Открыть пример целиком (PDF)</a></div></div>'
    )

body = (
    '<main>\n<p class="crumbs"><a href="/">Главная</a> · Прогноз на 2027 год</p>'
    '<h1 class="list">Личный прогноз на 2027 год <em style="font-style:normal;color:#6E56CF">по дате рождения</em></h1>'
    '<p class="lead">Узнайте, какие месяцы 2027 года лучше для любви, работы и денег, а когда не стоит спешить. Это расчет по вашей натальной карте, а не гороскоп по знаку зодиака: у двух людей одного знака прогнозы будут разными.</p>'
    f'<div class="hero-cta" id="hc"><a class="btn-buy" href="#order" data-goal="prognoz_cta">Получить прогноз за {PRICE} ₽</a>'
    '<div class="chips"><span>PDF через 2 минуты</span><span>около 15 страниц</span><span>+ подробный гороскоп на январь</span><span>Можно подарить</span></div></div>'
    '<div class="pz"><div class="inc glass"><h2 style="margin:0 0 16px;font-size:28px">Что вы узнаете</h2><ul class="ben">'
    + ''.join(f'<li>{x}</li>' for x in BENEFITS) +
    '</ul><details class="astro"><summary>Для тех, кто разбирается в астрологии</summary><ul>'
    + ''.join(f'<li>{x}</li>' for x in INCLUDES) +
    f'</ul></details><div class="price"><b>{PRICE} ₽</b><span>PDF, около 15 страниц, сразу после оплаты + подробный гороскоп на январь</span></div>'
    '<p class="cmp">Разбор года на личной консультации у астролога стоит в разы дороже.</p></div>'
    + FORM + '</div>'
    + '<div class="bnd glass" id="nabor"><div class="cv"><img src="/prognoz-2027/primer-1.webp" alt="Обложка прогноза на 2027 год" width="595" height="842" loading="lazy"><img src="/img/produkty/rasshifrovka-natalnoy-karty-1.webp" alt="Обложка расшифровки натальной карты" width="595" height="842" loading="lazy"></div>'
    '<div><span class="tg">Набор</span><h2>Прогноз на 2027 год <em>и расшифровка карты</em></h2>'
    '<p>Прогноз покажет, что вас ждет в 2027 году, а расшифровка объяснит, почему: ваш характер, ваши сильные стороны, ваш стиль в любви и в деньгах. Оба PDF строятся по одной дате рождения и приходят сразу после оплаты. В подарок подробный гороскоп на январь.</p></div>'
    f'<div class="act"><div class="pr"><b>{BUNDLE_PRICE} ₽</b><s>{f"{PRICE + NATAL_PRICE:,}".replace(",", "\u00a0")} ₽</s></div><a class="btn-buy" href="#order" data-bundle data-goal="prognoz_bundle">Забрать со скидкой</a></div></div>'
    + sample_html +
    '<div class="gift glass" id="podarok"><div><h2>Прогноз на 2027 год <em>в подарок</em></h2>'
    '<p>Личный подарок к Новому году для мамы, подруги или партнера. Укажите данные рождения того, кому дарите, и его имя для обложки. PDF придет на вашу почту: его можно переслать или распечатать.</p></div>'
    '<a class="btn-buy" href="#order" data-gift data-goal="prognoz_gift">Заказать в подарок</a></div>'
    '<h2>Как это <em>работает</em></h2><div class="sec glass">'
    '<div><h3>1. Данные рождения</h3><p>Укажите дату, время и город рождения. По ним строится натальная карта: где стояли Солнце, Луна и планеты в минуту вашего рождения.</p></div>'
    '<div><h3>2. Расчет года</h3><p>Программа проходит по каждому дню 2027 года и находит, когда Юпитер, Сатурн и дальние планеты образуют аспекты к вашим планетам, когда ретроградны Меркурий и Марс и куда попадают затмения.</p></div>'
    '<div><h3>3. Текст прогноза</h3><p>По найденным датам собирается понятный текст: конкретно, с периодами и советами, без запугивания. Сложные периоды описаны как задачи, гармоничные как возможности.</p></div>'
    '<div><h3>4. PDF сразу после оплаты</h3><p>Готовый прогноз можно скачать файлом PDF прямо на сайте, копия придет на почту. Его удобно читать с телефона, распечатать или переслать, если это подарок.</p></div>'
    '</div>'
    '<h2>Частые <em>вопросы</em></h2><section id="faq" class="sec glass">'
    + ''.join(f'<div class="wide"><h3>{q}</h3><p>{a}</p></div>' for q, a in FAQ) +
    '</section>'
    f'<div class="cta"><b>Ваш 2027 год за {PRICE} ₽</b><a href="#order" data-goal="prognoz_cta">Получить прогноз</a></div>'
    f'<p class="seller">Исполнитель: {SELLER}, плательщик налога на профессиональный доход (самозанятая), ИНН {INN}. Почта: <a href="mailto:info@lunarius.ru">info@lunarius.ru</a>. Услуга оказывается по <a href="/oferta">публичной оферте</a>. Прогноз носит развлекательный и информационный характер. Сначала можно бесплатно посмотреть <a href="/natal">свою натальную карту</a>.</p>'
    f'<div class="sticky" id="sticky"><a class="btn-buy" href="#order" data-goal="prognoz_cta">Получить прогноз за {PRICE} ₽</a></div>'
    + JS + '</main>'
)
page('prognoz-2027/index.html', 'Прогноз на 2027 год по дате рождения и натальной карте | Lunarius',
     'Личный прогноз на 2027 год по дате рождения: лучшие месяцы для любви, работы и денег, прогноз на каждый месяц и важные даты. Готово за 2 минуты, 490 рублей.',
     '/prognoz-2027', body, CSS)

# --- после оплаты
THANKS = '''<main>
<p class="crumbs"><a href="/">Главная</a> · <a href="/prognoz-2027">Прогноз на 2027 год</a> · Оплата</p>
<h1 class="list" id="h">Спасибо за заказ</h1>
<div class="doc glass" style="max-width:760px;margin-top:32px">
<p id="msg">Оплата прошла. Составляем ваш личный прогноз на 2027 год: это занимает 1-2 минуты, не закрывайте страницу.</p>
<div id="pb" style="margin:6px 0 18px"><div style="display:flex;justify-content:space-between;font-size:14px;color:#5E5675;margin-bottom:6px"><span id="pst">Рассчитываем натальную карту и транзиты 2027 года</span><b id="pct" style="color:#5B44BD">5%</b></div><div style="height:12px;border-radius:999px;background:rgba(110,86,207,.15);overflow:hidden"><div id="pbar" style="height:100%;width:5%;border-radius:999px;background:linear-gradient(90deg,#6E56CF,#9A6BF0 60%,#F2768A);transition:width .8s ease"></div></div></div>
<p id="dl" hidden><a id="dla" class="btn" href="#" style="display:inline-block;padding:16px 28px;border-radius:999px;background:linear-gradient(135deg,#6E56CF,#9A6BF0 60%,#F2768A);color:#fff;font-weight:700;text-decoration:none">Скачать прогноз (PDF)</a></p>
<p id="dl2" hidden><a id="dla2" href="#" style="display:inline-block;padding:14px 26px;border-radius:999px;border:2px solid #6E56CF;color:#5B44BD;font-weight:700;text-decoration:none">Скачать подробный гороскоп на <span id="mn">январь</span> (PDF)</a></p>
<p id="dl3" hidden><a id="dla3" href="#" style="display:inline-block;padding:14px 26px;border-radius:999px;border:2px solid #6E56CF;color:#5B44BD;font-weight:700;text-decoration:none">Скачать расшифровку натальной карты (PDF)</a></p>
<p id="note">Сохраните файлы себе на телефон или компьютер. Копию мы также отправим на почту, которую вы указали.</p>
<p>Если что-то пошло не так, напишите нам на <a href="mailto:info@lunarius.ru">info@lunarius.ru</a>: укажите почту и время оплаты, мы пришлем прогноз.</p>
</div>
<script>
(function () {
  var $ = function (i) { return document.getElementById(i); };
  var q = {}; new URLSearchParams(location.search).forEach(function (v, k) { q[k] = v; });
  try {
    if (q.InvId && q.SignatureValue) { sessionStorage.setItem('lunPay', JSON.stringify(q)); try { if (window.ym) ym(114224190, 'reachGoal', q.Shp_p ? 'product_paid' : 'prognoz_paid'); } catch (e) {} try { (window._tmr = window._tmr || []).push({ type: 'reachGoal', id: 3830857, goal: 'prognoz_paid' }); } catch (e) {} }
    else q = JSON.parse(sessionStorage.getItem('lunPay') || '{}');
  } catch (e) {}
  if (history.replaceState && location.search) history.replaceState(null, '', location.pathname);
  if (!q.InvId || !q.SignatureValue) { $('msg').textContent = 'Если оплата прошла, прогноз уже готовится.'; $('pb').hidden = true; return; }
  // другие продукты (совместимость, расшифровка карты, подбор даты, гороскоп на месяц)
  var NAMES = { pair: 'разбор совместимости пары', natal: 'расшифровку натальной карты', date: 'подбор удачной даты', month: 'гороскоп на месяц', sub: 'гороскоп на месяц', year12: 'гороскоп на месяц' };
  var prod = NAMES[q.Shp_p] ? q.Shp_p : null;
  if (prod) {
    $('msg').textContent = 'Оплата прошла. Составляем ' + NAMES[prod] + ': это занимает 1-2 минуты, не закрывайте страницу.';
    $('pst').textContent = 'Рассчитываем натальную карту';
    $('dla').textContent = 'Скачать PDF';
    if (prod === 'sub') $('note').textContent = 'Сохраните файл. Копию мы отправим на почту, а следующий гороскоп придет в конце месяца.';
    if (prod === 'year12') $('note').textContent = 'Сохраните файл. Копию мы отправим на почту, а гороскоп на каждый следующий месяц придет в конце месяца.';
  }
  var n = 0, shown = 5, server = 5, t0 = Date.now();
  var stages = prod ? [[25, 'Рассчитываем натальную карту'], [90, 'Пишем текст'], [100, 'Собираем PDF']] : [[15, 'Рассчитываем натальную карту и транзиты 2027 года'], [53, 'Пишем главные темы года'], [91, 'Пишем прогноз по месяцам'], [100, 'Собираем PDF']];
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
          $('h').textContent = prod ? 'Ваш PDF готов' : 'Ваш прогноз готов';
          $('msg').textContent = prod ? 'Нажмите кнопку, чтобы скачать ' + NAMES[prod] + '.' : 'Нажмите кнопку, чтобы скачать личный прогноз на 2027 год.';
          $('dla').href = '/api/prognoz-file?' + new URLSearchParams(q).toString();
          $('dl').hidden = false;
          if (j.month) {
            $('mn').textContent = j.month;
            $('dla2').href = '/api/prognoz-file?' + new URLSearchParams(Object.assign({ part: 'month' }, q)).toString();
            $('dl2').hidden = false;
            $('msg').textContent = 'Нажмите кнопки, чтобы скачать личный прогноз на 2027 год и подробный гороскоп на ' + j.month + ' с календарем удачных дней.';
          }
          if (j.natal) {
            $('dla3').href = '/api/prognoz-file?' + new URLSearchParams(Object.assign({ part: 'natal' }, q)).toString();
            $('dl3').hidden = false;
            $('msg').textContent = 'Нажмите кнопки, чтобы скачать личный прогноз на 2027 год, расшифровку натальной карты' + (j.month ? ' и подробный гороскоп на ' + j.month : '') + '.';
          }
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
<div class="doc glass" style="max-width:760px;margin-top:32px"><p>Платеж отменен или не завершен, деньги не списаны. Можно попробовать еще раз: данные в форме нужно будет ввести заново.</p>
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
        '2.1. Исполнитель оказывает Заказчику одну из услуг, выбранную на сайте, и предоставляет результат в электронном виде (файл PDF) для скачивания на сайте, а также направляет копию на адрес электронной почты Заказчика. Результат составляется по данным, которые Заказчик указал в форме заказа (дата, время и место рождения, имя по желанию, для отдельных услуг также данные второго человека, событие и период).',
        '2.2. Услуги: (а) персональный астрологический прогноз на 2027 год, описание на странице <a href="/prognoz-2027">lunarius.ru/prognoz-2027</a>; (б) разбор совместимости пары по натальным картам двух человек, <a href="/sovmestimost-pary">lunarius.ru/sovmestimost-pary</a>; (в) расшифровка натальной карты, <a href="/rasshifrovka-natalnoy-karty">lunarius.ru/rasshifrovka-natalnoy-karty</a>; (г) подбор удачных дат для выбранного события на период 1, 3 или 6 месяцев по выбору Заказчика, <a href="/podbor-daty">lunarius.ru/podbor-daty</a>; (д) персональный гороскоп на месяц по подписке или на 12 месяцев, <a href="/goroskop-na-mesyac">lunarius.ru/goroskop-na-mesyac</a>.',
        '2.3. Результат составляется на основе программного расчета положений планет и натальной карты; текст формируется с помощью нейросети по правилам Исполнителя или по готовым описаниям.',
        '2.4. Услуги носят информационно-развлекательный характер. Результат не является медицинской, психологической, юридической или финансовой консультацией, не содержит гарантий наступления или ненаступления каких-либо событий и не должен служить единственным основанием для принятия решений.',
        '2.5. Вместе с прогнозом на 2027 год Исполнитель бесплатно предоставляет Заказчику подарок: персональный подробный гороскоп на один месяц в электронном виде (файл PDF), составленный по тем же данным. При заказе до 20 января 2027 года включительно это гороскоп на январь 2027 года. Подарок не увеличивает стоимость услуги, на него распространяются пункты 2.3 и 2.4.',
    ]),
    ('3. Стоимость и порядок оплаты', [
        f'3.1. Стоимость услуг: прогноз на 2027 год: {PRICE} (четыреста девяносто) рублей; разбор совместимости пары: 590 (пятьсот девяносто) рублей; расшифровка натальной карты: 790 (семьсот девяносто) рублей; набор «прогноз на 2027 год и расшифровка натальной карты»: {BUNDLE_PRICE} (девятьсот девяносто) рублей; подбор удачных дат: 490 (четыреста девяносто) рублей; гороскоп на месяц по подписке: 290 (двести девяносто) рублей за каждый месяц; гороскоп на 12 месяцев: 1 990 (одна тысяча девятьсот девяносто) рублей. НДС не облагается в связи с применением Исполнителем налога на профессиональный доход.',
        '3.2. Оплата производится полностью до оказания услуги через платежный сервис Robokassa (ООО «Робокасса») банковской картой, через СБП или другим доступным в сервисе способом. Подписка оплачивается банковской картой.',
        '3.3. Чек формируется в приложении «Мой налог» (в том числе автоматически через сервис Robokassa) и направляется Заказчику на адрес электронной почты, указанный при заказе, в сроки, установленные законодательством для плательщиков налога на профессиональный доход.',
    ]),
    ('4. Порядок оказания услуги', [
        '4.1. После поступления оплаты результат составляется автоматически, как правило за 1-2 минуты, и становится доступен для скачивания на странице, на которую Заказчик возвращается после оплаты. Копия направляется на почту Заказчика. Срок оказания услуги: не позднее 24 часов с момента оплаты.',
        '4.2. Услуга считается оказанной в момент, когда результат стал доступен Заказчику для скачивания, или в момент отправки письма с результатом на адрес, указанный Заказчиком, в зависимости от того, что наступит раньше.',
        '4.3. Заказчик отвечает за правильность указанных данных и адреса почты. Если результат составлен по ошибочным данным, Исполнитель по обращению Заказчика в течение 7 дней с момента оплаты один раз бесплатно составляет его по исправленным данным.',
        '4.4. Если Заказчик не смог скачать результат или письмо не пришло, Заказчик сообщает об этом на info@lunarius.ru; Исполнитель направляет результат повторно.',
    ]),
    ('<span id="podpiska"></span>5. Гороскоп на месяц: подписка и 12 месяцев', [
        '5.1. При оплате подписки Заказчик сразу получает гороскоп на ближайший месяц: при оплате до 20 числа на текущий месяц, позже на следующий. Далее Исполнитель направляет на почту Заказчика гороскоп на каждый следующий месяц не позднее последнего дня предыдущего месяца.',
        '5.2. Подписка продлевается автоматически каждый месяц: с банковской карты, которой Заказчик оплатил подписку, ежемесячно списывается 290 рублей через сервис Robokassa без дополнительного подтверждения Заказчика. Отдельной отметкой в форме заказа, которая не стоит по умолчанию, Заказчик дает согласие на такие регулярные списания. Чек направляется на почту Заказчика при каждом списании.',
        '5.3. Заказчик может отменить подписку в любой момент: по ссылке «Отменить подписку» в письме с гороскопом, написав на info@lunarius.ru или в личном кабинете сервиса Robokassa. После отмены новые списания не производятся; гороскоп за уже оплаченный месяц направляется Заказчику.',
        '5.4. Если списание не прошло (например, недостаточно средств на карте), Robokassa может повторить попытку. Если оплата за месяц не поступила, гороскоп на этот месяц не направляется, а подписка прекращается.',
        '5.5. Гороскоп на 12 месяцев оплачивается одним платежом без автоматических списаний. Заказчик получает гороскоп на ближайший месяц сразу после оплаты и еще 11 гороскопов на последующие месяцы по порядку пункта 5.1.',
    ]),
    ('6. Возврат денежных средств', [
        '6.1. Если результат не был предоставлен Заказчику в течение 24 часов с момента оплаты (для подписки: с момента очередного списания), Исполнитель по требованию Заказчика возвращает оплату за этот результат полностью.',
        '6.2. Заказчик вправе отказаться от услуги до ее оказания, направив письмо на info@lunarius.ru; в этом случае оплата возвращается полностью. При отказе от гороскопа на 12 месяцев возвращается стоимость еще не отправленных месяцев из расчета 1 990 рублей за 12 месяцев.',
        '6.3. Если результат не открывается или не соответствует указанным в заказе данным по вине Исполнителя, Исполнитель по выбору Заказчика составляет его заново или возвращает оплату.',
        '6.4. Возврат производится тем же способом, которым была произведена оплата, в течение 10 дней с момента получения требования. Сроки зачисления средств зависят от банка Заказчика.',
    ]),
    ('7. Персональные данные', [
        '7.1. Данные, указанные в форме заказа, обрабатываются для исполнения договора в соответствии с <a href="/privacy#policy">Политикой обработки персональных данных</a>.',
        '7.2. Указывая данные рождения другого человека (например, при заказе в подарок или разборе совместимости пары), Заказчик подтверждает, что получил согласие этого человека на обработку его данных.',
    ]),
    ('8. Ответственность и разрешение споров', [
        '8.1. Исполнитель не несет ответственности за решения, принятые Заказчиком на основании результата услуги, и за невозможность оказания услуги из-за неверно указанного адреса почты или ограничений почтового сервиса Заказчика.',
        '8.2. Споры решаются путем переговоров. Претензии направляются на info@lunarius.ru и рассматриваются в течение 10 дней. Если спор не удалось решить в претензионном порядке, он рассматривается в суде по законодательству Российской Федерации.',
        '8.3. Исполнитель вправе изменять условия оферты. Изменения не распространяются на заказы, оплаченные до публикации новой редакции.',
    ]),
    ('9. Сведения об Исполнителе', [
        f'{SELLER}<br>Плательщик налога на профессиональный доход, ИНН {INN}<br>Электронная почта: <a href="mailto:info@lunarius.ru">info@lunarius.ru</a><br>Сайт: <a href="https://lunarius.ru">lunarius.ru</a>',
    ]),
]
# Пока Robokassa не подтвердила подписку, в оферте только открытые услуги: прогноз и совместимость пары
OFFER_FULL = False
OFFER_LEAD = 'прогноз на 2027 год, совместимость пары, расшифровка натальной карты, подбор удачных дат, гороскоп на месяц'
if not OFFER_FULL:
    import re as _re
    OFFER_LEAD = 'прогноз на 2027 год, совместимость пары, расшифровка натальной карты, подбор удачных дат и гороскоп на месяц'
    _o = []
    for h, ps in OFERTA:
        if 'podpiska' in h:
            continue
        m = _re.match(r'(\d+)\. ', h)
        n = int(m.group(1)) if m else 0
        nn = n - 1 if n > 5 else n
        h = _re.sub(r'^\d+\.', f'{nn}.', h) if m else h
        out = []
        for t in ps:
            if n > 5:
                t = _re.sub(r'^(\d+)\.', f'{nn}.', t)
            t = t.replace(' (для подписки: с момента очередного списания)', '').replace(' При отказе от гороскопа на 12 месяцев возвращается стоимость еще не отправленных месяцев из расчета 1 990 рублей за 12 месяцев.', '').replace(' Подписка оплачивается банковской картой.', '')
            if t.startswith('2.2.'):
                # открытые услуги: прогноз (а), пара (б), подбор дат (г -> в)
                parts = t.split('; (')
                keep = [parts[0], parts[1]] + [p for p in parts[2:] if p.startswith('в)')] + [('г)' + p[2:]) for p in parts[2:] if p.startswith('г)')] + ['д) персональный гороскоп на один выбранный месяц, разовая оплата без подписки, <a href="/goroskop-na-mesyac">lunarius.ru/goroskop-na-mesyac</a>']
                t = '; ('.join(keep).rstrip('.') + '.'
            if t.startswith('3.1.'):
                body = t.split('НДС')[0]
                items = [x.strip() for x in body.replace('3.1. Стоимость услуг:', '').split(';')]
                items = [x for x in items if x.startswith(('прогноз', 'разбор совместимости', 'расшифровка натальной карты', 'подбор удачных дат'))] + ['гороскоп на один месяц: 290 (двести девяносто) рублей']
                t = '3.1. Стоимость услуг: ' + '; '.join(x.rstrip('. ') for x in items) + '. НДС не облагается в связи с применением Исполнителем налога на профессиональный доход.'
            out.append(t)
        _o.append((h, out))
    OFERTA = _o
oferta_body = (
    '<main>\n<p class="crumbs"><a href="/">Главная</a> · Оферта</p>'
    '<h1 class="list">Публичная <em style="font-style:normal;color:#6E56CF">оферта</em></h1>'
    f'<p class="lead">Договор оказания услуг Lunarius: {OFFER_LEAD}. Редакция от 23.12.2026.</p>'
    '<div class="doc glass">' + ''.join(f'<h2>{h}</h2>' + ''.join(f'<p>{p}</p>' for p in ps) for h, ps in OFERTA) + '</div>'
    '</main>'
)
page('oferta.html', 'Публичная оферта | Lunarius', f'Оферта Lunarius: {OFFER_LEAD}. Стоимость, оплата, возврат, исполнитель.', '/oferta', oferta_body, CSS)
print('prognoz ok')
