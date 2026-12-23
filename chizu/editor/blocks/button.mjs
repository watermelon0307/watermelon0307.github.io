// 按鈕：按下去執行一個芝芝工具。修改、刪除、連到外面這些照使用者設定的權限，先給看內容再做。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { runTool, toolList, tools, modules, Denied, titleOf } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { today, hm } from '../../core/time.mjs';
import { Icon, Btn, Row, List } from '../../core/ui/base.mjs';
import { Input, Area, Field, Select, Toggle, Search } from '../../core/ui/form.mjs';
import { DateField } from '../../core/ui/pickers.mjs';
import { sheet, confirm, toast } from '../../core/ui/overlay.mjs';
import { defineBlock } from '../registry.mjs';
import { Box, Tool } from './kit.mjs';
import { has, foldText } from '../../core/find.mjs';

// ── 執行 ──
const PLACES = { 今天: () => today(), 現在: () => hm(), 這篇: (id) => { const o = store.peek(id); return o ? titleOf(o) : ''; } };
export const fillWords = (v, noteId) => (typeof v === 'string' ? v.replace(/\{(今天|現在|這篇)\}/g, (_, k) => PLACES[k](noteId)) : Array.isArray(v) ? v.map((x) => fillWords(x, noteId)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fillWords(x, noteId)])) : v);
const Preview = ({ value }) => (Array.isArray(value) ? html`<ul class="eb-pv">${value.map((x) => html`<li key=${x.title}><b>${x.title}</b>${x.before != null && html`<del>${String(x.before)}</del>`}${x.after != null && html`<ins>${String(x.after)}</ins>`}</li>`)}</ul>` : value ? html`<p class="eb-pv-t">${String(value)}</p>` : null);
const Args = ({ tool, args }) => { const l = Object.entries(args).filter(([, v]) => v !== '' && v != null); return l.length ? html`<dl class="eb-args">${l.map(([k, v]) => html`<div key=${k}><dt>${labelOf(tool.params?.properties?.[k], k)}</dt><dd>${typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd></div>`)}</dl>` : null; };
/** 執行前先給看：回 true 才會做 */
export const askTool = ({ tool, args, preview }) => confirm({ title: `${tool.title}？`, ok: '執行', danger: tool.perm === 'delete', body: preview ? html`<${Preview} value=${preview} />` : html`<${Args} tool=${tool} args=${args} />` });

function ButtonBlock({ block, update, api, readOnly, selected }) {
  const pane = usePane(), [busy, setBusy] = useState(false), act = block.action, tool = act?.tool ? tools.get(act.tool) : null, name = block.label || tool?.title || '按鈕';
  const setup = async () => { const got = await sheet(({ close }) => html`<${Setup} block=${block} close=${close} />`, { title: '按鈕', size: 'm', center: true }).done; if (got) update(got, { label: '設定按鈕' }); };
  const run = async () => {
    if (!act?.tool) return readOnly ? undefined : setup();
    if (!tool) return toast('這個按鈕要用的功能目前沒有打開', { tone: 'warn' });
    setBusy(true);
    try {
      const r = await runTool(act.tool, fillWords(act.args || {}, api.noteId), { source: 'app', who: name, confirm: askTool }), open = typeof r.open === 'string' ? r.open : r.open?.route;
      toast(r.message || `${name}：做好了`, { ...(r.undoId ? { undo: r.undoId } : open ? { action: { label: '打開', run: () => pane.go(open) } } : {}) });
    } catch (e) { if (!(e instanceof Denied && /不執行/.test(e.message))) toast(e.message || '沒有做成功，再試一次', { tone: e instanceof Denied ? 'warn' : 'bad' }); }
    return setBusy(false);
  };
  return html`<${Box} kind="btn" ...${{ selected, readOnly }} tools=${html`<${Tool} n="settings-2" label="設定按鈕" onClick=${setup} />`}><${Btn} icon=${block.icon || (tool ? null : 'mouse-pointer-click')} busy=${busy} data-enter="" onClick=${run}>${act?.tool ? name : '設定這顆按鈕'}</${Btn}></${Box}>`;
}

// ── 設定 ──
// 說明是寫給模型看的，尾巴常帶格式（HH:mm、YYYY-MM-DD），給人看的時候拿掉
const labelOf = (p, k) => String(p?.title || p?.description || k).split(/[。，；：（(\n]/)[0].replace(/\s*(?:HH:mm|YYYY-MM-DD(?:THH:mm)?|ISO|例如).*$/, '').slice(0, 24) || k;
// 工具的說明是寫給模型看的：只留第一句，提到參數或別的工具名稱的就不顯示
const plain = (t) => { const s = String(t.desc || '').split(/[。；\n]/)[0].split(/[（(]/)[0].trim(); return /[a-z]+[_A-Z]|\b[a-z]{2,}\b.*[：:]|使用者|用戶/.test(s) || s.length > 46 ? '' : s; };
const rank = (t, w) => { const name = foldText(t.title), k = foldText(w); return name.startsWith(k) ? 3 : name.includes(k) ? 2 : has([t.desc, t.keywords], w) ? 1 : 0; };
function Setup({ block, close }) {
  const [label, setLabel] = useState(block.label || ''), [name, setName] = useState(block.action?.tool || ''), [args, setArgs] = useState(block.action?.args || {}), [q, setQ] = useState(''), tool = tools.get(name);
  const list = useMemo(() => toolList().filter((t) => !t.hidden), []), hits = useMemo(() => { const w = q.trim().toLowerCase(); return w ? list.map((t) => ({ t, n: rank(t, w) })).filter((x) => x.n).sort((a, b) => b.n - a.n).map((x) => x.t) : list; }, [q]);
  if (!tool) return html`<div class="eb-pick"><${Search} value=${q} onInput=${setQ} placeholder="按下去要做什麼" auto />${hits.length ? html`<${List}>${hits.slice(0, 80).map((t) => html`<${Row} key=${t.name} title=${t.title} sub=${plain(t)} meta=${modules.get(t.module)?.name || ''} onClick=${() => { setName(t.name); setArgs({}); if (!label) setLabel(t.title); }} />`)}</${List}>` : html`<p class="eb-tip">沒有這個動作</p>`}</div>`;
  const props = Object.entries(tool.params?.properties || {}), need = new Set(tool.params?.required || []), [all, setAll] = useState(false), first = props.filter(([k], i) => need.has(k) || args[k] !== undefined || (!need.size && i === 0)), shown = all ? props : first, miss = props.filter(([k]) => need.has(k) && (args[k] === undefined || args[k] === '')).map(([k, p]) => labelOf(p, k));
  const put = (k, v) => setArgs((a) => { const n = { ...a }; if (v === '' || v === undefined || v === null) delete n[k]; else n[k] = v; return n; });
  return html`<div class="cz-form"><${Field} label="按鈕上的字"><${Input} value=${label} onInput=${setLabel} placeholder=${tool.title} /></${Field}>
    <${Field} label="要做的事" hint=${plain(tool)}><button type="button" class="eb-choice" onClick=${() => setName('')}><span>${tool.title}</span><${Icon} n="chevron-down" /></button></${Field}>
    ${shown.map(([k, p]) => html`<${Arg} key=${k} p=${p} k=${k} need=${need.has(k)} value=${args[k]} onChange=${(v) => put(k, v)} />`)}
    ${shown.length < props.length && html`<button type="button" class="eb-link" onClick=${() => setAll(true)}>還可以設定${props.filter((x) => !first.includes(x)).slice(0, 3).map(([k, p]) => labelOf(p, k)).join('、')}${props.length - first.length > 3 ? '等' : ''}</button>`}
    ${shown.some(([, p]) => (p.type || 'string') === 'string' && !p.enum) && html`<p class="eb-tip">可以用 {今天}、{現在}、{這篇}，按的時候才換成當下的內容</p>`}
    <footer class="eb-foot"><${Btn} kind="primary" block disabled=${miss.length > 0} onClick=${() => close({ label: label.trim() || tool.title, action: { tool: name, args } })}>${miss.length ? `還沒填：${miss.join('、')}` : '好了'}</${Btn}></footer></div>`;
}
function Arg({ p, k, need, value, onChange }) {
  const label = labelOf(p, k) + (need ? '' : '（可不填）'), type = Array.isArray(p.type) ? p.type[0] : p.type, day = p.format === 'date' || (/^(?:date|due|day|start|end)$/.test(k) && !p.enum && type === 'string');
  if (type === 'boolean') return html`<${Field} label=${labelOf(p, k)} row><${Toggle} on=${!!value} label=${label} onChange=${onChange} /></${Field}>`;
  if (p.enum) return html`<${Field} label=${label}><${Select} label=${label} value=${value ?? ''} options=${[...(need ? [] : [{ v: '', label: '不指定' }]), ...p.enum.map((v, i) => ({ v, label: p.enumNames?.[i] || String(v) }))]} onChange=${onChange} /></${Field}>`;
  if (type === 'number' || type === 'integer') return html`<${Field} label=${label}><${Input} inputmode="decimal" value=${value ?? ''} onInput=${(v) => onChange(v.trim() === '' ? undefined : Number.isFinite(+v) ? +v : value)} /></${Field}>`;
  if (type === 'array') return html`<${Field} label=${label} hint="用逗號分開"><${Input} value=${[].concat(value || []).join('，')} onInput=${(v) => { const l = v.split(/[,，、]/).map((x) => x.trim()).filter(Boolean); onChange(l.length ? l : undefined); }} /></${Field}>`;
  if (type === 'object') return null;                                          // 太深的設定留給對話去問
  if (day && value !== '{今天}' && DateField) return html`<${Field} label=${label} end=${html`<button type="button" class="eb-link" onClick=${() => onChange('{今天}')}>按的那天</button>`}><${DateField} value=${value || null} onChange=${(v) => onChange(v || undefined)} /></${Field}>`;
  return html`<${Field} label=${label}>${/content|text|body|note|desc|內容/.test(k) ? html`<${Area} rows=${2} value=${value || ''} onInput=${onChange} />` : html`<${Input} value=${value || ''} onInput=${onChange} />`}</${Field}>`;
}
defineBlock({ type: 'button', name: '按鈕', group: 'interact', icon: 'mouse-pointer-click', keywords: 'button action 一鍵 執行 自動化', View: ButtonBlock, toText: (b) => b.label || '' });
