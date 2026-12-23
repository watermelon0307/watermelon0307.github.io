// 調四個角：拖角或拖邊，手指旁邊有放大鏡。
import { html, useState, useRef, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { Btn, IconBtn, Spinner, toast } from '../../core/ui.mjs';
import { toCanvas } from '../../ocr/image.mjs';
import { Loupe } from '../capture/loupe.mjs';
import { convex, order } from './geometry.mjs';
import { findIn, WHOLE } from './work.mjs';

const NAMES = ['左上角', '右上角', '右下角', '左下角'],
  clamp = (v) => Math.max(0, Math.min(1, v));
export function Corners({ page, onDone, onCancel }) {
  const [src, setSrc] = useState(null),
    [q, setQ] = useState(page.quad || WHOLE),
    [room, setRoom] = useState({ w: 0, h: 0 }),
    [hold, setHold] = useState(null),
    box = useRef(),
    cv = useRef(),
    drag = useRef(null),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    toCanvas(page.raw, { max: 2400, ground: '#fff' }).then(
      (r) => on && setSrc(r.canvas),
      (e) => {
        toast(e.message, { tone: 'bad' });
        onCancel();
      },
    );
    return () => {
      on = false;
    };
  }, [page.id]);
  useLayoutEffect(() => {
    const el = box.current,
      ro = new ResizeObserver(() => setRoom({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const pad = 26,
    k = src ? Math.min((room.w - pad * 2) / src.width, (room.h - pad * 2) / src.height) : 0,
    W = src ? src.width * k : 0,
    H = src ? src.height * k : 0,
    X = (room.w - W) / 2,
    Y = (room.h - H) / 2,
    at = ([x, y]) => [X + x * W, Y + y * H];
  useLayoutEffect(() => {
    const c = cv.current;
    if (!c || !src || k <= 0) return;
    const r = Math.min(2, devicePixelRatio || 1);
    c.width = Math.max(1, Math.round(W * r));
    c.height = Math.max(1, Math.round(H * r));
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  }, [src, W, H]);
  const mids = q.map((p, i) => {
      const n = q[(i + 1) % 4];
      return [(p[0] + n[0]) / 2, (p[1] + n[1]) / 2];
    }),
    spot = (e) => {
      const r = box.current.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
  const down = (e) => {
    const p = spot(e),
      near = (l) =>
        l.map((v, i) => ({ i, d: Math.hypot(at(v)[0] - p[0], at(v)[1] - p[1]) })).sort((a, b) => a.d - b.d)[0],
      c = near(q),
      m = near(mids),
      pick = c.d < 54 && c.d < m.d * 1.6 ? { i: c.i } : m.d < 44 ? { i: m.i, side: true } : null;
    if (!pick) return;
    e.preventDefault();
    box.current.setPointerCapture?.(e.pointerId);
    drag.current = { ...pick, p, from: q };
    move(e);
  };
  const move = (e) => {
      const d = drag.current;
      if (!d) return;
      const p = spot(e),
        dx = (p[0] - d.p[0]) / W,
        dy = (p[1] - d.p[1]) / H,
        n = d.from.map((v) => [...v]);
      let show;
      if (d.side) {
        const j = (d.i + 1) % 4,
          a = at(d.from[d.i]),
          b = at(d.from[j]),
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
          nx = -(b[1] - a[1]) / l,
          ny = (b[0] - a[0]) / l,
          s = (p[0] - d.p[0]) * nx + (p[1] - d.p[1]) * ny;
        for (const v of [d.i, j]) n[v] = [clamp(d.from[v][0] + (s * nx) / W), clamp(d.from[v][1] + (s * ny) / H)];
        show = [(n[d.i][0] + n[j][0]) / 2, (n[d.i][1] + n[j][1]) / 2];
      } else {
        n[d.i] = [clamp(d.from[d.i][0] + dx), clamp(d.from[d.i][1] + dy)];
        show = n[d.i];
      }
      if (convex(n)) setQ(n);
      setHold({ at: { x: p[0], y: p[1] }, x: show[0] * src.width, y: show[1] * src.height });
    },
    up = () => {
      drag.current = null;
      setHold(null);
    },
    nudge = (i) => (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d) return;
      e.preventDefault();
      const s = e.shiftKey ? 10 : 1,
        n = q.map((v, j) =>
          j === i ? [clamp(v[0] + (d[0] * s) / src.width), clamp(v[1] + (d[1] * s) / src.height)] : v,
        );
      if (convex(n)) setQ(n);
    };
  const auto = async () => {
      setBusy(true);
      const r = await findIn(src).catch(() => null);
      setBusy(false);
      if (r) setQ(r.quad);
      else toast('找不到紙的邊緣，拖四個角對齊就好。');
    },
    line = q
      .map((p) =>
        at(p)
          .map((n) => n.toFixed(1))
          .join(','),
      )
      .join(' ');
  return html`<div class="sc-adj"><div class="sc-table" ref=${box} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}>${
    !src
      ? html`<${Spinner} />`
      : html`<canvas ref=${cv} aria-label="原圖" style=${{ left: X + 'px', top: Y + 'px', width: W + 'px', height: H + 'px' }} /><svg aria-hidden="true"><path fill-rule="evenodd" d=${`M${X},${Y}h${W}v${H}h${-W}Z M${line.split(' ').join('L')}Z`} /><polygon points=${line} />${mids.map(
          (p, i) => {
            const [x, y] = at(p),
              a = at(q[i]),
              b = at(q[(i + 1) % 4]),
              l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
              u = [((b[0] - a[0]) / l) * 13, ((b[1] - a[1]) / l) * 13];
            return html`<line key=${i} x1=${x - u[0]} y1=${y - u[1]} x2=${x + u[0]} y2=${y + u[1]} />`;
          },
        )}</svg>
      ${q.map((p, i) => {
        const [x, y] = at(p);
        return html`<button type="button" key=${i} class="sc-dot" aria-label=${NAMES[i]} style=${{ left: x + 'px', top: y + 'px' }} onKeyDown=${nudge(i)} />`;
      })}${hold && html`<${Loupe} src=${src} px=${hold.x} py=${hold.y} at=${hold.at} room=${room} cross cells=${Math.max(24, Math.round(90 / Math.max(0.2, k)))} size=${124} />`}`
  }</div>
    <footer><${Btn} kind="plain" onClick=${onCancel}>取消</${Btn}><i /><${IconBtn} n="maximize" label="整張都要" onClick=${() => setQ(WHOLE)} /><${IconBtn} n="scan-search" label="自動找邊緣" busy=${busy} onClick=${auto} /><i /><${Btn} kind="primary" disabled=${!src} onClick=${() => onDone(order(q))}>好了</${Btn}></footer></div>`;
}
