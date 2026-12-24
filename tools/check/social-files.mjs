// 好友系統的四個頁面（聊天室、通訊錄、個人主頁、小程式外殼）各要哪些檔案，寫進 sw.js 的離線清單。
// 清單是順著 import、css(import.meta.url, …) 和頁面的 <link>／<script> 走出來的，不用手抄。
//   node tools/check/social-files.mjs           檢查清單有沒有過期
//   node tools/check/social-files.mjs --write   重寫清單（改了 os/link、os/social、os/profile 的 import 之後跑一次，再跑 offline-carry.mjs --write）
// 只有開過那一頁的人，換版的時候才會跟著換好；39 個小程式各自的檔案照舊用到才拿，不放在這裡。
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../../', import.meta.url)), read = (f) => readFileSync(path.join(ROOT, f), 'utf8'), bare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
/** lazy：這幾個檔案裡的 import('…') 是一打開就要的，也跟著走 */
function files(entry, lazy = []) {
  const seen = new Set();
  const walk = (f) => {
    if (seen.has(f) || !existsSync(path.join(ROOT, f))) return; seen.add(f); const next = [];
    if (f.endsWith('.html')) for (const m of read(f).matchAll(/<(?:link|script)\b[^>]*?\b(?:src|href)="([^"]+)"/g)) next.push(m[1]);
    if (f.endsWith('.mjs')) {
      const s = bare(read(f));
      for (const m of s.matchAll(/(?:^|[;\n}])\s*(?:import|export)\s*(?:[\w*{][^'"();]*?from\s*)?['"](\.[^'"]+)['"]/g)) next.push(m[1]);
      for (const m of s.matchAll(/css\(import\.meta\.url,\s*'([^']+)'/g)) next.push(m[1]);
      if (lazy.includes(f)) for (const m of s.matchAll(/import\('(\.[^']+)'\)/g)) next.push(m[1]);
    }
    for (const x of next) if (!/^(https?:|data:)/.test(x)) walk(path.normalize(path.join(path.dirname(f), x)));
  };
  walk(entry); return [...seen];
}
export const lists = () => ({
  SOCIAL_ROOM: files('os/link/ext.mjs', ['os/link/ext.mjs']).concat('os/link-api.js').sort(),
  // 通訊錄打開之後最常去的幾頁；其他的（掃碼、面對面、匯出…）用到才拿，斷網也用不了
  SOCIAL_HOME: [...new Set(['os/Social.html', 'os/social/contacts.mjs', 'os/social/person.mjs', 'os/social/friend.mjs', 'os/social/me.mjs', 'os/social/requests.mjs', 'os/social/privacy.mjs'].flatMap((f) => files(f)))], SOCIAL_CARD: files('os/Profile.html'), SOCIAL_MINI: files('os/Mini.html')
});
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const A = '// 好友系統的檔案（tools/check/social-files.mjs --write 產生，不要手改）\n', Z = '// 好友系統的檔案到這裡\n', src = read('sw.js'), i = src.indexOf(A), j = src.indexOf(Z);
  if (i < 0 || j < i) throw new Error('sw.js 裡找不到好友系統的清單');
  const body = Object.entries(lists()).map(([k, l]) => 'const ' + k + ' = ' + JSON.stringify(l) + ';\n').join(''), old = src.slice(i + A.length, j);
  if (process.argv.includes('--write')) writeFileSync(path.join(ROOT, 'sw.js'), src.slice(0, i + A.length) + body + src.slice(j)); else if (old !== body) { console.error('好友系統的離線清單過期了：node tools/check/social-files.mjs --write'); process.exit(1); }
  console.log(Object.entries(lists()).map(([k, l]) => k + ' ' + l.length).join('、'));
}
