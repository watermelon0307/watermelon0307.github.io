// 貼上去之前該知道的事：會刪掉、蓋掉、救不回來的指令。level：bad 救不回來｜warn 要小心。safer 是比較保險的做法。
const RULES = [
  [/\brm\s+(?=[^\n;|&]*-\w*[rR])(?=[^\n;|&]*\s(?:\/|~|\$HOME|\/\*|~\/\*|\*|\.)(?:\s|$))/, 'bad', '會把整個家目錄或整顆磁碟刪掉', '先確定後面的位置，不要直接貼上執行'],
  [/\brm\s+(?=[^\n;|&]*(?:-\w*[rR]\w*|--recursive))/, 'bad', '直接刪掉整個資料夾，不會進垃圾桶', '先用 ls 看一次同樣的位置'],
  [/\bfind\b[^\n]*(?:-delete\b|-exec\s+rm\b)/, 'bad', '找到的檔案會直接刪掉', '先拿掉後面刪除的部分，看清單對不對'],
  [/\b(?:mkfs(?:\.\w+)?|diskutil\s+erase\w*|wipefs)\b|\bformat\s+[a-z]:/i, 'bad', '會清空整顆磁碟'],
  [/\bdd\b[^\n]*\bof=\/dev\/|>\s*\/dev\/(?:sd|nvme|disk)/, 'bad', '會蓋掉整顆磁碟的內容', '先確定磁碟的代號'],
  [/:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:/, 'bad', '會不停開新程式，讓電腦當掉'],
  [/\b(?:Remove-Item\b[^\n]*-Recurse|(?:rd|rmdir)\s+\/s|del\s+\/[sfq])/i, 'bad', '直接刪掉整個資料夾，不會進資源回收筒'],
  [/\bterraform\s+destroy\b|\bkubectl\s+delete\b|\baws\s+s3\s+(?:rb|rm)\b[^\n]*(?:--force|--recursive)/, 'bad', '會刪掉線上正在用的東西', '先確定現在接的是哪一個環境'],
  [/\bgit\s+push\b(?=[^\n]*(?:\s-f\b|--force(?!-with-lease)))/, 'warn', '會蓋掉遠端的紀錄，別人的提交可能不見', '改用 --force-with-lease，有人推過新的就會停下來'],
  [/\bgit\s+reset\b[^\n]*--hard/, 'warn', '還沒提交的修改會不見', '先 git stash 收起來'],
  [/\bgit\s+clean\b(?=[^\n]*-\w*f)/, 'warn', '沒有加進版本控制的檔案會直接刪掉', '先用 git clean -nd 看會刪哪些'],
  [/\bgit\s+(?:checkout\s+--\s|restore\s+(?!--staged)[.\w/])/, 'warn', '還沒提交的修改會不見'],
  [/\bgit\s+branch\s+(?:-D\b|[^\n]*--delete\s+--force)/, 'warn', '分支上還沒合併的提交會不見'],
  [/\b(?:curl|wget)\b[^\n|]*\|\s*(?:sudo\s+)?(?:ba|z|da)?sh\b/, 'warn', '會直接執行從網路抓下來的東西', '先存成檔案，看過內容再執行'],
  [/\bchmod\s+(?:-R\s+)?0?777\b/, 'warn', '所有人都能改這些檔案', '通常 755（資料夾）、644（檔案）就夠'],
  [/\bdocker\s+(?:system|volume|image|container)\s+prune\b|\bdocker\s+volume\s+rm\b/, 'warn', '沒在用的映像檔和資料會刪掉', '先用 docker system df 看有什麼'],
  [/\b(?:shutdown|reboot|halt|poweroff)\b/, 'warn', '會馬上關機或重開，沒存檔的會不見'],
  [/\bkill(?:all)?\s+-(?:9|KILL)\b/, 'warn', '會強制結束程式，沒存檔的內容會不見', '先試不加 -9'],
  [/\b(?:npm|yarn|pnpm)\s+publish\b/, 'warn', '會公開發布到網路上']
];
const SQL = [
  [/\bdrop\s+(?:table|database|schema)\b/i, 'bad', '整張表或整個資料庫會不見', '先備份一次'],
  [/\btruncate\b/i, 'bad', '整張表的資料會清空'],
  [/\bdelete\s+from\s+[^\s;]+\s*(?:;|$)/i, 'bad', '沒有 WHERE，整張表的資料都會刪掉'],
  [/\bupdate\s+[^\s;]+\s+set\b(?![\s\S]*\bwhere\b)/i, 'bad', '沒有 WHERE，每一筆都會被改掉'],
  [/\balter\s+table\b[\s\S]*\bdrop\b/i, 'warn', '欄位和裡面的資料會不見']
];
export function dangersOf(text, lang) {
  const sql = lang === 'sql', shell = lang === 'bash' || lang === 'set'; if (!sql && !shell) return []; const out = [], seen = new Set(), src = String(text || ''), parts = sql ? src.split(/;/).map((x) => x.replace(/--[^\n]*/g, '').trim() + ';') : src.replace(/\\\n/g, ' ').split('\n').map((l) => l.replace(/(^|\s)#.*$/, '$1'));
  for (const p of parts) for (const [re, level, say, safer] of [...(sql ? [] : RULES), ...SQL]) { if (!re.test(p) || (!sql && SQL.some((r) => r[0] === re) && !/\b(?:psql|mysql|sqlite3?)\b/.test(p))) continue; if (say.startsWith('直接刪掉整個資料夾') && out.some((o) => o.at === p)) continue; if (!seen.has(say)) { seen.add(say); out.push({ level, text: say, safer: safer || '', at: p }); } }
  return out.sort((a, b) => (a.level === 'bad' ? 0 : 1) - (b.level === 'bad' ? 0 : 1)).map(({ at, ...r }) => r);
}
const KEYS = [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, /\b(?:sk-[\w-]{16,}|sk_live_\w{16,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|glpat-[\w-]{16,}|AKIA[0-9A-Z]{16}|AIza[\w-]{30,}|xox[abprs]-[\w-]{10,}|npm_\w{30,}|hf_\w{24,})/g, /\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}/g];
/** 程式裡夾著真的金鑰：存起來、放上網路、截成圖之前先問一聲 */
export const keysIn = (text) => [...new Set(KEYS.flatMap((re) => String(text || '').match(re) || []))];
export const hideKeys = (text) => keysIn(text).reduce((t, k, i) => t.split(k).join(i ? `\${金鑰 ${i + 1}}` : '${金鑰}'), String(text || ''));
