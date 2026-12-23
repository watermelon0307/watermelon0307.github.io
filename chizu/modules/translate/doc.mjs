// 整份文件翻譯。清單 → 一份文件：左邊原文、右邊譯文一段一段對齊，邊翻邊看，點譯文就能改。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { runTool, tools } from '../../core/registry.mjs';
import { go, usePane } from '../../core/router.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { decodeText } from '../../calc/csv.mjs';
import { Btn, IconBtn, Icon, Seg, Select, Field, Progress, Empty, Note, Spinner, EditText, Page, sheet, menu, confirm, toast, download, pickObject, useAsync, useMore, cx, loadCSS } from '../../core/ui.mjs';
import { DropZone } from '../toolbox/parts.mjs';
import { detect, nameOfLang } from './langs.mjs';
import { TONES, chooseWay, waysFor } from './engine.mjs';
import { FORMATS, columnsOf, formatOf, plainSeg, splitDoc } from './doc-parts.mjs';
import { isRunning, jobs, partsOf, runDoc, stopDoc } from './doc-run.mjs';
import { Closed, LangPick, Pair, Shell } from './parts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const ACCEPT = '.md,.markdown,.txt,.srt,.vtt,.csv,.tsv,.docx';
export const doneOf = (d) => (d.out || []).filter(Boolean).length;
/** 建立一份要翻的文件。source 是文字，或 Word 的 bytes */
export async function createDoc({ title, format, source, to, from, tone = '', way = '', column = 0, noteId = '' }) {
  const { segs } = splitDoc(format, source, { column }); if (!segs.length) throw new Error('裡面沒有要翻的字。'); const src = from || detect(segs.slice(0, 60).map(plainSeg).join('\n'))?.id || 'en', fileId = format === 'docx' ? await blobs.put(new Blob([source], { type: FORMATS.docx.mime }), { name: title }) : null;
  return store.create('transdoc', { title, format, from: src, to, toName: nameOfLang(to), tone, way, column, noteId, total: segs.length, out: [], mine: {}, error: '', ...(fileId ? { fileId } : { source: String(source).replace(/\r\n?/g, '\n') }) }, { label: '翻譯文件' });
}
export async function readFile(f) { const format = formatOf(f.name); if (!format) throw new Error(/\.pdf$/i.test(f.name) ? 'PDF 要先轉成文字：在 PDF 工作室匯出 Markdown，再拿來這裡翻。' : /\.docx?$/i.test(f.name) ? '舊版的 .doc 請先用 Word 另存成 .docx。' : '這裡收 Markdown、文字檔、字幕、CSV 和 Word。'); if (f.size > 20e6) throw new Error('檔案超過 20 MB，拆成幾份再翻。'); const bytes = new Uint8Array(await f.arrayBuffer()); return { title: f.name.replace(/\.[^.]+$/, ''), format, source: format === 'docx' ? bytes : decodeText(bytes).text }; }

