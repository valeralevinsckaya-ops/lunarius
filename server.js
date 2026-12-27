'use strict';
// Сервер "Спидометра совместимости": отдает сайт и считает совместимость.
// Данные пользователей не сохраняются: расчет идет в памяти и сразу возвращается.
const path = require('path');
const express = require('express');
const { compatibility } = require('./lib/report');
const { natalReport } = require('./lib/natal');
const cities = require('./data/cities.json');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '10kb' }));

// Адрес с www: один основной адрес сайта без www, все остальное 301 на него.
app.use((req, res, next) => {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
  if (host === 'www.lunarius.ru') return res.redirect(301, 'https://lunarius.ru' + req.originalUrl);
  next();
});

// --- поиск городов
const normq = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').trim();
const index = cities.map((c, i) => ({ i, n: normq(c.n), e: normq(c.e) }));
app.get('/api/cities', (req, res) => {
  const q = normq(req.query.q);
  if (q.length < 2) return res.json([]);
  const out = [];
  for (const x of index) {
    if (x.n.startsWith(q) || x.e.startsWith(q)) out.push(x.i);
    if (out.length >= 10) break;
  }
  res.json(out.map((i) => {
    const c = cities[i];
    return { id: i, name: c.n, label: [c.n, c.r, c.c].filter(Boolean).join(', ') };
  }));
});

// --- простое ограничение частоты запросов
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  arr.push(now); hits.set(ip, arr);
  return arr.length > 30;
}
setInterval(() => hits.clear(), 10 * 60_000).unref();

function readPerson(p) {
  if (!p || typeof p !== 'object') throw new Error('Нет данных партнера');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date || '')) throw new Error('Укажите дату рождения');
  const year = Number(p.date.slice(0, 4));
  if (year < 1900 || year > 2100) throw new Error('Проверьте год рождения');
  if (p.time && !/^\d{1,2}:\d{2}$/.test(p.time)) throw new Error('Проверьте время рождения');
  const city = cities[Number(p.cityId)];
  if (!city) throw new Error('Выберите город рождения из списка');
  return { name: String(p.name || '').slice(0, 40), date: p.date, time: p.time || null, lat: city.la, lon: city.lo, tz: city.tz };
}

app.post('/api/compatibility', (req, res) => {
  if (limited(req.ip)) return res.status(429).json({ error: 'Слишком много расчетов, попробуйте через минуту' });
  if (req.body?.consent !== true) return res.status(400).json({ error: 'Нужно согласие на обработку персональных данных' });
  try {
    const a = readPerson(req.body.a), b = readPerson(req.body.b);
    res.json(compatibility(a, b));
  } catch (e) {
    res.status(400).json({ error: e.message || 'Ошибка расчета' });
  }
});

app.post('/api/natal', (req, res) => {
  if (limited(req.ip)) return res.status(429).json({ error: 'Слишком много расчетов, попробуйте через минуту' });
  if (req.body?.consent !== true) return res.status(400).json({ error: 'Нужно согласие на обработку персональных данных' });
  try {
    res.json(natalReport(readPerson(req.body.person)));
  } catch (e) {
    res.status(400).json({ error: e.message || 'Ошибка расчета' });
  }
});

