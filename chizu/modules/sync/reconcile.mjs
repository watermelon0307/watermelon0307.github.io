// 把幾台裝置的內容合起來。每樣東西記一組「誰改過幾次」（版本向量）：看得出誰比較新、還是兩邊各改各的。
// 各改各的就從自己留的幾個舊樣子裡，挑對方也看過的最新那個當底稿，做三方合併；一邊刪、一邊改的，留著改過的。純計算，不碰資料庫。
import { merge3 } from '../../text/merge.mjs';
import { canonical } from '../../text/diff.mjs';

const META = new Set(['version', 'updatedAt', 'syncStatus']);
export const body = (o) => { const r = {}; for (const k of Object.keys(o)) if (!META.has(k) && o[k] !== undefined) r[k] = o[k]; return r; };
// 對方也看過的樣子裡最新的一個
const sum = (v) => Object.values(v).reduce((a, b) => a + b, 0), root = (l, vv) => (l || []).filter((s) => ['lt', 'eq'].includes(cmp(s.vv, vv))).sort((a, b) => sum(b.vv) - sum(a.vv))[0]?.o, KEEP = 6;
const note = (l = [], vv, o) => { if (l.some((s) => cmp(s.vv, vv) === 'eq')) return l; const n = [...l, { vv: { ...vv }, o }]; return n.length > KEEP ? [n[0], ...n.slice(2)] : n; };
const isPrefs = (o) => o.id[0] === '@';
/** 看有沒有改過用的記號：版本號每次修改都會變 */
export const stamp = (o) => (isPrefs(o) ? canonical(body(o)) : `${o.version || 0}|${o.updatedAt || ''}|${o.deletedAt || ''}`);
export function cmp(a = {}, b = {}) { let more = false, less = false; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = a[k] || 0, y = b[k] || 0; if (x > y) more = true; else if (x < y) less = true; } return more && less ? 'both' : more ? 'gt' : less ? 'lt' : 'eq'; }
const join = (a, b) => { const r = { ...a }; for (const k in b) r[k] = Math.max(r[k] || 0, b[k]); return r; }, same = (a, b) => canonical(body(a)) === canonical(body(b)), time = (o) => Date.parse(o.updatedAt) || 0;
/** 兩邊各改各的。順序固定（新的在前），兩台分別算出來才會一樣 */
function mix(base, a, b) {
  const [x, y] = time(a) !== time(b) ? (time(a) > time(b) ? [a, b] : [b, a]) : canonical(body(a)) < canonical(body(b)) ? [a, b] : [b, a];
  if (!base && !isPrefs(a)) return { o: x, lost: y };
  const B = body(base || {}), r = merge3(B, body(x), body(y), { prefer: 'both' }), o = r.result; if (!!x.deletedAt !== !!y.deletedAt) { const live = x.deletedAt ? y : x; if (!same({ ...B, deletedAt: null }, { ...body(live), deletedAt: null })) o.deletedAt = null; }
  return { o: { ...o, updatedAt: x.updatedAt }, lost: r.conflicts.length ? y : null, where: r.conflicts.map((c) => c.path) };
}
/**
 * local：Map(id→物件)；meta：{ id: { vv, k, gone } }；base：{ id: [{ vv, o }] 這樣東西最近幾次的樣子 }；remotes：[{ items:[{ id, vv, o }|{ id, vv, gone }] }]；me：這台的編號
 * → { put, gone, conflicts:[{ id, mine, lost }], changed }；meta 和 base 直接改
 */
