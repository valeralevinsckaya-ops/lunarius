'use strict';
// Графика для PDF-отчетов: скругленные плашки, дуги, спидометр, шкалы, карточки, метки.
// Работает поверх Doc из pdf.js (пишет операции PDF в текущую страницу).
const { textWidth, FONTS, A4 } = require('./pdf');

const C = {
  ink: '#2A2340', violet: '#6E56CF', violetD: '#5B44BD', grey: '#5E5675', grey2: '#8C84A3', line: '#E7E0F5',
  lav: '#F3EEFF', lav2: '#FAF7FF', green: '#2E9E6B', greenBg: '#DFF3E8', red: '#C8435A', redBg: '#FBE3E7', peach: '#FCE9DE', gold: '#F2A65A',
};
const tw = (font, size, s) => textWidth(FONTS[font], size, String(s));
const n2 = (v) => v.toFixed(2);

function rgb(doc, hex) { return doc.color(hex); }
// скругленный прямоугольник (x, y: левый нижний угол)
function rrect(doc, x, y, w, h, r, fill, stroke = null, lw = 1) {
  r = Math.min(r, w / 2, h / 2);
  const k = 0.5523 * r;
  const p = [
    `${n2(x + r)} ${n2(y)} m`, `${n2(x + w - r)} ${n2(y)} l`, `${n2(x + w - r + k)} ${n2(y)} ${n2(x + w)} ${n2(y + r - k)} ${n2(x + w)} ${n2(y + r)} c`,
    `${n2(x + w)} ${n2(y + h - r)} l`, `${n2(x + w)} ${n2(y + h - r + k)} ${n2(x + w - r + k)} ${n2(y + h)} ${n2(x + w - r)} ${n2(y + h)} c`,
    `${n2(x + r)} ${n2(y + h)} l`, `${n2(x + r - k)} ${n2(y + h)} ${n2(x)} ${n2(y + h - r + k)} ${n2(x)} ${n2(y + h - r)} c`,
    `${n2(x)} ${n2(y + r)} l`, `${n2(x)} ${n2(y + r - k)} ${n2(x + r - k)} ${n2(y)} ${n2(x + r)} ${n2(y)} c`, 'h',
  ].join(' ');
  if (fill && stroke) doc.page.ops.push(`${rgb(doc, fill)} rg ${rgb(doc, stroke)} RG ${lw} w ${p} B`);
  else if (fill) doc.page.ops.push(`${rgb(doc, fill)} rg ${p} f`);
  else doc.page.ops.push(`${rgb(doc, stroke)} RG ${lw} w ${p} S`);
}
function circle(doc, cx, cy, r, fill) {
  const k = 0.5523 * r;
  doc.page.ops.push(`${rgb(doc, fill)} rg ${n2(cx + r)} ${n2(cy)} m ${n2(cx + r)} ${n2(cy + k)} ${n2(cx + k)} ${n2(cy + r)} ${n2(cx)} ${n2(cy + r)} c ${n2(cx - k)} ${n2(cy + r)} ${n2(cx - r)} ${n2(cy + k)} ${n2(cx - r)} ${n2(cy)} c ${n2(cx - r)} ${n2(cy - k)} ${n2(cx - k)} ${n2(cy - r)} ${n2(cx)} ${n2(cy - r)} c ${n2(cx + k)} ${n2(cy - r)} ${n2(cx + r)} ${n2(cy - k)} ${n2(cx + r)} ${n2(cy)} c f`);
}
function strokeLine(doc, x1, y1, x2, y2, hex, w, cap = 1) {
  doc.page.ops.push(`${rgb(doc, hex)} RG ${w} w ${cap} J ${n2(x1)} ${n2(y1)} m ${n2(x2)} ${n2(y2)} l S 0 J`);
}
const mix = (a, b, t) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const c = [16, 8, 0].map((s) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
};
const GRAD = ['#5B8DEF', '#9A6BF0', '#F2768A', '#F6A04D'];
const gradAt = (t) => { const i = Math.min(GRAD.length - 2, Math.floor(t * (GRAD.length - 1))); return mix(GRAD[i], GRAD[i + 1], t * (GRAD.length - 1) - i); };

