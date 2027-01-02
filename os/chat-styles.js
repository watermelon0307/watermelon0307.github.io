/* 餘溫 · 聊天介面排版（os/chat-styles.js）
 * 「排版」是聊天 App 的第二個可切換維度：選一種，整個聊天一起換——
 * 消息列表、頂列、分頁列（或側欄）、聊天室氣泡、輸入列、＋面板、朋友圈的版式。
 * 「主題」（wx-themes.js 的插畫主題、Liquid、單色玻璃）只在「餘溫」排版下生效。
 *
 * 熟悉的通訊軟體（LINE、微信、QQ、Telegram、Instagram、WhatsApp、KakaoTalk、Discord、X）照各家 App 的版面重做：
 * 頂列放什麼、分頁順序、氣泡形狀、時間與已讀的位置、輸入列的順序都跟原本的一樣；共用 chat-styles/app.css，再各自一檔。
 * 不放品牌的標誌、字標、吉祥物、貼圖與字體；圖示全部自己畫。其他排版是餘溫自己的。筆記在 os/chat-styles.md。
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
    settings: ['我的', '我的', 'マイ', '나', 'Me'],
    you: ['你', '你', 'あなた', '나', 'You'],
    search: ['搜尋角色、聊天記錄', '搜索角色、聊天记录', 'キャラ・トークを検索', '캐릭터·대화 검색', 'Search people and messages'],
    all: ['全部', '全部', 'すべて', '전체', 'All'],
    unread: ['未讀', '未读', '未読', '안 읽음', 'Unread'],
    nUnread: ['{n} 則未讀', '{n} 条未读', '未読 {n} 件', '안 읽음 {n}개', '{n} unread'],
    link: ['聯機好友', '联机好友', 'オンラインの友だち', '온라인 친구', 'Online friends'],
    angelCompose: ['發動態', '发动态', '投稿する', '글쓰기', 'New post'],
    angelPosts: ['AI 角色動態與社團', 'AI 角色动态与社团', 'AI キャラクターの投稿とコミュニティ', 'AI 캐릭터 게시물 및 모임', 'AI character posts and clubs'],
    angelStars: ['興趣星球', '兴趣星球', '趣味の星', '취미 행성', 'Planets'],
    socialSub: ['好友中心、特別關注與分組', '好友中心、特别关注与分组', '友だち・お気に入り・グループ', '친구, 즐겨찾기 및 그룹', 'Friends, favorites and groups'],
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
    readall: ['將列表中的角色私聊標為已讀', '将列表中的角色私聊标为已读', '一覧のキャラクターとの個別チャットを既読にする', '목록의 캐릭터 개인 채팅을 읽음으로 표시', 'Mark listed character chats as read'],
    readDone: ['已標為已讀','已标为已读','既読にしました','읽음으로 표시했어요','Marked as read'],
    readChanged: ['部分對話有變動，已保留未讀標記','部分对话有变动，已保留未读标记','変更があったチャットは未読のままです','변경된 대화는 읽지 않은 상태로 유지했어요','Updated chats were left unread'],
    readLocal: ['無法儲存本機標記，請檢查可用空間','无法保存本机标记，请检查可用空间','端末に保存できません。空き容量を確認してください','기기에 저장할 수 없어요. 저장 공간을 확인하세요','Could not save local marks. Check available storage.'],
    readEmpty: ['沒有未讀的角色私聊','没有未读的角色私聊','未読の個別チャットはありません','읽지 않은 캐릭터 개인 채팅이 없어요','No unread character chats'],
    readRetry: ['有對話未能標為已讀，請稍後重試','有对话未能标为已读，请稍后重试','既読にできないチャットがあります。後でもう一度お試しください','읽음으로 표시하지 못한 대화가 있어요. 다시 시도하세요','Some chats could not be marked as read. Try again.'],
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
    igNote: ['你的便利貼', '你的便签', 'あなたのノート', '내 노트', 'Your note'],
    noti: ['通知', '通知', '通知', '알림', 'Notifications'], mainF: ['主要', '主要', 'メイン', '기본', 'Primary'], reqs: ['陌生訊息', '陌生消息', 'リクエスト', '요청', 'Requests'],
    tWeek: ['{n} 週', '{n} 周', '{n}週', '{n}주', '{n}w'],
    save: ['儲存', '保存', '保存', '저장', 'Save'],
    done: ['完成', '完成', '完了', '완료', 'Done'],
    recent: ['最近聊過', '最近聊过', '最近のトーク', '최근 대화', 'Recent'],
    yourNote: ['你的狀態', '你的状态', 'あなたのひとこと', '내 상태', 'Your note'],
    tNow: ['剛剛', '刚刚', 'たった今', '방금', 'now'], tMin: ['{n} 分鐘', '{n} 分钟', '{n}分', '{n}분', '{n}m'], tHour: ['{n} 小時', '{n} 小时', '{n}時間', '{n}시간', '{n}h'], tDay: ['{n} 天', '{n} 天', '{n}日', '{n}일', '{n}d'],
    tAm: ['上午', '上午', '午前', '오전 ', 'AM'], tPm: ['下午', '下午', '午後', '오후 ', 'PM'], edit: ['編輯', '编辑', '編集', '편집', 'Edit'], find: ['搜尋', '搜索', '検索', '검색', 'Search'], phAa: ['Aa', 'Aa', 'Aa', 'Aa', 'Aa'], phMsg: ['訊息', '消息', 'メッセージ', '메시지', 'Message'], phMsgE: ['訊息…', '发消息…', 'メッセージ…', '메시지 보내기…', 'Message…'], phEnter: ['輸入訊息', '输入消息', 'メッセージを入力', '메시지 입력', 'Enter message'],
    timeline: ['貼文串', '贴文串', 'タイムライン', '타임라인', 'Timeline'], today: ['TODAY', 'TODAY', 'TODAY', 'TODAY', 'TODAY'], purse: ['錢包', '钱包', 'ウォレット', '지갑', 'Wallet'],
    bday: ['今日壽星', '今日寿星', '今日が誕生日', '오늘 생일', 'Birthdays today'], fav: ['我的最愛', '我的最爱', 'お気に入り', '즐겨찾기', 'Favorites'], grp: ['群組', '群组', 'グループ', '그룹', 'Groups'], pals: ['好友', '好友', '友だち', '친구', 'Friends'],
    favNone: ['把聊天置頂，就會收在這裡。', '把聊天置顶，就会收在这里。', 'ピン留めしたトークがここに入ります。', '고정한 대화가 여기에 모여요.', 'Pinned chats show up here.'],
    serve: ['服務', '服务', 'サービス', '서비스', 'Services'], showMore: ['顯示更多', '显示更多', 'もっと見る', '더보기', 'See more'], picks: ['推薦內容', '推荐内容', 'おすすめ', '추천', 'For you'],
    picksNote: ['照上次聊天的時間，挑出好久沒聊的角色。', '照上次聊天的时间，挑出好久没聊的角色。', 'しばらく話していないキャラを選んでいます。', '오래 대화하지 않은 캐릭터를 골랐어요.', 'Characters you have not talked to in a while.'],
    stkShop: ['貼圖小舖', '贴图小铺', 'スタンプ', '스티커샵', 'Stickers'], thShop: ['主題小舖', '主题小铺', '着せかえ', '테마샵', 'Themes'], music: ['音樂', '音乐', 'ミュージック', '뮤직', 'Music'], watch: ['看片', '看片', '動画', '영상', 'Watch'], addNew: ['新增', '新增', '追加', '추가', 'Add'],
    dToday: ['今天', '今天', '今日', '오늘', 'Today'], keep: ['Keep', 'Keep', 'Keep', 'Keep', 'Keep'], filt: ['選擇要看的聊天', '选择要看的聊天', '表示するトークを選ぶ', '표시할 대화 선택', 'Choose which chats to show'], wxT: ['天氣', '天气', '天気', '날씨', 'Weather'], tmr: ['明日天氣', '明日天气', '明日の天気', '내일 날씨', 'Tomorrow'], hideT: ['今天先不顯示', '今天先不显示', '今日は表示しない', '오늘은 숨기기', 'Hide for today'],
    wechat: ['微信', '微信', 'WeChat', '위챗', 'WeChat'], addF: ['新增好友', '添加好友', 'フレンドを追加', '친구 추가하기', 'Add Friends'], bell: ['只看未讀', '只看未读', '未読だけ表示', '안 읽은 것만 보기', 'Unread only'], youSaid: ['您', '您', '自分', '나', 'You'], backTo: ['回訊息', '回私信', 'メッセージに戻る', '메시지로 돌아가기', 'Back to messages'], tMon: ['{n} 個月前', '{n} 个月前', '{n}か月前', '{n}개월 전', '{n}mo'], tYear: ['{n} 年前', '{n} 年前', '{n}年前', '{n}년 전', '{n}y'],
    phSend: ['傳送訊息給 @{n}', '发送消息给 @{n}', '@{n}へメッセージを送信', '@{n}에게 메시지 보내기', 'Message @{n}'],
    phAt: ['傳訊息給 @{n}', '发消息给 @{n}', '@{n}へメッセージを送信', '@{n}에게 메시지 보내기', 'Message @{n}'], phStart: ['開始寫訊息', '开始写私信', 'メッセージを作成', '메시지 작성', 'Start a message'], addFriend: ['加好友', '加好友', '友だち追加', '친구 추가', 'Add friends'], online: ['在線', '在线', 'オンライン', '온라인', 'Online'],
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
    pkCredit: ['「熟悉的通訊軟體」照各家 App 的版面重做，圖示由餘溫自行繪製；名稱屬於各公司，餘溫與它們沒有合作關係。', '「熟悉的通讯软件」照各家 App 的版面重做，图标由余温自行绘制；名称属于各公司，余温与它们没有合作关系。', '「おなじみのアプリ」は各アプリの画面にならって作り直したもので、アイコンは余温の自作です。名称は各社のもので、提携関係はありません。', '「익숙한 메신저」는 각 앱의 화면을 따라 다시 만든 것으로, 아이콘은 여온이 직접 그렸어요. 이름은 각 회사의 것이며 제휴 관계는 없어요.', 'Familiar app layouts are rebuilt after each app, with icons drawn by us. Names belong to their owners; we are not affiliated with them.'],
    pkOwn: ['餘溫原創', '余温原创', '余温オリジナル', '여온 오리지널', 'Warmth originals'],
    pkFamiliar: ['熟悉的通訊軟體', '熟悉的通讯软件', 'おなじみのアプリ', '익숙한 메신저', 'Familiar app layouts'],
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
    // 九款常用通訊軟體的樣子（2026-12-24 她要的「完全還原」）：配色、尺寸、氣泡、版面、圖示的形狀都照各家手機版；圖示自己畫，不放任何標誌、吉祥物、貼圖、字標。
    // 共用的骨架在 os/chat-styles/app.css，各自的樣子在 os/chat-styles/<id>.css。
    // top：消息頁頂列的按鈕 [左, 右]，寫成「動作:圖示」；nofilter：沒有篩選列；time：列表時間的寫法；avme：左上角的頭像就是「我」；hubRow：角色收在通訊錄裡；merge：發現併進「我」
    { id: 'lime', n: ['LINE', 'LINE', 'LINE', '라인', 'LINE'], s: ['藍灰底、綠色氣泡，已讀寫在旁邊', '蓝灰底、绿色气泡，已读写在旁边', '青い背景と緑の吹き出し', '푸른 배경과 초록 말풍선', 'Blue-grey room, green bubbles'], css: 'app', own: true, ph: 'phAa',
      // 照她給的截圖（2026-12-24）：主頁、聊天、貼文串、TODAY、錢包；角色放主頁「服務」的第一格。「@頁名」是直接打開那一頁
      nav: { kind: 'bar', labels: true, tabs: [['contacts', 'home', 'lhome'], ['inbox', 'chats', 'lchat'], ['@Moments', 'timeline', 'lclock'], ['discover', 'today', 'ltoday'], ['me', 'purse', 'lpurse']], alias: { hub: 'contacts' } },
      title: { inbox: 'chats', contacts: 'home', discover: 'today', me: 'purse' }, head: 'title', hubRow: true, line: true, menu: true, time: 'hm', top: [[], ['readall:lcheck', 'quick:lchatadd']] },
    { id: 'green', n: ['微信', '微信', 'WeChat', '위챗', 'WeChat'], s: ['灰底、綠氣泡、方頭像', '灰底、绿气泡、方头像', 'グレーの背景と緑の吹き出し', '회색 배경과 초록 말풍선', 'Grey room, green bubbles, square avatars'], css: 'app', own: true, ph: '-',
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'chats', 'nwechat'], ['contacts', 'contacts', 'wxbook'], ['discover', 'discover', 'wxfind'], ['me', 'me', 'wxme']], alias: { hub: 'contacts' } },
      title: { inbox: 'wechat', contacts: 'contacts', discover: 'discover', me: 'me' }, head: 'title', count: true, wxi: true, nofilter: true, hubRow: true, find: true, top: [[], ['find:search', 'quick:addc']] },
    { id: 'sky', n: ['QQ', 'QQ', 'QQ', 'QQ', 'QQ'], s: ['藍色氣泡，輸入框下一排工具', '蓝色气泡，输入框下一排工具', '青い吹き出しと一列のツール', '파란 말풍선과 도구 줄', 'Blue bubbles, tool row under the input'], css: 'app', own: true, ph: '-',
      nav: { kind: 'bar', labels: true, tabs: [['inbox', 'msgs', 'nchat2'], ['hub', 'hub', 'nrole'], ['contacts', 'people', 'nme'], ['discover', 'feed', 'nstar']], alias: { me: 'inbox' } },
      title: { inbox: 'msgs', contacts: 'people', discover: 'feed', me: 'me' }, head: 'me', nofilter: true, avme: true, online: true, top: [[], ['quick:plus']] },
    { id: 'plane', n: ['Telegram', 'Telegram', 'Telegram', '텔레그램', 'Telegram'], s: ['綠色塗鴉底、雙勾、時間在氣泡裡', '绿色涂鸦底、双勾、时间在气泡里', '緑の背景、時刻は吹き出しの中', '초록 배경, 말풍선 속 시간', 'Green doodle wallpaper, time inside the bubble'], css: 'app', own: true, ph: 'phMsg',
      nav: { kind: 'bar', labels: true, tabs: [['contacts', 'people', 'ncircleme'], ['hub', 'hub', 'nrole'], ['inbox', 'chats', 'nchat2'], ['me', 'settings', 'ngear']], alias: { discover: 'me' } },
      title: { inbox: 'chats', contacts: 'people', discover: 'discover', me: 'settings' }, head: 'title', chips: true, merge: true, top: [['quick:@edit'], ['tab-contacts:compose']] },
    { id: 'dusk', n: ['Instagram', 'Instagram', 'Instagram', '인스타그램', 'Instagram'], s: ['紫藍漸層氣泡、便利貼一排', '紫蓝渐变气泡、便签一排', '紫から青のグラデーション', '보라에서 파랑 그라데이션', 'Purple-to-blue bubbles, notes on top'], css: 'app', own: true, ph: 'phMsgE',
      // 照她給的截圖（2026-12-24）：下面是浮起的玻璃膠囊——首頁（朋友圈）、探索、訊息、搜尋（角色）、自己；標題是名字和小箭頭
      nav: { kind: 'bar', labels: false, tabs: [['@Moments', 'moments', 'ighome'], ['discover', 'explore', 'igreel'], ['inbox', 'dms', 'igsend'], ['hub', 'hub', 'igsearch'], ['me', 'me', '@me']], alias: { contacts: 'inbox' } },
      title: { inbox: 'dms', contacts: 'people', discover: 'explore', me: 'me' }, head: 'user', stories: true, chips: true, menu: 'pill', pin: true, time: 'rel', top: [[], ['quick:dots', 'tab-contacts:igedit']] },
    { id: 'mint', n: ['WhatsApp', 'WhatsApp', 'WhatsApp', '왓츠앱', 'WhatsApp'], s: ['米色塗鴉底、淡綠氣泡、藍勾', '米色涂鸦底、淡绿气泡、蓝勾', 'ベージュの背景と薄緑の吹き出し', '베이지 배경과 연두 말풍선', 'Beige doodles, pale green, blue ticks'], css: 'app', own: true, ph: '-',
      nav: { kind: 'bar', labels: true, tabs: [['discover', 'feed', 'nstatus'], ['contacts', 'people', 'nbook'], ['hub', 'hub', 'npeople'], ['inbox', 'chats', 'nchats'], ['me', 'you', 'ncircleme']] },
      title: { inbox: 'chats', contacts: 'people', discover: 'feed', me: 'you' }, head: 'title', chips: true, time: 'ampm', top: [['themes:dots'], ['quick:plus']] },
    { id: 'butter', n: ['KakaoTalk', 'KakaoTalk', 'KakaoTalk', '카카오톡', 'KakaoTalk'], s: ['天藍底、黃色氣泡，未讀數在旁邊', '天蓝底、黄色气泡，未读数在旁边', '水色の背景と黄色い吹き出し', '하늘색 배경과 노란 말풍선', 'Sky blue room, yellow bubbles'], css: 'app', own: true, ph: 'phEnter',
      nav: { kind: 'bar', labels: false, tabs: [['contacts', 'friends', 'nme'], ['inbox', 'chats', 'nchat0'], ['hub', 'hub', 'nrole'], ['discover', 'discover', 'ncompass'], ['me', 'more', 'ndots']] },
      title: { inbox: 'chats', contacts: 'friends', discover: 'discover', me: 'more' }, head: 'title', chips: true, time: 'ampm', find: true, top: [[], ['find:search', 'quick:chatadd', 'themes:gear']] },
    { id: 'night', n: ['Discord', 'Discord', 'Discord', '디스코드', 'Discord'], s: ['左邊一排圖示、不用氣泡，下面是個人膠囊', '左边一排图标、不用气泡，下面是个人胶囊', '左にアイコン列、吹き出しなし', '왼쪽 아이콘 줄, 말풍선 없는 메시지', 'Icon rail, no bubbles, profile bar below'], css: 'app', own: true, ph: 'phSend', dc: true,
      nav: { kind: 'rail', labels: false, tabs: [] },
      title: { inbox: 'dms', contacts: 'friends', discover: 'discover', me: 'you' }, head: 'title', nofilter: true, time: 'mon', top: [[], []] },
    { id: 'ink', n: ['X（推特）', 'X（推特）', 'X（Twitter）', 'X(트위터)', 'X (Twitter)'], s: ['黑白、藍色氣泡、右下角藍色按鈕', '黑白、蓝色气泡、右下角蓝色按钮', '白と黒、青い吹き出し', '흑백, 파란 말풍선', 'Black and white, blue bubbles'], css: 'app', own: true, ph: 'phMsg',
      // 照她給的截圖（2026-12-24）：首頁（朋友圈）、搜尋（角色）、探索、通知、聊天；篩選在右上角「全部」；聊天室下面分頁列還在，時間寫在一組訊息上面
      nav: { kind: 'bar', labels: false, tabs: [['@Moments', 'moments', 'xhome'], ['hub', 'hub', 'xsearch'], ['discover', 'explore', 'xorbit'], ['@Moments#notes', 'noti', 'xbell'], ['inbox', 'chats', 'xchat']], alias: { me: 'inbox', contacts: 'inbox' } },
      title: { inbox: 'chats', contacts: 'people', discover: 'explore', me: 'me' }, head: 'avatar', chips: true, menu: 'right', avme: true, time: 'rel', fab: 'xadd', roomnav: true, sep: true, fs: 17, stkPlus: true, pin: true, top: [[], []] }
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
    dots: 'M5.5 12h.01M12 12h.01M18.5 12h.01', down: 'M6 9.5l6 6 6-6', bell: 'M12 3a5.6 5.6 0 0 0-5.6 5.6c0 4.4-1.5 6-2.3 6.9-.6.7-.2 1.8.8 1.8h14.2c1 0 1.4-1.1.8-1.8-.8-.9-2.3-2.5-2.3-6.9A5.6 5.6 0 0 0 12 3zM9.6 18.8a2.5 2.5 0 0 0 4.8 0z', userplus: 'M9.5 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 20.5c0-4.3 3.2-7 7.5-7 1.5 0 2.8.3 3.9.9a5.5 5.5 0 0 0-.4 6.1zM17.2 13.2h2v3h3v2h-3v3h-2v-3h-3v-2h3z',
    bubble2: 'M3.5 10a6 5.2 0 1 1 2.7 4.3L3.6 15l.7-2.3A4.9 4.9 0 0 1 3.5 10zM12.2 17.4a5.6 4.8 0 0 0 5.6.3l2.6.7-.7-2.2a4.5 4.5 0 0 0-.6-5.7',
    pencil: 'M4 20l1-4L16.5 4.5l3 3L8 19l-4 1zM14 7l3 3',
    check2: 'M2.5 12.5l4 4 8-9M10.5 15l1.5 1.5 8-9',
    // 通訊軟體那九款的頂列
    addc: 'M12 3.2a8.8 8.8 0 1 0 0 17.6 8.8 8.8 0 0 0 0-17.6zM12 8v8M8 12h8', dotsv: 'M12 5h.01M12 12h.01M12 19h.01', gear: 'M10.1 3.5h3.8l.5 2.5 1.6.95 2.4-.85 1.9 3.3-1.9 1.65v1.9l1.9 1.65-1.9 3.3-2.4-.85-1.6.95-.5 2.5h-3.8l-.5-2.5-1.6-.95-2.4.85-1.9-3.3 1.9-1.65v-1.9L3.7 9.4l1.9-3.3 2.4.85 1.6-.95zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    listok: 'M3 6.5l1.6 1.6L7.4 5M3 13l1.6 1.6 2.8-3.1M11 6.8h10M11 13.3h10M4.5 19.5h.01M11 19.5h10', chatadd: 'M20.6 11.4c0 4.2-3.9 7.6-8.6 7.6-1 0-2-.2-2.9-.4L5 20.4l.8-3.6a7.1 7.1 0 0 1-2.4-5.4c0-4.2 3.9-7.6 8.6-7.6s8.6 3.4 8.6 7.6zM12 8.2v6.4M8.8 11.4h6.4',
    // LINE
    lcheck: 'M3 6h15.5M3 12h15.5M3 18h8.5M14.3 17.2l3 3 5.2-5.6', lchatadd: 'M19.7 12.6a8.3 8.3 0 1 0-15 3.3L3.9 20l4.2-.8a8.3 8.3 0 0 0 5.4.9M8.2 11.7h.01M11.8 11.7h.01M15.4 11.7h.01M18.7 15v6.4M15.5 18.2h6.4',
    lbell: 'M12 3.2a6.2 6.2 0 0 0-6.2 6.2v7.9h12.4V9.4A6.2 6.2 0 0 0 12 3.2zM3.8 17.3h16.4M10 20.5h4', ladd: 'M9.7 3.5a4 4 0 0 0-4 4.2c0 2 .8 3.7 2 4.7v1.3l-4.6 2.5a2 2 0 0 0-1 1.7v1.8H13M9.7 3.5a4 4 0 0 1 4 4.2c0 2-.8 3.7-2 4.7v1.3l1.8 1M18.3 13.8v7M14.8 17.3h7',
    lgear: 'M10.2 2.8h3.6l.5 2.5 1.7 1 2.4-.9 1.8 3.1-1.9 1.7v2l1.9 1.7-1.8 3.1-2.4-.9-1.7 1-.5 2.5h-3.6l-.5-2.5-1.7-1-2.4.9-1.8-3.1 1.9-1.7v-2L3.8 8.5l1.8-3.1 2.4.9 1.7-1zM12 14.9a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z',
    lcake: 'M12 2.3c1.2 1.3 1.7 2.1 1.7 3a1.7 1.7 0 0 1-3.4 0c0-.9.5-1.7 1.7-3zM12 7v3.5M4 20.5h16v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2zM4 15.8h16', lstar: 'M12 3.2l2.7 5.7 6.2.8-4.5 4.3 1.1 6.2L12 17.2l-5.5 3 1.1-6.2-4.5-4.3 6.2-.8z',
    lgroup: 'M9 4a3.7 3.7 0 0 0-3.7 3.9c0 1.8.8 3.3 1.8 4.2v1.3l-4.2 2.2c-.7.4-1.1 1-1.1 1.8v2.1h14.4v-2.1c0-.8-.4-1.4-1.1-1.8l-4.2-2.2v-1.3c1-.9 1.8-2.4 1.8-4.2A3.7 3.7 0 0 0 9 4zM15 4.2a3.6 3.6 0 0 1 3.5 3.7c0 1.7-.7 3.1-1.7 4v1.2l4.1 2.2c.7.4 1.1 1 1.1 1.7v2.5h-2.7',
    lfriend: 'M12 3.5a4 4 0 0 0-4 4.2c0 2 .8 3.6 2 4.6v1.3l-4.7 2.5c-.7.4-1.2 1.1-1.2 1.9v2h15.8v-2c0-.8-.5-1.5-1.2-1.9L14 13.6v-1.3c1.2-1 2-2.6 2-4.6a4 4 0 0 0-4-4.2z',
    lsmile: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 13.8a4.7 4.7 0 0 0 8 0M9 9.3v.5M15 9.3v.5', lbrush: 'M10.3 11.3V4.7a1.7 1.7 0 0 1 3.4 0v6.6l4.3 2.9c.8.5 1.3 1.5 1.3 2.5v4H4.7v-4c0-1 .5-2 1.3-2.5zM4.7 17h14.6',
    lrole: 'M12 2.8l8 2v7.4c0 4.3-3.2 7.3-8 9.2-4.8-1.9-8-4.9-8-9.2V4.8zM12 8l1.2 2.5 2.8.4-2 1.9.5 2.7-2.5-1.3L9.5 15.5l.5-2.7-2-1.9 2.8-.4z', ltaxi: 'M5.5 10.5l1.6-4.2c.3-.7.9-1.1 1.6-1.1h6.6c.7 0 1.3.4 1.6 1.1l1.6 4.2M9.5 5V2.8h5V5M3.5 12.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v5.3h-17zM5.8 17.8V20M18.2 17.8V20M7.3 14h.01M16.7 14h.01M10.5 14h3',
    lnote: 'M8.8 17.8V6.2l10-2v11.6M8.8 9.5l10-2M8.8 17.8a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0zM18.8 15.8a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0z', lplay: 'M6.5 4.8v14.4L19 12z', lplus: 'M12 5.5v13M5.5 12h13', lpin: 'M14.2 3.5l6.3 6.3-1.6.8-1.2-.2-3.3 3.3.1 2.7-1.5 1.5-3.2-3.2-4.7 4.7-.9.2.2-.9 4.7-4.7L5.9 10.8l1.5-1.5 2.7.1 3.3-3.3-.2-1.2z', lcaret: 'M6 9l6 7 6-7z', lx: 'M5 5l14 14M19 5L5 19',
    igedit: 'M13 3.300H7.300a4 4 0 0 0-4 4v9.400a4 4 0 0 0 4 4h9.400a4 4 0 0 0 4-4V11M9 15l.6-3.300 8.500-8.500a1.700 1.700 0 0 1 2.400 0l.300.300a1.700 1.700 0 0 1 0 2.400l-8.500 8.500z', sliders: 'M3 8h4.500M12.500 8H21M10 10.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM3 16h8.500M16.500 16H21M14 18.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
    chatplus: 'M20.500 11.500A8 8 0 0 0 12.200 4C7.700 4 4 7.300 4 11.500c0 1.400.4 2.800 1.100 3.900.400 1.300 0 2.600-.9 3.500 1.700.6 3.500.3 5-.6.700.2 1.300.3 2 .4M17.700 14v6.500M14.500 17.200H21', pin: 'M9 3.500h6l-.7 6.200 3.700 3.200v2H6v-2l3.700-3.200zM12 15v6',
    compose: 'M20 12v6a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18V6.5A2.5 2.5 0 0 1 6 4h6M9 15l.8-3.4 8.5-8.4a1.6 1.6 0 0 1 2.3 0l.2.2a1.6 1.6 0 0 1 0 2.3l-8.5 8.5z', useradd: 'M10 11.4a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4zM3 20c0-3.4 3-5.6 7-5.6 1.4 0 2.7.3 3.8.8M18 13.5v6.5M14.7 16.8h6.6',
    palette: 'M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.3-.9-1.6-.9-2.7 0-.9.7-1.5 1.7-1.5h2a3.9 3.9 0 0 0 3.9-3.9c0-4-3.8-7.2-8.5-7.2zM7.7 12.3h.01M9.5 8.3h.01M14 7.8h.01'
  };
  // 分頁圖示：[會填滿的外形, 填滿後留白的細節]；選中時填不填由各款的樣式決定
  var NI = {
    ighome: ['M4 10.300L10.600 4a2 2 0 0 1 2.800 0L20 10.300v8.300a2 2 0 0 1-2 2h-2.700v-4.300a3.300 3.300 0 0 0-6.600 0v4.300H6a2 2 0 0 1-2-2z', ''],
    igreel: ['M8.200 2.800h7.600a4.200 4.200 0 0 1 4.200 4.200v10a4.200 4.200 0 0 1-4.200 4.200H8.200A4.200 4.200 0 0 1 4 17V7a4.200 4.200 0 0 1 4.200-4.200z', 'M9.700 8.500v7l5.600-3.500z'],
    igsend: ['M4.500 4h15a1.600 1.600 0 0 1 1.400 2.400l-7.300 13.100a1.700 1.700 0 0 1-3.100-.5L9.300 12 3.500 7a1.700 1.700 0 0 1 1-3z', 'M9.500 11.900l5.800-3.200'],
    igsearch: ['', '', 'M10.900 18.400a7.500 7.500 0 1 0 0-15 7.500 7.500 0 0 0 0 15zM16.300 16.300l4.900 4.900'],
    xhome: ['M3.600 10.400a2 2 0 0 1 .9-1.700l6.400-4.300a2 2 0 0 1 2.200 0l6.400 4.300a2 2 0 0 1 .9 1.700v8.300a1.900 1.900 0 0 1-1.900 1.900h-3.900v-4.200a2.600 2.600 0 0 0-5.200 0v4.200H5.500a1.900 1.900 0 0 1-1.900-1.900z', ''],
    xsearch: ['', '', 'M11 18.600a7.800 7.800 0 1 0 0-15.600 7.800 7.800 0 0 0 0 15.600zM16.800 16.800l4 4'],
    xorbit: ['', '', 'M16.900 8.300a6.700 6.700 0 0 1-8.600 9.700M7.100 15.700a6.700 6.700 0 0 1 8.600-9.700M3.500 20.500l17-17'],
    xbell: ['M12 3a7 7 0 0 0-7 6.300l-.9 8.300h15.800L19 9.300A7 7 0 0 0 12 3zM8.900 17.800a3.200 3.200 0 0 0 6.200 0', ''],
    xchat: ['M12.300 3.400c4.900 0 8.800 3.700 8.800 8.300s-3.900 8.500-8.800 8.500c-1.200 0-2.300-.2-3.300-.6-1.600 1.100-3.700 1.300-5.500.6.9-1 1.300-2.300 1-3.700a8 8 0 0 1-1-4.800c0-4.600 3.900-8.300 8.800-8.300z', ''],
    nrole: ['M10 11.2a3.8 3.8 0 1 0 0-7.6 3.8 3.8 0 0 0 0 7.6zM2.8 20c0-3.6 3-5.8 7.2-5.8 1 0 1.9.1 2.8.400A4 4 0 0 0 14 20z', '', 'M17.3 19.3a2.7 2.7 0 1 0 0-5.4 2.7 2.7 0 0 0 0 5.4zM19.3 18.6l2.2 2.2'],
    nhome: ['M4 10.6L11 4.4a1.5 1.5 0 0 1 2 0l7 6.2V18.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'M9.3 15.2a4.2 4.2 0 0 0 5.4 0'],
    nhome2: ['M3.5 11.2L12 3.5l8.5 7.7V20.5h-6v-5.7h-5v5.7h-6z', ''],
    nchat: ['M6 4h12a3 3 0 0 1 3 3v7.5a3 3 0 0 1-3 3h-6.8L7 21v-3.5H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z', 'M8 10.8h.01M12 10.8h.01M16 10.8h.01'],
    nchat0: ['M12 4c-5.2 0-9.3 3.2-9.3 7.2 0 2.6 1.7 4.9 4.3 6.1L6.2 21l4.2-2.7c.5.1 1.1.1 1.6.1 5.2 0 9.3-3.2 9.3-7.2S17.2 4 12 4z', ''],
    nwechat: ['M12 4.2c-5 0-9 3.2-9 7.2 0 2.2 1.2 4.2 3.1 5.5l-.5 2.7 3-1.5c1 .3 2.2.5 3.4.5 5 0 9-3.2 9-7.2s-4-7.2-9-7.2z', ''],
    nchat2: ['M12 3.6c-5 0-9 3.6-9 8 0 2 .8 3.8 2.2 5.2-.1 1.3-.6 2.4-1.5 3.4 1.9 0 3.6-.6 5-1.5 1 .3 2.1.5 3.3.5 5 0 9-3.4 9-7.6s-4-8-9-8z', 'M8.2 11.8h.01M12 11.8h.01M15.8 11.8h.01'],
    nchats: ['M9.5 3.5c-3.9 0-7 2.7-7 6 0 1.8.9 3.4 2.4 4.5L4.3 17l3.3-1.7c.6.1 1.2.2 1.9.2 3.9 0 7-2.7 7-6s-3.1-6-7-6z', '', 'M18.6 9.7c1.8 1 2.9 2.6 2.9 4.5 0 1.7-.9 3.1-2.2 4.1l.6 2.7-3.1-1.5c-.6.1-1.1.2-1.7.2-2.1 0-4-.9-5.1-2.2'],
    nbook: ['M9.5 11.3a3.8 3.8 0 1 0 0-7.6 3.8 3.8 0 0 0 0 7.6zM2.5 20c0-3.5 3-5.7 7-5.7s7 2.2 7 5.7z', '', 'M17 7h4.5M17 11h4.5M18.7 15h2.8'],
    npeople: ['M9 11.2a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4zM2.3 19.8c0-3.4 2.9-5.5 6.7-5.5s6.7 2.1 6.7 5.5z', '', 'M15.7 4.3a3.5 3.5 0 0 1 0 6.6M18 14.7c2.2.7 3.7 2.5 3.7 5.1'],
    nme: ['M12 11.7a4.2 4.2 0 1 0 0-8.4 4.2 4.2 0 0 0 0 8.4zM3.8 20.5c0-3.8 3.6-6.2 8.2-6.2s8.2 2.4 8.2 6.2z', ''],
    ncircleme: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 12.4a2.9 2.9 0 1 0 0-5.8 2.9 2.9 0 0 0 0 5.8zM6.5 18.6c.8-2 2.9-3.2 5.5-3.2s4.7 1.2 5.5 3.2'],
    ncompass: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M16 8l-2.4 5.6L8 16l2.4-5.6z'],
    wxme: ['M12 3.2c2.5 0 4.2 1.9 4.2 4.5 0 1.9-.8 3.7-1.8 4.8-.6.7-.4 1.5.4 1.9l4.7 2.2c1 .5 1.5 1.2 1.5 2.1v.6c0 .5-.4.9-.9.9H3.9c-.5 0-.9-.4-.9-.9v-.6c0-.9.5-1.6 1.5-2.1l4.7-2.2c.8-.4 1-1.2.4-1.9-1-1.1-1.8-2.9-1.8-4.8 0-2.6 1.7-4.5 4.2-4.5z', ''],
    wxbook: ['M9.7 3.2c2.3 0 3.9 1.9 3.9 4.5 0 1.9-.7 3.7-1.7 4.8-.5.7-.3 1.5.4 1.9l4.2 2.2c.9.5 1.4 1.2 1.4 2.1v.6c0 .5-.4.9-.9.9H2.3c-.5 0-.9-.4-.9-.9v-.6c0-.9.5-1.6 1.4-2.1L7 14.4c.8-.4.9-1.2.4-1.9-.9-1.1-1.6-2.9-1.6-4.8 0-2.6 1.6-4.5 3.9-4.5z', '', 'M16 8.2h6M17 12h5M18.6 15.8h3.400'],
    wxfind: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M16.400 7.600l-3 5.800-5.800 3 3-5.800z'],
    lhome: ['M12 3.2L3.6 10.2v8.6a1.7 1.7 0 0 0 1.7 1.7h4.2v-6h5v6h4.2a1.7 1.7 0 0 0 1.7-1.7v-8.6z', ''],
    lchat: ['M12 3.5c-5.1 0-9 3.5-9 8 0 2.2 1 4.2 2.6 5.7L5 20.6l4-1.5c.9.3 1.9.4 3 .4 5.1 0 9-3.5 9-8s-3.9-8-9-8z', 'M8.2 11.6h.01M12 11.6h.01M15.8 11.6h.01'],
    lclock: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 7.2v5.3l3.3 1.9'],
    ltoday: ['M4.7 3.7h14.6a1 1 0 0 1 1 1v14.6a1 1 0 0 1-1 1H4.7a1 1 0 0 1-1-1V4.7a1 1 0 0 1 1-1z', 'M8 8.5h8M8 12h8M8 15.5h8'],
    lpurse: ['M4.2 5h15.6a1.2 1.2 0 0 1 1.2 1.2v12.6a1.2 1.2 0 0 1-1.2 1.2H4.2A1.2 1.2 0 0 1 3 18.8V6.2A1.2 1.2 0 0 1 4.2 5z', 'M3 8.7h18M16.7 13.2h.01'],
    nstar: ['M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9-5.3-2.9-5.3 2.9 1.1-5.9L3.5 9.7l5.9-.8z', ''],
    nstatus: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', '', 'M9 3.5a9 9 0 0 1 11.4 5.3M21 12a9 9 0 0 1-6 8.5M11 21A9 9 0 0 1 5.3 6'],
    ngear: ['M10.1 3h3.8l.6 2.6 1.7 1 2.6-.8 1.9 3.3-2 1.8v2.2l2 1.8-1.9 3.3-2.6-.8-1.7 1-.6 2.6h-3.8l-.6-2.6-1.7-1-2.6.8L3.3 14.9l2-1.8v-2.2l-2-1.8 1.9-3.3 2.6.8 1.7-1z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
    nsearch: ['', '', 'M10.8 18a7.2 7.2 0 1 0 0-14.4 7.2 7.2 0 0 0 0 14.4zM16.2 16.2L20.8 20.8'],
    nsend: ['M20.8 3.8L3.2 9.2l7 4.6 4.6 7z', 'M10.2 13.8l4.6-4.6'],
    nmail: ['M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M3.5 7.5l8.5 6 8.5-6'],
    ndots: ['', '', 'M5 12h.01M12 12h.01M19 12h.01']
  };
  // 微信那一款：通訊錄的彩色方塊裡是實心白圖，發現頁是線條圖
  var WI = {
    link: 'M10 4.2c2.1 0 3.5 1.6 3.5 3.7 0 1.6-.7 3-1.5 3.9-.4.5-.3 1.1.2 1.4a6 6 0 0 0-.6 6.3H3.4c-.5 0-.9-.4-.9-.9 0-1 .6-1.7 1.5-2.1l3.6-1.7c.7-.3.8-1 .3-1.5-.8-.9-1.4-2.3-1.4-3.9 0-2.1 1.4-3.7 3.5-3.7zM17 12.4a4.3 4.3 0 1 0 0 8.6 4.3 4.3 0 0 0 0-8.6zM16.4 14.6h1.2v1.5h1.5v1.2h-1.5v1.5h-1.2v-1.5h-1.5v-1.2h1.5z',
    hub: 'M12 3.5c-5.2 0-9.3 3.5-9.3 7.9 0 2.4 1.3 4.6 3.3 6l-.6 3 3.2-1.6c1.1.3 2.2.5 3.4.5 5.2 0 9.3-3.5 9.3-7.9s-4.1-7.9-9.3-7.9zM12 6.2c1.4 0 2.4 1.1 2.4 2.6 0 1.1-.4 2-1 2.6-.3.4-.2.8.2 1l2.5 1.2c.6.3 1 .7 1 1.3 0 .3-.2.5-.5.5H7.4c-.3 0-.5-.2-.5-.5 0-.6.4-1 1-1.3l2.5-1.2c.4-.2.5-.6.2-1-.6-.6-1-1.5-1-2.6 0-1.5 1-2.6 2.4-2.6z',
    newChar: 'M10 4.2c2.1 0 3.5 1.6 3.5 3.7 0 1.6-.7 3-1.5 3.9-.4.5-.3 1.2.3 1.5l3.6 1.7c.9.4 1.5 1.1 1.5 2.1 0 .5-.4.9-.9.9H3.4c-.5 0-.9-.4-.9-.9 0-1 .6-1.7 1.5-2.1l3.6-1.7c.7-.3.8-1 .3-1.5-.8-.9-1.4-2.3-1.4-3.9 0-2.1 1.4-3.7 3.5-3.7zM18.2 7v2.3h2.3v1.5h-2.3v2.3h-1.5v-2.3h-2.3V9.3h2.3V7z',
    groups: 'M9.3 4.4c2.1 0 3.5 1.6 3.5 3.7 0 1.6-.7 3-1.5 3.9-.4.5-.3 1.2.3 1.5l3.6 1.7c.9.4 1.5 1.1 1.5 2.1 0 .6-.4 1-1 1H2.9c-.6 0-1-.4-1-1 0-1 .6-1.7 1.5-2.1L7 13.5c.7-.3.8-1 .3-1.5-.8-.9-1.5-2.3-1.5-3.9 0-2.1 1.4-3.7 3.5-3.7zM13.3 4.6c2 .1 3.3 1.6 3.3 3.6 0 1.5-.6 2.8-1.3 3.7-.4.5-.3 1 .2 1.3l4.7 2.5c.9.5 1.5 1 1.5 1.9 0 .4-.3.7-.8.7h-2.6c0-1.7-.9-2.9-2.3-3.5l-2.5-1.2c.9-1.2 1.5-2.8 1.5-4.5 0-1.9-.6-3.5-1.7-4.5z',
    moments: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9z',
    letters: 'M4.5 5h15c.8 0 1.5.5 1.8 1.1L12 12.5 2.7 6.1C3 5.5 3.7 5 4.5 5zM2.5 8l9 6.2c.3.2.7.2 1 0l9-6.2v9.2c0 1-.9 1.8-2 1.8h-15c-1.1 0-2-.8-2-1.8z',
    photos: 'M5 4.5h14A2.5 2.5 0 0 1 21.5 7v10a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 17V7A2.5 2.5 0 0 1 5 4.5zM8 7.5a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8zM5 16.8h14l-4.7-6-3.5 4.2-2-2z'
  };
  // 朋友圈的六色光圈
  var APERTURE = (function () {
    var C = ['#FA5151', '#FA9D3B', '#FFC300', '#07C160', '#10AEFF', '#6467F0'], P = function (r, a) { a = a * Math.PI / 180; return (12 + r * Math.cos(a)).toFixed(2) + ' ' + (12 + r * Math.sin(a)).toFixed(2); };
    return '<svg class="s cs-ap" viewBox="0 0 24 24" aria-hidden="true">' + C.map(function (c, i) { var a = i * 60 - 90; return '<path stroke="' + c + '" d="M' + P(9, a) + 'A9 9 0 0 1 ' + P(9, a + 60) + 'L' + P(4.4, a + 118) + '"/>'; }).join('') + '</svg>';
  })();
  function navIcon(k) { var i = NI[k], q = function (c, d) { return d ? '<path class="' + c + '" d="' + d + '"/>' : ''; }; return '<svg class="s" viewBox="0 0 24 24" aria-hidden="true">' + q('na', i[0]) + q('nh', i[1]) + q('nl', i[2]) + '</svg>'; }

  // 時間：今天顯示時分，昨天、這週、更早各有寫法
  function when(ts) {
    if (!ts) return '';
    var d = new Date(ts), n = new Date(), day0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime(), way = (BY[get()] || {}).time;
    if (way === 'rel') {
      var mn = Math.max(0, (n - d) / 6e4), rel = mn < 1 ? t('tNow') : mn < 60 ? t('tMin', Math.floor(mn)) : mn < 1440 ? t('tHour', Math.floor(mn / 60)) : mn < 10080 ? t('tDay', Math.floor(mn / 1440)) : mn < 525600 ? t('tWeek', Math.floor(mn / 10080)) : '';
      return rel || (d.getFullYear() !== n.getFullYear() ? d.getFullYear() + '/' : '') + (d.getMonth() + 1) + '/' + d.getDate();
    }
    if (way === 'mon') {   // Discord：分鐘、小時、天，超過一個月寫幾個月前
      var m0 = Math.max(0, (n - d) / 6e4), dd = Math.floor(m0 / 1440);
      return m0 < 1 ? t('tNow') : m0 < 60 ? t('tMin', Math.floor(m0)) : m0 < 1440 ? t('tHour', Math.floor(m0 / 60)) : dd < 30 ? t('tDay', dd) : dd < 365 ? t('tMon', Math.floor(dd / 30)) : t('tYear', Math.floor(dd / 365));
    }
    if (ts >= day0 && way === 'ampm') { var ap = t(d.getHours() < 12 ? 'tAm' : 'tPm'), hm = (d.getHours() % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0'); return lang() === 'en' ? hm + ' ' + ap : ap + hm; }
    if (ts >= day0 && way === 'hm') return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
    if (ts >= day0) return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    if (ts >= day0 - 86400000) return t('yday');
    if (ts >= day0 - 6 * 86400000) return t('wk').split(' ')[d.getDay()];
    return (d.getFullYear() !== n.getFullYear() ? d.getFullYear() + '/' : '') + (d.getMonth() + 1) + '/' + d.getDate();
  }

  // ---------- 接到 wx.js（消息、通訊錄、發現、我） ----------
  function attach(x) {
    var esc = x.esc, svg = function (d) { return d.charAt(0) === '<' ? d : x.svg(d); }, wi = function (k, d) { return st().wxi && WI[k] ? WI[k] : d; }, I = x.I, av = x.avatar;
    function st() { return BY[get()] || BY.warmth; }
    function icon(k) { return k === '@me' ? av(x.me.name, x.me.av, 'cs-navav') : svg(IC[k] || I[k] || I.dot); }
    function ib(act, ic, label, extra, cls) { return '<button type="button" class="cs-ib' + (cls ? ' ' + cls : '') + '" data-wx="' + act + '"' + (extra || '') + ' aria-label="' + esc(label) + '">' + svg(ic) + '</button>'; }
    function inboxArt() {
      // One decorative vector for a new inbox. No image fetch or account data.
      return `<svg class="cs-letter" viewBox="0 0 214 116" aria-hidden="true" focusable="false">
        <g fill="none" stroke-linecap="round" stroke-linejoin="round">
          <ellipse cx="106" cy="98" rx="69" ry="8" fill="#7799c0" opacity=".13"/>
          <path d="M25 73c-14-4-5-21 7-15 4-20 31-20 34-2 14-1 17 17 4 17Zm128-10c-9 0-9-12 1-12 2-13 22-14 25 0 13-4 17 12 6 12Z" fill="#fff" opacity=".8"/>
          <path d="M139 78c28 13 51 5 45-6-3-6-11-1-6 6 5 8 20-7 13-27-5-13-22-17-26-17" stroke="#719aca" stroke-width="1.6" stroke-dasharray="3 6"/>
          <g stroke="#6583aa" stroke-width="2">
            <path d="M66 66Q59 58 66 45L68 22Q69 18 73 20L91 31Q102 28 114 31L133 20Q137 19 137 24L139 47Q147 60 136 69Z" fill="#fffaf2"/>
            <path d="M72 40l1-13 10 8m37 0 11-7 1 13" stroke="none" fill="#ffd2c7"/>
            <path d="M81 51q4 5 8 0m27 0q4 5 8 0m-26 3q3 4 5 0 2 4 5 0"/>
            <path d="M70 56h8m49 0h8" stroke="#ffccbc" stroke-width="4"/>
            <rect x="62" y="63" width="82" height="34" rx="8" fill="#dcecff"/>
            <path d="m64 65 33 17q6 3 12 0l33-17M65 94l26-15m50 15-26-15"/>
            <path d="M72 67c1-10 16-10 16 0 0 7-16 8-16 0Zm46 0c0-10 15-10 16 0 0 8-16 7-16 0Z" fill="#fffaf2"/>
          </g>
          <path d="m103 72 3.3 7 7.7 3-7.7 3-3.3 7-3.3-7-7.7-3 7.7-3Z" fill="#ffd98b" stroke="#d79c4f" stroke-width="1.5"/>
          <path d="m151 30 31-15-8 22-9-6-4 5-1-7Zm9-1 22-14-17 16" stroke="#6d91b9" fill="#fff" stroke-width="1.6"/>
          <path d="M44 24v12m-6-6h12m-20 50v8m-4-4h8M146 7v6m-3-3h6" stroke="#d4a45b" stroke-width="2.5"/>
          <path d="M55 41h1m108 30h1m-12 15h1" stroke="#81acd4" stroke-width="4"/>
        </g>
      </svg>`;
    }
    function empty(title, sub, art = '') { return '<div class="cs-empty">' + art + (title ? '<b>' + esc(title) + '</b>' : '') + '<p>' + esc(sub) + '</p></div>'; }

    // 通訊軟體那九款的頂列按鈕：「動作:圖示」；圖示寫 @edit 就是文字鈕
    var TOPL = { quick: 'quick', themes: 'uiPick', readall: 'readall', friends: 'addFriend', find: 'find', 'tab-contacts': 'contacts' };
    function topBtn(v) {
      var p = v.split(':'), a = p[0], tab = a.indexOf('tab-') === 0 ? a.slice(4) : '';
      var attr = tab ? ' data-t="' + tab + '"' : a === 'find' ? ' data-t="inbox" data-cs-find="1"' : '';
      if (p[1].charAt(0) === '@') return '<button type="button" class="cs-ib cs-ibt" data-wx="' + a + '">' + esc(t(p[1].slice(1))) + '</button>';
      return ib(tab || a === 'find' ? 'tab' : a, IC[p[1]], t(TOPL[a]), attr + ' data-i="' + p[1] + '"', a === 'quick' ? 'cs-add' : '');
    }
    // KakaoTalk 的搜尋收在放大鏡裡，按了才打開
    x.layer.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-cs-find]'), pane = b && x.panes.inbox; if (!pane) return;
      var on = b.classList.contains('cs-fsearch') ? (pane.classList.add('cs-finding'), true) : pane.classList.toggle('cs-finding'), q = pane.querySelector('#wx-q'); if (!q) return;
      if (on) setTimeout(function () { q.focus({ preventScroll: true }); }, b.classList.contains('cs-fsearch') ? 60 : 0); else if (q.value) { q.value = ''; q.dispatchEvent(new Event('input')); }
    });

    // 頂列：回主畫面、（頭像）、標題、右側動作
    function head(k) {
      var s = st(), right = '', left = '';
      if (k !== 'inbox' && (s.dc || (s.nav.alias || {})[k] === 'inbox')) left = '<button type="button" class="cs-ib cs-bk" data-wx="tab" data-t="inbox" aria-label="' + esc(t('backTo')) + '">' + svg('M20.5 12h-17M10.5 5l-7 7 7 7') + '</button>';
      if (s.dc && k === 'inbox') right = ib('tab', IC.search, t('find'), ' data-t="inbox" data-cs-find="1"') + '<button type="button" class="cs-ib cs-addf" data-wx="friends">' + svg(IC.userplus) + '<span>' + esc(t('addF')) + '</span></button>' + ib('quick', IC.plus, t('quick'), '', 'cs-add');
      else if (s.line && k === 'contacts') return lineTop();
      else if (s.top && k === 'inbox') { left = s.top[0].map(topBtn).join(''); right = s.top[1].map(topBtn).join(''); }
      else if (k === 'inbox') right = ib('themes', I.brush, t('uiPick')) + ib('quick', IC.plus, t('quick'), '', 'cs-add');
      else if (k === 'contacts') right = (s.roomnav ? ib('quick', IC.dots, t('quick')) : '') + ib('go', I.addc, t('newChar'), ' data-p="Create.html"');
      else if (k === 'discover') right = ib('quick', IC.plus, t('quick'), '', 'cs-add');
      else if (s.line) right = ib('go', IC.lgear, t('settings'), ' data-p="Settings"');
      else if (s.top) right = ib('themes', IC.palette, t('uiPick'));
      else right = ib('themes', I.brush, t('uiPick')) + ib('go', I.gear, t('settings'), ' data-p="Settings"');
      var n = 0; if (k === 'inbox') x.convs().forEach(function (c) { n += c.unread; }); if (k === 'inbox') n += x.friends?.count() || 0;
      var menu = s.menu && k === 'inbox' && x.friends ? (x.friends.controls(x.getFilter()).match(/^<div class="wf-tabs[^]*?<\/div>/) || [''])[0] : '';
      var title = k === 'inbox' && s.head === 'user' ? x.me.name : t(s.title[k]), tm = menu && s.menu === true;
      if (menu && s.menu === 'pill') menu = '';   // Instagram：篩選在搜尋和便利貼下面那一排（pills）
      if (menu && s.menu === 'right') right += titleMenu(t('all'), menu);
      return '<div class="cs-top" data-k="' + k + '" data-head="' + s.head + '"><button type="button" class="cs-ib cs-home" data-wx="home" aria-label="回主畫面">' + svg(I.back) + '</button>' +
        '<button type="button" class="cs-meb" data-wx="tab" data-t="me" aria-label="' + esc(t('me')) + '">' + av(x.me.name, x.me.av, 'cs-av-s') + '<span><b>' + esc(x.me.name) + '</b>' + (x.me.status || s.online ? '<small>' + esc(x.me.status || t('online')) + '</small>' : '') + '</span></button>' + (left ? '<span class="cs-lacts">' + left + '</span>' : '') +
        '<h1 class="cs-title">' + (tm ? titleMenu(title, menu) : k === 'inbox' && s.menu === 'pill' ? '<button type="button" class="cs-tb" data-wx="tab" data-t="me"><span>' + esc(title) + '</span>' + svg(IC.down) + '</button>' : '<span>' + esc(title) + '</span>') + (n ? '<small>' + (s.count ? '(' + (n > 99 ? '99+' : n) + ')' : esc(t('nUnread', n))) + '</small>' : '') + '</h1>' + (menu ? '<div class="cs-tmenu">' + (tm ? menu : menu.replace(/<\/div>$/, '<button type="button" data-wx="readall">' + esc(t('readall')) + '</button></div>')) + '</div>' : '') + '<span class="cs-acts">' + right + '</span></div>';
    }
    // Instagram 的那一排：全部篩選（按了展開）、主要、陌生訊息（好友申請）、未讀
    function pills(f, m, n) {
      var menu = (m.match(/^<div class="wf-tabs[^]*?<\/div>/) || [''])[0], rq = /data-f="requests">[^<]*?(\d+)/.exec(m), on = !/^(all|unread)$/.test(f) && titleMenu('', menu).match(/<span>([^<]*)/);
      return '<div class="cs-pills cs-mbox"><button type="button" class="cs-pill cs-ptm" data-cs-tm aria-haspopup="true" aria-expanded="false" aria-pressed="' + !!on + '" aria-label="' + esc(t('filt')) + '">' + (on ? '<span>' + on[1] + '</span>' : svg(IC.sliders)) + svg(IC.down) + '</button>' +
        '<button type="button" class="cs-pill" data-wx="filter" data-f="all" aria-pressed="' + (f === 'all') + '">' + esc(t('mainF')) + '</button><button type="button" class="cs-pill" data-wx="friends" data-f="requests">' + esc(t('reqs')) + (rq ? '<em>' + rq[1] + '</em>' : '') + '</button>' +
        '<button type="button" class="cs-pill" data-wx="filter" data-f="unread" aria-pressed="' + (f === 'unread') + '">' + esc(t('unread')) + (n ? '<em>' + (n > 99 ? '99+' : n) + '</em>' : '') + '</button><div class="cs-tmenu">' + menu + '</div></div>';
    }
    // 標題就是篩選（LINE）：按「聊天」展開全部、角色、好友、群聊、未讀和自訂分組；選了哪一種，標題就寫哪一種
    function titleMenu(title, m) {
      var on = /data-f="(?!all")[^"]*" aria-pressed="true">(?:<i[^>]*><\/i>)?([^<]*)</.exec(m);
      return '<button type="button" class="cs-tb" data-cs-tm aria-haspopup="true" aria-expanded="false" aria-label="' + esc(t('filt')) + '"><span>' + (on ? on[1] : esc(title)) + '</span>' + svg(st().line ? IC.lcaret : IC.down) + '</button>';
    }
    x.layer.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-cs-tm]'), bell = e.target.closest && e.target.closest('[data-cs-bell]');
      Array.prototype.forEach.call(x.layer.querySelectorAll('.cs-open'), function (h) { if (!b || !h.contains(b)) menuTo(h, false); });
      if (b) { var mb = b.closest('.cs-mbox,.cs-top'); menuTo(mb, !mb.classList.contains('cs-open')); }
      if (bell) x.setTab('inbox');
      var fo = e.target.closest && e.target.closest('[data-cs-fold]');
      if (fo) { var id = fo.getAttribute('data-cs-fold'), s = folds(), i = s.indexOf(id); if (i < 0) s.push(id); else s.splice(i, 1); try { localStorage.setItem('warmth.line.fold', s.join(',')); } catch (er) { /* 略過 */ } x.repaint(); }
      if (e.target.closest && e.target.closest('[data-cs-wxoff]')) { try { localStorage.setItem('warmth.line.wx', new Date().toDateString()); } catch (er) { /* 略過 */ } x.repaint(); }
    });
    x.layer.addEventListener('keydown', function (e) { var h = e.key === 'Escape' && x.layer.querySelector('.cs-open'); if (h) { menuTo(h, false); h.querySelector('[data-cs-tm]').focus(); } });
    function menuTo(h, on) { h.classList.toggle('cs-open', on); h.querySelector('[data-cs-tm]').setAttribute('aria-expanded', on); }

    // ---------- LINE ----------
    function folds() { try { return (localStorage.getItem('warmth.line.fold') || '').split(',').filter(Boolean); } catch (e) { return []; } }
    function statHtml() {
      var me = x.me;
      return x.statusEdit()
        ? '<span class="cs-stin"><input id="wx-st" maxlength="24" value="' + esc(me.status) + '" placeholder="' + esc(t('statusPh')) + '" aria-label="' + esc(t('yourNote')) + '"><button type="button" data-wx="st-save">' + esc(me.status ? t('save') : t('done')) + '</button></span>'
        : '<button type="button" class="cs-stat" data-wx="st-edit">' + (me.status ? esc(me.status) : esc(t('status'))) + '</button>';
    }
    // 主頁最上面：頭像、名字、狀態、正在聽的歌、Keep；右邊鈴鐺（未讀）、加好友、設定
    function lineTop() {
      var me = x.me, m = x.musicState && x.musicState(), song = m && m.st && m.st.song;
      return '<div class="cs-top cs-ltop" data-k="contacts"><button type="button" class="cs-lav" data-wx="go" data-p="Settings.dc.html#profile" aria-label="' + esc(t('profile')) + '">' + av(me.name, me.av, 'cs-av') + '</button><div class="cs-lme"><b>' + esc(me.name) + '</b>' + statHtml() +
        '<span class="cs-lpill"><button type="button" data-wx="m-open">' + svg(IC.lnote) + '<span>' + esc(song ? song.name || t('music') : t('music')) + '</span></button><button type="button" data-wx="go" data-p="Favorites.html">' + esc(t('keep')) + '</button></span></div>' +
        '<span class="cs-acts">' + ib('filter', IC.lbell, t('bell'), ' data-f="unread" data-cs-bell') + ib('friends', IC.ladd, t('addF')) + ib('go', IC.lgear, t('settings'), ' data-p="Settings"') + '</span></div>';
    }
    function gi(attr, ic, label, cls) { return '<button type="button" class="cs-gi' + (cls ? ' ' + cls : '') + '" ' + attr + '><i>' + svg(ic) + '</i><span>' + esc(label) + '</span></button>'; }
    function lineHead(title, attr) { return '<h2 class="cs-lh"><b>' + esc(title) + '</b>' + (attr ? '<button type="button" ' + attr + '>' + esc(t('showMore')) + '</button>' : '') + '</h2>'; }
    function lineHome() {
      var all = x.convs(true).filter(function (c) { return !c.room; }), open = folds(), d = new Date(), md = String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      var pals = all.filter(function (c) { return !c.isGroup; }).sort(function (a, b) { return a.name.localeCompare(b.name, 'zh-Hant'); }), box = x.inboxConvs?.() || all;
      var set = [['bday', IC.lcake, pals.filter(function (c) { return x.birthday(c.key) === md; })], ['fav', IC.lstar, box.filter(function (c) { return c.pinned; })], ['grp', IC.lgroup, box.filter(function (c) { return c.isGroup; })], ['pals', IC.lfriend, pals]];
      var person = function (c) { return '<button type="button" class="cs-row cs-crow" data-wx="open" data-k="' + esc(c.key) + '">' + av(c.name, c.avatar, 'cs-av') + '<span class="cs-tx"><b class="cs-name">' + esc(c.name) + '</b>' + (c.sig ? '<span class="cs-prev" data-sig>' + esc(c.sig) + '</span>' : '') + '</span></button>'; };
      var h = '<button type="button" class="cs-fsearch" data-wx="tab" data-t="inbox" data-cs-find="1"><span>' + svg(IC.search) + esc(t('find')) + '</span></button>' + scan() + '<div class="cs-folds">';
      set.forEach(function (g) {
        var on = open.indexOf(g[0]) >= 0; if (g[0] === 'bday' && !g[2].length) return;
        h += '<button type="button" class="cs-fold" data-cs-fold="' + g[0] + '" aria-expanded="' + on + '">' + svg(g[1]) + '<span>' + esc(t(g[0])) + ' <b' + (g[0] === 'bday' ? ' class="g"' : '') + '>' + g[2].length + '</b></span>' + svg(IC.down) + '</button>';
        if (on) h += '<div class="cs-group">' + (g[0] === 'pals' ? linkFn(1) : '') + g[2].map(person).join('') + (g[0] === 'grp' ? fn('groups', '', IC.bubble2, t('groups'), '') : '') + (g[0] === 'fav' && !g[2].length ? '<p class="cs-fnone">' + esc(t('favNone')) + '</p>' : '') + '</div>';
      });
      h += '</div>' + lineHead(t('serve'), 'data-wx="tab" data-t="discover"') + '<div class="cs-grid">' +
        gi('data-wx="lib"', IC.lrole, t('hub')) + gi('data-wx="stickers"', IC.lsmile, t('stkShop')) + gi('data-wx="themes"', IC.lbrush, t('thShop')) + gi('data-wx="go" data-p="NeonCity"', IC.ltaxi, t('city')) +
        gi('data-wx="groups"', IC.bubble2, t('groups'), 'o') + gi('data-wx="m-open"', IC.lnote, t('music'), 'o g') + gi('data-wx="go" data-p="Watch.html"', IC.lplay, t('watch'), 'o p') + gi('data-wx="quick"', IC.lplus, t('addNew'), 'o') + '</div>';
      var old = pals.slice().sort(function (a, b) { return a.ts - b.ts; }).slice(0, 10);
      if (old.length) h += lineHead(t('picks'), 'data-wx="lib"') + '<div class="cs-picks ns">' + old.map(function (c) { return '<button type="button" data-wx="open" data-k="' + esc(c.key) + '">' + av(c.name, c.avatar, 'cs-av') + '<span>' + esc(c.name) + '</span></button>'; }).join('') + '</div><p class="cs-pnote">' + esc(t('picksNote')) + '</p>';
      return head('contacts') + h;
    }
    function scan() { return '<button type="button" class="cs-scan" data-wx="friends" data-f="code" aria-label="' + esc(t('addF')) + '">' + svg('M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16') + '</button>'; }
    // 錢包：付款、充值、相簿、收藏排成一排，其餘照原本的「我」
    function linePurse() {
      return head('me') + '<div class="cs-grid cs-pgrid">' + gi('data-wx="go" data-p="Pay"', I.wallet, t('pay')) + gi('data-wx="go" data-p="Wallet"', IC.addc, t('wallet')) + gi('data-wx="go" data-p="Photos"', I.photo, t('photos')) + gi('data-wx="go" data-p="Letters"', I.mail, t('letters')) + '</div>' + meLists();
    }
    // 聊天列表最上面的明日天氣：跟天氣瓶同一份真的預報（os/weather-bottle），沒拿到就不出現；按叉叉今天不再顯示
    var wx = null, wxAsk = false, wxAt = 0;
    function wxLoad() {
      if (wxAsk || Date.now() - wxAt < (wx ? 18e5 : 6e4)) return; wxAsk = true; wxAt = Date.now();   // 有預報就半小時問一次，沒拿到隔一分鐘再試
      if (window.WeatherBottle) return wxGet();
      var s = document.createElement('script'); s.src = BASE.replace(/chat-styles\/$/, 'weather-bottle/wb.js'); s.onload = wxGet; s.onerror = function () { s.remove(); wxAsk = false; }; document.head.appendChild(s);
    }
    function wxGet() {
      var B = window.WeatherBottle, city;
      B.ready().then(function () { var C = window.WBCore, cfg = null; try { cfg = JSON.parse(localStorage.getItem(C.CFG_KEY) || 'null'); } catch (e) { cfg = null; } cfg = C.cleanCfg(cfg); city = cfg.src === 'neon' ? null : cfg.city; return city && B.weather().refresh(city, { interval: cfg.refresh }); }).then(function (v) {
          var now = Date.now(), day = v && (v.daily || []).filter(function (q) { return q.t > now && q.t <= now + 864e5; })[0]; if (!day || day.hi == null || day.lo == null) return;
          wx = { city: window.WBCore.cityLabel(city), hi: Math.round(day.hi), lo: Math.round(day.lo), pop: day.pop, code: day.code, name: window.WBCore.wmoName(day.code) }; x.repaint();
      }).catch(function () { /* 沒有網路就不出現 */ }).then(function () { wxAsk = false; });
    }
    function wxHtml() {
      try { if (localStorage.getItem('warmth.line.wx') === new Date().toDateString()) return ''; } catch (e) { /* 略過 */ }
      wxLoad(); if (!wx) return '';
      var c = wx.code, k = c >= 95 ? 'bolt' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow' : c >= 51 ? 'rain' : c <= 1 ? 'sun' : 'cloud';
      var cloud = '<path fill="#E6ECF1" d="M15 32a10 10 0 0 1-.6-20A13 13 0 0 1 39 10.500 11 11 0 0 1 41 32z"/>';
      var art = k === 'sun' ? '<circle cx="28" cy="24" r="12" fill="#FFC94A"/>' : (k === 'cloud' && c === 2 ? '<circle cx="38" cy="13" r="9" fill="#FFC94A"/>' : '') + cloud + (k === 'rain' ? '<path stroke="#A9C3E6" stroke-width="3.200" stroke-linecap="round" d="M21 37l-4 8M28 37l-6 11M35 37l-4 8"/>' : k === 'snow' ? '<path stroke="#A9C3E6" stroke-width="4" stroke-linecap="round" d="M19 39h.010M28 39h.010M37 39h.010M23 46h.010M32 46h.010"/>' : k === 'bolt' ? '<path fill="#FFC94A" d="M29 33l-9 11h6l-3 8 10-12h-6l4-7z"/>' : '');
      return '<div class="cs-wx"><button type="button" class="cs-wxb" data-wx="go" data-p="Weather.html"><span><b>' + esc(wx.city) + ' ' + esc(t('tmr')) + ' ' + wx.lo + '°c - ' + wx.hi + '°c</b><b>' + esc(wx.name) + (wx.pop == null ? '' : ' <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.500v1.300c5 .5 8.700 4.200 9 9.200-1.600-1.300-3.600-1.300-5 0-1.100-.9-2.200-1.200-3.200-1v7a2.700 2.700 0 0 1-5.400 0h1.600a1.100 1.100 0 0 0 2.200 0v-7c-1 0-2 .300-3.200 1-1.400-1.300-3.400-1.300-5 0 .300-5 4-8.700 9-9.200V2.500z"/></svg> ' + Math.round(wx.pop) + ' %') + '</b><small>' + esc(t('wxT')) + '</small></span><svg class="cs-wxi" viewBox="0 0 56 52" fill="none" aria-hidden="true">' + art + '</svg></button><button type="button" class="cs-wxx" data-cs-wxoff aria-label="' + esc(t('hideT')) + '">' + svg(IC.lx) + '</button><button type="button" class="cs-wxx m" data-wx="go" data-p="Weather.html" aria-label="' + esc(t('wxT')) + '">' + svg(IC.dotsv) + '</button></div>';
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
      if (st().dc && !p.ty && c.last && !c.isGroup) { var me = c.last.from === 'me'; p = { t: (me ? t('youSaid') : c.name) + ': ' + (me ? p.t.replace(/^我：/, '') : p.t) }; }
      return '<button type="button" class="cs-row' + (c.unread ? ' un' : '') + (p.ty ? ' ty' : '') + '" data-wx="open" data-k="' + esc(c.key) + '">' + av(c.name, c.avatar, 'cs-av') + (st().line && c.pinned ? '<i class="cs-pin" aria-hidden="true">' + svg(IC.lpin) + '</i>' : '') +
        '<span class="cs-tx"><span class="cs-l1"><b class="cs-name">' + esc(c.name) + '</b>' + (st().pin && c.pinned ? '<i class="cs-pinr" aria-hidden="true">' + svg(IC.pin) + '</i>' : '') + (x.label?.(c) || '') + '<time class="cs-time">' + esc(tm) + '</time></span>' +
        '<span class="cs-l2"><span class="cs-prev">' + (ls ? '<i class="cs-tick" data-st="' + ls + '" aria-hidden="true"></i>' : '') + esc(p.t) + '</span><time class="cs-time2">' + esc(tm) + '</time>' +
        (c.unread ? '<i class="cs-badge">' + (c.unread > 99 ? '99+' : c.unread) + '</i>' : '') + '</span></span></button>';
    }
    function chip(f, label, on, n) { return '<button type="button" class="cs-chip" data-wx="filter" data-f="' + f + '" aria-pressed="' + on + '">' + esc(label) + (n ? '<em>' + n + '</em>' : '') + '</button>'; }
    function stories(list) {
      var h = '<div class="cs-stories ns"><button type="button" class="cs-story me" data-wx="tab" data-t="me">' + (x.me.status ? '<em>' + esc(x.me.status) + '</em>' : '<em class="add">' + esc(t('status')) + '</em>') + av(x.me.name, x.me.av, 'cs-av-l') + '<span>' + esc(t(st().menu === 'pill' ? 'igNote' : 'yourNote')) + '</span></button>';
      list.slice(0, 12).forEach(function (c) {
        h += '<button type="button" class="cs-story' + (c.unread ? ' un' : '') + '" data-wx="open" data-k="' + esc(c.key) + '">' + (c.sig ? '<em>' + esc(c.sig) + '</em>' : '') + av(c.name, c.avatar, 'cs-av-l') + '<span>' + esc(c.name) + '</span></button>';
      });
      return h + '</div>';
    }
    function inbox() {
      var s = st(), list = x.inboxConvs?.() || x.convs(), unread = list.filter(function (c) { return c.unread; }), nU = unread.reduce(function (a, c) { return a + c.unread; }, 0);
      var f = s.nofilter && !s.dc ? 'all' : x.getFilter(), h = '';
      if (s.dc && f !== 'unread') f = 'all';
      if (s.dc && list.length && f === 'all') h += '<div class="cs-dcq ns">' + list.filter(function (c) { return !c.isGroup && !c.room; }).slice(0, 10).map(function (c) { return '<button type="button" class="cs-dcc" data-wx="open" data-k="' + esc(c.key) + '" aria-label="' + esc(c.name) + '">' + av(c.name, c.avatar, 'cs-av') + '</button>'; }).join('') + '</div>';
      if (s.stories && list.length) h += stories(list.filter(c=>!c.remote && !c.isGroup));
      if (x.friends && s.menu === 'pill') { var ct = x.friends.controls(f); h += pills(f, ct, nU) + (/data-f="requests">[^<]*\d/.test(ct) ? '' : ct.replace(/^<div class="wf-tabs[^]*?<\/div>/, '')); }
      else if (x.friends) h += x.friends.controls(f).replace(/^<div class="wf-tabs[^]*?<\/div>/, s.nofilter || s.menu ? '' : '$&');
      if (s.line && f === 'all' && list.length) h += wxHtml();
      // The friends strip already offers both All and Unread, including on the default layout.
      else if (s.chips && list.length && (!x.friends || (s.nofilter && !s.menu))) h += '<div class="cs-chips" data-wk-capsule="chatflt" data-wk-capsule-on="[aria-pressed=&quot;true&quot;]" role="group" aria-label="' + esc(t('all')) + ' / ' + esc(t('unread')) + '">' + chip('all', t('all'), f === 'all') + chip('unread', t('unread'), f === 'unread', nU) + '</div>';
      if (!list.length) return h + empty(t('noneT'), t('none'), s.id === 'warmth' ? inboxArt() : '').replace(/<\/div>$/, '<button type="button" class="cs-empty-go" data-wx="lib">' + esc(t('noneGo')) + '</button></div>');
      var shown = x.friends ? x.friends.select(list,f) : f === 'unread' ? unread : list;
      h += '<div class="cs-list">' + (x.friends ? x.friends.rows(shown,row) : shown.length ? shown.map(row).join('') : empty('', t('allread'))) + '</div>';
      if (s.fab && s.top) h += '<button type="button" class="cs-fab" data-wx="tab" data-t="contacts" aria-label="' + esc(t('contacts')) + '">' + svg(s.fab === 'xadd' ? IC.chatplus : IC.compose) + '</button>';
      var m = x.musicState && x.musicState();
      if (m && m.st && m.st.song) h += '<div class="cs-music">' + x.musicHtml() + '</div>';
      return h;
    }
    function fn(act, p, ic, title, sub, right) {
      return '<button type="button" class="cs-row cs-fnrow" data-wx="' + act + '"' + (p ? ' data-p="' + p + '"' : '') + '><span class="cs-fi">' + svg(ic) + '</span><span class="cs-tx"><b class="cs-name">' + esc(title) + '</b>' + (sub ? '<span class="cs-prev">' + esc(sub) + '</span>' : '') + '</span>' + (right || '') + '<span class="cs-chev">' + svg(I.chev) + '</span></button>';
    }
    // 「聯機好友」的入口（os/Link.html，真人朋友）：數字是聯機那一頁上次存下來的沒讀＋新的好友申請（localStorage warmth.link.badge），這裡不另外連線
    function linkFn(book) {
      var n = 0;
      try { var lb = JSON.parse(localStorage.getItem('warmth.link.badge') || 'null'); if (lb && lb.u === x.me.id && Date.now() - lb.at < 6048e5) n = (Number(lb.unread) || 0) + (Number(lb.requests) || 0); } catch (e) { n = 0; }
      return fn('go', 'Social.html', NI.nstar[0], 'WARMTH SOCIAL', t('socialSub'), '') +
        fn('go', 'Link.html', book ? wi('link', I.people) : I.people, t('link'), t('linkSub'), n ? '<i class="cs-badge">' + (n > 99 ? '99+' : n) + '</i>' : '');
    }
    function contacts() {
      if (st().line) return lineHome();
      var list = x.convs(true).filter(function (c) { return !c.room; }), groups = {};   // 一位一格，話題頻道不另外算
      list.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'zh-Hant'); }).forEach(function (c) { var L = x.initial(c.name); (groups[L] = groups[L] || []).push(c); });
      var h = (st().wxi ? '<button type="button" class="cs-fsearch" data-wx="tab" data-t="inbox" data-cs-find="1"><span>' + svg(IC.search) + esc(t('find')) + '</span></button>' : '') +
        '<div class="cs-group cs-fn">' + linkFn(1) + (st().hubRow ? fn('lib', '', wi('hub', IC.hub), t('hub'), t('noneGo')) : '') + (st().wxi ? '' : fn('go', 'Create.html', I.addc, t('newChar'), t('newCharSub'))) + fn('groups', '', wi('groups', IC.bubble2), t('groups'), t('groupsSub')) + (st().wxi ? fn('go', 'Create.html', wi('newChar', I.addc), t('newChar'), t('newCharSub')) : '') +
        fn('go', 'Moments', wi('moments', I.moments), t('moments'), '') + fn('go', 'Letters', wi('letters', I.mail), t('letters'), '') + fn('go', 'Photos', wi('photos', I.photo), t('photos'), '') + '</div>';
      x.LETTERS.forEach(function (L) {
        if (!groups[L]) return;
        h += '<div class="cs-cgrp" data-letter="' + L + '"><h3 class="cs-sect">' + L + '</h3><div class="cs-group">' + groups[L].map(function (c) {
          return '<button type="button" class="cs-row cs-crow" data-wx="open" data-k="' + esc(c.key) + '">' + av(c.name, c.avatar, 'cs-av') + '<span class="cs-tx"><b class="cs-name">' + esc(c.name) + '</b>' + (c.sig ? '<span class="cs-prev" data-sig>' + esc(c.sig) + '</span>' : '') + '</span></button>';
        }).join('') + '</div></div>';
      });
      h += list.length ? '<p class="cs-count">' + esc(t('nChar', list.length)) + '</p>' : empty('', t('noChar'));
      return head('contacts') + h;
    }
    function discover(bare) {
      var list = x.convs(), stack = list.slice(0, 3).map(function (c) { return av(c.name, c.avatar, 'cs-av-xs'); }).join('');
      var vap = false; try { vap = (JSON.parse(localStorage.getItem('abyss.settings') || '{}') || {}).theme === 'vapor'; } catch (e) { vap = false; }
      return (bare ? '' : head('discover')) + '<div class="cs-group cs-fn cs-lead">' + fn('go', 'Moments', st().wxi ? APERTURE : I.moments, t('moments'), t('momentsSub'), stack ? '<span class="cs-stack">' + stack + '</span>' : '') + '</div>' +
        '<div class="cs-group cs-fn">' + linkFn() + fn('go', 'Forum', I.star, 'ANGEL TALK', t('forumSub')) + fn('go', 'Mood', I.sun, t('mood'), t('moodSub')) + fn('m-open', '', I.music, t('listen'), t('listenSub')) + '</div>' +
        '<div class="cs-group cs-fn">' + fn('go', 'NeonCity', I.city, t('city'), t('citySub')) + fn('go', 'Anima.html', I.home, t('nest'), t('nestSub')) + fn('go', 'Abyss.html', I.moon, vap ? t('vapor') : t('dream'), vap ? t('vaporSub') : t('dreamSub')) + '</div>';
    }
    function meLists() {
      return '<div class="cs-group cs-fn">' + fn('go', 'Create.html', I.addc, t('newChar'), '') + fn('stickers', '', I.smile, t('stickers'), '') + fn('look', '', I.brush, t('roomLook'), '') + fn('themes', '', I.all, t('uiPick'), '') + '</div>' +
        '<div class="cs-group cs-fn">' + fn('go', 'Settings.dc.html#profile', I.me, t('profile'), '') + fn('go', 'Studio', I.studio, t('studio'), '') + fn('go', 'Frames.html', I.star, t('frames'), '') + fn('go', 'Settings', I.gear, t('settings'), '') + '</div>';
    }
    function mePane() {
      var me = x.me, sid = x.shortId();
      if (st().line) return linePurse();
      var stat = statHtml();
      var tail = st().merge ? discover(true) : '';
      return head('me') + '<div class="cs-prof">' + av(me.name, me.av, 'cs-av-xl') + '<div class="cs-pn"><b>' + esc(me.name) + '</b>' + (sid ? '<small>' + esc(sid) + '</small>' : '') + stat + '</div></div>' +
        '<div class="cs-group cs-fn cs-apps">' + fn('go', 'Pay', I.wallet, t('pay'), t('paySub')) + fn('go', 'Wallet', I.wallet, t('wallet'), '') + fn('go', 'Photos', I.photo, t('photos'), '') + fn('go', 'Moments', I.moments, t('moments'), '') + '</div>' +
        meLists() + tail;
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
        var tabs = s.nav.tabs.map(function (tb) { return '<button type="button" data-wx-tab="' + tb[0] + '" aria-label="' + esc(t(tb[1])) + '"><span class="ic">' + (NI[tb[2]] ? navIcon(tb[2]) : icon(tb[2])) + '</span><span class="lb">' + esc(t(tb[1])) + '</span></button>'; }).join('');
        nav.setAttribute('data-kind', s.nav.kind); nav.toggleAttribute('data-dc', !!s.dc); nav.setAttribute('data-labels', s.nav.labels ? '1' : '0'); nav.style.setProperty('--n', s.nav.tabs.length);
        // 浮起的膠囊分頁列：選中的底是一顆會流動的膠囊（os/skin/motion.js）；其他排版的分頁列各有自己的樣子，不加
        if (s.nav.kind === 'float') { nav.setAttribute('data-wk-capsule', 'chatnav'); nav.classList.add('wk-cap-soft'); } else { nav.removeAttribute('data-wk-capsule'); nav.classList.remove('wk-cap-soft', 'wk-capbox'); }
        nav.innerHTML = s.nav.kind === 'rail' && s.top
          ? '<div class="cs-rail ns"></div><div class="cs-dock"><button type="button" class="cs-dme" data-wx-tab="me" aria-label="' + esc(t('you')) + '">' + av(x.me.name, x.me.av, 'cs-av') + '<span><b>' + esc(x.me.name) + svg(IC.down) + '</b><small></small></span></button><button type="button" class="cs-dbell" data-wx="filter" data-f="unread" aria-pressed="false" aria-label="' + esc(t('bell')) + '">' + svg(IC.bell) + '<i hidden></i></button></div><button type="button" class="cs-dback" data-wx-tab="inbox">' + svg('M20.5 12h-17M10.5 5l-7 7 7 7') + esc(t('backTo')) + '</button>'
          : s.nav.kind === 'rail'
          ? '<button type="button" class="cs-rb cs-home" data-wx="home" aria-label="回主畫面">' + svg(I.back) + '</button><i class="cs-rsep" aria-hidden="true"></i>' + tabs + '<span class="cs-rsp"></span>' +
            '<button type="button" class="cs-rb cs-radd" data-wx="go" data-p="Create.html" aria-label="' + esc(t('newChar')) + '">' + svg(IC.plus) + '</button><button type="button" class="cs-rb" data-wx="themes" aria-label="' + esc(t('uiPick')) + '">' + svg(I.brush) + '</button>'
          : tabs;
      }
      var n = x.friends?.count() || 0; x.convs().forEach(function (c) { n += c.unread; });
      // Discord 左邊那一排：訊息、群聊和最近聊的（有未讀的在前面，左緣一顆白點、右下角紅色數字）、新增、探索、角色、朋友
      var rail = nav.querySelector('.cs-rail');
      if (rail) {
        var rb = function (tab, ic, label) { return '<button type="button" class="cs-rb cs-radd" data-wx-tab="' + tab + '" aria-label="' + esc(t(label)) + '">' + ic + '</button>'; };
        var rl = x.convs().filter(function (c) { return !c.room; }).slice().sort(function (a, b) { return !!b.unread - !!a.unread || !!b.isGroup - !!a.isGroup || b.ts - a.ts; }).slice(0, 12), rh =
          '<button type="button" class="cs-rb cs-rdm" data-wx-tab="inbox" aria-label="' + esc(t('dms')) + '">' + navIcon('nchat0') + '</button><i class="cs-rsep" aria-hidden="true"></i>' +
          rl.map(function (c) { return '<button type="button" class="cs-rb cs-rav' + (c.unread ? ' un' : '') + '" data-wx="open" data-k="' + esc(c.key) + '" aria-label="' + esc(c.name) + '">' + av(c.name, c.avatar) + (c.unread ? '<i class="cs-badge">' + (c.unread > 99 ? '99+' : c.unread) + '</i>' : '') + '</button>'; }).join('') +
          '<button type="button" class="cs-rb cs-radd" data-wx="go" data-p="Create.html" aria-label="' + esc(t('newChar')) + '">' + svg(IC.plus) + '</button>' + rb('discover', navIcon('ncompass'), 'discover') + rb('hub', navIcon('nrole'), 'hub') + rb('contacts', navIcon('npeople'), 'friends');
        if (rail.__h !== rh) { rail.__h = rh; rail.innerHTML = rh; }
        var ds = nav.querySelector('.cs-dme small'), db = nav.querySelector('.cs-dbell'), dn = db.querySelector('i'), un = x.getFilter() === 'unread';
        ds.textContent = x.me.status || t('online'); dn.hidden = !n; dn.textContent = n > 99 ? '99+' : n;
        db.setAttribute('aria-pressed', un); db.setAttribute('data-f', un ? 'all' : 'unread');
      }
      // 聊天室左上角的返回鍵旁邊掛其他聊天的未讀數（Discord、微信）
      var root = document.documentElement;
      if (n) { root.style.setProperty('--cs-un', Math.min(n, 99)); root.setAttribute('data-cs-un', n > 99 ? '+' : ''); } else root.removeAttribute('data-cs-un');
      Array.prototype.forEach.call(nav.querySelectorAll('[data-wx-tab]'), function (b) { var on = b.getAttribute('data-wx-tab') === ((s.nav.alias || {})[tab] || tab); b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
      var s0 = st(), b = nav.querySelector('[data-wx-tab="inbox"]'), bd = b && b.querySelector('.bd');
      if (b && n && !bd && !s0.dc) { bd = document.createElement('i'); bd.className = 'bd'; b.appendChild(bd); }
      if (bd) { if (n) bd.textContent = n > 99 ? '99+' : String(n); else bd.remove(); }
      // 朋友圈沒看的互動：鈴鐺（X）
      var bl = nav.querySelector('[data-wx-tab="@Moments#notes"]');
      if (bl) { var mu = 0; try { mu = Number(localStorage.getItem('warmth.mom.un')) || 0; } catch (e) { mu = 0; } var bb = bl.querySelector('.bd'); if (mu && !bb) { bb = document.createElement('i'); bb.className = 'bd'; bl.appendChild(bb); } if (bb) { if (mu) bb.textContent = mu > 99 ? '99+' : String(mu); else bb.remove(); } }
      roomNav();
    }
    nav.addEventListener('click', tapTab);
    // 「@頁名」＝直接打開那一頁，「#notes」＝打開後停在通知。Instagram、X 的朋友圈有同一條分頁列，切過去不滑動（像換分頁）
    function tapTab(e) {
      var b = e.target.closest('[data-wx-tab]'), k = b && b.getAttribute('data-wx-tab'); if (!b) return;
      var inRoom = b.closest('.cs-roomnav');
      if (k.charAt(0) === '@') {
        var p = k.slice(1).split('#');
        if (p[0] === 'Moments') try { sessionStorage.setItem('warmth.mom.open', (p[1] || 'feed') + '|' + Date.now()); } catch (er) { /* 略過 */ }
        if (x.W.openNested) x.W.openNested(p[0], '', { flat: !st().line }); else x.W.go(p[0]);
      } else { if (inRoom) toList(b); x.setTab(k); }
    }
    // X：聊天室的輸入列下面，那一條分頁列也在（單聊和群聊都有）；打字時收起來
    var rnT = 0, rnQ = 0;
    if (window.MutationObserver) new MutationObserver(function () {   // 群聊的聊天室是另外開的，輸入列一出現就補上
      if (rnQ || !st().roomnav) return; rnQ = requestAnimationFrame(function () { rnQ = 0; roomNav(); });
    }).observe(document.body, { childList: true, subtree: true });
    function toList(b) { var bk = b.closest('.cr-room').querySelector('.cr-back'); if (bk) bk.click(); }   // 走聊天室自己的返回，群聊、角色聊天各有各的收尾
    function roomNav() {
      var on = !!st().roomnav, html = on ? nav.innerHTML : '';
      Array.prototype.forEach.call(document.querySelectorAll('.cr-room .cr-foot'), function (f) {
        if (!f.querySelector('.cr-inbar')) return;
        var r = f.querySelector('.cs-roomnav');
        if (!on) { if (r) r.remove(); return; }
        if (!r) { r = document.createElement('nav'); r.className = 'cs-nav cs-roomnav'; r.setAttribute('aria-label', '聊天分頁'); r.setAttribute('data-kind', 'bar'); r.setAttribute('data-labels', '0'); r.addEventListener('click', tapTab); f.appendChild(r); }
        if (r.__h !== html) { r.__h = html; r.innerHTML = html; r.style.setProperty('--n', st().nav.tabs.length); }
      });
    }
    document.addEventListener('focusin', function (e) { if (st().roomnav && e.target.closest && e.target.closest('.cr-inbar') && /^(TEXTAREA|INPUT)$/.test(e.target.tagName)) { clearTimeout(rnT); document.documentElement.setAttribute('data-cs-typing', ''); } });
    document.addEventListener('focusout', function (e) { if (document.documentElement.hasAttribute('data-cs-typing')) { clearTimeout(rnT); rnT = setTimeout(function () { document.documentElement.removeAttribute('data-cs-typing'); }, 260); } });   // 晚一點放回來，點「送出」時按鈕才不會跑掉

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
    // 輸入框裡的提示字：各家寫法不同；沒寫的用原本那一句
    placeholder: function (name) { var p = (BY[get()] || {}).ph; return p ? (p === '-' ? ' ' : t(p, name)) : null; },
    // 名字旁邊那行時間：Discord 一律寫完整日期
    stamp: function (ts, time) { if (!(BY[get()] || {}).dc || !ts) return time; var d = new Date(ts), h = d.getHours(); return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate() + ', ' + (h % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); },
    // 日期那條橫線：Discord 只寫年月日
    day: function (ts) {
      if ((BY[get()] || {}).line && ts) { var d = new Date(ts), n = new Date(), gap = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); return gap === 0 ? t('dToday') : gap === 1 ? t('yday') : (d.getFullYear() !== n.getFullYear() ? d.getFullYear() + '/' : '') + (d.getMonth() + 1) + '/' + d.getDate() + '（' + t('wk').split(' ')[d.getDay()].replace(/^[週周]/, '') + '）'; }
      return (BY[get()] || {}).dc && ts ? new Intl.DateTimeFormat(lang() === 'zh-Hans' ? 'zh-CN' : lang() === 'zh-Hant' ? 'zh-TW' : lang(), { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(ts)) : '';
    },
    // 只有一到六個表情符號的訊息（Discord 會放大）
    bigEmoji: function (t) { t = String(t || '').trim(); return !!t && t.length < 60 && /^(?:\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*\s*){1,6}$/u.test(t); },
    // X：每一段訊息上面都寫完整的日期和時段（2025年6月15日 上午9:15）；今天只寫時間
    sep: function (ts) {
      if (!(BY[get()] || {}).sep || !ts) return '';
      var d = new Date(ts), n = new Date(), h = d.getHours(), L = lang(), zh = L.indexOf('zh') === 0, hm = (h % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0');
      var part = zh ? (h < 6 ? '凌晨' : h < 12 ? '上午' : h < 13 ? '中午' : h < 18 ? '下午' : '晚上') + hm : L === 'en' ? hm + (h < 12 ? ' AM' : ' PM') : t(h < 12 ? 'tAm' : 'tPm') + hm;
      if (d.toDateString() === n.toDateString()) return part;
      return new Intl.DateTimeFormat(L === 'zh-Hans' ? 'zh-CN' : L === 'zh-Hant' ? 'zh-TW' : L, { year: 'numeric', month: 'long', day: 'numeric' }).format(d) + ' ' + part;
    },
    // X 的輸入列只有＋和麥克風：貼圖面板從「更多→表情包」打開（管理在面板裡）
    stkInPlus: function () { return !!(BY[get()] || {}).stkPlus; },
    // 聊天字級：X 的泡泡是 17；使用者在外觀裡選的小、中、大照樣有用
    size: function (k) { var f = (BY[get()] || {}).fs; return f ? [f + ({ s: -2, l: 2 }[k] || 0), Math.round(f * 1.27) + ({ s: -2, l: 3 }[k] || 0)] : null; },
    // 朋友圈頁面要畫同一條分頁列（Instagram、X）：回傳那幾顆的內容，face＝自己頭像的那一段
    navTabs: function (face) {
      var s = BY[get()] || BY.warmth;
      return s.nav.tabs.map(function (tb) { return '<button type="button" data-wx-tab="' + tb[0] + '" aria-label="' + t(tb[1]) + '"><span class="ic">' + (tb[2] === '@me' ? face : navIcon(tb[2])) + '</span><span class="lb">' + t(tb[1]) + '</span></button>'; }).join('');
    },
    findTop: function () { return !!(BY[get()] || {}).dc; },
    // LINE：右上角的攝影機位置是「搜尋這段聊天」；訊息旁的時間寫 8:23 PM
    findVid: function () { return !!(BY[get()] || {}).line; },
    hm: function (ts, time) { if (!(BY[get()] || {}).line || !ts) return time; var d = new Date(ts), h = d.getHours(); return (h % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); },
    KEY: KEY, list: S, need: need, get: get, set: set, apply: apply, t: t, lang: lang, nameOf: nameOf, subOf: subOf, when: when, attach: attach, meName: '',
    on: function (fn) { subs.push(fn); return function () { subs = subs.filter(function (f) { return f !== fn; }); }; }
  };
})();
