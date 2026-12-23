// 自訂節點的零件：欄位、輸出、能用的功能，以及右邊的試跑。預覽用的表單和真的屬性面板填法一樣。
import { html, useState } from '../../core/lib.mjs';
import { PERMS, tools, toolList, modules, titleOf } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';
import { Icon, Btn, IconBtn, Chip, Input, Area, Select, Seg, Toggle, Field, ColorDots, TagField, List, Row, Search, sheet, cx } from '../../core/ui.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { tryCustom } from '../../flow/nodes/index.mjs';
import { Lines, NeedModel } from './kit.mjs';
import { store } from '../../core/store.mjs';

export const FIELD_TYPES = [['text', '文字', 'type'], ['longtext', '長文', 'text'], ['number', '數字', 'hash'], ['toggle', '開關', 'toggle-left'], ['select', '選一個', 'list'], ['multi', '選很多個', 'list-checks'], ['date', '日期', 'calendar'], ['time', '時間', 'clock'], ['datetime', '日期和時間', 'calendar-clock'], ['tags', '標籤', 'tag'], ['color', '顏色', 'palette'], ['list', '清單', 'list-ordered'], ['folder', '資料夾', 'folder'], ['project', '專案', 'kanban'], ['json', '其他資料（JSON）', 'braces']].map(([v, label, icon]) => ({ v, label, icon }));
export const OUT_TYPES = [['text', '文字'], ['longtext', '長文'], ['number', '數字'], ['list', '清單'], ['date', '日期'], ['toggle', '是或否'], ['json', '其他資料']].map(([v, label]) => ({ v, label }));
const typeOf = (v) => FIELD_TYPES.find((t) => t.v === v) || FIELD_TYPES[0];
const KNOWN = { 文字: 'text', 標題: 'title', 內容: 'content', 日期: 'date', 時間: 'time', 數字: 'number', 數量: 'count', 清單: 'list', 標籤: 'tags', 網址: 'url', 名稱: 'name', 結果: 'result', 金額: 'amount', 天數: 'days', 分鐘: 'minutes', 字數: 'chars', 摘要: 'summary', 語言: 'language', 關鍵字: 'query' };
// 從名稱想一個代號：英文就拿來用，中文查常見的，都不行就編號
export function idFor(name, taken, prefix) { let id = KNOWN[String(name).trim()] || String(name).trim().replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : '')).replace(/^[^A-Za-z]+/, ''); if (!id) id = prefix; if (/^[A-Z]/.test(id)) id = id[0].toLowerCase() + id.slice(1); if (!taken.includes(id) && id !== prefix) return id; for (let i = id === prefix ? 1 : 2; ; i++) if (!taken.includes(id + i)) return id + i; }
const okId = (id) => /^[a-z][a-z0-9_]*$/i.test(id);

