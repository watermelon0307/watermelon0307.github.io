// 照片裡藏的資料：什麼時候、用什麼、在哪裡拍的；以及分享前怎麼拿掉。純函式，吃位元組。
const NAMES = { 0x010f: 'make', 0x0110: 'model', 0x0112: 'turn', 0x0132: 'edited', 0x829a: 'shutter', 0x829d: 'f', 0x8827: 'iso', 0x9003: 'at', 0x9011: 'zone', 0x920a: 'mm', 0xa405: 'mm35', 0xa434: 'lens' };
const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

/** 找出 TIFF 開頭的位置：JPEG 有固定的段落；HEIC、WebP、PNG 直接找記號 */
function tiffAt(b) {
  if (b[0] === 0xff && b[1] === 0xd8) for (const s of segments(b)) if (s.id === 0xe1 && word(b, s.at + 4, 6) === 'Exif\0\0') return s.at + 10;
  for (let i = 0; i < Math.min(b.length - 12, 262144); i++) if (b[i] === 0x45 && b[i + 1] === 0x78 && word(b, i, 6) === 'Exif\0\0' && /^(II|MM)$/.test(word(b, i + 6, 2))) return i + 6;
  for (let i = 0; i < Math.min(b.length - 12, 65536); i++) if (b[i] === 0x65 && word(b, i, 4) === 'eXIf') return i + 4;   // PNG
  return -1;
}
const word = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n));
/** JPEG 的段落表，到影像本體為止 */
export function segments(b) {
  const out = []; let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff) { const id = b[i + 1]; if (id === 0xff) { i++; continue; } if (id === 0xda || id === 0xd9) { out.push({ id, at: i, end: b.length }); break; } const n = (b[i + 2] << 8) | b[i + 3]; if (n < 2) break; out.push({ id, at: i, end: i + 2 + n }); i += 2 + n; }
  return out;
}

export function readExif(bytes) {
  const start = tiffAt(bytes); if (start < 0) return {};
  const v = new DataView(bytes.buffer, bytes.byteOffset + start, bytes.length - start), le = word(bytes, start, 2) === 'II', out = {}, u16 = (p) => v.getUint16(p, le), u32 = (p) => v.getUint32(p, le);
  const one = (type, p) => (type === 5 ? u32(p) / (u32(p + 4) || 1) : type === 10 ? v.getInt32(p, le) / (v.getInt32(p + 4, le) || 1) : type === 3 ? u16(p) : type === 4 ? u32(p) : v.getUint8(p));
  function dir(at, each) {
    if (at < 8 || at + 2 > v.byteLength) return; const n = u16(at);
    for (let i = 0; i < n && at + 14 + i * 12 <= v.byteLength; i++) {
      const p = at + 2 + i * 12, tag = u16(p), type = u16(p + 2), count = u32(p + 4), bytes_ = (SIZE[type] || 1) * count, q = bytes_ > 4 ? u32(p + 8) : p + 8; if (q + bytes_ > v.byteLength || count > 4096) continue;
      each(tag, type === 2 || type === 7 ? word(bytes, start + q, count).split('\0')[0].trim() : count === 1 ? one(type, q) : Array.from({ length: count }, (_, k) => one(type, q + k * SIZE[type])), type === 4 ? u32(p + 8) : 0);
    }
  }
  try {
    const more = []; dir(u32(4), (t, x, ptr) => { if (t === 0x8769) more.push(['exif', ptr]); else if (t === 0x8825) more.push(['gps', ptr]); else if (NAMES[t]) out[NAMES[t]] = x; }); const g = {};
    for (const [k, at] of more) dir(at, (t, x) => { if (k === 'gps') g[t] = x; else if (NAMES[t]) out[NAMES[t]] = x; });
    const deg = (a, ref) => (Array.isArray(a) && a.length === 3 && a.every(Number.isFinite) ? (a[0] + a[1] / 60 + a[2] / 3600) * (/[SW]/i.test(ref) ? -1 : 1) : null), lat = deg(g[2], g[1]), lng = deg(g[4], g[3]);
    if (lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng)) { out.lat = +lat.toFixed(6); out.lng = +lng.toFixed(6); }
  } catch { /* 資料壞了就當作沒有 */ }
  return out;
}
/** '2026:12:20 18:03:11' ＋時區 → ISO；沒寫時區就當作這台裝置的時區 */
export function shotAt(x) {
  const m = /^(\d{4})[:/-](\d\d)[:/-](\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?/.exec(x.at || ''); if (!m || +m[1] < 1900 || !+m[2] || !+m[3]) return null;
  const zone = /^[+-]\d\d:\d\d$/.test(x.zone || '') ? x.zone : zoneOf(new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5])); return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] || '00'}${zone}`;
}
export function zoneOf(d) { const n = -d.getTimezoneOffset(), a = Math.abs(n), p = (k) => String(Math.floor(k)).padStart(2, '0'); return `${n < 0 ? '-' : '+'}${p(a / 60)}:${p(a % 60)}`; }
/** 一行看得懂的相機資料 */
export function cameraLine(c) {
  if (!c) return ''; const make = String(c.make || '').split(' ')[0], model = String(c.model || ''), body = model.toLowerCase().startsWith(make.toLowerCase()) ? model : [make, model].filter(Boolean).join(' ');
  const s = c.shutter > 0 ? (c.shutter < 0.4 ? `1/${Math.round(1 / c.shutter)} 秒` : `${+c.shutter.toFixed(1)} 秒`) : ''; return [body, c.mm35 || c.mm ? `${Math.round(c.mm35 || c.mm)}mm` : '', c.f ? `f/${+c.f.toFixed(1)}` : '', s, c.iso ? `ISO ${c.iso}` : ''].filter(Boolean).join('・');
}

/** JPEG 拿掉地點、時間、相機、縮圖與編修紀錄，畫質一點都不動；只留「哪邊朝上」，不然照片會躺著 */
export function stripJpeg(b) {
  const list = segments(b); if (!(b[0] === 0xff && b[1] === 0xd8) || !list.length || ![0xda].includes(list.at(-1).id)) return null;
  const turn = readExif(b).turn, parts = [b.subarray(0, 2)]; if (turn > 1 && turn < 9) parts.push(turnTag(turn));
  for (const s of list) { if ([0xe1, 0xed, 0xfe].includes(s.id) || (s.id === 0xe2 && word(b, s.at + 4, 3) === 'MPF')) continue; parts.push(b.subarray(s.at, s.id === 0xda ? imageEnd(b, s.at) : s.end)); }
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out;
}
/** 影像本體到哪裡為止。有些手機會在後面接第二張圖，那一張自己也帶著地點，要一起拿掉 */
function imageEnd(b, at) {
  let i = at + 2 + ((b[at + 2] << 8) | b[at + 3]);
  for (; i + 1 < b.length; i++) { if (b[i] !== 0xff) continue; const m = b[i + 1]; if (m === 0 || m === 0xff || (m >= 0xd0 && m <= 0xd7)) continue; if (m === 0xd9) return i + 2; i += 1 + ((b[i + 2] << 8) | b[i + 3]); }
  return b.length;
}
const turnTag = (n) => Uint8Array.from([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, n, 0, 0, 0, 0, 0, 0]);
