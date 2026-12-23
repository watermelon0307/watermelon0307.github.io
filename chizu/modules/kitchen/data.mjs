// 廚房的資料：冰箱裡的東西、食譜、這週菜單、要買的、買過的。畫面、工具、小工具都從這裡讀寫。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { addDays, nowISO, today } from '../../core/time.mjs';
import { defineBook, field, option } from '../home/life/book.mjs';
import { sum } from '../home/life/kit.mjs';
import { boughtSupply, supplies, supplyNamed } from '../pets/data.mjs';
import { AISLES, PLACES, fillIn, foodInfo, isKnown, keepsFor, parseFoods, readOne } from './foods.mjs';
import { STAPLES, needFor, sameFood, whatToCook } from './recipe-text.mjs';

const places = PLACES.map((p, i) => option(p.v, p.label, ['sea', 'taro', 'caramel'][i])), aisles = AISLES.map(([id, name], i) => option(id, name, ['matcha', 'strawberry', 'cheese', 'caramel', 'sea', 'cocoa', 'taro', 'caramel', 'gray', 'gray'][i]));
export const MEALS = [{ v: 'breakfast', label: '早餐' }, { v: 'lunch', label: '午餐' }, { v: 'dinner', label: '晚餐' }];
export const mealName = (v) => MEALS.find((m) => m.v === v)?.label || '晚餐';

const book = (part, title, icon, color, fields, home = '#/kitchen/' + part) => defineBook({ system: 'kitchen', part, title, icon, color, home, fields });
export const foods = book('food', '冰箱', 'refrigerator', 'sea', [
  field('place', '放在哪', 'select', { options: places }), field('qty', '數量', 'number'), field('unit', '單位', 'text'), field('size', '規格', 'text'), field('expire', '到期日', 'date'), field('guess', '到期日是估的', 'check'),
  field('bought', '買的日期', 'date'), field('opened', '開封日', 'date'), field('code', '條碼', 'text'), field('note', '備註', 'longtext'), field('photo', '照片', 'image')], '#/kitchen');
export const recipes = book('recipe', '食譜', 'chef-hat', 'caramel', [
  field('serves', '幾人份', 'number'), field('minutes', '分鐘', 'number'), field('cookedAt', '上次煮', 'date'), field('cooked', '煮過幾次', 'number'), field('rating', '評分', 'rating'), field('source', '出處', 'url'), field('note', '筆記', 'longtext'), field('photo', '照片', 'image')]);
export const meals = book('meal', '菜單', 'utensils', 'matcha', [field('date', '日期', 'date'), field('meal', '哪一餐', 'select', { options: MEALS.map((m) => option(m.v, m.label)) }), field('serves', '幾人份', 'number'), field('recipeId', '食譜', 'text', { hidden: true })], '#/kitchen/week');
export const wants = book('want', '購物清單', 'shopping-basket', 'cheese', [field('amount', '數量', 'text'), field('aisle', '分類', 'select', { options: aisles }), field('done', '拿了', 'check'), field('why', '為了', 'text'), field('note', '備註', 'text')], '#/kitchen/shop');
export const buys = book('buy', '購買紀錄', 'receipt-text', 'cocoa', [field('date', '日期', 'date'), field('total', '金額', 'currency'), field('count', '幾樣', 'number'), field('things', '買了什麼', 'longtext')], '#/kitchen/bought');

// ---------- 冰箱 ----------
const LAST = '9999';
/** 依到期日排：最急的在前面，沒有日期的在最後 */
export const shelf = (place) => foods.all().filter((f) => !place || (f.place || 'cold') === place).sort((a, b) => ((a.expire || LAST) < (b.expire || LAST) ? -1 : (a.expire || LAST) > (b.expire || LAST) ? 1 : a.createdAt < b.createdAt ? -1 : 1));
export const soonFoods = (days = 3) => { const end = addDays(today(), days); return shelf().filter((f) => f.expire && f.expire <= end); };
export const staples = () => settings.get('kitchen.staples', STAPLES);
export const cookable = () => whatToCook(recipes.all(), shelf(), { staples: staples(), soonBy: addDays(today(), 3) });

/** 記住掃過的條碼叫什麼、上次放哪裡 */
export const codeName = (code) => settings.peek('kitchen.codes', {})[code];
const learnCode = (f) => { if (f.code) settings.set('kitchen.codes', { ...settings.peek('kitchen.codes', {}), [f.code]: { name: f.title || f.name, size: f.size || '', place: f.place, unit: f.unit || '' } }); };

