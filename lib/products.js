'use strict';
// Платные продукты кроме годового прогноза: совместимость пары (PDF), полная расшифровка
// натальной карты (PDF), подбор удачной даты (PDF), гороскоп на месяц (подписка и год).
// Расчеты делает код, ИИ пишет только связный текст; без ИИ работает запасной текст из готовых описаний.
const A = require('astronomy-engine');
const { Doc } = require('./pdf');
const { natalChart, norm, eclipticOfDate, SIGNS } = require('./chart');
const { natalReport } = require('./natal');
const { compatibility } = require('./report');
const { yearForecast } = require('./forecast');
const Mo = require('./month');
const P = require('./prognoz');
const T = require('./natal-texts');

const PRODUCTS = {
  pair: { price: '590.00', title: 'Подробная совместимость пары по натальным картам', short: 'Совместимость пары', file: 'Sovmestimost-pary', fileRu: 'Совместимость-пары' },
  natal: { price: '790.00', title: 'Полная расшифровка натальной карты', short: 'Расшифровка натальной карты', file: 'Natalnaya-karta', fileRu: 'Натальная-карта' },
  date: { price: '490.00', title: 'Подбор удачной даты по натальной карте', short: 'Подбор удачной даты', file: 'Udachnaya-data', fileRu: 'Удачная-дата' },
  sub: { price: '290.00', title: 'Подписка на гороскоп на месяц, 1 месяц', short: 'Гороскоп на месяц', file: 'Goroskop-na-mesyac', fileRu: 'Гороскоп-на-месяц' },
  month: { price: '290.00', title: 'Личный гороскоп на месяц по натальной карте', short: 'Гороскоп на месяц', file: 'Goroskop-na-mesyac', fileRu: 'Гороскоп-на-месяц' },
  year12: { price: '1990.00', title: 'Гороскоп на месяц: 12 месяцев', short: 'Гороскоп на 12 месяцев', file: 'Goroskop-na-mesyac', fileRu: 'Гороскоп-на-месяц' },
};

const MGEN = Mo.MGEN;
const MSK = 3 * 3600000;
const cap = (x) => (x ? x[0].toUpperCase() + x.slice(1) : x);
const FOOT = 'Исполнитель: Левинская Валерия Геннадьевна, плательщик налога на профессиональный доход, ИНН 780435154510. Сайт lunarius.ru.';
const DISCLAIMER = 'Материал носит развлекательный и информационный характер и не заменяет консультацию врача, юриста или финансового специалиста. Вопросы по заказу: info@lunarius.ru.';

