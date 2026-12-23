// 找出「會跑到停不下來」的正規表示式。
//
// 對不上的時候，比對程式會把每一種切法都試過一遍。同一段文字如果在同一個重複裡有兩種以上的切法，每多重複一次，要試的次數就加倍，
// 例如 (a+)+$ 碰到 aaaa…b。做法：把重複的內容拆成「讀完這個字之後，下一個字可以在樣式的哪些位置」，再看有沒有兩條不同的路，
// 從同一個位置出發、讀一樣的字、又回到同一個位置。有就是會加倍的樣式；沒有的話，再怎麼對不上也只是慢一點。

const MANY = 3;                                // 重複幾次以內照實展開，超過就當成沒有上限
const MAX_COPIES = 30, MAX_STATES = 400, MAX_PAIRS = 40000, MAX_LENGTH = 5000;
const LOOP = '這個樣式在某些文字上會跑到停不下來', TOO_BIG = '這個樣式太複雜，沒辦法先檢查會不會跑到停不下來。請拆成幾個簡單的。';

/** → null（沒問題）或 { pos, why }。寫法本身有錯也回 null，留給 compileRegex 說明。flags 只看 i 和 s。 */
export function riskOf(src, flags = '') {
  if (src.length > MAX_LENGTH) return { pos: 0, why: `樣式最多 ${MAX_LENGTH} 個字。` };
  let tree;
  try { tree = parsePattern(src); } catch { return null; }
  try { return findRisk(tree, false, new Alphabet(src, flags)); } catch (e) { if (e instanceof TooBig) return { pos: 0, why: TOO_BIG }; throw e; }
}
class TooBig extends Error {}

// ── 哪一個重複有問題 ────────────────────────────────────────
/** tail：這一段對上之後，後面還有沒有可能失敗。不會失敗就不用回頭重試，切法再多也沒關係。 */
function findRisk(n, tail, alphabet) {
  if (n.t === 'edge') return n.a ? findRisk(n.a, false, alphabet) : null;
  if (n.t === 'seq') { for (let i = n.list.length - 1; i >= 0; i--) { const r = findRisk(n.list[i], tail, alphabet); if (r) return r; tail ||= canFail(n.list[i]); } return null; }
  if (n.t === 'alt') { for (const x of n.list) { const r = findRisk(x, tail, alphabet); if (r) return r; } return null; }
  if (n.t === 'group') return findRisk(n.a, tail, alphabet);
  if (n.t !== 'loop') return null;
  if (n.max > MANY && tail && (n.min > MANY && nullable(n.a) || new Paths(alphabet).splitsTwoWays(n.a))) return { pos: n.pos, why: `${LOOP}：${adviceFor(n.a)}` };
  return findRisk(n.a, tail || n.min > 1, alphabet);
}
function adviceFor(body) {
  if (nullable(body)) return '重複的括號裡面可以是空的。把裡面的 * 改成 +，或拿掉外層的重複。';
  if (some(body, (n) => n.t === 'loop')) return '重複裡面又有重複，同一段字有很多種切法。拿掉其中一層，例如 (a+)+ 改成 a+；或讓每次重複之間一定有分隔，例如 (\\d+,)+。';
  return '「|」兩邊能對到一樣的字。把重複的那一邊刪掉。';
}
const some = (n, test) => test(n) || (n.list || (n.a ? [n.a] : [])).some((x) => some(x, test));
const nullable = (n) => (n.t === 'seq' ? n.list.every(nullable) : n.t === 'alt' ? n.list.some(nullable) : n.t === 'loop' ? n.min === 0 || nullable(n.a) : n.t === 'group' ? nullable(n.a) : n.t === 'edge');
const canFail = (n) => (n.t === 'seq' ? n.list.some(canFail) : n.t === 'alt' ? n.list.every(canFail) : n.t === 'loop' ? n.min > 0 && canFail(n.a) : n.t === 'group' ? canFail(n.a) : true);

