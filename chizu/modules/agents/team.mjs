// 一支小隊：右邊排好誰接在誰後面、最多能做到什麼，左邊交代一件事，看他們一棒一棒做完。
// 這裡的設定就是 ai/team.mjs 的 team，自動化的「交給小隊」用同一套執行方式。
import { html, useState, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { PERMS, titleOf, kindInfo } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Icon, Btn, Chip, Area, Seg, Stepper, Select, Toggle, Field, EditText, Empty, Section, sheet, menu, pickIcon, pickObject, toast, download, useSort, moveIn, cx } from '../../core/ui.mjs';
import { ROLES, roleOf, whoOf, permsOf, makeRole, DEFAULT_LIMITS } from '../../ai/team.mjs';
import { personaList } from '../../ai/personas.mjs';
import { aiReady, providers } from '../../ai/providers.mjs';
import { Frame, NeedModel, fail } from './kit.mjs';
import { liveOf, startTeam, stopTeam, Waiting, Relay, Result, Head, usedText } from './team-run.mjs';

// ---------- 一位隊員 ----------
function RoleEdit({ id, rid, close }) {
  const t = store.get(id), r = t?.roles.find((x) => x.id === rid); if (!r) return null; const d = roleOf(r.role), can = permsOf(r, t), put = (patch, key) => store.update(id, (x) => { Object.assign(x.roles.find((y) => y.id === rid), patch); }, { label: `修改「${d.name}」`, merge: `team:${id}:${rid}:${key}` });
  return html`<div class="ag-form"><p class="ag-quiet">${d.job}。${can.length ? `能${can.map((p) => PERMS[p]).join('、')}，` : r.role === 'guardian' ? '' : '不能用工具，'}${r.role === 'guardian' ? '這一位由程式把關，不花模型：檢查有沒有夾帶金鑰、會不會超過上限。' : '實際動手前還是照你的權限設定先問。'}</p>
    ${r.role !== 'guardian' && html`<${Field} label="由誰擔任" hint="會帶著這位助手的個性、知識範圍和模型"><${Select} label="由誰擔任" value=${r.persona || d.persona} options=${personaList({ all: true }).map((p) => ({ v: p.id, label: p.title, icon: p.icon, sub: p.role }))} onChange=${(persona) => put({ persona }, 'who')} /></${Field}>
      <${Field} label="另外交代"><${Area} rows=${3} value=${r.prompt || ''} onInput=${(prompt) => put({ prompt }, 'prompt')} placeholder=${`例如：${{ researcher: '只用我的筆記，不要上網', writer: '用給國中生看的說法，800 字以內', reviewer: '每個數字都要對得回出處', planner: '最多三個步驟' }[r.role] || '有什麼習慣或限制，寫在這裡'}`} /></${Field}>
      <${Field} label="用哪個模型"><${Select} label="用哪個模型" value=${r.provider || ''} options=${[{ v: '', label: '照助手的設定' }, ...providers().map((p) => ({ v: p.id, label: p.name, sub: p.model }))]} onChange=${(v) => put({ provider: v || null }, 'model')} /></${Field}>`}
    <${Field} row label="這一位先休息" hint="留在隊上，但這次不出場"><${Toggle} on=${!!r.off} label="先休息" onChange=${(off) => put({ off }, 'off')} /></${Field}>
    <footer class="ag-foot"><${Btn} kind="plain" icon="trash" onClick=${() => { close(); dropRole(id, rid); }}>移出小隊</${Btn}><span class="sp" /><${Btn} onClick=${() => close()}>完成</${Btn}></footer></div>`;
}
const dropRole = (id, rid) => { const t = store.peek(id), r = t.roles.find((x) => x.id === rid); store.update(id, { roles: t.roles.filter((x) => x.id !== rid) }, { label: `移出「${roleOf(r.role).name}」` }); toast(`「${roleOf(r.role).name}」離隊了`, { undo: true }); };
function Crew({ t }) {
  const box = useRef(), lead = t.mode === 'lead', edit = (r) => sheet(({ close }) => html`<${RoleEdit} id=${t.id} rid=${r.id} close=${close} />`, { title: roleOf(r.role).name, icon: roleOf(r.role).icon, size: 's' });
  useSort(box, { handle: '.ag-grip', onSort: ({ id, index }) => store.update(t.id, { roles: moveIn(t.roles, id, index) }, { label: '調整順序' }) });
  const add = (e) => menu(e, ROLES.map((d) => ({ label: d.name, icon: d.icon, hint: d.job, run: () => { const r = makeRole(d.id); store.update(t.id, { roles: d.id === 'guardian' ? [r, ...t.roles] : [...t.roles, r] }, { label: `加入「${d.name}」` }); } })), { title: '加一位', width: 300 });
  const by = (r, i, d) => { if (e2(d)) store.update(t.id, { roles: moveIn(t.roles, r.id, Math.max(0, Math.min(t.roles.length - 1, i + e2(d)))) }, { label: '調整順序' }); };
  return html`<${Section} title="隊員" note=${lead ? '由「協調」決定下一步交給誰' : '從上到下接力'} action=${html`<${Btn} size="s" icon="plus" onClick=${add}>加一位</${Btn}>`}><ol class=${cx('ag-crew', lead && 'is-lead')} data-list ref=${box}>${t.roles.map((r, i) => { const d = roleOf(r.role), p = whoOf(r); return html`<li key=${r.id} data-id=${r.id} class=${cx(r.off && 'is-off')}><button type="button" class="ag-grip" aria-label=${`移動「${d.name}」，用上下鍵`} onKeyDown=${(e) => { if (e2(e.key)) { e.preventDefault(); by(r, i, e.key); } }}><${Icon} n="dots-six-vertical" /></button><button type="button" class="ag-crew-m" onClick=${() => edit(r)}><${Head} role=${r.role} persona=${r.role === 'guardian' ? '' : p?.id} /><span><b>${d.name}</b><small>${r.off ? '休息中' : r.prompt ? `${p?.title || ''}・${r.prompt}` : p && r.role !== 'guardian' ? `${p.title}・${d.job}` : d.job}</small></span><${Icon} n="caret-right" /></button></li>`; })}</ol>
    ${!t.roles.some((r) => !r.off && r.role !== 'guardian') && html`<p class="ag-need"><${Icon} n="info" />至少要有一位會做事的，才能開始。</p>`}${lead && !t.roles.some((r) => r.role === 'coordinator') && html`<p class="cz-dim">沒有放「協調」，會由芝芝代勞。</p>`}</${Section}>`;
}
const e2 = (key) => ({ ArrowUp: -1, ArrowDown: 1 })[key] || 0;

