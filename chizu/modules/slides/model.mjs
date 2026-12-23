// 一份簡報的內容：有哪些版型、每種版型看哪些欄位、換版型時內容怎麼搬過去。純函式，不碰畫面。
//   投影片 { id, lay, title, sub, by, items:[{ id, t, lv?, c?, w?, d? }], heads:[左, 右], pics:[{ id, src, fit?, fx?, fy?, cap? }],
//            table:{ rows, head }, chart:{ type, unit }, els:[自由排列的物件], notes, sec（從這張開始的分節）, skip, side, trans, build, sec秒 }
//   items 的 t 是重點，lv 是第幾層；時間軸、流程、大數字、引言改看 w（時間）、t、d（說明）；兩欄與比較用 c 分左右。
import { shortId } from '../../core/id.mjs';
import { plain } from './measure.mjs';

export const RATIOS = [{ v: '16:9', label: '16:9', sub: '投影機、螢幕', w: 1280, h: 720, k: 1 }, { v: '4:3', label: '4:3', sub: '舊投影機', w: 960, h: 720, k: 0.92 }, { v: '9:16', label: '9:16', sub: '手機直式', w: 720, h: 1280, k: 1 }, { v: 'a4', label: 'A4 橫', sub: '印出來', w: 1122, h: 794, k: 0.88 }, { v: 'a4p', label: 'A4 直', sub: '講義、報告', w: 794, h: 1122, k: 0.82 }];
export const ratioOf = (v) => RATIOS.find((r) => r.v === v) || RATIOS[0];

// uses：這個版型會顯示的欄位　max：最多顯示幾項
export const LAYOUTS = [
  { id: 'cover', name: '封面', icon: 'panel-left', uses: ['title', 'sub', 'by', 'pics'], pics: 1 },
  { id: 'section', name: '章節', icon: 'bookmark', uses: ['title', 'sub'] },
  { id: 'bullets', name: '標題＋重點', icon: 'list', uses: ['title', 'items'] },
  { id: 'two', name: '兩欄', icon: 'columns-2', uses: ['title', 'heads', 'items'] },
  { id: 'image', name: '圖＋文', icon: 'layout-panel-left', uses: ['title', 'items', 'pics'], pics: 1 },
  { id: 'photo', name: '滿版圖', icon: 'image', uses: ['title', 'sub', 'pics'], pics: 1 },
  { id: 'gallery', name: '多張圖', icon: 'images', uses: ['title', 'pics'], pics: 6 },
  { id: 'quote', name: '引言', icon: 'quote', uses: ['title', 'items'], max: 1, rich: true },
  { id: 'big', name: '大數字', icon: 'hash', uses: ['title', 'items'], max: 3, rich: true },
  { id: 'compare', name: '比較', icon: 'scale', uses: ['title', 'heads', 'items'] },
  { id: 'timeline', name: '時間軸', icon: 'milestone', uses: ['title', 'items'], max: 8, rich: true },
  { id: 'steps', name: '流程', icon: 'workflow', uses: ['title', 'items'], max: 8, rich: true },
  { id: 'table', name: '表格', icon: 'table', uses: ['title', 'table'] },
  { id: 'chart', name: '圖表', icon: 'chart-column', uses: ['title', 'table', 'sub'] },
  { id: 'thanks', name: '感謝頁', icon: 'heart-handshake', uses: ['title', 'sub', 'items', 'pics'], pics: 1 },
  { id: 'free', name: '自由排列', icon: 'move', uses: [] }
];
export const layoutOf = (id) => LAYOUTS.find((l) => l.id === id) || LAYOUTS[2];
export const CHARTS = [{ v: 'bar', label: '長條', icon: 'chart-column' }, { v: 'hbar', label: '橫條', icon: 'chart-bar' }, { v: 'stacked', label: '堆疊', icon: 'chart-column-stacked' }, { v: 'line', label: '折線', icon: 'chart-line' }, { v: 'area', label: '面積', icon: 'chart-area' }, { v: 'donut', label: '圓環', icon: 'chart-pie' }, { v: 'radar', label: '雷達', icon: 'radar' }];

const sid = () => 's_' + shortId(8), iid = () => 'i_' + shortId(6);
export const item = (t = '', more = {}) => ({ id: iid(), t, ...more });
export const pic = (src, more = {}) => ({ id: 'p_' + shortId(6), src, ...more });
export const elId = () => 'e_' + shortId(6);

