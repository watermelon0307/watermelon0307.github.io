// 目標的規則：怎麼算做到多少、從一句話讀出期間和數字、往下拆、收尾。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, nowISO, dateOf } from '../../core/time.mjs';
import { shortId } from '../../core/id.mjs';
import { chineseNumber } from '../../nl/number.mjs';
import { periodOf, spanOf, partsOf, levelOf, gone, shift, isPeriod } from './period.mjs';

export const COLORS = ['#F2B5BC', '#A9CBE0', '#B5CC95', '#E9AF63', '#B8B0DF', '#FFD66B', '#D9B48F'];
export const METHODS = [{ v: 'plain', label: '做到就好' }, { v: 'smart', label: '看一個數字' }, { v: 'okr', label: '幾個成果' }];
export const all = () => store.all('goal', { archived: false });
const order = (a, b) => (a.status === 'done') - (b.status === 'done') || (a.status === 'paused') - (b.status === 'paused') || (a.order || 0) - (b.order || 0) || a.createdAt.localeCompare(b.createdAt);
export const goalsIn = (period) => all().filter((g) => g.period === period).sort(order);
export const kidsOf = (id) => all().filter((g) => g.parentId === id).sort((a, b) => spanOf(a.period).from.localeCompare(spanOf(b.period).from) || order(a, b));
/** 顏色跟著最上面那個目標走，一眼看得出是為了哪一件大事 */
export const colorOf = (g, n = 0) => { const p = g.parentId && n < 5 && store.get(g.parentId); return p && !p.deletedAt ? colorOf(p, n + 1) : g.color || COLORS[0]; };
export const linkedTo = (g, kind) => (kind === 'project' ? store.all('project').filter((p) => p.goalId === g.id) : store.linksOf(g.id).map((l) => store.get(l.id)).filter((o) => o && !o.deletedAt && o.kind === kind));

// ── 做到多少 ──
/** 一項成果現在的數字。接了習慣或專注的，自己從那邊算 */
export function nowOf(k, g) {
  if (!k.from) return +k.current || 0; const { from, to } = spanOf(g.period);
  if (k.from === 'focus') { const own = new Set([g.id, ...linkedTo(g, 'task').map((t) => t.id), ...linkedTo(g, 'project').map((p) => p.id)]); return Math.round(store.all('session').filter((s) => s.type !== 'break' && (own.has(s.taskId) || own.has(s.projectId)) && dateOf(s.startAt) >= from && dateOf(s.startAt) <= to).reduce((n, s) => n + (s.minutes || 0), 0) / 6) / 10; }
  const h = store.get(k.from), need = Math.max(1, +h?.target || 1); if (!h) return +k.current || 0; let n = 0; for (const d in h.logs || {}) if (d >= from && d <= to && h.logs[d] >= need) n++; return n;
}
const clamp = (n) => Math.max(0, Math.min(1, n || 0));
export const krPart = (k, g) => { const a = +k.start || 0, b = +k.target; return b === a ? 0 : clamp((nowOf(k, g) - a) / (b - a)); };
/** { v 0到1、by 怎麼算的、done、total }。沒有數字就看拆出來的目標、連著的待辦和專案 */
export function progressOf(g, depth = 0) {
  if (g.keyResults?.length) { const v = g.keyResults.reduce((n, k) => n + krPart(k, g), 0) / g.keyResults.length; return { v: g.status === 'done' ? 1 : v, by: 'number', done: g.keyResults.filter((k) => krPart(k, g) >= 1).length, total: g.keyResults.length }; }
  const kids = depth < 4 ? kidsOf(g.id) : [], tasks = linkedTo(g, 'task'), projects = linkedTo(g, 'project'), parts = [...kids.map((k) => (k.status === 'done' ? 1 : progressOf(k, depth + 1).v)), ...tasks.map((t) => (t.status === 'done' ? 1 : 0)), ...projects.map((p) => (p.status === 'done' ? 1 : projectPart(p)))];
  return { v: g.status === 'done' ? 1 : parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : 0, by: parts.length ? 'parts' : 'none', done: parts.filter((x) => x >= 1).length, total: parts.length };
}
const projectPart = (p) => { const l = store.all('task').filter((t) => t.projectId === p.id && t.status !== 'cancelled'); return l.length ? l.filter((t) => t.status === 'done').length / l.length : 0; };
/** 照時間該到哪裡；還沒開始、已經完成的不比 */
export const paceOf = (g) => { const t = gone(g.period); return g.status !== 'active' || t <= 0 ? null : t; };
export const pct = (v) => Math.round(v * 100) + '%';
export const num = (n) => (Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });

