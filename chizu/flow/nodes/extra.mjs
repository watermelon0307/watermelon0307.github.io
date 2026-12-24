// 模板常用到的幾個步驟：做完的待辦、把重點變成記憶卡、找相關的筆記、讀收件箱。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { addDays, dateOf, today } from '../../core/time.mjs';
import { defineNode } from '../registry.mjs';
import { findNote } from './data.mjs';
import { noteRow, taskRow } from './shape.mjs';
import { PAST, bullets, clampNum, clip, daySpan, dayTitle, dedupeKey, fail, hasVar, joinParts, materialList, msOf, oneLine, plainText, show, stamp, toText, undoOf, uniq, write } from './util.mjs';

// ---------- 做完的待辦 ----------
// 重複的待辦每次完成都記在 doneLog，要一次一次算
const doneTimes = (t) => [...(t.status === 'done' && t.doneAt ? [t.doneAt] : []), ...(t.doneLog || []).map((l) => l.at)].filter(Boolean);
const DONE = [{ id: 'task_sample', title: '整理素材資料夾', doneAt: '2026-12-23T16:20:00+08:00', project: '創作企劃' }];
defineNode({
  type: 'tasks.done', name: '完成的待辦', desc: '這段時間做完了哪些事', icon: 'circle-check', group: 'data', keywords: '待辦 完成 週報 回顧 成果 做完',
  fields: [{ id: 'range', label: '哪段時間', type: 'select', default: 'week', options: PAST }, { id: 'projectId', label: '只看這個專案', type: 'project' }, { id: 'limit', label: '最多幾件', type: 'number', default: 100, min: 1, max: 500, advanced: true }],
  outputs: [{ id: 'done', name: '做完的待辦', type: 'list', sample: DONE }, { id: 'count', name: '做完幾件', type: 'number', sample: 1 }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '完成了 1 件\n\n昨天\n- 整理素材資料夾（創作企劃）' }],
  perm: 'tasks.read', summary: (p) => joinParts([PAST.find((r) => r.v === (p.range || 'week'))?.label, p.projectId && clip(store.peek(p.projectId)?.title || '已刪掉的專案', 12)], '・'),
  run: async ({ params: p }) => {
    const [from, to] = daySpan(p.range || 'week'), rows = store.all('task').filter((t) => !p.projectId || t.projectId === p.projectId).flatMap((t) => doneTimes(t).filter((at) => dateOf(at) >= from && dateOf(at) <= to).map((at) => ({ ...taskRow(t), doneAt: at }))).sort((a, b) => msOf(b.doneAt) - msOf(a.doneAt)), list = rows.slice(0, clampNum(p.limit, 100, 1, 500)), days = uniq(list.map((r) => dateOf(r.doneAt)));
    const text = rows.length ? joinParts([`完成了 ${rows.length} 件`, ...days.map((d) => `${dayTitle(d)}\n${bullets(list.filter((r) => dateOf(r.doneAt) === d).map((r) => `${r.title}${r.project ? `（${r.project}）` : ''}`))}`), rows.length > list.length && `……另外還有 ${rows.length - list.length} 件`]) : '這段時間沒有完成的待辦。';
    return { done: list, count: rows.length, text };
  }
});

