// 日曆牆：整頁都是月曆，往下捲沒有盡頭。可以放到全螢幕投影，也可以一季、一年印一頁。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { useBare, go, link } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, cx } from '../../core/ui.mjs';
import { CalendarBody } from '../calendar/view.mjs';
import { viewOf, titleFor, stepName } from '../calendar/views/index.mjs';
import { WallZoom } from '../calendar/views/wall.mjs';
import { jumpMonth, landing } from '../calendar/mini.mjs';
import { openLayers } from '../calendar/layers.mjs';

const root = () => document.documentElement;
/** 全螢幕：[開著嗎, 開, 關]。按 Esc 或系統的手勢離開時，畫面也一起回來 */
function useFull() {
  const [show, setShow] = useState(false), full = useRef(false);
  const start = async () => {
    setShow(true); if (!root().requestFullscreen) return;
    try { await root().requestFullscreen(); full.current = true; } catch { /* 不給全螢幕時，至少收起旁邊的選單 */ }
  };
  const stop = () => { setShow(false); if (document.fullscreenElement) document.exitFullscreen(); };
  useBare(show);
  useEffect(() => { root().classList.toggle('wc-full', show); return () => root().classList.remove('wc-full'); }, [show]);
  useEffect(() => {
    if (!show) return;
    const back = () => { if (full.current && !document.fullscreenElement) { full.current = false; setShow(false); } };
    const key = (e) => { if (e.key === 'Escape' && !document.querySelector('.cz-sheet, .cz-pop')) stop(); };
    document.addEventListener('fullscreenchange', back); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('fullscreenchange', back); document.removeEventListener('keydown', key); };
  }, [show]);
  return [show, start, stop];
}

export default function WallPage({ pane }) {
  const [date, setDate] = useState(today()), [show, start, stop] = useFull(), narrow = pane.size === 'narrow', roomy = pane.width >= 820, t = today(), v = viewOf('wall'), title = titleFor(v, date), byYear = v.unit === '年';
  const print = () => import('../calendar/views/print.mjs').then((m) => m.openPrint({ date, kind: 'wall' })), inCalendar = (kind, d) => go(link('calendar', [d], { v: kind }));
  const more = () => [{ label: '圖層', icon: 'layers-2', run: () => openLayers(null) }, { label: '在日程裡打開', icon: 'arrow-up-right', run: () => inCalendar('wall', date) }, narrow && { label: '列印', icon: 'printer', run: print }].filter(Boolean);
  const jump = (e) => jumpMonth(e.currentTarget, date, (m) => setDate(byYear ? m.slice(0, 4) + date.slice(4) : landing(m)), { years: byYear });
  const head = html`<h1 class=${cx('cv-h1', narrow && 'is-tight')}><button type="button" aria-label=${`${title}，跳到別的月份`} onClick=${jump}>${title}<${Icon} n="chevron-down" /></button></h1>
    ${!narrow && html`<div class="cv-step"><${IconBtn} n="chevron-left" label=${stepName(v, -1)} onClick=${() => setDate(v.step(date, -1))} /><${Btn} size="s" disabled=${date === t} onClick=${() => setDate(t)}>今天</${Btn}><${IconBtn} n="chevron-right" label=${stepName(v, 1)} onClick=${() => setDate(v.step(date, 1))} /></div>`}`;
  const actions = show ? html`<${Btn} size="s" icon="minimize" onClick=${stop}>離開全螢幕</${Btn}>` : html`${roomy && html`<${WallZoom} />`}${!narrow && html`<${IconBtn} n="printer" label="列印" onClick=${print} />`}${narrow && date !== t && html`<${Btn} size="s" kind="plain" onClick=${() => setDate(t)}>今天</${Btn}>`}<${IconBtn} n="maximize" label="全螢幕" onClick=${start} />`;
  return html`<${Page} class=${cx('cv-page wc-page', show && 'is-show')} flush wide more=${show ? null : more} tabs=${!roomy && !show && html`<${WallZoom} block=${narrow} />`} title=${head} actions=${actions}>
    <${CalendarBody} kind="wall" date=${date} onDate=${setDate} onOpen=${inCalendar} bare /></${Page}>`;
}
