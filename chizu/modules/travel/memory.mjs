// 回憶：回來以後的樣子。走過的路線、照片、花了多少，寫幾句，還能變成一篇筆記。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { fmtDate, fmtRange } from '../../core/time.mjs';
import { Area, Btn, Img, cx, lightbox } from '../../core/ui.mjs';
import { hasSpot } from '../../views/more-geo.mjs';
import { attempt } from '../home/life/kit.mjs';
import { PhotosField, photosOf } from '../home/life/photo.mjs';
import { money } from '../ledger/money.mjs';
import { stopsOf, stopsOn, trips } from './data.mjs';
import { daysOfTrip, km } from './facts.mjs';
import { Cover, MapView } from './map.mjs';
import { totals } from './spend.mjs';

const walked = (t) => { const days = daysOfTrip(t); return days.flatMap((d) => stopsOn(t.id, d)).filter((s) => hasSpot(s.spot)); };
export function Memory({ t }) {
  const pane = usePane(), [edit, setEdit] = useState(false), [text, setText] = useState(t.memo || ''), days = daysOfTrip(t), path = walked(t), far = path.reduce((n, s, i) => n + (i ? km(path[i - 1].spot, s.spot) : 0), 0), { total, list } = totals(t), pics = [...photosOf(t, 'photos'), ...stopsOf(t.id).flatMap((s) => photosOf(s, 'photos'))], note = t.noteId && store.get(t.noteId), live = note && !note.deletedAt;
  const save = () => { setEdit(false); if (text !== (t.memo || '')) trips.save(t.id, { memo: text }, { label: '寫回憶' }); };
  return html`<div class="tv-mem">${path.length > 1 ? html`<${MapView} class=${'t-' + (t.color || 'sea')} spots=${path.map((s) => ({ ...s.spot, id: s.id, title: s.title }))} route named label="走過的路線" />` : html`<${Cover} t=${t} />`}
    <p class="tv-sum"><span><b>${days.length || '—'}</b>天</span><span><b>${path.length || stopsOf(t.id).length}</b>個地方</span>${far > 1 && html`<span><b>${Math.round(far)}</b>公里</span>`}${total > 0 && html`<span><b>${money(Math.round(total)).replace(/ 元$/, '')}</b>元</span>`}</p>
    ${pics.length > 0 && html`<div class=${cx('tv-photos', pics.length < 3 && 'is-few')}>${pics.map((id, i) => html`<button type="button" key=${id} aria-label=${`看第 ${i + 1} 張照片`} onClick=${() => lightbox(pics, i)}><${Img} id=${id} /></button>`)}</div>`}
    ${edit || !t.memo ? html`<div class="tv-write"><${Area} value=${text} rows=${4} placeholder="這趟最記得什麼？" aria-label="這趟最記得什麼" onInput=${setText} onBlur=${save} />${edit && html`<${Btn} size="s" onClick=${save}>好了</${Btn}>`}</div>` : html`<button type="button" class="tv-memo" aria-label="修改回憶" onClick=${() => setEdit(true)}>${t.memo}</button>`}
    <${PhotosField} value=${t.photos || []} onChange=${(photos) => trips.save(t.id, { photos }, { label: '放照片' })} /><${Btn} block icon=${live ? 'file-text' : 'notebook-pen'} onClick=${() => (live ? pane.go('#/notes/' + t.noteId) : attempt(() => makeNote(t, { path, list, total }), '寫成一篇筆記了').then((n) => n?.id && pane.go('#/notes/' + n.id)))}>${live ? '打開那篇筆記' : '變成一篇筆記'}</${Btn}></div>`;
}
/** 照片、每天去了哪、花了多少，整理成一篇可以再改的筆記 */
export function makeNote(t, { total }) {
  const b = (type, text, more) => ({ id: crypto.randomUUID(), type, text, ...more }), blocks = []; if (t.start) blocks.push(b('paragraph', fmtRange(t.start, t.end))); if (t.memo) blocks.push(b('paragraph', t.memo)); photosOf(t, 'photos').forEach((blobId) => blocks.push({ id: crypto.randomUUID(), type: 'image', blobId }));
  daysOfTrip(t).forEach((d, i) => { const list = stopsOn(t.id, d); if (!list.length) return; blocks.push(b('heading', `第 ${i + 1} 天　${fmtDate(d)}`, { level: 2 })); list.forEach((s) => { blocks.push(b('bullet', [s.at, s.title, s.note && `（${s.note}）`].filter(Boolean).join(' '))); photosOf(s, 'photos').forEach((blobId) => blocks.push({ id: crypto.randomUUID(), type: 'image', blobId })); }); });
  if (total > 0) blocks.push(b('heading', '花費', { level: 2 }), b('paragraph', `一共 ${money(Math.round(total))}`)); return store.tx(`把「${t.title}」變成筆記`, () => { const n = store.create('note', { title: t.title, icon: 'luggage', tags: ['旅行'], blocks, links: [{ to: t.id, rel: '旅行' }] }); trips.save(t.id, { noteId: n.id }); return n; });
}
