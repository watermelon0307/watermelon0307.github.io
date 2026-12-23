// 標註：圖放中間，工具在下面。畫了就存，離開不用按儲存；按「完成」再選要拿去哪裡。
import { html, useState, useRef, useEffect, useLayoutEffect, useMemo } from '../../core/lib.mjs';
import {
  Page,
  Btn,
  IconBtn,
  Icon,
  Seg,
  EditText,
  Spinner,
  Empty,
  toast,
  copyText,
  menu,
  cx,
  isTouch,
  useHotkey,
  useLatest,
} from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { shortId } from '../../core/id.mjs';
import { usePane, useBare } from '../../core/router.mjs';
import { toHsl, rgbOf, inkOn } from '../../core/color.mjs';
import { toCanvas } from '../../ocr/image.mjs';
import * as M from './marks.mjs';
import { paintMarks, paintMark, fitText, fontsFor, flatten } from './paint.mjs';
import { Loupe, hexAt } from './loupe.mjs';
import { asShot, keepShot, noteState } from './data.mjs';

const TOOLS = [
  ['move', '選取', 'mouse-pointer-2', 'v'],
  ['crop', '裁切', 'crop', 'c'],
  ['arrow', '箭頭', 'arrow-up-right', 'a'],
  ['rect', '方框', 'square', 'r'],
  ['text', '文字', 'type', 't'],
  ['marker', '螢光筆', 'highlighter', 'h'],
  ['pen', '手繪', 'pencil', 'p'],
  ['mosaic', '馬賽克', 'grid-3x3', 'm'],
  ['step', '數字', 'list-ordered', 'n'],
  ['size', '尺寸', 'ruler', 's'],
  ['lens', '放大鏡', 'zoom-in', 'z'],
  ['color', '取色', 'pipette', 'i'],
].map(([id, name, icon, key]) => ({ id, name, icon, key }));
const LOOK = { color: '#e5484d', size: 'm', shape: 'rect', fill: false, bg: false, how: 'blocks', z: 2, hi: '#ffd66b' },
  SIZES = [
    { v: 's', label: '細' },
    { v: 'm', label: '中' },
    { v: 'l', label: '粗' },
  ],
  WORDS = [
    { v: 's', label: '小' },
    { v: 'm', label: '中' },
    { v: 'l', label: '大' },
  ];
const formsOf = (hex) => {
  const [r, g, b] = rgbOf(hex).map((v) => Math.round(v * 255)),
    [h, s, l] = toHsl(hex);
  return [hex.toUpperCase(), `rgb(${r}, ${g}, ${b})`, `hsl(${h}, ${s}%, ${l}%)`];
};

function Dots({ value, onChange }) {
  return html`<span class="cp-dots" role="radiogroup" aria-label="顏色">${M.COLORS.map((c) => html`<button type="button" key=${c.v} role="radio" aria-checked=${value === c.v} aria-label=${c.label} class=${value === c.v ? 'is-on' : ''} style=${{ '--c': c.v }} onClick=${() => onChange(c.v)} />`)}</span>`;
}
/** 工具的細項：顏色、粗細…。選到畫好的標註時，改的就是那一個 */
function Options({ t, look, put, picked, onDrop, onCopy }) {
  const color = t === 'marker' ? look.hi : look.color,
    solid = t === 'mosaic' && look.how === 'solid',
    set = (c) => put(t === 'marker' ? { hi: c, color: c } : { color: c });
  return html`${
    ['rect', 'oval', 'line'].includes(t) &&
    html`<${Seg} size="s" label="形狀" value=${picked ? t : look.shape} options=${[
      { v: 'rect', icon: 'square', title: '方框' },
      { v: 'oval', icon: 'circle', title: '圓框' },
      { v: 'line', icon: 'slash', title: '直線' },
    ].filter(
      (o) => !picked || o.v === t || (t !== 'line' && o.v !== 'line'),
    )} onChange=${(shape) => put(picked ? { t: shape } : { shape })} />`
  }
    ${
      t === 'mosaic' &&
      html`<${Seg} size="s" label="怎麼蓋" value=${look.how} options=${[
        { v: 'blocks', label: '格子' },
        { v: 'solid', label: '塗滿' },
      ]} onChange=${(how) => put({ how })} />`
    }
    ${(t !== 'mosaic' || solid) && html`<${Dots} value=${color} onChange=${set} />`}
    ${t === 'lens' ? html`<${Seg} size="s" label="放大幾倍" value=${look.z} options=${[1.5, 2, 3, 4].map((v) => ({ v, label: v + '×' }))} onChange=${(z) => put({ z })} />` : !solid && html`<${Seg} size="s" label="大小" value=${look.size} options=${t === 'text' || t === 'step' || t === 'mosaic' ? WORDS : SIZES} onChange=${(size) => put({ size })} />`}
    ${['rect', 'oval'].includes(picked ? t : t === 'rect' ? look.shape : '') && html`<${IconBtn} n="droplet" size="s" label="裡面上色" on=${!!look.fill} onClick=${() => put({ fill: !look.fill })} />`}${t === 'text' && html`<${IconBtn} n="case-sensitive" size="s" label="加底色" on=${!!look.bg} onClick=${() => put({ bg: !look.bg })} />`}
    ${picked && html`<i class="cp-gap" /><${IconBtn} n="copy-plus" size="s" label="再畫一個一樣的" onClick=${onCopy} /><${IconBtn} n="trash-2" size="s" label="刪掉" onClick=${onDrop} />`}`;
}

