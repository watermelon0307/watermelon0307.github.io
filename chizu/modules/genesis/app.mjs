// 做好的應用：首頁（一張一張的卡片，每張可以看不同的資料）＋每份資料一個分頁。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, iconOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { inNav, toggleNav } from '../../core/entries.mjs';
import { shortId } from '../../core/id.mjs';
import { today } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Input, Chip, Empty, Skeleton, Toggle, Field, menu, sheet, popover, prompt, pickIcon, pickColor, objectMenu, download, toast, usePress, useSort, moveIn, justDragged, loadCSS, cx } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { TableBody, One } from '../database/view.mjs';
import * as D from '../database/data.mjs';
import * as G from './plan.mjs';

loadCSS(new URL('../database/style.css', import.meta.url).href);
let V = null, wait = null; const load = () => (wait ||= Promise.all([import('../../views/index.mjs'), import('../../views/dashboard.mjs')]).then(([v, d]) => (V = { ...v, ...d })));
const useV = () => { const [, set] = useState(0); useEffect(() => { let on = true; if (!V) load().then(() => on && set(1)); return () => { on = false; }; }, []); return V; };
const rename = async (o, title) => { const t = await prompt({ title, value: titleOf(o) }); if (t?.trim()) store.update(o.id, { title: t.trim().slice(0, 24) }, { label: '改名' }); };

export function appMenu(a, pane) {
  return [{ label: '改名', icon: 'pencil', run: () => rename(a, '改名') }, { label: '圖示', icon: 'shapes', run: async () => { const i = await pickIcon(document.querySelector('.gn-app .db-t button') || document.body, a.icon); if (i !== undefined) store.update(a.id, { icon: i }, { label: '換圖示' }); } }, { label: '顏色', icon: 'palette', run: async () => { const c = await pickColor(document.querySelector('.gn-app .db-t button') || document.body, a.color); if (c) store.update(a.id, { color: c }, { label: '換顏色' }); } }, { label: '用說的改', icon: 'wand-sparkles', run: () => openChange(a.id) }, { label:'版本與工具權限', icon:'history', run:()=>import('./controls.mjs').then(m=>m.controls(a.id)) }, { label: '匯出離線試用版', icon:'code',hint:'HTML 程式碼，不含個人資料',run:()=>import('./trial.mjs').then(m=>m.exportTrial(a.id)) }, { label: '分享設計', icon: 'share-2', hint: '只有欄位和版面，不含資料', run: () => download(new Blob([G.toFile(a.id)], { type: 'application/json' }), `${titleOf(a)}.json`) }, '-',
    { label: inNav('o:' + a.id) ? '從側邊欄拿掉' : '釘到側邊欄', icon: 'push-pin', run: () => { toggleNav('o:' + a.id); toast(inNav('o:' + a.id) ? '釘到側邊欄了' : '從側邊欄拿掉了'); } }, { label: '再做一個', icon: 'copy', hint: '一樣的設計，空的', run: async () => { const design={ ...G.clean(G.planOf(a.id)), title: titleOf(a).slice(0, 14) + ' 2' }; try{await (await import('./trial.mjs')).preflight(design);}catch(e){toast(e.message,{tone:'bad'});return;}const id = G.build(design); pane?.go('#/genesis/' + id); toast('做好了', { undo: true }); } }, '-', ...objectMenu(a, { hide: ['open', 'rename', 'pin', 'tags', 'link', 'copy', 'template', 'dup', 'remove'] }), '-', { label: '丟掉應用', icon: 'trash', danger: true, run: () => openDrop(a, pane) }];
}
const openDrop = (a, pane) => sheet(({ close }) => html`<${Drop} a=${a} close=${close} gone=${() => { close(); pane?.go('#/genesis', { replace: true }); toast('移到垃圾桶', { undo: true, icon: 'trash' }); }} />`, { title: `丟掉「${titleOf(a)}」`, size: 's' });
function Drop({ a, close, gone }) { const [keep, set] = useState(false), n = G.tablesOf(a).reduce((s, c) => s + D.rows(c.id).length, 0); return html`<div class="cz-form"><p>${keep ? `${n} 筆資料會留在「資料庫」。` : n ? `裡面的 ${n} 筆資料會一起到垃圾桶。` : '應用會到垃圾桶。'}</p>${n > 0 && html`<${Field} label="留下資料" row><${Toggle} on=${keep} label="留下資料" onChange=${set} /></${Field}>`}<footer class="gn-ft"><span class="sp" /><${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="danger" onClick=${() => { G.drop(a.id, { keep }); gone(); }}>丟掉</${Btn}></footer></div>`; }

