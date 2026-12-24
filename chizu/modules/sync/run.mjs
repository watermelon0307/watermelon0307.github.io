// 同步怎麼跑：每台裝置只寫自己的檔案（devices/編號），讀別台的來合併，所以不會互相蓋掉。
//   chizu.json 格式與密碼的鹽　devices/<裝置>.gz 那台的全部內容　files/<blob> 圖片錄音，一個一份
import { signal, untracked } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { db } from '../../core/db.mjs';
import { blobs, blobIdsIn } from '../../core/blobs.mjs';
import { secrets } from '../../core/secrets.mjs';
import { shortId } from '../../core/id.mjs';
import { nowISO } from '../../core/time.mjs';
import { titleOf } from '../../core/registry.mjs';
import { reconcile, entries } from './reconcile.mjs';
import { folderRemote, davRemote, s3Remote, SyncError } from './remotes.mjs';
import { packJSON, openJSON, keyFrom, lock, unlock, b64, unb64 } from './pack.mjs';

export const S_DAV = '同步 WebDAV', S_S3 = '同步 S3', S_PASS = '同步密碼';
export const state = signal({ busy: false, step: '', error: null }), here = signal(null);
const PREF = /^(ai\.(about|tone|memory|rules|persona|limits|kinds)|cal\.(buffer|hours|lunar|protect|remind|snooze|step)|week\.first|focus\.(prefs|minutes)|keys\.custom|journal\.(paper|stk|tape|pen)|notes\.daily|tasks\.(home|roll|sort|views)|projects\.views|theme\.mine|remind\.quiet|today\.layouts)$/;
const prefs = () => ({ id: '@prefs', kind: '@prefs', v: Object.fromEntries(Object.entries(settings.dump()).filter(([k]) => PREF.test(k))) });
export const target = () => settings.get('sync.to', null);
export const canFolder = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window;
const guess = () => { const u = navigator.userAgent; return /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad' : /iPhone/.test(u) ? 'iPhone' : /Android/.test(u) ? (/Mobile/.test(u) ? 'Android 手機' : 'Android 平板') : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows 電腦' : '電腦'; };
export async function device() { let id = await db.kvGet('sync:dev'); if (!id) { id = shortId(10); await db.kvSet('sync:dev', id); } return (here.value = { id, name: settings.peek('sync.name') || guess() }); }

export async function remoteOf(to, { ask = false } = {}) {
  if (to.type !== 'folder' && settings.peek('ai.localOnly', false)) throw new SyncError('純本機模式開著，內容不會送出去。要同步的話，先到隱私關掉它，或改用資料夾。', { local: true });
  if (to.type === 'folder') { const h = await db.kvGet('sync:dir'); if (!h) throw new SyncError('資料夾不見了，重新選一次。', { again: true }); if (h.queryPermission && (await h.queryPermission({ mode: 'readwrite' })) !== 'granted' && (!ask || (await h.requestPermission({ mode: 'readwrite' })) !== 'granted')) throw new SyncError('要再按一次，允許芝芝讀寫這個資料夾。', { again: true }); return folderRemote(h); }
  return to.type === 'dav' ? davRemote({ ...to, secret: S_DAV }) : s3Remote({ ...to, secret: S_S3 });
}
async function openRoom(r) {
  const raw = await r.get('chizu.json'), pass = (await secrets.has(S_PASS)) ? await secrets.use(S_PASS) : ''; let info = null; if (raw) try { info = JSON.parse(new TextDecoder().decode(raw)); } catch { throw new SyncError('那裡的 chizu.json 讀不懂，換一個空的資料夾。'); }
  if (info && info.format > 1) throw new SyncError('那裡的資料是比較新的芝芝寫的，先更新這台。'); if (info?.salt && !pass) throw new SyncError('那裡的內容有上密碼，填同一個密碼才能一起用。', { pass: true }); if (info && !info.salt && pass) throw new SyncError('那裡原本沒有上密碼。把密碼清空，或換一個新的資料夾。', { pass: true });
  if (info) { if (!info.salt) return null; const k = await keyFrom(pass, unb64(info.salt)); await unlock(unb64(info.check), k); return k; }
  const salt = pass && crypto.getRandomValues(new Uint8Array(16)), k = pass ? await keyFrom(pass, salt) : null; await r.put('chizu.json', new TextEncoder().encode(JSON.stringify({ app: 'chizu', format: 1, ...(k && { salt: b64(salt), check: b64(await lock(new TextEncoder().encode('chizu'), k)) }) }))); return k;
}
const say = (step) => { state.value = { ...state.peek(), busy: true, step, error: null }; };
async function each(list, n, fn) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) await fn(list[i++]); })); }

