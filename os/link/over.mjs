// 疊在聊天室上面的一整層：小程式、名片、設定這些「進去看一下就回來」的畫面。一次只有一層，裡面可以一頁一頁往下走。
import { Stage, h } from '../social/kit.mjs';
export default function (X) {
  let box = null, stage = null, done = null;
  const close = (now) => {
    if (!stage) return; const b = box, s = stage; stage = box = null; done?.(); done = null;
    const gone = () => { s.destroy(); b.remove(); };
    if (now) gone(); else { b.classList.add('out'); b.inert = true; setTimeout(gone, 240); }
    X.main.inert = false; try { X.main.focus({ preventScroll: true }); } catch { /* 頁面正在換 */ }
    X.markRead();   // 蓋著的時候進來的訊息，現在才看到
  };
  return {
    /** open((stage) => …, { onClose })：已經有一層就接著往裡面走 */
    open(fn, { onClose } = {}) {
      if (!stage) {
        box = h('div.lk-over'); X.root.insertBefore(box, document.getElementById('lkviewer')); stage = new Stage(box, { embedded: true, exit: () => close() }); X.main.inert = true;
        try { document.activeElement?.blur?.(); } catch { /* 沒有焦點 */ }
      }
      if (onClose) { const prev = done; done = () => { prev?.(); onClose(); }; }
      fn(stage); return stage;
    },
    /** 有東西可以退就退一步，回傳 true */
    back() { if (!stage) return false; stage.back(); return true; },
    /** 要換到別的聊天室：最上面那一頁說不能走（還沒存）就留著，回傳 false */
    async leave() { const v = stage?.top; if (v?.ask && (await v.ask()) === false) return false; close(true); return true; },
    close, get stage() { return stage; }
  };
}
