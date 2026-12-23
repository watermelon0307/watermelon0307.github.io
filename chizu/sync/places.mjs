// 放在哪裡：每個地點是一個連線加上「怎麼放」，並記住上次的結果。自動的時機也在這裡。
//   how: 'sync'  多台裝置同步、有還原點、可以加密（預設）
//        'files' 看得懂的檔案：Markdown、JSON、附件，只從芝芝寫過去（GitHub 適合這種）
//        'vault' Obsidian 的筆記庫
import { sendSafe } from './safebox.mjs';
import { signal } from '../core/lib.mjs';
import { store, ready } from '../core/store.mjs';
import { settings } from '../core/settings.mjs';
import { secrets } from '../core/secrets.mjs';
import { shortId } from '../core/id.mjs';
import { nowISO } from '../core/time.mjs';
import { connection, updateConnection, filesOf, serviceOf, canRetry, onUses } from '../connect/index.mjs';
import { Repo, ROOT, RepoError } from './repo.mjs';
import { Engine } from './engine.mjs';
import { book, stateOf, appLocal, onLocalChange, watchStore } from './local.mjs';
import { rulesOf } from './parts.mjs';
import { newLock, openLock, changePass } from './seal.mjs';
import { b64, unb64 } from './bytes.mjs';

export const places = signal([]), running = signal({}), loadedPlaces = signal(false);
export const place = (id) => places.value.find((p) => p.id === id) || null;
const peek = (id) => places.peek().find((p) => p.id === id) || null, busy = new Map(), stops = new Map();
let loading = null;
export const placesReady = () => (loading ||= (async () => { await ready; places.value = (await book.get('kv', 'places')) || []; loadedPlaces.value = true; })());
async function writePlaces(fn) { const now = (await book.get('kv', 'places')) || [], next = fn(now); await book.set('kv', 'places', next); places.value = next; settings.set('sync.on', next.length || undefined); return next; }
export const setPlace = (id, patch) => writePlaces((l) => l.map((p) => (p.id === id ? { ...p, ...(typeof patch === 'function' ? patch(p) : patch) } : p)));
const setStatus = (id, s) => setPlace(id, (p) => ({ status: { ...p.status, ...s } }));

// ── 這台裝置叫什麼 ──
function guessName() { const u = typeof navigator === 'undefined' ? '' : navigator.userAgent || ''; if (/iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1)) return 'iPad'; if (/iPhone/.test(u)) return 'iPhone'; if (/Android/.test(u)) return /Mobile/.test(u) ? 'Android 手機' : 'Android 平板'; if (/Macintosh/.test(u)) return 'Mac'; if (/Windows/.test(u)) return 'Windows 電腦'; if (/CrOS/.test(u)) return 'Chromebook'; return '這台電腦'; }
export const deviceName = () => settings.get('sync.name') || guessName();
export const setDeviceName = (v) => settings.set('sync.name', String(v || '').trim().slice(0, 30) || undefined);

