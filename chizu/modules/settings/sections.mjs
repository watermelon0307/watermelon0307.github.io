// 設定頁有哪些節。自己的寫在 OWN；其他模組在 defineModule 的 settings 登錄，照 order 排進來。
// items 給搜尋用：id 對應畫面上的 data-set，keywords 是別稱。登錄的節沒寫 items 時看 EXTRA（用畫面上的字找到那一行）。
import { modules, isOn, regSig } from '../../core/registry.mjs';

const items = (list) => list.map(([id, title, keywords = '']) => ({ id, title, keywords }));
const own = (id, title, icon, order, load, list = [], keywords = '') => ({ id, title, icon, order, load, keywords, items: items(list) });
export const OWN = [
  own('account', '我與帳號', 'user', 1, () => import('./account.mjs'), [['avatar', '頭像', '照片 大頭貼 圖片'], ['name', '稱呼', '名字 暱稱 怎麼叫我'], ['about', '讓芝芝認識你', '自我介紹 關於我 背景'], ['warmth', '餘溫帳號', '登入 登出 帳戶'], ['coins', '虹幣', '點數 餘額 錢'], ['usage', '今天用了多少', '額度 次數 用量 對話']], '個人 帳戶 登入'),
  own('nav', '側欄與底部列', 'panel-left', 3, () => import('./nav.mjs'), [['pins', '側欄', '釘選 常用 選單 導覽'], ['bar', '手機底部列', '底欄 導覽列 tab'], ['full', '側欄只留圖示', '收合 窄']], '選單 導覽 釘選 排序'),
  own('keys', '快捷鍵', 'keyboard', 4, () => import('./keys.mjs'), [['keylist', '改快捷鍵', '熱鍵 組合鍵 鍵盤'], ['keyreset', '全部還原成預設', '重設']], '熱鍵 組合鍵 鍵盤 指令'),
  own('time', '時間與日曆', 'calendar-clock', 10, () => import('./time.mjs'), [['tz', '時區', '當地時間 國家 旅行 出國'], ['week', '一週從哪天開始', '星期一 星期日 週日 週起始'], ['lunar', '農曆與節氣', '陰曆 初一 十五'], ['hours', '工作時間', '上班 下班 可安排 時段'], ['buffer', '行程之間留空檔', '交通 緩衝 路程'], ['step', '一格多久', '格線 間隔 分鐘'], ['protect', '留給自己的時間', '休息 保護 午休 睡覺 不要排']], '行事曆 日期'),
  own('remind', '提醒', 'bell', 11, () => import('./remind.mjs'), [['allow', '通知權限', '允許 封鎖 打開通知'], ['pet', '芝芝桌寵說提醒', '小貓 泡泡'], ['card', '提醒卡', '畫面裡 滑出來'], ['system', '系統通知', '跳出 桌面通知'], ['sound', '提醒的聲音', '音效 靜音 鈴聲'], ['quiet', '安靜時段', '勿擾 免打擾 睡覺 夜間'], ['push', '關著也提醒我', '推播 背景 離線'], ['watch', '手錶也提醒', '手錶 智慧手錶 震動'], ['mail', '寄電子郵件提醒', '電子郵件 寄信 信箱 email'], ['lock', '鎖定畫面', '鎖定畫面 小工具 桌面'], ['detail', '推播寫出內容', '標題 隱私'], ['try', '試一則', '測試']], '通知 鬧鐘 推播 勿擾'),
  own('voice', '語音', 'mic', 13, () => import('./voice.mjs'), [['lang', '聽寫的語言', '中文 英文 日文 粵語 辨識'], ['speaker', '朗讀的聲音', '人聲 男聲 女聲'], ['rate', '朗讀速度', '語速 快慢'], ['listen', '試聽', '播放']], '聽寫 朗讀 說話 麥克風'),
  own('privacy', '隱私與上鎖', 'shield', 80, () => import('./privacy.mjs'), [['local', '純本機模式', '離線 不連外 不上傳'], ['kinds', '芝芝能看哪些資料', 'AI 讀取 私密 健康'], ['perms', '芝芝能做哪些事', '權限 允許 詢問 刪除'], ['secrets', '金鑰與密碼', 'token api key 憑證'], ['device', '相機、麥克風與位置', '權限 定位 裝置'], ['lock', '上鎖', '密碼 PIN 圖形 指紋 臉部 face id'], ['after', '離開多久後上鎖', '自動鎖 時間'], ['bio', '指紋或臉部', 'touch id face id windows hello']], '安全 密碼 權限 指紋'),
  own('data', '資料與儲存', 'hard-drive', 90, () => import('./data.mjs'), [['space', '用了多少空間', '容量 大小 儲存空間'], ['kinds2', '各種資料各多少', '數量 統計'], ['persist', '請瀏覽器不要清掉', '永久 保留 持久'], ['unused', '沒有用到的附件', '清理 圖片 檔案'], ['samples', '範例資料', '示範 清除 放入'], ['sync', '同步與備份', '匯出 匯入 雲端 備份'], ['wipe', '刪除全部資料', '清空 重設 重新開始']], '空間 備份 匯出 清除'),
  own('able', '瀏覽器能做什麼', 'badge-check', 95, () => import('./able.mjs'), [], '這個瀏覽器做得到什麼 支援 相容 功能 限制 不能用'),
  own('about', '關於芝芝', 'info', 99, () => import('./about.mjs'), [['version', '版本', '更新 新版'], ['licenses', '開放原始碼授權', 'license 版權 字體 圖示'], ['diag', '複製診斷資訊', '回報 問題 錯誤 除錯']], '版本 更新 授權 診斷')
];
const EXTRA = {
  look: items([['x', '主題', '顏色 配色 介面 佈景'], ['x', '日夜', '深色 暗色 夜晚 白天 dark mode'], ['x', '毛玻璃', '透明 模糊'], ['x', '圓角', '方 圓'], ['x', '疏密', '緊湊 寬鬆 間距'], ['x', '字體', '字型 粉圓 手寫'], ['x', '文字', '繁體 簡體 简体 語言'], ['x', '字的大小', '放大 縮小 字級'], ['x', '動畫', '減少動態']]),
  mascot: items([['x', '把芝芝放到桌面上', '桌寵 貓 開關'], ['x', '個性', '安靜 活潑'], ['x', '大小', '桌寵大小'], ['x', '節日自動換帽子', '造型 節慶']]),
  inbox: items([['x', '每天提醒我整理', '收件箱 提醒']]),
  flow: items([['x', '同時最多跑幾個', '自動化 並行'], ['x', '錯過的時候', '補跑 排程'], ['x', '安靜時段裡不要打擾', '自動化 夜間'], ['x', '什麼時候告訴你', '自動化 通知'], ['x', '留多久', '執行紀錄 保留'], ['x', '花費上限', '虹幣 token 預算'], ['x', '浮動控制器', '浮窗 小視窗'], ['x', '從別的服務觸發', 'webhook 網址']])
};
// 依 order 分段；清單上的小標就照這個
export const BANDS = [[2, '外觀與操作'], [10, '功能'], [80, '隱私與資料'], [95, '這個 App']];
export const bandOf = (s) => BANDS.filter(([o]) => s.order >= o).at(-1)?.[1] || '';
export function sections() {
  regSig.value;
  return [...modules.values()].filter((m) => isOn(m.id)).flatMap((m) => m.settings || []).map((s) => ({ ...s, order: s.order ?? 50, items: s.items || EXTRA[s.id] || [] })).sort((a, b) => a.order - b.order);
}
export const sectionOf = (id) => sections().find((s) => s.id === id) || null;

// 找一項設定：每個字詞都要對得上名稱、別稱或節名；名稱對上的排前面
const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
export function findSettings(q, limit = 30) {
  const words = norm(q).split(' ').filter(Boolean); if (!words.length) return [];
  const rows = sections().flatMap((s) => [{ s, title: s.title, words: s.keywords }, ...s.items.map((item) => ({ s, item, title: item.title, words: item.keywords }))]);
  return rows.map((r, i) => {
    const t = norm(r.title), all = `${t} ${norm(r.words)}`; if (!words.every((w) => all.includes(w))) return null;
    return { ...r, i, score: (t === words.join(' ') ? 4 : t.startsWith(words[0]) ? 3 : words.every((w) => t.includes(w)) ? 2 : 1) };
  }).filter(Boolean).sort((a, b) => b.score - a.score || a.i - b.i).slice(0, limit);
}
// 登錄的節沒有 data-set（id 是 x），用畫面上的字找到那一行
export const atOf = (item) => item && (item.id === 'x' ? item.title : item.id);
export const hashOf = (id, item) => `#/settings/${id}${item ? '?at=' + encodeURIComponent(item) : ''}`;
