// 日、三日、週：時間格線。拖曳搬移、拉長、在空白處拖出新的；待辦可以從旁邊拖進來。
import { html, useRef, useState, useEffect, useLayoutEffect } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { calTz, restOn, workHours } from '../../../core/agenda.mjs';
import { today, addDays, daysOf, diffDays, startOfWeek, mins, minsToTime, weekday } from '../../../core/time.mjs';
import { useDrop, useNow, useSize, Icon, IconBtn, toast, cx, loadCSS } from '../../../core/ui.mjs';
import { isoToZoned, zonedToISO } from '../../../cal/tz.mjs';
import { zoneName } from '../create/zones.mjs';
import { packDay, pieceOn, weekLayout, snapTo, absOf, fromAbs, spanOf, clamp } from './lay.mjs';
import { useGrab, useSwipe, Track } from '../drag.mjs';
import { PhoneMonth } from '../mini.mjs';
import { dayWords } from '../layers.mjs';
import { byDay, Chip, Line, DayNote, Tick, press, toneClass, canMove, isTask, byTouch, itemMenu, dropObjects, planTask, moveAllDay, moveDays, isoAt, hhmm, nowIn, weekName, dayTitle, relDay } from './parts.mjs';
import { RoadHint } from './road-hint.mjs';
import { moveEvent } from '../open.mjs';
import { tightRoads, openRoad } from '../plan/road.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
const BASE = '2020-01-01', COUNT = { day: 1, three: 3, week: 7 }, LANES = 3;
export const hourHeight = () => clamp(settings.get('cal.hourH', 52), 36, 96);
export const secondZone = () => { const t = settings.get('cal.travel'), z = t?.on ? t.home : settings.get('cal.tz2'); return z && z !== calTz() ? z : null; };
const onTop = (i) => i.wide || i.type === 'habit' || (i.type === 'due' && i.s == null);
const inGrid = (i) => !onTop(i) && i.type !== 'due';
const endsOf = (i) => ({ a: absOf(BASE, i.from, i.s), z: absOf(BASE, i.to, i.e) });
const timesOf = (a, z) => { const s = fromAbs(BASE, a), e = fromAbs(BASE, z); return { startAt: isoAt(s.date, s.min), endAt: isoAt(e.date, e.min), allDay: false }; };
const moveTo = (item, a, z) => moveEvent(item.occ, timesOf(a, z));