// ── 地點 ──
const keyName = (id) => 'sync.' + id, join = (...p) => p.filter(Boolean).join('/');
// 同一個連線放了兩種，名稱後面加上放法，才分得出來
const HOW_NAME = { files: '看得懂的檔案', vault: 'Obsidian' }, twice = (p) => places.value.some((x) => x.id !== p.id && x.connId === p.connId);
export const nameOf = (p) => p.name || [connection(p.connId)?.name || '連線已移除', twice(p) && (HOW_NAME[p.how] || p.dir)].filter(Boolean).join('・'), serviceOfPlace = (p) => serviceOf(connection(p.connId)?.service);
const onDisk = (p) => ['folder', 'obsidian'].includes(connection(p.connId)?.service);
/** 還缺哪些權限：加地點之前要先講清楚 */
export const lacking = (connId) => ['read', 'update', 'delete'].filter((l) => !connection(connId)?.allow?.includes(l));
async function grant(connId) { const c = connection(connId), need = ['read', 'update', 'delete'].filter((l) => !c?.allow?.includes(l)); if (need.length) await updateConnection(connId, { allow: [...(c.allow || []), ...need] }); }
export async function repoOf(p, signal) {
  if (!connection(p.connId)) throw new RepoError('這個連線已經被移除了', 'missing', ['重新連接，或把這個地點拿掉']);
  const repo = new Repo({ files: filesOf(p.connId), root: join(p.dir, ROOT), batch: connection(p.connId).service === 'github', signal });
  if (p.sealed) { let dek; try { dek = unb64(await secrets.use(keyName(p.id))); } catch { throw new RepoError('這台裝置沒有這裡的金鑰', 'locked', ['輸入一次通關密語或復原碼就好']); } await repo.unlock(dek); }
  return repo;
}
/** 加之前先看看：那裡有沒有放過、有沒有加密 */
export async function lookAt({ connId, dir = '' }) { const repo = new Repo({ files: filesOf(connId), root: join(dir, ROOT) }), card = await repo.card(); return { exists: !!card, locked: !!card?.lock, at: card?.createdAt || null, devices: card ? (await repo.heads()).length : 0 }; }
/** pass：新的通關密語（要加密才給）；words：那裡已經有加密過的，用來打開。回傳 { place, code } code 是復原碼，只有這一次看得到 */
export async function addPlace({ connId, how = 'sync', dir = '', pass = '', words = '', ...more }) {
  await grant(connId); await placesReady(); const id = 'place_' + shortId(10), p = { id, connId, how, dir, auto: true, createdAt: nowISO(), status: {}, ...more }; let code = null;
  if (how === 'sync') {
    const repo = new Repo({ files: filesOf(connId), root: join(dir, ROOT), batch: connection(connId).service === 'github' }), card = await repo.card(); let dek = null;
    if (card?.lock) { dek = await openLock(card.lock, words); p.sealed = true; }
    if (!card) { let lock = null; if (pass) { const l = await newLock(pass); ({ lock, dek, code } = l); p.sealed = true; } await repo.create({ id: 'lib_' + shortId(12), lock, at: nowISO() }); }
    if (dek) await secrets.set(keyName(id), b64(dek), { note: `「${connection(connId).name}」備份的加密金鑰` });
  }
  await writePlaces((l) => [...l, p]); watchAuto(); return { place: p, code };
}
/** 只是不再用這個地點；已經放在那裡的東西不會動 */
export async function dropPlace(id) { stopPlace(id); await writePlaces((l) => l.filter((p) => p.id !== id)); await stateOf(id).clear(); await book.del('kv', 'vault:' + id); await secrets.remove(keyName(id)).catch(() => {}); }
export async function unlockPlace(id, words) { const p = peek(id), repo = new Repo({ files: filesOf(p.connId), root: join(p.dir, ROOT) }), card = await repo.card(); if (!card?.lock) return; await secrets.set(keyName(id), b64(await openLock(card.lock, words)), { note: `「${nameOf(p)}」備份的加密金鑰` }); await setPlace(id, { sealed: true }); await setStatus(id, { error: null }); }
export async function newPass(id, pass) { const p = peek(id), repo = await repoOf(p), card = await repo.card(), dek = unb64(await secrets.use(keyName(id))); await repo.setLock(card, await changePass(card.lock, dek, pass)); }
/** 那裡的東西整份不見了，從這台重新放一份 */
export async function restartPlace(id) { const p = peek(id), old = p.sealed ? await repoOf(p) : null, repo = old || new Repo({ files: filesOf(p.connId), root: join(p.dir, ROOT) }); if (!(await repo.card())) { const lock = p.sealed ? await book.get('kv', 'lock:' + id) : null; if (p.sealed && !lock) throw new RepoError('加密設定也不見了，沒辦法用原來的密語', 'locked', ['把這個地點拿掉，再加一次並設定新的通關密語']); await repo.create({ id: 'lib_' + shortId(12), lock, at: nowISO() }); } await stateOf(id).clear(); await setStatus(id, { safe: null }); return syncPlace(id, { manual: true }); }

