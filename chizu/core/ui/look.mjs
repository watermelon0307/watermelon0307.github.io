// 外觀：風格、主題、密度、圓角、文字大小。點一下整個介面就換，不用按儲存。設定的「個人化」、外觀面板、首頁小工具、主題工坊共用這裡。
import { html, useState } from '../lib.mjs';
import { cx } from './hooks.mjs';
import { Icon, Btn, List } from './base.mjs';
import { Seg, Toggle, Slider, Select, Field } from './form.mjs';
import { sheet, toast } from './overlay.mjs';
import { settings } from '../settings.mjs';
import { allThemes, themeOf, themeNow, pickTheme, pickMode, modeNow, pickStyle, styleOf, STYLES, MAIN, look, setLook, resetLook, roundNow, isDark, kVars, LOOK } from '../theme.mjs';
import { FONTS, userFonts } from '../fonts.mjs';
import { go } from '../router.mjs';
import { Face, mascotOn } from './face.mjs';

const modeOf = (t, mode) => (t?.only || mode || (isDark.value ? 'dark' : 'light')), varsOf = (t, m) => ({ ...kVars(t), ...(t?.vars?.light || t?.vars?.dark ? t.vars[m] : t?.vars) });
// 縮圖用那一套主題自己的變數畫，所以跟換過去的樣子一定一致
export const Mini = ({ id, t = themeOf(id), mode, class: c }) => { const m = modeOf(t, mode); return html`<span class=${cx('cz-mini', c)} data-theme=${id} data-mode=${m} style=${varsOf(t, m)} aria-hidden="true"><span class="a"><i class="on" /><i /><i /></span><span class="b"><i class="h" /><span class="c"><i /><i /></span><i class="p" /></span></span>`; };
export { allThemes };

// ── 介面風格 ──
const thumb = { cream: html`<i class="n" /><span><i class="t" /><i class="c w" /><i class="c" /><i class="c" /></span>`, zen: html`<i class="n" /><span><i class="t" /><i class="r" /><i class="r" /><i class="r" /></span>`, journal: html`<i class="n" /><span><i class="t" /><i class="c w k" /><i class="c k b" /><i class="c" /></span>`, desk: html`<i class="n" /><span><i class="c h" /><i class="c h" /><i class="c h" /><i class="c h" /></span><i class="s"><u /><u /></i>` };
export const StyleThumb = ({ s }) => { const t = themeOf(s.set.id), m = modeOf(t); return html`<span class=${`lk-th is-${s.id}`} data-theme=${t.id} data-mode=${m} aria-hidden="true">${thumb[s.id]}</span>`; };
export async function useStyle(id) { if (look('style') === id) return; const back = await pickStyle(id); toast(`已換成「${styleOf(id).name}」`, { icon: 'palette', action: { label: '復原', run: back } }); }
export const StylePick = () => html`<div class="lk-styles" role="radiogroup" aria-label="介面風格">${STYLES.map((s) => html`<button type="button" key=${s.id} role="radio" aria-checked=${look('style') === s.id} class=${look('style') === s.id ? 'is-on' : ''} onClick=${() => useStyle(s.id)}><${StyleThumb} s=${s} /><b>${s.name}</b><small>${s.desc}</small></button>`)}</div>`;

// ── 主題 ──
export function ThemeGrid({ value = themeNow.value, onPick = pickTheme, list = allThemes(), desc, mode }) {
  return html`<div class=${cx('cz-themes', desc && 'is-desc')} role="radiogroup" aria-label="主題">${list.map((t) => html`<button type="button" key=${t.id} role="radio" aria-checked=${value === t.id} class=${value === t.id ? 'is-on' : ''} title=${t.desc} onClick=${() => onPick(t.id)}><${Mini} id=${t.id} t=${t} mode=${mode} /><b>${value === t.id && html`<${Icon} n="check" />`}${t.name}</b>${desc && t.desc && html`<small>${t.desc}</small>`}</button>`)}</div>`;
}
// 主要五套＋更多（正在用的如果在「更多」裡，就直接攤開）
export function ThemePick() {
  const l = allThemes(), at = themeNow.value, [all, setAll] = useState(l.findIndex((t) => t.id === at) >= MAIN);
  return html`<div class="lk-dots" role="radiogroup" aria-label="主題">${(all ? l : l.slice(0, MAIN)).map((t) => { const m = modeOf(t); return html`<button type="button" key=${t.id} role="radio" aria-checked=${at === t.id} class=${at === t.id ? 'is-on' : ''} title=${t.desc} onClick=${() => pickTheme(t.id)}><i data-theme=${t.id} data-mode=${m} style=${varsOf(t, m)}><u /></i><b>${t.name}</b></button>`; })}</div>
    ${l.length > MAIN && html`<${Btn} kind="plain" size="s" class="lk-more" iconEnd=${all ? 'caret-up' : 'caret-down'} aria-expanded=${all} onClick=${() => setAll(!all)}>${all ? '收起' : `更多主題 ${l.length - MAIN}`}</${Btn}>`}`;
}
export const ModeSeg = ({ block = true }) => html`<${Seg} block=${block} label="日夜" value=${modeNow()} onChange=${(v) => { const was = isDark.peek(); pickMode(v); if (v === 'dark' && !was) toast('夜間模式', { scene: 'night' }); }} options=${[{ v: 'auto', label: '跟著系統', icon: 'sun-moon' }, { v: 'light', label: '白天', icon: 'sun' }, { v: 'dark', label: '夜晚', icon: 'moon' }]} />`;

