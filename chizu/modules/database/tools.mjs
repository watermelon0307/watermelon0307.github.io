// 芝芝、指令面板、自動化都叫得到的資料庫工具。開機就會載入，所以這裡只放說明和比對，真正做事的在 work.mjs。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';

const S = (title, more) => ({ type: 'string', title, ...more }), obj = (properties, required = []) => ({ type: 'object', properties, required }), work = () => import('./work.mjs');
const DB = S('哪個資料庫', { description: '資料庫的名稱或編號（collection_…）' }), VALUES = { type: 'object', title: '內容', description: '用欄位名稱當鍵、文字當值，例如 {"名稱":"小王子","作者":"聖修伯里","狀態":"讀完"}。多選與關聯用頓號分開。日期寫 2026-12-24 或 2026-12-24 15:00。' };
const RULES = { type: 'array', title: '條件', items: obj({ field: S('欄位名稱'), op: S('比較', { enum: ['eq', 'ne', 'has', 'lacks', 'gt', 'gte', 'lt', 'lte', 'empty', 'filled', 'today', 'thisWeek', 'nextWeek', 'thisMonth', 'past', 'future'] }), value: S('值') }, ['field', 'op']) };
const FIELD = obj({ name: S('欄位名稱'), type: S('型別', { description: 'text longtext number currency percent progress check select status multi tags date daterange time duration person relation rollup formula rating url email phone file image location vote autonumber created updated' }), options: { type: 'array', title: '選項', items: { type: 'string' } }, done: { type: 'array', title: '算完成的選項', items: { type: 'string' } }, unit: S('單位'), formula: S('公式', { description: '用 {欄位名} 當變數，例如 {單價} * {數量}' }), to: S('關聯到', { description: 'self（自己）、person、task、note、project、現有資料庫的名稱，或 new:名稱' }) }, ['name']);

