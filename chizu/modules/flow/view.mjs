// 芝芝 Flow：依網址決定哪一頁（FLOW.md 第 5 節的表）。每一頁都是用到才載入。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Empty, Guard, Skeleton } from '../../core/ui.mjs';
import { Studio } from './studio.mjs';
import { start } from './live.mjs';

const PAGES = {
  '': { name: '首頁', load: () => import('./home.mjs') },
  list: { name: '我的工作流', load: () => import('./list.mjs') },
  new: { name: '建立自動化', load: () => import('./create.mjs') },
  edit: { name: '節點編輯器', load: () => import('./editor/index.mjs'), rail: true, bare: true },
  run: { name: '執行面板', load: () => import('./run.mjs') },
  runs: { name: '執行紀錄', load: () => import('./runs.mjs') },
  doctor: { name: '錯誤診斷', load: () => import('./doctor.mjs') },
  market: { name: '模板市場', load: () => import('./market.mjs') },
  budget: { name: '費用與預算', load: () => import('./budget.mjs') },
  versions: { name: '版本歷史', load: () => import('./versions.mjs') },
  share: { name: '分享與發布', load: () => import('./share.mjs') },
  quick: { name: '快捷面板', load: () => import('./quick.mjs') },
  settings: { name: '自動化設定', load: () => import('./settings.mjs').then((m) => m.SettingsPage) },
  connect: { name: '應用連接', load: () => import('../agents/connect.mjs') },
  mcp: { name: 'MCP 工具', load: () => import('../agents/mcp.mjs') },
  skills: { name: '技能', load: () => import('../agents/skills.mjs') },
  keys: { name: '憑證', load: () => import('../agents/keys.mjs') },
  models: { name: '模型', load: () => import('../agents/models.mjs') },
  perms: { name: '權限', load: () => import('../agents/perms.mjs') },
  nodes: { name: '自訂節點', load: () => import('../agents/custom-node.mjs') }
};
const got = new Map();
async function loadPage(id) { if (!got.has(id)) { const m = await PAGES[id].load(); got.set(id, m.default || m); } return got.get(id); }

const Wait = () => html`<div class="cz-page fs-wait"><${Skeleton} lines=${5} /></div>`;
const Missing = ({ name, again }) => html`<div class="cz-page"><${Empty} icon="cloud-slash" title=${`「${name}」沒有載入成功`} text=${navigator.onLine ? '可能是網路中斷了一下，再試一次看看。' : '現在離線，而這一頁還沒有下載過。連上網路後打開一次，之後離線也能用。'} action=${html`<${Btn} icon="refresh-cw" onClick=${again}>再試一次</${Btn}>`} /></div>`;
const Lost = () => { const pane = usePane(); return html`<div class="cz-page"><${Empty} icon="compass" title="工作室裡沒有這一頁" text="網址可能打錯，或這條流程已經不在了。" action=${html`<${Btn} onClick=${() => pane.go('#/flow')}>回自動化首頁</${Btn}>`} /></div>`; };

export default function FlowView({ path = [], query = {}, hash = '' }) {
  const id = path[0] || '', page = PAGES[id], [View, setView] = useState(() => got.get(id) || null), [shown, setShown] = useState(id), [err, setErr] = useState(null), [tries, again] = useState(0);
  // 打開工作室就啟動排程；啟動不了不影響看畫面，各頁自己會說明
  useEffect(() => { start().catch(() => {}); }, []);
  useEffect(() => {
    if (!page) return;
    let live = true; setErr(null);
    loadPage(id).then((v) => { if (live) { setView(() => v); setShown(id); } }, (e) => { console.error(e); if (live) setErr(e); });
    return () => { live = false; };
  }, [id, tries]);
  const route = { id: 'flow', path, query, hash }, ready = View && shown === id;
  const body = !page ? html`<${Lost} />` : err ? html`<${Missing} name=${page.name} again=${() => again((n) => n + 1)} />` : ready ? html`<${Guard} key=${id} name=${page.name}><${View} route=${route} base="#/flow" /></${Guard}>` : html`<${Wait} />`;
  return html`<${Studio} path=${path} rail=${!!page?.rail} bare=${!!page?.bare}>${body}</${Studio}>`;
}