function Setup({ file, close }) {
  const segs = useMemo(() => { try { return { list: splitDoc(file.format, file.source, { column: 0 }).segs }; } catch (e) { return { error: e.message, list: [] }; } }, []), found = useMemo(() => detect(segs.list.slice(0, 60).map(plainSeg).join('\n'))?.id || 'en', []);
  const [from, setFrom] = useState(found), [to, setTo] = useState(() => (found === settings.peek('translate.to', 'zh-Hant') ? settings.peek('translate.second', 'en') : settings.peek('translate.to', 'zh-Hant'))), [tone, setTone] = useState(''), cols = useMemo(() => (file.format === 'csv' ? columnsOf(file.source) : []), []), [column, setColumn] = useState(() => [...cols].sort((a, b) => b.words - a.words)[0]?.v || 0), [ways] = useAsync(() => waysFor(from, to), [from, to]), pick = ways && chooseWay(ways, { tone });
  const n = segs.list.reduce((a, s) => a + plainSeg(s).length, 0), start = async () => { try { const d = await createDoc({ ...file, from, to, tone, column }); close(); go('#/translate/doc/' + d.id); runDoc(d.id); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  if (segs.error || !segs.list.length) return html`<${Empty} small icon="file-x" title="這份檔案沒辦法翻" text=${segs.error || '裡面沒有找到字。'} />`;
  return html`<div class="cz-form"><div class="tr-line tr-setup"><${LangPick} label="原文的語言" value=${from} onChange=${setFrom} /><${Icon} n="arrow-right" /><${LangPick} label="翻成" value=${to} onChange=${setTo} /></div>
    ${cols.length > 0 && html`<${Field} label="翻哪一欄"><${Select} label="翻哪一欄" value=${column} onChange=${setColumn} options=${cols.map((c) => ({ v: c.v, label: c.label, sub: c.sample.slice(0, 30) }))} /></${Field}>`}<${Field} label="語氣" hint=${pick && pick.way !== 'model' ? '語氣要接上模型才會換' : ''}><${Seg} block label="語氣" value=${tone} options=${TONES} onChange=${setTone} /></${Field}>
    ${ways && !pick ? html`<${Closed} from=${from} to=${to} />` : html`<p class="tr-hint">${cols.length ? '' : `${segs.list.length} 段、${n.toLocaleString()} 字。`}${pick ? { table: '用這台裝置換，不連網。', device: `用瀏覽器內建翻譯，不連網。${pick.needs ? '第一次要先下載語言包。' : ''}`, model: `用${pick.name}，大約分 ${Math.max(1, Math.ceil(n / 2400))} 次送出。` }[pick.way] : ''}</p>`}<${Btn} kind="primary" block disabled=${!pick} onClick=${start}>開始翻</${Btn}></div>`;
}
const setup = (file) => sheet(({ close }) => html`<${Setup} file=${file} close=${close} />`, { title: file.title, sub: FORMATS[file.format].name, size: 's' });
export async function openFile(f) { try { setup(await readFile(f)); } catch (e) { toast(e.message, { tone: 'bad', ms: 6000 }); } }
export async function openNote(id) { const n = store.peek(id); if (!n) return; const { blocksToMd } = await import('../../fmt/md.mjs'); setup({ title: n.title || '筆記', format: 'md', source: blocksToMd({ title: '', blocks: n.blocks || [] }), noteId: id }); }

// ---------- 清單 ----------
function DocList() {
  const pane = usePane(), docs = store.all('transdoc').sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)), note = async (e) => { const got = await pickObject(e.currentTarget, { kinds: ['note'], title: '翻哪一篇筆記' }); if (got) openNote(got.id || got); };
  const more = (e, d) => menu(e, [{ label: '刪掉', icon: 'trash-2', danger: true, run: async () => { stopDoc(d.id); store.remove(d.id, { label: '刪掉翻譯文件' }); toast('刪掉了', { undo: true }); } }]);
  return html`<${Shell} tab="doc"><div class="tr-docs"><${DropZone} icon="file-text" title="選一份文件" sub="Word、Markdown、字幕 srt／vtt、CSV、文字檔" accept=${ACCEPT} onFiles=${(f) => openFile(f[0])} /><${Btn} kind="plain" icon="notebook-pen" onClick=${note}>翻一篇筆記</${Btn}>
    ${docs.length > 0 && html`<ul>${docs.map((d) => { const n = doneOf(d), all = d.total || 1, on = isRunning(d.id); return html`<li key=${d.id}><button type="button" onClick=${() => pane.go('#/translate/doc/' + d.id)}><${Icon} n=${{ docx: 'file-text', csv: 'table', srt: 'captions', vtt: 'captions' }[d.format] || 'file-type'} /><div><b>${d.title}</b><small><${Pair} from=${d.from} to=${d.to} />${on ? '翻譯中' : n >= all ? '翻好了' : n ? '翻到一半' : '還沒翻'}・${fmtAgo(d.updatedAt)}</small></div>${n < all && html`<em>${Math.round((n / all) * 100)}%</em>`}</button><${IconBtn} n="ellipsis" label="更多" onClick=${(e) => more(e, d)} /></li>`; })}</ul>`}</div></${Shell}>`;
}

