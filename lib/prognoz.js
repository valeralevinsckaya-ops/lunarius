'use strict';
// Годовой прогноз: факты из forecast.js -> текст (ИИ или запасной шаблон) -> PDF.
// ИИ: любой сервис с API, совместимым с OpenAI (по умолчанию YandexGPT в Yandex Cloud,
// серверы в России). В ИИ уходят только астрологические факты, без имени и почты.
const { yearForecast } = require('./forecast');
const { Doc, textWidth, FONTS } = require('./pdf');
const { natalReport } = require('./natal');
const ASC_INTRO = require('./asc-intro.json');
const { solarReturn } = require('./solar');
const Mo = require('./month');
const T = require('./natal-texts');

const YEAR = 2027;
const SIGN_KEY = Object.fromEntries(Object.entries(T.SIGN_RU).map(([k, v]) => [v, k]));
const loc = (ru) => (ru ? T.SIGN_LOC[SIGN_KEY[ru]] : '');

// ---------- факты для ИИ
const DAT = { 'натальному Солнцу': 'sun', 'натальной Луне': 'moon', 'натальному Меркурию': 'mercury', 'натальной Венере': 'venus', 'натальному Марсу': 'mars', 'натальному Юпитеру': 'jupiter', 'натальному Сатурну': 'saturn', 'Асценденту': 'asc', 'Середине неба': 'mc' };
function personalHint(s, f) {
  const m = s.match(/к (натальному [А-Яа-я]+|натальной [А-Яа-я]+|Асценденту|Середине неба)/);
  if (!m || !DAT[m[1]]) return s;
  const k = DAT[m[1]];
  const p = f.chart.planets.find((x) => x.key === k);
  const role = T.PLANET_ROLE[k];
  const house = p && p.house ? `, у вас эта планета в ${p.house} доме, сфере ${T.HOUSE_THEME[p.house - 1]}` : '';
  return `${s} [затрагивает: ${role}${house}]`;
}
function listD(arr, mi) { return arr.length ? arr.join(', ') + ' ' + MONTHS_GEN2[mi] : 'нет'; }
function factsText(f, ms = null) {
  const n = f.natal;
  const L = [];
  L.push(`Год прогноза: ${f.year}.`);
  L.push(`Натальная карта: Солнце ${loc(n.sun)}, Луна ${loc(n.moon)}, Меркурий ${loc(n.mercury)}, Венера ${loc(n.venus)}, Марс ${loc(n.mars)}` +
    (n.asc ? `, Асцендент ${loc(n.asc)}, Середина неба ${loc(n.mc)}.` : '. Время рождения неизвестно: Асцендента и домов нет, Луна приблизительная.'));
  if (f.person.timeKnown) {
    L.push('', 'Где стоят планеты карты (дом показывает сферу жизни, которую затрагивает транзит к планете):');
    for (const p of f.chart.planets) if (PNAME[p.key] && p.house && p.key !== 'node') L.push(`- ${PNAME[p.key]} (${T.PLANET_ROLE[p.key]}): ${p.house} дом, сфера ${T.HOUSE_THEME[p.house - 1]}`);
  }
  L.push('', 'Главные транзиты года (от самых сильных):', ...f.main.map((s) => '- ' + personalHint(s, f)));
  if (f.houses) L.push('', 'Юпитер и Сатурн по домам гороскопа:', ...f.houses.jupiter.map((s) => '- ' + s), ...f.houses.saturn.map((s) => '- ' + s));
  L.push('', 'Ретроградные периоды:', ...f.retro.map((s) => '- ' + s));
  if (f.eclipses.length) L.push('', 'Затмения:', ...f.eclipses.map((s) => '- ' + s));
  L.push('', 'По месяцам:');
  f.months.forEach((m, mi) => {
    const items = [...m.slow.map((x) => personalHint(x, f)), ...m.mars.map((s) => 'короткий транзит ' + personalHint(s, f)), ...m.retro, ...m.eclipses];
    L.push(`${m.month[0].toUpperCase() + m.month.slice(1)}: ${items.length ? items.join('; ') : 'спокойный месяц без сильных транзитов'}.`);
    const mf = ms && ms[mi];
    if (mf) {
      L.push(`  Удачные дни: ${listD(mf.green, mi)}. Дни, когда быть внимательнее: ${listD(mf.red, mi)}.`);
      const b = mf.best, bb = [];
      if (b.love.length) bb.push(`любовь и свидания ${listD(b.love, mi)}`);
      if (b.work.length) bb.push(`работа и переговоры ${listD(b.work, mi)}`);
      if (b.money.length) bb.push(`деньги и договоры ${listD(b.money, mi)}`);
      if (bb.length) L.push(`  Лучшие дни: ${bb.join('; ')}.`);
      const ph = mf.phases.map((p) => `${p.kind} ${p.day} ${MONTHS_GEN2[mi]} ${p.sign}${p.house ? ` в ${p.house} доме (${T.HOUSE_THEME[p.house - 1]})` : ''}`);
      if (ph.length) L.push(`  Луна: ${ph.join('; ')}.`);
    }
  });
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
- Даты пиши словами месяца: «12 марта», периоды «с 17 января по 28 февраля».
Как писать конкретно (это главное требование):
- Каждый транзит переводи на язык жизни этого человека: в фактах в скобках [затрагивает: ...] указано, какую сферу жизни он задевает у этого человека. Пиши про эту сферу (например, «партнерство и договоры», «деньги и самооценка»), а не про планеты вообще.
- Каждое утверждение привязывай к дате или периоду из фактов. Предложение без даты допустимо, только если оно объясняет соседнее предложение с датой.
- Советы давай как действия: что сделать, начать, отложить, с кем поговорить, на какую дату назначить важное. Не давай советов про самоанализ, рефлексию, баланс, открытость новому, здоровый образ жизни, медитацию.
- Не повторяй один и тот же совет или одну и ту же мысль в разных месяцах и разделах.
- Запрещенные общие фразы: «период перемен и возможностей», «новые горизонты», «будьте открыты», «уделите внимание», «важно быть», «может вызвать некоторые трудности», «определенные напряжения», «гармония и баланс», «прислушайтесь к себе», «звезды советуют», «практический совет».
- Не пиши «может», «возможно», «вероятно» чаще одного раза на абзац: говори прямо, что этот период лучше подходит для одного и хуже для другого.`;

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
(список из 6-8 пунктов строго по порядку дат от января к декабрю: период с датами и одно конкретное действие для него; формат «С 14 июня по 26 августа: ...»)
В «Энергии и самочувствии» назови месяцы, когда сил больше, и окна для отпуска из итогов года.
Объем: 900-1100 слов, каждый абзац 4-5 предложений.`;
}
function promptMonths(facts, from, to) {
  const list = MONTH_NAMES.slice(from, to);
  return `${facts}

Напиши прогноз по месяцам: ${list[0].toLowerCase()} - ${list[list.length - 1].toLowerCase()} ${YEAR} года.${from === 0 ? `
Начни со строки «## ${YEAR} по месяцам».` : ''}
Каждый месяц оформи подзаголовком «### Название месяца» (${list.join(', ')}) и напиши для него 2 абзаца по 4-5 предложений:
1) главная тема месяца для этого человека: какая сфера жизни выходит на первый план и почему (транзит и его [затрагивает]), что в ней будет происходить, с конкретными датами;
2) как использовать месяц: 2-3 конкретных действия с датами из «Лучшие дни» и «Удачные дни», и от чего отказаться в дни «быть внимательнее» (назови эти даты).
Используй только факты этого месяца. Новолуние упоминай как день для начинаний в сфере его дома, полнолуние как день итогов. Каждый месяц должен отличаться от соседних: свои даты, своя сфера, свои действия. Если сильных транзитов нет, опирайся на удачные дни, Луну и короткие транзиты месяца.
Объем: 650-800 слов.`;
}
function promptTail(facts) {
  return `${facts}

