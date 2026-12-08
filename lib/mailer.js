'use strict';
// Отправка письма с вложением через SMTP (по умолчанию почта Timeweb, порт 465, TLS) без внешних зависимостей.
// Настройки: SMTP_HOST, SMTP_PORT, SMTP_USER (адрес отправителя), SMTP_PASS.
const tls = require('tls');
const crypto = require('crypto');

const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
const wrap76 = (s) => s.replace(/.{1,76}/g, '$&\r\n').trimEnd();
const encWord = (s) => `=?UTF-8?B?${b64(s)}?=`;

function smtpSession(host, port) {
  return new Promise((resolve, reject) => {
    const sock = tls.connect({ host, port, servername: host }, () => resolve(api));
    sock.setEncoding('utf8');
    sock.setTimeout(60_000, () => sock.destroy(new Error('SMTP: таймаут')));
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
    sock.on('data', (d) => { buf += d; flush(); });
    sock.on('error', (e) => { reject(e); while (waiters.length) waiters.shift().reject(e); });
    const read = () => new Promise((res, rej) => { waiters.push({ resolve: res, reject: rej }); flush(); });
    const api = {
      read,
      async cmd(line, expect) {
        const p = read();
        sock.write(line + '\r\n');
        const r = await p;
        const code = Number(r.trim().split('\r\n').pop().slice(0, 3));
        if (expect && !expect.includes(code)) throw new Error(`SMTP: на «${line.startsWith('AUTH') || /^[A-Za-z0-9+/=]+$/.test(line) ? '***' : line.slice(0, 40)}» ответ ${r.trim().slice(0, 200)}`);
        return r;
      },
      end() { sock.end(); },
    };
  });
}

async function sendMail({ to, bcc = [], subject, text, html, attachments = [] }) {
  const host = process.env.SMTP_HOST || 'smtp.timeweb.ru';
  const port = Number(process.env.SMTP_PORT || 465);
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

  const s = await smtpSession(host, port);
  try {
    const greet = await s.read();
    if (!greet.startsWith('220')) throw new Error('SMTP: нет приветствия ' + greet.slice(0, 100));
    await s.cmd('EHLO lunarius.ru', [250]);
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

module.exports = { sendMail };
