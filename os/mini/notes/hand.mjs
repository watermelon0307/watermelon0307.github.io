// 帶出去的最後一步：先準備好，再給一顆按了就存的按鈕。手機的分享面板一定要剛點完才叫得出來，不能等東西做好才叫。
// 共享筆記的匯出、檔案庫的下載都用這個。
import { h, icon, btn, progress } from '../../social/kit.mjs';
import { save } from '../../social/media.mjs';

export const size = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
let loading = null;
/** 打包 ZIP 的工具，用到才載入 */
export const zipper = () => (window.fflate ? Promise.resolve(window.fflate) : (loading ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../../../vendor/fflate/fflate.umd.js', import.meta.url).href; s.onload = () => ok(window.fflate); s.onerror = () => { loading = null; no(new Error('打包的工具沒有載入，檢查網路再試一次。')); }; document.head.append(s); })));
/** { 路徑: 文字 或 [Uint8Array, 選項] } → ZIP */
export const zip = async (tree) => { const F = await zipper(), out = {}; for (const k in tree) out[k] = typeof tree[k] === 'string' ? new TextEncoder().encode(tree[k]) : tree[k]; return new Blob([F.zipSync(out)], { type: 'application/zip' }); };
const touch = () => matchMedia('(pointer:coarse)').matches;
/** 存好幾個：手機一次交給分享面板，電腦一個一個下載。回傳有沒有存（自己按取消就是沒有） */
async function give(out) {
  const fs = out.map(([b, n]) => new File([b], n, { type: b.type }));
  if (fs.length > 1 && touch() && navigator.canShare?.({ files: fs })) { try { await navigator.share({ files: fs }); return true; } catch (e) { if (e?.name === 'AbortError') return false; throw new Error('這台裝置沒辦法一次存這麼多個。'); } }
  for (const [b, n] of out) if (!(await save(b, n, b.type))) return false; return true;
}
/** make(進度) → [Blob, 檔名] 的陣列。o：{ cls 樣式, doing 準備時的一句話, quick 夠快就不用再按一次 } */
export function hand(app, title, make, { cls = 'notes-files', doing = '正在拿圖片', quick = false } = {}) {
  let at = 0, of = 0, out = null, error = null, shut = false; const t0 = performance.now(), stop = new AbortController();
  const l = app.stage.sheet({ title, onClose: () => { shut = true; stop.abort(); }, body: () => (error ? h('p.so-lead', error) : out ? h('div', { class: cls }, out.map(([b, n]) => h('p', { key: n }, icon(/image/.test(b.type) ? 'image' : 'file-text', 18), h('span.so-clip', { 'data-no-hans': '' }, n), h('small', size(b.size))))) : h('div', { class: cls }, h('p', of ? doing + '，' + at + '／' + of : '正在準備'), progress(of ? at : 0, of || 1, { label: '進度' }))) });
  (async () => {
    try { out = await make((a, b) => { at = a; of = b; if (!shut) l.redraw(); }, stop.signal); } catch (e) { error = e.message && /[\u4e00-\u9fff]/.test(e.message) ? e.message.replace(/^LINK_[A-Z_]+:\s*/, '') : '沒有做成，等一下再試。'; }
    if (shut) return; if (out && quick && !touch() && performance.now() - t0 < 4000) { try { await give(out); l.close(); return; } catch { /* 改成自己按 */ } }
    l.redraw(); if (out) l.foot(btn(touch() ? '存到手機' : '下載', app.run(async () => { if (await give(out)) l.close(); }), { kind: 'main', icon: 'download' }));
  })();
}
