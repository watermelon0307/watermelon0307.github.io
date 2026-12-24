// 從一句話裡讀出「要做什麼」：資料從哪來、怎麼處理、結果放哪、有什麼條件、要不要先問過你。
// 讀到的部分會從句子裡劃掉，後面的規則才不會重複認；剩下認不得的字留在 plan.left，給後面判斷有沒有漏掉。
//   readPlan(sheet, ctx) → { sources, works, outs, ifs, ctl, left }
import { G, R, NUM, NAME, URL, MAIL, LENGTH, num, minutes, take, takeAll, find, findAll, strike, leftover, fold, tidy } from './words.mjs';
import { startsAction } from '../../nl/lexicon.mjs';

// ---------- 哪一段時間的資料 ----------
const RANGES = [
  ['lastMonth', '上個?月'], ['last7', '上週|上個?(?:禮拜|星期)|過去(?:一週|七天|7\\s*天)|最近(?:一週|七天|7\\s*天)?|近期'], ['next7', '下週|下個?(?:禮拜|星期)|未來(?:一週|七天|7\\s*天)|接下來(?:一週|七天|7\\s*天|幾天)'],
  ['week', '這週|本週|這個?(?:禮拜|星期)|當週|整週'], ['month', '這個月|本月|當月'], ['tomorrow', '明天|明日|隔天'], ['yesterday', '昨天|昨日'], ['today', '今天|今日|當天|本日']
];
const RANGE = G`${RANGES.map(([, w]) => `(${w})`).join('|')}`;
const rangeOf = (m) => RANGES[m.slice(1).findIndex(Boolean)][0];
// 這個資料說的是哪一段時間：同一句裡往前找最近的，沒有再往後看一點
function rangeAt(ranges, sh, at) {
  const from = Math.max(...['。', '；', ';', '\n'].map((c) => sh.raw.lastIndexOf(c, at)));
  const before = ranges.filter((r) => r.end <= at && r.at > from).pop(); if (before) return before.range;
  return ranges.find((r) => r.at >= at && r.at - at < 6)?.range || null;
}

