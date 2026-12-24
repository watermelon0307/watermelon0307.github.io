// #/database　首頁　#/database/<id>?v=<視圖>　一個資料庫　#/database/<id>/<recordId>　一筆資料的完整頁
import { html, useState, useEffect } from '../../core/lib.mjs';
import { Page, Icon, IconBtn, Btn, EditText, Empty, prompt, toast, pickIcon, download, sheet, alertBox, confirm, List, Row } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { go, usePane } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, fmtAgo } from '../../core/time.mjs';
import { ViewHost, FieldForm, recordMenu, collectionSource, defaultView } from '../../views/index.mjs';
import { valuesFromFilter } from '../../views/parts.mjs';
import { importInto } from '../../views/io.mjs';
import Home, { removeDatabase } from './home.mjs';
import { dumpDatabase, savePoint, pointsOf, backToPoint, copyDatabase } from './build.mjs';

export default function Database({ path = [], query = {} }) { const [id, rec] = path; return !id ? html`<${Home} />` : rec ? html`<${RecordPage} key=${rec} id=${id} rec=${rec} />` : html`<${DbPage} key=${id} id=${id} v=${query.v} />`; }

function Missing({ id }) { const c = store.get(id), dead = c?.deletedAt; return html`<${Page} title="資料庫" back=${() => go('#/database')}><${Empty} icon="database" title=${dead ? `「${titleOf(c)}」在垃圾桶裡` : '找不到這個資料庫'} text=${dead ? '' : '可能已經刪掉了，或是連結不完整。'} action=${dead ? html`<${Btn} onClick=${() => { const at = c.deletedAt; store.restore([id, ...store.all('record', { trash: true }).filter((r) => r.collectionId === id && Math.abs(Date.parse(r.deletedAt) - Date.parse(at)) < 5000).map((r) => r.id)]); }}>救回來</${Btn}>` : html`<${Btn} onClick=${() => go('#/database')}>看所有資料庫</${Btn}>`} /></${Page}>`; }

