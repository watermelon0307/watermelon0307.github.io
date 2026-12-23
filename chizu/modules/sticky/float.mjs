// 桌面便利貼：把一張釘成浮在最上面的小窗，邊看別的邊記。只有瀏覽器真的做得到時才給這個選項。
import { html, render } from '../../core/lib.mjs';
import { toast } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { NotePaper } from './card.mjs';

const pip = () => globalThis.documentPictureInPicture;
export const canFloat = () => !!pip();
export async function floatNote(id) {
  const o = store.peek(id); if (!o || !pip()) return; let w;
  try { w = await pip().requestWindow({ width: Math.round(Math.min(420, Math.max(200, o.w * 1.15))), height: Math.round(Math.min(480, Math.max(150, o.h * 1.15))) }); } catch (e) { console.warn(e); toast('小窗開不起來。先點一下頁面，再試一次。', { tone: 'warn' }); return; }
  const d = w.document, from = document.documentElement; for (const a of from.attributes) d.documentElement.setAttribute(a.name, a.value); d.title = titleOf(o); d.body.className = 'sw-floating';
  for (const l of document.querySelectorAll('link[rel="stylesheet"], style')) { const c = l.cloneNode(true); if (l.href) c.href = l.href; d.head.append(c); }
  const host = d.createElement('div'); host.className = 'sw-float'; d.body.append(host); render(html`<${NotePaper} id=${id} fill />`, host); w.addEventListener('pagehide', () => render(null, host), { once: true });
}
