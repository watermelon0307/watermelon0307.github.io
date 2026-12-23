// 筆記的 Markdown：讀成一塊一塊、寫回純文字、拆出行內的記號。
// 存進資料庫的永遠是一般的 Markdown，匯出去別的軟體也看得懂；這裡不碰畫面（畫面在 look.mjs）。
//
//   read(text) → [{ t:'p|h|li|ol|todo|q|code|hr|table|img|fork', s:文字, … }]
//   write(blocks) → text        inline('**重點**') → [{ t:'b', k:[…] }]
//
// 有兩種東西是這裡自己加的：圖片寫成 ![說明](mini:檔案編號#寬x高)，兩個人同時改到同一句寫成一般的衝突標記（<<<<<<< 名字）。
export const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
export const DEEP = 3;                                    // 清單最多縮幾層
const IMG = new RegExp('^!\\[((?:[^\\]\\\\]|\\\\.)*)\\]\\(mini:(' + UUID + ')(?:#(\\d{1,5})x(\\d{1,5}))?\\)\\s*$', 'i');
const LIST = /^([ \t]*)(?:([-*+•])|(\d{1,6})[.)])(?:[ \t]+(.*))?$/;
const RULE = /^ {0,3}(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const BARS = /^[ \t]*\|?[ \t]*:?-{1,}:?[ \t]*(?:\|[ \t]*:?-{1,}:?[ \t]*)*\|?[ \t]*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})[ \t]*([\w+#.-]*)[^`]*$/;
const isBars = (l) => l != null && l.includes('|') && BARS.test(l);
export const LISTS = new Set(['li', 'ol', 'todo']);
export const TEXTS = new Set(['p', 'h', 'li', 'ol', 'todo', 'q', 'code']);   // 可以直接打字的

/** 一列表格 → 每一格的字；\| 是真的直線 */
export function cells(line) {
  const out = []; let now = '', t = line.trim(); if (t.startsWith('|')) t = t.slice(1); if (/(^|[^\\])\|$/.test(t)) t = t.slice(0, -1);
  for (let i = 0; i < t.length; i++) { if (t[i] === '\\' && t[i + 1] === '|') { now += '|'; i++; } else if (t[i] === '|') { out.push(now.trim()); now = ''; } else now += t[i]; }
  out.push(now.trim()); return out;
}
const depth = (space) => Math.min(DEEP, Math.floor([...space].reduce((n, c) => n + (c === '\t' ? 4 : 1), 0) / 2 / 2 + .5));

export function read(text) {
  const L = String(text || '').replace(/\r\n?/g, '\n').split('\n'), out = []; let i = 0, p = null, forks = true;
  const end = () => { if (p) { out.push({ t: 'p', s: p.join('\n') }); p = null; } };
  while (i < L.length) {
    const l = L[i]; let m;
    if (!l.trim()) { end(); i++; continue; }
    if ((m = FENCE.exec(l))) {   // 程式碼：一直到同樣的記號；沒有結尾就到最後
      end(); const mark = m[1], body = []; i++;
      while (i < L.length && !(L[i].trim().startsWith(mark) && !L[i].trim().slice(mark.length).replace(new RegExp('^' + mark[0] + '*'), ''))) body.push(L[i++]);
      i++; out.push({ t: 'code', s: body.join('\n'), lang: m[2] || '' }); continue;
    }
    if (forks && /^<{7}( |$)/.test(l)) {   // 兩個人同時改到同一句：兩邊都在
      let a = i + 1; while (a < L.length && !/^={7}$/.test(L[a])) a++; let b = a + 1; while (b < L.length && !/^>{7}( |$)/.test(L[b])) b++;
      if (b < L.length) { end(); out.push({ t: 'fork', a: l.slice(8).trim(), x: L.slice(i + 1, a).join('\n').trim(), b: L[b].slice(8).trim(), y: L.slice(a + 1, b).join('\n').trim() }); i = b + 1; continue; }
      forks = false;
    }
    if ((m = /^(#{1,6})[ \t]+(.*?)[ \t]*$/.exec(l))) { end(); out.push({ t: 'h', n: Math.min(3, m[1].length), s: m[2].replace(/[ \t]+#+$/, '') }); i++; continue; }
    if (RULE.test(l)) { end(); out.push({ t: 'hr' }); i++; continue; }
    if ((m = IMG.exec(l))) { end(); out.push({ t: 'img', id: m[2].toLowerCase(), s: m[1].replace(/\\(.)/g, '$1'), ...(+m[3] && +m[4] ? { w: +m[3], h: +m[4] } : {}) }); i++; continue; }
    if (/^ {0,3}>/.test(l)) { end(); const q = []; while (i < L.length && /^ {0,3}>/.test(L[i])) q.push(L[i++].replace(/^ {0,3}> ?/, '')); out.push({ t: 'q', s: q.join('\n').replace(/^\n+|\n+$/g, '') }); continue; }
    if (l.includes('|') && isBars(L[i + 1])) {
      end(); const rows = [cells(l)], al = cells(L[i + 1]).map((c) => (/^:-*:$/.test(c) ? 'c' : /^-+:$/.test(c) ? 'r' : '')); i += 2;
      while (i < L.length && L[i].trim() && L[i].includes('|')) rows.push(cells(L[i++]));
      const n = Math.min(20, Math.max(...rows.map((r) => r.length))); out.push({ t: 'table', rows: rows.map((r) => Array.from({ length: n }, (_, k) => r[k] || '')), al: Array.from({ length: n }, (_, k) => al[k] || '') }); continue;
    }
    if ((m = LIST.exec(l)) && (m[4] != null || !p)) {
      end(); const d = depth(m[1]), box = m[2] && /^\[([ xX])\](?:[ \t]+(.*))?$/.exec(m[4] || ''); let s = box ? box[2] || '' : m[4] || ''; i++;
      while (i < L.length && /^[ \t]{2,}\S/.test(L[i]) && !LIST.test(L[i])) s += '\n' + L[i++].trim();   // 同一項裡換行
      out.push(box ? { t: 'todo', d, s, on: box[1] !== ' ' } : m[2] ? { t: 'li', d, s } : { t: 'ol', d, s, ...(+m[3] !== 1 && out.at(-1)?.t !== 'ol' ? { n: +m[3] } : {}) }); continue;
    }
    (p ||= []).push(l); i++;
  }
  end(); return tidy(out);
}
/** 縮排不能一次跳兩層：第一項一定在最外面 */
export function tidy(list) { let last = -1; for (const b of list) { if (!LISTS.has(b.t)) { last = -1; continue; } b.d = Math.max(0, Math.min(b.d || 0, last + 1, DEEP)); last = b.d; } return list; }

// 段落裡剛好長得像別的東西的那幾行，前面補一個反斜線
const LOOKS = /^( {0,3}(?:#{1,6}[ \t]|>|`{3}|~{3}|<{7}|={7}|>{7})|[ \t]*(?:[-*+•]|\d{1,6}[.)])(?:[ \t]|$))/;
const guard = (s) => { const L = s.split('\n'); return L.map((l, i) => (LOOKS.test(l) || RULE.test(l) || (i && L[i - 1].includes('|') && isBars(l)) || IMG.test(l) ? (/^\s*\d/.test(l) ? l.replace(/[.)]/, '\\$&') : l.replace(/\S/, '\\$&')) : l)).join('\n'); };
const wrap = (s, pad) => s.replace(/^\n+|\n+$/g, '').replace(/\n+/g, '\n' + pad);
/** 一塊 → 它的 Markdown。空的段落回空字串（不會存） */
export function one(b) {
  const pad = ' '.repeat(4 * (b.d || 0));
  switch (b.t) {
    case 'h': return '#'.repeat(b.n || 1) + ' ' + b.s.replace(/\s*\n\s*/g, ' ');
    case 'li': return pad + '- ' + wrap(b.s, pad + '  ');
    case 'ol': return pad + (b.n || 1) + '. ' + wrap(b.s, pad + '   ');
    case 'todo': return pad + '- [' + (b.on ? 'x' : ' ') + '] ' + wrap(b.s, pad + '  ');
    case 'q': return (b.s || '').split('\n').map((l) => (l ? '> ' + l : '>')).join('\n');
    case 'code': { let f = '```'; while (b.s.includes(f)) f += '`'; return f + (b.lang || '') + '\n' + b.s + (b.s ? '\n' : '') + f; }
    case 'hr': return '---';
    case 'img': return '![' + (b.s || '').replace(/\s*\n\s*/g, ' ').replace(/[\]\\]/g, '\\$&') + '](mini:' + b.id + (b.w ? '#' + b.w + 'x' + b.h : '') + ')';
    case 'table': { const line = (r) => '| ' + r.map((c) => String(c).replace(/\s*\n\s*/g, ' ').replace(/\|/g, '\\|')).join(' | ') + ' |'; return [line(b.rows[0]), '|' + b.rows[0].map((_, i) => ({ c: ':---:', r: '---:' })[b.al?.[i]] || '---').join('|') + '|', ...b.rows.slice(1).map(line)].join('\n'); }
    case 'fork': return '<<<<<<< ' + b.a + '\n' + b.x + '\n=======\n' + b.y + '\n>>>>>>> ' + b.b;
    default: return guard((b.s || '').replace(/^\s*\n+|\n+\s*$/g, ''));
  }
}
/** 接回一整篇：同一份清單的每一項貼著，其他的隔一行 */
export function write(blocks) {
  let out = '', root = null;   // root：現在這份清單最外面那一層是哪一種
  for (const b of blocks) {
    const s = one(b); if (!s.trim()) continue;
    const near = root && LISTS.has(b.t) && (b.d || root === b.t); out += (out ? (near ? '\n' : '\n\n') : '') + s;
    root = LISTS.has(b.t) ? (b.d && root) || b.t : null;
  }
  return out;
}
/** 給別的軟體看的版本：編號照順序寫 */
export function fair(blocks) {
  const nums = numbers(blocks); return write(blocks.map((b, i) => (b.t === 'ol' ? { ...b, n: nums[i] } : b)));
}
/** 有編號的清單，每一項是第幾個 */
export function numbers(blocks) {
  const at = []; return blocks.map((b) => { if (!LISTS.has(b.t)) { at.length = 0; return 0; } at.length = b.d + 1; if (b.t !== 'ol') { at[b.d] = 0; return 0; } return (at[b.d] = at[b.d] ? at[b.d] + 1 : b.n || 1); });
}

// ---------- 行內 ----------
const PUNCT = /[!-/:-@[-`{-~]/, WORD = /[A-Za-z0-9]/, LETTER = /[\p{L}\p{N}]/u;
const URLISH = /https?:\/\/[^\s<>"'`，。！？、；：（）「」『』【】《》]+/y;
const MARKS = [['***', 'bi'], ['**', 'b'], ['~~', 's'], ['||', 'x'], ['==', 'm'], ['*', 'i'], ['_', 'i']];
/** 只收 http、https、mailto；帳號密碼藏在網址裡的（https://google.com@壞人.com）不收 */
export const okURL = (u) => { try { const x = new URL(u); return /^(https?|mailto):$/.test(x.protocol) && !x.username && !x.password && !/[\s\\]/.test(u); } catch { return false; } };
export const host = (u) => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return ''; } };
/** 行內記號 → 樹。記號只在同一行裡配對；找過沒有結尾的就不再找，亂打一長串也是線性時間 */
export function inline(s, deep = 0) {
  const out = []; let buf = '', dead = new Set();
  const put = (n) => { if (buf) { out.push({ t: '#', s: buf }); buf = ''; } if (n) out.push(n); };
  let eol = s.indexOf('\n'); if (eol < 0) eol = s.length;
  scan: for (let i = 0; i < s.length;) {
    const c = s[i];
    if (c === '\n') { put({ t: 'br' }); i++; dead = new Set(); eol = s.indexOf('\n', i); if (eol < 0) eol = s.length; continue; }
    if (c === '\\' && i + 1 < s.length && PUNCT.test(s[i + 1])) { buf += s[i + 1]; i += 2; continue; }
    if (c === '`' && !dead.has('`')) {
      let n = 1; while (s[i + n] === '`') n++; const f = '`'.repeat(n); let j = s.indexOf(f, i + n); while (j >= 0 && s[j + n] === '`') { let k = j; while (s[k] === '`') k++; j = s.indexOf(f, k); }
      if (j > 0 && j < eol) { put({ t: 'c', s: s.slice(i + n, j).replace(/^ (.+) $/, '$1') }); i = j + n; continue; }
      dead.add('`'); buf += f; i += n; continue;
    }
    if (c === '[' && deep < 5) {
      if (s[i + 1] === '[' && !dead.has('[[')) {
        const j = s.indexOf(']]', i + 2); if (j > i + 2 && j < eol) { const [to, as] = s.slice(i + 2, j).split('|'), [page, head] = to.split('#'); if (to.trim()) { put({ t: 'w', to: page.trim(), head: (head || '').trim(), s: (as || to).trim() }); i = j + 2; continue; } } else if (j < 0 || j >= eol) dead.add('[[');
      }
      if (!dead.has('](')) {
        const j = s.indexOf('](', i + 1), z = j < 0 ? -1 : s.indexOf(')', j + 2);
        if (j < 0 || j >= eol || z < 0) dead.add(']('); else if (j > i + 1 && z < eol && okURL(s.slice(j + 2, z).trim()) && !s.slice(i + 1, j).includes('[')) { put({ t: 'a', to: s.slice(j + 2, z).trim(), k: inline(s.slice(i + 1, j), deep + 3) }); i = z + 1; continue; }
      }
    }
    if (c === 'h' && deep < 3 && s.startsWith('http', i)) { URLISH.lastIndex = i; const m = URLISH.exec(s); if (m) { let u = m[0].replace(/[.,;:!?~*_|=]+$/, ''); if (u.endsWith(')') && !u.includes('(')) u = u.slice(0, -1); if (okURL(u)) { put({ t: 'a', to: u, k: [{ t: '#', s: u }], bare: true }); i += u.length; continue; } } }
    if (deep < 5) for (const [f, t] of MARKS) {
      if (!s.startsWith(f, i)) continue; const n = f.length, next = s[i + n];
      if (dead.has(f) || next == null || /\s/.test(next) || next === f[0] || (n === 1 && WORD.test(s[i - 1] || ''))) continue;
      let j = i + n; do { j = s.indexOf(f, j + (j > i + n ? 0 : 1)); if (j < 0 || j >= eol) { j = -1; break; } if (s[j - 1] === '\\' || /\s/.test(s[j - 1]) || (n === 1 && (s[j + 1] === f[0] || s[j - 1] === f[0] || WORD.test(s[j + 1] || '')))) { j += 1; continue; } break; } while (true);
      if (j < 0) { dead.add(f); continue; }
      const mid = s.slice(i + n, j); if (n === 1 && !LETTER.test(mid)) continue;   // (*´∀`*) 這種臉不是斜體
      const kids = inline(mid, deep + 1); put(t === 'bi' ? { t: 'b', k: [{ t: 'i', k: kids }] } : { t, k: kids }); i = j + n; continue scan;
    }
    buf += c; i++;
  }
  put(); return out;
}
const flat = (list) => list.map((n) => (n.t === '#' || n.t === 'c' || n.t === 'w' ? n.s : n.t === 'br' ? '\n' : flat(n.k))).join('');
/** 拿掉記號，只剩字；遮起來的字用 ＊ 蓋著 */
export const plain = (s, cover = false) => flat(cover ? inline(s).map((n) => (n.t === 'x' ? { t: '#', s: '＊＊＊' } : n)) : inline(s));
/** 一塊裡給人看的字 */
export const words = (b, cover) => (b.t === 'table' ? b.rows.map((r) => r.map((c) => plain(c, cover)).join('　')).join('\n') : b.t === 'fork' ? b.x + '\n' + b.y : b.t === 'hr' ? '' : b.t === 'code' ? b.s : plain(b.s || '', cover));
/** 整篇的小標：[{ i:第幾塊, n:層級, s }] */
export const heads = (blocks) => blocks.flatMap((b, i) => (b.t === 'h' && b.s.trim() ? [{ i, n: b.n, s: plain(b.s) }] : []));
/** 這一篇用到的圖片 */
export const pics = (text) => [...new Set([...String(text).matchAll(new RegExp('\\]\\(mini:(' + UUID + ')[#)]', 'gi'))].map((m) => m[1].toLowerCase()))];
/** 指到哪些頁：[[標題]] */
export const links = (text) => { const out = new Set(); for (const m of String(text).matchAll(/\[\[([^\]\n|#]+)[^\]\n]*\]\]/g)) out.add(key(m[1])); return out; };
/** 比對標題用：大小寫、空白、全形半形都不算 */
export const key = (s) => String(s || '').normalize('NFKC').replace(/\s+/g, '').toLowerCase();
/** 幾個字：中日韓一個字算一個，英文一個單字算一個 */
export const count = (text) => { const t = read(text).map((b) => words(b)).join('\n'); return (t.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) || []).length + (t.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || []).length; };
