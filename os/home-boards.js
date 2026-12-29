// The same instance owns page gestures, the React state and widget timers.
// Keep the board methods non-enumerable, as in the original Home class.
// Only local, shipped code is mixed in. No saved data supplies properties.
(() => {
  'use strict';
  class HomeBoards {
  // ================= Component Studio：組件註冊中心與常數 =================
  CSCAT = [['all', '全部'], ['time', '時間資訊'], ['char', '角色社交'], ['media', '音樂療癒'], ['life', '手帳生活'], ['rpg', '新霓市'], ['deco', '裝飾'], ['box', '容器'], ['mine', '我的預設']];
  // 尺寸：S 170×170、M 350×170、L 350×350、T 170×350
  CSZ = { S: [170, 170], M: [350, 170], L: [350, 350], T: [170, 350] };
  // [名稱, 分類, 家族, 變體, 預設尺寸, 說明, 權限, 預設設定]
  CST = {
    clock_digital: ['數字時鐘', 'time', 'clk', 'digital', 'S', '12／24 小時制、秒數、字體自訂', [], { h24: true, sec: false, font: 'orb', date: true }],
    clock_flip: ['翻頁時鐘', 'time', 'clk', 'flip', 'M', '擬真翻頁動畫，數字變化時翻頁', [], { h24: true, sec: false, font: 'orb', date: true }],
    clock_analog: ['指針時鐘', 'time', 'clk', 'analog', 'S', '錶盤、指針、玻璃材質編輯', [], { dial: 'dots', sec: true }],
    clock_world: ['世界時鐘', 'time', 'clk', 'world', 'M', '多時區顯示，自動處理夏令時間', [], { zones: ['Asia/Taipei', 'Asia/Tokyo', 'Europe/London', 'America/New_York'] }],
    calendar: ['月曆', 'time', 'grd', 'cal', 'L', '查看日期、記下當天的事件', [], { ev: {} }],
    countdown: ['倒數日', 'time', 'gen', 'count', 'S', '生日、紀念日、重要活動倒數', [], { t: '新霓市週年', d: '', yearly: true }],
    weather: ['天氣組件', 'time', 'wx', 'weather', 'M', '動態雲層、雨滴、雪花，可連動新霓市天氣', ['neon.read'], { src: 'neon', man: 'clear' }],
    moon: ['月相組件', 'time', 'wx', 'moon', 'S', '依真實日期計算月相與月齡', [], {}],
    cityinfo: ['城市資訊', 'time', 'gen', 'city', 'M', '新霓市時間、天氣與所在行政區', ['neon.read'], {}],
    news: ['新聞快訊', 'time', 'gen', 'news', 'M', '輪播新霓市的城市新聞，輕觸換下一則', ['neon.read'], {}],
    schedule: ['行程表', 'time', 'gen', 'sched', 'L', '今日行程，依時間標出進行中的項目', [], { items: [['08:30', '早餐與通勤'], ['10:00', '工作／上課'], ['12:30', '午餐'], ['19:00', '自由時間']] }],
    status: ['角色狀態', 'char', 'gen', 'status', 'M', '目前位置、心情值與正在進行的活動', ['neon.read', 'music.read'], {}],
    lastmsg: ['最新訊息', 'char', 'gen', 'msg', 'M', '顯示最近的短信與未讀數，輕觸打開短信', ['msg.read'], {}],
    moments: ['朋友圈', 'char', 'gen', 'moments', 'M', '最新的朋友圈動態，輕觸打開朋友圈', ['moments.read'], {}],
    buddy: ['桌面小人', 'char', 'art', 'buddy', 'S', '會走路、休息、睡覺，輕觸會跳起來說話', [], { name: '小霓', hue: 0 }],
    voice: ['角色語音', 'char', 'gen', 'voice', 'S', '用裝置語音朗讀你收藏的台詞', [], { lines: ['今天也辛苦了。', '記得喝水喔。', '晚安，明天見。'] }],
    player: ['迷你播放器', 'media', 'mus', 'mini', 'M', '播放、暫停、切歌；尺寸越大顯示越多', ['music.playback'], {}],
    vinyl: ['黑膠唱片機', 'media', 'mus', 'vinyl', 'L', '唱片旋轉、唱針動畫', ['music.playback'], {}],
    cassette: ['卡式錄音機', 'media', 'mus', 'cassette', 'M', '磁帶轉動、復古按鍵', ['music.playback'], {}],
    cd: ['CD 播放器', 'media', 'mus', 'cd', 'S', '透明光碟與虹彩反射', ['music.playback'], {}],
    spectrum: ['音樂頻譜', 'media', 'mus', 'spec', 'M', '依播放中的聲音即時變化', ['music.read'], {}],
    noise: ['白噪音', 'media', 'gen', 'noise', 'M', '雨聲、海浪、森林、壁爐，可定時關閉', ['music.playback'], { kind: 'rain', vol: 60 }],
    breath: ['呼吸燈', 'media', 'art', 'breath', 'S', '4-7-8、方塊呼吸的柔和光影', [], { mode: '478' }],
    aquarium: ['虛擬水族箱', 'media', 'art', 'aqua', 'M', '魚群、水草與氣泡，輕觸餵食', [], { fish: 4, fed: 0 }],
    plant: ['電子盆栽', 'media', 'art', 'plant', 'S', '每天澆水，盆栽會慢慢長大', [], { sp: 0, water: [] }],
    sticky: ['便利貼', 'life', 'txt', 'note', 'S', '自訂文字、紙張與膠帶', [], { text: '今天也要開心呀', paper: 'line', tape: true }],
    todo: ['待辦清單', 'life', 'gen', 'todo', 'L', '勾選、排序、分類，可以直接新增', [], { items: [{ t: '買牛奶', d: false, c: '生活' }, { t: '回訊息', d: false, c: '社交' }, { t: '整理房間', d: true, c: '生活' }], cat: '' }],
    moodrec: ['心情記錄', 'life', 'grd', 'mood', 'L', '選一個顏色記下今天的心情', [], { log: {} }],
    water: ['喝水提醒', 'life', 'gen', 'water', 'S', '記錄今天喝了幾杯水', [], { goal: 8, log: {} }],
    focus: ['專注計時器', 'life', 'gen', 'focus', 'S', '自訂專注與休息時間，結束時提醒', [], { f: 25, r: 5, done: {} }],
    timelab: ['時光研究所', 'life', 'gen', 'timelab', 'M', '和時光研究所 App 同一個計時：開始、暫停、跳過、今日任務與等級（要先在應用中心取得）', [], {}],
    words: ['單字卡', 'life', 'card', 'words', 'M', '日文、英文與自訂詞庫，輕觸翻面', [], { deck: 'ja', i: 0, known: {}, mine: [] }],
    polaroid: ['拍立得', 'life', 'img', 'polaroid', 'T', '放一張照片，寫下手寫文字', [], { img: '', cap: '那天的雲' }],
    habit: ['習慣日曆', 'life', 'grd', 'habit', 'M', '最多三個習慣，輕觸今天打卡', [], { habits: [{ n: '喝水', m: {} }, { n: '散步', m: {} }] }],
    idcard: ['市民身份卡', 'rpg', 'card', 'id', 'M', '新霓市市民身份證，輕觸翻面看能力', ['neon.read'], {}],
    assets: ['個人資產', 'rpg', 'gen', 'assets', 'M', '新霓市虹幣、錢包餘額與住處', ['neon.read', 'wallet.read'], {}],
    attrs: ['人物屬性', 'rpg', 'gen', 'attrs', 'L', '體力、心情與七項能力值', ['neon.read'], {}],
    talent: ['天賦卡槽', 'rpg', 'gen', 'talent', 'S', '展示你的天賦與已發現的天賦', ['neon.read'], { i: 0 }],
    minimap: ['城市小地圖', 'rpg', 'map', 'city', 'L', '目前所在區域與去過的行政區', ['neon.read'], { sel: '' }],
    transit: ['城市交通', 'rpg', 'gen', 'transit', 'M', '新霓地鐵各線下一班車的倒數', [], {}],
    butterfly: ['玻璃蝴蝶', 'deco', 'dk', 'butterfly', 'S', '半透明的玻璃翅膀', [], {}],
    droplet: ['液態水珠', 'deco', 'dk', 'droplet', 'S', '圓潤的折射水珠', [], {}],
    star: ['星星掛飾', 'deco', 'dk', 'star', 'S', '垂掛的發光星星', [], {}],
    bow: ['絲綢蝴蝶結', 'deco', 'dk', 'bow', 'S', '柔軟的緞面蝴蝶結', [], {}],
    plush: ['絨毛玩偶', 'deco', 'dk', 'plush', 'S', '毛茸茸的圓形小玩偶', [], {}],
    heart: ['虹彩愛心', 'deco', 'dk', 'heart', 'S', '帶有干涉色的愛心', [], {}],
    pearl: ['珍珠鏈', 'deco', 'dk', 'pearl', 'M', '一串柔和的珍珠', [], {}],
    washi: ['和紙膠帶', 'deco', 'dk', 'washi', 'M', '半透明的圖案膠帶', [], {}],
    lace: ['蕾絲', 'deco', 'dk', 'lace', 'M', '波浪蕾絲花邊', [], {}],
    crystal: ['水晶', 'deco', 'dk', 'crystal', 'S', '多切面的發光水晶', [], {}],
    petals: ['漂浮花瓣', 'deco', 'dk', 'petals', 'L', '緩緩飄落的花瓣', [], {}],
    sparkle: ['全息粒子', 'deco', 'dk', 'sparkle', 'L', '閃爍的全息光點', [], {}],
    pixel: ['像素貼紙', 'deco', 'dk', 'pixel', 'S', '像素風格的小愛心', [], {}],
    neontext: ['霓虹文字', 'deco', 'txt', 'neon', 'M', '自訂文字的霓虹燈管', [], { text: 'NEON CITY', bind: '' }],
    text: ['文字', 'deco', 'txt', 'plain', 'M', '自由文字，可綁定時間、天氣等數據', [], { text: '薄荷色的午後。', bind: '', size: 22, font: 'px', align: 'center' }],
    png: ['自訂圖片', 'deco', 'img', 'png', 'S', '上傳自己的 PNG 素材', [], { img: '' }],
    stack: ['智慧堆疊', 'box', 'box', 'stack', 'M', '把多個組件疊在一起，上下切換', [], { kids: [], i: 0, auto: false }],
    tabs: ['分頁容器', 'box', 'box', 'tabs', 'L', '用分頁切換不同組件', [], { kids: [], i: 0 }]
  };
  CSMAT = [['none', '無', 0], ['liquid', '液態玻璃', 0], ['frost', '磨砂玻璃', 1], ['fluff', '絨毛', 1], ['paper', '手帳紙張', 1], ['metal', '賽博金屬', 0], ['acrylic', '虹彩壓克力', 0], ['jelly', '果凍', 0], ['pearl', '珍珠母貝', 1], ['pixel', '電子像素', 0]];
  CSMATD = { liquid: '透亮高光、邊緣光暈、背景模糊', frost: '朦朧、細微顆粒', fluff: '柔軟纖維、毛流', paper: '紙紋、壓印、纖維', metal: '金屬拉絲、發光邊框', acrylic: '干涉色、透明反射', jelly: '半透明、彈性質感', pearl: '柔和珠光、細膩反射', pixel: '掃描線、像素發光', none: '只保留內容' };
  CSPAL = ['#C4B5FD', '#FF8AC8', '#7FF6FF', '#8FB8FF', '#FFC46B', '#7FF6C8', '#FF6B8A', '#F2EDE4', '#2A2E5A', '#1A1A1A'];
  CSANIM = [['none', '無'], ['breathe', '呼吸'], ['float', '漂浮'], ['spring', '彈性回饋'], ['swing', '搖晃'], ['flip', '翻頁'], ['sweep', '光線掃過'], ['spin', '旋轉'], ['particle', '粒子飄散'], ['liquid', '液態變形'], ['parallax', '視差移動'], ['audio', '音訊反應'], ['weather', '天氣聯動'], ['scan', '像素掃描'], ['bone', '骨骼動畫'], ['key', '自訂關鍵幀']];
  CSTRIGA = [['always', '持續'], ['tap', '點擊時'], ['load', '進入時'], ['music', '播放音樂時'], ['rain', '城市下雨時']];
  CSEASE = [['ease', '平滑'], ['linear', '線性'], ['spring', '彈簧'], ['inout', '緩入緩出']];
  CSLOOP = [[0, '∞'], [1, '1 次'], [2, '2 次'], [3, '3 次'], [5, '5 次']];
  CSBLEND = [['normal', '正常'], ['screen', '濾色'], ['multiply', '色彩增值'], ['overlay', '覆疊'], ['soft-light', '柔光'], ['difference', '差異化']];
  CSMASK = [['none', '無'], ['circle', '圓形'], ['round', '圓角'], ['heart', '愛心'], ['star', '星形'], ['arch', '拱門']];
  CSTRIG = [['time', '時間到達'], ['msg', '收到訊息'], ['rain', '城市下雨'], ['music', '音樂播放'], ['done', '待辦全部完成'], ['state', '角色狀態改變'], ['dist', '進入行政區']];
  CSACT = [['none', '無'], ['app', '開啟 App'], ['toggle', '切換狀態'], ['music', '播放／暫停音樂'], ['next', '切換組件內容'], ['toast', '顯示提醒'], ['anim', '播放動畫'], ['bg', '切換背景'], ['color', '切換主題色']];
  CSAPP = [['Home.dc.html', '主畫面'], ['Messages.dc.html', '短信'], ['Moments.dc.html', '朋友圈'], ['Diary.dc.html', '手帳'], ['Music.dc.html', '音樂'], ['NeonCity.dc.html', '新霓市'], ['Wallet.dc.html', '錢包'], ['Photos.dc.html', '相簿'], ['Notes.dc.html', '備忘錄'], ['Settings.dc.html', '設定']];
  CSSRC = [['', '自訂文字'], ['time.hm', '現在時間'], ['date.full', '今天日期'], ['wx.label', '城市天氣'], ['neon.day', '新霓市日數'], ['neon.coin', '新霓市虹幣'], ['wallet.coins', '錢包餘額'], ['msg.unread', '未讀短信'], ['music.title', '正在播放'], ['cz.name', '市民姓名'], ['cz.dist', '戶籍行政區'], ['todo.left', '待辦剩餘']];
  CSPERM = { 'neon.read': '讀取新霓市進度', 'music.read': '讀取播放狀態', 'music.playback': '播放聲音', 'msg.read': '讀取短信', 'moments.read': '讀取朋友圈', 'wallet.read': '讀取錢包餘額' };
  CSPRIV = ['msg.read', 'moments.read', 'wallet.read'];
  CSBG = [['night', '霓虹夜', 'radial-gradient(90% 60% at 30% 10%, #3A1E7A, rgba(58,30,122,0) 60%), radial-gradient(80% 50% at 90% 90%, #0E4A6A, rgba(14,74,106,0) 60%), linear-gradient(180deg, #0B0A24, #05040F)'],
    ['dawn', '晨霧', 'radial-gradient(80% 50% at 20% 0%, #FFD6E8, rgba(255,214,232,0) 60%), radial-gradient(70% 50% at 100% 100%, #CFE4FF, rgba(207,228,255,0) 60%), linear-gradient(180deg, #F6F0FF, #E8EEFA)'],
    ['paper', '手帳紙', 'repeating-linear-gradient(180deg, rgba(120,90,60,0) 0 27px, rgba(120,90,60,.12) 27px 28px), linear-gradient(180deg, #FBF5EA, #F2E8D6)'],
    ['grid', '霓虹格線', 'linear-gradient(rgba(65,232,255,.12) 1px, transparent 1px) 0 0/24px 24px, linear-gradient(90deg, rgba(255,79,216,.1) 1px, transparent 1px) 0 0/24px 24px, linear-gradient(180deg, #08071C, #120A2E)'],
    ['cloud', '雲端', 'radial-gradient(40% 18% at 20% 30%, rgba(255,255,255,.9), rgba(255,255,255,0)), radial-gradient(35% 14% at 75% 55%, rgba(255,255,255,.85), rgba(255,255,255,0)), linear-gradient(180deg, #9CC8FF, #DDEBFF)'],
    ['goth', '暗夜', 'radial-gradient(60% 40% at 50% 0%, rgba(160,30,70,.45), rgba(160,30,70,0)), repeating-linear-gradient(45deg, rgba(255,255,255,.025) 0 2px, transparent 2px 14px), linear-gradient(180deg, #1A0610, #0A0206)'],
    ['berry', '草莓', 'radial-gradient(4px 4px at 20px 20px, rgba(255,110,150,.35) 99%, transparent) 0 0/40px 40px, linear-gradient(180deg, #FFE8EF, #FFD3DF)']];
  CSZONE = [['Asia/Taipei', '台北'], ['Asia/Tokyo', '東京'], ['Asia/Seoul', '首爾'], ['Europe/London', '倫敦'], ['Europe/Paris', '巴黎'], ['America/New_York', '紐約'], ['America/Los_Angeles', '洛杉磯'], ['Australia/Sydney', '雪梨']];
  CSTRACK = [['Midnight Signal', 'NEON RADIO', 84, [0, 3, 7, 10], 'sq', ['#2A1E5C', '#FF4FD8']], ['薄荷色的午後', 'MINT TAPES', 92, [0, 4, 7, 11], 'tri', ['#7FF6C8', '#1E5A50']], ['Neon Rain', 'GREY LINE FM', 110, [0, 2, 3, 7], 'saw', ['#41E8FF', '#1A1446']], ['海堤日落', 'SEASIDE LOOP', 72, [0, 4, 7, 9], 'sine', ['#FFB49A', '#3A2E6A']]];
  CSNOISE = [['rain', '雨聲'], ['wave', '海浪'], ['forest', '森林'], ['fire', '壁爐']];
  CSMOOD = [['開心', '#FFD27A'], ['平靜', '#7FF6C8'], ['期待', '#FF8AC8'], ['疲倦', '#A9B4D8'], ['低落', '#7FA2E8'], ['煩躁', '#FF8A6B']];
  CSWORD = { ja: [['ありがとう', '謝謝'], ['おはよう', '早安'], ['さくら', '櫻花'], ['ゆめ', '夢想'], ['そら', '天空'], ['ほし', '星星'], ['まち', '城市'], ['あめ', '雨']], en: [['serendipity', '意外的美好'], ['luminous', '發光的'], ['drizzle', '毛毛雨'], ['wander', '漫步'], ['cozy', '溫暖舒適的'], ['horizon', '地平線'], ['whisper', '低語'], ['neon', '霓虹'] ] };
  CSPLANT = [['多肉', '#7FC8A0'], ['薄荷', '#5FD08A'], ['小雛菊', '#FFD86B']];
  CSBUD = ['今天也辛苦了。', '要不要喝口水？', '我在這裡陪你。', '外面好像要下雨了。', '休息一下也很好。', '嗨！'];
  CSDIST = [['alley', '舊巷市集', '#FFB070', '舊巷夜市 · 薄荷咖啡館 · 外送站'], ['core', '霓虹中心', '#7FB2FF', '霓虹企業集團 · 國際百貨 · Sky Garden'], ['port', '星港', '#C9A8FF', '星港劇院 · Aurora 錄音室'], ['academy', '瀾核', '#5BD3EA', '新霓科技大學 · 瀾核科技總部'], ['green', '地下灰線', '#B8A6E0', '灰線舊車站 · 無名書庫'], ['sea', '海堤', '#8ACBDD', '海月沙灘 · 月光摩天輪']];
  CSMXY = { port: [6, 14], academy: [190, 14], core: [98, 112], alley: [6, 210], green: [190, 210], sea: [98, 238] };
  CSATTR = [['cha', '魅力'], ['int', '智力'], ['phy', '體能'], ['eq', '情商'], ['cre', '創意'], ['fin', '財商'], ['hp', '健康']];
  CSJOB = { intern: ['瀾核科技', ['實習生', '助理工程師', '工程師', '資深工程師', '技術總監']], rider: ['新霓外送', ['新手騎手', '全職騎手', '金牌騎手', '組長', '站長']], fresh: ['新霓科技大學', ['新生', '大二', '大三', '大四', '研究生']], busker: ['星港街頭', ['街頭歌手', '駐唱', '簽約新人', '練習生', '出道歌手']], free: ['自由接案', ['接案新手', '小有口碑', '工作室', '品牌主理', '創業者']] };
  CSRAR = { N: '#B8BED6', R: '#7FB8FF', SR: '#C59BFF', SSR: '#FFD27A', UR: '#FF8AD8' };
  CSLINE = [['灰線', '#B8A6E0', 6, 1], ['瀾核快線', '#5BD3EA', 8, 3], ['星港線', '#C9A8FF', 10, 5], ['海堤線', '#8ACBDD', 12, 2]];
  CSWXT = { clear: ['晴朗', 23], neon: ['霓虹夜', 20], cloud: ['多雲', 21], rain: ['霓虹雨', 18], fog: ['海霧', 16], storm: ['雷雨', 17], snow: ['初雪', 2] };
  CSCTN = { yan: ['沈硯', '硯', '#6E6A8A'], bai: ['江逾白', '白', '#F0A868'], zhou: ['顧聞舟', '舟', '#7FA59B'], mom: ['媽媽', '媽', '#E8A0B0'], boss: ['林主任', '林', '#8AA0C8'], civic: ['市民服務中心', '市', '#5BD3EA'], me: ['我', '我', '#C4B5FD'] };
  // 主題模板（原創）：[id, 名稱, 系列, 說明, 價格(虹幣), 背景, 主色, 組件]
  CSPACK = [
    ['berry', 'Strawberry Diary', '草莓手帳系列', '粉色紙張、蝴蝶結、手寫時鐘與心情組件。', 0, 'berry', '#FF8AC8', [['clock_digital', 20, 70, 170, 170, 'paper', '#FF8AC8', { font: 'hand' }], ['sticky', 200, 70, 170, 170, 'paper', '#FFD3DF', { text: '今天的草莓好甜', paper: 'grid' }], ['bow', 322, 44, 60, 60, 'none', '#FF6B9A'], ['moodrec', 20, 260, 350, 350, 'paper', '#FF8AC8'], ['washi', 40, 236, 160, 50, 'none', '#FFB0C8'], ['heart', 300, 640, 70, 70, 'none', '#FF8AC8'], ['water', 20, 640, 170, 170, 'jelly', '#FF8AC8']]],
    ['neon2077', 'NEON SYSTEM 2077', '新霓市終端系列', '全息時鐘、城市雷達、新聞終端與能力面板。', 180, 'grid', '#41E8FF', [['clock_flip', 20, 64, 350, 170, 'pixel', '#41E8FF'], ['minimap', 20, 250, 350, 350, 'metal', '#41E8FF'], ['news', 20, 616, 350, 170, 'pixel', '#FF4FD8'], ['neontext', 40, 20, 310, 50, 'none', '#FF4FD8', { text: 'NEON SYSTEM' }], ['sparkle', 0, 0, 390, 844, 'none', '#7FF6FF']]],
    ['cloud', 'Cloud Paradise', '雲端療癒系列', '透明玻璃、漂浮雲朵與白噪音播放器。', 120, 'cloud', '#8FB8FF', [['weather', 20, 70, 350, 170, 'frost', '#FFFFFF'], ['breath', 20, 256, 170, 170, 'frost', '#BFE0FF'], ['plant', 200, 256, 170, 170, 'frost', '#7FC8A0'], ['noise', 20, 442, 350, 170, 'liquid', '#8FB8FF'], ['droplet', 300, 620, 70, 70, 'none', '#BFE0FF'], ['text', 20, 640, 270, 60, 'none', '#3A4A7A', { text: '慢慢來，雲也在走。', font: 'round' }]]],
    ['goth', 'Dark Sanctuary', '暗黑哥德系列', '蕾絲、銀飾、古典鐘錶與水晶。', 150, 'goth', '#C8325A', [['clock_analog', 110, 80, 170, 170, 'metal', '#C8C2D8', { dial: 'roman' }], ['lace', 20, 268, 350, 60, 'none', '#E8E2EE'], ['crystal', 30, 90, 70, 70, 'none', '#C9A8FF'], ['crystal', 290, 90, 70, 70, 'none', '#FF6B8A'], ['vinyl', 20, 340, 350, 350, 'metal', '#C8325A'], ['pearl', 20, 700, 350, 60, 'none', '#F2EDE4']]]
  ];
  CSTAL = { early: ['早起鳥', 'N'], appetite: ['好胃口', 'N'], compass: ['方向感', 'N'], tidy: ['整理控', 'N'], patient: ['耐心', 'N'], sleeper: ['好眠', 'N'], careful: ['細心', 'N'], sunny: ['樂天', 'N'], crafty: ['靈巧雙手', 'R'], social: ['社交達人', 'R'], memory: ['好記性', 'R'], thrifty: ['精打細算', 'R'], athlete: ['運動神經', 'R'], listener: ['傾聽者', 'R'], nightowl: ['夜行者', 'R'], muse: ['靈感湧現', 'SR'], stage: ['舞台魅力', 'SR'], market: ['數字直覺', 'SR'], coder: ['程式腦', 'SR'], lens: ['攝影眼', 'SR'], pitch: ['絕對音感', 'SSR'], lead: ['天生主角', 'SSR'], chef: ['料理天才', 'SSR'], poly: ['跨界奇才', 'UR'], lucky: ['幸運星', 'UR'] };
  // 組件內部圖層（依家族）
  CSLY = { bg: '背景', main: '主要內容', sub: '次要資訊', deco: '裝飾', fx: '特效', ctrl: '控制鍵' };
  CSLYF = { clk: ['bg', 'main', 'sub', 'deco'], gen: ['bg', 'main', 'sub', 'deco', 'ctrl'], grd: ['bg', 'main', 'sub', 'ctrl'], wx: ['bg', 'main', 'fx', 'deco'], mus: ['bg', 'main', 'deco', 'ctrl', 'fx'], art: ['bg', 'main', 'deco', 'fx', 'sub'], img: ['bg', 'main', 'sub'], card: ['bg', 'main', 'sub'], map: ['bg', 'main', 'sub'], dk: ['main', 'fx'], txt: ['bg', 'main', 'deco'], box: ['bg', 'ctrl'] };
  CSFONT = [['orb', '未來', "'Orbitron', 'Noto Sans TC', sans-serif"], ['round', '圓體', "'Zen Maru Gothic', 'Noto Sans TC', sans-serif"], ['serif', '明體', "'Noto Serif TC', serif"], ['hand', '手寫', "'Caveat', 'Zen Maru Gothic', cursive"], ['mono', '等寬', "ui-monospace, 'SF Mono', Menlo, monospace"], ['px', '像素', "'Silkscreen', 'Noto Sans TC', monospace"], ['sans', '黑體', "'Noto Sans TC', sans-serif"]];
  CSPAPER = [['line', '橫線'], ['grid', '方格'], ['kraft', '牛皮'], ['pink', '粉紅'], ['plain', '素面']];
  CSDIAL = [['dots', '圓點'], ['num', '數字'], ['roman', '羅馬'], ['none', '極簡']];
  // 內容設定欄位：[鍵, 類型, 名稱, 選項/範圍]
  CSFIELD = {
    clk: [['h24', 'bool', '24 小時制'], ['sec', 'bool', '顯示秒數'], ['date', 'bool', '顯示日期'], ['font', 'choice', '字體', 'font']],
    clock_analog: [['dial', 'choice', '錶盤', 'dial'], ['sec', 'bool', '秒針']],
    clock_world: [['zones', 'multi', '時區（最多 4 個）', 'zone']],
    calendar: [['ev', 'evlist', '日期與事件']],
    countdown: [['t', 'text', '名稱'], ['d', 'date', '日期'], ['yearly', 'bool', '每年重複']],
    weather: [['src', 'choice', '天氣來源', 'wxsrc'], ['man', 'choice', '手動天氣', 'wx']],
    schedule: [['items', 'list2', '行程（時間・內容）']],
    voice: [['lines', 'list1', '台詞']],
    noise: [['kind', 'choice', '聲音', 'noise'], ['vol', 'num', '音量', [0, 100]]],
    breath: [['mode', 'choice', '節奏', 'breath']],
    aquarium: [['fish', 'num', '魚的數量', [1, 8]]],
    plant: [['sp', 'choice', '品種', 'plant']],
    buddy: [['name', 'text', '名字'], ['hue', 'num', '顏色', [0, 360]]],
    sticky: [['text', 'area', '文字'], ['paper', 'choice', '紙張', 'paper'], ['tape', 'bool', '膠帶']],
    todo: [['items', 'todo', '待辦項目']],
    water: [['goal', 'num', '每日目標（杯）', [4, 12]]],
    focus: [['f', 'num', '專注（分鐘）', [5, 90]], ['r', 'num', '休息（分鐘）', [1, 30]]],
    words: [['deck', 'choice', '詞庫', 'deck'], ['mine', 'list2', '自訂詞庫（單字・意思）']],
    polaroid: [['img', 'img', '照片'], ['cap', 'text', '手寫文字']],
    habit: [['habits', 'habit', '習慣（最多 3 個）']],
    neontext: [['text', 'text', '文字'], ['bind', 'choice', '綁定數據', 'src']],
    text: [['text', 'area', '文字'], ['bind', 'choice', '綁定數據', 'src'], ['size', 'num', '字級', [10, 72]], ['font', 'choice', '字體', 'font'], ['align', 'choice', '對齊', 'align']],
    png: [['img', 'img', '圖片']],
    stack: [['kids', 'kids', '堆疊內容'], ['auto', 'bool', '自動輪播']],
    tabs: [['kids', 'kids', '分頁內容']]
  };
  CSOPT = { wxsrc: [['neon', '連動新霓市'], ['man', '手動']], breath: [['478', '4-7-8 呼吸'], ['box', '方塊呼吸']], deck: [['ja', '日文'], ['en', '英文'], ['mine', '自訂']], align: [['left', '靠左'], ['center', '置中'], ['right', '靠右']] };
  // 預設事件（依類型）
  CSDEFEV = { lastmsg: ['app', 'Messages.dc.html'], moments: ['app', 'Moments.dc.html'], cityinfo: ['app', 'NeonCity.dc.html'], assets: ['app', 'Wallet.dc.html'] };
  // ================= Component Studio 引擎 · 核心（Studio 與主畫面共用；所有成員以 cs 開頭） =================
  CS_VER = 1;
  CS_EVK = ['onClick', 'onDoubleClick', 'onLongPress', 'onSwipeLeft', 'onSwipeRight'];
  csInitState() { return { csD: this.csLoad(), csNow: Date.now(), csRt: {}, csAu: { playing: false, ti: 0, t0: 0, nz: '', nzEnd: 0 }, csLv: 0, csBars: [], csExp: '' }; }
  csNop() {}
  // ---------- 儲存 ----------
  csLS() { try { return window.localStorage; } catch (e) { return null; } }
  csGet(k) { const l = this.csLS(); try { return l ? l.getItem(k) : null; } catch (e) { return null; } }
  csPut(k, v) { const l = this.csLS(); try { if (!l) return false; l.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); return true; } catch (e) { return false; } }
  csJS(k) {
    const raw = this.csGet(k), c = this._csj || (this._csj = {});
    if (c[k] && c[k].raw === raw) return c[k].v;
    let v = null; try { v = JSON.parse(raw || 'null'); } catch (e) { v = null; }
    c[k] = { raw, v }; return v;
  }
  csDef() { return { v: 1, boards: [], cur: '', presets: [], fav: {}, owned: {}, works: [], home: [], set: { snap: true, grid: true, guides: true, low: false, rm: false } }; }
  csLoad() {
    const o = this.csJS('warmth.cs'), d = this.csDef();
    this._csRaw = this.csGet('warmth.cs');
    if (!o || typeof o !== 'object') return d;
    d.boards = (Array.isArray(o.boards) ? o.boards : []).slice(0, 12).map((b) => this.csNormBoard(b, b && b.src === 'import' ? 'import' : 'local')).filter(Boolean);
    const seen = {}; d.boards.forEach((b) => { if (seen[b.id]) b.id = this.csUid('b'); seen[b.id] = 1; });
    d.cur = typeof o.cur === 'string' ? o.cur : '';
    d.presets = (Array.isArray(o.presets) ? o.presets : []).slice(0, 40).map((p) => { const it = p && this.csNorm(p.item, 'local'); return it ? { id: this.csId(p.id) || this.csUid('p'), n: this.csStr(p.n, 16) || it.name, at: +p.at || Date.now(), item: it } : null; }).filter(Boolean);
    ['fav', 'owned'].forEach((k) => { if (o[k] && typeof o[k] === 'object') Object.keys(o[k]).slice(0, 300).forEach((x) => { d[k][this.csStr(x, 40)] = +o[k][x] || 1; }); });
    d.works = (Array.isArray(o.works) ? o.works : []).slice(0, 30).map((w) => this.csNormWork(w)).filter(Boolean);
    d.home = (Array.isArray(o.home) ? o.home : []).filter((x) => typeof x === 'string' && d.boards.some((b) => b.id === x)).slice(0, 2);
    if (o.set && typeof o.set === 'object') Object.keys(d.set).forEach((k) => { if (typeof o.set[k] === 'boolean') d.set[k] = o.set[k]; });
    return d;
  }
  csSaveNow(d) {
    clearTimeout(this._csSv); this._csSv = 0; d = d || this.state.csD;
    const raw = JSON.stringify(d), ok = this.csPut('warmth.cs', raw);
    if (ok) this._csRaw = raw; else this.csToast('裝置空間不足，畫板沒有存到');
    return ok;
  }
  csSaveSoon() { clearTimeout(this._csSv); this._csSv = setTimeout(() => this.csSaveNow(), 280); }
  // 其他 App（主畫面／Studio）改過資料時重新讀入
  csSync() { const raw = this.csGet('warmth.cs'); if (raw === this._csRaw) return false; this._csRaw = raw; this.setState({ csD: this.csLoad() }); return true; }
  // ---------- 小工具 ----------
  csUid(p) { this._csu = (this._csu || 0) + 1; return (p || 'c') + Date.now().toString(36).slice(-5) + this._csu.toString(36) + Math.floor(Math.random() * 1296).toString(36); }
  csId(v) { return String(v == null ? '' : v).replace(/[^\w-]/g, '').slice(0, 40); }
  csStr(t, n) { return String(t == null ? '' : t).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, n || 200); }
  csNum(v, a, b, d) { v = +v; if (!isFinite(v)) return d === undefined ? a : d; return Math.max(a, Math.min(b, v)); }
  csColor(c, d) { c = String(c || '').trim(); return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(c) ? c : d; }
  csImg(u) { u = String(u || ''); return u.length < 2.2e6 && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/.test(u) ? u : ''; }
  csP2(n) { return String(n).padStart(2, '0'); }
  csDayKey(d) { d = d || new Date(Date.now()); return d.getFullYear() + '-' + this.csP2(d.getMonth() + 1) + '-' + this.csP2(d.getDate()); }
  csParseDay(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : 0; }
  csHM(min) { min = Math.max(0, Math.round(+min || 0)); return this.csP2(Math.floor(min / 60) % 24) + ':' + this.csP2(min % 60); }
  csRelT(ts, now) { const m = Math.floor((now - ts) / 60000); if (!(ts > 0)) return ''; if (m < 1) return '剛剛'; if (m < 60) return m + ' 分鐘前'; if (m < 1440) return Math.floor(m / 60) + ' 小時前'; return Math.floor(m / 1440) + ' 天前'; }
  csHash(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  csRnd(seed) { let t = (seed >>> 0) || 1; return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }
  csRGB(c) {
    c = String(c || ''); let m = /^#([0-9a-f]{3})$/i.exec(c);
    if (m) return m[1].split('').map((x) => parseInt(x + x, 16));
    m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(c);
    if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
    return [196, 181, 253];
  }
  csRgba(c, a) { const r = this.csRGB(c); return 'rgba(' + r[0] + ',' + r[1] + ',' + r[2] + ',' + a + ')'; }
  csMix(c, d, t) { const a = this.csRGB(c), b = this.csRGB(d); return '#' + a.map((x, i) => Math.round(x + (b[i] - x) * t).toString(16).padStart(2, '0')).join(''); }
  csLum(c) { const r = this.csRGB(c).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * r[0] + 0.7152 * r[1] + 0.0722 * r[2]; }
  csHue(c) { const [r, g, b] = this.csRGB(c).map((x) => x / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return 260; let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return Math.round(((h * 60) + 360) % 360); }
  csFont(k) { const f = this.CSFONT.find((x) => x[0] === k); return f ? f[2] : this.CSFONT[6][2]; }
  csToast(t) { if (this.csHostToast) this.csHostToast(t); }
  // ---------- 組件預設 ----------
  csFam(type) { const T = this.CST[type]; return T ? T[2] : ''; }
  csDefMat(type) { const f = this.csFam(type); return f === 'dk' || f === 'txt' || f === 'img' ? 'none' : type === 'clock_analog' || type === 'cd' ? 'none' : 'liquid'; }
  csDefRad(type, w, h) { const f = this.csFam(type); if (f === 'dk' || f === 'txt' && type !== 'neontext') return 0; if (type === 'polaroid') return 4; if (type === 'neontext') return 18; return Math.round(Math.min(32, Math.max(14, Math.min(w, h) * 0.16))); }
  csDefAnim(type) {
    const a = { type: 'none', duration: 3, delay: 0, loop: 0, easing: 'ease', speed: 1, trigger: 'always', enabled: true, keys: null };
    if (type === 'butterfly') Object.assign(a, { type: 'float', duration: 4 });
    else if (type === 'crystal' || type === 'heart') Object.assign(a, { type: 'breathe', duration: 4 });
    else if (type === 'droplet') Object.assign(a, { type: 'liquid', duration: 6 });
    return a;
  }
  csDefKeys() { return [{ x: 0, y: 0, s: 1, r: 0, o: 1 }, { x: 0, y: -10, s: 1.06, r: -4, o: 1 }, { x: 0, y: 4, s: 0.97, r: 3, o: 0.85 }, { x: 0, y: 0, s: 1, r: 0, o: 1 }]; }
  csDefApp(type, w, h) { return { material: this.csDefMat(type), borderRadius: this.csDefRad(type, w, h), opacity: 100, blur: 22, color: '', glow: 0, shadow: this.csFam(type) === 'dk' ? 0 : 40, ink: 'auto', mask: 'none', blend: 'normal' }; }
  csNew(type, o) {
    const T = this.CST[type]; if (!T) return null;
    o = o || {};
    const sz = this.CSZ[T[4]] || [170, 170], w = o.w || sz[0], h = o.h || sz[1];
    const ev = {}; this.CS_EVK.forEach((k) => { ev[k] = { do: 'none', arg: '' }; });
    const de = this.CSDEFEV[type]; if (de) ev.onClick = { do: de[0], arg: de[1] };
    const it = {
      id: this.csUid('i'), type, version: this.CS_VER, name: T[0],
      layout: { x: o.x == null ? Math.round((390 - w) / 2) : o.x, y: o.y == null ? 140 : o.y, width: w, height: h, rotation: 0, zIndex: o.z || 1 },
      appearance: Object.assign(this.csDefApp(type, w, h), o.app || {}),
      dataBinding: { src: '' }, events: ev, animation: this.csDefAnim(type),
      permissions: { granted: T[6].filter((p) => this.CSPRIV.indexOf(p) < 0), source: 'official' },
      layers: {}, responsive: { mode: 'auto' }, locked: false, hidden: false, gid: '', parent: '', float: false, expand: false, variants: [], vi: 0,
      cfg: JSON.parse(JSON.stringify(T[7]))
    };
    if (type === 'countdown') it.cfg.d = this.csDayKey(new Date(Date.now() + 30 * 864e5));
    if (o.cfg) it.cfg = this.csNormCfg(type, Object.assign({}, it.cfg, o.cfg), it.cfg);
    return it;
  }
  // ---------- 正規化與版本遷移 ----------
  csMig0(r) {
    return { id: r.id, type: r.type || r.t, version: 1, name: r.name, layout: { x: r.x, y: r.y, width: r.w, height: r.h, rotation: r.r || r.rot || 0, zIndex: r.z || 1 },
      appearance: { material: r.mat, color: r.col || r.color, borderRadius: r.rad, opacity: r.op }, animation: r.anim ? { type: r.anim } : undefined, cfg: r.cfg || r.c, locked: r.locked, hidden: r.hidden };
  }
  csNormApp(A, base) {
    A = A || {}; const b = base;
    return { material: this.CSMAT.some((m) => m[0] === A.material) ? A.material : b.material, borderRadius: this.csNum(A.borderRadius, 0, 200, b.borderRadius), opacity: this.csNum(A.opacity, 0, 100, b.opacity), blur: this.csNum(A.blur, 0, 60, b.blur),
      color: A.color ? this.csColor(A.color, '') : '', glow: this.csNum(A.glow, 0, 60, b.glow), shadow: this.csNum(A.shadow, 0, 100, b.shadow),
      ink: ['auto', 'light', 'dark'].indexOf(A.ink) >= 0 ? A.ink : (this.csColor(A.ink, '') || 'auto'), mask: this.CSMASK.some((m) => m[0] === A.mask) ? A.mask : 'none', blend: this.CSBLEND.some((m) => m[0] === A.blend) ? A.blend : 'normal' };
  }
  csNorm(r, src) {
    if (!r || typeof r !== 'object') return null;
    if (!r.layout && (r.t || r.type) && (r.x != null || r.w != null)) r = this.csMig0(r);
    const type = this.CST[r.type] ? r.type : null; if (!type) return null;
    const base = this.csNew(type, {}), L = r.layout || {}, An = r.animation || {}, E = r.events || {}, imp = src === 'import';
    const it = base;
    it.id = this.csId(r.id) || base.id; it.name = this.csStr(r.name, 24) || base.name;
    it.layout = { x: Math.round(this.csNum(L.x, -300, 690, base.layout.x)), y: Math.round(this.csNum(L.y, -300, 1140, base.layout.y)), width: Math.round(this.csNum(L.width, 24, 390, base.layout.width)), height: Math.round(this.csNum(L.height, 24, 844, base.layout.height)), rotation: Math.round(this.csNum(L.rotation, -360, 360, 0)), zIndex: Math.round(this.csNum(L.zIndex, 0, 999, 1)) };
    it.appearance = this.csNormApp(r.appearance, this.csDefApp(type, it.layout.width, it.layout.height));
    const db = r.dataBinding || {}; it.dataBinding = { src: this.CSSRC.some((s) => s[0] === db.src) ? db.src : '' };
    this.CS_EVK.forEach((k) => { const e = E[k]; if (e && typeof e === 'object' && this.CSACT.some((a) => a[0] === e.do)) it.events[k] = { do: e.do, arg: this.csEvArg(e.do, e.arg) }; });
    const kk = Array.isArray(An.keys) && An.keys.length === 4 ? An.keys.map((q) => ({ x: Math.round(this.csNum(q && q.x, -200, 200, 0)), y: Math.round(this.csNum(q && q.y, -200, 200, 0)), s: +this.csNum(q && q.s, 0.2, 3, 1).toFixed(2), r: Math.round(this.csNum(q && q.r, -360, 360, 0)), o: +this.csNum(q && q.o, 0, 1, 1).toFixed(2) })) : null;
    it.animation = { type: this.CSANIM.some((a) => a[0] === An.type) ? An.type : base.animation.type, duration: +this.csNum(An.duration, 0.2, 30, base.animation.duration).toFixed(2), delay: +this.csNum(An.delay, 0, 10, 0).toFixed(2), loop: Math.round(this.csNum(An.loop, 0, 20, 0)),
      easing: this.CSEASE.some((x) => x[0] === An.easing) ? An.easing : 'ease', speed: +this.csNum(An.speed, 0.1, 4, 1).toFixed(2), trigger: this.CSTRIGA.some((x) => x[0] === An.trigger) ? An.trigger : 'always', enabled: An.enabled !== false, keys: kk };
    // 權限：匯入的組件一律從「未授權」開始，必須由玩家逐項同意
    const P = r.permissions || {}, need = this.csNeedOf(it.type, it.dataBinding.src);
    it.permissions = { granted: imp ? [] : (Array.isArray(P.granted) ? P.granted.filter((p) => need.indexOf(p) >= 0) : base.permissions.granted), source: imp || P.source === 'import' ? 'import' : 'official' };
    it.layers = {}; const LY = r.layers || {}; (this.CSLYF[this.csFam(type)] || []).forEach((k) => { const l = LY[k]; if (l && typeof l === 'object') it.layers[k] = { v: l.v !== false, o: Math.round(this.csNum(l.o, 0, 100, 100)) }; });
    it.responsive = { mode: (r.responsive || {}).mode === 'fixed' ? 'fixed' : 'auto' };
    it.locked = !!r.locked; it.hidden = !!r.hidden; it.gid = this.csId(r.gid); it.parent = this.csId(r.parent); it.float = !!r.float; it.expand = !!r.expand;
    it.variants = (Array.isArray(r.variants) ? r.variants : []).slice(0, 5).map((v) => (v && v.appearance ? { n: this.csStr(v.n, 10) || '變體', appearance: this.csNormApp(v.appearance, it.appearance) } : null)).filter(Boolean);
    it.vi = Math.round(this.csNum(r.vi, 0, it.variants.length, 0));
    it.cfg = this.csNormCfg(type, r.cfg, base.cfg);
    if (+r.version > this.CS_VER) it.newer = true;
    return it;
  }
  csNormArr(type, k, v) {
    if (!Array.isArray(v)) return [];
    const S = (x, n) => this.csStr(x, n);
    if (k === 'zones') return v.filter((z) => this.CSZONE.some((q) => q[0] === z)).slice(0, 4);
    if (k === 'items' && type === 'schedule') return v.filter(Array.isArray).slice(0, 12).map((x) => [/^\d{1,2}:\d{2}$/.test(x[0]) ? x[0] : '09:00', S(x[1], 30)]);
    if (k === 'items') return v.filter((x) => x && typeof x === 'object').slice(0, 30).map((x) => ({ t: S(x.t, 40), d: !!x.d, c: S(x.c, 8) })).filter((x) => x.t);
    if (k === 'lines') return v.map((x) => S(x, 60)).filter(Boolean).slice(0, 12);
    if (k === 'habits') return v.filter((x) => x && typeof x === 'object').slice(0, 3).map((x) => { const m = {}; if (x.m && typeof x.m === 'object') Object.keys(x.m).filter((q) => /^\d{4}-\d{2}-\d{2}$/.test(q)).slice(-120).forEach((q) => { m[q] = 1; }); return { n: S(x.n, 10) || '習慣', m }; });
    if (k === 'mine') return v.filter(Array.isArray).slice(0, 60).map((x) => [S(x[0], 24), S(x[1], 30)]).filter((x) => x[0]);
    if (k === 'kids') return v.map((x) => this.csId(x)).filter(Boolean).slice(0, 8);
    if (k === 'water') return v.filter((q) => /^\d{4}-\d{2}-\d{2}$/.test(q)).slice(-90);
    return [];
  }
  csNormCfg(type, c, def) {
    const out = JSON.parse(JSON.stringify(def)); if (!c || typeof c !== 'object') return out;
    Object.keys(def).forEach((k) => {
      const dv = def[k], v = c[k]; if (v === undefined) return;
      if (typeof dv === 'boolean') out[k] = !!v;
      else if (typeof dv === 'number') out[k] = this.csNum(v, -1e7, 1e7, dv);
      else if (typeof dv === 'string') out[k] = k === 'img' ? this.csImg(v) : k === 'd' ? (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : dv) : k === 'bind' ? (this.CSSRC.some((s) => s[0] === v) ? v : '') : this.csStr(v, k === 'text' ? 300 : 40);
      else if (Array.isArray(dv)) out[k] = this.csNormArr(type, k, v);
      else if (dv && typeof dv === 'object') { const o = {}; if (v && typeof v === 'object' && !Array.isArray(v)) Object.keys(v).slice(-400).forEach((x) => { const val = v[x]; o[this.csStr(x, 30)] = typeof val === 'number' ? this.csNum(val, -1e6, 1e6, 0) : this.csStr(val, 80); }); out[k] = o; }
    });
    const R = { goal: [4, 12], f: [5, 90], r: [1, 30], fish: [1, 8], vol: [0, 100], size: [10, 72], hue: [0, 360], sp: [0, 2], i: [0, 99], fed: [0, 1e6] };
    Object.keys(R).forEach((k) => { if (typeof out[k] === 'number') out[k] = Math.round(this.csNum(out[k], R[k][0], R[k][1], def[k])); });
    if (out.font !== undefined && !this.CSFONT.some((f) => f[0] === out.font)) out.font = def.font;
    if (out.paper !== undefined && !this.CSPAPER.some((f) => f[0] === out.paper)) out.paper = def.paper;
    if (out.dial !== undefined && !this.CSDIAL.some((f) => f[0] === out.dial)) out.dial = def.dial;
    if (out.kind !== undefined && !this.CSNOISE.some((f) => f[0] === out.kind)) out.kind = def.kind;
    if (out.man !== undefined && !this.CSWXT[out.man]) out.man = def.man;
    if (out.src !== undefined && ['neon', 'man'].indexOf(out.src) < 0) out.src = def.src;
    if (out.deck !== undefined && ['ja', 'en', 'mine'].indexOf(out.deck) < 0) out.deck = def.deck;
    if (out.align !== undefined && ['left', 'center', 'right'].indexOf(out.align) < 0) out.align = def.align;
    if (out.mode !== undefined && ['478', 'box'].indexOf(out.mode) < 0) out.mode = def.mode;
    return out;
  }
  csEvArg(act, a) {
    a = this.csStr(a, 80);
    if (act === 'app') return this.CSAPP.some((x) => x[0] === a) ? a : 'Home.dc.html';
    if (act === 'bg') return this.CSBG.some((x) => x[0] === a) ? a : 'night';
    if (act === 'color') return this.csColor(a, '#C4B5FD');
    if (act === 'anim') return this.CSANIM.some((x) => x[0] === a && x[0] !== 'none') ? a : 'spring';
    return act === 'toast' ? a.slice(0, 40) : '';
  }
  csNormRule(r, items, src) {
    if (!r || typeof r !== 'object' || !this.CSTRIG.some((t) => t[0] === r.when) || !this.CSACT.some((a) => a[0] === r.do)) return null;
    let arg = this.csStr(r.arg, 20);
    if (r.when === 'time' && !/^\d{2}:\d{2}$/.test(arg)) arg = '08:00';
    if (r.when === 'dist' && !this.CSDIST.some((d) => d[0] === arg)) arg = 'alley';
    return { id: this.csId(r.id) || this.csUid('r'), when: r.when, arg, do: r.do, target: items.some((i) => i.id === r.target) ? r.target : '', arg2: this.csEvArg(r.do, r.arg2), on: src === 'import' ? false : r.on !== false };
  }
  csNormBoard(b, src) {
    if (!b || typeof b !== 'object') return null;
    const items = (Array.isArray(b.items) ? b.items : []).slice(0, 60).map((x) => this.csNorm(x, src)).filter(Boolean);
    const seen = {}; items.forEach((it) => { if (seen[it.id]) it.id = this.csUid('i'); seen[it.id] = 1; });
    items.forEach((it) => { if (it.parent && !items.some((p) => p.id === it.parent && this.csFam(p.type) === 'box')) it.parent = ''; });
    items.forEach((it) => { if (this.csFam(it.type) === 'box') { const ks = (it.cfg.kids || []).filter((k) => items.some((c) => c.id === k && c.parent === it.id)); items.forEach((c) => { if (c.parent === it.id && ks.indexOf(c.id) < 0) ks.push(c.id); }); it.cfg.kids = ks.slice(0, 8); } });
    items.forEach((it) => { if (it.parent) { const p = items.find((q) => q.id === it.parent); if (!p || p.cfg.kids.indexOf(it.id) < 0) it.parent = ''; } });
    return { id: this.csId(b.id) || this.csUid('b'), v: 1, name: this.csStr(b.name, 20) || '我的畫板', bg: this.CSBG.some((x) => x[0] === b.bg) ? b.bg : 'night', bgImg: this.csImg(b.bgImg), bgImgOff: !!b.bgImgOff, color: this.csColor(b.color, '#C4B5FD'),
      items, rules: (Array.isArray(b.rules) ? b.rules : []).slice(0, 20).map((r) => this.csNormRule(r, items, src)).filter(Boolean), created: +b.created || Date.now(), updated: +b.updated || Date.now(), from: this.csStr(b.from, 30), author: this.csStr(b.author, 20), src: src === 'import' ? 'import' : (b.src === 'import' ? 'import' : '') };
  }
  csNormWork(w) {
    if (!w || typeof w !== 'object') return null;
    const imp = w.src === 'import', b = this.csNormBoard(w.board, imp ? 'import' : 'local'); if (!b) return null;
    return { id: this.csId(w.id) || this.csUid('w'), n: this.csStr(w.n, 20) || b.name, author: this.csStr(w.author, 20) || '匿名', desc: this.csStr(w.desc, 60), at: +w.at || Date.now(), src: imp ? 'import' : 'mine', board: b };
  }
  // ---------- 權限 ----------
  csBindPerm(src) { src = String(src || ''); return /^(neon|cz|wx)\./.test(src) ? 'neon.read' : /^wallet\./.test(src) ? 'wallet.read' : /^msg\./.test(src) ? 'msg.read' : /^music\./.test(src) ? 'music.read' : ''; }
  csNeedOf(type, bind) { const T = this.CST[type]; const n = T ? T[6].slice() : []; const b = this.csBindPerm(bind); if (b && n.indexOf(b) < 0) n.push(b); return n; }
  csBindOf(it) { return it.cfg && it.cfg.bind !== undefined ? it.cfg.bind : it.dataBinding.src; }
  csNeed(it) { return this.csNeedOf(it.type, this.csBindOf(it)); }
  csCan(it, p) { return !p || (it.permissions && it.permissions.granted.indexOf(p) >= 0); }
  csMissing(it) { return this.csNeed(it).filter((p) => !this.csCan(it, p)); }
  // 第一項權限是組件的主要資料來源；缺少時整個組件鎖定，其餘缺少的只在內容中標示
  csBlocked(it) { const n = this.csNeed(it), b = this.csBindPerm(this.csBindOf(it)); return (n.length && !this.csCan(it, n[0])) || (b && !this.csCan(it, b)) ? (b && !this.csCan(it, b) ? b : n[0]) : ''; }
  // ---------- 資料讀取（只在組件已授權時呼叫） ----------
  csCtx() {
    const now = Date.now();
    if (this._csx && now - this._csx.at < 1800) return this._csx;
    const ns = this.csJS('warmth.neon.save'), cz = this.csJS('warmth.neon.citizen'), cr = this.csGet('warmth.coins'), td = this.csJS('warmth.arrival.tdex');
    this._csx = { at: now, ns: ns && ns.v === 1 && ns.me ? ns : null, cz: cz && cz.v === 1 && cz.name ? cz : null, coins: cr === null ? null : Math.max(0, Math.round(+cr || 0)), tdex: Array.isArray(td) ? td.filter((x) => typeof x === 'string') : [] };
    return this._csx;
  }
  csMsgRows(n) {
    const m = this.csJS('warmth.msg'), out = []; let un = 0;
    if (m && m.convs && typeof m.convs === 'object') Object.keys(m.convs).forEach((k) => {
      const c = m.convs[k], L = c && Array.isArray(c.msgs) ? c.msgs : [], last = L[L.length - 1]; if (!last || c.arch || c.block) return;
      const T = this.CSCTN[k] || [String(k), String(k).slice(0, 1), '#5BD3EA'];
      const tx = last.t === 'img' ? '[圖片]' : last.t === 'voice' ? '[語音]' : last.t === 'pay' || last.t === 'tf' ? '[轉帳]' : last.t === 'loc' ? '[位置]' : last.t === 'sticker' ? '[貼圖]' : String(last.text || '').replace(/\s+/g, ' ');
      un += Math.max(0, +c.unread || 0);
      out.push({ k, who: T[0], mark: T[1], color: T[2], text: (last.from === 'me' ? '我：' : '') + tx, at: +last.at || 0, un: (+c.unread || 0) > 0 });
    });
    return { rows: out.sort((a, b) => b.at - a.at).slice(0, n), unread: un };
  }
  csMoRows(n) {
    const m = this.csJS('warmth.moments'), P = m && Array.isArray(m.posts) ? m.posts : [];
    return P.filter((p) => p && (p.text || p.img)).map((p) => { const T = this.CSCTN[p.by] || [String(p.by || '朋友'), String(p.by || '友').slice(0, 1), '#C9A8FF']; return { who: T[0], mark: T[1], color: T[2], text: String(p.text || '[照片]').replace(/\s+/g, ' '), at: +p.at || 0 }; }).sort((a, b) => b.at - a.at).slice(0, n);
  }
  csMusicNow() {
    const au = this.state.csAu || {};
    if (au.playing) { const t = this.CSTRACK[au.ti] || this.CSTRACK[0]; return { t: t[0], a: t[1], playing: true }; }
    const np = this.csJS('warmth.np');
    if (np && np.t && np.playing && Date.now() - (+np.at || 0) < 6 * 3600e3) return { t: String(np.t).slice(0, 40), a: String(np.a || '').slice(0, 40), playing: true };
    return { t: '', a: '', playing: false };
  }
  csWxOf(it) {
    const c = it.cfg || {};
    if (c.src === 'man' || !this.csCan(it, 'neon.read')) return c.man && this.CSWXT[c.man] ? c.man : 'clear';
    const cx = this.csCtx(); return cx.ns && this.CSWXT[cx.ns.wx] ? cx.ns.wx : (c.man || 'clear');
  }
  // 綁定數據的文字
  csBindText(src, it, now) {
    const d = new Date(now), cx = this.csCtx(), wd = '日一二三四五六';
    if (src === 'time.hm') return this.csP2(d.getHours()) + ':' + this.csP2(d.getMinutes());
    if (src === 'date.full') return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 · 週' + wd[d.getDay()];
    if (src === 'wx.label') { const k = cx.ns ? cx.ns.wx : 'clear'; return (this.CSWXT[k] || this.CSWXT.clear)[0]; }
    if (src === 'neon.day') return cx.ns ? '新霓市 · 第 ' + cx.ns.day + ' 天' : '尚未入住新霓市';
    if (src === 'neon.coin') return cx.ns ? (+cx.ns.coin || 0).toLocaleString('en-US') + ' 新霓幣' : '—';
    if (src === 'wallet.coins') return cx.coins === null ? '—' : cx.coins.toLocaleString('en-US') + ' 虹幣';
    if (src === 'msg.unread') { const u = this.csMsgRows(1).unread; return u ? u + ' 則未讀短信' : '沒有未讀短信'; }
    if (src === 'music.title') { const m = this.csMusicNow(); return m.playing ? '♪ ' + m.t : '沒有播放中的音樂'; }
    if (src === 'cz.name') return cx.cz ? cx.cz.name : '新住民';
    if (src === 'cz.dist') return cx.cz ? cx.cz.distN || '新霓市' : '尚未入城';
    if (src === 'todo.left') { const b = this.csCurBoard ? this.csCurBoard() : null; let n = 0; (b ? b.items : []).forEach((x) => { if (x.type === 'todo') n += (x.cfg.items || []).filter((t) => !t.d).length; }); return n ? '還有 ' + n + ' 件事' : '待辦都完成了'; }
    return '';
  }
  // ---------- 月相 ----------
  csMoon(now) {
    const syn = 29.530588853, age = ((((now - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) % syn) + syn) % syn, f = age / syn;
    const names = [[1.84, '新月'], [5.53, '眉月'], [9.22, '上弦月'], [12.91, '盈凸月'], [16.61, '滿月'], [20.3, '虧凸月'], [23.99, '下弦月'], [27.68, '殘月'], [30, '新月']];
    const name = names.find((n) => age < n[0])[1], ill = (1 - Math.cos(2 * Math.PI * f)) / 2;
    const R = 44, k = Math.cos(2 * Math.PI * f), rx = (Math.abs(k) * R).toFixed(2), T = '50,' + (50 - R), B = '50,' + (50 + R);
    const p = f < 0.5 ? 'M' + T + ' A' + R + ',' + R + ' 0 0 1 ' + B + ' A' + rx + ',' + R + ' 0 0 ' + (k > 0 ? 0 : 1) + ' ' + T + 'Z'
      : 'M' + T + ' A' + R + ',' + R + ' 0 0 0 ' + B + ' A' + rx + ',' + R + ' 0 0 ' + (k > 0 ? 1 : 0) + ' ' + T + 'Z';
    const toFull = ((14.765 - age) + syn) % syn;
    return { age, f, name, ill, p: ill < 0.01 ? 'M50,50Z' : p, toFull: Math.round(toFull) };
  }
  // ================= Component Studio 引擎 · 畫面資料（每個欄位都要有，空的也要給） =================
  CSICO = {
    count: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 1.5M9 2.5h6', city: 'M3 20h18M5 20V10h4v10M9 20V5h5v15M14 20v-8h5v8', news: 'M5 4h11v16H6a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1zM16 8h3v10a2 2 0 0 1-2 2M8 8h5M8 12h5M8 16h3',
    sched: 'M4 6.5h16v13H4zM4 10.5h16M8 4v4M16 4v4M8 14h3M8 17h6', status: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 20.5a7.5 7.5 0 0 1 15 0', msg: 'M4 6.5h16v10H9.5L5.5 20v-3.5H4zM8 10.5h8M8 13.5h5',
    moments: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM8.5 4l3.5 8M20.5 9.5L12 12M15 20l-3-8M3.6 15L12 12', voice: 'M11 5L6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13', noise: 'M3 12h2M7 8v8M11 5v14M15 8v8M19 10v4',
    todo: 'M4 6.5l2 2 3.5-3.5M12 7h8M4 13.5l2 2 3.5-3.5M12 14h8M12 20h8', water: 'M12 3c3.5 4.5 6 7.6 6 10.5a6 6 0 0 1-12 0C6 10.6 8.5 7.5 12 3z', focus: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l3 2M10 2.5h4',
    assets: 'M4 7.5h15a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5h11M15.5 13.5h2', attrs: 'M4 20V10M10 20V4M16 20v-7M22 20H2', talent: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.3 6L12 16.4 6.6 19.4l1.3-6L3.4 9.3l6-.7z',
    transit: 'M7 3h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM4 11h16M8 21l2-3M16 21l-2-3M8 15h.01M16 15h.01',
    play: 'M8 5v14l11-7z', pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z', next: 'M6 5l9 7-9 7zM17 5h2v14h-2z', prev: 'M18 5l-9 7 9 7zM5 5h2v14H5z', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
    timelab: 'M9.5 3.5h5M10.5 3.5v5.2L5.6 17a2.4 2.4 0 0 0 2.1 3.5h8.6a2.4 2.4 0 0 0 2.1-3.5l-4.9-8.3V3.5M7.7 13.5h8.6M12 15.4V17l1.3.9M18.5 2.8v3M17 4.3h3',
    reset: 'M4 12a8 8 0 1 0 2.3-5.7M4 4v4h4', sort: 'M7 4v16M4 17l3 3 3-3M17 20V4M14 7l3-3 3 3', stop: 'M6 6h12v12H6z'
  };
  csSz(w, h) { if (w < 140 || h < 120) return 'xs'; if (w >= 300 && h >= 300) return 'l'; if (w >= 300) return 'm'; if (h >= 300) return 't'; return 's'; }
  csRing(p, t, u, s) { p = Math.max(0, Math.min(1, p || 0)); return { on: true, s: Math.round(s), da: (p * 263.9).toFixed(1) + ' 264', t: String(t), u: u || '' }; }
  csApp(it) { return it.vi > 0 && it.variants[it.vi - 1] ? it.variants[it.vi - 1].appearance : it.appearance; }
  csBoardLight(b) { return !(b.bgImg && !b.bgImgOff) && ['dawn', 'paper', 'cloud', 'berry'].indexOf(b.bg) >= 0; }
  csBaseVM() {
    const N = this._csN || (this._csN = () => {});
    return {
      isClk: false, isGen: false, isGrd: false, isWx: false, isMus: false, isArt: false, isImg: false, isCard: false, isMap: false, isDk: false, isTxt: false, isBox: false,
      k: { dig: false, flip: false, ana: false, world: false, dateOn: false, secOn: false, font: 'inherit', fs: 40, hm: '', sec: '', ap: '', date: '', gap: 6, cards: [], cw: 30, chh: 44, cfs: 34, d: 120, marks: [], nums: [], hd: 0, md: 0, sd: 0, cols: 2, zones: [] },
      g: { lay: '', ico: '', t: '', tr: '', ring: { on: false, s: 60, da: '0 264', t: '', u: '' }, vOn: false, v: '', u: '', vs: 28, lOn: false, l: '', bars: [], rows: [], emp: { on: false, t: '', bOn: false, b: '', go: N }, chips: [], inp: { on: false, v: '', oi: N, ok: N, ph: '', add: N }, btns: [] },
      d: { cls: '', head: '', sub: '', nav: false, prev: N, next: N, cols: 7, wk: [], gap: 3, cells: [], leg: [], foot: '' },
      wx: { cls: '', sky: 'none', clouds: [], drops: [], dcls: 'wxdr', bolt: false, sun: false, moonOn: false, md: 60, mp: 'M50,50Z', t: '', n: '', loc: '', hl: '' },
      m: { cls: '', mini: false, vinyl: false, cas: false, cd: false, cov: 'none', t: '', a: '', pct: 0, pos: '', dd: 100, ps: 'paused', arm: -24, bars: [], btns: [] },
      a: { bud: { on: false, pose: '', x: 50, tt: 0, hue: 270, s: 60, fx: 1, sayOn: false, say: '', name: '' }, br: { on: false, sc: 1, tt: 4, t: '', s: '', go: N, b: '' }, aq: { on: false, aw: 300, fish: [], bub: [], food: [], t: '' }, pl: { on: false, cls: '', c: '#7FC8A0', h: 20, leaves: [], fl: false, t: '', s: '', go: N, b: '' } },
      i: { cls: '', bgi: 'none', none: false, nt: '', capOn: false, cap: '' },
      cr: { cls: '', ry: 0, word: false, id: false, deck: '', wf: '', wn: '', wb: '', wk: '', av: 'none', ini: '', name: '', no: '', dist: '', bday: '', tal: '', rc: '#fff', attrs: [], btns: [], emp: false, et: '', ego: N, eb: '' },
      p: { tiles: [], t: '', d: '' },
      dk: { butterfly: false, droplet: false, star: false, bow: false, plush: false, heart: false, pearl: false, washi: false, lace: false, crystal: false, pixel: false, ptOn: false, beads: [], px: [], pts: [], pcls: '' },
      t: { cls: '', font: 'inherit', al: 'center', jc: 'center', tape: false, fs: 16, text: '' },
      b: { tabsOn: false, tabs: [], empty: false, et: '', dotsOn: false, dots: [] },
      pf: { on: false, pts: [] }, perm: { need: false, t: '', go: N },
      kf: { x0: 0, y0: 0, s0: 1, r0: 0, o0: 1, x1: 0, y1: 0, s1: 1, r1: 0, o1: 1, x2: 0, y2: 0, s2: 1, r2: 0, o2: 1, x3: 0, y3: 0, s3: 1, r3: 0, o3: 1 }
    };
  }
  // o: { host, board, now, ed, still, x, y, w, h, z, cls, pd, live }
  csVM(it, o) {
    const T = this.CST[it.type], fam = T[2], v = this.csBaseVM(), A = this.csApp(it), L = it.layout, b = o.board || {}, rt = (this.state.csRt || {})[it.id] || {};
    const w = Math.max(24, Math.round(o.w || L.width)), h = Math.max(24, Math.round(o.h || L.height));
    const fixed = it.responsive.mode === 'fixed', dz = this.CSZ[T[4]] || [w, h], vw = fixed ? dz[0] : w, vh = fixed ? dz[1] : h, sz = this.csSz(vw, vh);
    v.id = it.id; v.u = (o.host || 's') + it.id; v.al = it.name; v.type = it.type;
    v.x = Math.round(o.x == null ? L.x : o.x); v.y = Math.round(o.y == null ? L.y : o.y); v.w = w; v.h = h; v.z = o.z == null ? L.zIndex : o.z;
    v.tf = 'rotate(' + Math.round(o.r == null ? L.rotation : o.r) + 'deg)';
    v.cls = ['f-' + fam, 'sz-' + sz, it.hidden ? (o.ed ? 'ghost' : 'hid') : '', o.cls || '', fixed ? 'rsfix' : '', rt.tp && o.live ? 'tap' : ''].filter(Boolean).join(' ');
    const c = A.color || b.color || '#C4B5FD';
    v.c = c; v.c1 = this.csRgba(c, 0.55); v.c2 = this.csRgba(c, 0.28); v.c3 = this.csRgba(c, 0.13); v.cl = this.csMix(c, '#FFFFFF', 0.45); v.cd = this.csMix(c, '#000000', 0.42);
    v.mat = A.material; v.r = Math.round(A.borderRadius); v.gl = Math.round(A.glow); v.bl = Math.round(A.blur);
    const s = A.shadow / 100; v.shd = A.material === 'none' ? 'none' : '0 ' + Math.round(3 + 14 * s) + 'px ' + Math.round(8 + 30 * s) + 'px rgba(0,0,0,' + (0.06 + 0.4 * s).toFixed(2) + ')' + (A.glow > 0 ? ', 0 0 ' + Math.round(A.glow) + 'px ' + v.c1 : '');
    const ly = {}; (this.CSLYF[fam] || []).concat(['bg', 'main', 'sub', 'deco', 'fx', 'ctrl']).forEach((k) => { const l = it.layers[k]; ly[k] = l ? (l.v ? +(l.o / 100).toFixed(2) : 0) : 1; });
    v.ly = ly; v.bgo = +((A.opacity / 100) * ly.bg).toFixed(2);
    v.ink = this.csInk(A, c, b); v.ink2 = this.csRgba(v.ink, 0.62);
    v.fs = +(13 * Math.max(0.74, Math.min(1.12, Math.min(vw, vh) / 170))).toFixed(1);
    v.mw = fixed ? vw + 'px' : '100%'; v.mh = fixed ? vh + 'px' : '100%';
    const ks = fixed ? Math.min(w / vw, h / vh) : 1; v.mt = fixed ? 'translate(' + ((w - vw * ks) / 2).toFixed(1) + 'px, ' + ((h - vh * ks) / 2).toFixed(1) + 'px) scale(' + ks.toFixed(3) + ')' : 'none';
    v.blend = A.blend || 'normal'; v.mask = this.csMaskUrl(A.mask);
    this.csAnimVM(it, v, o, rt);
    v.pd = o.pd ? (e) => o.pd(e, it.id) : this._csN;
    const blk = o.demo ? '' : this.csBlocked(it);
    if (blk) { v.perm = { need: true, t: this.CSPERM[blk] || blk, go: () => (this.csHostPerm ? this.csHostPerm(it.id) : null) }; }
    const fn = this['csF_' + fam];
    if (fn) fn.call(this, it, v, Object.assign({ rt, sz, vw, vh, blk }, o));
    return v;
  }
  csInk(A, c, b) {
    if (A.ink === 'light') return '#F4F6FF'; if (A.ink === 'dark') return '#2A2438'; if (A.ink && A.ink[0] === '#') return A.ink;
    const m = A.material;
    if (m === 'paper' || m === 'pearl') return '#3A3048';
    if (m === 'jelly' || m === 'fluff') return this.csLum(c) > 0.36 ? '#2A2438' : '#FFFFFF';
    if (m === 'metal' || m === 'pixel') return '#EEF2FF';
    return this.csBoardLight(b) ? '#2A2438' : '#F4F6FF';
  }
  csMaskUrl(k) {
    const P = { circle: '<circle cx="50" cy="50" r="50"/>', round: '<rect width="100" height="100" rx="22"/>', heart: '<path d="M50 94S2 64 2 32C2 14 16 4 29 4c9 0 17 5 21 13 4-8 12-13 21-13 13 0 27 10 27 28 0 32-48 62-48 62z"/>', star: '<path d="M50 2l14 31 34 4-25 23 7 34-30-17-30 17 7-34L2 37l34-4z"/>', arch: '<path d="M0 100V48A50 48 0 0 1 100 48v52z"/>' };
    if (!P[k]) return 'none';
    return 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none">' + P[k] + '</svg>') + '")';
  }
  csAnimVM(it, v, o, rt) {
    const An = it.animation, now = o.now || Date.now();
    let type = An.enabled ? An.type : 'none', ps = false;
    if (rt.fx && now - rt.fx.at < 1400) { type = rt.fx.type; }
    else if (An.trigger === 'tap' || An.trigger === 'load') { const st = An.trigger === 'tap' ? rt.ap : (this._csLoadAt || 0); const dur = (An.duration / An.speed) * Math.max(1, An.loop || 1) + An.delay; if (!st || now - st > dur * 1000 + 80) type = 'none'; }
    else if (An.trigger === 'music') ps = !(this.state.csAu && this.state.csAu.playing);
    else if (An.trigger === 'rain') { const k = this.csWxOf(it); ps = !(k === 'rain' || k === 'storm'); }
    if (rt.ar || o.still) type = 'none';
    if (type === 'weather') type = 'wx' + this.csWxOf(it);
    if (type === 'wxcloud') type = 'wxfog';
    const E = { ease: 'cubic-bezier(.45,0,.55,1)', linear: 'linear', spring: 'cubic-bezier(.3,1.6,.5,1)', inout: 'ease-in-out' };
    v.acl = 'csa' + (type !== 'none' ? ' an-' + type : '') + (ps ? ' ps' : '');
    v.ad = +(An.duration / An.speed).toFixed(2); v.adl = An.delay; v.ae = E[An.easing] || E.ease;
    v.ai = rt.fx && now - rt.fx.at < 1400 ? 1 : (An.loop > 0 ? An.loop : 'infinite');
    if (rt.fx && now - rt.fx.at < 1400) v.ad = 1.2;
    v.lv = type === 'audio' ? +(this.state.csLv || 0).toFixed(2) : 0;
    const P = this.state.csPar || { x: 0, y: 0 }, dep = 0.6 + (it.layout.zIndex % 5) * 0.35;
    v.px = type === 'parallax' && o.live ? Math.round(P.x * 10 * dep) : 0; v.py = type === 'parallax' && o.live ? Math.round(P.y * 10 * dep) : 0;
    const K = An.keys || this.csDefKeys(); K.forEach((q, i) => { v.kf['x' + i] = q.x; v.kf['y' + i] = q.y; v.kf['s' + i] = q.s; v.kf['r' + i] = q.r; v.kf['o' + i] = q.o; });
    if (type === 'particle') { const R = this.csRnd(this.csHash(it.id)); v.pf = { on: true, pts: Array.from({ length: 9 }, () => ({ x: Math.round(R() * 100), dl: -(R() * 4).toFixed(2), d: (3 + R() * 3).toFixed(2), s: Math.round(4 + R() * 6) })) }; }
  }
  // ---------- 時鐘 ----------
  csF_clk(it, v, o) {
    const c = it.cfg, K = v.k, va = this.CST[it.type][3], d = new Date(o.now), H = d.getHours(), M = d.getMinutes(), S = d.getSeconds(), w = o.vw, h = o.vh, p2 = (n) => this.csP2(n);
    v.isClk = true;
    K.font = this.csFont(c.font || (va === 'analog' ? 'round' : 'orb'));
    const h24 = c.h24 !== false, hh = h24 ? H : ((H + 11) % 12) + 1, wd = '日一二三四五六';
    K.hm = p2(hh) + ':' + p2(M); K.sec = p2(S); K.ap = h24 ? '' : (H < 12 ? 'AM' : 'PM');
    K.date = (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 · 週' + wd[d.getDay()];
    K.dateOn = c.date !== false && va !== 'world' && h >= 110 && !(va === 'analog' && h < w + 26);
    K.secOn = !!c.sec;
    if (va === 'digital') {
      K.dig = true; const ch = 5 + (K.secOn ? 1.3 : 0);
      K.fs = Math.max(14, Math.round(Math.min(w * 0.84 / (ch * 0.66), h * (K.dateOn ? 0.4 : 0.55))));
    } else if (va === 'flip') {
      K.flip = true;
      const ds = (p2(hh) + p2(M) + (K.secOn && w >= 300 ? p2(S) : '')).split(''), n = ds.length, seps = n > 4 ? 2 : 1;
      K.gap = w >= 300 ? 7 : 4; const avail = w - 30 - seps * Math.round(w * 0.05) - (n + seps - 1) * K.gap;
      K.cw = Math.max(12, Math.floor(Math.min(avail / n, (h - (K.dateOn ? 46 : 24)) * 0.7))); K.chh = Math.round(K.cw * 1.4); K.cfs = Math.round(K.cw * 1.12);
      const st = this._csFl || (this._csFl = {}), cards = [];
      ds.forEach((ch, i) => {
        const key = v.u + ':' + i; let r = st[key]; if (!r) r = st[key] = { n: ch, p: ch, k: 0 };
        if (r.n !== ch) { r.p = r.n; r.n = ch; r.k++; }
        const idle = r.k === 0 || o.still;
        cards.push({ cls: '', n: r.n, p: idle ? r.n : r.p, a1: idle ? 'ckIdle' : (r.k % 2 ? 'ckA1' : 'ckB1'), a2: idle ? 'ckIdle' : (r.k % 2 ? 'ckA2' : 'ckB2') });
        if (i === 1 || (i === 3 && n > 4)) cards.push({ cls: 'sep', n: '', p: '', a1: 'ckIdle', a2: 'ckIdle' });
      });
      K.cards = cards;
    } else if (va === 'analog') {
      K.ana = true; const D = Math.max(40, Math.round(Math.min(w, h - (K.dateOn ? 30 : 0)) - 22)), R = D / 2; K.d = D;
      const dial = c.dial || 'dots', marks = [], nums = [];
      for (let i = 0; i < 12; i++) {
        const a = i * 30;
        if (dial === 'none') { if (i % 3 === 0) marks.push({ cls: 'tick', a, ty: -(R - 8) }); continue; }
        if (dial === 'num' || (dial === 'roman' && i % 3 === 0)) { const rr = R - 15, rad = (a - 90) * Math.PI / 180; nums.push({ t: dial === 'roman' ? ['XII', 'III', 'VI', 'IX'][i / 3] : String(i === 0 ? 12 : i), x: (50 + (rr / D) * 100 * Math.cos(rad)).toFixed(1), y: (50 + (rr / D) * 100 * Math.sin(rad)).toFixed(1) }); }
        else if (dial === 'roman') marks.push({ cls: 'tick', a, ty: -(R - 8) });
        else marks.push({ cls: i % 3 === 0 ? 'big' : '', a, ty: -(R - 9) });
      }
      K.marks = marks; K.nums = nums;
      const secs = H * 3600 + M * 60 + S; K.sd = secs * 6; K.md = +(secs / 10).toFixed(1); K.hd = +(secs / 120).toFixed(2);
      K.secOn = c.sec !== false;
    } else {
      K.world = true; const zs = (c.zones || []).slice(0, o.sz === 's' || o.sz === 'xs' ? 2 : 4);
      K.cols = zs.length > 1 && w >= 300 ? 2 : 1;
      K.zones = (zs.length ? zs : ['Asia/Taipei']).map((z) => this.csZone(z, d, h24));
    }
  }
  csZone(tz, d, h24) {
    const nm = (this.CSZONE.find((q) => q[0] === tz) || [tz, tz])[1];
    try {
      const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' });
      const P = {}; f.formatToParts(d).forEach((p) => { P[p.type] = p.value; });
      const H = (+P.hour) % 24, Mi = +P.minute, there = Date.UTC(+P.year, +P.month - 1, +P.day, H, Mi), here = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes());
      const diff = Math.round((there - here) / 36e5 * 2) / 2, dd = Math.round((Date.UTC(+P.year, +P.month - 1, +P.day) - Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
      const hh = h24 ? H : ((H + 11) % 12) + 1;
      return { n: nm, t: this.csP2(hh) + ':' + this.csP2(Mi), d: (dd > 0 ? '明天' : dd < 0 ? '昨天' : '今天') + (diff ? ' · ' + (diff > 0 ? '+' : '') + diff + ' 小時' : ''), cls: H < 6 || H >= 19 ? 'night' : '' };
    } catch (e) { return { n: nm, t: this.csP2(d.getHours()) + ':' + this.csP2(d.getMinutes()), d: '今天', cls: '' }; }
  }
  // ---------- 一般資訊 ----------
  csF_gen(it, v, o) {
    v.isGen = true; const G = v.g, va = this.CST[it.type][3];
    G.ico = this.CSICO[va] || this.CSICO.status; G.t = it.name;
    G.lay = o.sz === 'xs' ? 'gl-xs gl-c' : '';
    const fn = this['csG_' + va]; if (fn && !o.blk) fn.call(this, it, v, o, G);
    if (o.blk) { G.vOn = false; G.lOn = false; }
  }
  csEmp(G, t, b, go) { G.emp = { on: true, t, bOn: !!b, b: b || '', go: go || this._csN }; G.vOn = false; G.lOn = false; }
  csGoBtn(href) { return () => this.csGo(href); }
  csG_count(it, v, o, G) {
    const c = it.cfg, now = new Date(o.now), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime(), wd = '日一二三四五六';
    let tg = this.csParseDay(c.d) || t0, td = new Date(tg);
    if (c.yearly) while (tg < t0) { td = new Date(td.getFullYear() + 1, td.getMonth(), td.getDate()); tg = td.getTime(); }
    const days = Math.round((tg - t0) / 864e5);
    G.t = c.t || '倒數日'; G.vOn = true; G.lOn = true;
    if (days === 0) { G.v = '就是今天'; G.u = ''; } else { G.v = String(Math.abs(days)); G.u = days > 0 ? '天' : '天前'; }
    G.l = td.getFullYear() + '.' + this.csP2(td.getMonth() + 1) + '.' + this.csP2(td.getDate()) + ' 週' + wd[td.getDay()];
    G.vs = o.sz === 'xs' ? 22 : days === 0 ? 24 : (o.sz === 'm' || o.sz === 'l' ? 56 : 46);
    if (o.sz === 's' || o.sz === 't' || o.sz === 'xs') G.lay += ' gl-c';
    if (days > 0 && o.sz !== 'xs') G.tr = days >= 7 ? Math.floor(days / 7) + ' 週 ' + (days % 7) + ' 天' : '本週';
    if (o.sz === 'l' || o.sz === 't') { const y0 = new Date(now.getFullYear(), 0, 1).getTime(), y1 = new Date(now.getFullYear() + 1, 0, 1).getTime(); G.bars = [{ n: '今年', p: Math.round((t0 - y0) / (y1 - y0) * 100), v: Math.round((t0 - y0) / (y1 - y0) * 100) + '%', c: v.c }]; G.rows = [{ cls: 'dot', c: v.c, m: '', a: '換算成小時', b: Math.max(0, days * 24 - now.getHours()) + ' 小時', go: this._csN }, { cls: 'dot', c: v.cl, m: '', a: c.yearly ? '每年重複' : '單次', b: '', go: this._csN }]; }
  }
  csG_city(it, v, o, G) {
    const ns = this.csCtx().ns; G.t = '新霓市';
    if (!ns) { this.csEmp(G, '還沒有入住新霓市', '前往入城', this.csGoBtn('Arrival.dc.html')); return; }
    const D = this.CSDIST.find((q) => q[0] === ns.dist), wx = (this.CSWXT[ns.wx] || this.CSWXT.clear)[0];
    G.tr = '第 ' + ns.day + ' 天'; G.vOn = true; G.v = this.csHM(ns.min); G.u = ''; G.vs = o.sz === 'xs' ? 22 : 34; G.lOn = true; G.l = wx + ' · ' + (D ? D[1] : '新霓市');
    if (o.sz === 's' || o.sz === 'xs') G.lay += ' gl-c';
    if (o.sz === 'm' || o.sz === 'l' || o.sz === 't') G.rows = [['天氣', wx, '#7FF6FF'], ['所在', D ? D[1] : '—', D ? D[2] : v.c], ['行動點', (ns.ap == null ? 0 : ns.ap) + ' / 10', '#FFD27A'], ['心情', Math.round(+ns.mood || 0) + ' / 100', '#FF8AC8']].slice(0, o.sz === 'm' ? 2 : 4).map((r) => ({ cls: 'dot', c: r[2], m: '', a: r[0], b: r[1], go: this._csN }));
    if (o.sz === 'm') { G.lOn = true; }
  }
  csG_news(it, v, o, G) {
    const ns = this.csCtx().ns, F = ns && Array.isArray(ns.feed) ? ns.feed.filter((f) => f && f.txt).slice(0, 30) : [];
    G.t = '新聞快訊';
    if (!ns) { this.csEmp(G, '還沒有入住新霓市', '前往入城', this.csGoBtn('Arrival.dc.html')); return; }
    if (!F.length) { this.csEmp(G, '目前沒有城市新聞'); return; }
    const i0 = (Math.floor(o.now / 7000) + (o.rt.off || 0)) % F.length, col = { TA: '#FF8AC8', '人物': '#C9A8FF', '城市': '#7FF6FF', '天氣': '#8FB8FF', '活動': '#FFD27A' };
    const n = o.sz === 'l' || o.sz === 't' ? 5 : o.sz === 'm' ? 2 : 0;
    G.tr = (i0 + 1) + ' / ' + F.length;
    if (!n) { const f = F[i0]; G.lOn = true; G.l = f.txt; G.vOn = true; G.v = f.cat || '城市'; G.u = ''; G.vs = 15; return; }
    G.rows = Array.from({ length: Math.min(n, F.length) }, (x, j) => F[(i0 + j) % F.length]).map((f) => ({ cls: 'sq', c: col[f.cat] || v.c, m: String(f.cat || '城').slice(0, 1), a: f.txt, b: '第' + (f.d || 1) + '天', go: this._csN }));
  }
  csG_sched(it, v, o, G) {
    const L = (it.cfg.items || []).slice().sort((a, b) => (a[0] < b[0] ? -1 : 1)), d = new Date(o.now), hm = this.csP2(d.getHours()) + ':' + this.csP2(d.getMinutes());
    G.t = '今日行程'; G.tr = hm;
    if (!L.length) { this.csEmp(G, '在「內容」新增今天的行程'); return; }
    let cur = -1; L.forEach((x, i) => { if (x[0] <= hm) cur = i; });
    const n = o.sz === 'l' ? 8 : o.sz === 't' ? 7 : o.sz === 'm' ? 3 : 2, st = Math.max(0, Math.min(cur, L.length - n));
    G.rows = L.slice(st, st + n).map((x, j) => ({ cls: 'dot' + (st + j === cur ? ' now' : ''), c: st + j === cur ? v.c : st + j < cur ? 'rgba(160,160,180,.6)' : v.cl, m: '', a: x[1], b: x[0] + (st + j === cur + 1 ? ' · 下一個' : ''), go: this._csN }));
  }
  csG_status(it, v, o, G) {
    const cx = this.csCtx(), ns = cx.ns, mu = this.csCan(it, 'music.read') ? this.csMusicNow() : { playing: false, t: '' };
    const D = ns ? this.CSDIST.find((q) => q[0] === ns.dist) : null;
    G.t = (cx.cz ? cx.cz.name + ' ' : '我') + '的狀態';
    const mood = ns ? Math.round(+ns.mood || 0) : null;
    G.vOn = true; G.v = D ? D[1] : '新霓市外'; G.u = ''; G.vs = o.sz === 'xs' ? 16 : 22; G.lOn = true; G.l = mu.playing ? '♪ ' + mu.t : (mood == null ? '還沒有入住新霓市' : '心情 ' + mood + ' · 體力 ' + Math.round(+ns.en || 0));
    if (o.sz !== 's' && o.sz !== 'xs') G.rows = [['所在', D ? D[1] : '—', D ? D[2] : v.c], ['心情', mood == null ? '—' : mood + ' / 100', '#FF8AC8'], ['體力', ns ? Math.round(+ns.en || 0) + ' / 100' : '—', '#7FF6C8'], ['正在聽', mu.playing ? mu.t : (this.csCan(it, 'music.read') ? '沒有播放' : '未授權'), '#C9A8FF']].slice(0, o.sz === 'm' ? 2 : 4).map((r) => ({ cls: 'dot', c: r[2], m: '', a: r[0], b: r[1], go: this._csN }));
  }
  csG_msg(it, v, o, G) {
    const n = o.sz === 'l' || o.sz === 't' ? 5 : o.sz === 'm' ? 2 : 1, M = o.demo ? { rows: [{ who: '沈硯', mark: '硯', color: '#6E6A8A', text: '晚點一起吃飯嗎？', at: o.now - 120000, un: true }, { who: '媽媽', mark: '媽', color: '#E8A0B0', text: '今天降溫，記得帶外套', at: o.now - 3600e3, un: false }, { who: '江逾白', mark: '白', color: '#F0A868', text: '[貼圖]', at: o.now - 7200e3, un: false }].slice(0, n), unread: 1 } : this.csMsgRows(n);
    G.t = '短信'; G.tr = M.unread ? M.unread + ' 則未讀' : '';
    if (!M.rows.length) { this.csEmp(G, '還沒有短信'); return; }
    G.rows = M.rows.map((r) => ({ cls: r.un ? 'now' : '', c: r.color, m: r.mark, a: r.who + '：' + r.text, b: this.csRelT(r.at, o.now), go: this._csN }));
    if (n === 1) { G.rows = [{ cls: '', c: M.rows[0].color, m: M.rows[0].mark, a: M.rows[0].who, b: this.csRelT(M.rows[0].at, o.now), go: this._csN }]; G.lOn = true; G.l = M.rows[0].text; }
  }
  csG_moments(it, v, o, G) {
    const n = o.sz === 'l' || o.sz === 't' ? 4 : o.sz === 'm' ? 2 : 1, R = o.demo ? [{ who: '顧聞舟', mark: '舟', color: '#7FA59B', text: '海堤的日落，今天特別好看。', at: o.now - 1800e3 }, { who: '江逾白', mark: '白', color: '#F0A868', text: '新歌錄完了！', at: o.now - 5400e3 }].slice(0, n) : this.csMoRows(n);
    G.t = '朋友圈';
    if (!R.length) { this.csEmp(G, '朋友圈還沒有動態'); return; }
    G.rows = R.map((r) => ({ cls: '', c: r.color, m: r.mark, a: r.who + '：' + r.text, b: this.csRelT(r.at, o.now), go: this._csN }));
    if (n === 1) { G.rows = [{ cls: '', c: R[0].color, m: R[0].mark, a: R[0].who, b: this.csRelT(R[0].at, o.now), go: this._csN }]; G.lOn = true; G.l = R[0].text; }
  }
  csG_voice(it, v, o, G) {
    const L = it.cfg.lines || [], i = L.length ? (o.rt.vi || 0) % L.length : 0;
    G.t = '角色語音'; G.tr = L.length ? (i + 1) + ' / ' + L.length : '';
    if (!L.length) { this.csEmp(G, '在「內容」新增台詞'); return; }
    G.lOn = true; G.l = '「' + L[i] + '」'; if (o.sz === 's' || o.sz === 'xs') G.lay += ' gl-c';
    G.btns = [{ cls: 'pri', t: '朗讀', ico: this.CSICO.voice, go: () => this.csSpeak(L[i]) }, { cls: 'ic', t: '下一句', ico: this.CSICO.next, go: () => this.csRtSet(it.id, { vi: i + 1 }) }];
  }
  csG_noise(it, v, o, G) {
    const c = it.cfg, au = this.state.csAu || {}, on = au.nz === it.id, nm = (this.CSNOISE.find((q) => q[0] === c.kind) || this.CSNOISE[0])[1];
    G.t = '白噪音'; G.vOn = true; G.v = nm; G.u = ''; G.vs = o.sz === 'xs' ? 16 : 24; G.lOn = true;
    const left = on && au.nzEnd ? Math.max(0, au.nzEnd - o.now) : 0;
    G.l = on ? (au.nzEnd ? '剩 ' + Math.ceil(left / 60000) + ' 分鐘' : '播放中 · 音量 ' + c.vol) : '輕觸播放';
    G.tr = on ? '播放中' : '';
    if (o.sz === 'm' || o.sz === 'l' || o.sz === 't') {
      G.chips = this.CSNOISE.map((q) => ({ t: q[1], on: String(c.kind === q[0]), go: () => this.csCfgSet(it.id, { kind: q[0] }, () => { if (on) this.csNzPlay(it.id, true); }) }));
      if (o.sz !== 'm') G.chips = G.chips.concat([[15, '15 分'], [30, '30 分'], [0, '不限']].map((q) => ({ t: '⏱ ' + q[1], on: String(on && (au.nzMin || 0) === q[0]), go: () => this.csNzTimer(it.id, q[0]) })));
    }
    if (o.sz === 's' || o.sz === 'xs') G.lay += ' gl-c';
    G.btns = [{ cls: 'pri', t: on ? '停止' : '播放', ico: on ? this.CSICO.stop : this.CSICO.play, go: () => this.csNzToggle(it.id) }];
    if (o.sz === 'm') G.btns.push({ cls: '', t: '定時 30 分', ico: this.CSICO.focus, go: () => this.csNzTimer(it.id, 30) });
  }
  csG_todo(it, v, o, G) {
    const c = it.cfg, all = c.items || [], cats = Array.from(new Set(all.map((x) => x.c).filter(Boolean))).slice(0, 4), cat = o.rt.cat || '', sort = o.rt.sort || 0;
    let L = all.map((x, i) => Object.assign({ i }, x)).filter((x) => !cat || x.c === cat);
    if (sort === 1) L.sort((a, b) => (a.d - b.d) || (a.i - b.i)); else if (sort === 2) L.sort((a, b) => (a.c < b.c ? -1 : a.c > b.c ? 1 : a.i - b.i));
    const done = all.filter((x) => x.d).length;
    G.t = '待辦清單'; G.tr = done + ' / ' + all.length;
    if (o.sz === 's' || o.sz === 'xs') {
      G.ring = this.csRing(all.length ? done / all.length : 0, all.length - done, '待完成', o.sz === 'xs' ? 46 : 70); G.lay += ' gl-c';
      const nx = all.find((x) => !x.d); G.lOn = true; G.l = nx ? nx.t : (all.length ? '全部完成了' : '還沒有待辦'); return;
    }
    const n = o.sz === 'm' ? 3 : 7;
    G.rows = L.slice(0, n).map((x) => ({ cls: 'chk csb' + (x.d ? ' done' : ''), c: v.c, m: '', a: x.t, b: x.c, go: () => this.csTodo(it.id, x.i) }));
    if (!all.length) this.csEmp(G, '還沒有待辦，從下面新增');
    if (o.sz !== 'm') {
      if (cats.length) G.chips = [{ t: '全部', on: String(!cat), go: () => this.csRtSet(it.id, { cat: '' }) }].concat(cats.map((k) => ({ t: k, on: String(cat === k), go: () => this.csRtSet(it.id, { cat: k }) })));
      G.chips.push({ t: ['↕ 預設', '↕ 未完成優先', '↕ 依分類'][sort], on: 'false', go: () => this.csRtSet(it.id, { sort: (sort + 1) % 3 }) });
      G.inp = { on: true, v: o.rt.tin || '', oi: (e) => this.csRtSet(it.id, { tin: String((e && e.target && e.target.value) || '').slice(0, 40) }), ok: (e) => { if (e && e.key === 'Enter' && !e.isComposing) this.csTodoAdd(it.id); }, ph: '新增待辦（可用 #分類）', add: () => this.csTodoAdd(it.id) };
    } else if (o.rt.add) {
      G.rows = G.rows.slice(0, 2);
      G.inp = { on: true, v: o.rt.tin || '', oi: (e) => this.csRtSet(it.id, { tin: String((e && e.target && e.target.value) || '').slice(0, 40) }), ok: (e) => { if (e && e.key === 'Enter' && !e.isComposing) this.csTodoAdd(it.id); }, ph: '新增待辦', add: () => this.csTodoAdd(it.id) };
    } else if (all.length) G.chips = [{ t: '＋ 新增', on: 'false', go: () => this.csRtSet(it.id, { add: true }) }];
  }
  csG_water(it, v, o, G) {
    const c = it.cfg, key = this.csDayKey(new Date(o.now)), n = +(c.log || {})[key] || 0, goal = c.goal || 8;
    G.t = '喝水提醒'; G.ring = this.csRing(n / goal, n, '/ ' + goal + ' 杯', o.sz === 'xs' ? 46 : o.sz === 's' ? 64 : 84);
    G.lOn = o.sz !== 'xs'; G.l = n >= goal ? '今天的目標達成了 ✦' : '還差 ' + (goal - n) + ' 杯';
    if (o.sz === 's' || o.sz === 'xs' || o.sz === 't') G.lay += ' gl-c';
    G.btns = [{ cls: 'ic', t: '少一杯', ico: this.CSICO.minus, go: () => this.csWater(it.id, -1) }, { cls: 'pri', t: '喝了一杯', ico: this.CSICO.plus, go: () => this.csWater(it.id, 1) }];
    if (o.sz === 'xs') G.btns = G.btns.slice(1);
  }
  // 時光研究所（2026-12）：和 os/TimeLab.html 共用 ../yw-timelab.js 的同一個計時、任務與等級；要先在應用中心取得（warmth.market.builtin 裡有 timelab）
  csLoadTimeLab(retry=false) {
    if (this._homeRetired || this._tlTask || (this._tlError && !retry)) return;
    const path='../yw-timelab.js';
    if (retry) {
      document.querySelector('script[data-wos-src="../yw-timelab.js"]')?.remove();
      this._tlError=false;
    }
    // Defer mounting until after the render. A failed download is retried
    // only through the widget button, never on the next clock tick.
    this._tlTask=Promise.resolve().then(()=>!this._homeRetired && window.WOS.loadScript(path))
      .catch(()=>false).then(ok=>{
        this._tlTask=null;
        if (this._homeRetired || window.WOS?.isCurrentProfile?.()===false) return;
        this._tlError=!ok || !window.YWTimeLab;
        if (this.homeVisible()) this.setState({csTl:Date.now()});
        else if (!this._tlError) { this.csTl(); this.syncHomePulse(); }
      });
    if (retry) this.setState({csTl:Date.now()});
  }
  csTl() {
    if (this._homeRetired) return null;
    const T=window.YWTimeLab;
    if (!T) { this.csLoadTimeLab(); return null; }
    if (!this._tlOn) this._tlOn = T.on((s, ev) => {
      if (this._homeRetired) return;
      this._tlS = s;
      if (ev && ev.length) this.csTlEv(ev);
      if (this._homeCovered) this.syncHomePulse();
      else if (this.csHomeBoard()) this.setState({ csTl: Date.now() });
    });
    return T;
  }
  csTlS(T) { if (!this._tlS) this._tlS = T.load(); return this._tlS; }
  csTlAct(name, arg) {
    const T = this.csTl(); if (!T) return;
    if (!T.installed()) { this.csToast('先到應用中心取得時光研究所'); return; }
    T.act(name, arg);
  }
  csTlEv(ev) {
    ev.forEach((e) => {
      if (e.k === 'done' && !e.late && !e.stop) { this.csTlChime(); this.csToast(e.ph === 'focus' ? '專注完成！休息一下吧' : '休息結束，準備下一輪'); }
      else if (e.k === 'lv') this.csToast('時光研究所升級了：Lv.' + e.lv);
    });
  }
  // 到點後多等 1.5 秒再結算：時光研究所本身開著的話，讓它自己結算（它那邊會響鈴、跳獎勵）
  csTlTick(now) {
    const T = this.csTl(); if (!T || !T.installed()) return;
    const t = this.csTlS(T).t;
    if (t && T.running(t) && !t.up && T.elapsed(t, now) >= t.dur + 1500) T.get();
  }
  csG_timelab(it, v, o, G) {
    const T = this.csTl(); G.t = '時光研究所';
    if (!T) {
      if (this._tlError) this.csEmp(G, '連不上時光研究所，請確認網路', '重試', ()=>this.csLoadTimeLab(true));
      else this.csEmp(G, '時光研究所載入中…');
      return;
    }
    if (!o.demo && !T.installed()) { this.csEmp(G, '到應用中心取得時光研究所，就能在這裡開始專注', '去應用中心', this.csGoBtn('Market.html')); return; }
    const s = this.csTlS(T), t = s.t, now = o.now, run = T.running(t), paused = !!t && !run && t.acc > 0, ph = t ? t.ph : 'focus', up = !!(t && t.up);
    const ms = !t ? T.phaseMin(s, 'focus') * 60000 : up ? T.elapsed(t, now) : T.remain(t, now);
    const frac = !t ? 0 : up ? (T.elapsed(t, now) % 3600000) / 3600000 : t.dur ? T.elapsed(t, now) / t.dur : 0;
    const sec = Math.max(0, Math.round(ms / 1000)), d = s.days[T.dayKey(now)] || { m: 0, n: 0 }, L = T.level(s.me.exp);
    const task = t && t.task ? s.tasks.find((x) => x.id === t.task) : null;
    G.tr = 'Lv.' + L.lv + ' · 今天 ' + d.n + ' 顆';
    G.ring = this.csRing(frac, this.csP2(Math.floor(sec / 60)) + ':' + this.csP2(sec % 60), ph === 'focus' ? (paused ? '暫停中' : up ? '正計時' : '專注') : '休息', o.sz === 'xs' ? 52 : o.sz === 's' ? 74 : 92);
    if (o.sz !== 'm' && o.sz !== 'l') G.lay += ' gl-c';
    const tog = { cls: 'pri', t: run ? '暫停' : paused ? '繼續' : '開始', ico: run ? this.CSICO.pause : this.CSICO.play, go: () => this.csTlAct('toggle') };
    const busy = run || paused || ph !== 'focus';
    G.btns = o.sz === 'xs' ? [tog] : [tog, busy ? { cls: 'ic', t: '跳過這一段', ico: this.CSICO.next, go: () => this.csTlAct('skip') } : { cls: 'ic', t: '打開時光研究所', ico: this.CSICO.timelab, go: this.csGoBtn('TimeLab.html') }];
    if (o.sz === 'm' || o.sz === 'l' || o.sz === 't') { G.lOn = true; G.l = task ? '正在做：' + task.t : run && ph !== 'focus' ? '休息一下，喝口水' : '今天 ' + Math.round(d.m) + ' / ' + s.cfg.goal + ' 分鐘'; }
    if (o.sz === 'l' || o.sz === 't') {
      const td = T.todayTasks(s, now).filter((x) => !T.taskDone(x, now));
      G.rows = td.slice(0, o.sz === 'l' ? 4 : 3).map((x) => { const c = T.find(T.CATS, x.cat) || T.CATS[0]; return { cls: 'chk csb', c: c[2], m: '', a: x.t, b: c[1], go: () => this.csTlAct('task', x.id) }; });
      if (!td.length) G.rows = [{ cls: 'dot', c: v.c, m: '', a: '今天的任務都完成了', b: '', go: this._csN }];
    }
  }
  csG_focus(it, v, o, G) {
    const c = it.cfg, rt = o.rt, fm = rt.fm || 'f', total = (fm === 'f' ? c.f : c.r) * 60000, run = !!rt.end, left = run ? Math.max(0, rt.end - o.now) : (rt.left != null ? rt.left : total);
    const mm = Math.floor(left / 60000), ss = Math.floor((left % 60000) / 1000), key = this.csDayKey(new Date(o.now));
    G.t = fm === 'f' ? '專注中' : '休息一下'; G.tr = '今天 ' + (+(c.done || {})[key] || 0) + ' 次';
    G.ring = this.csRing(1 - left / total, this.csP2(mm) + ':' + this.csP2(ss), fm === 'f' ? '專注' : '休息', o.sz === 'xs' ? 52 : o.sz === 's' ? 74 : 92);
    if (o.sz !== 'm' && o.sz !== 'l') G.lay += ' gl-c';
    if (o.sz === 'm' || o.sz === 'l') { G.lOn = true; G.l = run ? '保持專注，時間到會提醒你' : '專注 ' + c.f + ' 分鐘 · 休息 ' + c.r + ' 分鐘'; }
    G.btns = [{ cls: 'pri', t: run ? '暫停' : (left < total ? '繼續' : '開始'), ico: run ? this.CSICO.pause : this.CSICO.play, go: () => this.csFocus(it.id, run ? 'pause' : 'start') }, { cls: 'ic', t: '重設', ico: this.CSICO.reset, go: () => this.csFocus(it.id, 'reset') }];
    if (o.sz === 'xs') G.btns = G.btns.slice(0, 1);
  }
  csG_assets(it, v, o, G) {
    const cx = this.csCtx(), ns = cx.ns, wal = !o.demo && this.csCan(it, 'wallet.read');
    G.t = '個人資產';
    if (!ns && !wal) { this.csEmp(G, '還沒有入住新霓市', '前往入城', this.csGoBtn('Arrival.dc.html')); return; }
    const J = ns && ns.me ? this.CSJOB[ns.me.origin] : null, H = ns ? this.CSDIST.find((q) => q[0] === ns.home) : null;
    G.vOn = true; G.v = ns ? (+ns.coin || 0).toLocaleString('en-US') : '—'; G.u = '新霓幣'; G.vs = o.sz === 'xs' ? 16 : 26;
    G.lOn = true; G.l = wal ? '虹幣錢包 ' + (cx.coins === null ? '—' : cx.coins.toLocaleString('en-US')) : '虹幣錢包：需要授權才會顯示';
    if (o.sz !== 's' && o.sz !== 'xs') G.rows = [['住處', H ? H[1] : '—', H ? H[2] : v.c], ['職業', J ? J[0] + ' · ' + J[1][Math.min(4, +ns.job || 0)] : '—', '#FFD27A'], ['粉絲', ns ? (+ns.fans || 0) + ' 人' : '—', '#FF8AC8']].slice(0, o.sz === 'm' ? 2 : 3).map((r) => ({ cls: 'dot', c: r[2], m: '', a: r[0], b: r[1], go: this._csN }));
    if (!wal && !o.demo && o.sz !== 'xs') G.chips = [{ t: '授權讀取錢包', on: 'false', go: () => (this.csHostPerm ? this.csHostPerm(it.id) : null) }];
  }
  csG_attrs(it, v, o, G) {
    const cx = this.csCtx(), ns = cx.ns, at = ns ? ns.attr || {} : cx.cz ? cx.cz.attrs || {} : null;
    G.t = '人物屬性';
    if (!at) { this.csEmp(G, '還沒有入城登記', '前往入城', this.csGoBtn('Arrival.dc.html')); return; }
    const C = ['#FF8AC8', '#8FB8FF', '#7FF6C8', '#FFD27A', '#C9A8FF', '#FFB070', '#7FF6FF'];
    let bars = this.CSATTR.map((a, i) => ({ n: a[1], p: Math.min(100, Math.round(+at[a[0]] || 0)), v: Math.round(+at[a[0]] || 0), c: C[i] }));
    if (ns) bars = [{ n: '體力', p: Math.round(+ns.en || 0), v: Math.round(+ns.en || 0), c: '#7FF6C8' }, { n: '飽足', p: Math.round(+ns.food || 0), v: Math.round(+ns.food || 0), c: '#FFD27A' }, { n: '心情', p: Math.round(+ns.mood || 0), v: Math.round(+ns.mood || 0), c: '#FF8AC8' }].concat(bars);
    G.bars = bars.slice(0, o.sz === 'l' || o.sz === 't' ? 10 : o.sz === 'm' ? 4 : 3);
    G.tr = ns ? '第 ' + ns.day + ' 天' : '入城時';
  }
  csG_talent(it, v, o, G) {
    const cx = this.csCtx(), cz = cx.cz;
    G.t = '天賦';
    if (!cz || !cz.tal) { this.csEmp(G, '還沒有入城登記', '前往入城', this.csGoBtn('Arrival.dc.html')); return; }
    const L = [cz.tal.id].concat(cx.tdex.filter((x) => x !== cz.tal.id && this.CSTAL[x])), i = (o.rt.ti || 0) % L.length, id = L[i], T = this.CSTAL[id] || [cz.tal.name || '天賦', cz.tal.r || 'N'];
    G.tr = L.length + ' / 25'; G.vOn = true; G.v = T[0]; G.u = ''; G.vs = o.sz === 'xs' ? 15 : 22; G.lOn = true; G.l = T[1] + ' · ' + (i === 0 ? '你的天賦' : '已發現的天賦');
    G.lay += ' gl-c'; G.ring = this.csRing(L.length / 25, T[1], '', o.sz === 'xs' ? 40 : 58);
    if (o.sz === 'l' || o.sz === 't') { G.lay = G.lay.replace(' gl-c', ''); G.rows = L.slice(0, 6).map((k, j) => { const q = this.CSTAL[k] || [cz.tal.name, cz.tal.r]; return { cls: 'dot' + (j === i ? ' now' : ''), c: this.CSRAR[q[1]] || v.c, m: '', a: q[0], b: q[1], go: this._csN }; }); }
  }
  csG_transit(it, v, o, G) {
    const d = new Date(o.now), m = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
    G.t = '新霓地鐵'; G.tr = this.csP2(d.getHours()) + ':' + this.csP2(d.getMinutes());
    const n = o.sz === 's' || o.sz === 'xs' ? 2 : 4;
    G.rows = this.CSLINE.slice(0, n).map((L) => { const nx = Math.ceil(L[2] - ((m + L[3]) % L[2])) % L[2]; return { cls: 'dot', c: L[1], m: '', a: L[0], b: (nx === 0 ? '進站中' : nx + ' 分') + (o.sz === 's' || o.sz === 'xs' ? '' : ' · 之後 ' + (nx + L[2]) + ' 分'), go: this._csN }; });
  }
  // ---------- 格狀 ----------
  csF_grd(it, v, o) {
    v.isGrd = true; const D = v.d, va = this.CST[it.type][3], now = new Date(o.now), today = this.csDayKey(now), wd = '日一二三四五六';
    if (va === 'cal') {
      const off = o.rt.mo || 0, base = new Date(now.getFullYear(), now.getMonth() + off, 1), y = base.getFullYear(), mo = base.getMonth(), first = base.getDay(), nd = new Date(y, mo + 1, 0).getDate(), ev = it.cfg.ev || {}, sel = o.rt.sd || '';
      D.head = y + ' 年 ' + (mo + 1) + ' 月'; D.sub = off ? '' : '今天 ' + (now.getMonth() + 1) + '/' + now.getDate(); D.nav = o.sz !== 'xs';
      D.prev = () => this.csRtSet(it.id, { mo: off - 1 }); D.next = () => this.csRtSet(it.id, { mo: off + 1 });
      D.wk = wd.split('').map((t) => ({ t })); D.cols = 7; D.gap = o.sz === 'l' ? 4 : 2;
      const rows = Math.ceil((first + nd) / 7), cells = [];
      for (let i = 0; i < rows * 7; i++) {
        const dn = i - first + 1, dt = new Date(y, mo, dn), k = this.csDayKey(dt), inM = dn >= 1 && dn <= nd;
        cells.push({ cls: (inM ? '' : 'dim') + (k === today ? ' today' : '') + (k === sel ? ' sel' : ''), bg: 'transparent', t: String(dt.getDate()), dot: ev[k] ? v.c : 'transparent', al: (dt.getMonth() + 1) + ' 月 ' + dt.getDate() + ' 日' + (ev[k] ? '：' + ev[k] : ''), go: () => this.csRtSet(it.id, { sd: sel === k ? '' : k }) });
      }
      D.cells = cells; D.cls = o.sz === 'l' ? '' : 'cmp';
      D.foot = sel ? (sel.slice(5).replace('-', '/') + '　' + (ev[sel] || '這天沒有記事')) : (o.sz === 'l' ? Object.keys(ev).filter((k) => k >= today).sort().slice(0, 1).map((k) => '下一個：' + k.slice(5).replace('-', '/') + ' ' + ev[k])[0] || '輕觸日期查看記事' : '');
    } else if (va === 'mood') {
      const log = it.cfg.log || {}, pick = log[today];
      D.head = '今天的心情'; D.sub = pick != null && this.CSMOOD[pick] ? this.CSMOOD[pick][0] : '還沒記錄';
      D.leg = this.CSMOOD.map((m, i) => ({ t: m[0], c: m[1], on: String(pick === i), go: () => this.csMood(it.id, i) }));
      const n = o.sz === 'l' || o.sz === 't' ? 35 : o.sz === 'm' ? 14 : 0, cells = [];
      for (let i = n - 1; i >= 0; i--) { const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i), k = this.csDayKey(dt), p = log[k]; cells.push({ cls: 'mood' + (k === today ? ' today' : ''), bg: p != null && this.CSMOOD[p] ? this.CSMOOD[p][1] : 'rgba(127,127,127,.14)', t: n > 14 ? String(dt.getDate()) : '', dot: 'transparent', al: (dt.getMonth() + 1) + '/' + dt.getDate() + (p != null && this.CSMOOD[p] ? ' ' + this.CSMOOD[p][0] : ''), go: this._csN }); }
      D.cells = cells; D.cols = 7; D.gap = 4; D.wk = []; D.cls = o.sz === 'm' ? 'cmp' : 'md';
      D.foot = n ? '這段時間記錄了 ' + Object.keys(log).filter((k) => k > this.csDayKey(new Date(now.getTime() - n * 864e5))).length + ' 天' : '';
    } else {
      const H = it.cfg.habits || [], days = [], cells = [];
      for (let i = 6; i >= 0; i--) days.push(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i));
      D.head = '習慣日曆'; D.sub = (days[0].getMonth() + 1) + '/' + days[0].getDate() + ' – ' + (now.getMonth() + 1) + '/' + now.getDate();
      D.wk = days.map((dt) => ({ t: wd[dt.getDay()] })); D.cols = 7; D.gap = 3; D.cls = 'cmp';
      H.forEach((hb, hi) => {
        let st = 0; for (let i = 0; i < 400; i++) { const k = this.csDayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)); if (hb.m[k]) st++; else if (i > 0) break; }
        cells.push({ cls: 'lbl', bg: 'transparent', t: hb.n + (st ? ' · 連續 ' + st + ' 天' : ''), dot: 'transparent', al: hb.n, go: this._csN });
        days.forEach((dt) => { const k = this.csDayKey(dt), on = !!hb.m[k]; cells.push({ cls: 'hz' + (k === today ? ' today' : ''), bg: on ? v.c : 'rgba(127,127,127,.14)', t: on ? '✓' : '', dot: 'transparent', al: hb.n + ' ' + (dt.getMonth() + 1) + '/' + dt.getDate() + (on ? ' 已完成' : ''), go: () => this.csHabit(it.id, hi, k) }); });
      });
      D.cells = cells; D.foot = H.length ? '' : '在「內容」新增習慣';
    }
  }
  // ---------- 天氣、月相 ----------
  csF_wx(it, v, o) {
    v.isWx = true; const W = v.wx, va = this.CST[it.type][3], R = this.csRnd(this.csHash(it.id) + 7);
    if (va === 'moon') {
      const m = this.csMoon(o.now); W.cls = 'mn' + (o.sz === 'm' || o.sz === 'l' ? '' : ' sq');
      W.sky = 'radial-gradient(80% 70% at 75% 30%, rgba(120,110,200,.35), rgba(0,0,0,0) 70%), linear-gradient(180deg, #0B0D24, #1A1640)';
      W.moonOn = true; W.md = Math.round(Math.min(o.vw, o.vh) * (o.sz === 'm' ? 0.62 : 0.56)); W.mp = m.p;
      W.t = m.name; W.n = '月齡 ' + m.age.toFixed(1) + ' 天'; W.loc = o.sz === 'xs' ? '' : '亮度 ' + Math.round(m.ill * 100) + '%'; W.hl = o.sz === 'm' || o.sz === 'l' ? (m.toFull ? '距離滿月 ' + m.toFull + ' 天' : '今晚是滿月') : '';
      v.ink = '#F4F2FF'; v.ink2 = 'rgba(244,242,255,.66)';
      W.drops = Array.from({ length: 10 }, () => ({ x: Math.round(R() * 100), h: 2, d: (2 + R() * 3).toFixed(2), dl: -(R() * 4).toFixed(2) })); W.dcls = 'wxsn'; return;
    }
    const k = this.csWxOf(it), X = this.CSWXT[k] || this.CSWXT.clear, cx = this.csCtx(), ns = it.cfg.src !== 'man' && this.csCan(it, 'neon.read') ? cx.ns : null;
    const hr = ns ? Math.floor((+ns.min || 480) / 60) % 24 : new Date(o.now).getHours(), night = hr < 6 || hr >= 19, day = ns ? ns.day : Math.floor(o.now / 864e5);
    const tv = X[1] + ((this.csHash('t' + day) % 5) - 2) + Math.round(3 * Math.sin((hr - 9) / 24 * 2 * Math.PI));
    const SK = { clear: night ? 'linear-gradient(180deg, #0B1640, #24306A 70%, #3A3A7A)' : 'linear-gradient(180deg, #4A92F0, #8EC5FF 65%, #CBE6FF)', neon: 'radial-gradient(70% 60% at 70% 110%, rgba(255,79,216,.55), rgba(255,79,216,0) 70%), linear-gradient(180deg, #1A0B3A, #3A1466 70%, #5A1E7A)', cloud: night ? 'linear-gradient(180deg, #1E2440, #3A4566)' : 'linear-gradient(180deg, #7D93B8, #B8C6DE)', rain: night ? 'linear-gradient(180deg, #141A30, #2C3654)' : 'linear-gradient(180deg, #4A5A7C, #7D8CA8)', fog: night ? 'linear-gradient(180deg, #2A3040, #4A5262)' : 'linear-gradient(180deg, #A2ADBD, #D8DEE6)', storm: 'linear-gradient(180deg, #121628, #2E3552)', snow: night ? 'linear-gradient(180deg, #2A3656, #56688E)' : 'linear-gradient(180deg, #A9C0E0, #EAF0F8)' };
    W.sky = SK[k] || SK.clear; W.sun = k === 'clear' && !night;
    if (k === 'clear' && night) { const m = this.csMoon(o.now); W.moonOn = true; W.md = Math.round(Math.min(o.vw, o.vh) * 0.36); W.mp = m.p; }
    const nc = { cloud: 4, rain: 3, storm: 4, fog: 5, snow: 3, neon: 2, clear: night ? 0 : 1 }[k] || 0;
    W.clouds = Array.from({ length: nc }, (x, i) => ({ x: Math.round(R() * 70) - 5, y: Math.round(8 + R() * 45), s: Math.round(60 + R() * 70), h: Math.round(16 + R() * 14), o: (k === 'fog' ? 0.45 : k === 'storm' || k === 'rain' ? 0.5 : 0.85).toFixed(2), d: Math.round(24 + R() * 24), dl: -Math.round(R() * 30) }));
    if (k === 'rain' || k === 'storm' || k === 'neon') { W.drops = Array.from({ length: o.still ? 8 : 16 }, () => ({ x: Math.round(R() * 100), h: Math.round(10 + R() * 12), d: (0.55 + R() * 0.4).toFixed(2), dl: -(R() * 2).toFixed(2) })); W.dcls = k === 'neon' ? 'wxdr neon' : 'wxdr'; }
    if (k === 'snow') { W.drops = Array.from({ length: 12 }, () => ({ x: Math.round(R() * 100), h: Math.round(4 + R() * 3), d: (4 + R() * 4).toFixed(2), dl: -(R() * 6).toFixed(2) })); W.dcls = 'wxsn'; }
    W.bolt = k === 'storm';
    W.t = tv + '°'; W.n = X[0]; W.loc = ns ? (this.CSDIST.find((q) => q[0] === ns.dist) || ['', '新霓市'])[1] + ' · 新霓市' : (it.cfg.src === 'man' ? '手動設定' : '新霓市'); W.hl = o.sz === 'xs' ? '' : '高 ' + (X[1] + 3) + '° · 低 ' + (X[1] - 4) + '°';
    W.cls = o.sz === 'xs' ? 'xs' : '';
    const light = (k === 'fog' || k === 'snow') && !night; v.ink = light ? '#24304A' : '#FFFFFF'; v.ink2 = light ? 'rgba(36,48,74,.7)' : 'rgba(255,255,255,.75)';
  }
  // ---------- 音樂 ----------
  csF_mus(it, v, o) {
    v.isMus = true; const M = v.m, va = this.CST[it.type][3], au = this.state.csAu || {}, T = this.CSTRACK[au.ti || 0] || this.CSTRACK[0], on = !!au.playing && !o.still;
    M.t = T[0]; M.a = T[1]; M.cov = 'linear-gradient(135deg, ' + T[5][0] + ', ' + T[5][1] + ')';
    const el = on ? Math.max(0, (o.now - au.t0) / 1000) : 0, dur = 150; M.pct = Math.round((el % dur) / dur * 100); M.pos = this.csP2(Math.floor((el % dur) / 60)) + ':' + this.csP2(Math.floor(el % 60)) + ' / 02:30';
    M.ps = on ? 'running' : 'paused'; M.arm = on ? 16 : -26;
    const can = this.csCan(it, 'music.playback'), ctl = (f) => () => (can ? f() : (this.csHostPerm ? this.csHostPerm(it.id) : null));
    const pp = { cls: 'pri', t: on ? '暫停' : '播放', ico: on ? this.CSICO.pause : this.CSICO.play, go: ctl(() => this.csAuToggle()) }, nx = { cls: '', t: '下一首', ico: this.CSICO.next, go: ctl(() => this.csAuNext(1)) }, pv = { cls: '', t: '上一首', ico: this.CSICO.prev, go: ctl(() => this.csAuNext(-1)) };
    const bars = (n) => { const B = this.state.csBars || []; return Array.from({ length: n }, (x, i) => ({ h: on && B.length ? Math.max(6, Math.round(B[Math.floor(i * B.length / n)] * 100)) : Math.round(10 + 8 * Math.abs(Math.sin(i * 1.7))) })); };
    if (va === 'mini') { M.mini = true; M.btns = o.sz === 'xs' ? [pp] : [pv, pp, nx]; if (o.sz === 'l' || o.sz === 't') M.bars = bars(24); }
    else if (va === 'vinyl') { M.vinyl = true; M.dd = Math.round(Math.max(60, Math.min(o.vw * 0.7, o.vh - 132))); M.btns = [pv, pp, nx]; }
    else if (va === 'cassette') { M.cas = true; M.btns = o.vh >= 150 ? [pv, pp, nx] : []; }
    else if (va === 'cd') { M.cd = true; M.cls = 'cdonly'; M.dd = Math.round(Math.min(o.vw, o.vh) * 0.8); M.btns = [pp]; }
    else { M.cls = 'sp'; M.bars = bars(o.sz === 'm' || o.sz === 'l' ? 28 : 16); M.btns = o.vh >= 140 ? [pp] : []; M.mini = false; }
  }
  // ---------- 動態場景 ----------
  csF_art(it, v, o) {
    v.isArt = true; const A = v.a, va = this.CST[it.type][3], c = it.cfg, rt = o.rt, R = this.csRnd(this.csHash(it.id));
    if (va === 'buddy') {
      const hr = new Date(o.now).getHours(), night = hr >= 23 || hr < 6;
      A.bud = { on: true, pose: o.still ? '' : (rt.bj && o.now < rt.bj ? 'jump' : night ? 'sleep' : (rt.bp || '')), x: Math.round(rt.bx == null ? 50 : rt.bx), tt: rt.btt || 0, hue: c.hue ? c.hue : this.csHue(v.c), s: Math.round(Math.min(o.vw * 0.42, o.vh * 0.5)), fx: rt.bf || 1, sayOn: !!(rt.bs && o.now < rt.bsu), say: rt.bs || '', name: c.name || '' };
    } else if (va === 'breath') {
      const P = c.mode === 'box' ? [['吸氣', 4, 1.6], ['屏息', 4, 1.6], ['吐氣', 4, 1], ['屏息', 4, 1]] : [['吸氣', 4, 1.6], ['屏息', 7, 1.6], ['吐氣', 8, 1]];
      if (rt.br) {
        const cyc = P.reduce((a, p) => a + p[1], 0), el = Math.max(0, (o.now - rt.br) / 1000), n = Math.floor(el / cyc); let t = el % cyc, i = 0; while (i < P.length - 1 && t >= P[i][1]) { t -= P[i][1]; i++; }
        A.br = { on: true, sc: P[i][2], tt: P[i][1], t: P[i][0], s: Math.ceil(P[i][1] - t) + ' 秒 · 第 ' + (n + 1) + ' 輪', go: () => this.csRtSet(it.id, { br: 0 }), b: '停止' };
      } else A.br = { on: true, sc: 1, tt: 1.2, t: '呼吸練習', s: c.mode === 'box' ? '方塊呼吸' : '4-7-8 呼吸', go: () => this.csRtSet(it.id, { br: o.now }), b: '開始' };
    } else if (va === 'aqua') {
      const pal = ['#FF8A5B', '#FFD24A', '#7FE3FF', '#FF7AB8', '#B48CFF', '#8CFFB4', '#FFFFFF', '#FF6B6B'], fed = rt.feed && o.now - rt.feed < 5000;
      A.aq = { on: true, aw: Math.max(60, o.vw - 16), t: '已餵食 ' + (c.fed || 0) + ' 次',
        fish: Array.from({ length: Math.max(1, Math.min(8, c.fish || 4)) }, (x, i) => ({ y: Math.round(14 + R() * 56), d: (10 + R() * 9).toFixed(1), dl: -(i * 3.3 + R() * 2).toFixed(1), c: pal[i % pal.length], s: Math.round(16 + R() * 12), cls: fed ? 'eat' : '' })),
        bub: Array.from({ length: 5 }, () => ({ x: Math.round(10 + R() * 80), d: (4 + R() * 3).toFixed(1), dl: -(R() * 5).toFixed(1), s: Math.round(4 + R() * 6) })),
        food: fed ? Array.from({ length: 6 }, () => ({ x: Math.round(20 + R() * 60), dl: (R() * 0.8).toFixed(2) })) : [] };
    } else if (va === 'plant') {
      const W = (c.water || []).slice().sort(), today = this.csDayKey(new Date(o.now)), did = W.indexOf(today) >= 0, st = Math.min(6, new Set(W).size), last = W.length ? this.csParseDay(W[W.length - 1]) : 0;
      const gap = last ? Math.floor((new Date(o.now).setHours(0, 0, 0, 0) - last) / 864e5) : 0, sp = this.CSPLANT[c.sp] || this.CSPLANT[0];
      const leaves = []; const nL = c.sp === 0 ? Math.min(6, 2 + st) : c.sp === 1 ? Math.min(10, 2 + st * 2) : Math.min(6, 1 + st);
      for (let i = 0; i < nL; i++) leaves.push({ cls: i % 2 ? 'r' : '', y: Math.round((c.sp === 0 ? 4 : 10) + i * (c.sp === 0 ? 7 : (14 + st * 9) / Math.max(1, nL)) ), r: (i % 2 ? -1 : 1) * (c.sp === 0 ? 40 : 22), s: (c.sp === 0 ? 1.25 : c.sp === 1 ? 0.75 : 0.95).toFixed(2) });
      A.pl = { on: true, cls: gap >= 3 ? 'droop' : '', c: sp[1], h: 16 + st * 12, leaves, fl: c.sp === 2 && st >= 4, t: sp[0] + (st ? ' · 第 ' + st + ' 階段' : ' · 種子'), s: did ? '今天澆過水了' : gap >= 3 ? '有點渴了，澆點水吧' : '今天還沒澆水', go: () => this.csPlant(it.id), b: did ? '已澆水 ✓' : '澆水' };
    }
  }
  // ---------- 圖片 ----------
  csF_img(it, v, o) {
    v.isImg = true; const I = v.i, va = this.CST[it.type][3], img = it.cfg.img;
    I.cls = va === 'polaroid' ? 'pol' : 'png'; I.bgi = img ? 'url("' + img + '")' : 'none'; I.none = !img; I.nt = va === 'polaroid' ? '在「內容」選一張照片' : '上傳 PNG 圖片';
    I.capOn = va === 'polaroid'; I.cap = it.cfg.cap || '';
  }
  // ---------- 翻面卡片 ----------
  csF_card(it, v, o) {
    v.isCard = true; const C = v.cr, va = this.CST[it.type][3], rt = o.rt;
    C.ry = rt.cf ? 180 : 0;
    if (va === 'words') {
      const c = it.cfg, deck = c.deck === 'mine' ? (c.mine || []) : (this.CSWORD[c.deck] || []), known = c.known || {}, L = deck.filter((x) => !known[c.deck + ':' + x[0]]);
      C.word = true; C.deck = c.deck === 'ja' ? '日文' : c.deck === 'en' ? '英文' : '自訂詞庫';
      if (!L.length) { C.emp = true; C.et = deck.length ? '這個詞庫都記住了 ✦' : '自訂詞庫是空的，在「內容」新增'; C.eb = deck.length ? '重新開始' : '切換到日文'; C.ego = () => this.csCfgSet(it.id, deck.length ? { known: {} } : { deck: 'ja' }); C.word = false; return; }
      const i = (rt.wi || 0) % L.length, x = L[i];
      C.wf = x[0]; C.wn = (i + 1) + ' / ' + L.length; C.wb = x[1]; C.wk = '輕觸翻回正面';
      if (o.vh >= 140) { C.btns = [{ t: '下一張', go: () => this.csRtSet(it.id, { wi: i + 1, cf: false }) }, { t: '記住了 ✓', go: () => { const k2 = Object.assign({}, known); k2[c.deck + ':' + x[0]] = 1; this.csCfgSet(it.id, { known: k2 }); this.csRtSet(it.id, { cf: false }); } }]; C.cls = 'hasbt'; }
    } else {
      const cz = this.csCtx().cz; C.id = true;
      if (!cz) { C.emp = true; C.id = false; C.et = '還沒有入城登記'; C.eb = '前往入城'; C.ego = this.csGoBtn('Arrival.dc.html'); return; }
      C.name = cz.name; C.no = cz.no || 'NC-0000-0000'; C.dist = '戶籍 ' + (cz.distN || '新霓市'); C.bday = cz.bday ? '生日 ' + cz.bday[0] + '/' + cz.bday[1] + (cz.zodiac ? ' · ' + cz.zodiac : '') : '';
      C.ini = String(cz.name).slice(-1); const hh = this.csHash(cz.name) % 360; C.av = 'linear-gradient(135deg, hsl(' + hh + ',70%,62%), hsl(' + ((hh + 50) % 360) + ',70%,48%))';
      C.tal = cz.tal ? '天賦 · ' + cz.tal.name + '（' + cz.tal.r + '）' : ''; C.rc = cz.tal ? this.CSRAR[cz.tal.r] || v.c : v.c;
      const at = cz.attrs || {}; C.attrs = this.CSATTR.map((a) => ({ n: a[1], p: Math.min(100, Math.round(+at[a[0]] || 0)), v: Math.round(+at[a[0]] || 0) })).slice(0, o.vh >= 160 ? 7 : 4);
    }
  }
  // ---------- 城市小地圖 ----------
  csF_map(it, v, o) {
    v.isMap = true; const P = v.p, ns = this.csCtx().ns, sel = o.rt.ms || '';
    P.tiles = this.CSDIST.map((d) => { const xy = this.CSMXY[d[0]], vis = !!(ns && ns.visited && ns.visited[d[0]]); return { cls: (ns && ns.dist === d[0] ? 'here ' : '') + (vis ? 'vis' : ns ? 'nov' : '') + (sel === d[0] ? ' sel' : ''), x: (xy[0] / 286 * 100).toFixed(1), y: (xy[1] / 322 * 100).toFixed(1), w: '31.5', h: '26.1', c: d[2], cb: this.csRgba(d[2], 0.38), n: d[1], go: () => this.csRtSet(it.id, { ms: sel === d[0] ? '' : d[0] }) }; });
    const k = sel || (ns ? ns.dist : ''), D = this.CSDIST.find((q) => q[0] === k);
    P.t = D ? D[1] + (ns && ns.dist === k ? ' · 你在這裡' : '') : '新霓市'; P.d = D ? D[3] : (ns ? '輕觸行政區查看' : '還沒有入住新霓市 · 輕觸行政區查看');
  }
  // ---------- 純裝飾 ----------
  csF_dk(it, v, o) {
    v.isDk = true; const X = v.dk, va = this.CST[it.type][3], R = this.csRnd(this.csHash(it.id) + 3);
    if (X[va] !== undefined) X[va] = true;
    if (va === 'pearl') { const n = Math.max(5, Math.min(16, Math.round(o.vw / 26))); X.beads = Array.from({ length: n }, (x, i) => { const t = i / (n - 1); return { x: (4 + t * 92).toFixed(1), y: (24 + Math.sin(t * Math.PI) * 48).toFixed(1), s: Math.round(Math.min(o.vh * 0.34, 22) * (0.85 + 0.15 * Math.sin(t * Math.PI))) }; }); }
    if (va === 'pixel') { const H = ['0110110', '1111111', '1111111', '1111111', '0111110', '0011100', '0001000']; const px = []; H.forEach((row, y) => row.split('').forEach((b, x) => { if (b === '1') px.push({ x: (x * 14.3).toFixed(1), y: (y * 14.3).toFixed(1), c: (x + y) % 3 === 0 ? v.cl : v.c }); })); X.px = px; }
    if (va === 'petals') { X.ptOn = true; X.pcls = 'petal'; X.pts = Array.from({ length: o.still ? 6 : 12 }, () => ({ x: Math.round(R() * 100), y: Math.round(R() * 20), s: Math.round(8 + R() * 8), d: (7 + R() * 6).toFixed(1), dl: -(R() * 10).toFixed(1), c: R() > 0.5 ? v.cl : v.c })); }
    if (va === 'sparkle') { X.ptOn = true; X.pcls = 'spk'; X.pts = Array.from({ length: 18 }, () => ({ x: Math.round(R() * 100), y: Math.round(R() * 100), s: Math.round(3 + R() * 5), d: (1.8 + R() * 2).toFixed(1), dl: -(R() * 3).toFixed(1), c: R() > 0.6 ? '#FFFFFF' : v.c })); }
  }
  // ---------- 文字 ----------
  csF_txt(it, v, o) {
    v.isTxt = true; const X = v.t, va = this.CST[it.type][3], c = it.cfg, bind = c.bind || '';
    const text = bind && !o.blk ? this.csBindText(bind, it, o.now) : (c.text || '');
    X.text = text || ' ';
    if (va === 'note') { X.cls = 'note p-' + (c.paper || 'line'); X.font = this.csFont('hand'); X.tape = c.tape !== false; X.al = 'left'; X.jc = 'flex-start'; X.fs = Math.round(Math.max(13, Math.min(24, o.vw / 8.5))); }
    else if (va === 'neon') { X.cls = 'neon'; X.font = this.csFont('orb'); const n = Math.max(3, Array.from(X.text).length); X.fs = Math.round(Math.max(12, Math.min(o.vh * 0.46, o.vw * 1.5 / n))); }
    else { X.cls = 'plain'; X.font = this.csFont(c.font || 'sans'); X.al = c.align || 'center'; X.jc = 'center'; X.fs = c.size || 22; }
  }
  // ---------- 容器 ----------
  csF_box(it, v, o) {
    v.isBox = true; const B = v.b, va = this.CST[it.type][3], kids = this.csKids(it, o.board), i = Math.min(Math.max(0, kids.length - 1), o.rt.bi != null ? o.rt.bi : (it.cfg.i || 0));
    B.empty = !kids.length; B.et = va === 'tabs' ? '在「內容」把組件加入分頁' : '在「內容」把組件疊進來';
    if (va === 'tabs') { B.tabsOn = kids.length > 0; B.tabs = kids.map((k, j) => ({ t: k.name, on: String(j === i), go: () => this.csRtSet(it.id, { bi: j }) })); }
    else { B.dotsOn = kids.length > 1; B.dots = kids.map((k, j) => ({ t: k.name, on: String(j === i), go: () => this.csRtSet(it.id, { bi: j }) })); }
  }
  csKids(box, board) { const ks = (box.cfg && box.cfg.kids) || []; return ks.map((id) => (board.items || []).find((x) => x.id === id && x.parent === box.id)).filter(Boolean); }
  csBoxIdx(box, board) { const n = this.csKids(box, board).length, rt = (this.state.csRt || {})[box.id] || {}; return Math.min(Math.max(0, n - 1), rt.bi != null ? rt.bi : (box.cfg.i || 0)); }
  // 整個畫板的組件清單（容器裡的組件跟著容器排在後面）
  csBoardVM(board, o) {
    const out = [], items = (board.items || []).slice().sort((a, b) => a.layout.zIndex - b.layout.zIndex), drag = o.drag || null;
    items.forEach((it) => {
      if (it.parent) return;
      if (!o.ed && it.hidden) return;
      if (o.skip && o.skip === it.id) return;
      const L = it.layout, dd = drag && drag[it.id];
      const xc = (o.xcls && o.xcls[it.id]) || '', vo = Object.assign({}, o, { z: L.zIndex * 10 + (it.float && o.live ? 5000 : 0) + (xc.indexOf('expd') >= 0 ? 90000 : 0), x: dd ? dd.x : L.x, y: dd ? dd.y : L.y, w: dd ? dd.w : L.width, h: dd ? dd.h : L.height, r: dd ? dd.r : L.rotation, cls: xc });
      out.push(this.csVM(it, vo));
      if (this.csFam(it.type) === 'box') {
        const kids = this.csKids(it, board), bi = this.csBoxIdx(it, board), top = it.type === 'tabs' ? 38 : 0;
        kids.forEach((k, j) => { const kv = Object.assign({}, o, { z: vo.z + 5, x: vo.x, y: vo.y + top, w: vo.w, h: Math.max(24, vo.h - top), r: vo.r, cls: (j === bi ? 'bxon' : 'bxoff') + ((o.xcls && o.xcls[k.id]) ? ' ' + o.xcls[k.id] : '') }); if (k.hidden && !o.ed) return; out.push(this.csVM(k, kv)); });
      }
    });
    return out;
  }
  csBgCss(b) { const B = this.CSBG.find((x) => x[0] === b.bg) || this.CSBG[0]; return b.bgImg && !b.bgImgOff ? 'url("' + b.bgImg + '") center / cover no-repeat' : B[2]; }
  // ================= Component Studio 引擎 · 執行（手勢、事件匯流排、規則、聲音） =================
  // 主機需要提供：csHostToast(t) csHostGo(href) csHostEdit(id) csHostPerm(id) csCurBoard()；可選 CS_ROOT（根元素 id）
  csFindBoard(id) {
    const t = this.state.csTry; if (t && t.items.some((x) => x.id === id)) return t;
    return (this.state.csD.boards || []).find((b) => b.items.some((x) => x.id === id)) || null;
  }
  csCommit(b) {
    b = Object.assign({}, b, { updated: Date.now() });
    const t = this.state.csTry;
    if (t && t.id === b.id) { this.setState({ csTry: b }); return; }
    this.setState((s) => ({ csD: Object.assign({}, s.csD, { boards: s.csD.boards.map((x) => (x.id === b.id ? b : x)) }) }));
    this.csSaveSoon();
  }
  csPatch(id, fn) {
    const b = this.csFindBoard(id); if (!b) return;
    const items = b.items.map((x) => { if (x.id !== id) return x; const y = JSON.parse(JSON.stringify(x)); fn(y); return y; });
    this.csCommit(Object.assign({}, b, { items }));
  }
  csPatchBoard(bid, fn) {
    const t = this.state.csTry, b = t && t.id === bid ? t : (this.state.csD.boards || []).find((x) => x.id === bid); if (!b) return;
    const y = Object.assign({}, b); fn(y); this.csCommit(y);
  }
  csCfgSet(id, patch, after) { this.csPatch(id, (x) => { x.cfg = this.csNormCfg(x.type, Object.assign({}, x.cfg, patch), this.CST[x.type][7]); }); if (after) setTimeout(after, 30); }
  csRtSet(id, patch) { this.setState((s) => { const r = Object.assign({}, s.csRt); r[id] = Object.assign({}, r[id] || {}, typeof patch === 'function' ? patch(r[id] || {}) : patch); return { csRt: r }; }); }
  csGo(href) { if (this.csHostGo) this.csHostGo(href); }
  csPt(e) {
    const el = document.getElementById(this.CS_ROOT || 'csroot');
    if (!el || !el.getBoundingClientRect) return { x: e.clientX, y: e.clientY };
    const r = el.getBoundingClientRect(), k = r.width / 390 || 1;
    return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k };
  }
  // ---------- 使用模式的手勢：點擊、雙擊、長按、左右滑、拖曳懸浮組件 ----------
  csLiveDown(e, id) {
    const t = e && e.target; if (t && t.closest && t.closest('.csb')) return false;
    const b = this.csFindBoard(id), it = b && b.items.find((x) => x.id === id); if (!it) return false;
    const p = this.csPt(e);
    this._csg = { id, x0: p.x, y0: p.y, t0: Date.now(), pid: e.pointerId, mv: false, lp: false, dx: 0, dy: 0, fl: it.float ? { x: it.layout.x, y: it.layout.y, w: it.layout.width, h: it.layout.height } : null };
    try { const el = document.getElementById(this.CS_ROOT || 'csroot'); if (el && el.setPointerCapture) el.setPointerCapture(e.pointerId); } catch (x) {}
    clearTimeout(this._csLp); this._csLp = setTimeout(() => this.csLongFire(), 520);
    this.csRtSet(id, { tp: 1 });
    return it.events.onSwipeLeft.do !== 'none' || it.events.onSwipeRight.do !== 'none' || !!it.float;
  }
  csLiveMove(e) {
    const g = this._csg;
    if (!g) { if (e && e.clientX != null && !this._csParT) { this._csParT = setTimeout(() => { this._csParT = 0; }, 60); const p = this.csPt(e); this.setState({ csPar: { x: +((p.x - 195) / 195).toFixed(2), y: +((p.y - 422) / 422).toFixed(2) } }); } return false; }
    if (g.pid != null && e.pointerId != null && e.pointerId !== g.pid) return false;
    const p = this.csPt(e); g.dx = p.x - g.x0; g.dy = p.y - g.y0;
    if (!g.mv && Math.hypot(g.dx, g.dy) > 8) { g.mv = true; clearTimeout(this._csLp); this.csRtSet(g.id, { tp: 0 }); }
    if (g.fl && g.mv) this.setState({ csFl: { id: g.id, x: Math.round(Math.max(-g.fl.w / 2, Math.min(390 - g.fl.w / 2, g.fl.x + g.dx))), y: Math.round(Math.max(0, Math.min(844 - g.fl.h / 2, g.fl.y + g.dy))) } });
    return true;
  }
  csLiveUp() {
    const g = this._csg; if (!g) return false; this._csg = null; clearTimeout(this._csLp);
    this.csRtSet(g.id, { tp: 0 });
    if (g.lp || g.cancel) { if (g.cancel && this.state.csFl) this.setState({ csFl: null }); return true; }
    const b = this.csFindBoard(g.id), it = b && b.items.find((x) => x.id === g.id); if (!it) return true;
    const fl = this.state.csFl;
    if (g.fl && g.mv && fl && fl.id === it.id) { this.csPatch(it.id, (x) => { x.layout.x = fl.x; x.layout.y = fl.y; }); this.setState({ csFl: null }); return true; }
    if (g.mv) { if (Math.abs(g.dx) > 40 && Math.abs(g.dx) > Math.abs(g.dy) * 1.3) this.csFire(it, g.dx < 0 ? 'onSwipeLeft' : 'onSwipeRight', b); return true; }
    const now = Date.now(), last = this._csLastTap, dbl = it.events.onDoubleClick.do !== 'none';
    if (dbl && last && last.id === it.id && now - last.t < 320) { this._csLastTap = null; clearTimeout(this._csTapT); this.csFire(it, 'onDoubleClick', b); return true; }
    this._csLastTap = { id: it.id, t: now };
    if (dbl) { clearTimeout(this._csTapT); this._csTapT = setTimeout(() => this.csFire(it, 'onClick', b), 320); }
    else this.csFire(it, 'onClick', b);
    return true;
  }
  csLongFire() {
    const g = this._csg; if (!g || g.mv) return; g.lp = true; this.csRtSet(g.id, { tp: 0 });
    try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) {}
    const b = this.csFindBoard(g.id), it = b && b.items.find((x) => x.id === g.id); if (!it) return;
    if (it.events.onLongPress.do !== 'none') { this.csFire(it, 'onLongPress', b); return; }
    if (this.csHostEdit) this.csHostEdit(g.id);
  }
  // 事件匯流排：組件事件 → 動作；沒有設定動作時交給組件本身的互動
  csFire(it, ev, b) {
    this.csEmit(ev, { id: it.id });
    const E = it.events[ev] || { do: 'none' };
    if (E.do !== 'none') { this.csDo(E.do, E.arg, it, b); this.csAnimTap(it); return; }
    if (ev === 'onClick') { if (it.expand && !this.state.csExp) { this.setState({ csExp: it.id }); return; } this.csNative(it, b, 'tap'); this.csAnimTap(it); }
    else if (ev === 'onSwipeLeft') this.csNative(it, b, 'next');
    else if (ev === 'onSwipeRight') this.csNative(it, b, 'prev');
  }
  csEmit(ev, data) { const L = this._csBus || []; L.forEach((f) => { try { f(ev, data); } catch (e) {} }); }
  csOn(fn) { (this._csBus = this._csBus || []).push(fn); return () => { this._csBus = (this._csBus || []).filter((f) => f !== fn); }; }
  csAnimTap(it) {
    if (it.animation.trigger !== 'tap' || it.animation.type === 'none') return;
    this.csRtSet(it.id, { ap: Date.now(), ar: 1 }); setTimeout(() => this.csRtSet(it.id, { ar: 0 }), 40);
  }
  csNative(it, b, kind) {
    const rt = (this.state.csRt || {})[it.id] || {}, t = it.type, nx = kind === 'prev' ? -1 : 1;
    const mus = ['player', 'vinyl', 'cassette', 'cd', 'spectrum'];
    if (t === 'words') { if (kind === 'tap') this.csRtSet(it.id, { cf: !rt.cf }); else this.csRtSet(it.id, { wi: Math.max(0, (rt.wi || 0) + nx), cf: false }); }
    else if (t === 'idcard') this.csRtSet(it.id, { cf: !rt.cf });
    else if (t === 'news') this.csRtSet(it.id, { off: (rt.off || 0) + (kind === 'prev' ? -1 : 1) + 300 });
    else if (t === 'buddy') { const L = this.CSBUD; this.csRtSet(it.id, { bj: Date.now() + 700, bs: L[Math.floor(Math.random() * L.length)], bsu: Date.now() + 2600, bn: Date.now() + 3200 }); }
    else if (t === 'aquarium') { this.csRtSet(it.id, { feed: Date.now() }); this.csCfgSet(it.id, { fed: (it.cfg.fed || 0) + 1 }); }
    else if (t === 'stack' || (t === 'tabs' && kind !== 'tap')) { const n = this.csKids(it, b).length; if (n > 1) this.csRtSet(it.id, { bi: (this.csBoxIdx(it, b) + nx + n) % n }); }
    else if (t === 'breath' && kind === 'tap') this.csRtSet(it.id, { br: rt.br ? 0 : Date.now() });
    else if (t === 'voice') { const L = it.cfg.lines || []; if (kind === 'tap') { if (L.length) this.csSpeak(L[(rt.vi || 0) % L.length]); } else this.csRtSet(it.id, { vi: Math.max(0, (rt.vi || 0) + nx) }); }
    else if (mus.indexOf(t) >= 0) { if (!this.csCan(it, 'music.playback')) { if (this.csHostPerm) this.csHostPerm(it.id); return; } if (kind === 'tap') this.csAuToggle(); else this.csAuNext(nx); }
    else if (t === 'noise' && kind === 'tap') this.csNzToggle(it.id);
    else if (t === 'talent') this.csRtSet(it.id, { ti: Math.max(0, (rt.ti || 0) + nx) });
    else if (t === 'calendar' && kind !== 'tap') this.csRtSet(it.id, { mo: (rt.mo || 0) + nx });
    else if (t === 'focus' && kind === 'tap') this.csFocus(it.id, rt.end ? 'pause' : 'start');
    else if (t === 'timelab' && kind === 'tap') { const T = this.csTl(); if (T && !T.installed()) this.csGo('Market.html'); else this.csTlAct('toggle'); }
  }
  csDo(act, arg, it, b) {
    if (act === 'app') this.csGo(arg);
    else if (act === 'toggle') { if (!it) return; if (it.variants.length) { this.csPatch(it.id, (x) => { x.vi = (x.vi + 1) % (x.variants.length + 1); }); } else this.csPatch(it.id, (x) => { x.hidden = !x.hidden; }); }
    else if (act === 'music') this.csAuToggle();
    else if (act === 'next') { if (it) this.csNative(it, b, 'next'); }
    else if (act === 'toast') this.csToast(arg || '✦');
    else if (act === 'anim') { if (it) this.csRtSet(it.id, { fx: { type: arg || 'spring', at: Date.now() } }); }
    else if (act === 'bg') { if (b) this.csPatchBoard(b.id, (x) => { x.bg = arg || 'night'; x.bgImgOff = true; }); }
    else if (act === 'color') { if (b) this.csPatchBoard(b.id, (x) => { x.color = arg || '#C4B5FD'; }); }
  }
  // ---------- 組件內的互動 ----------
  csTodo(id, i) { this.csPatch(id, (x) => { const L = x.cfg.items || []; if (L[i]) L[i].d = !L[i].d; }); }
  csTodoAdd(id) {
    const rt = (this.state.csRt || {})[id] || {}; let t = String(rt.tin || '').trim(); if (!t) return;
    let c = ''; const m = /#(\S{1,8})/.exec(t); if (m) { c = m[1]; t = t.replace(m[0], '').trim() || c; }
    this.csPatch(id, (x) => { x.cfg.items = (x.cfg.items || []).concat([{ t: t.slice(0, 40), d: false, c }]).slice(-30); });
    this.csRtSet(id, { tin: '', add: false });
  }
  csWater(id, d) { const k = this.csDayKey(); this.csPatch(id, (x) => { const L = Object.assign({}, x.cfg.log || {}); L[k] = Math.max(0, Math.min(30, (+L[k] || 0) + d)); const ks = Object.keys(L).sort(); while (ks.length > 60) delete L[ks.shift()]; x.cfg.log = L; }); }
  csMood(id, i) { const k = this.csDayKey(); this.csPatch(id, (x) => { const L = Object.assign({}, x.cfg.log || {}); if (L[k] === i) delete L[k]; else L[k] = i; x.cfg.log = L; }); }
  csHabit(id, hi, k) { this.csPatch(id, (x) => { const H = x.cfg.habits || []; if (!H[hi]) return; const m = Object.assign({}, H[hi].m); if (m[k]) delete m[k]; else m[k] = 1; H[hi].m = m; }); }
  csPlant(id) { const k = this.csDayKey(); this.csPatch(id, (x) => { const W = x.cfg.water || []; if (W.indexOf(k) < 0) x.cfg.water = W.concat([k]).slice(-90); }); }
  csFocus(id, act) {
    const b = this.csFindBoard(id), it = b && b.items.find((x) => x.id === id); if (!it) return;
    const rt = (this.state.csRt || {})[id] || {}, fm = rt.fm || 'f', total = (fm === 'f' ? it.cfg.f : it.cfg.r) * 60000, now = Date.now();
    if (act === 'start') this.csRtSet(id, { end: now + (rt.left != null ? rt.left : total), left: null });
    else if (act === 'pause') this.csRtSet(id, { end: 0, left: Math.max(0, (rt.end || now) - now) });
    else this.csRtSet(id, { end: 0, left: null, fm: 'f' });
  }
  csSpeak(t) {
    const S = window.speechSynthesis, U = window.SpeechSynthesisUtterance;
    if (!S || !U) { this.csToast('這台裝置沒有可用的語音'); return; }
    try { S.cancel(); const u = new U(String(t).slice(0, 120)); u.lang = 'zh-TW'; u.rate = 1; u.pitch = 1.05; S.speak(u); } catch (e) { this.csToast('語音播放失敗'); }
  }
  // ---------- 每秒更新：小人、計時器、白噪音定時、規則 ----------
  csTick(board, live) {
    const visible=this.homeVisible();
    const now = Date.now(), up = { csNow: now }, R = Object.assign({}, this.state.csRt); let rch = false;
    const au = this.state.csAu || {};
    if (au.nz && au.nzEnd && now >= au.nzEnd) { this.csNzStop(); this.csToast('白噪音定時結束'); }
    (board ? board.items : []).forEach((it) => {
      const rt = R[it.id] || {};
      if (visible && it.type === 'buddy') {
        let n = null;
        if (rt.bwu && now > rt.bwu) n = Object.assign({}, rt, { bp: '', bwu: 0 });
        if (!rt.bn || now > rt.bn) {
          const x = rt.bx == null ? 50 : rt.bx, r = Math.random();
          if (r < 0.5) { const nx = 16 + Math.random() * 68, tt = +(Math.abs(nx - x) * 0.07).toFixed(2); n = Object.assign({}, rt, { bx: nx, btt: tt, bf: nx < x ? -1 : 1, bp: 'walk', bwu: now + tt * 1000, bn: now + tt * 1000 + 1500 + Math.random() * 3000 }); }
          else if (r < 0.78) n = Object.assign({}, rt, { bp: 'sit', btt: 0, bn: now + 4000 + Math.random() * 3000 });
          else n = Object.assign({}, rt, { bp: 'hi', btt: 0, bn: now + 2600 });
        }
        if (n) { R[it.id] = n; rch = true; }
      }
      if (it.type === 'focus' && rt.end && now >= rt.end) {
        const fm = rt.fm || 'f'; R[it.id] = Object.assign({}, rt, { end: 0, left: null, fm: fm === 'f' ? 'r' : 'f' }); rch = true;
        this.csBeep();
        if (fm === 'f') { const k = this.csDayKey(); this.csPatch(it.id, (x) => { const D = Object.assign({}, x.cfg.done || {}); D[k] = (+D[k] || 0) + 1; x.cfg.done = D; }); this.csToast('專注完成！休息一下吧'); }
        else this.csToast('休息結束，準備下一輪');
      }
    });
    if (board && board.items.some((x) => x.type === 'timelab')) this.csTlTick(now);
    if (rch) up.csRt = R;
    // A covered board still honours timers, rules and scheduled audio stops.
    if (rch || visible) this.setState(up);
    if (live && board) this.csRuleTick(board);
  }
  csRuleTick(b) {
    if (!b || !b.rules || !b.rules.length) return;
    const S = this._csRs || (this._csRs = {}), d = new Date(Date.now()), hm = this.csP2(d.getHours()) + ':' + this.csP2(d.getMinutes()), today = this.csDayKey(d);
    const cx = this.csCtx(), wx = cx.ns ? cx.ns.wx : '', rain = wx === 'rain' || wx === 'storm', dist = cx.ns ? cx.ns.dist : '';
    const msgN = b.rules.some((r) => r.on && r.when === 'msg') ? this.csMsgRows(1).unread : 0, play = !!(this.state.csAu && this.state.csAu.playing) || this.csMusicNow().playing;
    const td = b.items.filter((x) => x.type === 'todo' && (x.cfg.items || []).length), done = td.length > 0 && td.every((x) => x.cfg.items.every((t) => t.d));
    const stk = cx.ns ? [Math.round(+cx.ns.mood || 0), Math.round(+cx.ns.en || 0), cx.ns.loc, cx.ns.dist].join('|') : '';
    const prev = S[b.id] || { rain, dist, msgN, play, done, stk, t: {} }, fired = [];
    b.rules.forEach((r) => {
      if (!r.on) return; let hit = false;
      if (r.when === 'time') { const key = r.id + today + r.arg; if (r.arg === hm && !prev.t[key]) { hit = true; prev.t[key] = 1; } }
      else if (r.when === 'msg') hit = msgN > prev.msgN;
      else if (r.when === 'rain') hit = rain && !prev.rain;
      else if (r.when === 'music') hit = play && !prev.play;
      else if (r.when === 'done') hit = done && !prev.done;
      else if (r.when === 'dist') hit = dist === r.arg && prev.dist !== r.arg;
      else if (r.when === 'state') hit = !!stk && stk !== prev.stk;
      if (hit) fired.push(r);
    });
    S[b.id] = { rain, dist, msgN, play, done, stk, t: prev.t };
    fired.forEach((r) => { this.csEmit('rule', { id: r.id }); this.csDo(r.do, r.arg2, r.target ? b.items.find((x) => x.id === r.target) : null, b); });
  }
  // ---------- 聲音：合成音樂、白噪音、頻譜 ----------
  csAC() {
    if (this._csac) return this._csac;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    try { const ac = new AC(), m = ac.createGain(), an = ac.createAnalyser(); an.fftSize = 64; an.smoothingTimeConstant = 0.72; m.gain.value = 0.55; m.connect(an); an.connect(ac.destination); this._csac = ac; this._csm = m; this._csan = an; return ac; } catch (e) { return null; }
  }
  csAuToggle() { if (this.state.csAu && this.state.csAu.playing) this.csAuStop(); else this.csAuPlay(); }
  csAuPlay(ti) {
    const ac = this.csAC(); if (!ac) { this.csToast('這台裝置沒辦法播放聲音'); return; }
    try { if (ac.state === 'suspended' && ac.resume) ac.resume(); } catch (e) {}
    const cur = this.state.csAu || {}, t = ti == null ? cur.ti || 0 : ti;
    this.setState({ csAu: Object.assign({}, cur, { playing: true, ti: t, t0: Date.now() }) });
    this.csSeqStart(t); this.csLvStart();
  }
  csAuStop() { this.csSeqStop(); this.setState((s) => ({ csAu: Object.assign({}, s.csAu, { playing: false }), csLv: 0 })); if (!this.state.csAu.nz) this.csLvStop(); }
  csAuNext(d) { const n = this.CSTRACK.length, ti = (((this.state.csAu || {}).ti || 0) + d + n) % n; if (this.state.csAu && this.state.csAu.playing) this.csAuPlay(ti); else this.setState((s) => ({ csAu: Object.assign({}, s.csAu, { ti }) })); }
  csSeqStop() { clearInterval(this._csSeq); this._csSeq = 0; const o = this._csOut; if (o && this._csac) { try { o.gain.setTargetAtTime(0.0001, this._csac.currentTime, 0.08); setTimeout(() => { try { o.disconnect(); } catch (e) {} }, 400); } catch (e) {} } this._csOut = null; }
  csSeqStart(ti) {
    this.csSeqStop(); const ac = this._csac; if (!ac) return;
    const T = this.CSTRACK[ti] || this.CSTRACK[0], iv = T[3], wave = { sq: 'square', tri: 'triangle', saw: 'sawtooth', sine: 'sine' }[T[4]] || 'triangle', step = 60 / T[2] / 2;
    const out = ac.createGain(); out.gain.value = 0.0001; out.connect(this._csm); try { out.gain.setTargetAtTime(0.9, ac.currentTime, 0.3); } catch (e) { out.gain.value = 0.9; } this._csOut = out;
    if (!this._csHat) { const nb = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.05), ac.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length); this._csHat = nb; }
    const roots = [0, 5, 7, 3], base = 220; let next = ac.currentTime + 0.06, n = 0;
    const note = (f, t, dur, g, type) => { const o = ac.createOscillator(), e = ac.createGain(); o.type = type; o.frequency.value = f; e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + 0.012); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(e); e.connect(out); o.start(t); o.stop(t + dur + 0.05); };
    const hat = (t) => { const s = ac.createBufferSource(), hp = ac.createBiquadFilter(), e = ac.createGain(); s.buffer = this._csHat; hp.type = 'highpass'; hp.frequency.value = 7000; e.gain.value = 0.05; s.connect(hp); hp.connect(e); e.connect(out); s.start(t); };
    const sched = () => {
      if (!this._csOut) return;
      while (next < ac.currentTime + 0.28) {
        const bar = Math.floor(n / 8) % 4, r = roots[bar], pos = n % 8, f = (s) => base * Math.pow(2, (r + s) / 12);
        note(f(iv[pos % 4] + (pos >= 4 ? 12 : 0)), next, step * 1.7, 0.06, wave);
        if (pos === 0) { note(f(-12), next, step * 7, 0.11, 'sine'); note(f(iv[1]), next, step * 7.5, 0.025, 'sine'); }
        if (pos % 2 === 1) hat(next);
        next += step; n++;
      }
    };
    sched(); this._csSeq = setInterval(sched, 70);
  }
  csLvStart() {
    this._meterWanted=true;
    this.syncAudioMeter();
  }
  syncAudioMeter() {
    if (!this._meterWanted || !this.homeVisible() || !this.csHomeBoard()) {
      clearInterval(this._csLvT); this._csLvT=0;
      return;
    }
    if (this._csLvT) return;
    this._csLvT = setInterval(() => {
      const an = this._csan; if (!an || !an.getByteFrequencyData) return;
      if (!this.homeVisible() || !this.csHomeBoard()) { this.syncAudioMeter(); return; }
      if (this._meterBytes?.length!==an.frequencyBinCount) this._meterBytes=new Uint8Array(an.frequencyBinCount);
      const d=this._meterBytes; an.getByteFrequencyData(d);
      const bars = Array.from(d.slice(1, 25), (x) => +(x / 255).toFixed(2)), lv = bars.reduce((a, b) => a + b, 0) / Math.max(1, bars.length);
      this.setState({ csLv: Math.min(1, lv * 1.6), csBars: bars });
    }, 110);
  }
  csLvStop() { this._meterWanted=false; this._meterBytes=null; clearInterval(this._csLvT); this._csLvT = 0; this.setState({ csLv: 0, csBars: [] }); }
  csNzBuf(kind) {
    const C = this._csNzB || (this._csNzB = {}); if (C[kind]) return C[kind];
    const ac = this._csac, sr = ac.sampleRate, len = Math.floor(sr * 6), buf = ac.createBuffer(1, len, sr), d = buf.getChannelData(0), R = this.csRnd(this.csHash(kind));
    let b0 = 0, last = 0; const chirps = Array.from({ length: 5 }, () => [R() * 5.6, 2200 + R() * 1600]);
    for (let i = 0; i < len; i++) {
      const w = R() * 2 - 1, t = i / sr;
      if (kind === 'rain') { b0 = 0.96 * b0 + 0.04 * w; d[i] = (w * 0.3 + b0 * 0.9) * 0.45 + (R() < 0.0007 ? (R() * 2 - 1) * 0.5 : 0); }
      else if (kind === 'wave') { last = (last + 0.02 * w) / 1.02; const sw = 0.25 + 0.75 * Math.pow(Math.sin(Math.PI * t / 3), 2); d[i] = last * 3.4 * sw; }
      else if (kind === 'forest') { b0 = 0.92 * b0 + 0.08 * w; let ch = 0; chirps.forEach((c) => { const u = t - c[0]; if (u > 0 && u < 0.14) ch += Math.sin(2 * Math.PI * (c[1] + 1400 * u) * u) * 0.1 * (1 - u / 0.14); }); d[i] = b0 * 0.3 + ch; }
      else { last = (last + 0.02 * w) / 1.02; d[i] = last * 2.8 + (R() < 0.0015 ? (R() * 2 - 1) * 0.8 * R() : 0); }
    }
    const fade = Math.floor(sr * 0.12); for (let i = 0; i < fade; i++) { const a = i / fade; d[i] = d[i] * a + d[len - fade + i] * (1 - a); }
    return (C[kind] = buf);
  }
  csNzToggle(id) { if ((this.state.csAu || {}).nz === id) this.csNzStop(); else this.csNzPlay(id); }
  csNzPlay(id, restart) {
    const b = this.csFindBoard(id), it = b && b.items.find((x) => x.id === id); if (!it) return;
    if (!this.csCan(it, 'music.playback')) { if (this.csHostPerm) this.csHostPerm(id); return; }
    const ac = this.csAC(); if (!ac) { this.csToast('這台裝置沒辦法播放聲音'); return; }
    try { if (ac.state === 'suspended' && ac.resume) ac.resume(); } catch (e) {}
    this.csNzStop(true);
    const src = ac.createBufferSource(), g = ac.createGain(); src.buffer = this.csNzBuf(it.cfg.kind || 'rain'); src.loop = true;
    g.gain.value = 0.0001; src.connect(g); g.connect(this._csm); src.start(); try { g.gain.setTargetAtTime(Math.max(0.02, (it.cfg.vol || 60) / 100) * 0.7, ac.currentTime, 0.6); } catch (e) { g.gain.value = 0.4; }
    this._csNz = { src, g };
    const au = this.state.csAu || {};
    this.setState({ csAu: Object.assign({}, au, { nz: id, nzEnd: restart ? au.nzEnd : 0, nzMin: restart ? au.nzMin : 0 }) }); this.csLvStart();
  }
  csNzStop(keep) {
    const n = this._csNz; if (n && this._csac) { try { n.g.gain.setTargetAtTime(0.0001, this._csac.currentTime, 0.15); setTimeout(() => { try { n.src.stop(); n.src.disconnect(); } catch (e) {} }, 600); } catch (e) {} }
    this._csNz = null; if (keep) return;
    this.setState((s) => ({ csAu: Object.assign({}, s.csAu, { nz: '', nzEnd: 0, nzMin: 0 }) })); if (!this.state.csAu.playing) this.csLvStop();
  }
  csNzTimer(id, min) {
    if ((this.state.csAu || {}).nz !== id) this.csNzPlay(id);
    setTimeout(() => this.setState((s) => ({ csAu: Object.assign({}, s.csAu, { nzEnd: min ? Date.now() + min * 60000 : 0, nzMin: min }) })), 0);
  }
  // 時光研究所小組件的完成音：像八音盒的三個音（正弦＋泛音、長尾），不用嗶聲
  csTlChime() {
    const ac = this.csAC(); if (!ac) return;
    try { if (ac.state === 'suspended' && ac.resume) ac.resume(); [[1318.5, 0], [987.8, 0.16], [1568, 0.32]].forEach(([f, dl]) => { const t = ac.currentTime + dl, g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3); g.connect(ac.destination); [[1, 1], [2.76, 0.18], [5.4, 0.05]].forEach(([r, a]) => { const o = ac.createOscillator(), og = ac.createGain(); o.type = 'sine'; o.frequency.value = f * r; og.gain.value = a; o.connect(og); og.connect(g); o.start(t); o.stop(t + 1.35); }); }); } catch (e) {}
  }
  csBeep() {
    const ac = this.csAC(); if (!ac) return;
    try { if (ac.state === 'suspended' && ac.resume) ac.resume(); [0, 0.22].forEach((dl) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + dl; o.frequency.value = 880; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.2); }); } catch (e) {}
  }
  csAudioOff() { this._meterWanted=false; this._meterBytes=null; this.csSeqStop(); this.csNzStop(true); clearInterval(this._csLvT); this._csLvT = 0; try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {} }
  }
  const methods = Object.getOwnPropertyDescriptors(HomeBoards.prototype);
  delete methods.constructor;
  window.WarmthHomeBoards = home => {
    if (home.csInitState) return;
    Object.assign(home, new HomeBoards());
    Object.defineProperties(home, methods);
  };
})();
