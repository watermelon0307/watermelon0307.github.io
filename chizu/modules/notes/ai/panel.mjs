// 筆記頁右邊「芝芝」那一格：上面是最常做的六件事，下面是其他的，最底下可以直接問。
import { html, useState, useEffect, useRef, useMemo } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { go } from '../../../core/router.mjs';
import { timeOf, localTz } from '../../../core/time.mjs';
import { zonedToISO } from '../../../cal/index.mjs';
import { similar } from '../../../core/search.mjs';
import { suggestTitle, suggestTags, summarize, classify, extractFacts, keywords } from '../../../text/index.mjs';
import { newBlock } from '../../../fmt/blocks.mjs';
import { mdToBlocks } from '../../../fmt/md.mjs';
import { Btn, IconBtn, Icon, Row, List, Seg, Chip, Check, DateField, Input, Area, Options, Toggle, Field, Empty, Spinner, Skeleton, EditText, menu, toast, copyText, useAsync, useTalk } from '../../../core/ui.mjs';
import { Chizu, ChizuFace } from '../../../mascot/index.mjs';
import { nameOf, plain, iconOfNote, noteFields, createNote, folders, folderPath, homeOf, wordsOf } from '../data.mjs';
import { linksIn, backlinksOf } from '../links.mjs';
import { joined, outlineOf, outlineRows, headed, blockOfQuote, checkNote } from './logic.mjs';
import { whyNot, ready, askModel, askLong, plainError } from './engine.mjs';
import { EDITS } from './jobs.mjs';
import { findTasks, askTasks, addTasks, findEvents, askEvents, addEvents, findCards, askCards, addCards } from './extract.mjs';
import { askNote } from './ask.mjs';
import { useJob, Need, Busy, Bad, scopeOf, review, jump } from './parts.mjs';
import { recipes, editRecipe, runRecipe, STEPS } from './recipes.mjs';
import { Answer } from './answer.mjs';

const MAIN = [['summary', '摘要', 'list-collapse'], ['tidy', '整理', 'wand-sparkles'], ['rewrite', '改寫', 'pen-line'], ['next', '續寫', 'text-cursor-input'], ['tasks', '待辦', 'list-checks'], ['events', '日程', 'calendar-plus']];
const REST = [['寫', [['translate', '翻譯', 'languages'], ['proof', '校對', 'spell-check'], ['drafts', '平行草稿', 'columns-2']]],
  ['整理', [['title', '取標題', 'heading'], ['outline', '排大綱', 'list-tree'], ['tags', '分類與標籤', 'tags'], ['mind', '變成心智圖', 'network'], ['cards', '做成記憶卡', 'layers'], ['quiz', '考考自己', 'circle-help'], ['plan', '變成待辦', 'circle-check']]],
  ['看看', [['related', '相關的筆記', 'link'], ['terms', '名詞解釋', 'book-open'], ['check', '筆記體檢', 'stethoscope'], ['compare', '比較版本', 'git-compare'], ['trail', '怎麼寫成的', 'footprints']]]];
const NAME = Object.fromEntries([...MAIN, ...REST.flatMap(([, l]) => l)].map(([k, n]) => [k, n]));
const POP = { drafts: (id, api) => import('./drafts.mjs').then((m) => m.openDrafts(id, null, api)), quiz: (id, api) => import('./study.mjs').then((m) => m.openQuiz(id, api)), plan: (id) => import('./plan.mjs').then((m) => m.openPlan(id)), compare: (id) => import('./compare.mjs').then((m) => m.openCompare(id)), trail: (id) => import('./trail.mjs').then((m) => m.openTrail(id)) };
const Here = ({ ai }) => html`<small class="ntai-by">${ai ? '芝芝寫的，可能有錯' : '在這台裝置上整理的'}</small>`;
const auto = (fn) => { useEffect(() => { fn(); }, []); };

