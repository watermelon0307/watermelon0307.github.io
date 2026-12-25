// 芝芝懸浮助手：哪一頁都叫得到的一顆按鈕（可以拖到兩邊），和它打開的迷你對話。快捷指令在 cmd.mjs。
import { html, computed, effect, useRef, useState, useEffect } from '../core/lib.mjs';
import { route, bare } from '../core/router.mjs';
import { settings } from '../core/settings.mjs';
import { Face } from '../core/ui/face.mjs';
import { Icon } from '../core/ui/base.mjs';
import { menu, toast, hasLayer } from '../core/ui/overlay.mjs';
import { cx } from '../core/ui/hooks.mjs';
import { working, unread } from '../ai/status.mjs';
import { waysHere, aiWay, setWay, callAI, helper, ownCat, aiHere, wide, phone, solo, tiny } from './state.mjs';
import { studio } from './studio.mjs';
import { AIPanel } from './ai.mjs';

const SPOT = { x: 1, y: 1 }, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 桌寵出來走的時候由牠當入口，不放兩隻
export const fabOn = computed(() => settings.get('ai.fab', true) && !(settings.get('pet.on', false) && settings.get('mascot.show', true)) && !solo && !tiny.value);
// 已經開著、這一頁自己就有芝芝、整頁對話、畫布和沉浸畫面：先收起來
const fabSeen = computed(() => fabOn.value && !helper.value && !(aiHere.value && wide.value) && !ownCat.value && route.value.id !== 'chat' && !bare.value && !studio.value?.rail);
effect(() => { if (route.value.id === 'chat' && helper.value === 'mini') helper.value = ''; });
export const hideFab = () => { settings.set('ai.fab', false); toast('收起來了，標題右邊還叫得到', { action: { label: '放回來', run: () => settings.set('ai.fab', undefined) } }); };
export const wayMenu = () => [...waysHere().map((w) => ({ label: w.label, icon: w.icon, hint: w.hint, run: () => callAI(w.v) })), '-', { label: '點一下時打開', icon: 'mouse-pointer-click', sub: waysHere().map((w) => ({ label: w.label, icon: w.icon, checked: aiWay() === w.v, run: () => setWay(w.v) })) }, fabOn.peek() && { label: '收起這顆按鈕', icon: 'eye-off', run: hideFab }].filter(Boolean);

// 拖著走：超過 7px 才算拖。按下去之後聽整個畫面的移動，滑鼠甩得快也不會掉。每次都量當下的格子大小，換方向、開鍵盤都不會跑掉
function useHaul({ grab = (e) => e.currentTarget, start, move, end }) {
  const skip = useRef(false), off = useRef(null); useEffect(() => () => off.current?.(), []);
  const down = (e) => {
    if (e.button || off.current) return; const el = grab(e), r = el.getBoundingClientRect(), b = el.parentElement.getBoundingClientRect(), id = e.pointerId, o = { el, x: e.clientX, y: e.clientY, ox: r.left - b.left, oy: r.top - b.top, w: r.width, h: r.height, b, on: false }; skip.current = false;
    const mv = (ev) => { if (ev.pointerId !== id) return; const dx = ev.clientX - o.x, dy = ev.clientY - o.y; if (!o.on) { if (Math.hypot(dx, dy) < 7) return; if (start?.(o, dx, dy) === false) return done(); o.on = true; skip.current = true; } move(o, dx, dy); };
    const up = (ev) => { if (ev.pointerId !== id) return; done(); if (!o.on) return; end(o, ev.clientX - o.x, ev.clientY - o.y, ev.type === 'pointercancel'); setTimeout(() => { skip.current = false; }, 60); }, done = () => { off.current = null; document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up); };
    off.current = done; document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  };
  return { skip, down };
}

