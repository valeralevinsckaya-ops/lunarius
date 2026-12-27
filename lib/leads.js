'use strict';
// Письма после заказа (решение владелицы 27.12.2026, тексты: claude/lunarius-email.md в проекте).
// 1. Заполнил форму и не оплатил: через 60 минут одно напоминание.
// 2. Оплатил: через 24 часа одно письмо с просьбой об отзыве; блок допродажи только тем,
//    кто отметил согласие на рассылку (Shp_ad=1).
// В каждой цепочке одно письмо, повторов нет. Подарочным заказам допродажу не шлем.
// Хранение: почта, имя, продукт и отметки времени, не дольше 48 часов. С хранилищем S3
// (те же переменные, что в subs.js) записи переживают перезапуск сервера; без него живут
// в памяти, и при перезапуске (каждый деплой) несработавшие письма теряются.
// Выключить: FOLLOWUP=off.
const { sendMail } = require('./mailer');
const { s3, hasS3 } = require('./subs');

const HOUR = 3600_000;
const REMIND_AFTER = 1 * HOUR, REMIND_UNTIL = 6 * HOUR;
const ASK_AFTER = 24 * HOUR, ASK_UNTIL = 47 * HOUR;
const KEEP = 48 * HOUR;
const SITE = 'https://lunarius.ru';

// nom: «как вам …», acc: «вы получили …»
const P = {
  prognoz: { name: 'Прогноз на 2027 год', nom: 'прогноз на 2027 год', acc: 'прогноз на 2027 год', url: '/prognoz-2027', up: 'natal',
    points: ['календарь года на одном листе: удачные и напряженные дни, ретроградный Меркурий, затмения', 'лучшие месяцы для любви, работы, денег и отпуска', 'гороскоп на январь в подарок'] },
  bundle: { name: 'Набор: прогноз на 2027 год и расшифровка натальной карты', nom: 'прогноз и расшифровка натальной карты', acc: 'прогноз и расшифровку натальной карты', url: '/prognoz-2027?nabor=1', up: 'pair',
    points: ['прогноз с календарем года и лучшими месяцами', 'расшифровка карты: характер, сильные стороны, любовь и деньги', 'гороскоп на январь в подарок'] },
  natal: { name: 'Расшифровка натальной карты', nom: 'расшифровка натальной карты', acc: 'расшифровку натальной карты', url: '/rasshifrovka-natalnoy-karty', up: 'prognoz',
    points: ['около 12 страниц', 'таблицы планет, домов и аспектов', 'разбор сфер жизни с разделом «Что делать»'] },
  pair: { name: 'Совместимость пары', nom: 'разбор совместимости', acc: 'разбор совместимости', url: '/sovmestimost-pary', up: 'date',
    points: ['оценка пары по 6 сферам', 'что вас держит и над чем работать', '8 главных связей между картами'] },
  date: { name: 'Подбор удачной даты', nom: 'подбор даты', acc: 'подбор удачной даты', url: '/podbor-daty', up: 'prognoz',
    points: ['5 лучших дат под событие', 'по каждой дате: что помогает и что учесть', 'даты, которых стоит избегать'] },
  month: { name: 'Гороскоп на месяц', nom: 'гороскоп на месяц', acc: 'гороскоп на месяц', url: '/goroskop-na-mesyac', up: 'prognoz',
    points: ['календарь месяца с лучшими днями', 'разбор неделя за неделей', 'любовь, работа, деньги и энергия'] },
};
// блок допродажи: текст зависит от купленного продукта, кнопка ведет на P[up]
const UPSELL = {
  prognoz: { text: 'Прогноз показывает, что ждет в 2027 году. Расшифровка натальной карты объясняет, почему: характер, сильные стороны, стиль в любви и в деньгах. Около 12 страниц, данные рождения те же.', btn: 'Получить расшифровку за' },
  bundle: { text: 'Два отчета рассказали о вас. Третий расскажет о вас двоих: оценка пары по 6 сферам, что вас держит и над чем работать. Понадобится дата рождения партнера.', btn: 'Разобрать пару за' },
  natal: { text: 'Расшифровка описала характер. Прогноз покажет, как карта сработает в 2027 году: календарь года на одном листе и лучшие месяцы для любви, работы, денег и отпуска. Данные рождения те же.', btn: 'Получить прогноз за' },
  pair: { text: 'Планируете свадьбу, переезд или важный разговор? Подберем 5 лучших дат на 1, 3 или 6 месяцев и объясним, чем хороша каждая.', btn: 'Подобрать дату за' },
  date: { text: 'Дату под одно событие вы выбрали. Прогноз покажет весь 2027 год: удачные и напряженные дни на одном листе, лучшие месяцы для любви, работы, денег и отпуска.', btn: 'Получить прогноз за' },
  month: { text: 'Гороскоп описал один месяц. Прогноз покажет все двенадцать: календарь года на одном листе и лучшие месяцы для любви, работы, денег и отпуска.', btn: 'Получить прогноз за' },
};

