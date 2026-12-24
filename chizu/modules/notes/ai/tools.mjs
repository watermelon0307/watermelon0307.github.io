// 給芝芝與自動化用的助手工具。開機就載入，所以重的東西都在 run 裡才載。
import { store } from '../../../core/store.mjs';
import { titleOf } from '../../../core/registry.mjs';
const REF = { type: 'string', description: '筆記的名稱或編號' }, need = (props, required = ['note']) => ({ type: 'object', properties: props, required });
const NO_NOTE = '這則筆記', hear = (tool) => async (t, ctx) => (await import('../say.mjs')).say[tool](t, ctx), called = (ref) => { const o = store.peek(ref); return o ? titleOf(o) : ref; };
const data = () => import('../data.mjs'), said = (r) => r.sources.map((s) => ({ note: s.noteId, title: s.title, block: s.blockId, text: s.text.slice(0, 300) }));
if (typeof window !== 'undefined') (window.requestIdleCallback || ((f) => setTimeout(f, 2500)))(() => import('./sync.mjs').then((m) => m.startSync()));   // 日程改期時，沒打開的筆記也要跟著改

/** 看內容建議標籤與資料夾；已經有資料夾的不建議搬家 */
async function fitOf(ref) {
  const { readNote, folders, homeOf, folderPath } = await data(), { note, blocks, title } = await readNote(ref), { joined } = await import('./logic.mjs'), { suggestTags, classify } = await import('../../../text/index.mjs');
  const text = joined(blocks).text, all = store.all('note'), tags = suggestTags(text, { existing: [...new Set(all.flatMap((n) => n.tags || []))] }).slice(0, 5).map((t) => t.tag), [best] = homeOf(note) ? [] : classify(text, folders().map((f) => ({ id: f.id, name: f.title, samples: all.filter((n) => n.folderId === f.id && n.id !== note.id).slice(0, 12).map((n) => `${n.title} ${n.excerpt || ''}`) })));
  return { note, title, tags, to: best || null, path: best ? folderPath(best.id) : '', empty: !tags.length && !best, none: `「${title}」內容還太少，看不出主題。` };
}

