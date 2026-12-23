// 「簡報」區塊的畫面：一次看一張，左右翻；點投影片就打開。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Icon, IconBtn, pickObject, loadCSS } from '../../core/ui.mjs';
import { Box, More, Trouble } from '../../editor/blocks/kit.mjs';
import { Thumb } from './page.mjs';
import { playDeck } from './list.mjs';
import { createDeck } from './deck.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);
const choose = async (anchor, set) => { const o = await pickObject(anchor, { title: '放哪一份簡報', kinds: ['slides'] }); if (o) set(o); };
export function DeckBlock({ block, update, readOnly, selected }) {
  const pane = usePane(), o = block.to && store.get(block.to), set = (x) => update({ to: x.id, at: 0 }, { label: '放簡報' }), [i, setI] = useState(block.at || 0);
  if (!block.to) return readOnly ? null : html`<${Box} kind="slides" ...${{ selected, readOnly }}><div class="eb-fill"><div class="eb-fill-h"><${Icon} n="presentation-chart" /><span><b>放一份簡報</b></span><div class="eb-fill-a"><${Btn} size="s" data-enter="" onClick=${(e) => choose(e.currentTarget, set)}>選一份</${Btn}><${Btn} size="s" onClick=${() => { const x = createDeck(); set(x); pane.go('#/slides/' + x.id); }}>開新的</${Btn}></div></div></div></${Box}>`;
  if (!o || o.deletedAt || o.kind !== 'slides') return html`<${Box} kind="slides" ...${{ selected, readOnly }}><${Trouble} icon="unlink" text="這份簡報刪掉了，或還沒同步到這台裝置">${!readOnly && html`<${Btn} size="s" onClick=${(e) => choose(e.currentTarget, set)}>換一份</${Btn}>`}</${Trouble}></${Box}>`;
  const n = o.slides.length, at = Math.min(i, n - 1), go = (k) => setI(Math.max(0, Math.min(n - 1, k))), open = () => pane.go(`#/slides/${o.id}?at=${at + 1}`);
  const tools = html`<${More} items=${(el) => [{ label: '打開', icon: 'arrow-up-right', run: open }, { label: '播放', icon: 'play', run: () => playDeck(o.id, at + 1) }, { label: '固定顯示這一張', icon: 'push-pin', checked: (block.at || 0) === at, run: () => update({ at }, { label: '簡報顯示哪一張' }) }, { label: '換一份', icon: 'replace', run: () => choose(el, set) }]} />`;
  return html`<${Box} kind="slides" ...${{ selected, readOnly, tools }}><div class="sl-em"><button type="button" onClick=${open} aria-label=${`打開簡報「${titleOf(o)}」`}><${Thumb} deck=${o} i=${at} /></button><footer><a href=${`#/slides/${o.id}`}>${titleOf(o)}</a><${IconBtn} n="caret-left" size="s" label="上一張" disabled=${!at} onClick=${() => go(at - 1)} /><b>${at + 1} / ${n}</b><${IconBtn} n="caret-right" size="s" label="下一張" disabled=${at >= n - 1} onClick=${() => go(at + 1)} /></footer></div></${Box}>`;
}
