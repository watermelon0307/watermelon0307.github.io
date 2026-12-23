// 要買的：照賣場走道排好，整列都能點，一隻手就能打勾；拿了的沉到最下面，最後一次放進冰箱。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Check, Empty, Field, Icon, IconBtn, Input, Page, Toggle, cx, isPhone, sheet, toast, useTalk } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { openForm } from '../home/life/form.mjs';
import { Foot, attempt, shareText, shortDate, useAwake } from '../home/life/kit.mjs';
import { AISLES, PLACES, fillIn, foodInfo, isKnown, placeName, readOne } from './foods.mjs';
import { byAisle, checkout, mergeWants, oftenBought, wantList, wantMore, wantText, wants, wantsAsText } from './data.mjs';
import { Food } from './art.mjs';

export function Shop({ tabs }) {
  const { open, done } = wantList(), pane = usePane(), [t, set] = useState(''), talk = useTalk({ value: t, set, who: 'kitchen' }), [folded, setFolded] = useState(false);
  useAwake(isPhone.value && open.length > 0);                                        // 在店裡推車的時候螢幕不要一直暗掉
  const add = async () => { await talk.done(); if (t.trim() && await attempt(() => wantText(t))) set(''); }, often = useMemo(() => oftenBought(), [open.length, done.length]);
  const more = () => [open.length > 0 && { label: '分享文字', icon: 'share', run: () => shareText(wantsAsText(), '要買的') }, open.length > 0 && { label: '印出來', icon: 'printer', run: () => import('./print.mjs').then((m) => m.printWants()) }, open.length > 1 && { label: '合併重複的', icon: 'merge', run: () => { const n = mergeWants(); toast(n ? `合併了 ${n} 筆` : '沒有重複的', { undo: n > 0 }); } }, { label: '買過的', icon: 'receipt-text', run: () => pane.go('#/kitchen/bought') }, { label: '用表格看', icon: 'table', run: () => pane.go(wants.table()) }, open.length > 0 && '-', open.length > 0 && { label: '整張清掉', icon: 'trash-2', danger: true, run: () => attempt(() => wants.drop(open.map((w) => w.id), '清掉購物清單'), `清掉 ${open.length} 樣`) }].filter(Boolean);
  return html`<${Page} title="廚房" tabs=${tabs} more=${more} class="kt kt-shop" foot=${done.length > 0 && html`<${Btn} kind="primary" size="l" block icon="shopping-basket" onClick=${() => openCheckout(done)}>買好了（${done.length} 樣）</${Btn}>`}>
    <div class="kt-add"><${Input} value=${t} placeholder="牛奶 2 瓶 衛生紙" aria-label="要買什麼" onInput=${set} onEnter=${add} end=${html`${talk.can && html`<${IconBtn} n="microphone" label=${talk.on ? '停止聽寫' : '用說的'} on=${talk.on || undefined} onClick=${talk.toggle} />`}<${Btn} size="s" disabled=${!t.trim()} onClick=${add}>加</${Btn}>`} /></div>
    ${often.length > 0 && html`<div class="kt-often"><span>常買</span>${often.map((n) => html`<button type="button" key=${n} onClick=${() => attempt(() => wantMore([{ name: n }]))}><${Icon} n="plus" />${n}</button>`)}</div>`}
    ${!open.length && !done.length ? html`<${Empty} art=${html`<${Chizu} state="rest" size=${110} label="" />`} title="沒有要買的" text="想到什麼就打進來，會自動分好在賣場的哪一區。" />` : byAisle(open).map((g) => html`<section class="kt-aisle" key=${g.id}><h2>${g.name}</h2><ul>${g.items.map((w) => html`<${Want} key=${w.id} w=${w} />`)}</ul></section>`)}
    ${done.length > 0 && html`<section class="kt-aisle is-got"><h2><button type="button" aria-expanded=${!folded} onClick=${() => setFolded(!folded)}>拿了 ${done.length}<${Icon} n=${folded ? 'chevron-down' : 'chevron-up'} /></button></h2>${!folded && html`<ul>${done.map((w) => html`<${Want} key=${w.id} w=${w} />`)}</ul>`}</section>`}</${Page}>`;
}
function Want({ w }) {
  const flip = () => { navigator.vibrate?.(8); wants.save(w.id, { done: !w.done }, { label: w.done ? `還沒拿「${w.title}」` : `拿了「${w.title}」` }); };
  const edit = () => openForm({ title: '要買的', value: w, size: 's', fields: [{ id: 'title', label: '名稱', required: '寫個名稱', change: (v) => (isKnown(v) ? { aisle: foodInfo(v).aisle } : {}) }, { id: 'amount', label: '多少', placeholder: '2 瓶', half: true }, { id: 'aisle', label: '在哪一區', type: 'pick', options: AISLES.map(([v, label]) => ({ v, label })), half: true }, { id: 'note', label: '備註', placeholder: '要無糖的' }], save: (d) => wants.save(w.id, { title: d.title, amount: d.amount, aisle: d.aisle, note: d.note }), remove: () => attempt(() => wants.drop(w.id, `刪除「${w.title}」`), '刪掉了') });
  return html`<li class=${cx('kt-want', w.done && 'is-done')}><button type="button" role="checkbox" aria-checked=${!!w.done} onClick=${flip}><i><${Icon} n="check" size=${18} /></i><${Food} name=${w.title} size=${36} /><span><b>${w.title}</b>${(w.note || w.why) && html`<small>${[w.note, w.why && `煮${w.why}`].filter(Boolean).join('・')}</small>`}</span>${w.amount && html`<em>${w.amount}</em>`}</button><${IconBtn} n="pencil" size="s" label=${`修改 ${w.title}`} onClick=${edit} /></li>`;
}

