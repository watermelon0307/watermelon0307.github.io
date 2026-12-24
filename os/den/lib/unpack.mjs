// 讀一個檔案：認編碼（UTF-8、UTF-16、Big5、GB18030、Shift_JIS）、解 .gz 和 .zip（MyAnimeList、Letterboxd、Trakt 匯出的都是壓縮檔）。都在這台裝置上做，不上傳。
const COMMON = new Set([...'的一是不在有人我這这中大來来上個个國国到說说們们為为子和你地出道也時时年得就那要下以生會会自著着去之過过家學学對对可里后後小麼么心多天而能好都然沒没日於于起成事只作想看樣样現现前手開开動动漫畫画影集季部話话完評评分名稱称狀态態進进度']);   // lint-ok 拿來猜編碼的常用字，不是介面文字
/** 哪個編碼讀起來最像人寫的字 */
export function decode(buf) {
  const b = new Uint8Array(buf); if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b); if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  if (b.length > 40 && b[1] === 0 && b[3] === 0) return new TextDecoder('utf-16le').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { /* 不是 UTF-8 */ }
  const some = b.subarray(0, 60000), score = (enc) => { let t; try { t = new TextDecoder(enc).decode(some); } catch { return [-1e9, enc]; } let n = 0; for (const c of t) { const u = c.codePointAt(0); if (u === 0xfffd) n -= 12; else if (u >= 0xe000 && u < 0xf900) n -= 6; else if (COMMON.has(c)) n += 4; else if (u >= 0x3041 && u < 0x3100) n += 2; else if (u >= 0x4e00 && u < 0xa000) n += 0.5; else if (u >= 0xff61 && u < 0xffa0) n -= 2; } return [n, enc]; };
  const [, best] = ['big5', 'gb18030', 'shift_jis'].map(score).sort((x, y) => y[0] - x[0])[0]; return new TextDecoder(best).decode(b);
}
/** 解壓縮。解到一半發現太大就停：有些壓縮檔會長到幾百倍 */
async function inflate(bytes, how, max = SIZE) {
  if (!('DecompressionStream' in globalThis)) throw new Error('這台裝置解不開壓縮檔，先解壓縮再選裡面的檔案'); const r = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(how)).getReader(), got = []; let n = 0, at = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > max) { r.cancel().catch(() => {}); throw new Error('檔案太大了，最多 20 MB'); } got.push(value); }
  const out = new Uint8Array(n); for (const x of got) { out.set(x, at); at += x.length; } return out;
}
const LIST = /\.(?:csv|tsv|json|xml|txt|md)$/i, SIZE = 20e6;
async function unzip(b, name) {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength); let e = b.length - 22; while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('這個壓縮檔打不開，先解壓縮再選裡面的檔案');
  const out = []; let at = d.getUint32(e + 16, true), room = SIZE; for (let i = d.getUint16(e + 10, true); i > 0 && at + 46 <= b.length && d.getUint32(at, true) === 0x02014b50; i--) {
    const how = d.getUint16(at + 10, true), size = d.getUint32(at + 20, true), full = d.getUint32(at + 24, true), n = d.getUint16(at + 28, true), file = new TextDecoder().decode(b.subarray(at + 46, at + 46 + n)), head = d.getUint32(at + 42, true); at += 46 + n + d.getUint16(at + 30, true) + d.getUint16(at + 32, true);
    if (!LIST.test(file) || /(?:^|\/)[._]|__MACOSX/.test(file) || full > room || head + 30 > b.length) continue; const from = head + 30 + d.getUint16(head + 26, true) + d.getUint16(head + 28, true), raw = b.subarray(from, from + size); const got = how === 8 ? await inflate(raw, 'deflate-raw', room) : how === 0 ? raw : null; if (!got) continue; room -= got.length; out.push({ name: file.split('/').pop(), text: decode(got) });
  }
  if (!out.length) throw new Error('「' + name + '」裡沒有讀得懂的檔案'); return out;
}
/** 檔案 → [{ name, text }]；壓縮檔會有好幾個 */
export async function unpack(file) {
  if (file.size > SIZE) throw new Error('檔案太大了，最多 20 MB'); const b = new Uint8Array(await file.arrayBuffer()), name = file.name || '';
  if (b[0] === 0x1f && b[1] === 0x8b) return [{ name: name.replace(/\.gz$/i, ''), text: decode(await inflate(b, 'gzip')) }];
  if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 3) { if (/\.(?:xlsx|numbers|docx)$/i.test(name)) throw new Error('先另存成 CSV 再選，這種檔案讀不了'); return unzip(b, name); }
  if (b[0] === 0x25 && b[1] === 0x50) throw new Error('PDF 讀不了，截圖或複製文字貼上來'); return [{ name, text: decode(b) }];
}
