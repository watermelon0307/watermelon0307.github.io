// 筆記庫裡的路徑與連結：[[名稱]]、../附件/圖.png 指到哪個檔案；標題怎麼變成合法的檔名。

export const dirOf = (path) => path.slice(0, path.lastIndexOf('/') + 1).replace(/\/$/, '');
export const baseOf = (path) => path.slice(path.lastIndexOf('/') + 1);
export const stemOf = (path) => baseOf(path).replace(/\.(?:md|markdown)$/i, '');
export const isNotePath = (path) => /\.(?:md|markdown)$/i.test(path);
export const joinDir = (dir, name) => (dir ? dir + '/' + name : name);
const norm = (s) => String(s ?? '').replace(/\\/g, '/').normalize('NFC').toLowerCase().trim();
export const decodeLink = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

// 檔案清單 → 連結查詢。規則照 Obsidian：完整路徑 → 同資料夾 → 路徑最短的那個
export class LinkIndex {
  // entries：[{ path, id, kind:'note'|'file', aliases? }]
  constructor(entries) {
    this.path = new Map(); this.name = new Map(); this.alias = new Map();
    for (const e of entries) {
      const p = norm(e.path), n = baseOf(p);
      if (!this.path.has(p)) this.path.set(p, e);
      push(this.name, n, e);
      for (const a of e.aliases || []) if (norm(a) && !this.alias.has(norm(a))) this.alias.set(norm(a), e);
    }
  }
  resolve(target, from = '') {
    let t = norm(target).replace(/\/+$/, '');
    if (!t) return null;
    const dir = norm(dirOf(from)), exact = (p) => this.path.get(p) || this.path.get(p + '.md') || this.path.get(p + '.markdown');
    if (/^\.\.?\//.test(t)) { const p = climb(dir, t); return p === null ? null : exact(p) || null; }
    if (t[0] === '/') return exact(t.slice(1)) || null;
    const own = dir && exact(dir + '/' + t), whole = exact(t);
    if (whole && (t.includes('/') || !own)) return whole;
    if (own) return own;
    const n = baseOf(t), list = [n, n + '.md', n + '.markdown'].flatMap((k) => this.name.get(k) || []).filter((e) => { const p = norm(e.path), q = p.replace(/\.(?:md|markdown)$/, ''); return p.endsWith('/' + t) || q.endsWith('/' + t) || p === t || q === t; });
    if (!list.length) return this.alias.get(t) || null;
    const near = (e) => (dir && norm(e.path).startsWith(dir + '/') ? 0 : 1);
    return list.sort((a, b) => near(a) - near(b) || a.path.length - b.path.length || (a.path < b.path ? -1 : 1))[0];
  }
  // 寫連結用的名字：整個筆記庫只有一個就寫檔名，有同名的才寫完整路徑
  shortName(e) {
    const stem = e.kind === 'note' ? e.path.replace(/\.(?:md|markdown)$/i, '') : e.path, n = norm(baseOf(e.path));
    return (this.name.get(n)?.length || 0) > 1 || (e.kind === 'note' && this.name.has(norm(baseOf(stem)))) ? stem : baseOf(stem);
  }
}
// '筆記' ＋ '../附件/圖.png' → '附件/圖.png'；跑到筆記庫外面去的回 null
function climb(dir, t) {
  const out = dir ? dir.split('/') : [];
  for (const p of t.split('/')) { if (p === '..') { if (!out.length) return null; out.pop(); } else if (p && p !== '.') out.push(p); }
  return out.join('/');
}
const push = (map, k, v) => { const list = map.get(k); if (list) list.push(v); else map.set(k, [v]); };

// 標題 → 檔名。Windows 不能用的符號、Obsidian 連結的符號換成全形，看起來一樣
const WIDE = { '/': '／', '\\': '＼', ':': '：', '*': '＊', '?': '？', '"': '＂', '<': '＜', '>': '＞', '|': '｜', '#': '＃', '^': '＾', '[': '［', ']': '］' };
export function fileTitle(title, fallback = '未命名') {
  const s = String(title ?? '').replace(/[\u0000-\u001F\u007F]+/g, ' ').replace(/[/\\:*?"<>|#^[\]]/g, (c) => WIDE[c]).replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '');
  let cut = '', size = 0;                                 // 檔名上限是 255 個位元組，不是 255 個字
  for (const c of s) { size += c > '\uFFFF' ? 4 : c > '\u07FF' ? 3 : c > '\u007F' ? 2 : 1; if (size > 230) break; cut += c; }
  cut = cut.trim();
  return !cut ? fallback : /^(?:con|prn|aux|nul|com\d|lpt\d)$/i.test(cut) ? cut + '_' : cut;
}
// 同一個資料夾裡不能同名（大小寫不同也算同名，Windows 與 Mac 分不出來）
export function uniquePath(path, taken) {
  const dot = /\.[A-Za-z0-9]{1,9}$/.exec(baseOf(path))?.[0] || '', stem = dot ? path.slice(0, -dot.length) : path;
  let p = path;
  for (let n = 2; taken.has(norm(p)); n++) p = `${stem} ${n}${dot}`;
  taken.add(norm(p));
  return p;
}

// ── 日記的檔名 ──
const two = (n) => String(n).padStart(2, '0');
const real = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate() ? `${y}-${two(m)}-${two(d)}` : null);
// daily：Obsidian 日記外掛的設定 { folder, format }。沒設定就認 2026-12-24、2026年12月24日 這種檔名
export function diaryDate(path, daily) {
  const rel = path.replace(/\.(?:md|markdown)$/i, ''), folder = String(daily?.folder || '').replace(/^\/+|\/+$/g, '');
  if (daily?.format && (!folder || norm(rel).startsWith(norm(folder) + '/'))) { const d = byFormat(folder ? rel.slice(folder.length + 1) : rel, daily.format); if (d) return d; }
  const m = /^(\d{4})(?:[-_.](\d{1,2})[-_.](\d{1,2})|年(\d{1,2})月(\d{1,2})日|(\d\d)(\d\d))(?=$|[\s\u3000（(_-])/.exec(baseOf(rel));
  return m ? real(+m[1], +(m[2] || m[4] || m[6]), +(m[3] || m[5] || m[7])) : null;
}
const PART = { YYYY: '(?<y>\\d{4})', YY: '(?<s>\\d{2})', MM: '(?<m>\\d{2})', M: '(?<m>\\d{1,2})', DD: '(?<d>\\d{2})', D: '(?<d>\\d{1,2})' };
function byFormat(text, format) {
  const used = new Set();
  const re = format.replace(/\[([^\]]*)\]|(YYYY|YY|MMMM|MMM|MM|M|DD|Do|D|dddd|ddd|dd|d|WW|W|ww|w|Q|E)|([^A-Za-z[\]]+)|./g, (all, literal, part, other) => {
    if (literal !== undefined) return literal.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    if (!part) return (other || all).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    const key = PART[part] && /<(\w)>/.exec(PART[part])[1];
    if (!key || used.has(key)) return part === 'MMMM' || part === 'MMM' || /^[dD]/.test(part) ? '[^/]+?' : key ? '\\d+' : '[^/]*?';
    used.add(key);
    return PART[part];
  });
  const g = new RegExp('^' + re + '$', 'u').exec(text)?.groups;
  return g?.m && g.d && (g.y || g.s) ? real(g.y ? +g.y : 2000 + +g.s, +g.m, +g.d) : null;
}
