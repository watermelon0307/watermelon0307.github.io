// 三方合併：同一份內容在兩台裝置各改各的，拿「上次同步的版本」當底，把兩邊的修改都留下來。
// 原則：能自動合的就合；真的衝突時寧可兩份都留，也不要默默丟掉一邊，並把衝突列出來讓使用者選。
//
//   merge3(base, a, b, { prefer }) → { result, conflicts:[{ path, kind, base, a, b, at?, ids? }] }
//     a 是本機、b 是另一台。型別自動判斷：
//       字串       逐行合併，同一行再逐詞合併
//       區塊陣列    依區塊 id 合併（內容、順序、刪除）
//       值的陣列    標籤這類：兩邊加的都加、任一邊刪的就刪
//       物件       逐欄位合併（筆記、待辦、日程整個丟進來即可）
//     prefer：'both'（預設，衝突的段落兩份都留；只有一行的欄位留 a）、'a'、'b'
import { align, hunks, pieces, pairBlocks, flatten, blockText, changedFields, longestRun, canonical } from './diff.mjs';

const plainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const same = (x, y) => x === y || (x == null && y == null) || (!!x && !!y && typeof x === 'object' && typeof y === 'object' && canonical(x) === canonical(y));
const isBlocks = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => plainObject(x) && typeof x.type === 'string');

export function merge3(base, a, b, opts = {}) {
  const o = { prefer: 'both', path: '', ...opts }, conflicts = [];
  return { result: mergeValue(base, a, b, o, conflicts), conflicts };
}

function mergeValue(base, a, b, o, conflicts) {
  if (same(a, b) || same(base, b)) return a;
  if (same(base, a)) return b;
  if (typeof a === 'string' && typeof b === 'string') return mergeText(typeof base === 'string' ? base : '', a, b, o, conflicts);
  if ([base, a, b].some(isBlocks) && [base, a, b].every((v) => v == null || Array.isArray(v))) return mergeBlocks(base || [], a || [], b || [], o, conflicts);
  if (Array.isArray(a) && Array.isArray(b)) return mergeList(Array.isArray(base) ? base : [], a, b);
  if (plainObject(a) && plainObject(b)) return mergeObject(plainObject(base) ? base : {}, a, b, o, conflicts);
  conflicts.push({ path: o.path, kind: 'value', base, a, b });
  return o.prefer === 'b' ? b : a;
}

// ---------- 文字 ----------
// 一邊相對於底稿改了哪些地方 → [{ from, to, put }]；from–to 是底稿的範圍，相等就是純粹插入
function editsOf(base, next) {
  const out = [];
  let open = false;
  for (const h of hunks(align(base, next), base.length, next.length)) {
    if (h.op === 'same') { open = false; continue; }
    if (!open) out.push({ from: h.a[0], to: h.a[0], put: [] });
    const last = out[out.length - 1];
    last.to = h.a[1];
    for (const x of next.slice(...h.b)) last.put.push(x);
    open = true;
  }
  out.forEach((e, i) => slideUp(base, e, i ? out[i - 1].to : 0));
  return out;
}
// 連續兩行一模一樣時，刪掉的是哪一行分不出來；兩邊都固定選上面那行，才不會各刪一行、最後兩行都不見。
function slideUp(base, e, stop) {
  while (e.from > stop) {
    if (!e.put.length && base[e.from - 1] === base[e.to - 1]) { e.from--; e.to--; }
    else if (e.from === e.to && base[e.from - 1] === e.put[e.put.length - 1]) { e.put.unshift(e.put.pop()); e.from--; e.to--; }
    else return;
  }
}
const overlap = (x, y) => (x.from < y.to && y.from < x.to) || (x.from === x.to && y.from === y.to && x.from === y.from);

// 把兩邊的修改織在一起。沒碰到同一處的直接套用（plain），碰到同一處的整段交給呼叫的人決定（{ base, a, b }）。
function weave(base, a, b, near = () => false) {
  const edits = [...editsOf(base, a).map((e) => ({ ...e, side: 'a' })), ...editsOf(base, b).map((e) => ({ ...e, side: 'b' }))].sort((x, y) => x.from - y.from || x.to - y.to || (x.side < y.side ? -1 : 1)), out = [];
  let at = 0;
  const plain = (items) => { const last = out[out.length - 1]; if (last?.plain) for (const x of items) last.plain.push(x); else if (items.length) out.push({ plain: [...items] }); };
  for (let i = 0; i < edits.length;) {
    const group = { from: edits[i].from, to: edits[i].to }, inside = [edits[i++]];
    while (i < edits.length && inside.some((x) => x.side !== edits[i].side && (overlap(x, edits[i]) || near(base.slice(x.to, edits[i].from)))) || (i < edits.length && edits[i].from < group.to)) { group.to = Math.max(group.to, edits[i].to); inside.push(edits[i++]); }
    plain(base.slice(at, group.from));
    at = group.to;
    if (inside.every((e) => e.side === inside[0].side)) { plain(rewrite(base, group, inside)); continue; }
    out.push({ base: base.slice(group.from, group.to), a: rewrite(base, group, inside.filter((e) => e.side === 'a')), b: rewrite(base, group, inside.filter((e) => e.side === 'b')) });
  }
  plain(base.slice(at));
  return out;
}
function rewrite(base, { from, to }, edits) {
  const out = [];
  let at = from;
  for (const e of edits) { out.push(...base.slice(at, e.from), ...e.put); at = e.to; }
  return [...out, ...base.slice(at, to)];
}
const equal = (x, y) => x.length === y.length && x.every((v, i) => v === y[i]);

