import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { settingTools } from './tools.mjs';

const p = (name) => () => import('./panels.mjs').then((m) => ({ default: m[name] }));
export default defineModule({
  id: 'settings', name: '設定', en: 'Settings', icon: 'gear-six', group: 'system', order: 2, required: true, base: import.meta.url, desc: '語言、時間、提醒、隱私與快捷鍵', keywords: '偏好 選項 快捷鍵',
  tools: settingTools,
  settings: [
    { id: 'you', title: '芝芝怎麼認識你', icon: 'cat', order: 1, words: '帳號 登入 自我介紹 記憶 記得 說話 語氣 助手', load: p('You') },
    { id: 'nav', title: '側欄和底欄', icon: 'panel-left', order: 4, words: '選單 釘選 導覽 常用 功能 順序', load: p('Nav') },
    { id: 'alerts', title: '通知', icon: 'bell', order: 5, words: '推播 提醒 權限 背景 iPhone', load: p('Alerts') },
    { id: 'voice', title: '語音', icon: 'microphone', order: 6, words: '聽寫 念出來 朗讀 語言 聲音 速度', load: p('Voice') },
    { id: 'keys', title: '快捷鍵', icon: 'keyboard', order: 7, words: '鍵盤 shortcut hotkey 熱鍵', load: () => import('./keys.mjs') },
    { id: 'privacy', title: '隱私與金鑰', icon: 'shield-check', order: 60, words: '本機 AI 權限 API Key 密碼 Token 機密 安全', load: p('Privacy') },
    { id: 'space', title: '儲存空間', icon: 'hard-drive', order: 61, words: '容量 範例 清空 刪除 資料 檔案 大小', load: p('Space') },
    { id: 'about', title: '關於芝芝', icon: 'info', order: 90, words: '版本 更新 授權 離線 開源', load: p('About') }
  ],
  commands: [{ id: 'settings.keys', title: '看所有快捷鍵', icon: 'keyboard', keywords: '鍵盤 熱鍵 shortcut 說明', keys: 'mod+/', run: () => go('#/settings/keys') }, { id: 'settings.open', title: '設定', icon: 'gear-six', keys: 'mod+,', run: () => go('#/settings') }]
});
