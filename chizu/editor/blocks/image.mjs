// 圖片與圖庫。圖片拖左右邊調寬；圖庫有格線、瀑布、輪播三種排法。第一下選取，選到之後再點才放大。
import { html, useRef, useState, useEffect } from '../../core/lib.mjs';
import { cx, pickFiles } from '../../core/ui/hooks.mjs';
import { Icon } from '../../core/ui/base.mjs';
import { menu, prompt, lightbox, toast } from '../../core/ui/overlay.mjs';
import { useSort } from '../../core/ui/sort.mjs';
import { inlineText } from '../../fmt/blocks.mjs';
import { defineBlock, createBlock } from '../registry.mjs';
import { Inline } from '../inline-view.mjs';
import { Box, Tool, More, Fill, Caption, useFile, putFile, saveFile, webUrl, dragBy, clamp } from './kit.mjs';

const PICK = 'image/*';
const measure = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok({ nw: i.naturalWidth, nh: i.naturalHeight }); i.onerror = () => ok({}); i.src = src; });
// 記下原本的大小：下次打開時先留好位置，文章不會跳
async function fromFile(file) {
  if (file.type && !file.type.startsWith('image/')) throw new Error(`「${file.name}」不是圖片`);
  const src = URL.createObjectURL(file), size = await measure(src);
  URL.revokeObjectURL(src);
  if (!size.nw) throw new Error('這張圖打不開，換成 JPG 或 PNG 再試一次');
  return { ...(await putFile(file)), ...size };
}
async function fromUrl(text) {
  const url = /^data:image\//.test(text) ? text : webUrl(text), size = await measure(url);
  if (!size.nw) throw new Error('這個網址載不到圖片。如果是網頁，在圖片上按右鍵複製圖片網址');
  return { url, blobId: undefined, ...size };
}