export const openCheckout = (items) => sheet(({ close }) => html`<${Checkout} items=${items} close=${close} />`, { title: '買好了', sub: '要放進冰箱的打勾', size: 's' }).done;
function Checkout({ items, close }) {
  const base = useMemo(() => items.map((w) => { const q = readOne('_ ' + (w.amount || '')), x = fillIn({ name: w.title, qty: q.qty, unit: q.unit, size: q.size }, today()); return { w, x, fresh: isKnown(w.title) && !['home', 'sauce'].includes(foodInfo(w.title).aisle) }; }), [items]);
  const [d, setD] = useState({}), [shop, setShop] = useState(''), [total, setTotal] = useState(''), [book, setBook] = useState(false), rows = base.map((b) => { const own = d[b.w.id] || {}; return { ...b, on: own.on ?? b.fresh, x: own.place ? fillIn({ ...b.x, expire: b.x.guess ? undefined : b.x.expire, place: own.place }, today()) : b.x }; });
  const put = (id, p) => setD({ ...d, [id]: { ...d[id], ...p } }), next = (v) => PLACES[(PLACES.findIndex((p) => p.v === v) + 1) % 3].v;
  const save = async () => {
    const sum = Number(String(total).replace(/[^\d.]/g, '')) || null, list = rows.filter((r) => r.on).map((r) => r.x);
    if (book && !sum) { toast('要記帳的話，先填花了多少', { tone: 'warn' }); return; }
    if (!await attempt(() => checkout({ items, put: list, shop: shop.trim(), total: sum }), list.length ? `${list.length} 樣放進冰箱了` : '收進買過的紀錄了')) return;
    if (book) await attempt(async () => (await import('../ledger/data.mjs')).record({ title: shop.trim() || '採買', amount: sum, category: '餐飲', date: today(), shop: shop.trim() }, { label: '記一筆採買' }));
    close();
  };
  return html`<div class="lf-form"><ul class="lf-full kt-rows">${rows.map((r) => html`<li key=${r.w.id}><${Check} on=${r.on} label=${r.w.title} onChange=${(on) => put(r.w.id, { on })} /><${Food} name=${r.w.title} size=${32} /><span><b>${r.w.title}</b><small>${r.on ? (r.x.expire ? `約 ${shortDate(r.x.expire)} 到期` : '沒有期限') : '不放冰箱'}</small></span>${r.on && html`<button type="button" class="kt-where" onClick=${() => put(r.w.id, { place: next(r.x.place) })} aria-label=${`放${placeName(r.x.place)}，點一下換地方`}>${placeName(r.x.place)}</button>`}</li>`)}</ul>
    <div class="lf-half"><${Field} label="在哪買的"><${Input} value=${shop} placeholder="全聯" aria-label="在哪買的" onInput=${setShop} /></${Field}></div><div class="lf-half"><${Field} label="花了多少"><${Input} value=${total} inputmode="decimal" placeholder="0" aria-label="花了多少" onInput=${(v) => { setTotal(v); }} end=${html`<span class="lf-unit">元</span>`} /></${Field}></div>
    <div class="lf-full"><${Field} label="順便記帳" row><${Toggle} on=${book} label="順便記帳" onChange=${setBook} /></${Field}></div><${Foot} ok="收好了" onOk=${save} /></div>`;
}
