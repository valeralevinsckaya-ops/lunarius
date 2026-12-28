// Окна восхода знаков на 15-е число каждого месяца: местное время, когда Асцендент стоит в знаке.
// Запуск: node scripts/asc_rise_windows.js  ->  docs/asc_rise_windows.json
const A = require('astronomy-engine');
const { angles } = require('../lib/chart.js');
const CITIES = [['Москва', 55.75, 37.62, 3], ['Санкт-Петербург', 59.94, 30.31, 3], ['Новосибирск', 55.03, 82.92, 7]];
const YEAR = 2027, out = {};
const hm = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
for (const [name, lat, lon, tz] of CITIES) {
  out[name] = [];
  for (let mo = 0; mo < 12; mo++) {
    const sign = [];
    for (let m = 0; m < 1440; m++) {
      const t = A.MakeTime(new Date(Date.UTC(YEAR, mo, 15, 0, m) - tz * 3600e3));
      sign.push(Math.floor(angles(t, lat, lon).asc / 30));
    }
    const row = [];
    for (let s = 0; s < 12; s++) {
      let start = -1;
      for (let m = 0; m < 1440; m++) if (sign[m] === s && sign[(m + 1439) % 1440] !== s) start = m;
      let len = 0; while (sign[(start + len) % 1440] === s && len < 1440) len++;
      row.push([hm(start), hm(start + len), len]);
    }
    out[name].push(row);
  }
}
require('fs').writeFileSync(__dirname + '/../docs/asc_rise_windows.json', JSON.stringify(out));
console.log('Москва, март, Овен:', out['Москва'][2][0], '| июнь, Рак:', out['Москва'][5][3], '| янв, Весы:', out['Москва'][0][6], '| СПб янв Рак', out['Санкт-Петербург'][0][3]);
