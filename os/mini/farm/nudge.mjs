// 每天提醒一次（像素農場和共同寵物共用）。自己開、自己關，只提醒自己。
// 伺服器只排「下一次」：打開小程式的時候才排再下一次，所以沒有回來的人最多收到一則，不會天天被催。
import { h, switchRow, list, chips, field, input } from '../../social/kit.mjs';
import { rpc, prefs, maybe } from '../../social/net.mjs';

const key = (app) => 'nudge:' + app.key + ':' + app.room.id;
/** 下一次是什麼時候：至少三小時以後，剛離開不會馬上響 */
function next(clock) { const [hh, mm] = clock.split(':').map(Number), d = new Date(); d.setHours(hh, mm, 0, 0); while (d.getTime() < Date.now() + 3 * 36e5) d.setDate(d.getDate() + 1); return d; }
const arm = (app, clock) => rpc('mini_nudge', { p_room: app.room.id, p_app: app.key, p_at: clock ? next(clock).toISOString() : null });

export async function nudge(app) {
  let at = await prefs.get(key(app)), pick = at || '20:00', ready = true;
  const put = async (clock) => { const r = await arm(app, clock); ready = r.ready !== false; at = clock; if (clock) pick = clock; await prefs.set(key(app), clock, 0); l.redraw(); };
  const safe = (clock) => put(clock).catch((e) => app.stage.fail(e));
  const l = app.stage.sheet({ title: '每天提醒一次', body: () => [
    list(switchRow({ title: '提醒我來看看', on: !!at, onchange: (v) => put(v ? pick : null) })),
    at ? h('div.farm-when', chips([['08:00', '早上八點'], ['12:30', '中午'], ['20:00', '晚上八點']], pick, safe, { label: '什麼時候' }), field('自己定時間', input({ type: 'time', value: pick, onchange: (t) => /^\d\d:\d\d$/.test(t) && safe(t) }))) : null,
    h('p.so-note', !ready ? '這台裝置還沒打開通知，到「設定」的通知打開之後才會響。' : '只提醒你自己。響過一次之後，等你回來過才會再響。')
  ] });
}
/** 打開小程式的時候叫一次：我來過了，把提醒往後排到下一次 */
nudge.keep = (app) => { const at = prefs.peek(key(app)); if (at) maybe(arm(app, at), null).catch(() => {}); };
