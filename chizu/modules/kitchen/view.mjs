// 廚房的入口與冰箱。打開就是冰箱裡面：冷藏、冷凍、常溫三格，東西站在層板上，快過期的在最前面，碰一下「－」就用掉一個。
import { html, useMemo, useRef, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Empty, Icon, IconBtn, Input, Page, cx, useSize, useTalk } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { Gone, Lazy, Tabs, attempt, chunk, daysTo, leftText, shortDate } from '../home/life/kit.mjs';
import { PLACES, parseFoods, placeName } from './foods.mjs';
import { cookable, foods, meals, putIn, qtyLabel, recipes, shelf, soonFoods, takeOne, wantList, wantMore } from './data.mjs';
import { Food } from './art.mjs';

const PAGES = {
  recipe: () => import('./recipes.mjs').then((m) => m.Recipes), one: () => import('./recipe.mjs').then((m) => m.Recipe), cook: () => import('./cook.mjs').then((m) => m.Cook),
  week: () => import('./week.mjs').then((m) => m.Week), shop: () => import('./shop.mjs').then((m) => m.Shop), bought: () => import('./bought.mjs').then((m) => m.Bought)
};
export const kitchenTabs = (value) => html`<${Tabs} base="kitchen" value=${value} label="廚房" list=${[['', '冰箱'], ['recipe', '煮什麼'], ['week', '這週'], ['shop', '要買的', wantList().open.length]]} />`;

export default function Kitchen({ path = [], query = {} }) {
  const [a, b, c] = path;
  if (a === 'recipe' && b) return html`<${Lazy} key=${c === 'cook' ? 'cook' : b} load=${c === 'cook' ? PAGES.cook : PAGES.one} id=${b} query=${query} />`;
  if (PAGES[a]) return html`<${Lazy} key=${a} load=${PAGES[a]} path=${path.slice(1)} query=${query} tabs=${kitchenTabs(a)} />`;
  if (a && a !== 'food' && !foods.get(a)) return recipes.get(a) ? html`<${Lazy} key=${a} load=${PAGES.one} id=${a} query=${query} />` : html`<${Gone} what="這樣東西" home="#/kitchen" />`;
  return html`<${Fridge} show=${a && a !== 'food' ? a : null} add=${query.add} />`;
}

/** 還剩幾天：今天明天用紅、三天內用橘，估的前面加「約」 */
export function Due({ f }) {
  const n = daysTo(f.expire); if (n === null) return html`<small class="lf-due">${qtyLabel(f) || '沒寫日期'}</small>`;
  return html`<small class=${cx('lf-due', n <= 0 ? 'is-late' : n <= 3 && 'is-soon')}>${f.guess && n > 1 ? '約' : ''}${leftText(n, { today: '今天到期', left: '' })}</small>`;
}
export const useUp = (f) => attempt(() => takeOne(f.id), (r) => (r.left ? `用掉一${f.unit || '個'}${f.title}，還有 ${qtyLabel({ ...f, qty: r.left }) || 1}` : `「${f.title}」用完了`), f.qty > 1 ? {} : { action: { label: '再買', run: () => attempt(() => wantMore([{ name: f.title }]), `「${f.title}」加到要買的`) } });
const openFood = (id) => import('./food.mjs').then((m) => m.openFood(id));

