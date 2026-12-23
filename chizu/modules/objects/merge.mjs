// 找出「可能是同一個」的物件，合併時把別處提到它的地方全部改過來。
const val = (x) => (typeof x === 'string' ? x : x?.value || ''), squash = (s) => String(s || '').toLowerCase().replace(/[\s·．・,，.。\-_'"’（）()]/g, ''), digits = (v) => String(v || '').replace(/\D/g, '').replace(/^886/, '0').slice(-9);
const keysOf = (o) => [...(o.phones || []).map((p) => digits(val(p))).filter((d) => d.length >= 8).map((d) => ['電話一樣', 'tel' + d]), ...(o.emails || []).map((e) => squash(val(e))).filter(Boolean).map((e) => ['Email 一樣', 'mail' + e]), ...[o.title, o.nick].map(squash).filter((s) => s.length > 1).map((s) => ['名字一樣', 'name' + s]), ...(o.address ? [['地址一樣', 'addr' + squash(o.address)]] : []), ...(o.props?.isbn ? [['ISBN 一樣', 'isbn' + digits(o.props.isbn)]] : []), ...(o.props?.serial ? [['序號一樣', 'sn' + squash(o.props.serial)]] : [])];
/** 一批同種類的物件 → [{ a, b, why }]；說過「不是同一個」的不再出現 */
export function findDupes(list) {
  const seen = new Map(), out = new Map(); for (const o of [...list].sort((x, y) => (x.createdAt < y.createdAt ? -1 : 1))) for (const [why, k] of keysOf(o)) { const a = seen.get(k); if (!a) { seen.set(k, o); continue; } if (a.id === o.id || a.notSame?.includes(o.id) || o.notSame?.includes(a.id)) continue; const id = a.id + '|' + o.id; if (!out.has(id)) out.set(id, { a, b: o, why }); }
  return [...out.values()];
}
const SKIP = new Set(['id', 'kind', 'createdAt', 'updatedAt', 'version', 'deletedAt', 'archived', 'pinned', 'order', 'links', 'collectionId', 'home', 'notSame', 'mergedInto', 'uid', 'sample']);
export const LABELS = { title: '名稱', nick: '暱稱', company: '公司', role: '職稱', birthday: '生日', address: '地址', met: '怎麼認識的', likes: '喜好', next: '下次想聊', every: '多久聯絡一次', avatar: '照片', cover: '圖片', lat: '位置', color: '顏色', icon: '圖示' };
const blank = (v) => v == null || v === '' || (Array.isArray(v) && !v.length), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const idOf = (x) => (x && typeof x === 'object' ? x.id || digits(val(x)) || squash(val(x)) || JSON.stringify(x) : squash(x)), keyFor = (k, x) => (k === 'phones' ? digits(val(x)) : k === 'emails' || k === 'addresses' || k === 'socials' ? squash(val(x)) : idOf(x));
const union = (k, a, b) => { const seen = new Set(); return [...a, ...b].filter((x) => { const id = keyFor(k, x); if (seen.has(id)) return false; seen.add(id); return true; }); };
/** 合併後的樣子：空的補上、清單併起來、文字備註接在一起；兩邊都有而且不一樣的列出來給人選 */
export function mergePlan(a, b) {
  const patch = {}, conflicts = []; const each = (x, y, put, path) => {
    for (const k of new Set([...Object.keys(x || {}), ...Object.keys(y || {})])) {
      if (!path && SKIP.has(k)) continue; const p = x?.[k], q = y?.[k]; if (blank(q) || same(p, q)) continue;
      if (k === 'props' && !path) { const props = { ...(p || {}) }; each(p, q, (kk, v) => { props[kk] = v; }, 'props'); if (!same(props, p)) put('props', props); continue; }
      if (blank(p)) put(k, q); else if (Array.isArray(p) && Array.isArray(q)) { const u = union(k, p, q); if (u.length !== p.length) put(k, u); } else if (k === 'note' && typeof p === 'string') { if (!p.includes(q)) put(k, q.includes(p) ? q : `${p}\n\n${q}`); } else if (k === 'title' && squash(p) === squash(q)) continue; else if (k !== 'lng' && typeof p !== 'object') conflicts.push({ key: path ? `${path}.${k}` : k, a: p, b: q });
    }
  }; each(a, b, (k, v) => { patch[k] = v; }); if (b.title && squash(b.title) !== squash(a.title) && 'nick' in a && blank(a.nick) && !patch.nick) patch.nick = b.title; return { patch, conflicts };
}
/** 把物件裡提到舊編號的地方全部換成新的（連結、負責人、參加的人、筆記裡的提及…），重複的連結只留一個 */
export function swapId(o, from, to) { const text = JSON.stringify(o); if (!text.includes(from)) return null; const next = JSON.parse(text.split(from).join(to)), patch = {}; if (next.links) { const seen = new Set(); next.links = next.links.filter((l) => { const k = `${l.to}|${l.rel || ''}`; if (l.to === o.id || seen.has(k)) return false; seen.add(k); return true; }); } for (const k of Object.keys(next)) if (k !== 'id' && !same(next[k], o[k])) patch[k] = next[k]; return patch; }
/** 真的合併：picks 是有衝突時選「b」的欄位。一次復原整件事 */
export function applyMerge(store, keepId, dropId, picks = []) {
  const a = store.peek(keepId), b = store.peek(dropId); if (!a || !b || a.kind !== b.kind) throw new Error('只有同一種東西可以合併'); const { patch, conflicts } = mergePlan(a, b), props = { ...(patch.props || a.props) };
  for (const c of conflicts) if (picks.includes(c.key)) { if (c.key.startsWith('props.')) { props[c.key.slice(6)] = c.b; patch.props = props; } else patch[c.key] = c.b; }
  let moved = 0; const undoStep = store.tx(`合併「${a.title}」`, () => {
    for (const o of store.everything()) if (o.id !== keepId && o.id !== dropId) { const p = swapId(o, dropId, keepId); if (p) { store.update(o.id, p, { keepTime: true }); moved++; } }
    const links = [...(a.links || []), ...(b.links || [])].filter((l, i, all) => l.to !== keepId && l.to !== dropId && all.findIndex((x) => x.to === l.to && x.rel === l.rel) === i); store.update(keepId, { ...patch, links }); store.update(dropId, { mergedInto: keepId }); store.remove(dropId);
  }); return { moved, undoStep };
}
export const notSame = (store, a, b) => store.tx('不是同一個', () => { store.update(a, { notSame: [...new Set([...(store.peek(a).notSame || []), b])] }); });
