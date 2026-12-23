// 檔案的工具：芝芝、流程、按鈕共用。這裡只有說明和聽懂一句話的規則，真的做事在 tool-run.mjs。
import { TYPES } from './types.mjs';

const S = (description, more) => ({ type: 'string', description, ...more }), A = (description) => ({ type: 'array', items: { type: 'string' }, description }), N = (description) => ({ type: 'number', description }), B = (description) => ({ type: 'boolean', description }), obj = (properties, required = []) => ({ type: 'object', properties, required });
const run = (name) => async (args, ctx) => (await import('./tool-run.mjs'))[name](args, ctx), look = (name) => async (args, ctx) => (await import('./tool-run.mjs')).previews[name](args, ctx);
const TYPE = S('種類', { enum: TYPES.map((t) => t.id) }), WHICH = { files: A('哪幾個檔案：檔名或 id'), query: S('或用檔名、內容裡的字來選'), type: TYPE, folder: S('只看這個資料夾裡的') };
// 「找上個月的照片」這種話裡，最後那個詞說的是哪一種檔案
const WORD = [[/照片|圖片|相片|截圖|圖檔/, 'image'], [/影片|錄影/, 'video'], [/錄音檔?|音檔|音樂檔?/, 'audio'], [/pdf/i, 'pdf'], [/word 檔?|文件檔/i, 'doc'], [/excel 檔?|試算表檔?|csv/i, 'sheet'], [/簡報檔?|ppt/i, 'slide'], [/壓縮檔|zip/i, 'archive'], [/設計檔|psd/i, 'design'], [/3d 模型檔?|模型檔/i, 'model'], [/字型檔/, 'font'], [/檔案|附件/, '']], NOUN = '(照片|圖片|相片|圖檔|影片檔?|錄音檔|音檔|pdf|word ?檔|excel ?檔|試算表檔|簡報檔|壓縮檔|zip ?檔?|設計檔|psd|模型檔|字型檔|檔案|附件)';
const typeIn = (w) => WORD.find(([re]) => re.test(w))?.[1] || '', DAYS = [[/今天/, 0], [/昨天|這兩天/, 1], [/這(?:一)?(?:週|周|星期|禮拜)|最近/, 7], [/這個月|上週|上周/, 30], [/上個月/, 60], [/今年/, 365]];
export function findAsk(text) {
  const m = new RegExp(`^(?:請|幫我|芝芝)*(?:找|搜尋|查|列出|打開)(?:一下|出)?(?:我的|所有的?|全部的?)?(.{0,24}?)(?:的)?${NOUN}(?:在哪(?:裡|兒)?)?$`, 'i').exec(text.trim().replace(/[。？?！!]+$/, '')); if (!m) return null;
  let q = m[1].trim(); const day = DAYS.find(([re]) => re.test(q)); if (day) q = q.replace(day[0], '').replace(/^的|的$/g, '').trim(); q = q.replace(/^(?:有|叫|名字有|關於|跟|和)/, '').replace(/(?:有關|相關)$/, '').trim(); return { args: { ...(q && { query: q }), ...(typeIn(m[2]) && { type: typeIn(m[2]) }), ...(day && { days: day[1] }) }, score: q || day || typeIn(m[2]) ? 0.8 : 0.5 };
}
const says = (re, args = {}, score = 0.85) => (t) => { const m = re.exec(t.trim()); return m ? { args: typeof args === 'function' ? args(m) : args, score } : null; };

