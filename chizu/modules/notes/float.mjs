// 浮動筆記：一則筆記開成浮在最上層的小窗，看別的網頁時也能寫。
// 有子母畫面視窗的瀏覽器用它（一直在最上面）；其他電腦瀏覽器開普通小視窗；手機沒有這種東西，就不給按鈕。
import { toast } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';

const pip = () => globalThis.documentPictureInPicture;
export const canFloat = () => !!pip() || matchMedia('(hover: hover) and (pointer: fine)').matches;
export async function floatNote(id) {
  await store.flush();                                     // 新視窗自己從本機資料庫讀，要先確定剛打的字已經存好
  const url = new URL(location.href); url.hash = `#/notes/${id}?float=1`;
  if (pip()) {
    try {
      const w = await pip().requestWindow({ width: 380, height: 520 }), frame = w.document.createElement('iframe');
      w.document.title = '筆記'; w.document.body.style.cssText = 'margin:0;height:100vh;overflow:hidden';
      frame.src = url.href; frame.style.cssText = 'border:0;width:100%;height:100%;display:block';
      w.document.body.append(frame);
      return;
    } catch { /* 沒有按鈕手勢或被擋住，改開一般小視窗 */ }
  }
  if (!open(url.href, 'chizu-float-' + id, 'popup,width=400,height=560')) toast('瀏覽器擋住了小視窗。到網址列旁邊允許這個網站開新視窗，再按一次。', { tone: 'warn' });
}
