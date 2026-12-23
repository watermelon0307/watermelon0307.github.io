// 在場：誰也開著同一份（表格、參考板、專案），手上正在動什麼。
//
//   const live = here(app, boardId); v.on(live.stop);
//   live.say({ pins: [[id, 120, 40]] });   // 節流後送出；say(null)＝手上沒東西了
//   live.people();                         // [{ id, v, at }]：不含自己、已經離開的不算
//
// 記在那一份東西的 here 標記上（規則表要有 here），伺服器只叫醒也在看的人，所以拖曳時不會吵到整個群組。
// 這只是提示：真正的位置、內容一律另外用 store 存。連不上、舊伺服器、只能看的時候安靜地不送。
import { rpc, pid, hidden } from '../social/net.mjs';
import { locked } from './parts.mjs';

const BEAT = 45000, KEEP = 18000, FRESH = 100000, HOLD = 60000;   // 伺服器：同樣的值 40 秒內不算變更，所以報到要比 40 秒長
export function here(app, id, { every = 450 } = {}) {
  let value = null, sent = null, at = 0, t = 0, beat = 0, stale = 0, dead = false, busy = false, n = 0;
  const s = app.store, off = () => dead || locked(app);
  const plan = (ms) => { clearTimeout(t); t = setTimeout(send, ms); };
  async function send() {
    clearTimeout(t); t = 0; if (off() || busy) return;
    if (!s.items.has(id)) { plan(1500); return; }   // 剛新增，伺服器還沒有
    const v = value || {}, key = JSON.stringify(v); busy = true; at = Date.now();
    try { await rpc('mini_here', { p_item: id, p_value: v }); sent = key; } catch (e) { busy = false; if (e.code === 'LINK_RATE' || e.code === 'NET') { plan(8000); return; } dead = true; }
    busy = false; if (!dead && JSON.stringify(value || {}) !== sent) plan(Math.max(0, every - (Date.now() - at)));
  }
  const tick = () => { const gap = Date.now() - at; if (hidden() || off() || gap < (value ? KEEP : BEAT)) return; if (value) value = { ...value, n: ++n }; send(); };   // 一直拿著沒動：換個數字，讓別人知道還在手上
  beat = setInterval(tick, 5000); send();
  return {
    say(v) { value = v && Object.keys(v).length ? v : null; if (!t && !busy) plan(Math.max(0, every - (Date.now() - at))); },
    /** 現在也在看的人。v 是他手上的東西；拿著超過一分鐘沒動靜就當作放下了 */
    people() {
      const now = s.now(), out = []; let next = Infinity;
      for (const m of s.get(id)?.marks || []) { if (m.k !== 'here' || m.p === pid() || now - m.at > FRESH) continue; const held = Object.keys(m.v || {}).length > 0 && now - m.at < HOLD; out.push({ id: m.p, v: held ? m.v : {}, at: m.at }); next = Math.min(next, m.at + (held ? HOLD : FRESH) - now); }
      clearTimeout(stale); if (next < Infinity && !dead) stale = setTimeout(() => { for (const f of [...s.subs]) f(); }, next + 300);
      return out;
    },
    stop() { const said = sent !== null; dead = true; clearTimeout(t); clearTimeout(stale); clearInterval(beat); if (said && !locked(app)) rpc('mini_here', { p_item: id, p_value: null }).catch(() => {}); }
  };
}
