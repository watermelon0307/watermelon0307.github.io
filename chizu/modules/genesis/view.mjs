// Genesis 自訂應用。#/genesis 說想法、看設計；#/genesis/應用/資料庫/資料 是做好的應用（app.mjs）。?idea=文字 直接設計　?use=點子
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, iconOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, IconBtn, Icon, Input, Select, Search, Area, Art, Spinner, menu, pickIcon, pickColor, pickFiles, toast, usePress, cx } from '../../core/ui.mjs';
import { aiReady } from '../../ai/agent.mjs';
import { usePlace } from '../../ai/context.mjs';
import { typeInfo } from '../../views/fields.mjs';
import * as G from './plan.mjs';
import { groupOf,matching } from './library.mjs';
import { Trial } from './trial.mjs';
import { AppPage, appMenu } from './app.mjs';

export default function Genesis({ path, query }) {
  const pane = usePane(), app = path[0] ? store.get(path[0]) : null, [plan, setPlan] = useState(null); usePlace(app ? null : { title: 'Genesis 自訂應用', ids: [] });
  useEffect(() => { if (path[0] && (!app || app.deletedAt)) { toast('那個應用已經不在了'); pane.go('#/genesis', { replace: true }); } }, [path[0], app?.deletedAt]);
  useEffect(() => { if (query.use) { const i = G.IDEAS.find((x) => x.id === query.use); if (i) setPlan(G.clean({ ...structuredClone(i), by: 'rules' })); pane.go('#/genesis', { replace: true }); } }, [query.use]);
  if (app?.kind === 'capp' && !app.deletedAt) return html`<${AppPage} key=${app.id} app=${app} cid=${path[1]} rid=${path[2]} />`;
  if (plan) return html`<${Draft} plan=${plan} set=${setPlan} back=${() => setPlan(null)} done=${(id) => { setPlan(null); pane.go('#/genesis/' + id); }} />`;
  return html`<${Start} first=${query.idea} take=${setPlan} />`;
}

