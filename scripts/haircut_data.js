// Считает лунный календарь стрижек: для каждого дня знак Луны и лунный день в 12:00 по Москве,
// фаза, новолуние, полнолуние, затмения. Пишет docs/haircut_data.json.
// Запуск: node scripts/haircut_data.js 2026-12-01 2027-12-31
const A = require('astronomy-engine');
const fs = require('fs');
const path = require('path');

const from = process.argv[2] || '2026-12-01';
const to = process.argv[3] || '2027-12-31';
const MSK = 3; // Москва UTC+3 без перехода
const OBS = new A.Observer(55.7558, 37.6173, 150);
const SIGNS = ['oven', 'telec', 'bliznecy', 'rak', 'lev', 'deva', 'vesy', 'skorpion', 'strelec', 'kozerog', 'vodoley', 'ryby'];

function moonSign(d) {
  const lon = A.EclipticGeoMoon(A.MakeTime(d)).lon; // геоцентрическая, тропическая (дата равноденствия)
  return SIGNS[Math.floor(((lon % 360) + 360) % 360 / 30)];
}
function mskDay(t) { // дата по Москве для момента
  const x = new Date(t.getTime() + MSK * 3600e3);
  return x.toISOString().slice(0, 10);
}

// новолуния, полнолуния за период с запасом
const start = new Date(from + 'T00:00:00Z'); start.setUTCDate(start.getUTCDate() - 40);
const end = new Date(to + 'T23:59:59Z'); end.setUTCDate(end.getUTCDate() + 5);
const news = [], fulls = [];
let q = A.SearchMoonQuarter(start);
while (q.time.date < end) {
  if (q.quarter === 0) news.push(q.time.date);
  if (q.quarter === 2) fulls.push(q.time.date);
  q = A.NextMoonQuarter(q);
}
// затмения
const ecl = new Set();
let le = A.SearchLunarEclipse(start);
while (le.peak.date < end) { ecl.add(mskDay(le.peak.date)); le = A.NextLunarEclipse(le.peak); }
let se = A.SearchGlobalSolarEclipse(start);
while (se.peak.date < end) { ecl.add(mskDay(se.peak.date)); se = A.NextGlobalSolarEclipse(se.peak); }

// восходы Луны в Москве
const rises = [];
let t = new A.AstroTime(start);
for (let i = 0; i < 500; i++) {
  const r = A.SearchRiseSet(A.Body.Moon, OBS, +1, t, 3);
  if (!r || r.date > end) break;
  rises.push(r.date);
  t = r.AddDays(0.1);
}
function lunarDay(d) {
  // 1-й лунный день от новолуния до первого восхода после него, дальше счет по восходам
  const nm = news.filter(x => x <= d).pop();
  let n = 1;
  for (const r of rises) { if (r > nm && r <= d) n++; }
  return n;
}

const newSet = new Set(news.map(mskDay)), fullSet = new Set(fulls.map(mskDay));
const out = [];
for (let d = new Date(from + 'T09:00:00Z'); d <= new Date(to + 'T09:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) {
  const iso = d.toISOString().slice(0, 10);
  const phase = A.MoonPhase(d); // 0 новолуние, 180 полнолуние
  out.push({
    d: iso,
    sign: moonSign(d),
    ld: lunarDay(d),
    wax: phase < 180,
    nm: newSet.has(iso),
    fm: fullSet.has(iso),
    ecl: ecl.has(iso),
  });
}
const file = path.join(__dirname, '..', 'docs', 'haircut_data.json');
fs.writeFileSync(file, JSON.stringify(out));
console.log('days:', out.length, 'new moons:', [...newSet].filter(x => x >= from && x <= to).join(' '), '| eclipses:', [...ecl].filter(x => x >= from && x <= to).join(' '));