export function Picture({ item, alt, onReady }) {
  const { src, gone } = useFile(item), [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  if (gone || bad) return html`<span class="eb-img-x"><${Icon} n="image-off" /><span>${gone ? '這張圖不在這台裝置上' : '這張圖載不到'}</span></span>`;
  return html`<img src=${src || undefined} alt=${alt ?? item.alt ?? ''} width=${item.nw} height=${item.nh} loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable=${false} onError=${() => src && setBad(true)} onLoad=${(e) => onReady?.(e.target)} />`;
}
const lightItem = (x) => ({ blobId: x.blobId, url: x.url, caption: inlineText(x.caption || '') || x.alt || '' });
// 第一下是選取，所以要記得按下去的那一刻選了沒
function useSecondTap(selected, readOnly, fn) {
  const was = useRef(false);
  return { onPointerDown: () => { was.current = selected; }, onClick: (e) => { if (readOnly || was.current) fn(e); }, onDblClick: (e) => { if (!readOnly && !was.current) fn(e); } };
}

const ALIGN = [['left', '靠左', 'align-start-vertical'], ['center', '置中', 'align-center-vertical'], ['right', '靠右', 'align-end-vertical']], SNAP = [25, 33, 50, 67, 75, 100];
const alignOf = (b) => (b.align === 'left' || b.align === 'right' ? b.align : 'center');

function ImageBlock({ block, update, api, readOnly, selected }) {
  const box = useRef(), [room, setRoom] = useState(0), [live, setLive] = useState(null), [cap, setCap] = useState(false), [swap, setSwap] = useState(false);
  const has = !!(block.blobId || block.url), align = alignOf(block), w = live ?? block.w ?? 100, zoom = () => lightbox([lightItem(block)]);
  useEffect(() => { if (!box.current) return undefined; const ro = new ResizeObserver(([e]) => setRoom(Math.round(e.contentRect.width))); ro.observe(box.current); return () => ro.disconnect(); }, [has, swap]);
  const tap = useSecondTap(selected, readOnly, zoom);
  const put = async (files) => {
    const [first, ...rest] = await Promise.all(files.map(fromFile));
    update(first, { label: '放圖片' }); setSwap(false);
    if (rest.length) api.insert(rest.map((x) => createBlock('image', x)), block.id, { focus: false, label: '放圖片' });
  };
  if (!has || swap) {
    if (readOnly) return null;
    return html`<${Box} kind="image" ...${{ selected, readOnly }}><${Fill} icon="image" title=${swap ? '換一張圖片' : '放一張圖片'} accept=${PICK} multiple camera="拍照" onFiles=${put} url=${{ placeholder: '圖片網址', onUrl: async (t) => { update(await fromUrl(t), { label: '放圖片' }); setSwap(false); } }}>${swap && html`<${Tool} n="x" label="不換了" onClick=${() => setSwap(false)} />`}</${Fill}></${Box}>`;
  }
  // 小圖預設不放大到模糊；自己拉大的就照拉的
  const style = { width: w >= 100 && block.nw ? `min(100%, ${block.nw}px)` : w + '%' };
  const size = (px) => { const all = box.current.clientWidth, v = clamp((px / all) * 100, 10, 100), near = SNAP.find((s) => Math.abs(s - v) < 1.6), at = near ?? Math.round(v); return at >= 100 && block.nw < all ? 99 : at; };
  const grip = (side) => {
    const dir = (side === 'l' ? -1 : 1) * (align === 'center' ? 2 : 1), now = () => box.current.querySelector('.eb-img-w').offsetWidth;
    const down = (e) => { const from = now(); dragBy(e, { move: (dx) => setLive(size(from + dx * dir)), done: (dx) => { setLive(null); if (dx) update({ w: size(from + dx * dir) }, { label: '調整圖片大小' }); } }); };
    const key = (e) => { const d = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5 }[e.key]; if (d) { e.preventDefault(); update({ w: clamp(Math.round((now() / box.current.clientWidth) * 100) + d, 10, 100) }, { label: '調整圖片大小', merge: 'w' + block.id }); } };
    return html`<i class=${'eb-rs is-' + side} data-live="" role="slider" tabindex="0" aria-label="圖片寬度" aria-valuemin="10" aria-valuemax="100" aria-valuenow=${Math.round(w)} onPointerDown=${down} onKeyDown=${key} />`;
  };
  const more = () => [
    { label: '換一張', icon: 'replace', run: () => setSwap(true) },
    { label: '給看不到圖的人的說明', icon: 'accessibility', run: async () => { const alt = await prompt({ title: '圖片裡有什麼', text: '念給看不到圖的人聽，搜尋也找得到', value: block.alt || '', multiline: true }); if (alt !== null) update({ alt: alt.trim() }, { label: '圖片說明' }); } },
    w < 100 && { label: '放回滿版', icon: 'move-horizontal', run: () => update({ w: 100 }, { label: '調整圖片大小' }) },
    { label: '下載', icon: 'download', run: () => saveFile(block) }
  ];
  const all = room || 720, shown = Math.min(all, w >= 100 && block.nw ? block.nw : (all * w) / 100), slim = shown < 210;      // 圖太窄，工具放到旁邊才不會把圖蓋住
  return html`<${Box} kind="image" class=${cx('al-' + align, live && 'is-sizing', slim && 'is-slim')} ...${{ selected, readOnly }}>
    <figure ref=${box}><div class="eb-img-w" style=${style}>
      <div class="eb-img" ...${tap}><${Picture} item=${block} onReady=${(el) => { if (!readOnly && !block.nw && el.naturalWidth) update({ nw: el.naturalWidth, nh: el.naturalHeight }, { merge: 'size' + block.id }); }} /></div>
      ${!readOnly && html`${shown > 40 && html`${align !== 'left' && grip('l')}${align !== 'right' && grip('r')}`}${live && html`<span class="eb-rs-n">${Math.round(live)}%</span>`}
        <div class="eb-tl" role="toolbar" aria-label="圖片工具">
          <${Tool} n=${ALIGN.find((x) => x[0] === align)[2]} label="對齊" aria-haspopup="menu" onClick=${(e) => menu(e.currentTarget, ALIGN.map(([v, label, icon]) => ({ label, icon, checked: v === align, run: () => update({ align: v }, { label: '圖片對齊' }) })))} />
          <${Tool} n="text-cursor-input" label="說明" on=${!!(cap || block.caption)} onClick=${() => setCap(true)} />
          <${Tool} n="maximize-2" label="放大看" onClick=${zoom} /><${More} items=${more} /></div>`}</div>
    ${(cap || block.caption) && html`<${Caption} value=${block.caption} readOnly=${readOnly} onChange=${(caption) => update({ caption }, { merge: 'cap' + block.id, label: '圖片說明' })} onLeave=${(dir) => api.leave(block.id, dir)} />`}</figure></${Box}>`;
}

