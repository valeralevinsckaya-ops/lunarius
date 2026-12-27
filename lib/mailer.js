'use strict';
// Отправка письма с вложением через SMTP (по умолчанию почта Timeweb, порт 465, TLS) без внешних зависимостей.
// Настройки: SMTP_HOST, SMTP_PORT, SMTP_USER (адрес отправителя), SMTP_PASS.
const tls = require('tls');
const net = require('net');
const crypto = require('crypto');

const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
const wrap76 = (s) => s.replace(/.{1,76}/g, '$&\r\n').trimEnd();
const encWord = (s) => `=?UTF-8?B?${b64(s)}?=`;

// построчное чтение ответов SMTP поверх готового сокета
function wrap(sock) {
  sock.setEncoding('utf8');
  let buf = '';
  const waiters = [];
  // ответ закончен, когда есть строка вида "250 ..." (пробел после кода) и перевод строки
  const flush = () => {
    if (!waiters.length) return;
    const lines = buf.split('\r\n');
    const idx = lines.slice(0, -1).findIndex((l) => /^\d{3} /.test(l));
    if (idx === -1) return;
    const text = lines.slice(0, idx + 1).join('\r\n');
    buf = lines.slice(idx + 1).join('\r\n');
    waiters.shift().resolve(text);
  };
  const onData = (d) => { buf += d; flush(); };
  const onErr = (e) => { while (waiters.length) waiters.shift().reject(e); };
  sock.on('data', onData);
  sock.on('error', onErr);
  sock.setTimeout(60_000, () => sock.destroy(new Error('SMTP: таймаут ответа')));
  const read = () => new Promise((res, rej) => { waiters.push({ resolve: res, reject: rej }); flush(); });
  return {
    read,
    async cmd(line, expect) {
      const p = read();
      sock.write(line + '\r\n');
      const r = await p;
      const code = Number(r.trim().split('\r\n').pop().slice(0, 3));
      if (expect && !expect.includes(code)) throw new Error(`SMTP: на «${line.startsWith('AUTH') || /^[A-Za-z0-9+/=]+$/.test(line) ? '***' : line.slice(0, 40)}» ответ ${r.trim().slice(0, 200)}`);
      return r;
    },
    detach() { sock.removeListener('data', onData); sock.removeListener('error', onErr); sock.setTimeout(0); },
    end() { sock.end(); },
  };
}

// подключение: 465 сразу TLS, остальные порты через STARTTLS; таймаут соединения 15 с
function connect(host, port) {
  return new Promise((resolve, reject) => {
    const opts = { host, port, servername: host };
    const sock = port === 465 ? tls.connect(opts) : net.connect(opts);
    const t = setTimeout(() => { sock.destroy(); reject(new Error(`SMTP: нет соединения с ${host}:${port}`)); }, 15_000);
    sock.once(port === 465 ? 'secureConnect' : 'connect', () => { clearTimeout(t); resolve(sock); });
    sock.once('error', (e) => { clearTimeout(t); reject(e); });
  });
}

async function openSession(host, port) {
  let sock = await connect(host, port);
  let s = wrap(sock);
  const greet = await s.read();
  if (!greet.startsWith('220')) throw new Error('SMTP: нет приветствия ' + greet.slice(0, 100));
  const ehlo = await s.cmd('EHLO lunarius.ru', [250]);
  if (port !== 465) {
    if (!/STARTTLS/i.test(ehlo)) throw new Error('SMTP: сервер не предлагает STARTTLS');
    await s.cmd('STARTTLS', [220]);
    s.detach();
    sock = await new Promise((res, rej) => {
      const t = tls.connect({ socket: sock, servername: host }, () => res(t));
      t.once('error', rej);
    });
    s = wrap(sock);
    await s.cmd('EHLO lunarius.ru', [250]);
  }
  return s;
}

// проверка доступности портов почтового сервера (без входа)
async function probe() {
  const host = process.env.SMTP_HOST || 'smtp.timeweb.ru';
  const out = {};
  await Promise.all([465, 587, 2525, 25].map(async (port) => {
    const t0 = Date.now();
    try { const sock = await connect(host, port); sock.destroy(); out[port] = `ok ${Date.now() - t0} мс`; } catch (e) { out[port] = String(e.message || e).slice(0, 80); }
  }));
  return out;
}

