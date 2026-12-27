// 沉浸畫面：場景鋪滿整個螢幕，時間放在牆上，按鈕放在地板上；一陣子沒動，按鈕自己收起來。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { useBare, usePane } from '../../core/router.mjs';
import { Btn, IconBtn, cx, popover, hasLayer } from '../../core/ui.mjs';
import { now, isRunning } from './clock.mjs';
import { room } from './begin.mjs';
import { Running, Controls, Over, Aside, Care } from './now.mjs';
import { studyKey,describe } from './study-room.mjs';
import { Stage, sceneNow, inkOf } from './stage.mjs';
import { QuickMix } from './mixer.mjs';
import { QuickScene } from './scenes.mjs';
import { playing } from './sound.mjs';
import { WORLD } from './ui.mjs';
import { useStudio } from '../../shell/studio.mjs';

export function useAwake() {   // 開著的時候不讓螢幕自己暗掉；瀏覽器不支援就算了
  useEffect(() => { let lock, live = true; const ask = () => { if (!document.hidden) navigator.wakeLock?.request('screen').then((l) => { if (live) lock = l; else l.release(); }).catch(() => 0); }; ask(); document.addEventListener('visibilitychange', ask); return () => { live = false; document.removeEventListener('visibilitychange', ask); lock?.release().catch(() => 0); }; }, []);
}
export default function Room() {
  useStudio(WORLD); useBare(true); useAwake(); const r = now(), pane = usePane(), [idle, setIdle] = useState(false), box = useRef(), scene = sceneNow(), run = isRunning(r), deep = room.value === 'deep', [full, setFull] = useState(!!document.fullscreenElement), ink = inkOf(scene), light = ink > '#888888';
  const close = () => { if (document.fullscreenElement) document.exitFullscreen?.(); room.value = false; };
  useEffect(() => { let k; const el = box.current, wake = () => { setIdle(false); clearTimeout(k); k = setTimeout(() => { if (!hasLayer() && !el?.contains(document.activeElement?.closest?.('input'))) setIdle(true); }, 5000); }, ev = ['pointermove', 'pointerdown', 'keydown']; wake(); for (const e of ev) el.addEventListener(e, wake); return () => { clearTimeout(k); for (const e of ev) el.removeEventListener(e, wake); }; }, []);
  useEffect(() => { const k = (e) => { if (e.key === 'Escape' && !hasLayer()) close(); }, f = () => setFull(!!document.fullscreenElement); addEventListener('keydown', k); document.addEventListener('fullscreenchange', f); return () => { removeEventListener('keydown', k); document.removeEventListener('fullscreenchange', f); }; }, []);
  const pop = (view, w) => (e) => popover(e.currentTarget, ({ close: c }) => html`<${view} go=${(h) => { c(); close(); pane.go(h); }} />`, { width: w });
  return html`<div class=${cx('fo-room', scene===studyKey&&'is-reading', light ? 'is-lit' : 'is-dim', idle && run && r.from && 'is-idle', deep && 'is-deep')} style=${{ '--tx': ink }} ref=${box} role="region" aria-label="沉浸畫面"><${Stage} scene=${scene} paused=${run&&!r.from} label=${scene===studyKey?describe(r):null} kind=${r?.kind||''} act=${r?.act} full />
    <header><${IconBtn} n="x" label="離開沉浸畫面" onClick=${close} /><span class="sp" /><${IconBtn} n=${deep ? 'eye-off' : 'eye'} label=${deep ? '顯示時間' : '隱藏時間'} on=${deep} onClick=${() => { room.value = deep ? true : 'deep'; }} /><${IconBtn} n="image" label="換場景" onClick=${pop(QuickScene, 300)} /><${IconBtn} n=${playing.value ? 'volume-2' : 'volume-x'} label="環境音" on=${playing.value} onClick=${pop(QuickMix, 300)} />${document.fullscreenEnabled && html`<${IconBtn} n=${full ? 'minimize' : 'maximize'} label=${full ? '離開全螢幕' : '全螢幕'} onClick=${() => (full ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => 0))} />`}</header>
    ${!r ? html`<div class="fo-in"><div class="fo-over"><h2>準備好就開始</h2><div class="fo-acts"><${Btn} kind="primary" size="l" onClick=${close}>選要做什麼</${Btn}></div></div></div>` : !run ? html`<div class="fo-in"><${Over} r=${r} go=${(h) => { close(); pane.go(h); }} /></div>` : html`<div class="fo-in"><${Running} r=${r} deep=${deep} /></div><div class="fo-hide"><${Controls} r=${r} />${r.kind === 'break' ? html`<${Care} />` : html`<${Aside} dark />`}</div>`}</div>`;
}
