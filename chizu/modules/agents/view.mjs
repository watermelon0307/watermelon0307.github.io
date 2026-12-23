// AI 中心的入口：依網址打開各頁。模型、MCP、技能、憑證、權限、自訂節點這幾頁和 Flow 工作室共用同一份。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Skeleton, Empty, Btn } from '../../core/ui.mjs';
import { Frame } from './kit.mjs';

const PAGES = {
  '': () => import('./home.mjs'), persona: () => import('./persona.mjs'), team: () => import('./team.mjs'), log: () => import('./log.mjs'),
  models: () => import('./models.mjs'), mcp: () => import('./mcp.mjs'), skills: () => import('./skills.mjs'), keys: () => import('./keys.mjs'),
  perms: () => import('./perms.mjs'), nodes: () => import('./custom-node.mjs'), node: () => import('./custom-node.mjs'), connect: () => import('./connect.mjs')
};
const ready = new Map();
export default function Agents({ path = [], query, hash }) {
  const name = path[0] || '', pane = usePane(), [, tick] = useState(0), [bad, setBad] = useState(null), load = PAGES[name], V = ready.get(name);
  useEffect(() => {
    setBad(null); if (!load || V) return; let live = true;
    load().then((m) => { ready.set(name, m.default); if (live) tick((n) => n + 1); }, (e) => { console.error(e); if (live) setBad(e); });
    return () => { live = false; };
  }, [name]);
  if (V) return html`<${V} key=${name} route=${{ id: 'agents', path, query, hash }} base="#/agents" />`;
  if (!load || bad) return html`<${Frame} title="AI 中心"><${Empty} icon="question" title=${bad ? '這一頁沒有打開' : '沒有這一頁'} text=${bad ? '可能是網路斷了，重新整理再試一次。' : '網址可能打錯了。'} action=${html`<${Btn} onClick=${() => (bad ? location.reload() : pane.go('#/agents'))}>${bad ? '重新整理' : '回 AI 中心'}</${Btn}>`} /></${Frame}>`;
  return html`<${Frame} title=" "><${Skeleton} lines=${6} /></${Frame}>`;
}
