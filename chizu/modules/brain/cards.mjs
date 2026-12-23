// 兩張確認單：一篇長筆記拆成小卡片、一個主題整理成一頁。先看會變成什麼，再決定要不要存。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { Btn, Toggle, sheet, toast, loadCSS } from '../../core/ui.mjs';
import { newBlock } from '../../fmt/blocks.mjs';
import { createNote, excerptOf, paragraph, plain, wordsIn } from '../notes/data.mjs';
import { mapOf, pool, topicName, topicSig } from './data.mjs';
import { cardsFrom, mocBlocks, mocDraft } from './moc.mjs';
import { nextZk } from './think.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const textOfBlock = (b) => wordsIn(b).map(plain).filter(Boolean).join(' ');
export const piecesFor = (note) => cardsFrom(note.blocks || [], textOfBlock);
export const zkList = () => store.all('note').map((n) => n.zk).filter(Boolean);
/** 真的建立小卡片：每一張都連回原本那則，編號接在一起 */
export function makeCards(note, cards) {
  const root = note.zk || nextZk(zkList()), taken = zkList(); return store.tx(`把「${titleOf(note)}」拆成 ${cards.length} 張卡片`, () => {
    if (!note.zk) store.update(note.id, { zk: root }, { keepTime: true }); taken.push(root);
    return cards.map((c) => { const zk = nextZk(taken, root), blocks = c.text.split('\n').map((l) => paragraph(l)); taken.push(zk); return store.create('note', { type: 'block_document', title: c.title, blocks, excerpt: excerptOf(blocks), zk, tags: note.tags || [], folderId: note.folderId || null, links: [{ to: note.id, rel: '出自' }] }).id; });
  });
}
export function splitSheet(note) {
  const cards = piecesFor(note); if (cards.length < 2) return toast('這則只講了一件事，不用拆。'); return sheet(({ close }) => html`<${Split} note=${note} cards=${cards} close=${close} />`, { title: '拆成小卡片', icon: 'scissors', size: 'm' }).done;
}
function Split({ note, cards, close }) {
  const [on, setOn] = useState(() => new Set(cards.map((_, i) => i))), [learn, setLearn] = useState(false), [busy, setBusy] = useState(false), pick = cards.filter((_, i) => on.has(i));
  const save = async () => { setBusy(true); try { const ids = makeCards(note, pick); if (learn) { const { createCards } = await import('../cards/index.mjs'); await createCards(pick.map((c) => ({ front: c.title, back: c.text })), { deck: titleOf(note), skipSame: true }); } close(); toast(`拆出 ${ids.length} 張，原本那則還在`, { undo: true, action: { label: '看卡片盒', run: () => go('#/brain/box') } }); } catch (e) { setBusy(false); toast(e.message, { tone: 'bad' }); } };
  return html`<div class="br-sheet"><p class="br-dim">一張只講一件事。原本的筆記不會動，每一張都會連回去。</p><ul class="br-checks">${cards.map((c, i) => html`<li key=${i}><label><input type="checkbox" checked=${on.has(i)} onChange=${() => { const n = new Set(on); if (!n.delete(i)) n.add(i); setOn(n); }} /><span><b>${c.title}</b><small>${c.text}</small></span></label></li>`)}</ul><div class="br-line"><span>同時做成複習用的知識卡</span><${Toggle} on=${learn} onChange=${setLearn} label="同時做成知識卡" /></div><footer class="br-foot"><${Btn} kind="primary" block disabled=${!pick.length} busy=${busy} onClick=${save}>拆出 ${pick.length} 張</${Btn}></footer></div>`;
}

const lineOf = (o) => { const s = (o.excerpt || excerptOf(o.blocks || []) || '').split(/[。！？\n]/)[0].trim(); return [...s].length > 46 ? [...s].slice(0, 46).join('') + '…' : s; };
export function draftFor(topic, name = topicName(topic)) {
  const t = topicSig.peek(), g = mapOf(pool()), mine = new Set(topic.ids), wants = [...new Set(g.edges.filter((e) => mine.has(e.from) && String(e.to).startsWith('want:')).map((e) => e.to.slice(5)))].slice(0, 12), info = (id) => { const o = store.peek(id) || {}; return { title: titleOf(o), line: lineOf(o), words: t.words[id] || [] }; };
  return { ...mocDraft({ ...topic, ids: topic.ids.filter((id) => !store.peek(id)?.moc) }, { info, near: t.near, links: g.edges, wants, name }), topic: topic.hub };
}
export const pageOf = (topic) => store.all('note').find((n) => n.moc === topic.hub || (n.moc && topic.ids.includes(n.id)));
/** 存成一則筆記；已經有一頁的話，只把還沒放進去的接在後面 */
export async function saveMoc(topic, draft, { open = true } = {}) {
  const old = pageOf(topic); if (!old) return createNote({ title: draft.title, tags: ['主題頁'], moc: topic.hub, blocks: mocBlocks(draft, (type, f) => newBlock(type, f)) }, { label: '整理成主題頁' }).then((n) => { if (open) go('#/notes/' + n.id); return n; });
  const has = JSON.stringify(old.blocks), fresh = draft.sections.flatMap((s) => s.items).filter((x) => !has.includes(`[[${x.title}`)); if (!fresh.length) { if (open) go('#/notes/' + old.id); return old; }
  store.update(old.id, { blocks: [...old.blocks, newBlock('heading', { level: 2, content: '新加的' }), ...fresh.map((x) => newBlock('bullet', { content: `[[${x.title}]]${x.line ? '　' + x.line : ''}` }))] }, { label: `主題頁加上 ${fresh.length} 則` }); if (open) go('#/notes/' + old.id); return store.peek(old.id);
}
export const mocSheet = (topic) => sheet(({ close }) => html`<${Moc} topic=${topic} close=${close} />`, { title: '整理成一頁', icon: 'list-tree', size: 'm' }).done;
function Moc({ topic, close }) {
  const draft = useMemo(() => draftFor(topic), [topic]), old = pageOf(topic), [busy, setBusy] = useState(false), n = draft.sections.reduce((a, s) => a + s.items.length, 0);
  return html`<div class="br-sheet"><div class="br-draft"><h3>${old ? titleOf(old) : draft.title}</h3>${draft.sections.map((s, i) => html`<section key=${i}>${s.name && html`<h4>${s.name}</h4>`}<ul>${s.items.map((x) => html`<li key=${x.id}><b>${x.title}</b>${x.line && html`<span>${x.line}</span>`}</li>`)}</ul></section>`)}${draft.wants.length > 0 && html`<section><h4>還沒寫的</h4><ul>${draft.wants.map((w) => html`<li key=${w} class="is-ghost"><b>${w}</b></li>`)}</ul></section>`}</div>
    <footer class="br-foot"><${Btn} kind="primary" block busy=${busy} onClick=${async () => { setBusy(true); try { await saveMoc(topic, draft); close(); } catch (e) { setBusy(false); toast(e.message, { tone: 'bad' }); } }}>${old ? '把新的加進那一頁' : `存成筆記（${n} 則）`}</${Btn}></footer></div>`;
}