/** 開一張新的投影片。給的 items 可以是字串 */
export function newSlide(lay = 'bullets', data = {}) {
  const s = { id: sid(), lay, ...data };
  if (data.items) s.items = data.items.map((x) => (typeof x === 'string' ? item(x) : { id: iid(), t: '', ...x }));
  if (data.pics) s.pics = data.pics.map((x) => (typeof x === 'string' ? pic(x) : { id: 'p_' + shortId(6), ...x }));
  return s;
}
const EMPTY = Object.freeze([]);
/** 補齊欄位，後面的程式就不用一直檢查有沒有 */
export function norm(s) {
  return { title: '', sub: '', by: '', notes: '', ...s, lay: LAYOUTS.some((l) => l.id === s.lay) ? s.lay : 'bullets', items: Array.isArray(s.items) ? s.items : EMPTY, heads: s.heads || ['', ''], pics: Array.isArray(s.pics) ? s.pics : EMPTY, els: Array.isArray(s.els) ? s.els : EMPTY, table: s.table?.rows ? s.table : null, chart: s.chart || null };
}
/** 空的欄位不存，檔案才不會越來越胖 */
export function slim(s) { const o = {}; for (const [k, v] of Object.entries(s)) { if (v === '' || v == null || v === false || (Array.isArray(v) && (!v.length || (k === 'heads' && !v.some(Boolean))))) continue; o[k] = v; } o.lay ||= 'bullets'; return o; }
export const copySlide = (s) => ({ ...structuredClone(s), id: sid() });

// ── 讀內容 ──
/** 一張投影片裡所有看得到的字（搜尋、給芝芝看、算字數） */
export function wordsOf(s0, { notes = false } = {}) {
  const s = norm(s0), out = [s.title, s.sub, ...(s.heads || []), ...s.items.map((x) => [x.w, x.t, x.d].filter(Boolean).join('　')), ...(s.table?.rows || []).map((r) => r.join('　')), ...s.pics.map((p) => p.cap), ...s.els.flatMap((e) => [e.t, ...(e.items || []).map((x) => x.t), ...(e.table?.rows || []).map((r) => r.join('　'))]), s.by];
  if (notes) out.push(s.notes); return out.filter((x) => typeof x === 'string' && x.trim()).map(plain).join('\n');
}
export const nameOf = (s, i = 0) => plain(s.title || '').split('\n')[0].trim() || wordsOf(s).split('\n')[0]?.slice(0, 30) || `第 ${i + 1} 張`;
export const deckText = (o) => [o.title, ...(o.slides || []).map((s) => wordsOf(s, { notes: true }))].filter(Boolean).join('\n');
export const isBlank = (s0) => { const s = norm(s0); return !wordsOf(s) && !s.pics.length && !s.els.length && !s.table; };
/** 分節：[{ name, from, to }]。第一張沒有標分節時，前面那段沒有名字 */
export function sectionsOf(slides) {
  const out = [];
  slides.forEach((s, i) => { const name = s.sec || (s.lay === 'section' ? plain(s.title || '') || '未命名的章節' : ''); if (name || !out.length) out.push({ name, from: i, to: i, id: s.id, own: !!s.sec }); else out[out.length - 1].to = i; });
  return out;
}
/** 把一張搬到第 to 個位置（to 是拿掉它之後的位置）。節名跟著節走，不跟著那張跑；放在兩節交界時，into 說是哪一節（那節第一張的 id） */
export function moveSlide(slides, sid, to, into) {
  const from = slides.findIndex((s) => s.id === sid); if (from < 0) return slides;
  const names = []; let cur = ''; slides.forEach((s, i) => { if (s.sec) cur = s.sec + '\u0000' + i; names[i] = cur; });
  const rows = slides.map((s, i) => ({ s, sec: names[i] })), [mv] = rows.splice(from, 1); mv.sec = rows[Math.max(0, to - 1)]?.sec ?? ''; if (to <= 0) mv.sec = rows[0]?.sec && from !== 0 ? '' : mv.sec; const k = into ? slides.findIndex((s) => s.id === into) : -1; if (k >= 0) mv.sec = names[k]; rows.splice(Math.max(0, to), 0, mv);
  let last = ''; return rows.map(({ s, sec }) => { const start = sec && sec !== last; last = sec; const name = start ? sec.split('\u0000')[0] : ''; if ((s.sec || '') === name) return s; const n = { ...s }; if (name) n.sec = name; else delete n.sec; return n; });
}

