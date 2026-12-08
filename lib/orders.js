'use strict';
// Заказы годового прогноза через Robokassa: ссылка на оплату -> ResultURL (подпись Паролем #2)
// -> прогноз (ИИ + PDF) -> письмо покупателю. Данные заказа передаются в параметрах Shp_
// и возвращаются Robokassa в уведомлении, на сервере ничего не хранится.
// Настройки: ROBOKASSA_LOGIN, ROBOKASSA_PASS1, ROBOKASSA_PASS2, ROBOKASSA_HASH (md5 по умолчанию,
// должен совпадать с настройкой магазина), ROBOKASSA_TEST=1 (тестовый режим с тестовыми паролями),
// ROBOKASSA_RECEIPT=1 (передавать состав чека), ORDER_COPY_TO, ADMIN_KEY.
const crypto = require('crypto');
const { makePrognoz, YEAR } = require('./prognoz');
const { sendMail } = require('./mailer');

const PRICE = '290.00';
const TITLE = `Персональный астрологический прогноз на ${YEAR} год`;
const PAY_URL = 'https://auth.robokassa.ru/Merchant/Index.aspx';
const env = (k) => process.env[k] || '';
const enabled = () => Boolean(env('ROBOKASSA_LOGIN') && env('ROBOKASSA_PASS1') && env('ROBOKASSA_PASS2'));
const hash = (s) => crypto.createHash((env('ROBOKASSA_HASH') || 'md5').toLowerCase()).update(s, 'utf8').digest('hex');

// Shp_-параметры: в подписи по алфавиту, в виде Shp_key=value
const shpPart = (shp) => Object.keys(shp).sort().map((k) => `:${k}=${shp[k]}`).join('');

function createOrder({ person, cityId, email }) {
  const inv = String(Date.now()) + String(crypto.randomInt(100, 999));
  const shp = {
    Shp_city: String(cityId), Shp_date: person.date, Shp_email: email,
    Shp_name: (person.name || '').replace(/[^\p{L}\p{N} .-]/gu, '').slice(0, 40), Shp_time: person.time || '',
  };
  const params = { MerchantLogin: env('ROBOKASSA_LOGIN'), OutSum: PRICE, InvId: inv, Description: TITLE, Email: email, Culture: 'ru' };
  let receipt = '';
  if (env('ROBOKASSA_RECEIPT') === '1') {
    receipt = encodeURIComponent(JSON.stringify({ items: [{ name: TITLE, quantity: 1, sum: Number(PRICE), tax: 'none', payment_method: 'full_payment', payment_object: 'service' }] }));
    params.Receipt = receipt;
  }
  if (env('ROBOKASSA_TEST') === '1') params.IsTest = '1';
  params.SignatureValue = hash(`${params.MerchantLogin}:${PRICE}:${inv}${receipt ? ':' + receipt : ''}:${env('ROBOKASSA_PASS1')}${shpPart(shp)}`);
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

const processed = new Set();
async function handlePaid({ inv, sum, shp }, cities, { force = false } = {}) {
  if (Number(sum) + 0.001 < Number(PRICE)) return { skipped: `сумма ${sum}` };
  if (processed.has(inv) && !force) return { skipped: 'уже отправлен' };
  processed.add(inv);
  const m = { email: shp.Shp_email, name: shp.Shp_name || '', date: shp.Shp_date, time: shp.Shp_time || '', city: shp.Shp_city };
  const city = cities[Number(m.city)];
  try {
    if (!city || !m.email || !/^\d{4}-\d{2}-\d{2}$/.test(m.date || '')) throw new Error('в уведомлении нет данных заказа');
    const cityName = [city.n, city.r, city.c].filter(Boolean).join(', ');
    const person = { name: m.name, date: m.date, time: m.time || null, lat: city.la, lon: city.lo, tz: city.tz };
    const { pdf, usedAI, error } = await makePrognoz(person, cityName);
    const hello = m.name ? `${m.name}, здравствуйте!` : 'Здравствуйте!';
    const birth = m.date.split('-').reverse().join('.');
    const text = `${hello}\n\nСпасибо за заказ на Lunarius.ru. Ваш личный прогноз на ${YEAR} год во вложении (PDF).\n\nПрогноз составлен по вашей натальной карте: дата рождения ${birth}${m.time ? ', время ' + m.time : ''}, ${cityName}.\nЕсли в данных ошибка или файл не открывается, ответьте на это письмо, пришлем исправленный прогноз.\n\nНомер заказа: ${inv}\nСумма: ${sum} руб.\n\nLunarius.ru\nИсполнитель: Левинская Валерия Геннадьевна, плательщик НПД, ИНН 780435154510`;
    await sendMail({
      to: m.email, bcc: copyTo(),
      subject: `Ваш прогноз на ${YEAR} год от Lunarius`,
      text,
      attachments: [{ name: `Прогноз-${YEAR}-Lunarius.pdf`, type: 'application/pdf', data: pdf }],
    });
    console.log(`Прогноз отправлен: заказ ${inv}, ИИ: ${usedAI ? 'да' : 'нет (' + error + ')'}`);
    logEvent('sent', inv, usedAI ? 'ИИ' : 'шаблон: ' + String(error).slice(0, 120));
    if (!usedAI) notifyOwner(`Прогноз по заказу ${inv} ушел без ИИ (запасной текст): ${error}`);
    return { sent: true, usedAI };
  } catch (e) {
    processed.delete(inv);
    console.log('Ошибка заказа', inv, e.message || e);
    logEvent('error', inv, String(e.message || e).slice(0, 200));
    const again = `/api/admin/prognoz?key=...&email=${encodeURIComponent(m.email || '')}&date=${m.date}&time=${m.time}&city=${m.city}&name=${encodeURIComponent(m.name)}&inv=${inv}`;
    notifyOwner(`Не удалось отправить прогноз по заказу ${inv} (оплачен ${sum} руб.) на ${m.email}: ${e.message || e}.\nДанные: ${m.name} ${m.date} ${m.time} город ${m.city}.\nПовторить: https://lunarius.ru${again}`);
    throw e;
  }
}

const copyTo = () => (env('ORDER_COPY_TO') || 'info@lunarius.ru').split(',').map((s) => s.trim()).filter(Boolean);
function notifyOwner(msg) {
  sendMail({ to: copyTo()[0], subject: 'Lunarius: проблема с заказом прогноза', text: msg }).catch((e) => console.log('Письмо владелице не ушло:', e.message || e));
}

module.exports = { enabled, createOrder, checkResult, checkSuccess, handlePaid, logEvent, events, PRICE, TITLE };
