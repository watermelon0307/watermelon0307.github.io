// 打開一個櫃子或盒子：照片上點得到每樣東西在哪，下面一行就能把東西放進來。
import { html, useRef, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Empty, Icon, IconBtn, Img, Input, Page, confirm, cx, menu, pickFiles, popover } from '../../core/ui.mjs';
import { Gone, attempt } from '../home/life/kit.mjs';
import { photoOf, savePhoto } from '../home/life/photo.mjs';
import { chain, dropPlace, kids, placeIcon, places, putText, qtyText, savePlace, things, thingsIn } from './data.mjs';
import { lendMenu, moveTo } from './thing.mjs';
import { openPlace, openPut } from './pick.mjs';
import { Box } from './view.mjs';
import { readThings } from './words.mjs';

export const Path = ({ id, last = true }) => { const l = chain(id), list = last ? l : l.slice(0, -1); return list.length > 0 && html`<nav class="bx-path" aria-label="在哪裡">${list.map((p, i) => html`${i > 0 && html`<${Icon} n="chevron-right" />`}<a key=${p.id} href=${'#/things/at/' + p.id}>${p.title}</a>`)}</nav>`; };

export function Place({ id, query }) {
  const p = places.get(id), pane = usePane(), [t, set] = useState(''), [see, setSee] = useState(query.see || null); if (!p) return html`<${Gone} what="這個地方" home="#/things" />`;
  const inner = kids(id), list = thingsIn(id), draft = readThings(t), up = p.inside, photo = photoOf(p);
  const put = async () => { if (draft.length && await attempt(() => putText(t, id), draft.length === 1 ? `「${draft[0].name}」放進${p.title}` : `${draft.length} 樣放進${p.title}`)) set(''); };
  const shoot = async () => { const [f] = await pickFiles({ accept: 'image/*' }); if (f) attempt(async () => savePlace(id, { photo: [await savePhoto(f)] }), '照片放好了，點照片就能標東西在哪'); };
  const drop = async () => { const n = list.length + inner.length; if (await confirm({ title: `刪除「${p.title}」？`, text: n ? `裡面的 ${n} 樣會移到${up ? `「${places.peek(up)?.title}」` : '「還沒放好」'}，不會不見。` : '會移到垃圾桶。', ok: '刪除', danger: true })) { attempt(() => dropPlace(id), '刪掉了'); pane.go(up ? '#/things/at/' + up : '#/things', { replace: true }); } };
  const more = () => [{ label: '修改', icon: 'pencil', run: () => openPlace({ id }) }, { label: photo ? '換照片' : '加照片', icon: 'camera', run: shoot }, { label: '裡面再加一格', icon: 'package-plus', run: () => openPlace({ inside: id }) }, { label: '印這裡的標籤', icon: 'qr-code', run: () => import('./labels.mjs').then((m) => m.openLabels(id)) }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: drop }];
  const rowMenu = (x) => (e) => menu(e.currentTarget, [{ label: '搬到別處', icon: 'move-right', run: () => moveTo([x.id]) }, ...lendMenu(x), photo && { label: x.pin ? '重新標在照片上' : '標在照片上', icon: 'map-pin', run: () => setSee('?' + x.id) }, '-', { label: '不用記了', icon: 'trash-2', danger: true, run: () => attempt(() => things.drop(x.id, `刪除「${x.title}」`), '刪掉了') }], { title: x.title });
  return html`<${Page} title=${p.title} back=${() => pane.go(up ? '#/things/at/' + up : '#/things')} more=${more} class="bx">${up && html`<${Path} id=${id} last=${false} />`}${p.note && html`<p class="bx-note">${p.note}</p>`}
    <div class=${cx('bx-place', photo && 'has-photo')}>${photo && html`<${PhotoMap} p=${p} photo=${photo} list=${list} see=${see} onSee=${setSee} />`}
      <div><${Input} value=${t} placeholder="放東西進來：捲尺、電池 3 顆" aria-label=${`放東西進${p.title}`} onInput=${set} onEnter=${put} class="bx-in" end=${html`<${Btn} size="s" disabled=${!draft.length} onClick=${put}>${draft.length > 1 ? `放 ${draft.length} 樣` : '放進去'}</${Btn}>`} />
        ${inner.length > 0 && html`<div class="bx-shelf is-in">${inner.map((k) => html`<${Box} key=${k.id} p=${k} />`)}</div>`}
        ${list.length > 0 && html`<ul class="bx-items">${list.map((x) => html`<li key=${x.id} class=${cx(see === x.id && 'is-see')}><a href=${'#/things/' + x.id}>${photoOf(x) ? html`<${Img} id=${photoOf(x)} />` : html`<span class="bx-dot">${x.pin && photo ? list.filter((y) => y.pin).indexOf(x) + 1 : ''}</span>`}<b>${x.title}</b>${qtyText(x) && html`<em>${qtyText(x)}</em>`}${x.lentTo && html`<small>${x.lentWay === 'in' ? `跟${x.lentTo}借的` : `${x.lentTo}借走了`}</small>`}</a><${IconBtn} n="ellipsis" label=${`${x.title}：更多`} onClick=${rowMenu(x)} /></li>`)}</ul>`}
        ${!list.length && !inner.length && html`<${Empty} small icon=${placeIcon(p)} title="這裡是空的" text=${photo ? '在上面打字，或直接點照片上的位置。' : '在上面打字放進來。拍張照片，還能標出每樣東西的位置。'} action=${!photo && html`<${Btn} icon="camera" onClick=${shoot}>拍一張</${Btn}>`} />`}
        ${!photo && (list.length > 0 || inner.length > 0) && html`<${Btn} kind="plain" size="s" icon="camera" class="bx-shoot" onClick=${shoot}>加照片，標出每樣東西在哪</${Btn}>`}</div></div></${Page}>`;
}