// ── 換版型 ──
/** 相鄰的重點收成一組：第 0 層帶著下面的子項 */
export function groups(items) { const out = []; for (const x of items) { if ((x.lv || 0) === 0 || !out.length) out.push({ head: x, kids: [] }); else out[out.length - 1].kids.push(x); } return out; }
const WHEN = /^((?:西元|民國|公元)?\s*(?:\d{2,4}\s*[年./-]\s*)?(?:\d{1,2}\s*[月/.-]\s*)?(?:\d{1,2}\s*[日號]?)?(?:\s*[-–~～至到]\s*\d{1,4}\s*[年月日號]?)?|第\s*[\d一二三四五六七八九十]+\s*[週天日月年季章步階期](?:段)?|Q[1-4]|[上下]半年|[一二三四五六七八九十]+月|週[一二三四五六日]|今天|明天|下週|這週|本週|本月|下個月|現在|以前|之後|\d{1,2}[:：]\d{2}(?:\s*[-–~～至到]\s*\d{1,2}[:：]\d{2})?)\s*[：:、,，　\s]\s*(.+)$/su;
const NUM = /(?:NT\$|US\$|[$¥€£])?\s*[+\-−]?\d[\d,]*(?:\.\d+)?\s*(?:%|％|倍|萬|億|兆|元|塊|人|位|天|年|個月|週|小時|分鐘|秒|次|個|件|張|頁|集|場|公斤|公里|公尺|公分|度|分|k|K|M|B|x|×|\+)*/;
export function splitWhen(t) {
  const m = WHEN.exec(plain(t)), w = m?.[1].trim(); if (!w) return null;
  if (/^\d+$/.test(w) && !(w.length === 4 && +w > 1000 && +w < 2200)) return null;      // 「3 個重點」的 3 不是時間，「2024 創立」的 2024 才是
  return { w, t: m[2].trim() };
}
export function splitNumber(t) {
  const s = plain(t), m = NUM.exec(s); if (!m || !m[0].trim() || m[0].trim().length > 12) return null;
  const rest = (s.slice(0, m.index) + s.slice(m.index + m[0].length)).replace(/^[\s：:，,、的是為有]+|[\s：:，,、]+$/g, '').replace(/[：:]\s*$/, '').trim(); return { t: m[0].trim().replace(/\s+/g, ' '), d: rest };
}
export const splitPair = (t) => { const m = /^(.{1,24}?)\s*[：:\t]\s*(.+)$/s.exec(plain(t)) || /^(.{1,16}?)\s+[-–—]{1,2}\s+(.+)$/s.exec(plain(t)); return m ? [m[1].trim(), m[2].trim()] : null; };
const toNumber = (v) => { const m = /-?[\d,]+(?:\.\d+)?/.exec(String(v ?? '')); return m ? +m[0].replace(/,/g, '') : null; };
export const hasNumbers = (rows) => (rows || []).slice(1).some((r) => r.slice(1).some((v) => toNumber(v) !== null));

