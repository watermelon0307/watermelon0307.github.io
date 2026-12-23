// 評測語料：40 篇自己寫的各類短文與人工標註（在寫演算法之前就定稿），用來量化 text/ 各功能的正確率。
// dev 組拿來調整規則，test 組只用來驗收；兩組分開報數字，避免「自己出題自己改分數」。
// 其他測試檔也會 import 這份語料；只有直接執行這個檔案時才跑評測。
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

export const NOW = '2026-12-23T10:00:00+08:00'; // 星期三
export const CTX = { now: NOW, tz: 'Asia/Taipei' };

// 欄位：tags 可接受的標籤、keywords 人工關鍵詞、title 標題至少要含其中一個、key 摘要該抓到的句子片段、
//       tasks 該抽到的待辦、maybe 抽到或沒抽到都可以的灰色地帶、facts 該抽到的名詞解釋、events 該抽到的日程、brief＝不需要摘要
export const CORPUS = [
  {
    id: 'meeting-homepage', set: 'dev', folder: 'work', lang: 'zh-Hant',
    text: `# 首頁改版會議 12/22

時間：12/22（二）14:00–15:10
地點：三樓小會議室
出席：小安、阿哲、佩君、我

## 討論
- 目前首頁的跳出率是 62%，主要原因是載入太慢，首屏圖片有 3.8 MB。
- 佩君覺得導覽列項目太多，使用者找不到搜尋。阿哲提出把十二個項目縮成五個。
- 預算剩 18 萬，插畫如果外包大約要 6 萬。

## 決議
1. 先做「載入速度」與「導覽列」兩件事，插畫延到第二階段。
2. 新版首頁預計一月十五日上線。

## 待辦
- [ ] @阿哲 週五前把圖片壓縮完
- [ ] 佩君 12/30 前交導覽列的線稿
- [x] 訂下次會議室
- [ ] 我：跟財務確認剩下的預算`,
    tags: ['會議', '首頁改版', '首頁', '設計', '專案', '工作'], keywords: ['首頁', '改版', '導覽列', '載入', '預算', '插畫', '圖片'],
    title: ['首頁改版'], key: ['先做「載入速度」與「導覽列」兩件事', '新版首頁預計一月十五日上線', '跳出率是 62%'],
    tasks: [{ has: '圖片壓縮', due: '2026-12-25', assignee: '阿哲' }, { has: '導覽列的線稿', due: '2026-12-30', assignee: '佩君' }, { has: '確認剩下的預算' }], mood: []
  },
  {
    id: 'list-groceries', set: 'test', folder: 'life', lang: 'zh-Hant', brief: true,
    text: `週末採買
牛奶 2 瓶
雞蛋一盒
吐司
洗碗精
貓砂（上次那個牌子）
香蕉
衛生紙`,
    tags: ['採買', '購物', '清單', '購物清單'], keywords: ['牛奶', '雞蛋', '吐司', '貓砂', '採買', '香蕉', '洗碗精', '衛生紙'],
    title: ['採買'], key: [], tasks: [], mood: []
  },
  {
    id: 'diary-rain', set: 'dev', folder: 'diary', lang: 'zh-Hant',
    text: `今天下了一整天的雨，早上出門忘了帶傘，鞋子全濕了。開會的時候主管當著大家的面說我的簡報沒有重點，那一刻真的很想找個洞鑽進去。我記得小時候每次被老師罵，媽媽都會煮一碗麵線給我吃。晚上回家路上買了麵線，自己煮，味道不一樣，但是吃完好像沒那麼難過了。明天應該會放晴吧。`,
    tags: ['日記', '心情', '麵線', '雨天'], keywords: ['麵線', '簡報', '主管', '媽媽', '雨'],
    title: ['雨', '麵線', '簡報'], key: ['主管當著大家的面說我的簡報沒有重點', '吃完好像沒那麼難過了'], tasks: [], mood: ['難過', '丟臉', '委屈', '懷念', '沮喪']
  },
  {
    id: 'reading-atomic', set: 'test', folder: 'reading', lang: 'zh-Hant',
    text: `《原子習慣》讀書筆記

作者 James Clear 認為，習慣是自我改善的複利。每天進步 1%，一年後會進步 37 倍。
書裡把習慣拆成四個階段：提示、渴望、回應、獎賞。想養成好習慣，就讓提示顯而易見、讓渴望有吸引力、讓回應輕而易舉、讓獎賞令人滿足。
「習慣堆疊」是指把新習慣接在舊習慣後面，例如泡咖啡之後立刻寫三行日記。
兩分鐘法則：任何新習慣都應該能在兩分鐘內開始做。
我最有感的是身分認同這一段。作者說，真正的改變是身分的改變，目標不是跑完馬拉松，而是成為一個跑者。
我想先試習慣堆疊，每天刷完牙後做十下深蹲。`,
    tags: ['閱讀', '讀書', '習慣', '讀書筆記', '原子習慣'], keywords: ['習慣', '習慣堆疊', '提示', '渴望', '獎賞', '身分', '兩分鐘法則', '原子習慣'],
    title: ['原子習慣'], key: ['習慣是自我改善的複利', '拆成四個階段', '真正的改變是身分的改變'],
    tasks: [], maybe: ['深蹲', '習慣堆疊'], facts: [{ term: '習慣堆疊', has: '接在舊習慣後面' }, { term: '兩分鐘法則', has: '兩分鐘內開始做' }], mood: []
  },
  {
    id: 'bio-mitochondria', set: 'dev', folder: 'study', lang: 'zh-Hant',
    text: `普通生物學 第六章 細胞的能量

粒線體是細胞的能量工廠，負責有氧呼吸，產生大部分的 ATP。
粒線體（mitochondria）有雙層膜，內膜向內摺疊形成「嵴」，可以增加反應的表面積。
葉綠體只存在於植物與藻類，把光能轉換成化學能，這個過程叫做光合作用。
ATP 全名是腺苷三磷酸，是細胞直接使用的能量貨幣。
內共生學說認為，粒線體與葉綠體原本是獨立的細菌，被較大的細胞吞入後沒有被消化，逐漸演變成胞器。證據包括它們有自己的環狀 DNA、有雙層膜，而且可以自行分裂。
醣解作用發生在細胞質，不需要氧氣，每分子葡萄糖淨得 2 個 ATP。`,
    tags: ['生物', '生物學', '細胞', '學習', '粒線體'], keywords: ['粒線體', '細胞', 'ATP', '葉綠體', '能量', '光合作用', '內共生學說', '醣解作用'],
    title: ['生物', '細胞', '能量'], key: ['粒線體是細胞的能量工廠', '內共生學說認為', '把光能轉換成化學能'],
    tasks: [], facts: [{ term: '粒線體', has: '能量工廠' }, { term: 'ATP', has: '腺苷三磷酸' }, { term: '光合作用', has: '光能' }, { term: '內共生學說', has: '細菌' }], mood: []
  },
  {
    id: 'history-industrial', set: 'test', folder: 'study', lang: 'zh-Hant',
    text: `工業革命重點整理
工業革命大約從 1760 年代開始，最早發生在英國。英國有豐富的煤礦、穩定的政治環境，還有海外殖民地提供原料與市場，因此成為起點。
1769 年，瓦特改良蒸汽機並取得專利，讓工廠不必再蓋在河邊。1785 年，卡特萊特發明動力織布機，紡織業的產量大幅增加。1825 年，史蒂芬生設計的火車行駛在斯托克頓與達靈頓之間，是世界上第一條公共鐵路。
生產方式從家庭手工業變成工廠制度，大量農村人口搬進城市，曼徹斯特的人口在五十年內成長了將近六倍。
工人一天要工作十二到十六小時，童工問題嚴重，1833 年英國通過工廠法，限制童工的工時。`,
    tags: ['歷史', '工業革命', '學習'], keywords: ['工業革命', '英國', '蒸汽機', '瓦特', '工廠', '童工', '紡織業', '鐵路'],
    title: ['工業革命'], key: ['最早發生在英國', '瓦特改良蒸汽機', '從家庭手工業變成工廠制度'], tasks: [], mood: []
  },
  {
    id: 'recipe-noodles', set: 'dev', folder: 'life', lang: 'zh-Hant',
    text: `番茄牛肉麵（4 人份）

材料：牛腱 900 g、牛番茄 5 顆、洋蔥 1 顆、薑 6 片、蒜頭 8 瓣、豆瓣醬 2 大匙、醬油 100 ml、冰糖 15 g、麵條 4 人份

作法
1. 牛腱切塊，冷水下鍋煮滾，撈出來把血水沖乾淨。
2. 熱鍋爆香薑、蒜與洋蔥，加入豆瓣醬炒出紅油。
3. 放入番茄炒軟，再放牛肉、醬油和冰糖，加水淹過食材。
4. 小火燉 90 分鐘，關火後燜 30 分鐘，牛肉才會軟嫩入味。
5. 麵條另外煮，最後淋上湯頭。

小提醒：番茄要分兩次放，一半一開始炒，一半最後二十分鐘再下，湯頭才有層次。`,
    tags: ['食譜', '料理', '牛肉麵', '番茄牛肉麵', '煮飯'], keywords: ['番茄', '牛肉', '牛腱', '洋蔥', '豆瓣醬', '湯頭', '麵條', '番茄牛肉麵'],
    title: ['牛肉麵'], key: ['番茄要分兩次放', '小火燉 90 分鐘'], tasks: [], mood: []
  },
  {
    id: 'trip-kyoto', set: 'test', folder: 'travel', lang: 'zh-Hant',
    text: `京都五天四夜

12/28 桃園 08:50 起飛，12:20 到關西機場，搭 HARUKA 到京都站。
12/29 伏見稻荷大社要早點去，七點前人比較少。下午去清水寺和二年坂。
12/30 嵐山竹林、渡月橋，晚上七點在先斗町吃晚餐，已經訂位。
12/31 自由活動，想去京都國立博物館。
1/1 中午回大阪，17:30 的飛機。

還沒做的：
- 買 eSIM
- 換日幣，大約 8 萬
- 記得跟房東說要出門五天，請他幫忙收包裹
- 訂機場接送`,
    tags: ['旅行', '京都', '日本', '旅遊', '行程'], keywords: ['京都', '關西機場', '清水寺', '嵐山', '伏見稻荷大社', '日幣', '先斗町', 'eSIM'],
    title: ['京都'], key: ['08:50 起飛', '17:30 的飛機'],
    tasks: [{ has: 'eSIM' }, { has: '日幣' }, { has: '房東' }, { has: '接送' }], maybe: ['伏見稻荷', '博物館'], events: 3, mood: []
  },
  {
    id: 'workout-log', set: 'dev', folder: 'health', lang: 'zh-Hant', brief: true,
    text: `12/21 練腿日
深蹲 60kg 5x5，最後一組有點晃
羅馬尼亞硬舉 50kg 4x8
腿推 120kg 3x12
弓箭步 各 12 下 x 3
跑步機 20 分鐘，心率平均 142
膝蓋外側有點緊，下次先做臀中肌啟動。體重 64.2，睡 6.5 小時。`,
    tags: ['健身', '運動', '訓練', '重訓', '練腿'], keywords: ['深蹲', '硬舉', '腿推', '弓箭步', '跑步機', '心率', '膝蓋', '練腿'],
    title: ['練腿', '深蹲', '訓練'], key: [], tasks: [], maybe: ['臀中肌'], mood: []
  },
  {
    id: 'japanese-grammar', set: 'test', folder: 'study', lang: 'zh-Hant',
    text: `日文 N3 文法

〜ながら：表示兩個動作同時進行，前後主詞要一樣。
例：音楽を聞きながら勉強します。（一邊聽音樂一邊讀書）

〜ば〜ほど：越……越……
例：練習すればするほど上手になる。

〜わけではない：並不是……，用來否定一部分。

單字
| 單字 | 讀音 | 意思 |
| --- | --- | --- |
| 諦める | あきらめる | 放棄 |
| 慌てる | あわてる | 慌張 |
| 締め切り | しめきり | 截止日期 |
| 余裕 | よゆう | 餘裕、從容 |`,
    tags: ['日文', '文法', '日文學習', 'N3', '學習', '單字'], keywords: ['日文', '文法', 'N3', '單字', '主詞'],
    title: ['日文', 'N3', '文法'], key: ['表示兩個動作同時進行'], tasks: [],
    facts: [{ term: 'ながら', has: '同時進行' }, { term: '諦める', has: '放棄' }, { term: '締め切り', has: '截止日期' }, { term: '余裕', has: '從容' }], mood: []
  },
  {
    id: 'english-email', set: 'dev', folder: 'work', lang: 'en',
    text: `Hi team,

Thanks for joining the call this morning. Here is a quick recap.

We agreed to move the launch from January 12 to January 19 because the payment provider still needs to finish its security review. Marketing will keep the teaser campaign on the original schedule.

Action items:
- Kevin: send the revised budget to finance by Friday
- Mia to update the landing page copy
- Please review the contract draft before Dec 29

I was really impressed with how quickly the support team fixed the login bug last week.

Best,
Rachel`,
    tags: ['launch', 'budget', '會議', '專案', '工作', 'meeting'], keywords: ['launch', 'budget', 'security review', 'payment', 'campaign', 'contract', 'landing page', 'review'],
    title: ['launch', 'recap', 'Launch', 'Recap'], key: ['move the launch from January 12 to January 19'],
    tasks: [{ has: 'revised budget', due: '2026-12-25', assignee: 'Kevin' }, { has: 'landing page', assignee: 'Mia' }, { has: 'contract draft', due: '2026-12-29' }], mood: []
  },
  {
    id: 'hans-weekly', set: 'test', folder: 'work', lang: 'zh-Hans',
    text: `本周工作周报

1. 完成了用户登录模块的重构，接口响应时间从 800 毫秒降到 210 毫秒。
2. 修复了订单导出乱码的问题，原因是文件没有加 BOM。
3. 和产品部对齐了下个季度的需求，优先做会员积分。

下周计划
- 会员积分的数据库设计
- 周四前把接口文档发给前端
- 请小刘帮忙申请测试服务器

风险：测试环境只有一台服务器，压力测试可能要排队。`,
    tags: ['周報', '週報', '周报', '工作', '開發', '接口', '會員積分'], keywords: ['接口', '会员积分', '服务器', '测试', '用户登录', '订单', '数据库', '周报'],
    title: ['周报'], key: ['完成了用户登录模块的重构', '优先做会员积分'],
    tasks: [{ has: '数据库设计' }, { has: '接口文档' }, { has: '服务器', assignee: '小刘' }], mood: []
  },
  {
    id: 'code-closure', set: 'dev', folder: 'study', lang: 'zh-Hant',
    text: `# JavaScript 閉包

閉包（closure）是函式加上它被建立時的詞法環境。內層函式可以讀到外層函式的變數，就算外層已經執行完也一樣。

\`\`\`js
function counter() {
  let n = 0;
  return () => ++n;
}
\`\`\`

常見用途：
- 保護變數，不讓外面直接改
- 做出帶有狀態的函式，例如計數器、防抖

要注意的地方：在迴圈裡用 var 宣告變數，所有閉包會共用同一個變數，改用 let 就沒事。閉包會讓變數留在記憶體裡，不需要的時候把參考設成 null。`,
    tags: ['程式', 'JavaScript', '閉包', '學習', '程式設計'], keywords: ['閉包', 'JavaScript', '函式', '變數', '迴圈', '記憶體', '詞法環境', 'closure'],
    title: ['閉包'], key: ['閉包（closure）是函式加上它被建立時的詞法環境', '在迴圈裡用 var 宣告變數'], tasks: [], facts: [{ term: '閉包', has: '詞法環境' }], mood: []
  },
  {
    id: 'idea-fridge', set: 'test', folder: 'idea', lang: 'zh-Hant',
    text: `靈感：冰箱管家

每次打開冰箱都發現有東西過期，尤其是豆腐跟葉菜。如果冰箱門上有一塊小螢幕，掃一下發票就自動記錄買了什麼、什麼時候到期，快過期的時候直接推薦食譜，應該很多人會想用。
最大的問題是大家懶得記錄，所以輸入一定要是零步驟。發票有品項名稱，可以拿來猜保存期限。
可能的收入：食譜裡放生鮮電商的購買連結，抽成 3% 到 5%。
先找十個常煮飯的朋友聊聊，看他們現在怎麼處理。`,
    tags: ['靈感', '點子', '產品', '冰箱', '創業'], keywords: ['冰箱', '發票', '食譜', '過期', '保存期限', '冰箱管家', '記錄'],
    title: ['冰箱'], key: ['掃一下發票就自動記錄買了什麼', '輸入一定要是零步驟'], tasks: [], maybe: ['朋友聊聊', '常煮飯的朋友'], mood: []
  },
  {
    id: 'braindump', set: 'dev', folder: 'life', lang: 'zh-Hant',
    text: `明天要把履歷改完寄給人資，還有記得去郵局領包裹，週末之前要把冷氣濾網洗一洗。爸爸生日是 1/8，要先訂餐廳，蛋糕也要訂。對了，電費還沒繳，月底到期。昨天已經把車子送去保養了。`,
    tags: ['待辦', '生活', '雜事', '清單'], keywords: ['履歷', '包裹', '冷氣濾網', '餐廳', '電費', '蛋糕', '生日'],
    title: ['履歷', '待辦', '包裹', '電費'], key: ['明天要把履歷改完寄給人資', '電費還沒繳'],
    tasks: [{ has: '履歷', due: '2026-12-24' }, { has: '包裹' }, { has: '濾網' }, { has: '餐廳' }, { has: '蛋糕' }, { has: '電費', due: '2026-12-31' }], mood: []
  },
  {
    id: 'phone-plumber', set: 'test', folder: 'life', lang: 'zh-Hant',
    text: `水電行張師傅 0912-345-678
廚房水槽漏水，他說可能是軟管老化，換一條材料加工錢 800，如果要換龍頭另外算，大概 1500 到 2200。
約星期六早上十點過來，地址給他了。要先把水槽下面的東西清空。`,
    tags: ['水電', '居家', '修繕', '維修', '家裡'], keywords: ['水槽', '漏水', '張師傅', '軟管', '龍頭', '水電行', '廚房'],
    title: ['水', '漏水', '張師傅'], key: ['廚房水槽漏水', '約星期六早上十點過來'], tasks: [{ has: '清空' }], events: 1, mood: []
  },
  {
    id: 'clinic', set: 'dev', folder: 'health', lang: 'zh-Hant',
    text: `12/18 看診紀錄（林醫師，耳鼻喉科）

喉嚨痛三天，晚上咳得比較厲害，沒有發燒。醫生說是過敏加上鼻涕倒流，不是感冒。
開了三天的藥：抗組織胺一天兩次飯後吃，止咳糖漿睡前 10 ml。
醫生交代少吃冰、多喝溫水，枕頭套每週換洗。
一月五日下午回診，如果咳超過三週要照 X 光。`,
    tags: ['健康', '看診', '醫療', '就醫', '過敏'], keywords: ['過敏', '鼻涕倒流', '喉嚨痛', '回診', '抗組織胺', '耳鼻喉科', '止咳糖漿', '看診'],
    title: ['看診', '耳鼻喉科'], key: ['醫生說是過敏加上鼻涕倒流', '一月五日下午回診'], tasks: [], maybe: ['回診', 'X 光', '枕頭套', '溫水'], events: 1, mood: []
  },
  {
    id: 'finance-november', set: 'test', folder: 'money', lang: 'zh-Hant',
    text: `十一月花費檢討

這個月總共花了 38,420 元，比預算多了 5,420。最大的一筆是房租 14,000，再來是吃飯 9,860，光是外送就佔了 4,300。
訂閱服務每個月 1,270，其中有兩個幾乎沒在用。
儲蓄率只有 18%，目標是 25%。
下個月的做法：外送改成一週最多一次，把沒在用的健身房會員和影音訂閱取消，發薪日當天先轉 8,000 到儲蓄帳戶。
好消息是信用卡分期這個月繳完了，之後每個月會多 2,500 可以用。`,
    tags: ['理財', '記帳', '預算', '花費', '財務', '儲蓄'], keywords: ['花費', '預算', '外送', '房租', '訂閱', '儲蓄', '信用卡', '儲蓄率'],
    title: ['花費'], key: ['總共花了 38,420 元', '外送改成一週最多一次'], tasks: [], maybe: ['外送', '取消', '儲蓄帳戶'], mood: []
  },
  {
    id: 'film-review', set: 'dev', folder: 'fun', lang: 'zh-Hant',
    text: `看完《海街日記》

這部電影幾乎沒有什麼大事發生，四個姊妹在鎌倉的老房子裡醃梅子、吃飯、吵架、和好，卻讓人看得很平靜。
是枝裕和很會拍餐桌。每一頓飯都在說關係：誰坐在哪裡、誰先動筷子、誰把魚夾給誰。
最喜歡的一段是小鈴坐在腳踏車後座穿過櫻花隧道，沒有台詞，只有風聲，我看到的時候眼眶有點熱。
電影想說的大概是，家人不一定是血緣決定的，而是一起生活出來的。
配樂是菅野洋子，原聲帶很適合下雨天聽。
給 4.5 顆星，想再看一次。`,
    tags: ['電影', '影評', '心得', '海街日記', '觀影'], keywords: ['海街日記', '電影', '姊妹', '鎌倉', '是枝裕和', '餐桌', '家人', '櫻花隧道'],
    title: ['海街日記'], key: ['家人不一定是血緣決定的', '四個姊妹在鎌倉的老房子裡'], tasks: [], mood: ['感動', '平靜', '喜歡']
  },
  {
    id: 'letter-mom', set: 'test', folder: 'diary', lang: 'zh-Hant',
    text: `媽：

最近天氣變冷了，你早上去公園運動要多穿一件。上次你寄來的蘿蔔糕很好吃，室友也說很好吃，兩天就吃完了。
工作還算順利，新的主管人很好，會教我很多東西。只是有時候下班回到家，屋子裡安安靜靜的，會特別想念家裡吵吵鬧鬧的樣子。
過年我會提早三天回去，幫你一起大掃除。不要再自己搬那些重的東西了，等我回去再搬。
小黃還好嗎？牠有沒有胖一點？
愛你。`,
    tags: ['家人', '家庭', '信', '媽媽', '生活'], keywords: ['媽', '蘿蔔糕', '主管', '過年', '大掃除', '想念', '工作'],
    title: ['媽', '過年', '家', '信'], key: ['會特別想念家裡吵吵鬧鬧的樣子', '過年我會提早三天回去'], tasks: [], maybe: ['大掃除', '提早三天'], mood: ['想念', '孤單']
  },
  {
    id: 'news-bus', set: 'dev', folder: 'reading', lang: 'zh-Hant',
    text: `市區公車全面電動化 2030 年前完成

市府今天宣布，全市 3,200 輛市區公車將在 2030 年以前全面改為電動車，第一階段先汰換車齡超過八年的 860 輛，預計明年三月開始交車。
交通局表示，每輛電動公車一年可以減少約 60 公噸的碳排放，維修費用也比柴油車低三成。不過電動公車的購車成本是柴油車的兩倍，市府將補助業者四成的差額。
業者最擔心的是充電設施不足。目前全市只有 14 座公車充電站，主要集中在東區，市府承諾兩年內增加到 45 座。
學者建議，除了換車，也要同步檢討路線與班次，否則民眾搭乘意願不會提高。
環保團體則呼籲公布電池回收計畫，避免十年後產生大量廢電池。`,
    tags: ['交通', '電動公車', '公車', '環保', '新聞'], keywords: ['電動公車', '公車', '市府', '充電站', '柴油車', '碳排放', '電池回收', '電動化'],
    title: ['公車'], key: ['全面改為電動車', '購車成本是柴油車的兩倍', '充電設施不足'], tasks: [], mood: []
  },
  {
    id: 'howto-pourover', set: 'test', folder: 'life', lang: 'zh-Hant',
    text: `手沖咖啡參數

粉水比 1:15，豆子 20 克配 300 毫升的水，水溫 92 度。研磨度跟二砂糖差不多粗細。
第一段悶蒸 40 毫升，等 30 秒。第二段繞圈注水到 180 毫升，第三段到 300 毫升，總時間控制在兩分鐘到兩分半。
太酸就磨細一點或提高水溫，太苦就反過來。
淺焙適合 93 到 95 度，深焙降到 86 度左右。
新鮮的豆子悶蒸時會膨脹冒泡，如果完全沒有反應，多半是豆子放太久了。`,
    tags: ['咖啡', '手沖', '手沖咖啡'], keywords: ['手沖', '咖啡', '悶蒸', '水溫', '豆子', '粉水比', '研磨度', '淺焙'],
    title: ['咖啡'], key: ['粉水比 1:15', '太酸就磨細一點'], tasks: [], mood: []
  },
  {
    id: 'rent-issue', set: 'dev', folder: 'life', lang: 'zh-Hant',
    text: `跟房東談續約的紀錄

房東希望從二月開始每個月漲 1,500，理由是管理費調高。我說浴室的抽風機壞了半年都沒修，熱水器也常常忽冷忽熱，如果要漲價，這兩個要先處理。
他同意一月底以前修好抽風機，熱水器會請師傅來看。
租金最後談到漲 800，合約簽兩年，提早解約要賠一個月。
我需要在 1/10 前回覆他，並把修繕的約定寫進合約。`,
    tags: ['租屋', '房東', '合約', '續約', '居家', '租房'], keywords: ['房東', '續約', '租金', '合約', '抽風機', '熱水器', '管理費', '修繕'],
    title: ['續約', '房東'], key: ['租金最後談到漲 800', '他同意一月底以前修好抽風機'],
    tasks: [{ has: '回覆', due: '2027-01-10' }, { has: '修繕' }], maybe: ['抽風機', '熱水器'], mood: []
  },
  {
    id: 'party-plan', set: 'test', folder: 'fun', lang: 'zh-Hant',
    text: `小芸 30 歲驚喜派對

日期：一月十六日（六）晚上六點半
地點：阿凱家頂樓
人數：14 人，兩位吃素

分工
- 阿凱：借投影機、佈置燈串
- 小美負責蛋糕，要無麩質的
- 我：做一支三分鐘的影片，跟大家收照片
- 麻煩大衛把小芸騙過來，理由就說去看房子

預算每人 600 元，多的買氣球。千萬不要在群組 @小芸！`,
    tags: ['活動', '派對', '生日', '朋友', '聚會'], keywords: ['派對', '小芸', '蛋糕', '影片', '投影機', '阿凱', '預算', '氣球'],
    title: ['派對'], key: ['一月十六日（六）晚上六點半'],
    tasks: [{ has: '投影機', assignee: '阿凱' }, { has: '蛋糕', assignee: '小美' }, { has: '影片' }, { has: '小芸騙過來', assignee: '大衛' }], maybe: ['氣球', '收照片', '燈串'], events: 1, mood: []
  },
  {
    id: 'econ-inflation', set: 'dev', folder: 'study', lang: 'zh-Hant',
    text: `總體經濟學筆記：通貨膨脹

通貨膨脹是指一段時間內物價水準持續而普遍地上漲，貨幣的購買力因此下降。
成因主要有兩種。需求拉動型：總需求超過總供給，錢太多而東西太少。成本推動型：原物料或工資上漲，廠商把成本轉嫁給消費者。
消費者物價指數（CPI）是衡量通貨膨脹最常用的指標，它追蹤一籃子商品與服務的價格變化。
中央銀行通常用升息來壓低通膨，因為利率提高後，借錢的成本增加，消費與投資會減少。
停滯性通膨指的是經濟停滯、失業率高，同時物價又上漲的情況，1970 年代的石油危機就是典型的例子。`,
    tags: ['經濟', '經濟學', '通貨膨脹', '學習', '總體經濟學'], keywords: ['通貨膨脹', '物價', '消費者物價指數', '停滯性通膨', '升息', '成本', '需求', 'CPI', '通膨'],
    title: ['通貨膨脹'], key: ['通貨膨脹是指一段時間內物價水準持續而普遍地上漲', '中央銀行通常用升息來壓低通膨'],
    tasks: [], facts: [{ term: '通貨膨脹', has: '物價水準' }, { term: '需求拉動型', has: '總需求' }, { term: '成本推動型', has: '廠商' }, { term: '消費者物價指數', has: '' }, { term: '停滯性通膨', has: '經濟停滯' }], mood: []
  },
  {
    id: 'geo-taiwan', set: 'test', folder: 'study', lang: 'zh-Hant',
    text: `台灣地理小抄

| 項目 | 名稱 |
| --- | --- |
| 最高峰 | 玉山，3952 公尺 |
| 最長河流 | 濁水溪，186 公里 |
| 最大湖泊 | 日月潭 |
| 面積最大縣市 | 花蓮縣 |

北回歸線通過嘉義與花蓮。台灣位於歐亞板塊與菲律賓海板塊的交界，所以地震頻繁。
東北季風在冬天帶來北部的降雨，西南氣流則在夏天帶來南部的豪雨。`,
    tags: ['地理', '台灣', '台灣地理', '學習'], keywords: ['台灣', '玉山', '濁水溪', '日月潭', '花蓮', '板塊', '季風', '地理'],
    title: ['地理'], key: ['台灣位於歐亞板塊與菲律賓海板塊的交界', '東北季風在冬天帶來北部的降雨'],
    tasks: [], facts: [{ term: '最高峰', has: '玉山' }, { term: '最長河流', has: '濁水溪' }, { term: '最大湖泊', has: '日月潭' }, { term: '面積最大縣市', has: '花蓮縣' }], mood: []
  },
  {
    id: 'dream', set: 'dev', folder: 'diary', lang: 'zh-Hant',
    text: `昨晚的夢

我在一座淹水的圖書館裡划船，書都浮在水面上，封面發著淡淡的光。櫃檯坐著一隻戴眼鏡的貓，牠說借書要用一段記憶來換。我拿小學畢業那天換了一本沒有字的書，翻開以後聽見海浪的聲音。
後來水慢慢退掉，地上全是貝殼。我想找回那本書，貓說它已經還給別人了。
醒來的時候枕頭有點濕，不知道為什麼覺得很捨不得。`,
    tags: ['夢', '夢境', '日記'], keywords: ['夢', '圖書館', '貓', '書', '記憶', '海浪', '貝殼'],
    title: ['夢', '圖書館'], key: ['我在一座淹水的圖書館裡划船', '借書要用一段記憶來換'], tasks: [], mood: ['捨不得', '不捨', '失落']
  },
  {
    id: 'novel-outline', set: 'test', folder: 'create', lang: 'zh-Hant',
    text: `長篇小說大綱：《鹽的氣味》

主角：林潮生，三十四歲，燈塔管理員的兒子，離家十六年。
配角：阿滿，開雜貨店的老太太，知道父親失蹤的真相。

第一幕：潮生收到父親留下的鑰匙，回到小島。島上的人都避著他。
第二幕：他在燈塔的日誌裡發現被撕掉的三頁，時間正好是母親過世的那一週。阿滿說，有些事情知道了就回不去了。
第三幕：颱風夜，他打開地下室，找到父親寫了一半的信。
結局先保留兩個版本：父親還活著，或是父親早就在海裡。

主題是原諒，不是尋找真相。`,
    tags: ['小說', '寫作', '創作', '大綱', '故事', '鹽的氣味'], keywords: ['小說', '父親', '燈塔', '潮生', '阿滿', '小島', '真相', '鹽的氣味'],
    title: ['鹽的氣味', '小說'], key: ['潮生收到父親留下的鑰匙', '主題是原諒'], tasks: [], mood: []
  },
  {
    id: 'interview-prep', set: 'dev', folder: 'work', lang: 'zh-Hant',
    text: `星期四面試準備（產品經理，上午十點半，視訊）

自我介紹控制在兩分鐘：現在在做什麼、最有成就感的專案、為什麼想換。
一定會被問的：為什麼離開現在的公司、怎麼決定功能的優先順序、跟工程師意見不合怎麼辦。
準備一個失敗的例子，重點放在後來學到什麼。
要問對方的問題：團隊現在最大的瓶頸是什麼？這個職缺是新開的還是補人？
前一天晚上把履歷再看一遍，測試鏡頭和麥克風。`,
    tags: ['面試', '求職', '工作', '產品經理', '職涯'], keywords: ['面試', '自我介紹', '產品經理', '履歷', '團隊', '優先順序', '瓶頸'],
    title: ['面試'], key: ['自我介紹控制在兩分鐘', '準備一個失敗的例子'],
    tasks: [{ has: '履歷' }], maybe: ['測試鏡頭', '失敗的例子', '麥克風', '自我介紹'], events: 1, mood: []
  },
  {
    id: 'homework', set: 'test', folder: 'study', lang: 'zh-Hant',
    text: `【國文課】作業公告

1. 期末報告題目請在 12/28 前寄到老師信箱，格式為 Word 檔，檔名寫班級座號。
2. 報告字數 2000 到 3000 字，至少引用三本書，1/11 上課時繳交紙本。
3. 下週三要考〈赤壁賦〉默寫。
4. 分組名單還沒填的同學，今天放學前填好。
缺交一次扣十分，遲交每天扣兩分。`,
    tags: ['作業', '國文', '學校', '報告', '考試', '課業', '國文課'], keywords: ['期末報告', '國文', '作業', '赤壁賦', '默寫', '分組名單', '紙本'],
    title: ['國文', '作業'], key: ['期末報告題目請在 12/28 前寄到老師信箱', '1/11 上課時繳交紙本'],
    tasks: [{ has: '期末報告題目', due: '2026-12-28' }, { has: '紙本', due: '2027-01-11' }, { has: '分組名單', due: '2026-12-23' }], maybe: ['赤壁賦', '默寫', '引用'], events: 1, mood: []
  },
  {
    id: 'retro-sprint', set: 'dev', folder: 'work', lang: 'zh-Hant',
    text: `專案回顧：訂房系統第三期

做得好的地方：每天站會控制在十分鐘內，問題當天就會被提出來。自動化測試涵蓋率從 40% 提高到 72%，上線後只有兩個小問題。
做得不好的地方：需求在開發到一半的時候改了三次，後端花了四天重做付款流程。設計稿的檔案版本混亂，有人用到舊版。
學到的事：需求變更一定要留下書面紀錄，並重新估時間。
下一期要試的事：每週一凍結需求；設計稿統一放在同一個資料夾，檔名加日期。
整體來說，團隊的默契比上一期好很多，大家都有點累，但很有成就感。`,
    tags: ['專案', '回顧', '工作', '訂房系統', '專案回顧'], keywords: ['需求', '訂房系統', '站會', '設計稿', '付款流程', '測試涵蓋率', '團隊', '專案回顧'],
    title: ['訂房系統', '專案回顧'], key: ['需求在開發到一半的時候改了三次', '需求變更一定要留下書面紀錄'], tasks: [], maybe: ['凍結需求', '設計稿', '書面紀錄'], mood: ['有成就感', '疲累', '累', '成就感']
  },
  {
    id: 'plants', set: 'test', folder: 'life', lang: 'zh-Hant',
    text: `陽台植物照顧

薄荷：每天澆水，喜歡半日照，長太高就剪掉頂端，會更茂密。
多肉：兩週澆一次，土全乾了再澆，葉子變軟是缺水，變透明是澆太多。
龜背芋：避開直射陽光，每個月擦一次葉子，冬天少澆水。
九層塔最近長了蚜蟲，用稀釋的肥皂水噴三天就好了。
施肥大約一個月一次，春天和秋天最適合換盆。`,
    tags: ['植物', '園藝', '陽台', '居家', '陽台植物'], keywords: ['植物', '澆水', '薄荷', '多肉', '龜背芋', '九層塔', '施肥', '陽台'],
    title: ['植物'], key: ['每天澆水', '春天和秋天最適合換盆'], tasks: [], maybe: ['澆水', '施肥', '換盆', '葉子'], mood: []
  },
  {
    id: 'quotes', set: 'dev', folder: 'reading', lang: 'zh-Hant', brief: true,
    text: `最近抄下來的句子

「所謂的成長，就是把哭聲調成靜音的過程。」
「慢慢來，比較快。」
「你不必把這杯喝完，也可以起身離開。」
「與其等暴風雨過去，不如學會在雨中跳舞。」`,
    tags: ['語錄', '金句', '句子', '摘抄', '收藏'], keywords: ['句子', '成長', '暴風雨', '跳舞', '靜音'],
    title: ['句子'], key: [], tasks: [], mood: []
  },
  {
    id: 'japanese-diary', set: 'test', folder: 'diary', lang: 'ja',
    text: `今日は友達と新宿でラーメンを食べた。一時間も並んだけど、スープがとても濃くておいしかった。
午後は本屋に行って、料理の本を二冊買った。来週の日曜日、母の誕生日にケーキを焼くつもりだ。
帰りの電車で寝てしまって、駅を一つ乗り過ごした。ちょっと恥ずかしかったけど、楽しい一日だった。`,
    tags: ['日記', 'ラーメン', '日文', '新宿', '友達'], keywords: ['ラーメン', '新宿', '本屋', '料理', '誕生日', 'ケーキ', '友達', '電車'],
    title: ['ラーメン', '新宿'], key: ['新宿でラーメンを食べた', '母の誕生日にケーキを焼く'], tasks: [], maybe: ['ケーキ'], mood: ['開心', '快樂', '害羞', '不好意思']
  },
  {
    id: 'moving-checklist', set: 'dev', folder: 'life', lang: 'zh-Hant', brief: true,
    text: `搬家清單
- [x] 找搬家公司
- [ ] 通知房東退租
- [ ] 改郵局與銀行的地址
- [ ] 網路移機，要提前一週預約
- [ ] 打包廚房
- [x] 丟掉舊沙發
- [ ] 1/3 交鑰匙`,
    tags: ['搬家', '清單', '居家', '待辦'], keywords: ['搬家', '房東', '地址', '網路', '鑰匙', '廚房', '沙發', '搬家公司'],
    title: ['搬家'], key: [],
    tasks: [{ has: '通知房東退租' }, { has: '地址' }, { has: '網路移機' }, { has: '打包廚房' }, { has: '交鑰匙', due: '2027-01-03' }], mood: []
  },
  {
    id: 'stoic', set: 'test', folder: 'reading', lang: 'zh-Hant',
    text: `斯多葛主義讀後想法

斯多葛主義的核心是把事情分成兩類：我們能控制的，和不能控制的。能控制的只有自己的判斷與行動，別人的評價、天氣、結果都不在其中。
愛比克泰德說，困擾人的不是事情本身，而是人對事情的看法。
這並不是叫人壓抑情緒。馬可．奧理略在《沉思錄》裡常常寫到憤怒與疲倦，他只是提醒自己，情緒來了可以看著它，不必跟著它走。
我覺得最實用的練習是「負面想像」，先想像最壞的情況，再問自己真的撐不過去嗎。通常答案都是可以。
對我來說，這套想法最大的幫助是少花一點力氣在改變別人。`,
    tags: ['哲學', '閱讀', '斯多葛主義', '思考', '讀後感'], keywords: ['斯多葛主義', '控制', '情緒', '負面想像', '愛比克泰德', '沉思錄', '判斷'],
    title: ['斯多葛主義'], key: ['斯多葛主義的核心是把事情分成兩類', '困擾人的不是事情本身'], tasks: [], mood: []
  },
  {
    id: 'chem-acid', set: 'dev', folder: 'study', lang: 'zh-Hant',
    text: `化學：酸與鹼

酸在水中會解離出氫離子，鹼在水中會解離出氫氧根離子。
pH 值小於 7 是酸性，等於 7 是中性，大於 7 是鹼性。
強酸有鹽酸、硫酸、硝酸；弱酸有醋酸、碳酸。
酸鹼中和會產生鹽和水，並且放出熱量。
石蕊試紙遇酸變紅，遇鹼變藍。酚酞在鹼性溶液中呈現粉紅色，在酸性溶液中無色。
稀釋濃硫酸時，一定要把酸慢慢倒進水裡，不能把水倒進酸，否則會劇烈放熱噴濺。`,
    tags: ['化學', '酸鹼', '實驗', '學習', '酸與鹼'], keywords: ['酸', '鹼', '氫離子', '硫酸', '石蕊試紙', '酚酞', '酸鹼中和', '化學', 'pH'],
    title: ['酸', '化學'], key: ['酸在水中會解離出氫離子', '酸鹼中和會產生鹽和水'], tasks: [], mood: []
  },
  {
    id: 'standup', set: 'test', folder: 'work', lang: 'zh-Hant', brief: true,
    text: `昨天：把搜尋頁的篩選做完，修了兩個錯誤
今天：串接通知的 API，下午跟設計對稿
卡住：測試機的憑證過期，在等 IT 更新`,
    tags: ['站會', '工作', '開發', '進度', '日報'], keywords: ['搜尋頁', '篩選', '通知', 'API', '憑證', '測試機', '設計'],
    title: ['搜尋', '通知', 'API', '進度', '站會', '憑證'], key: [], tasks: [], maybe: ['API', '對稿', '設計'], mood: []
  },
  {
    id: 'gratitude', set: 'dev', folder: 'diary', lang: 'zh-Hant',
    text: `今天三件好事

一、早上捷運上有個小朋友對我揮手，整個車廂的人都笑了。
二、拖了兩個月的論文初稿終於寄給指導教授，寄出去的瞬間好輕鬆。
三、晚上跟高中同學視訊，聊到肚子痛，原來大家都有在煩惱一樣的事，突然覺得沒那麼孤單。
希望這個月都能記得這種感覺。`,
    tags: ['日記', '感恩', '心情', '感謝', '生活'], keywords: ['好事', '小朋友', '論文初稿', '指導教授', '高中同學', '捷運', '視訊'],
    title: ['好事'], key: ['論文初稿終於寄給指導教授', '突然覺得沒那麼孤單'], tasks: [], mood: ['開心', '輕鬆', '溫暖', '感恩', '放鬆']
  },
  {
    id: 'sleep-article', set: 'test', folder: 'health', lang: 'en',
    text: `Why sleep matters for memory

During deep sleep, the hippocampus replays the events of the day and transfers them to the cortex for long-term storage. Researchers found that students who slept eight hours after studying remembered about 40 percent more than those who stayed awake.
REM sleep is the stage when most dreaming happens, and it seems to help with emotional processing and creative problem solving.
Caffeine has a half-life of roughly five hours, so a cup of coffee at 4 p.m. can still affect you at bedtime.
Blue light from screens delays the release of melatonin, the hormone that signals it is time to sleep.
The simplest advice is also the most effective: go to bed and wake up at the same time every day, even on weekends.`,
    tags: ['sleep', 'memory', '睡眠', '健康'], keywords: ['sleep', 'memory', 'hippocampus', 'REM sleep', 'caffeine', 'melatonin', 'blue light', 'deep sleep'],
    title: ['sleep', 'Sleep'], key: ['the hippocampus replays the events of the day', 'go to bed and wake up at the same time every day'],
    tasks: [], facts: [{ term: 'REM sleep', has: 'dreaming' }], mood: []
  }
];

