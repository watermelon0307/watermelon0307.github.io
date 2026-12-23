// AI 中心入口：助手名單、小隊，旁邊一眼看完模型、工具、技能、憑證、權限、紀錄的現況。
import { html, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { today, fmtAgo } from '../../core/time.mjs';
import { PERMS, toolLog, PERM_DEFAULT } from '../../core/registry.mjs';
import { Btn, IconBtn, Icon, Section, Row, List, menu, cx } from '../../core/ui.mjs';
import { pickProvider, localOnly } from '../../ai/providers.mjs';
import { usedIn } from '../../ai/limits.mjs';
import { personaList, personaRaw } from '../../ai/personas.mjs';
import { allSkills } from '../../ai/skills.mjs';
import { mcpSig, mcp } from '../../ai/mcp.mjs';
import { Frame, Portrait, talkTo, useSecrets, short } from './kit.mjs';
import { addPersona, importPersona } from './persona-file.mjs';
import { roleOf } from '../../ai/team.mjs';
import { newTeam } from './team-new.mjs';

function Lead() {
  const pane = usePane(), p = pickProvider('chat'), n = usedIn('day').calls, chizu = personaRaw('chizu');
  const say = p ? `現在由「${p.name}」回答${n ? `，今天用了 ${short(n)} 次` : ''}。${localOnly() ? '純本機模式開著，內容不會離開這台裝置。' : ''}`
    : '現在用離線規則：新增、查詢、提醒都聽得懂。接上模型後，每位助手才會照自己的個性回答。';
  return html`<section class="ag-lead"><button type="button" class="ag-lead-f" aria-label="芝芝的設定" onClick=${() => pane.go('#/agents/persona/chizu')}><${Portrait} p=${chizu} size=${72} mood="happy" /></button><div><h2>${chizu.title}</h2><p>${say}</p></div>
    ${p ? html`<${Btn} kind="primary" icon="message-circle" onClick=${() => talkTo('chizu')}>跟芝芝說</${Btn}>` : html`<${Btn} kind="primary" icon="brain" onClick=${() => pane.go('#/agents/models')}>接上模型</${Btn}>`}</section>`;
}
function Person({ p }) {
  const pane = usePane(), to = '#/agents/persona/' + p.id;
  return html`<article class="ag-man"><${Portrait} p=${p} size=${48} /><div><h3><a href=${to} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); pane.go(to); }}>${p.title}</a></h3><small>${p.role || (p.custom ? '自己做的' : '')}</small><p>${p.desc}</p></div>
    <${IconBtn} n="message-circle" label=${`跟${p.title}說`} onClick=${() => talkTo(p.id)} /></article>`;
}
// 右邊的現況：每一列都是真的數字，點了到那一頁
function Now() {
  const pane = usePane(), p = pickProvider('chat'), day = usedIn('day'), month = usedIn('month'), keys = useSecrets(), M = mcpSig.value, log = toolLog.value, skills = allSkills();
  const cls = { ...PERM_DEFAULT, ...settings.get('perm.class', {}) }, ask = Object.keys(PERMS).filter((k) => cls[k] === 'ask'), no = Object.keys(PERMS).filter((k) => cls[k] === 'deny');
  const mine = log.filter((e) => e.source !== 'user' && e.at.slice(0, 10) === today()), undoable = mine.filter((e) => e.undoId && store.history().some((h) => h.id === e.undoId)).length, nodes = store.count('flownode');
  const servers = M.servers.filter((s) => s.on !== false);
  const rows = [
    ['models', 'brain', '模型', p ? `${p.name}${p.model && p.type !== 'warmth' ? `・${p.model}` : ''}` : '還沒接上', day.calls ? `今天 ${short(day.calls)} 次` : month.coins ? `本月 ${short(month.coins)} 虹幣` : ''],
    ['mcp', 'blocks', 'MCP 工具', M.state === 'ready' ? (M.servers.length ? `${servers.length} 台服務、${M.tools} 個工具` : '還沒加服務') : M.state === 'error' ? '目前讀不到' : '讀取中', ''],
    ['skills', 'graduation-cap', '技能', `${skills.filter((s) => s.on !== false).length} 個開著`, skills.some((s) => !s.builtin) ? `自己加 ${skills.filter((s) => !s.builtin).length}` : ''],
    ['keys', 'key-round', '憑證', keys.length ? `${keys.length} 把鑰匙` : '沒有存放金鑰', ''],
    ['perms', 'shield-check', '權限', ask.length ? `${ask.map((k) => PERMS[k]).join('、')}會先問你` : '都不會先問你', no.length ? `不允許 ${no.length} 類` : ''],
    ['log', 'receipt-text', '紀錄', mine.length ? `今天做了 ${mine.length} 件事` : log[0] ? `最近一次 ${fmtAgo(log[0].at)}` : '還沒有動作', undoable ? `${undoable} 件可復原` : ''],
    ['nodes', 'puzzle', '自訂節點', nodes ? `${nodes} 個` : '做一個自己的 Flow 節點', '']
  ];
  return html`<aside class="ag-now" aria-label="現在的狀態"><h2>現在的狀態</h2><${List}>${rows.map(([to, icon, title, sub, meta]) => html`<${Row} key=${to} icon=${icon} title=${title} sub=${sub} meta=${meta} onClick=${() => pane.go('#/agents/' + to)} />`)}</${List}></aside>`;
}
function Teams() {
  const pane = usePane(), list = [...store.all('team', { archived: false })].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  return html`<${Section} title="小隊" note="幾位助手照順序接力，做一件比較大的事" action=${html`<${Btn} size="s" icon="plus" onClick=${() => newTeam(pane)}>組一隊</${Btn}>`}>
    ${list.length ? html`<div class="ag-teams">${list.map((t) => html`<button type="button" class="ag-team" key=${t.id} onClick=${() => pane.go('#/agents/team/' + t.id)}><span class="ag-row-faces" aria-hidden="true">${t.roles.filter((r) => !r.off).slice(0, 8).map((r) => html`<i key=${r.id} class=${'t-' + roleOf(r.role).tone}><${Icon} n=${roleOf(r.role).icon} /></i>`)}</span><b>${t.title || '未命名的小隊'}</b><small>${t.lastRun ? `上次 ${fmtAgo(t.lastRun.at)}，${t.lastRun.ok ? '完成了' : '沒有完成'}` : t.desc || `${t.roles.filter((r) => !r.off).length} 個角色`}</small></button>`)}</div>`
      : html`<p class="ag-quiet">例如：研究員找資料、編輯寫成報告、審查挑出沒有根據的地方。選一個範本就能開始。</p>`}</${Section}>`;
}
export default function AgentsHome() {
  const pane = usePane(), all = personaList({ all: true }).filter((p) => p.id !== 'chizu'), off = settings.get('ai.personas.off', []), shown = all.filter((p) => !off.includes(p.id)), hidden = all.filter((p) => off.includes(p.id));
  useEffect(() => { mcp().catch(() => {}); }, []);
  const more = (e) => menu(e, [
    { label: '新增助手', icon: 'user-plus', run: () => addPersona(pane) }, { label: '匯入助手', icon: 'upload', hint: '芝芝匯出的 .json', run: () => importPersona(pane) },
    hidden.length && '-', ...hidden.map((p) => ({ label: `把「${p.title}」放回名單`, icon: p.icon, run: () => settings.set('ai.personas.off', off.filter((x) => x !== p.id)) }))
  ]);
  return html`<${Frame} title="AI 中心" wide class="ag-home" base="" up=""><div class=${cx('ag-hm', pane.size)}>
    <div class="ag-hm-l"><${Lead} />
      <${Section} title="助手" note=${`${shown.length} 位`} action=${html`<${Btn} size="s" icon="plus" iconEnd="caret-down" onClick=${more}>新增</${Btn}>`}><div class="ag-men">${shown.map((p) => html`<${Person} key=${p.id} p=${p} />`)}</div></${Section}>
      <${Teams} /></div>
    <${Now} />
  </div></${Frame}>`;
}
