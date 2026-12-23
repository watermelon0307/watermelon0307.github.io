// 一天 24 小時：每段行程是圓環上的一段，空著的時段留著底色，做完的變淡並打勾，指針指著現在。
// 長相和月曆裡的行程一樣：淡底加一道色條，全部平面。
import { html, useMemo, useState, useEffect, useRef } from '../core/lib.mjs';
import { Frame, memo } from './frame.mjs';
import { parseColor, toHex, toLch, fromLch, mix } from './color.mjs';
import { inkFor, paint, useTheme, useStyles, VEIL } from './theme.mjs';
import { duration } from './format.mjs';
import { clamp, f2, sum, polar, ringSlice } from './scale.mjs';
import { T } from './axis.mjs';
import { fitText, wrapText } from './measure.mjs';
import { FULL, TAU, angle, clock, minuteOf, dayPlan, joined, stateOf, fitsIn } from './wheel-day.mjs';

const GAP = 2, BAR = 4, SPRITE = new URL('../icons/sprite.svg', import.meta.url).href;
const CHECK = 'M-4.6 .3-1.5 3.4 4.7-3.3', MOON = 'M1.6-6A6 6 0 1 0 6 1.9 5 5 0 0 1 1.6-6Z';

/* ---- 顏色 ---- */

// 給的顏色有濃有淡：分類的粉彩直接當底、另外算一道看得清楚的色條；很濃的顏色反過來，拿它當色條、底調淡
export function eventTones(theme) {
  const dark = theme.tone === 'dark', S = parseColor(theme.surface), fade = (c, t) => toHex(mix(S, c, t));
  return (color) => {
    const c = parseColor(color || theme.accent2), [L, C, H] = toLch(c), pale = dark ? L < 0.5 : L > 0.84 && C < 0.09;
    const fill = pale ? c : mix(S, c, dark ? 0.36 : 0.32), bar = pale ? fromLch(dark ? 0.74 : 0.65, C < 0.02 ? C : clamp(C * 2.2, 0.07, 0.13), H) : c;
    return { fill: toHex(fill), bar: toHex(bar), doneFill: fade(fill, dark ? 0.5 : 0.42), doneBar: fade(bar, 0.42) };
  };
}
const colorOf = (item, ctx) => (item.color ? ctx.color({ color: item.color }) : '');

/* ---- 字 ---- */

// 標題要整個放得進去才寫；放不進去就留白，旁邊的清單有完整名稱。換行後有一行只剩一個字也不寫，那樣很難讀
function titleSpot(ctx, title, box, px) {
  const W = (t) => ctx.width(t, px, 500), full = W(title), lh = px + 2.5, mid = (box.a0 + box.a1) / 2, bare = (t) => t.replace(/\s/g, '').length;
  for (const n of [1, 2, 3]) {
    const lines = n === 1 ? [title] : wrapText(title, full / n + px * 0.7, W, n);
    if (n > 1 && (lines.length < 2 || bare(lines.join('')) < bare(title) || lines.some((l) => l.endsWith('…') || bare(l) < 2))) continue;
    const w = Math.max(...lines.map(W)), h = lines.length * lh;
    for (const k of [0.5, 0.58, 0.42, 0.66, 0.74]) { const [x, y] = polar(0, 0, box.r0 + (box.r1 - box.r0) * k, mid); if (fitsIn(x, y, w, h, { ...box, pad: 4 })) return { lines, x, y: y - h / 2 + px * 0.92, lh }; }
  }
  return null;
}
const badgeSpot = (box, size, ks) => { const mid = (box.a0 + box.a1) / 2; for (const k of ks) { const [x, y] = polar(0, 0, box.r0 + (box.r1 - box.r0) * k, mid); if (fitsIn(x, y, size, size, { ...box, pad: 2 })) return { x, y, k }; } return null; };

// 指針壓在這段上時，只用比較寬的那一邊寫字
function besideHand(box, now) {
  const a = now == null ? null : angle(now), k = a == null ? -1 : (a - box.a0 + TAU) % TAU, span = box.a1 - box.a0;
  if (k < 0 || k > span) return box;
  return k > span / 2 ? { ...box, a1: box.a0 + k - 0.03 } : { ...box, a0: box.a0 + k + 0.03 };
}