// ---------- 資料 ----------
const TASK_WORD = '(?:待辦|任務|代辦|工作項目|功課|作業|to-?do)(?:事項|清單|項目)?', EVENT_WORD = '(?:行程|日程|行事曆|會議(?![記紀]錄)|課表|安排)(?:表|清單)?';
const SOURCES = [
  ['github', G`(?:([\w-]+\/[\w.-]+)\s*)?(?:的\s*)?github(?:\s*(?:上|的|專案|repo|儲存庫))*\s*([\w-]+\/[\w.-]+)?\s*(?:的)?\s*(?:更新|動態|進度|活動|提交(?:紀錄)?|commits?|議題|issues?|合併請求|pull requests?|prs?|releases?|版本)?`, (h) => ({ repo: h.raw(1) || h.raw(2) })],
  ['rss', G`${URL}\s*(?:的\s*)?(?:rss|feed)?(?:的)?(?:新?文章|更新|消息)|${URL}\s*(?:的\s*)?(?:rss|feed)`, (h) => ({ url: h.raw(1) || h.raw(2) })],
  ['rss', G`(?:rss|訂閱的(?:文章|網站|部落格|頻道)|部落格(?:的)?(?:新?文章|更新)?|電子報)(?:的)?(?:新?文章|更新|內容)?(?:\s*:?\s*${URL})?`, (h) => ({ url: h.raw(1) })],
  ['web', G`(?:網站|網頁|網址|api)?\s*${URL}(?:\s*的?(?:網頁|網站|頁面)(?:內容)?)?`, (h) => ({ url: h.raw(1) })],
  ['weather', G`天氣(?:預報|狀況)?|氣溫|降雨機率|會不會下雨|要不要帶傘`],
  ['slots', G`空檔|有空的?時(?:間|段)|空閒的?時(?:間|段)`],
  ['birthdays', G`(?:快到的?|重要的?)?生日`],
  ['subs', G`(?:要|快)?(?:續費|續約|扣款)的?(?:訂閱|服務)?|訂閱(?:服務)?(?:的?(?:續費|扣款|到期))?`],
  ['habits', G`習慣(?:打卡|進度|紀錄)?`],
  ['cards', G`(?:到期的?|要複習的?|今天的?|該複習的?)*(?:(?:日文|英文|韓文)?單字|閃卡|知識卡片?|記憶卡片?|卡片|卡組)(?:複習)?(?:清單)?`],
  ['focus', G`專注(?:時間|時數|紀錄|了多久)?|番茄鐘|工時`],
  ['ledger', G`花費|支出|開銷|收支|花了多少錢?|記帳(?:紀錄)?|消費(?:紀錄)?|帳目`],
  ['storage', G`儲存空間|空間用量|容量|檔案大小`],
  ['orphans', G`(?:孤立|落單|(?:沒有|缺少)(?:任何)?(?:連結|關聯))的?筆記`],
  ['project', G`專案(?:的)?(?:開發)?(?:進度|狀況|更新|開發|任務)?`],
  ['calendar', G`${EVENT_WORD}`],
  ['overdue', G`(?:逾期|過期|昨天沒(?:做|完成)完?)了?的?(?:${TASK_WORD}|事情?|工作)`],
  ['tasks', G`(?:未完成|還沒(?:做完?|完成)|沒(?:做完?|完成))的?(?:${TASK_WORD}|事情?|工作)`, () => ({ all: true })],
  ['done', G`(?:已經?)?(?:完成|做完)了?的?(?:${TASK_WORD}|事情?|工作|項目)|(?:完成|做完)了(?:什麼|哪些(?:事情?)?)`],
  ['tasks', G`(快?要?到期的?)?${TASK_WORD}`, (h) => ({ soon: R`到期`.test(h.m[1] || '') })],
  ['inbox', G`收件箱`],
  ['ideas', G`(?:寫的|新增的)?靈感(?:筆記)?`],
  ['prompts', G`提示詞|prompt`],
  ['notes', G`(?:新增|寫|改|修改|更新)?過?的?(?:${NAME}的?)?(?:所有的?|全部的?)?(課堂|讀書|會議|學習)?(?:筆記(?!本)|會議[記紀]錄)`, (h) => ({ tag: h.raw(1) || h.raw(2) })],
  ['files', G`附件|檔案|素材|圖片|照片`]
];
function readSources(sh, ranges) {
  const out = [];
  for (const [kind, re, read] of SOURCES) for (const h of takeAll(sh, re)) out.push({ kind, at: h.at, range: rangeAt(ranges, sh, h.at), ...read?.(h) });
  const seen = new Set(); return out.sort((a, b) => a.at - b.at).filter((s) => !seen.has(s.kind + (s.url || '')) && seen.add(s.kind + (s.url || '')));
}

