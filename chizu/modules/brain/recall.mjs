// 重溫：重要但很久沒看的，一天幾則輕輕提一下；常青筆記多久沒澆水。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { routeOf, titleOf } from '../../core/registry.mjs';
import { fmtAgo, fmtDate, nowISO, today } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Empty, Icon, IconBtn, Seg, menu, prompt, toast, useMore, loadCSS } from '../../core/ui.mjs';
import { excerptOf, plain, wordsIn, eachBlock } from '../notes/data.mjs';
import { degrees, mapOf, pool, stampOf, vitals } from './data.mjs';
import { STAGES, pickRecall, planRecall } from './think.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export function recallItems() { const list = pool({ archived: false }).filter((o) => o.kind === 'note' && !o.daily), deg = degrees(mapOf(list).edges); return list.map((o) => ({ o, ...vitals(o, deg) })); }
/** 今天要看的：早上挑好就固定，看過一則才少一則，不會越看越多 */
export function todayRecall(items = recallItems()) {
  const day = today(), had = settings.peek('brain.today', null), limit = settings.peek('brain.recall.n', 3); let ids = had?.day === day ? had.ids : null;
  if (!ids) { ids = pickRecall(items, { limit }).map((x) => x.o.id); if (ids.length) queueMicrotask(() => settings.set('brain.today', { day, ids })); }
  return ids.map((id) => items.find((x) => x.o.id === id)).filter((x) => x && !x.o.recall?.off && !(x.o.recall?.at && x.o.recall.at.slice(0, 10) >= new Date(day + 'T00:00').toISOString().slice(0, 10) && Date.parse(x.o.recall.due) > Date.now()));
}
export const review = (o, how) => store.update(o.id, { recall: how === 'off' ? { ...(o.recall || {}), off: true } : planRecall(o, how) }, { label: '重溫一則筆記', keepTime: true });
export const water = (ids) => store.tx('澆水', () => [].concat(ids).forEach((id) => store.update(id, { wateredAt: nowISO() }, { keepTime: true })));
const textOf = (o) => { const out = []; eachBlock(o.blocks || [], (b) => { const s = wordsIn(b).map(plain).filter(Boolean).join(' '); if (s) out.push(s); }); return out; };

