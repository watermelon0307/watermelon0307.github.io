// 安裝、更新、停用、移除、還原。每個外掛是一筆 kind:'ext' 的物件，檔案本身放在 blobs；安裝前先用 inspect 看清楚內容和權限。
//   const look = await inspect(檔案或位元組)　→ { pack, now, change:'new'|'update'|'same'|'older', added:[多要的權限], why }
//   await install(look.pack, { from })　await setOn(id, false)　await remove(id)　await restore(id)　await goBack(id)
import { store } from '../core/store.mjs';
import { blobs } from '../core/blobs.mjs';
import { secrets } from '../core/secrets.mjs';
import { nowISO } from '../core/time.mjs';
import { readPack, PackError } from './pack.mjs';
import { whyNot, cmpVersion } from './manifest.mjs';
import { kindsIn } from './kinds.mjs';
import { addedPerms, carryGrants, choices } from './perms.mjs';
import { allExts, extOf, closeExt, tellConfig, forgive } from './run.mjs';
import { secretName } from './api.mjs';
import * as goods from './goods.mjs';

const QUIET = { undo: false, source: 'user' }, KEEP_OLD = 3;
export { allExts, extOf };
export const goneExts = () => store.all('ext', { trash: true }).filter((r) => !extOf(r.extId));
const anyOf = (extId) => extOf(extId) || goneExts().find((r) => r.extId === extId) || null;

/** 只看內容，不安裝。讀不懂時丟 PackError */
export async function inspect(input) {
  const pack = await readPack(input), m = pack.manifest, now = extOf(m.id), c = now ? cmpVersion(m.version, now.version) : 1;
  return { pack, now, change: !now ? 'new' : now.hash === pack.hash ? 'same' : c >= 0 ? 'update' : 'older', added: now ? addedPerms(now.manifest, m) : [], why: whyNot(m) };
}
/** 安裝或更新。from：{ type:'chizu'|'file'|'url'|'feed', url, feed }　config：先填好的設定 */
export async function install(pack, { from = { type: 'file' }, config } = {}) {
  const m = pack.manifest, why = whyNot(m); if (why) throw new PackError(why); const old = anyOf(m.id), pkg = await blobs.put(new Blob([pack.bytes], { type: 'application/octet-stream' }), { name: `${m.name} ${m.version}（外掛）` });
  const fields = { title: m.name, icon: m.icon, desc: m.desc, extId: m.id, version: m.version, author: m.author, kinds: kindsIn(m), manifest: m, pkg, hash: pack.hash, size: pack.size, from, on: true, updated: nowISO() }; let rec;
  if (old) { const past = old.hash === pack.hash ? old.old || [] : [{ version: old.version, pkg: old.pkg, hash: old.hash, size: old.size, manifest: old.manifest, at: nowISO() }, ...(old.old || [])]; for (const p of past.slice(KEEP_OLD)) blobs.remove(p.pkg).catch(() => {}); rec = store.update(old.id, { ...fields, deletedAt: null, config: { ...old.config, ...config }, grants: carryGrants(old.grants, m), old: past.slice(0, KEEP_OLD) }, { ...QUIET, label: `更新「${m.name}」` }); }
  else rec = store.create('ext', { ...fields, config: config || {}, grants: carryGrants({}, m), old: [] }, { ...QUIET, label: `安裝「${m.name}」` });
  closeExt(m.id); forgive(m.id); await goods.put(rec); return rec;
}
export async function setOn(extId, on) { const r = extOf(extId); if (!r || r.on === on) return r; const next = store.update(r.id, { on }, { ...QUIET, label: `${on ? '打開' : '停用'}「${r.title}」` }); if (on) { forgive(extId); await goods.put(next); } else { closeExt(extId); goods.hide(next); } return next; }
/** 移除：放進垃圾桶，之後可以還原；填過的金鑰馬上刪掉 */
export function remove(extId) {
  const r = extOf(extId); if (!r) return; closeExt(extId); goods.drop(r); for (const c of r.manifest.config || []) if (c.type === 'secret') secrets.remove(secretName(extId, c.id));
  store.remove([r.id, ...store.all('extdata').filter((o) => o.extId === extId).map((o) => o.id)], { ...QUIET, label: `移除「${r.title}」` });
}
export async function restore(extId) { const r = goneExts().find((x) => x.extId === extId); if (!r) return null; store.restore([r.id, ...store.all('extdata', { trash: true }).filter((o) => o.extId === extId).map((o) => o.id)], { ...QUIET, label: `還原「${r.title}」` }); const now = extOf(extId); if (now.on) await goods.put(now); return now; }
/** 完全刪掉：檔案、設定、它自己存的資料都清掉，不能還原 */
export async function forget(extId) { const list = goneExts().filter((x) => x.extId === extId); for (const r of list) await blobs.remove([r.pkg, ...(r.old || []).map((o) => o.pkg)].filter(Boolean)).catch(() => {}); await store.destroy([...list.map((r) => r.id), ...store.all('extdata', { trash: true }).filter((o) => o.extId === extId).map((o) => o.id)]); }
/** 換回上一版 */
export async function goBack(extId) { const r = extOf(extId), p = r?.old?.[0]; if (!p) return null; const next = store.update(r.id, { title: p.manifest.name, icon: p.manifest.icon, desc: p.manifest.desc, version: p.version, author: p.manifest.author, kinds: kindsIn(p.manifest), manifest: p.manifest, pkg: p.pkg, hash: p.hash, size: p.size, grants: carryGrants(r.grants, p.manifest), old: r.old.slice(1), updated: nowISO() }, { ...QUIET, label: `「${r.title}」換回 ${p.version}` }); closeExt(extId); forgive(extId); await goods.put(next); return next; }

export function setGrant(extId, perm, state) { const r = extOf(extId); if (!r || !choices(perm).includes(state)) return; store.update(r.id, { grants: { ...r.grants, [perm]: state } }, { ...QUIET, label: `改「${r.title}」的權限` }); }
/** 改設定。金鑰放進 Secret Manager，只准送到說明書寫的那幾個網站 */
export async function setConfig(extId, id, value) {
  const r = extOf(extId), f = r?.manifest.config.find((c) => c.id === id); if (!f) return;
  if (f.type === 'secret') { const name = secretName(extId, id); if (value) await secrets.set(name, value, { hosts: r.manifest.permissions.filter((p) => p.type === 'net').map((p) => (p.host[0] === '@' ? hostIn(r, p.host.slice(1)) : p.host)).filter(Boolean), note: `外掛「${r.title}」用的` }); else secrets.remove(name); store.update(r.id, { updated: nowISO() }, QUIET); }
  else store.update(r.id, { config: { ...r.config, [id]: value } }, { ...QUIET, label: `改「${r.title}」的設定` }); tellConfig(extOf(extId));
}
const hostIn = (r, field) => { try { return new URL(r.config?.[field]).hostname; } catch { return ''; } };
