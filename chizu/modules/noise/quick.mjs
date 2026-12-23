// 小小的控制：頂端狀態、首頁小工具、專注頁用的面板。完整的調整在 #/noise。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { route, usePane, go } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { Icon, IconBtn, Btn, Chip, Slider, Check, popover, cx } from '../../core/ui.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import { noise, mine, playNoise, stopNoise, toggleNoise, setVolume, PRESETS } from './player.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

// 還剩幾分鐘（定時停止才有）
export function useLeft(until) { const [, tick] = useState(0); useEffect(() => { if (!until) return; const t = setInterval(() => tick((n) => n + 1), 10000); return () => clearInterval(t); }, [until]); return until ? Math.max(1, Math.ceil((until - Date.now()) / 60000)) : 0; }
export function Status() {
  const { on, name, blocked, until } = noise.value, left = useLeft(until); if (!on || route.value.id === 'noise') return null;
  return html`<div class="nz-st cz-glass"><button type="button" class="nz-st-n" onClick=${(e) => openNoise(e.currentTarget)} aria-label=${`白噪音：${name}`}><${Icon} n="waves" /><span>${blocked ? '點一下就會出聲' : name}</span>${left > 0 && html`<small>${left} 分</small>`}</button><button type="button" class="nz-st-x" aria-label="停掉白噪音" title="停掉白噪音" onClick=${() => stopNoise()}><${Icon} n="x" /></button></div>`;
}
export const openNoise = (anchor) => popover(anchor, ({ close }) => html`<${Panel} close=${close} />`, { width: 300 });
function Panel({ close }) {
  const s = noise.value, list = [...mine(), ...PRESETS];
  return html`<div class="nz-pan"><header><b>白噪音</b><${Btn} kind="plain" size="s" iconEnd="chevron-right" onClick=${() => { close(); go('#/noise'); }}>自己調</${Btn}></header>
    <div class="nz-pan-l" role="radiogroup" aria-label="要放哪一種">${list.map((p) => { const on = s.on && s.name === p.name; return html`<button type="button" role="radio" key=${p.id} aria-checked=${on} class=${cx(on && 'is-on')} onClick=${() => (on ? stopNoise() : playNoise(p.id))}><span>${p.name}</span>${on && html`<${Icon} n="check" />`}</button>`; })}</div>
    <footer><${IconBtn} n=${s.on ? 'pause' : 'play'} label=${s.on ? '停掉' : '播放'} onClick=${toggleNoise} /><${Slider} label="總音量" value=${Math.round(settings.get('noise.vol', 0.8) * 100)} onChange=${(v) => setVolume(v / 100)} /></footer></div>`;
}
// 首頁小工具：一顆播放鍵，加上幾個常用的組合
export function Quick({ size }) {
  const s = noise.value, pane = usePane(), list = [...mine(), ...PRESETS].slice(0, size === 's' ? 3 : 6);
  return html`<section class="td-b nz-w"><header><h3><a href="#/noise" onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); pane.go('#/noise'); }}>白噪音<${Icon} n="caret-right" /></a></h3><span class="sp" /><${IconBtn} n=${s.on ? 'pause' : 'play'} label=${s.on ? '停掉白噪音' : '播放白噪音'} onClick=${toggleNoise} /></header><p class="nz-w-n">${s.on ? `正在播 ${s.name}` : s.name || '還沒選'}</p><div class="cz-chips">${list.map((p) => html`<${Chip} key=${p.id} on=${s.on && s.name === p.name} onClick=${() => (s.on && s.name === p.name ? stopNoise() : playNoise(p.id))}>${p.name}</${Chip}>`)}</div></section>`;
}
