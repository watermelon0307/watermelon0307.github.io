/* 餘溫 WARMTH OS · 多語系框架 i18n
 *
 * 支援 簡體中文 / 繁體中文 / 日本語 / 한국어 / English 五種語言切換。
 * 用法：
 *   WarmthI18n.t('settings.logout')            → 依目前語言取字串
 *   WarmthI18n.setLang('ja')                    → 切語言，存起來並廣播 'warmth:lang'
 *   WarmthI18n.lang()                           → 目前語言代碼
 *   WarmthI18n.langs()                          → [{code,label}] 清單（給切換器用）
 *   document.addEventListener('warmth:lang', fn)→ 語言變了就重繪
 *
 * 設計：key 查表、找不到就退回 zh-Hant（餘溫原生字），再退回 key 本身或給的 fallback。
 * 這是框架 + 核心字串；整個 app 的字串逐步接進 t() 才會跟著切換，接到哪就翻到哪。
 */
(function (root) {
  'use strict';
  var KEY = 'warmth.lang';
  var LANGS = [
    { code: 'zh-Hans', label: '简体中文' },
    { code: 'zh-Hant', label: '繁體中文' },
    { code: 'ja', label: '日本語' },
    { code: 'ko', label: '한국어' },
    { code: 'en', label: 'English' }
  ];
  var CODES = LANGS.map(function (l) { return l.code; });

  // 核心字串表：key → { 各語言 }。zh-Hant 是基準。
  var DICT = {
    'soul.week': { 'zh-Hant':"近 7 天的生活紀錄", 'zh-Hans':"近 7 天的生活记录", ja:"過去7日間の生活記録", ko:"최근 7일 생활 기록", en:"Life over the last 7 days" },
    'soul.note': { 'zh-Hant':"按角色當地日期整理。只計入已模擬的時段，缺少取樣時不估算心情。", 'zh-Hans':"按角色当地日期整理。只计入已模拟的时段，缺少采样时不估算心情。", ja:"キャラクターの現地時間で集計します。記録のある時間帯のみを対象とし、気分の欠測は補いません。", ko:"캐릭터의 현지 날짜를 기준으로 시뮬레이션한 시간만 합산합니다. 기록이 없을 때는 기분을 추정하지 않습니다.", en:"Dates use the character’s time zone. Only simulated time is counted. Missing mood samples stay blank." },
    'soul.duration': { 'zh-Hant':"{n} 分鐘", 'zh-Hans':"{n} 分钟", ja:"{n}分", ko:"{n}분", en:"{n} min" },
    'soul.mean': { 'zh-Hant':"平均心情 {v}%（{n} 筆）", 'zh-Hans':"平均心情 {v}%（{n} 笔）", ja:"平均の気分 {v}%（{n}件）", ko:"평균 기분 {v}% ({n}개 기록)", en:"Mean mood {v}% ({n} samples)" },
    'soul.trend': { 'zh-Hant':"近期心境 {v}%（{n} 日平均）", 'zh-Hans':"近期心境 {v}%（{n} 日平均）", ja:"最近の気分 {v}%（{n}日平均）", ko:"최근 기분 {v}% ({n}일 평균)", en:"Recent mood {v}% ({n}-day average)" },
    'chat.billing.pending': { 'zh-Hant':'交易結果待確認', 'zh-Hans':'交易结果待确认', ja:'取引の確認が必要です', ko:'거래 확인 필요', en:'Transaction unconfirmed' },
    'chat.billing.conflict': { 'zh-Hant':'無法沿用這筆請求', 'zh-Hans':'无法沿用这笔请求', ja:'このリクエストは再送できません', ko:'이 요청을 다시 보낼 수 없어요', en:'Request cannot be repeated' },
    'chat.billing.review': { 'zh-Hant':'請先核對聊天明細，避免重複送出。', 'zh-Hans':'请先核对聊天明细，避免重复发送。', ja:'再送する前にチャットの利用明細をご確認ください。', ko:'중복 전송을 피하려면 먼저 채팅 거래 내역을 확인하세요.', en:'Check the chat statement before sending again.' },
    'chat.billing.usage': { 'zh-Hant':'請查看用量與最近的扣次紀錄，避免重複送出。', 'zh-Hans':'请查看用量与最近的扣次记录，避免重复发送。', ja:'再送する前に利用状況と最近の利用履歴をご確認ください。', ko:'다시 보내기 전에 사용량과 최근 차감 내역을 확인하세요.', en:'Check recent usage before sending again.' },
    'chat.billing.reuse': { 'zh-Hant':'請先核對先前的交易紀錄。系統已停止重送。', 'zh-Hans':'请先核对先前的交易记录。系统已停止重发。', ja:'再送を停止しました。以前の取引履歴をご確認ください。', ko:'재전송을 중지했어요. 이전 거래 내역을 확인하세요.', en:'Resending stopped. Check your earlier transactions.' },
    'chat.billing.ledger': { 'zh-Hant':'核對明細', 'zh-Hans':'核对明细', ja:'明細を確認', ko:'거래 내역 확인', en:'Check statement' },
    'chat.billing.quota': { 'zh-Hant':'查看額度', 'zh-Hans':'查看额度', ja:'利用状況を確認', ko:'사용량 확인', en:'Check usage' },
    'chat.billing.more': { 'zh-Hant':'詳細', 'zh-Hans':'详情', ja:'詳細', ko:'자세히', en:'Details' },
    'chat.billing.less': { 'zh-Hant':'收起', 'zh-Hans':'收起', ja:'閉じる', ko:'접기', en:'Collapse' },
    'chat.found': { 'zh-Hant':'找到 {n} 則', 'zh-Hans':'找到 {n} 条', ja:'検索結果 {n} 件', ko:'검색 결과 {n}개', en:'Results ({n})' },
    'lang.auto': { 'zh-Hant':'自動', 'zh-Hans':'自动', ja:'自動', ko:'자동', en:'Automatic' },
    'lang.error': { 'zh-Hant':'無法儲存語言設定', 'zh-Hans':'无法保存语言设置', ja:'言語設定を保存できません', ko:'언어 설정을 저장할 수 없습니다', en:'Could not save language settings' },
    'lang.voiceBrowser': { 'zh-Hant':'瀏覽器朗讀', 'zh-Hans':'浏览器朗读', ja:'ブラウザ読み上げ', ko:'브라우저 읽기', en:'Browser speech' },
    'set.agechk': {"zh-Hant": "年齡需要重新確認", "zh-Hans": "年龄需要重新确认", "ja": "年齢の再確認が必要です", "ko": "나이 재확인이 필요합니다", "en": "Age confirmation required"},
    'set.agechk.sub': {"zh-Hant": "你之前提過自己未滿 18 歲，戀愛與 18+ 先暫停了。如果你已經成年，點這裡重新確認", "zh-Hans": "你之前提过自己未满 18 岁，恋爱与 18+ 已暂停。如果你已经成年，点这里重新确认", "ja": "以前18歳未満とお聞きしたため、恋愛と18歳以上向け機能は停止中です。成人の方はこちらで再確認できます", "ko": "이전에 18세 미만이라고 하셔서 연애 및 18세 이상 기능이 중지되었습니다. 성인인 경우 여기서 다시 확인하세요", "en": "Romance and 18+ features are paused because you previously said you were under 18. Adults can reconfirm here."},
    'set.meituan': {"zh-Hant": "美團外賣", "zh-Hans": "美团外卖", "ja": "美団デリバリー", "ko": "메이퇀 배달", "en": "Meituan delivery"},
    'set.meituan.budget': {"zh-Hant": "預算", "zh-Hans": "预算", "ja": "予算", "ko": "예산", "en": "Budget"},
    'set.meituan.on': {"zh-Hant": "已開啟", "zh-Hans": "已开启", "ja": "有効", "ko": "켜짐", "en": "Enabled"},
    'set.meituan.on.sub': {"zh-Hant": "TA 會幫你配清單，下單付款都在美團", "zh-Hans": "TA 会帮你配清单，下单付款都在美团", "ja": "キャラクターがリストを作成し、注文と支払いは美団で行います", "ko": "캐릭터가 목록을 만들고 주문과 결제는 메이퇀에서 합니다", "en": "Your character makes the list. Order and pay on Meituan."},
    'set.meituan.sub': {"zh-Hant": "讓 TA 在聊天裡幫你配外賣清單，你自己到美團挑店付款（預設關閉）", "zh-Hans": "让 TA 在聊天里帮你配外卖清单，你自己到美团挑店付款（默认关闭）", "ja": "チャットでキャラクターがリストを作ります。店舗選択と支払いは美団で行います（初期設定はオフ）", "ko": "채팅에서 캐릭터가 배달 목록을 만듭니다. 가게 선택과 결제는 메이퇀에서 합니다(기본 꺼짐)", "en": "Your character drafts a delivery list in chat. Choose a restaurant and pay on Meituan (off by default)."},
    'set.meituan.yuan': {"zh-Hant": "元", "zh-Hans": "元", "ja": "元", "ko": "위안", "en": "yuan"},
    'set.phone': {"zh-Hant": "TA 與裝置", "zh-Hans": "TA 与设备", "ja": "キャラクターと端末", "ko": "캐릭터와 기기", "en": "Character and devices"},
    'set.phone.sub': {"zh-Hant": "電腦與手機配對、角色操作權限、虛擬手機與夜間門禁", "zh-Hans": "电脑与手机配对、角色操作权限、虚拟手机与夜间门禁", "ja": "アプリ内のスマホ操作、ロック、夜間制限をキャラクターに任せます（初期設定はオフ）", "ko": "앱 안의 휴대폰 조작, 잠금 및 야간 제한을 캐릭터에게 맡깁니다(기본 꺼짐)", "en": "Pair a computer and phone, manage character access and set virtual phone limits."},
    'set.sec.os': {"zh-Hant": "介面", "zh-Hans": "界面", "ja": "インターフェース", "ko": "인터페이스", "en": "Interface"},
    'lang.interface': { 'zh-Hant': '介面語言', 'zh-Hans': '界面语言', ja: '表示言語', ko: '표시 언어', en: 'Interface language' },
    'lang.input': { 'zh-Hant': '輸入語言', 'zh-Hans': '输入语言', ja: '入力言語', ko: '입력 언어', en: 'Input language' },
    'lang.reply': { 'zh-Hant': '角色回覆語言', 'zh-Hans': '角色回复语言', ja: 'キャラクターの返信言語', ko: '캐릭터 답변 언어', en: 'Character reply language' },
    'lang.voice': { 'zh-Hant': '語音語言', 'zh-Hans': '语音语言', ja: '音声言語', ko: '음성 언어', en: 'Voice language' },
    'lang.target': { 'zh-Hant': '翻譯目標語言', 'zh-Hans': '翻译目标语言', ja: '翻訳先の言語', ko: '번역 대상 언어', en: 'Translation target language' },
    'lang.name':          { 'zh-Hant': '語言', 'zh-Hans': '语言', ja: '言語', ko: '언어', en: 'Language' },
    'lang.sub':           { 'zh-Hant': '介面語言（接進多語的畫面會跟著切換）', 'zh-Hans': '界面语言（接入多语的画面会跟着切换）', ja: '表示言語（対応画面のみ切り替わります）', ko: '표시 언어 (지원 화면만 전환됩니다)', en: 'Interface language (localized screens follow)' },
    'account':            { 'zh-Hant': '帳號', 'zh-Hans': '账号', ja: 'アカウント', ko: '계정', en: 'Account' },
    'set.security':       { 'zh-Hant': '帳號與安全', 'zh-Hans': '账号与安全', ja: 'アカウントとセキュリティ', ko: '계정과 보안', en: 'Account & Security' },
    'set.security.sub':   { 'zh-Hant': '登入方式、密碼、登出所有裝置、匯出資料、刪除帳號', 'zh-Hans': '登录方式、密码、登出所有设备、导出数据、删除账号', ja: 'ログイン方法・パスワード・全端末からログアウト・データの書き出し・アカウント削除', ko: '로그인 방법, 비밀번호, 모든 기기 로그아웃, 데이터 내보내기, 계정 삭제', en: 'Sign-in methods, password, sign out everywhere, export data, delete account' },
    'set.identity':       { 'zh-Hant': '帳號與身分', 'zh-Hans': '账号与身分', ja: 'アカウントとID', ko: '계정과 프로필', en: 'Account & Identities' },
    'set.identity.sub':   { 'zh-Hant': '切換、建立與管理你的身分（小號）', 'zh-Hans': '切换、建立与管理你的身分（小号）', ja: 'ID（サブアカウント）の切り替え・作成・管理', ko: '프로필(부캐)을 전환·생성·관리해요', en: 'Switch, create and manage your identities (alts)' },
    'set.identity.off':   { 'zh-Hant': '登入雲端帳號後可以建立小號', 'zh-Hans': '登录云端账号后可以建立小号', ja: 'クラウドアカウントにログインするとサブIDを作れます', ko: '클라우드 계정에 로그인하면 부캐 프로필을 만들 수 있어요', en: 'Sign in to your cloud account to create alt identities' },
    'set.store':          { 'zh-Hant': '會員與充值', 'zh-Hans': '会员与充值', ja: 'メンバーシップとチャージ', ko: '멤버십과 충전', en: 'Membership & Top-up' },
    'set.store.sub':      { 'zh-Hant': '錢包：今天的對話額度、會員卡、虹幣、素材', 'zh-Hans': '钱包：今天的对话额度、会员卡、虹币、素材', ja: 'ウォレット：今日の会話枠・会員カード・虹コイン・素材', ko: '지갑: 오늘의 대화 한도, 멤버십 카드, 무지개 코인, 소재', en: 'Wallet: today\'s chat quota, member card, coins and assets' },
    'set.length':         { 'zh-Hant': '聊天長度', 'zh-Hans': '聊天长度', ja: '返信の長さ', ko: '답장 길이', en: 'Reply Length' },
    'set.length.sub':     { 'zh-Hant': '每句回覆的長度與虹幣價格；額度用完後怎麼扣', 'zh-Hans': '每句回复的长度与虹币价格；额度用完后怎么扣', ja: '返信の長さとコイン料金、無料枠を使い切った後の扱い', ko: '답장 길이와 코인 가격, 무료 한도 소진 후 차감 방식', en: 'Length and coin price of each reply, and what happens after the free quota' },
    'set.vauto': { 'zh-Hant': '自動播放語音', 'zh-Hans': '自动播放语音', ja: '音声の自動再生', ko: '음성 자동 재생', en: 'Auto-play Voice' },
    'set.vauto.on': { 'zh-Hant': '開 · TA 傳來的新訊息會用 TA 的聲音自動唸（點一下關閉）', 'zh-Hans': '开 · TA 传来的新消息会用 TA 的声音自动念（点一下关闭）', ja: 'オン · 新しいメッセージをTAの声で自動再生（タップでオフ）', ko: '켜짐 · 새 메시지를 TA의 목소리로 자동 재생 (탭하면 끄기)', en: 'On · New messages are read aloud in their voice (tap to turn off)' },
    'set.vauto.off': { 'zh-Hant': '關 · 點泡泡上方的播放鍵才唸（點一下打開）', 'zh-Hans': '关 · 点气泡上方的播放键才念（点一下打开）', ja: 'オフ · 吹き出し上の再生ボタンで再生（タップでオン）', ko: '꺼짐 · 말풍선 위 재생 버튼으로 재생 (탭하면 켜기)', en: 'Off · Tap the play button above a bubble (tap to turn on)' },
    'set.vauto.toast.on': { 'zh-Hant': '已開啟自動播放語音', 'zh-Hans': '已开启自动播放语音', ja: '音声の自動再生をオンにしました', ko: '음성 자동 재생을 켰어요', en: 'Voice auto-play is on' },
    'set.vauto.toast.off': { 'zh-Hant': '已關閉自動播放語音', 'zh-Hans': '已关闭自动播放语音', ja: '音声の自動再生をオフにしました', ko: '음성 자동 재생을 껐어요', en: 'Voice auto-play is off' },
    'cv.play': { 'zh-Hant': '播放這則語音', 'zh-Hans': '播放这条语音', ja: 'このメッセージを再生', ko: '이 메시지 재생', en: 'Play this message' },
    'cv.playcn': { 'zh-Hant': '播放這則語音（還是中文，照中文唸）', 'zh-Hans': '播放这条语音（还是中文，照中文念）', ja: '再生（中国語のまま読み上げます）', ko: '재생 (중국어 그대로 읽어요)', en: 'Play (still in Chinese, read as is)' },
    'cv.stop': { 'zh-Hant': '停止播放這則語音', 'zh-Hans': '停止播放这条语音', ja: '再生を停止', ko: '재생 멈추기', en: 'Stop playing' },
    'cv.cn': { 'zh-Hant': '中', 'zh-Hans': '中', ja: '中', ko: '中', en: 'ZH' },
    'cv.nobrowser': { 'zh-Hant': '這個瀏覽器不能朗讀，先看文字吧', 'zh-Hans': '这个浏览器不能朗读，先看文字吧', ja: 'このブラウザは読み上げできません', ko: '이 브라우저는 읽어줄 수 없어요', en: 'This browser cannot read aloud' },
    'cv.cloudfail': { 'zh-Hant': '雲端語音沒有成功，這一則先用瀏覽器朗讀', 'zh-Hans': '云端语音没有成功，这条先用浏览器朗读', ja: 'クラウド音声に失敗したため、ブラウザで読み上げます', ko: '클라우드 음성이 실패해 브라우저로 읽어요', en: 'Cloud voice failed; using the browser voice for this one' },
    'cv.tapfirst': { 'zh-Hant': '先點一下畫面，之後才能自動播放語音', 'zh-Hans': '先点一下画面，之后才能自动播放语音', ja: '一度画面をタップすると自動再生できます', ko: '화면을 한 번 탭해야 자동 재생돼요', en: 'Tap the screen once to allow auto-play' },
    // 對話額度、用量查詢、額外對話包（os/store.js）
    'quota.month':        { 'zh-Hant': '本月', 'zh-Hans': '本月', ja: '今月', ko: '이번 달', en: 'This month' },
    'quota.pack':         { 'zh-Hant': '額外對話包', 'zh-Hans': '额外对话包', ja: '追加会話パック', ko: '추가 대화 팩', en: 'Extra chat packs' },
    'quota.times':        { 'zh-Hant': '次', 'zh-Hans': '次', ja: '回', ko: '회', en: 'chats' },
    'quota.today':        { 'zh-Hant': '今天', 'zh-Hans': '今天', ja: '今日', ko: '오늘', en: 'Today' },
    'quota.rule':         { 'zh-Hant': '扣次規則', 'zh-Hans': '扣次规则', ja: '消費回数のルール', ko: '차감 규칙', en: 'How chats are counted' },
    'quota.rule.sub':     { 'zh-Hant': '照回覆字數', 'zh-Hans': '按回复字数', ja: '返信の文字数で', ko: '답장 글자 수 기준', en: 'By reply length' },
    'quota.avail':        { 'zh-Hant': '每天實際可聊', 'zh-Hans': '每天实际可聊', ja: '1日に話せる回数', ko: '하루 실제 대화 횟수', en: 'Replies per day' },
    'quota.avail.sub':    { 'zh-Hant': '只用一種長度時', 'zh-Hans': '只用一种长度时', ja: '1種類の長さだけ使う場合', ko: '한 가지 길이만 쓸 때', en: 'Using one length only' },
    'quota.qpack':        { 'zh-Hant': '額外對話包', 'zh-Hans': '额外对话包', ja: '追加会話パック', ko: '추가 대화 팩', en: 'Extra chat packs' },
    'quota.qpack.sub':    { 'zh-Hant': '只收充值虹幣', 'zh-Hans': '只收充值虹币', ja: 'チャージした虹コインのみ', ko: '충전 코인만 사용', en: 'Paid coins only' },
    'quota.qpack.note':   { 'zh-Hant': '每日額度用完後才會用額外對話包；跟每日額度分開記、可累積、不過期，會員到期也保留。只能用充值虹幣買（贈送虹幣不能用），不能用在語音、視訊通話；不會自動購買，每次都會先告訴你價格和剩餘。', 'zh-Hans': '每日额度用完后才会用额外对话包；跟每日额度分开记、可累积、不过期，会员到期也保留。只能用充值虹币买（赠送虹币不能用），不能用在语音、视频通话；不会自动购买，每次都会先告诉你价格和剩余。', ja: '追加会話パックは1日の枠を使い切ってから使われます。1日の枠とは別に記録され、貯めておけて期限切れはなく、会員期間が終わっても残ります。購入はチャージした虹コインのみ（プレゼントのコインは不可）、音声・ビデオ通話には使えません。自動購入はなく、毎回価格と残高を先にお知らせします。', ko: '추가 대화 팩은 하루 한도를 다 쓴 뒤에 사용돼요. 하루 한도와 따로 기록되고, 쌓아 둘 수 있으며 만료되지 않고, 멤버십이 끝나도 남아요. 충전한 코인으로만 살 수 있고(증정 코인 불가), 음성·영상 통화에는 쓸 수 없어요. 자동 구매는 없고, 매번 가격과 잔액을 먼저 알려 드려요.', en: 'Extra chat packs are used only after your daily quota runs out. They are tracked separately, stack, never expire and stay after your membership ends. Paid coins only (gift coins can\'t be used), not for voice or video calls; never bought automatically, and you always see the price and balance first.' },
    'quota.call.voice':   { 'zh-Hant': 'AI 語音通話', 'zh-Hans': 'AI 语音通话', ja: 'AI 音声通話', ko: 'AI 음성 통화', en: 'AI voice call' },
    'quota.call.video':   { 'zh-Hant': 'AI 視訊通話', 'zh-Hans': 'AI 视频通话', ja: 'AI ビデオ通話', ko: 'AI 영상 통화', en: 'AI video call' },
    'quota.usage':        { 'zh-Hant': '用量查詢', 'zh-Hans': '用量查询', ja: '利用状況', ko: '사용량 조회', en: 'Usage' },
    'quota.usage.sub':    { 'zh-Hant': '今天 · 本月 · 額外對話包', 'zh-Hans': '今天 · 本月 · 额外对话包', ja: '今日 · 今月 · 追加パック', ko: '오늘 · 이번 달 · 추가 팩', en: 'Today · month · packs' },
    'quota.callfree':     { 'zh-Hant': '免費通話', 'zh-Hans': '免费通话', ja: '無料通話', ko: '무료 통화', en: 'Free call minutes' },
    'quota.daycap':       { 'zh-Hant': '每日虹幣花費上限', 'zh-Hans': '每日虹币花费上限', ja: '1日の虹コイン上限', ko: '하루 코인 사용 한도', en: 'Daily coin spending cap' },
    'quota.retry':        { 'zh-Hant': '重新核對', 'zh-Hans': '重新核对', ja: '再確認', ko: '다시 확인', en: 'Check again' },
    'quota.unavailable':  { 'zh-Hant': '暫時讀不到用量，請稍後再試。', 'zh-Hans': '暂时读不到用量，请稍后再试。', ja: '利用状況を取得できません。しばらくしてから再度お試しください。', ko: '사용량을 불러올 수 없습니다. 잠시 후 다시 시도해 주세요.', en: 'Usage is unavailable. Please try again later.' },
    'quota.unsupported':  { 'zh-Hant': '此版本的伺服器尚未支援用量查詢。', 'zh-Hans': '此版本的服务器尚未支持用量查询。', ja: 'このサーバーは利用状況の確認に対応していません。', ko: '이 서버는 아직 사용량 조회를 지원하지 않습니다.', en: 'This server does not support usage history yet.' },
    'quota.empty':        { 'zh-Hant': '目前沒有扣次紀錄。', 'zh-Hans': '目前没有扣次记录。', ja: '利用履歴はありません。', ko: '차감 내역이 없습니다.', en: 'No usage records yet.' },
    'quota.recent':       { 'zh-Hant': '最近的扣次', 'zh-Hans': '最近的扣次', ja: '最近の利用', ko: '최근 차감 내역', en: 'Recent usage' },
    'set.tone':           { 'zh-Hant': '18+ 模式', 'zh-Hans': '18+ 模式', ja: '18+ モード', ko: '18+ 모드', en: '18+ Mode' },
    'set.tone.sub':       { 'zh-Hant': '成年戀愛向的角色照個性可以講粗話、完整描寫親密場景（預設關閉）', 'zh-Hans': '成年恋爱向的角色照个性可以讲粗话、完整描写亲密场景（默认关闭）', ja: '成人の恋愛ルートのキャラが荒い言葉を使い、親密な場面をそのまま描写します（初期設定はオフ）', ko: '성인 연애 루트 캐릭터가 거친 말을 쓰고 친밀한 장면을 그대로 묘사해요 (기본 꺼짐)', en: 'Adult romance-route characters may swear and write intimate scenes in full (off by default)' },
    'set.notice':         { 'zh-Hant': '公告與更新', 'zh-Hans': '公告与更新', ja: 'お知らせとアップデート', ko: '공지 및 업데이트', en: 'News & Updates' },
    'set.notice.sub':     { 'zh-Hant': '官方公告、活動與每一次的版本更新內容', 'zh-Hans': '官方公告、活动与每一次的版本更新内容', ja: '公式のお知らせ、イベント、各バージョンの更新内容', ko: '공식 공지, 이벤트, 버전별 업데이트 내용', en: 'Official announcements, events and release notes' },
    'set.feedback':       { 'zh-Hant': '錯誤回報與建議', 'zh-Hans': '错误反馈与建议', ja: '不具合の報告とご意見', ko: '오류 신고와 제안', en: 'Report a Problem & Suggestions' },
    'set.feedback.sub':   { 'zh-Hant': '遇到問題或有想法，直接告訴我們；回覆會出現在「我的回報」', 'zh-Hans': '遇到问题或有想法，直接告诉我们；回复会出现在“我的反馈”', ja: '困ったことやアイデアを直接お送りください。返信は「送った報告」に届きます', ko: '문제나 아이디어를 바로 알려 주세요. 답변은 「내 신고」에 표시돼요', en: 'Tell us about problems or ideas; replies appear under "My reports"' },
    'set.voice':          { 'zh-Hant': '語音', 'zh-Hans': '语音', ja: '音声', ko: '음성', en: 'Voice' },
    'set.voice.sub':      { 'zh-Hant': '語音辨識、麥克風測試、每個角色的聲音', 'zh-Hans': '语音识别、麦克风测试、每个角色的声音', ja: '音声認識・マイクテスト・キャラクターの声', ko: '음성 인식, 마이크 테스트, 캐릭터별 목소리', en: 'Speech recognition, mic test, character voices' },
    'settings.logout':    { 'zh-Hant': '退出登入', 'zh-Hans': '退出登录', ja: 'ログアウト', ko: '로그아웃', en: 'Log out' },
    'settings.logout.sub':{ 'zh-Hant': '登出這個帳號，回到登入畫面', 'zh-Hans': '登出这个账号，回到登录画面', ja: 'このアカウントからログアウトします', ko: '이 계정에서 로그아웃합니다', en: 'Sign out and return to login' },
    'logout.confirm':     { 'zh-Hant': '要退出登入嗎？\n\n這台裝置上的聊天、角色和設定會留在這台；下次用同一個帳號登入就接得上。\n如果這是別人的裝置或共用裝置，建議先到「這台裝置與資料 › 清除全部資料」清掉這台的資料。', 'zh-Hans': '要退出登录吗？\n\n这台设备上的聊天、角色和设置会留在这台；下次用同一个账号登录就接得上。\n如果这是别人的设备或共用设备，建议先到“这台设备与数据 › 清除全部数据”清掉这台的数据。', ja: 'ログアウトしますか？\n\nこの端末のチャット・キャラクター・設定はこの端末に残ります。同じアカウントで再ログインすれば続きから使えます。\n他人の端末や共用端末なら、先に「この端末とデータ › すべてのデータを消去」で消してください。', ko: '로그아웃하시겠어요?\n\n이 기기의 대화, 캐릭터, 설정은 이 기기에 남아요. 같은 계정으로 다시 로그인하면 이어서 쓸 수 있어요.\n다른 사람의 기기나 공용 기기라면 먼저 \'이 기기와 데이터 › 모든 데이터 지우기\'로 지워 주세요.', en: 'Log out?\n\nChats, characters and settings on this device stay on this device; sign in with the same account to pick up where you left off.\nIf this is someone else’s or a shared device, erase it first under “This Device & Data › Erase all data”.' },
    'common.cancel':      { 'zh-Hant': '取消', 'zh-Hans': '取消', ja: 'キャンセル', ko: '취소', en: 'Cancel' },
    'common.confirm':     { 'zh-Hant': '確定', 'zh-Hans': '确定', ja: '確定', ko: '확인', en: 'OK' },
    'common.save':        { 'zh-Hant': '儲存', 'zh-Hans': '保存', ja: '保存', ko: '저장', en: 'Save' },
    'common.done':        { 'zh-Hant': '完成', 'zh-Hans': '完成', ja: '完了', ko: '완료', en: 'Done' },
    'common.back':        { 'zh-Hant': '返回', 'zh-Hans': '返回', ja: '戻る', ko: '뒤로', en: 'Back' },
    'nav.home':           { 'zh-Hant': '首頁', 'zh-Hans': '首页', ja: 'ホーム', ko: '홈', en: 'Home' },
    'nav.chat':           { 'zh-Hant': '聊天', 'zh-Hans': '聊天', ja: 'チャット', ko: '채팅', en: 'Chat' },
    'nav.settings':       { 'zh-Hant': '設定', 'zh-Hans': '设置', ja: '設定', ko: '설정', en: 'Settings' },
    'nav.me':             { 'zh-Hant': '我的', 'zh-Hans': '我的', ja: 'マイ', ko: '나', en: 'Me' },
    // 系統配色（設定 → 外觀與主題；os/settings-hub.js）
    'tone.title':         { 'zh-Hant': '系統配色', 'zh-Hans': '系统配色', ja: 'システムカラー', ko: '시스템 색상', en: 'System colors' },
    'tone.sub':           { 'zh-Hant': '整個 App 一起換；照片、頭像、封面維持原色', 'zh-Hans': '整个 App 一起换；照片、头像、封面保持原色', ja: 'アプリ全体の配色が変わります。写真・アイコン・カバーはそのまま', ko: '앱 전체 색상이 바뀝니다. 사진·프로필·커버는 그대로', en: 'Changes the whole app; photos, avatars and covers keep their colors' },
    'tone.animeglass': {"zh-Hant":"Anime Glass","zh-Hans":"Anime Glass","ja":"Anime Glass","ko":"Anime Glass","en":"Anime Glass"},
    'tone.animeglass.d': {"zh-Hant":"霧紫天空與半透明玻璃","zh-Hans":"雾紫天空与半透明玻璃","ja":"藤色の空と半透明のガラス","ko":"연보라 하늘과 반투명 유리","en":"Lavender skies and frosted glass"},
    'tone.y2ksilver': {"zh-Hant":"Y2K Silver","zh-Hans":"Y2K Silver","ja":"Y2K Silver","ko":"Y2K Silver","en":"Y2K Silver"},
    'tone.y2ksilver.d': {"zh-Hant":"冷銀拉絲與藍色金屬光","zh-Hans":"冷银拉丝与蓝色金属光","ja":"ブラッシュシルバーと青い光","ko":"브러시드 실버와 푸른 광택","en":"Brushed silver with cool blue highlights"},
    'tone.darkroom': {"zh-Hant":"Darkroom","zh-Hans":"Darkroom","ja":"Darkroom","ko":"Darkroom","en":"Darkroom"},
    'tone.darkroom.d': {"zh-Hant":"暖色暗房與低亮度底片","zh-Hans":"暖色暗房与低亮度底片","ja":"暖色の暗室と低輝度フィルム","ko":"따뜻한 암실과 저조도 필름","en":"Warm amber light on dark film"},
    'tone.purewhite': {"zh-Hant":"Pure White","zh-Hans":"Pure White","ja":"Pure White","ko":"Pure White","en":"Pure White"},
    'tone.purewhite.d': {"zh-Hant":"冷白底色與柔和藍灰線條","zh-Hans":"冷白底色与柔和蓝灰线条","ja":"白地に淡いブルーグレーの線","ko":"시원한 흰색과 부드러운 청회색 선","en":"Cool white with soft blue-grey lines"},
    'tone.deardiary': {"zh-Hant":"Dear Diary","zh-Hans":"Dear Diary","ja":"Dear Diary","ko":"Dear Diary","en":"Dear Diary"},
    'tone.deardiary.d': {"zh-Hant":"暖奶油紙張與細緻橫線","zh-Hans":"暖奶油纸张与细致横线","ja":"クリーム色の紙と細い罫線","ko":"크림색 종이와 가는 줄","en":"Warm cream paper and ruled lines"},
    'tone.pixel': {"zh-Hant":"像素機","zh-Hans":"像素机","ja":"ドット絵","ko":"픽셀","en":"Pixel"},
    'tone.pixel.d': {"zh-Hant":"綠色方格與像素邊框","zh-Hans":"绿色方格与像素边框","ja":"緑の方眼とドット枠","ko":"녹색 격자와 픽셀 테두리","en":"Green grid and pixel edges"},
    'tone.magazine': {"zh-Hant":"雜誌","zh-Hans":"杂志","ja":"雑誌","ko":"매거진","en":"Magazine"},
    'tone.magazine.d': {"zh-Hant":"象牙白紙與朱紅編排線","zh-Hans":"象牙白纸与朱红编排线","ja":"象牙色の紙と朱色の罫線","ko":"아이보리 종이와 주홍 구분선","en":"Ivory paper with vermilion rules"},
    'tone.capsule': {"zh-Hant":"膠囊","zh-Hans":"胶囊","ja":"カプセル","ko":"캡슐","en":"Capsule"},
    'tone.capsule.d': {"zh-Hant":"圓潤膠囊與莓果果凍光澤","zh-Hans":"圆润胶囊与莓果果冻光泽","ja":"丸いカプセルとベリーの艶","ko":"둥근 캡슐과 베리 광택","en":"Pill buttons and a berry gloss"},
    'tone.snow': {"zh-Hant":"淨白","zh-Hans":"净白","ja":"無彩色","ko":"모노 화이트","en":"Clean White"},
    'tone.snow.d': {"zh-Hant":"黑白高對比，關閉陰影與模糊","zh-Hans":"黑白高对比，关闭阴影与模糊","ja":"白黒の高コントラスト。影とぼかしなし","ko":"고대비 흑백, 그림자 및 흐림 없음","en":"Monochrome without shadows or blur"},
    'tone.loading': { 'zh-Hant': '樣式尚未載入，請稍後重試', 'zh-Hans': '样式尚未载入，请稍后重试', ja: '配色を読み込めません。もう一度お試しください', ko: '스타일이 준비되지 않았습니다. 다시 시도해 주세요', en: 'Style is unavailable. Try again shortly.' },
    'tone.unsaved': { 'zh-Hant': '配色未保存，請檢查儲存空間', 'zh-Hans': '配色未保存，请检查存储空间', ja: '配色を保存できません。空き容量をご確認ください', ko: '색상을 저장할 수 없습니다. 저장 공간을 확인해 주세요', en: 'Could not save colors. Check your storage.' },
    'tone.mist':          { 'zh-Hant': '霧', 'zh-Hans': '雾', ja: '霧', ko: '안개', en: 'Mist' },
    'tone.night':         { 'zh-Hant': '夜', 'zh-Hans': '夜', ja: '夜', ko: '밤', en: 'Night' },
    'tone.deep':          { 'zh-Hant': '深夜', 'zh-Hans': '深夜', ja: '深夜', ko: '깊은 밤', en: 'Deep night' },
    'tone.graphite':      { 'zh-Hant': '灰', 'zh-Hans': '灰', ja: 'グレー', ko: '그레이', en: 'Graphite' },
    'tone.auto':          { 'zh-Hant': '跟隨系統', 'zh-Hans': '跟随系统', ja: '端末に合わせる', ko: '시스템 설정', en: 'Match device' },
    'tone.violet':        { 'zh-Hant': '紫藤', 'zh-Hans': '紫藤', ja: '藤', ko: '등나무', en: 'Wisteria' },
    'tone.sakura':        { 'zh-Hant': '粉', 'zh-Hans': '粉', ja: 'ピンク', ko: '핑크', en: 'Pink' },
    'tone.sakura.sub':    { 'zh-Hant': '草莓牛奶', 'zh-Hans': '草莓牛奶', ja: 'いちごミルク', ko: '딸기우유', en: 'Strawberry milk' },
    'tone.amber':         { 'zh-Hant': '琥珀', 'zh-Hans': '琥珀', ja: '琥珀', ko: '호박', en: 'Amber' },
    'tone.mint':          { 'zh-Hant': '薄荷', 'zh-Hans': '薄荷', ja: 'ミント', ko: '민트', en: 'Mint' },
    'tone.mint.sub':      { 'zh-Hant': '薄荷牛奶', 'zh-Hans': '薄荷牛奶', ja: 'ミントミルク', ko: '민트우유', en: 'Mint milk' },
    'tone.aero':          { 'zh-Hant': '晴空水境', 'zh-Hans': '晴空水境', ja: '晴空と水辺', ko: '맑은 하늘과 물빛', en: 'Aero Sky' },
    'tone.aero.d':        { 'zh-Hant': 'Frutiger Aero · 晴空、海浪與水晶氣泡', 'zh-Hans': 'Frutiger Aero · 晴空、海浪与水晶气泡', ja: 'Frutiger Aero · 青空、波、透き通る泡', ko: 'Frutiger Aero · 푸른 하늘과 파도, 투명한 물방울', en: 'Frutiger Aero · Blue skies and crystal bubbles' },
    'tone.lagoon':        { 'zh-Hant': '暮光潟湖', 'zh-Hans': '暮光潟湖', ja: '夕暮れのラグーン', ko: '황혼의 석호', en: 'Twilight Lagoon' },
    'tone.lagoon.d':      { 'zh-Hant': '粉紫暮色與透亮的玻璃光澤', 'zh-Hans': '粉紫暮色与透亮的玻璃光泽', ja: '淡い紫の夕空とガラスの輝き', ko: '연보랏빛 노을과 맑은 유리의 광택', en: 'Lavender skies and luminous glass' },
    'tone.ocean':         { 'zh-Hant': '海藍', 'zh-Hans': '海蓝', ja: '海', ko: '바다', en: 'Ocean' },
    'tone.default':       { 'zh-Hant': '預設', 'zh-Hans': '默认', ja: '標準', ko: '기본', en: 'Default' },
    'tone.done':          { 'zh-Hant': '已換成「{n}」', 'zh-Hans': '已换成「{n}」', ja: '「{n}」に変更しました', ko: '「{n}」(으)로 바꿨어요', en: 'Switched to {n}' },
    // 系統配色卡（介面工作室 › 配色，os/Studio.dc.html）與設定頁（os/Settings.dc.html、os/settings-hub.js）
    'tone.pick.sub':      { 'zh-Hant': '整個 App 一起換，點一下就生效；照片、頭像、封面維持原色', 'zh-Hans': '整个 App 一起换，点一下就生效；照片、头像、封面保持原色', ja: 'アプリ全体が切り替わります。タップですぐ反映、写真やアイコンはそのまま', ko: '앱 전체가 바뀌고 누르면 바로 적용돼요. 사진·프로필·커버는 그대로예요', en: 'Changes the whole app as soon as you tap. Photos, avatars and covers stay as they are' },
    'tone.mist.d':        { 'zh-Hant': '預設的淺色：霧白底、霧藍主色', 'zh-Hans': '默认的浅色：雾白底、雾蓝主色', ja: '標準のライト。霧のような白に、くすんだ青', ko: '기본 라이트. 안개 같은 흰 바탕에 차분한 파랑', en: 'The default light look: misty white with soft blue' },
    'tone.night.d':       { 'zh-Hant': '柔和的深灰藍，晚上看不刺眼', 'zh-Hans': '柔和的深灰蓝，晚上看不刺眼', ja: 'やわらかなダークグレー。夜も目にやさしい', ko: '부드러운 짙은 회청색. 밤에도 눈이 편해요', en: 'Soft dark blue-grey, easy on the eyes at night' },
    'tone.deep.d':        { 'zh-Hant': '更暗的墨藍黑，適合關燈以後', 'zh-Hans': '更暗的墨蓝黑，适合关灯以后', ja: 'もっと暗い墨色。明かりを消したあとに', ko: '더 어두운 먹빛 남색. 불을 끈 뒤에 좋아요', en: 'An even darker ink blue for lights-out' },
    'tone.graphite.d':    { 'zh-Hant': '黑白灰階：石墨灰底、銀白字，安靜的單色', 'zh-Hans': '黑白灰阶：石墨灰底、银白字，安静的单色', ja: 'モノクロのグレースケール。グラファイトの地に銀白の文字、静かな単色', ko: '흑백 그레이스케일. 흑연빛 바탕에 은백색 글자, 조용한 단색', en: 'Black-and-white greyscale: graphite with silver-white text, quiet and monochrome' },
    'tone.auto.d':        { 'zh-Hant': '手機是淺色就用霧，深色就用夜', 'zh-Hans': '手机是浅色就用雾，深色就用夜', ja: '端末がライトなら霧、ダークなら夜', ko: '기기가 라이트면 안개, 다크면 밤', en: 'Mist in light mode, Night in dark mode' },
    'tone.sakura.d':      { 'zh-Hant': '草莓牛奶：奶白到淡粉，果凍按鈕', 'zh-Hans': '草莓牛奶：奶白到淡粉，果冻按钮', ja: 'いちごミルク。ミルク色から淡いピンク、ゼリーのボタン', ko: '딸기우유. 우윳빛에서 연분홍, 젤리 버튼', en: 'Strawberry milk: cream to soft pink, jelly buttons' },
    'tone.mint.d':        { 'zh-Hant': '薄荷牛奶：奶白到淡綠，果凍按鈕', 'zh-Hans': '薄荷牛奶：奶白到淡绿，果冻按钮', ja: 'ミントミルク。ミルク色から淡いグリーン、ゼリーのボタン', ko: '민트우유. 우윳빛에서 연녹색, 젤리 버튼', en: 'Mint milk: cream to soft green, jelly buttons' },
    'tone.violet.d':      { 'zh-Hant': '霧的淺色，換成淡淡的紫', 'zh-Hans': '雾的浅色，换成淡淡的紫', ja: '霧のライトを、淡い藤色に', ko: '안개 라이트를 연한 보라로', en: 'Mist, tinted a gentle violet' },
    'tone.amber.d':       { 'zh-Hant': '霧的淺色，換成暖暖的杏色', 'zh-Hans': '雾的浅色，换成暖暖的杏色', ja: '霧のライトを、あたたかい杏色に', ko: '안개 라이트를 따뜻한 살구색으로', en: 'Mist, tinted a warm apricot' },
    'tone.ocean.d':       { 'zh-Hant': '霧的淺色，換成湖水藍', 'zh-Hans': '雾的浅色，换成湖水蓝', ja: '霧のライトを、湖のような青に', ko: '안개 라이트를 호수 같은 파랑으로', en: 'Mist, tinted a lake blue' },
    'tone.link.sub':      { 'zh-Hant': '使用中：{n}', 'zh-Hans': '使用中：{n}', ja: '使用中：{n}', ko: '사용 중: {n}', en: 'In use: {n}' },
    'fluid.title': {'zh-Hant': '性能與流暢度', 'zh-Hans': '性能与流畅度', 'ja': 'パフォーマンス', 'ko': '성능 및 부드러움', 'en': 'Performance & motion'},
    'fluid.hint': {'zh-Hant': '性能模式、目標幀率、即時診斷', 'zh-Hans': '性能模式、目标帧率、实时诊断', 'ja': 'モード・目標フレームレート・診断', 'ko': '모드, 목표 프레임 속도, 진단', 'en': 'Modes, frame targets and diagnostics'},
    'fluid.error': {'zh-Hant': '無法載入，請再試一次', 'zh-Hans': '无法加载，请重试', 'ja': '読み込めません。再試行してください', 'ko': '불러올 수 없습니다. 다시 시도하세요', 'en': 'Unable to load. Try again.'},
    'fluid.eco': {'zh-Hant': '省電', 'zh-Hans': '省电', 'ja': '省電力', 'ko': '절전', 'en': 'Battery'},
    'fluid.balanced': {'zh-Hant': '智能均衡', 'zh-Hans': '智能均衡', 'ja': '自動調整', 'ko': '스마트 균형', 'en': 'Balanced'},
    'fluid.fast': {'zh-Hant': '極速', 'zh-Hans': '极速', 'ja': '高速', 'ko': '고속', 'en': 'Fast'},
    'fluid.ultra': {'zh-Hant': '極致', 'zh-Hans': '极致', 'ja': '高品質', 'ko': '최고 품질', 'en': 'Quality'},
    'fluid.motion': {'zh-Hant': '介面動畫', 'zh-Hans': '界面动画', 'ja': '画面アニメーション', 'ko': '화면 애니메이션', 'en': 'Interface motion'},
    'fluid.glass': {'zh-Hant': '玻璃模糊', 'zh-Hans': '玻璃模糊', 'ja': '背景ぼかし', 'ko': '배경 흐림', 'en': 'Glass blur'},
    'fluid.preload': {'zh-Hant': '閒置時預載朋友圈', 'zh-Hans': '空闲时预载朋友圈', 'ja': '待機時に投稿を先読み', 'ko': '유휴 시 피드 미리 로드', 'en': 'Preload Moments when idle'},
    'fluid.hz': {'zh-Hant': '3D 目標幀率', 'zh-Hans': '3D 目标帧率', 'ja': '3D 目標フレームレート', 'ko': '3D 목표 프레임 속도', 'en': '3D frame target'},
    'fluid.auto': {'zh-Hant': '自動', 'zh-Hans': '自动', 'ja': '自動', 'ko': '자동', 'en': 'Auto'},
    'fluid.limit': {'zh-Hant': '裝置或系統偏好限制了部分效果', 'zh-Hans': '设备或系统偏好限制了部分效果', 'ja': '端末の設定により一部の効果が制限されています', 'ko': '기기 설정에 따라 일부 효과가 제한됩니다', 'en': 'Device or system settings limit some effects'},
    'fluid.note': {'zh-Hant': '實際幀率取決於螢幕與場景上限。變更即時儲存。', 'zh-Hans': '实际帧率受屏幕与场景限制。更改自动保存。', 'ja': 'フレームレートは画面とシーンに依存します。変更は自動保存されます。', 'ko': '화면과 장면에 따라 실제 속도가 다릅니다. 자동 저장됩니다.', 'en': 'Display and scene limits apply. Changes save automatically.'},
    'fluid.failed': {'zh-Hant': '無法儲存，請檢查可用空間或瀏覽器權限', 'zh-Hans': '无法保存，请检查可用空间或浏览器权限', 'ja': '空き容量とブラウザの権限を確認してください', 'ko': '저장 공간과 브라우저 권한을 확인하세요', 'en': 'Could not save. Check storage and browser permissions.'},
    'fluid.close': {'zh-Hant': '關閉', 'zh-Hans': '关闭', 'ja': '閉じる', 'ko': '닫기', 'en': 'Close'},
    'fluid.monitor': {'zh-Hant': '開發者診斷', 'zh-Hans': '开发者诊断', 'ja': '開発者向け診断', 'ko': '개발자 진단', 'en': 'Developer diagnostics'},
    'fluid.sample': {'zh-Hant': '取樣中…', 'zh-Hans': '采样中…', 'ja': '測定中…', 'ko': '측정 중…', 'en': 'Sampling…'},
    'fluid.measure': {'zh-Hant': '重新量測', 'zh-Hans': '重新测量', 'ja': '再計測', 'ko': '다시 측정', 'en': 'Measure again'},
    'fluid.frame': {'zh-Hant': '幀時間', 'zh-Hans': '帧时间', 'ja': 'フレーム時間', 'ko': '프레임 시간', 'en': 'Frame time'},
    'fluid.longtask': {'zh-Hant': '長任務', 'zh-Hans': '长任务', 'ja': '長いタスク', 'ko': '긴 작업', 'en': 'Long tasks'},
    'fluid.save': {'zh-Hant': '存檔', 'zh-Hans': '存档', 'ja': '保存', 'ko': '저장', 'en': 'Save'},
    'fluid.navigation': {'zh-Hant': '視窗轉場', 'zh-Hans': '窗口转场', 'ja': '画面遷移', 'ko': '창 전환', 'en': 'Window transition'},
    'fluid.warm': {'zh-Hant': '快取頁切換', 'zh-Hans': '缓存页切换', 'ja': 'キャッシュ画面', 'ko': '캐시 전환', 'en': 'Cached switch'},
    'fluid.ttft': {'zh-Hant': '模型首字', 'zh-Hans': '模型首字', 'ja': '最初の文字', 'ko': '첫 글자', 'en': 'First text'},
    'fluid.api': {'zh-Hant': '本機 API', 'zh-Hans': '本机 API', 'ja': 'ローカル API', 'ko': '로컬 API', 'en': 'Local API'},
    'fluid.inbox': {'zh-Hant':'對話讀取','zh-Hans':'对话读取','ja':'会話の読込','ko':'대화 읽기','en':'Chats'},
    'fluid.catalog': {'zh-Hant':'角色庫解碼','zh-Hans':'角色库解码','ja':'キャラデータの復号','ko':'캐릭터 자료 디코딩','en':'Role decoding'},
    'fluid.catalog-links': {'zh-Hant':'角色關係初始化','zh-Hans':'角色关系初始化','ja':'キャラ関係の初期化','ko':'캐릭터 관계 초기화','en':'Role links'},
    'fluid.roles': {'zh-Hant':'角色讀取','zh-Hans':'角色读取','ja':'キャラ読込','ko':'캐릭터 읽기','en':'Characters'},
    'fluid.memories': {'zh-Hant':'記憶讀取','zh-Hans':'记忆读取','ja':'記憶の読込','ko':'기억 읽기','en':'Memories'},
    'fluid.social': {'zh-Hant':'社交讀取','zh-Hans':'社交读取','ja':'SNS 読込','ko':'소셜 읽기','en':'Social'},
    'fluid.merged': {'zh-Hant':'已合併的同時讀取','zh-Hans':'已合并的同时读取','ja':'同時読込の統合','ko':'병합된 읽기','en':'Concurrent reads merged'},
    'fluid.db': {'zh-Hant': '歷史查詢', 'zh-Hans': '历史查询', 'ja': '履歴の検索', 'ko': '기록 조회', 'en': 'History query'},
    'fluid.search-index': {'zh-Hant':'搜尋建索引','zh-Hans':'建立搜索索引',ja:'検索索引',ko:'검색 색인',en:'Search indexing'},
    'fluid.queue': {'zh-Hant':'排隊時間','zh-Hans':'排队时间',ja:'待ち時間',ko:'대기 시간',en:'Queue delay'},
    'fluid.job': {'zh-Hant':'工作耗時','zh-Hans':'任务用时',ja:'実行時間',ko:'실행 시간',en:'Task duration'},
    'fluid.tasks': {'zh-Hant':'執行中 / 等待中 / 取消 / 失敗','zh-Hans':'执行中 / 等待中 / 取消 / 失败',ja:'実行中 / 待機中 / 取消 / 失敗',ko:'실행 / 대기 / 취소 / 실패',en:'Running / waiting / cancelled / failed'},
    'fluid.chat-render': {'zh-Hant': '聊天清單組裝', 'zh-Hans': '聊天清單組裝', 'ja': 'チャット描画', 'ko': '채팅 렌더링', 'en': 'Chat list build'},
    'fluid.stream': {'zh-Hant': '串流顯示', 'zh-Hans': '流式显示', 'ja': 'ストリーム表示', 'ko': '스트림 표시', 'en': 'Stream display'},
    'fluid.input': {'zh-Hant': '輸入至下一幀', 'zh-Hans': '输入至下一帧', 'ja': '入力から次のフレーム', 'ko': '입력 후 다음 프레임', 'en': 'Input to next frame'},
    'fluid.send-visible': {'zh-Hant': '私聊送出至氣泡可見', 'zh-Hans': '私聊发送至气泡可见', 'ja': '送信から吹き出し表示', 'ko': '개인 메시지 표시 시간', 'en': 'Send to visible bubble'},
    'fluid.send-help': {'zh-Hant': '從按下傳送或 Enter 到文字氣泡進入畫面。僅統計本次開啟後最近 240 筆可見樣本。', 'zh-Hans': '从按下发送或 Enter 到文字气泡进入画面。仅统计本次打开后最近 240 条可见样本。', 'ja': '送信ボタンまたは Enter を押してから本文が画面に入るまで。今回の起動中に表示された直近 240 件が対象です。', 'ko': '전송 버튼이나 Enter를 누른 시점부터 텍스트 말풍선이 보일 때까지 측정합니다. 이번 세션에서 표시된 최근 240건을 집계합니다.', 'en': 'From pressing Send or Enter until the text bubble enters the viewport. Includes up to 240 visible samples from this session.'},
    'fluid.interaction': {'zh-Hant':'互動 ≥40','zh-Hans':'交互 ≥40',ja:'操作 ≥40',ko:'입력 ≥40',en:'Events ≥40'},
    'fluid.slow-frame': {'zh-Hant':'慢幀','zh-Hans':'慢帧',ja:'遅いフレーム',ko:'느린 프레임',en:'Slow frame'},
    'fluid.sources': {'zh-Hant':'最近耗時來源','zh-Hans':'近期耗时来源',ja:'最近の遅延要因',ko:'최근 지연 원인',en:'Recent delays'},
    'fluid.report': {'zh-Hant':'複製診斷','zh-Hans':'复制诊断',ja:'診断をコピー',ko:'진단 복사',en:'Copy diagnostics'},
    'fluid.explain': {'zh-Hant':'列出最近 8 筆達 50 ms 的事件。@ 是最耗時腳本的字元位置，括號內為該腳本耗時。只保留本次工作階段的數據。','zh-Hans':'列出最近 8 条达到 50 ms 的事件。@ 是最耗时脚本的字符位置，括号内为该脚本耗时。只保留本次会话的数据。',ja:'50 ms 以上の直近 8 件。@ は最長スクリプトの文字位置、括弧内は処理時間です。このセッション内でのみ保持します。',ko:'50 ms 이상인 최근 8건입니다. @는 가장 오래 걸린 스크립트의 문자 위치이며 괄호 안은 실행 시간입니다. 이 세션에서만 보관합니다.',en:'Last 8 events of at least 50 ms. @ marks the character offset of the longest script, with its duration in parentheses. Kept only for this session.'},
    'fluid.empty': {'zh-Hant': '尚無樣本', 'zh-Hans': '暂无样本', 'ja': 'データなし', 'ko': '샘플 없음', 'en': 'No samples yet'},
    'fluid.copy': {'zh-Hant': '複製配置', 'zh-Hans': '复制配置', 'ja': '設定をコピー', 'ko': '설정 복사', 'en': 'Copy settings'},
    'fluid.copied': {'zh-Hant': '已複製', 'zh-Hans': '已复制', 'ja': 'コピー済み', 'ko': '복사됨', 'en': 'Copied'},
    'fluid.copyfail': {'zh-Hant': '無法存取剪貼簿', 'zh-Hans': '无法访问剪贴板', 'ja': 'コピーできません', 'ko': '복사할 수 없습니다', 'en': 'Clipboard unavailable'},
    'set.cat.look':       { 'zh-Hant': '外觀與主題', 'zh-Hans': '外观与主题', ja: '外観とテーマ', ko: '화면과 테마', en: 'Appearance & Themes' },
    'set.cat.look.s':     { 'zh-Hant': '介面工作室、系統配色、裝扮、動效', 'zh-Hans': '界面工作室、系统配色、装扮、动效', ja: '工房、システムカラー、着せ替え、動き', ko: '스튜디오, 시스템 색상, 꾸미기, 모션', en: 'Studio, colors, dress-up, motion' },
    'set.cat.notify':     { 'zh-Hant': '通知與聲音', 'zh-Hans': '通知与声音', ja: '通知とサウンド', ko: '알림과 소리', en: 'Notifications & Sound' },
    'set.cat.notify.s':   { 'zh-Hant': '訊息通知、通知預覽、深夜勿擾、鈴聲', 'zh-Hans': '消息通知、通知预览、深夜勿扰、铃声', ja: 'メッセージ通知、おやすみ、着信音', ko: '메시지 알림, 방해 금지, 벨소리', en: 'Alerts, quiet hours, ringtone' },
    'set.cat.companion':  { 'zh-Hant': '陪伴與聊天', 'zh-Hans': '陪伴与聊天', ja: 'つながりとチャット', ko: '함께하기와 채팅', en: 'Companions & Chat' },
    'set.cat.companion.s': { 'zh-Hant': '誰可以主動找你、回覆長度、用語、黑名單', 'zh-Hans': '谁可以主动找你、回复长度、用语、黑名单', ja: '自分から連絡してくる相手、返信の長さ、言葉づかい、ブロック', ko: '먼저 연락할 수 있는 캐릭터, 답장 길이, 말투, 차단 목록', en: 'Who can reach out, reply length, wording, blocklist' },
    'set.cat.account':    { 'zh-Hant': '帳號與錢包', 'zh-Hans': '账号与钱包', ja: 'アカウントとウォレット', ko: '계정과 지갑', en: 'Account & Wallet' },
    'set.cat.account.s':  { 'zh-Hant': '帳號與身分、雲端存檔、會員、語言', 'zh-Hans': '账号与身分、云端存档、会员、语言', ja: 'ID、クラウドセーブ、会員、言語', ko: '프로필, 클라우드 저장, 언어', en: 'Identities, cloud save, language' },
    'set.cat.service':    { 'zh-Hant': '連線與服務', 'zh-Hans': '连线与服务', ja: '接続とサービス', ko: '연결과 서비스', en: 'Connections & Services' },
    'set.cat.service.s':  { 'zh-Hant': 'AI 服務、外部服務、網易雲、診斷', 'zh-Hans': 'AI 服务、外部服务、网易云、诊断', ja: 'AI、外部サービス、NetEase、診断', ko: 'AI, 외부 서비스, 넷이즈, 진단', en: 'AI, external services, diagnostics' },
    'set.cat.device':     { 'zh-Hant': '這台裝置與資料', 'zh-Hans': '这台设备与数据', ja: 'この端末とデータ', ko: '이 기기와 데이터', en: 'This Device & Data' },
    'set.cat.device.s':   { 'zh-Hant': '加入主畫面、這台手機、備份與還原', 'zh-Hans': '添加到主屏幕、这台手机、备份与还原', ja: 'ホーム画面、この端末、バックアップ', ko: '홈 화면, 이 기기, 백업과 복원', en: 'Home Screen, device, backup' },
    'set.cat.help':       { 'zh-Hant': '幫助與關於', 'zh-Hans': '帮助与关于', ja: 'ヘルプと情報', ko: '도움말과 정보', en: 'Help & About' },
    'set.cat.help.s':     { 'zh-Hant': '問題回報、公告與更新、關於與安全', 'zh-Hans': '问题反馈、公告与更新、关于与安全', ja: '不具合の報告、お知らせ、情報', ko: '문제 신고, 공지, 정보와 보안', en: 'Report a problem, news, about' },
    'set.search.ph':      { 'zh-Hant': '搜尋設定，例如：勿擾、鍵盤、備份', 'zh-Hans': '搜索设置，例如：勿扰、键盘、备份', ja: '設定を検索（おやすみ、バックアップ…）', ko: '설정 검색 (예: 방해 금지, 백업)', en: 'Search, e.g. quiet hours or backup' },
    'set.search.clear':   { 'zh-Hant': '清除搜尋', 'zh-Hans': '清除搜索', ja: '検索をクリア', ko: '검색 지우기', en: 'Clear search' },
    'set.search.q':       { 'zh-Hant': '搜尋「{q}」', 'zh-Hans': '搜索「{q}」', ja: '「{q}」の検索結果', ko: '「{q}」 검색 결과', en: 'Results for “{q}”' },
    'set.all':            { 'zh-Hant': '全部設定', 'zh-Hans': '全部设置', ja: 'すべての設定', ko: '전체 설정', en: 'All settings' },
    'set.none':           { 'zh-Hant': '找不到符合的設定，換個說法試試看', 'zh-Hans': '找不到符合的设置，换个说法试试看', ja: '見つかりませんでした。別の言葉で試してください', ko: '맞는 설정이 없어요. 다른 말로 찾아보세요', en: 'No matching settings. Try different words' },
    'set.home':           { 'zh-Hant': '回主畫面', 'zh-Hans': '回主画面', ja: 'ホームに戻る', ko: '홈으로', en: 'Back to Home' },
    'set.saved':          { 'zh-Hant': '已自動儲存', 'zh-Hans': '已自动保存', ja: '自動で保存しました', ko: '자동 저장됨', en: 'Saved' },
    'set.st.title':       { 'zh-Hant': '介面工作室', 'zh-Hans': '界面工作室', ja: 'インターフェース工房', ko: '인터페이스 스튜디오', en: 'Interface Studio' },
    'set.st.desc':        { 'zh-Hant': '外觀都在這裡調整：配色、桌布、字體、圖示、鍵盤、聊天室', 'zh-Hans': '外观都在这里调整：配色、壁纸、字体、图标、键盘、聊天室', ja: '見た目はここでまとめて調整：配色、壁紙、フォント、アイコン、キーボード、チャット', ko: '화면은 모두 여기서: 색상, 배경화면, 글꼴, 아이콘, 키보드, 채팅방', en: 'Everything about the look: colors, wallpaper, fonts, icons, keyboard, chats' },
    'set.st.color':       { 'zh-Hant': '配色', 'zh-Hans': '配色', ja: '配色', ko: '색상', en: 'Colors' },
    'set.st.wall':        { 'zh-Hant': '桌布', 'zh-Hans': '壁纸', ja: '壁紙', ko: '배경화면', en: 'Wallpaper' },
    'set.st.font':        { 'zh-Hant': '字體', 'zh-Hans': '字体', ja: 'フォント', ko: '글꼴', en: 'Fonts' },
    'set.st.icons':       { 'zh-Hant': '圖示', 'zh-Hans': '图标', ja: 'アイコン', ko: '아이콘', en: 'Icons' },
    'set.st.kbd':         { 'zh-Hant': '鍵盤', 'zh-Hans': '键盘', ja: 'キーボード', ko: '키보드', en: 'Keyboard' },
    'set.st.chat':        { 'zh-Hant': '聊天室', 'zh-Hans': '聊天室', ja: 'チャット', ko: '채팅방', en: 'Chats' },
    'set.dress':          { 'zh-Hant': '裝扮空間', 'zh-Hans': '装扮空间', ja: '着せ替えルーム', ko: '꾸미기 공간', en: 'Dress-up' },
    'set.dress.sub':      { 'zh-Hant': '頭像框、聊天氣泡、主頁背景', 'zh-Hans': '头像框、聊天气泡、主页背景', ja: 'アイコン枠、吹き出し、プロフィール背景', ko: '프로필 테두리, 말풍선, 홈 배경', en: 'Avatar frames, chat bubbles, profile backgrounds' },
    'set.low':            { 'zh-Hant': '流暢優先', 'zh-Hans': '流畅优先', ja: 'なめらか優先', ko: '부드러움 우선', en: 'Smoothness first' },
    'set.low.sub':        { 'zh-Hant': '靜態背景、3D 省力畫質，動畫少一點', 'zh-Hans': '静态背景、3D 省力画质，动画少一点', ja: '背景を静止画に、3D は軽めの画質、アニメーションは控えめ', ko: '정지 배경, 가벼운 3D 화질, 애니메이션 줄이기', en: 'Still backgrounds, lighter 3D, fewer animations' },
    'set.low.t.on':       { 'zh-Hant': '流暢優先開啟 · 背景改靜態、3D 降一階', 'zh-Hans': '流畅优先开启 · 背景改静态、3D 降一阶', ja: 'なめらか優先をオンにしました', ko: '부드러움 우선을 켰어요', en: 'Smoothness first is on' },
    'set.low.t.off':      { 'zh-Hant': '流暢優先關閉', 'zh-Hans': '流畅优先关闭', ja: 'なめらか優先をオフにしました', ko: '부드러움 우선을 껐어요', en: 'Smoothness first is off' },
    'set.notify':         { 'zh-Hant': '訊息通知', 'zh-Hans': '消息通知', ja: 'メッセージ通知', ko: '메시지 알림', en: 'Message alerts' },
    'set.notify.on':      { 'zh-Hant': 'TA 主動傳訊息或打來時通知你', 'zh-Hans': 'TA 主动发消息或打来时通知你', ja: '相手からメッセージや着信があると通知します', ko: '상대가 먼저 메시지나 전화를 하면 알려 줘요', en: 'Get notified when they message or call you' },
    'set.notify.off':     { 'zh-Hant': '已關閉，TA 主動傳訊息或打來都不通知', 'zh-Hans': '已关闭，TA 主动发消息或打来都不通知', ja: 'オフ：メッセージも着信も通知しません', ko: '꺼짐: 메시지와 전화 모두 알리지 않아요', en: 'Off: no alerts for their messages or calls' },
    'set.notify.ios':     { 'zh-Hant': 'iPhone 要先「加入主畫面」才收得到', 'zh-Hans': 'iPhone 要先“添加到主屏幕”才收得到', ja: 'iPhone では「ホーム画面に追加」すると届きます', ko: 'iPhone은 먼저 「홈 화면에 추가」해야 받을 수 있어요', en: 'On iPhone, add to Home Screen first to get alerts' },
    'set.notify.t.on':    { 'zh-Hant': '訊息通知已開啟', 'zh-Hans': '消息通知已开启', ja: 'メッセージ通知をオンにしました', ko: '메시지 알림을 켰어요', en: 'Message alerts on' },
    'set.notify.t.off':   { 'zh-Hant': '訊息通知已關閉', 'zh-Hans': '消息通知已关闭', ja: 'メッセージ通知をオフにしました', ko: '메시지 알림을 껐어요', en: 'Message alerts off' },
    'set.preview':        { 'zh-Hant': '通知預覽', 'zh-Hans': '通知预览', ja: '通知のプレビュー', ko: '알림 미리보기', en: 'Notification preview' },
    'set.preview.full':   { 'zh-Hant': '通知會顯示訊息內容', 'zh-Hans': '通知会显示消息内容', ja: '通知にメッセージの内容を表示します', ko: '알림에 메시지 내용을 보여 줘요', en: 'Alerts show the message' },
    'set.preview.name':   { 'zh-Hant': '通知只顯示是誰傳來的', 'zh-Hans': '通知只显示是谁发来的', ja: '通知には送り主だけを表示します', ko: '알림에 보낸 사람만 보여 줘요', en: 'Alerts show only who sent it' },
    'set.preview.c.full': { 'zh-Hant': '顯示內容', 'zh-Hans': '显示内容', ja: '内容を表示', ko: '내용 표시', en: 'Show message' },
    'set.preview.c.name': { 'zh-Hant': '只顯示名字', 'zh-Hans': '只显示名字', ja: '名前だけ', ko: '이름만', en: 'Name only' },
    'set.dnd':            { 'zh-Hant': '深夜勿擾', 'zh-Hans': '深夜勿扰', ja: 'おやすみモード', ko: '방해 금지', en: 'Quiet hours' },
    'set.dnd.on':         { 'zh-Hant': '夜裡不主動找你，叫醒電話照響', 'zh-Hans': '夜里不主动找你，叫醒电话照响', ja: '夜は話しかけません。モーニングコールは鳴ります', ko: '밤에는 먼저 연락하지 않아요. 모닝콜은 울려요', en: 'No messages at night; wake-up calls still ring' },
    'set.dnd.off':        { 'zh-Hant': '已關閉，半夜也會通知', 'zh-Hans': '已关闭，半夜也会通知', ja: 'オフ：夜中も通知します', ko: '꺼짐: 한밤중에도 알려요', en: 'Off: alerts any time of night' },
    'set.dnd.range':      { 'zh-Hant': '勿擾時段', 'zh-Hans': '勿扰时段', ja: 'おやすみの時間', ko: '방해 금지 시간', en: 'Quiet hours' },
    'set.dnd.edit':       { 'zh-Hant': '修改勿擾時段', 'zh-Hans': '修改勿扰时段', ja: 'おやすみの時間を変更', ko: '방해 금지 시간 바꾸기', en: 'Change quiet hours' },
    'set.dnd.t.on':       { 'zh-Hant': '深夜勿擾：{r}', 'zh-Hans': '深夜勿扰：{r}', ja: 'おやすみモード：{r}', ko: '방해 금지: {r}', en: 'Quiet hours: {r}' },
    'set.dnd.t.off':      { 'zh-Hant': '深夜勿擾已關閉', 'zh-Hans': '深夜勿扰已关闭', ja: 'おやすみモードをオフにしました', ko: '방해 금지를 껐어요', en: 'Quiet hours off' },
    'set.ring':           { 'zh-Hant': '來電鈴聲', 'zh-Hans': '来电铃声', ja: '着信音', ko: '벨소리', en: 'Ringtone' },
    'set.ring.sub':       { 'zh-Hant': 'TA 打來時響的聲音', 'zh-Hans': 'TA 打来时响的声音', ja: '相手から電話が来たときの音', ko: '상대가 전화할 때 울리는 소리', en: 'What plays when they call' },
    'set.ring.change':    { 'zh-Hant': '更換', 'zh-Hans': '更换', ja: '変更', ko: '바꾸기', en: 'Change' },
    'set.sound':          { 'zh-Hant': '聲音與通話', 'zh-Hans': '声音与通话', ja: '声と通話', ko: '목소리와 통화', en: 'Voice & Calls' },
    'set.sound.sub':      { 'zh-Hant': '每位角色的聲音、通話、鈴聲、唱歌', 'zh-Hans': '每位角色的声音、通话、铃声、唱歌', ja: 'キャラクターの声、通話、着信音、歌', ko: '캐릭터 목소리, 통화, 벨소리, 노래', en: 'Character voices, calls, ringtones, singing' },
    'set.ost':            { 'zh-Hant': 'App 配樂', 'zh-Hans': 'App 配乐', ja: 'アプリの BGM', ko: '앱 배경음악', en: 'App music' },
    'set.ost.sub':        { 'zh-Hant': '每個 App 打開時的 OST：試聽、換歌、音量', 'zh-Hans': '每个 App 打开时的 OST：试听、换歌、音量', ja: 'アプリを開いたときの曲：試聴、曲の変更、音量', ko: '앱을 열 때 나오는 음악: 미리 듣기, 곡 변경, 볼륨', en: 'Theme music for each app: preview, swap, volume' },
    'set.widgets':        { 'zh-Hant': '桌面小組件', 'zh-Hans': '桌面小组件', ja: 'ホームのウィジェット', ko: '홈 화면 위젯', en: 'Home widgets' },
    'set.widgets.sub':    { 'zh-Hant': '把 TA 的近況放到主畫面', 'zh-Hans': '把 TA 的近况放到主画面', ja: '相手の近況をホーム画面に', ko: '상대의 근황을 홈 화면에', en: 'Put their latest news on your Home Screen' },
    'set.widgets.n':      { 'zh-Hant': '已放 {n} 個：把 TA 的近況放到主畫面', 'zh-Hans': '已放 {n} 个：把 TA 的近况放到主画面', ja: '{n} 個配置中：相手の近況をホーム画面に', ko: '{n}개 배치됨: 상대의 근황을 홈 화면에', en: '{n} on Home: their latest news at a glance' },
    'set.todo':           { 'zh-Hant': '待辦與行事曆', 'zh-Hans': '待办与日程', ja: 'やることとカレンダー', ko: '할 일과 캘린더', en: 'To-dos & Calendar' },
    'set.todo.sub':       { 'zh-Hant': '{a} 件待辦，本週 {b} 個安排', 'zh-Hans': '{a} 件待办，本周 {b} 个安排', ja: 'やること {a} 件、今週の予定 {b} 件', ko: '할 일 {a}개, 이번 주 일정 {b}개', en: '{a} to-dos, {b} plans this week' },
    'set.priv':           { 'zh-Hant': '角色之間會私下聊天', 'zh-Hans': '角色之间会私下聊天', ja: 'キャラクター同士の内緒話', ko: '캐릭터끼리 몰래 대화', en: 'Characters chat privately' },
    'set.priv.sub':       { 'zh-Hant': '會出現在 TA 手機的聊天記錄裡；關掉可以省 AI 用量', 'zh-Hans': '会出现在 TA 手机的聊天记录里；关掉可以省 AI 用量', ja: '相手のスマホの履歴に残ります。オフにすると AI の使用量を節約', ko: '상대 폰의 대화 기록에 남아요. 끄면 AI 사용량이 줄어요', en: 'Shows up in their phone’s chat history; turn off to save AI usage' },
    'set.priv.t.on':      { 'zh-Hant': '他們又會私下聊天了', 'zh-Hans': '他们又会私下聊天了', ja: 'また内緒話をするようになりました', ko: '다시 몰래 대화해요', en: 'They’ll chat privately again' },
    'set.priv.t.off':     { 'zh-Hant': '已關閉 · 可以省一點 AI 用量', 'zh-Hans': '已关闭 · 可以省一点 AI 用量', ja: 'オフにしました。AI の使用量を少し節約できます', ko: '껐어요. AI 사용량을 조금 아낄 수 있어요', en: 'Off: saves a little AI usage' },
    'set.speech':         { 'zh-Hant': '用語風格', 'zh-Hans': '用语风格', ja: '言葉づかい', ko: '말투', en: 'Wording style' },
    'set.speech.sub':     { 'zh-Hant': 'TA 們用哪種說法', 'zh-Hans': 'TA 们用哪种说法', ja: 'どんな言い回しで話すか', ko: '어떤 말투로 말할지', en: 'How they phrase things' },
    'set.ai':             { 'zh-Hant': 'AI 服務', 'zh-Hans': 'AI 服务', ja: 'AI サービス', ko: 'AI 서비스', en: 'AI service' },
    'set.ai.cur':         { 'zh-Hant': '目前：{n}', 'zh-Hans': '目前：{n}', ja: '現在：{n}', ko: '현재: {n}', en: 'Now: {n}' },
    'set.ai.demo':        { 'zh-Hant': '目前：離線示範', 'zh-Hans': '目前：离线示范', ja: '現在：オフラインのデモ', ko: '현재: 오프라인 데모', en: 'Now: offline demo' },
    'set.mcp':            { 'zh-Hant': '萬物互聯（MCP）', 'zh-Hans': '万物互联（MCP）', ja: '万物互聯（MCP）', ko: '만물 연결 (MCP)', en: 'Connect (MCP)' },
    'set.mcp.sub':        { 'zh-Hant': '在萬物互聯管理；已接上 {n} 個服務', 'zh-Hans': '在万物互联管理；已接上 {n} 个服务', ja: '「万物互聯」で管理・接続中 {n} 件', ko: '만물 연결에서 관리 · 연결됨 {n}개', en: 'Managed in Connect · {n} connected' },
    'set.mcp.sub0':       { 'zh-Hant': '在萬物互聯接上 MCP 服務，TA 就能用它的工具', 'zh-Hans': '在万物互联接上 MCP 服务，TA 就能用它的工具', ja: '「万物互聯」で MCP サービスをつなぐと、TA がそのツールを使えます', ko: '만물 연결에서 MCP 서비스를 연결하면 TA가 그 도구를 쓸 수 있어요', en: 'Connect MCP services in Connect so TA can use their tools' },
    'set.diag':           { 'zh-Hant': '連線診斷', 'zh-Hans': '连线诊断', ja: '接続診断', ko: '연결 진단', en: 'Connection check' },
    'set.diag.sub':       { 'zh-Hant': '測試連線、錯誤代碼、排程', 'zh-Hans': '测试连线、错误代码、排程', ja: '接続テスト、エラーコード、スケジュール', ko: '연결 테스트, 오류 코드, 예약 작업', en: 'Test the connection, error codes, schedules' },
    'set.backup':         { 'zh-Hant': '備份到檔案', 'zh-Hans': '备份到文件', ja: 'ファイルにバックアップ', ko: '파일로 백업', en: 'Back up to a file' },
    'set.backup.sub':     { 'zh-Hant': '資料只存在這個瀏覽器，記得定期備份', 'zh-Hans': '数据只存在这个浏览器，记得定期备份', ja: 'データはこのブラウザにだけあります。こまめにバックアップを', ko: '데이터는 이 브라우저에만 있어요. 자주 백업하세요', en: 'Your data lives only in this browser; back up regularly' },
    'set.backup.done':    { 'zh-Hant': '剛剛備份過；資料只存在這個瀏覽器，記得定期備份', 'zh-Hans': '刚刚备份过；数据只存在这个浏览器，记得定期备份', ja: 'さきほどバックアップしました。こまめに続けてください', ko: '방금 백업했어요. 자주 백업하세요', en: 'Backed up just now; keep doing it regularly' },
    'set.restore':        { 'zh-Hant': '從備份還原', 'zh-Hans': '从备份还原', ja: 'バックアップから復元', ko: '백업에서 복원', en: 'Restore from backup' },
    'set.restore.sub':    { 'zh-Hant': '換手機、換瀏覽器時用', 'zh-Hans': '换手机、换浏览器时用', ja: '機種変更やブラウザを変えるときに', ko: '폰이나 브라우저를 바꿀 때', en: 'For a new phone or browser' },
    'set.about':          { 'zh-Hant': '關於與安全', 'zh-Hans': '关于与安全', ja: '情報とセキュリティ', ko: '정보와 보안', en: 'About & Safety' },
    'set.about.sub':      { 'zh-Hant': '版本、隱私、開源授權', 'zh-Hans': '版本、隐私、开源许可', ja: 'バージョン、プライバシー、オープンソースライセンス', ko: '버전, 개인정보, 오픈소스 라이선스', en: 'Version, privacy, open-source licenses' },
    'set.wipe':           { 'zh-Hant': '清除全部資料', 'zh-Hans': '清除全部数据', ja: 'すべてのデータを消去', ko: '모든 데이터 지우기', en: 'Erase all data' },
    'set.wipe.a':         { 'zh-Hant': '所有角色、聊天記錄、回憶、日記、設定都會刪掉，回到剛安裝的樣子，', 'zh-Hans': '所有角色、聊天记录、回忆、日记、设置都会删掉，回到刚安装的样子，', ja: 'キャラクター・チャット履歴・思い出・日記・設定がすべて消え、インストール直後の状態に戻ります。', ko: '모든 캐릭터, 대화 기록, 추억, 일기, 설정이 지워지고 처음 설치한 상태로 돌아가요. ', en: 'Every character, chat, memory, diary and setting is deleted and the app goes back to a fresh install. ' },
    'set.wipe.b':         { 'zh-Hant': '無法復原', 'zh-Hans': '无法恢复', ja: '元に戻せません', ko: '되돌릴 수 없어요', en: 'This can’t be undone' },
    'set.wipe.c':         { 'zh-Hant': '。建議先用上面的「備份到檔案」留一份。', 'zh-Hans': '。建议先用上面的“备份到文件”留一份。', ja: '。先に「ファイルにバックアップ」で保存しておきましょう。', ko: '. 먼저 「파일로 백업」으로 한 부 남겨 두세요.', en: '. Use “Back up to a file” first to keep a copy.' },
    'set.wipe.hold':      { 'zh-Hant': '按住 2 秒，清除這個瀏覽器裡的全部資料', 'zh-Hans': '按住 2 秒，清除这个浏览器里的全部数据', ja: '2 秒長押しで、このブラウザのデータをすべて消去', ko: '2초 길게 눌러 이 브라우저의 데이터를 모두 지우기', en: 'Hold for 2 seconds to erase everything in this browser' },
    'set.wipe.holding':   { 'zh-Hant': '繼續按住⋯', 'zh-Hans': '继续按住⋯', ja: 'そのまま押し続けて…', ko: '계속 누르고 있어요…', en: 'Keep holding…' },
    'set.version':        { 'zh-Hant': '版本', 'zh-Hans': '版本', ja: 'バージョン', ko: '버전', en: 'Version' },
    'clock.hint.l':       { 'zh-Hant': '拖曳刻度撥動時間', 'zh-Hans': '拖动刻度拨动时间', ja: '目盛りをドラッグ', ko: '눈금을 드래그', en: 'drag the scale' },
    'clock.hint.r':       { 'zh-Hant': '點懷錶打開', 'zh-Hans': '点怀表打开', ja: '懐中時計をタップ', ko: '회중시계를 눌러요', en: 'tap the watch' },
    'clock.photo.change': { 'zh-Hant': '換一張', 'zh-Hans': '换一张', ja: '入れ替える', ko: '바꾸기', en: 'Replace' },
    'clock.photo.remove': { 'zh-Hant': '拿掉', 'zh-Hans': '拿掉', ja: '外す', ko: '빼기', en: 'Remove' },
    'clock.photo.close':  { 'zh-Hant': '收起來', 'zh-Hans': '收起来', ja: '閉じる', ko: '닫기', en: 'Close' },
    'clock.photo.full':   { 'zh-Hant': '這台裝置的空間不夠存這張照片', 'zh-Hans': '这台设备的空间不够存这张照片', ja: 'この端末の空き容量が足りず保存できません', ko: '기기 저장 공간이 부족해 저장할 수 없어요', en: 'Not enough space on this device to keep that photo' },
    'clock.photo.bad':    { 'zh-Hant': '這張照片打不開', 'zh-Hans': '这张照片打不开', ja: 'この写真を開けません', ko: '이 사진을 열 수 없어요', en: 'That photo could not be opened' },
    'clock.shop':         { 'zh-Hant': '時鐘設計工坊', 'zh-Hans': '时钟设计工坊', ja: '時計デザイン工房', ko: '시계 디자인 공방', en: 'Clock Atelier' },
    'clock.d3':           { 'zh-Hant': '立體時鐘', 'zh-Hans': '立体时钟', ja: '立体時計', ko: '입체 시계', en: '3D Clocks' },
    'clock.d3.sub':       { 'zh-Hant': '每款主題是一只不同的立體鐘；關掉改用平面版，比較省電', 'zh-Hans': '每款主题是一只不同的立体钟；关掉改用平面版，比较省电', ja: 'テーマごとに違う立体時計。オフにすると省電力の平面版になります', ko: '테마마다 다른 입체 시계예요. 끄면 전력을 덜 쓰는 평면 버전으로 바뀌어요', en: 'Each theme is its own 3D clock; turn off for a flat, lighter version' },
    'clock.scene':        { 'zh-Hant': '時段光影', 'zh-Hans': '时段光影', ja: '時間帯の光', ko: '시간대의 빛', en: 'Light of the Hour' },
    'clock.scene.sub':    { 'zh-Hant': '清晨、午後、黃昏、夜色——鐘盤的光跟著時間變', 'zh-Hans': '清晨、午后、黄昏、夜色——钟盘的光跟着时间变', ja: '朝・午後・夕暮れ・夜——文字盤の光が時間とともに変わります', ko: '아침, 오후, 황혼, 밤—시간에 따라 다이얼의 빛이 달라져요', en: 'Dawn, afternoon, dusk, night: the dial’s light follows the time' },
    'clock.th.liquid':    { 'zh-Hant': '液態時序', 'zh-Hans': '液态时序', ja: 'リキッドタイム', ko: '리퀴드 타임', en: 'Liquid Time' },
    'clock.th.clockwork': { 'zh-Hant': '古董機芯', 'zh-Hans': '古董机芯', ja: 'アンティーク機構', ko: '앤티크 무브먼트', en: 'Clockwork' },
    'clock.th.yesterday': { 'zh-Hant': '昨日時間', 'zh-Hans': '昨日时间', ja: '昨日の時間', ko: '어제의 시간', en: 'Yesterday' },
    'clock.th.neon':      { 'zh-Hant': '霓虹時域', 'zh-Hans': '霓虹时域', ja: 'ネオンタイム', ko: '네온 타임', en: 'Neon Time' },
    'clock.th.ocean':     { 'zh-Hant': '深海時鐘', 'zh-Hans': '深海时钟', ja: '深海の時計', ko: '심해의 시계', en: 'Ocean Time' },
    'clock.th.rose':      { 'zh-Hant': '薔薇夜宴', 'zh-Hans': '蔷薇夜宴', ja: '薔薇の夜会', ko: '장미의 야회', en: 'Rose Nocturne' },
    'clock.back':         { 'zh-Hant': '回到現在', 'zh-Hans': '回到现在', ja: '現在に戻る', ko: '지금으로', en: 'Back to now' },
    'clock.alarm':        { 'zh-Hant': '鬧鐘', 'zh-Hans': '闹钟', ja: 'アラーム', ko: '알람', en: 'Alarm' },
    'clock.alarm.by':     { 'zh-Hant': '{who} 會在這時候叫你', 'zh-Hans': '{who} 会在这时候叫你', ja: '{who} がこの時間に呼びに来ます', ko: '{who} 님이 이 시간에 깨워 줄 거예요', en: '{who} will call you then' },
    'clock.fav':          { 'zh-Hant': '收藏', 'zh-Hans': '收藏', ja: 'お気に入り', ko: '즐겨찾기', en: 'Saved' },
    'roster.title':       { 'zh-Hant': '角色模板', 'zh-Hans': '角色模板', ja: 'キャラクターテンプレート', ko: '캐릭터 템플릿', en: 'Character Templates' },
    'roster.tab.basic':   { 'zh-Hant': '基本模板', 'zh-Hans': '基本模板', ja: '基本テンプレート', ko: '기본 템플릿', en: 'Basics' },
    'roster.tab.women':   { 'zh-Hant': '女性角色庫', 'zh-Hans': '女性角色库', ja: '女性キャラクター', ko: '여성 캐릭터', en: 'Women' },
    'roster.tab.men':     { 'zh-Hant': '男性角色庫', 'zh-Hans': '男性角色库', ja: '男性キャラクター', ko: '남성 캐릭터', en: 'Men' },
    'roster.note.basic':  { 'zh-Hant': '挑一個當起點，所有內容都可以再改。', 'zh-Hans': '挑一个当起点，所有内容都可以再改。', ja: 'ひとつ選んで出発点に。内容はあとから全部変えられます。', ko: '하나를 골라 시작하세요. 모든 내용은 나중에 바꿀 수 있어요.', en: 'Pick one as a starting point — everything can be edited later.' },
    'roster.note.lib':    { 'zh-Hant': '官方角色：每位都有自己的人格核心、外貌、聲線、生活作息、家人朋友與故事線。挑一位之後，所有內容都還能再改。', 'zh-Hans': '官方角色：每位都有自己的人格核心、外貌、声线、生活作息、家人朋友与故事线。挑一位之后，所有内容都还能再改。', ja: '公式キャラクター：それぞれに人格の核、外見、声、生活リズム、家族や友人、ストーリーがあります。選んだあとも全部編集できます。', ko: '공식 캐릭터: 각자 고유한 성격, 외모, 목소리, 생활 패턴, 가족과 친구, 스토리가 있어요. 고른 뒤에도 모두 수정할 수 있어요.', en: 'Official characters: each has their own core personality, look, voice, daily routine, family, friends and storyline. You can still edit everything after picking.' },
    'roster.use':         { 'zh-Hant': '用這位角色', 'zh-Hans': '用这位角色', ja: 'このキャラクターを使う', ko: '이 캐릭터 사용', en: 'Use this character' },
    'roster.loaded':      { 'zh-Hant': '已帶入角色設定，可以再改，最後按建立', 'zh-Hans': '已带入角色设定，可以再改，最后按建立', ja: '設定を読み込みました。編集してから「作成」を押してください', ko: '캐릭터 설정을 불러왔어요. 수정한 뒤 만들기를 누르세요', en: 'Character loaded — edit anything, then tap Create' },
    'lib.title':           { 'zh-Hant': '角色庫', 'zh-Hans': '角色库', ja: 'キャラクターライブラリ', ko: '캐릭터 라이브러리', en: 'Character Library' },
    'lib.open':            { 'zh-Hant': '打開角色庫', 'zh-Hans': '打开角色库', ja: 'ライブラリを開く', ko: '라이브러리 열기', en: 'Open library' },
    'lib.back':            { 'zh-Hant': '返回', 'zh-Hans': '返回', ja: '戻る', ko: '뒤로', en: 'Back' },
    'lib.create':          { 'zh-Hant': '建立角色', 'zh-Hans': '创建角色', ja: 'キャラを作成', ko: '캐릭터 만들기', en: 'Create character' },
    'lib.search':          { 'zh-Hant': '搜尋名字、職業、簡介', 'zh-Hans': '搜索名字、职业、简介', ja: '名前・職業・紹介で検索', ko: '이름·직업·소개 검색', en: 'Search name, job, intro' },
    'lib.tab.all':         { 'zh-Hant': '探索', 'zh-Hans': '探索', ja: '見つける', ko: '둘러보기', en: 'Explore' },
    'lib.tab.mine':        { 'zh-Hant': '我放上的', 'zh-Hans': '我发布的', ja: '公開したキャラ', ko: '내가 올린 캐릭터', en: 'My uploads' },
    'lib.loading':         { 'zh-Hant': '載入中', 'zh-Hans': '加载中', ja: '読み込み中', ko: '불러오는 중', en: 'Loading' },
    'lib.age.unit':        { 'zh-Hant': ' 歲', 'zh-Hans': ' 岁', ja: '歳', ko: '세', en: ' y/o' },
    'lib.anon':            { 'zh-Hant': '匿名玩家', 'zh-Hans': '匿名玩家', ja: '匿名プレイヤー', ko: '익명 플레이어', en: 'Anonymous player' },
    'lib.by':              { 'zh-Hant': '來自 {a}', 'zh-Hans': '来自 {a}', ja: '{a} さんより', ko: '{a} 님의 캐릭터', en: 'By {a}' },
    'lib.adds':            { 'zh-Hant': '加入 {n} 次', 'zh-Hans': '加入 {n} 次', ja: '{n} 回追加', ko: '{n}번 추가됨', en: 'Added {n} times' },
    'lib.card':            { 'zh-Hant': '資料卡', 'zh-Hans': '资料卡', ja: 'プロフィール', ko: '프로필', en: 'Profile' },
    'lib.intro':           { 'zh-Hant': '簡介', 'zh-Hans': '简介', ja: '紹介', ko: '소개', en: 'Intro' },
    'lib.look':            { 'zh-Hant': '外貌', 'zh-Hans': '外貌', ja: '外見', ko: '외모', en: 'Appearance' },
    'lib.talk':            { 'zh-Hant': '說話方式', 'zh-Hans': '说话方式', ja: '話し方', ko: '말투', en: 'How they talk' },
    'lib.background':      { 'zh-Hant': '背景', 'zh-Hans': '背景', ja: '経歴', ko: '배경', en: 'Background' },
    'lib.info':            { 'zh-Hant': '資訊', 'zh-Hans': '信息', ja: '情報', ko: '정보', en: 'Info' },
    'lib.romance':         { 'zh-Hant': '戀愛向（18+）', 'zh-Hans': '恋爱向（18+）', ja: '恋愛向け（18+）', ko: '연애 (18+)', en: 'Romance (18+)' },
    'lib.add':             { 'zh-Hant': '加入我的聊天', 'zh-Hans': '加入我的聊天', ja: 'チャットに追加', ko: '내 채팅에 추가', en: 'Add to my chats' },
    'lib.adding':          { 'zh-Hant': '加入中…', 'zh-Hans': '加入中…', ja: '追加中…', ko: '추가하는 중…', en: 'Adding…' },
    'lib.added':           { 'zh-Hant': '已加入，去跟 {n} 打個招呼吧', 'zh-Hans': '已加入，去跟 {n} 打个招呼吧', ja: '追加しました。{n} に挨拶してみよう', ko: '추가했어요. {n}에게 인사해 보세요', en: 'Added. Go say hi to {n}' },
    'lib.add.fail':        { 'zh-Hant': '沒有加入成功', 'zh-Hans': '没有加入成功', ja: '追加できませんでした', ko: '추가하지 못했어요', en: 'Could not add' },
    'lib.add.note':        { 'zh-Hant': '加入後會在你這邊建立一份 TA 的副本，你們的聊天和記憶只屬於你。', 'zh-Hans': '加入后会在你这边建立一份 TA 的副本，你们的聊天和记忆只属于你。', ja: '追加するとあなた専用のコピーが作られます。会話と記憶はあなただけのものです。', ko: '추가하면 나만의 사본이 만들어져요. 대화와 기억은 나만의 것이에요.', en: 'Adding makes your own copy. Your chats and memories stay yours.' },
    'lib.need.backend':    { 'zh-Hant': '要連上 WARMTH 的伺服器才能加入聊天（現在是示範模式）', 'zh-Hans': '要连上 WARMTH 的服务器才能加入聊天（现在是演示模式）', ja: 'チャットに追加するには WARMTH のサーバーへの接続が必要です（いまはデモモード）', ko: '채팅에 추가하려면 WARMTH 서버에 연결해야 해요 (지금은 데모 모드)', en: 'Connect to the WARMTH server to add chats (demo mode now)' },
    'lib.need.login':      { 'zh-Hant': '角色庫需要登入：登入之後才看得到其他玩家開放的角色，也才能放上自己的角色', 'zh-Hans': '角色库需要登录：登录之后才看得到其他玩家开放的角色，也才能发布自己的角色', ja: 'ライブラリにはログインが必要です', ko: '라이브러리는 로그인이 필요해요', en: 'The library needs you to sign in' },
    'lib.login.t':         { 'zh-Hant': '角色庫需要登入', 'zh-Hans': '角色库需要登录', ja: 'ログインが必要です', ko: '로그인이 필요해요', en: 'Sign in to use the library' },
    'lib.login.d':         { 'zh-Hant': '登入之後才看得到其他玩家開放的角色，也才能把自己的角色放上來。', 'zh-Hans': '登录之后才看得到其他玩家开放的角色，也才能把自己的角色发布上来。', ja: 'ログインすると、ほかのプレイヤーが公開したキャラを見たり、自分のキャラを公開したりできます。', ko: '로그인하면 다른 플레이어가 공개한 캐릭터를 보고 내 캐릭터도 올릴 수 있어요.', en: 'Sign in to see characters other players shared and to share your own.' },
    'lib.offline':         { 'zh-Hant': '角色庫尚未連線：連不上伺服器，等一下再試', 'zh-Hans': '角色库尚未连线：连不上服务器，等一下再试', ja: 'ライブラリに接続できません。しばらくしてからお試しください', ko: '라이브러리에 연결할 수 없어요. 잠시 후 다시 시도해 주세요', en: 'Library not connected. Cannot reach the server, try again later' },
    'lib.offline.t':       { 'zh-Hant': '角色庫尚未連線', 'zh-Hans': '角色库尚未连线', ja: '未接続', ko: '연결되지 않음', en: 'Not connected' },
    'lib.offline.d':       { 'zh-Hant': '連不上伺服器，等一下再試', 'zh-Hans': '连不上服务器，等一下再试', ja: 'サーバーに接続できません。しばらくしてからお試しください', ko: '서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요', en: 'Cannot reach the server, try again later' },
    'lib.not.ready':       { 'zh-Hant': '角色庫尚未開通：伺服器還沒建好角色庫的資料表', 'zh-Hans': '角色库尚未开通：服务器还没建好角色库的数据表', ja: 'ライブラリはまだ準備中です', ko: '라이브러리가 아직 준비 중이에요', en: 'The library is not set up on the server yet' },
    'lib.notready.t':      { 'zh-Hant': '角色庫尚未開通', 'zh-Hans': '角色库尚未开通', ja: '準備中', ko: '준비 중', en: 'Not available yet' },
    'lib.notready.d':      { 'zh-Hant': '伺服器還沒建好角色庫，開通之後這裡就會出現大家開放的角色。', 'zh-Hans': '服务器还没建好角色库，开通之后这里就会出现大家开放的角色。', ja: 'サーバー側の準備ができると、みんなが公開したキャラがここに並びます。', ko: '서버 준비가 끝나면 여기에 모두가 공개한 캐릭터가 표시돼요.', en: 'Once the server is set up, shared characters will appear here.' },
    'lib.err.t':           { 'zh-Hant': '讀不到角色庫', 'zh-Hans': '读不到角色库', ja: '読み込めませんでした', ko: '불러오지 못했어요', en: 'Could not load the library' },
    'lib.retry':           { 'zh-Hant': '再試一次', 'zh-Hans': '再试一次', ja: 'もう一度', ko: '다시 시도', en: 'Try again' },
    'lib.bad':             { 'zh-Hant': '資料不符合角色庫的規則（例如戀愛向角色要填滿 18 歲的年齡）', 'zh-Hans': '资料不符合角色库的规则（例如恋爱向角色要填满 18 岁的年龄）', ja: 'ライブラリのルールに合いません（恋愛向けキャラは 18 歳以上の年齢が必要です）', ko: '라이브러리 규칙에 맞지 않아요 (연애 캐릭터는 18세 이상이어야 해요)', en: 'Does not meet library rules (romance characters must be 18+)' },
    'lib.need.age':        { 'zh-Hant': '開放的角色要填年齡', 'zh-Hans': '开放的角色要填年龄', ja: '公開するキャラは年齢が必要です', ko: '공개 캐릭터는 나이를 입력해야 해요', en: 'Shared characters need an age' },
    'lib.need.name':       { 'zh-Hant': '角色要有名字', 'zh-Hans': '角色要有名字', ja: '名前が必要です', ko: '이름이 필요해요', en: 'The character needs a name' },
    'lib.minor.romance':   { 'zh-Hant': '未滿 18 歲的角色不能標成戀愛向', 'zh-Hans': '未满 18 岁的角色不能标成恋爱向', ja: '18 歳未満のキャラは恋愛向けにできません', ko: '18세 미만 캐릭터는 연애로 설정할 수 없어요', en: 'Characters under 18 cannot be marked as romance' },
    'lib.none':            { 'zh-Hant': '角色庫還是空的', 'zh-Hans': '角色库还是空的', ja: 'まだキャラがいません', ko: '아직 캐릭터가 없어요', en: 'The library is empty' },
    'lib.none.d':          { 'zh-Hant': '建立角色時選「開放」，就能當第一個放上來的人。', 'zh-Hans': '创建角色时选「开放」，就能当第一个发布的人。', ja: '作成時に「公開」を選ぶと、最初の一人になれます。', ko: '만들 때 「공개」를 고르면 첫 번째로 올릴 수 있어요.', en: 'Pick Public when creating a character to be the first.' },
    'lib.none.q':          { 'zh-Hant': '找不到符合的角色', 'zh-Hans': '找不到符合的角色', ja: '見つかりませんでした', ko: '찾는 캐릭터가 없어요', en: 'No matches' },
    'lib.none.q.d':        { 'zh-Hant': '換個關鍵字試試。', 'zh-Hans': '换个关键字试试。', ja: '別のキーワードで試してください。', ko: '다른 키워드로 검색해 보세요.', en: 'Try another keyword.' },
    'lib.mine.none':       { 'zh-Hant': '你還沒有開放的角色', 'zh-Hans': '你还没有开放的角色', ja: '公開中のキャラはありません', ko: '공개한 캐릭터가 없어요', en: 'You have not shared any characters' },
    'lib.mine.how':        { 'zh-Hant': '建立角色時選「開放」，TA 就會出現在這裡。', 'zh-Hans': '创建角色时选「开放」，TA 就会出现在这里。', ja: '作成時に「公開」を選ぶとここに表示されます。', ko: '만들 때 「공개」를 고르면 여기에 표시돼요.', en: 'Pick Public when creating a character and it shows up here.' },
    'lib.public':          { 'zh-Hant': '開放中', 'zh-Hans': '开放中', ja: '公開中', ko: '공개 중', en: 'Public' },
    'lib.private':         { 'zh-Hant': '已收回（私人）', 'zh-Hans': '已收回（私人）', ja: '非公開に戻しました', ko: '비공개로 전환됨', en: 'Private' },
    'lib.unpub':           { 'zh-Hant': '收回', 'zh-Hans': '收回', ja: '非公開にする', ko: '비공개로', en: 'Unshare' },
    'lib.repub':           { 'zh-Hant': '重新開放', 'zh-Hans': '重新开放', ja: '再公開', ko: '다시 공개', en: 'Share again' },
    'lib.del':             { 'zh-Hant': '刪除', 'zh-Hans': '删除', ja: '削除', ko: '삭제', en: 'Delete' },
    'lib.del.confirm':     { 'zh-Hant': '從角色庫刪除「{n}」？已經加入別人聊天的副本不受影響。', 'zh-Hans': '从角色库删除「{n}」？已经加入别人聊天的副本不受影响。', ja: 'ライブラリから「{n}」を削除しますか？すでに追加されたコピーには影響しません。', ko: '라이브러리에서 「{n}」을(를) 삭제할까요? 이미 추가된 사본에는 영향이 없어요.', en: 'Delete {n} from the library? Copies others already added are not affected.' },
    'lib.deleted':         { 'zh-Hant': '已刪除', 'zh-Hans': '已删除', ja: '削除しました', ko: '삭제했어요', en: 'Deleted' },
    'lib.saved':           { 'zh-Hant': '已更新', 'zh-Hans': '已更新', ja: '更新しました', ko: '업데이트했어요', en: 'Updated' },
    'lib.note':            { 'zh-Hant': '角色庫裡是玩家自己建立、選擇開放的角色。戀愛向的角色都滿 18 歲。', 'zh-Hans': '角色库里是玩家自己创建、选择开放的角色。恋爱向的角色都满 18 岁。', ja: 'ライブラリのキャラはプレイヤーが作成・公開したものです。恋愛向けキャラはすべて 18 歳以上です。', ko: '라이브러리의 캐릭터는 플레이어가 직접 만들어 공개한 캐릭터예요. 연애 캐릭터는 모두 18세 이상이에요.', en: 'Characters here were made and shared by players. Romance characters are all 18+.' },
    'chat.menu.fav':      { 'zh-Hant': '收藏', 'zh-Hans': '收藏', ja: 'お気に入り', ko: '즐겨찾기', en: 'Save' },
    'chat.menu.copy':     { 'zh-Hant': '複製', 'zh-Hans': '复制', ja: 'コピー', ko: '복사', en: 'Copy' },
    'chat.menu.copied':   { 'zh-Hant': '已複製', 'zh-Hans': '已复制', ja: 'コピーしました', ko: '복사했어요', en: 'Copied' },
    'chat.menu.faved':    { 'zh-Hant': '已收藏，在「收藏夾」可以看到', 'zh-Hans': '已收藏，在「收藏夹」可以看到', ja: 'お気に入りに保存しました', ko: '즐겨찾기에 저장했어요', en: 'Saved to Favorites' },
    'chat.menu.faved.dup':{ 'zh-Hant': '這則已經收藏過了', 'zh-Hans': '这条已经收藏过了', ja: 'すでに保存済みです', ko: '이미 저장된 메시지예요', en: 'Already saved' },
    'chat.menu.fav.wait': { 'zh-Hant': '收藏夾還沒載入，再試一次', 'zh-Hans': '收藏夹还没加载，再试一次', ja: '読み込み中です。もう一度お試しください', ko: '아직 불러오는 중이에요. 다시 시도해 주세요', en: 'Favorites not loaded yet, try again' },
    'fav.title':          { 'zh-Hant': '收藏夾', 'zh-Hans': '收藏夹', ja: 'お気に入り', ko: '즐겨찾기', en: 'Favorites' },
    'fav.months':         { 'zh-Hant': '按月份看', 'zh-Hans': '按月份看', ja: '月ごとに見る', ko: '월별로 보기', en: 'By month' },
    'fav.months.all':     { 'zh-Hant': '全部', 'zh-Hans': '全部', ja: 'すべて', ko: '전체', en: 'All' },
    'fav.count.unit':     { 'zh-Hant': '則', 'zh-Hans': '条', ja: '件', ko: '개', en: 'saved' },
    'fav.clear':          { 'zh-Hant': '清空', 'zh-Hans': '清空', ja: 'すべて削除', ko: '모두 지우기', en: 'Clear' },
    'fav.clear.confirm':  { 'zh-Hant': '清空收藏夾？這個動作無法復原。', 'zh-Hans': '清空收藏夹？这个动作无法撤销。', ja: 'お気に入りをすべて削除しますか？元に戻せません。', ko: '즐겨찾기를 모두 지울까요? 되돌릴 수 없어요.', en: 'Clear all favorites? This can’t be undone.' },
    'fav.empty.title':    { 'zh-Hant': '還沒有收藏', 'zh-Hans': '还没有收藏', ja: 'まだお気に入りがありません', ko: '아직 즐겨찾기가 없어요', en: 'Nothing saved yet' },
    'fav.empty.body':     { 'zh-Hant': '在聊天裡長按一則訊息，選「收藏」，它就會被收進這裡，之後可以慢慢回味。', 'zh-Hans': '在聊天里长按一条消息，选「收藏」，它就会被收进这里，之后可以慢慢回味。', ja: 'チャットでメッセージを長押しして「お気に入り」を選ぶと、ここに保存されます。', ko: '채팅에서 메시지를 길게 눌러 ‘즐겨찾기’를 선택하면 여기에 저장돼요.', en: 'Long-press a message in chat and choose “Save” to keep it here.' },
    'fav.all':            { 'zh-Hant': '全部', 'zh-Hans': '全部', ja: 'すべて', ko: '전체', en: 'All' },
    'fav.note.add':       { 'zh-Hant': '備註', 'zh-Hans': '备注', ja: 'メモ', ko: '메모', en: 'Note' },
    'fav.note.ph':        { 'zh-Hant': '為這句話留一行備註…', 'zh-Hans': '为这句话留一行备注…', ja: 'このひと言にメモを残す…', ko: '이 말에 메모를 남겨요…', en: 'Leave a note for this line…' },
    'fav.hint':           { 'zh-Hant': '點夾層抽出卡片　·　拖曳轉動　·　點背板開合', 'zh-Hans': '点夹层抽出卡片　·　拖动转动　·　点背板开合', ja: 'ポケットをタップでカード　·　ドラッグで回転　·　背板で開閉', ko: '칸을 눌러 카드 꺼내기　·　드래그로 회전　·　뒷판으로 여닫기', en: 'Tap a pocket for cards  ·  drag to turn  ·  tap the back to fold' },
    'fav.deck.hint':      { 'zh-Hant': '左右拖曳旋轉 · 點一下翻面', 'zh-Hans': '左右拖动旋转 · 点一下翻面', ja: '左右にドラッグで回転 · タップで裏返す', ko: '좌우로 드래그해 회전 · 탭하면 뒤집기', en: 'Drag to rotate · tap to flip' },
    'fav.time':           { 'zh-Hant': '時間', 'zh-Hans': '时间', ja: '日時', ko: '시간', en: 'When' },
    'fav.from':           { 'zh-Hant': '說這句話的人', 'zh-Hans': '说这句话的人', ja: 'この言葉の主', ko: '이 말을 한 사람', en: 'Said by' },
    'fav.note.none':      { 'zh-Hant': '還沒有備註', 'zh-Hans': '还没有备注', ja: 'メモはまだありません', ko: '아직 메모가 없어요', en: 'No note yet' },
    'fav.kept':           { 'zh-Hant': '留下來的一句話', 'zh-Hans': '留下来的一句话', ja: '残しておいたひと言', ko: '간직한 한마디', en: 'A line worth keeping' },
    'fav.an.tap':         { 'zh-Hant': '點一層看看', 'zh-Hans': '点一层看看', ja: 'ひとつ開いてみて', ko: '한 칸 열어 봐요', en: 'open one' },
    'fav.me':             { 'zh-Hant': '我', 'zh-Hans': '我', ja: '自分', ko: '나', en: 'Me' },
    'fav.char':           { 'zh-Hant': 'TA', 'zh-Hans': 'TA', ja: '相手', ko: '상대', en: 'Them' },
    'fav.remove':         { 'zh-Hant': '移除', 'zh-Hans': '移除', ja: '削除', ko: '삭제', en: 'Remove' },
    'fav.unavailable':    { 'zh-Hant': '收藏夾還沒載入', 'zh-Hans': '收藏夹还没载入', ja: 'お気に入りを読み込めません', ko: '즐겨찾기를 불러오지 못했어요', en: 'Favorites not loaded' },
    'fav.reopen':         { 'zh-Hant': '請從主畫面重新打開。', 'zh-Hans': '请从主画面重新打开。', ja: 'ホームから開き直してください。', ko: '홈에서 다시 열어 주세요.', en: 'Please reopen from the home screen.' },
    'set.percept':        { 'zh-Hant': '感知', 'zh-Hans': '感知', ja: '感知', ko: '감지', en: 'Sense' },
    'set.percept.sub':    { 'zh-Hant': '到家、下雨、拍了照片……妳的生活有動靜，TA 才敲門', 'zh-Hans': '到家、下雨、拍了照片……你的生活有动静，TA 才敲门', ja: '帰宅、雨、写真……あなたの生活に動きがあったときだけ TA がノックする', ko: '집 도착, 비, 사진…… 생활에 변화가 있을 때만 TA가 노크해요', en: 'Got home, rain, new photos… TA knocks only when your life moves' },
    'set.device':         { 'zh-Hant': '這台手機', 'zh-Hans': '这台手机', ja: 'この端末', ko: '이 기기', en: 'This device' },
    'set.device.sub':     { 'zh-Hant': '這台能做什麼、關著也收得到 TA 的訊息、讓 TA 讀什麼都在這裡', 'zh-Hans': '这台能做什么、关着也收得到 TA 的消息、让 TA 读什么都在这里', ja: 'この端末でできること、閉じていても届く通知、相手に見せるものの設定', ko: '이 기기로 할 수 있는 일, 앱을 닫아도 받는 알림, 상대가 볼 수 있는 것', en: 'What this device can do, notifications while closed, and what TA may read' },
    'set.install':        { 'zh-Hant': '加入主畫面', 'zh-Hans': '添加到主屏幕', ja: 'ホーム画面に追加', ko: '홈 화면에 추가', en: 'Add to Home Screen' },
    'set.install.on':     { 'zh-Hant': '已經從主畫面打開 · 全螢幕，也收得到通知', 'zh-Hans': '已从主屏幕打开 · 全屏，也收得到通知', ja: 'ホーム画面から起動中 · 全画面表示、通知も届きます', ko: '홈 화면에서 실행 중 · 전체 화면, 알림도 받아요', en: 'Opened from Home Screen · full screen, notifications on' },
    'set.install.off':    { 'zh-Hant': '從主畫面打開是全螢幕、沒有網址列，TA 的通知也收得到', 'zh-Hans': '从主屏幕打开是全屏、没有地址栏，TA 的通知也收得到', ja: 'ホーム画面から開くと全画面・アドレスバーなしで、相手からの通知も届きます', ko: '홈 화면에서 열면 전체 화면에 주소창이 없고, 상대의 알림도 받을 수 있어요', en: 'Opening from the Home Screen gives full screen, no address bar, and notifications' },
    'set.cloud':          { 'zh-Hant': '雲端存檔', 'zh-Hans': '云端存档', ja: 'クラウドセーブ', ko: '클라우드 저장', en: 'Cloud Save' },
    'set.cloud.off':      { 'zh-Hant': '未開啟', 'zh-Hans': '未开启', ja: 'オフ', ko: '꺼짐', en: 'Off' },
    'set.cloud.on':       { 'zh-Hant': '已開啟 · 還沒同步過', 'zh-Hans': '已开启 · 还没同步过', ja: 'オン · まだ同期していません', ko: '켜짐 · 아직 동기화하지 않았어요', en: 'On · not synced yet' },
    'set.cloud.synced':   { 'zh-Hant': '已同步 · {t}', 'zh-Hans': '已同步 · {t}', ja: '同期済み · {t}', ko: '동기화됨 · {t}', en: 'Synced · {t}' },
    'set.cloud.syncing':  { 'zh-Hant': '同步中…', 'zh-Hans': '同步中…', ja: '同期中…', ko: '동기화 중…', en: 'Syncing…' },
    'beta.badge':         { 'zh-Hant': '內測版', 'zh-Hans': '内测版', ja: 'ベータ版', ko: '베타 버전', en: 'Beta' },
    'beta.guide':         { 'zh-Hant': '內測說明', 'zh-Hans': '内测说明', ja: 'ベータテストについて', ko: '베타 테스트 안내', en: 'About this beta' },
    'beta.report':        { 'zh-Hant': '回報問題', 'zh-Hans': '回报问题', ja: '問題を報告', ko: '문제 신고', en: 'Report a problem' },
    'beta.ver.web':       { 'zh-Hant': '網頁版本 {v}', 'zh-Hans': '网页版本 {v}', ja: 'Web 版 {v}', ko: '웹 버전 {v}', en: 'Web version {v}' },
    'beta.ver.app':       { 'zh-Hant': 'App 第 {n} 版（{p}）', 'zh-Hans': 'App 第 {n} 版（{p}）', ja: 'アプリ ビルド {n}（{p}）', ko: '앱 빌드 {n}（{p}）', en: 'App build {n} ({p})' },
    'set.cloud.signedout': { 'zh-Hant': '需要登入', 'zh-Hans': '需要登录', ja: 'ログインが必要です', ko: '로그인이 필요해요', en: 'Sign-in required' },
    'set.cloud.error':    { 'zh-Hant': '同步失敗', 'zh-Hans': '同步失败', ja: '同期に失敗しました', ko: '동기화 실패', en: 'Sync failed' },
    'set.frames':         { 'zh-Hant': '頭像框工坊', 'zh-Hans': '头像框工坊', ja: 'アイコンフレーム工房', ko: '프로필 프레임 공방', en: 'Avatar Frame Workshop' },
    'set.frames.sub':     { 'zh-Hant': '530 多款頭像框、貼紙、材質與動態特效，做好可以戴在聊天和朋友圈', 'zh-Hans': '530 多款头像框、贴纸、材质与动态特效，做好可以戴在聊天和朋友圈', ja: '530種類以上のフレーム・ステッカー・素材・動くエフェクト。作ったらチャットやタイムラインで使えます', ko: '530여 종의 프레임・스티커・소재・움직이는 효과. 만들어서 채팅과 모멘트에 쓸 수 있어요', en: '530+ frames, stickers, textures and animated effects to wear in chats and Moments' },
    'set.sticky':         { 'zh-Hant': '桌面便利貼', 'zh-Hans': '桌面便利贴', ja: 'ホームの付箋', ko: '홈 화면 포스트잇', en: 'Home Sticky Note' },
    'set.sticky.sub':     { 'zh-Hant': 'TA 每天在主畫面留一張便利貼', 'zh-Hans': 'TA 每天在主屏幕留一张便利贴', ja: '毎日ホーム画面に付箋を残してくれます', ko: '매일 홈 화면에 포스트잇을 남겨요', en: 'A daily note left on your home screen' },
    'set.sticky.auto':    { 'zh-Hant': '跟著戀人', 'zh-Hans': '跟着恋人', ja: '恋人に合わせる', ko: '연인을 따라가기', en: 'Follows your partner' },
    'set.sticky.pick':    { 'zh-Hant': '指定的角色', 'zh-Hans': '指定的角色', ja: '指定したキャラ', ko: '지정한 캐릭터', en: 'A character you chose' },
    'set.sticky.off':     { 'zh-Hant': '已關閉', 'zh-Hans': '已关闭', ja: 'オフ', ko: '꺼짐', en: 'Off' },
    'set.pet':            { 'zh-Hant': '桌寵小屋', 'zh-Hans': '桌宠小屋', ja: 'デスクペットの家', ko: '데스크 펫 하우스', en: 'Desk Pet House' },
    'set.pet.sub':        { 'zh-Hant': '孵出棉花兔、夜影貓、水晶龍，用陪伴值養大、分支進化，牠們會跟著你在做的事換動作', 'zh-Hans': '孵出棉花兔、夜影猫、水晶龙，用陪伴值养大、分支进化，它们会跟着你在做的事换动作', ja: 'コットンうさぎ・夜影ねこ・クリスタルドラゴンを孵して、ふれあい値で育てて分岐進化。あなたの行動に合わせて動きます', ko: '솜토끼・밤그림자 고양이・크리스털 드래곤을 부화시켜 교감 수치로 키우고 분기 진화해요. 당신이 하는 일에 맞춰 움직여요', en: 'Hatch a Cotton Bunny, Nightshade Cat or Crystal Dragon; raise and evolve them with companionship. They react to what you do' },
    'set.music':          { 'zh-Hant': '網易雲播放器', 'zh-Hans': '网易云播放器', ja: 'NetEase Cloud Music プレーヤー', ko: '넷이즈 클라우드 뮤직 플레이어', en: 'NetEase Cloud Music Player' },
    'set.music.on':       { 'zh-Hant': '已連接 · 一起聽', 'zh-Hans': '已连接 · 一起听', ja: '接続済み · 一緒に聴く', ko: '연결됨 · 함께 듣기', en: 'Connected · listen together' },
    'set.music.off':      { 'zh-Hant': '網易雲 App 掃碼登入，搜歌、播放、看歌詞', 'zh-Hans': '网易云 App 扫码登录，搜歌、播放、看歌词', ja: 'NetEase のアプリで QR コードを読み取ってログイン。検索・再生・歌詞', ko: '넷이즈 앱으로 QR 코드를 스캔해 로그인 · 검색, 재생, 가사', en: 'Scan the QR code with the NetEase app to log in · search, play, lyrics' },
    'set.trans':          { 'zh-Hant': '轉場風格', 'zh-Hans': '转场风格', ja: '画面切り替えの演出', ko: '화면 전환 스타일', en: 'Transition Style' },
    'set.trans.veil':     { 'zh-Hant': '光幕 · 換 App 時一道柔光掠過（點一下切換）', 'zh-Hans': '光幕 · 换 App 时一道柔光掠过（点一下切换）', ja: '光のヴェール · アプリ切り替え時にやわらかな光が流れます（タップで切り替え）', ko: '빛의 장막 · 앱 전환 시 부드러운 빛이 스쳐요 (탭해서 전환)', en: 'Veil · a soft band of light sweeps across (tap to switch)' },
    'set.trans.classic':  { 'zh-Hant': '經典 · 從圖示放大、左右滑動（點一下切換）', 'zh-Hans': '经典 · 从图标放大、左右滑动（点一下切换）', ja: 'クラシック · アイコンから拡大、左右にスライド（タップで切り替え）', ko: '클래식 · 아이콘에서 확대, 좌우 슬라이드 (탭해서 전환)', en: 'Classic · zoom from icon and slide (tap to switch)' },
    'set.trans.none':     { 'zh-Hant': '關閉 · 直接換畫面，沒有動畫（點一下切換）', 'zh-Hans': '关闭 · 直接换画面，没有动画（点一下切换）', ja: 'オフ · アニメーションなしで切り替え（タップで切り替え）', ko: '끔 · 애니메이션 없이 바로 전환 (탭해서 전환)', en: 'Off · switch screens instantly, no animation (tap to switch)' },
    'set.trans.on':       { 'zh-Hant': '已換成光幕轉場', 'zh-Hans': '已换成光幕转场', ja: '光のヴェールに切り替えました', ko: '빛의 장막 전환으로 바꿨어요', en: 'Switched to Veil transitions' },
    'set.trans.off':      { 'zh-Hant': '已換成經典轉場', 'zh-Hans': '已换成经典转场', ja: 'クラシック演出に切り替えました', ko: '클래식 전환으로 바꿨어요', en: 'Switched to Classic transitions' },
    'set.trans.noned':    { 'zh-Hant': '已關閉轉場動畫', 'zh-Hans': '已关闭转场动画', ja: '切り替えアニメーションをオフにしました', ko: '전환 애니메이션을 껐어요', en: 'Transitions turned off' },
    'set.fx':             { 'zh-Hant': '動效、靈動島與開場', 'zh-Hans': '动效、灵动岛与开场', ja: 'アニメーション・Dynamic Island・起動画面', ko: '모션・다이내믹 아일랜드・시작 화면', en: 'Motion, Dynamic Island & Intro' },
    'set.fx.sub':         { 'zh-Hant': '靈動島要顯示什麼、開場主題（手機桌布與圖示跟著換）、開場長度（只影響這台裝置）', 'zh-Hans': '灵动岛要显示什么、开场主题（手机壁纸与图标跟着换）、开场长度（只影响这台设备）', ja: 'Dynamic Island の表示内容、起動テーマ（壁紙とアイコンも連動）、起動の長さ（この端末のみ）', ko: '다이내믹 아일랜드 표시 내용, 시작 테마(배경화면과 아이콘도 함께 변경), 시작 길이(이 기기에만 적용)', en: 'What the Dynamic Island shows, intro theme (wallpaper and icons follow), intro length (this device only)' },
    'set.fav.sub':        { 'zh-Hant': '收藏喜歡的聊天記錄，之後慢慢回味', 'zh-Hans': '收藏喜欢的聊天记录，之后慢慢回味', ja: 'お気に入りのチャットを保存して、あとでゆっくり振り返る', ko: '마음에 드는 대화를 저장해 두고 천천히 다시 보세요', en: 'Save chat messages you love and revisit them later' },
    'set.read.sub':     { 'zh-Hant': '選一位角色一起看，讀到哪都記得；想聊的那一段可以帶進你們的聊天', 'zh-Hans': '选一位角色一起看，读到哪都记得；想聊的那一段可以带进你们的聊天', ja: 'キャラクターを選んで一緒に読む。読んだ位置を覚えていて、話したい一節をチャットに持っていけます', ko: '캐릭터를 골라 함께 읽어요. 읽던 곳을 기억하고, 이야기하고 싶은 부분을 채팅으로 가져갈 수 있어요', en: 'Pick a character to read with. Your place is remembered, and you can bring any passage into your chat' },
    'lang.unloaded':      { 'zh-Hant': '語言切換尚未載入', 'zh-Hans': '语言切换尚未载入', ja: '言語切り替えを読み込めていません', ko: '언어 전환을 아직 불러오지 못했어요', en: 'Language switcher not loaded yet' },
    'read.ask':           { 'zh-Hant': '聊這段', 'zh-Hans': '聊这段', ja: 'この一節を話す', ko: '이 부분 이야기하기', en: 'Talk about this' },
    'read.theme':         { 'zh-Hant': '日夜', 'zh-Hans': '日夜', ja: '昼／夜', ko: '주간/야간', en: 'Day / night' },
    'read.title':         { 'zh-Hant': '一起看書', 'zh-Hans': '一起看书', ja: '一緒に読む', ko: '함께 읽기', en: 'Read Together' },
    'read.shelf':         { 'zh-Hant': '書架', 'zh-Hans': '书架', ja: '本棚', ko: '책장', en: 'Shelf' },
    'read.add':           { 'zh-Hant': '貼上一本新的書', 'zh-Hans': '贴上一本新的书', ja: '新しい本を貼り付け', ko: '새 책 붙여넣기', en: 'Paste a new book' },
    'read.booktitle':     { 'zh-Hant': '書名', 'zh-Hans': '书名', ja: 'タイトル', ko: '제목', en: 'Title' },
    'read.paste':         { 'zh-Hant': '把內文貼進來…', 'zh-Hans': '把正文贴进来…', ja: '本文を貼り付け…', ko: '본문을 붙여넣기…', en: 'Paste the text…' },
    'read.untitled':      { 'zh-Hant': '沒有書名', 'zh-Hans': '没有书名', ja: '無題', ko: '제목 없음', en: 'Untitled' },
    'read.mine':          { 'zh-Hant': '我貼的', 'zh-Hans': '我贴的', ja: '自分の本', ko: '내 책', en: 'Mine' },
    'read.empty':         { 'zh-Hant': '還沒有內文', 'zh-Hans': '还没有正文', ja: '本文がありません', ko: '본문이 없어요', en: 'No text yet' },
    'read.offline':     { 'zh-Hant': '要從餘溫主畫面打開，才能選角色一起看', 'zh-Hans': '要从余温主画面打开，才能选角色一起看', ja: 'キャラクターと一緒に読むには、WARMTH のホーム画面から開いてください', ko: '캐릭터와 함께 읽으려면 WARMTH 홈 화면에서 열어 주세요', en: 'Open this from the WARMTH home screen to read with a character' },
    'read.loading':     { 'zh-Hant': '正在讀角色名單…', 'zh-Hans': '正在读角色名单…', ja: 'キャラクターを読み込み中…', ko: '캐릭터 목록을 불러오는 중…', en: 'Loading characters…' },
    'read.loadfail':    { 'zh-Hant': '讀不到角色名單', 'zh-Hans': '读不到角色名单', ja: 'キャラクター一覧を読み込めませんでした', ko: '캐릭터 목록을 불러오지 못했어요', en: 'Couldn’t load your characters' },
    'read.retry':       { 'zh-Hant': '重試', 'zh-Hans': '重试', ja: '再試行', ko: '다시 시도', en: 'Retry' },
    'read.nochars':     { 'zh-Hant': '還沒有角色', 'zh-Hans': '还没有角色', ja: 'まだキャラクターがいません', ko: '아직 캐릭터가 없어요', en: 'No characters yet' },
    'read.nochars.sub': { 'zh-Hant': '先到「角色搜尋」認識一位，再回來一起看', 'zh-Hans': '先到「角色搜索」认识一位，再回来一起看', ja: 'まず「キャラクター検索」で誰かと出会ってから、一緒に読みに来てください', ko: '먼저 「캐릭터 찾기」에서 한 명을 만나고 다시 와서 함께 읽어요', en: 'Meet someone in Character Search first, then come back to read together' },
    'read.nochars.go':  { 'zh-Hant': '去認識', 'zh-Hans': '去认识', ja: '探しに行く', ko: '만나러 가기', en: 'Find one' },
    'read.pick':        { 'zh-Hant': '選一位角色一起看', 'zh-Hans': '选一位角色一起看', ja: '一緒に読むキャラクターを選ぶ', ko: '함께 읽을 캐릭터 고르기', en: 'Pick someone to read with' },
    'read.pick.sub':    { 'zh-Hant': '讀到想聊的段落，可以帶進你們的聊天', 'zh-Hans': '读到想聊的段落，可以带进你们的聊天', ja: '話したい一節を、二人のチャットに持っていけます', ko: '이야기하고 싶은 부분을 둘의 채팅으로 가져갈 수 있어요', en: 'Bring any passage you want to talk about into your chat' },
    'read.with':        { 'zh-Hant': '和 {n} 一起看', 'zh-Hans': '和 {n} 一起看', ja: '{n} と一緒に読む', ko: '{n} 님과 함께 읽기', en: 'Reading with {n}' },
    'read.change':      { 'zh-Hant': '換一位角色', 'zh-Hans': '换一位角色', ja: 'キャラクターを変える', ko: '캐릭터 바꾸기', en: 'Change character' },
    'read.last':        { 'zh-Hant': '上次帶了第 {a}／{b} 段給 TA', 'zh-Hans': '上次带了第 {a}／{b} 段给 TA', ja: '前回は {b} 段落中 {a} 段落目を渡しました', ko: '지난번에 {b}개 중 {a}번째 단락을 보냈어요', en: 'Last shared: passage {a} of {b}' },
    'read.none':        { 'zh-Hant': '還沒帶段落給 TA', 'zh-Hans': '还没带段落给 TA', ja: 'まだ一節も渡していません', ko: '아직 보낸 단락이 없어요', en: 'No passage shared yet' },
    'read.mock.short':  { 'zh-Hant': '還沒設定 AI：段落會記進聊天，TA 不會回', 'zh-Hans': '还没设置 AI：段落会记进聊天，TA 不会回', ja: 'AI 未設定：一節はチャットに残りますが、返信はありません', ko: 'AI 미설정: 단락은 채팅에 남지만 답장은 없어요', en: 'AI not set up: passages go into the chat, but there won’t be a reply' },
    'read.who':         { 'zh-Hant': '和誰一起看？', 'zh-Hans': '和谁一起看？', ja: '誰と一緒に読む？', ko: '누구와 함께 읽을까요?', en: 'Who are you reading with?' },
    'read.solo':        { 'zh-Hant': '不選了，自己看', 'zh-Hans': '不选了，自己看', ja: '選ばずに一人で読む', ko: '선택 안 함, 혼자 읽기', en: 'No one — read on my own' },
    'read.sheet':       { 'zh-Hant': '帶這段去和 {n} 聊', 'zh-Hans': '带这段去和 {n} 聊', ja: 'この一節を {n} と話す', ko: '이 부분을 {n} 님과 이야기하기', en: 'Talk about this with {n}' },
    'read.sheet.sub':   { 'zh-Hant': '這一段會記進你們的聊天，TA 讀了會接著跟你聊。', 'zh-Hans': '这一段会记进你们的聊天，TA 读了会接着跟你聊。', ja: 'この一節が二人のチャットに残り、読んだ相手が話を続けます。', ko: '이 부분이 둘의 채팅에 남고, 읽은 뒤 이야기를 이어가요.', en: 'This passage goes into your chat, and they’ll read it and talk with you.' },
    'read.sheet.mock':  { 'zh-Hant': '這一段會記進你們的聊天。', 'zh-Hans': '这一段会记进你们的聊天。', ja: 'この一節が二人のチャットに残ります。', ko: '이 부분이 둘의 채팅에 남아요.', en: 'This passage goes into your chat.' },
    'read.pos':         { 'zh-Hant': '第 {a}／{b} 段', 'zh-Hans': '第 {a}／{b} 段', ja: '{a}／{b} 段落', ko: '{a}／{b} 단락', en: 'Passage {a} of {b}' },
    'read.prev':        { 'zh-Hant': '上一段', 'zh-Hans': '上一段', ja: '前の段落', ko: '이전 단락', en: 'Previous passage' },
    'read.next':        { 'zh-Hant': '下一段', 'zh-Hans': '下一段', ja: '次の段落', ko: '다음 단락', en: 'Next passage' },
    'read.cut':         { 'zh-Hant': '這一段比較長，只帶前 360 字', 'zh-Hans': '这一段比较长，只带前 360 字', ja: '長い段落なので、最初の 360 字だけ渡します', ko: '긴 단락이라 앞의 360자만 보내요', en: 'This passage is long; only the first 360 characters are shared' },
    'read.mock':        { 'zh-Hant': '還沒設定 AI：這一段會記進聊天，但 TA 不會回覆。', 'zh-Hans': '还没设置 AI：这一段会记进聊天，但 TA 不会回复。', ja: 'AI が未設定です：一節はチャットに残りますが、返信はありません。', ko: 'AI가 설정되지 않았어요: 이 부분은 채팅에 남지만 답장은 없어요.', en: 'AI isn’t set up: the passage goes into the chat, but there won’t be a reply.' },
    'read.mock.go':     { 'zh-Hant': '去設定 AI', 'zh-Hans': '去设置 AI', ja: 'AI を設定', ko: 'AI 설정하기', en: 'Set up AI' },
    'read.say':         { 'zh-Hant': '想跟 TA 說什麼？不寫也可以，TA 會先開口', 'zh-Hans': '想跟 TA 说什么？不写也可以，TA 会先开口', ja: '何か伝えたいこと（なくても大丈夫、相手から話しかけます）', ko: '하고 싶은 말이 있나요? 안 써도 돼요, 상대가 먼저 말을 걸어요', en: 'Anything to say? Optional — they’ll start if you don’t' },
    'read.go':          { 'zh-Hant': '帶去聊天', 'zh-Hans': '带去聊天', ja: 'チャットに持っていく', ko: '채팅으로 가져가기', en: 'Take it to chat' },
    'read.go.mark':     { 'zh-Hant': '記進聊天', 'zh-Hans': '记进聊天', ja: 'チャットに残す', ko: '채팅에 남기기', en: 'Add to chat' },
    'read.end':         { 'zh-Hant': '看完了，跟 TA 聊聊整本', 'zh-Hans': '看完了，跟 TA 聊聊整本', ja: '読み終えた、本全体について話す', ko: '다 읽었어요, 책 전체 이야기하기', en: 'Finished — talk about the whole book' },
    'read.sending':     { 'zh-Hant': '送出中…', 'zh-Hans': '发送中…', ja: '送信中…', ko: '보내는 중…', en: 'Sending…' },
    'read.sent':        { 'zh-Hant': '這一段已經帶進你們的聊天了', 'zh-Hans': '这一段已经带进你们的聊天了', ja: 'この一節を二人のチャットに送りました', ko: '이 부분을 둘의 채팅에 보냈어요', en: 'This passage is now in your chat' },
    'read.err.conv':    { 'zh-Hant': '找不到你和 TA 的聊天室', 'zh-Hans': '找不到你和 TA 的聊天室', ja: '相手とのチャットが見つかりません', ko: '상대와의 채팅방을 찾을 수 없어요', en: 'Couldn’t find your chat with them' },
    'read.err.send':    { 'zh-Hant': '沒有送出去', 'zh-Hans': '没有发送出去', ja: '送信できませんでした', ko: '보내지 못했어요', en: 'Not sent' },
    'read.err.net':     { 'zh-Hant': '這台裝置現在沒有網路', 'zh-Hans': '这台设备现在没有网络', ja: 'この端末は今オフラインです', ko: '이 기기는 지금 오프라인이에요', en: 'This device is offline' },
    'read.err.unknown': { 'zh-Hant': '不明原因', 'zh-Hans': '不明原因', ja: '原因不明', ko: '알 수 없는 원인', en: 'Unknown reason' },
    'read.talk.full':   { 'zh-Hant': '這台裝置的空間不夠，沒記下這次帶到哪一段；段落已經在聊天裡了', 'zh-Hans': '这台设备的空间不够，没记下这次带到哪一段；段落已经在聊天里了', ja: '端末の容量が足りず、どの段落を渡したかは記録できませんでした（一節はチャットにあります）', ko: '기기 저장 공간이 부족해 어느 단락을 보냈는지 기록하지 못했어요 (단락은 채팅에 있어요)', en: 'Not enough space to remember which passage you shared; the passage is already in the chat' },
    'read.full':        { 'zh-Hant': '這台裝置的空間不夠，這本書沒有存起來', 'zh-Hans': '这台设备的空间不够，这本书没有存起来', ja: '端末の容量が足りず、この本は保存されませんでした', ko: '기기 저장 공간이 부족해 이 책을 저장하지 못했어요', en: 'Not enough space on this device; the book wasn’t saved' },
  };

  function normalize(c) {
    c = String(c || '').trim();
    if (CODES.indexOf(c) >= 0) return c;
    var lc = c.toLowerCase();
    if (/^zh[-_]?(hans|cn|sg)/.test(lc) || lc === 'zh') return 'zh-Hans';
    if (/^zh[-_]?(hant|tw|hk|mo)/.test(lc)) return 'zh-Hant';
    if (/^ja/.test(lc)) return 'ja';
    if (/^ko/.test(lc)) return 'ko';
    if (/^en/.test(lc)) return 'en';
    return '';
  }
  function stored() {
    try { return normalize(localStorage.getItem(KEY)); } catch (e) { return ''; }
  }
  function detect() {
    try {
      var list = navigator.languages || [navigator.language || ''];
      for (var i = 0; i < list.length; i++) { var n = normalize(list[i]); if (n) return n; }
    } catch (e) { /* 略過 */ }
    return 'zh-Hant';
  }
  var current = stored() || detect();

  function lang() { return current; }
  function langs() { return LANGS.slice(); }
  function labelOf(code) { var n = normalize(code); for (var i = 0; i < LANGS.length; i++) if (LANGS[i].code === n) return LANGS[i].label; return n; }

  // 在套用備援文字前檢查，讓缺漏不會被繁中翻譯掩蓋。
  function missingTranslations(required) {
    var missing = [];
    var keys = new Set(Object.keys(DICT).concat(required || []));
    keys.forEach(function (key) {
      CODES.forEach(function (code) {
        var value = DICT[key] && DICT[key][code];
        if (typeof value !== 'string' || !value.trim()) missing.push({ key: key, code: code });
      });
    });
    return missing;
  }

  function t(key, fallback) {
    var row = DICT[key];
    if (!row) return fallback != null ? fallback : key;
    var value = row[current];
    if (typeof value === 'string' && value.trim()) return value;
    var base = row['zh-Hant'];
    return typeof base === 'string' && base.trim() ? base : (fallback != null ? fallback : key);
  }

  function setLang(code, options) {
    var n = normalize(code);
    if (!n) return current;
    // A user can explicitly save a language that was only auto-detected.
    try { localStorage.setItem(KEY, n); } catch (e) { /* 存不了就只這次有效 */ }
    if (n === current) return current;
    current = n;
    // The outgoing Settings frame will reload its labels. Other open views
    // still receive storage events. Avoid fetching fonts in a closing frame.
    if (options?.reloading) return current;
    try { document.dispatchEvent(new CustomEvent('warmth:lang', { detail: { lang: n } })); } catch (e) { /* 略過 */ }
    return current;
  }

  // 讓其他分頁（iframe）切語言時這頁也跟著更新
  try {
    window.addEventListener('storage', function (e) {
      if (e.key === KEY) { var n = normalize(e.newValue); if (n && n !== current) { current = n; try { document.dispatchEvent(new CustomEvent('warmth:lang', { detail: { lang: n } })); } catch (er) {} } }
    });
  } catch (e) { /* 略過 */ }

  // 允許別處補字串表（之後逐步擴）：WarmthI18n.extend({ 'key': { 'en': '...', ... } })
  function extend(more) {
    if (!more || typeof more !== 'object') return;
    Object.keys(more).forEach(function (k) { DICT[k] = Object.assign({}, DICT[k] || {}, more[k]); });
  }

  // 聊天時間使用裝置時區，日期差只比較當地日曆，不受夏令時間影響。
  var formats = new Map();
  function formatters() {
    var locale = current;
    if (!formats.has(locale)) {
      formats.set(locale, {
        time: new Intl.DateTimeFormat(locale, {hour:'numeric', minute:'2-digit'}),
        date: new Intl.DateTimeFormat(locale, {month:'short', day:'numeric'}),
        full: new Intl.DateTimeFormat(locale, {weekday:'short', month:'short', day:'numeric', hour:'numeric', minute:'2-digit'}),
        relative: new Intl.RelativeTimeFormat(locale, {numeric:'auto'}),
        number: new Intl.NumberFormat(locale)
      });
    }
    return formats.get(locale);
  }
  function chatDate(value, style, now) {
    var date = new Date(value), ref = new Date(now ?? Date.now());
    if (!Number.isFinite(date.getTime())) return '';
    var f = formatters();
    if (style === 'full' || style === 'date' || style === 'time') return f[style].format(date);
    function calendar(d) { return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); }
    var diff = (calendar(date) - calendar(ref)) / 86400000;
    var day = Math.abs(diff) <= 1 ? f.relative.format(diff, 'day') : f.date.format(date);
    if (style === 'day') return day;
    if (diff === 0 && (style !== 'detail' || date <= ref)) return f.time.format(date);
    return style === 'detail' ? day + ' ' + f.time.format(date) : day;
  }
  function number(value) { return formatters().number.format(value); }
  function searchCount(count) { return t('chat.found').replace('{n}',number(count)); }
  var API = { chatDate: chatDate, number: number, searchCount: searchCount, missingTranslations: missingTranslations, t: t, lang: lang, setLang: setLang, langs: langs, labelOf: labelOf, normalize: normalize, extend: extend, KEY: KEY };
  root.WarmthI18n = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
