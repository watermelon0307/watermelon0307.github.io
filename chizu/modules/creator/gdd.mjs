// 遊戲企劃書：左邊章節，右邊內容。每一種章節有自己的樣子（循環是一圈、數值是表和曲線、經濟算得出要存幾天）。
import { html, useEffect, useRef } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { blocksToText } from '../../fmt/blocks.mjs';
import { Btn, Duo, EditText, Icon, IconBtn, cx, menu, removeObject, sheet, toast, useSort, download } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Gone, attempt } from '../home/life/kit.mjs';
import { STATES, design, designOf, workOf, workUrl } from './data.mjs';
import { CHAPTERS, TEMPLATES, addChapter, chapterOf, startDesign } from './gdd-data.mjs';
import { PARTS, sayPart } from './gdd-parts.mjs';
import { Body, useNames } from './linked.mjs';
import { safeName } from './paper.mjs';
import { WorkPage } from './work.mjs';
import { pastItems } from '../story/state.mjs';
import { finishDesign, keepDesign, openDesignPast, setChapter } from './gdd-past.mjs';

export function DesignRoute({ path = [] }) { const pane = usePane(), c = design.get(path[0]), w = c && workOf(c.work?.[0]); if (!c || !w) return html`<${Gone} what="這一章" home="#/creator" />`; return html`<${Go} to=${workUrl(w.id, 'design') + '/' + c.id} />`; }
function Go({ to }) { const pane = usePane(); useEffect(() => { pane.go(to, { replace: true }); }, [to]); return null; }
/** 整份企劃書變成 Markdown：給隊友、放進版本庫都行 */
export async function designMd(w) {
  const { blocksToMd } = await import('../../fmt/md.mjs'), out = [`# ${w.title}　企劃書`, w.desc || '']; designOf(w.id).forEach((c, i) => { out.push(`## ${i + 1}. ${c.title}`, sayPart(c), blocksToMd({ title: '', blocks: c.raw.blocks || [] }).trim()); }); return out.filter(Boolean).join('\n\n') + '\n';
}
async function toPDF(w) { const [{ mdToBlocks }, { blocksToHtml }, { printHTML }] = await Promise.all([import('../../fmt/md.mjs'), import('../../fmt/html.mjs'), import('../../fmt/print.mjs')]), md = await designMd(w); await printHTML(blocksToHtml({ title: `${w.title}　企劃書`, blocks: mdToBlocks(md.replace(/^# .*\n/, '')).blocks }, { standalone: true, theme: 'light', print: true }), `${w.title} 企劃書`, { paper: 'A4' }); }
export const pickTemplate = (w) => sheet(({ close }) => html`<${Start} w=${w} done=${close} />`, { title: '企劃書範本', size: 'm' }).done;
function Start({ w, done }) { return html`<div class="cr-tpl">${TEMPLATES.map((t) => html`<button type="button" key=${t.id} onClick=${() => { startDesign(w.id, t.id); toast(t.id === 'blank' ? '九個章節放好了' : `「${t.name}」範本放好了，直接改成你的`, { undo: true }); done?.(); }}><${Icon} n=${t.icon} size=${22} /><b>${t.name}</b><span>${t.note}</span></button>`)}</div>`; }

export function DesignTab({ w, path }) {
  const pane = usePane(), list = designOf(w.id), cur = list.find((c) => c.id === path[0]) || (pane.size === 'narrow' ? null : list[0]), base = workUrl(w.id, 'design'), open = (id) => pane.go(id ? `${base}/${id}` : base, { replace: pane.size !== 'narrow' || !id });
  usePlace({ title: `「${w.title}」企劃書${cur ? '：' + cur.title : ''}`, ids: cur ? [cur.id] : [], text: () => list.map((c) => `## ${c.title}\n${sayPart(c)}\n${blocksToText(c.raw.blocks || [])}`).join('\n\n').slice(0, 12000) });
  const add = (e) => menu(e.currentTarget, CHAPTERS.map((c) => ({ label: c.name, icon: c.icon, run: () => { const made = addChapter(w.id, c.type, (list.at(-1)?.order || 0) + 1); open(made.id); } })), { title: '加一章' });
  const more = list.length ? [{ label: '套用範本', icon: 'layout-template', run: () => pickTemplate(w) }, { label: '存成 PDF', icon: 'file-text', run: () => attempt(() => toPDF(w)) }, { label: '存成 Markdown', icon: 'file-code', run: () => attempt(async () => download(await designMd(w), safeName(w.title) + '_企劃書.md', 'text/markdown')) }, '-', { label: '整份標成定稿', icon: 'circle-check', run: () => attempt(() => finishDesign(w), '整份標成定稿，也留了一版', { undo: true }) }, { label: '整份存一版', icon: 'bookmark', run: () => keepDesign(w) }, { label: '整份的版本', icon: 'clock', run: () => openDesignPast(w) }] : [];
  if (!list.length) return html`<${WorkPage} w=${w} tab="design"><div class="cr-start"><h2>從哪一份開始？</h2><p>範本是寫好的小型企劃，改成你的比對著空白想容易。</p><${Start} w=${w} /></div></${WorkPage}>`;
  return html`<${WorkPage} w=${w} tab="design" flush wide more=${more} class="cr-gdd" actions=${html`<${Btn} icon="plus" onClick=${add}>加一章</${Btn}>`}><${Duo} id="gdd" width=${250} min=${200} open=${!!cur} list=${html`<${Outline} list=${list} cur=${cur} open=${open} />`} detail=${cur && html`<${Chapter} key=${cur.id} c=${cur} w=${w} n=${list.indexOf(cur) + 1} next=${list[list.indexOf(cur) + 1]} open=${open} />`} /></${WorkPage}>`;
}
function Outline({ list, cur, open }) {
  const ref = useRef(); useSort(ref, { onSort({ id, index }) { const rest = list.filter((c) => c.id !== id), me = list.find((c) => c.id === id); rest.splice(index, 0, me); store.tx('換章節順序', () => rest.forEach((c, i) => c.order !== i + 1 && design.save(c.id, { order: i + 1 }))); } });
  const done = list.filter((c) => c.state === 'final').length;
  return html`<nav class="cr-toc" aria-label="章節"><ol ref=${ref} data-list="toc">${list.map((c, i) => html`<li key=${c.id} data-id=${c.id}><button type="button" class=${cx(cur?.id === c.id && 'is-on')} aria-current=${cur?.id === c.id ? 'page' : undefined} onClick=${() => open(c.id)}><span>${i + 1}</span><b>${c.title}</b>${c.state === 'final' ? html`<${Icon} n="check" title="定稿" />` : c.state === 'talk' ? html`<small>討論中</small>` : null}</button></li>`)}</ol><p class="cz-side">${done ? `${done}/${list.length} 章定稿` : `${list.length} 章`}</p></nav>`;
}
function Chapter({ c, w, n, next, open }) {
  const pane = usePane(), names = useNames(w.id), t = chapterOf(c.type), Special = PARTS[c.type], save = (data, label = '修改企劃書', merge) => design.save(c.id, { data: { ...design.peek(c.id).data, ...data } }, { label, merge });
  const more = (e) => menu(e.currentTarget, [...pastItems(c.id), '-', { label: '刪除這一章', icon: 'trash-2', danger: true, run: () => { open(null); removeObject(store.peek(c.id)); } }]);
  return html`<article class="cr-chap"><header>${pane.size === 'narrow' && html`<${IconBtn} n="caret-left" label="回章節" onClick=${() => open(null)} />`}<span class="cr-chap-n">${n}</span><h2><${EditText} value=${c.title} onSave=${(title) => title && design.save(c.id, { title }, { label: '改名' })} /></h2><button type="button" class=${'cr-state s-' + c.state} onClick=${(e) => menu(e.currentTarget, STATES.map((s) => ({ label: s.name, checked: c.state === s.id, run: () => setChapter(c.id, s.id) })))}>${STATES.find((s) => s.id === c.state)?.name || '草稿'}<${Icon} n="chevron-down" /></button><${IconBtn} n="ellipsis" label="更多" onClick=${more} /></header>
    <p class="cr-ask">${t.ask}</p>${Special && html`<${Special} d=${c.data || {}} save=${save} w=${w} />`}<${Body} id=${c.id} blocks=${c.raw.blocks} names=${names} placeholder=${c.type === 'ui' ? '輸入 / 加一張流程圖，或直接寫' : '在這裡寫'} />
    ${next && html`<button type="button" class="cr-next" onClick=${() => open(next.id)}><small>下一章</small><b>${next.title}</b><${Icon} n="arrow-right" /></button>`}</article>`;
}
