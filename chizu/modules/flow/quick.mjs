// UI-025 快捷面板：常用的幾條，一按就跑，直接在按鈕上看到進度。手機從下面拉上來，桌面是一個小視窗。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane, go } from '../../core/router.mjs';
import { Page, Btn, Icon, Empty, Search, Check, sheet, toast, loadCSS, cx } from '../../core/ui.mjs';
import { live, runFlow, validate, stateInfo } from '../../flow/index.mjs';
import { Title } from './studio.mjs';
import { ended, start } from './live.mjs';
import { flows, quickIds, setQuick, flowIcon, toneOf, triggerText, askPerms, dayAt } from './parts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 沒挑過就先放：釘選的、手動的、最近跑過的 */
export function quickFlows(max = 12) {
  const ids = quickIds(), all = flows(); if (ids) return ids.map((id) => all.find((f) => f.id === id)).filter(Boolean);
  const score = (f) => (f.pinned ? 4 : 0) + (f.trigger.type === 'manual' ? 2 : 0) + (f.lastRun ? 1 : 0); return all.filter((f) => !validate(f).some((x) => x.level === 'error')).sort((a, b) => score(b) - score(a) || String(b.lastRun?.at || '').localeCompare(String(a.lastRun?.at || ''))).slice(0, max);
}
/** 從任何地方跑一條：先檢查、問權限，跑完用提示告訴你 */
export async function runFromAnywhere(id, { quiet } = {}) {
  const f = store.peek(id); if (!f) return toast('這條自動化不在了', { tone: 'warn' });
  try {
    await start(); const bad = validate(f).find((x) => x.level === 'error'); if (bad) return toast(`「${f.title}」${bad.text}`, { tone: 'warn', action: { label: '去設定', run: () => go(`#/flow/edit/${id}${bad.node ? '?node=' + bad.node : ''}`) } });
    if (!(await askPerms(f, '允許並執行'))) return; const r = await runFlow(id, { mode: 'live', source: 'manual' }), see = { label: '看過程', run: () => go('#/flow/run/' + r.id) }; if (!quiet) toast(`開始執行「${f.title}」`, { action: see, icon: 'play' });
    r.done.then((x) => { if (x.status === 'completed' || x.status === 'partial') toast(`「${f.title}」${x.status === 'completed' ? '做完了' : '做完了一部分'}`, { tone: x.status === 'completed' ? 'ok' : 'warn', action: { label: '看結果', run: see.run } }); }, () => {}); return r;
  } catch (e) { toast(e.message, { tone: 'bad' }); }
}
const running = (id) => [...live.value.values()].map((s) => s.value).find((r) => r.flowId === id && !ended(r));
export function QuickBtn({ f, small }) {
  const r = running(f.id), [just, set] = useState(null), done = r ? Object.values(r.nodes || {}).filter((n) => ['done', 'skipped'].includes(n.status)).length / Math.max(1, r.flow.nodes.length) : 0;
  useEffect(() => { if (!just) return; const t = setTimeout(() => set(null), 2400); return () => clearTimeout(t); }, [just]);
  const press = async () => { if (r) return go('#/flow/run/' + r.id); const x = await runFromAnywhere(f.id, { quiet: true }); x?.done.then((v) => set(v.status), () => {}); };
  const st = r ? (r.status === 'approval' ? '等你確認' : stateInfo(r.status).name) : just ? stateInfo(just).name : small ? '' : f.lastRun ? dayAt(f.lastRun.at) : triggerText(f);
  return html`<button type="button" class=${cx('fs-qb', 't-' + (toneOf(f) || 'gray'), r && 'is-run', just === 'completed' && 'is-ok', small && 'is-s')} style=${r ? { '--p': Math.max(.04, done) } : undefined} onClick=${press} aria-label=${`${r ? '看' : '執行'}「${f.title}」`}><span class="fs-qb-i"><${Icon} n=${just === 'completed' ? 'check' : r?.status === 'approval' ? 'shield-check' : flowIcon(f)} /></span><b>${f.title}</b>${st && html`<small>${st}</small>`}</button>`;
}
function Panel({ close }) {
  const [q, set] = useState(''), s = q.trim().toLowerCase(), all = flows(), list = s ? all.filter((f) => f.title.toLowerCase().includes(s)) : quickFlows(9);
  return html`<div class="fs-qp">${all.length > 6 && html`<${Search} value=${q} onInput=${set} placeholder="找一條來跑" />`}${list.length ? html`<div class="fs-qg">${list.slice(0, 12).map((f) => html`<${QuickBtn} key=${f.id} f=${f} />`)}</div>` : html`<${Empty} small icon="workflow" title=${s ? '找不到這條' : '還沒有可以執行的自動化'} text=${s ? '換一個名稱找找看。' : '建立之後，從這裡一按就跑。'} action=${!s && html`<${Btn} onClick=${() => { close(); go('#/flow/new'); }}>建立自動化</${Btn}>`} />`}<footer><${Btn} size="s" kind="plain" onClick=${() => { close(); go('#/flow/quick'); }}>挑選與排序</${Btn}></footer></div>`;
}
export function openQuick() { start().catch(() => {}); return sheet(({ close }) => html`<${Panel} close=${close} />`, { title: '執行自動化', size: 's', center: true }); }

export default function QuickPage() {
  const pane = usePane(), list = quickFlows(24), all = flows(), ids = list.map((f) => f.id), [edit, set] = useState(false), save = (v) => settings.set('flow.quick.list', v);
  const move = (id, d) => { const i = ids.indexOf(id), j = i + d; if (j < 0 || j >= ids.length) return; const n = [...ids]; [n[i], n[j]] = [n[j], n[i]]; save(n); };
  return html`<${Page} class="fs-quick" title=${html`<${Title}>快捷面板</${Title}>`} sub="按一下就跑。首頁小工具、桌寵和指令面板用的也是這幾條。" actions=${all.length > 0 && html`<${Btn} size="s" onClick=${() => { if (!edit && !quickIds()) save(ids); set(!edit); }}>${edit ? '完成' : '挑選'}</${Btn}>`}>
    ${!all.length ? html`<${Empty} icon="layout-grid" title="還沒有自動化" text="建立之後，把常用的放在這裡。" action=${html`<${Btn} kind="primary" onClick=${() => pane.go('#/flow/new')}>建立自動化</${Btn}>`} />` : edit ? html`<ul class="fs-qe">${[...list, ...all.filter((f) => !ids.includes(f.id))].map((f) => { const on = ids.includes(f.id); return html`<li key=${f.id}><${Check} on=${on} label=${`把「${f.title}」放進快捷面板`} onChange=${() => setQuick(f.id, !on)} /><button type="button" onClick=${() => setQuick(f.id, !on)}><b>${f.title}</b><small>${triggerText(f)}</small></button>${on && html`<span><button type="button" class="cz-ib" aria-label=${`「${f.title}」往前`} disabled=${ids[0] === f.id} onClick=${() => move(f.id, -1)}><${Icon} n="arrow-up" /></button><button type="button" class="cz-ib" aria-label=${`「${f.title}」往後`} disabled=${ids.at(-1) === f.id} onClick=${() => move(f.id, 1)}><${Icon} n="arrow-down" /></button></span>`}</li>`; })}</ul>` : html`<div class="fs-qg is-page">${list.map((f) => html`<${QuickBtn} key=${f.id} f=${f} />`)}</div>`}</${Page}>`;
}
