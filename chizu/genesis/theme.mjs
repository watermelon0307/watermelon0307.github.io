// 應用自己的外觀：套用芝芝的主題，再加上這個應用的主色、圓角、字體。變數只設在應用的根元素上，不影響外面。
import { inkOn, mix, isHex } from '../core/color.mjs';

export const THEMES = [['auto', '跟芝芝一樣'], ['origin', '原味起司'], ['berry', '草莓優格'], ['matcha', '抹茶牛奶'], ['taro', '芋泥'], ['sea', '海鹽'], ['sugar', '黑糖'], ['caramel', '焦糖'], ['mint', '薄荷'], ['star', '星空'], ['glass', '毛玻璃'], ['plain', '瑞士極簡'], ['cyber', '賽博']];
const ROUND = { sharp: [2, 3, 4, 6, 8], soft: [12, 14, 18, 22, 26] }, FONTS = { round: 'var(--f-round)', serif: 'var(--f-serif)', hand: 'var(--f-hand)', mono: 'var(--f-mono)' };
// 字的大小：只放大縮小文字，版面照舊
const SIZE = { s: 0.92, l: 1.12, xl: 1.25 }, TYPE = { h: 1.75, t: 1.0625, b: 0.9375, s: 0.8125, x: 0.75 };
export const FONT_NAMES = [['', '一般'], ['round', '圓體'], ['serif', '明體'], ['hand', '手寫'], ['mono', '等寬']];
/** 主題 → 根元素的屬性。dark 是外面現在是不是夜晚；force 是預覽指定的日夜 */
export function themeAttrs(theme = {}, { outer = 'origin', dark = false, force = null } = {}) {
  const mode = force || (theme.mode && theme.mode !== 'auto' ? theme.mode : dark ? 'dark' : 'light'), id = theme.id && theme.id !== 'auto' ? theme.id : outer, style = {}, scoped = theme.id && theme.id !== 'auto' ? true : mode !== (dark ? 'dark' : 'light');
  if (isHex(theme.accent)) { const a = theme.accent; Object.assign(style, { '--accent': a, '--accent-ink': inkOn(a), '--accent-2': mix(a, mode === 'dark' ? '#ffffff' : '#2f2822', 0.25), '--accent-soft': `color-mix(in srgb, ${a} ${mode === 'dark' ? 24 : 26}%, var(--surface))`, '--accent-line': mix(a, mode === 'dark' ? '#ffffff' : '#2f2822', 0.18), '--focus': mix(a, mode === 'dark' ? '#ffffff' : '#2f2822', 0.3) }); }
  const r = ROUND[theme.round]; if (r) ['s', 'b', 'm', 'l', 'xl'].forEach((k, i) => { style[`--r-${k}`] = r[i] + 'px'; }); if (FONTS[theme.font]) Object.assign(style, { '--f-ui': FONTS[theme.font], '--f-title': FONTS[theme.font] });
  const k = SIZE[theme.size]; if (k) for (const [n, v] of Object.entries(TYPE)) style['--fs-' + n] = `${+(v * k).toFixed(4)}rem`;
  return { attrs: scoped ? { 'data-theme': id, 'data-mode': mode } : {}, style, mode };
}
const NAMED = { ink: ['var(--ink)', 'var(--ink)'], muted: ['var(--fill-2)', 'var(--ink-2)'], hint: ['var(--fill)', 'var(--ink-3)'], card: ['var(--surface)', 'var(--surface)'], soft: ['var(--fill)', 'var(--ink-2)'], accent: ['var(--accent)', 'var(--accent-2)'] };
const TONES = new Set(['cheese', 'caramel', 'taro', 'matcha', 'strawberry', 'sea', 'cocoa', 'red', 'gray']);
export const bgOf = (c) => (!c ? null : NAMED[c]?.[0] || (TONES.has(c) ? `var(--${c}-soft)` : isHex(c) ? c : null));
export const inkOf = (c) => (!c ? null : NAMED[c]?.[1] || (TONES.has(c) ? `var(--${c}-ink)` : isHex(c) ? c : null));

// ---------- 節點的樣式 ----------
const px = (v) => (typeof v === 'number' || /^\d+(\.\d+)?$/.test(v) ? v + 'px' : v), RADIUS = { none: 0, s: 'var(--r-s)', m: 'var(--r-m)', l: 'var(--r-l)', full: 'var(--r-full)' }, SHADOW = { true: 'var(--sh-1)', 1: 'var(--sh-1)', 2: 'var(--sh-2)', 3: 'var(--sh-3)', s: 'var(--sh-1)', m: 'var(--sh-2)', l: 'var(--sh-3)' };
/** 在容器裡佔多少位置 */
export function boxStyle(s = {}, dir = 'column') {
  const o = {}, w = s.w, frac = typeof w === 'string' && /^(\d)\/(\d)$/.exec(w); if (w === 'full') { o.width = '100%'; if (dir === 'row') o.flex = '1 1 100%'; } else if (w === 'auto') { o.width = 'auto'; o.flex = '0 0 auto'; if (dir === 'column') o.alignSelf = 'flex-start'; } else if (frac) { const part = `calc((100% + var(--g-gap, 12px)) * ${frac[1]} / ${frac[2]} - var(--g-gap, 12px))`; if (dir === 'row') { o.flex = `0 0 ${part}`; o.minWidth = 0; } else o.width = `${(frac[1] / frac[2]) * 100}%`; } else if (w) { o.width = px(w); o.maxWidth = '100%'; if (dir === 'row') o.flex = '0 0 auto'; }
  if (s.h) o.height = px(s.h); if (s.grow) o.flex = '1 1 0'; if (s.align) o.alignSelf = { start: 'flex-start', end: 'flex-end' }[s.align] || s.align; if (s.mt) o.marginTop = px(s.mt); if (s.mb) o.marginBottom = px(s.mb); if (s.sticky) { o.position = 'sticky'; o.top = 0; o.zIndex = 3; } return o;
}
/** 看起來的樣子 */
export function lookStyle(s = {}) {
  const o = {}; if (s.text) o.textAlign = s.text; if (s.pad !== undefined && s.pad !== '') o.padding = px(s.pad); const bg = bgOf(s.bg), ink = inkOf(s.color); if (bg) { o.background = bg; if (!ink) o.color = s.bg === 'accent' ? 'var(--accent-ink)' : isHex(s.bg) ? inkOn(s.bg) : TONES.has(s.bg) ? `var(--${s.bg}-ink)` : undefined; if (s.radius === undefined) o.borderRadius = 'var(--r-m)'; } if (ink) o.color = ink;
  if (s.radius !== undefined && s.radius !== '') o.borderRadius = RADIUS[s.radius] ?? px(s.radius); if (s.border) o.border = `1px solid ${s.border === true || s.border === 'true' ? 'var(--line)' : inkOf(s.border) || 'var(--line)'}`; if (s.shadow) o.boxShadow = SHADOW[s.shadow] || 'var(--sh-1)'; return o;
}
