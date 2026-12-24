// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。

const load = () => import('./tools.mjs');
// 認句子的規則用到才載：句子裡連一個相關的字都沒有，就不用問它
const hear = (name, about) => async (t, ctx) => (about.test(t) ? (await import('./say.mjs'))[name](t, ctx) : null);
const tool = (name, title, desc, perm, properties, required, more) => ({ name, title, desc, perm, params: { type: 'object', required, properties }, run: async (a, ctx) => (await load())[name](a, ctx), ...more });
const text = (description) => ({ type: 'string', description });
const list = (description) => ({ type: 'array', items: { type: 'string' }, description });
const BOARD = text('參考板的名稱或 id；沒給就是最近打開的那一塊');

export const tools = [
  tool('create_board', '開一塊參考板', '建立一塊新的參考板（放參考圖的滿版畫面）。可以順便指定分組，例如角色、場景、服裝', 'create', { title: text('板子的名稱'), group: text('分組：角色、場景、服裝、道具、介面、配色，或自己取') }, ['title'], {
    brief: (a) => `開一塊參考板「${a.title}」`,
    match: hear('create', /參考板/)
  }),
  tool('add_reference', '放參考圖', '把圖片放上參考板：給圖片的網址，或已經在芝芝裡的圖（檔案或物件的 id）。會記下來源網址、作者和筆記', 'create', { board: BOARD, urls: list('圖片的網址（要直接連到圖片）'), ids: list('芝芝裡的圖：檔案、相片、收件箱項目的 id'), source: text('圖是從哪個網頁來的'), author: text('作者'), note: text('為什麼留這張') }, [], {
    brief: (a) => `放 ${(a.urls?.length || 0) + (a.ids?.length || 0)} 張參考圖`, bulk: (a) => (a.urls?.length || 0) + (a.ids?.length || 0),
    preview: async (a, ctx) => (await load()).add_preview(a, ctx), match: hear('add', /參考板/),
    inbox: { label: '放上參考板', icon: 'images', verb: '放上去', match: async (item) => (await load()).fromInbox(item) }
  }),
  tool('extract_palette', '抓出圖片的顏色', '從參考板上的一張圖抓出 5 到 8 個主要的顏色（HEX）。可以同時放一張色卡在板上，或存成色票', 'create', { board: BOARD, picture: text('哪一張圖：圖的名稱或 id；沒給就用選到的或第一張'), count: { type: 'integer', minimum: 5, maximum: 8, description: '幾個顏色，預設 6' }, place: { type: 'boolean', description: '放一張色卡在圖的下面' }, save: { type: 'boolean', description: '存成色票' } }, [], {
    brief: (a) => `抓${a.picture && !/^n_/.test(a.picture) ? `「${a.picture}」` : '圖片'}的顏色`, match: hear('palette', /顏色|顔色|配色|色調/)
  })
];
