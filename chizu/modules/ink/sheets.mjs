// 手寫本會跳出來的幾張面板：換紙、頁面縮圖、變成文字與算式、變成心智圖、手寫的習慣。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { sheet, toast, Btn, IconBtn, Seg, Field, Toggle, Area, Input, Spinner, Note, copyText, useSort, moveIn, cx } from '../../core/ui.mjs';
import { newBlock } from '../../fmt/blocks.mjs';
import { createNote } from '../notes/data.mjs';
import { PAPERS, TONES } from './engine/paper.mjs';
import { cropImage } from './export.mjs';
import { newPage, inkTitle } from './data.mjs';
import { readText, readMath, readWay, inReadingOrder } from './read.mjs';
import { toGraph, toTree, toOutline } from './group.mjs';
import { Thumb, nearOf } from './thumb.mjs';

// ---------- 換紙 ----------
const demo = new Map(), sample = (p, tone) => { const k = p + tone; if (!demo.has(k)) demo.set(k, newPage({ paper: p, tone })); return demo.get(k); };
/** onPick(改什麼, 'one'|'all') */
export const paperSheet = (page, { many, endless, onPick, onEndless }) => sheet(() => html`<${PaperForm} ...${{ page, many, endless, onPick, onEndless }} />`, { title: '紙張', size: 's' });
function PaperForm({ page, many, endless, onPick, onEndless }) {
  const [now, set] = useState({ paper: page.paper || '', tone: page.tone || 'auto' }), [scope, setScope] = useState(many ? 'one' : 'all'), [long, setLong] = useState(!!endless), put = (p) => { set({ ...now, ...p }); onPick(p, scope); };
  return html`<div class="ik-paperform">${many && html`<${Seg} block label="換哪幾頁" value=${scope} options=${[{ v: 'one', label: '這一頁' }, { v: 'all', label: '每一頁' }]} onChange=${setScope} />`}
    ${page.bg ? html`<${Note}>這一頁底下是 PDF 或圖片，不能換紙。</${Note}>` : html`<div class="ik-papers" role="radiogroup" aria-label="紙">${PAPERS.map(([p, name]) => html`<button type="button" key=${p} role="radio" aria-checked=${now.paper === p} class=${cx('ik-pick', now.paper === p && 'is-on')} onClick=${() => put({ paper: p })}><${Thumb} page=${sample(p, now.tone)} w=${70} near=${nearOf(p)} /><span>${name}</span></button>`)}</div>
    <${Field} label="顏色"><${Seg} block value=${now.tone} options=${TONES.map(([v, label]) => ({ v, label }))} onChange=${(tone) => put({ tone })} label="紙的顏色" /></${Field}><${Field} row label="寫到底自動接下去"><${Toggle} on=${long} label="無限長" onChange=${(v) => { setLong(v); onEndless(v); }} /></${Field}>`}</div>`;
}

// ---------- 頁面 ----------
export function PageList({ pages, current, onGo, onChange, onMenu, w = 112 }) {
  const ref = useRef(); useSort(ref, { onSort: ({ id, index }) => onChange(moveIn(pages, id, index), '換順序') });
  useEffect(() => { ref.current?.querySelector('.is-on')?.scrollIntoView({ block: 'nearest' }); }, [current]);
  return html`<ol class="ik-pages" ref=${ref} data-list="pages">${pages.map((p, i) => html`<li key=${p.id} data-id=${p.id} class=${cx(i === current && 'is-on')}><button type="button" onClick=${() => onGo(p.id)} onContextMenu=${(e) => { e.preventDefault(); onMenu(e, p, i); }} aria-label=${`第 ${i + 1} 頁`} aria-current=${i === current ? 'page' : undefined}><${Thumb} page=${p} w=${w} /></button><footer><span class="num">${i + 1}</span><${IconBtn} n="ellipsis" size="s" label=${`第 ${i + 1} 頁的選項`} onClick=${(e) => onMenu(e, p, i)} /></footer></li>`)}</ol>`;
}

