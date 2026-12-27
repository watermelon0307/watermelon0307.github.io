// 專注首頁：畫面、時間、要做什麼、開始。下面是今天做了哪些、正在蓋的房子、自己的預設。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { lang } from '../../core/lang.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { sessionsOn, minutesOn, isTaskOpen } from '../../core/agenda.mjs';
import { today, timeOf, fmtDuration } from '../../core/time.mjs';
import { Btn, IconBtn, Icon, Chip, Input, Seg, Progress, cx, menu, sheet, popover, toast, prompt } from '../../core/ui.mjs';
import { copyText } from '../../core/ui/hooks.mjs';
import { now, isRunning, start, prefs, setPrefs, rest } from './clock.mjs';
import { ACT, ACT_IDS, guess, modeOf, actOf } from './acts.mjs';
import { begin, room, presets, keepPreset, runPreset, linkOf, chime } from './begin.mjs';
import { pickTask, Prefs } from './parts.mjs';
import { playing } from './sound.mjs';
import { Running, Controls, Over, Aside, Care } from './now.mjs';
import { studyKey,describe } from './study-room.mjs';
import { Stage, sceneNow, sceneName, me, doing } from './stage.mjs';
import { modeNow, setMode, openModes, argsOf } from './modes.mjs';
import { site, settle } from './yard.mjs';
import { Frame, Box, Leaf } from './ui.mjs';
import { QuickMix } from './mixer.mjs';
import { nameS, sessionMenu, openLog, Strip } from './log.mjs';
import { canFloat, float } from './float.mjs';

const LEN = [15, 25, 45, 60, 90];
export const openPrefs = () => sheet(() => html`<${Prefs} />`, { title: '專注的習慣', center: true, size: 's' });
const lineOf = (r, act) => { if(sceneNow()===studyKey)return describe(r); const m = me(); if (!r || r.kind === 'over') return r?.was === 'focus' ? `${m.name}收好東西了` : '小島正在等待你的專注'; if (!r.from) return r.kind === 'break' ? '休息先停著' : `${m.name}停下來等你`; return `${m.name}${doing(r.kind, act)}`; };

export function Home({ query }) {
  const pane = usePane(), wide = pane.width >= 860, r = now(), on = r && isRunning(r), [pick, setPick] = useState({ taskId: null, title: '' }), act = r ? r.act || 'other' : pick.act || guess(pick.title, null), scene = sceneNow();
  useEffect(() => {
    if (query.start == null && !query.task && !query.preset && !query.mode) return; const id = query.task && store.peek(query.task)?.kind === 'task' ? query.task : null, m = Math.min(600, Math.max(0, +query.start || 0)); pane.go('#/focus', { replace: true });
    if (isRunning(now())) { toast('已經有一段在計時了'); return; } if (query.preset) { const p = store.peek(query.preset); if (p?.kind === 'focusset' && !p.deletedAt) runPreset(p, { sound: false }); else toast('找不到這個預設'); return; }
    if (query.mode && modeOf(query.mode).id === query.mode && !modeOf(query.mode).go) setMode({ id: query.mode }); if (id) setPick({ taskId: id, title: '' }); if (query.start != null) start({ ...argsOf(), minutes: m || prefs().minutes, taskId: id });
  }, [query.start, query.task, query.preset, query.mode]);
  useEffect(() => { const l = settle(); if (l.length) toast(l.length > 3 ? `收到 ${l.length} 件禮物，放在習慣島了` : `收到${l.map((g) => `「${g.name}」`).join('')}，放在習慣島了`, { icon: 'gift' }); }, []);
  const more = () => [{ label: '補記一段', icon: 'clock-counter-clockwise', run: () => openLog() }, { label: '調整長度和休息', icon: 'sliders-horizontal', run: openPrefs }, canFloat() && { label: '桌面懸浮鐘', icon: 'picture-in-picture-2', run: () => float() }, !r && { label: '存成預設', icon: 'bookmark', run: () => savePreset(pick) }, { label: '工地', icon: 'hammer', run: () => pane.go('#/focus/site') }];
  const view = html`<section class="fo-view"><${Stage} scene=${scene} paused=${on&&!r.from} kind=${on ? r.kind : r ? 'over' : ''} act=${act} height=${wide ? 330 : pane.width < 420 ? 212 : 260} label=${`${sceneName(scene)}，${lineOf(r, act)}`} />
    <footer><div><b>${lineOf(r, act)}</b><small>${sceneName(scene)}</small></div><${IconBtn} n=${playing.value ? 'volume-2' : 'volume-x'} label="環境音" on=${playing.value} onClick=${(e) => popover(e.currentTarget, ({ close }) => html`<${QuickMix} go=${(h) => { close(); pane.go(h); }} />`, { width: 300 })} /><${IconBtn} n="maximize" label="沉浸畫面" onClick=${() => { room.value = r?.deep ? 'deep' : true; }} /></footer></section>`;
  const main = html`<section class=${cx('fo-now', r && 'k-' + r.kind)}>${r ? on ? html`<${Running} r=${r} deep=${r.deep} /><${Controls} r=${r} />${r.kind === 'break' ? html`<${Care} />` : html`<${Aside} />`}` : html`<${Over} r=${r} go=${pane.go} />` : html`<${Ready} pick=${pick} setPick=${setPick} go=${pane.go} />`}</section>`;
  return html`<${Frame} top wide class="fo-home" title=${html`<span class="fo-mark"><b>專注小島</b>${lang !== 'en' && html`<i>FOCUS ISLAND</i>`}</span>`} ids=${r?.taskId ? [r.taskId] : []} text=${() => `今天專注了 ${fmtDuration(minutesOn())}`} actions=${html`<${Leaf} onClick=${() => pane.go('#/focus/site')} />`} more=${more}>
    <div class=${cx('fo-duo', wide && 'is-wide')}>${view}${main}</div>
    <div class=${cx('fo-duo', wide && 'is-wide')}><${Today} go=${pane.go} /><div class="fo-col"><${Presets} /><${Site} go=${pane.go} /></div></div></${Frame}>`;
}

