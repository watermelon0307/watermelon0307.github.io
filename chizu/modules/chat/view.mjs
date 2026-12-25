// 全頁對話：左邊是紀錄，右邊是目前這一段。
import { html, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane, go } from '../../core/router.mjs';
import { Duo, HubTabs, IconBtn, Start } from '../../core/ui.mjs';
import { ChatPanel, History } from './panel.mjs';
import { openChat, newChat, current, ask } from './session.mjs';
export default function Chat({ path, query }) {
  const pane = usePane(), id = path[0]; useEffect(() => { if (id && store.peek(id)) openChat(id); }, [id]);
  useEffect(() => { if (query?.ask) { ask.value = String(query.ask).slice(0, 4000); go('#/chat', { replace: true }); } }, [query?.ask]);
  const open = pane.size !== 'narrow' || !!id || !!current.value;
  return html`<${Duo} id="chat" width=${280} open=${pane.size === 'narrow' ? true : open} list=${html`<div class="cz-page"><header class="cz-ph"><${Start} /><div class="cz-ph-t"><${HubTabs} at=${pane.hub}><h1>對話</h1></${HubTabs}></div><div class="cz-ph-a"><${IconBtn} n="note-pencil" label="開新對話" onClick=${() => newChat()} /></div></header><div class="cz-pb"><${History} /></div></div>`} detail=${html`<${ChatPanel} full start=${pane.size === 'narrow'} />`} />`;
}
