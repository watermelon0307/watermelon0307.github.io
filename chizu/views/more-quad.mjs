// 四象限的兩條軸：什麼算「重要」、什麼算「緊急」，拖過去之後要改哪個值。純函式。
import { diffDays, dateOf } from '../core/time.mjs';

export const QUADS = [
  { id: '11', name: '先做', sub: '重要又緊急', color: 'strawberry', none: '沒有火燒眉毛的事。' }, { id: '10', name: '排時間', sub: '重要，不急', color: 'cheese', none: '真正重要的事常常在這裡。' },
  { id: '01', name: '快速處理', sub: '緊急，沒那麼重要', color: 'sea', none: '能交給別人的也放這裡。' }, { id: '00', name: '之後再說', sub: '不急也不重要', color: 'gray', none: '這裡空著很好。' }];
export const AXIS_TYPES = ['check', 'select', 'status', 'rating', 'number', 'currency', 'percent', 'progress', 'duration', 'vote', 'date'];
const HIGH = /高|急|重|優先|必|a級|high|urgent|critical|important|must|p0|p1/i, LOW = /低|不急|不重|普通|一般|low|normal|minor|p2|p3/i;

/** 選項欄位：哪幾個算「是」。沒選過就先猜（名字像「高、急、重要」的），猜不到就前半段 */
export function yesOptions(field, chosen) {
  const ids = field.options.map((o) => o.id); if (chosen?.length) return chosen.filter((id) => ids.includes(id));
  const guess = field.options.filter((o) => HIGH.test(o.name) && !LOW.test(o.name)).map((o) => o.id); return guess.length && guess.length < ids.length ? guess : ids.slice(0, Math.max(1, Math.floor(ids.length / 2)));
}
const middle = (nums) => { const s = [...nums].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

/**
 * 一條軸：{ name, yes(item), value(on, item), hi, lo, why }。
 * conf 是 { field, yes:[選項], min:數字, days:天數 }。value 回傳拖過去之後的新值；算出來的東西不能用拖的改，會是 undefined，why 說原因
 */
export function axisOf(source, conf, today) {
  const f = conf?.field && source.field(conf.field); if (!f || !AXIS_TYPES.includes(f.type)) return null; const get = (o) => source.get(o, f.id), base = { field: f, name: f.name };
  if (f.type === 'check') return { ...base, yes: (o) => get(o) === true, value: (on) => on, hi: f.name, lo: `沒有${f.name}` };
  if (f.options) {
    const yes = yesOptions(f, conf.yes), no = f.options.map((o) => o.id).filter((id) => !yes.includes(id)), names = (ids) => ids.map((id) => f.options.find((o) => o.id === id)?.name).join('、');
    return { ...base, yes: (o) => yes.includes(get(o)), value: (on) => (on ? yes[0] : no.at(-1) ?? null), hi: names(yes), lo: names(no) || `沒有${f.name}`, picked: yes };
  }
  if (f.type === 'date') { const days = conf.days ?? 2; return { ...base, days, yes: (o) => { const v = get(o); return !!v && diffDays(today, dateOf(v)) <= days; }, value: () => undefined, hi: `${days} 天內`, lo: '還早或沒有日期', why: `「${f.name}」是日期，打開來改才知道要改到哪天。` }; }
  const min = conf.min ?? (f.type === 'rating' ? Math.floor((f.max || 5) / 2) + 1 : middle(source.items.map(get).filter((v) => typeof v === 'number')));
  return { ...base, min, yes: (o) => (get(o) ?? -Infinity) >= min, value: (on) => (f.type === 'rating' ? (on ? f.max || 5 : 1) : undefined), hi: `${min} 以上`, lo: `不到 ${min}`, why: `「${f.name}」是數字，打開來改才知道要改成多少。` };
}

/** 待辦沒有自己選軸時的規則：重要性高算重要、兩天內到期算緊急；自己拖過的照拖的。和待辦那一頁的四象限同一套 */
const isHigh = (t) => ['high', 'critical'].includes(t.priority);
export function taskAxes(today) {
  return { x: { yes: (t) => t.matrix?.urgent ?? (!!t.due && diffDays(today, dateOf(t.due)) <= 2) }, y: { yes: (t) => t.matrix?.important ?? isHigh(t) }, task: true };
}
export function taskPatch(t, quad) { const important = quad[0] === '1'; return { matrix: { important, urgent: quad[1] === '1' }, ...(important !== isHigh(t) && { priority: important ? 'high' : 'normal' }) }; }
export const quadOf = (axes, item) => `${axes.y.yes(item) ? 1 : 0}${axes.x.yes(item) ? 1 : 0}`;
/** 沒選欄位的資料庫，先挑兩個看起來像的 */
export function guessAxes(source) {
  const ok = source.fields.filter((f) => AXIS_TYPES.includes(f.type) && !f.hidden && !f.readonly), find = (re) => ok.find((f) => re.test(f.name)), y = find(/重要|優先|價值|影響|important|priority|impact/i), x = find(/緊急|急|期限|截止|到期|費力|難|urgent|due|effort/i);
  return { y: y?.id || null, x: (x && x !== y ? x : null)?.id || null };
}