/** 放進冰箱。同一樣、同一天到期的加在一起，不會多出兩格一樣的 */
export function putIn(list, { label } = {}) {
  const day = today(), rows = list.map((x) => (x.expire === undefined ? fillIn(x, day) : x)).filter((x) => x.name);
  return store.tx(label || (rows.length === 1 ? `「${rows[0].name}」放進冰箱` : `${rows.length} 樣放進冰箱`), () => rows.map((x) => {
    const same = foods.all().find((f) => f.title === x.name && f.place === x.place && f.expire === x.expire && (f.unit || '') === (x.unit || '') && (f.size || '') === (x.size || '')); learnCode(x);
    if (same) return foods.save(same.id, { qty: (same.qty || 1) + (x.qty || 1) });
    return foods.add({ title: x.name, place: x.place, qty: x.qty || 1, unit: x.unit, size: x.size, expire: x.expire || null, guess: !!x.guess, bought: x.bought || day, code: x.code || '' });
  }));
}
export const putText = (text) => { const list = parseFoods(text, today()); if (!list.length) throw new Error('看不出是什麼東西，寫個名稱就好，例如「牛奶 雞蛋」。'); return putIn(list); };
/** 用掉。用完了就從冰箱拿掉（在垃圾桶，可以復原） */
export function takeOne(id, n = 1) {
  const f = foods.peek(id); if (!f) return null; const left = Math.round(((f.qty || 1) - n) * 100) / 100;
  if (left > 0.001) { foods.save(id, { qty: left }, { label: `用掉「${f.title}」` }); return { food: f, left }; }
  foods.drop(id, `「${f.title}」用完了`); return { food: f, left: 0 };
}
/** 換一格放：估的日期跟著重算，自己填過的不動 */
export const movePlace = (f, place) => { const d = keepsFor(f.title, place); return { place, ...(f.guess && d && { expire: addDays(today(), d) }) }; };
export const qtyLabel = (f) => (f.qty && (f.qty !== 1 || f.unit) ? `${f.qty === 0.5 ? '半' : Math.round(f.qty * 100) / 100}${f.unit ? ' ' + f.unit : ''}` : '');