export function reconcile({ local, meta, base, remotes, me, chooseWhole }) {
  const versions=new Map();
  const put = new Map(), gone = new Set(), conflicts = [], bump = (m) => { m.vv = { ...m.vv, [me]: (m.vv[me] || 0) + 1 }; }; let changed = false;
  for (const o of local.values()) { const k = stamp(o), m = meta[o.id]; if (!m) { meta[o.id] = { vv: isPrefs(o) ? {} : { [me]: 1 }, k }; changed = true; } else if (m.gone || m.k !== k) { bump(m); m.k = k; delete m.gone; changed = true; } }
  for (const id in meta) if (!meta[id].gone && !local.has(id)) { bump(meta[id]); meta[id].gone = true; delete meta[id].k; delete base[id]; changed = true; }
  const now = (id) => put.get(id) || (gone.has(id) ? null : local.get(id) || null), take = (id, o, vv) => { const old = now(id), n = { ...o, version: isPrefs(o) ? 0 : Math.max((old?.version || 0) + 1, o.version || 1) }; put.set(id, n); gone.delete(id); meta[id] = { vv, k: stamp(n) }; };
  for (const r of remotes) for (const e of r.items) {
    const m = meta[e.id], mine = now(e.id), c = m ? cmp(m.vv, e.vv) : 'lt';
    if (c === 'eq' || c === 'gt') continue; changed = true;
    if (c === 'lt') { if (e.gone) { if (mine) gone.add(e.id); put.delete(e.id); meta[e.id] = { vv: e.vv, gone: true }; delete base[e.id]; } else { const o = isPrefs(e.o) && mine && !base[e.id] ? { ...e.o, v: { ...mine.v, ...e.o.v } } : e.o; take(e.id, o, e.vv); if (o !== e.o && !same(o, e.o)) bump(meta[e.id]); if (o !== e.o) base[e.id] = note(base[e.id], e.vv, e.o); } continue; }
    const vv = join(m.vv, e.vv);
    if (m.gone && e.gone) { m.vv = vv; continue; }
    if (e.gone) { m.vv = vv; bump(m); continue; }
    if (m.gone) { take(e.id, e.o, vv); bump(meta[e.id]); continue; }
    if (same(mine, e.o)) { m.vv = vv; continue; }
    if(chooseWhole){
      // 同一筆金額與帳戶、幣別不能分欄拼湊。等完整清單到齊再請本人挑選。
      const group=versions.get(e.id)||[{o:mine,vv:m.vv,local:!!local.get(e.id)&&same(local.get(e.id),mine)}];
      if(!group.some(x=>same(x.o,e.o)))group.push({o:e.o,vv:e.vv,device:r.name,source:r.id});
      versions.set(e.id,group);
      m.vv=vv;
      bump(m);
      continue;
    }
    const x = mix(root(base[e.id], e.vv), mine, e.o); if (!same(x.o, mine)) take(e.id, x.o, vv); else meta[e.id].vv = vv; if (!same(x.o, e.o)) bump(meta[e.id]); base[e.id] = note(base[e.id], e.vv, e.o); if (x.lost && !isPrefs(mine)) conflicts.push({ id: e.id, mine, lost: x.lost, where: x.where || [] });
  }
  if(versions.size){
    const picks=chooseWhole(versions);
    for(const [id,group] of versions){
      const mine=now(id),chosen=group[picks.get(id)];
      if(!chosen)throw Error('請先選擇要保留的版本。');
      if(!same(mine,chosen.o))take(id,chosen.o,meta[id].vv);
      for(const other of group)if(other!==chosen)
        conflicts.push({id,mine,lost:other.o,resolved:true});
    }
  }
  for (const id in meta) if (id[0] === '@' && !Object.keys(meta[id].vv).length) { bump(meta[id]); changed = true; }
  for (const id in meta) if (!meta[id].gone) { const o = now(id); if (o) base[id] = note(base[id], meta[id].vv, o); }
  return { put: [...put.values()], gone: [...gone], conflicts, changed };
}
export const entries = (local, meta) => Object.keys(meta).map((id) => (meta[id].gone ? { id, vv: meta[id].vv, gone: true } : { id, vv: meta[id].vv, o: local.get(id) })).filter((e) => e.gone || e.o);
