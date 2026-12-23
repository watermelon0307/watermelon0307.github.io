// 筆記在知識庫裡的樣子：放在哪一格（PARA）、長到哪裡（種子、發芽、常青）、多久沒看、編號。純函式，時間由外面給。
import { newCard, review, retention } from '../../text/srs.mjs';

const DAY = 86400000, iso = (n) => new Date(n).toISOString(), days = (a, b) => Math.floor((a - b) / DAY), ms = (v) => (v ? Date.parse(v) || 0 : 0);
export const PARA = [{ id: 'project', name: '專案', icon: 'kanban', tone: 'cheese', note: '有做完的一天' }, { id: 'area', name: '領域', icon: 'compass', tone: 'taro', note: '一直要顧的事' }, { id: 'resource', name: '資源', icon: 'library', tone: 'sea', note: '之後可能用得到' }, { id: 'archive', name: '封存', icon: 'archive', tone: 'cocoa', note: '先收起來' }];
export const paraName = (id) => PARA.find((p) => p.id === id)?.name || '';
/** 自己指定的 > 資料夾指定的 > 封存 > 連著進行中的專案 > 資源。peek(id) 拿物件 */
export function paraOf(o, peek) {
  if (o.para) return o.para; if (o.archived) return 'archive';
  for (let f = o.folderId && peek(o.folderId), n = 0; f && n < 12; f = f.parentId && peek(f.parentId), n++) if (f.para) return f.para;
  const project = [o.projectId, ...(o.links || []).map((l) => l?.to)].map((id) => id && peek(id)).find((x) => x?.kind === 'project' && !x.deletedAt); return project ? (project.status === 'done' || project.archived ? 'archive' : 'project') : 'resource';
}

export const STAGES = [{ id: 'seed', name: '種子', icon: 'sprout', note: '剛記下來' }, { id: 'sprout', name: '發芽', icon: 'leaf', note: '寫了一些，還在長' }, { id: 'evergreen', name: '常青', icon: 'tree-pine', note: '會一直回來改' }];
export const stageName = (id) => STAGES.find((s) => s.id === id)?.name || '';
/** 沒有自己指定的，從長度和連結猜 */
export const stageOf = (o, { size = 0, links = 0 } = {}) => o.grow || (size > 500 && links > 2 ? 'evergreen' : size > 140 || links > 0 ? 'sprout' : 'seed');
export const WATER = { seed: 14, sprout: 30, evergreen: 90 };
export const lastTouch = (o) => Math.max(ms(o.updatedAt), ms(o.wateredAt));
/** 幾天沒澆水；超過 0 就是渴了多久 */
export function dryness(o, stage, now = Date.now(), water = WATER) { const dry = Math.max(0, days(now, lastTouch(o))); return { days: dry, over: dry - (water[stage] || 30) }; }

// ---------- 重溫 ----------
/** 這一則現在還記得多少（0–1）。沒有複習過的，用「多久沒看、連了多少、多長」估 */
export function memoryOf(o, { links = 0, opened = 0 } = {}, now = Date.now()) {
  const seen = Math.max(lastTouch(o), opened, ms(o.recall?.at)); if (o.recall?.card && ms(o.recall.at) >= Math.max(lastTouch(o), opened)) return retention(o.recall.card, iso(now));
  const hold = 12 * (1 + Math.min(links, 8) * 0.12); return 1 / (1 + Math.max(0, now - seen) / DAY / (9 * hold)) ** 1.6;
}
export const weightOf = (o, { links = 0, size = 0, stage } = {}) => 0.4 + Math.min(links, 6) * 0.12 + (o.pinned ? 0.5 : 0) + (stage === 'evergreen' ? 0.4 : 0) + Math.min(size / 1500, 0.4);
/** 今天值得再看一眼的，最多 limit 則。items [{ o, links, size, stage, opened }] */
export function pickRecall(items, { now = Date.now(), limit = 3, minDays = 14 } = {}) {
  return items.filter(({ o, opened = 0 }) => !o.recall?.off && (o.recall?.due ? ms(o.recall.due) <= now : days(now, Math.max(lastTouch(o), opened)) >= minDays)).map((x) => ({ ...x, memory: memoryOf(x.o, x, now) })).map((x) => ({ ...x, score: (1 - x.memory) * weightOf(x.o, x) })).filter((x) => x.score > 0.12).sort((a, b) => b.score - a.score).slice(0, limit);
}
/** 看過之後排下一次。grade 3 還記得、2 有點忘了；every 是自己指定幾天後 */
export function planRecall(o, { grade = 3, every = 0, now = Date.now() } = {}) {
  const old = o.recall?.card || newCard(iso(now)), r = review(old, grade, iso(now)), card = r.card || r, first = !o.recall?.card, due = every ? now + every * DAY : Math.max(ms(card.due) || Number(card.due) || 0, now + (first ? (grade > 2 ? 21 : 5) : 2) * DAY);
  return { ...(o.recall || {}), card, at: iso(now), due: iso(due), off: false };
}

// ---------- 卡片盒的編號 ----------
// 1、1a、1a1、1b…：數字和字母輪流，接在後面的就是從它長出來的
export const zkParts = (zk) => String(zk || '').match(/\d+|[a-z]+/g) || [];
const letters = { to: (n) => { let s = ''; while (n > 0) { s = String.fromCharCode(97 + ((n - 1) % 26)) + s; n = Math.floor((n - 1) / 26); } return s; }, from: (s) => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 96, 0) };
const valueOf = (p) => (/\d/.test(p) ? +p : letters.from(p));
export function zkCompare(a, b) { const x = zkParts(a), y = zkParts(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { if (x[i] === undefined) return -1; if (y[i] === undefined) return 1; const d = valueOf(x[i]) - valueOf(y[i]); if (d) return d; } return 0; }
export const zkParent = (zk) => zkParts(zk).slice(0, -1).join('');
export const zkDepth = (zk) => zkParts(zk).length - 1;
/** 接在 after 後面的下一個編號；沒給就開新的一串 */
export function nextZk(list, after = '') {
  const kids = list.filter((z) => zkParent(z) === after && zkParts(z).length === zkParts(after).length + 1).map((z) => valueOf(zkParts(z).at(-1))), n = Math.max(0, ...kids) + 1;
  return after + (after && /\d$/.test(after) ? letters.to(n) : String(n));
}
