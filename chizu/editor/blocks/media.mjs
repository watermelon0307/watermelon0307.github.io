// 圖片、相簿、檔案、網頁。錄音與影片在 play.mjs。
import { html, useRef, useState, useMemo } from '../../core/lib.mjs';
import { cx, pickFiles } from '../../core/ui/hooks.mjs';
import { Icon, IconBtn, Btn, Brand } from '../../core/ui/base.mjs';
import { menu, prompt, toast, lightbox } from '../../core/ui/overlay.mjs';
import { useSort } from '../../core/ui/sort.mjs';
import { blobs } from '../../core/blobs.mjs';
import { plainOf } from '../inline.mjs';
import { RichText } from '../rich.mjs';
import { Inline } from '../inline-view.mjs';
import { useSrc, PickRow, Lost, saveFile, saveAs, useJustAdded } from './pick.mjs';
import { audio, video } from './play.mjs';
import { embedOf, siteName } from './sites.mjs';

const own = (ed, id) => !!ed && ed.picked.value.has(id);
// 圖說：沒寫時平常不出現，選到那一塊才看得到「加上說明」
export function Caption({ b, ed, up, on }) {
  if (!ed) return b.caption ? html`<figcaption class="ed-cap"><${Inline} content=${b.caption} /></figcaption>` : null;
  return b.caption || on ? html`<figcaption class="ed-cap"><${RichText} id=${b.id + '/caption'} value=${b.caption} singleLine placeholder="加上說明" onChange=${(v, o) => up({ caption: v }, { merge: o.merge ? 'cap' : undefined })} onEnter=${() => ed.leave(b.id, 1)} onLeave=${(d) => ed.leave(b.id, d)} /></figcaption>` : null;
}

