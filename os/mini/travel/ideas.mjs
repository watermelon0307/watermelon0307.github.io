// 想去：一張一張行李吊牌。誰想去就在上面蓋一個印，大家都想去的排前面，挑一張排進行程。
import { h, svg, icon, iconBtn, avatar } from '../../social/kit.mjs';
import { marks, myMark } from '../store.mjs';
import { ideasOf, goers, kindOf } from './common.mjs';
import { dice } from './art.mjs';
import { openStop, parseStop, guessKind, toDay } from './plan.mjs';

export function ideasTab(ctx, t) {
  const { app, s, v, ui } = ctx, list = ideasOf(s, t).sort((a, b) => marks(b, 'like').length - marks(a, 'like').length || b.made - a.made), all = goers(app, t);
  v.foot(quick(ctx));
  if (!list.length) return h('div.trip-notags', { key: 'none' }, h('div.hang', { 'aria-hidden': 'true' }, [0, 1, 2].map((i) => h('span.trip-tag', { class: 'k' + i }, hole(), h('i'), h('i')))), h('h2', '聽說哪裡好玩'), h('p', '先丟進來，要不要去再一起看。'));
  const cols = ui.cols = ctx.wide() ? 3 : 2, lanes = Array.from({ length: cols }, () => []), tall = Array(cols).fill(0);
  for (const x of list) { const i = tall.indexOf(Math.min(...tall)); lanes[i].push(x); tall[i] += 132 + Math.ceil([...x.title].length / 7) * 24 + (x.body ? 20 : 0); }   // 兩欄（平板三欄）誰矮放誰，高低錯開像掛在一起
  return h('div.trip-tags', { key: 'tags', role: 'list' }, lanes.map((l, i) => h('div.lane', { key: i }, l.map((x) => tag(ctx, x, all)))));
}
const hole = () => svg('svg.hole', { viewBox: '0 0 44 40', width: 44, height: 40, 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: 'M22 27C12 18 8 8 13 1M22 27C30 17 35 8 31 1', class: 'st' }), svg('circle', { cx: 22, cy: 28, r: 8, class: 'rg' }), svg('circle', { cx: 22, cy: 28, r: 4.2, class: 'hl' }));
/** 吃的喝的、看的走的、其他，三種紙色 */
const TINT = { eat: 0, cafe: 0, see: 2, nature: 2 };
function tag(ctx, x, all) {
  const { app, s } = ctx, like = marks(x, 'like').filter((m) => app.room.map?.has(m.p)), mine = !!myMark(x, 'like'), k = kindOf(x.data.kind), both = all.length > 1 && all.every((p) => like.some((m) => m.p === p)), tilt = (dice(x.id)() * 3 - 1.5).toFixed(2);
  return h('article.trip-tag', { key: x.id, role: 'listitem', class: ['k' + (TINT[k[0]] ?? 1), both && 'both'], style: { '--t': tilt + 'deg' } }, hole(),
    h('button.o', { onclick: () => openStop(ctx, x.id) }, h('small', icon(k[2], 14), k[1]), h('b', { 'data-no-hans': '' }, x.title), x.body && h('span.so-clip', x.body.split('\n')[0])),
    h('div.f', h('span.who', like.slice(0, 3).map((m) => avatar(app.room.person(m.p), 28)), like.length > 3 ? h('small', '+' + (like.length - 3)) : null), h('button.vote', { 'aria-pressed': mine, 'aria-label': (mine ? '不想去了：' : '我也想去：') + x.title, onclick: () => s.mark(x.id, 'like', mine ? null : true).catch((e) => app.stage.fail(e)) }, h('i', '想去'))),
    both ? h('button.go', { onclick: app.run(() => toDay(ctx, x)) }, h('span', '大家都想去'), h('b', '排進行程')) : null);
}
/** 底下那一格：打字、貼地圖連結都可以 */
function quick(ctx) {
  const { app, s, ui } = ctx; if (ui.idea) return ui.idea;
  const box = h('input', { placeholder: '想去哪裡，貼地圖連結也可以', 'aria-label': '想去哪裡', maxlength: 400, enterkeyhint: 'done', autocomplete: 'off', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } } });
  const add = async () => {
    const typed = box.value, p = parseStop(typed), t = ctx.trip; if (!p.title || !t) { box.focus(); return; } box.value = '';
    try { const q = s.add('stop', { parent: t.id, title: p.title, pos: s.after(ideasOf(s, t)), data: { url: p.url || null, at: p.at || null, kind: guessKind(p.title) } }); await q; await s.mark(q.id, 'like', true); } catch (e) { box.value ||= typed; app.stage.fail(e); }   // 自己提的，當然想去
  };
  return (ui.idea = h('div.mi-quick', box, iconBtn('plus', '加進想去', add)));
}