// --- годовой прогноз: заказ, оплата Robokassa, отправка PDF
const orders = require('./lib/orders');
const sheetlog = require('./lib/sheetlog');
// Robokassa принимает почту только латиницей: убираем невидимые символы и пробелы,
// русские буквы, похожие на латинские (а, е, о, р, с, у, х, к, м, т, н, в), меняем на латинские
const EMAIL_RE = /^[A-Za-z0-9._%+'-]{1,64}@(?:[A-Za-z0-9-]{1,63}\.){1,8}[A-Za-z]{2,24}$/;
const HOMO = { 'а': 'a', 'е': 'e', 'ё': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'у': 'y', 'х': 'x', 'к': 'k', 'м': 'm', 'т': 't', 'н': 'h', 'в': 'b', 'і': 'i' };
function normEmail(v) {
  return String(v || '').normalize('NFKC').replace(/[\s\u00ad\u200b-\u200f\u2060\ufeff]/g, '').toLowerCase()
    .replace(/[аеёорсухкмтнві]/g, (ch) => HOMO[ch]).replace(/[＠]/g, '@').replace(/\.+$/, '');
}
app.post('/api/order', async (req, res) => {
  if (limited(req.ip)) return res.status(429).json({ error: 'Слишком много запросов, попробуйте через минуту' });
  const b = req.body || {};
  if (b.consent !== true || b.offer !== true) return res.status(400).json({ error: 'Нужно согласие с офертой и на обработку персональных данных' });
  const email = normEmail(b.email);
  if (/[^\x00-\x7f]/.test(email)) return res.status(400).json({ error: 'Адрес почты нужно написать латинскими буквами' });
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Проверьте адрес электронной почты' });
  let person;
  try { person = readPerson(b.person); } catch (e) { return res.status(400).json({ error: e.message }); }
  const c = cities[Number(b.person.cityId)];
  const cityName = [c.n, c.r, c.c].filter(Boolean).join(', ');
  if (!orders.enabled()) return res.status(503).json({ error: 'Прием оплаты подключается. Напишите нам на info@lunarius.ru, и мы сообщим, когда можно будет оформить заказ.' });
  const product = String(b.product || 'prognoz');
  const extra = {};
  if (product !== 'prognoz' && !orders.PRODUCTS[product]) return res.status(400).json({ error: 'Неизвестный продукт' });
  // открытые для продажи продукты; остальные включаются переменной LIVE_PRODUCTS (через запятую)
  const live = (process.env.LIVE_PRODUCTS || 'pair,date,natal,month').split(',').map((x) => x.trim());
  if (product !== 'prognoz' && !live.includes(product)) return res.status(400).json({ error: 'Этот продукт пока недоступен' });
  if (product === 'pair') {
    try { readPerson(b.person2); } catch (e) { return res.status(400).json({ error: 'Партнер: ' + e.message }); }
    extra.person2 = { name: String(b.person2.name || '').slice(0, 40), date: b.person2.date, time: b.person2.time || null };
    extra.cityId2 = Number(b.person2.cityId);
  }
  if (product === 'date') {
    const PRx = require('./lib/products');
    if (!PRx.EVENTS[b.ev]) return res.status(400).json({ error: 'Выберите событие' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.from || ''))) return res.status(400).json({ error: 'Укажите, с какой даты подбирать' });
    const f = new Date(b.from + 'T12:00:00Z'), now = Date.now();
    if (f.getTime() < now - 86400000 * 2 || f.getTime() > now + 86400000 * 400) return res.status(400).json({ error: 'Дата начала: от сегодня до года вперед' });
    const months = [1, 3, 6].includes(Number(b.months)) ? Number(b.months) : 3;
    extra.ev = b.ev; extra.from = b.from; extra.months = months;
  }
  if (product === 'month') {
    // месяц: от текущего до 11 месяцев вперед, формат ГГГГ-ММ
    const m = /^(\d{4})-(\d{2})$/.exec(String(b.ym || ''));
    const now = new Date(Date.now() + 3 * 3600000), idx = (y, mo) => y * 12 + mo;
    if (!m || idx(+m[1], +m[2] - 1) < idx(now.getUTCFullYear(), now.getUTCMonth()) || idx(+m[1], +m[2] - 1) > idx(now.getUTCFullYear(), now.getUTCMonth()) + 11) return res.status(400).json({ error: 'Выберите месяц' });
    extra.ym = b.ym;
  }
  try {
    res.json(orders.createOrder({ product, person, cityId: Number(b.person.cityId), cityName, email, marketing: b.marketing === true, gift: b.gift === true, bundle: product === 'prognoz' && b.bundle === true, ...extra }));
  } catch (e) {
    console.log('Ошибка создания платежа:', e.message || e);
    res.status(502).json({ error: 'Не получилось создать платеж. Попробуйте еще раз через минуту.' });
  }
});
// уведомление Robokassa (ResultURL), GET или POST: подпись Паролем #2, ответ OK<InvId>
function robokassaResult(req, res) {
  const q = { ...(req.query || {}), ...(req.body || {}) };
  if (!orders.enabled()) return res.status(503).type('text/plain').send('disabled');
  const r = orders.checkResult(q);
  if (!r.ok) { console.log('Robokassa: неверная подпись', r.inv); orders.logEvent('result-bad-sign', r.inv, ''); return res.status(400).type('text/plain').send('bad sign'); }
  orders.logEvent('result-ok', r.inv, '');
  res.type('text/plain').send('OK' + r.inv);
  sheetlog.logPayment(q, r);
  orders.handlePaid(r, cities).catch(() => {});
}
// страница «спасибо»: параметры возврата Robokassa с подписью Паролем #1.
// POST /api/prognoz-file — статус (и запуск составления, если уведомление не пришло), GET — сам PDF.
function paidFrom(q) {
  if (!orders.enabled()) return null;
  const r = orders.checkSuccess(q || {});
  return r.ok ? r : null;
}
app.post('/api/prognoz-file', (req, res) => {
  const r = paidFrom(req.body);
  if (!r) { orders.logEvent('success-bad-sign', String((req.body || {}).InvId || ''), ''); return res.status(403).json({ status: 'denied' }); }
  let st = orders.fileStatus(r.inv);
  if (st === 'none' || st === 'error') { orders.handlePaid(r, cities).catch(() => {}); st = 'pending'; }
  const pr = orders.fileProgress(r.inv);
  res.json({ status: st, product: r.shp.Shp_p || 'prognoz', progress: st === 'ready' ? 100 : pr.progress, elapsed: pr.startedAt ? Math.round((Date.now() - pr.startedAt) / 1000) : 0, month: st === 'ready' ? orders.fileMonth(r.inv) : null, natal: st === 'ready' ? orders.fileNatal(r.inv) : false });
});
app.get('/api/prognoz-file', (req, res) => {
  const r = paidFrom(req.query);
  if (!r) return res.status(403).type('text/plain').send('Ссылка недействительна');
  const month = req.query.part === 'month' ? orders.fileMonth(r.inv) : null;
  const natal = req.query.part === 'natal';
  const pdf = orders.fileData(r.inv, natal ? 'natal' : month ? 'month' : 'year');
  if (!pdf) return res.status(404).type('text/plain').send('Прогноз еще готовится, обновите страницу через минуту');
  const pp = r.shp.Shp_p && orders.PRODUCTS[r.shp.Shp_p];
  const [lat, ru] = pp ? [`Lunarius-${pp.file}.pdf`, `${pp.fileRu}-Lunarius.pdf`] : natal ? ['Lunarius-natalnaya-karta.pdf', 'Натальная-карта-Lunarius.pdf'] : month ? [`Lunarius-goroskop-${orders.MLAT[month] || 'mesyac'}.pdf`, `Гороскоп-${month}-Lunarius.pdf`] : ['Lunarius-prognoz-2027.pdf', 'Прогноз-2027-Lunarius.pdf'];
  res.set('Content-Disposition', `attachment; filename="${lat}"; filename*=UTF-8''${encodeURIComponent(ru)}`);
  res.set('Cache-Control', 'private, no-store');
  res.type('application/pdf').send(pdf);
});
// состояние приема оплаты (без персональных данных)
let mailTestAt = 0;
app.get('/api/robokassa-status', async (req, res) => {
  const out = { followup: orders.leads.stats(), subs: await subs.stats().catch((e) => String(e.message || e)), enabled: orders.enabled(), test: process.env.ROBOKASSA_TEST === '1', smtp: Boolean(process.env.SMTP_PASS), unisender: Boolean(process.env.UNISENDER_KEY), marketingList: Boolean(process.env.UNISENDER_MARKETING_LIST), ai: Boolean(process.env.AI_API_KEY), events: orders.events };
  if (req.query.smtp === '1') out.ports = await require('./lib/mailer').probe();
  // пробное письмо только на адрес владелицы, не чаще раза в 10 минут
  if (req.query.mail === '1') {
    if (Date.now() - mailTestAt < 600_000) out.mail = 'подождите 10 минут';
    else {
      mailTestAt = Date.now();
      out.mail = await require('./lib/mailer').sendMail({ to: process.env.ORDER_COPY_TO ? process.env.ORDER_COPY_TO.split(',')[0].trim() : 'info@lunarius.ru', subject: 'Lunarius: проверка отправки писем', text: 'Пробное письмо с сайта lunarius.ru. Если вы его видите, отправка писем работает.' })
        .then((r) => 'ok ' + r).catch((e) => 'error ' + String(e.message || e).slice(0, 300));
    }
  }
  res.json(out);
});
app.post('/api/robokassa', express.urlencoded({ extended: false, limit: '20kb' }), robokassaResult);
app.get('/api/robokassa', robokassaResult);
// --- подписка на гороскоп на месяц
const subs = require('./lib/subs');
const PRm = require('./lib/products');
const { sendMail: sendMailSub } = require('./lib/mailer');
const subSig = (email) => require('crypto').createHmac('sha256', process.env.ROBOKASSA_PASS2 || 'x').update('unsub:' + email).digest('hex').slice(0, 24);
// уведомления сервиса подписок Robokassa: пока записываем состав полей (без значений) и продлеваем по почте при верной подписи
function robokassaSub(req, res) {
  const q = { ...(req.query || {}), ...(req.body || {}) };
  orders.logEvent('sub-notify', String(q.InvId || q.InvoiceID || ''), 'поля: ' + Object.keys(q).join(','));
  const r = orders.checkResult(q);
  const email = String(q.EMail || q.Email || q.email || '').trim().toLowerCase();
  if (r.ok && email) subs.extend(email).then((ok) => orders.logEvent('sub-extend', r.inv, ok ? 'продлено' : 'подписчик не найден')).catch(() => {});
  res.type('text/plain').send('OK' + (q.InvId || ''));
}
app.post('/api/robokassa-sub', express.urlencoded({ extended: false, limit: '20kb' }), robokassaSub);
app.get('/api/robokassa-sub', robokassaSub);
app.get('/api/otpiska', async (req, res) => {
  const email = String(req.query.e || '').trim().toLowerCase();
  if (!email || req.query.s !== subSig(email)) return res.status(403).type('text/plain; charset=utf-8').send('Ссылка недействительна. Напишите нам: info@lunarius.ru');
  const n = await subs.cancel(email).catch(() => 0);
  orders.logEvent('sub-cancel', '', n ? 'отменена' : 'не найдена');
  res.type('text/html; charset=utf-8').send('<meta charset="utf-8"><body style="font-family:sans-serif;padding:40px">' + (n ? 'Подписка на гороскоп на месяц отменена. Новых списаний не будет.' : 'Активной подписки на этот адрес не нашли. Если списание прошло, напишите нам: info@lunarius.ru') + '</body>');
});
async function sendNextMonth(s, year, month) {
  const c = cities[Number(s.city)];
  const person = { name: s.name || '', date: s.date, time: s.time || null, lat: c.la, lon: c.lo, tz: c.tz };
  const r = await PRm.makeMonth(person, [c.n, c.r, c.c].filter(Boolean).join(', '), year, month);
  const link = `https://lunarius.ru/api/otpiska?e=${encodeURIComponent(s.email)}&s=${subSig(s.email)}`;
  await sendMailSub({ to: s.email, subject: `Ваш гороскоп на ${r.monthName} ${year} от Lunarius`,
    text: `${s.name ? s.name + ', здравствуйте!' : 'Здравствуйте!'}\n\nВаш личный гороскоп на ${r.monthName} ${year} во вложении (PDF).${s.plan === 'sub' ? `\n\nОтменить подписку: ${link}` : ''}\n\nLunarius.ru`,
    attachments: [{ name: `Гороскоп-${r.monthName}-Lunarius.pdf`, latinName: `Goroskop-${orders.MLAT[r.monthName] || 'mesyac'}-Lunarius.pdf`, type: 'application/pdf', data: r.pdf }] });
  orders.logEvent('sub-sent', s.inv, `${r.monthName} ${year}`);
}
setInterval(() => { subs.runMonthly(sendNextMonth).catch((e) => console.log('Подписка: ошибка рассылки', e.message || e)); }, 3 * 3600_000).unref();
// служебное: повторная отправка и пример PDF (ключ ADMIN_KEY)
const adminOk = (req) => process.env.ADMIN_KEY && req.query.key === process.env.ADMIN_KEY;
app.get('/api/admin/prognoz', async (req, res) => {
  if (!adminOk(req)) return res.status(404).json({ error: 'Не найдено' });
  const q = req.query;
  const shp = { Shp_email: String(q.email || ''), Shp_name: String(q.name || ''), Shp_date: String(q.date || ''), Shp_time: String(q.time || ''), Shp_city: String(q.city || '') };
  try { res.json(await orders.handlePaid({ inv: String(q.inv || 'manual-' + Date.now()), sum: orders.PRICE, shp }, cities, { force: true })); } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});
