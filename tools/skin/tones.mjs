// 系統配色的色調：只在這裡改，然後跑 `node tools/skin/tones.mjs`。
// 會寫進三個地方（值必須一樣，所以不要手改那三處）：
//   warmth-os.css          外殼自己的畫面   :root[data-wos-tone="…"]
//   os/bridge.js           每個 App 畫面    html.wk[data-wos-tone="…"]（TONE_CSS 字串）
//   design-system/desktop.css 進階配色（來自 theme-index.json，另同步兩處識別碼）
// 不用 filter（整個視窗套濾鏡在 iPhone 上捲動會卡）：色調只換變數。
// 紫藤、琥珀、海藍＝在「霧」上換底色與主色；櫻粉、薄荷＝完整的糖果主題（自己的底紋、字色、按鈕與內陰影）。
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { desktopCss } from './desktop.mjs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

// 在霧上只換幾個變數的淡色調
// 主要按鈕也跟著色調走：淺色果凍（btn）配同色系的深色字（btnInk，對比 ≥ 7 : 1）。霧自己的按鈕是霧藍，寫在 kit.css。
const tint = (bg0, bg1, wash, acc, rgb, btn, btnInk) => ({
  '--wk-bg0': bg0, '--wk-bg1': bg1,
  '--wk-bg': `radial-gradient(90% 46% at 82% 0%, rgba(${wash}, .4), transparent 72%), linear-gradient(180deg, ${bg1} 0%, ${bg0} 100%)`,
  '--wk-acc': acc, '--wk-acc-2': acc, '--wk-acc-fill': acc, '--wk-acc-soft': `rgba(${rgb}, .12)`,
  '--wk-surface-2': `rgba(${rgb}, .08)`, '--wk-well': `rgba(${rgb}, .1)`, '--wk-line': `rgba(${rgb}, .12)`, '--wk-line-2': `rgba(${rgb}, .2)`,
  '--wk-btn': btn, '--wk-btn-ink': btnInk, '--wk-acc-grad': `linear-gradient(${btn}, ${btn})`, '--wk-acc-ink': btnInk,
  '--wk-btn-shadow': `inset 0 -4px 8px rgba(${rgb}, .36), inset 0 1.5px 0 rgba(255, 255, 255, .78), 0 8px 16px -10px rgba(${rgb}, .5)`,
});

// 底紋：很淡、靜態的 SVG（有固定寬高，所以放進 background／background-image 都會自己平鋪）
const svg = (body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240' viewBox='0 0 240 240'>${body}</svg>`).replace(/%20/g, ' ').replace(/%3D/g, '=').replace(/%3A/g, ':').replace(/%2F/g, '/').replace(/%2C/g, ',')}")`;
const star = (x, y, r, rot, fill, op) => {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2 + (rot * Math.PI) / 180, rr = i % 2 ? r * 0.5 : r;
    d += (i ? 'L' : 'M') + (x + Math.cos(a) * rr).toFixed(1) + ' ' + (y + Math.sin(a) * rr).toFixed(1);
  }
  return `<path d='${d}Z' fill='${fill}' stroke='${fill}' stroke-width='${(r * 0.34).toFixed(1)}' stroke-linejoin='round' opacity='${op}'/>`;
};
const spark = (x, y, r, fill, op) => `<path d='M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z' fill='${fill}' opacity='${op}'/>`;
const dot = (x, y, r, fill, op) => `<circle cx='${x}' cy='${y}' r='${r}' fill='${fill}' opacity='${op}'/>`;

const STARS = svg(
  star(34, 42, 7, 12, '#FFB7CF', 0.5) + star(150, 26, 4.5, -18, '#FFC6D9', 0.55) + star(206, 96, 8, 24, '#FFB7CF', 0.38) +
  star(92, 132, 5, 8, '#FFC6D9', 0.5) + star(28, 190, 4, -10, '#FFB7CF', 0.45) + star(168, 198, 6.5, 16, '#FFC6D9', 0.42) +
  dot(112, 62, 2, '#FFB7CF', 0.45) + dot(224, 170, 1.8, '#FFB7CF', 0.4) + dot(70, 226, 2, '#FFC6D9', 0.45) + dot(186, 142, 1.5, '#FFB7CF', 0.4));
const SPARKS = svg(
  spark(40, 46, 8, '#A9E3CC', 0.5) + spark(160, 30, 5, '#B9EAD7', 0.55) + spark(206, 104, 9, '#A9E3CC', 0.36) +
  spark(94, 138, 5.5, '#B9EAD7', 0.5) + spark(30, 196, 4.5, '#A9E3CC', 0.45) + spark(170, 200, 7, '#B9EAD7', 0.42) +
  dot(114, 66, 2.2, '#A9E3CC', 0.5) + dot(222, 172, 1.8, '#A9E3CC', 0.42) + dot(72, 228, 2.2, '#B9EAD7', 0.5) + dot(134, 104, 1.6, '#A9E3CC', 0.42));

