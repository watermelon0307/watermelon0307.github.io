// 流程：交給 Flow 在背景做的事。看得到每一條什麼時候跑、會不會先問你；也能從現成的加一條。
import { html, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { usePane } from '../../../core/router.mjs';
import { Icon, IconBtn, Btn, Seg, Field, Input, Select, Toggle, Note, menu, confirm, sheet, toast, loadCSS } from '../../../core/ui.mjs';
import { stepsToAsk, asksForNothing } from '../../../genesis/flow-mode.mjs';
import { uniqueId } from '../../../genesis/index.mjs';
import { MODES } from '../../../flow/index.mjs';
import { modeInfo, turn, launch, triggerText, upcoming, dayAt } from '../../flow/parts.mjs';
import { isYearly } from '../apps/days.mjs';
import { recipes, whenBecomes, beforeDue, pickFields, dayFields, dueFields } from './recipes.mjs';

loadCSS(new URL('../../flow/style.css', import.meta.url).href);                      // 問權限的對話框和 Flow 用同一個
const quote = (l) => l.map((x) => `「${x}」`).join('、');

// ---------- 做的事 ----------
/** 換執行方式。改成完全自動、又有會送出去或花額度的步驟時，先說清楚 */
async function setMode(f, mode, own) {
  if (mode === f.executionMode) return; const risky = mode === 'auto' ? stepsToAsk(f, own) : [], why = [...new Set(risky.map((x) => x.why))].join('、');
  if (risky.length && !(await confirm({ title: '改成完全自動？', text: `${quote(risky.slice(0, 3).map((x) => x.name))}${why}。改了以後會直接做，不會每次先給你看。`, ok: '改成完全自動' }))) return;
  store.update(f.id, { executionMode: mode, modeSet: true }, { label: `「${f.title}」改成${modeInfo(mode).name}` }); toast(`「${f.title}」改成${modeInfo(mode).name}了`, { undo: true });
}
async function runNow(f, pane) {
  const run = await launch(f, pane, { open: false }); if (!run) return; toast('開始跑了');
  const r = await run.done.catch((e) => ({ status: 'failed', error: e })); if (r?.status === 'failed') toast(`沒有跑完：${r.error?.message || r.error || '到執行紀錄看看是哪一步'}`, { tone: 'bad' }); else if (r?.status === 'completed') toast('跑完了', { tone: 'ok' });
}
async function drop(ed, { a, f }) { if (!(await confirm({ title: `刪除「${a.name}」`, text: '這條流程會停下來並移到垃圾桶。', ok: '刪除', danger: true }))) return; await ed.save((s) => ({ ...s, automations: s.automations.filter((x) => x.id !== a.id) }), '刪除流程'); if (f) store.remove([f.id]); }
/** 加一條：先關著，順手就能打開 */
async function add(ed, r, pane) {
  const id = uniqueId('auto', ed.peek().automations.map((a) => a.id));
  try { await ed.save((s) => ({ ...s, automations: [...s.automations, { id, name: r.name, ...(r.desc && { desc: r.desc }), flow: r.flow }] }), `加入流程「${r.name}」`); } catch (e) { toast(e.message, { tone: 'bad' }); return false; }
  toast('加好了，打開開關才會開始跑。', { action: { label: '現在打開', run: () => turn(store.peek(store.peek(ed.id).flows[id]), true, pane) }, ms: 7000 }); return true;
}

// ---------- 畫面 ----------
export function Flows({ ed }) {
  const pane = usePane(), app = ed.app, spec = ed.spec, own = Object.values(app.tables || {}), alive = (id) => { const f = id && store.get(id); return f && !f.deletedAt ? f : null; }, rows = spec.automations.map((a) => ({ a, f: alive(app.flows?.[a.id]) }));
  const tables = spec.tables.filter((t) => !t.kind), [at, setAt] = useState(''), t = tables.find((x) => x.id === at) || tables[0];
  return html`<div class="gb-page"><div class="gb-page-in"><p class="gb-dim">時間到了、資料改了就自動做。芝芝開著的時候才會跑；關著時錯過的，下次打開會問要不要補跑。</p>
    <${OldOnes} flows=${rows.map((r) => r.f).filter((f) => f && asksForNothing(f, own))} />${rows.length > 0 && html`<div class="gb-flows">${rows.map((r) => html`<${Row} key=${r.a.id} ed=${ed} r=${r} own=${own} pane=${pane} />`)}</div>`}
    <section class="gb-group"><h3>${rows.length ? '再加一條' : '從這些開始'}<span class="sp" />${tables.length > 1 && html`<${Select} label="哪一種資料" value=${t.id} options=${tables.map((x) => ({ v: x.id, label: x.name, icon: x.icon }))} onChange=${setAt} />`}</h3>
      ${t ? html`<div class="gb-recipes">${recipes(spec, t).map((r) => html`<button type="button" key=${r.name} aria-haspopup=${r.ask ? 'dialog' : undefined} onClick=${() => (r.ask ? openAsk(ed, t, r, pane) : add(ed, r, pane))}><${Icon} n=${r.icon} /><span><b>${r.name}</b><small>${r.sub}</small></span><${Icon} n=${r.ask ? 'chevron-right' : 'plus'} /></button>`)}</div>` : html`<${Note} icon="database">先到「資料」建一張資料表，就能在資料變動時自動做事。</${Note}>`}</section></div></div>`;
}
/** 以前裝的都是每次先問。不替人改，說一聲、按一下就好 */
function OldOnes({ flows }) {
  if (!flows.length) return null; const all = (patch, label) => store.tx(label, () => flows.forEach((f) => store.update(f.id, { ...patch, modeSet: true })));
  return html`<div class="gb-flow-ask" role="note"><${Icon} n="shield-check" /><p><b>${flows.length > 1 ? `有 ${flows.length} 條流程` : `「${flows[0].title}」`}每次都會先問你，按了才動手</b><small>它${flows.length > 1 ? '們' : ''}只會通知你、記這個應用自己的資料和待辦，可以直接做。</small></p><span><${Btn} size="s" onClick=${() => { all({ executionMode: 'auto' }, '流程改成完全自動'); toast('改成完全自動了', { undo: true }); }}>改成完全自動</${Btn}><${Btn} size="s" kind="plain" onClick=${() => all({}, '流程照舊先問')}>照舊先問我</${Btn}></span></div>`;
}
function Row({ ed, r, own, pane }) {
  const { a, f } = r, remake = () => ed.save((s) => ({ ...s, automations: s.automations.map((x) => (x.id === a.id ? { ...x } : x)) }), '重建流程').catch((e) => toast(e.message, { tone: 'bad' })), more = (e) => menu(e.currentTarget, [f && { label: '現在跑一次', icon: 'play', run: () => runNow(f, pane) }, f && { label: '執行紀錄', icon: 'history', run: () => pane.go('#/flow/runs?flow=' + f.id) }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: () => drop(ed, r) }].filter(Boolean), { title: a.name });
  if (!f) return html`<article><span class="gb-flow-i"><${Icon} n="workflow" /></span><div class="gb-flow-t"><span><b>${a.name}</b><small>原本的流程不見了</small></span></div><${Btn} size="s" onClick=${remake}>重建</${Btn}><${IconBtn} n="ellipsis" label=${`${a.name}的更多`} onClick=${more} /></article>`;
  const now = modeInfo(f.executionMode), next = f.enabled && upcoming(f)[0], modes = (e) => menu(e.currentTarget, MODES.map((m) => ({ label: m.name, icon: m.icon, hint: m.desc, checked: m.id === f.executionMode, run: () => setMode(f, m.id, own) })), { title: '到了要做的時候' });
  return html`<article><span class="gb-flow-i"><${Icon} n="workflow" /></span><div class="gb-flow-t"><a href=${'#/flow/edit/' + f.id}><b>${f.title || a.name}</b><small>${triggerText(f)}${next ? `・下次 ${dayAt(next)}` : ''}</small></a><button type="button" class="gb-flow-m" aria-haspopup="menu" aria-label=${`${f.title}的執行方式：${now.name}`} onClick=${modes}><${Icon} n=${now.icon} />${now.name}<${Icon} n="chevron-down" /></button></div><${Toggle} on=${!!f.enabled} label=${`打開${a.name}`} onChange=${(on) => turn(f, on, pane)} /><${IconBtn} n="ellipsis" label=${`${a.name}的更多`} onClick=${more} /></article>`;
}