function Words({ ctx, g, box: whole, item, done, ink, now }) {
  const box = besideHand(whole, now), px = ctx.fs, both = done && badgeSpot(box, 13, [0.86, 0.78]), text = titleSpot(ctx, item.title || '', both ? { ...box, r1: box.r0 + (box.r1 - box.r0) * both.k - 7 } : box, px);
  const mark = done && (text && both ? both : !text && badgeSpot(box, 13, [0.5, 0.62, 0.74, 0.84])), icon = !text && !done && item.icon && badgeSpot(box, 17, [0.5, 0.62, 0.74, 0.82]);
  return html`${mark && html`<path class="cht-check" d=${CHECK} style=${{ stroke: ink }} transform=${`translate(${f2(g.cx + mark.x)},${f2(g.cy + mark.y)})`} />`}
    ${text && html`<g style=${{ fill: ink }}>${text.lines.map((l, i) => html`<text key=${i} class="cht-t in nm" x=${f2(g.cx + text.x)} y=${f2(g.cy + text.y + i * text.lh)} text-anchor="middle">${l}</text>`)}</g>`}
    ${icon && html`<svg class="cht-ic" x=${f2(g.cx + icon.x - 8.5)} y=${f2(g.cy + icon.y - 8.5)} width="17" height="17" style=${{ width: '17px', height: '17px', color: ink }}><use href=${SPRITE + '#' + item.icon} /></svg>`}`;
}

/* ---- 整張 ---- */

function geometry(W, H, fs) {
  const margin = Math.ceil(fs * 0.95) + 11, R = Math.max(40, Math.min(W / 2 - margin, H / 2 - margin));
  return { cx: W / 2, cy: H / 2, R, r0: clamp(fs * 4.6, R * 0.48, R * 0.6) };
}

const Dial = ({ ctx, g }) => html`<g>${[0, 3, 6, 9, 12, 15, 18, 21].map((h) => { const [x, y] = polar(g.cx, g.cy, g.R + 9 + ctx.fs * 0.45, angle(h * 60)); return html`<${T} key=${h} x=${x} y=${y + ctx.fs * 0.36} a="middle" c=${h % 6 ? 'n' : 'n main'}>${h}<//>`; })}</g>`;

// 現在：一條細線穿過圓環，外面加一圈底色才不會和行程黏在一起
function Hand({ g, now }) {
  const a = angle(now), [x0, y0] = polar(g.cx, g.cy, g.r0 - 6, a), [x1, y1] = polar(g.cx, g.cy, g.R + 3, a), d = `M${f2(x0)},${f2(y0)}L${f2(x1)},${f2(y1)}`;
  return html`<g class="cht-hand"><path class="halo" d=${d} /><path d=${d} /><circle cx=${f2(x0)} cy=${f2(y0)} r="4.5" /></g>`;
}

const spanText = (s) => (s.len ? `${clock(s.start)} 到 ${clock(s.start + s.len > FULL ? s.start + s.len - FULL : s.start + s.len)}` : clock(s.start));
const STATE = { done: '完成', now: '進行中', past: '時間過了，還沒完成', next: '' };
const soon = (s, now) => (now == null || s.start <= now ? '' : `${duration(s.start - now)}後開始`);

// 每段行程在圖上的位置與顏色；同時間有好幾件時分成內外幾層
function layout(ctx, g, plan, now) {
  const tones = eventTones(ctx.theme), thick = g.R - g.r0;
  return plan.slices.map((s) => {
    const w = thick / s.lanes, r1 = g.R - s.lane * w, state = stateOf(s, now), q = { s, id: s.id, state, tone: tones(colorOf(s.item, ctx)), r0: s.lane === s.lanes - 1 ? g.r0 : r1 - w + 1.5, r1, a0: angle(s.start), a1: angle(s.start + s.len) };
    return s.len ? { ...q, face: ringSlice(g.cx, g.cy, q.r0, r1, q.a0, q.a1, { gap: s.len >= FULL ? 0 : GAP, corner: 3 }) } : { ...q, pin: polar(g.cx, g.cy, g.R - 9, q.a0) };
  });
}

function Segment({ ctx, g, q, now, chosen }) {
  const done = q.state === 'done', fill = done ? q.tone.doneFill : q.tone.fill, gap = q.s.len >= FULL ? 0 : GAP;
  return html`<g class="cht-seg"><path d=${q.face} fill=${fill} /><path d=${ringSlice(g.cx, g.cy, q.r1 - BAR, q.r1, q.a0, q.a1, { gap, corner: 2 })} fill=${done ? q.tone.doneBar : q.tone.bar} />
    <${Words} ctx=${ctx} g=${g} box=${{ ...q, r1: q.r1 - BAR }} item=${q.s.item} done=${done} ink=${done ? 'var(--cht-ink-2)' : inkFor(fill)} now=${now} />${chosen && html`<path class="cht-chosen" d=${q.face} />`}</g>`;
}

