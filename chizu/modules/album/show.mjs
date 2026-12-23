// 幻燈片：一張一張慢慢換，照片會輕輕移動；點一下暫停。
import { html, useEffect, useMemo, useState } from '../../core/lib.mjs';
import { useBlobUrl } from '../../core/blobs.mjs';
import { useBare, usePane } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { IconBtn, cx, menu, reduced, useHotkey } from '../../core/ui.mjs';
import { Gone, useAwake } from '../home/life/kit.mjs';
import { dimOf, listOf, shownOf, whenLine } from './data.mjs';
import { search } from './find.mjs';

const listFor = (scope) => (scope.startsWith('q:') ? search(scope.slice(2)) : listOf(scope));
export default function Show({ scope = '', at }) {
  const pane = usePane(), list = useMemo(() => listFor(scope), [scope]), [i, set] = useState(() => Math.max(0, list.findIndex((o) => o.id === at))), [on, setOn] = useState(true), sec = settings.get('album.slide', 6), [bar, setBar] = useState(true), n = list.length; useBare(true); useAwake(on);
  useEffect(() => { if (!on || n < 2) return; const t = setTimeout(() => set((x) => (x + 1) % n), sec * 1000); return () => clearTimeout(t); }, [i, on, n, sec]); useEffect(() => { if (!on || !bar) return; const t = setTimeout(() => setBar(false), 2600); return () => clearTimeout(t); }, [on, bar, i]);
  const step = (d) => { set((x) => (x + d + n) % n); setBar(true); }; useHotkey('ArrowRight', () => step(1)); useHotkey('ArrowLeft', () => step(-1)); useHotkey('space', () => { setOn(!on); setBar(true); }); useHotkey('Escape', () => pane.back());
  if (!n) return html`<${Gone} what="可以播放的照片" home="#/album" />`; const o = list[i], prev = list[(i - 1 + n) % n];
  return html`<div class=${cx('al-show', (bar || !on) && 'is-bar')} onClick=${(e) => { if (!e.target.closest('button')) { setOn(!on); setBar(true); } }}>${n > 1 && html`<${Slide} key=${'a' + prev.id + (i - 1)} o=${prev} old />`}<${Slide} key=${'a' + o.id + i} o=${o} i=${i} sec=${sec} />
    <p><b>${o.note || o.spot?.name || ''}</b><span>${whenLine(o)}</span></p><footer><${IconBtn} n="x" label="關閉" onClick=${() => pane.back()} /><span /><${IconBtn} n="chevron-left" label="上一張" onClick=${() => step(-1)} /><${IconBtn} n=${on ? 'pause' : 'play'} label=${on ? '暫停' : '繼續'} onClick=${() => { setOn(!on); setBar(true); }} /><${IconBtn} n="chevron-right" label="下一張" onClick=${() => step(1)} /><span /><${IconBtn} n="timer" label="多久換一張" onClick=${(e) => menu(e.currentTarget, [4, 6, 10, 20].map((s) => ({ label: `${s} 秒`, checked: s === sec, run: () => settings.set('album.slide', s) })))} /></footer></div>`;
}
function Slide({ o, i = 0, sec = 6, old }) { const u = useBlobUrl(shownOf(o)), [w, h] = dimOf(o), tall = w / h < innerWidth / innerHeight * 0.8 || w / h > innerWidth / innerHeight * 1.5; return html`<figure class=${cx(old ? 'is-old' : 'is-now', tall && 'is-fit', !reduced.value && !old && 'is-move')} style=${{ '--sec': `${sec + 1.4}s`, '--dx': `${i % 2 ? 1.6 : -1.6}%`, '--dy': `${i % 3 ? -1.2 : 1.2}%` }}>${tall && u && html`<img class="is-blur" src=${u} alt="" />`}${u && html`<img src=${u} alt=${o.note || o.title} />`}</figure>`; }
