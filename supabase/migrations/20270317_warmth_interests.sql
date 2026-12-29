-- ANGEL.NET · private interests, an opt-in profile, and a curated catalogue.
-- A Link profile is never an age or identity verification.
begin;
set local lock_timeout='3s';
create schema if not exists warmth_stars;
revoke all on schema warmth_stars from public, anon, authenticated, service_role;

create table if not exists warmth_stars.planets (
  id text primary key, category text not null, title text not null,
  about text not null, prompt text not null, symbol text not null,
  topic text not null, hue integer not null check(hue between 0 and 360),
  parent text references warmth_stars.planets(id),
  owner uuid references public.warmth_link_profiles(id) on delete cascade,
  cohort uuid, band text, approved boolean not null default false,
  notice text not null default '', rule text not null default '',
  opened timestamptz not null default now(),
  check((parent is null) = (owner is null)),
  check((parent is null) = (cohort is null and band is null))
);
create index if not exists stars_planet_scope on warmth_stars.planets(cohort,band,approved);
create index if not exists stars_planet_owner on warmth_stars.planets(owner);
create table if not exists warmth_stars.catalog (
  id text primary key, planet text not null references warmth_stars.planets(id),
  section text not null, label text not null, unique(planet,label)
);

-- The full optional reference index is a separate release step. Only its
-- canonical labels can become matching tags. Aliases stay on the device.
create table if not exists warmth_stars.works (
  id text primary key, qid text not null unique, planet text not null references warmth_stars.planets(id),
  label text not null, unique(planet,label),
  check(planet in ('acg','gaming','music','film','books','style') and qid ~ '^Q[1-9][0-9]{0,10}$'
    and id=planet||'/'||qid||'/'||label and length(label) between 2 and 48)
);
alter table warmth_stars.works enable row level security;