// ---------- 欄位與輸出的編輯 ----------
function EditOne({ one, isOut, taken, onSave, onDrop, close }) {
  const [v, set] = useState({ required: false, hint: '', ...one }), [own, setOwn] = useState(!!one?.id), nameKey = isOut ? 'name' : 'label', put = (p) => set((x) => ({ ...x, ...p })), id = own ? v.id || '' : idFor(v[nameKey] || '', taken, isOut ? 'out' : 'field'), clash = taken.includes(id), bad = !okId(id) ? '用英文開頭，只能有英文、數字和底線' : clash ? '已經有這個代號了' : '';
  const save = () => { const d = { ...v, id }; if (d.options) d.options = d.options.filter((o) => String(o.label).trim()); if (!['select', 'multi'].includes(d.type)) delete d.options; onSave(d); close(); };
  return html`<div class="ag-form"><${Field} label=${isOut ? '這個輸出叫什麼' : '這一格叫什麼'}><${Input} value=${v[nameKey] || ''} onInput=${(x) => put({ [nameKey]: x })} placeholder=${isOut ? '例如：字數' : '例如：要整理的文字'} auto=${!one} /></${Field}>
    <${Field} label="程式裡的代號" error=${v[nameKey] || own ? bad : ''} hint=${isOut ? `return { ${id || '代號'}: … }，別的節點用 {{節點.${id || '代號'}}} 拿` : `程式裡寫 input.${id || '代號'}`}><${Input} class="ag-mono" value=${id} onInput=${(x) => { setOwn(true); put({ id: x.trim() }); }} spellcheck="false" autocapitalize="off" /></${Field}>
    <${Field} label="種類"><${Select} label="種類" value=${v.type} options=${isOut ? OUT_TYPES : FIELD_TYPES} onChange=${(type) => put({ type, default: undefined, ...(['select', 'multi'].includes(type) && !v.options?.length ? { options: [{ v: '選項一', label: '選項一' }, { v: '選項二', label: '選項二' }] } : {}) })} /></${Field}>
    ${['select', 'multi'].includes(v.type) && !isOut && html`<${Field} label="有哪些選項"><${Lines} label="選項" max=${20} value=${(v.options || []).map((o) => o.label)} onChange=${(l) => put({ options: l.map((x) => ({ v: x, label: x })) })} placeholder="再加一個" /></${Field}>`}
    ${!isOut && html`<${Field} label="一開始填什麼"><${One} f=${{ ...v, id: 'd', label: '預設' }} value=${v.default} onChange=${(x) => put({ default: x })} /></${Field}><${Field} label="說明"><${Input} value=${v.hint || ''} onInput=${(hint) => put({ hint })} placeholder="顯示在這一格下面" /></${Field}><${Field} row label="一定要填"><${Toggle} on=${!!v.required} label="一定要填" onChange=${(required) => put({ required })} /></${Field}>`}
    <footer class="ag-foot">${one && html`<${Btn} kind="plain" icon="trash" onClick=${() => { onDrop(); close(); }}>拿掉</${Btn}><span class="sp" />`}<${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" disabled=${!!bad || !(v[nameKey] || '').trim()} onClick=${save}>${one ? '儲存' : '加入'}</${Btn}></footer></div>`;
}
export function Parts({ list = [], isOut, onChange, bad }) {
  const edit = (one, i) => sheet(({ close }) => html`<${EditOne} one=${one || { type: isOut ? 'text' : 'text' }} isOut=${isOut} taken=${list.filter((_, j) => j !== i).map((x) => x.id)} close=${close} onSave=${(v) => onChange(one ? list.map((x, j) => (j === i ? v : x)) : [...list, v])} onDrop=${() => onChange(list.filter((_, j) => j !== i))} />`, { title: one ? one.label || one.name || one.id : isOut ? '加一個輸出' : '加一格', size: 's' });
  const move = (i, d) => { const l = list.slice(), [x] = l.splice(i, 1); l.splice(i + d, 0, x); onChange(l); };
  return html`<section class="ag-sec"><h2>${isOut ? '交出什麼' : '要填什麼'}<${Btn} size="s" icon="plus" onClick=${() => edit(null)}>${isOut ? '加輸出' : '加一格'}</${Btn}></h2>${bad && html`<p class="ag-need"><${Icon} n="info" />${bad}</p>`}
    ${list.length ? html`<ul class="ag-parts">${list.map((x, i) => html`<li key=${x.id + i}><button type="button" onClick=${() => edit(x, i)}><${Icon} n=${isOut ? 'arrow-right' : typeOf(x.type).icon} /><b>${x.label || x.name || x.id}</b><code>${isOut ? x.id : `input.${x.id}`}</code><small>${isOut ? OUT_TYPES.find((t) => t.v === x.type)?.label || '文字' : typeOf(x.type).label}${x.required ? '，必填' : ''}</small></button>${list.length > 1 && html`<${IconBtn} n="arrow-up" size="s" label=${`「${x.label || x.name}」往上`} disabled=${!i} onClick=${() => move(i, -1)} />`}</li>`)}</ul>` : html`<p class="ag-quiet">${isOut ? '沒有寫的話，return 的東西整個交給下一步。' : '不用填資料的節點，直接寫程式就好。'}</p>`}</section>`;
}

