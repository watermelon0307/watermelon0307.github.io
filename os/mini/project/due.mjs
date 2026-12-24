// 期限提醒：把有期限、還沒做完的卡片放進共同日程，當天早上由伺服器通知負責的人（App 關著也會響）。
// 一張卡片永遠對到同一筆日程；做完、拿掉期限、刪掉卡片，日程那一筆也跟著收掉。
// 卡片記著日程裡現在寫的是什麼（data.ev：d 哪天、w 誰、t 名稱、by 誰放的），對不上就補。群組裡日程只有放的人能改，所以別人改了期限，要等他下次打開才會跟著改。
import { toCalendar, offCalendar } from '../shelf/plan.mjs';
import { pool, gently } from '../table/pace.mjs';
const MORNING = -540;   // 那天早上 9 點
const waits = new Map();
export function ringer(ctx) {
  const { app, plan } = ctx, s = app.store, key = (id) => 'card:' + id;
  const wish = (x) => { const p = plan.p, d = plan.end(x); return p?.data.ring && p.state !== 'shut' && d && !plan.done(x) ? { d, w: x.duty || null, t: x.title } : null; };
  const fits = (x) => { const a = wish(x), b = x.data.ev; return a ? !!b && b.d === a.d && (b.w || null) === a.w && b.t === a.t : !b; };
  async function run(id, { again = false, quiet = false } = {}) {
    const x = s.get(id); if (!x || (!again && fits(x))) return; const a = wish(x), p = plan.p;
    const ok = await gently(() => (a ? toCalendar(app, key(id), { title: a.t, body: '專案「' + p.title + '」的卡片', day: a.d, who: a.w ? [a.w] : null, remind: [MORNING] }) : offCalendar(app, key(id)).catch((e) => { if (e.code !== 'LINK_GONE') throw e; })));
    if (ok === false) { if (!quiet) app.toast('日程裡那一天是別人放的，他下次打開這個專案就會跟著改。'); return; }
    if (s.get(id)) await s.save(id, { data: { ev: a ? { ...a, by: x.data.ev?.by || app.me } : null } }, { force: true });
  }
  const hush = (e) => { if (!['LINK_GONE', 'LINK_DENIED', 'NET'].includes(e.code)) console.warn('[mini] 日程沒有放進去', e.code || e.message); };
  return {
    /** 這張卡片的期限、負責的人、做完了沒有變。again：剛從刪掉的地方救回來，日程那一筆要重放 */
    touch(id, again = false) { clearTimeout(waits.get(id)); waits.set(id, setTimeout(() => { waits.delete(id); run(id, { again }).catch(hush); }, 700)); },
    /** 卡片要刪掉了：日程先收 */
    off(x) { if (x.data.ev) offCalendar(app, key(x.id)).catch(() => {}); },
    /** 整個專案的開關剛剛換過，或整個專案剛救回來 */
    all: (again = false) => pool(plan.cards.filter((x) => (again ? wish(x) : !fits(x))), 2, (x) => run(x.id, { again })),
    /** 上次沒來得及放的、別人改了我放的那幾張：悄悄補上 */
    mend() { const l = plan.cards.filter((x) => !fits(x) && (!x.data.ev || x.data.ev.by === app.me || app.lead || app.room.direct)); if (l.length) pool(l.slice(0, 30), 1, (x) => run(x.id, { quiet: true })).catch(hush); }
  };
}
