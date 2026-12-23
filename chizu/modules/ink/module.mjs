// 手寫：像紙一樣寫。資料就是筆記（type 'ink'），畫面和引擎打開才載。
import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { recWanted } from './want.mjs';

export default defineModule({
  id: 'ink', name: '手寫', en: 'Ink', icon: 'pen-nib', tint: 'cocoa', group: 'make', order: 4, base: import.meta.url, desc: '無限紙、筆壓、套索、筆記錄音同步', keywords: '手寫筆記 塗鴉 畫圖 觸控筆 手繪 五線譜 批註 PDF Apple Pencil',
  kinds: [{ kind: 'inktpl', name: '手寫模板', icon: 'stamp', linkable: false, recent: false, route: () => '#/ink', defaults: { pages: [] } }],
  commands: [
    { id: 'ink.new', title: '拿一張紙手寫', icon: 'pen-line', keywords: '手寫 塗鴉 畫 觸控筆', run: () => go('#/ink/new') },
    { id: 'ink.import', title: '在 PDF 或圖片上寫字', icon: 'file-up', keywords: '批註 講義 課本 註記', run: async () => { const { importFiles } = await import('./shelf.mjs'); importFiles(null, go); } }
  ],
  tools: () => import('./late.mjs').then((m) => m.tools),
  slots: { status: { load: () => recWanted.then(() => import('./status.mjs')), order: 3 } },
  samples: async (ctx) => (await import('./samples.mjs')).addInkSample(ctx)
});
