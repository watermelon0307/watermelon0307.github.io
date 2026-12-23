// 正規表示式：用白話一段一段解釋，加上常用的樣式。純函式，執行與超時保護在 calc/regex.mjs。
export const COMMON = [
  { name: 'Email', pattern: '[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+', flags: 'gi', sample: '寄到 hi@example.com 或 a.b+news@mail.example.org' },
  { name: '網址', pattern: 'https?:\\/\\/[^\\s"<>，。）]+', flags: 'gi', sample: '看 https://example.com/a?b=1 就知道' },
  { name: '台灣手機', pattern: '09\\d{2}-?\\d{3}-?\\d{3}', flags: 'g', sample: '0912-345-678、0912345678' },
  { name: '市話', pattern: '\\(?0\\d{1,2}\\)?-?\\d{3,4}-?\\d{4}', flags: 'g', sample: '(02)1234-5678、04-2222-3333' },
  { name: '日期', pattern: '(\\d{4})[-\\/.](\\d{1,2})[-\\/.](\\d{1,2})', flags: 'g', sample: '2026-12-23、2026/1/5' },
  { name: '時間', pattern: '\\b([01]?\\d|2[0-3]):([0-5]\\d)\\b', flags: 'g', sample: '9:30 到 18:05' },
  { name: '金額', pattern: '(?:NT)?\\$\\s?\\d[\\d,]*(?:\\.\\d+)?', flags: 'g', sample: 'NT$1,280、$99.5' },
  { name: '統一編號', pattern: '\\b\\d{8}\\b', flags: 'g', sample: '統編 12345678' },
  { name: '身分證字號', pattern: '\\b[A-Z][12]\\d{8}\\b', flags: 'g', sample: 'A123456789' },
  { name: '中文字', pattern: '[\\u4e00-\\u9fff]+', flags: 'g', sample: 'Hello 你好 world 世界' },
  { name: '色碼', pattern: '#(?:[0-9a-f]{6}|[0-9a-f]{3})\\b', flags: 'gi', sample: '#ffd66b、#fff' },
  { name: 'IP', pattern: '\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b', flags: 'g', sample: '192.168.0.1' },
  { name: '標籤 #', pattern: '#[^\\s#，。]+', flags: 'g', sample: '#旅行 #東京' },
  { name: '空白行', pattern: '^\\s*$\\n?', flags: 'gm', sample: '第一行\n\n第二行' }
];
const CLASS = { d: '一個數字', D: '一個不是數字的字', w: '一個英數字或底線', W: '一個不是英數字的字', s: '一個空白（含換行）', S: '一個不是空白的字' };
const ESCAPED = { n: '換行', r: '歸位', t: 'Tab', v: '垂直 Tab', f: '換頁', 0: '空字元' };
const IN_SET = { d: '數字', D: '數字以外', w: '英數字或底線', W: '英數字以外', s: '空白', S: '空白以外' };
const show = (c) => (c === ' ' ? '空格' : `「${c}」`);
const charOf = (s) => { const m = /^\\(?:u\{([0-9a-f]+)\}|u([0-9a-f]{4})|x([0-9a-f]{2}))/i.exec(s); return m ? { c: String.fromCodePoint(parseInt(m[1] || m[2] || m[3], 16)), n: m[0].length } : null; };

