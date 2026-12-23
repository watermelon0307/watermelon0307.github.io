// 檔案：一行名稱、大小、打開與下載。圖片直接放大看，文字檔在面板裡看，PDF 在這裡展開。
import { html, useState } from '../../core/lib.mjs';
import { isTouch, cx } from '../../core/ui/hooks.mjs';
import { Icon, Btn } from '../../core/ui/base.mjs';
import { sheet, lightbox, prompt, toast } from '../../core/ui/overlay.mjs';
import { mediaKind, mimeOf, extOf, fileName } from '../../fmt/media.mjs';
import { blobs } from '../../core/blobs.mjs';
import { defineBlock, createBlock } from '../registry.mjs';
import { Box, Tool, More, Fill, useFile, putFile, saveFile, webUrl, sizeText } from './kit.mjs';

const ICONS = { pdf: 'file-text', zip: 'file-archive', rar: 'file-archive', '7z': 'file-archive', doc: 'file-text', docx: 'file-text', odt: 'file-text', xls: 'sheet', xlsx: 'sheet', csv: 'sheet', ods: 'sheet', ppt: 'presentation', pptx: 'presentation', key: 'presentation', epub: 'book-open' };
const TEXT = /^(?:txt|md|markdown|csv|tsv|json|ya?ml|xml|log|ini|toml|css|js|mjs|ts|tsx|jsx|py|java|c|h|cpp|cs|go|rs|sh|sql|html?|srt|vtt|tex)$/;
const nameOf = (b) => b.name || fileName(b.url || '') || '檔案';
const kindOf = (b) => mediaKind(nameOf(b)) || /^(?:image|audio|video)(?=\/)/.exec(b.mime || '')?.[0] || null;
const iconFor = (b) => { const ext = extOf(nameOf(b)), k = kindOf(b); return ICONS[ext] || { image: 'image', audio: 'music', video: 'video' }[k] || (TEXT.test(ext) ? 'file-code' : 'file'); };
const fields = async (f) => ({ ...(await putFile(f)), name: f.name, size: f.size, mime: f.type || mimeOf(f.name) });

async function readText(b) {
  const blob = b.blobId ? await blobs.blob(b.blobId) : await (await fetch(b.url)).blob(), all = await blob.text(), cut = all.slice(0, 200000);
  sheet(() => html`<pre class="eb-file-x">${cut}</pre>${all.length > cut.length && html`<p class="eb-tip">只顯示前面一部分，下載可以看全部</p>`}`, { title: nameOf(b), size: 'l' });
}
function FileBlock({ block, update, api, readOnly, selected }) {
  const { src, gone } = useFile(block), [open, setOpen] = useState(false), [swap, setSwap] = useState(false), name = nameOf(block), ext = extOf(name), kind = kindOf(block);
  const put = async (files) => { const [first, ...rest] = await Promise.all(files.map(fields)); update(first, { label: '放檔案' }); setSwap(false); if (rest.length) api.insert(rest.map((x) => createBlock('file', x)), block.id, { focus: false, label: '放檔案' }); };
  if (!(block.blobId || block.url) || swap) return readOnly ? null : html`<${Box} kind="file" ...${{ selected, readOnly }}><${Fill} icon="paperclip" title=${swap ? '換一個檔案' : '放一個檔案'} multiple onFiles=${put} url=${{ placeholder: '檔案的網址', onUrl: (t) => { const url = webUrl(t); update({ url, blobId: undefined, name: fileName(url) || url, size: 0, mime: mimeOf(url) }, { label: '放檔案' }); setSwap(false); } }}>${swap && html`<${Tool} n="x" label="不換了" onClick=${() => setSwap(false)} />`}</${Fill}></${Box}>`;
  const pdf = ext === 'pdf' || block.mime === 'application/pdf', plays = kind === 'audio' || kind === 'video';
  const show = async () => {
    if (gone) return toast('這個檔案不在這台裝置上', { tone: 'warn' });
    if (kind === 'image') return lightbox([{ blobId: block.blobId, url: block.url, caption: name }]);
    if (pdf && block.blobId && !isTouch.value) return setOpen(!open);           // 手機瀏覽器內嵌的 PDF 只看得到第一頁，改開新分頁
    if (TEXT.test(ext) && (block.blobId || !block.size || block.size < 5e6)) return readText(block).catch(() => window.open(src, '_blank', 'noopener'));
    if (pdf || block.url || plays) return void window.open(src, '_blank', 'noopener');
    return saveFile(block, name);
  };
  const more = () => [
    plays && !readOnly && { label: '在這裡播放', icon: 'play', run: () => api.replace([block.id], [createBlock(kind, { blobId: block.blobId, url: block.url, title: name.replace(/\.[^.]+$/, ''), indent: block.indent })], { label: '在這裡播放' }) },
    kind === 'image' && { label: '顯示成圖片', icon: 'image', run: () => api.replace([block.id], [createBlock('image', { blobId: block.blobId, url: block.url, indent: block.indent })], { label: '顯示成圖片' }) },
    { label: '改名稱', icon: 'pencil', run: async () => { const v = await prompt({ title: '檔案名稱', value: name }); if (v?.trim()) update({ name: v.trim() }, { label: '改檔名' }); } },
    { label: '換一個檔案', icon: 'replace', run: () => setSwap(true) }
  ];
  const info = [ext && ext.toUpperCase(), sizeText(block.size), gone && '不在這台裝置上'].filter(Boolean).join('・');
  return html`<${Box} kind="file" class=${cx(open && 'is-open')} ...${{ selected, readOnly }}>
    <div class="eb-file"><button type="button" class="eb-file-b" onClick=${show}><${Icon} n=${iconFor(block)} /><span><b>${name}</b>${info && html`<small>${info}</small>`}</span></button>
      <${Tool} n="download" label="下載" onClick=${() => saveFile(block, name)} />${!readOnly && html`<${More} items=${more} />`}</div>
    ${open && src && html`<div class="eb-frame is-pdf"><iframe src=${src} title=${name} /></div>`}</${Box}>`;
}
defineBlock({ type: 'file', name: '檔案', group: 'media', icon: 'paperclip', keywords: 'file pdf attachment 附件 文件 上傳', View: FileBlock, toText: (b) => nameOf(b) });
