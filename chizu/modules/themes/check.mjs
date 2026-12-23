// 量一套主題讀不讀得清楚：直接問瀏覽器算出來的顏色，不另外複製一份公式，所以和畫面一定一致。
import { readTheme } from '../../core/theme.mjs';
import { contrast, hexOf, readable, toLch, fromLch, lum } from '../../core/color.mjs';

// 瀏覽器回的顏色有 rgb() 和 color(srgb …) 兩種寫法 → [r, g, b, a]（0–1）
export function parseCSS(s) { let m = /^rgba?\(([\d.]+),? ([\d.]+),? ([\d.]+)(?:[,/ ]+([\d.]+))?\)/.exec(s); if (m) return [m[1] / 255, m[2] / 255, m[3] / 255, m[4] === undefined ? 1 : +m[4]]; m = /^color\(srgb ([-\d.e]+) ([-\d.e]+) ([-\d.e]+)(?: \/ ([\d.]+))?\)/.exec(s); return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : [0, 0, 0, 0]; }
let box = null;
const solve = (value) => { if (!box) { box = document.createElement('i'); box.hidden = true; document.body.append(box); } box.style.color = ''; box.style.color = value; return parseCSS(getComputedStyle(box).color); };
const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]));
// 某個變數實際顯示的顏色（半透明的先疊在頁面底色上）
export function shown(t, mode, name, on = '--bg') { const v = readTheme(t, mode), bg = over(solve(v('--bg')), mode === 'dark' ? [0, 0, 0] : [1, 1, 1]); return hexOf(over(solve(v(name)), on === '--bg' ? bg : over(solve(v(on)), bg))); }
export const nowHex = (name) => hexOf(solve(`var(${name})`).slice(0, 3));

const TONES = ['cheese', 'caramel', 'taro', 'matcha', 'strawberry', 'sea', 'cocoa', 'red', 'gray'], CATS = ['study', 'work', 'life', 'create', 'fun', 'other'];
export const PAIRS = [
  ['內文', '--ink', ['--bg', '--surface', '--side', '--raised'], 7], ['次要文字', '--ink-2', ['--bg', '--surface', '--side'], 4.5], ['說明小字', '--ink-3', ['--bg', '--surface', '--side'], 4.5], ['主要按鈕', '--accent-ink', ['--accent'], 4.5], ['選到的項目', '--ink', ['--accent-soft'], 7], ['標記文字', '--cheese-ink', ['--surface', '--accent-soft'], 4.5], ['鍵盤焦點', '--focus', ['--bg', '--surface'], 3], ['提示訊息', '--pop-ink', ['--pop'], 7]
];
export const MORE = [...TONES.map((t) => ['色調 ' + t, `--${t}-ink`, [`--${t}-soft`, '--surface'], 4.5]), ...CATS.map((t) => ['分類 ' + t, `--cat-${t}-ink`, [`--cat-${t}`], 4.5]), ...['ok', 'warn', 'bad', 'info'].map((t) => ['狀態 ' + t, `--${t}`, ['--surface', `--${t}-soft`], 4.5]), ['芝芝紫', '--ai-ink', ['--ai-soft', '--surface'], 4.5]];
// → [{ name, mode, ratio, need, ok }]，每一項取最差的那個底
export function measure(t, mode, pairs = PAIRS) {
  const v = readTheme(t, mode), under = mode === 'dark' ? [0, 0, 0] : [1, 1, 1], bg = over(solve(v('--bg')), under);
  return pairs.map(([name, fg, bgs, need]) => { let ratio = Infinity, at = ''; for (const b of bgs) { const B = b === '--bg' ? bg : over(solve(v(b)), bg), F = over(solve(v(fg)), B), c = contrast(hexOf(F), hexOf(B)); if (c < ratio) { ratio = c; at = b; } } return { name, mode, ratio: Math.round(ratio * 100) / 100, need, ok: ratio >= need - 0.005, fg, bg: at }; });
}
export const score = (t) => ['light', 'dark'].flatMap((m) => measure(t, m));

// 自己配的顏色常常主色太深、字太淡。只調明暗，不換色相；調完再量一次，直到都過（最多二十輪，差越多推越大步）
export function mend(t) {
  let k = { ...t.k }, vars = structuredClone(t.vars || {}); const dark = lum(k.main) < 0.28;
  if (dark) vars = { ...vars, light: { ...vars.light, '--accent-ink': '#ffffff', '--accent-line': k.main }, dark: { ...vars.dark, '--accent-ink': '#ffffff', '--focus': readable(k.main, k.night, 4), '--accent-line': readable(k.main, k.night, 3.2), '--cheese-ink': readable(k.main, k.night, 6), '--accent-soft': fromLch([0.3, Math.min(0.07, toLch(k.main)[1]), toLch(k.main)[2]]) } };
  for (let i = 0; i < 20; i++) {
    const bad = score({ ...t, k, vars }).filter((x) => !x.ok); if (!bad.length) break; const has = (n, m) => bad.some((x) => x.name === n && (!m || x.mode === m)), down = (h, d) => { const [L, C, H] = toLch(h); return fromLch([Math.max(0.12, L - d), C, H]); }, up = (h, d) => { const [L, C, H] = toLch(h); return fromLch([Math.min(0.99, L + d), C, H]); };
    if (has('內文', 'light') || has('次要文字', 'light') || has('說明小字', 'light') || (has('主要按鈕') && !dark)) k.ink = down(k.ink, 0.05); if (has('內文', 'light') || has('次要文字', 'light') || has('說明小字', 'light')) { k.paper = up(k.paper, 0.03); k.cream = up(k.cream, 0.03); }
    if (has('標記文字', 'light') || has('鍵盤焦點', 'light')) k.rind = down(k.rind, 0.05); if (bad.some((x) => x.mode === 'dark' && x.name !== '主要按鈕')) k.night = down(k.night, 0.03); if (has('主要按鈕') && !dark) k.main = up(k.main, 0.05); if (has('標記文字', 'dark') || has('鍵盤焦點', 'dark')) k.main = up(k.main, 0.03);
  }
  return { ...t, k, vars: Object.keys(vars).length ? vars : undefined };
}
