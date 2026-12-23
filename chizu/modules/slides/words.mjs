// 一份簡報裡的所有文字，給全站搜尋用。開站就會載，所以只做最簡單的清理，不載解析器。
const bare = (t) => String(t).replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/(\*\*|==|~~|`|<\/?u>)/g, '');
const ofItems = (list) => (list || []).map((x) => [x.w, x.t, x.d].filter(Boolean).join('　')), ofTable = (t) => (t?.rows || []).map((r) => r.join('　'));
export const deckText = (o) => [o.title, ...(o.slides || []).flatMap((s) => [s.title, s.sub, s.by, ...(s.heads || []), ...ofItems(s.items), ...ofTable(s.table), ...(s.pics || []).map((p) => p.cap), ...(s.els || []).flatMap((e) => [e.t, ...ofItems(e.items), ...ofTable(e.table)]), s.notes])].filter((x) => typeof x === 'string' && x.trim()).map(bare).join('\n');
