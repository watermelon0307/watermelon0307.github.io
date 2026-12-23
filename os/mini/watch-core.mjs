// 觀影清單的規則：誰看到哪、算哪一堆、哪一則會被雷。只有計算，不碰畫面。測試在 tools/social-test/mini-trips.test.mjs。
//   film  title · body 推薦的話 · state ''|'done' · data { type:'movie'|'show', eps 集數（不知道就沒有）, year, cover, pace（見 pace.mjs）, done 哪天一起看完 }
//         標記 want 想看 · at { e 補到第幾集 } · seen { d 哪天 }（看完才放） · score { n 1–10, t 一句話 }
//   note  感想：parent＝film、body、data.e 寫到第幾集（沒有＝整部）
// 一定要成立的事：還沒看到那裡，就不把那一則的內容放進畫面；自己按「看」才給。
export const val = (x, kind, p) => (x?.marks || []).find((m) => m.k === kind && m.p === p)?.v ?? null;
export const isShow = (x) => x.data.type === 'show';
export const seen = (x, p) => val(x, 'seen', p) != null || val(x, 'score', p) != null;
/** 這個人補到第幾集；看完就是最後一集 */
export const ep = (x, p) => (seen(x, p) ? x.data.eps || Math.max(1, val(x, 'at', p)?.e || 0) : Math.max(0, val(x, 'at', p)?.e || 0));
/** 對我來說在哪一堆：want 想看、now 在看、done 看完 */
export function pile(x, me, direct) {
  if (seen(x, me) || (x.state === 'done' && (direct || x.data.from === 'cinema'))) return 'done';
  return ep(x, me) > 0 || x.data.pace || (direct && (x.marks || []).some((m) => m.k === 'at' && m.v?.e > 0)) ? 'now' : 'want';
}
/** 這則感想現在會不會雷到我 */
export const spoils = (x, note, me) => note.author !== me && !seen(x, me) && (note.data.e ? note.data.e > ep(x, me) : true);
/** 抽一部：越多人想看的越容易抽到，剛抽過的先不要 */
export function draw(list, skip = new Set(), rand = Math.random) {
  const pool = list.filter((x) => !skip.has(x.id)), all = pool.length ? pool : list, w = all.map((x) => 1 + (x.marks || []).filter((m) => m.k === 'want').length); if (!all.length) return null;
  let n = rand() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < all.length; i++) if ((n -= w[i]) < 0) return all[i]; return all[all.length - 1];
}
export const average = (x) => { const r = (x.marks || []).filter((m) => m.k === 'score' && m.v?.n).map((m) => m.v.n); return r.length ? Math.round((r.reduce((a, b) => a + b, 0) / r.length) * 10) / 10 : null; };