// ---------- 一天 ----------
const topOf = (min, hh) => (min / 60) * hh + 'px', tallOf = (min, hh, least = 19) => Math.max(least, (min / 60) * hh - 2);
/** 一欄太窄、又有好幾件撞在一起時改成交疊，前面那件的名稱露得出來才這樣排；不然照樣並排。left、wide 是百分比 */
function placeOf(p, hh, colW) {
  const fan = p.deep > 0 && colW > 0 && colW / p.cols < 84 && (p.gap / 60) * hh >= 21, left = fan ? p.level * Math.min(20, 56 / p.deep) : (p.col / p.cols) * 100;
  return { fan, left, wide: fan ? 100 - left : (p.span / p.cols) * 100 };
}
function Piece({ p, hh, hole, slim, colW }) {
  const { item } = p, h = tallOf(p.end - p.s, hh), q = press(item), drag = canMove(item), { fan, left, wide } = placeOf(p, hh, colW), thin = colW > 0 && (colW * wide) / 100 < 48;
  const tone = cx('cv-pc', toneClass(item), h < 27 ? 'is-tiny' : h < 46 && 'is-short', thin && 'is-slim', hole && 'is-hole', drag && 'can-move', !p.head && 'no-head', !p.tail && 'no-tail');
  const words = html`<span style=${fan && p.free < Infinity ? { maxHeight: Math.max(18, (p.free / 60) * hh - 5) + 'px' } : undefined}><b>${item.type === 'stack' && html`<${Icon} n="layers" />`}${item.title}</b>
    <small>${hhmm(item.s)}${!slim && `–${hhmm(item.e)}`}</small>${item.place && html`<small>${item.place}</small>`}${item.note && html`<small>${item.note}</small>`}</span>`;
  return html`<div ...${q} class=${tone} style=${{ ...q.style, top: topOf(p.s, hh), height: h + 'px', left: `${left}%`, width: `calc(${wide}% - 3px)` }}>
    ${isTask(item) && html`<${Tick} item=${item} />`}${words}${drag && p.head && html`<i data-edge="start" />`}${drag && p.tail && html`<i data-edge="end" />`}</div>`;
}
const Band = ({ hh, from, to, c, text }) => to > from && html`<i class=${c} style=${{ top: topOf(from, hh), height: topOf(to - from, hh) }}>${text && html`<small>${text}</small>`}</i>`;
/** 正在拖、或正在新增的那一段 */
function Shadow({ draft, date, hh }) {
  const d = draft && !draft.top && spanOf(BASE, draft.a, draft.z), seg = d && pieceOn({ ...d, wide: false }, date), i = draft?.item; if (!seg) return null;
  return html`<div class=${cx('cv-pc cv-draft', i ? toneClass(i) : 'c-new', !seg.head && 'no-head', !seg.tail && 'no-tail')} style=${{ '--own': i?.own || undefined, top: topOf(seg.s, hh), height: tallOf(seg.e - seg.s, hh) + 'px' }}>
    <span><b>${i?.title || draft.title || '新日程'}</b><small>${hhmm(d.s)}–${hhmm(d.e)}</small></span></div>`;
}
/** 前後兩件在不同地點又來不及：兩件中間一小條，按一下可以往後挪或提早出發。欄太窄就只寫差多少 */
function Road({ r, hh, colW }) {
  const at = (iso) => mins(isoToZoned(iso, calTz()).time), tap = (e) => { e.stopPropagation(); openRoad(e.currentTarget, r); };
  return html`<button type="button" class=${cx('cv-road', colW < 200 && 'is-slim')} style=${{ top: topOf((at(r.b.startAt) - r.gap + at(r.b.startAt)) / 2, hh) }} title=${r.text} aria-label=${`${r.fromPlace}到${r.toPlace}，${r.text}`} onClick=${tap}><${Icon} n="route" />${colW > 90 && html`<span>${colW < 200 ? `差 ${r.short} 分` : r.text}</span>`}</button>`;
}
const roadsIn = (list, date) => tightRoads(list.filter((i) => (i.type === 'event' || i.type === 'block') && i.s != null && !i.wide && i.from === date && i.occ).map((i) => i.occ));
function Column({ ctx, date, list, hh, colW, draft, tap, now, onTap }) {
  const work = workHours(), low = (22 / hh) * 60, t = tap?.date === date ? tap : null, hole = (i) => draft?.item?.key === i.key;
  const dues = list.filter((i) => i.type === 'due' && i.s != null && i.from === date).map((i) => { const s = Math.min(i.s, 1440 - low); return { item: i, s, e: s + low, due: true }; });
  const pieces = packDay([...list.filter(inGrid).map((i) => pieceOn(i, date)).filter(Boolean), ...dues], low), rest = settings.get('cal.showProtect', true) ? restOn(date) : [];
  // 留給自己的時間：那一行字的位置有日程蓋著就不寫
  const covered = (r) => pieces.some((p) => p.s < mins(r.start) + (18 / hh) * 60 && p.end > mins(r.start));
  const due = (p) => html`<${Chip} key=${p.item.key} item=${p.item} class=${cx('cv-at', hole(p.item) && 'is-hole')} style=${{ top: topOf(p.s, hh), left: `${(p.col / p.cols) * 100}%`, width: `calc(${(p.span / p.cols) * 100}% - 4px)` }} />`;
  const piece = (p) => html`<${Piece} key=${p.item.key} p=${p} hh=${hh} colW=${colW} hole=${hole(p.item)} slim=${ctx.kind === 'week' && (p.cols > 1 || colW < (isTask(p.item) ? 120 : 100))} />`;
  return html`<div class=${cx('cv-col', date === today() && 'is-today', weekday(date) > 5 && 'is-we')} data-date=${date} onClick=${(e) => onTap(e, date)}>
    <${Band} hh=${hh} from=${0} to=${mins(work.start)} c="cv-off" /><${Band} hh=${hh} from=${mins(work.end)} to=${1440} c="cv-off" />
    ${rest.map((r) => html`<${Band} key=${r.id} hh=${hh} from=${mins(r.start)} to=${mins(r.end)} c="cv-rest" text=${covered(r) ? '' : r.label} />`)}
    ${pieces.map((p) => (p.due ? due(p) : piece(p)))}${!draft && roadsIn(list, date).map((r) => html`<${Road} key=${'road' + r.b.key} r=${r} hh=${hh} colW=${colW} />`)}${now != null && html`<i class="cv-now" style=${{ top: topOf(now, hh) }} />`}<${Shadow} draft=${draft} date=${date} hh=${hh} />
    ${t && html`<button type="button" class="cv-pc cv-draft cv-tap" style=${{ top: topOf(t.min, hh), height: hh - 2 + 'px' }} onClick=${(e) => { e.stopPropagation(); t.add(e.currentTarget); }}><span><b><${Icon} n="plus" />${hhmm(t.min)}</b></span></button>`}</div>`;
}
function Head({ ctx, date, one }) {
  const now = date === today() && 'is-today', rel = relDay(date);
  if (one) return html`<div class=${cx('cv-hd is-one', now)}><b>${+date.slice(8)}</b><span>${weekName(date)}${rel && html`<em>${rel}</em>`}<small>${dayWords(date)}</small></span></div>`;
  return html`<button type="button" class=${cx('cv-hd', now, weekday(date) > 5 && 'is-we')} aria-label=${`${dayTitle(date)} ${weekName(date)}，看這一天`} onClick=${() => ctx.open('day', date)}><small>${weekName(date)}</small><b>${+date.slice(8)}</b><${DayNote} date=${date} /></button>`;
}
/** 整天的那一列：長條、當天到期的待辦 */
function Top({ days, list, fit, draft }) {
  const d = draft?.top ? draft : null, items = list.filter(onTop).map((i) => (d?.edge && d.item?.key === i.key ? { ...i, from: d.from, to: d.to } : i));
  if (d && !d.edge) items.push({ ...(d.item || { cls: 'c-new', title: d.title || '新日程' }), key: '_', type: 'draft', from: d.from, to: d.to, wide: true, s: null, locked: true });
  const { bars, more } = weekLayout(days, items, fit), hole = (i) => draft?.item?.key === i.key && !draft.edge;
  return html`<div class="cv-all" style=${{ '--n': days.length }}>${days.map((x, k) => html`<i key=${x} data-date=${x} style=${{ gridColumn: k + 1 }} />`)}
    ${bars.map((b) => html`<${Chip} key=${b.item.key} item=${b.item} left=${b.left} right=${b.right} class=${cx(b.item.type === 'draft' && 'cv-draft', hole(b.item) && 'is-hole')} style=${{ gridColumn: `${b.col + 1} / span ${b.span}`, gridRow: b.lane + 1 }} />`)}
    ${more.map((n, c) => n > 0 && html`<small key=${'m' + c} style=${{ gridColumn: c + 1, gridRow: fit }}>還有 ${n} 件</small>`)}</div>`;
}

