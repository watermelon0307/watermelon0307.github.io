// 好友頁上的一塊：這位好友願意給我看的主要名片。沒有、或沒對我開放，就整塊不出現。
//   cardPeek(stage, 好友編號, 他的頭像) → 節點（可以放在會重畫的地方）。名片沒有另外放頭像時用帳號的
import { h, icon, css } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { renderCard } from './render.mjs';
import { purposeName } from './fields.mjs';
await css(import.meta.url, './cards.css');

const got = new Map();
/** 半分鐘內同一個人只問一次 */
const brief = (id) => { const x = got.get(id); if (x && Date.now() - x.at < 30000) return x.p; const p = rpc('card_brief', { p_user: id }); got.set(id, { p, at: Date.now() }); p.catch(() => got.delete(id)); return p; };
/** 摘要 → 夠畫封面的一張卡 */
export const coverOf = (b) => ({ id: b.id, purpose: b.purpose, title: b.title, look: b.look || {}, data: [['name', b.name], ['roman', b.roman], ['avatar', b.avatar], ['line', b.line], ['tags', b.tags]].filter(([, v]) => v && (!Array.isArray(v) || v.length)).map(([k, v]) => ({ k, v })) });
export function cardPeek(stage, id, face) {
  const el = h('div.cv-brief', { key: 'card' + id, keep: true, hidden: true });
  brief(id).then((b) => {
    if (!b) return; const th = renderCard(coverOf(b), { size: 'thumb', width: 84, now: true, face });
    el.append(h('button', { 'aria-label': '看自我介紹卡', onclick: () => go(stage, 'card', { user: id }) }, h('span.cv-th', { keep: true }, th), h('span.x', h('small', b.title || purposeName(b)), h('b', { 'data-no-hans': '' }, b.line || b.intro || b.name), b.tags?.length > 0 && h('i', b.tags.slice(0, 3).map((t) => t.t).join('・'))), icon('chevron-right', 16))); el.hidden = false;
  }, () => {});
  return el;
}
