// 智能估時：看自己以前做過的類似待辦花了多久，並且說得出怎麼算的。沒有紀錄時用一般抓法，照實說是抓的。
//
// estimateFor(待辦或 { title, projectId, tags, category }) → { minutes, low, high, from:'history'|'type', samples:[{ id, title, minutes, score }], text }
// biasOf() → { ratio, count } 自己習慣多估還是少估（實際÷預估的中位數），至少三筆才算數
import { store } from '../../core/store.mjs';
import { dateOf } from '../../core/time.mjs';
import { typeOf } from './steps.mjs';
import { shortMin } from './logic.mjs';

const median = (l) => { const a = [...l].sort((x, y) => x - y), i = a.length >> 1; return a.length % 2 ? a[i] : (a[i - 1] + a[i]) / 2; };
export const round5 = (m) => (m < 10 ? Math.max(1, Math.round(m)) : m < 120 ? Math.round(m / 5) * 5 : Math.round(m / 15) * 15);
// 兩個字一組比對，中文不用斷詞也抓得到「交週報」和「寫週報」很像
const grams = (s) => { const t = String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''), g = new Set(); for (let i = 0; i < t.length - 1; i++) g.add(t.slice(i, i + 2)); if (t.length === 1) g.add(t); return g; };
const alike = (a, b) => { if (!a.size || !b.size) return 0; let n = 0; for (const x of a) if (b.has(x)) n++; return (2 * n) / (a.size + b.size); };

// 每件做過的待辦實際花多久。重複的待辦，每一天算一筆
export function samples() {
  const by = new Map(); for (const s of store.all('session')) if (s.taskId && s.type !== 'break' && s.minutes > 0) (by.get(s.taskId) || by.set(s.taskId, []).get(s.taskId)).push(s);
  const out = [];
  for (const t of store.all('task')) {
    const list = by.get(t.id) || [];
    if (t.repeat && list.length) { const days = new Map(); for (const s of list) days.set(dateOf(s.startAt), (days.get(dateOf(s.startAt)) || 0) + s.minutes); for (const [d, m] of days) out.push({ t, minutes: m, at: d }); continue; }
    if (t.status !== 'done') continue; const m = list.reduce((n, s) => n + s.minutes, 0) || t.spentMinutes || 0; if (m > 0) out.push({ t, minutes: m, at: dateOf(t.doneAt || t.updatedAt) });
  }
  return out;
}
export function biasOf(list = samples()) { const r = list.filter((x) => x.t.estimate > 0).map((x) => x.minutes / x.t.estimate); return r.length >= 3 ? { ratio: Math.max(0.3, Math.min(3, median(r))), count: r.length } : { ratio: 1, count: r.length }; }

export function estimateFor(task, list = samples()) {
  const g = grams(task.title), type = typeOf(task.title), tags = new Set(task.tags || []);
  const near = list.filter((x) => x.t.id !== task.id || x.t.repeat).map((x) => { const sim = alike(g, grams(x.t.title)), same = typeOf(x.t.title).id === type.id && type.id !== 'other'; return { ...x, sim, score: sim + (same ? 0.25 : 0) + (task.projectId && x.t.projectId === task.projectId ? 0.1 : 0) + ((x.t.tags || []).some((y) => tags.has(y)) ? 0.08 : 0) }; }).filter((x) => x.sim >= 0.34 || x.score >= 0.42).sort((a, b) => b.score - a.score || b.at.localeCompare(a.at)).slice(0, 7);
  if (near.length) {
    const ms = near.map((x) => x.minutes), m = round5(median(ms)), low = round5(Math.min(...ms)), high = round5(Math.max(...ms));
    return { minutes: m, low, high, from: 'history', samples: near.map((x) => ({ id: x.t.id, title: x.t.title, minutes: Math.round(x.minutes), at: x.at })), text: near.length === 1 ? `上次做「${near[0].t.title}」花了 ${shortMin(near[0].minutes)}` : `看了你做過的 ${near.length} 件類似的，花 ${shortMin(low)}到 ${shortMin(high)}，取中間` };
  }
  const bias = biasOf(list), m = round5(type.base * bias.ratio), how = type.id === 'other' ? '還沒有類似的紀錄，先抓一般的長度' : `還沒有類似的紀錄，「${type.name}」一般抓 ${shortMin(type.base)}`;
  return { minutes: m, low: round5(m * 0.6), high: round5(m * 1.6), from: 'type', samples: [], text: Math.abs(bias.ratio - 1) > 0.15 ? `${how}；你通常會${bias.ratio > 1 ? '多' : '少'}花 ${Math.round(Math.abs(bias.ratio - 1) * 100)}%，已經算進去` : how };
}