// ---------- общие части PDF
function cover(doc, title, lines, note) {
  doc.rect(0, 841.89 - 330, 595.28, 330, '#F3EEFF');
  doc.text('LUNARIUS', doc.m.left, 841.89 - 70, { font: 'H', size: 14, color: '#6E56CF' });
  doc.y = 841.89 - 150;
  doc.paragraph(title.toUpperCase(), { font: 'H', size: 32, color: '#2A2340', lead: 1.15, after: 10 });
  for (const [i, l] of lines.entries()) doc.paragraph(l, i === 0 ? { font: 'B', size: 15, color: '#5B44BD', after: 4 } : { size: 11.5, color: '#5E5675', after: 4 });
  doc.y = 841.89 - 370;
  if (note) doc.paragraph(note, { size: 10.5, color: '#5E5675', lead: 1.5, after: 14 });
}
function toc(doc, items) {
  doc.paragraph('СОДЕРЖАНИЕ', { font: 'H', size: 14, color: '#5B44BD', after: 6 });
  items.forEach((t, i) => doc.paragraph(`${i + 1}. ${t}`, { size: 11, after: 3 }));
}
function ending(doc) {
  doc.ensure(90);
  doc.space(16);
  doc.line(doc.m.left, doc.y, doc.m.left + doc.width, doc.y, '#E4DDF5', 0.6);
  doc.space(12);
  doc.paragraph(DISCLAIMER, { size: 9, color: '#6B6380', after: 2 });
  doc.paragraph(FOOT, { size: 9, color: '#6B6380' });
}
// текст ИИ: «## » раздел, «### » подраздел, «- » пункт, остальное абзацы
function blocks(text) {
  return P.clean(text).split('\n').map((s) => s.trim()).filter(Boolean).map((s) => {
    if (s.startsWith('### ')) return { t: 'h2', s: s.slice(4) };
    if (s.startsWith('## ') || s.startsWith('# ')) return { t: 'h1', s: s.replace(/^#+\s*/, '') };
    if (s.startsWith('- ')) return { t: 'li', s: s.slice(2) };
    return { t: 'p', s };
  });
}
function renderBlocks(doc, bl, { h1Level = 1 } = {}) {
  for (const b of bl) {
    if (b.t === 'h1') doc.heading(b.s, h1Level);
    else if (b.t === 'h2') doc.heading(b.s, 2);
    else if (b.t === 'li') doc.bullet(b.s);
    else doc.paragraph(b.s);
  }
}
const STYLE = `Ты профессиональный астролог и редактор. Пишешь на русском языке для одного человека, обращаешься на «вы».
Правила текста:
- Опирайся только на факты, которые даны. Ничего не придумывай.
- Пиши конкретно и по-человечески, без мистики, запугивания и фатальных предсказаний.
- Сложные аспекты описывай как задачи и точки роста, гармоничные как сильные стороны.
- Не давай медицинских, юридических и финансовых гарантий и рекомендаций.
- Не используй букву «ё» (пиши «е»), не используй длинное тире, вместо него двоеточие или запятая.
- Не используй слова: очень, самый, особенно, именно, одна из, настоящий, идеальный, сейчас, обычно.
- Не используй markdown-выделение звездочками. Формат строк: «## » заголовок раздела, «- » пункт списка, остальное абзацы. Абзацы по 3-5 предложений.`;
async function ai(prompt) {
  try { return { text: await P.aiChat(prompt, STYLE) }; } catch (e) { return { error: String(e.message || e) }; }
}

// ---------- 1. Совместимость пары
function pairFacts(r, nA, nB) {
  const L = [];
  L.push(`Пара: ${nA} и ${nB}.`);
  L.push(`Оценка для ${nA}: ${r.partners[0].score} (${r.partners[0].zone}), для ${nB}: ${r.partners[1].score} (${r.partners[1].zone}), общая тенденция ${r.trend.score} по шкале от -10 до +10.`);
  for (const c of r.compare) L.push(`${c.title}: ${nA} ${c.a}, ${nB} ${c.b}. ${c.text}`);
  for (const s of r.spheres) L.push(`Сфера «${s.title}»: ${s.value}. ${s.text}`);
  for (const a of r.aspects.slice(0, 8)) L.push(`Связь: ${a.title} (${a.nature === 'harmony' ? 'гармоничная' : 'напряженная'}). ${a.text}`);
  return L.join('\n').replace(/\(Вы\)/g, `(${nA})`).replace(/\(Партнер\)/g, `(${nB})`);
}
function pairPrompt(facts) {
  return `Напиши разбор совместимости пары по фактам ниже. Разделы: «## Главное о вашей паре», «## Любовь и притяжение», «## Быт и совместная жизнь», «## Конфликты и как их решать», «## Советы паре». В каждом разделе 2-3 абзаца, в последнем 5 пунктов списка. Ссылайся на конкретные связи из фактов. Людей в паре обозначай только как П1 и П2, эти обозначения не склоняй и не заменяй.\n\nФакты:\n${facts}`;
}
// как связь ощущает владелец планеты; без рода, чтобы подходило любому имени
const SIDE_N = {
  sun: { harmony: 'чувствует, что в паре можно быть собой и это принимают', tension: 'ощущает, что с волей спорят, и начинает доказывать свою значимость' },
  moon: { harmony: 'чувствует безопасность и может не прятать настроение', tension: 'обижается на мелочи: ждет заботы в привычной форме, а получает ее в другой' },
  mercury: { harmony: 'находит собеседника, с которым понятна логика друг друга', tension: 'чувствует, что слова слышат не так, как они сказаны' },
  venus: { harmony: 'получает любовь в той форме, в которой умеет ее принимать', tension: 'не узнает любовь в том, как ее проявляют, и чувствует нехватку тепла' },
  mars: { harmony: 'получает отклик на инициативу и энергию', tension: 'раздражается и давит сильнее, чем хотелось бы' },
  jupiter: { harmony: 'чувствует, что щедрость и вера нужны паре', tension: 'обещает больше, чем может, и сталкивается с разочарованием' },
  saturn: { harmony: 'чувствует, что надежность ценят, и берет ответственность с удовольствием', tension: 'становится строже и требовательнее, чем хотелось бы' },
  uranus: { harmony: 'получает свободу быть собой без оправданий', tension: 'чувствует нехватку свободы и ищет выход в неожиданных решениях' },
  neptune: { harmony: 'чувствует, что мечты и тонкость понимают', tension: 'идеализирует отношения и обижается на реальность' },
  pluto: { harmony: 'чувствует глубокую связь и доверие', tension: 'хочет контролировать и влиять сильнее, чем признает' },
  node: { harmony: 'ощущает, что отношения ведут в нужную сторону', tension: 'чувствует, что отношения тянут назад, в привычное' },
  asc: { harmony: 'чувствует, что манеру и образ принимают без попыток переделать', tension: 'чувствует, что манеру не принимают, и напрягается при людях' },
};
const SPHERE_TIP = {
  attraction: 'Оставляйте время только для вас двоих: свидания, поездки и новые впечатления поддерживают интерес.',
  emotions: 'Говорите о чувствах прямо и не ждите, что партнер догадается сам.',
  communication: 'Спорные темы обсуждайте спокойно и по одной, переспрашивайте, правильно ли вы поняли друг друга.',
  values: 'Раз в несколько месяцев сверяйте планы: деньги, дом, отдых, большие покупки.',
  stability: 'Договоритесь о простых правилах быта и держите обещания в мелочах.',
  growth: 'Ставьте общие цели и отмечайте, чего уже добились вместе.',
};
function pairFallback(r) {
  const s = (k) => r.spheres.find((x) => x.key === k);
  const all = [...r.aspects, ...r.moreAspects];
  const byTitle = (t) => all.find((x) => x.title === t);
  const tipOf = (x) => { const d = Array.isArray(x.details) ? x.details[3] || '' : ''; const t = d.replace(/^(Что учесть|Как использовать|Что делать)\s*:\s*/i, '').trim(); return t ? t.charAt(0).toUpperCase() + t.slice(1) : ''; };
  const used = new Set();
  const rel = (keys, nature, n) => {
    const res = [];
    for (const k of keys) for (const it of (s(k).related || [])) {
      if (it.nature !== nature || used.has(it.title)) continue;
      const x = byTitle(it.title); if (!x) continue;
      used.add(it.title); res.push(x);
    }
    return res.slice(0, n);
  };
  const lc = (t) => t.charAt(0).toLowerCase() + t.slice(1);
  const lines = (arr) => arr.map((x) => `- ${x.title.replace(/ \((Вы|Партнер)\)/g, '')}: ${lc(x.text)}`);
  const plusMinus = (keys, intro) => {
    const out = [`${s(keys[0]).text} ${s(keys[1]).text}`];
    const p = rel(keys, 'harmony', 3), m = rel(keys, 'tension', 2);
    if (p.length) out.push(intro, ...lines(p));
    if (m.length) out.push('Где бывает трудно:', ...lines(m));
    return out;
  };
  const out = ['## Главное о вашей паре', r.trend.text];
  out.push('## Любовь и притяжение', ...plusMinus(['attraction', 'emotions'], 'Что вас притягивает друг к другу:'));
  out.push('## Быт и совместная жизнь', ...plusMinus(['stability', 'values'], 'На чем держится ваша жизнь вдвоем:'));
  const ten = all.filter((a) => a.nature === 'tension').slice(0, 3);
  out.push('## Конфликты и как их решать', s('communication').text);
  if (ten.length) {
    out.push('Ваши главные точки трения:');
    for (const a of ten) out.push(`- ${a.title.replace(/ \((Вы|Партнер)\)/g, '')}: ${lc(a.text)}`);
    out.push(tipOf(ten[0]) || 'Обсуждайте трудные темы заранее, пока они не стали ссорой.');
  } else out.push('Сильных напряженных связей между вашими картами нет, ссоры обычно короткие и быстро забываются. Следите, чтобы мелкие обиды не копились молча.');
  const order = [...r.spheres].sort((x, y) => x.value - y.value);
  const tips = [...order.slice(0, 3).map((x) => SPHERE_TIP[x.key]), ...ten.slice(1, 2).map(tipOf), `Берегите то, что у вас получается лучше всего, ${order[order.length - 1].title.toLowerCase()}: ${lc(order[order.length - 1].text)}`].filter(Boolean);
  out.push('## Советы паре', s('growth').text, ...tips.map((t) => `- ${t}`));
  return out.join('\n');
}
const V = require('./pdfviz');
const fmtScore = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1).replace('.', ',');
const REL = { same: ['одна стихия', V.C.greenBg, V.C.green], friendly: ['дружественные стихии', '#E7F0FD', '#3E6FC7'], hard: ['разные стихии', V.C.redBg, V.C.red] };
async function makePair(a, b, cityA, cityB) {
  const r = compatibility(a, b);
  const nA = a.name || 'Партнер 1', nB = b.name || 'Партнер 2';
  const nm = (t) => String(t).replace(/\(Вы\)/g, `(${nA})`).replace(/\(Партнер\)/g, `(${nB})`).replace(/\bВы\b/g, nA).replace(/\bПартнер\b/g, nB);
  // в YandexGPT уходят только метки П1 и П2, имена подставляем после ответа (политика, п. 7.4)
  const res = await ai(pairPrompt(pairFacts(r, 'П1', 'П2')));
  const text = res.text ? res.text.replace(/П1/g, nA).replace(/П2/g, nB) : pairFallback(r);
  const doc = new Doc({ footer: `Lunarius.ru · Совместимость пары${a.name && b.name ? ' · ' + a.name + ' и ' + b.name : ''}` });
  const L = doc.m.left, W = doc.width, H = 841.89, C = V.C;

  // --- обложка
  V.band(doc, H - 560, 560, C.lav);
  V.circle(doc, 520, H - 70, 120, '#EDE4FF'); V.circle(doc, 80, H - 560, 90, C.peach);
  doc.text('LUNARIUS', L, H - 70, { font: 'H', size: 14, color: C.violet });
  doc.text('СОВМЕСТИМОСТЬ', L, H - 150, { font: 'H', size: 40, color: C.ink });
  doc.text('ПАРЫ', L, H - 195, { font: 'H', size: 40, color: C.violet });
  doc.text(`${nA} и ${nB}`, L, H - 240, { font: 'B', size: 20, color: C.violetD });
  doc.text(`${nA}: ${P.birthLine(a, cityA)}`, L, H - 266, { size: 10.5, color: C.grey });
  doc.text(`${nB}: ${P.birthLine(b, cityB)}`, L, H - 282, { size: 10.5, color: C.grey });
  // спидометр общей тенденции
  const cx = 297.6, cy = H - 445;
  V.rrect(doc, L + 70, cy - 70, W - 140, 178, 24, '#FFFFFF');
  V.gauge(doc, cx, cy + 10, 80, r.trend.score, { width: 11 });
  const big = fmtScore(r.trend.score), bw = V.tw('H', 34, big);
  doc.text(big, cx - bw / 2, cy - 44, { font: 'H', size: 34, color: C.ink });
  const zt = r.trend.zone, zw = V.tw('B', 11, zt);
  doc.text(zt, cx - zw / 2, cy - 62, { font: 'B', size: 11, color: C.violetD });
  // две оценки
  const bxW = (W - 16) / 2, bxY = cy - 190;
  r.partners.forEach((pp, i) => {
    const x = L + i * (bxW + 16), name = i ? nB : nA;
    V.rrect(doc, x, bxY, bxW, 96, 18, C.lav2, C.line, 1);
    doc.text(`Оценка: ${name}`.toUpperCase(), x + 16, bxY + 72, { font: 'H', size: 12, color: C.grey });
    doc.text(fmtScore(pp.score), x + 16, bxY + 40, { font: 'H', size: 28, color: pp.score >= 0 ? C.green : C.red });
    doc.text(pp.zone, x + 16 + V.tw('H', 28, fmtScore(pp.score)) + 10, bxY + 44, { font: 'B', size: 10.5, color: C.ink });
    V.scaleBar(doc, x + 16, bxY + 16, bxW - 32, pp.score);
    void name;
  });
  doc.y = bxY - 22;
  doc.paragraph('Шкала от −10 до +10: выше нуля связи между картами поддерживают пару, ниже нуля требуют внимания и работы. Оценка для каждого своя: одни и те же связи по-разному ощущаются двумя людьми.', { size: 9.5, color: C.grey, after: 0 });

  // --- пара в цифрах
  doc.newPage();
  V.section(doc, 'Ваша пара в цифрах', 'Шесть сфер отношений. Полоса вправо: сфера поддерживает пару, влево: здесь нужна работа.');
  for (const sp of r.spheres) {
    doc.ensure(64);
    const top = doc.y;
    doc.text(sp.title, L, top - 12, { font: 'B', size: 12, color: C.ink });
    const vs = fmtScore(sp.value), vw = V.tw('H', 15, vs);
    doc.text(vs, L + W - vw, top - 13, { font: 'H', size: 15, color: sp.value >= 0 ? C.green : C.red });
    V.scaleBar(doc, L, top - 30, W, sp.value, 10);
    doc.y = top - 38;
    doc.paragraph(sp.text, { size: 10, color: C.grey, after: 12 });
  }
  V.section(doc, 'Знаки ваших планет', 'Солнце показывает суть, Луна быт и эмоции, Венера то, как вы любите, Марс то, как действуете и спорите.');
  // шапка таблицы
  const c1 = L, c2 = L + 150, c3 = L + 290, rowH = 26;
  doc.text('', c1, doc.y, {});
  doc.text(nA.toUpperCase(), c2, doc.y - 10, { font: 'H', size: 11, color: C.violetD });
  doc.text(nB.toUpperCase(), c3, doc.y - 10, { font: 'H', size: 11, color: C.violetD });
  doc.y -= 18;
  const PL = { sun: 'Солнце', moon: 'Луна', venus: 'Венера', mars: 'Марс' };
  r.compare.forEach((c, i) => {
    const top = doc.y;
    if (i % 2 === 0) V.rrect(doc, L - 6, top - rowH + 4, W + 12, rowH, 8, C.lav2);
    doc.text(PL[c.key], c1, top - 13, { font: 'B', size: 11, color: C.ink });
    doc.text(c.a, c2, top - 13, { size: 10.5, color: C.ink });
    doc.text(c.b, c3, top - 13, { size: 10.5, color: C.ink });
    const rl = REL[c.relation] || REL.friendly;
    V.chip(doc, L + W - V.tw('B', 8, rl[0]) - 14, top - 17, rl[0], rl[1], rl[2], 8);
    doc.y = top - rowH;
  });
  doc.space(8);
  for (const c of r.compare) { doc.ensure(52); doc.paragraph(c.title, { font: 'B', size: 10.5, after: 1 }); doc.paragraph(c.text, { size: 10.5, color: C.grey, after: 7 }); }

  // --- разбор
  doc.ensure(260);
  V.section(doc, 'Главное о паре');
  const sumLines = doc.wrap(nm(r.summary), 'R', 11, W - 36);
  const sh = sumLines.length * 16.5 + 28;
  V.rrect(doc, L, doc.y - sh, W, sh, 16, C.lav);
  sumLines.forEach((l, i) => doc.text(l, L + 18, doc.y - 24 - i * 16.5, { size: 11, color: C.ink }));
  doc.y -= sh + 14;
  // коротко: сильные стороны и зоны роста
  const cap1 = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const all = [...r.aspects, ...r.moreAspects];
  const plus = all.filter((x) => x.nature === 'harmony').slice(0, 3).map((x) => nm(x.text));
  let minus = all.filter((x) => x.nature === 'tension').slice(0, 3).map((x) => nm(x.text));
  if (minus.length < 2) minus = minus.concat([...r.spheres].sort((p, q) => p.value - q.value).slice(0, 3 - minus.length).map((sp) => `${sp.title}: ${sp.text.charAt(0).toLowerCase()}${sp.text.slice(1)}`));
  V.columns(doc, [
    { title: 'Что вас держит', color: C.green, bg: C.greenBg, items: plus },
    { title: 'Над чем работать', color: C.red, bg: C.redBg, items: minus },
  ]);
  for (const bl of blocks(text)) {
    const t2 = nm(bl.s).replace(/\.\.+/g, '.');
    if (bl.t === 'h1') { if (/главное о/i.test(bl.s)) continue; V.section(doc, t2); }
    else if (bl.t === 'h2') doc.heading(t2, 2);
    else if (bl.t === 'li') doc.bullet(t2);
    else doc.paragraph(t2);
  }

  // --- связи между картами
  doc.ensure(360);
  V.section(doc, 'Главные связи между картами', 'Связь между планетами двух карт показывает, где вам легко вместе, а где нужны усилия. Ниже 8 самых сильных связей вашей пары.');
  // как читать
  const LEG = [['гармония', 'трин и секстиль: легко, поддерживает', C.greenBg, C.green], ['напряжение', 'квадрат и оппозиция: трение, которое дает рост', C.redBg, C.red], ['соединение', 'планеты действуют как одна, усиливают тему', '#ECE6FB', C.violetD]];
  { const gw = (W - 16) / 3, top = doc.y;
    LEG.forEach((g, k) => { const x = L + k * (gw + 8); V.rrect(doc, x, top - 58, gw, 58, 10, '#FFFFFF'); V.rrect(doc, x, top - 58, gw, 58, 10, g[2]);
      V.chip(doc, x + 10, top - 24, g[0], '#FFFFFF', g[3], 8.5);
      doc.wrap(g[1], 'R', 9.5, gw - 20).forEach((l, i) => doc.text(l, x + 10, top - 38 - i * 12, { size: 9.5, color: C.ink })); });
    doc.y = top - 72; }
  const TAG = { harmony: ['гармония', [C.greenBg, C.green], C.green], tension: ['напряжение', [C.redBg, C.red], C.red], conj: ['соединение', ['#ECE6FB', C.violetD], C.violet] };
  const clean = (t) => nm(t || '').replace(/\.\.+/g, '.').trim();
  const seenTip = new Set();
  for (const x of r.aspects) {
    const t = TAG[x.kind === 'conj' ? 'conj' : x.nature] || TAG.conj;
    const d = Array.isArray(x.details) ? x.details : [];
    const gm = (d[1] || '').match(/вы приносите (.+?), а партнер приносит (.+?)\./);
    const gives = gm ? `${nA} приносит ${gm[1]}, ${nB} приносит ${gm[2]}.` : '';
    const pm = x.title.match(/^(.+?) \(Вы\) \S+ (.+?) \(Партнер\)/);
    const n = x.nature === 'harmony' ? 'harmony' : 'tension';
    const feel = pm && SIDE_N[x.a] && SIDE_N[x.b] ? `${nA} (${pm[1]}) ${SIDE_N[x.a][n]}. ${nB} (${pm[2]}) ${SIDE_N[x.b][n]}.` : clean(d[2]);
    let tip = cap1(clean(d[3]).replace(/^(Что учесть|Как использовать|Что делать)\s*:\s*/i, ''));
    if (seenTip.has(tip)) tip = ''; else seenTip.add(tip);
    V.card(doc, { title: nm(x.title), tag: t[0], tagColor: t[1], stripe: t[2], text: x.text, rows: [
      { label: 'Что каждый приносит', text: gives },
      { label: 'Как это ощущается', text: feel },
      { label: 'Совет', text: tip, box: true, color: t[2] },
    ] });
  }
  // остальные связи списком
  const rest = r.moreAspects.slice(0, 8);
  if (rest.length) {
    V.section(doc, 'Еще связи', 'Слабее главных, но тоже заметны в отношениях.');
    for (const x of rest) {
      const t = TAG[x.kind === 'conj' ? 'conj' : x.nature] || TAG.conj;
      const tl = doc.wrap(nm(x.title), 'B', 10.5, W - 18), xl = doc.wrap(nm(x.text), 'R', 10.5, W - 18);
      doc.ensure((tl.length + xl.length) * 15 + 12);
      const top = doc.y;
      V.circle(doc, L + 4, top - 8, 4, t[2]);
      tl.forEach((l, i) => doc.text(l, L + 16, top - 12 - i * 15, { font: 'B', size: 10.5, color: C.ink }));
      xl.forEach((l, i) => doc.text(l, L + 16, top - 12 - (tl.length + i) * 15, { size: 10.5, color: C.grey }));
      doc.y = top - (tl.length + xl.length) * 15 - 10;
    }
  }
  for (const o of r.overlays) {
    doc.newPage();
    V.section(doc, o.title.split(':')[0], nm(o.title.split(':').slice(1).join(':').trim()));
    for (const it of o.items) if (it.house) V.card(doc, { title: `${it.planet} в ${it.house} доме`, text: it.text, stripe: C.gold, bg: '#FFF8F2' });
  }
  ending(doc);
  return { pdf: doc.render(), usedAI: Boolean(res.text), error: res.error || null };
}

// ---------- 2. Полная расшифровка натальной карты
function natalFacts(r) {
  const L = [];
  L.push(`Солнце: ${r.big3.sun.sign}. Луна: ${r.big3.moon.sign}.${r.big3.asc ? ` Асцендент: ${r.big3.asc.sign}.` : ''}${r.big3.mc ? ` Середина неба: ${r.big3.mc.sign}.` : ''}`);
  for (const p of r.planets) L.push(`${p.name} ${T.SIGN_LOC[p.sign]}${p.house ? `, ${p.house} дом (${T.HOUSE_THEME[p.house - 1]})` : ''}${p.retro ? ', ретроградный' : ''}.`);
  L.push(`Северный узел: ${r.node.signName}${r.node.house ? `, ${r.node.house} дом` : ''}.`);
  for (const a of r.aspects.slice(0, 12)) L.push(`Аспект: ${a.a} ${a.type} ${a.b}, орбис ${a.orb}°.`);
  for (const t of r.portrait) L.push('Особенность карты: ' + t);
  return L.join('\n');
}
function natalPrompt(facts) {
  return `Напиши личный разбор натальной карты по фактам ниже. Разделы строго с такими заголовками: «## Характер», «## Любовь и отношения», «## Деньги», «## Призвание и работа», «## Дом и семья», «## Путь и задачи». В каждом разделе 3-4 абзаца простым языком: что показывает карта, как это проявляется в жизни на конкретных примерах и что с этим делать. Ссылайся на конкретные положения планет и аспекты, термины поясняй. Без списков.\n\nФакты:\n${facts}`;
}
const NP = require('./natal-paid');
// запасной текст по сферам, если ИИ недоступен: собираем из положений планет, домов и аспектов
function natalSections(r) {
  const P2 = (k) => r.planets.find((p) => p.key === k) || {};
  const H = (n) => (r.houses ? r.houses[n - 1] : null);
  const low = (t) => (t ? t.charAt(0).toLowerCase() + t.slice(1) : '');
  const asp = (names, n = 2) => r.aspects.filter((a) => names.includes(a.a) || names.includes(a.b)).slice(0, n).map((a) => `${a.a} ${a.type} ${a.b}: ${low(a.text)}`);
  const sec = {};
  const su = P2('sun'), mo = P2('moon'), v = P2('venus'), ma = P2('mars'), j = P2('jupiter'), sa = P2('saturn');
  // характер человеческим языком: без технических строк про управителя, скопления и ретроградность
  const portrait = r.portrait.filter((t) => !/стеллиум|занимает в жизни много места|^Ретроградные личные|^Управитель карты/.test(t));
  const retroH = r.planets.filter((p) => p.retro && NP.RETRO_HUMAN[p.key]).map((p) => NP.RETRO_HUMAN[p.key]);
  const st = NP.SIGN_TRAITS[su.sign];
  const ruler = r.houses && r.houses[0] ? r.planets.find((p) => p.name === r.houses[0].rulerName) : null;
  sec['Характер'] = [
    ...portrait,
    `Солнце ${T.SIGN_LOC[su.sign]} дает вам главные черты характера: ${st.q}. Ваш дар: ${st.gift}. Над чем работать: ${st.risk}.`,
    su.house ? `Солнце стоит в ${su.house} доме: вы раскрываетесь и получаете больше всего энергии ${NP.HOUSE_VIA[su.house - 1]}. Выбирайте занятия и окружение, где эта сфера есть в жизни каждый день.` : '',
    ruler ? `Вашей картой управляет ${ruler.name} (планета знака Асцендента), поэтому в вас ярко проявляются ${NP.PLANET_GIFT[ruler.key]}.${ruler.house ? ` ${ruler.name} стоит в ${ruler.house} доме: многое в вашей жизни складывается ${NP.HOUSE_VIA[ruler.house - 1]}.` : ''}` : '',
    mo.signText ? `Луна ${T.SIGN_LOC[mo.sign]} отвечает за ваши чувства и то, что дает вам покой. ${mo.signText}` : '',
    r.big3.asc ? `Асцендент ${T.SIGN_LOC[r.big3.asc.signKey]} это то, как вас видят при первой встрече. ${r.big3.asc.text}` : '',
    ...retroH,
  ].filter(Boolean);
  const first = (t) => (t ? t.split(/(?<=[.!?])\s+/)[0] : '');
  const aspT = (names, n) => r.aspects.filter((a) => (names.includes(a.a) || names.includes(a.b)) && a.text.length > 25).slice(0, n).map((a) => (a.text.includes(a.a) ? a.text : `${a.a} и ${a.b} вместе: ${low(a.text)}`));
  sec['Любовь и отношения'] = [
    v.house ? `Венера в ${v.house} доме показывает, где вы чаще встречаете любовь и что в ней цените: ${low(first(v.houseText))}` : '',
    ma.signText ? `Марс ${T.SIGN_LOC[ma.sign]} показывает, как вы проявляете желание и ведете себя в ссоре. ${ma.signText}` : '',
    NP.MOON_LOVE[NP.ELEM[mo.sign]],
    ...aspT(['Венера', 'Марс'], 2),
  ].filter(Boolean);
  sec['Деньги'] = [
    `Венера отвечает и за то, на что вам приятно тратить: ${NP.VENUS_SPEND[NP.ELEM[v.sign]]}. Заложите эти траты в бюджет заранее, тогда они будут радовать, а не вызывать чувство вины.`,
    j.signText ? `Юпитер ${T.SIGN_LOC[j.sign]} показывает, где у вас рост и удача. ${j.signText}` : '',
    j.house ? first(j.houseText) : '',
    H(8) ? `Общие деньги, кредиты и наследство (8 дом) у вас в знаке ${H(8).cuspSign}${H(8).planets.length ? `, там стоят ${H(8).planets.join(', ')}` : ''}. Договаривайтесь о деньгах с партнерами заранее и письменно: это убережет от обид.` : '',
    ...aspT(['Юпитер'], 1),
  ].filter(Boolean);
  sec['Призвание и работа'] = [
    r.big3.mc ? `Середина неба ${T.SIGN_LOC[r.big3.mc.signKey]} показывает, каким делом вы хотите запомниться. ${r.big3.mc.text}` : '',
    sa.signText ? `Сатурн ${T.SIGN_LOC[sa.sign]} показывает, где нужна дисциплина и где вы со временем становитесь мастером. ${sa.signText}` : '',
    sa.house ? first(sa.houseText) : '',
    ...aspT(['Сатурн'], 1),
  ].filter(Boolean);
  sec['Дом и семья'] = [
    mo.house ? `Луна в ${mo.house} доме показывает, где вы восстанавливаете силы: ${low(first(mo.houseText))}` : '',
    H(4) ? `Сфера дома и корней (4 дом) у вас в знаке ${H(4).cuspSign}${H(4).planets.length ? `, там стоят ${H(4).planets.join(', ')}` : ''}.` : '',
    ...aspT(['Луна'], 2),
  ].filter(Boolean);
  sec['Путь и задачи'] = [r.node.text, ...(r.balance.modeNotes || []), ...(r.balance.hemi || [])].filter(Boolean);
  return sec;
}
async function makeNatal(person, cityName) {
  const r = natalReport(person);
  const res = await ai(natalPrompt(natalFacts(r)));
  const C = V.C, H = 841.89;
  const fb = natalSections(r);
  const aiSec = {};
  if (res.text) { let cur = null; for (const bl of blocks(res.text)) { if (bl.t === 'h1') { cur = bl.s.replace(/[«»]/g, '').trim(); aiSec[cur] = []; } else if (cur) aiSec[cur].push(bl); } }
  const secBlocks = (name) => (aiSec[name] && aiSec[name].length ? aiSec[name] : (fb[name] || []).map((t) => ({ t: 'p', s: t })));
  const doc = new Doc({ footer: `Lunarius.ru · Расшифровка натальной карты${person.name ? ' · ' + person.name : ''}` });
  const writeSec = (name) => { for (const bl of secBlocks(name)) { if (bl.t === 'li') doc.bullet(bl.s, { size: 11 }); else if (bl.t === 'h2') doc.heading(bl.s, 2); else doc.paragraph(bl.s, { size: 11, lead: 1.55 }); } };
  const L = doc.m.left, W = doc.width;
  const P2 = (k) => r.planets.find((p) => p.key === k) || {};
  const HS = (n) => (r.houses ? r.houses[n - 1] : null);
  const dom = NP.dominants(r), pats = NP.patterns(r);
  const sgn = (k) => T.SIGN_RU[k];
  const EL = NP.ELEM;

  // --- обложка: градиент, колесо, большая тройка
  V.gradBg(doc, 0, H, ['#E6DCFF', '#F4E4F6', '#FCE7DF', '#FFF6EE']);
  V.circle(doc, 560, H - 20, 120, '#EFE6FF'); V.circle(doc, 30, 250, 90, '#FFEFE4');
  doc.text('LUNARIUS', L, H - 66, { font: 'H', size: 14, color: C.violet });
  doc.text('НАТАЛЬНАЯ', L, H - 128, { font: 'H', size: 44, color: C.ink });
  doc.text('КАРТА', L, H - 176, { font: 'H', size: 44, color: C.ink });
  doc.text('ПОЛНАЯ РАСШИФРОВКА', L, H - 208, { font: 'H', size: 18, color: C.violet });
  let yy = H - 246;
  if (person.name) { doc.text(person.name, L, yy, { font: 'B', size: 17, color: C.violetD }); yy -= 20; }
  doc.text(P.birthLine(person, cityName), L, yy, { size: 10.5, color: C.grey });
  V.circle(doc, L + W - 118, H - 200, 134, '#FFFFFF');
  V.natalWheel(doc, L + W - 118, H - 200, 125, r.wheel);
  const big = [['Солнце', sgn(P2('sun').sign), 'суть и цель'], ['Луна', sgn(P2('moon').sign), 'чувства и покой'], ...(r.big3.asc ? [['Асцендент', r.big3.asc.sign, 'как вас видят']] : [['Венера', sgn(P2('venus').sign), 'любовь и вкус']])];
  const bw3 = (W - 24) / 3;
  big.forEach((b, i) => {
    const x0 = L + i * (bw3 + 12), y0 = H - 440;
    V.rrect(doc, x0, y0, bw3, 72, 18, '#FFFFFF');
    doc.text(b[0].toUpperCase(), x0 + 16, y0 + 50, { font: 'H', size: 11, color: C.grey2 });
    doc.text(b[1], x0 + 16, y0 + 26, { font: 'H', size: 22, color: C.violetD });
    doc.text(b[2], x0 + 16, y0 + 10, { size: 9, color: C.grey });
  });
  // три факта о карте
  const facts = [[`${dom.planet.name}`, 'сильная планета'], [{ fire: 'Огонь', earth: 'Земля', air: 'Воздух', water: 'Вода' }[dom.topElem], 'главная стихия'], [`${pats.length}`, pats.length === 1 ? 'особая фигура' : 'особых фигуры']];
  facts.forEach((f, i) => {
    const x0 = L + i * (bw3 + 12), y0 = H - 530;
    V.rrect(doc, x0, y0, bw3, 72, 18, '#FFFFFF', C.line, 1);
    doc.text(String(f[0]).toUpperCase(), x0 + 16, y0 + 36, { font: 'H', size: 20, color: C.ink });
    doc.text(f[1], x0 + 16, y0 + 16, { size: 9.5, color: C.grey });
  });
  doc.y = H - 560;
  if (r.note) doc.paragraph(r.note, { size: 9.5, color: C.grey });

  // --- таблицы
  doc.newPage();
  V.section(doc, 'Ваши планеты', 'Знак, градус и дом каждой планеты. Красным отмечены ретроградные.');
  const table = (heads, xs, rows, rowH = 23) => {
    doc.ensure(40 + rows.length * rowH);
    const top0 = doc.y;
    heads.forEach((h, i) => doc.text(h, xs[i], top0 - 10, { font: 'H', size: 10, color: C.violetD }));
    doc.y = top0 - 18;
    rows.forEach((row, ri) => { const t0 = doc.y; if (ri % 2 === 0) V.rrect(doc, L - 6, t0 - rowH + 4, W + 12, rowH, 8, C.lav2);
      row.forEach((c, i) => { if (c == null) return; const o = typeof c === 'object' ? c : { t: c }; doc.text(String(o.t), xs[i], t0 - 12, { font: o.b ? 'B' : 'R', size: o.s || 10.5, color: o.c || C.ink }); });
      doc.y = t0 - rowH; });
    doc.space(10);
  };
  table(['ПЛАНЕТА', 'ЗНАК', 'ГРАДУС', ...(r.houses ? ['ДОМ'] : []), 'СТИХИЯ'], [L, L + 100, L + 200, ...(r.houses ? [L + 270] : []), L + 410],
    r.planets.map((p) => [{ t: p.name, b: true, c: p.retro ? C.red : C.ink }, p.signName, { t: p.degree, c: C.grey }, ...(r.houses ? [{ t: p.house ? `${p.house}: ${T.HOUSE_SHORT[p.house - 1]}` : '', c: C.grey, s: 10 }] : []), { t: { fire: 'огонь', earth: 'земля', air: 'воздух', water: 'вода' }[EL[p.sign]], c: C.grey, s: 10 }]), 21);
  if (r.houses) {
    doc.ensure(130 + 12 * 20);
    V.section(doc, 'Дома гороскопа', 'Двенадцать сфер жизни: в каком знаке начинается каждая и какие планеты в ней стоят.');
    table(['ДОМ', 'СФЕРА', 'ЗНАК', 'ПЛАНЕТЫ'], [L, L + 40, L + 250, L + 340],
      r.houses.map((h) => [{ t: h.n, b: true }, { t: ['личность и внешность', 'деньги и ценности', 'общение и учеба', 'дом и семья', 'любовь, дети, творчество', 'работа и здоровье', 'партнерство и брак', 'кризисы и общие деньги', 'путешествия и смысл', 'карьера и статус', 'друзья и цели', 'уединение и тайны'][h.n - 1], s: 10 }, h.cuspSign, { t: h.planets.join(', ') || '-', c: h.planets.length ? C.violetD : C.grey2, s: 10, b: h.planets.length > 0 }]), 20);
  }
  doc.ensure(140 + r.aspects.length * 21);
  V.section(doc, 'Аспекты', 'Связи между планетами вашей карты. Подробная расшифровка главных связей дальше в отчете.');
  table(['СВЯЗЬ', 'ТИП', 'ОРБИС'], [L, L + 300, L + 420],
    r.aspects.map((a) => [{ t: `${a.a} и ${a.b}`, b: true }, { t: a.type, c: a.type === 'соединение' ? C.violetD : a.nature === 'harmony' ? C.green : C.red, b: true }, { t: `${String(a.orb).replace('.', ',')}°`, c: C.grey }]), 21);

  // --- карта в цифрах
  doc.ensure(300);
  V.section(doc, 'Карта в цифрах', 'Стихии и кресты, сильная планета и особые фигуры карты.');
  const ELN = { fire: ['Огонь', '#F08A5D'], earth: ['Земля', '#6BAF7B'], air: ['Воздух', '#6E8FE0'], water: ['Вода', '#4FB3C8'] };
  const tot = Object.values(r.balance.count).reduce((x, y) => x + y, 0) || 1;
  { const top = doc.y, cw = (W - 16) / 2;
    doc.text('СТИХИИ', L, top - 12, { font: 'H', size: 12, color: C.grey });
    Object.entries(ELN).forEach(([k, [nm, col]], i) => { const y0 = top - 34 - i * 24; doc.text(nm, L, y0, { font: 'B', size: 10.5, color: C.ink }); V.meter(doc, L + 62, y0 - 1, cw - 100, r.balance.count[k], tot, col); doc.text(String(r.balance.count[k]), L + cw - 28, y0, { font: 'H', size: 12, color: col }); });
    const MN = { cardinal: 'Кардинальный', fixed: 'Фиксированный', mutable: 'Мутабельный' };
    doc.text('КРЕСТЫ', L + cw + 16, top - 12, { font: 'H', size: 12, color: C.grey });
    Object.entries(MN).forEach(([k, nm], i) => { const y0 = top - 34 - i * 24, x0 = L + cw + 16; doc.text(nm, x0, y0, { font: 'B', size: 10.5, color: C.ink }); V.meter(doc, x0 + 104, y0 - 1, cw - 140, r.balance.modes[k], tot, C.violet); doc.text(String(r.balance.modes[k]), x0 + cw - 28, y0, { font: 'H', size: 12, color: C.violet }); });
    doc.y = top - 34 - 4 * 24 - 4; }
  for (const t of [...(r.balance.notes || []), ...(r.balance.modeNotes || [])].slice(0, 4)) doc.bullet(t, { size: 10.5 });
  V.card(doc, { title: `Сильная планета карты: ${dom.planet.name}`, tag: 'доминанта', tagColor: [C.violet, '#FFFFFF'], stripe: C.violet,
    text: `${dom.planet.name} ${T.SIGN_LOC[dom.planet.sign]}${dom.planet.house ? `, ${dom.planet.house} дом` : ''}. Эта планета звучит в вашей карте громче других и дает ${NP.PLANET_GIFT[dom.planet.key]}. Опирайтесь на это качество, когда выбираете работу, хобби и стиль жизни.`,
    rows: [{ label: 'Вторая по силе', text: `${dom.second.name}: ${NP.PLANET_GIFT[dom.second.key]}.` }, ...(dom.topHouse && dom.topHouse.count >= 2 ? [{ label: 'Главная сфера жизни', text: `${dom.topHouse.n} дом, ${T.HOUSE_THEME[dom.topHouse.n - 1]}: здесь ${dom.topHouse.count} планет${dom.topHouse.count < 5 ? 'ы' : ''}, сюда уходит больше всего вашей энергии.` }] : [])] });
  const PAT = {
    stellium: (o) => ({ title: `${o.planets.length} планеты ${T.SIGN_LOC[o.sign]}: ${o.planets.join(', ')}`, text: o.sign === P2('sun').sign ? `Здесь же ваше Солнце, поэтому черты ${NP.SIGN_TRAITS[o.sign].gen} в вас выражены вдвойне: ${NP.SIGN_TRAITS[o.sign].q}. Это ваша главная сила и главный перекос одновременно, подробнее в разделе «Главное о вас».` : NP.stelliumText(o) }),
    stelliumHouse: (o) => ({ title: `${o.planets.length} планеты в ${o.house} доме: ${o.planets.join(', ')}`, text: NP.stelliumHouseText(o) }),
    grandTrine: (o) => ({ title: 'Большой трин', text: `${o.planets.join(', ')} образуют треугольник гармонии. Это природный дар: в этой теме все дается легко. Задача не расслабляться и развивать его.` }),
    tSquare: (o) => ({ title: 'Тау-квадрат', text: `${o.planets.join(' и ')} в оппозиции, ${o.apex} в напряжении к обоим. Это двигатель вашей карты: постоянное напряжение, которое дает энергию и толкает к росту.` }),
  };
  if (pats.length) V.tiles(doc, pats.slice(0, 4).map((o) => ({ ...PAT[o.kind](o), color: o.kind === 'tSquare' ? C.red : o.kind === 'grandTrine' ? C.green : C.gold })));

  // --- главное о вас
  doc.newPage();
  V.section(doc, 'Главное о вас', 'Ваш характер: из чего он складывается и как с ним жить.');
  writeSec('Характер');
  const stS = NP.SIGN_TRAITS[P2('sun').sign], stM = NP.SIGN_TRAITS[P2('moon').sign];
  const bigSt = pats.find((o) => o.kind === 'stellium' && o.sign !== P2('sun').sign);
  const cap0 = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  V.columns(doc, [
    { title: 'Ваши сильные стороны', color: C.green, bg: C.greenBg, items: [
      `${cap0(stS.gift)}.`,
      `Сильная планета карты ${dom.planet.name}: ${NP.PLANET_GIFT[dom.planet.key]}.`,
      `Ваши таланты: ${NP.ELEM_TALENT[dom.topElem].slice(0, 3).join(', ')}.`,
      ...(bigSt ? [`${cap0(NP.SIGN_TRAITS[bigSt.sign].gift)}.`] : [`${cap0(stM.gift)}.`]),
    ] },
    { title: 'Над чем работать', color: C.red, bg: C.redBg, items: [
      `${cap0(stS.risk)}.`,
      ...(bigSt ? [`${cap0(NP.SIGN_TRAITS[bigSt.sign].risk)}.`] : [`${cap0(stM.risk)}.`]),
      `${cap0(NP.NODE_TASK[r.node.sign])}: это ваша главная задача на жизнь.`,
      ...(r.balance.notes || []).filter((t) => /^Нет /.test(t)).slice(0, 1),
    ] },
  ]);

  // --- сферы жизни
  const sphere = (name, sub, chips, box, tips) => {
    doc.ensure(220);
    V.section(doc, name, sub);
    if (chips.length) { let cx = L; const cy = doc.y - 18; for (const c of chips) { const w = V.tw('B', 9, c) + 14; if (cx + w > L + W) break; cx += V.chip(doc, cx, cy, c, '#FFFFFF', C.violetD, 9) + 6; } doc.y = cy - 14; }
    if (box) V.card(doc, box);
    writeSec(name);
    if (tips && tips.length) V.tipsBox(doc, 'Что делать', tips);
  };
  const v = P2('venus'), ma = P2('mars'), j = P2('jupiter'), sa = P2('saturn'), mo = P2('moon');
  const at = (p) => `${p.name} ${T.SIGN_LOC[p.sign]}${p.house ? `, ${p.house} дом` : ''}`;
  const moneyEl = EL[HS(2) ? HS(2).signKey : v.sign], careerEl = EL[r.big3.mc ? r.big3.mc.signKey : P2('sun').sign];
  sphere('Любовь и отношения', 'Как вы любите, кого выбираете и что вам нужно в паре.', [at(v), at(ma), ...(HS(7) ? [`7 дом в знаке ${HS(7).cuspSign}`] : [])],
    { title: 'Какой партнер вам подходит', stripe: C.red, bg: '#FFF7F8', text: HS(7) ? NP.DESC_PARTNER[HS(7).signKey] : NP.DESC_PARTNER[NP.opp(P2('sun').sign)], rows: [{ label: 'Как любит ваша Венера', text: NP.VENUS_LOVE[v.sign], color: C.red }] }, NP.LOVE_TIPS[v.sign]);
  sphere('Деньги', 'Как к вам приходят деньги и где ваша удача.', [at(j), ...(HS(2) ? [`2 дом в знаке ${HS(2).cuspSign}`] : []), at(v)],
    { title: 'Ваш денежный стиль', stripe: C.gold, bg: '#FFF8F2', text: HS(2) ? NP.MONEY_2[HS(2).signKey] : NP.MONEY_2[v.sign], rows: [{ label: 'Где удача', text: j.house ? `Юпитер в ${j.house} доме: рост и деньги приходят ${NP.JUP_HOUSE[j.house - 1]}.` : `Юпитер ${T.SIGN_LOC[j.sign]}: ${j.signText || ''}`, color: '#B8662A' }] }, NP.MONEY_TIPS[moneyEl]);
  const mcKey = r.big3.mc ? r.big3.mc.signKey : P2('sun').sign;
  sphere('Призвание и работа', 'В чем вы можете стать мастером и какие роли вам подходят.', [...(r.big3.mc ? [`Середина неба ${T.SIGN_LOC[r.big3.mc.signKey]}`] : []), at(sa), at(P2('sun'))],
    { title: 'Профессии и роли, которые вам подходят', stripe: C.green, bg: '#F5FBF7', text: `${NP.MC_CAREER[mcKey].map((x, i) => i ? x : x.charAt(0).toUpperCase() + x.slice(1)).join(', ')}.`, rows: [{ label: 'Ваши рабочие таланты', text: `${NP.ELEM_TALENT[dom.topElem].map((x, i) => i ? x : x.charAt(0).toUpperCase() + x.slice(1)).join(', ')}.`, color: C.green }] }, NP.CAREER_TIPS[careerEl]);
  sphere('Дом и семья', 'Что для вас дом, какой нужен быт и откуда вы берете силы.', [at(mo), ...(HS(4) ? [`4 дом в знаке ${HS(4).cuspSign}`] : [])],
    HS(4) ? { title: 'Ваш дом', stripe: C.violet, text: NP.HOME_IC[HS(4).signKey] } : null, NP.HOME_TIPS[EL[mo.sign]]);
  sphere('Путь и задачи', 'Куда вам расти: задача по Северному узлу.', [`Северный узел ${T.SIGN_LOC[r.node.sign]}${r.node.house ? `, ${r.node.house} дом` : ''}`],
    { title: 'Ваша жизненная задача', stripe: C.violet, text: `${NP.NODE_TASK[r.node.sign].charAt(0).toUpperCase()}${NP.NODE_TASK[r.node.sign].slice(1)}.` }, NP.NODE_TIPS[r.node.sign]);

  // --- главные связи: описание
  doc.ensure(260);
  V.section(doc, 'Главные связи планет', 'Расшифровка самых сильных аспектов: что дается легко и где зона роста.');
  const TAG = { harmony: ['гармония', [C.greenBg, C.green], C.green], tension: ['напряжение', [C.redBg, C.red], C.red] };
  const seenAdv = new Set(), seenType = new Set();
  for (const a of r.aspects.slice(0, 8)) {
    const t = a.type === 'соединение' ? ['соединение', ['#ECE6FB', C.violetD], C.violet] : (TAG[a.nature] || TAG.harmony);
    const more = (a.more || '').replace(/(Это ваш ресурс[^.]*\.|Это зона роста[^.]*\.|Используйте[^.]*\.)/, '').trim();
    const adv = (a.more || '').match(/(Это ваш ресурс[^.]*\.|Это зона роста[^.]*\.|Используйте[^.]*\.)/);
    const showAdv = adv && !seenAdv.has(adv[1]); if (adv) seenAdv.add(adv[1]);
    const firstType = !seenType.has(a.type);
    V.card(doc, { title: `${a.a} ${a.type} ${a.b}`, tag: t[0], tagColor: t[1], stripe: t[2], text: a.text, rows: [...(seenType.has(a.type) ? [] : [{ label: `Что значит ${a.type}`, text: more }]), ...(showAdv ? [{ label: 'Как использовать', text: adv[1], box: true, color: t[2] }] : [])] });
    seenType.add(a.type); void firstType;
  }

  // --- 2027 год
  let yf = null; try { yf = yearForecast(person, 2027); } catch (e) { yf = null; }
  if (yf && yf.main && yf.main.length) {
    doc.ensure(220);
    V.section(doc, 'Главное в 2027 году', 'Самые заметные влияния года на вашу карту.');
    for (const t of yf.main.slice(0, 4)) doc.bullet(t, { size: 10.5 });
    const t0 = doc.y - 6, h = 58;
    V.rrect(doc, L, t0 - h, W, h, 16, C.lav);
    doc.text('ПОДРОБНО ПО МЕСЯЦАМ', L + 18, t0 - 22, { font: 'H', size: 12, color: C.violetD });
    doc.text('Личный прогноз на 2027 год: lunarius.ru/prognoz-2027', L + 18, t0 - 40, { size: 10.5, color: C.ink });
    doc.y = t0 - h - 10;
  }
  ending(doc);
  return { pdf: doc.render(), usedAI: Boolean(res.text), error: res.error || null };
}
const SIGN_KEY = (ru) => Object.keys(T.SIGN_RU).find((k) => T.SIGN_RU[k] === ru);

// ---------- 3. Подбор удачной даты
const EVENTS = {
  wedding: { name: 'свадьба', title: 'Свадьба', acc: 'свадьбы', moon: ['taurus', 'cancer', 'leo', 'libra'], planets: ['venus', 'moon', 'jupiter'], merc: -1, venus: -3, mars: -1 },
  move: { name: 'переезд', title: 'Переезд', acc: 'переезда', moon: ['taurus', 'cancer', 'virgo', 'capricorn'], planets: ['moon', 'saturn', 'venus'], merc: -2, venus: -0.5, mars: -1.5 },
  contract: { name: 'подписание договора', title: 'Подписание договора', acc: 'подписания договора', moon: ['gemini', 'virgo', 'libra', 'capricorn'], planets: ['mercury', 'saturn', 'jupiter'], merc: -3, venus: -0.5, mars: -0.5 },
  job: { name: 'выход на новую работу', title: 'Новая работа', acc: 'выхода на новую работу', moon: ['taurus', 'leo', 'virgo', 'capricorn'], planets: ['mc', 'sun', 'saturn', 'mercury'], merc: -2, venus: 0, mars: -0.5 },
  interview: { name: 'собеседование и переговоры', title: 'Собеседование и переговоры', acc: 'собеседования и переговоров', moon: ['gemini', 'leo', 'virgo', 'libra', 'capricorn'], planets: ['mercury', 'sun', 'mc', 'jupiter'], merc: -2.5, venus: 0, mars: -1 },
  launch: { name: 'запуск проекта', title: 'Запуск проекта или начало дела', acc: 'запуска проекта', moon: ['aries', 'leo', 'sagittarius', 'capricorn'], planets: ['sun', 'mars', 'jupiter', 'mc'], merc: -2, venus: -0.5, mars: -2 },
  purchase: { name: 'крупная покупка', title: 'Крупная покупка', acc: 'крупной покупки', moon: ['taurus', 'virgo', 'libra', 'capricorn'], planets: ['venus', 'jupiter', 'saturn'], merc: -2, venus: -2, mars: -0.5 },
  romance: { name: 'свидание или важный разговор', title: 'Свидание или важный разговор', acc: 'свидания или важного разговора', moon: ['taurus', 'cancer', 'leo', 'libra', 'pisces'], planets: ['venus', 'moon', 'mars'], merc: -1, venus: -3, mars: -1 },
  renovation: { name: 'ремонт и новоселье', title: 'Ремонт и новоселье', acc: 'ремонта и новоселья', moon: ['taurus', 'cancer', 'virgo', 'capricorn'], planets: ['saturn', 'moon', 'mars', 'venus'], merc: -1.5, venus: -1, mars: -1.5 },
  study: { name: 'учеба и экзамены', title: 'Учеба и экзамены', acc: 'учебы и экзаменов', moon: ['gemini', 'virgo', 'sagittarius', 'aquarius'], planets: ['mercury', 'jupiter', 'saturn'], merc: -2.5, venus: 0, mars: -0.5 },
  trip: { name: 'поездка', title: 'Поездка или отпуск', acc: 'поездки', moon: ['gemini', 'sagittarius', 'aquarius', 'leo'], planets: ['jupiter', 'mercury', 'sun'], merc: -1.5, venus: 0, mars: -1 },
};
const WD = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
function retroAt(body, t) {
  const l1 = eclipticOfDate(body, A.MakeTime(new Date(t - 12 * 3600000))), l2 = eclipticOfDate(body, A.MakeTime(new Date(t + 12 * 3600000)));
  let d = l2 - l1; if (d > 180) d -= 360; if (d < -180) d += 360; return d < 0;
}
function dateDays(person, evKey, fromIso, ndays = 90) {
  const ev = EVENTS[evKey];
  const [y0, m0, d0] = fromIso.split('-').map(Number);
  const start = Date.UTC(y0, m0 - 1, d0, 9); // 12:00 по Москве
  // личные дни из гороскопа на месяц
  const monthCache = {};
  const personal = (y, m, d) => {
    const k = y + '-' + m;
    if (!monthCache[k]) { try { monthCache[k] = Mo.monthFacts(person, y, m, null); } catch (e) { monthCache[k] = null; } }
    const mf = monthCache[k]; if (!mf) return { score: 0, events: [] };
    return mf.days[d] || { score: 0, events: [] };
  };
  // затмения и фазы
  const ecl = [];
  let le = A.SearchLunarEclipse(new Date(start - 20 * 86400000));
  while (le.peak.date.getTime() < start + (ndays + 20) * 86400000) { ecl.push({ t: le.peak.date.getTime(), kind: 'лунное затмение' }); le = A.NextLunarEclipse(le.peak); }
  let se = A.SearchGlobalSolarEclipse(new Date(start - 20 * 86400000));
  while (se.peak.date.getTime() < start + (ndays + 20) * 86400000) { ecl.push({ t: se.peak.date.getTime(), kind: 'солнечное затмение' }); se = A.NextGlobalSolarEclipse(se.peak); }
  const out = [];
  for (let i = 0; i < ndays; i++) {
    const t = start + i * 86400000;
    const dt = new Date(t + MSK);
    const y = dt.getUTCFullYear(), m = dt.getUTCMonth(), d = dt.getUTCDate();
    const moonLon = A.EclipticGeoMoon(A.MakeTime(new Date(t))).lon;
    const moonSign = SIGNS[Math.floor(norm(moonLon) / 30)];
    const phase = A.MoonPhase(new Date(t));
    let score = 0; const plus = [], minus = [];
    const waxing = phase > 0 && phase < 180;
    if (phase < 12 || phase > 348) { score -= 2.5; minus.push('новолуние'); }
    else if (Math.abs(phase - 180) < 12) { score -= 2; minus.push('полнолуние'); }
    else if (waxing) { score += 1; plus.push('растущая Луна'); }
    else { score -= 0.8; }
    const nearE = ecl.find((e) => Math.abs(e.t - t) < 3.5 * 86400000);
    if (nearE) { score -= 3; minus.push(`рядом ${nearE.kind}`); }
    if (ev.moon.includes(moonSign)) { score += 1.2; plus.push(`Луна ${T.SIGN_LOC[moonSign]}`); }
    if (moonSign === 'scorpio' || moonSign === 'pisces') score -= 0.4;
    if (ev.merc && retroAt(A.Body.Mercury, t)) { score += ev.merc; minus.push('ретроградный Меркурий'); }
    if (ev.venus && retroAt(A.Body.Venus, t)) { score += ev.venus; minus.push('ретроградная Венера'); }
    if (ev.mars && retroAt(A.Body.Mars, t)) { score += ev.mars; minus.push('ретроградный Марс'); }
    const pd = personal(y, m, d);
    let ps = 0;
    for (const e of pd.events || []) {
      const rel = ev.planets.includes(e.tp) || ev.planets.includes(e.np);
      ps += e.w * (rel ? 1.5 : 0.6);
      if (e.kind === 'station') { if (rel && minus.length < 5) minus.push(`${T.PLANET_RU[e.tp]} меняет направление`); continue; }
      if (!T.ASPECT_RU[e.type]) continue;
      if (e.w >= 0.7 && rel && plus.length < 5) plus.push(`${T.PLANET_RU[e.tp]} ${T.ASPECT_RU[e.type]} к вашей карте`);
      if (e.w <= -0.7 && rel && minus.length < 5) minus.push(`${T.PLANET_RU[e.tp]} ${T.ASPECT_RU[e.type]} к вашей карте`);
    }
    score += Math.max(-3, Math.min(3, ps));
    out.push({ iso: `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`, y, m, d, wd: dt.getUTCDay(), moonSign, waxing, phase, score: Math.round(score * 100) / 100, plus, minus });
  }
  return out;
}
// лучшие даты: без новолуний, полнолуний и затмений; ретроградная планета исключает день,
// только если она важна для события (штраф -2 и сильнее); растущая Луна обязательна, пока хватает дат
function pickBest(days, n = 5, evKey = null) {
  const ev = EVENTS[evKey] || {};
  const RETRO = [['Меркурий', ev.merc], ['Венера', ev.venus], ['Марс', ev.mars]];
  const hard = (x) => x.minus.some((m) => /новолуние|полнолуние|затмение/.test(m));
  const strongRetro = (x) => RETRO.some(([nm, w]) => (w || 0) <= -2 && x.minus.some((m) => m.startsWith('ретроградн') && m.includes(nm)));
  const tiers = [
    (x) => !hard(x) && !strongRetro(x) && x.waxing,
    (x) => !hard(x) && !strongRetro(x),
    (x) => !hard(x),
  ];
  const best = [];
  for (const f of tiers) {
    for (const x of days.filter(f).sort((p, q) => q.score - p.score)) {
      if (best.length >= n) break;
      if (best.every((y) => Math.abs(new Date(y.iso) - new Date(x.iso)) >= 2 * 86400000)) best.push(x);
    }
    if (best.length >= n) break;
  }
  return best.sort((p, q) => p.iso.localeCompare(q.iso));
}

// ---------- оформление отчета «Подбор удачной даты»
const { textWidth: tw0, FONTS } = require('./pdf');
const EV_TIP = {
  wedding: 'Роспись назначайте на первую половину дня: так день начинается спокойно. Праздник можно продолжить вечером.',
  romance: 'Выберите спокойное место и время без спешки. Важный разговор лучше начинать с того, что вас объединяет.',
  move: 'Первые вещи и ключи лучше занести в дом утром. Сложные бытовые решения отложите на следующий день.',
  renovation: 'В этот день хорошо начать: подписать смету, сделать первый замер или занести первую мебель.',
  contract: 'Перечитайте документ утром на свежую голову и подпишите в первой половине дня.',
  interview: 'Подготовьте 2-3 коротких примера своих успехов. Первые минуты разговора задают тон всей встрече.',
  job: 'В первый рабочий день больше слушайте и запоминайте имена: так вы быстрее станете своим в команде.',
  launch: 'Сделайте первый публичный шаг в этот день: анонс, первую продажу или первую встречу с клиентом.',
  purchase: 'Сравните условия еще раз утром и оплатите покупку в этот же день, не откладывая на вечер.',
  study: 'Повторите главное накануне вечером и не учите новое в день экзамена. Утром короткая прогулка поможет собраться.',
  trip: 'Выезжайте в первой половине дня. Документы и билеты проверьте накануне вечером.',
};
const MOON_TIP = {
  aries: 'Луна в Овне дает решимость: хорошо делать первый шаг, но не спешите в мелочах.',
  taurus: 'Луна в Тельце любит спокойный темп, вкусную еду и красивые вещи: добавьте их в этот день.',
  gemini: 'Луна в Близнецах помогает общению: хороший день для звонков, приглашений и договоренностей.',
  cancer: 'Луна в Раке про семью и уют: позовите близких, домашняя атмосфера сделает день теплым.',
  leo: 'Луна во Льве любит праздник и внимание: не стесняйтесь яркости и красивых жестов.',
  virgo: 'Луна в Деве хороша для порядка и деталей: составьте список и проверьте мелочи заранее.',
  libra: 'Луна в Весах поддерживает гармонию и договоренности: день для красоты и компромиссов.',
  scorpio: 'Луна в Скорпионе усиливает чувства: держите разговор спокойным и не давите.',
  sagittarius: 'Луна в Стрельце дает легкость и оптимизм: хороший день для поездок и больших планов.',
  capricorn: 'Луна в Козероге любит план и ответственность: все, что начато в этот день, держится долго.',
  aquarius: 'Луна в Водолее про свободу и друзей: оставьте место для импровизации.',
  pisces: 'Луна в Рыбах делает день мягким и чувствительным: не перегружайте его делами.',
};
const RETRO_TXT = { 'Меркурий': 'больше путаницы в документах, сообщениях и договоренностях', 'Венера': 'чувства и деньги просят перепроверки, легко ошибиться с выбором', 'Марс': 'меньше энергии, больше задержек и споров' };
function plusNice(p, ev) {
  if (p === 'растущая Луна') return 'Растущая Луна: время начинать и приумножать';
  if (/^Луна в /.test(p)) return `${p}: удачный знак Луны для ${ev.acc}`;
  const m = p.match(/^(\S+) (трин|секстиль|соединение) к вашей карте$/);
  if (m) return `${m[1]} ${m[2]} к вашей карте: личная поддержка в этот день`;
  return p;
}
function minusNice(p) {
  const r = p.match(/^ретроградн\S+ (\S+)$/);
  if (r) return `ретроградный ${r[1]}: ${RETRO_TXT[r[1]] || 'больше задержек'}`.replace('ретроградный Венера', 'ретроградная Венера');
  const st = p.match(/^(\S+) меняет направление$/);
  if (st) return `${st[1]} меняет направление: день нестабильный, планы могут сдвинуться`;
  const m = p.match(/^(\S+) (квадрат|оппозиция) к вашей карте$/);
  if (m) return `${m[1]} ${m[2]} к вашей карте: возможна усталость или спешка, оставьте запас времени`;
  return p;
}
const capF = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const sc = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1).replace('.', ',');
// календарь месяца: скругленные клетки, лучшие даты фиолетовые, хорошие зеленые, сложные красные
function periodGrid(doc, arr, bestSet) {
  const C = V.C, y = arr[0].y, m = arr[0].m, nd = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const first = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7;
  const byD = Object.fromEntries(arr.map((x) => [x.d, x]));
  const rows = Math.ceil((first + nd) / 7), ch = 42;
  doc.ensure(rows * ch + 56);
  doc.text(`${cap(Mo.MONTHS[m])} ${y}`.toUpperCase(), doc.m.left, doc.y - 16, { font: 'H', size: 15, color: C.violetD });
  doc.y -= 28;
  const L = doc.m.left, cw = doc.width / 7, gap = 4;
  ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].forEach((d, i) => { const w = tw0(FONTS.B, 9, d); doc.text(d, L + i * cw + (cw - w) / 2, doc.y - 9, { font: 'B', size: 9, color: i > 4 ? '#B04A7A' : C.grey2 }); });
  doc.y -= 16;
  const fill = { b: C.violet, g: C.greenBg, r: C.redBg, n: '#F4F1FA', o: '#FBFAFD' }, ink = { b: '#FFFFFF', g: '#1F7A45', r: '#B42A22', n: C.ink, o: '#CFC9DB' };
  for (let d = 1; d <= nd; d++) {
    const idx = first + d - 1, col = idx % 7, row = Math.floor(idx / 7);
    const x = L + col * cw + gap / 2, top = doc.y - row * ch, yy = top - ch + gap;
    const it = byD[d];
    const hard = it && it.minus.some((t) => /новолуние|полнолуние|затмение/.test(t));
    const k = !it ? 'o' : bestSet.has(it.iso) ? 'b' : (it.score > 0.8 && !hard) ? 'g' : (it.score <= -1 || hard) ? 'r' : 'n';
    V.rrect(doc, x, yy, cw - gap, ch - gap, 8, fill[k]);
    doc.text(String(d), x + 7, top - 17, { font: 'H', size: 13, color: ink[k] });
    if (it && (k === 'b' || /новолуние|полнолуние/.test(it.minus.join(' ')))) V.moon(doc, x + cw - gap - 11, top - 12, 5, it.phase, k === 'b' ? '#8E7BE0' : '#DDD6EE', k === 'b' ? '#FFFFFF' : C.gold);
    if (k === 'b') doc.text('лучшая', x + 7, yy + 6, { font: 'B', size: 7, color: '#FFFFFF' });
  }
  doc.y -= rows * ch + 12;
}
const dLabel = (x) => `${x.d} ${MGEN[x.m]} ${x.y}, ${WD[x.wd]}`;
// непрерывные отрезки дней по условию
function ranges(days, f) {
  const out = []; let cur = null;
  for (const x of days) { if (f(x)) { if (!cur) cur = [x, x]; else cur[1] = x; } else if (cur) { out.push(cur); cur = null; } }
  if (cur) out.push(cur);
  return out;
}
const dm = (x) => `${x.d} ${MGEN[x.m]}`;
async function makeDate(person, cityName, evKey, fromIso, months = 3) {
  const ev = EVENTS[evKey] || EVENTS.launch;
  const [fy0, fm0, fd0] = fromIso.split('-').map(Number);
  const ndays = Math.round((Date.UTC(fy0, fm0 - 1 + months, fd0) - Date.UTC(fy0, fm0 - 1, fd0)) / 86400000);
  const days = dateDays(person, evKey, fromIso, ndays);
  let best = pickBest(days, 5, evKey).filter((x) => x.score > 0);
  if (best.length < 5) {
    // хороших дней мало: ищем еще до 90 дней после периода
    const nx = new Date(Date.UTC(days[days.length - 1].y, days[days.length - 1].m, days[days.length - 1].d + 1));
    const more = dateDays(person, evKey, nx.toISOString().slice(0, 10), 90);
    const extra = pickBest(more, 5, evKey).filter((x) => x.score > 0).slice(0, 5 - best.length).map((x) => ({ ...x, after: true }));
    best = best.concat(extra);
  }
  const top = [...best].filter((x) => !x.after).sort((p, q) => q.score - p.score)[0] || best[0];
  const last = days[days.length - 1];
  const C = V.C, H = 841.89;
  const doc = new Doc({ footer: `Lunarius.ru · Подбор удачной даты${person.name ? ' · ' + person.name : ''}` });
  const L = doc.m.left, W = doc.width;
  const per = `с ${days[0].d} ${MGEN[days[0].m]} по ${last.d} ${MGEN[last.m]} ${last.y}`;

  // --- обложка: главная дата
  V.band(doc, H - 520, 520, C.lav);
  V.circle(doc, 530, H - 60, 110, '#EDE4FF'); V.circle(doc, 70, H - 520, 80, C.peach);
  doc.text('LUNARIUS', L, H - 70, { font: 'H', size: 14, color: C.violet });
  doc.text('УДАЧНАЯ ДАТА', L, H - 140, { font: 'H', size: 40, color: C.ink });
  doc.text(ev.title.toUpperCase(), L, H - 180, { font: 'H', size: ev.title.length > 22 ? 22 : 30, color: C.violet });
  let yy = H - 212;
  if (person.name) { doc.text(person.name, L, yy, { font: 'B', size: 16, color: C.violetD }); yy -= 20; }
  doc.text(P.birthLine(person, cityName), L, yy, { size: 10.5, color: C.grey });
  doc.text(`Период подбора: ${per}`, L, yy - 16, { size: 10.5, color: C.grey });
  if (top) {
    const cy = H - 430, bx = L + 30, bw = W - 60;
    V.rrect(doc, bx, cy - 50, bw, 170, 24, '#FFFFFF');
    doc.text('ЛУЧШАЯ ДАТА', bx + 24, cy + 92, { font: 'H', size: 12, color: C.grey2 });
    doc.text(`${top.d} ${MGEN[top.m]}`.toUpperCase(), bx + 24, cy + 46, { font: 'H', size: 44, color: C.violetD });
    doc.text(`${cap(WD[top.wd])}, ${top.y}`, bx + 24, cy + 22, { font: 'B', size: 12, color: C.ink });
    V.moon(doc, bx + bw - 60, cy + 64, 26, top.phase);
    const ml = `Луна ${T.SIGN_LOC[top.moonSign]}`, ml2 = top.waxing ? 'растущая' : 'убывающая';
    doc.text(ml, bx + bw - 60 - V.tw('B', 10, ml) / 2, cy + 24, { font: 'B', size: 10, color: C.ink });
    doc.text(ml2, bx + bw - 60 - V.tw('R', 9.5, ml2) / 2, cy + 11, { size: 9.5, color: C.grey });
    doc.text(`Сила дня ${sc(top.score)}`, bx + 24, cy - 8, { font: 'B', size: 10.5, color: C.green });
    V.scaleBar(doc, bx + 24, cy - 32, bw - 48, Math.max(-10, Math.min(10, top.score * 1.6)));
    // запасные даты
    const rest = best.filter((x) => x !== top);
    const gw = (W - 12 * (rest.length - 1)) / Math.max(1, rest.length), gy = H - 590;
    doc.text('ЕЩЕ ХОРОШИЕ ДАТЫ', L, gy + 74, { font: 'H', size: 12, color: C.grey });
    rest.forEach((x, i) => {
      const gx = L + i * (gw + 12);
      V.rrect(doc, gx, gy - 6, gw, 70, 14, C.lav2, C.line, 1);
      doc.text(dm(x), gx + 12, gy + 38, { font: 'H', size: 17, color: C.violetD });
      doc.text(WD[x.wd], gx + 12, gy + 20, { size: 9.5, color: C.grey });
      doc.text(sc(x.score), gx + 12, gy + 4, { font: 'B', size: 9.5, color: x.score >= 0 ? C.green : C.red });
      V.moon(doc, gx + gw - 18, gy + 44, 8, x.phase);
    });
  } else {
    doc.y = H - 420; doc.paragraph('В этом периоде нет дней без сильных помех. В календаре ниже выберите зеленые дни с наибольшей оценкой.', { size: 12 });
  }
  doc.y = H - 640;
  doc.paragraph('Даты подобраны по вашей натальной карте и небу на каждый день периода: фаза и знак Луны, ретроградные планеты, затмения и личные аспекты планет к вашей карте. Сила дня показывает, насколько день поддерживает ваше событие: выше нуля хорошо, ниже нуля лучше выбрать другой день.', { size: 10.5, color: C.grey, lead: 1.55 });

  // --- 5 лучших дат
  doc.newPage();
  V.section(doc, `Лучшие даты для ${ev.acc}`, 'Сначала самая сильная дата, за ней запасные по порядку. В каждой карточке: что помогает, что учесть и совет на день.');
  const tip = EV_TIP[evKey] || '';
  [top, ...best.filter((x) => x !== top)].filter(Boolean).forEach((x, i) => {
    const plus = x.plus.map((p) => plusNice(p, ev));
    const minus = x.minus.map(minusNice);
    V.card(doc, {
      title: `${capF(dLabel(x))}`, tag: x === top ? 'лучшая дата' : `сила ${sc(x.score)}`, tagColor: x === top ? [C.violet, '#FFFFFF'] : [C.greenBg, C.green], stripe: x === top ? C.violet : C.green,
      text: `Луна ${T.SIGN_LOC[x.moonSign]}, ${x.waxing ? 'растущая' : 'убывающая'}.${x.after ? ' Эта дата после выбранного периода: внутри него хороших дней меньше пяти.' : ''}`,
      rows: [
        { label: 'Что помогает', text: plus.length ? plus.join('. ') + '.' : 'Серьезных помех нет: день ровный и спокойный.', color: C.green },
        { label: 'Что учесть', text: minus.length ? capF(minus.join('. ')) + '.' : 'Серьезных помех нет.', color: C.red },
        { label: 'Совет на день', text: x === top ? tip : (MOON_TIP[x.moonSign] || tip), box: true, color: C.violetD },
      ],
    });
    void i;
  });

  // --- почему много красного: важные ретроградные планеты
  const RET = [['Меркурий', ev.merc], ['Венера', ev.venus], ['Марс', ev.mars]].filter(([, w]) => (w || 0) <= -1);
  const retroInfo = [];
  for (const [nm] of RET) for (const [a, b] of ranges(days, (x) => x.minus.some((t) => t.startsWith('ретроградн') && t.includes(nm)))) retroInfo.push({ nm, a, b, n: days.indexOf(b) - days.indexOf(a) + 1 });
  const longRetro = retroInfo.filter((r) => r.n >= 20);
  if (longRetro.length) {
    doc.ensure(150);
    const lines = longRetro.map((r) => `${r.nm} ретроградный ${r.a === days[0] ? 'с начала периода' : 'с ' + dm(r.a)} ${r.b === last ? 'до конца периода' : 'по ' + dm(r.b)}: ${RETRO_TXT[r.nm]}.`);
    const txt = `${lines.join(' ')} Для ${ev.acc} ${longRetro.length > 1 ? 'это важные планеты' : 'это важная планета'}, поэтому дни в это время получают меньше баллов и в календаре их больше красных. Это не запрет: если дата уже назначена, оставьте больше времени на подготовку и перепроверьте детали.`;
    const tl = doc.wrap(txt, 'R', 10.5, W - 40), h = 44 + tl.length * 15.5;
    const t0 = doc.y;
    V.rrect(doc, L, t0 - h, W, h, 16, '#FFF4EC');
    doc.text('ПОЧЕМУ В КАЛЕНДАРЕ МНОГО КРАСНОГО', L + 20, t0 - 26, { font: 'H', size: 13, color: '#B8662A' });
    tl.forEach((l, j) => doc.text(l, L + 20, t0 - 46 - j * 15.5, { size: 10.5, color: C.ink }));
    doc.y = t0 - h - 14;
  }

  // --- календарь
  doc.ensure(330);
  V.section(doc, 'Календарь периода', 'Каждый день периода с оценкой для вашего события.');
  { const leg = [['лучшая дата', C.violet, '#FFFFFF'], ['хороший день', C.greenBg, '#1F7A45'], ['обычный день', '#F4F1FA', C.ink], ['сложный день', C.redBg, '#B42A22']];
    let lx = L; const ly = doc.y - 18;
    for (const [t, bg, fg] of leg) lx += V.chip(doc, lx, ly, t, bg, fg, 9) + 8;
    V.moon(doc, lx + 8, ly + 8, 6, 90); doc.text('новолуние или полнолуние', lx + 18, ly + 4.5, { size: 9, color: C.grey });
    doc.y = ly - 14; }
  const byMonth = {};
  for (const x of days) (byMonth[x.y + '-' + x.m] = byMonth[x.y + '-' + x.m] || []).push(x);
  const bestSet = new Set(best.map((x) => x.iso));
  for (const arr of Object.values(byMonth)) periodGrid(doc, arr, bestSet);

  // --- каких дат избегать: по причинам
  doc.ensure(230);
  V.section(doc, 'Каких дат избегать', 'Дни, когда для важного дела лучше выбрать другую дату, сгруппированы по причинам.');
  const list = (f) => days.filter(f);
  const groups = [];
  const nm = list((x) => x.minus.includes('новолуние')), fm = list((x) => x.minus.includes('полнолуние'));
  const eclD = list((x) => x.minus.some((t) => /затмение/.test(t)));
  if (nm.length) groups.push({ title: 'Новолуние', text: 'Луна набирает силу с нуля, энергии мало, начинания идут медленно.', dates: nm });
  if (fm.length) groups.push({ title: 'Полнолуние', text: 'Эмоции на пике, легко поссориться и принять поспешное решение.', dates: fm });
  if (eclD.length) groups.push({ title: 'Дни рядом с затмением', text: 'Время резких перемен и неожиданностей, важные дела лучше перенести.', dates: eclD });
  for (const r of retroInfo) groups.push({ title: `Ретроградный ${r.nm}`.replace('Ретроградный Венера', 'Ретроградная Венера'), text: capF(RETRO_TXT[r.nm]) + '.', range: `${r.a === days[0] ? 'с начала периода' : 'с ' + dm(r.a)} ${r.b === last ? 'до конца периода' : 'по ' + dm(r.b)}` });
  const pers = list((x) => x.score <= -2 && x.minus.some((t) => /к вашей карте/.test(t)) && !x.minus.some((t) => /новолуние|полнолуние|затмение/.test(t)));
  if (pers.length) groups.push({ title: 'Напряжение к вашей карте', text: 'Планеты задевают вашу карту: возможны спешка, усталость или споры.', dates: pers });
  // даты подряд склеиваем: «с 3 по 9 февраля»
  const fmtDates = (arr) => {
    const parts = []; let run = [];
    const flush = () => { if (!run.length) return; const a = run[0], b = run[run.length - 1];
      parts.push(run.length >= 3 ? (a.m === b.m ? `с ${a.d} по ${b.d} ${MGEN[a.m]}` : `с ${dm(a)} по ${dm(b)}`) : run.map(dm).join(', ')); run = []; };
    for (const x of arr) { const p = run[run.length - 1]; if (p && days.indexOf(x) - days.indexOf(p) === 1) run.push(x); else { flush(); run = [x]; } }
    flush(); return parts.join('; ');
  };
  for (const g of groups) V.card(doc, { title: g.title, text: g.text, stripe: C.red, bg: '#FFF7F8', rows: [{ label: g.range ? 'Период' : 'Даты', text: g.range || fmtDates(g.dates), color: C.red }] });
  if (!groups.length) doc.paragraph('Сильно неблагоприятных дней в периоде нет.');

  // --- как выбирали
  doc.ensure(200);
  V.section(doc, 'Как мы выбирали даты');
  V.tiles(doc, [
    { title: 'Фаза Луны', text: 'Растущая Луна поддерживает начинания. Новолуние, полнолуние и дни рядом с затмениями для важных дел не берем.', color: C.gold },
    { title: 'Знак Луны', text: `Для события «${ev.name}» удачна Луна ${ev.moon.map((x) => T.SIGN_LOC[x]).join(', ')}.`, color: C.violet },
    { title: 'Ретроградные планеты', text: 'Меркурий отвечает за документы и разговоры, Венера за чувства и покупки, Марс за энергию и действия. Если планета важна для события, ее ретроградный период снижает оценку.', color: C.red },
    { title: 'Ваша натальная карта', text: `Учитываем аспекты планет неба к вашей карте. Для этого события важнее всего ${ev.planets.map((k) => k === 'mc' ? 'Середина неба' : T.PLANET_RU[k]).join(', ')}.`, color: C.green },
  ]);
  ending(doc);
  return { pdf: doc.render(), usedAI: false, error: null, best: best.map(dLabel) };
}

// ---------- 4. Гороскоп на месяц (подписка, 12 месяцев)
async function makeMonth(person, cityName, year, month) {
  const mf = Mo.monthFacts(person, year, month, yearForecast(person, year));
  let text, usedAI = false, error = null;
  try { text = await P.aiChat(Mo.prompt(mf), Mo.SYSTEM); usedAI = true; } catch (e) { error = String(e.message || e); text = Mo.fallbackText(mf); }
  const pdf = Mo.buildMonthPdf(mf, Mo.assemble(mf, text), person, cityName, P.clean, P.birthLine(person, cityName), { ribbon: 'ЛИЧНЫЙ ГОРОСКОП ПО НАТАЛЬНОЙ КАРТЕ' });
  return { pdf, usedAI, error, monthName: Mo.MONTHS[month], year };
}
// какой месяц отправлять при покупке: до 20 числа текущий, позже следующий (до 2027 года январь 2027)
const firstMonth = (now = new Date()) => Mo.giftMonth(now);

module.exports = { PRODUCTS, EVENTS, makePair, makeNatal, makeDate, makeMonth, firstMonth, dateDays, pickBest };
