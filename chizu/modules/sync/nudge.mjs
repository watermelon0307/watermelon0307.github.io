// 提醒只有兩種：用了一陣子還沒備份過（只說一次），以及備份停了三天（每次停住只說一次）。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { toISO } from '../../core/time.mjs';

const DAY = 86400000;
/** 有二十筆以上自己寫的、用了三天以上，才提一次 */
export function consider() { if (settings.peek('sync.nudge') || settings.peek('sync.on') || settings.peek('sync.exported')) return; const mine = store.everything().filter((o) => !o.sample); if (mine.length < 20 || !mine.some((o) => Date.now() - Date.parse(o.createdAt) > 3 * DAY)) return; settings.set('sync.nudge', toISO(new Date(Date.now() + 120000))); }
export async function due() {
  const at = settings.peek('sync.nudge'), out = []; if (at && !settings.peek('sync.on') && !settings.peek('sync.exported')) out.push({ key: 'sync.first', at, title: '還沒有備份', body: '現在只有這台裝置有。選一個地方放，換手機也找得回來。', icon: 'shield-alert', open: '#/sync' });
  if (settings.peek('sync.on')) { const { places, placesReady, nameOf } = await import('../../sync/index.mjs'); await placesReady(); for (const p of places.peek()) if (p.status?.error && p.status.error.code !== 'offline' && p.status.at) out.push({ key: `sync.stop:${p.id}:${p.status.at}`, at: toISO(new Date(Date.parse(p.status.at) + 3 * DAY)), title: '備份停了三天', body: `「${nameOf(p)}」：${p.status.error.message}`, icon: 'shield-x', open: '#/sync/place/' + p.id }); }
  return out;
}