// ── 改 ──
const put = (g, p, label) => store.update(g.id, p, { label: label || `改「${titleOf(g)}」` });
export function createGoal({ title, period, level, method, keyResults = [], parentId = null, color, why = '', due = null }) {
  const p = isPeriod(period) ? period : periodOf(level || 'quarter'), krs = keyResults.map(makeKr);
  return store.create('goal', { title, period: p, level: levelOf(p), method: method || (krs.length > 1 ? 'okr' : krs.length ? 'smart' : 'plain'), keyResults: krs, parentId, color: color || (parentId ? null : nextColor()), why, due, status: 'active', order: goalsIn(p).length }, { label: `訂目標「${title}」` });
}
const nextColor = () => { const used = all().filter((g) => !g.parentId && g.status === 'active').map((g) => g.color); return COLORS.find((c) => !used.includes(c)) || COLORS[used.length % COLORS.length]; };
export const makeKr = (k = {}) => ({ id: k.id || shortId(), title: k.title || '', start: +k.start || 0, target: k.target == null || k.target === '' ? 1 : +k.target, current: k.current == null ? +k.start || 0 : +k.current, unit: k.unit || '', ...(k.from && { from: k.from }) });
export const setKr = (g, id, current) => put(g, { keyResults: g.keyResults.map((k) => (k.id === id ? { ...k, current: Math.round(current * 1000) / 1000 } : k)), progressAt: nowISO() }, `更新「${titleOf(g)}」`);
export const setStatus = (g, status) => put(g, { status, doneAt: status === 'done' ? nowISO() : null }, { done: `達成「${titleOf(g)}」`, paused: `先放著「${titleOf(g)}」`, active: `繼續「${titleOf(g)}」` }[status]);
export const moveGoal = (g, period) => put(g, { period, level: levelOf(period), status: g.status === 'paused' ? 'active' : g.status, ...(g.due && { due: null }) }, `把「${titleOf(g)}」移到別的時間`);
/** 上一段沒收尾的 */
export const leftBehind = (period) => goalsIn(shift(period, -1)).filter((g) => g.status === 'active');

// ── 讀一句話 ──
const UNITS = '公里|公斤|公尺|小時|分鐘|萬元|萬|元|塊|本|次|篇|頁|堂|部|首|個|杯|天|分|張|集|課|場|件|支|題|章|字|人|%|km|kg';
export function readPeriod(s, base = today()) {
  const y = +base.slice(0, 4), T = [[/明年底?(?:前|以前|之前)?|明年度/, () => String(y + 1)], [/後年/, () => String(y + 2)], [/今年底?(?:前|以前|之前)?|年底(?:前|以前|之前)?|這一?年|本年度?/, () => String(y)], [/下一?季度?/, () => shift(periodOf('quarter', base), 1)], [/(?:這一?|本|當)季度?/, () => periodOf('quarter', base)], [/(?:(\d{4})\s*年?)?\s*(?:Q([1-4])|第([一二三四1-4])季)/i, (m) => { const q = m[2] || chineseNumber(m[3]), x = `${m[1] || y}-Q${q}`; return m[1] || spanOf(x).to >= base ? x : `${y + 1}-Q${q}`; }],
    [/(?:(\d{4})\s*年\s*)?(\d{1,2}|十[一二]?|[一二三四五六七八九])\s*月(?:底|份)?(?:前|以前|之前)?(?!\s*\d)/, (m) => { const n = chineseNumber(m[2]); if (!(n >= 1 && n <= 12)) return null; const yy = m[1] ? +m[1] : n < +base.slice(5, 7) ? y + 1 : y; return `${yy}-${String(n).padStart(2, '0')}`; }], [/下下個?月/, () => shift(periodOf('month', base), 2)], [/下個?月底?(?:前|以前|之前)?/, () => shift(periodOf('month', base), 1)], [/(?:這個?|本|當)月底?(?:前|以前|之前)?|月底(?:前|以前|之前)?/, () => periodOf('month', base)], [/下(?:個?)?(?:週|周|禮拜|星期)(?![一二三四五六日天])(?:前|以前|之前)?/, () => shift(periodOf('week', base), 1)], [/(?:這個?|本)(?:週|周|禮拜|星期)(?![一二三四五六日天])(?:內|前|以前|之前)?/, () => periodOf('week', base)],
    [/(20\d\d)\s*年?/, (m) => m[1]]];
  for (const [re, f] of T) { const m = re.exec(s); if (m) { const p = f(m); if (p) return { period: p, text: m[0], index: m.index }; } } return null;
}
export function readMeasure(s) {
  if (/每(?:一)?(?:天|日|週|周|個?月|禮拜|星期)|一(?:天|週|周)\s*\S{1,4}次/.test(s)) return null; const range = new RegExp(`從\\s*([\\d.,]+)\\s*(?:${UNITS})?\\s*(?:變成?|降到?|升到?|減到?|增加?到?|到|瘦到)\\s*([\\d.,]+)\\s*(${UNITS})?`).exec(s); if (range) return { start: +range[1].replace(/,/g, ''), target: +range[2].replace(/,/g, ''), unit: range[3] || '' };
  const m = new RegExp(`([\\d][\\d,.]*|[一二兩三四五六七八九十百千萬]+)\\s*(${UNITS})(?!月|年|季)`, 'i').exec(s); if (!m) return null; const n = chineseNumber(m[1].replace(/[,.]$/, '')); return n > 1 ? { start: 0, target: n, unit: m[2] } : null;
}
/** 「今年看 24 本書」→ { title:'看 24 本書', period:'2026', measure:{start:0,target:24,unit:'本'} } */
export function readGoal(text, base = today()) {
  let s = String(text || '').trim().replace(/[。.!！]$/, '').replace(/^(?:我的?|幫我|請)?\s*(?:訂|設|立|新增|加|建立)?(?:一|個|一個)?\s*(?:新的?)?目標\s*(?:是|為|[:：,，])?\s*/, ''); const p = readPeriod(s, base); if (p) s = (s.slice(0, p.index).replace(/在\s*$/, '') + ' ' + s.slice(p.index + p.text.length)).trim();
  s = s.replace(/^(?:的)?目標\s*(?:是|為|[:：,，])?\s*/, '').replace(/^(?:我)?(?:想要?|要|希望|打算)(?:能|可以)?\s*/, '').replace(/^[，,:：、\s的]+|[，,:：、\s]+$/g, '').replace(/\s{2,}/g, ' ').trim(); return { title: s, period: p?.period || null, measure: readMeasure(s) };
}

