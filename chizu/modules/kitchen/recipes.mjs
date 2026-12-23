// 煮什麼：每張食譜卡把材料畫成一排，冰箱有的是彩色、缺的是淡的，一眼看出現在能不能煮。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { has } from '../../core/find.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Empty, Icon, Img, Page, Search, cx } from '../../core/ui.mjs';
import { photoOf } from '../home/life/photo.mjs';
import { compare, sameFood } from './recipe-text.mjs';
import { recipes, shelf, soonFoods, staples } from './data.mjs';
import { Food } from './art.mjs';
import { newRecipe } from './recipe-form.mjs';

export const missText = (r) => (r.miss.length ? `缺${r.miss.slice(0, 3).map((i) => i.name).join('、')}${r.miss.length > 3 ? ` 等 ${r.miss.length} 樣` : ''}` : r.have.length ? '材料都有' : '');
export function Recipes({ tabs }) {
  const all = recipes.all(), foods = shelf(), soon = soonFoods(3), pane = usePane(), [q, setQ] = useState('');
  const rated = useMemo(() => { const own = staples(); return all.map((recipe) => { const c = compare(recipe, foods, { staples: own }); return { recipe, ...c, urgent: soon.filter((f) => c.have.some((h) => h.food.id === f.id)) }; }); }, [all, foods.length, soon.length, foods.map((f) => f.id).join()]);
  const list = rated.filter((r) => has([r.recipe.title, ...(r.recipe.tags || []), ...(r.recipe.items || []).map((i) => i.name)], q)), sort = (l) => l.sort((a, b) => b.urgent.length - a.urgent.length || b.ratio - a.ratio || (a.recipe.minutes || 99) - (b.recipe.minutes || 99));
  const ready = sort(list.filter((r) => !r.miss.length)), near = sort(list.filter((r) => r.miss.length && r.miss.length < 3 && r.have.length)), rest = list.filter((r) => !ready.includes(r) && !near.includes(r)).sort((a, b) => a.recipe.title.localeCompare(b.recipe.title, 'zh-Hant'));
  const group = (title, l) => l.length > 0 && html`<section class="kt-sec"><h2>${title}<small>${l.length}</small></h2><div class="kt-cards">${l.map((r) => html`<${Card} key=${r.recipe.id} r=${r} />`)}</div></section>`;
  const add = html`<${Btn} kind="primary" size="s" icon="plus" onClick=${() => newRecipe((r) => pane.go('#/kitchen/recipe/' + r.id))}>加食譜</${Btn}>`;
  return html`<${Page} title="廚房" tabs=${tabs} actions=${add} more=${() => [{ label: '用表格看', icon: 'table', run: () => pane.go(recipes.table()) }]} class="kt">
    ${all.length > 5 && html`<${Search} value=${q} onInput=${setQ} placeholder="找食譜或材料" />`}
    ${!all.length ? html`<${Empty} icon="chef-hat" title="還沒有食譜" text="把網路上看到的食譜整段貼進來，材料和步驟會自己分好。" />`
    : !list.length ? html`<${Empty} small icon="search" title=${`沒有和「${q}」有關的食譜`} />` : html`${group('現在就能煮', ready)}${group('還缺一兩樣', near)}${group(ready.length || near.length ? '其他食譜' : '全部食譜', rest)}`}</${Page}>`;
}
function Card({ r }) {
  const x = r.recipe, pic = photoOf(x), items = (x.items || []).filter((i) => !r.staple.includes(i)).slice(0, 7);
  return html`<a class="kt-card" href=${'#/kitchen/recipe/' + x.id}><div class="kt-card-t"><h3>${x.title}</h3><p>${[x.minutes && `${x.minutes} 分鐘`, x.serves && `${x.serves} 人份`, x.cooked && `煮過 ${x.cooked} 次`].filter(Boolean).join('・') || '自己的食譜'}</p></div>${pic && html`<${Img} id=${pic} alt="" class="kt-card-p" />`}
    <div class="kt-card-i">${items.map((i, k) => html`<span key=${k} class=${cx(!r.have.some((h) => h.item === i) && 'is-miss')} title=${i.name}><${Food} name=${i.name} size=${30} /></span>`)}</div>
    <p class=${cx('kt-card-m', !r.miss.length && r.have.length && 'is-ok')}>${r.urgent.length > 0 ? html`<${Icon} n="clock" />用得到${r.urgent.slice(0, 2).map((f) => f.title).join('、')}${r.miss.length ? `・${missText(r)}` : ''}` : missText(r) || '還沒寫材料'}</p></a>`;
}
