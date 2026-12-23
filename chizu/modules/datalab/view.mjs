// 資料實驗室的兩個畫面：#/datalab 丟檔案進來，#/datalab/<id> 看懂、整理、問問題。
import { html, useRef, useState } from '../../core/lib.mjs';
import { Page, Btn, IconBtn, Icon, Seg, Empty, EditText, Skeleton, menu, toast, prompt, usePress, useFileDrop, useMore, Spinner, cx } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, canShareWithAI } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { usePlace } from '../../ai/context.mjs';
import { useLab } from './client.mjs';
import { startWith, openFile, openPaste, openOwn, sampleFile, swapFile } from './start.mjs';
import { Overview } from './columns.mjs';
import { RowsView } from './rows.mjs';
import { Panel } from './panel.mjs';
import { Answers } from './answers.mjs';
import { saveItems } from './save.mjs';
import { num, gist } from './parts.mjs';

export default function DataLab({ path = [], query = {} }) { const [id] = path; return id ? html`<${One} key=${id} id=${id} start=${query.tab} />` : html`<${Home} />`; }

// ---------- 清單 ----------
const others = (el) => [{ label: '貼上表格', icon: 'clipboard-paste', run: openPaste }, { label: '用試算表或資料庫', icon: 'table', run: () => openOwn(el) }];
function Home() {
  const box = useRef(), list = store.all('dataset').sort((a, b) => !!b.pinned - !!a.pinned || b.updatedAt.localeCompare(a.updatedAt)), [n, end] = useMore(list.length, 40);
  useFileDrop(box, (d) => { const f = d.files?.[0]; if (f) startWith(f); });
  if (!list.length) return html`<${Page} title="資料實驗室" class="dl"><div class="dl-drop" ref=${box}><${Chizu} state="search" size=${104} label="" /><h2>把檔案丟進來</h2><p><span>CSV、Excel、JSON 都可以。</span><span>原本的檔案不會被改到。</span></p><${Btn} kind="primary" size="l" icon="file-up" onClick=${openFile}>選檔案</${Btn}>
    <div class="dl-ways"><button type="button" onClick=${openPaste}>貼上表格</button><button type="button" onClick=${(e) => openOwn(e.currentTarget)}>用試算表或資料庫</button><button type="button" onClick=${async () => startWith(await sampleFile(), { title: '半年的花費（範例）' })}>用範例試試</button></div></div></${Page}>`;
  return html`<${Page} title="資料實驗室" class="dl" actions=${html`<${Btn} kind="primary" icon="file-up" onClick=${openFile}>選檔案</${Btn}>`} more=${() => others(null)}><div class="dl-list" ref=${box}>${list.slice(0, n).map((o) => html`<${Item} key=${o.id} o=${o} />`)}</div>${end}</${Page}>`;
}
function Item({ o }) {
  const items = () => [{ label: o.pinned ? '取消釘選' : '釘在前面', icon: 'pin', run: () => store.update(o.id, { pinned: !o.pinned }, { label: '釘選' }) }, { label: '改名字', icon: 'pencil', run: async () => { const t = await prompt({ title: '改名字', value: o.title }); if (t !== null) store.update(o.id, { title: t.trim() }, { label: '改名字' }); } }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: () => { store.remove(o.id, { label: '刪除資料分析' }); toast('刪掉了', { undo: true }); } }], press = usePress({ onMenu: (e) => menu(e, items()), onLong: (e) => menu(e, items()) }), steps = (o.steps || []).length;
  return html`<div class="dl-item"><a href=${'#/datalab/' + o.id} ...${press}><${Icon} n="file-spreadsheet" size=${20} /><span><b>${titleOf(o)}</b><small>${o.shape ? `${num(o.shape.rows)} 列・${o.shape.cols} 欄` : ''}${steps ? `・整理 ${steps} 步` : ''}</small></span><time>${fmtAgo(o.updatedAt)}</time></a><${IconBtn} n="ellipsis" size="s" label=${`「${titleOf(o)}」的更多動作`} onClick=${(e) => menu(e.currentTarget, items())} /></div>`;
}

