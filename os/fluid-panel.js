// Loaded only when opened from Settings. Keep panel-only translations
// with the module. The Settings launcher still has its title, hint and error.
window.WarmthI18n.extend({
    'fluid.runTitle': {"zh-Hant":"操作流暢度","zh-Hans":"操作流畅度","ja":"操作の滑らかさ","ko":"화면 부드러움","en":"Motion test"},
    'fluid.runHelp': {"zh-Hant":"開始後會收起面板。滑動桌面、切換應用，30 秒後回來看結果。網頁進入背景就會中止。","zh-Hans":"开始后会收起面板。滑动桌面、切换应用，30 秒后回来查看结果。网页进入后台就会中止。","ja":"開始するとパネルが閉じます。画面をスワイプしたりアプリを切り替えたりして、30 秒後にここで結果を確認できます。ページを離れると中断します。","ko":"시작하면 패널이 닫힙니다. 홈 화면을 쓸어 넘기거나 앱을 전환한 뒤 30초 후에 돌아와 결과를 확인하세요. 페이지가 백그라운드로 이동하면 중단됩니다.","en":"Starting closes this panel. Swipe and switch apps, then come back in 30 seconds. Hiding this page interrupts the test."},
    'fluid.runPrivacy': {"zh-Hant":"本頁只暫存幀間隔統計。重整或切換帳號就會清除。","zh-Hans":"本页只暂存帧间隔统计。刷新或切换账号就会清除。","ja":"フレーム間隔の統計はこのページだけに残り、再読み込みやアカウントの切り替えで消えます。","ko":"이 페이지에 프레임 간격 통계만 임시 저장합니다. 새로 고침하거나 계정을 바꾸면 삭제됩니다.","en":"Only frame timing statistics stay on this page. Reloading or switching accounts clears them."},
    'fluid.runStart': {"zh-Hant":"量測 30 秒","zh-Hans":"测量 30 秒","ja":"30 秒間計測","ko":"30초 측정","en":"Test for 30 seconds"},
    'fluid.runStop': {"zh-Hant":"取消量測","zh-Hans":"取消测量","ja":"計測を中止","ko":"측정 취소","en":"Cancel test"},
    'fluid.runClear': {"zh-Hant":"清除結果","zh-Hans":"清除结果","ja":"結果を消去","ko":"결과 지우기","en":"Clear result"},
    'fluid.runPause': {"zh-Hant":"量測中斷，請讓餘溫留在前景再試一次。","zh-Hans":"测量中断，请让餘溫留在前台再试一次。","ja":"計測が中断されました。餘溫を前面に表示してもう一度お試しください。","ko":"측정이 중단되었습니다. 餘溫을 화면에 띄운 채로 다시 시도하세요.","en":"Test interrupted. Keep WARMTH in the foreground and try again."},
    'fluid.runError': {"zh-Hant":"無法開始，請重新連線後再試。","zh-Hans":"无法开始，请重新连接后再试。","ja":"計測を開始できません。接続を確認してお試しください。","ko":"시작할 수 없습니다. 연결을 확인한 후 다시 시도하세요.","en":"Couldn’t start. Check the connection and try again."},
    'fluid.runPending': {"zh-Hant":"正在準備量測…","zh-Hans":"正在准备测量…","ja":"計測の準備中…","ko":"측정 준비 중…","en":"Preparing test…"},
    'fluid.runActive': {"zh-Hant":"正在量測，完成後會顯示在這裡。","zh-Hans":"正在测量，完成后会显示在这里。","ja":"計測中です。終了後にここに結果が表示されます。","ko":"측정 중입니다. 완료되면 여기에 결과가 표시됩니다.","en":"Recording. The result will appear here."},
    'fluid.runFPS': {"zh-Hant":"每秒回呼次數","zh-Hans":"每秒回调次数","ja":"毎秒のコールバック数","ko":"초당 콜백 수","en":"Callbacks per second"},
    'fluid.runInterval': {"zh-Hant":"幀間隔","zh-Hans":"帧间隔","ja":"フレーム間隔","ko":"프레임 간격","en":"Frame intervals"},
    'fluid.runLate': {"zh-Hant":"長間隔次數","zh-Hans":"长间隔次数","ja":"長い間隔の回数","ko":"긴 간격 횟수","en":"Long intervals"},
    'fluid.runNote': {"zh-Hant":"各列顯示超過該幀預算 1.5 倍的次數。瀏覽器回呼受省電設定影響，無法確認螢幕實際更新率。","zh-Hans":"各行显示超过该帧预算 1.5 倍的次数。浏览器回调受省电设置影响，无法确认屏幕实际刷新率。","ja":"各行は基準間隔の 1.5 倍を超えた回数です。コールバックは省電力設定の影響を受け、画面の実際のリフレッシュレートは確認できません。","ko":"각 기준 간격의 1.5배를 초과한 횟수입니다. 브라우저 콜백은 절전 설정의 영향을 받으며 실제 화면 주사율을 확인할 수 없습니다.","en":"Each row counts gaps longer than 1.5 frame periods at that rate. Power saving can limit callbacks. They cannot verify the display’s actual refresh rate."},
    'fluid.runMax': {"zh-Hant":"最長","zh-Hans":"最长","ja":"最長","ko":"최대","en":"Max"},
    'fluid.eco': {'zh-Hant': '省電', 'zh-Hans': '省电', 'ja': '省電力', 'ko': '절전', 'en': 'Battery'},
    'fluid.balanced': {'zh-Hant': '智能均衡', 'zh-Hans': '智能均衡', 'ja': '自動調整', 'ko': '스마트 균형', 'en': 'Balanced'},
    'fluid.fast': {'zh-Hant': '極速', 'zh-Hans': '极速', 'ja': '高速', 'ko': '고속', 'en': 'Fast'},
    'fluid.ultra': {'zh-Hant': '極致', 'zh-Hans': '极致', 'ja': '高品質', 'ko': '최고 품질', 'en': 'Quality'},
    'fluid.motion': {'zh-Hant': '介面動畫', 'zh-Hans': '界面动画', 'ja': '画面アニメーション', 'ko': '화면 애니메이션', 'en': 'Interface motion'},
    'fluid.glass': {'zh-Hant': '玻璃模糊', 'zh-Hans': '玻璃模糊', 'ja': '背景ぼかし', 'ko': '배경 흐림', 'en': 'Glass blur'},
    'fluid.preload': {'zh-Hant':'背景預載','zh-Hans':'后台预加载','ja':'バックグラウンド先読み','ko':'백그라운드 미리 로드','en':'Background preloading'},
    'fluid.preloadHelp': {'zh-Hant':'預載常用桌面資源、朋友圈，並在搜尋時預先整理長對話。','zh-Hans':'预加载常用桌面资源、朋友圈，并在搜索时预先整理长对话。','ja':'よく使うホーム画面の素材と投稿を先読みし、検索時に長い会話の索引を準備します。','ko':'자주 쓰는 홈 화면 리소스와 피드를 미리 불러오고 검색 시 긴 대화의 색인을 준비합니다.','en':'Preload common Home assets and Moments. Prepare long conversations when you open search.'},
    'fluid.saveData': {"zh-Hant":"省流量","zh-Hans":"省流量","ja":"データ節約","ko":"데이터 절약","en":"Data saver"},
    'fluid.lowMemory': {"zh-Hant":"低記憶體","zh-Hans":"低内存","ja":"メモリ節約","ko":"메모리 절약","en":"Low memory"},
    'fluid.saveHelp': {"zh-Hant":"暫停預載，離線時可開啟的內容可能減少。","zh-Hans":"暂停预加载，离线时可打开的内容可能减少。","ja":"先読みを止めます。オフラインで使える内容が減る場合があります。","ko":"미리 로드를 멈추면 오프라인에서 이용할 수 있는 콘텐츠가 줄어들 수 있어요.","en":"Pause preloads. Fewer items may be available offline."},
    'fluid.memoryHelp': {"zh-Hant":"最多保留一個閒置視窗，降低特效並暫停應用預載。","zh-Hans":"最多保留一个空闲窗口，降低特效并暂停应用预加载。","ja":"待機中の画面を1つだけ保持し、エフェクトを抑えて先読みを止めます。","ko":"최근 유휴 창 하나만 유지하고 효과를 줄이며 미리 로드를 멈춰요.","en":"Keep one idle window, reduce effects and pause app preloads."},
    'fluid.paused': {"zh-Hant":"已暫停","zh-Hans":"已暂停","ja":"停止中","ko":"일시 중지","en":"Paused"},
    'fluid.hz': {'zh-Hant': '3D 目標幀率', 'zh-Hans': '3D 目标帧率', 'ja': '3D 目標フレームレート', 'ko': '3D 목표 프레임 속도', 'en': '3D frame target'},
    'fluid.auto': {'zh-Hant': '自動', 'zh-Hans': '自动', 'ja': '自動', 'ko': '자동', 'en': 'Auto'},
    'fluid.limit': {'zh-Hant': '裝置或系統偏好限制了部分效果', 'zh-Hans': '设备或系统偏好限制了部分效果', 'ja': '端末の設定により一部の効果が制限されています', 'ko': '기기 설정에 따라 일부 효과가 제한됩니다', 'en': 'Device or system settings limit some effects'},
    'fluid.note': {'zh-Hant': '實際幀率取決於螢幕與場景上限。變更即時儲存。', 'zh-Hans': '实际帧率受屏幕与场景限制。更改自动保存。', 'ja': 'フレームレートは画面とシーンに依存します。変更は自動保存されます。', 'ko': '화면과 장면에 따라 실제 속도가 다릅니다. 자동 저장됩니다.', 'en': 'Display and scene limits apply. Changes save automatically.'},
    'fluid.failed': {'zh-Hant': '無法儲存，請檢查可用空間或瀏覽器權限', 'zh-Hans': '无法保存，请检查可用空间或浏览器权限', 'ja': '空き容量とブラウザの権限を確認してください', 'ko': '저장 공간과 브라우저 권한을 확인하세요', 'en': 'Could not save. Check storage and browser permissions.'},
    'fluid.close': {'zh-Hant': '關閉', 'zh-Hans': '关闭', 'ja': '閉じる', 'ko': '닫기', 'en': 'Close'},
    'fluid.start.delay': {"zh-Hant":"首次延遲時的階段","zh-Hans":"首次延迟时的阶段","ja":"最初に遅れた段階","ko":"처음 지연된 단계","en":"Stage at first delay"},
    'fluid.start.styles': {"zh-Hant":"介面樣式","zh-Hans":"界面样式","ja":"画面のスタイル","ko":"화면 스타일","en":"Interface styles"},
    'fluid.start.engine': {"zh-Hant":"資料庫引擎","zh-Hans":"数据库引擎","ja":"データベースエンジン","ko":"데이터베이스 엔진","en":"Database engine"},
    'fluid.start.library': {"zh-Hant":"角色庫","zh-Hans":"角色库","ja":"キャラクターライブラリ","ko":"캐릭터 라이브러리","en":"Character library"},
    'fluid.start.recall': {"zh-Hant":"記憶元件檢查","zh-Hans":"记忆组件检查","ja":"メモリー機能の確認","ko":"메모리 기능 확인","en":"Memory component check"},
    'fluid.start.account': {"zh-Hant":"登入確認","zh-Hans":"登录确认","ja":"ログイン確認","ko":"로그인 확인","en":"Sign-in check"},
    'fluid.start.startTimes': {'zh-Hant':"本次啟動耗時",'zh-Hans':"本次启动耗时",'ja':"今回の起動時間",'ko':"이번 시작 시간",'en':"This startup"},
    'fluid.start.startHelp': {'zh-Hant':"從開啟頁面到首頁就緒。引擎和角色庫會與存檔並行載入，只列出讀檔後仍需等待的時間。",'zh-Hans':"从打开页面到首页就绪。引擎和角色库会与存档并行加载，只列出读档后仍需等待的时间。",'ja':"ページを開いてからホームの準備が整うまで。エンジンとキャラの読込は並行するため、セーブ読込後に残った待ち時間だけを示します。",'ko':"페이지를 열고 홈이 준비되기까지 걸린 시간입니다. 엔진과 캐릭터는 저장 데이터와 동시에 불러오므로 데이터가 준비된 뒤 남은 대기 시간만 표시합니다.",'en':"From navigation to Home ready. The engine and roles load in parallel with the save. Only the wait remaining after the save is counted."},
    'fluid.start.scripts': {'zh-Hant':"頁面載入至程式啟動",'zh-Hans':"页面加载至程序启动",'ja':"ページ読込〜アプリ起動",'ko':"페이지 로드 후 앱 시작까지",'en':"Page load to app start"},
    'fluid.start.lock': {'zh-Hant':"等候本機存檔鎖",'zh-Hans':"等待本地存档锁",'ja':"保存ロックの取得",'ko':"로컬 저장 잠금 대기",'en':"Acquire save lock"},
    'fluid.start.read': {'zh-Hant':"讀取本機存檔",'zh-Hans':"读取本地存档",'ja':"セーブ読込",'ko':"로컬 저장 데이터 읽기",'en':"Read local save"},
    'fluid.start.dependencies': {'zh-Hant':"等候引擎與角色庫",'zh-Hans':"等待引擎与角色库",'ja':"エンジンとキャラの待ち時間",'ko':"엔진과 캐릭터 준비 대기",'en':"Wait for engine and roles"},
    'fluid.start.initialize': {'zh-Hant':"初始化主程式",'zh-Hans':"初始化主程序",'ja':"アプリ初期化",'ko':"앱 초기화",'en':"Initialize app"},
    'fluid.start.desktop': {'zh-Hant':"開啟桌面",'zh-Hans':"打开桌面",'ja':"ホームを開く",'ko':"홈 열기",'en':"Open Home"},
    'fluid.home': {'zh-Hant': '首頁就緒', 'zh-Hans': '首页就绪', 'ja': 'ホーム準備完了', 'ko': '홈 준비', 'en': 'Home ready'},
    'fluid.other': {'zh-Hant': '其他', 'zh-Hans': '其他', 'ja': 'その他', 'ko': '기타', 'en': 'Other'},
    'fluid.success': {'zh-Hant': '成功率', 'zh-Hans': '成功率', 'ja': '成功率', 'ko': '성공률', 'en': 'Success'},
    'fluid.failedCount': {'zh-Hant': '失敗', 'zh-Hans': '失败', 'ja': '失敗', 'ko': '실패', 'en': 'Failed'},
    'fluid.cancelled': {'zh-Hant': '取消', 'zh-Hans': '取消', 'ja': 'キャンセル', 'ko': '취소', 'en': 'Cancelled'},
    'fluid.average': {'zh-Hant': '平均', 'zh-Hans': '平均', 'ja': '平均', 'ko': '평균', 'en': 'Mean'},
    'fluid.localHelp': {'zh-Hant':'最近 240 次本機 API 請求，依 HTTP 狀態統計到收到回應標頭為止，不含播放時間。合併讀取算一次，取消不計入成功率和延遲。','zh-Hans':'最近 240 次本地 API 请求，按 HTTP 状态统计到收到响应头为止，不含播放时间。合并读取算一次，取消不计入成功率和延迟。','ja':'直近 240 回のローカル API の HTTP 応答とヘッダー受信までの時間です。再生時間は含みません。統合された読込は 1 回と数え、取消は成功率と遅延から除きます。','ko':'최근 로컬 API 요청 240개의 HTTP 상태와 헤더 수신까지의 시간입니다. 재생 시간은 제외합니다. 병합한 읽기는 한 번만 계산하며 취소는 성공률과 지연 시간에서 제외합니다.','en':'Last 240 local API calls by HTTP status and time to response headers. Excludes playback time. Merged reads count once. Success rate and latency exclude cancellations.'},
    'fluid.models': {'zh-Hant': '聊天模型', 'zh-Hans': '聊天模型', 'ja': 'チャットモデル', 'ko': '채팅 모델', 'en': 'Chat models'},
    'fluid.modelHelp': {'zh-Hant': '最近 240 次聊天請求。依首字中位數排列，M 編號只在本次開啟有效。Token 僅計模型回報值，扣費請查虹幣明細。', 'zh-Hans': '最近 240 次聊天请求。按首字中位数排列，M 编号仅在本次打开有效。Token 只计模型返回值，扣费请查虹币明细。', 'ja': '直近 240 件のチャットを最初の文字の中央値順に表示します。M 番号は今回のみ有効です。トークンはモデルの報告値です。課金は虹幣の明細をご確認ください。', 'ko': '최근 채팅 요청 240건을 첫 글자 지연 중앙값 순으로 표시합니다. M 번호는 이번 실행에만 유효합니다. 토큰은 모델이 보고한 값이며 요금은 거래 내역에서 확인하세요.', 'en': 'Last 240 chat attempts, sorted by median time to first text. M numbers reset on reload. Tokens are model-reported. See your wallet for charges.'},
    'fluid.io': {'zh-Hant': '輸入／輸出', 'zh-Hans': '输入／输出', 'ja': '入力／出力', 'ko': '입력 / 출력', 'en': 'In / out'},
    'fluid.vitals': {'zh-Hant': '在這台裝置記錄 Web Vitals', 'zh-Hans': '在本机记录 Web Vitals', 'ja': 'この端末で Web Vitals を記録', 'ko': '이 기기에 Web Vitals 기록', 'en': 'Record Web Vitals on this device'},
    'fluid.vitalHelp': {'zh-Hant': '從下次開啟起，保留本身分最近 30 次造訪的數值，只在本機使用。關閉即清除紀錄。', 'zh-Hans': '从下次打开起，保留当前身份最近 30 次访问的数值，仅在本机使用。关闭即清除记录。', 'ja': '次回からこのプロフィールの直近 30 回の値のみ端末に保存します。オフにすると消去されます。', 'ko': '다음 실행부터 현재 프로필의 최근 방문 30회 수치만 기기에 저장합니다. 끄면 기록을 지웁니다.', 'en': 'Starting next launch, keep the last 30 visits for this profile only on this device. Turning this off clears the records.'},
    'fluid.vitalScope': {'zh-Hant': 'P75 · 僅計外層頁面。n 是各項樣本數。— 表示沒有資料或瀏覽器不支援。', 'zh-Hans': 'P75 · 仅统计外层页面。n 是各项样本数。— 表示没有数据或浏览器不支持。', 'ja': 'P75 · 外側のページのみ。n はサンプル数です。— はデータなし、または非対応です。', 'ko': 'P75 · 최상위 페이지만 측정합니다. n은 표본 수이며 — 는 데이터가 없거나 지원되지 않음을 뜻합니다.', 'en': 'P75 for the outer page only. Each n is a sample count. — means missing data or unsupported metrics.'},
    'fluid.start.assets': {"zh-Hant":"這次啟動的資源","zh-Hans":"此次启动资源","ja":"今回の起動リソース","ko":"이번 시작 리소스","en":"Resources on this launch"},
    'fluid.start.scope': {"zh-Hant":"只計外層頁面在桌面就緒前完成且有計時的程式和樣式。命中率只比較可確認的 HTTP 快取與網路下載。經 Service Worker、重複或來源不明的檔案不列入比率。","zh-Hans":"只统计外层页面在桌面就绪前加载完且有计时的程序和样式。命中率只对比可确认的 HTTP 缓存与网络下载。经 Service Worker、重复或来源不明的文件不计入比率。","ja":"デスクトップ準備までに外側のページで読み込みを終え、計測できたコードとスタイルのみです。ヒット率は確認済みの HTTP キャッシュとネットワーク取得から算出し、Service Worker 経由、重複、不明は除きます。","ko":"바탕화면 준비 전 최상위 페이지에서 로드가 끝나고 측정된 코드와 스타일만 포함합니다. 적중률은 HTTP 캐시와 네트워크로 확인된 항목만 비교합니다. 서비스 워커, 중복, 출처 미상 항목은 제외합니다.","en":"Timed code and styles loaded by the top page before the desktop was ready. The hit rate compares confirmed HTTP cache hits and network transfers only. Service workers, repeated timings and unknown sources are excluded."},
    'fluid.start.hits': {"zh-Hant":"HTTP 快取命中率","zh-Hans":"HTTP 缓存命中率","ja":"HTTP キャッシュのヒット率","ko":"HTTP 캐시 적중률","en":"HTTP cache hit rate"},
    'fluid.start.extra': {"zh-Hant":"同一資源的額外計時","zh-Hans":"同一资源的额外计时","ja":"同一リソースの追加計測数","ko":"동일 리소스의 추가 측정 수","en":"Extra timings for the same asset"},
    'fluid.start.sourcesHelp': {"zh-Hant":"按主程式來源分組，顯示桌面就緒時間。Service Worker 可能連網取檔。","zh-Hans":"按主程序来源分组，显示桌面就绪时间。Service Worker 可能联网取文件。","ja":"メインスクリプトの取得元別にホームの準備時間を表示します。Service Worker は通信することもあります。","ko":"메인 스크립트 출처별 홈 준비 시간입니다. Service Worker도 네트워크를 사용할 수 있습니다.","en":"Time to desktop readiness by main script source. A service worker may use the network."},
    'fluid.start.network': {"zh-Hant":"網路下載","zh-Hans":"网络下载","ja":"ネットワーク","ko":"네트워크 다운로드","en":"Network transfer"},
    'fluid.start.cache': {"zh-Hant":"HTTP 快取","zh-Hans":"HTTP 缓存","ja":"HTTP キャッシュ","ko":"HTTP 캐시","en":"HTTP cache"},
    'fluid.start.worker': {"zh-Hant":"經 Service Worker","zh-Hans":"经 Service Worker","ja":"Service Worker 経由","ko":"Service Worker 경유","en":"Service worker"},
    'fluid.start.unknown': {"zh-Hant":"來源未明","zh-Hans":"来源未明","ja":"取得元不明","ko":"출처 미상","en":"Unclassified"},
    'fluid.start.bottleneck': {"zh-Hant":"耗時最長的階段","zh-Hans":"耗时最长的阶段","ja":"最も時間がかかった処理","ko":"가장 오래 걸린 단계","en":"Slowest phase"},
    'fluid.next': {'zh-Hant': '將從下次開啟餘溫時開始記錄。', 'zh-Hans': '将从下次打开余温时开始记录。', 'ja': '次回起動時に記録を開始します。', 'ko': '다음 실행부터 기록합니다.', 'en': 'Recording starts next launch.'},
    'fluid.loading': {'zh-Hant': '正在載入測量工具…', 'zh-Hans': '正在加载测量工具…', 'ja': '計測ツールを読み込み中…', 'ko': '측정 도구 불러오는 중…', 'en': 'Loading measurement tools…'},
    'fluid.vitalError': {'zh-Hant': '無法載入工具或儲存紀錄，請檢查網路和儲存空間後再試。', 'zh-Hans': '无法加载工具或保存记录，请检查网络和存储空间后重试。', 'ja': '読み込みまたは記録に失敗しました。接続と空き容量をご確認ください。', 'ko': '도구를 불러오거나 저장할 수 없습니다. 네트워크와 저장 공간을 확인해 주세요.', 'en': 'Could not load tools or save readings. Check your connection and free space.'},
    'fluid.visits': {'zh-Hant': '次造訪', 'zh-Hans': '次访问', 'ja': '回の訪問', 'ko': '회 방문', 'en': 'visits'},
    'fluid.target': {'zh-Hant': '目標', 'zh-Hans': '目标', 'ja': '目標', 'ko': '목표', 'en': 'Target'},
    'fluid.attempts': {'zh-Hant': '次請求', 'zh-Hans': '次请求', 'ja': '件', 'ko': '회 요청', 'en': 'attempts'},
    'fluid.reported': {'zh-Hant': '有用量回報', 'zh-Hans': '有用量报告', 'ja': '使用量の報告', 'ko': '사용량 보고', 'en': 'usage reports'},
    'fluid.monitor': {'zh-Hant': '開發者診斷', 'zh-Hans': '开发者诊断', 'ja': '開発者向け診断', 'ko': '개발자 진단', 'en': 'Developer diagnostics'},
    'fluid.sample': {'zh-Hant': '取樣中…', 'zh-Hans': '采样中…', 'ja': '測定中…', 'ko': '측정 중…', 'en': 'Sampling…'},
    'fluid.measure': {'zh-Hant': '重新量測', 'zh-Hans': '重新测量', 'ja': '再計測', 'ko': '다시 측정', 'en': 'Measure again'},
    'fluid.frame': {'zh-Hant': '幀時間', 'zh-Hans': '帧时间', 'ja': 'フレーム時間', 'ko': '프레임 시간', 'en': 'Frame time'},
    'fluid.longtask': {'zh-Hant': '長任務', 'zh-Hans': '长任务', 'ja': '長いタスク', 'ko': '긴 작업', 'en': 'Long tasks'},
    'fluid.save': {'zh-Hant': '存檔', 'zh-Hans': '存档', 'ja': '保存', 'ko': '저장', 'en': 'Save'},
    'fluid.navigation': {'zh-Hant': '視窗轉場', 'zh-Hans': '窗口转场', 'ja': '画面遷移', 'ko': '창 전환', 'en': 'Window transition'},
    'fluid.warm': {'zh-Hant': '快取頁切換', 'zh-Hans': '缓存页切换', 'ja': 'キャッシュ画面', 'ko': '캐시 전환', 'en': 'Cached switch'},
    'fluid.app-ready': {'zh-Hant':'新視窗回報就緒','zh-Hans':'新窗口报告就绪',ja:'新規画面の準備',ko:'새 창 준비 완료',en:'New window ready'},
    'fluid.home-return': {'zh-Hant':'返回桌面','zh-Hans':'返回桌面',ja:'ホームに戻る',ko:'홈 복귀',en:'Return to Home'},
    'fluid.home-frame': {'zh-Hant':'返回後首幀回呼','zh-Hans':'返回后首帧回调',ja:'復帰後の最初のフレーム',ko:'홈 복귀 후 첫 프레임',en:'First frame callback on Home'},
    'fluid.window-help': {'zh-Hant':'新視窗計時到應用回報就緒，略過逾時顯示的畫面。確認返回後，分別記錄轉場結束與下一次瀏覽器繪製前的回呼。回呼時間不代表螢幕已顯示。只計未中斷的前景操作。','zh-Hans':'新窗口计时到应用报告就绪，略过超时显示的画面。确认返回后，分别记录转场结束与下一次浏览器绘制前的回调。回调时间不代表屏幕已显示。只计未中断的前台操作。',ja:'新しい画面は準備完了の通知までを計測します。ホーム復帰は決定から遷移の終了までと、次の描画直前のコールバックまでを計測します。実際の表示時刻とは異なります。タイムアウト表示や中断した操作は除きます。',ko:'새 창은 준비 완료를 알릴 때까지 측정합니다. 홈 복귀는 복귀 확정부터 전환이 끝날 때까지와 다음 렌더링 직전 콜백까지 측정합니다. 실제 화면 표시 시점과는 다릅니다. 시간 초과와 중단된 작업은 제외합니다.',en:'New windows are timed until the app signals readiness. Returns are timed from confirmation to the end of the transition and to the next animation frame callback. That callback precedes painting. Timeouts and interrupted visits are excluded.'},
    'fluid.ttft': {'zh-Hant': '模型首字', 'zh-Hans': '模型首字', 'ja': '最初の文字', 'ko': '첫 글자', 'en': 'First text'},
    'fluid.api': {'zh-Hant': '本機 API', 'zh-Hans': '本机 API', 'ja': 'ローカル API', 'ko': '로컬 API', 'en': 'Local API'},
    'fluid.inbox': {'zh-Hant':'對話讀取','zh-Hans':'对话读取','ja':'会話の読込','ko':'대화 읽기','en':'Chats'},
    'fluid.catalog': {'zh-Hant':'角色庫解碼','zh-Hans':'角色库解码','ja':'キャラデータの復号','ko':'캐릭터 자료 디코딩','en':'Role decoding'},
    'fluid.catalog-links': {'zh-Hant':'角色關係初始化','zh-Hans':'角色关系初始化','ja':'キャラ関係の初期化','ko':'캐릭터 관계 초기화','en':'Role links'},
    'fluid.roles': {'zh-Hant':'角色讀取','zh-Hans':'角色读取','ja':'キャラ読込','ko':'캐릭터 읽기','en':'Characters'},
    'fluid.memories': {'zh-Hant':'記憶讀取','zh-Hans':'记忆读取','ja':'記憶の読込','ko':'기억 읽기','en':'Memories'},
    'fluid.social': {'zh-Hant':'社交讀取','zh-Hans':'社交读取','ja':'SNS 読込','ko':'소셜 읽기','en':'Social'},
    'fluid.messageWrite': {'zh-Hant':'送出訊息','zh-Hans':'发送消息','ja':'メッセージ送信','ko':'메시지 전송','en':'Message send'},
    'fluid.stt': {'zh-Hant':'語音辨識','zh-Hans':'语音识别','ja':'音声認識','ko':'음성 인식','en':'Transcription'},
    'fluid.tts': {'zh-Hant':'語音合成','zh-Hans':'语音合成','ja':'音声合成','ko':'음성 합성','en':'Speech synthesis'},
    'fluid.callReply': {'zh-Hant':'通話回應','zh-Hans':'通话回应','ja':'通話応答','ko':'통화 응답','en':'Call reply'},
    'fluid.call-typed': {'zh-Hant':'通話打字送出至開口','zh-Hans':'通话打字发送至开口','ja':'通話中のテキスト送信から再生','ko':'통화 입력 전송부터 재생','en':'Call · typed send to audio'},
    'fluid.call-spoken': {'zh-Hant':'通話說完至回覆開口','zh-Hans':'通话说完至回复开口','ja':'発話終了から返答の再生','ko':'말을 마친 뒤 응답 재생','en':'Call · speech end to audio'},
    'fluid.call-first': {'zh-Hant':'通話請求至首字','zh-Hans':'通话请求至首字','ja':'通話の最初の文字まで','ko':'통화 첫 글자까지','en':'Call · request to first text'},
    'fluid.call-prepare': {'zh-Hant':'通話首句準備至播放','zh-Hans':'通话首句准备至播放','ja':'最初の文の準備から再生','ko':'첫 문장 준비부터 재생','en':'Call · first sentence to playback'},
    'fluid.searchWorker': {'zh-Hant':'搜尋索引暫停次數（含逾時）','zh-Hans':'搜索索引暂停次数（含超时）',ja:'検索索引の一時停止（うちタイムアウト）',ko:'검색 색인 일시 중지 횟수 (시간 초과 포함)',en:'Search index pauses (timeouts included)'},
    'fluid.searchFallback': {'zh-Hant':'暫停期間直接搜尋本機訊息，15 秒後可重試索引。','zh-Hans':'暂停期间直接搜索本机消息，15 秒后可重试索引。',ja:'一時停止中も端末内のメッセージを検索できます。15 秒後に索引を再試行できます。',ko:'일시 중지 중에는 기기 내 메시지를 직접 검색합니다. 15초 뒤에 색인을 다시 시도할 수 있습니다.',en:'Search uses local messages directly during each pause. The index can retry after 15 seconds.'},
    'fluid.search-load': {'zh-Hant':'索引程式載入','zh-Hans':'索引程序加载',ja:'索引プログラムの読込',ko:'색인 모듈 로딩',en:'Search module load'},
    'fluid.searchRecovery': {'zh-Hant':'等待索引時先分段搜尋，之後改用索引的次數','zh-Hans':'等待索引时先分段搜索，之后改用索引的次数',ja:'分割検索から索引に切り替えた回数',ko:'구간 검색 중 색인으로 전환한 횟수',en:'Scans switched to the index while loading'},
    'fluid.searchPages': {'zh-Hant':'憑索引略過的聊天區段','zh-Hans':'通过索引跳过的聊天区段',ja:'索引で省略した会話の区間',ko:'색인으로 건너뛴 대화 구간',en:'Chat ranges skipped using the index'},
    'fluid.merged': {'zh-Hant':'已合併的同時讀取','zh-Hans':'已合并的同时读取','ja':'同時読込の統合','ko':'병합된 읽기','en':'Concurrent reads merged'},
    'fluid.db': {'zh-Hant': '歷史查詢', 'zh-Hans': '历史查询', 'ja': '履歴の検索', 'ko': '기록 조회', 'en': 'History query'},
    'fluid.search-read': {'zh-Hant':'聊天搜尋查詢','zh-Hans':'聊天搜索查询',ja:'チャット検索の処理',ko:'대화 검색 처리',en:'Chat search request'},
    'fluid.search-drawer': {'zh-Hant':'聊天搜尋至顯示','zh-Hans':'聊天搜索至显示',ja:'検索結果の表示まで',ko:'검색 결과 표시까지',en:'Chat search to results'},
    'fluid.search-inbox': {'zh-Hant':'聊天列表搜尋至顯示','zh-Hans':'聊天列表搜索至显示',ja:'チャット一覧の検索から表示まで',ko:'대화 목록 검색 결과 표시 시간',en:'Inbox search to results'},
    'fluid.search-scan': {'zh-Hant':'長對話分段掃描','zh-Hans':'长对话分段扫描',ja:'長い会話の分割スキャン',ko:'긴 대화 분할 검색',en:'Long chat scan'},
    'fluid.search-index': {'zh-Hant':'搜尋建索引','zh-Hans':'建立搜索索引',ja:'検索索引',ko:'검색 색인',en:'Search indexing'},
    'fluid.queue': {'zh-Hant':'排隊時間','zh-Hans':'排队时间',ja:'待ち時間',ko:'대기 시간',en:'Queue delay'},
    'fluid.job': {'zh-Hant':'工作耗時','zh-Hans':'任务用时',ja:'実行時間',ko:'실행 시간',en:'Task duration'},
    'fluid.tasks': {'zh-Hant':'執行中 / 等待中 / 取消 / 失敗','zh-Hans':'执行中 / 等待中 / 取消 / 失败',ja:'実行中 / 待機中 / 取消 / 失敗',ko:'실행 / 대기 / 취소 / 실패',en:'Running / waiting / cancelled / failed'},
    'fluid.chat-render': {'zh-Hant': '聊天清單組裝', 'zh-Hans': '聊天清單組裝', 'ja': 'チャット描画', 'ko': '채팅 렌더링', 'en': 'Chat list build'},
    'fluid.stream': {'zh-Hant': '串流顯示', 'zh-Hans': '流式显示', 'ja': 'ストリーム表示', 'ko': '스트림 표시', 'en': 'Stream display'},
    'fluid.input': {'zh-Hant': '輸入至下一幀', 'zh-Hans': '输入至下一帧', 'ja': '入力から次のフレーム', 'ko': '입력 후 다음 프레임', 'en': 'Input to next frame'},
    'fluid.reply-batch': {'zh-Hant': '自動連發等待', 'zh-Hans': '自动连发等待', 'ja': '連投の自動待機', 'ko': '연속 전송 대기', 'en': 'Auto-grouping wait'},
    'fluid.batch-help': {'zh-Hant': '從同一批最後一則訊息排入佇列到開始處理，包含繼續打字的等待。手動模式不列入。', 'zh-Hans': '从同一批最后一条消息排入队列到开始处理，包含继续打字的等待。手动模式不计入。', 'ja': '同じグループの最後のメッセージがキューに入ってから処理を始めるまで。入力中の待ち時間を含み、手動モードを除きます。', 'ko': '같은 묶음의 마지막 메시지가 대기열에 들어간 뒤 처리되기까지의 시간입니다. 추가 입력 대기는 포함하고 수동 모드는 제외합니다.', 'en': 'From queuing the last message in a batch to processing it. Includes time spent typing more. Excludes manual mode.'},
    'fluid.reply-prepare': {'zh-Hant': '私聊請求準備', 'zh-Hans': '私聊请求准备', 'ja': '返信リクエストの準備', 'ko': '개인 대화 요청 준비', 'en': 'Direct chat preparation'},
    'fluid.reply-recall-wait': {"zh-Hant":"等待語意檢索","zh-Hans":"等待语义检索","ja":"意味検索の待ち時間","ko":"의미 검색 대기","en":"Waiting for semantic recall"},
    'fluid.reply-recall-read': {"zh-Hant":"讀取候選記憶","zh-Hans":"读取候选记忆","ja":"記憶候補の読み込み","ko":"기억 후보 읽기","en":"Reading memory candidates"},
    'fluid.reply-recall-rank': {"zh-Hant":"記憶篩選與排序","zh-Hans":"记忆筛选与排序","ja":"記憶の選択と並べ替え","ko":"기억 필터링 및 정렬","en":"Selecting and ranking memories"},
    'fluid.reply-recall-help': {"zh-Hant":"這些時間已包含在私聊請求準備內。語意檢索可與其他步驟同時進行，只計入最後仍需等待的時間。各項分位數請分開看。","zh-Hans":"这些时间已包含在私聊请求准备内。语义检索可与其他步骤同时进行，只计入最后仍需等待的时间。各项分位数请分开看。","ja":"各項目は返信リクエストの準備時間に含まれます。並行して行う意味検索は、ほかの処理が終わった後の待ち時間だけを計測します。各項目のパーセンタイルは個別にご覧ください。","ko":"이 시간은 개인 대화 요청 준비에 포함됩니다. 의미 검색은 다른 단계와 동시에 진행되며 마지막에 기다린 시간만 측정합니다. 각 백분위수는 따로 확인하세요.","en":"These times are part of direct chat preparation. Semantic recall runs in parallel, so only the remaining wait counts here. Read each percentile separately."},
    'fluid.reply-visible': {'zh-Hant': '私聊首則回覆可見', 'zh-Hans': '私聊首条回复可见', 'ja': '最初の返信が見えるまで', 'ko': '첫 답장 표시까지', 'en': 'Time to first visible reply'},
    'fluid.reply-help': {'zh-Hant': '從開始處理新私聊起算，排除連發等待。準備時間算到送出模型請求，首則可見則算到第一個文字氣泡出現在目前聊天室。閱讀舊訊息時不計入可見樣本。', 'zh-Hans': '从开始处理新私聊起算，排除连发等待。准备时间算到发出模型请求，首条可见则算到第一个文字气泡出现在当前聊天室。阅读旧消息时不计入可见样本。', 'ja': '連投の待ち時間は含みません。処理開始からモデルへの送信までと、現在のチャットで最初の返信が見えるまでを計測します。履歴の閲覧中は表示時間を記録しません。', 'ko': '연속 전송 대기 시간은 제외합니다. 처리 시작부터 모델 요청까지와 현재 대화에서 첫 답장이 보일 때까지를 측정합니다. 이전 메시지를 읽는 중에는 표시 시간을 기록하지 않습니다.', 'en': 'Both times start after message batching. Preparation ends when the model request starts. Visibility ends when the first text bubble enters the current chat viewport. Reading older messages excludes that reply from the visibility sample.'},
    'fluid.send-visible': {'zh-Hant': '私聊送出至氣泡可見', 'zh-Hans': '私聊发送至气泡可见', 'ja': '送信から吹き出し表示', 'ko': '개인 메시지 표시 시간', 'en': 'Send to visible bubble'},
    'fluid.send-entry': {'zh-Hant': '進入私聊後首次送出', 'zh-Hans': '进入私聊后首次发送', 'ja': 'チャットを開いて最初の送信', 'ko': '대화를 연 뒤 첫 전송', 'en': 'First send after opening a chat'},
    'fluid.send-help': {'zh-Hant': '從按下傳送或 Enter 到文字氣泡進入畫面。另列每次進入或回到聊天室後的首次送出。每項只統計這次使用期間最近 240 筆可見樣本。', 'zh-Hans': '从按下发送或 Enter 到文字气泡进入画面。单列每次进入或回到聊天室后的首次发送。每项只统计本次使用期间最近 240 条可见样本。', 'ja': '送信ボタンまたは Enter を押してから本文が見えるまで。チャットを開いた直後や戻った直後の初回送信も別に集計します。今回の起動中、各項目の直近 240 件が対象です。', 'ko': '전송 버튼이나 Enter를 누른 시점부터 텍스트 말풍선이 보일 때까지 측정합니다. 대화를 열거나 돌아온 뒤의 첫 전송도 따로 표시합니다. 이번 세션에서 표시된 항목별 최근 240건을 집계합니다.', 'en': 'From pressing Send or Enter until the text bubble enters the viewport. The first send after opening or returning to a chat is also listed separately. Each row includes up to 240 visible samples from this session.'},
    'fluid.interaction': {'zh-Hant':'互動 ≥40','zh-Hans':'交互 ≥40',ja:'操作 ≥40',ko:'입력 ≥40',en:'Events ≥40'},
    'fluid.slow-frame': {'zh-Hant':'慢幀','zh-Hans':'慢帧',ja:'遅いフレーム',ko:'느린 프레임',en:'Slow frame'},
    'fluid.sources': {'zh-Hant':'最近耗時來源','zh-Hans':'近期耗时来源',ja:'最近の遅延要因',ko:'최근 지연 원인',en:'Recent delays'},
    'fluid.report': {'zh-Hant':'複製診斷','zh-Hans':'复制诊断',ja:'診断をコピー',ko:'진단 복사',en:'Copy diagnostics'},
    'fluid.explain': {'zh-Hant':'列出最近 8 筆達 50 ms 的事件。@ 是最耗時腳本的字元位置，括號內為該腳本耗時。只保留本次工作階段的數據。','zh-Hans':'列出最近 8 条达到 50 ms 的事件。@ 是最耗时脚本的字符位置，括号内为该脚本耗时。只保留本次会话的数据。',ja:'50 ms 以上の直近 8 件。@ は最長スクリプトの文字位置、括弧内は処理時間です。このセッション内でのみ保持します。',ko:'50 ms 이상인 최근 8건입니다. @는 가장 오래 걸린 스크립트의 문자 위치이며 괄호 안은 실행 시간입니다. 이 세션에서만 보관합니다.',en:'Last 8 events of at least 50 ms. @ marks the character offset of the longest script, with its duration in parentheses. Kept only for this session.'},
    'fluid.empty': {'zh-Hant': '尚無樣本', 'zh-Hans': '暂无样本', 'ja': 'データなし', 'ko': '샘플 없음', 'en': 'No samples yet'},
    'fluid.copy': {'zh-Hant': '複製配置', 'zh-Hans': '复制配置', 'ja': '設定をコピー', 'ko': '설정 복사', 'en': 'Copy settings'},
    'fluid.copied': {'zh-Hant': '已複製', 'zh-Hans': '已复制', 'ja': 'コピー済み', 'ko': '복사됨', 'en': 'Copied'},
    'fluid.copyfail': {'zh-Hant': '無法存取剪貼簿', 'zh-Hans': '无法访问剪贴板', 'ja': 'コピーできません', 'ko': '복사할 수 없습니다', 'en': 'Clipboard unavailable'},
});
const sheet = document.createElement('link');
sheet.rel = 'stylesheet';
sheet.href = new URL('fluid-panel.css',import.meta.url).href;
document.head.append(sheet);