export function AppPage({ app, cid, rid }) {
  const pane = usePane(), l = G.tablesOf(app), c = l.find((x) => x.id === cid) || null, r = c && rid ? store.get(rid) : null, base = '#/genesis/' + app.id, to = (id) => pane.go(id ? base + '/' + id : base), n = l.reduce((s, x) => s + D.rows(x.id).length, 0);
  usePlace({ title: `應用「${titleOf(app)}」`, ids: c ? [c.id] : l.map((x) => x.id), text: () => (c ? [c] : l).map((x) => `${titleOf(x)}（欄位：${x.fields.map((f) => f.name).join('、')}）\n` + D.rows(x.id).slice(0, 40).map((o) => '- ' + Object.entries(D.plain(x.id, o)).map(([k, v]) => `${k}：${v}`).join('；')).join('\n')).join('\n\n') });
  if (r && !r.deletedAt) return html`<${One} key=${r.id} c=${c} id=${r.id} base=${base + '/' + c.id} />`;
  const title = html`<span class=${'db-t t-' + (app.color || 'cheese')}><button type="button" aria-label="換圖示" onClick=${async (e) => { const i = await pickIcon(e.currentTarget, app.icon); if (i !== undefined) store.update(app.id, { icon: i }, { label: '換圖示' }); }}><${Icon} n=${iconOf(app)} /></button><h1>${titleOf(app)}</h1></span>`;
  return html`<${Page} class="gn gn-app" wide title=${title} back=${() => pane.go('#/genesis')} more=${() => appMenu(app, pane)} tabs=${html`<${Tabs} app=${app} l=${l} at=${c?.id} to=${to} />`}>${c ? html`<${TableBody} key=${c.id} c=${c} go=${(id) => pane.go(`${base}/${c.id}/${id}`)} />` : html`<${Home} app=${app} l=${l} n=${n} to=${to} base=${base} />`}</${Page}>`;
}
function Tabs({ app, l, at, to }) {
  const add = async () => { const t = await prompt({ title: '加一頁', placeholder: '例如：花費，要有金額、日期', ok: '加入' }); if (!t?.trim()) return; const c = G.readChange(app, '加一頁：' + t); if (c?.table) to(G.addTable(app.id, c.table)); };
  return html`<div class="gn-tabs" role="tablist"><button type="button" role="tab" aria-selected=${!at} onClick=${() => to(null)}>首頁</button>${l.map((c, i) => html`<${Tab} key=${c.id} app=${app} c=${c} i=${i} n=${l.length} on=${at === c.id} to=${to} />`)}<${IconBtn} n="plus" size="s" label="加一頁" onClick=${add} /></div>`;
}
function Tab({ app, c, i, n, on, to }) {
  const move = (d) => store.update(app.id, { tables: moveIn((app.tables || []).map((id) => ({ id })), c.id, i + d).map((x) => x.id) }, { label: '換順序' });
  const items = () => [{ label: '改名', icon: 'pencil', run: () => rename(c, '改名') }, { label: '欄位', icon: 'columns-3', run: async () => (await import('../database/new.mjs')).openFields(c.id) }, { label: '匯入表格', icon: 'upload', hint: 'CSV、Excel、JSON', run: async () => (await import('../database/new.mjs')).importInto(c.id) }, '-', { label: '往前移', icon: 'arrow-left', disabled: !i, run: () => move(-1) }, { label: '往後移', icon: 'arrow-right', disabled: i === n - 1, run: () => move(1) }, '-', { label: '丟掉這一頁', icon: 'trash', danger: true, disabled: n < 2, run: () => { const rows = D.rows(c.id); store.remove([c.id, ...rows.map((r) => r.id)], { label: `丟掉「${titleOf(c)}」` }); if (on) to(null); toast('移到垃圾桶', { undo: true, icon: 'trash' }); } }];
  const press = usePress((at) => menu(at, items(), { title: titleOf(c) }), () => to(c.id)); return html`<button type="button" role="tab" aria-selected=${on} ...${press}>${titleOf(c)}</button>${on && html`<${IconBtn} n="chevron-down" size="s" label=${`「${titleOf(c)}」這一頁的選項`} onClick=${(e) => menu(e.currentTarget, items(), { title: titleOf(c) })} />`}`;
}

