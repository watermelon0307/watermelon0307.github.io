import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, IconBtn, Icon, Empty, menu, prompt, confirm, toast } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { downloadChart } from '../../charts/index.mjs';
import { boards, createBoard, healthOn, setHealth } from './data.mjs';
import { metricOf } from './metrics.mjs';
import { Grid, useBoard, spanText } from './board.mjs';
import { RangePick, Start, openNew, openAdd, openEdit, openTable, askHealth } from './panel.mjs';
import { Show, enter } from './show.mjs';

const frame = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
function Board({ b, list, pane }) {
  const [r, d] = useBoard(b), narrow = pane.size === 'narrow', [arrange, setArrange] = useState(false), [cap, setCap] = useState(null), paper = useRef(), secret = b.blocks.filter((x) => metricOf(x.metric)?.private); usePlace({ title: `儀表板「${b.title}」`, ids: [b.id] });
  const rename = async () => { const t = await prompt({ title: '儀表板名稱', value: b.title, ok: '好' }); if (t?.trim()) store.update(b.id, { title: t.trim() }, { label: '改名字' }); }, show = () => { enter(); pane.go(`#/dashboards/${b.id}/show`); };
  const save = async () => { const all = secret.length && healthOn() ? await confirm({ title: '圖片裡要有健康的數字嗎？', text: '存成圖片後，拿到圖的人都看得到。', ok: '放進去', cancel: '不要放' }) : false; if (!all && secret.length === b.blocks.length) return; setCap(all ? 'all' : 'open'); await frame(); try { await downloadChart(paper.current, { name: b.title, type: 'png' }); toast('存成圖片了'); } catch (e) { toast(e.message || '存不下來，再試一次', { tone: 'bad' }); } setCap(null); };
  const more = () => [narrow && { label: '全螢幕展示', icon: 'maximize', run: show }, { label: '排列', icon: 'layout-grid', run: () => setArrange(true) }, { label: '存成圖片', icon: 'image-down', run: save }, '-', { label: '改名字', icon: 'pencil', run: rename }, { label: '複製一份', icon: 'copy', run: () => { const c = createBoard(null, { title: b.title + ' 的副本', range: b.range, custom: b.custom, blocks: b.blocks }); pane.go('#/dashboards/' + c.id); } }, healthOn() && { label: '不要再讀健康紀錄', icon: 'lock', run: () => { setHealth(false); toast('關掉了，健康的幾塊不會再有數字'); } }, '-', { label: '刪掉這個儀表板', icon: 'trash-2', danger: true, run: () => { store.remove([b.id], { label: `刪掉「${b.title}」` }); settings.set('dashboards.last', null); pane.go('#/dashboards', { replace: true }); toast('刪掉了，你的紀錄都還在', { undo: true }); } }].filter(Boolean);
  const pick = (e) => menu(e.currentTarget, [...list.map((x) => ({ label: x.title || '沒有名稱', checked: x.id === b.id, run: () => pane.go('#/dashboards/' + x.id) })), '-', { label: '新的儀表板', icon: 'plus', run: openNew }]);
  return html`<${Page} wide class="da-page" title=${html`<h1><button type="button" class="da-name" aria-label=${`${b.title}，換一個儀表板`} onClick=${pick}><span>${b.title || '沒有名稱'}</span><${Icon} n="caret-down" size=${18} /></button></h1>`} more=${!arrange && more} actions=${arrange ? html`<${Btn} kind="primary" onClick=${() => setArrange(false)}>排好了</${Btn}>` : !narrow && html`<${IconBtn} n="maximize" label="全螢幕展示" onClick=${show} /><${Btn} icon="plus" onClick=${() => openAdd(b.id)}>加一塊</${Btn}>`} tabs=${arrange ? html`<p class="da-tip">${narrow ? '按住往上或往下拖' : '按住一塊拖到想放的地方，大小在每一塊的下面'}</p>` : html`<${RangePick} b=${b} r=${r} narrow=${narrow} />`}>
    ${b.blocks.length ? html`<div class="da-paper" ref=${paper}>${cap && html`<div class="da-cap"><b>${b.title}</b><span>${spanText(r)}</span></div>`}<${Grid} b=${b} pane=${pane} r=${r} d=${d} arrange=${arrange} skip=${cap === 'open'} edit=${(x) => openEdit(b.id, x)} onFix=${(x, why) => (why === 'health' ? askHealth() : openTable(b.id, x))} /></div>${!arrange && narrow && html`<button type="button" class="da-plus" onClick=${() => openAdd(b.id)}><${Icon} n="plus" size=${18} />加一塊</button>`}` : html`<${Empty} icon="gauge" title="想知道什麼？" text="勾幾個問題，這裡就會有答案。" action=${html`<${Btn} kind="primary" onClick=${() => openAdd(b.id)}>挑問題</${Btn}>`} />`}</${Page}>`;
}
export default function Dashboards({ path }) {
  const pane = usePane(), list = boards(), id = path[0], b = id ? list.find((x) => x.id === id) : list.find((x) => x.id === settings.get('dashboards.last', null)) || list[0]; useEffect(() => { if (b && settings.peek('dashboards.last', null) !== b.id) settings.set('dashboards.last', b.id); }, [b?.id]);
  if (id && !b) return html`<${Page} title="儀表板" back=${() => pane.go('#/dashboards', { replace: true })}><${Empty} icon="gauge" title="找不到這個儀表板" text="可能已經刪掉了，垃圾桶裡會留 30 天。" action=${html`<${Btn} onClick=${() => pane.go('#/dashboards', { replace: true })}>看其他的</${Btn}>`} /></${Page}>`;
  if (!b) return html`<${Page} title="儀表板" sub="待辦、專注、記帳、習慣放在同一頁看。挑一個開始，之後都能改。"><${Start} /></${Page}>`; return path[1] === 'show' ? html`<${Show} key=${b.id} b=${b} pane=${pane} />` : html`<${Board} key=${b.id} b=${b} list=${list} pane=${pane} />`;
}
