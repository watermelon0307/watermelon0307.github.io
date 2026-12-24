// 差異比較：中文以詞為單位（不會把「會議室」拆成一個字一個字地紅綠相間）、以行為單位、以區塊為單位。
//
//   diffWords(a, b)   → [{ op:'same'|'add'|'del', text }]　del 以外接起來就是 b，add 以外接起來就是 a
//   diffLines(a, b)   → 同上，每段是整行（含換行）；最後一行有沒有換行不算差異
//   diffBlocks(A, B)  → [{ op:'same'|'add'|'del'|'edit'|'move', id, a, b, moved, fields, words }]，照新版順序，刪掉的插在原本的位置
//   summarizeDiff(d)  → 「改了 2 段、新增 1 段」
//   三方合併 merge3 在 merge.mjs，要用的人直接從那裡拿。這個檔不能回頭引用 merge.mjs：
//   兩個檔互相引用的話，造物的應用就做不成單一 HTML 檔（要先有被引用那個檔的網址，才寫得出引用它的那個檔）
import { tokens } from './seg.mjs';
import { isStop } from './lexicon.mjs';

// ---------- 核心：最長共同序列（Myers 1986 的 O(ND) 演算法） ----------
// 一次最多往前找 CAP 步，超過就先收下目前最遠的那條路再接著找；差異很大的長文也不會卡住畫面。
const CAP = 400;

// 兩個陣列（用 === 比）→ Int32Array：a 的第 i 個對到 b 的第幾個，沒對到是 -1
export function align(a, b) {
  const link = new Int32Array(a.length).fill(-1);
  let n = a.length, m = b.length, x = 0, y = 0;
  while (n > 0 && m > 0 && a[n - 1] === b[m - 1]) link[--n] = --m;
  while (x < n && y < m) [x, y] = advance(a, b, x, y, n, m, link);
  return link;
}

function advance(a, b, x0, y0, n, m, link) {
  const trace = [], off = CAP + 1, v = new Int32Array(2 * CAP + 3);
  let best = [0, 0, 0];
  for (let d = 0; d <= CAP; d++) {
    trace.push(v.slice(off - d - 1, off + d + 2)); // 這一輪開始前的狀態，回頭找路時要用
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1, y = x - k;
      const inside = x0 + x <= n && y0 + y <= m;
      if (inside) while (x0 + x < n && y0 + y < m && a[x0 + x] === b[y0 + y]) { x++; y++; }
      v[off + k] = x;
      if (!inside) continue;
      if (x + y > best[0] + best[1]) best = [x, y, d];
      if (x0 + x === n && y0 + y === m) return backtrack(trace, [x, y, d], x0, y0, link);
    }
  }
  return backtrack(trace, best, x0, y0, link);
}

// 從終點一步一步走回起點，斜著走的都是相同的元素。
function backtrack(trace, [endX, endY, round], x0, y0, link) {
  let x = endX, y = endY;
  for (let d = round; d >= 0; d--) {
    const v = trace[d], at = (k) => v[k + d + 1], k = x - y, down = k === -d || (k !== d && at(k - 1) < at(k + 1));
    const px = d ? at(down ? k + 1 : k - 1) : 0, py = d ? px - (down ? k + 1 : k - 1) : 0, snake = d && !down ? px + 1 : px;
    while (x > snake) { x--; y--; link[x0 + x] = y0 + y; }
    x = px; y = py;
  }
  return [x0 + endX, y0 + endY];
}

// link → 一段一段的 { op, a:[from,to], b:[from,to] }
export function hunks(link, n, m) {
  const out = [];
  let i = 0, j = 0;
  while (i < n || j < m) {
    const i0 = i, j0 = j;
    while (i < n && link[i] === j && link[i] >= 0) { i++; j++; }
    if (i > i0) out.push({ op: 'same', a: [i0, i], b: [j0, j] });
    const i1 = i, j1 = j;
    while (i < n && link[i] < 0) i++;
    const next = i < n ? link[i] : m;
    if (i > i1) out.push({ op: 'del', a: [i1, i], b: [j1, j1] });
    if (next > j) { out.push({ op: 'add', a: [i, i], b: [j, next] }); j = next; }
  }
  return out;
}

// ---------- 詞 ----------
// 斷詞結果補回空白與記號，接起來要和原文一模一樣。
export function pieces(text) {
  const src = String(text ?? ''), out = [];
  let at = 0;
  for (const t of tokens(src, { spaces: true })) {
    if (t.from > at) out.push(src.slice(at, t.from));
    out.push(t.text);
    at = t.to;
  }
  if (at < src.length) out.push(src.slice(at));
  return out;
}
const isFiller = (s) => !s.includes('\n') && (!/[\p{L}\p{N}]/u.test(s) || isStop(s));