// ---------- 處理 ----------
const LANGS = [['zh-TW', '繁體中文|繁中|中文|國語|華語'], ['zh-CN', '簡體中文|簡中|簡體'], ['en', '英文|英語'], ['ja', '日文|日語'], ['ko', '韓文|韓語'], ['fr', '法文|法語'], ['de', '德文|德語'], ['es', '西班牙文|西班牙語'], ['th', '泰文'], ['vi', '越南文']];
const LANG = `(?:${LANGS.map(([, w]) => w).join('|')})`;
export const langOf = (w) => LANGS.find(([, re]) => new RegExp(fold(re)).test(fold(w || '')))?.[0] || null;
const MAKE = '(?:生成|產生|產出|寫成?|整理成?|彙整成?|做成?|製作|建立|擬|草擬|列出?|給我|幫我|變成|轉成)?(?:一[份篇個張則])?(?:的)?';
const BEFORE = '((?:(?!整理|生成|產生|彙整|列出|的|把|將|成|出|寫|給|做)[^，,。；;\\s、]){0,8}?)';                 // 「專案開發」報告：前面那幾個字是主題，不是動作
const REPORT = '(?:晨間簡報|早報|晚報|日報|週報|周報|月報|季報|簡報|報告|總覽|總結|回顧|計畫|規劃|攜帶清單|準備清單|檢查清單|購物清單|複習清單|清單|行前準備|準備事項|changelog|更新說明|更新日誌|版本說明|建議|大綱|草稿|日記)';
const WORKS = [
  ['transcribe', G`(?:自動)?(?:生成|產生|轉成?|做成?|寫成?|打成|整理成?|變成)?(?:一份)?(?:的)?(?:逐字稿|文字稿)|(?:轉|打|變)成?文字|聽打|轉錄(?:成文字)?`],
  ['bilingual', G`(?:生成|產生|翻譯|做成?|製作)?(?:成)?(?:(?:雙語|中英|中日|對照)){1,3}(?:的)?字幕(?:檔)?(?:草稿)?`], ['subtitle', G`(?:加上?|生成|產生|翻譯|做成?|製作)?(?:成)?(?:${LANG}(?:的)?)?字幕(?:檔)?(?:草稿)?`],
  ['timeline', G`(?:帶|有|附)?時間戳記?(?:的)?(?:筆記|重點|章節)?|時間軸`],
  ['quiz', G`出(?:成)?(?:幾|${NUM})?\s*[題道]?(?:題目?|考題|練習題)|(?:生成|產生|做成?|變成|轉成|製作)?(?:考題|練習題|測驗題?|小考|問答題?)`],
  ['cards', G`(?:轉成?|做成?|變成|整理成|生成|產生|建立|製作)(?:一張張的?)?(?:知識|記憶|問答|閃|單字|複習|學習)?卡片?`],
  ['postpone', G`(?:就|再|然後|都|自動|並)*(?:把(?:它們?|這些|剩下的))?(?:移|延|挪|順延|延後|改)(?:期)?(?:到|至|成)\s*(明天|後天|下週|下個?(?:禮拜|星期))(?:再做|去)?`],
  ['todos', G`(?:抽出|找出|列出|挑出|抓出|擷取|提取|整理出|整理成|轉成|變成|列成|做成)(?:裡面的?|所有的?|其中的?|要做的?|新的?|一[個張份])*(?:待辦|任務|行動項目|要做的事)(?:事項|清單)?`],
  ['facts', G`(?:抽出|找出|提取|擷取)(?:裡面的?)?(?:重要)?(?:概念|關鍵字|名詞)`],
  ['related', G`(?:推薦|找出?|尋找|連結?|建立|補上)?(?:出)?(?:相關(?:的)?筆記|知識關聯|(?:筆記)?關聯|雙向連結|相關內容)`],
  ['tags', G`(?:推薦|建議|自動)?(?:加上?|打上?|貼上?|補上?|下|標上?)?(?:分類)?標籤`],
  ['classify', G`(?:自動)?(?:分類|歸類|分門別類)(?:好|到對的(?:資料夾|標籤))?`],
  ['dedupe', G`去重|(?:合併|找出|刪掉|去掉|整理)?(?:重複)的?(?:項目|資料|筆記|內容|事項)?`],
  ['palette', G`(?:抓出?|取出?|提取|挑出?|生成|做成?|整理成?)?(?:色卡|配色|調色盤|主色|色票)`],
  ['describe', G`(?:看圖|描述|說明|辨識)(?:一下)?(?:圖片|照片)?(?:內容)?|圖片(?:說明|描述)`],
  ['compress', G`壓縮(?:圖片|照片|檔案)?|縮小(?:圖片|照片)?|轉成?\s*(webp|jpe?g|png)`],
  ['translate', G`(?:翻譯|翻|譯)(?:成|為|到)?\s*(${LANG})?`],
  ['summary', G`(?:自動|幫我)?(?:生成|產生|整理|寫|做|給我|抓出?|列出?|讀|濃縮成?)?(?:一份|一段)?(?:的)?(?:摘要|重點|大意|懶人包|精華)|總結(?:一下)?|濃縮(?:一下)?`],
  ['analyze', G`分析(?:一下)?|統計(?:一下)?`],
  ['report', G`${MAKE}${BEFORE}(${REPORT})(?:的)?(?:草稿)?`],
  ['tidy', G`整理(?:一下|好)?|彙整|統整|匯總|歸納`]
];
function readWorks(sh) {
  const out = [];
  for (const [kind, re] of WORKS) for (const h of findAll(sh, re)) {
    const topic = kind === 'report' && h.m.indices[1]; out.push({ kind, at: h.at, text: h.raw(), word: kind === 'report' ? h.raw(2) : h.raw(1), topic: topic ? h.raw(1) : '' });
    if (topic) { strike(sh, h.at, topic[0]); strike(sh, topic[1], h.end); } else strike(sh, h.at, h.end);   // 主題留著，後面還要看是哪一種資料
  }
  return out.sort((a, b) => a.at - b.at);
}

