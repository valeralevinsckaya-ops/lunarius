'use strict';
// Соляр: карта момента, когда Солнце возвращается в свою натальную точку (день рождения).
// Планеты в этот момент одинаковы для всей Земли, а Асцендент и дома зависят от места.
// Поэтому место, где человек встречает день рождения, меняет акценты года (релокация соляра).
const A = require('astronomy-engine');
const { DateTime } = require('luxon');
const { natalChart, eclipticOfDate, norm, houseOf } = require('./chart');
const { angles, placidus } = require('./chart');
const T = require('./natal-texts');
const CITIES = require('../data/cities.json');

// города, куда реально поехать на день рождения: Россия, ближнее зарубежье, популярные курорты
const PLACES = [20, 1844, 1277, 430, 330, 292, 944, 972, 2048, 4643, 647,
  265, 528, 3318, 483, 179, 218, 220, 315, 646,
  7, 390, 1657, 10876, 102, 252, 2974, 11016, 26, 7554, 1397, 1763, 730,
  68, 7157, 5358, 862, 5996, 903, 1014, 9, 541, 62, 346, 3955, 812,
  3, 0, 24, 22, 412, 181, 201, 277, 875, 1156, 473, 577, 834, 198, 16274, 16, 50, 136];

const BODIES = { sun: A.Body.Sun, moon: A.Body.Moon, mercury: A.Body.Mercury, venus: A.Body.Venus, mars: A.Body.Mars, jupiter: A.Body.Jupiter, saturn: A.Body.Saturn, uranus: A.Body.Uranus, neptune: A.Body.Neptune, pluto: A.Body.Pluto };
const sep = (a, b) => { const d = Math.abs(norm(a - b)); return d > 180 ? 360 - d : d; };

// момент возвращения Солнца в году year
function returnMoment(sunLon, birthDate, year) {
  const [, mm, dd] = birthDate.split('-').map(Number);
  let a = Date.UTC(year, mm - 1, dd) - 3 * 86400000, b = a + 6 * 86400000;
  const diff = (ms) => { const d = norm(A.SunPosition(A.MakeTime(new Date(ms))).elon - sunLon); return d > 180 ? d - 360 : d; };
  for (let i = 0; i < 60; i++) { const c = (a + b) / 2; if (diff(c) < 0) a = c; else b = c; }
  return new Date((a + b) / 2);
}

// оценка соляра в месте: дом Солнца года, благоприятные планеты у углов, вредители в трудных домах
const SUN_H = { 10: 6, 11: 5, 1: 4, 5: 4, 9: 4, 7: 3, 2: 3, 3: 1, 4: 1, 6: -3, 8: -3, 12: -6 };
const JUP_H = { 1: 4, 10: 4, 11: 3, 5: 3, 2: 3, 9: 2, 7: 2, 4: 1, 12: -2, 8: -1, 6: -1 };
const VEN_H = { 1: 3, 10: 2, 5: 3, 7: 2, 11: 2, 2: 2, 12: -1 };
const BAD = ['mars', 'saturn', 'uranus', 'pluto'];
const BAD_H = { 1: -3, 12: -2, 8: -2, 10: -2, 7: -1, 6: -1 };

function evaluate(planets, time, lat, lon) {
  const ang = angles(time, lat, lon);
  const cusps = placidus(ang, lat);
  const h = {};
  for (const k of Object.keys(planets)) h[k] = houseOf(planets[k], cusps);
  let score = (SUN_H[h.sun] || 0) + (JUP_H[h.jupiter] || 0) + (VEN_H[h.venus] || 0) + (h.moon === 12 ? -2 : 0);
  const near = [];
  for (const k of BAD) {
    score += BAD_H[h[k]] || 0;
    if (sep(planets[k], ang.asc) < 6 || sep(planets[k], ang.mc) < 5) { score -= 3; near.push(k); }
  }
  for (const k of ['jupiter', 'venus']) if (sep(planets[k], ang.asc) < 6 || sep(planets[k], ang.mc) < 5) score += 3;
  return { score, h, asc: ang.asc, mc: ang.mc, near };
}