// ---------- 怎麼合作、到哪裡為止 ----------
function Rules({ t }) {
  const L = { ...DEFAULT_LIMITS, ...t.limits }, put = (patch, key) => store.update(t.id, patch, { label: '修改小隊設定', merge: `team:${t.id}:${key}` }), lim = (k) => (v) => put({ limits: { ...L, [k]: v } }, 'lim' + k), step = (k, label, unit, o) => html`<li><span>${label}</span><${Stepper} label=${label} value=${L[k]} unit=${unit} onChange=${lim(k)} ...${o} /></li>`;
  return html`<${Section} title="怎麼合作"><div class="ag-gap"><${Seg} block label="怎麼合作" value=${t.mode === 'lead' ? 'lead' : 'order'} options=${[{ v: 'order', label: '照順序接力' }, { v: 'lead', label: '看情況派工' }]} onChange=${(mode) => put({ mode }, 'mode')} />
    <div class="ag-can"><small>整隊最多能</small><div class="cz-chips">${Object.entries(PERMS).map(([k, name]) => { const on = t.perms.includes(k); return html`<${Chip} key=${k} on=${on} disabled=${k === 'read'} onClick=${() => k !== 'read' && put({ perms: on ? t.perms.filter((x) => x !== k) : [...t.perms, k] }, 'perms')}>${name}</${Chip}>`; })}</div></div>
    <ul class="ag-caps">${step('calls', '最多呼叫模型', '次', { min: 2, max: 100, step: 2 })}${step('minutes', '最多花時間', '分鐘', { min: 1, max: 60 })}${step('coins', '最多用', '虹幣', { min: 0, max: 5000, step: 50 })}${t.mode === 'lead' ? step('steps', '最多派工', '次', { min: 1, max: 20 }) : step('rounds', '審查最多退回', '次', { min: 0, max: 3 })}</ul><p class="cz-dim">到了就停，做好的會留著。</p></div></${Section}>`;
}