export default function Recall() {
  const pane = usePane(), key = stampOf(pool()), items = useMemo(recallItems, [key]), list = todayRecall(items), [stage, setStage] = useState('dry'), done = settings.get('brain.today', null)?.day === today() && settings.get('brain.today').ids.length > 0 && !list.length;
  const dry = items.filter((x) => x.over > 0 && x.stage !== 'seed').sort((a, b) => b.over - a.over), of = (s) => items.filter((x) => x.stage === s).sort((a, b) => (a.o.updatedAt < b.o.updatedAt ? 1 : -1)), shown = stage === 'dry' ? dry : of(stage), [n, mark] = useMore(shown.length, 40);
  const after = async (o, x) => { let every = x; if (x === 'ask') { const v = await prompt({ title: '幾天後再看', value: '14', type: 'number', validate: (s) => (+s >= 1 && +s <= 3650 ? '' : '填 1 到 3650 天') }); if (v === null) return; every = Math.round(+v); } review(o, { every }); toast(`${fmtDate(store.peek(o.id).recall.due)}再提`, { undo: true }); };
  const more = (e, o) => menu(e.currentTarget, [{ label: '三天後再看', icon: 'clock', run: () => after(o, 3) }, { label: '一個月後再看', icon: 'clock', run: () => after(o, 30) }, { label: '自己挑幾天後', icon: 'calendar', run: () => after(o, 'ask') }, '-', { label: '做成知識卡', icon: 'cards', run: () => toCards(o) }, { label: '以後不用提', icon: 'eye-off', run: () => { review(o, 'off'); toast('以後不提這則', { undo: true }); } }]);
  return html`<div class="br-recall"><section><h2>今天再看一眼</h2>${list.length ? html`<ul class="br-rec">${list.map(({ o, links }) => { const body = textOf(o); return html`<li key=${o.id}><a href=${routeOf(o)}><b>${titleOf(o)}</b>${body.slice(0, 3).map((p, i) => html`<p key=${i}>${p.length > 120 ? p.slice(0, 120) + '…' : p}</p>`)}<small>${fmtAgo(o.updatedAt)}寫的${links ? `，連了 ${links} 則` : ''}</small></a><footer><${Btn} size="s" onClick=${() => { review(o, { grade: 3 }); toast(`${fmtDate(store.peek(o.id).recall.due)}再提`, { undo: true }); }}>還記得</${Btn}><${Btn} size="s" onClick=${() => { review(o, { grade: 2 }); toast('過幾天再看一次', { undo: true }); }}>有點忘了</${Btn}><span class="sp" /><${IconBtn} n="dots-three" label="更多" onClick=${(e) => more(e, o)} /></footer></li>`; })}</ul>` : html`<${Empty} small icon=${done ? 'check-circle' : 'sprout'} title=${done ? '今天的看完了' : '今天沒有要重溫的'} text=${done ? '明天再挑幾則。' : '兩週以上沒看的重要筆記，會一天挑幾則放在這裡。'} />`}</section>
    <section><h2>常青筆記</h2><${Seg} label="長到哪裡" value=${stage} onChange=${setStage} block=${pane.size === 'narrow'} options=${[{ v: 'dry', label: `該澆水 ${dry.length}` }, ...[...STAGES].reverse().map((s) => ({ v: s.id, label: `${s.name} ${of(s.id).length}` }))]} />
      ${shown.length ? html`<ul class="br-rows">${shown.slice(0, n).map((x) => html`<li key=${x.o.id}><a href=${routeOf(x.o)}><${Icon} n=${STAGES.find((s) => s.id === x.stage).icon} size=${18} /><span><b>${titleOf(x.o)}</b><small>${x.days ? `${x.days} 天沒動` : '今天動過'}${x.links ? `・連了 ${x.links} 則` : ''}・${excerptOf(x.o.blocks || []) || '還沒有內容'}</small></span></a>${stage === 'dry' && html`<${Btn} size="s" icon="droplets" onClick=${() => { water(x.o.id); toast('澆過水了', { undo: true }); }}>澆水</${Btn}>`}</li>`)}${mark}</ul>` : html`<p class="br-dim">${stage === 'dry' ? '沒有渴著的筆記。看過、覺得還是對的，按一下澆水就好，不用改字。' : `還沒有${STAGES.find((s) => s.id === stage).name}的筆記。`}</p>`}
      ${stage === 'dry' && dry.length > 3 && html`<div><${Btn} size="s" kind="plain" onClick=${() => { water(dry.map((x) => x.o.id)); toast(`${dry.length} 則都澆過水了`, { undo: true }); }}>全部澆水</${Btn}></div>`}</section></div>`;
}
/** 筆記裡看得出「什麼是什麼」的句子做成知識卡，沒有就一段一張 */
async function toCards(o) {
  const [{ extractFacts }, { createCards }, { piecesFor }] = await Promise.all([import('../../text/facts.mjs'), import('../cards/index.mjs'), import('./cards.mjs')]), text = textOf(o).join('\n'), facts = extractFacts(text).slice(0, 20).map((f) => ({ front: `${f.term}是什麼？`, back: f.definition })), specs = facts.length ? facts : piecesFor(o).slice(0, 20).map((c) => ({ front: c.title, back: c.text })).filter((c) => c.back && c.back !== c.front); if (!specs.length) return toast('這則太短，做不出卡片。');
  const r = await createCards(specs, { deck: titleOf(o), skipSame: true }); toast(`做了 ${r.added} 張知識卡`, { action: { label: '去看', run: () => pane0('#/cards/' + r.deckId) } });
}
const pane0 = async (h) => (await import('../../core/router.mjs')).go(h);
