// 由很多小塊組成的東西（分鏡的格子、劇情的段落、動畫的圖層、資料庫的欄位）怎麼比：拆開來，說得出是哪一塊改了什麼。
import { diffWords } from '../../text/diff.mjs';
import { store } from '../../core/store.mjs';
import { stageName } from '../story/stage.mjs';

const NONE = [], nameOf = (id) => store.peek(id)?.title || '', by = (who, text) => (text ? `${who ? `${nameOf(who) || who}：` : ''}${text}` : '');
const NODE = { start: '開頭', talk: '對話', pick: '選項', if: '條件', do: '改變數', go: '跳到', end: '結局', note: '便條' }, LAYER = { pic: '圖片', who: '角色', shape: '形狀', text: '文字', cels: '手繪' };
const node = (n) => { const d = n.data || {}; return [d.place, d.title, d.ask, ...(d.lines || NONE).map((l) => by(l.who, l.text)), ...(d.options || NONE).map((o) => `・${o.text}`), d.text].filter(Boolean).join('\n'); };
// 每一種東西拆成哪些小塊。art 是看得出改過、但寫不成字的部分
const PARTS = {
  shots: { shots: { name: '分鏡', unit: '格', items: (v) => v, title: (s, i) => `第 ${i + 1} 格`, text: (s) => [s.scene && `場景：${s.scene}`, [s.size, s.move, `${s.sec} 秒`, stageName(s.state)].filter(Boolean).join('、'), s.act, by(s.who, s.line), s.sound && `音效：${s.sound}`].filter(Boolean).join('\n'), art: (s) => [s.pic, s.ink, s.angle, s.trans] } },
  motion: { layers: { name: '圖層', unit: '個', items: (v) => v, title: (l) => l.name || LAYER[l.type], text: (l) => [LAYER[l.type], l.text, `${(l.keys || NONE).length} 個影格`, l.cels?.length && `${l.cels.length} 格手繪`, l.hide && '先藏起來'].filter(Boolean).join('、'), art: (l) => [l.keys, l.cels, l.pic, l.color, l.shape, l.w, l.h] } },
  story: { doc: { name: '劇情', unit: '段', items: (v) => v?.nodes, title: (n) => NODE[n.type] || '一段', text: node, art: (n) => ({ ...n.data }), rest: (v) => (v?.edges || NONE).map((e) => [e.from, e.to]), restSay: '接線改了' }, vars: { name: '變數', unit: '個', items: (v) => v, title: (v) => v.name || '變數', text: (v) => [v.name, v.value ?? v.start].filter((x) => x !== undefined && x !== '').join('：'), art: (v) => v } }
};
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** 這個欄位是一塊一塊的嗎？是的話 → 一列總結，後面跟著改過的那幾塊（最多 12 塊） */
export function partRows(kind, k, x, y) {
  const p = PARTS[kind]?.[k]; if (!p) return null; const a = p.items(x) || NONE, b = p.items(y) || NONE, was = new Map(a.map((v) => [v.id, v])), now = new Map(b.map((v) => [v.id, v]));
  const more = b.filter((v) => !was.has(v.id)), less = a.filter((v) => !now.has(v.id)), changed = b.map((v, i) => [v, i]).filter(([v]) => was.has(v.id) && (p.text(was.get(v.id)) !== p.text(v) || !same(p.art(was.get(v.id)), p.art(v)))), order = !more.length && !less.length && b.some((v, i) => a[i].id !== v.id) && k !== 'doc', wires = p.rest && !same(p.rest(x), p.rest(y));
  const say = [more.length && `加了 ${more.length} ${p.unit}`, changed.length && `改了 ${changed.length} ${p.unit}`, less.length && `拿掉 ${less.length} ${p.unit}`, order && '換了順序', wires && !more.length && !less.length && p.restSay].filter(Boolean).join('、'); if (!say) return NONE;
  const row = (v, i, before, after) => ({ k: `${k}:${v.id}`, label: p.title(v, i), part: true, ...(before === after ? { before: '', after: '畫面改了' } : { before: '', after: '', words: diffWords(before, after) }) });
  return [{ k, label: p.name, before: '', after: say, say }, ...[...changed.map(([v, i]) => row(v, i, p.text(was.get(v.id)), p.text(v))), ...more.map((v) => row(v, b.indexOf(v), '', p.text(v) || '空白的')), ...less.map((v) => row(v, a.indexOf(v), p.text(v) || '空白的', ''))].slice(0, 12)];
}

const SKIP = new Set(['id', 'color', 'icon', 'type', 'x', 'y', 'w', 'h', 'blobId']);
/** 藏在巢狀資料裡、人看得懂的字與數字 */
const textIn = (v, k) => (SKIP.has(k) || v === null || v === undefined || typeof v === 'boolean' ? '' : Array.isArray(v) ? v.map((x) => textIn(x)).filter(Boolean).join('\n') : typeof v === 'object' ? Object.entries(v).map(([n, x]) => textIn(x, n)).filter(Boolean).join('　') : String(v));
const cell = (f, v) => { const l = [].concat(v ?? NONE); return f.type === 'relation' ? l.map(nameOf).filter(Boolean).join('、') : f.options ? l.map((x) => f.options.find((o) => o.id === x)?.name || x).join('、') : f.type === 'image' || f.type === 'files' ? (l.length ? `${l.length} 個檔案` : '') : l.map((x) => (typeof x === 'object' ? textIn(x) : x)).join('、'); };
/** 資料庫的一筆：把欄位攤開，叫得出每一欄的名字 → { flat, names } */
export function spread(o) {
  if (o?.kind !== 'record') return { flat: o, names: {} }; const { props = {}, more = {}, links, ...flat } = o, names = { 'more:data': '內容', links: '關係', 'more:looks': '造型' };
  for (const f of store.peek(o.collectionId)?.fields || NONE) if (props[f.id] !== undefined) { flat['f:' + f.id] = cell(f, props[f.id]); names['f:' + f.id] = f.name; }
  for (const [k, v] of Object.entries(more)) flat['more:' + k] = k === 'data' ? textIn(v) : k === 'looks' ? (v || NONE).map((x) => x.name).filter(Boolean).join('、') : v;
  flat.links = (links || NONE).map((l) => `${nameOf(l.to)}${l.rel ? `（${l.rel}）` : ''}`).filter(Boolean).join('、'); return { flat, names };
}
/** 「當時的樣子」要列出來的：每一塊的名字和內容 */
export function inside(o) {
  if (o?.kind === 'record') { const { flat, names } = spread(o); return Object.keys(names).filter((k) => typeof flat[k] === 'string' && flat[k]).map((k) => [k, names[k], flat[k]]); }
  return Object.entries(PARTS[o?.kind] || {}).flatMap(([k, p]) => (p.items(o[k]) || NONE).slice(0, 60).map((v, i) => [`${k}:${v.id}`, p.title(v, i), p.text(v) || '空白的']));
}
