// 時間：一張一張畫成工程圖上的尺寸線。左右拖動是看別的日子，拉線的兩頭改日期，按住整條可以搬。
import { h, svg, iconBtn, empty, paint } from '../../social/kit.mjs';
import { cache } from '../../social/net.mjs';
import { bag, plus, gap, md, noon } from './model.mjs';

const SCALE = [['m', 5, '月'], ['w', 15, '週'], ['d', 40, '日']], ROW = 54, HEAD = 86, dow = (k) => new Date(Date.UTC(+k.slice(0, 4), k.slice(5, 7) - 1, +k.slice(8))).getUTCDay();
export function timeline(ctx) {
  const { app, plan } = ctx, s = app.store, mem = cache('project.scale'); let scale = mem.get() || 'w', first = true, act = null, keepDay = null; const px = () => SCALE.find((x) => x[0] === scale)[1];
  const el = h('div.prj-time', { onpointerdown: down, onpointermove: move, onpointerup: up, onpointercancel: () => stop(false), onclick: (e) => { if (act?.ate) { e.preventDefault(); e.stopPropagation(); } } });
  el.addEventListener('touchmove', (e) => { if (act?.on) e.preventDefault(); }, { passive: false });
  const live = new Map();   // 正在拖的那一條先照手指畫
  const span = (x) => { const m = live.get(x.id), z = m ? m.z : plan.end(x), a = m ? m.a : x.data.start || null; return { a: a || z, z: z || a, onlyEnd: !a, open: !z }; };
  function range(list) { let a = plan.p.data.start || plan.today, z = plan.p.data.end || plus(plan.today, 28); for (const x of list) { const d = span(x); if (d.a < a) a = d.a; if (d.z > z) z = d.z; } for (const m of plan.goals) { if (m.at && m.at < a) a = m.at; if (m.at && m.at > z) z = m.at; } if (plan.today < a) a = plan.today; if (plan.today > z) z = plan.today; const P = px(); a = plus(a, -Math.ceil(28 / P) - 2); a = plus(a, -((dow(a) + 6) % 7)); z = plus(z, Math.ceil(150 / P) + 3); const far = Math.max(0, ...list.map((x) => gap(a, span(x).a) * P + Math.min(240, [...x.title].length * 14.5) + 90)); return { a, z, n: Math.max(gap(a, z) + 1, Math.ceil(far / P)) }; }   // far：最後面那幾條的名字也要放得下
  function build() {
    const list = plan.cards.filter((x) => x.data.start || x.due).sort((x, y) => { const a = span(x), b = span(y); return a.a < b.a ? -1 : a.a > b.a ? 1 : a.z < b.z ? -1 : a.z > b.z ? 1 : x.pos - y.pos; }), none = plan.cards.filter((x) => !x.data.start && !x.due && !plan.done(x));
    if (!list.length && !plan.goals.length) { paint(el, empty({ key: 'none', icon: 'chart', title: '還沒有排日期', text: plan.cards.length ? '打開一張卡片，選開始和期限，這裡就會畫成時間軸。' : '卡片有了開始和期限，這裡就會畫成時間軸。', action: plan.cards.length || ctx.shut() ? null : { label: '去加卡片', kind: 'ghost', onclick: () => ctx.to('rack') } }), none.length ? h('section.prj-none', { key: 'later' }, h('header', h('h3', '還沒排日期', h('small', none.length + ' 張'))), undated(none)) : null); return; }
    const P = px(), r = range(list), left = (x) => (x.duty ? (x.duty === app.me ? '我' : app.room.nameOf(x.duty)) : ''), W = r.n * P, X = (k) => gap(r.a, k) * P, H = HEAD + list.length * ROW + 24, at = new Map(list.map((x, i) => [x.id, i])), days = Array.from({ length: r.n }, (_, i) => plus(r.a, i)), now = X(plan.today) + P / 2, shut = ctx.shut();
    const goals = plan.goals.filter((m) => m.at), months = days.filter((d, i) => i === 0 || d.endsWith('-01')), marks = scale === 'd' ? days : days.filter((d) => dow(d) === 1);
    const ties = list.flatMap((x) => bag(x.data, 'b:').filter((b) => at.has(b.id)).map((b) => { const p = span(s.get(b.id)), q = span(x), x1 = X(p.z) + P, y1 = HEAD + at.get(b.id) * ROW + 38, x2 = X(q.a), y2 = HEAD + at.get(x.id) * ROW + 38, mx = Math.max(x1 + 9, x2 - 12), bad = q.a < p.z; return svg('path', { key: b.id + x.id, class: bad ? 'bad' : '', d: x2 - 12 >= x1 + 9 ? `M${x1} ${y1}H${mx}V${y2}H${x2 - 3}` : `M${x1} ${y1}h9V${(y1 + y2) / 2}H${x2 - 12}V${y2}h9` }); }));
    paint(el, h('div.prj-axis', { key: 'axis' }, h('div.sc', { 'data-scroll': 'x', ref: (n) => { box = n; } }, h('div.pg', { class: scale, style: { width: W + 'px', height: H + 'px', '--d': P + 'px', '--off': '0px' } },
      h('div.top', { key: 'top', 'data-audit': 'off' },   // 黏在上面的日期會蓋住捲上去的那幾列，不是疊在一起
         months.map((d, i) => { const a = X(d), z = months[i + 1] ? X(months[i + 1]) : W; return h('b', { key: d, style: { left: a + 'px', width: z - a + 'px' } }, h('span', (d.slice(0, 4) === plan.today.slice(0, 4) ? '' : d.slice(0, 4) + ' 年 ') + +d.slice(5, 7) + ' 月')); }), marks.map((d) => Math.abs(X(d) + (scale === 'd' ? 0 : 10) - now + (scale === 'd' ? P / 2 : 0)) < (scale === 'd' ? 24 : 34) ? null : h('i', { key: 'k' + d, class: scale === 'd' && [0, 6].includes(dow(d)) && 'off', style: { left: X(d) + 'px', width: (scale === 'd' ? P : P * 7) + 'px' } }, scale === 'm' && +d.slice(8) > 7 ? '' : String(+d.slice(8)))), h('em', { key: 'now', style: { left: now + 'px' } }, '今天'),
        goals.map((m, i) => { const free = i + 1 < goals.length ? X(goals[i + 1].at) - X(m.at) - 2 : 999; return h('button.goal', { key: 'm' + m.id, class: m.ok && 'ok', style: { left: X(m.at) + P / 2 + 'px', maxWidth: Math.max(free, 14) + 'px' }, disabled: shut, 'aria-label': '里程碑：' + m.n + '，' + md(m.at), onclick: () => ctx.goal(m) }, h('i'), free > 44 && h('span', { 'data-no-hans': '' }, m.n)); })),
      goals.map((m) => h('i.rule', { key: 'r' + m.id, style: { left: X(m.at) + P / 2 + 'px' } })),
      h('i.today', { key: 'today', style: { left: now + 'px' } }), svg('svg.ties', { key: 'ties', width: W, height: H, 'aria-hidden': 'true' }, ties),
      list.map((x, i) => { const d = span(x), l = X(d.a), w = X(d.z) + P - l, tag = plan.tags(x)[0], done = plan.done(x), n = gap(d.a, d.z) + 1; return h('button.dim', { key: x.id, data: { id: x.id }, 'data-no-press': '', class: [tag ? 't' + (tag.t ?? 0) : 'plain', done && 'done', plan.late(x) && 'late', d.onlyEnd && 'dot', d.open && 'open', live.has(x.id) && 'held'], style: { top: HEAD + i * ROW + 'px', left: l + 'px', '--w': Math.max(w, 12) + 'px' }, 'aria-label': x.title + '，' + md(d.a) + (d.a !== d.z ? ' 到 ' + md(d.z) : ''), onclick: () => ctx.open(x.id) },
        h('span.nm', h('b', { 'data-no-hans': '' }, x.title), h('small', live.has(x.id) ? (d.a === d.z ? md(d.z) : md(d.a) + ' 到 ' + md(d.z)) : [left(x), !d.onlyEnd && !d.open && n + ' 天'].filter(Boolean).join('，'))), h('i.ln', !shut && !d.onlyEnd ? h('i.a', { data: { h: 'a' } }) : null, !shut ? h('i.z', { data: { h: 'z' } }) : null)); })))),
      h('section.prj-none', { key: 'later' }, h('header', none.length ? h('h3', '還沒排日期', h('small', none.length + ' 張')) : h('p', shut ? '' : '按住一條可以搬日子，拉兩頭改長短。'), h('div.prj-scale', { role: 'radiogroup', 'aria-label': '一格多大' }, SCALE.map(([k, , n]) => h('button', { key: k, role: 'radio', 'aria-checked': scale === k, onclick: () => { const c = box ? plus(r.a, Math.round((box.scrollLeft + box.clientWidth / 2) / P)) : plan.today; scale = mem.set(k); keepDay = c; build(); } }, n)), iconBtn('target', '回到今天', () => jump(plan.today, .3, true, true)))), none.length ? undated(none) : null));
    if (first && box?.clientWidth) { first = false; jump(plan.today, .3, true); } else if (keepDay) { jump(keepDay, .5); keepDay = null; }
    /** 把那一天放到畫面左邊數來的幾分之幾。rows：上下也捲到那個時候還看得到的第一條，不然左邊早就結束的那幾列會是空的 */
    function jump(k, where, rows = false, soft = false) { if (!box) return; const x = Math.max(0, X(k) - box.clientWidth * where), i = rows ? list.findIndex((c) => X(span(c).z) + P > x + 100) : -1; box.scrollTo({ left: x, ...(i >= 0 && { top: Math.max(0, i * ROW - 4) }), behavior: soft && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' }); }
  }
  let box = null; const undated = (none) => h('div', { key: 'list' }, none.slice(0, 40).map((x) => h('button', { key: x.id, 'data-no-hans': '', onclick: () => ctx.open(x.id) }, x.title)));
  // ---------- 拖 ----------
  function down(e) {
    const n = e.target.closest('.dim'); if (!n || e.button || ctx.shut()) return; const x = s.get(n.dataset.id), k = e.target.closest('[data-h]')?.dataset.h || 'all', touch = e.pointerType !== 'mouse'; if (!x) return; const r = el.getBoundingClientRect(); act = { x, k, id: e.pointerId, x0: e.clientX, y0: e.clientY, scale: r.width / el.offsetWidth || 1, d: 0, touch, base: span(x) };
    if (touch) act.hold = setTimeout(lift, 260);
  }
  function lift() { if (!act) return; act.on = true; if (act.touch) navigator.vibrate?.(8); try { el.setPointerCapture(act.id); } catch { /* 手指已經離開 */ } live.set(act.x.id, { a: act.base.onlyEnd ? null : act.base.a, z: act.base.z }); build(); }
  function move(e) {
    if (!act || act.id !== e.pointerId) return; const dx = e.clientX - act.x0; if (!act.on) { if (Math.hypot(dx, e.clientY - act.y0) > (act.touch ? 9 : 4)) { if (act.touch) { clearTimeout(act.hold); act = null; } else lift(); } if (!act?.on) return; }
    const d = Math.round(dx / act.scale / px()); if (d === act.d) return; act.d = d; const b = act.base, a = b.onlyEnd ? null : act.k === 'z' ? b.a : plus(b.a, d), z = act.k === 'a' ? b.z : plus(b.z, d); live.set(act.x.id, { a: a && a > z ? z : a, z: a && z < a ? a : z }); build();
  }
  function up(e) { if (act && act.id === e.pointerId) stop(true); }
  function stop(keep) {
    if (!act) return; clearTimeout(act.hold); const a = act; if (!a.on) { act = null; return; } a.ate = true; setTimeout(() => { if (act === a) act = null; }, 60); const m = live.get(a.x.id); live.delete(a.x.id);
    if (keep && a.d) { const x = a.x, old = { due: x.due, data: { start: x.data.start || null } }, patch = { ...(a.base.open ? {} : { due: noon(m.z) }), data: { start: a.base.open ? m.a : m.a || null } }; s.save(x.id, patch, { force: true }).then(() => { ctx.ring.touch(x.id); app.toast(m.a && m.a !== m.z ? md(m.a) + ' 到 ' + md(m.z) : md(m.z) + ' 到期', { action: { label: '復原', run: () => s.save(x.id, old, { force: true }).then(() => ctx.ring.touch(x.id)).catch((e) => app.stage.fail(e)) } }); }).catch((e) => app.stage.fail(e)); } build();
  }
  return { el, build, stop: () => stop(false) };
}