let going = null;
/** 同步一次。ask：可以跳出權限視窗；sure：確認過要刪很多東西 */
export function sync(opt = {}) { if (going) return going; const job = () => once(opt); going = (navigator.locks ? navigator.locks.request('chizu-sync', job) : job()).finally(() => { going = null; }); return going; }
async function once({ ask = false, sure = false } = {}) {
  const to = settings.peek('sync.to'); if (!to || store.isTemporary()) return null; say('連線中');
  try {
    const r = await remoteOf(to, { ask }), key = await openRoom(r), mark = to.at || '', kept = (await db.kvGet('sync:state')) || {}, fresh = kept.mark !== mark, before = fresh ? await db.kvGet('sync:dev') : '';
    if (fresh) await db.kvDel('sync:dev'); const me = await device(), st = fresh ? { mark, meta: {}, base: {}, tags: {} } : kept, meta = structuredClone(st.meta), base = { ...st.base }, tags = { ...st.tags };
    say('看其他裝置'); const list = await r.list('devices'), remotes = [], who = []; for (const [n, f] of list) { const id = n.replace(/\.gz$/, ''); if (id === me.id || id === before || n === id) continue; if (tags[id]?.tag === f.tag ) { who.push(tags[id]); continue; } const raw = await r.get('devices/' + n); if (!raw) continue; const d = await openJSON(raw, key); remotes.push(d); tags[id] = { id, name: d.name, at: d.at, tag: f.tag, blobs: d.blobs }; who.push(tags[id]); } for (const id in tags) if (!list.has(id + '.gz')) delete tags[id];
    say('合併'); await store.flush(); const local = new Map([...store.everything(), ...store.everything({ trash: true })].map((o) => [o.id, o])); local.set('@prefs', prefs()); const had = Object.keys(meta).filter((id) => !meta[id].gone).length, lost = Object.keys(meta).filter((id) => !meta[id].gone && !local.has(id)).length; if (!sure && lost > 20 && lost > had / 2) throw new SyncError(`這台少了 ${lost} 樣東西。繼續的話，其他裝置上的也會一起刪掉。`, { many: lost });
    const out = reconcile({ local, meta, base, remotes, me: me.id }); if (!sure && out.gone.length > 20 && out.gone.length > local.size / 2) throw new SyncError(`其他裝置刪掉了 ${out.gone.length} 樣，這台也會跟著刪。`, { many: out.gone.length });
    const late = new Set(); for (const id of [...out.put.map((o) => o.id), ...out.gone]) if (id[0] !== '@' && (store.peek(id) || null) !== (local.get(id) || null)) late.add(id);           // 合併的時候使用者正好在改：這一樣留到下一次
    for (const id of late) { if (st.meta[id]) meta[id] = structuredClone(st.meta[id]); else delete meta[id]; if (st.base[id]) base[id] = st.base[id]; else delete base[id]; } const put = out.put.filter((o) => !late.has(o.id)), gone = out.gone.filter((id) => !late.has(id)), clash = [];
    for (const c of out.conflicts) if (!late.has(c.id)) { await db.addVersion({ obj: c.id, at: nowISO(), reason: '兩台都改了，沒採用的那一份', label: '', version: 0, data: c.lost }); clash.push({ id: c.id, title: titleOf(c.lost), at: nowISO() }); }
    const pf = put.find((o) => o.id === '@prefs'), objs = put.filter((o) => o.id[0] !== '@'); if (objs.length) store.importRaw(objs, { overwrite: true }); if (gone.length) await store.destroy(gone); if (pf) untracked(() => { for (const k of new Set([...Object.keys(prefs().v), ...Object.keys(pf.v || {})])) if (PREF.test(k)) settings.set(k, pf.v[k]); }); await store.flush();
    const all = new Map([...store.everything(), ...store.everything({ trash: true })].map((o) => [o.id, o])), p2 = prefs(); all.set('@prefs', p2); for (const o of objs) if (meta[o.id] && !all.has(o.id)) delete meta[o.id];
    // 檔案：這台有、那邊沒有的送上去；用得到、這台沒有的拿下來
    const used = blobIdsIn([...all.values()]), mine = new Map((await blobs.all()).map((b) => [b.id, b])), files = used.size ? await r.list('files') : new Map(), up = [...used].filter((id) => mine.has(id) && !files.has(id)), down = [...used].filter((id) => !mine.has(id) && files.has(id)), info = new Map(who.flatMap((d) => d.blobs || []).map((b) => [b.id, b])); let n = 0;
    await each(up, 3, async (id) => { say(`上傳檔案 ${++n}／${up.length}`); const b = new Uint8Array(await mine.get(id).blob.arrayBuffer()); await r.put('files/' + id, key ? await lock(b, key) : b); }); n = 0;
    await each(down, 3, async (id) => { say(`下載檔案 ${++n}／${down.length}`); let b = await r.get('files/' + id); if (!b) return; if (key) b = await unlock(b, key); const m = info.get(id) || {}; await db.write('blobs', [{ id, blob: new Blob([b], { type: m.mime }), name: m.name || '檔案', mime: m.mime || 'application/octet-stream', size: b.length, at: m.at || nowISO() }]); });
    const fp = `${me.name}|${[...all.values()].length}|${Object.keys(meta).length}|${[...used].filter((id) => mine.has(id)).length}`; let sent = false;
    if (out.changed || late.size || st.fp !== fp || !list.has(me.id + '.gz')) { say('存上去'); const keep = [...used].map((id) => mine.get(id)).filter(Boolean).map(({ id, name, mime, size, at }) => ({ id, name, mime, size, at })), items = entries(all, meta); await r.put(`devices/${me.id}.gz`, await packJSON({ format: 1, id: me.id, name: me.name, at: nowISO(), items, blobs: keep }, key)); sent = true; }
    if (before && list.has(before + '.gz')) await r.del(`devices/${before}.gz`); await db.kvSet('sync:state', { mark, meta, base, tags: late.size ? st.tags : tags, fp: late.size ? '' : fp }); if (clash.length) settings.set('sync.clash', (l = []) => [...clash, ...l.filter((x) => !clash.some((c) => c.id === x.id))].slice(0, 30)); if (down.length) dispatchEvent(new CustomEvent('chizu:blobs'));
    const res = { at: nowISO(), got: objs.length + gone.length, sent, files: up.length + down.length, clash: clash.length, devices: who.map(({ id, name, at }) => ({ id, name, at })) }; settings.set('sync.last', res); state.value = { busy: false, step: '', error: null }; return res;
  } catch (e) { const err = e instanceof SyncError ? e : new SyncError(e.message || '同步沒有成功'); state.value = { busy: false, step: '', error: { text: err.message, ...err } }; if (!(e instanceof SyncError)) console.warn('同步', e); throw err; }
}
export async function dropDevice(id) { const r = await remoteOf(settings.peek('sync.to')); await r.del(`devices/${id}.gz`); settings.set('sync.last', (l) => l && { ...l, devices: l.devices.filter((d) => d.id !== id) }); }
/** 接上一個地方：先試一次連線和讀寫，成功才記住 */
export async function connect(to, { pass, secret, dir } = {}) {
  const old = settings.peek('sync.to'); if (dir) await db.kvSet('sync:dir', dir); if (secret) await secrets.set(to.type === 'dav' ? S_DAV : S_S3, secret, { hosts: [new URL(to.url || to.endpoint).hostname], note: '同步與備份' }); if (pass) await secrets.set(S_PASS, pass, { note: '同步內容的加密密碼' }); else if (pass === '' && (await secrets.has(S_PASS))) await secrets.remove(S_PASS);
  settings.set('sync.to', { ...to, at: nowISO() }); try { return await sync({ ask: true }); } catch (e) { settings.set('sync.to', old); throw e; }
}
export async function disconnect() { const to = settings.peek('sync.to'); settings.set('sync.to', undefined); settings.set('sync.last', undefined); settings.set('sync.clash', undefined); await db.kvDel('sync:state'); await db.kvDel('sync:dir'); for (const s of [to?.type === 'dav' && S_DAV, to?.type === 's3' && S_S3, S_PASS]) if (s && (await secrets.has(s))) await secrets.remove(s); state.value = { busy: false, step: '', error: null }; }

// 自動：打開時、回到芝芝時、停手一分鐘後、每十分鐘看一次
let timer = 0, lastTry = 0, bad = 0; const auto = () => settings.peek('sync.to') && settings.peek('sync.auto', true) && navigator.onLine && document.visibilityState === 'visible';
const tick = (gap) => { if (!auto() || Date.now() - lastTry < Math.max(gap, bad * 120000)) return; lastTry = Date.now(); sync().then(() => { bad = 0; }, () => { bad = Math.min(bad + 1, 10); }); };
export function start() { tick(0); store.on((e) => { if (e.type === 'import' || e.type === 'destroy') return; clearTimeout(timer); timer = setTimeout(() => tick(20000), 60000); }); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(60000); }); addEventListener('online', () => tick(5000)); setInterval(() => tick(300000), 600000); }
