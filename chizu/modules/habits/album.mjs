// 小島相簿：把島現在的樣子拍下來。照片存在這台裝置，跟著芝芝一起備份。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { blobs } from '../../core/blobs.mjs';
import { usePane } from '../../core/router.mjs';
import { today, fmtDate } from '../../core/time.mjs';
import { Btn, IconBtn, Empty, Img, Seg, lightbox, menu, toast, download } from '../../core/ui.mjs';
import { ISLE, ISLES, SKY, sky, levelOf } from './world.mjs';
import { Frame } from './ui.mjs';

export const shots = () => store.all('isleshot').slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
export async function snap(canvas, isle, title) { const b = await new Promise((r) => canvas.toBlob(r, 'image/png')), id = await blobs.put(new File([b], `${isle}-${today()}.png`, { type: 'image/png' })); return store.create('isleshot', { title: title || ISLE[isle].name, isle, blob: id, date: today(), lv: levelOf().lv, sky: SKY[sky()] }, { label: '拍一張小島' }); }
export function Album() {
  const pane = usePane(), all = shots(), [at, setAt] = useState('all'), l = at === 'all' ? all : all.filter((x) => x.isle === at), have = ISLES.filter((x) => all.some((y) => y.isle === x.id));
  const more = (p, a) => menu(a, [{ label: '存成圖片', icon: 'download-simple', run: async () => { const b = await blobs.get(p.blob); if (b) download(b, `${titleOf(p)}-${p.date}.png`); } }, { label: '刪除', icon: 'trash', danger: true, run: () => { store.remove([p.id], { label: '刪掉照片' }); toast('移到垃圾桶', { undo: true, icon: 'trash' }); } }]);
  return html`<${Frame} title="相簿" wide sub=${all.length ? `${all.length} 張` : null}>${have.length > 1 && html`<div class="hi-filter"><${Seg} size="s" label="哪座島" value=${at} onChange=${setAt} options=${[{ v: 'all', label: '全部' }, ...have.map((x) => ({ v: x.id, label: x.name }))]} /></div>`}
    ${l.length ? html`<div class="hi-album">${l.map((p, i) => html`<figure key=${p.id}><button type="button" aria-label=${titleOf(p)} onClick=${() => lightbox(l.map((x) => ({ id: x.blob, name: titleOf(x) })), i)}><${Img} id=${p.blob} /></button><figcaption><div><b>${titleOf(p)}</b><small>${fmtDate(p.date)}・Lv.${p.lv}</small></div><${IconBtn} n="dots-three" size="s" label="更多" onClick=${(e) => more(p, e.currentTarget)} /></figcaption></figure>`)}</div>` : html`<${Empty} icon="camera" title="還沒有照片" text="在島嶼那頁按相機，拍下今天的樣子。" action=${html`<${Btn} onClick=${() => pane.go('#/habits')}>回到島上</${Btn}>`} />`}</${Frame}>`;
}