// ---------- 變成文字、算式 ----------
/** onPlace(文字) 把手寫換成打字；onKeep(文字) 留在這一頁讓搜尋找得到 */
export const readSheet = (strokes, { math = false, note, onPlace, onKeep } = {}) => sheet(({ close }) => html`<${Read} ...${{ strokes, math, note, onPlace, onKeep, close }} />`, { title: math ? '手寫的算式' : '變成文字', size: 'm' });
function useCrop(strokes) { const [url, set] = useState(''); useEffect(() => { let u = '', live = true; cropImage(strokes, { tone: 'white' }).then((b) => { if (b && live) set(u = URL.createObjectURL(b)); }).catch(() => {}); return () => { live = false; if (u) URL.revokeObjectURL(u); }; }, [strokes]); return url; }
function Read({ strokes, math, note, onPlace, onKeep, close }) {
  const url = useCrop(strokes), [text, set] = useState(''), [busy, setBusy] = useState(true), [bad, setBad] = useState(''), [ask, setAsk] = useState(false), [see, setSee] = useState(''), job = useRef();
  const read = (send) => { job.current?.abort(); const stop = (job.current = new AbortController()), o = { signal: stop.signal, ...(send && { send }) }; setBusy(true); setBad(''); setAsk(false); (math ? readMath(strokes, o) : readText(inReadingOrder(strokes), o)).then((t) => { set(t); if (!t) setBad('沒有認出字。可以照著打。'); }).catch((e) => { if (e.name === 'AbortError') return; setBad(e.message); setAsk(e.code === 'ask'); }).finally(() => { if (job.current === stop) setBusy(false); }); };
  useEffect(() => { read(); return () => job.current?.abort(); }, []);
  useEffect(() => { if (!math || !text.trim()) return setSee(''); let live = true; import('../../fmt/tex-out.mjs').then((m) => { try { if (live) setSee(m.texToMathML(text, { display: true })); } catch { if (live) setSee(''); } }); return () => { live = false; }; }, [text, math]);
  const make = async () => { const n = await createNote({ title: math ? '手寫的算式' : text.trim().split('\n')[0].slice(0, 30), ...(math ? { blocks: [newBlock('math', { content: text.trim() })] } : { text }), folderId: note?.folderId, ...(note && { links: [{ to: note.id, rel: '來自' }] }) }, { label: math ? '算式做成筆記' : '手寫變成筆記' }); close(); toast('做成筆記了', { action: { label: '打開', run: () => go('#/notes/' + n.id) } }); };
  return html`<div class="ik-read">${url && html`<img class="ik-read-img" src=${url} alt="圈起來的手寫" />`}
    ${busy ? html`<p class="ik-wait"><${Spinner} />正在認字</p>` : html`${bad && html`<${Note} tone=${ask ? undefined : 'warn'} icon="info" action=${ask && html`<${Btn} size="s" icon="sparkles" onClick=${() => read(true)}>請芝芝看圖</${Btn}>`}>${bad}</${Note}>`}<${Area} value=${text} onInput=${set} rows=${math ? 3 : 5} placeholder=${math ? '\\frac{a}{b}' : '照著打也可以'} aria-label=${math ? 'LaTeX' : '認出來的字'} />${see && html`<div class="ik-tex" dangerouslySetInnerHTML=${{ __html: see }}></div>`}
    <footer class="ik-foot"><${Btn} icon="copy" disabled=${!text.trim()} onClick=${async () => { if (await copyText(text)) toast('複製了'); }}>複製</${Btn}>${onPlace && html`<${Btn} icon="type" disabled=${!text.trim()} onClick=${() => { onPlace(text.trim()); close(); }}>換掉手寫</${Btn}>`}${onKeep && html`<${Btn} icon="search" disabled=${!text.trim()} onClick=${() => { onKeep(text.trim()); close(); }}>讓搜尋找得到</${Btn}>`}<${Btn} kind="primary" icon="notebook-text" disabled=${!text.trim()} onClick=${make}>做成筆記</${Btn}></footer>`}</div>`;
}

