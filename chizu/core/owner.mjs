// 登入前寫的東西。餘溫依帳號分開存資料，所以還沒登入時寫的筆記，登入之後看不到，像是不見了。
// 這裡看訪客那一份有沒有東西，問過之後「複製」過來：原來那一份不動，登出還看得到。
// 密碼箱、API 金鑰、連接的服務不搬（同一台裝置可能不只一個人用），要用的人自己匯出或重新填。
import { store, flush } from './store.mjs';
import { db } from './db.mjs';
import { settings } from './settings.mjs';
import { me } from './account.mjs';
import { kindInfo } from './registry.mjs';

const place = () => (me.peek().signedIn ? window.__ywIdbRaw?.guest : null) || null;
// 看一眼就好：沒有這個資料庫時不要順手建一個空的
const open = (name) => new Promise((ok) => {
  let rq; try { rq = window.__ywIdbRaw.open.call(indexedDB, name); } catch { ok(null); return; }
  rq.onupgradeneeded = () => rq.transaction.abort(); rq.onsuccess = () => { const d = rq.result; d.onversionchange = () => d.close(); ok(d); }; rq.onerror = rq.onblocked = () => ok(null);
});
const ask = (d, name, fn) => new Promise((ok, no) => { if (!d.objectStoreNames.contains(name)) { ok([]); return; } const rq = fn(d.transaction(name, 'readonly').objectStore(name)); rq.onsuccess = () => ok(rq.result); rq.onerror = () => no(rq.error); });
const KEEP = (o) => o?.id && o.kind && !o.sample && !store.peek(o.id);
const QUIET = new Set(['folder', 'calendar', 'persona', 'skill', 'team', 'prompt', 'chat', 'flownode', 'flowtpl']);   // 不數給人看，但會一起搬
// 已經搬進記憶體、還沒寫進資料庫的件數（空間不夠時會這樣）。這時訪客那一份看起來像「都搬過了」，再搬一次要做的是把它存好
let owed = 0;

/** 訪客那一份有什麼還沒搬 → null 或 { total, kinds:[{ kind, name, n }], newest } */
export async function leftBehind() {
  const g = place(), d = g && await open('chizu' + g.db); if (!d) return null;
  try {
    const list = (await ask(d, 'objects', (s) => s.getAll())).filter((o) => KEEP(o) && !o.deletedAt), seen = list.filter((o) => !QUIET.has(o.kind)); if (!seen.length) return null;
    const n = new Map(); for (const o of seen) n.set(o.kind, (n.get(o.kind) || 0) + 1);
    return { total: seen.length, kinds: [...n].map(([kind, n]) => ({ kind, n, name: kindInfo(kind).name || '其他' })).sort((a, b) => b.n - a.n), newest: list.reduce((m, o) => (o.updatedAt > m ? o.updatedAt : m), '') };
  } finally { d.close(); }
}
/** 搬過來。附件先放好才放內容，中途斷掉也不會有開不了的圖；重做一次只會補還沒有的 */
export async function bringOver({ report = () => {} } = {}) {
  const g = place(), d = g && await open('chizu' + g.db); if (!d) return 0;
  try {
    const list = (await ask(d, 'objects', (s) => s.getAll())).filter(KEEP), have = new Set(await db.keys('blobs')), files = (await ask(d, 'blobs', (s) => s.getAllKeys())).filter((k) => !have.has(k));
    for (const [i, id] of files.entries()) { const row = await ask(d, 'blobs', (s) => s.get(id)); if (row) await db.write('blobs', [row]); report(i + 1, files.length); }
    for (const o of list) for (const { key, ...v } of await ask(d, 'versions', (s) => s.index('obj').getAll(o.id))) await db.addVersion(v);
    store.importRaw(list); owed += list.filter((o) => !o.deletedAt && !QUIET.has(o.kind)).length;
    // 寫不進去就不能說搬好了：丟出去，畫面會說「沒有搬完」。東西留在記憶體裡，資料層隔幾秒會自己再試
    if (!(await flush())) throw new Error('搬過來的內容還沒寫進資料庫');
    let look = {}; try { look = JSON.parse(g.get('chizu.settings') || '{}') || {}; } catch { /* 設定壞掉就用現在的 */ }
    for (const [k, v] of Object.entries(look)) if (!/^(?:ai\.providers|owner\.|samples\.|persist|sync\.|connect\.)/.test(k) && settings.peek(k) === undefined) settings.set(k, v);
    const n = owed; owed = 0; return n;
  } finally { d.close(); }
}
export const wordsOf = (l) => l.kinds.slice(0, 4).map((k) => `${k.name} ${k.n}`).join('、') + (l.kinds.length > 4 ? '…' : '');
/** 開機時問一次；說過不要的，之後又寫了新東西才再問 */
export async function askOwner({ force } = {}) {
  const l = await leftBehind().catch((e) => { console.warn('看不到登入前的內容', e); return null; });
  const { confirm, toast } = await import('./ui/overlay.mjs');
  // 上次搬到只差存好（owed）的，使用者已經說過要搬：不再問一次，直接接著存
  const rest = !l && force && owed > 0;
  if (!l && !rest) { if (force) toast(me.peek().signedIn ? '登入前沒有寫東西，不用搬' : '登入之後才需要搬'); return false; }
  if (!rest) {
    if (!force && (settings.peek('owner.asked') || '') >= l.newest) return false;
    const yes = await confirm({ icon: 'package-open', title: '登入前寫的，要搬過來嗎？', text: `這台裝置上有還沒登入時寫的內容：${wordsOf(l)}。會複製一份到「${me.peek().name || '這個帳號'}」，原本的還留著，登出時看得到。密碼箱和 API 金鑰不會搬。`, ok: '搬過來', cancel: '先不要' });
    settings.set('owner.asked', l.newest); if (!yes) return false;
  }
  try { const n = await bringOver(); toast(`搬好了，一共 ${n} 件`, { icon: 'check' }); return true; } catch (e) { console.error(e); toast('沒有搬完，可能是空間不夠。已經搬的都在，清出空間後再搬一次就會接著做', { tone: 'bad', action: { label: '再搬一次', run: () => askOwner({ force: true }) }, ms: 9000 }); settings.set('owner.asked', undefined); return false; }
}