// 完整的糖果主題：自己的底、字、主色、按鈕、內陰影。主要按鈕是淺色果凍配深色字（btn＋btnInk，對比 ≥ 4.5:1）；不要在 --wk-btn 上寫死白字。
const candy = (o) => ({
  '--wk-bg0': o.bg0, '--wk-bg1': o.bg1, '--wk-bg2': '#FFFFFF',
  '--wk-bg': `${o.pattern}, radial-gradient(90% 46% at 82% 0%, rgba(${o.wash}, .5), transparent 72%), linear-gradient(180deg, ${o.bg1} 0%, ${o.bg0} 100%)`,
  '--wk-surface': 'rgba(255, 255, 255, .9)', '--wk-surface-2': `rgba(${o.fillRgb}, .1)`, '--wk-surface-solid': '#FFFFFF', '--wk-surface-solid-2': o.solid2,
  '--wk-line': `rgba(${o.accRgb}, .14)`, '--wk-line-2': `rgba(${o.accRgb}, .24)`,
  '--wk-edge': 'inset 0 0 0 1px rgba(255, 255, 255, .92)',
  // 落影兩層：貼地的一條細影（讓白卡在近白的底上有邊）＋柔和的環境影
  '--wk-shadow': `0 1px 2px -1px rgba(${o.shadeRgb}, .2), 0 10px 26px -18px rgba(${o.shadeRgb}, .5)`, '--wk-float-shadow': `0 14px 34px -16px rgba(${o.shadeRgb}, .5)`,
  '--wk-glass': o.glass,
  '--wk-ink': o.ink, '--wk-ink-2': o.ink2, '--wk-ink-3': o.ink3,
  '--wk-acc': o.acc, '--wk-acc-2': o.acc, '--wk-acc-fill': o.fill, '--wk-acc-soft': `rgba(${o.fillRgb}, .15)`,
  '--wk-acc-grad': `linear-gradient(${o.btn}, ${o.btn})`, '--wk-acc-ink': o.btnInk,
  '--wk-btn': o.btn, '--wk-btn-ink': o.btnInk,
  '--wk-bad': o.bad, '--wk-bad-soft': o.badSoft, '--wk-scrim': o.scrim,
  '--wk-r': '26px', '--wk-r-sm': '18px', '--wk-btn-r': '999px',
  // 材質：凹槽深一點、鼓起的膠囊亮一點（像果凍）
  '--wk-well': `rgba(${o.fillRgb}, .13)`, '--wk-cap': '#FFFFFF',
  '--wk-inset': `inset 0 2px 5px rgba(${o.deepRgb}, .2), inset 0 -1.5px 0 rgba(255, 255, 255, .95)`,
  '--wk-inset-deep': `inset 0 4px 9px rgba(${o.deepRgb}, .3), inset 0 -2px 0 #FFFFFF`,
  '--wk-puff': `inset 0 -3px 5px rgba(${o.shadeRgb}, .2), inset 0 2px 0 #FFFFFF, 0 4px 10px -4px rgba(${o.shadeRgb}, .45)`,
  '--wk-btn-shadow': `inset 0 -5px 9px rgba(${o.btnDeepRgb}, .42), inset 0 2px 1px rgba(255, 255, 255, .75), 0 8px 16px -8px rgba(${o.shadeRgb}, .6)`,
  // 手感：糖果主題保留完整的果凍彈縮（按壓力道 1、過衝大的彈簧）；霧、夜與淡色調是收斂過的（kit.css 的 --wk-press .6、--wk-spring）
  '--wk-press': '1', '--wk-spring': 'var(--wk-spring-jelly)',
});

