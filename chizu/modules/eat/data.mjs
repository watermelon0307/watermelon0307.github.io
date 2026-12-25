// 吃什麼：dish 是自己加的菜或店。
//   dish  title、way 'out' 外食｜'order' 外送｜'home' 自己煮｜null 都可以、meals ['早餐'…]（空的是都可以）、price、rate 1–5、tags、note、off 先不要選、eaten [{ date, meal }]
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, addDays, diffDays } from '../../core/time.mjs';

export const MEALS = ['早餐', '午餐', '點心', '晚餐', '宵夜'], WAYS = [['out', '外食', 'store'], ['order', '外送', 'bike'], ['home', '自己煮', 'chef-hat']];
export const wayName = (w) => WAYS.find((x) => x[0] === w)?.[1] || '';
export const mealNow = (h = new Date().getHours()) => (h < 4 ? '宵夜' : h < 10 ? '早餐' : h < 15 ? '午餐' : h < 17 ? '點心' : h < 21 ? '晚餐' : '宵夜');
export const all = () => store.all('dish').sort((a, b) => (a.off ? 1 : 0) - (b.off ? 1 : 0) || (a.title || '').localeCompare(b.title || '', 'zh-Hant'));
export const lastOf = (d) => (d.eaten || []).reduce((m, e) => (e.date > m ? e.date : m), '') || null;
export const filterNow = () => ({ way: '', max: 0, days: 3, ...settings.get('eat.filter', {}) }), setFilter = (p) => settings.set('eat.filter', (o = {}) => ({ ...o, ...p }));

/** 「牛肉麵 120 午餐 外食 #麵」→ 一筆 */
export function parse(text) {
  let t = ` ${String(text || '').trim()} `; const o = { title: '', meals: [], way: null, price: null, tags: [] };
  t = t.replace(/\s#(\S+)/g, (_, x) => { o.tags.push(x); return ' '; }); for (const m of MEALS) t = t.replace(new RegExp(`\\s${m}(?=\\s)`), () => { o.meals.push(m); return ''; });
  t = t.replace(/\s(外食|內用|外送|外帶|自己煮|自煮|在家煮)(?=\s)/, (_, x) => { o.way = /外送|外帶/.test(x) ? 'order' : /煮/.test(x) ? 'home' : 'out'; return ''; }).replace(/\s(?:NT)?\$?(\d{1,5})\s*(?:元|塊)?(?=\s)/, (_, n) => { o.price = +n; return ''; }); o.title = t.trim().replace(/\s+/g, ' ').slice(0, 60); return o;
}
export function add(list, label) {
  const have = new Set(all().map((d) => d.title)), l = list.map((x) => (typeof x === 'string' ? parse(x) : x)).filter((x) => x.title && !have.has(x.title) && have.add(x.title)); if (!l.length) return [];
  return store.tx(label || (l.length > 1 ? `加 ${l.length} 個想吃的` : `加「${l[0].title}」`), () => l.map((x) => store.create('dish', x)));
}

// ── 選 ──
const near = (d, days, T) => { const l = lastOf(d); return days > 0 && !!l && diffDays(l, T) < days; };
/** 條件太嚴選不出來，先放寬「吃過的」，再放寬「哪一餐」；loose 說放寬了什麼。預算和怎麼吃不會放寬 */
export function pool({ meal, way, max, days = 0 } = {}, T = today()) {
  const on = all().filter((d) => !d.off && (!way || !d.way || d.way === way) && (!max || d.price == null || d.price <= max)), fit = (d) => !meal || !d.meals?.length || d.meals.includes(meal);
  let l = on.filter((d) => fit(d) && !near(d, days, T)); if (l.length) return { list: l, loose: null }; l = on.filter(fit); if (l.length) return { list: l, loose: 'days' }; return { list: on, loose: on.length ? 'meal' : null };
}
// 越久沒吃、越喜歡的，機會越大
const weight = (d, T) => { const l = lastOf(d), n = l ? Math.min(30, Math.max(1, diffDays(l, T))) : 14; return (d.rate || 3) * Math.sqrt(n); };
export function choose(f, { not = [], rnd = Math.random } = {}) {
  const T = today(), { list, loose } = pool(f, T), l = list.length > not.length ? list.filter((d) => !not.includes(d.id)) : list; if (!l.length) return { dish: null, loose }; let r = rnd() * l.reduce((s, d) => s + weight(d, T), 0);
  return { dish: l.find((d) => (r -= weight(d, T)) <= 0) || l[l.length - 1], loose };
}
export function eat(id, { date = today(), meal = mealNow() } = {}) { const d = store.peek(id); store.update(id, { eaten: [...(d.eaten || []), { date, meal }].slice(-60) }, { label: `吃了「${d.title}」` }); }
export const uneat = (id, i) => store.update(id, (o) => { o.eaten = o.eaten.filter((_, k) => k !== i); }, { label: '拿掉這一次' });
/** 最近七天吃了什麼：[{ date, items:[{ d, meal, i }] }]，新的在前面 */
export function lately(days = 7) { const from = addDays(today(), 1 - days), m = new Map(); for (const d of store.all('dish')) (d.eaten || []).forEach((e, i) => { if (e.date >= from) m.set(e.date, [...(m.get(e.date) || []), { d, meal: e.meal, i }]); }); return [...m].sort((a, b) => b[0].localeCompare(a[0])).map(([date, items]) => ({ date, items: items.sort((a, b) => MEALS.indexOf(a.meal) - MEALS.indexOf(b.meal)) })); }

// 第一次用：從常見的裡面自己勾，沒勾的不會進來
export const IDEAS = [
  ['早餐', ['蛋餅', '飯糰', '燒餅油條', '三明治', '鹹豆漿', '蘿蔔糕'], ['早餐']], ['麵', ['牛肉麵', '乾麵', '拉麵', '義大利麵', '炒麵', '米粉湯', '河粉', '烏龍麵']], ['飯', ['滷肉飯', '雞肉飯', '便當', '咖哩飯', '壽司', '丼飯', '炒飯', '石鍋拌飯']],
  ['湯湯水水', ['水餃', '火鍋', '粥', '鍋燒意麵', '麻辣燙', '餛飩湯']], ['快一點', ['漢堡', '披薩', '炸雞', '滷味', '關東煮', '沙拉']], ['點心', ['豆花', '刨冰', '雞蛋糕', '珍珠奶茶', '蛋糕', '水果'], ['點心', '宵夜']]
];
