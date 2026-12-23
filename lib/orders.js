'use strict';
// Заказы годового прогноза через Robokassa: ссылка на оплату -> ResultURL (подпись Паролем #2)
// -> прогноз (ИИ + PDF) -> письмо покупателю. Данные заказа передаются в параметрах Shp_
// и возвращаются Robokassa в уведомлении, на сервере ничего не хранится.
// Настройки: ROBOKASSA_LOGIN, ROBOKASSA_PASS1, ROBOKASSA_PASS2, ROBOKASSA_HASH (md5 по умолчанию,
// должен совпадать с настройкой магазина), ROBOKASSA_TEST=1 (тестовый режим с тестовыми паролями),
// ROBOKASSA_RECEIPT=1 (передавать состав чека), ORDER_COPY_TO, ADMIN_KEY.
const crypto = require('crypto');
const { makePrognoz, YEAR } = require('./prognoz');
const { sendMail, subscribe } = require('./mailer');

const PRICE = '490.00';
const GIFT_PRICE = '490.00'; // прогноз в подарок: та же цена, что и обычный (решение владелицы 23.12)
const TITLE = `Персональный астрологический прогноз на ${YEAR} год`;
const PAY_URL = 'https://auth.robokassa.ru/Merchant/Index.aspx';
const env = (k) => process.env[k] || '';
const enabled = () => Boolean(env('ROBOKASSA_LOGIN') && env('ROBOKASSA_PASS1') && env('ROBOKASSA_PASS2'));
const hash = (s) => crypto.createHash((env('ROBOKASSA_HASH') || 'md5').toLowerCase()).update(s, 'utf8').digest('hex');

// Shp_-параметры: в подписи по алфавиту, в виде Shp_key=value
const shpPart = (shp) => Object.keys(shp).sort().map((k) => `:${k}=${shp[k]}`).join('');

function createOrder({ person, cityId, email, marketing = false, gift = false }) {
  const sum = gift ? GIFT_PRICE : PRICE;
  const inv = String(Date.now()) + String(crypto.randomInt(100, 999));
  const shp = {
    Shp_city: String(cityId), Shp_date: person.date, Shp_email: email,
    Shp_name: (person.name || '').replace(/[^\p{L}\p{N} .-]/gu, '').slice(0, 40), Shp_time: person.time || '',
  };
  if (marketing) shp.Shp_ad = '1'; // отдельное согласие на рассылку
  if (gift) shp.Shp_gift = '1'; // заказ в подарок (своя цена)
  const params = { MerchantLogin: env('ROBOKASSA_LOGIN'), OutSum: sum, InvId: inv, Description: TITLE, Email: email, Culture: 'ru' };
  let receipt = '';
  if (env('ROBOKASSA_RECEIPT') === '1') {
    receipt = encodeURIComponent(JSON.stringify({ items: [{ name: TITLE, quantity: 1, sum: Number(sum), tax: 'none', payment_method: 'full_payment', payment_object: 'service' }] }));
    params.Receipt = receipt;
  }
  if (env('ROBOKASSA_TEST') === '1') params.IsTest = '1';
  params.SignatureValue = hash(`${params.MerchantLogin}:${sum}:${inv}${receipt ? ':' + receipt : ''}:${env('ROBOKASSA_PASS1')}${shpPart(shp)}`);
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
function fileData(inv, part) { const f = files.get(inv); if (!f || f.status !== 'ready') return null; return part === 'month' ? f.monthPdf || null : f.pdf; }
function fileMonth(inv) { const f = files.get(inv); return f && f.status === 'ready' && f.monthPdf ? f.monthName : null; }

async function handlePaid({ inv, sum, shp }, cities, { force = false } = {}) {
  const need = shp.Shp_gift === '1' ? GIFT_PRICE : PRICE;
  if (Number(sum) + 0.001 < Number(need)) return { skipped: `сумма ${sum}` };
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
  let pdf, monthPdf, monthName, monthAI, usedAI, error, cityName;
  try {
    if (!city || !/^\d{4}-\d{2}-\d{2}$/.test(m.date || '')) throw new Error('в уведомлении нет данных заказа');
    cityName = [city.n, city.r, city.c].filter(Boolean).join(', ');
    const person = { name: m.name, date: m.date, time: m.time || null, lat: city.la, lon: city.lo, tz: city.tz };
    ({ pdf, monthPdf, monthName, monthAI, usedAI, error } = await makePrognoz(person, cityName, (p) => { entry.progress = p; }));
    files.set(inv, { status: 'ready', pdf, monthPdf, monthName, at: Date.now() });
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
    const text = `${hello}\n\nСпасибо за заказ на Lunarius.ru. Ваш личный прогноз на ${YEAR} год во вложении (PDF).${monthPdf ? ` В подарок к нему подробный гороскоп на ${monthName}, второй файл во вложении.` : ''}\n\nПрогноз составлен по вашей натальной карте: дата рождения ${birth}${m.time ? ', время ' + m.time : ''}, ${cityName}.\nЕсли в данных ошибка или файл не открывается, ответьте на это письмо, пришлем исправленный прогноз.\n\nНомер заказа: ${inv}\nСумма: ${Number(sum).toFixed(0)} руб.\n\nLunarius.ru\nИсполнитель: Левинская Валерия Геннадьевна, плательщик НПД, ИНН 780435154510`;
    sendMail({
      to: m.email, bcc: copyTo(),
      subject: `Ваш прогноз на ${YEAR} год от Lunarius`,
      text,
      attachments: [{ name: `Прогноз-${YEAR}-Lunarius.pdf`, latinName: `Prognoz-${YEAR}-Lunarius.pdf`, type: 'application/pdf', data: pdf },
        ...(monthPdf ? [{ name: `Гороскоп-${monthName}-Lunarius.pdf`, latinName: `Goroskop-${MLAT[monthName] || 'mesyac'}-Lunarius.pdf`, type: 'application/pdf', data: monthPdf }] : [])],
    }).then(() => logEvent('mailed', inv, '')).catch((e) => logEvent('mail-error', inv, String(e.message || e).slice(0, 120)));
  }
  return { ready: true, usedAI };
}

const MLAT = { январь: 'yanvar', февраль: 'fevral', март: 'mart', апрель: 'aprel', май: 'may', июнь: 'iyun', июль: 'iyul', август: 'avgust', сентябрь: 'sentyabr', октябрь: 'oktyabr', ноябрь: 'noyabr', декабрь: 'dekabr' };
const copyTo = () => (env('ORDER_COPY_TO') || 'info@lunarius.ru').split(',').map((s) => s.trim()).filter(Boolean);
function notifyOwner(msg) {
  sendMail({ to: copyTo()[0], subject: 'Lunarius: проблема с заказом прогноза', text: msg }).catch((e) => console.log('Письмо владелице не ушло:', e.message || e));
}

module.exports = { enabled, createOrder, checkResult, checkSuccess, handlePaid, fileStatus, fileProgress, fileData, fileMonth, MLAT, logEvent, events, PRICE, GIFT_PRICE, TITLE };
