// 挑模板：左邊分類、右邊縮圖；點一份就先填空、看長相，再變成筆記。頁面與「從模板開始」的面板共用。
import { html, useState, useMemo, useEffect, useRef } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { BlockView } from '../../../editor/index.mjs';
import { Icon, IconBtn, Btn, Search, Field, Input, Area, DateField, TimeField, Stepper, Options, Chip, Empty, Skeleton, menu, toast, download, useAsync, cx } from '../../../core/ui.mjs';
import { Chizu } from '../../../mascot/index.mjs';
import { plain } from '../data.mjs';
import { TEMPLATES, GROUPS } from './list.mjs';
import { fillTemplate, listOf } from './fill.mjs';
import { nowISO, today } from '../../../core/time.mjs';
import { templateOf, loadGroup, varsOf, fillIn, groupName, dailyId, setDaily } from './index.mjs';
import { myTemplates, asTemplate, addTemplate, toFile } from './own.mjs';
import { has as found } from '../../../core/find.mjs';

const PICKS = ['daily', 'meeting', 'cornell', 'weekreview', 'book', 'projectplan', 'travel', 'oc', 'recipe', 'swot', 'mistake', 'diary'];
const byId = new Map(TEMPLATES.map((t) => [t.id, t]));

// ---------- 縮圖：把前面幾塊畫成一張小紙 ----------
const cell = (b, i) => {
  const s = plain(b.content || '').split('\n')[0];
  if (b.type === 'heading') return html`<b key=${i} data-l=${b.level}>${s}</b>`;
  if (b.type === 'table') { const rows = b.rows.slice(0, 4), n = Math.min(4, rows[0]?.length || 1); return html`<span key=${i} class="is-tb" style=${{ '--n': n }}>${rows.flatMap((r, y) => r.slice(0, n).map((c, x) => html`<i key=${y + '-' + x} class=${y ? '' : 'is-h'}>${plain(c).split('\n')[0]}</i>`))}</span>`; }
  if (b.type === 'checkbox') return html`<span key=${i} class="is-ck">${s || html`<u />`}</span>`;
  if (b.type === 'bullet' || b.type === 'numbered') return html`<span key=${i} class="is-li">${s || html`<u />`}</span>`;
  if (b.type === 'callout' || b.type === 'quote') return html`<span key=${i} class="is-q">${s || html`<u />`}</span>`;
  if (b.type === 'code') return html`<span key=${i} class="is-code"><u /><u /></span>`;
  return html`<span key=${i}>${s || html`<u />`}</span>`;
};
export const Mini = ({ blocks = [], type }) => {
  const zones = blocks.some((b) => b.zone), of = (z, n) => blocks.filter((b) => (b.zone || null) === z).slice(0, n).map(cell);
  return html`<span class=${cx('nttp-mini', zones && 'is-zoned')} data-type=${type} aria-hidden="true">${zones ? html`<span>${of('cue', 5)}</span><span>${of(null, 7)}</span><span>${of('sum', 3)}</span>` : of(null, 14)}</span>`;
};
const shape = new Map();
const lookOf = (t, body) => { const k = t.id; if (!shape.has(k)) shape.set(k, fillTemplate({ ...t, body }, {}, { now: nowISO() })); return shape.get(k); };
function Card({ t, onOpen }) {
  const [look, set] = useState(() => (t.own ? t : shape.get(t.id)));
  useEffect(() => { if (t.own || look) return; let on = true; loadGroup(t.group).then((d) => on && set(lookOf(t, d[t.id])), () => {}); return () => { on = false; }; }, [t.id]);
  return html`<button type="button" class="nttp-card" onClick=${() => onOpen(t.id)}><${Mini} blocks=${look?.blocks} type=${look?.type} /><b>${t.title}</b><small>${t.desc || (t.own ? '我的模板' : '')}</small></button>`;
}
const has = (t, q) => found([t.title, t.desc, t.group && groupName(t.group), ...(t.also || [])], q);

