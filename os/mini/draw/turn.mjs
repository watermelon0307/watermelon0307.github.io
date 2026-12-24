// 一人一筆：輪到誰是從最後一筆算出來的，不另外存；有人不在，就先跳過他。
import { h, avatar } from '../../social/kit.mjs';
import { pid } from '../../social/net.mjs';
import { desk, tb } from './desk.mjs';

/** 還在這個聊天室裡的順序 */
export const orderOf = (app, it) => { const l = (it.data.order || []).filter((p) => app.room.map?.has(p)); return l.length ? l : app.room.people.map((p) => p.id); };
/** 輪到誰。last＝最後一筆是誰畫的，n＝總共畫了幾筆 */
export function turnOf(app, it, last, n) { const l = orderOf(app, it), k = it.data.skip; if (k && k.n === n && l.includes(k.p)) return k.p; const i = l.indexOf(last); return i < 0 ? l[0] : l[(i + 1) % l.length]; }

export function turnDesk(app, id, { finish }) {
  const s = app.store, last = (D) => D.T.board.all().at(-1)?.by || D.T.ink.snapRow?.data.last || null, now = (D) => turnOf(app, D.T.item, last(D), D.T.total), goal = (D) => D.T.item.data.goal || 0;
  const full = (D) => goal(D) && D.T.total >= goal(D);
  return desk(app, id, {
    plain: true, skip: ['eraser'], name: (D) => D.T.item.title || '一人一筆',
    may: (D) => !full(D) && !D.busy && now(D) === pid(), undoable: (D) => !full(D) && last(D) === pid(),   // 下一個人還沒動筆，剛剛那一筆可以收回
    wait: (D) => app.toast(full(D) ? '已經畫滿了' : '現在輪到' + app.room.nameOf(now(D))),
    ended: (D) => { D.busy = true; setTimeout(() => { D.busy = false; if (D.v.alive) { D.draw(); if (full(D)) finish(id); } }, 0); },
    top: (D) => { if (!D.T.ink.ready) return h('div.draw-turn', h('b', ' ')); const p = now(D), me = p === pid(), n = D.T.total, l = orderOf(app, D.T.item);
      return h('div.draw-turn', { class: me && 'me' }, l.slice(0, 7).map((x) => h('span', { key: x, class: [x === p && !full(D) && 'on'] }, avatar(app.room.person(x), 30))), h('b', full(D) ? '畫滿了' : me ? '換你畫一筆' : '等' + app.room.nameOf(p)), h('small', goal(D) ? n + ' / ' + goal(D) + ' 筆' : n + ' 筆')); },
    menu: (D) => { const p = now(D), l = orderOf(app, D.T.item); return full(D) || l.length < 2 ? [] : [p !== pid() || l.length > 2 ? { icon: 'skip-forward', label: '先跳過' + (p === pid() ? '我' : app.room.nameOf(p)), run: () => s.save(id, { data: { skip: { n: D.T.total, p: l[(l.indexOf(p) + 1) % l.length] } } }).catch((e) => app.stage.fail(e)) } : null]; },
    done: (D) => tb('畫好了', () => { if (D.T.total) finish(id); else app.toast('先畫一筆'); })
  });
}