// 點到哪一段；很短的行程本身不好點，旁邊幾像素也算
function finder(g, marks, spots) {
  return (x, y, by) => {
    const slack = by === 'touch' ? 18 : 10, dx = x - g.cx, dy = y - g.cy, r = Math.hypot(dx, dy), a = Math.atan2(dx, -dy);
    const pin = marks.find((q) => q.pin && Math.hypot(x - q.pin[0], y - q.pin[1]) < Math.max(9, slack * 0.7));
    if (pin) return pin.id;
    let best = null, near = slack;
    for (const q of marks) {
      if (q.pin || r < q.r0 - 2 || r > q.r1 + 4) continue;
      const mid = (q.a0 + q.a1) / 2, half = (q.a1 - q.a0) / 2, off = Math.abs(((a - mid + TAU * 2.5) % TAU) - Math.PI), far = off <= half ? 0 : (off - half) * r;
      if (far === 0) return q.id;
      if (half * 2 * r < 26 && far < near) { near = far; best = q.id; }
    }
    if (best != null || r < g.r0 || r > g.R + 6) return best;
    const m = (((a + TAU) % TAU) / TAU) * FULL;
    return spots.find((q) => q.free && m >= q.free.start && m < q.free.start + q.free.len)?.key ?? null;
  };
}

function draw(ctx, d) {
  const { plan, now, p } = d, g = geometry(ctx.W, ctx.H, ctx.fs), marks = layout(ctx, g, plan, now), { r0, R } = g;
  const spots = [...marks.map((q) => ({ key: q.id, start: q.s.start, slice: q })), ...plan.free.filter((f) => f.len >= 5).map((f) => ({ key: 'free:' + f.start, start: f.start, free: f }))].sort((a, b) => a.start - b.start || (a.free ? 1 : -1)), byKey = new Map(spots.map((q) => [q.key, q]));
  const coming = plan.slices.filter((s) => ['now', 'next'].includes(stateOf(s, now))), current = coming.find((s) => stateOf(s, now) === 'now') || coming[0];
  const run = (f, inset = 0) => ringSlice(g.cx, g.cy, r0 + inset, R - inset, angle(f.start), angle(f.start + f.len), { gap: f.len >= FULL ? 0 : GAP + inset * 2, corner: 3 });
  return {
    keys: spots.map((q) => q.key), first: current?.id ?? spots[0]?.key, hit: finder(g, marks, spots),
    svg: html`<${Dial} ctx=${ctx} g=${g} /><g class="cht-fade">
        ${joined(plan.free).map((f) => html`<path key=${'f' + f.start} class="cht-track" d=${run(f)} />`)}
        ${joined(plan.rest).map((f) => html`<g key=${'r' + f.start}><path class="cht-asleep" d=${run(f, 0.5)} />${f.len >= 60 && html`<path d=${MOON} class="cht-moon" transform=${`translate(${polar(g.cx, g.cy, (R + r0) / 2, angle(f.start + f.len / 2)).map(f2).join()})`} />`}</g>`)}
        ${marks.filter((q) => q.face).map((q) => html`<${Segment} key=${q.id} ctx=${ctx} g=${g} q=${q} now=${now} chosen=${p.selected != null && String(p.selected) === q.id} />`)}
        ${marks.filter((q) => q.pin).map((q) => html`<circle key=${q.id} class="cht-dot" cx=${f2(q.pin[0])} cy=${f2(q.pin[1])} r="5.5" fill=${q.state === 'done' ? q.tone.doneBar : q.tone.bar} />`)}
      </g>${now != null && html`<${Hand} g=${g} now=${now} />`}<${Centre} ctx=${ctx} g=${g} plan=${plan} now=${now} current=${current} />`,
    focus(key) {
      const q = byKey.get(key);
      if (!q) return null;
      if (q.free) {
        const f = q.free, [x, y] = polar(g.cx, g.cy, (r0 + R) / 2, angle(f.start + f.len / 2));
        return { x, y: y - 6, below: 26, title: '空著', rows: [{ name: spanText(f), value: duration(f.len) }], note: p.onPick ? '點一下，放一件事進來' : '', text: `空著，${spanText(f)}，${duration(f.len)}`, datum: { kind: 'free', start: clock(f.start), end: clock(f.start + f.len), minutes: f.len }, over: html`<path class="cht-pick soft" d=${run(f, 1)} />` };
      }
      const { s, state, tone, pin, face } = q.slice, [x, y] = pin || polar(g.cx, g.cy, (q.slice.r0 + q.slice.r1) / 2, (q.slice.a0 + q.slice.a1) / 2), note = [STATE[state], state === 'next' ? soon(s, now) : ''].filter(Boolean).join(''), name = s.item.title || '沒有名稱', long = s.len ? duration(s.len) : '';
      return { x, y: y - 6, below: 26, title: name, rows: [{ color: tone.bar, name: spanText(s), value: long }], note, text: [name, spanText(s), long, note].filter(Boolean).join('，'), datum: s.item, over: face ? html`<path class="cht-pick" d=${face} />` : html`<circle class="cht-pick" cx=${f2(x)} cy=${f2(y)} r="8" />` };
    }
  };
}

