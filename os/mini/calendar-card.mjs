// 共同日程在聊天裡的卡片：不用打開就能回覆。「等確認」那一頁用的也是這張。
import { h, icon } from '../social/kit.mjs';
import { locked } from './parts.mjs';
import { leaf, sayButtons, stateLine, canEdit, decide } from './calendar-parts.mjs';
import { said, waitsMe, pick, timeLine, dateShort, repeatLine } from './calendar-core.mjs';

/** 回傳卡片裡面的節點（外框 .mcal-card 由呼叫的人給） */
export function card(app, x, open) {
  const o = pick(x), gone = x.state === 'canceled', ask = x.state === 'ask', mine = said(x, app.me), me = waitsMe(app.room, x, app.me), can = !locked(app) && !gone;
  const over = o && !x.data.repeat && (o.allDay ? o.end + 864e5 : o.end ?? o.at + 36e5) < Date.now();
  const first = o.allDay && o.last !== o.first ? dateShort(o.at) + ' – ' + dateShort(o.end) : timeLine(o);
  return [
    h('button.o', { key: 'o', onclick: open, 'aria-label': '打開約定：' + x.title }, leaf(o.at, { off: gone || over }), h('span', h('b.t', x.title), h('small', first), (x.data.place || x.data.repeat) && h('small', { 'data-no-hans': '' }, x.data.place || repeatLine(x)))),
    h('div.s', { key: 's', class: !ask && !gone && !mine?.stale && 'ok' }, icon(gone ? 'ban' : ask || mine?.stale ? 'hourglass' : 'calendar-check'), h('span', over && ask ? '時間過了，沒有約成' : stateLine(app, x))),
    can && !over && (me || (!ask && !mine) || (ask && mine?.s !== 'yes')) ? h('div.b', { key: 'b' }, sayButtons(app, x))
      : can && !over && ask && !app.room.direct && canEdit(app, x) && x.author === app.me ? h('div.b', { key: 'b' }, h('button.main', { onclick: app.stage.run(() => decide(app, x)) }, '就這樣約')) : null
  ];
}
export const box = 'mcal-card';
export const kind = 'event';