export function TimeView({ ctx }) {
  if (ctx.kind === 'week' && ctx.size === 'narrow') return html`<${WeekList} ctx=${ctx} />`;
  return ctx.kind === 'day' && ctx.size === 'narrow' && !ctx.embed ? html`<div class="cv-ph"><${PhoneMonth} ctx=${ctx} only /><${Grid} ctx=${ctx} bare /></div>` : html`<${Grid} ctx=${ctx} />`;
}

// ---------- 拖曳 ----------
/** 放在整天那一列：待辦只留日期，日程變成整天 */
const dropOnTop = (i, d) => (i.type === 'due' ? moveDays(i, diffDays(i.from, d.from)) : i.type === 'block' ? unplan(i.task, d.from) : moveAllDay(i, d.from, d.to));
function unplan(t, date) { const r = store.update(t.id, { plannedAt: null, start: date }, { label: '只留日期' }); toast('只留日期，沒有排時間', { undo: true, icon: 'calendar' }); return r; }
function dropOnGrid(i, d) { if (i.type !== 'due') return moveTo(i, d.a, d.z); const s = fromAbs(BASE, d.a); return planTask(i.task, s.date, s.min); }
/** 那一段時間寫成新增表單要的樣子 */
function newAt(a, z) { const s = fromAbs(BASE, a), e = fromAbs(BASE, z); return { date: s.date, start: minsToTime(s.min), endDate: e.date, end: minsToTime(e.min) }; }
const least = (a, b) => (a < b ? a : b), most = (a, b) => (a > b ? a : b);
/**
 * 在格線上拖：空白處拉出新的、搬移、拉頭尾、從旁邊把待辦拖進來。
 * where(x, y) 指標下面是哪天、幾分、是不是在整天那一列　snap(分, 略過誰) 貼齊　onStart 開始拖之前
 */
