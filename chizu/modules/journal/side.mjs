// 紙旁邊的東西：心情天氣地點、一個問題、今天的照片、行程與做完的事、往年的今天。
import { html, useState } from '../../core/lib.mjs';
import { Icon, Btn, Chip, cx, popover, toast, Input, TagField, useAsync, isPhone } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { useBlobUrl } from '../../core/blobs.mjs';
import { today } from '../../core/time.mjs';
import { LEVELS } from '../mood/data.mjs';
import { PageView } from './page.mjs';
import { stickerSVG } from './stickers.mjs';
import { SKIES } from './model.mjs';
import { setMood, setSky, onThisDay, tagsUsed, appendText, mainText, pageText } from './data.mjs';
import { factsOf, factLine, isPasted, pasteFacts, usePhotosOf, placesUsed, whereAmI, nearPlace } from './day.mjs';
import { borrowPhoto, placePhotos } from './photos.mjs';
import { promptFor, nextPrompt } from './prompts.mjs';

const Pic = ({ id, size, color }) => html`<i class="jn-pic" dangerouslySetInnerHTML=${{ __html: stickerSVG(id, size, color) }}></i>`;
export const MoodRow = ({ value, onPick, size = 34 }) => html`<div class="jn-faces" role="radiogroup" aria-label="心情">${LEVELS.map((l) => html`<button type="button" key=${l.v} role="radio" aria-checked=${value === l.v} aria-label=${l.name} title=${l.name} class=${cx(value === l.v && 'is-on')} onClick=${() => onPick(l.v)}><${Pic} id=${'mood.m' + l.v} size=${size} color="currentColor" /></button>`)}</div>`;

function PlacePicker({ value, close }) {
  const [t, set] = useState(value || ''), [at, setAt] = useState(null), [busy, setBusy] = useState(false), [say, setSay] = useState(''), used = placesUsed().filter((p) => p !== t && (!t || p.includes(t))).slice(0, 8);
  const done = (name) => { const v = String(name || '').trim(); if (v && at && !store.all('place').some((p) => p.title === v)) store.create('place', { title: v, ...at }, { label: '記住地點', undo: false }); close(v); };
  const find = async () => { setBusy(true); setSay(''); try { const p = await whereAmI(), near = nearPlace(p); setAt(p); if (near) set(near.title); else setSay('抓到了。幫這裡取個名字，下次就認得。'); } catch (e) { setSay(e.message); } setBusy(false); };
  return html`<form class=${cx('jn-place', isPhone.value && 'is-phone')} onSubmit=${(e) => { e.preventDefault(); done(t); }}><${Input} value=${t} onInput=${set} placeholder="在哪裡" auto icon="map-pin" clear maxlength="40" />${used.length > 0 && html`<div class="cz-chips">${used.map((p) => html`<${Chip} key=${p} onClick=${() => done(p)}>${p}</${Chip}>`)}</div>`}${say && html`<p class="jn-say" role="status">${say}</p>`}<footer><${Btn} kind="plain" icon="locate-fixed" busy=${busy} onClick=${find}>現在的位置</${Btn}><span class="sp"></span><${Btn} type="submit" kind="soft">好</${Btn}></footer></form>`;
}
export async function askPlace(anchor, value) { return popover(anchor, ({ close }) => html`<${PlacePicker} value=${value} close=${close} />`, { width: 300 }).done; }

/** 心情、天氣、地點、標籤 */
export function DayRows({ page, save }) {
  const [tags, setTags] = useState(false), row = (l, body) => html`<div class="jn-kv"><span>${l}</span><div>${body}</div></div>`;
  return html`<section class="jn-box">
    ${row('心情', html`<${MoodRow} value=${page.mood} onPick=${(v) => setMood(save(() => null), v)} />`)}
    ${row('天氣', html`<div class="jn-skies" role="radiogroup" aria-label="天氣">${SKIES.map(([id, name]) => html`<button type="button" key=${id} role="radio" aria-checked=${page.weather?.sky === id} aria-label=${name} title=${name} class=${cx(page.weather?.sky === id && 'is-on')} onClick=${() => setSky(save(() => null), id)}><${Pic} id=${'sky.' + id} size=${26} /></button>`)}</div>`)}
    ${row('地點', html`<button type="button" class=${cx('jn-pickv', !page.place && 'is-empty')} onClick=${async (e) => { const v = await askPlace(e.currentTarget, page.place); if (v !== undefined) save({ place: v }, { label: '寫地點' }); }}>${page.place || '在哪裡'}</button>`)}
    ${row('標籤', tags || page.tags?.length ? html`<${TagField} value=${page.tags || []} suggest=${tagsUsed()} placeholder="加標籤" onChange=${(v) => save({ tags: v }, { label: '改標籤' })} />` : html`<button type="button" class="jn-pickv is-empty" onClick=${() => setTags(true)}>加標籤</button>`)}
  </section>`;
}

