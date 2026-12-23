// 聊天「發現」裡朋友圈那一列的未讀：有人讚了、留言了是數字；好友有新動態是一個小點。
// 只在 <html> 上放兩個標記，樣子由 CSS 畫在圖示角上，不碰那一頁的節點（它常常整段重畫）。
import { rpc, watch, uid } from '../social/net.mjs';
if (uid()) {
  const css = document.createElement('style'), at = '[data-p="Moments"] > :is(.wf-ic, .cs-fi)'; css.textContent =
    `html:is([data-mo-n], [data-mo-new]) ${at} { position: relative; overflow: visible; }
     html[data-mo-new] ${at}::after { content: ""; position: absolute; right: -4px; top: -4px; width: 10px; height: 10px; border-radius: 50%; background: var(--wk-bad, #D9695F); }
     html[data-mo-n] ${at}::after { content: var(--mo-n); position: absolute; right: -8px; top: -7px; min-width: 19px; height: 19px; padding: 0 5px; border-radius: 10px; box-sizing: border-box; text-align: center; font: 600 11.5px/19px system-ui, sans-serif; color: #fff; background: var(--wk-badge, #B4534A); }`;
  document.head.append(css); const R = document.documentElement;
  watch(['moment'], async () => {
    let b; try { b = await rpc('moment_badge'); } catch (e) { if (e.code === 'MISSING') return; throw e; }
    if (b.notes > 0) R.dataset.moN = b.notes; else delete R.dataset.moN;
    R.toggleAttribute('data-mo-new', !b.notes && !!(b.feed || b.stories)); R.style.setProperty('--mo-n', '"' + (b.notes > 99 ? '99+' : b.notes) + '"');
    dispatchEvent(new Event('warmth:moments'));   // 底部「發現」分頁上的數字（wx.js）
  }, { first: true });
}
