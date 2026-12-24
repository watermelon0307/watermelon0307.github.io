// 從筆記找出待辦、日程、記憶卡；勾好之後真的建立，並讓筆記裡那一行連過去。
import { store } from '../../../core/store.mjs';
import { nowISO, localTz } from '../../../core/time.mjs';
import { fromDraft } from '../../../core/agenda.mjs';
import { newBlock } from '../../../fmt/blocks.mjs';
import { snapshot } from '../../../core/versions.mjs';
import { noteFields, plain, nameOf } from '../data.mjs';
import { joined, blockAt, blockOfQuote, flat, TEXTY } from './logic.mjs';
import { askModel } from './engine.mjs';
import { stampOf, hrefOf } from './sync.mjs';

const DATE = /^\d{4}-\d{2}-\d{2}$/, TIME = /^\d{1,2}:\d{2}$/;
const key = (s) => plain(s).replace(/[\s，。、！？!?：:]/g, '').toLowerCase();
const uniq = (list) => { const seen = new Set(); return list.filter((x) => { const k = key(x.title || x.front || ''); if (!k || seen.has(k)) return false; seen.add(k); return true; }); };

// ---------- 找 ----------
/** 已經變成待辦的那幾行不再列出來 */
export async function findTasks(note, blocks) {
  const [{ extractTasks }, { parseLine }] = await Promise.all([import('../../../text/index.mjs'), import('../../tasks/quick.mjs')]), open = blocks.filter((b) => !b.taskId && !b.eventId), { text, map } = joined(open);
  const boxes = flat(open).filter((b) => b.type === 'checkbox' && !b.checked && b.content?.trim()), inBox = new Set(boxes.map((b) => b.id));
  const said = extractTasks(text, { now: nowISO() }).map((t) => { const b = blockAt(map, t.span?.[0] ?? 0); return { title: t.title, due: t.due || null, dueTime: t.dueTime || null, assignee: t.assignee || null, blockId: b?.id || null }; });
  // 勾選框一定是待辦，讀法和在待辦裡打那一行一樣：日期、幾點、重複、多久都帶著
  const list = [...boxes.map((b) => { const hit = said.find((s) => s.blockId === b.id), { title, data: { tags, priority, ...d } } = parseLine(plain(b.content)); return { title: title || plain(b.content), due: b.due || d.due || null, dueTime: d.dueTime || null, assignee: d.assignee || hit?.assignee || null, blockId: b.id, more: { ...d, ...(tags?.length && { tags }), ...(priority !== 'normal' && { priority }) } }; }), ...said.filter((s) => !inBox.has(s.blockId))];
  return uniq(list).slice(0, 60);
}
export async function askTasks(note, blocks, have = [], opts) {
  const r = await askModel(note, `今天是 ${nowISO().slice(0, 10)}。找出這則筆記裡要做的事（包含沒有明講、但看得出要做的）。輸出 JSON：[{"title":"動詞開頭的一句話","due":"YYYY-MM-DD 或 null","dueTime":"HH:MM 或 null","assignee":"誰負責 或 null","quote":"原文裡的那一句"}]。沒有就輸出 []。`, { ...opts, blocks, json: true, use: 'extract' });
  const had = new Set(have.map((t) => key(t.title)));
  return uniq((Array.isArray(r) ? r : r.tasks || []).map((t) => ({ title: String(t.title || '').slice(0, 200), due: DATE.test(t.due) ? t.due : null, dueTime: TIME.test(t.dueTime) ? t.dueTime.padStart(5, '0') : null, assignee: t.assignee ? String(t.assignee).slice(0, 40) : null, blockId: blockOfQuote(blocks, t.quote || t.title)?.id || null, ai: true }))).filter((t) => !had.has(key(t.title)));
}
export async function findEvents(note, blocks) {
  const { extractEvents } = await import('../../../text/index.mjs'), { text, map } = joined(blocks.filter((b) => !b.eventId && !b.taskId));
  const list = await extractEvents(text, { now: nowISO(), tz: localTz() });
  return uniq(list.filter((d) => d.date).map((d) => ({ title: d.title || '日程', draft: d, date: d.date, start: d.allDay ? null : d.start || null, blockId: blockAt(map, d.span?.[0] ?? 0)?.id || null }))).slice(0, 40);
}
export async function askEvents(note, blocks, have = [], opts) {
  const r = await askModel(note, `今天是 ${nowISO().slice(0, 10)}。找出這則筆記裡有日期的活動、會議、約定。相對日期換算成實際日期；沒有日期的不要列。輸出 JSON：[{"title":"","date":"YYYY-MM-DD","start":"HH:MM 或 null","end":"HH:MM 或 null","location":"或 null","quote":"原文裡的那一句"}]`, { ...opts, blocks, json: true, use: 'extract' });
  const had = new Set(have.map((t) => t.date + key(t.title)));
  return (Array.isArray(r) ? r : r.events || []).filter((t) => t.title && DATE.test(t.date)).map((t) => ({ title: String(t.title).slice(0, 200), date: t.date, start: TIME.test(t.start) ? t.start.padStart(5, '0') : null, draft: { kind: 'event', title: String(t.title).slice(0, 200), date: t.date, start: TIME.test(t.start) ? t.start.padStart(5, '0') : null, end: TIME.test(t.end) ? t.end.padStart(5, '0') : null, allDay: !TIME.test(t.start), location: t.location || null }, blockId: blockOfQuote(blocks, t.quote || t.title)?.id || null, ai: true })).filter((t) => !had.has(t.date + key(t.title)));
}
export async function findCards(note, blocks) {
  const { extractFacts, quizFrom } = await import('../../../text/index.mjs'), { text, map } = joined(blocks);
  const facts = extractFacts(text).map((f) => ({ front: `${f.term}是什麼？`, back: f.definition, blockId: blockAt(map, f.span?.[0] ?? 0)?.id }));
  const quiz = quizFrom(text, { count: 12, types: ['cloze', 'short'] }).map((q) => ({ front: q.q, back: String(q.answer), hint: q.explain && q.explain !== q.answer ? q.explain : '', blockId: blockAt(map, q.span?.[0] ?? 0)?.id }));
  return uniq([...facts, ...quiz]).slice(0, 30);
}
export async function askCards(note, blocks, have = [], opts) {
  const r = await askModel(note, '把這則筆記裡值得記住的觀念做成問答卡，5 到 12 張。一張只問一件事，問題要讓人回想，不要問「文章說了什麼」；答案一兩句。輸出 JSON：[{"front":"","back":"","quote":"根據哪一句"}]', { ...opts, blocks, json: true, use: 'extract' });
  const had = new Set(have.map((c) => key(c.front)));
  return uniq((Array.isArray(r) ? r : r.cards || []).map((c) => ({ front: String(c.front || '').slice(0, 500), back: String(c.back || '').slice(0, 1000), hint: '', blockId: blockOfQuote(blocks, c.quote)?.id || null, ai: true }))).filter((c) => c.back && !had.has(key(c.front)));
}

