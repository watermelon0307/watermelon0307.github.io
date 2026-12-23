// 主要動作：截畫面、貼上、選圖、拍照。首頁、快捷鍵、搜尋列、芝芝都走這裡。
import { pickFiles, toast, menu } from '../../core/ui.mjs';
import { signal } from '../../core/lib.mjs';
import { go } from '../../core/router.mjs';
import { addShot, grabScreen, readPaste, isImage, canGrab } from './data.mjs';

export const counting = signal(0); // 倒數還剩幾秒
const guard = async (fn) => {
  try {
    return await fn();
  } catch (e) {
    toast(e.message, { tone: 'bad' });
    return null;
  }
};
const edit = (o) => {
  if (o) go('#/capture/edit/' + o.id);
  return o;
};
/** 截一張畫面。later：先等幾秒（把選單打開再截） */
export const shoot = (later = 0) =>
  guard(async () => {
    if (!canGrab()) {
      toast('這個裝置的瀏覽器不讓網頁截畫面。用裝置自己的截圖，再回來選圖。');
      go('#/capture');
      return null;
    }
    const c = await grabScreen({
      later,
      onTick: (n) => {
        counting.value = n;
      },
    });
    return c && edit(await addShot(c, { by: 'screen' }));
  });
export async function takeImages(files, by = 'file') {
  const list = [...files].filter(isImage);
  if (!list.length) {
    toast('這不是圖片，換一個檔案試試。');
    return [];
  }
  const out = [];
  for (const f of list) {
    const o = await guard(() => addShot(f, { by, name: by === 'paste' ? '' : f.name }));
    if (o) out.push(o);
  }
  if (out.length === 1) edit(out[0]);
  else if (out.length) toast(`收下 ${out.length} 張圖了`);
  return out;
}
export const paste = () =>
  guard(async () => {
    const b = await readPaste();
    if (!b) {
      toast('剪貼簿裡沒有圖片。先截圖或複製一張圖。');
      return null;
    }
    return (await takeImages([b], 'paste'))[0];
  });
export const choose = async () =>
  takeImages((await pickFiles({ accept: 'image/*,.heic,.heif', multiple: true })) || []);
export const camera = async () =>
  takeImages((await pickFiles({ accept: 'image/*', capture: 'environment' })) || [], 'camera');
/** 快捷鍵：把剛複製的圖直接釘在上面 */
export const pastePin = () =>
  guard(async () => {
    const b = await readPaste();
    if (!b) {
      toast('剪貼簿裡沒有圖片。先截圖或複製一張圖。');
      return;
    }
    const o = await addShot(b, { by: 'paste' });
    (await import('./pins.mjs')).pinShot(o);
  });
/** 讀一張圖裡的字：不進標註，直接看結果 */
export const readOne = () =>
  guard(async () => {
    const [f] = (await pickFiles({ accept: 'image/*,.heic,.heif' })) || [];
    if (!f) return;
    const o = await addShot(f, { by: 'file', name: f.name });
    (await import('./read.mjs')).openRead(o);
  });
export const later = (at) =>
  menu(
    at,
    [3, 5, 10].map((n) => ({ label: `${n} 秒後截`, icon: 'timer', run: () => shoot(n) })),
    { title: '先等一下，把選單打開' },
  );
