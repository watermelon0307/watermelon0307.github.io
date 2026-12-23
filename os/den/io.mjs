// 坑單的匯入、匯出，與把次元小窩舊的周邊收藏帶過來。
// 規則：匯入一定先預覽，按了才放進去；沒寫狀態的一律是「待確認」，不會替人決定看過了。圖片不放進檔案。
//   openPaste(stage, { list })  貼一串，一行一部（辨識組之後接手這個入口）    openImport(stage, { list })  挑檔案或從次元小窩帶過來
import { h, icon, btn, row, list as rowsBox, section, area, waiting, css } from '../social/kit.mjs';
import { pick, save, shrink } from '../social/media.mjs';
import { go } from '../social/go.mjs';
import { den } from './store.mjs';
import { CATS, KINDS, STATES, catName, kindOf, stateName, isState, isKind } from './kinds.mjs';
import { bare, find, norm, loadWorks, seriesName } from './works.mjs';
await css(import.meta.url, './den.css');

// ---------- 匯出 ----------
const COLS = [['title', '名稱'], ['cat', '分類'], ['sub', '類型'], ['topic', '題材'], ['series', '系列'], ['year', '年份'], ['state', '狀態'], ['score', '評分'], ['times', '次數'], ['n', '進度'], ['of', '全部'], ['unit', '單位'], ['since', '入坑日期'], ['last', '看完日期'], ['note', '短評'], ['tags', '標籤'], ['alt', '別名']];
const KEEP = ['title', 'alt', 'cat', 'sub', 'topic', 'series', 'year', 'state', 'vers', 'since', 'last', 'times', 'progress', 'score', 'note', 'tags', 'hide'];
export function toJSON(list, items) {
  const imgs = new Set(list.fields.filter((f) => f.type === 'image').map((f) => f.id));
  return JSON.stringify({ app: 'WARMTH', kind: 'den-list', v: 1, exported: new Date().toISOString(), list: { kind: list.kind, title: list.title, note: list.note, rate: list.rate, fields: list.fields },
    items: items.map((i) => { const o = {}; for (const k of KEEP) if (i[k] != null && !(Array.isArray(i[k]) && !i[k].length)) o[k] = i[k]; const f = Object.fromEntries(Object.entries(i.f).filter(([k]) => !imgs.has(k))); if (Object.keys(f).length) o.f = f; return o; }) }, null, 1);
}
/** 試算表會把 = + - @ 開頭的當公式跑，前面加一個 ' */
const cell = (x) => { let s = x == null ? '' : Array.isArray(x) ? x.join('、') : String(x); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s; };
export function toCSV(list, items) {
  const fields = list.fields.filter((f) => f.type !== 'image'), get = (i, k) => (k === 'series' ? seriesName(i.series) : k === 'cat' ? catName(i.cat) : k === 'state' ? stateName(i.state, { kind: list.kind }) : k === 'n' || k === 'of' || k === 'unit' ? i.progress?.[k] || '' : k === 'score' ? (i.score == null ? '' : list.rate === 'ten' ? i.score / 10 : i.score / 20) : i[k]);
  return '\ufeff' + [[...COLS.map((c) => c[1]), ...fields.map((f) => f.name)], ...items.map((i) => [...COLS.map((c) => get(i, c[0])), ...fields.map((f) => (f.type === 'check' ? (i.f[f.id] ? '是' : '') : i.f[f.id]))])].map((r) => r.map(cell).join(',')).join('\r\n');
}
export async function exportList(stage, list) {
  const to = await stage.choose({ title: '匯出', items: [{ id: 'json', title: 'JSON', sub: '可再匯入', icon: 'file-text' }, { id: 'csv', title: 'CSV', sub: '試算表用', icon: 'table' }] }); if (!to) return;
  const items = den.items(list.id), name = (list.title || '坑單').replace(/[\\/:*?"<>|]/g, '_') + (to === 'json' ? '.json' : '.csv');
  await save(to === 'json' ? toJSON(list, items) : toCSV(list, items), name, to === 'json' ? 'application/json' : 'text/csv');
}

// ---------- 讀進來 ----------
export function parseCSV(text) {
  const s = text.replace(/^\ufeff/, ''), head = s.slice(0, 2000).split('\n')[0], d = [',', '\t', ';'].sort((a, b) => head.split(b).length - head.split(a).length)[0], out = []; let r = [], c = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const x = s[i];
    if (q) { if (x === '"') { if (s[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; } else if (x === '"' && !c) q = true; else if (x === d) { r.push(c); c = ''; } else if (x === '\n') { r.push(c.replace(/\r$/, '')); out.push(r); r = []; c = ''; } else c += x;
  }
  if (c || r.length) { r.push(c.replace(/\r$/, '')); out.push(r); }
  return out.filter((x) => x.some((y) => y.trim())).map((x) => x.map((y) => y.trim().replace(/^'(?=[=+\-@])/, '')));
}
const NAMES = { title: ['名稱', '作品', '作品名稱', '標題', 'title', 'name'], cat: ['分類', 'category'], sub: ['類型', 'type'], topic: ['題材', 'genre'], series: ['系列', 'series'], year: ['年份', 'year'], state: ['狀態', 'status', 'state'], score: ['評分', '分數', 'score', 'rating'], times: ['次數', '觀看次數', 'times'], n: ['進度', '集數', 'episode', 'progress'], of: ['全部', '總集數'], unit: ['單位'], since: ['入坑日期', '開始日期', 'started'], last: ['看完日期', '完成日期', 'finished'], note: ['短評', '備註', '感想', 'comment', 'note', 'review'], tags: ['標籤', 'tags'], alt: ['別名', '原名'] };
const day = (s) => { const m = /^(\d{4})[-/.年](\d{1,2})(?:[-/.月](\d{1,2}))?/.exec(s || ''); return m ? m[1] + '-' + m[2].padStart(2, '0') + (m[3] ? '-' + m[3].padStart(2, '0') : '') : /^\d{4}$/.test(s || '') ? s : null; };
/** 狀態的字 → 代碼；認不得就是 null，會變成待確認 */
export function readState(s) {
  const t = String(s || '').trim().toLowerCase(); if (!t) return null; if (isState(t)) return t;
  for (const [k, n] of STATES) if (n === t) return k;
  for (const K of KINDS) for (const [k, n] of Object.entries(K.say)) if (n.toLowerCase() === t) return k;
  return { 看完: 'done', 看過: 'done', 已看: 'done', completed: 'done', finished: 'done', watching: 'doing', reading: 'doing', playing: 'doing', 在看: 'doing', '持續追蹤': 'doing', 'on-hold': 'hold', paused: 'hold', 擱置: 'hold', dropped: 'drop', 棄番: 'drop', 'plan to watch': 'want', planning: 'want', 待看: 'want', 重刷: 'again', rewatching: 'again', repeating: 'again' }[t] || null;
}
/** 檔案內容 → { rows, list, note }。看不懂就丟錯，說清楚是哪裡 */
export function readFileText(name, text) {
  if (/\.json$/i.test(name) || /^\s*[[{]/.test(text)) {
    let j; try { j = JSON.parse(text); } catch { throw Object.assign(new Error('這個 JSON 檔讀不出來，可能沒有下載完整。'), { code: 'LOCAL' }); }
    const items = Array.isArray(j) ? j : j.items; if (!Array.isArray(items)) throw Object.assign(new Error('這個檔案裡沒有作品清單。'), { code: 'LOCAL' });
    const ours = j.app === 'WARMTH' && j.kind === 'den-list', out = [];
    for (const i of items.slice(0, 5000)) {
      if (typeof i === 'string') { out.push({ title: i }); continue; } if (!i || typeof i !== 'object') continue;
      const title = i.title || i.name || i['名稱']; if (typeof title !== 'string' || !title.trim()) continue;
      if (!ours) { out.push({ title, state: readState(i.state || i.status), year: +i.year || null }); continue; }
      const o = {}; for (const k of KEEP) if (i[k] != null) o[k] = i[k]; for (const k of ['alt', 'tags', 'vers']) if (o[k] && !Array.isArray(o[k])) delete o[k]; if (o.vers) o.vers = o.vers.filter((v) => v && typeof v === 'object'); if (o.progress && typeof o.progress !== 'object') delete o.progress;
      o.state = readState(o.state); if (i.f && typeof i.f === 'object') o.f = Object.fromEntries(Object.entries(i.f).filter(([k]) => /^[a-z0-9]{1,16}$/.test(k))); out.push(o);
    }
    const l = ours && j.list && isKind(j.list.kind) ? { kind: j.list.kind, title: String(j.list.title || ''), note: String(j.list.note || ''), rate: ['five', 'ten', 'off'].includes(j.list.rate) ? j.list.rate : 'five', fields: (Array.isArray(j.list.fields) ? j.list.fields : []).filter((f) => f && /^[a-z0-9]{1,16}$/.test(f.id) && typeof f.name === 'string').slice(0, 30) } : null;
    return { rows: out, list: l };
  }
  const table = parseCSV(text), head = (table[0] || []).map((x) => x.toLowerCase()), at = {}; for (const [k, ns] of Object.entries(NAMES)) { const i = head.findIndex((x) => ns.includes(x)); if (i >= 0) at[k] = i; }
  if (at.title == null) return { rows: readLines(text), list: null };
  const scores = table.slice(1).map((r) => +r[at.score]).filter((x) => x > 0), top = Math.max(0, ...scores), k = top <= 5 ? 20 : top <= 10 ? 10 : 1;
  const get = (r, x) => (at[x] == null ? '' : r[at[x]] || '');
  return { list: null, rows: table.slice(1, 5001).filter((r) => get(r, 'title')).map((r) => { const n = parseInt(get(r, 'n'), 10), of = parseInt(get(r, 'of') || (/\/\s*(\d+)/.exec(get(r, 'n')) || [])[1], 10); return { title: get(r, 'title'), cat: CATS.find((c) => c[1] === get(r, 'cat') || c[0] === get(r, 'cat'))?.[0] || null, sub: get(r, 'sub'), topic: get(r, 'topic'), series: get(r, 'series'), year: parseInt(get(r, 'year'), 10) || null, state: readState(get(r, 'state')), score: +get(r, 'score') > 0 ? +get(r, 'score') * k : null, times: +get(r, 'times') || null, progress: n >= 0 ? { n, of: of || 0, unit: get(r, 'unit') || '集' } : null, since: day(get(r, 'since')), last: day(get(r, 'last')), note: get(r, 'note'), tags: get(r, 'tags').split(/[、,，]/).filter(Boolean), alt: get(r, 'alt').split(/[、,，]/).filter(Boolean) }; }) };
}
/** 一行一部：拿掉編號、書名號、項目符號；對得上對照表的補上分類 */
export const readLines = (text) => String(text).split(/\r?\n/).slice(0, 5000).map(bare).filter((t) => t && !/^[-=_*#~]+$/.test(t)).map((title) => ({ title: [...title].slice(0, 120).join('') }));
/** 補上對照表知道的分類、題材、年份（只補空的，名稱照使用者寫的） */
const enrich = (r) => { if (r.cat) return r; const w = find(r.title); return w?.exact ? { ...r, cat: w.work.cat, sub: r.sub || w.work.sub, topic: r.topic || w.work.topic, year: r.year || (w.season ? null : w.work.year) || null, series: r.series || w.work.series || null } : r; };

// ---------- 畫面 ----------
export function openPaste(stage, { list: id } = {}) {
  return stage.push((v) => {
    let text = ''; const K = kindOf(den.list(id)?.kind);
    v.title('貼上清單'); const ok = () => v.foot(btn('下一步', () => { const rows = readLines(text); if (rows.length) preview(stage, { rows, list: null }, { list: id, from: v }); }, { kind: 'main', disabled: !readLines(text).length }));
    v.draw(() => h('div.dn-bodyfld', { style: { marginTop: '4px' } }, area({ rows: 12, value: text, placeholder: '每行一' + K.unit, label: '清單', max: 60000, oninput: (t) => { text = t; ok(); } }))); ok();
    requestAnimationFrame(() => setTimeout(() => { const t = v.el.querySelector('textarea'); if (t) { t.__max = 460; t.focus({ preventScroll: true }); } }, 320));
  });
}
/** 預覽：會放進哪一份、幾部是新的、幾部已經有。按了才放 */
function preview(stage, data, { list: id, from } = {}) {
  return stage.push((v) => {
    let to = data.list ? '' : id || den.main()?.id || '', n = 60, busy = false; const rows = data.rows.map(enrich), off = new Set();
    const newKind = data.list?.kind || 'anime', target = () => (to ? den.list(to) : null), have = () => new Set(to ? den.items(to).map((i) => norm(i.title)) : []);
    v.title('匯入預覽');
    const known = rows.filter((r) => r.state).length;
    const foot = () => { const had = have(), k = rows.filter((r, i) => !off.has(i) && !had.has(norm(r.title))).length; v.foot(btn(busy ? '放進去…' : k ? '放進 ' + k + ' 筆' : '沒有新的', stage.run(async () => {
      if (busy) return; busy = true; foot();
      try {
        const l = target() || (await den.putList(data.list ? { ...data.list, title: data.list.title || kindOf(newKind).name } : { kind: 'anime', main: true, title: '我的二次元坑單' }));
        const take = rows.filter((_, i) => !off.has(i)), r = await den.importItems(l.id, take, { ask: false }); // 有寫狀態的照檔案（本人剛剛看過預覽），沒寫的是待確認
        const wait = r.added.filter((i) => i.state === 'wait').length; const at = stage.views.findLast((x) => x.isList === l.id && x !== v); if (at) { for (const x of stage.views.slice(stage.views.indexOf(at) + 1, -1)) stage.pop(x); v.close(); at.show(wait ? 'wait' : ''); } else { if (from) stage.pop(from); v.close(); }
        stage.toast('放進 ' + r.added.length + ' 筆' + (r.skipped ? '，' + r.skipped + ' 筆原本就有' : ''), { action: { label: '復原', run: stage.run(den.undoOf(r.added.map((x) => x.id))) } });
        if (!at) await go(stage, 'list', { id: l.id, state: wait ? 'wait' : '' });
      } finally { busy = false; if (v.alive) foot(); }
    }), { kind: 'main', disabled: !k || busy })); };
    v.draw(() => { const had = have(), l = target(), kind = l?.kind || newKind; return [
      rowsBox(row({ title: '放進', value: l ? l.title : (data.list?.title || '新的坑單'), onclick: async () => { const r = await stage.choose({ title: '放進哪一份', value: to || 'new', items: [{ id: 'new', title: '新的坑單' }, ...den.lists().map((x) => ({ id: x.id, title: x.title }))] }); if (r) { to = r === 'new' ? '' : r; v.redraw(); foot(); } } })),
      h('p.so-note.dn-wait', { key: 'w' }, known === rows.length ? '狀態照檔案裡寫的。' : known ? rows.length - known + ' 筆沒有狀態，會標成待確認。' : '全部標成待確認，由你逐一確認。'),
      h('div.dn-items', rows.slice(0, n).map((r, i) => { const old = had.has(norm(r.title)); return h('button.dn-row', { key: i, disabled: old, role: 'checkbox', 'aria-checked': String(!old && !off.has(i)), onclick: () => { off.has(i) ? off.delete(i) : off.add(i); v.redraw(); foot(); } }, h('span.so-check', icon('check')), h('span.x', h('b', { 'data-no-hans': '' }, r.title), h('small', [catName(r.cat), r.topic].filter(Boolean).join('・') || '未分類')), h('span.dn-end', h('span.dn-st', { class: old ? '' : r.state ? 'a' : 'w' }, old ? '已經有了' : stateName(r.state || 'wait', { kind, cat: r.cat })))); })),
      rows.length > n ? btn('顯示更多', () => { n += 200; v.redraw(); }, { kind: 'text', block: true }) : null]; });
    foot();
  });
}
export function openImport(stage, { list: id } = {}) {
  return stage.push((v) => {
    let old = null; v.title('匯入');
    const file = stage.run(async () => { const [f] = await pick({ accept: '.json,.csv,.txt,.tsv,application/json,text/csv,text/plain' }); if (!f) return; if (f.size > 8e6) throw Object.assign(new Error('檔案超過 8 MB，先分成幾份再匯入。'), { code: 'LOCAL' }); await loadWorks().catch(() => {}); const r = readFileText(f.name, await f.text()); if (!r.rows.length) throw Object.assign(new Error('這個檔案裡沒有作品。'), { code: 'LOCAL' }); preview(stage, r, { list: id, from: v }); });
    v.draw(() => [rowsBox(row({ icon: 'file-text', title: '選擇檔案', sub: 'JSON・CSV・文字', onclick: file }), row({ icon: 'clipboard-list', title: '貼上清單', sub: '每行一部', onclick: async () => openPaste(stage, { list: id || (await den.needMain()).id }) })),
      old?.length ? section('次元小窩', rowsBox(row({ icon: 'package', title: '帶入周邊收藏', sub: '複製，不刪原本的', value: old.length + ' 件', onclick: () => bring(stage, old, v) }))) : null]);
    oldGoods().then((x) => { old = x; if (v.alive) v.redraw(); });
  });
}

// ---------- 次元小窩舊的收藏（IndexedDB anima，只讀） ----------
async function anima() {
  const has = indexedDB.databases ? (await indexedDB.databases()).some((d) => d.name === 'anima') : true; if (!has) return null;
  return new Promise((ok) => { const r = indexedDB.open('anima'); r.onupgradeneeded = () => { r.transaction.abort(); }; r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); });
}
const ask = (db, s, k) => new Promise((ok) => { try { const q = db.transaction(s).objectStore(s).get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); } catch { ok(null); } });
export async function oldGoods() { try { const db = await anima(); if (!db) return []; let x = await ask(db, 'kv', 'items'); db.close(); if (typeof x === 'string') x = JSON.parse(x); const had = new Set(den.items(null).map((i) => i.x.src).filter(Boolean)); return (Array.isArray(x) ? x : []).filter((g) => g?.name && !had.has('anima:' + g.id)); } catch { return []; } }
async function bring(stage, old, v) {
  const s = stage.sheet({ title: '帶入中', body: () => waiting('0 / ' + old.length) }), K = kindOf('goods'), db = await anima(); let n = 0;
  try {
    const l = den.lists({ kind: 'goods' })[0] || await den.putList({ kind: 'goods', title: K.name, fields: K.fields }), ST = { 已收藏: 'done', 願望清單: 'want', 預購中: 'hold', 待到貨: 'doing', 已交換: 'out', 已轉讓: 'out' }, TY = { 吧唧: '徽章' };
    const add = [];
    for (const g of old) {
      let cover = null; const raw = g.imgs?.[0] && db ? await ask(db, 'img', g.imgs[0]) : null; if (raw) { try { cover = await den.saveImage((await shrink(raw, { side: 900, bytes: 260000 })).data); } catch { /* 這張圖帶不過來，其他照樣 */ } }
      add.push({ list: l.id, title: g.name, state: ST[g.status] || 'wait', series: g.series || g.work || '', topic: g.work || '', note: g.story || g.note || '', since: day(g.date), cover, tags: [g.chara, g.fav && '最愛'].filter(Boolean), 'x.src': 'anima:' + g.id, f: { type: TY[g.cat] || g.cat || null, num: g.qty > 1 ? g.qty : null, cost: g.price > 0 ? g.price : null } });
      s.body.textContent = ++n + ' / ' + old.length;
    }
    await den.put(add); s.close(); if (v.alive) v.close(); await go(stage, 'list', { id: l.id }); stage.toast('帶入 ' + add.length + ' 件');
  } catch (e) { s.close(); stage.fail(e); } finally { db?.close(); }
}
