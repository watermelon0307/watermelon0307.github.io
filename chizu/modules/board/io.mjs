// 把圖拿進來：選檔、拖放、貼上、網頁拖圖、影片。拿不到原圖時照實說，並告訴人怎麼做。
import { toast, pickFiles, prompt } from '../../core/ui.mjs';
import { blobs } from '../../core/blobs.mjs';
import { request } from '../../connect/index.mjs';
import { storePicture } from './data.mjs';

const isProject = (f) => /\.(chizuref|zip)$/i.test(f.name || ''), secs = (s) => new Promise((_, no) => setTimeout(() => no(new Error('讀太久了')), s * 1000));
/** 拖放的資料離開事件就讀不到，要馬上抄下來 */
export const readData = (dt) => ({ files: [...(dt.files || [])], html: dt.getData('text/html') || '', url: (dt.getData('text/uri-list') || '').split(/\r?\n/).find((l) => l && !l.startsWith('#')) || '', text: (dt.getData('text/plain') || '').trim() });
function fromHtml(html) { if (!html) return {}; const d = new DOMParser().parseFromString(html, 'text/html'), img = d.querySelector('img'), big = (img?.getAttribute('srcset') || '').split(',').map((s) => s.trim().split(/\s+/)).filter((s) => /^https?:/.test(s[0])).sort((a, b) => parseFloat(b[1]) - parseFloat(a[1]))[0]?.[0]; return { src: big || img?.getAttribute('src') || '', alt: img?.getAttribute('alt') || '', page: d.querySelector('a[href^="http"]')?.getAttribute('href') || '' }; }
const dataToBlob = (u) => { const [head, body] = u.split(','), raw = /;base64/i.test(head) ? atob(body) : decodeURIComponent(body); return new Blob([Uint8Array.from(raw, (c) => c.charCodeAt(0))], { type: /data:([^;,]+)/.exec(head)?.[1] || 'image/png' }); };

/** 錄影軟體和瀏覽器錄的影片常常沒寫總長，要跳到最後面才量得出來 */
export async function lengthOf(v) {
  if (Number.isFinite(v.duration)) return v.duration;
  await Promise.race([new Promise((ok) => { v.ondurationchange = () => Number.isFinite(v.duration) && ok(); v.currentTime = 1e7; }), new Promise((ok) => setTimeout(ok, 4000))]);
  v.ondurationchange = null;
  const all = Number.isFinite(v.duration) ? v.duration : v.currentTime || 0;
  await Promise.race([new Promise((ok) => { v.addEventListener('seeked', ok, { once: true }); v.currentTime = 0; }), new Promise((ok) => setTimeout(ok, 2000))]);
  return all;
}
/** 影片：抽一格當封面放在板子上，原檔留著可以逐格看 */
export async function videoCover(file, at = 0) {
  const v = document.createElement('video'), url = URL.createObjectURL(file); Object.assign(v, { muted: true, playsInline: true, preload: 'auto', src: url });
  try { await Promise.race([new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('這個影片格式瀏覽器打不開')); }), secs(20)]); const all = await lengthOf(v), t = Math.min(at || Math.min(0.1, all / 2), all); if (t) await Promise.race([new Promise((ok) => { v.onseeked = ok; v.currentTime = t; }), secs(8)]); const c = Object.assign(document.createElement('canvas'), { width: v.videoWidth, height: v.videoHeight }); c.getContext('2d').drawImage(v, 0, 0); const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.9)); if (!blob) throw new Error('抽不出畫面'); return { blob, dur: all }; } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}