// ---------- 要先選一下的 ----------
const openAsk = (ed, t, r, pane) => sheet(({ close }) => html`<${r.ask === 'due' ? Due : Becomes} spec=${ed.peek()} t=${t} onAdd=${async (x) => { if (await add(ed, x, pane)) close(); }} />`, { title: r.name, size: 's' });
const Pick = ({ label, fields, value, onChange }) => fields.length > 1 && html`<${Field} label=${label}><${Select} label=${label} value=${value.id} options=${fields.map((f) => ({ v: f.id, label: f.name }))} onChange=${(id) => onChange(fields.find((f) => f.id === id))} /></${Field}>`;
function Becomes({ spec, t, onAdd }) {
  const fields = pickFields(t), days = dayFields(t), last = (f) => (f.options.find((o) => o.done) || f.options.at(-1)).name, [field, setField] = useState(fields[0]), [option, setOption] = useState(last(fields[0])), [act, setAct] = useState('todo'), [into, setInto] = useState(days.find((d) => /完|那天|結束/.test(d.name)) || days[0] || null);
  return html`<div class="cz-form"><${Pick} label="看哪一欄" fields=${fields} value=${field} onChange=${(f) => { setField(f); setOption(last(f)); }} /><${Field} label=${`「${field.name}」變成`}><${Select} label="變成哪一項" value=${option} options=${field.options.map((o) => ({ v: o.name, label: o.name }))} onChange=${setOption} /></${Field}>
    <${Field} label="就幫我"><${Seg} block label="就幫我" value=${act} options=${[{ v: 'todo', label: '加待辦' }, { v: 'tell', label: '通知我' }, ...(days.length ? [{ v: 'date', label: '補上日期' }] : [])]} onChange=${setAct} /></${Field}>${act === 'date' && html`<${Pick} label="今天的日期記到" fields=${days} value=${into} onChange=${setInto} />${days.length < 2 && html`<p class="gb-dim">今天的日期會記到「${into.name}」。</p>`}`}
    <${Btn} kind="primary" block onClick=${() => onAdd(whenBecomes(spec, t, { field, option, act, into }))}>加上這條流程</${Btn}></div>`;
}
const EARLY = [[0, '當天'], [1, '1 天'], [3, '3 天'], [7, '7 天']];
function Due({ spec, t, onAdd }) {
  const fields = dueFields(t), [field, setField] = useState(fields[0]), [days, setDays] = useState(3), [time, setTime] = useState('09:00'), said = beforeDue(spec, t, { field, days, time });
  return html`<div class="cz-form"><${Pick} label="看哪一欄" fields=${fields} value=${field} onChange=${setField} /><${Field} label="提早多久"><${Seg} block label="提早多久" value=${String(days)} options=${EARLY.map(([v, label]) => ({ v: String(v), label }))} onChange=${(v) => setDays(+v)} /></${Field}><${Field} label="每天幾點看"><${Input} type="time" value=${time} onInput=${(v) => v && setTime(v)} aria-label="每天幾點看" /></${Field}>
    <p class="gb-dim">${said.desc}${isYearly(field) ? '每年都會。' : ''}沒有的那天不會吵你。</p><${Btn} kind="primary" block onClick=${() => onAdd(said)}>加上這條流程</${Btn}></div>`;
}
