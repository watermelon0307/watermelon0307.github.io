// 這週：像貼在冰箱門上的一張菜單。桌面是七天的表格，手機是一天一列；排好就算得出還要買什麼。
import { html, useState } from '../../core/lib.mjs';
import { has } from '../../core/find.mjs';
import { usePane } from '../../core/router.mjs';
import { WEEK, addDays, daysOf, startOfWeek, today, weekday } from '../../core/time.mjs';
import { Btn, Check, Empty, Icon, IconBtn, Page, Search, cx, menu, pickDate, sheet, toast } from '../../core/ui.mjs';
import { Foot, attempt, shortDate } from '../home/life/kit.mjs';
import { MEALS, cookable, mealName, meals, mealsOn, needBetween, planMeal, recipes, wantMore } from './data.mjs';
import { Food } from './art.mjs';
import { missText } from './recipes.mjs';
import { newRecipe } from './recipe-form.mjs';

export function Week({ tabs }) {
  const now = today(), [from, setFrom] = useState(startOfWeek(now)), days = daysOf(from, addDays(from, 6)), pane = usePane(), wide = pane.size === 'wide';
  const need = needBetween(from < now ? now : from, days[6]), any = days.some((d) => mealsOn(d).length);
  const move = (n) => setFrom(addDays(from, n * 7)), slot = (d, m) => mealsOn(d).filter((x) => (x.meal || 'dinner') === m);
  const more = () => [{ label: '幫我排晚餐', icon: 'wand-sparkles', run: () => fillWeek(days.filter((d) => d >= now && !slot(d, 'dinner').length)) }, { label: '用表格看', icon: 'table', run: () => pane.go(meals.table()) }];
  const cell = (d, m) => html`${slot(d, m).map((x) => html`<button type="button" key=${x.id} class="kt-meal" onClick=${(e) => mealMenu(e.currentTarget, x, pane)}>${wide && x.recipeId && recipes.get(x.recipeId) && html`<span class="kt-meal-a">${(recipes.get(x.recipeId).items || []).slice(0, 3).map((i) => html`<${Food} key=${i.name} name=${i.name} size=${22} />`)}</span>`}<span>${x.title}</span></button>`)}<button type="button" class="kt-meal-add" aria-label=${`${shortDate(d)} ${mealName(m)}加一道`} onClick=${() => pickMeal({ date: d, meal: m })}><${Icon} n="plus" /></button>`;
  return html`<${Page} title="廚房" tabs=${tabs} more=${more} wide=${wide} class="kt" foot=${need.plans.length > 0 && html`<${NeedFoot} need=${need} />`}>
    <div class="kt-week-h"><${IconBtn} n="caret-left" label="上一週" onClick=${() => move(-1)} /><h2>${days.includes(now) ? '這週' : shortDate(from) + ' 起'}<small>${shortDate(from)}–${shortDate(days[6])}</small></h2><${IconBtn} n="caret-right" label="下一週" onClick=${() => move(1)} />${!days.includes(now) && html`<${Btn} size="s" onClick=${() => setFrom(startOfWeek(now))}>回這週</${Btn}>`}</div>
    ${wide ? html`<div class="kt-grid" role="table"><div role="row" class="kt-grid-h"><span />${days.map((d) => html`<b key=${d} role="columnheader" class=${cx(d === now && 'is-now')}>${WEEK[weekday(d) % 7]}<small>${shortDate(d)}</small></b>`)}</div>${MEALS.map((m) => html`<div role="row" key=${m.v}><span role="rowheader">${m.label}</span>${days.map((d) => html`<div key=${d} role="cell" class=${cx(d === now && 'is-now', d < now && 'is-past')}>${cell(d, m.v)}</div>`)}</div>`)}</div>`
    : html`<div class="kt-days">${days.map((d) => html`<section key=${d} class=${cx(d === now && 'is-now', d < now && 'is-past')}><h3><b>${WEEK[weekday(d) % 7]}</b><small>${shortDate(d)}</small></h3><div>${MEALS.map((m) => html`<div key=${m.v}><span>${m.label[0]}</span>${cell(d, m.v)}</div>`)}</div></section>`)}</div>`}
    ${!any && recipes.all().length > 0 && html`<p class="kt-tipline">不知道煮什麼的話，右上角「更多」裡有「幫我排晚餐」，會先用快過期的。</p>`}</${Page}>`;
}
/** 空著的晚餐用現在最好煮的排滿：先用快過期的，這幾天煮過的跳過 */
function fillWeek(dates) {
  if (!dates.length) { toast('這週的晚餐都排好了'); return; }
  const near = new Set(meals.all().filter((m) => m.date >= addDays(today(), -5)).map((m) => m.recipeId)), pool = cookable().map((r) => r.recipe).concat(recipes.all()).filter((r, i, l) => l.findIndex((x) => x.id === r.id) === i && !near.has(r.id));
  if (!pool.length) { toast(recipes.all().length ? '食譜都排過了，多加幾道就有新的可以排' : '先加幾道食譜，才排得出來', { tone: 'warn' }); return; }
  const n = Math.min(pool.length, dates.length); import('../../core/store.mjs').then(({ store }) => attempt(() => store.tx('排好晚餐', () => dates.slice(0, n).map((date, i) => planMeal({ recipeId: pool[i].id, date }))), n < dates.length ? `排了 ${n} 天，食譜不夠排滿` : `排了 ${n} 天的晚餐`));
}
const mealMenu = (at, x, pane) => menu(at, [x.recipeId && recipes.peek(x.recipeId) && { label: '看食譜', icon: 'chef-hat', run: () => pane.go('#/kitchen/recipe/' + x.recipeId) }, { label: '換一道', icon: 'repeat', run: () => pickMeal(x, x.id) }, { label: '改到別天', icon: 'calendar-days', run: () => pickDate(at, x.date, { clear: false }).then((d) => d && attempt(() => meals.save(x.id, { date: d }), `改到 ${shortDate(d)}`)) }, '-', { label: '拿掉', icon: 'x', danger: true, run: () => attempt(() => meals.drop(x.id, `拿掉「${x.title}」`), '拿掉了') }].filter(Boolean), { title: x.title });