const TONES = {
  violet: tint('#ECE8F5', '#F6F4FA', '176, 160, 222', '#7468A8', '116, 104, 168', '#C9C1E8', '#352C60'),
  // 櫻粉＝草莓牛奶：奶白到淡粉、淡淡的星星、莓紅主色
  sakura: candy({
    bg0: '#FFE4EC', bg1: '#FFF6F9', wash: '255, 176, 203', pattern: STARS, solid2: '#FFEEF3', glass: 'rgba(255, 246, 249, .8)',
    ink: '#5B3644', ink2: '#7F5263', ink3: '#AB768B',   // ink3 原本 #AE7C90（對淡粉底 2.89 : 1）→ 3.08 : 1
    acc: '#C2336B', accRgb: '194, 51, 107', fill: '#E85F92', fillRgb: '232, 95, 146', btn: '#FF9DBE', btnInk: '#7A1B45',
    shadeRgb: '214, 90, 140', deepRgb: '190, 60, 110', btnDeepRgb: '226, 84, 138',
    bad: '#B4472B', badSoft: 'rgba(180, 71, 43, .1)', scrim: 'rgba(110, 48, 74, .3)',
  }),
  amber: tint('#F2EADF', '#FAF6F0', '224, 196, 156', '#9A7448', '154, 116, 72', '#E3C89F', '#4A3112'),
  // 薄荷＝薄荷牛奶：奶白到淡綠、淡淡的閃光、薄荷綠主色
  mint: candy({
    bg0: '#DDF3EA', bg1: '#F4FBF8', wash: '150, 222, 196', pattern: SPARKS, solid2: '#ECF8F3', glass: 'rgba(244, 251, 248, .8)',
    ink: '#28443C', ink2: '#486A60', ink3: '#6D8E83',   // ink3 原本 #719287（對淡綠底 2.93 : 1）→ 3.09 : 1
    acc: '#1A7A63', accRgb: '26, 122, 99', fill: '#2EA685', fillRgb: '46, 166, 133', btn: '#8FDCC0', btnInk: '#0F4F40',
    shadeRgb: '40, 140, 112', deepRgb: '24, 112, 90', btnDeepRgb: '38, 150, 118',
    bad: '#B14742', badSoft: 'rgba(177, 71, 66, .1)', scrim: 'rgba(30, 70, 58, .3)',   // 和霧同一個（原本 #B84A44 對淡綠底 4.41 : 1）
  }),
  aero: tint('#BDEAFF', '#F3FCFF', '77, 199, 255', '#055F97', '5, 95, 151', '#66D9FF', '#07335A'),
  lagoon: tint('#DEDFFF', '#FCF6FF', '194, 163, 255', '#5944A0', '89, 68, 160', '#C3BCFF', '#302062'),
  ocean: tint('#E2EEF2', '#F1F7F9', '150, 200, 220', '#3D7A90', '61, 122, 144', '#A9D2DE', '#143F4D'),
};

const block = (prefix) => Object.entries(TONES).map(([k, v]) =>
  `${prefix}[data-wos-tone="${k}"] { ${Object.entries(v).map(([p, x]) => `${p}: ${x};`).join(' ')} }`);

function patch(file, fn) {
  const p = join(ROOT, file), a = existsSync(p) ? readFileSync(p, 'utf8') : '', b = fn(a);
  if (a !== b && process.argv.includes('--check')) throw new Error('請重建系統配色 '+file);
  if (a !== b) writeFileSync(p, b);
  console.log((a === b ? 'same    ' : 'updated ') + file);
}

// 外殼：整段色調（一行一個）換掉
patch('warmth-os.css', (s) => {
  const lines = s.split('\n'), keep = [], rows = block(':root');
  let done = false;
  for (const ln of lines) {
    if (/^:root\[data-wos-tone="[a-z]+"\] \{/.test(ln)) { if (!done) { keep.push(...rows); done = true; } continue; }
    keep.push(ln);
  }
  if (!done) throw new Error('warmth-os.css：找不到 :root[data-wos-tone] 那一段');
  return keep.join('\n');
});

// 每個 App 畫面：bridge.js 的 TONE_CSS 字串
patch('os/bridge.js', (s) => {
  const css = block('html.wk').join(' ');
  const lit = "'" + css.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  const re = /(\n\s*var TONE_CSS = )'(?:[^'\\\n]|\\.)*';/;
  if (!re.test(s)) throw new Error('os/bridge.js：找不到 var TONE_CSS');
  return s.replace(re, (m, a) => a + lit + ';');
});

// Keep the optional palettes outside the JavaScript parsed by each frame.
const profiles = JSON.parse(readFileSync(join(ROOT,'design-system/theme-index.json'),'utf8')).themes.filter(t=>t.desktop);
const modes = JSON.stringify(Object.fromEntries(profiles.map(t=>[t.id,t.defaultMode])));
patch('design-system/desktop.css',()=>desktopCss(profiles));
for (const file of ['os/bridge.js','warmth-os.js']) patch(file,source=>{
  const pattern=/(\b(?:var|const) PROFILE_MODES = )\{[^;\n]*\};/;
  if(!pattern.test(source)) throw new Error('Missing profile index in '+file);
  return source.replace(pattern,(_,prefix)=>prefix+modes+';');
});
