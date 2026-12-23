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
  return `Напиши личный разбор натальной карты по фактам ниже. Разделы: «## Ваш характер», «## Любовь и отношения», «## Деньги и работа», «## Призвание и путь», «## Ваши сильные стороны и задачи». В каждом разделе 2-3 абзаца, в последнем разделе 4 пункта о сильных сторонах и 3 пункта о задачах. Ссылайся на конкретные положения планет.\n\nФакты:\n${facts}`;
}
function natalFallback(r) {
  const P2 = (k) => r.planets.find((p) => p.key === k);
  const out = ['## Ваш характер', ...r.portrait.slice(0, 3), r.big3.sun.text, r.big3.moon.text];
  out.push('## Любовь и отношения', P2('venus').signText, P2('mars').signText);
  out.push('## Деньги и работа', P2('saturn').signText, P2('jupiter').signText);
  if (r.big3.mc) out.push(r.big3.mc.text);
  out.push('## Призвание и путь', r.node.text);
  return out.filter(Boolean).join('\n');
}
async function makeNatal(person, cityName) {
  const r = natalReport(person);
  const res = await ai(natalPrompt(natalFacts(r)));
  const text = res.text || natalFallback(r);
  const doc = new Doc({ footer: `Lunarius.ru · Расшифровка натальной карты${person.name ? ' · ' + person.name : ''}` });
  cover(doc, 'Расшифровка натальной карты', [person.name || 'Ваша натальная карта', P.birthLine(person, cityName), `Солнце ${T.SIGN_LOC[SIGN_KEY(r.big3.sun.sign)] || r.big3.sun.sign} · Луна ${T.SIGN_LOC[SIGN_KEY(r.big3.moon.sign)] || r.big3.moon.sign}${r.big3.asc ? ` · Асцендент ${T.SIGN_LOC[r.big3.asc.signKey]}` : ''}`],
    `Расшифровка составлена по положению планет в момент вашего рождения: знаки и дома планет, аспекты, баланс стихий, Асцендент и Середина неба, Северный узел. ${r.note}`);
  toc(doc, ['Личный разбор', 'Солнце, Луна и Асцендент', 'Планеты в знаках и домах', ...(r.houses ? ['Дома гороскопа'] : []), 'Аспекты', 'Баланс стихий и крестов', 'Северный узел']);
  doc.newPage();
  doc.heading('Личный разбор', 1);
  renderBlocks(doc, blocks(text), { h1Level: 2 });
  doc.newPage();
  doc.heading('Солнце, Луна и Асцендент', 1);
  doc.heading(`Солнце ${T.SIGN_LOC[SIGN_KEY(r.big3.sun.sign)] || ''}`, 2); doc.paragraph(r.big3.sun.text);
  doc.heading(`Луна ${T.SIGN_LOC[SIGN_KEY(r.big3.moon.sign)] || ''}`, 2); doc.paragraph(r.big3.moon.text);
  if (r.big3.asc) { doc.heading(`Асцендент ${T.SIGN_LOC[r.big3.asc.signKey]}, ${r.big3.asc.degree}`, 2); doc.paragraph(r.big3.asc.text); }
  if (r.big3.mc) { doc.heading(`Середина неба ${T.SIGN_LOC[r.big3.mc.signKey]}, ${r.big3.mc.degree}`, 2); doc.paragraph(r.big3.mc.text); }
  doc.heading('Планеты в знаках и домах', 1);
  for (const p of r.planets) {
    doc.heading(`${p.name} ${T.SIGN_LOC[p.sign]}, ${p.degree}${p.house ? `, ${p.house} дом` : ''}${p.retro ? ', ретроградный' : ''}`, 2);
    if (p.about) doc.paragraph(p.about, { size: 10, color: '#5E5675' });
    for (const t of [p.signText, p.houseText, p.dignity, p.elemText, p.retroText]) if (t) doc.paragraph(t);
    if (p.more && p.more.length) for (const m of [].concat(p.more).slice(0, 3)) doc.bullet(typeof m === 'string' ? m : (m.text || ''), { size: 10.5 });
  }
  if (r.houses) {
    doc.heading('Дома гороскопа', 1);
    for (const h of r.houses) {
      doc.heading(`${h.n} дом: ${h.title}. Куспид ${h.cuspSign}, ${h.cusp}`, 2);
      doc.paragraph(`Сфера ${h.theme}. ${h.planets.length ? 'Планеты в доме: ' + h.planets.join(', ') + '.' : h.empty} ${h.ruler || ''}`);
    }
  }
  doc.heading('Аспекты', 1);
  doc.paragraph('Аспекты показывают, как планеты вашей карты работают вместе: гармоничные дают легкость, напряженные дают задачи и энергию для роста.', { size: 10.5, color: '#5E5675' });
  for (const a of r.aspects) { doc.heading(`${a.a} ${a.type} ${a.b}, орбис ${a.orb}°`, 2); doc.paragraph(a.text); doc.paragraph(a.more, { size: 10, color: '#5E5675' }); }
  doc.heading('Баланс стихий и крестов', 1);
  const b = r.balance;
  if (b.text) doc.paragraph(b.text);
  for (const t of [...(b.notes || []), ...(b.modeNotes || []), ...(b.hemi || [])]) doc.bullet(t);
  doc.heading(`Северный узел: ${r.node.signName}`, 1);
  doc.paragraph(r.node.text);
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
      if (e.w >= 0.7 && rel && plus.length < 5) plus.push(`${T.PLANET_RU[e.tp]} ${T.ASPECT_RU[e.type]} к вашей карте`);
      if (e.w <= -0.7 && rel && minus.length < 5) minus.push(`${T.PLANET_RU[e.tp]} ${T.ASPECT_RU[e.type]} к вашей карте`);
    }
    score += Math.max(-3, Math.min(3, ps));
    out.push({ iso: `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`, y, m, d, wd: dt.getUTCDay(), moonSign, waxing, score: Math.round(score * 100) / 100, plus, minus });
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

