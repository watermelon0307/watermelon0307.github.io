// 旅行聽得懂的話：什麼時候去哪裡玩、行李、這幾天去哪、花了多少；收件箱裡的訂位信。
import { parseWhen } from '../../nl/index.mjs';
import { num } from '../../nl/number.mjs';
import { addDays, diffDays, nowISO, today } from '../../core/time.mjs';
import { oneTrip } from './data.mjs';
import { PURPOSES, readBooking } from './facts.mjs';

const tidy = (s) => String(s || '').replace(/^[\s，,、的]+|[\s，,。！!？?了吧喔啊]+$/g, '').trim();
const NUM = '(?:\\d{1,2}|[一二兩三四五六七八九十]+)', WEEK = '(?:週(?!末)|個?禮拜|個?星期(?![一二三四五六日天]))', LONG = new RegExp(`(${NUM})\\s*(天|日(?=遊|的|\\s|$)|晚|夜|${WEEK})(?:\\s*${NUM}\\s*[晚夜])?(?:遊(?!客|樂))?`);
const lengthIn = (s) => { const m = LONG.exec(s), n = m && num(m[1]); return !n ? null : /天|日/.test(m[2]) ? n : /晚|夜/.test(m[2]) ? n + 1 : n * 7; };
const TRIP = '(?:小?旅行|旅遊|之旅|自由行|度假|出差|露營|滑雪|泡湯|行程)', NOT_TRIP = /開會|上班|看醫生|吃飯|聚餐|接|送|花了|行李|怎麼去|改到|改成|延到|延後|提前|提早|挪到|移到|搬到|取消|刪|去年|前年|上個?月|上週|昨天|[去玩住待]了|(?:旅行|旅遊|行程)的?(?:預算|照片|相片|影片|心得|筆記|文章|日記|回憶|清單|花費|保險)/;
const NOT_PLACE = /公司|學校|醫院|超市|銀行|郵局|家$|樓下|健身房|計畫|讀書|考試|專案|工作|課程|會議|活動|報告|時程|進度|功課|複習|減肥|運動|菜單|飲食|日程/;
// 目的地不會是日子、長短、一趟：先從句子裡拿掉，剩下的才是地名
const DAYS = new RegExp(`(?:\\d{1,2}\\s*[/月]\\s*\\d{1,2}\\s*[日號]?(?:\\s*(?:到|至|~|～|-|–)\\s*(?:\\d{1,2}\\s*[/月]\\s*)?\\d{1,2}\\s*[日號]?)?|(?:今年|明年|後年)?(?:的)?(?:${NUM}月(?:底|初|中旬?|份)?|春天|夏天|秋天|冬天|春假|寒假|暑假|過年|春節|連假|年底|月底)|今天|明天|大?後天|(?:這|下下?|上)?個?(?:週末|周末|月|${WEEK}[一二三四五六日天]?|周[一二三四五六日])|下個?月|明年|後年)(?:的|時|期間)?`, 'g');
const placeOnly = (s) => s.replace(new RegExp(LONG.source, 'g'), ' ').replace(DAYS, ' ').replace(/(?:[一兩二三]\s*)?[趟次場](?:的)?|一個(?!人)/g, ' ').replace(/\s*的\s*(?=\s|$)|(^|\s)的/g, '$1').replace(/\s+/g, ' ');
// 「沖繩四天三夜」「京都五日遊」：沒說「去」也是旅行。天比夜多一才算，「加班三天三夜」是在說很久
const STAY = new RegExp(`^([\\u4e00-\\u9fffA-Za-z]{2,8}?)\\s*(${NUM})\\s*(?:天\\s*(${NUM})\\s*[夜晚]|日遊)(?:的?(?:旅行|旅遊|行程))?$`), NOT_STAY = new RegExp(`${TRIP}|[燒病痛睡醒忙累雨帶跟和陪找約想要]|加班|熬夜|停電|住院|集訓|營|隊`);
function stayIn(s) { const m = STAY.exec(s.replace(DAYS, ' ').trim()); return m && (!m[3] || num(m[2]) === num(m[3]) + 1) && !NOT_STAY.test(m[1]) ? m[1] : null; }
function placeIn(s) {
  const t = placeOnly(s), P = '([\\u4e00-\\u9fffA-Za-z、和跟]{2,14}?)', m = new RegExp(`(?:去|飛|前往|到(?!\\s*去))\\s*${P}(?:去)?(?:玩|走走|\\s|[，,]|$|的?${TRIP})`).exec(t) || new RegExp(`(?:規劃|計畫|安排|籌備|排)(?:一下|個)?\\s*${P}\\s*(?:的)?(?:${TRIP}|玩|\\s|[，,]|$)`).exec(t), name = m && tidy(m[1]);
  return name && !new RegExp(`^${TRIP}$`).test(name) ? name : stayIn(s);
}
// 說得出是哪一種旅行、沒說去哪：畢業旅行、蜜月旅行、員工旅遊
const NAMED = /((?:畢業|蜜月|員工|公司|家族|家庭|親子|環島|環球|姊妹|閨密|班級|生日|跨年)(?:旅行|旅遊))/;
/** 「12/24 到 12/28 去京都玩」「下個月去東京五天」「規劃沖繩四天三夜」「幫我規劃三天的京都旅行，1/15 出發」 */
export function plan(t) {
  const s = t.trim(); if (/[？?]/.test(s) || NOT_TRIP.test(s) || s.length > 60) return null;
  const asks = /規劃|計畫|安排|籌備/.test(s) && new RegExp(`${TRIP}|日遊`).test(s), named = asks && NAMED.exec(s)?.[1], place = named ? null : placeIn(s); if (place ? NOT_PLACE.test(place) : !named && !(asks && /旅行|旅遊|自由行/.test(s))) return null;
  const w = parseWhen(place ? s.replace(place, ' ') : s, { now: nowISO() }), days = lengthIn(s), start = w?.range?.from || w?.date || null, end = w?.range?.to && w.range.to !== start ? w.range.to : days && start ? addDays(start, days - 1) : null, trip = new RegExp(`玩|日遊|${TRIP}`).test(s) || days > 0; if (!trip || (start && start < today())) return null;
  // 「下個月」這種一整段的，只當作還沒決定哪天
  const loose = w?.range && diffDays(w.range.from, w.range.to) > 20, kind = PURPOSES.filter((p) => s.includes(p.slice(0, 2)) || (p === '海邊玩水' && /海邊|浮潛|潛水/.test(s))), known = !loose && start, long = days > 1 || (known && end && end > start) || /旅行|旅遊|自由行|度假|出國|規劃|出差|露營/.test(s);
  const ask = [...(place ? [] : [{ field: 'place', type: 'text', text: '要去哪裡？' }]), ...(known ? [] : [{ field: 'start', type: 'date', text: '哪天出發？' }])];
  // 一天來回、又沒說是旅行的（「明天去台中玩」）排進日程就好，不用開一本旅行
  return { args: { ...(place && { place }), ...(named && { title: named }), ...(known && { start }), ...(known && end ? { end } : days && { days }), ...(kind.length && { purpose: kind }) }, score: !long ? 0.55 : !place ? 0.88 : known ? 0.94 : days ? 0.9 : 0.8, ...(ask.length && { ask }) };
}
export function pack(t) { const s = t.trim(), add = /行李(?:要|再|多)?(?:加|帶|放)(?:上|個|一個)?\s*(.{1,30})$/.exec(s); if (add) return { args: { add: tidy(add[1]).split(/[、,，和跟]/).map(tidy).filter(Boolean) }, score: 0.92 }; if (!/行李|(?:要|該)帶(?:什麼|哪些)(?:去|出國|出門)?|打包清單/.test(s) || /[買丟]/.test(s)) return null; const m = /(?:去)?([\u4e00-\u9fff]{2,8}?)(?:的)?(?:行李|要帶什麼|該帶什麼)/.exec(s), trip = m && oneTrip(tidy(m[1])); return { args: trip && trip.title !== '' && s.includes(m[1]) && (trip.title.includes(m[1]) || (trip.place || '').includes(m[1])) ? { trip: trip.title } : {}, score: /行李|打包/.test(s) ? 0.92 : 0.78 }; }
export function packed(t) { const m = /^(?:我)?(?:把)?(.{1,20}?)(?:已經)?(?:裝|收|放)(?:進|到|好)(?:行李(?:箱)?)(?:裡)?了?$/.exec(t.trim()); return m ? { args: { done: tidy(m[1]).split(/[、,，和跟]/).map(tidy).filter(Boolean) }, score: 0.9 } : null; }
export function info(t) { const s = t.trim(); if (!/[？?]|哪|什麼|幾天|多久|行程/.test(s) || /花|錢|行李/.test(s)) return null; const m = /([\u4e00-\u9fff]{2,8}?)(?:的)?(?:行程|還有幾天|什麼時候(?:出發|去)?|第[一二三四五六七八九十\d]+天)/.exec(s), trip = m ? oneTrip(tidy(m[1])) : null, asks = /旅行.{0,6}(?:還有幾天|還有多久|什麼時候|行程)|(?:下一?趟|下次)(?:旅行|出國).{0,6}|還有幾天(?:出發|出國|旅行)/.test(s); if (!trip && !asks) return null; const w = parseWhen(s, { now: nowISO() }); return { args: { ...(trip && { trip: trip.title }), ...(w?.date && { date: w.date }) }, score: 0.88 }; }
export function spent(t) { const m = /([\u4e00-\u9fff]{2,8}?)?(?:這趟|那趟|旅行|的)?(?:一共|總共)?花了?多少/.exec(t.trim()), trip = m && (/(?:這趟|旅行)/.test(t) ? oneTrip(tidy((m[1] || '').replace(/這趟|旅行/g, ''))) : m[1] && oneTrip(tidy(m[1]))); return trip ? { args: { trip: trip.title }, score: 0.9 } : null; }
/** 訂位信：看得出航班、車次或入住日才認 */
export function booking(t) { const r = readBooking(t, today()); return r && r.score >= 0.7 ? { args: { text: t.slice(0, 4000) }, score: Math.min(0.97, r.score), why: r.title, brief: [r.title, r.date?.slice(5).replace('-', '/')].filter(Boolean).join('・') } : null; }
