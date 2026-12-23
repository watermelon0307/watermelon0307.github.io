// 檔名 → 種類、MIME。嵌入語法 ![[檔案]] 只寫檔名，圖片、錄音、影片、文件要靠副檔名分。

const KINDS = {
  image: 'png jpg jpeg jfif gif webp avif bmp svg ico heic heif tif tiff apng',
  audio: 'mp3 wav m4a ogg oga opus flac aac 3gp weba amr caf aif aiff mid',
  video: 'mp4 webm mov mkv ogv m4v avi mpg mpeg',
  file: 'pdf doc docx odt rtf xls xlsx ods csv tsv ppt pptx odp pages numbers key zip 7z rar tar gz epub mobi azw3 txt json xml yaml yml html htm canvas base psd ai sketch fig ttf otf woff woff2 stl obj glb gltf ics vcf srt vtt lrc'
};
const MIMES = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', svg: 'image/svg+xml',
  ico: 'image/x-icon', heic: 'image/heic', heif: 'image/heif', tif: 'image/tiff', tiff: 'image/tiff', apng: 'image/apng', emf: 'image/x-emf', wmf: 'image/x-wmf',
  mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', aac: 'audio/aac', '3gp': 'audio/3gpp', weba: 'audio/webm', amr: 'audio/amr', aif: 'audio/aiff', aiff: 'audio/aiff', caf: 'audio/x-caf', mid: 'audio/midi',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska', ogv: 'video/ogg', m4v: 'video/mp4', avi: 'video/x-msvideo', mpg: 'video/mpeg', mpeg: 'video/mpeg',
  pdf: 'application/pdf', zip: 'application/zip', epub: 'application/epub+zip', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', tsv: 'text/tab-separated-values', json: 'application/json', canvas: 'application/json', html: 'text/html', htm: 'text/html', xml: 'application/xml', ics: 'text/calendar',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
};
const KIND_OF = new Map(Object.entries(KINDS).flatMap(([kind, list]) => list.split(' ').map((ext) => [ext, kind])));

