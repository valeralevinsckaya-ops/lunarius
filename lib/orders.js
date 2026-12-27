'use strict';
// Заказы годового прогноза через Robokassa: ссылка на оплату -> ResultURL (подпись Паролем #2)
// -> прогноз (ИИ + PDF) -> письмо покупателю. Данные заказа передаются в параметрах Shp_
// и возвращаются Robokassa в уведомлении, на сервере ничего не хранится. Почта, имя и продукт заказа
// сразу передаются в Unisender для писем после заказа (lib/leads.js).
// Настройки: ROBOKASSA_LOGIN, ROBOKASSA_PASS1, ROBOKASSA_PASS2, ROBOKASSA_HASH (md5 по умолчанию,
// должен совпадать с настройкой магазина), ROBOKASSA_TEST=1 (тестовый режим с тестовыми паролями),
// ROBOKASSA_RECEIPT=1 (передавать состав чека), ORDER_COPY_TO, ADMIN_KEY.
const crypto = require('crypto');
const { makePrognoz, YEAR } = require('./prognoz');
const { sendMail, subscribe } = require('./mailer');
const PR = require('./products');
const subs = require('./subs');
const leads = require('./leads');

const PRICE = '490.00';
const GIFT_PRICE = '490.00';
const BUNDLE_PRICE = '990.00'; // набор: прогноз на 2027 + расшифровка натальной карты (решение владелицы 25.12)
const BUNDLE_TITLE = 'Прогноз на 2027 год и расшифровка натальной карты'; // прогноз в подарок: та же цена, что и обычный (решение владелицы 23.12)
const TITLE = `Персональный астрологический прогноз на ${YEAR} год`;
const PAY_URL = 'https://auth.robokassa.ru/Merchant/Index.aspx';
const env = (k) => process.env[k] || '';
const enabled = () => Boolean(env('ROBOKASSA_LOGIN') && env('ROBOKASSA_PASS1') && env('ROBOKASSA_PASS2'));
const hash = (s) => crypto.createHash((env('ROBOKASSA_HASH') || 'md5').toLowerCase()).update(s, 'utf8').digest('hex');

// Shp_-параметры: в подписи по алфавиту, в виде Shp_key=value
const shpPart = (shp) => Object.keys(shp).sort().map((k) => `:${k}=${shp[k]}`).join('');

function createOrder({ product = 'prognoz', person, cityId, email, marketing = false, gift = false, bundle = false, person2 = null, cityId2 = null, ev = '', from = '', months = 3, ym = '' }) {
  const prod = product === 'prognoz' ? null : PR.PRODUCTS[product];
  if (product !== 'prognoz' && !prod) throw new Error('неизвестный продукт');
  const isBundle = !prod && bundle === true;
  const sum = prod ? prod.price : (isBundle ? BUNDLE_PRICE : (gift ? GIFT_PRICE : PRICE));
  const title = prod ? prod.title : (isBundle ? BUNDLE_TITLE : TITLE);
  const inv = String(Date.now()) + String(crypto.randomInt(100, 999));
  const clip = (x) => (x || '').replace(/[^\p{L}\p{N} .-]/gu, '').slice(0, 40);
  const shp = {
    Shp_city: String(cityId), Shp_date: person.date, Shp_email: email,
    Shp_name: clip(person.name), Shp_time: person.time || '',
  };
  if (prod) shp.Shp_p = product;
  if (product === 'pair') Object.assign(shp, { Shp_city2: String(cityId2), Shp_date2: person2.date, Shp_name2: clip(person2.name), Shp_time2: person2.time || '' });
  if (product === 'date') Object.assign(shp, { Shp_ev: ev, Shp_from: from, Shp_per: String(months || 3) });
  if (product === 'month') shp.Shp_ym = ym;
  if (marketing) shp.Shp_ad = '1'; // отдельное согласие на рассылку
  if (gift && !prod) shp.Shp_gift = '1'; // заказ в подарок (своя цена)
  if (isBundle) shp.Shp_b = '1'; // набор: второй PDF с расшифровкой натальной карты
  const params = { MerchantLogin: env('ROBOKASSA_LOGIN'), OutSum: sum, InvId: inv, Description: title, Email: email, Culture: 'ru' };
  let receipt = '';
  if (env('ROBOKASSA_RECEIPT') === '1') {
    receipt = encodeURIComponent(JSON.stringify({ items: [{ name: title, quantity: 1, sum: Number(sum), tax: 'none', payment_method: 'full_payment', payment_object: 'service' }] }));
    params.Receipt = receipt;
  }
  if (env('ROBOKASSA_TEST') === '1') params.IsTest = '1';
  params.SignatureValue = hash(`${params.MerchantLogin}:${sum}:${inv}${receipt ? ':' + receipt : ''}:${env('ROBOKASSA_PASS1')}${shpPart(shp)}`);
  const leadKey = prod ? product : (isBundle ? 'bundle' : 'prognoz');
  // письма после заказа: контакт в список ожидания оплаты, через час Unisender напомнит
  leads.created({ inv, email, name: shp.Shp_name, key: leadKey, gift: gift && !prod })
    .catch((e) => logEvent('lead-error', inv, String(e.message || e).slice(0, 120)));
  // согласие на рассылку отмечено: почта попадает в список рассылки сразу, еще до оплаты (метка zakaz-<продукт>)
  if (marketing && email && env('UNISENDER_KEY') && env('UNISENDER_MARKETING_LIST')) {
    subscribe({ email, name: gift && !prod ? '' : shp.Shp_name, listId: env('UNISENDER_MARKETING_LIST'), tags: 'zakaz-' + leadKey })
      .then(() => logEvent('subscribed-order', inv, '')).catch((e) => logEvent('subscribe-error', inv, String(e.message || e).slice(0, 120)));
  }
  const qs = new URLSearchParams({ ...params, ...shp });
  return { oid: inv, url: `${PAY_URL}?${qs}` };
}