// ---------- 建立記憶卡 ----------
// 收各種步驟給的清單：{ front, back }、名詞解釋 { term, definition }、題目 { q, options, answer, explain }
const LETTER = 'ABCDEFGH', word = (v) => plainText(toText(v)).trim();
function cardOf(x) {
  if (typeof x === 'string') { const m = /^\s*(.+?)\s*[：:|｜\t]\s*(.+)$/s.exec(x); return m ? { front: word(m[1]), back: word(m[2]) } : null; } if (!x || typeof x !== 'object') return null;
  const front = word(x.front ?? x.term ?? x.q ?? x.question ?? x.title), answer = word(x.back ?? x.definition ?? x.answer ?? x.text), more = word(x.explain); if (!front || !answer) return null;
  return { front: x.options?.length ? `${front}\n${x.options.map((o, i) => `${LETTER[i] || i + 1}. ${o}`).join('\n')}` : front, back: x.answer === true ? '對' : x.answer === false ? '不對' : answer, ...(more ? { back: `${x.answer === true ? '對' : x.answer === false ? '不對' : answer}\n${more}` } : {}) };
}
const cardsIn = (ctx) => materialList(ctx, 'list').map(cardOf).filter(Boolean).slice(0, 300), same = (a, b) => a.replace(/\s+/g, '').toLowerCase() === b.replace(/\s+/g, '').toLowerCase(), AUTO = '自動化';
const deckOf = (id) => { const d = id && store.peek(id); if (id && (!d || d.kind !== 'deck' || d.deletedAt)) throw fail('選的卡組已經刪掉了，請重新選一個。', 'notfound'); return d || store.all('deck').find((x) => x.title === AUTO) || null; };
defineNode({
  type: 'cards.create', name: '做成記憶卡', desc: '把重點、名詞解釋或題目變成可以複習的卡片', icon: 'layers', group: 'action', keywords: '記憶卡 閃卡 單字 複習 知識卡 錯題 anki',
  fields: [{ id: 'list', label: '哪些內容', type: 'list', vars: true, hint: '「抓出資料」的名詞解釋、「出題」的題目都可以直接用。不填就用前一步的清單。' }, { id: 'deckId', label: '放進哪個卡組', type: 'object', kinds: ['deck'], hint: '不選就放在「自動化」這個卡組。' }, { id: 'noteId', label: '來自哪則筆記', type: 'object', kinds: ['note'], vars: true, advanced: true, hint: '之後複習時可以點回原文。' }],
  outputs: [{ id: 'cards', name: '新的卡片', type: 'list', sample: [{ id: 'card_sample', front: '光合作用', back: '植物用光能把水和二氧化碳變成養分' }] }, { id: 'count', name: '新增幾張', type: 'number', sample: 1 }, { id: 'text', name: '說明', type: 'longtext', sample: '新增了 1 張到「自動化」\n- 光合作用' }],
  perm: 'cards.write', level: 'create', summary: (p) => `放進「${p.deckId ? clip(store.peek(p.deckId)?.title || '已刪掉的卡組', 14) : AUTO}」`,
  preview: async (ctx) => { const l = cardsIn(ctx), d = deckOf(ctx.params.deckId); return l.length ? `會新增 ${l.length} 張到「${d ? titleOf(d) : AUTO}」，已經有的不會重複加：\n${bullets(l.slice(0, 20).map((c) => `${oneLine(c.front, 40)} → ${oneLine(c.back, 40)}`))}` : '目前沒有可以做成卡片的內容。'; },
  run: async (ctx) => {
    const l = cardsIn(ctx), d = deckOf(ctx.params.deckId); if (!l.length) return { cards: [], count: 0, text: '沒有可以做成卡片的內容。' };
    const have = d ? store.all('card').filter((c) => c.deckId === d.id).map((c) => c.front || '') : [], news = l.filter((c, i) => !have.some((f) => same(f, c.front)) && l.findIndex((x) => same(x.front, c.front)) === i); if (!news.length) return { cards: [], count: 0, text: '這些卡片之前都加過了，沒有重複加。' };
    const note = ctx.params.noteId ? findNote(ctx.params.noteId) : null, { value: made, undoId } = await write(`自動化：新增 ${news.length} 張記憶卡`, () => { const deck = d || store.create('deck', { title: AUTO, desc: '自動化做的卡片', source: 'flow' }); return news.map((c, i) => store.create('card', { title: clip(c.front.split('\n')[0], 60), ...c, deckId: deck.id, noteId: note?.id || null, due: today(), source: 'flow', ...stamp(ctx, dedupeKey(ctx, c.front, 'day'), 1, i) })); });
    const deck = store.peek(made[0].deckId); return { cards: made.map((c) => ({ id: c.id, front: c.front, back: c.back, deck: titleOf(deck) })), count: made.length, deckId: deck.id, text: `新增了 ${made.length} 張到「${titleOf(deck)}」\n${bullets(made.slice(0, 20).map((c) => oneLine(c.front, 60)))}`, undoId, $undo: undoId };
  },
  undo: undoOf
});

