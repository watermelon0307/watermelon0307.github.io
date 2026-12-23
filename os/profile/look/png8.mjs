// 把畫布存成 256 色、帶透明度的 PNG：頭像框和去背表情才塞得進大小限制。
// iPhone 的 Safari 不能輸出 WebP，瀏覽器自己做的 PNG 又是全彩的，常常超過好幾倍，所以自己編。
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n; });
const crc = (u) => { let c = -1; for (const b of u) c = TABLE[(c ^ b) & 255] ^ c >>> 8; return (c ^ -1) >>> 0; };
const chunk = (type, data) => { const u = new Uint8Array(data.length + 12), v = new DataView(u.buffer); v.setUint32(0, data.length); for (let i = 0; i < 4; i++) u[4 + i] = type.charCodeAt(i); u.set(data, 8); v.setUint32(data.length + 8, crc(u.subarray(4, data.length + 8))); return u; };
const zip = async (u) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());

/** 取色：相近的顏色先併成一格，再一直把「最花」的那一盒對半切，直到剩 n 盒 */
function palette(px, n) {
  const bin = new Map(), key = (i) => px[i + 3] < 6 ? 0 : (px[i] >> 3) << 14 | (px[i + 1] >> 3) << 9 | (px[i + 2] >> 3) << 4 | px[i + 3] >> 4;
  for (let i = 0; i < px.length; i += 4) { const k = key(i); let b = bin.get(k); if (!b) bin.set(k, b = [0, 0, 0, 0, 0, k]); const a = px[i + 3]; b[0] += px[i] * a; b[1] += px[i + 1] * a; b[2] += px[i + 2] * a; b[3] += a; b[4]++; }
  const cells = [...bin.values()].filter((b) => b[5]).map(([r, g, b, a, c, k]) => ({ v: [r / a, g / a, b / a, a / c], c, k })), spread = (list) => { let at = 0, worst = -1; for (let d = 0; d < 4; d++) { let s = 0, q = 0, w = 0; for (const x of list) { s += x.v[d] * x.c; q += x.v[d] ** 2 * x.c; w += x.c; } const e = q - s * s / w; if (e > worst) { worst = e; at = d; } } return [worst, at]; };
  const boxes = cells.length ? [{ list: cells, s: spread(cells) }] : [];
  while (boxes.length < n) { let i = -1; boxes.forEach((b, j) => { if (b.list.length > 1 && (i < 0 || b.s[0] > boxes[i].s[0])) i = j; }); if (i < 0) break; const { list, s: [, d] } = boxes[i]; list.sort((p, q) => p.v[d] - q.v[d]); let half = list.reduce((t, x) => t + x.c, 0) / 2, m = 0; while (m < list.length - 1 && half > 0) half -= list[m++].c; m = Math.min(list.length - 1, Math.max(1, m)); const a = list.slice(0, m), b = list.slice(m); boxes.splice(i, 1, { list: a, s: spread(a) }, { list: b, s: spread(b) }); }
  const index = new Map([[0, 0]]), colours = [[0, 0, 0, 0]]; for (const { list } of boxes) { let w = 0, m = [0, 0, 0, 0]; for (const x of list) { w += x.c; m = m.map((s, d) => s + x.v[d] * x.c); index.set(x.k, colours.length); } colours.push(m.map((s) => Math.round(s / w))); }
  return { colours, at: (i) => index.get(key(i)) };
}
/** 畫布 → PNG（Blob）。colours 最多 256 */
export async function png8(canvas, colours = 256) {
  const { width: w, height: h } = canvas, px = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data; if (!('CompressionStream' in window)) return new Promise((ok) => canvas.toBlob(ok, 'image/png'));
  const p = palette(px, colours - 1), raw = new Uint8Array((w + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw[y * (w + 1) + 1 + x] = p.at((y * w + x) * 4);
  const head = new Uint8Array(13), v = new DataView(head.buffer); v.setUint32(0, w); v.setUint32(4, h); head[8] = 8; head[9] = 3;
  return new Blob([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', head), chunk('PLTE', Uint8Array.from(p.colours.flatMap((c) => c.slice(0, 3)))), chunk('tRNS', Uint8Array.from(p.colours.map((c) => c[3]))), chunk('IDAT', await zip(raw)), chunk('IEND', new Uint8Array(0))], { type: 'image/png' });
}
/** draw(邊長) 畫出畫布；太大就換小一點的邊長、少一點的顏色，直到不超過 bytes */
export async function fit(draw, bytes, sides) { let b; for (const [side, colours] of sides) { b = await png8(await draw(side), colours); if (b.size <= bytes) return b; } throw new Error('這張圖太複雜，存不進去。換一張簡單一點的'); }
