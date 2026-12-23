// 參考資料：加來源、在文章裡插入引用、換格式（整篇一起換）、匯入 BibTeX 與 RIS。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Btn, IconBtn, Icon, Input, Field, Options, Seg, menu, prompt, toast, sheet, copyText, Md } from '../../core/ui.mjs';
import { today } from '../../core/time.mjs';
import { saveIn, dropIn, partsOf } from './data.mjs';
import { REF_TYPES, CITE_STYLES, readAuthors, formatRef, citeText, citeLabel, citedIds, restyle, sortRefs, readRefs, fromSource } from './cite.mjs';

const typeOf = (id) => REF_TYPES.find((t) => t.id === id) || REF_TYPES[0];
function RefForm({ book, item, close }) {
  const [d, set] = useState({ type: 'book', title: '', year: '', source: '', vol: '', issue: '', pages: '', url: '', doi: '', visited: '', ...item, authors: (item?.authors || []).join('；') }), put = (k) => (v) => set((x) => ({ ...x, [k]: v })), t = typeOf(d.type), web = d.type === 'web' || d.type === 'news';
  const save = () => { if (!d.title.trim()) return toast('先寫標題'); saveIn(book, 'refs', { ...d, title: d.title.trim(), authors: readAuthors(d.authors), visited: web && d.url ? d.visited || today() : d.visited }, item?.id ? '修改來源' : '加來源'); return close(true); };
  return html`<div class="cz-form"><${Field} label="種類"><${Options} label="種類" cols=${3} value=${d.type} onChange=${put('type')} options=${REF_TYPES.map((x) => ({ v: x.id, label: x.name, icon: x.icon }))} /></${Field}>
    <${Field} label="標題"><${Input} auto value=${d.title} onInput=${put('title')} /></${Field}><${Field} label="作者" hint="好幾位用分號隔開。英文名寫成 Smith, John"><${Input} value=${d.authors} onInput=${put('authors')} /></${Field}>
    <div class="cz-form-2"><${Field} label="年份"><${Input} inputmode="numeric" value=${d.year} onInput=${put('year')} /></${Field}><${Field} label=${t.source}><${Input} value=${d.source} onInput=${put('source')} /></${Field}></div>
    ${d.type === 'paper' && html`<div class="wr-3"><${Field} label="卷"><${Input} value=${d.vol} onInput=${put('vol')} /></${Field}><${Field} label="期"><${Input} value=${d.issue} onInput=${put('issue')} /></${Field}><${Field} label="頁"><${Input} value=${d.pages} onInput=${put('pages')} placeholder="12–30" /></${Field}></div><${Field} label="DOI"><${Input} value=${d.doi} onInput=${put('doi')} placeholder="10.xxxx/…" /></${Field}>`}
    <${Field} label="網址"><${Input} type="url" value=${d.url} onInput=${put('url')} placeholder="https://" /></${Field}><${Btn} kind="primary" size="l" block onClick=${save}>${item?.id ? '存起來' : '加進來'}</${Btn}></div>`;
}
export const openRef = (book, item) => sheet(({ close }) => html`<${RefForm} book=${book} item=${item} close=${close} />`, { title: item?.id ? '來源' : '加來源', size: 's' }).done;
export async function importRefs(book) {
  const t = await prompt({ title: '匯入來源', text: '貼上 BibTeX 或 RIS，圖書館與論文網站的「引用」按鈕都有。', multiline: true, placeholder: '@article{…', ok: '匯入' }); if (!t?.trim()) return; const list = readRefs(t); if (!list.length) { toast('看不出來是 BibTeX 或 RIS', { tone: 'warn' }); return; }
  store.update(book.id, { refs: [...(store.peek(book.id).refs || []), ...list] }, { label: '匯入來源' }); toast(`加了 ${list.length} 筆`, { undo: true });
}
const inLibrary = (book) => { const have = new Set((book.refs || []).map((r) => r.from)); return store.all('source').filter((s) => !have.has(s.id)); };
function FromResearch({ book, close }) {
  const [all] = useState(() => inLibrary(book).map((s) => ({ s, r: fromSource(s) }))), [q, setQ] = useState(''), [on, setOn] = useState(new Set()), w = q.trim().toLowerCase(), list = all.filter(({ r }) => !w || [r.title, r.source, ...r.authors].join(' ').toLowerCase().includes(w)).slice(0, 80);
  const flip = (id) => setOn((x) => { const n = new Set(x); if (!n.delete(id)) n.add(id); return n; }), add = () => { const picked = all.filter(({ s }) => on.has(s.id)).map(({ r }) => r); store.update(book.id, { refs: [...(store.peek(book.id).refs || []), ...picked] }, { label: '從研究室加來源' }); toast(`加了 ${picked.length} 筆`, { undo: true }); close(true); };
  return html`<div class="cz-form">${all.length > 6 && html`<${Input} icon="search" value=${q} onInput=${setQ} placeholder="找標題或作者" label="找來源" />`}
    <ul class="wr-rf is-pick">${list.map(({ s, r }) => html`<li key=${s.id} class=${on.has(s.id) ? 'is-on' : ''}><button type="button" aria-pressed=${on.has(s.id)} onClick=${() => flip(s.id)}><${Icon} n=${on.has(s.id) ? 'check' : typeOf(r.type).icon} /><span>${r.title}<small>${[r.authors.slice(0, 3).join('、'), r.year, r.source].filter(Boolean).join('・')}</small></span></button></li>`)}</ul>${!list.length && html`<p class="wr-quiet">找不到「${q}」。</p>`}
    <${Btn} kind="primary" size="l" block disabled=${!on.size} onClick=${add}>${on.size ? `加 ${on.size} 筆` : '先選來源'}</${Btn}></div>`;
}
export const openResearch = (book) => sheet(({ close }) => html`<${FromResearch} book=${book} close=${close} />`, { title: '從研究室挑', size: 's' }).done;
/** 換格式：文章裡已經插入的引用全部一起換 */
export function setCiteStyle(book, style) { store.tx('換引用格式', () => { store.update(book.id, { citeStyle: style }); for (const p of partsOf(book.id)) { const blocks = restyle(p.blocks, store.peek(book.id).refs || [], style); if (blocks !== p.blocks) store.update(p.id, { blocks }); } }); }
export function RefList({ book, api, small }) {
  const list = sortRefs(book.refs || []), style = book.citeStyle || 'apa', used = new Set(partsOf(book.id).flatMap((p) => citedIds(p.blocks)));
  const insert = async (r, page) => { const a = api?.(); if (!a?.surface?.sel) return toast('把游標放在要引用的地方'); a.surface.root.focus({ preventScroll: true }); a.surface.select(a.surface.sel); a.insertText(citeText(r, style, page || '')); return toast(`放好了 ${citeLabel(r, style, page || '')}`, { undo: false }); };
  const more = (e, r) => menu(e, [api && { label: '插入並寫頁碼', icon: 'quote', run: async () => { const p = await prompt({ title: '第幾頁', placeholder: '12 或 12–15' }); if (p !== null) insert(r, p.trim()); } }, { label: '修改', icon: 'pencil', run: () => openRef(book, r) }, { label: '複製書目', icon: 'copy', run: () => copyText(formatRef(r, style).replace(/\*/g, '')) }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => { dropIn(book, 'refs', r.id, '刪除來源'); toast(used.has(r.id) ? '刪掉了，文章裡的引用文字還在' : '刪掉了', { undo: true }); } }].filter(Boolean));
  return html`<div class="wr-refs"><${Field} label="引用格式"><${small ? Seg : Options} block label="引用格式" cols=${3} value=${style} onChange=${(v) => setCiteStyle(book, v)} options=${CITE_STYLES.map((s) => ({ v: s.id, label: s.name, ...(!small && { sub: s.sub }) }))} /></${Field}>
    ${list.length ? html`<ul class="wr-rf">${list.map((r) => html`<li key=${r.id}><button type="button" onClick=${() => (api ? insert(r) : openRef(book, r))} title=${api ? '插入到游標的地方' : '修改'}><${Icon} n=${typeOf(r.type).icon} /><span><${Md} text=${formatRef(r, style)} />${used.has(r.id) && html`<em>用了</em>`}</span></button><${IconBtn} n="ellipsis" size="s" label=${`「${r.title}」的選單`} onClick=${(e) => more(e.currentTarget, r)} /></li>`)}</ul>` : html`<p class="wr-quiet">加了來源之後，點一下就會在游標的地方放上引用，書目會自動列在最後面。</p>`}
    <div class="wr-sd-a"><${Btn} icon="plus" onClick=${() => openRef(book)}>加來源</${Btn}>${inLibrary(book).length > 0 && html`<${Btn} icon="flask" onClick=${() => openResearch(book)}>從研究室挑</${Btn}>`}<${Btn} kind="plain" onClick=${() => importRefs(book)}>貼上 BibTeX</${Btn}></div></div>`;
}
