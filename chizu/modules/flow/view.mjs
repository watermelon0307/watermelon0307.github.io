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
  budget: { name: '用量與預算', load: () => import('./budget.mjs') },
  versions: { name: '版本紀錄', load: () => import('./versions.mjs') },
  share: { name: '分享與發布', load: () => import('./share.mjs') },
  quick: { name: '快捷面板', load: () => import('./quick.mjs') },
  settings: { name: '自動化設定', load: () => import('./settings.mjs').then((m) => m.SettingsPage) }
};
// 模型、連接、技能、權限都在 AI 中心；舊網址轉過去
const MOVED = { connect: 'connect', mcp: 'connect', skills: 'skills', models: 'models', keys: 'models', perms: 'perms' };
const got = new Map();
async function loadPage(id) { if (!got.has(id)) { const m = await PAGES[id].load(); got.set(id, m.default || m); } return got.get(id); }

const Wait = () => html`<div class="cz-page fs-wait"><${Skeleton} lines=${5} /></div>`;
const Missing = ({ name, again }) => html`<div class="cz-page"><${Empty} icon="cloud-slash" title=${`「${name}」沒有載入成功`} text=${navigator.onLine ? '請檢查網路後重試' : '目前離線，連線後開啟一次即可離線使用'} action=${html`<${Btn} icon="refresh-cw" onClick=${again}>再試一次</${Btn}>`} /></div>`;
const Lost = () => { const pane = usePane(); return html`<div class="cz-page"><${Empty} icon="compass" title="找不到頁面" text="網址有誤或流程已刪除" action=${html`<${Btn} onClick=${() => pane.go('#/flow')}>回自動化首頁</${Btn}>`} /></div>`; };

export default function FlowView({ path = [], query = {}, hash = '' }) {
  const id = path[0] || '', page = PAGES[id], [View, setView] = useState(() => got.get(id) || null), [shown, setShown] = useState(id), [err, setErr] = useState(null), [tries, again] = useState(0);
  // 打開工作室就啟動排程；啟動不了不影響看畫面，各頁自己會說明
  useEffect(() => { start().catch(() => {}); }, []);
  const pane = usePane(); useEffect(() => { if (MOVED[id]) pane.go('#/agents/' + MOVED[id], { replace: true }); }, [id]);
  useEffect(() => {
    if (!page) return;
    let live = true; setErr(null);
    loadPage(id).then((v) => { if (live) { setView(() => v); setShown(id); } }, (e) => { console.error(e); if (live) setErr(e); });
    return () => { live = false; };
  }, [id, tries]);
  const route = { id: 'flow', path, query, hash }, ready = View && shown === id;
  const body = MOVED[id] ? html`<${Wait} />` : !page ? html`<${Lost} />` : err ? html`<${Missing} name=${page.name} again=${() => again((n) => n + 1)} />` : ready ? html`<${Guard} key=${id} name=${page.name}><${View} route=${route} base="#/flow" /></${Guard}>` : html`<${Wait} />`;
  return html`<${Studio} path=${path} rail=${!!page?.rail} bare=${!!page?.bare}>${body}</${Studio}>`;
}