function Image({ b, ed, up }) {
  const { src, lost } = useSrc(b), fig = useRef(), on = own(ed, b.id), alt = b.alt || plainOf(b.caption), [bad, setBad] = useState(false);
  if (!b.blobId && !b.url) return ed ? html`<${PickRow} id=${b.id} icon="image" text="加一張圖片" accept="image/*" multiple onFiles=${async (f) => { up(await saveFile(f[0]), { label: '加上圖片' }); if (f.length > 1) ed.addFiles(f.slice(1), { id: b.id }); }} onUrl=${(url) => up({ url })} />` : null;
  if (lost || bad) return lost ? html`<${Lost} name=${plainOf(b.caption)} />` : html`<div class="ed-pick is-lost"><${Icon} n="image-off" /><p>這張圖片讀不到了：${b.url || '檔案可能壞掉'}</p>${ed && html`<span><${Btn} size="s" onClick=${() => up({ url: undefined, blobId: undefined })}>換一張</${Btn}></span>`}</div>`;
  const show = () => lightbox([{ url: src, caption: plainOf(b.caption) }]);
  const drag = (side) => (e) => {
    e.preventDefault(); e.stopPropagation(); const box = fig.current.parentElement.getBoundingClientRect(), t = e.currentTarget, r = fig.current.getBoundingClientRect(), mid = r.left + r.width / 2; t.setPointerCapture(e.pointerId); let w = b.w;
    const mv = (m) => { const half = b.align && b.align !== 'center' ? (side > 0 ? m.clientX - r.left : r.right - m.clientX) : Math.abs(m.clientX - mid) * 2; w = Math.round(Math.max(10, Math.min(100, (half / box.width) * 100))); fig.current.style.width = w + '%'; };
    const end = () => { t.removeEventListener('pointermove', mv); t.removeEventListener('pointerup', end); t.removeEventListener('pointercancel', end); if (w !== b.w) up({ w }, { label: '改圖片大小' }); }; t.addEventListener('pointermove', mv); t.addEventListener('pointerup', end); t.addEventListener('pointercancel', end);
  };
  const more = (e) => menu(e, [{ label: '換一張', icon: 'image', run: async () => { const f = await pickFiles({ accept: 'image/*' }); if (f?.[0]) up(await saveFile(f[0])); } }, { label: '給看不到圖的人的說明', icon: 'accessibility', run: async () => { const v = await prompt({ title: '圖片裡有什麼', value: b.alt || '', placeholder: '例如：窗邊的貓在睡覺' }); if (v != null) up({ alt: v.trim() || undefined }); } }, { label: '點圖片會打開的網址', icon: 'link-2', run: async () => { const v = await prompt({ title: '點圖片會打開的網址', value: b.href || '', placeholder: 'https://' }); if (v != null) up({ href: v.trim() || undefined }); } }, '-', ...[['left', '靠左', 'align-left'], ['center', '置中', 'align-center'], ['right', '靠右', 'align-right']].map(([v, label, icon]) => ({ label, icon, checked: (b.align || 'center') === v, run: () => up({ align: v === 'center' ? undefined : v }) })), '-', ...[25, 50, 75, 100].map((w) => ({ label: w + '%', icon: 'move-horizontal', checked: b.w === w, run: () => up({ w }) })), '-', { label: '下載', icon: 'download', run: async () => { const o = b.blobId && await blobs.get(b.blobId); saveAs(o?.blob || b.url, o?.name || '圖片.png'); } }], { title: '圖片' });
  const img = html`<img src=${src || undefined} alt=${alt} loading="lazy" draggable=${false} onError=${() => src && setBad(true)} />`;
  return html`<figure class=${cx('ed-fig', b.align && 'al-' + b.align)} ref=${fig} style=${{ width: b.w + '%' }}>
    <div class="ed-fig-i">${ed ? html`<button type="button" class="ed-fig-b" aria-label=${alt ? '圖片：' + alt : '圖片'} onClick=${() => (on ? show() : ed.pick([b.id]))} onDblClick=${show}>${img}</button>` : b.href ? html`<a href=${b.href} target="_blank" rel="noopener noreferrer">${img}</a>` : html`<button type="button" class="ed-fig-b" aria-label="放大圖片" onClick=${show}>${img}</button>`}
      ${ed && html`<div class="ed-fig-bar"><${IconBtn} n="maximize-2" label="放大" size="s" onClick=${show} /><${IconBtn} n="ellipsis" label="圖片的更多動作" size="s" onClick=${more} /></div><i class="ed-rz is-l" onPointerDown=${drag(-1)} /><i class="ed-rz is-r" onPointerDown=${drag(1)} />`}</div>
    <${Caption} b=${b} ed=${ed} up=${up} on=${on} /></figure>`;
}

