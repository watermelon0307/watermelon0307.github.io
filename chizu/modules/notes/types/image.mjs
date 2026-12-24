// 圖片筆記：照片排成一面牆，每張可以寫一句話；下面是文字。
import { html, useRef } from '../../../core/lib.mjs';
import { Btn, Icon, IconBtn, Empty, EditText, menu, lightbox, pickFiles, toast } from '../../../core/ui.mjs';
import { blobs, useBlobUrl } from '../../../core/blobs.mjs';
import { newBlock } from '../../../fmt/blocks.mjs';
import { useGroups, useWide, Text, orEmpty, blank } from './kit.mjs';

const sizeOf = (file) => new Promise((ok) => { const src = URL.createObjectURL(file), i = new Image(), done = (v) => { URL.revokeObjectURL(src); ok(v); }; i.onload = () => done({ nw: i.naturalWidth, nh: i.naturalHeight }); i.onerror = () => done(null); i.src = src; });
export default function Photos({ note, save, apiRef, readOnly }) {
  const box = useRef(), [of, put] = useGroups(note, save, ['pic', 'text'], (b) => (b.type === 'image' && (b.blobId || b.url) ? 'pic' : 'text')), pics = of('pic'), text = of('text'); useWide(box, 980);
  const add = async (capture) => { const files = await pickFiles({ accept: 'image/*', multiple: !capture, capture }), made = []; let bad = 0; for (const f of files) { const s = await sizeOf(f); if (!s) { bad++; continue; } made.push(newBlock('image', { blobId: await blobs.put(f, { name: f.name }), ...s })); } if (made.length) put('pic', [...of('pic'), ...made], { label: `放 ${made.length} 張圖` }); if (bad) toast(`${bad} 個檔案打不開，換成 JPG 或 PNG 再試。`, { tone: 'warn' }); };
  const edit = (id, p, label) => put('pic', of('pic').map((b) => (b.id === id ? { ...b, ...p } : b)), { label }), shift = (i, to) => { const l = [...of('pic')], [x] = l.splice(i, 1); l.splice(to, 0, x); put('pic', l, { label: '換順序' }); };
  const more = (b, i) => (e) => menu(e.currentTarget, [{ label: '放到最前面', icon: 'arrow-up-to-line', disabled: !i, run: () => shift(i, 0) }, { label: '往前一格', icon: 'arrow-left', disabled: !i, run: () => shift(i, i - 1) }, { label: '往後一格', icon: 'arrow-right', disabled: i === pics.length - 1, run: () => shift(i, i + 1) }, { label: '當成封面', icon: 'image', run: () => { save({ cover: b.blobId || b.url }, { label: '換封面' }); toast('當成封面了', { undo: true }); } }, '-', { label: '拿掉', icon: 'trash-2', danger: true, run: () => { put('pic', of('pic').filter((x) => x.id !== b.id), { label: '拿掉圖片' }); toast('拿掉了', { undo: true }); } }]);
  return html`<div class="ntty-pics" ref=${box}>
    ${pics.length ? html`<div class=${'ntty-wall n' + Math.min(4, pics.length)}>${pics.map((b, i) => html`<figure key=${b.id} data-id=${b.id}><${Shot} b=${b} onClick=${() => lightbox(pics, i)} />${!readOnly && html`<${IconBtn} n="ellipsis" label="這張圖的選單" size="s" kind="soft" onClick=${more(b, i)} />`}${readOnly ? b.caption && html`<figcaption>${b.caption}</figcaption>` : html`<figcaption><${EditText} value=${b.caption || ''} placeholder="寫一句話" onSave=${(caption) => edit(b.id, { caption }, '圖片說明')} /></figcaption>`}</figure>`)}</div>`
      : !readOnly && html`<${Empty} small icon="images" title="放幾張照片" action=${html`<${Btn} kind="primary" icon="image-plus" onClick=${() => add()}>選照片</${Btn}><${Btn} icon="camera" onClick=${() => add('environment')}>拍一張</${Btn}>`} />`}
    ${pics.length > 0 && !readOnly && html`<div class="ntty-acts"><${Btn} size="s" icon="image-plus" onClick=${() => add()}>加照片</${Btn}><${Btn} size="s" kind="plain" icon="camera" onClick=${() => add('environment')}>拍一張</${Btn}></div>`}
    ${(!readOnly || text.some((b) => !blank(b))) && html`<div class="ntty-more"><${Text} note=${note} blocks=${orEmpty(text)} apiRef=${apiRef} readOnly=${readOnly} placeholder="寫點什麼" onChange=${(l, i) => put('text', l, i)} /></div>`}</div>`;
}
function Shot({ b, onClick }) { const u = useBlobUrl(b.blobId || b.url); return html`<button type="button" class="ntty-shot" aria-label=${b.caption || '看大圖'} style=${b.nw ? { aspectRatio: `${b.nw} / ${b.nh}` } : undefined} onClick=${onClick}>${u ? html`<img src=${u} alt=${b.caption || ''} loading="lazy" />` : html`<${Icon} n="image-off" />`}</button>`; }