// 中間：現在幾點、正在做什麼（或接下來）；不看今天時改寫做完幾件
function Centre({ ctx, g, plan, now, current }) {
  const { fs } = ctx, r = g.r0 - 10, n = plan.slices.length, done = plan.slices.filter((s) => s.item.done).length, doing = current && stateOf(current, now) === 'now';
  if (now == null && !n) return html`<${T} x=${g.cx} y=${g.cy + fs * 0.36} a="middle">還沒有行程<//>`;
  const big = now != null ? clock(now) : `${done}/${n}`, small = now == null ? '件完成' : !n ? '還沒有行程' : doing ? current.item.title || '進行中' : current ? `接著 ${clock(current.start)}` : done === n ? '都完成了' : '今天沒有了', px = clamp((r * 1.66) / Math.max(0.1, ctx.hero(big, 100) / 100), 14, 30);
  return html`<g class="cht-fade"><text class="cht-big" x=${f2(g.cx)} y=${f2(g.cy + px * 0.16)} text-anchor="middle" style=${{ fontSize: f2(px) + 'px' }}>${big}</text><${T} x=${g.cx} y=${g.cy + px * 0.16 + fs + 4} a="middle" c=${doing ? 'name' : ''}>${fitText(small, 2 * Math.sqrt(Math.max(1, r ** 2 - (px * 0.16 + fs * 0.8) ** 2)), ctx.width)}<//></g>`;
}

/** 旁邊的清單：完整名稱與時間，環上太窄寫不下字的時候靠它 */
function List({ ctx, d }) {
  const { plan, now, p } = d, { active } = ctx, [all, show] = useState(false), many = plan.slices.length > 9, rows = many && !all ? plan.slices.slice(0, 8) : plan.slices, tones = eventTones(ctx.theme), on = active.value?.key;
  return html`<ul class="cht-list cht-day" aria-label="這天的行程">${rows.map((s) => {
    const state = stateOf(s, now), tone = tones(colorOf(s.item, ctx));
    return html`<li key=${s.id}><button type="button" class=${'cht-item' + (on === s.id ? ' on' : '')} data-state=${state} onClick=${(e) => { active.value = { key: s.id, by: 'touch' }; p.onPick?.(s.item, e); }}
      onPointerEnter=${(e) => { if (e.pointerType === 'mouse') active.value = { key: s.id, by: 'mouse' }; }} onPointerLeave=${(e) => { if (e.pointerType === 'mouse') active.value = null; }}>
      <span class="tm">${clock(s.start)}</span><i class="bar" style=${{ background: state === 'done' ? tone.doneBar : tone.bar }} />
      <span class="nm">${s.item.title || '沒有名稱'}</span>${state === 'done' ? html`<svg class="cht-ok" width="14" height="14" viewBox="-7 -7 14 14" role="img" aria-label="完成"><path class="cht-check" d=${CHECK} /></svg>` : html`<span class="vl">${state === 'now' ? '進行中' : s.len ? duration(s.len, true) : ''}</span>`}</button></li>`;
  })}${many && html`<li><button type="button" class="cht-more flat" onClick=${() => show(!all)}>${all ? '收起' : `還有 ${plan.slices.length - 8} 件`}</button></li>`}</ul>`;
}

