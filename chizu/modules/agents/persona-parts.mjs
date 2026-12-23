// 助手頁裡「看得到什麼、能做什麼、會哪些技能、用哪個模型」四塊的編輯。平常只顯示一句話，點了才展開。
import { html, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { PERMS, moduleList, toolList, modules, titleOf, canShareWithAI, kindInfo } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { Icon, Btn, Chip, Options, Seg, Select, ObjChip, menu, pickObject, allTags, cx } from '../../core/ui.mjs';
import { providers, usable } from '../../ai/providers.mjs';
import { allowedTools, inScope, scopeNames, scopeCount, scoped } from '../../ai/personas.mjs';
import { allSkills, skillFits, giveSkill } from '../../ai/skills.mjs';
import { mcpSig } from '../../ai/mcp.mjs';

// 一列事實：左邊問題、右邊一句話，點了在底下展開
export function Fact({ icon, label, text, open, onToggle, children }) {
  return html`<section class=${cx('ag-fact', open && 'is-open')}><button type="button" aria-expanded=${open} onClick=${onToggle}><${Icon} n=${icon} /><b>${label}</b><span>${text}</span><${Icon} n="caret-down" class="ag-fact-c" /></button>${open && html`<div class="ag-fact-b">${children}</div>`}</section>`;
}
const some = (list, n, unit) => (list.length > n ? `${list.slice(0, n).join('、')} 等 ${list.length} ${unit}` : list.join('、'));

// ---------- 看得到什麼 ----------
export const scopeText = (p) => (scoped(p) ? (scopeCount(p) ? some(scopeNames(p), 3, '個地方') : '還沒指定，什麼都看不到') : '你的全部內容，上鎖的和私密種類除外');
const SOURCES = [['folders', '資料夾', 'folder', 'folder'], ['tags', '標籤', 'hash', null], ['projects', '專案', 'square-kanban', 'project'], ['spaces', '空間', 'squares-four', null], ['ids', '單獨的內容', 'file-text', '*']];
export function ScopeEdit({ p, save }) {
  const s = p.scope || { mode: 'all' }, all = store.everything(), refs = p.refs || [];
  const n = useMemo(() => (scoped(p) ? all.filter((o) => canShareWithAI(o) && !['chat', 'persona', 'skill', 'team', 'calendar', 'space'].includes(o.kind) && inScope(p, o)).length : 0), [p.scope, p.refs, all]);
  const put = (patch) => save({ scope: { ...s, ...patch } }, 'scope'), add = (k, v) => v && !(s[k] || []).includes(v) && put({ [k]: [...(s[k] || []), v] }), drop = (k, v) => put({ [k]: s[k].filter((x) => x !== v) });
  const pick = async (e, [k, name, , kind]) => {
    const el = e.currentTarget;
    if (k === 'tags') return menu(el, allTags().slice(0, 60).map(([t, c]) => ({ label: '#' + t, hint: `${c} 筆`, checked: (s.tags || []).includes(t), run: () => ((s.tags || []).includes(t) ? drop('tags', t) : add('tags', t)) })), { title: name });
    if (k === 'spaces') return menu(el, store.all('space').map((o) => ({ label: titleOf(o), icon: o.icon || 'squares-four', run: () => add('spaces', o.id) })), { title: name });
    const o = await pickObject(el, { kinds: kind === '*' ? undefined : [kind], not: s[k] || [], title: name }); if (o) add(k, o.id);
  };
  const can = (k) => (k === 'tags' ? allTags().length : k === 'spaces' ? store.count('space') : k === 'ids' || store.count(k === 'folders' ? 'folder' : 'project'));
  return html`<${Options} cols=${2} value=${s.mode === 'pick' ? 'pick' : 'all'} label="知識範圍" onChange=${(mode) => put({ mode })} options=${[{ v: 'all', label: '全部內容', icon: 'library' }, { v: 'pick', label: '只看指定的地方', icon: 'folder-open' }]} />
    ${s.mode === 'pick' && html`<div class="ag-scope"><div class="cz-chips">${SOURCES.flatMap(([k, , icon]) => (s[k] || []).map((v) => html`<${Chip} key=${k + v} icon=${icon} onRemove=${() => drop(k, v)}>${k === 'tags' ? v : titleOf(store.get(v)) || '已經刪除'}</${Chip}>`))}</div>
      <div class="ag-adds">${SOURCES.filter(([k]) => can(k)).map((x) => html`<${Btn} key=${x[0]} size="s" icon="plus" onClick=${(e) => pick(e, x)}>${x[1]}</${Btn}>`)}</div>
      <p class="cz-dim">${n ? `範圍裡有 ${n} 份內容。搜尋和讀取都只在這裡面，其他功能「列出全部」的工具會收起來。` : '範圍裡還沒有內容，他會說找不到。'}</p></div>`}
    <h4>每次都先讀</h4><div class="cz-chips">${refs.map((r) => html`<${ObjChip} key=${r} id=${r} onRemove=${() => save({ refs: refs.filter((x) => x !== r) }, 'refs')} />`)}${refs.length < 8 && html`<${Chip} icon="plus" class="is-ghost" onClick=${async (e) => { const o = await pickObject(e.currentTarget, { not: refs, title: '每次都先讀哪一份' }); if (o) save({ refs: [...refs, o.id] }, 'refs'); }}>加一份</${Chip}>`}</div>
    <p class="cz-dim">像風格指南、專案背景這種一定要知道的，最多 8 份。</p>`;
}

// ---------- 能做什麼 ----------
const permsIn = (p) => p.tools?.perms || Object.keys(PERMS);
export function toolsText(p) {
  const t = p.tools || { mode: 'all' }; if (t.mode === 'none') return '不用工具，只聊天';
  const names = (t.modules || []).map((m) => modules.get(m)?.name).filter(Boolean), can = permsIn(p);
  return `${can.length === 6 ? '六類權限都可以' : can.map((k) => PERMS[k]).join('、') || '沒有任何權限'}；${t.mode === 'pick' ? `用${some(names, 3, '個功能')}` : '所有功能都能用'}`;
}
export function ToolsEdit({ p, save }) {
  const t = p.tools || { mode: 'all' }, can = permsIn(p), put = (patch) => save({ tools: { ...t, ...patch } }, 'tools'), all = toolList(), n = allowedTools(p, all).length, servers = mcpSig.value.servers.filter((s) => s.on !== false);
  const mods = moduleList().map((m) => [m, all.filter((x) => x.module === m.id).length]).filter(([m, k]) => k && m.id !== 'chat'), on = t.modules || [];
  return html`<${Seg} block value=${t.mode || 'all'} label="可以用的功能" onChange=${(mode) => put({ mode })} options=${[{ v: 'all', label: '所有功能' }, { v: 'pick', label: '挑幾個' }, { v: 'none', label: '不用工具' }]} />
    ${t.mode === 'pick' && html`<div class="cz-chips">${mods.map(([m, k]) => html`<${Chip} key=${m.id} icon=${m.icon} on=${on.includes(m.id)} title=${`${k} 個工具`} onClick=${() => put({ modules: on.includes(m.id) ? on.filter((x) => x !== m.id) : [...on, m.id] })}>${m.name}</${Chip}>`)}</div>`}
    ${t.mode !== 'none' && html`<h4>最多能做到</h4><div class="cz-chips">${Object.entries(PERMS).map(([k, name]) => html`<${Chip} key=${k} on=${can.includes(k)} icon=${can.includes(k) ? 'check' : 'minus'} onClick=${() => put({ perms: can.includes(k) ? can.filter((x) => x !== k) : Object.keys(PERMS).filter((x) => x === k || can.includes(x)) })}>${name}</${Chip}>`)}</div>
      ${servers.length > 0 && html`<h4>MCP 服務</h4><div class="cz-chips">${servers.map((s) => { const yes = !t.mcp || t.mcp.includes(s.id); return html`<${Chip} key=${s.id} icon="blocks" on=${yes} onClick=${() => { const cur = t.mcp || servers.map((x) => x.id); put({ mcp: yes ? cur.filter((x) => x !== s.id) : [...cur, s.id] }); }}>${s.name}</${Chip}>`; })}</div>`}
      <p class="cz-dim">目前有 ${n} 個工具可以用。這裡只能縮小範圍；要不要先問你，照「權限」頁的設定。</p>`}`;
}

// ---------- 會的技能 ----------
const mine = (p) => allSkills().filter((s) => s.on !== false && skillFits(s, p.id));
export const skillsText = (p) => some(mine(p).map((s) => s.title), 3, '個') || '沒有';
export function SkillsEdit({ p, base }) {
  const pane = usePane(), list = allSkills().filter((s) => s.on !== false);
  return html`<div class="cz-chips">${list.map((s) => { const on = skillFits(s, p.id); return html`<${Chip} key=${s.id} icon=${s.icon || 'graduation-cap'} on=${on} title=${s.desc} onClick=${() => giveSkill(s.id, p.id, !on)}>${s.title}</${Chip}>`; })}<${Chip} icon="arrow-right" class="is-ghost" onClick=${() => pane.go(base + '/skills')}>管理技能</${Chip}></div>
    <p class="cz-dim">平常只記得名稱和用途，用到時才讀全文。</p>`;
}

// ---------- 用哪個模型 ----------
export const modelText = (p) => { const x = p.provider && providers().find((q) => q.id === p.provider); return x ? `固定用${x.name}${usable(x) ? '' : '（現在不能用，會改用預設）'}` : '跟著預設'; };
export function ModelEdit({ p, save, base }) {
  const pane = usePane();
  return html`<div class="ag-pick"><${Select} label="用哪個模型" value=${p.provider || ''} onChange=${(v) => save({ provider: v || null }, 'provider')} options=${[{ v: '', label: '跟著預設', sub: '照模型頁的用途分配' }, ...providers().map((x) => ({ v: x.id, label: x.name, sub: x.model || '還沒選模型' }))]} /><${Btn} size="s" kind="plain" iconEnd="arrow-right" onClick=${() => pane.go(base + '/models')}>模型設定</${Btn}></div>`;
}
export const contentKinds = () => [...new Set(store.everything().map((o) => o.kind))].filter((k) => kindInfo(k).name);
