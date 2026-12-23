// 100 問、最近在看的內容寫在自己的頁面，名片上只有一欄「要不要放」。在那一頁就能決定放在哪幾張，不用繞回編輯名片；
// 沒有這一列的話，題目開了公開、近況也寫了，名片上卻什麼都沒有。
//   const place = placeRow(stage, view, 'hundred', { on: true });   畫的時候 list(place())，名片還沒讀到是 null
import { row, list, btn } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { SEE, purposeName } from './fields.mjs';

export function placeRow(stage, view, key, value) {
  let cards = null; const has = (c) => c.data.some((f) => f.k === key), nameOf = (c) => c.title || purposeName(c);
  const load = () => rpc('cards').then((r) => { cards = r.cards; if (view.alive) view.redraw(); }, () => {});   // 讀不到就不顯示這一列，頁面本身照用
  const flip = async (c) => {
    const data = c.data.filter((f) => f.k !== key).map(({ k, v, see }) => ({ k, v, ...(see ? { see } : {}) })); if (!has(c)) data.push({ k: key, v: value });
    try { Object.assign(c, await rpc('card_save', { p_id: c.id, p_card: { data }, p_rev: c.rev })); } catch (e) { await load(); throw e; }
  };
  const open = () => {
    if (!cards.length) return go(stage, 'cards', { create: true });
    const s = stage.sheet({ title: '放在名片上', body: () => list(cards.map((c) => row({ key: c.id, title: nameOf(c), sub: SEE[c.see].t, square: true, checked: has(c), onclick: stage.run(async () => { await flip(c); s.redraw(); view.redraw(); }) }))), foot: btn('完成', () => s.close(), { kind: 'main' }) });
  };
  view.onShow(load); load();
  return () => { if (!cards) return null; const on = cards.filter(has); return row({ key: 'place', title: '放在名片上', value: !on.length ? '未放上' : on.length === 1 ? nameOf(on[0]) : on.length + ' 張', onclick: open }); };
}
