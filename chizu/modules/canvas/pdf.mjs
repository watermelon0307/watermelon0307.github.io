// 最小的 PDF：一頁一張 JPEG（純函式）。pages：[{ jpeg:Uint8Array, w, h }]，w、h 是畫布上的大小（px）。
const enc = new TextEncoder(), hex16 = (s) => 'FEFF' + [...String(s)].flatMap((ch) => { const c = ch.codePointAt(0); return c > 0xffff ? [0xd800 + ((c - 0x10000) >> 10), 0xdc00 + ((c - 0x10000) & 0x3ff)] : [c]; }).map((u) => u.toString(16).padStart(4, '0')).join('').toUpperCase();
/** JPEG 自己寫的寬高（影像物件一定要填對） */
export function jpegSize(b) { for (let i = 2; i < b.length - 9;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8], gray: b[i + 9] === 1 }; if (m === 0xff) { i++; continue; } if ((m >= 0xd0 && m <= 0xd9) || m === 1) { i += 2; continue; } i += 2 + ((b[i + 2] << 8) | b[i + 3]); } throw new Error('不是 JPEG'); }
export function makePDF(pages, { title = '' } = {}) {
  const parts = [], at = []; let len = 0;
  const put = (v) => { const b = typeof v === 'string' ? enc.encode(v) : v; parts.push(b); len += b.length; }, obj = (n, body, stream) => { at[n] = len; put(`${n} 0 obj\n${body}\n`); if (stream) { put('stream\n'); put(stream); put('\nendstream\n'); } put('endobj\n'); };
  put('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}] >>`); obj(3, `<< /Title <${hex16(title)}> >>`);
  pages.forEach((p, i) => {
    // 96 dpi 的畫面換成 72 點；PDF 一頁最大 14400 點
    const k = Math.min(0.75, 14400 / p.w, 14400 / p.h), w = (p.w * k).toFixed(2), h = (p.h * k).toFixed(2), n = 4 + i * 3, s = jpegSize(p.jpeg), draw = enc.encode(`q ${w} 0 0 ${h} 0 0 cm /P Do Q`);
    obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /P ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    obj(n + 1, `<< /Length ${draw.length} >>`, draw); obj(n + 2, `<< /Type /XObject /Subtype /Image /Width ${s.w} /Height ${s.h} /ColorSpace /${s.gray ? 'DeviceGray' : 'DeviceRGB'} /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`, p.jpeg);
  });
  const start = len, count = at.length;
  put(`xref\n0 ${count}\n0000000000 65535 f \n${at.slice(1).map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  const out = new Uint8Array(len); let i = 0; for (const b of parts) { out.set(b, i); i += b.length; }
  return out;
}