// ---------- 要買的 ----------
const amountNumber = (s) => { const m = /^(\d+(?:\.\d+)?)\s*(.*)$/.exec(String(s || '').trim()); return m ? [+m[1], m[2]] : null; };
/** 兩個數量加起來：單位一樣才加，不一樣就並排寫 */
export function addAmount(a, b) { if (!a || !b) return a || b || ''; if (a === b && !amountNumber(a)) return a; const x = amountNumber(a), y = amountNumber(b); return x && y && x[1] === y[1] ? `${Math.round((x[0] + y[0]) * 100) / 100} ${x[1]}`.trim() : `${a}＋${b}`; }
/** 加到購物清單；清單上已經有的就把數量加上去 */
export function wantMore(list, { label } = {}) {
  const rows = list.map((x) => (typeof x === 'string' ? { name: x } : x)).filter((x) => x.name?.trim());
  return store.tx(label || (rows.length === 1 ? `要買「${rows[0].name}」` : `${rows.length} 樣加到購物清單`), () => rows.map((x) => {
    const name = x.name.trim(), forId = x.forId || supplyNamed(name)?.id, same = wants.all().find((w) => !w.done && ((forId && w.forId === forId) || w.title === name || sameFood(name, w.title) && sameFood(w.title, name)));      // forId：寵物用品那邊的哪一樣，買好了會自己補回去
    if (same) return wants.save(same.id, { amount: addAmount(same.amount, x.amount), why: [...new Set([same.why, x.why].filter(Boolean))].join('、'), ...(forId && { forId }) });
    return wants.add({ title: name, amount: x.amount || '', aisle: x.aisle || foodInfo(name).aisle, done: false, why: x.why || '', ...(x.note && { note: x.note }), ...(forId && { forId }) });
  }));
}
export function wantText(text) {
  const list = parseFoods(text, today()).map((x) => ({ name: x.name, amount: [x.qty > 1 || x.unit ? `${x.qty} ${x.unit}`.trim() : '', x.size].filter(Boolean).join(' ') }));
  if (!list.length) throw new Error('看不出要買什麼，寫名稱就好，例如「牛奶 2 瓶 衛生紙」。'); return wantMore(list);
}
export const wantList = () => { const open = [], done = []; for (const w of wants.all()) (w.done ? done : open).push(w); return { open, done }; };
/** 照賣場走道分組 */
export const byAisle = (list) => AISLES.map(([id, name]) => ({ id, name, items: list.filter((w) => (w.aisle || 'other') === id).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)) })).filter((g) => g.items.length);
/** 同樣的東西寫了兩次 → 併成一筆 */
export function mergeWants() {
  const { open } = wantList(), seen = []; let n = 0;
  store.tx('合併重複的', () => { for (const w of open) { const s = seen.find((x) => x.title === w.title || (sameFood(x.title, w.title) && sameFood(w.title, x.title))); if (!s) { seen.push({ ...w }); continue; } s.amount = addAmount(s.amount || '1', w.amount || '1'); wants.save(s.id, { amount: s.amount, why: [...new Set([s.why, w.why].filter(Boolean))].join('、') }); wants.drop(w.id); n++; } });
  return n;
}
export const wantsAsText = (list = wantList().open) => byAisle(list).map((g) => `【${g.name}】\n${g.items.map((w) => `□ ${w.title}${w.amount ? ' ' + w.amount : ''}`).join('\n')}`).join('\n');
/** 平常最常買、現在清單上沒有的 */
export function oftenBought(n = 8) {
  const seen = new Map(), now = wants.all(); for (const b of buys.all()) for (const x of b.items || []) seen.set(x.name, (seen.get(x.name) || 0) + 1);
  return [...seen].filter(([name, k]) => k > 1 && !now.some((w) => w.title === name)).sort((a, b) => b[1] - a[1]).slice(0, n).map((x) => x[0]);
}
/** 清單上的東西 → 放進冰箱會是什麼樣子（數量、放哪一格、大概幾天）。fresh：平常會放冰箱的 */
export const asFood = (w) => { const q = readOne('_ ' + (w.amount || '')); return { w, x: fillIn({ name: w.title, qty: q.qty, unit: q.unit, size: q.size }, today()), fresh: isKnown(w.title) && !['home', 'sauce'].includes(foodInfo(w.title).aisle) }; };
/** 說的是清單上的哪幾樣；沒說就是打了勾的，都沒打勾就是全部 */
export function wantsNamed(text) {
  const { open, done } = wantList(); if (!text) return done.length ? done : open; const all = [...open, ...done], hit = new Set();
  for (const x of parseFoods(text, today())) { const w = all.find((o) => o.title === x.name) || all.find((o) => o.title.includes(x.name) || sameFood(x.name, o.title)); if (w) hit.add(w); }
  return [...hit];
}
/** 買好了：打勾的收進購買紀錄，選好要放冰箱的一起放進去 */
export function checkout({ items, put = [], shop = '', total = null }) {
  return store.tx('買好了', () => {
    const b = buys.add({ title: shop || '採買', date: today(), total, count: items.length, things: items.map((i) => i.title + (i.amount ? ` ${i.amount}` : '')).join('、'), items: items.map((i) => ({ name: i.title, amount: i.amount || '', aisle: i.aisle })) });
    for (const i of items) { const s = i.forId && supplies.peek(i.forId); if (s) { const n = amountNumber(i.amount); boughtSupply(s.id, n && /^(?:$|[包袋罐盒瓶片顆個條])/.test(n[1]) ? n[0] : 1); } }      // 「3 公斤」是一包的大小，不是三包
    if (put.length) putIn(put); wants.drop(items.map((i) => i.id), '買好了'); return b;
  });
}

// ---------- 食譜與菜單 ----------
export const mealsOn = (date) => meals.all().filter((m) => m.date === date).sort((a, b) => MEALS.findIndex((x) => x.v === a.meal) - MEALS.findIndex((x) => x.v === b.meal));
export function planMeal({ recipeId = null, title, date = today(), meal = 'dinner', serves = null }) { const r = recipeId && recipes.peek(recipeId); return meals.add({ title: title || r?.title || '一餐', recipeId, date, meal, serves: serves || r?.serves || 2 }, { label: `排了「${title || r?.title}」` }); }
/** 這段時間的菜單還缺什麼 */
export function needBetween(from, to) {
  const plans = meals.all().filter((m) => m.date >= from && m.date <= to && m.recipeId).map((m) => ({ recipe: recipes.peek(m.recipeId), serves: m.serves })).filter((p) => p.recipe);
  return { plans, ...needFor(plans, shelf(), { staples: staples() }) };
}
/** 煮好了：記一次，順手把用掉的從冰箱拿掉 */
export function cooked(id, used = []) {
  const r = recipes.peek(id); if (!r) return null;
  return store.tx(`煮了「${r.title}」`, () => { for (const u of used) takeOne(u.id, u.n || 1); return recipes.save(id, { cooked: (r.cooked || 0) + 1, cookedAt: today(), log: [...(r.log || []), { at: nowISO() }].slice(-60) }); });
}
export const spentIn = (month) => sum(buys.all().filter((b) => (b.date || '').startsWith(month)), (b) => b.total);
