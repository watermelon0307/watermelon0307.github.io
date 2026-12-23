// 對方不讓網頁連的時候，把匯出檔搬進來：flomo、Notion（Markdown 壓縮檔）、行事曆 .ics。
// 先讀完給人看有多少、是什麼，按了才存；存錯了一步就能復原。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { Btn, Note, List, Row, pickFiles, sheet, toast } from '../../core/ui.mjs';
import { fail } from '../errors.mjs';

const dayOf = (d) => (d ? `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}` : '');
const between = (dates) => { const l = dates.filter(Boolean).sort((a, b) => a - b); return l.length ? (dayOf(l[0]) === dayOf(l.at(-1)) ? dayOf(l[0]) : `${dayOf(l[0])} 到 ${dayOf(l.at(-1))}`) : ''; };
const folderFor = (title) => store.where('folder', (f) => f.title === title && !f.parentId)[0]?.id || store.create('folder', { title }).id;
const attachments = async (list) => { for (const a of list) await blobs.put(new Blob([a.bytes], { type: a.mime }), { id: a.id, name: a.name }); };

async function flomo(file) {
  const { readFlomo, toNotes } = await import('../flomo-import.mjs'), got = await readFlomo(file), { newBlock } = await import('../../fmt/blocks.mjs');
  return {
    what: `${got.memos.length} 則記錄`, note: between(got.memos.map((m) => m.at)), rows: got.memos.slice(0, 5).map((m) => ({ icon: 'sticky-note', title: m.text.split('\n')[0].slice(0, 60) || '圖片', sub: dayOf(m.at) })), where: '會放進筆記的「flomo」資料夾，時間和標籤照舊。',
    async save() {
      const notes = await toNotes(got, (blob, o) => blobs.put(blob, o));
      return store.tx(`匯入 ${notes.length} 則 flomo`, () => { const folderId = folderFor('flomo'); return notes.map((n) => { const at = n.at?.toISOString(); return store.create('note', { title: n.title, tags: n.tags, folderId, source: 'flomo', blocks: [...n.blocks, ...n.files.map((f) => newBlock(f.type, f.type === 'audio' ? { blobId: f.blobId, title: f.name } : { blobId: f.blobId }))], ...(at ? { createdAt: at, updatedAt: at } : {}) }).id; }); });
    }
  };
}
// Notion 匯出的檔名後面有一串編號：「讀書計畫 1a2b…32碼.md」，拿掉才讀得懂，連結也要一起改
const ID = /[ _]+[0-9a-f]{32}(?=(?:_all)?(?:\.[A-Za-z0-9]+)?(?:$|\/|\)|"|#))/g, HEX = /(?:%20|[ _])+[0-9a-f]{32}(?=(?:_all)?(?:\.[A-Za-z0-9]+|\/|\)|$))/g;
async function notion(file) {
  const [{ unzip, toText }, { vaultToObjects }] = await Promise.all([import('../../fmt/zip.mjs'), import('../../fmt/obsidian.mjs')]), files = {};
  const open = (bytes) => { for (const [name, data] of Object.entries(unzip(bytes))) { if (/\.zip$/i.test(name)) open(data); else files[name.replace(ID, '')] = /\.md$/i.test(name) ? toText(data).replace(HEX, '') : data; } };   // 大的工作區會是 zip 裡面還有 zip
  open(new Uint8Array(await file.arrayBuffer()));
  if (!Object.keys(files).some((n) => /\.md$/i.test(n))) throw fail('format', '這個壓縮檔裡沒有 Markdown', { steps: ['在 Notion 匯出時，格式選「Markdown 和 CSV」', '選成 PDF 或 HTML 的話，重新匯出一次'] });
  const got = vaultToObjects(files), tables = got.attachments.filter((a) => /\.csv$/i.test(a.name)).length;
  return {
    what: `${got.notes.length} 頁`, note: [got.attachments.length - tables && `${got.attachments.length - tables} 個附件`, tables && `${tables} 個資料庫表格`].filter(Boolean).join('、'), rows: got.notes.slice(0, 5).map((n) => ({ icon: 'file-text', title: n.title, sub: n.excerpt || '' })), where: '會放進筆記的「Notion」資料夾，原本的層級照舊。資料庫會變成 CSV 附件。',
    async save() {
      await attachments(got.attachments);
      return store.tx(`匯入 ${got.notes.length} 頁 Notion`, () => { const top = folderFor('Notion'); got.folders.forEach((f) => { const { vault, ...o } = f; store.create('folder', { ...o, parentId: f.parentId || top }); }); return got.notes.map((n) => { const { vault, ...o } = n; return store.create('note', { ...o, folderId: n.folderId || top, source: 'notion' }).id; }); });
    }
  };
}
async function ics(file) {
  const { parseICS } = await import('../../cal/ics.mjs'), got = parseICS(await file.text()), have = new Set(store.all('event').map((e) => e.uid).filter(Boolean)), fresh = got.events.filter((e) => !have.has(e.uid));
  if (!got.events.length && !got.tasks.length) throw fail('format', '這個檔案裡沒有日程', { steps: ['確認選的是行事曆匯出的 .ics 檔'], detail: got.warnings[0]?.message || '' });
  return {
    what: `${fresh.length} 個日程`, note: [between(fresh.map((e) => (e.startAt ? new Date(e.startAt) : null))), got.events.length > fresh.length && `${got.events.length - fresh.length} 個已經有了，會略過`, got.tasks.length && `${got.tasks.length} 個待辦`].filter(Boolean).join('・'), rows: fresh.slice(0, 5).map((e) => ({ icon: 'calendar-blank', title: e.title || '未命名的日程', sub: e.startAt ? new Date(e.startAt).toLocaleString('zh-TW', { dateStyle: 'medium', ...(e.allDay ? {} : { timeStyle: 'short' }) }) : '' })), where: '會放進芝芝的日曆。',
    save: async () => store.tx(`匯入 ${fresh.length} 個日程`, () => [...fresh.map((e) => store.create('event', e).id), ...got.tasks.map((t) => store.create('task', t).id)])
  };
}
const KINDS = { flomo: { name: 'flomo', accept: '.zip,.html,.htm', read: flomo }, notion: { name: 'Notion', accept: '.zip', read: notion }, ics: { name: '行事曆', accept: '.ics,.ical,text/calendar', read: ics } };

function Preview({ got, close }) {
  const [busy, set] = useState(false), [bad, setBad] = useState('');
  const save = async () => { set(true); try { const ids = await got.save(); close(ids); toast(`已經匯入 ${ids.length} 項`, { tone: 'ok', undo: true }); } catch (e) { setBad(e.message); set(false); } };
  return html`<div class="cn-sheet"><p class="cn-big"><b>${got.what}</b>${got.note && html`<span>${got.note}</span>`}</p><${List}>${got.rows.map((r, i) => html`<${Row} key=${i} icon=${r.icon} title=${r.title} sub=${r.sub} />`)}</${List}><p class="cn-dim">${got.where}</p>${bad && html`<${Note} tone="bad">${bad}</${Note}>`}<div class="cn-acts"><${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" busy=${busy} onClick=${save}>匯入</${Btn}></div></div>`;
}
/** id：flomo｜notion｜ics。選檔 → 預覽 → 匯入；取消回 undefined */
export async function importFrom(id) {
  const k = KINDS[id], [file] = await pickFiles({ accept: k.accept }); if (!file) return undefined;
  let got; try { got = await k.read(file); } catch (e) { toast([e.message, e.steps?.[0]].filter(Boolean).join('。'), { tone: 'bad', ms: 6000 }); return undefined; }
  return sheet(({ close }) => html`<${Preview} got=${got} close=${close} />`, { title: `匯入 ${k.name}`, size: 's' }).done;
}
