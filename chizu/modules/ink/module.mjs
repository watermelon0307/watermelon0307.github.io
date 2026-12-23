// 手寫：像紙一樣寫。資料就是筆記（type 'ink'），畫面和引擎打開才載。
import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { matchInk } from './words.mjs';
import { recWanted } from './want.mjs';

const S = { type: 'string' }, load = () => import('./tools.mjs'), id = { ...S, description: '手寫筆記的 id；沒給就是現在打開的那一本' };
const PAPER = { ...S, enum: ['line', 'blank', 'grid', 'dot', 'cornell', 'staff', 'plan'], description: '橫線、空白、方格、點陣、康乃爾、五線譜、一天的計畫' };
const tool = (name, title, desc, perm, properties, more = {}) => ({ name, title, desc, perm, icon: 'pen-line', params: { type: 'object', properties }, run: async (a, ctx) => (await load())[name](a, ctx), ...more });
export default defineModule({
  id: 'ink', name: '手寫', en: 'Ink', icon: 'pen-nib', tint: 'cocoa', group: 'make', order: 4, base: import.meta.url, desc: '無限紙、筆壓、套索、筆記錄音同步', keywords: '手寫筆記 塗鴉 畫圖 觸控筆 手繪 五線譜 批註 PDF Apple Pencil',
  kinds: [{ kind: 'inktpl', name: '手寫模板', icon: 'stamp', linkable: false, recent: false, route: () => '#/ink', defaults: { pages: [] } }],
  commands: [
    { id: 'ink.new', title: '拿一張紙手寫', icon: 'pen-line', keywords: '手寫 塗鴉 畫 觸控筆', run: () => go('#/ink/new') },
    { id: 'ink.import', title: '在 PDF 或圖片上寫字', icon: 'file-up', keywords: '批註 講義 課本 註記', run: async () => { const { importFiles } = await import('./shelf.mjs'); importFiles(null, go); } }
  ],
  tools: [
    tool('create_ink_note', '開一本手寫', '開一本新的手寫筆記並打開它。可以指定紙和標題，也可以先把幾行字打在紙上。', 'create', { title: S, paper: PAPER, shape: { ...S, enum: ['a4', 'wide', 'endless'], description: '一頁一頁、橫的、無限長' }, text: { ...S, description: '先打在紙上的字，可以好幾行' } }, { match: matchInk, brief: (a) => `開一本手寫${a.title ? `「${a.title}」` : ''}` }),
    tool('add_ink_page', '手寫本加一頁', '在一本手寫筆記的最後面加空白頁。', 'create', { id, paper: PAPER, count: { type: 'integer', minimum: 1, maximum: 20 } }, { brief: (a) => `手寫本加 ${a.count || 1} 頁` }),
    tool('ink_to_text', '手寫變成文字', '把一本手寫筆記裡的字讀出來。要有裝置的手寫辨識或看得懂圖的 AI。只讀，不改原本的手寫。', 'read', { id, page: { type: 'integer', description: '第幾頁；沒給就全部' } }, { brief: () => '讀出手寫的字' }),
    tool('ink_to_mindmap', '手寫變成心智圖', '把手寫頁上圈起來的想法和連線變成一張心智圖筆記。原本的手寫不動。', 'create', { id, page: { type: 'integer', description: '第幾頁；沒給就第一頁' } }, { icon: 'network', brief: () => '把手寫的圈圈和線變成心智圖' })
  ],
  slots: { status: { load: () => recWanted.then(() => import('./status.mjs')), order: 3 } },
  samples: async (ctx) => (await import('./samples.mjs')).addInkSample(ctx)
});
