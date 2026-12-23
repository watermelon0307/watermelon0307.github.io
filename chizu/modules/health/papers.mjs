// 看診時常被問到的：過敏、病史、疫苗、檢查報告（可以附檔）。
import { html, useState } from '../../core/lib.mjs';
import { fmtDate, today } from '../../core/time.mjs';
import { Area, Btn, Card, DateField, Field, IconBtn, Input, List, Row, Section, sheet, toast } from '../../core/ui.mjs';
import { drop, PAPERS, savePaper, listOf } from './data.mjs';
import { attempt, Files, Frame, say } from './parts.mjs';

export default function Papers() {
  return html`<${Frame} title="過敏、病史與報告" class="hl-n2">${Object.entries(PAPERS).map(([type, m]) => { const l = [...listOf(type)].sort((a, b) => ((a.date || '') < (b.date || '') ? 1 : -1)); return html`<${Section} key=${type} title=${m.name} action=${html`<${IconBtn} n="plus" label=${`加${m.name}`} onClick=${() => openPaper(type)} />`}><${Card} class="hl-books">${l.length ? html`<${List}>${l.map((o) => html`<${Row} key=${o.id} icon=${m.icon} title=${o.name} sub=${[o.note, o.files?.length && `${o.files.length} 個檔案`].filter(Boolean).join('　') || undefined} meta=${o.date ? fmtDate(o.date, { week: false }) : ''} onClick=${() => openPaper(type, o)} />`)}</${List}>` : html`<button type="button" class="hl-none" onClick=${() => openPaper(type)}>${m.hint}</button>`}</${Card}></${Section}>`; })}</${Frame}>`;
}
function openPaper(type, rec) { return sheet(({ close }) => html`<${PaperForm} type=${type} rec=${rec} close=${close} />`, { title: (rec ? '改' : '加') + PAPERS[type].name, size: 's' }); }
function PaperForm({ type, rec, close }) {
  const m = PAPERS[type], [f, set] = useState({ name: rec?.name || '', note: rec?.note || '', date: rec ? rec.date : m.dated ? today() : null, files: rec?.files || [] }), put = (p) => set((o) => ({ ...o, ...p })), save = () => { try { savePaper(type, rec?.id, f); close(true); toast(rec ? '改好了' : '加好了', { undo: true, icon: m.icon }); } catch (e) { say(e); } };
  return html`<div class="cz-form"><${Field} label="名稱"><${Input} value=${f.name} auto=${!rec} placeholder=${m.hint} onInput=${(v) => put({ name: v })} onEnter=${save} /></${Field}><${Field} label=${m.dated ? '日期' : '從什麼時候'}><${DateField} value=${f.date} placeholder="不記得" onChange=${(v) => put({ date: v })} /></${Field}><${Field} label="備註"><${Area} rows=${2} value=${f.note} placeholder=${type === 'allergy' ? '會有什麼反應' : ''} onInput=${(v) => put({ note: v })} /></${Field}>${m.dated && html`<${Field} label="照片或檔案"><${Files} files=${f.files} onChange=${(files) => put({ files })} /></${Field}>`}<div class="hl-foot">${rec && html`<${Btn} kind="danger" icon="trash-2" onClick=${() => { close(true); attempt(() => drop(rec.id, '刪掉' + m.name), '刪掉了'); }}>刪掉</${Btn}>`}<${Btn} kind="primary" block onClick=${save}>儲存</${Btn}></div></div>`;
}