// ---------- 交代一件事 ----------
function Brief({ t, goal, setGoal, base }) {
  const [refs, setRefs] = useState([]), ok = t.roles.some((r) => !r.off && r.role !== 'guardian');
  const start = () => { const input = refs.map((id) => store.peek(id)).filter(Boolean).map((o) => `# ${titleOf(o)}\n${kindInfo(o.kind).text?.(o) || ''}`).join('\n\n'); startTeam(t.id, goal.trim(), input).then((ok) => ok && setGoal('')); };
  const attach = async (e) => { const o = await pickObject(e.currentTarget, { kinds: ['note', 'doc', 'project', 'inbox'], not: refs, title: '給他們看哪一篇' }); if (o) setRefs((l) => [...l, o.id || o]); };
  return html`<section class="ag-card ag-brief"><${Area} rows=${3} value=${goal} onInput=${setGoal} placeholder=${t.sample ? `例如：${t.sample}` : '要他們完成什麼？寫清楚要交出什麼樣子'} aria-label="要完成什麼" />
    ${refs.length > 0 && html`<div class="cz-chips">${refs.map((id) => html`<${Chip} key=${id} icon="notebook-text" onRemove=${() => setRefs(refs.filter((x) => x !== id))}>${store.peek(id)?.title || '沒有標題'}</${Chip}>`)}</div>`}
    <footer><${Btn} size="s" kind="plain" icon="paperclip" onClick=${attach}>附上筆記</${Btn}>${!goal.trim() && t.sample && html`<${Btn} size="s" kind="plain" onClick=${() => setGoal(t.sample)}>用這個例子</${Btn}>`}<span class="sp" /><${Btn} kind="primary" icon="play" disabled=${!goal.trim() || !ok || !aiReady('chat')} onClick=${start}>開始</${Btn}></footer></section><${NeedModel} base=${base} what="小隊" />`;
}
function Work({ t, base }) {
  const L = liveOf(t.id), now = L.run.value, wait = L.wait.value, runs = t.runs || [], [goal, setGoal] = useState(''), [at, setAt] = useState(''), seen = now ? null : runs.find((r) => r.id === at) || runs[0];
  if (now) return html`<div class="ag-gap"><section class="ag-card ag-going"><div><b>${now.goal}</b><small>${usedText(now.used) || '準備開始'}</small></div><${Btn} icon="square" onClick=${() => stopTeam(t.id)}>停止</${Btn}></section>${wait && html`<${Waiting} w=${wait} key=${wait.title || wait.question} />`}<${Relay} run=${now} team=${t} /></div>`;
  return html`<div class="ag-stack"><div class="ag-gap"><${Brief} t=${t} goal=${goal} setGoal=${setGoal} base=${base} /></div>
    ${seen && html`<div class="ag-gap">${runs.length > 1 && html`<div class="ag-h"><h2>做過的</h2><span class="sp" /><${Select} size="s" label="看哪一次" value=${seen.id} options=${runs.map((r) => ({ v: r.id, label: fmtAgo(r.at), sub: r.goal.slice(0, 40), icon: r.ok ? 'check' : 'x' }))} onChange=${setAt} /></div>`}<p class="ag-goal">${seen.goal}</p><${Result} run=${seen} team=${t} again=${setGoal} />${seen.steps?.length > 0 && html`<details class="ag-past" open=${!seen.text}><summary><${Icon} n="caret-right" />過程，${seen.steps.length} 棒</summary><${Relay} run=${seen} team=${t} /></details>`}</div>`}</div>`;
}

