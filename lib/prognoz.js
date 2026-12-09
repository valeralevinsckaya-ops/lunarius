'use strict';
// Годовой прогноз: факты из forecast.js -> текст (ИИ или запасной шаблон) -> PDF.
// ИИ: любой сервис с API, совместимым с OpenAI (по умолчанию YandexGPT в Yandex Cloud,
// серверы в России). В ИИ уходят только астрологические факты, без имени и почты.
const { yearForecast } = require('./forecast');
const { Doc } = require('./pdf');
const Mo = require('./month');
const T = require('./natal-texts');

const YEAR = 2027;
const SIGN_KEY = Object.fromEntries(Object.entries(T.SIGN_RU).map(([k, v]) => [v, k]));
const loc = (ru) => (ru ? T.SIGN_LOC[SIGN_KEY[ru]] : '');

// ---------- факты для ИИ
function factsText(f) {
  const n = f.natal;
  const L = [];
  L.push(`Год прогноза: ${f.year}.`);
  L.push(`Натальная карта: Солнце ${loc(n.sun)}, Луна ${loc(n.moon)}, Меркурий ${loc(n.mercury)}, Венера ${loc(n.venus)}, Марс ${loc(n.mars)}` +
    (n.asc ? `, Асцендент ${loc(n.asc)}, Середина неба ${loc(n.mc)}.` : '. Время рождения неизвестно: Асцендента и домов нет, Луна приблизительная.'));
  L.push('', 'Главные транзиты года (от самых сильных):', ...f.main.map((s) => '- ' + s));
  if (f.houses) L.push('', 'Юпитер и Сатурн по домам гороскопа:', ...f.houses.jupiter.map((s) => '- ' + s), ...f.houses.saturn.map((s) => '- ' + s));
  L.push('', 'Ретроградные периоды:', ...f.retro.map((s) => '- ' + s));
  if (f.eclipses.length) L.push('', 'Затмения:', ...f.eclipses.map((s) => '- ' + s));
  L.push('', 'По месяцам:');
  for (const m of f.months) {
    const items = [...m.slow, ...m.mars.map((s) => 'короткий транзит ' + s), ...m.retro, ...m.eclipses];
    L.push(`${m.month[0].toUpperCase() + m.month.slice(1)}: ${items.length ? items.join('; ') : 'спокойный месяц без сильных транзитов'}.`);
  }
  return L.join('\n');
}

const STYLE = `Ты профессиональный астролог и редактор. Пишешь личный прогноз на год на русском языке для одного человека, обращаешься на «вы».
Правила текста:
- Опирайся только на факты из карты и транзитов, которые даны. Не придумывай других транзитов и дат.
- Пиши конкретно и по-человечески: что будет происходить, на что направить силы, чего избегать. Без мистики и запугивания, без фатальных предсказаний.
- Сложные транзиты описывай как задачи и точки роста, гармоничные как возможности, которые нужно использовать.
- Не давай медицинских, юридических и финансовых гарантий и рекомендаций. Про здоровье пиши только об энергии, отдыхе и ритме.
- Не используй букву «ё» (пиши «е»), не используй длинное тире, вместо него двоеточие или запятая.
- Не используй слова: очень, самый, особенно, именно, одна из, настоящий, идеальный, сейчас, обычно.
- Не используй markdown-выделение звездочками. Формат строк: «## » заголовок раздела, «### » подзаголовок, «- » пункт списка, остальное абзацы. Абзацы по 3-5 предложений.
- Даты пиши словами месяца: «12 марта», периоды «с 17 января по 28 февраля».`;

const MONTH_NAMES = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];

