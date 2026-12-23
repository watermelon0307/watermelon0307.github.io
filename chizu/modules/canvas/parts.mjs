// 工具列與面板共用的小零件：顏色、形狀小圖、圓點大小。
import { html, useMemo } from '../../core/lib.mjs';
import { Icon, IconBtn, pickColor, cx, loadCSS } from '../../core/ui.mjs';
import { shapeCommands, toPath, shapeName } from '../../canvas/shapes.mjs';
import { cssColor } from '../../canvas/theme.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const TONES = [['cheese', '起司黃'], ['caramel', '焦糖'], ['strawberry', '草莓粉'], ['red', '番茄紅'], ['taro', '芋泥紫'], ['sea', '海鹽藍'], ['matcha', '抹茶綠'], ['cocoa', '可可'], ['gray', '石灰']];
export const toneOf = (fill) => /^([a-z]+?)(?:-soft)?$/.exec(fill || '')?.[1] || null;

/** kind：fill 底色（淡色）、line 線與筆（正色）。value 是顏色名、色碼或 'none' */
export function Swatches({ value, onPick, kind = 'fill', none, label = '顏色' }) {
  const list = kind === 'fill' ? [['surface', '白'], ...TONES.map(([v, n]) => [v + '-soft', n])] : [['ink', '墨色'], ...TONES], own = value && !list.some(([v]) => v === value) && value !== 'none';
  return html`<div class="cnv-sw" role="radiogroup" aria-label=${label}>${none && html`<button type="button" role="radio" class=${cx('is-none', value === 'none' && 'is-on')} aria-checked=${value === 'none'} aria-label=${none} title=${none} onClick=${() => onPick('none')} />`}${list.map(([v, n]) => html`<button type="button" role="radio" key=${v} class=${value === v ? 'is-on' : ''} aria-checked=${value === v} aria-label=${n} title=${n} style=${{ '--c': cssColor(v), '--l': kind === 'fill' && v !== 'surface' ? cssColor(v.replace('-soft', '')) : 'var(--line)' }} onClick=${() => onPick(v)} />`)}<button type="button" class=${cx('is-more', own && 'is-on')} aria-label="自訂顏色" title="自訂顏色" style=${own ? { '--c': cssColor(value) } : undefined} onClick=${async (e) => { const v = await pickColor(e.currentTarget, /^#/.test(value || '') ? value : null, { clear: false }); if (v) onPick(v); }}>${!own && html`<${Icon} n="plus" size=${16} />`}</button></div>`;
}
/** 形狀的小圖：直接用引擎的外形畫，看到什麼放下去就是什麼 */
export function ShapeIcon({ shape, w = 34, h = 24, opts }) {
  const d = useMemo(() => { const name = shapeName(shape), box = { lane: [30, 24], class: [28, 26], actor: [15, 27], ellipse: [25, 25], star: [26, 25], cylinder: [22, 26], document: [28, 22] }[name] || [w, name === 'diamond' || name === 'triangle' || name === 'cloud' ? 25 : name === 'pill' ? 17 : h], c = shapeCommands(name, box[0], box[1], opts); return { d: toPath(c.outline) + (c.detail ? toPath(c.detail) : ''), x: (40 - box[0]) / 2, y: (30 - box[1]) / 2 }; }, [shape]);
  return html`<svg class="cnv-si" viewBox="0 0 40 30" aria-hidden="true"><path d=${d.d} transform=${`translate(${d.x} ${d.y})`} /></svg>`;
}
export const Tool = ({ n, label, on, text, class: c, ...p }) => html`<button type="button" class=${cx('cnv-t', text && 'has-text', on && 'is-on', c)} aria-label=${label} title=${label} aria-pressed=${on === undefined ? undefined : !!on} ...${p}><${Icon} n=${n} />${text && html`<span>${text}</span>`}</button>`;
export const Sizes = ({ value, options, onPick, label }) => html`<div class="cnv-sz" role="radiogroup" aria-label=${label}>${options.map(([v, n, dot]) => html`<button type="button" role="radio" key=${v} aria-checked=${value === v} aria-label=${n} title=${n} class=${value === v ? 'is-on' : ''} onClick=${() => onPick(v)}>${dot ? html`<i style=${{ width: dot + 'px', height: dot + 'px' }} />` : n}</button>`)}</div>`;
export const PopTitle = ({ children, close }) => html`<div class="cnv-pt"><b>${children}</b>${close && html`<${IconBtn} n="x" size="s" label="關閉" onClick=${() => close()} />`}</div>`;
