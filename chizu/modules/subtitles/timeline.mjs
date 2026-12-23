// 時間軸：上面是刻度，中間波形，下面一塊一塊是字幕。拖中間搬動、拖兩端改長短，會吸到隔壁、播放的位置和安靜的地方。
// 手機：點一下選起來，選起來的才能拖；其他地方左右滑是捲動，兩指是縮放。
import { html, effect, useEffect, useRef } from '../../core/lib.mjs';
import { isTouch } from '../../core/ui.mjs';
import { clock } from '../media/logic.mjs';
import { cueTime } from './formats.mjs';
import { quietSpots } from '../media/engine/audio.mjs';

const RULER = 20,
  r3 = (x) => Math.round(x * 1000) / 1000,
  clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600];
export const MIN_CUE = 0.1;

/** 拖到這裡會變成什麼：不和前後句重疊，靠近就吸過去 → { t, end, snap } */
export function dragged(items, i, how, by, { snaps = [], near = 0 } = {}) {
  const x = items[i],
    lo = Math.max(0, items[i - 1]?.end <= x.t + 0.001 ? items[i - 1].end : 0),
    hi = items[i + 1]?.t >= x.end - 0.001 ? items[i + 1].t : Infinity,
    long = x.end - x.t;
  let t = x.t,
    end = x.end,
    snap = null;
  const pull = (v) => {
    let best = null;
    for (const s of snaps) {
      const d = Math.abs(s - v);
      if (d <= near && (best === null || d < Math.abs(best - v))) best = s;
    }
    return best;
  };
  if (how === 'body') {
    t = x.t + by;
    const a = pull(t),
      b = pull(t + long);
    if (a !== null && (b === null || Math.abs(a - t) <= Math.abs(b - t - long))) {
      t = a;
      snap = a;
    } else if (b !== null) {
      t = b - long;
      snap = b;
    }
    t = clamp(t, lo, Math.max(lo, hi - long));
    end = t + long;
  }
  if (how === 'start') {
    t = x.t + by;
    const a = pull(t);
    if (a !== null) {
      t = a;
      snap = a;
    }
    t = clamp(t, lo, x.end - MIN_CUE);
  }
  if (how === 'end') {
    end = x.end + by;
    const a = pull(end);
    if (a !== null) {
      end = a;
      snap = a;
    }
    end = clamp(end, x.t + MIN_CUE, hi);
  }
  return { t: r3(t), end: r3(end), snap: snap !== null && (Math.abs(snap - t) < 0.002 || Math.abs(snap - end) < 0.002) ? snap : null };
}

