// 操作紀錄：像帳本一樣一天一頁，誰、什麼時候、做了什麼、可不可以復原，都是真的發生過的事。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { PERMS, toolLog, tools } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { dateOf, today, fmtDate, fmtRelDay } from '../../core/time.mjs';
import { Btn, Search, Select, Seg, Empty, Section, confirm, download, toast } from '../../core/ui.mjs';
import { Frame } from './kit.mjs';
import { Entry, SOURCES, whoOf } from './ledger.mjs';

const cell = (v) => { const s = String(v ?? '').replace(/"/g, '""'); return `"${/^[=+\-@\t\r]/.test(s) ? "'" + s : s}"`; };   // 開頭是 = 的內容，試算表會當成公式執行
export const toCSV = (list) => '\uFEFF' + [['時間', '誰', '做了什麼', '類別', '結果', '說明', '填的內容'], ...list.map((e) => [e.at, whoOf(e).name, e.title, PERMS[e.perm], e.ok ? '完成' : '沒做成', e.ok ? e.message : e.error, JSON.stringify(e.args || {})])].map((r) => r.map(cell).join(',')).join('\r\n');

export default function Log({ route, base = '#/agents' }) {
  const pane = usePane(), all = toolLog.value, q0 = route?.query || {}, [q, setQ] = useState(''), [who, setWho] = useState(q0.by || 'others'), [what, setWhat] = useState('change');
  const list = useMemo(() => {
    const t = q.trim().toLowerCase(); return all.filter((e) => (who === 'all' || (who === 'others' ? e.source !== 'user' : e.source === who)) && (what === 'all' || (what === 'bad' ? !e.ok : what === 'change' ? e.perm !== 'read' : e.perm === what)) && (!t || [e.title, e.message, e.error, whoOf(e).name, JSON.stringify(e.args)].join(' ').toLowerCase().includes(t)));
  }, [all, q, who, what]);
  const days = useMemo(() => { const m = new Map(); for (const e of list) { const d = dateOf(e.at); if (!m.has(d)) m.set(d, []); m.get(d).push(e); } return [...m]; }, [list]);
  const undoable = list.filter((e) => e.undoId && store.canStep(e.undoId)), used = new Set(all.map((e) => e.source));
  const clear = async () => { if (await confirm({ title: '清掉所有操作紀錄？', text: '只清掉紀錄，做過的事不會變。清掉之後，這裡就不能一筆一筆復原了。', ok: '清掉', danger: true })) { toolLog.value = []; settings.set('log.tools', []); toast('紀錄清掉了'); } };
  const none = !all.length ? { title: '還沒有紀錄', text: '芝芝、自動化和小工具動到你的資料時，會一筆一筆記在這裡，做錯的可以復原。' } : { title: '沒有符合的紀錄', text: '換個條件，或把搜尋清掉。' };
  return html`<${Frame} base=${base} title="操作紀錄" class="ag-logs" more=${() => [{ label: '匯出成試算表', icon: 'download', disabled: !list.length, run: () => { download(toCSV(list), `操作紀錄 ${today()}.csv`, 'text/csv'); toast(`匯出 ${list.length} 筆`); } }, { label: '自動化每一步的紀錄', icon: 'workflow', run: () => pane.go('#/flow/runs') }, '-', { label: '清掉紀錄', icon: 'trash', danger: true, disabled: !all.length, run: clear }]}>
    <div class="ag-log-f"><${Search} value=${q} onInput=${setQ} placeholder="找做過的事" /><${Select} label="看誰做的" value=${who} onChange=${setWho} options=${[{ v: 'others', label: '不是我按的' }, { v: 'all', label: '全部' }, ...Object.entries(SOURCES).filter(([k]) => used.has(k)).map(([k, [label, icon]]) => ({ v: k, label, icon }))]} />
      <${Seg} label="看哪一種" value=${what} onChange=${setWhat} options=${[{ v: 'change', label: '有動到資料' }, { v: 'bad', label: '沒做成', count: all.filter((e) => !e.ok).length || undefined }, { v: 'all', label: '全部' }]} /></div>
    ${days.length ? html`${days.map(([d, l]) => html`<section class="ag-day" key=${d}><h2>${fmtRelDay(d)}<small>${fmtRelDay(d) === fmtDate(d) ? '' : fmtDate(d)}</small><span>${l.length} 筆${l.some((e) => !e.ok) ? `，${l.filter((e) => !e.ok).length} 筆沒做成` : ''}</span></h2><ol>${l.map((e) => html`<${Entry} key=${e.id} e=${e} />`)}</ol></section>`)}
      <p class="cz-dim ag-log-n">存在這台裝置，重新打開後留最近 120 筆。金鑰和密碼不會寫進來。${undoable.length ? `現在有 ${undoable.length} 筆可以復原。` : ''}</p>` : html`<${Empty} icon="receipt-text" title=${none.title} text=${none.text} action=${!all.length ? html`<${Btn} onClick=${() => pane.go('#/agents/perms')}>看芝芝能做什麼</${Btn}>` : (q || who !== 'all' || what !== 'all') && html`<${Btn} onClick=${() => { setQ(''); setWho('all'); setWhat('all'); }}>看全部紀錄</${Btn}>`} />`}</${Frame}>`;
}
export { tools, Section };
