// 外觀切換：點一下整個介面就換。側欄、今日、指令列、設定、芝芝（工具 change_look）都叫得出這一塊。
import { html } from '../lib.mjs';
import { cx, isPhone } from './hooks.mjs';
import { Icon, Btn } from './base.mjs';
import { Seg, Toggle, Slider, Select, Field } from './form.mjs';
import { sheet } from './overlay.mjs';
import { settings } from '../settings.mjs';
import { allThemes, themeOf, themeNow, pickTheme, look, setLook, resetLook, isDark, kVars, LOOK } from '../theme.mjs';
import { FONTS, userFonts } from '../fonts.mjs';
import { setLang } from '../lang.mjs';
import { go } from '../router.mjs';

// 縮圖用那一套主題自己的變數畫，所以跟換過去的樣子一定一致
export const Mini = ({ id, t, mode, class: c }) => html`<span class=${cx('cz-mini', c)} data-theme=${id} data-mode=${mode || (isDark.value ? 'dark' : 'light')} style=${{ ...kVars(t), ...(t?.vars?.light || t?.vars?.dark ? t.vars[mode || (isDark.value ? 'dark' : 'light')] : t?.vars) }} aria-hidden="true"><span class="a"><i class="on" /><i /><i /></span><span class="b"><i class="h" /><span class="c"><i /><i /></span><i class="p" /></span></span>`;
export { allThemes };
export function ThemeGrid({ value = themeNow.value, onPick = pickTheme, list = allThemes(), desc, mode }) {
  return html`<div class=${cx('cz-themes', desc && 'is-desc')} role="radiogroup" aria-label="主題">${list.map((t) => html`<button type="button" key=${t.id} role="radio" aria-checked=${value === t.id} class=${value === t.id ? 'is-on' : ''} title=${t.desc} onClick=${() => onPick(t.id)}><${Mini} id=${t.id} t=${t} mode=${mode} /><b>${value === t.id && html`<${Icon} n="check" />`}${t.name}</b>${desc && t.desc && html`<small>${t.desc}</small>`}</button>`)}</div>`;
}
export const ModeSeg = ({ block = true }) => html`<${Seg} block=${block} label="日夜" value=${look('mode')} onChange=${(mode) => setLook({ mode })} options=${[{ v: 'auto', label: '跟著系統', icon: 'sun-moon' }, { v: 'light', label: '白天', icon: 'sun' }, { v: 'dark', label: '夜晚', icon: 'moon' }]} />`;
export function LookForm() {
  const fonts = [...FONTS, ...userFonts.value];
  return html`<div class="cz-looks">
    <${Field} label="毛玻璃" row><${Toggle} label="毛玻璃" on=${look('glass')} onChange=${(glass) => setLook({ glass })} /></${Field}>
    <${Field} label="圓角" row><${Seg} size="s" label="圓角" value=${look('round')} onChange=${(round) => setLook({ round })} options=${[{ v: 'sharp', label: '方' }, { v: 'normal', label: '標準' }, { v: 'soft', label: '圓' }]} /></${Field}>
    <${Field} label="疏密" row><${Seg} size="s" label="疏密" value=${look('dense') ? 'on' : 'off'} onChange=${(v) => setLook({ dense: v === 'on' })} options=${[{ v: 'off', label: '寬鬆' }, { v: 'on', label: '緊湊' }]} /></${Field}>
    <${Field} label="字體" row><${Select} size="s" label="字體" value=${look('font')} onChange=${(font) => setLook({ font })} options=${fonts.map((f) => ({ v: f.id, label: f.name, sub: f.desc }))} /></${Field}>
    <${Field} label="文字" row><${Seg} size="s" label="文字" value=${settings.get('lang', 'auto')} onChange=${setLang} options=${[{ v: 'auto', label: '自動' }, { v: 'hant', label: '繁體' }, { v: 'hans', label: html`<span data-no-hans>简体</span>` }]} /></${Field}>
    <${Field} label="字的大小" row><${Slider} label="字的大小" min=${0.85} max=${1.35} step=${0.05} value=${look('scale')} onChange=${(v) => settings.set('theme.scale', v === 1 ? undefined : v)} format=${(v) => Math.round(v * 100) + '%'} /></${Field}>
    <${Field} label="動畫" row><${Toggle} label="動畫" on=${look('motion') !== 'off'} onChange=${(on) => setLook({ motion: on ? 'on' : 'off' })} /></${Field}>
  </div>`;
}
const changed = () => Object.keys(LOOK).some((k) => { const v = settings.get(k); return v !== undefined && v !== LOOK[k]; });
// 打開外觀切換。背後的畫面不變暗，換了什麼馬上看得到
export function openLook() {
  return sheet(({ close }) => html`<div class="cz-look"><${ModeSeg} /><${ThemeGrid} /><${LookForm} /><footer><${Btn} kind="plain" icon="palette" onClick=${() => { close(); go('#/themes'); }}>主題工坊</${Btn}><span class="sp" />${changed() && html`<${Btn} kind="plain" onClick=${resetLook}>恢復預設</${Btn}>`}</footer></div>`, { title: '外觀', side: true, cls: 'is-look', clear: true });
}
export const lookName = () => { const t = themeOf(themeNow.value); return `${t.name}・${{ auto: '跟著系統', light: '白天', dark: '夜晚' }[look('mode')]}`; };
