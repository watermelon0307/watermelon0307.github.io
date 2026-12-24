// 模板目錄：開機就載入，所以只放名稱與一句說明；內容在 data/<分類>.mjs，用到才載。
// 一行一份：編號|名稱|圖示|說明|變數（變數的寫法見 fill.mjs）
import { parseVars } from './vars.mjs';

const SRC = {
  daily: ['每天與回顧', 'sun', `
daily|每日筆記|sun|三件事、隨手記、明天先做|date
top3|只做三件事|list-todo|把今天縮到三件，其他先放旁邊|date
timeblock|時間區塊|calendar-clock|把一天切成幾塊，先放重要的|date start
morning|晨間頁|sunrise|起床寫十分鐘，不用給誰看|date
evening|睡前收心|moon|把腦袋裡的事放下來再睡|date
oneline|一行日記|pencil-line|一天一行，寫滿一個月|date
weekplan|一週計畫|calendar-range|每天只放最重要的一件|date
weekreview|週回顧|calendar-check|做完的、卡住的、下週的重點|date
monthreview|月回顧|calendar-days|這個月過得怎樣，下個月調整什麼|date
yearreview|年度回顧|party-popper|十二個月的亮點和明年的題目|date`],
  meeting: ['會議', 'users', `
meeting|會議紀錄|users|議題、決議、待辦分開寫|topic:會議名稱 date place people
agenda|會議議程|list-ordered|開會前先發，準時結束|topic:會議名稱 date start minutes:開多久=60# people
oneonone|一對一談話|message-circle|近況、卡關、希望我幫什麼|name:對方 date
standup|站立會議|person-standing|昨天、今天、卡住的，一人一列|date people:成員*
brainstorm|腦力激盪|lightbulb|先發散再收斂，最後挑三個|topic:題目 people
decision|決策紀錄|gavel|當時為什麼這樣選，以後查得到|topic:要決定什麼 date
retro|回顧會議|refresh-ccw|保留、問題、下次試試|topic:哪一段 date people
userinterview|使用者訪談|mic|開場、問題、觀察、關鍵原話|name:受訪者 topic:想知道什麼 date
client|客戶拜訪|briefcase|需求、預算、時程、下一步|client:客戶 date place people
workshop|工作坊流程|presentation|每一段做什麼、要準備什麼|topic:工作坊名稱 date start people:人數或名單`],
  study: ['學習', 'graduation-cap', `
cornell|康乃爾筆記|columns-2|左邊問題、右邊內容、下面總結|course topic:這堂主題 date
lesson|課堂筆記|graduation-cap|重點、例題、老師強調的、作業|course topic:單元 teacher:老師 date
zettel|卡片盒筆記|file-stack|一張卡只講一件事，並連到別張|idea:一句話說完這個想法
mistake|錯題整理|circle-x|錯在哪、正確解法、下次怎麼認出來|subject:科目 source:題目出處 date
examplan|考前計畫|calendar-clock|範圍、每天讀什麼、模擬考|subject:考什麼 date:考試日期 days:剩幾天=7#
feynman|費曼學習法|messages-square|講給沒學過的人聽，卡住就回去補|topic:要學的概念
vocab|單字整理|languages|單字、例句、記法、同類字|lang:語言=日文/英文/韓文/其他 topic:主題 date
grammar|文法筆記|text-quote|接續、意思、例句、容易混的|point:文法 lang:語言=日文/英文/韓文/其他
lab|實驗紀錄|flask-conical|假設、步驟、數據、誤差|topic:實驗名稱 date people:組員
paper|論文閱讀|file-text|問題、方法、結果、我怎麼用|title:論文名稱 author:作者與年份
essay|報告大綱|list-tree|論點、證據、反方、結論|topic:題目 date:交件日
formula|公式整理|sigma|符號、什麼時候用、一題例題|subject:科目 topic:單元
groupwork|分組報告|users-round|分工、時程、簡報順序|topic:題目 date:報告日期 people:組員`],
  reading: ['閱讀與看展', 'book-open', `
book|讀書心得|book-open|三句話講完、最有用的、我要做什麼|book:書名 author
quotes|讀書摘錄|quote|原文、頁碼、我的想法|book:書名 author
article|文章筆記|newspaper|在講什麼、同意與不同意的|title:文章標題 url:網址
readinglist|書單|library|想讀、在讀、讀完|topic:主題=今年要讀的
bookclub|讀書會|coffee|開場問題、討論題、大家怎麼說|book:書名 date people
movie|影集觀後感|clapperboard|劇情、角色、最記得的一幕|title:片名 date
talk|演講、Podcast 筆記|podcast|時間點、重點、想再查的|title:標題 who:講者 date
exhibition|看展紀錄|frame|最喜歡的三件和為什麼|title:展覽名稱 date place
topic|主題研究|search|問題、來源、整理、還不知道的|topic:想弄懂什麼
moc|主題地圖|network|把同一個主題的筆記排成入口|topic:主題`],
  project: ['專案', 'kanban', `
prd|專案需求|clipboard-list|為誰解決什麼、做到哪裡算好|project date
projectplan|專案計畫|route|目標、里程碑、分工、風險|project date:開始日 end:結束日 people:成員*
weeklyreport|週報|file-chart-column|進度、數字、需要幫忙的|project date
okr|OKR|target|一個目標、三個看得到的結果|period:哪一季 who:誰的
smart|SMART 目標|crosshair|把願望改寫成做得到的目標|goal:想達成什麼 date:期限
raci|分工表|table-2|誰做、誰拍板、問誰、告訴誰|project people:成員*
risk|風險清單|triangle-alert|可能出什麼事、怎麼先擋|project
kickoff|啟動會議|rocket|第一次開會把話講清楚|project date people
postmortem|事後檢討|siren|時間線、原因、怎麼不再發生|topic:發生什麼事 date
sop|標準流程|list-checks|照著做就不會漏|topic:流程名稱
eventplan|活動企劃|ticket|目的、流程、預算、當天分工|topic:活動名稱 date place
budget|預算表|calculator|預估、實際、差多少|topic:用在哪裡
proposal|提案|file-pen-line|現況、做法、好處、要多少資源|topic:提案名稱 date
handover|工作交接|hand-helping|正在做的、固定要做的、找誰|from:交出去的人 to:接手的人 date`],
  creative: ['創作', 'palette', `
oc|OC 人設|user-round-pen|外表、個性、過去、怕什麼|name:角色名字 age:年齡 job:身分
relation|角色關係|share-2|誰對誰怎麼想，兩邊不一定一樣|names:角色*
voice|角色口吻|message-square-quote|口頭禪、生氣時怎麼說話|name:角色名字
world|世界觀設定|globe|規則、地理、歷史、一般人的一天|name:世界名稱
plot|故事大綱|book-marked|三幕：想要什麼、失去什麼、變成誰|title:故事名稱
chapter|章節規劃|list-ordered|這一章誰變了、結尾留什麼|title:作品 count:幾章=5#
scene|單場寫作|drama|目標、阻礙、轉折、感官細節|title:這一場
script|劇本|scroll-text|場景、動作、對白的格式|title:劇名 scene:第幾場=1
storyboard|動畫分鏡|clapperboard|鏡號、畫面、運鏡、秒數、聲音|title:片名 count:幾個鏡頭=6#
comic|漫畫分頁|layout-panel-left|每頁幾格、翻頁的地方放什麼|title:作品 count:幾頁=4#
gdd|遊戲設計文件|gamepad-2|核心玩法、循環、系統、範圍|name:遊戲名稱
level|關卡設計|map|學什麼、難度曲線、路線|name:關卡名稱
artdirection|美術方向|swatch-book|關鍵字、配色、要與不要|name:作品
commission|委託規格|file-signature|用途、尺寸、時程、修改次數|client:委託人 topic:委託內容 date:交件日
videoscript|影片腳本|video|前三秒、段落、畫面與旁白|topic:影片主題
songwriting|寫歌|music|想說的一句話、主副歌、和弦|title:歌名
idea|靈感收集|sparkles|想到什麼、可以用在哪|idea:一句話 date`],
  dev: ['開發', 'code', `
devlog|開發日誌|terminal|今天改了什麼、卡在哪、下一步|project date
bug|除錯紀錄|bug|怎麼重現、猜測、真正的原因|topic:問題 date
adr|技術決策|git-branch|背景、選項、決定、後果|topic:決定什麼 date
api|API 文件|braces|用途、參數、回傳、錯誤|name:名稱 method:方法=GET/POST/PUT/PATCH/DELETE path:路徑
readme|README|book-text|是什麼、怎麼裝、怎麼用|name:專案名稱
release|版本說明|tag|新功能、修好的、要注意的|version:版本 date
testplan|測試計畫|clipboard-check|測什麼、怎麼測、不測什麼|topic:功能
schema|資料表設計|database|欄位、型別、關聯、索引|name:資料表
deploy|上線檢查|rocket|上線前、當下、上線後|version:版本 date
techlearn|學一項技術|cpu|它解決什麼、最小範例、踩到的坑|name:技術名稱
prompt|提示詞筆記|message-square-code|目的、提示詞、好壞結果|topic:用途
snippet|程式片段|code|做什麼、程式、怎麼用|name:名稱 lang:語言=javascript/python/bash/sql/css`],
  thinking: ['思考法', 'brain', `
w5h1|5W1H|circle-help|六個問題把一件事想完整|topic:哪件事
swot|SWOT 分析|grid-2x2|優勢、弱點、機會、威脅，再配對|topic:分析誰
para|PARA 整理法|folders|專案、領域、資源、封存|date
gtd|GTD 收集與處理|inbox|全部倒出來，一件一件決定|date
fivewhys|五個為什麼|corner-down-right|一路問到真正的原因|problem:問題
proscons|利弊分析|scale|兩邊都寫，再看哪個不能接受|topic:要不要做
matrix|決策表|table-properties|給條件打分數，比出來|topic:要選什麼 options:選項*
firstprinciples|第一性原理|atom|把假設拆掉，從事實重新想|topic:問題
sixhats|六頂思考帽|hard-hat|換六種角度輪流想|topic:題目
scamper|SCAMPER|shuffle|七種改法逼出新點子|thing:要改良的東西
pdca|PDCA|refresh-cw|計畫、執行、檢查、調整|topic:要改善什麼 date
eisenhower|四象限|layout-grid|重要和緊急分開看|date
premortem|事前驗屍|skull|假設已經失敗，倒推原因|topic:計畫
secondorder|二階思考|git-fork|然後呢？再然後呢？|topic:決定
ikigai|Ikigai|heart-handshake|喜歡、擅長、需要、能養活自己|date`],
  life: ['生活', 'house', `
travel|旅行計畫|plane|每天的行程、訂位、預算、備案|place:去哪裡 date:出發日 days:玩幾天=3# people:跟誰
packing|行李清單|luggage|照天數與天氣帶，出門前再看一次|place:去哪裡 days:幾天=3# trip:類型=城市/海邊/登山/出差
recipe|食譜|chef-hat|份量、步驟、下次要改的|name:菜名 servings:幾人份=2#
mealplan|一週菜單|utensils|晚餐吃什麼，順便列採買|date
grocery|採買清單|shopping-basket|照賣場走道分，比較不會漏|date
checkup|體檢紀錄|heart-pulse|數值、參考範圍、跟上次比|date place:在哪裡做
doctor|看診筆記|stethoscope|先寫好要問的，看完記下醫囑|topic:哪裡不舒服 date place:哪一科
plant|植物日記|sprout|澆水、換盆、葉子的變化|name:植物名字 date:帶回家的日期
pet|寵物照護|paw-print|飲食、疫苗、看醫生、小怪癖|name:寵物名字
workout|訓練紀錄|dumbbell|動作、組數、重量、感覺|date part:練哪裡=全身/上半身/下半身/核心/有氧
habit|養成一個習慣|repeat|把它變小、接在舊習慣後面|habit:想養成什麼 days:先試幾天=14#
househunt|看房紀錄|key-round|採光、噪音、合約、真正的花費|place:地址 date
moving|搬家清單|package|四週前到當天，照順序做|date:搬家日 place:搬去哪裡
car|車輛保養|car|里程、項目、花費、下次時間|name:車款
gift|送禮筆記|gift|對方喜歡什麼、送過什麼|name:送給誰 date:哪一天
party|聚會籌備|cake|名單、吃的、流程、收拾|topic:什麼聚會 date place
moneymonth|每月收支計畫|wallet|固定支出、可以花的、存下來的|date
bucket|願望清單|star|想做的事，配上第一步|topic:範圍=今年/三十歲前/這輩子`],
  journal: ['手帳與心情', 'notebook-pen', `
diary|生活日記|notebook-pen|今天發生的事和當時的心情|date
fiveminute|五分鐘日記|timer|早上三句、晚上三句|date
gratitude|感謝日記|heart|三件小事和為什麼|date
mood|心情整理|cloud-sun|發生什麼、怎麼想、換個說法|date
dream|夢境紀錄|moon-star|趁還記得，寫下畫面和感覺|date
traveldiary|旅行手帳|map-pin|路線、吃到的、聽到的一句話|place:今天在哪裡 date
monthlylog|子彈筆記月誌|calendar-days|這個月每天一行與未完成|date
weekspread|一週跨頁|book-open|七天各一格，旁邊放追蹤|date
ticket|票根收藏|ticket|演出、座位、跟誰、那天的事|title:看了什麼 date place
coffee|咖啡與美食|coffee|店、點了什麼、會不會再去|place:店名 date
photoday|照片日記|image|一張照片和它前後的故事|date
futureletter|寫給未來的自己|mail|現在的狀態、想問的、想提醒的|date:寫的日期 open:什麼時候打開`],
  career: ['求職與接案', 'briefcase-business', `
jobtracker|求職追蹤|list-filter|投了哪些、到哪一關、下一步|date
interview|面試準備|user-round-check|自我介紹、可能被問的、我要問的|company:公司 role:職位 date:面試日期
star|STAR 經歷|star|情境、任務、行動、結果|topic:哪一段經歷
company|公司研究|building-2|產品、文化、薪資、要問的|company:公司
selfreview|績效自評|chart-column|做了什麼、影響、想學的|period:哪段期間
skillmap|能力地圖|signpost|現在幾分、要到幾分、怎麼練|role:目標角色
quote|接案報價|receipt-text|範圍、價格、付款、不包含什麼|client:客戶 topic:案子 date
selfintro|自我介紹|id-card|三十秒、一分鐘、書面各一版|name:名字
networking|認識新朋友|contact-round|在哪認識、聊了什麼、怎麼聯絡|name:名字 date place`]
};
// 別的叫法：打這些字、對芝芝這樣說，也找得到同一份
const ALSO = {
  zettel: '卡片盒筆記法 Zettelkasten 卡片筆記', cornell: '康乃爾筆記法 康奈爾筆記 Cornell', mistake: '學習錯題 錯題本 錯題筆記 錯題集', quotes: '閱讀摘錄 書摘 佳句摘錄', article: '閱讀筆記', book: '讀後心得 閱讀心得 讀書筆記', gdd: '遊戲策劃 遊戲企劃 遊戲開發文件 遊戲策劃案 GDD', oc: '原創角色設定 角色設定 角色卡 人物設定', script: '劇本創作 劇本格式 寫劇本', storyboard: '分鏡 分鏡表 分鏡腳本', prd: '需求文件 PRD 產品需求', devlog: '開發紀錄 工作日誌', meeting: '會議記錄 開會紀錄', idea: '靈感筆記 靈感', para: 'PARA', gtd: 'GTD', okr: '目標與關鍵結果', daily: '日記模板 每日日記 日誌', diary: '日記', lesson: '上課筆記', postmortem: '事故檢討 覆盤', retro: '覆盤', adr: 'ADR', travel: '旅遊計畫 行程規劃', budget: '預算'
};
export const GROUPS = Object.entries(SRC).map(([id, [name, icon]]) => ({ id, name, icon }));
export const TEMPLATES = Object.entries(SRC).flatMap(([group, [, , rows]]) => rows.trim().split('\n').map((r) => { const [id, title, icon, desc, vars = ''] = r.split('|'); return { id, title, icon, desc, vars, group, also: ALSO[id]?.split(' ') || [] }; }));
// 給 defineModule 的 templates：別的頁面（模板市場、快速新增）也選得到同一份
export const noteTemplates = TEMPLATES.map((t) => ({ id: 'note.' + t.id, title: t.title, desc: t.desc, icon: t.icon, kind: 'note', group: SRC[t.group][0], also: t.also,
  get vars() { return parseVars(t.vars); }, load: () => import('./index.mjs').then((m) => m.templateOf(t.id)), make: (values) => import('./index.mjs').then((m) => m.makeFrom(t.id, values)) }));
