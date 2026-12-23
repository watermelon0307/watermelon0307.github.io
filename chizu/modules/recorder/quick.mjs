// 兩個小地方：主畫面的「一鍵錄音」，和離開錄音筆之後頂端一直看得到的「錄音中」。
import { html } from '../../core/lib.mjs';
import { go, route } from '../../core/router.mjs';
import { Icon, IconBtn, cx, loadCSS } from '../../core/ui.mjs';
import { clock } from '../media/logic.mjs';
import { start, stop } from './desk.mjs';
import { asking, hold, live, mark, tick } from './engine.mjs';
import { recordings } from './data.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

export function Quick({ size, edit }) {
  const l = live.value, last = size !== 's' && !l && recordings()[0], saving = l?.state === 'saving';
  if (l) return html`<div class=${cx('rec-w', 'is-rec', 'is-' + size)}><button type="button" class="rec-key is-stop" aria-label="停下來並存好" disabled=${saving} onClick=${() => !edit && stop(go)}><${Icon} n="square" fill /></button><a href="#/recorder"><b class="num">${clock(tick.value)}</b><small><i class="rec-dot" />${l.state === 'on' ? '錄音中' : saving ? '正在存' : '暫停了'}</small></a>${size !== 's' && html`<span><${IconBtn} n=${l.state === 'on' ? 'pause' : 'play'} label=${l.state === 'on' ? '暫停' : '繼續'} onClick=${hold} /><${IconBtn} n="flag" label="標記" onClick=${() => mark()} /></span>`}</div>`;
  return html`<div class=${cx('rec-w', 'is-' + size)}><button type="button" class="rec-key" aria-label="開始錄音" disabled=${asking.value} onClick=${() => !edit && start()}><${Icon} n="mic" /></button><a href=${last ? '#/recorder/' + last.id : '#/recorder'}><b>${last ? last.title : '錄音'}</b><small>${last ? `上次錄的，${clock(last.duration)}` : asking.value ? '等你允許使用麥克風' : '按一下就錄'}</small></a></div>`;
}
export function Status() {
  const l = live.value; if (!l || route.value.id === 'recorder') return null; const on = l.state === 'on';
  return html`<button type="button" class=${cx('rec-st cz-glass', !on && 'is-held')} onClick=${() => go('#/recorder')} aria-label=${`${on ? '錄音中' : '錄音暫停了'}，${clock(tick.value)}，回去看`}><i class="rec-dot" /><b class="num">${clock(tick.value)}</b><span>${l.state === 'saving' ? '正在存' : on ? '錄音中' : '暫停了'}</span></button>`;
}
