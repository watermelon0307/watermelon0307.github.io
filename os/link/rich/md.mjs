// 聊天訊息的排版：一個小的 Markdown。這裡只把字變成一棵樹，不碰畫面（畫成節點在 view.mjs），所以可以直接在 node 裡測。
//
//   parse(字, { act }) → { plain, wide, k:[區塊…] }     plain(字, 60) → 去掉標記的一行（列表預覽、引用）     link(網址) → { href, host } 或 null
//
// 寧可少認，不要認錯：大家每天打的是中文、顏文字、~、*笑*、1. 2.，這些看起來要跟打的一樣。
//   **粗** ~~刪~~ `碼` ||藏|| _斜_ [字](https://…)   都在同一行裡，標記內側不能是空白
//   *斜* 只認英文（*really*）；*笑* 是動作，照原樣。角色說的話（act）裡 *動作* 會變斜體，跟以前一樣
//   # 標題   > 引用（要有空白）   - 清單、1. 清單（至少兩項；- [ ] 一項也算）   ``` 程式   |表|格|   ---（上下都要有字）
//   $公式$   $$公式$$   \(公式\)   \[公式\]   看不懂的公式照原樣；$5、$100-$200 是錢
//   沒有跳脫符號，不然 \(^o^)/ 和 ¯\_(ツ)_/¯ 的手會不見。要打出標記本身就放進 `…`
// 每一種收尾只往後找一次，2,000 個 *[( 也不會變慢（tools/link-test/rich.test.mjs）。
import { tex } from './math.mjs';