export function diffWords(a, b) {
  if (a === b) return a ? [{ op: 'same', text: String(a) }] : [];
  const x = pieces(a), y = pieces(b), list = [];
  for (const h of hunks(align(x, y), x.length, y.length)) list.push({ op: h.op, parts: h.op === 'add' ? y.slice(...h.b) : x.slice(...h.a) });
  return tidy(joinSmall(list));
}

// 兩大段改寫中間剛好都有「的」「，」，不要因此切成碎片。
function joinSmall(list) {
  const size = (s) => (s ? s.parts.join('').length : 0), out = [];
  list.forEach((s, i) => {
    const around = (k) => Math.max(size(list[i + k]?.op !== 'same' && list[i + k]), size(list[i + 2 * k]?.op !== 'same' && list[i + k]?.op !== 'same' && list[i + 2 * k]));
    const small = s.op === 'same' && i > 0 && i < list.length - 1 && size(s) <= 3 && s.parts.every(isFiller) && around(-1) >= 2 && around(1) >= 2;
    if (small) out.push({ op: 'del', parts: s.parts }, { op: 'add', parts: s.parts });
    else out.push(s);
  });
  return out;
}

// 連續的刪除、新增各自併成一段，刪除排前面。
function tidy(list) {
  const out = [];
  let del = '', add = '';
  const flush = () => { if (del) out.push({ op: 'del', text: del }); if (add) out.push({ op: 'add', text: add }); del = add = ''; };
  for (const { op, parts } of list) {
    const text = parts.join('');
    if (op === 'del') del += text;
    else if (op === 'add') add += text;
    else { flush(); const last = out[out.length - 1]; if (last?.op === 'same') last.text += text; else out.push({ op, text }); }
  }
  flush();
  return out;
}

// ---------- 行 ----------
// 最後一行有沒有換行不算差異，不然在結尾多打一行會顯示成「刪掉再加回來」。
export function diffLines(a, b) {
  const split = (s) => String(s ?? '').match(/[^\n]*\n|[^\n]+$/g) || [], x = split(a), y = split(b), bare = (s) => s.replace(/\r?\n$/, '');
  const list = hunks(align(x.map(bare), y.map(bare)), x.length, y.length);
  return tidy(list.map((h) => ({ op: h.op, parts: h.op === 'del' ? x.slice(...h.a) : y.slice(...h.b) })));
}

// ---------- 區塊 ----------
const SKIP = new Set(['id', 'cols', 'folded', 'open']); // 收合狀態不算內容修改
export const canonical = (v) => (Array.isArray(v) ? `[${v.map(canonical)}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => k + ':' + canonical(v[k]))}}` : JSON.stringify(v) ?? 'null'); // 欄位順序不同不算不同
const isEmpty = (v) => v === undefined || v === null || v === '' || v === false || v === 0 || (Array.isArray(v) && !v.length);

// 分欄裡的區塊攤平，記住在哪一欄
export function flatten(blocks, parent = '', out = []) {
  for (const b of blocks || []) {
    if (!b) continue;
    out.push({ block: b, parent });
    if (b.type === 'columns') (b.cols || []).forEach((c, i) => flatten(c.blocks, `${b.id}#${i}`, out));
  }
  return out;
}
// 比較用的文字：表格一格一格、其餘取看得到的欄位
export function blockText(b) {
  if (b.type === 'table') return (b.rows || []).map((r) => r.join(' | ')).join('\n');
  return [b.content, b.caption, b.title, b.name, b.label, b.question, b.prompt, b.result].filter((x) => typeof x === 'string' && x).join('\n') || b.url || '';
}
export function changedFields(a, b) {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !SKIP.has(k) && !(isEmpty(a[k]) && isEmpty(b[k])) && canonical(a[k]) !== canonical(b[k]));
}

function bigrams(s) {
  const out = new Map(), t = s.replace(/\s+/g, '');
  for (let i = 0; i + 1 < t.length; i++) { const k = t.substr(i, 2); out.set(k, (out.get(k) || 0) + 1); }
  return out;
}
export function similarity(a, b) {
  if (a === b) return 1;
  const x = bigrams(a), y = bigrams(b);
  let both = 0, all = 0;
  for (const n of x.values()) all += n;
  for (const [k, n] of y) { all += n; both += Math.min(n, x.get(k) || 0); }
  return all ? 2 * both / all : 0;
}

