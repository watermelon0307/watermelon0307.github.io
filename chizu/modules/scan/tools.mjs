// 芝芝、自動化、收件箱叫得到的掃描。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { blobs } from '../../core/blobs.mjs';
import { pictureOf } from '../capture/tools.mjs';
import { newScan, addPage, waitAll, readAll } from './data.mjs';
import { findIn } from './work.mjs';

export async function scanDocument({ files, file, look = '', title, as = 'scan' }, ctx = {}) {
  const list = [].concat(files || file || []);
  if (!list.length) return { message: '打開相機了。對準紙，停穩就會自動拍。', open: '#/scan/camera' };
  const ids = list.map((f) => pictureOf(f)),
    o = newScan(title);
  let sure = 0;
  try {
    for (const id of ids) {
      const r = await addPage(o.id, id, { look });
      await r.done;
    }
  } catch (e) {
    store.remove(o.id);
    throw e;
  }
  await waitAll();
  for (const p of store.peek(o.id).pages) if (p.sure) sure++;
  const note = sure < ids.length ? `有 ${ids.length - sure} 頁找不到邊緣，先用整張，可以點進去調四個角。` : '';
  if (as === 'text') {
    const text = await readAll(o.id, { signal: ctx.signal });
    return {
      message: `掃好 ${ids.length} 頁。${note}\n${text.slice(0, 600)}`,
      ids: [o.id],
      data: { text },
      open: '#/scan/' + o.id,
    };
  }
  if (as === 'pdf') {
    const { keepPDF } = await import('./out.mjs'),
      r = await keepPDF(o.id, { search: true, signal: ctx.signal });
    return {
      message: `「${titleOf(store.peek(o.id))}」存成 PDF 了，共 ${ids.length} 頁，裡面的字可以搜尋。${note}`,
      ids: [o.id, r.id].filter(Boolean),
      open: r.open,
    };
  }
  return { message: `掃好 ${ids.length} 頁，拉正也去掉陰影了。${note}`, ids: [o.id], open: '#/scan/' + o.id };
}
// 收件箱：照片裡看得到一張紙、四周還有桌面，才建議掃描。截圖本身就是滿版，不會被當成紙
const seen = new Map();
export async function suggest(item) {
  const pics = (item.files || []).filter((f) => /^image\/(jpeg|heic|heif|webp)/.test(f.mime || ''));
  if (!pics.length || pics.length > 12) return null;
  const id = pics[0].id;
  if (!seen.has(id))
    seen.set(
      id,
      (async () => {
        const r = await findIn(await blobs.blob(id)),
          q = r?.quad;
        if (!q || r.score < 0.85) return 0;
        const part =
          Math.abs(
            q.reduce((s, a, i) => {
              const b = q[(i + 1) % 4];
              return s + a[0] * b[1] - b[0] * a[1];
            }, 0),
          ) / 2;
        return part > 0.18 && part < 0.9 ? r.score : 0;
      })().catch(() => 0),
    );
  const s = await seen.get(id);
  return s
    ? {
        args: { files: pics.map((f) => f.id) },
        score: 0.66,
        why: '照片裡有一張紙',
        brief: `拉正、去陰影，${pics.length} 頁`,
      }
    : null;
}
