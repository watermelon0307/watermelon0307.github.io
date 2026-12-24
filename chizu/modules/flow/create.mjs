// UI-003 說一句話就生成自動化：左邊說要做什麼、回答不確定的地方，右邊看著流程一步一步長出來。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Icon, Area, Input, Seg, Field, Select, TimeField, DateField, Note, toast, cx } from '../../core/ui.mjs';
import { generateFlow, editFlow, explainFlow, estimate, validate, neededPermissions, setNode, nodeType, triggerType, MODES, describeTrigger } from '../../flow/index.mjs';
import { permInfo } from '../../flow/nodes/perms.mjs';
import { listen, canListen, listening } from '../../core/speech.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Title } from './studio.mjs';
import { newBlank } from './first.mjs';
import { FlowField } from './fields.mjs';
import { Mini } from './mini.mjs';
import { turn, launch, coinText } from './parts.mjs';

const IDEAS = ['每天早上七點整理今天的行程和待辦，寫成一份簡報', '新增筆記後自動加上標籤', '會議結束後新增待辦「整理會議記錄」', '每天早上八點看天氣，如果會下雨就提醒我帶傘', '每週日晚上整理這週的花費，先給我看再寫成筆記', '每天晚上備份所有筆記'];

function Speak({ onText }) {
  const run = useRef(null), on = listening.value === 'flow-new'; useEffect(() => () => run.current?.stop(), []);
  if (!canListen()) return null;
  const go = () => { if (on) return run.current?.stop(); run.current = listen({ who: 'flow-new', onText }); run.current.done.catch((e) => toast(e.message, { tone: 'warn' })); };
  return html`<${Btn} icon=${on ? 'square' : 'mic'} kind="plain" onClick=${go}>${on ? '說完了' : '用說的'}</${Btn}>`;
}
// 一個沒說清楚的地方：給常用的選項，也可以自己填
function Ask({ q, value, onPick }) {
  const v = value ?? q.value, other = q.options.length > 0 && v && !q.options.some((o) => String(o.value) === String(v));
  const own = q.input === 'time' || q.id === 'time' ? html`<${TimeField} value=${v || null} label=${q.text} onChange=${onPick} />` : q.input === 'date' ? html`<${DateField} value=${v || null} label=${q.text} onChange=${onPick} />` : q.input === 'url' ? html`<${Input} value=${v || ''} placeholder="https://example.com/feed.xml" aria-label=${q.text} onChange=${onPick} />` : null;
  return html`<${Field} label=${q.text}><div class="fs-ask-o">${q.options.length > 4 || q.options.some((o) => o.label.length > 6) ? html`<${Select} label=${q.text} value=${v} options=${q.options.map((o) => ({ v: o.value, label: o.label }))} onChange=${onPick} />` : q.options.length > 0 && html`<${Seg} label=${q.text} value=${other ? '' : v} options=${q.options.map((o) => ({ v: o.value, label: o.label }))} onChange=${onPick} />`}${own}</div></${Field}>`;
}
// 必填但還空著的欄位，直接在這裡補
function Fill({ flow, onChange }) {
  const gaps = validate(flow).filter((x) => x.level === 'error' && x.field), at = (id) => (id === 'trigger' ? { def: triggerType(flow.trigger.type), val: flow.trigger, name: '什麼時候開始' } : { def: nodeType(flow.nodes.find((n) => n.id === id)?.type), val: flow.nodes.find((n) => n.id === id)?.params, name: flow.nodes.find((n) => n.id === id)?.name });
  const [open, set] = useState([]), keys = [...new Set([...open, ...gaps.map((g) => g.node + '|' + g.field)])];
  useEffect(() => { if (keys.length !== open.length) set(keys); });                 // 填好了也先留在畫面上，不會打到一半消失
  if (!keys.length) return null;
  return html`<section class="fs-fill"><h2>還差這些</h2>${keys.map((k) => { const [id, fid] = k.split('|'), n = at(id), f = n.def?.fields?.find((x) => x.id === fid); return f && n.val ? html`<${FlowField} key=${k} f=${{ ...f, label: `${n.name}：${f.label}`, vars: false, options: typeof f.options === 'function' ? f.options(n.val) : f.options }} value=${n.val[fid]} flow=${flow} onChange=${(v) => onChange(id === 'trigger' ? setNode(flow, 'trigger', { [fid]: v }) : setNode(flow, id, { params: { ...n.val, [fid]: v } }))} />` : null; })}</section>`;
}
const costText = (flow) => { const e = estimate(flow); return e.perRun[1] ? `每次大約 ${e.perRun[0] === e.perRun[1] ? '' : e.perRun[0] + '–'}${coinText(e.perRun[1])}` : '不用虹幣'; };

