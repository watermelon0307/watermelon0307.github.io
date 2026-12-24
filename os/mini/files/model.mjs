// 檔案庫的資料怎麼算。不碰畫面，在 node 裡也能跑。
//   folder   抽屜：title、parent（抽屜裡的夾子）、pos、data { tone }
//   file     檔案：title＝名字（不含副檔名）、parent＝放在哪個抽屜、body＝備註；標記 star
//   version  檔案的一版：parent＝檔案，title＝原本的檔名，body＝這一版改了什麼，
//            data { m:種類, s:大小, p:[每一段的編號], t:縮圖, w, h, d:秒數, v:波形, c:頁數, x:開頭幾行, f:指紋 }
// 內容都在 version，只有放的人改得到；file 只有名字、位置、備註，大家都能整理。
import { loops } from '../notes/loops.mjs';

export const DEEP = 3;                    // 抽屜裡最多再分兩層
export const MOST = 20 * 1024 * 1024;     // 一個檔案最大
export const ROOM = 200 * 1024 * 1024;    // 一個聊天室的共享空間。伺服器算的是編碼後的長度，比檔案本身多三分之一
export const real = (coded) => Math.round(coded * .75);

const words = (s) => s.split(' ');
const EXT = {
  image: words('jpg jpeg png gif webp avif heic heif bmp tif tiff svg psd ai raw dng ico'),
  doc: words('pdf doc docx xls xlsx xlsm ppt pptx txt md markdown csv tsv json rtf pages numbers key odt ods odp epub html htm xhtml xml yaml yml log ics vcf srt ass vtt tex js mjs ts jsx tsx css py java c h cpp go rs rb php sql sh ini toml'),
  sound: words('mp3 m4a aac wav ogg oga opus flac wma mid midi amr caf aif aiff'),
  film: words('mp4 m4v mov webm mkv avi 3gp mpg mpeg')
};
export const GROUPS = [['image', '圖片'], ['doc', '文件'], ['sound', '聲音'], ['film', '影片'], ['other', '其他']];
export const TONE = { image: 't2', doc: 't0', sound: 't4', film: 't5', other: 't7' };
const NAME = { pdf: 'PDF', doc: 'Word', docx: 'Word', pages: 'Pages', odt: '文件', xls: 'Excel', xlsx: 'Excel', xlsm: 'Excel', numbers: 'Numbers', ods: '試算表', csv: '表格', tsv: '表格', ppt: '簡報', pptx: '簡報', key: '簡報', odp: '簡報', txt: '文字', md: 'Markdown', markdown: 'Markdown', epub: '電子書', html: '網頁', htm: '網頁', svg: '向量圖', zip: '壓縮檔', rar: '壓縮檔', '7z': '壓縮檔', gz: '壓縮檔', tar: '壓縮檔', srt: '字幕', ass: '字幕', vtt: '字幕', ics: '行事曆', vcf: '名片' };
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', heic: 'image/heic', heif: 'image/heif', bmp: 'image/bmp', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', '3gp': 'video/3gpp', pdf: 'application/pdf', zip: 'application/zip' };
const VIEW = { pdf: 'pdf', docx: 'word', xlsx: 'table', xlsm: 'table', csv: 'table', tsv: 'table', md: 'note', markdown: 'note', zip: 'zip' };
const PLAIN = new Set(words('txt json rtf xml yaml yml log ics vcf srt ass vtt tex js mjs ts jsx tsx css py java c h cpp go rs rb php sql sh ini toml').filter((x) => x !== 'rtf'));
const SEEN = new Set(words('jpg jpeg png gif webp avif heic heif bmp'));
const RISK = new Set(words('exe msi bat cmd com scr ps1 vbs js mjs jar apk ipa dmg pkg app sh lnk reg iso html htm xhtml svg hta docm xlsm pptm'));

/** 檔名拆成名字和副檔名（tar.gz 算一個） */
export function split(name) { const m = /^(.+?)\.((?:tar\.)?[A-Za-z0-9]{1,10})$/.exec(String(name || '')); return m ? [m[1], m[2]] : [String(name || ''), '']; }
/** 這是什麼：{ ext, group, tone, label, view, risk }。view 是空的＝不能直接看，只能下載 */
export function look(name, mime = '') {
  const ext = split(name)[1].toLowerCase(), last = ext.split('.').pop(); let group = Object.keys(EXT).find((g) => EXT[g].includes(last)) || '';
  if (!group) group = /^image\//.test(mime) ? 'image' : /^audio\//.test(mime) ? 'sound' : /^video\//.test(mime) ? 'film' : /^text\/|pdf|word|sheet|presentation/.test(mime) ? 'doc' : 'other';
  const view = VIEW[last] || (PLAIN.has(last) ? 'text' : SEEN.has(last) ? 'image' : group === 'sound' ? 'sound' : group === 'film' ? 'film' : '');
  return { ext: last, group, tone: TONE[group], label: NAME[last] || (group === 'film' ? '影片' : last ? last.toUpperCase() : '檔案'), view, risk: RISK.has(last) };
}
/** 只有這幾種可以當成網頁認得的東西打開；其他一律當成單純的資料，點了也不會執行 */
export const mimeOf = (name) => MIME[split(name)[1].toLowerCase()] || 'application/octet-stream';