export function Browse({ onUse, openId, onOpen, onEdit, onNew }) {
  const [inner, setInner] = useState(null), id = onOpen ? openId : inner, open = onOpen || setInner;
  const [g, setG] = useState(() => settings.peek('notes.tpl.group', 'pick')), [q, setQ] = useState(''), mine = myTemplates().map(asTemplate), rail = useRef();
  const go = (v) => { setG(v); setQ(''); settings.set('notes.tpl.group', v); };
  useEffect(() => { rail.current?.querySelector('.is-on')?.scrollIntoView?.({ block: 'nearest', inline: 'center' }); }, [g, id]);
  if (id) return html`<${Detail} key=${id} id=${id} onUse=${onUse} back=${() => open(null)} onEdit=${onEdit} onOpen=${open} />`;
  const list = q.trim() ? [...mine, ...TEMPLATES].filter((t) => has(t, q.trim())) : g === 'mine' ? mine : g === 'pick' ? PICKS.map((x) => byId.get(x)) : TEMPLATES.filter((t) => t.group === g);
  const cats = [['pick', '推薦', 'star'], ['mine', '我的', 'stamp', mine.length], ...GROUPS.map((x) => [x.id, x.name, x.icon])];
  return html`<div class="nttp"><${Search} value=${q} onInput=${setQ} placeholder=${`搜尋 ${TEMPLATES.length + mine.length} 份模板`} />
    <div class="nttp-body"><nav class="nttp-rail" aria-label="分類" ref=${rail}>${cats.map(([v, n, ic, c]) => html`<button type="button" key=${v} class=${!q.trim() && g === v ? 'is-on' : ''} aria-current=${g === v ? 'true' : undefined} onClick=${() => go(v)}><${Icon} n=${ic} />${n}${c ? html`<em>${c}</em>` : ''}</button>`)}</nav>
    ${list.length ? html`<div class="nttp-grid">${list.map((t) => html`<${Card} key=${t.id} t=${t} onOpen=${open} />`)}</div>`
      : g === 'mine' && !q.trim() ? html`<${Empty} small art=${html`<${Chizu} state="create" label="" size=${92} />`} title="還沒有自己的模板" text="在任何一則筆記按「更多 → 存成模板」，下次就能直接用。" action=${onNew && html`<${Btn} icon="plus" onClick=${onNew}>從空白做一份</${Btn}>`} />`
        : html`<${Empty} small icon="search" title="沒有這樣的模板" text="換個詞，或用一句話生一份。" />`}</div></div>`;
}

