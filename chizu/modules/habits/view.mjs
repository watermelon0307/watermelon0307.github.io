// 習慣島。群島：每座島下面就是今天要按的那一下。點進去看月曆，漏記的可以補。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, iconOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { today, addMonths, monthGrid, startOfMonth, toDate, fmtDate, WEEK } from '../../core/time.mjs';
import { Page, Icon, IconBtn, Btn, Empty, EditText, Progress, Stepper, cx, menu, popover, toast, usePress } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { alive, isDue, wants, doneOn, valOn, goalOf, restOn, typeOf, weekDone, timesOf, whenOf, amountOf, streakOf, rateOf, stageOf, firstDay, hit, addOn, setOn, setRest, move } from './data.mjs';
import { Island } from './island.mjs';
import { openNew, openEdit } from './edit.mjs';

export default function Habits({ path, query }) { return path[0] ? html`<${One} key=${path[0]} id=${path[0]} />` : html`<${Shore} query=${query} />`; }

const setPaused = (h, on) => { store.update(h.id, { paused: on }, { label: on ? '先停一下' : '繼續養成' }); toast(on ? `「${titleOf(h)}」先停著，紀錄都留著` : `「${titleOf(h)}」繼續`, { undo: true }); };
function habitMenu(h, { go, here } = {}) {
  const T = today(), rest = restOn(h, T);
  return [{ label: '改設定', icon: 'sliders-horizontal', run: () => openEdit(h.id) }, !h.paused && !doneOn(h, T) && { label: rest ? '今天還是要做' : '今天休息', icon: 'moon', hint: rest ? undefined : '不會算中斷', run: () => { setRest(h.id, T, !rest); toast(rest ? '今天要做' : '今天休息，不算中斷', { undo: true }); } }, { label: h.paused ? '繼續養成' : '先停一下', icon: h.paused ? 'play' : 'pause', run: () => setPaused(h, !h.paused) },
    !here && { label: '往前移', icon: 'arrow-up', run: () => move(h.id, -1) }, !here && { label: '往後移', icon: 'arrow-down', run: () => move(h.id, 1) }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => { if (here) go('#/habits', { replace: true }); store.remove([h.id], { label: `刪掉「${titleOf(h)}」` }); toast(`「${titleOf(h)}」移到垃圾桶`, { undo: true, icon: 'trash' }); } }].filter(Boolean);
}
// 今天這一下：一次就好的打勾，要累積的加一
function Hit({ h, big }) {
  const T = today(), n = valOn(h, T), g = goalOf(h), ok = n >= g, u = h.unit || '次';
  return html`<button type="button" class=${cx('hi-hit', ok && 'is-on', big && 'is-big')} aria-pressed=${g === 1 ? ok : undefined} aria-label=${g === 1 ? `今天做了「${titleOf(h)}」` : `「${titleOf(h)}」加一${u}，現在 ${n}／${g}`} onClick=${(e) => { e.stopPropagation(); hit(h.id); }}><i style=${{ width: Math.min(100, (n / g) * 100) + '%' }} /><span><${Icon} n=${ok ? 'check' : g === 1 ? 'circle' : 'plus'} />${g === 1 ? (ok ? '今天做了' : '做了') : html`<em><b>${n}</b>/${g} ${u}</em>`}</span></button>`;
}
const status = (h) => { const T = today(), s = streakOf(h); if (h.paused) return '先停著'; if (restOn(h, T)) return '今天休息'; if (typeOf(h) === 'weekly') return `這週 ${weekDone(h)}/${timesOf(h)} 次`; return s.n > 1 ? `連續 ${s.n} ${s.unit}` : whenOf(h); };

function Tile({ h, go }) {
  const s = stageOf(h), T = today(), at = (a) => menu(a, habitMenu(h, { go }), { title: titleOf(h) }), press = usePress(at, (e) => { if (!e.target.closest('.hi-hit,.cz-ib')) go('#/habits/' + h.id); });
  return html`<article class=${cx('hi-tile', !isDue(h) && !doneOn(h, T) && 'is-off')} tabindex="0" aria-label=${titleOf(h)} style=${{ '--c': h.color || 'var(--matcha)' }} ...${press} onKeyDown=${(e) => { if (e.target === e.currentTarget && e.key === 'Enter') go('#/habits/' + h.id); }}>
    <${Island} id=${h.id} stage=${s.i} done=${doneOn(h, T)} paused=${h.paused} color=${h.color} />
    <header><${Icon} n=${iconOf(h)} /><h3>${titleOf(h)}</h3><${IconBtn} n="dots-three" size="s" label="更多" onClick=${(e) => at(e.currentTarget)} /></header><p>${status(h)}</p>
    ${h.paused ? html`<${Btn} size="s" onClick=${(e) => { e.stopPropagation(); setPaused(h, false); }}>繼續養成</${Btn}>` : html`<${Hit} h=${h} />`}</article>`;
}

