// 模板工廠。總覽照「想做什麼」分架，每一張縮圖都是真的內容；點進去看大張、填幾個字就能用。
import { html, useEffect, useMemo, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { has } from '../../core/find.mjs';
import { usePane } from '../../core/router.mjs';
import { isOn } from '../../core/registry.mjs';
import { Page, Btn, IconBtn, Icon, Field, Input, Area, Select, DateField, TimeField, Search, Empty, Skeleton, toast, useMore } from '../../core/ui.mjs';
import { mine, elsewhere, builtins, forgetBuiltins, SHELVES, SORTS, sortOf, stars, setStar, findItem } from './all.mjs';
import { openOf } from './kinds.mjs';
import { typeOf } from './format.mjs';
import { Pic, Big } from './look.mjs';
import { exportItems, openImport, trouble } from './share.mjs';
import { Make } from './make.mjs';

const hrefOf = (t) => t.href && !t.use ? t.href : '#/templates/' + encodeURIComponent(t.key);
const Card = ({ t, star }) => html`<a class="tp-card" href=${hrefOf(t)}><${Pic} item=${t} /><b>${star && html`<${Icon} n="star" size=${14} fill />`}${t.title}</b><small>${t.desc || sortOf(t.type).name}</small></a>`;
const Grid = ({ list, starred, short }) => html`<div class=${short ? 'tp-grid is-short' : 'tp-grid'}>${list.map((t) => html`<${Card} key=${t.key} t=${t} star=${starred.has(t.key)} />`)}</div>`;
/** 每個種類輪流拿一份，整架看起來才不會全是同一種 */
const mixed = (list, types) => { const by = types.map((k) => list.filter((t) => t.type === k)), out = []; for (let i = 0; out.length < list.length; i++) for (const l of by) if (l[i]) out.push(l[i]); return out; };

function Shelf({ query }) {
  const pane = usePane(), [q, setQ] = useState(query.q || ''), [built, setBuilt] = useState(null), kind = query.t || '', starred = new Set(stars()), own = [...mine(), ...elsewhere()].sort((a, b) => ((a.at || '') < (b.at || '') ? 1 : -1)), from = query.from; useEffect(() => { builtins().then(setBuilt); }, []);
  const all = useMemo(() => [...own, ...(built || [])], [built, own.map((t) => t.key + t.at).join()]), t = q.trim(), go = (v) => pane.go(v ? '#/templates?t=' + v : '#/templates', { replace: true });
  const list = useMemo(() => (from ? own.filter((x) => x.ext === from) : t ? all.filter((x) => has([x.title, ...(x.also || []), x.desc, x.tags.join(' '), x.where, sortOf(x.type).name].join(' '), t)).sort((a, b) => has(b.title, t) - has(a.title, t)) : kind === 'star' ? stars().map((k) => all.find((x) => x.key === k)).filter(Boolean) : kind === 'mine' ? own : kind ? all.filter((x) => x.type === kind) : null), [all, t, kind, from, starred.size]), [n, tail] = useMore(list?.length || 0, 48);
  const tabs = [{ v: '', label: '全部' }, ...(starred.size ? [{ v: 'star', label: '收藏' }] : []), ...(own.length ? [{ v: 'mine', label: '我的' }] : []), ...SORTS.filter((s) => !built || all.some((x) => x.type === s.id)).map((s) => ({ v: s.id, label: s.name }))];
  return html`<${Page} class="tp tp-all" title="模板工廠" wide actions=${html`<${Btn} kind="primary" icon="stamp" onClick=${() => pane.go('#/templates/make')}>做一份</${Btn}>`} more=${[{ label: '匯入模板檔', icon: 'file-up', run: openImport }, own.some((x) => store.peek(x.key)?.kind === 'template') && { label: '匯出全部我的模板', icon: 'download', run: () => exportItems(store.all('template', { archived: false })).catch(trouble) }, isOn('store') && { label: '到商店找更多', icon: 'store', run: () => pane.go('#/store?c=template') }].filter(Boolean)}>
    <div class="tp-find"><${Search} value=${q} onInput=${setQ} placeholder="想做什麼？例如：週計畫、報名表、讀書筆記" />${!from && html`<nav class="tp-kinds" aria-label="種類">${tabs.map((x) => html`<button type="button" key=${x.v} class=${kind === x.v && !t ? 'is-on' : ''} aria-current=${kind === x.v ? 'page' : undefined} onClick=${() => { setQ(''); go(x.v); }}>${x.label}</button>`)}</nav>`}</div>
    ${list ? (list.length ? html`<${Grid} list=${list.slice(0, n)} starred=${starred} />${tail}` : !built ? html`<${Skeleton} lines=${8} />` : html`<${Empty} small icon="stamp" title=${t ? `沒有找到「${t}」` : '這裡還是空的'} text=${t ? '換個說法試試，或自己做一份存起來。' : ''} action=${html`<${Btn} size="s" onClick=${() => pane.go('#/templates/make')}>做一份模板</${Btn}>`} />`)
      : !built ? html`<${Skeleton} lines=${10} />` : html`${own.length > 0 && html`<section class="tp-shelf"><header><h2>我的</h2>${own.length > 5 && html`<a href="#/templates?t=mine">全部 ${own.length} 份<${Icon} n="chevron-right" size=${16} /></a>`}</header><${Grid} short list=${own.slice(0, 5)} starred=${starred} /></section>`}${SHELVES.map((s) => { const l = mixed((built || []).filter((x) => s.types.includes(x.type)), s.types), only = s.types.filter((k) => l.some((x) => x.type === k)); return l.length > 0 && html`<section class="tp-shelf" key=${s.id}><header><h2>${s.name}</h2><span>${only.map((k) => html`<a key=${k} href=${'#/templates?t=' + k}>${sortOf(k).name}</a>`)}</span></header><${Grid} short list=${l.slice(0, 10)} starred=${starred} /></section>`; })}`}</${Page}>`;
}

/** 要填的一格 */
export function Fill({ v, value, onChange }) {
  const p = { value: value ?? '', placeholder: v.default || v.hint || '' }; return html`<${Field} label=${v.label}>${v.options ? html`<${Select} value=${value || v.default || v.options[0]} options=${v.options.map((o) => (typeof o === 'string' ? { v: o, label: o } : o))} onChange=${onChange} label=${v.label} />` : v.type === 'date' ? html`<${DateField} value=${value || v.default || null} onChange=${onChange} label=${v.label} />` : v.type === 'time' ? html`<${TimeField} value=${value || v.default || ''} onChange=${onChange} label=${v.label} />` : v.type === 'longtext' || v.type === 'area' ? html`<${Area} ...${p} rows=${3} onInput=${onChange} />` : html`<${Input} ...${p} onInput=${onChange} type=${v.type === 'number' ? 'number' : 'text'} />`}</${Field}>`;
}
function One({ id }) {
  const pane = usePane(), rec = store.get(id), [item, setItem] = useState(undefined), [t, setT] = useState(null), [vars, setVars] = useState([]), [vals, setVals] = useState({}), [title, setTitle] = useState(''), [busy, setBusy] = useState(false), starred = stars().includes(id);
  useEffect(() => { let on = true; findItem(id).then(async (x) => { if (!on) return; setItem(x); if (!x) return; const got = await x.get(); if (!on) return; setT(got); setVars(got.body?.source ? (await import('../notes/templates/index.mjs')).varsOf(got.body.source) : x.vars); }).catch((e) => { console.error(e); if (on) trouble(e); }); return () => { on = false; }; }, [id, rec?.updatedAt]);
  if (item === undefined) return html`<${Page} title="" back=${() => pane.back('#/templates')}><${Skeleton} lines=${10} /></${Page}>`;
  if (!item) return html`<${Page} title="模板" back=${() => pane.go('#/templates')}><${Empty} icon="stamp" title="這份模板不在了" text="可能刪掉了，或是那個功能關起來了。" action=${html`<${Btn} onClick=${() => pane.go('#/templates')}>看其他模板</${Btn}>`} /></${Page}>`;
  const own = rec?.kind === 'template', S = sortOf(item.type), named = !['home', 'widget', 'board', 'journal', 'agent'].includes(item.type) && !(t?.body?.source), quick = item.key.startsWith('spaces:');
  const use = async () => { setBusy(true); try { const r = await item.use(vals, title.trim() || undefined); if (r.stay) return toast(r.say, { tone: 'ok' }); toast(r.say || '做好了', { undo: !!r.id && !r.then, tone: 'ok', ...(r.then && { action: r.then }) }); pane.go(openOf(r)); } catch (e) { console.error(e); trouble(e); } finally { setBusy(false); } };
  const more = [own ? { label: '修改', icon: 'pencil', run: () => pane.go('#/templates/edit/' + id) } : typeOf(item.type).id === item.type && t && !t.body?.source && !t.body?.made && !quick ? { label: '改成自己的', icon: 'pencil', run: () => pane.go('#/templates/make?from=' + encodeURIComponent(id)) } : t?.body?.source ? { label: '改成自己的', icon: 'pencil', run: () => pane.go('#/notes/templates?id=' + String(t.body.source.id)) } : null, own && { label: '匯出成檔案', icon: 'download', run: () => exportItems([rec]).catch(trouble) }, own && '-', own && { label: '刪掉', icon: 'trash-2', danger: true, run: () => { store.remove(id, { label: `刪掉模板「${item.title}」` }); toast('刪掉了', { undo: true }); pane.go('#/templates'); } }].filter(Boolean);
  return html`<${Page} class="tp tp-one" title="" wide back=${() => pane.back('#/templates')} actions=${html`<${IconBtn} n="star" class=${starred ? 'is-star' : ''} on=${starred} label=${starred ? '取消收藏' : '收藏'} onClick=${() => setStar(id, !starred)} />`} more=${more}><div class="tp-two"><div class="tp-left">${t ? html`<${Big} t=${t} vars=${vars} values=${vals} />` : html`<${Skeleton} lines=${10} />`}</div>
    <aside class="tp-right"><small>${S.name}${item.where && item.where !== S.name ? `・${item.where}` : ''}${item.ext ? '・外掛帶來的' : ''}</small><h1>${item.title}</h1>${item.desc && html`<p>${item.desc}</p>`}${item.tags.length > 0 && own && html`<p class="tp-tags">${item.tags.map((x) => html`<span key=${x}>#${x}</span>`)}</p>`}
      ${named && !quick && html`<${Field} label="取個名字"><${Input} value=${title} onInput=${setTitle} placeholder=${item.title} /></${Field}>`}${vars.map((v) => html`<${Fill} key=${v.id} v=${v} value=${vals[v.id]} onChange=${(x) => setVals((o) => ({ ...o, [v.id]: x }))} />`)}
      ${item.use ? html`<${Btn} kind="primary" block busy=${busy} onClick=${use}>${quick ? '換到這個空間' : item.type === 'home' ? '換上這個首頁' : item.type === 'widget' ? '放到首頁' : '用這份'}</${Btn}>` : html`<${Btn} kind="primary" block onClick=${() => pane.go(item.href)}>打開</${Btn}>`}</aside></div></${Page}>`;
}
export default function Templates({ path = [], query = {} }) {
  useEffect(() => () => forgetBuiltins(), []);                                              // 下次進來重新收一次，剛打開的功能才會出現
  if (path[0] === 'make') return html`<${Make} key=${'m' + (query.type || '') + (query.id || '') + (query.from || '')} query=${query} />`; if (path[0] === 'edit' && path[1]) return html`<${Make} key=${'e' + path[1]} edit=${path[1]} />`; if (path[0]) return html`<${One} key=${path[0]} id=${path[0]} />`; return html`<${Shelf} query=${query} />`;
}
