// 浮在聊天室上面的一層：面板、小選單、看圖、一句話提示。整頁的畫面用 X.over，這一層是透明的，聊天還看得到。
// 開著的時候下面先不能碰，返回鍵先收這一層；都收起來之後焦點回到原本的地方（打到一半的字和鍵盤都還在）。
import { Stage, h } from '../../social/kit.mjs';

export default function (X) {
  const box = h('div.ch-float', { style: { background: 'none', pointerEvents: 'none' } });   // 樣式檔還沒到的時候也不能蓋住聊天
  X.root.insertBefore(box, document.getElementById('lkviewer'));
  const stage = new Stage(box, { embedded: true, exit: () => false }), make = { sheet: stage.sheet, menu: stage.menu, viewer: stage.viewer }; let from = null;
  const settle = () => {
    if (stage.layers.length) return; X.main.inert = !!X.over.stage; const el = from; from = null;
    if (!X.main.inert && el?.isConnected && document.activeElement === document.body) el.focus({ preventScroll: true });
  };
  for (const k in make) stage[k] = (...a) => { if (!stage.layers.length) from = X.main.contains(document.activeElement) ? document.activeElement : null; const l = make[k].apply(stage, a); X.main.inert = true; l.done.then(settle); return l; };
  const back = X.over.back; X.over.back = () => { if (stage.layers.length) { stage.back(); return true; } return back(); };
  // 面板裡按下去的那一項換掉之後，焦點會掉到頁面上：Esc 還是先收這一層
  document.addEventListener('keydown', (e) => { if (e.key !== 'Escape' || e.isComposing || !stage.layers.length || box.contains(e.target)) return; e.preventDefault(); e.stopPropagation(); stage.back(); }, true);
  X.on('close', () => { while (stage.layers.length) stage.layers.at(-1).close(); });   // 換到別的聊天室：開到一半的面板是上一間的
  return stage;
}
