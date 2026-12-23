// 範例：真的用得到的幾段程式和兩組指令。
import { newCmd } from './data.mjs';
const kit = (l) => l.map(([cmd, say]) => newCmd(cmd, say));

const DEBOUNCE = `// 連續觸發時只做最後一次，例如邊打字邊搜尋
function debounce(fn, wait = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

const search = debounce((text) => console.log('搜尋', text), 100);
search('起');
search('起司');
search('起司蛋糕');
await new Promise((done) => setTimeout(done, 200));`;
const DAILY = `-- 近幾天每天有幾筆
SELECT date(created_at) AS day, count(*) AS total
FROM \${資料表=orders}
WHERE created_at >= date('now', '-\${天數=30} days')
  AND status = '\${狀態=paid}'
GROUP BY day
ORDER BY day;`;
const CLAMP = `/* 最多兩行，多的變成 … */
.demo {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  max-width: 12em;
}

.card {
  max-width: 320px;
  padding: 20px;
  border: 1px solid #e8dfd2;
  border-radius: 16px;
}`;
const RENAME = `# 把資料夾裡的照片照拍攝日期改名
from pathlib import Path
from datetime import datetime

folder = Path("\${資料夾=~/Pictures/export}").expanduser()
for i, f in enumerate(sorted(folder.glob("*.jpg")), 1):
    day = datetime.fromtimestamp(f.stat().st_mtime).strftime("%Y-%m-%d")
    f.rename(f.with_name(f"{day}-{i:03}.jpg"))`;
const DETAILS = `<details open>
  <summary>付款方式</summary>
  <p>可以刷卡或轉帳，三天內會收到確認信。</p>
</details>
<details>
  <summary>可以退貨嗎？</summary>
  <p>收到後七天內都可以。</p>
</details>

<style>
  details { max-width: 420px; padding: 14px 0; border-bottom: 1px solid #e8dfd2; font-family: system-ui; }
  summary { cursor: pointer; font-weight: 600; }
  p { margin: 8px 0 0; color: #6b6154; line-height: 1.7; }
</style>`;

export function samples({ create, at }) {
  const add = (d, n) => create('snippet', { type: 'code', lang: '', code: '', note: '', tags: [], cmds: [], blanks: [], vals: {}, gist: null, used: 0, usedAt: at(-n, '10:20'), ...d });
  add({ title: 'Git 救援', type: 'set', lang: 'bash', tags: ['git'], pinned: true, cmds: kit([['git log --oneline --graph --all -20', '看最近 20 筆提交和分支'], ['git commit --amend --no-edit', '忘了加一個檔案，補進上一次提交'], ['git restore --staged ${檔案}', '從準備提交的清單拿出來，檔案不變'], ['git reflog', '找回剛剛不小心弄丟的提交'], ['git reset --hard ${提交編號}', '整個退回某一次提交'], ['git push --force-with-lease', '改過歷史之後推上去，有人推過新的會停下來']]) }, 1);
  add({ title: '每天有幾筆', lang: 'sql', code: DAILY, tags: ['報表'], note: '做週報時用。換資料表和天數就好，SQLite 的寫法；PostgreSQL 要改成 now() - interval。' }, 2);
  add({ title: 'debounce', lang: 'js', code: DEBOUNCE, tags: ['前端'], note: '搜尋框、視窗縮放都用這個。wait 太長會覺得頓，300 毫秒剛好。' }, 3);
  add({ title: '超過兩行就截斷', lang: 'css', code: CLAMP, tags: ['前端'] }, 5);
  add({ title: '影片和圖片', type: 'set', lang: 'bash', tags: ['ffmpeg'], cmds: kit([['ffmpeg -i ${影片} -vf scale=-2:720 -crf 24 ${輸出=small.mp4}', '縮成 720p，傳訊息比較小'], ['ffmpeg -i ${影片} -ss ${開始=00:00:10} -t ${秒數=5} -c copy clip.mp4', '剪一小段，不重新壓縮'], ['ffmpeg -i ${影片} -vn -q:a 2 sound.mp3', '只留聲音'], ['find . -name "*.tmp" -delete', '清掉轉檔留下的暫存檔']]) }, 8);
  add({ title: '照片照日期改名', lang: 'py', code: RENAME, tags: ['整理'], note: '先複製一份資料夾再跑，改名沒有復原。' }, 12);
  add({ title: '常見問題的收合', lang: 'html', code: DETAILS, tags: ['前端'], note: '不用寫 JavaScript。' }, 20);
}
