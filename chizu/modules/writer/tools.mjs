// 給芝芝、流程用的寫作工具。這裡只有名稱、參數和聽得懂的說法，做事在 tool-run.mjs（用到才載入）。
const s = (title, more) => ({ type: 'string', title, ...more }), b = (title) => ({ type: 'boolean', title }), n = (title) => ({ type: 'integer', title }), many = (title, items) => ({ type: 'array', title, items }), obj = (properties, required) => ({ type: 'object', properties, ...(required && { required }) });
const BOOK = { book: s('哪個作品（名稱或編號），不給就是最近在寫的') }, PART = { part: s('哪一章（標題、編號或第幾章），不給就是上次寫到的') }, FORMAT = s('格式', { enum: ['docx', 'pdf', 'epub', 'txt', 'md', 'fountain', 'html', 'json'] });
const heavy = () => import('./tool-run.mjs'), run = (name) => async (a, ctx) => (await heavy()).run[name](a || {}, ctx || {}), preview = (name) => async (a) => (await heavy()).preview[name](a || {});
const clean = (t) => String(t || '').trim().replace(/^(?:請|麻煩|幫我|幫忙|可以|我想要?)+/, '').replace(/[。.!！?？]+$/, '').trim(), Q = '[《「『]?', Z = '[》」』]?';
const FORM = [[/論文|長文/, 'article'], [/舞台/, 'script', 'stage'], [/漫畫/, 'script', 'comic'], [/廣播/, 'script', 'radio'], [/短影/, 'script', 'short'], [/劇本|腳本/, 'script', 'film'], [/小說/, 'novel']];
const FILE = [[/word|docx/i, 'docx'], [/pdf/i, 'pdf'], [/epub|電子書/i, 'epub'], [/純文字|txt/i, 'txt'], [/markdown|md$/i, 'md'], [/fountain/i, 'fountain']];
// 「比較兩份文件」沒說哪兩份；「比較甲和乙」「把甲和乙比一下」「甲和乙差在哪」說了是哪兩份
const THING = '(?:文件|文檔|文章|稿子?|稿件|檔案|筆記|章節|版本|合約|契約|報告|企劃書?|講義|word|pdf)', DIFF = '(?:的?(?:差異|不同|差別|內容)|差在哪裡?|哪裡不(?:同|一樣)|有什麼(?:不(?:同|一樣)|差別|差異))', VERB = '(?:比較|對照|比對|對比|比一比)(?:一下|看看)?', NAME = `\\s*${Q}(.+?)${Z}\\s*`;
const TWO = new RegExp(`^(?:${VERB}|看(?:一下)?)(?:這|那)?(?:兩|二|2)\\s*(?:份|個|篇|本|版)(?:不同的?)?${THING}?(?:檔)?${DIFF}?$`, 'i'), VERSUS = [new RegExp(`^${VERB}${NAME}(?:和|跟|與)${NAME}${DIFF}?$`), new RegExp(`^(?:把)?${NAME}(?:和|跟|與)${NAME}(?:拿來)?(?:比較|比對|對照|比)(?:一下|看看)$`), new RegExp(`^${NAME}(?:和|跟|與)${NAME}${DIFF}$`)];
const DOCISH = /(?:v|第|版本)\s*\d|\d\s*版|[初二三定完]稿|[新舊]版|修改?[前後]|\.(?:docx?|pdf|txt|md)$|(?:文件|合約|契約|筆記|企劃書?|報告|稿子?|講義|論文|履歷)$/i;
const known = async (name) => (await heavy()).findBook(name), any = async () => (await heavy()).findBook('');
// 加一章：標題要隔開才算（叫、冒號、逗號、空白或引號）。「加一章的時間」「再加一卷衛生紙」後面黏著的字不是標題
const ADD = new RegExp(`^(?:(?:在|替)\\s*${Q}(.+?)${Z}\\s*(?:裡面?)?)?(?:新增|再加|加上?|開)(?:新的)?(一?個?)(章節|章|場景|卷|集)(?:([，,\\s]*(?:(?:叫做?|標題是?|名字[叫是])[\\s:：]*|[:：]\\s*|[，,]\\s*|\\s+))?([《「『]?)([^》」』\\n]{1,40}?)${Z})?$`);
// 只用逗號、空白隔開或直接接在後面的，要長得像標題：「的時間」「好嗎」「要多久」「，明天再寫」「，然後提醒我」都不是
const NOT_TITLE = /^(?:的|了|吧|嗎|呢|然後|順便|並且|明天|今天|後天|等一下|晚點)|^好[嗎吧了]?$|[嗎呢]$|提醒|記得|再[寫說想]|多久|多少|什麼|怎麼|哪[裡個一]|幾[個天章次]/;
const M = {
  async create(t) { const m = new RegExp(`^(?:新增|建立|開始寫|開|要寫|寫)(?:一|新)?(?:本|部|個|篇|份)?(?:新的?)?((?:長篇|短篇)?小說|(?:電影|影視|舞台|漫畫|短影片)?(?:劇本|腳本)|舞台劇|廣播劇|論文)(?:專案|作品)?[，,\\s]*(?:叫做?|名字[叫是]|書名[叫是]?|標題是?)?[\\s:：]*${Q}([^》」』\\n]{0,40}?)${Z}$`).exec(clean(t)); if (!m) return null; const f = FORM.find(([re]) => re.test(m[1])); return { args: { form: f[1], ...(f[2] && { style: f[2] }), ...(m[2] && { title: m[2] }) }, score: m[2] ? 0.88 : 0.8 }; },
  // 標題直接接在後面的（「在星期三的燈加一章暗房」）只有這樣才算：先說了「在／替＋作品」、真的有那個作品、說的是「一章、一個場景」這種數得出來的。「加章魚」「開集會」不是
  async add(t) {
    const m = ADD.exec(clean(t)); if (!m) return null; const [, book, n, type, sep, quote, title] = m, loose = title && !quote && !/叫|標題|名字|[:：]/.test(sep || '');
    if (loose && (NOT_TITLE.test(title) || (sep === undefined && !(book && (/一/.test(n) || /章節|場景/.test(type)))))) return null; if (!(await known(book))) return null;
    return { args: { ...(book && { book }), type: { 場景: 'scene', 卷: 'volume' }[type] || 'chapter', ...(title && { title }) }, score: 0.86 };
  },
  async go(t) { const m = new RegExp(`^(?:接著寫|續寫|繼續寫|往下寫)\\s*${Q}(.{0,30}?)${Z}$`).exec(clean(t)); return m && (await known(m[1])) ? { args: m[1] ? { book: m[1] } : {}, score: 0.86 } : null; },
  async check(t) { const m = new RegExp(`^(?:檢查|校對)(?:一下)?\\s*${Q}(.{0,30}?)${Z}\\s*(?:的)?(?:稿子|稿件|小說|劇本|一致性|前後(?:有沒有)?(?:矛盾|一致)|名字(?:有沒有)?寫錯)$`).exec(clean(t)); return m && (await known(m[1])) ? { args: m[1] ? { book: m[1] } : {}, score: 0.86 } : null; },
  async out(t) { const m = /^把?\s*[《「『]?(.+?)[》」』]?\s*(?:匯出|存|轉|輸出)(?:成|為|到)?\s*(word|docx|pdf|epub|電子書|純文字|txt|markdown|fountain)(?:檔)?$/i.exec(clean(t)); return m && (await known(m[1])) ? { args: { book: m[1], format: FILE.find(([re]) => re.test(m[2]))[1] }, score: 0.89 } : null; },
  async compare(t) {
    const said = clean(t); if (TWO.test(said)) return { args: {}, score: 0.93 };
    const m = VERSUS.map((re) => re.exec(said)).find(Boolean); if (!m) return null; const [, a, b] = m, { findAny } = await heavy(), found = await Promise.all([findAny(a), findAny(b)]);
    // 找不到也不能丟著不管：名字一看就是文件的，打開比較頁讓人自己選
    return found.every(Boolean) ? { args: { a, b }, score: 0.87 } : [a, b].every((n) => DOCISH.test(n)) ? { args: { a, b }, score: 0.84 } : null;
  },
  async today(t) { return /^(?:我)?今天寫了(?:多少|幾個?)字?$|^寫作進度$|^(?:小說|稿子)寫到哪/.test(clean(t)) && (await any()) ? { args: {}, score: 0.88 } : null; },
  async tidy(t) { const m = new RegExp(`^(?:整理|修正)(?:一下)?\\s*${Q}(.{1,30}?)${Z}\\s*的?標點(?:符號)?$`).exec(clean(t)); return m && (await known(m[1])) ? { args: { book: m[1] }, score: 0.87 } : null; }
};
const the = (a) => (a.book ? `「${a.book}」` : '最近在寫的作品');
export const list = [
  { name: 'create_story_project', title: '新增寫作作品', icon: 'book-open-text', perm: 'create', keywords: '小說 劇本 論文 新書 專案', desc: '開一個新的寫作作品：小說、劇本或長文章。可以一起給章節（標題與這一章要寫什麼）、人物。只建立架構，不會替人寫內文。', params: obj({ title: s('名稱'), form: s('寫什麼：小說、劇本、文章', { enum: ['novel', 'script', 'article'] }), style: s('劇本的種類：影視、舞台、漫畫、廣播、短影片', { enum: ['film', 'stage', 'comic', 'radio', 'short'] }), line: s('一句話介紹'), chapters: many('章節', obj({ title: s('標題'), line: s('這一章要寫什麼'), volume: s('屬於哪一卷') })), people: many('人物', obj({ name: s('名字'), role: s('身分'), age: s('年齡'), note: s('設定') })), outline: s('文章的大綱範本', { enum: ['report', 'paper', 'plan', 'review'] }), vertical: b('直排') }, ['form']), brief: (a) => `新增${{ novel: '小說', script: '劇本', article: '文章' }[a.form] || '作品'}「${a.title || '未命名'}」`, match: M.create, run: run('create') },
  { name: 'add_chapter', title: '加一章', icon: 'file-plus', perm: 'create', keywords: '章節 場景 卷 集', desc: '在作品裡加一章、一個場景或一卷。text 是內文，一行一段；劇本可以用 Fountain 或「名字：台詞」。', params: obj({ ...BOOK, type: s('加什麼', { enum: ['chapter', 'scene', 'volume'] }), title: s('標題'), line: s('這一章要寫什麼'), text: s('內文，一行一段'), after: s('接在哪一章後面') }), brief: (a) => `在${the(a)}加${{ scene: '一個場景', volume: '一卷' }[a.type] || '一章'}${a.title ? `「${a.title}」` : ''}`, match: M.add, run: run('add') },
  { name: 'continue_writing', title: '接著往下寫', icon: 'pen-line', perm: 'update', keywords: '續寫 接下去', desc: '接在一章的最後面往下寫。text 是要接上去的內容（一行一段）；不給 text 就依前文與方向寫一段。只會加在後面，不動原本的字。', params: obj({ ...BOOK, ...PART, text: s('要接上去的內容'), hint: s('往哪個方向寫') }), brief: (a) => `接著寫${the(a)}`, match: M.go, preview: preview('go'), run: run('go') },
  { name: 'check_manuscript', title: '檢查稿子', icon: 'list-checks', perm: 'read', keywords: '一致性 名字 年齡 時間 錯字 校對', desc: '檢查整個作品前後有沒有對不上：名字寫法、年齡、稱謂、時間、用字，還有多少段標點可以整理。只看，不改。', params: obj({ ...BOOK }), brief: (a) => `檢查${the(a)}`, match: M.check, run: run('check') },
  { name: 'tidy_manuscript', title: '整理標點', icon: 'spell-check', perm: 'update', keywords: '全形 半形 引號 刪節號 錯字', desc: '把一章或整個作品的標點與常見錯字整理好：全形標點、「」引號、……刪節號。不改用詞與風格。', params: obj({ ...BOOK, ...PART, all: b('整個作品') }), brief: (a) => `整理${the(a)}的標點`, match: M.tidy, preview: preview('tidy'), run: run('tidy') },
  { name: 'export_manuscript', title: '匯出作品', icon: 'share', perm: 'read', keywords: 'Word PDF EPUB 電子書 純文字 Markdown Fountain', desc: '把作品（或其中一章）存成檔案。pdf 會打開列印視窗的設定。', params: obj({ ...BOOK, part: s('只要哪一章，不給就是整本'), format: FORMAT }, ['format']), brief: (a) => `把${the(a)}存成 ${a.format}`, match: M.out, run: run('out') },
  { name: 'compare_documents', title: '比較兩份文件', icon: 'git-compare', perm: 'read', keywords: '差異 版本 不同 diff', desc: '比較兩份文件（章節、筆記、整個作品，或檔案櫃裡的 Word、PDF、文字檔），或同一份和它的舊版本：加了、刪了、改了、搬動了哪些段落。', params: obj({ a: s('原本的那一份（名稱或編號）；兩份都不給就打開比較頁讓使用者選'), b: s('新的那一份；不給就拿 a 的上一個版本來比') }), brief: (a) => (a.a ? `比較「${a.a}」和${a.b ? `「${a.b}」` : '上一個版本'}` : '比較兩份文件'), match: M.compare, run: run('compare') },
  { name: 'writing_today', title: '看寫作進度', icon: 'feather', perm: 'read', keywords: '字數 今天 進度 目標', desc: '今天寫了多少字、最近在寫哪個作品、寫到哪一章、每一章的狀態。', params: obj({ ...BOOK, days: n('往回看幾天') }), brief: () => '看寫作進度', match: M.today, run: run('today') }
];
