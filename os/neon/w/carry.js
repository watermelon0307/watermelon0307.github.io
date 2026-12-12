// 新霓市・隨身物品資料包（carry）
// 規格書「20. 隨身物品與可裝備物件」的十四類、五十樣東西全部登記成物品（代號 carry. 開頭），
// 另外補上眼鏡、手錶、木吉他、吊飾四樣；每個地點都看得到的販賣點是「隨身小舖」（代號 CR-SH-…）。
// 裝備規則（欄位、容量、效果、耐用度）由 sys/mall.js 執行，這裡只放資料：window.NeonCarry.GEAR。
//   slot：head 頭上 hair 髮飾 face 臉上 ears 耳機 top 上身 bottom 下身 outer 外套 shoes 腳上 jewel 首飾 watch 手錶 bag 包包 hand 手上 inst 背上 carry 隨身（放包裡）
//   cap 多帶幾樣 · xp 技能經驗倍率 · price 店裡買東西的價格倍率 · wage 薪水倍率 · fans 粉絲成長倍率
//   arr 每天第一次符合條件的抵達給的小加成（when：any rain cold sun far home port）· use 可以主動使用的動作
//   dur 耐用度（dk：day 每裝備一天掉 1、use 每用一次掉 1、arr 每觸發一次掉 1）· cons 用完不能修 · basic 市民基本配備
(function () {
  'use strict';
  var G = typeof window !== 'undefined' ? window : globalThis;
  var W = G.NeonWorld; if (!W) return;
  if (G.NeonCarry && G.NeonCarry.v) return;

  // kind＝規格書上的名稱（測試會逐一核對五十樣都在）
  var GEAR = {
    // —— 日常用品 ——
    'carry.phone': { kind: '手機', n: '手機', cat: '日常用品', p: 0, slot: 'carry', basic: true, use: { kind: 'phone', n: '打開手機' }, tag: 'phone', desc: '市民手機。訊息、地圖、錢包都在裡面，出門第一樣要帶的東西。' },
    'carry.wallet': { kind: '錢包', n: '短夾錢包', cat: '日常用品', p: 260, slot: 'carry', price: 0.98, dur: 300, desc: '放霓幣卡和各家集點卡的短夾。帶著它，店員會順手幫你蓋點數。' },
    'carry.key': { kind: '鑰匙', n: '鑰匙', cat: '日常用品', p: 0, slot: 'carry', basic: true, tag: 'key', desc: '家裡的鑰匙，掛著一個小鈴鐺，放在口袋裡走路會輕輕響。' },
    'carry.metrocard': { kind: '交通卡', n: '交通卡', cat: '日常用品', p: 120, slot: 'carry', arr: { when: 'far', en: 2, t: '刷卡進站不用排隊買票' }, dur: 365, tag: 'metrocard', desc: '新霓市的感應式交通卡，進站嗶一聲就過，跨區的時候最省力。' },
    'carry.idcard': { kind: '市民證', n: '市民證', cat: '日常用品', p: 0, slot: 'carry', basic: true, use: { kind: 'idcard', n: '看看市民證' }, tag: 'idcard', desc: '新霓市的市民證，只在這座虛構的城市裡使用。' },
    // —— 服飾 ——
    'carry.top.knit': { kind: '上衣', n: '霧藍針織上衣', cat: '服飾', p: 280, slot: 'top', arr: { when: 'any', mood: 1, t: '穿著喜歡的上衣出門' }, dur: 150, c: '#8FB4D9', desc: '軟軟的針織上衣，霧藍色很好搭，洗過也不太起毛球。' },
    'carry.skirt.pleat': { kind: '裙子', n: '銀灰百褶裙', cat: '服飾', p: 360, slot: 'bottom', xp: { dance: 1.03 }, dur: 150, c: '#B8BEC9', desc: '轉身的時候裙襬會跟著畫一個圈，練舞時很好看動作。' },
    'carry.pants.wide': { kind: '褲子', n: '深藍寬褲', cat: '服飾', p: 340, slot: 'bottom', arr: { when: 'any', en: 1, t: '褲子好活動，走路不費力' }, dur: 180, c: '#34425E', desc: '口袋很深的寬褲，蹲下、跨步都不卡，走一整天也舒服。' },
    'carry.jacket.black': { kind: '外套', n: '黑色短版外套', cat: '服飾', p: 520, slot: 'outer', arr: { when: 'cold', mood: 2, en: 1, t: '外套擋住了冷風' }, dur: 180, c: '#2B2B33', desc: '防風的短版外套，冬天出門披上它，肩膀就不會縮起來。' },
    'carry.dress.daisy': { kind: '連身裝', n: '小雛菊連身裝', cat: '服飾', p: 580, slot: 'top', blocks: ['bottom'], fans: 1.02, xp: { act: 1.03 }, dur: 150, c: '#F3E6B0', desc: '一件就能出門的連身裝，站上舞台或鏡頭前都很上相。' },
    // —— 鞋履 ——
    'carry.shoes.sneaker': { kind: '休閒鞋', n: '白色休閒鞋', cat: '鞋履', p: 320, slot: 'shoes', arr: { when: 'any', en: 2, t: '鞋子好走，腳不痠' }, dur: 120, c: '#F4F1EA', desc: '鞋底很軟的休閒鞋，逛完一整條街腳也不痠。' },
    'carry.shoes.boots': { kind: '靴子', n: '防潑水短靴', cat: '鞋履', p: 480, slot: 'shoes', arr: { when: 'rain', mood: 2, en: 1, t: '踩過水窪襪子也沒濕' }, dur: 160, c: '#5A4636', desc: '下雨天也敢踩水窪的短靴，襪子一整天都是乾的。' },
    'carry.shoes.platform': { kind: '厚底鞋', n: '厚底鞋', cat: '鞋履', p: 420, slot: 'shoes', xp: { dance: 1.03 }, fans: 1.01, dur: 120, c: '#33303A', desc: '穿上去高了一點點，站姿會自己挺起來，練舞時重心更清楚。' },
    'carry.shoes.slipper': { kind: '室內拖鞋', n: '室內拖鞋', cat: '鞋履', p: 90, slot: 'shoes', arr: { when: 'home', mood: 2, t: '回到家換上拖鞋' }, dur: 200, c: '#E8C9A0', desc: '毛茸茸的室內拖鞋。回到家換上它，才算真的到家。' },
    // —— 頭部配件 ——
    'carry.hat.bucket': { kind: '帽子', n: '遮陽漁夫帽', cat: '頭部配件', p: 240, slot: 'head', arr: { when: 'sun', mood: 2, t: '帽簷擋住了太陽' }, dur: 150, draw: 'hat', c: '#D9B58A', desc: '帽簷剛好遮住眼睛的漁夫帽，大晴天出門不用一直瞇眼。' },
    'carry.hairclip': { kind: '髮夾', n: '星星髮夾', cat: '頭部配件', p: 60, slot: 'hair', xp: { lang: 1.02 }, dur: 200, c: '#FFD86B', desc: '把瀏海夾起來的小髮夾，低頭看書時頭髮不會掉下來。' },
    'carry.ribbon': { kind: '緞帶', n: '霧粉緞帶', cat: '頭部配件', p: 80, slot: 'hair', xp: { dance: 1.02 }, dur: 200, c: '#F2B8C6', desc: '綁頭髮用的緞帶，練舞前紮緊，轉圈也不會散。' },
    'carry.bow': { kind: '蝴蝶結', n: '絲絨蝴蝶結', cat: '頭部配件', p: 90, slot: 'hair', fans: 1.02, dur: 200, c: '#C8463E', desc: '別在頭髮上的絲絨蝴蝶結，舞台燈一照特別顯眼。' },
    'carry.glasses': { kind: '眼鏡', n: '防藍光眼鏡', cat: '頭部配件', p: 380, slot: 'face', xp: { code: 1.05 }, dur: 300, draw: 'glass', c: '#3A3F55', desc: '看螢幕用的細框眼鏡，寫一下午程式眼睛也不那麼酸。' },
    // —— 首飾 ——
    'carry.earring': { kind: '耳飾', n: '月牙耳飾', cat: '首飾', p: 150, slot: 'jewel', fans: 1.02, dur: 300, c: '#E8ECF4', desc: '小小的月牙耳飾，轉頭的時候會閃一下。' },
    'carry.necklace': { kind: '項鍊', n: '星月珍珠項鍊', cat: '首飾', p: 180, slot: 'jewel', xp: { act: 1.03 }, dur: 300, c: '#F6F1E6', desc: '一顆小珍珠配上星星墜子，戴上它面對鏡頭比較不緊張。' },
    'carry.bracelet': { kind: '手鏈', n: '編織手鏈', cat: '首飾', p: 120, slot: 'jewel', xp: { craft: 1.03 }, dur: 240, c: '#7BC4B2', desc: '手工編的細繩手鏈，做手作的時候看著它會想再試一次。' },
    'carry.ring': { kind: '戒指', n: '細銀戒指', cat: '首飾', p: 200, slot: 'jewel', xp: { biz: 1.02 }, dur: 365, c: '#D8DCE6', desc: '很細的銀戒指。談事情緊張時轉一轉它，話會說得比較穩。' },
    'carry.watch': { kind: '手錶', n: '簡約手錶', cat: '首飾', p: 650, slot: 'watch', wage: 1.02, dur: 365, c: '#C9A86B', desc: '錶面乾淨的手錶。準時到、準時交，主管都看在眼裡。' },
    // —— 包袋 ——
    'carry.bag.backpack': { kind: '背包', n: '城市後背包', cat: '包袋', p: 480, slot: 'bag', cap: 6, dur: 240, draw: 'bag', c: '#5C7FA8', desc: '兩邊肩膀一起背的後背包，裝得多，走遠路也不累。' },
    'carry.bag.shoulder': { kind: '單肩包', n: '奶油白肩背包', cat: '包袋', p: 450, slot: 'bag', cap: 4, arr: { when: 'any', mood: 1, t: '背著喜歡的包出門' }, dur: 240, draw: 'bag', c: '#EFE6D2', desc: '奶油白的肩背包，拿東西很順手，搭什麼衣服都可以。' },
    'carry.bag.tote': { kind: '手提包', n: '皮革手提包', cat: '包袋', p: 380, slot: 'bag', cap: 3, wage: 1.01, dur: 300, draw: 'bag', c: '#8A5A3C', desc: '上班用的手提包，文件放得平整，看起來就是有備而來。' },
    'carry.bag.ita': { kind: '痛包', n: '透明窗痛包', cat: '包袋', p: 520, slot: 'bag', cap: 4, fans: 1.03, ita: true, dur: 240, draw: 'bag', c: '#F2A7C3', desc: '有一面透明窗的痛包，可以把帶在身上的徽章、玩偶排出來給大家看。' },
    // —— 雨具 ——
    'carry.umbrella': { kind: '雨傘', n: '折疊雨傘', cat: '雨具', p: 150, slot: 'hand', arr: { when: 'rain', mood: 3, t: '撐著傘，雨聲聽起來很舒服' }, dur: 120, draw: 'umb', c: '#6F9FD8', tag: 'rain', desc: '收起來只有手掌長的折疊傘，下雨天撐開就是自己的小屋簷。' },
    'carry.raincoat': { kind: '雨衣', n: '輕便雨衣', cat: '雨具', p: 180, slot: 'carry', arr: { when: 'rain', mood: 2, en: 2, t: '套上雨衣，兩隻手都空著' }, dur: 60, tag: 'rain', desc: '摺起來放包裡的輕便雨衣，下雨時兩隻手都還能拿東西。' },
    // —— 數位設備 ——
    'carry.camera': { kind: '相機', n: '隨身相機', cat: '數位設備', p: 2800, slot: 'carry', xp: { photo: 1.15 }, use: { kind: 'photo', n: '拍一張', min: 5, day: 3, fx: { skill: { photo: 4 } } }, dur: 300, tag: 'camera', desc: '口袋大小的隨身相機，看到喜歡的畫面就能馬上拍下來。' },
    'carry.headphones': { kind: '耳機', n: '頭戴式耳機', cat: '數位設備', p: 680, slot: 'ears', xp: { music: 1.08 }, arr: { when: 'far', mood: 1, t: '路上聽著歌' }, dur: 240, c: '#41E8FF', tag: 'headphones', desc: '隔音很好的頭戴式耳機，聽得出平常沒注意到的和聲。' },
    'carry.tablet': { kind: '平板', n: '繪圖平板', cat: '數位設備', p: 3200, slot: 'carry', xp: { design: 1.08, paint: 1.05, code: 1.05 }, dur: 300, tag: 'tablet', desc: '可以畫圖、排版、看程式的平板，創作的草稿都放在裡面。' },
    'carry.player': { kind: '音樂播放器', n: '音樂播放器', cat: '數位設備', p: 900, slot: 'carry', xp: { dance: 1.04 }, use: { n: '聽幾首歌', min: 15, day: 2, fx: { mood: 4 }, t: '你找個角落聽了幾首歌，腦袋安靜了下來。' }, dur: 300, tag: 'player', desc: '只做一件事的音樂播放器：把歌放好。練舞數拍子也靠它。' },
    // —— 學習用品 ——
    'carry.textbook': { kind: '課本', n: '市民通識課本', cat: '學習用品', p: 180, slot: 'carry', use: { n: '讀一章', min: 30, day: 2, fx: { en: -2, skill: { lang: 8 } }, t: '你讀完一章，在重點旁邊畫了線。' }, dur: 30, dk: 'use', cons: true, desc: '三十章的通識課本，從城市歷史講到怎麼寫一封正式的信。' },
    'carry.notebook': { kind: '筆記本', n: '方格筆記本', cat: '學習用品', p: 60, slot: 'carry', xp: { lang: 1.03, code: 1.03, biz: 1.03 }, dur: 60, cons: true, desc: '方格內頁的筆記本，隨手記下重點，回頭複習比較快。寫滿就要換新的。' },
    'carry.pencase': { kind: '文具袋', n: '文具袋', cat: '學習用品', p: 90, slot: 'carry', xp: { paint: 1.03, design: 1.03 }, dur: 240, desc: '鉛筆、橡皮擦、尺和幾支色筆，都收在這個帆布文具袋裡。' },
    // —— 收藏品 ——
    'carry.plush': { kind: '玩偶', n: '口袋玩偶・糯糯', cat: '收藏品', p: 220, slot: 'carry', col: true, arr: { when: 'any', mood: 1, t: '包裡的玩偶探出頭來' }, use: { kind: 'coll', n: '登錄到圖鑑', cat: '玩偶', rare: '精緻', story: '在隨身小舖買的口袋玩偶，圓圓的像一顆糯米糰。' }, desc: '手掌大的小玩偶，圓圓的像一顆糯米糰，放在包裡陪你出門。' },
    'carry.badge': { kind: '徽章', n: '新霓市徽章', cat: '收藏品', p: 60, slot: 'carry', col: true, use: { kind: 'coll', n: '登錄到圖鑑', cat: '飾品', rare: '普通', story: '印著新霓市天際線的小徽章。' }, desc: '印著城市天際線的圓形徽章，可以別在包包上。' },
    'carry.standee': { kind: '立牌', n: '壓克力立牌', cat: '收藏品', p: 160, slot: 'carry', col: true, use: { kind: 'coll', n: '登錄到圖鑑', cat: '其他', rare: '普通', story: '六區吉祥物的壓克力立牌，放桌上會自己站好。' }, desc: '六區吉祥物的壓克力立牌，出門拍照時拿出來一起入鏡。' },
    'carry.postcard': { kind: '明信片', n: '六區風景明信片', cat: '收藏品', p: 30, slot: 'carry', col: true, use: { kind: 'coll', n: '登錄到圖鑑', cat: '其他', rare: '普通', story: '一套六張，每一區一張風景。' }, desc: '一套六張的風景明信片，背面留了寫字的空白。' },
    'carry.charm': { kind: '吊飾', n: '星星手機吊飾', cat: '收藏品', p: 45, slot: 'carry', col: true, arr: { when: 'any', mood: 1, t: '吊飾在手機旁邊晃呀晃' }, desc: '掛在手機上的小星星，拿起手機時會輕輕碰出聲音。' },
    // —— 飲食用品 ——
    'carry.bottle': { kind: '水壺', n: '隨身水壺', cat: '飲食用品', p: 140, slot: 'carry', use: { n: '喝水', min: 2, day: 3, fx: { en: 4 }, t: '你喝了幾口水，喉嚨不乾了。' }, dur: 300, dk: 'use', desc: '裝滿水帶出門的水壺。記得喝水，一天三次剛剛好。' },
    'carry.thermos': { kind: '保溫杯', n: '保溫杯', cat: '飲食用品', p: 260, slot: 'carry', use: { n: '喝口熱茶', min: 3, day: 2, fx: { en: 2, mood: 3 }, t: '熱茶還是燙的，你捧著杯子慢慢喝。' }, dur: 300, dk: 'use', desc: '早上泡的茶到下午還是熱的，累的時候喝一口。' },
    'carry.shopbag': { kind: '購物袋', n: '摺疊購物袋', cat: '飲食用品', p: 40, slot: 'carry', price: 0.98, dur: 120, desc: '摺起來只有一個手心大的購物袋。自備袋子，店家會折一點袋子錢。' },
    // —— 旅行用品 ——
    'carry.suitcase': { kind: '行李箱', n: '登機行李箱', cat: '旅行用品', p: 1200, slot: 'hand', cap: 6, dur: 365, c: '#7C8296', tag: 'suitcase', desc: '四個輪子的登機箱，拉著它，能帶的東西一下子多了很多。' },
    'carry.passport': { kind: '虛構護照', n: '新霓旅行護照', cat: '旅行用品', p: 300, slot: 'carry', use: { kind: 'stamp', n: '蓋到此一遊章', min: 2 }, tag: 'passport', desc: '新霓市發的旅行護照（虛構的遊戲證件）。每到一個地點可以蓋一枚紀念章。' },
    'carry.eticket': { kind: '電子車票', n: '電子車票（十回）', cat: '旅行用品', p: 80, slot: 'carry', arr: { when: 'far', en: 2, mood: 1, t: '用電子車票劃了位，一路坐到站' }, dur: 10, dk: 'arr', cons: true, tag: 'eticket', desc: '十回的電子車票，跨區時可以劃位坐著。每天第一次跨區會用掉一回。' },
    // —— 創作用品 ——
    'carry.sketchbook': { kind: '畫冊', n: '速寫畫冊', cat: '創作用品', p: 150, slot: 'carry', use: { n: '速寫一頁', min: 20, day: 2, fx: { en: -2, mood: 1, skill: { paint: 6 } }, t: '你把眼前的東西畫了下來，線條比上次穩。' }, dur: 40, dk: 'use', cons: true, desc: '四十頁的速寫畫冊，紙有一點粗，鉛筆畫上去很順。' },
    'carry.stylus': { kind: '手寫筆', n: '手寫筆', cat: '創作用品', p: 360, slot: 'carry', xp: { paint: 1.04, design: 1.04 }, dur: 300, desc: '有壓感的手寫筆，輕輕畫是細線，用力就變粗。' },
    'carry.score': { kind: '樂譜', n: '練習樂譜集', cat: '創作用品', p: 120, slot: 'carry', xp: { music: 1.05 }, dur: 200, desc: '從音階到短曲的練習樂譜，空白處可以自己寫指法。' },
    'carry.guitar': { kind: '樂器', n: '木吉他', cat: '創作用品', p: 1800, slot: 'inst', xp: { music: 1.1 }, use: { n: '彈一小段', min: 20, day: 2, fx: { en: -2, mood: 3, skill: { music: 6 } }, t: '你彈了一小段，手指慢慢記住了和弦。' }, dur: 365, draw: 'inst', c: '#8A5A3C', tag: 'instrument', desc: '背在背上的木吉他。有空就拿出來彈一小段。' },
    // —— 活動用品 ——
    'carry.lightstick': { kind: '應援棒', n: '應援棒', cat: '活動用品', p: 280, slot: 'hand', arr: { when: 'port', mood: 2, t: '帶著應援棒來到星港' }, dur: 200, c: '#FF9CCB', tag: 'lightstick', desc: '可以換顏色的應援棒。看演出時跟著節奏揮，全場的光會連成一片。' },
    'carry.ticket': { kind: '演唱會門票', n: '演唱會門票', cat: '活動用品', p: 0, slot: 'carry', col: true, use: { kind: 'coll', n: '把票根收進圖鑑', cat: '票券', rare: '普通', story: '看完演出留下來的票根。' }, tag: 'ticket', desc: '演唱會的入場票。在星港的售票處買到之後會收在這裡。' },
    'carry.banner': { kind: '手幅', n: '應援手幅', cat: '活動用品', p: 120, slot: 'carry', fans: 1.01, arr: { when: 'port', mood: 1, t: '把手幅收在最好拿的地方' }, dur: 200, tag: 'banner', desc: '寫著加油的話的手幅，捲起來放包裡，演出時舉起來。' },
    // —— 目錄裡原本就有的（不重複登記，只補上裝備資料）——
    'daily.umbrella': { kind: '雨傘', slot: 'hand', arr: { when: 'rain', mood: 2, t: '撐著透明雨傘，看得到雨滴' }, dur: 60, draw: 'umb', c: '#CFE8F5', tag: 'rain' }
  };

  // 規格書列的十四類、五十樣（名稱照規格書）
  var SPEC = [
    ['日常用品', ['手機', '錢包', '鑰匙', '交通卡', '市民證']], ['服飾', ['上衣', '裙子', '褲子', '外套', '連身裝']], ['鞋履', ['休閒鞋', '靴子', '厚底鞋', '室內拖鞋']],
    ['頭部配件', ['帽子', '髮夾', '緞帶', '蝴蝶結']], ['首飾', ['耳飾', '項鍊', '手鏈', '戒指']], ['包袋', ['背包', '單肩包', '手提包', '痛包']], ['雨具', ['雨傘', '雨衣']],
    ['數位設備', ['相機', '耳機', '平板', '音樂播放器']], ['學習用品', ['課本', '筆記本', '文具袋']], ['收藏品', ['玩偶', '徽章', '立牌', '明信片']], ['飲食用品', ['水壺', '保溫杯', '購物袋']],
    ['旅行用品', ['行李箱', '虛構護照', '電子車票']], ['創作用品', ['畫冊', '手寫筆', '樂譜']], ['活動用品', ['應援棒', '演唱會門票', '手幅']]
  ];

  var ITEMS = {};
  Object.keys(GEAR).forEach(function (id) {
    var g = GEAR[id];
    if (id.indexOf('carry.') !== 0) return;
    ITEMS[id] = { n: g.n, cat: g.cat, p: g.p, keep: 0, use: null, desc: g.desc };
  });
  function ids(cat) { return Object.keys(GEAR).filter(function (id) { return GEAR[id].cat === cat && GEAR[id].p > 0; }); }

  var TXT = {
    'carry.check': '【出門前看一眼】手機、鑰匙、市民證，這三樣是基本配備。錢包帶了嗎？今天會下雨的話，傘或雨衣帶一樣就好。要跨區就把交通卡放在最好拿的口袋。包包不用塞滿：口袋放得下四樣，背包再多六樣，帶「今天真的會用到的」就夠了。忘了帶也沒關係，這間店每個地點都有一家。',
    'carry.repair': '【保養小卡】東西天天用就會慢慢磨損，這很正常。包包的背帶、鞋底、耳機的耳罩，耐用度見底之前拿來修理台，照磨損的程度收費，修好跟新的一樣。筆記本、畫冊、課本、回數票這類「用完就沒有」的東西修不了，用完可以拿去回收箱，換一點回收金。',
    'carry.rules': '【店家告示】本店只收霓幣。二手寄賣櫃收的是店裡買得到的非食品：賣給店家當場拿錢，價錢低一點；上架寄賣要等一到三天，賣掉才收百分之五的手續費，三天沒賣掉會原封不動退回給你。網購的包裹隔天早上送到，背包放不下的，會幫你留在取貨櫃。',
    'carry.coll': '【收藏品展示櫃】玩偶、徽章、立牌、明信片，都是可以帶在身上的小收藏。買回去之後，在「隨身裝備」裡點它一下，就能登錄到城市物品圖鑑。背著痛包的人，把它們帶在身上會排在透明窗裡——櫃子上那個示範包，已經別了二十幾個徽章了。',
    'carry.travel': '【旅行打包清單】證件：旅行護照（新霓市發的虛構證件，每到一個地點可以蓋一枚到此一遊章）。交通：交通卡，或十回的電子車票。行李：登機箱可以多帶六樣東西，但會占住一隻手。別忘了水壺。行李越輕，路上看到的風景越多。',
    'carry.cheer': '【應援小叮嚀】應援棒請舉在胸口到頭頂之間，不要擋到後面的人。手幅在歌和歌之間舉起來，表演時先放下。跟著節奏一起揮，比誰揮得用力更重要。散場時把自己的垃圾帶走，這樣下次大家還能在這裡見面。'
  };

  // 每個地點都有一間（不開在家裡）
  var NEAR = [];
  Object.keys(W.LOCS || {}).forEach(function (d) { NEAR = NEAR.concat(W.LOCS[d]); });
  if (!NEAR.length) NEAR = ['*'];

  var OBJS = [
    // —— 店面 ——
    { code: 'CR-SH-001', room: 'shop', name: '包袋展示牆', art: '🎒', type: 'goods', sprite: 'shelf', size: [2, 1], desc: '背包、肩背包、手提包和痛包掛了一整面牆。包包越大，能帶出門的東西越多。', goods: ids('包袋'),
      actions: [{ id: 'shop', label: '看包包', sub: '背包、單肩包、手提包、痛包', shop: { title: '包袋展示牆', goods: ids('包袋') } },
        { id: 'try', label: '背起來照鏡子', sub: '看看身上現在帶了什麼', ui: 'gear.open', arg: { slot: 'bag' } }] },
    { code: 'CR-SH-002', room: 'shop', name: '帽子與髮飾架', art: '👒', type: 'goods', sprite: 'rack', desc: '漁夫帽、髮夾、緞帶、蝴蝶結，還有一排試戴用的眼鏡。', goods: ids('頭部配件'),
      actions: [{ id: 'shop', label: '挑帽子和髮飾', sub: '帽子、髮夾、緞帶、蝴蝶結、眼鏡', shop: { title: '帽子與髮飾架', goods: ids('頭部配件') } }] },
    { code: 'CR-SH-003', room: 'shop', name: '首飾玻璃櫃', art: '💍', type: 'goods', sprite: 'cabinet', desc: '耳飾、項鍊、手鏈、戒指和手錶躺在絨布上，燈一照亮晶晶的。', goods: ids('首飾'),
      actions: [{ id: 'shop', label: '看首飾', sub: '耳飾、項鍊、手鏈、戒指、手錶', shop: { title: '首飾玻璃櫃', goods: ids('首飾') } },
        { id: 'ask', label: '請店員拿出來看看', sub: '問問哪一款適合自己', talk: '店員' }] },
    { code: 'CR-SH-004', room: 'shop', name: '服飾衣架', art: '👚', type: 'goods', sprite: 'rack', size: [2, 1], desc: '上衣、裙子、褲子、外套和連身裝照顏色排好，每件都可以拿去試衣間。', goods: ids('服飾'),
      actions: [{ id: 'shop', label: '挑衣服', sub: '上衣、裙子、褲子、外套、連身裝', shop: { title: '服飾衣架', goods: ids('服飾') } }] },
    { code: 'CR-SH-005', room: 'shop', name: '試衣間', art: '🚪', type: 'scene', sprite: 'booth', desc: '拉上布簾的小試衣間，裡面有一面全身鏡和兩個掛勾。', seats: 1,
      actions: [{ id: 'fit', label: '進試衣間', sub: '試穿、換裝、存穿搭方案', ui: 'fit.room' }] },
    { code: 'CR-SH-006', room: 'shop', name: '鞋牆', art: '👟', type: 'goods', sprite: 'shelf', desc: '休閒鞋、短靴、厚底鞋和室內拖鞋，一雙一格排到天花板。', goods: ids('鞋履'),
      actions: [{ id: 'shop', label: '挑鞋子', sub: '休閒鞋、靴子、厚底鞋、室內拖鞋', shop: { title: '鞋牆', goods: ids('鞋履') } }] },
    { code: 'CR-SH-007', room: 'shop', name: '試穿椅', art: '🪑', type: 'furn', sprite: 'chair', seats: 1, desc: '鞋牆前面的矮椅，旁邊放著鞋拔和一面斜斜的小鏡子。',
      actions: [{ id: 'sit', label: '坐下來試穿', sub: '5 分鐘，讓腳休息一下', min: 5, fx: { en: 2, mood: 1 }, cool: 120, sit: true, log: '你坐下來把鞋帶繫好，站起來踩了兩步，剛剛好。' }] },
    { code: 'CR-SH-008', room: 'shop', name: '雨具桶', art: '☂️', type: 'goods', sprite: 'bin', desc: '門口的雨具桶，插著折疊傘、透明雨傘，旁邊掛著幾件輕便雨衣。', goods: ['carry.umbrella', 'daily.umbrella', 'carry.raincoat'],
      actions: [{ id: 'shop', label: '買雨具', sub: '雨傘、雨衣', shop: { title: '雨具桶', goods: ['carry.umbrella', 'daily.umbrella', 'carry.raincoat'] } }] },
    { code: 'CR-SH-009', room: 'shop', name: '數位設備櫃', art: '📷', type: 'goods', sprite: 'counter', size: [2, 1], desc: '相機、耳機、平板和音樂播放器都有展示機，可以拿起來試。', goods: ids('數位設備'),
      actions: [{ id: 'shop', label: '看數位設備', sub: '相機、耳機、平板、音樂播放器', shop: { title: '數位設備櫃', goods: ids('數位設備') } }] },
    { code: 'CR-SH-010', room: 'shop', name: '試聽耳機', art: '🎧', type: 'device', sprite: 'machine', power: true, desc: '掛在櫃子旁邊的試聽耳機，可以自己選歌單。', st: { n: 0 },
      vars: { list: [['citypop', '城市流行'], ['lofi', '低傳真'], ['piano', '鋼琴小品']] },
      actions: [{ id: 'listen', label: '戴上試聽', sub: '10 分鐘，聽完心情好一點', min: 10, fx: { mood: 3 }, cool: 180, log: '你戴上耳機，外面的聲音一下子遠了。一首歌剛好聽完。' },
        { id: 'list', label: '換歌單', sub: '城市流行、低傳真、鋼琴小品', pick: 'list' }] },
    { code: 'CR-SH-011', room: 'shop', name: '文具與創作用品桌', art: '✏️', type: 'goods', sprite: 'table', size: [2, 1], desc: '課本、筆記本、文具袋、畫冊、手寫筆和樂譜攤在一張大木桌上。', goods: ids('學習用品').concat(['carry.sketchbook', 'carry.stylus', 'carry.score']),
      actions: [{ id: 'shop', label: '挑文具', sub: '課本、筆記本、文具袋、畫冊、手寫筆、樂譜', shop: { title: '文具與創作用品桌', goods: ids('學習用品').concat(['carry.sketchbook', 'carry.stylus', 'carry.score']) } },
        { id: 'try', label: '在試寫紙上畫兩筆', sub: '3 分鐘', min: 3, fx: { mood: 1 }, cool: 'day', log: '你在試寫紙上畫了一隻歪歪的貓，旁邊已經有別人畫的一整排。' }] },
    { code: 'CR-SH-012', room: 'shop', name: '樂器角', art: '🎸', type: 'goods', sprite: 'instrument', desc: '牆上掛著一把木吉他，底下的小凳子給想試彈的人坐。', goods: ['carry.guitar', 'carry.score'], seats: 1,
      actions: [{ id: 'shop', label: '看樂器', sub: '木吉他、樂譜', shop: { title: '樂器角', goods: ['carry.guitar', 'carry.score'] } },
        { id: 'play', label: '試彈一小段', sub: '10 分鐘，每天一次', min: 10, fx: { mood: 2, skill: { music: 2 } }, cap: 1, sit: true, log: '你照著牆上的和弦圖按了三個和弦，居然有點像一首歌。' }] },
    { code: 'CR-SH-013', room: 'shop', name: '收藏品展示櫃', art: '🧸', type: 'collect', sprite: 'cabinet', desc: '玩偶、徽章、立牌、明信片和吊飾，一格一格擺得整整齊齊。', goods: ids('收藏品'),
      actions: [{ id: 'shop', label: '挑收藏品', sub: '玩偶、徽章、立牌、明信片、吊飾', shop: { title: '收藏品展示櫃', goods: ids('收藏品') } },
        { id: 'read', label: '看櫃子上的說明', sub: '收藏品怎麼登錄圖鑑', read: 'carry.coll' },
        { id: 'photo', label: '拍下這一櫃', sub: '每天一張', photo: { n: '隨身小舖的收藏櫃' } }] },
    { code: 'CR-SH-014', room: 'shop', name: '飲食用品架', art: '🥤', type: 'goods', sprite: 'shelf', desc: '水壺、保溫杯、摺疊購物袋，最下層還有幾瓶礦泉水。', goods: ids('飲食用品').concat(['cvs.water']),
      actions: [{ id: 'shop', label: '看水壺和購物袋', sub: '水壺、保溫杯、購物袋', shop: { title: '飲食用品架', goods: ids('飲食用品').concat(['cvs.water']) } }] },
    { code: 'CR-SH-015', room: 'shop', name: '飲水機', art: '🚰', type: 'device', sprite: 'machine', power: true, desc: '店裡的飲水機，旁邊貼著「歡迎自己裝水」。',
      actions: [{ id: 'drink', label: '裝一杯水喝', sub: '2 分鐘', min: 2, fx: { en: 2 }, cool: 120, log: '你裝了一杯水慢慢喝完，把紙杯壓扁丟進回收桶。' }] },
    { code: 'CR-SH-016', room: 'shop', name: '旅行用品角', art: '🧳', type: 'goods', sprite: 'crate', desc: '登機箱疊成一座小山，旁邊的架子上是旅行護照、電子車票和交通卡。', goods: ids('旅行用品').concat(['carry.metrocard']),
      actions: [{ id: 'shop', label: '看旅行用品', sub: '行李箱、旅行護照、電子車票、交通卡', shop: { title: '旅行用品角', goods: ids('旅行用品').concat(['carry.metrocard']) } },
        { id: 'read', label: '看打包清單', sub: '出遠門要帶什麼', read: 'carry.travel' }] },
    { code: 'CR-SH-017', room: 'shop', name: '應援專區', art: '🌟', type: 'goods', sprite: 'stall', desc: '應援棒插在架子上輪流換顏色，旁邊是可以自己寫字的手幅。', goods: ['carry.lightstick', 'carry.banner'],
      actions: [{ id: 'shop', label: '買應援用品', sub: '應援棒、手幅', shop: { title: '應援專區', goods: ['carry.lightstick', 'carry.banner'] } },
        { id: 'read', label: '看應援小叮嚀', sub: '看演出時的禮貌', read: 'carry.cheer' }] },
    { code: 'CR-SH-018', room: 'shop', name: '日常小物盤', art: '👛', type: 'goods', sprite: 'table', desc: '收銀台前的小木盤：錢包、交通卡、面紙和電池，結帳前順手帶一樣。', goods: ['carry.wallet', 'carry.metrocard', 'daily.tissue', 'daily.battery'],
      actions: [{ id: 'shop', label: '看日常小物', sub: '錢包、交通卡、面紙、電池', shop: { title: '日常小物盤', goods: ['carry.wallet', 'carry.metrocard', 'daily.tissue', 'daily.battery'] } }] },
    { code: 'CR-SH-019', room: 'shop', name: '出門檢查清單', art: '📋', type: 'env', sprite: 'board', desc: '門邊的小黑板，店員每天用粉筆重寫一次。',
      actions: [{ id: 'read', label: '看一眼清單', sub: '每天第一次看，心裡踏實一點', read: 'carry.check', fx: { mood: 1 }, cool: 'day' }] },
    { code: 'CR-SH-020', room: 'shop', name: '收銀台', art: '🧾', type: 'npc', sprite: 'counter', size: [2, 1], desc: '結帳的地方。櫃台上有一盆小多肉和一張手寫的店家告示。',
      actions: [{ id: 'talk', label: '跟店員聊聊', sub: '問問今天有什麼新東西', talk: '店員' },
        { id: 'read', label: '看店家告示', sub: '二手、寄賣和網購取貨的規則', read: 'carry.rules' },
        { id: 'tidy', label: '整理收銀台', sub: '店員的工作：15 分鐘', role: 'staff', min: 15, fx: { en: -3, skill: { biz: 3 } }, cap: 2, log: '你把發票捲換好、零錢盤排整齊，櫃台看起來清爽多了。' }] },
    { code: 'CR-SH-021', room: 'shop', name: '補貨推車', art: '📦', type: 'biz', sprite: 'crate', desc: '後場推出來的補貨推車，紙箱上寫著今天要上架的品項。',
      actions: [{ id: 'restock', label: '補貨上架', sub: '店員的工作', role: 'staff', mini: 'work', arg: { mode: 'shelf' }, tiers: [[80, { skill: { biz: 6 }, mood: 2 }], [50, { skill: { biz: 4 } }], [0, { skill: { biz: 2 } }]] },
        { id: 'look', label: '看看今天進了什麼', sub: '1 分鐘', min: 1, fx: { mood: 1 }, cool: 'day', role: 'visitor', log: '紙箱上寫著「雨具 ×12、筆記本 ×30」。看來最近很多人在買筆記本。' }] },
    // —— 服務角 ——
    { code: 'CR-SH-022', room: 'svc', name: '全身鏡', art: '🪞', type: 'furn', sprite: 'mirror', desc: '服務角的大鏡子，出門前在這裡把東西一樣一樣帶好。',
      actions: [{ id: 'gear', label: '整理隨身裝備', sub: '穿戴、放進包裡、看效果', ui: 'gear.open' },
        { id: 'photo', label: '對著鏡子拍一張', sub: '每天一張', photo: { n: '隨身小舖的全身鏡' } }] },
    { code: 'CR-SH-023', room: 'svc', name: '修理台', art: '🧵', type: 'device', sprite: 'desk', desc: '工作燈底下擺著針線、鞋膠和一排小螺絲起子。',
      actions: [{ id: 'repair', label: '修理磨損的東西', sub: '照磨損的程度收費', ui: 'gear.open', arg: { mode: 'repair' } },
        { id: 'read', label: '看保養小卡', sub: '哪些東西可以修', read: 'carry.repair' }] },
    { code: 'CR-SH-024', room: 'svc', name: '回收箱', art: '♻️', type: 'device', sprite: 'bin', desc: '綠色的回收箱，投進去會吐出一張回收金的小收據。',
      actions: [{ id: 'recycle', label: '回收用不到的東西', sub: '換一點回收金', ui: 'mall.sell', arg: { mode: 'recycle' } }] },
    { code: 'CR-SH-025', room: 'svc', name: '二手寄賣櫃', art: '🏷️', type: 'biz', sprite: 'cabinet', size: [2, 1], desc: '一格一格的玻璃櫃，每格都貼著價錢，是其他市民寄賣的東西。',
      actions: [{ id: 'sell', label: '賣東西', sub: '賣給店家，或上架寄賣', ui: 'mall.sell' }] },
    { code: 'CR-SH-026', room: 'svc', name: '禮物包裝台', art: '🎁', type: 'create', sprite: 'table', size: [2, 1], desc: '一整捲一整捲的包裝紙、幾種顏色的緞帶，還有可以寫字的小卡片。',
      actions: [{ id: 'wrap', label: '包裝禮物', sub: '選包裝紙、緞帶和卡片', ui: 'gift.wrap' }] },
    { code: 'CR-SH-027', room: 'svc', name: '網購取貨櫃', art: '📮', type: 'device', sprite: 'mailbox', power: true, desc: 'NEON SHOP 的取貨櫃。背包放不下的包裹會留在這裡等你。',
      actions: [{ id: 'parcel', label: '領包裹', sub: '看看有沒有待領的', ui: 'mall.open', arg: { tab: 'parcel' } },
        { id: 'shop', label: '用櫃上的螢幕逛 NEON SHOP', sub: '線上商城，隔天到貨', ui: 'mall.open' }] },
    { code: 'CR-SH-028', room: 'svc', name: '等候長椅', art: '🛋️', type: 'furn', sprite: 'bench', size: [2, 1], seats: 2, desc: '等修理、等包裝的時候坐的長椅，椅墊是店員自己縫的。',
      actions: [{ id: 'sit', label: '坐一下', sub: '10 分鐘，回一點精力', min: 10, fx: { en: 3 }, cool: 120, sit: true, log: '你在長椅上坐了一會兒，看著店員把一個背包的拉鍊修好。' }] }
  ];

  G.NeonCarry = { v: 1, GEAR: GEAR, SPEC: SPEC, SHOP: 'carry.shop' };

  W.pack('carry', {
    items: ITEMS,
    txt: TXT,
    venues: [{
      id: 'carry.shop', dist: '*', near: NEAR, name: '隨身小舖', en: 'CARRY & GO', cat: '購物',
      blurb: '賣包包、雨具、文具和各種出門會帶的小東西；服務角有修理台、包裝台、二手寄賣櫃和網購取貨櫃。', hours: [8, 22], power: true,
      rooms: [['shop', '店面'], ['svc', '服務角']],
      objs: OBJS,
      jobs: [{ id: 'carry.shop.clerk', n: '門市店員', field: '生活服務', pay: 88, shifts: [[8, 12], [12, 16], [16, 20]], need: {}, tasks: [['work', 'shelf'], ['work', 'cashier'], ['work', 'pack']] }],
      biz: null,
      npcs: [{ role: '店員', n: 1 }, { role: '顧客', n: 2 }]
    }]
  });
})();