function Shore({ query }) {
  const pane = usePane(), narrow = pane.size === 'narrow', all = alive(), T = today(), run = all.filter((h) => !h.paused), on = run.filter((h) => isDue(h) || doneOn(h, T)), off = run.filter((h) => !on.includes(h)), stop = all.filter((h) => h.paused), ok = on.filter((h) => doneOn(h, T)).length;
  const create = async (first) => { const h = await openNew(first); if (h) toast(`「${titleOf(h)}」是一片沙洲，做到第一次就會長出草地`, { undo: true }); };
  useEffect(() => { if (query.new != null) { pane.go('#/habits', { replace: true }); create(query.new ? { title: query.new } : {}); } }, [query.new]); usePlace({ title: '習慣島', ids: run.map((h) => h.id) });
  const group = (name, l) => l.length > 0 && html`<section class="hi-sec" key=${name || 'on'}>${name && html`<h3>${name}</h3>`}<div class="hi-grid">${l.map((h) => html`<${Tile} key=${h.id} h=${h} go=${pane.go} />`)}</div></section>`;
  return html`<${Page} class="hi" title="習慣島" sub=${on.length > 0 && (ok === on.length ? '今天的都做到了' : `今天做了 ${ok}/${on.length}`)} actions=${all.length > 0 && (narrow ? html`<${IconBtn} n="plus" label="新的習慣" onClick=${() => create()} />` : html`<${Btn} kind="primary" icon="plus" onClick=${() => create()}>新的習慣</${Btn}>`)}>
    ${!all.length ? html`<div class="hi-first"><${Island} id="hello" stage=${2} color="#B5CC95" /><h3>先養一個就好</h3><p>每個習慣是一座小島，做到的日子越多，上面長出越多東西。漏掉一天不會倒退。</p><${Btn} kind="primary" onClick=${() => create()}>養第一個習慣</${Btn}></div>` : html`${group('', on)}${group('今天不用做', off)}${group('先停著的', stop)}`}
  </${Page}>`;
}