export const pickMeal = (where, id) => sheet(({ close }) => html`<${Pick} where=${where} id=${id} close=${close} />`, { title: `${shortDate(where.date)} ${mealName(where.meal)}`, size: 's' }).done;
function Pick({ where, id, close }) {
  const [q, setQ] = useState(''), rated = new Map(cookable().map((r) => [r.recipe.id, r])), list = recipes.all().filter((r) => has([r.title, ...(r.tags || [])], q)).sort((a, b) => (rated.get(b.id)?.ratio || 0) - (rated.get(a.id)?.ratio || 0));
  const use = (d) => { attempt(() => (id ? meals.save(id, { ...d, title: d.title }) : planMeal({ ...where, ...d }))); close(true); };
  return html`<div class="kt-pick"><${Search} value=${q} auto onInput=${setQ} placeholder="找食譜，或直接寫「外食」" />
    ${q.trim() && html`<button type="button" class="kt-pick-new" onClick=${() => use({ title: q.trim(), recipeId: null })}><${Icon} n="plus" />就寫「${q.trim()}」</button>`}
    ${list.length ? html`<ul>${list.map((r) => { const c = rated.get(r.id); return html`<li key=${r.id}><button type="button" onClick=${() => use({ recipeId: r.id, title: r.title })}><span class="kt-meal-a">${(r.items || []).slice(0, 3).map((i) => html`<${Food} key=${i.name} name=${i.name} size=${26} />`)}</span><span><b>${r.title}</b><small>${[r.minutes && `${r.minutes} 分鐘`, c && missText(c)].filter(Boolean).join('・')}</small></span></button></li>`; })}</ul>` : !q && html`<${Empty} small icon="chef-hat" title="還沒有食譜" text="可以先寫「外食」，或加一道食譜。" action=${html`<${Btn} icon="plus" onClick=${() => { close(); newRecipe((r) => planMeal({ ...where, recipeId: r.id })); }}>加食譜</${Btn}>`} />`}</div>`;
}
function NeedFoot({ need }) {
  const n = need.buy.length;
  return html`<div class="kt-need"><p>${n ? html`<b>還要買 ${n} 樣</b><small>${need.buy.slice(0, 4).map((x) => x.name).join('、')}${n > 4 ? '…' : ''}</small>` : html`<b>材料都有了</b><small>這週排的 ${need.plans.length} 道都能煮</small>`}</p>${n > 0 && html`<${Btn} kind="primary" onClick=${() => reviewNeed(need)}>放進購物清單</${Btn}>`}</div>`;
}
const reviewNeed = (need) => sheet(({ close }) => html`<${Review} need=${need} close=${close} />`, { title: '這週還要買的', sub: need.home.length ? `冰箱裡已經有 ${need.home.slice(0, 5).map((x) => x.name).join('、')}${need.home.length > 5 ? '…' : ''}` : '', size: 's' });
function Review({ need, close }) {
  const [off, setOff] = useState({}), list = need.buy.filter((x) => !off[x.name]);
  return html`<div class="lf-form"><ul class="lf-full kt-rows">${need.buy.map((x) => html`<li key=${x.name}><${Check} on=${!off[x.name]} label=${x.name} onChange=${(v) => setOff({ ...off, [x.name]: !v })} /><${Food} name=${x.name} size=${32} /><span><b>${x.name}</b><small>${x.for.join('、')}</small></span><em>${x.amount}</em></li>`)}</ul>
    <${Foot} ok=${`加 ${list.length} 樣`} disabled=${!list.length} onOk=${() => { attempt(() => wantMore(list.map((x) => ({ name: x.name, amount: x.amount, why: x.for.join('、') }))), `${list.length} 樣加到要買的`); close(); }} /></div>`;
}
