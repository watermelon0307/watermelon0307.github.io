// 平行草稿：同一段的幾個寫法並排，慢慢挑；也可以從每一版各點幾句，拼成一段。寫法存在筆記裡，下次打開還在。
import { html, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { shortId } from '../../../core/id.mjs';
import { sentences } from '../../../text/index.mjs';
import { sheet, Btn, IconBtn, Area, Seg, Icon, Input, toast, cx } from '../../../core/ui.mjs';
import { plain, noteFields, nameOf } from '../data.mjs';
import { flat, TEXTY } from './logic.mjs';
import { askModel, whyNot } from './engine.mjs';
import { useJob, Need, Busy, Bad } from './parts.mjs';
import { applyBlocks } from './extract.mjs';

const TONES = [['natural', '更自然', '語氣自然，像平常說話'], ['short', '更短', '縮短到一半，只留重點'], ['vivid', '更有畫面', '多一點具體的細節與動作，但不要編造事實'], ['calm', '更冷靜', '平鋪直敘，不用形容詞']];
const NAMES = '甲乙丙丁戊己庚辛';
export const draftsOf = (note, blockId) => note.drafts?.[blockId] || [];
const keep = (id, blockId, list) => store.update(id, (n) => { const drafts = { ...(n.drafts || {}) }; if (list.length) drafts[blockId] = list; else delete drafts[blockId]; return { drafts: Object.keys(drafts).length ? drafts : null }; }, { label: '平行草稿', merge: 'drafts' });
function Drafts({ id, blockId, close }) {
  const note = store.get(id), b = flat(note.blocks).find((x) => x.id === blockId), list = draftsOf(note, blockId), [mix, setMix] = useState(null), [ask, setAsk] = useState(''), [job, run, stop] = useJob(), why = whyNot(note);
  if (!b) return html`<p>這一段已經不在了。</p>`;
  const put = (next) => keep(id, blockId, next), add = (text, name) => put([...draftsOf(store.peek(id), blockId), { id: shortId(6), text, name: name || '' }]);
  const more = (say, name) => run(async (o) => { const text = await askModel(note, `把這段換一個寫法：${say}。意思不變，只輸出那一段。`, { ...o, text: b.content }); add(text.replace(/\n{2,}/g, '\n'), name); });
  const use = async (text) => { const swap = (bs) => bs.map((x) => (x.cols ? { ...x, cols: x.cols.map((c) => ({ ...c, blocks: swap(c.blocks) })) } : x.id === blockId ? { ...x, content: text } : x)), was = b.content; await applyBlocks(id, swap(store.peek(id).blocks), '換成另一個寫法'); if (was && was !== text && !list.some((d) => d.text === was)) add(was, '原本的'); toast('換好了，原本的那一版留在草稿裡', { undo: true }); close(); };
  const all = [{ id: 'now', text: b.content, name: '現在' }, ...list];
  return html`<div class="ntai-drafts"><${Seg} size="s" value=${mix ? 'mix' : 'all'} onChange=${(v) => setMix(v === 'mix' ? [] : null)} options=${[{ v: 'all', label: '並排看' }, { v: 'mix', label: '拼一段' }]} />
    ${mix && html`<div class="ntai-mix"><p>${mix.length ? mix.map((m, i) => html`<button type="button" key=${i} title="拿掉這一句" onClick=${() => setMix(mix.filter((_, k) => k !== i))}>${m.text}</button>`) : '點下面喜歡的句子，照順序拼起來。'}</p>${mix.length > 0 && html`<${Btn} kind="primary" size="s" onClick=${() => use(mix.map((m) => m.text).join(''))}>用這一段</${Btn}>`}</div>`}
    <div class="ntai-vers">${all.map((d, i) => html`<article key=${d.id} class=${d.id === 'now' ? 'is-now' : ''}><header><b>${d.name || `${NAMES[i - 1] || i} 版`}</b><small>${[...plain(d.text)].length} 字</small>${d.id !== 'now' && html`<${IconBtn} n="trash-2" size="s" label="刪掉這一版" onClick=${() => put(list.filter((x) => x.id !== d.id))} />`}</header>
        ${mix ? html`<p class="ntai-sents">${sentences(plain(d.text)).map((s, k) => { const t = typeof s === 'string' ? s : s.text; return html`<button type="button" key=${k} class=${mix.some((m) => m.text === t) ? 'is-on' : ''} onClick=${() => setMix([...mix, { text: t }])}>${t}</button>`; })}</p>` : d.id === 'now' ? html`<p>${plain(d.text) || '（空的）'}</p>` : html`<${Area} value=${d.text} rows=${4} max=${420} onInput=${(text) => put(list.map((x) => (x.id === d.id ? { ...x, text } : x)))} aria-label=${d.name || '草稿'} />`}
        ${!mix && d.id !== 'now' && html`<footer><${Btn} size="s" onClick=${() => use(d.text)}>用這一版</${Btn}></footer>`}</article>`)}</div>
    <${Bad} s=${job} />${job.state === 'busy' ? html`<${Busy} s=${job} stop=${stop} text="芝芝在寫另一版…" />` : html`<footer class="ntai-more"><${Btn} icon="copy-plus" size="s" onClick=${() => add(b.content)}>自己寫一版</${Btn}>${why ? html`<${Need} why=${why}>想讓芝芝寫另一版，</${Need}>` : html`${TONES.map(([k, n, say]) => html`<${Btn} key=${k} size="s" class="t-ai" onClick=${() => more(say, n)}>${n}</${Btn}>`)}<${Input} value=${ask} onInput=${setAsk} onEnter=${() => ask.trim() && more(ask.trim(), ask.trim().slice(0, 8))} placeholder="或說想要的樣子，按 Enter" aria-label="想要的樣子" />`}</footer>`}</div>`;
}
/** blockId 沒給就用選到的那一段，再沒有就用最長的一段 */
export function openDrafts(id, blockId, api) {
  const note = store.peek(id), sel = api?.getSelection?.(), list = flat(note.blocks).filter((b) => TEXTY.has(b.type) && b.type !== 'heading' && plain(b.content || '').length > 3), pick = blockId || sel?.ids?.find((i) => list.some((b) => b.id === i)) || [...list].sort((a, b) => b.content.length - a.content.length)[0]?.id;
  if (!pick) { toast('先寫一段文字，才有東西可以換寫法。', { tone: 'warn' }); return; }
  return sheet(({ close }) => html`<${Drafts} id=${id} blockId=${pick} close=${close} />`, { title: '平行草稿', sub: '同一段，幾種寫法', size: 'l' }).done;
}
export { noteFields, nameOf, Icon, cx };
