// Оплаты Robokassa в Google Таблицу «Lunarius: расходы и Директ», лист «Robokassa: оплаты».
// Сервер шлет строку в веб-приложение Apps Script (doPost) после подтвержденного ResultURL.
// Персональных данных не передаем: только номер заказа, продукт, суммы, комиссию и способ оплаты.
'use strict';
const HOOK_URL = process.env.SHEETS_HOOK_URL || 'https://script.google.com/macros/s/AKfycbwAE7lPqbBedGzMGwtnfNaFrMHcT9zfdYFqlQ_omas6IDKx-UK_-kotgJILuFGvO2mZ/exec';
const HOOK_KEY = process.env.SHEETS_HOOK_KEY || 'VfzmTBEXWrcNGctm3UPlLt9Zq7PAPXw0';
const TITLES = {
  pair: 'Совместимость пары', natal: 'Расшифровка натальной карты', date: 'Подбор удачной даты',
  month: 'Гороскоп на месяц', sub: 'Подписка на месяц', year12: 'Гороскоп на 12 месяцев',
};
function productOf(shp) {
  const p = shp.Shp_p || shp.shp_p;
  if (p) return TITLES[p] || p;
  if ((shp.Shp_b || shp.shp_b) === '1') return 'Набор: прогноз на 2027 + натальная карта';
  if ((shp.Shp_gift || shp.shp_gift) === '1') return 'Прогноз на 2027 в подарок';
  return 'Прогноз на 2027';
}
const sent = new Set();
function logPayment(q, r) {
  if (!HOOK_URL || !r || !r.inv || sent.has(r.inv)) return;
  sent.add(r.inv);
  const body = {
    key: HOOK_KEY,
    inv: r.inv,
    at: new Date().toISOString(),
    product: productOf(r.shp || {}),
    sum: Number(r.sum) || 0,
    fee: q.Fee !== undefined && q.Fee !== '' ? Number(q.Fee) : null,
    method: String(q.PaymentMethod || q.IncCurrLabel || ''),
    test: process.env.ROBOKASSA_TEST === '1' || String(q.IsTest || '') === '1',
  };
  fetch(HOOK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), redirect: 'follow' })
    .then((res) => { if (!res.ok) console.log('Таблица оплат: ответ', res.status); })
    .catch((e) => console.log('Таблица оплат: ошибка', String(e.message || e)));
}
module.exports = { logPayment, productOf };
