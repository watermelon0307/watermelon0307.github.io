// 一道食譜：材料依人數換算、看得出缺什麼，右邊是步驟；最下面一顆「開始煮」。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Icon, Img, Page, Stepper, confirm, cx, lightbox, pickDate } from '../../core/ui.mjs';
import { Gone, attempt, shareText, shortDate } from '../home/life/kit.mjs';
import { photoOf } from '../home/life/photo.mjs';
import { amount, compare, recipeText } from './recipe-text.mjs';
import { planMeal, recipes, shelf, staples, wantMore } from './data.mjs';
import { Food } from './art.mjs';
import { editRecipe } from './recipe-form.mjs';

export function Recipe({ id }) {
  const r = recipes.get(id), pane = usePane(), [serves, setServes] = useState(r?.serves || 2); if (!r) return html`<${Gone} what="這道食譜" home="#/kitchen/recipe" />`;
  const k = serves / (r.serves || 1), c = compare(r, shelf(), { staples: staples() }), pic = photoOf(r), steps = r.steps || [];
  const buy = () => attempt(() => wantMore(c.miss.map((i) => ({ name: i.name, amount: i.qty ? amount(i, k) : '', why: r.title }))), `缺的 ${c.miss.length} 樣加到要買的`);
  const drop = async () => { if (await confirm({ title: `刪除「${r.title}」？`, text: '會移到垃圾桶，30 天內可以救回來。', ok: '刪除', danger: true })) { attempt(() => recipes.drop(id, `刪除「${r.title}」`), '食譜刪掉了'); pane.go('#/kitchen/recipe', { replace: true }); } };
  const plan = (at) => pickDate(at, today(), { clear: false, min: today() }).then((d) => d && attempt(() => planMeal({ recipeId: id, date: d, serves }), `${shortDate(d)} 晚餐煮${r.title}`));
  const more = () => [{ label: '修改', icon: 'pencil', run: () => editRecipe(r) }, { label: '排進菜單', icon: 'calendar-plus', run: () => plan(document.querySelector('.kt-one .cz-ph-a') || document.body) }, { label: '分享文字', icon: 'share', run: () => shareText(recipeText(r, serves), r.title) }, { label: '印出來', icon: 'printer', run: () => import('./print.mjs').then((m) => m.printRecipe(r, serves)) }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: drop }];
  return html`<${Page} title=${r.title} back=${() => pane.go('#/kitchen/recipe')} more=${more} class="kt kt-one" foot=${steps.length > 0 && html`<${Btn} kind="primary" size="l" block icon="cooking-pot" href=${`#/kitchen/recipe/${id}/cook?s=${serves}`}>開始煮</${Btn}>`}>
    <p class="kt-meta">${[r.minutes && `約 ${r.minutes} 分鐘`, r.cooked && `煮過 ${r.cooked} 次`, r.cookedAt && `上次 ${shortDate(r.cookedAt)}`].filter(Boolean).join('・')}</p>
    ${pic && html`<button type="button" class="kt-cover" aria-label="看大圖" onClick=${() => lightbox([{ blobId: pic }])}><${Img} id=${pic} alt=${r.title} /></button>`}
    <div class="kt-two"><section class="kt-items"><header><h2>材料</h2><${Stepper} value=${serves} min=${1} max=${50} unit="人份" label="幾人份" onChange=${setServes} /></header>
      <ul>${(r.items || []).map((i, n) => { const has = c.have.some((h) => h.item === i), lack = c.miss.includes(i); return html`<li key=${n} class=${cx(lack && 'is-miss')}><${Food} name=${i.name} size=${30} /><span>${i.name}${i.note && html`<small>${i.note}</small>`}</span><b>${amount(i, k)}</b><i>${has ? html`<${Icon} n="check" size=${16} />` : lack ? '缺' : ''}</i></li>`; })}</ul>
      ${c.miss.length > 0 && html`<${Btn} icon="shopping-basket" block onClick=${buy}>缺的 ${c.miss.length} 樣加到要買的</${Btn}>`}</section>
      <section class="kt-steps"><h2>作法</h2>${steps.length ? html`<ol>${steps.map((s, i) => html`<li key=${i}>${s}</li>`)}</ol>` : html`<p class="cz-dim">還沒寫步驟。<button type="button" class="cz-link" onClick=${() => editRecipe(r)}>現在寫</button></p>`}
      ${r.note && html`<div class="kt-tip"><h2>下次記得</h2><p>${r.note}</p></div>`}${r.source && html`<p class="cz-dim">${/^https?:/.test(r.source) ? html`<a class="cz-link" href=${r.source} target="_blank" rel="noopener">看原本的網頁</a>` : `出自 ${r.source}`}</p>`}</section></div></${Page}>`;
}