function readSet(src, i) {
  const not = src[i + 1] === '^', parts = []; let k = i + (not ? 2 : 1);
  const one = () => {
    if (src[k] !== '\\') { const c = String.fromCodePoint(src.codePointAt(k)); k += c.length; return { c, text: show(c) }; }
    const hex = charOf(src.slice(k)); if (hex) { k += hex.n; return { c: hex.c, text: show(hex.c) }; }
    const prop = /^\\p\{([^}]+)\}/i.exec(src.slice(k)); if (prop) { k += prop[0].length; return { text: propText(prop[1]) }; }
    const c = src[k + 1] || ''; k += 2; return IN_SET[c] ? { text: IN_SET[c] } : ESCAPED[c] ? { c, text: ESCAPED[c] } : { c, text: show(c) };
  };
  while (k < src.length && (src[k] !== ']' || k === i + (not ? 2 : 1) && false)) {
    const a = one();
    if (a.c && src[k] === '-' && src[k + 1] && src[k + 1] !== ']') { k++; const b = one(); parts.push(a.c === '\u4e00' && /[\u9fa5-\u9fff]/.test(b.c) ? '中文字' : a.c === '0' && b.c === '9' ? '數字' : a.c === 'a' && b.c === 'z' ? '小寫英文' : a.c === 'A' && b.c === 'Z' ? '大寫英文' : `${a.c} 到 ${b.c}`); }
    else parts.push(a.text);
  }
  if (src[k] !== ']') throw new Error('方括號 [ 沒有關起來');
  const text = [...new Set(parts)].join('、');
  return { end: k + 1, text: !parts.length ? (not ? '任何一個字' : '什麼都配不到') : not ? `一個字，不能是${text}` : parts.length === 1 && !/到/.test(text) ? `一個${/^「|空格/.test(text) ? text : text}` : `其中一個：${text}` };
}
const propText = (p) => ({ L: '各國文字', Letter: '各國文字', Lu: '大寫字母', Ll: '小寫字母', N: '各種數字', P: '標點符號', S: '符號', Emoji: '表情符號', 'Script=Han': '漢字', 'sc=Han': '漢字', 'Script=Hiragana': '平假名', 'Script=Katakana': '片假名', 'Script=Hangul': '韓文' }[p] || `「${p}」這一類的字`);
function readTimes(src, i) {
  const m = /^(?:([*+?])|\{(\d+)(,)?(\d+)?\})([?])?/.exec(src.slice(i)); if (!m) return { end: i, text: '' };
  const [all, sign, min, comma, max, lazy] = m, base = sign === '*' ? '重複零次以上' : sign === '+' ? '重複一次以上' : sign === '?' ? '可有可無' : !comma ? `剛好 ${min} 次` : max === undefined ? `${min} 次以上` : `${min} 到 ${max} 次`;
  return { end: i + all.length, text: base + (lazy ? '，越少越好' : '') };
}
/** 一段一段解釋：[{ part:'\\d{4}', text:'一個數字，剛好 4 次', depth:0 }]。寫錯時丟錯。 */
export function explainRegex(src, flags = '') {
  const out = []; let group = 0, i = 0;
  const push = (from, text, depth, times = '') => out.push({ part: src.slice(from, i), text: text + (times ? '，' + times : ''), depth });
  const walk = (depth) => {
    let plain = -1; const flush = () => { if (plain >= 0) { const end = i; push(plain, `文字 ${show(src.slice(plain, end).replace(/\\(.)/g, '$1'))}`, depth); plain = -1; } };
    while (i < src.length && src[i] !== ')') {
      const from = i, c = src[i];
      if (c === '|') { flush(); i++; push(from, '或者', depth); continue; }
      if (c === '(') {
        flush(); const m = /^\((?:\?(?:(:)|(=)|(!)|(<=)|(<!)|<([^>]+)>))?/.exec(src.slice(i)), [head, , ahead, notAhead, behind, notBehind, name] = m; const kept = head === '(' || name;
        if (kept) group++; const n = group, slot = out.push(null) - 1; i += head.length; walk(depth + 1); if (src[i] !== ')') throw new Error('左括號 ( 沒有關起來'); i++;
        const t = readTimes(src, i); i = t.end;
        out[slot] = { part: src.slice(from, i), depth, text: (ahead ? '後面要接著' : notAhead ? '後面不能接著' : behind ? '前面要是' : notBehind ? '前面不能是' : name ? `第 ${n} 組，叫「${name}」` : kept ? `第 ${n} 組，會記下來` : '一組，不記下來') + (t.text ? '，整組' + t.text : '') };
        continue;
      }
      let text = null;
      if (c === '[') { const s = readSet(src, i); text = s.text; flushTo(from); i = s.end; }
      else if (c === '.') { flushTo(from); i++; text = flags.includes('s') ? '任何一個字' : '任何一個字（換行除外）'; }
      else if (c === '^') { flushTo(from); i++; push(from, flags.includes('m') ? '每一行的開頭' : '整段文字的開頭', depth); continue; }
      else if (c === '$') { flushTo(from); i++; push(from, flags.includes('m') ? '每一行的結尾' : '整段文字的結尾', depth); continue; }
      else if (c === '\\') {
        const n = src[i + 1]; if (n === undefined) throw new Error('結尾多了一個反斜線'); const hex = charOf(src.slice(i)), prop = /^\\(p|P)\{([^}]+)\}/.exec(src.slice(i)), ref = /^\\(?:([1-9]\d?)|k<([^>]+)>)/.exec(src.slice(i));
        if (n === 'b' || n === 'B') { flushTo(from); i += 2; push(from, n === 'b' ? '英文單字的邊界' : '不是單字的邊界', depth); continue; }
        if (CLASS[n]) { flushTo(from); i += 2; text = CLASS[n]; } else if (ESCAPED[n]) { flushTo(from); i += 2; text = ESCAPED[n]; } else if (hex) { flushTo(from); i += hex.n; text = show(hex.c); } else if (prop) { flushTo(from); i += prop[0].length; text = (prop[1] === 'P' ? '一個字，不能是' : '一個') + propText(prop[2]); } else if (ref) { flushTo(from); i += ref[0].length; text = `跟${ref[1] ? `第 ${ref[1]} 組` : `「${ref[2]}」那組`}一樣的內容`; }
      }
      if (text !== null) { const t = readTimes(src, i); i = t.end; push(from, text, depth, t.text); continue; }
      const size = c === '\\' ? 2 : String.fromCodePoint(src.codePointAt(i)).length, t = readTimes(src, i + size);
      if (t.text) { flushTo(from); i = t.end; push(from, show(src.slice(from, from + size).replace(/^\\/, '')), depth, t.text); continue; }
      if (plain < 0) plain = i; i += size;
    }
    flush();
    function flushTo(at) { const keep = i; i = at; flush(); i = keep; }
  };
  walk(0); if (i < src.length) throw new Error('多了一個右括號 )');
  return out;
}
