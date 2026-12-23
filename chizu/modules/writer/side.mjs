// 紙的旁邊：人物、地點、伏筆、筆記、前情。寫到一半想查的東西，不用離開這一頁。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, IconBtn, Chip, Seg, Area, Input, Field, TagField, Avatar, menu, prompt, toast, sheet, cx } from '../../core/ui.mjs';
import { peopleOf, placesOf, linkedWork, saveIn, dropIn, partName, partsOf, clueState, chaptersOf, lastLine } from './data.mjs';
import { textOf } from './count.mjs';
import { childrenOf } from './tree.mjs';
import { guessNames, parasOf } from './check.mjs';
import { saveComment, dropComment } from './review.mjs';
import { pickPart } from './outline.mjs';
import { RefList } from './refs.mjs';

export const TABS = [{ v: 'people', label: '人物' }, { v: 'places', label: '地點' }, { v: 'clues', label: '伏筆' }, { v: 'notes', label: '筆記' }, { v: 'before', label: '前情' }];
export const tabsOf = (book) => (book.form === 'article' ? [{ v: 'refs', label: '參考資料' }, { v: 'notes', label: '筆記' }] : TABS);
const cssColor = (c) => (!c ? undefined : /^[a-z]+$/.test(c) ? `var(--${c})` : c);
const fullText = (parts, part) => [part, ...childrenOf(parts, part.id)].map((p) => [p.title, p.place, p.pov, textOf(p.blocks), ...(p.shots || []).map((s) => s.view + s.say)].join('\n')).join('\n');
export const seenIn = (p, text) => [p.name, ...(p.aliases || [])].some((n) => n && [...n].length > 1 && text.includes(n)) || ([...p.name].length === 1 && text.includes(p.name));

export function Side({ book, part, parts, tab, onTab, api, plain }) {
  const tabs = tabsOf(book), at = tabs.some((t) => t.v === tab) ? tab : tabs[0].v, Body = { people: People, places: Places, clues: Clues, notes: Notes, before: Before, refs: Refs }[at];
  return html`<div class=${cx('wr-sd', plain && 'is-plain')}><${Seg} block size="s" label="旁邊放什麼" value=${at} onChange=${onTab} options=${tabs} /><div class="wr-sd-b" key=${at}><${Body} book=${book} part=${part} parts=${parts} api=${api} /></div></div>`;
}