// ── 跑一次 ──
const plain = (e) => ({ message: e?.message || '出了一點問題', steps: e?.steps || [], code: e?.code || 'error' });
const report = (id) => (x) => { running.value = { ...running.peek(), [id]: x }; };
const WAIT = ['auth', 'expired', 'locked', 'gone', 'empty', 'missing', 'denied', 'forbidden', 'setup', 'quota', 'broken', 'brake'];        // 這些再試也一樣，要等人處理
async function runSync(p, { point, signal, report }) {
  const repo = await repoOf(p, signal), e = new Engine({ repo, local: appLocal, state: stateOf(p.id), rules: rulesOf(p), name: deviceName(), report, canDelete: true }), out = await e.run({ point }), files = [...e.files.values()].filter((f) => f.up && !f.big);
  if (repo.box && e.card?.lock) await book.set('kv', 'lock:' + p.id, e.card.lock);
  const safe = p.secret && repo.box ? await sendSafe(repo, e.meta.dev, deviceName(), p.status?.safe) : p.status?.safe || null;
  return { ...out, safe, count: [...e.rows.values()].filter((r) => r.s && !r.s.deletedAt && r.s.kind !== 'conflict').length, files: files.length, bytes: files.reduce((n, f) => n + f.size, e.meta.base?.size || 0), devices: Object.values(e.meta.heads).map((h) => ({ name: h.name, at: h.at, me: h.dev === e.meta.dev })), pointAt: e.meta.base?.at || null, moved: repo.moved };
}
const HOW = { sync: runSync, files: async (p, x) => (await import('./tree.mjs')).runTree(p, x), vault: async (p, x) => (await import('./vault.mjs')).runVault(p, x) };
const locked = (id, fn) => (typeof navigator !== 'undefined' && navigator.locks ? navigator.locks.request('chizu-sync:' + id, { ifAvailable: true }, (l) => (l ? fn() : { ok: true, elsewhere: true })) : fn());
/** 把一個地點弄到最新。不會丟錯：{ ok, error?, pushed, pulled, conflicts… } */
export function syncPlace(id, { point = false } = {}) {
  if (busy.has(id)) return busy.get(id);
  const job = locked(id, async () => {
    const p = peek(id); if (!p) return { ok: false, error: { message: '找不到這個地點', steps: [], code: 'missing' } };
    if (typeof window !== 'undefined' && store.isTemporary?.()) return { ok: false, error: { message: '這個瀏覽器視窗不能存東西，先不要同步', steps: ['無痕視窗關掉就清空了，換一般視窗打開芝芝'], code: 'temporary' } };
    const stop = new AbortController(); stops.set(id, stop); report(id)({ text: '連線中', at: 0.02 }); await setStatus(id, { tried: nowISO() }); const upTo = tick;
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false && !onDisk(p)) throw new RepoError('現在沒有網路', 'offline', ['改過的都還在這台，連上網路會自動放上去']);
      const r = await HOW[p.how](p, { point, signal: stop.signal, report: report(id) }), at = nowISO(); sentTo.set(id, upTo);
      await setStatus(id, { ok: true, at, error: null, fails: 0, retryAt: null, count: r.count, bytes: r.bytes, files: r.files, devices: r.devices || null, gap: r.gap || null, skipped: r.skipped || 0, waiting: r.waiting || 0, pointAt: r.pointAt || null, notes: r.notes || null, healed: r.healed || 0, safe: r.safe || null }); return { ok: true, at, ...r };
    } catch (e) {
      if (stop.signal.aborted) { await setStatus(id, { retryAt: null }); return { ok: false, stopped: true, error: { message: '已經停止，下次會接著做', steps: [], code: 'stopped' } }; }
      const error = plain(e), fails = (peek(id)?.status?.fails || 0) + 1, again = !WAIT.includes(error.code) && (canRetry(e) || fails < 4) ? [1, 5, 15, 60][Math.min(fails - 1, 3)] * 60000 : 0; if (!e?.code) console.warn('同步沒有成功', e);
      await setStatus(id, { ok: false, error, fails, retryAt: again ? Date.now() + again : null }); if (again && p.auto) retry(again); return { ok: false, error };
    }
  }).finally(() => { busy.delete(id); stops.delete(id); const { [id]: _, ...rest } = running.peek(); running.value = rest; });
  busy.set(id, job); return job;
}
export const stopPlace = (id) => stops.get(id)?.abort();
/** 全部地點各跑一次 → [{ place, ...結果 }] */
export async function syncAll({ auto = false, ...o } = {}) { await placesReady(); await tidyClashes(); const out = []; for (const p of places.peek()) { if (auto && (!p.auto || (p.status?.error && WAIT.includes(p.status.error.code)))) continue; out.push({ place: p, ...(await syncPlace(p.id, o)) }); } return out; }
// 處理好的衝突過十分鐘就清掉：留一點時間讓人按「復原」
async function tidyClashes() { const old = store.all('conflict', { trash: true }).filter((o) => Date.now() - Date.parse(o.deletedAt) > 600000); if (old.length) await store.destroy(old.map((o) => o.id)); }

