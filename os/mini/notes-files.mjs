// 筆記 ⇄ 一般的 Markdown 檔案（Obsidian 打得開的樣子）。只有計算，不碰網路與畫面（node 直接測）。
//
//   toFiles({ shelves, pages }) → { files:[{ path, text, page?, shelf? }], pics:[{ id, path }] }
//       一個書架一個資料夾、一頁一個 .md；標籤、分類、欄位寫在最上面的 YAML；[[連結]] 照舊；圖片放「附件」
//   fromFile(path, text) → { path, dir, title, body, tags, cat, facts, cover, type?, pics:[原本的寫法] }
//   plan({ shelves, pages }, 進來的檔案) → [{ how:'new'|'same'|'edit', in, page? }]
// 規則：認得 warmth: 這個欄位（頁的編號）就對回同一頁，不然看「資料夾＋檔名」。檔名不能用的字換成全形，看起來一樣、連結也找得到。
const WIDE = { '/': '／', '\\': '＼', ':': '：', '*': '＊', '?': '？', '"': '＂', '<': '＜', '>': '＞', '|': '｜', '#': '＃', '^': '＾', '[': '［', ']': '］' };
export const safeName = (s, spare = '沒有標題') => String(s || '').normalize('NFC').replace(/[\\/:*?"<>|#^[\]]/g, (c) => WIDE[c]).replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').replace(/^\.+/, '').replace(/[. ]+$/, '').trim().slice(0, 80) || spare;
export const HOME = '_首頁', PICS = '附件';

// ---------- YAML：只寫、只讀這裡用得到的幾種 ----------
const quote = (s) => (/^[^\s"'#:[\]{},&*!|>%@`-][^"'#:[\]{},\n]*$/.test(s) && !/^(true|false|null|yes|no|\d.*)$/i.test(s) && !/\s$/.test(s) ? s : '"' + String(s).replace(/[\\"]/g, '\\$&').replace(/\n/g, ' ') + '"');
export function front(o) { const L = []; for (const [k, v] of Object.entries(o)) { if (v == null || v === '' || (Array.isArray(v) && !v.length)) continue; if (Array.isArray(v)) L.push(quote(k) + ':', ...v.map((x) => '  - ' + quote(x))); else L.push(quote(k) + ': ' + quote(String(v))); } return L.length ? '---\n' + L.join('\n') + '\n---\n\n' : ''; }
const bare = (s) => { const t = s.trim(); if (/^"(.*)"$/s.test(t)) return t.slice(1, -1).replace(/\\(["\\])/g, '$1'); if (/^'(.*)'$/s.test(t)) return t.slice(1, -1).replace(/''/g, "'"); return t; };
export function unfront(text) {
  const src = String(text).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'), m = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(src); if (!m) return { meta: new Map(), body: src };
  const meta = new Map(); let key = null;
  for (const s of m[1].split('\n')) {
    const item = /^\s+-\s+(.*)$/.exec(s) || /^-\s+(.*)$/.exec(s); if (item && key) { const v = meta.get(key); meta.set(key, [...(Array.isArray(v) ? v : []), bare(item[1])]); continue; }
    const kv = /^("(?:[^"\\]|\\.)*"|'[^']*'|[^\s:#][^:]*):(?:\s+(.*))?$/.exec(s); if (!kv) continue; key = bare(kv[1]); const v = (kv[2] || '').trim();
    meta.set(key, /^\[.*\]$/.test(v) ? v.slice(1, -1).split(',').map(bare).filter(Boolean) : bare(v));
  }
  return { meta, body: src.slice(m[0].length).replace(/^\n+/, '') };
}

// ---------- 出去 ----------
const KNOWN = new Set(['warmth', 'type', 'tags', 'tag', 'category', '分類', 'cover', 'aliases', 'cssclasses', 'created', 'updated', 'date', 'title']);
export function toFiles({ shelves, pages }) {
  const used = new Set(), files = [], pics = new Map();
  const spot = (dir, name) => { let p = dir + name + '.md', n = 2; while (used.has(p.toLowerCase())) p = dir + name + ' ' + n++ + '.md'; used.add(p.toLowerCase()); return p; };
  const pic = (id, up) => { const path = PICS + '/' + id.slice(0, 8) + '.jpg'; pics.set(id, path); return up + path; };
  const dirs = new Map(), names = new Set([PICS]); for (const s of shelves) { let d = safeName(s.title, '書架'), n = 2; const base = d; while (names.has(d.toLowerCase())) d = base + ' ' + n++; names.add(d.toLowerCase()); dirs.set(s.id, d + '/'); }
  const out = (body, up) => body.replace(/(!\[[^\]\n]*\]\()pic:([0-9a-f-]{36})(\))/gi, (_, a, id, b) => a + pic(id, up) + b);
  for (const s of shelves) if (s.body || s.data?.type) files.push({ path: spot(dirs.get(s.id), HOME), shelf: s.id, text: front({ type: s.data?.type }) + out(s.body || '', '../').trimEnd() + '\n' });
  for (const p of [...pages].sort((a, b) => a.made - b.made)) {
    const dir = dirs.get(p.parent) || '', up = dir ? '../' : '', d = p.data || {}, facts = Object.fromEntries((d.facts || []).filter((x) => x.k && !KNOWN.has(x.k)).map((x) => [x.k, x.v]));
    files.push({ path: spot(dir, safeName(p.title)), page: p.id, text: front({ tags: d.tags, category: d.cat, cover: d.cover ? pic(d.cover, up) : null, ...facts, warmth: p.id }) + out(p.body || '', up).trimEnd() + '\n' });
  }
  return { files, pics: [...pics].map(([id, path]) => ({ id, path })) };
}

// ---------- 進來 ----------
export const isPic = (p) => /\.(png|jpe?g|webp|gif)$/i.test(p);
export function fromFile(path, text) {
  const seg = path.replace(/\\/g, '/').split('/').filter(Boolean), file = seg.pop().replace(/\.(md|markdown|txt)$/i, ''), dir = seg.join('／'), { meta, body } = unfront(text), one = (k) => { const v = meta.get(k); return Array.isArray(v) ? v[0] || '' : v || ''; }, many = (k) => { const v = meta.get(k); return Array.isArray(v) ? v : v ? String(v).split(/[,，\s]+/) : []; };
  const facts = []; for (const [k, v] of meta) if (!KNOWN.has(k)) facts.push({ k: k.slice(0, 16), v: (Array.isArray(v) ? v.join('、') : v).slice(0, 200) });
  const at = one('warmth'); return { path, dir, title: file.normalize('NFC').slice(0, 80), body: body.trimEnd().slice(0, 60000), tags: [...many('tags'), ...many('tag')].map((t) => t.replace(/^#/, '').trim()).filter(Boolean).slice(0, 12), cat: one('category') || one('分類'), facts: facts.slice(0, 20), cover: one('cover'), type: ['wiki', 'faq', 'lore'].includes(one('type')) ? one('type') : '', id: /^[0-9a-f-]{36}$/i.test(at) ? at.toLowerCase() : null, home: file === HOME, pics: links(body) };
}
/** 內文裡的圖：標準寫法和 Obsidian 的 ![[圖.png|300]] */
const PIC = /!\[\[([^\]\n|]+\.(?:png|jpe?g|webp|gif))(?:\|([^\]\n]*))?\]\]|!\[([^\]\n]*)\]\(<?([^)\n>]+?\.(?:png|jpe?g|webp|gif))>?(?:\s+"[^"\n]*")?\)/gi;
const links = (body) => [...new Set([...body.matchAll(PIC)].map((m) => m[1] || m[4]).filter((u) => !/^[a-z][a-z0-9+.-]*:/i.test(u)))];
/** 圖片的寫法 → 檔案庫裡真正的路徑（照相對路徑找，找不到就看檔名） */
export function locate(ref, from, all) {
  let r = ref; try { r = decodeURIComponent(ref); } catch { /* 本來就不是編碼過的 */ } r = r.normalize('NFC'); const base = from.replace(/\\/g, '/').split('/').slice(0, -1);
  for (const s of r.split('/')) { if (s === '..') base.pop(); else if (s && s !== '.') base.push(s); }
  const want = base.join('/'), name = r.split('/').pop(); return all.find((p) => p.normalize('NFC') === want) || all.find((p) => p.normalize('NFC') === r) || all.find((p) => p.normalize('NFC').split('/').pop() === name) || null;
}
/** swap：Map(原本的寫法 → 圖片編號) */
export const putPics = (body, swap) => body.replace(PIC, (all, a, size, alt, b) => { const id = swap.get(a || b); return id ? '![' + (alt || (/^\d+(x\d+)?$/.test(size || '') ? '' : size) || '') + '](pic:' + id + ')' : all; });

const key = (s) => safeName(s, '').toLowerCase();
/** 每個檔案要做什麼。圖片的寫法不一樣不算改過（同一張圖換了位置） */
export function plan({ shelves, pages }, files) {
  const dirs = new Map(shelves.map((s) => [s.id, key(s.title)])), by = new Map(pages.map((p) => [p.id, p])), flat = (b) => b.replace(PIC, '![]').replace(/!\[[^\]\n]*\]\(pic:[0-9a-f-]{36}\)/gi, '![]').trim();
  return files.filter((f) => !f.home).map((f) => { const page = (f.id && by.get(f.id)) || pages.find((p) => key(p.title) === key(f.title) && (dirs.get(p.parent) || '') === key(f.dir)) || null; return { how: !page ? 'new' : flat(page.body) === flat(f.body) ? 'same' : 'edit', in: f, page }; });
}
/** 內容有沒有變：短短的指紋 */
export function print(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return ((a ^ (a >>> 16)) >>> 0).toString(36) + ((b ^ (b >>> 13)) >>> 0).toString(36) + s.length.toString(36); }

// ---------- WebDAV ----------
/** 這次要做什麼。old＝上次同步記下的 { 編號:{ path 那邊的路徑, made 那時這裡算出來的路徑, etag, print } }；remote＝Map(路徑 → etag)；local＝toFiles 的 files
    → { up:[file（from＝要從這個舊路徑搬過來）], down:[{ path, page? }], both:[{ file, path }], same, left:[只剩一邊、這次不動的] } */
export function compareDav(old, local, remote) {
  const r = { up: [], down: [], both: [], same: 0, left: [] }, seen = new Set(), here = new Set(local.map((f) => f.page));
  for (const f of local) {
    const was = old[f.page], path = was?.path || f.path, tag = remote.get(path); seen.add(path);
    if (!was) { if (tag == null) r.up.push({ ...f, path }); else r.both.push({ file: { ...f, path }, path }); continue; }
    if (tag == null) { r.left.push({ path, side: 'here', page: f.page }); continue; }   // 以前同步過、那邊刪掉了：不自動跟著刪，也不放回去
    const move = was.made && was.made !== f.path && !remote.has(f.path), mine = move || was.print !== print(f.text), theirs = was.etag !== tag;
    if (mine && theirs) r.both.push({ file: { ...f, path }, path }); else if (mine) r.up.push(move ? { ...f, from: path } : { ...f, path }); else if (theirs) r.down.push({ path, page: f.page }); else r.same++;
  }
  for (const [id, w] of Object.entries(old)) if (!here.has(id) && remote.has(w.path)) { seen.add(w.path); r.left.push({ path: w.path, side: 'there' }); }
  for (const p of remote.keys()) if (!seen.has(p)) r.down.push({ path: p });
  return r;
}
/** PROPFIND 回來的 XML → [{ path 相對於 base、解過碼, dir, etag }]。parse＝DOMParser 的 parseFromString */
export function readDav(doc, base) {
  const root = decodeURIComponent(new URL(base).pathname), out = [], one = (el, n) => el.getElementsByTagNameNS('DAV:', n)[0]?.textContent.trim() || '';
  for (const el of doc.getElementsByTagNameNS('DAV:', 'response')) {
    let p; try { p = decodeURIComponent(new URL(one(el, 'href'), base).pathname); } catch { continue; } if (!p.startsWith(root)) continue; p = p.slice(root.length).replace(/^\/+|\/+$/g, ''); if (!p || p.split('/').includes('..')) continue;
    out.push({ path: p, dir: !!el.getElementsByTagNameNS('DAV:', 'collection').length, etag: one(el, 'getetag') || one(el, 'getlastmodified') + '/' + one(el, 'getcontentlength') });
  }
  return out;
}