// ---------- 結果放哪 ----------
const SERVICES = { discord: 'discord', telegram: 'telegram', notion: 'notion', obsidian: 'obsidian', flomo: 'flomo', memos: 'memos', slack: 'slack', line: 'line', 'home assistant': 'home-assistant', homeassistant: 'home-assistant', 'google drive': 'google-drive', 'google calendar': 'google-calendar', ntfy: 'ntfy' };
const SERVICE = `(${Object.keys(SERVICES).join('|')})`;
const TARGETS = [['webdav', 'webdav'], ['nas', 'nas|群暉|synology|qnap'], ['github', 'github|git'], ['obsidian', 'obsidian'], ['s3', 's3|r2|minio'], ['google-drive', 'google\\s*drive|雲端硬碟'], ['folder', '(?:電腦的?|這台電腦的?|本機的?)?資料夾|硬碟'], ['device', '下載|這台裝置|本機|手機裡']];
const targetOf = (s) => TARGETS.find(([, w]) => new RegExp(fold(w)).test(s))?.[0] || null;
const LEAD = '(?:請|幫我|就|再|然後|並且?|最後|自動|先|順便|也|都|同時|直接)*';
// 「不用通知」要比「通知」先讀，不然意思會相反
const STOP = G`${LEAD}(?:不(?:用|要|必)?(?:跑|執行|做)(?!完)|什麼都不(?:用|要)做|停下來|跳過|略過|(?:不(?:用|要|必)|別)(?:再)?(?:發|傳|跳)?(?:通知|提醒|理)(?:我)?)`;
const OUTS = [
  // 備份那一整句都是在說備份什麼、備份到哪
  ['backup', G`[^，,。；\n]{0,24}?備份[^，,。；\n]*`, (h) => { const s = h.m[0]; return { target: targetOf(s), what: R`附件|檔案|圖片|照片`.test(s) ? 'files' : R`筆記`.test(s) ? 'notes' : R`提示詞`.test(s) ? 'prompts' : 'all', full: R`完整|整份|全量`.test(s), name: named(h) }; }],
  ['snapshot', G`${LEAD}(?:建立|留|存|做|保存)?(?:一[份個])?(?:本地|工作區)?的?(?:快照|存檔點|還原點|歷史版本)`],
  ['mail', G`${LEAD}(?:用\s*(?:gmail|email|信箱)\s*)?(?:寄|發|傳|送)(?:出|成)?(?:一封)?(?:e-?mail|電子郵件|郵件|信)?(?:寄?給|到|去)\s*${MAIL}|${LEAD}${MAIL}(?=收)`, (h) => ({ to: h.raw(1) || h.raw(2) })],
  ['mail', G`${LEAD}(?:寄|發)(?:出|成)?(?:一封)?(?:e-?mail|電子郵件|郵件|信)(?:寄?給|到|去)?\s*((?:我(?:自己)?|[^，,。；\s的]{1,8}))?`, (h) => ({ who: h.raw(1) })],
  ['mail', G`${LEAD}寄(?:給|到)\s*([^，,。；\s]{1,8})`, (h) => ({ who: h.raw(1) })],
  ['service', G`${LEAD}(?:傳|發|送|推|同步|存|寫|貼|備份|丟|記)(?:一則|訊息|通知)?(?:到|去|給|進|在)\s*${SERVICE}(?:\s*的?${NAME})?(?:\s*(?:頻道|群組))?(?:通知我|給我)?`, (h) => ({ service: SERVICES[h.m[1].trim()], name: h.raw(2) })],
  ['append', G`${LEAD}(?:加|附加|寫|記|貼|接|補)(?:到|在|進)\s*(?:${NAME}(?:這[則篇])?(?:筆記)?|(今天的筆記|今日筆記|每日筆記|日記|同一則筆記|原本的筆記|(?:那|這)則筆記|筆記(?:的)?(?:最?後面|下面|裡面?)))(?:的?(?:最?後面|下面|裡面?|開頭|最上面))?`, (h) => ({ name: h.raw(1), which: h.raw(2) })],
  ['task', G`${LEAD}(?:建立|新增|加入?|排|記|寫|放|丟|變|轉|列)(?:到|進|成|出)?(?:一[個件])?(?:新的?)?(?:我的)?(?:待辦|任務)(?:事項|清單|裡面?)?(?:\s*[:：]?\s*${NAME})?`, (h) => ({ title: h.raw(1) })],
  ['event', G`${LEAD}(?:排|加|放|寫|記|建立|新增|安排)(?:到|進|入|在|成)?(?:一個)?(?:我的)?(?:行事曆|日曆|日程|行程)(?:裡面?|上)?`],
  ['record', G`${LEAD}(?:存|加|寫|記|放|更新|新增)(?:到|進|入)?\s*(?:${NAME}|(oc|角色|素材|作品)\s*)的?(?:資料庫|資料表|表格)`, (h) => ({ name: h.raw(1) || h.raw(2) })],
  ['file', G`${LEAD}(?:匯出|輸出|存|另存|轉)(?:成|到|為)?(?:一個)?\s*(csv|json|markdown|md|txt|純文字|檔案|資料夾)(?:檔)?`, (h) => ({ format: h.m[1] })],
  ['inbox', G`${LEAD}(?:丟|放|存|加|記)(?:到|進)(?:去)?收件箱`],
  ['note', G`${LEAD}(?:存|寫|記|做|整理|變|放|轉|建立|新增|生成|產生|留)(?:成|到|進|入|下)?(?:一[則篇份])?(?:新的?)?(?:芝芝(?:的)?)?(?:${NAME}(?:資料夾)?(?:裡面?|的)?)?(?:筆記(?!本)(?:裡面?|草稿)?|${NAME}資料夾)|(?:讀書|閱讀|課堂|會議|學習)?筆記草稿|存(?:起來|下來)|留(?:下)?草稿`, (h) => ({ folder: h.raw(1) || h.raw(2) })]
];
const named = (h) => { const m = new RegExp(fold(NAME)).exec(h.m[0]); return m ? h.raw(0).slice(m.index + 1, m.index + 1 + m[1].length) : ''; };
const SAY = '(?:(?:傳|發|跳|送|推)(?:出|個|一?[個則條])?(?:系統|桌面|手機)?(?:通知|推播|提醒)(?:給我|到手機|我)?|(?:通知|提醒|告訴|叫)(?:一下)?我|跟我說|(?:唸|念|讀|播報|說)(?:出來)?給我聽|(?:唸|念)出來|推播(?:給我)?|通知(?=$|[，。；\\s])|給我看(?!過|完|一下再|再))';
const NOTIFY = G`${LEAD}(${SAY})(?:一聲|一下)?(?:說|:|要|去|該|記得|得|可以)?\s*([^，,。；;!?\n]*)`;
// 「提醒我」後面是一件要做的事（喝水、繳卡費），還是要看的資料（今天有哪些行程）
const DATA_HEAD = R`^(?:今天|明天|這週|本週|下週|昨天|這個月|有(?!空)|沒有|哪|還|快|到期|逾期|未完成|沒|結果|重點|摘要|內容|更新|最新|新的|多少|幾|剩|天氣|行程|待辦|生日|訂閱|花費)`;
const chore = (s) => s.length > 0 && !DATA_HEAD.test(s) && (startsAction(s) || !R`天氣|行程|日程|待辦|任務|單字|卡片|生日|訂閱|花費|支出|筆記|文章|結果|重點|摘要`.test(s));
function readNotify(sh) {
  const out = [], aloud = find(sh, G`${LEAD}(?:讓芝芝|請芝芝)?(?:唸|念|讀|播報)(?:出)?(?=([^，,。；\n]{1,20}?)給我聽)`);   // 「唸今天的行程給我聽」：中間夾著內容
  if (aloud) { out.push({ kind: 'notify', at: aloud.at, voice: true, say: '' }); strike(sh, aloud.at, aloud.end); take(sh, G`給我聽`); }
  for (let h; (h = find(sh, NOTIFY));) {
    const [from, to] = h.m.indices[2], object = sh.s.slice(from, to).trim(), own = chore(object), voice = R`唸|念|播報|給我聽`.test(h.m[1]);
    out.push({ kind: 'notify', at: h.at, voice, system: R`系統|桌面|手機|推播`.test(h.m[1]), say: own ? tidy(leftover(sh).slice(from, to)) : '' }); strike(sh, h.at, own ? to : from);
  }
  return out;
}
// 「有人寄信給我」是別人寄的，不是要芝芝寄信
const OTHERS = R`(?:有人|別人|誰|對方|客戶|老師|同事|主管|同學|家人|他們?|她們?)\s*$`;
export function readOuts(sh) {
  const stops = takeAll(sh, STOP).map((h) => ({ kind: 'stop', at: h.at, mute: R`通知|提醒|理`.test(h.m[0]) })), out = [...stops, ...readNotify(sh)]; for (const [kind, re, read] of OUTS) for (const h of findAll(sh, re).filter((x) => kind !== 'mail' || !OTHERS.test(sh.s.slice(0, x.at)))) strike(sh, h.at, h.end) || out.push({ kind, at: h.at, ...read?.(h) });
  return out.sort((a, b) => a.at - b.at);
}

