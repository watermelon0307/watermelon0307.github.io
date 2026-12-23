// UI-002 我的工作流：找得到、比得出哪一條常出錯、一次改很多條。
import { html, useState, useEffect, useMemo, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { go, usePane } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Seg, Search, Chip, Check, Toggle, Empty, TagField, dialog, download, menu, toast, useFileDrop, useHotkey, usePress, isTouch, cx } from '../../core/ui.mjs';
import { setEnabled, stateInfo, toJSON } from '../../flow/index.mjs';
import { phone } from '../../shell/state.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Title } from './studio.mjs';
import { ended } from './live.mjs';
import { flows, FlowIcon, triggerText, nextText, upcoming, dayAt, useRuns, turn, copyFlow, dropFlows, saveFile, missingPerms, openMenu, askPerms } from './parts.mjs';
import { chooseFiles, importFiles, importLink, importPaste } from './incoming.mjs';
import { has } from '../../core/find.mjs';

// ---------- 最近的成績：一次讀完三十天，再分給每一條 ----------
function useMarks() {
  const [runs] = useRuns({ days: 30, limit: 4000 });
  return useMemo(() => { const by = new Map(); for (const r of runs || []) { if (r.mode !== 'live' || !ended(r)) continue; const m = by.get(r.flowId) || { last: [], ok: 0, total: 0 }; m.total++; if (r.status === 'completed') m.ok++; if (m.last.length < 12) m.last.unshift(r); by.set(r.flowId, m); } return by; }, [runs]);
}
const short = (s) => (s === 'completed' ? 'ok' : s === 'failed' || s === 'timed_out' ? 'bad' : s === 'partial' ? 'warn' : 'off');
// 每次一根短線：成功矮、失敗高又紅，不看顏色也分得出來
function Marks({ m }) {
  if (!m?.total) return html`<span class="fs-none">還沒跑過</span>`;
  const bad = m.last.filter((r) => short(r.status) === 'bad').length;
  return html`<span class="fs-marks" role="img" aria-label=${`最近 ${m.last.length} 次，失敗 ${bad} 次；三十天成功率 ${Math.round((m.ok / m.total) * 100)}%`} title=${m.last.slice().reverse().slice(0, 6).map((r) => `${dayAt(r.startedAt)} ${stateInfo(r.status).name}`).join('\n')}>${m.last.map((r) => html`<i key=${r.id} class=${'is-' + short(r.status)} />`)}</span><span class="fs-rate">${Math.round((m.ok / m.total) * 100)}%</span>`;
}

// ---------- 排序 ----------
const SORTS = { next: '下次執行', title: '名稱', last: '最近執行', rate: '成功率', updated: '最近修改' };
const far = '9999';
function sorter(id, marks) {
  const name = (a, b) => a.title.localeCompare(b.title, 'zh-Hant'), rate = (f) => { const m = marks.get(f.id); return m?.total ? m.ok / m.total : 2; }, next = (f) => (f.enabled ? upcoming(f)[0] || far + '1' : far + '2');
  const by = { title: name, next: (a, b) => next(a).localeCompare(next(b)), last: (a, b) => (b.lastRun?.at || '').localeCompare(a.lastRun?.at || ''), rate: (a, b) => rate(a) - rate(b), updated: (a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '') }[id];
  return (a, b) => by(a, b) || name(a, b);
}
const Head = ({ id, sort, set, children, class: c }) => html`<button type="button" role="columnheader" class=${cx(c, sort.id === id && 'is-on')} aria-sort=${sort.id === id ? (sort.up ? 'descending' : 'ascending') : 'none'} onClick=${() => set({ id, up: sort.id === id ? !sort.up : false })}>${children}${sort.id === id && html`<${Icon} n=${sort.up ? 'arrow-up' : 'arrow-down'} />`}</button>`;