// 兩版的區塊配對：先看 id，再看內容一模一樣，最後看像不像（貼上、匯入會換掉 id）。→ Map(A 索引 → B 索引)
export function pairBlocks(A, B) {
  const pair = new Map(), used = new Set(), byId = new Map(B.map((x, j) => [x.block.id, j]));
  const link = (i, j) => { pair.set(i, j); used.add(j); };
  A.forEach((x, i) => { const j = x.block.id === undefined ? undefined : byId.get(x.block.id); if (j !== undefined && !used.has(j)) link(i, j); });
  const rest = (list, taken) => list.map((_, i) => i).filter((i) => !taken(i));
  const key = (x) => x.block.type + '\n' + blockText(x.block), same = new Map();
  for (const j of rest(B, (j) => used.has(j))) { const k = key(B[j]); if (!same.has(k)) same.set(k, []); same.get(k).push(j); }
  for (const i of rest(A, (i) => pair.has(i))) { const j = same.get(key(A[i]))?.shift(); if (j !== undefined) link(i, j); }
  pairSimilar(A, B, rest(A, (i) => pair.has(i)), rest(B, (j) => used.has(j)), link);
  return pair;
}

function pairSimilar(A, B, left, right, link) {
  if (!left.length || !right.length || left.length * right.length > 250000) return; // 整份重寫時不逐一比，當成全刪全加
  const cand = [];
  for (const i of left) for (const j of right) {
    const x = blockText(A[i].block), y = blockText(B[j].block);
    if (!x || !y || Math.min(x.length, y.length) * 4 < Math.max(x.length, y.length)) continue;
    const s = similarity(x, y) + (A[i].block.type === B[j].block.type ? 0.05 : 0);
    if (s >= 0.5) cand.push([s - Math.abs(i / A.length - j / B.length) * 0.05, i, j]);
  }
  const a = new Set(), b = new Set();
  for (const [, i, j] of cand.sort((p, q) => q[0] - p[0])) if (!a.has(i) && !b.has(j)) { a.add(i); b.add(j); link(i, j); }
}

// 最長遞增子序列：留在原位的是這一串，其餘才算「移動過」。
export function longestRun(list) {
  const tails = [], prev = new Array(list.length).fill(-1);
  list.forEach((v, i) => {
    let lo = 0, hi = tails.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (list[tails[mid]] < v) lo = mid + 1; else hi = mid; }
    if (lo) prev[i] = tails[lo - 1];
    tails[lo] = i;
  });
  const out = new Set();
  for (let i = tails[tails.length - 1] ?? -1; i >= 0; i = prev[i]) out.add(i);
  return out;
}

export function diffBlocks(before, after) {
  const A = flatten(before), B = flatten(after), pair = pairBlocks(A, B), back = new Map([...pair].map(([i, j]) => [j, i]));
  const order = B.map((_, j) => j).filter((j) => back.has(j)), stay = longestRun(order.map((j) => back.get(j))), still = new Set([...stay].map((k) => order[k]));
  const out = [], placed = new Set();
  // 刪掉的區塊插在它原本前一個區塊的後面，看的人才知道是哪裡少了東西
  const putDeleted = (from) => { for (let i = from; i < A.length && !pair.has(i); i++) if (!placed.has(i)) { placed.add(i); out.push({ op: 'del', id: A[i].block.id, a: A[i].block, b: null, moved: false, fields: [] }); } };
  putDeleted(0);
  B.forEach((y, j) => {
    if (!back.has(j)) { out.push({ op: 'add', id: y.block.id, a: null, b: y.block, moved: false, fields: [] }); return; }
    const i = back.get(j), a = A[i].block, b = y.block, fields = changedFields(a, b), moved = !still.has(j) || columnOf(A[i], b, pair, A, B) !== y.parent;
    const row = { op: fields.length ? 'edit' : moved ? 'move' : 'same', id: b.id, a, b, moved, fields };
    if (fields.length && blockText(a) !== blockText(b)) row.words = diffWords(blockText(a), blockText(b));
    out.push(row);
    putDeleted(i + 1);
  });
  for (let i = 0; i < A.length; i++) if (!pair.has(i)) putDeleted(i);
  return out;
}
// 分欄區塊本身換了 id 時，裡面的區塊不算搬家
function columnOf(x, b, pair, A, B) {
  if (!x.parent) return '';
  const [id, col] = x.parent.split('#'), i = A.findIndex((y) => String(y.block.id) === id), j = pair.get(i);
  return j === undefined ? x.parent : `${B[j].block.id}#${col}`;
}

export function summarizeDiff(list) {
  const n = { add: 0, del: 0, edit: 0, move: 0 };
  for (const x of list) if (x.op in n) n[x.op]++;
  const text = [['改了', 'edit'], ['新增', 'add'], ['刪掉', 'del'], ['移動', 'move']].filter(([, k]) => n[k]).map(([w, k]) => `${w} ${n[k]} 段`).join('、');
  return { ...n, text: text || '沒有不同' };
}
