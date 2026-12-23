// 掃描的文件：一份有好幾頁，每頁留著原圖、四個角、看起來的樣子和轉的方向，隨時可以重做。
import { store } from '../../core/store.mjs';
import { blobs, blobIdsIn } from '../../core/blobs.mjs';
import { shortId } from '../../core/id.mjs';
import { ymd, hm, fmtShort } from '../../core/time.mjs';
import { toCanvas, canvasBlob, isImage } from '../../ocr/image.mjs';
import { readText } from '../../ocr/index.mjs';
import { readCodes } from '../../ocr/codes.mjs';
import { findIn, makePage, WHOLE } from './work.mjs';

export { isImage };
export const scans = () =>
  store.all('scan', { archived: false }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
export const pagesOf = (id) => store.peek(id)?.pages || [];
export const pageOf = (id, page) => pagesOf(id).find((p) => p.id === page);
export const textOf = (o) =>
  (o.pages || [])
    .map((p) => p.text)
    .filter(Boolean)
    .join('\n\n');
export const newScan = (title) =>
  store.create('scan', { title: title || `掃描 ${fmtShort(ymd())} ${hm()}`, pages: [] }, { label: '新的掃描' });
export const setPages = (id, pages, label) => store.update(id, { pages }, label ? { label } : { undo: false });
const patch = (id, page, p) =>
  setPages(
    id,
    pagesOf(id).map((x) => (x.id === page ? { ...x, ...p } : x)),
  );

// 一頁一頁排隊做：連續拍的時候記憶體才不會爆
let line = Promise.resolve();
const queue = (fn) => {
  const p = line.then(fn, fn);
  line = p.catch(() => {});
  return p;
};
const usedBy = (blob) => store.everything({ trash: true }).some((o) => blobIdsIn(o).has(blob));
/** 照這一頁現在的設定重新做成品。canvas：原圖（剛拍的就不用再讀一次檔） */
async function build(id, page, canvas) {
  let p = pageOf(id, page);
  if (!p) return;
  const src = canvas || (await toCanvas(p.raw, { max: 3200, ground: '#fff' })).canvas;
  let quad = p.quad;
  if (!quad) {
    const f = await findIn(src);
    quad = f?.quad || WHOLE;
    p = { ...p, quad, sure: !!f };
  }
  const made = await makePage(src, { quad, look: p.look, deg: p.turn }),
    out = await blobs.put(await canvasBlob(made.canvas, 'image/jpeg', 0.86), { name: '掃描.jpg' }),
    codes = (await readCodes(made.canvas).catch(() => [])).map(({ text, format }) => ({ text, format })),
    old = p.out;
  if (!pageOf(id, page)) return void blobs.remove(out);
  patch(id, page, {
    quad,
    sure: p.sure,
    look: made.look,
    out,
    ow: made.canvas.width,
    oh: made.canvas.height,
    codes,
    text: null,
    lines: null,
    busy: false,
    bad: null,
  });
  if (old && !usedBy(old)) await blobs.remove(old);
}
const run = (id, page, canvas) =>
  queue(() =>
    build(id, page, canvas).catch((e) => {
      patch(id, page, { busy: false, bad: e.message });
      throw e;
    }),
  );
/** 加一頁。source：照片（Blob 或畫布）；回傳頁的編號，成品在背景做好 */
export async function addPage(id, source, { quad = null, look = '' } = {}) {
  const { canvas } = await toCanvas(source, { max: 3200, area: 12e6, ground: '#fff' }),
    raw = await blobs.put(await canvasBlob(canvas, 'image/jpeg', 0.9), { name: '原圖.jpg' }),
    page = { id: shortId(8), raw, w: canvas.width, h: canvas.height, quad, look, turn: 0, busy: true };
  if (!store.peek(id)) return null;
  setPages(id, [...pagesOf(id), page]);
  return { page: page.id, done: run(id, page.id, canvas) };
}
/** 改四角、樣子、方向，然後重做 */
export const redo = (id, page, p) => {
  patch(id, page, { ...p, busy: true });
  return run(id, page);
};
export const dropPage = (id, page) =>
  setPages(
    id,
    pagesOf(id).filter((p) => p.id !== page),
    '刪掉一頁',
  );
export const waitAll = () => line;
/** 上次做到一半就關掉的頁：打開時接著做完 */
export const resume = (id) => {
  for (const p of pagesOf(id)) if (p.busy || (!p.out && !p.bad)) run(id, p.id).catch(() => {});
};

/** 把每一頁的字讀出來（讀過的不重讀）。onStep(0–1, 說明) */
export async function readAll(id, { onStep = () => {}, signal } = {}) {
  await waitAll();
  const list = pagesOf(id).filter((p) => p.out && p.text == null);
  for (let i = 0; i < list.length; i++) {
    const p = list[i],
      r = await readText(p.out, {
        mode: 'local',
        signal,
        onProgress: (v, say) =>
          onStep(
            (i + v) / list.length,
            list.length > 1 ? `第 ${pagesOf(id).findIndex((x) => x.id === p.id) + 1} 頁：${say}` : say,
          ),
      });
    if (pageOf(id, p.id)?.out === p.out)
      patch(id, p.id, {
        text: r.text,
        lines: r.lines.map((l) => [l.text, ...[l.box.x, l.box.y, l.box.w, l.box.h].map(Math.round)]),
      });
  }
  return textOf(store.peek(id));
}
/** 第一頁像什麼：細長的收據、名片大小的卡 */
export function kindOf(o) {
  const p = o.pages?.[0];
  if (!p?.ow || o.pages.length > 1) return '';
  const r = Math.max(p.ow, p.oh) / Math.min(p.ow, p.oh),
    part = p.quad
      ? Math.abs(
          p.quad.reduce((s, a, i) => {
            const b = p.quad[(i + 1) % 4];
            return s + a[0] * b[1] - b[0] * a[1];
          }, 0),
        ) / 2
      : 1;
  return p.look === 'receipt'
    ? 'receipt'
    : p.sure && p.look !== 'board' && part < 0.7 && r > 1.52 && r < 1.8
      ? 'card'
      : '';
}
