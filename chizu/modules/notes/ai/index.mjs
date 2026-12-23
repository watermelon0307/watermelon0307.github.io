// 筆記助手的入口。筆記頁右邊那一格、「更多」最上面的四個、用 AI 起草。
import { store } from '../../../core/store.mjs';
import { loadCSS, sheet, toast } from '../../../core/ui.mjs';
import { html } from '../../../core/lib.mjs';
import { nameOf, noteFields } from '../data.mjs';
import { AiPanel } from './panel.mjs';
import { startSync } from './sync.mjs';
loadCSS(new URL('./style.css', import.meta.url).href); startSync();
export default AiPanel;

/** 在面板裡直接開某一件事（工具、選單、別的頁面都能用） */
export const openJob = (id, job, api) => sheet(({ close }) => html`<div class="ntai-sheet"><${AiPanel} id=${id} api=${api} start=${job} close=${() => close()} /></div>`, { bare: true, side: true, size: 's', title: '芝芝' });
export const quick = [
  { id: 'summary', label: '摘要', icon: 'list-collapse', run: ({ id, api }) => openJob(id, 'summary', api) },
  { id: 'tasks', label: '抽出待辦', icon: 'list-checks', run: ({ id, api }) => openJob(id, 'tasks', api) },
  { id: 'plan', label: '排進日程', icon: 'calendar-clock', run: ({ id }) => import('./plan.mjs').then((m) => m.openPlan(id)) },
  { id: 'check', label: '筆記體檢', icon: 'stethoscope', run: ({ id, api }) => openJob(id, 'check', api) }
];
/** 幾個整頁的入口，給筆記中心的「更多」用 */
export const pages = [{ id: 'ask', label: '問我的筆記', icon: 'message-circle-question', hash: '#/notes/ask' }, { id: 'unfinished', label: '寫到一半的', icon: 'file-clock', hash: '#/notes/unfinished' }, { id: 'spark', label: '靈感碰撞', icon: 'shuffle', hash: '#/notes/spark' }, { id: 'memories', label: '過去的今天', icon: 'history', hash: '#/notes/memories' }];
/** 建立表單選「AI」：依照說明起草。沒有模型時放最接近的骨架，並且照實說 */
export async function draftWith({ id, prompt }) {
  const want = String(prompt || '').trim(), note = store.peek(id); if (!want || !note) return;
  const { askModel, whyNot, toBlocksOf } = await import('./engine.mjs'), why = whyNot(note), empty = () => !(store.peek(id).blocks || []).some((b) => (b.content || '').trim() && b.content.trim() !== want);
  const put = (blocks, title) => { const fresh = empty(); store.update(id, { ...noteFields({ blocks: fresh ? blocks : [...store.peek(id).blocks, ...blocks] }), ...(!note.title?.trim() || note.title === want ? { title } : {}) }, { label: '起草' }); };
  if (why) { const { nearest } = await import('../templates/make.mjs'), [t] = nearest(want); if (!t) { toast(`${why.text}先自己寫一點，之後再請芝芝幫忙。`, { ms: 5000 }); return; } const { makeFrom } = await import('../templates/index.mjs'), f = await makeFrom(t.id); put(f.blocks, want.slice(0, 40)); toast(`${why.text}先放了「${t.title}」的骨架。`, { undo: true, ms: 6000 }); return; }
  const t = toast('芝芝在起草…', { icon: 'sparkles', ms: 60000 });
  try { const { mdToBlocks } = await import('../../../fmt/md.mjs'), md = await askModel(note, `照這個說明起草一則筆記，寫得具體、可以直接用。第一行用「# 」寫標題，內文用小標題分段；不知道的事實留「（待補）」，不要編造。說明：${want.slice(0, 1500)}`, { text: want }), r = mdToBlocks(md); put(r.blocks.length ? r.blocks : toBlocksOf(md), r.title || want.slice(0, 40)); toast('起草好了，接著改成你的', { undo: true }); } catch (e) { toast(e.message || '這次沒有寫成，再試一次。', { tone: 'bad' }); } finally { t?.close?.(); }
}
export { nameOf };