// ---------- 一列 ----------
function Item({ f, m, on, picking, pick, pane }) {
  const href = '#/flow/edit/' + f.id, tags = f.tags || [];
  const open = (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); if (picking) pick(f.id, e.shiftKey); else pane.go(href); };
  // 手機長按開始選取，滑鼠右鍵開選單
  const press = usePress((e) => (isTouch.peek() ? pick(f.id) : openMenu(e, f, pane)), open);
  return html`<div role="row" class=${cx('fs-li', on && 'is-on', !f.enabled && 'is-off')}>
    <${Check} on=${on} label=${`選取「${f.title}」`} size="s" onChange=${() => pick(f.id)} class="fs-li-ck" />
    <a role="cell" class="fs-li-n" href=${href} ...${press}><${FlowIcon} flow=${f} size=${36} /><span><b>${f.title || '未命名的自動化'}</b><small>${tags.length ? tags.map((t) => html`<em key=${t}>${t}</em>`) : html`<em class="is-none">沒有標籤</em>`}<i>${triggerText(f)}</i></small></span></a>
    <span role="cell" class="fs-li-t">${triggerText(f)}</span><span role="cell" class="fs-next">${f.enabled ? html`<i class="fs-lit" />` : html`<${Icon} n="pause" />`}${nextText(f)}</span>
    <span role="cell" class="fs-li-m"><${Marks} m=${m} /></span>
    <span role="cell" class="fs-li-e"><${Toggle} on=${f.enabled} label=${`啟用「${f.title}」`} onChange=${(v) => turn(f, v, pane)} /><${IconBtn} n="ellipsis" label=${`「${f.title}」的更多`} onClick=${(e) => openMenu(e.currentTarget, f, pane)} /></span></div>`;
}

// ---------- 一次處理很多條 ----------
async function turnAll(list, on, pane) {
  let done = 0; const skip = [], ask = [];
  for (const f of list) { if (f.enabled === on) continue; if (on && missingPerms(f).length) { ask.push(f); continue; } try { await setEnabled(f.id, on); done++; } catch (e) { skip.push(`「${f.title}」${e.message}`); } }
  for (const f of ask) { if (!(await askPerms(f, '允許並啟用'))) continue; try { await setEnabled(f.id, true); done++; } catch (e) { skip.push(`「${f.title}」${e.message}`); } }
  toast(skip.length ? `${done} 條好了，${skip.length} 條沒有：${skip[0]}` : done ? `已${on ? '啟用' : '暫停'} ${done} 條` : `都已經是${on ? '啟用' : '暫停'}的了`, { tone: skip.length ? 'warn' : 'ok' });
}
const TagBody = ({ list, close }) => { const all = [...new Set(list.flatMap((f) => f.tags || []))], shared = all.filter((t) => list.every((f) => f.tags?.includes(t))), [tags, set] = useState(shared); return html`<div class="fs-in1"><p class="fs-inn">第一個標籤會當成分類，決定圖示的顏色。</p><${TagField} value=${tags} onChange=${set} suggest=${['生活管理', '資料同步', '知識管理', '學習計畫', '影音創作', '工作']} /><footer><${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" onClick=${() => close({ tags, shared })}>套用</${Btn}></footer></div>`; };
async function tagAll(list) {
  const r = await dialog(({ close }) => html`<${TagBody} list=${list} close=${close} />`, { title: `${list.length} 條的標籤`, icon: 'tag' }).done; if (!r) return;
  const gone = r.shared.filter((t) => !r.tags.includes(t));
  store.tx('改標籤', () => { for (const f of list) store.update(f.id, { tags: [...new Set([...r.tags, ...(f.tags || []).filter((t) => !gone.includes(t))])] }); }); toast('標籤改好了', { undo: true });
}
const exportAll = (list) => { if (list.length === 1) return saveFile(list[0]); download(JSON.stringify({ type: 'chizu.flows', version: 1, flows: list.map(toJSON) }, null, 2), `芝芝自動化 ${list.length} 條 ${today()}.flow.json`, 'application/json'); toast(`已匯出 ${list.length} 條，不含金鑰與執行紀錄`, { tone: 'ok' }); };
function Batch({ list, clear, all, pane }) {
  const n = list.length, off = !n;
  const acts = [{ icon: 'play', label: '啟用', run: () => turnAll(list, true, pane) }, { icon: 'pause', label: '暫停', run: () => turnAll(list, false, pane) }, { icon: 'tag', label: '標籤', run: () => tagAll(list) }, { icon: 'copy', label: '複製', run: () => { store.tx(`複製 ${n} 條自動化`, () => list.map(copyFlow)); toast(`複製了 ${n} 條，都先停用著`, { undo: true }); clear(); } }, { icon: 'download', label: '匯出', run: () => exportAll(list) }, { icon: 'trash-2', label: '刪除', bad: true, run: async () => { if (await dropFlows(list)) clear(); } }];
  return html`<div class="fs-batch" role="toolbar" aria-label="處理選取的流程"><${IconBtn} n="x" label="結束選取" onClick=${clear} /><b>${n ? `已選 ${n} 條` : '選幾條'}</b><button type="button" class="fs-all" onClick=${all}>全選</button><span class="sp" />
    ${acts.map((a) => html`<button type="button" key=${a.label} class=${cx('fs-act', a.bad && 't-bad')} disabled=${off} onClick=${a.run}><${Icon} n=${a.icon} /><span>${a.label}</span></button>`)}</div>`;
}

