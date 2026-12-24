// 從外面進來的東西：手機的「分享」、用芝芝開啟檔案。先進收件箱，不自動分類。
import { runTool, tools, moreReady } from '../core/registry.mjs';
import { blobs } from '../core/blobs.mjs';
import { flush } from '../core/store.mjs';
import { go } from '../core/router.mjs';
import { toast } from '../core/ui/overlay.mjs';

// 分享進來的東西在這台只有暫存（Cache 的 chizu-share）那一份，所以順序是：讀出來 → 放進收件箱 → 等真的寫進資料庫 → 才清暫存、才說「已放進收件箱」。
// 中途失敗（空間不夠、收件箱關著）或分頁被系統收掉，暫存都還在：畫面上說原因，下次打開芝芝再收一次（shell/main.mjs）
const SHARE = 'chizu-share', at = (p) => new URL('../share/' + p, import.meta.url).href, rest = (ms) => new Promise((ok) => setTimeout(ok, ms));
// 給人看的原因。瀏覽器自己丟的錯是英文原文（UnknownError、JSON 的位置…），那種只留在 console，畫面上說中文；芝芝自己丟的（收件箱關著…）本來就是中文，照用
const why = (e) => (e?.name === 'QuotaExceededError' || /quota/i.test(e?.message || '') ? '這台裝置的空間不夠' : /[\u4e00-\u9fff]/.test(e?.message || '') ? e.message : '出了一點問題');
let taking = null;
/** 回 true＝收進來而且存好了；false＝沒有東西要收（說明讀不出來的會直接清掉），或這次沒收成（暫存留著） */
export function takeShare() {
  if (!('caches' in globalThis)) return Promise.resolve(false);
  // 兩個分頁同時打開時只讓一個收，不然會變兩份
  const run = () => (navigator.locks?.request ? navigator.locks.request(SHARE, take) : take());
  // 暫存打不開（有些瀏覽器的無痕模式）就當作沒有東西要收
  return (taking ||= run().catch((e) => { console.warn('分享的暫存讀不到', e); return false; }).finally(() => { taking = null; }));
}
async function take() {
  if (!(await caches.has(SHARE))) return false;                                    // 沒有就不要 open：open 會順手建一個空的
  const c = await caches.open(SHARE), m = await c.match(at('meta')); if (!m) return false; let made = [];
  try {
    // 說明壞掉（不是芝芝寫的那種 JSON）：再讀幾次都一樣，不能說「下次再收」然後每次開機都跳一次。檔案還讀得到就照收，只是沒有名字；什麼都沒有就說一次、清掉
    const meta = await m.json().then((x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : null), (e) => { console.warn('分享的說明讀不出來', e); return null; }), files = [];
    const named = meta ? (Array.isArray(meta.files) ? meta.files : []).map((f, i) => [at(i), f || {}]) : (await c.keys()).filter((k) => k.url !== at('meta')).map((k) => [k.url, {}]);
    for (const [u, f] of named) { const r = await c.match(u); if (r) files.push(new File([await r.blob()], f.name || '分享的檔案', { type: meta ? f.type : r.headers.get('content-type') || '' })); }
    const text = [meta?.title, meta?.text, meta?.url].filter((x, i, a) => x && typeof x === 'string' && a.indexOf(x) === i).join('\n');
    if (text || files.length) {
      const r = await stash(text, files, 'share', made); made = []; go('#/inbox');
      // 還沒寫進資料庫就不清暫存。寫不進去時資料層每隔幾秒會自己再試（畫面上另有「空間不夠」的提示），這裡跟著等
      while (!(await flush())) await rest(4000);
      toast('已放進收件箱', { undo: r.undoId });
    } else if (!meta) toast('分享的東西讀不出來，沒有收進來。回到原本的 App 再分享一次。', { tone: 'bad', ms: 8000 });
    // meta 先刪：只要它不在，剩下的就不會再被收一次
    await c.delete(at('meta')); for (const k of await c.keys()) await c.delete(k); return !!(meta || files.length);
  } catch (e) {
    console.warn('分享的東西沒有收進來', e); if (made.length) await blobs.remove(made).catch(() => {});
    toast(`分享的東西還沒收進來：${why(e)}。它還留著，下次打開芝芝會再收一次。`, { tone: 'bad', ms: 12000, action: { label: '不收了', run: () => caches.delete(SHARE).catch(() => {}) } });
    return false;
  }
}
// 檔案先存成附件，再建立收件。made 記這次存了哪些附件：後面失敗時呼叫的人可以清掉，不留沒有人用的檔案
async function stash(text, files, from, made = []) {
  const list = []; for (const f of files) { const id = await blobs.put(f, { name: f.name }); made.push(id); list.push({ id, name: f.name, mime: f.type, size: f.size }); }
  return runTool('add_inbox', { text, files: list, from }, { source: 'user' });
}
export async function toInbox(text, files, from) {
  if (!text && !files.length) return; const r = await stash(text, files, from); toast('已放進收件箱', { undo: r.undoId }); go('#/inbox');
}
// 直接打開的檔案交給檔案功能判斷怎麼看；沒有那個功能就放收件箱。檔案可能一開機就來，工具要是還沒載入就先等
export async function takeFiles(files) {
  if (!files.length) return; if (!tools.has('import_file')) await moreReady(); const t = tools.get('import_file'); if (!t) return toInbox('', files, 'open');
  try { const r = await t.run({ file: files.length > 1 ? files : files[0] }, { source: 'user', opened: true }); if (r.open) go(r.open); if (r.trouble) toast(r.message, { tone: 'warn' }); } catch (e) { toast(files.length > 1 ? e.message : `${files[0].name}：${e.message}`, { tone: 'bad' }); }
}
