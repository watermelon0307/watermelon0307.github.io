// 寫作工具真正做的事。芝芝、流程、小工具都走這裡，和畫面上按的是同一套。
import { store } from '../../core/store.mjs';
import { download } from '../../core/ui.mjs';
import { titleOf, canShareWithAI } from '../../core/registry.mjs';
import { chineseNumber } from '../../nl/number.mjs';
import { newBlock } from '../../fmt/blocks.mjs';
import { books, partsOf, chaptersOf, lastPart, partName, bookName, createBook, addPart, savePart, saveShots, keep, urlOf, wroteOn, lastDays, wordsOf, statusOf, unitOf, peopleOf, placesOf } from './data.mjs';
import { textOf, fmtCount } from './count.mjs';
import { flat } from './tree.mjs';
import { isLine, newShot, sayTime } from './script/format.mjs';
import { shortId } from '../../core/id.mjs';

const bare = (x) => String(x || '').replace(/[《》「」『』\s]/g, '');
const best = (all, key, name) => { const k = bare(key); return all.find((o) => o.id === key) || all.find((o) => bare(name(o)) === k) || (k.length > 1 && all.find((o) => bare(name(o)).includes(k))) || null; };
export const findBook = (key) => (key ? best(books(), key, bookName) : books()[0] || null);
export const findDoc = (key) => best([...store.all('chapter').filter((p) => p.type !== 'volume' && p.title), ...store.all('note'), ...books()].filter((o) => !o.sealed), key, (o) => (o.kind === 'manuscript' ? bookName(o) : titleOf(o)));
/** 名字 → 章節、筆記、作品，或檔案櫃裡的文件（可以不說副檔名）。名字一模一樣的先，其次才是包含 */
export async function findAny(key) {
  if (!key) return null; const doc = findDoc(key), name = (o) => (o.kind === 'manuscript' ? bookName(o) : titleOf(o)), k = bare(key); if (doc && (doc.id === key || bare(name(doc)) === k)) return doc;
  const files = await (await import('./source.mjs')).shelf(), short = (f) => f.title.replace(/\.[^.]+$/, ''); return files.find((f) => f.id === key || bare(f.title) === k || bare(short(f)) === k) || doc || best(files, key, short);
}
const need = (key) => { const b = findBook(key); if (!b) throw new Error(key ? `找不到「${key}」這個作品。` : '還沒有寫作作品，先新增一個。'); return b; };
function findPart(book, key) {
  if (!key) return lastPart(book, partsOf(book.id)); const rows = chaptersOf(book.id), num = /第?\s*([0-9零〇一二兩三四五六七八九十百]+)\s*[章集幕回]?$/.exec(String(key).trim()), byNo = num && rows.find((r) => r.no === (/^\d+$/.test(num[1]) ? +num[1] : chineseNumber(num[1]))), p = best(rows.map((r) => r.part), key, (x) => partName(book, x)) || byNo?.part;
  if (!p) throw new Error(`「${bookName(book)}」裡找不到「${key}」。`); return p;
}
const isShort = (book) => book.form === 'script' && book.style === 'short', bodyText = (part) => textOf(part.blocks) || (part.shots || []).map((s) => s.say).filter(Boolean).join('\n');
// 短影片寫在一格一格的鏡頭裡，不是段落
const toShots = (text) => String(text || '').split('\n').map((l) => l.trim()).filter(Boolean).map((say) => newShot({ say, sec: Math.max(1, Math.ceil(sayTime({ say }))) }));
async function toParts(book, text) {
  const rows = String(text || '').replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/^[\s\u3000]+|\s+$/g, '')).filter(Boolean); if (!rows.length) return [];
  if (book.form === 'script' && book.style !== 'short') { const { fromFountain } = await import('./script/fountain.mjs'), r = fromFountain(rows.join('\n\n')).parts.flatMap((p) => p.blocks); if (r.length) return r; }
  if (book.form === 'article') return (await import('../../fmt/md.mjs')).mdToBlocks(String(text)).blocks; return rows.map((content) => newBlock('paragraph', { content }));
}
const drafts = new Map(), tail = (book, part) => part.blocks.slice(-1)[0] && !textOf(part.blocks.slice(-1)).trim();
/** 不給內容時請模型寫。預覽和真的做用同一份，不會看到一套、寫進去另一套 */
async function draftFor(a, book, part) {
  if (a.text?.trim()) return a.text; const key = part.id + part.version + (a.hint || ''); if (drafts.has(key)) return drafts.get(key); if (!canShareWithAI(book) || !canShareWithAI(part)) throw new Error('這個作品設定成不給芝芝看。');
  const [{ complete, aiReady }, { wrapData }, { backdrop }] = await Promise.all([import('../../ai/agent.mjs'), import('../../ai/context.mjs'), import('./zhi.mjs')]); if (!aiReady()) return null;
  const out = await complete({ use: 'write', system: '你是小說家與編劇的編輯助手。照作者原本的語氣、人稱與時態往下寫，不加沒有提過的重大設定，用台灣繁體中文。只輸出成品，一行一段。', prompt: `${wrapData('背景', backdrop(book, part) || '（沒有）')}\n\n${wrapData('前面的內文', bodyText(part).slice(-2200) || '（還沒開始）')}\n\n接著往下寫兩到四段。${a.hint ? `方向：${a.hint}` : ''}` }); drafts.set(key, out?.trim() || ''); return drafts.get(key);
}
async function tidyOf(a) { const book = need(a.book), { tidyChanges } = await import('./tidy-view.mjs'), { defaultRules } = await import('./tidy.mjs'), parts = a.all || (!a.part && a.book) ? partsOf(book.id) : [findPart(book, a.part)]; return { book, changes: tidyChanges(parts, defaultRules()) }; }

