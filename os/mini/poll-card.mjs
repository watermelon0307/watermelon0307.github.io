// 投票在聊天裡的卡片：直接點就投，票數跟著變。
import { h } from '../social/kit.mjs';
import { bars, settle, atEnd } from './poll-parts.mjs';
import { closed, options, people, about, mine } from './poll-core.mjs';
const MOST = 5, bells = new Map();
export function card(app, x, open) {
  settle(app, x); bells.get(x.id)?.(); bells.set(x.id, atEnd(x, () => app.boxes?.forEach((f) => f())));
  const n = options(x).length, over = closed(x), voted = mine(x, app.me).length, more = n > MOST;
  return [
    h('button.o', { key: 'o', onclick: open, 'aria-label': '打開投票：' + x.title }, h('b', x.title), h('small', about(x))),
    bars(app, x, { most: MOST, pick: x.data.rank && !over ? open : null }),
    h('div.f', { key: 'f' }, h('span', people(x) + ' 人投了'), x.data.rank && !over ? h('button', { onclick: open }, voted ? '改排序' : '去排序') : more || over || x.data.add ? h('button', { onclick: open }, more ? '還有 ' + (n - MOST) + ' 個' : over ? '看結果' : '加選項') : null)
  ];
}
export const box = 'mpoll-card';
export const kind = 'poll';
