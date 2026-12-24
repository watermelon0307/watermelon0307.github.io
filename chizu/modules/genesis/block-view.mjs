// 「我的小應用」區塊的畫面：還沒選時挑一個；選好後就在筆記裡用，可以只放一頁或一個零件，拉高度、整頁打開。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { isOn } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Icon, menu, pickObject, loadCSS, cx } from '../../core/ui.mjs';
import { Box, HeightGrip, More, Tool, Trouble } from '../../editor/blocks/kit.mjs';
import { AppRunner } from '../../genesis/index.mjs';
import { findNode } from '../../genesis/spec.mjs';
import { specOf } from '../../genesis/install.mjs';
import { AppIcon } from './home/icon.mjs';
import { GROUPS, pagesOf, partsOf } from './embed.mjs';

loadCSS(new URL('./embed.css', import.meta.url).href);
const TALL = 440, HEIGHTS = [['矮一點', 300], ['中等', TALL], ['高一點', 640]];
/** 「顯示哪一塊」的選單：整個、某一頁、某一個清單／統計／表單 */
export function showItems(spec, block, put) {
  const pages = pagesOf(spec), parts = partsOf(spec), pick = (page, part, label) => put({ page, part, label, h: 0 }, '小應用顯示的內容');
  return [{ label: '整個小應用', icon: 'app-window', checked: !block.page && !block.part, run: () => pick('', '', '') },
    ...(pages.length > 1 ? [{ label: '只放一頁', icon: 'file-text', sub: pages.map((p) => ({ label: p.name, icon: p.icon, checked: block.page === p.id && !block.part, run: () => pick(p.id, '', p.name) })) }] : []),
    ...Object.entries(GROUPS).map(([g, [name, icon]]) => [name, icon, parts.filter((x) => x.group === g)]).filter(([, , l]) => l.length).map(([name, icon, l]) => ({ label: `只放${name}`, icon, sub: l.map((x) => ({ label: x.name, checked: block.part === x.id, run: () => pick(x.page, x.id, x.name) })) }))];
}
const choose = async (anchor, set) => { const o = await pickObject(anchor, { title: '放哪一個小應用', kinds: ['app'] }); if (o) set(o); };

export function AppBlock({ block, update, readOnly, selected }) {
  const pane = usePane(), o = block.to && store.get(block.to), spec = useMemo(() => (o ? specOf(o) : null), [o]), [live, setLive] = useState(0), put = (patch, label) => update(patch, { label }), set = (x) => put({ to: x.id, name: x.title, page: '', part: '', label: '', h: 0 }, '放小應用');
  const frame = (kids, tools) => html`<${Box} kind="miniapp" ...${{ selected, readOnly, tools }}>${kids}</${Box}>`, sorry = (icon, text, act) => frame(html`<${Trouble} icon=${icon} text=${text}>${!readOnly && act}</${Trouble}>`), change = html`<${Btn} size="s" onClick=${(e) => choose(e.currentTarget, set)}>換一個</${Btn}>`;
  if (!block.to) return readOnly ? null : frame(html`<div class="eb-fill"><div class="eb-fill-h"><${Icon} n="app-window" /><span><b>放一個我的小應用</b></span><div class="eb-fill-a"><${Btn} size="s" data-enter="" onClick=${(e) => choose(e.currentTarget, set)}>選一個</${Btn}><${Btn} size="s" onClick=${() => pane.go('#/genesis')}>做一個新的</${Btn}></div></div></div>`);
  if (!o || o.deletedAt || o.kind !== 'app' || !spec) return sorry('unlink', `小應用「${block.name || '未命名'}」刪掉了，或還沒同步到這台裝置`, change);
  if (!isOn('genesis')) return sorry('app-window', `「${o.title}」是用造物做的，造物關著，打開後這裡才看得到`, html`<${Btn} size="s" onClick=${() => pane.go('#/apps')}>去打開</${Btn}>`);
  if (store.veiled(o)) return sorry('lock', '這個小應用在上鎖的空間裡', null);
  const gone = (block.part && !findNode(spec, block.part)) || (block.page && !spec.pages.some((p) => p.id === block.page)); if (gone) return sorry('unlink', `「${o.title}」裡已經沒有${block.label ? `「${block.label}」` : '這一塊'}了`, html`<${Btn} size="s" onClick=${() => put({ page: '', part: '', label: '' }, '改放整個小應用')}>改放整個小應用</${Btn}>`);
  const fit = !!block.part, h = live || block.h || (fit ? 0 : TALL), open = () => pane.go('#/genesis/app/' + o.id), size = [...(fit ? [{ label: '剛好', checked: !block.h, run: () => put({ h: 0 }, '調整高度') }] : []), ...HEIGHTS.map(([label, v]) => ({ label, checked: (block.h || (fit ? 0 : TALL)) === v, run: () => put({ h: v }, '調整高度') }))];
  const tools = html`<${Tool} n="layers" label="顯示哪一塊" onClick=${(e) => menu(e.currentTarget, showItems(spec, block, put))} /><${More} items=${(el) => [{ label: '整頁打開', icon: 'arrow-up-right', run: open }, { label: '高度', icon: 'move-vertical', sub: size }, { label: '換一個', icon: 'replace', run: () => choose(el, set) }]} />`;
  return frame(html`<div class="ge-in"><button type="button" class="ge-in-h" aria-label=${`整頁打開「${o.title}」`} onClick=${open}><${AppIcon} icon=${o.icon} color=${o.color} size=${24} /><b>${o.title}</b>${block.label && html`<small>${block.label}</small>`}<${Icon} n="arrow-up-right" size=${16} /></button>
    <div class=${cx('ge-in-b', h && 'is-set')} style=${h ? { height: h + 'px' } : undefined}><${AppRunner} key=${o.id + block.page + block.part} app=${o} page=${block.page || undefined} only=${block.part || (block.page ? 'page' : '')} /></div></div>
    ${!readOnly && h > 0 && html`<${HeightGrip} h=${h} min=${160} max=${1400} onLive=${setLive} onDone=${(v) => { setLive(0); update({ h: v }, { label: '調整高度', merge: 'h' + block.id }); }} />`}`, tools);
}