function Shot({ x, i, onOpen, onMenu }) { const { src, lost } = useSrc(x); return html`<div class=${cx('ed-ga-i', lost && 'is-lost')} data-id=${String(i)} onContextMenu=${onMenu}><button type="button" onClick=${onOpen} aria-label=${plainOf(x.caption) || '第 ' + (i + 1) + ' 張'}>${src ? html`<img src=${src} alt=${plainOf(x.caption)} loading="lazy" draggable=${false} />` : html`<${Icon} n=${lost ? 'cloud-off' : 'image'} />`}</button>${x.caption && html`<small>${plainOf(x.caption)}</small>`}${onMenu && html`<${IconBtn} n="ellipsis" label="這張照片的動作" size="s" onClick=${onMenu} />`}</div>`; }
function Gallery({ b, ed, up }) {
  const list = useRef(), items = b.items, look = b.layout || 'grid';
  const add = async (files) => { const more = []; for (const f of files) more.push({ ...(await saveFile(f)), caption: '' }); up((x) => ({ items: [...x.items, ...more] }), { label: `加上 ${more.length} 張照片` }); };
  useSort(list, { onSort: ({ id, index }) => { const n = items.slice(), [m] = n.splice(+id, 1); n.splice(index, 0, m); up({ items: n }, { label: '換照片順序' }); } });
  const open = async (i) => lightbox((await Promise.all(items.map(async (x) => ({ url: (x.blobId && await blobs.url(x.blobId)) || x.url, caption: plainOf(x.caption) })))).filter((x) => x.url), i);
  const act = (i) => (e) => { e.preventDefault(); menu(e, [{ label: '說明', icon: 'type', run: async () => { const v = await prompt({ title: '照片說明', value: plainOf(items[i].caption) }); if (v != null) up((x) => ({ items: x.items.map((y, k) => (k === i ? { ...y, caption: v.trim() } : y)) })); } }, i > 0 && { label: '往前移', icon: 'arrow-left', run: () => up((x) => { const n = x.items.slice(); [n[i - 1], n[i]] = [n[i], n[i - 1]]; return { items: n }; }) }, i < items.length - 1 && { label: '往後移', icon: 'arrow-right', run: () => up((x) => { const n = x.items.slice(); [n[i + 1], n[i]] = [n[i], n[i + 1]]; return { items: n }; }) }, { label: '拿掉這張', icon: 'trash-2', danger: true, run: () => up((x) => ({ items: x.items.filter((_, k) => k !== i) }), { label: '拿掉一張照片' }) }]); };
  if (!items.length) return ed ? html`<${PickRow} id=${b.id} icon="images" text="加幾張照片，排成一面" accept="image/*" multiple onFiles=${add} />` : null;
  return html`<div class="ed-ga-w"><div class=${cx('ed-ga', 'is-' + look, items.length < 3 && 'is-few')} ref=${list} data-list=${'ga' + b.id} data-axis="grid">${items.map((x, i) => html`<${Shot} key=${(x.blobId || x.url) + i} x=${x} i=${i} onOpen=${() => open(i)} onMenu=${ed && act(i)} />`)}</div>
    ${ed && html`<div class="ed-under"><${Btn} size="s" kind="plain" icon="plus" onClick=${async () => { const f = await pickFiles({ accept: 'image/*', multiple: true }); if (f?.length) add([...f]); }}>加照片</${Btn}><span role="radiogroup" aria-label="排法">${[['grid', 'grid-2x2', '整齊排'], ['masonry', 'layout-dashboard', '照原本的高度'], ['row', 'gallery-horizontal', '一列左右滑']].map(([v, n, l]) => html`<${IconBtn} key=${v} n=${n} label=${l} size="s" on=${look === v} onClick=${() => up({ layout: v })} />`)}</span></div>`}</div>`;
}

