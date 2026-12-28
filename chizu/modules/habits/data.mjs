// 習慣的規則：哪天該做、算不算做到、連續多久、植物長到哪。全部從 logs 算出來，不另外存分數。
//   how 怎麼記：once 做了就好、count 次數、timer 計時、value 數值；schedule：daily、weekdays、weekly（一週幾次）、every（隔幾天）
//   plan { days, start } 階段計畫；after 接在哪個習慣後面、cue 接在哪件事後面；tiny 最小的一步；quit 想少做的事（守住了才記）；link 從別的功能自動記
import { store } from '../../core/store.mjs';
import { earn, takeBack } from '../../core/leaf.mjs';
import { titleOf } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { today, addDays, diffDays, weekday, weekOf, dateOf, WEEK } from '../../core/time.mjs';

export const goalOf = (h) => Math.max(1, +h.target || 1);
export const valOn = (h, d) => +h.logs?.[d] || 0;
export const doneOn = (h, d) => valOn(h, d) >= goalOf(h);
// 休息模式：生病、旅行、考試。這段期間每個習慣都當作休息，不算中斷
export const aways = () => settings.get('habits.away', []);
export const awayOn = (d = today()) => aways().find((a) => d >= a.from && (!a.to || d <= a.to)) || null;
export const goAway = (a) => settings.set('habits.away', [...aways().filter((x) => x.from !== a.from), a].slice(-60));
export const comeBack = () => settings.set('habits.away', aways().map((a) => (a === awayOn() ? (a.from >= today() ? null : { ...a, to: addDays(today(), -1) }) : a)).filter(Boolean));
export const restOn = (h, d) => !!h.rest?.[d] || !!awayOn(d);
export const typeOf = (h) => h.schedule?.type || 'daily';
export const firstDay = (h) => { const l = Object.keys(h.logs || {}).filter((d) => h.logs[d]).sort()[0], c = dateOf(h.createdAt); return l && l < c ? l : c; };
const week = (d) => weekOf(d, settings.get('week.first', 1));
export const timesOf = (h) => Math.min(7, Math.max(1, +h.schedule?.times || 3));
export const gapOf = (h) => Math.min(90, Math.max(2, +h.schedule?.n || 3));
export const howOf = (h) => h.how || (goalOf(h) > 1 ? 'count' : 'once');
/** 階段計畫走到第幾天。做完整段（天數到了）才算結束，中間漏掉不會重來 */
export function planOf(h) { const p = h.plan; if (!p?.days) return null; const start = p.start || dateOf(h.createdAt), end = addDays(start, p.days - 1), T = today(), at = Math.min(p.days, Math.max(0, diffDays(start, T) + 1)); let n = 0; for (const d in h.logs || {}) if (d >= start && d <= end && doneOn(h, d)) n++; return { days: p.days, start, end, at, n, over: T > end || (T === end && doneOn(h, T)) }; }
const lastBefore = (h, d) => { let x = ''; const g = goalOf(h); for (const k in h.logs || {}) if (k < d && k > x && h.logs[k] >= g) x = k; return x; };
/** 隔幾天做一次的：下一次是哪天 */
export const nextOf = (h, d = today()) => { const l = doneOn(h, d) ? d : lastBefore(h, d); return l ? addDays(l, gapOf(h)) : dateOf(h.createdAt); };
export const weekDone = (h, d = today()) => week(d).filter((x) => doneOn(h, x)).length;
/** 那天有沒有排到。一週幾次的：還沒湊滿就算 */
export const wants = (h, d) => (restOn(h, d) ? false : typeOf(h) === 'weekdays' ? !!h.schedule.days?.includes(weekday(d)) : typeOf(h) === 'weekly' ? doneOn(h, d) || weekDone(h, d) < timesOf(h) : typeOf(h) === 'every' ? doneOn(h, d) || !lastBefore(h, d) || diffDays(lastBefore(h, d), d) >= gapOf(h) : true);
export const whenOf = (h) => { const s = h.schedule || {}; if (s.type === 'weekly') return `一週 ${timesOf(h)} 次`; if (s.type === 'every') return `每 ${gapOf(h)} 天`; if (s.type !== 'weekdays') return '每天'; const d = [...(s.days || [])].sort().join(''); return d === '12345' ? '平日' : d === '67' ? '週末' : d === '1234567' ? '每天' : d ? '週' + [...d].map((x) => WEEK[x % 7]).join('、') : '還沒選哪幾天'; };
export const amountOf = (h) => (goalOf(h) > 1 ? `${goalOf(h)} ${h.unit || '次'}` : '');

