// 素材：圖片、顏色、連結。用標籤找；在參考板裡挑幾個放上去。
import { html, useState, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { imagesFrom } from '../../core/image.mjs';
import { inkOn } from '../../core/color.mjs';
import { Page, Btn, IconBtn, Icon, Img, Chip, Empty, Search, Field, Input, TagField, menu, sheet, prompt, usePress, useFileDrop, pickFiles, download, copyText, toast, cx } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { blobs } from '../../core/blobs.mjs';
import * as D from './data.mjs';
import { safe } from './view.mjs';

const put = async (files) => { const l = await safe(() => D.addAssets(files)); if (l?.length) toast(l.length > 1 ? `收進 ${l.length} 個素材` : '收進來了', { undo: true, icon: 'images' }); return l; };
export const addMenu = () => [{ label: '圖片', icon: 'image-plus', run: async () => { const f = await pickFiles({ accept: 'image/*', multiple: true }); if (f.length) put(f); } }, { label: '顏色', icon: 'palette', run: async () => { const t = await prompt({ title: '收進顏色', placeholder: '#FFD46A', validate: (v) => (/^#?[0-9a-f]{6}$/i.test(v.trim()) ? '' : '寫成 #FFD46A 這樣') }); if (t) D.addColor('#' + t.trim().replace('#', '')); } }, { label: '連結', icon: 'link', run: async () => { const t = await prompt({ title: '收進連結', placeholder: 'https://', validate: (v) => (/^https?:\/\/\S+\.\S+/.test(v.trim()) ? '' : '貼上完整的網址') }); if (t) D.addLink(t.trim()); } }];
const copyHex = async (hex) => { if (await copyText(hex)) toast(`已複製 ${hex}`); };
async function toBoard(list, go) { const l = D.boardsAll(); return [...l.slice(0, 12).map((b) => ({ label: store.get(b.id)?.title || '沒有名稱', icon: 'images-square', run: () => { D.saveDoc(b.id, { nodes: [...b.nodes, ...stamp(D.nodesOf(list, null0(b), b.nodes), b)], edges: b.edges }, '放進參考板'); toast('放上去了', { undo: true, action: { label: '去看看', run: () => go('#/board/' + b.id) } }); } })), l.length && '-', { label: '新的參考板', icon: 'plus', run: () => { const b = D.addBoard(''); D.saveDoc(b.id, { nodes: stamp(D.nodesOf(list, { x: 0, y: 0 }), b), edges: [] }); go('#/board/' + b.id); } }].filter(Boolean); }
const null0 = (b) => ({ x: Math.min(0, ...b.nodes.map((n) => n.x)), y: b.nodes.length ? Math.max(...b.nodes.map((n) => n.y + n.h)) + 200 : 0 }), stamp = (nodes, b) => { let z = Math.max(0, ...(b.nodes || []).map((n) => n.z || 0)); return nodes.map((n, i) => ({ ...n, id: 'a' + Date.now().toString(36) + i, rot: 0, z: ++z })); };

export function Tile({ a, on, onPick, open }) {
  const press = usePress((at) => !onPick && menu(at, menuOf(a, open), { title: D.nameOf(a) })), hit = () => (onPick ? onPick(a) : open(a));
  return html`<button type="button" class=${cx('bd-a', 'k-' + a.type, on && 'is-on')} style=${a.type === 'image' ? { aspectRatio: String(Math.max(0.55, Math.min(2.2, a.ratio || 1))) } : a.type === 'color' ? { background: a.hex, color: inkOn(a.hex) } : undefined} aria-pressed=${onPick ? !!on : undefined} aria-label=${D.nameOf(a)} ...${press} onClick=${hit}>
    ${a.type === 'image' ? html`<${Img} id=${a.blobId} alt="" />` : a.type === 'color' ? html`<b>${a.title}</b>${a.title !== a.hex && html`<small>${a.hex}</small>`}` : html`<${Icon} n="link" /><b>${a.title}</b>`}${on && html`<i class="bd-ok"><${Icon} n="check" /></i>`}</button>`;
}
const menuOf = (a, open) => [{ label: '打開', icon: 'maximize-2', run: () => open(a) }, a.type === 'color' && { label: '複製色碼', icon: 'copy', run: () => copyHex(a.hex) }, a.type === 'link' && { label: '打開網頁', icon: 'external-link', run: () => window.open(a.url, '_blank', 'noopener') }, { label: a.pinned ? '取消釘選' : '釘選', icon: 'pin', run: () => store.update(a.id, { pinned: !a.pinned }, { label: '釘選' }) }, { label: '丟掉', icon: 'trash', danger: true, run: () => { store.remove([a.id], { label: '丟掉素材' }); toast('移到垃圾桶', { undo: true, icon: 'trash' }); } }].filter(Boolean);

const openOne = (a, go) => sheet(({ close }) => html`<${One} id=${a.id} close=${close} go=${go} />`, { title: { image: '圖片', color: '顏色', link: '連結' }[a.type], size: 'm' });
function One({ id, close, go }) {
  const a = store.get(id); if (!a || a.deletedAt) return null; const up = (p, merge) => store.update(id, p, { label: '改素材', merge: merge && merge + id });
  return html`<div class="bd-one">${a.type === 'image' ? html`<${Img} class="bd-pic" id=${a.blobId} alt=${a.title || '素材'} />` : a.type === 'color' ? html`<div class="bd-big" style=${{ background: a.hex }} />` : html`<a class="bd-url" href=${a.url} target="_blank" rel="noopener noreferrer">${a.url}</a>`}
    ${(a.colors?.length > 0 || a.type === 'color') && html`<div class="bd-pal">${(a.colors || [a.hex]).map((c) => html`<button type="button" key=${c} title=${c} aria-label=${`複製 ${c}`} style=${{ background: c, color: inkOn(c) }} onClick=${() => copyHex(c)}>${c.slice(1)}</button>`)}</div>`}
    <${Field} label="名稱"><${Input} value=${a.title} onInput=${(title) => up({ title }, 't')} placeholder="可以不寫" /></${Field}><${Field} label="標籤"><${TagField} value=${a.tags || []} onChange=${(tags) => up({ tags })} /></${Field}>
    <footer><${IconBtn} n="trash" label="丟掉" onClick=${() => { store.remove([id], { label: '丟掉素材' }); toast('移到垃圾桶', { undo: true, icon: 'trash' }); close(); }} />${a.type === 'image' && html`<${IconBtn} n="download" label="存下來" onClick=${async () => { const r = await blobs.get(a.blobId); if (r) download(r.blob, r.name || '素材'); }} />`}<span class="sp" /><${Btn} icon="images-square" onClick=${async (e) => { const at = e.currentTarget; menu(at, await toBoard([a], (h) => { close(); go(h); }), { title: '放到哪一塊' }); }}>放到參考板</${Btn}></footer></div>`;
}

const KIND = [['', '全部'], ['image', '圖片'], ['color', '顏色'], ['link', '連結']];
function useFind() { const [q, setQ] = useState(''), [tag, setTag] = useState(''), kind = settings.get('board.kind', ''), all = D.assets(), t = q.trim().toLowerCase(), list = all.filter((a) => (!kind || a.type === kind) && (!tag || (a.tags || []).includes(tag)) && (!t || [a.title, a.url, a.hex, ...(a.tags || [])].join(' ').toLowerCase().includes(t))); return { q, setQ, tag, setTag, kind, all, list, tags: D.tagsIn(all) }; }
const Filters = ({ f }) => html`<div class="bd-f"><${Search} value=${f.q} onInput=${f.setQ} placeholder="找素材" /><div class="cz-chips">${KIND.filter(([k]) => !k || f.all.some((a) => a.type === k)).map(([k, n]) => html`<${Chip} key=${k} on=${f.kind === k && !f.tag} onClick=${() => { settings.set('board.kind', k || undefined); f.setTag(''); }}>${n}</${Chip}>`)}${f.tags.slice(0, 12).map((t) => html`<${Chip} key=${'t' + t} on=${f.tag === t} onClick=${() => f.setTag(f.tag === t ? '' : t)}>#${t}</${Chip}>`)}</div></div>`;
/** 瀑布：一欄一欄放，哪一欄短就放哪一欄 */
export function Wall({ list, cols, tile }) { const l = Array.from({ length: cols }, () => ({ h: 0, items: [] })); for (const a of list) { const c = l.reduce((m, x) => (x.h < m.h - 0.01 ? x : m)); c.items.push(a); c.h += a.type === 'image' ? 1 / Math.max(0.55, Math.min(2.2, a.ratio || 1)) : 0.5; } return html`<div class="bd-w">${l.map((c, i) => html`<div key=${i}>${c.items.map(tile)}</div>`)}</div>`; }

export function AssetsPage({ tabs }) {
  const pane = usePane(), f = useFind(), r = useRef(), [n, more] = useState(60), cols = Math.max(2, Math.min(6, Math.floor((pane.width - 40) / 180))), open = (a) => openOne(a, pane.go); usePlace({ title: '素材', ids: [] }); useFileDrop(r, { onDrop: (dt) => safe(async () => { const l = await imagesFrom(dt); if (l.length) put(l); }) });
  const add = (e) => menu(e.currentTarget, addMenu());
  return html`<${Page} class="bd" title="參考板" tabs=${tabs} actions=${f.all.length > 0 && (pane.size === 'narrow' ? html`<${IconBtn} n="plus" kind="primary" label="收進素材" onClick=${add} />` : html`<${Btn} kind="primary" icon="plus" onClick=${add}>收進素材</${Btn}>`)}><div class="bd-drop" ref=${r}>
    ${!f.all.length ? html`<${Empty} icon="library" title="常用的圖和顏色收在這裡" text="之後做參考板、寫筆記都拿得到。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${add}>收進素材</${Btn}>`} />` : html`<${Filters} f=${f} />${f.list.length ? html`<${Wall} cols=${cols} list=${f.list.slice(0, n)} tile=${(a) => html`<${Tile} key=${a.id} a=${a} open=${open} />`} />${f.list.length > n && html`<div class="bd-more"><${Btn} onClick=${() => more(n + 60)}>再看 ${Math.min(60, f.list.length - n)} 個</${Btn}></div>`}` : html`<p class="cz-dim">沒有符合的素材。</p>`}`}</div></${Page}>`;
}
/** 在板子裡挑素材：可以一次挑好幾個 */
export const pickAssets = () => sheet(({ close }) => html`<${Pick} close=${close} />`, { title: '素材', icon: 'library', size: 'm' }).done;
function Pick({ close }) {
  const f = useFind(), [on, set] = useState([]), flip = (a) => set((l) => (l.includes(a.id) ? l.filter((x) => x !== a.id) : [...l, a.id]));
  if (!f.all.length) return html`<${Empty} small icon="library" title="還沒有素材" action=${html`<${Btn} onClick=${async () => { const x = await pickFiles({ accept: 'image/*', multiple: true }); if (x.length) put(x); }}>加圖片</${Btn}>`} />`;
  return html`<div class="bd-pick"><${Filters} f=${f} /><div class="bd-pk-l"><${Wall} cols=${3} list=${f.list.slice(0, 90)} tile=${(a) => html`<${Tile} key=${a.id} a=${a} on=${on.includes(a.id)} onPick=${flip} />`} /></div><footer><span class="sp" /><${Btn} kind="primary" disabled=${!on.length} onClick=${() => close(on.map((id) => store.peek(id)))}>${on.length ? `放上 ${on.length} 個` : '放上去'}</${Btn}></footer></div>`;
}
