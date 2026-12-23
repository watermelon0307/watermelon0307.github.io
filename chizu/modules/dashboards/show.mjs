// 全螢幕展示：放在桌上或牆上看。一個畫面放得下全部；手機一次看一塊，左右滑。
import { html, useRef, useEffect } from '../../core/lib.mjs';
import { useBare } from '../../core/router.mjs';
import { useSize, IconBtn } from '../../core/ui.mjs';
import { Block, useBoard, spanText } from './board.mjs';

const leave = () => { try { if (document.fullscreenElement) document.exitFullscreen(); } catch { /* 有些裝置不支援 */ } };
export const enter = () => { try { document.documentElement.requestFullscreen?.()?.catch?.(() => {}); } catch { /* 沒有全螢幕也照樣能看 */ } };
export function Show({ b, pane }) {
  useBare(true); const box = useRef(), { w, h } = useSize(box), [r, d] = useBoard(b), n = b.blocks.length, one = w < 600, cols = one ? 1 : n < 2 ? 1 : n < 5 ? 2 : 3, rows = one ? 1 : Math.ceil(n / cols), cell = (h - (rows - 1) * 32) / rows, room = Math.max(96, Math.floor(cell - 116)), big = !one && w / cols > 520 && room > 260, out = () => { leave(); pane.go('#/dashboards/' + b.id, { replace: true }); };
  useEffect(() => { const key = (e) => { if (e.key === 'Escape') out(); }; addEventListener('keydown', key); let lock; navigator.wakeLock?.request('screen').then((l) => { lock = l; }, () => {}); return () => { removeEventListener('keydown', key); lock?.release?.(); leave(); }; }, []);
  return html`<div class="da-show"><header><h1>${b.title}</h1><span>${spanText(r)}</span><${IconBtn} n="x" label="離開全螢幕" onClick=${out} /></header><div ref=${box} class=${one ? 'is-one' : ''} style=${{ '--cols': cols, '--rows': rows }}>${h > 0 && b.blocks.map((x) => html`<${Block} key=${x.id} b=${{ ...x, size: 'm' }} r=${r} d=${d} height=${room} big=${big} />`)}</div>${one && n > 1 && html`<p>左右滑看下一塊</p>`}</div>`;
}
