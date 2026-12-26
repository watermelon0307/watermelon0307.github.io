// 專注的收成。每專注 1 分鐘就有 1 份建材，存著蓋房子；每 10 分鐘 1 片葉幣；累積到一定時數送種子、家具、服裝。
// 建材是「全部專注的分鐘」減「蓋掉的」，所以改紀錄、刪紀錄都會自己對上；蓋好的不會收回去。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { gift, gifted, entries } from '../../core/leaf.mjs';
import { shortId } from '../../core/id.mjs';
import { today } from '../../core/time.mjs';
import { DECO } from '../../pixel/deco.mjs';

export const allSessions = () => store.all('session').filter((s) => s.type !== 'break');
export const totalMinutes = () => Math.round(allSessions().reduce((n, s) => n + (s.minutes || 0), 0));
const built = () => store.all('leaf').filter((x) => x.from === 'site');
export const stock = () => Math.max(0, totalMinutes() - built().reduce((n, x) => n + (x.use || 0), 0));
/** 可以蓋的，和要幾分鐘 */
export const PLANS = Object.keys(DECO).filter((k) => DECO[k].group === 'house' || ['swing', 'well', 'bridge', 'boat'].includes(k)).map((id) => ({ id, name: DECO[id].name, need: DECO[id].cost * 4 })).sort((a, b) => a.need - b.need);
export const planOf = (id) => PLANS.find((p) => p.id === id);
/** 現在在蓋什麼、蓋到哪 */
export function site() { const p = planOf(settings.get('focus.site', 'tent')) || PLANS[0], have = stock(); return { ...p, have: Math.min(have, p.need), p: Math.min(1, have / p.need), done: have >= p.need }; }
export const choose = (id) => settings.set('focus.site', id);
/** 完工：放進習慣島的佈置箱 */
export function complete(id = site().id) {
  const p = planOf(id); if (!p || stock() < p.need) return null; store.create('leaf', { title: p.name, n: 0, item: 'isle:' + id, from: 'site', use: p.need, date: today(), key: shortId() }, { label: `蓋好「${p.name}」` }); return p;
}
export const finished = () => built().sort((a, b) => b.createdAt.localeCompare(a.createdAt));

// 累積時數的禮物。what：seed 種子、isle 家具、folk 服裝
export const GIFTS = [[1, 'seed'], [3, 'isle', 'desk', '書桌'], [6, 'folk', 'phones', '小耳機'], [10, 'seed'], [15, 'isle', 'easel', '畫架'], [20, 'folk', 'glasses', '圓框眼鏡'], [30, 'seed'], [40, 'isle', 'lab', '科技工作室'], [60, 'folk', 'night', '睡帽'], [80, 'seed'], [100, 'isle', 'telescope', '望遠鏡'], [150, 'seed'], [200, 'isle', 'piano', '鋼琴']].map(([h, what, id, name]) => ({ h, what, id, name: name || '種子' }));
export const has = (g) => gifted('focus:' + g.h);
/** 到了時數就收下。回傳剛收到的 */
export function settle() {
  const h = totalMinutes() / 60, l = GIFTS.filter((g) => h >= g.h && !has(g)); if (!l.length) return [];
  store.tx('專注的禮物', () => l.forEach((g) => { gift('focus:' + g.h, g.what === 'seed' ? 'seed' : `${g.what}:${g.id}`, g.name); if (g.what === 'seed' && !store.has('seed_focus' + g.h)) store.create('seed', { id: 'seed_focus' + g.h, title: '專注的種子', habitId: null }); })); return l;
}
export const history = () => entries().filter((x) => x.from === 'focus');
