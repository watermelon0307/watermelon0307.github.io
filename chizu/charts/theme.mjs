// 圖表怎麼跟著主題走：讀出目前的底色、字色、主題色與字體，決定淺色或深色色盤、從哪一格開始、梯度長什麼樣。
// 主題只換 CSS 變數，圖表不需要知道主題叫什麼名字；同一頁有好幾種主題（主題預覽）也各自正確。
import { useState, useLayoutEffect, useEffect, useRef } from '../core/lib.mjs';
import { PALETTE, SLOTS, MUTE, parseColor, toHex, toLab, over, mix, isDark, startSlot, heatRamp, orderedRamp, readable, inkOn } from './color.mjs';
import { textWidth, forgetWidths } from './measure.mjs';

let pixel;
// oklch()、color() 這類新寫法：畫一個點再讀回來，瀏覽器會幫忙換算
function convert(css) {
  pixel ||= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!pixel) return null;
  pixel.clearRect(0, 0, 1, 1);
  pixel.fillStyle = '#000';
  pixel.fillStyle = css;
  pixel.fillRect(0, 0, 1, 1);
  const d = pixel.getImageData(0, 0, 1, 1).data;
  return [d[0] / 255, d[1] / 255, d[2] / 255, d[3] / 255];
}

function prober(root) {
  const el = document.createElement('i');
  el.className = 'cht-probe';
  root.appendChild(el);
  return {
    color(css, fallback) {
      el.style.color = '';
      el.style.color = css;
      const v = getComputedStyle(el).color;
      return parseColor(v) || convert(v) || parseColor(fallback);
    },
    font(css) { el.style.fontFamily = css; return getComputedStyle(el).fontFamily; },
    text(name) { return getComputedStyle(el).getPropertyValue(name).trim(); },
    done() { el.remove(); }
  };
}

const memo = new Map(), WATCHED = ['--bg', '--surface', '--cht-surface', '--cht-soft', '--cht-ink', '--cht-line-2', '--accent', '--accent-2', '--cht-font', '--cht-font-num', '--chart-1', '--chart-2', '--chart-3', '--chart-4', '--chart-5', '--chart-6', '--chart-7', '--chart-8'];

/** 使用者把整站的字調大時，圖上的字也要跟著大（全站字級掛在根元素上） */
export const rootScale = () => { const px = typeof document === 'undefined' ? 16 : parseFloat(getComputedStyle(document.documentElement).fontSize); return Math.max(0.8, Math.min(1.8, px / 16 || 1)); };

export function readTheme(root, forced) {
  // 變數的字串都沒變就直接用上次算好的：一頁幾十張小圖也不用逐一換算顏色
  const cs = getComputedStyle(root), raw = [forced, rootScale(), cs.color, cs.colorScheme, ...WATCHED.map((n) => cs.getPropertyValue(n))].join('|');
  if (!memo.has(raw)) { if (memo.size > 60) memo.clear(); memo.set(raw, measureTheme(root, forced)); }
  return memo.get(raw);
}

function measureTheme(root, forced) {
  const p = prober(root), css = {
    // 樣式檔還沒到的時候 --cht-* 不存在，直接退回設計變數，不要讀成別的顏色
    bg: p.color('var(--bg, var(--cht-surface, #ffffff))', '#ffffff'), surface: p.color('var(--cht-surface, var(--surface, #ffffff))', '#ffffff'),
    soft: p.color('var(--cht-soft, var(--surface-2, #f8f3e9))', '#f8f3e9'),
    ink: p.color('var(--cht-ink, var(--ink, #443b32))', '#443b32'), line: p.color('var(--cht-line-2, var(--line-2, #f0ece6))', '#f0ece6'),
    accent: p.color('var(--accent, #ffd66b)', '#ffd66b'), accent2: p.color('var(--accent-2, #e9af63)', '#e9af63'),
    ui: p.font('var(--cht-font, var(--f-ui, system-ui))'), num: p.font('var(--cht-font-num, var(--f-num, system-ui))')
  };
  // 設計系統想自己指定色盤就設 --chart-1 到 --chart-8；沒設就用驗證過的那組
  const own = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => p.text('--chart-' + i)).map((v, i) => (v ? toHex(p.color(`var(--chart-${i + 1})`, '#888888')) : ''));
  p.done();
  const surface = css.surface[3] < 1 ? over(css.surface, css.bg) : css.surface, tone = forced || (isDark(surface) ? 'dark' : 'light');
  return build([tone, rootScale(), toHex(surface), toHex(css.soft), css.soft[3], toHex(css.ink), toHex(css.accent), toHex(css.accent2), css.ui, css.num, own.join()].join('|'), tone, surface, css, own);
}

// 空著的底（一天裡沒有事的時段、沒紀錄的日子）：用主題的淺底色；主題的淺底和卡片幾乎一樣時（液態玻璃的白天、瑞士極簡）改用一點點墨色，才看得出那裡有格子
function emptyTone(surface, css) {
  const soft = over(css.soft, surface, css.soft[3] * 0.75);
  return Math.abs(toLab(soft)[0] - toLab(surface)[0]) >= 0.024 ? soft : mix(surface, css.ink, 0.042);
}

