// Markdown → 節點。共享筆記、聊天訊息、朋友圈長文章共用同一支。
// 別人寫的字一律變成純文字節點：這裡沒有 innerHTML，看到 <script> 也只是印出來的字。
//
//   import { md, mdReady } from '../social/markdown.mjs';
//   await mdReady;                                         // 樣式（markdown.css）；不等也行，載到就會套上
//   h('div.md', md(text))                                  // 一整份，外層一定要有 .md
//   h('div.md.chat', md(text, { chat: true }))             // 聊天泡泡：標題不放大、~~語氣~~ 不當刪除線
//   md(text, { img, link, page, task, tag, breaks })       // 選項見下面
//   line('**粗體** 和 $x^2$')                              // 只排一行裡的東西（標題、儲存格、FAQ 的問題）
//   plain(text, 80)                                        // 拿掉符號的一句話：列表預覽、通知、搜尋
//   outline(text) → [{ level, text, n }]                   // 目錄；第 n 個標題的節點有 data-h="n"
//   refs(text) → { pages:[{ name, at }], pics:[…], tags:[…], urls:[…] }   // 這一份提到了什麼（反向連結、匯出附件）
//   isRich(text)                                           // 有沒有需要排版的東西；聊天沒有就照原本的畫法
//   parse(text) → 樹                                       // 要自己畫的人用；每一塊有 from、to（第幾行到第幾行，to 不含）
//
// 選項（都可以不給）：
//   breaks        一個換行就換行，預設 true；長文章想照 Markdown 原本的規矩給 false（中文之間接起來不會多一個空格）
//   img(src, alt) 圖片網址不是 https／data／blob 時怎麼拿（例如 pic:編號）：回傳網址、promise、回傳網址的函式，或自己的節點
//                 https 的圖**不會自動載入**（一載入，對方的主機就知道看的人的 IP）：先顯示成一個連結；給 { remote: true } 才會直接放
//   link(href, 字) 不是 https 的連結（#t=195、file:編號…）：回傳函式＝按下去做這件事，回傳網址，或 null＝只當文字
//   page(名字, 段落) → { run, missing }   [[另一頁]]；不給就只是一般的字
//   task(第幾個, 要不要勾, 第幾行)         勾選框按下去；不給就只能看
//   tag(名字)     #標籤 按下去；不給就不認 #標籤
//   level         標題從 h 幾開始，預設 2（頁面自己的大標題是 h1）
//
// 支援：標題、粗斜體、刪除線、==螢光==、清單（多層、編號、勾選）、引用（多層、> [!note] 提示框）、表格（對齊、儲存格裡的 <br>）、
//   程式碼、分隔線、圖片、連結、[[另一頁|顯示的字]]、註腳 [^1]、$公式$ 與 $$公式$$。
// 四格縮排不當程式碼、「標題文字下面一排 ---」不當標題：一般人打字不會是那個意思。
// 惡意輸入：巢狀最多 8 層、一份最多 20 萬字；每一步都是往前走，不會因為一堆沒收尾的符號卡住。
import { h, icon, okImg, copy } from './kit.mjs';
import { css } from './dom.mjs';
import { tex } from './tex.mjs';
export { tex };
export const mdReady = typeof document === 'undefined' ? Promise.resolve() : css(import.meta.url, './markdown.css');

const MAX = 200000, DEEP = 8;

// ---------- 一塊一塊 ----------
const HEAD = /^ {0,3}(#{1,6})(?:[ \t]+(.*))?$/, RULE = /^ {0,3}([-*_])[ \t]*(?:\1[ \t]*){2,}$/, FENCE = /^( {0,3})(`{3,}|~{3,})([^`]*)$/;
const QUOTE = /^ {0,3}> ?/, ITEM = /^([ \t]*)([-*+]|\d{1,3}[.)])(?:([ \t]+)(.*)|)$/, TASK = /^\[([ xX])\](?:[ \t]+|$)/;
const DELIM = /^ {0,3}\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/, NOTE = /^ {0,3}\[\^([^\]\s]{1,30})\]:[ \t]*(.*)$/, CALL = /^\[!([a-zA-Z]{2,14})\][-+]?[ \t]*(.*)$/;
const blank = (s) => !s || !s.trim();
/** 只往後找 lim 個字：沒收尾的符號重複幾萬次，也不會每一次都掃到最後 */
const near = (s, what, from, lim) => { const k = s.slice(from, from + lim).indexOf(what); return k < 0 ? -1 : from + k; };
/** 前面的空白有幾格（tab 算到下一個 4 的倍數） */
const indent = (s) => { let n = 0; for (const c of s) { if (c === ' ') n++; else if (c === '\t') n += 4 - (n % 4); else break; } return n; };
/** 拿掉最多 n 格縮排 */
const dedent = (s, n) => { let i = 0, k = 0; while (i < s.length && k < n) { if (s[i] === ' ') k++; else if (s[i] === '\t') k += 4 - (k % 4); else break; i++; } return s.slice(i); };
const isTable = (L, i) => i + 1 < L.length && L[i].includes('|') && L[i + 1].includes('-') && L[i + 1].includes('|') && DELIM.test(L[i + 1]);
const starts = (L, i) => { const s = L[i]; return HEAD.test(s) || RULE.test(s) || FENCE.test(s) || QUOTE.test(s) || /^ {0,3}\$\$/.test(s) || NOTE.test(s) || isTable(L, i) || (ITEM.test(s) && !blank(ITEM.exec(s)[4])); };

