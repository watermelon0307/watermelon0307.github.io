// 模組清單。每個模組一個資料夾：module.mjs（輕量：名稱、工具、指令）、view.mjs（打開才載入）、style.css。
// 新增模組：建好資料夾，在這裡加上名稱就好。一個模組壞掉不會影響其他的。
import { regSig, modules } from '../core/registry.mjs';
import '../core/kinds.mjs';
export const LIST = [
  'today', 'inbox', 'calendar', 'tasks', 'remind', 'notes', 'projects', 'planner', 'habits', 'focus', 'journal', 'spaces',
  'canvas', 'sticky', 'board', 'ink', 'sheet', 'slides', 'writer', 'snippets', 'creator', 'story', 'genesis', 'gallery',
  'academy', 'cards', 'brain', 'research', 'reader', 'clipper',
  'ledger', 'health', 'kitchen', 'wardrobe', 'things', 'garden', 'pets', 'home', 'travel', 'collection', 'memories',
  'chat', 'agents', 'flow', 'media', 'voice', 'meeting', 'mail',
  'files', 'database', 'forms', 'pdf', 'clipboard', 'capture', 'scan', 'translate', 'calc', 'toolbox', 'vault', 'datalab', 'time', 'site', 'objects',
  'countdown', 'post', 'memo', 'album', 'fonts', 'assets', 'prompts', 'recorder', 'subtitles', 'lamp', 'bookmarks', 'contacts', 'events', 'idcards', 'receipts', 'subs', 'wishes', 'keepsake', 'wallcal', 'bottle', 'mood', 'decide', 'noise', 'dashboards', 'thinking', 'lexicon', 'flowroom',
  'apps', 'settings', 'themes', 'sync', 'history', 'trash', 'store', 'templates', 'mascot', 'dev'
];
// 別人也會這樣叫它。搜尋、全部功能、「打開行事曆」都認得；模組自己寫的 alias 照樣有效
const ALSO = Object.entries({
  calendar: '行事曆 日曆 月曆 行程 行程表', tasks: '任務 代辦 待辦事項 待辦清單', remind: '鬧鐘 提醒 鬧鈴', notes: '筆記本', projects: '專案管理', planner: '計畫中心 目標', habits: '習慣', focus: '番茄鐘 自習室', journal: '日記 手帳本', spaces: '空間 工作區 情境',
  canvas: '白板 無限畫布', sticky: '便利貼', board: '情緒板', ink: '手寫筆記 手寫板', sheet: '表格', slides: '投影片', writer: '寫作工作室 小說', snippets: '程式碼', creator: '角色', genesis: '造物坊', gallery: '展覽', academy: '學習 題庫', cards: '閃卡 單字卡 字卡',
  brain: '知識庫', research: '研究 文獻', reader: '閱讀器 電子書', clipper: '剪藏', ledger: '帳本 記帳本', kitchen: '冰箱', wardrobe: '電子衣櫃', things: '收納', garden: '植物', home: '家事', travel: '旅遊', collection: '收藏', memories: '回憶', flow: '工作流 自動化工作室',
  media: '影音庫 影片', meeting: '會議室', mail: '郵件 信箱 電子郵件', files: '檔案 文件櫃 檔案管理', database: '資料表', forms: '問卷', pdf: 'PDF', clipboard: '剪貼板', capture: '截圖', scan: '掃描 掃描器', translate: '翻譯器', calc: '計算機 計算器 換算', toolbox: '工具', vault: '密碼 密碼管理',
  time: '時間紀錄', site: '網站', objects: '物件', countdown: '倒數日', post: '未來信', memo: '便條 便條紙', album: '相簿 照片', fonts: '字體 字型', assets: '素材 素材庫', prompts: '提示詞', recorder: '錄音', subtitles: '字幕', contacts: '聯絡人 通訊錄 名片', events: '活動', idcards: '證件',
  receipts: '收據 發票', subs: '訂閱', wishes: '願望 願望清單', keepsake: '紀念日', bottle: '靈感', mood: '心情', decide: '抽籤 轉盤', noise: '環境音', lexicon: '單字 單字本 詞庫', flowroom: '流程圖', apps: '應用中心 功能', settings: '偏好設定', themes: '主題 外觀', sync: '同步 備份',
  history: '歷史紀錄 版本紀錄', trash: '回收站 回收桶 資源回收桶', store: '商店 外掛商店', templates: '模板 範本 模板工坊', mascot: '芝芝桌寵', dev: '開發者'
});
export async function loadModules(list = LIST) {
  const bad = []; await Promise.all(list.map((id) => import(`./${id}/module.mjs`).catch((e) => { console.error(`模組「${id}」沒有載入`, e); bad.push(id); })));
  for (const [id, names] of ALSO) { const m = modules.get(id); if (m) m.also = names.split(' '); }
  const o = new Map([...modules].sort((a, b) => list.indexOf(a[0]) - list.indexOf(b[0]))); modules.clear(); o.forEach((v, k) => modules.set(k, v)); regSig.value = regSig.peek() + 1; return bad;
}