Напиши заключительные разделы прогноза на весь ${YEAR} год, с января по декабрь. Разделы строго в таком порядке:
## Благоприятные периоды
(список из 6-8 пунктов по порядку от января к декабрю: период или даты, сфера жизни и что именно сделать; бери месяцы и даты из итогов года и удачных дней, охвати обе половины года)
## Когда быть внимательнее
(список из 5-7 пунктов по порядку дат: каждый ретроградный Меркурий, каждое затмение и 2-3 самых напряженных транзита года; для каждого пункта сфера жизни и чего избегать)
## Совет на год
(1 абзац из 4-5 предложений: три главные задачи года с месяцами, когда за них браться, и окно для отпуска)
Объем: 450-600 слов.`;
}

// ---------- проверка текста ИИ на шаблонные фразы и запрещенные слова
const BAD_RE = [/новы[еймх]+ горизонт/i, /будьте открыт/i, /уделит[еь]/i, /уделяйте/i, /важно быть/i, /некотор[а-я]+ трудност/i, /определенн[а-я]+ напряжен/i, /гармони[яи] и баланс/i, /прислушайтесь/i, /звезды советуют/i, /практический совет/i, /найти баланс|находить баланс/i,
  /(^|[^а-я])(очень|самы[йеха][а-я]*|самая|самое|особенно|именно|одна из|один из|настоящ[а-я]+|идеальн[а-я]+|сейчас|обычно)([^а-я]|$)/i];
function badParagraph(p) {
  if (/^#/.test(p)) return false;
  if (BAD_RE.some((r) => r.test(p))) return true;
  return (p.match(/(^|[^а-я])мо(жет|гут)([^а-я]|$)/gi) || []).length > 2;
}
async function polish(text) {
  const paras = text.split(/\n/);
  const idx = paras.map((p, i) => (p.trim() && badParagraph(p) ? i : -1)).filter((i) => i >= 0).slice(0, 12);
  if (!idx.length) return text;
  const sys = STYLE + '\nТы редактор. Перепиши абзац: убери шаблонные фразы и запрещенные слова, оставь все даты, факты и смысл, длину сохрани. Если абзац начинается с «- », сохрани это начало. Верни только новый абзац без пояснений.';
  await Promise.all(idx.map((i) => aiChat(`Абзац:\n${paras[i]}`, sys).then((t) => {
    const n = t.trim().split('\n').filter(Boolean).join(' ');
    if (n.length > paras[i].length * 0.5 && n.length < paras[i].length * 1.8) paras[i] = n;
  }).catch(() => {})));
  return paras.join('\n');
}

// «Ключевые периоды года»: пункты по порядку дат
const MGEN_RE = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
function dateKey(line) {
  if (/начала года/i.test(line.slice(0, 40))) return 0;
  const m = line.match(/(\d{1,2})\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)/i);
  if (m) return (MGEN_RE.indexOf(m[2].toLowerCase()) + 1) * 40 + Number(m[1]);
  const k = MONTH_NAMES.findIndex((n) => line.replace(/^[-•\s]+/, '').toLowerCase().startsWith(n.toLowerCase()));
  return k >= 0 ? (k + 1) * 40 : 9999;
}
function sortSectionLists(text, titles) {
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!/^##\s/.test(lines[i]) || !titles.some((t) => lines[i].includes(t))) continue;
    let a = i + 1; while (a < lines.length && !lines[a].trim().startsWith('-') && !/^#/.test(lines[a])) a++;
    let b = a; while (b < lines.length && (lines[b].trim().startsWith('-') || !lines[b].trim())) b++;
    const items = lines.slice(a, b).filter((l) => l.trim());
    if (items.length > 1) lines.splice(a, b - a, ...items.sort((x, y) => dateKey(x) - dateKey(y)), '');
  }
  return lines.join('\n');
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
    // стоп-слова, которые можно убрать без потери смысла
    .replace(/(^|[\s(«])(особенно|очень|именно)\s+/gi, (m, a, w) => a)
    .replace(/(^|\n)(- )?(Январь|Февраль|Март|Апрель|Май|Июнь|Июль|Август|Сентябрь|Октябрь|Ноябрь|Декабрь)[:,]\s+(январь|февраль|март|апрель|май|июнь|июль|август|сентябрь|октябрь|ноябрь|декабрь):/g, '$1$2$3-$4:')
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

function natalSection(doc, f, person) {
  const c = f.chart;
  let r = null;
  try { r = natalReport(person); } catch (e) { r = null; }
  doc.heading('Ваша натальная карта', 1);
  doc.paragraph('Натальная карта показывает, где стояли планеты в момент вашего рождения. Транзиты года работают через эти точки: когда планета на небе образует аспект к планете вашей карты, ее тема выходит на первый план.', { size: 10.5, color: '#5E5675' });
  for (const p of c.planets) {
    if (!PNAME[p.key]) continue;
    const loc2 = T.SIGN_LOC[p.sign] || '';
    doc.bullet(`${PNAME[p.key]} ${loc2}, ${p.deg}°${p.house ? `, ${p.house} дом (${T.HOUSE_SHORT[p.house - 1].toLowerCase()})` : ''}${p.retro && p.key !== 'node' ? ', ретроградный' : ''}`, { size: 10.5 });
  }
  if (c.asc) doc.bullet(`Асцендент ${T.SIGN_LOC[c.asc.sign]}, ${c.asc.deg}°`, { size: 10.5 });
  if (c.mc) doc.bullet(`Середина неба ${T.SIGN_LOC[c.mc.sign]}, ${c.mc.deg}°`, { size: 10.5 });
  if (!f.person.timeKnown) doc.paragraph('Время рождения не указано, поэтому в карте нет домов и Асцендента, а положение Луны приблизительное.', { size: 10, color: '#5E5675' });
  if (!r) return;
  doc.space(4);
  doc.heading('Ваш портрет', 2);
  for (const t of r.portrait.slice(0, 5)) doc.paragraph(t.replace(/ - /g, ': '));
  doc.heading('Планеты вашей карты', 1);
  doc.paragraph('Каждая планета отвечает за свою сторону жизни. Знак показывает, как она проявляется, дом показывает, в какой сфере.', { size: 10.5, color: '#5E5675' });
  for (const p of r.planets) {
    const slow = ['uranus', 'neptune', 'pluto'].includes(p.key);
    // общий фрагмент из трех слов у текстов знака и стихии: текст стихии не повторяем
    const sh = (t) => { const w = String(t || '').toLowerCase().replace(/[^а-я ]/g, '').split(/\s+/).filter(Boolean); const out = new Set(); for (let i = 0; i + 2 < w.length; i++) out.add(w.slice(i, i + 3).join(' ')); return out; };
    const sig = sh(p.signText), dup = [...sh(p.elemText)].some((x) => sig.has(x));
    const parts = [p.about, slow ? null : p.signText, dup ? null : p.elemText, p.houseText, p.dignity, p.retroText, p.more && p.more.goal];
    if (slow && p.house) parts.splice(1, 0, `${p.name} ${T.SIGN_LOC[p.sign]} есть у всех, кто родился в эти годы, поэтому лично для вас важнее дом этой планеты.`);
    const title = `${p.name} ${T.SIGN_LOC[p.sign]}${p.house ? `, ${p.house} дом` : ''}${p.retro ? ', ретроградный' : ''}`;
    doc.heading(title, 2);
    doc.paragraph(parts.filter(Boolean).join(' ').replace(/ - /g, ': '));
    if (!slow && p.more && p.more.plus) doc.paragraph(`${/^Сильн/.test(p.more.plus) ? '' : 'Сильные стороны: '}${p.more.plus.replace(/\.$/, '')}.`, { size: 10.5, color: '#5E5675' });
  }
  if (r.big3.asc) {
    const ai = ASC_INTRO[r.big3.asc.signKey];
    doc.heading(`Асцендент ${T.SIGN_LOC[r.big3.asc.signKey]}`, 2);
    doc.paragraph('Асцендент показывает, каким вас видят с первого взгляда и как вы входите в новое. ' + (ai ? ai.intro : r.big3.asc.text));
    if (ai && ai.look) doc.paragraph(ai.look, { size: 10.5, color: '#5E5675' });
  }
  if (r.big3.mc) {
    const h10 = r.houses ? r.houses[9] : null;
    doc.heading(`Середина неба ${T.SIGN_LOC[r.big3.mc.signKey]}`, 2);
    doc.paragraph(`Середина неба показывает призвание, карьеру и то, чем вы хотите быть известны. ${r.big3.mc.text}${h10 && h10.planets.length ? ` В 10 доме стоят: ${h10.planets.join(', ')}, они добавляют карьере свои темы.` : ''}${h10 && h10.rulerName && h10.rulerHouse ? ` Управитель 10 дома ${h10.rulerName} стоит в ${h10.rulerHouse} доме, поэтому карьера связана со сферой ${T.HOUSE_THEME[h10.rulerHouse - 1]}.` : ''}`);
  }
}

// ---------- календарь года: 12 месяцев на одном листе (цвет дня как в гороскопе на месяц)
const MONTHS_GEN2 = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
function yearMonths(person, f) {
  const out = [];
  for (let m = 0; m < 12; m++) { try { out.push(Mo.monthFacts(person, YEAR, m, f)); } catch (e) { return null; } }
  return out;
}
function retroDays(f) {
  const set = new Set();
  for (const r of f.retroRaw || []) {
    if (r.planet !== 'mercury') continue;
    for (let t = Date.parse(r.start); t <= Date.parse(r.end); t += 86400000) { const d = new Date(t); if (d.getUTCFullYear() === YEAR) set.add(d.getUTCMonth() * 100 + d.getUTCDate()); }
  }
  return set;
}
function eclipseDays(f) {
  const set = new Set();
  for (const e of f.eclipses || []) { const m = e.match(/(\d+) ([а-я]+)/); if (m) { const mi = MONTHS_GEN2.indexOf(m[2]); if (mi >= 0) set.add(mi * 100 + Number(m[1])); } }
  return set;
}
// лучшие окна для отпуска: 10 дней подряд, больше зеленых, меньше красных, без ретроградного Меркурия и затмений
function vacationWindows(ms, rd, ecl, len = 10, n = 3) {
  const days = [];
  ms.forEach((mf, m) => { for (let d = 1; d <= mf.ndays; d++) { const k = mf.cal[d] && mf.cal[d].k; const key = m * 100 + d; days.push({ m, d, v: (k === 'g' ? 1 : k === 'r' ? -1.3 : 0) - (rd.has(key) ? 0.6 : 0) - (ecl.has(key) ? 3 : 0) }); } });
  const wins = [];
  for (let i = 0; i + len <= days.length; i++) { let v = 0; for (let j = i; j < i + len; j++) v += days[j].v; wins.push({ i, v }); }
  wins.sort((a, b) => b.v - a.v);
  const picked = [];
  for (const w of wins) { if (picked.length >= n) break; if (w.v <= 0) break; if (picked.every((p) => Math.abs(p.i - w.i) >= 30)) picked.push(w); }
  return picked.sort((a, b) => a.i - b.i).map((w) => {
    const a = days[w.i], b = days[w.i + len - 1];
    return a.m === b.m ? `с ${a.d} по ${b.d} ${MONTHS_GEN2[a.m]}` : `с ${a.d} ${MONTHS_GEN2[a.m]} по ${b.d} ${MONTHS_GEN2[b.m]}`;
  });
}
// лучшие месяцы по сферам и окна для отпуска: общие для календаря и для ИИ
function bestRows(f, ms) {
  const top = (fn) => ms.map((mf, m) => ({ m, v: fn(mf) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 3).sort((a, b) => a.m - b.m).map((x) => Mo.MONTHS[x.m].toLowerCase());
  const score = (mf) => mf.green.reduce((a, d) => a + mf.days[d].score, 0) + mf.red.reduce((a, d) => a + mf.days[d].score, 0) * 0.5;
  const rows = [
    ['Удачнее всего', top(score)],
    ['Любовь и свидания', top((mf) => mf.best.love.length)],
    ['Работа и переговоры', top((mf) => mf.best.work.length)],
    ['Деньги и договоры', top((mf) => mf.best.money.length)],
  ].filter((r) => r[1].length);
  const vac = vacationWindows(ms, retroDays(f), eclipseDays(f));
  if (vac.length) rows.push(['Отпуск и отдых', vac]);
  return rows;
}
function summaryText(f, ms) {
  if (!ms) return '';
  return '\n\nИтоги года по календарю дней (используй эти месяцы и даты в общих разделах и советах):\n' + bestRows(f, ms).map(([t, l]) => `- ${t}: ${l.join(', ')}`).join('\n');
}

function yearCalendar(doc, f, ms) {
  doc.heading(`Ваш ${YEAR} год на одном листе`, 1);
  doc.paragraph('Зеленые дни подходят для важных дел, встреч и решений. Красные лучше прожить спокойнее: без спешки, споров и крупных трат. Цвет дня посчитан по движению планет относительно вашей карты.', { size: 9.5, color: '#5E5675', lead: 1.4, after: 8 });
  const L = doc.m.left, W = doc.width, gapX = 14, gapY = 9;
  const mw = (W - 2 * gapX) / 3, cw = mw / 7, ch = 13.6, headH = 25;
  const fill = { g: '#BFE6CC', r: '#F6C9C9', n: '#F4F1FA', e: '#DCD3FA' }, ink = { g: '#16653A', r: '#A1241D', n: '#5E5675', e: '#4A35A8' };
  const rd = retroDays(f), ecl = eclipseDays(f);
  const top0 = doc.y;
  let maxBottom = top0;
  ms.forEach((mf, m) => {
    const col = m % 3, row = Math.floor(m / 3);
    const x0 = L + col * (mw + gapX), top = top0 - row * (headH + 6 * ch + gapY);
    doc.text(Mo.MONTHS[m][0].toUpperCase() + Mo.MONTHS[m].slice(1), x0, top - 12, { font: 'H', size: 12, color: '#5B44BD' });
    ['П', 'В', 'С', 'Ч', 'П', 'С', 'В'].forEach((d, i) => { const w = textWidth(FONTS.B, 6.5, d); doc.text(d, x0 + i * cw + (cw - w) / 2, top - headH + 3, { font: 'B', size: 6.5, color: i > 4 ? '#B04A7A' : '#8A82A0' }); });
    const gtop = top - headH;
    for (let d = 1; d <= mf.ndays; d++) {
      const idx = mf.first + d - 1, c = idx % 7, r = Math.floor(idx / 7);
      const x = x0 + c * cw, y = gtop - (r + 1) * ch;
      const key = m * 100 + d;
      const k = ecl.has(key) ? 'e' : (mf.cal[d] && mf.cal[d].k) || 'n';
      doc.rect(x + 0.8, y + 0.8, cw - 1.6, ch - 1.6, fill[k]);
      if (rd.has(key)) doc.rect(x + 0.8, y + 0.8, cw - 1.6, 1.6, '#8A82A0');
      const s = String(d), w = textWidth(FONTS[k === 'n' ? 'R' : 'B'], 7, s);
      doc.text(s, x + (cw - w) / 2, y + 4.3, { font: k === 'n' ? 'R' : 'B', size: 7, color: ink[k] });
    }
    maxBottom = Math.min(maxBottom, gtop - 6 * ch);
  });
  doc.y = maxBottom - 14;
  let lx = L;
  for (const [k, t] of [['g', 'удачный день'], ['r', 'будьте внимательнее']]) { doc.rect(lx, doc.y - 2, 11, 11, fill[k]); doc.text(t, lx + 15, doc.y, { size: 9, color: '#5E5675' }); lx += 28 + textWidth(FONTS.R, 9, t); }
  doc.rect(lx, doc.y - 2, 11, 2, '#8A82A0'); doc.text('ретроградный Меркурий', lx + 15, doc.y, { size: 9, color: '#5E5675' }); lx += 28 + textWidth(FONTS.R, 9, 'ретроградный Меркурий');
  doc.rect(lx, doc.y - 2, 11, 11, fill.e); doc.text('затмение', lx + 15, doc.y, { size: 9, color: '#5E5675' });
  doc.y -= 20;
  const rows = bestRows(f, ms);
  if (rows.length) {
    doc.paragraph('Лучшие периоды для', { font: 'B', size: 10.5, after: 3 });
    for (const [t, list] of rows) doc.bullet(`${t}: ${list.join(', ')}`, { size: 9.5, after: 1 });
  }
}

function monthFacts(doc, m, mf) {
  const items = [...m.eclipses, ...m.slow.slice(0, 3), ...m.retro.filter((x) => !/^Юпитер|^Сатурн/.test(x)).slice(0, 1), ...m.mars.slice(0, 1)];
  if (!items.length && !mf) return;
  doc.space(2);
  doc.ensure(60);
  if (mf) {
    const mi = mf.month;
    if (mf.green.length) doc.paragraph(`Удачные дни: ${listD(mf.green, mi)}`, { font: 'B', size: 9.5, color: '#16653A', after: 1 });
    if (mf.red.length) doc.paragraph(`Будьте внимательнее: ${listD(mf.red, mi)}`, { font: 'B', size: 9.5, color: '#A1241D', after: 5 });
  }
  if (!items.length) { doc.space(4); return; }
  doc.paragraph('Астрологический фон месяца', { font: 'B', size: 9.5, color: '#6E56CF', after: 2 });
  for (const s of items) doc.bullet(s, { size: 9.5, color: '#5E5675', after: 2 });
  doc.space(6);
}

// Где встретить день рождения: релокация соляра (только при известном времени рождения)
function solarSection(doc, sr) {
  doc.heading('Где встретить день рождения', 1);
  doc.paragraph(`Ваш личный год длится от одного дня рождения до следующего. Его описывает соляр: карта момента, когда Солнце возвращается в ту же точку, где оно было в минуту вашего рождения. В ${YEAR} году это произойдет ${sr.homeTime} по времени города рождения. Планеты в этот момент стоят одинаково для всей Земли, а дома карты зависят от места. Поэтому город, где вы встречаете этот момент, меняет главные темы года до следующего дня рождения.`);
  doc.heading(`Если вы будете в городе ${sr.homeName}`, 2);
  const hw = sr.home.warnings.filter((w) => !sr.home.reasons.includes(w));
  doc.paragraph(sr.home.reasons.join('. ') + '.' + (hw.length ? ' Учтите: ' + hw.join('; ') + '.' : ''));
  if (sr.best.length) {
    doc.heading('Лучшие места для дня рождения', 2);
    doc.paragraph(sr.best[0].score - sr.homeScore >= 4 ? 'Эти города заметно усиливают ваш год по сравнению с городом рождения. Время указано местное: в эту минуту нужно быть в выбранном городе.' : 'В этих городах акценты года сдвигаются в лучшую сторону. Время указано местное: в эту минуту нужно быть в выбранном городе.', { size: 10.5, color: '#5E5675' });
    for (const b of sr.best) {
      const w = b.warnings.filter((x) => !b.reasons.includes(x));
      doc.bullet(`${b.name}, ${b.time}. ${b.reasons.join('. ')}.${w.length ? ' Учтите: ' + w.join('; ') + '.' : ''}`);
    }
  } else {
    doc.paragraph('Ваш город рождения подходит для дня рождения лучше популярных направлений, поэтому ехать никуда не нужно.');
  }
  if (sr.worst.length) {
    doc.heading('Куда лучше не ехать на день рождения', 2);
    for (const w of sr.worst) doc.bullet(`${w.name}. ${w.warnings[0]}.`);
  }
  doc.paragraph('Как встретить соляр: приезжайте в город накануне, а в сам момент соляра побудьте в спокойной обстановке и подумайте, чего вы хотите от нового года. Если поехать не получается, это не страшно: соляр в городе рождения тоже рабочий, просто учитывайте его темы в планах.', { size: 10.5, color: '#5E5675' });
}

function buildPdf(f, text, person, cityName, { withFacts = true, months = null, solar = null } = {}) {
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
  const toc = [...(months ? [`Ваш ${YEAR} год на одном листе`] : []), 'Ваша натальная карта', 'Планеты вашей карты', ...blocks.filter((b) => b.t === 'h1').map((b) => b.s), ...(solar ? ['Где встретить день рождения'] : []), `Календарь транзитов ${YEAR}`];
  toc.forEach((t, i) => doc.paragraph(`${i + 1}. ${t}`, { size: 11, after: 3 }));

  if (months) { doc.newPage(); yearCalendar(doc, f, months); }
  doc.newPage();
  natalSection(doc, f, person);

  let curMonth = null;
  const flush = () => { if (withFacts && curMonth != null) monthFacts(doc, f.months[curMonth], months ? months[curMonth] : null); curMonth = null; };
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
  if (solar) { doc.newPage(); solarSection(doc, solar); }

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
  let months = null;
  try { months = yearMonths(person, f); } catch (e) { months = null; }
  let solar = null;
  try { solar = solarReturn(person, YEAR, String(cityName || '').split(',')[0].trim() || 'город рождения'); } catch (e) { console.log('Соляр: расчет не удался', e.message || e); }
  onProgress(15);
  const facts = factsText(f, months);
  let mp = null;
  try { mp = monthPart(person, cityName, f); } catch (e) { console.log('Гороскоп на месяц: расчет не удался', e.message || e); }
  let text, usedAI = false, error = null;
  try {
    let done = 0;
    const part = (pr) => aiChat(pr).then((t) => { done++; onProgress(15 + done * 18); return t; });
    const factsY = facts + summaryText(f, months);
    const res = await Promise.all([part(prompt1(factsY)), part(promptMonths(facts, 0, 6)), part(promptMonths(facts, 6, 12)), part(promptTail(factsY))]);
    // в третьей части убираем повторный общий заголовок
    text = res.map((t, i) => (i === 2 ? t.replace(new RegExp('^\\s*##\\s*' + YEAR + ' по месяцам\\s*$', 'm'), '') : t)).join('\n\n'); usedAI = true;
    text = await polish(text);
    text = sortSectionLists(text, ['Ключевые периоды', 'Благоприятные периоды', 'Когда быть внимательнее']);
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
  return { pdf: buildPdf(f, text, person, cityName, { withFacts: usedAI, months, solar }), monthPdf, monthAI, monthName: mp ? Mo.MONTHS[mp.mf.month] : null, usedAI, error, facts };
}

module.exports = { makePrognoz, factsText, fallbackText, buildPdf, clean, YEAR };