const SUN_TEXT = {
  1: 'Солнце года в 1 доме ставит вас в центр событий: вы меняете образ и сами начинаете важные дела',
  2: 'Солнце года во 2 доме делает главными деньги, доходы и уверенность в себе',
  3: 'Солнце года в 3 доме приносит учебу, переговоры, поездки и новые знакомства',
  4: 'Солнце года в 4 доме делает главными дом и семью, подходит для ремонта или переезда',
  5: 'Солнце года в 5 доме приносит любовь, творчество, радость от детей и удовольствий',
  6: 'Солнце года в 6 доме нагружает рабочей рутиной и требует заботы о здоровье',
  7: 'Солнце года в 7 доме выводит вперед партнерство, брак и важные договоры',
  8: 'Солнце года в 8 доме приносит кризисы и перемены, вопросы общих денег и кредитов',
  9: 'Солнце года в 9 доме зовет в путешествия, учебу и расширяет взгляды',
  10: 'Солнце года в 10 доме дает год карьеры, повышения и признания',
  11: 'Солнце года в 11 доме приносит друзей, команды, сообщества и исполнение планов',
  12: 'Солнце года в 12 доме дает год уединения и усталости, когда результаты приходят медленно',
};
const PN = { jupiter: 'Юпитер', venus: 'Венера', mars: 'Марс', saturn: 'Сатурн', uranus: 'Уран', pluto: 'Плутон' };

function reasons(e) {
  const r = [SUN_TEXT[e.h.sun]];
  if (JUP_H[e.h.jupiter] >= 3) r.push(`Юпитер в ${e.h.jupiter} доме приносит удачу в сфере ${T.HOUSE_THEME[e.h.jupiter - 1]}`);
  if (VEN_H[e.h.venus] >= 2) r.push(`Венера в ${e.h.venus} доме помогает в сфере ${T.HOUSE_THEME[e.h.venus - 1]}`);
  return r;
}
function warnings(e) {
  const w = [];
  if (e.h.sun === 12 || e.h.sun === 8 || e.h.sun === 6) w.push(SUN_TEXT[e.h.sun]);
  for (const k of e.near) w.push(`${PN[k]} стоит на углу карты и делает год напряженнее`);
  for (const k of ['saturn', 'mars']) if ((e.h[k] === 1 || e.h[k] === 12) && !e.near.includes(k)) w.push(`${PN[k]} в ${e.h[k]} доме добавляет нагрузки и препятствий`);
  return w;
}

function cityName(c) { return c.c === 'Россия' ? c.n : `${c.n}, ${c.c}`; }
function localTime(date, tz) {
  const d = DateTime.fromJSDate(date, { zone: tz });
  return d.setLocale('ru').toFormat('d MMMM, HH:mm');
}

// person: {date, time, lat, lon, tz}, homeName -> null, если время рождения неизвестно
function solarReturn(person, year, homeName) {
  const chart = natalChart(person);
  if (!chart.timeKnown) return null;
  const t = returnMoment(chart.planets.sun.lon, person.date, year);
  const time = A.MakeTime(t);
  const planets = {};
  for (const [k, b] of Object.entries(BODIES)) planets[k] = eclipticOfDate(b, time);
  const home = evaluate(planets, time, person.lat, person.lon);
  const list = PLACES.map((i) => CITIES[i]).filter(Boolean)
    .filter((c) => Math.abs(c.la - person.lat) > 0.3 || Math.abs(c.lo - person.lon) > 0.3)
    .map((c) => { const e = evaluate(planets, time, c.la, c.lo); return { c, e, rank: e.score - warnings(e).length * 1.5 }; })
    .sort((a, b) => b.rank - a.rank);
  // лучшие места с разными акцентами: не больше двух с одинаковым домом Солнца
  const best = [], seen = {}, texts = new Set([reasons(home).join('|')]);
  for (const x of list) {
    if (x.e.score <= home.score || x.rank <= 0) continue;
    const key = reasons(x.e).join('|');
    if (texts.has(key)) continue; // тот же смысл, что дома или у уже выбранного города
    texts.add(key);
    if ((seen[x.e.h.sun] || 0) >= 2) continue;
    seen[x.e.h.sun] = (seen[x.e.h.sun] || 0) + 1;
    best.push(x);
    if (best.length >= 5) break;
  }
  const worst = list.filter((x) => x.e.score < 0 && warnings(x.e).length).slice(-3).reverse();
  return {
    moment: t, homeName,
    homeTime: localTime(t, person.tz),
    home: { e: home, reasons: reasons(home), warnings: warnings(home) },
    best: best.map((x) => ({ name: cityName(x.c), time: localTime(t, x.c.tz), score: x.e.score, reasons: reasons(x.e), warnings: warnings(x.e) })),
    worst: worst.map((x) => ({ name: cityName(x.c), warnings: warnings(x.e) })),
    homeScore: home.score,
  };
}

module.exports = { solarReturn, returnMoment };
