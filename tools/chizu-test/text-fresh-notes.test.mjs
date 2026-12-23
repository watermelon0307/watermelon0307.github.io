// 文章層級的保留語料：34 篇短文、122 個搜尋，分五批寫，每批都先在沒看過的情況下跑一次。
// 第一次跑的成績（沒看過的筆記大概是這個水準），現在的門檻只用來防止改壞：
//   新標籤第一個就對 8/12、6/10、2/3、3/5、1/4；沿用既有標籤 10/12、8/10、2/3、3/5、1/4；標題 12/12、9/10、3/3、5/5、4/4
//   分類第一名 8/12、10/10、1/3、2/5、0/4（後兩批有幾篇兩個資料夾都說得通）；要不要摘要 12/12、10/10、3/3、5/5、3/4
//   搜尋第一名 23/32、22/30、16/20、16/20、17/20；前五名 27/32、28/30、18/20、16/20、18/20
import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestTags, suggestTitle, summarize, extractTasks, moodWords, classify, SearchIndex, fold } from '../../chizu/text/index.mjs';
import { CORPUS, VAULT_TAGS } from './text-corpus.test.mjs';

const now = '2026-12-23T10:00:00+08:00';
const NOTES = [
  { id: 'cat-vet', folder: "life", tags: ["寵物","貓","貓咪","看醫生","獸醫","健康"], title: ["貓","麻糬","獸醫","結紮","疫苗"], mood: ["焦慮","捨不得","輕鬆"], events: 1, tasks: ["剪指甲","驅蟲"], brief: false, key: ["獸醫說麻糬的體重偏重，建議改吃減重飼料","一月八日下午三點打第二劑疫苗"],
    text: "麻糬今天第一次去看獸醫，在籠子裡一路叫到診所，我也跟著緊張。\n獸醫說麻糬的體重偏重，建議改吃減重飼料，一天分三餐，每餐 20 克就好。耳朵有一點耳蟎，要點藥水兩個禮拜。\n一月八日下午三點打第二劑疫苗，打完要觀察有沒有發燒或沒精神。\n記得買體內外驅蟲藥，還有幫牠剪指甲。" },
  { id: 'react-hooks', folder: "study", tags: ["程式","React","前端","開發","JavaScript","程式設計"], title: ["useEffect","React","Hook"], mood: [], events: 0, tasks: [], brief: false, key: ["依賴陣列少寫變數，畫面會拿到舊的值","回傳的函式會在下一次執行前或元件卸載時被呼叫"],
    text: "# useEffect 重點\n\nuseEffect 是 React 用來處理副作用的 Hook，例如抓資料、訂閱事件、操作 DOM。\n\n- 第二個參數是依賴陣列，陣列裡的值改變時才會重新執行\n- 空陣列代表只在掛載時跑一次\n- 依賴陣列少寫變數，畫面會拿到舊的值，這是最常見的錯誤\n- 回傳的函式會在下一次執行前或元件卸載時被呼叫，用來清掉計時器或取消訂閱\n\n如果只是要從現有的狀態算出另一個值，不需要 useEffect，直接在渲染時計算就好。" },
  { id: 'mom-care', folder: "health", tags: ["家人","媽媽","健康","照顧","醫療","看醫生","血壓","高血壓","照護"], title: ["媽媽","血壓","照顧","回診"], mood: [], events: 0, tasks: ["申請長照"], brief: false, key: ["降血壓藥改成早上吃一顆","收縮壓超過 160 或頭暈就直接去急診"],
    text: "媽媽回診紀錄（12/21）\n\n醫師調整了用藥：降血壓藥改成早上吃一顆，晚上那顆先停。膽固醇的藥照舊。\n在家每天早晚各量一次血壓，寫在本子上。收縮壓超過 160 或頭暈就直接去急診。\n鹽要再減，醬菜和泡麵盡量不要吃。\n弟弟這個月負責陪診，我負責拿藥。\n下週要打 1966 申請長照評估。" },
  { id: 'band-practice', folder: "fun", tags: ["樂團","音樂","吉他","練團","表演"], title: ["練團","樂團","表演","歌單"], mood: [], events: 1, tasks: ["訂練團室","譜"], brief: false, key: ["表演時間只有二十五分鐘，所以砍掉一首","副歌的和聲還不穩"],
    text: "12/20 練團筆記\n\n歌單先定四首：開場曲、兩首慢歌、最後一首快歌收尾。表演時間只有二十五分鐘，所以砍掉一首。\n第二首的速度從 92 改成 88，鼓手覺得比較穩。副歌的和聲還不穩，大家回去各自練。\n\n待辦\n- [ ] 阿宏：訂練團室（下次想要有錄音的）\n- [ ] 我：把第三首的譜改成 G 調\n- [x] 小柔：做海報\n\n下次練團 12/27 晚上七點，老地方。" },
  { id: 'loan-compare', folder: "money", tags: ["貸款","房貸","買房","理財","房子","銀行"], title: ["房貸","貸款","銀行"], mood: [], events: 0, tasks: [], brief: false, key: ["A 銀行前兩年利率 2.1%，第三年起 2.4%","B 銀行提前還款要收違約金"],
    text: "房貸比較\n\n| 銀行 | 利率 | 寬限期 | 開辦費 |\n| --- | --- | --- | --- |\n| A 銀行 | 2.1% | 2 年 | 5,000 |\n| B 銀行 | 2.05% | 3 年 | 8,000 |\n| C 銀行 | 2.2% | 無 | 3,000 |\n\nA 銀行前兩年利率 2.1%，第三年起 2.4%。B 銀行提前還款要收違約金，前三年內還清要付 1%。\n貸款 900 萬、三十年，A 銀行每個月大約要繳 33,700 元，佔薪水的四成。\n寬限期是指前幾年只還利息、不還本金的期間，之後每個月的負擔會突然變重。" },
  { id: 'speech', folder: "work", tags: ["演講","簡報","分享","工作","溝通"], title: ["演講","開場","分享","簡報"], mood: ["焦慮","期待","有成就感"], events: 0, tasks: [], brief: false, key: ["開場先講一個自己失敗的故事","每一張投影片只放一句話"],
    text: "準備公司內部分享的心得\n\n第一次要在八十個人面前講話，前一晚幾乎沒睡。\n後來發現觀眾記得的不是資料，是故事，所以開場先講一個自己失敗的故事，大家一笑就放鬆了。\n每一張投影片只放一句話，細節用嘴巴講，不然大家都在低頭看字。\n提前半小時到場試麥克風和轉接頭真的很重要，那天的投影機就只有 HDMI。\n講完有三個同事跑來問問題，覺得很值得。" },
  { id: 'english-news', folder: "reading", tags: ["城市","環境","氣候","climate","trees","cities","環保","heat"], title: ["tree","heat","city","cities","城市"], mood: [], events: 0, tasks: [], brief: false, key: ["Shaded streets were up to 6 degrees cooler","the cheapest way to protect older residents"],
    text: "Planting Trees to Beat the Heat\n\nCities are getting hotter every summer, and concrete makes it worse by storing heat during the day and releasing it at night. A study of 93 European cities found that raising tree cover to 30 percent could prevent one third of heat-related deaths.\n\nShaded streets were up to 6 degrees cooler than streets without trees. Researchers say that planting trees in poorer neighborhoods is the cheapest way to protect older residents, but young trees need regular watering for the first three years.\n\nCritics point out that trees also raise maintenance costs and can damage sidewalks." },
  { id: 'game-idea', folder: "idea", tags: ["遊戲","點子","靈感","桌遊","企劃"], title: ["桌遊","遊戲","夜市"], mood: [], events: 0, tasks: [], brief: false, key: ["每個玩家經營一個夜市攤位","天氣卡會影響客人數量"],
    text: "桌遊點子：夜市大亨\n\n每個玩家經營一個夜市攤位，用十個回合賺到最多錢。\n每回合先抽天氣卡，天氣卡會影響客人數量，下雨天熱湯賣得好，冰品賣不掉。\n玩家可以選擇升級攤位、買食材，或是花錢跟里長打好關係換到好位置。\n最有趣的地方應該是客人會被香味吸引，相鄰的攤位要互相競爭又互相幫忙。\n問題：三個人以上才好玩，兩個人的時候要不要加電腦對手？" },
  { id: 'shopping-baby', folder: "life", tags: ["寶寶","嬰兒","採買","購物","待產","清單"], title: ["待產","寶寶","清單","採買"], mood: [], events: 0, tasks: ["紗布巾","奶瓶","安全座椅"], brief: true, key: [],
    text: "待產包清單\n- [ ] 紗布巾 10 條\n- [ ] 奶瓶 2 支\n- [x] 產褥墊\n- [ ] 安全座椅\n- [x] 媽媽手冊影本\n- [ ] 寶寶出院衣服" },
  { id: 'quit-diary', folder: "diary", tags: ["離職","工作","日記","心情","職涯"], title: ["離職","辭職","最後一天","主管"], mood: ["輕鬆","捨不得","迷惘","害怕"], events: 0, tasks: [], brief: false, key: ["今天終於跟主管提了離職","他沒有留我，只問了交接要多久"],
    text: "今天終於跟主管提了離職。說出口的那一刻手在抖，可是說完整個人輕鬆好多。\n他沒有留我，只問了交接要多久。說不失望是騙人的，三年了，好像也沒有誰真的在意。\n下班的時候坐在座位上收東西，看到大家寫給我的生日卡，突然有點捨不得。\n接下來要做什麼還不知道，但是至少不用再每天早上胃痛著去上班了。" },
  { id: 'physics', folder: "study", tags: ["物理","力學","牛頓","科學","自然"], title: ["牛頓","運動定律","物理"], mood: [], events: 0, tasks: [], brief: false, key: ["加速度和合力成正比，和質量成反比","作用力與反作用力大小相等、方向相反"],
    text: "牛頓運動定律整理\n\n第一定律又稱慣性定律：物體不受外力時，靜止的會繼續靜止，運動的會維持等速直線運動。\n第二定律：加速度和合力成正比，和質量成反比，寫成 F = ma。\n第三定律：作用力與反作用力大小相等、方向相反，而且作用在不同的物體上，所以不會互相抵消。\n\n慣性是物體維持原本運動狀態的性質，質量越大，慣性越大。\n重量是地球對物體的引力，單位是牛頓；質量不會因為地點改變。" },
  { id: 'office-notice', folder: "work", tags: ["公告","停電","辦公室","工作"], title: ["停電","公告"], mood: [], events: 1, tasks: ["關閉","帶走"], brief: false, key: ["12/26（六）早上八點到下午兩點全棟停電檢修","伺服器會改用備用電源"],
    text: "【公告】大樓停電通知\n\n各位同仁好：\n12/26（六）早上八點到下午兩點全棟停電檢修，期間電梯與門禁都無法使用。\n請大家週五下班前把電腦關閉並拔掉插頭，冰箱裡的食物也請帶走。\n伺服器會改用備用電源，公司網站不受影響。\n如果當天一定要進辦公室，請先跟總務佳玲登記。\n\n總務部 12/21" },
  { id: 'car-repair', folder: "life", tags: ["車子","汽車","保養","維修","修車","交通","開車"], title: ["車","保養","輪胎","修車廠"], mood: [], events: 1, tasks: ["輪胎","強制險"], brief: false, key: ["煞車來令片只剩三成","總共 6,800 元"],
    text: "今天把車開去保養廠，師傅說煞車來令片只剩三成，建議這次一起換掉。機油、空氣濾網也換了，總共 6,800 元，比原廠便宜一千多。\n右後輪胎有一顆釘子，先補起來了，不過胎紋已經很淺，過年前要換輪胎。\n強制險下個月到期，記得續保。\n1/9 早上十點回去拿車。" },
  { id: 'garden-tomato', folder: "life", tags: ["植物","園藝","種植","番茄","陽台","種菜"], title: ["番茄","種"], mood: [], events: 0, tasks: [], brief: false, key: ["番茄一天至少要曬六小時太陽","側芽要摘掉，養分才會集中到果實"],
    text: "陽台種番茄筆記\n\n番茄一天至少要曬六小時太陽，光線不夠只會長葉子不結果。\n- 盆子深度要三十公分以上\n- 土乾了再澆，一次澆透，不要天天澆一點點\n- 側芽要摘掉，養分才會集中到果實\n- 開花之後改用磷鉀肥\n\n上次失敗是因為放在北邊的窗台，這次改放前陽台，應該會好很多。" },
  { id: 'us-history', folder: "study", tags: ["歷史","美國","法國大革命","革命","世界史"], title: ["法國大革命"], mood: [], events: 0, tasks: [], brief: false, key: ["1789 年 7 月 14 日，民眾攻占巴士底監獄","國家財政破產、糧食漲價和不公平的稅制是主要原因"],
    text: "法國大革命重點\n\n革命前的法國分成三個等級，教士和貴族幾乎不用繳稅，負擔全落在第三等級身上。國家財政破產、糧食漲價和不公平的稅制是主要原因。\n\n1789 年 7 月 14 日，民眾攻占巴士底監獄，象徵革命開始。同年 8 月通過《人權宣言》，主張人生而自由平等。\n1793 年路易十六被送上斷頭台，之後進入恐怖統治時期，羅伯斯比是當時的領導人。\n1799 年拿破崙發動政變，革命時期結束。" },
  { id: 'relationship', folder: "diary", tags: ["心情","感情","日記","吵架","男友","關係"], title: ["吵架","吵","他","道歉"], mood: ["難過","委屈","生氣","後悔","孤單"], events: 0, tasks: [], brief: false, key: ["其實我只是希望他先問我一句還好嗎","明明是小事，最後兩個人都說了重話"],
    text: "晚上又跟阿凱吵架了。起因只是他忘記我們約好要一起吃飯，明明是小事，最後兩個人都說了重話。\n他說我每次都把事情放大，我聽了好難過，眼淚一直掉。\n其實我只是希望他先問我一句還好嗎。\n現在一個人坐在房間，手機拿起來又放下，不知道該不該先傳訊息。" },
  { id: 'product-review', folder: "work", tags: ["產品","回饋","使用者","訪談","研究","工作","設計"], title: ["訪談","使用者","回饋"], mood: [], events: 0, tasks: ["提示文字"], brief: false, key: ["五個人裡有四個找不到匯出按鈕","第一次使用的人不知道要先建立資料夾"],
    text: "使用者訪談整理（第二輪，共五位）\n\n最大的問題是五個人裡有四個找不到匯出按鈕，它藏在設定的第三層。\n第一次使用的人不知道要先建立資料夾，看到空白畫面就離開了。\n正面的回饋集中在搜尋很快，還有手機和電腦同步沒有出過錯。\n有兩位提到希望可以用語音輸入。\n\n下一步\n- 把匯出移到右上角選單\n- 空白畫面加上提示文字與範例\n- 語音輸入先不做，下一季再評估" },
  { id: 'jeju', folder: "travel", tags: ["旅行","濟州島","韓國","自由行","行程"], title: ["濟州"], mood: [], events: 2, tasks: ["國際駕照","訂車"], brief: false, key: ["島上公車班次很少，最好租車","城山日出峰要早上五點半前到停車場"],
    text: "濟州島四天三夜\n\n2/11 09:15 桃園起飛，12:30 抵達濟州。\n2/14 17:40 回程班機。\n\n島上公車班次很少，最好租車，但是要先辦國際駕照。\n城山日出峰要早上五點半前到停車場，不然排不到。\n海鮮鍋在東門市場比較便宜，黑豬肉推薦吃中午，人少。\n\n出發前\n- [ ] 辦國際駕照\n- [ ] 訂車\n- [x] 買機票" },
  { id: 'python-notes', folder: "study", tags: ["Python","程式","學習","程式設計","爬蟲"], title: ["Python","裝飾器","生成器"], mood: [], events: 0, tasks: [], brief: false, key: ["生成器一次只產生一個值，處理大檔案時不會把記憶體吃光","裝飾器是一個接收函式、回傳新函式的函式"],
    text: "Python 進階語法\n\n裝飾器是一個接收函式、回傳新函式的函式，常用來加上紀錄、計時或權限檢查。\n\n生成器一次只產生一個值，處理大檔案時不會把記憶體吃光。用 yield 而不是 return。\n\n```python\ndef read(path):\n    with open(path) as f:\n        for line in f:\n            yield line.strip()\n```\n\n容易搞錯的地方：預設參數如果是串列，每次呼叫會共用同一個，要改成 None 再在裡面建立。" },
  { id: 'job-offer', folder: "work", tags: ["工作","職涯","錄取","offer","薪水","轉職","面試"], title: ["offer","錄取","工作","兩個"], mood: ["迷惘","焦慮"], events: 0, tasks: ["回覆"], brief: false, key: ["A 公司薪水高一成，但是每天通勤要兩個小時","B 公司可以遠端，團隊比較小"],
    text: "兩個 offer 怎麼選\n\nA 公司薪水高一成，但是每天通勤要兩個小時，加班看起來也不少。\nB 公司可以遠端，團隊比較小，主管面試時講話很誠懇，產品也是我有興趣的。\n如果只看錢會選 A，可是想到每天擠車就很累。\n問了三個朋友，兩個說選 B。\n這週五前要回覆 A 公司。" },
  { id: 'cold-remedy', folder: "health", tags: ["健康","感冒","看醫生","藥","生病"], title: ["感冒","發燒","咳嗽","扁桃腺"], mood: [], events: 0, tasks: ["多喝水"], brief: false, key: ["抗生素要連續吃滿五天，不能自己停","兩天後還發燒就回診"],
    text: "從週一開始喉嚨痛，昨天晚上燒到 38.6 度，全身痠痛。\n去診所看，醫生說是細菌性扁桃腺發炎，開了抗生素和止痛藥。\n抗生素要連續吃滿五天，不能自己停，不然容易有抗藥性。止痛藥痛的時候再吃，間隔至少四小時。\n如果兩天後還發燒就回診。\n這幾天記得多喝水，不要吃炸的。" },
  { id: 'gift-list', folder: "life", tags: ["禮物","聖誕節","清單","購物","交換禮物"], title: ["禮物","聖誕"], mood: [], events: 0, tasks: [], brief: true, key: [],
    text: "聖誕禮物\n媽媽：圍巾\n爸爸：保溫瓶\n小姪女：積木\n辦公室交換禮物 500 元以內" },
  { id: 'renovation', folder: "life", tags: ["裝潢","居家","房子","設計","裝修"], title: ["裝潢","廚房","設計師"], mood: [], events: 1, tasks: ["磁磚","報價"], brief: false, key: ["廚房要改成開放式，隔間牆要先確認是不是承重牆","總預算抓八十萬"],
    text: "新家裝潢討論\n\n廚房要改成開放式，隔間牆要先確認是不是承重牆。\n客廳不做天花板，省下來的錢拿去換窗戶。總預算抓八十萬，設計費另外算。\n設計師說工期大概兩個半月，過年期間工班休息兩週。\n\n要做的事\n1. 去看磁磚\n2. 跟另外兩家要報價\n\n下次跟設計師碰面：1/10 下午四點，新家現場。" },
  { id: 'podcast', folder: "reading", tags: ["podcast","播客","拖延","習慣","心理學","時間管理","效率"], title: ["拖延","節目","podcast","Podcast"], mood: [], events: 0, tasks: [], brief: false, key: ["拖延不是懶惰，而是在逃避不舒服的情緒","把第一步縮小到五分鐘以內"],
    text: "Podcast 筆記：為什麼我們會拖延\n\n來賓是臨床心理師。她說拖延不是懶惰，而是在逃避不舒服的情緒，像是怕做不好、怕被批評。\n愈責備自己，下次愈容易拖。\n比較有用的做法：\n- 把第一步縮小到五分鐘以內\n- 先寫下現在的感覺，再開始做\n- 完成之後給自己一點獎勵\n\n最後她提到，偶爾休息和拖延不一樣，休息之後會有精神，拖延之後只會更累。" },
  { id: 'school-trip', folder: "life", tags: ["親子","孩子","小孩","校外教學","學校","家人"], title: ["校外教學","通知"], mood: [], events: 1, tasks: ["回條","便當"], brief: false, key: ["1/15（五）早上七點四十分在校門口集合","費用 650 元隨回條一起交"],
    text: "校外教學通知\n\n三年級將於 1/15（五）前往科學博物館，早上七點四十分在校門口集合，預計下午四點返校。\n費用 650 元隨回條一起交，回條請在 1/8 前交給導師。\n當天請穿運動服，自備便當和水壺，會暈車的同學請先吃藥。" },
  { id: 'volunteer', folder: ["life","diary"], tags: ["志工","流浪動物","動物","狗","公益","服務"], title: ["志工","收容所","狗"], mood: ["滿足","開心","感動","有成就感"], events: 0, tasks: ["舊毛巾"], brief: false, key: ["每隻狗每天只有十五分鐘能出來跑"],
    text: "第一次去收容所當志工\n\n早上七點半集合，先聽一小時說明，然後分組洗狗籠。\n味道比想像中重，但是狗狗一看到人就搖尾巴，突然覺得什麼都值得了。\n工作人員說每隻狗每天只有十五分鐘能出來跑，因為人手不夠。\n下個月還想再去，下次記得帶舊毛巾過去捐。" },
  { id: 'budget-trip', folder: ["travel","money"], tags: ["預算","旅行","旅費","理財","沖繩","日本"], title: ["沖繩","預算","旅費"], mood: [], events: 0, tasks: [], brief: false, key: ["四個人總共大約 98,000 元，平均一個人 24,500 元"],
    text: "沖繩家族旅行預算\n\n機票：四人 41,200\n住宿：三晚 18,600\n租車＋油錢：9,800\n吃飯：一天抓 5,000，四天 20,000\n門票雜支：8,400\n\n四個人總共大約 98,000 元，平均一個人 24,500 元。\n目前存款夠，不用動到緊急預備金。" },
  { id: 'exam-chem', folder: "study", tags: ["化學","考試","酸鹼","複習","段考"], title: ["化學","酸鹼"], mood: [], events: 1, tasks: ["第三章","講義"], brief: false, key: ["指示劑在不同 pH 值會變色，酚酞在鹼性溶液是紅色"],
    text: "化學段考複習\n\n範圍是第三章到第五章，1/6 早上第二節考。\n\n重點\n- 指示劑在不同 pH 值會變色，酚酞在鹼性溶液是紅色\n- 中和反應會放熱\n- 強酸完全解離，弱酸只有部分解離\n\n還沒弄懂的：滴定計算。\n這週要做：重寫第三章錯題、跟小岑借講義。" },
  { id: 'night-shift', folder: "diary", tags: ["日記","工作","心情","夜班","醫院"], title: ["夜班","大夜"], mood: ["累","孤單","難過","感動"], events: 0, tasks: [], brief: false, key: [],
    text: "大夜第三天\n\n凌晨四點，整層樓只剩儀器的聲音。\n七床的阿伯一直問我幾點了，後來才知道他是怕黑。我把燈留了一盞，坐在旁邊陪他聊了十分鐘。\n交班的時候腳已經沒感覺，回家路上在公車上睡過站。\n不知道自己還能撐多久。" },
  { id: 'recipe-bento', folder: "life", tags: ["食譜","便當","料理","雞肉","做菜"], title: ["便當","雞胸"], mood: [], events: 0, tasks: [], brief: false, key: [],
    text: "一週便當備餐\n\n雞胸肉 600g，用鹽麴醃一晚\n花椰菜燙兩分鐘，放涼再裝盒\n糙米 3 杯水 3.6 杯\n\n雞胸兩面各煎三分鐘，關火燜五分鐘，切片\n週日做好分五盒，三盒冷凍、兩盒冷藏\n微波 700W 兩分半" },
  { id: 'chorus', folder: ["fun","diary"], tags: ["合唱","音樂","合唱團","唱歌","演出","練習"], title: ["合唱"], mood: [], events: 1, tasks: ["背"], brief: false, key: ["第二段的轉調大家常常慢半拍"],
    text: "合唱團練習紀錄\n\n今天練〈望春風〉和〈雪落下的聲音〉。\n第二段的轉調大家常常慢半拍，指揮說先放慢練熟再加回速度。\n女低音要注意不要搶旋律。\n\n下次練習：12/30 晚上七點，活動中心三樓。\n回家要背第二段歌詞。" },
  { id: 'server-down', folder: ["work","study"], tags: ["程式","工作","事故","伺服器","資料庫","維運","後端","當機"], title: ["當機","事故","伺服器","檢討"], mood: [], events: 0, tasks: ["告警","備援"], brief: false, key: ["原因是資料庫連線數滿了，舊的連線沒有釋放"],
    text: "12/18 網站當機檢討\n\n晚上 9:12 開始首頁打不開，9:47 恢復，影響約 1,300 位使用者。\n原因是資料庫連線數滿了，舊的連線沒有釋放。\n當下先重開伺服器，之後把連線逾時改成 30 秒。\n\n改善項目\n- [ ] 加上連線數的告警\n- [ ] 測試備援切換\n- [x] 寫事故報告" },
  { id: 'grandpa', folder: "life", tags: ["家人","外公","回憶","日記","家庭"], title: ["外公"], mood: ["想念","難過","感動","後悔"], events: 0, tasks: [], brief: false, key: [],
    text: "外公的收音機\n\n整理倉庫時翻出外公的收音機，裝上電池居然還會響。\n小時候每天傍晚，他都坐在門口聽新聞，我在旁邊寫功課。\n他很少說話，但是每次我要回台北，口袋裡都會多出一包糖。\n可惜那時候不懂，沒有多陪他坐一會兒。" },
  { id: 'gym-price', folder: "health", tags: ["健身","健身房","運動","比較","會員"], title: ["健身房"], mood: [], events: 0, tasks: [], brief: true, key: [],
    text: "健身房比較\n\n| 店 | 月費 | 距離 | 備註 |\n| --- | --- | --- | --- |\n| 甲 | 1,088 | 走路 5 分鐘 | 尖峰人很多 |\n| 乙 | 1,599 | 騎車 10 分鐘 | 有游泳池 |\n| 丙 | 899 | 捷運 2 站 | 要綁約一年 |\n\n先試乙的單次體驗再決定。" }
];
// [搜尋的字, 可以排第一的筆記]；空陣列＝什麼都不該找到
const QUERIES = [
  // 第 1 批
  ["貓 疫苗",["cat-vet"]],
  ["獸醫",["cat-vet"]],
  ["寵物看病",["cat-vet"]],
  ["useEffect 依賴",["react-hooks"]],
  ["前端框架",["react-hooks"]],
  ["媽媽 血壓",["mom-care"]],
  ["高血壓用藥",["mom-care"]],
  ["長照",["mom-care"]],
  ["樂團練習",["band-practice"]],
  ["練團室",["band-practice"]],
  ["音樂表演 歌單",["band-practice"]],
  ["房貸利率",["loan-compare"]],
  ["買房子 銀行",["loan-compare"]],
  ["loan",["loan-compare"]],
  ["上台報告 緊張",["speech", "homework"]],
  ["演講技巧",["speech"]],
  ["heat trees",["english-news"]],
  ["城市 種樹",["english-news"]],
  ["桌遊",["game-idea"]],
  ["夜市",["game-idea"]],
  ["遊戲企劃",["game-idea"]],
  ["待產包",["shopping-baby"]],
  ["嬰兒用品",["shopping-baby"]],
  ["辭職",["quit-diary"]],
  ["離職 心情",["quit-diary"]],
  ["牛頓第二定律",["physics"]],
  ["慣性",["physics"]],
  ["停電",["office-notice"]],
  ["辦公室公告",["office-notice"]],
  ["tree 30 percent",["english-news"]],
  ["reac hooks",["react-hooks"]],
  ["貓咪 體重",["cat-vet"]],
  // 第 2 批
  ["修車",["car-repair"]],
  ["汽車保養 花多少錢",["car-repair", "braindump"]],
  ["輪胎",["car-repair"]],
  ["種菜",["garden-tomato"]],
  ["蕃茄怎麼種",["garden-tomato"]],
  ["澆水",["garden-tomato", "plants"]],
  ["巴士底",["us-history"]],
  ["世界史 革命",["us-history", "history-industrial"]],
  ["拿破崙",["us-history"]],
  ["跟男友吵架",["relationship"]],
  ["爭執 難過",["relationship"]],
  ["用戶訪談",["product-review"]],
  ["匯出按鈕",["product-review"]],
  ["user interview",["product-review"]],
  ["濟州島",["jeju"]],
  ["韓國旅遊",["jeju"]],
  ["租車 駕照",["jeju"]],
  ["python 生成器",["python-notes"]],
  ["decorator",["python-notes"]],
  ["選工作 薪水",["job-offer"]],
  ["offer 比較",["job-offer"]],
  ["抗生素",["cold-remedy"]],
  ["發燒 看醫生",["cold-remedy", "clinic"]],
  ["喉嚨痛",["cold-remedy", "clinic"]],
  ["交換禮物",["gift-list"]],
  ["聖誕節",["gift-list"]],
  ["送爸爸什麼",["gift-list", "braindump"]],
  ["通勤",["job-offer"]],
  ["記憶體",["python-notes"]],
  ["機票 起飛",["jeju", "trip-kyoto"]],
  // 第 3 批
  ["裝潢預算",["renovation"]],
  ["磁磚",["renovation"]],
  ["廚房 改",["renovation", "rent-issue"]],
  ["裝修",["renovation"]],
  ["拖延症",["podcast"]],
  ["心理師",["podcast"]],
  ["節目筆記",["podcast"]],
  ["校外教學",["school-trip"]],
  ["小孩 學校 回條",["school-trip"]],
  ["集合時間",["school-trip"]],
  ["field trip",["school-trip"]],
  ["運動服 便當",["school-trip"]],
  ["冰箱 食材",["idea-fridge"]],
  ["失眠怎麼辦",["sleep-article"]],
  ["手沖咖啡",["howto-pourover"]],
  ["房東 修",["rent-issue", "phone-plumber"]],
  ["作文 小說 大綱",["novel-outline"]],
  ["閉包",["code-closure"]],
  ["重訓 菜單",["workout-log"]],
  ["牛肉麵",["recipe-noodles"]],
  // 第 4 批
  ["當志工",["volunteer"]],
  ["流浪狗",["volunteer"]],
  ["毛巾",["volunteer"]],
  ["沖繩",["budget-trip"]],
  ["旅費",["budget-trip"]],
  ["租車 多少錢",["budget-trip"]],
  ["日本 家族旅行",["budget-trip", "trip-kyoto"]],
  ["酸鹼",["exam-chem", "chem-acid"]],
  ["段考範圍",["exam-chem", "homework"]],
  ["指示劑",["exam-chem"]],
  ["夜班",["night-shift"]],
  ["值大夜",["night-shift"]],
  ["備餐",["recipe-bento"]],
  ["雞胸肉",["recipe-bento", "list-groceries"]],
  ["便當 微波",["recipe-bento"]],
  ["meal prep",["recipe-bento"]],
  ["停電",[]],
  ["借講義",["exam-chem"]],
  ["怕黑的阿伯",["night-shift"]],
  ["公益",["volunteer"]],
  // 第 5 批
  ["合唱團",["chorus"]],
  ["歌詞",["chorus"]],
  ["唱歌練習",["chorus"]],
  ["網站當掉",["server-down"]],
  ["資料庫 連線",["server-down"]],
  ["outage",["server-down"]],
  ["外公",["grandpa"]],
  ["收音機",["grandpa"]],
  ["小時候的回憶",["grandpa"]],
  ["健身房 月費",["gym-price"]],
  ["游泳",["gym-price"]],
  ["綁約",["gym-price", "rent-issue"]],
  ["會員費用",["gym-price"]],
  ["事故報告",["server-down"]],
  ["工作周報",["hans-weekly"]],
  ["買菜清單",["list-groceries"]],
  ["京都 飯店",["trip-kyoto"]],
  ["蒸發 沸點",[]],
  ["光合作用",["bio-mitochondria"]],
  ["租屋 糾紛",["rent-issue"]]
];

