// 正規表示式工具：測試、白話錯誤、會不會跑到停不下來的檢查，以及放進 Worker 的逾時保護。
//
// 為什麼要逾時保護：像 (a+)+$ 這種樣式，遇到對不上的文字會嘗試天文數字種組合，JS 沒辦法從外面打斷。
// 瀏覽器端請用 runRegex()：它把比對放進 Worker（regex-worker.mjs），超過時間就整個 Worker 關掉，畫面不會卡住。
// 公式裡的 REGEXMATCH 等函式在主執行緒跑，所以改成先用 riskOf() 擋掉有風險的樣式。

const FLAG_HELP = { g: '找全部', i: '不分大小寫', m: '^ 和 $ 對每一行', s: '. 也包含換行', u: '完整支援各國文字', y: '從指定位置開始', d: '回報每組的位置' };
const MAX_MATCHES = 5000;

/** 樣式＋旗標 → { regex } 或 { error, pos }。支援開頭寫 (?i) 這種寫法。 */
export function compileRegex(pattern, flags = '') {
  const src = String(pattern), inline = /^\(\?([ims]+)\)/.exec(src);
  const body = inline ? src.slice(inline[0].length) : src, all = [...new Set([...String(flags), ...(inline ? inline[1] : '')])].join('');
  const unknown = [...all].find((f) => !FLAG_HELP[f]);
  if (unknown) return { regex: null, error: `沒有「${unknown}」這個選項。可以用的有 ${Object.entries(FLAG_HELP).slice(0, 5).map(([k, v]) => `${k}（${v}）`).join('、')}。` };
  if (/\(\?<[=!]/.test(body)) return { regex: null, pos: body.search(/\(\?<[=!]/), error: '不能用 (?<=…) 或 (?<!…)，舊版 iPhone 看不懂。改成把前面的字一起放進樣式，再用括號取要的部分，例如 NT\\$(\\d+)。' };
  const risk = riskOf(body);
  if (risk) return { regex: null, pos: risk.pos, error: risk.why, risky: true };
  return build(body, all);
}

/** 先用 u 模式（表情符號才算一個字），寫法太寬鬆就退回一般模式。 */
function build(body, flags) {
  if (!flags.includes('u')) { try { return { regex: new RegExp(body, flags + 'u') }; } catch { /* 例如 \- 這種多餘的跳脫，一般模式可以接受 */ } }
  try { return { regex: new RegExp(body, flags) }; } catch (e) { return { regex: null, ...explain(body, e) }; }
}

/** 瀏覽器的英文錯誤 → 白話說明與位置。自己先檢查一遍，才不會因為瀏覽器不同而說法不同。 */
function explain(src, error) {
  const stack = [];
  let inClass = -1;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '\\') {
      if (i === src.length - 1) return { pos: i, error: '最後多了一個反斜線。要找反斜線本身，請寫兩個 \\\\。' };
      i++;
      continue;
    }
    if (inClass >= 0) {
      const range = src[i + 1] === '-' && src[i + 2] !== ']' && src[i + 2] !== undefined && src[i + 2] !== '\\' ? src.slice(i, i + 3) : '';
      if (range && range[0] > range[2] && c !== ']') return { pos: i, error: `中括號裡的範圍「${range}」前後顛倒了，要從小到大，例如 [${range[2]}-${range[0]}]。` };
      if (c === ']') inClass = -1; else if (range) i += 2;
      continue;
    }
    if (c === '[') { inClass = i; continue; }
    if (c === '(') { stack.push(i); continue; }
    if (c === ')') { if (!stack.length) return { pos: i, error: '多了一個右括號。要找括號本身，請寫 \\)。' }; stack.pop(); continue; }
    const count = /^\{(\d+)(,(\d*))?\}/.exec(src.slice(i));
    if (count && count[3] && +count[1] > +count[3]) return { pos: i, error: `「${count[0]}」的次數顛倒了，要寫成 {${count[3]},${count[1]}}。` };
    if ('*+?'.includes(c) || count) {
      const prev = src[i - 1], afterCount = i > 1 && /\{\d+(,\d*)?\}$/.test(src.slice(0, i));
      if (i === 0 || (prev === '(' && src[i - 2] !== '\\') || (prev === '|' && src[i - 2] !== '\\') || (prev === '^' && src[i - 2] !== '\\')) { if (!(prev === '(' && c === '?')) return { pos: i, error: `「${count ? count[0] : c}」前面沒有東西可以重複。要找「${c}」本身，請寫 \\${c}。` }; } else if (('*+'.includes(c) || count) && ('*+?'.includes(prev) || afterCount) && src[i - 2] !== '\\') return { pos: i, error: `「${prev}${c}」連續寫了兩個重複符號，留一個就好。` };
      if (count) i += count[0].length - 1;
    }
  }
  if (inClass >= 0) return { pos: inClass, error: '左中括號 [ 沒有關起來，後面要補上 ]。要找中括號本身，請寫 \\[。' };
  if (stack.length) return { pos: stack[stack.length - 1], error: '左括號 ( 沒有關起來，後面要補上 )。要找括號本身，請寫 \\(。' };
  const group = /\(\?(?![:=!<])/.exec(src);
  if (group) return { pos: group.index, error: '「(?」後面的寫法不支援。只分組不取出請寫 (?:…)，取名字請寫 (?<名字>…)。' };
  if (/duplicate/i.test(error.message)) return { pos: 0, error: '有兩組括號取了一樣的名字，改掉其中一個。' };
  if (/named|\\k/i.test(error.message)) return { pos: 0, error: '\\k<名字> 指到的名字不存在，檢查一下名稱。' };
  return { pos: 0, error: '這個樣式的寫法有誤，檢查一下括號和特殊符號。' };
}

// ── 停不下來的樣式 ─────────────────────────────────────────
/**
 * 找出「重複裡面又有重複、而且兩層可以吃到同樣的字」的寫法：(a+)+、(\w*)*、(a|a)*、(.*,)*…
 * 有明確分隔的 (\d+,)* 不算。回 null 代表沒問題。
 */
export function riskOf(src) {
  let tree;
  try { tree = parsePattern(src); } catch { return null; } // 寫法有錯的留給 explain 說明
  return findRisk(tree);
}
const LOOP = '這個樣式在某些文字上會跑到停不下來';
function findRisk(node) {
  if (node.t === 'loop' && node.max > 10) {
    const body = node.a;
    if (body.t === 'group' || body.t === 'alt' || body.t === 'seq') {
      if (nullable(body) && hasLoop(body)) return { pos: node.pos, why: `${LOOP}：重複的括號裡面可以是空的。把裡面的 * 改成 +，或拿掉外層的重複。` };
      const inner = splittable(body);
      if (inner) return { pos: node.pos, why: `${LOOP}：重複裡面又有重複，而且都能對到一樣的字。拿掉其中一層，例如 (a+)+ 改成 a+。` };
      if (overlappingChoices(body)) return { pos: node.pos, why: `${LOOP}：「|」兩邊能對到一樣的字。把重複的那一邊刪掉。` };
    }
  }
  for (const child of node.list || (node.a ? [node.a] : [])) { const r = findRisk(child); if (r) return r; }
  return null;
}
const unwrapGroup = (n) => { while (n.t === 'group') n = n.a; return n; };
const partsOf = (n) => { const x = unwrapGroup(n); return x.t === 'seq' ? x.list : [x]; };
const flat = (n) => partsOf(n).flatMap((p) => { const x = unwrapGroup(p); return x.t === 'seq' ? flat(x) : [x]; });   // 沒有重複的括號只是分組，攤平來看
const nullable = (n) => (n.t === 'seq' ? n.list.every(nullable) : n.t === 'alt' ? n.list.some(nullable) : n.t === 'loop' ? n.min === 0 || nullable(n.a) : n.t === 'group' ? nullable(n.a) : n.t === 'edge');
const hasLoop = (n) => (n.t === 'loop' ? n.max > 10 : (n.list || (n.a ? [n.a] : [])).some(hasLoop));
/** 整個括號只靠一段可長可短的重複撐著，頭尾又沒有固定的字隔開，就能用很多種方式切。 */
function splittable(body) {
  for (const option of unwrapGroup(body).t === 'alt' ? unwrapGroup(body).list : [body]) {
    const parts = flat(option).filter((p) => p.t !== 'edge');
    const loops = parts.filter((p) => p.t === 'loop' && p.max > 10);
    if (!loops.length) continue;
    const first = parts[0], last = parts[parts.length - 1];
    for (const l of loops) {
      const chars = l.a, others = parts.filter((p) => p !== l && !nullable(p));
      if (!others.some((p) => !overlap(headOf(p), headOf(chars)))) { if (!others.length || overlap(headOf(first), headOf(last))) return true; }   // 沒有別的固定字：可有可無的部分消失後，前後兩段就黏在一起
    }
  }
  return false;
}
function overlappingChoices(body) {
  const x = unwrapGroup(body);
  if (x.t !== 'alt') return false;
  const single = x.list.filter((o) => partsOf(o).length === 1).map((o) => partsOf(o)[0]);
  return single.some((a, i) => single.some((b, j) => j > i && overlap(headOf(a), headOf(b))));
}
/** 能對到的第一個字：回傳測試用的函式與樣本；不確定就當成什麼都可以。 */
function headOf(n) {
  if (n.t === 'char') return n;
  if (n.t === 'loop' || n.t === 'group') return headOf(n.a);
  if (n.t === 'seq') return headOf(n.list.find((x) => x.t !== 'edge') || { t: 'char', src: '[\\s\\S]' });
  if (n.t === 'alt') return { t: 'char', src: null, any: n.list.map(headOf) };
  return { t: 'char', src: '[\\s\\S]' };
}
const SAMPLES = [...'aAzZ09_ \t\n.,;:-+*/\\|()[]{}<>@#$%^&=!?\'"~`', '中', '、', '。', 'é', '１'];
function overlap(a, b) {
  const test = (n) => (n.any ? (c) => n.any.some((x) => test(x)(c)) : (c) => { try { return (n.re ??= new RegExp(`^(?:${n.src})$`, 's')).test(c); } catch { return true; } });
  const ta = test(a), tb = test(b), extra = [a, b].flatMap((n) => (n.src && n.src.length <= 2 ? [n.src.slice(-1)] : []));
  return [...SAMPLES, ...extra].some((c) => ta(c) && tb(c));
}

/** 只為了檢查風險的小型剖析器，認得字元、群組、選擇、重複。 */
function parsePattern(src) {
  let i = 0;
  const alt = () => { const list = [seq()]; while (src[i] === '|') { i++; list.push(seq()); } return list.length > 1 ? { t: 'alt', list } : list[0]; };
  const seq = () => { const list = []; while (i < src.length && src[i] !== '|' && src[i] !== ')') list.push(quantified()); return { t: 'seq', list }; };
  const quantified = () => {
    const pos = i, a = atom();
    const m = /^(?:([*+?])|\{(\d+)(,)?(\d*)\})\??/.exec(src.slice(i));
    if (!m) return a;
    i += m[0].length;
    const min = m[1] ? (m[1] === '+' ? 1 : 0) : +m[2], max = m[1] ? (m[1] === '?' ? 1 : Infinity) : m[3] ? (m[4] ? +m[4] : Infinity) : +m[2];
    return { t: 'loop', a, min, max, pos };
  };
  const atom = () => {
    const c = src[i];
    if (c === '(') {
      const head = /^\((?:\?(?::|=|!|<[^>=!]+>))?/.exec(src.slice(i))[0];
      i += head.length;
      const a = alt();
      if (src[i] !== ')') throw new Error('unclosed');
      i++;
      return /^\(\?[=!]/.test(head) ? { t: 'edge' } : { t: 'group', a };
    }
    if (c === '[') { const m = /^\[(?:\\[\s\S]|[^\]\\])*\]/.exec(src.slice(i)); if (!m) throw new Error('unclosed'); i += m[0].length; return { t: 'char', src: m[0] }; }
    if (c === '\\') { const m = /^\\(?:[pP]\{[^}]*\}|u\{[^}]*\}|u[\da-fA-F]{4}|x[\da-fA-F]{2}|k<[^>]*>|[\s\S])/.exec(src.slice(i)); if (!m) throw new Error('tail'); i += m[0].length; return /^\\[bB]$/.test(m[0]) ? { t: 'edge' } : { t: 'char', src: m[0] }; }
    i++;
    if (c === '^' || c === '$') return { t: 'edge' };
    return { t: 'char', src: c === '.' ? '.' : c.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&') };
  };
  const tree = alt();
  if (i < src.length) throw new Error('extra');
  return tree;
}

// ── 測試工具 ────────────────────────────────────────────────
/**
 * 測試一個樣式。
 * → { ok, matches:[{ index, end, text, groups:[{ name, index, text }] }], groups:[名稱或編號], count, truncated, error, pos }
 */
export function testRegex(pattern, flags, text, { allowRisky = false } = {}) {
  const src = String(pattern ?? ''), body = String(text ?? '');
  if (!src) return result([], [], '樣式是空的。輸入要找的文字，例如 \\d+ 可以找到所有數字。', 0);
  let made = compileRegex(src, String(flags ?? '').replace(/[gy]/g, ''));
  if (made.risky && allowRisky) made = { ...build(src, String(flags ?? '').replace(/[gy]/g, '')), warning: made.error };
  if (made.error) return result([], [], made.error, made.pos ?? 0, made.risky);
  const re = new RegExp(made.regex.source, made.regex.flags.replace('g', '') + 'g'), names = groupNames(src);
  const all = /g/.test(String(flags ?? '')), matches = [];
  let truncated = false;
  for (let m = re.exec(body); m; m = re.exec(body)) {
    if (matches.length >= MAX_MATCHES) { truncated = true; break; }
    matches.push(readMatch(m, names));
    if (!all) break;
    if (m[0] === '') re.lastIndex += body.codePointAt(re.lastIndex) > 0xffff ? 2 : 1; // 空的比對要自己往前走，不然會原地打轉
    if (re.lastIndex > body.length) break;
  }
  return { ...result(matches, names, null), truncated, ...(made.warning ? { warning: made.warning } : {}) };
}
const result = (matches, groups, error, pos = null, risky = false) => ({ ok: !error, matches, groups, count: matches.length, truncated: false, error, ...(error ? { pos } : {}), ...(risky ? { risky: true } : {}) });

/** 每一組括號的名字；沒取名字就用編號。 */
function groupNames(src) {
  const out = [];
  let inClass = false;
  for (let i = 0; i < src.length; i++) {
    if (src[i] === '\\') { i++; continue; }
    if (inClass) { inClass = src[i] !== ']'; continue; }
    if (src[i] === '[') { inClass = true; continue; }
    if (src[i] !== '(') continue;
    const named = /^\(\?<([^=!>][^>]*)>/.exec(src.slice(i));
    if (named) out.push(named[1]); else if (src[i + 1] !== '?') out.push(out.length + 1);
  }
  return out;
}
/** 沒有 d 旗標時拿不到每組的精確位置，從前一組後面開始找，巢狀與連續的情況都對得上。 */
function readMatch(m, names) {
  let from = 0;
  const groups = names.map((name, k) => {
    const text = m[k + 1];
    if (text === undefined) return { name, index: -1, text: null };
    const inner = m[0].indexOf(text, from), at = inner < 0 ? m[0].indexOf(text) : inner;
    from = Math.max(from, at);
    return { name, index: m.index + at, text };
  });
  return { index: m.index, end: m.index + m[0].length, text: m[0], groups };
}

/** 取代並回報換了幾處。 */
export function replaceRegex(pattern, flags, text, replacement) {
  const made = compileRegex(pattern, flags);
  if (made.error) return { ok: false, text, count: 0, error: made.error };
  let count = 0;
  const one = new RegExp(made.regex.source, made.regex.flags.replace('g', ''));
  text.replace(made.regex.global ? made.regex : one, () => { count++; return ''; });
  return { ok: true, text: text.replace(made.regex, replacement), count, error: null };
}

/**
 * 有逾時保護的版本（瀏覽器用）。在 Worker 裡跑，超過 timeout 毫秒就關掉 Worker 並回報。
 * createWorker 只有測試或特殊環境需要傳。
 */
export function runRegex(pattern, flags, text, { timeout = 1000, createWorker } = {}) {
  const make = createWorker || (typeof Worker === 'function' ? () => new Worker(new URL('./regex-worker.mjs', import.meta.url), { type: 'module' }) : null);
  if (!make) return Promise.resolve(testRegex(pattern, flags, text)); // 沒有 Worker 就只跑檢查過的安全樣式
  return new Promise((done) => {
    const worker = make();
    const finish = (r) => { clearTimeout(timer); worker.terminate(); done(r); };
    const timer = setTimeout(() => finish(result([], [], `跑了 ${timeout / 1000} 秒還沒有結果，已經停下來。這個樣式的組合太多，試試看把重複裡面的重複（像 (a+)+）拿掉，或縮短文字。`, 0, true)), timeout);
    const onMessage = (data) => finish(data), onError = () => finish(testRegex(pattern, flags, text));
    if (worker.on) { worker.on('message', onMessage); worker.on('error', onError); } else { worker.onmessage = (e) => onMessage(e.data); worker.onerror = onError; }
    worker.postMessage({ pattern, flags, text });
  });
}
export { FLAG_HELP };