let log = () => {};
let prices = {};
function setup(o) { if (o.log) log = o.log; if (o.prices) prices = o.prices; }
const enabled = () => String(process.env.FOLLOWUP || '').toLowerCase() !== 'off';
const price = (key) => Number(prices[key] || 0).toFixed(0);
const productKey = (shp) => shp.Shp_p || (shp.Shp_b === '1' ? 'bundle' : 'prognoz');

// ---------- хранение
let db = null; // Map inv -> запись
let dirty = false;
async function load() {
  if (db) return db;
  db = new Map();
  if (hasS3()) {
    const r = await s3('GET', 'leads.json');
    if (r.status === 200) for (const x of JSON.parse(r.body || '[]')) db.set(x.inv, x);
    else if (r.status !== 404) { db = null; throw new Error(`S3 ${r.status}`); }
  }
  return db;
}
async function save() {
  if (!dirty || !hasS3()) { dirty = false; return; }
  dirty = false;
  const r = await s3('PUT', 'leads.json', JSON.stringify([...db.values()]));
  if (r.status >= 300) { dirty = true; throw new Error(`S3 запись ${r.status}`); }
}

// заказ создан (до оплаты)
async function created({ inv, email, name, key, ad, gift }) {
  if (!enabled() || !email || !P[key]) return;
  const m = await load();
  m.set(inv, { inv, email: String(email).toLowerCase(), name: gift ? '' : (name || ''), key, ad: Boolean(ad), gift: Boolean(gift), at: Date.now() });
  dirty = true;
  await save();
}
// оплата подтверждена (подпись Robokassa проверена до вызова)
async function paid(inv, shp) {
  if (!enabled()) return;
  const m = await load();
  let x = m.get(inv);
  if (!x) {
    // сервер перезапускался между заказом и оплатой: восстанавливаем запись из параметров Robokassa
    const key = productKey(shp);
    if (!shp.Shp_email || !P[key]) return;
    const gift = shp.Shp_gift === '1';
    x = { inv, email: String(shp.Shp_email).toLowerCase(), name: gift ? '' : (shp.Shp_name || ''), key, ad: shp.Shp_ad === '1', gift, at: Date.now() };
    m.set(inv, x);
  }
  if (x.paidAt) return;
  x.paidAt = Date.now();
  dirty = true;
  await save();
}

// ---------- письма
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const link = (key, campaign) => { const u = SITE + P[key].url; return `${u}${u.includes('?') ? '&' : '?'}utm_source=email&utm_medium=email&utm_campaign=${campaign}`; };
const para = (t) => `<p style="margin:0 0 14px">${t}</p>`;
const button = (href, label) => `<p style="margin:6px 0 20px"><a href="${href}" style="display:inline-block;background:#6b4eff;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold">${esc(label)}</a></p>`;
const wrap = (inner) => `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.55;color:#1f1b2e;max-width:560px">${inner}</div>`;
const hello = (name) => (name ? `Здравствуйте, ${name}!` : 'Здравствуйте!');