export default function Create({ route }) {
  const pane = usePane(), first = String(route.query.text || '').trim(), [text, setText] = useState(first), [got, setGot] = useState(null), [flow, setFlow] = useState(null), [ans, setAns] = useState({}), [step, setStep] = useState(''), [more, setMore] = useState(''), [err, setErr] = useState(null), stop = useRef(null), said = useRef(''), out = useRef();
  const busy = !!step, narrow = pane.size === 'narrow';
  usePlace({ title: '建立自動化', ids: [], text: () => (flow ? explainFlow(flow) : text) });
  async function run(t = text, answers = {}) {
    t = t.trim(); if (!t) return; stop.current?.abort(); const c = (stop.current = new AbortController()); setErr(null); setStep('看你說的時間和步驟'); if (t !== said.current) { setFlow(null); setGot(null); }
    try { const r = await generateFlow(t, { answers, signal: c.signal, onStep: (s) => !c.signal.aborted && setStep(s.text) }); if (c.signal.aborted) return; said.current = t; setGot(r); setFlow(r.flow); if (narrow) setTimeout(() => out.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); } catch (e) { if (!c.signal.aborted) setErr(e); }
    if (!c.signal.aborted) setStep('');
  }
  useEffect(() => { if (first) run(first); return () => stop.current?.abort(); }, []);
  const answer = (id, v) => { const next = { ...ans, [id]: v }; setAns(next); run(said.current, next); };
  const change = async () => { const t = more.trim(); if (!t) return; setStep('照你說的修改'); try { const r = await editFlow(flow, t); if (r.changes.length) { setFlow(r.flow); setMore(''); toast(r.changes.map((c) => c.text).slice(0, 2).join('；')); } else toast(r.left?.length ? `沒聽懂「${r.left[0]}」，換個說法試試` : '看起來和原本一樣，沒有改動', { tone: 'warn' }); } catch (e) { toast(e.message, { tone: 'bad' }); } setStep(''); };
  const keep = () => { const { id, ...data } = flow; return store.create('flow', data, { label: `建立「${flow.title}」` }); };
  const save = async () => { const f = keep(); const ok = f.trigger.type === 'manual' ? (toast(`已建立「${f.title}」，想用的時候按一下`, { tone: 'ok' }), true) : await turn(f, true, pane); pane.go(ok ? '#/flow' : '#/flow/edit/' + f.id); };
  const bad = flow ? validate(flow).filter((x) => x.level === 'error') : [], perms = flow ? neededPermissions(flow).map(permInfo) : [], outside = perms.filter((p) => ['external', 'share', 'delete'].includes(p.level));
  const qs = got?.questions?.filter((q) => q.options.length || q.input) || [];
  return html`<${Page} class="fs-new" wide title=${html`<${Title}>建立自動化</${Title}>`} actions=${html`<${Btn} kind="plain" onClick=${() => newBlank(pane)}>從空白開始</${Btn}>`}>
    <div class=${cx('fs-new-in', flow && 'has-flow')}>
      <div class="fs-new-l"><form class="fs-say" onSubmit=${(e) => { e.preventDefault(); setAns({}); run(); }}><label for="fs-new-t">想讓什麼自動完成？</label>
        <${Area} id="fs-new-t" rows=${flow ? 2 : 3} auto=${!first} value=${text} onInput=${setText} onEnter=${() => { setAns({}); run(); }} placeholder="說時間、要看什麼、做成什麼，例如：每天早上七點整理今天的行程和待辦，寫成一份簡報" />
        <footer><${Speak} onText=${(t) => setText(t)} /><span class="sp" /><${Btn} kind=${flow && text.trim() === said.current ? undefined : 'primary'} type="submit" icon="sparkles" disabled=${!text.trim()} busy=${busy && !flow}>${flow ? '重新安排' : '讓芝芝安排'}</${Btn}></footer></form>
        ${busy && html`<p class="fs-think" role="status"><i /><i /><i />${step}</p>`}
        ${err && html`<${Note} tone="bad">${err.message}</${Note}>`}
        ${!flow && !busy && html`<div class="fs-ideas is-list" role="group" aria-label="試試這些">${IDEAS.map((t) => html`<button type="button" key=${t} onClick=${() => { setText(t); setAns({}); run(t); }}>${t}<${Icon} n="arrow-right" /></button>`)}</div>`}
        ${flow && html`<p class="fs-told-it">${explainFlow(flow)}</p>
          ${got.notes?.length > 0 && html`<${Note} tone="warn">${got.notes.join('；')}</${Note}>`}
          ${qs.length > 0 && html`<section class="fs-asks"><h2>這樣對嗎</h2>${qs.map((q) => html`<${Ask} key=${q.id} q=${q} value=${ans[q.id]} onPick=${(v) => answer(q.id, v)} />`)}</section>`}
          <${Fill} key=${said.current} flow=${flow} onChange=${setFlow} />
          <section class="fs-how"><h2>執行方式</h2><${Seg} block label="執行方式" value=${flow.executionMode} options=${MODES.filter((m) => ['auto', 'approval', 'draft'].includes(m.id)).map((m) => ({ v: m.id, label: m.name }))} onChange=${(v) => setFlow({ ...flow, executionMode: v })} /><small>${MODES.find((m) => m.id === flow.executionMode)?.desc}</small></section>
          <form class="fs-more" onSubmit=${(e) => { e.preventDefault(); change(); }}><${Icon} n="sparkles" /><input value=${more} onInput=${(e) => setMore(e.currentTarget.value)} placeholder="想改什麼，例如：改成晚上八點" aria-label="用說的修改" enterkeyhint="done" /><${Btn} size="s" type="submit" disabled=${!more.trim()}>修改</${Btn}></form>`}
      </div>
      ${flow && html`<div class="fs-new-r" ref=${out}><header><b>${flow.title}</b><span>${describeTrigger(flow.trigger)}</span></header><div class="fs-stage"><${Mini} flow=${flow} reveal /></div>
        <dl><div><dt>費用</dt><dd>${costText(flow)}</dd></div><div><dt>會用到</dt><dd>${perms.map((p) => p.name).join('、') || '不用權限'}</dd></div>${outside.length > 0 && html`<div><dt>會送到外面</dt><dd>${outside.map((p) => p.name).join('、')}</dd></div>`}</dl>
        <footer><${Btn} kind="plain" icon="workflow" onClick=${() => pane.go('#/flow/edit/' + keep().id)}>調整步驟</${Btn}><span class="sp" /><${Btn} icon="eye" disabled=${bad.length > 0} onClick=${() => { const f = keep(); launch(f, pane, { mode: 'draft' }); }}>先試跑</${Btn}><${Btn} kind="primary" disabled=${bad.length > 0} onClick=${save}>${flow.trigger.type === 'manual' ? '儲存' : '儲存並啟用'}</${Btn}></footer></div>`}
    </div></${Page}>`;
}
