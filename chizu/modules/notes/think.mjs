// 請芝芝對一篇筆記做的事：重點、待辦、標題、標籤、翻譯、問這一篇。沒有連接模型時用裝置上的文字引擎；要動到內文的一律先給差異預覽。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { tools, runTool } from '../../core/registry.mjs';
import { fmtRelDay } from '../../core/time.mjs';
import { sheet, menu, toast, copyText, Btn, Check, Chip } from '../../core/ui.mjs';
import { aiReady, complete } from '../../ai/agent.mjs';
import { wrapData } from '../../ai/context.mjs';
import { newBlock } from '../../fmt/blocks.mjs';
import { mdToBlocks, blocksToMd } from '../../fmt/md.mjs';
import { textOf, nameOf, setBlocks, renameLinks, makeNote, tagsOf, looseTodos, todosToTasks } from './data.mjs';

const list = (s) => s.split('\n').map((x) => x.replace(/^\s*(?:[-*•・]|\d+[.、)])\s*/, '').trim()).filter(Boolean), ZH = '使用台灣的繁體中文，除非原文是別種語言。只輸出結果，不要前言。';
export async function summaryOf(text, { title = '', count = 5, signal, local = false } = {}) {
  if (!local && aiReady('write', 'know')) { try { const t = await complete({ area: 'know', prompt: `整理這篇筆記最重要的 ${count} 點，一行一點，每點一句完整的話，不要編造。\n\n${wrapData(title || '筆記', text.slice(0, 60000))}`, system: ZH, use: 'write', signal }); const points = list(t).slice(0, count + 2); if (points.length) return { points, by: 'model' }; } catch (e) { if (e.name === 'AbortError') throw e; } }
  const { summarize } = await import('../../text/summary.mjs'), r = summarize(text, { mode: 'points', max: count }); return { points: r.points, by: 'local', reason: r.reason };
}
async function titlesOf(text) {
  if (aiReady('write', 'know')) { try { const t = await complete({ area: 'know', prompt: `替這篇筆記取三個標題，每個 20 個字以內，一行一個，不要引號。\n\n${wrapData('筆記', text.slice(0, 12000))}`, system: ZH, use: 'write' }), l = list(t).map((x) => x.replace(/^[「『"]|[」』"]$/g, '')).slice(0, 4); if (l.length) return l; } catch { /* 改用裝置上的 */ } }
  const [{ suggestTitle }, { keywords }] = await Promise.all([import('../../text/title.mjs'), import('../../text/keywords.mjs')]), a = suggestTitle(text), k = keywords(text, { top: 3 }).map((x) => (typeof x === 'string' ? x : x.text || x.word)).filter(Boolean); return [...new Set([a, k.length > 1 && k.slice(0, 2).join('與'), k[0] && `${k[0]}筆記`].filter(Boolean))];
}