// ---------- 一份資料 ----------
const TABS = [['look', '看懂'], ['rows', '表格'], ['ask', '問與圖']];
function One({ id, start }) {
  const o = store.get(id), pane = usePane(), lab = useLab(o && !o.deletedAt ? id : null), box = useRef(), narrow = pane.size !== 'wide', [tab, setTab] = useState(start || 'look'), at = !narrow && tab === 'clean' ? 'look' : tab, back = () => pane.go('#/datalab'); useFileDrop(box, (d) => { const f = d.files?.[0]; if (f) startWith(f); });
  const out = lab?.out.value, bad = lab?.trouble.value; usePlace(o && out && canShareWithAI(o) ? { title: titleOf(o), ids: [id], text: `資料「${titleOf(o)}」，${num(out.n)} 列。欄位：${out.profile.cols.map((c) => `${c.name}（${gist(c)}）`).join('；')}` } : null);
  if (!o || o.deletedAt) return html`<${Page} title="資料實驗室" back=${back} class="dl"><${Empty} icon="unlink" title="找不到這份資料" text="可能刪掉了，或還沒同步到這台裝置。" action=${html`<${Btn} onClick=${back}>回清單</${Btn}>`} /></${Page}>`;
  if (bad && !out) return html`<${Page} title=${titleOf(o)} back=${back} class="dl"><${Empty} icon=${bad.lost ? 'file-x-2' : 'triangle-alert'} title=${bad.lost ? '檔案不在這台裝置' : '這個檔案沒有讀成功'} text=${`${bad.text}${bad.lost ? '重新選一次檔案，整理步驟和答案都還在。' : ''}`} action=${html`<${Btn} kind="primary" icon="file-up" onClick=${() => swapFile(lab, bad.part)}>重新選檔案</${Btn}>`} /></${Page}>`;
  const count = out?.profile.tips.length || 0, options = [...TABS, ...(narrow ? [['clean', '整理']] : [])].map(([v, label]) => ({ v, label, ...(v === 'clean' && count ? { count } : {}) })), model = settings.get('datalab.model', null);
  const more = () => [{ label: '換成新的檔案', icon: 'file-up', hint: '步驟照用', run: () => swapFile(lab) }, { label: '問問題時可以用模型', icon: 'sparkles', checked: !!model, run: () => settings.set('datalab.model', !model) }, '-', { label: '刪除這份分析', icon: 'trash-2', danger: true, run: () => { store.remove(id, { label: '刪除資料分析' }); toast('刪掉了', { undo: true }); back(); } }];
  return html`<${Page} wide class=${cx('dl dl-one', 'is-' + at)} back=${back} title=${html`<${EditText} class="dl-title" value=${o.title} placeholder="這份資料叫什麼" onSave=${(t) => store.update(id, { title: t.trim() }, { label: '改名字' })} />`} actions=${html`${lab?.busy.value && out && html`<${Spinner} label="重新算" />`}<${Btn} icon=${pane.size === 'narrow' ? undefined : 'save'} disabled=${!out} onClick=${(e) => menu(e.currentTarget, saveItems(lab), { title: '存成' })}>存成</${Btn}>`} more=${more}
    tabs=${html`<${Seg} value=${at} options=${options} onChange=${setTab} label="看哪裡" block=${narrow} />`}>
    <div class="dl-two" ref=${box}><div class="dl-main">${!out ? html`<${Skeleton} lines=${7} />` : at === 'rows' ? html`<${RowsView} lab=${lab} />` : at === 'ask' ? html`<${Answers} lab=${lab} />` : at === 'clean' ? html`<${Panel} lab=${lab} />` : html`<${Overview} lab=${lab} />`}</div>${!narrow && html`<aside class="dl-side" aria-label="整理">${lab && html`<${Panel} lab=${lab} />`}</aside>`}</div></${Page}>`;
}
