// 密碼箱的狀態與存取：開鎖、上鎖、每一筆的讀寫。畫面只跟這個檔案說話；內容打開後只在這裡的記憶體，上鎖就清掉。
//
// 存在資料庫的 kv，不放物件庫，所以搜尋、芝芝、流程、時光機、一般備份都碰不到：
//   vault.head        包住的資料金鑰（主密碼、復原碼、指紋各包一份）
//   vault.r.<亂數>     一筆一格，全是密文；沒用到的格子也放一樣大的密文，總數永遠是 32 的倍數，看不出有幾筆
//   vault.p.<亂數>     照片切成的 64 KB 小塊
//   vault.tries       錯了幾次、要等到什麼時候
//   vault.due         證件的到期日。鎖著也要能提醒，所以另外用這台裝置的金鑰加密，裡面只有日期與亂數編號
import { signal, computed, batch } from '../../core/lib.mjs';
import { db, isTemporary } from '../../core/db.mjs';
import { ready } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { nowISO } from '../../core/time.mjs';
import { ITERATIONS, CryptError, createVault, openVault, rewrap, seal, unseal, sealBytes, unsealBytes, newId } from './crypt.mjs';
import { shape, untilOf, leadOf } from './kinds.mjs';
import { forget } from './gen.mjs';

const HEAD = 'vault.head', ROW = 'vault.r.', PART = 'vault.p.', TRIES = 'vault.tries', DUE = 'vault.due', POOL = 32, KEEP_DAYS = 30;

export const state = signal('loading');                                            // loading｜none（還沒建立）｜locked｜open
export const all = signal([]);                                                     // 打開時才有：每一筆，含最近刪除與沒存完的草稿
export const live = computed(() => all.value.filter((it) => !it.deletedAt && it.type !== 'draft'));
export const bin = computed(() => all.value.filter((it) => it.deletedAt).sort((a, b) => (a.deletedAt < b.deletedAt ? 1 : -1)));
export const damaged = signal(0);                                                  // 讀不出來的筆數：不刪也不蓋掉，照實告訴使用者
export const wait = signal(0);                                                     // 錯太多次，到這個時間才能再試
export const facts = signal({ devices: [], codeSeen: true });                       // 鎖著也能知道的設定
export const why = signal('');                                                     // 為什麼自動鎖上
export const find = (id) => all.value.find((it) => it.id === id) || null;

// 每次打開是一個工作階段：{ key, items, blanks, bad }（bad：讀不出來的有幾格）。上鎖時 session 立刻清空，但已經排隊的寫入還握著自己的那一份，會好好寫完
let head = null, session = null, tries = 0, line = Promise.resolve(), wire = null;
const need = () => { if (!session) throw new CryptError('locked', '密碼箱鎖上了，打開後再試一次'); return session; };
// 寫入排隊：兩個動作同時跑會用到同一批空格子
const inLine = (work) => { const mine = line.then(work); line = mine.catch(() => {}); return mine; };
// 空間滿了的時候瀏覽器只丟英文代號，換成看得懂的
const full = (e) => { throw e?.name === 'QuotaExceededError' ? new Error('這台裝置的空間滿了，存不進去。先清掉一些大的檔案再試。') : e; };
const change = (work) => { try { const s = need(); return inLine(() => work(s)).catch(full); } catch (e) { return Promise.reject(e); } };
const namesOf = async (start) => (await db.keys('kv')).filter((k) => typeof k === 'string' && k.startsWith(start));

// ---------- 開機 ----------
let booting = null;
export const boot = () => (booting ||= (async () => {
  await ready; await readHead(); const t = await db.kvGet(TRIES); tries = t?.n || 0; wait.value = t?.until || 0;
  state.value = head ? 'locked' : 'none'; const id = await db.kvGet('channel');
  if (id && window.BroadcastChannel) { wire = new BroadcastChannel('chizu-vault:' + id); wire.onmessage = (e) => heard(e.data); }
})().catch((e) => { booting = null; throw e; }));
async function readHead() { head = (await db.kvGet(HEAD)) || null; facts.value = { devices: head?.devices || [], codeSeen: head?.codeSeen !== false }; return head; }
async function putHead(next) { await db.kvSet(HEAD, next); await readHead(); wire?.postMessage('head'); }
// 別的分頁：手動上鎖就一起鎖；內容或主密碼改了就重讀
async function heard(what) {
  if (what === 'lock') return lock('');
  if (what === 'head') { await readHead(); if (state.peek() === 'none' && head) state.value = 'locked'; if (!head) { lock(''); state.value = 'none'; } }
  if (what === 'rows' && session) await load(session);
}

