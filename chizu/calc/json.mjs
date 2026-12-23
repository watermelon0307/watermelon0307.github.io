// 讀 JSON 文字；寫錯時說出是第幾行、為什麼、怎麼改。瀏覽器內建的錯誤訊息是英文，而且每一家都不一樣。

const CLOSE = { '[': ']', '{': '}' }, WIDE = { '：': ':', '，': ',', '｛': '{', '｝': '}', '［': '[', '］': ']', '【': '[', '】': ']' };
const RE_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][-+]?\d+)?$/, RE_WORD = /[^\s,:[\]{}"'「」：，]+/y, RE_HIDDEN = /[\u00a0\u1680\u2000-\u200f\u2028-\u202f\u2060\u3000\ufeff]/;
const WORDS = { undefined: 'null', None: 'null', nil: 'null', NaN: 'null', Infinity: 'null', True: 'true', TRUE: 'true', False: 'false', FALSE: 'false', Null: 'null', NULL: 'null' };

function numberProblem(s) {
  if (/^[-+]?0\d/.test(s)) return `數字「${s}」前面不能有多的 0；如果是電話或編號，請用雙引號包起來。`;
  if (s[0] === '+') return `數字「${s}」前面不用寫加號。`;
  if (/^-?\./.test(s)) return `數字「${s}」要寫成「${s.replace('.', '0.')}」。`;
  if (/\.$/.test(s)) return `數字「${s}」後面多了一個小數點。`;
  return `「${s}」不是正確的數字；如果是文字，請用雙引號包起來。`;
}

/** 從頭讀到第一個不對的地方 → { pos, message }。自己記層級，不用遞迴，所以再深也不會當掉。 */
class Checker {
  constructor(text) { this.s = text; this.i = 0; this.open = []; this.want = 'value'; this.comma = 0; }
  run() {
    for (;;) {
      while (' \t\n\r'.includes(this.s[this.i] || '-')) this.i++;
      const bad = this.i >= this.s.length ? this.atEnd() : this.common(this.s[this.i]) || this[this.want](this.s[this.i]);
      if (bad) return typeof bad === 'string' ? { pos: this.i, message: bad } : bad;
    }
  }
  get top() { return this.open[this.open.length - 1]; }
  atEnd() {
    if (this.top) return { pos: this.top.pos, message: `的「${this.top.c}」沒有對應的「${CLOSE[this.top.c]}」，內容可能沒有複製完整。` };
    return this.s.trim() ? '的 JSON 不完整。' : '沒有內容。';
  }
  /** 不管輪到什麼都會遇到的錯。 */
  common(c) {
    if (c === '#' || (c === '/' && /[/*]/.test(this.s[this.i + 1] || ''))) return '有註解，JSON 不能寫註解。';
    if (WIDE[c]) return `用到了全形的「${c}」，要改成半形的「${WIDE[c]}」。`;
    if (RE_HIDDEN.test(c)) return '有看不見的特殊空白，請刪掉再打一次。';
    if (/[‘’“”「『＂＇`]/.test(c) || c === "'") return `的文字要用雙引號 " 包起來，不能用「${c}」。`;
    return null;
  }
  done() { this.want = this.open.length ? 'commaOrEnd' : 'end'; return null; }
  close() { this.open.pop(); this.i++; return this.done(); }
  word() { RE_WORD.lastIndex = this.i; return RE_WORD.exec(this.s)?.[0] ?? this.s[this.i]; }

  valueOrEnd(c) { return c === ']' ? this.close() : this.value(c); }
  value(c) {
    if (c === '{' || c === '[') { this.open.push({ c, pos: this.i++ }); this.want = c === '{' ? 'keyOrEnd' : 'valueOrEnd'; return null; }
    if (c === '"') return this.string() || this.done();
    if (c === ']' && this.top?.c === '[') return { pos: this.comma, message: '最後一項後面多了一個逗號。' };
    if (c === ',' || c === ']' || c === '}' || c === ':') return this.top?.c === '{' ? '的冒號後面少了內容。' : `多了一個「${c}」。`;
    const w = this.word();
    if (/^[-+.\d]/.test(w)) { if (!RE_NUMBER.test(w)) return numberProblem(w); } else if (Object.prototype.hasOwnProperty.call(WORDS, w)) return `的「${w}」要寫成「${WORDS[w]}」。`; else if (!/^(?:true|false|null)$/.test(w)) return `的「${w.slice(0, 20)}」要用雙引號包起來。`;
    this.i += w.length;
    return this.done();
  }
  keyOrEnd(c) { return c === '}' ? this.close() : this.key(c); }
  key(c) {
    if (c === '"') { const bad = this.string(); this.want = 'colon'; return bad; }
    if (c === '}') return { pos: this.comma, message: '最後一項後面多了一個逗號。' };
    if (/\d,$/.test(this.s.slice(0, this.comma + 1)) && /^\d{3}/.test(this.word())) return { pos: this.comma, message: '的數字不能有千分位的逗號。' };
    return /[,:[\]{]/.test(c) ? `的「${c}」位置不對，這裡要是用雙引號包起來的名稱。` : `的名稱「${this.word().slice(0, 20)}」要用雙引號包起來。`;
  }
  colon(c) { if (c !== ':') return c === '=' ? '的名稱和內容中間要用冒號，不是等號。' : '的名稱後面少了冒號。'; this.i++; this.want = 'value'; return null; }
  commaOrEnd(c) {
    if (c === ',') { this.comma = this.i++; this.want = this.top.c === '{' ? 'key' : 'value'; return null; }
    if (c === CLOSE[this.top.c]) return this.close();
    return c === ']' || c === '}' ? `的「${c}」和前面的「${this.top.c}」對不起來。` : '的前一項後面少了逗號。';
  }
  end() { return '後面多了別的內容；一次只能放一份 JSON，好幾份要用 [ ] 包起來、中間加逗號。'; }

  string() {
    const s = this.s, from = this.i;
    for (let i = from + 1; ; i++) {
      const c = s[i];
      if (c === undefined) return { pos: from, message: '的引號沒有關起來。' };
      if (c === '"') { this.i = i + 1; return null; }
      if (c === '\n' || c === '\r') return { pos: from, message: '的引號沒有關起來；如果內容要換行，請寫成 \\n。' };
      if (c < ' ') return { pos: i, message: c === '\t' ? '的文字裡有 Tab，要寫成 \\t。' : '的文字裡有看不見的控制字元。' };
      if (c !== '\\') continue;
      if (!/^(?:["\\/bfnrt]|u[0-9a-fA-F]{4})/.test(s.slice(i + 1, i + 6))) return { pos: i, message: '的反斜線要寫兩個 \\\\。' };
      i++;
    }
  }
}

/** JSON 文字 → { ok:true, value } 或 { ok:false, error 白話, line, column, pos }。 */
export function readJson(text) {
  const src = String(text ?? '').replace(/^\ufeff/, '');
  try { return { ok: true, value: JSON.parse(src) }; } catch { /* 下面找出是哪裡不對 */ }
  const { pos, message } = new Checker(src).run(), before = src.slice(0, pos), line = before.split('\n').length;
  return { ok: false, error: `第 ${line} 行${message}`, line, column: pos - before.lastIndexOf('\n'), pos };
}