// уведомление ResultURL: проверяем подпись Паролем #2, отвечаем OK<InvId>
function checkResult(q) {
  const shp = {};
  for (const [k, v] of Object.entries(q)) if (/^shp_/i.test(k)) shp[k] = String(v);
  const mine = hash(`${q.OutSum}:${q.InvId}:${env('ROBOKASSA_PASS2')}${shpPart(shp)}`);
  const ok = String(q.SignatureValue || '').toLowerCase() === mine.toLowerCase();
  return { ok, inv: String(q.InvId || ''), sum: String(q.OutSum || ''), shp };
}

// подтверждение по Success URL (подпись Паролем #1): запасной путь, если ResultURL не пришел
function checkSuccess(q) {
  const shp = {};
  for (const [k, v] of Object.entries(q)) if (/^shp_/i.test(k)) shp[k] = String(v);
  const mine = hash(`${q.OutSum}:${q.InvId}:${env('ROBOKASSA_PASS1')}${shpPart(shp)}`);
  const ok = String(q.SignatureValue || '').toLowerCase() === mine.toLowerCase();
  return { ok, inv: String(q.InvId || ''), sum: String(q.OutSum || ''), shp };
}

// последние события оплаты (без персональных данных) для проверки настройки
const events = [];
function logEvent(kind, inv, info) {
  events.unshift({ at: new Date().toISOString(), kind, inv, info });
  events.length = Math.min(events.length, 20);
}

// готовые прогнозы в памяти: покупатель скачивает PDF на странице «спасибо».
// Если сервер перезапустился, прогноз по подписанным параметрам строится заново.
const subscribed = new Set();
const files = new Map(); // inv -> { status: 'pending'|'ready'|'error', pdf, at, error }
setInterval(() => { const old = Date.now() - 48 * 3600_000; for (const [k, v] of files) if (v.at < old) files.delete(k); }, 3600_000).unref();

function fileStatus(inv) { const f = files.get(inv); return f ? f.status : 'none'; }
function fileProgress(inv) { const f = files.get(inv); return f ? { progress: f.progress || 0, startedAt: f.startedAt || f.at } : { progress: 0 }; }
function fileData(inv, part) { const f = files.get(inv); if (!f || f.status !== 'ready') return null; return part === 'month' ? f.monthPdf || null : part === 'natal' ? f.natalPdf || null : f.pdf; }
function fileNatal(inv) { const f = files.get(inv); return Boolean(f && f.status === 'ready' && f.natalPdf); }
function fileMonth(inv) { const f = files.get(inv); return f && f.status === 'ready' && f.monthPdf ? f.monthName : null; }

