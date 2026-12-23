// 拿圖的幾種方法、存成檔案櫃裡的圖片、找回來繼續標註。
import { store } from '../../core/store.mjs';
import { blobs, blobIdsIn } from '../../core/blobs.mjs';
import { ymd, hm, fmtShort } from '../../core/time.mjs';
import { openImage, newCanvas, canvasBlob, isImage } from '../../ocr/image.mjs';

export { isImage };
const BY = { screen: '截圖', paste: '貼上的圖', file: '圖片', camera: '照片', long: '長截圖', edit: '圖片' };
// Android 的 Chrome 有這個函式但一定會拒絕，所以當作沒有
export const canGrab = () =>
  typeof navigator.mediaDevices?.getDisplayMedia === 'function' && !/Android/i.test(navigator.userAgent);
export const shots = () =>
  store
    .all('media', { archived: false })
    .filter((o) => o.shot)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
const extOf = (type) =>
  ({ 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif' })[type] || 'png';
export const fileNameOf = (o, type = o.mime) =>
  `${String(o.title || '截圖')
    .replace(/[\\/:*?"<>|\n]+/g, '.')
    .slice(0, 80)}.${extOf(type)}`;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** 選視窗的面板。停在這一頁（stay）或跳到被選的畫面；取消回 null */
export async function askScreen({ audio = false, stay = true } = {}) {
  if (!canGrab()) throw new Error('這個瀏覽器不讓網頁截畫面。用裝置自己的截圖，再回來貼上或選檔案。');
  const c = typeof CaptureController === 'function' ? new CaptureController() : null;
  let stream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: 30 } },
      audio,
      selfBrowserSurface: 'include',
      surfaceSwitching: 'exclude',
      ...(c && { controller: c }),
    });
  } catch (e) {
    if (/system|os-level/i.test(e.message))
      throw new Error('電腦不讓瀏覽器錄畫面。到系統設定的「隱私權 → 螢幕錄製」打開這個瀏覽器，再試一次。');
    if (['NotAllowedError', 'AbortError'].includes(e.name)) return null;
    throw new Error('現在拿不到畫面，再試一次。');
  }
  try {
    c?.setFocusBehavior(stay ? 'no-focus-change' : 'focus-captured-surface');
  } catch {
    /* 選的是整個螢幕時不能指定 */
  }
  return stream;
}
export async function videoOf(stream) {
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  v.srcObject = stream;
  await v.play();
  for (let i = 0; i < 40 && !v.videoWidth; i++) await wait(50);
  return v;
}
/** 截一張畫面 → canvas；取消回 null。later：等幾秒再截（先把選單打開），onTick(剩幾秒) */
export async function grabScreen({ later = 0, onTick = () => {} } = {}) {
  const stream = await askScreen({ stay: !later });
  if (!stream) return null;
  try {
    const v = await videoOf(stream);
    for (let n = later; n > 0; n--) {
      onTick(n);
      await wait(1000);
    }
    if (!later) await wait(320);
    const c = newCanvas(v.videoWidth, v.videoHeight);
    c.getContext('2d').drawImage(v, 0, 0);
    v.srcObject = null;
    return c;
  } finally {
    onTick(0);
    stream.getTracks().forEach((t) => t.stop());
  }
}
/** 剪貼簿裡的圖 → Blob；沒有圖回 null；瀏覽器不讓讀就丟錯（請使用者自己按貼上） */
export async function readPaste() {
  if (!navigator.clipboard?.read) throw new Error('這個瀏覽器不讓網頁自己讀剪貼簿。在這一頁按 Ctrl+V 貼上。');
  let items;
  try {
    items = await navigator.clipboard.read();
  } catch {
    throw new Error('沒有讀剪貼簿的權限。直接在這一頁按 Ctrl+V 貼上。');
  }
  for (const i of items) {
    const t = i.types.find((x) => x.startsWith('image/'));
    if (t) return i.getType(t);
  }
  return null;
}
export const imagesIn = (dt) => [...(dt?.files || [])].filter(isImage);