function prompt1(facts) {
  return `${facts}

Напиши первую часть прогноза: главные темы года. Разделы строго в таком порядке:
## Главное о вашем ${YEAR} годе
(3-4 абзаца: общая тема года, главные транзиты и что они значат вместе)
## Любовь и отношения
(2 абзаца с периодами: для тех, кто в паре, и для тех, кто свободен)
## Работа, карьера и деньги
(2 абзаца с периодами: работа, рост, доходы и траты)
## Дом, семья и близкие
(1-2 абзаца)
## Общение, учеба и поездки
(1 абзац)
## Энергия и самочувствие
(1-2 абзаца: ритм, отдых, когда сил больше и меньше)
## Ключевые периоды года
(список из 6-8 пунктов: даты и что в них делать)
Объем: 900-1100 слов, каждый абзац 4-5 предложений.`;
}
function promptMonths(facts, from, to, tail) {
  const list = MONTH_NAMES.slice(from, to);
  return `${facts}

Напиши прогноз по месяцам: ${list[0].toLowerCase()} - ${list[list.length - 1].toLowerCase()} ${YEAR} года.${from === 0 ? `
Начни со строки «## ${YEAR} по месяцам».` : ''}
Каждый месяц оформи подзаголовком «### Название месяца» (${list.join(', ')}) и напиши для него 2 абзаца по 4-5 предложений:
1) главная тема месяца, какие транзиты действуют, отношения, работа и деньги, удачные дни;
2) чего избегать и практический совет на месяц.
Используй только факты этого месяца из списка выше. Если месяц спокойный, опиши, как лучше его использовать.${tail ? `
После месяцев добавь разделы:
## Благоприятные периоды
(список из 5-6 пунктов)
## Когда быть внимательнее
(список из 4-5 пунктов: ретроградный Меркурий, напряженные аспекты, затмения)
## Совет на год
(1 абзац)` : ''}
Объем: ${tail ? '800-1000' : '650-800'} слов.`;
}

async function aiChat(userText, system = STYLE) {
  const key = process.env.AI_API_KEY;
  if (!key) throw new Error('AI_API_KEY не задан');
  const base = (process.env.AI_API_URL || 'https://llm.api.cloud.yandex.net/v1').replace(/\/+$/, '');
  const folder = process.env.AI_PROJECT || '';
  const model = process.env.AI_MODEL || (folder ? `gpt://${folder}/yandexgpt/latest` : 'gpt-4o-mini');
  const headers = { 'Content-Type': 'application/json', Authorization: `${process.env.AI_AUTH_SCHEME || 'Bearer'} ${key}` };
  if (folder) headers['OpenAI-Project'] = folder;
  const body = JSON.stringify({ model, temperature: 0.6, max_tokens: 7000, messages: [{ role: 'system', content: system }, { role: 'user', content: userText }] });
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(`${base}/chat/completions`, { method: 'POST', headers, body, signal: AbortSignal.timeout(180_000) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(`ИИ ответил ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);
      const text = j.choices?.[0]?.message?.content;
      if (!text || text.length < 500) throw new Error('ИИ вернул слишком короткий ответ');
      return text;
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

// чистка текста по правилам сайта
function clean(text) {
  return String(text)
    .replace(/\r/g, '')
    .replace(/\*\*?|__/g, '')
    .replace(/ё/g, 'е').replace(/Ё/g, 'Е')
    .replace(/\s+[—–]\s+/g, ': ').replace(/[—–]/g, '-')
    .replace(/^#{4,}\s*/gm, '### ')
    .replace(/^\s*[•*]\s+/gm, '- ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ---------- запасной текст без ИИ
const TP_THEME = {
  jupiter: 'Юпитер расширяет и открывает возможности', saturn: 'Сатурн проверяет на прочность и учит дисциплине',
  uranus: 'Уран приносит перемены и желание свободы', neptune: 'Нептун усиливает интуицию, мечты и чувствительность',
  pluto: 'Плутон запускает глубокое обновление',
};
const NP_THEME = {
  sun: 'ваших целей и самоощущения', moon: 'эмоций, дома и семьи', mercury: 'мышления, учебы и переговоров',
  venus: 'любви, отношений и денег', mars: 'энергии, действий и амбиций', jupiter: 'планов и перспектив',
  saturn: 'обязательств и долгосрочных дел', asc: 'того, как вы себя проявляете и начинаете новое', mc: 'карьеры и репутации',
};
const ASP_TEXT = {
  conjunction: 'Это сильный акцент: тема выходит на первый план, и решения в ней будут иметь последствия на годы.',
  trine: 'Аспект гармоничный: дела в этой сфере идут легче, стоит смело пользоваться моментом.',
  sextile: 'Аспект дает возможность, но ее нужно заметить и сделать первый шаг самой или самому.',
  square: 'Аспект напряженный: возможны препятствия и споры, зато они подталкивают к нужным переменам.',
  opposition: 'Аспект противостояния: важно искать баланс между своими желаниями и интересами других людей.',
};
function fallbackText(f) {
  const out = [];
  out.push(`## Главное о вашем ${YEAR} годе`);
  const top = f.slowRaw.slice(0, 4);
  if (!top.length) out.push(`${YEAR} год для вас спокойный: медленные планеты не образуют сильных аспектов к вашей карте. Это время, чтобы планомерно развивать начатое и укреплять то, что уже есть.`);
  for (const p of top) out.push(`${TP_THEME[p.tp]} в сфере ${NP_THEME[p.np]}. ${ASP_TEXT[p.type]} Период: ${f.main[f.slowRaw.indexOf(p)].split(', ').slice(1).join(', ')}.`);
  if (f.houses) { out.push('## Юпитер и Сатурн по домам'); for (const s of [...f.houses.jupiter, ...f.houses.saturn]) out.push('- ' + s); }
  out.push(`## ${YEAR} по месяцам`);
  for (const m of f.months) {
    out.push(`### ${m.month[0].toUpperCase() + m.month.slice(1)}`);
    const items = [...m.slow, ...m.mars, ...m.retro, ...m.eclipses];
    if (!items.length) out.push('Спокойный месяц: хорошее время для текущих дел, отдыха и планирования.');
    for (const s of items) out.push('- ' + s);
  }
  out.push('## Когда быть внимательнее');
  for (const s of f.retro.filter((x) => x.startsWith('Меркурий'))) out.push(`- ${s}: перепроверяйте документы и договоренности, не спешите с крупными покупками техники.`);
  for (const s of f.eclipses) out.push(`- ${s}: время итогов и перемен, не принимайте поспешных решений.`);
  return out.join('\n');
}

// ---------- PDF
function parseBlocks(text) {
  return clean(text).split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    if (l.startsWith('### ')) return { t: 'h2', s: l.slice(4) };
    if (l.startsWith('## ') || l.startsWith('# ')) return { t: 'h1', s: l.replace(/^#+\s*/, '') };
    if (/^[-•]\s+/.test(l)) return { t: 'li', s: l.replace(/^[-•]\s+/, '') };
    if (/^\d+[.)]\s+/.test(l)) return { t: 'li', s: l.replace(/^\d+[.)]\s+/, '') };
    return { t: 'p', s: l };
  });
}