export default function Editor({ shot: id }) {
  const pane = usePane(),
    [doc, setDoc] = useState(null),
    [bad, setBad] = useState('');
  useBare();
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const o = await asShot(id),
          { canvas } = await toCanvas(o.shot.raw, { max: 12000 }),
          pic = await createImageBitmap(canvas).catch(() => canvas),
          u = o.shot.u || M.unitOf(canvas.width, canvas.height),
          marks = o.shot.marks || [];
        await fontsFor(marks, u);
        if (live) setDoc({ id: o.id, src: canvas, pic, u, start: { marks, crop: o.shot.crop || null } });
      } catch (e) {
        if (live) setBad(e.message);
      }
    })();
    return () => {
      live = false;
    };
  }, [id]);
  if (bad)
    return html`<${Page} title="打不開" back=${() => pane.go('#/capture')}><${Empty} icon="image-off" title=${bad} action=${html`<${Btn} onClick=${() => pane.go('#/capture')}>回截圖</${Btn}>`} /></${Page}>`;
  if (!doc)
    return html`<${Page} title=" " class="cp-page" back=${() => pane.go('#/capture')} flush wide><div class="cp-wait"><${Spinner} /></div></${Page}>`;
  return html`<${Board} key=${doc.id} doc=${doc} />`;
}

