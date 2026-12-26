// 階段專注與 AI 自習室：把一件大事拆成幾段，照順序做，中間自動休息。沒有接 AI 也能拆（照幾種常見的做法）。
import { html, useState, useRef } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { tr } from '../../core/lang.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { shortId } from '../../core/id.mjs';
import { today, hm, fmtDuration } from '../../core/time.mjs';
import { complete } from '../../ai/agent.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, IconBtn, Icon, Input, Stepper, Field, AreaLock, useSort, moveIn, menu, toast, prompt } from '../../core/ui.mjs';
import { now, isRunning, prefs } from './clock.mjs';
import { ACT, ACT_IDS, guess } from './acts.mjs';
import { begin, keepPreset } from './begin.mjs';
import { pickTask } from './parts.mjs';
import { splitUp } from './split.mjs';
import { Frame, Box } from './ui.mjs';

export { splitUp };
const KEY = 'focus.plan', plan = () => settings.get(KEY, null) || { title: '', steps: [], rest: prefs().rest }, put = (p) => settings.set(KEY, { ...plan(), ...p });
export const setPlan = (p) => settings.set(KEY, { title: p.title || '', rest: p.rest || prefs().rest, steps: p.steps.map((s) => ({ i: shortId(), minutes: 25, taskId: null, ...s, act: ACT[s.act] ? s.act : guess(s.title) })) });
export const stepsOf = (p = plan()) => p.steps.map(({ i, ...s }) => s);
export async function askSplit(text, cur = {}) {
  const r = await complete({ area: 'plan', use: 'write', json: true, system: '你幫人把一件想做的事拆成 2 到 6 段專注，每一段是做得完的一小步，順序合理。用繁體中文（台灣用語），標題 14 字以內、用動詞開頭，不說教。輸出 {"title":"整件事 12 字內","rest":分鐘,"steps":[{"title":"","minutes":10-60,"act":"read|study|work|draw|write|music|code|other"}]}。使用者有說幾段或幾分鐘就照他的。', prompt: `<資料>\n想做：${text}\n平常一段：${prefs().minutes} 分鐘，休息 ${cur.rest || prefs().rest} 分鐘\n</資料>` });
  const o = typeof r === 'string' ? JSON.parse(/\{[\s\S]*\}/.exec(r)?.[0] || '{}') : r, steps = (Array.isArray(o.steps) ? o.steps : []).slice(0, 8).map((s) => ({ title: String(s?.title || '').trim().slice(0, 40), minutes: Math.round(Math.min(120, Math.max(5, +s?.minutes || 25))), act: s?.act })).filter((s) => s.title); if (!steps.length) throw new Error('沒有想出來，換個說法試試');
  return { title: String(o.title || text).slice(0, 30), rest: Math.round(Math.min(60, Math.max(1, +o.rest || prefs().rest))), steps };
}
const EASY = ['讀日文，三輪', '寫報告 90 分鐘', '複習考試，四段'];
export function Plan({ coach }) {
  const pane = usePane(), p = plan(), [t, setT] = useState(''), [busy, setB] = useState(false), ai = aiReady('write', 'plan'), l = p.steps, sum = l.reduce((n, s) => n + s.minutes, 0) + Math.max(0, l.length - 1) * p.rest, run = isRunning(now());
  const swap = (x) => { const was = plan(); setPlan(x); if (was.steps.length) toast('換成新的一串', { action: { label: '復原', run: () => settings.set(KEY, was) } }); }, local = (v = t) => { if (v.trim()) { swap(splitUp(v.trim(), prefs())); setT(''); } }, ask = async () => { setB(true); try { swap(await askSplit(t.trim(), p)); setT(''); } catch (e) { toast(e.message || '這次沒有想出來', { tone: 'warn' }); } setB(false); };
  const edit = (i, x) => put({ steps: l.map((s) => (s.i === i ? { ...s, ...x } : s)) }), add = (x = {}) => put({ steps: [...l, { i: shortId(), title: '', minutes: prefs().minutes || 25, act: l.at(-1)?.act || 'study', taskId: null, ...x }] });
  const go = () => { if (run) { toast('已經有一段在計時了'); return; } begin({ steps: stepsOf(p), restMin: p.rest, mode: 'steps' }); pane.go('#/focus'); };
  const keep = async () => { const v = await prompt({ title: '存成預設', value: p.title || l[0]?.title || '階段專注', ok: '存起來' }); if (v?.trim()) { keepPreset(v.trim().slice(0, 30), { mode: 'steps', steps: stepsOf(p), restMin: p.rest, play: true }); toast('存好了，在專注首頁點一下就開始', { undo: true, icon: 'bookmark' }); } };
  const tasks = () => { const n = l.filter((s) => !s.taskId && s.title.trim()); store.tx(`加入 ${n.length} 件待辦`, () => put({ steps: l.map((s) => (s.taskId || !s.title.trim() ? s : { ...s, taskId: store.create('task', { title: s.title.trim(), estimate: s.minutes, due: today() }).id })) })); toast(`加了 ${n.length} 件待辦，做完會記在上面`, { icon: 'check-circle' }); };
  return html`<${Frame} title=${coach ? 'AI 自習室' : '階段專注'} class="fo-planP" more=${l.length ? () => [{ label: '存成預設', icon: 'bookmark', run: keep }, l.some((s) => !s.taskId && s.title.trim()) && { label: '也放進待辦', icon: 'list-checks', run: tasks }, { label: '全部清掉', icon: 'trash', danger: true, run: () => { const was = plan(); settings.set(KEY, undefined); toast('清掉了', { action: { label: '復原', run: () => settings.set(KEY, was) } }); } }] : undefined}>
    <${Box} class="fo-ask"><${Input} value=${t} onInput=${setT} placeholder="想做什麼？例如：讀日文，三輪" aria-label="想做什麼" onEnter=${() => (ai ? ask() : local())} />${!t && !l.length && html`<div class="cz-chips">${EASY.map((x) => html`<button type="button" class="cz-chip" key=${x} onClick=${() => local(tr(x))}>${x}</button>`)}</div>`}
      <div class="fo-acts is-l">${ai && html`<${Btn} kind=${l.length ? undefined : 'primary'} icon="sparkle" busy=${busy} disabled=${!t.trim()} onClick=${ask}>用 AI 拆解</${Btn}>`}<${Btn} kind=${l.length || ai ? undefined : 'primary'} icon="list-ordered" disabled=${!t.trim()} onClick=${() => local()}>排成幾段</${Btn}></div>${ai ? html`<${AreaLock} area="plan" />` : html`<p class="fo-quiet">${coach ? '還沒接上模型，先照常見的步驟排。' : '照常見的步驟排，每一段都能改。'}</p>`}</${Box}>
    ${l.length > 0 && html`<${Box} title=${p.title || '這一串'} side=${`${l.length} 段`}><${Steps} l=${l} edit=${edit} />
      <div class="fo-acts is-l"><${Btn} size="s" kind="plain" icon="plus" onClick=${() => add()}>再加一段</${Btn}></div><${Field} row label="每段之間休息"><${Stepper} value=${p.rest} min=${1} max=${60} unit="分" label="每段之間休息" onChange=${(rest) => put({ rest })} /></${Field}></${Box}>
      <div class="fo-start"><p>共 ${fmtDuration(sum)}，現在開始約 ${hm(new Date(Date.now() + sum * 60000))} 做完</p><${Btn} kind="primary" size="l" icon="play" onClick=${go}>開始</${Btn}></div>`}
    ${!l.length && html`<${Btn} kind="plain" icon="plus" onClick=${() => add()}>自己一段一段加</${Btn}>`}</${Frame}>`;
}
function Steps({ l, edit }) {
  const box = useRef(); useSort(box, { handle: '.fo-st-h', onSort: ({ id, index }) => put({ steps: moveIn(plan().steps, id, index, 'i') }) });
  return html`<ol class="fo-steps" data-list ref=${box}>${l.map((s, i) => { const k = s.taskId && store.get(s.taskId); return html`<li key=${s.i} class="fo-st" data-id=${s.i}><span class="fo-st-h" aria-hidden="true"><${Icon} n="grip-vertical" /></span><button type="button" class="fo-ic" style=${{ '--c': ACT[s.act].color }} aria-label=${`第 ${i + 1} 段的類型：${ACT[s.act].name}`} onClick=${(e) => menu(e.currentTarget, ACT_IDS.map((q) => ({ label: ACT[q].name, icon: ACT[q].icon, checked: q === s.act, run: () => edit(s.i, { act: q }) })))}><${Icon} n=${ACT[s.act].icon} /></button>
        ${k ? html`<span class="fo-st-t"><${Icon} n="check-circle" />${titleOf(k)}</span>` : html`<${Input} class="fo-st-t" value=${s.title} placeholder="這一段做什麼" aria-label=${`第 ${i + 1} 段做什麼`} onInput=${(title) => edit(s.i, { title })} />`}<${Stepper} value=${s.minutes} min=${5} max=${180} step=${5} unit="分" label=${`第 ${i + 1} 段多久`} onChange=${(minutes) => edit(s.i, { minutes })} /><${IconBtn} n="dots-three" size="s" label=${`第 ${i + 1} 段的更多`} onClick=${(e) => menu(e.currentTarget, [{ label: '換成一件待辦', icon: 'list-checks', run: () => pickTask({ x: innerWidth / 2, y: innerHeight / 3 }, s.taskId, (taskId) => edit(s.i, { taskId, title: taskId ? '' : s.title })) }, i > 0 && { label: '往前移', icon: 'arrow-up', run: () => put({ steps: moveIn(l, s.i, i - 1, 'i') }) }, i < l.length - 1 && { label: '往後移', icon: 'arrow-down', run: () => put({ steps: moveIn(l, s.i, i + 1, 'i') }) }, '-', { label: '刪掉這段', icon: 'trash', danger: true, run: () => put({ steps: l.filter((x) => x.i !== s.i) }) }].filter(Boolean))} /></li>`; })}</ol>`;
}