function Fridge({ show, add }) {
  const all = shelf(), pane = usePane(), opened = useRef(null);
  if (show && opened.current !== show) { opened.current = show; queueMicrotask(() => openFood(show).then(() => pane.go('#/kitchen', { replace: true }))); }
  const more = () => [
    { label: '貼上收據', icon: 'receipt-text', run: () => import('./receipt.mjs').then((m) => m.openReceipt()) },
    all.some((f) => f.expire && f.expire < today()) && { label: '清掉過期的', icon: 'trash-2', run: () => { const l = all.filter((f) => f.expire && f.expire < today()); attempt(() => foods.drop(l.map((f) => f.id), '清掉過期的'), `清掉 ${l.length} 樣：${l.slice(0, 3).map((f) => f.title).join('、')}`); } },
    { label: '買過的', icon: 'receipt', run: () => pane.go('#/kitchen/bought') }, { label: '用表格看', icon: 'table', run: () => pane.go(foods.table()) }, '-', { label: '提醒', icon: 'bell', run: () => import('./settings.mjs').then((m) => m.openSettings()) }
  ].filter(Boolean);
  return html`<${Page} title="廚房" tabs=${kitchenTabs('')} more=${more} class="kt"><${AddBar} auto=${!!add} />
    ${all.length ? html`<${Soon} /><div class="kt-fridge">${PLACES.map((p) => html`<${Case} key=${p.v} p=${p} items=${all.filter((f) => (f.place || 'cold') === p.v)} />`)}</div>`
    : html`<${Empty} art=${html`<${Chizu} state="think" size=${120} label="" />`} title="冰箱還是空的" text="把剛買的打一串進來，快過期的會自己排到前面。" />`}</${Page}>`;
}
/** 先吃這些：一句話，點下去看能煮什麼 */
function Soon() {
  const soon = soonFoods(3); if (!soon.length) return null;
  const late = soon.filter((f) => f.expire < today()), now = soon.filter((f) => f.expire >= today()), names = (l) => l.slice(0, 3).map((f) => f.title).join('、') + (l.length > 3 ? ` 等 ${l.length} 樣` : ''), cook = cookable().find((r) => r.soon.length && r.miss.length < 3);
  return html`<a class="kt-soon" href="#/kitchen/recipe"><span class="kt-soon-a">${soon.slice(0, 3).map((f) => html`<${Food} key=${f.id} item=${f} size=${38} />`)}</span><span class="kt-soon-t"><b>${now.length ? `${names(now)}先吃` : `${names(late)}過期了`}</b><small>${cook ? `可以煮${cook.recipe.title}${cook.miss.length ? `，還缺${cook.miss.map((m) => m.name).join('、')}` : ''}` : now.length && late.length ? `${names(late)}已經過期` : '看看能煮什麼'}</small></span><${Icon} n="caret-right" /></a>`;
}
function Case({ p, items }) {
  const box = useRef(), { w } = useSize(box), cols = Math.max(3, Math.floor((w || 326) / 82));
  return html`<section class=${'kt-case is-' + p.v} aria-label=${p.label}><header><${Icon} n=${p.icon} /><h2>${p.label}</h2>${items.length > 0 && html`<small>${items.length} 樣</small>`}</header>
    <div ref=${box} style=${{ '--cols': cols }}>${items.length ? chunk(items, cols).map((row, i) => html`<div class="kt-shelf" key=${i}>${row.map((f) => html`<${Slot} key=${f.id} f=${f} />`)}</div>`) : html`<div class="kt-shelf is-none"><p>空的</p></div>`}</div></section>`;
}
function Slot({ f }) {
  const q = qtyLabel(f);
  return html`<div class="kt-slot"><button type="button" class="kt-open" onClick=${() => openFood(f.id)}><span class="kt-stand"><${Food} item=${f} />${q && html`<i>${q}</i>`}</span><b>${f.title}</b><${Due} f=${f} /></button>
    <button type="button" class="kt-take" aria-label=${`用掉一${f.unit || '個'}${f.title}`} onClick=${() => useUp(f)}><span><${Icon} n=${(f.qty || 1) > 1 ? 'minus' : 'check'} /></span></button></div>`;
}

/** 打一串就能放進去；下面同時看得到讀成什麼，點一下換一格放 */
function AddBar({ auto }) {
  const [t, set] = useState(''), [move, setMove] = useState({}), day = today(), talk = useTalk({ value: t, set, who: 'kitchen' });
  const list = useMemo(() => parseFoods(t, day), [t, day]).map((x) => (move[x.name] ? { ...parseFoods(`${x.name}`, day)[0], ...x, ...(x.guess && { expire: undefined }), place: move[x.name] } : x));
  const clear = () => { set(''); setMove({}); };
  const put = async () => { await talk.done(); if (!list.length) return; const names = list.map((x) => x.name); if (await attempt(() => putIn(list), names.length < 4 ? `${names.join('、')}放進冰箱了` : `${names.length} 樣放進冰箱了`)) clear(); };
  const scan = async () => { const r = await import('./receipt.mjs').then((m) => m.scanFood()); if (r) set((t ? t + ' ' : '') + r + ' '); };
  const turn = (x) => { const i = PLACES.findIndex((p) => p.v === x.place); setMove({ ...move, [x.name]: PLACES[(i + 1) % 3].v }); };
  const owned = shelf();
  return html`<div class="kt-add"><${Input} value=${t} auto=${auto} placeholder="牛奶 雞蛋 吐司 12/30" aria-label="加東西到冰箱" onInput=${set} onEnter=${put} end=${html`${talk.can && html`<${IconBtn} n="microphone" label=${talk.on ? '停止聽寫' : '用說的'} on=${talk.on || undefined} onClick=${talk.toggle} />`}<${IconBtn} n="barcode" label="掃條碼" onClick=${scan} />`} />
    ${list.length > 0 && html`<div class="kt-draft"><ul>${list.map((x, i) => { const has = owned.find((f) => f.title === x.name); return html`<li key=${i}><${Food} name=${x.name} size=${34} /><span><b>${x.name}${x.qty !== 1 || x.unit ? html` <em>${qtyLabel(x)}</em>` : ''}</b><small>${x.expire ? `${x.guess ? '約 ' : ''}${shortDate(x.expire)} 到期` : '沒有期限'}${has ? `・家裡還有${qtyLabel(has) ? ' ' + qtyLabel(has) : ''}` : ''}</small></span><button type="button" class="kt-where" onClick=${() => turn(x)} aria-label=${`${x.name}放${placeName(x.place)}，點一下換地方`}>${placeName(x.place)}</button></li>`; })}</ul><${Btn} kind="primary" size="l" block onClick=${put}>放進去</${Btn}></div>`}</div>`;
}
