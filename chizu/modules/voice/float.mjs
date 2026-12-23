// 離開語音頁之後還看得到的東西：頂端的「在聽」「朗讀中」、叫名字時跳出來的小卡、放大的字幕。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { go, route } from '../../core/router.mjs';
import { Icon, IconBtn, cx, loadCSS } from '../../core/ui.mjs';
import { settings } from '../../core/settings.mjs';
import { Stage, stage } from './captions.mjs';
import { Order } from './command.mjs';
import { history } from './order.mjs';
import { reading, stop, toggle } from './reader.mjs';
import { wake, wakeOff } from './wake.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);
const SAY = { on: '在聽', rest: '先不聽', more: '請說' };
export function Status() {
  const w = wake.value, r = reading.value, here = route.value, onRead = here.id === 'voice' && here.path?.[0] === 'read'; if (!w && (!r || onRead)) return null;
  return html`<span class="vc-pills">${w && html`<span class=${cx('vc-pill cz-glass', 'is-' + w.state)}><button type="button" onClick=${() => go('#/voice/command')} aria-label=${`喚醒詞：${SAY[w.state]}`}><${Icon} n="ear" /><b>${SAY[w.state]}「${settings.get('voice.wake', '芝芝')}」</b></button><${IconBtn} n="x" size="s" label="不要聽了" onClick=${wakeOff} /></span>`}${r && !onRead && html`<span class="vc-pill cz-glass"><${IconBtn} n=${r.state === 'on' ? 'pause' : 'play'} size="s" label=${r.state === 'on' ? '暫停朗讀' : '接著唸'} onClick=${toggle} /><button type="button" onClick=${() => go('#/voice/read')}><b>${r.title || '朗讀'}</b></button><${IconBtn} n="x" size="s" label="不聽了" onClick=${stop} /></span>`}</span>`;
}
/** 叫名字下的指令，不管在哪一頁都看得到聽到什麼、要做什麼。做完過幾秒自己收起來 */
function Card() {
  const x = history.value[0], here = route.value, onPage = here.id === 'voice' && here.path?.[0] === 'command', [hide, setHide] = useState(''), done = x && ['done', 'no', 'fail'].includes(x.state), w = wake.value;
  useEffect(() => { if (!done) return; const t = setTimeout(() => setHide(x.id), x.state === 'fail' ? 9000 : 5000); return () => clearTimeout(t); }, [x?.id, x?.state]); if (!w || onPage || !x || hide === x.id || x.at < w.since) return null;
  return html`<div class="vc-float" role="status"><${Order} x=${x} /><${IconBtn} n="x" size="s" label="收起來" onClick=${() => setHide(x.id)} /></div>`;
}
export function Over() { return html`${stage.value && html`<${Stage} />`}<${Card} />`; }
