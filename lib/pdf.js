'use strict';
// Небольшой генератор PDF без внешних зависимостей: шрифты TrueType (кириллица),
// перенос строк по ширине глифов, заголовки, абзацы, списки, разрыв страниц, номера страниц.
// Шрифты лежат в data/fonts (статические Manrope и Oswald, лицензия OFL).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// ---------- разбор TrueType: cmap (формат 4), ширины глифов, метрики
function parseTTF(buf) {
  const numTables = buf.readUInt16BE(4);
  const tables = {};
  for (let i = 0; i < numTables; i++) {
    const o = 12 + i * 16;
    tables[buf.toString('latin1', o, o + 4)] = { off: buf.readUInt32BE(o + 8), len: buf.readUInt32BE(o + 12) };
  }
  const head = tables.head.off;
  const unitsPerEm = buf.readUInt16BE(head + 18);
  const bbox = [buf.readInt16BE(head + 36), buf.readInt16BE(head + 38), buf.readInt16BE(head + 40), buf.readInt16BE(head + 42)];
  const hhea = tables.hhea.off;
  const ascent = buf.readInt16BE(hhea + 4), descent = buf.readInt16BE(hhea + 6);
  const numHM = buf.readUInt16BE(hhea + 34);
  const numGlyphs = buf.readUInt16BE(tables.maxp.off + 4);
  const widths = new Array(numGlyphs);
  let last = 0;
  for (let g = 0; g < numGlyphs; g++) {
    if (g < numHM) last = buf.readUInt16BE(tables.hmtx.off + g * 4);
    widths[g] = last;
  }
  let capHeight = ascent;
  if (tables['OS/2'] && tables['OS/2'].len >= 90) capHeight = buf.readInt16BE(tables['OS/2'].off + 88) || ascent;
  // cmap: ищем таблицу Windows Unicode BMP формата 4
  const cm = tables.cmap.off;
  const n = buf.readUInt16BE(cm + 2);
  let sub = -1;
  for (let i = 0; i < n; i++) {
    const pid = buf.readUInt16BE(cm + 4 + i * 8), eid = buf.readUInt16BE(cm + 6 + i * 8), off = buf.readUInt32BE(cm + 8 + i * 8);
    if (buf.readUInt16BE(cm + off) === 4 && (pid === 3 || pid === 0)) { sub = cm + off; if (pid === 3 && eid === 1) break; }
  }
  const cmap = new Map();
  if (sub >= 0) {
    const segX2 = buf.readUInt16BE(sub + 6);
    const ends = sub + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
    for (let s = 0; s < segX2 / 2; s++) {
      const end = buf.readUInt16BE(ends + s * 2), start = buf.readUInt16BE(starts + s * 2);
      const delta = buf.readInt16BE(deltas + s * 2), ro = buf.readUInt16BE(ranges + s * 2);
      for (let c = start; c <= end && c !== 0xffff; c++) {
        let g;
        if (ro === 0) g = (c + delta) & 0xffff;
        else {
          const gi = ranges + s * 2 + ro + (c - start) * 2;
          g = buf.readUInt16BE(gi); if (g) g = (g + delta) & 0xffff;
        }
        if (g) cmap.set(c, g);
      }
    }
  }
  return { unitsPerEm, bbox, ascent, descent, capHeight, widths, cmap };
}

const FONT_DIR = path.join(__dirname, '..', 'data', 'fonts');
const FONT_FILES = { R: 'Manrope-Regular.ttf', B: 'Manrope-Bold.ttf', H: 'Oswald-Medium.ttf' };
const FONTS = {};
for (const [k, f] of Object.entries(FONT_FILES)) {
  const buf = fs.readFileSync(path.join(FONT_DIR, f));
  FONTS[k] = { key: k, name: f.replace('.ttf', ''), buf, ...parseTTF(buf) };
}