const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
function birthLine(p, cityName) {
  const [y, m, d] = p.date.split('-').map(Number);
  return `${d} ${MONTHS_GEN[m - 1]} ${y}${p.time ? `, ${p.time}` : ', время неизвестно'}${cityName ? `, ${cityName}` : ''}`;
}

const PNAME = { sun: 'Солнце', moon: 'Луна', mercury: 'Меркурий', venus: 'Венера', mars: 'Марс', jupiter: 'Юпитер', saturn: 'Сатурн', uranus: 'Уран', neptune: 'Нептун', pluto: 'Плутон', node: 'Северный узел' };
const cap = (x) => x[0].toUpperCase() + x.slice(1);

function natalSection(doc, f) {
  const c = f.chart;
  doc.heading('Ваша натальная карта', 1);
  doc.paragraph('Натальная карта показывает, где стояли планеты в момент вашего рождения. Транзиты года работают через эти точки: когда планета на небе образует аспект к планете вашей карты, ее тема выходит на первый план.', { size: 10.5, color: '#5E5675' });
  for (const p of c.planets) {
    if (!PNAME[p.key]) continue;
    const loc2 = T.SIGN_LOC[p.sign] || '';
    doc.bullet(`${PNAME[p.key]} ${loc2}, ${p.deg}°${p.house ? `, ${p.house} дом (${T.HOUSE_SHORT[p.house - 1].toLowerCase()})` : ''}${p.retro ? ', ретроградный' : ''}`, { size: 10.5 });
  }
  if (c.asc) doc.bullet(`Асцендент ${T.SIGN_LOC[c.asc.sign]}, ${c.asc.deg}°`, { size: 10.5 });
  if (c.mc) doc.bullet(`Середина неба ${T.SIGN_LOC[c.mc.sign]}, ${c.mc.deg}°`, { size: 10.5 });
  doc.space(6);
  for (const k of ['sun', 'moon', 'mercury', 'venus', 'mars']) {
    const p = c.planets.find((x) => x.key === k);
    const t = p && T.IN_SIGN[k] && T.IN_SIGN[k][p.sign];
    if (!t) continue;
    doc.heading(`${PNAME[k]} ${T.SIGN_LOC[p.sign]}`, 2);
    doc.paragraph(`${cap(T.PLANET_ROLE[k])}. ${t}`);
  }
  if (c.asc && T.ASC_SIGN[c.asc.sign]) { doc.heading(`Асцендент ${T.SIGN_LOC[c.asc.sign]}`, 2); doc.paragraph(T.ASC_SIGN[c.asc.sign]); }
  if (!f.person.timeKnown) doc.paragraph('Время рождения не указано, поэтому в карте нет домов и Асцендента, а положение Луны приблизительное.', { size: 10, color: '#5E5675' });
}