-- BEGIN generated interests
do $seed$
declare line_ text; a text[]; world text; raw text:=$stars$@acg|ACG 二次元|放映社的窗邊|動畫與漫畫|sparkles|anime|哪部作品的場景讓你想親自走一趟？|268
動畫|動漫、日漫、國漫、韓漫改編、歐美動畫、番劇、劇場版、OVA、短篇動畫、定格動畫、原創動畫、動畫電影
題材|校園、日常、治癒、懸疑、恐怖、奇幻、異世界、科幻、熱血、推理、百合、BL、運動番、群像劇、冒險
漫畫|少年漫畫、少女漫畫、青年漫畫、條漫、四格漫畫、網路漫畫、短篇漫畫、繪本漫畫、黑白漫畫、彩色漫畫
輕小說|日系輕小說、網路小說、異世界小說、校園輕小說、輕文學、文庫本、插畫小說、輕改動畫、輕改漫畫
虛擬主播|VTuber、VUP、個人勢、企業勢、Live2D、虛擬直播、直播剪輯、虛擬演唱會、虛擬偶像、虛擬主持
虛擬歌手|VOCALOID、UTAU、Synthesizer V、歌聲合成、虛擬歌姬、音源庫設計、調聲、虛擬合唱
同人文化|同人文、同人圖、OC、夢向、角色創作、同人誌、合誌、二次創作、角色設定集、同人活動
Cosplay|出角、攝影、妝造、道具製作、假髮造型、服裝製作、棚拍、外拍、角色妝容、舞台表演
收藏|谷子、徽章、立牌、手辦、娃娃、痛包、色紙、壓克力吊飾、設定資料集、複製原畫
二次元音樂|動畫歌曲、角色歌、音遊曲、同人音樂、動畫配樂、動畫片頭曲、動畫片尾曲、聲優歌曲、動畫音樂會
聲音演出|配音、聲優、廣播劇、旁白、台詞練習、聲音表演、配音劇本、聲音導演、擬音
動畫製作|原畫、分鏡、動畫演出、作畫監督、背景美術、手繪動畫、賽璐璐動畫、動畫上色、動畫合成
作品交流|追番、補番、動畫考察、作品推薦、角色分析、作畫分析、原作對照、無劇透心得、年度番單
展會|動漫展、同人展、原畫展、模型展、聲優見面會、主題快閃店、動畫影展、創作者市集
機甲|機器人動畫、機甲設計、組裝模型、合體機器人、科幻載具、機械設定、模型場景、機甲漫畫
粉絲創作|手書、MAD、AMV、角色印象曲、角色穿搭、角色插畫、印象色、動態漫畫、動畫混剪
@gaming|遊戲|異次元遊戲廳|遊戲・組隊|gamepad-2|gaming|如果可以住進一張遊戲地圖，你會選哪裡？|241
遊戲類型|RPG、JRPG、ARPG、FPS、MOBA、MMORPG、SLG、RTS、動作冒險、策略角色扮演
休閒遊戲|模擬經營、種田、換裝、捏臉、消除、放置、家園佈置、養成遊戲、音樂養成、沙盒建造
劇情遊戲|AVG、視覺小說、解謎、推理、互動電影、文字冒險、劇情分支、敘事探索、解謎遊戲
獨立遊戲|像素遊戲、Roguelike、銀河惡魔城、Roguelite、平台跳躍、物理解謎、獨立敘事、步行模擬
開放世界|原神、鳴潮、Minecraft、薩爾達傳說、星露谷物語、泰拉瑞亞、無人深空、動物森友會、寶可夢傳說
二次元手遊|崩壞：星穹鐵道、絕區零、明日方舟、重返未來：1999、世界計畫、偶像夢幻祭、崩壞3、戰雙帕彌什、白荊迴廊
競技遊戲|英雄聯盟、無畏契約、Apex Legends、CS2、火箭聯盟、寶可夢大集結、鬥陣特攻、斯普拉遁、快打旋風
自走棋|金鏟鏟之戰、聯盟戰棋、自動戰鬥、棋盤策略、陣容搭配、站位討論、羈絆搭配、自走棋設計
音樂遊戲|音遊、Phigros、Arcaea、maimai、osu!、Muse Dash、Cytus、Deemo、節奏天國、太鼓達人、CHUNITHM
社交遊戲|VRChat、Roblox、光遇、虛擬社交、多人建造、公會活動、社交模擬、虛擬音樂會、線上聚會
桌上遊戲|麻將、撲克牌、圍棋、象棋、國際象棋、五子棋、黑白棋、跳棋、將棋、合作桌遊、拼圖桌遊
跑團|TRPG、CoC、D&D、劇本殺、團務紀錄、團務主持、角色卡、世界設定、原創模組、文字團
派對遊戲|海龜湯、狼人殺、誰是臥底、你畫我猜、表情猜謎、故事接龍、猜詞遊戲、匿名問答、默契問答
遊戲創作|遊戲開發、模組製作、地圖編輯、世界觀設計、關卡設計、像素美術、遊戲敘事、介面設計、遊戲原型
合作冒險|雙人冒險、同屏合作、線上合作、組隊闖關、團隊解謎、多人副本、合作生存、非對稱合作、分工協作
遊戲設備|主機遊戲、掌機遊戲、手機遊戲、電腦遊戲、街機、體感遊戲、VR 遊戲、復古主機、模擬駕駛
模擬經營|城市建設、交通規劃、農場經營、餐廳經營、動物園經營、遊樂園經營、飛行模擬、鐵路模擬
策略遊戲|回合制策略、即時戰術、戰棋、塔防、卡組構築、六角棋盤、文明建設、資源管理、策略解謎
遊戲社群|遊戲攝影、遊戲攻略、遊戲實況、競速通關、成就收集、遊戲評測、玩家創作、遊戲音樂、電子競技
遊戲活動|遊戲展、獨立遊戲展、Game Jam、線上團練、團隊賽事、遊戲試玩、地圖交流、遊戲考據、設計拆解
@music|音樂|耳機裡的世界|音樂・分享歌單|headphones|music|如果把今天的心情變成一首歌，你會選哪一首？|213
地區|華語、日語、韓語、粵語、台語、歐美、法語音樂、西語音樂、東南亞音樂、世界音樂
曲風|Pop、Rock、Jazz、R&B、Hip-Hop、EDM、Lo-fi、民謠、搖滾、爵士、藍調、雷鬼、靈魂樂
日系|J-POP、J-Rock、City Pop、Vocaloid、Visual Kei、日系民謠、日系獨立樂團、日系搖滾、和風音樂
韓系|K-POP、K-R&B、K-Indie、韓國樂團、韓國抒情歌、韓劇原聲帶、韓國嘻哈、韓國獨立音樂
電子音樂|House、Techno、Trance、Future Bass、Hardcore、Ambient、Drum & Bass、Synthwave、UK Garage、Dubstep
古典音樂|交響樂、室內樂、歌劇、鋼琴曲、協奏曲、合唱音樂、弦樂四重奏、巴洛克、浪漫樂派、當代古典
特殊曲風|Darkwave、Dream Pop、Shoegaze、哥德音樂、Post-Rock、Math Rock、Trip-Hop、Downtempo、氛圍音樂
樂器|鋼琴、吉他、貝斯、爵士鼓、小提琴、古箏、長笛、電吉他、烏克麗麗、大提琴、薩克斯風、二胡
音樂創作|作詞、作曲、編曲、混音、翻唱、即興創作、音樂製作、母帶處理、樂隊編制、和聲編寫
音樂活動|演唱會、音樂祭、Live House、歌單分享、K 歌、樂團排練、校園音樂會、音樂劇、交響音樂會
聲音藝術|ASMR、環境音、廣播劇、配音、聲音採集、聲景、田野錄音、聲音裝置、實驗音樂
獨立音樂|Indie Pop、Indie Rock、臥室流行、創作歌手、獨立廠牌、不插電、校園樂團、樂隊文化
唱歌|合唱、清唱、多聲部、歌唱技巧、發聲練習、音準練習、節奏練習、無伴奏合唱、音樂劇演唱
錄音設備|耳機、黑膠唱機、隨身聽、合成器、效果器、錄音介面、麥克風、監聽音箱、MIDI 鍵盤
樂理|視唱練耳、和聲學、曲式分析、對位法、配器、節奏型、調式、聽寫、音樂史
聆聽時刻|通勤歌單、深夜歌單、晴天歌單、雨天歌單、讀書音樂、工作音樂、散步歌單、電影配樂、現場錄音
@film|影視與娛樂|散場以後|電影與影集|aperture|anime|哪一幕讓你在散場之後還記得很久？|332
電影|愛情、喜劇、科幻、奇幻、懸疑、恐怖、紀錄片、劇情片、公路電影、音樂電影、家庭電影
影集|日劇、韓劇、陸劇、台劇、美劇、英劇、泰劇、港劇、迷你影集、單元劇、情境喜劇
特攝|假面騎士、超級戰隊、超人力霸王、怪獸電影、模型特攝、皮套表演、特效化妝、變身英雄
綜藝|真人秀、音樂綜藝、推理綜藝、旅遊綜藝、生活實境、談話節目、美食節目、益智節目、戶外綜藝
舞台|音樂劇、話劇、歌劇、舞台劇、舞劇、讀劇、默劇、偶戲、即興劇場
影視創作|劇本、導演、剪輯、攝影、影評、場面調度、視覺特效、影像調色、燈光設計、場景美術
網路娛樂|短影片、直播、Podcast、迷因、微電影、影音頻道、訪談節目、網路短劇、影音散文
偶像文化|日系偶像、韓系偶像、虛擬偶像、地下偶像、唱跳舞台、粉絲應援、團體綜藝、舞台服裝
電影史|默片、黑白電影、黃金時代電影、法國新浪潮、香港電影、台灣新電影、經典修復、電影資料館
紀實影像|自然紀錄、歷史紀錄、人物傳記、旅行紀錄、社會觀察、紀實攝影、藝術紀錄、科學紀錄
劇集交流|追劇、補劇、分集心得、劇情考察、台詞欣賞、原著改編、角色弧線、影劇推薦、無劇透短評
影展與放映|國際影展、學生影展、短片影展、藝術電影、露天電影、電影社、映後座談、主題放映
@art|藝術與創作|白日畫室|繪畫與設計|palette|art|最近的創作裡，哪個顏色用得最多？|27
插畫|數位繪畫、插畫、厚塗、賽璐璐、板繪、手繪插畫、繪本、線稿、人物插畫、插圖設計
傳統繪畫|水彩、油畫、素描、速寫、水墨、粉彩、色鉛筆、壓克力畫、版畫、代針筆
遊戲美術|像素藝術、原畫、角色設計、場景設計、概念藝術、道具設計、地圖設計、立繪、材質設計
漫畫與動畫|漫畫創作、動畫製作、動態設計、故事分鏡、動畫攝影、動態分鏡、逐格動畫、漫畫上色、表情設計
視覺設計|平面設計、字體設計、海報設計、品牌設計、排版、書籍裝幀、標誌設計、包裝設計、資訊圖表
互動設計|UI 設計、UX 設計、介面動效、網頁設計、使用者研究、無障礙設計、互動原型、設計系統
立體創作|3D 建模、Blender、Live2D、MMD、手工藝、陶藝、雕塑、黏土、3D 列印、模型上色
攝影|攝影、修圖、人像攝影、街頭攝影、風景攝影、微距攝影、底片攝影、光影構圖、棚內攝影
數位工具|AI 輔助創作、Krita、Procreate、Clip Studio Paint、Inkscape、Figma、Photoshop、Illustrator、向量繪圖
繪畫練習|透視、色彩學、人體動態、光影、衣褶、靜物、構圖、配色練習、表情練習
空間藝術|建築設計、景觀設計、室內設計、展場設計、裝置藝術、舞台設計、公共藝術、街頭藝術
視覺實驗|拼貼、剪紙、實驗影像、綜合媒材、生成藝術、幾何圖案、光繪、視覺日記、數位拼貼
藝術史|東方美術、西洋美術、印象派、浮世繪、裝飾藝術、現代藝術、當代藝術、文藝復興、美術館
作品分享|作品集、原創角色、手帳插畫、塗鴉、主題繪、畫友交流、創作過程、色票分享、速寫本
@books|文學與故事|紙頁之間|閱讀與寫作|notebook-pen|art|有哪個故事的結尾讓你想寫另一種可能？|35
文學體裁|小說、詩歌、散文、隨筆、日記、書信、短篇小說、長篇小說、微小說、散文詩
類型小說|科幻小說、奇幻小說、推理小說、懸疑小說、歷史小說、冒險小說、武俠小說、成長小說、旅行文學
當代閱讀|網路文學、輕小說、青春文學、圖像小說、非虛構、傳記、訪談集、文學雜誌、電子書
同人創作|同人創作、二次設定、番外篇、平行世界、改寫、短篇合輯、角色獨白、架空故事
敘事設計|世界觀創作、人設、劇本創作、遊戲劇情、角色扮演、故事大綱、多線敘事、互動小說、懸念安排
幻想文學|都市傳說、神話傳說、克蘇魯神話、奇幻史詩、民間故事、寓言、童話、傳奇、魔幻寫實
文字創作|寫作、詩詞創作、散文寫作、短篇練習、長篇連載、劇本對白、命名、文句修改、寫作接龍
古典閱讀|古典文學、漢詩、唐詩、宋詞、元曲、文言文、古希臘戲劇、古代史詩、日本古典文學
互動故事|ARG、解謎故事、沉浸式劇場、選擇式故事、書信體小說、視角轉換、架空歷史、聲音故事
閱讀交流|讀書筆記、書評、閱讀、共讀、圖書館、獨立書店、閱讀清單、好書推薦、主題書單
編輯出版|文字編輯、校對、寫作排版、文學翻譯、書籍封面、獨立出版、小誌製作、紙本書
人物塑造|人物小傳、角色關係、角色成長、多視角、群像、反派塑造、日常對話、敘事節奏
@tech|科技與 AI|微光實驗室|科技與開發|bot|art|想用一個小工具解決生活裡哪件麻煩事？|190
人工智慧|LLM、AI Agent、AI 繪圖、AI 音樂、AI 影片、自然語言處理、電腦視覺、機器學習、語音辨識
AI 應用|AI 角色、AI 助理、自動化、提示工程、角色設計、生成式 AI、寫作輔助、智慧搜尋、無障礙工具
程式開發|Python、JavaScript、TypeScript、Java、C++、Rust、Swift、Go、Kotlin、C#、Ruby、Lua
遊戲引擎|Unity、Unreal Engine、Godot、RPG Maker、Cocos、Ren'Py、Phaser、遊戲開發、遊戲物理
資訊科技|開源專案、Linux、伺服器、雲端運算、作業系統、資料庫、電腦網路、版本控制、效能監測
數位設備|手機、電腦、平板、耳機、相機、鍵盤、電子閱讀器、智慧穿戴、智慧家居、迷你電腦
未來科技|VR、AR、MR、元宇宙、機器人、物聯網、無人載具、太空科技、空間運算
獨立開發|Indie Hacker、OPC、產品設計、創業、個人網站、獨立軟體、工具開發、開源協作
科技美學|賽博朋克、復古未來主義、數位生命、太空時代、千禧年科技、科幻介面、工業設計、電子藝術
前端開發|HTML、CSS、React、Vue、Svelte、Web Components、瀏覽器、網頁無障礙、PWA、WebGL
應用程式|Android、iOS、跨平台開發、Flutter、React Native、桌面應用、SwiftUI、小工具
資料分析|統計分析、資料視覺化、SQL、試算表、開放資料、地理資訊、商業智慧、資料整理
創客|開源硬體、單板電腦、微控制器、Arduino、樹莓派、電子積木、3D 列印、機器人競賽
電腦圖學|光線追蹤、即時渲染、材質、著色器、粒子系統、影像處理、動畫模擬、三維視覺
軟體工程|軟體測試、介面設計、技術文件、程式重構、無障礙測試、使用者體驗、行動優化、分散式系統
@language|語言與文化|多語小書桌|語言交換|earth|language|最近新學到哪個你很喜歡的詞？|174
東亞語言|日語、韓語、中文、粵語、台語、客家話、蒙古語、藏語、古典日語、古典漢語
歐洲語言|英語、法語、德語、西班牙語、義大利語、俄語、葡萄牙語、荷蘭語、瑞典語、波蘭語、希臘語
東南亞語言|泰語、越南語、印尼語、馬來語、菲律賓語、緬甸語、柬埔寨語、寮語
世界語言|阿拉伯語、希伯來語、波斯語、印地語、土耳其語、烏爾都語、斯瓦希里語、世界語
無障礙交流|手語、台灣手語、香港手語、日本手語、美國手語、國際手語、點字、輔助溝通
語言練習|語言交換、會話練習、聽力練習、發音練習、閱讀理解、單字記憶、寫作練習、影子跟讀、跟讀配音
語言研究|語言學、方言研究、音韻學、語義學、文字學、語用學、歷史語言學、社會語言學
翻譯|翻譯、口譯、筆譯、字幕翻譯、文學翻譯、本地化、機器翻譯、雙語寫作、校譯
文化交流|跨文化交流、留學文化、民俗文化、節慶文化、禮儀文化、地方文化、飲食文化、民間傳說
文字系統|漢字、假名、諺文、拉丁字母、西里爾字母、希臘字母、阿拉伯字母、文字演變、書寫練習
方言|閩南語、上海話、四川話、潮州話、吳語、閩東語、湘語、贛語、地方俚語
學習資源|雙語閱讀、語言筆記、聽寫、語言播客、閱讀原文書、文法整理、情境對話、詞典學習
@study|學習與知識|星光自習室|自習與知識|notebook-pen|study|今天想一起完成哪一件小事？|161
自然科學|數學、物理、化學、生物、地理、地質學、氣象學、環境科學、海洋學、地球科學
人文學科|歷史、世界史、考古學、哲學、人類學、宗教學、文化史、藝術史、文學史、思想史
社會科學|心理學、社會學、教育學、經濟學、法律、政治學、公共政策、社會研究、傳播學
天文探索|天文學、天文、星座觀測、望遠鏡、太陽系、星系、宇宙學、太空探索、天文攝影
學科探索|設計學、醫學知識、邏輯學、科普、科學史、科學哲學、認知科學、資訊科學、工程學
學習方法|筆記整理、自習、考試準備、知識管理、間隔複習、記憶法、費曼學習法、心智圖、讀書規劃
數學思維|幾何、代數、微積分、線性代數、機率、統計學、數學建模、數學遊戲、數學史
讀書工具|手寫筆記、電子筆記、閃卡、讀書計畫、番茄鐘、時間軸筆記、文獻整理、參考書、學習日誌
校園生活|校園社團、科學展覽、讀書會、學習交流、校園活動、學生刊物、志願服務、校園電台
歷史專題|古代文明、近代史、中世紀史、東亞史、歐洲史、海洋史、城市史、地方史、口述歷史
環境觀察|生態學、地形地貌、雲與天氣、自然觀察、環境保育、海洋生態、火山、冰川、水循環
溝通表達|公開演講、辯論、簡報設計、說故事、批判思考、資料查證、論文閱讀、讀書分享
共學|安靜自習、線上共讀、作業討論、解題交流、知識問答、學習搭子、讀書心得、互助學習、複習計畫
@style|穿搭與美學|月光衣櫥|穿搭與風格|palette|art|如果今天有一個主題色，你會穿什麼？|325
日系|地雷系、量產型、森系、原宿系、古著、日系休閒、日系工裝、自然系、學院穿搭
服裝文化|Lolita、JK 制服、漢服、和服、旗袍、復古洋裝、唐裝、傳統服飾、民族服飾
流行風格|Y2K、韓系、街頭、學院風、美式復古、復古運動風、法式穿搭、簡約通勤、寬鬆穿搭
暗黑美學|哥德、朋克、暗黑系、Grunge、維多利亞哥德、浪漫哥德、工業風、黑白穿搭
未來美學|機能風、賽博朋克、未來主義、科幻穿搭、金屬色、復古未來、水晶質感、太空風
生活美學|極簡主義、奶油風、侘寂風、北歐風、復古風、田園風、自然配色、留白設計
網路美學|Dreamcore、Weirdcore、Kidcore、Fairycore、Cottagecore、Dark Academia、Light Academia、Frutiger Aero、蒸氣波
個人造型|服裝搭配、彩妝藝術、美甲、髮型設計、飾品設計、配色、髮飾、眼鏡搭配、帽子搭配
香氛|香水、香薰、香氛蠟燭、木質調、花香調、柑橘調、綠葉調、茶香調
穿搭筆記|穿搭、衣櫥整理、膠囊衣櫥、重複穿搭、季節搭配、穿搭攝影、疊穿、單色穿搭
服裝設計|打版、布料、布花設計、立體剪裁、服裝史、時尚插畫、舞台服裝、改衣、環保時尚
配件|包袋、鞋履、絲巾、圍巾、手錶、胸針、編織配件、首飾、手作耳環
@food|美食與料理|午後小廚房|料理與甜點|heart|daily|心情想放慢一點時，你會煮什麼？|23
世界料理|中式料理、日式料理、韓式料理、泰式料理、法式料理、義式料理、印度料理、越南料理、墨西哥料理、西班牙料理
在地味道|台灣小吃、港式點心、地方美食、夜市小吃、客家料理、台式早餐、台菜、粵菜、川菜、江浙菜
家常料理|家庭料理、做飯、便當、常備菜、湯品、燉煮、清炒、早餐、早午餐、節氣料理
烘焙|烘焙、麵包、蛋糕、餅乾、巧克力、可頌、貝果、磅蛋糕、吐司、披薩
甜食|甜點、布丁、泡芙、塔派、馬卡龍、和菓子、冰淇淋、豆花、鬆餅、麻糬
咖啡|咖啡、手沖咖啡、義式咖啡、拿鐵、咖啡拉花、冷萃咖啡、咖啡烘焙、咖啡豆、咖啡館
飲品|茶、奶茶、果汁、無酒精特調、花草茶、抹茶、烏龍茶、紅茶、氣泡飲、水果茶
美食分享|食譜收藏、美食攝影、探店、料理研究、餐桌佈置、食譜開發、試吃心得、餐廳推薦、食物插畫
主食|拉麵、烏龍麵、義大利麵、炒飯、飯糰、咖哩飯、水餃、粥品、三明治
植物料理|蔬食、沙拉、豆類料理、菇類料理、根莖蔬菜、豆腐料理、香草料理、當季食材
廚房日常|料理工具、烤箱料理、電鍋料理、氣炸鍋料理、廚房收納、食材保存、一鍋料理、簡易料理
食物文化|地方食材、飲食歷史、美食紀錄片、傳統糕點、街頭美食、農夫市集、節慶料理、慢食
@nature|動物與植物|綠葉收容所|動植物與自然|heart|daily|如果替最近看到的一棵樹取名，你會怎麼叫它？|140
陪伴動物|貓咪、狗狗、兔子、倉鼠、龍貓、天竺鼠、寵物、寵物照護、動物福利
鳥類|鳥類、鸚鵡、文鳥、鴿子、水鳥、候鳥、猛禽、鳥鳴、野鳥觀察
水中生物|觀賞魚、水族造景、水族箱、水草、海水魚、淡水魚、珊瑚礁、熱帶魚、水生植物
野生動物|爬蟲知識、野生動物、哺乳動物、兩棲動物、昆蟲、蝴蝶、授粉昆蟲、動物行為、生態攝影
海洋|海洋生物、鯨豚、水母、海龜、章魚、螃蟹、潮間帶、深海生物、海鳥
植物照護|植物養護、植物觀察、盆栽、多肉植物、觀葉植物、苔蘚、蕨類、空氣鳳梨、仙人掌
花卉|花卉、野花、蘭花、玫瑰、繡球花、櫻花、向日葵、鬱金香、荷花
園藝|園藝、陽台花園、香草植物、家庭菜園、盆景、室內綠化、垂直花園、土壤觀察
花藝|插花、乾燥花、押花、花圈、花束、花器、桌花、花材搭配
戶外觀察|生態觀察、樹木辨識、自然保育、濕地、森林、原生植物、賞鳥、自然筆記、地景紀錄
動物交流|貓咪攝影、遛狗日記、動物速寫、寵物玩具、寵物友善空間、動保志工、認養知識、流浪動物關懷
@travel|旅行與探索|沿途風景|旅行與街區|earth|daily|如果有一張不限目的地的車票，你想去哪裡？|187
旅行方式|旅行、城市漫遊、自由行、鐵道旅行、海島旅行、露營、慢旅行、單車旅行、露天市集、散步旅行
城市遊覽|歷史建築、古蹟、博物館、美術館、水族館、動物園、主題樂園、城市探索、公共建築
主題旅程|動漫聖地巡禮、文學旅行、建築旅行、美食旅行、電影取景地、展覽巡禮、世界遺產、文化旅行
旅程記錄|旅行攝影、旅行手帳、旅行遊記、明信片、旅行速寫、路線紀錄、地圖收藏、旅拍、風景插畫
生活街道|咖啡廳巡禮、書店巡禮、老街、市集、街角小店、巷弄散步、地方文化、老屋再生
交通|鐵路、捷運、巴士、渡輪、飛機、纜車、電車、車站建築、鐵道模型
自然風光|海岸、公園、山林、湖泊、草原、瀑布、島嶼、溪流、星空
旅程規劃|行程安排、交通規劃、輕便行李、旅行清單、低碳旅行、無障礙旅行、地圖閱讀、旅行禮儀
四季出遊|春日賞花、夏日海邊、秋日賞楓、冬日賞雪、季節祭典、觀星旅行、日出、夕陽
探索文化|工藝之旅、地方節慶、異國風情、世界地理、旅遊紀錄片、線上導覽、虛擬旅行、文化展覽
@sport|運動與戶外|週末慢跑團|運動與戶外|compass|daily|你覺得哪種活動最適合在晴天一起做？|164
日常活動|散步、慢跑、健走、伸展、單車、直排輪、跳繩、晨間散步、室內運動
球類|羽毛球、桌球、網球、籃球、足球、排球、棒球、壘球、壁球、手球
舞蹈|舞蹈、街舞、芭蕾、現代舞、爵士舞、民族舞、流行舞、舞蹈編排、舞台舞蹈
身體練習|瑜伽、皮拉提斯、律動、柔軟度練習、平衡練習、太極、核心穩定、暖身運動
水上活動|游泳、蛙式、自由式、仰式、蝶式、水球、水上芭蕾、划船
走進戶外|健行、露營、賞鳥、戶外攝影、自然步道、野餐、郊遊、天文觀察、公園遊戲
運動賽事|電子競技、運動賽事觀賞、田徑賽、足球賽、籃球賽、棒球賽、游泳比賽、羽球比賽
田徑|短跑、中距離跑、長跑、接力、跳遠、跳高、競走、越野跑
團體活動|飛盤、躲避球、接力遊戲、拔河、趣味競賽、團隊合作、羽球雙打、戶外尋寶
運動文化|奧運、帕運、體育史、運動攝影、運動漫畫、體育新聞、隊徽設計、體育場館
休閒運動|保齡球、沙灘排球、溜冰、滑板、匹克球、撞球、樂樂棒球、體感運動
@craft|收藏與手作|星屑雜貨店|收藏與手作|star|art|你最想展示哪一件自己做的小東西？|20
玩偶|娃娃、玩偶、棉花娃娃、BJD、OB11、娃屋、娃衣、玩偶攝影、布偶
模型收藏|模型、公仔、盲盒、扭蛋、樂高、拼圖、模型車、微縮模型、紙模型
紙品收藏|卡牌、郵票、明信片、書籍、文具、貼紙、紙膠帶、書籤、印章、紀念票根
懷舊收藏|紀念幣、復古玩具、黑膠唱片、CD、卡帶、舊相機、舊書、音樂盒
石頭與自然|礦石、寶石、貝殼、石頭收藏、植物標本、自然素材、木材紋理、地質收藏
線與布|手工藝、刺繡、編織、鉤針、棒針、布藝、拼布、羊毛氈、縫紉
陶與土|陶藝、黏土、紙黏土、陶土、微縮食物、彩繪、手捏陶、陶瓷器皿
飾品製作|手作飾品、串珠、編繩、手鍊、髮夾、胸針、鑰匙圈、手工吊飾、手作禮物
紙藝|摺紙、剪紙、紙雕、卡片製作、立體紙藝、紙花、手工書、包裝設計
微縮世界|微縮模型製作、袖珍屋、場景模型、迷你家具、積木設計、木作、軟木造景、收納展示
@daily|日常生活|月亮不打烊|生活・夜間交流|moon|daily|今天有哪一刻，你想再多停留一會兒？|257
居家空間|居家布置、房間改造、桌面美化、收納整理、居家照明、閱讀角、牆面裝飾、家居配色
日常記錄|生活紀錄、日記、手帳、記帳、電子手帳、照片日記、日常攝影、生活清單、一日一畫
效率|效率工具、待辦清單、時間管理、桌面小工具、數位整理、日程規劃、專注計時、筆記軟體
日常興趣|生活攝影、做飯、植物養護、寵物日常、購物分享、生活小物、散步、看雲、看電影
作息|睡眠習慣、晨間儀式、生活儀式感、晚間閱讀、早起、午休、週末安排、睡前音樂
數位生活|手機桌面、桌布分享、桌面主題、圖示設計、數位相簿、平板筆記、資料備份、桌面佈局
家務|居家清潔、衣物整理、餐具收藏、簡單修繕、物品保養、房間整理、廚房整理、舊物改造
生活態度|慢生活、簡單生活、低廢棄生活、環保日常、獨處、分享好事、生活美學、自在散步
城市日常|通勤、路邊小店、便利商店、書店、菜市場、公園、街貓、日常觀察
日常話題|天氣、早餐吃什麼、午餐分享、週末計畫、四季、節慶、最近的歌、今日小事
@fantasy|神秘與幻想文化|造夢天文台|奇幻文化與跑團|sparkles|art|如果替一顆新星球寫傳說，你會從哪一句開始？|279
文化符號|塔羅牌文化、占星文化、星座、象徵圖像、星象傳說、民俗符號、圖騰、色彩象徵
神話|神話、希臘神話、北歐神話、東亞神話、埃及神話、凱爾特神話、創世神話、星座神話
奇幻角色|奇幻生物、龍、精靈、吸血鬼、妖怪、天馬、人魚、鳳凰、獨角獸
民俗傳說|百鬼夜行、都市怪談、民間故事、地方傳說、傳奇人物、古代寓言、志怪文學、神秘學歷史
網路故事|SCP 虛構世界、後室、夢境解析文化、網路怪談、虛構檔案、網路傳說、解謎敘事、超自然題材作品
世界設定|架空宗教、幻想世界、奇幻地圖、架空語言、奇幻種族、魔法設定、世界觀設計、虛構王國
時空想像|平行宇宙、時間旅行、太空歌劇、太陽朋克、蒸氣朋克、科幻城市、星際旅行、月球基地
場景想像|空中城市、森林小屋、海底世界、地下城市、龍之谷、魔法學院、移動城堡、天空島
角色扮演|虛擬世界、角色扮演、跑團、TRPG、奇幻冒險、共同說書、地下城探索、角色背景、架空城市
童話|童話改編、魔法道具、動物寓言、精靈故事、夢境故事、幻想繪本、奇幻插畫、神話改編
@calm|情緒與自我探索|柔軟星球|情緒・日常分享|cloud|daily|最近有哪件平凡的小事讓你覺得舒服？|219
心理文化|心理學、自我認識、MBTI、九型人格、榮格心理學、性格測驗、心理科普、情緒詞彙
安靜時刻|正念、冥想、放鬆音樂、安靜閱讀、慢慢散步、聽雨、觀雲、森林聲音
心情記錄|情緒日記、生活感悟、感恩日記、圖像日記、片刻記錄、生活隨筆、情緒色票、心情明信片
思考|哲學思考、價值觀探索、獨立思考、好奇心、人生提問、生活觀察、自我反省、想像練習
生活步調|慢生活、獨處時光、壓力管理、安靜陪伴、休息計畫、放慢腳步、專注練習、空白時間
創作抒發|創作抒發、自由書寫、音樂日記、情緒繪畫、拼貼日記、寫給未來、塗色、詩歌練習
互動偏好|互助交流、互相傾聽、分享善意、界線練習、合作學習、友善對話、溝通練習、安靜共讀
日常覺察|生活儀式、習慣記錄、散步日記、睡前回顧、晨間書寫、每日小事、小目標、生活整理
心情音景|輕音樂、自然聲、雨聲、流水聲、海浪聲、風鈴聲、城市環境音、篝火聲
@together|社交與共同活動|流星會客室|共同活動與派對|users-round|daily|想和新朋友一起完成什麼小企劃？|335
認識彼此|日常聊天、分享生活、興趣交友、文字聊天、語音聊天、匿名信件、破冰話題、今日提問、同好交流
結伴同行|語言交換、學習搭子、遊戲搭子、追番搭子、看電影、共同閱讀、共同創作、安靜自習、互相鼓勵
線上活動|音樂分享、群組活動、桌遊派對、知識討論、分享迷因、線上展覽、作品分享、共編歌單
語音派對|自由聊天、深夜電台、語言練習、故事分享、虛擬舞台、語音房間、音樂派對、讀書電台
破冰互動|靈魂默契、二選一、你了解我嗎、性格拼圖、匿名問答、表情猜謎、猜歌挑戰、故事接龍
派對遊戲|你畫我猜、誰是臥底、海龜湯、猜詞、合作推理、AI 劇本殺、虛擬桌遊、猜謎
共同計畫|一起寫作、一起畫畫、程式共學、語言共學、影片共創、OC 共創、遊戲合作、主題攝影
信件交流|心情信、提問信、音樂信、故事信、未來信、明信片、匿名祝福、每日主題信
興趣社團|讀書社、攝影社、戲劇社、動漫社、電腦社、美術社、桌遊社、音樂社、天文社
虛擬活動|虛擬咖啡廳、虛擬圖書館、線上觀星、虛擬展覽、虛擬演唱會、虛擬城市、共同小屋、虛擬形象
話題交流|冷知識、每日一問、作品推薦、分享好消息、旅遊故事、料理交換、寵物趣事、週末話題
交流練習|自我介紹、傾聽、意見交換、辯論社、主持活動、跨文化溝通、問答遊戲、交流邀請
@career|商業與職涯|明日工作室|作品集與職涯|folder|study|如果能試做一天任何工作，你會怎麼選？|216
個人發展|獨立開發、產品經理、品牌創立、設計工作室、自由接案、內容創作、自媒體、職涯探索
職場技能|行銷、電子商務、商業分析、創業交流、面試練習、作品集、開源協作、專案管理、遠端協作
產品設計|產品開發、原型設計、使用者訪談、設計研究、產品規劃、服務設計、需求分析、使用者測試
品牌|品牌故事、識別設計、品牌企劃、品牌命名、視覺系統、品牌研究、包裝設計、品牌攝影
內容|文案撰寫、電子報、部落格、內容編輯、影音製作、節目企劃、專題寫作、編輯策展
團隊合作|腦力激盪、團隊溝通、共用文件、協作工具、線上會議、會議紀錄、簡報表達、工作坊
職涯準備|履歷撰寫、模擬面試、實習心得、技能盤點、職業訪談、職涯規劃、學習路線、工作體驗
創作職業|平面設計師、插畫家、動畫師、遊戲設計師、作家、攝影師、剪輯師、配樂師
數位職業|前端工程師、軟體工程師、資料分析師、研究員、產品設計師、技術寫作、專案經理、社群經營
專案實作|個人專案、成果展示、開放原始碼、創意提案、設計提案、專案回顧、企劃書、跨領域合作
商業知識|經營管理、組織行為、市場研究、服務管理、商業模式、商業倫理、社會企業、永續經營
社會參與|志工服務、社區營造、地方創生、公益專案、文化保存、公民科技、環境教育、教育推廣
職場生活|共享工作空間、工作日誌、時間規劃、工作環境、數位工具、跨國團隊、生活平衡、辦公空間設計$stars$;
begin
 foreach line_ in array string_to_array(raw,chr(10)) loop
   a:=string_to_array(line_,'|');
   if left(line_,1)='@' then
     world:=substr(a[1],2);
     insert into warmth_stars.planets(id,category,title,about,symbol,topic,prompt,hue,approved)
       values(world,a[2],a[3],a[4],a[5],a[6],a[7],a[8]::int,true)
       on conflict(id) do update set title=excluded.title,about=excluded.about,category=excluded.category,
         symbol=excluded.symbol,topic=excluded.topic,prompt=excluded.prompt,hue=excluded.hue;
   else
     insert into warmth_stars.catalog(id,planet,section,label)
       select world||'/'||t,world,a[1],t from unnest(string_to_array(a[2],'、')) t
       on conflict(id) do update set section=excluded.section;
   end if;
 end loop;
