// 兩份規格差在哪裡：真的去比，不看改的人怎麼說。給人確認「會動到哪幾頁、資料會不會動」。
import { walk, list } from '../../../genesis/spec.mjs';
import { compOf } from '../../../genesis/catalog.mjs';
import { THEMES } from '../../../genesis/theme.mjs';

const j = (x) => JSON.stringify(x ?? null), bare = (n) => { const { children, ...rest } = n; return rest; };
const label = (n) => { const p = n.props || {}, t = [p.text, p.title, p.label, p.placeholder].find((x) => x && typeof x === 'string' && !x.includes('{{')); return `${compOf(n.type)?.name || n.type}${t ? `「${[...t].slice(0, 12).join('')}」` : ''}`; };
const flat = (o) => { const m = new Map(); walk(list(o.children), (n, i) => { m.set(n.id, { n, at: (i.parent?.id || '') + ':' + i.index }); }); return m; };
function screenDiff(a, b) {
  const A = flat(a), B = flat(b), out = []; for (const [id, x] of B) if (!A.has(id)) out.push({ how: 'add', text: label(x.n) }); else if (j(bare(A.get(id).n)) !== j(bare(x.n))) out.push({ how: 'edit', text: label(x.n) }); for (const [id, x] of A) if (!B.has(id)) out.push({ how: 'cut', text: label(x.n) });
  const { children: _a, ...ra } = a, { children: _b, ...rb } = b; if (ra.title !== rb.title) out.unshift({ how: 'edit', text: `名字從「${ra.title}」改成「${rb.title}」` }); else if (j(ra) !== j(rb)) out.push({ how: 'edit', text: '這一頁的設定' }); return out;
}
const nameIn = (spec, o) => (String(o.title || '').includes('{{') || !o.title ? `一筆${spec.tables.find((t) => t.id === o.of)?.name || ''}的內容` : o.title);
const byId = (l) => new Map(list(l).map((x) => [x.id, x]));
/** (舊, 新, { counts }) → { screens, tables, look, other, lost, empty }。counts：{ 資料表: 筆數 }，用來說明拿掉欄位會影響幾筆 */
export function diffSpec(a, b, { counts = {} } = {}) {
  const screens = [], tables = [], other = [], lost = [];
  for (const [key, word] of [['pages', '頁'], ['dialogs', '對話框']]) { const A = byId(a[key]), B = byId(b[key]); for (const [id, o] of B) { const old = A.get(id); if (!old) screens.push({ id, how: 'add', title: nameIn(b, o), icon: o.icon || 'file', word, lines: [] }); else { const lines = screenDiff(old, o); if (lines.length) screens.push({ id, how: 'edit', title: nameIn(b, o), icon: o.icon || 'file', word, lines }); } } for (const [id, o] of A) if (!B.has(id)) screens.push({ id, how: 'cut', title: nameIn(a, o), icon: o.icon || 'file', word, lines: [] }); }
  const A = byId(a.tables), B = byId(b.tables);
  for (const [id, t] of B) { const old = A.get(id); if (!old) { tables.push({ id, how: 'add', name: t.name, add: list(t.fields).map((f) => f.name), cut: [], edit: [] }); continue; } const f0 = byId(old.fields), f1 = byId(t.fields), add = [...f1.values()].filter((f) => !f0.has(f.id)).map((f) => f.name), cut = [...f0.values()].filter((f) => !f1.has(f.id)).map((f) => f.name), edit = [...f1.values()].filter((f) => f0.has(f.id) && j(f0.get(f.id)) !== j(f)).map((f) => f.name); if (add.length || cut.length || edit.length || old.name !== t.name) tables.push({ id, how: 'edit', name: t.name, add, cut, edit }); if (cut.length) lost.push({ table: t.name, fields: cut, count: counts[id] || 0 }); }
  for (const [id, t] of A) if (!B.has(id)) { tables.push({ id, how: 'cut', name: t.name, add: [], cut: list(t.fields).map((f) => f.name), edit: [] }); lost.push({ table: t.name, whole: true, fields: [], count: counts[id] || 0 }); }
  const look = []; if (j(a.theme) !== j(b.theme)) { const name = (t) => THEMES.find((x) => x[0] === t?.id)?.[1]; look.push(a.theme?.id !== b.theme?.id && name(b.theme) ? `換成「${name(b.theme)}」` : '顏色、字型或圓角'); } if (a.name !== b.name) look.push(`改名叫「${b.name}」`); if (a.icon !== b.icon || a.color !== b.color) look.push('圖示'); if (j(a.nav) !== j(b.nav)) look.push('選單');
  for (const [key, word] of [['actions', '動作'], ['automations', '自動化'], ['vars', '設定值']]) { const X = byId(a[key]), Y = byId(b[key]); for (const [id, o] of Y) if (!X.has(id)) other.push({ how: 'add', text: `${word}「${o.name || id}」` }); else if (j(X.get(id)) !== j(o)) other.push({ how: 'edit', text: `${word}「${o.name || id}」` }); for (const [id, o] of X) if (!Y.has(id)) other.push({ how: 'cut', text: `${word}「${o.name || id}」` }); }
  if (j(a.assistant) !== j(b.assistant)) other.push({ how: a.assistant ? 'edit' : 'add', text: `助手${b.assistant?.name ? `「${b.assistant.name}」` : ''}` });
  return { screens, tables, look, other, lost, empty: !screens.length && !tables.length && !look.length && !other.length };
}
/** 一句話說完 */
export function diffLine(d) { const n = (how) => d.screens.filter((s) => s.how === how && s.word === '頁').length, f = d.tables.reduce((s, t) => s + t.add.length, 0); return [n('add') && `多 ${n('add')} 頁`, n('edit') && `改 ${n('edit')} 頁`, n('cut') && `少 ${n('cut')} 頁`, f && `多 ${f} 個欄位`, d.look[0]].filter(Boolean).join('、') || (d.empty ? '沒有改到東西' : '小地方'); }
