// 會動的背景：全部用 CSS 的位移與透明度動畫，顯示卡自己處理，不佔用計算時間；分頁藏起來會自己停。樣式在 css/live.css。
import { html, useMemo } from './lib.mjs';
import { loadCSS } from './ui/hooks.mjs';
loadCSS(new URL('../css/live.css', import.meta.url).href);
export const LIVES = [['none', '不要', '安靜的底色'], ['flow', '流動漸層', '顏色慢慢暈開'], ['stars', '星點', '一閃一閃'], ['fall', '飄落', '花瓣、葉子或雪'], ['wave', '海浪', '在最下面輕輕起伏']];
const rnd = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; };        // 固定的亂數：每次看到的位置都一樣，不會重畫就跳動
const dots = (r, n) => Array.from({ length: n }, () => { const k = (0.6 + r() * 0.9).toFixed(1); return `radial-gradient(${k}px ${k}px at ${(r() * 100).toFixed(1)}% ${(r() * 100).toFixed(1)}%, var(--lv), transparent)`; }).join(',');
export function Live({ kind, small }) {
  const body = useMemo(() => {
    const r = rnd(kind.length * 97 + 11);
    if (kind === 'flow') return [1, 2, 3].map((i) => html`<i key=${i} class=${'b' + i} />`);
    if (kind === 'stars') return [0, 1, 2].map((i) => html`<i key=${i} style=${{ backgroundImage: dots(r, small ? 9 : 34), animationDelay: `${-i * 2.3}s`, animationDuration: `${5 + i * 2}s` }} />`);
    if (kind === 'fall') return Array.from({ length: small ? 7 : 20 }, (_, i) => { const t = 14 + r() * 16; return html`<i key=${i} style=${{ left: `${(r() * 104 - 2).toFixed(1)}%`, '--s': `${((small ? 4 : 8) + r() * (small ? 3 : 8)).toFixed(1)}px`, '--x': `${(r() * 160 - 60).toFixed(0)}px`, '--r': `${(180 + r() * 420).toFixed(0)}deg`, '--o': (0.35 + r() * 0.5).toFixed(2), animationDuration: `${t.toFixed(1)}s`, animationDelay: `${(-r() * t).toFixed(1)}s` }} />`; });
    if (kind === 'wave') return [1, 2, 3].map((i) => html`<i key=${i} class=${'w' + i} />`);
    return null;
  }, [kind, small]);
  return html`<div class=${`lv is-${kind}${small ? ' is-small' : ''}`}>${body}</div>`;
}