end $seed$;
-- END generated interests

create table if not exists warmth_stars.profiles (
  person uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  handle uuid unique not null default gen_random_uuid(), version integer not null default 0,
  alias text not null default '', intro text not null default '',
  symbol smallint not null default 0 check(symbol between 0 and 11),
  cover smallint not null default 0 check(cover between 0 and 5),
  goal smallint not null default 0 check(goal between 0 and 5),
  method smallint not null default 0 check(method between 0 and 4),
  style smallint not null default 0 check(style between 0 and 4),
  mbti text not null default '', lang text not null default '',
  disclosure uuid, requests boolean not null default false
);
create table if not exists warmth_stars.picks (
  person uuid references warmth_stars.profiles(person) on delete cascade,
  pos smallint not null check(pos between 1 and 30), tag text not null,
  planet text references warmth_stars.planets(id), level smallint not null check(level between 0 and 5),
  phase smallint not null check(phase between 0 and 5),
  shown boolean not null default false, matching boolean not null default false,
  primary key(person,tag), unique(person,pos),
  check(not matching or (planet is not null and planet <> 'calm' and phase <> 2))
);
create index if not exists stars_member_cohort on warmth_echo.members(cohort,band,person);
create index if not exists stars_match_tags on warmth_stars.picks(tag,person) where matching;
create table if not exists warmth_stars.subscriptions (
  person uuid references public.warmth_link_profiles(id) on delete cascade,
  planet text references warmth_stars.planets(id) on delete cascade,
  joined timestamptz not null default clock_timestamp(), primary key(person,planet)
);
create index if not exists stars_planet_subs on warmth_stars.subscriptions(planet);
create table if not exists warmth_stars.follows (
  person uuid references public.warmth_link_profiles(id) on delete cascade,
  other uuid references public.warmth_link_profiles(id) on delete cascade,
  proof uuid not null, other_proof uuid not null,
  primary key(person,other),check(person<>other)
);
create index if not exists stars_follow_target on warmth_stars.follows(other);
alter table warmth_stars.planets enable row level security;
alter table warmth_stars.catalog enable row level security;
alter table warmth_stars.profiles enable row level security;
alter table warmth_stars.picks enable row level security;
alter table warmth_stars.subscriptions enable row level security;
alter table warmth_stars.follows enable row level security;
revoke all on all tables in schema warmth_stars from public, anon, authenticated, service_role;

