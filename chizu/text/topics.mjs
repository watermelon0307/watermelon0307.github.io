// 主題線索：一篇筆記裡出現好幾個同主題的詞，就算沒寫出「旅行」兩個字，也猜得到是旅行。
// 建議標籤、分類、搜尋上位詞（搜「水果」找到寫「香蕉」的筆記）共用同一份。
import { fold } from './hans.mjs';

// 每行：標籤｜分類｜線索。最前面有 * 的只拿來搜尋（範圍太大，當標籤沒意義）。
const SRC = `
會議｜work｜出席 列席 與會 主席 議程 決議 會議室 開會 討論 會議記錄 會議紀錄 臨時動議 散會 主持 發言 結論 agenda minutes attendees action_items recap
專案｜work｜里程碑 時程 需求 上線 規格 交付 進度 排程 風險 驗收 迭代 站會 後端 前端 設計稿 測試 部署 milestone launch deliverable sprint roadmap
工作｜work｜主管 同事 客戶 老闆 部門 公司 報告 加班 上班 下班 專案 業務 績效 職場 財務 簡報 提案 合約 週報 需求 會議
面試｜work｜履歷 自我介紹 職缺 應徵 求職 面試官 薪資 作品集 離職原因 優缺點 工作經驗 interview resume
行銷｜work｜廣告 社群 曝光 轉換率 受眾 品牌 活動 粉絲 貼文 文案 流量 點擊率 投放 seo campaign
設計｜create｜配色 字體 版型 線稿 排版 視覺 介面 使用者體驗 留白 圖示 原型 figma 插畫 導覽列 首頁 改版 ui ux
程式｜study｜函式 變數 迴圈 陣列 物件 閉包 遞迴 演算法 資料庫 伺服器 前端 後端 編譯 除錯 套件 框架 api git javascript python java css html sql react node.js function class bug 接口 重構 元件 渲染 副作用 hook useeffect usestate vue angular typescript
學習｜study｜筆記 複習 考試 章節 重點 概念 定義 公式 課程 講義 文法 單字 學說 作業 期中 期末 課本 老師 練習題
考試｜study｜段考 期中考 期末考 小考 模擬考 考卷 範圍 成績 分數 默寫 選擇題 申論題 題庫 複習 及格 報名
作業｜study｜繳交 遲交 缺交 字數 格式 引用 封面 書面報告 期末報告 分組 上台報告 老師信箱 座號 截止
生物｜study｜細胞 粒線體 葉綠體 染色體 基因 蛋白質 酵素 演化 物種 遺傳 光合作用 呼吸作用 胞器 細菌 病毒 dna rna atp
化學｜study｜分子 原子 離子 溶液 酸性 鹼性 中和 氧化 還原 化合物 元素 週期表 催化劑 反應式 濃度 硫酸 鹽酸 ph 解離
物理｜study｜力學 速度 加速度 重力 引力 慣性 合力 外力 作用力 摩擦力 動能 位能 電流 電壓 磁場 波長 量子 牛頓 能量守恆 向量 質量
數學｜study｜函數 微分 積分 極限 向量 矩陣 方程式 三角形 機率 證明 定理 質數 幾何 代數 導數 斜率 公式
歷史｜study｜戰爭 革命 王朝 朝代 皇帝 帝國 殖民 條約 世紀 年代 起義 改革 古代 文明 考古 專利 工廠 民國 西元
地理｜study｜板塊 季風 河流 山脈 氣候 緯度 經度 盆地 平原 人口 首都 地形 洋流 斷層 地震 高峰 湖泊 縣市
經濟｜study｜通貨膨脹 通膨 物價 利率 需求 供給 市場 失業率 央行 升息 貨幣 消費者 成本 景氣 貿易 gdp cpi
哲學｜study｜主義 存在 理性 倫理 道德 意志 自由 真理 蘇格拉底 柏拉圖 亞里斯多德 尼采 康德 沉思錄 斯多葛 思想 控制 判斷
心理學｜study｜認知 潛意識 行為 情緒 依附 制約 人格 動機 偏誤 創傷 佛洛伊德 實驗 受試者 記憶
英文｜study｜單字 文法 片語 時態 發音 聽力 口說 閱讀測驗 多益 托福 雅思 介系詞 過去式 toeic toefl ielts
日文｜study｜五十音 假名 平假名 片假名 漢字 助詞 敬語 日檢 動詞變化 文法 單字 n1 n2 n3 n4 n5 jlpt ながら です ます
韓文｜study｜韓檢 topik 四十音 敬語 助詞 韓語
閱讀｜study｜作者 書中 書裡 章節 讀後 讀書筆記 讀書心得 書名 這本書 小說 出版社 譯者 金句 書摘 一書
podcast｜study｜播客 節目 來賓 主持人 單集 聽眾 訪談節目 收聽 訂閱 spotify
拖延｜work｜拖延症 分心 專注 意志力 責備 第一步 逃避 懶惰 獎勵 待辦
寫作｜create｜大綱 主角 配角 情節 結局 伏筆 章節 小說 故事 劇情 第一幕 第二幕 世界觀 人物設定 草稿 文章 投稿 主題 開頭
靈感｜create｜點子 創意 想到 如果有 發想 腦力激盪 可以做成 商業模式 構想 產品 痛點 idea 創業 收入來源
夢｜life｜夢到 夢見 做夢 醒來 昨晚的夢 夢裡 夢境 噩夢
日記｜life｜今天 早上 晚上 回家 心情 覺得 睡前 一整天 出門 難過 開心 天氣 今日 好事
演講｜work｜投影片 觀眾 台下 麥克風 開場 講稿 講者 致詞 上台 簡報 演說 口條 說故事
照護｜life｜看護 長照 陪診 拿藥 輪椅 失智 長輩 回診 居服員 日照中心 1966 照顧
房貸｜life｜利率 寬限期 頭期款 貸款 坪數 建商 交屋 實價登錄 房仲 違約金 開辦費 買房
公告｜work｜停電 停水 同仁 住戶 管委會 總務 施工 檢修 暫停服務 造成不便
車子｜life｜輪胎 煞車 機油 保養廠 修車廠 車廠 強制險 胎紋 加油 停車 行照 駕照 引擎 里程 洗車 驗車 牌照稅 燃料稅 罰單 原廠 修車 空氣濾網 停車場 代步車
產品｜work｜使用者 用戶 訪談 按鈕 功能 版本 回饋 空白畫面 介面 需求 上線 轉換率 留存 體驗 痛點 改版 易用性
感恩｜life｜感謝 感恩 三件好事 幸運 謝謝 溫暖 珍惜 好事
電影｜fun｜導演 演員 劇情 片長 配樂 影評 觀影 電影院 票房 鏡頭 字幕 角色 主演 上映 台詞 原聲帶 這部電影 netflix
音樂｜fun｜歌手 專輯 歌詞 旋律 節奏 樂團 練團 練團室 鼓手 主唱 和聲 副歌 歌單 樂譜 貝斯 演唱會 吉他 鋼琴 作曲 編曲 和弦 播放清單 spotify
遊戲｜fun｜關卡 玩家 裝備 角色 副本 存檔 攻略 破關 桌遊 回合 規則 卡牌 對手 steam switch ps5 隊友 技能
活動｜fun｜派對 人數 場地 佈置 分工 報名 節目 主持人 邀請 流程 蛋糕 氣球 驚喜 慶生 聚會 預算
生日｜fun｜蛋糕 蠟燭 禮物 驚喜 慶生 壽星 派對 歲生日 許願
旅行｜fun｜機票 飯店 行程 景點 護照 簽證 行李 自由行 機場 起飛 航班 住宿 接送 民宿 伴手禮 旅館 日幣 換錢 esim 車票 訂房 五天四夜 三天兩夜 登機 神社 博物館 美術館
食譜｜life｜材料 作法 步驟 大匙 小匙 切塊 切片 爆香 小火 大火 燉 炒 烤箱 醬油 食材 份量 人份 醃 克 毫升 調味 鹽 糖 ingredients tbsp tsp oven
咖啡｜life｜手沖 悶蒸 濾杯 咖啡豆 磨豆 水溫 拿鐵 淺焙 深焙 義式 萃取 espresso latte
購物｜life｜採買 牛奶 雞蛋 衛生紙 吐司 洗碗精 全聯 超市 清單 盒 瓶 購物車 特價 香蕉 下單 補貨
健身｜life｜健身房 教練 私教 深蹲 硬舉 臥推 重訓 組數 公斤 有氧 伸展 肌肉 跑步機 啞鈴 槓鈴 心率 體脂 練腿 練背 腿推 kg reps sets squat bench deadlift
運動｜life｜跑步 游泳 籃球 羽球 瑜伽 健身 配速 公里 比賽 深蹲 重訓 登山 教練 暖身 伸展 馬拉松 心率
健康｜life｜看診 醫生 醫師 症狀 吃藥 回診 喉嚨痛 咳嗽 發燒 過敏 血壓 睡眠 體重 健檢 飯後 處方 感冒 頭痛 門診 失眠 診所 掛號
睡眠｜life｜失眠 熬夜 入睡 早睡 起床 深層睡眠 褪黑激素 午睡 作息 做夢 咖啡因 睡前 melatonin rem bedtime insomnia
理財｜life｜預算 花費 儲蓄 投資 支出 收入 信用卡 房租 存錢 帳單 基金 股票 記帳 利息 發薪日 訂閱 分期 元 開銷
裝潢｜life｜裝修 設計師 磁磚 隔間 隔間牆 工班 工期 天花板 油漆 木工 系統櫃 監工 驗收 地板 窗戶 廚具 承重牆 估價 開放式 室內設計 設計費
志工｜life｜志願服務 義工 收容所 服務時數 公益 募款 愛心 弱勢 偏鄉 淨灘 認養 領養 物資 捐贈
學校｜life｜導師 回條 班級 校門口 聯絡簿 家長會 書包 制服 運動會 園遊會 校外教學 年級 返校 午餐費 班親會 學費 暑期 寒假作業 家長
居家｜life｜打掃 漏水 水槽 冷氣 濾網 洗衣機 師傅 維修 水電 廚房 浴室 陽台 收納 家具 裝潢 換燈泡 馬桶 抽風機 熱水器
租屋｜life｜房東 房租 租金 押金 合約 續約 退租 管理費 室友 看房 租客 漲租 解約 套房
搬家｜life｜搬家公司 打包 紙箱 退租 新家 鑰匙 地址 移機 點交 丟掉 舊沙發 押金
植物｜life｜澆水 盆栽 換盆 施肥 日照 多肉 葉子 發芽 園藝 介質 蚜蟲 陽台 土壤 修剪 薄荷
寵物｜life｜貓砂 飼料 獸醫 動物醫院 遛狗 貓咪 狗狗 疫苗 結紮 罐頭 罐罐 項圈 牽繩 耳蟎 驅蟲 跳蚤 毛小孩 貓 狗 主子
家人｜life｜爸爸 媽媽 爸 媽 奶奶 爺爺 外公 外婆 阿嬤 阿公 哥哥 姊姊 弟弟 妹妹 過年 回家 老家 孩子 全家
朋友｜life｜聚餐 聊天 好友 閨蜜 同學會 約 老朋友 群組 朋友
感情｜life｜男友 女友 分手 告白 約會 交往 曖昧 結婚 紀念日 另一半 吵架 冷戰 和好 已讀 重話 老公 老婆
心情｜life｜難過 開心 焦慮 壓力 生氣 委屈 孤單 煩惱 哭 失落 沮喪 平靜 緊張 感動 想念 捨不得
新聞｜other｜記者 報導 市府 表示 宣布 政府 民眾 專家 學者 指出 呼籲 據了解 發言人
交通｜other｜公車 捷運 高鐵 塞車 停車 路線 班次 司機 車票 轉乘 通勤 火車 充電站 電動車
環保｜other｜回收 碳排放 減塑 垃圾 節能 再生能源 污染 永續 電池 電動車 氣候變遷 綠能
法律｜other｜合約 條款 訴訟 律師 法院 著作權 違約 賠償 權利 義務 契約
親子｜life｜寶寶 奶粉 尿布 幼兒園 托兒所 副食品 小孩 接送 聯絡簿 家長 孕婦 產檢
占卜｜fun｜塔羅 星座 運勢 命盤 牌陣 上升 水逆 抽籤 八字 紫微
語錄｜create｜「」 句子 金句 名言 抄下來 摘抄 佳句
時間管理｜work｜番茄鐘 優先順序 效率 專注 拖延 行事曆 待辦 分心 時間區塊 清單 計時
*種菜｜other｜番茄 陽台 盆子 澆水 日照 磷鉀肥 肥料 發芽 種子 菜苗 葉菜 施肥 收成 土壤 結果
*看醫生｜other｜診所 醫院 掛號 門診 看診 醫師 醫生 獸醫 處方 回診 複診 藥
*貓｜other｜貓砂 貓砂盆 貓抓板 獸醫 飼料 罐罐 結紮 疫苗 耳蟎 驅蟲 呼嚕 剪指甲 喵
*狗｜other｜遛狗 獸醫 飼料 牽繩 項圈 結紮 疫苗 驅蟲 散步 汪
*前端｜other｜react vue angular css html javascript typescript 元件 渲染 瀏覽器 useeffect hook
*後端｜other｜資料庫 api 伺服器 sql node.js python java 快取 部署
*嬰兒｜other｜奶瓶 尿布 紗布巾 奶粉 奶嘴 安全座椅 嬰兒車 包巾 寶寶 副食品 待產
*證件｜other｜身分證 護照 健保卡 駕照 學生證 居留證 戶口名簿
*文具｜other｜筆記本 原子筆 鉛筆 橡皮擦 螢光筆 便利貼 膠水 手帳
*衣服｜other｜外套 襯衫 褲子 裙子 襪子 鞋子 帽子 毛衣 大衣 換季
*球類｜other｜籃球 足球 棒球 排球 羽球 網球 桌球
*海鮮｜other｜蝦 螃蟹 蛤蜊 花枝 干貝 鮭魚 鮪魚
*肉類｜other｜牛肉 豬肉 雞肉 羊肉 培根 香腸 雞胸肉
*動物｜other｜貓 狗 兔子 倉鼠 鳥 烏龜 鸚鵡
*東南亞｜other｜泰國 越南 新加坡 馬來西亞 印尼 菲律賓 曼谷 峇里島
*美國｜other｜紐約 洛杉磯 舊金山 西雅圖 波士頓 美金
*日本｜other｜東京 大阪 京都 奈良 神戶 北海道 沖繩 福岡 名古屋 札幌 鎌倉 日幣 日圓 新宿 關西 關東 日文 神社
*韓國｜other｜首爾 釜山 濟州島 濟州 韓元 韓幣 明洞 弘大 韓文 東大門
*台灣｜other｜台北 台中 台南 高雄 花蓮 台東 宜蘭 新竹 桃園 嘉義 墾丁 日月潭 阿里山 玉山
*歐洲｜other｜法國 德國 英國 義大利 西班牙 荷蘭 瑞士 巴黎 倫敦 柏林 羅馬 維也納 布拉格
*水果｜other｜蘋果 香蕉 橘子 檸檬 葡萄 草莓 藍莓 西瓜 芒果 鳳梨 木瓜 芭樂 奇異果 水蜜桃 梨子 酪梨
*蔬菜｜other｜高麗菜 菠菜 花椰菜 白菜 紅蘿蔔 馬鈴薯 地瓜 番茄 小黃瓜 茄子 洋蔥 葉菜
*飲料｜other｜咖啡 茶 奶茶 果汁 可樂 啤酒 紅酒 氣泡水 拿鐵
*甜點｜other｜蛋糕 餅乾 布丁 冰淇淋 巧克力 鬆餅 甜甜圈 豆花 塔
*家電｜other｜冰箱 冷氣 洗衣機 微波爐 烤箱 電鍋 吸塵器 除濕機 電視 熱水器 抽風機
*交通工具｜other｜公車 捷運 高鐵 火車 計程車 飛機 機車 腳踏車 汽車 電車
*語言｜other｜英文 日文 韓文 法文 德文 西班牙文 中文
*樂器｜other｜吉他 鋼琴 小提琴 鼓 貝斯 烏克麗麗 長笛
*節日｜other｜春節 元宵節 清明節 端午節 中秋節 聖誕節 情人節 母親節 父親節 跨年
*情緒｜life｜開心 難過 生氣 焦慮 緊張 害怕 孤單 失落 平靜 感動 委屈 壓力 憤怒 疲倦
*症狀｜life｜咳嗽 發燒 頭痛 喉嚨痛 流鼻水 腹瀉 嘔吐 頭暈 疼痛 過敏
*家事｜life｜打掃 洗衣 洗碗 拖地 倒垃圾 收納 晾衣服 吸塵
*財務｜life｜預算 花費 房租 儲蓄 投資 收入 支出 信用卡 發票 帳單
`;

