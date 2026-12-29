import {fold} from '../../text/hans.mjs';

// 第一層仍是舊版的穩定代碼。第二層和第三層保留當時的文字，不因改名影響歷史收支。
const catalogue=`
food 早餐 蛋餅 飯糰 三明治 蘿蔔糕 燒餅油條 麥片 吐司 粥品
food 午餐 便當 自助餐 公司餐廳 學校午餐 商業午餐 速食套餐
food 晚餐 家庭聚餐 晚餐套餐 小火鍋 定食 合菜 吃到飽
food 麵食 牛肉麵 拉麵 義大利麵 烏龍麵 米粉 湯麵 涼麵
food 米食 炒飯 丼飯 咖哩飯 滷肉飯 紫米飯 雞肉飯 燉飯
food 外送 餐點費 外送費 平台服務費 餐具費 包裝費
food 小吃 水餃 鍋貼 炸物 滷味 蔥油餅 鹽酥雞 肉圓 蚵仔煎
food 宵夜 關東煮 泡麵 熱湯 燒烤 夜市小吃
food 自炊 新鮮蔬果 生鮮肉品 魚蝦海鮮 蛋類 豆製品 主食 調味料 冷凍食品
drink 咖啡 美式咖啡 拿鐵 卡布奇諾 手沖咖啡 冰滴咖啡 咖啡豆 濾掛包
drink 茶飲 珍珠奶茶 鮮奶茶 水果茶 紅茶 綠茶 烏龍茶 茶包
drink 飲料 鮮榨果汁 汽水 氣泡水 礦泉水 豆漿 鮮奶 可可
drink 甜點 蛋糕 泡芙 布丁 冰淇淋 布朗尼 馬卡龍 甜甜圈 鬆餅
drink 零食 餅乾 巧克力 糖果 洋芋片 堅果 果乾 爆米花
daily 清潔 洗衣精 洗碗精 地板清潔劑 清潔布 垃圾袋 漂白水
daily 衛生 衛生紙 濕紙巾 口罩 牙膏 牙刷 洗手乳 生理用品
daily 沐浴 洗髮精 沐浴乳 潤髮乳 香皂 浴巾 毛巾
daily 廚房 保鮮盒 保鮮膜 廚房紙巾 砧板 餐具 海綿
daily 消耗品 電池 燈泡 除濕盒 防蚊用品 濾芯 收納袋
move 公共運輸 公車 捷運 火車 高鐵 客運 渡輪 輕軌
move 叫車 計程車 共乘 機場接送 接駁巴士
move 自行車 共享單車 腳踏車維修 安全帽 打氣 車燈 車鎖
move 車輛 加油 充電 停車 過路費 洗車 保養 輪胎 修車
move 車票 月票 交通卡儲值 通勤套票 補票 訂票費
shop 服飾 上衣 襯衫 長褲 短褲 裙子 洋裝 毛衣 外套 睡衣 運動服 雨衣
shop 鞋襪 運動鞋 布鞋 涼鞋 靴子 室內鞋 襪子 鞋墊
shop 包包 後背包 側背包 手提袋 行李箱 錢包 收納包
shop 配件 帽子 圍巾 手套 皮帶 耳環 項鍊 髮飾 手錶
shop 數位用品 手機 平板 筆電 螢幕 耳機 鍵盤 滑鼠 充電器 行動電源 記憶卡
shop 攝影 相機 鏡頭 腳架 攝影燈 相機包 底片 沖印
shop 配送 運費 超商取貨 跨境集運 包裝材料 退貨運費
beauty 臉部保養 卸妝 洗面乳 化妝水 精華液 乳液 面霜 眼霜 面膜 防曬
beauty 身體保養 護手霜 身體乳 護唇膏 護髮油
beauty 彩妝 粉底 遮瑕 腮紅 眼影 睫毛膏 眉筆 唇膏 蜜粉
beauty 工具 化妝刷 粉撲 洗刷液 美妝鏡 睫毛夾
beauty 美髮 剪髮 洗髮 造型 護髮 吹風機 梳子
beauty 香氛 香水 淡香水 香膏 擴香
fun 影視 電影票 電影租借 劇場 音樂劇 戶外放映
fun 音樂 演唱會 音樂會 樂譜 樂器 音響 樂器保養
fun 展覽 美術館 博物館 特展 科學館 文化活動
fun 休閒 桌遊 密室逃脫 遊樂園 手作體驗 露營 野餐
fun 運動 球場租借 游泳池 溜冰場 健身場館 運動器材
collect 周邊 立牌 徽章 吊飾 壓克力牌 貼紙 海報 明信片
collect 收藏 娃娃 公仔 模型 卡片 展示盒 收藏冊
collect 出版 漫畫 同人誌 畫冊 設定集 輕小說
collect 活動 動漫展 簽名會 主題咖啡廳 展售會
gaming 遊戲購買 實體遊戲 數位遊戲 手機遊戲 獨立遊戲
gaming 追加內容 DLC 資料片 擴充包 造型 劇情包
gaming 會員服務 月卡 季卡 連線會員 雲端遊戲
gaming 設備 主機 控制器 搖桿 遊戲耳機 收納殼
home 住宅 房租 管理費 維修費 搬家費 租屋仲介
home 公用事業 水費 電費 瓦斯費 暖氣費 清潔費
home 家具 書桌 椅子 沙發 衣櫃 床架 書架 收納櫃
home 家電 冰箱 洗衣機 冷氣 吸塵器 除濕機 電風扇 空氣清淨機
home 廚房設備 電鍋 烤箱 微波爐 鍋具 熱水壺 咖啡機
home 寢具 床包 床墊 棉被 枕頭 窗簾 地毯
home 佈置 相框 壁飾 桌燈 掛鐘 花瓶 抱枕
phone 電信 手機月租 通話費 簡訊費 預付卡 漫遊費
phone 網路 家用寬頻 行動網路 路由器 網路安裝
health 就醫 掛號費 診察費 檢查費 藥費 復健費 牙科
health 視力 眼鏡 鏡片 驗光 隱形眼鏡 清潔液
health 日常護理 體溫計 透氣膠帶 紗布 敷料 急救包
health 健康服務 健檢 疫苗 心理諮詢 物理治療
study 學校 學費 雜費 班費 社團費 校服 畢業費
study 書籍 教科書 參考書 工具書 字典 電子書 雜誌
study 文具 筆記本 鉛筆 原子筆 螢光筆 紙膠帶 便利貼 文件夾
study 課程 線上課程 家教 補習班 語言班 工作坊 夏令營
study 考試 報名費 檢定費 模擬考 成績單 證書費
study 學習資源 影印 列印 裝訂 數位教材 研究資料
digital AI 智慧助理 AI寫作 AI繪圖 AI翻譯 AI語音 AI搜尋
digital 雲端 儲存空間 相簿備份 同步服務 雲端硬碟
digital 影音 影音串流 電影訂閱 直播會員 動畫平台
digital 音樂 音樂串流 有聲書 Podcast會員 音效庫
digital 軟體 筆記工具 辦公軟體 剪輯軟體 設計軟體 字型授權
dev 模型服務 API 輸入Token 輸出Token 快取Token 推論服務
dev 基礎設施 伺服器 主機租用 資料庫 物件儲存 網路流量 CDN 備份服務
dev 網站 網域註冊 網域續費 憑證 郵件服務 網站代管
dev 創作工具 語音合成 音訊轉錄 圖像生成 影片生成 3D生成 模型素材
dev 專案營運 平台抽成 付款手續費 商店服務費 開發者會員 翻譯外包 測試設備
gift 送禮 生日禮物 節日禮物 畢業禮物 感謝卡 花束 禮物包裝
gift 往來 朋友聚餐 請客 紅包 禮金 家用支援 公益捐款
trip 交通 機票 旅遊巴士 租車 跨國鐵路 行李托運 機場交通
trip 住宿 飯店 民宿 青年旅館 露營區 住宿稅
trip 景點 門票 導覽 觀光套票 文化體驗 遊船費
trip 準備 護照 簽證 旅遊保險 旅行用品 上網卡 換匯手續費
trip 紀念 伴手禮 紀念品 風景明信片
pet 飲食 飼料 罐頭 鮮食 寵物零食 營養補充
pet 用品 貓砂 便袋 睡墊 食碗 飲水機 牽繩 外出籠
pet 玩具 逗貓棒 抓板 啃咬玩具 益智玩具
pet 照護 獸醫 寵物疫苗 定期檢查 洗澡美容 寵物住宿
plants 園藝材料 花盆 介質 培養土 水苔 肥料 支架 標籤
plants 植栽 種子 幼苗 觀葉植物 多肉植物 花卉 香草
plants 園藝工具 澆水壺 噴霧瓶 修枝剪 園藝鏟 植物燈 土壤感測器
other 雜支 寄件 手續費 行政費 臨時支出
pay 工作 本薪 加班費 時薪 津貼 交通補助 餐費補助
bonus 獎勵 年終獎金 績效獎金 競賽獎金 獎學金
side 創作 稿費 委託費 作品販售 版稅 授權收入
side 專案 顧問費 接案收入 會員收入 商品收入 服務收入
pocket 生活 零用錢 生活費 壓歲錢 生日紅包
refund 收回 代墊報銷 退稅 補助款 保證金退回
invest 既有收益 存款利息 股息 配息
gain 其他收入 二手出售 資源回收 費用補發
`;
export const paths=[];
const index=new Map();
for (const line of catalogue.trim().split('\n')) {
  const [id,sub,...items]=line.split(' ');
  for (const item of items) {
    const path={id,sub,item};
    paths.push(path);
    if(!index.has(id))index.set(id,[]);
    index.get(id).push(path);
  }
}
export const catalogueFor=id=>index.get(id)||[];