// ── 自動：打開時、改完停 30 秒、回到線上時、回到這個分頁時。只有芝芝開著才會跑 ──
let timer = 0, lastAuto = 0, started = false;
const auto = () => { lastAuto = Date.now(); clearTimeout(timer); timer = 0; return syncAll({ auto: true }); };
const retry = (ms) => { if (!timer) timer = setTimeout(auto, ms); };
export const autoSoon = (ms = 30000) => { clearTimeout(timer); timer = setTimeout(auto, ms); };
export async function startSync() {
  await placesReady(); if (started) return; started = true; onUses((connId) => places.peek().filter((p) => p.connId === connId).map((p) => ({ id: p.id, title: '同步與備份', route: '#/sync/place/' + p.id })));
  if (places.peek().length) { watchAuto(); autoSoon(1200); }
}
let watched = false;
function watchAuto() {
  watchStore(); if (watched || typeof document === 'undefined') return; watched = true; onLocalChange((e) => { for (const c of e.changes || []) touched.set(c.id, { n: ++tick, ms: Date.now() }); if (places.peek().some((p) => p.auto)) autoSoon(); }); addEventListener('online', () => autoSoon(1500));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (timer && navigator.onLine !== false && places.peek().length) auto(); return; }                // 要離開了：還在排隊的先送
    book.get('kv', 'places').then((l) => { if (l && !busy.size) places.value = l; }); if (Date.now() - lastAuto > 300000) autoSoon(1500);
  });
  setInterval(() => { if (!document.hidden && Date.now() - lastAuto > 600000 && places.peek().length) auto(); }, 60000);
}
// 時間只記到秒，剛好同一秒改的分不出先後，所以這次打開之後改過的另外記順序
const touched = new Map(), sentTo = new Map(); let tick = 0;
const isWaiting = (p, o, t) => { const x = touched.get(o.id); return x ? x.n > (sentTo.get(p.id) || 0) && x.ms + 1000 > t : Date.parse(o.updatedAt) > t; };
/** 還有幾項沒放上去（這個地點上次成功之後改過的） */
export function waitingOf(p) { const at = p.status?.at; if (!at) return 0; const { wants } = rulesOf(p), t = Date.parse(at); return store.everything().filter((o) => !o.sample && isWaiting(p, o, t) && wants(o) && (p.how !== 'vault' || o.kind === 'note')).length; }
