// 流程用到的權限：代號 → 白話名稱、會碰到什麼、屬於哪一級。權限頁、執行前的確認、分享頁都用這一份。
// 對外連線的權限會帶對象（network.request:api.github.com），換了對象就要重新允許。
import { tools, toolIcon, PERMS } from '../../core/registry.mjs';
import { nodeList } from '../registry.mjs';

const P = (name, level, desc, icon) => ({ name, level, desc, icon });
const LIST = {
  'calendar.read': P('讀取日程', 'read', '看你的日程與空檔', 'calendar-days'),
  'calendar.write': P('建立與修改日程', 'create', '在日曆上新增或修改日程，可以撤銷', 'calendar-plus'),
  'tasks.read': P('讀取待辦', 'read', '看你的待辦、期限與專案', 'list-checks'),
  'tasks.write': P('建立與修改待辦', 'create', '新增待辦、改狀態與期限，可以撤銷', 'square-check'),
  'notes.read': P('讀取筆記', 'read', '看筆記的內容；設了密碼的不會讀', 'notebook-text'),
  'notes.write': P('建立與修改筆記', 'create', '新增筆記、接著寫、加標籤，可以撤銷', 'notebook-pen'),
  'inbox.read': P('讀取收件箱', 'read', '還沒整理的文字、連結、圖片與檔案名稱', 'inbox'),
  'inbox.write': P('放進收件箱', 'create', '在收件箱新增一筆，可以撤銷', 'inbox'),
  'database.read': P('讀取資料庫', 'read', '看你選的資料庫裡的資料', 'database'),
  'database.write': P('寫入資料庫', 'create', '新增或修改資料庫裡的資料，可以撤銷', 'database'),
  'files.read': P('讀取檔案', 'read', '看檔案清單與檔案的文字', 'folder-open'),
  'files.write': P('存檔案', 'create', '把結果存成新的檔案，不會改原本的', 'file-plus'),
  'cards.read': P('讀取記憶卡', 'read', '看哪些卡片該複習', 'layers'),
  'cards.write': P('建立記憶卡', 'create', '在卡組裡新增卡片，可以撤銷', 'layers'),
  'habits.read': P('讀取習慣', 'read', '看今天的習慣做了沒', 'sprout'),
  'focus.read': P('讀取專注紀錄', 'read', '看專注與工時的時間', 'timer'),
  'ledger.read': P('讀取收支', 'read', '看記帳的金額與分類', 'wallet'),
  'people.read': P('讀取聯絡人', 'read', '看名字與生日', 'contact'),
  'subs.read': P('讀取訂閱', 'read', '看訂閱的名稱、金額與扣款日', 'repeat'),
  'storage.read': P('查看空間用量', 'read', '看檔案數量與占用的空間', 'hard-drive'),
  'weather.read': P('查天氣', 'external', '把地點名稱送到 open-meteo.com', 'cloud-sun'),
  'ai.generate': P('使用 AI', 'external', '把這一步的內容送到你選的模型', 'sparkles'),
  'ai.vision': P('讓 AI 看圖片', 'external', '把圖片縮小後送到你選的模型', 'scan-eye'),
  'ai.audio': P('讓 AI 聽錄音', 'external', '把錄音送到你選的語音服務', 'audio-lines'),
  'ai.agent': P('讓助手自己使用工具', 'update', '只能用你選的工具；會改東西的照你的工具權限詢問', 'bot'),
  'notification.send': P('發通知', 'create', '在芝芝裡、系統通知、語音或桌寵提醒你', 'bell'),
  'mail.read': P('讀信', 'external', '從你連接的信箱讀取信件', 'mail'),
  'mail.draft': P('寫信件草稿', 'create', '只存成草稿，不會寄出', 'mail-plus'),
  'mail.send': P('寄信', 'external', '用你的信箱寄出，寄出後收不回來', 'send'),
  'media.process': P('處理圖片與影音', 'create', '在這台裝置上處理，另存成新檔案', 'image'),
  'backup.run': P('打包備份', 'create', '把你選的內容打包下載或寫進你選的資料夾', 'archive'),
  'backup.upload': P('把備份傳到連線', 'external', '把備份檔傳到你連接的空間', 'cloud-upload'),
  'snapshot.create': P('留一份還原點', 'create', '記下現在的樣子，之後可以回到這裡', 'history'),
  'mcp.call': P('使用 MCP 工具', 'external', '連到你加入的 MCP 服務', 'plug'),
  'flow.run': P('執行另一條流程', 'update', '那條流程照它自己允許過的權限執行', 'workflow'),
  'flow.undo': P('撤銷這次的變更', 'update', '把這次執行改過、可以還原的改回去', 'undo-2'),
  'code.run': P('執行自訂程式', 'read', '在隔離的環境裡跑，沒有網路，碰不到你的資料', 'code-xml'),
  'network.request': P('連到網站', 'external', '把這一步填的內容送到這個網站', 'globe'),
  'rss.read': P('讀取訂閱來源', 'external', '連到這個網站讀文章清單', 'rss'),
  'github.read': P('讀取 GitHub 動態', 'external', '連到 api.github.com 看你選的專案', 'git-branch'),
  'webhook.receive': P('接收外部資料', 'external', '內容會經過你設定的 ntfy 伺服器', 'webhook'),
  'location.read': P('讀取位置', 'read', '芝芝開著時才會看，位置不會送出去', 'map-pin'),
  'nfc.read': P('讀取 NFC 標籤', 'read', '芝芝開著、手機靠近標籤時才會讀', 'nfc'),
  'microphone.listen': P('聽關鍵句', 'external', '芝芝開著時用瀏覽器的語音辨識，聲音可能會經過瀏覽器廠商', 'mic')
};
const splitPerm = (perm) => { const s = String(perm), i = s.indexOf(':'); return i < 0 ? [s, ''] : [s.slice(0, i), s.slice(i + 1)]; };
/** 對象要換成看得懂的名稱時，由管那件事的檔案登記：{ 'mcp.call': (target) => '使用「公司文件」的搜尋' } */
export const targetNames = {};
export const hostText = (h) => (h === '*' ? '網址由變數決定的網站' : h);
/** 權限代號 → { id, name, level, levelName, desc, icon, target } */
export function permInfo(perm) {
  const [base, target] = splitPerm(perm); let d = LIST[base];
  if (base.startsWith('tool.')) { const t = tools.get(base.slice(5)); d = t ? P(t.title, t.perm, t.desc || '', toolIcon(t)) : P(base.slice(5), 'update', '這個工具目前沒有安裝或被關掉了', 'wrench'); }
  if (!d) { const n = nodeList({ withTools: false }).find((x) => typeof x.perm !== 'function' && [].concat(x.perm || []).includes(perm)); d = n ? P(n.name, n.level, n.desc, n.icon) : P(base, 'external', '', 'shield'); }
  const name = !target ? d.name : targetNames[base] ? targetNames[base](target) : base === 'network.request' ? `連到 ${hostText(target)}` : base === 'rss.read' ? `讀取 ${hostText(target)} 的文章` : `${d.name}：${target}`;
  return { id: perm, ...d, name, target, levelName: PERMS[d.level] || '讀取' };
}
// 網址 → 權限要寫的對象。主機名稱是變數時寫 *，執行時會再核對一次
export function hostOf(url) { const s = String(url ?? '').trim(), m = /^(?:[a-z]+:\/\/)?([^/?#\s]*)/i.exec(s); if (!m || !m[1] || m[1].includes('{{') || /^\{\{/.test(s)) return '*'; try { return new URL(/^[a-z]+:\/\//i.test(s) ? s.replace(/\{\{[^{}]*\}\}/g, 'x') : 'https://' + m[1]).host; } catch { return '*'; } }
