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
/** 加作品時自動帶進來的資料：本來那一列有的就不動 */
const LEAVE = new Set(['title', 'cat', 'sub', 'topic', 'series', 'year', 'ord']);
/** 同一部作品有兩列（兩台裝置各記了一次）：y 留下，要補哪些欄位。自己選的（狀態、評分、日期…）後改的算數，寫的字、標籤、版本兩邊都留；
    待確認不會蓋掉選過的狀態，只要有一邊不公開就是不公開 */
export function blend(y, x) {
  const p = {}, late = (k) => (x.t[k] || 0) > (y.t[k] || 0), more = (k, all) => { if (all.length > y.v[k].length) p[k] = all; };
  for (const [k, val] of Object.entries(x.v)) {
    const old = y.v[k]; if (k === 'gone' || same(old, val)) continue;
    if (old == null) p[k] = val; else if (LEAVE.has(k)) continue;
    else if (k === 'hide') { if (val) p[k] = true; } else if (k === 'times') { if (val > old) p[k] = val; }
    else if (k === 'tags' || k === 'alt') more(k, [...new Set([...old, ...val])].slice(0, 16));
    else if (k === 'vers') more(k, [...old, ...val.filter((a) => !old.some((b) => (a.name || '') === (b.name || '') && a.cat === b.cat))].slice(0, 24));
    else if (k === 'note') { if (!old.includes(val)) p[k] = val.includes(old) ? val : [...old + '\n' + val].slice(0, 1000).join(''); }
    else if (k === 'state' ? val !== 'wait' && (old === 'wait' || late(k)) : late(k)) p[k] = val;
  }
  return p;
}
const workOf = (x) => x.key && x.key + '|' + (x.v.title || '');
/** 兩份坑單要合成一份（全新的裝置或還沒登入時先寫了一份，帳號裡本來就有一份）：把 from 的搬進 to。
    keyOf 說哪兩列是同一個（預設同一部作品），回空字串就是不比對、整批搬過去。
    回傳 { move:[要改 list 的], fill:[[列, 補的欄位]], drop:[多出來的], as:多出來的編號 → 留下的編號 } */
export function join(to, from, keyOf = workOf) {
  const have = new Map(to.filter(keyOf).map((x) => [keyOf(x), x])), move = [], fill = [], drop = [], as = new Map();
  for (const x of from) {
    const y = keyOf(x) && have.get(keyOf(x)); if (!y) { move.push(x); continue; }
    const p = blend(y, x); if (Object.keys(p).length) fill.push([y, p]); drop.push(x); as.set(x.id, y.id);
  }
  return { move, fill, drop, as };
}
const IDS = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g;
/** 這一列裡提到的編號換成新的（圖片補傳之後、同一筆合起來之後）。回傳要改的欄位 */
export function relink(row, as) {
  const p = {}; for (const [k, val] of Object.entries(row.v)) { if (val == null || typeof val !== 'object' && typeof val !== 'string') continue; const s = JSON.stringify(val), n = s.replace(IDS, (id) => as.get(id) || id); if (n !== s) p[k] = JSON.parse(n); }
  return p;
}
const OWN = new Set(['x.home', 'x.into', 'x.shut']);   // 跟著那一份走的記號，不搬
/** 多出來的那一份坑單自己的設定（說明、預算、匯率、自己加的欄位…）也不能跟著不見。留下的那一份已經給別人看的話，搬過來的欄位先不公開 */
export function joinList(to, from) {
  const p = {}, had = new Set((to.v.fields || []).map((f) => f.id)), more = (from.v.fields || []).filter((f) => !had.has(f.id)), shut = new Set(from.v.priv || []), open = (to.see && to.see !== 'me') || to.code;
  for (const [k, val] of Object.entries(from.v)) if (!OWN.has(k) && (k === 'note' || k === 'cover' || k.startsWith('x.')) && !same(to.v[k], val) && (to.v[k] == null || (from.t[k] || 0) > (to.t[k] || 0))) p[k] = val;
  if (more.length) { p.fields = [...(to.v.fields || []), ...more].slice(0, 30); const priv = more.map((f) => 'f.' + f.id).filter((k) => open || shut.has(k)); if (priv.length) p.priv = [...new Set([...(to.v.priv || []), ...priv])]; }
  return p;
}