-- Community text can be read by the service. Never apply this to private ciphertext.
create or replace function warmth_stars.clean(value_ text, lim integer, allow_empty boolean default true)
returns text language plpgsql immutable set search_path='' as $$
declare
  v text:=btrim(coalesce(value_,''));
  s text:=regexp_replace(lower(normalize(v,NFKC)),U&'[[:space:]\200B-\200F\202A-\202E\2060-\206F\FEFF]+','','g');
begin
  if length(v)>lim or (not allow_empty and s='') then raise exception 'LINK_BAD: 請確認字數與內容'; end if;
  perform public.warmth_link__safe(s);
  if s ~ '(https?:|www\.|@|([0-9][+().-]*){6}|[a-z0-9-]+\.(com|net|org|gg|io|tw|cn|me|app)([^a-z]|$)|(加|交換|交换|給我|给我)(line|qq|ig|微信|好友|電話|电话|住址|定位)|(我的|你的)(住址|電話|电话|手機號|手机号|地址)|驗證碼|验证码|轉帳|转账|裸照|私密照|約炮|约炮|殺了你|杀了你|援交)' then
    raise exception 'LINK_SAFETY: 請勿分享聯絡方式、敏感資訊或騷擾內容';
  end if;
  return v;
end $$;

-- Only vetted catalogue items can index public discussions. User text and
-- well-being interests are never used as topic filters for discovery.
create or replace function warmth_stars.tag_planet(tag_ text)
returns text language sql stable set search_path='' as $$
  select planet from warmth_stars.catalog where id=tag_ and planet<>'calm'
  union all select planet from warmth_stars.works where id=tag_
  limit 1
