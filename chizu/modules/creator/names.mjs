// 文章裡的名字自動變連結（純函式）。寫作、劇本、企劃書都可以用：
//   const list = nameList([{ id, title, aliases }]);  findNames(文字, list) → [{ from, to, id, title, text }]
//   linkText(文字, list, { skip:[id] }) → 同一段裡第一次提到的名字變成 [[名字]]；別名變成 [[本名|別名]]
//   linkBlocks(blocks, list, { skip }) → 沒有東西要改時回傳原本那個陣列
const SKIP = /\[\[[^\]]*\]\]|`[^`]*`|\]\([^)]*\)|https?:\/\/\S+|\$[^$]*\$/g, LATIN = /[A-Za-z0-9À-ɏ]/;
const PLACES = new Set(['paragraph', 'quote', 'callout', 'bullet', 'numbered', 'checkbox', 'toggle']);

export function nameList(entries) {
  const all = [];
  for (const e of entries || []) for (const text of [e.title, ...(e.aliases || [])]) { const t = String(text || '').trim(); if ([...t].length >= 2) all.push({ text: t, id: e.id, title: e.title }); }   // 只有一個字的名字太容易認錯
  return all.sort((a, b) => b.text.length - a.text.length);
}
export function findNames(text, list) {
  const s = String(text || ''), out = [], busy = []; for (const m of s.matchAll(SKIP)) busy.push([m.index, m.index + m[0].length]);
  const first = new Map(); for (const n of list) { const k = n.text[0].toLowerCase(); if (!first.has(k)) first.set(k, []); first.get(k).push(n); }
  for (let i = 0; i < s.length;) {
    const hole = busy.find(([a, b]) => i >= a && i < b); if (hole) { i = hole[1]; continue; }
    const hit = (first.get(s[i].toLowerCase()) || []).find((n) => s.substr(i, n.text.length).toLowerCase() === n.text.toLowerCase() && !(LATIN.test(n.text[0]) && LATIN.test(s[i - 1] || '')) && !(LATIN.test(n.text.at(-1)) && LATIN.test(s[i + n.text.length] || '')));
    if (!hit) { i++; continue; }
    out.push({ from: i, to: i + hit.text.length, id: hit.id, title: hit.title, text: s.substr(i, hit.text.length) }); i += hit.text.length;
  }
  return out;
}
export function linkText(text, list, { skip = [] } = {}) {
  const s = String(text || ''), done = new Set(skip); for (const n of list) if (s.includes(`[[${n.title}]]`) || s.includes(`[[${n.title}|`)) done.add(n.id);
  let out = '', at = 0;
  for (const h of findNames(s, list)) { if (done.has(h.id)) continue; done.add(h.id); out += s.slice(at, h.from) + (h.text === h.title ? `[[${h.title}]]` : `[[${h.title}|${h.text}]]`); at = h.to; }
  return at ? out + s.slice(at) : s;
}
export function linkBlocks(blocks, list, opts) {
  let changed = false; const next = (blocks || []).map((b) => { if (!PLACES.has(b.type) || !b.content) return b; const content = linkText(b.content, list, opts); if (content === b.content) return b; changed = true; return { ...b, content }; });
  return changed ? next : blocks;
}
/** 這段文字提到了誰，每個只算一次，照出現的先後 */
export const mentioned = (text, list) => [...new Set(findNames(String(text || '').replace(/\[\[([^\]|]*)(?:\|[^\]]*)?\]\]/g, '$1'), list).map((h) => h.id))];
