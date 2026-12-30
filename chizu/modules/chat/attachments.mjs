import { newId } from '../../core/id.mjs';
import { blobs } from '../../core/blobs.mjs';

// 對話與「＋」使用同一套附件規則。取消讀取時整批留在原處，不傳出半份資料。
export async function prepareFiles(files, s, active, left = 6) {
  const imgs = [], docs = [];
  let frames = false;
  for (const f of files) {
    if (!active()) return;
    if (f.type.startsWith('image/') || f.type.startsWith('video/')) {
      if (s.temporary) throw new Error('臨時對話不儲存圖片或影片，請改用文字附件。');
      if (!left) throw new Error('每次最多附六張圖片。');
      const pack = f.type.startsWith('video/') ? await (await import('./media.mjs')).frames(f, left, active) : { images: [f] };
      if (!active()) return;
      imgs.push(...pack.images.map(blob => ({ id: newId('blob'), blob })));
      left -= pack.images.length;
      if (pack.note) { docs.push(pack.note); frames = true; }
    } else {
      const { readFile } = await import('./files.mjs');
      if (!active()) return;
      const doc = await readFile(f, async (...args) => {
        const { consent } = await import('./media.mjs');
        return active() && consent(...args);
      }, active);
      if (!active() || !doc) return;
      if (!doc.text) throw new Error('附件沒有可讀取的文字。');
      if (doc.text.length > 500000) throw new Error('文字超過 50 萬字，請先分段。');
      docs.push(doc);
    }
  }
  return { imgs, docs, frames };
}

// 側欄、迷你視窗與全頁可能同時指向一份草稿。保證每次只有一處能把這組圖檔送出。
const sending = new WeakSet();
export async function submit(s, value, valid, accepted) {
  const text = value.text.trim(), images = value.imgs.map(row => row.id);
  if (!text && !images.length && !value.refs.length && !value.docs.length) return false;
  if (!valid() || s.busy.peek() || sending.has(s)) return false;
  if (s.temporary && images.length) throw new Error('臨時對話不儲存圖片。');
  sending.add(s);
  try {
    if (images.length) {
      await blobs.addPrivate(value.imgs, '對話圖片');
      if (!valid() || s.busy.peek()) {
        await blobs.remove(images);
        return false;
      }
    }
    // send 會同步接下這則訊息。等待回答期間，使用者仍然可以編輯下一份草稿。
    s.send(text, { images, refs: value.refs, files: value.docs });
    accepted?.();
    return true;
  } finally { sending.delete(s); }
}
