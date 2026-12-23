// 顏色：一大塊顏色擺在最上面，下面是各種寫法、跟別的顏色配起來看不看得清楚、深淺一排、從照片取色。
import { html, useState, useRef, useMemo } from '../../../core/lib.mjs';
import { Btn, IconBtn, Icon, Input, Slider, toast, pickFiles, download, useFileDrop, loadCSS } from '../../../core/ui.mjs';
import { toHex, rgbOf, toHsl, fromHsl, toLch, fromLch, contrast, inkOn, nameOf, colorsOf } from '../../../core/color.mjs';
import { settings } from '../../../core/settings.mjs';
import { Values, useKept, copy } from '../parts.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
const round = (n, d = 0) => Number(n.toFixed(d));
/** 一個顏色的各種寫法 */
export function colorForms(hex) {
  const [r, g, b] = rgbOf(hex).map((v) => Math.round(v * 255)), [h, s, l] = toHsl(hex).map((v) => Math.round(v)), [L, C, H] = toLch(hex), k = 1 - Math.max(r, g, b) / 255, ink = (v) => (k === 1 ? 0 : Math.round(((1 - v / 255 - k) / (1 - k)) * 100)), max = Math.max(r, g, b), min = Math.min(r, g, b);
  return [{ name: 'HEX', value: hex }, { name: 'RGB', value: `rgb(${r}, ${g}, ${b})` }, { name: 'HSL', value: `hsl(${h}, ${s}%, ${l}%)` }, { name: 'HSV', value: `${h}°, ${max ? Math.round((1 - min / max) * 100) : 0}%, ${Math.round((max / 255) * 100)}%` }, { name: 'OKLCH', value: `oklch(${round(L, 3)} ${round(C, 3)} ${round(H, 1)})` }, { name: 'CMYK（約）', value: `${ink(r)}, ${ink(g)}, ${ink(b)}, ${Math.round(k * 100)}` }];
}
/** 由淺到深十階：色相不變，照人眼看到的亮度排 */
export const scaleOf = (hex) => { const [, C, H] = toLch(hex); return [.97, .93, .87, .79, .71, .62, .53, .44, .35, .26].map((L, i) => ({ step: [50, 100, 200, 300, 400, 500, 600, 700, 800, 900][i], hex: fromLch([L, C * (L > .9 ? .45 : L > .8 ? .75 : 1), H]) })); };
const pairsOf = (hex) => { const [L, C, H] = toLch(hex), at = (d) => fromLch([L, C, (H + d + 360) % 360]); return [['旁邊', [at(-30), hex, at(30)]], ['對面', [hex, at(180)]], ['三色', [hex, at(120), at(240)]]]; };