function monthFacts(doc, m) {
  const items = [...m.eclipses, ...m.slow.slice(0, 3), ...m.retro.filter((x) => !/^Юпитер|^Сатурн/.test(x)).slice(0, 1), ...m.mars.slice(0, 1)];
  if (!items.length) return;
  doc.space(2);
  doc.ensure(60);
  doc.paragraph('Астрологический фон месяца', { font: 'B', size: 9.5, color: '#6E56CF', after: 2 });
  for (const s of items) doc.bullet(s, { size: 9.5, color: '#5E5675', after: 2 });
  doc.space(6);
}

function buildPdf(f, text, person, cityName, { withFacts = true } = {}) {
  const doc = new Doc({ footer: `Lunarius.ru · Личный прогноз на ${YEAR} год${person.name ? ' · ' + person.name : ''}` });
  // обложка
  doc.rect(0, 841.89 - 330, 595.28, 330, '#F3EEFF');
  doc.text('LUNARIUS', doc.m.left, 841.89 - 70, { font: 'H', size: 14, color: '#6E56CF' });
  doc.y = 841.89 - 150;
  doc.paragraph(`Личный прогноз на ${YEAR} год`.toUpperCase(), { font: 'H', size: 34, color: '#2A2340', lead: 1.15, after: 10 });
  if (person.name) doc.paragraph(person.name, { font: 'B', size: 17, color: '#5B44BD', after: 4 });
  doc.paragraph(birthLine(person, cityName), { size: 11.5, color: '#5E5675', after: 6 });
  const n = f.natal;
  const parts = [`Солнце ${loc(n.sun)}`, `Луна ${loc(n.moon)}`];
  if (n.asc) parts.push(`Асцендент ${loc(n.asc)}`);
  doc.paragraph(parts.join(' · '), { font: 'B', size: 11.5, color: '#2A2340', after: 0 });
  doc.y = 841.89 - 370;
  doc.paragraph(`Прогноз составлен по вашей натальной карте и движению планет в ${YEAR} году: транзиты Юпитера, Сатурна, Урана, Нептуна и Плутона к планетам карты${f.person.timeKnown ? ', дома гороскопа' : ''}, ретроградные периоды и затмения. Даты указаны с точностью до дня.${f.person.timeKnown ? '' : ' Время рождения не указано, поэтому в прогнозе нет домов и Асцендента, а положение Луны приблизительное.'}`, { size: 10.5, color: '#5E5675', lead: 1.5, after: 14 });
  doc.paragraph('СОДЕРЖАНИЕ', { font: 'H', size: 14, color: '#5B44BD', after: 6 });
  const blocks = parseBlocks(text);
  const toc = ['Ваша натальная карта', ...blocks.filter((b) => b.t === 'h1').map((b) => b.s), `Календарь транзитов ${YEAR}`];
  toc.forEach((t, i) => doc.paragraph(`${i + 1}. ${t}`, { size: 11, after: 3 }));

  doc.newPage();
  natalSection(doc, f);

  let curMonth = null;
  const flush = () => { if (withFacts && curMonth != null) monthFacts(doc, f.months[curMonth]); curMonth = null; };
  for (const b of blocks) {
    if (b.t === 'h1' || b.t === 'h2') flush();
    if (b.t === 'h1') doc.heading(b.s, 1);
    else if (b.t === 'h2') {
      doc.heading(b.s, 2);
      const i = MONTH_NAMES.findIndex((m) => b.s.toLowerCase().startsWith(m.toLowerCase()));
      if (i >= 0) curMonth = i;
    } else if (b.t === 'li') doc.bullet(b.s);
    else doc.paragraph(b.s);
  }
  flush();

  // приложение: календарь
  doc.newPage();
  doc.heading(`Календарь транзитов ${YEAR}`, 1);
  doc.paragraph('Все значимые транзиты медленных планет к вашей карте в порядке начала. Точный аспект: день, когда влияние сильнее всего.', { size: 10, color: '#5E5675' });
  for (const s of f.calendar) doc.bullet(s, { size: 10 });
  if (f.houses) { doc.heading('Юпитер и Сатурн по домам', 2); for (const x of [...f.houses.jupiter, ...f.houses.saturn]) doc.bullet(x, { size: 10 }); }
  if (f.retro.length) { doc.heading('Ретроградные периоды', 2); for (const s of f.retro) doc.bullet(s, { size: 10 }); }
  if (f.eclipses.length) { doc.heading('Затмения', 2); for (const s of f.eclipses) doc.bullet(s, { size: 10 }); }
  doc.space(16);
  doc.line(doc.m.left, doc.y, doc.m.left + doc.width, doc.y, '#E4DDF5', 0.6);
  doc.space(12);
  doc.paragraph('Прогноз носит развлекательный и информационный характер и не заменяет консультацию врача, юриста или финансового специалиста. Вопросы по заказу: info@lunarius.ru.', { size: 9, color: '#6B6380', after: 2 });
  doc.paragraph('Исполнитель: Левинская Валерия Геннадьевна, плательщик налога на профессиональный доход, ИНН 780435154510. Сайт lunarius.ru.', { size: 9, color: '#6B6380' });
  return doc.render();
}

