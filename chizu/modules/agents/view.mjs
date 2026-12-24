// AI 中心：模型、助手、技能、連接（MCP）、權限、用量。引擎都在 chizu/ai/，這裡只有畫面。
import { html } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Seg, cx } from '../../core/ui.mjs';
import { Models } from './models.mjs';
import { Helpers } from './helpers.mjs';
import { Skills } from './skills.mjs';
import { Connect } from './connect.mjs';
import { Perms, Usage } from './limits.mjs';

const TABS = [['models', '模型', Models], ['helpers', '助手', Helpers], ['skills', '技能', Skills], ['connect', '連接', Connect], ['perms', '權限', Perms], ['usage', '用量', Usage]], ALIAS = { keys: 'models', mcp: 'connect' };
export default function AICenter({ path }) {
  const pane = usePane(), at = ALIAS[path[0]] || path[0], tab = TABS.find(([v]) => v === at) || TABS[0], V = tab[2];
  return html`<${Page} title="AI 中心" class=${cx('ag', 'is-' + tab[0])} tabs=${html`<${Seg} label="AI 中心" value=${tab[0]} block=${pane.size === 'narrow'} onChange=${(v) => pane.go('#/agents/' + v, { replace: true })} options=${TABS.map(([v, label]) => ({ v, label }))} />`}><${V} key=${tab[0]} /></${Page}>`;
}