/** 連續多久。今天還沒做不算斷，沒排到的日子和休息的日子跳過 */
export function streakOf(h) {
  const T = today(), from = firstDay(h); let n = 0;
  if (typeOf(h) === 'weekly') { for (let d = T; ; d = addDays(d, -7)) { const w = week(d); if (w[6] < from) break; if (weekDone(h, d) >= timesOf(h)) n++; else if (d !== T && !w.some((x) => restOn(h, x))) break; } return { n, unit: '週' }; }
  if (typeOf(h) === 'every') { let next = ''; for (const d of Object.keys(h.logs || {}).filter((x) => doneOn(h, x) && x <= T).sort().reverse()) { let gap = next ? diffDays(d, next) : diffDays(d, T); if (gap > gapOf(h) + 1) for (let x = addDays(d, 1); x < (next || T); x = addDays(x, 1)) if (restOn(h, x)) gap--; if (gap > gapOf(h) + 1) break; n++; next = d; } return { n, unit: '次' }; }
  for (let d = T; d >= from; d = addDays(d, -1)) { if (doneOn(h, d)) n++; else if (d === T || !wants(h, d)) continue; else break; } return { n, unit: '天' };
}
/** 最近幾天裡做到幾成；剛開始的從開始那天算 */
export function rateOf(h, n = 30) {
  const T = today(), a = addDays(T, 1 - n), f = firstDay(h), from = f > a ? f : a; let ok = 0, all = 0;
  if (typeOf(h) === 'weekly') { const days = diffDays(from, T) + 1; for (let d = from; d <= T; d = addDays(d, 1)) if (doneOn(h, d)) ok++; all = Math.max(1, Math.round((days / 7) * timesOf(h))); return { ok, all, pct: Math.min(100, Math.round((ok / all) * 100)) }; }
  if (typeOf(h) === 'every') { const days = diffDays(from, T) + 1; for (let d = from; d <= T; d = addDays(d, 1)) if (doneOn(h, d)) ok++; all = Math.max(1, ok, Math.floor(days / gapOf(h))); return { ok, all, pct: Math.min(100, Math.round((ok / all) * 100)) }; }
  for (let d = from; d <= T; d = addDays(d, 1)) { if (doneOn(h, d)) { ok++; all++; } else if (d !== T && wants(h, d)) all++; } return { ok, all, pct: all ? Math.round((ok / all) * 100) : 0 };
}
export const daysDone = (h) => { const g = goalOf(h); let n = 0; for (const k in h.logs || {}) if (h.logs[k] >= g) n++; return n; };

