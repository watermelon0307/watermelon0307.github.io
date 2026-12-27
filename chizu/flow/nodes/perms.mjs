// 流程用到的權限：代號 → 白話名稱、會碰到什麼、屬於哪一級。權限頁、執行前的確認、分享頁都用這一份。
// 對外連線的權限會帶對象（network.request:api.github.com），換了對象就要重新允許。
import { reviewOf } from '../reviews.mjs';
import { tools, PERMS } from '../../core/registry.mjs';
import { nodeList } from '../registry.mjs';

const P = (name, level, desc, icon) => ({ name, level, desc, icon });
const LIST = {
  'calendar.read': P('讀取日程', 'read', '看你的日程與空檔', 'calendar-days'),
  'calendar.write': P('建立與修改日程', 'create', '新增或修改日程，可撤銷', 'calendar-plus'),
  'tasks.read': P('讀取待辦', 'read', '看你的待辦、期限與專案', 'list-checks'),
  'tasks.write': P('建立與修改待辦', 'create', '新增或修改待辦，可撤銷', 'square-check'),
  'notes.read': P('讀取筆記', 'read', '讀取筆記，不含加密內容', 'notebook-text'),
  'notes.write': P('建立與修改筆記', 'create', '新增或修改筆記，可撤銷', 'notebook-pen'),
  'inbox.write': P('放進收件箱', 'create', '新增至收件箱，可撤銷', 'inbox'),
  'database.read': P('讀取資料庫', 'read', '讀取所選資料庫', 'database'),
  'database.write': P('寫入資料庫', 'create', '新增或修改資料，可撤銷', 'database'),
  'files.read': P('讀取檔案', 'read', '讀取檔案清單與文字', 'folder-open'),
  'files.write': P('存檔案', 'create', '另存新檔，不變更原檔', 'file-plus'),
  'cards.read': P('讀取記憶卡', 'read', '看哪些卡片該複習', 'layers'),
  'habits.read': P('讀取習慣', 'read', '看今天的習慣做了沒', 'sprout'),
  'habits.write': P('習慣打卡', 'update', '記錄指定的習慣，可撤銷', 'sprout'),
  'focus.read': P('讀取專注紀錄', 'read', '看專注與工時的時間', 'timer'),
  'ledger.read': P('讀取收支', 'read', '看記帳的金額與分類', 'wallet'),
  'people.read': P('讀取聯絡人', 'read', '看名字與生日', 'contact'),
  'subs.read': P('讀取訂閱', 'read', '讀取訂閱名稱、金額與扣款日', 'repeat'),
  'storage.read': P('查看空間用量', 'read', '讀取檔案數量與用量', 'hard-drive'),
  'weather.read': P('查天氣', 'external', '把地點名稱送到 open-meteo.com', 'cloud-sun'),
  'ai.generate': P('使用 AI', 'external', '將步驟內容傳送至所選模型', 'sparkles'),
  'ai.vision': P('讓 AI 看圖片', 'external', '將圖片縮小後傳送至所選模型', 'scan-eye'),
  'ai.audio': P('讓 AI 聽錄音', 'external', '將錄音傳送至所選語音服務', 'audio-lines'),
  'ai.agent': P('讓助手自己使用工具', 'update', '僅使用已選工具，變更前依權限詢問', 'bot'),
  'notification.send': P('發通知', 'create', '應用內、系統、語音或桌寵通知', 'bell'),
  'mail.read': P('讀信', 'external', '讀取已連接信箱的郵件', 'mail'),
  'mail.draft': P('寫信件草稿', 'create', '只存成草稿，不會寄出', 'mail-plus'),
  'mail.send': P('寄信', 'external', '由你的信箱寄出，無法撤銷', 'send'),
  'media.process': P('處理圖片與影音', 'create', '本機處理，另存新檔', 'image'),
  'backup.run': P('打包備份', 'create', '下載或寫入所選資料夾', 'archive'),
  'backup.upload': P('把備份傳到連線', 'external', '上傳備份至已連接的空間', 'cloud-upload'),
  'snapshot.create': P('留一份還原點', 'create', '建立還原點', 'history'),
  'mcp.call': P('使用 MCP 工具', 'external', '連到你加入的 MCP 服務', 'plug'),
  'flow.run': P('執行另一條流程', 'update', '依該流程已授權的權限執行', 'workflow'),
  'flow.undo': P('撤銷這次的變更', 'update', '還原本次可撤銷的變更', 'undo-2'),
  'code.run': P('執行自訂程式', 'read', '隔離執行，無法存取網路與資料', 'code-xml'),
  'network.request': P('連到網站', 'external', '將填寫內容傳送至此網站', 'globe'),
  'rss.read': P('讀取訂閱來源', 'external', '讀取此網站的文章清單', 'rss'),
  'github.read': P('讀取 GitHub 動態', 'external', '連到 api.github.com 看你選的專案', 'git-branch'),
  'webhook.receive': P('接收外部資料', 'external', '內容經由指定的 ntfy 伺服器', 'webhook'),
  'location.read': P('讀取位置', 'read', '僅在開啟時偵測，位置不外傳', 'map-pin'),
  'nfc.read': P('讀取 NFC 標籤', 'read', '僅在開啟且靠近標籤時讀取', 'nfc'),
  'microphone.listen': P('聽關鍵句', 'external', '使用瀏覽器語音辨識，聲音可能經由瀏覽器廠商', 'mic')
};
const splitPerm = (perm) => { const s = String(perm), i = s.indexOf(':'); return i < 0 ? [s, ''] : [s.slice(0, i), s.slice(i + 1)]; };
export const hostText = (h) => (h === '*' ? '網址由變數決定的網站' : h);
/** 權限代號 → { id, name, level, levelName, desc, icon, target } */
export function permInfo(perm) {
  const [base, target] = splitPerm(perm); let d = LIST[base];
  if(base==='review.count'){
    const r=reviewOf(target);
    if(r)return {id:perm,name:r.title,level:'read',levelName:PERMS.read,desc:r.desc+'只傳回符合筆數。',icon:r.icon,target};
  }
  if (base.startsWith('tool.')) { const t = tools.get(base.slice(5)); d = t ? P(t.title, t.perm, t.desc || '', t.icon || 'wrench') : P(base.slice(5), 'update', '工具未安裝或已停用', 'wrench'); }
  if (!d) { const n = nodeList({ withTools: false }).find((x) => typeof x.perm !== 'function' && [].concat(x.perm || []).includes(perm)); d = n ? P(n.name, n.level, n.desc, n.icon) : P(base, 'external', '', 'shield'); }
  const name = !target ? d.name : base === 'network.request' ? `連到 ${hostText(target)}` : base === 'mcp.call' ? `使用 MCP 工具：${target}` : base === 'rss.read' ? `讀取 ${hostText(target)} 的文章` : `${d.name}：${target}`;
  return { id: perm, ...d, name, target, levelName: PERMS[d.level] || '讀取' };
}
// 網址 → 權限要寫的對象。主機名稱是變數時寫 *，執行時會再核對一次
export function hostOf(url) { const s = String(url ?? '').trim(), m = /^(?:[a-z]+:\/\/)?([^/?#\s]*)/i.exec(s); if (!m || !m[1] || m[1].includes('{{') || /^\{\{/.test(s)) return '*'; try { return new URL(/^[a-z]+:\/\//i.test(s) ? s.replace(/\{\{[^{}]*\}\}/g, 'x') : 'https://' + m[1]).host; } catch { return '*'; } }
