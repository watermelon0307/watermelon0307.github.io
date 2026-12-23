// 行內連結要查資料庫的部分：[[標題]] 對到哪個物件、長什麼樣子、點了去哪裡。
import { store } from '../core/store.mjs';
import { titleOf, iconOf, routeOf, kindInfo } from '../core/registry.mjs';
import { inlineText } from '../fmt/blocks.mjs';
import { walk } from '../fmt/blocks.mjs';

// 標題 → 物件的索引：一篇筆記可能有上百個連結，不能每個都把全部物件掃一遍。資料動過就重建
let index = null;
store.on(() => { index = null; });
const key = (s) => String(s || '').trim().toLowerCase();
export function findByTitle(title) {
  if (!index) { index = new Map(); for (const o of store.everything()) { const k = key(o.title); if (!k || o.deletedAt) continue; const x = index.get(k); if (!x || (o.kind === 'note') > (x.kind === 'note') || ((o.kind === 'note') === (x.kind === 'note') && o.updatedAt > x.updatedAt)) index.set(k, o); } }
  return index.get(key(title)) || null;
}
// 畫小方塊用：圖示、滑過的說明、有沒有這一篇。blocks 是目前這份內容（區塊引用要從裡面找）
export const lookFor = (blocks) => (k) => {
  if (k.t === 'blockref') { let hit = null; walk(blocks?.() || [], (b) => { if (b.id === k.target) { hit = b; return 'stop'; } }); return { title: hit ? inlineText(hit.content).slice(0, 40) || '這一段' : '引用的段落' }; }
  if (!k.target) return { icon: 'hash', title: k.heading };
  const o = findByTitle(k.target); return o ? { icon: iconOf(o), title: titleOf(o) } : { icon: 'file-text', title: k.target, missing: true };
};
export const routeFor = (k) => { const o = k.target && findByTitle(k.target); return o ? routeOf(o) + (k.block ? '?b=' + encodeURIComponent(k.block) : k.heading ? '?h=' + encodeURIComponent(k.heading) : '') : null; };
export const wiki = (o, alias) => ({ t: 'wiki', target: titleOf(o), text: alias || titleOf(o), ...(alias ? { alias } : {}), marks: new Map() });

// [[ 選單的候選：標題開頭符合的在前面，其次包含，最近改過的優先
export function suggestLinks(q, { kinds, limit = 8, not } = {}) {
  const s = key(q), out = [];
  for (const o of store.everything()) {
    if (o.deletedAt || o.archived || o.id === not || (kinds && !kinds.includes(o.kind))) continue;
    const k = kindInfo(o.kind); if (!k || k.linkable === false || !titleOf(o)) continue;
    const t = key(titleOf(o)), i = s ? t.indexOf(s) : 0; if (i < 0) continue;
    out.push({ o, r: (i === 0 ? 0 : 1) + (o.kind === 'note' || o.kind === 'project' ? 0 : 0.5) });
  }
  return out.sort((a, b) => a.r - b.r || b.o.updatedAt.localeCompare(a.o.updatedAt)).slice(0, limit).map((x) => x.o);
}
