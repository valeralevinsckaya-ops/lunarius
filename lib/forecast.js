'use strict';
// Персональный прогноз на год: транзиты медленных планет к натальной карте,
// дома Юпитера и Сатурна, Марс по месяцам, ретроградные периоды, затмения.
// Результат - структура фактов, по которой ИИ (или запасной шаблон) пишет текст.
const A = require('astronomy-engine');
const { natalChart, norm, eclipticOfDate, houseOf } = require('./chart');
const T = require('./natal-texts');

const BODY = { sun: A.Body.Sun, moon: A.Body.Moon, mercury: A.Body.Mercury, venus: A.Body.Venus, mars: A.Body.Mars, jupiter: A.Body.Jupiter, saturn: A.Body.Saturn, uranus: A.Body.Uranus, neptune: A.Body.Neptune, pluto: A.Body.Pluto };
const SLOW = { jupiter: 2, saturn: 2, uranus: 1.5, neptune: 1.5, pluto: 1.5 }; // орбис
const ASPECTS = [['conjunction', 0], ['opposition', 180], ['square', 90], ['trine', 120], ['sextile', 60]];
const MARS_ASPECTS = [['conjunction', 0], ['opposition', 180], ['square', 90]];
const NATAL_POINTS = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'asc', 'mc'];
const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const NATURE = { conjunction: 'усиление', trine: 'гармония', sextile: 'возможность', square: 'напряжение', opposition: 'противостояние' };

const sep = (a, b) => { let d = Math.abs(norm(a - b)); return d > 180 ? 360 - d : d; };
const dayMs = 86400000;
const fmt = (d) => `${d.getUTCDate()} ${MONTHS_GEN[d.getUTCMonth()]}`;
const iso = (d) => d.toISOString().slice(0, 10);

function natalPoints(chart) {
  const pts = {};
  for (const k of NATAL_POINTS) {
    if (k === 'asc' || k === 'mc') { if (chart[k]) pts[k] = chart[k].lon; }
    else pts[k] = chart.planets[k].lon;
  }
  return pts;
}

// Положения планет на каждый день года (полдень UTC), с запасом в неделю с каждой стороны
function ephemeris(year, keys) {
  const start = Date.UTC(year, 0, 1, 12) - 7 * dayMs, days = 365 + 14 + (year % 4 === 0 ? 1 : 0);
  const rows = [];
  for (let i = 0; i < days; i++) {
    const date = new Date(start + i * dayMs);
    const t = A.MakeTime(date);
    const lon = {};
    for (const k of keys) lon[k] = eclipticOfDate(BODY[k], t);
    rows.push({ date, lon });
  }
  for (let i = 0; i < rows.length; i++) {
    const a = rows[Math.max(0, i - 1)], b = rows[Math.min(rows.length - 1, i + 1)];
    rows[i].retro = {};
    for (const k of keys) { let d = b.lon[k] - a.lon[k]; if (d > 180) d -= 360; if (d < -180) d += 360; rows[i].retro[k] = d < 0; }
  }
  return rows;
}

// Периоды, когда транзитная планета в орбисе аспекта к точке карты
function transitPeriods(rows, tp, orb, pts, aspects, year) {
  const out = [];
  for (const [np, nlon] of Object.entries(pts)) {
    for (const [type, angle] of aspects) {
      let cur = null;
      rows.forEach((r, i) => {
        const diff = Math.abs(sep(r.lon[tp], nlon) - angle);
        const inYear = r.date.getUTCFullYear() === year;
        if (diff <= orb) {
          if (!cur) cur = { tp, np, type, start: r.date, end: r.date, min: diff, exact: [], prev: diff, dir: -1 };
          cur.end = r.date;
          // локальный минимум расстояния - точный аспект
          const nx = rows[i + 1] ? Math.abs(sep(rows[i + 1].lon[tp], nlon) - angle) : Infinity;
          if (diff <= cur.prev && diff <= nx && diff < Math.min(orb, 0.6) && inYear) cur.exact.push(r.date);
          cur.prev = diff; cur.min = Math.min(cur.min, diff);
        } else if (cur) { out.push(cur); cur = null; }
      });
      if (cur) out.push(cur);
    }
  }
  return out
    .filter((p) => p.end.getUTCFullYear() >= year && p.start.getUTCFullYear() <= year)
    .map((p) => ({
      tp: p.tp, np: p.np, type: p.type,
      start: p.start.getUTCFullYear() < year ? new Date(Date.UTC(year, 0, 1)) : p.start,
      end: p.end.getUTCFullYear() > year ? new Date(Date.UTC(year, 11, 31)) : p.end,
      exact: p.exact, startsBefore: p.start.getUTCFullYear() < year, endsAfter: p.end.getUTCFullYear() > year,
    }));
}