$$;
create or replace function warmth_stars.in_scope(x uuid,world text)
returns boolean language sql stable set search_path='' as $$
  select exists(select from warmth_stars.planets p where p.id=world and p.approved and
   (p.parent is null or (p.cohort=(warmth_echo.member_of(x)).cohort and
     p.band=(warmth_echo.member_of(x)).band and
     (p.owner=x or warmth_echo.allowed(x,p.owner,'daily')))))
$$;
create or replace function warmth_stars.visible(x uuid,y uuid)
returns boolean language sql stable set search_path='' as $$
  select x<>y and warmth_echo.allowed(x,y,'daily') and exists(
    select from warmth_stars.profiles p where person=y and p.disclosure=(warmth_echo.member_of(y)).proof)
$$;
create or replace function warmth_stars.matches(x uuid,y uuid)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(a.tag order by a.pos),'[]'::jsonb)
  from warmth_stars.picks a join warmth_stars.picks b using(tag)
  where a.person=x and b.person=y and a.shown and b.shown and a.matching and b.matching
$$;
-- Eligibility and blocking are hard preconditions. Use explicit preferences
-- only. Neither the free-form bio, MBTI, chat history nor well-being tags score.
create or replace function warmth_stars.score(
  shared_groups bigint,groups_ bigint,shared_tags bigint,tags_ bigint,affinity numeric,
  goal boolean,method boolean,flexible boolean,style boolean
) returns numeric language sql immutable set search_path='' as $$
  select case when shared_groups=0 then 0 else
       35.0*shared_groups/greatest(1,groups_) + 20.0*shared_tags/greatest(1,tags_)
       +15.0*coalesce(affinity,0)
       +case when goal then 15 else 0 end
       +case when method then 10 when flexible then 5 else 0 end
       +case when style then 5 else 0 end end