// ---------- 字的種類 ----------
const EN = 1, WORD = 2, WIDE = 4;   // 英數、任何文字、中日韓
const LETTER = /[\p{L}\p{N}]/u;
const kinds = new Map();
/** 一個字是什麼。代理對（少見的漢字、表情）一律當文字 */
function kind(c) {
  if (c === undefined) return 0; const n = c.charCodeAt(0);
  if (n < 128) return (n > 47 && n < 58) || (n > 64 && n < 91) || (n > 96 && n < 123) ? EN | WORD : 0;
  let k = kinds.get(n); if (k === undefined) { k = ((n >= 0xd800 && n < 0xe000) || LETTER.test(c) ? WORD : 0) | ((n >= 0x2e80 && n < 0xa000) || (n >= 0xac00 && n < 0xd7b0) || (n >= 0xf900 && n < 0xfb00) || (n >= 0xff00 && n < 0xfff0) ? WIDE : 0); kinds.set(n, k); }
  return k;
}
const blank = (c) => c === undefined || c === ' ' || c === '\t' || c === '\u3000' || c === '\u00a0' || c === '\n';
/** 顏文字裡才會出現的字 */
const FACE = /[´｀・ω▽∀◕‿｡•́̀Дд益﹏╥╯╰□ﾟ°≧≦ェεз▔皿◉⊙◎●○◡⌒￣͡ಥಠ๑✧♡♥☆★ノヽﾉヾσψ╬☉⌣ᴗᵕᵔ˘ˊˋ◠ᆺᴥʘ⊂⊃つづっ∩∇ΦθΘ✿❀꒰꒱⁄˃˂ˇˆ‵′゜ヮ▿▾ლ]/;
/** 從「(」開始是不是一張臉：是的話回傳「)」後面的位置。(*´▽`*) (T_T) 是；(`x`) (**重點**) 不是 */
function face(s, i) {
  let j = i + 1, run = 0, most = 0, mark = false; const end = Math.min(s.length, i + 26);
  for (; j < end; j++) { const c = s[j]; if (c === ')' || c === '）') break; if (c === '(' || c === '（') return 0; if (c === '*' || c === '_' || c === '~' || c === '`' || c === '|' || c === '$' || c === '\\') mark = true; run = kind(c) & WORD && !FACE.test(c) ? run + 1 : 0; if (run > most) most = run; }
  if (j >= end || !mark) return 0;
  const t = s.slice(i + 1, j), odd = FACE.test(t);
  if (/(\*\*|~~|\|\||`|\$)[^*~|`$]*[\p{L}\p{N}][^*~|`$]*\1/u.test(t) && (!odd || most > 1)) return 0;
  return odd ? (most < 4 ? j + 1 : 0) : most < 2 ? j + 1 : 0;
}

// ---------- 網址 ----------
/** 只收 http、https、mailto；帳號密碼藏在網址裡的（https://google.com@壞人.com）不收。host 是真正會去的地方 */
export function link(raw) {
  const s = String(raw).trim(); if (!s || s.length > 1500 || /[\s<>"\\^`{}\u0000-\u001f\u007f\u00a0\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/.test(s)) return null;
  const mail = /^mailto:([\w.+-]{1,64}@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)$/i.exec(s); if (mail) return { href: 'mailto:' + mail[1], host: mail[1] };
  if (!/^https?:\/\/[^/]/i.test(s)) return null;
  try { const u = new URL(s); return /^https?:$/.test(u.protocol) && u.hostname && !u.username && !u.password ? { href: u.href, host: u.host.replace(/^www\./, '') } : null; } catch { return null; }
}
const BARE = /https?:\/\/[\w\-.~:/?#[\]@!$&'()*+,;=%]+/iy;
/** 句子裡直接貼的網址：句尾的標點、沒有對到的括號不算 */
function bare(s, i) {
  BARE.lastIndex = i; const m = BARE.exec(s); if (!m) return ''; let u = m[0], open = 0, shut = 0;
  for (const c of u) if (c === '(') open++; else if (c === ')') shut++;
  while (u) { const z = u[u.length - 1]; if (z === ')' ? shut > open : /[.,;:!?'*~[\]]/.test(z)) { if (z === ')') shut--; u = u.slice(0, -1); } else break; }
  return u;
}
/** 顯示的字像另一個網站（[bank.com](https://壞人.com)）就不能信那個字；README.md 這種檔名不算 */
const poses = (label, host) => { const m = /((?:[a-z0-9-]+\.)+[a-z]{2,})/i.exec(label); return !!m && !/^[^./]+\.(md|txt|pdf|docx?|xlsx?|pptx?|csv|json|html?|css|m?js|ts|py|png|jpe?g|gif|mp[34])$/i.test(label.trim()) && m[1].toLowerCase().replace(/^www\./, '') !== host.toLowerCase().replace(/:\d+$/, ''); };

// ---------- 一行字 ----------
const DEEP = 5, STOP = /[*_~`|$[(（\\<!]|https?:/gi;
/** 兩邊都是英數、反括號：a||b、x**2 這種是程式不是排版 */
const code = (c) => !!(kind(c) & EN) || c === ')' || c === ']';
/** 好喔~~掰掰~~、~~晚安~~：夾在中間的是招呼，那是拉長音，不是要刪掉 */
const COO = /^(?:掰掰|拜拜|bye ?(?:bye)?|[晚早午安]安|謝謝|感[謝恩]|你好|大家好|哈囉|hi|hello|嗨+|好[喔哦啊呀耶的]|[對是][呀啊]|嗯+|哈{2,}|嘿{2,}|嘻{2,}|呵{2,}|嗚{2,}|ㄏ{2,}|耶+|再見|明天見|下次見|待會見|辛苦了|加油)[喔哦呀啊啦囉耶]?$/i;
function inline(s, o, deep = 0) {
  if (deep > DEEP) return s ? [s] : [];
  const out = [], memo = {}; let text = '', i = 0, words = null;
  const node = (n) => { if (text) { out.push(text); text = ''; } out.push(n); };
  /** a 到 b 之間有沒有字、有沒有中文：先數好，問的時候不用再看一次 */
  const count = (bit, a, b) => { if (!words) { words = { [WORD]: new Uint32Array(s.length + 1), [WIDE]: new Uint32Array(s.length + 1) }; for (let n = 0; n < s.length; n++) { const k = kind(s[n]); words[WORD][n + 1] = words[WORD][n] + (k & WORD ? 1 : 0); words[WIDE][n + 1] = words[WIDE][n] + (k & WIDE && k & WORD ? 1 : 0); } } return words[bit][b] - words[bit][a]; };
  const run = (c, a) => { let b = a; while (s[b] === c) b++; return b - a; };
  /** 下一個能收尾的位置。ok 只看左右的字，所以找到的答案後面的人也能用；沒有就記住沒有 */
  const shut = (key, c, from, ok) => {
    const m = memo[key]; if (m && from >= m.from && from <= m.at) return m.at;
    let j = from; for (;;) { j = s.indexOf(c, j); if (j < 0) { j = Infinity; break; } const n = run(c, j); if (ok(j, n)) break; j += n; }
    memo[key] = { from, at: j }; return j;
  };
  const later = (t, from) => { const m = memo[t]; if (m && from >= m.from && from <= m.at) return m.at; const j = s.indexOf(t, from); return (memo[t] = { from, at: j < 0 ? Infinity : j }).at; };
  const kids = (a, b) => inline(s.slice(a, b), o, deep + 1);
  while (i < s.length) {
    STOP.lastIndex = i; const m = STOP.exec(s); if (!m) { text += s.slice(i); break; }
    if (m.index > i) { text += s.slice(i, m.index); i = m.index; }
    const c = s[i], prev = s[i - 1];
    if (c === '(' || c === '（') { const to = face(s, i); if (to) { text += s.slice(i, to); i = to; } else { text += c; i++; } continue; }
    if (c === 'h' || c === 'H') { const u = kind(prev) & EN ? '' : bare(s, i), a = u && link(u); if (a) { node({ t: 'a', ...a, raw: u }); i += u.length; } else { text += m[0]; i += m[0].length; } continue; }
    if (c === '<') { const j = s[i + 1] === 'h' ? later('>', i) : Infinity, a = j < Infinity && link(s.slice(i + 1, j)); if (a) { node({ t: 'a', ...a, raw: s.slice(i + 1, j) }); i = j + 1; } else { text += c; i++; } continue; }
    if (c === '[' || c === '!') {
      const at = c === '!' ? i + 1 : i, j = s[at] === '[' ? later(']', at + 1) : Infinity;
      if (j < Infinity && j - at > 1 && j - at < 300 && s[j + 1] === '(') {
        let k = j + 2, d = 1; const end = Math.min(s.length, k + 1000); for (; k < end; k++) { if (s[k] === '(') d++; else if (s[k] === ')' && !--d) break; }
        const a = !d && link(s.slice(j + 2, k).trim().replace(/\s+"[^"]*"$/, '')), label = s.slice(at + 1, j);
        if (a && label.trim()) { node(label.trim() === s.slice(j + 2, k).trim() || poses(label, a.host) ? { t: 'a', ...a, raw: a.href.replace(/^mailto:/, '') } : { t: 'a', ...a, k: inline(label.replace(/https?:\/\//gi, ''), o, DEEP) }); i = k + 1; continue; }
      }
      text += c; i++; continue;
    }
    if (c === '\\') {   // \(公式\) \[公式\]：要有收尾、裡面真的是公式才算，\(^o^)/ 不會進來
      const q = s[i + 1], j = q === '(' ? later('\\)', i + 2) : q === '[' ? later('\\]', i + 2) : Infinity, f = j - i < 500 && formula(s.slice(i + 2, j), o);
      if (f) { node({ t: 'm', d: q === '[', ...f }); i = j + 2; } else { text += c; i++; } continue;
    }
    const n = run(c, i), a = i + n, next = s[a]; let done = false;
    const wrap = (t, b, more) => { node({ t, k: kids(a, b), ...more }); i = b + n; done = true; };
    if (c === '`') {
      if (n < 4 && next !== undefined) {
        const j = shut('`' + n, '`', a, (_, x) => x === n);
        if (j < Infinity) { let t = s.slice(a, j); if (blank(t[0]) && blank(t[t.length - 1]) && t.trim()) t = t.slice(1, -1); if (t.trim() && !blank(t[0]) && !blank(t[t.length - 1]) && !(prev && FACE.test(prev))) { node({ t: 'code', x: t }); i = j + n; done = true; } }
      }
    } else if (c === '*') {
      const inner = !blank(next);
      if (n === 1 && inner && !(kind(prev) & EN)) {
        const b = shut('*1', '*', a, (j, x) => x === 1 && !blank(s[j - 1]) && !(kind(s[j + 1]) & EN));
        // 英文才算斜體；一個字母的 *o* 是眼睛
        if (b < Infinity && b - a < 400 && (o.act ? count(WIDE, a, b) > 0 || (b - a > 1 && count(WORD, a, b) > 0) : kind(next) & EN && b - a > 1 && !count(WIDE, a, b))) wrap('i', b, count(WIDE, a, b) ? { act: true } : null);
      } else if (n === 2 && inner && !(kind(prev) & EN && next >= '0' && next <= '9')) {
        const b = shut('**', '*', a, (j, x) => x > 1 && x < 4 && !blank(s[j - 1])), z = b < Infinity ? b + run('*', b) - 2 : 0;
        if (z && count(WORD, a, z)) wrap('b', z);
      } else if (n === 3 && inner) {
        const b = shut('***', '*', a, (j, x) => x === 3 && !blank(s[j - 1]));
        if (b < Infinity && count(WORD, a, b)) { node({ t: 'b', k: [{ t: 'i', k: kids(a, b) }] }); i = b + 3; done = true; }
      }
    } else if (c === '_') {
      // 兩邊一樣的是臉（ㅠ_ㅠ、ಠ_ಠ）；_ _ 是鞠躬；英數中間的是檔名
      if (n === 1 && !(kind(prev) & EN) && prev !== next && !FACE.test(prev || '') && !(prev === ' ' && s[i - 2] === '_') && (kind(next) & WORD || /[「『《〈（“‘"']/.test(next || ''))) {
        const b = shut('_', '_', a, (j, x) => x === 1 && !blank(s[j - 1]) && !(kind(s[j + 1]) & EN) && s[j + 1] !== s[j - 1] && (kind(s[j - 1]) & WORD || /[」』》〉）”’"'。，、！？!?.,…~%]/.test(s[j - 1])));
        if (b < Infinity && b - a < 400 && count(WORD, a, b)) wrap('i', b);
      }
    } else if (c === '~') {
      if (n === 2 && !blank(next)) { const b = shut('~', '~', a, (j, x) => x === 2 && !blank(s[j - 1])); if (b < Infinity && count(WORD, a, b) && !(b - a < 9 && COO.test(s.slice(a, b)))) wrap('s', b); }
    } else if (c === '|') {
      // 臉旁邊的 || 是汗；a||b||c 是程式
      if (n === 2 && !blank(next) && !/[-_=^.;<>@]/.test(prev || '') && !(code(prev) && (kind(next) & EN || next === '('))) { const b = shut('|', '|', a, (j, x) => x === 2 && !blank(s[j - 1]) && !(code(s[j - 1]) && kind(s[j + 1]) & EN)); if (b < Infinity) wrap('sp', b); }
    } else if (c === '$') {
      if (n < 3 && !blank(next) && !(kind(prev) & EN)) {
        const b = shut('$' + n, '$', a, (j, x) => x === n && !blank(s[j - 1]) && s[j - 1] !== '\\' && !(kind(s[j + 1]) & EN)), f = b < Infinity && b - a < 500 && formula(s.slice(a, b), o, n === 1);
        if (f) { node({ t: 'm', d: n === 2, ...f }); i = b + n; done = true; }
      }
    }
    if (!done) { text += s.slice(i, a); i = a; }
  }
  if (text) out.push(text);
  return out;
}
/** 是不是公式：要有運算、上下標或指令；錢、金額範圍、單純的數字都不是。soft＝一個 $ 的，比較嚴 */
function formula(x, o, soft) {
  const t = x.trim(); if (!t || o.tries > 24 || (soft && t !== x)) return null;
  const cmd = /\\[A-Za-z{|,;]/.test(t), wide = /[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(t.replace(/\\(?:text|mbox|mathrm|textbf)\{[^{}]*\}/g, ''));
  if (soft && wide && !cmd) return null;
  if (!cmd && !/[\^_=<>+*/|≤≥≠≈±×÷√∑∫∞πθ]|[a-z]\(|[A-Za-z0-9)]\s*[-−]\s*[A-Za-z0-9(]/.test(t) && !/^[A-Za-z]'{0,2}$|^[A-Z]{2,3}$/.test(t)) return null;
  if (!cmd && (!/[A-Za-z0-9]/.test(t) || (soft && /^[\d.,\s]*[-~+/=]?[\d.,\s]*$/.test(t) && !/[+=/]/.test(t)))) return null;
  const m = tex(t); if (!m) { o.tries = (o.tries || 0) + 1; return null; }
  return { x: t, m };
}

// ---------- 一段一段 ----------
const ITEM = /^([ \t]*)([-*•]|\d{1,3}[.)])[ \t]+(\S.*)$/, QUOTE = /^ {0,3}>[ \t]+\S/, SMILE = /^\s*>\s*\S{0,3}\s*</, RULE = /^ {0,3}(-{3,}|\*{3,}|_{3,})[ \t]*$/;
const width = (t) => { let n = 0; for (const c of t) n += c === '\t' ? 4 : 1; return n; };
const join = (rows) => { const out = []; rows.forEach((r, n) => { if (n) r = ['\n', ...r]; for (const x of r) if (typeof x === 'string' && typeof out[out.length - 1] === 'string') out[out.length - 1] += x; else out.push(x); }); return out; };
/** 用 | 切成一格一格；\| 和 `…` 裡面的不切 */
function cells(line) {
  const t = line.trim(), out = []; let cur = '', tick = false;
  for (let i = t[0] === '|' ? 1 : 0; i < t.length; i++) { const c = t[i]; if (c === '\\' && t[i + 1] === '|') { cur += '|'; i++; } else if (c === '`') { tick = tick ? false : t.indexOf('`', i + 1) > 0; cur += c; } else if (c === '|' && !tick) { out.push(cur.trim()); cur = ''; } else cur += c; }
  if (cur.trim() || t[t.length - 1] !== '|') out.push(cur.trim()); return out;
}
function align(line) { if (!line || !/^[ \t|:-]+$/.test(line) || !line.includes('|')) return null; const c = cells(line); return c.length && c.every((x) => /^:?-+:?$/.test(x)) ? c.map((x) => (x.endsWith(':') ? (x.startsWith(':') ? 'c' : 'r') : x.startsWith(':') ? 'l' : '')) : null; }
function table(lines, i, o) {
  if (!lines[i].includes('|')) return null; const at = align(lines[i + 1]); if (!at || at.length > 20) return null;
  const head = cells(lines[i]); if (head.length !== at.length) return null;
  const rows = []; let j = i + 2; for (; j < lines.length && rows.length < 200 && lines[j].includes('|') && lines[j].trim(); j++) { const r = cells(lines[j]); rows.push(at.map((_, n) => r[n] ?? '')); }
  if (!rows.length && !head.some(Boolean)) return null;   // 標題可以整列空著（沒有標題的表格），但不能什麼都沒有
  const draw = (t) => join(t.split(/<br\s*\/?>/i).map((x) => inline(x, o)));
  return [{ t: 'table', align: at, head: head.map(draw), rows: rows.map((r) => r.map(draw)), raw: [head, ...rows].map((r) => r.map((t) => t.replace(/<br\s*\/?>/gi, '\n'))) }, j];
}
function list(lines, i, o) {
  const items = []; let j = i;
  for (; j < lines.length; j++) {
    const m = ITEM.exec(lines[j]); if (m) { items.push({ in: width(m[1]), mark: m[2], text: [m[3]] }); continue; }
    if (!lines[j].trim()) { let n = j + 1; while (n < lines.length && !lines[n].trim()) n++; if (n < lines.length && ITEM.test(lines[n])) { j = n - 1; continue; } break; }
    if (/^(?: {2}|\t)/.test(lines[j])) { items[items.length - 1].text.push(lines[j].trim()); continue; }
    break;
  }
  const box = (t) => /^\[([ xX])\][ \t]+(\S.*)$/.exec(t); if (items.length < 2 && !box(items[0].text[0])) return null;   // 只有一項：打什麼就是什麼
  const root = { in: -9, sub: [] }, open = [root];
  for (const it of items) {
    while (open.length > 1 && (it.in < open[open.length - 1].in + 2 || open.length > 4)) open.pop();
    const up = open[open.length - 1], t = /\d/.test(it.mark) ? 'ol' : 'ul', b = t === 'ul' && box(it.text[0]); if (b) it.text[0] = b[2];
    const node = { in: it.in, mark: t === 'ol' ? it.mark : '', done: b ? b[1] !== ' ' : undefined, k: join(it.text.map((x) => inline(x, o))), sub: [] };
    let l = up.sub[up.sub.length - 1]; if (!l || l.t !== t) up.sub.push(l = { t, items: [] }); l.items.push(node); open.push(node);
  }
  // 全部都打 1. 是 Markdown 的習慣，幫忙往下數；自己編號的（1. 3. 5.）照打的
  const count = (l) => { if (l.t === 'ol' && l.items.length > 1 && l.items.every((x) => x.mark === l.items[0].mark)) { const n = parseInt(l.items[0].mark, 10), z = l.items[0].mark.slice(-1); l.items.forEach((x, k) => { x.mark = n + k + z; }); } l.items.forEach((x) => x.sub.forEach(count)); return l; };
  return [root.sub.map(count), j];
}
/** 整段的公式：$$ 或 \[ 開頭，收在同一行或後面幾行 */
function display(lines, i, o) {
  const t = lines[i].trim(), a = t.startsWith('$$') ? '$$' : t.startsWith('\\[') ? '\\[' : ''; if (!a || t.startsWith('$$$')) return null; const z = a === '$$' ? '$$' : '\\]';
  for (let j = i, body = ''; j < Math.min(lines.length, i + 40) && body.length < 2000; j++) { const l = j === i ? t.slice(2) : lines[j].trim(); if (l.endsWith(z)) { const f = !l.slice(0, -2).includes(z) && formula(body + l.slice(0, -2), o); return f ? [{ t: 'math', ...f }, j + 1] : null; } if (l.includes(z) || (!l && j > i)) return null; body += l + ' '; }
  return null;
}
function blocks(lines, o, deep = 0) {
  const out = []; let para = [], last = lines.length - 1; while (last >= 0 && !lines[last].trim()) last--;
  const fence = lines.map((l) => { const m = /^ {0,3}(`{3,})[ \t]*$/.exec(l); return m ? m[1].length : 0; });
  // 夾在字中間的空行照打的留著；靠著標題、清單、表格的空行由版面自己留
  const flush = () => { let a = 0, b = para.length; while (a < b && !para[a].trim()) a++; while (b > a && !para[b - 1].trim()) b--; if (b > a) out.push({ t: 'p', k: join(para.slice(a, b).map((l) => inline(l, o))) }); para = []; };
  const add = (...n) => { flush(); out.push(...n); };
  for (let i = 0; i <= last;) {
    const l = lines[i], c = l.trimStart()[0]; let m;
    if (c === '`' && (m = /^ {0,3}(`{3,})[ \t]*([\w+#.-]{0,20})[ \t]*$/.exec(l))) {
      let j = i + 1; while (j <= last && !(fence[j] >= m[1].length)) j++;
      if (j > i + 1) { add({ t: 'pre', lang: m[2].toLowerCase(), x: lines.slice(i + 1, j).join('\n') }); i = j + 1; continue; }
      if (j <= last) { para.push(l, lines[j]); i = j + 1; continue; }   // 開了馬上關：沒有內容，照打的
    } else if (c === '`' && (m = /^\s*```([^`]+)```\s*$/.exec(l))) { add({ t: 'pre', lang: '', x: m[1].trim() }); i++; continue; }
    if (c === '#' && (m = /^ {0,3}(#{1,6})[ \t]+(?=\S)/.exec(l))) { const t = l.slice(m[0].length).trimEnd(); let e = t.length; while (e && t[e - 1] === '#') e--; const s = (e && e < t.length && blank(t[e - 1]) ? t.slice(0, e) : t).trimEnd(); if (/[^#\s]/.test(s)) { add({ t: 'h', n: Math.min(3, m[1].length), k: inline(s, o) }); i++; continue; } }
    if (c === '>' && deep < 3 && QUOTE.test(l) && !SMILE.test(l)) { const q = []; while (i <= last && ((QUOTE.test(lines[i]) && !SMILE.test(lines[i])) || /^ {0,3}>[ \t]*$/.test(lines[i]))) q.push(lines[i++].replace(/^ {0,3}>[ \t]?/, '')); add({ t: 'q', k: blocks(q, o, deep + 1) }); continue; }
    if ((c === '-' || c === '*' || c === '_') && RULE.test(l) && i < last && (out.length || para.some((x) => x.trim()))) { add({ t: 'hr' }); i++; continue; }
    if (c && (c === '-' || c === '*' || c === '•' || (c >= '0' && c <= '9')) && ITEM.test(l) && (m = list(lines, i, o))) { add(...m[0]); i = m[1]; continue; }
    if ((c === '$' || c === '\\') && (m = display(lines, i, o))) { add(m[0]); i = m[1]; continue; }
    if (i < last && (m = table(lines, i, o))) { add(m[0]); i = m[1]; continue; }
    para.push(l); i++;
  }
  flush(); return out;
}

// ---------- 對外 ----------
const kept = new Map(), MARK = /[*_~`|$\\]|https?:|\]\(mailto:|^[ \t]*(?:#|>|[-•]|\d{1,3}[.)][ \t])/im;
/** 同一段字只算一次（留最近 300 則） */
export function parse(text, { act = false } = {}) {
  const s = String(text ?? '').replace(/\r\n?/g, '\n'); if (!MARK.test(s)) return { plain: true, wide: false, k: s ? [{ t: 'p', k: [s] }] : [] };
  const key = (act ? 'a' : 't') + s, hit = kept.get(key); if (hit) { kept.delete(key); kept.set(key, hit); return hit; }
  const k = blocks(s.split('\n'), { act, tries: 0 }), one = k.length === 1 && k[0].t === 'p' && k[0].k.every((x) => typeof x === 'string');
  const wide = (l) => l.some((b) => b.t === 'table' || b.t === 'pre' || b.t === 'math' || (b.t === 'q' && wide(b.k)));
  const ast = { plain: !k.length || one, wide: wide(k), k: k.length ? k : s ? [{ t: 'p', k: [s] }] : [] };
  kept.set(key, ast); if (kept.size > 300) kept.delete(kept.keys().next().value); return ast;
}
// all：給人複製的，隱藏的字、網址都在，一段一行；不然就是縮成一行的預覽
const words = (k, all) => k.map((x) => (typeof x === 'string' ? x : x.t === 'sp' && !all ? '▇▇▇' : x.t === 'code' || x.t === 'm' ? x.x : x.k ? words(x.k, all) + (all && x.href ? ' ' + x.href : '') : x.raw || x.host || '')).join('');
const items = (l, all, pad = '') => l.items.map((x) => [pad + (x.mark || (x.done === undefined ? (all ? '•' : '') : x.done ? '☑' : '☐')), words(x.k, all)].filter(Boolean).join(' ') + x.sub.map((s) => (all ? '\n' : ' ') + items(s, all, all ? pad + '  ' : '')).join('')).join(all ? '\n' : ' ');
const flat = (k, all) => k.map((b) => (b.t === 'hr' ? '' : b.t === 'pre' || b.t === 'math' ? b.x : b.t === 'table' ? (all ? b.raw.map((r) => r.join('\t')).join('\n') : '[表格] ' + b.raw[0].filter(Boolean).join('、')) : b.items ? items(b, all) : b.t === 'q' ? flat(b.k, all) : words(b.k, all))).filter(Boolean).join(all ? '\n' : ' ');
/** 一行純文字：去掉標記、隱藏的字不洩漏。給列表預覽、引用、通知用 */
export function plain(text, max = 0) { const a = parse(text), t = (a.plain ? String(text ?? '') : flat(a.k)).replace(/\s+/g, ' ').trim(); if (!max) return t; const c = [...t]; return c.length > max ? c.slice(0, max).join('') + '…' : t; }
/** 去掉標記、換行還在：複製用 */
export function bareText(text, o) { const a = parse(text, o); return a.plain ? String(text ?? '') : flat(a.k, true); }
