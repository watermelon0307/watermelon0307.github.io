// 整理重複的：一組一組看，合併或說「不是同一個」。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, routeOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtDate } from '../../core/time.mjs';
import { Page, Btn, Empty, Img, Avatar, sheet, toast, pickObject, cx, loadCSS } from '../../core/ui.mjs';
import { findDupes, mergePlan, applyMerge, notSame, LABELS } from './merge.mjs';
import { countLinks } from './data.mjs';
import { typeKey, typeInfo } from './types.mjs';
import { Pic } from './relations.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export function useDupes(only) { const people = store.all('person'), places = store.all('place'), recs = store.all('record'); return useMemo(() => { const by = new Map(); for (const r of only ? [] : recs) { const c = store.peek(r.collectionId); if (c?.system === 'objects') (by.get(c.id) || by.set(c.id, []).get(c.id)).push(r); } return [...findDupes(people), ...(only === 'person' ? [] : [...findDupes(places), ...[...by.values()].flatMap(findDupes)])]; }, [people, places, recs]); }
const about = (o) => [(o.phones?.[0]?.value || o.phones?.[0]), (o.emails?.[0]?.value || o.emails?.[0]), o.company, o.address, o.props?.author].filter((x) => typeof x === 'string' && x).slice(0, 2).join('・') || `${countLinks(o)} 個關聯`;

export function MergePage() {
  const pane = usePane(), list = useDupes();
  return html`<${Page} title="整理重複的" note=${list.length || ''} class="ob" back=${() => pane.go('#/objects')} more=${[{ label: '自己挑兩個合併', icon: 'arrows-merge', run: pickTwo }]}>${list.length ? html`<div class="ob-dupes">${list.slice(0, 60).map(({ a, b, why }) => html`<section key=${a.id + b.id}><header><span>${why}</span></header><div class="ob-pair">${[a, b].map((o) => html`<a key=${o.id} href=${routeOf(o)} onClick=${(e) => { e.preventDefault(); pane.go(routeOf(o)); }}><${Pic} o=${o} size=${40} /><span><b>${titleOf(o)}</b><small>${about(o)}</small></span></a>`)}</div><footer><${Btn} kind="plain" onClick=${() => { notSame(store, a.id, b.id); toast('記住了，不會再問', { undo: true }); }}>不是同一個</${Btn}><${Btn} onClick=${() => openMerge(a.id, b.id)}>合併</${Btn}></footer></section>`)}</div>` : html`<${Empty} icon="check-circle" title="沒有重複的" text="電話、Email 或名字一樣的，會列在這裡。" />`}</${Page}>`;
}
async function pickTwo(e) { const a = await pickObject(e, { kinds: ['person', 'place', 'record'], title: '留下哪一個' }); if (!a) return; const b = await pickObject(e, { kinds: [a.kind], not: [a.id], title: '哪一個併進去' }); if (b) { if (typeKey(a) !== typeKey(b)) return toast(`「${titleOf(a)}」是${typeInfo(typeKey(a))?.name}，「${titleOf(b)}」是${typeInfo(typeKey(b))?.name}，不能合併`, { tone: 'warn' }); openMerge(a.id, b.id); } }
/** 合併前看一眼：兩邊不一樣的地方挑一個 */
export function openMerge(a, b) { return sheet(({ close }) => html`<${MergeForm} a=${a} b=${b} close=${close} />`, { title: '合併成一個', size: 'm', sticky: true }).done; }
const show = (k, v) => (/avatar|cover/.test(k) ? html`<${Img} id=${v} />` : k === 'birthday' && !String(v).startsWith('--') ? fmtDate(v, { year: true, week: false }) : String(v));
function MergeForm({ a, b, close }) {
  const x = store.get(a), y = store.get(b), [picks, setPicks] = useState([]); if (!x || !y) return null; const { patch, conflicts } = mergePlan(x, y), fields = Object.fromEntries((store.peek(x.collectionId)?.fields || []).map((f) => ['props.' + f.id, f.name])), seen = conflicts.filter((c) => LABELS[c.key] || fields[c.key]), added = Object.keys(patch).filter((k) => LABELS[k] || ['phones', 'emails', 'note', 'tags', 'log', 'gifts'].includes(k)).length;
  const flip = (k, on) => setPicks(on ? [...picks, k] : picks.filter((p) => p !== k)), save = () => { try { const { moved } = applyMerge(store, a, b, picks); close(true); toast(moved ? `合併好了，${moved} 個地方一起改了` : '合併好了', { undo: true, icon: 'arrows-merge' }); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  return html`<div class="cz-form ob-merge"><div class="ob-pair">${[x, y].map((o, i) => html`<div key=${o.id}>${o.kind === 'person' ? html`<${Avatar} name=${titleOf(o)} src=${o.avatar} size=${40} />` : html`<${Pic} o=${o} size=${40} />`}<span><b>${titleOf(o)}</b><small>${i ? '會併進左邊' : '留下這個'}</small></span></div>`)}</div>
    ${seen.length > 0 && html`<div class="ob-picks">${seen.map((c) => html`<div key=${c.key} role="radiogroup" aria-label=${LABELS[c.key] || fields[c.key]}><span>${LABELS[c.key] || fields[c.key]}</span>${[[c.a, false], [c.b, true]].map(([v, on]) => html`<button type="button" role="radio" key=${String(on)} aria-checked=${picks.includes(c.key) === on} class=${cx(picks.includes(c.key) === on && 'is-on')} onClick=${() => flip(c.key, on)}>${show(c.key, v)}</button>`)}</div>`)}</div>`}
    <p class="cz-dim">${[added && '電話、信箱、備註和標籤會併在一起', '筆記、行程裡提到的地方會一起改', '可以復原'].filter(Boolean).join('。')}。</p><${Btn} kind="primary" size="l" block icon="arrows-merge" onClick=${save}>合併</${Btn}></div>`;
}