$$;
create or replace function warmth_stars.rank_pair(x uuid,y uuid)
returns numeric language sql stable set search_path='' as $$
  with a as (select * from warmth_stars.picks where person=x and matching),
       b as (select * from warmth_stars.picks where person=y and matching),
       all_tags as (select tag from a union select tag from b),
       same_tags as (select a.tag, abs(a.level-b.level) as diff from a join b using(tag)),
       all_planets as (select planet from a union select planet from b),
       same_planets as (select planet from a intersect select planet from b)
  select coalesce((select warmth_stars.score(
    (select count(*) from same_planets),(select count(*) from all_planets),
    (select count(*) from same_tags),(select count(*) from all_tags),
    (select avg(1.0-diff/5.0) from same_tags),p.goal=q.goal,p.method=q.method,
    4 in (p.method,q.method),p.style=q.style and p.style<>0)
    from warmth_stars.profiles p,warmth_stars.profiles q where p.person=x and q.person=y),0)
$$;
create or replace function warmth_stars.card(x uuid,y uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',p.handle,'alias',p.alias,'intro',p.intro,'symbol',p.symbol,
    'cover',p.cover,'mbti',p.mbti,'lang',p.lang,'method',p.method,'goal',p.goal,'style',p.style,
    'requests',p.requests,'common',warmth_stars.matches(x,y),
    'tags',coalesce((select jsonb_agg(k.tag order by k.pos) from warmth_stars.picks k
         where k.person=y and k.shown),'[]'::jsonb),
    'following',exists(select from warmth_stars.follows where person=x and other=y
      and proof=(warmth_echo.member_of(x)).proof and other_proof=p.disclosure))
  from warmth_stars.profiles p where p.person=y and warmth_stars.visible(x,y)
