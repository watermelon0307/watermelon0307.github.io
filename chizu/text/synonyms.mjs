// 近義詞：搜尋「開會」要找得到「會議」、搜「coffee」要找得到「咖啡」；建議標籤時也靠它認出「日語」和既有的「日文」是同一件事。
// 一行可以放好幾組，用「|」分開；組內用空白分開，英文片語的空白寫成底線。只收意思真的相同或日常會混用的詞。
import { fold } from './hans.mjs';

const GROUPS = `
會議 開會 例會 會談 meeting|會議記錄 會議紀錄 會議筆記 minutes|週會 周會 weekly_meeting|站會 晨會 standup|討論 商量 研議 discuss discussion|專案 project 專案項目
計畫 計劃 規劃 企劃 plan planning|待辦 待辦事項 代辦 代辦事項 待辦清單 任務 todo to-do task tasks|截止日 截止日期 期限 死線 到期日 deadline due_date|進度 進展 progress|簡報 投影片 幻燈片 演示文稿 presentation slides ppt
報告 report 匯報|週報 周報 weekly_report|文件 檔案 文檔 document file|合約 合同 契約 contract agreement|客戶 顧客 客人 client customer|老闆 主管 上司 boss manager|同事 同仁 colleague coworker|部門 department team|團隊 team 小組
公司 企業 company|薪水 薪資 工資 月薪 待遇 salary wage|獎金 年終 年終獎金 bonus|加薪 調薪 raise|面試 面談 interview|履歷 履歷表 簡歷 resume cv|求職 找工作 應徵 應聘 job_search|離職 辭職 提離職 辭掉工作 resign resignation quit|轉職 換工作 跳槽 job_change|請假 休假 特休 年假 leave day_off
出差 business_trip|加班 overtime|預算 經費 budget|成本 費用 cost|發票 統一發票 invoice|收據 單據 receipt|訂單 order orders|付款 繳費 付錢 支付 繳款 結帳 payment pay|合作 協作 collaboration|提案 提案書 企劃書 proposal|需求 requirement requirements
上線 發布 發佈 上架 launch release|測試 test testing|錯誤 臭蟲 bug error 故障|設計 design|行銷 營銷 推廣 marketing|銷售 sales 販售|品牌 brand|目標 goal goals objective|績效 考績 performance kpi|流程 process workflow|風險 risk
回饋 反饋 feedback|檢討 回顧 復盤 覆盤 反省 retrospective retro|培訓 教育訓練 training|研討會 工作坊 講座 workshop seminar|權限 permission access|優先順序 優先級 priority|排程 時程 schedule timeline|庫存 存貨 inventory stock|供應商 廠商 supplier vendor
學習 用功 study learning learn|筆記 note notes|作業 功課 習題 homework assignment|考試 測驗 exam quiz 小考|期中考 midterm|期末考 final_exam|成績 分數 grade grades score|老師 教師 teacher|教授 professor|學生 student students|同學 classmate|課程 course 課
上課 class lecture 聽課|論文 paper thesis 學位論文|複習 溫習 review 重讀|單字 詞彙 生字 生詞 vocabulary vocab|文法 語法 grammar|發音 pronunciation|翻譯 translate translation|英文 英語 english|日文 日語 japanese|韓文 韓語 korean|中文 國語 華語 漢語 普通話 chinese mandarin
法文 法語 french|德文 德語 german|西班牙文 西班牙語 spanish|台語 閩南語 台灣話|粵語 廣東話 cantonese|國文 語文|數學 math mathematics|物理 物理學 physics|化學 chemistry|生物 生物學 biology|歷史 history|地理 geography|經濟 經濟學 economics economy
哲學 philosophy|心理學 心理 psychology|社會學 sociology|政治 politics|法律 law legal|統計 統計學 statistics|文學 literature|藝術 art|建築 architecture|醫學 medicine_science|天文 天文學 astronomy|教育 education|大學 university college|高中 high_school|留學 study_abroad|獎學金 scholarship
程式 程式碼 程式設計 寫程式 編程 代碼 code coding programming|演算法 算法 algorithm|資料結構 數據結構 data_structure|函式 函數 function|變數 變量 variable|迴圈 循環 loop|資料庫 數據庫 database db|伺服器 服務器 主機 server|前端 網頁前端 frontend front-end|後端 backend back-end
網站 網頁 website webpage|網路 網絡 internet network|軟體 軟件 software|硬體 硬件 hardware|螢幕 屏幕 顯示器 screen monitor|滑鼠 鼠標 mouse|鍵盤 keyboard|手機 行動電話 智慧型手機 智能手機 phone mobile smartphone|電腦 計算機 computer pc|筆電 筆記型電腦 筆記本電腦 laptop notebook
平板 平板電腦 tablet ipad|印表機 打印機 printer|列印 打印 print|影片 視頻 錄影 video|照片 相片 圖片 圖像 photo picture image|截圖 截屏 screenshot|音樂 歌曲 music song|耳機 headphones earphones|喇叭 音箱 speaker|資料 數據 data|資訊 信息 information|備份 backup
密碼 口令 password|帳號 賬號 帳戶 account|登入 登錄 login sign_in|登出 註銷 logout|下載 download|上傳 upload|更新 升級 update upgrade|設定 設置 配置 settings config|連結 鏈接 網址 link url|預設 默認 default|介面 界面 interface ui|使用者 用戶 user users|應用程式 應用 app application
人工智慧 人工智能 ai|機器學習 machine_learning ml|深度學習 deep_learning|電子郵件 郵件 email e-mail mail|簡訊 短信 sms|訊息 消息 message messages|聊天 對話 chat conversation|電話 通話 call|視訊 視頻通話 video_call|閉包 closure|物件 對象 object|陣列 數組 array|字串 字符串 string|介面卡 適配器 adapter
早餐 早飯 早點 breakfast|午餐 午飯 中飯 lunch|晚餐 晚飯 dinner|宵夜 夜宵 消夜|吃飯 用餐 meal|聚餐 飯局 吃大餐|餐廳 餐館 飯館 restaurant|食譜 菜譜 recipe recipes|料理 做菜 煮飯 做飯 烹飪 下廚 cooking cook|食物 food 食品|食材 材料 ingredients ingredient|飲料 drink drinks beverage
咖啡 coffee|茶 tea 茶葉|水果 fruit fruits|蔬菜 青菜 vegetable vegetables|番茄 蕃茄 西紅柿 tomato|馬鈴薯 土豆 洋芋 potato|地瓜 番薯 紅薯 sweet_potato|鳳梨 菠蘿 pineapple|起司 芝士 乳酪 奶酪 cheese|優格 酸奶 yogurt|牛奶 鮮奶 milk|雞蛋 蛋 egg eggs|便當 飯盒 盒飯 bento
泡麵 方便麵 速食麵 instant_noodles|冰淇淋 雪糕 冰激凌 ice_cream|麵包 bread|吐司 土司 toast|蛋糕 cake|甜點 甜食 點心 dessert|餅乾 曲奇 cookie|巧克力 chocolate|火鍋 hotpot hot_pot|拉麵 ramen ラーメン|壽司 sushi|牛肉 beef|豬肉 pork|雞肉 chicken|魚 fish|酒 alcohol wine|啤酒 beer
購物 買東西 採買 採購 逛街 血拼 shopping|購物清單 採買清單 shopping_list grocery_list|超市 超級市場 賣場 supermarket|便利商店 超商 便利店 convenience_store|網購 網路購物 線上購物 online_shopping|價格 價錢 售價 多少錢 price|折扣 打折 優惠 特價 促銷 discount sale|退貨 退換貨 退款 refund
錢 金錢 money|現金 cash|花費 開銷 支出 消費 花錢 花多少錢 花了多少錢 記帳 expense expenses spending|收入 進帳 income|理財 財務 finance financial|投資 invest investment|儲蓄 存錢 存款 savings saving|信用卡 刷卡 credit_card|銀行 bank|保險 insurance|稅金 報稅 稅務 tax|股票 股市 stock stocks|基金 fund etf
貸款 房貸 借款 loan mortgage|匯率 換匯 換錢 exchange_rate|日幣 日圓 日元 yen jpy|美金 美元 usd dollar|歐元 euro|台幣 新台幣 twd ntd|薪資單 薪水單 payslip|通貨膨脹 通膨 通脹 inflation|利率 interest_rate|經濟衰退 不景氣 recession|失業 失業率 unemployment|物價 cpi 消費者物價指數
房租 租金 rent|租屋 租房 租房子 rental 房租|房東 landlord|房客 租客 tenant|搬家 遷居 搬遷 moving|房子 房屋 住宅 house|公寓 apartment flat|家 住家 home|打掃 清潔 清掃 大掃除 整理房間 cleaning clean|洗衣 洗衣服 laundry|垃圾 trash garbage|冷氣 空調 air_conditioner|冰箱 fridge refrigerator
家具 傢俱 furniture|家電 電器 appliance|維修 修理 修繕 repair fix|水電 水電行 水電工 水電師傅 plumber|漏水 滲水 leak|熱水器 water_heater|廁所 洗手間 浴室 衛生間 bathroom toilet|廚房 kitchen|臥室 房間 bedroom room|客廳 living_room|陽台 balcony|鑰匙 key keys|續約 renew renewal|漲價 調漲 漲租 price_increase
健康 health healthy|運動 健身 鍛鍊 鍛煉 exercise workout gym fitness|重訓 重量訓練 舉重 weight_training strength_training|健身 重訓 gym|跑步 慢跑 running jogging|瑜伽 瑜珈 yoga|游泳 swimming swim|減肥 減重 瘦身 lose_weight|飲食 diet 吃什麼|體重 weight|睡眠 睡覺 sleep sleeping|失眠 睡不著 insomnia|午睡 小睡 nap
看醫生 看病 看診 就醫 就診 門診 doctor_visit|回診 複診 follow-up|醫院 hospital|診所 clinic|醫生 醫師 大夫 doctor|護理師 護士 nurse|生病 sick ill|感冒 傷風 cold|流感 流行性感冒 flu influenza|藥 藥物 藥品 吃藥 medicine medication|牙醫 牙科 看牙 dentist|健檢 體檢 健康檢查 checkup
疫苗 vaccine|過敏 allergy allergic|頭痛 偏頭痛 headache|咳嗽 咳 cough|發燒 fever|肚子痛 胃痛 腹痛 stomachache|疼痛 pain|受傷 injury|手術 開刀 surgery|懷孕 pregnancy pregnant|諮商 心理諮商 心理諮詢 counseling therapy|冥想 靜心 打坐 meditation meditate|正念 mindfulness
旅行 旅遊 出遊 遊玩 觀光 旅程 travel trip|行程 行程表 itinerary|日程 行事曆 日曆 calendar|飯店 旅館 酒店 住宿 民宿 hotel hostel accommodation|機票 飛機票 airfare flight_ticket|航班 班機 flight|飛機 airplane plane 起飛|機場 airport|護照 passport|簽證 visa|行李 行李箱 luggage baggage suitcase|門票 票券 ticket tickets
火車 台鐵 train|高鐵 hsr|捷運 地鐵 metro subway mrt|公車 巴士 公交車 公交 bus|計程車 出租車 的士 taxi|機車 摩托車 scooter motorcycle|腳踏車 自行車 單車 bike bicycle|開車 駕駛 drive driving|停車 停車場 parking|汽車 車子 轎車 car|電動車 electric_vehicle ev|充電 充電站 charging|塞車 堵車 traffic_jam|交通 transportation traffic
地圖 map|景點 名勝 sightseeing attraction|伴手禮 紀念品 souvenir|露營 camping|爬山 登山 健行 hiking|海邊 海灘 沙灘 beach|溫泉 泡湯 hot_spring onsen|自由行 backpacking|出國 abroad overseas|日本 japan|韓國 南韓 korea|台灣 taiwan|美國 usa america|英國 uk england britain|法國 france|德國 germany|泰國 thailand|中國 china
東京 tokyo|京都 kyoto|大阪 osaka|首爾 seoul|香港 hong_kong|台北 taipei|紐約 new_york|倫敦 london|巴黎 paris
爸爸 父親 老爸 爸 dad father|媽媽 母親 老媽 媽 mom mother|爸媽 父母 雙親 parents|爺爺 阿公 祖父 外公 grandpa grandfather|奶奶 阿嬤 祖母 外婆 姥姥 grandma grandmother|哥哥 弟弟 兄弟 brother|姊姊 姐姐 妹妹 姊妹 姐妹 sister|老公 丈夫 husband|老婆 妻子 太太 wife|男友 男朋友 boyfriend|女友 女朋友 girlfriend
小孩 孩子 兒童 小朋友 kid kids child children|寶寶 嬰兒 baby|朋友 好友 友人 friend friends|家人 家庭 family|親戚 relatives|鄰居 neighbor|長輩 老人家 elder|室友 roommate|會員 member membership|志工 義工 volunteer
開心 高興 快樂 愉快 喜悅 happy happiness|難過 傷心 悲傷 哀傷 sad sadness|生氣 憤怒 氣憤 火大 angry anger|焦慮 不安 anxiety anxious|緊張 nervous|害怕 恐懼 afraid fear scared|疲倦 疲憊 疲累 累 勞累 tired exhausted|壓力 stress|無聊 bored boring|孤單 寂寞 孤獨 lonely loneliness|感謝 感恩 感激 gratitude grateful thanks|後悔 懊悔 regret
心情 情緒 mood emotion emotions|日記 日誌 diary journal|夢 夢境 做夢 夢見 夢到 dream|想念 思念 懷念 掛念 miss|愛情 戀愛 感情 love relationship|分手 失戀 breakup|吵架 爭吵 爭執 argue fight|道歉 認錯 apologize sorry|自信 信心 confidence|動力 動機 motivation|拖延 拖延症 procrastination|孤僻 內向 introvert
生日 慶生 壽星 birthday|派對 聚會 趴踢 party gathering|慶祝 celebrate celebration|婚禮 結婚 喜宴 喜酒 wedding marriage|約會 date dating|節日 節慶 festival holiday|過年 春節 農曆新年 lunar_new_year|跨年 新年 new_year|聖誕節 耶誕節 聖誕 christmas xmas|中秋節 中秋|端午節 端午|情人節 valentine|假期 放假 連假 vacation|週末 周末 weekend
禮物 送禮 gift present|邀請 邀約 invite invitation|活動 event 活動企劃|喪禮 告別式 funeral|畢業 graduation graduate|紀念日 anniversary
電影 影評 觀影 觀後感 movie film|影集 電視劇 連續劇 劇集 series drama|紀錄片 documentary|小說 novel fiction|書 書籍 圖書 book books|閱讀 看書 讀書 reading|讀書心得 讀後感 書評 閱讀心得 讀書筆記 book_review|故事 story 情節|詩 詩歌 詩集 poem poetry|寫作 創作 writing 寫文章|文章 article|貼文 發文 post|新聞 報導 news|漫畫 manga comic|動畫 卡通 動漫 anime animation cartoon
遊戲 電玩 game games gaming|繪畫 畫畫 畫圖 drawing painting|插畫 插圖 illustration|攝影 拍照 照相 photography|展覽 看展 exhibition|演唱會 音樂會 concert|博物館 美術館 museum gallery|樂器 instrument|吉他 guitar|鋼琴 piano|舞蹈 跳舞 dance dancing|語錄 金句 名言 佳句 句子 quote quotes|靈感 點子 創意 idea ideas inspiration
習慣 habit habits|時間管理 time_management|番茄鐘 番茄工作法 pomodoro|效率 生產力 productivity efficiency|記憶 記憶力 memory|專注 專心 注意力 focus concentration|自律 self-discipline|價值觀 values|人生 life|未來 將來 future|回憶 往事 memories|斯多葛 斯多葛主義 斯多噶 stoicism stoic
天氣 氣象 weather|氣候 climate|下雨 雨天 降雨 rain rainy|颱風 typhoon|暴風雨 風暴 storm|地震 earthquake|溫度 氣溫 temperature|植物 盆栽 花草 plant plants|園藝 種植 種花 gardening|澆水 灌溉 watering|花 花朵 flower flowers|樹 樹木 種樹 植樹 tree trees|貓 貓咪 cat cats kitty|狗 狗狗 dog dogs puppy|寵物 毛小孩 pet pets|鳥 鳥類 bird
環保 環境保護 environmental_protection|環境 environment|氣候變遷 氣候變化 全球暖化 climate_change global_warming|污染 汙染 pollution|回收 資源回收 recycle recycling|碳排放 碳排 carbon_emissions|能源 energy|太陽能 solar
細胞 cell cells|粒線體 線粒體 mitochondria|光合作用 photosynthesis|基因 gene genes|蛋白質 protein|病毒 virus|細菌 bacteria|大腦 腦部 brain|免疫 免疫力 immunity|酸鹼 ph 酸鹼值|實驗 experiment|研究 research|理論 theory|公式 formula|證明 proof prove
買 購買 購入 buy purchase|賣 出售 販賣 sell|寄 寄送 郵寄 寄出 send|借 借用 borrow lend|還 歸還 退還 return|取消 cancel|確認 核對 confirm check|檢查 查核 inspect|完成 做完 finish done complete|刪除 移除 刪掉 delete remove|新增 添加 加入 add|修改 更改 變更 編輯 edit modify change|搜尋 搜索 查找 查詢 search
分享 share sharing|提醒 reminder remind|通知 公告 佈告 notification notice announcement|預約 預訂 訂位 booking reservation appointment|緊急 緊迫 urgent asap|重要 important|問題 疑問 question issue problem|答案 解答 answer|建議 suggestion advice|推薦 recommend recommendation|比較 對比 compare comparison|優點 好處 advantages pros|缺點 壞處 disadvantages cons
原因 理由 reason cause|方法 做法 作法 方式 method|步驟 steps step|範例 例子 案例 example examples|教學 教程 tutorial how-to 指南 guide|清單 列表 list checklist|整理 收納 organize|準備 prepare preparation|練習 practice|挑戰 challenge|經驗 experience|技巧 訣竅 祕訣 竅門 要領 tip tips|總結 結論 摘要 summary conclusion|心得 感想 reflection
早上 上午 早晨 morning|下午 afternoon|晚上 夜晚 night evening|今天 今日 today|明天 明日 tomorrow|昨天 昨日 yesterday|每天 天天 每日 daily|每週 每周 weekly|每月 monthly|每年 yearly annual
學校 校園 school campus|圖書館 library|辦公室 office|公園 park|郵局 post_office|包裹 快遞 package parcel delivery|外送 外賣 food_delivery|地址 住址 address|聯絡 聯繫 contact|自我介紹 self-introduction introduction|客服 customer_service|投訴 客訴 complaint
演講 演說 上台 上台報告 口頭報告 致詞 speech public_speaking|樂團 練團 樂隊 團練 band|買房 買房子 購屋 置產 房貸 房屋貸款 mortgage|城市 都市 市區 city cities urban|獸醫 動物醫院 寵物醫院 vet veterinarian|飼料 貓糧 狗糧 pet_food|血壓 高血壓 量血壓 blood_pressure hypertension|血糖 糖尿病 diabetes blood_sugar|膽固醇 血脂 cholesterol
長照 長期照顧 長期照護|照顧 照護 看護 caregiving caregiver|待產 待產包 生產 分娩 childbirth|產檢 prenatal|尿布 紙尿褲 尿片 diaper diapers|奶粉 配方奶 formula_milk|桌遊 桌上遊戲 board_game board_games|停電 斷電 跳電 power_outage blackout|停水 斷水|漏電 觸電
慣性 inertia|重力 萬有引力 地心引力 gravity|速度 速率 speed velocity|工業革命 industrial_revolution|二戰 第二次世界大戰 ww2 world_war_ii|口罩 mask|新冠 covid covid-19 確診 疫情|眼鏡 配眼鏡 glasses|隱形眼鏡 contact_lenses|剪頭髮 剪髮 理髮 美髮 haircut|按摩 massage spa|保養 護膚 保養品 skincare|化妝 彩妝 makeup
衣服 服裝 衣物 clothes clothing|鞋子 鞋 shoes|包包 背包 bag backpack|雨傘 傘 umbrella|桌子 書桌 desk table|椅子 chair|床 床墊 mattress bed|沙發 sofa couch|窗簾 curtain curtains|燈泡 換燈泡 light_bulb|電費 電費單 electricity_bill|水費 water_bill|瓦斯 瓦斯費 天然氣 gas_bill|電話費 手機費 phone_bill|帳單 賬單 bill bills
轉帳 匯款 bank_transfer|提款 領錢 atm withdraw|欠款 欠錢 債務 負債 debt|利息 interest|股息 股利 配息 dividend|定存 定期存款 fixed_deposit|虛擬貨幣 加密貨幣 比特幣 crypto bitcoin|租車 car_rental|高速公路 國道 highway|加油 加油站 gas_station|船 渡輪 ferry boat|滑雪 ski skiing snowboard|潛水 浮潛 diving snorkeling|主題樂園 遊樂園 迪士尼 theme_park disneyland|夜市 night_market|小吃 street_food
幼稚園 幼兒園 kindergarten preschool|國中 中學 junior_high middle_school|國小 小學 elementary_school|研究所 碩士 碩班 master graduate_school|博士 phd doctorate|實習 intern internship|打工 兼職 工讀 part-time|接案 自由工作者 自由接案 freelance freelancer|創業 開公司 startup entrepreneurship|副業 斜槓 side_project side_hustle|遠端工作 在家工作 居家辦公 remote_work wfh|打卡 出勤 attendance|交接 工作交接 handover|升遷 升職 promotion|裁員 資遣 layoff
部署 deploy deployment|版本控制 版控 git|重構 refactor refactoring|除錯 偵錯 調試 debug debugging|正規表示式 正則 正則表達式 regex|遞迴 遞歸 recursion|框架 framework|套件 函式庫 library package|副作用 side_effect side_effects|元件 組件 component components|狀態 state status|快取 緩存 cache|雲端 cloud|瀏覽器 browser|外掛 插件 擴充功能 extension plugin|直播 live_stream|播客 podcast|訂閱 subscribe subscription|社群 社群媒體 社交媒體 social_media
塔羅 塔羅牌 tarot|星座 占星 astrology horoscope zodiac|算命 命理 占卜 fortune_telling|籃球 basketball|足球 soccer football|棒球 baseball|羽球 羽毛球 badminton|桌球 乒乓球 table_tennis ping_pong|網球 tennis|馬拉松 路跑 marathon|深蹲 squat squats|硬舉 deadlift|臥推 bench_press|伸展 拉筋 stretch stretching|膝蓋 knee|肩頸 脖子 neck|腰痛 下背痛 背痛 腰酸背痛 back_pain
維他命 維生素 vitamin vitamins|熱量 卡路里 calorie calories|斷食 間歇性斷食 fasting|洗髮精 shampoo|衛生紙 toilet_paper tissue|洗碗精 dish_soap|洗衣精 洗衣粉 detergent|紅蘿蔔 胡蘿蔔 carrot carrots|高麗菜 捲心菜 包心菜 cabbage|花椰菜 broccoli cauliflower|玉米 corn|豆腐 tofu|白米 米飯 rice|麵條 noodles noodle|義大利麵 意麵 pasta spaghetti|醬油 soy_sauce|香蕉 banana bananas|草莓 strawberry strawberries|檸檬 lemon|酪梨 鱷梨 牛油果 avocado
憂鬱 憂鬱症 抑鬱 depression depressed|自我照顧 self-care|儀式感 ritual|斷捨離 極簡 極簡主義 declutter minimalism|手帳 手帳本 行事曆本 planner|便利貼 便條紙 sticky_note sticky_notes|讀書會 book_club|家長會 親師會 parent_teacher_meeting|同學會 class_reunion reunion|尾牙 春酒 year_end_party|禮盒 gift_box|密室逃脫 escape_room|修車 保養車 汽車保養 車輛保養 車廠 保養廠 修車廠 car_repair|輪胎 換輪胎 tire tires tyre|種菜 種植 栽種 種東西 園藝 grow|使用者 用戶 user users 使用者訪談|訪談 採訪 user_interview|裝飾器 decorator|生成器 generator|爬蟲 crawler scraper|執行緒 線程 thread|非同步 異步 async|單元測試 unit_test|裝潢 裝修 翻修 室內設計 renovation|podcast 播客 廣播節目 節目|節目 show 影集|廣播 電台 radio|校外教學 戶外教學 遠足 field_trip|外帶 打包帶走 takeout takeaway|零食 點心 餅乾 snack snacks|洗衣機 washing_machine|電風扇 電扇 風扇 fan|吸塵器 vacuum|檯燈 電燈 燈 lamp|地板 地磚 floor|洗碗 洗碗盤 wash_dishes|拖地 擦地 mop|錢包 皮夾 wallet|相機 照相機 camera|充電器 充電頭 豆腐頭 charger|電池 battery|wifi wi-fi 無線網路 無線網|報價 報價單 估價 估價單 quotation quote|報名 註冊 sign_up registration|選課 加退選|學分 credits|補習 補習班 cram_school|家教 tutor|預習 preview|課本 教科書 textbook|歌 歌曲 song songs|錄音 recording|紅包 禮金|早起 早睡早起|想法 點子 主意|配色 色彩 顏色搭配|字體 字型 font fonts|安裝 install|退休 退休金 retirement|捐款 捐錢 donate donation|手搖飲 手搖 珍奶 珍珠奶茶 bubble_tea|烘焙 做麵包 做蛋糕 baking|警察 警方 派出所 police|洗車 car_wash|罰單 違停|導航 navigation|路線 route|健身房 gym|失眠 睡不好 睡眠|起床 wake_up|喝水 補充水分|買菜 採買 買食材 上市場 groceries|當機 當掉 死機 斷線 故障 outage downtime crash|旅費 旅遊預算 旅行預算 travel_budget|夜班 大夜 大夜班 小夜 晚班 輪班 night_shift|備餐 帶便當 便當 meal_prep|公益 志工 義工 志願服務 volunteering|匯出 導出 export|匯入 導入 import|語音輸入 語音辨識 speech_recognition|抗生素 antibiotics antibiotic|止痛藥 painkiller|喉嚨痛 sore_throat|扁桃腺發炎 tonsillitis|確診 陽性|通勤 commute commuting|錄取 錄用 offer job_offer|交換禮物 secret_santa|世界史 世界歷史 world_history|法國大革命 french_revolution|公投 投票 選舉 vote election|卡拉ok ktv 唱歌 karaoke
`;

