// 這一頁可以請芝芝做的事：開場時是一排排的按鈕，聊起來之後收成輸入框上面的一排。
// 健康、收支沒有開放時不列操作，只說明並給一顆「允許」；允許了也還是每段對話先問。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { route } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { setRead } from '../../core/privacy.mjs';
import { Icon, Btn, toast, cx } from '../../core/ui.mjs';
import { place } from '../../ai/context.mjs';
import { actsHere } from '../../ai/acts.mjs';

export function useActs(on = true) {
  const [v, set] = useState(null), hash = route.value.hash, at = place.value, open = settings.get('ai.read', null);
  useEffect(() => { if (!on) return; let live = true; actsHere().then((x) => live && set(x), (e) => console.error(e)); return () => { live = false; }; }, [on, hash, at, open]);
  return on ? v : null;
}
const doAct = (a, s, e) => (a.run ? a.run(e.currentTarget) : a.tool ? s.act(a.label, [{ tool: a.tool, args: a.args || {} }]) : s.send(a.say));
export function Acts({ acts, s, row }) {
  if (!acts) return null; if (acts.shut) return html`<${Shut} area=${acts.shut} row=${row} />`; if (!acts.list.length) return null;
  return html`<div class=${cx('ch-acts', row && 'is-row')} role="group" aria-label=${`${acts.name}可以做的事`}>${acts.list.map((a) => html`<button type="button" key=${a.label} onClick=${(e) => doAct(a, s, e)}><${Icon} n=${a.icon} /><span>${a.label}</span></button>`)}</div>`;
}
function Shut({ area, row }) {
  const allow = () => { setRead(area, 'ask'); toast('開放了，每段對話會先問你', { icon: 'shield-check', action: { label: '收回', run: () => setRead(area, 'off') } }); };
  return html`<div class=${cx('ch-shut', row && 'is-row')}><${Icon} n="shield-check" /><span><b>${area.name}沒有開放給芝芝</b><small>要你同意才會讀，隨時可以收回</small></span><${Btn} size="s" onClick=${allow}>允許</${Btn}></div>`;
}