function Paper({ colors, name }) {
  const save = () => { const n = colors.length, w = 200, c = document.createElement('canvas'); c.width = Math.max(600, n * w); c.height = 360; const g = c.getContext('2d'), each = c.width / n; colors.forEach((x, i) => { g.fillStyle = x; g.fillRect(i * each, 0, each + 1, 360); g.fillStyle = inkOn(x); g.font = '600 26px Inter, sans-serif'; g.textAlign = 'center'; g.fillText(x.toUpperCase(), (i + .5) * each, 326); }); c.toBlob((b) => download(b, `${name}.png`), 'image/png'); };
  return html`<div class="tb-pal"><div>${colors.map((x, i) => html`<button type="button" key=${i} style=${{ background: x, color: inkOn(x) }} title=${'複製 ' + x} onClick=${() => copy(x, `複製了 ${x}`)}><span>${x.slice(1).toUpperCase()}</span></button>`)}</div><${IconBtn} n="download" label="存成色票圖" onClick=${save} /></div>`;
}
export function Color({ query }) {
  const [hex, setHex] = useKept('color.hex', toHex(query?.c || '') || settings.peek('toolbox.color', '#ffd66b')), [typed, setTyped] = useState(null), [other, setOther] = useKept('color.other', '#ffffff'), [photo, setPhoto] = useKept('color.photo', null), [busy, setBusy] = useState(false), box = useRef();
  const pick = (x) => { const v = toHex(x); if (!v) return false; setHex(v); settings.set('toolbox.color', v); return true; }, [h, s, l] = toHsl(hex), ink = inkOn(hex), ratio = contrast(hex, toHex(other) || '#ffffff'), scale = useMemo(() => scaleOf(hex), [hex]);
  const drop = async () => { try { const r = await new globalThis.EyeDropper().open(); pick(r.sRGBHex); } catch { /* 按 Esc 取消 */ } };
  const read = async (files) => { const f = files?.[0]; if (!f) return; setBusy(true); try { const url = URL.createObjectURL(f), list = await colorsOf(f, 6); setPhoto({ url, list: list.map((c) => c.hex) }); pick(list[0].hex); } catch { toast('這張圖讀不了，換一張試試', { tone: 'bad' }); } setBusy(false); };
  useFileDrop(box, ({ files }) => read(files));
  const spot = (e) => { const img = e.currentTarget, r = img.getBoundingClientRect(), c = document.createElement('canvas'); c.width = c.height = 1; const x = ((e.clientX - r.left) / r.width) * img.naturalWidth, y = ((e.clientY - r.top) / r.height) * img.naturalHeight, g = c.getContext('2d'); g.drawImage(img, x, y, 1, 1, 0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; pick('#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('')); };
  return html`<div class="tb-color" ref=${box}><section><div class="tb-chip" style=${{ background: hex, color: ink }}><b>${nameOf(hex)}</b><label title="挑顏色"><${Icon} n="palette" /><input type="color" value=${hex} aria-label="挑顏色" onInput=${(e) => pick(e.target.value)} /></label></div>
      <div class="tb-line"><${Input} class="tb-mono" value=${typed ?? hex} aria-label="色碼" spellcheck="false" onInput=${(t) => { setTyped(t); pick(t); }} onBlur=${() => setTyped(null)} />${globalThis.EyeDropper && html`<${IconBtn} n="pipette" label="吸螢幕上的顏色" onClick=${drop} />`}<${IconBtn} n="image" label="從照片取色" onClick=${async () => read(await pickFiles({ accept: 'image/*' }))} /></div>
      <div class="tb-hsl">${[['色相', h, 360, (v) => [v, s, l], 'h'], ['飽和', s, 100, (v) => [h, v, l], 's'], ['亮度', l, 100, (v) => [h, s, v], 'l']].map(([name, v, max, make, k]) => html`<div key=${k}><span>${name}</span><${Slider} label=${name} min=${0} max=${max} value=${Math.round(v)} onChange=${(x) => pick(fromHsl(make(x)))} /><b>${Math.round(v)}</b></div>`)}</div>
      ${busy ? html`<p class="tb-hint">讀照片的顏色…</p>` : photo && html`<div class="tb-photo"><img src=${photo.url} alt="取色用的照片" title="點照片上的任何一點" onClick=${spot} /><${Paper} colors=${photo.list} name="照片色票" /></div>`}</section>
    <section><${Values} rows=${colorForms(hex)} /><h3>深淺</h3><${Paper} colors=${scale.map((x) => x.hex)} name=${`色階-${hex.slice(1)}`} />
      <h3>搭配</h3>${pairsOf(hex).map(([name, list]) => html`<div class="tb-pair" key=${name}><small>${name}</small><${Paper} colors=${list} name=${`${name}-${hex.slice(1)}`} /></div>`)}
      <h3>放在一起清楚嗎</h3><div class="tb-con"><div style=${{ background: toHex(other) || '#ffffff', color: hex }}><b>芝芝 Aa</b><span>小小的字也要看得到</span></div><div><strong>${ratio.toFixed(2)}</strong><small>${ratio >= 7 ? '非常清楚' : ratio >= 4.5 ? '內文可以用' : ratio >= 3 ? '只能用在大標題' : '太接近，看不清楚'}</small></div></div>
      <div class="tb-line"><${Input} class="tb-mono" value=${other} onInput=${setOther} aria-label="底色" placeholder="#ffffff" /><${Btn} size="s" kind="plain" onClick=${() => setOther('#ffffff')}>白底</${Btn}><${Btn} size="s" kind="plain" onClick=${() => setOther('#2f2822')}>深底</${Btn}><${IconBtn} n="arrow-left-right" label="對調" onClick=${() => { const o = toHex(other); if (o) { setOther(hex); pick(o); } }} /></div></section></div>`;
}
