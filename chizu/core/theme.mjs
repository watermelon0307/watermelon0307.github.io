// 外觀：主題、日夜、毛玻璃、圓角、疏密、字體、字級、背景圖、自訂 CSS。開機那一下由 shell/boot.js 先套，這裡負責之後的變化。
// 換外觀一律走 setLook({...})：整個畫面 240ms 淡過去，不用重新整理。
import { effect, signal, computed, html, render } from './lib.mjs';
import { settings } from './settings.mjs';
import { blobs } from './blobs.mjs';
import { ensureFont, fontOf } from './fonts.mjs';

const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null, framed = typeof window !== 'undefined' && window.parent !== window;
// 「自動」：在餘溫裡跟著餘溫的霧／夜，單獨打開時跟著系統（和 shell/boot.js 一致）
const night = () => { if (framed) try { return localStorage.getItem('warmth.ui.tone') === 'night'; } catch { /* 讀不到就看系統 */ } return !!mq?.matches; }, sys = signal(night()), tint = () => { sys.value = night(); };
mq?.addEventListener('change', tint); if (framed) addEventListener('storage', (e) => { if (!e.key || e.key === 'warmth.ui.tone') tint(); });
export const isDark = signal(false);
// 內建十二套（顏色在 css/themes.css）
export const BUILTIN = [['origin', '原味', '起司黃配奶油白'], ['berry', '草莓', '柔柔的粉'], ['matcha', '抹茶', '植物與紙'], ['taro', '芋泥', '安靜的紫'], ['sea', '海鹽', '清透的藍'], ['sugar', '黑糖', '深一點的焦香'], ['caramel', '焦糖', '暖暖的橘'], ['mint', '薄荷', '涼涼的綠'], ['star', '星空', '夜裡有星星'], ['glass', '液態玻璃', '漸層底、半透明'], ['plain', '瑞士極簡', '黑白、方正'], ['cyber', '賽博芝芝', '霓虹黃與青色細線']].map(([id, name, desc]) => ({ id, name, desc }));
// 其他主題：外掛或使用者自己做的。k＝六個主色（其餘照公式推算）；vars＝直接給變數，可分 light／dark
//   { id, name, desc, k:{ paper, cream, main, rind, ink, night }, vars:{ light:{'--r-l':'20px'}, dark:{} }, from? }
export const themes = signal(new Map());
export function defineTheme(t) { const m = new Map(themes.peek()); m.set(t.id, t); themes.value = m; return t; }
export function dropTheme(id) { const m = new Map(themes.peek()); m.delete(id); themes.value = m; if (settings.peek('theme.id') === id) settings.set('theme.id', undefined); }
export const themeOf = (id) => BUILTIN.find((t) => t.id === id) || themes.value.get(id) || BUILTIN[0];
export const allThemes = () => [...BUILTIN, ...themes.value.values()];
const known = (id) => BUILTIN.some((b) => b.id === id) || themes.value.has(id);
export const kVars = (t) => (t?.k ? Object.fromEntries(Object.entries(t.k).map(([k, v]) => ['--k-' + k, v])) : {});

// 外觀的所有選項與預設值；LOOK 也是「恢復預設」的清單
export const LOOK = { 
  'theme.id': 'origin', 'theme.night': null, 'theme.mode': 'auto',                   // night：夜晚改用另一套；null＝和白天同一套
  'theme.glass': true, 'theme.blur': 20, 'theme.round': 'normal', 'theme.dense': false, 'theme.font': 'noto', 'theme.scale': 1,
  'theme.icons': 'line', 'theme.sw': 1.75, 'theme.motion': 'on', 'theme.turn': 'slide', 'theme.cursor': 'system',
  'theme.paper': 'none', 'theme.live': 'none', 'theme.wall': null, 'theme.wall.dim': 0.5, 'theme.alpha': 1,   // 底紋、會動的背景、照片、照片上蓋多少底色、卡片不透明度
  'theme.vars': undefined, 'theme.css': '', 'theme.css.on': true
};
export const look = (k) => settings.get('theme.' + k, LOOK['theme.' + k]);
const calm = () => settings.peek('theme.motion') === 'off' || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
// 回傳的 promise 在真的換好之後才完成：換完還要接著做事的（工具、匯入）要 await
export function fade(fn) { if (!document.startViewTransition || calm() || document.hidden) { fn(); return Promise.resolve(); } let ran = false; const once = () => { if (!ran) { ran = true; fn(); } }; try { const t = document.startViewTransition(once); t.ready.catch(() => {}); t.finished.catch(() => {}); return t.updateCallbackDone.catch(once); } catch { once(); return Promise.resolve(); } }
// 現在畫面上是哪一套（夜晚可能是另一套）；挑主題一律用 pickTheme，換的才是眼前這一套
export const themeNow = computed(() => { const n = isDark.value && look('night'); return n && known(n) ? n : known(look('id')) ? look('id') : 'origin'; });
export const pickTheme = (id) => setLook(isDark.peek() && look('night') ? { night: id } : { id });
// 做主題時的即時預覽：整個介面先換成草稿，不動到存著的設定。tryTheme(null) 就回到原本的
export const trying = signal(null);
export const tryTheme = (t, mode) => { trying.value = t ? { t, mode } : null; };
export const setLook = (o) => fade(() => { for (const [k, v] of Object.entries(o)) settings.set('theme.' + k, v === LOOK['theme.' + k] ? undefined : v); });
export const resetLook = () => fade(() => { for (const k of Object.keys(LOOK)) settings.set(k, undefined); });

