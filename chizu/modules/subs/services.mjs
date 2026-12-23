// 常見訂閱：填名字時順手帶出圖示與取消的地方。只收官方網址；沒有把握的只寫步驟。
const S = (re, icon, category, url, steps) => ({ re, icon, category, url, steps });
const STORE = '從 iPhone 訂的：設定 → 最上面自己的名字 → 訂閱項目。\n從 Android 訂的：Play 商店 → 右上角頭像 → 付款和訂閱 → 訂閱。';
const LIST = [
  S(/netflix|網飛/i, 'tv', '娛樂', 'https://www.netflix.com/cancelplan', '用瀏覽器登入 → 帳戶 → 取消會員。取消後看得到這期結束。'),
  S(/spotify/i, 'music', '娛樂', 'https://www.spotify.com/account/subscription/', '手機 App 裡不能取消：用瀏覽器登入 → 管理方案 → 取消 Premium。'),
  S(/youtube/i, 'clapperboard', '娛樂', 'https://www.youtube.com/paid_memberships', 'YouTube → 頭像 → 購買內容與會員資格 → 停用。'),
  S(/disney/i, 'sparkles', '娛樂', 'https://www.disneyplus.com/account', '用瀏覽器登入 → 帳號 → 訂閱項目 → 取消訂閱。'),
  S(
    /icloud|apple (?:music|tv|one|arcade)/i,
    'cloud',
    '訂閱',
    'https://apps.apple.com/account/subscriptions',
    'iPhone：設定 → 最上面自己的名字 → 訂閱項目（iCloud 在 iCloud → 管理儲存空間 → 更改方案）。'
  ),
  S(/google ?one|google ?play|play ?商店/i, 'cloud', '訂閱', 'https://play.google.com/store/account/subscriptions', 'Play 商店 → 右上角頭像 → 付款和訂閱 → 訂閱。'),
  S(
    /adobe|photoshop|lightroom|illustrator/i,
    'palette',
    '工作',
    'https://account.adobe.com/plans',
    '登入 → 方案 → 管理方案 → 取消方案。年約提早取消可能要付違約金，先看清楚。'
  ),
  S(/microsoft|office ?365|m365|onedrive|xbox/i, 'file-text', '工作', 'https://account.microsoft.com/services', '登入 → 服務與訂閱 → 管理 → 取消訂閱。'),
  S(/dropbox/i, 'cloud', '工作', 'https://www.dropbox.com/account/plan', '登入 → 設定 → 方案 → 取消方案。'),
  S(/kkbox/i, 'music', '娛樂', '', STORE),
  S(/notion/i, 'note', '工作', '', '設定 → 帳務（Billing）→ 變更方案 → 改成免費版。'),
  S(/canva/i, 'palette', '工作', '', '帳號設定 → 帳單與方案 → 取消訂閱。'),
  S(/健身|gym|瑜珈/i, 'dumbbell', '運動', '', ''),
  S(/電信|手機費|月租|網路費|寬頻/i, 'phone', '水電網路', '', ''),
  S(/遊戲|switch online|nintendo|playstation|ps ?plus|steam/i, 'gamepad-2', '娛樂', '', ''),
  S(/雜誌|報紙|新聞|電子書|kobo|readmoo|讀墨/i, 'book-open', '學習', '', ''),
  S(/music|音樂/i, 'music', '娛樂', '', STORE),
  S(/影音|影視|tv|video|巴哈|動畫/i, 'tv', '娛樂', '', STORE)
];
export const serviceOf = (title) => LIST.find((s) => s.re.test(String(title || ''))) || null;
export const quitHelp = (title) => {
  const s = serviceOf(title);
  return { url: s?.url || '', steps: s ? s.steps || STORE : STORE };
};
export const NAMES = ['Netflix', 'Spotify', 'YouTube Premium', 'iCloud+', 'Disney+', 'Google One', 'KKBOX', 'Microsoft 365', 'Adobe'];
