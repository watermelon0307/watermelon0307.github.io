// 坑單幾個畫面共用的小東西：一列作品、狀態的字、評分。
import { h, icon, svg } from '../social/kit.mjs';
import { stateName, stateTone, lineOf, kindOf } from './kinds.mjs';
import { face } from './covers.mjs';

export const stateChip = (it, kind) => h('span.dn-st', { class: stateTone(it.state) }, stateName(it.state, { kind, cat: it.cat }));
const STAR = 'M12 3.2l2.7 5.6 6.1.8-4.5 4.300 1.100 6.100L12 17l-5.400 3 1.100-6.100L3.200 9.600l6.100-.8z';
/** 評分：five＝五顆星（可半顆）、ten＝十分 */
export function rating(score, rate) {
  if (score == null || rate === 'off') return null;
  if (rate === 'ten') return h('span.dn-ten', h('b', String(score / 10)), ' 分');
  return h('span.dn-stars', { role: 'img', 'aria-label': score / 20 + ' 顆星' }, [0, 1, 2, 3, 4].map((i) => star(Math.max(0, Math.min(1, score / 20 - i)))));
}
export const star = (k, size = 13) => h('span.dn-star', { style: { '--k': k * 100 + '%', width: size + 'px', height: size + 'px' } }, svg('svg', { viewBox: '0 0 24 24', 'data-so': '' }, svg('path', { d: STAR })), h('i', svg('svg', { viewBox: '0 0 24 24', 'data-so': '' }, svg('path', { d: STAR }))));

/** 一部作品的一列：小封面、名稱、類型・題材、狀態 */
export function itemRow(it, list, o = {}) {
  const kind = list?.kind || 'anime', sub = o.where ? list?.title : lineOf(it) || extra(it, list) || kindOf(kind).name, pr = it.progress && ['doing', 'hold', 'again'].includes(it.state) ? it.progress : null;
  return h('button.dn-row', { key: it.id, onclick: o.onclick, oncontextmenu: o.hold ? (e) => { e.preventDefault(); o.hold(e); } : undefined, role: o.checked != null ? 'checkbox' : undefined, 'aria-checked': o.checked != null ? String(o.checked) : undefined },
    o.checked != null && h('span.so-check', icon('check')), h('span.dn-mini', face(it, { mini: true })),
    h('span.x', h('b', { 'data-no-hans': '' }, it.title), h('small', h('span.so-clip', sub), pr && h('em', pr.of && pr.unit !== '%' ? pr.n + '/' + pr.of : pr.n + (pr.unit || '')))),
    h('span.dn-end', stateChip(it, kind), o.also ? h('span.dn-also', '你也有') : list?.rate !== 'off' ? rating(it.score, list?.rate || 'five') : null));
}
/** 沒有分類的坑單（聖地、展會…）：副標用第一個填了的欄位 */
const extra = (it, list) => { for (const f of list?.fields || []) { const x = it.f[f.id]; if (x && ['text', 'choice', 'date'].includes(f.type)) return Array.isArray(x) ? x.join('、') : String(x); } return ''; };
