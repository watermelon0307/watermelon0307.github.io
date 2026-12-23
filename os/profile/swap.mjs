// 挑我的一張名片：遞出去、回一張、傳到聊天室都從這裡走。真正能不能給，由伺服器決定。
//
//   pickMine(stage, { title, note })  → { card, note } 或 null；一張都沒有會帶去做第一張
//   offer(stage, { id, name })        遞一張給好友，等他回一張，兩張才互相收下
//   answer(stage, { id, card })       選一張回給他
//   shareMine(stage)                  挑一張傳給朋友
import { h, icon, btn, row, list, empty, waiting, input, field, css, nameOf } from '../social/kit.mjs';
import { rpc, cache, fresh } from '../social/net.mjs';
import { shareCard } from '../social/share.mjs';
import { go } from '../social/go.mjs';
import { renderCard, hold } from './render.mjs';
import { SEE, purposeName } from './fields.mjs';
await css(import.meta.url, './cards.css');

/** 我的名片清單：先給這台裝置上次的，再更新 */
export const myCards = (paint) => fresh(cache('cards', 1500000), () => rpc('cards'), paint || (() => {}));
/** 清單裡的名片只帶主人的編號：配上手邊那個人的資料，沒有另外放頭像的卡才畫得出他的頭像 */
export const withOwner = (card, who) => (card && who && card.owner?.id === who.id ? { ...card, owner: { ...card.owner, ...who } } : card);
/** 縮圖：同一張卡的節點重複用，內容變了才重畫 */
export function thumbs(width) {
  const got = new Map();
  return (card, sel = 'span.cv-th', key = card.id) => {
    let x = got.get(key); if (!x) { x = { el: renderCard(card, { size: 'thumb', width, now: true }), at: '' }; got.set(key, x); x.at = JSON.stringify([card.rev, card.at, card.look, card.data]); }
    else { const at = JSON.stringify([card.rev, card.at, card.look, card.data]); if (at !== x.at) { x.at = at; x.el.update(card); } }
    return hold(x.el, sel, { key: 'th' + key });
  };
}

export async function pickMine(stage, { title = '選一張名片', ok = '選這張', note = false, noteHint = '附一句話（選填）' } = {}) {
  let data = null, error = null, on = '', text = ''; const th = thumbs(132);
  const usable = () => (data?.cards || []).filter((c) => c.see !== 'private' && !c.hidden);
  const s = stage.sheet({ title, body: () => {
    if (!data) return error ? empty({ small: true, icon: 'refresh', title: '名片未載入', action: { label: '再試一次', onclick: load } }) : waiting();
    const l = usable();
    if (!l.length) return empty({ small: true, icon: 'id-card', title: data.cards.length ? '名片都設為僅自己可見' : '還沒有名片', action: { label: data.cards.length ? '我的名片' : '製作名片', onclick: () => { s.close(null); go(stage, 'cards', data.cards.length ? {} : { create: true }); } } });
    return [h('div.cv-pick', { role: 'radiogroup', 'aria-label': title }, l.map((c) => h('button.cv-pickone', { key: c.id, role: 'radio', 'aria-checked': c.id === on, onclick: () => { on = c.id; s.redraw(); foot(); } }, th(c), h('b.so-clip', c.title || purposeName(c)), h('small', c.alias ? '另一個身分' : SEE[c.see]?.t)))),
      note && h('div', { key: 'note', style: { marginTop: '16px' } }, input({ value: text, max: 60, placeholder: noteHint, label: '附一句話', oninput: (t) => { text = t; } }))];
  } });
  const foot = () => { if (data && usable().length) s.foot(btn(ok, () => s.close(usable().find((c) => c.id === on)), { kind: 'main', disabled: !on })); };
  const load = () => { error = null; myCards((d) => { data = d; if (!usable().some((c) => c.id === on)) on = (usable().find((c) => c.main) || usable()[0])?.id || ''; s.redraw(); foot(); }).catch((e) => { error = e; s.redraw(); }); };
  load(); const c = await s.done; return c?.id ? { card: c, note: text.trim() } : null;
}

export async function offer(stage, who) {
  const p = await pickMine(stage, { title: '遞哪一張', ok: '遞出名片', note: true }); if (!p) return null;
  try { const r = await rpc('card_swap', { p_act: 'offer', p_user: who.id, p_card: p.card.id, p_note: p.note }); stage.toast(r.state === 'done' ? '已互相收下名片' : '已遞出，等待對方回覆'); return r; } catch (e) { stage.fail(e); return null; }
}
export async function answer(stage, swap) {
  const p = await pickMine(stage, { title: '選一張回給對方', ok: '交換名片' }); if (!p) return null;
  try { const r = await rpc('card_swap', { p_act: 'answer', p_id: swap.id, p_card: p.card.id }); stage.toast(r.state === 'done' ? '已互相收下名片' : '這次交換已收回'); return r; } catch (e) { stage.fail(e); return null; }
}
export async function decline(stage, swap) { await rpc('card_swap', { p_act: 'decline', p_id: swap.id }); stage.toast('已略過'); return { state: 'no' }; }
export async function takeBack(stage, swap, done) {
  if (!(await stage.confirm({ title: done ? '收回交換' : '收回名片', text: done ? '雙方都會看不到換來的名片，無法復原。' : '對方將無法再回覆這次交換。', ok: '收回', danger: true }))) return null;
  try { const r = await rpc('card_swap', { p_act: 'drop', p_id: swap.id }); stage.toast('已收回'); return r; } catch (e) { stage.fail(e); return null; }
}
export async function shareMine(stage) { const p = await pickMine(stage, { title: '傳哪一張', ok: '下一步' }); return p ? shareCard(stage, { t: 'profile', id: p.card.id }, '', { title: '傳給' }) : 0; }