// ---------- 能用的功能 ----------
const hostsOf = (perm) => perm.filter((p) => p.startsWith('network.request:')).map((p) => p.slice(16));
function pickTool(have, done) {
  sheet(({ close }) => { const [q, setQ] = useState(''), t = q.trim().toLowerCase(), list = toolList().filter((x) => !x.quiet && !x.mcp && !have.includes('tool.' + x.name) && (!t || [x.title, x.desc, x.keywords, x.name].join(' ').toLowerCase().includes(t))); return html`<div class="ag-gap"><${Search} value=${q} onInput=${setQ} placeholder="找一個動作，例如建立待辦" auto /><${List}>${list.slice(0, 60).map((x) => html`<${Row} key=${x.name} title=${x.title} sub=${`${modules.get(x.module)?.name || ''}・${PERMS[x.perm]}`} onClick=${() => { close(); done(x.name); }} />`)}</${List}></div>`; }, { title: '讓節點用芝芝的功能', size: 'm' });
}
export function Powers({ perm = [], onChange, timeout = 10, onTimeout, bad }) {
  const hosts = hostsOf(perm), mine = perm.filter((p) => p.startsWith('tool.')), ai = perm.includes('ai.generate'), other = perm.filter((p) => !p.startsWith('network.request:')), [host, setHost] = useState('');
  const addHost = () => { const h = host.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, ''); if (h && /^[a-z0-9.-]+\.[a-z]{2,}(:\d+)?$/.test(h) && !hosts.includes(h)) onChange([...perm, 'network.request:' + h]); if (h) setHost(''); };
  return html`<section class="ag-sec"><h2>能用什麼</h2>${bad && html`<p class="ag-need"><${Icon} n="info" />${bad}</p>`}<ul class="ag-pow"><li><div><b>連到網站</b><small>只有列出來的主機連得到。用 api.fetch</small></div><div class="ag-pow-c">${hosts.map((h) => html`<${Chip} key=${h} icon="globe" onRemove=${() => onChange(perm.filter((p) => p !== 'network.request:' + h))}>${h}</${Chip}>`)}<${Input} value=${host} onInput=${setHost} onEnter=${addHost} onBlur=${addHost} placeholder="api.example.com" autocapitalize="off" spellcheck="false" aria-label="加一個主機" /></div></li>
    <li><div><b>用芝芝的功能</b><small>例如建立待辦、查日程。用 api.tool</small></div><div class="ag-pow-c">${mine.map((p) => html`<${Chip} key=${p} icon=${tools.get(p.slice(5))?.icon || 'wrench'} onRemove=${() => onChange(perm.filter((x) => x !== p))}>${tools.get(p.slice(5))?.title || p.slice(5)}</${Chip}>`)}<${Btn} size="s" icon="plus" onClick=${() => pickTool(perm, (n) => onChange([...other, ...perm.filter((p) => p.startsWith('network.request:')), 'tool.' + n]))}>選功能</${Btn}></div></li>
    <li><div><b>請模型寫字</b><small>用 api.ai，會花用量</small></div><${Toggle} on=${ai} label="可以用 AI" onChange=${(on) => onChange(on ? [...perm, 'ai.generate'] : perm.filter((p) => p !== 'ai.generate'))} /></li>
    <li><div><b>最久跑幾秒</b><small>超過就停下來</small></div><${Seg} size="s" label="最久跑幾秒" value=${timeout} options=${[5, 10, 30, 60].map((v) => ({ v, label: String(v) }))} onChange=${onTimeout} /></li></ul></section>`;
}

// ---------- 填值的表單 ----------
const pickOf = (kind) => [{ v: '', label: '不指定' }, ...store.all(kind).map((o) => ({ v: o.id, label: titleOf(o), icon: o.icon }))];
function One({ f, value, onChange }) {
  const opts = (f.options || []).map((o) => (typeof o === 'string' ? { v: o, label: o } : o));
  switch (f.type) {
    case 'longtext': return html`<${Area} rows=${3} max=${220} value=${value ?? ''} onInput=${onChange} placeholder=${f.placeholder} />`;
    case 'number': return html`<${Input} type="number" value=${value ?? ''} onInput=${(v) => onChange(v === '' ? undefined : +v)} />`;
    case 'toggle': return html`<${Toggle} on=${!!value} label=${f.label} onChange=${onChange} />`;
    case 'select': return html`<${Select} label=${f.label} value=${value} options=${opts} placeholder="選一個" onChange=${onChange} />`;
    case 'multi': { const l = [].concat(value || []); return html`<div class="cz-chips">${opts.map((o) => html`<${Chip} key=${o.v} on=${l.includes(o.v)} onClick=${() => onChange(l.includes(o.v) ? l.filter((x) => x !== o.v) : [...l, o.v])}>${o.label}</${Chip}>`)}</div>`; }
    case 'date': return html`<${Input} type="date" value=${value || ''} onInput=${onChange} />`; case 'time': return html`<${Input} type="time" value=${value || ''} onInput=${onChange} />`; case 'datetime': return html`<${Input} type="datetime-local" value=${value || ''} onInput=${onChange} />`;
    case 'tags': return html`<${TagField} value=${[].concat(value || [])} onChange=${onChange} />`; case 'color': return html`<${ColorDots} value=${value} onChange=${onChange} />`;
    case 'list': return html`<${Lines} label=${f.label} max=${20} value=${[].concat(value || []).map((x) => (typeof x === 'string' ? x : JSON.stringify(x)))} onChange=${onChange} placeholder="加一項，按 Enter" />`;
    case 'folder': case 'project': return html`<${Select} label=${f.label} value=${value || ''} options=${pickOf(f.type)} onChange=${onChange} />`;
    case 'json': return html`<${Json} value=${value} onChange=${onChange} />`;
    default: return html`<${Input} value=${value ?? ''} onInput=${onChange} placeholder=${f.placeholder} />`;
  }
}
function Json({ value, onChange }) { const [t, set] = useState(value === undefined ? '' : typeof value === 'string' ? value : JSON.stringify(value, null, 2)); return html`<${Area} class="ag-mono" rows=${3} value=${t} placeholder="{ }" onInput=${(v) => { set(v); try { onChange(v.trim() ? JSON.parse(v) : undefined); } catch { onChange(v); } }} />`; }
export function FieldForm({ fields = [], value, onChange }) {
  const list = fields.filter((f) => !f.when?.field || [].concat(f.when.is ?? true).includes(value[f.when.field]));
  return list.length ? html`<div class="ag-sf">${list.map((f) => html`<${Field} key=${f.id} row=${f.type === 'toggle'} label=${html`${f.label || f.id}${f.required ? '' : html`<em class="ag-opt">可不填</em>`}`} hint=${f.hint}><${One} f=${f} value=${value[f.id]} onChange=${(v) => onChange({ ...value, [f.id]: v })} /></${Field}>`)}</div>` : html`<p class="ag-quiet">這個節點不用填資料。</p>`;
}

