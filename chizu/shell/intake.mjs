// 從外面進來的東西：手機的「分享」、用芝芝開啟檔案。先進收件箱，不自動分類。
import { runTool, tools, moreReady } from '../core/registry.mjs';
import { blobs } from '../core/blobs.mjs';
import { go } from '../core/router.mjs';
import { toast } from '../core/ui/overlay.mjs';

export async function takeShare() {
  if (!('caches' in window)) return; const c = await caches.open('chizu-share'), at = (p) => new URL('../share/' + p, import.meta.url).href, m = await c.match(at('meta')); if (!m) return;
  const meta = await m.json(), files = []; for (const [i, f] of meta.files.entries()) { const r = await c.match(at(i)); if (r) files.push(new File([await r.blob()], f.name || '分享的檔案', { type: f.type })); }
  for (const k of await c.keys()) await c.delete(k);
  await toInbox([meta.title, meta.text, meta.url].filter((x, i, a) => x && a.indexOf(x) === i).join('\n'), files, 'share');
}
export async function toInbox(text, files, from) {
  if (!text && !files.length) return; const list = []; for (const f of files) list.push({ id: await blobs.put(f, { name: f.name }), name: f.name, mime: f.type, size: f.size });
  const r = await runTool('add_inbox', { text, files: list, from }, { source: 'user' }); toast('已放進收件箱', { undo: r.undoId }); go('#/inbox');
}
// 直接打開的檔案交給檔案功能判斷怎麼看；沒有那個功能就放收件箱。檔案可能一開機就來，工具要是還沒載入就先等
export async function takeFiles(files) {
  if (!files.length) return; if (!tools.has('import_file')) await moreReady(); const t = tools.get('import_file'); if (!t) return toInbox('', files, 'open');
  try { const r = await t.run({ file: files.length > 1 ? files : files[0] }, { source: 'user', opened: true }); if (r.open) go(r.open); if (r.trouble) toast(r.message, { tone: 'warn' }); } catch (e) { toast(files.length > 1 ? e.message : `${files[0].name}：${e.message}`, { tone: 'bad' }); }
}
