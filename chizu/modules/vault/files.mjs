// 附檔：保單、合約、簽證的 PDF。跟照片一樣切成小塊加密；檔名寫在那一筆裡面，所以鎖著也看不到。
import { html } from '../../core/lib.mjs';
import { shortId } from '../../core/id.mjs';
import { IconBtn, Icon, Btn, pickFiles, toast, useAsync, loadCSS } from '../../core/ui.mjs';
import { during, photoURL } from './safe.mjs';
import { openSheet } from './parts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const MAX = 25, MB = 1048576, slot = (id) => 'file-' + id;
const sizeText = (n) => (n < MB ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / MB).toFixed(1)} MB`), iconFor = (type) => (/^image\//.test(type) ? 'image' : /pdf/.test(type) ? 'file-text' : 'file');
// 只有這幾種可以直接在瀏覽器打開；網頁、SVG 之類的可能帶程式，只讓人存下來
const canOpen = (type) => /^(application\/pdf|image\/(png|jpe?g|webp|gif|heic|avif)|text\/plain)$/.test(type);

async function add(list, onChange) {
  const picked = await during(() => pickFiles({ multiple: true })), big = picked.filter((f) => f.size > MAX * MB), ok = picked.filter((f) => f.size && f.size <= MAX * MB).map((f) => ({ id: shortId(8), name: f.name, size: f.size, type: f.type || 'application/octet-stream', data: f }));
  if (big.length) toast(`「${big[0].name}」超過 ${MAX} MB，放不進來`, { tone: 'bad' });
  if (ok.length) onChange([...list, ...ok.map(({ data, ...f }) => f)], Object.fromEntries(ok.map((f) => [slot(f.id), f.data])));
}
// onChange(新的清單, 要存或拿掉的內容)
export const FilesEdit = ({ list, onChange }) => html`${list.length > 0 && html`<ul class="vt-fs">${list.map((f) => html`<li key=${f.id}><${Icon} n=${iconFor(f.type)} /><b>${f.name}</b><small>${sizeText(f.size)}</small><${IconBtn} n="x" size="s" label=${`拿掉${f.name}`} onClick=${() => onChange(list.filter((x) => x.id !== f.id), { [slot(f.id)]: null })} /></li>`)}</ul>`}<${Btn} size="s" kind="plain" icon="paperclip" class="vt-add" onClick=${() => add(list, onChange)}>加檔案</${Btn}>`;

function Look({ it, file }) {
  const [url, bad] = useAsync(() => photoURL(it.photos[slot(file.id)]), [file.id]); if (bad) return html`<p class="vt-hint">這個檔案讀不出來，可能存的時候被中斷了。</p>`;
  return html`<div class="cz-form">${/^image\//.test(file.type) && url && html`<img class="vt-look" src=${url} alt=${file.name} />`}<div class="vt-two">${canOpen(file.type) && html`<a class="cz-btn is-primary sz-l" href=${url} target="_blank" rel="noopener"><span>打開</span></a>`}<a class="cz-btn is-soft sz-l" href=${url} download=${file.name}><span>存到裝置</span></a></div><p class="vt-hint">存出來的檔案沒有加密。</p></div>`;
}
export const FileRow = ({ it, file }) => html`<div class="vt-v"><button type="button" class="vt-v-m" onClick=${() => openSheet(() => html`<${Look} it=${it} file=${file} />`, { title: file.name, sub: sizeText(file.size), size: 's' })}><span><small>附檔</small><b>${file.name}</b></span><${Icon} n="paperclip" /></button></div>`;