function remindMail(x) {
  const p = P[x.key], href = link(x.key, 'napominanie');
  const head = `${p.name}, ${price(x.key)} ₽:`;
  const tail = 'PDF придет на эту почту через 2 минуты после оплаты. Платеж принимает Robokassa.';
  const help = 'Если оплата сорвалась из-за ошибки или остались вопросы, ответьте на это письмо. Я прочитаю и помогу.';
  const foot = 'Это разовое напоминание о заказе. Других писем о нем не будет.';
  const intro = 'Час назад вы заполнили форму на Lunarius, но оплата не прошла. Напоминаю, что входит в заказ.';
  const text = [hello(x.name), intro, head + '\n' + p.points.map((s) => '- ' + s).join('\n'), tail, 'Вернуться к заказу: ' + href, help, 'Валерия, Lunarius', foot].join('\n\n');
  const html = wrap(para(esc(hello(x.name))) + para(esc(intro)) + para(`<b>${esc(head)}</b>`)
    + `<ul style="margin:0 0 14px;padding-left:20px">${p.points.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`
    + para(esc(tail)) + button(href, 'Вернуться к заказу') + para(esc(help)) + para('Валерия, Lunarius')
    + `<p style="margin:18px 0 0;font-size:12px;color:#8a8699">${esc(foot)}</p>`);
  return { subject: 'Заказ на Lunarius остался без оплаты', text, html };
}
function askMail(x) {
  const p = P[x.key];
  const intro = `Вчера вы получили ${p.acc}. Успели прочитать?`;
  const ask = 'Ответьте на это письмо в двух строчках: что совпало, а чего не хватило. Я читаю каждый ответ сама и по ним дорабатываю отчеты.';
  let upText = '', upHtml = '';
  if (x.ad && !x.gift && UPSELL[x.key]) {
    const u = UPSELL[x.key], href = link(p.up, 'doprodazha'), label = `${u.btn} ${price(p.up)} ₽`;
    upText = `\n\n${u.text}\n${label}: ${href}`;
    upHtml = para(esc(u.text)) + button(href, label);
  }
  const text = `${hello(x.name)}\n\n${intro}\n\n${ask}${upText}\n\nВалерия, Lunarius`;
  const html = wrap(para(esc(hello(x.name))) + para(esc(intro)) + para(esc(ask)) + upHtml + para('Валерия, Lunarius'));
  return { subject: `${x.name ? x.name + ', как' : 'Как'} вам ${p.nom}?`, text, html };
}

// ---------- обход по таймеру
let busy = false;
async function tick(now = Date.now()) {
  if (!enabled() || busy) return { skipped: true };
  busy = true;
  const out = { reminded: 0, asked: 0 };
  try {
    const m = await load();
    const all = [...m.values()];
    for (const x of all) if (now - x.at > KEEP && (!x.paidAt || now - x.paidAt > KEEP)) { m.delete(x.inv); dirty = true; }
    const byMail = (e) => [...m.values()].filter((y) => y.email === e);
    for (const x of [...m.values()]) {
      const same = byMail(x.email);
      if (!x.paidAt) {
        const age = now - x.at;
        if (x.r1 || age < REMIND_AFTER) continue;
        // уже купил другим заказом, уже получил напоминание или только что заполнил форму заново: не пишем
        const stop = age > REMIND_UNTIL || same.some((y) => y.paidAt || y.r1 || (y !== x && now - y.at < REMIND_AFTER));
        for (const y of same) if (!y.paidAt && now - y.at >= REMIND_AFTER) { y.r1 = now; dirty = true; }
        if (stop) continue;
        try { await sendMail({ to: x.email, ...remindMail(x) }); out.reminded++; log('remind', x.inv, x.key); }
        catch (e) { log('remind-error', x.inv, String(e.message || e).slice(0, 120)); }
      } else {
        const age = now - x.paidAt;
        if (x.r2 || age < ASK_AFTER) continue;
        const stop = age > ASK_UNTIL || same.some((y) => y.r2);
        x.r2 = now; dirty = true;
        if (stop) continue;
        try { await sendMail({ to: x.email, ...askMail(x) }); out.asked++; log('feedback', x.inv, x.key + (x.ad && !x.gift ? ', с допродажей' : '')); }
        catch (e) { log('feedback-error', x.inv, String(e.message || e).slice(0, 120)); }
      }
    }
    await save();
  } catch (e) { console.log('Письма после заказа: ошибка обхода', e.message || e); }
  busy = false;
  return out;
}
function start() { setInterval(() => { tick().catch(() => {}); }, 5 * 60_000).unref(); }
const stats = async () => { const m = await load(); const v = [...m.values()]; return { on: enabled(), storage: hasS3() ? 's3' : 'memory', waiting: v.filter((x) => !x.paidAt && !x.r1).length, paid: v.filter((x) => x.paidAt).length, total: v.length }; };

module.exports = { setup, created, paid, tick, start, stats, remindMail, askMail, _reset: () => { db = new Map(); } };
