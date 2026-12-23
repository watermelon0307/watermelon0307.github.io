// 搬進來：選來源 → 選檔案 → 先看有什麼 → 放進來。整批可以收回，重複搬不會變兩份。
import { html, useState, useEffect, useAsync, useRef } from './use.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Section, List, Row, Btn, Icon, Brand, Note, Empty, Spinner, Progress, pickFiles, confirm, toast, isTouch, cx } from '../../core/ui.mjs';
import { connectionsFor } from '../../connect/index.mjs';
import { SOURCES, sourceOf, readFrom, guessSource, plan, commit, imports, undoImport } from '../../sync/index.mjs';
import { ago } from './look.mjs';
import { Oops, Steps, connectTo } from './bits.mjs';
import { openFrom } from './restore.mjs';

const LOGO = { notion: 'notion', obsidian: 'obsidian', logseq: 'logseq' }, SAY = { chizu: '以前存下來的', warmth: '筆記與日記', notion: '頁面、資料庫、圖片', obsidian: '整個筆記庫', logseq: '頁面與日誌', mubu: 'OPML 大綱', flomo: '匯出的 zip', memos: '連線或 JSON', ics: 'Google、Apple 的 .ics', keep: 'Takeout 的 zip', markdown: '檔案或資料夾', csv: '變成資料庫' };
const Badge = ({ s }) => html`<span class="sy-mark" aria-hidden="true">${LOGO[s.id] ? html`<${Brand} id=${LOGO[s.id]} name=${s.name} size=${22} />` : html`<${Icon} n=${s.icon} size=${22} />`}</span>`;
const pickFolder = () => new Promise((ok) => { const i = document.createElement('input'); i.type = 'file'; i.webkitdirectory = true; i.multiple = true; i.style.display = 'none'; i.onchange = () => { ok([...i.files]); i.remove(); }; i.addEventListener('cancel', () => { ok([]); i.remove(); }); document.body.append(i); i.click(); });
const canFolder = () => !isTouch.value && 'webkitdirectory' in document.createElement('input');
// 拖進來的可能是整個資料夾，要一層一層打開
async function dropped(e) {
  const roots = [...(e.dataTransfer?.items || [])].map((i) => i.webkitGetAsEntry?.()).filter(Boolean); if (!roots.some((r) => r.isDirectory)) return [...(e.dataTransfer?.files || [])]; const out = [];
  const walk = async (en, at) => { if (en.isFile) { const f = await new Promise((ok, no) => en.file(ok, no)); Object.defineProperty(f, 'relativePath', { value: at + f.name }); out.push(f); return; } const r = en.createReader(); for (;;) { const l = await new Promise((ok, no) => r.readEntries(ok, no)); if (!l.length) break; for (const x of l) if (!/^\.(?:trash|git)$/.test(x.name)) await walk(x, at + (roots.includes(en) && roots.length === 1 ? '' : en.name + '/')); } };
  for (const r of roots) await walk(r, ''); return out;
}
function Drop({ on, children, busy }) { const [over, set] = useState(0); return html`<div class=${cx('sy-drop', over > 0 && 'is-over')} onDragEnter=${(e) => { e.preventDefault(); set((n) => n + 1); }} onDragOver=${(e) => e.preventDefault()} onDragLeave=${() => set((n) => Math.max(0, n - 1))} onDrop=${async (e) => { e.preventDefault(); e.stopPropagation(); set(0); if (!busy) { const l = await dropped(e); if (l.length) on(l); } }}>${children}</div>`; }

