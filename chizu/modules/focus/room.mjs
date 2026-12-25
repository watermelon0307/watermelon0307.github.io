// 自習室：一扇大窗、一張書桌，芝芝在旁邊看書。窗外跟著現在的時間變；一陣子沒動，按鈕會自己收起來。
import { html, useState, useEffect, useMemo, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { useBare } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Btn, IconBtn, cx, popover, hasLayer } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { Art, mascotOn } from '../../core/ui/face.mjs';
import { now, tick, clock, isRunning, passed, nameOf } from './clock.mjs';
import { Controls, Over, Aside, Sounds } from './parts.mjs';
import { playing } from './sound.mjs';

export const timeOfDay = (h = new Date().getHours()) => (h >= 6 && h < 16 ? 'day' : h >= 16 && h < 19 ? 'dusk' : 'night');
const STARS = [[180, 90], [260, 180], [330, 70], [520, 48], [790, 175], [880, 70], [960, 150], [1040, 90], [400, 230], [1000, 240], [150, 240]];
function Scene({ sky }) {
  return html`<svg class="fo-scene" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><linearGradient id="fo-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="s-a" /><stop offset="1" class="s-b" /></linearGradient><radialGradient id="fo-glow"><stop offset="0" stop-color="#FFD66B" stop-opacity=".34" /><stop offset="1" stop-color="#FFD66B" stop-opacity="0" /></radialGradient></defs>
    <rect class="r-sky" width="1200" height="800" fill="url(#fo-sky)" />
    ${sky === 'night' && html`<g class="r-stars">${STARS.map(([x, y], i) => html`<circle key=${i} cx=${x} cy=${y} r=${i % 3 ? 2 : 3} style=${{ '--d': i * 0.7 + 's' }} />`)}</g><path class="r-moon" d="M1010 110a46 46 0 1 0 40 68 38 38 0 0 1-40-68Z" />`}
    ${sky !== 'night' && html`<g class="r-cloud"><path d="M150 210a26 26 0 0 1 48-14 34 34 0 0 1 64 10 22 22 0 0 1-4 44H158a20 20 0 0 1-8-40Z" /><path d="M910 150a22 22 0 0 1 41-12 29 29 0 0 1 54 9 19 19 0 0 1-3 37h-85a17 17 0 0 1-7-34Z" /></g>`}
    <path class="r-hill" d="M0 560C160 500 300 520 430 548c150 32 260-40 420-34 140 6 250 46 350 30v256H0Z" /><path class="r-hill2" d="M0 610c200-44 380-10 560 0s420-52 640-20v210H0Z" />
    <g class="r-frame"><path d="M0 0h1200v26H0Z" /><path d="M296 0h12v640h-12ZM892 0h12v640h-12Z" /><path d="M0 628h1200v18H0Z" /></g>
    <path class="r-desk" d="M0 690h1200v110H0Z" /><path class="r-edge" d="M0 690h1200v10H0Z" /><path class="r-wall" d="M0 646h1200v44H0Z" />
    <g class="r-books"><path class="b1" d="M690 668h84v22h-84Z" /><path class="b2" d="M698 648h74v20h-74Z" /><path class="b3" d="M690 630h70v18h-70Z" /></g>
    <g class="r-cup"><path d="M462 654h36v26a10 10 0 0 1-10 10h-16a10 10 0 0 1-10-10Z" /><path class="r-ear" d="M498 660h6a8 8 0 0 1 0 18h-6" /></g>
    ${sky === 'night' && html`<ellipse class="r-glow" cx="600" cy="640" rx="420" ry="240" fill="url(#fo-glow)" />`}</svg>`;
}

export default function Room({ close }) {
  useBare(true); const r = now(), [idle, setIdle] = useState(false), box = useRef(), t = r?.taskId && store.get(r.taskId), sky = timeOfDay(), brk = r?.kind === 'break'; tick.value;
  useEffect(() => { let k; const wake = () => { setIdle(false); clearTimeout(k); k = setTimeout(() => { if (!hasLayer() && !box.current?.contains(document.activeElement?.closest?.('input'))) setIdle(true); }, 5000); }; wake(); const el = box.current; for (const e of ['pointermove', 'pointerdown', 'keydown']) el.addEventListener(e, wake); return () => { clearTimeout(k); for (const e of ['pointermove', 'pointerdown', 'keydown']) el.removeEventListener(e, wake); }; }, []);
  useEffect(() => { const k = (e) => { if (e.key === 'Escape' && !hasLayer()) close(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  // 開著的時候不讓螢幕自己暗掉；瀏覽器不支援就算了
  useEffect(() => { let lock, live = true; const ask = () => { if (!document.hidden) navigator.wakeLock?.request('screen').then((l) => { if (live) lock = l; else l.release(); }).catch(() => 0); }; ask(); document.addEventListener('visibilitychange', ask); return () => { live = false; document.removeEventListener('visibilitychange', ask); lock?.release().catch(() => 0); }; }, []);
  const run = isRunning(r), scene = useMemo(() => html`<${Scene} sky=${sky} />`, [sky]);
  return html`<div class=${cx('fo-room', 'is-' + sky, idle && run && r.from && 'is-idle')} ref=${box} role="region" aria-label="自習室">${scene}
    <header><${IconBtn} n="x" label="離開自習室" onClick=${close} /><span class="sp" /><${IconBtn} n=${playing.value ? 'volume-2' : 'volume-x'} label="環境音" on=${playing.value} onClick=${(e) => popover(e.currentTarget, () => html`<${Sounds} />`, { width: 300 })} /></header>
    <div class="fo-in">${!r ? html`<div class="fo-over"><h2>準備好就開始</h2><div class="fo-acts"><${Btn} kind="primary" size="l" onClick=${close}>選要做什麼</${Btn}></div></div>` : !run ? html`<${Over} r=${r} />` : html`<b class="fo-time" role="timer">${clock(r)}</b><p>${brk ? '休息一下，站起來走走' : t ? titleOf(t) : nameOf(r) || '專注中'}${!r.from ? '（暫停中）' : ''}</p>${r.minutes > 0 && html`<i class="fo-bar"><i style=${{ width: Math.min(100, (passed(r) / (r.minutes * 60000)) * 100) + '%' }} /></i>`}<div class="fo-hide"><${Controls} r=${r} /><${Aside} dark=${sky === 'night'} /></div>`}</div>
    ${mascotOn() && html`<div class="fo-chizu">${run && !brk ? html`<${Art} scene="focus" size=${170} />` : html`<${Chizu} pose=${brk ? 'sleep' : 'sit'} size=${170} still=${!r?.from} />`}</div>`}</div>`;
}