// ---------- 離線比對 ----------
const list = () => store.all('collection').filter((c) => !c.system), low = (s) => String(s || '').toLowerCase(), short = (t) => t.replace(/(資料庫|資料表|管理器|清單|紀錄|記錄|（.*）)$/, '').trim();
/** 句子裡提到哪一個資料庫：名稱最長的優先；「書單」也對得到「我的書單資料庫」。 */
export function mentioned(text) { const t = low(text); let best = null; for (const c of list()) for (const n of new Set([titleOf(c), short(titleOf(c))])) if (n.length > 1 && t.includes(low(n)) && n.length > (best?.name.length || 0) && !(n !== titleOf(c) && partOfOther(t, n))) best = { c, name: n }; return best; }
// 省掉「資料庫」三個字的簡稱，剛好是別的專案名字的一部分（「遊戲開發」↔「遊戲開發計畫」）：說的是那個專案
const partOfOther = (t, n) => store.all('project').some((p) => { const x = low(titleOf(p)); return x.length > n.length && x.includes(low(n)) && t.includes(x); });
const without = (text, name) => { const i = low(text).indexOf(low(name)); return i < 0 ? text : text.slice(0, i) + ' ' + text.slice(i + name.length); };
const VERB = /(?:再)?(?:加|新增|記|放|補)(?:上|進去|進|到|入)?(?:一筆|一個|一本|一部|一項|一條|資料)?(?:新的)?(?:資料)?/, trim = (s) => s.replace(/^[\s，,：:、「『《的裡中上內]+|[\s，,。」』》]+$/g, '').trim();
/** 「在書單加一筆 小王子，作者 聖修伯里」→ { database, records:[{…}] } */
function matchAdd(text) {
  const m = mentioned(text); if (!m || /(欄位|欄)$/.test(text.trim()) || !VERB.test(text.replace(/筆記|日記|週記|記得|記住/g, '')) || /[?？嗎]$/.test(text)) return null; const names = (m.c.fields || []).map((f) => f.name), into = /^(?:請|幫我)?把?\s*(.+?)\s*(?:加|放|記|收)(?:到|進|入|在)/.exec(text), body = into && low(text).indexOf(low(m.name)) > into[0].length - 1 ? into[1] : trim(without(text, m.name).replace(/^(?:請|幫我|在|到|往|的|\s)+/, '').replace(/^(?:裡面|裡|中|的|\s)+/, '').replace(VERB, ''));
  const parts = body.split(/[，,；;\n]/).map((s) => s.trim()).filter(Boolean); if (!parts.length) return { args: { database: m.c.id }, score: 0.9, ask: [{ field: 'text', text: `要在「${titleOf(m.c)}」加什麼？` }] };
  const rec = {}, options = (m.c.fields || []).flatMap((f) => (f.options || []).map((o) => [o.name, f.name])); parts.forEach((p, i) => { const f = names.filter((n) => low(p).startsWith(low(n))).sort((a, b) => b.length - a.length)[0], v = f && trim(p.slice(f.length).replace(/^\s*(?:是|為|：|:|=)?\s*/, '')), o = options.find(([n]) => n === p); if (f && v) rec[f] = v; else if (o && i) rec[o[1]] = p; else if (!rec['名稱']) rec['名稱'] = trim(p); });
  return { args: { database: m.c.id, records: [rec] }, score: rec['名稱'] ? 0.94 : 0.7 };
}
const rowNamed = (text, within) => { const t = low(text), ok = new Set((within ? [within] : list()).map((c) => c.id)); let best = null; for (const r of store.all('record')) if (ok.has(r.collectionId) && r.title && r.title.length > 1 && r.title.length > (best?.title.length || 0) && t.includes(low(r.title))) best = r; return best; };
/** 「把角色模型的狀態改成已完成」「角色模型標成已完成」 */
function matchSet(text) {
  const m = /^(?:請|幫我|麻煩)?(?:把|將)?\s*(.+?)\s*(?:改成|改為|設成|設為|變成|標成|標記成|標記為|換成|填成|填)\s*[「『]?(.+?)[」』]?(?:吧|了)?[。]?$/.exec(text.trim()); if (!m) return null; const db = mentioned(m[1]), row = rowNamed(m[1], db?.c); if (!row) return null;
  const c = store.peek(row.collectionId), rest = without(m[1], row.title), f = (c?.fields || []).filter((x) => low(rest).includes(low(x.name))).sort((a, b) => b.name.length - a.name.length)[0] || (c?.fields || []).find((x) => x.options?.some((o) => o.name === m[2])); if (!f) return null;
  return { args: { database: c.id, ids: [row.id], set: { [f.name]: m[2] } }, score: low(rest).includes(low(f.name)) || db ? 0.95 : 0.9 };
}
function matchField(text) {
  const m = mentioned(text); if (!m || !/(欄位|欄)/.test(text)) return null; const x = /(?:加|新增|多|補)(?:上|一個|個|一欄|兩個)*\s*(?:叫做?|名為)?\s*[「『]?(.+?)[」』]?\s*(?:的)?(?:(文字|數字|日期|單選|多選|勾選|圖片|附件|評分|網址|人物|金額|進度)?(?:欄位|欄))/.exec(without(text, m.name)); if (!m || !x || !trim(x[1])) return null;
  const T = { 文字: 'text', 數字: 'number', 日期: 'date', 單選: 'select', 多選: 'multi', 勾選: 'check', 圖片: 'image', 附件: 'file', 評分: 'rating', 網址: 'url', 人物: 'person', 金額: 'currency', 進度: 'progress' }; return { args: { database: m.c.id, name: trim(x[1]).replace(/的$/, ''), ...(x[2] ? { type: T[x[2]] } : null) }, score: 0.96 };
}
function matchAsk(text) {
  const m = mentioned(text); if (!m) return null; const rest = without(text, m.name).trim(); if (!rest || VERB.test(rest) || /(改成|設成|刪|自動化|欄位)/.test(rest)) return null; const asks = /(哪些|哪個|多少|幾|什麼|列出|找|查|看看|有沒有|還沒|未|已經|最|嗎|[?？])/.test(rest), words = (m.c.fields || []).some((f) => rest.includes(f.name) || (f.options || []).some((o) => rest.includes(o.name)));
  return asks || words ? { args: { database: m.c.id, query: rest.replace(/^(?:請|幫我|列出|看看|查|找)+/, '').trim() }, score: asks ? 0.92 : 0.8 } : null;
}
const isTable = (t) => { const l = t.trim().split(/\n/); return l.length > 1 && (l.filter((x) => x.includes('\t')).length > l.length * 0.7 || l.filter((x) => /^\s*\|.*\|\s*$/.test(x)).length > l.length * 0.7); };
const DBN = '(?:資料庫|資料表|表格|管理器|管理系統|追蹤表|紀錄表|記錄表)';
// 「問卷回覆資料庫」「簡報素材的資料庫」：夾在中間、可以是名稱一部分的詞。只列得出來的才算，動詞（分析、調查、附、認識…）列不完
const NAMEY = '(?:的|回覆|回應|回饋|填答|報名|結果|答案|素材|模板|範本|樣板|資料|題目|題庫|名單|清單|檔案|圖片|講稿|進度|管理|紀錄|記錄|追蹤){0,3}';
const FORM_FIRST = new RegExp(`^(?:做|建立|建|新增|開|弄|設計|規劃|產生)(?:一個|個|一份|一張)?(?:新的)?(?:表單|問卷|簡報|投影片)(?!${NAMEY}${DBN}(?:[，,。！!：:；;\\s吧]|來|用來|$))`);
const MADE = new RegExp(`^(?:做|建立|建|新增|開(?![啟發始會])|弄|設計|規劃|產生)(?:一個|個|一份|一張)?[^，,。]{0,18}${DBN}`);
// 「做一份筆記附上表格」「做一份報告要有表格」：表格是附在別的東西裡面的
const WITH = new RegExp(`^(?:做|建立|建|新增|開|弄|設計|規劃|產生|寫)(?:一個|個|一份|一張|一篇)?[^，,。]{1,12}?(?:附上?|加上?|配上?|插入|要有|裡面?(?:放|加|要有|有)|含|包含)(?:一個|個|一張|一份|幾個|幾張)?${DBN}[。！!吧\\s]*$`);
// 「做一份關於資料庫的簡報」「做一份資料庫課的筆記」：資料庫後面接「的…簡報」，要做的是後面那一樣
const ABOUT = /^(?:課|的)[^，,。]{0,10}(?:簡報|投影片|問卷|表單|報告|筆記|文章|心得|教學|教材|講義|作業|海報|影片|圖表|圖|說明|介紹|課程|課|考卷|測驗|題目|卡片)$/;
// 「做一份簡報列出三種資料庫」「建一份問卷問大家我的資料庫好不好用」：開頭是要做東西，後面的「列出」「我的」不是要看有哪些資料庫
const MAKE = /^(?:請|幫我|幫忙|麻煩|芝芝|我|想要|想|要)*(?:做|建立|建|新增|弄|設計|規劃|產生|寫)/;
function matchNew(text) {
  const s = text.trim(); if (/(自動化|工作流|網頁|網站|小工具|一筆|加到|加進)/.test(s) || /(欄位|欄)$/.test(s) || /[?？嗎]$|有哪些|有幾|多少|哪一/.test(s)) return null;
  // 要有「建」的意思，而且講在前面：「打開遊戲開發資料庫」裡的「開」和「開發」都不是
  const body = s.replace(/^(?:請|幫我|幫忙|麻煩|芝芝|我們|我|想要|想|要|可以|需要|再|另外)*/, '');
  // 「做一份表單問大家遊戲開發資料庫好不好用」要做的是表單，資料庫只是話裡提到的東西。
  // 例外是「問卷回覆資料庫」「表單管理系統」這種名稱：中間只有像名稱的詞（NAMEY），講完資料庫那個詞這一段就結束。
  // 「做一份簡報分析資料庫」「做一份問卷調查資料庫」「做一份簡報附表格」中間是動作，要做的還是簡報和問卷
  if (FORM_FIRST.test(body) || WITH.test(body)) return null;
  const hit = MADE.exec(body), made = !!hit && !ABOUT.test(body.slice(hit[0].length).replace(/[。！!吧\s]+$/, '')), wants = /(?:管理|記錄|紀錄|追蹤|整理)[^，,。]{1,14}[，,].{0,6}(?:記錄|紀錄|記下|記|包含|要有|欄位)[^，。]{2,}[、及和]/.test(s);
  return made || wants ? { args: { description: s }, score: made ? 0.93 : 0.8 } : null;
}

