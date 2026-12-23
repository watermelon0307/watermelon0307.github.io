// 開始之前：選多久、做哪一件，然後按開始。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { openTasks, sessionsOn } from '../../core/agenda.mjs';
import { fmtDuration, fmtClock } from '../../core/time.mjs';
import { foldText } from '../../core/find.mjs';
import { Page, Btn, IconBtn, Icon, Options, Input, Field, Select, Stepper, Toggle, Note, menu, prompt, popover, toast, cx, loadCSS } from '../../core/ui.mjs';
import { start, run, patch, prefs, nameOf, finish } from './engine.mjs';
import { Room } from './room.mjs';
import { recents } from '../time/logic.mjs';
import { noise, playNoise, stopNoise, mine, PRESETS } from '../noise/player.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const MODES = [{ v: 'pomo', label: '番茄鐘', icon: 'timer' }, { v: 'up', label: '正計時', icon: 'hourglass' }, { v: 'five', label: '先做五分鐘', icon: 'sprout' }];
const LENGTHS = [10, 15, 20, 25, 30, 40, 45, 50, 60, 90];
// 開始專注的唯一入口：順便放選好的白噪音，並說一聲剛才的手動計時已經記下來
export function begin(o) {
  const { kept } = start(o), want = settings.peek('focus.noise', ''); if (want && !noise.peek().on) { playNoise(want === 'last' ? null : want).catch(() => {}); patch({ noise: true }); }
  if (kept) toast(`剛才的「${nameOf({ ...kept, title: kept.title }).slice(0, 12)}」先記下來了：${fmtDuration(kept.minutes)}`);
}
// 可以選的事：今天的待辦在前，再來是最近做過的
function useThings(q) {
  const tasks = openTasks(), all = store.all('task', { archived: false });
  return useMemo(() => { const s = foldText(q.trim()), ok = (t) => !s || foldText(t).includes(s), l = (s ? all.filter((t) => t.status !== 'done' && t.status !== 'cancelled') : tasks).filter((t) => ok(titleOf(t))).map((t) => ({ key: t.id, title: titleOf(t), taskId: t.id, estimate: t.estimate })), seen = new Set(l.map((x) => x.title)); return [...l, ...recents(8).filter((x) => !x.taskId && ok(x.title) && !seen.has(x.title)).map((x) => ({ key: 'r' + x.title, title: x.title, projectId: x.projectId, category: x.category, again: true }))]; }, [q, tasks.length, all]);
}
export function Things({ q, value, onPick, max = 4 }) {
  const l = useThings(q).slice(0, max); return l.length ? html`<div class="fop-list" role="radiogroup" aria-label="今天的待辦">${l.map((x) => { const on = value && (value.taskId ? value.taskId === x.taskId : value.title === x.title); return html`<button type="button" role="radio" aria-checked=${on} key=${x.key} class=${cx(on && 'is-on')} onClick=${() => onPick(on ? null : x)}><i />${x.again && html`<${Icon} n="clock-counter-clockwise" />`}<span>${x.title}</span>${x.estimate > 0 && html`<small>約 ${fmtDuration(x.estimate)}</small>`}</button>`; })}</div>` : null;
}
// 計時中換一件事
export function chooseTask(anchor, r) {
  return popover(anchor || document.querySelector('.foc-name') || document.body, ({ close }) => { const [q, set] = useState(r.taskId ? '' : r.title || ''), use = (x) => { patch({ taskId: x?.taskId || null, title: x?.taskId ? '' : x?.title || '', projectId: (x?.taskId ? store.peek(x.taskId)?.projectId : x?.projectId) || null, category: (x?.taskId ? store.peek(x.taskId)?.category : x?.category) || null }); close(); }; return html`<div class="fop-swap"><${Input} auto value=${q} onInput=${set} onEnter=${() => use({ title: q.trim() })} placeholder="在做什麼" aria-label="在做什麼" end=${html`<${IconBtn} n="check" label="就這個" size="s" onClick=${() => use({ title: q.trim() })} />`} /><${Things} q=${r.title === q ? '' : q} value=${r} onPick=${(x) => use(x)} max=${6} /></div>`; }, { width: 340 });
}
// 番茄鐘的細節：休息、幾輪。平常不用動，收在一行字後面
const openPlan = (anchor) => popover(anchor, () => { const p = prefs(), set = (k) => (v) => settings.set('focus.' + k, v); return html`<div class="fop-plan"><${Field} row label="休息"><${Stepper} label="休息幾分鐘" unit="分" min=${1} max=${30} value=${p.break} onChange=${set('break')} /></${Field}><${Field} row label="一組幾輪"><${Stepper} label="一組幾輪" unit="輪" min=${1} max=${8} value=${p.rounds} onChange=${set('rounds')} /></${Field}><${Field} row label="一組之後休息"><${Stepper} label="一組之後休息幾分鐘" unit="分" min=${5} max=${60} step=${5} value=${p.long} onChange=${set('long')} /></${Field}><${Field} row label="自動接著下一段"><${Toggle} label="自動接著下一段" on=${p.auto} onChange=${set('auto')} /></${Field}></div>`; }, { width: 300 });