function Sources() {
  const pane = usePane(), [log, , again] = useAsync(imports, []), [bad, setBad] = useState(null), list = SOURCES.filter((s) => !s.show || s.show());
  const guess = async (files) => { setBad(null); try { const id = files.length > 1 ? 'markdown' : await guessSource(files[0]); if (!id) throw Object.assign(new Error('看不出是從哪裡來的'), { steps: ['點上面的來源，再選檔案'] }); if (id === 'chizu') return await openFrom(pane, files[0]); held = { id, files }; pane.go('#/sync/import/' + id); } catch (e) { setBad(e); } };
  const undo = async (e) => { if (!(await confirm({ title: `收回從 ${e.name} 搬來的 ${e.n} 則？`, text: '沒動過的移到垃圾桶。搬進來之後你改過的會留著。', ok: '收回', danger: true }))) return; const r = await undoImport(e.id); toast(`收回 ${r.removed} 則${r.kept ? `，留著你改過的 ${r.kept} 則` : ''}`, { undo: r.undo }); again(); };
  return html`<${Page} title="搬進來" class="sy" back=${() => pane.go('#/sync')}><${Drop} on=${guess}><div class="sy-tiles sy-from">${list.map((s) => html`<a key=${s.id} class="sy-tile" href=${'#/sync/import/' + s.id}><${Badge} s=${s} /><span><b>${s.name}</b><small>${SAY[s.id]}</small></span></a>`)}</div></${Drop}>
    ${bad && html`<${Oops} e=${bad} />`}<p class="sy-quiet">${isTouch.value ? '' : '也可以把檔案直接拖進來。'}原本的 App 不會動到，搬完也能整批收回。</p>
    ${log?.length > 0 && html`<${Section} title="搬過的"><${List}>${log.map((e) => html`<${Row} key=${e.id} icon=${sourceOf(e.from)?.icon || 'import'} title=${e.name} sub=${`${e.n} 則・${ago(e.at)}`} end=${html`<${Btn} size="s" onClick=${() => undo(e)}>收回</${Btn}>`} />`)}</${List}></${Section}>`}</${Page}>`;
}
let held = null;                                         // 拖進來先猜到來源時，檔案帶到下一頁
function Preview({ s, batch, p, reset }) {
  const pane = usePane(), [run, setRun] = useState(null), [done, setDone] = useState(null), [bad, setBad] = useState(null);
  const go = async () => { setRun({ text: '放進來', at: 0.02 }); setBad(null); try { const r = await commit(batch, p, { report: setRun }); setDone(r); toast(`搬進來 ${r.n} 則`, { tone: 'ok' }); } catch (e) { setBad(e); } setRun(null); };
  const undo = async () => { const r = await undoImport(done.id); toast(`收回 ${r.removed} 則`); reset(); };
  if (done) { const only = p.kinds.length === 1 && p.kinds[0], open = only?.kind === 'event' ? ['#/calendar', '看日程'] : only?.kind === 'task' ? ['#/tasks', '看待辦'] : ['record', 'collection'].includes(only?.kind) ? ['#/database', '看資料庫'] : ['#/notes', '看筆記']; return html`<${Empty} icon="circle-check" title=${`${done.n} 則都搬好了`} text=${done.updated ? `新的 ${done.created} 則，更新 ${done.updated} 則。` : '從哪裡搬來的會寫在標籤或資料夾上。'} action=${html`<${Btn} kind="primary" onClick=${() => pane.go(open[0])}>${open[1]}</${Btn}><${Btn} onClick=${undo}>收回</${Btn}>`} />`; }
  if (!p.total) return html`<${Empty} icon="circle-check" title=${p.same ? '都搬過了' : '裡面沒有內容'} text=${p.same ? `這 ${p.same} 則已經在芝芝裡，沒有新的。` : '換一個檔案試試。'} action=${html`<${Btn} onClick=${reset}>換一個檔案</${Btn}>`} />`;
  return html`<div class="cz-form sy-form"><div class="sy-count">${p.kinds.map((k) => html`<span key=${k.kind}><b>${k.n}</b>${k.name}</span>`)}${p.files > 0 && html`<span><b>${p.files}</b>附件</span>`}</div>
    <div class="sy-samples">${p.samples.map((x, i) => html`<div key=${i}><${Icon} n=${x.icon} /><span><b>${x.title}</b><small>${x.sub}</small></span></div>`)}${p.total > p.samples.length && html`<p>還有 ${p.total - p.samples.length} 則</p>`}</div>
    ${(p.same > 0 || p.update.length > 0 || p.lift.length > 0) && html`<p class="sy-quiet">${[p.same && `${p.same} 則已經有了，略過`, p.update.length && `${p.update.length} 則在${s.name}改過，會跟著更新`, p.lift.length && `${p.lift.length} 則從垃圾桶放回來`].filter(Boolean).join('；')}。</p>`}
    ${batch.warnings.length > 0 && html`<${Note} tone="warn"><b>有 ${batch.warnings.length} 個地方要留意</b><${Steps} list=${batch.warnings.slice(0, 5)} /></${Note}>`}${bad && html`<${Oops} e=${bad} />`}${run && html`<div class="sy-going"><${Progress} value=${run.at || 0} label=${run.text} /></div>`}
    <div class="sy-two is-act"><${Btn} size="l" disabled=${!!run} onClick=${reset}>${s.pick === 'local' ? '先不要' : '換一個檔案'}</${Btn}><${Btn} kind="primary" size="l" busy=${!!run} onClick=${go}>放進來 ${p.total} 則</${Btn}></div></div>`;
}
function From({ s }) {
  const pane = usePane(), [got, setGot] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState(null), conns = s.service ? connectionsFor({ service: s.service }) : [], live = useRef(true); useEffect(() => () => { live.current = false; }, []);
  const read = async (files, opts) => { if (!opts && s.pick !== 'local' && !files.length) return; setBusy(true); setError(null); try { if (s.id === 'chizu') await openFrom(pane, files[0]); else { const batch = await readFrom(s.id, files, opts), p = await plan(batch); if (live.current) setGot({ batch, p }); } } catch (e) { console.warn('沒有讀成功', e); setError(e); } if (live.current) setBusy(false); };
  useEffect(() => { if (held?.id === s.id) { const f = held.files; held = null; read(f); } }, []);
  const files = async () => read(await pickFiles({ accept: s.accept, multiple: !!s.multiple })), folder = async () => read(await pickFolder()), byFolder = s.pick === 'folder' && canFolder(), zip = /\.zip/.test(s.accept || '');
  return html`<${Page} title=${got ? '先看一下' : s.name} note=${got ? s.name : ''} class="sy sy-narrow" back=${() => (got ? setGot(null) : pane.go('#/sync/import'))}>${got ? html`<${Preview} s=${s} ...${got} reset=${() => setGot(null)} />` : busy ? html`<div class="sy-wait"><${Spinner} /><p>讀取中</p></div>` : html`<${Drop} on=${(l) => read(l)} busy=${busy}><div class="cz-form sy-form"><ol class="sy-how">${s.how.map((t) => html`<li key=${t}>${t}</li>`)}</ol>${error && html`<${Oops} e=${error} />`}
    ${s.pick === 'local' ? html`<${Btn} kind="primary" size="l" block onClick=${() => read([])}>看看有什麼</${Btn}>` : byFolder ? html`<${Btn} kind="primary" size="l" block icon="folder-open" onClick=${folder}>選資料夾</${Btn}><${Btn} size="l" block icon="archive" onClick=${files}>選${zip && !s.multiple ? ' zip 檔' : '檔案'}</${Btn}>` : html`${conns.map((c) => html`<${Btn} key=${c.id} kind="primary" size="l" block icon="plug" onClick=${() => read([], { connId: c.id })}>從「${c.name}」讀</${Btn}>`)}<${Btn} kind=${conns.length ? 'soft' : 'primary'} size="l" block icon="folder-open" onClick=${files}>選檔案</${Btn}>${s.service && !conns.length && html`<${Btn} size="l" block icon="plug" onClick=${() => pane.go(connectTo(s.service, '#/sync/import/' + s.id).replace(/&need=.*/, ''))}>連接 ${s.name}</${Btn}>`}`}
    ${s.pick !== 'local' && !isTouch.value && html`<p class="sy-quiet sy-center">或把檔案拖進來。下一步會先列出有什麼，還不會放進去。</p>`}</div></${Drop}>`}</${Page}>`;
}
export default function Import({ path }) { const s = path[0] && sourceOf(path[0]); return s ? html`<${From} key=${s.id} s=${s} />` : html`<${Sources} />`; }