// 網址去掉 ?參數 與 #段落；單純的檔名不能去，檔名可以有 # 與 ?
const bare = (s) => (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(s) ? s.replace(/[?#].*$/s, '') : s);
export function extOf(name) {
  const m = /[^\\/]\.([A-Za-z0-9]{1,8})$/.exec(bare(String(name ?? '').trim()));
  return m ? m[1].toLowerCase() : '';
}
// 'image' | 'audio' | 'video' | 'file' | null（認不出來：多半是筆記名稱）
export const mediaKind = (name) => KIND_OF.get(extOf(name)) || null;
export const mimeOf = (name) => MIMES[extOf(name)] || 'application/octet-stream';

export function fileName(path) {
  const s = bare(String(path ?? '')).replace(/[\\/]+$/, ''), last = s.slice(Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\')) + 1);
  if (!/%[0-9a-f]{2}/i.test(last)) return last;
  try { return decodeURIComponent(last); } catch { return last; }
}

// 內容開頭幾個位元組 → 圖片種類。Word、EPUB 裡的圖常常副檔名是錯的
export function sniffImage(b) {
  const is = (...x) => x.every((v, i) => b[i] === v), text = (i, s) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
  if (!b || b.length < 12) return null;
  if (is(0x89, 0x50, 0x4E, 0x47)) return 'image/png';
  if (is(0xFF, 0xD8, 0xFF)) return 'image/jpeg';
  if (text(0, 'GIF8')) return 'image/gif';
  if (text(0, 'RIFF') && text(8, 'WEBP')) return 'image/webp';
  if (text(4, 'ftypavif') || text(4, 'ftypavis')) return 'image/avif';
  if (text(4, 'ftyphei') || text(4, 'ftypmif1')) return 'image/heic';
  if (text(0, 'BM')) return 'image/bmp';
  if (is(0x49, 0x49, 0x2A, 0) || is(0x4D, 0x4D, 0, 0x2A)) return 'image/tiff';
  if (is(0xD7, 0xCD, 0xC6, 0x9A)) return 'image/x-wmf';
  if (is(1, 0, 0, 0) && text(40, ' EMF')) return 'image/x-emf';
  let head = ''; for (let i = 0; i < Math.min(b.length, 300); i++) head += String.fromCharCode(b[i]);
  return /<svg[\s>]/i.test(head) ? 'image/svg+xml' : null;
}
const EXT_OF_MIME = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif', 'image/bmp': 'bmp', 'image/svg+xml': 'svg', 'image/tiff': 'tiff', 'image/heic': 'heic', 'image/x-icon': 'ico', 'image/x-emf': 'emf', 'image/x-wmf': 'wmf' };
export const extOfMime = (mime) => EXT_OF_MIME[String(mime || '').toLowerCase().split(';')[0].trim()] || Object.keys(MIMES).find((k) => MIMES[k] === mime) || 'bin';

// 圖片原始尺寸（像素）；讀不出來回 null。Word 要自己算好長寬才不會變形
export function imageSize(b) {
  const be = (i, n) => { let v = 0; for (let k = 0; k < n; k++) v = v * 256 + b[i + k]; return v; }, le = (i, n) => { let v = 0; for (let k = n - 1; k >= 0; k--) v = v * 256 + b[i + k]; return v; };
  const ok = (w, h) => (w > 0 && h > 0 && w < 1e6 && h < 1e6 ? { w, h } : null);
  switch (sniffImage(b)) {
    case 'image/png': return ok(be(16, 4), be(20, 4));
    case 'image/gif': return ok(le(6, 2), le(8, 2));
    case 'image/bmp': return ok(le(18, 4), Math.abs(le(22, 4) | 0));
    case 'image/jpeg': return jpegSize(b, be, ok);
    case 'image/webp': {
      const kind = String.fromCharCode(b[12], b[13], b[14], b[15]);
      if (kind === 'VP8X') return ok(1 + le(24, 3), 1 + le(27, 3));
      if (kind === 'VP8L') { const v = le(21, 4); return ok(1 + (v & 0x3FFF), 1 + ((v >>> 14) & 0x3FFF)); }
      return ok(le(26, 2) & 0x3FFF, le(28, 2) & 0x3FFF);
    }
    case 'image/svg+xml': return svgSize(b);
    default: return null;
  }
}
// 手機直拍的照片常常存成橫的再加旋轉記號（EXIF 5–8），長寬要對調
function jpegSize(b, be, ok) {
  let turned = false;
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xFF) { i++; continue; }
    const m = b[i + 1];
    if (m === 0xFF || (m >= 0xD0 && m <= 0xD9) || m === 1) { i += m === 0xFF ? 1 : 2; continue; }
    const len = be(i + 2, 2);
    if (m === 0xE1) turned = exifTurned(b.subarray(i + 4, i + 2 + len));
    if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) { const h = be(i + 5, 2), w = be(i + 7, 2); return turned ? ok(h, w) : ok(w, h); }
    i += 2 + len;
  }
  return null;
}
function exifTurned(e) {
  if (e.length < 20 || e[0] !== 0x45 || e[1] !== 0x78) return false;
  const little = e[6] === 0x49, u = (i, n) => { let v = 0; for (let k = 0; k < n; k++) v = v * 256 + e[6 + i + (little ? n - 1 - k : k)]; return v; };
  const at = u(4, 4), count = u(at, 2);
  for (let k = 0; k < count && 6 + at + 2 + k * 12 + 12 <= e.length; k++) if (u(at + 2 + k * 12, 2) === 0x0112) return u(at + 2 + k * 12 + 8, 2) >= 5;
  return false;
}
function svgSize(b) {
  let s = ''; for (let i = 0; i < Math.min(b.length, 2000); i++) s += String.fromCharCode(b[i]);
  const tag = /<svg\b[^>]*>/i.exec(s)?.[0] || '', num = (k) => { const m = new RegExp(`\\s${k}\\s*=\\s*["']\\s*([\\d.]+)(?:px)?\\s*["']`, 'i').exec(tag); return m ? Math.round(+m[1]) : 0; };
  if (num('width') && num('height')) return { w: num('width'), h: num('height') };
  const v = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(tag);
  return v ? { w: Math.round(+v[1]), h: Math.round(+v[2]) } : null;
}