// ── 兩個位置能不能讀同一個字 ────────────────────────────────
/** 用一批代表性的字來比，加上樣式裡寫到的每一個字。 */
class Alphabet {
  constructor(src, flags) {
    const extra = [...src].slice(0, 400);
    this.samples = [...new Set([...'aAzZ09_ \t\n.,;:-+*/\\|()[]{}<>@#$%^&=!?\'"~`', '中', '文', '、', '。', '，', '（', 'é', '１', '😀', ...extra, ...extra.flatMap((c) => [c.toLowerCase(), c.toUpperCase()])])];
    this.flags = /i/.test(flags) ? 'i' : ''; if (/s/.test(flags)) this.flags += 's';
    this.masks = new Map();
  }
  /** 一種字元寫法 → 能對到哪些代表字（一個字一個位元）。 */
  mask(src) {
    let m = this.masks.get(src);
    if (m === undefined) {
      const re = [`${this.flags}u`, this.flags].map((f) => { try { return new RegExp(`^(?:${src})$`, f); } catch { return null; } }).find(Boolean);
      m = this.samples.reduce((bits, c, i) => (!re || re.test(c) ? bits | (1n << BigInt(i)) : bits), 0n);
      this.masks.set(src, m);
    }
    return m;
  }
}

// ── 讀完一個字之後可以到哪裡 ────────────────────────────────
const NOTHING = { first: new Map(), last: new Map(), empty: 1 };
/** 兩邊的走法合起來。次數只需要知道「不只一種」，所以最多記到 2。 */
function merge(a, b, times = 1) {
  if (!b.size || !times) return a;
  const out = new Map(a);
  for (const [k, n] of b) out.set(k, Math.min(2, (out.get(k) || 0) + n * times));
  return out;
}
class Paths {
  constructor(alphabet) { this.alphabet = alphabet; this.masks = []; this.next = []; }
  add(src) {
    if (this.next.length >= MAX_STATES) throw new TooBig();
    this.masks.push(this.alphabet.mask(src));
    return this.next.push(new Map()) - 1;
  }
  /** 一段樣式 → { first 可能的第一個位置, last 最後一個位置, empty 不讀任何字的走法有幾種 }。 */
  build(n) {
    if (n.t === 'edge') return NOTHING;
    if (n.t === 'char') { const p = this.add(n.src); return { first: new Map([[p, 1]]), last: new Map([[p, 1]]), empty: 0 }; }
    if (n.t === 'group') return this.build(n.a);
    if (n.t === 'seq') return n.list.reduce((a, x) => this.join(a, this.build(x)), NOTHING);
    if (n.t === 'alt') return n.list.map((x) => this.build(x)).reduce((a, b) => ({ first: merge(a.first, b.first), last: merge(a.last, b.last), empty: Math.min(2, a.empty + b.empty) }));
    return this.repeat(n);
  }
  repeat({ a, min, max }) {
    const endless = max > MANY && max !== min, must = Math.min(min, MAX_COPIES);
    let out = NOTHING, rest = NOTHING;
    for (let k = 1; k < must; k++) out = this.join(out, this.build(a));
    if (must) out = this.join(out, endless ? this.loop(this.build(a)) : this.build(a));
    else if (endless) rest = this.maybe(this.loop(this.build(a)));
    if (!endless) for (let k = max - min; k > 0; k--) rest = this.maybe(this.join(this.build(a), rest));
    return this.join(out, rest);
  }
  join(a, b) {
    for (const [p, m] of a.last) for (const [q, n] of b.first) this.link(p, q, m * n);
    return { first: merge(a.first, b.first, a.empty), last: merge(b.last, a.last, b.empty), empty: Math.min(2, a.empty * b.empty) };
  }
  /** 沒讀到字的那一次重複，比對程式不會接受，所以空的走法只算一種。 */
  loop(x) { for (const [p, m] of x.last) for (const [q, n] of x.first) this.link(p, q, m * n); return x.empty > 1 ? { ...x, empty: 1 } : x; }
  maybe(x) { return { ...x, empty: 1 }; }
  link(p, q, times) { const to = this.next[p]; to.set(q, Math.min(2, (to.get(q) || 0) + times)); }

