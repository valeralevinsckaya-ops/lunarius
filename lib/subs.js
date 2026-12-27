'use strict';
// Подписчики гороскопа на месяц (подписка 290 ₽ и 12 месяцев за 1 990 ₽).
// Хранение: один JSON-файл в S3-совместимом хранилище (Timeweb S3): S3_ENDPOINT, S3_BUCKET,
// S3_KEY, S3_SECRET, S3_REGION (по умолчанию ru-1). Без хранилища подписчики живут только в памяти
// до перезапуска сервера: для боевой работы хранилище обязательно.
// Рассылка: с 25 числа по Москве каждому активному подписчику уходит гороскоп на следующий месяц.
const crypto = require('crypto');
const https = require('https');
const env = (k) => process.env[k] || '';
const MSK = 3 * 3600000;
let mem = null; // { list: [...] }

// ---------- S3 (подпись AWS Signature V4)
const hmac = (k, s) => crypto.createHmac('sha256', k).update(s, 'utf8').digest();
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
function s3(method, key, body = '') {
  const host = env('S3_ENDPOINT').replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const region = env('S3_REGION') || 'ru-1';
  const path = `/${env('S3_BUCKET')}/${key}`;
  const now = new Date(), amz = now.toISOString().replace(/[:-]|\.\d{3}/g, ''), day = amz.slice(0, 8);
  const payload = sha(body);
  const headers = { host, 'x-amz-content-sha256': payload, 'x-amz-date': amz };
  if (method === 'PUT') headers['content-type'] = 'application/json';
  const names = Object.keys(headers).sort();
  const canon = [method, path, '', ...names.map((n) => `${n}:${headers[n]}`), '', names.join(';'), payload].join('\n');
  const scope = `${day}/${region}/s3/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', amz, scope, sha(canon)].join('\n');
  const kSign = hmac(hmac(hmac(hmac('AWS4' + env('S3_SECRET'), day), region), 's3'), 'aws4_request');
  headers.Authorization = `AWS4-HMAC-SHA256 Credential=${env('S3_KEY')}/${scope}, SignedHeaders=${names.join(';')}, Signature=${crypto.createHmac('sha256', kSign).update(toSign).digest('hex')}`;
  if (body) headers['content-length'] = Buffer.byteLength(body);
  return new Promise((resolve, reject) => {
    const req = https.request({ host, path, method, headers, timeout: 20000 }, (res) => {
      let d = ''; res.setEncoding('utf8'); res.on('data', (c) => { d += c; });
      res.on('end', () => resolve({ status: res.statusCode, body: d }));
    });
    req.on('timeout', () => req.destroy(new Error('S3: таймаут')));
    req.on('error', reject);
    req.end(body || undefined);
  });
}
const hasS3 = () => Boolean(env('S3_ENDPOINT') && env('S3_BUCKET') && env('S3_KEY') && env('S3_SECRET'));
async function load() {
  if (mem) return mem;
  if (!hasS3()) { mem = { list: [] }; return mem; }
  const r = await s3('GET', 'subs.json');
  if (r.status === 404) mem = { list: [] };
  else if (r.status === 200) mem = JSON.parse(r.body || '{"list":[]}');
  else throw new Error(`S3 ${r.status}: ${r.body.slice(0, 120)}`);
  return mem;
}
async function save() {
  if (!hasS3()) return;
  const r = await s3('PUT', 'subs.json', JSON.stringify(mem));
  if (r.status >= 300) throw new Error(`S3 запись ${r.status}: ${r.body.slice(0, 120)}`);
}

// месяц как число: год*12+месяц
const ym = (y, m) => y * 12 + m;
// регистрация после оплаты; первый месяц уже отправлен
async function register({ inv, plan, email, name, date, time, city, year, month }) {
  const db = await load();
  if (db.list.some((x) => x.inv === inv)) return;
  const first = ym(year, month);
  db.list.push({ inv, plan, email, name, date, time, city, start: first, paidUntil: plan === 'year12' ? first + 11 : first, lastSent: first, active: true, at: new Date().toISOString() });
  await save();
}
// продление подписки (уведомление Robokassa о списании): по почте подписчика
async function extend(email) {
  const db = await load();
  const s = db.list.filter((x) => x.plan === 'sub' && x.email === email).pop();
  if (!s) return false;
  s.paidUntil = Math.max(s.paidUntil, s.lastSent) + 1; s.active = true;
  await save();
  return true;
}
async function cancel(email) {
  const db = await load();
  let n = 0; for (const s of db.list) if (s.email === email && s.plan === 'sub' && s.active) { s.active = false; n++; }
  await save();
  return n;
}
// рассылка: вызывается по таймеру; send(sub, year, month) отправляет письмо
async function runMonthly(send, now = new Date()) {
  const t = new Date(now.getTime() + MSK);
  if (t.getUTCDate() < 25) return { skipped: 'рано' };
  const target = ym(t.getUTCFullYear(), t.getUTCMonth()) + 1;
  const db = await load();
  let sent = 0;
  for (const s of db.list) {
    if (!s.active && s.plan === 'sub') continue;
    if (s.paidUntil < target || s.lastSent >= target) continue;
    try { await send(s, Math.floor(target / 12), target % 12); s.lastSent = target; sent++; await save(); } catch (e) { console.log('Подписка: не отправлено', s.inv, e.message || e); }
  }
  return { sent };
}
const stats = async () => { const db = await load(); return { storage: hasS3() ? 's3' : 'memory', total: db.list.length, active: db.list.filter((x) => x.active).length }; };

module.exports = { register, extend, cancel, runMonthly, stats, hasS3, s3 };