$$;

create or replace function warmth_stars.settings(x uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('version',p.version,'alias',p.alias,'intro',p.intro,'symbol',p.symbol,
    'cover',p.cover,'goal',p.goal,'method',p.method,'style',p.style,'mbti',p.mbti,'lang',p.lang,
    'discoverable',coalesce(p.disclosure=(warmth_echo.member_of(x)).proof,false),'requests',p.requests,
    'tags',coalesce((select jsonb_agg(jsonb_build_object('id',k.tag,'level',k.level,'phase',k.phase,
       'show',k.shown,'match',k.matching) order by k.pos) from warmth_stars.picks k where k.person=x),'[]'::jsonb))
  from warmth_stars.profiles p where p.person=x
$$;
revoke all on all functions in schema warmth_stars from public, anon, authenticated, service_role;

create or replace function public.warmth_link_stars(
 p_action text default 'home', p_data jsonb default '{}', p_planet text default null, p_ref uuid default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me uuid:=public.warmth_link__me();
  m warmth_echo.members:=warmth_echo.member_of(me);
  x warmth_stars.profiles;
  v jsonb; c text; key_ text; custom_ text; title_ text; detail text;
  k smallint:=0; p smallint; n integer; shown boolean; use_ boolean;
  u uuid; item warmth_stars.planets; result jsonb; visible_ boolean;
begin
  if p_action is null or p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>16000
    or p_action not in ('home','save','join','leave','request','cancel','settings','people','card','follow','unfollow','followers','following') then
    raise exception 'LINK_BAD: 請確認操作';
  end if;
  if p_action='people' or p_action in ('followers','following') then
    if m.person is null then return '[]'::jsonb; end if;
    -- Score only eligible profiles. Aggregate their picks in one pass and
    -- share the exact same weights as the live two-person queue.
    with eligible as materialized (
      select t.person,t.handle,t.goal,t.method,t.style
        from warmth_stars.profiles t join warmth_echo.members z on z.person=t.person
        where z.cohort=m.cohort and z.band=m.band and t.disclosure=z.proof and t.person<>me
        and z.checked_at<=statement_timestamp() and z.expires>statement_timestamp()
        and (z.band<>'18+')=public.warmth_link__minor(z.person)
        and not exists(select from warmth_echo.blocks b where b.person=me and b.other=z.person)
        and not exists(select from warmth_echo.blocks b where b.person=z.person and b.other=me)
        and not exists(select from public.warmth_link_blocks b where b.user_id=me and b.blocked_id=z.person)
        and not exists(select from public.warmth_link_blocks b where b.blocked_id=me and b.user_id=z.person)
        and ((z.band='18+' and not exists(select from public.warmth_link_friends f where
            (f.user_id,f.friend_id) in ((me,z.person),(z.person,me)))) or public.warmth_link__social_pair(me,z.person))
        and (p_planet is null or exists(select from warmth_stars.picks pick where pick.person=t.person
            and pick.shown and pick.matching and pick.planet=p_planet))
        and (nullif(p_data->>'tag','') is null or exists(select from warmth_stars.picks pick
            where pick.person=t.person and pick.shown and pick.matching and pick.tag=p_data->>'tag'))
        and (p_action='people' or (m.proof is not null and exists(select from warmth_stars.follows f where
          (p_action='followers' and f.person=t.person and f.other=me and f.proof=z.proof and f.other_proof=m.proof
             and warmth_stars.visible(t.person,me))
          or (p_action='following' and f.person=me and f.other=t.person and f.proof=m.proof and f.other_proof=z.proof))))
    ), mine as materialized (
      select * from warmth_stars.picks where person=me and matching
    ), groups_ as (select distinct planet from mine),
    pairs as (
      select e.person,e.handle,e.goal,e.method,e.style,count(distinct b.planet) ng,count(distinct d.planet) cg,
        count(b.tag) nt,count(a.tag) ct,avg(1.0-abs(a.level-b.level)/5.0) affinity
      from eligible e left join warmth_stars.picks b on b.person=e.person and b.matching
        left join mine a on a.tag=b.tag
        left join groups_ d on d.planet=b.planet
      group by e.person,e.handle,e.goal,e.method,e.style
    )
    select coalesce(jsonb_agg(warmth_stars.card(me,q.person) order by q.score desc,q.handle),'[]'::jsonb)
    into result from (
      -- Recheck the central visibility rule before pagination and disclosure.
      select ranked.* from (
        select g.person,g.handle,warmth_stars.score(g.cg,(select count(*) from groups_)+g.ng-g.cg,
          g.ct,(select count(*) from mine)+g.nt-g.ct,g.affinity,
          g.goal=y.goal,g.method=y.method,4 in(g.method,y.method),g.style=y.style and g.style<>0) score
        from pairs g left join warmth_stars.profiles y on y.person=me
        order by score desc,g.handle offset 0
      ) ranked where warmth_stars.visible(me,ranked.person) limit 32
    ) q;
    return result;
  end if;
  if p_action in ('follow','unfollow','card') then
    select person into u from warmth_stars.profiles where handle=p_ref;
    if p_action='unfollow' then delete from warmth_stars.follows where person=me and other=u;
    elsif u is null or not warmth_stars.visible(me,u) then raise exception 'LINK_GONE: 無法查看這張星友卡';
    elsif p_action='follow' then
      if not warmth_stars.visible(u,me) then raise exception 'LINK_FORBIDDEN: 先選擇是否展示星友卡，對方才能看見關注者'; end if;
      perform public.warmth_link__hit(me,'star-follow',25,interval '1 hour','關注次數過多');
      insert into warmth_stars.follows values(me,u,m.proof,(warmth_echo.member_of(u)).proof)
        on conflict(person,other) do update set proof=excluded.proof, other_proof=excluded.other_proof;
    end if;
    return warmth_stars.card(me,u);
  end if;
  if p_action<>'home' then
    perform pg_advisory_xact_lock(hashtextextended('star-person:'||me::text,0));
    perform public.warmth_link__hit(me,'star-edit',45,interval '1 minute','操作太快，請稍候');
  end if;
  if p_action='save' then
    insert into warmth_stars.profiles(person) values(me) on conflict do nothing;
    select * into x from warmth_stars.profiles where person=me for update;
    if x.version is distinct from (p_data->>'version')::integer then raise exception 'LINK_STALE: 興趣已在其他裝置變更，請重新載入'; end if;
    if jsonb_typeof(p_data->'tags') is distinct from 'array' or jsonb_array_length(p_data->'tags')>30 then
      raise exception 'LINK_BAD: 最多可選 30 項興趣'; end if;
    visible_:=coalesce(p_data->'discoverable'='true'::jsonb,false);
    if visible_ and m.person is null then raise exception 'LINK_FORBIDDEN: 展示星友卡前需要同齡群組核驗'; end if;
    title_:=warmth_stars.clean(p_data->>'alias',20,not visible_);
    detail:=warmth_stars.clean(p_data->>'intro',120);
    if length(coalesce(p_data->>'mbti',''))>0 and upper(p_data->>'mbti') !~ '^[EI][NS][TF][JP]$' then
      raise exception 'LINK_BAD: 請輸入四個 MBTI 字母或留空'; end if;
    update warmth_stars.profiles set version=version+1,alias=title_,intro=detail,
      handle=case when (disclosure is not null and not visible_) or (visible_ and disclosure is distinct from m.proof)
        then gen_random_uuid() else handle end,
      symbol=coalesce((p_data->>'symbol')::smallint,0),cover=coalesce((p_data->>'cover')::smallint,0),
      goal=coalesce((p_data->>'goal')::smallint,0),method=coalesce((p_data->>'method')::smallint,0),
      style=coalesce((p_data->>'style')::smallint,0),mbti=upper(coalesce(p_data->>'mbti','')),
      lang=warmth_stars.clean(p_data->>'lang',36),disclosure=case when visible_ then m.proof end,
      requests=coalesce(p_data->'requests'='true'::jsonb,false)
      where person=me;
    if x.disclosure is not null and not visible_ then
       delete from warmth_stars.follows where person=me or other=me;
    end if;
    delete from warmth_stars.picks where person=me;
    for v in select value from jsonb_array_elements(p_data->'tags') loop
      k:=k+1; key_:=v->>'id';
      select planet into c from warmth_stars.catalog where id=key_;
      if not found then select planet into c from warmth_stars.works where id=key_; end if;
      if not found then
        if key_ is null or left(key_,7)<>'custom/' then raise exception 'LINK_BAD: 未知的興趣標籤'; end if;
        custom_:=warmth_stars.clean(substr(key_,8),18,false);
        if custom_<>substr(key_,8) or custom_ ~ '[/<>]' then raise exception 'LINK_BAD: 請修改自訂興趣'; end if;
      end if;
      p:=coalesce((v->>'phase')::smallint,0);
      n:=coalesce((v->>'level')::integer,3);
      shown:=coalesce(v->'show'='true'::jsonb,false);
      use_:=coalesce(v->'match'='true'::jsonb,false) and c is not null and c<>'calm' and p<>2;
      insert into warmth_stars.picks values(me,k,key_,c,n,p,shown,use_);
    end loop;
  elsif p_action in ('join','leave','request','cancel','settings') then
    select * into item from warmth_stars.planets where id=p_planet;
    if p_action='cancel' and item.owner=me and not item.approved then
      delete from warmth_stars.planets where id=p_planet and owner=me and not approved;
    elsif p_action='leave' then
      delete from warmth_stars.subscriptions where person=me and planet=p_planet;
    elsif item.id is null or not warmth_stars.in_scope(me,p_planet) then
      raise exception 'LINK_GONE: 星球尚未開放';
    elsif p_action='join' then
      insert into warmth_stars.subscriptions(person,planet) values(me,p_planet) on conflict do nothing;
    elsif p_action='request' and item.parent is null and m.person is not null then
      perform public.warmth_link__hit(me,'star-create',2,interval '1 day','今天申請次數已滿');
      if (select count(*) from warmth_stars.planets where owner=me and not approved)>=3 then
        raise exception 'LINK_RATE: 待審的星球申請已達上限'; end if;
      insert into warmth_stars.planets(id,category,title,about,prompt,symbol,topic,hue,parent,owner,cohort,band,rule)
      values('club-'||gen_random_uuid(),item.category,warmth_stars.clean(p_data->>'name',22,false),
        warmth_stars.clean(p_data->>'about',80,false),item.prompt,item.symbol,item.topic,item.hue,item.id,me,m.cohort,m.band,
        warmth_stars.clean(p_data->>'rule',160,false));
    elsif p_action='settings' and item.owner=me then
      update warmth_stars.planets set notice=warmth_stars.clean(p_data->>'notice',200),
        rule=warmth_stars.clean(p_data->>'rule',160,false),about=warmth_stars.clean(p_data->>'about',80,false)
        where id=item.id;
    else raise exception 'LINK_FORBIDDEN: 暫時無法管理這個星球'; end if;
  end if;
  return jsonb_build_object('profile',warmth_stars.settings(me),'eligible',m.person is not null,
    'voice',coalesce(m.voice,false),'protected',public.warmth_link__minor(me),
    'joined',coalesce((select jsonb_agg(planet order by joined) from warmth_stars.subscriptions where person=me
      and warmth_stars.in_scope(me,planet)),'[]'::jsonb),
    'clubs',coalesce((select jsonb_agg(jsonb_build_object('id',h.id,'parent',h.parent,'name',h.title,'about',h.about,
       'rule',h.rule,'notice',h.notice,'mine',h.owner=me,'approved',h.approved) order by h.opened desc)
       from (select * from warmth_stars.planets w where w.parent is not null and
          (w.owner=me and not w.approved or warmth_stars.in_scope(me,w.id)) order by w.opened desc limit 80) h),'[]'::jsonb));
exception when unique_violation or check_violation or invalid_text_representation or numeric_value_out_of_range then
  raise exception 'LINK_BAD: 請檢查重複的興趣、等級與個人設定';
end $$;
revoke all on function public.warmth_link_stars(text,jsonb,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_stars(text,jsonb,text,uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
