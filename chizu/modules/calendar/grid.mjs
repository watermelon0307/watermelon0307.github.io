// 時間格線：一天、三天、一週。在空白處按住拖就是新增，拖日程是搬家，拖上下緣是改長短；上面那一排是整天的。
// 不想拖的人：點空白處一樣能新增，日程上按右鍵或長按有「改時間」，鍵盤用 Alt＋方向鍵。
import { html, useState, useEffect, useLayoutEffect, useRef, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, addMinutes, hm, mins, minsToTime, diffMinutes, diffDays, WEEK, weekday, fmtDuration } from '../../core/time.mjs';
import { restOn, protects, workHours, isTaskOpen, taskSlot, plannedDuring, deadlineOn, daysOfOccurrence, setTaskDone } from '../../core/agenda.mjs';
import { Icon, Check, cx, usePress, useNow, menu, toast, isTouch, press, autoScroll, justDragged, useDrop, useLatest } from '../../core/ui.mjs';
import { look, isLocked, eventMenu, change, minOf, atMin, shifted, seen, seenTasks, ms, isPast } from './item.mjs';
import { lunarOf, isFest } from './lunar.mjs';

export const ZOOM = [['s', '小', 40], ['m', '中', 52], ['l', '大', 72]];
const GUT = 48, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const stepOf = () => settings.get('cal.step', 15);
// 重疊的並排。list：[{ a, vb }]（分鐘，vb 是畫面上的下緣）→ 補上 col、cols、span
export function pack(list, solo) {
  const l = list.slice().sort((x, y) => x.a - y.a || y.vb - x.vb); let group = [], end = -1;
  const flush = () => { const cols = []; for (const s of group) { let c = cols.findIndex((e) => e <= s.a); if (c < 0) c = cols.push(0) - 1; cols[c] = s.vb; s.col = c; } for (const s of group) { s.cols = cols.length; s.span = 1; while (s.col + s.span < cols.length && !group.some((x) => x.col === s.col + s.span && x.a < s.vb && x.vb > s.a)) s.span++; s.over = !solo && s.col + s.span < cols.length && !group.some((x) => x.col > s.col && x.a < s.vb && x.vb > s.a && x.a - s.a < 25) ? 1.65 : 1; } group = []; };
  for (const s of l) { if (group.length && s.a >= end) { flush(); end = -1; } group.push(s); end = Math.max(end, s.vb); } flush(); return l;
}
const long = (o) => o.allDay || diffMinutes(o.startAt, o.endAt) >= 1440;
// 一天裡有時間的那些：日程一段、排好時間的待辦一段
function segments(date, occ, tasks, hh, solo) {
  const least = 24 / hh * 60, out = [];
  for (const o of occ) { if (long(o)) continue; const s = minOf(o.startAt), e = minOf(o.endAt), a = s.date === date ? s.min : s.date < date && e.date >= date ? 0 : null; if (a === null) continue; const b = e.date > date ? 1440 : e.date === date ? e.min : 0; if (b <= a && !(b === a && s.date === date)) continue; out.push({ key: o.key, o, a, b, vb: Math.max(b, a + least), cut: s.date < date, more: e.date > date && e.min > 0 }); }
  for (const t of tasks) {
    if (!plannedDuring(t,date)) continue;
    const slot = taskSlot(t), cut = slot.date < date, more = slot.last > date;
    const a = cut ? 0 : mins(slot.time);
    const b = slot.endDate > date ? 1440 : mins(slot.endTime);
    out.push({ key:t.id, t, a, b, vb:Math.max(b, a + least), cut, more });
  }
  return pack(out, solo);
}
// 上面那排：整天與跨天的，排成一列一列
function bars(days, occ, tasks) {
  const out = [], rows = [], put = (x) => { let r = 0; while (rows[r]?.slice(x.from, x.to + 1).some(Boolean)) r++; (rows[r] ||= Array(days.length).fill(false)).fill(true, x.from, x.to + 1); x.row = r; out.push(x); };
  const l = occ.filter(long).map((o) => { const d = daysOfOccurrence(o), from = days.findIndex((x) => x >= d[0]), to = days.length - 1 - [...days].reverse().findIndex((x) => x <= d.at(-1)); return { key: o.key, o, from, to, cut: d[0] < days[0], more: d.at(-1) > days.at(-1) }; }).filter((x) => x.from >= 0 && x.to >= x.from).sort((a, b) => a.from - b.from || (b.to - b.from) - (a.to - a.from)); l.forEach(put);
  days.forEach((d, i) => { for (const t of tasks) if (deadlineOn(t,d)) put({ key: 't' + t.id, t, from: i, to: i }); }); out.rows = rows.length; return out;
}