function useTimeDrag(root, { ctx, items, step, where, snap, flip, onStart }) {
  const [draft, setDraft] = useState(null), run = useRef(0), shadow = () => root.current?.querySelector('.is-cur .cv-draft');
  // 新增的小視窗還開著時影子留著；中途又拖了別的，就不要收掉人家的影子
  const finish = async (id, work) => { try { await work; } finally { if (run.current === id) setDraft(null); } };
  const draftOf = (g, at) => {
    const i = g.item;
    if (g.mode === 'days') return { top: true, from: least(at.date, g.from), to: most(at.date, g.from) };
    if (g.mode === 'new') { const b = snap(at.abs); return b > g.a ? { a: g.a, z: Math.max(b, g.a + step) } : { a: Math.min(b, g.a), z: g.a + step }; }
    if (g.mode !== 'move' && g.a == null) return g.mode === 'end' ? { top: true, edge: true, from: i.from, to: most(at.date, i.from) } : { top: true, edge: true, from: least(at.date, i.to), to: i.to };
    if (g.mode === 'end') return { a: g.a, z: Math.max(g.a + step, snap(at.abs, i)) };
    if (g.mode === 'start') return { a: Math.min(g.z - step, snap(at.abs, i)), z: g.z };
    // 有期限的待辦沒有「那天但不定時間」這種寫法，硬放會動到期限，所以不讓它進整天那一列
    if (at.top && !(i.type === 'block' && i.task.due)) { const n = diffDays(g.on, at.date); return g.a == null ? { top: true, from: addDays(i.from, n), to: addDays(i.to, n) } : { top: true, from: at.date, to: at.date }; }
    const a = snap(at.abs - g.off, i); return { a, z: a + (g.a == null ? i.task?.estimate || 60 : g.z - g.a) };
  };
  useGrab(root, {
    pick(el, { x, y }) {
      const box = el.closest('[data-key]'), at = where(x, y); onStart(); run.current++;
      if (!box) return !ctx.canAdd ? null : el.closest('.cv-col') ? { mode: 'new', a: Math.floor(at.abs / step) * step } : el.closest('.cv-all') ? { mode: 'days', from: at.date } : null;
      const item = items.find((i) => i.key === box.dataset.key); if (!canMove(item)) return null; const ends = item.s != null && item.e != null && !item.wide ? endsOf(item) : null;
      return { mode: el.closest('[data-edge]')?.dataset.edge || 'move', item, ...ends, off: ends ? at.abs - ends.a : 0, on: at.date };
    },
    move(g, x, y) { const d = { ...draftOf(g, where(x, y)), item: g.item }, k = [d.top, d.from, d.to, d.a, d.z].join(); if (g.k === k) return; g.k = k; g.d = d; setDraft(d); },
    drop(g) {
      const d = g.d, id = run.current; if (!d) return setDraft(null);
      if (g.mode === 'days') return finish(id, ctx.add({ date: d.from, endDate: d.to, allDay: true }, shadow()));
      if (g.mode === 'new') return finish(id, ctx.add(newAt(d.a, d.z), shadow()));
      return finish(id, d.top ? dropOnTop(g.item, d) : dropOnGrid(g.item, d));
    },
    cancel: () => setDraft(null),
    hold(g, x, y) {
      if (g.item) return itemMenu(g.item, { x, y });
      return g.mode === 'new' ? finish(run.current, ctx.add(newAt(g.a, g.a + 60), null)) : ctx.add({ date: g.from, allDay: true }, null);
    },
    turn: flip
  });
  useDrop(root, {
    accept: (d) => d.type === 'object', onLeave: () => setDraft(null),
    onOver(data, p) {
      const at = where(p.clientX, p.clientY), t = store.peek(data.ids?.[0]), a = snap(at.abs), title = data.title, same = (o, d) => o && o.a === d.a && o.from === d.from && !!o.top === !!d.top;
      const d = at.top ? { top: true, from: at.date, to: at.date, title } : { a, z: a + (t?.estimate || (t?.kind === 'task' ? 30 : 60)), title }; setDraft((o) => (same(o, d) ? o : d));
    },
    onDrop(data, p) { const at = where(p.clientX, p.clientY), s = fromAbs(BASE, snap(at.abs)); setDraft(null); dropObjects(ctx, data, at.date, at.top ? null : s.min); }
  });
  /** 直接在某個時間新增一小時 */
  const addAt = (a, el) => { const id = ++run.current; setDraft({ a, z: a + 60 }); if (el) finish(id, ctx.add(newAt(a, a + 60), el)); else requestAnimationFrame(() => finish(id, ctx.add(newAt(a, a + 60), shadow()))); };
  return { draft, addAt };
}
/** Ctrl＋滾輪（觸控板兩指張開）調一小時多高，指標下面的時間留在原地 */
function useZoom(scroll, hh) {
  const latest = useRef(); latest.current = (e) => {
    if (!e.ctrlKey) return; e.preventDefault(); const s = scroll.current, y = e.clientY - s.getBoundingClientRect().top, t = (s.scrollTop + y) / hh, next = clamp(Math.round(hh * (e.deltaY < 0 ? 1.12 : 0.9)), 36, 96);
    settings.set('cal.hourH', next); requestAnimationFrame(() => { s.scrollTop = t * next - y; });
  };
  useEffect(() => { const el = scroll.current, f = (e) => latest.current(e); el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f); }, []);
}