const LAYOUTS = [['grid', '格線', 'layout-grid'], ['masonry', '瀑布', 'layout-dashboard'], ['carousel', '輪播', 'gallery-horizontal']];
function GalleryBlock(p) {
  const { block, update, readOnly, selected } = p, items = block.items || [], set = (next, label) => update({ items: next }, { label }), add = async (files) => set([...items, ...(await Promise.all(files.map(fromFile)))], '加圖片');
  if (items.length) return html`<${Wall} ...${{ ...p, items, set, add }} />`;
  return readOnly ? null : html`<${Box} kind="gallery" ...${{ selected, readOnly }}><${Fill} icon="images" title="放幾張圖片" pick="選圖片" accept=${PICK} multiple camera="拍照" onFiles=${add} url=${{ placeholder: '圖片網址', onUrl: async (t) => set([...items, await fromUrl(t)], '加圖片') }} /></${Box}>`;
}
function Wall({ block, update, readOnly, selected, items, set, add }) {
  const list = useRef(), layout = LAYOUTS.some(([v]) => v === block.layout) ? block.layout : 'grid', [at, setAt] = useState(0);
  useSort(list, { disabled: readOnly || !selected, onSort: ({ id, index }) => { const a = items.slice(), [x] = a.splice(+id, 1); a.splice(index, 0, x); set(a, '調整圖片順序'); } });
  const was = useRef(false), open = (i) => lightbox(items.map(lightItem), i);
  const itemMenu = (e, x, i) => menu(e.currentTarget, [
    { label: '放大看', icon: 'maximize-2', run: () => open(i) },
    { label: '說明', icon: 'text-cursor-input', run: async () => { const caption = await prompt({ title: '圖片說明', value: x.caption || '' }); if (caption !== null) set(items.map((o, j) => (j === i ? { ...o, caption: caption.trim() } : o)), '圖片說明'); } },
    i > 0 && { label: '放到最前面', icon: 'chevrons-left', run: () => set([x, ...items.filter((o) => o !== x)], '調整圖片順序') },
    { label: '下載', icon: 'download', run: () => saveFile(x) }, '-',
    { label: '拿掉這張', icon: 'trash', danger: true, run: () => set(items.filter((o) => o !== x), '拿掉圖片') }
  ]);
  const slide = (d) => { const el = list.current; el.scrollTo({ left: (at + d) * el.clientWidth, behavior: 'smooth' }); };
  return html`<${Box} kind="gallery" class=${'is-' + layout} ...${{ selected, readOnly }} tools=${html`${LAYOUTS.map(([v, label, n]) => html`<${Tool} key=${v} n=${n} label=${label} on=${v === layout} onClick=${() => update({ layout: v }, { label: '圖庫排法' })} />`)}
      <${Tool} n="image-plus" label="加圖片" onClick=${async () => { const f = await pickFiles({ accept: PICK, multiple: true }); if (f.length) add(f).catch((e) => toast(e.message, { tone: 'warn' })); }} />`}>
    <div class="eb-gal" ref=${list} data-list="" data-axis=${layout === 'carousel' ? 'x' : 'grid'} data-live=${selected ? '' : undefined} onPointerDown=${() => { was.current = selected; }} onScroll=${layout === 'carousel' ? (e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth)) : undefined}>
      ${items.map((x, i) => html`<figure class="eb-gal-i" key=${(x.blobId || x.url) + i} data-id=${i}>
        <div class="eb-gal-p" onClick=${() => { if (readOnly || was.current) open(i); }}><${Picture} item=${x} /></div>
        ${x.caption && html`<figcaption><${Inline} content=${x.caption} plain /></figcaption>`}
        ${!readOnly && html`<button type="button" class="eb-gal-m" aria-label="這張圖片的選單" onClick=${(e) => itemMenu(e, x, i)}><${Icon} n="ellipsis" /></button>`}</figure>`)}</div>
    ${layout === 'carousel' && items.length > 1 && html`<div class="eb-car"><button type="button" class="eb-t" aria-label="上一張" disabled=${at === 0} onClick=${() => slide(-1)}><${Icon} n="chevron-left" /></button><span>${at + 1}／${items.length}</span><button type="button" class="eb-t" aria-label="下一張" disabled=${at >= items.length - 1} onClick=${() => slide(1)}><${Icon} n="chevron-right" /></button></div>`}</${Box}>`;
}

const words = (x) => [inlineText(x.caption || ''), x.alt].filter(Boolean).join(' ');
defineBlock({ type: 'image', name: '圖片', group: 'media', icon: 'image', keywords: 'image photo picture 照片 相片 拍照 截圖', View: ImageBlock, toText: words, turnInto: ['gallery'], from: (b) => ({ ...(b.items?.[0] || {}), content: undefined }) });
defineBlock({ type: 'gallery', name: '圖庫', group: 'media', icon: 'images', keywords: 'gallery album carousel masonry 相簿 輪播 瀑布 多張照片', View: GalleryBlock, toText: (b) => (b.items || []).map(words).filter(Boolean).join('\n'),
  from: (b) => ({ items: b.blobId || b.url ? [{ blobId: b.blobId, url: b.url, caption: b.caption, alt: b.alt, nw: b.nw, nh: b.nh }] : [] }) });