// ---------- 控制：先問過我、失敗怎麼辦、多久一次 ----------
export function readControls(sh) {
  const c = {};
  // 「不用先給我看」「不必先問過我」「別等我確認」是不要問。要比下面那條先讀，不然裡面的「先給我看」會被當成要先問過
  if (take(sh, G`(?:不用|不必|不需要?|不要|別|毋須|無須)(?:再|每次|每一次|特別|另外)*(?:先)?(?:等)?(?:(?:給|讓)我(?:先)?(?:看過?|確認|過目|檢查|審核|同意)|我(?:的)?(?:確認|同意|按下?同意|看過)|問過?我|經過我(?:的)?同意|(?:跟|和|向)我確認)(?:一下|一次|了)?(?=$|[，,。；;！!\s]|就|直接|自動|也)`)) c.mode = 'auto';
  if (take(sh, G`${LEAD}(?:先)?(?:給|讓)我(?:先)?(?:看過?|確認|過目|檢查|審核|同意)(?:一下|一次)?(?:之?後|以後|再|才|，|,)*(?=(?:再|才)?(?:存|寄|發|送|建立|執行|動手|改|寫|加|備份)|$|[，。])(?:再|才)?|(?:等)?我(?:確認|同意|按下?同意|看過)(?:之?後|以後|了)(?:再|才)?|(?:先|要)(?:問過?我|經過我(?:的)?同意|確認)(?:之?後|再|才)*`)) c.approve = true;
  if (take(sh, G`${LEAD}(?:只|僅)(?:要)?(?:給|產生|生成|留)?(?:我)?草稿(?:就好|即可)?|不要(?:真的)?(?:改|動)(?:到)?(?:我的)?(?:正式)?(?:資料|東西)|先不要(?:真的)?(?:動|改|寄)`)) c.mode = 'draft';
  if (take(sh, G`(?:完全|全程|直接)?自動(?:執行|跑)?(?:就好)?[，,]?(?:不用|不必|不要)(?:再)?問我|不用(?:再)?(?:先)?(?:問我|確認)|全自動|完全自動`)) c.mode = 'auto';
  const retry = take(sh, G`(?:如果|若)?(?:失敗|出錯|連不上)(?:了|的話|時)?[，,]?(?:就|請|自動|再)*(?:重試|再試|重做|重跑)\s*(${NUM})?\s*(?:次|遍)?`); if (retry) c.retries = Math.min(5, num(retry.m[1]) || 2);
  if (take(sh, G`(?:如果|若)?(?:失敗|出錯)(?:了|的話|時)?[，,]?(?:就|請)*(?:跳過|略過|繼續|不要停)(?:下一步|往下)?`)) c.onFail = 'skip';
  if (take(sh, G`(?:如果|若)?(?:失敗|出錯|沒成功)(?:了|的話|時)?[，,]?(?:就|請|要|再)*(?:通知|提醒|告訴|跟)(?:我)?(?:說)?`)) c.onFail = 'notify';
  const cap = take(sh, G`(?:一天|每天|每日)最多\s*(${NUM})\s*(?:次|遍)`); if (cap) c.perDay = num(cap.m[1]);
  const gap = take(sh, G`(?:至少|最少)?(?:間隔|隔)\s*${LENGTH}(?:再|才|以上)?(?:跑|執行)?`); if (gap) c.gap = minutes(gap.m[1], gap.m[2]);
  const few = take(sh, G`(?:挑|選|列|取|抓|只要|前)(?:出|給我)?\s*(${NUM})\s*(?=篇|則|個|件|項|筆|條|張)[篇則個件項筆條張](?:最重要的?|重要的?)?`); if (few) c.limit = num(few.m[1]);
  const wait = take(sh, G`(?:等|過|延遲|隔)\s*${LENGTH}(?:之?後|再|以後)`); if (wait) c.wait = { minutes: minutes(wait.m[1], wait.m[2]), at: wait.at };
  return c;
}