const FILE_ICON = [[/pdf/, 'file-text'], [/^image\//, 'image'], [/^audio\//, 'music'], [/^video\//, 'video'], [/zip|rar|7z|tar|compressed/, 'file-archive'], [/sheet|excel|csv/, 'file-spreadsheet'], [/presentation|powerpoint/, 'presentation'], [/word|document|text|markdown/, 'file-text'], [/json|javascript|html|xml|css/, 'file-code']];
export const fileIcon = (mime = '', name = '') => FILE_ICON.find(([re]) => re.test(mime) || re.test(name.split('.').pop()))?.[1] || 'file';
export const fmtSize = (n) => (!n ? '' : n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : n < 1073741824 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1073741824).toFixed(2) + ' GB');
function File({ b, ed, up }) {
  if (!b.blobId && !b.url) return ed ? html`<${PickRow} id=${b.id} icon="paperclip" text="附一個檔案" multiple onFiles=${async (f) => { up({ ...(await saveFile(f[0])), name: f[0].name, size: f[0].size, mime: f[0].type }, { label: '附上檔案' }); if (f.length > 1) ed.addFiles(f.slice(1), { id: b.id }); }} onUrl=${(url) => up({ url, name: decodeURIComponent(url.split(/[?#]/)[0].split('/').pop() || url) })} />` : null;
  const get = async () => { if (!b.blobId) return b.url; const o = await blobs.get(b.blobId); if (!o) toast('這個檔案不在這台裝置上', { tone: 'warn', icon: 'cloud-off' }); return o?.blob; };
  const open = async () => { const f = await get(); if (!f) return; const u = typeof f === 'string' ? f : await blobs.url(b.blobId); if (/^image\//.test(b.mime)) { lightbox([{ url: u, caption: b.name }]); return; } if (typeof f === 'string' || /pdf|^text\/|^audio\/|^video\//.test(b.mime)) window.open(u, '_blank', 'noopener'); else saveAs(f, b.name); };
  return html`<div class="ed-file"><button type="button" onClick=${open}><${Icon} n=${fileIcon(b.mime, b.name)} /><span><b>${b.name || '檔案'}</b><small>${[(b.name.split('.').pop() || '').toUpperCase().slice(0, 6), fmtSize(b.size)].filter(Boolean).join('・')}</small></span></button><${IconBtn} n="download" label="下載" onClick=${async () => { saveAs(await get(), b.name || '檔案'); }} />${ed && html`<${IconBtn} n="pencil" label="改名" onClick=${async () => { const v = await prompt({ title: '檔名', value: b.name }); if (v?.trim()) up({ name: v.trim() }); }} />`}</div>`;
}

function Embed({ b, ed, up }) {
  const [on, set] = useState(false), [v, type] = useState(''), r = useJustAdded(b.id), site = useMemo(() => embedOf(b.url), [b.url]);
  const go = (e) => { e?.preventDefault(); const u = v.trim(); if (!u) return; const x = /^https?:\/\//i.test(u) ? u : 'https://' + u; try { new URL(x); up({ url: x }, { label: '加上網頁' }); } catch { toast('這不像一個網址', { tone: 'warn' }); } };
  if (!b.url) return ed ? html`<form class="ed-pick" ref=${r} onSubmit=${go}><${Icon} n="globe" /><input class="ed-pick-in" value=${v} onInput=${(e) => type(e.target.value)} placeholder="貼上網址：文章、YouTube、Spotify、地圖…" aria-label="網址" inputmode="url" /><span><${Btn} size="s" type="submit" disabled=${!v.trim()} onClick=${go}>放進來</${Btn}></span></form>` : null;
  const drag = (e) => { e.preventDefault(); const y = e.clientY, h = b.h, t = e.currentTarget, f = t.previousElementSibling; t.setPointerCapture(e.pointerId); let n = h; const mv = (m) => { n = Math.round(Math.max(120, Math.min(1200, h + m.clientY - y))); f.style.height = n + 'px'; }, end = () => { t.removeEventListener('pointermove', mv); t.removeEventListener('pointerup', end); if (n !== h) up({ h: n }); }; t.addEventListener('pointermove', mv); t.addEventListener('pointerup', end); };
  const title = b.title || siteName(b.url);
  return html`<div class="ed-em">${on && html`<iframe class="ed-em-f" src=${site.src} title=${title} style=${{ height: site.h ? site.h + 'px' : b.h + 'px', aspectRatio: site.ratio }} loading="lazy" referrerpolicy="strict-origin-when-cross-origin" sandbox=${site.sandbox} allow="fullscreen; encrypted-media; picture-in-picture; clipboard-write" allowfullscreen />${ed && !site.h && !site.ratio && html`<i class="ed-em-rz" onPointerDown=${drag} />`}`}
    <div class="ed-em-c"><a href=${b.url} target="_blank" rel="noopener noreferrer">${site.brand ? html`<${Brand} id=${site.brand} size=${21} />` : html`<${Icon} n=${site.icon} />`}<span><b>${title}</b><small>${b.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</small></span></a>${!on ? html`<${Btn} size="s" kind="plain" icon=${site.play ? 'play' : 'app-window'} onClick=${() => set(true)}>${site.play ? '在這裡播放' : '在這裡打開'}</${Btn}>` : html`<${IconBtn} n="chevrons-down-up" label="收起來" size="s" onClick=${() => set(false)} />`}${ed && html`<${IconBtn} n="pencil" label="改標題" size="s" onClick=${async () => { const t = await prompt({ title: '標題', value: title }); if (t != null) up({ title: t.trim() || undefined }); }} />`}</div></div>`;
}
export default { image: Image, gallery: Gallery, file: File, embed: Embed, audio, video };
