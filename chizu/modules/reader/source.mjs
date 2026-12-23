// 一本書、一篇筆記、一篇存下來的網頁、一段貼上的文字 → 同一種東西，閱讀器、閱讀燈、實驗室都從這裡拿內容：
//   { id, title, author, lang, pack, image(圖片編號)→網址, close() }
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { titleOf } from '../../core/registry.mjs';
import { packOf } from './data.mjs';
import { packBlocks, finish, escapeHtml } from './pack.mjs';

/** 圖片用到才從壓縮檔裡拿一張，不會一次全部解開 */
function imagesOf(pack, blobId) {
  const urls = new Map(); let zip = null;
  const list = () => (zip ||= (async () => { const blob = await blobs.blob(blobId), { openZip } = await import('../files/zipread.mjs'); return { blob, files: new Map((await openZip(blob)).map((e) => [e.name, e])) }; })());
  return {
    async image(id) {
      const i = pack.images?.[id]; if (!i) return blobs.url(id); if (urls.has(id)) return urls.get(id);
      const { blob, files } = await list(), e = files.get(i.path); if (!e) throw new Error('找不到這張圖'); const { takeOut } = await import('../files/zipread.mjs'), f = await takeOut(blob, e), url = URL.createObjectURL(new Blob([f], { type: i.mime })); urls.set(id, url); return url;
    },
    close() { urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear(); }
  };
}
/** PDF 的文字重新排過，給閱讀燈、實驗室用 */
async function pdfPack(b) { const [{ textPack }, { fileOf, passOf }] = await Promise.all([import('../pdf/convert.mjs'), import('../pdf/save.mjs')]); try { return await textPack(await fileOf(b), b, { password: passOf(b.id) }); } catch (e) { throw e.code === 'password' || e.code === 'wrong' ? new Error('這份 PDF 有密碼，先在 PDF 裡打開一次。') : e; } }

async function refPack(o) {
  if (o.kind === 'note') { const { blocksOf } = await import('../notes/data.mjs'); return packBlocks({ title: titleOf(o), blocks: await blocksOf(o) || [], asset: (id) => 'chizu:blob/' + id }); }
  return packBlocks({ title: titleOf(o), author: String(o.author || o.byline || ''), blocks: Array.isArray(o.blocks) ? o.blocks : [], html: o.html || '', text: o.text || o.content || '', asset: (id) => 'chizu:blob/' + id });
}
export async function loadSource(id) {
  const o = store.peek(id); if (!o || o.deletedAt) throw new Error('這本書不在了，可能在垃圾桶裡。');
  const ref = o.kind === 'book' ? (o.refId ? store.peek(o.refId) : null) : o; if (o.refId && o.kind === 'book' && (!ref || ref.deletedAt)) throw new Error('原本的那一篇已經刪掉了，可以到垃圾桶找回來。'); if (ref && (ref.secret || store.veiled(ref))) throw new Error('這一篇上了鎖，先在原本的地方解開。');
  const pack = ref ? await refPack(ref) : o.format === 'pdf' ? await pdfPack(o) : await packOf(o);
  if (!pack.chapters.some((c) => c.len || /<img/.test(c.html))) throw new Error(o.format === 'pdf' ? '這份 PDF 裡沒有文字，先在 PDF 工作室辨識文字。' : '這一篇還沒有內容。');
  return { id, title: titleOf(o), author: o.author || pack.meta.author || '', lang: o.lang || pack.meta.language || '', pack, ...imagesOf(pack, o.blobId) };
}
export function textSource(text, title = '貼上的文字') { const pack = finish({ meta: { title }, chapters: [{ id: 'c1', title, html: String(text).split(/\n+/).filter((l) => l.trim()).map((l) => `<p>${escapeHtml(l.trim())}</p>`).join('') }] }); return { id: '', title, author: '', lang: '', pack, image: async () => '', close() {} }; }