// ---------- 格線 ----------
function Grid({ ctx, bare }) {
  const n = COUNT[ctx.kind], start = n === 7 ? startOfWeek(ctx.date, ctx.first) : ctx.date, daysFrom = (s) => daysOf(s, addDays(s, n - 1)), days = daysFrom(start), items = ctx.items(days[0], days.at(-1));
  const root = useRef(), scroll = useRef(), hh = hourHeight(), step = settings.get('cal.step', 15), tz2 = secondZone(), [tap, setTap] = useState(null), [all, setAll] = useState(false), { w } = useSize(scroll);
  const side = ctx.size === 'narrow' ? (tz2 ? 92 : 48) : tz2 ? 96 : 56, colW = w ? (w - side) / n : 0;                  // 左邊時刻那一欄，和 style.css 的 --gw 一樣寬
  useNow(60000); const now = nowIn(), hereNow = days.includes(now.date), flip = (k) => ctx.go(addDays(ctx.date, k * n)), prev = addDays(start, -n), next = addDays(start, n);
  // 打開時停在有事的地方：今天看現在，其他天看第一件事或工作開始的時間
  useLayoutEffect(() => {
    const el = scroll.current, first = Math.min(mins(workHours().start), ...items.filter((i) => inGrid(i) && i.from >= days[0]).map((i) => i.s));
    el.scrollTop = ((hereNow ? Math.max(0, now.min - 100) : first - 20) / 60) * hh; root.current.style.setProperty('--sb', el.offsetWidth - el.clientWidth + 'px');
  }, [ctx.kind]);
  useSwipe(root, start, { prev, next, go: flip }); useEffect(() => { setTap(null); }, [start]); useZoom(scroll, hh);

  const where = (x, y) => {
    const r = scroll.current.querySelector('.cv-tr-p.is-cur').getBoundingClientRect(), date = days[clamp(Math.floor((x - r.left) / (r.width / n)), 0, n - 1)];
    return { date, top: y < scroll.current.getBoundingClientRect().top, abs: absOf(BASE, date, clamp(((y - r.top) / hh) * 60, 0, 1440)) };
  };
  // 靠近其他日程的頭尾、或現在，就貼上去
  const snap = (abs, skip) => {
    const ends = items.filter((i) => inGrid(i) && i !== skip).flatMap((i) => { const e = endsOf(i); return [e.a, e.z]; }), here = hereNow ? Math.round(absOf(BASE, now.date, now.min) / 5) * 5 : -1;
    return snapTo(abs, step, [...ends, here], Math.min(6, step / 2));
  };
  const { draft, addAt } = useTimeDrag(root, { ctx, items, step, where, snap, flip, onStart: () => setTap(null) });
  // 滑鼠點空白直接新增；手指先出現一格「＋」，再點一下才新增，捲動時才不會誤觸
  const onTap = (e, date) => {
    if (!ctx.canAdd || e.target.closest('[data-key]')) return; const y = e.clientY - e.currentTarget.getBoundingClientRect().top, min = clamp(Math.floor(((y / hh) * 60) / 30) * 30, 0, 1410), a = absOf(BASE, date, min);
    if (byTouch()) setTap((t) => (t ? null : { date, min, add: (el) => { setTap(null); addAt(a, el); } })); else addAt(a);
  };
  const keys = (e) => {
    const k = e.altKey && { ArrowUp: [-step, 0], ArrowDown: [step, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key], item = k && items.find((i) => i.key === e.target.dataset?.key); if (!item || !canMove(item)) return;
    e.preventDefault(); e.stopPropagation(); if (k[1]) { moveDays(item, k[1]); return; } if (item.s == null || item.wide) return;
    const { a, z } = endsOf(item); moveTo(item, e.shiftKey ? a : a + k[0], Math.max(a + step, z + k[0]));
  };

  const lanes = weekLayout(days, items.filter(onTop)).rows, fit = all ? Infinity : LANES, rows = Math.max(draft?.top ? 1 : 0, Math.min(lanes + (draft?.top && !draft.edge ? 1 : 0), all ? 99 : LANES));
  const say = draft && !draft.top ? `${hhmm(fromAbs(BASE, draft.a).min)} 到 ${hhmm(spanOf(BASE, draft.a, draft.z).e)}` : '', listOf = (ds, on) => (on ? items : ctx.items(ds[0], ds.at(-1)));
  const head = (s, on) => { const ds = daysFrom(s); return html`${!bare && html`<div class="cv-hds">${ds.map((d) => html`<${Head} key=${d} ctx=${ctx} date=${d} one=${n === 1} />`)}</div>`}<${Top} days=${ds} list=${listOf(ds, on)} fit=${fit} draft=${on ? draft : null} />`; };
  const column = (d, list, on) => html`<${Column} key=${d} ctx=${ctx} date=${d} list=${list} hh=${hh} colW=${colW} draft=${on ? draft : null} tap=${on ? tap : null} now=${d === now.date ? now.min : null} onTap=${onTap} />`;
  const body = (s, on) => { const ds = daysFrom(s), list = listOf(ds, on); return html`<div class="cv-cols">${ds.map((d) => column(d, list, on))}</div>`; };
  const more = lanes > LANES ? html`<${IconBtn} n=${all ? 'chevron-up' : 'chevron-down'} size="s" label=${all ? '收起整天的日程' : `展開整天的日程，共 ${lanes} 列`} onClick=${() => setAll(!all)} />` : '整天';
  return html`<div class=${cx('cv-t', 'n-' + n, tz2 && 'has-tz2')} ref=${root} style=${{ '--hh': hh + 'px', '--n': n, '--lanes': rows }} onKeyDown=${keys}>
    <div class=${cx('cv-t-h', bare && 'is-bare', !rows && 'no-all')}><div class="cv-gut">${tz2 && html`<span class="cv-tz"><small>${zoneName(tz2)}</small><small>${zoneName(calTz())}</small></span>`}${rows > 0 && html`<span class="cv-gut-a">${more}</span>`}</div>
      <div class="cv-clip"><${Track} keys=${[prev, start, next]} render=${head} /></div></div>
    <div class="cv-t-s" ref=${scroll} onScroll=${() => tap && setTap(null)}><div class="cv-t-b"><${Hours} hh=${hh} tz2=${tz2} date=${days[0]} now=${hereNow ? now.min : null} /><div class="cv-clip"><${Track} keys=${[prev, start, next]} render=${body} /></div></div></div>
    <${RoadHint} item=${draft?.item} to=${draft?.item && !draft.top ? timesOf(draft.a, draft.z) : null} /><p class="sr" aria-live="polite">${say}</p></div>`;
}
/** 左邊的時刻。離現在太近的那一格不寫，才不會和現在的時間疊在一起 */
function Hours({ hh, tz2, date, now }) {
  const tz = calTz(), near = (h) => now != null && Math.abs(h * 60 - now) < (11 / hh) * 60, there = (h) => isoToZoned(zonedToISO(date, minsToTime(h * 60), tz), tz2).time;
  return html`<div class="cv-gut cv-hrs">${Array.from({ length: 23 }, (_, k) => k + 1).map((h) => html`<span key=${h} style=${{ top: h * hh + 'px' }}>${tz2 && html`<small>${there(h)}</small>`}<small class=${cx(near(h) && 'is-hid')}>${minsToTime(h * 60)}</small></span>`)}
    ${now != null && html`<span class="is-now" style=${{ top: topOf(now, hh) }}><small>${hhmm(now)}</small></span>`}</div>`;
}

// ---------- 手機的一週：像手帳，一天一列 ----------
function WeekRow({ ctx, date, all }) {
  const list = all.slice().sort((a, b) => (a.wide === b.wide ? 0 : a.wide ? -1 : 1)), ref = useRef(), name = dayTitle(date);
  useLayoutEffect(() => { const el = ref.current, box = el.closest('.is-cur .cv-scroll'); if (box && date === ctx.date) box.scrollTop = Math.max(0, el.offsetTop - 6); }, []);
  return html`<section ref=${ref} class=${cx('cv-wr', date === today() && 'is-today', weekday(date) > 5 && 'is-we')}>
    <button type="button" class="cv-wr-d" aria-label=${`${name}，看這一天`} onClick=${() => ctx.open('day', date)}><small>${weekName(date)}</small><b>${+date.slice(8)}</b><${DayNote} date=${date} /></button>
    <div>${list.map((i) => html`<${Line} key=${i.key} item=${i} date=${date} />`)}${!list.length && html`<p>沒有安排</p>`}</div>
    ${ctx.canAdd && html`<${IconBtn} n="plus" size="s" label=${`在 ${name} 加日程`} onClick=${(e) => ctx.add({ date }, e.currentTarget)} />`}</section>`;
}
export function WeekList({ ctx }) {
  const root = useRef(), start = startOfWeek(ctx.date, ctx.first), prev = addDays(start, -7), next = addDays(start, 7); useSwipe(root, start, { prev, next, go: (n) => ctx.go(addDays(ctx.date, 7 * n)) });
  const page = (s) => { const days = daysOf(s, addDays(s, 6)), map = byDay(ctx.items(s, days[6]), days); return html`<div class="cv-scroll">${days.map((d) => html`<${WeekRow} key=${d} ctx=${ctx} date=${d} all=${map.get(d)} />`)}</div>`; };
  return html`<div class="cv-wl" ref=${root}><${Track} keys=${[prev, start, next]} render=${page} /></div>`;
}