const near = (a, b) => { const x = fold(a), y = fold(b); return x === y || (y.length > 1 && x.includes(y)) || (x.length > 1 && y.includes(x)); };
const width = (s) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 0x2e80 ? 0.5 : 1), 0), squash = (s) => s.replace(/\s+/g, '').replace(/[*_`#]/g, '');
const FOLDERS = Object.entries({ work: '工作', life: '生活', diary: '日記', reading: '閱讀', study: '學習', travel: '旅行', health: '健康', idea: '靈感', money: '理財', fun: '娛樂', create: '創作' }).map(([id, name]) => ({ id, name }));
function rate(t, label, results, floor) {
  const bad = results.filter(([ok]) => !ok), n = results.length;
  t.diagnostic(`${label} ${n - bad.length}/${n}`);
  assert.ok((n - bad.length) / n >= floor, `${label}\n${bad.map((x) => x[1]).join('\n')}`);
}

test('標籤：新的與沿用既有的，第一個建議多半是對的', (t) => {
  const good = (d, tag) => !!tag && d.tags.some((g) => near(tag, g));
  rate(t, '新標籤第一個', NOTES.map((d) => { const [x] = suggestTags(d.text); return [good(d, x?.tag), `${d.id} ${x?.tag}`]; }), 0.85);
  rate(t, '既有標籤第一個', NOTES.map((d) => { const [x] = suggestTags(d.text, { existing: VAULT_TAGS }); return [good(d, x?.tag), `${d.id} ${x?.tag}`]; }), 0.85);
});
test('標題：抓得到重點，不超過 20 個字', (t) => rate(t, '標題', NOTES.map((d) => { const x = suggestTitle(d.text); return [width(x) <= 20 && d.title.some((g) => fold(x).includes(fold(g))), `${d.id} ${x}`]; }), 0.95));
test('分類：只給資料夾名稱', (t) => rate(t, '分類第一名', NOTES.map((d) => { const [x] = classify(d.text, FOLDERS); return [[d.folder].flat().includes(x.id), `${d.id} ${x.id}`]; }), 0.85));
test('摘要：判斷需不需要，詳細版留得住重點句', (t) => {
  rate(t, '需不需要', NOTES.map((d) => { const x = summarize(d.text); return [x.needed === !d.brief, `${d.id} ${x.reason}`]; }), 0.95);
  rate(t, '重點句', NOTES.filter((d) => !d.brief).flatMap((d) => { const x = squash(summarize(d.text, { mode: 'detail' }).text); return d.key.map((k) => [x.includes(squash(k)), `${d.id} ${k}`]); }), 0.85);
});
test('文章裡的待辦與心情', (t) => {
  rate(t, '待辦', NOTES.flatMap((d) => { const got = extractTasks(d.text, { now }); return d.tasks.map((w) => [got.some((g) => g.title.includes(w)), `${d.id} ${w}`]); }), 0.92);
  rate(t, '心情', NOTES.map((d) => { const [x] = moodWords(d.text); return [d.mood.length ? d.mood.includes(x?.word) : !x, `${d.id} ${x?.word}`]; }), 0.88);
});
test('搜尋：四十篇舊筆記裡混進新的，還是排得到前面', (t) => {
  const ix = new SearchIndex(), titleOf = (d) => d.text.split('\n')[0].replace(/^#+\s*/, '').slice(0, 30);
  for (const d of [...CORPUS, ...NOTES]) ix.add(d.id, { title: titleOf(d), text: d.text, kind: 'note', time: now });
  const list = QUERIES.map(([q, ids]) => { const r = ix.search(q, { now, limit: 10 }).map((x) => x.id); return { q, ids, r, at: ids.length ? r.findIndex((id) => ids.includes(id)) : r.length ? -1 : 0 }; });
  rate(t, '第一名', list.map((x) => [x.at === 0, `${x.q} → ${x.r.slice(0, 3).join(' ')}`]), 0.92);
  rate(t, '前五名', list.map((x) => [x.at >= 0 && x.at < 5, `${x.q} → ${x.r.slice(0, 5).join(' ')}`]), 0.97);
});