// ── 首頁 ──
// 一列 12 格：放不下就換列，空出來的分給那一列的最後一張，不會缺一角
function spans(cards, slim) { const w = slim ? { s: 6, m: 12, l: 12 } : { s: 3, m: 6, l: 12 }, out = []; let left = 12; cards.forEach((c, i) => { const n = w[c.w] || w.m; if (n > left) { out[i - 1] += left; left = 12; } out.push(n); left -= n; if (!left) left = 12; }); if (left < 12) out[out.length - 1] += left; return out; }
const nameOf = (s, c) => (c.type === 'add' ? c.title || `加${s.name}` : V.nameOf(s, c));
function Home({ app, l, n, to, base }) {
  const pane = usePane(), v = useV(), r = useRef(), [fresh, setFresh] = useState(null), all = G.cardsOf(app), src = new Map(l.map((c) => [c.id, v?.collectionSource(c.id)])), save = (cards, label = '改首頁') => store.update(app.id, { cards }, { label, merge: 'gn' + app.id }), put = (c) => save(store.peek(app.id).cards.map((x) => (x.id === c.id ? c : x)));
  useSort(r, { onSort: ({ id, index }) => { const seen = all.filter(show), to = seen[index]; save(moveIn(all, id, to ? all.indexOf(to) : all.length - 1)); }, handle: '.vw-dh' }); if (!v) return html`<${Skeleton} lines=${5} />`;
  const open = (c, o) => (pane.size === 'narrow' ? pane.go(`${base}/${c}/${o.id}`) : v.peek(o.id)), first = l[0], rows = (id) => src.get(id).items, show = (c) => c.id === fresh || c.type === 'add' || (n > 0 && (c.type === 'stat' || rows(c.of).length > 0)), cards = all.filter(show);   // 沒有資料的圖表和清單先不佔位子
  const edit = (c, at) => popover(at, () => (c.type === 'add' ? html`<${EditAdd} s=${v.collectionSource(c.of)} c=${c} put=${put} />` : html`<${v.Edit} source=${v.collectionSource(c.of)} c=${c} put=${put} />`), { width: 340 }), more = (c, i, at) => menu(at, [{ label: '改這張', icon: 'pencil', run: () => setTimeout(() => edit(c, at), 30) }, { label: `看「${src.get(c.of).name}」`, icon: iconOf(store.peek(c.of)), run: () => to(c.of) }, '-', { label: '往前移', icon: 'arrow-left', disabled: !i, run: () => save(moveIn(all, c.id, all.indexOf(cards[i - 1]))) }, { label: '往後移', icon: 'arrow-right', disabled: i === cards.length - 1, run: () => save(moveIn(all, c.id, all.indexOf(cards[i + 1]))) }, '-', { label: '拿掉', icon: 'trash-2', danger: true, run: () => { save(all.filter((x) => x !== c), '拿掉卡片'); toast('拿掉了', { undo: true }); } }], { title: nameOf(src.get(c.of), c) });
  const push = (type, of, at) => { const s = src.get(of), id = 'c' + shortId(), g = s.fields.find((f) => ['status', 'select'].includes(f.type)) || s.fields.find((f) => f.type === 'date'); save([...all, { id, of, type, w: type === 'stat' ? 's' : 'm', fn: 'count', ...(type === 'chart' && { group: g?.id, chart: g?.type === 'date' ? 'bar' : 'hbar', unit: 'month' }), ...(type === 'list' && { n: 5 }), ...(type === 'add' && { fields: s.fields.filter((f) => f.id !== 'title' && v.editable(f) && !['longtext', 'file'].includes(f.type)).slice(0, 3).map((f) => f.id) }) }], '加卡片'); setFresh(id); setTimeout(() => { const el = r.current?.querySelector(`[data-id="${id}"]`); el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); edit({ ...store.peek(app.id).cards.find((x) => x.id === id) }, el?.querySelector('.cz-ib') || at); }, 140); };
  const add = (e) => { const at = e.currentTarget, kinds = (of) => [['快速記', 'plus', 'add'], ['數字', 'hash', 'stat'], ['圖表', 'chart-column', 'chart'], ['清單', 'list', 'list']].map(([label, icon, t]) => ({ label, icon, run: () => push(t, of, at) })); menu(at, l.length > 1 ? l.map((c) => ({ label: titleOf(c), icon: iconOf(c), sub: kinds(c.id) })) : kinds(first.id)); };
  if (!first) return html`<${Empty} icon="database" title="這個應用還沒有內容" text="按上面的＋加一頁。" />`;
  const none = !rows(first.id).length && !cards.some((c) => c.type === 'add' && c.of === first.id), seen = none && !n ? cards.filter((c) => c.id === fresh) : cards, sp = spans(seen, pane.width < 640);
  return html`${none && html`<${Empty} small=${n > 0} icon=${iconOf(app)} title=${`先放第一個${titleOf(first)}`} action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => open(first.id, src.get(first.id).create({}))}>新增${titleOf(first)}</${Btn}>`} />`}
    <div class="vw-dash"><div class="vw-dg" ref=${r} data-list="g" data-axis="grid">${seen.map((c, i) => { const s = src.get(c.of), f = c.open && v.doneField(s), items = f ? s.items.filter((o) => !v.isDone(s, o, f)) : s.items; return html`<section key=${c.id} data-id=${c.id} style=${{ gridColumn: `span ${sp[i]}` }} class=${cx('vw-dc', 'is-' + c.type, 'w-' + (c.w || 'm'))}><header><h4 class="vw-dh">${nameOf(s, c)}</h4><${IconBtn} n="ellipsis" size="s" label=${`「${nameOf(s, c)}」的選項`} onClick=${(e) => !justDragged() && more(c, i, e.currentTarget)} /></header>${c.type === 'add' ? html`<${Quick} s=${s} c=${c} />` : html`<${v.CardBody} source=${s} c=${c} items=${items} open=${(o) => open(c.of, o)} />`}</section>`; })}</div>${!(none && !n) && html`<div class="vw-row vw-da"><${Btn} size="s" kind="plain" icon="plus" onClick=${add}>加一張</${Btn}></div>`}</div>`;
}
// 快速記一筆：標題一格，下面幾個常填的。沒填的先空著，之後再補
function Quick({ s, c }) {
  const [t, setT] = useState(''), [val, set] = useState({}), main = s.field('title'), f = (c.fields || []).map((id) => s.field(id)).filter((x) => x && V.editable(x)), ok = t.trim() || Object.values(val).some((x) => !V.isEmpty(x)), go = () => { if (!ok) return; s.create(val, { title: t.trim() }); setT(''); set({}); toast('記好了', { undo: true, icon: 'check' }); };
  if (s.readonly) return html`<p class="vw-none">這一頁鎖定了</p>`;
  return html`<form class="gn-q" onSubmit=${(e) => { e.preventDefault(); document.activeElement?.blur?.(); setTimeout(go, 0); }}><${Input} value=${t} onInput=${setT} placeholder=${main.name} aria-label=${main.name} />${f.map((x) => html`<div key=${x.id} class="gn-qf"><span>${x.name}</span><${V.Cell} field=${x} value=${x.id in val ? val[x.id] : x.default === 'now' ? (x.type === 'date' ? today() : undefined) : x.default} item=${{ id: 'new', props: val }} source=${s} onChange=${(y) => set((o) => ({ ...o, [x.id]: y }))} /></div>`)}<${Btn} kind="primary" size="s" type="submit" disabled=${!ok}>記下來</${Btn}></form>`;
}
function EditAdd({ s, c: c0, put }) {
  const [c, set] = useState(c0), up = (p) => { const n = { ...c, ...p }; set(n); put(n); }, l = s.fields.filter((f) => f.id !== 'title' && V.editable(f)), on = c.fields || [];
  return html`<div class="vw-box"><h3>這張卡片</h3><${Input} value=${c.title || ''} placeholder=${`加${s.name}`} aria-label="標題" onInput=${(title) => up({ title })} /><p class="cz-dim">要填哪些</p><div class="cz-chips">${l.map((f) => html`<${Chip} key=${f.id} on=${on.includes(f.id)} onClick=${() => up({ fields: on.includes(f.id) ? on.filter((x) => x !== f.id) : [...on, f.id] })}>${f.name}</${Chip}>`)}</div></div>`;
}

// ── 用說的改：先列出會多什麼，按了才動 ──
export const openChange = (id, at) => sheet(({ close }) => html`<${Change} id=${id} at=${at} close=${close} />`, { title: '用說的改', size: 's' });
function Change({ id, at, close }) {
  const app = store.get(id), [t, set] = useState(''), c = t.trim() ? G.readChange(app, t, at) : null, say = c && [c.rename && `改名為「${c.rename}」`, c.table && `加一頁「${c.table.title}」：${c.table.fields.map((f) => f[0]).join('、')}`, ...(c.fields || []).map((f) => `「${titleOf(store.peek(c.cid))}」加欄位：${f[0]}（${V?.typeInfo(f[1]).name || f[1]}）`)].filter(Boolean); useEffect(() => { load(); }, []);
  return html`<div class="cz-form"><${Input} auto value=${t} onInput=${set} placeholder="加欄位：價格、照片" aria-label="要改什麼" />${c ? html`<ul class="gn-ch">${say.map((x) => html`<li key=${x}><${Icon} n="plus" />${x}</li>`)}</ul>` : html`<p class="cz-dim">${t.trim() ? '看不懂這一句，換個說法試試。' : '可以說「加一頁花費，要有金額、日期」「改名叫貓咪日記」。'}</p>`}<footer class="gn-ft"><span class="sp" /><${Btn} kind="primary" disabled=${!c} onClick=${() => { G.applyChange(id, c); close(); toast('改好了', { undo: true }); }}>就這樣改</${Btn}></footer></div>`;
}