function mergeText(base, a, b, o, conflicts) {
  const oneLine = ![base, a, b].some((s) => s.includes('\n')), out = [];
  const put = (lines) => { for (const l of lines) out.push(l); };
  for (const c of weave(base.split('\n'), a.split('\n'), b.split('\n'))) {
    if (c.plain) { put(c.plain); continue; }
    if (equal(c.a, c.b)) { put(c.a); continue; }
    if (!c.base.length && !oneLine) { put(union(c.a, c.b)); continue; }
    const words = c.a.length && c.b.length ? mergeWords(c.base.join('\n'), c.a.join('\n'), c.b.join('\n')) : null;
    if (words !== null) { put(words.split('\n')); continue; }
    const from = out.length ? out.join('\n').length + 1 : 0, keep = o.prefer === 'b' ? c.b : o.prefer === 'a' || oneLine ? c.a : union(c.a, c.b);
    put(keep);
    conflicts.push({ path: o.path, kind: 'text', base: c.base.join('\n'), a: c.a.join('\n'), b: c.b.join('\n'), at: [from, from + keep.join('\n').length] });
  }
  return out.join('\n');
}

// 兩邊在同一個地方各寫了幾行：都留，一樣的只留一次。
function union(a, b) {
  return hunks(align(a, b), a.length, b.length).flatMap((h) => (h.op === 'add' ? b.slice(...h.b) : a.slice(...h.a)));
}

// 同一行但改的地方不同（一個改時間、一個改地點）可以直接合；改到同一處回 null。
// 中間只隔著單位的算同一處：一邊把 3 點改 4 點、另一邊改 3 點半，不能拼成誰都沒寫過的 4 點半。
const UNIT_ONLY = /^[\s\d點点時时分秒半元塊块個个年月日號号週周%:：.,/~-]*$/;
function mergeWords(base, a, b) {
  let out = '';
  for (const c of weave(pieces(base), pieces(a), pieces(b), (gap) => UNIT_ONLY.test(gap.join('')) && !gap.includes('\n'))) {
    if (c.plain) out += c.plain.join('');
    else if (equal(c.a, c.b)) out += c.a.join('');
    else return null;
  }
  return out;
}

// ---------- 標籤這類的清單 ----------
function mergeList(base, a, b) {
  const key = (v) => (v && typeof v === 'object' ? String(v.id ?? canonical(v)) : typeof v + v), was = new Set(base.map(key)), inA = new Set(a.map(key)), inB = new Set(b.map(key));
  const out = a.filter((v) => inB.has(key(v)) || !was.has(key(v)));
  for (const v of b) if (!inA.has(key(v)) && !was.has(key(v))) out.push(v);
  return out;
}

// ---------- 物件 ----------
const NEWEST = new Set(['updatedAt', 'version', 'lastOpenedAt']);              // 記錄用的欄位取比較新的，不算衝突
const later = (x, y) => (x == null ? y : y == null ? x : x >= y ? x : y);

function mergeObject(base, a, b, o, conflicts) {
  const out = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const inA = k in a, inB = k in b, inBase = k in base;
    if (NEWEST.has(k)) { out[k] = later(a[k], b[k]); continue; }
    if (k === 'deletedAt') { out[k] = keepAlive(base, a, b, o, conflicts); continue; }
    if (!inA && inBase && same(base[k], b[k])) continue;                       // a 拿掉的欄位，b 沒動過
    if (!inB && inBase && same(base[k], a[k])) continue;
    out[k] = !inA && !inBase ? b[k] : !inB && !inBase ? a[k] : mergeValue(base[k], a[k], b[k], { ...o, path: o.path ? `${o.path}.${k}` : k }, conflicts);
  }
  return out;
}

// 一邊刪掉、另一邊還在改：留著，並說明，由使用者決定要不要再刪一次。
function keepAlive(base, a, b, o, conflicts) {
  if (!a.deletedAt === !b.deletedAt) return later(a.deletedAt, b.deletedAt) ?? null;
  const [gone, live] = a.deletedAt ? [a, b] : [b, a];
  if (base.deletedAt) return live.deletedAt ?? null;                            // 原本就在垃圾桶，其中一邊把它救回來
  const touched = Object.keys(live).some((k) => k !== 'deletedAt' && k !== 'syncStatus' && !NEWEST.has(k) && !same(base[k], live[k]));
  if (!touched) return gone.deletedAt;
  conflicts.push({ path: o.path ? `${o.path}.deletedAt` : 'deletedAt', kind: 'delete-edit', base: null, a: a.deletedAt ?? null, b: b.deletedAt ?? null });
  return null;
}