export const TOPICS = SRC.trim().split('\n').map((line) => {
  const [name, category, cues] = line.split('｜');
  const searchOnly = name.startsWith('*');
  const tag = searchOnly ? name.slice(1) : name;
  return { tag, key: fold(tag), category, searchOnly, cues: new Set(cues.split(/\s+/).map((c) => fold(c).replace(/_/g, ' '))) };
});
// 線索存的是折疊過的字；要顯示給人看時換回繁體
const CUE_TEXT = new Map(SRC.trim().split('\n').flatMap((line) => line.split('｜')[2].split(/\s+/).map((c) => [fold(c).replace(/_/g, ' '), c.replace(/_/g, ' ')])));
export const cueText = (cue) => CUE_TEXT.get(cue) || cue;
const BY_KEY = new Map(TOPICS.map((t) => [t.key, t]));
export const topicOf = (word) => BY_KEY.get(fold(word)) || null;

// 好幾個主題共用的線索（筆記、主管、合約）比較沒有鑑別力，份量打折
const SHARED = new Map();
for (const t of TOPICS) if (!t.searchOnly) for (const c of t.cues) SHARED.set(c, (SHARED.get(c) || 0) + 1);
const worth = (cue) => 1 / Math.sqrt(SHARED.get(cue) || 1);

// 線索詞越集中分數越高。countOf(線索) 回傳它在文中出現幾次；inTitle(線索) 說它有沒有出現在標題，標題裡的算得比較重。
// → [{ tag, key, category, score 0–1, cues:[命中的線索，最有代表性的在前] }]
export function matchTopics(countOf, { searchOnly = false, inTitle = () => false } = {}) {
  const out = [];
  for (const t of TOPICS) {
    if (t.searchOnly && !searchOnly) continue;
    const hit = [];
    let weight = 0;
    for (const c of t.cues.has(t.key) ? t.cues : [t.key, ...t.cues]) {
      const n = countOf(c);
      if (!n) continue;
      const w = (worth(c) + (c === t.key ? 0.4 : 0)) * (1 + Math.min(n - 1, 3) * 0.25) + (inTitle(c) ? 0.9 : 0);
      hit.push([w, c]);
      weight += w;
    }
    if (hit.length) out.push({ tag: t.tag, key: t.key, category: t.category, score: weight / (weight + 2.5), cues: hit.sort((x, y) => y[0] - x[0]).map((x) => x[1]) });
  }
  return out.sort((x, y) => y.score - x.score);
}
