// 手寫：在筆記裡直接畫。寬度固定用 720 個單位存，螢幕多寬都等比例縮放，所以手機畫的在電腦上位置一樣。
import { html, useRef, useState, useEffect, useMemo } from '../../core/lib.mjs';
import { cx, download } from '../../core/ui/hooks.mjs';
import { Icon, IconBtn } from '../../core/ui/base.mjs';
import { menu } from '../../core/ui/overlay.mjs';
import { BRUSHES, brushOf, toPoints, toFlat, smoothInput, simplify, strokeOutline, outlinePath, strokeTouched } from '../../canvas/ink.mjs';
import { Tall } from './graph.mjs';
import { justAdded } from '../ctx.mjs';

const W = 720, INKS = [['', '墨水'], ['strawberry', '草莓紅'], ['caramel', '焦糖橘'], ['matcha', '抹茶綠'], ['sea', '海鹽藍'], ['taro', '芋泥紫']];
const colorOf = (c) => (!c ? 'var(--ink)' : c[0] === '#' ? c : `var(--${c}-ink, var(--${c}))`);
export const strokePath = (k) => { const b = brushOf(k.brush), size = k.size || b.size; return outlinePath(strokeOutline(toPoints(k.pts || []), { size, thinning: b.thinning, taper: (k.brush || 'pen') === 'pen' ? size * 1.2 : 0 })) || dot(k, size); };
const dot = (k, size) => { const [x, y] = k.pts || [], r = size / 2; return x == null ? '' : `M${x - r} ${y}a${r} ${r} 0 1 0 ${size} 0a${r} ${r} 0 1 0 ${-size} 0Z`; };
const Strokes = ({ list }) => list.map((k, i) => html`<${One} key=${k.id || i} k=${k} />`);
const One = ({ k }) => { const d = useMemo(() => strokePath(k), [k]); return html`<path d=${d} fill=${colorOf(k.color)} opacity=${k.opacity ?? brushOf(k.brush).opacity} />`; };

function Ink({ b, ed, up }) {
  const svg = useRef(), live = useRef(null), path = useRef(), [tool, setTool] = useState('pen'), [color, setColor] = useState(''), [on, setOn] = useState(() => !!ed && (justAdded(b.id) || !b.strokes.length)), pen = useRef(false), list = useRef(b.strokes); list.current = b.strokes;
  const [w, setW] = useState(W); useEffect(() => { const r = new ResizeObserver(([e]) => setW(e.contentRect.width || W)); r.observe(svg.current); return () => r.disconnect(); }, []);
  const at = (e) => { const r = svg.current.getBoundingClientRect(), k = W / r.width; return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k, p: e.pointerType === 'pen' ? e.pressure : 0.5 }; };
  const down = (e) => {
    if (!on || e.button > 0 || live.current) return; if (e.pointerType === 'pen') pen.current = true; if (pen.current && e.pointerType === 'touch') return;       // 有觸控筆時手掌、手指不畫
    e.preventDefault(); svg.current.setPointerCapture(e.pointerId); live.current = { id: e.pointerId, raw: [at(e)], real: e.pointerType === 'pen', wipe: tool === 'eraser' || e.buttons === 32, gone: new Set() };
  };
  const move = (e) => {
    const l = live.current; if (!l || l.id !== e.pointerId) return; const more = (e.getCoalescedEvents?.() || []).map(at), pts = more.length ? more : [at(e)];
    if (l.wipe) { const a = l.raw[l.raw.length - 1], z = pts[pts.length - 1]; l.raw.push(z); list.current.forEach((k, i) => { if (!l.gone.has(i) && strokeTouched(toPoints(k.pts), a, z, 9)) { l.gone.add(i); svg.current.children[i]?.setAttribute('opacity', '0.12'); } }); return; }
    l.raw.push(...pts); const br = brushOf(tool); path.current.setAttribute('d', outlinePath(strokeOutline(smoothInput(l.raw, { size: br.size, simulate: !l.real, last: false }), { size: br.size, thinning: br.thinning, taper: tool === 'pen' ? br.size * 1.2 : 0 })));
  };
  const end = (e) => {
    const l = live.current; if (!l || l.id !== e.pointerId) return; live.current = null; path.current.setAttribute('d', '');
    if (l.wipe) { if (l.gone.size) up({ strokes: list.current.filter((_, i) => !l.gone.has(i)) }, { label: '擦掉筆畫' }); return; }
    const br = brushOf(tool), pts = simplify(smoothInput(l.raw, { size: br.size, simulate: !l.real })); up({ strokes: [...list.current, { brush: tool, color: color || undefined, pts: toFlat(pts) }] }, { label: '手寫' });
  };
  const save = () => { const n = svg.current.cloneNode(true), cs = getComputedStyle(svg.current); n.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); n.setAttribute('width', W); n.setAttribute('height', b.h); [...svg.current.querySelectorAll('path')].forEach((p, i) => n.querySelectorAll('path')[i].setAttribute('fill', getComputedStyle(p).fill)); void cs; download(new XMLSerializer().serializeToString(n), '手寫.svg', 'image/svg+xml'); };
  const T = (v, n, label) => html`<${IconBtn} n=${n} label=${label} size="s" on=${tool === v} onClick=${() => setTool(v)} />`;
  return html`<div class=${cx('ed-ink', on && 'is-on')}><${Tall} b=${b} up=${on ? up : null} min=${120} def=${240}><svg ref=${svg} viewBox=${`0 0 ${W} ${(b.h * W) / w}`} role="img" aria-label=${`手寫，${b.strokes.length} 筆`} onPointerDown=${ed && down} onPointerMove=${ed && move} onPointerUp=${ed && end} onPointerCancel=${ed && end}><${Strokes} list=${b.strokes} /><path ref=${path} fill=${colorOf(color)} opacity=${brushOf(tool).opacity} /></svg></${Tall}>
    ${ed && (on ? html`<div class="ed-under">${T('pen', 'pen-tool', BRUSHES.pen.label)}${T('pencil', 'pencil', BRUSHES.pencil.label)}${T('highlighter', 'highlighter', BRUSHES.highlighter.label)}${T('eraser', 'eraser', '橡皮擦')}<i />${INKS.map(([c, l]) => html`<button type="button" key=${c} class=${cx('ed-ink-c', color === c && 'is-on')} style=${{ '--c': colorOf(c) }} aria-label=${l} title=${l} aria-pressed=${color === c} onClick=${() => { setColor(c); if (tool === 'eraser') setTool('pen'); }} />`)}<s /><${IconBtn} n="ellipsis" label="手寫的更多動作" size="s" onClick=${(e) => menu(e, [{ label: '下載成圖片', icon: 'download', disabled: !b.strokes.length, run: save }, { label: '全部擦掉', icon: 'trash-2', danger: true, disabled: !b.strokes.length, run: () => up({ strokes: [] }, { label: '擦掉全部' }) }])} /><${IconBtn} n="check" label="畫好了" size="s" onClick=${() => setOn(false)} /></div>` : html`<button type="button" class="ed-ink-e" onClick=${() => setOn(true)}><${Icon} n="pencil" />繼續畫</button>`)}</div>`;
}
export default { ink: Ink };
