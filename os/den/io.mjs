// 坑單的匯入、匯出，與把次元小窩舊的周邊收藏帶過來。
// 匯入（openPaste、openImport）交給坑單整理員 recognise.mjs；這裡只剩匯出與次元小窩的周邊。圖片不放進檔案。
//   bring(stage, 舊周邊, 現在這一頁)  複製過來，不刪原本的
import { waiting, css } from '../social/kit.mjs';
import { save, shrink } from '../social/media.mjs';
import { go } from '../social/go.mjs';
import { den } from './store.mjs';
import { catName, kindOf, stateName } from './kinds.mjs';
import { seriesName } from './works.mjs';
import { csv, MORE } from './formats.mjs';
await css(import.meta.url, './den.css');

// ---------- 匯出 ----------
const COLS = [['title', '名稱'], ['cat', '分類'], ['sub', '類型'], ['topic', '題材'], ['series', '系列'], ['year', '年份'], ['state', '狀態'], ['score', '評分'], ['times', '次數'], ['n', '進度'], ['of', '全部'], ['unit', '單位'], ['since', '入坑日期'], ['last', '看完日期'], ['note', '短評'], ['tags', '標籤'], ['alt', '別名']];
const KEEP = ['title', 'alt', 'cat', 'sub', 'topic', 'series', 'year', 'state', 'vers', 'since', 'last', 'times', 'progress', 'score', 'note', 'tags', 'hide'];
export function toJSON(list, items) {
  const imgs = new Set(list.fields.filter((f) => f.type === 'image').map((f) => f.id));
  return JSON.stringify({ app: 'WARMTH', kind: 'den-list', v: 1, exported: new Date().toISOString(), list: { kind: list.kind, title: list.title, note: list.note, rate: list.rate, fields: list.fields },
    items: items.map((i) => { const o = {}; for (const k of KEEP) if (i[k] != null && !(Array.isArray(i[k]) && !i[k].length)) o[k] = i[k]; const f = Object.fromEntries(Object.entries(i.f).filter(([k]) => !imgs.has(k))); if (Object.keys(f).length) o.f = f;
      const x = {}; for (const k of MORE[list.kind] || []) { let q = i.x[k]; if (k === 'who' && q) q = den.item(q)?.title || (/^[0-9a-f-]{36}$/.test(q) ? null : q); if (k === 'mem' && Array.isArray(q)) q = q.map(({ i: _, ...m }) => m); if (q != null) x[k] = q; } if (Object.keys(x).length) o.x = x; return o; }) }, null, 1);
}
export function toCSV(list, items) {
  const fields = list.fields.filter((f) => f.type !== 'image'), get = (i, k) => (k === 'series' ? seriesName(i.series) : k === 'cat' ? catName(i.cat) : k === 'state' ? stateName(i.state, { kind: list.kind }) : k === 'n' || k === 'of' || k === 'unit' ? i.progress?.[k] || '' : k === 'score' ? (i.score == null ? '' : list.rate === 'ten' ? i.score / 10 : i.score / 20) : i[k]);
  return csv([[...COLS.map((c) => c[1]), ...fields.map((f) => f.name)], ...items.map((i) => [...COLS.map((c) => get(i, c[0])), ...fields.map((f) => (f.type === 'check' ? (i.f[f.id] ? '是' : '') : i.f[f.id]))])]);
}
export async function exportList(stage, list) {
  const to = await stage.choose({ title: '匯出', items: [{ id: 'json', title: 'JSON', sub: '可再匯入', icon: 'file-text' }, { id: 'csv', title: 'CSV', sub: '試算表用', icon: 'table' }] }); if (!to) return;
  if (to === 'csv' && list.kind === 'goods') return (await import('./goods-cost.mjs')).saveLedger('', true);   // 周邊有幣別、運費、退款，用記帳的欄位
  const items = den.items(list.id), name = (list.title || '坑單').replace(/[\\/:*?"<>|]/g, '_') + (to === 'json' ? '.json' : '.csv');
  await save(to === 'json' ? toJSON(list, items) : toCSV(list, items), name, to === 'json' ? 'application/json' : 'text/csv');
}

// ---------- 匯入 ----------
// 貼上、截圖、檔案都走坑單整理員（recognise.mjs、formats.mjs）：先列成待確認，本人按了才放進去。
const day = (s) => { const m = /^(\d{4})[-/.年](\d{1,2})(?:[-/.月](\d{1,2}))?/.exec(s || ''); return m ? m[1] + '-' + m[2].padStart(2, '0') + (m[3] ? '-' + m[3].padStart(2, '0') : '') : /^\d{4}$/.test(s || '') ? s : null; };
export const openPaste = (stage, { list: id } = {}) => go(stage, 'recognise', { list: id });
export const openImport = openPaste;

// ---------- 次元小窩舊的收藏（IndexedDB anima，只讀） ----------
async function anima() {
  const has = indexedDB.databases ? (await indexedDB.databases()).some((d) => d.name === 'anima') : true; if (!has) return null;
  return new Promise((ok) => { const r = indexedDB.open('anima'); r.onupgradeneeded = () => { r.transaction.abort(); }; r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); });
}
const ask = (db, s, k) => new Promise((ok) => { try { const q = db.transaction(s).objectStore(s).get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); } catch { ok(null); } });
export async function oldGoods() { try { const db = await anima(); if (!db) return []; let x = await ask(db, 'kv', 'items'); db.close(); if (typeof x === 'string') x = JSON.parse(x); const had = new Set(den.items(null).map((i) => i.x.src).filter(Boolean)); return (Array.isArray(x) ? x : []).filter((g) => g?.name && !had.has('anima:' + g.id)); } catch { return []; } }
export async function bring(stage, old, v) {
  const s = stage.sheet({ title: '帶入中', body: () => waiting('0 / ' + old.length) }), K = kindOf('goods'), db = await anima(); let n = 0;
  try {
    const l = den.lists({ kind: 'goods' })[0] || await den.putList({ kind: 'goods', title: K.name, fields: K.fields }), ST = { 已收藏: 'done', 願望清單: 'want', 預購中: 'hold', 待到貨: 'doing', 已交換: 'out', 已轉讓: 'out' }, TY = { 吧唧: '徽章' };
    const add = [];
    for (const g of old) {
      let cover = null; const raw = g.imgs?.[0] && db ? await ask(db, 'img', g.imgs[0]) : null; if (raw) { try { cover = await den.saveImage((await shrink(raw, { side: 900, bytes: 260000 })).data); } catch { /* 這張圖帶不過來，其他照樣 */ } }
      add.push({ list: l.id, title: g.name, state: ST[g.status] || 'wait', series: g.series || g.work || '', topic: g.work || '', note: g.story || g.note || '', since: day(g.date), cover, tags: [g.chara, g.fav && '最愛'].filter(Boolean), 'x.src': 'anima:' + g.id, f: { type: TY[g.cat] || g.cat || null, num: g.qty > 1 ? g.qty : null, cost: g.price > 0 ? g.price : null } });
      s.body.textContent = ++n + ' / ' + old.length;
    }
    await den.put(add); s.close(); if (v.alive) v.close(); if (!stage.views.some((x) => x.isRoom === 'goods')) await go(stage, 'goods'); stage.toast('帶入 ' + add.length + ' 件');
  } catch (e) { s.close(); stage.fail(e); } finally { db?.close(); }
}
