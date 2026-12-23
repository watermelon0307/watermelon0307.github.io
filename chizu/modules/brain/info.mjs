// 地圖右邊那一欄：最近在想什麼、一則筆記的內容和它連到哪裡、一個主題、還沒寫的、中間缺了什麼。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { iconOf, kindInfo, routeOf, titleOf } from '../../core/registry.mjs';
import { opening } from '../../core/search/gather.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Icon, IconBtn, Img, Select, cx, menu, prompt, toast, useAsync } from '../../core/ui.mjs';
import { acceptLink, linkIdeas, para, refuseLink, renameTopic, setPara, startNew, topicName, vitals } from './data.mjs';
import { PARA, STAGES, pickRecall } from './think.mjs';
import { toneOf, topicTies } from './scene.mjs';

const Head = ({ icon, label, onClose }) => html`<header class="br-ih"><${Icon} n=${icon} size=${16} /><span>${label}</span>${onClose && html`<${IconBtn} n="x" label="關閉" size="s" onClick=${onClose} />`}</header>`;
const Goto = ({ id, note, onNote }) => { const o = store.peek(id); return o && html`<li><button type="button" onClick=${() => onNote(id)}><${Icon} n=${iconOf(o)} size=${16} /><span>${titleOf(o)}</span>${note && html`<small>${note}</small>`}</button></li>`; };

/** 沒有選東西時：最近反覆出現的主題，和今天可以再看一眼的一則 */
export function Lately({ t, list, onWord }) {
  const pane = usePane(), days = settings.get('brain.radar.days', 21), weeks = Math.round(days / 7), again = useMemo(() => pickRecall(list.filter((o) => o.kind === 'note' && !o.archived).slice(0, 1500).map((o) => ({ o, ...vitals(o) })), { limit: 1 })[0], [list.length, t]);
  return html`<div class="br-lately"><h2>最近在想<small>這${weeks > 1 ? ` ${weeks} ` : ''}週</small></h2>
    ${t.themes?.length ? html`<ul class="br-themes">${t.themes.map((x) => { const old = x.old.map((id) => store.peek(id)).filter(Boolean)[0]; return html`<li key=${x.word}><button type="button" onClick=${() => onWord(x)}><b>${x.word}</b><span>${x.now.length} 則</span></button>${old && html`<a href=${routeOf(old)}><small>${fmtAgo(old.createdAt)}也寫過</small>${titleOf(old)}</a>`}</li>`; })}</ul>` : html`<p class="br-dim">${t.ready ? '最近寫的還看不出重複的主題。多記幾則再回來看。' : '讀完就會列在這裡。'}</p>`}
    ${again && html`<h2>好久沒看</h2><button type="button" class="br-again" onClick=${() => pane.go('#/brain/recall')}><b>${titleOf(again.o)}</b><small>${fmtAgo(again.o.updatedAt)}寫的${again.links ? `，連了 ${again.links} 則` : ''}</small></button>`}</div>`;
}

