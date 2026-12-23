// 從任何地方打開寫作室：接著寫、開一個新作品、匯入檔案、作品設定。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { go } from '../../core/router.mjs';
import { sheet, toast, confirm, pickFiles, Btn, Field, Input, Area, Options, Select, Toggle, ColorDots, Img, Stepper, Note, Spinner, isPhone, loadCSS } from '../../core/ui.mjs';
import { books, createBook, FORMS, urlOf, partsOf, lastPart, linkedWork, bookName, keep } from './data.mjs';
import { STYLES } from './script/format.mjs';
import { OUTLINES } from './templates.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

export function resume() { const b = books()[0]; if (b) go(urlOf(b.id, lastPart(b, partsOf(b.id))?.id)); else go('#/writer'); }
export const works = () => store.all('project', { archived: false }).filter((p) => p.work);
export const linkedBook = (workId) => books().find((b) => b.workId === workId) || null;

function NewForm({ close, preset = {} }) {
  const [d, set] = useState({ title: '', form: 'novel', style: 'film', outline: 'blank', vertical: false, workId: '', ...preset }), put = (patch) => set((x) => ({ ...x, ...patch })), list = works();
  const make = () => {
    const o = OUTLINES.find((x) => x.id === d.outline), r = createBook({ title: d.title.trim(), form: d.form, style: d.form === 'script' ? d.style : null, vertical: d.form === 'novel' && d.vertical, author: settings.peek('user.name', '') || '', workId: d.workId || null, parts: d.form === 'article' ? [{ type: 'chapter', blocks: o.make() }] : null });
    close(r.id); go(urlOf(r.id, r.first, { new: 1 }));
  };
  return html`<div class="cz-form">
    <${Field} label="名稱"><${Input} auto=${!isPhone.peek()} value=${d.title} onInput=${(title) => put({ title })} onEnter=${make} placeholder="還沒想到可以先空著" /></${Field}>
    <${Field} label="寫什麼"><${Options} label="寫什麼" cols=${3} value=${d.form} onChange=${(form) => put({ form })} options=${FORMS.map((f) => ({ v: f.id, label: f.name, icon: f.icon }))} /></${Field}>
    ${d.form === 'novel' && html`<${Field} label="排版"><${Options} label="排版" cols=${2} row value=${d.vertical ? 'v' : 'h'} onChange=${(v) => put({ vertical: v === 'v' })} options=${[{ v: 'h', label: '橫排', icon: 'align-justify' }, { v: 'v', label: '直排', icon: 'columns-3' }]} /></${Field}>`}
    ${d.form === 'script' && html`<${Field} label="哪一種劇本"><${Options} label="哪一種劇本" cols=${3} value=${d.style} onChange=${(style) => put({ style })} options=${STYLES.map((s) => ({ v: s.id, label: s.name, icon: s.icon }))} /></${Field}>`}
    ${d.form === 'article' && html`<${Field} label="大綱"><${Options} label="大綱" cols=${3} value=${d.outline} onChange=${(outline) => put({ outline })} options=${OUTLINES.map((o) => ({ v: o.id, label: o.name, icon: o.icon }))} /></${Field}>`}
    ${d.form !== 'article' && list.length > 0 && html`<${Field} label="角色和世界觀"><${Select} label="角色和世界觀" value=${d.workId} onChange=${(workId) => put({ workId })} options=${[{ v: '', label: '這本自己記' }, ...list.map((w) => ({ v: w.id, label: `用「${w.title}」的` }))]} /></${Field}>`}
    <${Btn} kind="primary" size="l" block onClick=${make}>開始寫</${Btn}></div>`;
}
export const openNew = (preset) => sheet(({ close }) => html`<${NewForm} close=${close} preset=${preset} />`, { title: '新作品', size: 's' }).done;

// ── 匯入 ──
export const ACCEPT = '.docx,.txt,.md,.markdown,.epub,.fountain,.json';
export async function openImport(files) {
  const f = files ? [].concat(files)[0] : (await pickFiles({ accept: ACCEPT }))?.[0]; if (!f) return null;
  return sheet(({ close }) => html`<${ImportForm} file=${f} close=${close} />`, { title: '匯入', sub: f.name, size: 's' }).done;
}
function ImportForm({ file, close }) {
  const [form, setForm] = useState(''), [d, set] = useState(null), [err, setErr] = useState('');
  const read = async (f = form) => { try { const { readBook } = await import('./import.mjs'); set(await readBook({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), form: f || undefined })); } catch (e) { setErr(e.message || '這個檔案讀不出來。'); } };
  useEffect(() => { read(''); }, []);
  if (err) return html`<${Note} tone="bad">${err}</${Note}>`; if (!d) return html`<p class="wr-wait"><${Spinner} />正在讀檔案</p>`;
  const pick = (f) => { setForm(f); read(f); }, chapters = d.parts.reduce((n, p) => n + (p.kids ? p.kids.length : 1), 0), names = d.parts.flatMap((p) => (p.kids ? [p.title, ...p.kids.map((k) => '　' + (k.title || '（沒有章名）'))] : [p.title || '（沒有章名）']));
  const save = async () => {
    for (const x of d.images || []) await blobs.put(new Blob([x.bytes], { type: x.mime }), { name: x.name, id: x.id }).catch(() => {});
    const { id: _i, kind: _k, log: _l, last: _s, ...extra } = d.extra || {}, r = createBook({ ...extra, title: d.title, author: d.author, form: d.form, style: d.style, parts: d.parts }, { label: `匯入「${d.title}」` }); close(r.id); go(urlOf(r.id, r.first)); toast(`匯入好了，共 ${chapters} ${d.form === 'script' ? '集' : '章'}`, { undo: true });
  };
  return html`<div class="cz-form"><${Field} label="名稱"><${Input} value=${d.title} onInput=${(title) => set({ ...d, title })} /></${Field}>
    ${d.form !== 'script' && !d.extra && html`<${Field} label="當成"><${Options} row cols=${2} label="當成" value=${d.form} onChange=${pick} options=${[{ v: 'novel', label: '小說', sub: '依標題分章', icon: 'book-open-text' }, { v: 'article', label: '文章', sub: '整份一篇', icon: 'file-text' }]} /></${Field}>`}
    ${names.length > 1 && html`<${Field} label=${`分成 ${chapters} ${d.form === 'script' ? '集' : '章'}`}><ol class="wr-toc-pre">${names.slice(0, 60).map((n, i) => html`<li key=${i}>${n}</li>`)}${names.length > 60 && html`<li>還有 ${names.length - 60} 個</li>`}</ol></${Field}>`}
    ${d.warnings?.length > 0 && html`<${Note} tone="warn">${d.warnings.slice(0, 3).join('；')}</${Note}>`}
    <${Btn} kind="primary" size="l" block onClick=${save}>放進寫作室</${Btn}></div>`;
}

