// 閒下來才跑的：今天還有幾張（側欄的數字）、每天提醒一次
import { store, ready } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { addReminders } from '../../core/remind.mjs';
import { today, daysOf, dateOf, at } from '../../core/time.mjs';
import { todayQueue } from './data.mjs';
import { countOf } from './plan.mjs';

let on = false;
export async function watch(out) {
  if (on) return; on = true; await ready; let timer = 0, busy = false;
  const count = () => { busy = false; try { out.value = store.count('card') ? countOf(todayQueue()) : 0; } catch (e) { console.warn('算不出今天幾張', e); } }, soon = () => { if (busy) return; busy = true; clearTimeout(timer); timer = setTimeout(count, 1200); };
  count(); store.on(soon); setInterval(soon, 300000); document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && soon());
  addReminders('cards', async ({ from, to }) => {
    const time = settings.peek('cards.remind', null); if (!time || !store.count('card')) return []; const n = countOf(todayQueue());
    return daysOf(dateOf(new Date(from)), dateOf(new Date(to))).filter((d) => d !== today() || n > 0).map((d) => ({ key: 'cards-' + d, at: +at(d, time), title: d === today() ? `今天有 ${n} 張卡片要複習` : '今天的卡片可以複習了', body: '', icon: 'cards-three', open: '#/cards/review' }));
  });
}
