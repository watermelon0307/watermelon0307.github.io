// 把掃描的頁做成 PDF，純計算。每頁一張 JPEG；讀過字的頁再疊一層看不見的文字，才能搜尋和複製。
import * as umd from '../../../vendor/fflate/fflate.umd.js';
import { jpegSize } from '../canvas/pdf.mjs';
const { zlibSync } = umd.default || globalThis.fflate,
  enc = new TextEncoder(),
  A4 = [595.28, 841.89];
const hex = (s) => {
    let o = '';
    for (let i = 0; i < s.length; i++) o += s.charCodeAt(i).toString(16).padStart(4, '0');
    return o.toUpperCase();
  },
  num = (n) => String(+n.toFixed(2));

/** 只有空白字形的字體：看不見的文字也要有字體，不然有些軟體選不到字 */
function blankFont() {
  const table = (n, fill) => {
      const b = new DataView(new ArrayBuffer(n));
      fill(b);
      return new Uint8Array(b.buffer);
    },
    tables = {
      glyf: new Uint8Array(4),
      loca: new Uint8Array(6),
      head: table(54, (d) => {
        d.setUint32(0, 0x10000);
        d.setUint32(4, 0x10000);
        d.setUint32(12, 0x5f0f3cf5);
        d.setUint16(18, 1000);
        d.setInt16(38, -200);
        d.setInt16(40, 1000);
        d.setInt16(42, 800);
        d.setUint16(46, 8);
        d.setInt16(48, 2);
      }),
      hhea: table(36, (d) => {
        d.setUint32(0, 0x10000);
        d.setInt16(4, 800);
        d.setInt16(6, -200);
        d.setUint16(10, 1000);
        d.setInt16(16, 1000);
        d.setInt16(18, 1);
        d.setUint16(34, 1);
      }),
      hmtx: table(6, (d) => d.setUint16(0, 1000)),
      maxp: table(32, (d) => {
        d.setUint32(0, 0x10000);
        d.setUint16(4, 2);
        d.setUint16(14, 1);
      }),
    },
    names = Object.keys(tables).sort(),
    sum = (b) => {
      let s = 0;
      for (let i = 0; i < b.length; i += 4)
        s = (s + (((b[i] << 24) | ((b[i + 1] || 0) << 16) | ((b[i + 2] || 0) << 8) | (b[i + 3] || 0)) >>> 0)) >>> 0;
      return s;
    };
  const size = 12 + names.length * 16 + names.reduce((s, n) => s + ((tables[n].length + 3) & ~3), 0),
    out = new Uint8Array(size),
    d = new DataView(out.buffer);
  d.setUint32(0, 0x10000);
  d.setUint16(4, names.length);
  d.setUint16(6, 64);
  d.setUint16(8, 2);
  d.setUint16(10, names.length * 16 - 64);
  let at = 12 + names.length * 16,
    headAt = 0;
  names.forEach((n, i) => {
    const t = tables[n],
      e = 12 + i * 16;
    out.set(enc.encode(n), e);
    d.setUint32(e + 4, sum(t));
    d.setUint32(e + 8, at);
    d.setUint32(e + 12, t.length);
    out.set(t, at);
    if (n === 'head') headAt = at;
    at += (t.length + 3) & ~3;
  });
  d.setUint32(headAt + 8, (0xb1b0afba - sum(out)) >>> 0);
  return out;
}
function unicodeMap() {
  const rows = Array.from({ length: 256 }, (_, i) => {
      const h = i.toString(16).padStart(2, '0').toUpperCase();
      return `<${h}00> <${h}FF> <${h}00>`;
    }),
    parts = [];
  for (let i = 0; i < rows.length; i += 100) {
    const l = rows.slice(i, i + 100);
    parts.push(`${l.length} beginbfrange\n${l.join('\n')}\nendbfrange`);
  }
  return `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n${parts.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`;
}