// ---------- 條件 ----------
const LINK = '(?:的話|的時候|時)?[，,\\s]*(?:才|就|則|請|幫我|再|要|就要|也)';
const IFS = [
  G`(?:如果|若是?|要是|假如|假設|萬一|當)([^。；;\n，,]{1,30}?)(?:的話|的時候|時)?(?:[，,]\s*|(?=才|就|則))(?:就|才|則|請|那就?)?([^。；;\n]*)`,
  // 「有會議才通知我」「超過三個才提醒」「沒有行程就不用通知」
  G`((?:沒有?|有|只有|超過|少於|不到|低於|高於|大於|多於|會|是|連不上|打不開|掛了|掛掉|壞了|壞掉|不正常|異常)[^。；;\n，,]{0,16}?)(?:的話|的時候|時)?(才|就(?!好))([^。；;\n]*)`
];
const ELSE = G`[，,。；\s]*(?:不然|否則|要不然|沒有的話|不是的話|其他(?:情況|時候)?|如果沒有|如果不是)(?:的話)?[，,]?(?:就|則|請)?`;
const ORDER = R`(?:放|排|列|擺)(?:在|到)?(?:最)?(?:上面|前面|開頭|最前|第一|上方)|優先|置頂|標(?:出來|紅|記|示)|特別(?:標|提|列)|排前`;
export function readIfs(sh, ranges = []) {
  const out = [];
  for (const [i, re] of IFS.entries()) for (let h; (h = find(sh, re));) {
    const text = h.raw(1), then = i ? h.raw(3) : h.raw(2), at = i ? h.m.indices[3]?.[0] : h.m.indices[2]?.[0], order = ORDER.test(h.m[i ? 3 : 2] || '');
    const other = order ? null : findElse(sh, at ?? h.end); strike(sh, h.at, other ? other.end : h.end);
    out.push({ at: h.at, text, order, orderText: order ? tidy(then) : '', then: order ? null : other && other.at < h.end ? sh.raw.slice(at, other.at) : then, other: other ? other.text : null, range: rangeAt(ranges, sh, h.at + 3) });
  }
  return out;
}
function findElse(sh, from) { const h = find(sh, ELSE, from); if (!h || h.at - from > 40) return null; const stop = sh.s.slice(h.end).search(/[。；;\n]/), end = stop < 0 ? sh.s.length : h.end + stop; return { at: h.at, end, text: sh.raw.slice(h.end, end) }; }

