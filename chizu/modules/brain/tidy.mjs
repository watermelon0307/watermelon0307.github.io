// 整理：可以連起來的、很像的、沒連到任何東西的、還沒寫的、中間缺一塊的。一次只處理一件。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { iconOf, routeOf, titleOf } from '../../core/registry.mjs';
import { similar } from '../../core/search.mjs';
import { opening, piecesOf } from '../../core/search/gather.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Empty, Icon, IconBtn, Progress, cx, menu, toast, useAsync, useMore } from '../../core/ui.mjs';
import { wordsOf } from '../notes/data.mjs';
import { acceptLink, allowLink, linkIdeas, mapOf, pool, refuseLink, stampOf, startNew, useTopics } from './data.mjs';

const REL = ['相關', '延伸', '例子', '相反的看法', '來源'];
export default function Tidy({ route }) {
  const pane = usePane(), t = useTopics(), list = pool(), key = stampOf(list), g = useMemo(() => mapOf(list), [key]), ideas = useMemo(() => (t.ready ? linkIdeas(t) : []), [t, key]), [dupes, , again] = useAsync(async () => (await import('../notes/ops.mjs')).findDupes(), [key]);
  const lone = useMemo(() => { const on = new Set(g.edges.flatMap((e) => [e.from, e.to])); return list.filter((o) => o.kind === 'note' && !on.has(o.id) && !o.archived && !o.daily); }, [g]), wants = useMemo(() => { const n = new Map(); for (const e of g.edges) if (String(e.to).startsWith('want:')) n.set(e.to, new Set([...(n.get(e.to) || []), e.from])); return [...n].map(([id, from]) => ({ name: id.slice(5), from: [...from] })).sort((a, b) => b.from.length - a.from.length); }, [g]);
  const TABS = [{ id: 'links', name: '可以連起來的', icon: 'link', n: ideas.length }, { id: 'same', name: '很像的', icon: 'copy', n: dupes?.length }, { id: 'lone', name: '沒有連結的', icon: 'circle-dashed', n: lone.length }, { id: 'wants', name: '還沒寫的', icon: 'pencil', n: wants.length }, { id: 'gaps', name: '缺一塊的', icon: 'unplug' }], at = TABS.find((x) => x.id === route.path[1])?.id || 'links';
  const nav = useRef(null); useEffect(() => { nav.current?.querySelector('.is-on')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [at]);
  return html`<div class="br-tidy"><nav aria-label="要整理的" ref=${nav}>${TABS.map((x) => html`<button type="button" key=${x.id} aria-current=${at === x.id ? 'page' : undefined} class=${cx(at === x.id && 'is-on')} onClick=${() => pane.go('#/brain/tidy/' + x.id)}><${Icon} n=${x.icon} size=${17} /><span>${x.name}</span>${x.n > 0 && html`<small>${x.n}</small>`}</button>`)}</nav>
    <div class="br-work">${!t.ready ? html`<div class="br-wait" role="status"><p>正在比對 ${list.length} 則</p><${Progress} /></div>` : at === 'links' ? html`<${Links} ideas=${ideas} />` : at === 'same' ? html`<${Same} dupes=${dupes} again=${again} />` : at === 'lone' ? html`<${Lone} list=${lone} />` : at === 'wants' ? html`<${Wants} list=${wants} />` : html`<${Gaps} t=${t} g=${g} />`}</div></div>`;
}
const Done = ({ title, text }) => html`<${Empty} small icon="check-circle" title=${title} text=${text} />`;
/** 並排看的一則：標題、日期、內容 */
function Paper({ o, only }) {
  const body = opening(o, 9); return html`<a class="br-paper" href=${routeOf(o)}><small><${Icon} n=${iconOf(o)} size=${14} />${fmtAgo(o.updatedAt)}・${wordsOf(o).length} 字</small><b>${titleOf(o)}</b>${body.map((p, i) => html`<p key=${i} class=${cx(only && only.has(p.text) && 'is-new')}>${p.snippet}</p>`)}</a>`;
}
// 一則一則給理由，接受才連
function Links({ ideas }) {
  const [skip, setSkip] = useState([]), [rel, setRel] = useState(''), box = useRef(null), left = ideas.filter((x) => !skip.includes(x.key)), x = left[0]; useEffect(() => { setRel(''); }, [x?.key]);
  if (!x) return skip.length ? html`<${Empty} small icon="check-circle" title="看完了" text=${`有 ${skip.length} 則先跳過了。`} action=${html`<${Btn} onClick=${() => setSkip([])}>再看一次跳過的</${Btn}>`} />` : html`<${Done} title="沒有要連的了" text="寫了新的筆記，覺得有關的會出現在這裡。" />`;
  const a = store.get(x.a), b = store.get(x.b); if (!a || !b) return null;
  const yes = async () => { await acceptLink(x, rel || null); toast('連起來了', { undo: true }); }, no = () => { refuseLink(x); toast('不再問這兩則', { action: { label: '復原', run: () => allowLink(x) } }); }, key = (e) => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.key === 'ArrowRight') { e.preventDefault(); setSkip([...skip, x.key]); } };
  return html`<section class="br-pair" ref=${box} onKeyDown=${key}><h2>要不要連起來？<small>還有 ${left.length} 則</small></h2><p class="br-why">${x.why}</p><div class="br-two"><${Paper} o=${a} /><${Paper} o=${b} /></div>
    ${x.kind === 'like' && html`<div class="br-rel" role="group" aria-label="關係"><span>它們是</span>${REL.map((r) => html`<button type="button" key=${r} aria-pressed=${rel === r} class=${cx(rel === r && 'is-on')} onClick=${() => setRel(rel === r ? '' : r)}>${r}</button>`)}</div>`}
    <footer><${Btn} kind="primary" icon="link" onClick=${yes}>連起來</${Btn}><${Btn} onClick=${no}>不用</${Btn}><${Btn} kind="plain" onClick=${() => setSkip([...skip, x.key])}>先跳過</${Btn}></footer></section>`;
}
function Same({ dupes, again }) {
  const [at, setAt] = useState(0); if (!dupes) return html`<div class="br-wait" role="status"><p>正在比對內容</p><${Progress} /></div>`; const x = dupes[Math.min(at, dupes.length - 1)], pair = x?.ids.map((id) => store.get(id)).filter(Boolean) || [];
  if (pair.length < 2) return html`<${Done} title="沒有重複的筆記" text="內容太像的會並排放在這裡，你決定要合併還是留一則。" />`;
  const lines = pair.map((o) => new Set(piecesOf(o).map((p) => p.text))), only = pair.map((_, i) => new Set([...lines[i]].filter((l) => !lines.some((s, j) => j !== i && s.has(l))))), ops = () => import('../notes/ops.mjs');
  const keep = async (o) => { (await ops()).keepOne(o.id, pair.map((p) => p.id)); toast(`留下「${titleOf(o)}」`, { undo: true }); again(); }, merge = async () => { await (await import('../notes/acts.mjs')).askMerge(pair.map((o) => o.id)); again(); }, not = async () => { (await ops()).notDupes(pair.map((o) => o.id)); toast('知道了，這幾則不是重複', { undo: true }); again(); };
  return html`<section class="br-pair"><h2>這 ${pair.length} 則很像<small>${dupes.length > 1 ? `第 ${Math.min(at, dupes.length - 1) + 1} 組，共 ${dupes.length} 組` : `${Math.round(x.score * 100)}% 一樣`}</small></h2><p class="br-why">有底色的是只有那一則才有的內容。</p><div class="br-two">${pair.map((o, i) => html`<div key=${o.id}><${Paper} o=${o} only=${only[i]} /><${Btn} size="s" block onClick=${() => keep(o)}>只留這一則</${Btn}></div>`)}</div><footer><${Btn} kind="primary" icon="git-merge" onClick=${merge}>合併成一則</${Btn}><${Btn} onClick=${not}>不是重複的</${Btn}>${dupes.length > 1 && html`<${Btn} kind="plain" onClick=${() => setAt((at + 1) % dupes.length)}>下一組</${Btn}>`}</footer></section>`;
}
function Lone({ list }) {
  const [n, mark] = useMore(list.length, 40); if (!list.length) return html`<${Done} title="每一則都連著別則" text="之後寫的如果沒有連到任何東西，會列在這裡。" />`;
  const find = async (e, o) => { const at = e.currentTarget, l = (await similar(o.id, 6)).filter((x) => x.object.kind === 'note'); if (!l.length) return toast('找不到內容相近的。可以打開它，用 [[ 自己連。'); menu(at, l.map((x) => ({ label: titleOf(x.object), hint: x.words?.length ? `都提到${x.words.slice(0, 2).map((w) => `「${w}」`).join('')}` : undefined, icon: iconOf(x.object), run: () => { store.tx('把兩則連起來', () => store.link(o.id, x.id)); toast('連起來了', { undo: true }); } })), { title: `「${titleOf(o)}」要連到` }); };
  return html`<section class="br-lone"><h2>${list.length} 則還沒連到任何東西</h2><ul class="br-rows">${list.slice(0, n).map((o) => html`<li key=${o.id}><a href=${routeOf(o)}><span><b>${titleOf(o)}</b><small>${o.excerpt || '　'}</small></span></a><${Btn} size="s" icon="link" onClick=${(e) => find(e, o)}>找可以連的</${Btn}></li>`)}${mark}</ul></section>`;
}
function Wants({ list }) {
  if (!list.length) return html`<${Done} title="沒有欠著的筆記" text="寫了 [[某個名字]] 但還沒有那一則時，會列在這裡。" />`;
  return html`<section class="br-lone"><h2>${list.length} 則提到了，但還沒寫</h2><ul class="br-rows">${list.map((x) => html`<li key=${x.name}><div><span><b>${x.name}</b><small>${x.from.slice(0, 3).map((id) => `《${titleOf(store.peek(id) || {})}》`).join('')}${x.from.length > 3 ? `等 ${x.from.length} 則` : ''}提到</small></span></div><${Btn} size="s" icon="plus" onClick=${() => startNew({ title: x.name })}>寫這一則</${Btn}></li>`)}</ul></section>`;
}
function Gaps({ t, g }) {
  const pane = usePane(), [list, err, again] = useAsync(async () => (await import('./gaps.mjs')).gapsIn(t, g, { limit: 12 }), [t, g]); if (err) return html`<${Empty} small icon="unplug" title="沒有算出來" action=${html`<${Btn} onClick=${again}>再試一次</${Btn}>`} />`; if (!list) return html`<div class="br-wait" role="status"><p>正在比對主題</p><${Progress} /></div>`;
  if (!list.length) return html`<${Done} title="沒有看到缺口" text="兩個主題在講相近的事、卻沒有連起來時，會列在這裡。" />`;
  return html`<section class="br-lone"><h2>這些主題很近，但沒有連起來</h2><ul class="br-rows is-tall">${list.map((x, i) => html`<li key=${i}><div><span><b>${x.names.join(' ⇄ ')}</b><small>${x.why}</small>${x.pairs?.slice(0, 2).map((p) => html`<em key=${p.from + p.to}>《${titleOf(store.peek(p.from) || {})}》和《${titleOf(store.peek(p.to) || {})}》</em>`)}</span></div><${Btn} size="s" icon="plus" onClick=${async () => (await import('./gaps.mjs')).bridgeNote(x)}>寫一則接起來</${Btn}>${x.pairs?.[0] && html`<${IconBtn} n="link" label="先把最像的兩則連起來" onClick=${() => { store.tx('把兩個主題連起來', () => store.link(x.pairs[0].from, x.pairs[0].to)); toast('連起來了', { undo: true }); }} />`}</li>`)}</ul></section>`;
}
