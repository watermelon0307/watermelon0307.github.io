// 旅行聽得懂的話：什麼時候去哪裡玩、行李、這幾天去哪、花了多少；收件箱裡的訂位信。
import { parseWhen } from '../../nl/index.mjs';
import { addDays, diffDays, nowISO, today } from '../../core/time.mjs';
import { oneTrip } from './data.mjs';
import { PURPOSES, readBooking } from './facts.mjs';

const tidy = (s) => String(s || '').replace(/^[\s，,、的]+|[\s，,。！!？?了吧喔啊]+$/g, '').trim(), HAN = { 一: 1, 兩: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const lengthIn = (s) => { const m = /([\d一二兩三四五六七八九十]+)\s*(天|晚|夜|週|個?禮拜|個?星期)/.exec(s); if (!m) return null; const n = +m[1] || HAN[m[1]] || 0; return n ? (m[2] === '天' ? n : /晚|夜/.test(m[2]) ? n + 1 : n * 7) : null; };
/** 「12/24 到 12/28 去京都玩」「下個月去東京五天」「規劃沖繩四天三夜」 */
export function plan(t) {
  const s = t.trim(); if (/[？?]|花了|行李|怎麼去|開會|上班|看醫生|吃飯|聚餐|接|送|改到|改成|延到|延後|提前|提早|挪到|移到|搬到|取消|刪/.test(s) || s.length > 60) return null; const m = /(?:去|飛|到)\s*([\u4e00-\u9fffA-Za-z、和跟]{2,14}?)(?:去)?(?:玩|旅行|旅遊|自由行|度假|出差|露營|滑雪|泡湯|[\d一二兩三四五六七八九十]+\s*(?:天|晚|週|個?禮拜|個?星期)|$)/.exec(s) || /(?:規劃|計畫|安排|排)\s*([\u4e00-\u9fff]{2,10}?)(?:的)?(?:旅行|旅遊|自由行|行程|[\d一二兩三四五六七八九十]+\s*天)/.exec(s), place = m && tidy(m[1].replace(/^(?:一趟|去)/, '')); if (!place || /公司|學校|醫院|超市|銀行|郵局|家$|樓下|健身房/.test(place) || /^(?:今天|明天|後天|大後天|昨天|前天|早上|上午|中午|下午|晚上|(?:這|下|上|本)*(?:個)?(?:週|周|禮拜|星期|月|年)|\d|[一二三四五六七八九十]+(?:點|號|月))/.test(place)) return null; // 目的地不會是日子
  const w = parseWhen(s.replace(m[1], ' '), { now: nowISO() }), days = lengthIn(s), start = w?.range?.from || w?.date || null, end = w?.range?.to && w.range.to !== start ? w.range.to : days && start ? addDays(start, days - 1) : null, trip = /玩|旅行|旅遊|自由行|度假|出差|露營|滑雪|泡湯|規劃|天|夜/.test(s); if (!trip || (start && start < today())) return null;
  // 「下個月」這種一整段的，只當作還沒決定哪天
  const loose = w?.range && diffDays(w.range.from, w.range.to) > 20, kind = PURPOSES.filter((p) => s.includes(p.slice(0, 2)) || (p === '海邊玩水' && /海邊|浮潛|潛水/.test(s))); const known = !loose && start, long = days > 1 || (known && end && end > start) || /旅行|旅遊|自由行|度假|出國|規劃|出差|露營/.test(s);
  // 一天來回、又沒說是旅行的（「明天去台中玩」）排進日程就好，不用開一本旅行
  return { args: { place, ...(known && { start }), ...(known && end ? { end } : days && { days }), ...(kind.length && { purpose: kind }) }, score: !long ? 0.55 : known ? 0.94 : days ? 0.9 : 0.8, ...(known ? {} : { ask: [{ field: 'start', text: '哪天出發？' }] }) };
}
export function pack(t) { const s = t.trim(), add = /行李(?:要|再|多)?(?:加|帶|放)(?:上|個|一個)?\s*(.{1,30})$/.exec(s); if (add) return { args: { add: tidy(add[1]).split(/[、,，和跟]/).map(tidy).filter(Boolean) }, score: 0.92 }; if (!/行李|(?:要|該)帶(?:什麼|哪些)(?:去|出國|出門)?|打包清單/.test(s) || /[買丟]/.test(s)) return null; const m = /(?:去)?([\u4e00-\u9fff]{2,8}?)(?:的)?(?:行李|要帶什麼|該帶什麼)/.exec(s), trip = m && oneTrip(tidy(m[1])); return { args: trip && trip.title !== '' && s.includes(m[1]) && (trip.title.includes(m[1]) || (trip.place || '').includes(m[1])) ? { trip: trip.title } : {}, score: /行李|打包/.test(s) ? 0.92 : 0.78 }; }
export function packed(t) { const m = /^(?:我)?(?:把)?(.{1,20}?)(?:已經)?(?:裝|收|放)(?:進|到|好)(?:行李(?:箱)?)(?:裡)?了?$/.exec(t.trim()); return m ? { args: { done: tidy(m[1]).split(/[、,，和跟]/).map(tidy).filter(Boolean) }, score: 0.9 } : null; }
export function info(t) { const s = t.trim(); if (!/[？?]|哪|什麼|幾天|多久|行程/.test(s) || /花|錢|行李/.test(s)) return null; const m = /([\u4e00-\u9fff]{2,8}?)(?:的)?(?:行程|還有幾天|什麼時候(?:出發|去)?|第[一二三四五六七八九十\d]+天)/.exec(s), trip = m ? oneTrip(tidy(m[1])) : null, asks = /旅行.{0,6}(?:還有幾天|還有多久|什麼時候|行程)|(?:下一?趟|下次)(?:旅行|出國).{0,6}|還有幾天(?:出發|出國|旅行)/.test(s); if (!trip && !asks) return null; const w = parseWhen(s, { now: nowISO() }); return { args: { ...(trip && { trip: trip.title }), ...(w?.date && { date: w.date }) }, score: 0.88 }; }
export function spent(t) { const m = /([\u4e00-\u9fff]{2,8}?)?(?:這趟|那趟|旅行|的)?(?:一共|總共)?花了?多少/.exec(t.trim()), trip = m && (/(?:這趟|旅行)/.test(t) ? oneTrip(tidy((m[1] || '').replace(/這趟|旅行/g, ''))) : m[1] && oneTrip(tidy(m[1]))); return trip ? { args: { trip: trip.title }, score: 0.9 } : null; }
/** 訂位信：看得出航班、車次或入住日才認 */
export function booking(t) { const r = readBooking(t, today()); return r && r.score >= 0.7 ? { args: { text: t.slice(0, 4000) }, score: Math.min(0.97, r.score), why: r.title, brief: [r.title, r.date?.slice(5).replace('-', '/')].filter(Boolean).join('・') } : null; }