function Board({ doc }) {
  const pane = usePane(),
    o = store.get(doc.id),
    W = doc.src.width,
    H = doc.src.height,
    full = { x: 0, y: 0, w: W, h: H },
    box = useRef(),
    cv = useRef(),
    ta = useRef();
  const [hist, setHist] = useState(() => M.history(doc.start)),
    cur = M.now(hist),
    [tool, setTool] = useState(settings.peek('capture.tool', 'arrow')),
    [own, setOwn] = useState({ ...LOOK, ...settings.peek('capture.look', {}) }),
    [sel, setSel] = useState(null),
    [typing, setTyping] = useState(null),
    [crop, setCrop] = useState(null),
    [spot, setSpot] = useState(null),
    [hex, setHex] = useState(null),
    [busy, setBusy] = useState(false),
    [zoom, setZoom] = useState(1),
    [room, setRoom] = useState({ w: 0, h: 0 });
  const view = useRef({ k: 1, x: 0, y: 0, fit: 1 }),
    draft = useRef(null),
    act = useRef(null),
    fingers = useRef(new Map()),
    dirty = useRef(false),
    picked = cur.marks.find((m) => m.id === sel),
    area = tool === 'crop' ? full : cur.crop || full,
    latest = useLatest({ cur, hist, tool });
  const commit = (next) => {
      dirty.current = true;
      setHist((h) => {
        const n = M.push(h, { ...M.now(h), ...next }),
          s = M.now(n);
        noteState(doc.id, s);
        return n;
      });
    },
    go = (d) => {
      if (hist.at + d < 0 || hist.at + d >= hist.list.length) return;
      dirty.current = true;
      const n = M.step(hist, d);
      setHist(n);
      noteState(doc.id, M.now(n));
      setSel(null);
      setTyping(null);
    };
  const fix = (m) => (m.t === 'text' ? fitText(m, doc.u) : m),
    change = (mid, patch) => commit({ marks: cur.marks.map((m) => (m.id === mid ? fix({ ...m, ...patch }) : m)) });

  // ---------- 畫面 ----------
  const paint = useRef(() => {});
  paint.current = () => {
    const c = cv.current;
    if (!c) return;
    const g = c.getContext('2d'),
      r = c.width / (room.w || 1),
      { k, x, y } = view.current,
      moved = act.current?.now,
      marks = (moved ? cur.marks.map((m) => (m.id === moved.id ? moved : m)) : cur.marks).filter(
        (m) => m.id !== typing?.id,
      );
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.setTransform(k * r, 0, 0, k * r, x * r, y * r);
    g.save();
    g.beginPath();
    g.rect(area.x, area.y, area.w, area.h);
    g.clip();
    g.imageSmoothingEnabled = k * r < 4;
    g.drawImage(doc.pic, 0, 0);
    paintMarks(g, marks, doc.src, doc.u);
    if (draft.current) paintMark(g, draft.current, doc.src, doc.u);
    g.restore();
    g.setTransform(r, 0, 0, r, 0, 0);
    const at = (b) => [b.x * k + x, b.y * k + y, b.w * k, b.h * k];
    if (tool === 'crop' && crop) return frame(g, at(crop), at(full));
    const s = moved || picked;
    if (s) {
      const b = M.boundsOf(s, doc.u),
        [px, py, pw, ph] = at(b);
      g.lineWidth = 1.5;
      g.strokeStyle = '#b07a24';
      if (!M.handlesOf(s).length) {
        g.setLineDash([5, 4]);
        g.strokeRect(px - 5, py - 5, pw + 10, ph + 10);
        g.setLineDash([]);
      }
      for (const h of M.handlesOf(s)) {
        g.beginPath();
        g.arc(h.x * k + x, h.y * k + y, isTouch.peek() ? 8 : 6, 0, 7);
        g.fillStyle = '#fff';
        g.fill();
        g.stroke();
      }
    }
  };
  const tick = useRef(0),
    redraw = () => {
      cancelAnimationFrame(tick.current);
      tick.current = requestAnimationFrame(() => paint.current());
    };
  const fit = () => {
    const el = box.current;
    if (!el) return;
    const p = pane.size === 'narrow' ? 14 : 28,
      k = Math.min(
        (el.clientWidth - p * 2) / area.w,
        (el.clientHeight - p * 2) / area.h,
        pane.size === 'narrow' ? 3 : 1.6,
      ),
      v = view.current;
    v.k = v.fit = k;
    v.x = (el.clientWidth - area.w * k) / 2 - area.x * k;
    v.y = (el.clientHeight - area.h * k) / 2 - area.y * k;
    setZoom(k);
    redraw();
  };
  useLayoutEffect(() => {
    const el = box.current,
      ro = new ResizeObserver(() => {
        const r = Math.min(3, devicePixelRatio || 1),
          c = cv.current;
        c.width = Math.round(el.clientWidth * r);
        c.height = Math.round(el.clientHeight * r);
        setRoom({ w: el.clientWidth, h: el.clientHeight });
      });
    ro.observe(el);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(tick.current);
    };
  }, []);
  useLayoutEffect(fit, [room.w, room.h, area.x, area.y, area.w, area.h]);
  useLayoutEffect(redraw);
  const zoomAt = (k, sx, sy) => {
    const v = view.current,
      n = Math.max(v.fit * 0.5, Math.min(16, k));
    v.x = sx - ((sx - v.x) * n) / v.k;
    v.y = sy - ((sy - v.y) * n) / v.k;
    v.k = n;
    setZoom(n);
    redraw();
  };
  useEffect(() => {
    const el = box.current,
      w = (e) => {
        e.preventDefault();
        const r = el.getBoundingClientRect(),
          v = view.current;
        if (e.ctrlKey || e.metaKey) zoomAt(v.k * Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
        else {
          v.x -= e.deltaX;
          v.y -= e.deltaY;
          redraw();
        }
      };
    el.addEventListener('wheel', w, { passive: false });
    return () => el.removeEventListener('wheel', w);
  }, []);

  // ---------- 手勢 ----------
  // 整張都看得到時不用搬；放大時也留一角在畫面裡，圖才不會被推到不見
  const slideTo = (x, y) => {
    const v = view.current,
      keep = 60;
    v.x = Math.max(keep - (area.x + area.w) * v.k, Math.min(room.w - keep - area.x * v.k, x));
    v.y = Math.max(keep - (area.y + area.h) * v.k, Math.min(room.h - keep - area.y * v.k, y));
  };
  const inside = (v, from, len, pad) => Math.max(from + pad, Math.min(from + len - pad, v));
  const place = (e) => {
      const r = box.current.getBoundingClientRect(),
        v = view.current,
        sx = e.clientX - r.left,
        sy = e.clientY - r.top;
      return { sx, sy, x: (sx - v.x) / v.k, y: (sy - v.y) / v.k };
    },
    slack = () => (isTouch.peek() ? 16 : 7) / view.current.k;
  const grip = (list, p) =>
      list.find((h) => Math.hypot(h.x - p.x, h.y - p.y) < (isTouch.peek() ? 24 : 12) / view.current.k),
    pinch = () => {
      const [a, b] = [...fingers.current.values()];
      return { d: Math.hypot(a.sx - b.sx, a.sy - b.sy), x: (a.sx + b.sx) / 2, y: (a.sy + b.sy) / 2 };
    };
  const look = {
    color: tool === 'marker' ? own.hi : own.color,
    size: own.size,
    ...(tool === 'rect' && { fill: own.shape !== 'line' && own.fill }),
    ...(tool === 'mosaic' && { how: own.how }),
    ...(tool === 'lens' && { z: own.z }),
    ...(tool === 'text' && { bg: own.bg }),
  };
  const down = (e) => {
    if (e.button > 1 || e.target.closest('textarea')) return;
    const p = place(e);
    fingers.current.set(e.pointerId, p);
    box.current.setPointerCapture?.(e.pointerId);
    if (typing) {
      ta.current?.blur();
      act.current = null;
      return;
    }
    if (fingers.current.size === 2) {
      draft.current = null;
      const q = pinch(),
        v = view.current;
      act.current = { do: 'pinch', q, k: v.k, x: v.x, y: v.y };
      return redraw();
    }
    if (fingers.current.size > 2) return;
    const away =
      p.x < area.x - slack() ||
      p.y < area.y - slack() ||
      p.x > area.x + area.w + slack() ||
      p.y > area.y + area.h + slack();
    if (
      e.button === 1 ||
      held.current ||
      (away && !['crop', 'color'].includes(tool) && !(picked && grip(M.handlesOf(picked), p)))
    ) {
      setSel(null);
      act.current = { do: 'pan', p, x: view.current.x, y: view.current.y };
      return;
    }
    if (tool === 'color') return look2(p);
    if (tool === 'crop') {
      const h = grip(corners(crop), p);
      act.current = h ? { do: 'edge', id: h.id, from: crop } : { do: 'slide', p, from: crop };
      return;
    }
    const h = picked && grip(M.handlesOf(picked), p);
    if (h) {
      act.current = { do: 'stretch', id: h.id, from: picked };
      return;
    }
    const top = ['pen', 'marker'].includes(tool)
      ? null
      : [...cur.marks].reverse().find((m) => M.hit(m, p.x, p.y, doc.u, slack()));
    if (top) {
      setSel(top.id);
      act.current = { do: 'shift', p, from: top, was: sel === top.id };
      return;
    }
    setSel(null);
    if (tool === 'move') {
      act.current = { do: 'pan', p, x: view.current.x, y: view.current.y };
      return;
    }
    act.current = { do: 'draw', p, pts: [[p.x, p.y]] };
  };
  const move = (e) => {
    const p = place(e);
    if (tool === 'color' && !e.buttons && e.pointerType === 'mouse') return look2(p);
    if (!fingers.current.has(e.pointerId)) return;
    fingers.current.set(e.pointerId, p);
    const a = act.current;
    if (!a) return;
    const v = view.current,
      sh = { shift: e.shiftKey };
    if (a.do === 'pinch' && fingers.current.size === 2) {
      const q = pinch(),
        k = Math.max(v.fit * 0.5, Math.min(16, (a.k * q.d) / a.q.d));
      v.x = q.x - ((a.q.x - a.x) * k) / a.k;
      v.y = q.y - ((a.q.y - a.y) * k) / a.k;
      v.k = k;
      setZoom(k);
      return redraw();
    }
    if (a.do === 'pan') {
      if (v.k > v.fit * 1.02) slideTo(a.x + p.sx - a.p.sx, a.y + p.sy - a.p.sy);
      return redraw();
    }
    if (a.do === 'look') return look2(p);
    if (a.do === 'edge') {
      setCrop(M.clampBox(M.resizeBox(a.from, a.id, p.x, p.y), W, H));
      return setSpot({ ...p, cross: true });
    }
    if (a.do === 'slide') {
      const b = a.from;
      return setCrop({
        ...b,
        x: Math.round(Math.max(0, Math.min(W - b.w, b.x + p.x - a.p.x))),
        y: Math.round(Math.max(0, Math.min(H - b.h, b.y + p.y - a.p.y))),
      });
    }
    if (a.do === 'shift') {
      if (!a.now && Math.hypot(p.sx - a.p.sx, p.sy - a.p.sy) < 4) return;
      a.now = M.shift(a.from, p.x - a.p.x, p.y - a.p.y);
      return redraw();
    }
    if (a.do === 'stretch') {
      a.now = M.stretch(a.from, a.id, p.x, p.y, sh);
      return redraw();
    }
    if (a.do !== 'draw' || tool === 'text' || tool === 'step') return;
    const t = tool === 'rect' ? own.shape : tool;
    if (M.isPath(t)) {
      for (const q of e.getCoalescedEvents?.() || [e]) {
        const z = place(q),
          l = a.pts.at(-1);
        if (Math.hypot(z.x - l[0], z.y - l[1]) * v.k > 1.5) a.pts.push([z.x, z.y]);
      }
      draft.current = a.pts.length > 1 ? { t, ...look, pts: a.pts } : null;
    } else draft.current = M.drawn(t, [a.p.x, a.p.y], [p.x, p.y], look, sh);
    redraw();
  };
  const up = (e) => {
    fingers.current.delete(e.pointerId);
    const a = act.current,
      d = draft.current;
    setSpot((s) => (tool === 'color' ? s : null));
    if (a?.do === 'pinch') {
      if (!fingers.current.size) act.current = null;
      return;
    }
    act.current = null;
    draft.current = null;
    if (!a) return;
    if (a.now) return change(a.now.id, a.now);
    if (a.do === 'shift' && a.was && a.from.t === 'text') return setTyping({ ...a.from });
    if (a.do !== 'draw') return;
    if (tool === 'text') {
      const tall = M.fontOf(look, doc.u) * 1.34;
      return setTyping({
        t: 'text',
        x: inside(a.p.x, area.x, area.w, 0),
        y: inside(a.p.y, area.y, area.h, tall / 2) - tall / 2,
        text: '',
        ...look,
      });
    }
    const id = shortId(8);
    if (tool === 'step')
      return commit({
        marks: [...cur.marks, { id, t: 'step', x: a.p.x, y: a.p.y, n: M.nextNumber(cur.marks), ...look }],
      });
    if (!d || M.tooSmall(d, doc.u)) return redraw();
    commit({ marks: [...cur.marks, { id, ...(M.isPath(d.t) ? M.settle(d, doc.u) : d) }] });
    if (!M.isPath(d.t)) setSel(id);
  };
  const look2 = (p) => {
    if (p.x < area.x || p.y < area.y || p.x >= area.x + area.w || p.y >= area.y + area.h) return;
    act.current ||= { do: 'look' };
    const h = hexAt(doc.src, p.x, p.y);
    setHex(h);
    setSpot({ ...p, label: h.toUpperCase() });
  };
  const sayText = () => {
    const t = typing;
    if (!t) return;
    setTyping(null);
    const text = (ta.current?.value || '').replace(/\s+$/, '');
    if (!text) return t.id && commit({ marks: cur.marks.filter((m) => m.id !== t.id) });
    const m = fitText({ ...t, id: t.id || shortId(8), text }, doc.u);
    document.fonts?.load(`600 20px 'Noto Sans TC'`, text).then(
      () => redraw(),
      () => {},
    );
    commit({ marks: t.id ? cur.marks.map((x) => (x.id === t.id ? m : x)) : [...cur.marks, m] });
    setSel(m.id);
  };

  // ---------- 動作 ----------
  const choose = (t) => {
      setSel(null);
      setSpot(null);
      setHex(null);
      setTool(t);
      setCrop(t === 'crop' ? cur.crop || full : null);
      if (!['crop', 'color', 'move'].includes(t)) settings.set('capture.tool', t);
    },
    drop = () => {
      if (!picked) return;
      commit({ marks: M.renumber(cur.marks.filter((m) => m.id !== sel)) });
      setSel(null);
    },
    twin = () => {
      const s = doc.u * 6,
        m = { ...M.shift(picked, s, s), id: shortId(8), ...(picked.t === 'step' && { n: M.nextNumber(cur.marks) }) };
      commit({ marks: [...cur.marks, m] });
      setSel(m.id);
    };
  const put = (p) => {
      const n = { ...own, ...p };
      delete n.t;
      setOwn(n);
      settings.set('capture.look', n);
      if (picked)
        change(sel, picked.t === 'marker' ? { color: p.color || picked.color, size: p.size || picked.size } : p);
    },
    cut = () => {
      const b = M.clampBox(crop, W, H),
        all = b.w === W && b.h === H;
      commit({ crop: all ? null : b });
      setTool('move');
      setCrop(null);
    };
  const save = useLatest(async () => {
    if (!dirty.current) return null;
    dirty.current = false;
    const s = latest.current.cur;
    return keepShot(doc.id, { ...(await flatten(doc.src, { ...s, u: doc.u })), u: doc.u });
  });
  useEffect(
    () => () => {
      save.current().catch(() => {});
    },
    [],
  );
  const held = useRef(false);
  useEffect(() => {
    const k = (on) => (e) => {
        if (e.code === 'Space' && !/TEXTAREA|INPUT/.test(e.target.tagName) && !e.target.isContentEditable) {
          held.current = on;
          if (on) e.preventDefault();
        }
      },
      d = k(true),
      u = k(false);
    addEventListener('keydown', d);
    addEventListener('keyup', u);
    return () => {
      removeEventListener('keydown', d);
      removeEventListener('keyup', u);
    };
  }, []);
  // 存好再走：裁掉、蓋掉的部分這時候才真的從檔案裡消失，所以底圖也換成新的
  const finish = async (then) => {
      setBusy(true);
      try {
        if (typing) sayText();
        await save.current();
        await then(store.peek(doc.id));
      } catch (e) {
        toast(e.message, { tone: 'bad' });
      } finally {
        setBusy(false);
      }
    },
    reload = () => pane.go(`#/capture/edit/${doc.id}?v=${Date.now()}`, { replace: true });
  const done = () => {
      const burned = cur.crop || cur.marks.some((m) => m.t === 'mosaic');
      finish(async (x) => {
        await (await import('./send.mjs')).openSend(x).done;
        if (burned) reload();
      });
    },
    read = () =>
      finish(async (x) => {
        const burned = cur.crop || cur.marks.some((m) => m.t === 'mosaic');
        await (await import('./read.mjs')).openRead(x, { side: pane.size === 'wide' }).done;
        if (burned) reload();
      });
  useHotkey('mod+z', () => go(-1));
  useHotkey('mod+shift+z', () => go(1));
  useHotkey('delete', drop);
  useHotkey('backspace', drop);
  useHotkey('escape', () => {
    setSel(null);
    if (tool === 'crop') choose('move');
  });
  useHotkey('mod+c', () =>
    finish(async (x) => {
      await (await import('./send.mjs')).copyShot(x);
    }),
  );
  useEffect(() => {
    const k = (e) => {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.isComposing ||
        /TEXTAREA|INPUT/.test(e.target.tagName) ||
        e.target.isContentEditable ||
        document.querySelector('.cz-sheet, .cz-pop')
      )
        return;
      const t = TOOLS.find((x) => x.key === e.key.toLowerCase());
      if (t) {
        e.preventDefault();
        choose(t.id);
      } else if (picked && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const d = e.shiftKey ? 10 : 1,
          [dx, dy] = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
        change(sel, M.shift(picked, dx, dy));
      }
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  });
  const narrow = pane.size === 'narrow',
    shown = picked ? { ...own, ...picked, hi: picked.color } : own,
    kind = picked ? picked.t : tool,
    plain = ['move', 'crop', 'color'].includes(kind),
    v = view.current;
  const actions = html`<${IconBtn} n="undo-2" label="復原" disabled=${!hist.at} onClick=${() => go(-1)} /><${IconBtn} n="redo-2" label="重做" disabled=${hist.at >= hist.list.length - 1} onClick=${() => go(1)} />${narrow ? html`<${IconBtn} n="scan-text" label="讀出圖裡的字" onClick=${read} />` : html`<${Btn} icon="scan-text" onClick=${read}>讀字</${Btn}>`}<${Btn} kind="primary" busy=${busy} onClick=${done}>完成</${Btn}>`;
  return html`<${Page} class="cp-page" flush wide back=${() => pane.go('#/capture')} title=${narrow ? ' ' : html`<${EditText} tag="h1" class="cp-name" value=${o?.title} onSave=${(title) => store.update(doc.id, { title }, { label: '改名字' })} />`} actions=${actions}>
    <div class="cp-ed"><div class=${cx('cp-stage', 'is-' + tool)} ref=${box} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onDblClick=${(
      e,
    ) => {
      if (tool === 'move' && !picked) zoomAt(zoom > v.fit * 1.05 ? v.fit : v.fit * 2.5, place(e).sx, place(e).sy);
    }}>
        <canvas ref=${cv} aria-label="圖片與標註" />${
          typing &&
          html`<textarea ref=${ta} class="cp-type" rows="1" autofocus aria-label="標註的文字" style=${{ left: typing.x * v.k + v.x + 'px', top: typing.y * v.k + v.y + 'px', fontSize: M.fontOf(typing, doc.u) * v.k + 'px', color: typing.bg ? inkOn(typing.color) : typing.color, background: typing.bg ? typing.color : 'transparent' }} onBlur=${sayText} onInput=${(
            e,
          ) => {
            e.target.style.width = '0';
            e.target.style.height = '0';
            e.target.style.width = e.target.scrollWidth + 8 + 'px';
            e.target.style.height = e.target.scrollHeight + 'px';
          }} onKeyDown=${(e) => {
            e.stopPropagation();
            if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey && !e.isComposing)) {
              e.preventDefault();
              e.target.blur();
            }
          }}>${typing.text}</textarea><${Focus} to=${ta} />`
        }
        ${spot && html`<${Loupe} src=${doc.src} px=${spot.x} py=${spot.y} at=${{ x: spot.sx, y: spot.sy }} room=${room} label=${spot.cross ? `${crop?.w} × ${crop?.h}` : spot.label} cross=${spot.cross} />`}
        ${Math.abs(zoom / v.fit - 1) > 0.02 && html`<button type="button" class="cp-zoom" onPointerDown=${(e) => e.stopPropagation()} onClick=${fit}>${Math.round(zoom * 100)}%・看全部</button>`}</div>
      <div class="cp-tools"><div class="cp-opts">${
        tool === 'crop'
          ? html`<span class="cp-num">${crop?.w} × ${crop?.h}</span><i class="cp-gap" /><${Btn} size="s" kind="plain" onClick=${() => choose('move')}>不裁了</${Btn}><${Btn} size="s" onClick=${cut}>裁好了</${Btn}>`
          : tool === 'color'
            ? hex
              ? html`<i class="cp-chip" style=${{ background: hex }} />${formsOf(hex)
                  .slice(0, narrow ? 2 : 3)
                  .map(
                    (t) =>
                      html`<button type="button" key=${t} class="cp-code" title="複製" onClick=${async () => {
                        await copyText(t);
                        toast('複製了 ' + t);
                      }}>${t}</button>`,
                  )}<i class="cp-gap" /><${Btn} size="s" onClick=${async () => (await import('./color.mjs')).keepColor(hex)}>收進色卡</${Btn}>`
              : html`<span class="cp-hint">點圖上任何一點</span>`
            : !plain
              ? html`<${Options} t=${kind} look=${shown} put=${put} picked=${picked} onDrop=${drop} onCopy=${twin} />`
              : html`<span class="cp-hint">${cur.marks.length ? '點一個標註就能改' : '挑一個工具，直接在圖上畫'}</span>`
      }</div>
        <div class="cp-bar" role="toolbar" aria-label="標註工具">${TOOLS.map((t) => html`<button type="button" key=${t.id} class=${tool === t.id ? 'is-on' : ''} aria-pressed=${tool === t.id} title=${`${t.name}（${t.key.toUpperCase()}）`} onClick=${() => choose(t.id)}><${Icon} n=${t.icon} /><span>${t.name}</span></button>`)}</div></div></div></${Page}>`;
}
function Focus({ to }) {
  useLayoutEffect(() => {
    const el = to.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, []);
  return null;
}
const corners = (b) =>
  [
    ['nw', 0, 0],
    ['n', 0.5, 0],
    ['ne', 1, 0],
    ['e', 1, 0.5],
    ['se', 1, 1],
    ['s', 0.5, 1],
    ['sw', 0, 1],
    ['w', 0, 0.5],
  ].map(([id, a, c]) => ({ id, x: b.x + b.w * a, y: b.y + b.h * c }));
function frame(g, [x, y, w, h], [X, Y, W, H]) {
  g.fillStyle = 'rgba(30,26,22,.55)';
  g.beginPath();
  g.rect(X, Y, W, H);
  g.rect(x, y, w, h);
  g.fill('evenodd');
  g.strokeStyle = 'rgba(255,255,255,.45)';
  g.lineWidth = 1;
  g.beginPath();
  for (const t of [1 / 3, 2 / 3]) {
    g.moveTo(x + w * t, y);
    g.lineTo(x + w * t, y + h);
    g.moveTo(x, y + h * t);
    g.lineTo(x + w, y + h * t);
  }
  g.stroke();
  g.strokeStyle = '#fff';
  g.lineWidth = 1.5;
  g.strokeRect(x, y, w, h);
  g.lineWidth = 4;
  g.lineCap = 'round';
  const l = Math.min(20, w / 3, h / 3);
  g.beginPath();
  for (const [cx0, cy0, sx, sy] of [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x + w, y + h, -1, -1],
    [x, y + h, 1, -1],
  ]) {
    g.moveTo(cx0 + l * sx, cy0);
    g.lineTo(cx0, cy0);
    g.lineTo(cx0, cy0 + l * sy);
  }
  for (const [a, b, c, d] of [
    [x + w / 2 - l / 2, y, x + w / 2 + l / 2, y],
    [x + w / 2 - l / 2, y + h, x + w / 2 + l / 2, y + h],
    [x, y + h / 2 - l / 2, x, y + h / 2 + l / 2],
    [x + w, y + h / 2 - l / 2, x + w, y + h / 2 + l / 2],
  ]) {
    g.moveTo(a, b);
    g.lineTo(c, d);
  }
  g.stroke();
}