function Ready({ pick, setPick, go }) {
  const p = prefs(), mode = modeNow(), M = modeOf(mode.id), up = M.set?.minutes === 0, [tab, setTab] = useState('focus'), [m, setM0] = useState(p.minutes), t = pick.taskId && store.get(pick.taskId), ok = t && !t.deletedAt && isTaskOpen(t), len = up ? 0 : tab === 'focus' ? pick.minutes ?? m : tab === 'short' ? p.rest : p.long;
  useEffect(() => { setM0(p.minutes); }, [p.minutes]); const setM = (v) => { if (pick.minutes != null) setPick({ ...pick, minutes: undefined }); if (!v) { setMode({ id: 'up' }); return; } if (up) setMode(null); setM0(v); if (tab === 'focus') setPrefs({ minutes: v }); };
  const act = pick.act || guess(ok ? titleOf(t) : pick.title, ok ? t.category : null), begins = () => { if (tab !== 'focus') { chime(); rest(len); return; } begin({ ...argsOf(mode), minutes: len, taskId: ok ? pick.taskId : null, title: ok ? '' : pick.title.trim(), act, habitId: pick.habitId }); };
  const step = (d) => { const v = tab === 'focus' ? (d > 0 ? len + 5 - (len % 5) : len % 5 ? len - (len % 5) : len - 5) : len + d; if (tab === 'focus') setM(Math.min(180, Math.max(5, v))); else setPrefs({ [tab === 'short' ? 'rest' : 'long']: Math.min(60, Math.max(1, v)) }); };
  return html`<${Seg} block class="fo-tabs" label="專注或休息" value=${tab} onChange=${setTab} options=${[{ v: 'focus', label: '專注' }, { v: 'short', label: '短休息' }, { v: 'long', label: '長休息' }]} />
    <div class="fo-dial"><${IconBtn} n="minus" label=${tab === 'focus' ? '少 5 分鐘' : '少 1 分鐘'} disabled=${up || len <= (tab === 'focus' ? 5 : 1)} onClick=${() => step(-1)} /><div><b class="fo-time">${String(len).padStart(2, '0')}:00</b><small>${tab === 'focus' ? '準備開始' : '休息也很好'}</small></div><${IconBtn} n="plus" label=${tab === 'focus' ? '多 5 分鐘' : '多 1 分鐘'} disabled=${up || len >= 180} onClick=${() => step(1)} /></div>
    ${tab === 'focus' && html`<div class="cz-chips fo-pre" role="radiogroup" aria-label="多久">${LEN.map((x) => html`<button type="button" key=${x} role="radio" aria-label=${`${x} 分`} aria-checked=${len === x} class=${cx('cz-chip', len === x && 'is-on')} onClick=${() => setM(x)}>${x}</button>`)}<button type="button" role="radio" aria-checked=${up} class=${cx('cz-chip', up && 'is-on')} onClick=${() => setM(0)}>不限</button></div>
    <div class="fo-what">${ok ? html`<${Chip} icon="check-circle" onRemove=${() => setPick({ taskId: null, title: '' })}>${titleOf(t)}</${Chip}>` : html`<${Input} value=${pick.title} onInput=${(title) => setPick({ ...pick, taskId: null, title, habitId: null })} onEnter=${begins} placeholder="這一段要做什麼" aria-label="這一段要做什麼" end=${html`<${IconBtn} n="list-checks" size="s" label="從待辦挑" onClick=${(e) => pickTask(e.currentTarget, null, (taskId) => setPick({ taskId, title: '' }))} />`} />`}</div>
    <div class="fo-how"><button type="button" onClick=${() => openModes(go, (o) => setPick({ ...pick, act: null, ...o }))} aria-label=${`專注方式：${M.name}`}><${Icon} n=${M.icon} /><span>${M.name}</span></button><button type="button" aria-label=${`類型：${ACT[act].name}`} onClick=${(e) => menu(e.currentTarget, ACT_IDS.map((k) => ({ label: ACT[k].name, icon: ACT[k].icon, checked: k === act, hint: ACT[k].doing, run: () => setPick({ ...pick, act: k }) })), { title: '這一段是' })}><${Icon} n=${ACT[act].icon} /><span>${ACT[act].name}</span></button></div>
    ${ok && t.firstStep && html`<p class="fo-first">先做：${t.firstStep}</p>`}`}<${Btn} class="fo-go" kind="primary" size="l" icon=${tab === 'focus' ? 'play' : 'coffee'} onClick=${begins}>${tab === 'focus' ? '開始專注' : '開始休息'}</${Btn}>`;
}