export const preview = {
  async go(a) { const book = need(a.book), part = findPart(book, a.part), text = await draftFor(a, book, part); if (text === null) return '還沒有可以用的模型，只會打開上次寫到的地方。'; const last = bodyText(part).trim().split('\n').pop()?.slice(-40) || '（開頭）'; return [{ title: partName(book, part), field: '最後面', before: last, after: `${last}\n${text}` }]; },
  async tidy(a) { const { book, changes } = await tidyOf(a), rows = changes.flatMap(({ part, blocks }) => blocks.filter((x) => { const o = part.blocks.find((y) => y.id === x.id); return o && o !== x; }).map((x) => ({ title: partName(book, part), before: part.blocks.find((y) => y.id === x.id).content, after: x.content }))); return rows.length ? { text: `${rows.length} 段會整理`, changes: rows.slice(0, 20) } : '沒有要整理的地方'; }
};
export const run = {
  async create({ title = '', form = 'novel', style, line = '', chapters = [], people = [], outline, vertical }) {
    let parts = null; const rows = chapters.map((c) => (typeof c === 'string' ? { title: c } : c)).filter((c) => c?.title || c?.line), one = (c) => ({ type: 'chapter', title: c.title || '', line: c.line || '', status: 'idea' });
    if (form === 'article') { const { OUTLINES } = await import('./templates.mjs'), o = OUTLINES.find((x) => x.id === outline); parts = [{ type: 'chapter', blocks: rows.length ? rows.flatMap((c) => [newBlock('heading', { level: 1, content: c.title || '' }), newBlock('paragraph', { content: c.line || '' })]) : (o || OUTLINES[0]).make() }]; }
    else if (rows.length) { parts = []; for (const c of rows) { if (!c.volume) { parts.push(one(c)); continue; } let v = parts.find((p) => p.type === 'volume' && p.title === c.volume); if (!v) parts.push(v = { type: 'volume', title: c.volume, kids: [] }); v.kids.push(one(c)); } }
    const r = createBook({ title: title.trim(), form, style, line, vertical: !!vertical && form === 'novel', parts, people: people.filter((p) => p?.name).map((p) => ({ id: shortId(8), name: p.name, aliases: [], role: p.role || '', age: p.age ?? '', note: p.note || '' })) }); return { message: `開好「${title || '未命名的作品'}」${rows.length ? `，${rows.length} ${form === 'article' ? '個標題' : '章'}` : ''}`, ids: [r.id], open: urlOf(r.id, r.first) };
  },
  async add({ book: b, type = 'chapter', title = '', line = '', text, after }) {
    const book = need(b); if (book.form === 'article' && type !== 'chapter') throw new Error('文章沒有卷和場景。'); const prev = after ? findPart(book, after) : type === 'scene' ? findPart(book) : null, shots = isShort(book) ? toShots(text) : [], blocks = isShort(book) ? [] : await toParts(book, text), x = addPart(book, type, { after: prev?.id, title, line, status: blocks.length || shots.length ? 'draft' : 'idea', ...(blocks.length && { blocks }), ...(shots.length && { shots }) }); if (!x) throw new Error('場景要放在某一章底下，先加一章。');
    return { message: `在「${bookName(book)}」加了「${partName(book, x)}」`, ids: [x.id], open: urlOf(book.id, type === 'volume' ? null : x.id), data: { id: x.id } };
  },
  async go(a) {
    const book = need(a.book), part = findPart(book, a.part), text = await draftFor(a, book, part), open = urlOf(book.id, part.id); if (text === null) return { message: '還沒有可以用的模型，先打開上次寫到的地方。', open }; if (isShort(book)) { const add = toShots(text); if (!add.length) throw new Error('沒有寫出內容，再試一次。'); await keep(part, '芝芝修改前'); saveShots(part.id, [...(store.peek(part.id).shots || []), ...add], '續寫'); return { message: `接了 ${add.length} 個鏡頭在「${partName(book, part)}」後面`, ids: [part.id], open }; }
    const add = await toParts(book, text); if (!add.length) throw new Error('沒有寫出內容，再試一次。');
    await keep(part, '芝芝修改前'); const now = store.peek(part.id), fixed = book.form === 'script' && book.style !== 'short' ? add.map((x) => (isLine(x.type) ? x : { ...x, type: 's-action' })) : add; savePart(part.id, [...(tail(book, now) ? now.blocks.slice(0, -1) : now.blocks), ...fixed], { label: '續寫' }); return { message: `接了 ${add.length} 段在「${partName(book, part)}」後面`, ids: [part.id], open };
  },
  async check({ book: b }) {
    const book = need(b), parts = partsOf(book.id), { runCheck } = await import('./book/checks.mjs'), { tidyChanges } = await import('./tidy-view.mjs'), { defaultRules } = await import('./tidy.mjs'), all = runCheck(book, parts).filter((x) => !(book.fine || []).includes(x.id)), tidy = tidyChanges(parts, defaultRules()).reduce((n, x) => n + x.count, 0);
    return { message: all.length ? `「${bookName(book)}」有 ${all.length} 個地方對不上：${all.slice(0, 3).map((x) => x.text).join('；')}` : `「${bookName(book)}」前後都對得起來${tidy ? `，有 ${tidy} 段標點可以整理` : ''}。`, data: { issues: all.map((x) => ({ type: x.type, text: x.text, tip: x.tip, where: x.where.slice(0, 5).map((w) => ({ chapter: w.title, quote: w.quote })) })), punctuation: tidy }, ids: [book.id], open: `#/writer/${book.id}/all/check` };
  },
  async tidy(a) { const { book, changes } = await tidyOf(a); if (!changes.length) return { message: '沒有要整理的地方。' }; await keep(changes.map((c) => c.part), '整理前'); const n = changes.reduce((k, c) => k + c.count, 0); store.tx('整理標點', () => changes.forEach((c) => savePart(c.part.id, c.blocks))); return { message: `整理了「${bookName(book)}」的 ${n} 段`, ids: changes.map((c) => c.part.id), open: urlOf(book.id, changes[0].part.id) }; },
  async out({ book: b, part, format }) {
    const book = need(b), p = part ? findPart(book, part) : null; if (format === 'pdf') { const { openExport } = await import('./out/sheet.mjs'); openExport(book.id, p?.id, 'pdf'); return { message: '打開匯出了，按「打開列印視窗」存成 PDF。', ids: [book.id] }; }
    const { makeFile, formatsFor } = await import('./out/make.mjs'); if (!formatsFor(book).some((f) => f.id === format)) throw new Error('這種作品不能存成那個格式。'); const f = await makeFile(book, format, { partId: p?.id }); download(f.data, f.name, f.mime); return { message: `存成「${f.name}」了`, ids: [book.id] };
  },
  async compare({ a, b }, ctx) {
    if (!a && !b) return { message: '選兩份文件，就會標出哪裡不一樣', open: '#/writer/compare' };
    const [x, y] = await Promise.all([findAny(a), findAny(b)]), lost = [a && !x && a, b && !y && b].filter(Boolean).map((n) => `「${n}」`).join('和');
    // 人說的：打開比較頁，找得到的先放好，剩下的自己選。流程和芝芝叫的就照實說找不到
    if (lost && (ctx?.source === 'user' || ctx?.said)) return { message: `找不到${lost}，在這一頁選要比的那一份`, open: `#/writer/compare?${new URLSearchParams({ ...(x && { a: x.id }), ...(y && { b: y.id }) })}` };
    if (lost) throw new Error(`找不到${lost}。`); const { readSource } = await import('./source.mjs'), { pairsOf, countKinds, sayKinds } = await import('./compare-rows.mjs'), one = await readSource(x.id); let A = one, B = y ? await readSource(y.id) : null;
    if (!B) { if (!one.versions?.length) throw new Error(`「${one.title}」還沒有舊版本可以比。`); B = one; A = await readSource(`${x.id}@${one.versions[0].key}`); } const pairs = pairsOf(A.blocks, B.blocks), text = (r) => textOf([r]).slice(0, 160);
    return { message: pairs.total ? `${pairs.total} 處不一樣：${sayKinds(countKinds(pairs))}` : '兩份一模一樣。', data: { total: pairs.total, changes: pairs.rows.filter((r) => r.type).slice(0, 40).map((r) => ({ type: r.type, before: r.rows.filter((k) => k.a).map((k) => text(k.a)).join('\n'), after: r.rows.filter((k) => k.b).map((k) => text(k.b)).join('\n') })) }, ids: [x.id, y?.id].filter(Boolean), open: `#/writer/compare?a=${encodeURIComponent(A.ref)}&b=${encodeURIComponent(B.ref)}` };
  },
  async today({ book: b, days = 7 }) {
    const all = books(); if (!all.length) return { message: '還沒有寫作作品。', open: '#/writer' }; const book = need(b), parts = partsOf(book.id), part = lastPart(book, parts), n = wroteOn(b ? [book] : all), goal = book.goal?.day;
    return { message: `${n ? `今天寫了 ${fmtCount(n)} 字` : '今天還沒開始寫'}${goal && n ? `（目標 ${fmtCount(goal)}）` : ''}。「${bookName(book)}」寫到${part ? `「${partName(book, part, parts)}」` : '還沒有章節'}，共 ${fmtCount(wordsOf(parts))} 字。`, data: { today: n, days: lastDays(book, Math.min(60, Math.max(1, days))), chapters: flat(parts).filter((r) => r.part.type === 'chapter').map((r) => ({ title: partName(book, r.part, parts), status: statusOf(r.part).name, words: r.part.words, unit: unitOf(book) })), people: peopleOf(book).length, places: placesOf(book).length }, ids: [book.id], open: urlOf(book.id, part?.id) };
  }
};