// ── 作品設定 ──
function BookForm({ id, close }) {
  const b = store.get(id); if (!b) return null; const put = (patch, label = '修改作品') => store.update(id, patch, { label, merge: 'book:' + id }), list = works(), goal = b.goal || {};
  const cover = async () => { const f = (await pickFiles({ accept: 'image/*' }))?.[0]; if (f) put({ cover: await blobs.put(f, { name: f.name }) }, '換封面'); };
  const drop = async () => { if (!(await confirm({ title: `刪除「${bookName(b)}」？`, text: '整個作品和裡面的章節會一起移到垃圾桶，30 天內可以放回來。', ok: '刪除', danger: true }))) return; await keep(partsOf(id), '刪除前'); store.remove([id, ...partsOf(id).map((p) => p.id)], { label: `刪除「${bookName(b)}」` }); close(); go('#/writer'); toast('移到垃圾桶了', { undo: true }); };
  return html`<div class="cz-form"><${Field} label="名稱"><${Input} value=${b.title} onInput=${(title) => put({ title })} placeholder="未命名的作品" /></${Field}>
    <${Field} label="作者名"><${Input} value=${b.author} onInput=${(author) => put({ author })} placeholder="印在封面和匯出的檔案上" /></${Field}>
    <${Field} label=${b.form === 'article' ? '摘要' : '一句話介紹'}><${Area} rows=${2} value=${b.line} onInput=${(line) => put({ line })} /></${Field}>
    ${b.form === 'script' && html`<${Field} label="哪一種劇本"><${Select} label="哪一種劇本" value=${b.style} onChange=${(style) => put({ style })} options=${STYLES.filter((s) => (b.style === 'short') === (s.id === 'short')).map((s) => ({ v: s.id, label: s.name }))} /></${Field}>`}
    ${b.form !== 'article' && html`<${Field} label="角色和世界觀" hint=${linkedWork(b) ? '人物和地點會讀那個作品的' : ''}><${Select} label="角色和世界觀" value=${b.workId || ''} onChange=${(w) => put({ workId: w || null })} options=${[{ v: '', label: '這本自己記' }, ...list.map((w) => ({ v: w.id, label: `用「${w.title}」的` }))]} /></${Field}>`}
    ${b.form === 'novel' && html`<${Field} label="直排" row><${Toggle} label="直排" on=${b.vertical} onChange=${(vertical) => put({ vertical }, '換排版')} /></${Field}>`}
    <${Field} label="每天想寫多少字" row hint=${goal.day ? '' : '0 就是不設'}><${Stepper} label="每天想寫多少字" min=${0} max=${20000} step=${100} value=${goal.day || 0} onChange=${(day) => put({ goal: { ...goal, day } }, '改目標')} unit="字" /></${Field}>
    <${Field} label="整本大約幾字" row><${Stepper} label="整本大約幾字" min=${0} max=${2000000} step=${5000} value=${goal.total || 0} onChange=${(total) => put({ goal: { ...goal, total } }, '改目標')} unit="字" /></${Field}>
    <${Field} label="封面"><div class="wr-cover-set">${b.cover && html`<${Img} id=${b.cover} alt="封面" />`}<${Btn} icon="image" onClick=${cover}>${b.cover ? '換一張' : '選一張圖'}</${Btn}>${b.cover && html`<${Btn} kind="plain" onClick=${() => put({ cover: null }, '拿掉封面')}>拿掉</${Btn}>`}</div></${Field}>
    ${!b.cover && html`<${Field} label="顏色"><${ColorDots} value=${b.color || 'taro'} onChange=${(color) => put({ color }, '換顏色')} /></${Field}>`}
    <hr /><${Btn} kind="danger" icon="trash" onClick=${drop}>刪除這個作品</${Btn}></div>`;
}
export const openBook = (id) => sheet(({ close }) => html`<${BookForm} id=${id} close=${close} />`, { title: '作品設定', side: true }).done;