// ---------- 摘要 ----------
function Summary({ id, note }) {
  const [mode, setMode] = useState('p'), [job, run, stop] = useJob(), why = whyNot(note), text = joined(note.blocks).text;
  const go = (m) => run(async (o) => { if (ready(note)) return { ai: true, text: await askLong(note, { one: '用一句話說這則筆記在講什麼。', p: '用一段話（三到五句）摘要這則筆記。', list: '列出這則筆記最重要的三到六點，每點一句，用「- 」開頭。' }[m], { ...o }) }; const r = summarize(text, { mode: m === 'list' ? 'points' : m === 'p' ? 'detail' : 'short', ...(m === 'one' && { max: 1 }) }); return { short: r.needed === false, text: m === 'list' ? r.points.map((p) => '- ' + p).join('\n') : r.text }; });
  auto(() => go(mode)); const v = job.value, lines = (v?.text || '').split('\n').filter((s) => s.trim());
  const put = () => { const b = newBlock('callout', { content: '**摘要**\n' + v.text.replace(/^- /gm, '・'), tone: 'info' }); store.update(id, noteFields({ blocks: [b, ...(store.peek(id).blocks || [])] }), { label: '放進摘要' }); toast('放在筆記最前面了', { undo: true }); };
  return html`<${Seg} block size="s" value=${mode} onChange=${(m) => { setMode(m); go(m); }} options=${[{ v: 'one', label: '一句' }, { v: 'p', label: '一段' }, { v: 'list', label: '重點' }]} />
    ${job.state === 'busy' && html`<${Busy} s=${job} stop=${stop} text="在讀這則筆記…" />`}<${Bad} s=${job} again=${() => go(mode)} />
    ${job.state === 'done' && (lines.length ? html`<div class="ntai-out">${lines.map((s, i) => html`<p key=${i} class=${/^[-・]/.test(s) ? 'is-li' : ''}>${plain(s.replace(/^[-・]\s*/, ''))}</p>`)}</div><${Here} ai=${v.ai} />${!v.ai && html`<${Need} why=${why}>想要重新寫過的摘要，</${Need}>`}<footer class="ntai-ft"><${Btn} kind="plain" icon="copy" onClick=${() => copyText(v.text)}>複製</${Btn}><${Btn} kind="primary" onClick=${put}>放進筆記</${Btn}></footer>` : html`<${Empty} small icon="list-collapse" title="內容還太少" text="寫個幾句，再來整理重點。" />`)}`;
}
// ---------- 會改內容的：先選、再跑、看過差異才換上去 ----------
const TONES = [{ v: 'same', label: '不變' }, { v: 'natural', label: '更自然' }, { v: 'formal', label: '更正式' }, { v: 'lively', label: '更活潑' }, { v: 'plain', label: '更白話' }], LANGS = ['英文', '日文', '韓文', '繁體中文', '簡體中文', '越南文', '法文', '西班牙文'];
function EditJob({ id, note, api, kind }) {
  const def = EDITS[kind], [o, setO] = useState({ tone: 'natural', size: kind === 'next' ? 'one' : 'same', to: '英文', pair: false, more: '' }), put = (p) => setO((x) => ({ ...x, ...p })), [job, run, stop] = useJob(), why = whyNot(note), [sel] = useState(() => scopeOf(id, api)), empty = !joined(sel.blocks).text;
  const start = async () => { const { ids, blocks } = sel.ids ? { ...sel, blocks: store.peek(id).blocks.filter((b) => sel.ids.includes(b.id)) } : { ids: null, blocks: store.peek(id).blocks }; const after = await run((opts) => def.run(note, blocks, o, opts)); if (after) await review(id, { label: def.name, ids, before: blocks, after, add: def.add }).catch((e) => toast(plainError(e), { tone: 'bad' })); };
  if (empty) return html`<${Empty} small icon="file-text" title="還沒有內容" text="先寫一點，芝芝才有東西可以${def.doing}。" />`;
  if (job.state === 'busy') return html`<${Busy} s=${job} stop=${stop} text=${`在${def.doing}…`} />`;
  return html`<p class="ntai-scope-l"><${Icon} n=${sel.ids ? 'text-select' : 'file-text'} />${sel.ids ? `選起來的 ${sel.ids.length} 段` : '整則筆記'}</p>
    ${kind === 'rewrite' && html`<${Field} label="語氣"><${Options} cols=${3} value=${o.tone} onChange=${(tone) => put({ tone })} options=${TONES} /></${Field}><${Field} label="長短"><${Seg} block size="s" value=${o.size} onChange=${(size) => put({ size })} options=${[{ v: 'short', label: '短一點' }, { v: 'same', label: '差不多' }, { v: 'long', label: '長一點' }]} /></${Field}>`}
    ${kind === 'next' && html`<${Field} label="寫多少"><${Seg} block size="s" value=${o.size} onChange=${(size) => put({ size })} options=${[{ v: 'one', label: '一段' }, { v: 'few', label: '三四段' }, { v: 'end', label: '寫到完' }]} /></${Field}>`}
    ${kind === 'translate' && html`<${Field} label="翻成"><div class="ntai-tips">${LANGS.map((l) => html`<${Chip} key=${l} on=${o.to === l} onClick=${() => put({ to: l })}>${l}</${Chip}>`)}</div></${Field}><${Field} row label="原文留著對照"><${Toggle} on=${o.pair} onChange=${(pair) => put({ pair })} label="原文留著對照" /></${Field}>`}
    ${['rewrite', 'next'].includes(kind) && html`<${Field} label=${kind === 'next' ? '接下來想寫什麼' : '還有什麼要求'}><${Area} rows=${2} value=${o.more} onInput=${(more) => put({ more })} placeholder="可以不填" aria-label="要求" /></${Field}>`}
    <${Bad} s=${job} />${why && (def.local && !why.hard ? html`<${Need} why=${{ ...why, text: def.local }} />` : html`<${Need} why=${why} />`)}
    <footer class="ntai-ft"><${Btn} kind="primary" block disabled=${!!why && (why.hard || !def.local)} onClick=${start}>${kind === 'next' ? '接著寫' : `開始${def.doing}`}</${Btn}></footer><small class="ntai-by">會先給你看改了哪裡，接受的才換上去</small>`;
}
// ---------- 抽出待辦、日程、記憶卡 ----------
const PICK = {
  tasks: { find: findTasks, ask: askTasks, add: addTasks, unit: '件待辦', none: '這則筆記裡沒看到要做的事', ok: (n) => `加了 ${n} 件待辦，筆記裡那幾行會跟著它`, to: '#/tasks', icon: 'list-checks' },
  events: { find: findEvents, ask: askEvents, add: addEvents, unit: '個日程', none: '沒看到有日期的活動', ok: (n) => `加了 ${n} 個日程，改日期時筆記會跟著改`, to: '#/calendar', icon: 'calendar-plus' },
  cards: { find: findCards, ask: askCards, add: addCards, unit: '張記憶卡', none: '還找不到適合做成卡片的內容', ok: (n) => `做好 ${n} 張記憶卡`, to: '#/cards', icon: 'layers' }
};
// 「12/30 下午三點開會」排好的是哪天做、幾點做，不是期限；改日期時時間留著
const clockOf = (x) => x.start || x.dueTime || (!x.due && x.more?.plannedAt ? timeOf(x.more.plannedAt) : null), movePlan = (m, d) => ({ ...m, start: d, plannedAt: d && m.plannedAt ? zonedToISO(d, timeOf(m.plannedAt), localTz()) : null });
function Pick({ id, note, api, kind, back }) {
  const P = PICK[kind], [list, set] = useState(null), [off, setOff] = useState(() => new Set()), [job, run, stop] = useJob(), why = whyNot(note, 'extract');
  auto(async () => { const l = (await P.find(note, note.blocks || []).catch((e) => { console.error(e); return []; })).map((x, i) => ({ ...x, key: i })); set(l); if (!why) { const more = await run((o) => P.ask(note, note.blocks, l, o)); if (more?.length) set((old) => [...old, ...more.map((x, i) => ({ ...x, key: 'a' + i }))]); } });
  const put = (k, p) => set(list.map((x) => (x.key === k ? { ...x, ...p } : x))), flip = (k) => setOff((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; }), picks = (list || []).filter((x) => !off.has(x.key));
  const save = async () => { try { await P.add(id, picks); toast(P.ok(picks.length), { undo: true, action: { label: '看看', run: () => go(P.to) } }); back(); } catch (e) { toast(plainError(e), { tone: 'bad' }); } };
  if (!list) return html`<${Skeleton} lines=${5} />`;
  return html`${list.length > 0 && html`<div class="ntai-picks">${list.map((x) => html`<div key=${x.key} class=${off.has(x.key) ? 'is-off' : ''}><${Check} on=${!off.has(x.key)} onChange=${() => flip(x.key)} label=${`要加入：${x.title || x.front}`} /><div>${kind === 'cards' ? html`<${EditText} value=${x.front} onSave=${(front) => put(x.key, { front })} multiline /><small><${EditText} value=${x.back} onSave=${(b) => put(x.key, { back: b })} multiline /></small>` : html`<${EditText} value=${x.title} onSave=${(title) => put(x.key, { title })} multiline /><span class="ntai-when"><${DateField} size="s" value=${kind === 'tasks' ? x.due || x.more?.start : x.date} clear=${kind === 'tasks'} placeholder="沒有期限" onChange=${(d) => put(x.key, kind !== 'tasks' ? { date: d } : x.due || !x.more?.start ? { due: d } : { more: movePlan(x.more, d) })} />${clockOf(x) && html`<em>${clockOf(x)}</em>`}${x.assignee && html`<em>${x.assignee}</em>`}</span>`}</div>${x.blockId && api && html`<${IconBtn} n="locate" size="s" label="看原文" onClick=${() => jump(id, x.blockId, api)} />`}</div>`)}</div>`}
    ${job.state === 'busy' && html`<${Busy} s=${{}} stop=${stop} text="芝芝再找找看…" />`}${!list.length && job.state !== 'busy' && html`<${Empty} small icon=${P.icon} title=${P.none} text=${why ? '' : '換個說法寫清楚一點，再找一次。'} />`}<${Bad} s=${job} />
    ${why && html`<${Need} why=${why}>沒有明講的找不出來，</${Need}>`}${list.length > 0 && html`<footer class="ntai-ft"><${Btn} kind="primary" block disabled=${!picks.length} onClick=${save}>加入 ${picks.length} ${P.unit}</${Btn}></footer>`}`;
}
// ---------- 標題、分類 ----------
function Title({ id, note }) {
  const [job, run, stop] = useJob(), why = whyNot(note), text = joined(note.blocks).text, first = useMemo(() => [...new Set([suggestTitle(text), ...(note.blocks || []).filter((b) => b.type === 'heading').slice(0, 2).map((b) => plain(b.content)), keywords(text, { top: 3 }).map((k) => k.word).join('、')])].filter((t) => t && t !== note.title).slice(0, 4), []);
  auto(() => { if (!why && text) run(async (o) => (await askModel(note, '替這則筆記想五個標題：最短說重點、長度不超過 18 個字、五個角度不一樣。一行一個，不要編號。', o)).split('\n').map((s) => s.replace(/^[\s\d.、\-*]+/, '').trim()).filter(Boolean).slice(0, 5)); });
  const use = (title) => { store.update(id, { title }, { label: '換標題' }); toast('換好了', { undo: true }); }, list = [...(job.value || []), ...first];
  return html`${job.state === 'busy' && html`<${Busy} s=${{}} stop=${stop} text="在想標題…" />`}<${Bad} s=${job} />${list.length ? html`<${List}>${list.map((t) => html`<${Row} key=${t} title=${t} on=${t === note.title} end=${t === note.title && html`<${Icon} n="check" />`} onClick=${() => use(t)} />`)}</${List}>` : job.state !== 'busy' && html`<${Empty} small icon="heading" title="內容還太少" text="寫幾句再來取標題。" />`}${why && html`<${Need} why=${why}>想要更多不同角度的，</${Need}>`}`;
}
// 大綱：可以改字、縮排、拿掉，再放進筆記或替每一段加上小標題
function Outline({ id, note, back }) {
  const text = joined(note.blocks).text, keyed = (l) => l.map((r, i) => ({ ...r, key: Date.now() + i })), [rows, set] = useState(null), [job, run, stop] = useJob(), why = whyNot(note);
  const ask = async () => { const r = await run(async (o) => { const l = await askModel(note, '替這則筆記排一份大綱：照原文順序，最多三層，每個標題 4 到 16 個字，全部不超過 20 個。每個標題附上它管的那一段開頭十幾個字，照抄原文。輸出 JSON：[{"level":1,"text":"標題","quote":"原文開頭"}]。', { ...o, json: true, use: 'extract' }); return (Array.isArray(l) ? l : l.outline || []).filter((x) => x?.text).map((x) => { const b = blockOfQuote(note.blocks, x.quote || ''); return { text: String(x.text).slice(0, 40), level: Math.max(0, Math.min(2, (+x.level || 1) - 1)), blockId: b?.id, made: !!b && b.type !== 'heading' && !(note.blocks || []).some((h) => h.type === 'heading' && plain(h.content || '') === x.text) }; }); }); if (r?.length) set(keyed(r)); };
  auto(async () => { const tasks = await findTasks(note, note.blocks || []).catch(() => []); set(keyed(outlineRows(note.blocks || [], tasks))); if (!why && text.length > 80) ask(); });
  if (!rows) return html`<${Skeleton} lines=${5} />`; if (!rows.length) return html`<${Empty} small icon="list-tree" title="內容還太少" text="寫個幾段，再來排大綱。" />`;
  const put = (k, p) => set(rows.map((r) => (r.key === k ? { ...r, ...p } : r))), level = (r) => [{ label: '往右縮一層', icon: 'indent-increase', disabled: r.level > 1, run: () => put(r.key, { level: r.level + 1 }) }, { label: '往左退一層', icon: 'indent-decrease', disabled: !r.level, run: () => put(r.key, { level: r.level - 1 }) }, { label: '拿掉', icon: 'x', run: () => set(rows.filter((x) => x.key !== r.key)) }];
  const top = () => { store.update(id, noteFields({ blocks: [newBlock('heading', { level: 2, content: '大綱' }), ...rows.map((r) => newBlock('bullet', { content: r.text, indent: r.level })), ...(store.peek(id).blocks || [])] }), { label: '放進大綱' }); toast('放在筆記最前面了', { undo: true }); back(); };
  const split = async () => { const before = store.peek(id).blocks || []; if (await review(id, { label: '加上小標題', before, after: headed(before, rows) }).catch((e) => toast(plainError(e), { tone: 'bad' }))) back(); }, can = headed(note.blocks || [], rows).length > (note.blocks || []).length;
  return html`<div class="ntai-ol">${rows.map((r) => html`<div key=${r.key} class=${r.level ? '' : 'is-top'} style=${{ '--lv': r.level }}><i /><${EditText} value=${r.text} onSave=${(t) => put(r.key, { text: t })} /><${IconBtn} n="ellipsis" size="s" label=${`調整「${r.text}」`} onClick=${(e) => menu(e.currentTarget, level(r))} /></div>`)}</div>
    ${job.state === 'busy' ? html`<${Busy} s=${{}} stop=${stop} text="芝芝在想怎麼分段…" />` : html`<${Here} ai=${job.state === 'done'} />`}<${Bad} s=${job} again=${ask} />${why && html`<${Need} why=${why}>想要重新想過的標題，</${Need}>`}
    <footer class="ntai-ft"><${Btn} kind="plain" icon="copy" onClick=${() => copyText(rows.map((r) => '  '.repeat(r.level) + '- ' + r.text).join('\n'))}>複製</${Btn}><${Btn} kind=${can ? 'soft' : 'primary'} onClick=${top}>放在最前面</${Btn}>${can && html`<${Btn} kind="primary" onClick=${split}>加上小標題</${Btn}>`}</footer>`;
}
function Tags({ id, note, back }) {
  const text = joined(note.blocks).text, all = store.all('note'), known = [...new Set(all.flatMap((n) => n.tags || []))], [mine, setMine] = useState(() => new Set(note.tags || [])), [to, setTo] = useState(homeOf(note)), [job, run] = useJob(), why = whyNot(note, 'extract');
  const tips = useMemo(() => suggestTags(text, { existing: known }).slice(0, 8).map((t) => t.tag), []), places = useMemo(() => { const c = folders().map((f) => ({ id: f.id, name: f.title, samples: all.filter((n) => n.folderId === f.id && n.id !== id).slice(0, 12).map((n) => `${n.title} ${n.excerpt || ''}`) })); return classify(text, c).slice(0, 3); }, []);
  auto(() => { if (!why && text) run(async (o) => { const r = await askModel(note, `替這則筆記選三到五個標籤，優先從既有的挑：${known.slice(0, 60).join('、') || '（還沒有）'}。輸出 JSON 陣列，例如 ["會議","設計"]。`, { ...o, json: true, use: 'extract' }); return (Array.isArray(r) ? r : r.tags || []).map((t) => String(t).replace(/^#/, '').trim()).filter(Boolean).slice(0, 6); }); });
  const list = [...new Set([...(note.tags || []), ...(job.value || []), ...tips])], flip = (t) => setMine((s) => { const n = new Set(s); n.has(t) ? n.delete(t) : n.add(t); return n; }), same = to === homeOf(note) && mine.size === (note.tags || []).length && (note.tags || []).every((t) => mine.has(t));
  const save = () => { store.update(id, { tags: [...mine], folderId: to }, { label: '分類' }); toast('分好了', { undo: true }); back(); };
  return html`<${Field} label="標籤">${list.length ? html`<div class="ntai-tips">${list.map((t) => html`<${Chip} key=${t} on=${mine.has(t)} onClick=${() => flip(t)}>${t}</${Chip}>`)}${job.state === 'busy' && html`<${Spinner} />`}</div>` : html`<p class="ntai-by">內容還太少，看不出主題</p>`}</${Field}>
    <${Field} label="放在哪裡"><div class="ntai-tips"><${Chip} icon=${to ? 'folder' : 'inbox'} on=${to === homeOf(note)} onClick=${() => setTo(homeOf(note))}>${folderPath(homeOf(note))}</${Chip}>${places.filter((p) => p.id !== homeOf(note)).map((p) => html`<${Chip} key=${p.id} icon="folder" on=${to === p.id} onClick=${() => setTo(p.id)}>${folderPath(p.id)}</${Chip}>`)}</div></${Field}><footer class="ntai-ft"><${Btn} kind="primary" block disabled=${same} onClick=${save}>套用</${Btn}></footer>`;
}
// ---------- 相關、心智圖、名詞、體檢 ----------
function Related({ id, note }) {
  const [list, bad] = useAsync(() => similar(id, 10).then((l) => l.filter((r) => r.object?.kind === 'note' && !r.object.sealed)), [id]), linked = new Set([...(note.links || []).map((l) => l.to), ...linksIn(note).map((l) => l.id).filter(Boolean)]), names = new Set(linksIn(note).map((l) => l.to)), mine = useMemo(() => new Set(keywords(wordsOf(note), { top: 24 }).map((k) => k.word)), [note]);
  const why = (n) => { const w = keywords(wordsOf(n), { top: 24 }).map((k) => k.word).filter((x) => mine.has(x)).slice(0, 3); return w.length ? '都提到 ' + w.join('、') : '內容相近'; }, on = (n) => linked.has(n.id) || names.has((n.title || '').toLowerCase());
  const join = (n) => { store.tx('連到相關的筆記', () => { store.link(id, n.id, '相關'); store.update(id, noteFields({ blocks: [...(store.peek(id).blocks || []), newBlock('bullet', { content: `[[${nameOf(n)}]]` })] })); }); toast(`已連到「${nameOf(n)}」`, { undo: true }); };
  if (!list && !bad) return html`<${Skeleton} lines=${5} />`;
  return list?.length ? html`<${List}>${list.map(({ object: n }) => html`<${Row} key=${n.id} icon=${iconOfNote(n)} title=${nameOf(n)} sub=${why(n)} onClick=${() => go('#/notes/' + n.id)} end=${on(n) ? html`<span class="ntai-by">連過了</span>` : html`<${IconBtn} n="link" label=${`連到「${nameOf(n)}」`} onClick=${(e) => { e.stopPropagation(); join(n); }} />`} />`)}</${List}>` : html`<${Empty} small icon="link" title="沒有內容相近的筆記" text="多寫幾則同樣主題的，這裡就會出現。" />`;
}
function Mind({ id, note, back }) {
  const [text, set] = useState(() => outlineOf(nameOf(note), note.blocks)), [svg] = useAsync(async () => { const { mindToSvg } = await import('../../../graph/mind.mjs'); return mindToSvg(text, { structure: 'right' }); }, [text]), [job, run, stop] = useJob(), why = whyNot(note), n = text.split('\n').length;
  const ask = async () => { const r = await run((o) => askLong(note, '把這則筆記整理成心智圖的大綱：第一行是中心主題，往下用兩個空白縮排分層，最多三層，每個節點不超過 14 個字。只輸出大綱。', o)); if (r) set(r.replace(/\t/g, '  ').replace(/^(\s*)[-*]\s+/gm, '$1')); }, block = () => mdToBlocks('```mindmap\n' + text + '\n```').blocks;
  const make = async () => { const m = await createNote({ type: 'mindmap', title: `${nameOf(note)} 心智圖`, blocks: block(), folderId: homeOf(note), links: [{ to: id, rel: '來自' }] }, { label: '變成心智圖' }); toast('做好了', { undo: true }); go('#/notes/' + m.id); };
  const put = () => { store.update(id, noteFields({ blocks: [...(store.peek(id).blocks || []), ...block()] }), { label: '放進心智圖' }); toast('放在筆記最後面了', { undo: true }); back(); };
  if (n < 3 && job.state === 'idle') return html`<${Empty} small icon="network" title="還排不出層次" text="加幾個小標題或項目清單，或請芝芝看內容整理。" action=${why ? null : html`<${Btn} class="t-ai" onClick=${ask}>請芝芝整理</${Btn}>`} />`;
  return html`<div class="ntai-map">${svg ? html`<img src=${'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)} alt="心智圖預覽" />` : html`<${Spinner} />`}</div>${job.state === 'busy' ? html`<${Busy} s=${job} stop=${stop} />` : !why && html`<${Btn} size="s" class="t-ai" onClick=${ask}>請芝芝重新分層</${Btn}>`}<${Bad} s=${job} /><footer class="ntai-ft"><${Btn} kind="plain" onClick=${put}>放進這則</${Btn}><${Btn} kind="primary" onClick=${make}>開成新筆記</${Btn}></footer>`;
}
function Terms({ id, note, api }) {
  const text = joined(note.blocks), facts = useMemo(() => extractFacts(text.text).map((f) => ({ term: f.term, say: f.definition })), []), [job, run, stop] = useJob(), why = whyNot(note);
  auto(() => { if (!why && text.text) run(async (o) => { const r = await askModel(note, '挑出這則筆記裡一般人可能看不懂的詞，最多八個，各用一兩句白話解釋；筆記裡有解釋就照筆記的意思。輸出 JSON：[{"term":"","say":""}]', { ...o, json: true, use: 'extract' }); return (Array.isArray(r) ? r : r.terms || []).filter((x) => x.term && x.say); }); });
  const list = job.value?.length ? job.value : facts, put = () => { store.update(id, noteFields({ blocks: [...(store.peek(id).blocks || []), newBlock('heading', { level: 2, content: '名詞' }), ...list.map((x) => newBlock('bullet', { content: `**${x.term}**：${x.say}` }))] }), { label: '放進名詞解釋' }); toast('放在筆記最後面了', { undo: true }); };
  return html`${job.state === 'busy' && html`<${Busy} s=${{}} stop=${stop} text="在找看不懂的詞…" />`}${list.length ? html`<dl class="ntai-terms">${list.map((x) => html`<div key=${x.term}><dt>${x.term}</dt><dd>${x.say}</dd></div>`)}</dl><${Here} ai=${!!job.value?.length} /><footer class="ntai-ft"><${Btn} onClick=${put}>放進筆記</${Btn}></footer>` : job.state !== 'busy' && html`<${Empty} small icon="book-open" title="沒有看到需要解釋的詞" />`}<${Bad} s=${job} />${why && html`<${Need} why=${why}>這裡只列出筆記自己解釋過的，</${Need}>`}`;
}
function CheckUp({ id, note, api, open }) {
  const [near] = useAsync(() => similar(id, 3).then((l) => l.filter((r) => r.object?.kind === 'note')), [id]), [job, run, stop] = useJob(), why = whyNot(note), back = backlinksOf(id), out = linksIn(note), lost = out.filter((l) => l.to && !store.all('note').some((n) => (n.title || '').trim().toLowerCase() === l.to));
  const list = checkNote(note, note.blocks || [], { broken: lost.map((l) => ({ text: l.name, blockId: l.at })), alone: !back.length && !out.length && !(note.links || []).length && !(note.tags || []).length, now: new Date().toISOString() });
  const dupes = (near || []).filter((r) => { const a = joined(note.blocks).text, b = joined(r.object.blocks).text; if (a.length < 40 || b.length < 40) return false; const A = new Set(a.match(/[\s\S]{1,4}/g)), B = b.match(/[\s\S]{1,4}/g); return a === b || B.filter((x) => A.has(x)).length / Math.max(A.size, B.length) > .7; }).map((r) => ({ id: 'dup:' + r.id, tone: 'warn', title: `和「${nameOf(r.object)}」幾乎一樣`, to: r.object.id }));
  const all = [...list, ...dupes], ask = () => run(async (o) => { const r = await askModel(note, '幫忙檢查這則筆記：前後矛盾、沒有根據的說法、缺了關鍵資訊的地方。最多六點，只列真的有問題的。輸出 JSON：[{"say":"問題是什麼，一句話","quote":"原文裡的那一句"}]。沒有問題就輸出 []。', { ...o, json: true, use: 'extract' }); return (Array.isArray(r) ? r : []).filter((x) => x.say).map((x, i) => ({ id: 'ai' + i, tone: 'info', title: x.say, blockId: blockOfQuote(note.blocks, x.quote)?.id })); });
  const fix = (x) => (x.id === 'title' ? () => open('title') : x.id === 'alone' ? () => open('related') : x.id === 'long' || x.id === 'nohead' ? () => open('tidy') : x.target ? async () => { await createNote({ title: x.target, stub: true, links: [{ to: id, rel: '來自' }] }, { label: '開一則空的筆記' }); toast(`開好「${x.target}」了`, { undo: true }); } : null), say = { title: '取一個', alone: '找相關的', long: '整理', nohead: '整理' };
  const row = (x) => html`<div key=${x.id} class=${'ntai-issue is-' + x.tone}><i /><div><b>${x.title}</b>${x.sub && html`<small>${x.sub}</small>`}</div>${fix(x) && html`<${Btn} size="s" onClick=${fix(x)}>${x.target ? '建立' : say[x.id]}</${Btn}>`}${(x.blockId || x.to) && html`<${IconBtn} n="arrow-up-right" size="s" label="去看" onClick=${() => (x.to ? go('#/notes/' + x.to) : jump(id, x.blockId, api))} />`}</div>`;
  return html`${all.length ? html`<div class="ntai-issues">${all.map(row)}</div>` : html`<${Empty} small art=${html`<${Chizu} state="happy" size=${96} label="" />`} title="看起來都好" text="有標題、連結都在，也沒有重複的段落。" />`}
    ${job.state === 'done' && html`<div class="ntai-issues is-ai">${job.value.length ? job.value.map(row) : html`<p class="ntai-by">芝芝也沒看到矛盾或缺漏</p>`}</div>`}${job.state === 'busy' ? html`<${Busy} s=${{}} stop=${stop} text="在讀內容…" />` : job.state !== 'done' && (why ? html`<${Need} why=${why}>要檢查有沒有矛盾、缺了什麼，</${Need}>` : html`<${Btn} class="t-ai" block onClick=${ask}>請芝芝看內容有沒有矛盾</${Btn}>`)}<${Bad} s=${job} />`;
}

const VIEWS = { summary: Summary, tidy: EditJob, rewrite: EditJob, next: EditJob, translate: EditJob, proof: EditJob, tasks: Pick, events: Pick, cards: Pick, title: Title, outline: Outline, tags: Tags, related: Related, mind: Mind, terms: Terms, check: CheckUp };
function Home({ id, note, api, open }) {
  const [busy, setBusy] = useState(null), own = recipes(), many = own.some((r) => r.steps.length > 1);
  const run = async (r) => { setBusy({ id: r.id }); try { await runRecipe(id, r, { api, onStep: (n, all) => setBusy({ id: r.id, n, all }) }); } catch (e) { toast(plainError(e), { tone: 'bad' }); } finally { setBusy(null); } };
  const tap = (k) => (POP[k] ? POP[k](id, api) : open(k));
  return html`<div class="ntai-main">${MAIN.map(([k, n, ic]) => html`<button type="button" key=${k} onClick=${() => tap(k)}><${Icon} n=${ic} />${n}</button>`)}</div>
    ${REST.map(([t, l]) => html`<section key=${t} class="ntai-sec"><h3>${t}</h3><div>${l.map(([k, n, ic]) => html`<button type="button" key=${k} onClick=${() => tap(k)}><${Icon} n=${ic} />${n}</button>`)}</div></section>`)}
    <section class="ntai-sec"><h3>${many ? '一鍵做好幾件' : '我的指令'}</h3><div>${own.map((r) => html`<span key=${r.id} class="ntai-own"><button type="button" disabled=${!!busy} title=${r.steps.map((s) => STEPS[s.do]?.name).join(' → ')} onClick=${() => run(r)}>${busy?.id === r.id ? html`<${Spinner} />` : html`<${Icon} n=${r.icon} />`}<b>${r.name}</b><small>${busy?.id === r.id && busy.all ? `${busy.n} / ${busy.all}` : r.steps.map((s) => (s.do === 'prompt' ? s.text : STEPS[s.do]?.name)).join('、')}</small></button><${IconBtn} n="pencil" size="s" label=${`改「${r.name}」`} onClick=${() => editRecipe(r)} /></span>`)}<button type="button" class="is-add" onClick=${() => editRecipe()}><${Icon} n="plus" />新的指令</button></div></section>`;
}
function Talk({ id, note, log, api, job, stop }) { return html`<div class="ntai-talk">${log.map((x) => html`<${Answer} key=${x.id} single q=${x.q} r=${x.r} open=${(s) => jump(id, s.blockId, api)} />`)}${job.state === 'busy' && html`<${Busy} s=${job} stop=${stop} text="在找答案…" />`}<${Bad} s=${job} />${log.at(-1)?.r.why && html`<${Need} why=${log.at(-1).r.why}>想直接得到答案，</${Need}>`}</div>`; }

// own：自己開的面板。放在筆記頁右邊那一格時，那裡已經有「芝芝」分頁和關閉鈕，這裡就不再放一次
export function AiPanel({ id, api, close, start, own }) {
  const note = store.get(id), [view, open] = useState(start && VIEWS[start] ? start : null), [log, setLog] = useState([]), [q, setQ] = useState(''), [job, run, stop] = useJob(), body = useRef(), talk = useTalk({ value: q, set: setQ, who: 'notes-ask' });
  useEffect(() => { open(start && VIEWS[start] ? start : null); setLog([]); if (start && POP[start]) POP[start](id, api); }, [id, start]); useEffect(() => { if (body.current) body.current.scrollTop = view === 'talk' ? 1e6 : 0; }, [view, log.length, job.state]);
  if (!note) return null;
  const ask = async () => { const s = (await talk.done?.() ?? q).trim(); if (!s) return; setQ(''); open('talk'); const r = await run((o) => askNote(note, note.blocks || [], s, { ...o, history: log.map((x) => ({ q: x.q, a: x.r.text })) })); if (r) setLog((l) => [...l, { q: s, r, id: Date.now() }]); };
  const V = VIEWS[view], shut = note.sealed;
  return html`<aside class=${'ntai' + (view || own ? '' : ' is-flat')} aria-label="芝芝">
    ${(view || own) && html`<header>${view ? html`<${IconBtn} n="arrow-left" label="回上一層" onClick=${() => { stop(); open(null); }} /><h2>${view === 'talk' ? '問這則筆記' : NAME[view]}</h2>` : html`<${ChizuFace} size=${28} mood=${job.state === 'busy' ? 'think' : 'idle'} /><h2>芝芝</h2>`}${own && html`<${IconBtn} n="x" label="關起來" onClick=${close} />`}</header>`}
    <div class="ntai-b" ref=${body}>${shut ? html`<${Empty} small icon="lock" title="這則筆記上了鎖" text="先打開，芝芝才看得到內容。" />` : view === 'talk' ? html`<${Talk} ...${{ id, note, log, api, job, stop }} />` : V ? html`<${V} key=${view + id} id=${id} note=${note} api=${api} kind=${view} back=${() => open(null)} open=${open} />` : html`<${Home} ...${{ id, note, api, open }} />`}</div>
    ${!shut && (!view || view === 'talk') && html`<form class="ntai-f" onSubmit=${(e) => { e.preventDefault(); ask(); }}><${Input} value=${q} onInput=${setQ} placeholder="問這則筆記" aria-label="問這則筆記" />${talk.can && !q && html`<${IconBtn} n="mic" label=${talk.on ? '停止聽寫' : '用說的'} on=${talk.on || undefined} class=${talk.on ? 'is-live' : ''} onClick=${talk.toggle} />`}<${IconBtn} n="arrow-up" kind="soft" type="submit" label="問" disabled=${!q.trim() || job.state === 'busy'} /></form>`}</aside>`;
}
