// UI-026 桌面浮動控制器：有東西在跑、或等你確認時，角落出現一條；可以拖走、收起來、停止。工作室裡不出現。
import { html, useState, useRef } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { route, go } from '../../core/router.mjs';
import { Icon, IconBtn, cx, loadCSS } from '../../core/ui.mjs';
import { working, engine } from './live.mjs';

export default function Float() { return working.value > 0 && settings.get('flow.float', true) && route.value.id !== 'flow' ? html`<${Bar} />` : null; }
const load = { m: null };
function Bar() {
  loadCSS(new URL('./style.css', import.meta.url).href);
  const [m, set] = useState(load.m), [hide, setHide] = useState(null), [pos, setPos] = useState(() => settings.peek('flow.float.pos', null)), g = useRef(null), box = useRef();
  if (!m) { engine().then((x) => { load.m = x; set(x); }); return null; }
  const list = [...m.live.value.values()].map((s) => s.value).filter((r) => !m.ended(r) && r.mode !== 'test'), r = list.find((x) => x.status === 'approval') || list[0]; if (!r || hide === r.id + r.status) return null;
  const ask = r.status === 'approval', nodes = Object.values(r.nodes || {}), p = nodes.filter((n) => ['done', 'skipped'].includes(n.status)).length / Math.max(1, r.flow.nodes.length), at = r.flow.nodes.find((n) => ['running', 'retrying', 'waiting', 'approval'].includes(r.nodes[n.id]?.status));
  const down = (e) => { if (e.target.closest('button')) return; const b = box.current.getBoundingClientRect(); g.current = { dx: e.clientX - b.left, dy: e.clientY - b.top, w: b.width, h: b.height }; box.current.setPointerCapture(e.pointerId); }, move = (e) => { const d = g.current; if (d) setPos({ x: Math.max(8, Math.min(innerWidth - d.w - 8, e.clientX - d.dx)), y: Math.max(8, Math.min(innerHeight - d.h - 8, e.clientY - d.dy)) }); }, up = () => { if (g.current) { g.current = null; settings.set('flow.float.pos', pos); } };
  const inside = pos && pos.x < innerWidth - 80 && pos.y < innerHeight - 40;
  return html`<section ref=${box} class=${cx('fs-fl cz-glass', ask && 'is-ask')} style=${{ '--p': p, ...(inside ? { left: pos.x + 'px', top: pos.y + 'px', right: 'auto', bottom: 'auto' } : {}) }} aria-label="正在執行的自動化" onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}><button type="button" class="fs-fl-t" onClick=${() => go('#/flow/run/' + r.id)}><${Icon} n=${ask ? 'shield-check' : 'loader'} /><span><b>${r.name}</b><small>${ask ? '等你確認' : at?.name || '執行中'}${list.length > 1 ? `・還有 ${list.length - 1} 條` : ''}</small></span></button>${ask ? html`<button type="button" class="cz-btn is-primary sz-s" onClick=${() => go('#/flow/run/' + r.id)}>查看</button>` : html`<${IconBtn} n="square" size="s" label=${`停止「${r.name}」`} onClick=${() => m.cancelRun(r.id)} />`}<${IconBtn} n="x" size="s" label="先收起來" onClick=${() => setHide(r.id + r.status)} /><i class="fs-fl-p" /></section>`;
}