// ── 一座島 ──
function Day({ h, d, m }) {
  const T = today(), g = goalOf(h), n = valOn(h, d), ok = n >= g, future = d > T, rest = restOn(h, d), out = d.slice(0, 7) !== m.slice(0, 7), need = d >= firstDay(h) && wants(h, d);
  const more = (a) => { if (!future) popover(a, ({ close }) => html`<${DayPick} id=${h.id} d=${d} close=${close} />`, { width: 260 }); }, press = usePress(more, (e) => { if (future) return; if (g > 1) more(e.currentTarget || e.target.closest('button')); else setOn(h.id, d, ok ? 0 : 1); });
  return html`<button type="button" class=${cx('hi-d', ok && 'is-on', !ok && n > 0 && 'is-part', d === T && 'is-today', out && 'is-out', rest && 'is-rest', !ok && !need && 'is-free')} disabled=${future} aria-pressed=${ok} aria-label=${`${fmtDate(d)}，${rest ? '休息' : ok ? '做到了' : n ? `${n}／${g}` : '沒有紀錄'}`} style=${{ '--p': Math.min(100, (n / g) * 100) + '%' }} ...${press}><i /><span>${rest ? html`<${Icon} n="moon" />` : +d.slice(8)}</span></button>`;
}
function DayPick({ id, d, close }) {
  const h = store.get(id), g = goalOf(h), n = valOn(h, d), rest = restOn(h, d);
  return html`<div class="cz-pick hi-dp"><header><b>${fmtDate(d)}</b></header>${g > 1 ? html`<div class="hi-form-r"><span>做了多少</span><${Stepper} value=${n} min=${0} max=${9999} unit=${h.unit} label="做了多少" onChange=${(v) => setOn(id, d, v)} /></div>` : html`<${Btn} icon=${n ? 'x' : 'check'} onClick=${() => { setOn(id, d, n ? 0 : 1); close(); }}>${n ? '這天沒做' : '這天有做'}</${Btn}>`}${n < g && html`<${Btn} kind="plain" icon="moon" onClick=${() => { setRest(id, d, !rest); close(); }}>${rest ? '不算休息' : '這天休息，不算中斷'}</${Btn}>`}</div>`;
}
function One({ id }) {
  const pane = usePane(), h = store.get(id), T = today(), [m, setM] = useState(startOfMonth(T)), first = settings.get('week.first', 1); usePlace(h ? { title: `習慣「${titleOf(h)}」`, ids: [id] } : { title: '習慣島', ids: [] });
  if (!h || h.deletedAt) return html`<${Page} class="hi" title="" back=${() => pane.go('#/habits')}><${Empty} icon="island" title="這個習慣已經不在了" text="可能刪掉了，到垃圾桶找得回來。" action=${html`<${Btn} onClick=${() => pane.go('#/habits', { replace: true })}>回到習慣島</${Btn}>`} /></${Page}>`;
  const s = stageOf(h), st = streakOf(h), r = rateOf(h), g = goalOf(h), n = valOn(h, T), dt = toDate(m), meta = [whenOf(h), amountOf(h) && `一天 ${amountOf(h)}`, h.reminders?.length && `${h.reminders.join('、')} 提醒`, h.cue && `接在「${h.cue}」後面`].filter(Boolean);
  return html`<${Page} class="hi hi-one" back=${() => pane.go('#/habits')} title=${html`<div><${EditText} tag="h1" value=${h.title} onSave=${(title) => title && store.update(id, { title }, { label: '習慣改名' })} /><button type="button" class="hi-meta" onClick=${() => openEdit(id)}>${meta.join('　')}</button></div>`} actions=${html`<${IconBtn} n="dots-three" label="更多" onClick=${(e) => menu(e.currentTarget, habitMenu(h, { go: pane.go, here: true }), { title: titleOf(h) })} />`}>
    <div class="hi-two" style=${{ '--c': h.color || 'var(--matcha)' }}><section class="hi-side"><div class="hi-sea"><${Island} id=${id} stage=${s.i} done=${doneOn(h, T)} paused=${h.paused} color=${h.color} label=${`小島現在${s.name}`} /></div>
      <div class="hi-grow"><p><b>${s.name}</b>${s.next && html`<span>再 ${s.left} 天${s.next.name}</span>`}</p>${s.next && html`<${Progress} value=${s.n - s.at} max=${s.next.at - s.at} label="離下一個階段" />`}</div>
      ${h.paused ? html`<${Btn} block onClick=${() => setPaused(h, false)}>繼續養成</${Btn}>` : html`<div class="hi-now"><${Hit} h=${h} big />${g > 1 && n > 0 && html`<${IconBtn} n="minus" label=${`少一${h.unit}`} onClick=${() => addOn(id, T, -1)} />`}</div>`}</section>
      <section class="hi-main"><dl class="hi-nums"><div><dt>現在連續</dt><dd><b>${st.n}</b>${st.unit}</dd></div><div><dt>最近 30 天</dt><dd><b>${r.pct}</b>%</dd></div><div><dt>一共做到</dt><dd><b>${s.n}</b>天</dd></div></dl>
        <div class="hi-cal"><header><h3>${dt.getFullYear() !== toDate(T).getFullYear() ? dt.getFullYear() + ' 年 ' : ''}${dt.getMonth() + 1} 月</h3><${IconBtn} n="caret-left" size="s" label="上個月" onClick=${() => setM(addMonths(m, -1))} /><${IconBtn} n="caret-right" size="s" label="下個月" disabled=${m >= startOfMonth(T)} onClick=${() => setM(addMonths(m, 1))} /></header>
          <div class="hi-wk" aria-hidden="true">${Array.from({ length: 7 }, (_, i) => html`<span key=${i}>${WEEK[(i + first) % 7]}</span>`)}</div><div class="hi-days">${monthGrid(m, first).map((d) => html`<${Day} key=${d} h=${h} d=${d} m=${m} />`)}</div><p>點日期可以補記，長按可以標成休息。</p></div></section></div>
  </${Page}>`;
}