// ---------- 變成心智圖 ----------
export function mindSheet(strokes, note) {
  const graph = toGraph(strokes); if (graph.nodes.length < 2) { toast('沒看出節點。把每個想法圈起來，再用線連起來試試看。', { ms: 5000 }); return null; }
  return sheet(({ close }) => html`<${Mind} graph=${graph} note=${note} close=${close} />`, { title: '變成心智圖', sub: '一個圈是一個節點，確認上面的字', size: 'm' });
}
function Crop({ strokes }) { const url = useCrop(strokes); return html`<span class="ik-crop">${url ? html`<img src=${url} alt="" />` : null}</span>`; }
function Mind({ graph, note, close }) {
  const [rows, set] = useState(() => toTree(graph).map((r) => ({ ...r, text: graph.nodes.find((n) => n.id === r.id).text }))), [busy, setBusy] = useState(false), [tip, setTip] = useState(''), [ask, setAsk] = useState(false), live = useRef(true), of = (id) => graph.nodes.find((n) => n.id === id), put = (id, text) => set((l) => l.map((r) => (r.id === id ? { ...r, text } : r)));
  // 能認字就先填好，認不了就讓人看著圖打；要把圖交給芝芝之前先問
  const fill = async (send) => { const way = await readWay(); if (way !== 'device' && way !== 'ai') return setTip('這台裝置現在不會認字，看著旁邊的圖打就好。'); setBusy(true); setTip(''); setAsk(false); for (const r of rows) { if (!live.current) return; if (r.text || !of(r.id).strokes.length) continue; try { const t = await readText(inReadingOrder(of(r.id).strokes), send && { send }); if (live.current && t) put(r.id, t.replace(/\s*\n\s*/g, ' ')); } catch (e) { if (live.current) { setTip(e.code === 'ask' ? '這台裝置不會認手寫字。看著旁邊的圖打，或把圖交給芝芝看。' : e.message); setAsk(e.code === 'ask'); } break; } } if (live.current) setBusy(false); };
  useEffect(() => { fill(); return () => { live.current = false; }; }, []);
  const move = (i, d) => set((l) => l.map((r, k) => (k === i ? { ...r, depth: Math.min(Math.max(1, r.depth + d), l[i - 1].depth + 1) } : r)));
  const make = async () => { const content = toOutline(rows), n = await createNote({ type: 'mindmap', title: rows[0].text.trim() || `${note ? inkTitle(note) : '手寫'} 心智圖`, blocks: [newBlock('mindmap', { content })], folderId: note?.folderId, ...(note && { links: [{ to: note.id, rel: '來自' }] }) }, { label: '手寫變成心智圖' }); close(); go('#/notes/' + n.id); };
  return html`<div class="ik-mind">${tip && html`<${Note} icon="info" action=${ask && html`<${Btn} size="s" icon="sparkles" onClick=${() => fill(true)}>請芝芝看圖</${Btn}>`}>${tip}</${Note}>`}<ol>${rows.map((r, i) => html`<li key=${r.id} style=${{ '--d': r.depth }}><${Crop} strokes=${of(r.id).strokes.length ? of(r.id).strokes : graph.nodes[0].strokes} /><${Input} value=${r.text} onInput=${(t) => put(r.id, t)} placeholder=${i ? '這個節點寫什麼' : '中心主題'} aria-label=${`節點 ${i + 1}`} />${i > 0 && html`<${IconBtn} n="indent-decrease" size="s" label="往上一層" disabled=${r.depth < 2} onClick=${() => move(i, -1)} /><${IconBtn} n="indent-increase" size="s" label="往下一層" disabled=${r.depth > rows[i - 1].depth} onClick=${() => move(i, 1)} />`}</li>`)}</ol>
    <footer class="ik-foot">${busy && html`<span class="ik-wait"><${Spinner} />正在認字</span>`}<${Btn} kind="primary" icon="network" disabled=${busy || !rows.some((r) => r.text.trim())} onClick=${make}>做成心智圖</${Btn}></footer></div>`;
}

// ---------- 習慣 ----------
export const habitSheet = (onChange) => sheet(() => html`<${Habits} onChange=${onChange} />`, { title: '寫字的習慣', size: 's' });
function Habits({ onChange }) {
  const use = (k, d) => [settings.get(k, d), (v) => { settings.set(k, v); onChange?.(); }], [finger, setFinger] = use('ink.finger', 'auto'), [feel, setFeel] = use('ink.feel', 'normal'), [steady, setSteady] = use('ink.steady', 'normal'), [shapes, setShapes] = use('ink.shapes', true), [side, setSide] = use('ink.side', 'left');
  return html`<div class="ik-habits"><${Field} label="手指"><${Seg} block label="手指" value=${finger} options=${[{ v: 'auto', label: '自動' }, { v: 'draw', label: '寫字' }, { v: 'scroll', label: '只捲動' }]} onChange=${setFinger} /></${Field}><small>自動：用過觸控筆之後，手指只負責捲動，手掌放在紙上也沒關係。</small>
    <${Field} label="筆壓"><${Seg} block label="筆壓" value=${feel} options=${[{ v: 'light', label: '輕輕寫就好' }, { v: 'normal', label: '標準' }, { v: 'firm', label: '要用力' }]} onChange=${setFeel} /></${Field}>
    <${Field} label="線條穩定"><${Seg} block label="線條穩定" value=${steady} options=${[{ v: 'off', label: '不修' }, { v: 'normal', label: '標準' }, { v: 'strong', label: '很穩' }]} onChange=${setSteady} /></${Field}>
    <${Field} row label="畫完停一下，變成整齊的形狀"><${Toggle} on=${shapes} label="形狀修正" onChange=${setShapes} /></${Field}><${Field} row label="筆盒放在右邊（左手寫字）"><${Toggle} on=${side === 'right'} label="筆盒放在右邊" onChange=${(v) => setSide(v ? 'right' : 'left')} /></${Field}></div>`;
}
