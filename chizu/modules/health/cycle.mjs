// 週期推算：純計算，不碰資料庫與畫面。只看使用者自己的紀錄，不夠就不猜。
// 做法：最近 6 次的長度取平均，越近的越重；範圍取自己的變動大小，最少前後 2 天。
import { addDays, diffDays } from '../../core/time.mjs';

export const MODES = [
  { v: 'normal', label: '大致規律', icon: 'calendar-heart' }, { v: 'irregular', label: '不太規律', icon: 'waves' },
  { v: 'pregnant', label: '懷孕中', icon: 'baby' }, { v: 'stopped', label: '停經', icon: 'leaf' }
];
export const FLOW = [{ v: 'none', label: '沒有' }, { v: 'spot', label: '點狀' }, { v: 'light', label: '少' }, { v: 'medium', label: '中等' }, { v: 'heavy', label: '多' }];
export const SYMPTOMS = [['cramp', '腹痛'], ['back', '腰痠'], ['head', '頭痛'], ['tired', '疲倦'], ['bloat', '腹脹'], ['breast', '胸部不適'], ['nausea', '噁心'], ['acne', '痘痘'], ['dizzy', '頭暈'], ['insom', '睡不好'], ['appet', '胃口變化'], ['swell', '水腫'], ['cold', '怕冷'], ['diar', '腹瀉'], ['const', '便祕'], ['ache', '痠痛']];
export const MOODS = [['calm', '平靜'], ['happy', '開心'], ['energetic', '有活力'], ['low', '低落'], ['anxious', '焦慮'], ['irritable', '煩躁'], ['sensitive', '敏感'], ['weary', '沒力氣']];
const names = new Map([...SYMPTOMS, ...MOODS, ...FLOW.map((f) => [f.v, f.label])]);
export const nameOf = (id) => names.get(id) || id;                                  // 自己加的症狀直接存文字

const SHORTEST = 15, LONGEST = 90, LAST = 6, NEED = 2, USUAL = 5, FORGOT = 10, MAX_LEN = 15;
const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
const recentHeavy = (l) => l.reduce((s, v, i) => s + v * (i + 1), 0) / ((l.length * (l.length + 1)) / 2);
const deviation = (l) => { const m = mean(l); return Math.sqrt(l.reduce((s, v) => s + (v - m) ** 2, 0) / Math.max(1, l.length - 1)); };

// 平常一次幾天
export function usualLength(periods) { const l = sorted(periods).filter((p) => p.end).map((p) => diffDays(p.date, p.end) + 1).filter((n) => n > 0 && n <= MAX_LEN).slice(-LAST); return l.length ? Math.round(recentHeavy(l)) : USUAL; }
const sorted = (l) => l.filter((p) => p.date).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
// 每一次的起訖。沒記結束的：10 天內算到今天；更久就是忘了按，照平常的長度畫，標成 guess 讓畫面用虛線
export function spans(periods, now) {
  const list = sorted(periods), len = usualLength(list);
  return list.map((p, i) => {
    if (p.end) return { id: p.id, start: p.date, end: p.end, days: diffDays(p.date, p.end) + 1 };
    const next = list[i + 1]?.date, open = !next && diffDays(p.date, now) < FORGOT;
    let end = open ? (now < p.date ? p.date : now) : addDays(p.date, len - 1); if (next && end >= next) end = addDays(next, -1);
    return { id: p.id, start: p.date, end, days: diffDays(p.date, end) + 1, open, guess: !open };
  });
}
// 相鄰兩次開始隔幾天
export function gaps(periods) { const l = sorted(periods); return l.slice(1).map((p, i) => ({ start: l[i].date, next: p.date, days: diffDays(l[i].date, p.date) })); }
const usable = (periods) => gaps(periods).map((g) => g.days).filter((n) => n >= SHORTEST && n <= LONGEST).slice(-LAST);

// → { ok:true, n, avg, lo, hi, next:{from,to,mid}, later:[…], late } 或 { ok:false, why:'off|pregnant|stopped|few', need }
export function estimate(periods, { mode = 'normal', show = true, now }) {
  if (mode === 'pregnant' || mode === 'stopped') return { ok: false, why: mode };
  if (!show) return { ok: false, why: 'off' };
  const list = sorted(periods), last = list.at(-1), days = usable(list);
  if (!last || days.length < NEED) return { ok: false, why: 'few', need: NEED - days.length + (last ? 0 : 1) };
  const avg = Math.round(recentHeavy(days)), lo = Math.min(...days), hi = Math.max(...days), half = Math.min(10, Math.max(2, Math.round(deviation(days))));
  const [a, b] = mode === 'irregular' ? [Math.min(lo, avg - 4), Math.max(hi, avg + 4)] : [avg - half, avg + half];
  const at = (k) => ({ from: addDays(last.date, a + avg * k - k), to: addDays(last.date, b + avg * k + k), mid: addDays(last.date, avg * (k + 1)) });
  const next = at(0), late = Math.max(0, diffDays(next.to, now));
  // 過了推估的範圍就不再畫：下一次哪天來已經說不準，硬往後推只會越錯越多
  return { ok: true, n: days.length, avg, lo, hi, next, later: late ? [] : [at(1), at(2)], late };
}
export function dayNo(periods, now) { const l = sorted(periods).filter((p) => p.date <= now).at(-1); return l ? diffDays(l.date, now) + 1 : null; }

// 月曆要畫的：日期 → { rec, guess, est, first, last }
export function marks(periods, est, now) {
  const m = new Map(), put = (from, to, key, extra) => { for (let d = from; d <= to; d = addDays(d, 1)) if (!m.has(d)) m.set(d, { [key]: true, first: d === from, last: d === to, ...extra }); };
  for (const s of spans(periods, now)) put(s.start, s.end, s.guess ? 'guess' : 'rec', s.open ? { open: true } : null);
  if (est?.ok && !est.late) for (const r of [est.next, ...est.later]) put(r.from < now ? now : r.from, r.to, 'est');
  return m;
}
// 最近一次的間隔和自己以前差很多：要有 4 次以上可以比才說
export function oddCycle(periods) {
  const l = gaps(periods).map((g) => g.days), last = l.at(-1), before = l.slice(0, -1).filter((n) => n >= SHORTEST && n <= LONGEST).slice(-LAST); if (before.length < 4) return null;
  const lo = Math.min(...before), hi = Math.max(...before), room = Math.max(5, Math.round(deviation(before) * 2)); return last > hi + room || last < lo - room ? { days: last, lo, hi } : null;
}
