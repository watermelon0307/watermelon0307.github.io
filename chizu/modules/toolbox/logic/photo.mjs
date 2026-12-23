// 照片裡藏的資料（EXIF）：看有沒有位置、相機、方向；不重新壓縮就把它拿掉。純函式，吃 JPEG 的位元組。
const ascii = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n)).replace(/\0.*$/s, '').trim();
function* segments(b) { if (b[0] !== 0xff || b[1] !== 0xd8) return; let i = 2; while (i + 4 <= b.length && b[i] === 0xff) { const mark = b[i + 1]; if (mark === 0xda || mark === 0xd9) { yield { mark, start: i, end: b.length }; return; } const size = b[i + 2] * 256 + b[i + 3]; yield { mark, start: i, end: i + 2 + size }; i += 2 + size; } }
export const isJpeg = (b) => b[0] === 0xff && b[1] === 0xd8;
/** → { any, gps, camera, date, orientation } */
export function readExif(b) {
  const out = { any: false, gps: false, camera: '', date: '', orientation: 1 };
  for (const s of segments(b)) {
    if (s.mark < 0xe1 || s.mark > 0xef || s.mark === 0xe2 || s.mark === 0xee) continue; out.any = true;
    if (s.mark !== 0xe1 || ascii(b, s.start + 4, 4) !== 'Exif') continue;
    const at = s.start + 10, little = b[at] === 0x49, v = new DataView(b.buffer, b.byteOffset + at, Math.max(0, s.end - at));
    try {
      const u16 = (o) => v.getUint16(o, little), u32 = (o) => v.getUint32(o, little), dir = (o, fn) => { const n = u16(o); for (let k = 0; k < n; k++) fn(u16(o + 2 + k * 12), o + 2 + k * 12); }, str = (o) => { const n = u32(o + 4); return ascii(b, at + (n > 4 ? u32(o + 8) : o + 8), n); }; let make = '', model = '';
      dir(u32(4), (tag, o) => { if (tag === 0x0112) out.orientation = u16(o + 8); if (tag === 0x010f) make = str(o); if (tag === 0x0110) model = str(o); if (tag === 0x0132) out.date = str(o); if (tag === 0x8825) dir(u32(o + 8), (t) => { if (t === 2 || t === 4) out.gps = true; }); });
      out.camera = model.startsWith(make) ? model : [make, model].filter(Boolean).join(' ');
    } catch { /* 欄位壞掉就當作只知道有 EXIF */ }
  }
  return out;
}
/** 拿掉 EXIF、XMP、註解，色彩描述檔（APP2）和 Adobe 標記留著，畫質完全不變 */
export function stripJpeg(b) { const keep = [b.subarray(0, 2)]; for (const s of segments(b)) if (!((s.mark === 0xe1 || (s.mark >= 0xe3 && s.mark <= 0xed) || s.mark === 0xef || s.mark === 0xfe))) keep.push(b.subarray(s.start, s.end)); const out = new Uint8Array(keep.reduce((n, k) => n + k.length, 0)); let at = 0; for (const k of keep) { out.set(k, at); at += k.length; } return out; }
