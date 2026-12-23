// 日曆牆：整頁都是月曆，往下捲沒有盡頭。可以放到全螢幕投影，也可以一季印一頁。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { useBare, go, link } from '../../core/router.mjs';
import { today, addMonths } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, cx } from '../../core/ui.mjs';
import { CalendarBody } from '../calendar/view.mjs';
import { WallZoom } from '../calendar/views/wall.mjs';
import { jumpMonth, landing } from '../calendar/mini.mjs';
import { openLayers } from '../calendar/layers.mjs';

const canFull = () => !!document.documentElement.requestFullscreen;
export default function WallPage({ pane }) {
  const [date, setDate] = useState(today()), [show, setShow] = useState(false), full = useRef(false), narrow = pane.size === 'narrow', t = today();
  useBare(show); useEffect(() => { document.documentElement.classList.toggle('wc-full', show); return () => document.documentElement.classList.remove('wc-full'); }, [show]);
  const start = async () => { setShow(true); if (canFull()) { try { await document.documentElement.requestFullscreen(); full.current = true; } catch { /* 不給全螢幕時，至少收起旁邊的選單 */ } } }, stop = () => { setShow(false); if (document.fullscreenElement) document.exitFullscreen(); };
  // 按 Esc 或系統的手勢離開全螢幕，畫面也要一起回來
  useEffect(() => { if (!show) return; const back = () => { if (full.current && !document.fullscreenElement) { full.current = false; setShow(false); } }, key = (e) => { if (e.key === 'Escape' && !document.querySelector('.cz-sheet, .cz-pop')) stop(); }; document.addEventListener('fullscreenchange', back); document.addEventListener('keydown', key); return () => { document.removeEventListener('fullscreenchange', back); document.removeEventListener('keydown', key); }; }, [show]);
  const title = `${+date.slice(0, 4)}年${+date.slice(5, 7)}月`, print = () => import('../calendar/views/print.mjs').then((m) => m.openPrint({ date, kind: 'wall' }));
  const more = () => [{ label: '圖層', icon: 'layers-2', run: () => openLayers(null) }, { label: '在日程裡打開', icon: 'arrow-up-right', run: () => go(link('calendar', [date], { v: 'wall' })) }, narrow && { label: '列印', icon: 'printer', run: print }].filter(Boolean);
  return html`<${Page} class=${cx('cv-page wc-page', show && 'is-show')} flush wide more=${show ? null : more} tabs=${narrow && !show && html`<${WallZoom} />`}
    title=${html`<h1 class="cv-h1"><button type="button" aria-label=${`${title}，跳到別的月份`} onClick=${(e) => jumpMonth(e.currentTarget, date, (m) => setDate(landing(m)))}>${title}<${Icon} n="chevron-down" /></button></h1>${!narrow && html`<div class="cv-step"><${IconBtn} n="chevron-left" label="前一個月" onClick=${() => setDate(landing(addMonths(date, -1).slice(0, 7)))} /><${Btn} size="s" disabled=${date === t} onClick=${() => setDate(t)}>今天</${Btn}><${IconBtn} n="chevron-right" label="後一個月" onClick=${() => setDate(landing(addMonths(date, 1).slice(0, 7)))} /></div>`}`}
    actions=${show ? html`<${Btn} size="s" icon="minimize" onClick=${stop}>離開全螢幕</${Btn}>` : html`${!narrow && html`<${WallZoom} /><${IconBtn} n="printer" label="列印" onClick=${print} />`}${narrow && date !== t && html`<${Btn} size="s" kind="plain" onClick=${() => setDate(t)}>今天</${Btn}>`}<${IconBtn} n="maximize" label="全螢幕" onClick=${start} />`}>
    <${CalendarBody} kind="wall" date=${date} onDate=${setDate} bare /></${Page}>`;
}