// ── 說想法 ──
const SAY = ['記錄家裡的植物，要有品種、位置、上次澆水、照片', '管理看過的展覽，要記日期、地點、票價、喜歡程度', '追蹤室友借走的東西，有對象、日期、還了沒'];
function Start({ first, take }) {
  const pane = usePane(), [t, set] = useState(first || ''), [busy, setBusy] = useState(false), stop = useRef(null), mine = G.apps(), ai = aiReady('write'); useEffect(() => () => stop.current?.abort(), []);
  const go = async (text = t) => { if (!text.trim() || stop.current) return; const c = (stop.current = new AbortController()); setBusy(true); try { const p = await G.design(text.trim(), { signal: c.signal }); if (p.miss) toast(`模型沒有回應，先用裝置上的方法設計`, { tone: 'warn' }); take({ ...p, idea: text.trim() }); } catch (e) { if (!c.signal.aborted) toast(e.message, { tone: 'bad' }); } finally { stop.current = null; setBusy(false); } };
  useEffect(() => { if (first) { pane.go('#/genesis', { replace: true }); go(first); } }, []);
  const load = async () => { const [f] = await pickFiles({ accept: '.json,application/json' }); if (!f) return; try { if(f.size>1500000)throw Error('設計檔請控制在 1.5 MB 以內。'); if(f.size>2000000)throw Error('請選擇 2 MB 以內的設計檔。'); take(G.fromFile(await f.text())); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  return html`<${Page} class="gn" title="Genesis" sub="說出想法，做成自己的應用" more=${() => [{ label: '從設計檔開始', icon: 'upload', hint: '別人分享的 JSON', run: load }]}>
    <section class="gn-hero"><${Art} scene=${busy ? 'busy' : undefined} icon="wand-sparkles" size=${pane.size === 'narrow' ? 84 : 112} /><div class="gn-ask"><h2>${busy ? '正在設計…' : '想做一個什麼樣的應用？'}</h2><${Area} value=${t} onInput=${set} rows=${2} onEnter=${() => go()} placeholder=${SAY[0]} aria-label="你的想法" disabled=${busy} /><footer>${busy ? html`<${Spinner} /><${Btn} onClick=${() => stop.current?.abort()}>停止</${Btn}>` : html`<small>${ai ? '由你選的模型設計，做之前先給你看' : '在裝置上設計，做之前先給你看'}</small><${Btn} kind="primary" icon="wand-sparkles" disabled=${!t.trim()} onClick=${() => go()}>設計看看</${Btn}>`}</footer></div></section>
    ${!t && !busy && html`<div class="gn-say">${SAY.slice(1).map((s) => html`<button type="button" key=${s} onClick=${() => set(s)}><${Icon} n="corner-down-right" />${s}</button>`)}</div>`}
    ${mine.length > 0 && html`<h2 class="gn-h">我的應用</h2><div class="gn-mine">${mine.map((a) => html`<${Mine} key=${a.id} a=${a} />`)}</div>`}
    <${Library} take=${take}/></${Page}>`;
}
function Library({take}){
  const [term,find]=useState(''),[topic,filter]=useState(''),[limit,more]=useState(12);
  const list=matching(G.IDEAS,term,topic);
  const groups=[{v:'',label:'全部分類'},...[...new Set(G.IDEAS.map(groupOf))].map(g=>({v:g,label:g}))];
  return html`<section class="gn-library">
    <h2 class="gn-h">現成的點子 <small>${list.length} 份設計</small></h2>
    <div class="gn-search"><${Search} placeholder="搜尋範本、用途或欄位" value=${term} onInput=${t=>{find(t);more(12);}}/>
      <${Select} label="範本分類" value=${topic} options=${groups} onChange=${v=>{filter(v);more(12);}}/></div>
    ${!list.length&&html`<p class="cz-dim">找不到相符的設計。也可以在上方寫下想法。</p>`}
    <div class="gn-ideas">${list.slice(0,limit).map((i) => html`<button type="button" key=${i.id} class=${'t-' + i.tint} onClick=${() => take(G.clean({ ...structuredClone(i), by: 'rules' }))}><i><${Icon} n=${i.icon} /></i><span><b>${i.title}</b><small>${i.desc}</small></span></button>`)}</div>
    ${limit<list.length&&html`<${Btn} onClick=${()=>more(limit+12)}>再看 ${Math.min(12,list.length-limit)} 份</${Btn}>`}
  </section>`;
}
function Mine({ a }) {
  const pane = usePane(), l = G.tablesOf(a), on = new Set(l.map((c) => c.id)), n = store.all('record').filter((r) => on.has(r.collectionId)).length, items = () => appMenu(a, pane), press = usePress((at) => menu(at, items(), { title: titleOf(a) })), href = '#/genesis/' + a.id;
  return html`<article class=${'t-' + (a.color || 'cheese')} ...${press}><a href=${href} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; press.onClick?.(e); if (e.defaultPrevented) return; e.preventDefault(); pane.go(href); }}><i><${Icon} n=${iconOf(a)} /></i><b>${titleOf(a)}</b><small>${n ? `${n} 筆` : '還沒有資料'}</small></a><${IconBtn} n="ellipsis" size="s" label=${`「${titleOf(a)}」的更多`} onClick=${(e) => menu(e.currentTarget, items(), { title: titleOf(a) })} /></article>`;
}

// ── 看設計、改設計 ──
const PICK = ['text', 'longtext', 'number', 'currency', 'percent', 'rating', 'progress', 'check', 'select', 'multi', 'status', 'date', 'daterange', 'duration', 'tags', 'url', 'email', 'phone', 'location', 'image', 'file'].map((v) => ({ v, label: typeInfo(v).name, icon: typeInfo(v).icon })), CARD = { stat: ['hash', '數字'], chart: ['chart-column', '圖表'], list: ['list', '清單'], add: ['plus', '快速記'] };
function Draft({ plan: p, set, back, done }) {
  const pane = usePane(), wide = pane.width > 920, up = (x) => set({ ...p, ...x }), table = (i, x) => up({ tables: p.tables.map((t, k) => (k === i ? { ...t, ...x } : t)) });
  // 改名或拿掉欄位：首頁卡片和視圖跟著改，不會留下對不到的
  const rename = (t, from, to) => { const r = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, v === from && k !== 'title' ? to : k === 'fields' || k === 'show' ? v.map((n) => (n === from ? to : n)) : k === 'sort' ? v.map(([n, d]) => [n === from ? to : n, d]) : v])); return { tables: p.tables.map((x) => (x.id === t.id ? { ...x, fields: x.fields.map((f) => { const y = f[0] === from ? [to, ...f.slice(1)] : f.slice(); if (y[2]?.formula) y[2] = { ...y[2], formula: y[2].formula.replaceAll(`{${from}}`, `{${to}}`) }; return y; }), views: x.views?.map(([a, b, o]) => [a, b, r(o)]) } : x)), home: p.home.map((c) => (c[1] === t.id ? [c[0], c[1], r(c[2])] : c)) }; };
  const without = (t, name) => { const q = { ...p, tables: p.tables.map((x) => (x.id === t.id ? { ...x, fields: x.fields.filter((f) => f[0] !== name && !f[2]?.formula?.includes(`{${name}}`)) } : x)) }, c = G.clean(q); set({ ...c, by: p.by, idea: p.idea }); };
  const [passed,checked]=useState(null);
  const make = () => { if(passed?.plan!==p)return; const ok = passed.design, id = G.build(ok); toast(`「${ok.title}」做好了`, { undo: true, scene: 'done' }); done(id); };
  return html`<${Page} class="gn gn-draft" wide back=${back} title="設計" actions=${html`<${Btn} kind="primary" icon="check" disabled=${passed?.plan!==p} onClick=${make}>做出來</${Btn}>`}><div class=${cx('gn-d', wide && 'is-2')}><div>
    <div class=${'gn-name t-' + p.tint}><button type="button" aria-label="換圖示" onClick=${async (e) => { const i = await pickIcon(e.currentTarget, p.icon); if (i) up({ icon: i }); }}><${Icon} n=${p.icon} /></button><${Input} value=${p.title} maxlength="16" aria-label="應用名稱" onInput=${(title) => up({ title })} /><button type="button" class="gn-dot" aria-label="換顏色" onClick=${async (e) => { const c = await pickColor(e.currentTarget, p.tint); if (/^[a-z]+$/.test(c || '')) up({ tint: c }); }}><i /></button></div>
    <${Trial} plan=${p} done=${checked}/>
    ${p.tables.map((t, i) => html`<${Sheet} key=${t.id} p=${p} t=${t} put=${(x) => table(i, x)} rename=${(a, b) => up(rename(t, a, b))} cut=${(n) => without(t, n)} drop=${p.tables.length > 1 && (() => { const q = G.clean({ ...p, tables: p.tables.filter((x) => x !== t), home: p.home.filter((c) => c[1] !== t.id) }); set({ ...q, by: p.by, idea: p.idea }); })} />`)}
    <${Btn} kind="plain" icon="plus" onClick=${() => { const id = 't' + Math.random().toString(36).slice(2, 6); up({ tables: [...p.tables, { id, title: '新的一頁', icon: 'database', main: '名稱', fields: [['日期', 'date'], ['備註', 'longtext']] }] }); }}>加一頁</${Btn}></div>
    <aside class="gn-pv"><h3>首頁會有</h3><ul>${p.home.map((c, i) => html`<li key=${i}><${Icon} n=${CARD[c[0]][0]} /><span><b>${c[2].title || CARD[c[0]][1]}</b><small>${CARD[c[0]][1]}${p.tables.length > 1 ? `・${p.tables.find((t) => t.id === c[1])?.title}` : ''}</small></span><${IconBtn} n="x" size="s" label=${`不要「${c[2].title || CARD[c[0]][1]}」`} onClick=${() => up({ home: p.home.filter((x) => x !== c) })} /></li>`)}${!p.home.length && html`<li class="cz-dim">做好之後可以再加</li>`}</ul><h3>分頁</h3><p>${['首頁', ...p.tables.map((t) => t.title)].join('、')}</p></aside></div></${Page}>`;
}
function Sheet({ p, t, put, rename, cut, drop }) {
  const [add, setAdd] = useState(''), names = new Set([t.main, ...t.fields.map((f) => f[0])]), more = () => { const l = G.splitFields(add).map(G.fieldByName).filter((f) => f[0] && !names.has(f[0])); if (l.length) put({ fields: [...t.fields, ...l] }); setAdd(''); };
  const opts = async (at, f, i) => { const { prompt } = await import('../../core/ui.mjs'), v = await prompt({ title: `「${f[0]}」的選項`, value: (Array.isArray(f[2]) ? f[2] : []).map((x) => x.replace(/!$/, '')).join('、'), placeholder: '用、分開' }); if (v == null) return; const was = new Set((Array.isArray(f[2]) ? f[2] : []).filter((x) => x.endsWith('!')).map((x) => x.slice(0, -1))), l = v.split(/[、,，\n]/).map((x) => x.trim()).filter(Boolean).map((x) => (was.has(x) ? x + '!' : x)); put({ fields: t.fields.map((x, k) => (k === i ? [x[0], x[1], l] : x)) }); };
  return html`<section class="gn-t"><header><${Icon} n=${t.icon} /><${Input} size="s" value=${t.title} maxlength="16" aria-label="這一頁的名稱" onInput=${(title) => put({ title })} />${drop && html`<${IconBtn} n="trash" size="s" label=${`不要「${t.title}」`} onClick=${drop} />`}</header>
    <div class="gn-f is-main"><${Icon} n="type" /><${Name} value=${t.main} label="標題欄位的名稱" put=${(main) => put({ main })} taken=${names} /><small>標題</small><span /></div>
    ${t.fields.map((f, i) => { const auto = ['relation', 'formula', 'rollup', 'autonumber', 'created', 'updated', 'json', 'person', 'color', 'vote'].includes(f[1]), pick = ['select', 'multi', 'status'].includes(f[1]); return html`<div key=${i} class="gn-f"><${Icon} n=${typeInfo(f[1]).icon} /><span class="gn-fn"><${Name} value=${f[0]} label="欄位名稱" put=${(n) => rename(f[0], n)} taken=${names} />${pick && html`<button type="button" class="gn-op" aria-label=${`「${f[0]}」的選項`} onClick=${(e) => opts(e.currentTarget, f, i)}>${Array.isArray(f[2]) && f[2].length ? f[2].map((x) => x.replace(/!$/, '')).join('、') : '加選項'}</button>`}</span>${auto ? html`<small>${f[1] === 'relation' ? `連到${p.tables.find((x) => x.id === f[2]?.to)?.title || ''}` : typeInfo(f[1]).name}</small>` : html`<${Select} size="s" label=${`「${f[0]}」的種類`} value=${f[1]} options=${PICK} onChange=${(k) => put({ fields: t.fields.map((x, j) => (j === i ? [x[0], k, ...(['select', 'multi', 'status'].includes(k) && Array.isArray(x[2]) ? [x[2]] : [])] : x)) })} />`}<${IconBtn} n="x" size="s" label=${`不要「${f[0]}」`} onClick=${() => cut(f[0])} /></div>`; })}
    <form onSubmit=${(e) => { e.preventDefault(); more(); }}><${Input} size="s" icon="plus" value=${add} onInput=${setAdd} placeholder="加欄位，例如：價格、照片" aria-label=${`在「${t.title}」加欄位`} end=${add.trim() && html`<${Btn} size="s" type="submit">加入</${Btn}>`} /></form></section>`;
}
// 名稱先自己拿著，離開才寫回去：打到一半是空的或重複也不會弄亂別的欄位
function Name({ value, label, put, taken }) { const [s, set] = useState(null), ok = () => { const n = (s ?? value).trim(); set(null); if (n && n !== value && !taken.has(n)) put(n.slice(0, 16)); }; return html`<input class="gn-in" value=${s ?? value} aria-label=${label} maxlength="16" onInput=${(e) => set(e.target.value)} onBlur=${ok} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) e.target.blur(); }} />`; }
