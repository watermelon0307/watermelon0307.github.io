// 卡片盒：一張只寫一個想法，編號接著長。左邊是整盒，右邊是一張卡、它從哪裡來、接下去是哪些。
import { html, useMemo, useRef, useEffect, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { go, usePane } from '../../core/router.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Btn, Duo, Empty, Icon, IconBtn, Search, cx, menu, pickObject, sheet, toast, loadCSS } from '../../core/ui.mjs';
import { foldText } from '../../core/find.mjs';
import { excerptOf, paragraph, wordsOf } from '../notes/data.mjs';
import { backlinksOf, outlinksOf } from '../notes/links.mjs';
import { nextZk, zkCompare, zkDepth, zkParent } from './think.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const boxCards = () => store.all('note').filter((n) => n.zk && !n.sealed).sort((a, b) => zkCompare(a.zk, b.zk));
const used = () => store.all('note').map((n) => n.zk).filter(Boolean);
/** 寫一張新的。after 接在哪一張後面 */
export function addCard({ title = '', text, after = null }) {
  const from = after && store.peek(after), lines = String(text || '').trim().split('\n').filter((l) => l.trim()), name = title.trim() || (lines[0] || '').split(/[。！？!?]/)[0].slice(0, 30).trim(); if (!name) throw new Error('先寫一句話，一張卡放一個想法。');
  const body = title.trim() || lines.length > 1 || lines[0]?.length > 34 ? lines : lines.slice(1), blocks = (body.length ? body : ['']).map((l) => paragraph(l));
  return store.tx('卡片盒加一張', () => { let root = from?.zk; if (from && !root) { root = nextZk(used()); store.update(from.id, { zk: root }, { keepTime: true }); } const o = store.create('note', { type: 'block_document', title: name, blocks, excerpt: excerptOf(blocks), zk: nextZk(used(), root || ''), tags: from?.tags || [], links: from ? [{ to: from.id, rel: '接續' }] : [] }); return o; });
}
export const putIn = (id, after = '') => { const zk = nextZk(used(), after); store.update(id, { zk }, { label: '放進卡片盒', keepTime: true }); return zk; };
export const writeCard = ({ after = null, onDone } = {}) => sheet(({ close }) => html`<${Write} after=${after} close=${close} onDone=${onDone} />`, { title: after ? '接著寫一張' : '寫一張卡片', icon: 'file-stack', size: 's' }).done;
function Write({ after, close, onDone }) {
  const from = after && store.peek(after), [text, setText] = useState(''), box = useRef(null), next = from ? nextZk(used(), from.zk || nextZk(used())) : nextZk(used()); useEffect(() => { const id = setTimeout(() => box.current?.focus(), 80); return () => clearTimeout(id); }, []);
  const save = (more) => { try { const o = addCard({ text, after }); setText(''); onDone?.(o); if (more) { toast(`${o.zk} 寫好了`, { undo: true }); box.current?.focus(); } else { close(); toast(`${o.zk} 寫好了`, { undo: true }); } } catch (e) { toast(e.message, { tone: 'bad' }); } };
  return html`<div class="br-sheet br-write">${from && html`<p class="br-from"><i>${from.zk || '—'}</i>${titleOf(from)}</p>`}<textarea ref=${box} rows="6" value=${text} aria-label="卡片內容" placeholder="一張一個想法，用自己的話寫。第一句會當標題。" onInput=${(e) => setText(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); } }} /><footer class="br-foot"><span>編號 ${next}</span><${Btn} onClick=${() => save(true)} disabled=${!text.trim()}>再寫一張</${Btn}><${Btn} kind="primary" onClick=${() => save()} disabled=${!text.trim()}>放進去</${Btn}></footer></div>`;
}

// 選單點下去之後按鈕可能已經不在畫面上，先記住位置
const anchor = (e) => e?.currentTarget || document.querySelector('.br-boxl header button') || document.body;
export default function Box({ route, onIds }) {
  const pane = usePane(), cards = boxCards(), id = route.path[1], card = id && cards.find((c) => c.id === id), [q, setQ] = useState(''), f = foldText(q.trim()), shown = f ? cards.filter((c) => c.zk.startsWith(q.trim()) || foldText(`${c.title} ${wordsOf(c)}`).includes(f)) : cards, kids = useMemo(() => { const n = new Map(); for (const c of cards) n.set(zkParent(c.zk), (n.get(zkParent(c.zk)) || 0) + 1); return n; }, [cards]);
  useEffect(() => { onIds?.(card ? [card.id] : []); }, [card?.id]);
  const open = (c) => pane.go('#/brain/box/' + c.id), bring = async (e) => { const o = await pickObject(anchor(e), { kinds: ['note'], title: '放哪一則進卡片盒' }), n = o && store.peek(o.id || o); if (!n) return; if (n.zk) return open(n); const zk = putIn(n.id); toast(`放進去了，編號 ${zk}`, { undo: true }); open(n); };
  if (!cards.length) return html`<div class="br-none"><${Empty} icon="file-stack" title="卡片盒是空的" text="一張卡只寫一個想法，想到什麼就接在後面寫下去。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => writeCard({ onDone: open })}>寫第一張</${Btn}><${Btn} onClick=${bring}>放一則筆記進來</${Btn}>`} /></div>`;
  const list = html`<div class="br-boxl"><header><${Search} value=${q} onInput=${setQ} placeholder="找卡片或編號" /><${IconBtn} n="plus" label="寫一張" onClick=${(e) => menu(e.currentTarget, [{ label: '寫一張新的', icon: 'plus', run: () => writeCard({ onDone: open }) }, card && { label: `接在 ${card.zk} 後面寫`, icon: 'file-stack', run: () => writeCard({ after: card.id, onDone: open }) }, { label: '放一則筆記進來', icon: 'note', run: () => bring(e) }])} /></header>
    <ul class="cz-scroll">${shown.map((c) => html`<li key=${c.id} style=${{ '--deep': f ? 0 : Math.min(6, zkDepth(c.zk)) }}><button type="button" class=${cx(card?.id === c.id && 'is-on')} aria-current=${card?.id === c.id ? 'true' : undefined} onClick=${() => open(c)}><i>${c.zk}</i><span>${titleOf(c)}</span>${kids.get(c.zk) > 0 && html`<small>${kids.get(c.zk)}</small>`}</button></li>`)}${!shown.length && html`<li class="br-dim">沒有找到「${q}」</li>`}</ul></div>`;
  return html`<${Duo} id="brain.box" width=${340} open=${!!card} list=${list} detail=${card ? html`<${Card} key=${card.id} c=${card} cards=${cards} open=${open} />` : html`<div class="br-none"><p class="br-dim">挑一張卡片，看它從哪裡來、接下去是什麼。</p></div>`} />`;
}
function Card({ c, cards, open }) {
  const pane = usePane(), up = cards.find((x) => x.zk === zkParent(c.zk)), next = cards.filter((x) => zkParent(x.zk) === c.zk), at = cards.indexOf(c), out = outlinksOf(c.id).filter((x) => x.note && x.note.id !== up?.id), back = backlinksOf(c.id).filter((x) => !next.some((n) => n.id === x.note.id)), narrow = pane.size === 'narrow', body = (c.blocks || []).map((b) => b.content || '').filter(Boolean);
  const Mini = ({ x, note }) => html`<li><button type="button" onClick=${() => (x.zk ? open(x) : go('#/notes/' + x.id))}>${x.zk ? html`<i>${x.zk}</i>` : html`<${Icon} n="note" size=${16} />`}<span>${titleOf(x)}</span>${note && html`<small>${note}</small>`}</button></li>`;
  const more = (e) => menu(e.currentTarget, [{ label: '打開來改', icon: 'pencil', run: () => go('#/notes/' + c.id) }, { label: '拿出卡片盒', icon: 'archive-restore', run: () => { store.update(c.id, { zk: null }, { label: '拿出卡片盒', keepTime: true }); toast('拿出來了，筆記還在', { undo: true }); pane.go('#/brain/box'); } }, { label: '丟掉這張', icon: 'trash', danger: true, run: () => { store.remove(c.id, { label: '丟掉一張卡片' }); toast('移到垃圾桶了', { undo: true }); pane.go('#/brain/box'); } }]);
  return html`<div class="br-card cz-scroll"><header>${narrow && html`<${IconBtn} n="caret-left" label="回到整盒" onClick=${() => pane.go('#/brain/box')} />`}<i>${c.zk}</i><small>${fmtAgo(c.updatedAt)}</small><span class="sp" /><${IconBtn} n="chevron-up" label="上一張" disabled=${at < 1} onClick=${() => open(cards[at - 1])} /><${IconBtn} n="chevron-down" label="下一張" disabled=${at >= cards.length - 1} onClick=${() => open(cards[at + 1])} /><${IconBtn} n="dots-three" label="更多" onClick=${more} /></header>
    ${up && html`<button type="button" class="br-from" onClick=${() => open(up)}><i>${up.zk}</i>${titleOf(up)}</button>`}
    <article><h2>${titleOf(c)}</h2>${body.map((p, i) => html`<p key=${i}>${p.replace(/\[\[([^\]|#]+)(?:[^\]]*)\]\]/g, '$1')}</p>`)}</article>
    <div class="br-do"><${Btn} kind="primary" icon="plus" onClick=${() => writeCard({ after: c.id, onDone: open })}>接著寫一張</${Btn}><${Btn} icon="pencil" onClick=${() => go('#/notes/' + c.id)}>打開來改</${Btn}></div>
    ${next.length > 0 && html`<h3>接下去</h3><ul class="br-links">${next.map((x) => html`<${Mini} key=${x.id} x=${x} />`)}</ul>`}${out.length > 0 && html`<h3>連到</h3><ul class="br-links">${out.map((x) => html`<${Mini} key=${x.note.id} x=${x.note} note=${x.rel} />`)}</ul>`}${back.length > 0 && html`<h3>從哪裡來</h3><ul class="br-links">${back.map((x) => html`<${Mini} key=${x.note.id} x=${x.note} />`)}</ul>`}</div>`;
}