// 只有顯示中的欄需要預覽，跨日的時間不會因為第一天已翻過去就消失。
function ghostPieces(days, span) {
  if (!span || span.allDay) return [];
  const result = [];
  for (const [i, day] of days.entries()) {
    const offset = diffDays(span.date, day) * 1440;
    const a = Math.max(0, span.a - offset), b = Math.min(1440, span.b - offset);
    if (b <= a) continue;
    const cut = span.a < offset, more = span.b > offset + 1440;
    const start = minsToTime(a), end = minsToTime(b % 1440);
    const label = cut ? (more ? '跨日' : '到 ' + end) : more ? start + ' 起' : start + ' – ' + end;
    result.push({ i, a, b, cut, more, label });
  }
  return result;
}

// ghost：{ date, a, b, allDay } 正在新增的那一塊；onNew(slot, 元素, 改時間的函式) 打開快速新增，回傳 promise
export function TimeGrid({ days, onOpen, onTask, onNew, onDay, focus, head = true, due = true }) {
  const from = days[0], to = days.at(-1), n = days.length, T = today(), hh = ZOOM.find((z) => z[0] === settings.get('cal.zoom', 'm'))[2], box = useRef(), body = useRef(), top = useRef(), now = useNow(30000), tasks = seenTasks(from, to), occ = seen(from, to);
  const [g, setG] = useState(null), [ghost, setGhost] = useState(null), [all, setAll] = useState(false), up = useRef({}), gEl = useRef(), L = useLatest({ days, hh, onNew, onOpen, ghost });
  const strip = useMemo(() => bars(days, occ, due ? tasks : []), [occ, tasks, from, to, due]), rows = all ? strip.rows : Math.min(strip.rows, strip.rows > 3 ? 2 : 3), over = strip.filter((x) => x.row >= rows);
  // 打開時停在現在（或第一個日程）附近，不是半夜
  useLayoutEffect(() => { const el = box.current, first = Math.min(...occ.filter((o) => !long(o)).map((o) => minOf(o.startAt).min), mins('09:00')), t = mins(hm()), wake = mins(workHours().start) - 60, at = days.includes(T) && t > wake ? t - 90 : Math.max(0, Math.min(first, mins('09:00')) - 45); if (focus?.min != null) el.scrollTop = (focus.min - 60) / 60 * hh; else el.scrollTop = at / 60 * hh; }, [from, n, focus?.key]);
  // 指到哪一天、第幾分鐘
  const spot = (x, y, snap = stepOf()) => { const r = body.current.getBoundingClientRect(), w = (r.width - GUT) / L.current.days.length, i = clamp(Math.floor((x - r.left - GUT) / w), 0, L.current.days.length - 1), min = clamp((y - r.top) / L.current.hh * 60, 0, 1440); return { i, date: L.current.days[i], min: snap ? Math.round(min / snap) * snap : min, strip: y < top.current.getBoundingClientRect().bottom && y > top.current.getBoundingClientRect().top }; };
  const place = async (slot) => { setGhost(slot); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); if (!gEl.current) return; try { await L.current.onNew(slot, gEl.current, (s) => setGhost((x) => x && { ...x, ...s })); } finally { setGhost(null); } };
  useEffect(() => {
    const el = box.current; let q = null, raf = 0; const tick = () => { if (!q) return; autoScroll(q.x, q.y); q.move(q.x, q.y); raf = requestAnimationFrame(tick); };
    const off = press(el, { skip: 'input,textarea,select,.cz-ck,[data-nodrag]',
      begin(e, s) {
        const it = s.el.closest('[data-ev]'), edge = s.el.closest('[data-edge]')?.dataset.edge, p0 = spot(s.x, s.y, 0), step = stepOf();
        if (it) {
          const { o, t } = up.current[it.dataset.ev] || {}; if (!o && !t) return false; if (o && isLocked(o.event)) { toast('訂閱來的日程不能改時間'); return false; }
          const whole = !!it.closest('.ca-strip');
          const len = o ? (o.allDay ? 60 : diffMinutes(o.startAt, o.endAt)) : +(t.estimate ?? t.estimateMinutes) || 30;
          const s0 = o && !o.allDay ? minOf(o.startAt) : t?.plannedAt ? minOf(t.plannedAt) : { date:p0.date, min:0 };
          const span = o ? daysOfOccurrence(o) : [t.due], back = whole ? diffDays(p0.date,span[0]) : 0;
          // 從接續那一欄抓起，抓點距離可能跨了不只一個午夜。整天列一律以游標當天為準。
          const tail = whole ? 0 : diffDays(s0.date, p0.date) * 1440;
          const grab = whole ? 30 : clamp(p0.min + tail - s0.min, 0, len);
          const stop = o && !o.allDay ? minOf(o.endAt) : null;
          const last = stop ? diffDays(s0.date,stop.date)*1440 + stop.min : s0.min + len;
          q = { x: s.x, y: s.y, o, t, edge, whole, move: (x, y) => { const p = spot(x, y); let v;
            if (edge === 'end') {
              v = { date:s0.date, a:s0.min, b:Math.max(s0.min + step,p.min + tail) };
            } else if (edge === 'start') {
              v = { date:s0.date, a:clamp(p.min,0,Math.min(1440-step,last-step)), b:last };
            }
            else if (p.strip) v = { date: addDays(p.date, back), allDay: true, days: whole ? span.length : 1 };
            else {
              const raw = Math.round((spot(x, y, 0).min - grab) / step) * step;
              const offset = tail && raw < 0 ? Math.floor(raw / 1440) : 0;
              const a = clamp(raw - offset*1440, 0, 1440-step);
              v = { date:addDays(p.date,offset), a, b:a+len };
            }
            setG((z) => (z && z.date === v.date && z.a === v.a && z.b === v.b && !!z.allDay === !!v.allDay ? z : { ...v, o, t })); q.v = v; } };
        } else {
          if (p0.strip) { const a = p0.i; q = { x: s.x, y: s.y, fresh: true, move: (x, y) => { const p = spot(x, y), i0 = Math.min(a, p.i), i1 = Math.max(a, p.i), v = { date: L.current.days[i0], allDay: true, days: i1 - i0 + 1 }; setG(v); q.v = v; } }; }
          else { const a = Math.floor(p0.min / step) * step; q = { x: s.x, y: s.y, fresh: true, move: (x, y) => { const p = spot(x, y), m = p.date === p0.date ? p.min : p.date > p0.date ? 1440 : 0, v = { date: p0.date, a: Math.min(a, m), b: Math.max(a + step, m) }; setG(v); q.v = v; } }; }
        }
        setGhost(null); document.body.style.cursor = edge ? 'ns-resize' : it ? 'grabbing' : ''; raf = requestAnimationFrame(tick); return true;
      },
      move(e) { if (q) { q.x = e.clientX; q.y = e.clientY; } },
      async end(e, s, cancel) {
        cancelAnimationFrame(raf); document.body.style.cursor = ''; const z = q; q = null; const v = z?.v; if (cancel || !v) { setG(null); return; }
        if (z.fresh) { setG(null); place(v); return; }
        try {
          if (z.t) {
            if (v.allDay) {
              const patch = z.whole ? { due:v.date } : { plannedAt:null, due:v.date };
              store.update(z.t.id,patch,{ label:z.whole ? '改期限' : '改到整天' });
            } else {
              const plannedAt = z.edge ? z.t.plannedAt : atMin(v.date,v.a);
              const estimate = z.edge ? diffMinutes(plannedAt,atMin(v.date,v.b)) : v.b - v.a;
              if (estimate > 0) store.update(z.t.id,{ plannedAt, estimate },{ label:z.edge ? '改長度' : '排進日曆' });
            }
            return;
          }
          const o = z.o, patch = v.allDay ? { allDay: true, startAt: v.date, endAt: addDays(v.date, v.days - 1) } : { allDay: false, startAt: z.edge === 'end' ? o.startAt : atMin(v.date, v.a), endAt: z.edge === 'start' ? o.endAt : z.edge || o.allDay ? atMin(v.date, v.b) : addMinutes(atMin(v.date, v.a), diffMinutes(o.startAt, o.endAt)) };
          if (!patch.allDay && ms(patch.endAt) <= ms(patch.startAt)) return;
          if (!!o.allDay === !!patch.allDay && Date.parse(patch.startAt) === Date.parse(o.startAt) && Date.parse(patch.endAt) === Date.parse(o.endAt)) return;
          await change(o, patch, { label: z.edge ? '改長度' : '改時間', verb: '改', say: z.edge ? `改成 ${fmtDuration(diffMinutes(patch.startAt,patch.endAt))}` : undefined });
        } finally { setG(null); }
      }
    });
    return () => { off(); cancelAnimationFrame(raf); };
  }, []);
  // 從待辦、筆記拖進來：放在哪個時間就排在哪
  useDrop(box, { accept: (d) => d.type === 'object' && d.ids.length === 1 && store.peek(d.ids[0]) && store.peek(d.ids[0]).kind !== 'event', onOver: (d, p) => { const o = store.peek(d.ids[0]), s = spot(p.clientX, p.clientY); setG(s.strip ? { date: s.date, allDay: true, days: 1, t: o } : { date: s.date, a: Math.min(s.min, 1440 - 15), b: Math.min(1440, s.min + (o.estimate || (o.kind === 'task' ? 30 : 60))), t: o }); }, onLeave: () => setG(null), onDrop: (d, p) => {
    const o = store.peek(d.ids[0]), s = spot(p.clientX, p.clientY); setG(null);
    if (o.kind === 'task') { store.update(o.id, s.strip ? { due: s.date, plannedAt: null } : { plannedAt: atMin(s.date, Math.min(s.min, 1425)), estimate: o.estimate || 30 }, { label: '排進日曆' }); toast(s.strip ? '改好期限了' : '排進日曆了', { undo: true }); return; }
    const e = store.create('event', { title: titleOf(o), ...(s.strip ? { allDay: true, startAt: s.date, endAt: s.date } : { startAt: atMin(s.date, s.min), endAt: atMin(s.date, Math.min(1440, s.min + 60)) }), links: [{ to: o.id, rel: 'related' }] }, { label: `新增「${titleOf(o)}」` }); toast('排進日程了', { undo: true }); return e;
  } });
  const click = (e) => {
    if (justDragged() || e.target.closest('[data-ev],button,a') || !e.target.closest('.ca-body,.ca-strip-d')) return; const p = spot(e.clientX, e.clientY, 0);
    if (p.strip) { place({ date: p.date, allDay: true, days: 1 }); return; } const a = clamp(Math.floor(p.min / 30) * 30, 0, 1410), slot = { date: p.date, a, b: Math.min(1440, a + (settings.peek('nl.prefs', {}).defaultDuration || 60)) };
    if (isTouch.peek()) setGhost({ ...slot, wait: true }); else place(slot);
  };
  const key = (e) => { // 選到日程時：Alt＋上下移一格、左右換天；加 Shift 改長短
    const it = e.target.closest?.('[data-ev]'), k = e.key; if (!it || !e.altKey || !/^Arrow/.test(k)) return; const { o, t } = up.current[it.dataset.ev] || {}; if (!o && !t) return; e.preventDefault(); e.stopPropagation(); if (o && isLocked(o.event)) return; const v = { ArrowUp: -1, ArrowDown: 1 }[k] || 0, h = { ArrowLeft: -1, ArrowRight: 1 }[k] || 0, step = stepOf();
    if (t) {
      if (it.closest('.ca-strip')) {
        if (h && t.due) store.update(t.id,{ due:addDays(t.due,h) },{ label:'改期限', merge:'due'+t.id });
        return;
      }
      if (!t.plannedAt) return;
      const s = minOf(t.plannedAt);
      const length = +(t.estimate ?? t.estimateMinutes) || 30;
      store.update(t.id, e.shiftKey && v ? { estimate:Math.max(step,length + v*step) }
        : { plannedAt:atMin(addDays(s.date,h),s.min + v*step) }, { label:'改時間', merge:'key'+t.id });
      return;
    }
    const p = e.shiftKey && v && !o.allDay ? { startAt: o.startAt, endAt: addMinutes(o.endAt, v * step) } : shifted(o, { min: v * step, days: h }); if (!o.allDay && ms(p.endAt) <= ms(p.startAt)) return; change(o, p, { say: `${titleOf(o.event)}：${o.allDay ? p.startAt.slice(5) : `${minsToTime(minOf(p.startAt).min)} 開始`}` });
  };
  up.current = {}; const reg = (k, v) => { up.current[k] = v; return k; }, held = g && (g.o?.key || g.t?.id), rowH = 24, stripH = rows * rowH + (over.length ? 22 : 0);
  const nowMin = days.includes(T) ? mins(hm()) : null; void now;
  const lost = g || ghost, gBox = lost && (() => { const i = days.indexOf(lost.date); if (i < 0 && lost.allDay) return null; const tone = lost.o ? look(lost.o.event) : null; return { i, tone, name: lost.o ? titleOf(lost.o.event) : lost.t ? titleOf(lost.t) : lost.name }; })();
  return html`<div class=${cx('ca-grid', n === 1 && 'is-one', g && 'is-moving')} ref=${box} style=${{ '--n': n, '--hh': hh + 'px', '--gut': GUT + 'px' }} onClick=${click} onKeyDown=${key} onWheel=${(e) => { if (!e.ctrlKey) return; e.preventDefault(); const i = ZOOM.findIndex((z) => z[2] === hh), k = clamp(i + (e.deltaY < 0 ? 1 : -1), 0, 2); if (k !== i && Date.now() - (box.current.z || 0) > 220) { box.current.z = Date.now(); settings.set('cal.zoom', ZOOM[k][0]); } }}>
    <div class="ca-top" ref=${top}>
      ${head && html`<div class="ca-head"><span />${days.map((d) => html`<button type="button" key=${d} class=${cx(d === T && 'is-today', d < T && 'is-past', weekday(d) > 5 && 'is-we')} onClick=${() => onDay(d)} aria-label=${`看${+d.slice(5, 7)}月${+d.slice(8)}日`}><small>週${WEEK[weekday(d) % 7]}</small><b>${+d.slice(8)}</b>${settings.get('cal.lunar', true) && html`<i class=${isFest(d) ? 'is-fest' : ''}>${lunarOf(d)}</i>`}</button>`)}</div>`}
      <div class="ca-strip" style=${{ height: Math.max(stripH, n === 1 && !strip.length ? 0 : 26) + 'px' }}><small class="ca-strip-n">整天</small>${days.map((d, i) => html`<div key=${d} class="ca-strip-d" style=${{ '--i': i }} />`)}
        ${strip.filter((x) => x.row < rows).map((x) => html`<${Bar} key=${x.key} x=${x} id=${reg('s' + x.key, x)} onOpen=${onOpen} onTask=${onTask} hole=${held && held === (x.o?.key || x.t?.id)} />`)}
        ${over.length > 0 && days.map((d, i) => { const k = over.filter((x) => x.from <= i && x.to >= i).length; return k > 0 && html`<button type="button" key=${'m' + d} class="ca-strip-m" style=${{ '--i': i, top: rows * rowH + 'px' }} onClick=${() => setAll(true)}>還有 ${k} 個</button>`; })}${all && strip.rows > 3 && html`<button type="button" class="ca-strip-x" aria-label="收起來" onClick=${() => setAll(false)}><${Icon} n="caret-up" /></button>`}
        ${gBox && lost.allDay && html`<div class=${cx('ca-ev is-ghost is-bar', gBox.tone?.cls)} ref=${gEl} style=${{ ...gBox.tone?.style, '--i': gBox.i, '--w': Math.min(lost.days || 1, n - gBox.i) }}><b>${gBox.name || '新的日程'}</b></div>`}
      </div>
    </div>
    <div class="ca-body" ref=${body}>
      <div class="ca-hours" aria-hidden="true">${Array.from({ length: 23 }, (_, i) => html`<span key=${i} style=${{ top: `calc(${i + 1} * var(--hh))` }} class=${nowMin !== null && Math.abs(nowMin - (i + 1) * 60) < 14 ? 'is-hid' : ''}>${String(i + 1).padStart(2, '0')}:00</span>`)}${nowMin !== null && html`<b style=${{ top: `calc(${nowMin / 60} * var(--hh))` }}>${minsToTime(nowMin)}</b>`}</div>
      ${days.map((d, i) => html`<${Day} key=${d} d=${d} i=${i} T=${T} occ=${occ} tasks=${tasks} hh=${hh} reg=${reg} onOpen=${onOpen} onTask=${onTask} held=${held} label=${n < 4} solo=${n === 1} />`)}
      ${nowMin !== null && html`<div class="ca-now" style=${{ top: `calc(${nowMin / 60} * var(--hh))`, '--i': days.indexOf(T) }} />`}
      ${gBox && ghostPieces(days,lost).map((part,k) => html`<div key=${'g'+part.i}
        class=${cx('ca-ev is-ghost', gBox.tone?.cls, lost.wait && 'is-wait', part.cut && 'is-cut', part.more && 'is-more')}
        ref=${k ? null : gEl} onClick=${lost.wait ? (e) => { e.stopPropagation(); place({ ...lost, wait: false }); } : undefined}
        style=${{ ...gBox.tone?.style, '--i':part.i, '--x':0, '--w':1, top:`calc(${part.a / 60} * var(--hh))`, height:`calc(${(part.b - part.a) / 60} * var(--hh) - 2px)` }}>
        <b>${lost.wait ? html`<${Icon} n="plus" />新增` : gBox.name || '新的日程'}</b><small>${part.label}</small></div>`)}
    </div>
  </div>`;
}
function Day({ d, i, T, occ, tasks, hh, reg, onOpen, onTask, held, label, solo }) {
  const segs = useMemo(() => segments(d, occ, tasks, hh, solo), [d, occ, tasks, hh, solo]), sleep = protects().find((p) => p.id === 'sleep'), rest = restOn(d), pc = (m) => `calc(${m / 60} * var(--hh))`;
  return html`<div class=${cx('ca-day', d === T && 'is-today')} style=${{ '--i': i }}>
    ${sleep && html`<i class="ca-off" style=${{ top: 0, height: pc(mins(sleep.end)) }} />${mins(sleep.start) > mins(sleep.end) && html`<i class="ca-off" style=${{ top: pc(mins(sleep.start)), height: pc(1440 - mins(sleep.start)) }} />`}`}
    ${rest.map((r) => html`<i key=${r.id} class="ca-off is-rest" style=${{ top: pc(mins(r.start)), height: pc(mins(r.end) - mins(r.start)) }}>${label ? r.label : ''}</i>`)}
    ${segs.map((s) => html`<${Block} key=${s.key} s=${s} id=${reg(s.key + '#' + d, s)} hh=${hh} onOpen=${onOpen} onTask=${onTask} hole=${held && held === (s.o?.key || s.t?.id)} />`)}
  </div>`;
}
const pos = (s) => ({ '--x': s.col / s.cols, '--w': Math.min(1 - s.col / s.cols, (s.span / s.cols) * s.over), zIndex: 1 + s.col, top: `calc(${s.a / 60} * var(--hh))`, height: `calc(${(s.vb - s.a) / 60} * var(--hh) - 2px)` });
function Block({ s, id, hh, onOpen, onTask, hole }) {
  const { o, t } = s, h = (s.vb - s.a) / 60 * hh - 2, p = usePress((at) => { if (o) menu(at, eventMenu(o), { title: titleOf(o.event) }); }, (e) => { if (e.target.closest('.cz-ck') || justDragged()) return; if (o) onOpen(o, e.currentTarget); else onTask(t, e.currentTarget); });
  const enter = (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); if (o) onOpen(o, e.currentTarget); else onTask(t, e.currentTarget); } };
  if (t) {
    const done = !isTaskOpen(t), start = minsToTime(s.a), end = minsToTime(s.b % 1440);
    const time = s.cut ? (s.more ? '跨日' : '到 ' + end) : s.more ? start + ' 起' : start + ' – ' + end;
    return html`<div class=${cx('ca-ev is-task', s.cut && 'is-cut', s.more && 'is-more', done && 'is-done', h < 38 && 'is-low', hole && 'is-hole')} style=${pos(s)} data-ev=${id} role="button" tabindex="0" aria-label=${`待辦「${titleOf(t)}」，${s.cut ? '接續前一天，' + time : start + ' 開始'}`} ...${p} onKeyDown=${enter}><${Check} size="s" on=${done} label=${titleOf(t)} onChange=${(v) => { setTaskDone(t.id, v); if (v) toast(`完成「${titleOf(t)}」`, { scene: 'done', undo: true, icon: 'check-circle' }); }} /><div><b>${titleOf(t)}</b>${h >= 38 && html`<small>${time}</small>`}</div>${!s.more && html`<i data-edge="end" />`}</div>`;
  }
  const e = o.event, tone = look(e), past = isPast(o), low = h < 38, lines = Math.max(1, Math.floor((h - (low ? 4 : 24)) / 17)), time = s.cut ? `到 ${minsToTime(s.b)}` : s.more ? `${minsToTime(s.a)} 起` : `${minsToTime(s.a)} – ${minsToTime(s.b % 1440)}`, lock = isLocked(e);
  return html`<div class=${cx('ca-ev', tone.cls, past && 'is-past', e.status === 'done' && 'is-done', e.status === 'started' && 'is-live', e.flexibility === 'tentative' && 'is-maybe', low && 'is-low', s.cut && 'is-cut', s.more && 'is-more', hole && 'is-hole')} style=${{ ...tone.style, ...pos(s), '--lines': lines }} data-ev=${id} data-key=${o.key} role="button" tabindex="0" aria-label=${`${titleOf(e)}，${time}${e.location ? '，' + e.location : ''}`} ...${p} onKeyDown=${enter}>${!lock && !s.cut && html`<i data-edge="start" />`}<div><b>${titleOf(e)}</b><small>${low ? minsToTime(s.a) : time}${!low && h > 62 && e.location ? html`<br />${e.location}` : ''}</small></div>${!lock && !s.more && html`<i data-edge="end" />`}</div>`;
}
function Bar({ x, id, onOpen, onTask, hole }) {
  const { o, t } = x, p = usePress((at) => { if (o) menu(at, eventMenu(o), { title: titleOf(o.event) }); }, (e) => { if (e.target.closest('.cz-ck') || justDragged()) return; if (o) onOpen(o, e.currentTarget); else onTask(t, e.currentTarget); }), st = { '--i': x.from, '--w': x.to - x.from + 1, top: x.row * 24 + 'px' };
  const enter = (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); if (o) onOpen(o, e.currentTarget); else onTask(t, e.currentTarget); } };
  if (t) { const done = !isTaskOpen(t); return html`<div class=${cx('ca-ev is-bar is-task', done && 'is-done', hole && 'is-hole')} style=${st} data-ev=${id} role="button" tabindex="0" ...${p} onKeyDown=${enter}><${Check} size="s" on=${done} label=${titleOf(t)} onChange=${(v) => setTaskDone(t.id, v)} /><b>${titleOf(t)}</b>${t.dueTime && html`<small>${t.dueTime}</small>`}</div>`; }
  const tone = look(o.event); return html`<div class=${cx('ca-ev is-bar', tone.cls, o.event.status === 'done' && 'is-done', o.event.flexibility === 'tentative' && 'is-maybe', x.cut && 'is-cut', x.more && 'is-more', hole && 'is-hole')} style=${{ ...tone.style, ...st }} data-ev=${id} data-key=${o.key} role="button" tabindex="0" ...${p} onKeyDown=${enter}><b>${titleOf(o.event)}</b></div>`;
}