// 「查台中的天氣」「台中明天會下雨」：句子裡說了地點就用那裡，不用平常的地點
const CITY = '(?:[台臺][北中南東]|新北|桃園|基隆|新竹|苗栗|彰化|南投|雲林|嘉義|高雄|屏東|宜蘭|花蓮|澎湖|金門|馬祖|東京|大阪|京都|沖繩|福岡|札幌|首爾|釜山|香港|澳門|新加坡|曼谷|上海|北京|深圳|廣州|紐約|洛杉磯|舊金山|倫敦|巴黎|柏林|雪梨)(?:市|縣)?|[一-龥]{2,3}[市縣區鄉鎮]';
const SPOT = G`(${CITY})(?:的|今天|明天|後天|現在|這週|週末|早上|晚上)*(?:天氣|氣溫|溫度|降雨|會(?:不會)?下雨|下雨)|(?:查|看)(?:一下)?(?!今|明|昨|這|下|本|每|最|目前|現在)([一-龥]{2,5}?)的(?:天氣|氣溫)`;
const ANY_SPOT = G`(${CITY})`;
/** loose：已經知道在說天氣，只要找到地名就算 */
export function placeIn(sh, loose = false) { const h = find(sh, SPOT) || (loose ? find(sh, ANY_SPOT) : null); if (!h) return ''; const n = h.m.indices[1] || h.m.indices[2]; strike(sh, ...n); return sh.raw.slice(...n); }

