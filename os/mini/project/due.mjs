// 期限提醒：把有期限、還沒做完的卡片放進共同日程，當天早上由伺服器通知負責的人（App 關著也會響）。
// 一張卡片永遠對到同一筆日程；做完、拿掉期限、刪掉卡片，日程那一筆也跟著收掉。
import { toCalendar, offCalendar } from '../shelf/plan.mjs';
import { pool, gently } from '../table/pace.mjs';
const MORNING = -540;   // 那天早上 9 點
const waits = new Map();
export function ringer(ctx) {
  const { app, plan } = ctx, s = app.store, key = (id) => 'card:' + id;
  async function run(id) {
    const x = s.get(id), p = plan.p, day = x && plan.end(x), want = !!(p?.data.ring && x && day && !plan.done(x) && p.state !== 'shut'); if (!want && !x?.data.ev && x) return;
    const ok = await gently(() => (want ? toCalendar(app, key(id), { title: x.title, body: '專案「' + p.title + '」的卡片', day, who: x.duty ? [x.duty] : null, remind: [MORNING] }) : offCalendar(app, key(id))));
    if (ok === false) { app.toast('共同日程裡的那一天是別人放的，請他改一下。'); return; } const now = s.get(id); if (now && !!now.data.ev !== want) await s.save(id, { data: { ev: want ? 1 : null } }, { force: true });
  }
  return {
    /** 這張卡片的期限、負責的人、做完了沒有變 */
    touch(id) { clearTimeout(waits.get(id)); waits.set(id, setTimeout(() => { waits.delete(id); run(id).catch((e) => { if (e.code !== 'LINK_GONE' && e.code !== 'NET') console.warn('[mini] 日程沒有放進去', e.code || e.message); }); }, 700)); },
    /** 卡片要刪掉了：日程先收 */
    off(x) { if (x.data.ev) offCalendar(app, key(x.id)).catch(() => {}); },
    /** 整個專案的開關剛剛換過 */
    all() { return pool(plan.cards.filter((x) => x.data.ev || (x.due && !plan.done(x))), 2, (x) => run(x.id)); }
  };
}
