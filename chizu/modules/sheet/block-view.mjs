// 「試算表」區塊的畫面：還沒選時挑一本或開新的；選好後只能看，按「打開」才去改。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Icon, menu, pickObject, loadCSS } from '../../core/ui.mjs';
import { Box, Tool, More, Trouble } from '../../editor/blocks/kit.mjs';
import { openBook } from './model.mjs';
import { createSheet } from './list.mjs';
import { SheetView, SheetChart } from './embed.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const HEIGHTS = [['矮一點', 180], ['中等', 300], ['高一點', 460]];
/** 這本裡可以放什麼：整張工作表，或其中一張圖表 */
function partsOf(o) {
  const book = openBook(o), sheets = book.sheets.filter((s) => !s.hidden);
  return { sheets: sheets.map((s) => s.name), charts: sheets.flatMap((s) => (s.extra.charts || []).map((c) => ({ id: c.id, title: c.title || '圖表' }))) };
}
function showItems(o, block, update) {
  const { sheets, charts } = partsOf(o), put = (patch) => update(patch, { label: '試算表顯示的內容' });
  return [
    ...sheets.map((name, i) => ({ label: name, icon: 'table', checked: !block.chart && (block.tab ? block.tab === name : i === 0), run: () => put({ tab: name, chart: '' }) })),
    charts.length > 0 && '-', ...charts.map((c) => ({ label: c.title, icon: 'chart-column', checked: block.chart === c.id, run: () => put({ chart: c.id }) }))
  ];
}
const choose = async (anchor, set) => { const o = await pickObject(anchor, { title: '放哪一本試算表', kinds: ['sheet'] }); if (o) set(o); };

export function SheetBlock({ block, update, readOnly, selected }) {
  const pane = usePane(), o = block.to && store.get(block.to), set = (x) => update({ to: x.id, tab: '', chart: '' }, { label: '放試算表' });
  if (!block.to) {
    if (readOnly) return null;
    return html`<${Box} kind="sheet" ...${{ selected, readOnly }}><div class="eb-fill"><div class="eb-fill-h"><${Icon} n="file-spreadsheet" /><span><b>放一本試算表</b></span><div class="eb-fill-a">
      <${Btn} size="s" data-enter="" onClick=${(e) => choose(e.currentTarget, set)}>選一本</${Btn}><${Btn} size="s" onClick=${() => { const x = createSheet(); set(x); pane.go('#/sheet/' + x.id); }}>開新的</${Btn}></div></div></div></${Box}>`;
  }
  if (!o || o.deletedAt || o.kind !== 'sheet') return html`<${Box} kind="sheet" ...${{ selected, readOnly }}><${Trouble} icon="unlink" text="這本試算表刪掉了，或還沒同步到這台裝置">${!readOnly && html`<${Btn} size="s" onClick=${(e) => choose(e.currentTarget, set)}>換一本</${Btn}>`}</${Trouble}></${Box}>`;
  const open = () => pane.go('#/sheet/' + o.id), size = HEIGHTS.map(([label, h]) => ({ label, checked: (block.h || 300) === h, run: () => update({ h }, { label: '高度' }) }));
  const tools = html`<${Tool} n="layers" label="顯示哪一張" onClick=${(e) => menu(e.currentTarget, showItems(o, block, update))} /><${More} items=${(el) => [{ label: '打開', icon: 'arrow-up-right', run: open }, { label: '高度', icon: 'move-vertical', sub: size }, { label: '換一本', icon: 'replace', run: () => choose(el, set) }]} />`;
  return html`<${Box} kind="sheet" ...${{ selected, readOnly, tools }}><div class="ss-note"><button type="button" class="ss-note-h" onClick=${open}><${Icon} n="file-spreadsheet" size=${16} /><b>${titleOf(o)}</b></button>
    ${block.chart ? html`<${SheetChart} id=${o.id} chart=${block.chart} height=${block.h || 260} />` : html`<${SheetView} id=${o.id} sheet=${block.tab || ''} height=${block.h || 0} />`}</div></${Box}>`;
}
