// 廚房的工具：給芝芝、指令列、自動化用的動作。回傳一句人話和資料。
import { go } from '../../core/router.mjs';
import { addDays, startOfWeek, today } from '../../core/time.mjs';
import { shortDate, daysTo, leftText } from '../home/life/kit.mjs';
import { foodInfo, parseFoods, placeName } from './foods.mjs';
import { readRecipe, sameFood } from './recipe-text.mjs';
import { asFood, byAisle, checkout, cookable, foods, mergeWants, needBetween, planMeal, putIn, putText, qtyLabel, recipes, shelf, soonFoods, takeOne, wantList, wantMore, wantText, wantsNamed } from './data.mjs';

const names = (l, n = 6) => l.slice(0, n).join('、') + (l.length > n ? ` 等 ${l.length} 樣` : '');
const findFood = (name) => shelf().find((f) => f.title === name) || shelf().find((f) => f.title.includes(name) || sameFood(name, f.title));

export function addFood({ text, place, expire }) {
  const all = parseFoods(text, today()), eat = all.filter((x) => foodInfo(x.name).aisle !== 'home'), out = eat.length ? all.filter((x) => !eat.includes(x)) : [];           // 一起買的日用品不跟著進冰箱
  const list = (eat.length ? eat : all).map((x) => ({ ...x, ...(place && { place, ...(x.guess && { expire: undefined }) }), ...(expire && { expire, guess: false }) }));
  const rows = list.length ? putIn(list) : putText(text);
  const where = rows.every((r) => r.place === 'frozen') ? '放進冷凍庫了' : rows.every((r) => r.place === 'dry') ? '記在常溫那一格了' : '放進冰箱了';
  return { message: `${names(rows.map((r) => r.title))}${where}${rows.length === 1 && rows[0].expire ? `，${rows[0].guess ? '大概' : ''} ${shortDate(rows[0].expire)} 到期` : ''}。${out.length ? `${names(out.map((x) => x.name))}是日用品，沒有放進去。` : ''}`, ids: rows.map((r) => r.id), open: '#/kitchen', undo: true };
}
export function useFood({ name, qty = 1 }) {
  const f = findFood(name); if (!f) throw new Error(`冰箱裡沒有「${name}」。`); const r = takeOne(f.id, qty);
  return { message: r.left ? `用掉 ${qty} ${f.unit || '個'}${f.title}，還有 ${qtyLabel({ ...f, qty: r.left }) || 1}。` : `「${f.title}」用完了，要的話我幫你加到購物清單。`, ids: [f.id], undo: true };
}
export function seeUseFood({ name, qty = 1 }) { const f = findFood(name); if (!f) return `冰箱裡沒有「${name}」`; const left = (f.qty || 1) - qty; return [{ title: f.title, before: qtyLabel(f) || '1 個', after: left > 0 ? qtyLabel({ ...f, qty: left }) : '用完' }]; }
/** 購物清單上寫了兩次的併成一筆 */
export function mergeShopping() { const n = mergeWants(); return { message: n ? `併掉 ${n} 筆重複的。` : '清單上沒有重複的東西。', open: '#/kitchen/shop', undo: n > 0 }; }
export const seeMerge = () => { const l = wantList().open; return `現在有 ${l.length} 筆：${l.slice(0, 20).map((w) => w.title).join('、') || '沒有東西'}。同樣的東西會併成一筆，數量加起來。`; };
export function fridge({ name } = {}) {
  if (name) { const l = shelf().filter((f) => f.title.includes(name) || sameFood(name, f.title)); return { message: l.length ? l.map((f) => `${f.title}${qtyLabel(f) ? ' ' + qtyLabel(f) : ''}，在${placeName(f.place)}${f.expire ? `，${leftText(daysTo(f.expire))}` : ''}`).join('；') + '。' : `冰箱裡沒有「${name}」。`, data: l.map(plain), ids: l.map((f) => f.id), open: '#/kitchen' }; }
  const all = shelf(), soon = soonFoods(3); return { message: all.length ? `冰箱裡有 ${all.length} 樣。${soon.length ? `先吃：${soon.slice(0, 5).map((f) => `${f.title}（${leftText(daysTo(f.expire))}）`).join('、')}。` : '這幾天沒有東西要過期。'}` : '冰箱還沒有記東西。', data: all.map(plain), ids: all.slice(0, 20).map((f) => f.id), open: '#/kitchen' };
}
const plain = (f) => ({ name: f.title, qty: f.qty || 1, unit: f.unit || '', place: placeName(f.place), expire: f.expire || null, estimated: !!f.guess });
export function cook() {
  const list = cookable().slice(0, 5); if (!recipes.all().length) return { message: '還沒有食譜。把看到的食譜貼給我，我幫你收起來。', data: { have: shelf().map(plain) }, open: '#/kitchen/recipe' };
  if (!list.length) return { message: '冰箱裡的東西還湊不出你收過的食譜。', data: { have: shelf().map(plain) }, open: '#/kitchen/recipe' };
  return { message: list.slice(0, 3).map((r, i) => `${i + 1}. ${r.recipe.title}${r.miss.length ? `（缺${r.miss.map((m) => m.name).join('、')}）` : '（材料都有）'}${r.soon.length ? `，用得到快過期的${r.soon.map((f) => f.title).join('、')}` : ''}`).join('\n'), data: list.map((r) => ({ recipe: r.recipe.title, missing: r.miss.map((m) => m.name), uses_soon: r.soon.map((f) => f.title), minutes: r.recipe.minutes })), ids: list.map((r) => r.recipe.id), open: '#/kitchen/recipe' };
}
export function shopping({ from_menu } = {}) {
  let added = 0; if (from_menu) { const need = needBetween(today(), addDays(startOfWeek(today()), 6)); if (need.buy.length) added = wantMore(need.buy.map((x) => ({ name: x.name, amount: x.amount, why: x.for.join('、') }))).length; }
  const { open } = wantList(); return { message: `${added ? `照菜單加了 ${added} 樣。` : ''}${open.length ? `要買 ${open.length} 樣：${byAisle(open).map((g) => `${g.name}有${names(g.items.map((w) => w.title + (w.amount ? ` ${w.amount}` : '')), 5)}`).join('；')}。` : '沒有要買的。'}`, data: open.map((w) => ({ name: w.title, amount: w.amount || '', aisle: w.aisle })), ids: open.map((w) => w.id), open: '#/kitchen/shop', undo: added > 0 };
}
export function addWant({ text }) { const rows = wantText(text); return { message: `${names(rows.map((r) => r.title))}加到購物清單了。`, ids: rows.map((r) => r.id), open: '#/kitchen/shop', undo: true }; }
const boughtNow = ({ items: text }) => { const l = wantsNamed(text); if (!l.length) throw new Error(text ? `購物清單上沒有「${text}」。` : '購物清單是空的。'); return l; };
export function shoppingDone(a) {
  const l = boughtNow(a), put = l.map(asFood).filter((r) => r.fresh).map((r) => r.x); checkout({ items: l, put, shop: String(a.shop || '').trim(), total: a.total > 0 ? a.total : null });
  return { message: `${names(l.map((w) => w.title))}買好了${put.length ? `，${put.length === l.length ? '' : names(put.map((x) => x.name))}放進冰箱了` : ''}。`, open: '#/kitchen/shop', undo: true };
}
export const seeDone = (a) => boughtNow(a).map((w) => ({ title: w.title, before: '要買', after: asFood(w).fresh ? '買好了，放進冰箱' : '買好了' }));
export function addRecipe({ text = '', title }) {
  const r = readRecipe(text); if (!text.trim() && title?.trim()) { const old = recipes.all().find((x) => x.title === title.trim()), x = old || recipes.add({ title: title.trim(), serves: 2, items: [], steps: [] }); return { message: old ? `「${x.title}」本來就在食譜裡。` : `收了「${x.title}」的食譜，材料和步驟還空著，點進去就能補。`, ids: [x.id], open: '#/kitchen/recipe/' + x.id, undo: !old }; }
  if (!r.items.length && !r.steps.length) throw new Error('這段文字看不出材料和步驟。每行寫一樣材料、一個步驟就可以。');
  const x = recipes.add({ title: title || r.title || '新食譜', serves: r.serves || 2, minutes: r.minutes, items: r.items, steps: r.steps }); return { message: `收了「${x.title}」，${x.items.length} 樣材料、${x.steps.length} 個步驟。`, ids: [x.id], open: '#/kitchen/recipe/' + x.id, undo: true };
}
export function mealPlan({ title, date, meal }) {
  const r = recipes.all().find((x) => x.title === title) || recipes.all().find((x) => x.title.includes(title)), m = planMeal({ recipeId: r?.id, title: r?.title || title, date: date || today(), meal: meal || 'dinner' });
  return { message: `${shortDate(m.date)} ${{ breakfast: '早餐', lunch: '午餐', dinner: '晚餐' }[m.meal]}：${m.title}。`, ids: [m.id], open: '#/kitchen/week', undo: true };
}

/** 快過期的提醒：當天與明天到期的一起說，一天只說一次 */
export function reminders({ from, to }, { on, at }) {
  if (!on) return []; const out = [], day = (ms) => new Date(ms).toLocaleDateString('sv');
  for (let d = day(from); d <= day(to); d = addDays(d, 1)) {
    const t = new Date(`${d}T${at}`).getTime(); if (t < from || t > to) continue; const l = shelf().filter((f) => f.expire === d || f.expire === addDays(d, 1)); if (!l.length) continue;
    out.push({ key: `kitchen.expire.${d}`, at: t, icon: 'refrigerator', title: `${names(l.map((f) => f.title), 3)}要先吃`, body: l.map((f) => `${f.title}${f.expire === d ? '今天' : '明天'}到期`).slice(0, 4).join('，'), open: '#/kitchen', actions: [{ id: 'cook', label: '能煮什麼', run: () => go('#/kitchen/recipe') }] });
  }
  return out;
}