/** 一列表格切成一格一格：\| 是字，[[頁|字]] 裡的 | 也不切 */
export function cells(s) {
  const out = []; let cur = '', t = s.trim(); if (t.startsWith('|')) t = t.slice(1);
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '\\' && t[i + 1] === '|') { cur += '|'; i++; continue; }
    if (t[i] === '[' && t[i + 1] === '[') { const e = near(t, ']]', i + 2, 200); if (e > 0) { cur += t.slice(i, e + 2); i = e + 1; continue; } }
    if (t[i] === '|') { out.push(cur.trim()); cur = ''; continue; }
    cur += t[i];
  }
  if (cur.trim() || !t.endsWith('|')) out.push(cur.trim());
  return out;
}

/** 讀成樹。o：{ breaks, chat, tags } */
export function parse(text, o = {}) {
  const src = String(text ?? '').slice(0, MAX).replace(/\r\n?/g, '\n'), L = src.split('\n'), cx = { heads: 0, tasks: 0, notes: new Map(), o };
  const out = block(L, 0, 0, cx); out.notes = cx.notes; return out;
}
function block(L, base, deep, cx) {
  const out = []; let i = 0;
  const add = (b, from) => { b.from = base + from; b.to = base + i; out.push(b); };
  if (deep > DEEP) { const t = L.join('\n'); if (t.trim()) { i = L.length; add({ t: 'p', c: [t] }, 0); } return out; }
  while (i < L.length) {
    const s = L[i], at = i; let m;
    if (blank(s)) { i++; continue; }
    if ((m = FENCE.exec(s)) && !(m[2][0] === '`' && m[3].includes('`'))) {
      const ch = m[2][0], n = m[2].length, pad = m[1].length, body = []; i++;
      const close = new RegExp('^ {0,3}\\' + ch + '{' + n + ',}[ \\t]*$');
      while (i < L.length && !close.test(L[i])) body.push(dedent(L[i++], pad));
      i++; if (i > L.length) i = L.length; add({ t: 'code', lang: m[3].trim().split(/\s+/)[0].slice(0, 24), v: body.join('\n') }, at); continue;
    }
    if (/^ {0,3}\$\$/.test(s)) {
      const one = /^ {0,3}\$\$(.+?)\$\$[ \t]*$/.exec(s); if (one) { i++; add({ t: 'math', v: one[1] }, at); continue; }
      let e = -1; for (let k = i + 1; k < L.length && k < i + 60; k++) if (/\$\$[ \t]*$/.test(L[k])) { e = k; break; }
      if (e > 0) { const body = [s.replace(/^ {0,3}\$\$/, ''), ...L.slice(i + 1, e), L[e].replace(/\$\$[ \t]*$/, '')]; i = e + 1; add({ t: 'math', v: body.join('\n').trim() }, at); continue; }
    }
    if ((m = HEAD.exec(s)) && m[2] !== undefined) { i++; const v = m[2].replace(/(?:^|[ \t]+)#+[ \t]*$/, '').trim(); add({ t: 'h', level: m[1].length, n: cx.heads++, c: inline(v, cx.o), v }, at); continue; }
    if (RULE.test(s)) { i++; add({ t: 'hr' }, at); continue; }
    if (QUOTE.test(s)) {
      const body = []; while (i < L.length && !blank(L[i]) && (QUOTE.test(L[i]) || !starts(L, i))) body.push(L[i++].replace(QUOTE, ''));
      m = CALL.exec(body[0] || ''); const b = m ? { t: 'call', kind: m[1].toLowerCase(), title: inline(m[2], cx.o), kids: block(['', ...body.slice(1)], base + at, deep + 1, cx) } : { t: 'quote', kids: block(body, base + at, deep + 1, cx) };
      add(b, at); continue;
    }
    if ((m = NOTE.exec(s))) { i++; const v = [m[2]]; while (i < L.length && !blank(L[i]) && indent(L[i]) >= 2) v.push(L[i++].trim()); if (!cx.notes.has(m[1])) cx.notes.set(m[1], { n: cx.notes.size + 1, c: inline(v.join('\n'), cx.o) }); add({ t: 'note', id: m[1] }, at); continue; }
    if (isTable(L, i)) {
      const head = cells(L[i]), align = cells(L[i + 1]).map((x) => (/^:.*:$/.test(x) ? 'center' : /:$/.test(x) ? 'right' : '')), rows = []; i += 2;
      if (head.length <= 60) { while (i < L.length && !blank(L[i]) && L[i].includes('|') && !FENCE.test(L[i]) && !HEAD.test(L[i])) rows.push(cells(L[i++]).slice(0, head.length)); add({ t: 'table', head: head.map((x) => inline(x, cx.o)), align, rows: rows.map((r) => r.map((x) => inline(x, cx.o))) }, at); continue; }
      i = at;
    }
    if ((m = ITEM.exec(s)) && (m[4] || m[3] || s.trim().length <= 4)) { list(L, i, base, deep, cx, m, (b, n) => { i = n; add(b, at); }); continue; }
    const body = [L[i++].trim()]; while (i < L.length && !blank(L[i]) && !starts(L, i)) body.push(L[i++].trim());
    const c = inline(body.join('\n'), cx.o); add(c.length === 1 && c[0].t === 'img' ? { t: 'fig', ...c[0], t2: 'img' } : c.length && c.every((x) => x.t === 'img' || x.t === 'br' || (typeof x === 'string' && blank(x))) && c.filter((x) => x.t === 'img').length > 1 ? { t: 'figs', c: c.filter((x) => x.t === 'img') } : { t: 'p', c }, at);
    if (out.at(-1).t2) { out.at(-1).t = 'fig'; delete out.at(-1).t2; }
  }
  return out;
}
/** 一串清單：同一層的一項一項收，更裡面的（縮排多 2 格以上）交給下一層 */
function list(L, i, base, deep, cx, first, done) {
  const lv = indent(first[1]), num = /\d/.test(first[2]), sign = num ? first[2].slice(-1) : first[2], b = { t: 'list', num, start: num ? parseInt(first[2], 10) : 1, items: [], loose: false };
  while (i < L.length) {
    const m = ITEM.exec(L[i]); if (!m || indent(m[1]) >= lv + 2 || indent(m[1]) < lv - 1) break;
    if (/\d/.test(m[2]) !== num || (num ? m[2].slice(-1) : m[2]) !== sign || (RULE.test(L[i]) && !num)) break;
    const at = i, body = [m[4] || '']; let gap = false; i++;
    const t = TASK.exec(body[0]); if (t) body[0] = body[0].slice(t[0].length);
    while (i < L.length) {
      if (blank(L[i])) { let k = i; while (k < L.length && blank(L[k])) k++; if (k >= L.length || indent(L[k]) < lv + 2) break; body.push(''); i++; gap = true; continue; }
      const deepIn = indent(L[i]) >= lv + 2;
      if (!deepIn && (starts(L, i) || ITEM.test(L[i]) || gap)) break;
      body.push(deepIn ? dedent(L[i], lv + 2) : L[i].trim()); i++;
    }
    b.loose ||= gap; const it = { on: t ? t[1] !== ' ' : null, line: base + at, n: t ? cx.tasks++ : -1 }; it.kids = block(body, base + at, deep + 1, cx); b.items.push(it);
    let k = i; while (k < L.length && blank(L[k])) k++;   // 項目之間空一行，還是同一串
    if (k > i && k < L.length) { const nx = ITEM.exec(L[k]); if (nx && indent(nx[1]) >= lv - 1 && indent(nx[1]) < lv + 2 && /\d/.test(nx[2]) === num && !(RULE.test(L[k]) && !num)) { b.loose = true; i = k; } }
  }
  done(b, i);
}

// ---------- 一行裡面 ----------
const NEXT = /[\\`*_~=[\]!<$#\n&]|https:\/\//g, PUNC = /[!-/:-@[-`{-~\u2010-\u2027\u2030-\u205e\u3000-\u303f\uff00-\uff0f\uff1a-\uff20\uff3b-\uff40\uff5b-\uff65]/, ESC = /[!-/:-@[-`{-~]/;
const wide = (c) => !!c && c.charCodeAt(0) >= 0x2e80, space = (c) => !c || /\s/.test(c), punc = (c) => !!c && PUNC.test(c), digit = (c) => !!c && c >= '0' && c <= '9';
const URLISH = /https:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+/y, ENT = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: '\u00a0' };
const TAGS = new Set(['u', 'kbd', 'sub', 'sup', 'mark']);
/** 裸網址：句尾的標點不算，括號要成對 */
function bare(s) { let u = s; for (;;) { const c = u.at(-1); if (/[.,;:!?'*_~]/.test(c)) u = u.slice(0, -1); else if (c === ')' && u.split(')').length > u.split('(').length) u = u.slice(0, -1); else if (c === ']' && !u.includes('[')) u = u.slice(0, -1); else return u; } }
/** 每個 [ 對到哪一個 ]（跳過 \[ 和 `程式碼`）：先算一次，後面就不用回頭找 */
function pairs(s) { const to = new Map(), st = []; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '\\') i++; else if (c === '`') { let n = 1; while (s[i + n] === '`') n++; const e = s.indexOf('`'.repeat(n), i + n); i = e > 0 && e - i < 2000 ? e + n - 1 : i + n - 1; } else if (c === '[') st.push(i); else if (c === ']' && st.length) to.set(st.pop(), i); } return to; }
/** (網址 "標題") */
function dest(s, i) {
  let k = i + 1, deep = 0, u = ''; while (s[k] === ' ') k++;
  if (s[k] === '<') { const e = near(s, '>', k, 2048); if (e < 0) return null; u = s.slice(k + 1, e); k = e + 1; } else for (; k < s.length && k - i < 2048; k++) { const c = s[k]; if (c === '\\' && ESC.test(s[k + 1] || '')) { u += s[++k]; continue; } if (c === '(') { if (++deep > 12) return null; } else if (c === ')') { if (!deep--) break; } else if (/\s/.test(c)) break; u += c; }
  let title = ''; const m = /^\s+(?:"([^"\n]{0,300})"|'([^'\n]{0,300})')/.exec(s.slice(k, k + 310)); if (m) { title = m[1] ?? m[2]; k += m[0].length; }
  while (s[k] === ' ') k++; return s[k] === ')' ? { u: u.trim(), title, end: k + 1 } : null;
}

/** 一行裡的東西 → 字串與節點的陣列。inLink＝已經在連結裡，不再認連結 */
export function inline(s, o = {}, inLink = false) {
  if (!s) return [];
  if (s.search(NEXT) < 0 && !s.includes('\n')) return [s];
  const root = { kids: [] }, st = [root], open = new Map(), fail = new Set(), br = s.includes('[') ? pairs(s) : null; let buf = '', i = 0;
  const flush = () => { if (buf) { st.at(-1).kids.push(buf); buf = ''; } }, put = (x) => { flush(); st.at(-1).kids.push(x); };
  const count = (k, n) => open.set(k, (open.get(k) || 0) + n);
  /** 把第 k 層以上沒收尾的全部放回普通的字 */
  const unwind = (k) => { const low = st[k - 1]; for (let j = k; j < st.length; j++) { const f = st[j]; if (f.lit()) low.kids.push(f.lit()); for (const x of f.kids) low.kids.push(x); count(f.key, -1); } st.length = k; };
  while (i < s.length) {
    NEXT.lastIndex = i; const hit = NEXT.exec(s), at = hit ? hit.index : s.length; if (at > i) { buf += s.slice(i, at); i = at; } if (i >= s.length) break;
    const c = s[i], prev = s[i - 1];
    if (c === '\\') {
      const n = s[i + 1]; if (n === '\n') { put({ t: 'br' }); i += 2; continue; }
      if (n === '(' || n === '[') { const e = near(s, n === '(' ? '\\)' : '\\]', i + 2, 800); if (e > 0) { put({ t: 'tex', v: s.slice(i + 2, e), dp: n === '[' }); i = e + 2; continue; } }
      if (n && ESC.test(n)) { buf += n; i += 2; continue; }
      buf += c; i++; continue;
    }
    if (c === '\n') { const two = /[ \t]{2}$/.test(buf); buf = buf.replace(/[ \t]+$/, ''); if (o.breaks !== false || two) put({ t: 'br' }); else if (!(wide(buf.at(-1)) && wide(s[i + 1]))) buf += ' '; i++; while (s[i] === ' ') i++; continue; }
    if (c === '`') {
      let n = 1; while (s[i + n] === '`') n++; let e = -1;
      if (!fail.has(n)) for (let k = s.indexOf('`', i + n); k >= 0;) { let q = 1; while (s[k + q] === '`') q++; if (q === n) { e = k; break; } k = s.indexOf('`', k + q); }
      if (e < 0) { fail.add(n); buf += s.slice(i, i + n); i += n; continue; }
      let v = s.slice(i + n, e).replace(/\n/g, ' '); if (v.length > 2 && v[0] === ' ' && v.at(-1) === ' ' && v.trim()) v = v.slice(1, -1); put({ t: 'code', v }); i = e + n; continue;
    }
    if (c === '$') {
      const two = s[i + 1] === '$', a = i + (two ? 2 : 1), lim = Math.min(s.length, a + 600); let e = -1;
      if (two) { const k = near(s, '$$', a, 600); if (k > a) e = k; } else if (!space(s[a]) && s[a] !== '$') for (let k = a; k < lim && s[k] !== '\n'; k++) { if (s[k] === '\\') { k++; continue; } if (s[k] === '$') { if (!space(s[k - 1]) && !digit(s[k + 1])) e = k; break; } }   // $5 和 $10 是錢，不是公式
      if (e < 0) { buf += two ? '$$' : '$'; i = a; continue; }
      put({ t: 'tex', v: s.slice(a, e), dp: two }); i = e + (two ? 2 : 1); continue;
    }
    if (c === '!' && s[i + 1] === '[') {
      if (s[i + 2] === '[') { const e = near(s, ']]', i + 3, 300); if (e > 0 && !s.slice(i, e).includes('\n')) { const [src, alt] = s.slice(i + 3, e).split('|'); put({ t: 'img', src: src.trim(), alt: (alt || '').trim(), wiki: true }); i = e + 2; continue; } }   // Obsidian 的 ![[圖.png]]
      const e = br.get(i + 1), d = e != null && s[e + 1] === '(' ? dest(s, e + 1) : null; if (d) { put({ t: 'img', src: d.u, alt: s.slice(i + 2, e).replace(/\\([!-/:-@[-`{-~])/g, '$1').slice(0, 300), title: d.title }); i = d.end; continue; }
      buf += '!'; i++; continue;
    }
    if (c === '!') { buf += c; i++; continue; }
    if (c === '[') {
      if (s[i + 1] === '[' && !inLink) { const e = near(s, ']]', i + 2, 300), v = e > 0 ? s.slice(i + 2, e) : ''; if (v.trim() && !/[\n[\]]/.test(v)) { const p = v.indexOf('|'), full = p < 0 ? v : v.slice(0, p), k = full.indexOf('#'); put({ t: 'wiki', name: (k < 0 ? full : full.slice(0, k)).trim(), at: k < 0 ? '' : full.slice(k + 1).trim(), label: p < 0 ? '' : v.slice(p + 1).trim() }); i = e + 2; continue; } }
      const e = br.get(i);
      if (e != null && s[i + 1] === '^' && e > i + 2 && e - i < 34 && !/\s/.test(s.slice(i, e))) { put({ t: 'fn', id: s.slice(i + 2, e) }); i = e + 1; continue; }
      const d = e != null && !inLink && s[e + 1] === '(' ? dest(s, e + 1) : null; if (d) { put({ t: 'a', href: d.u, title: d.title, c: inline(s.slice(i + 1, e), o, true) }); i = d.end; continue; }
      buf += c; i++; continue;
    }
    if (c === 'h') { URLISH.lastIndex = i; const m = URLISH.exec(s), u = m && !inLink && !(prev && /[A-Za-z0-9]/.test(prev)) ? bare(m[0]) : ''; if (u.length > 10) { put({ t: 'a', href: u, c: [u], auto: true }); i += u.length; } else { buf += 'https://'; i += 8; } continue; }
    if (c === '<') {
      const m = /^<(?:(https:\/\/[^\s<>]{3,2000})|(\/?)(br|u|kbd|sub|sup|mark)[ \t]*\/?)>/i.exec(s.slice(i, i + 2020)); if (!m) { buf += c; i++; continue; }
      i += m[0].length; if (m[1]) { put({ t: 'a', href: m[1], c: [m[1]], auto: true }); continue; }
      const k = m[3].toLowerCase(); if (k === 'br') { put({ t: 'br' }); continue; }
      flush(); if (!m[2]) { if (st.length < 60) { const raw = m[0]; st.push({ key: '<' + k, kids: [], lit: () => raw }); count('<' + k, 1); } continue; }
      if (open.get('<' + k) > 0 && TAGS.has(k)) { let q = st.length - 1; while (st[q].key !== '<' + k) q--; if (q + 1 < st.length) unwind(q + 1); const f = st.pop(); count(f.key, -1); put({ t: k === 'mark' ? 'm' : k, c: f.kids }); } else buf += m[0];
      continue;
    }
    if (c === '&') { const m = /^&(amp|lt|gt|quot|nbsp);/.exec(s.slice(i, i + 8)); if (m) { buf += ENT[m[1]]; i += m[0].length; } else { buf += c; i++; } continue; }
    if (c === '#') { const m = o.tags && (space(prev) || (wide(prev) && punc(prev))) ? /^#([^\s#.,;:!?，。；：！？、()（）[\]{}<>"'「」『』|\\/]{1,30})/.exec(s.slice(i, i + 32)) : null; if (m && !/^\d+$/.test(m[1])) { put({ t: 'tag', v: m[1] }); i += m[0].length; } else { buf += c; i++; } continue; }
    if (c === ']') { buf += c; i++; continue; }
    // * _ ~~ ==：成對才算。開頭和收尾看旁邊是不是空白、標點；中文和全形標點不用空格也算
    let n = 1; while (s[i + n] === c) n++; const next = s[i + n], run = s.slice(i, i + n); i += n;
    if (((c === '~' || c === '=') && n !== 2) || n > 3 || (c === '*' && digit(prev) && digit(next))) { buf += run; continue; }
    const loose = c !== '_', left = !space(next) && (!punc(next) || space(prev) || punc(prev) || (loose && (wide(prev) || wide(next)))), right = !space(prev) && (!punc(prev) || space(next) || punc(next) || (loose && (wide(next) || wide(prev))));
    let can = left, end = right; if (c === '_') { can = left && (!right || punc(prev)); end = right && (!left || punc(next)); }
    if (o.chat && (c === '~' || c === '=')) { can &&= space(prev) || punc(prev); end &&= space(next) || punc(next); }   // 「謝謝你~~今天好開心~~」是語氣，不是刪除線
    let rest = n; flush();
    while (end && rest && open.get(c) > 0) {
      let k = st.length - 1; while (k && !(st[k].key === c && !((st[k].both || (can && end)) && (st[k].n0 + n) % 3 === 0 && (st[k].n0 % 3 || n % 3)))) k--;
      if (!k) break; if (k + 1 < st.length) unwind(k + 1);
      const f = st[k], use = c === '~' || c === '=' ? 2 : Math.min(2, f.n, rest); rest -= use; f.n -= use;
      const x = { t: c === '~' ? 's' : c === '=' ? 'm' : use === 2 ? 'b' : 'i', c: f.kids }; if (f.n) f.kids = [x]; else { st.pop(); count(c, -1); st.at(-1).kids.push(x); }
    }
    if (!rest) continue;
    if (can && st.length < 60) { const f = { key: c, n: rest, n0: n, both: can && end, kids: [], lit: () => c.repeat(f.n) }; st.push(f); count(c, 1); } else buf += c.repeat(rest);
  }
  flush(); if (st.length > 1) unwind(1);
  const out = []; for (const x of root.kids) if (typeof x === 'string' && typeof out.at(-1) === 'string') out[out.length - 1] += x; else out.push(x);   // 相鄰的字接起來
  return out;
}

// ---------- 畫 ----------
const COMMENT = { py: '#', python: '#', rb: '#', ruby: '#', sh: '#', bash: '#', shell: '#', yaml: '#', yml: '#', toml: '#', r: '#', sql: '--', lua: '--' };
const WORDS = new Set('abstract and as async await begin bool boolean break case catch char class const continue create def default defer del delete do double elif else end enum except export extends false finally float fn for foreach from func function go if impl implements import in int interface into is let long match mut namespace new nil none not null of or package pass private protected pub public raise return select self static string struct super switch table then this throw throws trait true try type typeof undefined union unless until update use using val var void when where while with yield'.split(' '));
/** 程式碼上一點點色：註解、字串、數字、常見的關鍵字。太長就不上色 */
function tint(v, lang) {
  if (v.length > 8000 || /^(text|txt|plain|md|markdown)$/i.test(lang)) return v;
  const line = COMMENT[lang.toLowerCase()], out = []; let last = 0; const re = /(\/\/[^\n]*|\/\*[\s\S]{0,4000}?\*\/|--[^\n]*|#[^\n]*)|("(?:[^"\\\n]|\\.){0,400}"|'(?:[^'\\\n]|\\.){0,400}'|`(?:[^`\\]|\\.){0,400}`)|\b(\d[\w.]*)\b|\b([A-Za-z_]\w*)\b/g;
  for (let m; (m = re.exec(v));) {
    const k = m[1] ? ((m[1].startsWith('#') && line !== '#') || (m[1].startsWith('--') && line !== '--') || (m[1].startsWith('//') && line) ? '' : 'c') : m[2] ? 's' : m[3] ? 'n' : WORDS.has(m[4]) || (line === '--' && WORDS.has(m[4].toLowerCase())) ? 'k' : '';
    if (!k) { if (m[1]) re.lastIndex = m.index + (m[1].startsWith('--') || m[1].startsWith('//') ? 2 : 1); continue; }
    if (m.index > last) out.push(v.slice(last, m.index)); out.push(h('i', { class: k }, m[0])); last = m.index + m[0].length;
  }
  if (last < v.length) out.push(v.slice(last)); return out;
}
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
/** 只收 https；其他一律不當網址 */
export const safeURL = (u) => { try { const x = new URL(String(u)); return x.protocol === 'https:' && x.hostname.includes('.') && !x.username && !x.password ? x.href : ''; } catch { return ''; } };
const han = (c) => /[\u2e80-\u9fff\uf900-\ufaff\uac00-\ud7af]/.test(words(c));
const words = (c) => c.map((x) => (typeof x === 'string' ? x : x.c ? words(x.c) : x.v || x.label || x.name || '')).join('');

/** 句子裡可以按的字。不用 <button>：那會變成一整塊，長的字不會跟著句子換行 */
const act = (sel, props, run, ...kids) => h(sel, { role: 'button', tabindex: '0', ...props, onclick: run, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); run(e); } } }, ...kids);
function anchor(x, o) {
  const url = safeURL(x.href), kids = draw(x.c, o);
  if (url) {
    const shown = x.auto ? null : /^(?:https?:\/\/)?((?:[\w-]+\.)+[a-z]{2,})(?:[/?#]|$)/i.exec(words(x.c).trim()), real = host(url), fake = shown && shown[1].replace(/^www\./, '').toLowerCase() !== real;
    return h('a.md-a', { href: url, target: '_blank', rel: 'noopener noreferrer', title: url, 'data-no-hans': x.auto ? '' : undefined }, x.auto ? tidy(url) : kids, fake && h('small', '（' + real + '）'));   // 字寫一個網址、其實連去另一個：把真的寫出來
  }
  const to = o.link?.(x.href, words(x.c)); if (typeof to === 'function') return x.href.startsWith('#t=') ? h('button.md-time', { onclick: to }, kids) : act('a.md-a', null, to, kids);
  if (typeof to === 'string' && to) return h('a.md-a', { href: to }, kids);
  return kids;
}
const tidy = (u) => { let t = u.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, ''); try { t = decodeURI(t); } catch { /* 編碼壞掉：照原樣 */ } return t.length > 60 ? t.slice(0, 44) + '…' + t.slice(-12) : t; };
function picture(x, o, block) {
  let src = x.src; const own = o.img?.(src, x.alt); if (own && typeof own === 'object' && own.nodeType) return own;
  if (own) src = own; else if (!okImg(src)) { const u = safeURL(src); if (!u) return h('span.md-miss', icon('image', 15), x.alt || '圖片不見了'); if (!o.remote) return h('a.md-a.md-far', { href: u, target: '_blank', rel: 'noopener noreferrer', title: u }, icon('image', 15), h('span', x.alt || '圖片'), h('small', host(u))); src = u; }
  const im = h('img.md-img', { alt: x.alt || '', key: String(x.src), keep: true, loading: 'lazy' }), miss = () => im.replaceWith(h('span.md-miss', icon('image', 15), x.alt || '圖片讀不到'));
  const put = () => Promise.resolve(typeof src === 'function' ? src() : src).then((u) => { if (u) im.src = u; else miss(); }, miss);
  im.addEventListener('error', () => { if (im.src) miss(); });
  if (typeof src !== 'string' && 'IntersectionObserver' in globalThis) { const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); put(); } }, { rootMargin: '400px' }); io.observe(im); } else put();
  return block && o.zoom ? h('button.md-zoom', { 'aria-label': '看圖片' + (x.alt ? '：' + x.alt : ''), onclick: () => o.zoom(x.src, x.alt) }, im) : im;
}
/** 一行裡的節點 */
function draw(list, o) {
  return list.map((x) => {
    if (typeof x === 'string') return x;
    switch (x.t) {
      case 'b': return h('strong', draw(x.c, o));
      case 'i': return h('em', { class: han(x.c) && 'han' }, draw(x.c, o));
      case 's': return h('del', draw(x.c, o));
      case 'm': return h('mark', draw(x.c, o));
      case 'u': case 'kbd': case 'sub': case 'sup': return h(x.t, draw(x.c, o));
      case 'code': return h('code', { 'data-no-hans': '' }, x.v);
      case 'br': return h('br');
      case 'tex': return tex(x.v, { display: !!x.dp });
      case 'a': return anchor(x, o);
      case 'img': return picture(x, o, false);
      case 'tag': return o.tag ? act('a.md-tag', null, () => o.tag(x.v), '#' + x.v) : '#' + x.v;
      case 'wiki': { const label = x.label || (x.name && x.at ? x.name + ' › ' + x.at : x.name || x.at), p = o.page?.(x.name, x.at); return p ? act('a.md-wiki', { class: p.missing && 'none', title: p.missing ? '還沒有這一頁' : undefined }, p.run, label) : o.page === undefined ? '[[' + label + ']]' : label; }
      case 'fn': { const n = o.notes?.get(x.id); return n ? h('sup.md-fn', h('button', { 'aria-label': '註 ' + n.n, onclick: (e) => e.currentTarget.closest('.md')?.querySelector('[data-note="' + n.n + '"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }) }, String(n.n))) : '[^' + x.id + ']'; }
      default: return null;
    }
  });
}
const CALLS = { note: ['pencil', '筆記'], info: ['info', '說明'], tip: ['lightbulb', '小提醒'], hint: ['lightbulb', '小提醒'], important: ['circle-alert', '重要'], warning: ['alert', '注意'], caution: ['alert', '注意'], danger: ['alert', '危險'], question: ['circle-help', '問題'], faq: ['circle-help', '問題'], success: ['circle-check', '完成'], check: ['circle-check', '完成'], todo: ['list-checks', '待辦'], quote: ['quote', '引用'], example: ['list', '例子'], abstract: ['text-quote', '摘要'], summary: ['text-quote', '摘要'] };
function show(b, o) {
  switch (b.t) {
    case 'p': return h('p', draw(b.c, o));
    case 'h': return h('h' + Math.min(6, (o.level || 2) + b.level - 1), { class: 'l' + b.level, data: { h: b.n } }, draw(b.c, o));
    case 'hr': return h('hr');
    case 'fig': return h('figure', picture(b, o, true), b.alt && h('figcaption', b.alt));
    case 'figs': return h('div.md-figs', { style: { '--n': Math.min(3, b.c.length) } }, b.c.map((x) => h('figure', picture(x, o, true), x.alt && h('figcaption', x.alt))));
    case 'quote': return h('blockquote', b.kids.map((x) => show(x, o)));
    case 'call': { const [glyph, label] = CALLS[b.kind] || CALLS.note, tone = /^(warning|caution|danger|important)$/.test(b.kind) ? 'warn' : ''; return h('aside.md-call', { class: tone }, h('p.md-call-t', icon(glyph, 17), h('span', b.title.length ? draw(b.title, o) : label)), b.kids.map((x) => show(x, o))); }
    case 'math': return h('div.md-math', { tabindex: '0', role: 'group', 'aria-label': '公式' }, tex(b.v, { display: true }));
    case 'code': return h('div.md-code', { class: b.v.includes('\n') ? '' : 'one' }, h('div.md-code-h', h('span', { 'data-no-hans': '' }, b.lang), h('button', { onclick: async (e) => { const t = e.currentTarget, ok = await copy(b.v); t.textContent = ok ? '複製好了' : '選取後複製'; setTimeout(() => { t.textContent = '複製'; }, 1600); } }, '複製')), h('pre', { tabindex: '0', 'data-no-hans': '' }, h('code', tint(b.v, b.lang))));
    case 'list': { const todo = b.items.some((x) => x.on != null); return h(b.num ? 'ol' : 'ul', { class: [b.loose && 'loose', todo && 'todo'], start: b.num && b.start !== 1 ? b.start : undefined, style: b.num ? { '--w': String(b.start + b.items.length - 1).length } : null }, b.items.map((x) => item(x, o))); }
    case 'table': return h('div.md-tbl', { tabindex: '0', role: 'region', 'aria-label': '表格' }, h('table', h('thead', h('tr', b.head.map((c, i) => h('th', { scope: 'col', class: b.align[i] }, draw(c, o))))), h('tbody', b.rows.map((r) => h('tr', b.head.map((_, i) => h('td', { class: b.align[i] }, draw(r[i] || [], o))))))));
    default: return null;
  }
}
/** 清單的一項：第一段不包 <p>，字才會跟符號對齊 */
function item(x, o) {
  const [a, ...rest] = x.kids, lead = a && a.t === 'p' ? h('span.md-li', draw(a.c, o)) : a ? show(a, o) : null, kids = [lead, rest.map((k) => show(k, o))];
  if (x.on == null) return h('li', kids);
  const label = words(a?.c || []).slice(0, 60) || '這一項';
  return h('li.md-task', { class: x.on && 'on' }, o.task ? h('button.md-box', { role: 'checkbox', 'aria-checked': x.on, 'aria-label': label, onclick: () => o.task(x.n, !x.on, x.line) }, h('span', icon('check'))) : h('span.md-box', { role: 'img', 'aria-label': x.on ? '做好了' : '還沒做' }, h('span', icon('check'))), h('div', kids));
}

export function md(text, o = {}) {
  const tree = Array.isArray(text) ? text : parse(text, { breaks: o.breaks, chat: o.chat, tags: !!o.tag }), notes = tree.notes || new Map(), p = { ...o, notes };
  return [...tree.map((b) => show(b, p)).filter(Boolean), notes.size ? h('ol.md-notes', [...notes.values()].map((n) => h('li', { data: { note: n.n } }, draw(n.c, p)))) : null].filter(Boolean);
}
/** 只排一行裡的東西 */
export const line = (text, o = {}) => draw(inline(String(text ?? '').slice(0, 4000), { breaks: o.breaks, chat: o.chat, tags: !!o.tag }), o);

// ---------- 不畫、只讀 ----------
const walk = (list, fn) => { for (const b of list || []) { if (typeof b === 'string') continue; fn(b); if (b.kids) walk(b.kids, fn); if (b.items) for (const x of b.items) walk(x.kids, fn); if (Array.isArray(b.c)) walk(b.c, fn); if (b.head) { b.head.forEach((c) => walk(c, fn)); b.rows.forEach((r) => r.forEach((c) => walk(c, fn))); } if (b.title && Array.isArray(b.title)) walk(b.title, fn); } };
const say = (list) => list.map((x) => (typeof x === 'string' ? x : x.t === 'br' ? ' ' : x.t === 'img' ? (x.alt ? '〔' + x.alt + '〕' : '〔圖片〕') : x.t === 'wiki' ? x.label || x.name || x.at : x.t === 'tag' ? '#' + x.v : x.t === 'fn' ? '' : x.t === 'a' && x.auto ? tidy(x.href) : x.c ? say(x.c) : x.v || '')).join('');
function told(list) { return list.flatMap((b) => (b.t === 'p' || b.t === 'h' ? [say(b.c)] : b.t === 'fig' ? ['〔' + (b.alt || '圖片') + '〕'] : b.t === 'figs' ? ['〔' + b.c.length + ' 張圖片〕'] : b.t === 'code' || b.t === 'math' ? [b.v.split('\n').join(' ')] : b.t === 'quote' || b.t === 'call' ? told(b.kids) : b.t === 'list' ? b.items.map((x) => told(x.kids).join(' ')) : b.t === 'table' ? [b.head.map(say).join(' '), ...b.rows.map((r) => r.map(say).join(' '))] : [])).filter((x) => x && x.trim()); }
/** 拿掉符號的純文字。max：最多幾個字（超過加「…」）；lines：保留分行 */
export function plain(text, max = 0, { lines = false, chat = false } = {}) { const s = String(text ?? ''), t = told(parse(max ? s.slice(0, max * 5 + 1500) : s, { chat })).join(lines ? '\n' : ' ').replace(lines ? /[ \t]+/g : /\s+/g, ' ').trim(), a = [...t]; return max && a.length > max ? a.slice(0, max).join('').trimEnd() + '…' : t; }
export function outline(text) { const out = []; walk(parse(text), (b) => { if (b.t === 'h') out.push({ level: b.level, text: say(b.c), n: b.n, line: b.from }); }); return out; }
export function refs(text) { const r = { pages: [], pics: [], tags: [], urls: [] }; walk(parse(text, { tags: true }), (x) => { if (x.t === 'wiki' && x.name) r.pages.push({ name: x.name, at: x.at }); else if (x.t === 'img' || x.t === 'fig') r.pics.push({ src: x.src, alt: x.alt }); else if (x.t === 'tag') r.tags.push(x.v); else if (x.t === 'a') r.urls.push(x.href); }); return r; }
const RICH = /(^|\n) {0,3}(?:#{1,6} \S|[-*+] \S|\d{1,3}[.)] \S|> ?\S|```|~~~|\$\$|([-*_])(?:[ \t]*\2){2,}[ \t]*(?:\n|$))|\*\*[^\s*]|(^|[^*\w])\*[^\s*][^*\n]*\*|(^|[^\w])__?[^\s_]|~~[^\s~]|==[^\s=]|`[^`\n]+`|\[[^\]\n]+\]\(|\$[^\s$][^$\n]*\$(?!\d)|\\[([]|\|[ \t]*:?-+:?[ \t]*(?:\||\n|$)|<(?:br|u|kbd|sub|sup|mark)\b/;
export const isRich = (text) => { const s = String(text ?? ''); if (!RICH.test(s.slice(0, 20000))) return false; const t = parse(s, { chat: true }); return !(t.length <= 1 && (!t[0] || (t[0].t === 'p' && t[0].c.every((x) => typeof x === 'string' || x.t === 'br' || (x.t === 'a' && x.auto))))) && !t.every((b) => b.t === 'p' && b.c.every((x) => typeof x === 'string' || x.t === 'br' || (x.t === 'a' && x.auto))); };