// спидометр: дуга от -10 (слева) до +10 (справа), стрелка на value
function gauge(doc, cx, cy, R, value, { width = 16, labels = true } = {}) {
  const segs = 60;
  for (let i = 0; i < segs; i++) {
    const a1 = Math.PI - (i / segs) * Math.PI, a2 = Math.PI - ((i + 1) / segs) * Math.PI;
    const pts = [];
    for (let j = 0; j <= 3; j++) { const a = a1 + (a2 - a1) * (j / 3); pts.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]); }
    doc.page.ops.push(`${rgb(doc, gradAt((i + 0.5) / segs))} RG ${width} w ${i === 0 || i === segs - 1 ? 1 : 0} J ${pts.map((p, k) => `${n2(p[0])} ${n2(p[1])} ${k ? 'l' : 'm'}`).join(' ')} S 0 J`);
  }
  if (labels) {
    for (const v of [-10, -5, 0, 5, 10]) {
      const a = Math.PI - ((v + 10) / 20) * Math.PI, r2 = R - width / 2 - 10;
      const t = (v > 0 ? '+' : '') + v, w = tw('B', 8.5, t);
      doc.text(t, cx + r2 * Math.cos(a) - w / 2 - (v === -10 ? -4 : v === 10 ? 4 : 0), cy + r2 * Math.sin(a) - 3, { font: 'B', size: 8.5, color: C.grey2 });
    }
  }
  const v = Math.max(-10, Math.min(10, value));
  const a = Math.PI - ((v + 10) / 20) * Math.PI;
  // стрелка: узкий клин от центра к шкале
  const len = R - width / 2 - 14, bw = 2.6, ux = Math.cos(a), uy = Math.sin(a), px = -uy, py = ux;
  const pts = [[cx + px * bw, cy + py * bw], [cx + ux * len, cy + uy * len], [cx - px * bw, cy - py * bw], [cx - ux * 10 + px * 1.6, cy - uy * 10 + py * 1.6], [cx - ux * 10 - px * 1.6, cy - uy * 10 - py * 1.6]];
  doc.page.ops.push(`${rgb(doc, C.ink)} rg ${n2(pts[0][0])} ${n2(pts[0][1])} m ${n2(pts[1][0])} ${n2(pts[1][1])} l ${n2(pts[2][0])} ${n2(pts[2][1])} l ${n2(pts[4][0])} ${n2(pts[4][1])} l ${n2(pts[3][0])} ${n2(pts[3][1])} l h f`);
  circle(doc, cx, cy, 5, C.ink);
  circle(doc, cx, cy, 2, '#FFFFFF');
}
// метка-«таблетка», возвращает ширину
function chip(doc, x, y, text, bg, fg, size = 8.5) {
  const w = tw('B', size, text) + 14, h = size + 8;
  rrect(doc, x, y, w, h, h / 2, bg);
  doc.text(text, x + 7, y + 4.2, { font: 'B', size, color: fg });
  return w;
}
// горизонтальная шкала от -10 до +10 с центром в нуле
function scaleBar(doc, x, y, w, value, h = 9) {
  rrect(doc, x, y, w, h, h / 2, '#EEE9F7');
  const mid = x + w / 2, v = Math.max(-10, Math.min(10, value));
  const len = (Math.abs(v) / 10) * (w / 2);
  if (len > 1) rrect(doc, v >= 0 ? mid : mid - len, y, Math.max(len, h), h, h / 2, v >= 0 ? C.green : C.red);
  strokeLine(doc, mid, y - 3, mid, y + h + 3, C.grey2, 1, 0);
}
// заголовок раздела с цветной полоской слева
function section(doc, title, sub = null) {
  doc.ensure(90);
  doc.y -= 8;
  const top = doc.y;
  rrect(doc, doc.m.left, top - 30, 5, 26, 2.5, C.violet);
  doc.text(title.toUpperCase(), doc.m.left + 16, top - 23, { font: 'H', size: 19, color: C.violetD });
  doc.y = top - 40;
  if (sub) doc.paragraph(sub, { size: 10, color: C.grey, after: 8 });
}
// карточка: фон, цветная полоса, заголовок, метка, текст, подписанные строки; высота считается заранее
function card(doc, { title, tag = null, tagColor = null, text = '', note = '', rows = [], stripe = C.violet, bg = C.lav2 }) {
  const pad = 14, W = doc.width, inner = W - pad * 2 - 6, LH = 15;
  const tl = doc.wrap(title, 'B', 11.5, inner - (tag ? tw('B', 8.5, tag) + 24 : 0));
  const xl = text ? doc.wrap(text, 'R', 11, inner) : [];
  const nl = note ? doc.wrap(note, 'R', 9.5, inner) : [];
  const rw = rows.filter((r) => r.text).map((r) => ({ ...r, lines: doc.wrap(r.text, 'R', 10.5, inner - (r.box ? 20 : 0)) }));
  const rowH = (r) => (r.box ? 14 : 0) + 14 + r.lines.length * LH + 8;
  const h = pad + tl.length * 15 + (xl.length ? 6 + xl.length * 16 : 0) + (nl.length ? 6 + nl.length * 13.5 : 0) + rw.reduce((a, r) => a + rowH(r), rw.length ? 6 : 0) + pad - 2;
  if (h > 640) { doc.paragraph(title, { font: 'B', size: 11.5, after: 4 }); if (text) doc.paragraph(text, { size: 11 }); for (const r of rw) { doc.paragraph(r.label.toUpperCase(), { font: 'H', size: 9.5, color: C.violetD, after: 2 }); doc.paragraph(r.text, { size: 10.5 }); } return; }
  doc.ensure(h + 10);
  const top = doc.y, x = doc.m.left, tx = x + pad + 6;
  rrect(doc, x, top - h, W, h, 12, bg);
  rrect(doc, x, top - h, 6, h, 3, stripe);
  let y = top - pad - 11;
  tl.forEach((l, i) => { doc.text(l, tx, y - i * 15, { font: 'B', size: 11.5, color: C.ink }); });
  if (tag) chip(doc, x + W - pad - tw('B', 8.5, tag) - 14, top - pad - 13, tag, tagColor[0], tagColor[1]);
  y -= tl.length * 15 + 6;
  xl.forEach((l, i) => doc.text(l, tx, y - i * 16 + 1, { size: 11, color: C.ink }));
  y -= xl.length * 16 + (xl.length ? 6 : 0);
  nl.forEach((l, i) => doc.text(l, tx, y - i * 13.5 + 3, { size: 9.5, color: C.grey }));
  y -= nl.length * 13.5 + (nl.length ? 6 : 0);
  if (rw.length) { strokeLine(doc, tx, y + 4, x + W - pad, y + 4, C.line, 0.8, 0); y -= 6; }
  for (const r of rw) {
    const rh = rowH(r);
    let ix = tx;
    if (r.box) { rrect(doc, tx - 4, y - rh + 14, inner + 8, rh - 8, 9, '#FFFFFF'); ix = tx + 8; y -= 7; }
    doc.text(r.label.toUpperCase(), ix, y - 6, { font: 'H', size: 9.5, color: r.color || C.violetD });
    r.lines.forEach((l, i) => doc.text(l, ix, y - 20 - i * LH, { size: 10.5, color: C.ink }));
    y -= rh - (r.box ? 7 : 0);
  }
  doc.y = top - h - 10;
}
// две колонки-плашки рядом: [{title, color, bg, items:[]}]
function columns(doc, cols) {
  const gap = 12, W = doc.width, cw = (W - gap) / 2, pad = 14, LH = 14.5;
  const prep = cols.map((c) => ({ ...c, lines: c.items.map((t) => doc.wrap(t, 'R', 10.5, cw - pad * 2 - 12)) }));
  const hOf = (c) => pad + 22 + c.lines.reduce((a, l) => a + l.length * LH + 7, 0) + pad - 6;
  const h = Math.max(...prep.map(hOf));
  doc.ensure(h + 12);
  const top = doc.y;
  prep.forEach((c, k) => {
    const x = doc.m.left + k * (cw + gap);
    rrect(doc, x, top - h, cw, h, 14, c.bg);
    doc.text(c.title.toUpperCase(), x + pad, top - pad - 12, { font: 'H', size: 12, color: c.color });
    let y = top - pad - 36;
    c.lines.forEach((ls) => {
      circle(doc, x + pad + 3, y + 3.5, 3, c.color);
      ls.forEach((l, i) => doc.text(l, x + pad + 12, y - i * LH, { size: 10.5, color: C.ink }));
      y -= ls.length * LH + 7;
    });
  });
  doc.y = top - h - 14;
}
// заливка многоугольника
function poly(doc, pts, fill) {
  doc.page.ops.push(`${rgb(doc, fill)} rg ${pts.map((q, i) => `${n2(q[0])} ${n2(q[1])} ${i ? 'l' : 'm'}`).join(' ')} h f`);
}
// значок фазы Луны: phase 0 новолуние, 180 полнолуние (градусы между Солнцем и Луной)
function moon(doc, cx, cy, r, phase, dark = '#DDD6EE', light = '#F2A65A') {
  circle(doc, cx, cy, r, dark);
  const waxing = phase < 180, p = (waxing ? phase : 360 - phase) * Math.PI / 180, k = Math.cos(p), sx = waxing ? 1 : -1;
  const pts = [];
  for (let i = 0; i <= 24; i++) { const t = -Math.PI / 2 + (i / 24) * Math.PI; pts.push([cx + sx * r * Math.cos(t), cy + r * Math.sin(t)]); }
  for (let i = 24; i >= 0; i--) { const t = -Math.PI / 2 + (i / 24) * Math.PI; pts.push([cx + sx * k * r * Math.cos(t), cy + r * Math.sin(t)]); }
  if (p > 0.05) poly(doc, pts, light);
}
// плитки по две в ряд: [{title, text, color}]
function tiles(doc, items, { cols = 2, bg = C.lav2 } = {}) {
  const gap = 12, W = doc.width, cw = (W - gap * (cols - 1)) / cols, pad = 14, LH = 14.5;
  for (let i = 0; i < items.length; i += cols) {
    const row = items.slice(i, i + cols).map((it) => ({ ...it, tl: doc.wrap(it.title, 'B', 11, cw - pad * 2), xl: doc.wrap(it.text, 'R', 10, cw - pad * 2) }));
    const h = Math.max(...row.map((r) => pad + r.tl.length * 14 + 4 + r.xl.length * LH + pad - 4));
    doc.ensure(h + 10);
    const top = doc.y;
    row.forEach((r, k) => {
      const x = doc.m.left + k * (cw + gap);
      rrect(doc, x, top - h, cw, h, 12, bg);
      if (r.color) rrect(doc, x, top - 4, 34, 4, 2, r.color);
      r.tl.forEach((l, j) => doc.text(l, x + pad, top - pad - 10 - j * 14, { font: 'B', size: 11, color: C.ink }));
      r.xl.forEach((l, j) => doc.text(l, x + pad, top - pad - 10 - r.tl.length * 14 - 4 - j * LH, { size: 10, color: C.grey }));
    });
    doc.y = top - h - 10;
  }
}
// колесо натальной карты: Асцендент слева, знаки по кругу, дома, планеты подписями
const SIGN_SHORT = ['ОВЕН', 'ТЕЛЕЦ', 'БЛИЗН', 'РАК', 'ЛЕВ', 'ДЕВА', 'ВЕСЫ', 'СКОРП', 'СТРЕЛ', 'КОЗЕР', 'ВОДОЛ', 'РЫБЫ'];
const PL_SHORT = { sun: 'Сол', moon: 'Луна', mercury: 'Мерк', venus: 'Вен', mars: 'Марс', jupiter: 'Юп', saturn: 'Сат', uranus: 'Уран', neptune: 'Непт', pluto: 'Плут' };
const ELEM_COL = ['#F6C3A0', '#CFE6C8', '#CFD9F5', '#C9E3EE'];
function natalWheel(doc, cx, cy, R, w) {
  const asc = w.asc != null ? w.asc : 0;
  const ang = (lon) => (180 + (lon - asc)) * Math.PI / 180; // против часовой, Асц слева
  const pt = (lon, r) => [cx + r * Math.cos(ang(lon)), cy + r * Math.sin(ang(lon))];
  const r1 = R, r2 = R - 22, r3 = R * 0.42;
  circle(doc, cx, cy, r1, '#FFFFFF');
  for (let i = 0; i < 12; i++) {
    const pts = [];
    for (let j = 0; j <= 8; j++) pts.push(pt(i * 30 + j * 30 / 8, r1));
    for (let j = 8; j >= 0; j--) pts.push(pt(i * 30 + j * 30 / 8, r2));
    poly(doc, pts, mix(ELEM_COL[i % 4], '#FFFFFF', 0.35));
    const [tx, ty] = pt(i * 30 + 15, (r1 + r2) / 2);
    const t = SIGN_SHORT[i], tw2 = tw('H', 7, t);
    doc.text(t, tx - tw2 / 2, ty - 2.5, { font: 'H', size: 7, color: C.ink });
  }
  circle(doc, cx, cy, r2, '#FFFFFF');
  for (let i = 0; i < 12; i++) { const [x1, y1] = pt(i * 30, r1), [x2, y2] = pt(i * 30, r2); strokeLine(doc, x1, y1, x2, y2, '#FFFFFF', 1.2, 0); }
  if (w.cusps) w.cusps.forEach((c, i) => {
    const [x1, y1] = pt(c, r2), [x2, y2] = pt(c, r3);
    strokeLine(doc, x1, y1, x2, y2, i % 3 === 0 ? C.violet : C.line, i % 3 === 0 ? 1.4 : 0.8, 0);
    const [hx, hy] = pt(c + 6, r3 + 9); const t = String(i + 1);
    doc.text(t, hx - tw('B', 7, t) / 2, hy - 2.5, { font: 'B', size: 7, color: C.grey2 });
  });
  circle(doc, cx, cy, r3, C.lav);
  // планеты: раздвигаем близкие по кругу
  const pl = [...w.planets].sort((a, b) => a.lon - b.lon).map((p) => ({ ...p, show: p.lon }));
  for (let it = 0; it < 6; it++) for (let i = 1; i < pl.length; i++) if (pl[i].show - pl[i - 1].show < 11) pl[i].show = pl[i - 1].show + 11;
  pl.forEach((p, i) => { p.ring = i > 0 && p.show - pl[i - 1].show < 14 && !pl[i - 1].alt ? 1 : 0; p.alt = p.ring === 1; });
  for (const p of pl) {
    const [dx, dy] = pt(p.lon, r2); circle(doc, dx, dy, 2.2, C.violetD);
    const [lx, ly] = pt(p.show, r2 - 18 - (p.ring ? 18 : 0));
    const t = PL_SHORT[p.key] || p.key, w2 = tw('B', 7.5, t);
    rrect(doc, lx - w2 / 2 - 3, ly - 6, w2 + 6, 12, 6, p.retro ? '#FBE3E7' : '#F3EEFF');
    doc.text(t, lx - w2 / 2, ly - 2.5, { font: 'B', size: 7.5, color: p.retro ? C.red : C.violetD });
  }

}
// горизонтальная полоса значения 0..max
function meter(doc, x, y, w, value, max, color, h = 8) {
  rrect(doc, x, y, w, h, h / 2, '#EEE9F7');
  if (value > 0) rrect(doc, x, y, Math.max(h, w * Math.min(1, value / max)), h, h / 2, color);
}
// вертикальный градиент фона: полосы от цвета к цвету
function gradBg(doc, y, h, cols) {
  const n = 90, sh = h / n;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), seg = Math.min(cols.length - 2, Math.floor(t * (cols.length - 1)));
    const c = mix(cols[seg], cols[seg + 1], t * (cols.length - 1) - seg);
    doc.rect(0, y + h - (i + 1) * sh, A4[0], sh + 0.6, c);
  }
}
// плашка с нумерованными советами
function tipsBox(doc, title, items, color = C.violet, bg = C.lav) {
  const W = doc.width, pad = 16, LH = 15;
  const lines = items.map((t) => doc.wrap(t, 'R', 10.5, W - pad * 2 - 26));
  const h = pad + 22 + lines.reduce((a, l) => a + l.length * LH + 8, 0) + pad - 8;
  doc.ensure(h + 12);
  const top = doc.y, x = doc.m.left;
  rrect(doc, x, top - h, W, h, 16, bg);
  doc.text(title.toUpperCase(), x + pad, top - pad - 11, { font: 'H', size: 12, color });
  let y = top - pad - 34;
  lines.forEach((ls, i) => {
    circle(doc, x + pad + 8, y + 3.5, 8, color);
    const n = String(i + 1); doc.text(n, x + pad + 8 - tw('B', 9, n) / 2, y + 0.5, { font: 'B', size: 9, color: '#FFFFFF' });
    ls.forEach((l, j) => doc.text(l, x + pad + 26, y - j * LH, { size: 10.5, color: C.ink }));
    y -= ls.length * LH + 8;
  });
  doc.y = top - h - 12;
}
// полоса фона на всю ширину страницы
function band(doc, y, h, hex) { doc.rect(0, y, A4[0], h, hex); }

module.exports = { C, tw, rrect, circle, strokeLine, gauge, chip, scaleBar, section, card, columns, band, gradAt, mix, poly, moon, tiles, natalWheel, meter, gradBg, tipsBox };
