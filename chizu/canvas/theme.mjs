// 顏色與字體：文件裡存的是顏色名（taro、cheese-soft…）或 #RRGGBB；DOM 用 CSS 變數，canvas 要換成當下主題算出來的實際顏色。
import { ensureFont } from '../core/fonts.mjs';

const HEX = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FUNC = /^(rgb|rgba|hsl|hsla)\([\d\s.,%/a-z-]+\)$/i;
const NAME = /^[a-z][a-z0-9-]*$/;

/** 存檔裡的顏色 → CSS 值。只收顏色名、色碼、var(--…)，其他一律用備用色：匯入的檔案不能夾帶 url() 去連外部網址 */
export function cssColor(value, fallback = null) {
  const v = typeof value === 'string' ? value.trim() : '';
  if (v === 'none' || v === 'transparent') return 'transparent';
  if (HEX.test(v) || FUNC.test(v)) return v;
  if (/^var\(--[a-z0-9-]+\)$/.test(v)) return v;
  if (NAME.test(v)) return `var(--${v})`;
  return fallback;
}
// 底色配哪個字色：七色、分類、狀態都有自己的 -ink；這些是中性的底，用一般的字色
const PLAIN = new Set(['surface', 'surface-2', 'raised', 'bg', 'side', 'canvas', 'field', 'glass', 'fill', 'fill-2', 'line', 'line-2', 'none', 'transparent']);
export function inkVar(fill) {
  const m = typeof fill === 'string' && NAME.test(fill) ? fill.replace(/-(soft|ink)$/, '') : '';
  if (!m || PLAIN.has(m)) return null;
  return m === 'accent' ? 'var(--accent-ink)' : m.startsWith('ink') ? 'var(--bg)' : `var(--${m}-ink)`;
}

export function parseRGB(str) {
  // color-mix() 算出來的顏色，新版瀏覽器會寫成 color(srgb 0.7 0.5 0.3)
  const f = /color\(srgb ([^)]+)\)/.exec(str || '');
  if (f) { const v = f[1].split(/[\s/]+/).filter(Boolean).map(parseFloat); return { r: v[0] * 255, g: v[1] * 255, b: v[2] * 255, a: Number.isFinite(v[3]) ? v[3] : 1 }; }
  const m = /rgba?\(([^)]+)\)/.exec(str || '');
  if (!m) return null;
  const v = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
  return { r: v[0], g: v[1], b: v[2], a: Number.isFinite(v[3]) ? v[3] : 1 };
}
const channel = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = (c) => 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
export const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

export class Theme {
  // root 裡放一個看不見的探針：變數裡就算寫 color-mix() 或又指到別的變數，瀏覽器都會算成 rgb() 給我們
  constructor(root) {
    this.probe = document.createElement('i');
    this.probe.className = 'cv-probe';
    this.probe.setAttribute('aria-hidden', 'true');
    root.append(this.probe);
    this.refresh();
  }
  refresh() { this.colors = new Map(); this.fonts = new Map(); }

  // 沒有顏色（透明）回 null
  color(value, fallback = 'var(--ink)') {
    const css = cssColor(value, fallback);
    if (!css || css === 'transparent') return null;
    let c = this.colors.get(css);
    if (c === undefined) {
      this.probe.style.color = '';
      this.probe.style.color = css;
      c = getComputedStyle(this.probe).color;
      this.colors.set(css, c);
    }
    return c;
  }
  // 半透明的顏色疊在畫布上實際看起來的樣子（玻璃主題的卡片和外框是半透明的）
  solid(color) {
    const top = parseRGB(color), under = top && top.a < 1 && parseRGB(this.color('var(--cv-paper)')), mix = (k) => Math.round(top[k] * top.a + under[k] * (1 - top.a));
    return under ? `rgb(${mix('r')}, ${mix('g')}, ${mix('b')})` : color;
  }
  font(name = '--f-ui') {
    let f = this.fonts.get(name);
    if (f === undefined) { this.probe.style.fontFamily = `var(${name})`; f = getComputedStyle(this.probe).fontFamily || 'sans-serif'; this.fonts.set(name, f); }
    return f;
  }
  // 尺寸、粗細這種數字的變數（'--r-m' → 12）；使用者可以在「外觀」裡改圓角
  number(name, fallback) {
    let v = this.fonts.get('number' + name);
    if (v === undefined) { v = parseFloat(getComputedStyle(this.probe).getPropertyValue(name)); this.fonts.set('number' + name, v); }
    return Number.isFinite(v) ? v : fallback;
  }
  // 陰影變數拆成一層一層：匯出時 canvas 和 SVG 要自己畫 → [{ color, x, y, blur, spread }]
  shadow(name = '--sh-1') {
    let v = this.fonts.get('shadow' + name);
    if (!v) {
      this.probe.style.boxShadow = `var(${name})`;
      v = getComputedStyle(this.probe).boxShadow.split(/,(?![^(]*\))/).map((part) => { const color = /(rgba?|color)\([^)]*\)/.exec(part)?.[0], [x, y, blur, spread] = part.replace(color, '').trim().split(/\s+/).map(parseFloat); return { color, x: x || 0, y: y || 0, blur: blur || 0, spread: spread || 0 }; }).filter((l) => l.color);
      this.fonts.set('shadow' + name, v);
    }
    return v;
  }
  // 自訂色碼的底：從主要文字色和頁面底色裡挑對比大的那個
  readable(fill) {
    const named = inkVar(fill);
    if (named) return this.color(named);
    const bg = parseRGB(this.color(fill, 'var(--surface)')), ink = this.color('var(--ink)'), paper = this.color('var(--bg)'), a = parseRGB(ink), b = parseRGB(paper);
    return !bg || bg.a < 0.4 || !a || !b || contrast(bg, a) >= contrast(bg, b) ? ink : paper;
  }
}

export const FONTS = { ui: '--f-ui', title: '--f-title', hand: '--f-hand', num: '--f-num', mono: '--f-mono', serif: '--f-serif' };
export const fontVar = (name, fallback = 'ui') => FONTS[name] || FONTS[fallback];
// 手寫字體平常不下載，畫布上真的用到才去拿；字到齊時瀏覽器會通知，畫布自己重量一次
export const needFont = (name) => (name === 'hand' ? ensureFont('hand') : null);

// 主題切換（日夜、換主題）會改根元素的屬性或系統設定，兩邊都要聽
export function watchTheme(onChange) {
  const mo = new MutationObserver(onChange), mq = matchMedia('(prefers-color-scheme: dark)');
  mo.observe(document.documentElement, { attributes: true });
  if (document.body) mo.observe(document.body, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
  mq.addEventListener?.('change', onChange);
  return () => { mo.disconnect(); mq.removeEventListener?.('change', onChange); };
}