export function Pick({ query }) {
  const pane = usePane(), p = prefs(), wide = pane.size === 'wide', [mode, setMode] = useState(settings.peek('focus.mode', 'pomo')), [text, setText] = useState(''), [thing, setThing] = useState(() => { const t = query.task && store.peek(query.task); return t ? { taskId: t.id, title: titleOf(t) } : null; });
  const minutes = mode === 'pomo' ? p.minutes : mode === 'five' ? 5 : 0, setMinutes = (v) => settings.set('focus.minutes', Math.max(1, Math.min(240, v))), track = run.value?.mode === 'track' ? run.value : null, snd = settings.get('focus.noise', ''), names = [...mine(), ...PRESETS];
  const list = sessionsOn().filter((s) => s.type === 'focus'), total = Math.round(list.reduce((n, s) => n + (s.minutes || 0), 0));
  const go = () => { settings.set('focus.mode', mode); begin({ mode, minutes: minutes || undefined, ...(thing ? { taskId: thing.taskId, title: thing.taskId ? '' : thing.title, projectId: thing.projectId, category: thing.category } : { title: text.trim() }) }); };
  const long = async (e) => { const v = await menu(e.currentTarget, [...LENGTHS.map((m) => ({ label: fmtDuration(m), checked: m === p.minutes, run: () => setMinutes(m) })), { label: '自己打…', run: async () => { const n = parseInt(await prompt({ title: '一段多久（分鐘）', type: 'number', value: String(p.minutes), ok: '好' }), 10); if (n > 0) setMinutes(n); } }], { title: '一段多久' }); return v; };
  return html`<${Page} title="專注" class="fop" actions=${html`<${IconBtn} n="book-open-text" label="時間帳本" onClick=${() => pane.go('#/time')} />`}><div class="fop-g"><div class="fop-f">
      <div class="fop-time">${mode === 'pomo' ? html`<${IconBtn} n="minus" label="少 5 分鐘" onClick=${() => setMinutes(p.minutes > 5 ? p.minutes - 5 : p.minutes - 1)} /><button type="button" class="fop-n" aria-label=${`一段 ${p.minutes} 分鐘，點一下修改`} onClick=${long}>${fmtClock(p.minutes * 60)}</button><${IconBtn} n="plus" label="多 5 分鐘" onClick=${() => setMinutes(p.minutes < 5 ? 5 : p.minutes + 5)} />` : html`<span class="fop-n">${fmtClock(minutes * 60)}</span>`}</div>
      <p class="fop-say">${mode === 'pomo' ? html`<button type="button" onClick=${(e) => openPlan(e.currentTarget)}>${p.rounds > 1 ? `${p.rounds} 輪，中間休息 ${p.break} 分鐘` : `做完休息 ${p.break} 分鐘`}<${Icon} n="caret-down" /></button>` : mode === 'up' ? '從零開始，做到你按結束' : '只做五分鐘，到了再決定要不要繼續'}</p>
      <${Options} label="怎麼計時" value=${mode} options=${MODES} onChange=${setMode} />
      <${Field} label="在做什麼">${thing ? html`<div class="fop-one"><${Icon} n="check-circle" /><span>${thing.title}</span><${IconBtn} n="x" size="s" label="換一件" onClick=${() => setThing(null)} /></div>` : html`<${Input} value=${text} onInput=${setText} onEnter=${go} maxlength=${120} placeholder="寫一句，或選下面的待辦；空著也行" aria-label="在做什麼" />`}${!thing && html`<${Things} q=${text} value=${thing} onPick=${(x) => { setThing(x); setText(''); }} max=${pane.size === 'narrow' ? 3 : 4} />`}</${Field}>
      ${track && html`<${Note} icon="timer">「${nameOf(track)}」正在計時，開始專注會先把它記下來。</${Note}>`}
      <${Btn} kind="primary" size="l" block onClick=${go}>開始</${Btn}>
      <div class="fop-foot"><${Select} size="s" label="白噪音" value=${snd} options=${[{ v: '', label: '不放聲音' }, { v: 'last', label: '上次的白噪音' }, ...names.map((x) => ({ v: x.id, label: x.name }))]} onChange=${(v) => { settings.set('focus.noise', v); if (!v && noise.peek().on) stopNoise(); }} /><a href="#/time">${total ? `今天專注 ${fmtDuration(total)}` : '今天還沒開始'}</a></div>
    </div>${wide && html`<div class="fop-room"><${Room} state="idle" value=${0} lit=${false} /></div>`}</div></${Page}>`;
}
