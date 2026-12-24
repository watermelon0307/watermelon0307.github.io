// 登出之後，好友寫的東西不留在這台：聊天、通訊錄、動態、聊天室小程式、照片、通知中心裡的那一句，整份刪掉。
// 自己寫了還沒送出的、自己調的版面留著（下面的 MINE）；其他伺服器都拿得回來。
//
// 每個帳號在這台各有一塊：yw-idn.js 給鍵名加前綴、給資料庫名加後綴，登出之後的頁面看到的已經是別塊。
// 所以登出時先在那一塊記下是誰（warmth.acct.left）、能刪多少先刪多少，頁面重新載入後由登入頁（intro/auth-more.js）或外殼（warmth-os.js）刪完。
// 這裡一律用實際的名稱：localStorage[鍵]、delete localStorage[鍵] 不經過 yw-idn.js，資料庫用它留的 __ywIdbRaw。這個檔案不靠別的檔案，登入頁沒有好友系統那一套。
const MARK = 'warmth.acct.left', BOX = 'warmth.acct.social.', BELL = 'warmth.local.notify.v1', PLANS = 'warmth.acct.link.plans';   // PLANS：日程總表和主畫面小組件用的那一份（os/shared/plans.mjs：好友的名字、約定、寵物）

/** cache() 的名字裡，登出後留著的（結尾是點的＝這樣開頭的都算）。沒寫在這裡的都會刪 */
export const MINE = ['outbox', 'prefs', 'action.pending', 'hundredwait', 'homedraft', 'folders-open', 'cal.view', 'draw.tools',
  'album.', 'cowrite.', 'forge.', 'farm.seed.', 'capsule.draft.', 'diary.draft.', 'memory.draft.', 'faq.', 'swap.', 'weekly.', 'talk.', 'rank.',
  'nest.want.', 'nest.prev.', 'mini.board.', 'mini.project.', 'mini.table.', 'ai.seen.', 'moments-clr.'];
export const mine = (name) => MINE.some((m) => (m.endsWith('.') ? name.startsWith(m) : name === m));

const json = (k) => { try { return JSON.parse(localStorage[k] || 'null'); } catch { return null; } };
/** 登出過、還沒刪乾淨的帳號。at＝那一塊的鍵名前綴（'' 或 'acct:…:'） */
const plots = () => Object.keys(localStorage).filter((k) => k.endsWith(MARK)).map((k) => ({ mark: k, at: k.slice(0, -MARK.length), id: localStorage[k] }));

async function wipe({ at, id }) {
  const st = json(at + 'yw.idn'), alts = st?.acct === id && Array.isArray(st.list) ? st.list.map((x) => x?.identity_id).filter((x) => x && x !== st.origin) : [];   // 這個帳號的小號：各有自己的資料庫與通知
  for (const k of Object.keys(localStorage)) if (k === at + PLANS || (k.startsWith(at + BOX) && !mine(k.slice((at + BOX).length)))) delete localStorage[k];
  for (const k of [at, ...alts.map((a) => 'idn:' + a + ':')].map((p) => p + BELL)) {
    const o = json(k); if (Array.isArray(o?.list) && o.list.some((e) => e?.kind === 'friend')) localStorage[k] = JSON.stringify({ ...o, list: o.list.filter((e) => e?.kind !== 'friend') });
  }
  for (const s of [at ? '~acct-' + at.slice(5, -1) : '', ...alts.map((a) => '~' + a)]) { await empty('warmth-social' + s, id); await empty('warmth-files' + s); await empty('warmth-dav' + s); }
}

/** 資料庫的樣子見 media.mjs；檔案庫下載過的檔案（warmth-files，見 mini/files-store.mjs）整份清掉，伺服器都有。
    筆記的 WebDAV（warmth-dav，見 mini/notes-dav.mjs）只清同步紀錄：裡面有朋友寫的頁名。網址和帳密是自己的，留著 */
async function empty(name, id) {
  const db = await new Promise((ok) => {
    const r = window.__ywIdbRaw.open.call(indexedDB, name); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null);
    r.onupgradeneeded = () => r.transaction.abort();   // 本來就沒有這個資料庫：不要建出一個空的
  });
  if (!db) return;
  try {
    await new Promise((ok, no) => {
      const t = db.transaction([...db.objectStoreNames], 'readwrite'); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error);
      if (db.objectStoreNames.contains('f')) { t.objectStore('f').clear(); return; }
      if (db.objectStoreNames.contains('d')) { t.objectStore('d').openCursor().onsuccess = (e) => { const c = e.target.result; if (c) { c.update({ ...c.value, was: {}, pics: {} }); c.continue(); } }; return; }
      const kv = t.objectStore('kv');
      for (const p of ['last:' + id, 'mini:' + id, 'room:' + id, 'faces:' + id, 'th:', 'forge:']) kv.delete(IDBKeyRange.bound(p, p + '\uffff'));
      t.objectStore('blob').clear(); t.objectStore('face').clear();
    });
  } finally { db.close(); }
}

/** 登出的當下：這一頁還沒關，可能還在寫，記號留著 */
export async function start() { for (const p of plots()) await wipe(p); }
/** 重新載入之後：刪完，拿掉記號。now＝現在登入的是誰；同一個人又登入了，那些本來就是他的，不用刪 */
export async function finish(now = '') { for (const p of plots()) { if (p.id !== now) await wipe(p); delete localStorage[p.mark]; } }
