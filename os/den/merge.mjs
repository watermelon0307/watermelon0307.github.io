// 坑單的合併規則：純函式，沒有畫面也沒有網路（tools/den-test/merge.test.mjs 直接跑）。伺服器那一份在 20270409 的 __den_merge，兩邊要一致。
//
// 一列（一份坑單或一部作品）：{ id, list?, kind?, key?, kt?, v:{欄位:值}, t:{欄位:毫秒}, d:{欄位:1}, rev, born, see… }
//   t＝每一欄最後一次改的時間（伺服器時鐘）；d＝這台改了、還沒送到伺服器的欄位。
// 規則：
// · 兩台裝置改不同的欄位：都留下。改同一欄：後改的留下。
// · 沒有在等送出的欄位，一律照伺服器的（這台的時鐘就算快了，也不會賴著不更新）。
// · 刪除是 gone=true 這一欄；之後有更晚的修改＝不刪了。
const same = (a, b) => a === b || JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const blank = (x) => x == null || x === '' || (Array.isArray(x) && !x.length);

/** 改幾欄。沒有真的變的不算改。回傳新的一列（原本的不動）；都沒變就回傳原本那一列 */
export function edit(row, patch, now) {
  let out = null;
  for (const [k, raw] of Object.entries(patch)) {
    const val = blank(raw) ? null : raw, old = k === 'list' ? row.list : row.v[k];
    if (same(old, val)) continue;
    out ||= { ...row, v: { ...row.v }, t: { ...row.t }, d: { ...row.d } };
    if (k === 'list') out.list = val; else if (val == null) delete out.v[k]; else out.v[k] = val;
    out.t[k] = Math.max(now, (row.t[k] || 0) + 1); out.d[k] = 1;
  }
  return out || row;
}
/** 收下伺服器給的那一列。mine 可以是 null（這台還沒有） */
export function take(mine, remote) {
  const out = { ...mine, ...remote, v: {}, t: {}, d: {} }, keys = new Set([...Object.keys(remote.t || {}), ...Object.keys(mine?.d || {})]);
  delete out.dead; if (mine?.d?.list && mine.t.list > (remote.t?.list || 0)) out.list = mine.list;
  let keep = false;
  for (const k of keys) {
    const wait = mine?.d?.[k] && mine.t[k] > (remote.t?.[k] || 0), from = wait ? mine : remote;
    if (k !== 'list' && from.v[k] != null) out.v[k] = from.v[k];
    if (from.t[k]) out.t[k] = from.t[k];
    if (wait) { out.d[k] = 1; keep = true; }
  }
  // 名稱還在等送出：對照用的鍵也照這台的
  if (mine?.d?.title && out.d.title) { out.key = mine.key; out.kt = mine.kt; }
  if (!keep) delete out.no;
  return out;
}
/** 送出去的樣子：只有改過的欄位 */
export const pack = (row) => {
  const v = {}, t = {}; for (const k of Object.keys(row.d || {})) { t[k] = row.t[k]; if (k !== 'list' && row.v[k] != null) v[k] = row.v[k]; }
  return row.kind && !row.list ? { id: row.id, kind: row.kind, born: row.born, v, t } : { id: row.id, list: row.list, key: row.key || '', kt: row.kt || row.t.title || 0, born: row.born, v, t };
};
/** 送成功了：送出之後沒有再改的欄位就不用等了 */
export function settle(row, sent) {
  const d = {}; for (const k of Object.keys(row.d || {})) if (row.t[k] !== sent.t[k]) d[k] = 1;
  return { ...row, d };
}
export const waits = (row) => { for (const _ in row.d) return true; return false; };
/** 刪掉了嗎：刪除之後沒有更晚的修改 */
export const isGone = (row) => { if (row.v.gone !== true) return false; const at = row.t.gone || 0; for (const k in row.t) if (k !== 'gone' && row.t[k] > at) return false; return true; };
/** 全部欄位重新送（伺服器沒有這一列了） */
export const resend = (row) => ({ ...row, no: undefined, d: Object.fromEntries(Object.keys(row.t).map((k) => [k, 1])) });
/** 兩份「動漫作品坑單」要合成一份（沒登入時先寫了一份，帳號裡本來就有一份）：把 from 的搬進 to。
    同一部作品留舊的那一列、空的欄位用另一列補上。回傳 { move:[要改 list 的], fill:[[列, 補的欄位]], drop:[多出來的] } */
export function join(to, from) {
  const have = new Map(to.filter((x) => x.key).map((x) => [x.key + '|' + (x.v.title || ''), x])), move = [], fill = [], drop = [];
  for (const x of from) {
    const y = x.key && have.get(x.key + '|' + (x.v.title || '')); if (!y) { move.push(x); continue; }
    const p = {}; for (const [k, val] of Object.entries(x.v)) if (y.v[k] == null && k !== 'gone') p[k] = val;
    if (Object.keys(p).length) fill.push([y, p]); drop.push(x);
  }
  return { move, fill, drop };
}