// ── 調整 ──
export const DENSITY = [{ v: 'compact', label: '緊湊' }, { v: 'cozy', label: '舒適' }, { v: 'loose', label: '寬鬆' }];
const BODY = 15;                                                                    // 內文 15px＝100%
export const DensitySeg = () => html`<${Seg} size="s" label="資訊密度" value=${look('density')} onChange=${(density) => setLook({ density })} options=${DENSITY} />`;
export const RoundSlider = () => html`<${Slider} label="卡片圓角" min=${0} max=${24} step=${1} value=${roundNow()} onChange=${(v) => settings.set('theme.r', v)} format=${(v) => v + 'px'} />`;
export const TextSlider = () => html`<${Slider} label="文字大小" min=${13} max=${20} step=${1} value=${Math.round(look('scale') * BODY)} onChange=${(v) => settings.set('theme.scale', v === BODY ? undefined : Math.round((v / BODY) * 1000) / 1000)} format=${(v) => v + 'px'} />`;
export function LookForm() {
  const fonts = [...FONTS, ...userFonts.value];
  return html`<${List} class="lk-form">
    <${Field} label="資訊密度" row><${DensitySeg} /></${Field}>
    <${Field} label="卡片圓角" row><${RoundSlider} /></${Field}>
    <${Field} label="文字大小" row><${TextSlider} /></${Field}>
    <${Field} label="字體" row><${Select} size="s" label="字體" value=${look('font')} onChange=${(font) => setLook({ font })} options=${fonts.map((f) => ({ v: f.id, label: f.name, sub: f.desc }))} /></${Field}>
    <${Field} label="手寫標題" row><${Toggle} label="手寫標題" on=${look('head') === 'hand'} onChange=${(on) => setLook({ head: on ? 'hand' : 'ui' })} /></${Field}>
    <${Field} label="毛玻璃" row><${Toggle} label="毛玻璃" on=${look('glass')} onChange=${(glass) => setLook({ glass })} /></${Field}>
    <${Field} label="顯示芝芝吉祥物" row><${Toggle} label="顯示芝芝吉祥物" on=${mascotOn()} onChange=${(on) => settings.set('mascot.show', on ? undefined : false)} /></${Field}>
  </${List}>`;
}
export const EaseForm = () => html`<${List}>
  <${Field} label="動畫" row><${Toggle} label="動畫" on=${look('motion') !== 'off'} onChange=${(on) => setLook({ motion: on ? 'on' : 'off' })} /></${Field}>
  <${Field} label="高對比" row><${Toggle} label="高對比" on=${look('contrast')} onChange=${(contrast) => setLook({ contrast })} /></${Field}>
</${List}>`;

// ── 即時預覽：用真的元件畫一小塊「我的今日」，不能點，只給眼睛看 ──
export const Preview = () => html`<div class="lk-pv" aria-hidden="true" inert><div class="lk-pv-p">
  <span class="lk-pv-n"><i class="is-on" /><i /><i /><i /></span>
  <div class="lk-pv-m"><header><span><small>即時預覽</small><b>我的今日</b></span><${Face} size=${40} mood="happy" /></header>
    <div class="cz-card"><p><i class="ck" /><span>整理筆記</span></p><p><i class="ck is-on" /><span>回覆訊息</span></p></div>
    <div class="cz-card is-f"><span><b>今日專注</b><strong>25:00</strong></span><span class="cz-btn is-primary sz-s"><${Icon} n="play" /><span>開始</span></span></div></div></div></div>`;

const changed = () => Object.keys(LOOK).some((k) => { const v = settings.get(k); return v !== undefined && v !== LOOK[k]; });
export const ResetBtn = () => changed() && html`<${Btn} kind="plain" onClick=${async () => { const was = Object.fromEntries(Object.keys(LOOK).map((k) => [k, settings.peek(k)])); await resetLook(); toast('外觀已恢復預設', { action: { label: '復原', run: () => { for (const [k, v] of Object.entries(was)) settings.set(k, v); } } }); }}>恢復預設</${Btn}>`;
// 打開外觀切換。背後的畫面不變暗，換了什麼馬上看得到
export function openLook() {
  return sheet(({ close }) => html`<div class="cz-look"><${StylePick} /><${ModeSeg} /><div><${ThemePick} /></div><${LookForm} /><footer><${Btn} kind="plain" icon="palette" onClick=${() => { close(); go('#/settings/style'); }}>個人化</${Btn}><span class="sp" /><${ResetBtn} /></footer></div>`, { title: '外觀', side: true, cls: 'is-look', clear: true });
}
export const lookName = () => { const t = themeOf(themeNow.value); return `${t.name}・${{ auto: '跟著系統', light: '白天', dark: '夜晚' }[modeNow()]}`; };