const minuteNow = () => { const t = new Date(); return t.getHours() * 60 + t.getMinutes(); };
// 沒指定 now 就跟著時鐘走，每分鐘動一次；切回這個分頁時立刻補上
function useNow(fixed) {
  const auto = fixed === undefined || fixed === true, [m, set] = useState(minuteNow);
  useEffect(() => {
    if (!auto) return undefined;
    let t = 0;
    const tick = () => { clearTimeout(t); set(minuteNow()); t = setTimeout(tick, 60050 - (Date.now() % 60000)); };
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', tick); };
  }, [auto]);
  return auto ? m : fixed === false || fixed === null ? null : minuteOf(fixed);
}

const planOf = (p) => { const items = p.items || p.data; return useMemo(() => dayPlan(items, p.sleep), [items, p.sleep?.start, p.sleep?.end]); };

/** 一天 24 小時。用法見 index.mjs。 */
export const WheelChart = memo((p) => {
  const plan = planOf(p), now = useNow(p.now), d = { plan, now, p }, n = plan.slices.length, done = plan.slices.filter((s) => s.item.done).length;
  const said = n ? `${n} 件，完成 ${done} 件；空著 ${duration(sum(plan.free.map((f) => f.len)))}` : `整天都空著`, loose = plan.loose.length ? `有 ${plan.loose.length} 件沒有時間，沒有畫進來` : '', rows = [...plan.slices.map((s) => [s.start, s.item.title || '沒有名稱', s, STATE[stateOf(s, now)] || '還沒開始']), ...plan.free.map((f) => [f.start, '空著', f, ''])].sort((a, b) => a[0] - b[0]);
  const list = p.list !== false && n > 0, wide = (W) => (!list || W < 500 ? 0 : clamp(Math.round(W * 0.42), 200, 360));
  return html`<${Frame} p=${p} kind="wheel" name="一天 24 小時" empty=${!Array.isArray(p.items || p.data)} height=${(W) => clamp(W, 200, 340)} note=${[p.summary === false ? '' : said, loose].filter(Boolean).join('；')}
    draw=${(ctx) => draw(ctx, d)} aside=${list ? { width: wide, main: 380, view: (ctx) => html`<${List} ctx=${ctx} d=${d} />` } : undefined}
    table=${() => ({ head: ['開始', '名稱', '結束', '長度', '狀態'], rows: rows.map(([m, name, s, state]) => [clock(m), name, s.len ? spanText(s).slice(-5) : '', s.len ? duration(s.len) : '', state]), raw: rows.map(([m, name, s, state]) => [clock(m), name, s.len ? spanText(s).slice(-5) : '', s.len || 0, state]) })}
    summary=${[said, now == null ? '' : `現在 ${clock(now)}`].filter(Boolean).join('；')} />`;
});

/** 一天的縮圖：月曆格、清單列用，位置照真正的時刻，只看忙不忙、做完多少，不能點 */
export const MiniDay = memo((p) => {
  const root = useRef(), theme = useTheme(root, p.tone), size = p.size || 40, plan = planOf(p), n = plan.slices.length, done = plan.slices.filter((s) => s.item.done).length;
  useStyles();
  const c = size / 2, R = c - 0.5, r0 = R * 0.6, tones = theme && eventTones(theme), slice = (a, len) => ringSlice(c, c, r0, R, angle(a), angle(a + len), { gap: len >= FULL ? 0 : Math.min(1.4, size / 34), corner: 1 });
  const color = (s) => { const t = tones(s.item.color ? paint(theme, s.item.color, root.current) : ''); return s.item.done ? t.doneBar : t.bar; };
  return html`<span class=${'cht cht-mini ' + (p.class || '')} ref=${root} role="img" aria-label=${p.label || (n ? `${n} 件，完成 ${done} 件` : '沒有行程')} style=${{ opacity: VEIL, '--cht-track': theme?.vars['--cht-track'], width: size + 'px', height: size + 'px', ...p.style }}>
    ${theme && html`<svg class="cht-svg" width=${size} height=${size} viewBox=${`0 0 ${size} ${size}`} aria-hidden="true">
      ${[...joined(plan.free), ...joined(plan.rest)].map((f) => html`<path key=${f.start} class="cht-track" d=${slice(f.start, f.len)} />`)}
      ${plan.slices.filter((s) => s.len > 0).map((s) => html`<path key=${s.id} d=${slice(s.start, Math.max(s.len, 14))} fill=${color(s)} />`)}
      ${n > 0 && done === n && size >= 24 && html`<path class="cht-check" d=${CHECK} transform=${`translate(${c},${c}) scale(${f2(size / 40)})`} />`}</svg>`}</span>`;
});