function retroPeriods(rows, k, year) {
  const out = [];
  let cur = null;
  for (const r of rows) {
    if (r.retro[k]) { if (!cur) cur = { planet: k, start: r.date, end: r.date }; cur.end = r.date; }
    else if (cur) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  return out.filter((p) => p.end.getUTCFullYear() >= year && p.start.getUTCFullYear() <= year);
}
function retroText(r, year) {
  const a = r.start.getUTCFullYear() < year ? 'с начала года' : `с ${fmt(r.start)}`;
  const b = r.end.getUTCFullYear() > year ? 'до конца года' : `по ${fmt(r.end)}`;
  return `${PR[r.planet]} ретроградный ${a} ${b}`;
}

function eclipses(year, chart, pts) {
  const out = [];
  const from = A.MakeTime(new Date(Date.UTC(year, 0, 1)));
  let le = A.SearchLunarEclipse(from);
  while (le.peak.date.getUTCFullYear() === year) {
    if (le.kind !== 'penumbral') out.push({ kind: 'lunar', sub: le.kind, date: le.peak.date, lon: eclipticOfDate(A.Body.Moon, le.peak) });
    le = A.NextLunarEclipse(le.peak);
  }
  let se = A.SearchGlobalSolarEclipse(from);
  while (se.peak.date.getUTCFullYear() === year) {
    out.push({ kind: 'solar', sub: se.kind, date: se.peak.date, lon: eclipticOfDate(A.Body.Sun, se.peak) });
    se = A.NextGlobalSolarEclipse(se.peak);
  }
  out.sort((a, b) => a.date - b.date);
  return out.map((e) => {
    const touches = [];
    for (const [np, nlon] of Object.entries(pts)) {
      for (const [type, angle] of [['conjunction', 0], ['opposition', 180]]) if (Math.abs(sep(e.lon, nlon) - angle) <= 3) touches.push({ np, type });
    }
    return { ...e, sign: T.SIGN_RU[require('./chart').SIGNS[Math.floor(norm(e.lon) / 30)]], house: chart.houses ? houseOf(e.lon, chart.houses) : null, touches };
  });
}

function houseTimeline(rows, k, cusps, year) {
  const out = [];
  let cur = null;
  for (const r of rows) {
    if (r.date.getUTCFullYear() !== year) continue;
    const h = houseOf(r.lon[k], cusps);
    if (!cur || cur.house !== h) { cur = { planet: k, house: h, start: r.date, end: r.date }; out.push(cur); }
    cur.end = r.date;
  }
  return out;
}

const PR = T.PLANET_RU;
const NP_GEN = { sun: 'натальному Солнцу', moon: 'натальной Луне', mercury: 'натальному Меркурию', venus: 'натальной Венере', mars: 'натальному Марсу', jupiter: 'натальному Юпитеру', saturn: 'натальному Сатурну', asc: 'Асценденту', mc: 'Середине неба' };

function describeTransit(p) {
  const when = `${p.startsBefore ? 'с начала года' : 'с ' + fmt(p.start)} ${p.endsAfter ? 'до конца года' : 'по ' + fmt(p.end)}`;
  const exact = p.exact.length ? `, точный аспект ${p.exact.map(fmt).join(' и ')}` : '';
  return `${PR[p.tp]}: ${T.ASPECT_RU[p.type]} к ${NP_GEN[p.np]} (${NATURE[p.type]}), ${when}${exact}`;
}

// Главная функция. person: {name, date, time, lat, lon, tz}
function yearForecast(person, year = 2027) {
  const chart = natalChart(person);
  const pts = natalPoints(chart);
  const rows = ephemeris(year, ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto']);

  const slow = [];
  for (const [tp, orb] of Object.entries(SLOW)) slow.push(...transitPeriods(rows, tp, orb, pts, ASPECTS, year));
  // не повторяем аспект планеты к самой себе для дальних (поколенческие) и сортируем по силе
  const weightP = { jupiter: 2, saturn: 3, uranus: 2.5, neptune: 2, pluto: 2.5 };
  const weightN = { sun: 3, moon: 3, asc: 2.5, mc: 2.5, venus: 2, mars: 2, mercury: 1.5, jupiter: 1, saturn: 1.5 };
  const weightA = { conjunction: 3, opposition: 2.5, square: 2.5, trine: 2, sextile: 1 };
  slow.forEach((p) => { p.weight = weightP[p.tp] * weightN[p.np] * weightA[p.type] * (p.exact.length ? 1.3 : 1); });
  slow.sort((a, b) => b.weight - a.weight);

  const mars = transitPeriods(rows, 'mars', 1.5, { sun: pts.sun, moon: pts.moon, venus: pts.venus, ...(pts.asc != null ? { asc: pts.asc } : {}) }, MARS_ASPECTS, year);
  const retro = ['mercury', 'venus', 'mars', 'jupiter', 'saturn'].flatMap((k) => retroPeriods(rows, k, year));
  const ecl = eclipses(year, chart, pts);
  const houses = chart.houses ? { jupiter: houseTimeline(rows, 'jupiter', chart.houses, year), saturn: houseTimeline(rows, 'saturn', chart.houses, year) } : null;

  // по месяцам
  const months = MONTHS.map((name, m) => {
    const a = Date.UTC(year, m, 1), b = Date.UTC(year, m + 1, 0);
    const within = (p) => p.start.getTime() <= b && p.end.getTime() >= a;
    // медленный транзит показываем в месяце, если он идет в нем хотя бы 5 дней или точный аспект в этом месяце
    const slowIn = (p) => within(p) && ((Math.min(p.end.getTime(), b) - Math.max(p.start.getTime(), a)) / dayMs >= 4 || p.exact.some((d) => d.getUTCMonth() === m && d.getUTCFullYear() === year));
    return {
      month: name,
      slow: slow.filter(slowIn).slice(0, 6).map(describeTransit),
      mars: mars.filter(within).map(describeTransit),
      retro: retro.filter(within).map((r) => retroText(r, year)),
      eclipses: ecl.filter((e) => e.date.getUTCMonth() === m).map((e) => eclipseText(e)),
    };
  });

  const sign = (k) => (chart.planets[k] ? T.SIGN_RU[chart.planets[k].sign] : null);
  return {
    year,
    person: { name: person.name || '', date: person.date, time: person.time, timeKnown: chart.timeKnown },
    natal: {
      sun: sign('sun'), moon: sign('moon'), mercury: sign('mercury'), venus: sign('venus'), mars: sign('mars'),
      asc: chart.asc ? T.SIGN_RU[chart.asc.sign] : null, mc: chart.mc ? T.SIGN_RU[chart.mc.sign] : null,
    },
    main: slow.slice(0, 10).map(describeTransit),
    slowRaw: slow,
    houses: houses ? {
      jupiter: houses.jupiter.map((h) => `Юпитер в ${h.house} доме, сфере ${T.HOUSE_THEME[h.house - 1] || ''}, с ${fmt(h.start)} по ${fmt(h.end)}`),
      saturn: houses.saturn.map((h) => `Сатурн в ${h.house} доме, сфере ${T.HOUSE_THEME[h.house - 1] || ''}, с ${fmt(h.start)} по ${fmt(h.end)}`),
    } : null,
    retro: retro.map((r) => retroText(r, year)),
    eclipses: ecl.map(eclipseText),
    months,
    chart: {
      planets: Object.entries(chart.planets).map(([k, v]) => ({ key: k, sign: v.sign, deg: Math.floor(v.degree), house: v.house || null, retro: v.retro })),
      asc: chart.asc ? { sign: chart.asc.sign, deg: Math.floor(chart.asc.degree) } : null,
      mc: chart.mc ? { sign: chart.mc.sign, deg: Math.floor(chart.mc.degree) } : null,
    },
    calendar: slow.map((p) => ({ start: p.start, text: describeTransit(p) })).sort((a, b) => a.start - b.start).map((x) => x.text),
    marsRaw: mars,
    retroRaw: retro,
  };
}

function eclipseText(e) {
  const kind = e.kind === 'solar' ? 'Солнечное затмение' : 'Лунное затмение';
  const where = `в знаке ${e.sign}${e.house ? `, в вашем ${e.house} доме, сфере ${T.HOUSE_THEME[e.house - 1] || ''}` : ''}`;
  const touch = e.touches.length ? `, затрагивает ${e.touches.map((t) => PR[t.np]).join(', ')}` : '';
  return `${kind} ${fmt(e.date)} ${where}${touch}`;
}

module.exports = { yearForecast, MONTHS, MONTHS_GEN, fmt, iso };