// ---------- 開鎖 ----------
export const waitText = (ms) => (ms > 90000 ? `${Math.ceil(ms / 60000)} 分鐘` : `${Math.max(1, Math.ceil(ms / 1000))} 秒`);
async function setTries(n) { tries = n; const until = n >= 5 ? Date.now() + Math.min(3600, 30 * 2 ** (n - 5)) * 1000 : 0; wait.value = until; await db.kvSet(TRIES, { n, until }); }
// 每一次對主密碼都走這裡，不管在鎖頭畫面還是設定裡：錯五次要等 30 秒，之後加倍，最多一小時
async function prove(by, work) {
  const left = wait.peek() - Date.now(); if (left > 0) throw new CryptError('wait', `錯太多次了，過 ${waitText(left)}再試`);
  if (!(await readHead())) { state.value = 'none'; throw new CryptError('none', '這台裝置還沒有密碼箱'); }
  try { const out = await work(head); if (tries) await setTries(0); return out; } catch (e) { if (e.code === 'wrong' && !by.device) await setTries(tries + 1); throw e; }
}
export async function create(password) {
  if (isTemporary()) throw new Error('這個視窗不會留下資料（可能是無痕模式），關掉就會全部不見。換一般視窗再建立。');
  if (await readHead()) { state.value = 'locked'; throw new Error('密碼箱已經在另一個分頁建好了，用那一組主密碼打開。'); }
  const made = await createVault(password), rows = await Promise.all(Array.from({ length: POOL }, () => blank(made.key)));
  await db.kvWrite([[HEAD, { ...made.head, codeSeen: false }], ...rows]); db.persist(); await readHead(); wire?.postMessage('head');
  await opened(made.key); return made.code;
}
export async function unlock(by) {
  await line;                                                                       // 等剛才上鎖時的草稿寫完
  const k = await prove(by, (h) => openVault(h, by)); await opened(k);
  if (by.password != null && head.pass.iterations < ITERATIONS) changePassword(by, by.password).catch(() => {});   // 以後調高次數時，順手換成新的
}
async function opened(key) {
  const s = { key, items: [], blanks: [], bad: 0 }, before = await namesOf(PART); session = s; await load(s);
  batch(() => { why.value = ''; state.value = 'open'; }); startWatch(); sweep(s, before).catch(console.warn);
}
export const missed = () => tries;
export async function check(password) { await prove({ password }, (h) => openVault(h, { password })); }
export async function changePassword(by, password) { await putHead((await prove(by, (h) => rewrap(h, by, { password }))).head); }
export async function renewCode(by) { const made = await prove(by, (h) => rewrap(h, by, { code: true })); await putHead({ ...made.head, codeSeen: false }); return made.code; }
export async function codeNoted() { await putHead({ ...(await readHead()), codeSeen: true }); }
// 用復原碼進來：一定要設新的主密碼，復原碼也換一組（舊的那張紙可能別人看過）
export async function recover(code, password) { const made = await prove({ code }, (h) => rewrap(h, { code }, { password, code: true })); await putHead({ ...made.head, codeSeen: false }); await unlock({ password }); return made.code; }
export async function addDevice(by, device) { await putHead((await prove(by, (h) => rewrap(h, by, { device }))).head); }
export async function dropDevice(slot) { const h = await readHead(); await putHead({ ...h, devices: h.devices.filter((d) => String(d.id) !== String(slot.id)) }); }
export async function destroy() { lock(''); await line; await db.kvWrite([], await namesOf('vault.')); await readHead(); tries = 0; wait.value = 0; dueWas = null; state.value = 'none'; wire?.postMessage('head'); }

