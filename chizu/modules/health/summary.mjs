// 健康紀錄的摘要：畫面、小工具、給芝芝看的資料、給醫生看的一頁共用同一份算法。只敘述，不評價。
import { addDays, daysOf, fmtDuration, fmtShort, timeOf, today } from '../../core/time.mjs';
import { averages, asleep, clock, pos, qualityName } from './night.mjs';
import { gaps, nameOf, usualLength } from './cycle.mjs';
import { MEASURES, TYPES, oddMeasure, shown, withUnit } from './measures.mjs';
import { activeMeds, between, cycleDay, daysLeft, drank, guessNext, lastOf, listOf, nextVisit, nightOn, periods, prefs } from './data.mjs';

export const span = (days, end = today()) => [addDays(end, 1 - days), end];
export const usualTimes = (a) => `多半 ${clock(a.start)} 睡、${clock(a.end)} 醒`;
export const estText = (r) => (r.from === r.to ? fmtShort(r.from) : `${fmtShort(r.from)} – ${fmtShort(r.to)}`);
export function waterDays(days) { const [a, b] = span(days); return daysOf(a, b).map((date) => ({ date, value: drank(date) || null })); }
export const nights = (from, to) => between('sleep', from, to);

export function cycleLine(now = today()) {
  const g = guessNext(now), c = prefs().cycle, n = cycleDay(now), last = lastOf('period');
  if (c.mode === 'pregnant') return '懷孕中，不推估'; if (c.mode === 'stopped') return '停經，不推估'; if (!last) return '還沒有紀錄'; const day = n <= 90 ? `第 ${n} 天` : `上次 ${fmtShort(last.date)}`;
  return g.ok ? `${day}，推估下次 ${g.late ? '已經過了範圍' : estText(g.next)}` : g.why === 'few' ? `${day}，再記 ${g.need} 次就能推估` : day;
}
// 給芝芝的資料。area 有開才會走到這裡；欄位用中文，模型不用猜
const PART = {
  water: (days) => { const l = waterDays(days).filter((d) => d.value), avg = l.length ? Math.round(l.reduce((s, d) => s + d.value, 0) / l.length) : 0; return { line: days === 1 ? `今天喝了 ${drank().toLocaleString('en-US')} ml` : l.length ? `最近 ${days} 天記了 ${l.length} 天，平均一天 ${avg.toLocaleString('en-US')} ml` : `最近 ${days} 天沒有喝水紀錄`, data: { 今天ml: drank(), 目標ml: prefs().goal || undefined, 每天: l } }; },
  sleep: (days) => { const l = nights(...span(days)), a = averages(l), one = days === 1 && nightOn(today()); return { line: one ? `昨晚 ${timeOf(one.start)} 睡、${timeOf(one.end)} 醒，${fmtDuration(asleep(one))}` : a ? `最近 ${days} 天記了 ${a.n} 晚，平均睡 ${fmtDuration(a.sleep)}，${usualTimes(a)}` : days === 1 ? '昨晚的睡眠還沒記' : `最近 ${days} 天沒有睡眠紀錄`, data: l.slice(-31).map((r) => ({ 日期: r.date, 睡著: timeOf(r.start), 醒來: timeOf(r.end), 分鐘: asleep(r), 品質: qualityName(r.quality) || undefined, 中途醒來: r.wakes || undefined, 標記: r.marks?.length ? r.marks : undefined })) }; },
  cycle: () => { const g = guessNext(), l = periods(); return { line: '週期：' + cycleLine() + (g.ok ? '（只是推估，不是醫療判斷）' : ''), data: { 最近幾次開始: l.slice(-6).map((p) => p.date), 間隔天數: gaps(l).slice(-6).map((x) => x.days), 平常幾天: l.length ? usualLength(l) : undefined, 推估下次: g.ok && !g.late ? g.next : undefined } }; },
  visits: () => { const v = nextVisit(), m = activeMeds(); return { line: [v ? `下次看診 ${fmtShort(v.date)}${v.time ? ' ' + v.time : ''}${v.name ? '（' + v.name + '）' : ''}` : '沒有排好的看診', m.length ? `正在吃 ${m.length} 種藥` : ''].filter(Boolean).join('，'), data: { 下次看診: v && { 日期: v.date, 時間: v.time, 名稱: v.name, 症狀: v.signs.map((s) => s.text + (s.since ? `（${s.since} 開始）` : '')), 想問: v.asks.filter((x) => !x.done).map((x) => x.text) }, 用藥: m.map((x) => ({ 名稱: x.name, 吃法: x.dose, 時間: x.times, 剩幾天: daysLeft(x) ?? undefined })), 過敏: listOf('allergy').map((x) => x.name), 病史: listOf('illness').map((x) => x.name) } }; }
};
export function measurePart(type, days) { const l = between(type, ...span(days)), last = lastOf(type), o = oddMeasure(type, listOf(type)); return { line: last ? `${MEASURES[type].name} ${withUnit(type, last)}（${fmtShort(last.date)}）${o ? '，' + o.usual : ''}` : `還沒有${MEASURES[type].name}紀錄`, data: l.slice(-60).map((x) => ({ 日期: x.date, 數值: shown(type, x), 備註: x.note || undefined })) }; }
export function part(what, days) { return MEASURES[what] ? measurePart(what, days) : PART[what](days); }
export const PARTS = ['water', 'sleep', 'cycle', 'visits', ...TYPES];

// 這幾天有沒有和自己平常差很多的。只提一件最近的，不列一長串
export function unusual() { const from = addDays(today(), -3); for (const t of TYPES) { const o = prefs().on.includes(t) && oddMeasure(t, listOf(t)); if (o && o.date >= from) return { ...o, type: t }; } return null; }
export { clock, pos };