async function handlePaid({ inv, sum, shp }, cities, opts = {}) {
  if (shp.Shp_p) return handleProduct({ inv, sum, shp }, cities, opts);
  const { force = false } = opts;
  const bundle = shp.Shp_b === '1';
  const need = bundle ? BUNDLE_PRICE : (shp.Shp_gift === '1' ? GIFT_PRICE : PRICE);
  if (Number(sum) + 0.001 < Number(need)) return { skipped: `сумма ${sum}` };
  leads.paid(inv, shp).catch((e) => logEvent('lead-error', inv, String(e.message || e).slice(0, 120)));
  const cur = files.get(inv);
  if (cur && !force && (cur.status === 'pending' || cur.status === 'ready')) return { skipped: cur.status };
  const entry = { status: 'pending', at: Date.now(), startedAt: Date.now(), progress: 5 };
  files.set(inv, entry);
  const m = { email: shp.Shp_email, name: shp.Shp_name || '', date: shp.Shp_date, time: shp.Shp_time || '', city: shp.Shp_city };
  // подписка на рассылку только при отдельном согласии покупателя
  if (shp.Shp_ad === '1' && m.email && env('UNISENDER_KEY') && env('UNISENDER_MARKETING_LIST') && !subscribed.has(inv)) {
    subscribed.add(inv);
    subscribe({ email: m.email, name: m.name, listId: env('UNISENDER_MARKETING_LIST'), tags: 'prognoz-2027' })
      .then(() => logEvent('subscribed', inv, '')).catch((e) => logEvent('subscribe-error', inv, String(e.message || e).slice(0, 120)));
  }
  const city = cities[Number(m.city)];
  let pdf, monthPdf, monthName, monthAI, usedAI, error, cityName, natalPdf = null;
  try {
    if (!city || !/^\d{4}-\d{2}-\d{2}$/.test(m.date || '')) throw new Error('в уведомлении нет данных заказа');
    cityName = [city.n, city.r, city.c].filter(Boolean).join(', ');
    const person = { name: m.name, date: m.date, time: m.time || null, lat: city.la, lon: city.lo, tz: city.tz };
    ({ pdf, monthPdf, monthName, monthAI, usedAI, error } = await makePrognoz(person, cityName, (p) => { entry.progress = bundle ? Math.round(p * 0.75) : p; }));
    if (bundle) {
      // набор: вторым файлом расшифровка натальной карты по тем же данным
      entry.progress = 80;
      try { natalPdf = (await PR.makeNatal(person, cityName)).pdf; }
      catch (e) { logEvent('error', inv, 'набор, натальная карта: ' + String(e.message || e).slice(0, 160)); notifyOwner(`Заказ ${inv} (набор): прогноз готов, а расшифровка натальной карты не собралась: ${e.message || e}. Нужно отправить ее вручную.`); }
    }
    files.set(inv, { status: 'ready', pdf, monthPdf, monthName, natalPdf, at: Date.now() });
    console.log(`Прогноз готов: заказ ${inv}, ИИ: ${usedAI ? 'да' : 'нет (' + error + ')'}`);
    logEvent('ready', inv, (usedAI ? 'ИИ' : 'шаблон: ' + String(error).slice(0, 120)) + (monthPdf ? `; месяц: ${monthName}, ${monthAI ? 'ИИ' : 'шаблон'}` : '; месяц: нет'));
  } catch (e) {
    files.set(inv, { status: 'error', at: Date.now(), error: String(e.message || e) });
    console.log('Ошибка заказа', inv, e.message || e);
    logEvent('error', inv, String(e.message || e).slice(0, 200));
    return { error: String(e.message || e) };
  }
  // письмо с копией: если почта недоступна, прогноз все равно скачивается на сайте
  if (m.email && (env('SMTP_PASS') || env('UNISENDER_KEY'))) {
    const hello = m.name ? `${m.name}, здравствуйте!` : 'Здравствуйте!';
    const birth = m.date.split('-').reverse().join('.');
    const text = `${hello}\n\nСпасибо за заказ на Lunarius.ru. Ваш личный прогноз на ${YEAR} год во вложении (PDF).${natalPdf ? ' Расшифровка вашей натальной карты тоже во вложении, отдельным файлом.' : ''}${monthPdf ? ` В подарок к прогнозу подробный гороскоп на ${monthName}, еще один файл во вложении.` : ''}\n\nПрогноз составлен по вашей натальной карте: дата рождения ${birth}${m.time ? ', время ' + m.time : ''}, ${cityName}.\nЕсли в данных ошибка или файл не открывается, ответьте на это письмо, пришлем исправленный прогноз.\n\nНомер заказа: ${inv}\nСумма: ${Number(sum).toFixed(0)} руб.\n\nLunarius.ru\nИсполнитель: Левинская Валерия Геннадьевна, плательщик НПД, ИНН 780435154510`;
    sendMail({
      to: m.email, bcc: copyTo(),
      subject: natalPdf ? `Ваш прогноз на ${YEAR} год и расшифровка натальной карты от Lunarius` : `Ваш прогноз на ${YEAR} год от Lunarius`,
      text,
      attachments: [{ name: `Прогноз-${YEAR}-Lunarius.pdf`, latinName: `Prognoz-${YEAR}-Lunarius.pdf`, type: 'application/pdf', data: pdf },
        ...(natalPdf ? [{ name: 'Натальная-карта-Lunarius.pdf', latinName: 'Natalnaya-karta-Lunarius.pdf', type: 'application/pdf', data: natalPdf }] : []),
        ...(monthPdf ? [{ name: `Гороскоп-${monthName}-Lunarius.pdf`, latinName: `Goroskop-${MLAT[monthName] || 'mesyac'}-Lunarius.pdf`, type: 'application/pdf', data: monthPdf }] : [])],
    }).then(() => logEvent('mailed', inv, '')).catch((e) => logEvent('mail-error', inv, String(e.message || e).slice(0, 120)));
  }
  return { ready: true, usedAI };
}


