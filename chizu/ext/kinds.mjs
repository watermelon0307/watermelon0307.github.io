// 外掛能做的十四種東西。key：說明書（manifest）裡寫在哪一欄；code：要不要寫程式，不用的是純資料，套用就好。
export const API = '1.0.0';                                                        // 外掛介面的版本，和說明書的 chizu 欄位比

const K = (id, name, icon, key, code, desc) => ({ id, name, icon, key, code, desc });
export const KINDS = [
  K('widget', '小工具', 'layout-dashboard', 'widgets', true, '放在今日頁'),
  K('block', '編輯器區塊', 'blocks', 'blocks', true, '寫筆記時按 / 就能插入'),
  K('importer', '匯入', 'file-input', 'importers', true, '把別的檔案變成芝芝的內容'),
  K('exporter', '匯出', 'file-output', 'exporters', true, '把內容存成別的格式'),
  K('source', '資料來源', 'database-zap', 'sources', true, '把外面的資料讀成一張表'),
  K('calendar', '日曆', 'calendar-days', 'calendars', true, '在日曆多一個行事曆'),
  K('canvas', '畫布', 'pen-tool', 'canvas', true, '畫布的新起點'),
  K('flow', '自動化', 'workflow', 'flows', false, '流程模板與新的節點'),
  K('skill', 'AI 技能', 'wand-sparkles', 'skills', false, '教芝芝一種做事的方法'),
  K('mcp', 'MCP 連接', 'plug', 'mcp', false, '接上外面的 MCP 服務'),
  K('template', '模板', 'stamp', 'templates', false, '筆記與工作區的起點'),
  K('theme', '主題', 'palette', 'themes', false, '換整個介面的顏色'),
  K('mascot', '桌寵造型', 'cat', 'hats', false, '芝芝可以戴的東西'),
  K('language', '語言包', 'languages', 'languages', false, '換介面的文字')
];
export const kindOf = (id) => KINDS.find((k) => k.id === id) || null;
// 說明書裡放零件的欄位；nodes（流程節點）、tools、commands 不是獨立的一種，跟著外掛一起來
export const PART_KEYS = [...KINDS.map((k) => k.key), 'nodes', 'tools', 'commands'];
export const CODE_KEYS = ['widgets', 'blocks', 'importers', 'exporters', 'sources', 'calendars', 'canvas', 'nodes', 'tools', 'commands'];
/** 這個外掛是哪幾種 → ['widget', …] */
export const kindsIn = (m) => KINDS.filter((k) => m[k.key]?.length || (k.id === 'flow' && m.nodes?.length)).map((k) => k.id);
export const needsCode = (m) => CODE_KEYS.some((k) => m[k]?.length);