// 使用者筆記庫裡「已經有的標籤」：建議標籤時要優先沿用這些。
export const VAULT_TAGS = ['工作', '會議', '專案', '學習', '閱讀', '旅行', '食譜', '健康', '運動', '理財', '電影', '日記', '靈感', '寫作', '程式', '日文', '居家', '家人', '購物', '植物', '歷史', '面試'];

// 搜尋評測：q 查詢、ids 應該找到的文件（任一個排越前面越好；all 代表全部都該出現在前五名）
export const QUERIES = [
  { q: '首頁改版', ids: ['meeting-homepage'], set: 'dev' },
  { q: '開會 預算', ids: ['meeting-homepage'], set: 'dev', why: '開會＝會議' },
  { q: '購物清單', ids: ['list-groceries'], set: 'test', why: '採買＝購物' },
  { q: '貓砂', ids: ['list-groceries'], set: 'test' },
  { q: '牛肉麵怎麼煮', ids: ['recipe-noodles'], set: 'dev' },
  { q: '料理 番茄', ids: ['recipe-noodles'], set: 'dev' },
  { q: '日語文法', ids: ['japanese-grammar'], set: 'test', why: '日語＝日文' },
  { q: '日本旅遊', ids: ['trip-kyoto'], set: 'test', why: '沒有寫「日本」與「旅遊」，靠近義詞' },
  { q: '京都 飯店', ids: ['trip-kyoto'], set: 'test' },
  { q: '健身 深蹲', ids: ['workout-log'], set: 'dev' },
  { q: '重訓紀錄', ids: ['workout-log'], set: 'dev' },
  { q: '能量工廠', ids: ['bio-mitochondria'], set: 'dev' },
  { q: '粒线体', ids: ['bio-mitochondria'], set: 'dev', why: '用簡體找繁體' },
  { q: '蒸汽機 專利', ids: ['history-industrial'], set: 'test' },
  { q: '瓦特', ids: ['history-industrial'], set: 'test' },
  { q: 'javascript closure', ids: ['code-closure'], set: 'dev' },
  { q: 'javascrpt', ids: ['code-closure'], set: 'dev', why: '英文少一個字母' },
  { q: 'budgt', ids: ['english-email'], set: 'test', why: '英文少一個字母' },
  { q: 'launch date', ids: ['english-email'], set: 'dev' },
  { q: '周报 接口', ids: ['hans-weekly'], set: 'test' },
  { q: '週報', ids: ['hans-weekly'], set: 'test', why: '用繁體找簡體' },
  { q: '會員積分資料庫', ids: ['hans-weekly'], set: 'dev', why: '資料庫＝數據庫，繁體找簡體' },
  { q: '冰箱 過期', ids: ['idea-fridge'], set: 'test' },
  { q: '履歷', ids: ['braindump', 'interview-prep'], set: 'dev', all: true },
  { q: '電費', ids: ['braindump'], set: 'dev' },
  { q: '水管漏水', ids: ['phone-plumber'], set: 'test' },
  { q: '水電師傅電話', ids: ['phone-plumber'], set: 'test' },
  { q: '看醫生', ids: ['clinic'], set: 'dev', why: '看診＝看醫生' },
  { q: '過敏 藥', ids: ['clinic'], set: 'dev' },
  { q: '上個月花多少錢', ids: ['finance-november'], set: 'test' },
  { q: '記帳', ids: ['finance-november'], set: 'test', why: '花費＝記帳' },
  { q: '影評', ids: ['film-review'], set: 'dev', why: '電影＝影評' },
  { q: '是枝裕和', ids: ['film-review'], set: 'dev' },
  { q: '寫給媽媽的信', ids: ['letter-mom'], set: 'test' },
  { q: '蘿蔔糕', ids: ['letter-mom'], set: 'test' },
  { q: '電動公車', ids: ['news-bus'], set: 'dev' },
  { q: '巴士 充電', ids: ['news-bus'], set: 'dev', why: '巴士＝公車' },
  { q: '咖啡 水溫', ids: ['howto-pourover'], set: 'test' },
  { q: 'coffee', ids: ['howto-pourover', 'sleep-article'], set: 'test', all: true, why: '咖啡＝coffee' },
  { q: '房租 漲價', ids: ['rent-issue'], set: 'dev' },
  { q: '租屋合約', ids: ['rent-issue'], set: 'dev' },
  { q: '生日派對', ids: ['party-plan'], set: 'test' },
  { q: '慶生', ids: ['party-plan'], set: 'test', why: '慶生＝派對／生日' },
  { q: '通膨', ids: ['econ-inflation'], set: 'dev' },
  { q: 'inflation', ids: ['econ-inflation'], set: 'dev', why: '通貨膨脹＝inflation' },
  { q: '台灣最高的山', ids: ['geo-taiwan'], set: 'test' },
  { q: '夢見圖書館', ids: ['dream'], set: 'dev' },
  { q: '燈塔 父親', ids: ['novel-outline'], set: 'test' },
  { q: '爸爸失蹤', ids: ['novel-outline'], set: 'test', why: '爸爸＝父親' },
  { q: '求職 自我介紹', ids: ['interview-prep'], set: 'dev' },
  { q: '期末報告', ids: ['homework'], set: 'test' },
  { q: '功課 國文', ids: ['homework'], set: 'test', why: '功課＝作業' },
  { q: '專案檢討', ids: ['retro-sprint'], set: 'dev', why: '檢討＝回顧' },
  { q: '盆栽 澆水', ids: ['plants'], set: 'test', why: '盆栽＝植物' },
  { q: '暴風雨 跳舞', ids: ['quotes'], set: 'dev' },
  { q: 'ラーメン', ids: ['japanese-diary'], set: 'test' },
  { q: '搬家 退租', ids: ['moving-checklist'], set: 'dev' },
  { q: '斯多葛', ids: ['stoic'], set: 'test' },
  { q: '酸鹼中和', ids: ['chem-acid'], set: 'dev' },
  { q: '睡眠 記憶', ids: ['sleep-article'], set: 'test', why: '中文找英文筆記' },
  { q: '"負面想像"', ids: ['stoic'], set: 'test' },
  { q: '論文 教授', ids: ['gratitude'], set: 'dev' }
];

const direct = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (direct) {
  test('語料本身：40 篇、兩組各半、編號不重複、標註都對得到原文', () => {
    assert.equal(CORPUS.length, 40);
    assert.equal(CORPUS.filter((d) => d.set === 'dev').length, 20);
    assert.equal(new Set(CORPUS.map((d) => d.id)).size, 40);
    for (const d of CORPUS) {
      for (const k of d.key) assert.ok(d.text.includes(k), `${d.id} 的重點句不在原文：${k}`);
      for (const t of d.tasks) assert.ok(d.text.includes(t.has) || t.has === '小芸騙過來', `${d.id} 的待辦不在原文：${t.has}`);
    }
    for (const q of QUERIES) for (const id of q.ids) assert.ok(CORPUS.some((d) => d.id === id), id);
  });
}
