// 情境在外殼上的三個小東西：可以關掉的一條提示（說明是誰切的）、進行中的小膠囊、側欄裡這個情境常用的頁。
import { html, useEffect } from '../../core/lib.mjs';
import { modules, isOn } from '../../core/registry.mjs';
import { go, route } from '../../core/router.mjs';
import { Icon, IconBtn, Btn, popover, loadCSS, isPhone, cx } from '../../core/ui.mjs';
import { isPinned } from '../../shell/nav.mjs';
import { strip, now, contextOf, end, untilText } from './context.mjs';
import { NOTIFY } from './presets.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const toolsOf = (c) => (c.tools || []).map((id) => modules.get(id)).filter((m) => m && isOn(m.id));
/** 大畫面放右下角，不蓋住標題；手機自己佔最上面一列，把內容往下推 */
export default function Corner() { return isPhone.value ? null : html`<${Strip} corner />`; }
function Strip({ corner }) {
  const s = strip.value; useEffect(() => { if (!s?.brief) return; const t = setTimeout(() => { if (strip.peek() === s) strip.value = null; }, s.brief === true ? 7000 : s.brief); return () => clearTimeout(t); }, [s]);
  if (!s) return null; const shut = () => { strip.value = null; };
  return html`<div class=${cx('sp-strip', corner && 'is-corner')} role="status"><${Icon} n=${s.icon} /><p><b>${s.title}</b><span>${s.text}</span></p>${s.action && html`<${Btn} size="s" onClick=${() => { shut(); s.action.run(); }}>${s.action.label}</${Btn}>`}<${IconBtn} n="x" size="s" label="關掉這一條" onClick=${shut} /></div>`;
}
/** 側欄：情境進行中，把還沒釘在側欄的常用頁也放進來，結束就收走 */
export function Side({ full }) {
  const n = now(), c = n && contextOf(n.id), list = c ? toolsOf(c).filter((m) => !isPinned(m.id)) : []; if (!list.length) return null;
  return html`<div class="sp-side">${full && html`<h3>${c.title}</h3>`}${list.map((m) => html`<a key=${m.id} href=${'#/' + m.id} class=${cx('sh-it', route.value.id === m.id && 'is-on')} title=${full ? undefined : m.name}><${Icon} n=${m.icon} /><span>${m.name}</span></a>`)}</div>`;
}
/** 進行中的情境：點一下看最常用的三頁，或結束 */
export function Status() {
  const n = now(), c = n && contextOf(n.id); if (strip.value && isPhone.value) return html`<${Strip} />`; if (!c) return null; const until = untilText(n);
  const open = (e) => popover(e.currentTarget, ({ close }) => html`<div class="sp-pop"><header><b>${c.title}</b><small>${[NOTIFY.find((x) => x.v === c.notify)?.label && `通知${NOTIFY.find((x) => x.v === c.notify).label}`, until].filter(Boolean).join('・')}</small>${n.why && html`<small>${n.why}</small>`}</header>${toolsOf(c).length > 0 && html`<div class="sp-tools">${toolsOf(c).map((m) => html`<button type="button" key=${m.id} onClick=${() => { close(); go('#/' + m.id); }}><${Icon} n=${m.icon} /><span>${m.name}</span></button>`)}</div>`}<footer><${Btn} size="s" kind="plain" onClick=${() => { close(); go('#/spaces/context/' + c.id); }}>調整</${Btn}><${Btn} size="s" onClick=${() => { close(); end(); }}>結束</${Btn}></footer></div>`, { width: 280 });
  return html`<button type="button" class="sp-chip" onClick=${open} aria-label=${`情境：${c.title}，點一下打開`}><${Icon} n=${c.icon} /><span>${c.title}</span>${until && html`<small>${until}</small>`}</button>`;
}
