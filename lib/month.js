'use strict';
// Подробный гороскоп на месяц (подарок к годовому прогнозу).
// Факты по дням: аспекты быстрых планет к карте, точные аспекты медленных планет, развороты Марса и Меркурия,
// фазы Луны, переходы планет в знаки. Цвет дня в календаре ставит код, ИИ пишет только текст.
const A = require('astronomy-engine');
const { natalChart, norm, eclipticOfDate, houseOf, SIGNS } = require('./chart');
const { Doc, textWidth: tw0, FONTS } = require('./pdf');
const T = require('./natal-texts');

const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const MGEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MPREP = ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре'];
const PR = T.PLANET_RU;
const NP_GEN = { sun: 'вашему Солнцу', moon: 'вашей Луне', mercury: 'вашему Меркурию', venus: 'вашей Венере', mars: 'вашему Марсу', jupiter: 'вашему Юпитеру', saturn: 'вашему Сатурну', asc: 'Асценденту', mc: 'Середине неба' };
const BODY = { sun: A.Body.Sun, mercury: A.Body.Mercury, venus: A.Body.Venus, mars: A.Body.Mars, jupiter: A.Body.Jupiter, saturn: A.Body.Saturn, uranus: A.Body.Uranus, neptune: A.Body.Neptune, pluto: A.Body.Pluto, moon: A.Body.Moon };
const ASP = [['conjunction', 0], ['opposition', 180], ['square', 90], ['trine', 120], ['sextile', 60]];
const MSK = 3 * 3600000; // даты и время в гороскопе по Москве
const HOUR = 3600000;
const sep = (a, b) => { let d = Math.abs(norm(a - b)); return d > 180 ? 360 - d : d; };
const signRu = (lon) => T.SIGN_RU[SIGNS[Math.floor(norm(lon) / 30)]];
const signIn = (lon) => T.SIGN_LOC[SIGNS[Math.floor(norm(lon) / 30)]];
const cap = (x) => x[0].toUpperCase() + x.slice(1);
const textWidth = (f, sz, t) => tw0(FONTS[f], sz, t);

// Какой месяц дарим: до 2027 года январь 2027, потом текущий месяц, а после 20 числа следующий
function giftMonth(now = new Date()) {
  const t = new Date(now.getTime() + MSK);
  if (t.getUTCFullYear() < 2027) return { year: 2027, month: 0 };
  if (t.getUTCDate() <= 20) return { year: t.getUTCFullYear(), month: t.getUTCMonth() };
  const n = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 1));
  return { year: n.getUTCFullYear(), month: n.getUTCMonth() };
}

// оценка аспекта для цвета дня
const TPW = { sun: 1, mercury: 0.9, venus: 1, mars: 1.2, jupiter: 1.5, saturn: 1.5, uranus: 1.5, neptune: 1.3, pluto: 1.5 };
const NPW = { sun: 1.3, moon: 1.2, asc: 1.1, mc: 1.1, venus: 1, mars: 1, mercury: 0.9, jupiter: 0.8, saturn: 0.9 };
function aspScore(tp, np, type) {
  let s;
  if (type === 'trine') s = 1; else if (type === 'sextile') s = 0.8; else if (type === 'square') s = -1; else if (type === 'opposition') s = -0.9;
  else if (['saturn', 'pluto', 'uranus', 'neptune', 'mars'].includes(tp) || ['mars', 'saturn'].includes(np)) s = -0.8;
  else if (tp === 'venus' || tp === 'jupiter' || np === 'venus' || np === 'jupiter') s = 0.7;
  else s = 0.3;
  return s * TPW[tp] * NPW[np];
}
function label(ev, positive) {
  if (ev.kind === 'station') return 'не спешить';
  if (ev.kind === 'slow') return positive ? 'удачный шанс' : 'не решать сразу';
  const { tp, np } = ev;
  if (positive) {
    if (tp === 'mercury') return np === 'mc' ? 'разговор о работе' : 'переговоры';
    if (tp === 'venus') return ['mc', 'saturn', 'jupiter'].includes(np) ? 'договоры' : 'свидания';
    if (tp === 'sun') return np === 'mc' ? 'карьера' : 'много сил';
    return 'действовать';
  }
  if (tp === 'mercury') return np === 'mars' ? 'не спорить' : 'путаница';
  if (tp === 'venus') return 'траты';
  if (tp === 'sun') return 'мало сил';
  return 'не спешить';
}