const lastView = (id) => settings.get('db.views', {})[id];                           // 用 get：按了別的視圖，這一頁才會跟著換
function DbPage({ id, v }) {
  const source = collectionSource(id), narrow = usePane().size === 'narrow'; if (!source) return html`<${Missing} id=${id} />`;
  const c = source.collection, views = source.views.length ? source.views : [defaultView(source, 'table', { id: 'v_first', name: '全部' })], active = views.some((x) => x.id === v) ? v : lastView(id) || views[0].id, view = views.find((x) => x.id === active) || views[0];
  const pick = (vid) => { settings.set('db.views', { ...settings.peek('db.views', {}), [id]: vid }); if (v) go(`#/database/${id}`, { replace: true }); }, add = () => { try { source.open(source.create(valuesFromFilter(source, view.filter))); } catch (e) { toast(e.message, { tone: 'warn' }); } };
  const title = html`<h1 class="db-t"><button type="button" aria-label="換圖示" onClick=${async (e) => { const icon = await pickIcon(e.currentTarget, c.icon); if (icon) store.update(id, { icon }, { label: '換圖示' }); }}><${Icon} n=${c.icon || 'database'} /></button><${EditText} class="db-tn" value=${c.title} placeholder="未命名" onSave=${(t) => store.update(id, { title: t || '未命名' }, { label: '改名' })} /></h1>`;
  return html`<${Page} title=${title} class="db-page" wide flush back=${() => go('#/database')} actions=${view.type === 'form' ? null : narrow ? html`<${IconBtn} n="plus" label="新增一筆" onClick=${add} />` : html`<${Btn} kind="primary" size="s" icon="plus" onClick=${add}>新增</${Btn}>`} more=${() => dbMenu(source)}>
    <${ViewHost} source=${source} views=${views} activeId=${view.id} onActive=${pick} onViews=${(list, o) => source.setViews(list, o)} /></${Page}>`;
}
function dbMenu(source) {
  const c = source.collection, id = c.id;
  return [{ label: '說明', icon: 'text-align-left', run: async () => { const t = await prompt({ title: '這個資料庫在記什麼', value: c.desc || '', multiline: true }); if (t !== null) store.update(id, { desc: t.trim() }, { label: '修改說明' }); } }, { label: '匯入資料', icon: 'import', run: () => importInto(source) }, { label: '還原點', icon: 'history', run: () => openPoints(id) }, { label: '備份成檔案', icon: 'download', run: () => { const d = dumpDatabase(id); download(JSON.stringify(d), `${titleOf(c)} 備份 ${today()}.json`, 'application/json'); toast(`已備份 ${d.records.length} 筆；圖片和附件留在這台裝置`); } }, { label: '複製', icon: 'copy-simple', sub: [{ label: '整個複製', run: () => go('#/database/' + copyDatabase(id, true).id) }, { label: '只複製欄位和視圖', run: () => go('#/database/' + copyDatabase(id, false).id) }] }, { label: c.pinned ? '取消釘選' : '釘在首頁最前面', icon: 'push-pin', run: () => store.update(id, { pinned: !c.pinned }, { label: '釘選' }) }, '-', { label: '刪除資料庫', icon: 'trash', danger: true, run: () => removeDatabase(c, () => go('#/database')) }];
}
// ---------- 還原點 ----------
function openPoints(id) { return sheet(({ close }) => html`<${Points} id=${id} close=${close} />`, { title: '還原點', sub: '存下現在的樣子，改壞了可以回來', size: 'm', center: true }); }
function Points({ id, close }) {
  const [list, set] = useAsyncList(() => pointsOf(id)), save = async () => { const label = await prompt({ title: '這個還原點叫什麼', placeholder: '例如 大改之前', ok: '存下來' }); if (label === null) return; try { const n = await savePoint(id, label.trim()); toast(`已存下 ${n} 筆`); set(); } catch { alertBox('存不下來', '這台裝置的空間可能滿了，先清掉一些不要的檔案。'); } }, back = async (p) => { if (!(await confirm({ title: '回到這個樣子？', text: `欄位、視圖和 ${p.data.records.length} 筆資料都會換回去。之後可以按復原。`, ok: '回到這裡' }))) return; backToPoint(id, p); close(); toast('已經換回去了', { undo: true }); };
  return html`<div class="db-pts">${list?.length ? html`<${List}>${list.map((p) => html`<${Row} key=${p.key} icon="history" title=${p.label || '還原點'} sub=${`${fmtAgo(p.at)}，${p.data.records.length} 筆`} end=${html`<${Btn} size="s" onClick=${() => back(p)}>回到這裡</${Btn}>`} />`)}</${List}>` : list && html`<p class="vw-hint">還沒有還原點。</p>`}<${Btn} block icon="plus" onClick=${save}>存下現在的樣子</${Btn}></div>`;
}
function useAsyncList(load) { const [v, set] = useState(null), again = () => load().then(set).catch(() => set([])); useEffect(() => { again(); }, []); return [v, again]; }

// ---------- 一筆資料 ----------
function RecordPage({ id, rec }) {
  const source = collectionSource(id), item = source?.item(rec), pane = usePane(); if (!source) return html`<${Missing} id=${id} />`; const list = source.items, i = list.findIndex((o) => o.id === rec), step = (d) => go(`#/database/${id}/${list[i + d].id}`, { replace: true });
  if (!item) return html`<${Page} title=${source.name} back=${() => go('#/database/' + id)}><${Empty} icon="trash" title="這一筆不在了" text="可能已經刪掉，或搬到別的資料庫。" action=${store.get(rec)?.deletedAt ? html`<${Btn} onClick=${() => store.restore(rec)}>救回來</${Btn}>` : html`<${Btn} onClick=${() => go('#/database/' + id)}>回到「${source.name}」</${Btn}>`} /></${Page}>`;
  return html`<${Page} class="db-rec" title=${html`<a class="db-crumb" href=${'#/database/' + id}><${Icon} n=${source.icon} />${source.name}</a>`} back=${() => (history.length > 1 ? pane.back() : go('#/database/' + id))} actions=${html`<${IconBtn} n="caret-up" label="上一筆" disabled=${i <= 0} onClick=${() => step(-1)} /><${IconBtn} n="caret-down" label="下一筆" disabled=${i >= list.length - 1} onClick=${() => step(1)} />`} more=${() => recordMenu(source, item, { after: () => go('#/database/' + id) })}><${FieldForm} source=${source} item=${item} full /></${Page}>`;
}
