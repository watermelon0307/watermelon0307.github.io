// 「先寫再說」：按下去就是一張空白頁，游標已經在裡面。
import { go } from '../../core/router.mjs';
import { isTouch } from '../../core/ui.mjs';
import { startDraft } from './data.mjs';

// 手機只在手指按下的那一刻准許跳出鍵盤，所以先聚焦一個看不見的輸入框，換好頁再把游標交給編輯器
export function holdKeyboard() {
  if (!isTouch.peek()) return;
  const i = document.createElement('input');
  i.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px'; i.setAttribute('aria-hidden', 'true'); i.tabIndex = -1;
  document.body.append(i); i.focus({ preventScroll: true });
  setTimeout(() => i.remove(), 1500);
}
export function startWriting(fields = {}, pane) { holdKeyboard(); (pane?.go || go)('#/notes/' + startDraft(fields)); }