// → Map(折疊後的詞 → 同組其他詞的 Set)；同一個詞出現在兩組時，兩組的詞都算。
const TABLE = new Map(), WRITTEN = new Map(); // WRITTEN：折疊後的詞 → 原本的繁體寫法，給介面顯示
let groupCount = 0;
for (const g of GROUPS.split(/[|\n]/)) {
  const list = g.trim().split(/\s+/).filter(Boolean).map((raw) => { const w = raw.replace(/_/g, ' '), f = fold(w); if (!WRITTEN.has(f)) WRITTEN.set(f, w); return f; });
  if (list.length < 2) continue;
  groupCount++;
  for (const w of list) {
    if (!TABLE.has(w)) TABLE.set(w, new Set());
    for (const o of list) if (o !== w) TABLE.get(w).add(o);
  }
}

const EMPTY = [];
// 近義詞，照原本的繁體寫法；沒有就是空陣列。
export const synonymsOf = (word) => { const s = TABLE.get(fold(word)); return s ? [...s].map((w) => WRITTEN.get(w)) : EMPTY; };
export const isSynonym = (a, b) => { const x = fold(a), y = fold(b); return x === y || !!TABLE.get(x)?.has(y); };
export const synonymGroupCount = () => groupCount;
// 斷詞時也要認得這些詞（例如「看醫生」「採買清單」），搜尋字串才切得對。
export const hasSynonym = (folded) => TABLE.has(folded);
export const synonymsOfFolded = (folded) => TABLE.get(folded);
