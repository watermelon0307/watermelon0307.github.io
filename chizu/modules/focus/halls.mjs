// 自習室的畫面：挑一間、開一間、坐下來、互傳座位卡。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { copyText } from '../../core/ui/hooks.mjs';
import { today, hm, fmtDuration } from '../../core/time.mjs';
import { Btn, IconBtn, Icon, Input, Area, Seg, Stepper, Field, List, Toggle, Progress, Select, Empty, cx, sheet, confirm, toast } from '../../core/ui.mjs';
import { SCENES, SCENE_IDS, DESK, drawDesk } from '../../pixel/scenes.mjs';
import { DECO } from '../../pixel/deco.mjs';
import { HATS } from '../../pixel/folk.mjs';
import { Pic, FolkPic } from '../habits/scene.mjs';
import * as W from '../habits/world.mjs';
import { now, isRunning, joinRoom, start, span, clear, finish } from './clock.mjs';
import { chime, setScene } from './begin.mjs';
import { RoomScene, me, poseOf } from './stage.mjs';
import { Running, Controls, Over, Aside, Care } from './now.mjs';
import * as H from './hall.mjs';
import { Frame, Box, Round, useTicking } from './ui.mjs';

const state = (r) => { const p = H.phaseAt(r), left = Math.max(0, Math.ceil((p.minutes * 60000 - p.passed) / 1000)); return { ...p, left, text: p.kind === 'focus' ? '專注中' : '休息中' }; };
const cycle = (r) => `${r.focus} 分專注、${r.rest} 分休息`;
export function Halls() {
  useTicking(); const pane = usePane(), l = H.rooms(), row = (r) => { const s = state(r); return html`<li key=${r.id}><button type="button" onClick=${() => pane.go('#/focus/hall/' + r.id)}><${Round} n=${s.kind === 'focus' ? 'book-open' : 'coffee'} color=${s.kind === 'focus' ? 'var(--accent)' : '#CFE3C4'} /><span><b>${r.title}</b><small>${cycle(r)}</small></span><em>${s.text}<small>${span(s.left)}</small></em></button></li>`; };
  return html`<${Frame} top title="自習室" class="fo-halls" actions=${html`${pane.size === 'narrow' ? html`<${IconBtn} n="clipboard-paste" label="輸入代碼" onClick=${() => openTake(pane.go)} />` : html`<${Btn} size="s" icon="clipboard-paste" onClick=${() => openTake(pane.go)}>輸入代碼</${Btn}>`}<${Btn} size="s" kind="primary" icon="plus" onClick=${() => openNew(null, pane.go)}>開一間</${Btn}>`}>
    <${Box} title="整點自習室"><ul class="fo-rooms">${H.OPEN.map(row)}</ul><p class="fo-quiet">照時鐘走，誰打開都是同一個進度。</p></${Box}>
    <${Box} title="好友與私人">${l.length ? html`<ul class="fo-rooms">${l.map(row)}</ul>` : html`<p class="fo-quiet">開一間，把邀請碼傳給朋友，就能照同一個時間表專注。</p>`}</${Box}></${Frame}>`;
}
export const openNew = (r, go) => sheet(({ close }) => {
  const [t, setT] = useState(r?.title || ''), [focus, setF] = useState(r?.focus || 25), [rest, setR] = useState(r?.rest || 5), [long, setL] = useState(r?.long || 0), [scene, setS] = useState(r?.scene || 'rain'), [solo, setSolo] = useState(r?.solo || false);
  const save = () => { const o = { title: t.trim() || '小自習室', focus, rest, long: long || null, scene, solo }; if (r) { store.update(r.id, o, { label: '改自習室' }); toast(r.solo ? '改好了' : '改好了，再傳一次邀請碼給大家', { undo: true }); close(); } else { const x = H.create(o); close(); go('#/focus/hall/' + x.id); } };
  return html`<div class="fo-form"><${Input} value=${t} maxlength="30" onInput=${setT} placeholder="自習室的名字" aria-label="自習室的名字" /><${Seg} block label="誰能進來" value=${solo ? 'solo' : 'friend'} onChange=${(v) => setSolo(v === 'solo')} options=${[{ v: 'friend', label: '好友' }, { v: 'solo', label: '私人' }]} />
    <${List}><${Field} row label="專注"><${Stepper} value=${focus} min=${5} max=${180} step=${5} unit="分" label="專注" onChange=${setF} /></${Field}><${Field} row label="休息"><${Stepper} value=${rest} min=${1} max=${60} unit="分" label="休息" onChange=${setR} /></${Field}><${Field} row label="每 4 段長休息" hint=${long ? undefined : '0 就是不用。'}><${Stepper} value=${long} min=${0} max=${60} step=${5} unit="分" label="長休息" onChange=${setL} /></${Field}><${Field} row label="場景"><${Select} label="場景" value=${scene} options=${SCENE_IDS.map((k) => ({ v: k, label: SCENES[k].name }))} onChange=${setS} /></${Field}></${List}><footer><${Btn} kind="primary" onClick=${save}>${r ? '改好了' : '開好了'}</${Btn}></footer></div>`;
}, { title: r ? '時間表' : '開一間自習室', size: 's', center: true });
export const openTake = (go, room) => sheet(({ close }) => {
  const [t, setT] = useState(''), [err, setErr] = useState(''), ok = () => { try { const { room: r, card, fresh } = H.take(t); close(); toast(fresh ? `加入「${r.title}」` : card ? `${card.by}坐下了` : '更新了', { undo: true, icon: 'users' }); if (go && r.id !== room) go('#/focus/hall/' + r.id); } catch (e) { setErr(e.message); } };
  return html`<div class="fo-form"><${Area} rows=${3} value=${t} placeholder="貼上邀請碼或座位卡" aria-label="代碼" onInput=${(v) => { setT(v); setErr(''); }} />${err && html`<p class="cz-err" role="alert">${err}</p>`}<footer><${Btn} kind="primary" disabled=${!t.trim()} onClick=${ok}>收下</${Btn}></footer></div>`;
}, { title: '輸入代碼', size: 's', center: true });
const send = async (r, seat) => { if (!H.myName()) { openMe(r, () => send(r, seat)); return; } const c = seat ? H.seatCode(r) : H.invite(r); if (navigator.share) { try { await navigator.share({ text: c }); return; } catch (e) { if (e.name === 'AbortError') return; } } if (await copyText(c)) toast(seat ? '座位卡複製好了' : '邀請碼複製好了，傳給朋友', { icon: 'copy' }); };

