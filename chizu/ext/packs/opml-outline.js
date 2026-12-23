/* chizu
{
  "id": "opml-outline", "name": "OPML 大綱", "version": "1.0.0", "author": "芝芝", "icon": "list-tree", "chizu": ">=1.0.0",
  "desc": "筆記的標題和清單存成 OPML，給心智圖和大綱軟體用；也能讀回來。",
  "permissions": [{ "id": "read:note", "why": "匯出你挑的那一則" }, { "id": "create:note", "why": "匯入時存成筆記" }],
  "exporters": [{ "id": "opml", "name": "匯出成 OPML 大綱", "for": "note", "ext": "opml" }],
  "importers": [{ "id": "opml", "name": "匯入 OPML 大綱", "accept": [".opml", ".xml"], "makes": "note", "sample": { "name": "旅行.opml", "text": "<opml version=\"2.0\">\n <head><title>京都三天</title></head>\n <body>\n  <outline text=\"第一天\">\n   <outline text=\"清水寺\"/>\n  </outline>\n  <outline text=\"第二天\"/>\n </body>\n</opml>" } }]
}
*/
const esc = (s) => String(s ?? '').replace(/[&<>"\n]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\n': '&#10;' }[c])), plain = (s) => String(s ?? '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/(\*\*|__|~~|==|`)/g, '');
const unesc = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, c) => (c[0] === '#' ? String.fromCodePoint(/^#x/i.test(c) ? parseInt(c.slice(2), 16) : +c.slice(1)) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[c.toLowerCase()] ?? m));
const LIST = new Set(['bullet', 'numbered', 'checkbox', 'toggle']);
/** 區塊 → 一層一層的大綱：標題照層級，清單照縮排，段落掛在最近的標題底下 */
function outline(blocks) {
  const root = { kids: [], at: 0 }, path = [root]; let deep = 0;
  for (const b of blocks || []) { const text = plain(b.content).trim(); if (!text) continue; const level = b.type === 'heading' ? (deep = b.level || 1) : deep + 1 + (LIST.has(b.type) ? b.indent || 0 : 0); while (path.length > 1 && path.at(-1).at >= level) path.pop(); const n = { text, kids: [], at: level, done: b.type === 'checkbox' ? !!b.checked : null }; path.at(-1).kids.push(n); path.push(n); } return root.kids;
}
const write = (list, pad) => list.map((n) => `${pad}<outline text="${esc(n.text)}"${n.done === null ? '' : ` _status="${n.done ? 'checked' : 'unchecked'}"`}${n.kids.length ? `>\n${write(n.kids, pad + '  ')}\n${pad}</outline>` : '/>'}`).join('\n');
chizu.exporter('opml', ({ object }) => { const kids = outline(object.blocks); if (!kids.length) throw new Error('這則筆記是空的，沒有可以匯出的內容'); return { name: `${object.title || '大綱'}.opml`, type: 'text/x-opml', data: `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head><title>${esc(object.title)}</title></head>\n  <body>\n${write(kids, '    ')}\n  </body>\n</opml>\n` }; });
chizu.importer('opml', ({ name, text }) => {
  if (!/<opml/i.test(text)) throw new Error('這不是 OPML 檔。它的開頭會有 <opml'); const out = []; let deep = 0, n = 0;
  for (const m of text.matchAll(/<(\/?)outline\b((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/gi)) { if (m[1]) { deep = Math.max(0, deep - 1); continue; } const t = /\btext\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[2]) || /\btitle\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[2]), url = /\b(?:xmlUrl|htmlUrl|url)\s*=\s*"([^"]*)"/i.exec(m[2]); const s = unesc(t?.[1] ?? t?.[2] ?? '').replace(/\s*\n\s*/g, ' ').trim(); if (s) { out.push(`${'  '.repeat(Math.min(deep, 6))}- ${url ? `[${s}](${unesc(url[1])})` : s}`); n++; } if (!m[3]) deep++; }
  const title = unesc(/<title>([^<]*)<\/title>/i.exec(text)?.[1] || '').trim() || name.replace(/\.\w+$/, ''); return { items: n ? [{ title, markdown: out.join('\n') }] : [], note: n ? `大綱有 ${n} 項。` : '這個檔案裡沒有大綱。' };
});
