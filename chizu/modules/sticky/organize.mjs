// 自動整理：分堆、排位置（純函式）。先算出來給人看，按了套用才真的搬。
import { today, addDays, weekday } from '../../core/time.mjs';
import { PAPERS, paperName } from './look.mjs';

export const HOWS = [{ v: 'date', label: '日期', icon: 'calendar-blank' }, { v: 'color', label: '顏色', icon: 'palette' }, { v: 'content', label: '內容', icon: 'text-t' }, { v: 'person', label: '負責人', icon: 'user' }];
const put = (map, key, id, more) => { if (!map.has(key)) map.set(key, { key, ids: [], ...more }); map.get(key).ids.push(id); };

export function byDate(notes, day = today()) {
  const end = addDays(day, 7 - weekday(day)), next = addDays(end, 7), map = new Map();
  const slot = (s) => { const d = s.due || s.start; return s.done ? ['done', '做完了'] : !d ? ['none', '還沒排'] : d < day ? ['late', '過期了'] : d === day ? ['today', '今天'] : d === addDays(day, 1) ? ['tomorrow', '明天'] : d <= end ? ['week', '這星期'] : d <= next ? ['next', '下星期'] : ['later', '之後']; };
  for (const s of notes) { const [key, title] = slot(s); put(map, key, s.id, { title }); }
  const order = ['late', 'today', 'tomorrow', 'week', 'next', 'later', 'none', 'done'], when = new Map(notes.map((s) => [s.id, `${s.due || s.start || '9'}${s.dueTime || ''}`]));
  return order.filter((k) => map.has(k)).map((k) => { const g = map.get(k); g.ids.sort((a, b) => when.get(a).localeCompare(when.get(b))); return g; });
}
export function byColor(notes) {
  const map = new Map(), order = PAPERS.map(([h]) => h.toLowerCase()); for (const s of notes) { const c = String(s.color || PAPERS[0][0]).toLowerCase(); put(map, c, s.id, { title: paperName(c) + (paperName(c) === '自訂' ? '顏色' : '色'), color: c }); }
  return [...map.values()].sort((a, b) => ((order.indexOf(a.key) + 99) % 99) - ((order.indexOf(b.key) + 99) % 99));
}
export function byPerson(notes, nameOf) { const map = new Map(); for (const s of notes) put(map, s.assignee || '', s.id, { title: s.assignee ? nameOf(s.assignee) : '還沒分配' }); return [...map.values()].sort((a, b) => !a.key - !b.key || b.ids.length - a.ids.length); }