// ---------- 試跑 ----------
const show = (v) => (v === undefined ? '' : typeof v === 'string' ? v : JSON.stringify(v, null, 2));
// 一串簡單的東西一行一個，比整段 JSON 好讀
const simple = (v) => Array.isArray(v) && v.length > 0 && v.length <= 200 && v.every((x) => ['string', 'number'].includes(typeof x));
// 試跑填的內容先記著：切去改程式再回來，不用重打
const typed = new Map();
const first = (fields) => Object.fromEntries((fields || []).map((f) => [f.id, f.default !== undefined && f.default !== '' ? f.default : f.type === 'date' ? today() : undefined]).filter(([, v]) => v !== undefined));
export function TryRun({ id, node, base, onLine }) {
  const [v, keep] = useState(() => ({ ...first(node.fields), ...typed.get(id) })), setV = (x) => { keep(x); typed.set(id, x); }, [busy, setBusy] = useState(false), [r, setR] = useState(null), [net, setNet] = useState(false), [ai, setAi] = useState(false), hosts = hostsOf(node.perm || []), wantsAI = (node.perm || []).includes('ai.generate'), acts = (node.perm || []).some((p) => p.startsWith('tool.'));
  const run = async () => { setBusy(true); const x = await tryCustom(node, v, { network: net, ai }); setR(x); setBusy(false); onLine(x.ok ? null : x.error.line); };
  const outs = node.outputs?.length ? node.outputs : [{ id: 'result', name: '結果' }];
  return html`<div class="ag-gap"><${FieldForm} fields=${node.fields} value=${v} onChange=${setV} />
    ${hosts.length > 0 && html`<${Field} row label="這次真的連出去" hint=${hosts.join('、')}><${Toggle} on=${net} label="真的連出去" onChange=${setNet} /></${Field}>`}${wantsAI && (aiReady('write') ? html`<${Field} row label="這次真的用 AI" hint="會花一點用量"><${Toggle} on=${ai} label="真的用 AI" onChange=${setAi} /></${Field}>` : html`<${NeedModel} base=${base} what="api.ai " />`)}${acts && html`<p class="cz-dim">試跑時，芝芝的功能只會記下「會做什麼」，不會真的動到資料。</p>`}
    <${Btn} icon="play" busy=${busy} onClick=${run}>試跑</${Btn}>
    ${r && html`<div class=${cx('ag-out', !r.ok && 'is-bad')} role="status"><header><${Icon} n=${r.ok ? 'circle-check' : 'circle-alert'} /><b>${r.ok ? '跑完了' : '沒有跑完'}</b><small>${r.ms} 毫秒</small></header>
      ${r.ok ? html`<dl class="ag-outs">${outs.map((o) => html`<div key=${o.id}><dt>${o.name || o.id}</dt><dd>${r.output[o.id] === undefined ? html`<em>程式沒有回傳 ${o.id}</em>` : simple(r.output[o.id]) ? html`<ul>${r.output[o.id].map((x, i) => html`<li key=${i}>${x}</li>`)}</ul>` : show(r.output[o.id]).slice(0, 4000) || html`<em>空的</em>`}</dd></div>`)}</dl>` : html`<p class="ag-bad">${r.error.message}</p>${r.error.line && html`<${Btn} size="s" onClick=${() => onLine(r.error.line, true)}>看第 ${r.error.line} 行</${Btn}>`}`}
      ${r.logs.length > 0 && html`<ul class="ag-logl">${r.logs.slice(0, 60).map((l, i) => html`<li key=${i} class=${'is-' + l.level}>${l.text}</li>`)}</ul>`}</div>`}</div>`;
}
