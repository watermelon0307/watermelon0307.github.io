// 離開播放頁之後，聲音還在播：底下一條小的，可以暫停、關掉、點回去。
import { html } from '../../core/lib.mjs';
import { Icon, IconBtn, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { route, split } from '../../core/router.mjs';
import { closeVoice, nowId, voice } from './deck.mjs';
import { clock } from './logic.mjs';
import { Cover } from './player.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const onPage = (id) => (route.value.id === 'media' && route.value.path[0] === id) || String(split.value || '').includes('/media/' + id);
export default function Mini() {
  const id = nowId.value;
  if (!id) return null;
  const o = store.get(id),
    d = voice(),
    t = d.t.value,
    on = d.playing.value;
  if (!o || o.deletedAt) return null;
  if (onPage(id) || (!on && t < 1)) return null;
  return html`<div class="mda-mini" role="region" aria-label="正在播放"><a href=${'#/media/' + id}><${Cover} o=${o} ratio=${1} /><span><b>${o.title}</b><small>${clock(t)}／${clock(d.dur.value || o.duration)}</small></span></a><button type="button" class="mda-play is-s" aria-label=${on ? '暫停' : '播放'} onClick=${d.toggle}><${Icon} n=${on ? 'pause' : 'play'} fill /></button><${IconBtn} n="x" label="關掉播放" onClick=${closeVoice} /><i style=${{ '--k': t / (d.dur.value || o.duration || 1) }} /></div>`;
}
