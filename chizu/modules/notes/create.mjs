// 建立新筆記的完整表單。每一格都可以不填：寫了就存成一則，什麼都沒寫就直接給一張空白頁。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { usePane } from '../../core/router.mjs';
import { listen, canListen } from '../../core/speech.mjs';
import { blockId } from '../../core/id.mjs';
import { Page, Field, Options, Input, Area, Select, TagField, ColorDots, Btn, IconBtn, Icon, Tile, Img, prompt, toast, pickFiles, useFileDrop, useHotkey, isTouch, cx } from '../../core/ui.mjs';
import { TYPES, typeOf, INBOX, folders, folderOr, folderPath, makeFolder, createNote, startDraft, paragraph } from './data.mjs';
import { ext, useExt } from './ext.mjs';

const KEEP = 'notes.form';                              // 寫到一半離開，下次打開還在
const BLANK = { type: 'block_document', title: '', text: '', files: [], folderId: null, tags: [], color: null };
const NEW_FOLDER = '__new';
// 打的字看起來像 Markdown 就照 Markdown 排，不然一行一段
const looksMd = (t) => /^(?:#{1,6} |[-*+] |\d+[.)] |> |```|- \[[ x]\])/m.test(t) || /\*\*\S/.test(t);
const block = (type, content, more) => ({ id: blockId(), type, content, indent: 0, ...more });

/** 表單內容 → createNote 的欄位。各類型自己的開頭由 types/ 提供，沒有就照這裡 */
async function fieldsOf(f) {
  const text = f.text.trim(), base = { type: f.type, title: f.title, folderId: f.folderId, tags: f.tags, color: f.color, files: f.files };
  const own = await (await ext.types()).starter?.(f.type, { title: f.title, text, files: f.files });
  if (own) return { ...base, files: [], ...own, title: f.title || own.title || '' };
  if (f.type === 'list') return { ...base, blocks: (text || ' ').split('\n').map((l) => block('checkbox', l.replace(/^\s*(?:[-*+]|\d+[.)])?\s*(?:\[[ x]\])?\s*/, ''), { checked: /^\s*[-*+]\s*\[x\]/.test(l) })) };
  if (f.type === 'code') return { ...base, blocks: [block('code', text, { lang: '' }), paragraph()] };
  return { ...base, ...(f.type === 'markdown' || looksMd(text) ? { markdown: text } : { text }) };
}
const START_EMPTY = new Set(['ink', 'canvas', 'mindmap', 'sheet', 'meeting', 'lesson', 'reading', 'journal', 'creative', 'voice', 'image', 'video']);