// 口語簡稱只補給仍啟用的分類。單字與容易誤判的名稱要整筆相符，避免把「茶几」分成飲料。
const aliases = new Map([
  ['food', '餐費 早飯 午飯 晚飯 外賣 飲食 茶葉蛋 包子'],
  ['drink', '飲品 茶錢 冰茶 熱茶 豆花'],
  ['move', '車費 車錢 地鐵 公交 巴士 打車 的士'],
  ['study', 'A4紙 影印紙 複印紙'],
  ['shop', '手機殼 保護貼'],
  ['daily', '生活用品 日常用品 家庭用品 棉花棒 清潔刷 電動牙刷'],
  ['beauty', '眼影刷 刷具'],
  ['pet', '寵物飲食 寵物用品 寵物玩具 寵物照護']
]);
const shortNames = new Map([
  ['food', '飯'], ['drink', '茶 tea coffee'],
  ['move', 'train taxi bus metro railway'], ['study', '書'], ['digital', 'OpenAI ChatGPT iCloud iCloud+']
]);
const itemKey = text => fold(text).trim().replace(/\b([ab]\d|[23]d)\s+(?=[\u3400-\u9fff])/g,'$1');
const letter = code => code >= 97 && code <= 122;
// AI 與 API 不該命中 Taipei、train 和 capital。中文旁的「AI服務」「API費用」仍可用。
const boundary = (s, i, word) =>
  !(letter(s.charCodeAt(i - 1)) && letter(word.charCodeAt(0))) &&
  !(letter(s.charCodeAt(i + word.length)) && letter(word.charCodeAt(word.length - 1)));

