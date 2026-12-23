// 媒體區塊共用：空的時候的一列（選檔案、貼網址）、檔案網址、剛加進來時把焦點放到第一個按鈕。
import { html, useRef, useEffect, useState } from '../../core/lib.mjs';
import { Icon, Btn } from '../../core/ui/base.mjs';
import { pickFiles, download } from '../../core/ui/hooks.mjs';
import { prompt, toast } from '../../core/ui/overlay.mjs';
import { blobs } from '../../core/blobs.mjs';
import { isSafeSrc } from '../../fmt/chars.mjs';
import { justAdded } from '../ctx.mjs';

// blobId 或網址 → { src, lost }。lost：檔案不在這台裝置上（還沒同步過來，或被清掉了）
export function useSrc(b) {
  const id = b.blobId || '', [s, set] = useState(() => (id ? {} : { src: b.url || '' }));
  useEffect(() => { if (!id) { set({ src: b.url || '' }); return; } let on = true; blobs.url(id).then((u) => on && set(u ? { src: u } : { src: b.url || '', lost: !b.url })); return () => { on = false; }; }, [id, b.url]);
  return s;
}
export const useJustAdded = (id) => { const r = useRef(); useEffect(() => { if (justAdded(id)) setTimeout(() => r.current?.querySelector('input,textarea,button')?.focus({ preventScroll: true }), 30); }, []); return r; };
export function PickRow({ id, icon, text, accept, multiple, onFiles, onUrl, urlLabel = '貼網址', urlHint = 'https://', children }) {
  const r = useJustAdded(id);
  const choose = async () => { const f = await pickFiles({ accept, multiple }); if (f?.length) onFiles([...f]); };
  const url = async () => { const u = (await prompt({ title: urlLabel, placeholder: urlHint }))?.trim(); if (!u) return; const x = /^[a-z][a-z0-9+.-]*:/i.test(u) ? u : 'https://' + u; if (!isSafeSrc(x)) { toast('這個網址不能用', { tone: 'warn' }); return; } onUrl(x); };
  return html`<div class="ed-pick" ref=${r}><${Icon} n=${icon} /><p>${text}</p><span>${onFiles && html`<${Btn} size="s" onClick=${choose}>選檔案</${Btn}>`}${children}${onUrl && html`<${Btn} size="s" kind="plain" onClick=${url}>${urlLabel}</${Btn}>`}</span></div>`;
}
export const Lost = ({ name }) => html`<div class="ed-pick is-lost"><${Icon} n="cloud-off" /><p>${name ? `「${name}」` : '檔案'}不在這台裝置上。開啟同步，或在原本的裝置上匯出備份就會回來。</p></div>`;
export const saveFile = async (f) => ({ blobId: await blobs.put(f, { name: f.name }), url: undefined });
// 存檔：Blob 直接下載；只有網址的開新分頁（跨網域的檔案瀏覽器不讓頁面代為下載）
export const saveAs = (f, name) => { if (typeof f === 'string') window.open(f, '_blank', 'noopener,noreferrer'); else if (f) download(f, name); };
