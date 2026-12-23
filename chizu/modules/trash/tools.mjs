// 芝芝用的：清空垃圾桶、把東西放回來
import { store } from '../../core/store.mjs';
import { kinds } from '../../core/registry.mjs';
import { today, ymd, addDays } from '../../core/time.mjs';
import { inTrash, purge, putBack, nameOf, kindName } from './purge.mjs';
import { has } from '../../core/find.mjs';

const names = (l, n = 6) => l.slice(0, n).map((o) => `・${nameOf(o)}（${kindName(o.kind)}）`).join('\n') + (l.length > n ? `\n・還有 ${l.length - n} 筆` : '');
const kindOf = (s) => (s ? kinds.get(s)?.kind || [...kinds.values()].find((k) => k.name === s)?.kind || null : null);
function chosen({ kind, olderThanDays } = {}) { const k = kindOf(kind); if (kind && !k) throw new Error(`沒有「${kind}」這種東西`); const edge = olderThanDays ? addDays(today(), -olderThanDays) : ''; return inTrash().filter((o) => (!k || o.kind === k) && (!edge || ymd(new Date(o.deletedAt)) <= edge)); }
function wanted({ ids, query, kind, all, latest } = {}) {
  if (ids?.length) return inTrash().filter((o) => ids.includes(o.id)); let list = chosen({ kind }); const q = (query || '').trim().toLowerCase();
  if (q) { list = list.filter((o) => has(nameOf(o), q)); const same = list.filter((o) => nameOf(o).toLowerCase() === q); if (same.length) list = same; } else if (latest || (!all && !kind)) list = list.slice(0, 1);
  if (!list.length) throw new Error(q ? `垃圾桶裡找不到「${query}」` : '垃圾桶是空的'); if (list.length > 1 && !all) throw new Error(`有 ${list.length} 個符合，說清楚要哪一個，或說全部放回：\n${names(list)}`); return list;
}
export const trashTools = [
  { name: 'empty_trash', title: '清空垃圾桶', icon: 'trash', perm: 'delete', always: true, keywords: '永久刪除 清空 回收站', desc: '永久刪除垃圾桶裡的東西，不能復原。可以只清某一種，或只清放了幾天以上的',
    params: { type: 'object', properties: { kind: { type: 'string', description: '只清這一種，例如 note、task' }, olderThanDays: { type: 'integer', minimum: 1, description: '只清放了幾天以上的' } } },
    bulk: (a) => chosen(a).length, brief: () => '清空垃圾桶', preview: (a) => { const l = chosen(a); return l.length ? `會永久刪除 ${l.length} 筆，不能復原：\n${names(l)}` : '垃圾桶裡沒有符合的東西。'; },
    match: (t) => (/^(?:請|幫我)?(?:把)?清(?:空|掉|理)(?:一下)?(?:垃圾桶|回收站|資源回收桶)|(?:垃圾桶|回收站)(?:裡的?)?(?:東西)?(?:全部)?(?:清空|清掉|刪掉)/.test(t.trim()) ? { args: {}, score: 0.95 } : null),
    async run(a) { const l = chosen(a); if (!l.length) return { message: '垃圾桶裡沒有符合的東西。' }; const r = await purge(l.map((o) => o.id)); return { message: `永久刪除了 ${r.n} 筆${r.files ? `，還有 ${r.files} 個沒人用的附件` : ''}。`, data: r }; } },
  { name: 'restore_from_trash', title: '從垃圾桶放回', icon: 'undo-2', perm: 'update', keywords: '還原 救回 放回 誤刪', desc: '把垃圾桶裡的東西放回原本的地方；沒說是哪一個，就是最近刪掉的那個',
    params: { type: 'object', properties: { query: { type: 'string', description: '名稱裡的字' }, ids: { type: 'array', items: { type: 'string' } }, kind: { type: 'string' }, all: { type: 'boolean', description: '符合的全部放回' }, latest: { type: 'boolean', description: '最近刪掉的那個' } } },
    bulk: (a) => { try { return wanted(a).length; } catch { return 1; } }, brief: (a) => (a.query ? `放回「${a.query}」` : '放回最近刪掉的'), preview: (a) => { const l = wanted(a); return `會放回 ${l.length} 筆：\n${names(l)}`; },
    match: (t) => { const m = /^(?:請|幫我)?(?:把)?(.{0,30}?)(?:從(?:垃圾桶|回收站)(?:裡)?)(?:放回來?|還原|救回來?|拿回來?|復原)/.exec(t.trim()) || /^(?:請|幫我)?(?:救回|放回|還原)(?:垃圾桶裡的)(.{0,30})$/.exec(t.trim()); if (m) return { args: m[1]?.trim() ? { query: m[1].replace(/^[「『]|[」』]$/g, '').trim() } : { latest: true }, score: 0.93 }; return /(?:救|拿|放)回.{0,4}剛(?:剛|才)?刪(?:掉|除)?的/.test(t) ? { args: { latest: true }, score: 0.92 } : null; },
    run(a) { const l = wanted(a), ids = putBack(l.map((o) => o.id)), more = ids.length - l.length; return { message: l.length === 1 ? `「${nameOf(l[0])}」放回來了${more ? '，原本放它的地方也一起' : ''}。` : `放回了 ${l.length} 筆。`, ids: l.map((o) => o.id), data: l.map((o) => ({ id: o.id, title: nameOf(o) })) }; } }
];