// ---------- 工具 ----------
const nameOfDb = (w) => { const c = store.peek(w); return c ? titleOf(c) : w || ''; }, pairs = (v) => Object.entries(v || {}).map(([k, x]) => `${k}：${Array.isArray(x) ? x.join('、') : x}`).join('，');
export const databaseTools = [
  { name: 'create_database', title: '建立資料庫', core: true, perm: 'create', icon: 'database', keywords: '資料表 管理器 表格 欄位 設計 記錄 追蹤', desc: '建立一個自訂資料庫（像試算表，可以有單選、日期、圖片、關聯、公式等欄位，也能用看板和圖庫看）。給 fields 就照你設計的建；只給 description 會用內建範本或規則排欄位。',
    params: obj({ description: S('想管理什麼', { long: true }), name: S('名稱'), icon: S('圖示'), title: S('標題欄叫什麼', { description: '例如 書名、角色姓名' }), fields: { type: 'array', title: '欄位', items: FIELD }, records: { type: 'array', title: '先放進去的資料', items: VALUES } }),
    brief: (a) => a.name || a.description || '', preview: async (a) => (await work()).previewCreate(a), run: async (a, ctx) => (await work()).createDatabase(a, ctx), match: matchNew },
  { name: 'list_databases', title: '列出資料庫', core: true, perm: 'read', icon: 'database', keywords: '有哪些 資料表 欄位', desc: '列出使用者的資料庫，附欄位名稱、型別、選項和筆數。要查或改資料庫之前先看這個。', params: obj({ database: S('只看這一個') }),
    run: async (a, ctx) => (await work()).listDatabases(a, ctx), match: (t) => (!MAKE.test(t.trim()) && /(哪些|所有|全部|列出|我的).{0,4}(資料庫|資料表)(有哪些)?[?？]?$|^(資料庫|資料表)有哪些/.test(t.trim()) ? { args: {}, score: 0.94 } : null) },
  { name: 'query_database', title: '查資料庫', core: true, perm: 'read', icon: 'magnifying-glass', keywords: '找 篩選 統計 加總 平均 有幾筆 還沒', desc: '在一個資料庫裡找資料：可以給關鍵字、條件、排序，也能算加總、平均。', params: obj({ database: DB, query: S('關鍵字或一句話', { description: '例如「還沒讀的」「作者是村上春樹」' }), filter: RULES, sort: S('照哪個欄位排'), desc: { type: 'boolean', title: '大的在前' }, fields: { type: 'array', title: '要看哪些欄位', items: { type: 'string' } }, stat: S('算什麼', { enum: ['sum', 'avg', 'min', 'max', 'count'] }), statField: S('算哪個欄位'), limit: { type: 'integer', title: '最多幾筆', default: 50, minimum: 1, maximum: 500 } }, ['database']),
    brief: (a) => `${nameOfDb(a.database)}${a.query ? '：' + a.query : ''}`, run: async (a, ctx) => (await work()).queryDatabase(a, ctx), match: matchAsk },
  { name: 'add_records', title: '新增資料', core: true, perm: 'create', icon: 'plus', keywords: '加一筆 記一筆 放進資料庫', desc: '在資料庫裡新增一筆或多筆。單選沒有的選項會自動加上。', params: obj({ database: DB, records: { type: 'array', title: '資料', items: VALUES }, text: S('一句話', { description: '離線時用：名稱，欄位 值，欄位 值' }) }, ['database']),
    brief: (a) => `「${nameOfDb(a.database)}」${a.records?.length > 1 ? `${a.records.length} 筆` : pairs(a.records?.[0]) || a.text || ''}`, bulk: (a) => a.records?.length || 1, preview: async (a) => (await work()).previewAdd(a), run: async (a, ctx) => (await work()).addRecords(a, ctx), match: matchAdd },
  { name: 'update_records', title: '修改資料', core: true, perm: 'update', icon: 'pencil-simple', keywords: '改成 設成 標成 更新 批次', desc: '修改資料庫裡的一筆或多筆。先用 query_database 拿到編號（ids）再改；也可以用 filter 一次改一批。', params: obj({ database: DB, ids: { type: 'array', title: '哪幾筆', items: { type: 'string' }, description: '資料的編號或完整名稱' }, filter: RULES, set: { ...VALUES, title: '改成' } }, ['database', 'set']),
    brief: (a) => `${(a.ids || []).map((i) => (store.peek(i) ? titleOf(store.peek(i)) : i)).slice(0, 3).join('、')}　${pairs(a.set)}`, bulk: (a) => a.ids?.length || 99, preview: async (a) => (await work()).previewUpdate(a), run: async (a, ctx) => (await work()).updateRecords(a, ctx), match: matchSet },
  { name: 'add_field', title: '加欄位', perm: 'update', icon: 'plus', keywords: '新增欄位 欄 屬性', desc: '在資料庫加一個欄位。不給型別會從名稱猜。', params: obj({ database: DB, ...FIELD.properties }, ['database', 'name']),
    brief: (a) => `「${nameOfDb(a.database)}」加「${a.name}」`, preview: async (a) => (await work()).previewField(a), run: async (a, ctx) => (await work()).addField(a, ctx), match: matchField },
  { name: 'import_table', title: '匯入表格', perm: 'create', icon: 'import', keywords: 'csv excel markdown json 貼上 轉成資料庫', desc: '把一段表格文字（CSV、從試算表複製的、Markdown 表格或 JSON）變成新的資料庫，或加進現有的資料庫。欄位型別會自動判斷。', params: obj({ text: S('表格內容', { long: true }), database: S('放進哪個資料庫', { description: '不給就建一個新的' }), name: S('新資料庫的名稱') }, ['text']),
    brief: (a) => a.name || nameOfDb(a.database) || '新的資料庫', preview: async (a) => (await work()).previewImport(a), run: async (a, ctx) => (await work()).importText(a, ctx), match: (t) => (isTable(t) ? { args: { text: t }, score: 0.9 } : /^(?:請|幫我)?(?:把)?(?:這個|這份|這張)?(?:表格|試算表|csv|excel)?(?:匯入|轉成|變成)(?:成)?(?:一個)?(?:新的)?(?:資料庫|表格|csv|excel)/i.test(t.trim()) ? { args: {}, score: 0.86, ask: [{ field: 'text', text: '把表格貼上來，第一列放欄位名稱。' }] } : null) },
  { name: 'delete_records', title: '刪除資料', perm: 'delete', icon: 'trash', keywords: '移除 刪掉', desc: '把資料庫裡的幾筆移到垃圾桶，30 天內可以放回來。', params: obj({ database: DB, ids: { type: 'array', title: '哪幾筆', items: { type: 'string' } } }, ['database', 'ids']),
    brief: (a) => (a.ids || []).map((i) => (store.peek(i) ? titleOf(store.peek(i)) : i)).slice(0, 3).join('、'), bulk: (a) => a.ids?.length || 1, preview: async (a) => (await work()).previewDelete(a), run: async (a, ctx) => (await work()).deleteRecords(a, ctx),
    match: (t) => { const m = /^(?:請|幫我)?(?:把|從)?.*(?:刪除|刪掉|移除)/.test(t.trim()) && mentioned(t), row = m && rowNamed(without(t, m.name), m.c); return row ? { args: { database: m.c.id, ids: [row.id] }, score: 0.93 } : null; } }
];
