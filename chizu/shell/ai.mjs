// 側邊助手：桌面在右邊並排（主畫面會跟著變窄重排，不會被壓扁），平板是從右邊滑出來的浮層。迷你對話和快捷指令在 helper.mjs、cmd.mjs。
import { html, effect, useState, useLayoutEffect } from '../core/lib.mjs';
import { route } from '../core/router.mjs';
import { sheet } from '../core/ui/overlay.mjs';
import { Btn, Skeleton } from '../core/ui/base.mjs';
import { aiOpen, wide, helper, aiWay, callAI, hushAI } from './state.mjs';

let P = null, over = null;
const load = async () => {
  const [m] = await Promise.all([
    import('../modules/chat/panel.mjs'),
    import('../core/ui/hooks.mjs').then(h => h.loadCSS(new URL('../modules/chat/style.css', import.meta.url).href))
  ]);
  P = m.ChatPanel;
  return P;
};
export function AIPanel(props) {
  const [V, set] = useState(() => P);
  useLayoutEffect(() => {
    if (V) return;
    let live = true;
    load().then(v => { if (live) set(() => v); }, () => { if (live) set(false); });
    return () => { live = false; };
  }, []);
  if (V) return html`<${V} ...${props} />`;
  return html`<div class="cz-pad">
    ${V === false ? html`<p role="alert">這一頁沒有載入成功，重新整理再試一次。</p>` : html`<${Skeleton} />`}
    <${Btn} kind="plain" size="s" onClick=${() => (props.onClose || hushAI)()}>關閉</${Btn}>
  </div>`;
}
const openNow = () => route.peek().id === 'chat' || helper.peek() === 'mini' || aiOpen.peek();
// 按一下打開、再按一下收起；on 給 true / false 就照做
export const toggleAI = (on) => { const open = openNow() || !!helper.peek(); if (on === false || (on === undefined && open)) hushAI(); else if (!open) callAI(); };
effect(() => {
  const on = aiOpen.value, w = wide.value, here = route.value.id === 'chat';
  if (on && !w && !here && !over) { over = sheet(({ close }) => html`<${AIPanel} dock onClose=${() => close()} />`, { bare: true, size: 'full', side: true, cls: 'is-ai', title: '芝芝', keepFocus: true }); over.done.then(() => { over = null; if (!wide.peek()) aiOpen.value = false; }); }
  else if (over && (!on || w || here)) { const o = over; over = null; o.close(); }
});
const reveal = () => { if (!openNow()) callAI(aiWay() === 'cmd' ? 'mini' : aiWay()); };

// 快速建立與今日輸入列在確認對話已接手後才清空草稿。不要為了送新問題而中止上一個回答。
export async function deliver(text, files, valid) {
  const [{ session, current }, { prepareFiles, submit }] = await Promise.all([
    import('../modules/chat/session.mjs'), import('../modules/chat/attachments.mjs')
  ]);
  if (!valid()) return false;
  const s = session();
  const live = () => valid() && current.peek() === s;
  if (s.busy.peek()) throw Error('芝芝還在回覆上一則訊息，請等回覆完成再送出。');
  const pack = await prepareFiles(files, s, live);
  if (!pack || !valid()) return false;
  const sent = await submit(s, { text, imgs: pack.imgs, docs: pack.docs, refs: [] }, live, reveal);
  if (!sent && valid()) throw Error('對話已變更，請重新確認後再送出。');
  return sent;
}

// 從任何地方把一句話交給芝芝
export async function ask(text, opts = {}) { reveal(); const { session, setPersona } = await import('../modules/chat/session.mjs'); if (opts.persona) setPersona(opts.persona); const s = session(); if (s.busy.peek()) s.stop(); return s.send(text, opts); }