// ---------- 一份文件 ----------
function Seg1({ d, i, src, busy }) {
  const [edit, setEdit] = useState(false), t = d.out?.[i] || '', save = (v) => { setEdit(false); const text = v.trim(); if (text === t) return; store.update(d.id, (o) => { const out = [...(o.out || [])]; while (out.length <= i) out.push(''); out[i] = text; return { out, mine: { ...o.mine, [i]: !!text } }; }, { label: '改譯文' }); }, size = (el) => { if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } };
  return html`<li class=${cx(!t && 'is-wait')}><p lang=${d.from} dir="auto">${plainSeg(src)}</p>${edit ? html`<textarea ref=${(el) => { if (el && !el.dataset.on) { el.dataset.on = 1; size(el); el.focus(); } }} value=${plainSeg(t)} lang=${d.to} dir="auto" aria-label=${`第 ${i + 1} 段譯文`} onInput=${(e) => size(e.target)} onBlur=${(e) => save(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Escape') { e.stopPropagation(); setEdit(false); } if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save(e.target.value); }} />` : html`<button type="button" lang=${d.to} dir="auto" title="點一下就能改" onClick=${() => setEdit(true)}>${t ? plainSeg(t) : busy ? '…' : '還沒翻'}</button>`}</li>`;
}
function DocPage({ id }) {
  const pane = usePane(), d = store.get(id), [parts, bad, again] = useAsync(() => (d ? partsOf(d) : null), [id, d?.column]), [n, mark] = useMore(parts?.segs.length || 0, 80), job = jobs.value[id]; if (!d) return html`<${Page} title="翻譯" back class="tr"><${Empty} icon="file-x" title="找不到這份文件" action=${html`<${Btn} onClick=${() => pane.go('#/translate/doc')}>看全部</${Btn}>`} /></${Page}>`;
  const total = parts?.segs.length || d.total || 1, done = job ? job.done : doneOf(d), full = done >= total, name = `${d.title}.${d.to}`;
  const save = async (both) => { const { build } = await partsOf(d), out = d.out || [], made = build(d.format === 'docx' ? out : out.map(plainSeg), { both }), text = typeof made === 'string'; if (!full && !await confirm({ title: '還沒翻完，先下載嗎？', text: `還有 ${total - done} 段，會放原文。`, ok: '先下載' })) return; download(text ? (d.format === 'csv' ? '\ufeff' : '') + made : made, `${name}${both ? '.雙語' : ''}.${d.format}`, FORMATS[d.format].mime + (text ? ';charset=utf-8' : '')); };
  const toNote = async (both) => {
    try {
      const { build } = await partsOf(d), md = build((d.out || []).map(plainSeg), { both }), title = `${d.title}（${nameOfLang(d.to)}）`, { mdToBlocks } = await import('../../fmt/md.mjs');
      const open = tools.has('create_note') ? (await runTool('create_note', { title, markdown: md }, { source: 'user' })).open : '#/notes/' + store.create('note', { title, blocks: mdToBlocks(md).blocks }, { label: '存成筆記' }).id;
      toast('存成筆記了', { action: { label: '打開', run: () => pane.go(open) } });
    } catch (e) { toast(e.message, { tone: 'bad' }); }
  };
  const out = (e) => menu(e, [{ label: `只有譯文（${FORMATS[d.format].name}）`, icon: 'file-down', run: () => save(false) }, { label: '雙語對照', icon: 'columns-2', run: () => save(true) }, ...(d.format === 'md' || d.format === 'txt' ? ['-', { label: '存成筆記', icon: 'notebook-pen', run: () => toNote(false) }, { label: '雙語存成筆記', icon: 'notebook-pen', run: () => toNote(true) }] : [])]);
  const redo = async () => { if (await confirm({ title: '全部重翻？', text: '自己改過的段落會留著。', ok: '重翻' })) { stopDoc(id); store.update(id, (o) => ({ out: (o.out || []).map((t, i) => (o.mine?.[i] ? t : '')), error: '' }), { label: '重翻文件' }); setTimeout(() => runDoc(id), 60); } };
  return html`<${Page} class="tr tr-doc" back=${() => pane.go('#/translate/doc')} title=${html`<h1><${EditText} value=${d.title} onSave=${(title) => title.trim() && store.update(id, { title: title.trim() }, { label: '改名字' })} /></h1>`} more=${[{ label: '全部重翻', icon: 'rotate-cw', run: redo }, { label: '刪掉', icon: 'trash-2', danger: true, run: () => { stopDoc(id); store.remove(id, { label: '刪掉翻譯文件' }); pane.go('#/translate/doc'); toast('刪掉了', { undo: true }); } }]}>
    <div class="tr-doc-h"><${Pair} from=${d.from} to=${d.to} /><span>${full ? `${total} 段都翻好了` : `${done} / ${total} 段`}</span><span class="sp" />${job ? html`<${Btn} icon="pause" onClick=${() => stopDoc(id)}>先停</${Btn}>` : !full && html`<${Btn} kind=${done ? undefined : 'primary'} icon="play" onClick=${() => runDoc(id)}>${done ? '繼續翻' : '開始翻'}</${Btn}>`}<${Btn} kind=${full ? 'primary' : undefined} icon="download" disabled=${!done} onClick=${out}>下載</${Btn}></div>
    ${!full && html`<${Progress} value=${done / total} />`}${d.error && !job && html`<${Note} tone="warn" action=${d.noWay && html`<${Btn} size="s" onClick=${() => pane.go('#/agents/models')}>設定模型</${Btn}>`}>${d.error}</${Note}>`}
    ${bad ? html`<${Empty} icon="file-x" title="讀不到原本的檔案" text=${bad.message} action=${html`<${Btn} onClick=${again}>再試一次</${Btn}>`} />` : !parts ? html`<${Spinner} />` : html`<ol class="tr-segs">${parts.segs.slice(0, n).map((src, i) => html`<${Seg1} key=${i} d=${d} i=${i} src=${src} busy=${!!job} />`)}</ol>${mark}`}</${Page}>`;
}
export default function Docs({ path }) { return path[0] ? html`<${DocPage} key=${path[0]} id=${path[0]} />` : html`<${DocList} />`; }
