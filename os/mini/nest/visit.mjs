// 來過的人：每個人在每間房間只有一列「腳印」（幾點來的、來過幾次），另外可以留字條。
import { prefs } from '../../social/net.mjs';
import { seedOf } from './iso.mjs';

const DAY = 864e5, AGAIN = 30 * 60e3;
/** 同一個人、同一間房間永遠是同一個編號：兩台裝置同時打開也只會有一列 */
const idOf = (room, who) => { const q = [1, 2, 3, 4].map((n) => seedOf(n + room + '/' + who + '/' + n).toString(16).padStart(8, '0')).join(''); return q.slice(0, 8) + '-' + q.slice(8, 12) + '-4' + q.slice(13, 16) + '-a' + q.slice(17, 20) + '-' + q.slice(20, 32); };
export const quiet = () => !!prefs.peek('nest:quiet', false);
export const stepsOf = (s, id) => s.list('visit', { parent: id, where: (x) => x.data.k === 'step' }).sort((a, b) => b.data.at - a.data.at);
export const notesOf = (s, id) => s.list('visit', { parent: id, where: (x) => x.data.k === 'note' }).sort((a, b) => b.made - a.made);

/** 記下我來過。還在這一頁的時候每四分鐘更新一次，對方才看得到「也在這裡」 */
export async function tread(app, id) {
  if (quiet()) return; const s = app.store, mine = stepsOf(s, id).find((x) => x.author === app.me), now = s.now();
  try { if (mine) await s.save(mine.id, { data: { at: Math.round(now), n: (mine.data.n || 1) + (now - mine.data.at > AGAIN ? 1 : 0) } }, { force: true }); else await s.add('visit', { parent: id, data: { k: 'step', at: Math.round(now), n: 1 } }, idOf(id, app.me)); } catch { /* 沒留成腳印不影響看房間 */ }
}
export async function sweep(app, id) { const x = stepsOf(app.store, id).find((y) => y.author === app.me); if (x) await app.store.drop(x.id); }
/** 別人三天內的腳印，畫在地上 */
export function prints(app, id) { const now = app.store.now(); return stepsOf(app.store, id).filter((x) => x.author !== app.me && now - x.data.at < 3 * DAY).slice(0, 6).map((x) => { const q = seedOf(x.author); return { at: .18 + (q % 64) / 100, bend: ((q >> 7) % 100 - 50) / 90, fade: +(.42 * (1 - (now - x.data.at) / (3.2 * DAY))).toFixed(2) }; }); }
/** 現在也在看這個房間的人（五分鐘內更新過） */
export const here = (app, id) => { const now = app.store.now(); return stepsOf(app.store, id).filter((x) => x.author !== app.me && now - x.data.at < 5 * 60e3).map((x) => x.author); };
/** 家具上夾著的字條：七天內的，每件最多一張 */
export const tags = (app, id) => [...new Set(notesOf(app.store, id).filter((x) => x.data.o && app.store.now() - x.made < 7 * DAY).map((x) => x.data.o))];
