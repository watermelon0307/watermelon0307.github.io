// 已安裝外掛的執行：同一個外掛的所有畫面共用一份環境，沒人用一分鐘就關掉。跑之前先核對雜湊，檔案被動過就不跑。
import { signal } from '../core/lib.mjs';
import { store } from '../core/store.mjs';
import { blobs } from '../core/blobs.mjs';
import { secrets } from '../core/secrets.mjs';
import { ExtError, openSession } from './host.mjs';
import { makeApi, secretName } from './api.mjs';
import { readPack, hashOf } from './pack.mjs';
import { API } from './kinds.mjs';

// 紀錄壞掉的（同步到一半、被別的程式改過）當成沒裝，不能讓全部外掛都接不上
const sound = (r) => typeof r.extId === 'string' && typeof r.title === 'string' && r.manifest && typeof r.manifest === 'object' && Array.isArray(r.manifest.permissions);
export const allExts = () => store.all('ext').filter(sound);
export const extOf = (extId) => allExts().find((r) => r.extId === extId) || null;
const now = (extId) => allExts().find((r) => r.extId === extId) || null;

// ---------- 自己的小儲存空間 ----------
const boxOf = (extId) => store.all('extdata').find((o) => o.extId === extId);
export const ownOf = (extId) => ({ read: () => boxOf(extId)?.data || {}, write: (data) => { const o = boxOf(extId); if (o) store.update(o.id, { data }, { undo: false, label: '外掛存自己的資料' }); else store.create('extdata', { extId, data }, { undo: false, label: '外掛存自己的資料' }); } });

// ---------- 設定 ----------
/** 給外掛看的設定：金鑰只告訴它「有沒有填」，看不到內容 */
export function configOf(rec) { return Object.fromEntries((rec.manifest.config || []).map((c) => [c.id, c.type === 'secret' ? secrets.has(secretName(rec.extId, c.id)) : rec.config?.[c.id] ?? c.default ?? null])); }

// ---------- 讀外掛檔 ----------
const packs = new Map();
export async function loadPack(rec) {
  if (packs.has(rec.hash)) return packs.get(rec.hash); let b = rec.pkg && (await blobs.blob(rec.pkg)), bytes = b && new Uint8Array(await b.arrayBuffer());
  if (!bytes && rec.from?.type === 'chizu') bytes = await (await import('./packs/index.mjs')).packBytes(rec.extId).catch(() => null);
  if (!bytes) throw new ExtError('這台裝置沒有這個外掛的檔案。重新安裝一次就好。', { kind: 'missing' }); if ((await hashOf(bytes)) !== rec.hash) throw new ExtError('外掛的檔案和安裝時不一樣，為了安全沒有執行。請移除後重新安裝。', { kind: 'changed' });
  const p = await readPack(bytes); packs.set(rec.hash, p); if (packs.size > 20) packs.delete(packs.keys().next().value); return p;
}

// ---------- 執行 ----------
const open = new Map(), falls = new Map(), IDLE = 60000, MANY = 3, WITHIN = 5 * 60000;
export const extConsole = signal([]);                                               // 外掛 console 印的字，只留在記憶體
const print = (rec, e) => { extConsole.value = [...extConsole.peek().slice(-299), { ext: rec.extId, name: rec.title, at: Date.now(), ...e }]; };
export const isPaused = (extId) => (falls.get(extId) || []).filter((t) => Date.now() - t < WITHIN).length >= MANY;
export const forgive = (extId) => falls.delete(extId);

export async function runExt(extId) {
  const rec = now(extId); if (!rec) throw new ExtError('這個外掛已經移除了。', { kind: 'gone' }); if (!rec.on) throw new ExtError('這個外掛關著。', { kind: 'off' });
  const have = open.get(extId); if (have?.hash === rec.hash) { have.used = Date.now(); const s = await have.ready; if (!s.down) return s; }
  if (isPaused(extId)) throw new ExtError('這個外掛五分鐘內當掉三次，先停下來了。', { kind: 'paused' });
  const slot = { hash: rec.hash, used: Date.now(), config: JSON.stringify(configOf(rec)), ready: null }; open.set(extId, slot); have?.ready.then((s) => s.close(), () => {});
  slot.ready = loadPack(rec).then((p) => { const ext = { id: extId, name: rec.title, manifest: rec.manifest, grants: () => now(extId)?.grants || {}, config: () => { const r = now(extId); return r ? configOf(r) : {}; }, own: ownOf(extId), allowAlways: (perm) => { const r = now(extId); if (r) store.update(r.id, { grants: { ...r.grants, [perm]: 'on' } }, { undo: false }); } };
    return openSession({ name: `「${rec.title}」`, code: p.code, config: configOf(rec), app: { version: API, preview: false }, api: makeApi(ext), onLog: (e) => print(rec, e), onDown: (e) => { falls.set(extId, [...(falls.get(extId) || []), Date.now()].slice(-9)); print(rec, { level: 'error', text: e.message, line: e.line }); } }); });
  slot.ready.catch(() => { if (open.get(extId) === slot) open.delete(extId); }); return slot.ready;
}
export function closeExt(extId) { const s = open.get(extId); open.delete(extId); s?.ready.then((x) => x.close(), () => {}); }
/** 設定改了：開著的那一份跟著換 */
export function tellConfig(rec) { const s = open.get(rec.extId), c = configOf(rec), key = JSON.stringify(c); if (s && s.config !== key) { s.config = key; s.ready.then((x) => x.down || x.config(c)).catch(() => {}); } }
setInterval(() => { for (const [id, s] of open) s.ready.then((x) => { if (x.down) open.delete(id); else if (x.busy) s.used = Date.now(); else if (Date.now() - s.used > IDLE) closeExt(id); }, () => {}); }, 20000);

// ---------- 還沒安裝的 ----------
/** 預覽或開發中的外掛：讀範例資料，不碰真的內容。回傳 { run, close } */
export function draft({ manifest, code, config, say, log, net = false, onLog, own = {}, data }) {
  let s = null, box = own, last = null; const tell = (e) => { if (e === last || e.kind === 'closed') return; last = e; onLog?.({ level: 'error', text: e.message, line: e.line }); }, start = Object.fromEntries((manifest.config || []).map((c) => [c.id, c.type === 'secret' ? false : config?.[c.id] ?? c.default ?? null]));
  const run = async () => { if (s && !s.down) return s; const ext = { id: manifest.id, name: manifest.name, manifest, grants: () => ({}), config: () => start, own: { read: () => box, write: (d) => { box = d; } }, preview: { data: data || (await import('./sample.mjs')).sampleData(), say, log, net } }; s = openSession({ name: `「${manifest.name}」`, code, config: start, app: { version: API, preview: true }, api: makeApi(ext), onLog, onDown: tell }); for (const k of ['open', 'call']) { const real = s[k]; s[k] = (...a) => real(...a).catch((e) => { tell(e); throw e; }); } return s; };
  return { run, close: () => s?.close() };
}