// ── 依內容（沒有模型時）：標籤一樣的先放一起，其他看用了哪些一樣的詞 ──
const STOP = new Set('的 了 是 在 有 和 與 要 就 也 都 不 我 你 他 這 那 一 個 到 把 給 用 會 能 可 以 上 下 中 來 去 做 想 新 the a to of and for in on is it'.split(' '));
export function termsOf(text) {
  const out = new Set(), t = String(text || '').replace(/https?:\S+/g, ' ').toLowerCase();
  for (const w of t.match(/[a-z][a-z0-9+#.-]{1,}/g) || []) if (!STOP.has(w)) out.add(w);
  for (const run of t.match(/[\u3400-\u9fff]+/g) || []) for (let i = 0; i + 1 < run.length; i++) { const two = run.slice(i, i + 2); if (!STOP.has(two[0]) && !STOP.has(two[1])) out.add(two); }
  return out;
}
export function byContent(notes) {
  const terms = new Map(notes.map((s) => [s.id, new Set([...(s.tags || []).map((t) => '#' + t), ...termsOf(`${s.title || ''}\n${s.content || ''}`)])])), left = new Set(notes.map((s) => s.id)), groups = [];
  while (left.size) {
    // 目前最多張共用的詞先成一堆；兩張以上才算一堆，標籤優先
    const count = new Map(); for (const id of left) for (const t of terms.get(id)) count.set(t, (count.get(t) || 0) + 1);
    const best = [...count].filter(([, n]) => n > 1).sort((a, b) => b[1] + (b[0][0] === '#' ? 100 : 0) - a[1] - (a[0][0] === '#' ? 100 : 0) || b[0].length - a[0].length)[0]; if (!best) break;
    const ids = notes.filter((s) => left.has(s.id) && terms.get(s.id).has(best[0])).map((s) => s.id); ids.forEach((id) => left.delete(id)); groups.push({ key: best[0], title: longer(best[0].replace(/^#/, ''), ids, notes), ids });
  }
  if (left.size) groups.push({ key: 'other', title: groups.length ? '其他' : '全部', ids: [...left] });
  return groups;
}
// 兩個字的片段前後都一樣時往外長：「計」「計畫」→「週計畫」這種完整的詞
function longer(word, ids, notes) {
  if (!/^[\u3400-\u9fff]{2}$/.test(word)) return word; const texts = ids.map((id) => { const s = notes.find((n) => n.id === id); return `${s.title || ''}\n${s.content || ''}`; }); let w = word;
  for (let go = true; go && [...w].length < 6;) { go = false; for (const side of [-1, 1]) { const next = new Set(texts.map((t) => { const i = t.indexOf(w); return i < 0 ? '' : side < 0 ? t[i - 1] || '' : t[i + w.length] || ''; })), ch = [...next][0]; if (next.size === 1 && /[\u3400-\u9fff]/.test(ch)) { w = side < 0 ? ch + w : w + ch; go = true; } } }
  return w;
}

// ── 排位置 ──
const HEAD = 46, EDGE = 24;
/** 一堆一塊，塊裡排整齊，塊和塊再排成接近畫面比例的一大片。回 { spots:Map(id→{x,y}), zones:[{key,title,color,x,y,w,h,ids}] } */
export function layoutGroups(groups, sizeOf, { air = 24, ratio = 1.5, at = { x: 0, y: 0 } } = {}) {
  const spots = new Map(); if (!groups.some((g) => g.ids.length)) return { spots, zones: [] }; const blocks = groups.filter((g) => g.ids.length).map((g) => {
    const size = g.ids.map((id) => ({ id, ...sizeOf(id) })), cols = Math.max(1, Math.ceil(Math.sqrt(size.length * 1.15))), cw = Math.max(...size.map((s) => s.w)) + air, high = Array(cols).fill(0), cells = [];
    for (const s of size) { const c = high.indexOf(Math.min(...high)); cells.push({ id: s.id, x: c * cw + (cw - air - s.w) / 2, y: high[c] }); high[c] += s.h + air; }
    return { ...g, cells, w: Math.min(cols, size.length) * cw - air + EDGE * 2, h: Math.max(...high) - air + HEAD + EDGE };
  });
  // 試幾種寬度，挑排出來最接近畫面比例的：電腦上是橫的一排，手機上是直的
  const most = Math.max(...blocks.map((b) => b.w)), side = Math.sqrt(blocks.reduce((n, b) => n + (b.w + 40) * (b.h + 40), 0) * ratio), shelve = (wide) => { const out = []; let row = null; for (const b of blocks) { if (!row || row.w + b.w > wide) out.push(row = { w: 0, h: 0, list: [] }); row.list.push([b, row.w]); row.w += b.w + 40; row.h = Math.max(row.h, b.h); } return out; }, off = (rows) => Math.abs(Math.log((Math.max(...rows.map((r) => r.w - 40)) / rows.reduce((n, r) => n + r.h + 40, -40)) / ratio));
  const rows = [1, 1.2, 1.45, 1.75, 2.2].map((k) => shelve(Math.max(most, side * k))).sort((x, y) => off(x) - off(y))[0]; for (const r of rows) r.list = r.list.map(([b, x]) => { b.x = x; return b; });
  const W = Math.max(0, ...rows.map((r) => r.w - 40)), H = rows.reduce((n, r) => n + r.h + 40, -40); let y = at.y - H / 2;
  for (const r of rows) { for (const b of r.list) { b.x += at.x - W / 2; b.y = y; for (const c of b.cells) spots.set(c.id, { x: Math.round(b.x + EDGE + c.x), y: Math.round(b.y + HEAD + c.y) }); } y += r.h + 40; }
  return { spots, zones: blocks.map(({ cells, x, y: top, w, h, ...g }) => ({ ...g, x: Math.round(x), y: Math.round(top), w: Math.round(w), h: Math.round(h) })) };
}
/** 區域裡的紙排整齊；放不下就把區域拉高 */
export function tidyZone(zone, notes, air = 20) {
  const inner = zone.w - EDGE * 2, cols = Math.max(1, Math.floor((inner + air) / (Math.max(...notes.map((n) => n.w)) + air))), cw = (inner + air) / cols, high = Array(cols).fill(0), spots = new Map();
  for (const n of notes) { const c = high.indexOf(Math.min(...high)); spots.set(n.id, { x: Math.round(zone.x + EDGE + c * cw + (cw - air - n.w) / 2), y: Math.round(zone.y + HEAD + high[c]) }); high[c] += n.h + air; }
  return { spots, h: Math.max(zone.h, Math.max(...high) - air + HEAD + EDGE) };
}

/** 換風格時紙的大小會變：整面牆一起撐開（或收攏），原本沒疊到的換完也不會疊到。回傳 {spots, nodes} */
export function respread(notes, nodes, from, to, about = { x: 0, y: 0 }) {
  const HEAD = 46, kx = (to.w + to.air) / (from.w + from.air), ky = (to.h + to.air) / (from.h + from.air), r = (v) => Math.round(v * 100) / 100, X = (x) => about.x + (x - about.x) * kx, Y = (y) => about.y + (y - about.y) * ky, zones = new Map(), spots = new Map();
  const next = nodes.map((n) => { if (n.type === 'zone') { const z = { ...n, x: r(X(n.x)), y: r(Y(n.y)), w: r(n.w * kx), h: r(HEAD + (n.h - HEAD) * ky) }; zones.set(n.id, [n, z]); return z; } const cx = n.x + n.w / 2, cy = n.y + n.h / 2; return { ...n, x: r(X(cx) - n.w / 2), y: r(Y(cy) - n.h / 2) }; });
  for (const o of notes) {
    const cx = o.x + o.w / 2, cy = o.y + o.h / 2, z = o.zoneId && zones.get(o.zoneId), same = !o.look && Math.abs(o.w - from.w) < 1 && Math.abs(o.h - from.h) < 1, w = same ? to.w : o.w, h = same ? to.h : o.h;
    // 區域的標題列高度不變，所以裡面的要從標題下面開始算
    const mx = z ? z[1].x + (cx - z[0].x) * kx : X(cx), my = z ? z[1].y + HEAD + (cy - z[0].y - HEAD) * ky : Y(cy); spots.set(o.id, { x: r(mx - w / 2), y: r(my - h / 2), w, h });
  }
  return { spots, nodes: next };
}