// Подарок: подробный гороскоп на месяц (январь 2027). Ошибка здесь не мешает годовому прогнозу.
function monthPart(person, cityName, f) {
  const { year, month } = Mo.giftMonth();
  const mf = Mo.monthFacts(person, year, month, year === f.year ? f : yearForecast(person, year));
  return {
    mf,
    ai: aiChat(Mo.prompt(mf), Mo.SYSTEM).then((t) => ({ text: t })).catch((e) => ({ error: String(e.message || e) })),
    build: (text) => Mo.buildMonthPdf(mf, Mo.assemble(mf, text), person, cityName, clean, birthLine(person, cityName)),
  };
}

// Главная функция: person {name, date, time, lat, lon, tz}, cityName -> { pdf, monthPdf, usedAI, error }
async function makePrognoz(person, cityName, onProgress = () => {}) {
  const f = yearForecast(person, YEAR);
  onProgress(15);
  const facts = factsText(f);
  let mp = null;
  try { mp = monthPart(person, cityName, f); } catch (e) { console.log('Гороскоп на месяц: расчет не удался', e.message || e); }
  let text, usedAI = false, error = null;
  try {
    let done = 0;
    const part = (pr) => aiChat(pr).then((t) => { done++; onProgress(15 + done * 26); return t; });
    const res = await Promise.all([part(prompt1(facts)), part(promptMonths(facts, 0, 6, false)), part(promptMonths(facts, 6, 12, true))]);
    // во второй и третьей части убираем повторный общий заголовок
    text = res.map((t, i) => (i === 2 ? t.replace(new RegExp('^\\s*##\\s*' + YEAR + ' по месяцам\\s*$', 'm'), '') : t)).join('\n\n'); usedAI = true;
  } catch (e) {
    error = String(e.message || e);
    text = fallbackText(f);
  }
  onProgress(95);
  let monthPdf = null, monthAI = false;
  if (mp) {
    try {
      const r = await mp.ai;
      monthAI = Boolean(r.text);
      monthPdf = mp.build(r.text || Mo.fallbackText(mp.mf));
      if (r.error) console.log('Гороскоп на месяц: шаблон вместо ИИ:', r.error);
    } catch (e) { console.log('Гороскоп на месяц: PDF не собран', e.message || e); }
  }
  return { pdf: buildPdf(f, text, person, cityName, { withFacts: usedAI }), monthPdf, monthAI, monthName: mp ? Mo.MONTHS[mp.mf.month] : null, usedAI, error, facts };
}

module.exports = { makePrognoz, factsText, fallbackText, buildPdf, clean, YEAR };
