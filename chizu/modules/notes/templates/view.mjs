// #/notes/templates：模板工坊。?id= 看一份，?edit= 改自己的一份
import { html, useState } from '../../../core/lib.mjs';
import { usePane } from '../../../core/router.mjs';
import { Page, IconBtn, Btn, Area, Note, pickFiles, toast, sheet } from '../../../core/ui.mjs';
import { aiReady } from '../../../ai/providers.mjs';
import { createNote } from '../data.mjs';
import { Browse } from './browse.mjs';
import { readFile, addTemplate, toFile, myTemplates } from './own.mjs';
import { download } from '../../../core/ui.mjs';
import { Edit } from './edit.mjs';

function Make({ close }) {
  const [text, set] = useState(''), [busy, setBusy] = useState(false), [bad, setBad] = useState(''), ready = aiReady('write');
  const run = async () => { setBusy(true); setBad(''); try { close(await (await import('./make.mjs')).generateTemplate(text)); } catch (e) { setBad(e.message); setBusy(false); } };
  return html`<div class="nttp-save"><${Area} value=${text} onInput=${set} rows=${3} auto placeholder="例如：帶狗看醫生的紀錄，要有症狀、藥和下次回診" aria-label="想要什麼樣的模板" />
    ${!ready && html`<${Note} tone="info">還沒有接上模型，會先幫你找內建最接近的一份。</${Note}>`}${bad && html`<${Note} tone="bad">${bad}</${Note}>`}
    <${Btn} kind="primary" block busy=${busy} disabled=${!text.trim()} onClick=${run}>${ready ? '生一份' : '找最接近的'}</${Btn}></div>`;
}
export default function Templates({ query = {} }) {
  const pane = usePane(), base = '#/notes/templates', at = (q) => pane.go(base + (q || ''));
  if (query.edit) return html`<${Edit} key=${query.edit} id=${query.edit} done=${() => at('?id=' + query.edit)} />`;
  const use = async (f) => { const n = await createNote({ ...f, folderId: query.folder || null }, { label: '用模板建立筆記' }); pane.go('#/notes/' + n.id); };
  const blank = () => { const t = addTemplate({ title: '新模板', name: '{{date|short}} ', blocks: [{ type: 'heading', level: 2, content: '' }, { type: 'paragraph', content: '' }].map((b, i) => ({ ...b, id: 'b_new' + i + Math.random().toString(36).slice(2, 8), indent: 0 })) }); at('?edit=' + t.id); };
  const open = async () => { const fs = await pickFiles({ accept: '.json,application/json', multiple: true }); let n = 0, last; for (const f of fs) { try { const made = await readFile(f); n += made.length; last = made[0]; } catch (e) { toast(e.message, { tone: 'bad' }); } } if (n) { toast(n > 1 ? `放進 ${n} 份模板` : `「${last.title}」放進我的模板了`, { undo: true }); at('?id=' + last.id); } };
  const make = async () => { const r = await sheet(({ close }) => html`<${Make} close=${close} />`, { title: '用一句話生一份', size: 's', icon: 'sparkles' }).done; if (r) { toast(r.message); at('?id=' + r.id); } };
  const more = [{ label: '從空白做一份', icon: 'plus', run: blank }, { label: '打開模板檔', icon: 'folder-open', run: open }, myTemplates().length > 0 && { label: '我的模板全部存成檔案', icon: 'download', run: async () => { const f = await toFile(myTemplates()); download(f.text, f.name, 'application/json'); } }].filter(Boolean);
  return html`<${Page} back=${query.id ? () => at() : () => pane.go('#/notes')} title="模板" wide actions=${html`<${IconBtn} n="sparkles" label="用一句話生一份" class="t-ai" onClick=${make} />`} more=${more} headless=${!!query.id}>
    <${Browse} openId=${query.id} onOpen=${(id) => (id ? at('?id=' + id) : at())} onUse=${use} onEdit=${(id) => at('?edit=' + id)} onNew=${blank} /></${Page}>`;
}
