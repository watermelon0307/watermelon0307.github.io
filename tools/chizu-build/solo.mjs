// 可以單獨加到主畫面的小 App（chizu/app/）：網頁照 chizu/index.html 產生，只換名稱、圖示和開啟的那一頁，這樣入口頁改了不會漏掉。
// 用法：node tools/chizu-build/solo.mjs　重新產生；加 --check 只檢查有沒有跟上
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../chizu/', import.meta.url)), index = readFileSync(root + 'index.html', 'utf8'), check = process.argv.includes('--check');
const APPS = {
  calendar: { title: '起司日曆', desc: '行程、提醒、農曆節氣與空檔，和芝芝的待辦、筆記用同一份資料。', kind: ['productivity'], shortcuts: [['新增日程', '#/calendar?new=1'], ['今天', '#/calendar']] },
  health: { title: '起司健康', desc: '喝水、睡眠與週期紀錄，只存在你的裝置裡。', kind: ['health', 'lifestyle'], shortcuts: [['記一杯水', '#/health?log=water'], ['記睡眠', '#/health?log=sleep']] }
};
let stale = 0;
const put = (name, text) => { let now = ''; try { now = readFileSync(root + 'app/' + name, 'utf8'); } catch { /* 還沒有這個檔案 */ } if (now === text) return; stale++; if (!check) writeFileSync(root + 'app/' + name, text); console.log(check ? '沒跟上 index.html：' : '已產生：', 'chizu/app/' + name); };
const swap = (s, a, b) => { if (!s.includes(a)) throw new Error('index.html 裡找不到：' + a); return s.replaceAll(a, b); };
for (const [id, a] of Object.entries(APPS)) {
  let s = swap(index, '<html lang="zh-Hant-TW">', `<html lang="zh-Hant-TW" data-solo="${id}">`);
  s = swap(s, 'src="../yw-idn.js"', 'src="../../yw-idn.js"');
  for (const d of ['src="shell/', 'href="fonts/', 'href="css/', 'href="icons/sprite.svg']) s = swap(s, d, d.replace('="', '="../'));
  s = s.replace(/(<link rel="modulepreload" href=")(?![./])/g, '$1../');                  // 先下載的清單也要往上一層找
  s = swap(s, '<title>芝芝</title>', `<title>${a.title}</title>`); s = swap(s, 'apple-mobile-web-app-title" content="芝芝"', `apple-mobile-web-app-title" content="${a.title}"`);
  s = s.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${a.desc}">`).replace(/<link rel="icon" [^\n]*/, `<link rel="icon" href="${id}-192.png" sizes="192x192">`);
  s = swap(s, 'href="manifest.webmanifest"', `href="${id}.webmanifest"`); s = swap(s, 'href="icons/apple-touch-180.png"', `href="${id}-apple-180.png"`);
  put(id + '.html', s);
  put(id + '.webmanifest', JSON.stringify({
    id: `/chizu/app/${id}.html`, name: a.title, short_name: a.title, description: a.desc, lang: 'zh-Hant-TW', start_url: `./${id}.html`, scope: `./${id}.html`, display: 'standalone', background_color: '#fff9ed', theme_color: '#fff9ed', categories: a.kind,
    icons: [['192', '192x192'], ['512', '512x512'], ['maskable-512', '512x512', 'maskable']].map(([f, sizes, purpose]) => ({ src: `${id}-${f}.png`, sizes, type: 'image/png', ...(purpose && { purpose }) })),
    shortcuts: a.shortcuts.map(([name, hash]) => ({ name, url: `./${id}.html${hash}` })), launch_handler: { client_mode: 'navigate-existing' }
  }, null, 2) + '\n');
}
if (check && stale) process.exit(1); console.log(stale ? '' : '小 App 的入口都是最新的');
