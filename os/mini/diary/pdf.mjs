// 把一張一張的 JPEG 裝成一份 PDF。只做這件事，所以不用另外載入函式庫。
const enc = new TextEncoder(), hex = (t) => 'FEFF' + [...t].flatMap((c) => c.split('')).map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('').toUpperCase();
/** pages：[{ jpeg: Uint8Array, w, h（圖片的點數） }]；size：一頁多大（點，1/72 英吋），預設 A5 */
export function pdf(pages, { title = '', size = [419.53, 595.28] } = {}) {
  const parts = [], at = [0]; let n = 0; const put = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); n += b.length; }, obj = (i, ...body) => { at[i] = n; put(i + ' 0 obj\n'); body.forEach(put); put('\nendobj\n'); };
  const [W, H] = size, kid = (i) => 4 + i * 3; put('%PDF-1.4\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
  obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => kid(i) + ' 0 R').join(' ')}]>>`); obj(3, `<</Title<${hex(title)}>/Producer(WARMTH)>>`);
  pages.forEach((p, i) => {
    const k = Math.min(W / p.w, H / p.h), full = Math.abs(W / p.w - H / p.h) < k * .01, w = (full ? W : p.w * k).toFixed(2), h = (full ? H : p.h * k).toFixed(2), draw = `q ${w} 0 0 ${h} ${((W - w) / 2).toFixed(2)} ${(H - h).toFixed(2)} cm /I Do Q`;
    obj(kid(i), `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</XObject<</I ${kid(i) + 2} 0 R>>>>/Contents ${kid(i) + 1} 0 R>>`);
    obj(kid(i) + 1, `<</Length ${draw.length}>>stream\n${draw}\nendstream`);
    obj(kid(i) + 2, `<</Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.jpeg.length}>>stream\n`, p.jpeg, '\nendstream');
  });
  const start = n; put(`xref\n0 ${at.length}\n0000000000 65535 f \n` + at.slice(1).map((x) => String(x).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<</Size ${at.length}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
