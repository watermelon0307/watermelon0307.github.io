// 桌面懸浮鐘：電腦上的一個小視窗，永遠在最上層。瀏覽器支援文件子母畫面才有（Chrome、Edge）。
import { effect } from '../../core/lib.mjs';
import { now, tick, clock, isRunning, pause, resume, nameOf } from './clock.mjs';

export const canFloat = () => 'documentPictureInPicture' in window;
export async function float() {
  const w = await window.documentPictureInPicture.requestWindow({ width: 260, height: 150 }), d = w.document, dark = document.documentElement.dataset.mode === 'dark';
  d.documentElement.lang = document.documentElement.lang; d.title = '專注小島'; const st = d.createElement('style'); st.textContent = `body{margin:0;height:100vh;display:grid;place-items:center;align-content:center;gap:4px;font-family:system-ui,sans-serif;background:${dark ? '#1d2430' : '#f3f5f8'};color:${dark ? '#e8edf5' : '#3f4854'};cursor:pointer;user-select:none}b{font-size:44px;font-weight:600;font-variant-numeric:tabular-nums;line-height:1.1}p{margin:0;font-size:13px;opacity:.8;max-width:90vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`; d.head.append(st);
  const b = d.createElement('b'), p = d.createElement('p'); d.body.append(b, p); d.body.onclick = () => { const r = now(); if (!r || r.kind === 'over') window.focus(); else if (r.from) pause(); else resume(); };
  const off = effect(() => { tick.value; const r = now(), on = isRunning(r); b.textContent = on ? clock(r) : '00:00'; p.textContent = !on ? '沒有在計時' : !r.from ? '暫停中，點一下繼續' : r.kind === 'break' ? '休息一下' : nameOf(r) || '專注中'; }); w.addEventListener('pagehide', off); return w;
}
