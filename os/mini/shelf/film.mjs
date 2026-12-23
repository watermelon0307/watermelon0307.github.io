// 觀影清單的資料：一部片子（film）、每個人的分數（review）、散場之後的話（note）。
//   film.data   t 'series'＝影集 · y 年份 · by 導演 · min 片長 · at 哪裡看 · alt 原文片名 · pic 海報照片 · art 換到第幾張畫的海報
//               on time place 排在哪一天 · cal 日曆那一筆 · day with 一起看的那天、有誰 · was 以前看過的日子 · show 是從「一起看」哪一場來的
//   marks       want 想看 · seen { d } 我自己看過（{ no: 1 }＝那天我沒去）
//   review      一人一份，body 短評，data.r 1–10、data.s 剪票鉗的形狀、data.peek 先翻開看過別人的。伺服器在我交出自己的之前不會送出別人的內容
// 別的小程式（一起看）用 fileFilm() 把看完的片子收進來，不用打開觀影清單。
import { rpc, pid } from '../../social/net.mjs';
import { marks, myMark } from '../store.mjs';
import { kin } from './base.mjs';

/** 同一部片子的寫法：去掉標點、空白、大小寫的差別 */
export const same = (title) => String(title || '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
export const filmId = (room, title) => kin(room, 'film', same(title));
export const reviewId = (film, who) => kin(film, who, 'review');

/** 看過這部的人 */
export function seenBy(x, people) {
  const no = new Set(marks(x, 'seen').filter((m) => m.v?.no).map((m) => m.p)), all = new Set([...(x.data.day ? x.data.with || [] : []), ...marks(x, 'seen').filter((m) => !m.v?.no).map((m) => m.p)]);
  return (people || [...all]).filter((p) => all.has(p) && !no.has(p));
}
export const iSaw = (x, me = pid()) => seenBy(x, [me]).length > 0;
/** 我哪一天看的 */
export const sawOn = (x, me = pid()) => (x.data.day && (x.data.with || []).includes(me) ? x.data.day : myMark(x, 'seen', me)?.d || '');
export const wants = (x) => marks(x, 'want').map((m) => m.p);
/** 排好了、還沒看 */
export const planned = (x) => !!x.data.on;
/** 這部片子在月曆上的那一天：看的那天，或排的那天 */
export const dayOf = (x) => x.data.day || x.data.on || '';
/** 每一次一起看的日子 */
export const days = (x) => [...(x.data.was || []), x.data.day].filter(Boolean);
/** 「小津安二郎 1953 136 分」裡的每一段；空的不出現 */
export const facts = (d) => [d.by, d.y, d.min && d.min + ' 分', d.t === 'series' && '影集'].filter(Boolean);
/** 平均分數；沒有就 null */
export const mean = (l) => (l.length ? l.reduce((a, r) => a + r.data.r, 0) / l.length : null);
export const one = (n) => (Math.round(n * 10) / 10).toString();

/**
 * 把看完的片子收進這個聊天室的觀影清單（給「一起看」用）。已經有同一部就補上這次的日子，不會變成兩筆。
 * fileFilm(room, { title, show, year, by, minutes, day:'2026-12-23', people:[id…], rating:1–10, say }) → 片子的 id
 */
export async function fileFilm(room, o) {
  const title = String(o.title || '').replace(/\s+/g, ' ').trim().slice(0, 120); if (!title) throw new Error('要有片名才能收進片單。');
  let id = filmId(room, title), old = (await rpc('mini_get', { p_ids: [id] })).items.find((x) => !x.gone), r;
  const data = { by: o.by || undefined, y: o.year ? String(o.year) : undefined, min: o.minutes || undefined, show: o.show || undefined, day: o.day, with: o.people, on: null, time: null, place: null };
  const put = (ver) => rpc('mini_put', { p_room: room, p_app: 'watch', p_kind: 'film', p_id: id, p_item: ver ? { data } : { title, data }, p_ver: ver });
  if (old) { if (old.data.day && old.data.day !== o.day) data.was = [...(old.data.was || []), old.data.day].slice(-12); for (const k of ['by', 'y', 'min']) if (old.data[k]) delete data[k]; r = await put(old.ver); if (r.conflict) r = await put(r.item.ver); }
  else try { r = await put(null); if (r.again) r = await put(r.item.ver); } catch (e) { if (e.code !== 'LINK_GONE') throw e; id = crypto.randomUUID(); r = await put(null); }
  if (o.rating) await rpc('mini_put', { p_room: room, p_app: 'watch', p_kind: 'review', p_id: reviewId(id, pid()), p_item: { parent: id, body: String(o.say || '').slice(0, 1000), data: { r: Math.min(10, Math.max(1, Math.round(o.rating))) } }, p_ver: null }).catch((e) => { if (e.code !== 'LINK_ALREADY') throw e; });
  return id;
}