app.get('/api/admin/sample', async (req, res) => {
  if (!adminOk(req)) return res.status(404).json({ error: 'Не найдено' });
  try {
    const person = readPerson({ name: req.query.name || '', date: req.query.date || '1990-05-14', time: req.query.time || '', cityId: req.query.city || 20 });
    const c = cities[Number(req.query.city || 20)];
    const r = await require('./lib/prognoz').makePrognoz(person, [c.n, c.r, c.c].filter(Boolean).join(', '));
    res.set('X-Used-AI', r.usedAI ? 'yes' : 'no: ' + encodeURIComponent(r.error || '')).type('application/pdf').send(r.pdf);
  } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

app.get('/api/indexnow-status', (req, res) => res.json(lastIndexNow || { status: 'еще не отправлялось' }));
// Адрес с .html (/natal.html, /blog/x.html, /index.html) 301 на чистый адрес. Файлы подтверждения (yandex_, google, zen_) не трогаем.
app.use((req, res, next) => {
  if ((req.method !== 'GET' && req.method !== 'HEAD') || !req.path.endsWith('.html') || /^\/(yandex_|google|zen_)/.test(req.path)) return next();
  const q = req.originalUrl.indexOf('?');
  const clean = req.path.replace(/(\/index)?\.html$/, '') || '/';
  res.redirect(301, clean + (q === -1 ? '' : req.originalUrl.slice(q)));
});
app.use(stripSlash); // до маршрутов /natal и /privacy, чтобы /natal/ тоже уходил на /natal
app.use(require('./lib/static-gzip')(path.join(__dirname, 'public'), { maxAge: 3600 })); // сжатые HTML, JS, XML
app.get('/natal', (req, res) => res.sendFile(path.join(__dirname, 'public', 'natal.html')));
app.get('/privacy', (req, res) => res.sendFile(path.join(__dirname, 'public', 'privacy.html')));

// --- один адрес на страницу: без слэша на конце.
// Адрес со слэшем (/blog/, /natal/) отдает 301 на адрес без слэша,
// а разделы (/blog, /compat, /signs ...) открываются сразу, без редиректа.
const PUBLIC = path.join(__dirname, 'public');
function stripSlash(req, res, next) {
  if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path === '/' || !req.path.endsWith('/')) return next();
  const q = req.originalUrl.indexOf('?');
  res.redirect(301, '/' + req.path.replace(/^\/+|\/+$/g, '') + (q === -1 ? '' : req.originalUrl.slice(q)));
}
function sectionIndex(req, res, next) {
  if ((req.method !== 'GET' && req.method !== 'HEAD') || !/^\/[a-z0-9-]+$/.test(req.path)) return next();
  res.sendFile(path.join(PUBLIC, req.path.slice(1), 'index.html'), { maxAge: '1h' }, (err) => { if (err) next(); });
}
// --- статья о домах заменена разделом /doma
// раздел гороскопов на 2027 год без общей страницы: ведем на статью о годе
const MOVED = { '/blog/doma-v-natalnoy-karte': '/doma', '/goroskop-na-2027-god': '/blog/god-ognennoy-kozy-2027' };
app.use((req, res, next) => (MOVED[req.path] ? res.redirect(301, MOVED[req.path]) : next()));
app.use(sectionIndex);
app.use('/fonts', express.static(path.join(PUBLIC, 'fonts'), { maxAge: '365d', immutable: true })); // свои шрифты Oswald и Manrope
app.use('/img', express.static(path.join(PUBLIC, 'img'), { maxAge: '30d' })); // картинки знаков меняются редко
app.use(express.static(PUBLIC, { maxAge: '1h', extensions: ['html'], redirect: false }));

// --- пара в обратном порядке: /compat/lev-oven -> /compat/oven-lev
app.get(/^\/compat\/([a-z]+)-([a-z]+)$/, (req, res, next) => {
  const [, a, b] = req.path.match(/^\/compat\/([a-z]+)-([a-z]+)$/);
  require('fs').access(path.join(PUBLIC, 'compat', `${b}-${a}.html`), (err) => (err ? next() : res.redirect(301, `/compat/${b}-${a}`)));
});

// --- все остальное: страница 404 с меню и ссылками на разделы
app.use((req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Не найдено' });
  res.status(404).sendFile(path.join(PUBLIC, '404.html'), (err) => { if (err && !res.headersSent) res.type('text').send('Страница не найдена'); });
});

// --- IndexNow: при запуске на хостинге сообщаем Яндексу и Bing адреса из sitemap.
// Запуск происходит после каждого деплоя, то есть когда страницы могли измениться.
// Ключ лежит в public/<ключ>.txt. Отключить (например, при запуске на своем компьютере): INDEXNOW=off npm start
const INDEXNOW_KEY = '9952f21193d82752bb1c4449964a4d67';
async function pingIndexNow() {
  if (process.env.INDEXNOW === 'off' || process.env.NODE_ENV === 'development') { lastIndexNow = { status: 'отключено' }; return; }
  try {
    const xml = require('fs').readFileSync(path.join(PUBLIC, 'sitemap.xml'), 'utf8');
    const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    if (!urlList.length) return;
    // Яндекс и Bing (через Bing адреса получают и другие участники IndexNow)
    const body = JSON.stringify({ host: 'lunarius.ru', key: INDEXNOW_KEY, keyLocation: `https://lunarius.ru/${INDEXNOW_KEY}.txt`, urlList });
    const engines = { yandex: 'https://yandex.com/indexnow', bing: 'https://www.bing.com/indexnow' };
    const status = {};
    for (const [name, url] of Object.entries(engines)) {
      try {
        const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body });
        status[name] = r.status;
      } catch (e) {
        status[name] = 'ошибка: ' + String(e.message || e);
      }
    }
    lastIndexNow = { at: new Date().toISOString(), status, urls: urlList.length };
    console.log(`IndexNow: отправлено ${urlList.length} адресов, ответы ${JSON.stringify(status)}`);
  } catch (e) {
    lastIndexNow = { at: new Date().toISOString(), error: String(e.message || e) };
    console.log('IndexNow: не удалось отправить', e.message || e);
  }
}
let lastIndexNow = null;

const PORT = Number(process.env.PORT || 3000);
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Спидометр совместимости запущен на порту ${PORT}`);
  setTimeout(pingIndexNow, 30_000).unref(); // даем хостингу переключить трафик на новую версию
});