async function nodeFrom(file, info = {}) {
  if (file.type.startsWith('video/')) { const { blob, dur } = await videoCover(file), blobId = await blobs.put(file, { name: file.name }); return storePicture(new File([blob], file.name || '影片.jpg', { type: 'image/jpeg' }), { ...info, media: { type: 'video', blobId, dur } }); }
  return storePicture(file, { ...info, ...(file.type === 'image/gif' && { media: { type: 'gif' } }) });
}
/** 檔案 → 放上板子。回傳放了幾張 */
export async function takeFiles(session, files, at = null, info = {}) {
  const project = files.find(isProject); if (project) { const { openProject } = await import('./out.mjs'); await openProject(project); return 0; } const ok = files.filter((f) => /^(image|video)\//.test(f.type)); if (!ok.length) { if (files.length) toast('這裡放得了圖片、動圖和影片', { tone: 'warn' }); return 0; }
  const nodes = [], bad = []; for (const [i, f] of ok.entries()) { if (ok.length > 3) session.busy.value = `正在放進來 ${i + 1}／${ok.length}`; try { nodes.push(await nodeFrom(f, info)); } catch (e) { console.warn(e); bad.push(f.name || '一張圖'); } } session.busy.value = ''; if (nodes.length) session.putPictures(nodes, at);
  if (bad.length) toast(`${bad.length > 1 ? bad.length + ' 個檔案' : `「${bad[0]}」`}讀不進來。${bad.some((n) => /heic|heif/i.test(n)) ? 'HEIC 要先轉成 JPG。' : '可能壞了，或是瀏覽器不認得的格式。'}`, { tone: 'bad', ms: 7000 }); return nodes.length;
}
const REFUSED = '這個網站不讓別的 App 拿圖。回到那個網頁，在圖上按右鍵（手機是長按）選「複製圖片」，再回來貼上。';
export async function takeUrl(session, url, at = null, info = {}) {
  session.busy.value = '正在拿圖…'; try {
    const blob = url.startsWith('data:image/') ? dataToBlob(url) : (await request(url, { as: 'blob', timeout: 25 })).data; if (!/^(image|video)\//.test(blob.type)) { toast(/html/.test(blob.type) ? '這是網頁的網址，不是圖片的。在圖上按右鍵選「複製圖片網址」再試。' : '這個網址打開不是圖片', { tone: 'warn', ms: 7000 }); return 0; }
    const name = decodeURIComponent((/([^/?#]+)(?:[?#]|$)/.exec(url.startsWith('data:') ? '' : url) || [])[1] || ''); return await takeFiles(session, [new File([blob], name || '網路圖片', { type: blob.type })], at, info);
  } catch (e) { console.warn(e); toast(e?.name === 'ConnectError' && e.code === 'url' ? e.message : navigator.onLine === false ? '現在沒有網路，拿不到網路上的圖' : REFUSED, { tone: 'warn', ms: 9000 }); return 0; } finally { session.busy.value = ''; }
}
/** 拖放、貼上共用：有檔案用檔案；只有網址就去拿原圖 */
export async function take(session, got, at = null) {
  const web = fromHtml(got.html), src = web.src || got.url, from = /^https?:/.test(web.page || src) ? web.page || src : ''; if (got.files.length) return takeFiles(session, got.files, at, { from, title: got.files.length === 1 ? web.alt : '' });
  if (/^(https?:|data:image\/)/.test(src)) return takeUrl(session, src, at, { from, title: web.alt }); if (/^https?:\/\/\S+$/.test(got.text)) return takeUrl(session, got.text, at, { from: got.text });
  if (got.text) { session.putText(got.text, at); return 1; } return 0;
}
export const askFiles = async (session, at = null) => takeFiles(session, [...(await pickFiles({ accept: 'image/*,video/*,.chizuref', multiple: true }))], at);
export const askUrl = async (session) => { const url = await prompt({ title: '圖片的網址', placeholder: 'https://', ok: '放進來' }); if (url?.trim()) await takeUrl(session, url.trim(), null, { from: url.trim() }); };
export async function pasteNow(session) {
  try { if (!navigator.clipboard?.read) throw new Error('no'); const files = [], items = await navigator.clipboard.read(); for (const it of items) { const t = it.types.find((x) => x.startsWith('image/')); if (t) files.push(new File([await it.getType(t)], '貼上的圖', { type: t })); } if (files.length) return takeFiles(session, files); const text = (await navigator.clipboard.readText().catch(() => '')).trim(); if (/^https?:\/\/\S+$/.test(text)) return takeUrl(session, text, null, { from: text }); toast('剪貼簿裡沒有圖片。先在別的地方按「複製圖片」。', { tone: 'warn' }); } catch { toast(navigator.maxTouchPoints && !matchMedia('(pointer: fine)').matches ? '這個瀏覽器不讓網頁讀剪貼簿。先把圖存到相簿，再按「加圖片」。' : '按 Ctrl+V（Mac 是 ⌘V）就會貼上', { tone: 'warn', ms: 6000 }); } return 0;
}