function Today({ go }) {
  const T = today(), p = prefs(), l = sessionsOn(T).filter((s) => s.type !== 'break').sort((a, b) => Date.parse(b.startAt) - Date.parse(a.startAt)), n = minutesOn(T);
  return html`<${Box} class="fo-day" title="今天" side=${n ? fmtDuration(n) : null} action=${html`<${Btn} size="s" kind="plain" onClick=${() => go('#/focus/log')}>看紀錄</${Btn}>`}>${p.goal > 0 && html`<div class="fo-goal"><${Progress} value=${n} max=${p.goal} label="今天的目標" /><small>${n >= p.goal ? '到了今天想要的量' : `離 ${fmtDuration(p.goal)} 還有 ${fmtDuration(p.goal - n)}`}</small></div>`}
    ${l.length ? html`<${Strip} l=${l} /><ul>${l.slice(0, 6).map((s) => html`<li key=${s.id}><button type="button" onClick=${(e) => sessionMenu(e.currentTarget, s)}><i style=${{ background: ACT[actOf(s)].color }} /><span>${nameS(s)}</span><small>${timeOf(s.startAt)}</small><b>${fmtDuration(s.minutes)}</b></button></li>`)}</ul>${l.length > 6 && html`<p class="fo-quiet">還有 ${l.length - 6} 筆在紀錄裡。</p>`}` : html`<p class="fo-quiet">做完一段，這裡就會記下來。</p>`}</${Box}>`;
}
function Site({ go }) {
  const s = site(); return html`<${Box} class="fo-site" title="正在蓋" action=${html`<${Btn} size="s" kind="plain" onClick=${() => go('#/focus/site')}>${s.done ? '去完工' : '換一棟'}</${Btn}>`}><p><b>${s.name}</b><small>${s.done ? '建材夠了' : `還差 ${fmtDuration(s.need - s.have)}的建材`}</small></p><${Progress} value=${s.have} max=${s.need} label=${`${s.name}的進度`} /></${Box}>`;
}

// ── 自訂預設 ──
async function savePreset(pick) { const p = prefs(), m = modeNow(), a = argsOf(m), t = pick.taskId && store.peek(pick.taskId), title = await prompt({ title: '存成預設', text: '記住現在的長度、方式、場景和音景', value: (t && titleOf(t)) || pick.title || modeOf(m.id).name, ok: '存起來' }); if (!title?.trim()) return; keepPreset(title.trim().slice(0, 30), { mode: m.id, minutes: modeOf(m.id).set?.minutes === 0 ? 0 : p.minutes, restMin: a.restMin || p.rest, auto: a.auto || false, of: a.of || null, act: pick.act || guess(pick.title), taskId: pick.taskId || null, what: pick.title, play: true }); toast('存好了，點一下就開始', { undo: true, icon: 'bookmark' }); }
function Presets() {
  const l = presets(); if (!l.length) return null; const sub = (p) => [p.steps ? `${p.steps.length} 段` : p.minutes ? fmtDuration(p.minutes) : '不限時間', sceneName(p.scene in { isle: 1 } ? 'isle' : p.scene || 'isle')].join('・');
  const more = (e, p) => menu(e.currentTarget, [{ label: '改名稱', icon: 'pencil-simple', run: async () => { const v = await prompt({ title: '預設的名稱', value: p.title, ok: '改好了' }); if (v?.trim()) store.update(p.id, { title: v.trim().slice(0, 30) }); } }, { label: '複製啟動連結', icon: 'link', hint: '可以放進捷徑', run: async () => { if (await copyText(linkOf(p))) toast('連結複製好了，打開就會開始', { icon: 'copy' }); } }, '-', { label: '刪掉', icon: 'trash', danger: true, run: () => { store.remove([p.id]); toast(`刪掉「${p.title}」`, { undo: true, icon: 'trash' }); } }], { title: p.title });
  return html`<${Box} class="fo-sets" title="我的預設"><ul>${l.map((p) => html`<li key=${p.id}><button type="button" onClick=${() => { if (isRunning(now())) { toast('已經有一段在計時了'); return; } runPreset(p); }} aria-label=${`用「${p.title}」開始`}><span class="fo-ic"><${Icon} n=${p.steps ? 'list-ordered' : modeOf(p.mode).icon} /></span><span><b>${p.title}</b><small>${sub(p)}</small></span></button><${IconBtn} n="dots-three" size="s" label=${`「${p.title}」的更多`} onClick=${(e) => more(e, p)} /></li>`)}</ul></${Box}>`;
}