// Символы, которых нет в шрифтах, заменяем похожими
const REPLACE = { 'ё': 'е', 'Ё': 'Е', ' ': ' ', ' ': ' ', ' ': ' ', '\t': ' ' };
function glyphs(font, text) {
  const out = [];
  for (const ch of String(text)) {
    const c = REPLACE[ch] || ch;
    let g = font.cmap.get(c.codePointAt(0));
    if (!g) g = font.cmap.get(63); // ?
    out.push({ g, u: c.codePointAt(0) });
  }
  return out;
}
function textWidth(font, size, text) {
  let w = 0;
  for (const { g } of glyphs(font, text)) w += font.widths[g] || 0;
  return (w / font.unitsPerEm) * size;
}

// ---------- документ
const A4 = [595.28, 841.89];
class Doc {
  constructor(opts = {}) {
    this.m = Object.assign({ left: 62, right: 62, top: 70, bottom: 72 }, opts.margins || {});
    this.footer = opts.footer || '';
    this.pages = [];
    this.used = { R: new Map(), B: new Map(), H: new Map() };
    this.newPage();
  }
  get width() { return A4[0] - this.m.left - this.m.right; }
  newPage() {
    this.page = { ops: [] };
    this.pages.push(this.page);
    this.y = A4[1] - this.m.top;
  }
  ensure(h) { if (this.y - h < this.m.bottom) this.newPage(); }
  color(hex) {
    const n = parseInt(hex.replace('#', ''), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((v) => v.toFixed(3)).join(' ');
  }
  rect(x, y, w, h, hex) { this.page.ops.push(`${this.color(hex)} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`); }
  line(x1, y1, x2, y2, hex, wdt = 0.8) { this.page.ops.push(`${this.color(hex)} RG ${wdt} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`); }
  // одна строка текста в точке (x, y — базовая линия)
  text(str, x, y, { font = 'R', size = 11, color = '#2A2340' } = {}) {
    const f = FONTS[font];
    const gl = glyphs(f, str);
    for (const { g, u } of gl) this.used[font].set(g, u);
    const hex = gl.map(({ g }) => g.toString(16).padStart(4, '0')).join('');
    this.page.ops.push(`BT ${this.color(color)} rg /F${font} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td <${hex}> Tj ET`);
  }
  wrap(str, font, size, width) {
    const words = String(str).split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (textWidth(FONTS[font], size, t) <= width || !cur) cur = t;
      else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    return lines;
  }
  // абзац с переносом; bold-фрагменты в **звездочках** поддерживаются на уровне целого абзаца-заголовка
  paragraph(str, { font = 'R', size = 11, color = '#2A2340', lead = 1.5, indent = 0, after = 8, align = 'left' } = {}) {
    const lh = size * lead;
    const lines = this.wrap(str, font, size, this.width - indent);
    for (const l of lines) {
      this.ensure(lh);
      let x = this.m.left + indent;
      if (align === 'center') x = this.m.left + (this.width - textWidth(FONTS[font], size, l)) / 2;
      this.text(l, x, this.y - size, { font, size, color });
      this.y -= lh;
    }
    this.y -= after;
  }
  bullet(str, opts = {}) {
    const size = opts.size || 11, lh = size * 1.5;
    this.ensure(lh);
    this.text('•', this.m.left + 4, this.y - size, { font: 'B', size, color: '#6E56CF' });
    this.paragraph(str, { ...opts, indent: 18, after: opts.after ?? 4 });
  }
  heading(str, level = 1) {
    if (level === 1) {
      this.ensure(70);
      this.y -= 10;
      this.paragraph(str.toUpperCase(), { font: 'H', size: 19, color: '#5B44BD', lead: 1.25, after: 4 });
      this.line(this.m.left, this.y, this.m.left + 60, this.y, '#E8762E', 2);
      this.y -= 14;
    } else {
      this.ensure(50);
      this.y -= 4;
      this.paragraph(str, { font: 'B', size: 13, color: '#2A2340', lead: 1.35, after: 4 });
    }
  }
  space(h) { this.y -= h; }

  // ---------- сборка файла
  render() {
    const objs = [];
    const add = (s) => { objs.push(s); return objs.length; };
    // подвал: адрес сайта и номер страницы (до встраивания шрифтов, чтобы глифы попали в набор)
    const total = this.pages.length;
    const save = this.page;
    this.pages.forEach((p, i) => {
      this.page = p;
      this.line(this.m.left, 46, A4[0] - this.m.right, 46, '#E4DDF5', 0.6);
      if (this.footer) this.text(this.footer, this.m.left, 32, { size: 8.5, color: '#6B6380' });
      const num = `${i + 1} / ${total}`;
      this.text(num, A4[0] - this.m.right - textWidth(FONTS.R, 8.5, num), 32, { size: 8.5, color: '#6B6380' });
    });
    this.page = save;
    const catalogId = add(null), pagesId = add(null);
    const fontIds = {};
    for (const k of Object.keys(FONTS)) {
      if (!this.used[k].size && k !== 'R') continue;
      fontIds[k] = this.embedFont(FONTS[k], this.used[k], add);
    }
    const fontRes = Object.entries(fontIds).map(([k, id]) => `/F${k} ${id} 0 R`).join(' ');
    const pageIds = [];
    this.pages.forEach((p) => {
      const content = zlib.deflateSync(Buffer.from(p.ops.join('\n'), 'latin1'));
      const cId = add({ dict: `/Length ${content.length} /Filter /FlateDecode`, data: content });
      pageIds.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${A4[0]} ${A4[1]}] /Resources << /Font << ${fontRes} >> >> /Contents ${cId} 0 R >>`));
    });
    objs[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objs[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
    // запись
    const chunks = [Buffer.from('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n', 'latin1')];
    let pos = chunks[0].length;
    const offsets = [];
    objs.forEach((o, i) => {
      offsets.push(pos);
      let b;
      if (typeof o === 'string') b = Buffer.from(`${i + 1} 0 obj\n${o}\nendobj\n`, 'latin1');
      else b = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n<< ${o.dict} >>\nstream\n`, 'latin1'), o.data, Buffer.from('\nendstream\nendobj\n', 'latin1')]);
      chunks.push(b); pos += b.length;
    });
    let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    for (const o of offsets) xref += `${String(o).padStart(10, '0')} 00000 n \n`;
    xref += `trailer\n<< /Size ${objs.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
    chunks.push(Buffer.from(xref, 'latin1'));
    return Buffer.concat(chunks);
  }
  embedFont(f, used, add) {
    const k = 1000 / f.unitsPerEm;
    const file = zlib.deflateSync(f.buf);
    const fileId = add({ dict: `/Length ${file.length} /Length1 ${f.buf.length} /Filter /FlateDecode`, data: file });
    const descId = add(`<< /Type /FontDescriptor /FontName /${f.name} /Flags 32 /FontBBox [${f.bbox.map((v) => Math.round(v * k)).join(' ')}] /ItalicAngle 0 /Ascent ${Math.round(f.ascent * k)} /Descent ${Math.round(f.descent * k)} /CapHeight ${Math.round(f.capHeight * k)} /StemV 80 /FontFile2 ${fileId} 0 R >>`);
    const gids = [...used.keys()].sort((a, b) => a - b);
    const W = gids.map((g) => `${g} [${Math.round((f.widths[g] || 0) * k)}]`).join(' ');
    const cidId = add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${f.name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${descId} 0 R /W [${W}] /CIDToGIDMap /Identity >>`);
    const hex4 = (n) => n.toString(16).padStart(4, '0');
    const toU = (u) => (u > 0xffff ? hex4(0xd800 + ((u - 0x10000) >> 10)) + hex4(0xdc00 + ((u - 0x10000) & 0x3ff)) : hex4(u));
    const map = gids.map((g) => `<${hex4(g)}> <${toU(used.get(g))}>`);
    let cmap = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n';
    for (let i = 0; i < map.length; i += 100) {
      const part = map.slice(i, i + 100);
      cmap += `${part.length} beginbfchar\n${part.join('\n')}\nendbfchar\n`;
    }
    cmap += 'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend';
    const cm = zlib.deflateSync(Buffer.from(cmap, 'latin1'));
    const tuId = add({ dict: `/Length ${cm.length} /Filter /FlateDecode`, data: cm });
    return add(`<< /Type /Font /Subtype /Type0 /BaseFont /${f.name} /Encoding /Identity-H /DescendantFonts [${cidId} 0 R] /ToUnicode ${tuId} 0 R >>`);
  }
}

module.exports = { Doc, textWidth, FONTS, A4 };
