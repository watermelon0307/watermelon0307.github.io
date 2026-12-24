// 節點的八格顏色：十二套主題、日夜都要兩兩分得出來（含紅綠色覺差異）。
// 對照：這裡自己照 CSS Color 4 的矩陣（sRGB → XYZ → LMS → OKLab）與 Machado 2009 的色覺模擬重算一次，不用 graph/color.mjs 的數學。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TONES, TONE_NAME, BRAND, BRAND_NIGHT, parse, toHex, css, toLab, fromLab, mix, over, distance, contrast, isDark, palette, legible } from '../../chizu/graph/color.mjs';
import { withBrowser } from './browser.mjs';

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), times = (m, v) => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]), rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const XYZ = [[506752 / 1228815, 87881 / 245763, 12673 / 70218], [87098 / 409605, 175762 / 245763, 12673 / 175545], [7918 / 409605, 87881 / 737289, 1001167 / 1053270]];
const LMS = [[0.819022437996703, 0.3619062600528904, -0.1288737815209879], [0.0329836539323885, 0.9292868615863434, 0.0361446663506424], [0.0481771893596242, 0.2642395317527308, 0.6335478284694309]];
const LAB = [[0.210454268309314, 0.7936177747023054, -0.0040720430116193], [1.9779985324311684, -2.4285922420485799, 0.450593709617411], [0.0259040424655478, 0.7827717124575296, -0.8086757549230774]];
const oklab = (linear) => times(LAB, times(LMS, times(XYZ, linear)).map(Math.cbrt)), delta = (a, b) => 100 * Math.hypot(...oklab(a).map((v, i) => v - oklab(b)[i]));
const CVD = { protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]], deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]] };
const seenBy = (kind, linear) => times(CVD[kind], linear).map((v) => Math.max(0, Math.min(1, v)));
const luma = (hex) => { const [r, g, b] = rgb(hex).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, ratio = (a, b) => { const x = luma(a), y = luma(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
function closest(list) {
  let normal = { d: Infinity }, weak = { d: Infinity };
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = rgb(list[i]).map(lin), b = rgb(list[j]).map(lin), name = `${TONE_NAME[TONES[i]]}–${TONE_NAME[TONES[j]]}`, d = delta(a, b), c = Math.min(...Object.keys(CVD).map((k) => delta(seenBy(k, a), seenBy(k, b))));
    if (d < normal.d) normal = { d, name }; if (c < weak.d) weak = { d: c, name };
  }
  return { normal, weak };
}

test('看得懂各種寫法，看不懂回 null', () => {
  assert.deepEqual(parse('#fff').slice(0, 3), [1, 1, 1]); assert.equal(toHex(parse('#ffd66b')), '#ffd66b'); assert.equal(toHex(parse('rgb(255, 214, 107)')), '#ffd66b'); assert.equal(parse('rgba(0,0,0,.5)')[3], 0.5); assert.equal(parse('#00000080')[3].toFixed(2), '0.50');
  assert.equal(toHex(parse('rgb(100% 0% 0% / 50%)')), '#ff0000'); assert.equal(toHex(parse('color(srgb 1 0.5 0)')), '#ff8000'); for (const bad of ['', null, undefined, '#ff', '#12345', 'taro', 'color(display-p3 1 0 0)', 'rgb(1,2)', 'var(--x)']) assert.equal(parse(bad), null, String(bad));
  assert.equal(css([1, 0, 0], 0.5), 'rgba(255,0,0,0.5)'); assert.equal(css([1, 0, 0]), '#ff0000');
});

test('換算和 CSS Color 4 的公式一致，來回不走樣', () => {
  for (const hex of ['#ff0000', '#00ff00', '#0000ff', '#ffffff', '#808080', '#ffd66b', '#b8a7d9', '#2a2521']) {
    const own = toLab(parse(hex)), ref = oklab(rgb(hex).map(lin)); own.forEach((v, i) => assert.ok(Math.abs(v - ref[i]) < 2e-3, `${hex} ${v} 對 ${ref[i]}`)); assert.equal(toHex(fromLab(own)), hex);
  }
  assert.ok(Math.abs(contrast(parse('#ffffff'), parse('#000000')) - 21) < 1e-9); assert.ok(Math.abs(contrast(parse('#443b32'), parse('#fff9ed')) - ratio('#443b32', '#fff9ed')) < 1e-9); assert.ok(Math.abs(distance(parse('#b8a7d9'), parse('#a3c8de')) - delta(rgb('#b8a7d9').map(lin), rgb('#a3c8de').map(lin))) < 0.2);
  assert.equal(toHex(mix(parse('#000000'), parse('#ffffff'), 0)), '#000000'); assert.deepEqual(over([1, 1, 1, 0.5], [0, 0, 0]), [0.5, 0.5, 0.5]); assert.equal(isDark(parse('#141210')), true); assert.equal(isDark(parse('#fff9ed')), false);
  assert.ok(contrast(legible(parse('#fff1c9'), parse('#ffffff'), parse('#443b32'), 3), parse('#ffffff')) >= 3);
});

test('自訂主題不管怎麼改，節點還是分得出來', () => {
  const keys = Object.keys(BRAND), set = (list) => Object.fromEntries(keys.map((k, i) => [k, parse(list[i % list.length])])), odd = [set(['#ffb3c7', '#ffa9c0', '#ffb8cc', '#ffa3bb', '#ffc0d2', '#ffadc4']), set(['#808080']), set(['#000000', '#ffffff']), set(['#c0392b', '#27ae60', '#a93226', '#229954', '#cb4335', '#1e8449'])];
  let s = 7; const next = () => (s = (s * 48271) % 2147483647) / 2147483647; for (let k = 0; k < 120; k++) odd.push(Object.fromEntries(keys.map((name) => [name, [next(), next(), next()]])));
  for (const base of odd) for (const dark of [false, true]) { const list = palette(base, dark).map(toHex), { normal, weak } = closest(list); assert.ok(normal.d >= 14.8 && weak.d >= 7.8, `${normal.name} ${normal.d.toFixed(1)}、${weak.name} ${weak.d.toFixed(1)}：${list.join(' ')}`); }
  const tokens = readFileSync(new URL('../../chizu/css/tokens.css', import.meta.url), 'utf8'), [day, night] = tokens.split('[data-mode=dark]) {'), read = (part, name) => new RegExp(`--${name}: (#[0-9a-f]{6})`).exec(part)?.[1];
  for (const k of keys) { assert.equal(BRAND[k], read(day, k), k + ' 和設計變數不同步'); assert.equal(BRAND_NIGHT[k], read(night, k) || read(day, k), k + ' 晚上的顏色和設計變數不同步'); }
  const kept = palette(Object.fromEntries(keys.map((k) => [k, parse(BRAND[k])])), false).map(toHex); assert.deepEqual(palette({}, false).map(toHex), kept, '一個顏色都沒給就用原味');
  const own = palette({ ...Object.fromEntries(keys.map((k) => [k, parse(BRAND[k])])), taro: parse('#a996e6') }, false).map(toHex); assert.notEqual(own[0], kept[0], '改得還分得出來的，照主題的'); assert.deepEqual(own.slice(1), kept.slice(1));
  const two = palette({ ...Object.fromEntries(keys.map((k) => [k, parse(BRAND[k])])), taro: parse('#a996e6'), sea: parse('#a08fe0') }, false).map(toHex); assert.equal(two[0], own[0], '只把太像的那一格換回原味'); assert.equal(two[3], kept[3]);
});

const PAGE = `<!DOCTYPE html><html lang="zh-Hant-TW" data-theme="origin" data-mode="light"><head><meta charset="utf-8"><link rel="icon" href="/chizu/icons/app.svg"><link rel="stylesheet" href="/chizu/css/tokens.css"><link rel="stylesheet" href="/chizu/css/themes.css"><link rel="stylesheet" href="/chizu/css/base.css"></head><body><div id="card" style="background:var(--surface)"></div></body></html>`;
test('每一套主題、日與夜：八格兩兩 ΔE ≥ 15、紅綠色覺差異 ≥ 8；字看得清楚', { timeout: 200000 }, async () => {
  const names = ['origin', ...new Set([...readFileSync(new URL('../../chizu/css/themes.css', import.meta.url), 'utf8').matchAll(/\[data-theme=["']?([a-z]+)/g)].map((m) => m[1]))].filter((n, i, all) => all.indexOf(n) === i);
  const seen = await withBrowser(async ({ open }) => {
    const page = await open({ path: '/chizu/icons/names.json', size: 'desktop' }), base = new URL(page.url()).origin;
    await page.route('**/chizu/__color.html', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: PAGE })); await page.goto(base + '/chizu/__color.html');
    const out = await page.evaluate(async (themes) => {
      const { readTheme } = await import('/chizu/graph/theme.mjs'), { toHex } = await import('/chizu/graph/color.mjs'), list = [];
      for (const theme of themes) for (const mode of ['light', 'dark']) { Object.assign(document.documentElement.dataset, { theme, mode }); await new Promise((r) => setTimeout(r, 30)); const t = readTheme(document.body), hex = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => Array.isArray(v) && typeof v[0] === 'number').map(([k, v]) => [k, toHex(v)])); list.push({ theme, mode, dark: t.dark, nodes: t.nodes.map(toHex), key: t.key, ...hex(t), card: toHex(readTheme(document.getElementById('card')).bg), surfaceIs: toHex(t.surface) }); }
      return list;
    }, names);
    assert.deepEqual(page.errors, []); return out;
  });
  assert.ok(names.length >= 12, names.join('、')); assert.equal(seen.length, names.length * 2); assert.equal(new Set(seen.map((s) => s.key)).size, seen.length, '主題換了，key 就要不同（才會重畫）');
  for (const s of seen) {
    const who = `${s.theme} ${s.mode}`, { normal, weak } = closest(s.nodes);
    assert.equal(s.dark, s.mode === 'dark', who); assert.equal(s.card, s.surfaceIs, who + ' 放在卡片上時，底色要讀到卡片的顏色');
    assert.ok(normal.d >= 15, `${who}：${normal.name} 太像 ${normal.d.toFixed(1)}`); assert.ok(weak.d >= 8, `${who}：紅綠色覺差異下 ${weak.name} 太像 ${weak.d.toFixed(1)}`);
    assert.ok(ratio(s.ink, s.bg) >= 7 && ratio(s.ink2, s.bg) >= 4.5, `${who} 標籤的字 ${ratio(s.ink, s.bg).toFixed(1)}、${ratio(s.ink2, s.bg).toFixed(1)}`);
  }
});