export function Timeline({ deck, items, sel, onSel, onMove, onAdd, onOpen, peaks, per = 25, issues, api, seconds, note }) {
  const box = useRef(),
    cv = useRef(),
    S = useRef({ from: 0, pps: 0, w: 0, h: 0, held: new Map(), drag: null, dirty: 0 }).current,
    now = useRef();
  now.current = {
    items,
    sel,
    onSel,
    onMove,
    onAdd,
    onOpen,
    peaks,
    issues,
    dur: () => Math.max(deck.dur.peek() || seconds || 0, items.at(-1)?.end || 0, 1)
  };
  const paint = () => {
    if (!S.dirty)
      S.dirty = requestAnimationFrame(() => {
        S.dirty = 0;
        draw(cv.current, S, now.current, deck, per);
      });
  };
  const least = () => Math.max(0.05, S.w / (now.current.dur() * 1.02)),
    place = (from) => {
      S.from = clamp(from, 0, Math.max(0, now.current.dur() * 1.02 - S.w / S.pps));
      paint();
    },
    zoom = (k, x = S.w / 2) => {
      const t = S.from + x / S.pps;
      S.pps = clamp(S.pps * k, least(), 500);
      place(t - x / S.pps);
    },
    show = (t, soft) => {
      const a = S.from,
        b = S.from + S.w / S.pps,
        pad = Math.min(1, (b - a) * 0.06);
      if (t < a + (soft ? 0 : pad) || t > b - pad) place(t - (b - a) * (soft ? 0.08 : 0.3));
    };
  if (api)
    api.current = {
      zoom,
      show,
      all: () => {
        S.pps = least();
        place(0);
      }
    };
  useEffect(() => {
    const el = box.current,
      ob = new ResizeObserver(() => {
        const w = el.clientWidth,
          h = el.clientHeight,
          dpr = Math.min(3, devicePixelRatio || 1);
        if (!w) return;
        const first = !S.pps;
        S.w = w;
        S.h = h;
        cv.current.width = w * dpr;
        cv.current.height = h * dpr;
        if (first) {
          S.pps = Math.max(least(), Math.min(160, w / Math.min(14, now.current.dur())));
          show(deck.t.peek());
        }
        place(S.from);
      });
    ob.observe(el);
    const look = new MutationObserver(paint);
    look.observe(document.documentElement, { attributes: true });
    return () => {
      ob.disconnect();
      look.disconnect();
      cancelAnimationFrame(S.dirty);
    };
  }, []);
  useEffect(
    () =>
      effect(() => {
        const t = deck.t.value;
        if (deck.playing.peek() && S.pps && !S.drag) show(t, true);
        paint();
      }),
    [deck]
  );
  useEffect(paint, [items, sel, peaks, issues]);
  useEffect(() => {
    const x = items.find((c) => c.id === sel);
    if (x && S.pps && !deck.playing.peek()) show(x.t);
  }, [sel]);
  useEffect(() => {
    const el = cv.current,
      wheel = (e) => {
        e.preventDefault();
        if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY * 0.0035), e.offsetX);
        else place(S.from + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / S.pps);
      };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);
  // 點到哪裡：選起來的那一塊，兩端比較好抓
  const hit = (x, y, touch) => {
    if (y < RULER) return null;
    const t = S.from + x / S.pps,
      l = now.current.items,
      reach = (touch ? 18 : 7) / S.pps,
      grab = (c) => {
        if (t < c.t - reach || t > c.end + reach) return null;
        const edge = Math.min(reach, (c.end - c.t) * 0.3);
        return Math.abs(t - c.t) < Math.max(edge, t < c.t ? reach : 0)
          ? 'start'
          : Math.abs(t - c.end) < Math.max(edge, t > c.end ? reach : 0)
            ? 'end'
            : t >= c.t && t <= c.end
              ? 'body'
              : null;
      };
    const own = l.findIndex((c) => c.id === now.current.sel);
    if (own >= 0) {
      const how = grab(l[own]);
      if (how) return { i: own, how };
    }
    const i = l.findIndex((c) => t >= c.t && t <= c.end);
    return i >= 0 && y > laneTop(S.h) - 6 ? { i, how: grab(l[i]) || 'body' } : null;
  };
  const down = (e) => {
    if (e.button > 0) return;
    const x = e.offsetX,
      y = e.offsetY,
      touch = e.pointerType !== 'mouse';
    S.held.set(e.pointerId, x);
    cv.current.setPointerCapture(e.pointerId);
    if (S.held.size === 2) {
      S.drag = { kind: 'pinch', gap: spread(S.held) };
      return;
    }
    const h = hit(x, y, touch),
      c = h && now.current.items[h.i];
    if (h && (!touch || c.id === now.current.sel)) {
      const quiet = (now.current.quiet ||= quietSpots(now.current.peaks || [], { per }).flat());
      S.drag = {
        kind: 'cue',
        ...h,
        x,
        id: c.id,
        moved: false,
        snaps: [...now.current.items.filter((z, i) => Math.abs(i - h.i) < 3 && i !== h.i).flatMap((z) => [z.t, z.end]), deck.t.peek(), ...quiet]
      };
      if (c.id !== now.current.sel) now.current.onSel(c.id, true);
      return;
    }
    S.drag = touch ? { kind: 'pan', x, from: S.from, moved: false, hit: c?.id } : { kind: 'seek', moved: false };
    if (!touch) deck.seek(S.from + x / S.pps);
  };
  const move = (e) => {
    const d = S.drag,
      x = e.offsetX;
    if (!d) {
      if (e.pointerType === 'mouse') {
        const h = hit(x, e.offsetY);
        cv.current.style.cursor = !h ? 'default' : h.how === 'body' ? 'grab' : 'ew-resize';
      }
      return;
    }
    if (S.held.has(e.pointerId)) S.held.set(e.pointerId, x);
    if (d.kind === 'pinch') {
      const g = spread(S.held);
      if (g > 8 && d.gap > 8) zoom(g / d.gap, [...S.held.values()].reduce((a, b) => a + b, 0) / S.held.size);
      d.gap = g;
      return;
    }
    if (d.kind === 'pan') {
      if (Math.abs(x - d.x) > 5) d.moved = true;
      if (d.moved) place(d.from - (x - d.x) / S.pps);
      return;
    }
    if (d.kind === 'seek') {
      deck.seek(S.from + x / S.pps);
      return;
    }
    if (!d.moved && Math.abs(x - d.x) < 4) return;
    d.moved = true;
    if (d.how === 'body') cv.current.style.cursor = 'grabbing';
    if (x < 24) place(S.from - 8 / S.pps);
    else if (x > S.w - 24) place(S.from + 8 / S.pps);
    d.next = dragged(now.current.items, d.i, d.how, (x - d.x) / S.pps, { snaps: e.altKey ? [] : d.snaps, near: 8 / S.pps });
    paint();
  };
  const up = (e) => {
    S.held.delete(e.pointerId);
    const d = S.drag;
    if (!d) return;
    if (d.kind === 'pinch') {
      if (!S.held.size) S.drag = null;
      return;
    }
    S.drag = null;
    if (d.kind === 'cue' && d.next) {
      now.current.onMove(d.id, { t: d.next.t, end: d.next.end });
    } else if (d.kind === 'pan' && !d.moved && e.type === 'pointerup') {
      if (d.hit) now.current.onSel(d.hit, true);
      else deck.seek(S.from + e.offsetX / S.pps);
    }
    paint();
  };
  const twice = (e) => {
    const h = hit(e.offsetX, e.offsetY, false);
    if (h) onOpen?.(items[h.i].id);
    else if (e.offsetY > RULER) onAdd?.(S.from + e.offsetX / S.pps);
  };
  return html`<div class="sbt-line" ref=${box}><canvas ref=${cv} role="img" aria-label=${`時間軸，${items.length} 句字幕。用右邊的清單可以改每一句的時間`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onDblClick=${twice} />${note && html`<small>${note}</small>`}</div>`;
}
const spread = (m) => {
    const v = [...m.values()];
    return Math.abs(v[0] - (v[1] ?? v[0]));
  },
  laneTop = (h) => h - Math.min(54, Math.max(38, h * 0.38)) - 6;