// Отправка через HTTP API Unisender Go (Timeweb App Platform закрывает исходящие SMTP-порты).
// Настройки: UNISENDER_KEY, UNISENDER_HOST (по умолчанию goapi.unisender.ru; бывают go1/go2.unisender.ru).
function sendUnisender({ to, bcc = [], subject, text, html, attachments = [] }) {
  const https = require('https');
  const body = JSON.stringify({
    message: {
      recipients: [to, ...bcc].map((email) => ({ email })),
      subject,
      from_email: process.env.SMTP_USER || 'info@lunarius.ru',
      from_name: 'Lunarius',
      body: html ? { html, plaintext: text } : { plaintext: text },
      attachments: attachments.map((a) => ({ type: a.type, name: a.name, content: a.data.toString('base64') })),
      track_links: 0,
      track_read: 0,
    },
  });
  const host = process.env.UNISENDER_HOST || 'goapi.unisender.ru';
  return new Promise((resolve, reject) => {
    const req = https.request({
      host, path: '/ru/transactional/api/v1/email/send.json', method: 'POST', timeout: 30_000,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-API-KEY': process.env.UNISENDER_KEY, 'Content-Length': Buffer.byteLength(body) },
    }, (res) => {
      let d = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { d += c; });
      res.on('end', () => {
        let j = {};
        try { j = JSON.parse(d); } catch {}
        if (res.statusCode === 200 && j.status === 'success') {
          const failed = j.failed_emails && Object.keys(j.failed_emails).length ? ' (не приняты: ' + JSON.stringify(j.failed_emails) + ')' : '';
          if (!(j.emails || []).includes(to)) return reject(new Error('Unisender: адрес не принят' + failed));
          return resolve('unisender ' + j.job_id + failed);
        }
        reject(new Error(`Unisender ${res.statusCode}: ${(j.message || d).toString().slice(0, 300)}`));
      });
    });
    req.on('timeout', () => req.destroy(new Error('Unisender: таймаут')));
    req.on('error', reject);
    req.end(body);
  });
}

// Базовый транзакционный API Unisender (метод sendEmail). Настройки: UNISENDER_KEY, UNISENDER_LIST (код списка).
// Письмо целиком до 1 МБ, вложения передаются как есть (не base64), имя файла латиницей.
async function sendUnisenderBasic({ to, bcc = [], subject, text, html, attachments = [] }) {
  const https = require('https');
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const bodyHtml = html || '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5">' + esc(text).replace(/\n/g, '<br>') + '</div>';
  const one = (email) => new Promise((resolve, reject) => {
    const b = '----lun' + crypto.randomBytes(12).toString('hex');
    const parts = [];
    const field = (name, value) => parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`, 'utf8'));
    field('api_key', process.env.UNISENDER_KEY);
    field('email', email);
    field('sender_name', 'Lunarius');
    field('sender_email', process.env.SMTP_USER || 'info@lunarius.ru');
    field('subject', subject);
    field('body', bodyHtml);
    field('list_id', process.env.UNISENDER_LIST);
    field('lang', 'ru');
    field('error_checking', '1');
    field('track_read', '0');
    field('track_links', '0');
    for (const a of attachments) {
      const fname = a.latinName || a.name.replace(/[^A-Za-z0-9._-]/g, '') || 'file.pdf';
      // Unisender ждет вложение обычным полем attachments[имя]=содержимое; с filename= PHP кладет его в $_FILES, и файл теряется
      parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="attachments[${fname}]"\r\n\r\n`, 'utf8'), a.data, Buffer.from('\r\n'));
    }
    parts.push(Buffer.from(`--${b}--\r\n`));
    const body = Buffer.concat(parts);
    const req = https.request({
      host: process.env.UNISENDER_HOST || 'api.unisender.com', path: '/ru/api/sendEmail?format=json', method: 'POST', timeout: 30_000,
      headers: { 'Content-Type': 'multipart/form-data; boundary=' + b, 'Content-Length': body.length },
    }, (res) => {
      let d = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { d += c; });
      res.on('end', () => {
        let j = {};
        try { j = JSON.parse(d); } catch {}
        if (j.error) return reject(new Error('Unisender: ' + j.error + (j.code ? ' (' + j.code + ')' : '')));
        const r = Array.isArray(j.result) ? j.result[0] : j.result;
        if (!r) return reject(new Error('Unisender ' + res.statusCode + ': ' + d.slice(0, 300)));
        if (r.errors && r.errors.length) return reject(new Error('Unisender: ' + r.errors.map((e) => e.code + ' ' + e.message).join('; ')));
        resolve('unisender ' + (r.id || r.email_id));
      });
    });
    req.on('timeout', () => req.destroy(new Error('Unisender: таймаут')));
    req.on('error', reject);
    req.end(body);
  });
  const res = await one(to);
  for (const c of bcc) if (c !== to) await one(c).catch(() => {});
  return res;
}

async function sendMail(opts) {
  if (process.env.UNISENDER_KEY && process.env.UNISENDER_LIST) return sendUnisenderBasic(opts);
  if (process.env.UNISENDER_KEY) return sendUnisender(opts);
  return sendSmtp(opts);
}

