// 投票的算法：現在幾票、誰投了、結束了沒。沒有 DOM。
//   投票 x.data：options [{ t:字, w:觀影清單的編號, u:誰加的, off:收起來 }] · many 多選 · rank 排序 · secret 匿名 · add 大家可以加選項
//     until 截止（ISO）· club { at, len, place, tz } 每週觀影會 · sum 排序的分數 · win 選出來的 · n 幾個人投 · event／film 結算之後放進哪裡
//   我投的是標記 vote：{ o:[選項的位置] }，排序的照先後。匿名的伺服器只給票數（x.hush.vote），看不到是誰。
import { left } from '../social/time.mjs';
export const until = (x) => (x.data?.until ? Date.parse(x.data.until) : null);
export const closed = (x, now = Date.now()) => x.state === 'closed' || (until(x) != null && until(x) <= now);
export const options = (x) => (x.data?.options || []).map((o, i) => ({ ...o, i })).filter((o) => !o.off);
export const mine = (x, me) => (x.hush?.vote ? x.hush.vote.mine?.o : (x.marks || []).find((m) => m.k === 'vote' && m.p === me)?.v?.o) || [];
const votes = (x) => (x.marks || []).filter((m) => m.k === 'vote');
export const people = (x) => x.hush?.vote?.n ?? votes(x).length;
/** 每個選項的票數（排序＝分數） */
export function counts(x) {
  const n = {}; if (x.data.rank) { for (const o of options(x)) n[o.i] = x.data.sum?.[o.i] || 0; return n; }
  const t = x.hush?.vote ? x.hush.vote.tally || {} : null; for (const o of options(x)) n[o.i] = t ? +t[o.i] || 0 : votes(x).filter((m) => m.v?.o?.includes(o.i)).length;
  return n;
}
export const voters = (x, i) => (x.hush?.vote ? [] : votes(x).filter((m) => m.v?.o?.includes(i)).map((m) => m.p));
/** 單選・匿名・還有 2 小時 */
export const about = (x) => [x.data.club ? '觀影會' : x.data.rank ? '排序' : x.data.many ? '多選' : '單選', x.data.secret ? '匿名' : '記名', closed(x) ? '已結束' : until(x) ? left(until(x)) : ''].filter(Boolean).join('・');
/** 點一下選項之後變成什麼 */
export const toggled = (x, now, i) => (now.includes(i) ? now.filter((k) => k !== i) : x.data.many || x.data.rank ? [...now, i] : [i]);