// 先攤成最一般的樣子：標題＋一串分層的重點。圖、表格、多加的物件原樣帶著
function flatten(s) {
  const out = { ...s }, kid = (t) => item(t, { lv: 1 });
  if (s.lay === 'two' || s.lay === 'compare') {
    const side = (c) => s.items.filter((x) => (x.c || 0) === c), named = s.heads.some((h) => h?.trim());
    out.items = [0, 1].flatMap((c) => { const list = side(c).map(({ c: _, ...x }) => (named ? { ...x, lv: Math.min(2, (x.lv || 0) + 1) } : x)); return named && (s.heads[c]?.trim() || list.length) ? [item(s.heads[c] || ''), ...list] : list; }); out.heads = ['', ''];
  } else if (layoutOf(s.lay).rich) {
    out.items = s.items.flatMap((x) => {
      if (s.lay === 'big') return [{ id: x.id, t: [x.t, x.d].filter(Boolean).join('　') }];
      if (s.lay === 'quote') return [{ id: x.id, t: x.t }, ...(x.d ? [kid('—— ' + x.d)] : [])];
      return [{ id: x.id, t: [x.w, x.t].filter(Boolean).join('　') }, ...String(x.d || '').split('\n').filter((l) => l.trim()).map(kid)];
    });
  }
  return out;
}
const fromTable = (t) => t.rows.slice(t.head === false ? 0 : 1).filter((r) => r.some((v) => String(v).trim())).map((r) => item([r[0], r.slice(1).filter(Boolean).join('、')].filter(Boolean).join('：')));
function tableFrom(items) {
  const g = groups(items), pairs = g.map((x) => (x.kids.length ? [x.head.t, x.kids.map((k) => k.t).join('、')] : splitPair(x.head.t) || [x.head.t, '']));
  return { rows: [['項目', '說明'], ...(pairs.length ? pairs : [['', ''], ['', '']])], head: true };
}
function chartRows(items) {
  const pts = groups(items).map((g) => { const p = splitPair(g.head.t) || (() => { const n = splitNumber(g.head.t); return n ? [n.d || g.head.t, n.t] : [g.head.t, '']; })(); const v = toNumber(p[1]); return [p[0], v === null ? '' : String(v)]; });
  return { rows: [['', '數值'], ...(pts.length ? pts : [['', ''], ['', ''], ['', '']])], head: true };
}
/** 換版型：先攤平，再照新版型需要的樣子放回去。放不進新版型的內容都還留著（unseen 會列出來），不會不見 */
export function adapt(s0, to, { freeToPlain } = {}) {
  const from = norm(s0); if (from.lay === to) return s0;
  const s = flatten(from.lay === 'free' && freeToPlain ? norm(freeToPlain(from)) : from), out = { ...s, lay: to }, meta = layoutOf(to), g = groups(s.items);
  const wantsText = meta.uses.includes('items') || ['cover', 'section', 'photo'].includes(to), wantsTable = meta.uses.includes('table');
  if (wantsText && s.table && !s.items.length && ['table', 'chart'].includes(from.lay)) { out.items = s.items = fromTable(s.table); out.table = null; out.chart = null; g.push(...groups(s.items)); }
  if (to === 'two' || to === 'compare') {
    if (g.length === 2 && g.every((x) => x.kids.length)) { out.heads = g.map((x) => x.head.t); out.items = g.flatMap((x, c) => x.kids.map((k) => ({ ...k, lv: Math.max(0, (k.lv || 0) - 1), c }))); }
    else { const half = Math.ceil(g.length / 2); out.heads = ['', '']; out.items = g.flatMap((x, i) => [x.head, ...x.kids].map((k) => ({ ...k, c: i < half ? 0 : 1 }))); }
  } else if (to === 'quote') {
    if (!g.length && s.title) { out.items = [item(s.title)]; out.title = ''; }
    else if (g.length) { const m = /^[「『“"]?(.+?)[」』”"]?\s*(?:——|—|--|－)\s*(.{1,30})$/s.exec(g[0].head.t), by = g[0].kids[0]?.t.replace(/^[—–\-－\s]+/, ''); out.items = [{ id: g[0].head.id, t: m ? m[1] : g[0].head.t, d: m ? m[2] : by || '' }, ...g[0].kids.slice(1), ...g.slice(1).flatMap((x) => [x.head, ...x.kids])]; }
  } else if (to === 'big') {
    out.items = g.map((x) => { const n = splitNumber(x.head.t), more = x.kids.map((k) => k.t).join('，'); return n ? { id: x.head.id, t: n.t, d: [n.d, more].filter(Boolean).join('，') } : { id: x.head.id, t: x.head.t, d: more }; });
  } else if (to === 'timeline') {
    out.items = g.map((x) => { const w = splitWhen(x.head.t), p = w || (() => { const y = splitPair(x.head.t); return y && y[0].length <= 10 ? { w: y[0], t: y[1] } : null; })(); return { id: x.head.id, w: p?.w || '', t: p ? p.t : x.head.t, d: x.kids.map((k) => k.t).join('\n') }; });
  } else if (to === 'steps') {
    out.items = g.map((x) => { const p = !x.kids.length && splitPair(x.head.t); return p ? { id: x.head.id, t: p[0], d: p[1] } : { id: x.head.id, t: x.head.t, d: x.kids.map((k) => k.t).join('\n') }; });
  } else if (wantsTable && !s.table) {
    out.table = to === 'chart' ? chartRows(s.items) : tableFrom(s.items); out.items = [];
  } else if (['cover', 'section', 'photo'].includes(to) && !s.sub && s.items.length) { out.sub = s.items[0].t; out.items = s.items.slice(1); }
  if (to === 'chart' && !out.chart) out.chart = { type: 'bar' };
  if (to === 'free') return s0;                                                       // 需要知道每樣東西在哪裡，由 scene.mjs 的 toFree 處理
  if (from.lay === 'free') out.els = [];
  return slim(out);
}

