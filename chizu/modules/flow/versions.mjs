// UI-020 版本歷史：每次改了什麼、當時長什麼樣，可以拿回來。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Empty, Skeleton, prompt, confirm, toast, cx } from '../../core/ui.mjs';
import { versionsOfFlow, saveVersion, restoreFlowVersion, diffFlows } from '../../flow/index.mjs';
import { Up } from './studio.mjs';
import { Mini } from './mini.mjs';
import { useLater, dayAt, copyFlow, triggerText } from './parts.mjs';

export default function Versions({ route }) {
  const id = route.path[1], pane = usePane(), flow = store.get(id), [n, again] = useState(0), list = useLater(() => versionsOfFlow(id), [id, n, flow?.updatedAt]), [key, setKey] = useState(null), cur = list?.find((v) => v.key === key) || list?.[0], narrow = pane.size === 'narrow';
  const back = html`<${Up} to=${flow ? '#/flow/edit/' + id : '#/flow/list'} label="回到流程" /><h1>版本歷史</h1>`;
  if (!flow) return html`<${Page} title=${back}><${Empty} icon="workflow" title="這條流程不在了" text="可能已經刪掉。垃圾桶裡還找得到的話，放回來就看得到版本。" action=${html`<${Btn} onClick=${() => pane.go('#/trash')}>打開垃圾桶</${Btn}>`} /></${Page}>`;
  const keep = async () => { const note = await prompt({ title: '留下現在的版本', placeholder: '這版改了什麼（可以不填）', ok: '留下版本' }); if (note === null || note === undefined) return; await saveVersion(id, note.trim() || '手動留下的版本'); again(n + 1); toast('版本留好了', { tone: 'ok' }); };
  const restore = async () => { if (!(await confirm({ title: `回到版本 ${cur.version}？`, text: '現在的樣子會先留成一個版本，之後還換得回來。', ok: '回到這個版本' }))) return; try { await restoreFlowVersion(id, cur.key); again(n + 1); setKey(null); toast(`已回到版本 ${cur.version}`, { tone: 'ok', undo: true }); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  const gap = cur ? diffFlows(flow, cur.flow) : [], look = cur && html`<div class="fs-ver-r"><header><div><h2>版本 ${cur.version}</h2><p>${dayAt(cur.at)}・${triggerText(cur.flow)}</p></div>${gap.length ? html`<${Btn} size="s" onClick=${() => { const c = copyFlow({ ...flow, ...cur.flow, id: flow.id, title: `${flow.title} ${cur.version}` }); pane.go('#/flow/edit/' + c.id); }}>另存一份</${Btn}><${Btn} size="s" kind="primary" onClick=${restore}>回到這個版本</${Btn}>` : html`<span class="cz-chip">現在的樣子</span>`}</header><div class="fs-stage"><${Mini} flow=${cur.flow} /></div>${gap.length > 0 && html`<section><h3>回到這版會改</h3><ul>${gap.map((c, i) => html`<li key=${i}>${c.text}</li>`)}</ul></section>`}</div>`;
  return html`<${Page} wide class="fs-vers" title=${back} sub=${flow.title} actions=${html`<${Btn} size="s" icon="plus" onClick=${keep}>留下版本</${Btn}>`}>
    ${list === null ? html`<${Skeleton} lines=${5} />` : !list.length ? html`<${Empty} icon="git-branch" title="還沒有版本" text="在編輯器按儲存，或在這裡留下一個版本，之後就能回來。" action=${html`<${Btn} kind="primary" onClick=${keep}>留下現在的版本</${Btn}>`} />` : html`<div class="fs-ver"><ol>${list.map((v) => html`<li key=${v.key} class=${cx(v.key === cur?.key && 'is-on')}><button type="button" aria-current=${v.key === cur?.key} onClick=${() => setKey(v.key)}><b>${v.version}${v.note && html`<em>${v.note}</em>`}</b><small>${dayAt(v.at)}</small>${v.changes.length > 0 && html`<span>${v.changes.slice(0, 3).map((c) => c.text).join('、')}</span>`}</button>${narrow && v.key === cur?.key && look}</li>`)}</ol>${!narrow && look}</div>`}</${Page}>`;
}