// ---------- 上鎖 ----------
const drafts = new Set(), closers = new Set();
export const beforeLock = (fn) => { drafts.add(fn); return () => drafts.delete(fn); };  // 正在編輯的畫面：回傳還沒存的內容，會加密留著
export const onLock = (fn) => { closers.add(fn); return () => closers.delete(fn); };
export function lock(reason = '', { tell = false } = {}) {
  if (tell) wire?.postMessage('lock');
  if (!session) return;
  const s = session, left = [...drafts].map((fn) => fn()).find(Boolean); if (left) inLine(() => sealDraft(s, left));
  session = null; forget(); stopWatch();
  batch(() => { all.value = []; damaged.value = 0; why.value = reason; state.value = 'locked'; });
  for (const p of urls.values()) p.then((u) => URL.revokeObjectURL(u), () => {}); urls.clear();
  for (const fn of [...closers]) fn();
}

// ---------- 每一筆 ----------
const blank = async (key, id = newId()) => [ROW + id, await seal(key, 'row', id, null)];
const row = async (key, it) => [ROW + it.id, await seal(key, 'row', it.id, it)];
const showItems = (s) => { if (session === s) all.value = s.items; };                 // 寫到一半剛好上鎖：東西照樣存好，但內容不能再放回畫面
async function load(s) {
  const names = await namesOf(ROW), rows = await db.getMany('kv', names), list = [], free = []; let bad = 0;
  await Promise.all(names.map(async (name, i) => { const id = name.slice(ROW.length); try { const v = await unseal(s.key, 'row', id, rows[i]); if (v) list.push(v.type === 'draft' ? { ...v, id } : shape({ ...v, id })); else free.push(id); } catch { bad++; } }));
  s.items = list; s.blanks = free; s.bad = bad; if (session === s) batch(() => { all.value = list; damaged.value = bad; });
}
// 所有寫入都走這裡：內容、空格子、照片在同一個交易裡，中途斷電也不會只寫一半
async function commit(s, puts, dels = [], { parts = [], drop = [] } = {}) {
  const have = s.items, ids = new Set(have.map((it) => it.id)), gone = new Set(dels), real = have.length + s.bad + puts.filter((p) => !ids.has(p.id)).length - dels.length;
  const want = Math.max(have.length + s.bad + s.blanks.length, Math.ceil(real / POOL) * POOL) - real, made = await Promise.all(Array.from({ length: Math.max(0, want - s.blanks.length) }, () => blank(s.key)));
  await db.kvWrite([...(await Promise.all(puts.map((it) => row(s.key, it)))), ...made, ...parts], [...s.blanks.slice(want), ...dels].map((id) => ROW + id).concat(drop.map((id) => PART + id)));
  const now = new Map(puts.map((it) => [it.id, it])); s.blanks = [...s.blanks.slice(0, want), ...made.map(([name]) => name.slice(ROW.length))];
  s.items = [...have.filter((it) => !gone.has(it.id)).map((it) => now.get(it.id) || it), ...puts.filter((it) => !ids.has(it.id))];
  showItems(s); wire?.postMessage('rows'); saveDue().catch(console.warn);
}
const partsOf = (it) => Object.values(it?.photos || {}).filter(Boolean).flatMap((ref) => ref.parts || []);
async function withPhotos(s, it, old, photos) {
  const parts = [], drop = [], next = { ...(old?.photos || it.photos || {}) };
  for (const [side, blob] of Object.entries(photos)) {
    if (blob === undefined) continue; if (next[side]) drop.push(...next[side].parts); delete next[side]; if (!blob) continue;
    const { ref, rows } = await sealBytes(s.key, new Uint8Array(await blob.arrayBuffer())); next[side] = { ...ref, type: blob.type || 'image/jpeg' }; parts.push(...rows.map(([id, r]) => [PART + id, r]));
  }
  return { item: { ...it, photos: next }, parts, drop };
}
const pick = (s, id) => s.items.find((it) => it.id === id) || null;
// 存一筆。photos：{ front: Blob｜null（拿掉）｜undefined（不動）, back }
export const save = (item, { photos = {} } = {}) => change(async (s) => {
  const now = nowISO(), old = item.id ? pick(s, item.id) : null, next = shape({ ...item, id: item.id || newId(), createdAt: item.createdAt || now, updatedAt: now });
  if (old && (old.f.pass || '') !== (next.f.pass || '')) { next.passAt = now; if (old.f.pass) next.past = [{ pass: old.f.pass, until: now }, ...old.past].slice(0, 12); } else if (!old && next.f.pass) next.passAt ||= now;
  const p = await withPhotos(s, next, old, photos); await commit(s, [p.item], [], p); return p.item;
});
// 一次很多筆（匯入、還原）：原本的時間不動。entries：[{ item, photos: { front: Blob } }]
export const saveMany = (entries) => change(async (s) => {
  const now = nowISO(), done = []; for (const { item, photos = {} } of entries) done.push(await withPhotos(s, shape({ ...item, id: item.id || newId(), createdAt: item.createdAt || now, updatedAt: item.updatedAt || now, photos: {} }), pick(s, item.id), photos));
  await commit(s, done.map((d) => d.item), [], { parts: done.flatMap((d) => d.parts), drop: done.flatMap((d) => d.drop) }); return done.map((d) => d.item);
});
const patch = (id, part) => change(async (s) => { const it = pick(s, id); if (it) await commit(s, [{ ...it, ...part }]); });
export const remove = (id) => patch(id, { deletedAt: nowISO() });
export const restore = (id) => patch(id, { deletedAt: undefined });
export const star = (id, fav) => patch(id, { fav });
export const used = (id) => { const it = find(id); return it && !(Date.now() - Date.parse(it.usedAt) < 60000) ? patch(id, { usedAt: nowISO() }).catch(() => {}) : null; };
export const purge = (ids) => change((s) => purgeIn(s, ids));
async function purgeIn(s, ids) { const gone = s.items.filter((it) => ids.includes(it.id)); if (gone.length) await commit(s, [], gone.map((it) => it.id), { drop: gone.flatMap(partsOf) }); }
export const dropDamaged = () => change(async (s) => {
  const names = await namesOf(ROW), rows = await db.getMany('kv', names), bad = []; await Promise.all(names.map((n, i) => unseal(s.key, 'row', n.slice(ROW.length), rows[i]).catch(() => bad.push(n)))); await db.kvWrite([], bad); await load(s);
});
// 打開後順手整理：最近刪除滿 30 天的；沒有人用到的照片小塊（before 是讀內容之前就有的，別的分頁剛加的不會被誤刪）。有讀不出來的資料時不清照片，因為不知道是誰的
async function sweep(s, before) {
  const inUse = new Set(s.items.flatMap((it) => [...partsOf(it), ...partsOf(it.form)])), lost = damaged.peek() ? [] : before.filter((n) => !inUse.has(n.slice(PART.length)));
  const old = s.items.filter((it) => it.deletedAt && Date.now() - Date.parse(it.deletedAt) > KEEP_DAYS * 86400000).map((it) => it.id);
  await inLine(async () => { if (lost.length) await db.kvWrite([], lost); await purgeIn(s, old); }); await saveDue();
}