/** 這個版型沒有地方放、所以現在看不到的內容 */
export function unseen(s0) {
  const s = norm(s0), m = layoutOf(s.lay), out = []; if (s.lay === 'free') return out;
  const has = (f) => m.uses.includes(f), shown = has('items') ? s.items.slice(0, m.max || 99) : [];
  if (!has('sub') && s.sub) out.push(`副標「${short(s.sub)}」`);
  const left = s.items.filter((x) => !shown.includes(x) && (x.t || x.d)); if (left.length) out.push(left.length === 1 ? `重點「${short(left[0].t)}」` : `${left.length} 個重點`);
  if (!has('table') && s.table) out.push('表格'); const pics = s.pics.filter((p) => p.src).slice(m.pics || 0).length; if (pics) out.push(`${pics} 張圖`);
  return out;
}
const short = (t) => { const a = [...plain(t).replace(/\n/g, ' ')]; return a.length > 10 ? a.slice(0, 10).join('') + '…' : a.join(''); };

// ── 改內容 ──
/** 照路徑改一個欄位：title sub by notes head:0 item:<id>:t cap:<圖 id> el:<id>:t cell:列:欄 */
export function setPath(s0, path, value) {
  const s = norm(s0), [a, b, c] = path.split(':');
  if (a === 'head') return slim({ ...s, heads: [0, 1].map((i) => (i === +b ? value : s.heads[i] || '')) });
  if (a === 'item') return slim({ ...s, items: s.items.some((x) => x.id === b) ? s.items.map((x) => (x.id === b ? { ...x, [c]: value } : x)) : [...s.items, { id: b, t: '', [c]: value }] });
  if (a === 'cap') return slim({ ...s, pics: s.pics.map((p) => (p.id === b ? { ...p, cap: value } : p)) });
  if (a === 'el') return slim({ ...s, els: s.els.map((e) => (e.id === b ? { ...e, [c]: value } : e)) });
  if (a === 'cell') return slim({ ...s, table: { ...s.table, rows: s.table.rows.map((r, i) => (i === +b ? r.map((v, j) => (j === +c ? value : v)) : r)) } });
  return slim({ ...s, [a]: value });
}
export function getPath(s0, path) {
  const s = norm(s0), [a, b, c] = path.split(':');
  if (a === 'head') return s.heads[+b] || ''; if (a === 'item') return s.items.find((x) => x.id === b)?.[c] || ''; if (a === 'cap') return s.pics.find((p) => p.id === b)?.cap || '';
  if (a === 'el') return s.els.find((e) => e.id === b)?.[c] || ''; if (a === 'cell') return String(s.table?.rows[+b]?.[+c] ?? ''); return s[a] || '';
}
/** 重點清單 ↔ 編輯器的區塊。只留文字，貼進來的圖片會收在 pics 交給呼叫的人 */
export const itemsToBlocks = (items) => (items.length ? items : [{ id: 'i_first', t: '' }]).map((x) => ({ id: x.id, type: x.n ? 'numbered' : 'bullet', content: x.t || '', indent: x.lv || 0 }));
export function blocksToItems(blocks, textOf = (b) => b.content || '') { return blocks.filter((b) => b.type !== 'divider' && b.type !== 'image').flatMap((b) => { const t = String(typeof b.content === 'string' ? b.content : textOf(b) || ''); return [{ id: b.id, t, ...(b.indent ? { lv: Math.min(2, b.indent) } : {}), ...(b.type === 'numbered' ? { n: 1 } : {}) }]; }); }
export const hasText = (items) => items.some((x) => (x.t || '').trim());

/** 清單的縮圖資訊與摘要，存檔時算好 */
export const metaOf = (slides) => ({ count: slides.length, excerpt: slides.slice(0, 12).map((s, i) => nameOf(s, i)).join('・').slice(0, 160) });
export const toNum = toNumber;
