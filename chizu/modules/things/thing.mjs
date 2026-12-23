// 一樣東西：先回答「在哪裡」，再來是還有沒有保固、說明書和購買證明在哪。
import { html } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { addMonths, fmtDate, today } from '../../core/time.mjs';
import { Btn, Icon, Img, Page, Stepper, confirm, copyText, cx, lightbox, toast } from '../../core/ui.mjs';
import { Gone, attempt, daysTo, leftText, money, relDate, shortDate } from '../home/life/kit.mjs';
import { openForm } from '../home/life/form.mjs';
import { openFile, photoOf } from '../home/life/photo.mjs';
import { CATS, catOf, worthOf } from './words.mjs';
import { giveBack, lend, moveThings, oneThing, pathText, places, putThings, qtyText, things } from './data.mjs';
import { PlaceField, pickPlace } from './pick.mjs';
import { Path, PhotoMap } from './place.mjs';

export async function moveTo(ids) { const at = await pickPlace({ title: ids.length > 1 ? `${ids.length} 樣要搬去哪` : `「${things.peek(ids[0])?.title}」要搬去哪` }); if (at) attempt(() => moveThings(ids, at), `搬到${pathText(at)}了`); }
export const lendMenu = (x) => [x.lentTo ? { label: x.lentWay === 'in' ? '還給他了' : '他還我了', icon: 'check', run: () => attempt(() => giveBack(x.id), `「${x.title}」還了`) } : { label: '借給別人', icon: 'hand-heart', run: () => openLend({ id: x.id }) }];

/** 借出、借入：同一張小表單。沒有先記過的東西也能直接寫 */
export const openLend = ({ id, way = 'out' } = {}) => { const x = id && things.peek(id); return openForm({
  title: x ? `「${x.title}」借給誰` : '記一筆借還', value: { what: x?.title || '', way, who: '', due: null, at: today() }, size: 's', ok: '記下來', fields: [
    !x && { id: 'way', type: 'seg', options: [{ v: 'out', label: '我借給別人' }, { v: 'in', label: '我跟別人借' }] }, !x && { id: 'what', label: '什麼東西', required: '寫一下是什麼東西', list: things.all().map((t) => t.title).slice(0, 200) },
    { id: 'who', label: x ? '借給誰' : '對方是誰', required: '寫一下是誰，才知道要找誰拿', placeholder: '小安、圖書館' }, { id: 'due', label: '說好哪天還', type: 'date', placeholder: '沒說', half: true }, { id: 'at', label: '哪天借的', type: 'date', half: true, required: true }].filter(Boolean),
  save: (d) => { const it = x || oneExact(d.what) || putThings([{ name: d.what }], null)[0]; return lend(it.id, { who: d.who, way: x ? 'out' : d.way, due: d.due, at: d.at }); }
}).then((r) => { if (r?.id) toast(r.lentWay === 'in' ? `跟${r.lentTo}借了「${r.title}」` : `「${r.title}」借給${r.lentTo}了`, { undo: true }); return r; }); };
const oneExact = (name) => { const t = oneThing(name); return t && t.title === name ? t : null; };

const YEARS = [[12, '1 年'], [24, '2 年'], [36, '3 年'], [60, '5 年']];
export const openThing = ({ id, value } = {}) => { const x = id ? things.peek(id) : value || {}; return openForm({
  title: id ? '修改' : '新的東西', value: { qty: 1, unit: '', cat: x.title ? catOf(x.title) : 'misc', ...x }, remove: id && (() => dropThing(id)), fields: [
    { id: 'title', label: '名稱', required: '寫一下是什麼', placeholder: '電鑽', auto: !id }, { id: 'placeId', label: '放在哪', type: 'node', render: ({ value: v, put }) => html`<${PlaceField} value=${v} onChange=${put} />` },
    { id: 'qty', label: '數量', type: 'number', half: true, inputmode: 'numeric' }, { id: 'unit', label: '單位', half: true, placeholder: '個' }, { id: 'photo', label: '照片', type: 'photo' }, { id: 'note', label: '備註', type: 'area', rows: 1, placeholder: '充電器在同一個袋子' },
    { id: 'bought', label: '買的日期', type: 'date', half: true, more: true }, { id: 'price', label: '買的價格', type: 'money', half: true, more: true },
    { id: 'until', label: '保固到', type: 'date', more: true }, { id: 'years', type: 'node', more: true, render: ({ d, set }) => html`<div class="cz-chips bx-years"><small>從${d.bought ? '買的那天' : '今天'}算</small>${YEARS.map(([m, l]) => html`<button type="button" class="cz-chip" key=${m} onClick=${() => set({ until: addMonths(d.bought || today(), m) })}><span>${l}</span></button>`)}</div>` },
    { id: 'shop', label: '哪裡買的', half: true, more: true }, { id: 'serial', label: '序號', half: true, more: true }, { id: 'proof', label: '購買證明', type: 'files', more: true, placeholder: '加發票或保固卡' }, { id: 'manual', label: '說明書', type: 'files', more: true, placeholder: '加說明書' }, { id: 'manualUrl', label: '說明書網址', more: true, inputmode: 'url', placeholder: 'https://' },
    { id: 'cat', label: '分類', type: 'pick', options: CATS, half: true, more: true }, { id: 'value', label: '現在值多少', type: 'money', half: true, more: true, placeholder: '不填就用估的' }, { id: 'tags', label: '標籤', type: 'tags', more: true }],
  save: ({ years, ...d }) => { const where = d.placeId ? pathText(d.placeId) : ''; if (!d.qty || d.qty < 0) d.qty = 1; return id ? things.save(id, { ...d, where, ...(d.placeId !== x.placeId && { pin: null }) }) : things.add({ ...d, where }); }
}).then((r) => { if (r?.id && !id) toast(`「${r.title}」記好了`, { undo: true }); return r; }); };
const dropThing = async (id, after) => { const x = things.peek(id); if (!x || !await confirm({ title: `刪除「${x.title}」？`, text: '會移到垃圾桶，之後還能救回來。', ok: '刪除', danger: true })) return; attempt(() => things.drop(id, `刪除「${x.title}」`), '刪掉了'); after?.(); };

