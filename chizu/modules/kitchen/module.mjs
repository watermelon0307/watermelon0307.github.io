import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { addDays, today } from '../../core/time.mjs';
import { N, P, S, T, kit } from '../home/life/tool.mjs';

const { run, say, inbox } = kit(() => import('./tools.mjs'), () => import('./say.mjs'));

export default defineModule({
  id: 'kitchen', name: '廚房', en: 'Kitchen', icon: 'cooking-pot', tint: 'caramel', group: 'life', order: 3, base: import.meta.url, desc: '冰箱、食譜、購物清單', keywords: '食譜 冰箱 購物 買菜 菜單 過期',
  badge: () => { const end = addDays(today(), 1); return store.all('record', { archived: false }).filter((r) => r.home === '#/kitchen' && r.props?.expire && r.props.expire <= end).length; },
  tools: [
    T('add_food', '放進冰箱', 'create', 'refrigerator', '把食物放進冰箱並記下到期日。text 可以一次寫很多樣，例如「牛奶 2 瓶 12/30、雞蛋 10 顆、冷凍 水餃」。沒寫日期會用常識估。', P({ text: S('有哪些東西，可以帶數量和日期'), place: S('放哪一格', { enum: ['cold', 'frozen', 'dry'], description: 'cold 冷藏、frozen 冷凍、dry 常溫。不填會自己判斷' }), expire: S('到期日 YYYY-MM-DD，只有一樣時才填') }, ['text']), { keywords: '冰箱 食材 保存期限 買了', match: say('addFood'), brief: (a) => a.text, run: run('addFood') }),
    T('use_food', '用掉冰箱的東西', 'update', 'minus', '從冰箱用掉一樣東西，數量會減少，用完就拿掉。', P({ name: S('哪一樣'), qty: N('用掉幾個', { minimum: 0.1 }) }, ['name']), { keywords: '吃掉 喝完 用完', match: say('useFood'), brief: (a) => a.name, preview: run('seeUseFood'), run: run('useFood') }),
    T('look_in_fridge', '看冰箱', 'read', 'refrigerator', '冰箱裡有什麼、還剩多少、哪些快過期。給 name 就只查那一樣。', P({ name: S('只查這一樣') }), { keywords: '冰箱有什麼 快過期 還有沒有', match: say('look'), run: run('fridge') }),
    T('what_to_cook', '能煮什麼', 'read', 'chef-hat', '用冰箱現有的東西，從使用者收的食譜裡找能煮的，先用快過期的。', P({}), { keywords: '晚餐吃什麼 煮什麼', match: say('cook'), run: run('cook') }),
    T('shopping_list', '購物清單', 'read', 'shopping-basket', '看要買的東西，依賣場走道分好。from_menu=true 會先把這週菜單缺的材料加進去。', P({ from_menu: { type: 'boolean', title: '把這週菜單缺的加進去' } }), { keywords: '要買什麼 採買', match: say('list'), run: run('shopping') }),
    T('add_to_shopping', '加到購物清單', 'create', 'shopping-basket', '加要買的東西，一次可以很多樣。清單上已經有的會把數量加上去。', P({ text: S('要買什麼，例如「牛奶 2 瓶 衛生紙」') }, ['text']), { keywords: '買 購物清單 採買', match: say('addWant'), inbox: inbox('addWant', '加到購物清單', 'shopping-basket'), brief: (a) => a.text, run: run('addWant') }),
    T('merge_shopping', '合併重複的購物', 'update', 'merge', '購物清單上同樣的東西寫了兩次以上，併成一筆，數量加起來。', P({}), { keywords: '重複 整理購物清單', preview: run('seeMerge'), match: (t) => (/(?:合併|整理).{0,4}(?:購物|採買|要買的).{0,4}|(?:購物|採買)清單.{0,4}(?:重複|合併)/.test(t) ? { args: {}, score: 0.93 } : null), run: run('mergeShopping') }),
    T('add_recipe', '收一道食譜', 'create', 'chef-hat', '把一段食譜文字分成材料與步驟收起來。text 要有材料（一行一樣）和作法（一行一步）。', P({ text: S('食譜全文'), title: S('菜名') }, ['text']), { keywords: '食譜 料理 作法', match: say('recipe'), inbox: inbox('recipe', '收成食譜', 'chef-hat'), brief: (a) => a.title || a.text.split('\n')[0].slice(0, 20), run: run('addRecipe') }),
    T('plan_meal', '排菜單', 'create', 'utensils', '把一道菜排到某一天的某一餐。', P({ title: S('吃什麼'), date: S('日期 YYYY-MM-DD'), meal: S('哪一餐', { enum: ['breakfast', 'lunch', 'dinner'] }) }, ['title']), { keywords: '菜單 晚餐 午餐', match: say('meal'), brief: (a) => a.title, run: run('mealPlan') })
  ],
  commands: [
    { id: 'kitchen.add', title: '放東西進冰箱', icon: 'refrigerator', keywords: '食材 買菜 保存期限', run: () => go('#/kitchen?add=1') },
    { id: 'kitchen.shop', title: '打開購物清單', icon: 'shopping-basket', keywords: '要買的 採買 賣場', run: () => go('#/kitchen/shop') },
    { id: 'kitchen.cook', title: '看能煮什麼', icon: 'chef-hat', keywords: '食譜 晚餐', run: () => go('#/kitchen/recipe') }
  ],
  widgets: [{ id: 'kitchen.soon', title: '冰箱先吃', desc: '快過期的東西', icon: 'refrigerator', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs').then((m) => m.SoonBox) }],
  samples: async (ctx) => (await import('./samples.mjs')).kitchenSamples(ctx),
  onBoot() { addReminders('kitchen', async (range) => (await import('./tools.mjs')).reminders(range, { on: settings.peek('kitchen.remind', true), at: settings.peek('kitchen.remindAt', '17:30') })); }
});
