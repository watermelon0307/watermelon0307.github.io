import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { settingTools } from './tools.mjs';

const p = (name, file = 'panels') => () => ({ panels: () => import('./panels.mjs'), jar: () => import('./jar.mjs'), account: () => import('./account.mjs') })[file]().then((m) => ({ default: m[name] }));
export default defineModule({
  id: 'settings', name: '設定', en: 'Settings', icon: 'gear-six', group: 'system', order: 2, required: true, base: import.meta.url, desc: '個人資料、介面、提醒、隱私與帳號', keywords: '偏好 選項 快捷鍵',
  tools: settingTools,
  // cat 對到 cats.mjs 的八類；page 的自己一頁，其他直接攤在分類頁裡
  settings: [
    { id: 'you', cat: 'jar', title: '個人資料', icon: 'user', order: 1, words: '自我介紹 稱呼 名字 認識', load: p('You', 'jar') },
    { id: 'memory', cat: 'jar', title: '記憶', icon: 'brain', order: 2, words: '記得 記住 忘掉', load: p('Memory', 'jar') },
    { id: 'reply', cat: 'jar', title: '回覆偏好', icon: 'chat-circle', order: 3, words: '說話 語氣 長短 助手', load: p('Reply', 'jar') },
    { id: 'nav', cat: 'ui', page: true, title: '側邊欄與底欄', note: '樣子、排序、分類、隱藏', icon: 'panel-left', order: 1, words: '選單 釘選 導覽 常用 功能 順序 底欄 側欄', load: p('Nav') },
    { id: 'keys', cat: 'ui', page: true, title: '快捷鍵', note: '查看與修改按鍵', icon: 'keyboard', order: 2, words: '鍵盤 shortcut hotkey 熱鍵', load: () => import('./keys.mjs') },
    { id: 'home', cat: 'ui', title: '首頁', icon: 'house', order: 3, words: '今日 版面 小工具 卡片', load: p('Home') },
    { id: 'helper', cat: 'ui', title: '懸浮助手', icon: 'cat', order: 4, words: '芝芝 按鈕 浮動 迷你對話 側邊助手 快捷指令 小工具 右側面板', load: p('Helper') },
    { id: 'lang', cat: 'ui', title: '語言', icon: 'translate', order: 5, words: '繁體 簡體 英文 日文 韓文 language', load: p('Lang') },
    { id: 'remind', cat: 'alerts', title: '通知', icon: 'bell', order: 1, words: '推播 提醒 權限 背景 iPhone 安靜時段 音效', load: p('Alerts') },
    { id: 'voice', cat: 'ai', title: '語音', icon: 'microphone', order: 1, words: '聽寫 念出來 朗讀 語言 聲音 速度 音色', load: p('Voice') },
    { id: 'safe', cat: 'privacy', title: '權限與金鑰', icon: 'shield-check', order: 1, words: '本機 AI 權限 API Key 密碼 Token 機密 安全 金鑰 密鑰', load: () => import('./safe.mjs') },
    { id: 'space', cat: 'data', title: '儲存空間', icon: 'hard-drive', order: 1, words: '容量 範例 清空 刪除 資料 檔案 大小', load: p('Space') },
    { id: 'account', cat: 'account', title: '帳號', icon: 'user', order: 1, words: '登入 虹幣 方案 訂閱 會員', load: p('Account', 'account') },
    { id: 'devices', cat: 'account', title: '裝置管理', icon: 'laptop', order: 2, words: '手機 平板 電腦 名稱', load: p('Devices', 'account') },
    { id: 'about', cat: 'account', title: '關於芝芝', icon: 'info', order: 3, words: '版本 更新 授權 離線 開源', load: p('About', 'account') }
  ],
  commands: [{ id: 'settings.keys', title: '看所有快捷鍵', icon: 'keyboard', keywords: '鍵盤 熱鍵 shortcut 說明', keys: 'mod+/', run: () => go('#/settings/keys') }, { id: 'settings.open', title: '設定', icon: 'gear-six', keys: 'mod+,', run: () => go('#/settings') }]
});
