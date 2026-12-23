// 請芝芝：續寫、改寫、潤稿、給方向、口吻檢查、第一個讀者提問。結果一律先看差異，寫的人說了算。沒有模型時只列離線做得到的。
import { html } from '../../core/lib.mjs';
import { go } from '../../core/router.mjs';
import { canShareWithAI } from '../../core/registry.mjs';
import { Btn, menu, sheet, toast, prompt, loadCSS } from '../../core/ui.mjs';
import { newBlock } from '../../fmt/blocks.mjs';
import { aiReady, complete } from '../../ai/agent.mjs';
import { wrapData } from '../../ai/context.mjs';
import { store } from '../../core/store.mjs';
import { shortId } from '../../core/id.mjs';
import { nowISO } from '../../core/time.mjs';
import { partsOf, peopleOf, partName, savePart, keep, chaptersOf, clueState } from './data.mjs';
import { textOf, plainOf } from './count.mjs';
import { reviewBlocks } from './review.mjs';
import { isLine } from './script/format.mjs';
import { readerAsks } from './asks.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const RULE = '你是小說家與編劇的編輯助手。守則：照作者原本的語氣、用詞、人稱與時態寫，不評論、不說教；不要加作者沒有提過的重大設定；用台灣繁體中文與全形標點，對話用「」；只輸出成品，不要前言、說明或標題。';
const busy = new Set();
async function ask(key, opts) {
  if (busy.has(key)) { toast('芝芝還在寫，等一下'); return null; } busy.add(key); const stop = new AbortController(), t = toast('芝芝正在想…', { icon: 'sparkles', ms: 90000, action: { label: '停止', run: () => stop.abort() } });
  try { const said = await complete({ use: 'write', system: RULE, signal: stop.signal, ...opts }); return (typeof said === 'string' ? said.trim() : said) || null; }                        // 要 JSON 的時候拿到的已經是物件
  catch (e) { if (!stop.signal.aborted) toast(e.code === 'none' ? '還沒有可以用的模型' : /[\u4e00-\u9fff]/.test(e.message) ? e.message : '芝芝沒有回應，等一下再試', { tone: 'bad' }); return null; }
  finally { busy.delete(key); t?.(); }
}
/** 給模型的背景：這本在說什麼、前面發生什麼、有誰。不給 AI 看的作品不會走到這裡 */
export function backdrop(book, part) {
  const rows = chaptersOf(book.id), i = rows.findIndex((r) => r.part.id === part.id), before = rows.slice(Math.max(0, i - 6), i).map((r) => r.part).filter((p) => p.line && canShareWithAI(p)).map((p) => `${partName(book, p)}：${p.line}`), who = peopleOf(book).filter((p) => p.from !== 'creator' || canShareWithAI(store.peek(p.id) || {})).slice(0, 16).map((p) => [p.name, p.role, p.age !== '' && p.age != null && `${p.age} 歲`, p.line, p.say && `說話：${p.say}`].filter(Boolean).join('，'));
  return [book.line && `這本在說：${book.line}`, before.length && `前面發生：\n${before.join('\n')}`, part.line && `這一章要寫：${part.line}`, who.length && `人物：\n${who.join('\n')}`].filter(Boolean).join('\n\n');
}
const talk = (text) => text.replace(/^```\w*\n?|\n?```$/g, '').split(/\n+/).map((l) => l.replace(/^[\s\u3000]+|\s+$/g, '')).filter(Boolean);
const like = (lines, b) => lines.map((content) => newBlock(isLine(b?.type) ? 's-action' : 'paragraph', { content }));
/** 游標在哪一段、選了哪幾段 */
function spotOf(api, part) { const s = api?.surface, ids = s?.targets?.() || [], blocks = (part.review?.blocks || part.blocks); const at = ids.length ? Math.max(...ids.map((id) => blocks.findIndex((b) => b.id === id))) : -1; return { ids: ids.filter((id) => blocks.some((b) => b.id === id)), at: at < 0 ? blocks.length - 1 : at, blocks }; }
async function put(part, before, after, title) {
  const got = await reviewBlocks({ title, before, after, ok: '收下選的' }); if (!got) return false; const now = store.peek(part.id); await keep(part, '芝芝修改前');
  if (now.review) store.update(part.id, { review: { ...now.review, blocks: got } }, { label: title }); else savePart(part.id, got, { label: title }); toast('放進去了', { undo: true }); return true;
}
// ── 寫 ──
export async function writeOn({ book, part, api }, hint = '') {
  const { at, blocks } = spotOf(api, part), before = textOf(blocks.slice(0, at + 1)).slice(-2200), rest = textOf(blocks.slice(at + 1)).slice(0, 500); if (!before.trim() && !part.line && !hint) { toast('先寫一兩句，或先寫這一章的摘要，芝芝才知道往哪裡接'); return false; }
  const out = await ask('go:' + part.id, { prompt: `${wrapData('背景', backdrop(book, part) || '（沒有）')}\n\n${wrapData('前面的內文', before || '（還沒開始）')}${rest ? `\n\n${wrapData('後面已經寫好的', rest)}` : ''}\n\n接著往下寫兩到四段，大約 300 字，接得上前一句，也不要和後面衝突。${hint ? `方向：${hint}` : ''}` }); if (!out) return false;
  return put(part, blocks, [...blocks.slice(0, at + 1), ...like(talk(out), blocks[at]), ...blocks.slice(at + 1)], '續寫');
}
async function rewrite({ book, part, api }, how, title) {
  const { ids, at, blocks } = spotOf(api, part), mine = ids.length ? blocks.filter((b) => ids.includes(b.id)) : [blocks[at]], text = mine.map(plainOf).join('\n'); if (!text.trim()) { toast('先把游標放在要改的那一段，或選幾段'); return false; }
  const out = await ask('re:' + part.id, { prompt: `${wrapData('背景', backdrop(book, part) || '（沒有）')}\n\n${wrapData('要改的段落', text)}\n\n${how} 段落數要和原本一樣（${mine.length} 段），一段一行。` }); if (!out) return false;
  const lines = talk(out), first = blocks.findIndex((b) => b.id === mine[0].id), same = lines.length === mine.length, next = same ? mine.map((b, i) => ({ ...b, content: lines[i] })) : like(lines, mine[0]);
  return put(part, blocks, [...blocks.slice(0, first), ...next, ...blocks.slice(first).filter((b) => !mine.includes(b))], title);
}
// ── 給三個方向 ──
async function roads(c) {
  const { at, blocks } = spotOf(c.api, c.part), out = await ask('rd:' + c.part.id, { json: true, prompt: `${wrapData('背景', backdrop(c.book, c.part) || '（沒有）')}\n\n${wrapData('寫到這裡', textOf(blocks.slice(0, at + 1)).slice(-2200) || '（還沒開始）')}\n\n接下來可以怎麼走？給三個差別很大的方向。輸出 JSON 陣列：[{"title":"八個字以內","what":"會發生什麼，兩句話","why":"這樣寫的好處與代價，一句話"}]` }), list = out && safe(out); if (!list?.length) { if (out) toast('這次沒有想好，再試一次'); return; }
  sheet(({ close }) => html`<div class="wr-roads">${list.slice(0, 3).map((x, i) => html`<section key=${i}><h3>${x.title}</h3><p>${x.what}</p><small>${x.why}</small><${Btn} size="s" onClick=${() => { close(); writeOn(c, `${x.title}。${x.what}`); }}>照這個寫一段</${Btn}></section>`)}</div>`, { title: '接下來的三個方向', size: 'm' });
}
const safe = (j) => (Array.isArray(j) ? j : Object.values(j || {}).find(Array.isArray) || null)?.filter((x) => x && typeof x === 'object') || null;                // 有些模型會在外面再包一層
// ── 口吻檢查 ──
async function voice(c) {
  const who = peopleOf(c.book); if (!who.length) { toast('先在「人物」記下誰怎麼說話'); return; } const text = textOf(c.part.blocks).slice(0, 9000), out = await ask('vo:' + c.part.id, { json: true, prompt: `${wrapData('人物', who.slice(0, 16).map((p) => [p.name, p.age && `${p.age} 歲`, p.job, p.line, p.say && `說話：${p.say}`, p.note?.slice(0, 200)].filter(Boolean).join('，')).join('\n'))}\n\n${wrapData('這一章', text)}\n\n找出不像那個人會說的話，最多 8 句；沒有就輸出空陣列。輸出 JSON 陣列：[{"who":"角色","quote":"原文一字不差","why":"哪裡不像，一句話","better":"比較像他會說的"}]` }), list = out && safe(out); if (!out) return;
  if (!list?.length) { toast('都像他們會說的話'); return; } showLines(c, '這幾句不太像', list.filter((x) => x.quote).map((x) => ({ title: `${x.who}：${x.quote}`, sub: x.why, better: x.better, quote: x.quote })));
}
function showLines(c, title, rows) {
  const fix = (r) => { const part = store.peek(c.part.id), hit = part.blocks.find((b) => (b.content || '').includes(r.quote)); if (!hit) return toast('原文已經改過了，找不到這一句'); return put(part, part.blocks, part.blocks.map((b) => (b === hit ? { ...b, content: b.content.replace(r.quote, () => r.better) } : b)), '改這一句'); };
  sheet(({ close }) => html`<ul class="wr-says">${rows.map((r, i) => html`<li key=${i}><b>${r.title}</b><small>${r.sub}</small>${r.better && html`<p>${r.better}</p>`}<footer>${r.better && html`<${Btn} size="s" onClick=${() => { close(); fix(r); }}>看看改掉的樣子</${Btn}>`}${r.note !== false && html`<${Btn} size="s" kind="plain" onClick=${() => noteDown(c, r)}>記成留言</${Btn}>`}</footer></li>`)}</ul>`, { title, size: 'm' });
}
function noteDown(c, r) { const p = store.peek(c.part.id), hit = p.blocks.find((b) => r.quote && plainOf(b).includes(r.quote)) || p.blocks.find((b) => b.id === r.b) || p.blocks[0]; store.update(p.id, { comments: [...(p.comments || []), { id: shortId(8), b: hit?.id, quote: r.quote || plainOf(hit).slice(0, 40), text: r.better ? `${r.sub}　可以改成：${r.better}` : r.title, at: nowISO(), done: false }] }, { label: '留言' }); toast('記在「筆記」裡了'); }
// ── 第一個讀者 ──
async function reader(c) {
  const text = textOf(c.part.blocks).slice(0, 9000); if (text.trim().length < 60) { toast('再多寫一點，讀者才有東西可以問'); return; } let list = null;
  if (aiReady() && canShareWithAI(c.book)) { const out = await ask('rq:' + c.part.id, { json: true, system: '你是第一次讀到這份稿子的讀者，友善、好奇、誠實。只提問，不替作者改寫。用台灣繁體中文。', prompt: `${wrapData('前面發生的事', backdrop(c.book, c.part) || '（這是開頭）')}\n\n${wrapData('這一章', text)}\n\n讀完之後，你最想問作者的 5 個問題：哪裡看不懂、哪裡好奇、哪裡不相信。輸出 JSON 陣列：[{"q":"問題","quote":"是哪一句讓你想問，原文一字不差"}]` }); if (!out) return; list = safe(out)?.map((x) => ({ title: x.q, sub: x.quote ? `「${x.quote}」` : '', quote: x.quote })); }
  else list = readerAsks(c.book, c.part, { people: peopleOf(c.book), parts: partsOf(c.book.id), open: (c.book.clues || []).filter((x) => clueState(x) === 'open') });
  if (!list?.length) { toast('這一章讀起來很順，沒有想問的'); return; } showLines(c, '讀者想問', list);
}
// ── 文章 ──
async function report(c) {
  const text = textOf(c.part.blocks); if (!text.trim()) { toast('先把手上的資料貼進來'); return; } const { mdToBlocks } = await import('../../fmt/md.mjs'), out = await ask('rp:' + c.part.id, { system: '你是文件編輯。把零碎的文字整理成一份完整、好讀的報告。只能用裡面有的事實，缺的地方寫「（待補：……）」，不要編造。用台灣繁體中文，輸出 Markdown。', prompt: `${wrapData('零碎的資料', text.slice(0, 16000))}\n\n整理成有標題層級、段落通順、重點條列的報告。` }); if (!out) return;
  await put(c.part, c.part.blocks, mdToBlocks(out.replace(/^```\w*\n?|\n?```$/g, ''), { keepTitle: true }).blocks, '整理成報告');
}
async function sumUp(c) { const text = textOf(c.part.blocks); if (!text.trim()) return toast('這裡還沒有內容'); const said = aiReady() && canShareWithAI(c.book) ? await ask('su:' + c.part.id, { prompt: `${wrapData('這一章', text.slice(0, 12000))}\n\n用一到兩句話說這一章發生什麼事。` }) : (await import('../../text/summary.mjs')).summarize(text, { mode: 'short', max: 2 }).text; const t = await prompt({ title: '這一章發生什麼事', value: said || c.part.line || '', multiline: true, ok: '記下來' }); if (t !== null) store.update(c.part.id, { line: t.trim() }, { label: '改摘要' }); return t; }