function Points({ points, by, close, put }) {
  const [off, set] = useState(new Set()), on = points.filter((_, i) => !off.has(i)), flip = (i) => set((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  return html`<div class="nt-think"><ul class="nt-picks">${points.map((p, i) => html`<li key=${i}><${Check} on=${!off.has(i)} label=${p} onChange=${() => flip(i)} /><span onClick=${() => flip(i)}>${p}</span></li>`)}</ul>${by === 'local' && html`<p class="cz-dim">這些是從原文挑出來的句子。連接 AI 模型後，芝芝會用自己的話整理。</p>`}<footer><${Btn} icon="copy" onClick=${async () => { if (await copyText(on.map((p) => '- ' + p).join('\n'))) toast('已複製', { icon: 'check' }); close(); }}>複製</${Btn}><${Btn} kind="primary" disabled=${!on.length} onClick=${() => { put(on); close(); }}>放在最前面</${Btn}></footer></div>`;
}
function Todos({ found, close, put }) {
  const [off, set] = useState(new Set()), on = found.filter((_, i) => !off.has(i)), flip = (i) => set((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  return html`<div class="nt-think"><ul class="nt-picks">${found.map((t, i) => html`<li key=${i}><${Check} on=${!off.has(i)} label=${t.title} onChange=${() => flip(i)} /><span onClick=${() => flip(i)}>${t.title}${t.due && html`<small>${fmtRelDay(t.due)}</small>`}</span></li>`)}</ul><footer><${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" disabled=${!on.length} onClick=${() => { put(on); close(); }}>放進待辦${on.length ? `（${on.length}）` : ''}</${Btn}></footer></div>`;
}
function Tags({ id, found, close }) {
  const [on, set] = useState(new Set(found.slice(0, 3))), flip = (t) => set((s) => { const n = new Set(s); if (n.has(t)) n.delete(t); else n.add(t); return n; });
  return html`<div class="nt-think"><div class="cz-chips">${found.map((t) => html`<${Chip} key=${t} icon=${on.has(t) ? 'check' : 'plus'} on=${on.has(t)} onClick=${() => flip(t)}>${t}</${Chip}>`)}</div><footer><${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" disabled=${!on.size} onClick=${() => { const o = store.peek(id); store.update(id, { tags: [...new Set([...(o.tags || []), ...on])] }, { label: '加標籤' }); toast(`加上 ${[...on].map((t) => '#' + t).join(' ')}`, { undo: true }); close(); }}>加上${on.size ? ` ${on.size} 個` : ''}</${Btn}></footer></div>`;
}
const busy = async (text, fn) => { const slow = aiReady('write', 'know') && toast(text, { icon: 'cat', ms: 20000 }); try { return await fn(); } finally { slow && slow(); } };

const JOBS = {
  async points(o) { const r = await busy('芝芝正在看', () => summaryOf(textOf(o), { title: nameOf(o) })); if (!r.points.length) return toast(r.reason || '內容還不長，不用整理'); sheet(({ close }) => html`<${Points} ...${r} close=${close} put=${(l) => { const n = store.peek(o.id); setBlocks(o.id, [newBlock('callout', { tone: 'tip', content: '**重點**' }), ...l.map((content) => newBlock('bullet', { content })), newBlock('divider'), ...n.blocks], { label: '放上重點' }); toast('放在最前面了', { undo: true }); }} />`, { title: '重點', size: 's' }); },
  async todos(o) { const { extractTasks } = await import('../../text/tasks.mjs'), had = new Set(store.linksOf(o.id).map((l) => store.peek(l.id)).filter((x) => x?.kind === 'task').map((t) => t.title)), found = extractTasks(textOf(o), { now: new Date().toISOString() }).filter((t) => !had.has(t.title)); if (!found.length) return toast('沒有找到還沒放進待辦的事'); sheet(({ close }) => html`<${Todos} found=${found} close=${close} put=${(l) => { store.tx(`放進 ${l.length} 件待辦`, () => l.forEach((t) => store.create('task', { title: t.title, due: t.due || null, links: [{ to: o.id, rel: '來源' }] }))); toast(`${l.length} 件放進待辦了`, { undo: true, action: { label: '去看', run: () => go('#/tasks') } }); }} />`, { title: '要做的事', size: 's' }); },
  async title(o, at) { const l = await busy('芝芝正在想標題', () => titlesOf(textOf(o))); if (!l.length) return toast('內容還不夠，先多寫幾句'); menu(at, l.map((t) => ({ label: t, checked: t === o.title, run: () => { store.update(o.id, { title: t }, { label: '改標題' }); if (o.title) renameLinks(o.id, o.title, t); toast('換好標題了', { undo: true }); } })), { title: '挑一個標題' }); },
  async tags(o) { const { suggestTags } = await import('../../text/tags.mjs'), found = suggestTags(`${o.title}\n${textOf(o)}`, { existing: tagsOf.peek().map((t) => t[0]), top: 8 }).map((t) => (typeof t === 'string' ? t : t.tag || t.name)).filter((t) => t && !(o.tags || []).includes(t)); if (!found.length) return toast('想不到更適合的標籤'); sheet(({ close }) => html`<${Tags} id=${o.id} found=${found} close=${close} />`, { title: '建議的標籤', size: 's' }); },
  async translate(o, lang) {
    const { stream } = await import('../../editor/ai.mjs'), md = await stream({ title: `翻成${lang}`, prompt: `把整篇筆記翻譯成${lang}，保留標題、清單與連結的結構。第一行輸出翻譯後的標題，用「# 」開頭。\n\n${wrapData('筆記', blocksToMd({ ...o, title: nameOf(o) }, { frontmatter: false, title: true }))}`, system: '你在翻譯使用者的筆記。只輸出譯文本身，用 Markdown，語氣自然，不要逐字直譯。' }); if (!md) return;
    const r = mdToBlocks(md), n = makeNote({ title: r.title || `${nameOf(o)}（${lang}）`, blocks: r.blocks, folderId: o.folderId, tags: o.tags, links: [{ to: o.id, rel: '翻譯自' }] }); go('#/notes/' + n.id); toast('放在新的一篇', { undo: true });
  }
};
export const thinkJobs = JOBS;
const LANGS = ['英文', '日文', '韓文', '簡體中文', '法文', '西班牙文'];
/** 選單。editor：編輯器的控制中心（改內文用） */
export function askMenu(o, { editor, at }) {
  const has = textOf(o).trim(), ids = () => editor()?.blocks.map((b) => b.id) || [], all = (key) => async () => { const { askItems } = await import('../../editor/ai.mjs'), ed = editor(); if (!ed) return; const it = askItems(ed, ids()).find((x) => x.label === key); it?.run(); }, model = aiReady('write', 'know'), off = !has;
  return [
    { label: '整理重點', icon: 'list', disabled: off, run: () => JOBS.points(o) }, { label: '找出要做的事', icon: 'list-checks', disabled: off, run: () => JOBS.todos(o) }, !o.locked && !o.secret && looseTodos(o).length > 0 && { label: '勾選框放進待辦清單', icon: 'check-circle', run: () => toast(`${todosToTasks(o.id)} 件放進待辦了，兩邊會一起勾`, { undo: true }) }, { label: '想一個標題', icon: 'text-cursor-input', disabled: off, run: () => JOBS.title(o, at) }, { label: '建議標籤', icon: 'tag', disabled: off, run: () => JOBS.tags(o) }, '-',
    !o.locked && !o.secret && { label: '改錯字和標點', icon: 'spell-check', disabled: off, run: all('改錯字和標點') }, !o.locked && !o.secret && model && { label: '改得更順', icon: 'wand-sparkles', disabled: off, run: all('改得更順') }, !o.locked && !o.secret && model && { label: '接著往下寫', icon: 'pen-line', disabled: off, run: all('接著往下寫') }, model && { label: '翻譯', icon: 'languages', disabled: off, sub: LANGS.map((l) => ({ label: l, run: () => JOBS.translate(o, l) })) },
    tools.has('make_cards') && { label: '做成知識卡', icon: 'cards', disabled: off, run: async () => { try { const r = await runTool('make_cards', { id: o.id }, { source: 'user' }); if (r.open) go(r.open); } catch (e) { toast(e.message, { tone: 'bad' }); } } }, '-', { label: '問這一篇', icon: 'message-circle', disabled: off, run: async () => (await import('../../shell/ai.mjs')).toggleAI(true) }
  ].filter(Boolean).filter((x, i, a) => x !== '-' || (i && a[i - 1] !== '-' && i < a.length - 1));
}
