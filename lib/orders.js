'use strict';
// Заказы годового прогноза: платеж ЮKassa -> уведомление -> прогноз (ИИ + PDF) -> письмо покупателю.
// Данные заказа хранятся в metadata платежа ЮKassa, на сервере ничего не записывается.
// Настройки: YOOKASSA_SHOP_ID, YOOKASSA_SECRET_KEY, ORDER_COPY_TO (копия писем владельцу), ADMIN_KEY.
const crypto = require('crypto');
const { makePrognoz, YEAR } = require('./prognoz');
const { sendMail } = require('./mailer');

const PRICE = '290.00';
const TITLE = `Персональный астрологический прогноз на ${YEAR} год`;
const API = process.env.YOOKASSA_API || 'https://api.yookassa.ru/v3';

const enabled = () => Boolean(process.env.YOOKASSA_SHOP_ID && process.env.YOOKASSA_SECRET_KEY);
const auth = () => 'Basic ' + Buffer.from(`${process.env.YOOKASSA_SHOP_ID}:${process.env.YOOKASSA_SECRET_KEY}`).toString('base64');

async function yk(method, path, body) {
  const headers = { Authorization: auth(), 'Content-Type': 'application/json' };
  if (method === 'POST') headers['Idempotence-Key'] = crypto.randomUUID();
  const r = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30_000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`ЮKassa ${r.status}: ${j.description || JSON.stringify(j).slice(0, 200)}`);
  return j;
}

// заказ на сайте -> id платежа на время сессии (для страницы «спасибо»)
const orders = new Map();
setInterval(() => { const old = Date.now() - 6 * 3600_000; for (const [k, v] of orders) if (v.at < old) orders.delete(k); }, 3600_000).unref();

async function createOrder({ person, cityId, cityName, email }) {
  const oid = crypto.randomBytes(9).toString('base64url');
  const payment = await yk('POST', '/payments', {
    amount: { value: PRICE, currency: 'RUB' },
    capture: true,
    confirmation: { type: 'redirect', return_url: `https://lunarius.ru/prognoz-2027/spasibo?order=${oid}` },
    description: TITLE,
    metadata: {
      product: `prognoz${YEAR}`, oid, email,
      name: person.name || '', date: person.date, time: person.time || '', city: String(cityId), cityName: cityName.slice(0, 120),
    },
  });
  orders.set(oid, { at: Date.now(), paymentId: payment.id });
  return { oid, url: payment.confirmation.confirmation_url };
}

async function orderStatus(oid) {
  const o = orders.get(oid);
  if (!o) return { status: 'unknown' };
  const p = await yk('GET', `/payments/${o.paymentId}`);
  return { status: p.status, done: processed.has(p.id) };
}

// обработка оплаченного платежа (один раз на платеж за время работы сервера)
const processed = new Set();
async function handlePayment(paymentId, cities, { force = false } = {}) {
  const p = await yk('GET', `/payments/${encodeURIComponent(paymentId)}`);
  if (p.status !== 'succeeded' || !p.paid) return { skipped: `статус ${p.status}` };
  if (!p.metadata || p.metadata.product !== `prognoz${YEAR}`) return { skipped: 'не прогноз' };
  if (processed.has(p.id) && !force) return { skipped: 'уже отправлен' };
  processed.add(p.id);
  const m = p.metadata;
  const city = cities[Number(m.city)];
  const person = { name: m.name, date: m.date, time: m.time || null, lat: city.la, lon: city.lo, tz: city.tz };
  try {
    const { pdf, usedAI, error } = await makePrognoz(person, m.cityName);
    const hello = m.name ? `${m.name}, здравствуйте!` : 'Здравствуйте!';
    const birth = m.date.split('-').reverse().join('.');
    const text = `${hello}\n\nСпасибо за заказ на Lunarius.ru. Ваш личный прогноз на ${YEAR} год во вложении (PDF).\n\nПрогноз составлен по вашей натальной карте: дата рождения ${birth}${m.time ? ', время ' + m.time : ''}, ${m.cityName}.\nЕсли в данных ошибка или файл не открывается, ответьте на это письмо, пришлем исправленный прогноз.\n\nНомер платежа: ${p.id}\nСумма: ${p.amount.value} руб.\n\nLunarius.ru\nИсполнитель: Левинская Валерия Геннадьевна, плательщик НПД, ИНН 780435154510`;
    const copy = (process.env.ORDER_COPY_TO || 'info@lunarius.ru').split(',').map((s) => s.trim()).filter(Boolean);
    await sendMail({
      to: m.email, bcc: copy,
      subject: `Ваш прогноз на ${YEAR} год от Lunarius`,
      text,
      attachments: [{ name: `Прогноз-${YEAR}-Lunarius.pdf`, type: 'application/pdf', data: pdf }],
    });
    console.log(`Прогноз отправлен: платеж ${p.id}, ИИ: ${usedAI ? 'да' : 'нет (' + error + ')'}`);
    if (!usedAI) notifyOwner(`Прогноз по платежу ${p.id} ушел без ИИ (запасной текст): ${error}`);
    return { sent: true, usedAI };
  } catch (e) {
    processed.delete(p.id);
    console.log('Ошибка заказа', p.id, e.message || e);
    notifyOwner(`Не удалось отправить прогноз по платежу ${p.id} на ${m.email}: ${e.message || e}. Повторить: /api/admin/prognoz?payment=${p.id}&key=...`);
    throw e;
  }
}

function notifyOwner(msg) {
  const to = (process.env.ORDER_COPY_TO || 'info@lunarius.ru').split(',')[0].trim();
  sendMail({ to, subject: 'Lunarius: проблема с заказом прогноза', text: msg }).catch((e) => console.log('Письмо владелице не ушло:', e.message || e));
}

module.exports = { enabled, createOrder, orderStatus, handlePayment, PRICE, TITLE };