function monthFacts(person, year, month, yf) {
  const chart = natalChart(person);
  const pts = {};
  for (const k of ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn']) pts[k] = chart.planets[k].lon;
  if (chart.asc) { pts.asc = chart.asc.lon; pts.mc = chart.mc.lon; }
  const house = (lon) => (chart.houses ? houseOf(lon, chart.houses) : null);
  const ndays = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const t0 = Date.UTC(year, month, 1) - MSK - 2 * HOUR, t1 = Date.UTC(year, month + 1, 1) - MSK + 2 * HOUR;
  const fast = ['sun', 'mercury', 'venus', 'mars'];
  const hours = [];
  for (let t = t0; t <= t1; t += HOUR) { const at = A.MakeTime(new Date(t)); const lon = {}; for (const k of fast) lon[k] = eclipticOfDate(BODY[k], at); hours.push({ t, lon }); }
  const mskDay = (t) => { const d = new Date(t + MSK); return d.getUTCMonth() === month && d.getUTCFullYear() === year ? d.getUTCDate() : null; };

  const days = Array.from({ length: ndays + 1 }, () => ({ events: [], score: 0 }));
  const add = (d, ev) => { if (!d) return; ev.w = ev.w ?? 0; days[d].events.push(ev); days[d].score += ev.w; };

  // точные аспекты быстрых планет
  const fastList = [];
  for (const tp of fast) for (const [np, nl] of Object.entries(pts)) for (const [type, ang] of ASP) {
    for (let i = 1; i < hours.length - 1; i++) {
      const d0 = Math.abs(sep(hours[i - 1].lon[tp], nl) - ang), d1 = Math.abs(sep(hours[i].lon[tp], nl) - ang), d2 = Math.abs(sep(hours[i + 1].lon[tp], nl) - ang);
      if (d1 <= d0 && d1 < d2 && d1 < 0.4) { const d = mskDay(hours[i].t); if (d) { const ev = { kind: 'fast', tp, np, type, day: d, w: aspScore(tp, np, type) }; add(d, ev); fastList.push(ev); } }
    }
  }
  // точные аспекты медленных планет (по дням)
  const slowList = [];
  for (const tp of ['jupiter', 'saturn', 'uranus', 'neptune', 'pluto']) {
    const lonAt = (d) => eclipticOfDate(BODY[tp], A.MakeTime(new Date(Date.UTC(year, month, d, 9))));
    const L = []; for (let d = 0; d <= ndays + 1; d++) L.push(lonAt(d));
    for (const [np, nl] of Object.entries(pts)) for (const [type, ang] of ASP) {
      for (let d = 1; d <= ndays; d++) {
        const a = Math.abs(sep(L[d - 1], nl) - ang), b = Math.abs(sep(L[d], nl) - ang), c = Math.abs(sep(L[d + 1], nl) - ang);
        if (b <= a && b < c && b < 0.5) { const ev = { kind: 'slow', tp, np, type, day: d, w: aspScore(tp, np, type) * 1.2 }; add(d, ev); slowList.push(ev); }
      }
    }
  }
  // развороты планет
  const stations = [];
  for (const tp of ['mercury', 'venus', 'mars', 'jupiter', 'saturn']) {
    const lonAt = (d) => eclipticOfDate(BODY[tp], A.MakeTime(new Date(Date.UTC(year, month, d, 9))));
    let prev = null;
    for (let d = 0; d <= ndays; d++) {
      let dl = lonAt(d + 1) - lonAt(d - 1); if (dl > 180) dl -= 360; if (dl < -180) dl += 360;
      const retro = dl < 0;
      if (prev !== null && retro !== prev && d >= 1) { const ev = { kind: 'station', tp, retro, day: d, w: ['mercury', 'mars'].includes(tp) ? -1 : -0.4 }; add(d, ev); stations.push(ev); }
      prev = retro;
    }
  }
  // переходы в знаки
  const ingress = [];
  for (const tp of fast) {
    let last = null;
    for (const h of hours) { const s = signRu(h.lon[tp]); if (last && s !== last) { const d = mskDay(h.t); if (d) ingress.push({ tp, day: d, sign: signRu(h.lon[tp]), house: house(h.lon[tp]) }); } last = s; }
  }
  // фазы Луны
  const phases = [];
  let mq = A.SearchMoonQuarter(A.MakeTime(new Date(t0)));
  while (mq.time.date.getTime() < t1) {
    const d = mskDay(mq.time.date.getTime());
    if (d) {
      const lon = eclipticOfDate(A.Body.Moon, mq.time);
      const hm = new Date(mq.time.date.getTime() + MSK).toISOString().slice(11, 16);
      if (mq.quarter === 0 || mq.quarter === 2) {
        const ph = { day: d, time: hm, kind: mq.quarter === 0 ? 'новолуние' : 'полнолуние', sign: signIn(lon), house: house(lon) };
        phases.push(ph);
        if (mq.quarter === 2) days[d].score -= 0.3;
      }
    }
    mq = A.NextMoonQuarter(mq);
  }

  // цвет дня: до 7 зеленых и до 7 красных
  for (let d = 1; d <= ndays; d++) days[d].score = Math.round(days[d].score * 100) / 100;
  const ranked = [...Array(ndays).keys()].map((i) => i + 1);
  const green = ranked.filter((d) => days[d].score >= 0.7).sort((a, b) => days[b].score - days[a].score).slice(0, 7);
  const red = ranked.filter((d) => days[d].score <= -0.7).sort((a, b) => days[a].score - days[b].score).slice(0, 7);
  const cal = {};
  for (const d of green) { const ev = days[d].events.filter((e) => e.w > 0).sort((a, b) => b.w - a.w)[0]; cal[d] = { k: 'g', label: ev ? label(ev, true) : '' }; }
  for (const d of red) { const ev = days[d].events.filter((e) => e.w < 0).sort((a, b) => a.w - b.w)[0]; cal[d] = { k: 'r', label: ev ? label(ev, false) : '' }; }

  // лучшие дни для
  const pos = (d) => days[d].score > 0.3;
  const pick = (test, n) => [...new Set(fastList.concat(slowList).filter((e) => e.w > 0 && test(e) && pos(e.day)).sort((a, b) => days[b.day].score - days[a.day].score).map((e) => e.day))].slice(0, n).sort((a, b) => a - b);
  const best = {
    love: pick((e) => e.tp === 'venus' || e.np === 'venus' || (e.tp === 'mars' && ['venus', 'moon', 'sun'].includes(e.np)), 3),
    work: pick((e) => e.tp === 'mercury' || e.np === 'mc' || (e.tp === 'sun' && ['mc', 'saturn', 'mars'].includes(e.np)), 4),
    money: pick((e) => (e.tp === 'venus' && ['jupiter', 'saturn', 'mc', 'sun'].includes(e.np)) || e.tp === 'jupiter', 3),
    rest: [...new Set([...red.filter((d) => days[d].events.some((e) => ['sun', 'mars'].includes(e.tp) || e.np === 'moon')), ...phases.filter((p) => p.kind === 'полнолуние').map((p) => p.day)])].slice(0, 3).sort((a, b) => a - b),
  };

  const yfm = yf ? yf.months[month] : null;
  return {
    year, month, ndays, chart, natal: yf ? yf.natal : null, timeKnown: chart.timeKnown,
    first: (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7,
    days, cal, green: green.sort((a, b) => a - b), red: red.sort((a, b) => a - b), best,
    fast: fastList.sort((a, b) => a.day - b.day), slowExact: slowList, stations, ingress: ingress.sort((a, b) => a.day - b.day), phases,
    slow: yfm ? yfm.slow : [], retro: yfm ? yfm.retro : [], eclipses: yfm ? yfm.eclipses : [],
    houses: yf && yf.houses ? [...yf.houses.jupiter, ...yf.houses.saturn] : null,
  };
}

const ASPR = T.ASPECT_RU;
const dm = (mf, d) => `${d} ${MGEN[mf.month]}`;
const evText = (mf, e) => {
  if (e.kind === 'station') return `${dm(mf, e.day)}: ${PR[e.tp]} ${e.retro ? 'начинает ретроградное движение' : 'разворачивается в прямое движение'}`;
  return `${dm(mf, e.day)}: ${PR[e.tp]} ${ASPR[e.type]} к ${NP_GEN[e.np]}${e.kind === 'slow' ? ' (точный аспект медленной планеты, главное событие)' : ''}`;
};
const phaseText = (mf, p) => `${dm(mf, p.day)}, ${p.time} по Москве: ${p.kind} ${p.sign}${p.house ? `, в вашем ${p.house} доме, сфере ${T.HOUSE_THEME[p.house - 1]}` : ''}`;
const ingText = (mf, g) => `${dm(mf, g.day)}: ${PR[g.tp]} переходит в ${g.sign}${g.house ? `, в ваш ${g.house} дом, сферу ${T.HOUSE_THEME[g.house - 1]}` : ''}`;

function factsText(mf) {
  const n = mf.natal, L = [];
  L.push(`Месяц: ${MONTHS[mf.month]} ${mf.year}.`);
  if (n) L.push(`Натальная карта: Солнце ${T.SIGN_LOC[SIGN_KEY[n.sun]]}, Луна ${T.SIGN_LOC[SIGN_KEY[n.moon]]}` + (n.asc ? `, Асцендент ${T.SIGN_LOC[SIGN_KEY[n.asc]]}.` : '. Время рождения неизвестно: домов нет.'));
  if (mf.slow.length) L.push('', 'Медленные планеты в этом месяце (фон всего месяца):', ...mf.slow.map((s) => '- ' + s));
  if (mf.houses) L.push('', 'Юпитер и Сатурн по домам в этом году:', ...mf.houses.map((s) => '- ' + s));
  if (mf.retro.length) L.push('', 'Ретроградные планеты:', ...mf.retro.map((s) => '- ' + s));
  if (mf.eclipses.length) L.push('', 'Затмения:', ...mf.eclipses.map((s) => '- ' + s));
  L.push('', 'События по дням:', ...[...mf.fast, ...mf.slowExact, ...mf.stations].sort((a, b) => a.day - b.day).map((e) => '- ' + evText(mf, e)));
  L.push(...mf.ingress.map((g) => '- ' + ingText(mf, g)), ...mf.phases.map((p) => '- ' + phaseText(mf, p)));
  L.push('', `Удачные дни (зеленые в календаре): ${mf.green.join(', ') || 'нет'}.`, `Дни, когда быть внимательнее (красные в календаре): ${mf.red.join(', ') || 'нет'}.`);
  return L.join('\n');
}
const SIGN_KEY = Object.fromEntries(Object.entries(T.SIGN_RU).map(([k, v]) => [v, k]));

function weeks(mf) {
  const w = [[1, 7], [8, 14], [15, 21], [22, mf.ndays]];
  return w.map(([a, b]) => `${a}-${b} ${MGEN[mf.month]}`);
}

const SYSTEM = `Ты профессиональный астролог и редактор. Пишешь личный подробный гороскоп на один месяц на русском языке для одного человека, обращаешься на «вы».
Правила текста:
- Опирайся только на факты из карты и событий месяца, которые даны. Не придумывай других аспектов и дат.
- Пиши конкретно и по-человечески: что будет происходить, на что направить силы, чего избегать. Без мистики и запугивания, без фатальных предсказаний.
- Не давай медицинских, юридических и финансовых гарантий и рекомендаций. Про здоровье пиши только об энергии, отдыхе и ритме.
- Не используй букву «ё» (пиши «е»), не используй длинное тире, вместо него двоеточие или запятая.
- Не используй слова: очень, самый, особенно, именно, одна из, настоящий, идеальный, сейчас, обычно.
- Не используй markdown-выделение звездочками. Формат строк: «## » заголовок раздела, «### » подзаголовок, «- » пункт списка, остальное абзацы. Абзацы по 3-5 предложений.
- Даты пиши словами месяца: «12 января».`;

function prompt(mf) {
  const W = weeks(mf), mp = MPREP[mf.month];
  return `${factsText(mf)}

Напиши подробный гороскоп на ${MONTHS[mf.month]} ${mf.year} года. Разделы строго в таком порядке:
## Главное о ${mp}
(2-3 абзаца: тема месяца по медленным планетам и самым сильным событиям)
## Неделя за неделей
${W.map((w) => `### ${w}: <короткое название недели из 2-4 слов>\n(2-3 абзаца: события недели по дням с датами и что делать)`).join('\n')}
## Любовь и отношения
(1 абзац)
## Работа и деньги
(1 абзац)
## Энергия и самочувствие
(1 абзац)
## Совет месяца
(1 абзац из 3-4 предложений)
Удачными называй только зеленые дни, сложными только красные. Объем: 900-1100 слов.`;
}

function fallbackText(mf) {
  const out = [`## Главное о ${MPREP[mf.month]}`];
  if (mf.slow.length) { out.push(`В ${MPREP[mf.month]} на вас действуют медленные планеты, они задают тему всего месяца:`); for (const s of mf.slow) out.push('- ' + s); }
  else out.push('Медленные планеты в этом месяце не образуют сильных аспектов к вашей карте. Это спокойный месяц, чтобы развивать начатое и держать ровный ритм.');
  for (const s of mf.retro) out.push('- ' + s);
  out.push('## Неделя за неделей');
  const W = weeks(mf), bounds = [[1, 7], [8, 14], [15, 21], [22, mf.ndays]];
  bounds.forEach(([a, b], i) => {
    out.push(`### ${W[i]}`);
    const ev = [...mf.fast, ...mf.slowExact, ...mf.stations].filter((e) => e.day >= a && e.day <= b).sort((x, y) => x.day - y.day);
    const ph = mf.phases.filter((p) => p.day >= a && p.day <= b), ig = mf.ingress.filter((g) => g.day >= a && g.day <= b);
    if (!ev.length && !ph.length && !ig.length) out.push('Спокойная неделя без сильных событий: хорошее время для текущих дел.');
    for (const e of ev) out.push(`- ${evText(mf, e)} (${e.w > 0 ? 'поддержка' : 'напряжение'})`);
    for (const g of ig) out.push('- ' + ingText(mf, g));
    for (const p of ph) out.push('- ' + phaseText(mf, p));
  });
  out.push('## Совет месяца', 'В зеленые дни календаря планируйте встречи, переговоры и важные решения. В красные дни не спешите, перепроверяйте договоренности и оставляйте время на отдых.');
  return out.join('\n');
}

function listDays(mf, arr) { return arr.length ? arr.join(', ').replace(/, (\d+)$/, ' и $1') + ' ' + MGEN[mf.month] : ''; }

// разделы, которые добавляет код: даты и списки дней совпадают с календарем
function codeSections(mf) {
  const out = ['## Ключевые даты'];
  const keys = [...mf.phases.map((p) => ({ day: p.day, s: phaseText(mf, p) })),
    ...mf.slowExact.map((e) => ({ day: e.day, s: `${dm(mf, e.day)}: ${PR[e.tp]} в точном аспекте (${ASPR[e.type]}) к ${NP_GEN[e.np]}` })),
    ...mf.stations.map((e) => ({ day: e.day, s: evText(mf, e) })),
    ...mf.ingress.filter((g) => g.tp === 'sun').map((g) => ({ day: g.day, s: ingText(mf, g) }))];
  keys.sort((a, b) => a.day - b.day).forEach((k) => out.push('- ' + k.s));
  out.push('## Удачные и сложные дни');
  if (mf.green.length) out.push(`- Удачные: ${listDays(mf, mf.green)}`);
  if (mf.red.length) out.push(`- Будьте внимательнее: ${listDays(mf, mf.red)}`);
  return out.join('\n');
}

// ---------- PDF
function parseBlocks(text, clean) {
  return clean(text).split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    if (l.startsWith('### ')) return { t: 'h2', s: l.slice(4) };
    if (l.startsWith('## ') || l.startsWith('# ')) return { t: 'h1', s: l.replace(/^#+\s*/, '') };
    if (/^[-•]\s+/.test(l)) return { t: 'li', s: l.replace(/^[-•]\s+/, '') };
    return { t: 'p', s: l };
  });
}

function calendar(doc, mf) {
  const mname = MONTHS[mf.month];
  doc.heading(`Ваш ${mname} на одном листе`, 1);
  doc.paragraph('Зеленые дни подходят для важных дел, встреч и решений. Красные лучше прожить спокойнее: без спешки, споров и крупных трат. Подробности по каждой дате в разделе «Неделя за неделей».', { size: 10, color: '#5E5675', after: 8 });
  const L = doc.m.left, W = doc.width, cw = W / 7, gap = 3;
  const rows = Math.ceil((mf.first + mf.ndays) / 7), ch = rows > 5 ? 54 : 62;
  ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].forEach((d, i) => { const w = textWidth('B', 9.5, d); doc.text(d, L + i * cw + (cw - w) / 2, doc.y - 10, { font: 'B', size: 9.5, color: i > 4 ? '#B04A7A' : '#5E5675' }); });
  doc.y -= 18;
  const fill = { g: '#DCF2E3', r: '#FBE1E1', n: '#F4F1FA' }, ink = { g: '#1F7A45', r: '#B42A22', n: '#2A2340' };
  const moon = Object.fromEntries(mf.phases.map((p) => [p.day, p.kind]));
  for (let d = 1; d <= mf.ndays; d++) {
    const idx = mf.first + d - 1, col = idx % 7, row = Math.floor(idx / 7);
    const x = L + col * cw + gap / 2, top = doc.y - row * ch, y = top - ch + gap;
    const c = mf.cal[d] || { k: 'n', label: '' };
    doc.rect(x, y, cw - gap, ch - gap, fill[c.k]);
    doc.text(String(d), x + 7, top - 17, { font: 'H', size: 14, color: ink[c.k] });
    if (moon[d]) doc.text(moon[d], x + 7, c.label ? top - 29 : y + 7, { font: 'B', size: 7.5, color: '#6E56CF' });
    if (c.label) {
      const words = c.label.split(' ');
      const lines = words.length > 2 ? [words.slice(0, 2).join(' '), words.slice(2).join(' ')] : [c.label];
      let ly = y + 7 + (lines.length - 1) * 9;
      for (const t of lines) { doc.text(t, x + 7, ly, { font: 'B', size: 8, color: ink[c.k] }); ly -= 9; }
    }
  }
  doc.y -= rows * ch + 14;
  let lx = L;
  for (const [k, t] of [['g', 'удачный день'], ['r', 'будьте внимательнее'], ['n', 'обычный день']]) { doc.rect(lx, doc.y - 2, 12, 12, fill[k]); doc.text(t, lx + 17, doc.y, { size: 9.5, color: '#5E5675' }); lx += 30 + textWidth('R', 9.5, t); }
  doc.text('новолуние, полнолуние', lx, doc.y, { font: 'B', size: 9.5, color: '#6E56CF' });
  doc.y -= 22;
  const b = mf.best, items = [];
  if (b.love.length) items.push(`Любви и свиданий: ${listDays(mf, b.love)}`);
  if (b.work.length) items.push(`Работы и переговоров: ${listDays(mf, b.work)}`);
  if (b.money.length) items.push(`Денег и договоров: ${listDays(mf, b.money)}`);
  if (b.rest.length) items.push(`Отдыха и восстановления: ${listDays(mf, b.rest)}`);
  if (items.length) { doc.paragraph('Лучшие дни для', { font: 'B', size: 10.5, after: 3 }); for (const t of items) doc.bullet(t, { size: 9.5, after: 1 }); }
}

function buildMonthPdf(mf, text, person, cityName, clean, birthLine, opts = {}) {
  const M = MONTHS[mf.month], title = `Подробный гороскоп на ${M} ${mf.year}`;
  const doc = new Doc({ footer: `Lunarius.ru · ${title}${person.name ? ' · ' + person.name : ''}` });
  const H = 841.89, BAND = 150;
  doc.rect(0, H - BAND, 595.28, BAND, '#F3EEFF');
  doc.text('LUNARIUS', doc.m.left, H - 40, { font: 'H', size: 11, color: '#6E56CF' });
  doc.text(opts.ribbon || 'ПОДАРОК К ЛИЧНОМУ ПРОГНОЗУ НА 2027 ГОД', doc.m.left + 80, H - 40, { font: 'B', size: 8.5, color: '#6E56CF' });
  doc.y = H - 72;
  doc.paragraph(title.toUpperCase(), { font: 'H', size: 22, color: '#2A2340', lead: 1.1, after: 6 });
  doc.paragraph([person.name, birthLine].filter(Boolean).join(' · '), { font: 'B', size: 11, color: '#5B44BD', after: 3 });
  if (mf.natal) {
    const n = mf.natal, parts = [`Солнце ${T.SIGN_LOC[SIGN_KEY[n.sun]]}`, `Луна ${T.SIGN_LOC[SIGN_KEY[n.moon]]}`];
    if (n.asc) parts.push(`Асцендент ${T.SIGN_LOC[SIGN_KEY[n.asc]]}`);
    doc.paragraph(parts.join(' · '), { size: 10, color: '#5E5675', after: 0 });
  }
  doc.y = H - BAND - 30;
  doc.paragraph(`Гороскоп составлен по вашей натальной карте и движению планет в ${MPREP[mf.month]} ${mf.year} года: транзиты Солнца, Меркурия, Венеры и Марса к планетам карты, медленные планеты месяца, новолуние и полнолуние${mf.timeKnown ? ' в домах вашего гороскопа' : ''}. Время фаз Луны по Москве.${mf.timeKnown ? '' : ' Время рождения не указано, поэтому в гороскопе нет домов.'}`, { size: 9.5, color: '#5E5675', lead: 1.45, after: 12 });
  calendar(doc, mf);
  doc.newPage();
  const blocks = parseBlocks(text, clean);
  for (const b of blocks) {
    if (b.t === 'h1') doc.heading(b.s, 1);
    else if (b.t === 'h2') doc.heading(b.s, 2);
    else if (b.t === 'li') doc.bullet(b.s);
    else doc.paragraph(b.s);
  }
  const next = MONTHS[(mf.month + 1) % 12];
  doc.paragraph(`Гороскоп на ${next} по вашей карте можно заказать на lunarius.ru.`, { font: 'B', size: 10.5, color: '#5B44BD', after: 4 });
  doc.paragraph('Гороскоп носит развлекательный характер и не заменяет консультацию специалиста. Вопросы: info@lunarius.ru.', { size: 8, color: '#6B6380' });
  return doc.render();
}

// Склеивает текст ИИ (или шаблона) с разделами кода: «Ключевые даты» и «Удачные и сложные дни» перед «Советом месяца»
function assemble(mf, text) {
  const cs = codeSections(mf);
  const i = text.search(/^##\s*Совет месяца/m);
  return i >= 0 ? text.slice(0, i) + cs + '\n' + text.slice(i) : text + '\n' + cs;
}

module.exports = { giftMonth, monthFacts, factsText, prompt, SYSTEM, fallbackText, assemble, buildMonthPdf, MONTHS, MGEN };
