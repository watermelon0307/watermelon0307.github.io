// 收回覆：把別人傳來的代碼、檔案、QR 照片變成一份份回覆。
import { html, useState, useRef } from '../../core/lib.mjs';
import { go } from '../../core/router.mjs';
import { Area, Btn, Note, sheet, toast, pickFiles, useFileDrop, loadCSS } from '../../core/ui.mjs';
import { findCodes } from './fill/pack.mjs';
import { receiveText, receiveFiles, summary } from './receive.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
function Inbox({ form, close }) {
  const [text, set] = useState(''), [busy, setBusy] = useState(false), [bad, setBad] = useState(''), box = useRef(), n = findCodes(text).length;
  const finish = (r) => { const s = summary(r); if (!s.ok) { setBad(s.text); return; } const id = r.forms.size === 1 ? [...r.forms][0] : null; close(r); toast(s.text, { tone: 'ok', undo: true, ...(id && id !== form?.id && { action: { label: '看回覆', run: () => go(`#/forms/${id}/answers`) } }) }); };
  const run = async (fn) => { setBusy(true); setBad(''); try { finish(await fn()); } catch (e) { setBad(e.message || '讀不出來，請對方再傳一次。'); } setBusy(false); };
  const files = async (l) => { if (l?.length) await run(() => receiveFiles([...l])); }; useFileDrop(box, ({ files: l, text: t }) => (l?.length ? files(l) : t && set(t)));
  return html`<div class="fz-inbox" ref=${box}><${Area} rows=${6} max=${320} value=${text} onInput=${(v) => { set(v); setBad(''); }} auto label="回覆代碼" placeholder="把對方傳來的訊息整段貼在這裡。好幾個人的一起貼也可以。" />
    ${bad && html`<${Note} tone="bad">${bad}</${Note}>`}
    <div class="fz-row"><${Btn} icon="file" onClick=${async () => files(await pickFiles({ accept: '.txt,.html,text/plain,image/*', multiple: true }))}>選檔案</${Btn}><${Btn} icon="qr-code" onClick=${async () => files(await pickFiles({ accept: 'image/*', capture: 'environment' }))}>拍 QR 碼</${Btn}><span class="sp" /><${Btn} kind="primary" busy=${busy} disabled=${!text.trim()} onClick=${() => run(() => receiveText(text))}>${n ? `收下 ${n} 份` : '收下'}</${Btn}></div></div>`;
}
export const openInbox = (form) => sheet(({ close }) => html`<${Inbox} form=${form} close=${close} />`, { title: '收下回覆', size: 'm', center: true }).done;
