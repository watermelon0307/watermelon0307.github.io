// 檔案的種類：清單的圖示、篩選、預覽要用哪一種看法，全部看這一份。不碰畫面，可以在 Node 測。
import { extOf, extOfMime } from '../../fmt/media.mjs';

const T = (id, name, icon, tone, view, exts) => ({ id, name, icon, tone, view, exts: exts.split(' ') });
export const TYPES = [
  T('image', '圖片', 'image', 'sea', 'image', 'jpg jpeg jfif png gif webp avif bmp svg ico heic heif tif tiff'),
  T('design', '設計檔', 'layers', 'strawberry', 'info', 'psd psb ai sketch fig xd clip procreate kra afdesign afphoto indd eps cdr'),
  T('video', '影片', 'clapperboard', 'taro', 'video', 'mp4 mov m4v webm mkv avi wmv flv ogv mpg mpeg 3gp mts'),
  T('audio', '聲音', 'audio-lines', 'taro', 'audio', 'mp3 wav m4a aac ogg oga opus flac weba wma aiff amr mid'),
  T('pdf', 'PDF', 'file-text', 'red', 'pdf', 'pdf'),
  T('doc', '文件', 'file-text', 'sea', 'info', 'docx doc odt rtf pages'),
  T('sheet', '試算表', 'file-spreadsheet', 'matcha', 'info', 'xlsx csv tsv xls ods numbers'),
  T('slide', '簡報', 'presentation', 'caramel', 'info', 'pptx ppt odp key'),
  T('text', '文字', 'file-text', 'gray', 'text', 'txt md markdown log srt vtt ass lrc ics opml tex'),
  T('book', '電子書', 'book-open', 'caramel', 'info', 'epub mobi azw3 fb2 cbz'),
  T('code', '程式碼', 'file-code', 'cocoa', 'text', 'js mjs cjs jsx ts tsx json jsonc yaml yml toml ini xml html htm css scss less py rb php java kt swift c h cpp hpp cs go rs sh bat ps1 sql lua dart r vue svelte env conf'),
  T('archive', '壓縮檔', 'file-archive', 'cocoa', 'info', 'zip 7z rar tar gz tgz bz2 xz chizu'),
  T('model', '3D 模型', 'box', 'cheese', 'info', 'glb gltf obj stl fbx blend dae 3ds ply usdz max ma mb vrm'),
  T('font', '字型', 'type', 'gray', 'font', 'ttf otf ttc woff woff2'),
  T('other', '其他', 'file', 'gray', 'info', '')
];
const BY_ID = new Map(TYPES.map((t) => [t.id, t])), BY_EXT = new Map(TYPES.flatMap((t) => t.exts.filter(Boolean).map((e) => [e, t.id])));
// 有些格式同一類裡看法不一樣
const VIEW = { md: 'md', markdown: 'md', csv: 'table', tsv: 'table', xlsx: 'table', docx: 'docx', zip: 'zip', chizu: 'zip', epub: 'epub', psd: 'psd', psb: 'psd', glb: 'model', gltf: 'model', obj: 'model', stl: 'model', vrm: 'model' };
export const typeInfo = (id) => BY_ID.get(id) || BY_ID.get('other');

/** 副檔名優先（很多系統給的 mime 是空的或亂給），認不得再看 mime */
export function typeOf(name, mime = '') {
  const e = extOf(name); if (BY_EXT.has(e)) return BY_EXT.get(e);
  const m = String(mime).toLowerCase(), byMime = /^(image|video|audio|font)\//.exec(m)?.[1]; if (byMime) return byMime;
  if (m === 'application/pdf') return 'pdf'; const guess = m && extOfMime(m); if (guess && BY_EXT.has(guess)) return BY_EXT.get(guess);
  return /^text\//.test(m) ? 'text' : 'other';
}
export const extFor = (name, mime) => extOf(name) || (mime && mime !== 'application/octet-stream' ? extOfMime(mime).replace(/^bin$/, '') : '');
export const viewFor = (name, mime) => VIEW[extFor(name, mime)] || typeInfo(typeOf(name, mime)).view;

/** 左邊那幾個大類 */
// 顏色標記。記的是主題色的名字，換主題、換夜晚都跟著變
export const MARKS = [['strawberry', '粉紅'], ['caramel', '橘'], ['cheese', '黃'], ['matcha', '綠'], ['sea', '藍'], ['taro', '紫'], ['gray', '灰']], markName = (k) => MARKS.find(([x]) => x === k)?.[1] || '';
/** 手機、電腦自己取的截圖檔名 */
export const isShot = (r) => r.type === 'image' && /screen[ _-]?shot|scrnshot|截圖|螢幕(?:擷取|截圖|快照)|屏幕|擷取畫面|snipaste|cleanshot/i.test(r.name);
export const PLACES = { images: ['image', 'design'], av: ['video', 'audio'], docs: ['pdf', 'doc', 'sheet', 'slide', 'text', 'book'] };
export const splitName = (name) => { const s = String(name || ''), e = extOf(s); return e && s.length > e.length + 1 && s.slice(-e.length).toLowerCase() === e ? [s.slice(0, -(e.length + 1)), s.slice(-e.length)] : [s, '']; };

export function sizeText(n) {
  n = Number(n) || 0; if (n < 1000) return `${n} B`; const U = ['KB', 'MB', 'GB', 'TB']; let i = -1; while (n >= 999.5 && i < 3) { n /= 1000; i++; }
  return `${n < 9.95 && i > 0 ? n.toFixed(1).replace(/\.0$/, '') : Math.round(n)} ${U[Math.max(0, i)]}`;
}
export const secondsText = (s) => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, p = (v) => String(v).padStart(2, '0'); return h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`; };
