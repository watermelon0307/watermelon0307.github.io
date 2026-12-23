// 主題頁（MOC）的草稿、知識怎麼長出來的、長筆記拆成小卡片。純函式，拿到的都是整理好的資料。
import { communities } from '../../graph/community.mjs';

/** topic 裡的筆記分成幾小節。info(id) → { title, line, words }；wants 是還沒寫的名字
 *  → { title, sections:[{ name, items:[{ id, title, line }] }], wants } */
export function mocDraft(topic, { info, near = [], links = [], wants = [], name = topic.name }) {
  const mine = new Set(topic.ids), edges = [...near.filter((p) => mine.has(p.a) && mine.has(p.b)).map((p) => ({ from: p.a, to: p.b, weight: p.score })), ...links.filter((l) => mine.has(l.from) && mine.has(l.to)).map((l) => ({ from: l.from, to: l.to, weight: 0.8 }))];
  const item = (id) => { const x = info(id); return { id, title: x.title, line: x.line || '' }; }, small = topic.ids.length < 6;
  const groups = small ? [topic.ids] : communities(topic.ids.map((id) => ({ id })), edges, { resolution: 1.5 }).groups.map((g) => g.ids).sort((a, b) => b.length - a.length), order = new Map(topic.ids.map((id, i) => [id, i])), used = new Set([name]), sections = [], rest = [];
  for (const g of groups) {
    const ids = [...g].sort((a, b) => order.get(a) - order.get(b)); if (!small && ids.length < 2) { rest.push(...ids); continue; }
    const count = new Map(); for (const id of ids) for (const w of info(id).words || []) if (!used.has(w) && !name.includes(w)) count.set(w, (count.get(w) || 0) + 1);
    const word = [...count].sort((a, b) => b[1] - a[1])[0], title = small ? '' : word && word[1] > 1 ? word[0] : info(ids[0]).title; used.add(title); sections.push({ name: title, items: ids.map(item) });
  }
  if (rest.length) sections.push({ name: '其他', items: rest.sort((a, b) => order.get(a) - order.get(b)).map(item) }); return { title: `${name}：主題頁`, sections, wants };
}
/** 草稿 → 筆記的區塊。make(type, fields) 是 fmt/blocks 的 newBlock */
export function mocBlocks(draft, make) {
  const out = []; for (const s of draft.sections) { if (s.name) out.push(make('heading', { level: 2, content: s.name })); for (const x of s.items) out.push(make('bullet', { content: `[[${x.title}]]${x.line ? '　' + x.line : ''}` })); }
  if (draft.wants?.length) { out.push(make('heading', { level: 2, content: '還沒寫的' })); for (const w of draft.wants) out.push(make('bullet', { content: `[[${w}]]` })); } out.push(make('paragraph', {})); return out;
}

const monthOf = (t) => String(t || '').slice(0, 7);
/** 一個月一個月長出來的樣子 → [{ month, added, total, born:[主題id], met:[[主題id, 主題id]] }]，中間沒寫的月份也算 */
export function months(docs, { of = {}, links = [], now = new Date().toISOString(), most = 13 } = {}) {
  const born = new Map(), met = new Map(), added = new Map(), time = new Map(docs.map((d) => [d.id, d.time])); for (const d of docs) added.set(monthOf(d.time), (added.get(monthOf(d.time)) || 0) + 1);
  for (const d of [...docs].sort((a, b) => (a.time < b.time ? -1 : 1))) { const t = of[d.id]; if (t && !born.has(t)) born.set(t, monthOf(d.time)); }
  for (const l of links) { const a = of[l.from], b = of[l.to]; if (!a || !b || a === b) continue; const at = [time.get(l.from), time.get(l.to)].sort().at(-1), k = [a, b].sort().join('|'); if (!met.has(k) || at < met.get(k)) met.set(k, at); }
  const out = []; let [y, m] = monthOf(now).split('-').map(Number); for (let i = 0; i < most; i++) { out.unshift(`${y}-${String(m).padStart(2, '0')}`); if (--m < 1) { m = 12; y--; } }
  let total = docs.filter((d) => monthOf(d.time) < out[0]).length; return out.map((month) => { const n = added.get(month) || 0; total += n; return { month, added: n, total, born: [...born].filter((x) => x[1] === month).map((x) => x[0]), met: [...met].filter((x) => monthOf(x[1]) === month).map((x) => x[0].split('|')) }; });
}

/** 長筆記拆成一張只講一件事的小卡。blocks → [{ title, text, ids:[原本的區塊] }]，沒有標題就一段一張 */
export function cardsFrom(blocks, plain) {
  const out = []; let head = '', now = null; const push = () => { if (now && now.text.trim().length > 7) out.push({ ...now, title: now.title || nameFrom(now.text) }); now = null; };
  for (const b of blocks || []) {
    const text = plain(b); if (b.type === 'heading') { push(); head = text; now = { title: head, text: '', ids: [b.id] }; continue; } if (!text) continue;
    const list = ['bullet', 'numbered', 'checkbox'].includes(b.type); if (now && (list || !now.text || (now.title && now.text.length + text.length < 260))) { now.text += (now.text ? '\n' : '') + (list ? '・' : '') + text; now.ids.push(b.id); if (!list && !now.title) now.title = ''; } else { push(); now = { title: '', text, ids: [b.id] }; }
  }
  push(); return out;
}
const nameFrom = (text) => { const s = String(text).split(/[。！？!?\n]/)[0].replace(/^・/, '').trim(), short = s.split(/[，,；;：:]/)[0]; const t = short.length > 5 ? short : s; return [...t].length > 28 ? [...t].slice(0, 28).join('') + '…' : t; };
