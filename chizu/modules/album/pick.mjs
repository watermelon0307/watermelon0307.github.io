// 標人物、標地點、選相簿、選照片：相冊裡外都會用到的幾張小面板。
import { html, useEffect, useMemo, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { has } from '../../core/find.mjs';
import { Avatar, Btn, Empty, Icon, Input, Row, Search, cx, prompt, sheet, toast, loadCSS } from '../../core/ui.mjs';
import { Foot } from '../home/life/kit.mjs';
import { albums, coverOf, dayOf, inAlbum, newAlbum, people, photos, putIn, spots } from './data.mjs';
import { search } from './find.mjs';
import { spotFrom, suggestPlaces } from './places.mjs';
import { Thumb } from './thumb.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 選一個人：聯絡人、標過的名字，或打新的 → { id?, name } */
export const pickWho = (title = '這是誰') => sheet(({ close }) => html`<${Who} close=${close} />`, { title, size: 's' }).done;
function Who({ close }) {
  const [q, set] = useState(''), list = useMemo(() => { const known = people().map((p) => ({ id: p.id, name: p.name, n: p.list.length })), ids = new Set(known.map((p) => p.id)); return [...known, ...store.all('person').filter((p) => !ids.has(p.id)).map((p) => ({ id: p.id, name: titleOf(p), n: 0 }))].filter((p) => !q.trim() || has(p.name, q)).slice(0, 40); }, [q]), give = (p) => close(p.id ? { id: p.id, name: p.name } : { name: p.name });
  return html`<div class="lf-pick"><${Input} auto value=${q} onInput=${set} placeholder="名字" onEnter=${() => (list.length === 1 ? give(list[0]) : q.trim() && close({ name: q.trim() }))} /><div class="cz-list">${q.trim() && !list.some((p) => p.name === q.trim()) && html`<${Row} icon="user-plus" title=${`標上「${q.trim()}」`} onClick=${() => close({ name: q.trim() })} />`}${list.map((p) => html`<${Row} key=${p.id || p.name} lead=${html`<${Avatar} name=${p.name} size=${30} />`} title=${p.name} meta=${p.n ? `${p.n} 張` : ''} onClick=${() => give(p)} />`)}</div>${!list.length && !q && html`<p class="lf-note">打上名字就好，之後在「人與地方」找得到他的照片。</p>`}</div>`;
}
/** 選地點 → { name, lat?, lng? }；清掉回 null；取消回 undefined */
export const pickSpot = (now) => sheet(({ close }) => html`<${Spot} now=${now} close=${close} />`, { title: '在哪裡拍的', size: 's' }).done;
function Spot({ now, close }) {
  const [q, set] = useState(now?.name || ''), [found, setFound] = useState([]), used = useMemo(() => spots().slice(0, 30), []);
  useEffect(() => { let live = true; const t = setTimeout(() => (q.trim() ? suggestPlaces(q.trim()) : Promise.resolve([])).then((l) => live && setFound(l), () => {}), 160); return () => { live = false; clearTimeout(t); }; }, [q]);
  const mine = used.filter((s) => !q.trim() || has(s.name, q)), done = async (name) => { const keep = now?.lat !== undefined && !now.about; close(keep ? { ...now, name } : await spotFrom(name)); };
  return html`<div class="lf-pick"><${Input} auto value=${q} onInput=${set} placeholder="台南、外婆家、四草" clear onEnter=${() => q.trim() && done(q.trim())} /><div class="cz-list">${q.trim() && !mine.some((s) => s.name === q.trim()) && html`<${Row} icon="map-pin" title=${`就寫「${q.trim()}」`} onClick=${() => done(q.trim())} />`}${mine.slice(0, 8).map((s) => html`<${Row} key=${s.name} icon="history" title=${s.name} meta=${`${s.list.length} 張`} onClick=${() => close(now?.lat !== undefined && !now.about ? { ...now, name: s.name } : { name: s.name, ...(Number.isFinite(s.lat) && { lat: s.lat, lng: s.lng, about: true }) })} />`)}${found.filter((c) => !mine.some((s) => s.name === c.zh)).map((c) => html`<${Row} key=${'c' + c.id} icon="building-2" title=${c.zh} sub=${c.en} onClick=${() => done(c.zh)} />`)}</div>${now?.name && html`<${Btn} kind="plain" icon="x" onClick=${() => close(null)}>拿掉地點</${Btn}>`}</div>`;
}
/** 放進哪一本相簿，選完直接放 */
export function albumSheet(ids) { return sheet(({ close }) => html`<${ToAlbum} ids=${ids} close=${close} />`, { title: ids.length > 1 ? `把 ${ids.length} 張放進` : '放進相簿', size: 's' }).done; }
function ToAlbum({ ids, close }) {
  const list = albums(), put = (a) => { const n = putIn(a.id, ids); toast(n ? `放進「${a.title}」` : `「${a.title}」裡本來就有`, { undo: !!n }); close(a.id); };
  const make = async () => { const t = await prompt({ title: '相簿叫什麼', placeholder: '台南三天', ok: '建立' }); if (!t) return; const a = newAlbum(t, ids); toast(`建好「${a.title}」`, { undo: true }); close(a.id); };
  return html`<div class="lf-pick"><${Btn} icon="plus" block onClick=${make}>新的相簿</${Btn}><div class="cz-list">${list.map((a) => html`<${Row} key=${a.id} lead=${html`<span class="al-mini"><${Thumb} o=${coverOf(a)} /></span>`} title=${a.title} meta=${`${inAlbum(a).length} 張`} onClick=${() => put(a)} />`)}</div></div>`;
}
/** 從相冊挑照片（回憶、展覽、紀念冊用）→ [照片物件]；取消回 undefined */
export const pickFromAlbum = ({ multiple = true, title, chosen = [], max = 200 } = {}) => sheet(({ close }) => html`<${Choose} multiple=${multiple} chosen=${chosen} max=${max} close=${close} />`, { title: title || (multiple ? '選照片' : '選一張照片'), size: 'l' }).done;
function Choose({ multiple, chosen, max, close }) {
  const [q, set] = useState(''), [sel, setSel] = useState(chosen), [n, more] = useState(90), all = photos(), list = useMemo(() => (q.trim() ? search(q, all) : all), [q, all]);
  const tap = (o) => { if (!multiple) { close([o]); return; } setSel(sel.includes(o.id) ? sel.filter((x) => x !== o.id) : sel.length < max ? [...sel, o.id] : sel); };
  const add = async () => { const { pickFiles } = await import('../../core/ui.mjs'), { bringIn, resultText } = await import('./bring.mjs'), files = await pickFiles({ accept: 'image/*', multiple }); if (!files.length) return; try { const r = await bringIn(files), got = [...r.ids, ...r.had]; toast(resultText(r), { tone: r.bad.length ? 'warn' : 'ok' }); if (!multiple && got[0]) { close([store.peek(got[0])]); return; } setSel([...new Set([...sel, ...got])].slice(0, max)); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  return html`<div class="al-pick"><div class="al-pick-t"><${Search} value=${q} onInput=${set} placeholder="去年夏天、台南、小安" /><${Btn} icon="image-plus" onClick=${add}>從裝置選</${Btn}></div>
    ${list.length ? html`<div class="al-pick-g">${list.slice(0, n).map((o) => { const i = sel.indexOf(o.id); return html`<button type="button" key=${o.id} class=${cx(i >= 0 && 'is-on')} aria-pressed=${i >= 0} aria-label=${`${dayOf(o)} ${o.note || o.title}`} onClick=${() => tap(o)}><${Thumb} o=${o} />${i >= 0 && html`<i class="al-tick is-on">${multiple ? i + 1 : html`<${Icon} n="check" />`}</i>`}</button>`; })}</div>${list.length > n && html`<${Btn} kind="plain" block onClick=${() => more(n + 90)}>再看 ${Math.min(90, list.length - n)} 張</${Btn}>`}` : html`<${Empty} small icon="image" title=${all.length ? '沒有找到' : '相冊還沒有照片'} text=${all.length ? '換個說法試試' : '從裝置選幾張放進來'} />`}
    ${multiple && html`<${Foot} ok=${sel.length ? `用這 ${sel.length} 張` : '選好了'} disabled=${!sel.length} onOk=${() => close(sel.map((id) => store.peek(id)).filter(Boolean))} />`}</div>`;
}