/** 照片上點一下就標一樣東西；see 是要找的那一樣，'?編號' 代表正在等人點位置 */
export function PhotoMap({ p, photo, list = [], see, onSee, still }) {
  const box = useRef(), waiting = see?.startsWith('?') ? list.find((x) => x.id === see.slice(1)) : null, pins = list.filter((x) => x.pin);
  const at = (e) => { const r = box.current.getBoundingClientRect(); return { x: Math.round((e.clientX - r.left) / r.width * 1000) / 10, y: Math.round((e.clientY - r.top) / r.height * 1000) / 10 }; };
  const tap = (e) => {
    if (still || e.target.closest('button')) return; const pin = at(e);
    if (waiting) { things.save(waiting.id, { pin }, { label: '標出位置' }); onSee(waiting.id); return; }
    const free = list.filter((x) => !x.pin); popover({ getBoundingClientRect: () => ({ left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY, width: 0, height: 0, x: e.clientX, y: e.clientY }) }, ({ close }) => html`<${What} free=${free} close=${close} p=${p} pin=${pin} onSee=${onSee} />`, { width: 280 });
  };
  return html`<figure class=${cx('bx-map', waiting && 'is-wait')}><div ref=${box} onClick=${tap}><${Img} id=${photo} alt=${`${p.title}的照片`} />${pins.map((x, i) => html`<button type="button" key=${x.id} class=${cx(see === x.id && 'is-on')} style=${{ left: x.pin.x + '%', top: x.pin.y + '%' }} aria-label=${x.title} onClick=${() => onSee?.(see === x.id ? null : x.id)}><i>${i + 1}</i>${see === x.id && html`<span>${x.title}</span>`}</button>`)}</div>${!still && html`<figcaption>${waiting ? `點一下「${waiting.title}」在哪裡` : pins.length ? '點照片可以再標一樣' : '點照片上的位置，標出東西在哪'}</figcaption>`}</figure>`;
}
function What({ free, close, p, pin, onSee }) {
  const [t, set] = useState(''), done = (id) => { onSee?.(id); close(); };
  const make = () => attempt(() => { const [x] = putText(t, p.id); return things.save(x.id, { pin }); }, null).then((x) => x && done(x.id));
  return html`<div class="bx-what"><b>這裡放的是</b><${Input} value=${t} auto placeholder="新的東西" aria-label="這裡放的是" onInput=${set} onEnter=${() => t.trim() && make()} end=${html`<${Btn} size="s" disabled=${!t.trim()} onClick=${make}>標上去</${Btn}>`} />${free.length > 0 && html`<div class="cz-chips">${free.slice(0, 12).map((x) => html`<button type="button" class="cz-chip" key=${x.id} onClick=${() => { things.save(x.id, { pin }, { label: '標出位置' }); done(x.id); }}><span>${x.title}</span></button>`)}</div>`}</div>`;
}
export { openPut };