/** 檔名洗乾淨：不能有路徑、控制字元、會把字倒過來的符號（photo_gpj.exe 那種騙法） */
export function clean(name, max = 110) {
  let s = String(name || '').normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '');
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s)) s = '_' + s;
  const [base, ext] = split(s), cut = [...base].slice(0, Math.max(1, max - ext.length - 1)).join('').trim();
  return cut ? cut + (ext ? '.' + ext : '') : '沒有名字的檔案' + (ext ? '.' + ext : '');
}
/** 太長的檔名從中間省略：開頭和結尾（版本、副檔名）都看得到 → [前面, 後面] */
export function middle(name) { const all = [...String(name || '')]; if (all.length < 14) return [all.join(''), '']; const ext = split(name)[1].length + 1, n = Math.min(11, Math.max(6, ext + 4)); return [all.slice(0, -n).join(''), all.slice(-n).join('')]; }
export const size = (n) => (n >= 1048576 * 99.5 ? Math.round(n / 1048576) + ' MB' : n >= 1048576 * .95 ? (n / 1048576).toFixed(1).replace(/\.0$/, '') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

/** 別人放進來的資料不一定乖：型別不對的就當作沒有，畫面才不會因為一筆壞的整頁打不開 */
const num = (x, most = 1e12) => (typeof x === 'number' && x >= 0 && x <= most ? x : undefined), str = (x, n) => (typeof x === 'string' ? x.slice(0, n) : undefined);
export function tidy(d = {}) { return { m: str(d.m, 100) || '', s: num(d.s) || 0, p: Array.isArray(d.p) ? d.p.filter((x) => typeof x === 'string').slice(0, 60) : [], t: str(d.t, 40), w: num(d.w, 1e5) || undefined, h: d.w ? num(d.h, 1e5) || undefined : undefined, d: num(d.d, 1e6), v: Array.isArray(d.v) && d.v.length ? d.v.slice(0, 96).map((x) => Math.min(1, num(x) || 0)) : undefined, c: num(d.c, 1e6), x: str(d.x, 600), f: str(d.f, 64), g: d.g && typeof d.g === 'object' ? { m: num(d.g.m, 1e18), p: str(d.g.p, 40), t: num(d.g.t, 1e14) } : undefined }; }

/** 整個檔案庫：{ roots, at(抽屜), files, file(檔案), desk } */
export function cabinet(store) {
  const list = store.list('folder'), cut = loops(list), by = new Map(list.map((x) => [x.id, x])), vers = new Map(), files = [], half = [];
  for (const v of store.list('version')) { if (!vers.has(v.parent)) vers.set(v.parent, []); vers.get(v.parent).push({ ...v, data: tidy(v.data) }); }
  const nodes = new Map(list.map((x) => [x.id, { x, id: x.id, name: x.title || '沒有名字', d: 0, up: null, kids: [], files: [], total: 0, bytes: 0, last: 0, groups: new Set() }]));
  for (const x of list) { const n = nodes.get(x.id), up = x.parent && by.has(x.parent) && !cut.has(x.id) ? nodes.get(x.parent) : null; n.up = up; if (up) up.kids.push(n); }
  for (const x of store.list('file')) {
    const vs = (vers.get(x.id) || []).sort((a, b) => b.made - a.made || (a.id < b.id ? 1 : -1)), v = vs[0]; if (!v) { half.push(x); continue; }
    const ext = split(v.title)[1], k = look(v.title || x.title, v.data.m || ''), up = nodes.get(x.parent) || null, f = { x, id: x.id, v, vs, k, base: x.title || split(v.title)[0], ext, name: (x.title || split(v.title)[0]) + (ext ? '.' + ext : ''), size: v.data.s || 0, all: vs.reduce((n, y) => n + (y.data.s || 0), 0), at: v.made, who: v.author, up };
    files.push(f); if (up) up.files.push(f);
  }
  const roots = [...nodes.values()].filter((n) => !n.up), deep = (n, d) => { n.d = d; for (const f of n.files) { n.total++; n.bytes += f.all; n.last = Math.max(n.last, f.at); n.groups.add(f.k.group); } for (const k of n.kids) { deep(k, d + 1); n.total += k.total; n.bytes += k.bytes; n.last = Math.max(n.last, k.last); k.groups.forEach((g) => n.groups.add(g)); } };
  roots.forEach((n) => deep(n, 0)); const map = new Map(files.map((f) => [f.id, f])), rows = [], walk = (l) => l.forEach((n) => { rows.push(n); walk(n.kids); }); walk(roots);
  return { roots, rows, files, half, cut, desk: files.filter((f) => !f.up), at: (id) => nodes.get(id) || null, file: (id) => map.get(id) || null };
}
/** 夾子底下還有幾層（自己算 0） */
export const reach = (n) => (n.kids.length ? 1 + Math.max(...n.kids.map(reach)) : 0);
/** 可以搬去的地方：不能是自己、自己底下，也不能超過三層 */
export function holds(n, to) { if (!to) return true; for (let p = to; p; p = p.up) if (p === n) return false; return to.d + 1 + reach(n) < DEEP; }

export const SORTS = [['new', '新的在前'], ['name', '照名字'], ['size', '大的在前'], ['kind', '照種類']];
const order = new Intl.Collator('zh-Hant-TW', { numeric: true, sensitivity: 'base' });
/** 排好並分組：[{ key, label, list }]。照時間的一個月一組，照種類的一種一組，其他不分 */
export function arrange(files, how, now = Date.now()) {
  const list = [...files]; const byName = (a, b) => order.compare(a.name, b.name), byNew = (a, b) => b.at - a.at;
  if (how === 'name') return [{ key: 'all', label: '', list: list.sort(byName) }]; if (how === 'size') return [{ key: 'all', label: '', list: list.sort((a, b) => b.size - a.size) }];
  if (how === 'kind') { list.sort(byNew); return GROUPS.map(([g, label]) => ({ key: g, label, list: list.filter((f) => f.k.group === g) })).filter((g) => g.list.length); }
  const out = [], year = new Date(now).getFullYear(); for (const f of list.sort(byNew)) { const t = new Date(f.at), key = t.getFullYear() + '-' + t.getMonth(); if (out.at(-1)?.key !== key) out.push({ key, label: (t.getFullYear() === year ? '' : t.getFullYear() + ' 年 ') + (t.getMonth() + 1) + ' 月', list: [] }); out.at(-1).list.push(f); } return out;
}
/** 找檔案：檔名、備註、文字檔的開頭、抽屜的名字、誰放的 */
export const keys = (q) => String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
const own = (f) => [f.name, f.x.body, f.v.title, f.v.body, f.v.data.x, f.k.label], has = (l, ks) => { const t = l.join('\n').toLowerCase(); return ks.every((k) => t.includes(k)); };
const place = (f) => { const l = []; for (let n = f.up; n; n = n.up) l.push(n.name); return l; };
export function find(box, q, who = () => '') { const ks = keys(q); return ks.length ? box.files.filter((f) => has([...own(f), who(f.who), ...place(f)], ks)) : [...box.files]; }
/** 為什麼找得到：檔案自己寫著的排最前面，再來是收在那個抽屜的、那個人放的 → [{ key, label, list }] */
export function sorted(list, q, who = () => '') {
  const ks = keys(q); if (!ks.length) return [{ key: 'all', label: '', list }]; const a = [], b = [], c = []; for (const f of list) (has(own(f), ks) ? a : has([...own(f), ...place(f)], ks) ? b : c).push(f);
  const spots = new Set(b.map((f) => { for (let n = f.up; n; n = n.up) if (ks.some((k) => n.name.toLowerCase().includes(k))) return n.name; return ''; })), names = new Set(c.map((f) => who(f.who)));
  return [{ key: 'own', label: '', list: a }, { key: 'in', label: spots.size === 1 && !spots.has('') ? '收在「' + [...spots][0] + '」的' : '收在對得上的抽屜裡', list: b }, { key: 'by', label: names.size === 1 ? [...names][0] + '放的' : '他們放的', list: c }].filter((g) => g.list.length);
}
/** 對上的那一句：檔名沒有、是備註或內容裡寫的，把前後幾個字摘出來 */
export function quote(f, q) { const ks = keys(q); if (!ks.length || ks.every((k) => f.name.toLowerCase().includes(k))) return null; for (const s of [f.x.body, f.v.body, f.v.data.x]) { const t = String(s || '').replace(/\s+/g, ' '), i = ks.map((k) => t.toLowerCase().indexOf(k)).find((n) => n >= 0); if (i == null) continue; const a = Math.max(0, i - 10); return (a ? '…' : '') + t.slice(a, i + 40); } return null; }
/** 同一個名字的加上編號（打包下載用） */
export function apart(names) { const had = new Set(); return names.map((n) => { let s = n, i = 2; const [b, e] = split(n); while (had.has(s.toLowerCase())) s = b + ' (' + i++ + ')' + (e ? '.' + e : ''); had.add(s.toLowerCase()); return s; }); }
/** 逗號或分號分開的一份。引號裡可以有逗號和換行 */
export function sheet(t) {
  const head = t.slice(0, t.indexOf('\n') < 0 ? undefined : t.indexOf('\n')), sep = ['\t', ',', ';'].map((c) => [c, head.split(c).length]).sort((a, b) => b[1] - a[1])[0][0], rows = [[]]; let s = '', q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { s += '"'; i++; } else q = false; } else s += c; } else if (c === '"' && !s) q = true; else if (c === sep) { rows.at(-1).push(s); s = ''; } else if (c === '\n') { rows.at(-1).push(s); s = ''; rows.push([]); } else s += c; }
  rows.at(-1).push(s); while (rows.length && rows.at(-1).every((x) => !x.trim())) rows.pop(); return rows;
}
export const isNo = (s) => s.length < 40 && /^\s*[-+]?(?:NT\$|US\$|[$¥€£])?\s?[\d,]*\.?\d+\s*%?\s*$/.test(s);