  /** 兩個人同時從同一個位置出發、每一步讀一樣的字：曾經走到不同的位置，之後又能會合，就是有兩種切法。 */
  splitsTwoWays(body) {
    this.loop(this.build(body));
    if (!this.next.length) return false;
    if (this.next.some((to) => [...to.values()].some((n) => n > 1))) return true;
    const size = this.next.length, seen = new Set([0]), queue = [[0, 0]];
    for (const [p, q] of queue) for (const a of this.next[p].keys()) for (const b of this.next[q].keys()) {
      if (!(this.masks[a] & this.masks[b])) continue;
      if (a === b && p !== q) return true;
      const key = a < b ? a * size + b : b * size + a;
      if (seen.has(key)) continue;
      if (seen.size >= MAX_PAIRS) throw new TooBig();
      seen.add(key);
      queue.push([a, b]);
    }
    return false;
  }
}

// ── 小型剖析器 ──────────────────────────────────────────────
/** 只認得檢查要用的：字元、群組、選擇、重複、不吃字的位置（^ $ \b 和 (?=…)）。寫法有錯就丟 Error。 */
function parsePattern(src) {
  let i = 0;
  const match = (re) => { re.lastIndex = i; const m = re.exec(src); if (m) i += m[0].length; return m; };
  const alt = () => { const list = [seq()]; while (src[i] === '|') { i++; list.push(seq()); } return list.length > 1 ? { t: 'alt', list } : list[0]; };
  const seq = () => { const list = []; while (i < src.length && src[i] !== '|' && src[i] !== ')') list.push(quantified()); return { t: 'seq', list }; };
  const quantified = () => {
    const pos = i, a = atom(), m = match(/(?:([*+?])|\{(\d+)(,)?(\d*)\})\??/y);
    if (!m) return a;
    const min = m[1] ? (m[1] === '+' ? 1 : 0) : +m[2], max = m[1] ? (m[1] === '?' ? 1 : Infinity) : m[3] ? (m[4] ? +m[4] : Infinity) : +m[2];
    return { t: 'loop', a, min, max, pos };
  };
  const atom = () => {
    const head = match(/\((?:\?(?::|=|!|<[^>=!]+>))?/y);
    if (head) {
      const a = alt();
      if (src[i++] !== ')') throw new Error('unclosed');
      return /^\(\?[=!]/.test(head[0]) ? { t: 'edge', a } : { t: 'group', a };
    }
    const c = src[i];
    if (c === '[') { const m = match(/\[(?:\\[\s\S]|[^\]\\])*\]/y); if (!m) throw new Error('unclosed'); return { t: 'char', src: m[0] }; }
    if (c === '\\') {
      const m = match(/\\(?:[pP]\{[^}]*\}|u\{[^}]*\}|u[\da-fA-F]{4}|x[\da-fA-F]{2}|k<[^>]*>|[\s\S])/y);
      if (!m) throw new Error('tail');
      return /^\\[bB]$/.test(m[0]) ? { t: 'edge' } : { t: 'char', src: /^\\(?:[1-9]|k)/.test(m[0]) ? '[\\s\\S]' : m[0] }; // 引用前面括號的 \1 不知道是什麼字，當成什麼都可以
    }
    const wide = src.codePointAt(i) > 0xffff ? src.slice(i, i + 2) : c;
    i += wide.length;
    return c === '^' || c === '$' ? { t: 'edge' } : { t: 'char', src: c === '.' ? '.' : wide.replace(/[\\^$*+?()[\]{}|/]/g, '\\$&') };
  };
  const tree = alt();
  if (i < src.length) throw new Error('extra');
  return tree;
}
