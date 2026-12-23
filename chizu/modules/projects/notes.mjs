// 筆記與檔案：連到這個專案的筆記，和專案、任務裡的附件放在一起看。
import { html, useRef } from '../../core/lib.mjs';
import { Btn, IconBtn, Section, ObjRow, List, menu, pickObject, useFileDrop, toast } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { notesOf } from './data.mjs';
import { Files, addFiles } from './detail.mjs';

export function newNote(p) { const n = store.tx('寫專案筆記', () => { const x = store.create('note', { title: '', blocks: [] }); store.link(x.id, p.id, '屬於'); return x; }); go('#/notes/' + n.id); }
export function Notes({ p, list }) {
  const box = useRef(), notes = notesOf(p.id), files = [...(p.attachments || []).map((f) => ({ ...f, owner: p.id })), ...list.flatMap((t) => (t.attachments || []).map((f) => ({ ...f, owner: t.id, from: titleOf(t) })))];
  useFileDrop(box, ({ files: f }) => f?.length && addFiles(p.id, f));
  const link = async (e) => { const id = await pickObject(e.currentTarget, { kinds: ['note'], title: '放進哪一篇' }), to = typeof id === 'string' ? id : id?.id; if (!to) return; store.link(to, p.id, '屬於'); toast('放進專案了', { undo: true }); };
  return html`<div class="pj-nf" ref=${box}><${Section} title="筆記" note=${notes.length || ''} action=${html`<${Btn} size="s" kind="plain" icon="link" onClick=${link}>放進已有的</${Btn}><${Btn} size="s" icon="plus" onClick=${() => newNote(p)}>寫一篇</${Btn}>`}>${notes.length ? html`<${List}>${notes.map((n) => html`<${ObjRow} key=${n.id} id=${n.id} showKind=${false} sub=${[n.excerpt, fmtAgo(n.updatedAt)].filter(Boolean).join('・')} end=${html`<${IconBtn} n="dots-three" size="s" label=${`「${titleOf(n)}」的選項`} onClick=${(e) => menu(e.currentTarget, [{ label: '從專案拿掉', icon: 'x', run: () => { store.tx('從專案拿掉', () => { store.unlink(n.id, p.id); if (n.projectId === p.id) store.update(n.id, { projectId: null }); }); toast('從專案拿掉了，筆記還在', { undo: true }); } }])} />`} />`)}</${List}>` : html`<p class="pj-quiet">會議記錄、想法、參考資料，都可以放在這裡。</p>`}</${Section}>
    <${Section} title="檔案" note=${files.length || ''} action=${html`<${Btn} size="s" icon="plus" onClick=${() => addFiles(p.id)}>加檔案</${Btn}>`}>${files.length ? html`<${Files} id=${p.id} list=${files} bare />` : html`<p class="pj-quiet">把檔案拖進來，或按「加檔案」。任務裡的附件也會出現在這裡。</p>`}</${Section}></div>`;
}