function build(key, tone, surface, css, own) {
  const start = own[0] ? 0 : startSlot(css.accent), colors = PALETTE[tone].map((_, i) => own[i] || PALETTE[tone][(i + start) % 8]);
  const heat = heatRamp(colors[0], tone), track = emptyTone(surface, css), vars = { '--cht-mute': MUTE[tone], '--cht-solid': toHex(surface), '--cht-track': toHex(track), '--cht-none': toHex(over(track, surface, 0.74)) };
  colors.forEach((c, i) => { vars['--cht-' + (i + 1)] = c; });
  heat.forEach((c, i) => { vars['--cht-h' + (i + 1)] = c; });
  return {
    key, tone, surface: toHex(surface), ink: toHex(css.ink), accent: toHex(css.accent), accent2: toHex(css.accent2), empty: toHex(over(css.line, surface)), colors, heat, mute: MUTE[tone], vars, own: !!own[0], start,
    ordered: (n) => orderedRamp(colors[0], tone, n),
    ramp: (color, n) => heatRamp(color, tone, n),
    // 同一句話有的地方用等寬數字、有的不用；排版一律照比較寬的那種，字才不會貼出去
    width: (text, px = 13, weight = 400) => (/\d/.test(text) ? Math.max(textWidth(text, px, css.ui, weight, true), textWidth(text, px, css.ui, weight)) : textWidth(text, px, css.ui, weight)),
    // 圖中間和數字磚的大數字是另一套字體
    hero: (text, px) => textWidth(text, px, css.num, 600, true)
  };
}

// 具名顏色對到色盤的那一格（粉彩原色畫細線看不清楚），其餘照使用者給的
export function paint(theme, color, root) {
  if (!color) return theme.colors[0];
  const slot = SLOTS.indexOf(String(color).replace(/^var\(--([a-z]+)\)$/, '$1'));
  if (slot >= 0) return PALETTE[theme.tone][slot];
  return toHex(resolve(color, root) || parseColor(theme.colors[0]));
}
export const lineColor = (theme, color, root) => readable(parseColor(paint(theme, color, root)), parseColor(theme.surface));

export function resolve(color, root) {
  const direct = parseColor(color);
  if (direct || typeof document === 'undefined') return direct;
  // 沒有定義的變數會繼承到文字的黑色，看起來像刻意畫成黑的：當成沒指定
  const el = root || document.body, name = /^var\(\s*(--[\w-]+)\s*\)$/.exec(color)?.[1];
  if (name && !getComputedStyle(el).getPropertyValue(name).trim()) return null;
  const p = prober(el), v = p.color(color, '#888888');
  p.done();
  return v;
}
export const inkFor = (hex) => inkOn(parseColor(hex));

/* ---- 主題換了要通知誰 ---- */

const listeners = new Set();
let observer, queued = false;
function announce() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; listeners.forEach((f) => f()); });
}
// 顏色有轉場的主題：換的當下讀到的是舊值，等轉場結束再讀一次
const changed = () => { announce(); setTimeout(announce, 340); };

function watch(root, fn) {
  if (!observer) {
    observer = new MutationObserver(changed);
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', changed);
    document.fonts?.addEventListener?.('loadingdone', () => { forgetWidths(); listeners.forEach((f) => f(true)); });
  }
  for (let n = root.parentElement; n; n = n.parentElement) observer.observe(n, { attributes: true });
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** 讀主題並在變動時重畫。回傳 null 代表還沒掛到畫面上。 */
export function useTheme(ref, forced) {
  const [state, set] = useState(null), last = useRef('');
  useLayoutEffect(() => {
    const read = (fonts) => {
      if (!ref.current?.isConnected) return;
      const t = readTheme(ref.current, forced);
      if (t.key === last.current && fonts !== true) return;
      last.current = t.key;
      set({ ...t });
    };
    read();
    return watch(ref.current, read);
  }, [forced]);
  return state;
}

/** 元素寬度（整數）；藏起來的時候寬度是 0，沿用上一次的，不要把圖壓扁。 */
export function useWidth(ref) {
  const [w, set] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current, read = () => { const v = Math.floor(el.clientWidth); if (v > 0) set(v); };
    read();
    if (typeof ResizeObserver === 'undefined') { addEventListener('resize', read); return () => removeEventListener('resize', read); }
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return w;
}

// 樣式檔還沒到之前先不要露臉，不然會閃過一張沒有樣式、圖示超大的畫面；--cht-show 由 charts.css 給
export const VEIL = 'var(--cht-show, 0)';

// 樣式檔沒掛就自己掛上：別的模組只要 import 就能用
export function useStyles() {
  useEffect(() => {
    if (document.querySelector('link[data-chizu-charts], link[href*="charts/charts.css"]')) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('./charts.css', import.meta.url).href;
    link.dataset.chizuCharts = '';
    link.onload = changed;
    // 真的載不到（離線又沒快取）時，沒有樣式也比整張不見好
    link.onerror = () => document.documentElement.style.setProperty('--cht-show', '1');
    document.head.appendChild(link);
  }, []);
}
