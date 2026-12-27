'use strict';
// Письма после заказа отправляет Unisender (решение владелицы 27.12.2026): сайт только передает контакт.
// Заказ создан  -> контакт в список «Lunarius: заказы (ждут оплаты)» (186) с полями lun_*:
//                  цепочка «не оплатил, письмо через час» ждет час и пишет, если оплаты не было.
// Оплата прошла -> контакт в список «Lunarius: покупатели (письмо через сутки)» (187) и вон из 186:
//                  цепочка «купил, письмо через сутки» просит отзыв; блок допродажи только при
//                  согласии на рассылку и не для подарка (поля lun_up_* заполнены, иначе пустые).
// Цепочка стартует, только если контакта еще нет в списке; в конце она сама удаляет его из списка.
// Тексты писем и оформление живут в цепочках Unisender, генератор HTML: tools/email.
// Настройки: UNISENDER_KEY, UNISENDER_ORDERS_LIST (186), UNISENDER_BUYERS_LIST (187). Выключить: FOLLOWUP=off.
const { subscribe, exclude } = require('./mailer');

const SITE = 'https://lunarius.ru';
// nom: «Как вам …?», acc: «Вчера вы получили …»
const P = {
  prognoz: { name: 'Прогноз на 2027 год', nom: 'прогноз на 2027 год', acc: 'прогноз на 2027 год', url: '/prognoz-2027', up: 'natal',
    points: 'Календарь года на одном листе с удачными и напряженными днями, лучшие месяцы для любви, работы, денег и отпуска, гороскоп на январь в подарок.' },
  bundle: { name: 'Прогноз на 2027 год и расшифровка натальной карты', nom: 'прогноз и расшифровка натальной карты', acc: 'прогноз и расшифровку натальной карты', url: '/prognoz-2027?nabor=1', up: 'pair',
    points: 'Прогноз с календарем года и лучшими месяцами, расшифровка карты: характер, сильные стороны, любовь и деньги, гороскоп на январь в подарок.' },
  natal: { name: 'Расшифровка натальной карты', nom: 'расшифровка натальной карты', acc: 'расшифровку натальной карты', url: '/rasshifrovka-natalnoy-karty', up: 'prognoz',
    points: 'Около 12 страниц: таблицы планет, домов и аспектов, разбор сфер жизни с разделом «Что делать».' },
  pair: { name: 'Совместимость пары', nom: 'разбор совместимости', acc: 'разбор совместимости', url: '/sovmestimost-pary', up: 'date',
    points: 'Оценка пары по 6 сферам, что вас держит и над чем работать, 8 главных связей между картами.' },
  date: { name: 'Подбор удачной даты', nom: 'подбор даты', acc: 'подбор удачной даты', url: '/podbor-daty', up: 'prognoz',
    points: '5 лучших дат под событие, по каждой дате: что помогает и что учесть, и даты, которых стоит избегать.' },
  month: { name: 'Гороскоп на месяц', nom: 'гороскоп на месяц', acc: 'гороскоп на месяц', url: '/goroskop-na-mesyac', up: 'prognoz',
    points: 'Календарь месяца с лучшими днями, разбор неделя за неделей, любовь, работа, деньги и энергия.' },
};
// блок допродажи: текст по купленному продукту, кнопка ведет на P[up]
const UPSELL = {
  prognoz: ['Прогноз показывает, что ждет в 2027 году. Расшифровка натальной карты объясняет, почему: характер, сильные стороны, стиль в любви и в деньгах. Около 12 страниц, данные рождения те же.', 'Получить расшифровку за'],
  bundle: ['Два отчета рассказали о вас. Третий расскажет о вас двоих: оценка пары по 6 сферам, что вас держит и над чем работать. Понадобится дата рождения партнера.', 'Разобрать пару за'],
  natal: ['Расшифровка описала характер. Прогноз покажет, как карта сработает в 2027 году: календарь года на одном листе и лучшие месяцы для любви, работы, денег и отпуска. Данные рождения те же.', 'Получить прогноз за'],
  pair: ['Планируете свадьбу, переезд или важный разговор? Подберем 5 лучших дат на 1, 3 или 6 месяцев и объясним, чем хороша каждая.', 'Подобрать дату за'],
  date: ['Дату под одно событие вы выбрали. Прогноз покажет весь 2027 год: удачные и напряженные дни на одном листе, лучшие месяцы для любви, работы, денег и отпуска.', 'Получить прогноз за'],
  month: ['Гороскоп описал один месяц. Прогноз покажет все двенадцать: календарь года на одном листе и лучшие месяцы для любви, работы, денег и отпуска.', 'Получить прогноз за'],
};

let log = () => {};
let prices = {};
function setup(o) { if (o.log) log = o.log; if (o.prices) prices = o.prices; }
const env = (k) => process.env[k] || '';
const enabled = () => Boolean(env('UNISENDER_KEY')) && String(env('FOLLOWUP')).toLowerCase() !== 'off';
const ORDERS = () => env('UNISENDER_ORDERS_LIST') || '186';
const BUYERS = () => env('UNISENDER_BUYERS_LIST') || '187';
const price = (key) => Number(prices[key] || 0).toFixed(0);
const productKey = (shp) => shp.Shp_p || (shp.Shp_b === '1' ? 'bundle' : 'prognoz');
const link = (key, campaign) => { const u = SITE + P[key].url; return `${u}${u.includes('?') ? '&' : '?'}utm_source=email&utm_medium=email&utm_campaign=${campaign}`; };

// поля контакта для писем; upsell: заполнять ли блок допродажи
function fields(key, upsell) {
  const p = P[key], u = upsell && UPSELL[key];
  return {
    lun_product: `${p.name}, ${price(key)} ₽`, lun_points: p.points, lun_url: link(key, 'napominanie'),
    lun_nom: p.nom, lun_acc: p.acc,
    lun_up_text: u ? u[0] : '', lun_up_btn: u ? `${u[1]} ${price(p.up)} ₽` : '', lun_up_url: u ? link(p.up, 'doprodazha') : '',
  };
}

// заказ создан (до оплаты)
async function created({ inv, email, name, key, gift }) {
  if (!enabled() || !email || !P[key]) return;
  await subscribe({ email, name: gift ? '' : name, listId: ORDERS(), tags: 'zakaz-' + key, fields: fields(key, false), overwrite: 2 });
  log('lead-order', inv, key);
}
// оплата подтверждена (подпись Robokassa проверена до вызова); на заказ срабатывает один раз
const done = new Set();
async function paid(inv, shp) {
  const key = productKey(shp), email = shp.Shp_email;
  if (!enabled() || !email || !P[key] || done.has(inv)) return;
  done.add(inv);
  const gift = shp.Shp_gift === '1';
  await subscribe({ email, name: gift ? '' : shp.Shp_name, listId: BUYERS(), tags: 'kupil-' + key, fields: fields(key, shp.Shp_ad === '1' && !gift), overwrite: 2 });
  log('lead-paid', inv, key + (shp.Shp_ad === '1' && !gift ? ', с допродажей' : ''));
  // из списка ожидания убираем сразу; если не вышло, цепочка все равно проверит список покупателей
  exclude({ email, listId: ORDERS() }).catch((e) => log('lead-exclude-error', inv, String(e.message || e).slice(0, 120)));
}
const stats = () => ({ on: enabled(), orders: ORDERS(), buyers: BUYERS() });

module.exports = { setup, created, paid, stats, fields };
