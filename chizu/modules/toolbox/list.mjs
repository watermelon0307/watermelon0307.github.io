// 工具箱裡有哪些工具。一個工具一格，網址是 #/toolbox/<id>；用到才載入。
const from = (file, name) => () => import(`./items/${file}.mjs`).then((m) => m[name]);
export const GROUPS = [{ id: 'text', name: '文字與檔案', tone: 'cheese' }, { id: 'look', name: '圖片與顏色', tone: 'strawberry' }, { id: 'day', name: '隨手用', tone: 'matcha' }, { id: 'code', name: '寫程式', tone: 'sea' }];
export const ITEMS = [
  { id: 'text', name: '文字整理', icon: 'case-sensitive', group: 'text', kw: '字數 統計 去重複 排序 大小寫 全形 半形 簡繁 空白 取代 編號', load: from('text', 'Text') },
  { id: 'diff', name: '比對文字', icon: 'git-compare', group: 'text', kw: '差異 比較 diff 兩段', load: from('text', 'Diff') },
  { id: 'csv', name: '表格檔', icon: 'table', group: 'text', kw: 'CSV TSV Excel 檢視 轉換 亂碼 Big5', load: from('csv', 'Csv'), wide: true },
  { id: 'markdown', name: 'Markdown', icon: 'file-text', group: 'text', kw: 'md 預覽 HTML', load: from('text', 'Markdown'), wide: true },
  { id: 'numerals', name: '大寫金額', icon: 'banknote', group: 'text', kw: '羅馬數字 國字 支票 中文數字 壹貳參', load: from('small', 'Numerals') },
  { id: 'lorem', name: '假文', icon: 'text-quote', group: 'text', kw: 'lorem ipsum 填充 排版 假字', load: from('small', 'Lorem') },
  { id: 'rename', name: '批次改名', icon: 'text-cursor-input', group: 'text', kw: '檔名 重新命名 編號 改檔名', load: from('files', 'Rename') },
  { id: 'dupes', name: '找重複檔案', icon: 'files', group: 'text', kw: '一樣的 清理 空間', load: from('files', 'Dupes') },
  { id: 'image', name: '圖片', icon: 'image', group: 'look', kw: '壓縮 裁切 轉檔 EXIF 位置 拼貼 邊框 縮小 webp jpg png', load: from('image', 'Images') },
  { id: 'color', name: '顏色', icon: 'palette', group: 'look', kw: '取色 吸管 色碼 HEX RGB HSL 對比 色階 色票 配色', load: from('color', 'Color') },
  { id: 'qr', name: 'QR Code', icon: 'qr-code', group: 'look', kw: '二維碼 條碼 wifi 名片 掃描', load: from('qr', 'QrMaker') },
  { id: 'magnify', name: '放大鏡', icon: 'zoom-in', group: 'look', kw: '看小字 鏡頭 手電筒', load: from('device', 'Magnify') },
  { id: 'draw', name: '抽籤與骰子', icon: 'dices', group: 'day', kw: '抽獎 隨機 決定 分組 硬幣 擲骰', load: from('play', 'Draw') },
  { id: 'timer', name: '倒數與碼錶', icon: 'timer', group: 'day', kw: '計時器 鬧鐘 stopwatch 泡麵', load: from('play', 'Timer') },
  { id: 'unit', name: '換算', icon: 'arrow-left-right', group: 'day', kw: '單位 公分 英吋 匯率 時區 尺寸', go: '#/calc/convert' },
  { id: 'calc', name: '計算機', icon: 'calculator', group: 'day', kw: '加減乘除 科學 算式', go: '#/calc' },
  { id: 'ruler', name: '螢幕尺', icon: 'ruler', group: 'day', kw: '量長度 公分 英吋 校正', load: from('device', 'Ruler'), bare: true },
  { id: 'keys', name: '鍵盤測試', icon: 'keyboard', group: 'day', kw: '按鍵 壞掉 沒反應', load: from('device', 'Keys') },
  { id: 'av', name: '麥克風與鏡頭', icon: 'mic', group: 'day', kw: '收音 喇叭 視訊 測試 開會前', load: from('device', 'Av') },
  { id: 'json', name: 'JSON', icon: 'braces', group: 'code', kw: '格式化 錯誤 樹狀 路徑 YAML TypeScript 型別 壓縮', load: from('json', 'Json'), wide: true },
  { id: 'regex', name: '正規表示式', icon: 'regex', group: 'code', kw: 'regexp regex 比對 取代 樣式', load: from('regex', 'Regex'), wide: true },
  { id: 'cron', name: 'Cron 排程', icon: 'calendar-clock', group: 'code', kw: '定時 排程 每天 下次執行', load: from('cron', 'Cron') },
  { id: 'api', name: 'API 測試', icon: 'send', group: 'code', kw: 'HTTP 請求 REST GET POST curl webhook', load: from('api', 'Api'), wide: true },
  { id: 'time', name: '時間戳', icon: 'clock', group: 'code', kw: 'unix timestamp ISO 時區 毫秒', load: from('dev', 'Time') },
  { id: 'encode', name: '編碼', icon: 'binary', group: 'code', kw: 'Base64 URL HTML Unicode JWT 解碼 轉碼 十六進位', load: from('dev', 'Encode'), wide: true },
  { id: 'hash', name: '雜湊校驗', icon: 'hash', group: 'code', kw: 'MD5 SHA CRC 檢查碼 下載檔案 驗證', load: from('dev', 'Hash') },
  { id: 'id', name: 'UUID 與密碼', icon: 'key-round', group: 'code', kw: '亂數 隨機 代號 密碼產生器 nanoid', load: from('dev', 'Ids') }
];
export const itemOf = (id) => ITEMS.find((t) => t.id === id);
export const toneOf = (item) => GROUPS.find((g) => g.id === item.group).tone;
export function findItems(q) {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return [];
  const score = (t) => { const name = t.name.toLowerCase(), all = `${name} ${t.id} ${t.kw.toLowerCase()}`; return words.every((w) => all.includes(w)) ? (name.startsWith(words[0]) ? 3 : name.includes(words[0]) ? 2 : 1) : 0; };
  return ITEMS.map((t) => [score(t), t]).filter(([s]) => s).sort((a, b) => b[0] - a[0]).map(([, t]) => t);
}
