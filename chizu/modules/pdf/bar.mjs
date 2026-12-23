// 批註工具列：一次拿一枝筆。再按一次同一枝就能換顏色和粗細。
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { IconBtn, Icon, Btn, Seg, popover, cx } from '../../core/ui.mjs';
import { FILL, LINE } from './ink.mjs';
const INIT = { line: 'highlight', highlight: 'cheese', pen: 'ink', penWidth: 2, shape: 'box', shapeColor: 'strawberry', shapeWidth: 2, stamp: 'strawberry', note: 'cheese' };
export const prefs = () => ({ ...INIT, ...settings.get('pdf.tool', {}) }), setPrefs = (p) => settings.set('pdf.tool', (v = {}) => ({ ...v, ...p }));
/** 選到的那一枝 → 畫的時候要的設定 */
export const toolOf = (which, p = { ...INIT, ...settings.peek('pdf.tool', {}) }) => ({ line: { kind: p.line, color: p.highlight }, pen: { kind: 'pen', color: p.pen, width: p.penWidth }, erase: { kind: 'erase' }, note: { kind: 'note', color: p.note }, shape: { kind: p.shape, color: p.shapeColor, width: p.shapeWidth }, stamp: { kind: 'stamp', color: p.stamp } })[which] || null;
const NAMES = { ink: '黑', cheese: '黃', matcha: '綠', sea: '藍', strawberry: '紅', taro: '紫' };
const Dots = ({ list, value, paper, onPick }) => html`<div class="pf-dots" role="group" aria-label="顏色">${list.map((c) => html`<button type="button" key=${c} class=${cx(value === c && 'is-on')} aria-label=${NAMES[c] + '色'} aria-pressed=${value === c} onClick=${() => onPick(c)}><i style=${{ background: (paper ? FILL : LINE)[c] }} /></button>`)}</div>`;
const Widths = ({ value, onPick }) => html`<div class="pf-dots" role="group" aria-label="粗細">${[1, 2, 3.5, 6].map((w) => html`<button type="button" key=${w} class=${cx(value === w && 'is-on')} aria-label=${{ 1: '細', 2: '中', 3.5: '粗', 6: '很粗' }[w]} aria-pressed=${value === w} onClick=${() => onPick(w)}><b style=${{ width: 4 + w * 2.4 + 'px', height: 4 + w * 2.4 + 'px' }} /></button>`)}</div>`;
function Options({ which }) {
  const p = prefs(), five = ['cheese', 'matcha', 'sea', 'strawberry', 'taro'], six = ['ink', 'strawberry', 'sea', 'matcha', 'cheese', 'taro'];
  if (which === 'line') return html`<div class="pf-opt"><${Seg} block label="樣式" value=${p.line} onChange=${(line) => setPrefs({ line })} options=${[{ v: 'highlight', label: '螢光筆' }, { v: 'underline', label: '底線' }, { v: 'strike', label: '刪除線' }]} /><${Dots} list=${five} paper=${p.line === 'highlight'} value=${p.highlight} onPick=${(highlight) => setPrefs({ highlight })} /></div>`;
  if (which === 'pen') return html`<div class="pf-opt"><${Dots} list=${six} value=${p.pen} onPick=${(pen) => setPrefs({ pen })} /><${Widths} value=${p.penWidth} onPick=${(penWidth) => setPrefs({ penWidth })} /></div>`;
  if (which === 'shape') return html`<div class="pf-opt"><${Seg} block label="形狀" value=${p.shape} onChange=${(shape) => setPrefs({ shape })} options=${[{ v: 'box', label: '方框', icon: 'square' }, { v: 'arrow', label: '箭頭', icon: 'arrow-up-right' }]} /><${Dots} list=${six} value=${p.shapeColor} onPick=${(shapeColor) => setPrefs({ shapeColor })} /><${Widths} value=${p.shapeWidth} onPick=${(shapeWidth) => setPrefs({ shapeWidth })} /></div>`; return null;
}
const HINT = { line: '沿著字拖過去', pen: '直接在紙上寫', erase: '擦過去就不見', note: '點一下要貼的地方', shape: '從一角拖到另一角', stamp: '點一下要蓋的地方' };
/** which：現在拿的；onPick(which)；onStamp(event) 選圖章 */
export function ToolBar({ which, onPick, onStamp, onUndo, canUndo, onClose, hint }) {
  const p = prefs(), tap = (w, e) => { if (w === 'stamp') return onStamp(e); if (which === w && ['line', 'pen', 'shape'].includes(w)) return popover(e.currentTarget, () => html`<${Options} which=${w} />`, { width: 292 }); onPick(which === w ? null : w); };
  const one = (w, icon, label, color) => html`<button type="button" class=${cx('pf-tool', which === w && 'is-on')} aria-pressed=${which === w} aria-label=${label} title=${which === w && ['line', 'pen', 'shape'].includes(w) ? '再按一次換顏色' : label} onClick=${(e) => tap(w, e)}><${Icon} n=${icon} />${color && html`<i style=${{ background: color }} />`}</button>`;
  return html`<div class="pf-bar" role="toolbar" aria-label="批註工具">${(hint || which) && html`<p class="pf-say" role="status">${hint || HINT[which]}</p>`}<div>${one('line', { highlight: 'highlighter', underline: 'underline', strike: 'strikethrough' }[p.line], { highlight: '螢光筆', underline: '底線', strike: '刪除線' }[p.line], p.line === 'highlight' ? FILL[p.highlight] : LINE[p.highlight])}${one('pen', 'pen-line', '手寫', LINE[p.pen])}${one('erase', 'eraser', '橡皮擦')}${one('note', 'sticky-note', '便條')}${one('shape', p.shape === 'arrow' ? 'arrow-up-right' : 'square', p.shape === 'arrow' ? '箭頭' : '方框', LINE[p.shapeColor])}${one('stamp', 'stamp', '圖章與簽名')}<s /><button type="button" class="pf-tool" aria-label="復原" title="復原" disabled=${!canUndo} onClick=${onUndo}><${Icon} n="undo-2" /></button><${Btn} size="s" kind="soft" onClick=${onClose}>完成</${Btn}></div></div>`;
}
