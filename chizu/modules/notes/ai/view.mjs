// 助手的幾個整頁：問全部筆記、寫到一半的、靈感碰撞、過去的今天。網址 #/notes/ask｜unfinished｜spark｜memories
import { html, useState, useMemo, useEffect } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { usePane } from '../../../core/router.mjs';
import { today, nowISO, fmtDate, fmtAgo } from '../../../core/time.mjs';
import { keywords } from '../../../text/index.mjs';
import { newBlock } from '../../../fmt/blocks.mjs';
import { Page, List, Row, Btn, IconBtn, Empty, Card, Select, Input, Icon, toast, loadCSS, menu } from '../../../core/ui.mjs';
import { Chizu } from '../../../mascot/index.mjs';
import { nameOf, previewOf, folders, folderPath, dayOf, createNote, iconOfNote, wordsOf } from '../data.mjs';
import { halfDone, pickPair, sparkQuestions, pastDays } from './logic.mjs';
import { whyNot, askModel } from './engine.mjs';
import { askNotes } from './ask.mjs';
import { useJob, Need, Busy, Bad } from './parts.mjs';
import { Answer } from './answer.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

const back = (pane) => () => pane.go('#/notes');
function Unfinished({ pane }) {
  const now = nowISO(), list = useMemo(() => store.all('note').map((n) => ({ n, r: halfDone(n, now) })).filter((x) => x.r).sort((a, b) => b.r.score - a.r.score || (a.n.updatedAt < b.n.updatedAt ? 1 : -1)), [store.all('note')]), [show, more] = useState(40);
  const done = (n) => { store.update(n.id, { finished: true }, { label: '這則寫完了' }); toast('好，之後不會再列出來', { undo: true }); };
  return html`<${Page} back=${back(pane)} title="寫到一半的" sub=${list.length ? `${list.length} 則` : ''}>${!list.length ? html`<${Empty} art=${html`<${Chizu} state="done" size=${120} label="" />`} title="沒有寫到一半的" text="放了三天、看起來還沒寫完的筆記會出現在這裡。" action=${html`<${Btn} onClick=${back(pane)}>回到筆記</${Btn}>`} />`
    : html`<${List}>${list.slice(0, show).map(({ n, r }) => html`<${Row} key=${n.id} icon=${iconOfNote(n)} title=${nameOf(n)} sub=${`${r.why}・${fmtAgo(n.updatedAt)}`} onClick=${() => pane.go(`#/notes/${n.id}${r.blockId ? '?b=' + r.blockId : ''}`)} end=${html`<${IconBtn} n="check" label="這則寫完了" onClick=${(e) => { e.stopPropagation(); done(n); }} />`} />`)}</${List}>${list.length > show && html`<${Btn} block kind="plain" onClick=${() => more(show + 40)}>再看 ${list.length - show} 則</${Btn}>`}`}</${Page}>`;
}
function Spark({ pane }) {
  const all = store.all('note'), [n, again] = useState(0), pair = useMemo(() => pickPair(all, Math.random), [n]), [mine, setMine] = useState({}), [job, run, stop] = useJob();
  const qs = useMemo(() => pair && sparkQuestions(pair.map(nameOf), pair.map((x) => keywords(wordsOf(x), { top: 4 }).map((k) => k.word)), Math.random), [pair]), asked = job.state === 'done' && job.value?.n === n ? job.value.list : qs, why = whyNot(pair?.find((x) => whyNot(x)) || null);
  if (!pair) return html`<${Page} back=${back(pane)} title="靈感碰撞"><${Empty} art=${html`<${Chizu} state="think" size=${120} label="" />`} title="至少要有兩則筆記" text="寫下兩件不相干的事，這裡會幫它們湊在一起。" action=${html`<${Btn} onClick=${back(pane)}>回到筆記</${Btn}>`} /></${Page}>`;
  const ask = () => run(async (o) => { const r = await askModel(pair[0], '這是兩則不相干的筆記。想三個把它們碰在一起的問題，要具體、有點出乎意料、讓人想立刻寫下答案。每題一行，只輸出三行。', { ...o, text: pair.map((x) => `《${nameOf(x)}》\n${wordsOf(x).slice(0, 3000)}`).join('\n\n') }); return { n, list: r.split('\n').map((s) => s.replace(/^\s*(\d+[.、)]|[-*])\s*/, '').trim()).filter(Boolean).slice(0, 3) }; });
  const save = async () => { const blocks = [newBlock('paragraph', { content: pair.map((x) => `[[${nameOf(x)}]]`).join(' × ') }), ...asked.flatMap((q, i) => [newBlock('heading', { level: 2, content: q }), newBlock('paragraph', { content: mine[i] || '' })])], made = await createNote({ title: `${nameOf(pair[0])} × ${nameOf(pair[1])}`.slice(0, 80), blocks, tags: ['靈感'], links: pair.map((x) => ({ to: x.id, rel: '靈感來自' })) }, { label: '寫下靈感' }); pane.go('#/notes/' + made.id); };
  return html`<${Page} back=${back(pane)} title="靈感碰撞" actions=${html`<${Btn} icon="shuffle" size="s" onClick=${() => { again(n + 1); setMine({}); stop(); }}>換一對</${Btn}>`}><div class="ntai-spark"><div class="ntai-pair">${pair.map((x) => html`<${Card} key=${x.id} as="button" type="button" onClick=${() => pane.go('#/notes/' + x.id)}><${Icon} n=${iconOfNote(x)} /><b>${nameOf(x)}</b><p>${previewOf(x)}</p></${Card}>`)}<i aria-hidden="true">×</i></div>
    ${job.state === 'busy' ? html`<${Busy} s=${job} stop=${stop} text="芝芝在想問題…" />` : html`<ol>${asked.map((q, i) => html`<li key=${q}><p>${q}</p><${Input} value=${mine[i] || ''} onInput=${(v) => setMine({ ...mine, [i]: v })} placeholder="想到什麼就寫什麼" aria-label=${q} /></li>`)}</ol>`}<${Bad} s=${job} />
    <footer class="ntai-ft">${!why && html`<${Btn} class="t-ai" onClick=${ask}>請芝芝問別的</${Btn}>`}<${Btn} kind="primary" onClick=${save}>寫成一則筆記</${Btn}></footer></div></${Page}>`;
}
function Memories({ pane }) {
  const [day, setDay] = useState(today()), all = store.all('note'), groups = pastDays(day).map((d) => ({ ...d, list: all.filter((n) => dayOf(n) === d.date) })).filter((d) => d.list.length), old = useMemo(() => { const o = all.filter((n) => !n.sealed && n.excerpt && (Date.parse(nowISO()) - Date.parse(n.createdAt)) / 864e5 > 30); return o.length ? o[Math.floor(Math.random() * o.length)] : null; }, [day, all.length]);
  const card = (n) => html`<${Row} key=${n.id} icon=${iconOfNote(n)} title=${nameOf(n)} sub=${previewOf(n)} onClick=${() => pane.go('#/notes/' + n.id)} />`;
  return html`<${Page} back=${back(pane)} title="過去的今天" sub=${fmtDate(day, { week: false })}>${groups.map((g) => html`<section key=${g.date} class="ntai-mem"><header><b>${g.label}</b><small>${fmtDate(g.date, { year: true })}</small></header><${List}>${g.list.slice(0, 12).map(card)}</${List}></section>`)}
    ${!groups.length && html`<${Empty} small=${!!old} art=${html`<${Chizu} state="remind" size=${110} label="" />`} title="過去的今天沒有留下筆記" text=${old ? '先看看別天寫的這一則。' : '今天寫一則，明年的今天會在這裡遇到它。'} action=${html`<${Btn} onClick=${() => pane.go('#/notes?new=1')}>寫一則</${Btn}>`} />`}${old && html`<section class="ntai-mem"><header><b>隨手翻到</b><small>${fmtDate(old.createdAt, { year: true })}</small></header><${List}>${card(old)}</${List}></section>`}</${Page}>`;
}
function AskAll({ pane, query }) {
  const [q, setQ] = useState(query?.q || ''), [folder, setFolder] = useState(query?.folder || ''), [log, setLog] = useState([]), [job, run, stop] = useJob(), why = whyNot(null, 'extract');
  const go = async (text) => { const s = text.trim(); if (!s) return; setQ(''); const r = await run((o) => askNotes(s, { ...o, folderId: folder || undefined })); if (r) setLog((l) => [{ q: s, r, id: Date.now() }, ...l]); };
  useEffect(() => { if (query?.q) go(query.q); }, []);
  const save = async (x) => { const n = await createNote({ title: x.q.slice(0, 80), blocks: [...x.r.text.split(/\n+/).filter(Boolean).map((t) => newBlock('paragraph', { content: t.replace(/\s*\[\d+\]/g, '') })), newBlock('heading', { level: 2, content: '出處' }), ...[...new Set(x.r.sources.map((s) => s.title || nameOf(store.peek(s.noteId))))].map((t) => newBlock('bullet', { content: `[[${t}]]` }))] }, { label: '把回答存成筆記' }); pane.go('#/notes/' + n.id); };
  return html`<${Page} back=${back(pane)} title="問我的筆記"><div class="ntai-askall"><form onSubmit=${(e) => { e.preventDefault(); go(q); }}><${Input} value=${q} onInput=${setQ} auto icon="search" placeholder="例如：上次開會決定什麼時候交件？" aria-label="想問什麼" /><${Btn} kind="primary" type="submit" disabled=${!q.trim() || job.state === 'busy'}>問</${Btn}></form>
    <div class="ntai-scope"><${Select} size="s" label="範圍" value=${folder} onChange=${setFolder} options=${[{ v: '', label: '全部筆記', icon: 'files' }, ...folders().map((f) => ({ v: f.id, label: folderPath(f.id), icon: 'folder' }))]} />${why && html`<${Need} why=${why}>會先找出最接近的段落，不會幫你寫成答案。</${Need}>`}</div>
    ${job.state === 'busy' && html`<${Busy} s=${job} stop=${stop} text="在翻筆記…" />`}<${Bad} s=${job} />${log.map((x) => html`<${Answer} key=${x.id} q=${x.q} r=${x.r} open=${(s) => pane.go(`#/notes/${s.noteId}?b=${s.blockId}`)} more=${x.r.by === 'model' && html`<${Btn} size="s" kind="plain" icon="file-plus" onClick=${() => save(x)}>存成筆記</${Btn}>`} />`)}
    ${!log.length && job.state === 'idle' && html`<${Empty} small art=${html`<${Chizu} state="read" size=${120} label="" />`} title="翻遍全部筆記，附上是哪一段" text="上鎖的和設成不給看的不會被讀到。" />`}</div></${Page}>`;
}
const PAGES = { ask: AskAll, unfinished: Unfinished, spark: Spark, memories: Memories };
export default function More({ path, query = {} }) { const pane = usePane(), key = [].concat(typeof path === 'string' ? path.split('/') : path || []).find((x) => PAGES[x]) || 'ask'; return html`<${PAGES[key]} pane=${pane} query=${query} />`; }
export { menu };
