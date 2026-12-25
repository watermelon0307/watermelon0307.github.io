// 吃什麼的工具：幫忙選、加想吃的、記吃了什麼、看清單。
import { store } from '../../core/store.mjs';
import { today } from '../../core/time.mjs';
import * as D from './data.mjs';

const S = (title, more) => ({ type: 'string', title, ...more }), O = (properties, required) => ({ type: 'object', properties, ...(required && { required }) }), MEAL = S('哪一餐', { enum: D.MEALS }), WAY = S('怎麼吃', { enum: D.WAYS.map((w) => w[0]), enumNames: D.WAYS.map((w) => w[1]) });
const find = (q) => { const l = D.all(), t = String(q || '').trim(), hit = l.find((d) => d.id === t || d.title === t) || l.find((d) => t && d.title.includes(t)); if (!hit) throw new Error(`清單裡沒有「${t}」`); return hit; };
export const eatTools = [
  { name: 'pick_meal', title: '幫忙選吃什麼', icon: 'utensils', perm: 'read', keywords: '吃什麼 午餐 晚餐 推薦 選一個', desc: '從使用者自己的清單選一個吃的，避開最近吃過的。清單是空的就請使用者先加，不要自己編店家。', params: O({ meal: MEAL, way: WAY, max: { type: 'number', title: '預算上限' }, days: { type: 'integer', title: '幾天內不重複', minimum: 0, maximum: 30 } }),
    match(text) { const m = /^(?:芝芝[，,]?)?\s*(?:今天|今晚|中午|等等|等一下)?\s*(早餐|午餐|點心|晚餐|宵夜|早上|中午|晚上)?\s*(?:要|該)?吃(?:什麼|啥)(?:好|呢)?[？?。]?$/.exec(text.trim()); if (!m) return null; const meal = { 早上: '早餐', 中午: '午餐', 晚上: '晚餐' }[m[1]] || m[1] || (/今晚/.test(text) ? '晚餐' : /中午/.test(text) ? '午餐' : null); return { args: meal ? { meal } : {}, score: 0.95 }; },
    async run(a) { if (!D.all().length) return { message: '清單還是空的，先放幾個想吃的', open: '#/eat' }; const f = { ...D.filterNow(), meal: a.meal || D.mealNow(), ...(a.way && { way: a.way }), ...(a.max && { max: a.max }), ...(a.days != null && { days: a.days }) }, { dish } = D.choose(f); if (!dish) throw new Error('沒有符合條件的，放寬一點試試'); return { message: `${f.meal}吃${dish.title}`, data: { id: dish.id, title: dish.title, price: dish.price, way: D.wayName(dish.way), last: D.lastOf(dish) }, open: '#/eat' }; } },
  { name: 'add_dishes', title: '加想吃的', icon: 'plus', perm: 'create', keywords: '想吃 加入清單 餐廳', desc: '把菜或店加進「吃什麼」清單。每一項可以寫價格、哪一餐、怎麼吃，例如「牛肉麵 120 午餐」。', params: O({ items: { type: 'array', title: '想吃的', items: { type: 'string' } } }, ['items']),
    match(text) { const m = /^(?:請|幫我)?(?:把)?\s*(.+?)\s*(?:加進|加到|放進)(?:吃什麼|想吃的)(?:清單)?$/.exec(text.trim()) || /^想吃(?:的加)?\s*[：:]?\s*(.+)$/.exec(text.trim()); return m ? { args: { items: m[1].split(/[、,，]/).map((x) => x.trim()).filter(Boolean) }, score: 0.9 } : null; },
    async run({ items }) { const l = D.add(items || []); return { message: l.length ? `加了${l.map((d) => `「${d.title}」`).join('')}` : '清單裡都已經有了', ids: l.map((d) => d.id), open: '#/eat' }; } },
  { name: 'log_meal', title: '記吃了什麼', icon: 'check', perm: 'update', keywords: '吃了 記錄', desc: '記下吃了清單裡的哪一個。', params: O({ dish: S('吃了什麼'), date: S('哪一天', { description: 'YYYY-MM-DD，預設今天' }), meal: MEAL }, ['dish']),
    async preview(a) { return `記下吃了「${find(a.dish).title}」`; }, async run(a) { const d = find(a.dish); D.eat(d.id, { date: a.date || today(), meal: a.meal || D.mealNow() }); return { message: `記好了：${d.title}`, ids: [d.id], open: '#/eat' }; } },
  { name: 'list_dishes', title: '看想吃的', icon: 'utensils', perm: 'read', keywords: '想吃 清單 餐廳', desc: '列出「吃什麼」清單和上次吃的日子。', params: O({}), async run() { const l = D.all(); return { message: l.length ? l.map((d) => `- ${d.title}`).join('\n') : '清單還是空的', data: l.map((d) => ({ id: d.id, title: d.title, meals: d.meals, way: D.wayName(d.way), price: d.price, rate: d.rate, last: D.lastOf(d), tags: d.tags, off: d.off })), open: '#/eat' }; } }
];