/** 保固還剩多少：一條從買的那天走到到期那天的線 */
export function Cover({ x }) {
  const left = daysTo(x.until), all = x.bought ? Math.max(1, daysTo(x.until, x.bought)) : Math.max(365, left), part = Math.max(0, Math.min(1, left / all));
  return html`<span class=${cx('bx-cover', left < 0 ? 'is-over' : left < 31 && 'is-soon')}><i><b style=${{ width: part * 100 + '%' }}></b></i><small>${left < 0 ? `${shortDate(x.until)} 過了保固` : `${leftText(left)}，到 ${shortDate(x.until)}`}</small></span>`;
}
const File = ({ f }) => html`<button type="button" class="bx-file" onClick=${() => openFile(f)}><${Icon} n=${(f.mime || '').startsWith('image/') ? 'image' : 'file-text'} /><span>${f.name || '檔案'}</span></button>`;
const site = (u) => (/^https?:\/\//i.test(u) ? u : 'https://' + u);

export function Thing({ id }) {
  const x = things.get(id), pane = usePane(); if (!x) return html`<${Gone} what="這樣東西" home="#/things" />`;
  const p = x.placeId && places.get(x.placeId), map = p && x.pin && photoOf(p), photo = photoOf(x), worth = worthOf(x, today()), papers = [...(x.proof || []), ...(x.manual || [])];
  const more = () => [{ label: '刪除', icon: 'trash-2', danger: true, run: () => dropThing(id, () => pane.go(p ? '#/things/at/' + p.id : '#/things', { replace: true })) }];
  const facts = [['買的日期', x.bought && fmtDate(x.bought)], ['哪裡買的', x.shop], ['買的價格', money(x.price)], ['現在大概值', worth && money(worth.amount) + (worth.how === 'guess' ? '（照用了多久粗估）' : '')], ['備註', x.note]].filter(([, v]) => v);
  return html`<${Page} title=${x.title} back=${true} more=${more} actions=${html`<${Btn} size="s" icon="pencil" onClick=${() => openThing({ id })}>修改</${Btn}>`} class="bx">
    <div class=${cx('bx-one', (map || photo) && 'has-pic')}>${(map || photo) && html`<div class="bx-pics">${map ? html`<${PhotoMap} p=${p} photo=${map} list=${[x]} see=${x.id} still />` : ''}${photo && html`<button type="button" class="bx-photo" aria-label="看大圖" onClick=${() => lightbox([{ blobId: photo, caption: x.title }])}><${Img} id=${photo} alt=${x.title} /></button>`}</div>`}
      <div class="bx-facts"><section class="bx-at"><h2>${x.lentTo ? (x.lentWay === 'in' ? `跟${x.lentTo}借的` : `${x.lentTo}借走了`) : '放在'}</h2>
          ${x.lentTo ? html`<p>${[x.lentAt && `${relDate(x.lentAt)}借的`, x.lentDue ? `說好 ${shortDate(x.lentDue)} 還` : '沒說什麼時候還'].filter(Boolean).join('，')}</p><${Btn} icon="check" onClick=${() => attempt(() => giveBack(id), `「${x.title}」還了`)}>${x.lentWay === 'in' ? '還給他了' : '他還我了'}</${Btn}>`
      : html`${p ? html`<${Path} id=${p.id} />` : html`<p>還沒寫放在哪</p>`}<div class="bx-do"><${Btn} icon="move-right" onClick=${() => moveTo([id])}>${p ? '搬到別處' : '選一個地方'}</${Btn}><${Btn} kind="plain" icon="hand-heart" onClick=${() => openLend({ id })}>借給別人</${Btn}></div>`}</section>
        <section class="bx-line"><span>數量</span><${Stepper} value=${x.qty || 1} min=${1} unit=${x.unit} label="數量" onChange=${(qty) => things.save(id, { qty }, { merge: 'qty' + id })} /></section>
        ${x.until && html`<section class="bx-line"><span>保固</span><${Cover} x=${x} /></section>`}
        ${x.serial && html`<section class="bx-line"><span>序號</span><button type="button" class="bx-copy" onClick=${async () => toast(await copyText(x.serial) ? '序號複製了' : '複製不了，長按自己選取')}><code>${x.serial}</code><${Icon} n="copy" /></button></section>`}
        ${(papers.length > 0 || x.manualUrl) && html`<section class="bx-line is-files"><span>證明與說明書</span><div>${papers.map((f) => html`<${File} key=${f.blobId || f.url} f=${f} />`)}${x.manualUrl && html`<a class="bx-file" href=${site(x.manualUrl)} target="_blank" rel="noopener"><${Icon} n="link" /><span>說明書網頁</span></a>`}</div></section>`}
        ${facts.length > 0 && html`<dl class="lf-kv">${facts.map(([k, v]) => html`<dt key=${k}>${k}</dt><dd>${v}</dd>`)}</dl>`}
        ${!x.until && !papers.length && !x.bought && html`<button type="button" class="bx-more" onClick=${() => openThing({ id })}><${Icon} n="shield-check" />加保固、發票或說明書</button>`}
        ${x.history?.length > 0 && html`<p class="bx-past">借過：${x.history.slice(-5).reverse().map((h) => `${h.who}（${shortDate(h.from)}–${shortDate(h.to)}）`).join('、')}</p>`}</div></div></${Page}>`;
}