// ---------- 建立，並把筆記裡那一行連過去 ----------
export const eventLink = (ev) => `[${stampOf(ev)}](${hrefOf(ev)})`;
const whole = (b, title) => b && TEXTY.has(b.type) && b.type !== 'heading' && key(b.content).length <= key(title).length + 14;
const place = (blocks, id, make) => { let done = false; const walk = (list) => list.flatMap((b) => { if (b.cols) return [{ ...b, cols: b.cols.map((c) => ({ ...c, blocks: walk(c.blocks) })) }]; if (b.id !== id) return [b]; done = true; return make(b); }); const out = walk(blocks); return done ? out : [...out, ...make(null)]; };
/** 勾好的待辦：一起建立、一起復原。那一行本來就是一件事就變成勾選框，否則在下面補一行 */
export function addTasks(noteId, picks) {
  return store.tx(`從筆記加入 ${picks.length} 件待辦`, () => {
    const note = store.peek(noteId); let blocks = note.blocks || []; const made = [];
    for (const p of picks) {
      const id = p.blockId, box = newBlock('checkbox', { content: p.title }), own = flat(blocks).find((b) => b.id === id), keep = whole(own, p.title), blockId = keep ? id : box.id;
      const t = store.create('task', { ...p.more, title: p.title, due: p.due, dueTime: p.dueTime || null, assignee: p.assignee || null, links: [{ to: noteId, rel: '來自' }], source: { kind: 'note', id: noteId, blockId } }, { label: '從筆記加入待辦' });
      made.push(t); blocks = place(blocks, id, (b) => (keep ? [{ ...newBlock('checkbox', { indent: b.indent || 0 }), ...b, type: 'checkbox', checked: false, taskId: t.id, due: p.due || undefined }] : [...(b ? [b] : []), { ...box, taskId: t.id, ...(p.due && { due: p.due }) }]));
    }
    store.update(noteId, noteFields({ blocks })); return made;
  });
}
export function addEvents(noteId, picks) {
  return store.tx(`從筆記加入 ${picks.length} 個日程`, () => {
    let blocks = store.peek(noteId).blocks || []; const made = [];
    for (const p of picks) {
      const { data } = fromDraft({ ...p.draft, kind: 'event', title: p.title, date: p.date, start: p.start, allDay: !p.start }, { links: [{ to: noteId, rel: '來自' }], linkedNotes: [noteId] });
      const line = newBlock('bullet', {}), own = flat(blocks).find((b) => b.id === p.blockId && TEXTY.has(b.type) && b.type !== 'heading'), blockId = own ? own.id : line.id;
      const ev = store.create('event', { ...data, source: { kind: 'note', id: noteId, blockId } }, { label: '從筆記加入日程' }); made.push(ev);
      blocks = place(blocks, p.blockId, (b) => (own ? [{ ...b, content: `${(b.content || '').trimEnd()} ${eventLink(ev)}`, eventId: ev.id, stamp: stampOf(ev) }] : [...(b ? [b] : []), { ...line, content: `${p.title} ${eventLink(ev)}`, eventId: ev.id, stamp: stampOf(ev) }]));
    }
    store.update(noteId, noteFields({ blocks })); return made;
  });
}
export async function addCards(noteId, picks) {
  const { createCards } = await import('../../cards/data.mjs'), note = store.peek(noteId);
  return createCards(picks.map((c) => ({ type: 'basic', front: c.front, back: c.back, hint: c.hint || '' })), { deck: nameOf(note), label: `從筆記做 ${picks.length} 張記憶卡`, source: { kind: 'note', id: noteId }, noteId });
}
/** 套用芝芝改好的內容：先留一個版本，再換上去。畫面上的編輯器會自己跟著更新 */
export async function applyBlocks(noteId, blocks, label, extra = {}) {
  await snapshot(noteId, '芝芝修改前', { label, force: true });
  return store.update(noteId, { ...noteFields({ blocks }), ...extra }, { label });
}