// ---------- 相關的筆記 ----------
defineNode({
  type: 'notes.similar', name: '找相關的筆記', desc: '和一則筆記或一段文字講同一件事的筆記', icon: 'waypoints', group: 'data', keywords: '相關 類似 關聯 連結 筆記 知識',
  fields: [{ id: 'noteId', label: '哪一則', type: 'object', kinds: ['note'], vars: true, hint: '不選就用下面的文字找。' }, { id: 'text', label: '或用這段文字', type: 'longtext', vars: true, when: (p) => !p.noteId }, { id: 'limit', label: '最多幾則', type: 'number', default: 5, min: 1, max: 30 }],
  outputs: [{ id: 'notes', name: '相關的筆記', type: 'list', sample: [{ id: 'note_sample', title: '光線與氣氛', excerpt: '先決定主光從哪裡來', score: 0.62 }] }, { id: 'count', name: '找到幾則', type: 'number', sample: 1 }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '- [[光線與氣氛]]：先決定主光從哪裡來' }],
  perm: 'notes.read', summary: (p) => (p.noteId ? (hasVar(p.noteId) ? '和前面的筆記相關' : `和「${clip(store.peek(p.noteId)?.title || '已刪掉的筆記', 14)}」相關`) : p.text ? show(p.text) : '和前一步的內容相關'),
  run: async (ctx) => {
    const { similar, search } = await import('../../core/search.mjs'), n = Math.round(clampNum(ctx.params.limit, 5, 1, 30)), ok = (o) => o?.kind === 'note' && !o.secret && !o.deletedAt; let hits = [];
    if (ctx.params.noteId) hits = (await similar(findNote(ctx.params.noteId).id, n * 3)).filter((r) => ok(r.object));
    else { const text = plainText(toText(ctx.params.text) || materialList(ctx, 'text').map(toText).join('\n')).trim(); if (!text) throw fail('選一則筆記，或給一段文字，才知道要找什麼。'); const { keywords } = await import('../../text/keywords.mjs'), found = new Map(); for (const k of keywords(text, { top: 6 })) for (const r of await search(k.word, { kinds: ['note'], limit: 12 })) { const o = r.object || store.peek(r.id); if (ok(o)) found.set(o.id, { object: o, score: (found.get(o.id)?.score || 0) + k.score }); } hits = [...found.values()].sort((a, b) => b.score - a.score); }
    const notes = hits.slice(0, n).map((r) => ({ ...noteRow(r.object), score: Math.round((r.score || 0) * 100) / 100 })); return { notes, count: notes.length, text: notes.length ? bullets(notes.map((x) => `[[${x.title}]]${x.excerpt ? `：${oneLine(x.excerpt, 60)}` : ''}`)) : '沒有找到相關的筆記。' };
  }
});

// ---------- 收件箱 ----------
const BOX = { text: '文字', link: '連結', image: '圖片', voice: '錄音', file: '檔案', mail: '信件', chat: '對話', qr: 'QR code' };
defineNode({
  type: 'inbox.list', name: '讀取收件箱', desc: '收件箱裡還沒整理的東西', icon: 'inbox', group: 'data', keywords: '收件箱 待整理 靈感 收集',
  fields: [{ id: 'type', label: '只看這種', type: 'select', default: '', options: [{ v: '', label: '全部' }, ...Object.entries(BOX).map(([v, label]) => ({ v, label }))] }, { id: 'days', label: '最近幾天放進來的', type: 'number', min: 1, max: 3650, placeholder: '不限' }, { id: 'limit', label: '最多幾筆', type: 'number', default: 50, min: 1, max: 500, advanced: true }],
  outputs: [{ id: 'items', name: '還沒整理的', type: 'list', sample: [{ id: 'inbox_sample', title: '光線參考圖的網址', text: 'https://example.com/light', type: 'link', at: '2026-12-23T21:10:00+08:00' }] }, { id: 'count', name: '幾筆', type: 'number', sample: 1 }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '收件箱有 1 筆還沒整理\n- 光線參考圖的網址（連結）' }],
  perm: 'inbox.read', summary: (p) => joinParts([p.type ? BOX[p.type] : '還沒整理的', p.days && `最近 ${show(p.days)} 天`], '・'),
  run: async ({ params: p }) => {
    const since = p.days ? addDays(today(), 1 - Math.round(clampNum(p.days, 7, 1, 3650))) : '', later = (o) => o.remindAt && Date.parse(o.remindAt) > Date.now();                    // 說好「之後再看」的先不算
    const all = store.all('inbox', { archived: false }).filter((o) => o.state !== 'done' && !later(o) && (!p.type || o.type === p.type) && (!since || dateOf(o.createdAt) >= since)).sort((a, b) => msOf(b.createdAt) - msOf(a.createdAt)), items = all.slice(0, clampNum(p.limit, 50, 1, 500)).map((o) => ({ id: o.id, title: titleOf(o), text: clip(joinParts([o.content, o.url, o.ocr], '\n'), 4000), url: o.url || '', type: o.type, from: o.from || '', at: o.createdAt }));
    return { items, count: all.length, text: all.length ? `收件箱有 ${all.length} 筆還沒整理\n${bullets(items.map((x) => `${oneLine(x.title, 60)}（${BOX[x.type] || '其他'}）`))}${all.length > items.length ? `\n\n另外還有 ${all.length - items.length} 筆。` : ''}` : '收件箱都整理好了。' };
  }
});