// ---------- 整頁 ----------
export default function ListPage({ route }) {
  const pane = usePane(), all = flows(), marks = useMarks(), [q, setQ] = useState(''), [show, setShow] = useState('all'), [tag, setTag] = useState(''), [picked, setPicked] = useState(null), last = useRef(null), box = useRef();
  const sort = settings.get('flow.list.sort', { id: 'next', up: false }), setSort = (v) => settings.set('flow.list.sort', v);
  const tags = useMemo(() => { const c = new Map(); for (const f of all) for (const t of f.tags || []) c.set(t, (c.get(t) || 0) + 1); return [...c].sort((a, b) => b[1] - a[1]); }, [all]);
  const word = q.trim().toLowerCase(), fits = (f) => !word || has([f.title, f.desc, triggerText(f), ...(f.tags || []), ...f.nodes.map((n) => n.name)].join('\n'), word);
  const rows = all.filter((f) => (show === 'on' ? f.enabled : show === 'off' ? !f.enabled : true) && (!tag || f.tags?.includes(tag)) && fits(f)).sort(sorter(sort.id, marks)); if (sort.up) rows.reverse();
  const on = new Set(picked || []), chosen = rows.filter((f) => on.has(f.id)), clear = () => setPicked(null);
  // 按住 Shift 選一段
  const pick = (id, range) => setPicked((cur) => { const s = new Set(cur || []); if (range && last.current) { const a = rows.findIndex((f) => f.id === last.current), b = rows.findIndex((f) => f.id === id); if (a >= 0) for (const f of rows.slice(Math.min(a, b), Math.max(a, b) + 1)) s.add(f.id); } else if (s.has(id)) s.delete(id); else s.add(id); last.current = id; return s.size ? [...s] : null; });
  usePlace({ title: '我的工作流', ids: chosen.length ? chosen.map((f) => f.id) : rows.slice(0, 8).map((f) => f.id) });
  useFileDrop(box, ({ files, text }) => { if (files.length) importFiles(files, pane); else { const code = /[?&]f=([\w-]+)/.exec(text)?.[1]; if (code) importLink(code, pane); } });
  useHotkey('esc', () => picked && clear()); useHotkey('mod+a', (e) => { e.preventDefault(); setPicked(rows.map((f) => f.id)); });
  // 別人給的連結：打開就先看內容；看完把網址收乾淨，重新整理才不會再問一次
  useEffect(() => { const { f, import: ask } = route.query; if (!f && !ask) return; go('#/flow/list', { replace: true, pane: pane.id }); if (f) importLink(f, pane); else openImport(document.querySelector('.fs-list .cz-ph-a')); }, [route.query.f, route.query.import]);
  const openImport = (el) => menu(el, [{ label: '選流程檔…', icon: 'file-plus', hint: '.flow.json', run: () => chooseFiles(pane) }, { label: '貼上內容或分享連結', icon: 'clipboard', run: () => importPaste(pane) }], { title: '匯入' });
  const more = (e) => [small && { label: '匯入…', icon: 'import', run: () => openImport(document.querySelector('.fs-list .cz-ph-a')) }, { label: '選取', icon: 'square-check', run: () => setPicked([]) }, { label: '匯出全部', icon: 'download', disabled: !all.length, run: () => exportAll(all) }, '-', ...Object.entries(SORTS).map(([id, label]) => ({ label: '依' + label, checked: sort.id === id, run: () => setSort({ id, up: false }) }))];
  const small = phone.value || pane.id !== 'main', actions = small ? html`<${IconBtn} n="plus" kind="primary" label="建立自動化" onClick=${() => pane.go('#/flow/new')} />` : html`<${Btn} size="s" icon="import" onClick=${(e) => openImport(e.currentTarget)}>匯入</${Btn}>`;
  const none = !all.length ? html`<${Empty} icon="workflow" title="還沒有工作流" text="說一句想自動完成的事，或拿一個現成的模板來改。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => pane.go('#/flow/new')}>建立自動化</${Btn}><${Btn} onClick=${() => pane.go('#/flow/market')}>看模板</${Btn}>`} />` : html`<${Empty} small icon="search" title="沒有符合的工作流" text=${word ? `找不到「${q.trim()}」。名稱、標籤、步驟和觸發方式都會找。` : '換一個篩選看看。'} action=${html`<${Btn} size="s" onClick=${() => { setQ(''); setTag(''); setShow('all'); }}>清除篩選</${Btn}>`} />`;
  return html`<${Page} class=${cx('fs-list', picked && 'is-picking')} title=${html`<${Title}>我的工作流</${Title}>`} actions=${actions} more=${more} scrollRef=${box} foot=${picked && html`<${Batch} list=${chosen} clear=${clear} all=${() => setPicked(rows.map((f) => f.id))} pane=${pane} />`}>
    ${all.length > 0 && html`<div class="fs-bar"><${Search} placeholder="找名稱、標籤、步驟" value=${q} onInput=${setQ} /><${Seg} size="s" label="狀態" value=${show} onChange=${setShow} options=${[{ v: 'all', label: '全部', count: all.length }, { v: 'on', label: '已啟用', count: all.filter((f) => f.enabled).length }, { v: 'off', label: '已暫停', count: all.filter((f) => !f.enabled).length }]} /></div>
      ${tags.length > 1 && html`<div class="fs-tags" role="group" aria-label="標籤">${tags.slice(0, 20).map(([t, n]) => html`<${Chip} key=${t} on=${tag === t} onClick=${() => setTag(tag === t ? '' : t)}>${t} <small>${n}</small></${Chip}>`)}</div>`}`}
    ${rows.length ? html`<div class="fs-table" role="table" aria-label="我的工作流" aria-rowcount=${rows.length}><div role="row" class="fs-li is-head"><${Check} size="s" on=${chosen.length === rows.length} half=${chosen.length > 0 && chosen.length < rows.length} label="全選" class="fs-li-ck" onChange=${() => setPicked(chosen.length === rows.length ? null : rows.map((f) => f.id))} /><${Head} id="title" sort=${sort} set=${setSort}>名稱</${Head}><span role="columnheader" class="fs-li-t">觸發</span><${Head} id="next" sort=${sort} set=${setSort}>下次</${Head}><${Head} id="rate" sort=${sort} set=${setSort}>最近的結果</${Head}><span role="columnheader" class="fs-li-e">啟用</span></div>
      ${rows.map((f) => html`<${Item} key=${f.id} f=${f} m=${marks.get(f.id)} on=${on.has(f.id)} picking=${!!picked} pick=${pick} pane=${pane} />`)}</div>` : none}
  </${Page}>`;
}