function Ask({ date, page, save, pen }) {
  if (!settings.get('journal.ask', true)) return null; const q = promptFor(date);
  const use = () => { const e = mainText(page), p = save((c) => ({ elements: appendText(c, q + '\n') }), { label: '寫題目' }), to = e ? e.id : p.elements.at(-1).id; setTimeout(() => pen.start(to), 30); };
  return html`<section class="jn-ask"><p>${q}</p><div><${Btn} size="s" onClick=${use}>寫這題</${Btn}><${Btn} size="s" kind="plain" icon="shuffle" onClick=${nextPrompt}>換一題</${Btn}></div></section>`;
}

function Shot({ row, onPick, busy }) { const url = useBlobUrl(row.id); return html`<button type="button" class="jn-shot" disabled=${busy} aria-label=${`貼上 ${row.name}`} style=${{ backgroundImage: url && `url(${url})` }} onClick=${onPick}><${Icon} n="plus" size=${16} /></button>`; }
function Shots({ date, save }) {
  const rows = usePhotosOf(date), [busy, set] = useState(false); if (!rows.length) return null;
  const add = async (r) => { set(true); try { const p = await borrowPhoto(r.id); save((c) => ({ elements: placePhotos(c, [p]) }), { label: '放照片' }); toast('貼上了', { undo: true }); } catch (e) { toast(e.message, { tone: 'bad' }); } set(false); };
  return html`<section class="jn-sec"><h2>${date === today() ? '今天' : '那天'}的照片</h2><div class="jn-shots">${rows.map((r) => html`<${Shot} key=${r.id} row=${r} busy=${busy} onPick=${() => add(r)} />`)}</div></section>`;
}

function Facts({ date, page, save }) {
  const list = factsOf(date), [all, set] = useState(false); if (!list.length) return null; const left = list.filter((f) => !isPasted(page, f)), show = all ? list : list.slice(0, 6);
  const put = (fs) => { save((c) => ({ elements: pasteFacts(c, fs) }), { label: '貼進手帳' }); if (fs.length > 1) toast(`貼了 ${fs.length} 件`, { undo: true }); };
  return html`<section class="jn-sec"><header><h2>${date > today() ? '這天的安排' : '這天的事'}</h2>${left.length > 1 && html`<${Btn} size="s" kind="plain" onClick=${() => put(left)}>全部貼上</${Btn}>`}</header><div class="jn-facts">${show.map((f) => { const on = !left.includes(f); return html`<button type="button" key=${f.id} class=${cx(on && 'is-on')} disabled=${on} aria-label=${on ? `已經貼上：${f.text}` : `貼上：${f.text}`} onClick=${() => put([f])}><${Icon} n=${f.kind === 'event' ? 'calendar-blank' : 'circle-check'} size=${17} /><span>${factLine(f)}</span><${Icon} n=${on ? 'check' : 'plus'} size=${16} /></button>`; })}</div>${list.length > 6 && !all && html`<${Btn} size="s" kind="plain" onClick=${() => set(true)}>還有 ${list.length - 6} 件</${Btn}>`}</section>`;
}

export function Past({ date, wide }) {
  const list = onThisDay(date); if (!list.length) return null;
  return html`<section class="jn-sec"><h2>往年的今天</h2><div class=${cx('jn-past', wide && 'is-wide')}>${list.slice(0, 6).map((p) => html`<a key=${p.id} href=${'#/journal/' + p.id}><${PageView} page=${p} w=${wide ? 116 : 92} /><b>${p.date.slice(0, 4)}</b><small>${pageText(p).replace(/\n+/g, ' ').slice(0, wide ? 160 : 30)}</small></a>`)}</div></section>`;
}
export function Side({ date, page, save, pen }) {
  return html`<${DayRows} page=${page} save=${save} /><${Ask} date=${date} page=${page} save=${save} pen=${pen} /><${Facts} date=${date} page=${page} save=${save} /><${Shots} date=${date} save=${save} /><${Past} date=${date} />${date <= today() && html`<a class="jn-more-link" href="#/mood"><${Icon} n="smile" size=${17} />想把心情寫多一點，放進心情盒</a>`}`;
}
export { Pic };
