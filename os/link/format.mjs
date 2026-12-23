// 聊天裡的一句話要不要排版：只有「明確是排版」才轉，其他一個字都不動。
//
//   const src = shield(文字)            // null＝沒有排版，照原本的字放；不然是可以交給 markdown.mjs 的原始碼
//   h('div.md.chat', md(src, { chat: true }))
//   links(文字) → [字, { href, text }, …]   // 沒有排版的訊息，把 https 網址變成可以按的
//   long(文字) → true                    // 太長，先收起來
//
// 做法：把整段掃一次，確定是排版的記號原樣留著，其他有特殊意思的符號前面都加反斜線，解析器就只會當成普通的字。
// 人在聊天裡常打、不能動的：3*4*5、長*寬*高、_name_、(*´∀`*)、\(^o^)/、¯\_(ツ)_/¯、>_<、~~晚安~~、==、$5、
//   只有一條的「1. 好」、不連號的「3. 對 / 5. 不行」、單獨一行 --- 或 ***。
// 刻意不認的：底線斜體、==螢光==、[[頁面]]、註腳、<u> 這類標籤（markdown.mjs 在筆記裡照樣認）。
const HAN = /[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af\uf900-\ufaff]/, LETTER = /\p{L}/u, WORD = /[\p{L}\p{N}]/u, ASCII = /[A-Za-z0-9_]/;
const EMOJI = /\p{Extended_Pictographic}/u, FACE = /[´゜゚ﾟ≧≦▽∀ﾉ]/;   // 出現這些就是顏文字
const OPEN = '「『《〈“‘"\'(（[【', SHUT = '」』》〉”’"\')）]】。！？!?.…，,、:：;；%％～~', MARK = /[\\`*_~=[<$#&]/;   // ] 不擋：\[ … \] 會被當成公式
const first = (s) => String.fromCodePoint(s.codePointAt(0)), last = (s) => [...s.slice(-2)].at(-1);
const edge = (c) => !c || /\s/.test(c) || !WORD.test(c);   // 外面是空白、標點或沒有字
const blank = (s) => !s || !s.trim();

/** 強調記號包住的這一段算不算強調。prev、next＝記號外面的字，n＝記號有幾個 */
function strong(v, prev, next, n, strike) {
  if (!v || /^\s|\s$/.test(v) || (prev && ASCII.test(prev)) || (next && ASCII.test(next))) return false;
  const a = first(v), z = last(v), both = edge(prev) && edge(next);
  if (!(WORD.test(a) || EMOJI.test(a) || OPEN.includes(a) || '*~`$'.includes(a) || (n > 1 && '+-−¥#@'.includes(a)))) return false;
  if (!(WORD.test(z) || EMOJI.test(z) || SHUT.includes(z) || '*`$'.includes(z) || z === '\ufe0f')) return false;
  if (!WORD.test(v) && !EMOJI.test(v)) return false;
  if (strike) return both;
  if (n === 2) return both || !/[，。！？；,!?;\s]/.test(v.slice(0, -1));   // 去**的，他**的：是遮字，不是粗體
  if (!both || FACE.test(v) || ('(（'.includes(prev || ' ') && ')）'.includes(next || ' '))) return false;   // 長*寬*高、(*ω*)
  return HAN.test(v) || (v.match(/\p{L}/gu) || []).length > 1;   // *O*、*3* 是表情或數字
}
/** `這一段` 是不是程式碼 */
function coded(v, prev, next) {
  if (!v.trim() || v.includes('´') || (prev && ASCII.test(prev)) || (next && ASCII.test(next))) return false;
  return !([...v].length <= 3 && prev && next && /[()（）*~^ヽ]/.test(prev) && /[()（）*~^ﾉノ]/.test(next));   // (`Д`)
}
/** 像不像算式：$5 和 $10、$TSLA$ 都不是 */
export function mathy(v) {
  const t = v.replace(/\\(?:text|mbox|mathrm|textbf)\{[^{}]*\}/g, 'x');
  if (!t.trim() || HAN.test(t) || /[\uff00-\uffef]/.test(t)) return false; if (/^[A-Za-z]'?$/.test(t.trim())) return true;
  return /\\[A-Za-z]{2,}/.test(t) || (/[A-Za-z]/.test(t) && /[\^_+*/=<>-]/.test(t) && !/^[\W_]*[A-Za-z][\W_]*$/.test(t.replace(/[\^_]/g, 'x'))) || /[\d)]\s*[\^+*/=<>-]\s*[\d(]/.test(t);
}

const esc = (s) => s.replace(/[\\`*_~=[<$#&]/g, '\\$&');
/** 一行裡面。cx.hit＝找到排版了 */
function inline(s, cx) {
  if (!MARK.test(s)) return s; let out = '', i = 0;
  while (i < s.length) {
    const c = s[i], prev = [...s.slice(Math.max(0, i - 2), i)].at(-1), take = (raw, n) => { out += raw; i += n; cx.hit = true; };
    if (c === 'h') { const m = /^https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+/.exec(s.slice(i, i + 2100)); if (m && !(prev && /[A-Za-z0-9]/.test(prev))) { out += m[0].startsWith('https') ? m[0] : esc(m[0]); i += m[0].length; } else { out += c; i++; } continue; }
    if (c === '`') {
      let n = 1; while (s[i + n] === '`') n++; const e = s.indexOf('`'.repeat(n), i + n), v = e > 0 ? s.slice(i + n, e) : '';
      if (e > 0 && s[e + n] !== '`' && (n > 1 ? !!v.trim() : coded(v, prev, s[e + n]))) { take(s.slice(i, e + n), e + n - i); continue; }
      out += '\\`'.repeat(n); i += n; continue;
    }
    if (c === '\\' && (s[i + 1] === '(' || s[i + 1] === '[')) { const e = s.indexOf(s[i + 1] === '(' ? '\\)' : '\\]', i + 2), v = e > 0 ? s.slice(i + 2, e) : ''; if (e > 0 && mathy(v)) { take(s.slice(i, e + 2), e + 2 - i); continue; } }
    if (c === '$') {
      const n = s[i + 1] === '$' ? 2 : 1; let e = -1; for (let k = i + n; k < s.length && k < i + 600; k++) { if (s[k] === '\\') { k++; continue; } if (s[k] === '$' && (n === 1 || s[k + 1] === '$')) { e = k; break; } }
      const v = e > 0 ? s.slice(i + n, e) : ''; if (v && !/^\s|\s$/.test(v) && !(prev && /[A-Za-z0-9$]/.test(prev)) && !(s[e + n] && /[A-Za-z0-9$]/.test(s[e + n])) && mathy(v)) { take(s.slice(i, e + n), e + n - i); continue; }
      out += '\\$'.repeat(n); i += n; continue;
    }
    if (c === '[') {
      const m = /^\[([^[\]\n]{1,300})\]\((https:\/\/[^\s()<>]{4,1900})\)/.exec(s.slice(i, i + 2300)); if (m && m[1].trim()) { const t = { hit: false }; take('[' + inline(m[1], t) + '](' + m[2] + ')', m[0].length); continue; }
    }
    if (c === '*' || c === '~') {
      let n = 1; while (s[i + n] === c) n++;
      if (c === '*' ? n < 4 : n === 2) {
        for (let k = s.indexOf(c.repeat(n), i + n); k > 0; k = s.indexOf(c.repeat(n), k + 1)) {
          if (s[k - 1] === c || s[k - 1] === '\\') continue; let q = n; while (s[k + q] === c) q++; if (q !== n && !(n < 3 && q === 3)) { k += q - 1; continue; }   // **粗 *斜***：收尾連在一起
          const v = s.slice(i + n, k), next = s[k + n] === c ? '' : s[k + n];
          if (strong(v, prev, next && [...s.slice(k + n, k + n + 2)][0], n, c === '~') && !(c === '~' && blank(s.slice(0, i)) && blank(s.slice(k + n)))) { take(c.repeat(n) + inline(v, cx) + c.repeat(n), k + n - i); n = 0; }   // 整行只有 ~~晚安~~ 是語氣
          break;
        }
        if (!n) continue;
      }
      out += ('\\' + c).repeat(n); i += n; continue;
    }
    out += MARK.test(c) ? '\\' + c : c; i++;
  }
  return out;
}