export function categoryRules(list) {
  const byName = new Map(), exact = new Map(), first = new Map();
  let order = 0;
  for (const {id, name, words} of list) {
    const title = fold(name).trim();
    if (title && !byName.has(title)) byName.set(title, id);
    for (const w of (shortNames.get(id) || '').split(' ')) if (w) exact.set(fold(w), id);
    const labels = [title, ...String(words || '').split(/[\s、,，]+/), ...(aliases.get(id) || '').split(' ')];
    for (const {sub, item} of catalogueFor(id)) {
      // 只寫「用品」「飲食」等小標時，無法推斷這筆支出與寵物有關。
      if (id !== 'pet') labels.push(sub);
      labels.push(item);
    }
    for (const word of new Set(labels.map(fold))) {
      if (word.length < 2) continue;
      if (!first.has(word[0])) first.set(word[0], []);
      first.get(word[0]).push({word, id, order:order++});
    }
  }
  // 只看輸入中出現過的首字。長詞優先，同長時保留帳本的分類排序。
  return text => {
    const t = itemKey(text);
    if (!t) return null;
    if (byName.has(t)) return byName.get(t);
    // 數量可在品名前後，只用來辨識簡稱，不改使用者輸入的品名。
    if (t.length <= 24) {
      const label = t.replace(/^(?:买|喝|吃)了?\s*/, '')
        .replace(/^[\d一二两三四五六七八九十]+\s*[杯包盒袋瓶罐本碗份]\s*|\s*[\d一二两三四五六七八九十]+\s*[杯包盒袋瓶罐本碗份]$/, '');
      if (byName.has(label)) return byName.get(label);
      if (exact.has(label)) return exact.get(label);
    }
    let best;
    for (let i = 0; i < t.length; i++) {
      const choices = first.get(t[i]);
      if (!choices) continue;
      for (const rule of choices) {
        const w = rule.word;
        if (best && (w.length < best.word.length || (w.length === best.word.length && rule.order >= best.order))) continue;
        if (t.startsWith(w, i) && boundary(t, i, w)) best = rule;
      }
    }
    return best?.id ?? null;
  };
}

export function suggestPath(id,text) {
  const t=itemKey(text);
  if (!t) return null;
  const contains = label => {
    const word=fold(label);
    if (!word) return false;
    for (let i=t.indexOf(word); i!==-1; i=t.indexOf(word,i+1)) if (boundary(t,i,word)) return true;
    return false;
  };
  const options=catalogueFor(id);
  const found=options.filter(p=>contains(p.item)).sort((a,b)=>b.item.length-a.item.length)[0];
  const sub=found?.sub||options.find(p=>contains(p.sub))?.sub;
  return sub?[sub,...(found?[found.item]:[])]:null;
}
