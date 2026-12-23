// 搜尋列打「cheese 中文」「起司的英文怎麼說」：不用連網的直接給答案，要用模型的給一個按了就翻的項目。
import { detect, nameOfLang, readLang } from './langs.mjs';
import { readAsk } from './pieces.mjs';
export async function findTranslation(q) {
  const ask = readAsk(q, readLang); if (!ask?.text || ask.text.length > 600) return []; const [{ waysFor, translate }, { openText, targetOf }, { copyText, toast }] = await Promise.all([import('./engine.mjs'), import('./state.mjs'), import('../../core/ui.mjs')]), from = detect(ask.text)?.id || null, to = ask.to || targetOf({ to: '' }, from); if (!from || from === to) return [];
  const open = () => openText({ text: ask.text, to }), free = (await waysFor(from, to)).find((w) => w.way !== 'model' && !w.needs); if (!free) return [{ id: 'tr', icon: 'translate', title: `翻成${nameOfLang(to)}`, sub: ask.text, run: open }];
  try { const r = await translate({ text: ask.text, from, to, way: free.way }); return [{ id: 'tr', icon: 'translate', title: r.text, sub: `${nameOfLang(from)} → ${nameOfLang(to)}・按下去複製`, run: async () => { if (await copyText(r.text)) toast('複製好了'); } }, { id: 'tr-open', icon: 'maximize-2', title: '在翻譯頁打開', sub: ask.text, run: open }]; } catch { return [{ id: 'tr', icon: 'translate', title: `翻成${nameOfLang(to)}`, sub: ask.text, run: open }]; }
}
