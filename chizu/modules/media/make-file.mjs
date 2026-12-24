// 「做成檔案」真正做事的地方：頁面和芝芝都走這裡。做好的收成新的一份、連回原本那一個，原檔不動。
import { store } from '../../core/store.mjs';
import { routeOf } from '../../core/registry.mjs';
import { addFile, fileOf } from './data.mjs';
import { JOBS } from './outputs.mjs';

/** 做一種處理 → { blob, name, text, was? }，還沒有收起來 */
export async function makeFile(o, kind, { from = 0, to = 0, opt = {}, gate = null, signal, onProgress } = {}) {
  const f = await fileOf(o);
  return JOBS[kind].run({ o, f, from, to: to || o.duration || 0, opt, gate, signal, onProgress });
}
export const isMediaFile = (type) => /^(?:video|audio)\//.test(type);

/** 收起來：影片和聲音進影音庫，圖片和壓縮檔進檔案櫃 → { id, title, where, open } */
export async function keepFile(o, r) {
  const type = r.blob.type,
    file = new File([r.blob], r.name, { type }),
    tags = o.tags || [];
  if (isMediaFile(type)) {
    const { id } = await addFile(file, { title: r.title, tags, from: o.id });
    store.link(id, o.id);
    return { id, title: store.peek(id).title, where: '影音庫', open: '#/media/' + id };
  }
  const { addFiles, objOf } = await import('../files/data.mjs'),
    got = await addFiles([file], { tags, from: o.id });
  if (got.failed.length) throw new Error(got.failed[0].why);
  const id = objOf(got.ids[0] || got.same[0]);
  store.link(id, o.id);
  return { id, title: r.name, where: '檔案櫃', open: routeOf(store.peek(id)) };
}