// ---------- 一份模板：左邊填空，右邊看長相 ----------
const suggestions = { project: () => store.all('project').map(titleOf), course: () => store.all('course').map(titleOf), people: () => store.all('person').map(titleOf) };
function Blank({ v, value, set }) {
  const tips = (suggestions[v.id]?.() || []).filter(Boolean).slice(0, 4), text = Array.isArray(value) ? value.join('、') : value ?? '';
  if (v.type === 'date') return html`<${DateField} value=${value || today()} onChange=${set} clear=${false} label=${v.label} />`;
  if (v.type === 'time') return html`<${TimeField} value=${value || v.default} onChange=${set} clear=${false} label=${v.label} />`;
  if (v.type === 'number') return html`<${Stepper} value=${+(value || v.default || 1)} min=${1} max=${60} onChange=${set} label=${v.label} />`;
  if (v.type === 'select') return html`<${Options} cols=${Math.min(3, v.options.length)} value=${value || v.default} onChange=${set} options=${v.options.map((o) => ({ v: o, label: o }))} />`;
  if (v.type === 'area') return html`<${Area} value=${text} onInput=${set} rows=${3} aria-label=${v.label} />`;
  const add = (t) => set(v.type === 'list' ? [...new Set([...listOf(text), t])].join('、') : t);
  return html`<${Input} value=${text} onInput=${set} placeholder=${v.type === 'list' ? '用頓號分開' : ''} aria-label=${v.label} />${tips.length > 0 && html`<div class="nttp-tips">${tips.map((t) => html`<${Chip} key=${t} onClick=${() => add(t)}>${t}</${Chip}>`)}</div>`}`;
}
/** 筆記內容的唯讀樣子。課堂筆記的重點欄、總結照它真正的版面排 */
export function Paper({ blocks }) {
  if (!blocks.some((b) => b.zone)) return html`<${BlockView} blocks=${blocks} />`;
  const of = (z) => blocks.filter((b) => (b.zone || null) === z), part = (z, name) => html`<section><h4>${name}</h4><${BlockView} blocks=${of(z)} /></section>`;
  return html`<div class="nttp-zones">${part('cue', '重點與提問')}${part(null, '筆記')}${part('sum', '總結')}</div>`;
}
function Detail({ id, onUse, back, onEdit, onOpen }) {
  const [got, bad] = useAsync(async () => ({ t: await templateOf(id) }), [id, store.get(id)?.updatedAt]), t = got?.t, [vals, setVals] = useState({}), [wait, setWait] = useState(false);
  const vars = useMemo(() => (t ? varsOf(t) : []), [t]), made = useMemo(() => t && fillIn(t, vals), [t, vals]);
  if (!got && !bad) return html`<div class="nttp-one"><${Skeleton} lines=${8} /></div>`;
  if (!t) return html`<${Empty} small icon="stamp" title="這份模板不在了" action=${html`<${Btn} onClick=${back}>看其他模板</${Btn}>`} />`;
  const use = async () => { setWait(true); try { await onUse(made); } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setWait(false); } };
  const copy = () => { const n = addTemplate({ title: t.own ? t.title + '（另一份）' : t.title, desc: t.desc, icon: t.icon, ...(t.own ? { name: t.name, type: t.type, tags: t.tags, vars: t.vars, blocks: t.blocks } : rawOf(t)) }, '複製模板'); onEdit(n.id); };
  const isDaily = dailyId() === t.id, more = (e) => menu(e.currentTarget, [
    { label: '每日筆記都用這份', icon: 'sun', checked: isDaily, run: () => setDaily(isDaily ? null : t.id, t.title) },
    onEdit && t.own && { label: '改內容', icon: 'pencil', run: () => onEdit(t.id) },
    onEdit && { label: '複製一份來改', icon: 'copy', run: copy },
    t.own && { label: '分享成檔案', icon: 'share', run: async () => { const f = await toFile([t]); download(f.text, f.name, 'application/json'); } },
    t.own && '-', t.own && { label: '移到垃圾桶', icon: 'trash-2', danger: true, run: () => { store.remove(t.id, { label: '刪除模板' }); toast(`「${t.title}」已移到垃圾桶`, { undo: true, icon: 'trash-2' }); back(); } }
  ].filter(Boolean), { title: t.title });
  return html`<div class="nttp-one"><header><${IconBtn} n="arrow-left" label="回到模板" onClick=${back} /><div><h2>${t.title}</h2><p>${t.desc}</p></div><${IconBtn} n="ellipsis" label="更多" onClick=${more} /></header>
    <div class="nttp-form">${vars.map((v) => html`<${Field} key=${v.id} label=${v.label}><${Blank} v=${v} value=${vals[v.id]} set=${(x) => setVals((o) => ({ ...o, [v.id]: x }))} /></${Field}>`)}
      <footer><${Btn} kind="primary" block busy=${wait} onClick=${use}>用這份開始寫</${Btn}></footer></div>
    <article class="nttp-paper"><h1>${made.title}</h1><${Paper} blocks=${made.blocks} /></article></div>`;
}
// 內建模板拿來改：變數原樣留著（填成 {{…}} 自己），重複與條件先展開一次
function rawOf(t) {
  const vars = varsOf(t), keep = Object.fromEntries(vars.map((v) => [v.id, v.type === 'number' ? v.default || 3 : v.type === 'select' ? v.default : `{{${v.id}}}`]));
  const r = fillTemplate({ ...t, body: t.body.replace(/\{\{((?:monday|sunday|date)[^{}]*)\}\}/g, '⟦$1⟧') }, { ...keep, date: today() }, { now: nowISO() }), back = (x) => (typeof x === 'string' ? x.replace(/⟦(.*?)⟧/g, '{{$1}}') : Array.isArray(x) ? x.map(back) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, back(y)])) : x);
  return { name: back(r.title), type: r.type, tags: r.tags, blocks: back(r.blocks), vars: t.vars };
}
