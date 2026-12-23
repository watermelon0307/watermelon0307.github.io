// 自習室：同一個計時器、誰在座位上、每個人今天幾分鐘。計時怎麼算在 study-model.mjs，這裡只管座位、存分鐘、出聲和通知。
//   room  data { f, r, l, k 幾分鐘幾輪, t0, hold, on, was }，標記 here { from 坐下的時間, until 坐到什麼時候, do 在做什麼 }
//   log   一個人一個月一筆（slot '2026-12'）：data { '23': [分鐘, 輪數], last 算到什麼時候 }
// 一定要成立的事：關掉 App 再回來，座位還在的那段時間照計時器補上，不會多算也不會漏；大家看到的倒數是同一個（用伺服器時間）。
import { rpc, prefs } from '../social/net.mjs';
import { beat, dayOf, earn, ends, monthOf, turn, turnTo, start, pause, resume, stop, skip } from './study-model.mjs';
import { dayKey } from '../social/time.mjs';

const quiet = () => {}, MIN = 60000;
export function desk(app) {
  if (app.desk) return app.desk;
  const s = app.store, subs = new Set(); let phase = '', saving = null, near = false, dead = false;
  const D = app.desk = {
    get room() { return s.list('room', { sort: (a, b) => a.made - b.made })[0] || null; },
    get d() { return D.room?.data || {}; },
    now: () => s.now(),
    turn: () => turn(D.d, s.now()),
    here(p) { const v = D.room?.marks.find((m) => m.k === 'here' && m.p === p)?.v; return v && v.until > s.now() ? v : null; },
    log: (p, month = monthOf(s.now())) => s.list('log', { where: (x) => x.author === p && x.slot === month })[0],
    /** 還沒存進去的分鐘 */
    fresh(p) { const v = D.room?.marks.find((m) => m.k === 'here' && m.p === p)?.v; if (!v) return []; const last = Math.max(v.from || 0, ...s.list('log', { where: (x) => x.author === p }).map((x) => x.data.last || 0)); const to = Math.min(s.now(), v.until); return to > last ? earn(D.d, last, to) : []; },
    today(p) { const k = dayKey(s.now()), saved = D.log(p, k.slice(0, 7))?.data[k.slice(8)]?.[0] || 0; return saved + (D.fresh(p).find((x) => x[0] === k)?.[1] || 0) / MIN; },
    on(fn) { subs.add(fn); return () => subs.delete(fn); },
    get loud() { return prefs.peek('study.sound', true) !== false; }, set loud(v) { prefs.set('study.sound', v); },
    async make() { return D.room || s.add('room', { title: '自習室', data: beat({}) }); },
    async sit(what) { const r = await D.make(), old = D.here(app.me), now = s.now(); if (!old) await D.settle(); const until = D.turn().on && !D.turn().paused ? ends(D.d, now, 4) : now + 60 * MIN; await s.mark(r.id, 'here', { from: old?.from || now, until, ...((what ?? old?.do) && { do: what ?? old.do }) }); },
    async leave() { const r = D.room; if (!r) return; await D.settle(); await s.mark(r.id, 'here', null); bell('off'); },
    /** 開始、暫停、繼續、跳過、結束：先把到現在的分鐘存好，再改計時器 */
    async press(k) {
      const r = await D.make(), fn = { start, pause, resume, stop, skip }[k]; await D.settle(); await s.save(r.id, { data: turnTo(D.d, fn, s.now()) }, { force: true }); phase = key(); near = false;
      if (k !== 'stop') await D.sit(); bell('all'); tell();
    },
    set: async (b) => { const r = await D.make(); await s.save(r.id, { data: b }, { force: true }); },
    /** 把還沒存的分鐘存進這個月 */
    settle() { return (saving = (saving || Promise.resolve()).catch(quiet).then(async () => { const list = D.fresh(app.me).filter((x) => x[1] >= 1000 || x[2]); if (!list.length) return; const v = D.room.marks.find((m) => m.k === 'here' && m.p === app.me)?.v, last = Math.min(s.now(), v.until); await write(list.map(([k, ms, n]) => [k, ms / MIN, n]), last); })); },
    /** 自己補記幾分鐘 */
    add: (key, min) => write([[key, min, 0]], 0)
  };
  async function write(list, last) {
    const months = new Map(); for (const [k, m, n] of list) { const slot = k.slice(0, 7); if (!months.has(slot)) months.set(slot, []); months.get(slot).push([k.slice(8), m, n]); }
    for (const [slot, days] of months) for (let go = 0; go < 2; go++) {
      const old = D.log(app.me, slot), data = {}; for (const [d, m, n] of days) { const o = old?.data[d] || [0, 0]; data[d] = [Math.max(0, Math.min(1440, Math.round((o[0] + m) * 10) / 10)), Math.min(999, o[1] + n)]; } if (last) data.last = last;
      try { if (old) await s.save(old.id, { data }, { force: true }); else await s.add('log', { slot, data }); break; } catch (e) { if (e.code !== 'LINK_ALREADY' || go) throw e; await s.sync(); }   // 另一台裝置先開了這個月
    }
  }
  const bell = (who) => { const r = D.room; if (r && !r.busy) rpc('study_bell', { p_item: r.id, p_who: who }).catch(quiet); };
  const key = () => { const t = D.turn(); return t.on ? t.phase + t.round : ''; }, tell = () => { for (const fn of [...subs]) fn(); };
  async function chime() { if (!D.loud || document.visibilityState !== 'visible') return; try { const m = await import('../social/rings.mjs'); m.play('chime', 'msg', { gain: .9 }); navigator.vibrate?.([80, 60, 80]); } catch { /* 沒有聲音 */ } }
  phase = key();
  const tick = setInterval(() => {
    if (dead) return; const t = D.turn(), k = key(), mine = D.here(app.me);
    if (t.on && !t.paused && mine && document.visibilityState === 'visible' && t.left < 12000 && !near) { near = true; bell('off'); }   // 我正看著：這一次用畫面和聲音就好
    if (k !== phase) { const real = phase && k && t.past < 4000; phase = k; near = false; if (mine && k) { D.settle().then(() => D.sit()).catch(quiet); if (real) { chime(); bell('me'); } } tell(); }
    subs.forEach((fn) => fn(t));
  }, 500), five = setInterval(() => { if (D.here(app.me)) D.settle().catch(quiet); }, 5 * MIN);
  const flip = () => { if (document.visibilityState === 'visible') { s.sync?.(); if (D.here(app.me)) D.settle().catch(quiet); } else if (D.here(app.me) && near) bell('me'); };
  document.addEventListener('visibilitychange', flip); app.on(() => { dead = true; clearInterval(tick); clearInterval(five); document.removeEventListener('visibilitychange', flip); if (near) bell('me'); });
  D.settle().catch(quiet); return D;
}
export const rung = () => import('../social/rings.mjs').then((m) => m.unlock()).catch(quiet);
export { dayOf };