// сетка месяца для подбора даты: зеленый хороший день, красный сложный, звезда лучшие даты
const { textWidth: tw0, FONTS } = require('./pdf');
function periodGrid(doc, arr, bestSet) {
  const y = arr[0].y, m = arr[0].m, nd = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const first = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7;
  const byD = Object.fromEntries(arr.map((x) => [x.d, x]));
  const rows = Math.ceil((first + nd) / 7), ch = 40;
  doc.ensure(rows * ch + 60);
  doc.heading(`${cap(Mo.MONTHS[m])} ${y}`, 2);
  const L = doc.m.left, cw = doc.width / 7, gap = 3;
  ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].forEach((d, i) => { const w = tw0(FONTS.B, 9, d); doc.text(d, L + i * cw + (cw - w) / 2, doc.y - 9, { font: 'B', size: 9, color: i > 4 ? '#B04A7A' : '#5E5675' }); });
  doc.y -= 16;
  const fill = { g: '#DCF2E3', r: '#FBE1E1', n: '#F4F1FA', o: '#FBFAFD' }, ink = { g: '#1F7A45', r: '#B42A22', n: '#2A2340', o: '#C9C3D6' };
  for (let d = 1; d <= nd; d++) {
    const idx = first + d - 1, col = idx % 7, row = Math.floor(idx / 7);
    const x = L + col * cw + gap / 2, top = doc.y - row * ch, yy = top - ch + gap;
    const it = byD[d];
    const k = !it ? 'o' : (bestSet.has(it.iso) || (it.score > 0.8 && !it.minus.some((t) => /новолуние|полнолуние|затмение/.test(t)))) ? 'g' : it.score <= -1 ? 'r' : 'n';
    doc.rect(x, yy, cw - gap, ch - gap, fill[k]);
    doc.text(String(d), x + 6, top - 15, { font: 'H', size: 12, color: ink[k] });
    if (it && bestSet.has(it.iso)) doc.text('лучшая дата', x + 6, yy + 6, { font: 'B', size: 7, color: '#6E56CF' });
    else if (it && it.minus.find((t) => /новолуние|полнолуние/.test(t))) doc.text(it.minus.find((t) => /новолуние|полнолуние/.test(t)), x + 6, yy + 6, { font: 'B', size: 7, color: '#6E56CF' });
  }
  doc.y -= rows * ch + 10;
}
const dLabel = (x) => `${x.d} ${MGEN[x.m]} ${x.y}, ${WD[x.wd]}`;
async function makeDate(person, cityName, evKey, fromIso) {
  const ev = EVENTS[evKey] || EVENTS.launch;
  const days = dateDays(person, evKey, fromIso, 90);
  const best = pickBest(days, 5, evKey);
  const avoid = days.filter((x) => x.score <= -2).slice(0, 40);
  const last = days[days.length - 1];
  const doc = new Doc({ footer: `Lunarius.ru · Подбор удачной даты${person.name ? ' · ' + person.name : ''}` });
  cover(doc, 'Удачная дата', [`${ev.title}`, person.name || '', P.birthLine(person, cityName), `Период: с ${days[0].d} ${MGEN[days[0].m]} по ${last.d} ${MGEN[last.m]} ${last.y}`].filter(Boolean),
    'Даты подобраны по вашей натальной карте и небу на каждый день периода: фаза и знак Луны, ретроградные планеты, затмения и аспекты планет к вашей карте, важные для этого события. Положение планет взято на полдень по Москве.');
  toc(doc, ['Лучшие даты', 'Каких дат избегать', 'Календарь периода по месяцам', 'Как мы выбирали даты']);
  doc.newPage();
  doc.heading(`Лучшие даты для ${ev.acc}`, 1);
  if (!best.length) doc.paragraph('В этом периоде нет дней без сильных помех. Ниже календарь: выбирайте зеленые дни с наибольшей оценкой.');
  best.forEach((x, i) => {
    doc.heading(`${i + 1}. ${cap(dLabel(x))}`, 2);
    doc.paragraph(`Что поддерживает: ${x.plus.join(', ') || 'нет помех'}. Луна ${T.SIGN_LOC[x.moonSign]}, ${x.waxing ? 'растущая' : 'убывающая'}.${x.minus.length ? ' Что учесть: ' + x.minus.join(', ') + '.' : ''}`);
  });
  doc.heading('Каких дат избегать', 1);
  const byM = {};
  for (const x of avoid) (byM[x.y + '-' + x.m] = byM[x.y + '-' + x.m] || []).push(x);
  for (const arr of Object.values(byM)) doc.bullet(`${cap(Mo.MONTHS[arr[0].m])} ${arr[0].y}: ${arr.map((x) => x.d).join(', ')}. Причины: ${[...new Set(arr.flatMap((x) => x.minus))].slice(0, 5).join(', ')}.`);
  if (!avoid.length) doc.paragraph('Сильно неблагоприятных дней в периоде нет.');
  doc.newPage();
  doc.heading('Календарь периода', 1);
  doc.paragraph('Зеленые дни хорошие, красные сложные: новолуние, полнолуние, затмение, ретроградная планета, важная для события, или напряженный аспект к вашей карте. Подписью «лучшая дата» отмечены даты из списка выше. Бледные клетки вне периода.', { size: 10, color: '#5E5675' });
  const months = {};
  for (const x of days) (months[x.y + '-' + x.m] = months[x.y + '-' + x.m] || []).push(x);
  const bestSet = new Set(best.map((x) => x.iso));
  for (const arr of Object.values(months)) periodGrid(doc, arr, bestSet);
  doc.heading('Как мы выбирали даты', 1);
  doc.bullet('Растущая Луна поддерживает начинания, новолуние, полнолуние и дни рядом с затмениями для важных дел не берем.');
  doc.bullet(`Для события «${ev.name}» удачна Луна ${ev.moon.map((s) => T.SIGN_LOC[s]).join(', ')}.`);
  doc.bullet('Ретроградные Меркурий, Венера и Марс снижают оценку событий, за которые они отвечают: договоры и документы, свадьба и покупки, запуск и переезд.');
  doc.bullet(`Аспекты планет к вашей натальной карте: для этого события важнее всего ${ev.planets.map((k) => k === 'mc' ? 'Середина неба' : T.PLANET_RU[k]).join(', ')}.`);
  ending(doc);
  return { pdf: doc.render(), usedAI: false, error: null, best: best.map(dLabel) };
}

// ---------- 4. Гороскоп на месяц (подписка, 12 месяцев)
async function makeMonth(person, cityName, year, month) {
  const mf = Mo.monthFacts(person, year, month, yearForecast(person, year));
  let text, usedAI = false, error = null;
  try { text = await P.aiChat(Mo.prompt(mf), Mo.SYSTEM); usedAI = true; } catch (e) { error = String(e.message || e); text = Mo.fallbackText(mf); }
  const pdf = Mo.buildMonthPdf(mf, Mo.assemble(mf, text), person, cityName, P.clean, P.birthLine(person, cityName));
  return { pdf, usedAI, error, monthName: Mo.MONTHS[month], year };
}
// какой месяц отправлять при покупке: до 20 числа текущий, позже следующий (до 2027 года январь 2027)
const firstMonth = (now = new Date()) => Mo.giftMonth(now);

module.exports = { PRODUCTS, EVENTS, makePair, makeNatal, makeDate, makeMonth, firstMonth, dateDays, pickBest };