/** 收下一張圖 → 存好的物件。source：Blob 或 canvas */
export async function addShot(source, { by = 'file', title, name, quiet } = {}) {
  const blob = source instanceof Blob ? source : await canvasBlob(source),
    im = await openImage(blob),
    w = im.w,
    h = im.h;
  im.free();
  const t = title || (by === 'file' && name ? name.replace(/\.[^.]+$/, '') : `${BY[by]} ${fmtShort(ymd())} ${hm()}`),
    id = await blobs.put(blob, { name: name || `${t.replace(/[/:]/g, '.')}.${extOf(blob.type)}` });
  return store.create(
    'media',
    {
      title: t,
      mediaType: 'image',
      blobId: id,
      mime: blob.type,
      size: blob.size,
      fileName: name || `${t.replace(/[/:]/g, '.')}.${extOf(blob.type)}`,
      icon: 'image',
      width: w,
      height: h,
      from: BY[by],
      shot: { by, raw: id, marks: [], w, h },
    },
    { label: '收下圖片', undo: !quiet },
  );
}
/** 檔案櫃裡本來就有的圖也能標註：第一次打開時補上標註要用的欄位 */
export async function asShot(ref) {
  let o = store.peek(ref);
  if (!o) o = store.all('media').find((m) => m.blobId === ref);
  if (o?.shot) return o;
  if (!o && String(ref).startsWith('blob_')) {
    const b = await blobs.get(ref);
    if (!b) throw new Error('找不到這張圖，可能已經刪掉了。');
    o = store.create(
      'media',
      {
        title: b.name.replace(/\.[^.]+$/, ''),
        mediaType: 'image',
        blobId: ref,
        mime: b.mime,
        size: b.size,
        fileName: b.name,
        icon: 'image',
      },
      { undo: false },
    );
  }
  if (!o || o.deletedAt) throw new Error('找不到這張圖，可能已經刪掉了。');
  if (o.mediaType !== 'image') throw new Error('這個檔案不是圖片。');
  const im = await openImage(o.blobId),
    w = im.w,
    h = im.h;
  im.free();
  return (
    store.update(
      o.id,
      { width: w, height: h, shot: { by: 'edit', raw: o.blobId, marks: [], w, h } },
      { undo: false },
    ) || store.peek(o.id)
  );
}
// 還有沒有別的東西在用這個檔案（筆記、待辦的附件…）
const usedBy = (id) => store.everything({ trash: true }).some((o) => blobIdsIn(o).has(id));
/** 存好標註的結果。舊的底圖沒有別人用就刪掉：蓋住的東西不能還留在裡面 */
export async function keepShot(id, { out, base, marks, u }) {
  const o = store.peek(id);
  if (!o) return null;
  const type = o.mime === 'image/jpeg' ? 'image/jpeg' : 'image/png',
    name = fileNameOf(o, type),
    old = [o.shot.raw, o.blobId],
    put = async (c, n) => blobs.put(await canvasBlob(c, type, 0.94), { name: n });
  let raw = o.shot.raw,
    blobId = raw;
  if (marks.length) {
    blobId = await put(out, name);
    if (base) raw = await put(base, '底圖-' + name);
  } else if (base) blobId = raw = await put(base, name); // 沒有標註就用原檔，不重新壓一次
  const file = await blobs.get(blobId);
  store.update(
    id,
    {
      blobId,
      mime: file.mime,
      size: file.size,
      width: out.width,
      height: out.height,
      fileName: name,
      shot: {
        ...o.shot,
        raw,
        marks,
        u,
        crop: null,
        w: (base || { width: o.shot.w }).width,
        h: (base || { height: o.shot.h }).height,
        stale: false,
      },
    },
    { undo: false },
  );
  const gone = [...new Set(old)].filter((b) => b !== raw && b !== blobId && !usedBy(b));
  if (gone.length) await blobs.remove(gone);
  return { blob: file.blob, blobId, name };
}
export const noteState = (id, { marks, crop }) => {
  const o = store.peek(id);
  if (o?.shot) store.update(id, { shot: { ...o.shot, marks, crop: crop || null, stale: true } }, { undo: false });
};