// ---------- 照片 ----------
const urls = new Map();
export async function photoBlob(ref) { const { key } = need(), rows = await db.getMany('kv', ref.parts.map((id) => PART + id)); return new Blob([await unsealBytes(key, ref, rows)], { type: ref.type }); }
export function photoURL(ref) { const id = ref.parts[0]; if (!urls.has(id)) { const p = photoBlob(ref).then((b) => URL.createObjectURL(b)); urls.set(id, p); p.catch(() => urls.delete(id)); } return urls.get(id); }

// ---------- 還沒存完的草稿：上鎖時加密留著，打開後接著寫 ----------
async function sealDraft(s, { route, form, photos = {} }) {
  const old = s.items.filter((it) => it.type === 'draft'), p = await withPhotos(s, { photos: {} }, null, photos);
  await commit(s, [{ id: newId(), type: 'draft', route, form, photos: p.item.photos, at: nowISO() }], old.map((it) => it.id), { parts: p.parts, drop: old.flatMap(partsOf) });
}
export const keepDraft = (d) => change((s) => sealDraft(s, d));
export const draft = computed(() => all.value.find((it) => it.type === 'draft') || null);
export async function takeDraft(d) { const photos = {}; for (const [side, ref] of Object.entries(d.photos || {})) photos[side] = await photoBlob(ref).catch(() => undefined); await purge([d.id]); return { form: d.form, photos }; }