export function NoteInfo({ o, t, g, onNote, onNear, onClose }) {
  const pane = usePane(), v = vitals(o), body = opening(o, 7), out = [...new Set(g.edges.filter((e) => e.from === o.id).map((e) => e.to))], back = [...new Set(g.edges.filter((e) => e.to === o.id).map((e) => e.from))], rel = (a, b) => g.edges.find((e) => e.from === a && e.to === b)?.rel || '', ideas = linkIdeas(t, { of: o.id, limit: 3 }), image = o.mediaType === 'image' && o.blobId, wants = out.filter((id) => String(id).startsWith('want:'));
  const more = (e) => menu(e.currentTarget, [{ label: '只看它附近', icon: 'network', run: onNear }, { label: '問問這一則', icon: 'message-circle-question', run: () => pane.go(`#/brain/ask?q=${encodeURIComponent(`「${titleOf(o)}」在講什麼`)}`) }, o.kind === 'note' && { label: '拆成小卡片', icon: 'scissors', run: async () => (await import('./cards.mjs')).splitSheet(o) }, o.kind === 'note' && { label: '接在它後面寫一張', icon: 'file-stack', run: async () => (await import('./box.mjs')).writeCard({ after: o.id }) }, { label: '並排打開', icon: 'columns', run: async () => (await import('../../core/router.mjs')).openSplit(routeOf(o)) }]);
  return html`<article class="br-one"><${Head} icon=${iconOf(o)} label=${`${kindInfo(o.kind).name}・${fmtAgo(o.updatedAt)}`} onClose=${onClose} />
    <h2>${titleOf(o)}</h2>${o.tags?.length > 0 && html`<p class="br-tags">${o.tags.slice(0, 8).map((x) => html`<span key=${x}>#${x}</span>`)}</p>`}
    ${image && html`<${Img} id=${o.blobId} class="br-img" />`}
    ${body.length > 0 && html`<div class="br-read">${body.map((p, i) => html`<p key=${i} class=${cx(p.type === 'heading' && 'is-h')}>${p.place && html`<i>${p.place}</i>`}${p.snippet}</p>`)}</div>`}
    <div class="br-do"><${Btn} icon="arrow-right" onClick=${() => pane.go(routeOf(o))}>打開</${Btn}><${IconBtn} n="dots-three" label="更多" onClick=${more} /></div>
    ${o.kind === 'note' && html`<div class="br-set"><label>放在<${Select} size="s" label="放在" value=${para(o)} options=${PARA.map((p) => ({ v: p.id, label: p.name }))} onChange=${(x) => setPara(o.id, x)} /></label><label>長到<${Select} size="s" label="長到" value=${v.stage} options=${STAGES.map((s) => ({ v: s.id, label: s.name }))} onChange=${(x) => store.update(o.id, { grow: x }, { label: '改成熟度', keepTime: true })} /></label></div>`}
    ${out.length > 0 && html`<h3>連到</h3><ul class="br-links">${out.map((id) => (wants.includes(id) ? html`<li key=${id}><button type="button" class="is-ghost" onClick=${() => onNote(id)}><${Icon} n="circle-dashed" size=${16} /><span>${id.slice(5)}</span><small>還沒寫</small></button></li>` : html`<${Goto} key=${id} id=${id} note=${rel(o.id, id)} onNote=${onNote} />`))}</ul>`}
    ${back.length > 0 && html`<h3>被提到</h3><ul class="br-links">${back.map((id) => html`<${Goto} key=${id} id=${id} note=${rel(id, o.id)} onNote=${onNote} />`)}</ul>`}
    ${ideas.length > 0 && html`<h3>也許有關</h3><ul class="br-maybe">${ideas.map((x) => { const other = x.a === o.id ? x.b : x.a; return html`<li key=${x.key}><button type="button" onClick=${() => onNote(other)}><b>${titleOf(store.peek(other) || {})}</b><small>${x.why}</small></button><${IconBtn} n="link" label="連起來" size="s" onClick=${async () => { await acceptLink(x); toast('連起來了', { undo: true }); }} /><${IconBtn} n="x" label="不用" size="s" onClick=${() => refuseLink(x)} /></li>`; })}</ul>`}</article>`;
}

export function TopicInfo({ topic, t, g, onIn, onNote, onClose }) {
  const pane = usePane(), name = topicName(topic), mine = new Set(topic.ids), wants = [...new Set(g.edges.filter((e) => mine.has(e.from) && String(e.to).startsWith('want:')).map((e) => e.to))].slice(0, 5), ties = topicTies(t, g.edges).filter((x) => x.a === topic.id || x.b === topic.id).slice(0, 3), last = topic.ids.map((id) => store.peek(id)?.updatedAt || '').sort().at(-1);
  const rename = async () => { const v = await prompt({ title: '這個主題叫什麼', value: name, placeholder: topic.name }); if (v !== null) renameTopic(topic, v); }, more = (e) => menu(e.currentTarget, [{ label: '改名字', icon: 'pencil', run: rename }, { label: '問這個主題', icon: 'message-circle-question', run: () => pane.go(`#/brain/ask?in=topic:${topic.id}`) }]);
  return html`<article class="br-one"><${Head} icon="layers" label=${`主題・${fmtAgo(last)}寫過`} onClose=${onClose} /><h2><i class=${cx('br-dot', 't-' + toneOf(t, topic.id))} />${name}</h2>${topic.words.length > 0 && html`<p class="br-tags">${topic.words.map((w) => html`<span key=${w}>${w}</span>`)}</p>`}
    <div class="br-do"><${Btn} icon="arrow-right" onClick=${onIn}>看這 ${topic.ids.length} 則</${Btn}><${Btn} icon="list-tree" onClick=${async () => (await import('./cards.mjs')).mocSheet(topic)}>整理成一頁</${Btn}><${IconBtn} n="dots-three" label="更多" onClick=${more} /></div>
    <h3>最常被提到</h3><ul class="br-links">${topic.ids.slice(0, 6).map((id) => html`<${Goto} key=${id} id=${id} onNote=${onNote} />`)}</ul>
    ${ties.length > 0 && html`<h3>和哪些有關</h3><ul class="br-links">${ties.map((x) => { const o = t.topics.find((y) => y.id === (x.a === topic.id ? x.b : x.a)); return o && html`<li key=${o.id}><button type="button" onClick=${() => onNote(o.id)}><i class=${cx('br-dot', 't-' + toneOf(t, o.id))} /><span>${topicName(o)}</span><small>${x.links ? `${x.links} 條連結` : '內容相近，還沒連'}</small></button></li>`; })}</ul>`}
    ${wants.length > 0 && html`<h3>提到了但還沒寫</h3><ul class="br-links">${wants.map((id) => html`<li key=${id}><button type="button" class="is-ghost" onClick=${() => onNote(id)}><${Icon} n="circle-dashed" size=${16} /><span>${id.slice(5)}</span></button></li>`)}</ul>`}</article>`;
}