// ── 人物 ──
function PersonForm({ book, person, close }) {
  const [d, set] = useState({ name: '', aliases: [], role: '', age: '', line: '', note: '', say: '', ...person }), put = (k) => (v) => set((x) => ({ ...x, [k]: v })), save = () => { if (!d.name.trim()) return toast('先寫名字'); saveIn(book, 'people', { ...d, name: d.name.trim() }, person?.id ? '修改人物' : '加人物'); close(true); };
  return html`<div class="cz-form"><${Field} label="名字"><${Input} auto value=${d.name} onInput=${put('name')} /></${Field}><${Field} label="別的叫法" hint="綽號、小名、稱呼。檢查名字時會一起認得"><${TagField} value=${d.aliases} onChange=${put('aliases')} /></${Field}>
    <div class="cz-form-2"><${Field} label="角色"><${Input} value=${d.role} onInput=${put('role')} placeholder="主角、鄰居…" /></${Field}><${Field} label="年齡"><${Input} type="number" inputmode="numeric" value=${d.age} onInput=${put('age')} /></${Field}></div>
    <${Field} label="一句話"><${Input} value=${d.line} onInput=${put('line')} placeholder="想要什麼、怕什麼" /></${Field}><${Field} label="怎麼說話" hint="語氣、口頭禪。芝芝檢查口吻時會看"><${Area} rows=${2} value=${d.say} onInput=${put('say')} /></${Field}><${Field} label="筆記"><${Area} rows=${4} value=${d.note} onInput=${put('note')} /></${Field}>
    <${Btn} kind="primary" size="l" block onClick=${save}>${person?.id ? '存起來' : '加進來'}</${Btn}>${person?.id && html`<${Btn} kind="plain" icon="trash" onClick=${() => { dropIn(book, 'people', person.id, '刪除人物'); close(); toast('刪掉了', { undo: true }); }}>刪除這個人物</${Btn}>`}</div>`;
}
export const openPerson = (book, person) => sheet(({ close }) => html`<${PersonForm} book=${book} person=${person} close=${close} />`, { title: person?.id ? '人物' : '加人物', size: 's' }).done;
async function addPerson(book) {
  const w = linkedWork(book); if (!w) return openPerson(book); const t = await prompt({ title: '加人物', text: `會放進創作工坊的「${w.title}」。`, placeholder: '名字' }); if (!t?.trim()) return undefined;
  const { people } = await import('../creator/data.mjs'); people.add({ title: t.trim(), work: [w.id], aliases: [] }, { label: '加人物' }); return toast('加好了', { undo: true });
}
export async function findPeople(book, parts) {
  const known = peopleOf(book).flatMap((p) => [p.name, ...(p.aliases || [])]), list = guessNames(parasOf(parts).map((p) => p.text).join('\n'), known).slice(0, 20); if (!list.length) return toast('內文裡沒有找到新的名字');
  return sheet(({ close }) => html`<${Found} list=${list} onDone=${(names) => { store.tx('加人物', () => names.forEach((name) => saveIn(book, 'people', { name, aliases: [] }))); close(); toast(`加了 ${names.length} 個人物`, { undo: true }); }} />`, { title: '在內文找到這些名字', size: 's' });
}
function Found({ list, onDone }) { const [on, set] = useState(new Set(list.filter((x) => x.count > 2).map((x) => x.name))), flip = (n) => { const s = new Set(on); if (!s.delete(n)) s.add(n); set(s); }; return html`<div class="cz-form"><div class="wr-found">${list.map((x) => html`<${Chip} key=${x.name} on=${on.has(x.name)} onClick=${() => flip(x.name)}>${x.name}<small>${x.count}</small></${Chip}>`)}</div><${Btn} kind="primary" size="l" block disabled=${!on.size} onClick=${() => onDone([...on])}>加 ${on.size} 個人物</${Btn}></div>`; }
function People({ book, part, parts }) {
  const pane = usePane(), list = peopleOf(book), text = useMemo(() => fullText(parts, part), [part, parts]), here = list.filter((p) => seenIn(p, text)), rest = list.filter((p) => !here.includes(p)), w = linkedWork(book);
  const open = (p) => (p.from === 'creator' ? pane.go(`#/creator/who/${p.id}`) : openPerson(book, p)), one = (p) => html`<li key=${p.id}><button type="button" onClick=${() => open(p)}><${Avatar} name=${p.name} color=${cssColor(p.color)} src=${p.photo} size=${34} /><span><b>${p.name}</b><small>${[p.role, p.age !== '' && p.age != null && `${p.age} 歲`, p.line].filter(Boolean).join('・') || (p.aliases || []).join('、')}</small></span></button></li>`;
  return html`${here.length > 0 && html`<h3>這一章有</h3><ul class="wr-pp">${here.map(one)}</ul>`}${rest.length > 0 && html`<h3>${here.length ? '其他人' : '人物'}</h3><ul class="wr-pp">${rest.map(one)}</ul>`}
    ${!list.length && html`<p class="wr-quiet">${w ? `「${w.title}」還沒有角色。` : '把人物記在這裡，寫到一半可以隨時查。'}</p>`}
    <div class="wr-sd-a"><${Btn} icon="plus" onClick=${() => addPerson(book)}>加人物</${Btn}>${!w && html`<${Btn} kind="plain" onClick=${() => findPeople(book, parts)}>從內文找</${Btn}>`}</div>`;
}
// ── 地點 ──
function Places({ book, part, parts }) {
  const list = placesOf(book), text = useMemo(() => fullText(parts, part), [part, parts]);
  const edit = async (p) => { if (p?.from === 'creator') return undefined; const name = await prompt({ title: p ? '地點' : '加地點', value: p?.name || '', placeholder: '名字' }); if (!name?.trim()) return undefined; const note = await prompt({ title: name.trim(), text: '那裡看起來、聞起來怎麼樣', value: p?.note || '', multiline: true }); return saveIn(book, 'places', { id: p?.id, name: name.trim(), note: note ?? p?.note ?? '' }, '地點'); };
  return html`<ul class="wr-pp is-text">${list.map((p) => html`<li key=${p.id}><button type="button" onClick=${() => edit(p)}><span><b>${p.name}${text.includes(p.name) && html`<em>這一章</em>`}</b><small>${p.note}</small></span></button>${!p.from && html`<${IconBtn} n="x" size="s" label=${`刪除「${p.name}」`} onClick=${() => { dropIn(book, 'places', p.id, '刪除地點'); toast('刪掉了', { undo: true }); }} />`}</li>`)}</ul>
    ${!list.length && html`<p class="wr-quiet">常出現的地方記在這裡，前後才不會寫得不一樣。</p>`}<div class="wr-sd-a"><${Btn} icon="plus" onClick=${() => edit()}>加地點</${Btn}></div>`;
}
// ── 伏筆 ──
export async function editClue(book, c, part, quote = '') {
  const text = await prompt({ title: c ? '伏筆' : '記一個伏筆', text: quote ? `「${quote.slice(0, 50)}」` : '埋了什麼，之後要怎麼收', value: c?.text || '', multiline: true, placeholder: '例如：她的手錶一直停在三點' }); if (!text?.trim()) return null;
  saveIn(book, 'clues', { id: c?.id, text: text.trim(), ...(!c && { plant: part?.id || null, quote, pay: null }) }, '伏筆'); return true;
}
export const clueMenu = (e, book, c) => menu(e, [
  { label: '改內容', icon: 'pencil', run: () => editClue(book, c) }, { label: '埋在哪一章', icon: 'sprout', run: async () => { const p = await pickPart(book, '埋在哪一章'); if (p) saveIn(book, 'clues', { id: c.id, plant: p.id }, '伏筆'); } },
  { label: c.pay ? '換收的那一章' : '在哪一章收了', icon: 'check', run: async () => { const p = await pickPart(book, '在哪一章收了'); if (p) saveIn(book, 'clues', { id: c.id, pay: p.id, dropped: false }, '收伏筆'); } },
  (c.pay || c.dropped) && { label: '還沒收', icon: 'undo-2', run: () => saveIn(book, 'clues', { id: c.id, pay: null, dropped: false }, '伏筆') }, !c.dropped && { label: '不用了', icon: 'ban', run: () => saveIn(book, 'clues', { id: c.id, dropped: true }, '伏筆') }, '-',
  { label: '刪除', icon: 'trash', danger: true, run: () => { dropIn(book, 'clues', c.id, '刪除伏筆'); toast('刪掉了', { undo: true }); } }
].filter(Boolean));
function Clues({ book, part, parts, api }) {
  const list = book.clues || [], open = list.filter((c) => clueState(c) === 'open'), done = list.filter((c) => clueState(c) !== 'open'), where = (id) => { const p = parts.find((x) => x.id === id); return p ? partName(book, p, parts) : ''; };
  const quote = () => { const s = api?.()?.surface, sel = s?.sel; if (!sel || sel.anchor.id !== sel.focus.id || sel.anchor.off === sel.focus.off) return ''; const b = s.block(sel.focus.id), [a, z] = [sel.anchor.off, sel.focus.off].sort((x, y) => x - y); return textOf([b]).slice(a, z); };
  const one = (c) => html`<li key=${c.id} class=${'is-' + clueState(c)}><button type="button" onClick=${(e) => clueMenu(e.currentTarget, book, c)}><span><b>${c.text}</b><small>${[c.plant && `埋在 ${where(c.plant)}`, c.pay && `收在 ${where(c.pay)}`, c.dropped && '不用了'].filter(Boolean).join('　')}</small></span></button>${clueState(c) === 'open' && html`<${IconBtn} n="check" size="s" label="在這一章收了" onClick=${() => { saveIn(book, 'clues', { id: c.id, pay: part.id }, '收伏筆'); toast('收起來了', { undo: true }); }} />`}</li>`;
  return html`${open.length > 0 && html`<h3>還沒收</h3><ul class="wr-pp is-text">${open.map(one)}</ul>`}${done.length > 0 && html`<h3>收好了</h3><ul class="wr-pp is-text is-done">${done.map(one)}</ul>`}
    ${!list.length && html`<p class="wr-quiet">先埋下的東西記在這裡，才不會忘了收。</p>`}<div class="wr-sd-a"><${Btn} icon="plus" onMouseDown=${(e) => e.preventDefault()} onClick=${() => editClue(book, null, part, quote())}>記一個</${Btn}></div>`;
}
// ── 筆記與留言 ──
function Notes({ book, part, api }) {
  const list = (part.comments || []), open = list.filter((c) => !c.done), shut = list.length - open.length, article = book.form === 'article';
  return html`${list.length > 0 && html`<h3>留言</h3><ul class="wr-cm">${[...open, ...list.filter((c) => c.done)].map((c) => html`<li key=${c.id} class=${c.done ? 'is-done' : ''}><button type="button" class="wr-cm-q" onClick=${() => api?.()?.scrollTo(c.b)}>${c.quote || '這一段'}</button><p>${c.text}</p><footer><button type="button" onClick=${() => saveComment(part.id, c.id, { done: !c.done })}>${c.done ? '重新打開' : '處理好了'}</button><button type="button" onClick=${() => dropComment(part.id, c.id)}>刪除</button></footer></li>`)}</ul>${shut > 0 && !open.length ? html`<p class="wr-quiet">都處理好了。</p>` : ''}`}
    ${!article && html`<${Field} label="這一章的筆記"><${Area} rows=${3} value=${part.memo || ''} onInput=${(memo) => store.update(part.id, { memo }, { label: '寫筆記', merge: 'memo:' + part.id })} placeholder="要發生什麼、要記得改什麼" /></${Field}>`}
    <${Field} label=${article ? '筆記' : '整本的筆記'}><${Area} rows=${5} value=${book.notes || ''} onInput=${(notes) => store.update(book.id, { notes }, { label: '寫筆記', merge: 'notes:' + book.id })} placeholder="靈感、設定、想查的資料" /></${Field}>`;
}
// ── 前情：前面幾章的摘要，加上一章最後一段 ──
function Before({ book, part }) {
  const rows = chaptersOf(book.id), i = rows.findIndex((r) => r.part.id === part.id), list = rows.slice(0, i).map((r) => r.part), prev = list[list.length - 1], parts = partsOf(book.id);
  const fill = async (p) => { const { summarize } = await import('../../text/summary.mjs'), said = summarize(textOf([...p.blocks, ...childrenOf(parts, p.id).flatMap((x) => x.blocks)]), { mode: 'short', max: 2 }).text; const t = await prompt({ title: `「${partName(book, p, parts)}」發生什麼事`, value: p.line || said, multiline: true }); if (t !== null) store.update(p.id, { line: t.trim() }, { label: '改摘要' }); };
  if (!list.length) return html`<p class="wr-quiet">這是第一章。</p>`;
  return html`${prev && lastLine(prev, 160) && html`<h3>上一章停在</h3><blockquote class="wr-last">${lastLine(prev, 160)}</blockquote>`}<h3>前面發生的事</h3><ol class="wr-bf">${list.map((p) => html`<li key=${p.id}><button type="button" onClick=${() => fill(p)}><b>${partName(book, p, parts)}</b><small class=${p.line ? '' : 'is-none'}>${p.line || '還沒有摘要，點一下寫一句'}</small></button></li>`)}</ol>`;
}
const Refs = ({ book, api }) => html`<${RefList} book=${book} api=${api} small />`;
