// 模板工廠：自己的和現成的模板。卡片直接畫出裡面的內容，看得出用了會得到什麼。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { kindInfo, titleOf, iconOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Chip, Field, Input, DateField, List, Row, Empty, Search, cx, sheet, menu, toast, prompt, download, pickFiles, pickIcon, pickObject, usePress } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { blocksToText } from '../../fmt/blocks.mjs';
import { CAN, canMake, inside, blanks, saveAs, use, nameIn, sumOf, AUTO, siblings, mine, goOf, packOf, readPack, addPack } from './data.mjs';
import { ready, build } from './packs.mjs';

// 縮小的樣子：筆記畫出標題和每一行、專案畫出待辦、其他列出名字
const linesOf = (bs = [], out = []) => { for (const b of bs) { if (out.length > 9) break; if (b.type === 'columns') { b.cols.forEach((c) => linesOf(c.blocks, out)); continue; } if (b.type === 'table') { out.push(['t', b.rows[0]?.map((c) => (typeof c === 'string' ? c : blocksToText([{ type: 'paragraph', content: c }]))).join('　')]); continue; } const t = blocksToText([b]).replace(/[*_`#>|]/g, '').trim(); out.push([b.type === 'heading' ? 'h' : b.type === 'checkbox' ? 'c' : b.type === 'bullet' || b.type === 'numbered' ? 'b' : 'p', t]); } return out; };
function Mini({ t }) {
  const root = t.items.find((o) => o.id === t.root), rest = t.items.filter((o) => o !== root), show = (s) => String(s || '').replace(/\{\{\s*([^{}|]+?)\s*(?:\|([^{}]*))?\}\}/g, (m, a, b) => (AUTO[a] ? AUTO[a](today()) : b || a)), flat = siblings(t);
  const rows = root.kind === 'note' ? linesOf(root.blocks).filter((x) => x[1] || x[0] !== 'p') : (rest.length ? (root.kind === 'folder' || root.kind === 'project' ? rest : t.items) : t.items).slice(0, 7).map((o) => [o.kind === 'task' ? 'c' : 'i', o.title || kindInfo(o.kind).name, o.kind === 'folder' ? 'folder' : iconOf(o)]);
  return html`<div class="tp-mini" aria-hidden="true"><b>${flat ? t.title : show(root.title || t.title)}</b>${rows.map(([k, s, i], n) => html`<p key=${n} class=${'is-' + k}>${k === 'i' ? html`<${Icon} n=${i} />` : k === 'c' || k === 'b' ? html`<i />` : null}<span>${show(s)}</span></p>`)}</div>`;
}
const own = (t) => !t.ready;
export function tplMenu(t) {
  return [{ label: '改名字', icon: 'pencil-simple', run: async () => { const n = await prompt({ title: '改名字', value: t.title }); if (n?.trim()) store.update(t.id, { title: n.trim() }, { label: '改模板名字' }); } }, { label: '改說明', icon: 'text-t', run: async () => { const n = await prompt({ title: '一句話說明', value: t.desc }); if (n != null) store.update(t.id, { desc: n.trim() }, { label: '改模板說明' }); } }, { label: '換圖示', icon: 'smile', run: async () => { const i = await pickIcon(null, t.icon); if (i !== undefined) store.update(t.id, { icon: i }, { label: '換模板圖示' }); } }, { label: '存成檔案', icon: 'export', run: () => download(packOf([t]), `${t.title}.chizu-template.json`, 'application/json') }, '-', { label: '移到垃圾桶', icon: 'trash', danger: true, run: () => { store.remove(t.id, { label: `刪除模板「${t.title}」` }); toast(`模板「${t.title}」移到垃圾桶了`, { undo: true, icon: 'trash' }); } }];
}
function Card({ t, open }) {
  const press = usePress(own(t) ? (at) => menu(at, tplMenu(t), { title: t.title }) : undefined);
  return html`<article class="tp-card" ...${press}><button type="button" class="tp-open" aria-label=${`看模板「${t.title}」`} onClick=${() => open(t)}><${Mini} t=${t} /><span class="tp-name"><b>${t.title}</b><small>${sumOf(t)}${t.uses ? `・用過 ${t.uses} 次` : ''}</small></span></button>${own(t) && html`<${IconBtn} n="dots-three" size="s" label=${`「${t.title}」的更多動作`} onClick=${(e) => menu(e.currentTarget, tplMenu(t), { title: t.title })} />`}</article>`;
}
export default function Templates({ query }) {
  const pane = usePane(), my = mine(), [g, setG] = useState(null), [q, setQ] = useState(''), of = query.of || null, hit = (t) => (!of || t.of === of || own(t) === false) && (!q || (t.title + (t.desc || '')).toLowerCase().includes(q.trim().toLowerCase())), list = ready(), gs = [...new Set(list.map((d) => d.group))], shown = list.filter((d) => !g || d.group === g).map(build).filter(hit), mineShown = my.filter(hit);
  const open = (t) => openUse(t, pane), bring = async () => { const f = (await pickFiles({ accept: '.json,application/json' }))?.[0]; if (!f) return; try { const l = readPack(await f.text()); if (!l.length) throw new Error('裡面沒有可以用的模板。'); addPack(l); toast(`加進了 ${l.length} 個模板`, { undo: true }); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  const make = async () => { const o = await pickObject([...CAN], { title: '把什麼存成模板' }); if (o) openSave(store.peek(o.id)); };
  return html`<${Page} title="模板工廠" actions=${html`<${Btn} icon="plus" onClick=${make}>做一個</${Btn}>`} more=${() => [{ label: '從檔案加進來', icon: 'upload', run: bring }, my.length > 0 && { label: '全部存成檔案', icon: 'export', run: () => download(packOf(my), '芝芝模板.chizu-template.json', 'application/json') }]} tabs=${my.length + list.length > 12 && html`<${Search} placeholder="找模板" value=${q} onInput=${setQ} />`}>
    ${(my.length > 0 || !q) && html`<section class="tp-sec"><h2>自己的</h2>${mineShown.length ? html`<div class="tp-grid">${mineShown.map((t) => html`<${Card} key=${t.id} t=${t} open=${open} />`)}</div>` : q ? html`<p class="cz-dim">沒有找到。</p>` : html`<div class="tp-none"><${Chizu} pose="carry" size=${96} /><p>常常重做的筆記、專案、資料夾，存一次，之後拿來就用。<br />在任何東西的「⋯」裡選「存成模板」。</p></div>`}</section>`}
    <section class="tp-sec"><h2>現成的</h2><div class="cz-chips tp-chips">${[null, ...gs].map((x) => html`<${Chip} key=${x || 'all'} on=${g === x} onClick=${() => setG(x)}>${x || '全部'}</${Chip}>`)}</div>${shown.length ? html`<div class="tp-grid">${shown.map((t) => html`<${Card} key=${t.id} t=${t} open=${open} />`)}</div>` : html`<${Empty} icon="stamp" title=${`沒有「${q}」的模板`} action=${html`<${Btn} onClick=${() => { setQ(''); setG(null); }}>看全部</${Btn}>`} />`}</section></${Page}>`;
}

export const openUse = (t, pane) => sheet(({ close }) => html`<${Use} t=${t} pane=${pane} close=${close} />`, { title: t.title, size: 'm', center: true, sub: t.desc || undefined });
function Use({ t, pane, close }) {
  const bs = blanks(t.items), [v, set] = useState(() => Object.fromEntries(bs.map((b) => [b.name, '']))), [date, setDate] = useState(today()), name = nameIn(t, v, date), [title, setT] = useState(null), many = t.items.length > 1;
  const go = () => { const o = use(t, { title: title?.trim() && title !== name ? title.trim() : undefined, date: t.base ? date : undefined, values: v }); close(); const h = o && goOf(o), all = o && siblings(t); toast(many ? `做好了：${sumOf(t)}` : `「${titleOf(o)}」做好了`, { undo: true }); if (h) pane.go(all ? h.replace(/\/[^/]+$/, '') : h); };
  return html`<form class="tp-use" onSubmit=${(e) => { e.preventDefault(); go(); }}><div class="tp-look">${many && !siblings(t) ? html`<ul>${t.items.slice(0, 40).map((o) => html`<li key=${o.id}><${Icon} n=${iconOf(o)} /><span>${nameIn({ items: [o], root: o.id }, v, date) || kindInfo(o.kind).name}</span></li>`)}</ul>` : html`<${Mini} t=${t} />`}</div>
    <div class="cz-form">${bs.map((b, i) => html`<${Field} key=${b.name} label=${b.name}><${Input} value=${v[b.name]} onInput=${(x) => set((o) => ({ ...o, [b.name]: x }))} placeholder=${b.def || ''} aria-label=${b.name} auto=${i === 0} /></${Field}>`)}${!siblings(t) && html`<${Field} label="名字"><${Input} value=${title ?? name} onInput=${setT} aria-label="名字" /></${Field}>`}${t.base && html`<${Field} label="從哪天開始" hint="裡面的日期會跟著往後推"><${DateField} value=${date} label="從哪天開始" onChange=${(d) => d && setDate(d)} /></${Field}>`}<${Btn} type="submit" kind="primary" block>用這個模板</${Btn}></div></form>`;
}
export const openSave = (o) => sheet(({ close }) => html`<${Save} o=${o} close=${close} />`, { title: '存成模板', size: 's', center: true });
function Save({ o, close }) {
  const kids = inside(o), old = store.peek(o.fromTemplate), can = old?.kind === 'template' && !old.deletedAt, [title, setT] = useState(titleOf(o)), [desc, setD] = useState(''), [all, setAll] = useState(true), bs = blanks(all ? [o, ...kids] : [o]);
  const save = (id) => { const t = saveAs(o, { title: id ? old.title : title.trim(), desc: id ? old.desc : desc.trim(), deep: all, id }); close(); toast(id ? `模板「${t.title}」更新了` : `存成模板「${t.title}」了`, { undo: true, icon: 'stamp' }); };
  return html`<form class="cz-form" onSubmit=${(e) => { e.preventDefault(); if (title.trim()) save(); }}><${Field} label="模板的名字"><${Input} value=${title} onInput=${setT} aria-label="模板的名字" auto /></${Field}><${Field} label="說明"><${Input} value=${desc} onInput=${setD} aria-label="說明" placeholder="什麼時候會用到" /></${Field}>${kids.length > 0 && html`<${List}><${Row} title=${`連裡面的 ${kids.length} 樣一起存`} sub="勾過的會變回沒勾" end=${html`<${Chip} icon=${all ? 'check' : undefined} on=${all} onClick=${() => setAll(!all)}>${all ? '一起存' : '不要'}</${Chip}>`} /></${List}>`}<p class="cz-dim">${bs.length ? `用的時候會問：${bs.map((b) => b.name).join('、')}` : '想每次問的地方，先在內容裡寫成 {{課名}} 這樣再存。{{日期}} 會自動填。'}</p><div class="tp-foot">${can && html`<${Btn} onClick=${() => save(old.id)}>更新「${old.title}」</${Btn}>`}<${Btn} type="submit" kind="primary" class=${cx(!can && 'is-block')} disabled=${!title.trim()}>${can ? '另存一個新的' : '存起來'}</${Btn}></div></form>`;
}
export { canMake };