export function GhostInfo({ node, g, onClose, onNote }) {
  const name = node.title || String(node.id).slice(5), from = [...new Set(g.edges.filter((e) => e.to === node.id).map((e) => e.from))];
  return html`<article class="br-one"><${Head} icon="circle-dashed" label="還沒寫" onClose=${onClose} /><h2>${name}</h2><p class="br-dim">有 ${from.length} 則提到它，但還沒有這一則筆記。</p><div class="br-do"><${Btn} icon="plus" onClick=${() => startNew({ title: name })}>寫這一則</${Btn}></div><h3>誰提到</h3><ul class="br-links">${from.map((id) => html`<${Goto} key=${id} id=${id} onNote=${onNote} />`)}</ul></article>`;
}

/** 連到最多地方、少了就會斷開的幾則 */
export function HubsInfo({ g, t, onPick, onClose }) {
  const [list] = useAsync(async () => { const { centrality } = await import('../../graph/community.mjs'), real = g.nodes.filter((n) => !n.ghost), rank = centrality(real, g.edges, { by: real.length > 800 ? 'pagerank' : 'betweenness' }), links = new Map(); for (const e of g.edges) { links.set(e.from, (links.get(e.from) || 0) + 1); links.set(e.to, (links.get(e.to) || 0) + 1); } return real.map((n) => [rank.get(n.id) || 0, n, links.get(n.id) || 0]).filter((x) => x[0] > 0 && x[2] > 1).sort((a, b) => b[0] - a[0] || b[2] - a[2]).slice(0, 7); }, [g]);
  return html`<article class="br-one"><${Head} icon="star" label="最中心的幾則" onClose=${onClose} /><p class="br-dim">很多東西都經過它們。少了這幾則，地圖會散開。</p>${list && !list.length ? html`<p class="br-dim">連結還不夠多，看不出中心。</p>` : html`<ul class="br-links">${(list || []).map(([, n, k]) => html`<li key=${n.id}><button type="button" onClick=${() => onPick(n.id)}><i class=${cx('br-dot', toneOf(t, t.of[n.id]) && 't-' + toneOf(t, t.of[n.id]))} /><span>${n.title}</span><small>${k} 條</small></button></li>`)}</ul>`}</article>`;
}
export function GapsInfo({ t, g, onShow, onClose }) {
  const [list, err] = useAsync(async () => (await import('./gaps.mjs')).gapsIn(t, g), [t, g]), [at, setAt] = useState(-1);
  return html`<article class="br-one"><${Head} icon="unplug" label="中間缺了什麼" onClose=${onClose} />${err ? html`<p class="br-dim">沒有算出來，等一下再試。</p>` : !list ? html`<p class="br-dim">正在比對…</p>` : !list.length ? html`<p class="br-dim">內容相近的主題都已經連在一起了。</p>` : html`<p class="br-dim">這些主題在講相近的事，但彼此沒有連起來。</p><ul class="br-maybe">${list.map((x, i) => html`<li key=${i} class=${cx(at === i && 'is-on')}><button type="button" onClick=${() => { setAt(i); onShow(x.ids); }}><b>${x.names.join(' ⇄ ')}</b><small>${x.why}</small></button><${IconBtn} n="plus" label="寫一則把它們接起來" size="s" onClick=${async () => (await import('./gaps.mjs')).bridgeNote(x)} /></li>`)}</ul>`}</article>`;
}
