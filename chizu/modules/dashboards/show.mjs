// 全螢幕展示：放在桌上或牆上看，蓋住整個視窗。電腦和平板一頁最多六塊、多的自動換頁；手機一次看一塊，左右滑。
import { html, render, useRef, useEffect, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { useBare } from '../../core/router.mjs';
import { useSize, IconBtn, reduced, cx } from '../../core/ui.mjs';
import { Block, useBoard, spanText } from './board.mjs';

const leave = () => { try { if (document.fullscreenElement) document.exitFullscreen(); } catch { /* 有些裝置不支援 */ } };
export const enter = () => { try { document.documentElement.requestFullscreen?.()?.catch?.(() => {}); } catch { /* 沒有全螢幕也照樣能看 */ } };
function Stage({ b, out }) {
  const box = useRef(), { w, h } = useSize(box), [r, d] = useBoard(b), [page, setPage] = useState(0), [auto, setAuto] = useState(!reduced.peek?.()), one = w < 600, per = one ? b.blocks.length : w < 1000 || h < 600 ? 4 : 6, pages = Math.max(1, Math.ceil(b.blocks.length / (per || 1))), at = Math.min(page, pages - 1), list = b.blocks.slice(at * per, at * per + per), n = list.length, cols = one || n < 2 ? 1 : n < 5 ? 2 : 3, rows = one ? 1 : Math.ceil(n / cols), room = Math.min(one ? 420 : 9999, Math.max(110, Math.floor((h - (rows - 1) * 32) / rows - 118))), big = !one && w / cols > 520 && room > 260, turn = (k) => setPage((at + k + pages) % pages);
  useEffect(() => { box.current?.closest('.da-show').focus({ preventScroll: true }); let lock; navigator.wakeLock?.request('screen').then((l) => { lock = l; }, () => {}); return () => { lock?.release?.(); leave(); }; }, []);
  useEffect(() => { const key = (e) => { if (e.key === 'Escape') out(); else if (e.key === 'ArrowRight') turn(1); else if (e.key === 'ArrowLeft') turn(-1); }; addEventListener('keydown', key); return () => removeEventListener('keydown', key); }, [at, pages]); useEffect(() => { if (one || pages < 2 || !auto) return; const t = setTimeout(() => turn(1), 20000); return () => clearTimeout(t); }, [at, pages, one, auto]);
  return html`<div class=${cx('da-show', one && 'is-phone')} tabindex="-1" role="dialog" aria-modal="true" aria-label=${b.title}><header><h1>${b.title}</h1><span>${spanText(r)}</span>${!one && pages > 1 && html`<${IconBtn} n="caret-left" label="上一頁" onClick=${() => turn(-1)} /><small>${at + 1} / ${pages}</small><${IconBtn} n="caret-right" label="下一頁" onClick=${() => turn(1)} /><${IconBtn} n=${auto ? 'pause' : 'play'} label=${auto ? '不要自動換頁' : '自動換頁'} onClick=${() => setAuto(!auto)} />`}<${IconBtn} n="x" label="離開全螢幕" onClick=${out} /></header>
    <div ref=${box} class=${one ? 'is-one' : ''} style=${{ '--cols': cols, '--rows': rows }}>${h > 0 && list.map((x) => html`<${Block} key=${x.id} b=${{ ...x, size: 'm' }} r=${r} d=${d} height=${room} big=${big} />`)}</div>${one && b.blocks.length > 1 && html`<p>左右滑看下一塊</p>`}</div>`;
}
// 畫在 body 底下才蓋得住側欄；格子（pane）裡的 fixed 只會蓋住那一格
export function Show({ b, pane }) {
  useBare(true); const host = useRef(null), out = () => { leave(); pane.go('#/dashboards/' + b.id, { replace: true }); }; useEffect(() => { const el = document.createElement('div'); document.body.append(el); host.current = el; return () => { render(null, el); el.remove(); }; }, []);
  useEffect(() => { if (host.current) render(html`<${Stage} b=${store.peek(b.id)} out=${out} />`, host.current); }); return html`<div class="cz-page" />`;
}