// 每個習慣是一株植物，照累積的天數長，不會因為漏掉而枯掉
export const STAGES = [[0, '一顆種子'], [1, '冒出嫩芽'], [4, '長了葉子'], [10, '慢慢抽高'], [21, '結了花苞'], [40, '開花了']].map(([at, name], i) => ({ i, at, name }));
export function stageOf(h) { const n = daysDone(h), s = STAGES.filter((x) => n >= x.at).pop(), next = STAGES[s.i + 1]; return { ...s, n, next, left: next ? next.at - n : 0 }; }
const PLANT = ['daisy', 'tulip', 'herb', 'berry', 'mini', 'cactus', 'lily', 'clover'];
export const plantOf = (h) => h.plant || PLANT[[...String(h.id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % PLANT.length];

export const alive = () => store.all('habit', { archived: false }).slice().sort((a, b) => (a.order || 0) - (b.order || 0) || a.createdAt.localeCompare(b.createdAt));
export const running = () => alive().filter((h) => !h.paused);
export const isDue = (h, d = today()) => !h.paused && wants(h, d);

const measure = v => Math.max(0, Math.round((+v || 0) * 100) / 100);
const LEAF = 2, keyOf = (id, d) => `habit:${id}:${d}`;

// 同一個習慣只複製一次 logs、寫入一次。單日與批次寫入共用休息、完成獎勵和收回規則。
function saveDays(h, entries, options, more) {
  const logs = { ...h.logs }, rest = { ...h.rest };
  for (const [d, v] of entries) {
    if (v > 0) { logs[d] = v; delete rest[d]; }
    else delete logs[d];
  }
  const updated = store.tx(options.label, () => {
    const x = store.update(h.id, { logs, ...(h.rest && { rest }), ...more });
    for (const [d] of entries) {
      const ok = doneOn(x, d);
      if (ok === doneOn(h, d)) continue;
      if (ok) earn(keyOf(h.id, d), LEAF, titleOf(h), 'habits');
      else takeBack(keyOf(h.id, d));
    }
    return x;
  }, options);
  const now = today();
  if (typeof window !== 'undefined' && entries.some(([d]) => d === now) && !doneOn(h, now) && doneOn(updated, now)) {
    window.dispatchEvent(new CustomEvent('isle:did', { detail: { id: h.id } }));
  }
  return updated;
}
export function setOn(id, d, v, more) {
  const h = store.peek(id), n = measure(v);
  return saveDays(h, [[d, n]], {
    label: n > valOn(h, d) ? `記一次「${titleOf(h)}」` : `改「${titleOf(h)}」的紀錄`, merge: 'habit' + id + d
  }, more);
}
export function setLinkedDays(h, days, values) {
  const start = dateOf(h.createdAt), entries = [];
  for (const d of days) {
    if (d < start) continue;
    const value = measure(values.get(d)), old = valOn(h, d);
    if (value !== old && (value > 0 || old > 0)) entries.push([d, value]);
  }
  if (!entries.length) return;
  if (entries.length === 1) return setOn(h.id, ...entries[0]);
  return saveDays(h, entries, { label: `更新「${titleOf(h)}」的紀錄` });
}
/** 微習慣：只做最小的一步也算今天做了 */
export const hitTiny = (id, d = today()) => { const h = store.peek(id); return setOn(id, d, goalOf(h), { small: { ...h.small, [d]: 1 } }); };
/** 想少做的事：這天沒守住。只是記下來，不扣什麼 */
export const slip = (id, d = today()) => { const h = store.peek(id); return setOn(id, d, 0, { slips: { ...h.slips, [d]: (h.slips?.[d] || 0) + 1 } }); };
export const unslip = (id, d = today()) => { const h = store.peek(id), slips = { ...h.slips }; delete slips[d]; return store.update(id, { slips }, { label: '改紀錄' }); };
export const addOn = (id, d = today(), n = 1) => setOn(id, d, valOn(store.peek(id), d) + n);
/** 按主要按鈕：一次就好的切換，要累積的加一 */
export const hit = (id, d = today()) => { const h = store.peek(id); return goalOf(h) === 1 ? setOn(id, d, doneOn(h, d) ? 0 : 1) : addOn(id, d); };
export const setRest = (id, d, on) => { const h = store.peek(id), rest = { ...h.rest }; if (on) rest[d] = 1; else delete rest[d]; return store.update(id, { rest }, { label: on ? '這天休息' : '取消休息', merge: 'habit' + id + d }); };
export function move(id, by) { const l = alive(), i = l.findIndex((h) => h.id === id), j = i + by; if (j < 0 || j >= l.length) return; const n = l.slice(); n.splice(j, 0, n.splice(i, 1)[0]); store.tx('調整習慣的順序', () => n.forEach((h, k) => { if (h.order !== k) store.update(h.id, { order: k }, { keepTime: true }); })); }
const EXTRA = ['how', 'isle', 'plant', 'plan', 'after', 'tiny', 'quit', 'link', 'gid', 'mates'];
export const createHabit = (a) => store.tx(`新的習慣「${a.title}」`, () => {
  const h = store.create('habit', { title: a.title, icon: a.icon || guessIcon(a.title), color: a.color || PALETTE[alive().length % PALETTE.length], target: Math.max(1, Math.round(a.target || 1)), unit: a.unit || '次', schedule: a.schedule || { type: 'daily' }, reminders: a.reminders || [], cue: a.cue || '', order: Math.max(-1, ...alive().map((x) => x.order || 0)) + 1, ...Object.fromEntries(EXTRA.filter((k) => a[k] != null && a[k] !== '').map((k) => [k, a[k]])) });
  store.create('seed', { id: 'seed_' + h.id, title: h.title, habitId: h.id }); return h;   // 每開始一個新習慣，得到一顆種子
});

export const PALETTE = ['#B5CC95', '#A9CBE0', '#F0B7A8', '#B8B0DF', '#F2C879', '#9CCFC0'];
const ICONS = [[/澆水|澆花|植物|盆栽/, 'flower-2'], [/貓|狗|寵物|遛/, 'paw-print'], [/水/, 'drop'], [/書|閱讀|讀/, 'book-open'], [/單字|日文|英文|語|外文/, 'translate'], [/跑|走路|散步/, 'footprints'], [/運動|健身|重訓|深蹲/, 'barbell'], [/伸展|瑜伽|拉筋/, 'person-arms-spread'], [/睡|早起/, 'moon'], [/寫|日記/, 'pencil-simple'], [/畫/, 'palette'], [/琴|吉他|音樂|唱/, 'music-note'], [/藥|維他命/, 'pill'], [/冥想|呼吸|靜坐/, 'wind'], [/錢|記帳|存/, 'wallet'], [/打掃|整理/, 'broom'], [/菜|水果|吃/, 'carrot']];
export const guessIcon = (t) => ICONS.find(([r]) => r.test(t || ''))?.[1] || 'plant';
export const IDEAS = [{ title: '喝水', target: 8, unit: '杯' }, { title: '看書', target: 10, unit: '分鐘', how: 'timer' }, { title: '出門走走' }, { title: '寫三行日記' }, { title: '背單字', target: 10, unit: '個' }, { title: '伸展' }, { title: '運動', schedule: { type: 'weekly', times: 3 } }, { title: '十二點前睡' }];

const CN = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 日: 7, 天: 7 }, num = (s) => (/^\d+$/.test(s) ? +s : CN[s] || (s[0] === '十' ? 10 + (CN[s[1]] || 0) : s[1] === '十' ? CN[s[0]] * 10 + (CN[s[2]] || 0) : 0));
const N = '(\\d+|[一二兩三四五六七八九十]{1,3})', U = '(杯|個|頁|次|下|組|公里|步|題|篇|首|回|分鐘)';
export const readNum = num;
/** 「每天喝水 8 杯」「一週三次運動」「週一三五 晚上九點 伸展」→ 欄位 */
export function readHabit(text) {
  let s = ` ${String(text || '').trim()} `; const out = {}; let m;
  if ((m = new RegExp(`(?:每週|一週|每星期|一星期|每周|一周)\\s*${N}\\s*(?:次|天)`).exec(s))) { out.schedule = { type: 'weekly', times: Math.min(7, num(m[1])) }; s = s.replace(m[0], ' '); }
  else if ((m = /(?:每)?(?:週|周|星期)([一二三四五六日天、和跟]{1,14})(?![次])/.exec(s))) { out.schedule = { type: 'weekdays', days: [...new Set([...m[1]].map((c) => CN[c]).filter(Boolean))].sort() }; s = s.replace(m[0], ' '); }
  else if ((m = /(平日|上班日)/.exec(s))) { out.schedule = { type: 'weekdays', days: [1, 2, 3, 4, 5] }; s = s.replace(m[0], ' '); } else if ((m = /(每個?)?週末/.exec(s))) { out.schedule = { type: 'weekdays', days: [6, 7] }; s = s.replace(m[0], ' '); }
  else if ((m = new RegExp(`(?:每隔|每|隔)\\s*${N}\\s*(?:天|日)(?:一次)?`).exec(s)) && num(m[1]) > 1) { out.schedule = { type: 'every', n: Math.min(90, num(m[1])) }; s = s.replace(m[0], ' '); }
  s = s.replace(/每天|每日|天天/, ' ');
  if ((m = /(早上|上午|中午|下午|晚上|睡前)?\s*(\d{1,2})[:：](\d{2})/.exec(s)) || (m = new RegExp(`(早上|上午|中午|下午|晚上)?\\s*${N}\\s*點(半)?(?!前)`).exec(s))) { let H = num(m[2]); if (/下午|晚上|睡前/.test(m[1] || '') && H < 12) H += 12; if (H < 24) { out.reminders = [`${String(H).padStart(2, '0')}:${m[3] === '半' ? '30' : m[3] || '00'}`]; s = s.replace(m[0], ' '); } }
  if ((m = new RegExp(`${N}\\s*${U}`).exec(s)) && num(m[1]) > 1) { out.target = num(m[1]); out.unit = m[2]; if (m[2] === '分鐘') out.how = 'timer'; s = s.replace(m[0], ' '); }
  out.title = s.replace(/的習慣/, '').replace(/^[\s，,、：:]+|[\s，,、。]+$/g, '').replace(/\s+/g, ' '); return out;
}