export function openPanel() {
  const fluid = window.WarmthFluid;
  if (!fluid || document.querySelector('.wf-panel')) return;
  const t = k => window.WarmthI18n.t('fluid.'+k);
  const dialog = document.createElement('dialog');
  dialog.className = 'wf-panel';
  dialog.setAttribute('aria-labelledby','wf-name');
  const names = ['eco','balanced','fast','ultra'];
  const icons = ['M19 4C6 4 3 10 6 17S21 18 19 4ZM4 21l10-11',
    'M2 12h4l3-8 6 16 3-8h4','M14 2 4 14h7l-1 8 10-12h-7z',
    'M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6Z'];
  const options = ['motion','glass','preload','saveData','lowMemory'];
  const help = {preload:'preloadHelp', saveData:'saveHelp', lowMemory:'memoryHelp'};
  dialog.innerHTML = `
    <header><div><small>WARMTH / FLUID</small><h2 id="wf-name">${t('title')}</h2></div>
      <button type="button" class="wf-x" aria-label="${t('close')}">×</button></header>
    <div class="wf-modes">${names.map((mode,i)=>`<button type="button" data-mode="${mode}">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[i]}"/></svg>${t(mode)}</button>`).join('')}</div>
    <div class="wf-options">${options.map(k=>`<label><span>${t(k)}${help[k]?`<span class="wf-help">${t(help[k])}</span>`:''}${k==='preload'?`<span class="wf-help wf-paused" hidden>${t('paused')}</span>`:''}</span><input name="${k}" type="checkbox" role="switch"></label>`).join('')}
      <label>${t('hz')}<select name="hz">${[0,60,90,120].map(v=>`<option value="${v}">${v?v+' Hz':t('auto')}</option>`).join('')}</select></label>
    </div>
    <p class="wf-note">${t('note')}</p>
    <p class="wf-limit">${t('limit')}</p>
    <details><summary>${t('monitor')}</summary>
      <label class="wf-record">${t('vitals')}<input type="checkbox" role="switch" name="vitals" aria-describedby="wf-explain"></label>
      <p id="wf-explain">${t('vitalHelp')}</p>
      <p class="wf-vital-status" aria-live="polite" hidden></p>
      <section class="wf-run" aria-labelledby="wf-run-name">
        <h3 id="wf-run-name">${t('runTitle')}</h3>
        <p id="wf-run-tip">${t('runHelp')}</p>
        <p class="wf-run-state" aria-live="polite" hidden></p>
        <div class="wf-run-result wf-stats" hidden></div>
        <div class="wf-actions">
          <button type="button" class="wf-run-start" aria-describedby="wf-run-tip wf-run-policy">${t('runStart')}</button>
          <button type="button" class="wf-run-clear" hidden>${t('runClear')}</button>
        </div>
        <p id="wf-run-policy">${t('runPrivacy')}</p>
      </section>
      <div class="wf-data"></div>
      <div class="wf-actions"><button class="wf-sample" type="button">${t('measure')}</button>
        <button class="wf-report" type="button" hidden>${t('report')}</button></div>
      <textarea class="wf-manual" readonly hidden aria-label="${t('report')}"></textarea>
    </details>
    <footer><span role="status"></span><button type="button" class="wf-copy">${t('copy')}</button></footer>`;
  document.body.append(dialog);
  const get = sel => dialog.querySelector(sel);
  const status = get('[role=status]');
  // The title may wrap under zoom or translation. Keep column labels below it.
  const header=get('header');
  const height=()=>dialog.style.setProperty('--wf-head',header.offsetHeight+'px');
  const resize=window.ResizeObserver && new ResizeObserver(height);
  resize?.observe(header);
  function sync() {
    const cfg = fluid.config;
    for (const b of dialog.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed',String(b.dataset.mode===cfg.mode));
    for (const k of options) get('[name='+k+']').checked=cfg[k];
    get('.wf-paused').hidden=!cfg.preload || fluid.policy.preload;
    get('select').value=String(cfg.hz);
    get('.wf-limit').hidden=!fluid.policy.limited;
  }
  function apply(next) {
    status.textContent=fluid.save(next)?'':t('failed');
    sync();
  }
  for (const b of dialog.querySelectorAll('[data-mode]')) b.onclick=()=>apply(fluid.preset(b.dataset.mode));
  dialog.onchange=({target})=>apply({...fluid.config,[target.name]:target.name==='hz'?Number(target.value):target.checked});
  get('.wf-copy').onclick=async()=>{
    try {
      await navigator.clipboard.writeText(JSON.stringify(fluid.config,null,2));
      status.textContent=t('copied');
    } catch { status.textContent=t('copyfail'); }
  };
  let timer, report='';
  const manual=get('.wf-manual');
  const trial=get('.wf-run');
  const trialBtn=get('.wf-run-start'), clearBtn=get('.wf-run-clear');
  const trialStatus=get('.wf-run-state'), result=get('.wf-run-result');
  let watchRun,runController,runError=false;
  function refreshRun(){
    clearTimeout(watchRun);
    const state=fluid.currentRun?.();
    const active=state?.state==='running',busy=state?.state==='loading';
    trialBtn.hidden=active||busy;
    clearBtn.hidden=!state;
    clearBtn.textContent=t(busy||active?'runStop':'runClear');
    const msg=active?'runActive':busy?'runPending':state?.state==='interrupted'?'runPause':runError?'runError':'';
    const line=msg?t(msg):'';
    if (trialStatus.textContent!==line) trialStatus.textContent=line;
    trialStatus.hidden=!line;
    result.hidden=state?.state!=='done';
    result.replaceChildren();
    if (!result.hidden) {
      const row=(label,value)=>{
        const line=document.createElement('div');
        const caption=document.createElement('span'),number=document.createElement('strong');
        caption.textContent=label;
        number.textContent=value;
        line.append(caption,number);
        result.append(line);
      };
      row(t('runFPS'),String(state.fps));
      row(t('runInterval'),state.n+' · '+(state.elapsed/1000).toFixed(1)+' s');
      row('P50 / P95',state.p50+' / '+state.p95+' ms');
      row('P99 / '+t('runMax'),state.p99+' / '+state.max+' ms');
      const heading=document.createElement('h4');
      heading.textContent=t('runLate');
      result.append(heading);
      for (const b of state.budgets) row(b.hz+' Hz',b.late+' / '+state.n);
      const note=document.createElement('p');
      note.textContent=t('runNote');
      result.append(note);
    }
    if ((active||busy) && dialog.open && get('details').open && !document.hidden)
      watchRun=setTimeout(refreshRun,1000);
  }
  function resetRun(){
    runController?.abort();
    runController=null;
    runError=false;
    fluid.clearFrameRun();
    manual.hidden=true;
    manual.value='';
    refreshRun();
    trialBtn.focus();
  }
  trialBtn.onclick=async()=>{
    if (runController || trialBtn.hidden || !dialog.open) return;
    const controller=runController=new AbortController();
    runError=false;
    const pending=fluid.startFrameRun(controller.signal);
    refreshRun();
    let started=false;
    try { started=await pending; } catch { /* Show retry in this panel. */ }
    if (controller!==runController) return;
    runController=null;
    if (!dialog.open) return;
    if (started) dialog.close();
    else {
      runError=true;
      refreshRun();
    }
  };
  clearBtn.onclick=resetRun;
  trial.hidden=!fluid.startFrameRun;
  document.addEventListener('visibilitychange',refreshRun);
  get('.wf-report').onclick=async()=>{
    // A recording can end or be cleared while the original table is open.
    if(report){
      const current=JSON.parse(report);
      const run=fluid.currentRun?.();
      if (run) current.frameRun=run;
      else delete current.frameRun;
      report=JSON.stringify(current,null,2);
    }
    const text=report;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      status.textContent=t('copied');
      manual.hidden=true;
    } catch {
      if (text!==report || !dialog.open) return;
      status.textContent=t('copyfail');
      manual.value=text;
      manual.hidden=false;
      manual.focus();
      manual.select();
    }
  };
  const switcher=get('[name="vitals"]'), info=get('.wf-vital-status');
  function syncVisits(error=false) {
    const state=fluid.vitals();
    switcher.checked=state.enabled;
    info.textContent=error || state.status==='failed'?t('vitalError'):
      ['next','loading'].includes(state.status)?t(state.status):'';
    info.hidden=!info.textContent;
  }
  switcher.onchange=async ev=>{
    ev.stopPropagation();
    switcher.disabled=true;
    const ok=await fluid.setVitals(switcher.checked);
    if (!dialog.open) return;
    switcher.disabled=false;
    syncVisits(!ok);
    if (!ok) return;
    refreshReport();
  };
  function refreshReport() {
    // Do not leave old visit data in the copy fallback after clearing.
    get('.wf-data').replaceChildren();
    manual.hidden=true;
    manual.value=report='';
    get('.wf-report').hidden=true;
    if (get('details').open) measure();
  }
  function changed(event) {
    if (!event.key || event.key.endsWith('warmth.local.web-vitals.v1')) {
      syncVisits();
      refreshReport();
    }
  }
  window.addEventListener('storage',changed);
  function line(node,tag,value) {
    const item=document.createElement(tag);
    item.textContent=value;
    node.append(item);
    return item;
  }
  function section(title,help) {
    const node=document.createElement('section');
    node.className='wf-sources wf-stats';
    line(node,'h3',title);
    line(node,'p',help);
    get('.wf-data').append(node);
    return node;
  }
  function pair(node,label,value) {
    const row=document.createElement('div');
    line(row,'span',label);
    line(row,'strong',value);
    node.append(row);
    return row;
  }
  const pct=d=>d.success===null?'—':d.success+'%';
  const ms=value=>value==null?'—':value+' ms';
  function overview(node,d) {
    pair(node,t('success'),pct(d)+' · '+d.ok+' / '+(d.ok+d.failed));
    pair(node,t('failedCount')+' / '+t('cancelled'),d.failed+' / '+d.cancelled);
  }
  function showCalls(data) {
    const {requests,models}=data;
    if (requests) {
      const node=section(t('api'),t('localHelp'));
      node.classList.add('wf-api');
      overview(node,requests);
      pair(node,t('average')+' / P75',ms(requests.latency?.mean)+' / '+ms(requests.latency?.p75));
      for (const g of requests.groups) {
        const row=pair(node,t(g.group)+' · n='+g.n,pct(g)+' · '+ms(g.latency?.mean)+' · P75 '+ms(g.latency?.p75));
        row.dataset.apiGroup=g.group;
      }
    }
    if (models) {
      const node=section(t('models'),t('modelHelp'));
      node.classList.add('wf-models');
      overview(node,models);
      const usage=models.tokens;
      if (usage) {
        pair(node,'Token · '+t('io'),usage.input+' / '+usage.output);
        pair(node,t('reported'),usage.n+' / '+models.n);
      }
      for (const adapter of models.adapters.slice(0,8)) {
        line(node,'h4','M'+adapter.adapter+' · '+adapter.n+' '+t('attempts')+' · '+pct(adapter));
        pair(node,t('ttft')+' P50 · n='+(adapter.first?.n||0),ms(adapter.first?.p50));
        if (adapter.tokens) pair(node,'Token · '+t('io'),adapter.tokens.input+' / '+adapter.tokens.output);
      }
    }
  }
  function showResources(d) {
    if (!d?.n) return;
    const node=section(t('start.assets')+' · n='+d.n,t('start.scope'));
    node.classList.add('wf-assets');
    const known=d.cache+d.network;
    const ratio=known ? +(100*d.cache/known).toFixed(1)+'% · '+d.cache+' / '+known : '—';
    pair(node,t('start.hits'),ratio);
    for (const key of ['cache','network','worker','unknown']) {
      let value=String(d[key]);
      if (key==='network' && d.networkBytes) value+=' · '+Math.ceil(d.networkBytes/1024)+' KiB';
      pair(node,t('start.'+key),value);
    }
    if (d.repeat) pair(node,t('start.extra'),String(d.repeat));
  }
  function showVitals(state) {
    if (!state?.versions?.length) return;
    const node=section('Core Web Vitals',t('vitalScope'));
    node.classList.add('wf-versions');
    const limits={home:1500,LCP:2500,INP:200,CLS:.1};
    for (const item of state.versions) {
      // Two digits for patch versions, including v11009 (1.10.9).
      const version=item.version.replace(/^v1(\d+)(\d\d)$/,(_,minor,patch)=>'v1.'+Number(minor)+'.'+Number(patch));
      line(node,'h4',version+' · '+item.visits+' '+t('visits'));
      for (const [name,goal] of Object.entries(limits)) {
        const {n,p75}=item[name];
        const display=name==='CLS'?(p75??'—'):ms(p75);
        const row=pair(node,(name==='home'?t('home'):name)+' · n='+n,display);
        line(row.firstElementChild,'em',t('target')+' ≤ '+(name==='CLS'?goal:ms(goal)));
        if (p75!=null && p75>goal) row.classList.add('wf-over');
      }
      if (!item.boot) continue;
      line(node,'p',t('start.sourcesHelp'));
      for (const [kind,stat] of Object.entries(item.boot.via)) {
        if (!stat.n) continue;
        const row=pair(node,t('start.'+kind)+' · n='+stat.n,ms(stat.p75));
        if (kind==='cache') {
          line(row.firstElementChild,'em',t('target')+' ≤ '+ms(500));
          if (stat.p75>500) row.classList.add('wf-over');
        }
      }
      const slow=Object.entries(item.boot.phases).filter(([,s])=>s.n).sort((a,b)=>b[1].p75-a[1].p75)[0];
      if (slow) {
        const [phase,stat]=slow;
        const row=pair(node,t('start.bottleneck')+' · n='+stat.n,ms(stat.p75));
        line(row.firstElementChild,'em',t('start.'+phase));
      }
    }
  }
  function slowSources(data) {
    if (!data.recent?.length) return;
    const section=document.createElement('section');
    section.className='wf-sources';
    const heading=document.createElement('h3'), note=document.createElement('p');
    heading.textContent=t('sources');
    note.textContent=t('explain');
    section.append(heading,note);
    for (const row of data.recent.slice(0,8)) {
      const item=document.createElement('div'), number=document.createElement('strong');
      const source=document.createElement('span');
      number.textContent=row.ms+' ms';
      source.textContent=t(row.kind)+(row.label?' · '+row.label:'')+
        (row.extra==null?'':' ('+row.extra+' ms)');
      item.append(source,number);
      section.append(item);
    }
    get('.wf-data').append(section);
  }
  function measure() {
    clearTimeout(timer);
    manual.hidden=true;
    manual.value=report='';
    get('.wf-report').hidden=true;
    syncVisits();
    const btn=get('.wf-sample');
    btn.textContent=t('sample');
    fluid.sample(true);
    timer=setTimeout(()=>{
      const data=fluid.snapshot();
      const metrics=['home','frame','longtask','interaction','navigation','warm','app-ready','home-return','home-frame','api','inbox','roles','catalog','catalog-links','memories','social','stt','tts','callReply','messageWrite','call-spoken','call-typed','call-first','call-prepare','save','reply-batch','reply-prepare','reply-recall-wait','reply-recall-read','reply-recall-rank','ttft','reply-visible','db','chat-render','stream','input','send-visible','send-entry','search-load','search-index','search-scan','search-read','search-drawer','search-inbox','queue','job'];
      const delivery=data['send-visible'];
      const rows=metrics.filter(k=>data[k]).map(k=>{
        const d=data[k];
        return `<tr><th scope="row">${t(k)}</th><td>${d.n}</td><td>${d.p50}</td><td>${d.p95}</td><td>${d.p99}</td></tr>`;
      });
      get('.wf-data').innerHTML=`
        <p>${data.fps ? data.fps+' FPS · >50 ms × '+data.over50 : t('empty')}
        ${data.heapMiB ? ' · JS '+data.heapMiB+' MiB' : ''}</p>
        ${data.reads ? '<p>'+t('merged')+' '+data.merged+' / '+data.reads+'</p>' : ''}
        ${data.searchPages ? '<p>'+t('searchPages')+' '+data.searchPages.skipped+' / '+data.searchPages.checked+'</p>' : ''}
        ${data.searchRecovery ? '<p>'+t('searchRecovery')+' '+data.searchRecovery.adopted+' / '+data.searchRecovery.scans+'</p>' : ''}
        ${data.searchWorker ? '<p>'+t('searchWorker')+' '+data.searchWorker.failures+' ('+data.searchWorker.timeouts+')<br>'+t('searchFallback')+'</p>' : ''}
        ${data.tasks ? '<p>'+t('tasks')+' · '+[data.tasks.active,data.tasks.pending,data.tasks.cancelled,data.tasks.failed].join(' / ')+'</p>' : ''}
        ${delivery ? `<section class="wf-delivery">
          <strong>${t('send-visible')}</strong>
          <div><b>P95 · ${delivery.p95} ms</b><span>&gt;100 ms · ${delivery.over100} / ${delivery.n}</span></div>
          <p>${t('send-help')}</p>
        </section>` : ''}
        ${data['app-ready'] || data['home-return'] || data['home-frame'] ? `<p>${t('window-help')}</p>` : ''}
        ${data['reply-batch'] ? `<p>${t('batch-help')}</p>` : ''}
        ${data['reply-prepare'] || data['reply-visible'] ? `<p>${t('reply-help')}</p>` : ''}
        ${data['reply-recall-read'] ? `<p>${t('reply-recall-help')}</p>` : ''}
        <table><thead><tr><th scope="col">ms</th><th scope="col">n</th><th scope="col">P50</th><th scope="col">P95</th><th scope="col">P99</th></tr></thead>
        <tbody>${rows.join('')}</tbody></table>`;
      if (data.startup || data.startupDelay) {
        const node=section(t('start.startTimes'),t('start.startHelp'));
        node.classList.add('wf-start');
        if (data.startupDelay) {
          const key=data.startupDelay==='save'?'read':data.startupDelay==='app'?'initialize':data.startupDelay;
          pair(node,t('start.delay'),t('start.'+key));
        }
        if (data.startup) for (const stage of ['scripts','lock','read','dependencies','initialize','desktop'])
          pair(node,t('start.'+stage),ms(data.startup[stage]));
      }
      showVitals(data.vitals);
      showResources(data.vitals?.resources);
      showCalls(data);
      slowSources(data);
      report=JSON.stringify(data,null,2);
      get('.wf-report').hidden=false;
      btn.textContent=t('measure');
    },2000);
  }
  get('details').ontoggle=event=>{
    if(event.target.open){refreshRun();measure();}
    else {clearTimeout(timer);clearTimeout(watchRun);}
  };
  get('.wf-sample').onclick=measure;
  get('.wf-x').onclick=()=>dialog.close();
  const hide=()=>dialog.close();
  document.addEventListener('wos:hidden',hide);
  window.addEventListener('wos:fluid',sync);
  dialog.onclose=()=>{
    clearTimeout(timer);
    clearTimeout(watchRun);
    runController?.abort();
    runController=null;
    document.removeEventListener('visibilitychange',refreshRun);
    resize?.disconnect();
    window.removeEventListener('storage',changed);
    window.removeEventListener('wos:fluid',sync);
    document.removeEventListener('wos:hidden',hide);
    dialog.remove();
  };
  sync();
  dialog.showModal();
  height();
}
