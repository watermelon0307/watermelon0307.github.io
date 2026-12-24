// 芝芝 Flow 工作室的導覽與外框。桌面換側欄、手機換底欄（shell/studio.mjs）；並排的那一格沒有側欄，改成上方分頁。
import { html } from '../../core/lib.mjs';
import { usePane, go } from '../../core/router.mjs';
import { Icon, IconBtn, menu, cx } from '../../core/ui.mjs';
import { useStudio, StudioBack } from '../../shell/studio.mjs';
import { phone } from '../../shell/state.mjs';
import { waiting } from './live.mjs';

const at = (...names) => (r) => r.id === 'flow' && names.includes(r.path[0] || '');
export const STUDIO = {
  id: 'flow', name: '自動化工作室', sub: '芝芝 Flow', icon: 'workflow', home: '#/flow',
  items: [
    { id: 'home', label: '首頁', icon: 'house', href: '#/flow', on: at('') },
    { id: 'list', label: '我的工作流', short: '工作流', icon: 'workflow', href: '#/flow/list', on: at('list', 'edit', 'versions', 'share') },
    { id: 'market', label: '模板市場', short: '模板', icon: 'layout-template', href: '#/flow/market', on: at('market') },
    { id: 'runs', label: '執行紀錄', short: '紀錄', icon: 'history', href: '#/flow/runs', on: at('runs', 'run', 'doctor'), badge: () => waiting.value },
    '-',
    { id: 'connect', label: '應用連接', icon: 'plug', href: '#/flow/connect', on: at('connect') },
    { id: 'mcp', label: 'MCP 工具', icon: 'blocks', href: '#/flow/mcp', on: at('mcp') },
    { id: 'skills', label: '技能', icon: 'graduation-cap', href: '#/flow/skills', on: at('skills') },
    { id: 'models', label: '模型', icon: 'brain', href: '#/flow/models', on: at('models') },
    '-',
    { id: 'keys', label: '憑證', icon: 'key-round', href: '#/flow/keys', on: at('keys') },
    { id: 'budget', label: '用量與預算', icon: 'coins', href: '#/flow/budget', on: at('budget') },
    { id: 'perms', label: '權限', icon: 'shield-check', href: '#/flow/perms', on: at('perms') },
    { id: 'nodes', label: '自訂節點', icon: 'puzzle', href: '#/flow/nodes', on: at('nodes') },
    { id: 'dev', label: '開發者中心', icon: 'terminal-window', href: '#/dev', on: () => false },
    { id: 'themes', label: '主題工坊', icon: 'palette', href: '#/themes', on: () => false },
    { id: 'settings', label: '設定', icon: 'settings', href: '#/flow/settings', on: at('settings', 'quick') }
  ],
  bar: ['home', 'list', 'market', 'runs', 'settings'],
  action: { label: '建立自動化', icon: 'plus', run: () => go('#/flow/new') }
};
const BAR = STUDIO.bar.map((id) => STUDIO.items.find((x) => x.id === id));
const REST = STUDIO.items.filter((x) => x !== '-' && !STUDIO.bar.includes(x.id));

// 並排的窄格：上面放五個分頁，其餘收進「更多」
function Tabs({ path }) {
  const pane = usePane(), r = { id: 'flow', path }, open = (it) => pane.go(it.href), cur = REST.find((x) => x.on(r));
  return html`<nav class="fs-tabs" aria-label="自動化工作室">${BAR.map((it) => html`<button type="button" key=${it.id} class=${cx(it.on(r) && 'is-on')} aria-current=${it.on(r) ? 'page' : undefined} onClick=${() => open(it)}>${it.short || it.label}${it.badge?.() ? html`<b>${it.badge()}</b>` : null}</button>`)}
    <button type="button" class=${cx(cur && 'is-on')} onClick=${(e) => menu(e.currentTarget, REST.map((it) => ({ label: it.label, icon: it.icon, checked: it === cur || undefined, run: () => open(it) })))}>${cur ? cur.label : '更多'}<${Icon} n="caret-down" /></button></nav>`;
}
// rail：畫布這種需要寬度的頁面，桌面側欄先收成窄條；bare：頁面自己有工具列，不要分頁
export function Studio({ path = [], rail = false, bare = false, children }) {
  const main = useStudio(STUDIO, { rail });
  return html`<div class="fs">${!main && !bare && html`<${Tabs} path=${path} />`}<div class="fs-view">${children}</div></div>`;
}
// 手機沒有側欄，主要頁面的標題前面放「回到芝芝」；桌面與並排的格子不用
export function Title({ children }) {
  return usePane().id === 'main' && phone.value ? html`<span class="fs-title"><${StudioBack} /><h1>${children}</h1></span>` : html`<h1>${children}</h1>`;
}
// 沒有放進手機底欄的頁面，左上角回到上一層
export const Up = ({ to, label = '返回' }) => { const pane = usePane(); return html`<${IconBtn} n="caret-left" label=${label} class="cz-ph-back" onClick=${() => pane.go(to)} />`; };