/** 一頁有多大（點）：接近 A4 就用 A4，收據照真的紙寬，其他把長邊放成 A4 的高 */
export function paperOf({ w, h, look }) {
  const r = h / w,
    near = (x) => Math.abs(r / x - 1) < 0.03;
  if (near(A4[1] / A4[0])) return A4;
  if (near(A4[0] / A4[1])) return [A4[1], A4[0]];
  if (look === 'receipt' && r > 1.6) {
    const W = Math.min(227, 14000 / r);
    return [W, W * r];
  }
  return r >= 1 ? [A4[1] / r, A4[1]] : [A4[1], A4[1] * r];
}
/** 看不見的字：一行一段，拉到跟原本那行一樣寬 */
function words(lines, k, H) {
  return lines
    .map(([text, x, y, w, h]) => {
      const t = String(text).replace(/\s+/g, ' ').trim();
      if (!t || w < 2 || h < 2) return '';
      if (h > w * 2.2 && t.length > 1) {
        const chars = [...t],
          s = (h * k) / chars.length;
        return chars
          .map(
            (c, i) =>
              `/F ${num(s)} Tf 100 Tz 1 0 0 1 ${num(x * k)} ${num(H - y * k - s * (i + 0.85))} Tm <${hex(c)}> Tj`,
          )
          .join('\n');
      }
      const s = Math.max(1, h * k * 0.86);
      return `/F ${num(s)} Tf ${num((100 * w * k) / (t.length * s))} Tz 1 0 0 1 ${num(x * k)} ${num(H - (y + h * 0.84) * k)} Tm <${hex(t)}> Tj`;
    })
    .filter(Boolean)
    .join('\n');
}
/** pages：[{ jpeg: Uint8Array, w, h, look, lines?: [[字, x, y, w, h]] }] → Uint8Array */
export function scanPDF(pages, { title = '' } = {}) {
  const parts = [],
    at = [];
  let len = 0;
  const put = (v) => {
      const b = typeof v === 'string' ? enc.encode(v) : v;
      parts.push(b);
      len += b.length;
    },
    obj = (n, body, stream) => {
      at[n] = len;
      put(`${n} 0 obj\n${body}\n`);
      if (stream) {
        put('stream\n');
        put(stream);
        put('\nendstream\n');
      }
      put('endobj\n');
    },
    pack = (n, bytes, more = '') => {
      const z = zlibSync(bytes, { level: 6 });
      obj(n, `<< ${more}/Filter /FlateDecode /Length ${z.length} >>`, z);
    };
  const speak = pages.some((p) => p.lines?.length),
    first = speak ? 10 : 4;
  put(new Uint8Array([37, 80, 68, 70, 45, 49, 46, 53, 10, 37, 226, 227, 207, 211, 10]));
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${first + i * 3} 0 R`).join(' ')}] >>`);
  obj(3, `<< /Title <FEFF${hex(title)}> /Producer <FEFF${hex('芝芝')}> >>`);
  if (speak) {
    obj(
      4,
      '<< /Type /Font /Subtype /Type0 /BaseFont /ChizuBlank /Encoding /Identity-H /DescendantFonts [5 0 R] /ToUnicode 8 0 R >>',
    );
    obj(
      5,
      '<< /Type /Font /Subtype /CIDFontType2 /BaseFont /ChizuBlank /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor 6 0 R /DW 1000 /CIDToGIDMap 7 0 R >>',
    );
    obj(
      6,
      '<< /Type /FontDescriptor /FontName /ChizuBlank /Flags 4 /FontBBox [0 -200 1000 800] /ItalicAngle 0 /Ascent 800 /Descent -200 /CapHeight 800 /StemV 80 /FontFile2 9 0 R >>',
    );
    const map = new Uint8Array(131072);
    for (let i = 1; i < map.length; i += 2) map[i] = 1;
    pack(7, map);
    pack(8, enc.encode(unicodeMap()));
    const font = blankFont();
    pack(9, font, `/Length1 ${font.length} `);
  }
  pages.forEach((p, i) => {
    const [W, H] = paperOf(p),
      s = jpegSize(p.jpeg),
      n = first + i * 3,
      k = W / p.w,
      text = p.lines?.length ? `\nBT\n3 Tr\n${words(p.lines, k, H)}\nET` : '';
    obj(
      n,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(W)} ${num(H)}] /Resources << /XObject << /P ${n + 2} 0 R >>${speak ? ' /Font << /F 4 0 R >>' : ''} >> /Contents ${n + 1} 0 R >>`,
    );
    pack(n + 1, enc.encode(`q ${num(W)} 0 0 ${num(H)} 0 0 cm /P Do Q${text}`));
    obj(
      n + 2,
      `<< /Type /XObject /Subtype /Image /Width ${s.w} /Height ${s.h} /ColorSpace /${s.gray ? 'DeviceGray' : 'DeviceRGB'} /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`,
      p.jpeg,
    );
  });
  const start = len;
  put(
    `xref\n0 ${at.length}\n0000000000 65535 f \n${at
      .slice(1)
      .map((o) => String(o).padStart(10, '0') + ' 00000 n \n')
      .join('')}trailer\n<< /Size ${at.length} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${start}\n%%EOF\n`,
  );
  const out = new Uint8Array(len);
  let i = 0;
  for (const b of parts) {
    out.set(b, i);
    i += b.length;
  }
  return out;
}