// ---------- 區塊 ----------
function mergeBlocks(base, a, b, o, conflicts) {
  // 分欄裡面的區塊跟著分欄一起遞迴處理，這裡只看同一層
  const wrap = (list) => list.map((block) => ({ block, parent: '' })), B0 = wrap(base), A = wrap(a), B = wrap(b);
  const toA = pairBlocks(B0, A), toB = pairBlocks(B0, B), merged = new Map(), extra = new Map();
  const ctx = { ...o, taken: new Set(flatten([...base, ...a, ...b]).map((x) => x.block.id)) };
  base.forEach((x, i) => {
    const y = toA.has(i) ? a[toA.get(i)] : null, z = toB.has(i) ? b[toB.get(i)] : null;
    if (y && z) { const [one, copy] = mergeBlock(x, y, z, ctx, conflicts); merged.set(i, one); if (copy) extra.set(i, copy); return; }
    const left = y || z;
    if (!left || (!changedFields(x, left).length && !columnsChanged(x, left))) return; // 一邊刪、一邊沒動：刪掉
    merged.set(i, left);
    conflicts.push({ path: o.path, kind: 'delete-edit', base: x, a: y, b: z, ids: [left.id] });
  });
  const seen = { a: new Map([...toA].map(([i, j]) => [j, i])), b: new Map([...toB].map(([i, j]) => [j, i])) };
  return placeBlocks(base, a, b, seen, merged, extra);
}
const columnsChanged = (x, y) => x.type === 'columns' && !same(x.cols, y.cols);

// 兩邊都改了同一個區塊 → [合併後的區塊, 需要另外留一份的區塊?]
function mergeBlock(x, y, z, ctx, conflicts) {
  const list = [], one = mergeObject(x, y, z, { ...ctx, prefer: ctx.prefer === 'b' ? 'b' : 'a', path: ctx.path }, list);
  if (!list.length) return [one, null];
  const clash = list.some((c) => /(?:^|\.)content$/.test(c.path));
  if (!clash || ctx.prefer !== 'both' || !blockText(z).trim()) { conflicts.push(...list.map((c) => ({ ...c, ids: [one.id] }))); return [one, null]; }
  const mine = { ...one, content: y.content }, copy = { ...one, content: z.content, id: freshId(x.id ?? y.id, ctx.taken) };
  conflicts.push({ path: ctx.path, kind: 'edit-edit', base: x, a: y, b: z, ids: [mine.id, copy.id] });
  return [mine, copy];
}
// 純函式不能用亂數，從原本的 id 接尾碼，兩台裝置合出來的結果才會一樣。
function freshId(id, taken) {
  for (let n = 2; ; n++) { const next = `${id}-${n}`; if (!taken.has(next)) { taken.add(next); return next; } }
}

// 排順序：以有搬動的那一邊為準；兩邊新增的插在各自前一個鄰居後面。
function placeBlocks(base, a, b, seen, merged, extra) {
  const order = (side, list) => list.map((_, j) => seen[side].get(j)).filter((i) => i !== undefined && merged.has(i));
  const moves = (list) => list.length - longestRun(list).size, oa = order('a', a), ob = order('b', b), byB = moves(ob) > 0 && moves(oa) === 0;
  const lead = byB ? ob : oa, out = [], at = new Map();
  for (const i of [...lead, ...[...merged.keys()].filter((i) => !lead.includes(i))]) {
    // lead 裡沒有的是「對方刪掉但這邊有改」的區塊，放回原本的前一個鄰居後面
    if (lead.includes(i)) out.push(i);
    else { let k = i - 1; while (k >= 0 && !out.includes(k)) k--; out.splice(out.indexOf(k) + 1, 0, i); }
  }
  const items = out.flatMap((i) => (extra.has(i) ? [{ key: 'm' + i, v: merged.get(i) }, { key: 'x' + i, v: extra.get(i) }] : [{ key: 'm' + i, v: merged.get(i) }]));
  const insert = (side, list) => {
    let prev = null;
    list.forEach((block, j) => {
      const i = seen[side].get(j);
      if (i !== undefined) { if (merged.has(i)) prev = extra.has(i) ? 'x' + i : 'm' + i; return; }
      if (items.some((x) => x.v.id === block.id && block.id !== undefined && x.key[0] === 'n' && same(x.v, block))) return;
      let k = prev === null ? 0 : items.findIndex((x) => x.key === prev) + 1;
      while (items[k]?.key[0] === 'n' && items[k].side !== side) k++;                                // 兩邊插在同一處：本機的在前
      const key = `n${side}${j}`;
      items.splice(k, 0, { key, v: block, side });
      prev = key;
    });
  };
  insert('a', a);
  insert('b', b);
  return items.map((x) => x.v);
}