export default function TeamPage({ route, base = '#/agents' }) {
  const id = route.path[1], pane = usePane(), t = store.get(id), [tab, setTab] = useState('work'), wide = pane.size === 'wide';
  if (!t || t.deletedAt || t.kind !== 'team') return html`<${Frame} base=${base} title="小隊"><${Empty} icon="users-three" title="找不到這支小隊" text="可能已經刪掉了，垃圾桶裡 30 天內找得到。" action=${html`<${Btn} onClick=${() => pane.go('#/agents')}>回 AI 中心</${Btn}>`} /></${Frame}>`;
  const copy = () => { const { title, desc, icon, mode, perms, limits, roles, sample } = structuredClone(t); return { title, desc, icon, mode, perms, limits, roles, sample }; };
  const flow = async () => {
    try {
      const [{ blankFlow, addNode }] = await Promise.all([import('../../flow/index.mjs'), import('../../flow/nodes/index.mjs')]), roles = t.roles.filter((r) => !r.off).map((r) => r.role);
      const r = addNode(blankFlow({ title: t.title, icon: t.icon || 'users-three' }), 'ai.team', { name: `交給「${t.title}」`, params: { goal: t.sample || '', roles, mode: t.mode === 'lead' ? 'lead' : 'order', perms: t.perms.filter((p) => ['read', 'create', 'update', 'external'].includes(p)), maxCost: t.limits?.coins ?? 500 } });
      const o = store.create('flow', r.flow, { label: `用「${t.title}」做自動化` }); pane.go('#/flow/edit/' + o.id); toast('做成自動化了，設定什麼時候開始就能用', { undo: true });
    } catch (e) { fail(e); }
  };
  const more = () => [{ label: '換圖示', icon: 'smile', run: async () => { const v = await pickIcon(document.querySelector('.ag-sk-t'), t.icon); if (v) store.update(id, { icon: v }); } }, { label: '複製一隊', icon: 'copy', run: () => { const o = store.create('team', { ...copy(), title: `${t.title} 2` }, { label: '複製小隊' }); pane.go('#/agents/team/' + o.id); toast('已複製', { undo: true }); } }, { label: '做成自動化', icon: 'workflow', hint: '讓它定時或在某件事發生時開始', run: flow }, { label: '匯出', icon: 'download', hint: '不含跑過的內容', run: () => { download(JSON.stringify({ chizu: 'team', version: 1, ...copy(), roles: t.roles.map(({ provider: _, ...r }) => r) }, null, 2), `${t.title}.chizu-team.json`, 'application/json'); toast('已匯出'); } }, (t.runs || []).length > 0 && { label: '清掉做過的紀錄', icon: 'eraser', run: () => { store.update(id, { runs: [], lastRun: null }, { label: '清掉小隊紀錄' }); toast('清掉了', { undo: true }); } }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => { stopTeam(id); store.remove(id, { label: `刪除「${t.title}」` }); pane.go('#/agents'); toast(`「${t.title}」已移到垃圾桶`, { undo: true }); } }];
  const work = html`<${Work} key=${id} t=${t} base=${base} />`, set = html`<div class="ag-stack"><${Crew} t=${t} /><${Rules} t=${t} /></div>`;
  return html`<${Frame} base=${base} up="#/agents" wide class="ag-team-p" title=${html`<h1 class="ag-sk-t"><${Icon} n=${t.icon || 'users-three'} /><${EditText} value=${t.title} onSave=${(title) => title && store.update(id, { title: title.slice(0, 40) }, { label: '改小隊名稱' })} /></h1>`} more=${more} tabs=${!wide && html`<${Seg} block label="小隊" value=${tab} onChange=${setTab} options=${[{ v: 'work', label: '交代事情' }, { v: 'crew', label: `隊員 ${t.roles.length}` }]} />`}>
    <p class="ag-team-d"><${EditText} value=${t.desc} placeholder="這一隊擅長做什麼" onSave=${(desc) => store.update(id, { desc: desc.slice(0, 120) }, { label: '改小隊說明' })} /></p>
    ${wide ? html`<div class="ag-team-g">${work}${set}</div>` : tab === 'work' ? work : set}</${Frame}>`;
}