export function Fab() {
  const el = useRef(), zone = useRef(), held = useRef(0), [drag, setDrag] = useState(''), [tuck, setTuck] = useState(false), at = settings.get('ai.at', SPOT), seen = fabSeen.value, ph = phone.value;
  // 手機往下讀的時候縮到旁邊，往回捲就出來
  useEffect(() => { if (!ph || !seen) { setTuck(false); return; } const was = new WeakMap(), h = (e) => { const t = e.target; if (!t.closest?.('.sh-main')) return; const y = t.scrollTop, d = y - (was.get(t) ?? y); was.set(t, y); if (d > 6 && y > 40) setTuck(true); else if (d < -6 || y < 20) setTuck(false); }; document.addEventListener('scroll', h, true); return () => document.removeEventListener('scroll', h, true); }, [ph, seen]);
  const stop = () => { clearTimeout(held.current); held.current = 0; }, ask = () => { haul.skip.current = true; menu(el.current, wayMenu(), { title: '芝芝助手', width: 264 }); };
  const haul = useHaul({
    start: () => { stop(); setDrag('on'); },
    move: (o, dx, dy) => { const x = clamp(o.ox + dx, 0, o.b.width - o.w), y = clamp(o.oy + dy, 0, o.b.height - o.h), z = zone.current?.getBoundingClientRect(); o.el.style.left = x + 'px'; o.el.style.top = y + 'px'; o.off = !!z && Math.hypot(o.b.left + x + o.w / 2 - z.left - z.width / 2, o.b.top + y + o.h / 2 - z.top - z.height / 2) < 62; setDrag(o.off ? 'off' : 'on'); },
    end: (o, dx, dy, lost) => { setDrag(''); const x = o.ox + dx + o.w / 2 < o.b.width / 2 ? 0 : 1, y = clamp((o.oy + dy) / Math.max(1, o.b.height - o.h), 0, 1); o.el.style.left = o.el.style.top = ''; if (o.off) hideFab(); else if (!lost) settings.set('ai.at', x === 1 && y > 0.97 ? undefined : { x, y: +y.toFixed(3) }); }
  });
  if (!seen) return null;
  const press = (e) => { haul.down(e); if (e.pointerType !== 'mouse') held.current = setTimeout(() => { navigator.vibrate?.(8); ask(); }, 480); };
  const nudge = (e) => { const k = { ArrowUp: [0, -0.1], ArrowDown: [0, 0.1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (!k) return; e.preventDefault(); settings.set('ai.at', { x: clamp(at.x + k[0], 0, 1), y: +clamp(at.y + k[1], 0, 1).toFixed(3) }); };
  return html`<div class="sh-fab-w">${drag && html`<div class=${cx('sh-fab-x', drag === 'off' && 'is-over')} ref=${zone}><${Icon} n="x" /><span>收起來</span></div>`}<button type="button" ref=${el} class=${cx('sh-fab', drag && 'is-drag', tuck && !drag && 'is-tuck', at.x === 0 && 'is-l')} style=${{ '--x': at.x, '--y': at.y }} title="問芝芝" aria-label=${unread.value ? '芝芝回好了，打開看' : '問芝芝'} aria-haspopup="dialog" onPointerDown=${press} onPointerUp=${stop} onPointerCancel=${stop}
    onContextMenu=${(e) => { e.preventDefault(); if (!haul.skip.current) ask(); }} onKeyDown=${nudge} onClick=${() => { if (haul.skip.current) { haul.skip.current = false; return; } callAI(unread.peek() ? 'mini' : undefined); }}><${Face} size=${38} mood=${working.value ? 'work' : 'idle'} />${(unread.value || working.value > 0) && html`<i class=${working.value ? 'is-work' : ''} />`}</button></div>`;
}

// 迷你對話：電腦和平板是可以搬的小窗；手機從下面出來，標題往上推變整頁、往下拉收起
export function Mini() {
  const el = useRef(), ph = phone.value || tiny.value, at = settings.get('ai.mini', null) || { x: settings.get('ai.at', SPOT).x, y: 1 };
  useEffect(() => { const h = (e) => { if (e.key === 'Escape' && !hasLayer() && !e.defaultPrevented && !e.isComposing) { e.preventDefault(); helper.value = ''; } }; document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, []);
  const haul = useHaul({
    grab: () => el.current, start: (o, dx, dy) => (ph ? Math.abs(dy) > Math.abs(dx) : true),
    move: (o, dx, dy) => { if (ph) { o.el.style.transform = `translateY(${dy < 0 ? dy / 4 : dy}px)`; return; } o.el.style.translate = 'none'; o.el.style.left = clamp(o.ox + dx, 0, o.b.width - o.w) + 'px'; o.el.style.top = clamp(o.oy + dy, 0, o.b.height - o.h) + 'px'; },
    end: (o, dx, dy, lost) => { o.el.style.transform = ''; if (ph) { if (lost) return; if (dy < -56) callAI('full'); else if (dy > 70) helper.value = ''; return; } o.el.style.left = o.el.style.top = o.el.style.translate = ''; if (!lost) settings.set('ai.mini', { x: +clamp((o.ox + dx) / Math.max(1, o.b.width - o.w), 0, 1).toFixed(3), y: +clamp((o.oy + dy) / Math.max(1, o.b.height - o.h), 0, 1).toFixed(3) }); }
  });
  return html`<div class="sh-mini-w"><div ref=${el} class=${cx('sh-mini', ph && 'is-low')} role="dialog" aria-label="芝芝助手" style=${{ '--x': at.x, '--y': at.y }} onClickCapture=${(e) => { if (haul.skip.current) { haul.skip.current = false; e.stopPropagation(); e.preventDefault(); } }}><${AIPanel} mini head=${{ onPointerDown: haul.down }} onClose=${() => { helper.value = ''; }} /></div></div>`;
}
let C = null;
function CmdHost() { const [V, set] = useState(() => C); useEffect(() => { if (!V) import('./cmd.mjs').then((m) => { C = m.Cmd; set(() => C); }, () => { helper.value = ''; toast('快捷指令沒有載入成功', { tone: 'bad' }); }); }, []); return V ? html`<${V} />` : null; }
export const Helper = () => html`<${Fab} />${helper.value === 'mini' && html`<${Mini} />`}${helper.value === 'cmd' && html`<${CmdHost} />`}`;
