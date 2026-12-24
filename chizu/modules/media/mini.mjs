// 離開播放頁之後，聲音還在播：底下一條小的，可以暫停、關掉、點回去。
import { html, useEffect, useMemo } from '../../core/lib.mjs';
import { Icon, IconBtn, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { onScreen } from '../../core/router.mjs';
import { closeVoice, nowId, voice } from './deck.mjs';
import { nextOf, skip } from './albums.mjs';
import { clock } from './logic.mjs';
import { Cover } from './player.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const onPage = (id) => onScreen('#/media/' + id);
export default function Mini() {
  const id = nowId.value,
    more = useMemo(() => !!id && !!store.peek(id) && !!nextOf(store.peek(id)), [id]); // 播放時每一格都會重畫，不能每次都翻整個影音庫
  const gone = !!id && (!store.get(id) || !!store.get(id).deletedAt);
  useEffect(() => {
    // 刪掉正在播的，聲音不能留著沒人管。這裡再看一次現在是哪一首：畫面算好到這一行之間可能已經換成別首了，不能關錯
    const now = nowId.peek(),
      o = now && store.peek(now);
    if (gone && now && (!o || o.deletedAt)) closeVoice();
  }, [gone, id]);
  if (!id || gone) return null;
  const o = store.get(id),
    d = voice(),
    t = d.t.value,
    on = d.playing.value;
  if (onPage(id) || (!on && t < 1)) return null;
  return html`<div class="mda-mini" role="region" aria-label="正在播放"><a href=${'#/media/' + id}><${Cover} o=${o} ratio=${1} /><span><b>${o.title}</b><small>${clock(t)}／${clock(d.dur.value || o.duration)}</small></span></a><button type="button" class="mda-play is-s" aria-label=${on ? '暫停' : '播放'} onClick=${d.toggle}><${Icon} n=${on ? 'pause' : 'play'} fill /></button>${more && html`<${IconBtn} n="skip-forward" label="下一個" onClick=${() => skip(1)} />`}<${IconBtn} n="x" label="關掉播放" onClick=${closeVoice} /><i style=${{ '--k': t / (d.dur.value || o.duration || 1) }} /></div>`;
}
