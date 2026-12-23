// 芝芝、指令面板、自動化都叫得到的工具。開機就會載入，這裡只放說明和比對，做事的在 act.mjs。
// 專屬助手的對話會帶 session.appId，act.mjs 只讓它碰那一個應用。
import { foldText } from '../../../core/find.mjs';
import { peekApps } from './list.mjs';

const S = (title, more) => ({ type: 'string', title, ...more }), obj = (properties, required = []) => ({ type: 'object', properties, required }), act = (name) => async (a, ctx) => (await import('./act.mjs'))[name](a, ctx);
const APP = S('哪個應用', { description: '應用的名稱或編號（app_…）' }), TABLE = S('哪一種資料', { description: '資料表的名稱；只有一種時可以不寫' }), VALUES = { type: 'object', title: '內容', description: '用欄位名稱當鍵，例如 {"名稱":"星空故事","評分":5}。日期寫 2026-12-24。' };
const named = (text) => { const t = foldText(text); return peekApps().filter((a) => a.title.length > 1 && t.includes(foldText(a.title))).sort((a, b) => b.title.length - a.title.length)[0]; };
const nameOf = (x) => peekApps().find((a) => a.id === x)?.title || x || '';

export const appTools = [
  { name: 'create_app', title: '做一個應用', core: true, perm: 'create', icon: 'magic-wand', keywords: 'App 應用 軟體 小工具 做一個 造物 產生', desc: '照使用者的一句話做出一個真的能用的小應用（有頁面、資料表、搜尋、統計），做好放進「我的應用」。idea 要寫清楚記什麼、有哪些欄位、想看什麼統計。用現成骨架組合，不花額度。要從頭設計時請使用者到造物。',
    params: obj({ idea: S('想做什麼', { long: true, description: '例如：動漫收藏館，記作品、評分、進度、標籤，還有年度回顧' }), name: S('名稱'), look: S('風格', { enum: ['origin', 'berry', 'taro', 'matcha', 'plain', 'star'], description: '原味 草莓 芋泥 抹茶 瑞士極簡 星空' }) }, ['idea']),
    brief: (a) => a.name || a.idea, preview: act('previewCreate'), run: act('createApp'),
    match: (t) => { const s = t.trim(); return /(?:做|建立|建|生成|產生|設計|弄)(?:出|一個|個|一款|一套)*.{0,24}(?:App|應用|小工具|小軟體|軟體)(?:$|[，,。、])/i.test(s) && !/(資料庫|資料表|自動化|流程|筆記)/.test(s) ? { args: { idea: s }, score: 0.94 } : null; } },
  { name: 'modify_app', title: '改造應用', core: true, perm: 'update', always: true, icon: 'wand-sparkles', keywords: '改 加一頁 換風格 加欄位 應用 App', desc: '用一句話改現有的應用：加頁、加欄位、換風格、改名、加提醒。會先列出要改哪裡給使用者看，同意才套用；已經記的資料會留著，也能回到上一版。', params: obj({ app: APP, change: S('要改什麼', { long: true, description: '例如：加一頁年度回顧、換成芋泥紫、多一欄作者' }) }, ['app', 'change']),
    brief: (a) => `「${nameOf(a.app)}」${a.change}`, preview: act('previewModify'), run: act('modifyApp') },
  { name: 'list_apps', title: '列出我的應用', core: true, perm: 'read', icon: 'layout-grid', keywords: '有哪些 我的 應用 App', desc: '列出使用者自己做的應用：名稱、說明、有哪些頁和資料表、各幾筆。', params: obj({ search: S('關鍵字') }), run: act('listApps'), match: (t) => (/(?:哪些|列出|所有|全部|我的).{0,4}(?:應用|App)(?:有哪些)?[?？]?$/i.test(t.trim()) ? { args: {}, score: 0.93 } : null) },
  { name: 'open_app', title: '打開應用', core: true, perm: 'read', icon: 'app-window', keywords: '打開 開啟 啟動 應用 App', desc: '打開使用者自己做的應用。page 是頁的名稱，可以不寫。', params: obj({ app: APP, page: S('哪一頁') }, ['app']), brief: (a) => nameOf(a.app), run: act('openApp'),
    match: (t) => { const m = /^(?:請|幫我)?(?:打開|開啟|啟動|進入)\s*[「『]?(.+?)[」』]?(?:應用|App)?[。!！]?$/i.exec(t.trim()), a = m && peekApps().find((x) => foldText(x.title) === foldText(m[1])); return a ? { args: { app: a.id }, score: 0.97 } : null; } },
  { name: 'app_add_record', title: '在應用裡新增', core: true, perm: 'create', icon: 'plus', keywords: '應用 App 加一筆 記一筆', desc: '在某個應用裡新增一筆或多筆資料。先用 list_apps 看有哪些欄位。', params: obj({ app: APP, table: TABLE, records: { type: 'array', title: '資料', items: VALUES } }, ['app', 'records']), brief: (a) => `「${nameOf(a.app)}」${(a.records || []).map((r) => Object.values(r)[0]).slice(0, 3).join('、')}`, bulk: (a) => a.records?.length || 1, preview: act('previewAdd'), run: act('addRecord') },
  { name: 'app_update_record', title: '修改應用裡的資料', perm: 'update', icon: 'pencil', keywords: '應用 App 改 更新', desc: '修改某個應用裡的一筆或多筆資料。先用 app_query 拿到編號（id）。', params: obj({ app: APP, ids: { type: 'array', title: '哪幾筆', items: { type: 'string' } }, set: { ...VALUES, title: '改成' } }, ['app', 'ids', 'set']), brief: (a) => `${a.ids?.length || 0} 筆`, bulk: (a) => a.ids?.length || 1, preview: act('previewUpdate'), run: act('updateRecord') },
  { name: 'app_delete_record', title: '刪除應用裡的資料', perm: 'delete', always: true, icon: 'trash-2', keywords: '應用 App 刪掉 移除', desc: '把某個應用裡的資料移到垃圾桶，30 天內救得回來。每次都會先問使用者。', params: obj({ app: APP, ids: { type: 'array', title: '哪幾筆', items: { type: 'string' } } }, ['app', 'ids']), brief: (a) => `${a.ids?.length || 0} 筆`, bulk: (a) => a.ids?.length || 1, preview: act('previewDelete'), run: act('deleteRecord') },
  { name: 'export_app', title: '匯出應用', perm: 'read', icon: 'download', keywords: '應用 App 匯出 分享 下載 備份', desc: '把應用存成檔案。as 是 file（給朋友匯入）、html（單一網頁）、pwa（網頁資料夾）、spec（原始規格）。data 為 true 時連資料一起。', params: obj({ app: APP, as: S('格式', { enum: ['file', 'html', 'pwa', 'spec'] }), data: { type: 'boolean', title: '連資料一起' } }, ['app']), brief: (a) => nameOf(a.app), run: act('exportOne') }
];
/** 查資料的工具，由 module.mjs 單獨登記 */
export const queryTool = { name: 'app_query', title: '查應用的資料', core: true, perm: 'read', icon: 'search', keywords: '應用 App 找 查 幾筆 統計 加總 平均', desc: '在某個應用裡找資料或算數字。where 用欄位名稱當鍵，值可以是文字、數字，或 {"gte":4}。calc 是 count、sum、avg、min、max，group 是要分組的欄位。', params: obj({ app: APP, table: TABLE, search: S('關鍵字'), where: { type: 'object', title: '條件' }, sort: S('照哪個欄位排'), desc: { type: 'boolean', title: '大的在前' }, limit: { type: 'number', title: '最多幾筆' }, calc: S('怎麼算', { enum: ['count', 'sum', 'avg', 'min', 'max'] }), field: S('算哪個欄位'), group: S('照哪個欄位分組') }, ['app']),
    brief: (a) => `「${nameOf(a.app)}」${a.search || ''}`, run: act('queryApp'), match: (t) => { const a = named(t); return a && /(?:有|還有|總共|一共)?(?:幾|多少)(?:筆|部|本|個|則|項|條)/.test(t) ? { args: { app: a.id, calc: 'count' }, score: 0.95 } : null; } };