// ---------- 自動上鎖 ----------
let views = 0, leaving = 0, timer = 0, last = 0, hiddenAt = 0, paused = 0;
const lim = () => ({ idle: settings.peek('vault.idle', 5), away: settings.peek('vault.away', 2), leave: settings.peek('vault.leave', true) });
// 有畫面在看密碼箱的時候呼叫；全部離開就上鎖。隔一下才鎖，在密碼箱和證件夾之間切換不會被關在外面
export function hold() { views++; clearTimeout(leaving); return () => { if (--views < 1 && lim().leave) leaving = setTimeout(() => { if (views < 1) lock(''); }, 700); }; }
// 挑照片、用相機、匯入檔案時會離開畫面，這段時間不算「離開太久」（最多 5 分鐘）
export async function during(work) { paused = Date.now(); try { return await work(); } finally { paused = 0; last = Date.now(); hiddenAt = document.hidden ? Date.now() : 0; } }
function tick() {
  const now = Date.now(), { idle, away } = lim(); if (!session || (paused && now - paused < 300000)) return;
  if (hiddenAt && now - hiddenAt >= away * 60000) return lock(away ? `離開 ${away} 分鐘，先鎖起來了` : '');
  if (now - last >= idle * 60000) lock(`${idle} 分鐘沒有動作，先鎖起來了`);
}
const active = () => { last = Date.now(); };
function seen() { if (document.hidden) { hiddenAt = Date.now(); if (!lim().away) tick(); } else { tick(); hiddenAt = 0; active(); } }
const left = () => lock('');                                                        // 關掉、換到別的網站，或整頁被瀏覽器凍起來
const MOVES = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
function startWatch() { stopWatch(); last = Date.now(); hiddenAt = document.hidden ? Date.now() : 0; timer = setInterval(tick, 3000); MOVES.forEach((e) => addEventListener(e, active, { passive: true, capture: true })); document.addEventListener('visibilitychange', seen); addEventListener('pagehide', left); }
function stopWatch() { clearInterval(timer); MOVES.forEach((e) => removeEventListener(e, active, { capture: true })); document.removeEventListener('visibilitychange', seen); removeEventListener('pagehide', left); }

// ---------- 到期提醒（鎖著也要能提醒） ----------
const DUEKEY = 'vault.duekey'; let dueWas = null;
const dueOn = () => settings.peek('vault.remind', true);
export async function saveDue() {
  const list = dueOn() ? live.peek().filter((it) => it.type === 'id' && untilOf(it) && leadOf(it) > 0).map((it) => ({ id: it.id, until: untilOf(it), lead: leadOf(it) })) : [], now = JSON.stringify(list); if (!session || now === dueWas) return;
  let k = await db.kvGet(DUEKEY); if (!k) { k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await db.kvSet(DUEKEY, k); }
  await db.kvSet(DUE, await seal(k, 'due', 'due', list)); dueWas = now;
}
export async function readDue() { try { const [k, box] = await db.getMany('kv', [DUEKEY, DUE]); return k && box && dueOn() ? await unseal(k, 'due', 'due', box) : []; } catch { return []; } }

// ---------- 整份搬動（匯出加密檔、還原） ----------
export async function raw() { const h = await readHead(); if (!h) return null; const pack = async (start) => { const names = await namesOf(start), rows = await db.getMany('kv', names); return names.map((n, i) => [n.slice(start.length), rows[i]]); }; return { head: h, rows: await pack(ROW), parts: await pack(PART) }; }
export async function adopt({ head: h, rows, parts }) { if (await readHead()) throw new Error('這台裝置已經有密碼箱了'); await db.kvWrite([[HEAD, { ...h, devices: [], codeSeen: true }], ...rows.map(([id, r]) => [ROW + id, r]), ...parts.map(([id, r]) => [PART + id, r])]); await readHead(); state.value = 'locked'; }

// 給私密筆記用：借用同一把鎖加解密別人的內容，金鑰不會離開這個檔案
export const sealFor = (room, id, value) => seal(need().key, 'x-' + room, id, value);
export const unsealFor = (room, id, box) => unseal(need().key, 'x-' + room, id, box);
