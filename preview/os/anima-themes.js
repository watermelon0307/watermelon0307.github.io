/* ANIMA Theme Studio：39 個系列 × 20 款＝780 款主題。
   每款主題由名字裡的關鍵字決定配色、圖案、紋樣、卡片材質、頭像框、動態特效，再疊上系列自己的版式語言（字體、導覽列、按鈕、播放器樣式）。
   官方主題是唯讀的；使用者的修改另存成覆寫資料（overrides），不會改到官方預設。 */
(function () {
  'use strict';
  if (window.AnimaThemes) return;

  // ---------- 系列 ----------
  // g：大類；dark：預設深色；mat／pat／fr／fx：候選（依名字關鍵字優先，否則依序輪替）；font：內文／標題字體；nav、btn、music、tpl（分享卡模板）
  var GROUPS = [['cute', '日系可愛與二次元'], ['classic', '古典、哥德與藝術'], ['net', '電子網路與未來科技'], ['nature', '自然、治癒與幻想'], ['retro', '復古、手帳與文化'], ['fun', '特殊審美與娛樂'], ['season', '材質與季節限定']];
  var SERIES = [
    ['cute', 'cute', '日系可愛', 0, '#FF9EC4', 'sticker,paper,jelly', 'dots,gingham,hearts,clouds', 'lace,ring,dashed', 'hearts,sparkle,none', 'huninn', 'hachi', 'float', 'pill', 'cassette', 'berry', 'pop', 'heart,star,bow',
      '草莓牛奶、薄荷小熊、蜜桃貓咪、雲朵兔兔、焦糖布丁、藍莓優格、櫻桃奶昔、香草甜心、奶油小狗、糖果樂園、粉色棉花糖、蜂蜜小熊、奶油蘇打、兔兔茶會、草莓蛋糕、海鹽奶蓋、葡萄果凍、抹茶雪糕、布偶房間、甜夢信箱'],
    ['jirai', 'cute', '地雷系', 1, '#FF7EB6', 'lace,velvet,satin', 'gingham,hearts,lace,cross', 'lace,double,dashed', 'hearts,none,sparkle', 'huninn', 'decol', 'bar', 'pill', 'cd', 'jirai', 'pop', 'bow,heart,cross',
      '黑粉地雷、深紅心事、暗紫兔偶、黑白聖歌、午夜蝴蝶結、病莓糖果、黑色蕾絲、破碎心形、銀色鎖鏈、暗夜櫻桃、紫色薔薇、黑貓來信、粉色荊棘、灰色人偶、暗黑甜點、黑莓布丁、月下兔耳、黑粉格紋、暗紅絲絨、夜色糖霜'],
    ['ryousan', 'cute', '量產型', 0, '#FFB3CC', 'satin,lace,pearl', 'lace,dots,hearts,stripes', 'lace,double,ring', 'sparkle,hearts,none', 'huninn', 'decol', 'float', 'pill', 'cd', 'berry', 'chime', 'bow,pearl,rose',
      '量產甜心、珍珠少女、白桃蕾絲、粉色香水、蝴蝶結日記、奶油洋裝、甜心化妝台、粉色信紙、玫瑰珍珠、蜜糖裙擺、戀色緞帶、柔粉相冊、白色茶會、粉色珠寶盒、甜美梳妝台、草莓花束、奶白荷葉邊、櫻粉緞面、甜心衣櫥、珍珠花園'],
    ['tenshi', 'cute', '天使界隈', 0, '#8FC8FF', 'frost,glass,paper', 'clouds,grid,stars,bubbles', 'halo,ring,double', 'bubbles,sparkle,none', 'goround', 'zenmaru', 'float', 'pill', 'cd', 'y2k', 'chime', 'wing,halo,cross,cloud',
      '水色天使、透明羽翼、電子天堂、白羽信號、藍色聖歌、雲端郵箱、天使電波、羽毛日記、純白病房風插畫、泡泡天國、水晶翅膀、冰藍心跳、天使掌機、透明蝴蝶結、青空祈願、白色夢境、玻璃天使、電子羽衣、藍白星球、天空收藏室'],
    ['harajuku', 'cute', '原宿彩虹', 0, '#FF6FB5', 'sticker,jelly,enamel', 'confetti,dots,stripes,stars', 'ring,dashed,star', 'confetti,sparkle,none', 'huninn', 'hachi', 'float', 'pill', 'cassette', 'y2k', 'pop', 'star,heart,flower',
      '彩虹糖紙、繽紛髮夾、糖果塗鴉、彩色塑膠、霓虹貼紙、原宿街頭、泡泡糖盒、童趣積木、彩虹玩具、糖果販賣機、彩色串珠、星星髮飾、螢光手帳、甜心電話、復古糖果屋、彩虹馬卡龍、塗鴉樂園、彩色毛球、童話遊戲場、歡樂百寶箱'],
    ['mahou', 'cute', '魔法少女', 0, '#C59BFF', 'jelly,glass,sticker', 'stars,hearts,holo,dots', 'star,halo,double', 'sparkle,stars,hearts', 'huninn', 'decol', 'float', 'pill', 'cd', 'moon', 'chime', 'star,moon,gem,heart',
      '星之魔杖、月亮變身器、魔法糖果、彩虹結界、星光契約、夢幻寶石、魔法筆記、粉色魔法陣、銀河變身、月光寶盒、魔女茶會、魔法學院、星願緞帶、寶石胸針、糖果咒語、星星使魔、紫晶魔法、櫻花法杖、夢幻鐘塔、魔法收藏冊'],
    ['gothic', 'classic', '古典哥德', 1, '#B3245A', 'velvet,gold,parchment', 'damask,lace,cross,none', 'double,ring,gem', 'none,fireflies,stars', 'serif', 'decol', 'bar', 'soft', 'vinyl', 'gothic', 'chime', 'rose,cross,moon,candle',
      '薔薇古堡、午夜教堂、黑色祭典、荊棘王冠、月下棺木、古董人偶、銀燭台、黑天鵝、夜鴉書房、黑曜石、暗夜玫瑰、維多利亞幽庭、黑色馬車、深紅幕布、哥德拱窗、紫晶城堡、暗金雕花、黑蝴蝶、月蝕鐘樓、夜之畫廊'],
    ['rococo', 'classic', '洛可可宮廷', 0, '#D9B24A', 'gold,satin,pearl', 'damask,lace,stripes,dots', 'double,gem,ring', 'sparkle,none,petals', 'serif', 'decol', 'bar', 'soft', 'vinyl', 'berry', 'chime', 'crown,rose,pearl,fan',
      '金色宮殿、玫瑰王妃、藍寶石舞會、珍珠王冠、粉色宮廷、白金雕花、皇家茶室、古典油畫、絲綢窗簾、象牙浮雕、洛可可花園、香檳金、宮廷信箋、天鵝湖、白瓷茶杯、皇家扇面、淡紫宮殿、法式梳妝台、金色豎琴、春日舞會'],
    ['lolita', 'classic', 'Lolita', 0, '#E58FB0', 'lace,paper,satin', 'gingham,lace,stripes,dots', 'lace,double,ring', 'none,petals,hearts', 'huninn', 'decol', 'bar', 'pill', 'cd', 'berry', 'chime', 'bow,cup,rose,rabbit',
      '草莓茶會、古典洋裝、愛麗絲夢境、兔子懷錶、甜點裙擺、玫瑰人偶、藍莓茶室、古堡洋裝、宮廷女僕、森林洋裝、櫻桃圍裙、復古格紋、古典娃娃屋、黑色裙襬、花園下午茶、珍珠蕾絲、童話馬車、糖果裙裝、月亮洋裝、古董衣櫥'],
    ['academia', 'classic', '學院風', 1, '#B58B3C', 'parchment,leather,paper', 'lines,grid,grain,none', 'double,ring,square', 'none,fireflies,leaves', 'serif', 'cactus', 'bar', 'soft', 'vinyl', 'gothic', 'tick', 'book,leaf,star,envelope',
      '午夜圖書館、牛津書房、秋日學院、古典文學、深棕皮革、復古制服、墨水筆記、羊皮紙、古籍收藏室、白色學院、哲學手稿、咖啡與詩、拉丁文書頁、黃銅書籤、博物學筆記、冬日校舍、深綠書櫃、復古鐘塔、木質課桌、文藝復興書房'],
    ['art', 'classic', '古典藝術', 0, '#C9A45C', 'paper,gold,washi', 'grain,geo,mosaic,lines', 'square,double,ring', 'none,petals,sparkle', 'serif', 'decol', 'bar', 'soft', 'vinyl', 'mint', 'tick', 'flower,leaf,star,fan',
      '新藝術運動、裝飾藝術、印象派花園、水彩信紙、金箔浮世、油畫畫框、鉛筆素描、彩鉛手稿、古典壁畫、馬賽克玻璃、版畫植物、復古海報、拼貼藝術、抽象幾何、陶瓷彩繪、巴洛克金紋、古典樂譜、手工印刷、文藝畫室、藝術博物館'],
    ['y2k', 'net', 'Y2K 千禧年', 0, '#B9A6FF', 'chrome,jelly,glass', 'holo,stars,grid,hearts', 'neon,ring,star', 'sparkle,stars,none', 'goround', 'zenmaru', 'float', 'pill', 'cd', 'y2k', 'blip', 'star,heart,butterfly',
      '千禧幻銀、粉色翻蓋機、透明手機、鐳射蝴蝶、金屬愛心、電子甜心、銀色牛仔、幻彩CD、千禧雜誌、塑膠珠寶、彩色耳機、果凍鍵盤、粉藍電子、金屬流體、復古數碼、星形墨鏡、數位寶貝風、未來糖果、銀河貼紙、千禧收藏冊'],
    ['webcore', 'net', 'Webcore', 0, '#4A6CF7', 'window,pixel,paper', 'grid,checker,stars,scan', 'pixel,square,ring', 'none,sparkle,stars', 'sans', 'dot', 'bar', 'square', 'cassette', 'y2k', 'blip', 'cursor,star,envelope,heart',
      '平成網路、個人首頁、復古留言板、電子郵箱、撥號連線、像素瀏覽器、桌面資料夾、復古聊天室、網路日記、電子公告欄、數碼寵物、早期個人部落格、網頁貼紙牆、復古論壇、HTML花園、像素游標、網路咖啡館、電子信封、虛擬房間、網際網路回憶'],
    ['aero', 'net', 'Frutiger Aero', 0, '#3FA7E0', 'jelly,glass,frost', 'bubbles,clouds,leaves,holo', 'ring,halo,neon', 'bubbles,none,sparkle', 'goround', 'zenmaru', 'float', 'pill', 'cd', 'y2k', 'blip', 'bubble,leaf,drop,fish',
      '水晶草地、透明水泡、自然科技、藍天桌面、水族螢幕、玻璃地球、翠綠水滴、海豚科技、透明花朵、玻璃視窗、清新瀑布、蔚藍海灣、液態草坪、氣泡森林、白雲系統、水晶葉片、透明城市、藍綠球體、陽光玻璃、自然未來'],
    ['cyber', 'net', '賽博龐克', 1, '#FF3FD8', 'neon,glass,window', 'grid,scan,circuit,rain', 'neon,pixel,ring', 'rain,none,fireflies', 'sans', 'dot', 'bar', 'square', 'cassette', 'cyber', 'blip', 'bolt,chip,star',
      '新霓市、霓虹雨夜、紫色都市、全息名片、數位居民、未來電車、夜色商業街、義體工坊、黑色終端、賽博花園、電子街機、城市全息網、霓虹招牌、未來公寓、銀色機械、藍色資料流、都市天際線、虛擬實境、星港夜景、量子都市'],
    ['pixel', 'net', '像素遊戲', 1, '#FFD86B', 'pixel,window,sticker', 'checker,grid,stars,scan', 'pixel,square,ring', 'none,stars,sparkle', 'sans', 'dot', 'bar', 'pixel', 'cassette', 'pixel', 'blip', 'pixheart,star,mushroom,coin',
      '像素掌機、復古RPG、像素農場、冒險者名冊、像素咖啡館、像素森林、像素衣櫃、迷你房間、像素水族館、像素城堡、像素甜點屋、街機遊樂場、8Bit星球、16Bit旅館、像素學園、像素花店、像素寵物屋、迷你商店、存檔介面、像素人生'],
    ['future', 'net', '未來科技', 0, '#38BDF8', 'frost,glass,chrome', 'hex,circuit,grid,dots', 'ring,neon,double', 'none,fireflies,sparkle', 'sans', 'zenmaru', 'float', 'soft', 'cd', 'y2k', 'blip', 'planet,chip,star',
      '白色實驗室、量子玻璃、銀色太空艙、人工智慧終端、全息投影、資料中心、奈米晶體、機械心臟、未來控制台、星際通訊、透明晶片、光纖網絡、太空觀測站、未來身份卡、光學折射、無重力介面、銀河導航、數位晶格、白色機體、未來博物館'],
    ['forest', 'nature', '森系植物', 0, '#4F8F72', 'washi,paper,frost', 'leaves,clover,flowers,grain', 'dashed,ring,flower', 'leaves,none,fireflies', 'iansui', 'klee', 'bar', 'pill', 'ticket', 'mint', 'tick', 'leaf,clover,mushroom,flower',
      '森林來信、薄荷花園、純白百合、蕨類標本、苔蘚小屋、綠色溫室、雛菊草原、四葉草、藤蔓書房、乾燥花束、向日葵田、薰衣草園、雨後森林、晨露植物、橄欖枝、蘑菇小徑、山間木屋、玫瑰花圃、植物圖鑑、森林郵局'],
    ['cozy', 'nature', '日常治癒', 0, '#E8A56E', 'paper,washi,stitch', 'gingham,dots,grain,lines', 'ring,dashed,flower', 'none,petals,sparkle', 'huninn', 'klee', 'float', 'pill', 'ticket', 'mint', 'pop', 'cup,cat,flower,sun',
      '午後咖啡館、雨日窗邊、奶油麵包、晴天陽台、棉被世界、暖光房間、貓咪咖啡、睡前日記、草莓烘焙坊、手作陶器、檸檬汽水、窗邊盆栽、生活相冊、溫柔晨光、木質書桌、週末野餐、奶油冰箱、手工毛衣、白色廚房、日常小確幸'],
    ['ocean', 'nature', '海洋水族', 0, '#2F7FC1', 'glass,frost,jelly', 'waves,bubbles,seigaiha,none', 'ring,halo,double', 'bubbles,none,sparkle', 'goround', 'zenmaru', 'float', 'pill', 'cd', 'y2k', 'chime', 'fish,jelly,shell,whale,bubble',
      '深海水母、藍色海灣、透明魚缸、珊瑚花園、珍珠貝殼、海底郵局、海鹽汽水、藍色鯨魚、潮汐日記、海玻璃、海底宮殿、發光水母、深海星光、海邊旅館、海豚夢境、透明波浪、海藻森林、海洋標本、月光海岸、海底收藏室'],
    ['space', 'nature', '星空宇宙', 1, '#FFE19A', 'glass,velvet,neon', 'stars,none,dots,holo', 'star,halo,ring', 'stars,sparkle,none', 'goround', 'decol', 'float', 'pill', 'vinyl', 'moon', 'chime', 'moon,star,planet,comet',
      '星月占卜室、銀河信箱、月光兔、流星雨、紫色星雲、藍色行星、宇宙漂流、土星環、星際旅館、星辰日記、月球基地、星座圖鑑、黑洞邊界、銀色彗星、極光天空、月相花園、星空玻璃、宇宙水晶、月夜觀測站、銀河收藏館'],
    ['fairy', 'nature', '精靈童話', 0, '#9DE0C8', 'frost,paper,glass', 'flowers,sparkle,stars,leaves', 'flower,halo,ring', 'sparkle,fireflies,petals', 'iansui', 'decol', 'float', 'pill', 'ticket', 'mint', 'chime', 'mushroom,butterfly,flower,crown,star',
      '妖精秘境、蘑菇王國、精靈花園、童話鐘塔、玻璃鞋、魔法森林、樹洞信箱、精靈茶會、獨角獸、蝴蝶秘境、月光花田、古老樹屋、童話城堡、糖果森林、湖中精靈、魔法泉水、星光小徑、白鹿花園、花瓣王冠、幻想物語'],
    ['dreamcore', 'nature', '夢核', 0, '#FFC8E8', 'frost,jelly,glass', 'clouds,stars,bubbles,holo', 'halo,ring,dashed', 'bubbles,sparkle,none', 'goround', 'zenmaru', 'float', 'pill', 'cassette', 'berry', 'chime', 'cloud,moon,star,door',
      '夢核樂園、雲朵房間、漂浮樓梯、粉色天空、夢中遊樂場、午後夢境、月亮泳池、童年電視、無重力花園、夢境車站、棉花糖星球、回憶走廊、夢幻電話亭、天空門扉、玻璃雲海、柔焦城市、漂浮書頁、糖果月亮、夢境百貨、無盡夏日'],
    ['journal', 'retro', '電子手帳', 0, '#C9A57B', 'washi,paper,ticket', 'grid,lines,grain,dots', 'square,dashed,ring', 'none,petals,leaves', 'iansui', 'klee', 'bar', 'soft', 'ticket', 'mint', 'tick', 'stamp,clip,flower,star',
      '拼貼日記、活頁筆記、奶油手帳、旅行手帳、復古郵票、紙膠帶世界、貼紙收藏、少女日記、方格筆記、花卉手帳、便條紙牆、手繪日曆、剪報手冊、標本筆記、心情簿、手寫信件、透明活頁、牛皮紙袋、照片拼貼、收藏紀事'],
    ['showa', 'retro', '昭和平成復古', 0, '#E2543A', 'paper,enamel,ticket', 'stripes,dots,gingham,flowers', 'double,ring,dashed', 'none,sparkle,petals', 'huninn', 'decol', 'bar', 'soft', 'vinyl', 'berry', 'tick', 'cherry,star,flower,record',
      '昭和喫茶、奶油蘇打、復古商店街、平成少女、舊電視機、復古電話、懷舊磁帶、昭和海報、復古玩具屋、日式麵包店、夏日祭典、舊式郵筒、復古電車、昭和旅館、懷舊唱片、平成貼紙機、街角書店、童年相冊、復古冰果室、懷舊百貨'],
    ['korean', 'retro', '韓系雜誌', 0, '#C9A9A6', 'paper,frost,flat', 'grain,none,lines,grid', 'none,ring,square', 'none', 'serif', 'serif', 'bar', 'soft', 'ticket', 'mint', 'tick', 'flower,heart',
      '奶油白、燕麥拿鐵、莫蘭迪粉、灰藍雜誌、極簡生活、首爾日記、韓系攝影棚、透明香水、極簡衣櫥、柔霧灰、奶茶色系、時尚型錄、黑白排版、清透肌理、紙質雜誌、極簡花束、米白公寓、法式韓系、柔灰玻璃、藝術編輯部'],
    ['oriental', 'retro', '東方古典', 0, '#B22222', 'paper,washi,gold', 'auspice,seigaiha,inkwash,grain', 'double,ring,gem', 'petals,none,fireflies', 'wenkai', 'cactus', 'bar', 'soft', 'ticket', 'mint', 'chime', 'auspice,plum,bamboo,fan',
      '水墨江南、青花瓷、月下竹林、山水卷軸、浮生錄、紅牆金瓦、古典書院、墨色蘭花、白玉雕花、青玉竹簡、古風信箋、敦煌飛天風、煙雨樓閣、梅花雪景、金絲刺繡、古典茶室、碧色荷塘、山間雲霧、古琴詩篇、桃源物語'],
    ['wafu', 'retro', '日式和風', 0, '#C8102E', 'washi,paper,gold', 'seigaiha,asanoha,sakura,grain', 'ring,double,flower', 'petals,none,fireflies', 'klee', 'kurenaido', 'bar', 'soft', 'ticket', 'berry', 'chime', 'sakura,fan,crane,wave',
      '櫻花日記、紫藤花下、和紙信箋、青海波、金魚祭典、夏日風鈴、抹茶茶室、神社御守、白狐物語、楓葉庭院、日式花火、浮世風景、麻葉紋樣、和傘雨夜、紙燈籠、雪夜溫泉、竹林月光、古典和服、折紙鶴、四季和歌'],
    ['ccd', 'retro', 'CCD 底片攝影', 0, '#E8A56E', 'film,polaroid,paper', 'grain,film,none,scan', 'square,ring,none', 'none,sparkle', 'sans', 'sans', 'bar', 'soft', 'cassette', 'mint', 'tick', 'camera,film,star',
      'CCD日記、拍立得牆、暖色底片、冷色底片、復古閃光、顆粒相冊、日期浮印、雙重曝光、漏光照片、黑白膠片、一次性相機、拍貼機、日系過曝、港風攝影、夏日底片、紫色偏光、復古取景框、沖洗暗房、攝影聯絡表、時光影集'],
    ['weirdcore', 'fun', '怪核', 0, '#9AE66E', 'window,pixel,flat', 'checker,scan,grid,grain', 'pixel,square,none', 'none,stars', 'sans', 'dot', 'bar', 'square', 'cassette', 'pixel', 'blip', 'eye,cursor,cloud,star',
      'ERROR 404、異常夢境、無人走廊、失真電視、復古故障、迷失房間、空白車站、未知訊號、破碎時鐘、異色天空、循環樓梯、異常花園、午夜商場、失落錄影帶、錯位像素、無人教室、靜默畫面、數位噪點、未知資料夾、迷宮電波'],
    ['circus', 'fun', '馬戲團', 0, '#D7263D', 'ticket,enamel,gold', 'stripes,argyle,stars,confetti', 'double,star,ring', 'confetti,sparkle,none', 'huninn', 'decol', 'float', 'pill', 'vinyl', 'berry', 'pop', 'star,balloon,ticket,crown',
      '午夜馬戲團、旋轉木馬、糖果小丑、紅白帳篷、菱格劇場、復古遊樂園、星光舞台、玩具劇院、魔術帽、古典木偶、歡樂票券、彩色氣球、紙牌魔術、黑白劇場、金色摩天輪、幻想遊行、童話門票、紫色幕布、月夜嘉年華、夢幻表演廳'],
    ['music', 'fun', '音樂音遊', 1, '#7C83FD', 'glass,neon,velvet', 'notes,lines,stars,scan', 'neon,ring,double', 'notes,sparkle,none', 'goround', 'zenmaru', 'float', 'pill', 'vinyl', 'moon', 'blip', 'note,record,headphone,star',
      '唱片收藏、磁帶播放器、初音水色、電子音符、音樂頻譜、音遊街機、鋼琴黑白鍵、爵士酒紅風、復古迪斯可、City Pop、搖滾海報、古典樂譜、耳機世界、音樂工作室、電子合成器、演唱會燈海、音符糖果、音樂星球、節奏方塊、獨立音樂誌'],
    ['idol', 'fun', '偶像應援', 0, '#FF7FC2', 'sticker,jelly,glass', 'stars,hearts,holo,confetti', 'star,halo,ring', 'sparkle,hearts,confetti', 'huninn', 'hachi', 'float', 'pill', 'cd', 'berry', 'pop', 'star,heart,wand,crown',
      '星途小卡、粉色應援棒、舞台星光、偶像相冊、應援手幅、銀色舞台、練習生日記、專輯收藏、打歌舞台、演唱會票根、粉絲信箱、團體合照、小卡展示冊、夢幻回歸、星光攝影棚、應援花牆、舞台燈光、粉絲俱樂部、偶像雜誌、星光紀念館'],
    ['glass', 'season', '液態玻璃', 0, '#9ED8FF', 'glass,frost,jelly', 'holo,bubbles,none,grain', 'halo,ring,neon', 'none,bubbles,sparkle', 'sans', 'zenmaru', 'float', 'pill', 'cd', 'y2k', 'chime', 'drop,bubble,star',
      '透明水晶、冰霜玻璃、液態白銀、粉色玻璃、水色玻璃、幻彩折射、磨砂白霧、透明氣泡、琉璃花瓣、玻璃星球、露珠薄膜、深色玻璃、香檳玻璃、紫晶折射、奶油玻璃、雨滴視窗、水光流體、虹彩薄膜、透明花園、極光玻璃'],
    ['jewel', 'season', '珠寶水晶', 0, '#9966CC', 'gem,gold,glass', 'facets,stars,dots,holo', 'gem,double,halo', 'sparkle,none,stars', 'serif', 'decol', 'bar', 'soft', 'cd', 'moon', 'chime', 'gem,pearl,crown,star',
      '珍珠貝母、粉晶、紫水晶、月光石、海藍寶石、翡翠玉石、紅寶石、藍寶石、鑽石微光、黑曜石、琥珀、蛋白石、祖母綠、黃水晶、薔薇石英、拉長石、白玉、石榴石、銀色珠寶、夢幻寶石盒'],
    ['fabric', 'season', '布料工藝', 0, '#D9A0A0', 'stitch,lace,velvet', 'knit,gingham,lace,dots', 'dashed,lace,ring', 'none,petals', 'huninn', 'klee', 'bar', 'pill', 'ticket', 'berry', 'pop', 'button,bow,heart,bear',
      '白色蕾絲、粉色緞面、黑色絲絨、牛仔布、刺繡花園、毛絨小熊、羊羔絨、針織毛衣、亞麻布、格紋棉布、宮廷織錦、珍珠縫線、布料拼貼、皮革手帳、荷葉裙襬、透明薄紗、奶油毛毯、羽毛織物、蝴蝶結緞帶、手工布偶'],
    ['seasons', 'season', '四季物語', 0, '#8FD18B', 'paper,washi,frost', 'flowers,sakura,leaves,snow', 'flower,ring,dashed', 'petals,leaves,snow', 'iansui', 'klee', 'float', 'pill', 'ticket', 'mint', 'chime', 'flower,sun,leaf,snow',
      '初春花園、櫻花春日、春雨信箋、春日野餐、青芽森林、初夏汽水、海邊盛夏、夏日蟬鳴、夏夜星空、清涼水色、秋日楓葉、栗子咖啡、金色銀杏、秋雨窗邊、南瓜秋日、初雪日記、冬日圍巾、雪夜小屋、冰晶森林、暖冬奶茶'],
    ['festival', 'season', '節日限定', 0, '#E63946', 'paper,ticket,enamel', 'confetti,stars,dots,stripes', 'star,double,ring', 'confetti,sparkle,snow', 'huninn', 'decol', 'float', 'pill', 'vinyl', 'berry', 'pop', 'star,gift,heart,lantern',
      '新年煙火、春節紅金、元宵燈籠、情人節巧克力、白色情人節、復活節兔兔、兒童節糖果、愚人節馬戲、端午香囊、七夕星河、中秋月兔、萬聖南瓜、幽靈糖果、聖誕雪夜、聖誕薑餅、平安夜燭光、生日派對、入坑紀念日、周年收藏、跨年倒數'],
    ['minimal', 'season', '極簡主義', 0, '#3F4247', 'flat,paper,frost', 'none,grid,lines,dots', 'none,ring,square', 'none', 'sans', 'serif', 'bar', 'soft', 'ticket', 'mint', 'tick', '',
      '純白主義、純黑主義、奶油極簡、黑白幾何、灰階設計、無印風格、單色薄荷、單色水藍、單色粉紅、單色淡紫、極簡線條、日式留白、透明排版、瑞士平面設計風、極簡文字、現代畫廊、石墨灰、象牙白、柔和中性色、無邊界畫布']
  ].map(function (a) {
    return { id: a[0], g: a[1], n: a[2], dark: !!a[3], base: a[4], mats: a[5].split(','), pats: a[6].split(','), frs: a[7].split(','), fxs: a[8].split(','),
      font: a[9], display: a[10], nav: a[11], btn: a[12], music: a[13], tpl: a[14], sound: a[15], motifs: a[16] ? a[16].split(',') : [], names: a[17].split('、') };
  });
  var BY = {}; SERIES.forEach(function (s) { BY[s.id] = s; });

  // ---------- 關鍵字 → 顏色（長的先比對） ----------
  var KC = {};
  ('白色情人節:#F8F5F2,情人節巧克力:#5C3A21,瑞士平面設計:#E63946,數位寶貝:#FFB23F,薔薇石英:#F4B6C2,文藝復興:#8E5A3A,維多利亞:#5C2A3E,人工智慧:#5AD0FF,網際網路:#4D7CFE,旋轉木馬:#F7B7D2,紙膠帶:#F6C1C1,' +
   '棉花糖:#F9C7E3,黑天鵝:#121018,黑曜石:#15131C,黑蝴蝶:#1B1620,藍寶石:#2F5DB8,香檳金:#E8CF9E,洛可可:#F2D7DF,羊皮紙:#EBDDBE,博物學:#6E7F55,新藝術:#7A9A6B,印象派:#9DC3E6,馬賽克:#2F8FB0,巴洛克:#8C6A2F,翻蓋機:#FF8FC8,' +
   '留言板:#FFE08A,瀏覽器:#4285F4,資料夾:#F2C14E,聊天室:#7AC7FF,公告欄:#C8A25A,部落格:#E5794B,貼紙牆:#FF9F43,咖啡館:#8B5A3C,商業街:#FF3FA4,天際線:#7B5CFF,資料流:#3DA9FC,冒險者:#C08552,水族館:#3FA9F5,甜點屋:#FFB3C7,' +
   '遊樂場:#FF7F50,寵物屋:#FFB86B,實驗室:#EEF3F8,太空艙:#C7D2E0,資料中心:#2F80ED,控制台:#38BDF8,觀測站:#334155,身份卡:#60A5FA,無重力:#BFDBFE,四葉草:#4CAF6A,乾燥花:#C9A27E,向日葵:#FFC93C,薰衣草:#A88BEB,烘焙坊:#E7A977,' +
   '小確幸:#FFC6A5,海玻璃:#9ED8C8,玻璃鞋:#CFE9FF,獨角獸:#F5C6FF,電話亭:#E55B5B,便條紙:#FFF3A3,牛皮紙:#C9A57B,商店街:#E9B44C,麵包店:#E7B46A,冰果室:#7FD8C3,攝影棚:#F2EFEA,編輯部:#D7CCC8,青花瓷:#1F4E9C,青海波:#2E5C8A,' +
   '紙燈籠:#F28C28,拍立得:#F5F5F0,一次性:#F2C14E,拍貼機:#FF8FC8,取景框:#3A3A3A,聯絡表:#EDE7DD,錄影帶:#3A3A3A,馬戲團:#D7263D,摩天輪:#E9B44C,嘉年華:#FF6B6B,表演廳:#7A1C3E,合成器:#8B5CF6,應援棒:#FF7FC2,練習生:#9AA5FF,' +
   '俱樂部:#C77DFF,紀念館:#E5C3A6,紫水晶:#9966CC,月光石:#DDE6F5,祖母綠:#1E8C5A,黃水晶:#F2C14E,拉長石:#5B7C99,石榴石:#7B1E2C,蛋白石:#E8E2F5,羊羔絨:#F3EBDD,平安夜:#1D3557,紀念日:#E5C3A6,象牙白:#F6F1E7,中性色:#D6CFC4,' +
   '草莓:#FF6F91,牛奶:#FFF4EE,薄荷:#7FD8B6,小熊:#C8956A,蜜桃:#FFAB91,貓咪:#E8B37A,雲朵:#DCEBFF,兔兔:#FFC8D8,焦糖:#C8803E,布丁:#F2C14E,藍莓:#5B6CD9,優格:#F3EEFF,櫻桃:#E0315A,奶昔:#FFC9D9,香草:#F6E7B6,甜心:#FF7FAE,奶油:#FBEBC2,' +
   '小狗:#E2B98A,糖果:#FF8AC5,蜂蜜:#F2AE30,蘇打:#7FD3FF,茶會:#C9A27E,蛋糕:#FFC4D3,海鹽:#9FD5EE,奶蓋:#FFF3E0,葡萄:#8B5FCF,果凍:#B28CFF,抹茶:#86B16E,雪糕:#E4F3FF,布偶:#EFD9DF,甜夢:#D7B8FF,信箱:#FF8F8F,' +
   '黑粉:#FF7EB6,深紅:#9B1B30,暗紫:#5B2C83,黑白:#E8E8EE,午夜:#1B1640,病莓:#C73866,黑色:#16121A,蕾絲:#F6E9EE,破碎:#D94F78,心形:#FF5C8A,銀色:#C3C8D4,鎖鏈:#A7ADBA,暗夜:#14112A,紫色:#8E5BD6,薔薇:#B3245A,黑貓:#2A2230,粉色:#FF9EC4,荊棘:#5E2A3D,' +
   '灰色:#9A9AA6,人偶:#E9D4DA,暗黑:#1A1418,甜點:#F7B7C5,黑莓:#4B2346,兔耳:#FFC8D8,暗紅:#7A1628,絲絨:#6E1630,夜色:#1A1C3A,糖霜:#FBE4F0,量產:#FFB8CF,珍珠:#F3ECE8,白桃:#FFD3C8,香水:#F6B8D8,洋裝:#F8CFDC,信紙:#FDF1E6,玫瑰:#D94D74,' +
   '蜜糖:#F7C66B,裙擺:#F4BFD2,戀色:#FF8FA9,緞帶:#F59BB8,柔粉:#F7C8D7,相冊:#EED9C4,白色:#FFFFFF,花束:#F39CB6,奶白:#FFF8EE,櫻粉:#FFC2D1,緞面:#F2C6D6,衣櫥:#E8CFDA,花園:#9CCB8A,水色:#8FD3FF,透明:#EAF4FF,羽翼:#F5F8FF,電子:#7AB8FF,' +
   '天堂:#EAF2FF,白羽:#FAFBFF,信號:#86C8FF,藍色:#4C8DFF,聖歌:#DCE6FF,雲端:#D6E8FF,郵箱:#9FC7FF,天使:#E9F1FF,電波:#9AD0FF,羽毛:#F2F5FF,病房:#EEF6FA,泡泡:#BFE6FF,天國:#F1F6FF,水晶:#CDE7FF,翅膀:#F3F6FF,冰藍:#A8DCFF,心跳:#FF8FB1,' +
   '掌機:#B8C6FF,青空:#8EC8FF,祈願:#FFE9A8,夢境:#D9C8FF,玻璃:#DDEEFF,羽衣:#E8F0FF,藍白:#CFE4FF,星球:#8FA5FF,天空:#9ACBFF,彩虹:#FF6FB5,糖紙:#FF9FCB,繽紛:#FF8A5B,髮夾:#FF7EB3,塗鴉:#FFCF3F,彩色:#5CC9FF,塑膠:#FF6FAE,霓虹:#FF3FD8,' +
   '貼紙:#FFB13F,原宿:#FF5FA2,街頭:#FFCC33,積木:#3FA9F5,玩具:#FFC23F,串珠:#B07CFF,星星:#FFD23F,髮飾:#FF8FC8,螢光:#C6FF3F,手帳:#F3E2C2,電話:#FF7A9A,馬卡龍:#FFB7D5,樂園:#FF9F45,毛球:#FFB0D0,童話:#C9A7FF,百寶箱:#FFC14D,' +
   '魔杖:#FF9AD5,月亮:#FFE38A,魔法:#B98CFF,結界:#9F8CFF,星光:#FFE18A,契約:#C89BFF,寶石:#7E6CFF,筆記:#EADFC8,銀河:#5A4FCF,寶盒:#F5C36B,魔女:#6B4C9A,學院:#5B4636,星願:#FFE5A0,胸針:#E8B4FF,咒語:#A77BFF,使魔:#8E7CC3,紫晶:#9B6BFF,' +
   '櫻花:#FFB7CB,法杖:#F59FD0,鐘塔:#C2A878,古堡:#3A1F2E,教堂:#2B2340,祭典:#E2543A,王冠:#D4AF37,棺木:#2E2226,古董:#8C6E54,燭台:#E8C26A,夜鴉:#1E1B26,書房:#5A3E2B,幽庭:#2F3B30,馬車:#3A2A22,幕布:#8A1C2C,拱窗:#3B2F4A,' +
   '城堡:#6D5BA8,暗金:#B08D3C,雕花:#C9A45C,月蝕:#3A2A3F,鐘樓:#4A3B32,畫廊:#3A3036,金色:#D9B24A,宮殿:#E8D3A8,王妃:#E79AB5,舞會:#E7C6DA,宮廷:#E8CFA0,白金:#E6E2D6,皇家:#3E3A8C,茶室:#C29A6B,油畫:#9A6B3F,絲綢:#E9D5C2,窗簾:#C77A8E,' +
   '象牙:#F4ECDC,浮雕:#E6DACA,信箋:#F6EAD8,天鵝:#F7F7FB,白瓷:#F7F8FB,茶杯:#E9D8C4,扇面:#E7B9A2,淡紫:#D6C6F2,法式:#EED7D3,豎琴:#D8B65A,春日:#FFD1DC,古典:#7A5C4A,愛麗絲:#8EC5FF,懷錶:#C9A45C,女僕:#2D2D3A,森林:#4E8A5A,圍裙:#F8F4F0,' +
   '復古:#C8875A,格紋:#D96C7C,娃娃屋:#F2C4D0,下午茶:#E8C5A0,圖書館:#4A3426,牛津:#5C1F2A,秋日:#C8743B,文學:#6B4F3A,深棕:#5A3A26,皮革:#7A4B2A,制服:#2E3A5C,墨水:#1F2A44,古籍:#8A6B48,哲學:#4F4A44,咖啡:#6F4E37,拉丁文:#7D6A54,' +
   '黃銅:#B58B3C,書籤:#A6623B,冬日:#C9D6E3,校舍:#9C6B4E,深綠:#2E4A3A,書櫃:#5B3E2A,木質:#A7774F,課桌:#A27850,裝飾藝術:#1E3A3A,水彩:#B9D8F0,金箔:#D4AF37,浮世:#2E4A6B,畫框:#B08D57,鉛筆:#7A7A7A,素描:#EDEDED,彩鉛:#F2A7B8,' +
   '手稿:#E8DCC4,壁畫:#C68B59,版畫:#2D4A3A,植物:#6C9A5B,海報:#E2543A,拼貼:#E9A23B,抽象:#3D5AFE,幾何:#222222,陶瓷:#2E6DB4,彩繪:#E27D60,金紋:#C9A040,樂譜:#F5EFE2,印刷:#D94F3A,畫室:#C9B79C,博物館:#7A6A58,千禧:#C9CFE0,' +
   '幻銀:#D7DCE8,手機:#B8D8FF,鐳射:#B9A6FF,蝴蝶:#9BC8FF,金屬:#B9C1CF,愛心:#FF6FA8,牛仔:#4A6FA5,幻彩:#C3A6FF,雜誌:#F06BA8,珠寶:#E7A6D8,耳機:#7FD1FF,鍵盤:#B5A8FF,粉藍:#A8C8FF,流體:#C8D3E6,數碼:#7ED6C6,墨鏡:#2B2B33,' +
   '未來:#9FE8FF,平成:#FF9EC4,網路:#4A6CF7,首頁:#3D5AFE,撥號:#59C17A,桌面:#3A8FB7,寵物:#FFB0C8,論壇:#5C7CFA,HTML:#E44D26,游標:#4A6CF7,信封:#F4D6A0,虛擬:#8E7CFF,回憶:#E8C8A8,草地:#7BC96F,水泡:#9EE3FF,自然:#6CC26A,' +
   '藍天:#7CC4FF,水族:#43B3E0,螢幕:#8FD7FF,地球:#3FA7E0,翠綠:#3CC57A,水滴:#77D2FF,海豚:#5AB8E8,花朵:#FF9FC8,視窗:#A7DBFF,清新:#9CE6C8,瀑布:#7FD0F0,蔚藍:#2F9BE8,海灣:#2F8FC8,液態:#B8E6FF,草坪:#8ED36F,氣泡:#BDEBFF,' +
   '白雲:#F2F8FF,系統:#8CB4D9,葉片:#6FC77C,城市:#7FA6C9,藍綠:#3CC9B8,球體:#5BC0EB,陽光:#FFD45C,新霓:#FF3FD8,雨夜:#1C2A4A,都市:#4B3C8C,全息:#7DF9FF,名片:#B26BFF,居民:#5EE7FF,電車:#FF5F8F,義體:#9AA5B1,工坊:#FF8A3D,' +
   '終端:#38FF9C,街機:#FF3F7F,招牌:#FF4FD8,公寓:#6A5ACD,機械:#A0AEC0,實境:#B388FF,星港:#4FC3F7,量子:#64FFDA,像素:#FFD86B,RPG:#7FB069,農場:#8CC152,房間:#F2C6A0,8Bit:#FF5F5F,16Bit:#6C8CFF,旅館:#C8A06B,花店:#FF8FAB,' +
   '商店:#3FC5A8,存檔:#4FD1C5,人生:#FF9F68,投影:#7DF9FF,奈米:#9FD8FF,晶體:#A8C5FF,心臟:#FF4F6D,星際:#6366F1,通訊:#22D3EE,晶片:#10B981,光纖:#A78BFA,光學:#C4B5FD,折射:#A5F3FC,導航:#3B82F6,晶格:#818CF8,機體:#E2E8F0,' +
   '來信:#E9DCC0,百合:#FFFFFF,蕨類:#5E8C61,標本:#CDBB9A,苔蘚:#6B8F3C,小屋:#A47551,綠色:#4CAF50,溫室:#A8D8B9,雛菊:#FFF3B0,草原:#9BD36A,藤蔓:#5B8A4A,雨後:#7FA7A0,晨露:#BFE8E0,橄欖:#8A9A5B,蘑菇:#D9534F,小徑:#B08968,' +
   '山間:#6E8B74,木屋:#9C6B47,花圃:#F29CB6,圖鑑:#C9B48A,郵局:#D9534F,午後:#F2C48D,雨日:#9DB4C0,麵包:#E8B96A,晴天:#FFD45C,陽台:#B8E0D2,棉被:#F5EFE6,暖光:#FFC98B,睡前:#5C6B9C,陶器:#C98B62,檸檬:#FFE45C,汽水:#8FE3FF,' +
   '盆栽:#7CB66C,晨光:#FFD9A0,書桌:#B48660,野餐:#E86A6A,冰箱:#BFE3F2,毛衣:#D9A0A0,廚房:#F7F3EC,深海:#0B2545,水母:#B8A9FF,魚缸:#7FD8F5,珊瑚:#FF7F6E,貝殼:#F6D7C3,海底:#0E3B5C,鯨魚:#3E6FB0,潮汐:#5FA8D3,發光:#7DF9FF,' +
   '海邊:#8FD1F0,海藻:#3F7F5F,海洋:#2F7FC1,月光:#FFF2B3,海岸:#7FB8D8,占卜:#6B4EAA,流星:#FFD86B,星雲:#9B5DE5,行星:#5B7CFA,宇宙:#1B1F4B,漂流:#7A8CC9,土星:#E8C27A,星辰:#FFE38A,月球:#C9CEDB,基地:#5A6782,星座:#C8B6FF,' +
   '黑洞:#0B0B12,彗星:#BFD7FF,極光:#63E6BE,月相:#F5E6A8,星空:#1E2A6B,妖精:#B8F2C8,秘境:#5FA88F,王國:#E6A157,精靈:#9DE0C8,樹洞:#8B6B4A,花田:#F7B8D2,樹屋:#9C7A54,湖中:#5FA8D3,泉水:#7FD3E8,白鹿:#F3EDE4,花瓣:#FFB3C6,' +
   '幻想:#C3A6FF,物語:#E8C8A8,夢核:#FFC8E8,漂浮:#CFE3FF,樓梯:#F1E3D3,泳池:#7FD8F5,童年:#FFD6A5,電視:#9AA5B1,車站:#D9CFC1,走廊:#E8E0D0,門扉:#F5E6CF,雲海:#E6F0FF,柔焦:#F3E3F0,書頁:#F5EBDC,百貨:#F4B6C2,夏日:#7FD1F0,' +
   '無盡:#BDE0FE,活頁:#EFE6D6,旅行:#7FB2D8,郵票:#D9534F,少女:#FFB6CF,方格:#EDEFF3,花卉:#F29CB6,手繪:#E9D9B9,日曆:#E86A6A,剪報:#D8CFC0,心情:#FFB3A7,手寫:#E8DCC8,照片:#E5DED3,紀事:#D6C4A8,昭和:#E2543A,喫茶:#7A4A2E,' +
   '電視機:#8A9A8B,磁帶:#C9A26B,郵筒:#D7263D,唱片:#2B2B2B,書店:#8C6A4F,燕麥:#E7D9C3,拿鐵:#C8A27E,莫蘭迪:#C9A9A6,灰藍:#8FA3B8,極簡:#EDEDED,首爾:#E6D5C3,柔霧:#D9D4CF,奶茶:#D2B48C,型錄:#E9E4DC,清透:#EAF2F5,肌理:#E8DFD5,' +
   '紙質:#F1EBE1,米白:#F5F0E6,水墨:#2B2B2B,江南:#7AA5A0,竹林:#5E8C61,山水:#6E8B85,卷軸:#E6D5B8,浮生:#B79A7A,紅牆:#B22222,金瓦:#D4A537,書院:#8B5A2B,墨色:#1E1E1E,蘭花:#B48EAD,白玉:#F3F1EA,青玉:#7FB8A4,竹簡:#C9B27C,' +
   '古風:#C9A27E,敦煌:#C8793A,飛天:#E8B48A,煙雨:#9FB3B8,樓閣:#8E5B3E,梅花:#E35D85,雪景:#F2F6FA,金絲:#D4AF37,刺繡:#C24A68,碧色:#3FA57A,荷塘:#5DAF8A,雲霧:#DCE3E8,古琴:#6E4B3A,詩篇:#E8DCC4,桃源:#F5A5B8,紫藤:#B392F0,' +
   '和紙:#F3EBDD,金魚:#F25C54,風鈴:#8FD8F0,神社:#C8102E,御守:#E25B7B,白狐:#F7F3EE,楓葉:#D9532B,庭院:#7D9D72,花火:#FF4D6D,麻葉:#3D6B5A,和傘:#C8102E,溫泉:#D8E8F0,和服:#8E2D5A,紙鶴:#F4A6B8,和歌:#D9C7A7,底片:#C8A27E,' +
   '暖色:#E8A56E,冷色:#7FA7C9,閃光:#FFF4D6,顆粒:#BFB6A8,浮印:#FF8A3D,曝光:#F3E9DC,漏光:#FF9966,膠片:#2B2B2B,過曝:#FFF8F0,港風:#B5443A,偏光:#B58CFF,暗房:#7A1F1F,影集:#C9B79C,ERROR:#FF3B3B,異常:#9AE66E,失真:#6EE7F9,' +
   '故障:#FF2E88,迷失:#A3A3C2,空白:#F2F2F2,未知:#7A7A8C,訊號:#7CFF6B,時鐘:#E0C068,異色:#B4FF5A,循環:#C9B6FF,商場:#F2B5D4,錯位:#FF5CA8,教室:#B9C7A8,靜默:#D8D8D8,噪點:#9E9E9E,迷宮:#7A6CFF,小丑:#FF5F5F,紅白:#D7263D,' +
   '帳篷:#E63946,菱格:#D7263D,劇場:#8A1C2C,遊樂園:#FF8FAB,舞台:#9B5DE5,魔術帽:#1E1E28,木偶:#B5835A,票券:#F2C14E,氣球:#FF6F91,紙牌:#C1121F,遊行:#FF9F1C,門票:#F4D35E,初音:#39C5BB,音符:#7FD1FF,頻譜:#5EEAD4,音遊:#FF4FD8,' +
   '鋼琴:#2A2A30,爵士:#7B1E2C,迪斯可:#C77DFF,City Pop:#FF8FAB,搖滾:#E63946,工作室:#3A3A4A,燈海:#FFD166,節奏:#00D1FF,獨立:#E9C46A,音樂:#7C83FD,星途:#FFD6E8,偶像:#FF9ACB,應援:#FF7FC2,手幅:#FFB3D9,專輯:#B8C0FF,打歌:#FF5FA2,' +
   '票根:#F6C177,粉絲:#FF8FB8,團體:#A0C4FF,小卡:#FFC8DD,回歸:#CDB4DB,花牆:#FFAFCC,燈光:#FFE066,冰霜:#DDF3FF,白銀:#D9DEE7,磨砂:#EEF1F5,白霧:#F4F6F8,琉璃:#5FB8E8,露珠:#CFF3FF,薄膜:#E0D7FF,深色:#1C1F2B,香檳:#EAD7B0,' +
   '雨滴:#AFCFE6,水光:#BDEBFF,虹彩:#D6B8FF,貝母:#F1E6EE,粉晶:#F6C1D0,海藍:#6EC6E8,翡翠:#2E8B57,玉石:#8FBC8F,紅寶石:#C41E3A,鑽石:#EAF6FF,琥珀:#E69B2F,牛仔布:#3B5B8C,毛絨:#E8C9A8,針織:#D9A0A0,亞麻:#D8CFC0,棉布:#F2E8DA,' +
   '織錦:#9B2335,縫線:#C9B8A8,布料:#E2C9B5,荷葉:#F7DDE6,薄紗:#F5EEF8,毛毯:#F3E5CC,織物:#E9E1D6,初春:#BFE3A8,春雨:#B7D3E0,青芽:#8FD18B,初夏:#9EE6E0,盛夏:#2FA7E8,蟬鳴:#7CB518,夏夜:#1F2A5C,清涼:#9FE5F5,栗子:#8B5A2B,' +
   '銀杏:#F2C230,秋雨:#8C9A9E,南瓜:#F28C28,初雪:#EEF6FB,圍巾:#C8553D,雪夜:#1E2A44,冰晶:#CFEFFF,暖冬:#E9C9A8,新年:#E63946,煙火:#FF4D6D,春節:#D62828,紅金:#D4A537,元宵:#F77F00,燈籠:#E63946,復活節:#F7D6E0,兒童節:#FFB703,' +
   '愚人節:#8ECAE6,端午:#4F7942,香囊:#C1121F,七夕:#6C63FF,星河:#3D348B,中秋:#F4C95D,月兔:#F3EFE0,萬聖:#F28C28,幽靈:#E9E4F2,聖誕:#C1272D,薑餅:#B7773D,燭光:#FFB547,生日:#FF8FAB,派對:#FFB703,入坑:#FF7EB6,周年:#D4AF37,' +
   '跨年:#5A4FCF,倒數:#FFD166,純白:#FFFFFF,純黑:#0E0E10,灰階:#9E9E9E,無印:#E8E1D7,線條:#333333,留白:#FAFAF7,排版:#EDEDED,文字:#222222,現代:#DADADA,石墨:#3F4247,畫布:#FBFAF7,熊:#C8956A,貓:#E8B37A,兔:#FFC8D8,雲:#DCEBFF,' +
   '夜:#1A1C3A,月:#FFE38A,星:#FFD23F,花:#F7A8C8,櫻:#FFC2D1,雪:#F2F8FF,雨:#9DB4C0,森:#4E8A5A,海:#2F7FC1,茶:#C9A27E,金:#D4AF37,銀:#C3C8D4,紅:#D7263D,藍:#3D6BFF,綠:#4CAF50,粉:#FFB6D2,紫:#8B5CF6,灰:#9CA3AF').split(',').forEach(function (p) {
    var i = p.lastIndexOf(':'); KC[p.slice(0, i)] = p.slice(i + 1);
  });
  var KC_KEYS = Object.keys(KC).sort(function (a, b) { return b.length - a.length; });

  var DARK_W = ['黑', '暗', '夜', '午夜', '深海', '深色', '墨', '黑洞', '宇宙', '星空', '暗房', '終端', '棺木', '教堂', '祭典', '幕布', '古堡', '雨夜', '女僕'];
  var LIGHT_W = ['白', '奶', '雪', '雲', '透明', '晨', '晴', '珍珠', '象牙', '米白', '粉', '櫻', '過曝', '留白', '純白', '天使', '天空', '青空', '陽光', '冰霜'];

  // 名字 → 圖案
  var KM = [['熊', 'bear'], ['貓', 'cat'], ['狐', 'cat'], ['兔', 'rabbit'], ['狗', 'dog'], ['草莓', 'strawberry'], ['櫻桃', 'cherry'], ['莓', 'strawberry'], ['蝴蝶結', 'bow'], ['緞帶', 'bow'], ['蝴蝶', 'butterfly'], ['心', 'heart'], ['愛', 'heart'],
    ['星', 'star'], ['月', 'moon'], ['薔薇', 'rose'], ['玫瑰', 'rose'], ['櫻', 'sakura'], ['梅', 'plum'], ['花', 'flower'], ['雛菊', 'flower'], ['百合', 'flower'], ['葉', 'leaf'], ['森', 'leaf'], ['蕨', 'leaf'], ['藤', 'leaf'], ['草', 'leaf'], ['四葉草', 'clover'],
    ['蘑菇', 'mushroom'], ['雲', 'cloud'], ['泡', 'bubble'], ['水滴', 'drop'], ['雨', 'drop'], ['露', 'drop'], ['王冠', 'crown'], ['宮', 'crown'], ['皇', 'crown'], ['寶石', 'gem'], ['晶', 'gem'], ['鑽', 'gem'], ['玉', 'gem'], ['珍珠', 'pearl'], ['貝', 'shell'],
    ['羽', 'wing'], ['翅', 'wing'], ['天使', 'halo'], ['聖誕', 'tree'], ['聖', 'cross'], ['十字', 'cross'], ['鎖', 'chain'], ['音符', 'note'], ['音樂', 'note'], ['音遊', 'note'], ['樂譜', 'note'], ['爵士', 'note'], ['鋼琴', 'note'], ['合成器', 'note'], ['唱片', 'record'], ['CD', 'record'], ['迪斯可', 'record'], ['磁帶', 'cassette'], ['卡帶', 'cassette'], ['耳機', 'headphone'], ['相機', 'camera'], ['底片', 'film'], ['膠片', 'film'], ['金魚', 'fish'], ['門票', 'ticket'], ['花火', 'sparkle'], ['煙火', 'sparkle'], ['信號', 'bolt'], ['電波', 'bolt'],
    ['拍', 'camera'], ['像素', 'pixheart'], ['Bit', 'pixheart'], ['雪', 'snow'], ['冰', 'snow'], ['楓', 'maple'], ['銀杏', 'maple'], ['秋', 'maple'], ['南瓜', 'pumpkin'], ['幽靈', 'ghost'], ['聖誕', 'tree'], ['燈籠', 'lantern'], ['燭', 'candle'], ['魚', 'fish'], ['鯨', 'whale'],
    ['水母', 'jelly'], ['海豚', 'fish'], ['行星', 'planet'], ['土星', 'planet'], ['星球', 'planet'], ['彗星', 'comet'], ['流星', 'comet'], ['咖啡', 'cup'], ['茶', 'cup'], ['書', 'book'], ['信', 'envelope'], ['郵', 'stamp'], ['禮', 'gift'], ['派對', 'gift'], ['生日', 'gift'],
    ['竹', 'bamboo'], ['扇', 'fan'], ['鶴', 'crane'], ['波', 'wave'], ['祥', 'auspice'], ['太陽', 'sun'], ['陽', 'sun'], ['向日葵', 'sun'], ['氣球', 'balloon'], ['票', 'ticket'], ['魔杖', 'wand'], ['法杖', 'wand'], ['應援棒', 'wand'], ['晶片', 'chip'], ['電', 'bolt'], ['游標', 'cursor'],
    ['眼', 'eye'], ['門', 'door'], ['鍵盤', 'pixheart'], ['掌機', 'pixheart'], ['金幣', 'coin'], ['硬幣', 'coin'], ['鈕', 'button'], ['布偶', 'bear'], ['人偶', 'bow'], ['巧克力', 'heart'], ['糖', 'candy'], ['蛋糕', 'cake'], ['甜點', 'cake'], ['布丁', 'cake'], ['麵包', 'cake']];
  var KP = [['菱格', 'argyle'], ['格紋', 'gingham'], ['格', 'gingham'], ['條紋', 'stripes'], ['紅白', 'stripes'], ['帳篷', 'stripes'], ['方格', 'grid'], ['活頁', 'lines'], ['筆記', 'lines'], ['信紙', 'lines'], ['信箋', 'lines'], ['線條', 'lines'], ['青海波', 'seigaiha'], ['波', 'waves'],
    ['麻葉', 'asanoha'], ['點', 'dots'], ['星', 'stars'], ['宇宙', 'stars'], ['銀河', 'stars'], ['心', 'hearts'], ['櫻', 'sakura'], ['花瓣', 'sakura'], ['雪', 'snow'], ['雨', 'rain'], ['泡', 'bubbles'], ['水母', 'bubbles'], ['雲', 'clouds'], ['蕾絲', 'lace'], ['荷葉', 'lace'],
    ['底片', 'film'], ['膠片', 'film'], ['影集', 'film'], ['樂譜', 'notes'], ['音符', 'notes'], ['唱片', 'notes'], ['像素', 'checker'], ['Bit', 'checker'], ['資料', 'circuit'], ['晶片', 'circuit'], ['晶格', 'hex'], ['網', 'grid'], ['故障', 'scan'], ['噪點', 'grain'], ['失真', 'scan'],
    ['顆粒', 'grain'], ['馬賽克', 'mosaic'], ['幾何', 'geo'], ['葉', 'leaves'], ['森', 'leaves'], ['蕨', 'leaves'], ['草', 'leaves'], ['四葉草', 'clover'], ['花', 'flowers'], ['彩虹', 'confetti'], ['繽紛', 'confetti'], ['派對', 'confetti'], ['煙火', 'confetti'], ['極光', 'holo'], ['幻彩', 'holo'],
    ['虹彩', 'holo'], ['全息', 'holo'], ['鐳射', 'holo'], ['水墨', 'inkwash'], ['山水', 'inkwash'], ['煙雨', 'inkwash'], ['雲霧', 'inkwash'], ['祥', 'auspice'], ['和紙', 'grain'], ['羊皮紙', 'grain'], ['牛皮紙', 'grain'], ['針織', 'knit'], ['毛衣', 'knit'], ['寶石', 'facets'], ['晶', 'facets']];
  var KMAT = [['金魚', ''], ['金幣', 'enamel'], ['玻璃', 'glass'], ['水晶', 'glass'], ['透明', 'frost'], ['磨砂', 'frost'], ['霧', 'frost'], ['蕾絲', 'lace'], ['像素', 'pixel'], ['Bit', 'pixel'], ['金屬', 'chrome'], ['銀', 'chrome'], ['絲絨', 'velvet'], ['緞', 'satin'], ['絲綢', 'satin'], ['果凍', 'jelly'],
    ['琺瑯', 'enamel'], ['底片', 'film'], ['膠片', 'film'], ['拍立得', 'polaroid'], ['票', 'ticket'], ['和紙', 'washi'], ['紙膠帶', 'washi'], ['羊皮紙', 'parchment'], ['皮革', 'leather'], ['霓虹', 'neon'], ['寶石', 'gem'], ['鑽石', 'gem'], ['金', 'gold'], ['珍珠', 'pearl'],
    ['刺繡', 'stitch'], ['縫', 'stitch'], ['針織', 'stitch'], ['毛', 'stitch'], ['視窗', 'window'], ['瀏覽器', 'window'], ['資料夾', 'window'], ['貼紙', 'sticker']];
  var KFX = [['雪', 'snow'], ['冰晶', 'snow'], ['櫻', 'petals'], ['花瓣', 'petals'], ['梅', 'petals'], ['楓', 'leaves'], ['銀杏', 'leaves'], ['落葉', 'leaves'], ['秋', 'leaves'], ['泡', 'bubbles'], ['水母', 'bubbles'], ['海', 'bubbles'], ['雨', 'rain'], ['星', 'stars'], ['銀河', 'stars'],
    ['流星', 'stars'], ['音符', 'notes'], ['音樂', 'notes'], ['樂譜', 'notes'], ['唱片', 'notes'], ['心', 'hearts'], ['愛', 'hearts'], ['煙火', 'confetti'], ['花火', 'confetti'], ['派對', 'confetti'], ['彩虹', 'confetti'], ['螢', 'fireflies'], ['燭', 'fireflies'], ['燈', 'fireflies'], ['魔法', 'sparkle'], ['寶石', 'sparkle'], ['鑽', 'sparkle']];

  // ---------- 字體 ----------
  var FONTS = {
    sans: { n: '系統黑體', f: '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif', g: '' },
    huninn: { n: '粉圓體', f: '"Huninn","PingFang TC","Noto Sans TC",sans-serif', g: 'Huninn' },
    iansui: { n: '芫荽手寫', f: '"Iansui","Huninn","PingFang TC",serif', g: 'Iansui' },
    serif: { n: '思源宋體', f: '"Noto Serif TC","Songti TC",serif', g: 'Noto Serif TC:wght@400;600' },
    wenkai: { n: '霞鶩文楷', f: '"LXGW WenKai TC","Kaiti TC",serif', g: 'LXGW WenKai TC' },
    cactus: { n: '仙人掌明體', f: '"Cactus Classical Serif","Noto Serif TC",serif', g: 'Cactus Classical Serif' },
    goround: { n: '昭源甜圓體', f: '"Chiron GoRound TC","Huninn","PingFang TC",sans-serif', g: 'Chiron GoRound TC' },
    dot: { n: '像素字', f: '"DotGothic16","PingFang TC",monospace', g: 'DotGothic16' },
    klee: { n: '鉛筆手寫', f: '"Klee One","Iansui",serif', g: 'Klee One:wght@400;600' },
    zenmaru: { n: '丸ゴシック', f: '"Zen Maru Gothic","Huninn",sans-serif', g: 'Zen Maru Gothic:wght@500;700' },
    hachi: { n: 'はちまるポップ', f: '"Hachi Maru Pop","Huninn",cursive', g: 'Hachi Maru Pop' },
    decol: { n: '解星デコール', f: '"Kaisei Decol","Noto Serif TC",serif', g: 'Kaisei Decol:wght@500;700' },
    kurenaido: { n: 'くれない堂', f: '"Zen Kurenaido","Iansui",serif', g: 'Zen Kurenaido' }
  };
  function fontHref(id) { var f = FONTS[id]; return f && f.g ? 'https://fonts.googleapis.com/css2?family=' + f.g.replace(/ /g, '+') + '&display=swap' : ''; }

  var MATERIALS = { paper: '紙卡', sticker: '貼紙', jelly: '果凍', lace: '蕾絲', velvet: '絲絨', satin: '緞面', pearl: '珍珠', frost: '霧面', glass: '液態玻璃', enamel: '琺瑯', gold: '金框', parchment: '羊皮紙',
    leather: '皮革', chrome: '鉻銀', window: '復古視窗', pixel: '像素', neon: '霓虹', washi: '和紙膠帶', stitch: '縫線', film: '底片框', polaroid: '拍立得', ticket: '票券', gem: '寶石切面', flat: '極簡平面' };
  var FRAMES = { ring: '圓環', double: '雙圈', dashed: '縫線', lace: '蕾絲', star: '星星', halo: '光環', pixel: '像素', flower: '花圈', gem: '寶石', neon: '霓虹', square: '相片', none: '不加框' };
  var FX = { none: '不加特效', sparkle: '閃光', hearts: '愛心', stars: '星光', snow: '飄雪', petals: '花瓣', leaves: '落葉', bubbles: '泡泡', rain: '細雨', notes: '音符', confetti: '彩紙', fireflies: '螢火' };
  var NAVS = { bar: '底部分頁列', float: '懸浮膠囊', pixel: '像素方塊' };
  var BTNS = { pill: '膠囊', soft: '圓角', square: '方角', pixel: '像素' };
  var MUSIC = { ticket: '票根', vinyl: '黑膠', cassette: '卡帶', cd: 'CD' };

  // ---------- 小工具 ----------
  function hx(h) { var m = /^#?([0-9a-f]{6})$/i.exec(String(h || '')); var n = m ? parseInt(m[1], 16) : 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function toHex(c) { return '#' + c.map(function (v) { return ('0' + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2); }).join('').toUpperCase(); }
  function mix(a, b, t) { var x = hx(a), y = hx(b); return toHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]); }
  function lum(h) { var c = hx(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function rgba(h, a) { var c = hx(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function hsl2hex(h, s, l) { s /= 100; l /= 100; var k = function (n) { return (n + h / 30) % 12; }, a = s * Math.min(l, 1 - l), f = function (n) { return l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); }; return toHex([f(0) * 255, f(8) * 255, f(4) * 255]); }
  function hueOf(h) { var c = hx(h).map(function (v) { return v / 255; }), mx = Math.max.apply(null, c), mn = Math.min.apply(null, c), d = mx - mn; if (!d) return 0; var r = c[0], g = c[1], b = c[2], hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (hh * 60 + 360) % 360; }
  function satOf(h) { var c = hx(h).map(function (v) { return v / 255; }), mx = Math.max.apply(null, c), mn = Math.min.apply(null, c), l = (mx + mn) / 2; return mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)); }
  function seed(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return function () { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; }; }
  function has(name, list) { for (var i = 0; i < list.length; i++) if (name.indexOf(list[i]) >= 0) return true; return false; }
  /** 名字裡出現的關鍵字 → 對應值，依出現位置排序；長的關鍵字先比對並「吃掉」那段字（「金魚」不會再被當成「金」） */
  function allMap(name, map) {
    var sorted = map.map(function (m, i) { return [m[0], m[1], i]; }).sort(function (a, b) { return b[0].length - a[0].length || a[2] - b[2]; });
    var used = name, hits = [];
    sorted.forEach(function (m) {
      var i = used.indexOf(m[0]);
      if (i < 0) return;
      hits.push({ i: i, v: m[1] });
      used = used.slice(0, i) + '\u0000'.repeat(m[0].length) + used.slice(i + m[0].length);
    });
    var out = [];
    hits.sort(function (a, b) { return a.i - b.i; }).forEach(function (h) { if (h.v && out.indexOf(h.v) < 0) out.push(h.v); });
    return out;
  }
  /** 名字裡的顏色關鍵字（長的先比對），依出現位置排序：[{k, c, i}] */
  function colorKeys(name) {
    var out = [], used = name;
    KC_KEYS.forEach(function (k) { var i = used.indexOf(k); if (i >= 0) { out.push({ k: k, i: i, c: KC[k] }); used = used.slice(0, i) + '\u0000'.repeat(k.length) + used.slice(i + k.length); } });
    return out.sort(function (a, b) { return a.i - b.i; });
  }
  /** 同一系列裡重複出現兩次以上的字（像「像素」「魔法」）是系列的共同字，主色改看名字裡比較特別的那個字 */
  var FREQ = {};
  function seriesFreq(s) {
    if (FREQ[s.id]) return FREQ[s.id];
    var f = {};
    s.names.forEach(function (n) { colorKeys(n).forEach(function (x) { f[x.k] = (f[x.k] || 0) + 1; }); });
    return (FREQ[s.id] = f);
  }
  function colorsIn(name, s) {
    var f = s ? seriesFreq(s) : {};
    return colorKeys(name).map(function (x, j) { return { c: x.c, o: (f[x.k] >= 2 ? 100 : 0) + j }; })
      .sort(function (a, b) { return a.o - b.o; }).map(function (x) { return x.c; });
  }
  function jitter(hex, deg, dl) { var c = hx(hex).map(function (v) { return v / 255; }), mx = Math.max.apply(null, c), mn = Math.min.apply(null, c), l = (mx + mn) / 2; return hsl2hex((hueOf(hex) + deg + 360) % 360, Math.round(satOf(hex) * 100), Math.max(4, Math.min(96, l * 100 + (dl || 0)))); }
  // 深色主題的底色色相（名字裡沒有深色字的時候用）
  var NIGHT = { jirai: 318, gothic: 342, academia: 28, cyber: 262, pixel: 236, space: 232, music: 248, oriental: 8, wafu: 220 };

  // ---------- 圖案（24×24） ----------
  var MOTIF = {
    heart: 'M12 20.5C5.5 16 2.5 12.6 2.5 8.9 2.5 6 4.8 3.8 7.5 3.8c1.9 0 3.5 1 4.5 2.6 1-1.6 2.6-2.6 4.5-2.6 2.7 0 5 2.2 5 5.1 0 3.7-3 7.1-9.5 11.6z',
    star: 'M12 2.8l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.6 6.6 19.5l1.1-6.1-4.5-4.2 6.1-.8z',
    sparkle: 'M12 2c.8 4.6 2.7 6.9 7.5 8-4.8 1.1-6.7 3.4-7.5 8-.8-4.6-2.7-6.9-7.5-8 4.8-1.1 6.7-3.4 7.5-8z',
    bow: 'M12 10.5c-2-3.5-6.6-5.6-8.6-4-1.6 1.3-1.2 6.3 1 7.5 2.2 1.2 5.3.2 7.6-1.5 2.3 1.7 5.4 2.7 7.6 1.5 2.2-1.2 2.6-6.2 1-7.5-2-1.6-6.6.5-8.6 4zM10.6 13.4l-2.4 6.8 2.6-1.4 1.2 2.6 1.2-2.6 2.6 1.4-2.4-6.8z',
    moon: 'M14.5 3a8.8 8.8 0 1 0 6.5 13.6A7.2 7.2 0 0 1 14.5 3z',
    cloud: 'M7 18.5a4.5 4.5 0 0 1-.7-8.9A6 6 0 0 1 17.6 8a4.3 4.3 0 0 1 .4 8.6 2.3 2.3 0 0 1-.6 1.9z',
    flower: 'M12 9.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6zM12 2.5c1.8 0 3 1.7 2.6 4.2 2.2-1.2 4.4-.8 5 .9.6 1.8-.8 3.2-3.2 4.4 2.4 1.2 3.8 2.6 3.2 4.4-.6 1.7-2.8 2.1-5 .9.4 2.5-.8 4.2-2.6 4.2s-3-1.7-2.6-4.2c-2.2 1.2-4.4.8-5-.9-.6-1.8.8-3.2 3.2-4.4C5.2 10.8 3.8 9.4 4.4 7.6c.6-1.7 2.8-2.1 5-.9C9 4.2 10.2 2.5 12 2.5z',
    sakura: 'M12 3c1.2 1.5 1.7 3 1.3 4.6 1.6-.9 3.4-.9 5 0 .2 1.9-.6 3.5-2.2 4.5 1.7.6 2.8 2 3.1 3.9-1.6 1-3.4 1.1-5 .2.3 1.8-.4 3.4-2 4.6-1.6-1.2-2.3-2.8-2-4.6-1.6.9-3.4.8-5-.2.3-1.9 1.4-3.3 3.1-3.9C6.7 11.1 5.9 9.5 6.1 7.6c1.6-.9 3.4-.9 5 0C10.7 6 11.2 4.5 12 3z',
    plum: 'M12 4.2a2.6 2.6 0 0 1 2.4 3.6 2.6 2.6 0 0 1 2.7 4.2 2.6 2.6 0 0 1-1.1 4.7 2.6 2.6 0 0 1-4 1.6 2.6 2.6 0 0 1-4-1.6A2.6 2.6 0 0 1 6.9 12a2.6 2.6 0 0 1 2.7-4.2A2.6 2.6 0 0 1 12 4.2z',
    leaf: 'M4 20c0-9 5.5-15 16-16-1 10.5-7 16-16 16zM4 20l9-9',
    clover: 'M12 11.5c-3.5-1-4.5-6-1.3-6.8C12 4.3 12 6 12 6s0-1.7 1.3-1.3c3.2.8 2.2 5.8-1.3 6.8zm.5.5c1-3.5 6-4.5 6.8-1.3.4 1.3-1.3 1.3-1.3 1.3s1.7 0 1.3 1.3c-.8 3.2-5.8 2.2-6.8-1.3zm-.5.5c3.5 1 4.5 6 1.3 6.8C12 19.7 12 18 12 18s0 1.7-1.3 1.3c-3.2-.8-2.2-5.8 1.3-6.8zM11.5 12c-1 3.5-6 4.5-6.8 1.3C4.3 12 6 12 6 12s-1.7 0-1.3-1.3c.8-3.2 5.8-2.2 6.8 1.3z',
    mushroom: 'M3 11.5C3 6.8 7 3.5 12 3.5s9 3.3 9 8c0 .8-.7 1.5-1.5 1.5h-15C3.7 13 3 12.3 3 11.5zM9.2 13h5.6l.7 5.8a2 2 0 0 1-2 2.2h-3a2 2 0 0 1-2-2.2z',
    bubble: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zm-3.5 4a3.5 3.5 0 0 0-2 2.6',
    drop: 'M12 3s6.5 7.1 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10.1 12 3 12 3z',
    crown: 'M3 8l4.5 3.5L12 4.5l4.5 7L21 8l-2 10.5H5zM5 20.5h14',
    gem: 'M6.5 4h11L21 9l-9 11L3 9zM3 9h18M9 4l-1.5 5L12 20l4.5-11L15 4',
    pearl: 'M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-2.8 3.3a3.5 3.5 0 0 0-2 2.8',
    shell: 'M12 4c5 0 8.5 4.3 8.5 9.2L12 20.5 3.5 13.2C3.5 8.3 7 4 12 4zM12 4v16.5M7.5 6.2l4.5 14.3M16.5 6.2L12 20.5',
    wing: 'M3 17c3.5 0 8-1.5 10-5 1.5-2.8 4.5-5 8-5-1 5-3.5 8.8-7.5 10.5C10 19.2 6 19 3 17zM7 15.5c2.5-.3 5-1.5 6.5-3.2M10 17.2c2.2-.6 4.3-2 5.6-3.8',
    halo: 'M12 4.5c5 0 9 1.6 9 3.5s-4 3.5-9 3.5S3 10 3 8s4-3.5 9-3.5zM12 6.5c-3.3 0-6 .7-6 1.5s2.7 1.5 6 1.5 6-.7 6-1.5-2.7-1.5-6-1.5zM9 14l3 7 3-7',
    cross: 'M10 2.5h4v6h6v4h-6v9h-4v-9H4v-4h6z',
    chain: 'M8.5 13.5l-2 2a3.5 3.5 0 0 1-5-5l2-2a3.5 3.5 0 0 1 5 0M15.5 10.5l2-2a3.5 3.5 0 0 1 5 5l-2 2a3.5 3.5 0 0 1-5 0M8.5 15.5l7-7',
    note: 'M9 18.5V5.5l11-2.5v13M9 18.5a3 3 0 1 1-3-3 3 3 0 0 1 3 3zm11-2.5a3 3 0 1 1-3-3 3 3 0 0 1 3 3z',
    record: 'M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19zm0 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM12 5.5A6.5 6.5 0 0 0 5.5 12',
    cassette: 'M3 6h18v12H3zM6.5 9.5h11v4h-11zM8.5 11.5h.01M15.5 11.5h.01M7 18l1.5-2.5h7L17 18',
    headphone: 'M4 15v-3a8 8 0 0 1 16 0v3M4 15h3v5H5a1 1 0 0 1-1-1zM20 15h-3v5h2a1 1 0 0 0 1-1z',
    camera: 'M3.5 8h4l1.5-2.5h6L16.5 8h4v11h-17zM12 10.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z',
    film: 'M4 3h16v18H4zM8 3v18M16 3v18M4 7h4M4 11h4M4 15h4M16 7h4M16 11h4M16 15h4',
    pixheart: 'M5 6h4v2h2v2h2V8h2V6h4v2h2v5h-2v2h-2v2h-2v2h-2v2h-2v-2H9v-2H7v-2H5v-2H3V8h2z',
    snow: 'M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6M9.5 4l2.5 2.5L14.5 4M9.5 20l2.5-2.5 2.5 2.5',
    maple: 'M12 2.5l1.6 4 3-1.2-.6 3.6 3.8-.4-2.2 3.2 2.9 1.6-4.1 1.3.6 2.6-3.6-1.4-.4 6.2h-1l-.4-6.2-3.6 1.4.6-2.6-4.1-1.3 2.9-1.6-2.2-3.2 3.8.4-.6-3.6 3 1.2z',
    pumpkin: 'M12 6.5c-1-1.8-.3-3.5 1.5-4M12 6.5c4.5-1.5 8.5 1.5 8.5 6.5s-4 7.5-8.5 7.5-8.5-2.5-8.5-7.5 4-8 8.5-6.5zM12 6.5c-2 1.8-2.5 5.5-2.5 7.5s.5 5.2 2.5 6.5c2-1.3 2.5-4.5 2.5-6.5s-.5-5.7-2.5-7.5z',
    ghost: 'M5 21V11a7 7 0 0 1 14 0v10l-2.3-1.8L14.3 21 12 19.2 9.7 21l-2.4-1.8zM9.5 11h.01M14.5 11h.01',
    tree: 'M12 2.5l5 6h-2.5l4.5 5.5h-3l4 5H4l4-5H5l4.5-5.5H7zM11 19h2v3h-2z',
    lantern: 'M9 3.5h6M10 3.5v1.5M14 3.5v1.5M6 10c0-3 2.7-5 6-5s6 2 6 5v3c0 3-2.7 5-6 5s-6-2-6-5zM9.5 18.5h5l-.5 2h-4zM12 5v13',
    candle: 'M12 2.5c1.2 1.6 1.6 2.8 0 4.2-1.6-1.4-1.2-2.6 0-4.2zM9.5 8h5v13.5h-5z',
    fish: 'M3 12c3-4.5 8-5.5 12-3l4.5-3v12L15 15c-4 2.5-9 1.5-12-3zM8.5 11h.01',
    whale: 'M2.5 13c0-4 4.5-6.5 9.5-6.5 4.6 0 8.5 2.3 8.5 6.8 0 .7.8 0 1.5-.8-.2 2.6-1.7 4-3.8 4H8.5C5 16.5 2.5 15.3 2.5 13zM10 3.5c.3 1.3 0 2.3-.8 3M7.5 11h.01',
    jelly: 'M4 11a8 7 0 0 1 16 0zM6 11c0 3-1.5 5-1 8M10 11c0 3.5-1 6 0 9.5M14 11c0 3.5 1 6 0 9.5M18 11c0 3 1.5 5 1 8',
    planet: 'M12 6a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM2.5 15c-.8-1.8 3-4.5 8.6-6.3 5.6-1.8 10.2-2 11-.3.4.9-.4 2-2.1 3.2',
    comet: 'M15.5 3.5a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM11.5 11.5L2.5 21.5M10 8.5L4.5 14M14 12.5l-5 5.5',
    cup: 'M4.5 8h12v7a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM16.5 10H18a2.5 2.5 0 0 1 0 5h-1.5M8 3c-.8 1 .8 2 0 3M12 3c-.8 1 .8 2 0 3',
    book: 'M4 4.5h6.5A2.5 2.5 0 0 1 13 7v13.5a2 2 0 0 0-2-2H4zM20 4.5h-6.5A2.5 2.5 0 0 0 11 7',
    envelope: 'M3 5.5h18v13H3zM3 6l9 7 9-7',
    stamp: 'M5 3h14v18H5zM8 7h8v7H8zM8 17h8M3.5 5.5h1M3.5 9h1M3.5 12.5h1M3.5 16h1M19.5 5.5h1M19.5 9h1M19.5 12.5h1M19.5 16h1',
    gift: 'M4 9h16v4H4zM5.5 13h13v8h-13zM12 9v12M12 9c-1.5-3.5-6-4-6-1.5S10 9 12 9zm0 0c1.5-3.5 6-4 6-1.5S14 9 12 9z',
    bamboo: 'M10 2.5v19M14 2.5v19M10 8h4M10 14.5h4M14 6c2-1.5 4.5-1.8 6-1-1 1.7-3.5 2.5-6 2.3M10 12c-2-1.5-4.5-1.8-6-1 1 1.7 3.5 2.5 6 2.3',
    fan: 'M12 20L3 9.5C5.5 6 8.6 4.2 12 4.2S18.5 6 21 9.5zM12 20L8 5M12 20l4-15M12 20V4.2',
    crane: 'M2.5 12.5L11 10l2-6 1.5 6 7 2.5-7.5 1.5L12 20l-1.5-6z',
    wave: 'M2.5 15c2.5 0 2.5-3 5-3s2.5 3 5 3 2.5-3 5-3 2.5 3 4 3M2.5 9.5c2.5 0 2.5-3 5-3s2.5 3 5 3 2.5-3 5-3 2.5 3 4 3',
    auspice: 'M6 15.5a3 3 0 0 1 0-6 3.5 3.5 0 0 1 6.5-1.5 3 3 0 1 1 3.5 4.5h2a2 2 0 1 1-2 2.5H7.5M9 12.5a1.5 1.5 0 1 0 0-3',
    sun: 'M12 7.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8',
    balloon: 'M12 3a6 6 0 0 1 6 6.5c0 3.8-3 7-6 7s-6-3.2-6-7A6 6 0 0 1 12 3zM11 16.5l1 1.5 1-1.5M12 18c-1 1.5 1 2.5 0 4',
    ticket: 'M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14.5 7v10',
    wand: 'M4 20L15 9M15.5 2.5l1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1z',
    chip: 'M7 7h10v10H7zM10 3.5V7M14 3.5V7M10 17v3.5M14 17v3.5M3.5 10H7M3.5 14H7M17 10h3.5M17 14h3.5',
    bolt: 'M13.5 2.5L5 13.5h6l-1 8 8.5-11H12.5z',
    cursor: 'M5 3l13 8-6 1.5L15 20l-2.5 1-3-7.5L5 18z',
    eye: 'M2.5 12C5 7.5 8.3 5.5 12 5.5s7 2 9.5 6.5c-2.5 4.5-5.8 6.5-9.5 6.5s-7-2-9.5-6.5zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
    door: 'M6 21V5a2.5 2.5 0 0 1 2.5-2.5h7A2.5 2.5 0 0 1 18 5v16zM3.5 21h17M14.5 12h.01',
    coin: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM12 7v10M9.5 9.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4',
    button: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM10 10.5h.01M14 10.5h.01M10 14h.01M14 14h.01',
    bear: 'M6.5 4a2.5 2.5 0 0 1 2.4 1.8 9 9 0 0 1 6.2 0A2.5 2.5 0 1 1 18.6 8 7.5 7.5 0 1 1 5.4 8 2.5 2.5 0 0 1 6.5 4zM9.5 12h.01M14.5 12h.01M10.5 15.5c1 .8 2 .8 3 0',
    cat: 'M4 3.5l4 4a9 9 0 0 1 8 0l4-4V13a8 7.5 0 0 1-16 0zM9 12.5h.01M15 12.5h.01M11 15.5c.6.5 1.4.5 2 0',
    rabbit: 'M8.5 2.5c1.5 0 2 2.5 2 6.5a6.5 6.5 0 1 1-1 0C8 6 7 2.5 8.5 2.5zm7 0c1.5 0 .5 3.5-1 6.5 0-4 .5-6.5 1-6.5zM10 14.5h.01M14 14.5h.01',
    dog: 'M4 6.5C4 4.5 6 3.5 7.5 5l1 1.5a8 8 0 0 1 7 0l1-1.5C18 3.5 20 4.5 20 6.5V10a8 7.5 0 0 1-16 0zM9.5 11h.01M14.5 11h.01M12 13.5v2',
    strawberry: 'M12 7c4.5 0 7.5 2 7.5 5 0 4.5-4.5 8.5-7.5 8.5S4.5 16.5 4.5 12c0-3 3-5 7.5-5zM12 7l-3-3.5L12 5l3-1.5zM9 11h.01M12 13h.01M15 11h.01M10.5 16h.01M13.5 16h.01',
    cherry: 'M8 14.5a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm8.5-1.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM8 14.5C9 9 12 5 18 3M16.5 13C16 9 17 5 18 3',
    candy: 'M8 8.5a5 5 0 0 1 8 0 5 5 0 0 1 0 7 5 5 0 0 1-8 0 5 5 0 0 1 0-7zM8 8.5L4.5 6l.5 4.5M16 15.5l3.5 2.5-.5-4.5',
    cake: 'M4 12h16v8H4zM6 12V9h12v3M12 9V6M11 3.5c-1 1.2.8 2 1 2.5.2-.5 2-1.3 1-2.5M4 15.5c2 1.5 4 0 6 0s4 1.5 6 0 4-1.5 4 0',
    butterfly: 'M12 7v13M12 9C10 4 4 2.5 3.5 6c-.4 3 2.5 5.5 6 5.5-3.5 1-5 3.5-3.5 5.5 1.7 2.2 5-1 6-4m0-4c2-5 8-6.5 8.5-3 .4 3-2.5 5.5-6 5.5 3.5 1 5 3.5 3.5 5.5-1.7 2.2-5-1-6-4',
    rose: 'M12 4.5c3.6 0 6.5 2.6 6.5 6 0 3.6-2.9 6.5-6.5 6.5s-6.5-2.9-6.5-6.5c0-3.4 2.9-6 6.5-6zM12 8c1.6 0 2.6 1.1 2.4 2.5-.3 1.6-2 2.6-3.6 2-1.3-.5-1.6-2-.6-2.8M8.5 17.5L6 21.5M15.5 17.5l2.5 4M7.5 19.5c-1.8-.2-3-1.3-3.5-3 1.8 0 3.1.9 3.5 3zM16.5 19.5c1.8-.2 3-1.3 3.5-3-1.8 0-3.1.9-3.5 3z',
    clip: 'M15.5 7.5v8a3.5 3.5 0 0 1-7 0V6a2.5 2.5 0 0 1 5 0v9a1 1 0 0 1-2 0V8'
  };
  var MOTIF_N = { heart: '愛心', star: '星星', sparkle: '閃光', bow: '蝴蝶結', moon: '月亮', cloud: '雲朵', flower: '花朵', sakura: '櫻花', plum: '梅花', leaf: '葉子', clover: '四葉草', mushroom: '蘑菇', bubble: '泡泡',
    drop: '水滴', crown: '王冠', gem: '寶石', pearl: '珍珠', shell: '貝殼', wing: '羽翼', halo: '光環', cross: '十字', chain: '鎖鏈', note: '音符', record: '唱片', cassette: '卡帶', headphone: '耳機', camera: '相機',
    film: '底片', pixheart: '像素心', snow: '雪花', maple: '楓葉', pumpkin: '南瓜', ghost: '幽靈', tree: '聖誕樹', lantern: '燈籠', candle: '燭光', fish: '小魚', whale: '鯨魚', jelly: '水母', planet: '行星', comet: '彗星',
    cup: '茶杯', book: '書本', envelope: '信封', stamp: '郵票', gift: '禮物', bamboo: '竹子', fan: '扇子', crane: '紙鶴', wave: '波浪', auspice: '祥雲', sun: '太陽', balloon: '氣球', ticket: '票券', wand: '魔杖',
    chip: '晶片', bolt: '閃電', cursor: '游標', eye: '眼睛', door: '門', coin: '硬幣', button: '鈕扣', bear: '小熊', cat: '貓咪', rabbit: '兔兔', dog: '小狗', strawberry: '草莓', cherry: '櫻桃', candy: '糖果', cake: '蛋糕', butterfly: '蝴蝶', rose: '玫瑰', clip: '迴紋針' };
  var STROKE = { leaf: 1, chain: 1, note: 1, cassette: 1, headphone: 1, camera: 1, film: 1, snow: 1, lantern: 1, book: 1, envelope: 1, stamp: 1, gift: 1, bamboo: 1, wave: 1, sun: 1, ticket: 1, wand: 1, chip: 1, door: 1, coin: 1, button: 1, wing: 1, halo: 1, gem: 1, crown: 1, shell: 1, fan: 1, comet: 1, cup: 1, record: 1, bubble: 1, pearl: 1, planet: 1, jelly: 1, cake: 1, auspice: 1, balloon: 1, cherry: 1, candy: 1, eye: 1, butterfly: 1, pumpkin: 1, ghost: 1, bear: 1, cat: 1, rabbit: 1, dog: 1, strawberry: 1, mushroom: 1, rose: 1, clip: 1 };
  function motifSvg(id, color, size, extra) {
    var d = MOTIF[id]; if (!d) return '';
    var s = size || 24, line = STROKE[id];
    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" aria-hidden="true"' + (extra || '') + '><path d="' + d + '" ' + (line ? 'fill="' + rgba(color, 0.22) + '" stroke="' + color + '" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"' : 'fill="' + color + '"') + '/></svg>';
  }

  // ---------- 背景紋樣 ----------
  function svgUrl(svg) { return 'url("data:image/svg+xml,' + encodeURIComponent(svg).replace(/'/g, '%27') + '")'; }
  function tile(w, h, body) { return svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '">' + body + '</svg>'); }
  function mpat(id, c, a, size) { var d = MOTIF[id]; if (!d) return null; var s = size || 44, k = (s * 0.36) / 24; return { img: tile(s, s, '<g transform="translate(' + (s * 0.12) + ' ' + (s * 0.12) + ') scale(' + k + ')"><path d="' + d + '" fill="' + rgba(c, a) + '"/></g><g transform="translate(' + (s * 0.6) + ' ' + (s * 0.56) + ') scale(' + (k * 0.7) + ')"><path d="' + d + '" fill="' + rgba(c, a * 0.8) + '"/></g>'), size: s + 'px ' + s + 'px' }; }
  var PATTERNS = {
    none: { n: '純色', f: function () { return { img: 'none', size: 'auto' }; } },
    dots: { n: '圓點', f: function (c, a) { return { img: 'radial-gradient(circle,' + rgba(c, a) + ' 0 2.4px,transparent 3px),radial-gradient(circle,' + rgba(c, a * 0.7) + ' 0 1.6px,transparent 2.2px)', size: '22px 22px,22px 22px', pos: '0 0,11px 11px' }; } },
    grid: { n: '方格', f: function (c, a) { return { img: 'linear-gradient(' + rgba(c, a) + ' 1px,transparent 1px),linear-gradient(90deg,' + rgba(c, a) + ' 1px,transparent 1px)', size: '22px 22px,22px 22px' }; } },
    lines: { n: '橫線', f: function (c, a) { return { img: 'linear-gradient(' + rgba(c, a) + ' 1px,transparent 1px)', size: '100% 28px' }; } },
    gingham: { n: '格紋', f: function (c, a) { return { img: 'linear-gradient(90deg,' + rgba(c, a) + ' 50%,transparent 50%),linear-gradient(' + rgba(c, a) + ' 50%,transparent 50%)', size: '26px 26px,26px 26px' }; } },
    argyle: { n: '菱格', f: function (c, a) { return { img: tile(36, 36, '<path d="M18 0L36 18 18 36 0 18z" fill="' + rgba(c, a) + '"/><path d="M0 0L36 36M36 0L0 36" stroke="' + rgba(c, a * 1.4) + '" stroke-width="1" stroke-dasharray="3 3"/>'), size: '36px 36px' }; } },
    stripes: { n: '條紋', f: function (c, a) { return { img: 'repeating-linear-gradient(90deg,' + rgba(c, a) + ' 0 10px,transparent 10px 24px)', size: 'auto' }; } },
    checker: { n: '像素格', f: function (c, a) { return { img: 'conic-gradient(' + rgba(c, a) + ' 25%,transparent 0 50%,' + rgba(c, a) + ' 0 75%,transparent 0)', size: '16px 16px' }; } },
    hearts: { n: '愛心', f: function (c, a) { return mpat('heart', c, a, 46); } },
    stars: { n: '星星', f: function (c, a) { return { img: tile(70, 70, '<path d="M14 6l1.6 3.6 3.9.5-2.9 2.7.7 3.9L14 14.8l-3.3 1.9.7-3.9-2.9-2.7 3.9-.5z" fill="' + rgba(c, a * 1.3) + '"/><circle cx="48" cy="22" r="1.6" fill="' + rgba(c, a * 1.6) + '"/><circle cx="30" cy="50" r="1.1" fill="' + rgba(c, a * 1.6) + '"/><path d="M56 46l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" fill="' + rgba(c, a * 1.4) + '"/>'), size: '70px 70px' }; } },
    sakura: { n: '櫻花', f: function (c, a) { return mpat('sakura', c, a, 52); } },
    snow: { n: '雪花', f: function (c, a) { return { img: tile(48, 48, '<g stroke="' + rgba(c, a * 1.6) + '" stroke-width="1.2" stroke-linecap="round"><path d="M12 6v12M6.8 9l10.4 6M6.8 15l10.4-6"/></g><circle cx="36" cy="34" r="2" fill="' + rgba(c, a * 1.4) + '"/>'), size: '48px 48px' }; } },
    rain: { n: '細雨', f: function (c, a) { return { img: 'repeating-linear-gradient(100deg,transparent 0 18px,' + rgba(c, a) + ' 18px 19px)', size: 'auto' }; } },
    bubbles: { n: '泡泡', f: function (c, a) { return { img: tile(64, 64, '<circle cx="16" cy="18" r="9" fill="none" stroke="' + rgba(c, a * 1.5) + '" stroke-width="1.4"/><circle cx="46" cy="42" r="5" fill="none" stroke="' + rgba(c, a * 1.5) + '" stroke-width="1.2"/><circle cx="13" cy="15" r="2" fill="' + rgba('#FFFFFF', 0.5) + '"/>'), size: '64px 64px' }; } },
    clouds: { n: '雲朵', f: function (c, a) { return mpat('cloud', c, a, 60); } },
    lace: { n: '蕾絲', f: function (c, a) { return { img: tile(28, 20, '<path d="M0 0a7 7 0 0 0 14 0 7 7 0 0 0 14 0" fill="none" stroke="' + rgba(c, a * 1.6) + '" stroke-width="1.2"/><circle cx="7" cy="2" r="1.4" fill="' + rgba(c, a * 1.6) + '"/><circle cx="21" cy="2" r="1.4" fill="' + rgba(c, a * 1.6) + '"/>'), size: '28px 20px' }; } },
    film: { n: '底片孔', f: function (c, a) { return { img: tile(40, 24, '<rect x="4" y="5" width="12" height="9" rx="2" fill="' + rgba(c, a * 1.4) + '"/><rect x="24" y="5" width="12" height="9" rx="2" fill="' + rgba(c, a * 1.4) + '"/>'), size: '40px 24px' }; } },
    notes: { n: '音符', f: function (c, a) { return mpat('note', c, a * 1.2, 56); } },
    circuit: { n: '電路', f: function (c, a) { return { img: tile(60, 60, '<path d="M0 15h20l10 10h30M15 0v10l10 10v40M45 60V40l-8-8" fill="none" stroke="' + rgba(c, a * 1.5) + '" stroke-width="1.2"/><circle cx="30" cy="25" r="2.2" fill="' + rgba(c, a * 2) + '"/><circle cx="37" cy="32" r="2" fill="' + rgba(c, a * 2) + '"/>'), size: '60px 60px' }; } },
    hex: { n: '六角', f: function (c, a) { return { img: tile(42, 48, '<path d="M21 2l18 10v24L21 46 3 36V12z" fill="none" stroke="' + rgba(c, a * 1.4) + '" stroke-width="1"/>'), size: '42px 48px' }; } },
    scan: { n: '掃描線', f: function (c, a) { return { img: 'repeating-linear-gradient(0deg,' + rgba(c, a) + ' 0 1px,transparent 1px 4px)', size: 'auto' }; } },
    grain: { n: '紙紋', f: function (c, a) { return { img: svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 ' + (hx(c)[0] / 255).toFixed(2) + ' 0 0 0 0 ' + (hx(c)[1] / 255).toFixed(2) + ' 0 0 0 0 ' + (hx(c)[2] / 255).toFixed(2) + ' 0 0 0 ' + (a * 2.6).toFixed(2) + ' 0"/></filter><rect width="160" height="160" filter="url(#n)"/></svg>'), size: '160px 160px' }; } },
    mosaic: { n: '馬賽克', f: function (c, a) { return { img: tile(40, 40, '<rect width="20" height="20" fill="' + rgba(c, a) + '"/><rect x="20" y="20" width="20" height="20" fill="' + rgba(c, a * 0.6) + '"/><rect x="20" width="20" height="20" fill="' + rgba(c, a * 0.3) + '"/>'), size: '40px 40px' }; } },
    geo: { n: '幾何', f: function (c, a) { return { img: tile(56, 56, '<path d="M0 56L28 0l28 56z" fill="none" stroke="' + rgba(c, a * 1.4) + '" stroke-width="1.2"/><circle cx="28" cy="38" r="8" fill="' + rgba(c, a) + '"/>'), size: '56px 56px' }; } },
    leaves: { n: '葉子', f: function (c, a) { return mpat('leaf', c, a * 1.2, 54); } },
    clover: { n: '四葉草', f: function (c, a) { return mpat('clover', c, a, 50); } },
    flowers: { n: '小花', f: function (c, a) { return mpat('flower', c, a, 50); } },
    confetti: { n: '彩紙', f: function (c, a) { return { img: tile(60, 60, '<rect x="6" y="8" width="8" height="3" rx="1" transform="rotate(25 10 9)" fill="' + rgba('#FF6FB5', a * 2) + '"/><rect x="38" y="14" width="7" height="3" rx="1" transform="rotate(-30 41 15)" fill="' + rgba('#3FA9F5', a * 2) + '"/><circle cx="24" cy="40" r="2.2" fill="' + rgba('#FFD23F', a * 2.4) + '"/><rect x="44" y="44" width="8" height="3" rx="1" transform="rotate(60 48 45)" fill="' + rgba('#7ED957', a * 2) + '"/><circle cx="12" cy="52" r="1.6" fill="' + rgba(c, a * 2) + '"/>'), size: '60px 60px' }; } },
    holo: { n: '幻彩', f: function (c, a) { return { img: 'linear-gradient(125deg,' + rgba('#FFB3E6', a * 1.5) + ',' + rgba('#B3E5FF', a * 1.5) + ' 30%,' + rgba('#D6FFB3', a * 1.2) + ' 55%,' + rgba('#E3B3FF', a * 1.5) + ' 80%,' + rgba('#FFE9B3', a * 1.2) + ')', size: '100% 100%' }; } },
    seigaiha: { n: '青海波', f: function (c, a) { var s = rgba(c, a * 1.6); return { img: tile(40, 20, '<g fill="none" stroke="' + s + '" stroke-width="1"><circle cx="20" cy="20" r="18"/><circle cx="20" cy="20" r="13"/><circle cx="20" cy="20" r="8"/><circle cx="0" cy="10" r="18"/><circle cx="0" cy="10" r="13"/><circle cx="40" cy="10" r="18"/><circle cx="40" cy="10" r="13"/></g>'), size: '40px 20px' }; } },
    waves: { n: '波浪', f: function (c, a) { return { img: tile(60, 24, '<path d="M0 12c10 0 10-8 20-8s10 8 20 8 10-8 20-8" fill="none" stroke="' + rgba(c, a * 1.6) + '" stroke-width="1.4"/>'), size: '60px 24px' }; } },
    asanoha: { n: '麻葉', f: function (c, a) { return { img: tile(36, 62, '<g fill="none" stroke="' + rgba(c, a * 1.6) + '" stroke-width=".9"><path d="M18 0v62M0 10.4l36 41.2M36 10.4L0 51.6M0 10.4h36M0 51.6h36M18 0L0 10.4M18 0l18 10.4M18 62L0 51.6M18 62l18-10.4M18 31L0 10.4M18 31l18-20.6M18 31L0 51.6M18 31l18 20.6"/></g>'), size: '36px 62px' }; } },
    auspice: { n: '祥雲', f: function (c, a) { return mpat('auspice', c, a * 1.3, 58); } },
    inkwash: { n: '水墨暈染', f: function (c, a) { return { img: 'radial-gradient(60% 40% at 20% 20%,' + rgba(c, a * 1.6) + ',transparent 70%),radial-gradient(50% 35% at 85% 70%,' + rgba(c, a * 1.2) + ',transparent 70%)', size: '100% 100%' }; } },
    damask: { n: '大馬士革', f: function (c, a) { return { img: tile(48, 64, '<path d="M24 4c6 8 6 14 0 20-6-6-6-12 0-20zM24 60c6-8 6-14 0-20-6 6-6 12 0 20zM4 32c8-6 14-6 20 0-6 6-12 6-20 0zM44 32c-8-6-14-6-20 0 6 6 12 6 20 0z" fill="' + rgba(c, a * 1.3) + '"/>'), size: '48px 64px' }; } },
    cross: { n: '十字', f: function (c, a) { return mpat('cross', c, a, 48); } },
    sparkle: { n: '閃光', f: function (c, a) { return mpat('sparkle', c, a * 1.3, 52); } },
    knit: { n: '針織', f: function (c, a) { return { img: tile(16, 16, '<path d="M0 0l8 8 8-8M0 8l8 8 8-8" fill="none" stroke="' + rgba(c, a * 1.5) + '" stroke-width="1.4"/>'), size: '16px 16px' }; } },
    facets: { n: '切面', f: function (c, a) { return { img: 'conic-gradient(from 30deg at 30% 40%,' + rgba('#FFFFFF', a * 1.5) + ',transparent 15%,' + rgba(c, a) + ' 30%,transparent 45%,' + rgba('#FFFFFF', a) + ' 60%,transparent 75%,' + rgba(c, a * 1.4) + ' 90%,transparent)', size: '100% 100%' }; } }
  };

  // ---------- 編譯一款主題 ----------
  var cache = {};
  function list() {
    var out = [];
    SERIES.forEach(function (s) { s.names.forEach(function (n, i) { out.push({ id: s.id + '-' + ('0' + (i + 1)).slice(-2), name: n, series: s.id, sn: s.n, g: s.g }); }); });
    return out;
  }
  var ALL = list(), BYID = {}; ALL.forEach(function (t) { BYID[t.id] = t; });
  function compile(id, ov) {
    var meta = BYID[id] || BYID['forest-02'];
    var key = meta.id;
    var base = cache[key];
    if (!base) {
      var s = BY[meta.series], name = meta.name, i = parseInt(meta.id.slice(-2), 10) - 1, r = seed(meta.id);
      var cols = colorsIn(name, s);
      var dark = s.dark;
      if (has(name, DARK_W)) dark = true;
      if (!has(name, DARK_W) && has(name, LIGHT_W)) dark = false;
      if (/黑白|鋼琴/.test(name)) dark = s.dark;
      if (s.id === 'minimal') dark = /黑|石墨/.test(name);
      // 主色：名字裡最鮮明的顏色；沒有就用系列色加一點變化
      var vivid = cols.filter(function (c) { return satOf(c) > 0.25 && lum(c) > 0.04 && lum(c) < 0.85; });
      var c1 = vivid[0] || cols[0] || hsl2hex((hueOf(s.base) + (i * 17) % 40 - 20 + 360) % 360, 70, 70);
      c1 = jitter(c1, (r() - 0.5) * 14, (r() - 0.5) * 6);
      var c2 = vivid[1] || cols.filter(function (c) { return c !== cols[0] && satOf(c) > 0.15 && lum(c) < 0.9; })[0] || hsl2hex((hueOf(c1) + 150 + r() * 60) % 360, 65, 72);
      var tintSrc = cols[0] || c1;
      var h1 = hueOf(c1);
      var paper, sheet, ink, soft, accent, petal;
      if (dark) {
        var deep = cols.filter(function (c) { return lum(c) < 0.06; })[0];
        paper = deep ? mix(deep, '#000000', 0.25) : hsl2hex(NIGHT[s.id] != null ? NIGHT[s.id] + (r() - 0.5) * 24 : h1, 30 + r() * 12, 8 + r() * 4);
        paper = mix(paper, c1, 0.06);
        sheet = mix(paper, '#FFFFFF', 0.07);
        ink = mix('#F7F4FA', c1, 0.06);
        soft = mix(ink, paper, 0.38);
        accent = lum(c1) < 0.12 ? mix(c1, '#FFFFFF', 0.45) : c1;
        petal = lum(c2) < 0.12 ? mix(c2, '#FFFFFF', 0.5) : c2;
        for (var k1 = 0; k1 < 8 && contrast(accent, paper) < 3.6; k1++) accent = mix(accent, '#FFFFFF', 0.2);
      } else {
        var light = cols.filter(function (c) { return lum(c) > 0.6; })[0];
        paper = mix('#FFFFFF', light || tintSrc, light ? 0.5 + r() * 0.1 : 0.14 + r() * 0.06);
        paper = mix(paper, c2, 0.04 + r() * 0.05);
        if (lum(paper) < 0.62) paper = mix(paper, '#FFFFFF', 0.5);
        sheet = mix(paper, '#FFFFFF', 0.65);
        ink = hsl2hex(h1, 28, 18);
        soft = mix(ink, paper, 0.45);
        accent = c1;
        for (var k2 = 0; k2 < 8 && contrast(accent, sheet) < 3; k2++) accent = mix(accent, ink, 0.16);
        petal = c2;
      }
      if (s.id === 'minimal') {
        paper = dark ? '#111114' : (cols[0] && lum(cols[0]) > 0.6 ? mix('#FFFFFF', cols[0], 0.5) : '#F7F6F3');
        sheet = dark ? '#1B1B20' : '#FFFFFF'; ink = dark ? '#F2F2F2' : '#1C1C1E'; soft = dark ? '#9A9AA0' : '#7A7A80';
        accent = cols.filter(function (c) { return satOf(c) > 0.2; })[0] || (dark ? '#F2F2F2' : '#1C1C1E'); petal = mix(accent, paper, 0.5);
        for (var k4 = 0; k4 < 10 && contrast(accent, dark ? paper : sheet) < 3; k4++) accent = mix(accent, dark ? '#FFFFFF' : ink, 0.18);
      }
      for (var k3 = 0; k3 < 8 && contrast(soft, sheet) < 4.5; k3++) soft = mix(soft, ink, 0.2);
      var onAc = contrast('#FFFFFF', accent) >= contrast('#1A1A1A', accent) ? '#FFFFFF' : '#1A1A1A';
      var mats = allMap(name, KMAT), pats = allMap(name, KP), mos = allMap(name, KM), fxs = allMap(name, KFX);
      var mat = mats[0] || s.mats[i % s.mats.length];
      var pat = pats[0] || s.pats[(i + Math.floor(i / s.pats.length)) % s.pats.length];
      var motifs = mos.slice(0, 2).concat(s.motifs.filter(function (m) { return mos.indexOf(m) < 0; })).slice(0, 4);
      var fx = fxs[0] || s.fxs[i % s.fxs.length];
      if (s.id === 'minimal' || s.id === 'korean') fx = 'none';
      var frame = s.frs[(i + 1) % s.frs.length];
      if (/蕾絲|荷葉/.test(name)) frame = 'lace';
      else if (/寶石|晶|鑽|珠寶/.test(name)) frame = 'gem';
      else if (/像素|Bit/.test(name)) frame = 'pixel';
      else if (/霓虹|全息|電子/.test(name)) frame = 'neon';
      else if (/天使|光環|羽/.test(name)) frame = 'halo';
      else if (/星/.test(name) && s.frs.indexOf('star') >= 0) frame = 'star';
      else if (/花|櫻/.test(name) && s.frs.indexOf('flower') >= 0) frame = 'flower';
      var patC = dark ? mix(accent, '#FFFFFF', 0.2) : mix(accent, ink, 0.15);
      var patA = dark ? 0.1 : 0.12;
      if (pat === 'holo' || pat === 'inkwash' || pat === 'facets') patA = dark ? 0.12 : 0.16;
      var radius = { pixel: 2, window: 3, film: 4, polaroid: 4, ticket: 14, flat: 10, enamel: 18, gold: 10, parchment: 8, leather: 14, stitch: 18 }[mat];
      if (radius == null) radius = s.btn === 'pill' ? 20 : 16;
      var cardTpl = s.tpl;
      if (/^(lolita|academia|future|ocean|oriental|wafu|ccd|circus|music|jewel|seasons|festival)$/.test(s.id)) {
        cardTpl = dark ? ({ lolita: 'jirai', academia: 'gothic', future: 'cyber', ocean: 'moon', oriental: 'gothic', wafu: 'gothic', ccd: 'cyber', circus: 'gothic', music: 'moon', jewel: 'gothic', seasons: 'moon', festival: 'moon' })[s.id] : ({ lolita: 'berry', academia: 'mint', future: 'y2k', ocean: 'y2k', oriental: 'mint', wafu: 'berry', ccd: 'mint', circus: 'berry', music: 'y2k', jewel: 'moon', seasons: 'mint', festival: 'berry' })[s.id];
      }
      var cover = 'radial-gradient(60% 80% at 15% 20%,' + rgba(c1, dark ? 0.45 : 0.42) + ',transparent 70%),radial-gradient(55% 75% at 88% 85%,' + rgba(petal, dark ? 0.4 : 0.38) + ',transparent 70%),' + (dark ? mix(paper, c1, 0.18) : mix(paper, c1, 0.12));
      base = cache[key] = {
        id: meta.id, v: 1, name: name, series: s.id, seriesName: s.n, group: s.g, author: 'ANIMA 內建', license: '可自由用於個人主頁、自介卡與分享圖片',
        dark: dark, paper: paper, sheet: sheet, ink: ink, soft: soft, accent: accent, onAccent: onAc, petal: petal,
        pattern: pat, patColor: patC, patAlpha: patA, motifs: motifs, decoColor: dark ? mix(petal, '#FFFFFF', 0.15) : petal,
        mat: mat, cardOpacity: mat === 'glass' || mat === 'frost' ? 0.62 : 1, radius: radius,
        font: s.font, display: s.display, frame: frame, fx: fx, nav: s.nav, btn: s.btn, music: s.music, sound: s.sound, cardTpl: cardTpl, cover: cover
      };
    }
    if (!ov) return base;
    ov = cleanOv(ov);
    if (!Object.keys(ov).length) return base;
    var t = JSON.parse(JSON.stringify(base));
    Object.keys(ov).forEach(function (k) { t[k] = ov[k]; });
    if (ov.accent) t.onAccent = contrast('#FFFFFF', t.accent) >= contrast('#1A1A1A', t.accent) ? '#FFFFFF' : '#1A1A1A';
    if (ov.paper || ov.accent || ov.petal) t.cover = 'radial-gradient(60% 80% at 15% 20%,' + rgba(t.accent, 0.4) + ',transparent 70%),radial-gradient(55% 75% at 88% 85%,' + rgba(t.petal, 0.38) + ',transparent 70%),' + mix(t.paper, t.accent, 0.12);
    if (ov.paper && !ov.ink) { var dk = lum(t.paper) < 0.2; t.dark = dk; t.ink = dk ? '#F5F3F8' : hsl2hex(hueOf(t.accent), 26, 18); t.soft = mix(t.ink, t.paper, 0.42); if (!ov.sheet) t.sheet = mix(t.paper, '#FFFFFF', dk ? 0.08 : 0.65); }
    // 卡片和背景深淺相反時，文字會看不清：把卡片色往背景那一邊拉，直到字讀得清楚
    for (var q1 = 0; q1 < 12 && contrast(t.ink, t.sheet) < 4.5; q1++) t.sheet = mix(t.sheet, t.dark ? '#000000' : '#FFFFFF', 0.18);
    for (var q2 = 0; q2 < 10 && contrast(t.soft, t.sheet) < 4.5; q2++) t.soft = mix(t.soft, t.ink, 0.2);
    if (ov.petal && !ov.decoColor) t.decoColor = t.dark ? mix(t.petal, '#FFFFFF', 0.15) : t.petal;
    if ((ov.accent || ov.paper) && !ov.patColor) t.patColor = t.dark ? mix(t.accent, '#FFFFFF', 0.2) : mix(t.accent, t.ink, 0.15);
    return t;
  }

  /** 圖案 → CSS mask 用的 SVG（實心＋線條兩層） */
  function motifMask(id) {
    var d = MOTIF[id];
    if (!d) return 'none';
    var body = STROKE[id] ? '<path d="' + d + '" fill="#000" fill-opacity=".35" stroke="#000" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>' : '<path d="' + d + '" fill="#000"/>';
    return svgUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' + body + '</svg>');
  }
  /** 主題 → CSS 變數 */
  function vars(t) {
    var p = (PATTERNS[t.pattern] || PATTERNS.none).f(t.patColor, t.patAlpha);
    var m = t.motifs || [], op = Math.max(0.3, Math.min(1, +t.cardOpacity || 1));
    return {
      '--paper': t.paper, '--sheet': t.sheet, '--ink': t.ink, '--soft': t.soft, '--accent': t.accent, '--on-accent': t.onAccent, '--petal': t.petal,
      '--line': rgba(t.dark ? '#FFFFFF' : t.ink, t.dark ? 0.14 : 0.13), '--chip': mix(t.sheet, t.accent, t.dark ? 0.22 : 0.16), '--shadow': t.dark ? 'rgba(0,0,0,.55)' : rgba(t.ink, 0.18),
      '--tape-a': mix(t.accent, '#FFFFFF', 0.45), '--tape-b': t.dark ? t.paper : '#FFFFFF', '--cover': t.cover, '--cabbg': mix(t.sheet, t.accent, 0.18), '--shelf': mix(t.accent, t.dark ? '#000000' : '#FFFFFF', 0.25),
      '--bgimg': p.img, '--bgsize': p.size, '--bgpos': p.pos || '0 0', '--card-op': String(op), '--card-r': (+t.radius || 0) + 'px', '--deco': t.decoColor,
      '--card-bg': rgba(t.sheet, op), '--paper-glass': rgba(t.paper, 0.78), '--accent-a': rgba(t.accent, 0.16), '--accent-glow': rgba(t.accent, 0.45),
      '--motif-url': m[0] ? motifMask(m[0]) : 'none', '--motif2-url': m[1] ? motifMask(m[1]) : (m[0] ? motifMask(m[0]) : 'none'),
      '--font-body': (FONTS[t.font] || FONTS.sans).f, '--font-display': (FONTS[t.display] || FONTS[t.font] || FONTS.sans).f, '--font-hand': (FONTS[t.display] || FONTS.iansui).f
    };
  }
  /** 分享卡用的配色（給 AnimaCards 的 pal） */
  function cardPal(t) {
    return { paper: t.paper, ink: t.ink, soft: t.soft, chip: mix(t.sheet, t.accent, t.dark ? 0.35 : 0.28), line: mix(t.accent, t.paper, 0.45), accent: t.accent, petal: t.petal };
  }
  /** 匯入的主題資料只留認得的欄位與合法的值 */
  var HEX = /^#[0-9a-fA-F]{6}$/;
  function cleanOv(ov) {
    var o = {}, src = ov && typeof ov === 'object' ? ov : {};
    ['paper', 'sheet', 'ink', 'soft', 'accent', 'petal', 'decoColor', 'patColor'].forEach(function (k) { if (HEX.test(src[k] || '')) o[k] = String(src[k]).toUpperCase(); });
    if (PATTERNS[src.pattern]) o.pattern = src.pattern;
    if (MATERIALS[src.mat]) o.mat = src.mat;
    if (FRAMES[src.frame]) o.frame = src.frame;
    if (FX[src.fx]) o.fx = src.fx;
    if (FONTS[src.font]) o.font = src.font;
    if (FONTS[src.display]) o.display = src.display;
    if (NAVS[src.nav]) o.nav = src.nav;
    if (BTNS[src.btn]) o.btn = src.btn;
    if (MUSIC[src.music]) o.music = src.music;
    if (Array.isArray(src.motifs)) o.motifs = src.motifs.filter(function (x) { return MOTIF[x]; }).slice(0, 4);
    if (isFinite(src.cardOpacity)) o.cardOpacity = Math.max(0.3, Math.min(1, +src.cardOpacity));
    if (isFinite(src.radius)) o.radius = Math.max(0, Math.min(32, Math.round(+src.radius)));
    if (isFinite(src.patAlpha)) o.patAlpha = Math.max(0, Math.min(0.4, +src.patAlpha));
    return o;
  }

  // ---------- 自動切換 ----------
  // 節日表：國慶 10/1、兒童節 6/1。[月, 日起, 日止, 主題, 名稱]
  var FEST = [
    [1, 1, 3, 'festival-01', '新年'], [2, 14, 14, 'festival-04', '情人節'], [3, 14, 14, 'festival-05', '白色情人節'], [4, 1, 1, 'festival-08', '愚人節'],
    [6, 1, 1, 'festival-07', '兒童節'], [10, 1, 1, 'festival-02', '國慶'], [10, 31, 31, 'festival-12', '萬聖節'],
    [12, 24, 24, 'festival-16', '平安夜'], [12, 25, 25, 'festival-14', '聖誕節'], [12, 31, 31, 'festival-20', '跨年']];
  // 農曆節日：[鍵, 主題, 名稱, 前後幾天也算]
  var LUNAR_K = [['cny', 'festival-02', '春節', 3], ['lantern', 'festival-03', '元宵', 1], ['duanwu', 'festival-09', '端午', 1], ['qixi', 'festival-10', '七夕', 1], ['mid', 'festival-11', '中秋', 2]];
  var LUNAR = { 2026: { cny: [2, 17], lantern: [3, 3], duanwu: [6, 19], qixi: [8, 19], mid: [9, 25] }, 2027: { cny: [2, 6], lantern: [2, 20], duanwu: [6, 9], qixi: [8, 8], mid: [9, 15] }, 2028: { cny: [1, 26], lantern: [2, 9], duanwu: [5, 28], qixi: [8, 26], mid: [10, 3] } };
  /** 這一天是什麼節日 → { theme, name }。農曆節日當天最優先，其次是固定日期的節日（國慶當天就是國慶），最後才是農曆節日的前後幾天 */
  function festivalInfo(d) {
    var m = d.getMonth() + 1, day = d.getDate(), L = LUNAR[d.getFullYear()], i;
    if (L) for (i = 0; i < LUNAR_K.length; i++) { var x = L[LUNAR_K[i][0]]; if (x[0] === m && x[1] === day) return { theme: LUNAR_K[i][1], name: LUNAR_K[i][2] }; }
    for (i = 0; i < FEST.length; i++) if (FEST[i][0] === m && day >= FEST[i][1] && day <= FEST[i][2]) return { theme: FEST[i][3], name: FEST[i][4] };
    if (L) for (i = 0; i < LUNAR_K.length; i++) {
      var md = L[LUNAR_K[i][0]], t = new Date(d.getFullYear(), md[0] - 1, md[1]);
      if (Math.abs(d - t) < LUNAR_K[i][3] * 86400000) return { theme: LUNAR_K[i][1], name: LUNAR_K[i][2] };
    }
    return null;
  }
  function festivalOn(d) { var f = festivalInfo(d); return f ? f.theme : ''; }
  function seasonOf(d) {
    var m = d.getMonth() + 1;
    var pool = m >= 3 && m <= 5 ? [1, 2, 3, 4, 5] : m >= 6 && m <= 8 ? [6, 7, 8, 9, 10] : m >= 9 && m <= 11 ? [11, 12, 13, 14, 15] : [16, 17, 18, 19, 20];
    return 'seasons-' + ('0' + pool[d.getDate() % pool.length]).slice(-2);
  }
  /** 這一年的節日表：[{ m, d, name, theme }]（農曆節日只收錄到 2028 年） */
  function festivals(year) {
    var out = FEST.map(function (f) { return { m: f[0], d: f[1], name: f[4], theme: f[3] }; });
    var L = LUNAR[year];
    if (L) LUNAR_K.forEach(function (x) { out.push({ m: L[x[0]][0], d: L[x[0]][1], name: x[2], theme: x[1] }); });
    return out.sort(function (a, b) { return a.m - b.m || a.d - b.d; });
  }
  /** 依自動切換設定算出現在該用哪一款（沒有自動規則就回傳 manual） */
  function resolve(auto, manual, favs, now) {
    now = now || new Date();
    if (!auto || !auto.mode || auto.mode === 'manual') return manual;
    var hm = now.getHours() * 60 + now.getMinutes(), toMin = function (s) { var p = String(s || '0:0').split(':'); return (+p[0] || 0) * 60 + (+p[1] || 0); };
    if (auto.mode === 'daynight') return hm >= toMin(auto.dayAt || '07:00') && hm < toMin(auto.nightAt || '19:00') ? (auto.day || manual) : (auto.night || manual);
    if (auto.mode === 'season') return seasonOf(now);
    if (auto.mode === 'festival') return festivalOn(now) || manual;
    if (auto.mode === 'random') {
      var pool = auto.fromFavs && favs && favs.length ? favs : ALL.map(function (t) { return t.id; });
      var day = Math.floor(now.getTime() / 86400000);
      return pool[day % pool.length];
    }
    if (auto.mode === 'schedule' && Array.isArray(auto.slots) && auto.slots.length) {
      var slots = auto.slots.filter(function (x) { return x && x.theme; }).map(function (x) { return { m: toMin(x.at), id: x.theme }; }).sort(function (a, b) { return a.m - b.m; });
      var cur = slots[slots.length - 1].id;
      slots.forEach(function (x) { if (x.m <= hm) cur = x.id; });
      return cur;
    }
    return manual;
  }

  window.AnimaThemes = {
    GROUPS: GROUPS, SERIES: SERIES, ALL: ALL, BYID: BYID, FONTS: FONTS, MATERIALS: MATERIALS, FRAMES: FRAMES, FX: FX, NAVS: NAVS, BTNS: BTNS, MUSIC: MUSIC,
    PATTERNS: Object.keys(PATTERNS).map(function (k) { return { id: k, n: PATTERNS[k].n }; }), MOTIFS: Object.keys(MOTIF).map(function (k) { return { id: k, n: MOTIF_N[k] || k }; }),
    compile: compile, vars: vars, motifSvg: motifSvg, motifMask: motifMask, cardPal: cardPal, cleanOv: cleanOv, fontHref: fontHref, resolve: resolve, festivalOn: festivalOn, festivalInfo: festivalInfo, festivals: festivals, seasonOf: seasonOf,
    mix: mix, rgba: rgba, lum: lum, contrast: contrast, hueOf: hueOf, hsl2hex: hsl2hex,
    pattern: function (id, c, a) { return (PATTERNS[id] || PATTERNS.none).f(c, a); },
    LEGACY: { mint: 'forest-02', berry: 'cute-01', jirai: 'jirai-01', moon: 'space-03', kraft: 'journal-18', y2k: 'y2k-01' }
  };
})();
