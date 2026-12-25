// 側邊助手：桌面在右邊並排（主畫面會跟著變窄重排，不會被壓扁），平板是從右邊滑出來的浮層。迷你對話和快捷指令在 helper.mjs、cmd.mjs。
import { html, effect, useState, useEffect } from '../core/lib.mjs';
import { route } from '../core/router.mjs';
import { sheet } from '../core/ui/overlay.mjs';
import { Skeleton } from '../core/ui/base.mjs';
import { aiOpen, wide, helper, aiWay, callAI, hushAI } from './state.mjs';

let P = null, over = null;
const load = () => import('../modules/chat/panel.mjs').then(async (m) => { await import('../core/ui/hooks.mjs').then((h) => h.loadCSS(new URL('../modules/chat/style.css', import.meta.url).href)); P = m.ChatPanel; return P; });
export function AIPanel(props) { const [V, set] = useState(() => P); useEffect(() => { if (!V) load().then((v) => set(() => v)); }, []); return V ? html`<${V} ...${props} />` : html`<div class="cz-pad"><${Skeleton} /></div>`; }
const openNow = () => route.peek().id === 'chat' || helper.peek() === 'mini' || aiOpen.peek();
// 按一下打開、再按一下收起；on 給 true / false 就照做
export const toggleAI = (on) => { const open = openNow() || !!helper.peek(); if (on === false || (on === undefined && open)) hushAI(); else if (!open) callAI(); };
effect(() => {
  const on = aiOpen.value, w = wide.value, here = route.value.id === 'chat';
  if (on && !w && !here && !over) { over = sheet(({ close }) => html`<${AIPanel} dock onClose=${() => close()} />`, { bare: true, size: 'full', side: true, cls: 'is-ai', title: '芝芝', keepFocus: true }); over.done.then(() => { over = null; if (!wide.peek()) aiOpen.value = false; }); }
  else if (over && (!on || w || here)) { const o = over; over = null; o.close(); }
});
// 從任何地方把一句話交給芝芝
export async function ask(text, opts = {}) { if (!openNow()) callAI(aiWay() === 'cmd' ? 'mini' : aiWay()); const { session, setPersona } = await import('../modules/chat/session.mjs'); if (opts.persona) setPersona(opts.persona); const s = session(); if (s.busy.peek()) s.stop(); return s.send(text, opts); }
