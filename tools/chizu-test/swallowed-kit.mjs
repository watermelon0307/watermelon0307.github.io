// 找「被註解吃掉的程式」：這個程式庫一行很長，在一行中間插 // 註解，同一行後面的程式就全部變成註解，
// 語法還是對的（node --check 會過）、畫面也打得開，只是那一段再也不會跑。
// 這裡不靠外面的剖析器：自己把字串、樣板字串、正規式跳過，只留下註解和有意義的記號，再看三件事：
//   1. // 註解的內容像不像程式   2. /* 有沒有關好   3. return、throw 之後同一個區塊裡還有沒有程式

// 這些字後面的 / 是正規式的開頭，不是除號
const BEFORE_RE = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);
const HEAD = new Set(['if', 'while', 'for', 'with']);
const isWord = (c) => (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95 || c === 36 || c === 35 || c >= 128;
const isDigit = (c) => c >= 48 && c <= 57;

/** 讀一份 JavaScript → { comments:[{ block, text, line, col, endLine }], toks:[{ t:'id'|'val'|'p', v, line }], ok }。ok＝括號都對得起來 */
export function read(src) {
  const comments = [], toks = [], n = src.length, tpl = [], round = [];
  let i = 0, line = 1, start = 0, depth = 0, lost = false, afterHead = false;
  const push = (t, v) => { toks.push({ t, v, line }); };
  const nl = (at) => { line++; start = at + 1; };
  // 樣板字串的文字部分：走到 ` 或 ${ 為止
  const quasi = () => {
    while (i < n) {
      const c = src.charCodeAt(i);
      if (c === 92) { if (src.charCodeAt(i + 1) === 10) nl(i + 1); i += 2; continue; }
      if (c === 10) nl(i);
      if (c === 96) { i++; push('val', '`'); return; }
      if (c === 36 && src.charCodeAt(i + 1) === 123) { i += 2; tpl.push(depth); depth++; push('p', '${'); return; }
      i++;
    }
    lost = true;
  };
  const regexAllowed = () => {
    const p = toks[toks.length - 1];
    if (!p) return true;
    if (p.t === 'val') return false;
    if (p.t === 'id') return BEFORE_RE.has(p.v);
    if (p.v === ')') return afterHead;
    return p.v !== ']' && p.v !== '}';
  };
  // 正規式一定在同一行結束；找不到結尾就當成除號
  const regexEnd = () => {
    let j = i + 1, set = false;
    for (; j < n; j++) {
      const c = src.charCodeAt(j);
      if (c === 10) return -1;
      if (c === 92) { j++; continue; }
      if (c === 91) set = true; else if (c === 93) set = false; else if (c === 47 && !set) break;
    }
    if (j >= n) return -1;
    j++;
    while (j < n && isWord(src.charCodeAt(j))) j++;
    return j;
  };
  if (src.startsWith('#!')) { while (i < n && src.charCodeAt(i) !== 10) i++; }
  while (i < n) {
    const c = src.charCodeAt(i);
    if (c === 10) { nl(i); i++; continue; }
    if (c === 32 || c === 9 || c === 13 || c === 0xfeff || c === 0x3000 || c === 0xa0) { i++; continue; }
    if (c === 47) {
      const d = src.charCodeAt(i + 1);
      if (d === 47) {
        let j = src.indexOf('\n', i); if (j < 0) j = n;
        comments.push({ block: false, text: src.slice(i + 2, j), line, col: i - start, endLine: line });
        i = j; continue;
      }
      if (d === 42) {
        let j = src.indexOf('*/', i + 2); const open = j < 0; if (open) j = n;
        const text = src.slice(i + 2, j), at = { block: true, text, line, col: i - start, open };
        for (let k = i; k < j; k++) if (src.charCodeAt(k) === 10) nl(k);
        at.endLine = line; comments.push(at);
        i = open ? n : j + 2; continue;
      }
      if (regexAllowed()) { const j = regexEnd(); if (j > 0) { i = j; push('val', '/'); continue; } }
      i++; push('p', '/'); continue;
    }
    if (c === 39 || c === 34) {
      let j = i + 1;
      for (; j < n; j++) { const e = src.charCodeAt(j); if (e === 92) { if (src.charCodeAt(j + 1) === 10) nl(j + 1); j++; continue; } if (e === c || e === 10) break; }
      if (src.charCodeAt(j) !== c) lost = true;
      i = src.charCodeAt(j) === c ? j + 1 : j; push('val', "'"); continue;
    }
    if (c === 96) { i++; push('val', '`'); quasi(); continue; }
    if (isDigit(c) || (c === 46 && isDigit(src.charCodeAt(i + 1)))) {
      let j = i + 1;
      while (j < n) { const e = src.charCodeAt(j); if (isWord(e) || (e === 46 && src.charCodeAt(j + 1) !== 46) || ((e === 43 || e === 45) && /e/i.test(src[j - 1]) && !/^0x/i.test(src.slice(i, i + 2)))) j++; else break; }
      i = j; push('val', '0'); continue;
    }
    if (isWord(c)) {
      let j = i + 1; while (j < n && isWord(src.charCodeAt(j))) j++;
      push('id', src.slice(i, j)); i = j; continue;
    }
    if (c === 40) { const p = toks[toks.length - 1]; round.push(!!p && p.t === 'id' && HEAD.has(p.v)); push('p', '('); i++; continue; }
    if (c === 41) { afterHead = round.length ? round.pop() : (lost = true, false); push('p', ')'); i++; continue; }
    if (c === 123) { depth++; push('p', '{'); i++; continue; }
    if (c === 125) {
      depth--; i++;
      if (tpl.length && tpl[tpl.length - 1] === depth) { tpl.pop(); push('p', '}$'); quasi(); continue; }
      if (depth < 0) { lost = true; depth = 0; }
      push('p', '}'); continue;
    }
    push('p', src[i]); i++;
  }
  return { comments, toks, ok: !lost && depth === 0 && !tpl.length && !round.length };
}

// 被吃掉的程式長什麼樣子：一句完整的話（有 ); 或分號後面接著呼叫、最後以分號收尾），
// 或是清單裡的下一項（以 }, 或 ), 收尾）。只提到 await、useTalk() 這些字的是在說明，不算。
const WHOLE = [/\)\s*;/, /;\s*[\w$.]+\(/, /[\w$\])'"`]\s*;[\s})\]]*$/];
const WORDS = [/=>/, /(^|[\s;{(])(const|let|var)\s+[\w$[{]/, /(^|[\s;{(=])await\s+[\w$(]/, /(^|[\s;{(])return(\s+[\w$('"`[{!-]|;)/, /\buse[A-Z]\w*\(/, /\.(then|catch|finally)\(/, /(^|[\s;{}])(if|for|while)\s*\(/];
const ENDS = /[;,}]$/, ITEM = /[\])}]\s*,$/, PAIR = /[\w$'"]\s*:\s*[\w$'"`[{(-]/;
const CALL = /[\w$\])]\.[A-Za-z_$][\w$]*\(|(^|[\s;{(])[A-Za-z_$][\w$]*\(/;
const HAN = /[\u3400-\u9fff]/g;
/** 接在程式後面的 // 註解，內容是不是程式 */
export const looksEaten = (text) => WHOLE.some((re) => re.test(text)) || (ENDS.test(text) && WORDS.some((re) => re.test(text))) || (ITEM.test(text) && (PAIR.test(text) || CALL.test(text)));
// 自己一行的註解：開頭就是程式的是用法範例；先寫了幾個字、後面接著一句以分號結尾的程式，才是被拖進來的
const firstCode = (text) => { let at = -1; for (const re of [...WHOLE.slice(0, 2), ...WORDS, CALL]) { const m = re.exec(text); if (m && (at < 0 || m.index < at)) at = m.index; } return at; };
export const looksDragged = (text) => { if (!text.endsWith(';')) return false; const at = firstCode(text); return at > 0 && (text.slice(0, at).replace(/'[^']*'|"[^"]*"|`[^`]*`/g, '').match(HAN) || []).length >= 4; };

/** 檢查一份程式 → [{ line, kind, text }]（沒有問題是空的） */
export function check(src) {
  const { comments, toks, ok } = read(src), out = [], lines = src.split('\n');
  if (!ok) out.push({ line: 1, kind: '括號或引號對不起來', text: '' });
  for (const c of comments) {
    const before = (lines[c.line - 1] || '').slice(0, c.col), tail = /\S/.test(before);
    if (c.block) {
      if (c.open) out.push({ line: c.line, kind: '/* 沒有關', text: c.text.slice(0, 80) });
      else if (c.text.includes('/*')) out.push({ line: c.line, kind: '/* 裡面又有一個 /*，前一個沒關好', text: c.text.slice(0, 80) });
      else if (tail && c.endLine > c.line) out.push({ line: c.line, kind: '/* 從一行中間開始，一路包到後面幾行', text: c.text.slice(0, 80) });
      continue;
    }
    const text = c.text.trim();
    if (tail ? looksEaten(text) : looksDragged(text)) out.push({ line: c.line, kind: tail ? '行尾註解裡有程式' : '註解後半是程式', text });
  }
  // return、throw、break、continue 是區塊裡自己的一句時，同一個區塊後面的都不會跑
  const OPEN = new Set(['(', '[', '{', '${']), CLOSE = new Set([')', ']', '}', '}$']);
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    if (t.t !== 'id' || (t.v !== 'return' && t.v !== 'throw' && t.v !== 'break' && t.v !== 'continue')) continue;
    const p = toks[k - 1], q = toks[k + 1];
    if (!p || p.t !== 'p' || (p.v !== ';' && p.v !== '{' && p.v !== '}') || !q || (q.t === 'p' && q.v === ':')) continue;
    let e = -1, bare = false;
    if (q.line > t.line && t.v !== 'throw') { e = k; bare = t.v === 'return'; }
    else for (let j = k + 1, d = 0; j < toks.length; j++) { const x = toks[j]; if (x.t !== 'p') continue; if (OPEN.has(x.v)) d++; else if (CLOSE.has(x.v)) { if (!d) break; d--; } else if (x.v === ';' && !d) { e = j; break; } }
    if (e < 0) continue;
    const next = toks[e + 1], after = toks[e + 2];
    if (!next || (next.t === 'p' && (CLOSE.has(next.v) || next.v === ';'))) continue;
    if (next.t === 'id' && (next.v === 'case' || next.v === 'default' || next.v === 'function' || next.v === 'var' || (next.v === 'async' && after && after.v === 'function'))) continue;
    out.push({ line: next.line, kind: bare ? 'return 後面直接換行，下一行不會跑、也不會被回傳' : `${t.v} 之後還有程式，不會跑到`, text: (lines[next.line - 1] || '').trim().slice(0, 80) });
  }
  return out;
}
