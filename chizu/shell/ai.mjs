// 叫出芝芝：桌面在右邊並排（主畫面會跟著變窄重排，不會被壓扁），其他尺寸是整頁浮層。
import { html, effect, useState, useEffect } from '../core/lib.mjs';
import { route } from '../core/router.mjs';
import { sheet } from '../core/ui/overlay.mjs';
import { Skeleton } from '../core/ui/base.mjs';
import { aiOpen, showAI, wide } from './state.mjs';

let P = null, over = null;
const load = () => import('../modules/chat/panel.mjs').then(async (m) => { await import('../core/ui/hooks.mjs').then((h) => h.loadCSS(new URL('../modules/chat/style.css', import.meta.url).href)); P = m.ChatPanel; return P; });
export function AIPanel(props) { const [V, set] = useState(() => P); useEffect(() => { if (!V) load().then((v) => set(() => v)); }, []); return V ? html`<${V} ...${props} />` : html`<div class="cz-pad"><${Skeleton} /></div>`; }
export const toggleAI = (on) => showAI(on === undefined ? !aiOpen.peek() : on);
effect(() => {
  const on = aiOpen.value, w = wide.value, here = route.value.id === 'chat';
  if (on && !w && !here && !over) { over = sheet(({ close }) => html`<${AIPanel} onClose=${() => close()} />`, { bare: true, size: 'full', side: true, cls: 'is-ai', title: '芝芝', keepFocus: true }); over.done.then(() => { over = null; if (!wide.peek()) aiOpen.value = false; }); }
  else if (over && (!on || w || here)) { const o = over; over = null; o.close(); }
});
// 從任何地方把一句話交給芝芝
export async function ask(text, opts = {}) { showAI(true); const { session, setPersona } = await import('../modules/chat/session.mjs'); if (opts.persona) setPersona(opts.persona); const s = session(); if (s.busy.peek()) s.stop(); return s.send(text, opts); }
