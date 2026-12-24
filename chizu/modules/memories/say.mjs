import { store } from '../../core/store.mjs';
import { addDays, addMonths, isDate, today } from '../../core/time.mjs';
import { parseWhen } from '../../nl/index.mjs';
import { QTY, num } from '../../nl/number.mjs';
import { nlContext } from '../../ai/rules.mjs';
import { dateIn } from '../keepsake/say.mjs';

export function addMemory(text) {
  const t = text.trim(); let m = /^(?:請|幫我|把)*(?:記下(?:一段)?(?:回憶|人生大事)|新增(?:一段)?回憶|存成回憶|寫一段回憶)[：:，,\s]*(.{2,200})$/s.exec(t) || /^(?:請|幫我|把)*(.{2,120}?)(?:存成|記成|放進|加到|放到)(?:我的)?(?:回憶館?|人生地圖)(?:裡|上)?$/s.exec(t); if (!m || /照片|膠囊/.test(m[1])) return null; const body = m[1].replace(/^(?:這件事|這個)$/, '').trim(); if (!body) return null; const date = dateIn(body); return { args: { title: body.split(/[，。,\n]/)[0].slice(0, 60), ...(body.length > 24 && { note: body }), ...(date && { date }), ...(/人生地圖|人生大事/.test(t) && { life: true }) }, score: 0.92 };
}
// ---------- 時光膠囊：要在以後的哪一天打開 ----------
const pad = (n) => String(n).padStart(2, '0'), AFTER = new RegExp(`(${QTY})\\s*(年|個月|個?星期|週|天)(?:之|以)?後`);
/** 紀念冊裡自己的生日（「媽媽的生日」不算）；沒有記過就是空的 */
const myBirthday = () => store.all('anniversary', { archived: false }).find((a) => a.type === 'birthday' && !a.personId && a.date && !a.lunar && /^(?:我的?)?生日$/.test(String(a.title).trim()))?.date || '';
/** 每年這一天，在 from 之後的第一次 */
function nextTime(md, from) { for (let y = +from.slice(0, 4); ; y++) { const d = `${y}-${md}`, ok = isDate(d) ? d : `${y}-02-28`; if (ok > from) return ok; } }
export function openDay(t, now = today()) {
  const m = AFTER.exec(t), half = /半年(?:之|以)?後/.test(t), y = +now.slice(0, 4), later = { 明年: 1, 後年: 2, 大後年: 3 }[/大後年|明年|後年/.exec(t)?.[0]] || 0;
  if (half) return addMonths(now, 6); if (m) { const n = num(m[1]); return m[2] === '年' ? addMonths(now, Math.round(n * 12)) : m[2] === '個月' ? addMonths(now, Math.round(n)) : addDays(now, Math.round(n) * (m[2] === '天' ? 1 : 7)); }
  if (/生日/.test(t)) { const b = myBirthday(); return b ? nextTime(b.slice(5), later ? `${y + later - 1}-12-31` : now) : ''; }
  const full = /((?:20|21)\d\d)\s*[年/.\-]\s*(\d{1,2})\s*[月/.\-]\s*(\d{1,2})/.exec(t); if (full) { const d = `${full[1]}-${pad(full[2])}-${pad(full[3])}`; return isDate(d) ? d : ''; }
  const md = /(\d{1,2})\s*[月/]\s*(\d{1,2})/.exec(t); if (md) return nextTime(`${pad(md[1])}-${pad(md[2])}`, later ? `${y + later - 1}-12-31` : now); if (later) return /今天|這一?天/.test(t) ? addMonths(now, 12 * later) : '';
  const d = parseWhen(t, nlContext())?.date; return d > now ? d : '';
}
const AGO = () => [['半年後', 6], ['一年後', 12], ['三年後', 36], ['十年後', 120]].map(([label, n]) => ({ label, value: addMonths(today(), n) }));
export function yearly(text) {
  const s = text.trim().replace(/^(?:請|麻煩|幫我|我要|我想)+/, '').replace(/[。！!]$/, ''), m = /^(?:做|產生|整理|生成|看看?|打開|給我|算)?\s*(?:一份|一下)?(?:我的?)?\s*(今年|去年|前年|(?:19|20)\d\d\s*年?)?\s*的?\s*(?:年度(?:報告|回顧|總結)|一整年的(?:回顧|報告))$/.exec(s); if (!m) return null;
  const y = +today().slice(0, 4), year = { 去年: y - 1, 前年: y - 2 }[m[1]] || (m[1] && parseInt(m[1], 10)) || 0; return { args: year ? { year } : {}, score: 0.93 };
}
/** 「把這則筆記封進時光膠囊，一年後打開」：封的是整則筆記，不用再問要寫什麼 */
const NOTE = /^(?:請|幫我|麻煩)*(?:把|將)(.{0,40}?(?:筆記|文章))(?:給我)?(?:封|放|裝|存|收|埋|做|變)/;
async function capsuleNote(raw, t, ctx) {
  const when = openDay(t.slice(NOTE.exec(t)[0].length)), { noteArg } = await import('../notes/which.mjs'), r = await noteArg(raw, 'note', ctx, '封'); if (!r) return null;
  return { args: { ...r.args, ...(when && { open_date: when }) }, score: 0.96, ask: [...(r.ask || []), !when && { field: 'open_date', type: 'date', text: '哪天可以打開？', options: AGO() }].filter(Boolean) };
}
export function capsule(text, ctx) {
  const t = text.trim(); if (!/時光膠囊|時間膠囊/.test(t)) return null; const n = NOTE.exec(t); if (n) return capsuleNote(n[1], t, ctx); const m = /[：:]\s*([\s\S]{2,})$/.exec(t), head = m ? t.slice(0, m.index) : t; if (!m && (/[?？嗎呢]$|什麼|怎麼|幾個|哪/.test(t) || !/封|埋|寫|做|存|留|新增|建立|放/.test(t))) return null;
  const when = openDay(head), birthday = /生日/.test(head); return { args: { ...(m && { text: m[1].trim() }), ...(when && { open_date: when }) }, score: 0.96, ask: [!when && { field: 'open_date', type: 'date', text: birthday ? '還不知道你的生日，選一下要在哪天打開' : '哪天可以打開？', ...(!birthday && { options: AGO() }) }, !m && { field: 'text', type: 'text', text: '裡面要寫什麼？封起來之後，到那天才看得到' }].filter(Boolean) };
}
export function lookBack(text) { const t = text.trim(); if (t.length > 40) return null; if (/^(?:去年|前年|往年|那年)的?今天(?:在做什麼|的回憶|呢|？|\?|做了什麼|$)/.test(t)) return { args: { text: t }, score: 0.92 }; const m = /^(?:翻|看|回顧|回想)(?:一下|看)?(.{1,24}?)(?:的)?(?:回憶|回憶錄)$/.exec(t) || /^(?:回憶一下|回顧一下)(.{1,24})$/.exec(t); return m ? { args: { text: m[1].trim() }, score: 0.9 } : null; }