function draw(c, S, { items, sel, peaks, issues, dur }, deck, per) {
  if (!c || !S.pps) return;
  const g = c.getContext('2d'),
    dpr = c.width / S.w,
    { w, h, pps, from } = S,
    css = getComputedStyle(c),
    v = (n) => css.getPropertyValue(n).trim(),
    X = (t) => (t - from) * pps,
    to = from + w / pps,
    ink = v('--ink'),
    dim = v('--ink-3'),
    top = laneTop(h),
    lane = h - top - 6;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  g.textBaseline = 'middle';
  const step = STEPS.find((s) => s * pps > 74) || 7200,
    end = dur();
  g.font = `500 11px ${v('--f-num')}`;
  g.fillStyle = dim;
  for (let t = Math.floor(from / step) * step; t <= Math.min(to, end); t += step) {
    g.globalAlpha = 0.5;
    g.fillRect(Math.round(X(t)), RULER - 5, 1, 5);
    g.globalAlpha = 1;
    g.fillText(step < 1 ? cueTime(t, 1) : clock(t), X(t) + 4, RULER / 2);
  }
  if (peaks?.length) {
    const mid = (RULER + 6 + top - 6) / 2,
      amp = (top - RULER - 14) / 2,
      bar = Math.max(2, Math.ceil(pps / per) > 3 ? Math.ceil(pps / per) : 3);
    g.fillStyle = v('--taro');
    g.globalAlpha = 0.55;
    for (let x = -((from * pps) % bar); x < w; x += bar) {
      const a = Math.floor((from + x / pps) * per),
        b = Math.max(a + 1, Math.floor((from + (x + bar) / pps) * per));
      let m = 0;
      for (let i = Math.max(0, a); i < b && i < peaks.length; i++) if (peaks[i] > m) m = peaks[i];
      const y = Math.max(0.6, (m / 255) * amp);
      if (from + x / pps < end) g.fillRect(x, mid - y, bar - 1, y * 2);
    }
    g.globalAlpha = 1;
  }
  const d = S.drag?.kind === 'cue' ? S.drag : null,
    soft = v('--accent-soft'),
    line = v('--accent-line'),
    full = v('--accent'),
    text = v('--accent-ink'),
    bad = v('--bad');
  let i = items.findIndex((x) => x.end >= from);
  if (i > 0) i--;
  for (; i >= 0 && i < items.length; i++) {
    const x = d?.next && d.id === items[i].id ? { ...items[i], ...d.next } : items[i];
    if (x.t > to) break;
    const on = x.id === sel,
      a = X(x.t) + 0.5,
      W = Math.max(2, (x.end - x.t) * pps - 1);
    g.beginPath();
    g.roundRect ? g.roundRect(a, top, W, lane, Math.min(7, W / 2)) : g.rect(a, top, W, lane);
    g.fillStyle = on ? full : soft;
    g.fill();
    if (on) {
      g.strokeStyle = line;
      g.lineWidth = 1.5;
      g.stroke();
    }
    if (W > 22) {
      g.save();
      g.clip();
      g.fillStyle = on ? text : ink;
      g.font = `500 12.5px ${v('--f-ui')}`;
      const two = x.tr && lane > 40,
        s = x.text.replace(/\n/g, ' ');
      g.fillText(s, a + 9, top + (two ? lane * 0.32 : lane / 2));
      if (two) {
        g.globalAlpha = 0.72;
        g.font = `400 11.5px ${v('--f-ui')}`;
        g.fillText(x.tr.replace(/\n/g, ' '), a + 9, top + lane * 0.7);
        g.globalAlpha = 1;
      }
      g.restore();
    }
    if (on && W > 16) {
      g.fillStyle = line;
      g.fillRect(a + 3, top + lane * 0.3, 2, lane * 0.4);
      g.fillRect(a + W - 5, top + lane * 0.3, 2, lane * 0.4);
    }
    if (issues?.[i]?.length && !on) {
      g.fillStyle = bad;
      g.beginPath();
      g.arc(a + W - 7, top + 7, 2.6, 0, 7);
      g.fill();
    }
  }
  if (d?.next) {
    const at = d.how === 'end' ? d.next.end : d.next.t,
      s = d.how === 'body' ? `${cueTime(d.next.t, 2)} – ${cueTime(d.next.end, 2)}` : cueTime(at, 2);
    if (d.next.snap !== null) {
      g.fillStyle = v('--info');
      g.fillRect(X(d.next.snap) - 0.5, RULER, 1.5, h - RULER);
    }
    g.font = `500 12px ${v('--f-num')}`;
    const tw = g.measureText(s).width + 16,
      tx = clamp(X(at) - tw / 2, 2, w - tw - 2);
    g.fillStyle = v('--pop');
    g.beginPath();
    g.roundRect ? g.roundRect(tx, top - 30, tw, 24, 6) : g.rect(tx, top - 30, tw, 24);
    g.fill();
    g.fillStyle = v('--pop-ink');
    g.fillText(s, tx + 8, top - 18);
  }
  const p = X(deck.t.peek());
  if (p > -8 && p < w + 8) {
    g.fillStyle = ink;
    g.fillRect(p - 1, 6, 2, h - 8);
    g.beginPath();
    g.moveTo(p - 6, 3);
    g.lineTo(p + 6, 3);
    g.lineTo(p + 6, 9);
    g.lineTo(p, 15);
    g.lineTo(p - 6, 9);
    g.fill();
  }
}