export default [{
  name: 'summarize_note', title: '摘要筆記', desc: '把一則筆記整理成一句、一段或重點', perm: 'read',
  params: need({ note: REF, length: { type: 'string', enum: ['one', 'short', 'points'], description: 'one 一句、short 一段、points 重點' } }),
  match: hear('summarize_note'),
  async run({ note: ref, length = 'short' }) {
    const { readNote } = await data(), { note, blocks, title } = await readNote(ref), { joined } = await import('./logic.mjs'), { ready, askLong } = await import('./engine.mjs');
    const text = ready(note) ? await askLong(note, { one: '用一句話說這則筆記在講什麼。', short: '用三到五句摘要。', points: '列出三到六點重點，用「- 」開頭。' }[length], { blocks }) : await import('../../../text/index.mjs').then(({ summarize }) => { const r = summarize(joined(blocks).text, { mode: { one: 'short', short: 'detail', points: 'points' }[length] }); return length === 'points' ? r.points.map((p) => '- ' + p).join('\n') : r.text; });
    return { message: text ? `「${title}」：${text}` : `「${title}」內容還太少，沒有可以摘要的。`, data: { id: note.id, title, summary: text }, open: '#/notes/' + note.id };
  }
}, {
  name: 'classify_note', title: '幫筆記分類', desc: '看內容建議標籤與資料夾；apply 為 true 才真的套用', perm: 'update', params: need({ note: REF, apply: { type: 'boolean' } }), dry: (a) => !a.apply || a.note === NO_NOTE, match: hear('classify_note'),
  brief: (a) => (a.apply ? `幫「${called(a.note)}」加上建議的標籤與資料夾` : `看看「${called(a.note)}」適合哪些標籤`),
  preview: async ({ note }) => { const f = await fitOf(note); return f.empty ? f.none : [f.tags.length && { title: f.title, field: '標籤', before: (f.note.tags || []).join('、') || '沒有', after: [...new Set([...(f.note.tags || []), ...f.tags.slice(0, 3)])].join('、') }, f.to && { title: f.title, field: '資料夾', before: '靈感收件箱', after: f.path }].filter(Boolean); },
  async run({ note: ref, apply }) {
    const f = await fitOf(ref), { note, title, tags, to } = f, { store } = await import('../../../core/store.mjs'), open = '#/notes/' + note.id; if (f.empty) return { message: f.none, data: { id: note.id, tags: [], folder: null }, open };
    if (apply) store.update(note.id, { tags: [...new Set([...(note.tags || []), ...tags.slice(0, 3)])], ...(to && { folderId: to.id }) }, { label: '幫筆記分類' });
    const parts = [tags.length && `${apply ? '加上了標籤' : '適合的標籤：'}${tags.slice(0, apply ? 3 : 5).join('、')}`, to && `${apply ? '放進' : '可以放進'}「${f.path}」`].filter(Boolean);
    return { message: `「${title}」${parts.join('；')}`, data: { id: note.id, tags, folder: to ? { id: to.id, path: f.path } : null }, open, undo: !!apply };
  }
}, ...[['extract_tasks', '從筆記找待辦', '找出筆記裡要做的事；add 為 true 就加進待辦，筆記裡那一行會連過去', 'findTasks', 'askTasks', 'addTasks', '件待辦', '#/tasks'], ['extract_events', '從筆記找日程', '找出筆記裡有日期的活動；add 為 true 就加進月曆，改日期時兩邊同步', 'findEvents', 'askEvents', 'addEvents', '個日程', '#/calendar']].map(([name, title, desc, find, ask, add, unit, open]) => ({
  name, title, desc, perm: 'create', params: need({ note: REF, add: { type: 'boolean' } }), match: hear(name), brief: (a) => `${a.add ? '找出並加入' : '看看'}「${called(a.note)}」裡的${unit.slice(1)}`,
  async run({ note: ref, add: yes }) {
    const { readNote } = await data(), X = await import('./extract.mjs'), { ready } = await import('./engine.mjs'), { note, blocks, title: t } = await readNote(ref); let list = await X[find](note, blocks);
    if (ready(note, 'extract')) list = [...list, ...await X[ask](note, blocks, list).catch(() => [])];
    const made = yes && list.length ? X[add](note.id, list) : []; if (!list.length) return { message: `「${t}」裡沒看到${unit.slice(1)}。`, data: { id: note.id, items: [] }, open: '#/notes/' + note.id };
    return { message: yes ? `從「${t}」加了 ${made.length} ${unit}` : `「${t}」裡有 ${list.length} ${unit}：${list.slice(0, 8).map((x) => x.title + (x.due || x.date ? `（${(x.due || x.date).slice(5).replace('-', '/')}）` : '')).join('、')}`, data: { id: note.id, items: list.map(({ draft, ...x }) => x) }, ids: made.map((o) => o.id), open: yes ? open : '#/notes/' + note.id, undo: !!yes };
  }
})), {
  name: 'ask_notes', title: '問我的筆記', desc: '在全部筆記（或一個資料夾）裡找答案，附上出自哪一則、哪一段', perm: 'read', params: need({ question: { type: 'string' }, folder: { type: 'string', description: '只看這個資料夾' } }, ['question']),
  match: (s) => { const m = /^(?:在|從)?(?:我的)?筆記(?:裡|中)?(?:有沒有|找一下|查一下|找|問)[:：，]?\s*(.{2,})/.exec(s); return m ? { args: { question: m[1] }, score: .8 } : null; },
  async run({ question, folder }) {
    const { folders } = await data(), f = folder && folders().find((x) => x.id === folder || x.title === folder); if (folder && !f) throw new Error(`沒有「${folder}」這個資料夾。`);
    const r = await (await import('./ask.mjs')).askNotes(question, { folderId: f?.id });
    return { message: r.by === 'local' ? `${r.text}\n${r.sources.map((s) => `・《${s.title}》${s.text.slice(0, 80)}`).join('\n')}` : r.text, data: { answer: r.by === 'model' ? r.text : null, sources: said(r) }, ids: [...new Set(r.sources.map((s) => s.noteId))], open: '#/notes/ask?q=' + encodeURIComponent(question) };
  }
}, {
  name: 'sync_notes', title: '對齊筆記與日程', desc: '把筆記裡連到日程、待辦的那幾行，和真正的日期、完成狀態對齊一次', perm: 'update', params: need({ note: { ...REF, description: '只對這一則；不給就全部' } }, []),
  preview: () => '只會動連著日程、待辦的那幾行，讓日期和完成狀態跟現在一致。',
  async run({ note: ref }) {
    const { findNote } = await data(), { store } = await import('../../../core/store.mjs'), { syncNote } = await import('./sync.mjs'), list = ref ? [findNote(ref)] : store.all('note'); let n = 0; for (const x of list) n += await syncNote(x.id);
    return { message: n ? `對齊了 ${n} 處` : '本來就都一致。', data: { changed: n } };
  }
}, {
  name: 'schedule_note', title: '把筆記排進日程', desc: '給筆記設期限、開始、優先順序、負責人，會變成一件連著的待辦', perm: 'update', params: need({ note: REF, due: { type: 'string', description: 'YYYY-MM-DD 或「下週五」' }, start: { type: 'string' }, priority: { type: 'string', enum: ['low', 'normal', 'high', 'urgent'] }, assignee: { type: 'string' } }),
  dry: (a) => a.note === NO_NOTE, match: hear('schedule_note'), brief: (a) => `把「${called(a.note)}」排進日程${a.due ? `，${a.due} 到期` : ''}`,
  async preview({ note: ref, due, start }) { const { findNote, nameOf } = await data(), { planOf, planText } = await import('../todo.mjs'), n = findNote(ref), t = planOf(n, true); return [{ title: nameOf(n), before: t ? planText(t) : '還沒排', after: [start && `${start} 開始`, due && `${due} 到期`].filter(Boolean).join('，') || '變成待辦' }]; },
  async run({ note: ref, due, start, priority, assignee }) {
    const { findNote, nameOf } = await data(), [{ parseWhen }, { nlContext }, { savePlan, planText }] = await Promise.all([import('../../../nl/index.mjs'), import('../../../ai/rules.mjs'), import('./plan.mjs')]), n = findNote(ref);
    const day = (s) => { if (!s) return null; if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return { date: s }; const w = parseWhen(s, nlContext()); if (!w?.date) throw new Error(`看不懂「${s}」是哪一天。`); return w; }, d = day(due), b = day(start);
    const t = savePlan(n.id, { ...(d && { due: d.date, dueTime: d.time || null }), ...(b && { start: b.date }), ...(priority && { priority }), ...(assignee && { assignee }) });
    return { message: `「${nameOf(n)}」排好了：${planText(t)}`, data: { id: n.id, task: t.id }, ids: [t.id], open: '#/notes/' + n.id, undo: true };
  }
}];