const FENCE = /^ {0,3}(`{3,})[^`]*$/, ITEM = /^([ \t]*)([-*]|\d{1,3}[.)])[ \t]+(\S.*)$/, DELIM = /^ {0,3}\|?[ \t]*:?-{2,}:?[ \t]*(?:\|[ \t]*:?-{2,}:?[ \t]*)*\|?[ \t]*$/;
const START = /^([ \t]*)(#(?=#{0,5}(?:\s|$))|>|-(?=\s|$|-)|\+(?=\s|$)|\d{1,3}(?=[.)](?:\s|$)))/;   // * _ ~ ` $ 由 inline 擋
const deep = (s) => { let n = 0; for (const c of s) n += c === '\t' ? 4 : 1; return n; };
/** 一般的一行：行首看起來像排版的符號也要擋掉 */
const calm = (s, cx) => { const m = START.exec(s); if (!m) return inline(s, cx); const cut = m[0].length; return /\d/.test(m[2]) ? m[0] + '\\' + s[cut] + inline(s.slice(cut + 1), cx) : m[1] + '\\' + m[2] + inline(s.slice(cut), cx); };

/** 從第 i 行開始的一串清單，到哪一行為止；不算清單回 0 */
function listEnd(L, i) {
  let e = i, tops = 0, todo = false; const seq = new Map(), base = deep(ITEM.exec(L[i])[1]), kind = /\d/.test(ITEM.exec(L[i])[2]) ? '1' : ITEM.exec(L[i])[2];
  for (; e < L.length; e++) {
    const m = ITEM.exec(L[e]);
    if (!m) { if (blank(L[e])) { const nx = ITEM.exec(L[e + 1] || ''); if (nx && deep(nx[1]) >= base && (deep(nx[1]) > base || (/\d/.test(nx[2]) ? '1' : nx[2]) === kind)) continue; break; } if (/^(?: {2,}|\t)\S/.test(L[e]) && e > i) continue; break; }
    const d = deep(m[1]); if (d < base) break; if (d < base + 2 && (/\d/.test(m[2]) ? '1' : m[2]) !== kind) break;
    if (d < base + 2) tops++; if (/^\[[ xX]\](\s|$)/.test(m[3])) todo = true;
    if (/\d/.test(m[2])) { const no = parseInt(m[2], 10), was = seq.get(d); if (was !== undefined && no !== was + 1) return 0; seq.set(d, no); for (const k of seq.keys()) if (k > d) seq.delete(k); }   // 3、5 是在回答第三題第五題，重新編號就錯了
  }
  return tops > 1 || todo ? e : 0;
}

export function shield(text) {
  const L = String(text ?? '').slice(0, 20000).replace(/\r\n?/g, '\n').split('\n'), cx = { hit: false }, out = []; let i = 0;
  if (!/[`*~$[\\#>|-]|\d[.)]\s/.test(text || '')) return null;
  const end = () => { if (i < L.length && !blank(L[i])) out.push(''); };   // 後面接著說的話不能被併進引用或最後一項
  while (i < L.length) {
    const s = L[i];
    let m = FENCE.exec(s); if (m) { const shut = new RegExp('^ {0,3}`{' + m[1].length + ',}[ \\t]*$'); let e = i + 1; while (e < L.length && !shut.test(L[e])) e++; if (e < L.length && e > i + 1) { out.push(...L.slice(i, e + 1)); i = e + 1; cx.hit = true; continue; } }
    if (/^ {0,3}\$\$/.test(s)) { let e = i, v = s.replace(/^ {0,3}\$\$/, ''); if (!/\$\$[ \t]*$/.test(v)) { for (e = i + 1; e < L.length && e < i + 60 && !/\$\$[ \t]*$/.test(L[e]); e++); if (e < L.length && e < i + 60) v = [v, ...L.slice(i + 1, e + 1)].join('\n'); else e = -1; } if (e >= 0 && mathy(v.replace(/\$\$[ \t]*$/, ''))) { out.push(...L.slice(i, e + 1)); i = e + 1; cx.hit = true; continue; } }
    if (s.includes('|') && L[i + 1]?.includes('|') && DELIM.test(L[i + 1])) { out.push(inline(s, cx), L[i + 1]); i += 2; while (i < L.length && L[i].includes('|') && !blank(L[i])) out.push(inline(L[i++], cx)); cx.hit = true; end(); continue; }
    m = /^( {0,3}#{1,6})[ \t]+(\S.*)$/.exec(s); if (m && L.some((x, k) => k > i && !blank(x))) { out.push(m[1] + ' ' + inline(m[2], cx)); i++; cx.hit = true; continue; }   // 只有一行的「# 好」就是一個井字
    if (/^ {0,3}-{3,}[ \t]*$/.test(s) && L.slice(0, i).some((x) => !blank(x)) && L.slice(i + 1).some((x) => !blank(x))) { out.push('', '---'); i++; cx.hit = true; continue; }
    const quoted = (x) => { const q = /^ {0,3}>(?:[ \t]+(?=\S)|(?=[\u3400-\u9fff「『]))(.*)$/.exec(x || ''); return q && LETTER.test(q[1]) && !/[<＜]\s*$/.test(q[1]) && !/^[\d¥$=.<>_-]/.test(q[1]) ? q[1] : null; };   // >_<、> 100 元
    if (quoted(s) !== null) { while (i < L.length) { const q = quoted(L[i]); if (q === null) { if (/^ {0,3}>[ \t]*$/.test(L[i])) { out.push('>'); i++; continue; } break; } out.push('> ' + calm(q, cx)); i++; } cx.hit = true; end(); continue; }
    m = ITEM.exec(s); if (m) { const e = listEnd(L, i); if (e) { for (; i < e; i++) { const x = ITEM.exec(L[i]), t = x && /^(\[[ xX]\](?:\s+|$))(.*)$/.exec(x[3]); out.push(x ? x[1] + x[2] + ' ' + (t ? t[1] + inline(t[2], cx) : calm(x[3], cx)) : blank(L[i]) ? '' : /^[ \t]*/.exec(L[i])[0] + calm(L[i].trim(), cx)); } cx.hit = true; end(); continue; } }
    out.push(calm(s, cx)); i++;
  }
  return cx.hit ? out.join('\n') : null;
}

/** 沒有排版的字：把 https 網址拆出來。句尾的標點不算在網址裡 */
export function links(text) {
  const out = []; let at = 0;
  for (const m of String(text ?? '').matchAll(/https:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+/g)) {
    let u = m[0]; for (;;) { const c = u.at(-1); if (/[.,;:!?'*_~]/.test(c)) u = u.slice(0, -1); else if (c === ')' && u.split(')').length > u.split('(').length) u = u.slice(0, -1); else if (c === ']' && !u.includes('[')) u = u.slice(0, -1); else break; }
    let ok = false; try { const x = new URL(u); ok = x.hostname.includes('.') && !x.username && !x.password; } catch { /* 不是網址 */ } if (!ok) continue;
    if (m.index > at) out.push(text.slice(at, m.index)); out.push({ href: u, text: u }); at = m.index + u.length;
  }
  if (at < String(text ?? '').length) out.push(text.slice(at)); return out;
}
/** 大約幾行（一行 17 個全形字）；超過 16 行先收起來 */
export const long = (text) => { let n = 0; for (const l of String(text ?? '').split('\n')) { let w = 0; for (const c of l) w += c.charCodeAt(0) > 0x2e7f ? 2 : 1; n += Math.max(1, Math.ceil(w / 34)); if (n > 16) return true; } return false; };