export const fileTools = [
  { name: 'import_file', title: '收進檔案', icon: 'file-plus', perm: 'create', desc: '把使用者拖進來、分享、打開的檔案交給對的地方：Markdown 變成筆記、行事曆檔給日曆、表格給試算表、牌組給卡片、芝芝的備份去還原，其他收進檔案櫃。檔案一定要由使用者提供。', params: obj({ file: { description: '檔案本身，也可以一次給好幾個' }, keep: B('只收進檔案櫃，不交給別的功能') }, ['file']), run: async ({ file, keep }, ctx) => (await import('./intake.mjs')).takeFile(file, { keep, ask: ctx?.opened === true }) },
  { name: 'find_files', title: '找檔案', icon: 'folder-search', perm: 'read', keywords: '照片 圖片 附件 文件 pdf 在哪', desc: '用檔名、標籤、文件裡的字、種類或日期找檔案，會說在哪裡用到。', params: obj({ query: S('檔名或內容裡的字'), type: TYPE, tag: S('標籤'), folder: S('資料夾名稱'), days: N('最近幾天加入的'), limit: N('最多幾個，預設 30') }), match: findAsk, run: run('find_files') },
  { name: 'rename_files', title: '批次改名', icon: 'pencil-simple', perm: 'update', keywords: '改檔名 編號 日期 取代', desc: '一次改很多檔名。pattern 可以用 {原名} {編號} {日期} {拍攝日期}，例如「旅行 {編號}」；或用 find、replace 取代；或用 names 一個一個指定。副檔名會自己留著。', params: obj({ ...WHICH, pattern: S('新名字的樣子'), find: S('要換掉的字'), replace: S('換成什麼'), names: A('和 files 一樣順序的新名字') }), preview: look('rename_files'), bulk: (a) => a.files?.length || a.names?.length || 9, run: run('rename_files') },
  { name: 'tag_files', title: '幫檔案加標籤', icon: 'tag', perm: 'update', keywords: '標籤 分類', desc: '替檔案加上或拿掉標籤。', params: obj({ ...WHICH, add: A('要加的標籤'), remove: A('要拿掉的標籤') }), preview: look('tag_files'), bulk: (a) => a.files?.length || 9, run: run('tag_files') },
  { name: 'organize_files', title: '整理檔案', icon: 'wand-sparkles', perm: 'update', always: true, keywords: '分類 歸檔 放進資料夾', desc: '把還沒分類的檔案放進資料夾。會先列出每個檔案打算放哪裡、為什麼，使用者同意後才放。plan 可以自己指定：[{ file, folder, why }]。不會刪除任何檔案。', params: obj({ ...WHICH, plan: { type: 'array', description: '自己排好的分法，不給就照檔名、內容和在哪裡用來判斷', items: obj({ file: S('檔名或 id'), folder: S('資料夾名稱'), why: S('為什麼') }, ['file', 'folder']) } }), match: says(/^(?:請|幫我|芝芝)*(?:整理|分類|歸檔)(?:一下)?(?:我的|所有的?|全部的?)?(?:檔案|附件|檔案櫃|下載的檔案)(?:一下)?[。！!]?$/), preview: look('organize_files'), bulk: () => 9, run: run('organize_files') },
  { name: 'find_duplicates', title: '找重複的檔案', icon: 'copy', perm: 'read', keywords: '去重 一樣 相似 清理', desc: '找出內容完全一樣的檔案；similar 會一起找很像的圖。只列出來，不會刪。', params: obj({ similar: B('連很像的圖也找') }), match: says(/(?:找|有沒有|列出|清理?).{0,6}(重複|一樣|相似|很像)的?(?:檔案|照片|圖片|附件)/, (m) => ({ similar: /相似|很像/.test(m[1]) })), run: run('find_duplicates') },
  { name: 'files_space', title: '看檔案佔多少空間', icon: 'chart-pie', perm: 'read', keywords: '容量 空間 大檔案 清理', desc: '各類檔案佔多少、最大的是哪些、有多少沒人在用。', params: obj({}), match: says(/檔案(?:總共|一共)?(?:佔|用)了?多少(?:空間|容量)|(?:哪些|什麼)檔案(?:最大|最佔空間)/), run: run('files_space') },
  { name: 'zip_files', title: '收成一個 zip', icon: 'file-archive', perm: 'create', keywords: '打包 壓縮 封存', desc: '把幾個檔案收成一個 zip，放在檔案櫃。原本的檔案不會動。', params: obj({ ...WHICH, name: S('zip 的名字') }), run: run('zip_files') }
];
