// 寫一段回憶：發生了什麼、哪天、在哪、和誰，再挑幾張照片
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Btn, Chip, Icon, IconBtn, loadCSS, menu, pickFiles, toast } from '../../core/ui.mjs';
import { openForm } from '../home/life/form.mjs';
import { attempt } from '../home/life/kit.mjs';
import { dayOf, keyOfWho, nameOfWho, photoOf } from '../album/data.mjs';
import { bringIn } from '../album/bring.mjs';
import { pickFromAlbum, pickSpot, pickWho } from '../album/pick.mjs';
import { Thumb } from '../album/thumb.mjs';
import { library } from '../media/data.mjs';
import { company } from './gather.mjs';
import { CATS, saveMemory } from './data.mjs';

loadCSS(new URL('../album/style.css', import.meta.url).href);
const Photos = ({ d, set }) => { const ids = d.photos || [], add = (more) => set({ photos: [...new Set([...ids, ...more])], ...(!d.date && photoOf(more[0]) && { date: dayOf(photoOf(more[0])) }) }), device = async () => { const f = await pickFiles({ accept: 'image/*', multiple: true }); if (f.length) await attempt(async () => { const r = await bringIn(f); add([...r.ids, ...r.had]); return true; }, null); };
  return html`<div class="mem-ph">${ids.map((id) => photoOf(id) && html`<span key=${id}><${Thumb} o=${photoOf(id)} /><${IconBtn} n="x" size="s" kind="glass" label="拿掉這張" onClick=${() => set({ photos: ids.filter((x) => x !== id) })} /></span>`)}<button type="button" onClick=${(e) => menu(e.currentTarget, [{ label: '從相冊挑', icon: 'images', run: async () => { const l = await pickFromAlbum({ title: '挑照片', chosen: ids }); if (l) set({ photos: l.map((o) => o.id), ...(!d.date && l[0] && { date: dayOf(l[0]) }) }); } }, { label: '從裝置放進來', icon: 'camera', run: device }])}><${Icon} n="plus" size=${20} /><span>放照片</span></button></div>`; };
const Who = ({ d, set }) => { const on = d.people || [], have = new Set(on.map(keyOfWho)), rest = company().filter((p) => !have.has(p.key)).slice(0, 8), put = (p) => set({ people: [...on, p] }); return html`<div class="cz-chips">${on.map((p) => html`<${Chip} key=${keyOfWho(p)} on onClick=${() => set({ people: on.filter((x) => x !== p) })}>${nameOfWho(p)}</${Chip}>`)}${rest.map((p) => html`<${Chip} key=${p.key} onClick=${() => put({ ...(p.id && { id: p.id }), name: p.name })}>${p.name}</${Chip}>`)}<${Chip} icon="plus" onClick=${async () => { const p = await pickWho('和誰'); if (p && !have.has(keyOfWho(p))) put(p); }}>其他人</${Chip}></div>`; };
const Where = ({ d, set }) => html`<${Btn} block icon="map-pin" onClick=${async () => { const s = await pickSpot(d.place); if (s !== undefined) set({ place: s ? { name: s.name, lat: s.lat, lng: s.lng } : null }); }}>${d.place?.name || '選地點'}</${Btn}>`;
const Song = ({ d, set }) => { const now = d.songId && store.peek(d.songId); return html`<${Btn} icon="music" onClick=${(e) => { const l = library().filter((o) => o.mediaType === 'audio').slice(0, 24); if (!l.length) { toast('影音室還沒有歌，先放一首進去。'); return; } menu(e.currentTarget, [...l.map((o) => ({ label: o.title, icon: 'music', checked: o.id === d.songId, run: () => set({ songId: o.id }) })), ...(now ? ['-', { label: '不放歌', icon: 'x', run: () => set({ songId: null }) }] : [])]); }}>${now?.title || '選一首自己的歌'}</${Btn}>`; };

export async function editMemory(old, more = {}) {
  const x = await openForm({ title: old ? '改這段回憶' : '寫一段回憶', icon: 'images', ok: old ? '儲存' : '記下來', value: old ? { ...old } : { title: '', date: null, endDate: null, place: null, note: '', photos: [], people: [], category: 'star', life: false, songId: null, ...more }, fields: [
    { id: 'title', label: '發生了什麼', type: 'text', auto: !old, required: '寫一下發生了什麼', placeholder: '搬到台北、第一次看到雪' }, { id: 'date', label: '哪一天', type: 'date', half: true, quick: false }, { id: 'place', label: '在哪裡', type: 'node', half: true, render: (p) => html`<${Where} ...${p} />` }, { id: 'photos', label: '照片', type: 'node', render: (p) => html`<${Photos} ...${p} />` }, { id: 'people', label: '和誰', type: 'node', render: (p) => html`<${Who} ...${p} />` }, { id: 'note', label: '細節', type: 'area', rows: 4, placeholder: '那天的天氣、說過的話、後來怎麼了' },
    { id: 'life', label: '放上人生地圖', type: 'toggle' }, { id: 'category', label: '哪一類', type: 'opts', cols: 4, options: CATS, when: (d) => d.life }, { id: 'endDate', label: '到哪一天', type: 'date', half: true, more: true, quick: false }, { id: 'songId', label: '那時候的歌', type: 'node', half: true, more: true, render: (p) => html`<${Song} ...${p} />` }
  ], save: (d) => { if (d.life && !d.date) throw Object.assign(new Error('放上人生地圖要有日期'), { field: 'date' }); const keys = ['title', 'date', 'endDate', 'place', 'note', 'photos', 'people', 'category', 'life', 'songId']; return saveMemory(old?.id, Object.fromEntries(keys.map((k) => [k, d[k] ?? null]))); } });
  if (x?.id) toast(old ? '改好了' : '記下來了', { undo: true }); return x;
}