// 看懂之後還剩下的字：真的有內容的才算漏掉，虛字和時間不算
const FILLER = G`(?:芝芝|謝謝(?:你|您)?|感謝|拜託|請|麻煩(?:你|您)?|可不可以|能不能|好嗎|喔|啦|吧|嗎|呢|啊|自動化|工作流程?|流程|建立|新增|做|弄|處理|需要|應該|記得|如何|怎麼樣?|什麼|時候|之後|其中|事情|東西|我的|你|幫我|幫忙|讓|把|將|給我|給|和|跟|與|及|或|並且?|再|然後|接著|最後|自動|就|也|都|要|想|的|了|時|後|當|用|在|到|成|裡|上|檢查|一下|查|看看?|抓|列|有沒有(?:正常|問題)|哪些|有哪些|有|還|快|重要|名稱|知識|考我|每次|每當|以及|還有|另外|順便|直接|可以|希望|我|這些|那些|它們?|所有|全部|內容|資料|是|會|先|才|每|個|一)`;
export const noRange = (s) => fold(s).replace(RANGE, ' ');
/** 沒排進去的部分，拿來老實告訴使用者 */
export const missed = (left) => left.split(/[\s，。、；：,.;:！!？?~～（）()「」]+/).map((t) => ({ t, rest: fold(t).replace(RANGE, '').replace(FILLER, '') })).filter(({ rest }) => rest.length > 1 && /[一-龥]{2}|[a-z]{3}/i.test(rest)).map(({ t }) => t.replace(/^(?:並且?|和|跟|再|然後|也|就|把|的)+|(?:並|和|跟|的|再)+$/g, '')).slice(0, 2);

export function readPlan(sh) {
  const ctl = readControls(sh), ranges = findAll(sh, RANGE).filter((h) => !R`[移延挪改]期?[到至成]\s*$`.test(sh.s.slice(0, h.at))).map((h) => ({ at: h.at, end: h.end, range: rangeOf(h.m) })), ifs = readIfs(sh, ranges);
  const works0 = readEarly(sh), outs = readOuts(sh), works = [...works0, ...readWorks(sh)].sort((a, b) => a.at - b.at), sources = readSources(sh, ranges);
  return { sources, works, outs, ifs, ctl, ranges, left: leftover(sh) };
}
// 「整理成待辦」「轉成知識卡片」看起來像要存東西，其實是處理方式，要比「結果放哪」先讀
const EARLY = WORKS.filter(([k]) => ['postpone', 'todos', 'cards', 'timeline'].includes(k));
function readEarly(sh) { return EARLY.flatMap(([kind, re]) => takeAll(sh, re).map((h) => ({ kind, at: h.at, text: h.raw(), word: kind === 'postpone' ? h.raw(1) : '' }))); }
