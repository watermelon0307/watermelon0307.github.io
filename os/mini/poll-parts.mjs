// 投票的頁面與聊天卡片共用：一個選項一條長條，點了就投；時間到了幫忙結算。
import { h, icon, css, avatars } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { locked, oops } from './parts.mjs';
import { closed, options, mine, counts, voters, toggled, until } from './poll-core.mjs';
await css(import.meta.url, './poll.css');

/** 投票：點了就算數，再點一次收回。排序的先排在 draft 裡，送出才算 */
export async function vote(app, x, i) {
  const next = toggled(x, mine(x, app.me), i);
  try { await app.store.mark(x.id, 'vote', next.length ? { o: next } : null); } catch (e) { oops(app)(e); if (/LATE|GONE|BAD/.test(e.code || '')) app.store.sync().catch(() => {}); }
}
export const canEdit = (app, x) => !locked(app) && (x.author === app.me || app.lead);
/** 選項們。o.most 最多畫幾個；o.draft 排序時排到一半的順序；o.pick(i) 自己決定點了做什麼；o.faces 顯示誰投的 */
export function bars(app, x, o = {}) {
  const n = counts(x), over = closed(x), now = o.draft || mine(x, app.me), win = x.state === 'closed' ? x.data.win || [] : [], all = options(x);
  const list = over && !o.keep ? [...all].sort((a, b) => n[b.i] - n[a.i] || a.i - b.i) : all, top = Math.max(1, x.data.rank ? Math.max(...all.map((a) => n[a.i]), 1) : Math.max(app.room.people.length, ...all.map((a) => n[a.i])));
  return h('div.mpoll-opts', { key: 'opts', role: x.data.many || x.data.rank ? 'group' : 'radiogroup' }, list.slice(0, o.most || 99).map((a) => {
    const at = now.indexOf(a.i), on = at >= 0, who = o.faces && !x.data.rank ? voters(x, a.i) : [], best = win.includes(a.i);
    return h('button.mpoll-opt', { key: a.i, class: best && 'win', role: x.data.many ? 'checkbox' : 'radio', 'aria-checked': on, disabled: (over && !o.pick) || locked(app), style: { '--v': String(Math.min(1, n[a.i] / top)) }, onclick: () => (o.pick ? o.pick(a.i) : vote(app, x, a.i)) },
      over ? win.length ? icon('check', { style: { '--i': '20px', visibility: best ? 'visible' : 'hidden' } }) : null : h('span.mpoll-tick', { class: [on && 'on', x.data.many && !x.data.rank && 'sq'] }, x.data.rank ? (on ? String(at + 1) : '') : icon('check')),
      h('span.x', h('b', { 'data-no-hans': '' }, a.t), a.u && o.faces && h('small', (a.u === app.me ? '我' : app.room.nameOf(a.u)) + '加的')), who.length ? avatars(who.map((p) => app.room.person(p)), 22, 3) : null, h('span.n', String(n[a.i])));
  }));
}
/** 過了截止時間還沒結算：誰看到誰幫忙結（伺服器只會算一次） */
const asked = new Set();
export function settle(app, x) {
  if (x.state === 'closed' || !closed(x, app.store.now()) || locked(app) || asked.has(x.id)) return;
  asked.add(x.id); rpc('poll_close', { p_id: x.id }).then(() => app.store.sync(), () => {}).finally(() => setTimeout(() => asked.delete(x.id), 20000));
}
/** 到截止那一刻重畫一次。回傳取消 */
export function atEnd(x, fn) { const ms = x && x.state !== 'closed' && until(x) ? until(x) - Date.now() : -1; if (ms < 0 || ms > 20 * 36e5) return () => {}; const t = setTimeout(fn, ms + 800); return () => clearTimeout(t); }