export function openZhi(anchor, c) {
  const ready = aiReady(), share = canShareWithAI(c.book) && canShareWithAI(c.part), on = ready && share && c.book.style !== 'short', article = c.book.form === 'article';
  const offline = [c.book.style !== 'short' && { label: '整理標點與錯字', icon: 'spell-check', run: () => import('./tidy-view.mjs').then((m) => m.openTidy(c.book, c.part)) }, { label: '檢查一致性', icon: 'list-checks', run: () => go(`#/writer/${c.book.id}/all/check`) }, !on && !article && { label: '讀者會想問什麼', icon: 'message-circle-question-mark', run: () => reader(c) }, !on && { label: '寫一句摘要', icon: 'text-quote', run: () => sumUp(c) }].filter(Boolean);
  if (!on) return menu(anchor, [...offline, '-', share ? (ready ? null : { label: '接上模型，才能續寫和改寫', icon: 'plug-zap', run: () => go('#/agents/models') }) : { label: '這個作品設定成不給芝芝看', icon: 'eye-off', disabled: true }].filter(Boolean), { title: '請芝芝' });
  return menu(anchor, [{ label: '接著寫一段', icon: 'pen-line', run: () => writeOn(c) }, { label: '潤稿', icon: 'wand-sparkles', hint: '只順句子', run: () => rewrite(c, '把這幾段順一順：修病句、去掉贅字，意思、語氣與長度都不變。', '潤稿') },
    { label: '改寫', icon: 'pencil-line', run: async () => { const t = await prompt({ title: '想怎麼改', placeholder: '例如：緊張一點、從他的角度寫', ok: '開始' }); if (t?.trim()) rewrite(c, `照這個要求改寫：${t.trim()}`, '改寫'); } }, '-',
    article ? { label: '整理成完整的報告', icon: 'file-text', run: () => report(c) } : { label: '給三個方向', icon: 'signpost', run: () => roads(c) }, !article && { label: '說話像不像本人', icon: 'message-square-quote', run: () => voice(c) }, { label: '當第一個讀者', icon: 'message-circle-question-mark', run: () => reader(c) }, { label: '寫一句摘要', icon: 'text-quote', run: () => sumUp(c) }, '-', ...offline].filter(Boolean), { title: '請芝芝' });
}