export default function CreateNote({ query = {} }) {
  const pane = usePane(), box = useRef(), area = useRef(), templates = useExt('templates');
  const [f, setF] = useState(() => ({ ...BLANK, ...settings.peek(KEEP, null), ...(query.type && { type: typeOf(query.type).id }), ...(query.folder && { folderId: folderOr(query.folder) }), ...(query.tag && { tags: [query.tag] }), ...(query.text && { text: query.text }), ...(query.title && { title: query.title }) }));
  const [all, setAll] = useState(false), [busy, setBusy] = useState(false), [mic, setMic] = useState(null);
  const set = (patch) => setF((o) => ({ ...o, ...patch })), type = typeOf(f.type), open = all || !type.common;
  useEffect(() => { const t = setTimeout(() => settings.set(KEEP, f.title || f.text || f.files.length ? f : undefined), 300); return () => clearTimeout(t); }, [f]);
  useEffect(() => { if (!isTouch.peek()) area.current?.focus(); }, []);       // 手機先看到整張表單，不讓鍵盤一打開就蓋住一半
  useEffect(() => () => mic?.stop(), [mic]);
  useFileDrop(box, ({ files, text, url }) => (files.length ? addFiles(files) : set({ text: [f.text, text || url].filter(Boolean).join('\n') })));

  const addFiles = async (list) => {
    const got = [];
    for (const x of list) try { got.push({ id: await blobs.put(x, { name: x.name }), name: x.name, mime: x.type, size: x.size }); } catch (e) { toast(e.message, { tone: 'bad' }); }
    setF((o) => ({ ...o, files: [...o.files, ...got] }));
  };
  const talk = async () => {
    if (mic) return mic.stop();
    const before = f.text ? f.text + '\n' : '';
    try { const m = await listen({ who: 'notes', onText: (t) => set({ text: before + t }) }); setMic(m); await m.done; } catch (e) { toast(e.message, { tone: 'bad' }); }
    setMic(null);
  };
  const place = async (v) => {
    if (v !== NEW_FOLDER) return set({ folderId: v || null });
    const name = await prompt({ title: '新資料夾', placeholder: '例如：工作、讀書', ok: '新增' });
    if (name?.trim()) set({ folderId: makeFolder(name).id });
  };
  const finish = (hash) => { settings.set(KEEP, undefined); pane.go(hash, { replace: true }); };
  const submit = async (e) => {
    e?.preventDefault?.();
    if (busy) return;
    mic?.stop();
    if (!f.title.trim() && !f.text.trim() && !f.files.length && !START_EMPTY.has(f.type)) return finish('#/notes/' + startDraft({ type: f.type, folderId: f.folderId, tags: f.tags, color: f.color }));
    setBusy(true);
    try {
      const wish = f.type === 'smart' && f.text.trim(), ai = wish && (await ext.ai()), note = await createNote(wish && ai.draftWith ? { ...f, text: '', title: f.title || f.text.trim().split('\n')[0].slice(0, 40) } : await fieldsOf(f), { open: true });
      if (wish) ai.draftWith?.({ id: note.id, prompt: wish });
      finish('#/notes/' + note.id);
    } catch (err) { toast(err?.message || '沒有存成功，再按一次試試。', { tone: 'bad' }); setBusy(false); }
  };
  const fromTemplate = async () => { const got = await templates.pickTemplate({ folderId: f.folderId }); if (got) try { finish('#/notes/' + (await createNote({ folderId: f.folderId, tags: f.tags, color: f.color, ...got })).id); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  useHotkey('mod+enter', submit, { allowInput: true });

  const title = html`<div class="nt-new-t"><${Tile} n="notebook-pen" main /><div><h1>建立新筆記</h1><small>CHIZU NOTES</small></div></div>`;
  return html`<${Page} class="nt-new" title=${title} back=${pane.back} actions=${templates.pickTemplate && html`<${Btn} kind="plain" size="s" icon="layout-template" onClick=${fromTemplate}>從模板</${Btn}>`}
    foot=${html`<${Btn} kind="primary" size="l" block busy=${busy} onClick=${submit}>${busy ? '建立中…' : '建立筆記'}</${Btn}>`}>
    <form class="cz-form nt-new-f" ref=${box} onSubmit=${submit}>
      <${Field} label="選擇筆記類型" end=${html`<button type="button" class="nt-link" aria-expanded=${open} onClick=${() => setAll(!open)}>${open && all ? '收起' : '更多類型'}<${Icon} n=${open && all ? 'chevron-up' : 'chevron-down'} /></button>`}>
        <${Options} value=${f.type} onChange=${(v) => set({ type: v })} options=${TYPES.filter((t) => open || t.common).map((t) => ({ v: t.id, label: t.name, icon: t.icon }))} />
      </${Field}>
      <${Field} label="筆記標題"><${Input} value=${f.title} onInput=${(v) => set({ title: v })} placeholder="不寫也可以，會用第一行" onEnter=${() => area.current?.focus()} /></${Field}>
      <${Field} label=${f.type === 'smart' ? '想寫什麼' : '筆記內容'} end=${html`<span class="nt-new-add">${canListen() && html`<${IconBtn} n="mic" size="s" label=${mic ? '停止聽寫' : '用說的'} on=${!!mic} onClick=${talk} />`}<${IconBtn} n="paperclip" size="s" label="加圖片或檔案" onClick=${async () => addFiles(await pickFiles({ multiple: true }))} /></span>`}>
        <${Area} areaRef=${area} class="nt-new-c" rows=${6} max=${360} value=${f.text} onInput=${(v) => set({ text: v })} placeholder=${mic ? '我在聽…' : type.hint} onPaste=${(e) => { const l = [...(e.clipboardData?.files || [])]; if (l.length) { e.preventDefault(); addFiles(l); } }} />
        ${f.files.length > 0 && html`<ul class="nt-files">${f.files.map((x) => html`<li key=${x.id}>${x.mime?.startsWith('image/') ? html`<${Img} id=${x.id} alt="" />` : html`<${Icon} n="file" />`}<span>${x.name}</span><${IconBtn} n="x" size="s" label=${'拿掉 ' + x.name} onClick=${() => { set({ files: f.files.filter((y) => y.id !== x.id) }); blobs.remove(x.id); }} /></li>`)}</ul>`}
      </${Field}>
      <${Field} label="儲存位置"><${Select} label="儲存位置" value=${f.folderId || ''} onChange=${place} options=${[{ v: '', label: INBOX, icon: 'inbox' }, ...folders().map((x) => ({ v: x.id, label: folderPath(x.id), icon: 'folder' })), { v: NEW_FOLDER, label: '新資料夾…', icon: 'folder-plus' }]} /></${Field}>
      <${Field} label="標籤"><${TagField} value=${f.tags} onChange=${(tags) => set({ tags })} placeholder="打一個詞，按 Enter 加上" /></${Field}>
      <${Field} label="筆記顏色"><${ColorDots} value=${f.color} onChange=${(c) => set({ color: c === f.color ? null : c })} /></${Field}>
      <button type="submit" hidden />
    </form>
  </${Page}>`;
}
