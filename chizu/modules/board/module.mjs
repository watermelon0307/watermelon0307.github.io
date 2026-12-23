// 參考板。畫面和引擎等打開才載；這裡只登錄資料種類、工具、指令和小工具。
import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const load = () => import('./tools.mjs');
const tool = (name, title, desc, perm, properties, required, more) => ({ name, title, desc, perm, params: { type: 'object', required, properties }, run: async (a, ctx) => (await load())[name](a, ctx), ...more });
const text = (description) => ({ type: 'string', description });
const list = (description) => ({ type: 'array', items: { type: 'string' }, description });
const BOARD = text('參考板的名稱或 id；沒給就是最近打開的那一塊');
const wordsOf = (o) => (o.doc?.nodes || []).flatMap((n) => [n.data?.alt, n.data?.note, n.data?.author, n.data?.text, n.data?.title]);

export default defineModule({
  id: 'board', name: '參考板', en: 'Reference board', icon: 'images-square', tint: 'strawberry', group: 'make', order: 3, base: import.meta.url, desc: '把參考圖攤開來看，取色、翻轉、批註', keywords: 'PureRef 情緒板 圖板 姿勢練習 色票',
  kinds: [{
    kind: 'board', name: '參考板', icon: 'images-square', color: 'strawberry', route: (o) => '#/board/' + o.id,
    text: (o) => [o.title, o.group, ...wordsOf(o)].filter(Boolean).join('\n'),
    sub: (o) => [`${(o.doc?.nodes || []).filter((n) => n.type === 'image').length} 張圖`, o.group].filter(Boolean).join('・'),
    defaults: () => ({ group: '', gray: false, back: null, doc: { nodes: [], edges: [] }, count: 0, seenAt: null })
  }],
  tools: [
    tool('create_board', '開一塊參考板', '建立一塊新的參考板（放參考圖的滿版畫面）。可以順便指定分組，例如角色、場景、服裝', 'create', { title: text('板子的名稱'), group: text('分組：角色、場景、服裝、道具、介面、配色，或自己取') }, ['title'], {
      brief: (a) => `開一塊參考板「${a.title}」`,
      match: (t) => { const m = /^(?:幫我)?(?:開|新增|建立|做)(?:一)?(?:塊|個|張)?(?:新的)?參考板[：:「『\s]*([^」』]*)[」』]?$/.exec(t.trim()); return m ? { args: { title: m[1].trim() || '新的參考板' }, score: 0.9 } : null; }
    }),
    tool('add_reference', '放參考圖', '把圖片放上參考板：給圖片的網址，或已經在芝芝裡的圖（檔案或物件的 id）。會記下來源網址、作者和筆記', 'create', { board: BOARD, urls: list('圖片的網址（要直接連到圖片）'), ids: list('芝芝裡的圖：檔案、相片、收件箱項目的 id'), source: text('圖是從哪個網頁來的'), author: text('作者'), note: text('為什麼留這張') }, [], {
      brief: (a) => `放 ${(a.urls?.length || 0) + (a.ids?.length || 0)} 張參考圖`, bulk: (a) => (a.urls?.length || 0) + (a.ids?.length || 0),
      preview: async (a, ctx) => (await load()).add_preview(a, ctx),
      inbox: { label: '放上參考板', icon: 'images', verb: '放上去', match: async (item) => (await load()).fromInbox(item) }
    }),
    tool('extract_palette', '抓出圖片的顏色', '從參考板上的一張圖抓出 5 到 8 個主要的顏色（HEX）。可以同時放一張色卡在板上，或存成色票', 'create', { board: BOARD, picture: text('哪一張圖：圖的名稱或 id；沒給就用選到的或第一張'), count: { type: 'integer', minimum: 5, maximum: 8, description: '幾個顏色，預設 6' }, place: { type: 'boolean', description: '放一張色卡在圖的下面' }, save: { type: 'boolean', description: '存成色票' } }, [], {
      brief: (a) => `抓${a.picture ? `「${a.picture}」` : '圖片'}的顏色`
    })
  ],
  commands: [
    { id: 'board.open', title: '打開參考板', icon: 'images', keywords: 'PureRef 參考圖 圖板', run: () => go('#/board') },
    { id: 'board.new', title: '新的參考板', icon: 'image-plus', keywords: 'PureRef 參考圖 情緒板', run: () => go('#/board/new') },
    { id: 'board.practice', title: '姿勢練習', icon: 'timer', keywords: '速寫 人體 計時 gesture 30秒', run: () => go('#/board?do=practice') }
  ],
  // 示範：一塊小小的配色參考，圖是當場畫的，不從網路抓
  samples: async (ctx) => (await import('./samples.mjs')).addBoardSample(ctx)
});
