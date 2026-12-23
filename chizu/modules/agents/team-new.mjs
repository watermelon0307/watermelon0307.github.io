// 組一隊：從範本開始，或從空白開始。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { sheet, Row, List, toast } from '../../core/ui.mjs';
import { TEAM_TEMPLATES, fromTemplate, makeRole, roleOf, DEFAULT_LIMITS, DEFAULT_PERMS } from '../../ai/team.mjs';

const start = (pane, data) => { const o = store.create('team', data, { label: '組一隊' }); pane.go('#/agents/team/' + o.id); toast(`已加入「${o.title}」`, { undo: true }); };
export const newTeam = (pane) => sheet(({ close }) => html`<${List}>${TEAM_TEMPLATES.map((t) => html`<${Row} key=${t.id} icon=${t.icon} title=${t.title} sub=${t.desc} meta=${`${t.roles.length} 個角色`} onClick=${() => { close(); start(pane, fromTemplate(t)); }} />`)}
  <${Row} icon="plus" title="從空白開始" sub=${`先放一位${roleOf('planner').name}和一位${roleOf('executor').name}`} onClick=${() => { close(); start(pane, { title: '我的小隊', icon: 'users-three', desc: '', mode: 'order', perms: [...DEFAULT_PERMS], limits: { ...DEFAULT_LIMITS }, roles: [makeRole('guardian'), makeRole('planner'), makeRole('executor')] }); }} /></${List}>`, { title: '組一隊', sub: '幾位助手照順序接力，做一件比較大的事', size: 'm' });
