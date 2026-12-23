/* 餘溫 · 聊天介面排版（os/chat-styles.js）
 * 「排版」是聊天 App 的第二個可切換維度：選一種，整個聊天一起換——
 * 消息列表、頂列、分頁列（或側欄）、聊天室氣泡、輸入列、＋面板、朋友圈的版式。
 * 「主題」（wx-themes.js 的插畫主題、Liquid、單色玻璃）只在「餘溫」排版下生效。
 *
 * 這些排版是「參考常見通訊 App 的使用習慣」自己畫的原創版面：不使用任何品牌的標誌、字標、
 * 吉祥物、貼圖、圖示集、字體、音效或截圖；圖示全部是餘溫自己的線條圖示。參考筆記在 os/chat-styles.md。
 *
 * 樣式在 os/chat-styles.css、chat-styles-art.css 與 chat-styles/<id>.css（html[data-chat-style="…"] 底下）；這個檔只管：登記表、目前的選擇、
 * 消息／通訊錄／發現／我四頁的版面、分頁列、選擇器。聊天室的版面在 Main.dc.html，用同一組 CSS 變數。
 * 儲存：localStorage「warmth.chat.look.style」（yw-idn.js 的 chatlook 群組，跟著身分走）。
 */
(function () {
  'use strict';
  var prefs = window.YWPreferences.chat, KEY = prefs.keys.layout;
  var CODES = ['zh-Hant', 'zh-Hans', 'ja', 'ko', 'en'];

  // ---------- 語言：跟 os/i18n.js 同一個設定（warmth.lang），沒有就用繁體中文 ----------
  function lang() {
    var v = '';
    try { v = (window.WarmthI18n && window.WarmthI18n.lang && window.WarmthI18n.lang()) || ''; } catch (e) { v = ''; }
    if (!v) { try { v = localStorage.getItem('warmth.lang') || ''; } catch (e) { v = ''; } }
    v = String(v || '');
    if (CODES.indexOf(v) >= 0) return v;
    if (/^zh[-_](cn|sg|hans)/i.test(v)) return 'zh-Hans';
    if (/^zh/i.test(v)) return 'zh-Hant';
    if (/^ja/i.test(v)) return 'ja';
    if (/^ko/i.test(v)) return 'ko';
    if (/^en/i.test(v)) return 'en';
    return 'zh-Hant';
  }
  // 字串表：[繁中, 簡中, 日, 韓, 英]
  var D = {
    chats: ['聊天', '聊天', 'トーク', '채팅', 'Chats'],
    msgs: ['消息', '消息', 'メッセージ', '메시지', 'Messages'],
    dms: ['訊息', '私信', 'メッセージ', '메시지', 'Messages'],
    talks: ['對話', '对话', 'チャット', '대화', 'Chats'],
    dmTitle: ['私人訊息', '私信', 'ダイレクトメッセージ', '개인 메시지', 'Direct Messages'],
    contacts: ['通訊錄', '通讯录', '連絡先', '연락처', 'Contacts'],
    people: ['聯絡人', '联系人', '連絡先', '연락처', 'Contacts'],
    friends: ['朋友', '朋友', '友だち', '친구', 'Friends'],
    home: ['主頁', '主页', 'ホーム', '홈', 'Home'],
    discover: ['發現', '发现', '発見', '발견', 'Discover'],
    feed: ['動態', '动态', 'アップデート', '소식', 'Updates'],
    explore: ['探索', '探索', 'さがす', '탐색', 'Explore'],
    me: ['我', '我', '自分', '나', 'Me'],
    more: ['更多', '更多', 'その他', '더보기', 'More'],
    settings: ['設定', '设置', '設定', '설정', 'Settings'],
    you: ['你', '你', 'あなた', '나', 'You'],
    search: ['搜尋角色、聊天記錄', '搜索角色、聊天记录', 'キャラ・トークを検索', '캐릭터·대화 검색', 'Search people and messages'],
    all: ['全部', '全部', 'すべて', '전체', 'All'],
    unread: ['未讀', '未读', '未読', '안 읽음', 'Unread'],
    nUnread: ['{n} 則未讀', '{n} 条未读', '未読 {n} 件', '안 읽음 {n}개', '{n} unread'],
    link: ['聯機好友', '联机好友', 'オンラインの友だち', '온라인 친구', 'Online friends'],
    linkSub: ['用好友碼加真人朋友，一起聊天', '用好友码加真人朋友，一起聊天', 'フレンドコードで実際の友だちを追加', '친구 코드로 실제 친구 추가', 'Add real friends with a friend code'],
    groups: ['群聊', '群聊', 'グループ', '그룹 채팅', 'Group chats'],
    groupsSub: ['和幾位角色一起聊', '和几位角色一起聊', '複数のキャラと一緒に', '여러 캐릭터와 함께', 'Talk with several characters'],
    yday: ['昨天', '昨天', '昨日', '어제', 'Yesterday'],
    wk: ['週日 週一 週二 週三 週四 週五 週六', '周日 周一 周二 周三 周四 周五 周六', '日曜 月曜 火曜 水曜 木曜 金曜 土曜', '일 월 화 수 목 금 토', 'Sun Mon Tue Wed Thu Fri Sat'],
    none: ['還沒有對話。到「角色」分頁認識一位，或自己建立一位，TA 的聊天就會出現在這裡。', '还没有对话。到「角色」页认识一位，或自己创建一位，TA 的聊天就会出现在这里。', 'まだトークがありません。「キャラ」タブで誰かと出会うか、自分で作ると、ここに表示されます。', '아직 대화가 없어요. 「캐릭터」 탭에서 만나거나 직접 만들면 여기에 표시돼요.', 'No chats yet. Meet someone in the Characters tab, or create your own, and they will show up here.'],
    noneGo: ['去找角色', '去找角色', 'キャラを探す', '캐릭터 찾기', 'Find characters'],
    hub: ['角色', '角色', 'キャラ', '캐릭터', 'Characters'],
    noneT: ['這裡還很安靜', '这里还很安静', 'まだ静かです', '아직 조용해요', 'Quiet for now'],
    allread: ['都看過了', '都看过了', 'すべて既読です', '모두 읽었어요', 'All caught up'],
    noChar: ['還沒有角色。', '还没有角色。', 'まだキャラがいません。', '아직 캐릭터가 없어요.', 'No characters yet.'],
    nChar: ['{n} 位角色', '{n} 位角色', 'キャラ {n} 人', '캐릭터 {n}명', '{n} characters'],
    newChar: ['新增角色', '新建角色', 'キャラを追加', '캐릭터 추가', 'New character'],
    newCharSub: ['快速創建・詳細創建・匯入角色卡', '快速创建・详细创建・导入角色卡', 'かんたん作成・詳細作成・カード読み込み', '빠른 생성 · 상세 생성 · 카드 가져오기', 'Quick, detailed, or import a card'],
    moments: ['朋友圈', '朋友圈', 'モーメンツ', '모멘트', 'Moments'],
    momentsSub: ['看看 TA 們今天在做什麼', '看看 TA 们今天在做什么', 'みんなの今日をのぞく', '오늘 다들 뭐 하는지 보기', 'See what everyone is up to'],
    letters: ['信箱', '信箱', '手紙', '편지함', 'Letters'],
    photos: ['相簿', '相册', 'アルバム', '앨범', 'Photos'],
    pay: ['錢包', '钱包', 'ウォレット', '지갑', 'Wallet'],
    paySub: ['WARMTH PAY・身分帳戶、角色給的卡', 'WARMTH PAY・身份账户、角色给的卡', 'WARMTH PAY・キャラからのカード', 'WARMTH PAY・캐릭터가 준 카드', 'WARMTH PAY · cards from characters'],
    wallet: ['充值中心', '充值中心', 'チャージ', '충전 센터', 'Top up'],
    stickers: ['表情', '表情', 'スタンプ', '이모티콘', 'Stickers'],
    roomLook: ['聊天室外觀', '聊天室外观', 'トークルームの見た目', '채팅방 꾸미기', 'Chat room look'],
    uiPick: ['聊天介面與主題', '聊天界面与主题', 'レイアウトとテーマ', '레이아웃·테마', 'Layout & theme'],
    quick: ['快捷面板', '快捷面板', 'クイックパネル', '빠른 메뉴', 'Quick panel'],
    readall: ['全部標成已讀', '全部标为已读', 'すべて既読にする', '모두 읽음으로 표시', 'Mark all as read'],
    profile: ['個人資料', '个人资料', 'プロフィール', '프로필', 'Profile'],
    studio: ['介面工作室', '界面工作室', 'UI スタジオ', 'UI 스튜디오', 'UI Studio'],
    frames: ['頭像框工坊', '头像框工坊', 'アイコンフレーム工房', '프로필 테두리 공방', 'Avatar frames'],
    forumSub: ['論壇與匿名樹洞', '论坛与匿名树洞', '掲示板と匿名のつぶやき', '포럼과 익명 게시판', 'Forum & anonymous board'],
    mood: ['心情日曆', '心情日历', 'きもちカレンダー', '기분 캘린더', 'Mood calendar'],
    moodSub: ['每天的心情與日常', '每天的心情与日常', '毎日の気分と日常', '매일의 기분과 일상', 'Daily moods and moments'],
    listen: ['一起聽', '一起听', 'いっしょに聴く', '같이 듣기', 'Listen together'],
    listenSub: ['網易雲播放器', '网易云播放器', 'NetEase プレーヤー', '넷이즈 플레이어', 'NetEase player'],
    city: ['新霓市', '新霓市', '新霓市', '신예시', 'Neon City'],
    citySub: ['城市、工作與居民', '城市、工作与居民', '街・仕事・住民', '도시 · 일 · 주민', 'City, work and residents'],
    nest: ['次元小窩', '次元小窝', '次元の小部屋', '차원 아지트', 'Fandom nest'],
    nestSub: ['自介卡、谷子、同好、OC', '自介卡、谷子、同好、OC', '自己紹介カード・グッズ・同好・OC', '소개 카드 · 굿즈 · 동호 · OC', 'Intro cards, merch, fans, OCs'],
    dream: ['深藍夢境', '深蓝梦境', '深藍の夢', '딥블루 드림', 'Deep-blue dream'],
    dreamSub: ['月光湖面開場與動態桌面', '月光湖面开场与动态桌面', '月明かりの湖のオープニング', '달빛 호수 오프닝과 라이브 배경', 'Moonlit-lake opening & live wallpaper'],
    vapor: ['蒸汽夢境', '蒸汽梦境', 'ヴェイパーの夢', '베이퍼 드림', 'Vapor dream'],
    vaporSub: ['薰衣草蒸汽波開場與動態桌面', '薰衣草蒸汽波开场与动态桌面', 'ラベンダー色のオープニング', '라벤더 베이퍼웨이브 오프닝', 'Lavender vaporwave opening'],
    status: ['＋ 狀態', '＋ 状态', '＋ ステータス', '＋ 상태', '+ Status'],
    statusPh: ['現在的狀態，例如：在讀書', '现在的状态，例如：在读书', 'いまのステータス（例：読書中）', '지금 상태 (예: 독서 중)', 'Your status, e.g. reading'],
    save: ['儲存', '保存', '保存', '저장', 'Save'],
    done: ['完成', '完成', '完了', '완료', 'Done'],
    recent: ['最近聊過', '最近聊过', '最近のトーク', '최근 대화', 'Recent'],
    yourNote: ['你的狀態', '你的状态', 'あなたのひとこと', '내 상태', 'Your note'],
    // 聊天室的訊息狀態（Main.dc.html 用）：都綁在真的資料上
    stSending: ['傳送中', '发送中', '送信中', '전송 중', 'Sending'],
    stSent: ['已送達', '已送达', '送信済み', '전송됨', 'Delivered'],
    stRead: ['已讀', '已读', '既読', '읽음', 'Read'],
    stFail: ['未送出', '未发出', '未送信', '전송 실패', 'Not sent'],
    // 選擇器
    pkTitle: ['聊天介面', '聊天界面', 'チャット画面', '채팅 화면', 'Chat interface'],
    pkSub: ['排版決定版面，主題決定餘溫排版的配色與插畫', '排版决定版面，主题决定余温排版的配色与插画', 'レイアウトで画面構成、テーマで余温レイアウトの配色を選びます', '레이아웃은 화면 구성, 테마는 여온 레이아웃의 색을 정해요', 'Layout sets the structure; theme sets the colours of the Warmth layout'],
    pkLayout: ['排版', '排版', 'レイアウト', '레이아웃', 'Layout'],
    pkTheme: ['主題', '主题', 'テーマ', '테마', 'Theme'],
    newTag: ['新', '新', 'NEW', 'NEW', 'NEW'],
    pkLayoutNote: ['整個聊天一起換：列表、分頁列、聊天室、輸入列、朋友圈。淺色與夜色跟著系統配色。', '整个聊天一起换：列表、标签栏、聊天室、输入栏、朋友圈。浅色与夜色跟随系统配色。', 'リスト・タブ・トークルーム・入力欄・モーメンツがまとめて切り替わります。ライト／ナイトはシステム設定に従います。', '목록 · 탭 · 채팅방 · 입력창 · 모멘트가 한꺼번에 바뀌어요. 라이트/나이트는 시스템 설정을 따라요.', 'Changes the whole chat: list, tabs, room, input bar and Moments. Light and night follow the system tone.'],
    pkThemeNote: ['主題只在「餘溫」排版下生效；選一個主題會切回餘溫排版。', '主题只在「余温」排版下生效；选一个主题会切回余温排版。', 'テーマは「余温」レイアウトでのみ有効です。選ぶと余温レイアウトに戻ります。', '테마는 「여온」 레이아웃에서만 적용돼요. 고르면 여온 레이아웃으로 돌아가요.', 'Themes apply to the Warmth layout only; picking one switches back to it.'],
    pkCredit: ['排版參考常見通訊 App 的使用習慣，版面、圖示與配色由餘溫自行繪製，與各品牌無關。', '排版参考常见通讯 App 的使用习惯，版面、图标与配色由余温自行绘制，与各品牌无关。', 'レイアウトは一般的なメッセージアプリの操作感を参考にした余温オリジナルで、各ブランドとは関係ありません。', '레이아웃은 흔한 메신저의 사용 습관을 참고해 여온이 직접 그린 것으로, 각 브랜드와는 무관해요.', 'Layouts are original designs inspired by common messaging conventions and are not affiliated with any brand.'],
    pkOwn: ['餘溫原創', '余温原创', '余温オリジナル', '여온 오리지널', 'Warmth originals'],
    pkFamiliar: ['熟悉的通訊軟體版面', '熟悉的通讯软件版面', 'おなじみのアプリ風', '익숙한 메신저 화면', 'Familiar app layouts'],
    using: ['使用中', '使用中', '使用中', '사용 중', 'In use'],
    close: ['關閉', '关闭', '閉じる', '닫기', 'Close'],
    mist: ['霧', '雾', '霧', '안개', 'Mist'],
    mistSub: ['預設 · 淺色與夜', '默认 · 浅色与夜', '標準 · ライトとナイト', '기본 · 라이트와 나이트', 'Default · light & night']
  };
  function t(k, n) {
    var r = D[k]; if (!r) return k;
    var s = r[CODES.indexOf(lang())] || r[0];
    return n === undefined ? s : s.replace('{n}', n);
  }

  // ---------- 登記表 ----------
  // nav.kind：float 浮起的膠囊／bar 貼底的列／rail 左側欄；labels：分頁有沒有字；tabs：[頁, 字串鍵, 圖示鍵]
  // title：四頁的標題字串鍵；head：頂列的樣子（title 大標題／me 頭像＋名字／user 自己的名字當標題）
  // chips：消息頁有沒有「全部／未讀」；stories：消息頁上方有沒有一排頭像；fab：右下角的新增鈕
  var S = [
    { id: 'warmth', n: ['餘溫', '余温', '余温', '여온', 'Warmth'], s: ['霧 · 預設排版', '雾 · 默认排版', '霧 · 標準レイアウト', '안개 · 기본 레이아웃', 'Mist · default layout'],
      nav: { kind: 'float', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    // 餘溫自己的六種美術排版（不參考任何通訊軟體），排在預設後面；共用的骨架在 os/chat-styles-art.css，各自的樣子在 os/chat-styles/<id>.css
    { id: 'glass', n: ['清透', '清透', 'クリア', '클리어', 'Clear Glass'], s: ['擬物玻璃 · 白天霧藍、夜裡星空', '拟物玻璃 · 白天雾蓝、夜里星空', 'ガラス · 昼は霧、夜は星空', '유리 · 낮엔 안개, 밤엔 별', 'Glass · mist by day, stars by night'], art: true, css: true,
      nav: { kind: 'float', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'letter', n: ['紙間', '纸间', '便箋', '편지지', 'Paper Letter'], s: ['信紙 · 手撕紙片、紙膠帶與封蠟', '信纸 · 手撕纸片、纸胶带与封蜡', '便箋 · ちぎり紙と封蝋', '편지지 · 찢은 종이와 봉랍', 'Letter · torn paper, washi tape, wax seal'], art: true, css: true,
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title' },
    { id: 'lace', n: ['蕾絲', '蕾丝', 'レース', '레이스', 'Lace'], s: ['粉色蕾絲 · 花邊、緞面與鏤空小花', '粉色蕾丝 · 花边、缎面与镂空小花', 'ピンクレース · サテンと透かしの小花', '핑크 레이스 · 새틴과 구멍 자수 꽃', 'Pink lace · scallops, satin and eyelet flowers'], art: true, css: true,
      nav: { kind: 'float', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'pixel', n: ['像素', '像素', 'ピクセル', '픽셀', 'Pixel'], s: ['粉色舊電腦視窗 · 方塊按鈕與像素愛心', '粉色旧电脑窗口 · 方块按钮与像素爱心', 'ピンクのレトロな窓 · 四角いボタンとドットのハート', '핑크 레트로 창 · 네모 버튼과 픽셀 하트', 'Pink retro window · bevel buttons, pixel hearts'], art: true, css: true,
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'rain', n: ['雨霧', '雨雾', '雨の窓', '비 오는 창', 'Rainy Window'], s: ['起霧的玻璃窗 · 水珠、細字與留白', '起雾的玻璃窗 · 水珠、细字与留白', '曇った窓 · 雨粒と細い文字', '김 서린 창 · 빗방울과 가는 글씨', 'Misted glass · raindrops, fine type'], art: true, css: true,
      nav: { kind: 'float', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'mono', n: ['黑白', '黑白', 'モノクロ', '흑백', 'Monochrome'], s: ['銀鹽相片 · 窗光、相紙與襯線字', '银盐相片 · 窗光、相纸与衬线字', '銀塩写真 · 窓の光と印画紙', '은염 사진 · 창가의 빛과 인화지', 'Silver print · window light, photo paper, serif'], art: true, css: true,
      nav: { kind: 'float', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    // 2026-12-23 第三批（照使用者給的十六張參考圖的感覺重新創作）：css: 'dream'／'scrap' 各有兩種共用一份；font：選到這一種才載的字型（os/fonts/<名字>/）
    { id: 'sprout', n: ['萌芽', '萌芽', 'ふたば', '새싹', 'Sprout'], s: ['小芽頭像與連在一起的膠囊 · 白天天空，夜裡黑軟糖', '小芽头像与连在一起的胶囊 · 白天天空，夜里黑软糖', 'ふたばのアイコン · 昼は空、夜は黒いグミ', '새싹 아바타 · 낮엔 하늘, 밤엔 검은 젤리', 'Sprouting avatars · sky by day, black gummy by night'], art: true, css: true, fresh: true, font: 'hand',
      nav: { kind: 'float', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true, stories: true },
    { id: 'doodle', n: ['塗鴉', '涂鸦', 'らくがき', '낙서', 'Doodle'], s: ['點點本上的手繪線 · 歪歪的泡泡與手寫字', '点点本上的手绘线 · 歪歪的泡泡与手写字', 'ドット方眼の落書き · ゆがんだ吹き出し', '도트 노트 낙서 · 삐뚤한 말풍선', 'Dotted notebook · wobbly ink bubbles, handwriting'], art: true, css: true, fresh: true, font: 'hand',
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'tears', n: ['淚滴', '泪滴', 'なみだ', '눈물', 'Teardrop'], s: ['蠟筆畫的水滴 · 兩圈沒對齊的藍線', '蜡笔画的水滴 · 两圈没对齐的蓝线', 'クレヨンのしずく · ずれた青い線', '크레용 물방울 · 어긋난 파란 선', 'Crayon drops · two blue outlines that miss'], art: true, css: true, fresh: true, font: 'hand',
      nav: { kind: 'float', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'dialup', n: ['撥接年代', '拨号年代', 'ダイヤルアップ', '모뎀 시절', 'Dial-up'], s: ['松石綠桌面 · 灰色立體方塊與像素字', '松石绿桌面 · 灰色立体方块与像素字', '青緑のデスクトップ · 灰色の立体ボタン', '청록 바탕화면 · 회색 입체 버튼', 'Teal desktop · grey bevels, pixel type'], art: true, css: true, fresh: true, font: 'px',
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'skywin', n: ['藍窗', '蓝窗', 'あおい窓', '파란 창', 'Blue Window'], s: ['亮面藍色視窗 · 水晶按鈕與像素字', '亮面蓝色窗口 · 水晶按钮与像素字', 'つやつやの青い窓 · クリスタルボタン', '반짝이는 파란 창 · 크리스털 버튼', 'Glossy blue windows · crystal buttons, pixel type'], art: true, css: true, fresh: true, font: 'px',
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'candywin', n: ['粉雲視窗', '粉云窗口', 'ピンク雲の窓', '분홍 구름 창', 'Pink Cloud'], s: ['粉紫雲海與像素視窗 · 水藍泡泡', '粉紫云海与像素窗口 · 水蓝泡泡', 'ピンクの雲海とドットの窓', '분홍 구름과 픽셀 창', 'Pink clouds and pixel windows · aqua bubbles'], art: true, css: 'dream', fresh: true, font: 'px',
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'capsule', n: ['糖衣夢', '糖衣梦', '糖衣の夢', '사탕 꿈', 'Sugar Dream'], s: ['丁香色的天 · 圓潤泡泡與電影字幕', '丁香色的天 · 圆润泡泡与电影字幕', 'ライラックの空 · 丸い吹き出しと映画の字幕', '라일락 하늘 · 둥근 말풍선과 영화 자막', 'Lilac sky · round bubbles, film-style captions'], art: true, css: 'dream', fresh: true, font: 'px',
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'scrapdot', n: ['黑白剪貼・圓點', '黑白剪贴・圆点', '白黒スクラップ・水玉', '흑백 스크랩 · 물방울', 'Scrapbook Dots'], s: ['活頁夾與圓點紙 · 琴鍵、方框泡泡', '活页夹与圆点纸 · 琴键、方框泡泡', 'リングノートと水玉 · 鍵盤と四角い吹き出し', '링노트와 물방울 · 건반과 네모 말풍선', 'Ring binder and dots · piano keys, boxed bubbles'], art: true, css: 'scrap', fresh: true,
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'scrapbow', n: ['黑白剪貼・緞帶', '黑白剪贴・缎带', '白黒スクラップ・リボン', '흑백 스크랩 · 리본', 'Scrapbook Bow'], s: ['條紋與橫過去的碎花緞帶 · 圓角泡泡', '条纹与横过去的碎花缎带 · 圆角泡泡', 'ストライプと小花のリボン · 丸い吹き出し', '줄무늬와 꽃무늬 리본 · 둥근 말풍선', 'Stripes and a floral ribbon · rounded bubbles'], art: true, css: 'scrap', fresh: true,
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'crystal', n: ['紫晶信箋', '紫晶信笺', '紫水晶の手紙', '자수정 편지', 'Amethyst Letter'], s: ['深夜書桌上的紫水晶 · 適合長文', '深夜书桌上的紫水晶 · 适合长文', '夜の机と紫水晶 · 長い文章に', '밤의 책상과 자수정 · 긴 글에 좋은', 'Amethyst on a night desk · made for long reading'], art: true, css: true, fresh: true, prose: true,
      nav: { kind: 'float', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'bluefly', n: ['藍蝶', '蓝蝶', '青い蝶', '푸른 나비', 'Blue Butterfly'], s: ['黑底一抹深藍 · 像詩集的排字', '黑底一抹深蓝 · 像诗集的排字', '黒に深い青 · 詩集のような組版', '검정에 짙은 파랑 · 시집 같은 조판', 'Black and deep blue · set like a book of poems'], art: true, css: true, fresh: true, prose: true,
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'jadedesk', n: ['墨綠手稿', '墨绿手稿', '深緑の手稿', '초록 원고', 'Green Manuscript'], s: ['墨綠燈下的手稿與細框 · 適合長文', '墨绿灯下的手稿与细框 · 适合长文', '緑の灯りと手稿 · 長い文章に', '초록 불빛 아래 원고 · 긴 글에 좋은', 'Manuscripts under green light · made for long reading'], art: true, css: true, fresh: true, prose: true,
      nav: { kind: 'float', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'liquid', n: ['液態', '液态', 'リキッド', '리퀴드', 'Liquid'], s: ['透明的水珠泡泡 · 兩個人的頭像在上面', '透明的水珠泡泡 · 两个人的头像在上面', '透きとおる水の吹き出し · ふたりのアイコン', '투명한 물방울 말풍선 · 위에는 두 사람', 'Clear liquid bubbles · both of you on top'], art: true, css: true, fresh: true,
      nav: { kind: 'float', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    // 2026-12-23 第二批（照使用者給的七張參考圖的感覺重新創作）：css: 'syrup' 的兩種共用 os/chat-styles/syrup.css，只換配色
    { id: 'riso', n: ['藍印', '蓝印', 'ブルー印刷', '블루 프린트', 'Blue Riso'], s: ['孔版印刷 · 網點、撕紙與歪貼的紙條', '孔版印刷 · 网点、撕纸与歪贴的纸条', 'リソグラフ · 網点、ちぎり紙、斜めのラベル', '리소 인쇄 · 망점, 찢은 종이, 비뚤한 라벨', 'Riso print · halftone, torn paper, skewed labels'], art: true, css: true, fresh: true,
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'ribbon', n: ['緞帶', '缎带', 'リボン', '리본', 'Ribbon'], s: ['淡藍布紋 · 蝴蝶結、立體小圓鈕與虛線名牌', '淡蓝布纹 · 蝴蝶结、立体小圆钮与虚线名牌', '水色の布 · リボンと小さな丸ボタン', '하늘색 천 · 리본과 동그란 버튼', 'Pale blue cloth · bows, puffy buttons, dashed tags'], art: true, css: true, fresh: true,
      nav: { kind: 'float', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'tide', n: ['水影', '水影', '水かげ', '물그림자', 'Water Light'], s: ['水光封面 · 兩個人的名片與帶尾巴的泡泡', '水光封面 · 两个人的名片与带尾巴的泡泡', '水面のカバー · ふたりの名刺としっぽの吹き出し', '물빛 커버 · 둘의 명함과 꼬리 말풍선', 'Water-light cover · a card for two, tailed bubbles'], art: true, css: true, fresh: true,
      nav: { kind: 'float', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true, stories: true },
    { id: 'syrup', n: ['滴糖・莓', '滴糖・莓', 'とろりベリー', '딸기 시럽', 'Berry Drip'], s: ['莓果糖漿往下滴 · 圓點紙與粗線小方框', '莓果糖浆往下滴 · 圆点纸与粗线小方框', 'いちごシロップ · 水玉と太い線の四角', '흘러내리는 딸기 시럽 · 물방울과 굵은 선 상자', 'Dripping berry syrup · dots and bold little boxes'], art: true, css: true, fresh: true,
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'syrupmint', n: ['滴糖・薄荷', '滴糖・薄荷', 'とろりミント', '민트 시럽', 'Mint Drip'], s: ['薄荷糖漿配可可 · 圓點紙與粗線小方框', '薄荷糖浆配可可 · 圆点纸与粗线小方框', 'ミントとココア · 水玉と太い線の四角', '민트 시럽과 코코아 · 물방울과 굵은 선 상자', 'Mint syrup and cocoa · dots and bold little boxes'], art: true, css: 'syrup', fresh: true,
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'onyx', n: ['黑糖', '黑糖', '黒飴', '흑사탕', 'Black Candy'], s: ['留白 · 黑色糖果泡泡、浮起的頭像與一點粉', '留白 · 黑色糖果泡泡、浮起的头像与一点粉', '余白 · 黒い飴の吹き出しとひとさじのピンク', '여백 · 검은 사탕 말풍선과 분홍 한 점', 'White space · black candy bubbles, a touch of pink'], art: true, css: true, fresh: true,
      nav: { kind: 'float', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    // 美化主題（2026-12-22，照使用者給的風格方向做的原創版）：樣式檔選到才載入，不拖慢其他人的開頁。
    // css: true 的檔名就是代號；css: 'scene' 的四種共用版面 os/chat-styles/scene.css，own: true 再各自疊上自己的 <代號>.css（配色、底圖、氣泡輪廓與招牌細節）
    { id: 'curtain', n: ['窗紗', '窗纱', 'レースの窓', '창가 커튼', 'Sheer Curtain'], s: ['紗簾後的房間 · 窗簾桿、縫線與淡粉泡泡', '纱帘后的房间 · 窗帘杆、缝线与淡粉泡泡', '薄いカーテンの部屋 · 縫い目と淡いピンク', '얇은 커튼이 있는 방 · 바느질선과 연분홍 말풍선', 'Behind sheer curtains · stitched hems, blush'], art: true, css: 'scene', own: true,
      nav: { kind: 'float', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'snow', n: ['雪站', '雪站', '雪の駅', '눈 내린 역', 'Snow Station'], s: ['雪後的月台 · 積雪的泡泡與晴空藍', '雪后的月台 · 积雪的泡泡与晴空蓝', '雪のホーム · 雪をかぶった吹き出しと空色', '눈 쌓인 승강장 · 눈 덮인 말풍선과 하늘색', 'Snowy platform · snow-capped bubbles, sky blue'], art: true, css: 'scene', own: true,
      nav: { kind: 'float', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'street', n: ['夜街', '夜街', '夜の通り', '밤거리', 'Night Street'], s: ['黃昏到深夜的街角 · 霓虹與可可色', '黄昏到深夜的街角 · 霓虹与可可色', '夕暮れから夜の街角 · ネオンとココア', '해 질 녘부터 밤까지의 길모퉁이 · 네온과 코코아', 'Dusk to midnight corner · neon, cocoa'], art: true, css: 'scene', own: true,
      nav: { kind: 'float', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'grove', n: ['綠影', '绿影', 'みどりの影', '초록 그림자', 'Green Shade'], s: ['水面與葉影 · 波光、葉形泡泡與鼠尾草綠', '水面与叶影 · 波光、叶形泡泡与鼠尾草绿', '水面と葉影 · 木の葉の吹き出しとセージ', '수면과 잎 그림자 · 잎 모양 말풍선과 세이지', 'Water and leaves · leaf bubbles, sage'], art: true, css: 'scene', own: true,
      nav: { kind: 'float', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'chapel', n: ['聖堂', '圣堂', '聖堂', '예배당', 'Chapel'], s: ['黑白哥德 · 尖拱、羽翼與銀色十字', '黑白哥特 · 尖拱、羽翼与银色十字', 'モノクロゴシック · 尖塔アーチと翼', '흑백 고딕 · 첨탑 아치와 날개', 'Mono gothic · arches, wings, silver crosses'], art: true, css: true,
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true, stories: true },
    { id: 'custard', n: ['奶油', '奶油', 'カスタード', '커스터드', 'Custard'], s: ['奶油底手寫字 · 淡藍、淡粉與切角泡泡', '奶油底手写字 · 淡蓝、淡粉与切角泡泡', 'クリーム地に手書き · 水色とピンク', '크림 바탕 손글씨 · 하늘색과 분홍', 'Cream and handwriting · baby blue, pink'], art: true, css: true,
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'pocket', n: ['掌機', '掌机', 'ポケット通信', '포켓 채팅', 'Pocket Chat'], s: ['像素掌機聊天室 · 名字標籤與橫線紙', '像素掌机聊天室 · 名字标签与横线纸', 'ドットの携帯機 · 名札と罫線', '도트 게임기 채팅방 · 이름표와 줄노트', 'Handheld pixel chat · name tags, ruled paper'], art: true, css: true,
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'soda', n: ['汽水', '汽水', 'ソーダ', '소다', 'Soda Pop'], s: ['薄荷果凍 · 亮面按鈕、上升的氣泡與冰品剪紙', '薄荷果冻 · 亮面按钮、上升的气泡与冰品剪纸', 'ミントゼリー · つやつやボタンと氷菓の切り絵', '민트 젤리 · 반짝 버튼과 종이로 오린 빙과', 'Mint jelly · glossy buttons, cut-paper treats'], art: true, css: true,
      nav: { kind: 'float', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'green', n: ['綠泡泡', '绿泡泡', 'グリーンバブル', '그린 버블', 'Green Bubble'], s: ['微信式排版', '微信式排版', 'WeChat 風', 'WeChat 스타일', 'WeChat style'], css: true,
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'contacts', 'people'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title' },
    { id: 'sky', n: ['晴藍', '晴蓝', 'はれ空ブルー', '맑은 파랑', 'Clear Blue'], s: ['QQ 式排版', 'QQ 式排版', 'QQ 風', 'QQ 스타일', 'QQ style'], css: true,
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'msgs', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'people', 'people'], ['discover', 'feed', 'star']] },
      title: { inbox: 'msgs', contacts: 'people', discover: 'feed', me: 'me' }, head: 'me' },
    { id: 'ink', n: ['墨線', '墨线', 'インクライン', '잉크 라인', 'Ink Line'], s: ['X（推特）式排版', 'X（推特）式排版', 'X（Twitter）風', 'X(트위터) 스타일', 'X (Twitter) style'], css: true,
      nav: { kind: 'bar', labels: false, tabs: [['inbox', 'dms', 'mail'], ['hub', 'hub', 'hub'], ['contacts', 'people', 'people'], ['discover', 'explore', 'search'], ['me', 'me', 'me']] },
      title: { inbox: 'dms', contacts: 'people', discover: 'explore', me: 'me' }, head: 'avatar', chips: true, fab: true },
    { id: 'butter', n: ['奶油黃', '奶油黄', 'バターイエロー', '버터 옐로', 'Butter Yellow'], s: ['KakaoTalk 式排版', 'KakaoTalk 式排版', 'KakaoTalk 風', '카카오톡 스타일', 'KakaoTalk style'], css: true,
      nav: { kind: 'bar', labels: false, tabs: [['contacts', 'friends', 'me'], ['inbox', 'chats', 'chat'], ['hub', 'hub', 'hub'], ['discover', 'discover', 'compass'], ['me', 'more', 'dots']] },
      title: { inbox: 'chats', contacts: 'friends', discover: 'discover', me: 'more' }, head: 'title', chips: true },
    { id: 'plane', css: true, n: ['藍天', '蓝天', '青空', '푸른 하늘', 'Open Sky'], s: ['Telegram 式排版', 'Telegram 式排版', 'Telegram 風', '텔레그램 스타일', 'Telegram style'],
      nav: { kind: 'float', labels: true, tabs: [['contacts', 'people', 'me'], ['inbox', 'chats', 'bubble2'], ['hub', 'hub', 'hub'], ['discover', 'discover', 'compass'], ['me', 'settings', 'gear']] },
      title: { inbox: 'chats', contacts: 'people', discover: 'discover', me: 'settings' }, head: 'title', chips: true },
    { id: 'lime', n: ['青檸', '青柠', 'ライム', '라임', 'Lime'], s: ['LINE 式排版', 'LINE 式排版', 'LINE 風', '라인 스타일', 'LINE style'], css: true,
      // 角色放最左邊（2026-12-13 她要的）
      nav: { kind: 'bar', labels: true, tabs: [['hub', 'hub', 'hub'], ['contacts', 'home', 'home'], ['inbox', 'chats', 'chat'], ['discover', 'discover', 'compass'], ['me', 'me', 'me']] },
      title: { inbox: 'chats', contacts: 'home', discover: 'discover', me: 'me' }, head: 'title', chips: true },
    { id: 'dusk', css: true, n: ['晚霞', '晚霞', '夕焼け', '노을', 'Sunset'], s: ['Instagram 式排版', 'Instagram 式排版', 'Instagram 風', '인스타그램 스타일', 'Instagram style'],
      nav: { kind: 'bar', labels: false, tabs: [['inbox', 'dms', 'chat'], ['hub', 'hub', 'hub'], ['discover', 'explore', 'search'], ['contacts', 'people', 'people'], ['me', 'me', '@me']] },
      title: { inbox: 'dms', contacts: 'people', discover: 'explore', me: 'me' }, head: 'user', chips: true, stories: true },
    { id: 'night', css: true, n: ['夜談', '夜谈', '夜ばなし', '밤 이야기', 'Night Talk'], s: ['Discord 式排版', 'Discord 式排版', 'Discord 風', '디스코드 스타일', 'Discord style'],
      nav: { kind: 'rail', labels: false, tabs: [['inbox', 'dmTitle', 'chat'], ['hub', 'hub', 'hub'], ['contacts', 'friends', 'people'], ['discover', 'discover', 'compass'], ['me', 'you', '@me']] },
      title: { inbox: 'dmTitle', contacts: 'friends', discover: 'discover', me: 'you' }, head: 'title' },
    { id: 'mint', css: true, n: ['薄荷', '薄荷', 'ミント', '민트', 'Mint'], s: ['WhatsApp 式排版', 'WhatsApp 式排版', 'WhatsApp 風', '왓츠앱 스타일', 'WhatsApp style'],
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'talks', 'bubble2'], ['hub', 'hub', 'hub'], ['discover', 'feed', 'star'], ['contacts', 'people', 'people'], ['me', 'you', 'me']] },
      title: { inbox: 'talks', contacts: 'people', discover: 'feed', me: 'you' }, head: 'title', chips: true }
  ];
  var BY = {}; S.forEach(function (s) { BY[s.id] = s; });
  function nameOf(s) { return s.n[CODES.indexOf(lang())] || s.n[0]; }
  function subOf(s) { return s.s[CODES.indexOf(lang())] || s.s[0]; }

  // ---------- 各排版自己的樣式檔（css: true 的才有） ----------
  // 開頁時目前的那一種直接寫進 <head>（畫面出來前就載好，不會閃一下）；選擇器打開時把其餘的也載進來（小預覽要用它們的變數）。
  // 一律插在 chat-styles-art.css 後面：開頁載入和之後才選的，疊層順序一樣。
  var BASE = (document.currentScript && document.currentScript.src || 'chat-styles.js').replace(/chat-styles\.js.*$/, 'chat-styles/'), sheets = {};
  function sheetOf(id) { var c = BY[id] && BY[id].css; return c === true ? id : c || ''; }   // 這種排版的樣式檔叫什麼（沒有自己的檔就是空字串）
  function sheetsOf(id) { var f = sheetOf(id), o = f ? [f] : []; if (f && BY[id].own) o.push(id); return o; }   // 要載哪幾個檔：共用版面在前，自己的在後
  function ready(id) { return sheetsOf(id).every(function (f) { return sheets[f] === 1; }); }
  // 初次開頁的 link 由解析器建立。先在文件捕捉它的結果，仍讓樣式擋住
  // 後面第一個腳本。選單後加的 link 則直接聽自己的結果。
  function watch(f, link) {
    var host = link || document;
    return (sheets[f] = new Promise(function (done) {
      function finish(e) {
        var el = e.target;
        if (!link && (el.tagName !== 'LINK' || el.getAttribute('data-wcs') !== f)) return;
        host.removeEventListener('load', finish, true);
        host.removeEventListener('error', finish, true);
        if (e.type === 'load') { sheets[f] = 1; done(true); }
        else { el.remove(); delete sheets[f]; done(false); }
      }
      host.addEventListener('load', finish, true);
      host.addEventListener('error', finish, true);
    }));
  }
  // 有些排版配自己的字型（像素字、手寫字）：真的在用才載；字型切成小包，畫面上有哪些字才抓哪幾包。載不到就用系統字
  function font(id) {
    var f = BY[id] && BY[id].font, l; if (!f || sheets['@' + f]) return; sheets['@' + f] = 1;
    l = document.createElement('link'); l.rel = 'stylesheet'; l.href = BASE.replace(/chat-styles\/$/, 'fonts/') + f + '/' + f + '.css'; l.setAttribute('data-wcs-font', f);
    l.onerror = function () { l.remove(); delete sheets['@' + f]; }; document.head.appendChild(l);
  }
  var asks = {};   // 還在等的那幾種：重疊的請求共用同一個結果
  function need(id) {
    if (asks[id]) return asks[id];
    return (asks[id] = Promise.all(sheetsOf(id).map(load)).then(function (r) { delete asks[id]; return r.every(Boolean); }));
  }
  function load(f) {
    if (sheets[f] === 1) return Promise.resolve(true);
    if (sheets[f]) return sheets[f];
    var l = document.createElement('link'), after = null;
    l.rel = 'stylesheet'; l.href = BASE + f + '.css'; l.setAttribute('data-wcs', f);
    var pending = watch(f, l);
    document.querySelectorAll('link[data-wcs], link[href^="chat-styles-art.css"]').forEach(function (x) { after = x; });
    if (after) after.parentNode.insertBefore(l, after.nextSibling); else document.head.appendChild(l);
    return pending;
  }
  // 選單開著時，變更通知也會重畫預覽。不要把這次重畫當成使用者重試。
  function needAll() { if (!notifying) S.forEach(function (s) { need(s.id); }); }
  // 適合長文的排版（prose: true）：回覆排成書頁、最前面有信頭的那支程式（os/chat-prose.js），真的在用才載
  function prose(id, early) {
    var l; if (!BY[id] || !BY[id].prose || sheets['@prose'] || window.YWProse) return; sheets['@prose'] = 1;
    var src = BASE.replace(/chat-styles\/$/, 'chat-prose.js');
    if (early) { document.write('<script defer src="' + src + '"><\/script>'); return; }   // 開頁時：等頁面自己的程式都跑完才執行
    l = document.createElement('script'); l.src = src; l.onerror = function () { l.remove(); delete sheets['@prose']; }; document.head.appendChild(l);
  }

  // ---------- 目前的選擇 ----------
  function get() {
    var v = prefs.layout();
    return BY[v] ? v : 'warmth';
  }
  var booting = document.readyState === 'loading' && !!document.currentScript;
  function apply() {
    var id = get(), R = document.documentElement;
    if (R.getAttribute('data-chat-style') !== id) R.setAttribute('data-chat-style', id);
    if ((R.getAttribute('data-chat-kit') || '') !== sheetOf(id)) { if (sheetOf(id)) R.setAttribute('data-chat-kit', sheetOf(id)); else R.removeAttribute('data-chat-kit'); }   // 共用一份版面的排版用這個認
    font(id); prose(id, booting);
    if (R.getAttribute('data-chat-lang') !== lang()) R.setAttribute('data-chat-lang', lang());
    return id;
  }
  var subs = [], notifying = false, selection = 0;
  function emit() {
    var id = apply(), previous = notifying;
    notifying = true;
    try {
      subs.slice().forEach(function (fn) { try { fn(id); } catch (e) { /* 略過 */ } });
      window.dispatchEvent(new CustomEvent('wcs:change', { detail: { id: id } }));
    } catch (e) { /* 略過 */ }
    finally { notifying = previous; }
  }
  function refresh() {   // 別的視窗換了排版或語言：一樣等樣式到了才換
    var id = get(), turn = ++selection;
    if (ready(id)) emit();
    else need(id).then(function () { if (turn === selection && get() === id) emit(); });
  }
  function retry() {
    var id = get();
    if (sheetsOf(id).every(function (f) { return sheets[f]; })) return;   // 都載好了，或還在載
    var turn = ++selection;
    need(id).then(function (ok) { if (ok && turn === selection && get() === id) emit(); });
  }
  function set(id) {
    if (!BY[id]) return false;
    if (id === get()) { retry(); return true; }
    if (!prefs.setLayout(id)) return false;
    var turn = ++selection;
    if (ready(id)) emit();
    else need(id).then(function () { if (turn === selection && get() === id) emit(); });
    return true;
  }
  (function () {
    var id = apply(); booting = false;
    if (ready(id)) return;
    if (document.readyState !== 'loading' || !document.currentScript) { need(id); return; }
    sheetsOf(id).forEach(function (f) { watch(f); document.write('<link rel="stylesheet" data-wcs="' + f + '" href="' + BASE + f + '.css">'); });
  })();
  window.addEventListener('storage', function (e) { if (e.key === KEY || e.key === 'warmth.lang' || e.key === null) refresh(); });
  document.addEventListener('warmth:lang', refresh);
  window.addEventListener('online', retry);

  // ---------- 圖示（餘溫自己的線條圖示，24 格、1.6 線寬） ----------
  var IC = {
    search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20', plus: 'M12 5v14M5 12h14',
    hub: 'M10 11a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2zM3.5 20c.7-3.5 3.3-5.6 6.5-5.6 1 0 2 .2 2.8.6M17.2 18.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2zM19.1 18.4l2 2',   // 角色（角色搜尋分頁）
    dots: 'M5.5 12h.01M12 12h.01M18.5 12h.01',
    bubble2: 'M3.5 10a6 5.2 0 1 1 2.7 4.3L3.6 15l.7-2.3A4.9 4.9 0 0 1 3.5 10zM12.2 17.4a5.6 4.8 0 0 0 5.6.3l2.6.7-.7-2.2a4.5 4.5 0 0 0-.6-5.7',
    pencil: 'M4 20l1-4L16.5 4.5l3 3L8 19l-4 1zM14 7l3 3',
    check2: 'M2.5 12.5l4 4 8-9M10.5 15l1.5 1.5 8-9'
  };

  // 時間：今天顯示時分，昨天、這週、更早各有寫法
  function when(ts) {
    if (!ts) return '';
    var d = new Date(ts), n = new Date(), day0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
    if (ts >= day0) return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    if (ts >= day0 - 86400000) return t('yday');
    if (ts >= day0 - 6 * 86400000) return t('wk').split(' ')[d.getDay()];
    return (d.getFullYear() !== n.getFullYear() ? d.getFullYear() + '/' : '') + (d.getMonth() + 1) + '/' + d.getDate();
  }

  // ---------- 接到 wx.js（消息、通訊錄、發現、我） ----------
  function attach(x) {
    var esc = x.esc, svg = x.svg, I = x.I, av = x.avatar;
    function st() { return BY[get()] || BY.warmth; }
    function icon(k) { return k === '@me' ? av(x.me.name, x.me.av, 'cs-navav') : svg(IC[k] || I[k] || I.dot); }
    function ib(act, ic, label, extra, cls) { return '<button type="button" class="cs-ib' + (cls ? ' ' + cls : '') + '" data-wx="' + act + '"' + (extra || '') + ' aria-label="' + esc(label) + '">' + svg(ic) + '</button>'; }
    function empty(title, sub) { return '<div class="cs-empty">' + (title ? '<b>' + esc(title) + '</b>' : '') + '<p>' + esc(sub) + '</p></div>'; }

    // 頂列：回主畫面、（頭像）、標題、右側動作
    function head(k) {
      var s = st(), right = '';
      if (k === 'inbox') right = ib('themes', I.brush, t('uiPick')) + ib('quick', IC.plus, t('quick'), '', 'cs-add');
      else if (k === 'contacts') right = ib('go', I.addc, t('newChar'), ' data-p="Create.html"');
      else if (k === 'discover') right = ib('quick', IC.plus, t('quick'), '', 'cs-add');
      else right = ib('themes', I.brush, t('uiPick')) + ib('go', I.gear, t('settings'), ' data-p="Settings"');
      var n = 0; if (k === 'inbox') x.convs().forEach(function (c) { n += c.unread; }); if (k === 'inbox') n += x.friends?.count() || 0;
      var title = k === 'inbox' && s.head === 'user' ? x.me.name : t(s.title[k]);
      return '<div class="cs-top" data-k="' + k + '" data-head="' + s.head + '"><button type="button" class="cs-ib cs-home" data-wx="home" aria-label="回主畫面">' + svg(I.back) + '</button>' +
        '<button type="button" class="cs-meb" data-wx="tab" data-t="me" aria-label="' + esc(t('me')) + '">' + av(x.me.name, x.me.av, 'cs-av-s') + '<span><b>' + esc(x.me.name) + '</b>' + (x.me.status ? '<small>' + esc(x.me.status) + '</small>' : '') + '</span></button>' +
        '<h1 class="cs-title"><span>' + esc(title) + '</span>' + (n ? '<small>' + esc(t('nUnread', n)) + '</small>' : '') + '</h1><span class="cs-acts">' + right + '</span></div>';
    }
    // 訊息狀態（只用在自己傳的最後一則）：沒送出／傳送中／已送達
    function lastSt(c) {
      var m = c.last; if (!m || m.from !== 'me') return '';
      if (m.failed) return 'fail';
      if (x.W.live && !(m.sid || m.srv)) return 'sending';
      return 'sent';
    }
    function row(c) {
      var p = x.preview(c), ls = p.ty ? '' : lastSt(c), tm = when(c.ts);
      return '<button type="button" class="cs-row' + (c.unread ? ' un' : '') + (p.ty ? ' ty' : '') + '" data-wx="open" data-k="' + esc(c.key) + '">' + av(c.name, c.avatar, 'cs-av') +
        '<span class="cs-tx"><span class="cs-l1"><b class="cs-name">' + esc(c.name) + '</b>' + (x.label?.(c) || '') + '<time class="cs-time">' + esc(tm) + '</time></span>' +
        '<span class="cs-l2"><span class="cs-prev">' + (ls ? '<i class="cs-tick" data-st="' + ls + '" aria-hidden="true"></i>' : '') + esc(p.t) + '</span><time class="cs-time2">' + esc(tm) + '</time>' +
        (c.unread ? '<i class="cs-badge">' + (c.unread > 99 ? '99+' : c.unread) + '</i>' : '') + '</span></span></button>';
    }
    function chip(f, label, on, n) { return '<button type="button" class="cs-chip" data-wx="filter" data-f="' + f + '" aria-pressed="' + on + '">' + esc(label) + (n ? '<em>' + n + '</em>' : '') + '</button>'; }
    function stories(list) {
      var h = '<div class="cs-stories ns"><button type="button" class="cs-story me" data-wx="tab" data-t="me">' + (x.me.status ? '<em>' + esc(x.me.status) + '</em>' : '<em class="add">' + esc(t('status')) + '</em>') + av(x.me.name, x.me.av, 'cs-av-l') + '<span>' + esc(t('yourNote')) + '</span></button>';
      list.slice(0, 12).forEach(function (c) {
        h += '<button type="button" class="cs-story' + (c.unread ? ' un' : '') + '" data-wx="open" data-k="' + esc(c.key) + '">' + (c.sig ? '<em>' + esc(c.sig) + '</em>' : '') + av(c.name, c.avatar, 'cs-av-l') + '<span>' + esc(c.name) + '</span></button>';
      });
      return h + '</div>';
    }
    function inbox() {
      var s = st(), list = x.inboxConvs?.() || x.convs(), unread = list.filter(function (c) { return c.unread; }), nU = unread.reduce(function (a, c) { return a + c.unread; }, 0);
      var f = x.getFilter(), h = '';
      if (s.stories && list.length) h += stories(list.filter(c=>!c.remote && !c.isGroup));
      if (x.friends) h += x.friends.controls(f);
      else if (s.chips && list.length) h += '<div class="cs-chips" data-wk-capsule="chatflt" data-wk-capsule-on="[aria-pressed=&quot;true&quot;]" role="group" aria-label="' + esc(t('all')) + ' / ' + esc(t('unread')) + '">' + chip('all', t('all'), f === 'all') + chip('unread', t('unread'), f === 'unread', nU) + '</div>';
      if (!list.length) return h + empty(t('noneT'), t('none')).replace(/<\/div>$/, '<button type="button" class="cs-empty-go" data-wx="lib">' + esc(t('noneGo')) + '</button></div>');
      var shown = x.friends ? x.friends.select(list,f) : f === 'unread' ? unread : list;
      h += '<div class="cs-list">' + (x.friends ? x.friends.rows(shown,row) : shown.length ? shown.map(row).join('') : empty('', t('allread'))) + '</div>';
      var m = x.musicState && x.musicState();
      if (m && m.st && m.st.song) h += '<div class="cs-music">' + x.musicHtml() + '</div>';
      return h;
    }
    function fn(act, p, ic, title, sub, right) {
      return '<button type="button" class="cs-row cs-fnrow" data-wx="' + act + '"' + (p ? ' data-p="' + p + '"' : '') + '><span class="cs-fi">' + svg(ic) + '</span><span class="cs-tx"><b class="cs-name">' + esc(title) + '</b>' + (sub ? '<span class="cs-prev">' + esc(sub) + '</span>' : '') + '</span>' + (right || '') + '<span class="cs-chev">' + svg(I.chev) + '</span></button>';
    }
    // 「聯機好友」的入口（os/Link.html，真人朋友）：數字是聯機那一頁上次存下來的沒讀＋新的好友申請（localStorage warmth.link.badge），這裡不另外連線
    function linkFn() {
      var n = 0;
      try { var lb = JSON.parse(localStorage.getItem('warmth.link.badge') || 'null'); if (lb && lb.u === x.me.id && Date.now() - lb.at < 6048e5) n = (Number(lb.unread) || 0) + (Number(lb.requests) || 0); } catch (e) { n = 0; }
      return fn('go', 'Link.html', I.people, t('link'), t('linkSub'), n ? '<i class="cs-badge">' + (n > 99 ? '99+' : n) + '</i>' : '');
    }
    function contacts() {
      var list = x.convs(true).filter(function (c) { return !c.room; }), groups = {};   // 一位一格，話題頻道不另外算
      list.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'zh-Hant'); }).forEach(function (c) { var L = x.initial(c.name); (groups[L] = groups[L] || []).push(c); });
      var h = '<div class="cs-group cs-fn">' + linkFn() + fn('go', 'Create.html', I.addc, t('newChar'), t('newCharSub')) + fn('groups', '', IC.bubble2, t('groups'), t('groupsSub')) +
        fn('go', 'Moments', I.moments, t('moments'), '') + fn('go', 'Letters', I.mail, t('letters'), '') + fn('go', 'Photos', I.photo, t('photos'), '') + '</div>';
      x.LETTERS.forEach(function (L) {
        if (!groups[L]) return;
        h += '<div class="cs-cgrp" data-letter="' + L + '"><h3 class="cs-sect">' + L + '</h3><div class="cs-group">' + groups[L].map(function (c) {
          return '<button type="button" class="cs-row cs-crow" data-wx="open" data-k="' + esc(c.key) + '">' + av(c.name, c.avatar, 'cs-av') + '<span class="cs-tx"><b class="cs-name">' + esc(c.name) + '</b>' + (c.sig ? '<span class="cs-prev" data-sig>' + esc(c.sig) + '</span>' : '') + '</span></button>';
        }).join('') + '</div></div>';
      });
      h += list.length ? '<p class="cs-count">' + esc(t('nChar', list.length)) + '</p>' : empty('', t('noChar'));
      return head('contacts') + h;
    }
    function discover() {
      var list = x.convs(), stack = list.slice(0, 3).map(function (c) { return av(c.name, c.avatar, 'cs-av-xs'); }).join('');
      var vap = false; try { vap = (JSON.parse(localStorage.getItem('abyss.settings') || '{}') || {}).theme === 'vapor'; } catch (e) { vap = false; }
      return head('discover') + '<div class="cs-group cs-fn cs-lead">' + fn('go', 'Moments', I.moments, t('moments'), t('momentsSub'), stack ? '<span class="cs-stack">' + stack + '</span>' : '') + '</div>' +
        '<div class="cs-group cs-fn">' + linkFn() + fn('go', 'Forum', I.star, 'ANGEL TALK', t('forumSub')) + fn('go', 'Mood', I.sun, t('mood'), t('moodSub')) + fn('m-open', '', I.music, t('listen'), t('listenSub')) + '</div>' +
        '<div class="cs-group cs-fn">' + fn('go', 'NeonCity', I.city, t('city'), t('citySub')) + fn('go', 'Anima.html', I.home, t('nest'), t('nestSub')) + fn('go', 'Abyss.html', I.moon, vap ? t('vapor') : t('dream'), vap ? t('vaporSub') : t('dreamSub')) + '</div>';
    }
    function mePane() {
      var me = x.me, sid = x.shortId();
      var stat = x.statusEdit()
        ? '<span class="cs-stin"><input id="wx-st" maxlength="24" value="' + esc(me.status) + '" placeholder="' + esc(t('statusPh')) + '" aria-label="' + esc(t('yourNote')) + '"><button type="button" data-wx="st-save">' + esc(me.status ? t('save') : t('done')) + '</button></span>'
        : '<button type="button" class="cs-stat" data-wx="st-edit">' + (me.status ? esc(me.status) : esc(t('status'))) + '</button>';
      return head('me') + '<div class="cs-prof">' + av(me.name, me.av, 'cs-av-xl') + '<div class="cs-pn"><b>' + esc(me.name) + '</b>' + (sid ? '<small>' + esc(sid) + '</small>' : '') + stat + '</div></div>' +
        '<div class="cs-group cs-fn cs-apps">' + fn('go', 'Pay', I.wallet, t('pay'), t('paySub')) + fn('go', 'Wallet', I.wallet, t('wallet'), '') + fn('go', 'Photos', I.photo, t('photos'), '') + fn('go', 'Moments', I.moments, t('moments'), '') + '</div>' +
        '<div class="cs-group cs-fn">' + fn('go', 'Create.html', I.addc, t('newChar'), '') + fn('stickers', '', I.smile, t('stickers'), '') + fn('look', '', I.brush, t('roomLook'), '') + fn('themes', '', I.all, t('uiPick'), '') + '</div>' +
        '<div class="cs-group cs-fn">' + fn('go', 'Me', I.me, t('profile'), '') + fn('go', 'Studio', I.studio, t('studio'), '') + fn('go', 'Frames.html', I.star, t('frames'), '') + fn('go', 'Settings', I.gear, t('settings'), '') + '</div>';
    }
    function pane(k) { return k === 'contacts' ? contacts() : k === 'discover' ? discover() : mePane(); }

    // 分頁列（自己的一條；側欄排版多了回主畫面、新增、換介面）
    var nav = document.createElement('nav');
    nav.className = 'cs-nav wx-nav';
    nav.setAttribute('aria-label', '聊天分頁');
    x.layer.appendChild(nav);
    var navKey = '';
    function navBuild(tab) {
      var s = st(), key = s.id + '|' + lang() + '|' + x.me.name + '|' + x.me.av;
      if (key !== navKey) {
        navKey = key;
        var tabs = s.nav.tabs.map(function (tb) { return '<button type="button" data-wx-tab="' + tb[0] + '" aria-label="' + esc(t(tb[1])) + '"><span class="ic">' + icon(tb[2]) + '</span><span class="lb">' + esc(t(tb[1])) + '</span></button>'; }).join('');
        nav.setAttribute('data-kind', s.nav.kind); nav.setAttribute('data-labels', s.nav.labels ? '1' : '0'); nav.style.setProperty('--n', s.nav.tabs.length);
        // 浮起的膠囊分頁列：選中的底是一顆會流動的膠囊（os/skin/motion.js）；其他排版的分頁列各有自己的樣子，不加
        if (s.nav.kind === 'float') { nav.setAttribute('data-wk-capsule', 'chatnav'); nav.classList.add('wk-cap-soft'); } else { nav.removeAttribute('data-wk-capsule'); nav.classList.remove('wk-cap-soft', 'wk-capbox'); }
        nav.innerHTML = s.nav.kind === 'rail'
          ? '<button type="button" class="cs-rb cs-home" data-wx="home" aria-label="回主畫面">' + svg(I.back) + '</button><i class="cs-rsep" aria-hidden="true"></i>' + tabs + '<span class="cs-rsp"></span>' +
            '<button type="button" class="cs-rb cs-radd" data-wx="go" data-p="Create.html" aria-label="' + esc(t('newChar')) + '">' + svg(IC.plus) + '</button><button type="button" class="cs-rb" data-wx="themes" aria-label="' + esc(t('uiPick')) + '">' + svg(I.brush) + '</button>'
          : tabs;
      }
      Array.prototype.forEach.call(nav.querySelectorAll('[data-wx-tab]'), function (b) { var on = b.getAttribute('data-wx-tab') === tab; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
      var n = x.friends?.count() || 0; x.convs().forEach(function (c) { n += c.unread; });
      var b = nav.querySelector('[data-wx-tab="inbox"]'), bd = b && b.querySelector('.bd');
      if (b && n && !bd) { bd = document.createElement('i'); bd.className = 'bd'; b.appendChild(bd); }
      if (bd) { if (n) bd.textContent = n > 99 ? '99+' : String(n); else bd.remove(); }
    }
    nav.addEventListener('click', function (e) { var b = e.target.closest('[data-wx-tab]'); if (b) x.setTab(b.getAttribute('data-wx-tab')); });

    // ---------- 選擇器：排版（每一張小預覽都是用那一種排版的 CSS 變數畫的）＋主題 ----------
    var seg = '';
    function pv(id) {
      var r = function (b) { return '<i class="r"><i class="a"></i><i class="l"><i></i><i></i></i>' + (b ? '<i class="b"></i>' : '') + '</i>'; };
      return '<span class="cs-pv" data-cs-pv="' + id + '"' + (sheetOf(id) ? ' data-cs-kit="' + sheetOf(id) + '"' : '') + ' aria-hidden="true"><span class="pl"><i class="t"></i>' + r(1) + r(0) + r(0) + '<i class="n"><i></i><i></i><i></i></i></span>' +
        '<span class="pr"><i class="t"></i><i class="bt"></i><i class="bm"></i><i class="bt s"></i><i class="in"></i></span></span>';
    }
    function gallery(themeInner, themeOn) {
      var cur = get();
      needAll();
      function group(k, list) {
        return '<h3 class="cs-gsect" id="cs-g-' + k + '">' + esc(t(k)) + '<small>' + list.length + '</small></h3><div class="cs-cards" role="group" aria-labelledby="cs-g-' + k + '">' + list.map(function (s) {
          var on = s.id === cur;
          return '<button type="button" class="cs-card' + (on ? ' on' : '') + '" data-wx="th-cs-style" data-p="' + s.id + '" aria-pressed="' + on + '">' + pv(s.id) + '<span class="cs-ct"><b>' + esc(nameOf(s)) + (s.fresh ? '<em class="cs-new">' + esc(t('newTag')) + '</em>' : '') + '</b><small>' + esc(subOf(s)) + '</small></span><i class="cs-radio" aria-hidden="true">' + svg(I.check) + '</i></button>';
        }).join('') + '</div>';
      }
      if (!seg) seg = cur === 'warmth' && themeOn ? 'theme' : 'layout';
      var h = '<div class="card cs-gal wxt-gal" role="dialog" aria-modal="true" aria-label="' + esc(t('pkTitle')) + '"><div class="hd"><span class="cs-gt"><b>' + esc(t('pkTitle')) + '</b><small>' + esc(t('pkSub')) + '</small></span><button type="button" class="x" data-wx="th-close" aria-label="' + esc(t('close')) + '">' + svg('M6 6l12 12M18 6L6 18') + '</button></div>' +
        '<div class="cs-seg" data-wk-capsule="chatseg" role="tablist"><button type="button" role="tab" data-wx="th-cs-seg" data-p="layout" aria-selected="' + (seg === 'layout') + '">' + esc(t('pkLayout')) + '</button><button type="button" role="tab" data-wx="th-cs-seg" data-p="theme" aria-selected="' + (seg === 'theme') + '">' + esc(t('pkTheme')) + '</button></div>';
      if (seg === 'layout') {
        h += '<div class="cs-gbody ns" data-seg="layout"><p class="cs-gnote">' + esc(t('pkLayoutNote')) + '</p>' + group('pkOwn', S.filter(function (s) { return s.id === 'warmth' || s.art; })) + group('pkFamiliar', S.filter(function (s) { return s.id !== 'warmth' && !s.art; })) + '<p class="cs-gnote cs-credit">' + esc(t('pkCredit')) + '</p></div>';
      } else {
        h += '<div class="cs-gbody ns" data-seg="theme">' + (cur !== 'warmth' ? '<p class="cs-gnote cs-warn">' + esc(t('pkThemeNote')) + '</p>' : '') + themeInner + '</div>';
      }
      return h + '</div>';
    }
    function act(a, b) {
      if (a === 'th-cs-seg') { seg = b.getAttribute('data-p') === 'theme' ? 'theme' : 'layout'; return 'seg'; }
      if (a === 'th-cs-style') {
        var id = b.getAttribute('data-p');
        if (!BY[id]) return 'none';
        if (id === get()) { retry(); return 'none'; }
        return set(id) ? 'style' : 'none';
      }
      return '';
    }
    return { id: get, style: st, head: head, inbox: inbox, pane: pane, nav: nav, navBuild: navBuild, gallery: gallery, act: act, resetSeg: function () { seg = ''; }, t: t };
  }

  window.WCS = {
    KEY: KEY, list: S, need: need, get: get, set: set, apply: apply, t: t, lang: lang, nameOf: nameOf, subOf: subOf, when: when, attach: attach, meName: '',
    on: function (fn) { subs.push(fn); return function () { subs = subs.filter(function (f) { return f !== fn; }); }; }
  };
})();