async function sendSmtp({ to, bcc = [], subject, text, html, attachments = [] }) {
  const host = process.env.SMTP_HOST || 'smtp.timeweb.ru';
  const ports = String(process.env.SMTP_PORT || '465,2525,587').split(',').map((x) => Number(x.trim())).filter(Boolean);
  const user = process.env.SMTP_USER || 'info@lunarius.ru';
  const pass = process.env.SMTP_PASS;
  if (!pass) throw new Error('SMTP_PASS не задан');
  const from = user;
  const boundary = 'lun' + crypto.randomBytes(12).toString('hex');
  const alt = 'alt' + crypto.randomBytes(12).toString('hex');
  const headers = [
    `From: ${encWord('Lunarius')} <${from}>`,
    `To: <${to}>`,
    `Subject: ${encWord(subject)}`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${crypto.randomUUID()}@lunarius.ru>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
  ];
  const parts = [
    `--${boundary}\r\nContent-Type: multipart/alternative; boundary="${alt}"\r\n\r\n` +
    `--${alt}\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap76(b64(text))}\r\n` +
    (html ? `--${alt}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap76(b64(html))}\r\n` : '') +
    `--${alt}--`,
    ...attachments.map((a) => `--${boundary}\r\nContent-Type: ${a.type}; name="${encWord(a.name)}"\r\nContent-Disposition: attachment; filename="${encWord(a.name)}"\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap76(a.data.toString('base64'))}`),
  ];
  const message = headers.join('\r\n') + '\r\n\r\n' + parts.join('\r\n') + `\r\n--${boundary}--`;

  let s, lastErr;
  for (const port of ports) {
    try { s = await openSession(host, port); break; } catch (e) { lastErr = e; }
  }
  if (!s) throw lastErr;
  try {
    await s.cmd('AUTH LOGIN', [334]);
    await s.cmd(b64(user), [334]);
    await s.cmd(b64(pass), [235]);
    await s.cmd(`MAIL FROM:<${from}>`, [250]);
    for (const r of [to, ...bcc]) await s.cmd(`RCPT TO:<${r}>`, [250, 251]);
    await s.cmd('DATA', [354]);
    await s.cmd(message.replace(/\r\n\./g, '\r\n..') + '\r\n.', [250]);
    await s.cmd('QUIT').catch(() => {});
  } finally { s.end(); }
}

// Подписка на маркетинговую рассылку (только при отдельном согласии): метод subscribe Unisender.
// double_optin=3: согласие уже получено на сайте, письмо-подтверждение не отправляется.
// fields: дополнительные поля контакта (для писем цепочек); overwrite: 0 не трогает заполненные поля,
// 2 заменяет переданные поля и добавляет метки.
function subscribe({ email, name, listId, tags = '', fields = null, overwrite = 0 }) {
  const https = require('https');
  const form = new URLSearchParams({ api_key: process.env.UNISENDER_KEY, list_ids: String(listId), 'fields[email]': email, double_optin: '3', overwrite: String(overwrite) });
  if (name) form.set('fields[Name]', name);
  if (tags) form.set('tags', tags);
  if (fields) for (const [k, v] of Object.entries(fields)) form.set(`fields[${k}]`, String(v));
  const body = form.toString();
  return new Promise((resolve, reject) => {
    const req = https.request({
      host: process.env.UNISENDER_HOST || 'api.unisender.com', path: '/ru/api/subscribe?format=json', method: 'POST', timeout: 20_000,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body) },
    }, (res) => {
      let d = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { d += c; });
      res.on('end', () => {
        let j = {};
        try { j = JSON.parse(d); } catch {}
        if (j.error || !j.result) return reject(new Error('Unisender subscribe: ' + (j.error || d.slice(0, 200))));
        resolve('person ' + j.result.person_id);
      });
    });
    req.on('timeout', () => req.destroy(new Error('Unisender: таймаут')));
    req.on('error', reject);
    req.end(body);
  });
}

// Исключить контакт из списка (метод exclude): человек остается в других списках.
function exclude({ email, listId }) {
  const https = require('https');
  const body = new URLSearchParams({ api_key: process.env.UNISENDER_KEY, contact_type: 'email', contact: email, list_ids: String(listId) }).toString();
  return new Promise((resolve, reject) => {
    const req = https.request({
      host: process.env.UNISENDER_HOST || 'api.unisender.com', path: '/ru/api/exclude?format=json', method: 'POST', timeout: 20_000,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body) },
    }, (res) => {
      let d = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { d += c; });
      res.on('end', () => {
        let j = {};
        try { j = JSON.parse(d); } catch {}
        if (j.error) return reject(new Error('Unisender exclude: ' + j.error));
        resolve('ok');
      });
    });
    req.on('timeout', () => req.destroy(new Error('Unisender: таймаут')));
    req.on('error', reject);
    req.end(body);
  });
}

module.exports = { sendMail, probe, subscribe, exclude };