// ── 往下拆 ──
/** 有數字的平均分到下一層還沒過完的時間；沒有數字的沒辦法替人猜，回空的 */
export function evenly(g) {
  const k = g.keyResults?.length === 1 && !g.keyResults[0].from ? g.keyResults[0] : null, parts = partsOf(g.period).filter((p) => p.length !== 10 && spanOf(p).to >= today()); if (!k || !parts.length) return []; const cur = nowOf(k, g), rest = k.target - cur, whole = Number.isInteger(k.target) && Number.isInteger(cur), down = k.target < (+k.start || 0);
  if (down || !(rest > 0)) return []; let used = 0, name = titleOf(g).replace(new RegExp(`(?:從\\s*)?[\\d,.]+\\s*(?:${UNITS})`), '§'); return parts.map((p, i) => { const upto = whole ? Math.round((rest * (i + 1)) / parts.length) : Math.round((rest * (i + 1) * 10) / parts.length) / 10, n = Math.round((upto - used) * 10) / 10; used = upto; return { title: name.includes('§') ? name.replace('§', `${num(n)} ${k.unit}`).trim() : `${titleOf(g)} ${num(n)} ${k.unit}`.trim(), period: p, target: n, unit: k.unit }; }).filter((x) => x.target > 0);
}
export async function splitFor(g) {
  const { aiReady, complete } = await import('../../ai/agent.mjs'); const even = evenly(g), parts = partsOf(g.period).filter((p) => p.length !== 10 && spanOf(p).to >= today()); if (!aiReady('write', 'plan') || !parts.length) return { by: 'rule', list: even };
  const { nameOf } = await import('./period.mjs'), k = (g.keyResults || []).map((x) => `${x.title || '數字'}：${x.start || 0} → ${x.target} ${x.unit}`).join('；');
  try { const r = await complete({ area: 'plan', use: 'write', json: true, maxTokens: 700, system: '把目標拆到指定的每一段時間。每一段一到兩個具體、看得出有沒有做到的小目標，20 個字以內，用台灣用語，前面的打底、後面的收成。不要編造使用者沒說的細節。只回 JSON 陣列，每項 {"period":"照給的代號","title":"","target":數字或null,"unit":""}。', prompt: `目標：${titleOf(g)}${g.why ? '\n原因：' + g.why : ''}${k ? '\n要到的數字：' + k : ''}\n時間：${parts.map((p) => `${p}（${nameOf(p)}）`).join('、')}\n今天：${today()}` }); const l = (Array.isArray(r) ? r : []).filter((x) => x?.title && parts.includes(x.period)).slice(0, 12).map((x) => ({ title: String(x.title).slice(0, 60), period: x.period, target: +x.target > 0 ? +x.target : null, unit: x.unit || '' })); if (l.length) return { by: 'ai', list: l }; } catch (e) { if (!even.length) throw e; } return { by: 'rule', list: even };
}
export const addParts = (g, list) => store.tx(`把「${titleOf(g)}」拆成 ${list.length} 段`, () => list.map((x) => createGoal({ title: x.title, period: x.period, parentId: g.id, keyResults: x.target ? [{ target: x.target, unit: x.unit }] : [] })));

/** 回顧用的 Markdown：每個目標做到哪、三個問題 */
export async function reviewOf(period) {
  const { nameOf } = await import('./period.mjs'), l = goalsIn(period); return { title: `${nameOf(period)}回顧`, markdown: `${l.length ? `## 目標\n\n${l.map((g) => `- [${g.status === 'done' ? 'x' : ' '}] ${titleOf(g)}${g.status === 'done' ? '' : `（${pct(progressOf(g).v)}）`}`).join('\n')}\n\n` : ''}## 做得好的\n\n\n\n## 卡住的\n\n\n\n## 下一段想怎麼做\n\n` };
}
