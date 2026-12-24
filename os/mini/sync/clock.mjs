// 大家共用的時鐘：伺服器現在幾毫秒。一起聽、一起看、直播都靠它對時。
// 每次跟伺服器說話都順便量一次（來回時間越短越準），所以兩支手機的時間差幾分鐘也沒關係。
import { rpc } from '../../social/net.mjs';

const mono = () => performance.timeOrigin + performance.now();   // 使用者改手機時間也不會跳
let best = null;   // { off, rtt, at }
export const stamp = mono;
/** 送出前、伺服器說的時間、收到後 */
export function sample(t0, server, t1) {
  if (!(server > 0) || t1 < t0) return; const rtt = t1 - t0, off = server - (t0 + t1) / 2;
  if (!best || rtt <= best.rtt * 1.15 + 4 || t1 - best.at > 240000 || Math.abs(off - best.off) > rtt / 2 + best.rtt / 2 + 40) best = { off, rtt, at: t1 };
}
export const now = () => mono() + (best ? best.off : Date.now() - mono());
export const known = () => !!best;
/** 專門量幾次：剛加入、手機睡醒的時候 */
export async function ping(times = 3) {
  for (let i = 0; i < times; i++) { const t0 = mono(); let r; try { r = await rpc('mini_get', { p_ids: [] }); } catch { return best; } sample(t0, Date.parse(r.now), mono()); }
  return best;
}
/** 睡醒之後 performance.now() 可能停過：舊的不能信 */
export function forget() { best = null; }
