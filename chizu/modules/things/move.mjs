// 搬家清單：一箱一個號碼。畫面就是一堆紙箱，點箱子上的按鈕往下一步：裝好了 → 搬到了 → 拆開了。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { Btn, Empty, Icon, IconBtn, Page, Progress, confirm, cx, menu, toast } from '../../core/ui.mjs';
import { openForm } from '../home/life/form.mjs';
import { attempt, relDate } from '../home/life/kit.mjs';
import { addPlace, dropPlace, ensurePlace, moveThings, places, putThings, qtyText, savePlace, things, thingsIn } from './data.mjs';
import { ROOM_NAMES, readThings } from './words.mjs';

const STEPS = [{ v: 'pack', label: '還在裝', next: '裝好了' }, { v: 'shut', label: '封好了', next: '搬到了' }, { v: 'here', label: '搬到了', next: '拆開了' }, { v: 'open', label: '拆開了' }];
const stepOf = (p) => Math.max(0, STEPS.findIndex((s) => s.v === p.moving?.state));
export const cartons = () => places.all().filter((p) => p.moving).sort((a, b) => (a.no || 0) - (b.no || 0));

/** 裝箱：家裡記過的東西直接搬進箱子，沒記過的新增 */
export const packInto = (text, boxId) => store.tx('裝箱', () => { const fresh = []; for (const x of readThings(text)) { const old = things.all().find((t) => t.title === x.name && t.placeId !== boxId); if (old) moveThings([old.id], boxId); else fresh.push(x); } if (fresh.length) putThings(fresh, boxId); });
const openCarton = (id) => { const p = id && places.peek(id), used = [...new Set(cartons().map((c) => c.moving.to).filter(Boolean))]; return openForm({
  title: p ? `第 ${p.no} 箱` : '新的一箱', size: 's', ok: p ? '儲存' : '好了', value: { what: '', to: p?.moving.to || used.at(-1) || '', fragile: !!p?.moving.fragile }, fields: [
    { id: 'what', label: p ? '再放進去' : '裡面有什麼', type: 'area', rows: 2, placeholder: '碗盤、電鍋、杯子 6 個', hint: '家裡記過的東西，位置會一起改' }, { id: 'to', label: '要搬到新家哪裡', list: [...new Set([...used, ...ROOM_NAMES])], placeholder: '廚房' }, { id: 'fragile', label: '易碎', type: 'toggle' }],
  save: ({ what, to, fragile }) => store.tx(p ? `修改第 ${p.no} 箱` : '新的一箱', () => { const moving = { state: 'pack', ...p?.moving, to, fragile }, box = p ? savePlace(p.id, { moving }) : addPlace({ title: '搬家箱', level: 'box', moving }); if (!p) places.save(box.id, { title: `搬家箱 ${box.no}` }); if (what) packInto(what, box.id); return box; })
}); };
/** 往下一步。拆開的時候，裡面的東西跟著放到新家的那個房間 */
function advance(p) {
  const i = stepOf(p), next = STEPS[i + 1]; if (!next) return; const inside = thingsIn(p.id).map((t) => t.id);
  attempt(() => store.tx(`第 ${p.no} 箱${next.label}`, () => { if (next.v === 'open' && p.moving.to && inside.length) moveThings(inside, ensurePlace(p.moving.to).id); savePlace(p.id, { moving: { ...p.moving, state: next.v, was: next.v === 'open' ? inside : undefined } }); }), next.v === 'open' && p.moving.to && inside.length ? `${inside.length} 樣放到${p.moving.to}了` : `第 ${p.no} 箱${next.label}`);
}
export function Moving() {
  const pane = usePane(), all = cartons(), [only, setOnly] = useState(null), day = settings.get('things.moveDay', null), count = (n) => all.filter((p) => stepOf(p) >= n).length, list = only ? all.filter((p) => p.moving.to === only) : all, rooms = [...new Set(all.map((p) => p.moving.to).filter(Boolean))];
  const setDay = () => openForm({ title: '哪天搬家', size: 's', value: { day }, fields: [{ id: 'day', label: '搬家日', type: 'date' }], save: (d) => { settings.set('things.moveDay', d.day || null); return true; } });
  const finish = async () => { const left = all.filter((p) => thingsIn(p.id).length); if (await confirm({ title: '搬完了，收掉紙箱？', text: left.length ? `還有 ${left.length} 箱裡面有東西，會移到「還沒放好」。` : '紙箱會從清單上拿掉，東西留在新家的位置。', ok: '收掉' })) attempt(() => store.tx('收掉搬家的紙箱', () => { for (const p of all) dropPlace(p.id); settings.set('things.moveDay', null); }), '辛苦了，紙箱收好了'); };
  const more = () => [{ label: '搬家日', icon: 'calendar', run: setDay }, all.length > 0 && { label: '印箱子的標籤', icon: 'qr-code', run: () => import('./labels.mjs').then((m) => m.openLabels(null, all.map((p) => p.id))) }, all.length > 0 && '-', all.length > 0 && { label: '搬完了，收掉紙箱', icon: 'check-check', run: finish }].filter(Boolean);
  const boxMenu = (p) => (e) => menu(e.currentTarget, [{ label: '修改', icon: 'pencil', run: () => openCarton(p.id) }, stepOf(p) > 0 && { label: '退回上一步', icon: 'undo-2', run: () => attempt(() => store.tx('退回上一步', () => { const was = p.moving.was || []; if (p.moving.state === 'open' && was.length) moveThings(was.filter((x) => things.peek(x)), p.id); savePlace(p.id, { moving: { ...p.moving, state: STEPS[stepOf(p) - 1].v, was: undefined } }); }), null) }, '-', { label: '這箱不要了', icon: 'trash-2', danger: true, run: () => attempt(() => dropPlace(p.id), '拿掉了') }].filter(Boolean), { title: `第 ${p.no} 箱` });
  const add = (size) => html`<${Btn} kind="primary" size=${size} icon="plus" onClick=${() => openCarton()}>新的一箱</${Btn}>`;
  return html`<${Page} title="搬家清單" note=${day ? `${relDate(day)}搬` : ''} back=${() => pane.go('#/things')} actions=${all.length > 0 && add('s')} more=${more} class="bx">${!all.length ? html`<${Empty} icon="truck" title="裝一箱，記一箱" text="每箱有號碼和 QR 標籤。到新家不用拆開，搜尋就知道電鍋在第幾箱。" action=${add('m')} />` : html`
    <div class="bx-far">${[['裝好', count(1)], ['搬到', count(2)], ['拆開', count(3)]].map(([l, n]) => html`<div key=${l}><span>${l}<b>${n}</b><small>/ ${all.length}</small></span><${Progress} value=${n} max=${all.length} tone=${n === all.length ? 'matcha' : undefined} /></div>`)}</div>
    ${rooms.length > 1 && html`<div class="cz-chips bx-rooms">${[null, ...rooms].map((r) => html`<button type="button" key=${r || 'all'} class=${cx('cz-chip', only === r && 'is-on')} aria-pressed=${only === r} onClick=${() => setOnly(r)}><span>${r || '全部'}</span></button>`)}</div>`}
    <ul class="bx-cartons">${list.map((p) => { const i = stepOf(p), inside = thingsIn(p.id), names = inside.length ? inside : (p.moving.was || []).map((x) => things.get(x)).filter(Boolean); return html`<li key=${p.id} class=${cx('is-' + STEPS[i].v)}><header><b>${p.no}</b><span>${p.moving.to || '還沒決定'}</span>${p.moving.fragile && html`<em><${Icon} n="wine" />易碎</em>`}<${IconBtn} n="ellipsis" label=${`第 ${p.no} 箱：更多`} onClick=${boxMenu(p)} /></header><a href=${'#/things/at/' + p.id}>${names.length ? names.map((t) => t.title + (qtyText(t) ? ` ${qtyText(t)}` : '')).join('、') : '還沒寫裡面有什麼'}</a>${STEPS[i].next ? html`<${Btn} size="s" onClick=${() => advance(p)}>${STEPS[i].next}</${Btn}>` : html`<p><${Icon} n="check" />拆開了</p>`}</li>`; })}</ul>`}</${Page}>`;
}