export function Hall({ id }) {
  useTicking(); const pane = usePane(), wide = pane.width >= 860, r = H.roomOf(id), run = now(); if (!r) return html`<${Frame} title="自習室"><${Empty} icon="door-open" title="找不到這間" action=${html`<${Btn} onClick=${() => pane.go('#/focus/hall')}>看其他自習室</${Btn}>`} /></${Frame}>`;
  const s = state(r), in1 = run && run.room?.id === r.id, on = in1 && isRunning(run), self = on ? run.kind : null, people = H.seated(r), x = H.mine(r), sum = H.together(r), next = H.UNLOCK.find(([n]) => sum < n), resting = on ? run.kind === 'break' : s.kind === 'rest', solo = r.open || r.solo;
  const folk = people.map((p) => ({ ...p, dx: H.SEATS[p.seat], pose: p.self ? (self ? poseOf(self, run.act) : 'idle') : s.kind === 'focus' ? ['read', 'write', 'code'][p.seat % 3] : ['sip', 'picnic', 'sleep'][p.seat % 3], say: resting ? p.say : '' }));
  const go = (sync) => { if (run && isRunning(run) && !in1) { finish(run, { quiet: true }); } chime(); setScene(r.scene); if (sync) joinRoom(H.timeOfRoom(r)); else start({ minutes: r.focus, restMin: r.rest, mode: 'together' }); if (!sync) pane.go('#/focus'); };
  const more = () => [r.host && { label: '改時間表', icon: 'sliders-horizontal', run: () => openNew(r) }, r.host && { label: '從現在重新開始', icon: 'refresh-cw', run: () => { H.restart(r); toast(r.solo ? '時間表從現在算' : '時間表從現在算，再傳一次邀請碼', { undo: true }); } }, { label: '各自計時', icon: 'timer', hint: '用一樣的長度，不跟時間表', run: () => go(false) }, !r.open && { label: '離開這間', icon: 'log-out', danger: true, run: async () => { if (!(await confirm({ title: `離開「${r.title}」？`, text: '專注紀錄會留著。', ok: '離開', danger: true }))) return; if (in1) clear(); store.remove([r.id]); toast('離開了', { undo: true }); pane.go('#/focus/hall'); } }].filter(Boolean);
  const view = html`<section class="fo-view"><${RoomScene} id=${r.scene} height=${wide ? 330 : 240} folk=${folk} deco=${H.UNLOCK.filter(([n]) => sum >= n).map(([, k, dx]) => ({ id: k, dx }))} label=${`${r.title}，${people.length} 個座位有人`} /><footer><div><b>${s.text}，還有 ${span(s.left)}</b><small>${cycle(r)}・${s.kind === 'focus' ? '休息' : '下一段'}從 ${hm(new Date(Date.now() + s.left * 1000))} 開始</small></div>${!solo && html`<${Btn} size="s" icon="user-plus" onClick=${() => send(r)}>邀請</${Btn}>`}</footer></section>`;
  const panel = html`<section class=${cx('fo-now', in1 && 'k-' + run.kind)}>${in1 ? on ? html`<${Running} r=${run} /><${Controls} r=${run} />${run.kind === 'break' ? html`<${Care} />` : html`<${Aside} />`}` : html`<${Over} r=${run} go=${pane.go} />` : html`<b class="fo-time">${span(s.left)}</b><p class="fo-label">${s.kind === 'focus' ? '現在是專注時間' : '現在是休息時間'}</p><${Btn} kind="primary" size="l" icon="armchair" class="fo-go" onClick=${() => go(true)}>坐下來</${Btn}><p class="fo-quiet">${s.kind === 'focus' ? '從現在開始算你自己的時間。' : '時間到會一起開始。'}</p>`}</section>`;
  const say = (v) => H.setMine(r, { say: v, sayOn: today() });
  return html`<${Frame} title=${r.title} wide class="fo-hall" place="自習室" more=${more}><div class=${cx('fo-duo', wide && 'is-wide')}>${view}${panel}</div><div class=${cx('fo-duo', wide && 'is-wide is-even')}>
    <${Box} title="座位" action=${html`<${Btn} size="s" kind="plain" icon="user-round" onClick=${() => openMe(r)}>我的樣子</${Btn}>`}><div class="fo-seats" role="radiogroup" aria-label="選座位">${H.SEATS.map((_, i) => { const p = people.find((q) => q.seat === i); return html`<button type="button" key=${i} role="radio" aria-checked=${!!p?.self} disabled=${p && !p.self} class=${cx(p?.self && 'is-on')} aria-label=${p ? `座位 ${i + 1}，${p.name}` : `坐到 ${i + 1} 號`} onClick=${() => H.setMine(r, { seat: i })}>${p ? html`<${FolkPic} who=${p.who} hat=${p.hat} scale=${1.5} still />` : html`<${Icon} n="armchair" />`}<b>${p ? p.name : '空位'}</b><small>${p?.min != null ? `今天 ${p.min} 分` : ' '}</small></button>`; })}</div>
      ${!solo && html`<div class="fo-acts is-l"><${Btn} size="s" icon="send" onClick=${() => send(r, true)}>傳我的座位卡</${Btn}><${Btn} size="s" kind="plain" icon="clipboard-paste" onClick=${() => openTake(null, r.id)}>收朋友的</${Btn}></div><p class="fo-quiet">卡片不會自動更新，也不會告訴別人你在不在。</p>`}</${Box}>
    <div class="fo-col">${!solo && html`<${Box} title="休息時說一句" side=${resting ? null : '休息再開放'}><div class="cz-chips">${H.MOOD.map((m) => html`<button type="button" key=${m} class=${cx('cz-chip', x.say === m && x.sayOn === today() && 'is-on')} disabled=${!resting} onClick=${() => say(x.say === m ? '' : m)}>${m}</button>`)}</div>${resting && html`<${Input} value=${x.sayOn === today() ? x.say || '' : ''} maxlength="24" placeholder="或自己寫一句" aria-label="自己寫一句" onInput=${say} />`}<p class="fo-quiet">會出現在你頭上，也會寫進座位卡。</p></${Box}>`}
      <${Box} title=${r.open || r.solo ? '這間的裝飾' : '一起累積'} side=${fmtDuration(sum)}>${next ? html`<${Progress} value=${sum} max=${next[0]} label="離下一個裝飾" /><p class="fo-quiet">再 ${fmtDuration(next[0] - sum)}，房間會多一個「${DECO[next[1]].name}」。</p>` : html`<p class="fo-quiet">裝飾都到齊了。</p>`}</${Box}></div></div></${Frame}>`;
}
/** 名字、角色、打扮、桌上的東西、要不要給人看分鐘 */
const openMe = (r, then) => sheet(({ close }) => {
  const [by, setBy] = useState(H.myName()), m = me(), l = W.folk(), hats = Object.keys(HATS).filter(W.hatOwned), x = H.mine(H.roomOf(r.id) || r), set = (p) => settings.set('focus.me', { ...settings.peek('focus.me', {}), ...p });
  return html`<div class="fo-form"><${Input} value=${by} maxlength="12" placeholder="朋友會看到的名字" aria-label="我的名字" onInput=${setBy} /><h4>角色</h4><div class="fo-pickme" role="radiogroup" aria-label="角色">${(l.length ? l : [{ who: 'sprout', title: '小芽' }]).map((f) => html`<button type="button" key=${f.who} role="radio" aria-checked=${f.who === m.who} aria-label=${f.title} class=${cx(f.who === m.who && 'is-on')} onClick=${() => set({ who: f.who })}><${FolkPic} who=${f.who} hat=${m.hat} scale=${1.5} still /></button>`)}</div>
    ${hats.length > 0 && html`<h4>打扮</h4><div class="fo-pickme" role="radiogroup" aria-label="打扮">${['', ...hats].map((k) => html`<button type="button" key=${k} role="radio" aria-checked=${m.hat === k} aria-label=${k ? HATS[k].name : '不戴'} class=${cx(m.hat === k && 'is-on')} onClick=${() => set({ hat: k })}><${FolkPic} who=${m.who} hat=${k} scale=${1.5} still /></button>`)}</div>`}
    <h4>桌上</h4><div class="fo-pickme is-desk" role="radiogroup" aria-label="桌上的東西">${Object.keys(DESK).map((k) => html`<button type="button" key=${k} role="radio" aria-checked=${x.desk === k} class=${cx(x.desk === k && 'is-on')} aria-label=${DESK[k]} onClick=${() => H.setMine(r, { desk: x.desk === k ? '' : k })}><${Pic} k=${k} make=${() => drawDesk(k)} scale=${3} /></button>`)}</div>
    ${!r.open && !r.solo && html`<${List}><${Field} row label="卡片寫專注時間" hint="關掉就只有名字和座位。"><${Toggle} on=${x.share} label="卡片寫專注時間" onChange=${(share) => H.setMine(r, { share })} /></${Field}></${List}>`}<footer><${Btn} kind="primary" onClick=${() => { settings.set('habits.me', by.trim().slice(0, 12)); close(); if (then && by.trim()) then(); }}>好了</${Btn}></footer></div>`;
}, { title: '我的樣子', size: 's', center: true });