// ---------- новые продукты: совместимость пары, расшифровка карты, подбор даты, гороскоп на месяц
const cityLine = (c) => [c.n, c.r, c.c].filter(Boolean).join(', ');
const toPerson = (name, date, time, c) => ({ name: name || '', date, time: time || null, lat: c.la, lon: c.lo, tz: c.tz });
async function handleProduct({ inv, sum, shp }, cities, { force = false } = {}) {
  const key = shp.Shp_p, prod = PR.PRODUCTS[key];
  if (!prod) return { skipped: 'продукт ' + key };
  if (Number(sum) + 0.001 < Number(prod.price)) return { skipped: `сумма ${sum}` };
  leads.paid(inv, shp).catch((e) => logEvent('lead-error', inv, String(e.message || e).slice(0, 120)));
  const cur = files.get(inv);
  if (cur && !force && (cur.status === 'pending' || cur.status === 'ready')) return { skipped: cur.status };
  const entry = { status: 'pending', at: Date.now(), startedAt: Date.now(), progress: 10, product: key };
  files.set(inv, entry);
  if (shp.Shp_ad === '1' && shp.Shp_email && env('UNISENDER_KEY') && env('UNISENDER_MARKETING_LIST') && !subscribed.has(inv)) {
    subscribed.add(inv);
    subscribe({ email: shp.Shp_email, name: shp.Shp_name, listId: env('UNISENDER_MARKETING_LIST'), tags: 'lunarius-' + key })
      .then(() => logEvent('subscribed', inv, '')).catch((e) => logEvent('subscribe-error', inv, String(e.message || e).slice(0, 120)));
  }
  let r, label = '', cityName = '';
  try {
    const c1 = cities[Number(shp.Shp_city)];
    if (!c1 || !/^\d{4}-\d{2}-\d{2}$/.test(shp.Shp_date || '')) throw new Error('в уведомлении нет данных заказа');
    cityName = cityLine(c1);
    const p1 = toPerson(shp.Shp_name, shp.Shp_date, shp.Shp_time, c1);
    if (key === 'pair') {
      const c2 = cities[Number(shp.Shp_city2)];
      if (!c2 || !/^\d{4}-\d{2}-\d{2}$/.test(shp.Shp_date2 || '')) throw new Error('нет данных партнера');
      r = await PR.makePair(p1, toPerson(shp.Shp_name2, shp.Shp_date2, shp.Shp_time2, c2), cityName, cityLine(c2));
      label = `пара: ${shp.Shp_name || 'вы'} и ${shp.Shp_name2 || 'партнер'}`;
    } else if (key === 'natal') {
      r = await PR.makeNatal(p1, cityName);
    } else if (key === 'date') {
      if (!PR.EVENTS[shp.Shp_ev] || !/^\d{4}-\d{2}-\d{2}$/.test(shp.Shp_from || '')) throw new Error('нет события или даты начала');
      r = await PR.makeDate(p1, cityName, shp.Shp_ev, shp.Shp_from, [1, 3, 6].includes(Number(shp.Shp_per)) ? Number(shp.Shp_per) : 3);
      label = PR.EVENTS[shp.Shp_ev].title;
    } else if (key === 'month') {
      // разовая покупка гороскопа на выбранный месяц, без подписки
      const m = /^(\d{4})-(\d{2})$/.exec(shp.Shp_ym || '');
      const { year, month } = m ? { year: Number(m[1]), month: Number(m[2]) - 1 } : PR.firstMonth();
      r = await PR.makeMonth(p1, cityName, year, month);
      label = `${r.monthName} ${year}`;
    } else {
      const { year, month } = PR.firstMonth();
      r = await PR.makeMonth(p1, cityName, year, month);
      label = `${r.monthName} ${year}`;
      // подписчики: следующие месяцы отправляет subs.js
      subs.register({ inv, plan: key, email: shp.Shp_email, name: shp.Shp_name, date: shp.Shp_date, time: shp.Shp_time, city: shp.Shp_city, year, month })
        .then(() => logEvent('sub-saved', inv, key)).catch((e) => logEvent('sub-error', inv, String(e.message || e).slice(0, 160)));
    }
    files.set(inv, { status: 'ready', pdf: r.pdf, at: Date.now(), product: key, label });
    logEvent('ready', inv, `${key}: ${r.usedAI ? 'ИИ' : 'без ИИ' + (r.error ? ' (' + String(r.error).slice(0, 80) + ')' : '')}`);
  } catch (e) {
    files.set(inv, { status: 'error', at: Date.now(), error: String(e.message || e), product: key });
    console.log('Ошибка заказа', inv, e.message || e);
    logEvent('error', inv, `${key}: ` + String(e.message || e).slice(0, 200));
    return { error: String(e.message || e) };
  }
  if (shp.Shp_email && (env('SMTP_PASS') || env('UNISENDER_KEY'))) {
    const hello = shp.Shp_name ? `${shp.Shp_name}, здравствуйте!` : 'Здравствуйте!';
    const extra = key === 'sub' ? '\n\nПодписка: следующий гороскоп придет в конце месяца. Отменить подписку можно в любой момент, ответив на это письмо.'
      : key === 'year12' ? '\n\nГороскоп на каждый следующий месяц придет на эту почту в конце предыдущего месяца, всего 12 гороскопов.' : '';
    const text = `${hello}\n\nСпасибо за заказ на Lunarius.ru. ${prod.short}${label ? ` (${label})` : ''} во вложении (PDF).${extra}\n\nЕсли в данных ошибка или файл не открывается, ответьте на это письмо, пришлем исправленный файл.\n\nНомер заказа: ${inv}\nСумма: ${Number(sum).toFixed(0)} руб.\n\nLunarius.ru\nИсполнитель: Левинская Валерия Геннадьевна, плательщик НПД, ИНН 780435154510`;
    sendMail({ to: shp.Shp_email, bcc: copyTo(), subject: `${prod.short}: ваш PDF от Lunarius`, text,
      attachments: [{ name: `${prod.fileRu}-Lunarius.pdf`, latinName: `${prod.file}-Lunarius.pdf`, type: 'application/pdf', data: r.pdf }] })
      .then(() => logEvent('mailed', inv, key)).catch((e) => logEvent('mail-error', inv, String(e.message || e).slice(0, 120)));
  }
  return { ready: true, usedAI: r.usedAI };
}
function fileProduct(inv) { const f = files.get(inv); return f ? f.product || 'prognoz' : null; }

const MLAT = { январь: 'yanvar', февраль: 'fevral', март: 'mart', апрель: 'aprel', май: 'may', июнь: 'iyun', июль: 'iyul', август: 'avgust', сентябрь: 'sentyabr', октябрь: 'oktyabr', ноябрь: 'noyabr', декабрь: 'dekabr' };
const copyTo = () => (env('ORDER_COPY_TO') || 'info@lunarius.ru').split(',').map((s) => s.trim()).filter(Boolean);
function notifyOwner(msg) {
  sendMail({ to: copyTo()[0], subject: 'Lunarius: проблема с заказом прогноза', text: msg }).catch((e) => console.log('Письмо владелице не ушло:', e.message || e));
}

leads.setup({ log: logEvent, prices: { prognoz: PRICE, bundle: BUNDLE_PRICE, ...Object.fromEntries(Object.entries(PR.PRODUCTS).map(([k, v]) => [k, v.price])) } });

module.exports = { leads, fileProduct, PRODUCTS: PR.PRODUCTS, enabled, createOrder, checkResult, checkSuccess, handlePaid, fileStatus, fileProgress, fileData, fileMonth, fileNatal, MLAT, logEvent, events, PRICE, GIFT_PRICE, BUNDLE_PRICE, TITLE };
