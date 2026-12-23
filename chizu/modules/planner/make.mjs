// 新目標：先說一句話，芝芝（或離線規則）寫出第一版，再一題一題改到像自己的。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { today, fmtShort } from '../../core/time.mjs';
import { Page, Btn, Input, Area, Field, Seg, Chip, Icon, DateField, Stepper, cx, toast } from '../../core/ui.mjs';
import { GOAL_LEVELS, periodOf, rangeOf, nameOf } from './periods.mjs';
import { draftGoal, measureFor } from './smart.mjs';
import { createGoal, goalOf, newKR } from './goals.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Who, goalLink } from './parts.mjs';

const IDEAS = ['三個月內考過日檢 N3', '年底前存到五萬元', '每週運動三次', '把遊戲的第一章做完'];
export default function MakeGoal({ query = {} }) {
  const pane = usePane(), first = GOAL_LEVELS.some((l) => l.v === query.level) ? query.level : 'quarter', [level, setLevel] = useState(first), period = level === first && query.period ? periodOf(level, rangeOf(level, query.period).from) : periodOf(level, today());
  const [text, setText] = useState(query.text || ''), [d, setD] = useState(null), [busy, setBusy] = useState(false), ctl = useRef(null), parent = goalOf(query.parent); useEffect(() => () => ctl.current?.abort(), []);
  const ask = async () => {
    if (!text.trim() || busy) return; const c = ctl.current = new AbortController(); setBusy(true);
    try { const r = await draftGoal(text.trim(), { level, period, signal: c.signal }); setD({ ...r, why: r.pictures[0] || '', ways: r.ways.map((w, i) => ({ ...w, on: i === 0 })) }); } catch { /* 按了返回 */ }
    setBusy(false);
  };
  if (!d) return html`<${Page} class="pl is-make" title="新目標" back=${pane.back} foot=${html`<${Btn} kind="primary" size="l" block busy=${busy} disabled=${!text.trim()} onClick=${ask}>${busy ? '正在寫第一版' : '接著'}</${Btn}>`}>
    <div class="pl-form"><${Field} label="想完成什麼？"><${Area} auto rows=${2} value=${text} onInput=${setText} onEnter=${ask} placeholder="用一句話說，例如：三個月內考過日檢 N3" aria-label="想完成什麼" /></${Field}>
      ${!text.trim() && html`<div class="cz-chips">${IDEAS.map((x) => html`<${Chip} key=${x} class="is-ghost" onClick=${() => setText(x)}>${x}</${Chip}>`)}</div>`}
      <${Field} label="放在哪一段時間"><${Seg} block label="放在哪一段時間" value=${level} onChange=${setLevel} options=${GOAL_LEVELS.map((l) => ({ v: l.v, label: l.v === first && query.period && period !== periodOf(l.v, today()) ? nameOf(l.v, period) : l.label }))} /></${Field}>
      ${parent && html`<p class="pl-tip">會放在「${titleOf(parent)}」底下。</p>`}</div></${Page}>`;
  return html`<${Review} d=${d} setD=${setD} level=${level} period=${period} parent=${parent} pane=${pane} onBack=${() => setD(null)} />`;
}
/** 三題：要做到什麼、怎麼知道做到了、什麼時候前 */
function Review({ d, setD, level, period, parent, pane, onBack }) {
  const set = (p) => setD({ ...d, ...p }), on = d.ways.filter((w) => w.on), end = rangeOf(level, period).to, toggle = (i) => { const n = d.ways.map((w, k) => (k === i ? { ...w, on: !w.on } : w)); if (n.some((w) => w.on)) set({ ways: n }); }, change = (i, p) => set({ ways: d.ways.map((w, k) => (k === i ? { ...w, measure: { ...w.measure, ...p } } : w)) });
  const save = () => {
    if (!d.title.trim()) return toast('先寫要做到什麼', { icon: 'target' });
    const g = store.tx('新增目標', () => {
      const made = (w) => { const m = measureFor(w, d.due); if (m.by !== 'habit') return m; const h = store.create('habit', { title: w.habit || d.title.trim(), schedule: m.perWeek >= 7 ? { type: 'daily' } : { type: 'weekly', times: m.perWeek }, target: 1, unit: '次' }); return { ...m, habitId: h.id }; };
      const base = { title: d.title.trim(), why: d.why.trim(), level, period, due: d.due, parentId: parent?.id || null };
      if (on.length > 1) return createGoal({ ...base, method: 'okr', keyResults: on.map((w) => { const m = made(w); return newKR({ title: w.label, ...m, by: m.by }); }) });
      return createGoal({ ...base, method: 'smart', measure: made(on[0]) });
    });
    pane.go(goalLink(g) + '?split=1', { replace: true });
  };
  return html`<${Page} class="pl is-make" title="這樣對嗎？" back=${onBack} foot=${html`<${Btn} kind="primary" size="l" block onClick=${save}>就這樣定下來</${Btn}>`}><div class="pl-form"><${Who} by=${d.by} />
    <${Field} label="要做到什麼"><${Input} value=${d.title} onInput=${(title) => set({ title })} aria-label="要做到什麼" maxlength=${60} /></${Field}>
    <${Field} label="做到的那天，會是什麼樣子？"><${Input} value=${d.why} onInput=${(why) => set({ why })} aria-label="做到的樣子" placeholder="可以留白" />${d.pictures.length > 1 && html`<div class="cz-chips pl-gap">${d.pictures.map((p) => html`<${Chip} key=${p} on=${d.why === p} onClick=${() => set({ why: p })}>${p}</${Chip}>`)}</div>`}</${Field}>
    <${Field} label="怎麼知道做到了？" hint=${d.ways.length > 1 ? (on.length > 1 ? `${on.length} 個結果會一起算進度` : '可以選不只一個，會一起算進度') : ''}><div class="pl-ways">${d.ways.map((w, i) => html`<div key=${w.label} class=${cx(w.on && 'is-on')}><button type="button" role="checkbox" aria-checked=${!!w.on} onClick=${() => toggle(i)}><i>${w.on && html`<${Icon} n="check" />`}</i><b>${sayWay(w)}</b></button>${w.on && html`<${Tune} m=${w.measure} onChange=${(p) => change(i, p)} />`}</div>`)}</div></${Field}>
    <${Field} label="什麼時候前？"><div class="cz-chips">${d.dues.map((x) => html`<${Chip} key=${x} on=${d.due === x} onClick=${() => set({ due: x })}>${x === end ? `${fmtShort(x)}・${nameOf(level, period)}底` : fmtShort(x)}</${Chip}>`)}<${DateField} size="s" value=${d.dues.includes(d.due) ? null : d.due} placeholder="別的日子" clear=${false} min=${today()} label="別的日子" onChange=${(due) => due && set({ due })} /></div></${Field}></div></${Page}>`;
}
// 改了數字，標題的說法跟著變
const sayWay = (w) => { const m = w.measure; return m.by === 'habit' ? (m.perWeek >= 7 ? '每天做' : `每週 ${m.perWeek} 次`) : m.by === 'number' && /[\d,]+/.test(w.label) ? w.label.replace(/[\d,]+/, m.target.toLocaleString('en-US')) : w.label; };
function Tune({ m, onChange }) {
  if (m.by === 'habit') return html`<div class="pl-tune"><span>一週</span><${Stepper} label="一週幾次" value=${m.perWeek} min=${1} max=${7} unit="次" onChange=${(perWeek) => onChange({ perWeek })} /></div>`;
  if (m.by === 'number') return html`<div class="pl-tune"><span>做到</span><${Input} type="number" inputmode="decimal" value=${String(m.target)} aria-label="數量" onInput=${(v) => { const n = parseFloat(v); if (n > 0) onChange({ target: n }); }} /><${Input} value=${m.unit} maxlength=${6} placeholder="單位" aria-label="單位" onInput=${(unit) => onChange({ unit })} /></div>`;
  return null;
}