const applied = new Set();
const inline = (t, mode) => ({ ...kVars(t), ...(t?.vars?.light || t?.vars?.dark ? t.vars[mode] : t?.vars) });
// 某一套主題在日／夜的變數原值（不受使用者的開關影響）：量對比、調透明度時用
let probe = null;
export function readTheme(t, mode) { if (!probe) { probe = document.createElement('i'); probe.hidden = true; document.body.append(probe); } probe.dataset.theme = t.id; probe.dataset.mode = mode; probe.style.cssText = ''; for (const [k, v] of Object.entries(inline(t, mode))) probe.style.setProperty(k, v); const cs = getComputedStyle(probe); return (k) => cs.getPropertyValue(k).trim(); }

export function startTheme() {
  const d = document.documentElement, style = document.head.appendChild(document.createElement('style')); style.id = 'cz-custom'; let last = 0, live = null, curs = 0;
  const safe = new URLSearchParams(location.search).has('safe');                    // 自訂 CSS 把畫面弄壞時，網址加 ?safe 就能進來改
  const flag = (k, v) => { if (v) d.dataset[k] = v; else delete d.dataset[k]; }, off = (k) => look(k) !== LOOK['theme.' + k] && look(k);
  effect(() => { const mode = trying.value?.mode || look('mode'); isDark.value = mode === 'dark' || (mode === 'auto' && sys.value); });
  effect(() => {
    const dark = isDark.value, mode = dark ? 'dark' : 'light', draft = trying.value?.t, id = draft ? (draft.k ? 'draft' : draft.id) : themeNow.value, t = draft || themes.value.get(id), moving = look('live') !== 'none';
    d.dataset.theme = id; d.dataset.mode = mode;
    flag('motion', look('motion') === 'off' && 'off'); flag('glass', !look('glass') && 'off'); flag('round', off('round')); flag('dense', look('dense') && 'on'); flag('icons', off('icons')); flag('turn', off('turn')); flag('paper', off('paper')); flag('live', off('live'));
    const F = fontOf(look('font')); ensureFont(F.id); flag('font', F.one && 'one');
    const vars = { ...(F.stack ? { '--f-ui': F.stack } : null), ...inline(t, mode) }, seen = look('wall') || moving || look('paper') !== 'none';
    if (look('sw') !== 1.75) vars['--sw'] = look('sw'); if (look('glass') && look('blur') !== 20) vars['--blur'] = `blur(${look('blur')}px) saturate(1.5)`; if (look('scale') !== 1) vars['--scale'] = look('scale');
    if (seen && look('alpha') < 1) { const v = readTheme(t || themeOf(id), mode); for (const k of ['--surface', '--surface-2', '--side']) vars[k] = `color-mix(in srgb, ${v(k)} ${Math.round(look('alpha') * 100)}%, transparent)`; }
    Object.assign(vars, look('vars'));
    for (const k of applied) if (!(k in vars)) d.style.removeProperty(k); applied.clear();
    for (const [k, v] of Object.entries(vars)) if (/^--[\w-]+$/.test(k) && typeof v !== 'object') { d.style.setProperty(k, v); applied.add(k); }
    style.textContent = look('css.on') && !safe ? look('css') : '';
    const wall = look('wall'), me = ++last; if (!wall) d.style.removeProperty('--wall'); else { d.style.setProperty('--wall-dim', look('wall.dim')); blobs.url(wall).then((u) => { if (me === last && u) d.style.setProperty('--wall', `url("${u}")`); }); } d.toggleAttribute('data-wall', !!wall);
    requestAnimationFrame(() => { const c = getComputedStyle(d).getPropertyValue('--bg').trim(), hex = /^#/.test(c) ? c : getComputedStyle(document.body).backgroundColor; document.querySelectorAll('meta[name=theme-color]').forEach((m) => { m.content = hex || (dark ? '#0f0e0d' : '#fcf7ea'); }); });
  });
  // 會動的背景：選了才載入，畫在所有內容後面
  effect(() => { const kind = look('live'); if (kind === 'none') { live?.remove(); live = null; return; } import('./live.mjs').then(({ Live }) => { if (look('live') !== kind) return; if (!live) { live = document.createElement('div'); live.className = 'cz-live'; live.setAttribute('aria-hidden', 'true'); document.body.prepend(live); } render(html`<${Live} kind=${kind} />`, live); }); });
  // 自己的游標：顏色跟著主題
  effect(() => { const kind = look('cursor'), key = themeNow.value + isDark.value, me = ++curs; if (kind === 'system') { delete d.dataset.cursor; return; } import('./cursor.mjs').then(({ drawCursor }) => requestAnimationFrame(() => { if (me !== curs) return; const c = drawCursor(kind); d.style.setProperty('--cur', c.arrow); d.style.setProperty('--cur-link', c.link); d.dataset.cursor = kind; })); void key; });
}
