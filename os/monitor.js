/* 效能監控中心（os/Monitor.html）的畫面。
 * 數字都由外殼的 window.WarmthMonitor（os/monitor-core.js）收集；這裡只負責顯示、複製、暫停與清除。
 * 顯示的內容只有數字、固定分類與內建的頁面／路徑樣板，全部經過跳脫後才放進畫面。
 * 五種語言的字都在這個檔案的 S 表（[繁中, 簡中, 日, 韓, 英]），不佔用共用的 os/i18n.js。 */
(function () {
  'use strict';
  const W = window.WOS || {};
  let TOP = window;
  try { if (window.top && window.top.document) TOP = window.top; } catch { TOP = window; }
  const M = TOP.WarmthMonitor || null;
  const $ = id => document.getElementById(id);

  // ---------- 文字 ----------
  const CODES = ['zh-Hant', 'zh-Hans', 'ja', 'ko', 'en'];
  const S = {
    'title': ['效能監控中心', '性能监控中心', 'パフォーマンスモニター', '성능 모니터', 'Performance monitor'],
    'back': ['返回', '返回', '戻る', '뒤로', 'Back'],
    'period': ['統計期間', '统计期间', '集計期間', '집계 기간', 'Period'],
    'p.session': ['本次', '本次', '今回', '이번', 'Session'],
    'p.today': ['今日', '今日', '今日', '오늘', 'Today'],
    'p.week': ['7 天', '7 天', '7 日間', '7일', '7 days'],
    'p.month': ['30 天', '30 天', '30 日間', '30일', '30 days'],
    'lede': ['數字都來自這台裝置實際使用時的量測，只留在本機。', '数字都来自这台设备实际使用时的测量，只保留在本机。', '数値はこの端末で実際に使ったときの計測値で、端末内にだけ保存されます。', '수치는 이 기기에서 실제로 사용하며 측정한 값이며 기기 안에만 저장됩니다.', 'Figures are measured on this device during real use and stay on this device.'],
    'since': ['本次自 {t} 開始', '本次自 {t} 开始', '今回は {t} から', '이번 세션은 {t}부터', 'This session started at {t}'],
    'outside': ['請從餘溫裡打開這一頁。', '请从余温里打开这一页。', 'このページは WARMTH の中で開いてください。', '이 페이지는 WARMTH 안에서 열어 주세요.', 'Open this page from inside WARMTH.'],
    'paused': ['記錄已暫停，下面是暫停前的數字。', '记录已暂停，下面是暂停前的数字。', '記録を停止中です。以下は停止前の数値です。', '기록이 일시중지되었습니다. 아래는 중지 전 수치입니다.', 'Recording is paused. The figures below are from before the pause.'],
    'storefail': ['這台裝置的儲存空間不足，新的統計暫時只留在記憶體中。', '这台设备的存储空间不足，新的统计暂时只保留在内存中。', '端末の保存領域が不足しているため、新しい統計は一時的にメモリ内にだけあります。', '기기 저장 공간이 부족해 새 통계는 임시로 메모리에만 있습니다.', 'This device is out of storage, so new figures are held in memory for now.'],

    'goals': ['驗收目標', '验收目标', '目標', '목표', 'Targets'],
    'goals.note': ['動畫取自換頁後約兩秒的畫面更新率；頁面切換從點下算到新畫面出現；訊息顯示從送出算到訊息出現在畫面上。', '动画取自换页后约两秒的画面刷新率；页面切换从点击算到新画面出现；消息显示从发送算到消息出现在画面上。', 'アニメーションは画面遷移後およそ 2 秒間の描画レート、画面切り替えはタップから新しい画面が表示されるまで、メッセージ表示は送信から画面に現れるまでの時間です。', '애니메이션은 화면 전환 후 약 2초간의 프레임 속도, 화면 전환은 누른 순간부터 새 화면이 보일 때까지, 메시지 표시는 전송부터 화면에 나타날 때까지의 시간입니다.', 'Animation is the frame rate for about two seconds after a page change. Page switch runs from the tap until the new page is visible. Message display runs from sending until the message is on screen.'],
    'g.fps': ['介面動畫', '界面动画', 'UI アニメーション', 'UI 애니메이션', 'UI animation'],
    'g.open': ['頁面切換', '页面切换', '画面切り替え', '화면 전환', 'Page switch'],
    'g.send': ['訊息顯示', '消息显示', 'メッセージ表示', '메시지 표시', 'Message display'],
    'g.availability': ['服務可用性', '服务可用性', 'サービス可用性', '서비스 가용성', 'Service availability'],
    'target': ['目標 {v}', '目标 {v}', '目標 {v}', '목표 {v}', 'Target {v}'],
    'st.pass': ['達標', '达标', '達成', '달성', 'On target'],
    'st.fail': ['未達標', '未达标', '未達', '미달', 'Off target'],
    'st.early': ['累積中 {n}／{need}', '积累中 {n}／{need}', '計測中 {n}／{need}', '수집 중 {n}/{need}', 'Collecting {n} of {need}'],
    'st.nodata': ['尚無資料', '暂无数据', 'データなし', '데이터 없음', 'No data yet'],
    'samples': ['樣本 {n}', '样本 {n}', 'サンプル {n}', '샘플 {n}', '{n} samples'],
    'valid': ['有效請求 {n}', '有效请求 {n}', '有効リクエスト {n}', '유효 요청 {n}', '{n} valid requests'],
    'svc.official': ['官方服務', '官方服务', '公式サービス', '공식 서비스', 'Official service'],
    'svc.all': ['所有模型服務', '所有模型服务', 'すべてのモデルサービス', '모든 모델 서비스', 'All model services'],

    'model': ['模型與 API', '模型与 API', 'モデルと API', '모델과 API', 'Models and API'],
    'o.ok': ['成功', '成功', '成功', '성공', 'Succeeded'],
    'o.fail': ['服務失敗', '服务失败', 'サービス障害', '서비스 실패', 'Service failures'],
    'o.client': ['請求未成立', '请求未成立', 'リクエスト側の問題', '요청 측 문제', 'Request problems'],
    'o.cancel': ['已取消', '已取消', 'キャンセル', '취소됨', 'Cancelled'],
    'o.fb': ['備援切換', '备用切换', '予備への切り替え', '예비 전환', 'Fallbacks'],
    'o.help': ['「請求未成立」來自登入、額度、金鑰、內容或離線，不算服務失敗。', '“请求未成立”来自登录、额度、密钥、内容或离线，不算服务失败。', '「リクエスト側の問題」はログイン、利用枠、キー、内容、オフラインによるもので、サービス障害には数えません。', "'요청 측 문제'는 로그인, 사용량, 키, 내용 또는 오프라인에서 생기며 서비스 실패로 세지 않습니다.", 'Request problems come from sign-in, quota, keys, content or being offline. They are not counted as service failures.'],
    'reasons': ['未成功的原因', '未成功的原因', '失敗の内訳', '실패 원인', 'Why requests did not succeed'],
    'k.busy': ['官方服務忙碌', '官方服务繁忙', '公式サービスが混雑', '공식 서비스 혼잡', 'Official service busy'],
    'k.down': ['官方服務中斷', '官方服务中断', '公式サービスが停止', '공식 서비스 중단', 'Official service down'],
    'k.server': ['服務端錯誤', '服务端错误', 'サーバーエラー', '서버 오류', 'Server error'],
    'k.timeout': ['逾時', '超时', 'タイムアウト', '시간 초과', 'Timed out'],
    'k.network': ['連線中斷', '连接中断', '接続の切断', '연결 끊김', 'Connection lost'],
    'k.rate': ['請求過於頻繁', '请求过于频繁', 'リクエスト過多', '요청이 너무 잦음', 'Too many requests'],
    'k.offline': ['裝置離線', '设备离线', '端末がオフライン', '기기 오프라인', 'Device offline'],
    'k.login': ['需要登入', '需要登录', 'ログインが必要', '로그인 필요', 'Sign-in needed'],
    'k.auth': ['金鑰無效', '密钥无效', 'キーが無効', '키가 유효하지 않음', 'Invalid key'],
    'k.quota': ['額度不足', '额度不足', '利用枠の不足', '사용량 부족', 'Out of quota'],
    'k.model': ['模型設定問題', '模型设置问题', 'モデル設定の問題', '모델 설정 문제', 'Model setting problem'],
    'k.config': ['連線設定問題', '连接设置问题', '接続設定の問題', '연결 설정 문제', 'Connection setting problem'],
    'k.context': ['內容過長', '内容过长', '内容が長すぎる', '내용이 너무 김', 'Content too long'],
    'k.filter': ['內容被攔下', '内容被拦截', '内容がブロックされた', '내용이 차단됨', 'Content blocked'],
    'k.empty': ['空白回覆', '空白回复', '空の返信', '빈 답변', 'Empty reply'],
    'k.billing': ['交易待確認', '交易待确认', '取引の確認待ち', '거래 확인 대기', 'Transaction unconfirmed'],
    'k.limit': ['地區或年齡限制', '地区或年龄限制', '地域または年齢の制限', '지역 또는 연령 제한', 'Region or age limit'],
    'k.other': ['其他', '其他', 'その他', '기타', 'Other'],

    'unit': ['單位：毫秒', '单位：毫秒', '単位：ミリ秒', '단위: 밀리초', 'Values in milliseconds'],
    'col.item': ['項目', '项目', '項目', '항목', 'Metric'],
    'col.n': ['次數', '次数', '回数', '횟수', 'Count'],
    'col.max': ['最大', '最大', '最大', '최대', 'Max'],
    'col.time': ['時間', '时间', '時刻', '시각', 'Time'],
    'empty': ['這段期間還沒有量測資料。', '这段时间还没有测量数据。', 'この期間の計測データはまだありません。', '이 기간의 측정 데이터가 아직 없습니다.', 'Nothing has been measured in this period yet.'],
    'm.ttft': ['首字時間', '首字时间', '最初の文字まで', '첫 글자까지', 'Time to first token'],
    'm.reply': ['完整回覆', '完整回复', '返信完了まで', '답변 완료까지', 'Full reply'],
    'm.api': ['本機 API', '本机 API', 'ローカル API', '로컬 API', 'Local API'],
    'm.save': ['資料存檔', '数据保存', 'データ保存', '데이터 저장', 'Data save'],
    'm.stream': ['串流延遲', '流式延迟', 'ストリーム遅延', '스트림 지연', 'Stream delay'],
    'm.open-new': ['新開畫面', '新开页面', '新しく開く', '새로 열기', 'New page'],
    'm.open-warm': ['再次打開', '再次打开', '再表示', '다시 열기', 'Reopened page'],
    'm.navigation': ['換頁動畫', '换页动画', '遷移アニメーション', '전환 애니메이션', 'Transition'],
    'm.input': ['輸入回應', '输入响应', '入力の応答', '입력 반응', 'Input response'],
    'm.chat-render': ['訊息繪製', '消息绘制', 'メッセージ描画', '메시지 렌더링', 'Message render'],
    'm.longtask': ['長任務', '长任务', '長いタスク', '긴 작업', 'Long tasks'],
    'm.queue': ['排隊等候', '排队等待', '待機時間', '대기 시간', 'Queue wait'],
    'm.job': ['任務執行', '任务执行', 'タスク実行', '작업 실행', 'Task run'],
    'm.sched': ['排程工作', '计划任务', 'スケジュール処理', '예약 작업', 'Scheduled jobs'],

    'smooth': ['畫面流暢', '画面流畅', '画面のなめらかさ', '화면 부드러움', 'Smoothness'],
    'slow': ['慢於 34 毫秒的畫面：{n}／{total}', '慢于 34 毫秒的帧：{n}／{total}', '34 ミリ秒を超えたフレーム：{n}／{total}', '34밀리초를 넘은 프레임: {n}/{total}', 'Frames slower than 34 ms: {n} of {total}'],
    'sources': ['最近的慢來源', '最近的慢来源', '最近の遅延の原因', '최근 지연 원인', 'Recent slow sources'],
    's.interaction': ['互動', '交互', '操作', '상호작용', 'Interaction'],
    's.slow-frame': ['慢畫面', '慢帧', '遅いフレーム', '느린 프레임', 'Slow frame'],

    'memory': ['記憶體', '内存', 'メモリ', '메모리', 'Memory'],
    'mem.now': ['目前', '当前', '現在', '현재', 'Now'],
    'mem.peak': ['最高', '最高', '最大', '최고', 'Peak'],
    'mem.windows': ['開啟的視窗', '打开的窗口', '開いているウィンドウ', '열린 창', 'Open windows'],
    'mem.frames': ['載入的畫面', '加载的页面', '読み込み済みの画面', '불러온 화면', 'Loaded pages'],
    'mem.nodes': ['介面節點', '界面节点', 'UI ノード', 'UI 노드', 'UI nodes'],
    'mem.none': ['這個瀏覽器不提供記憶體讀數。', '这个浏览器不提供内存读数。', 'このブラウザーではメモリ使用量を取得できません。', '이 브라우저는 메모리 사용량을 제공하지 않습니다.', 'This browser does not report memory use.'],
    'mem.chart': ['JS 記憶體變化（MiB）', 'JS 内存变化（MiB）', 'JS メモリの推移（MiB）', 'JS 메모리 추이(MiB)', 'JS memory over time (MiB)'],
    'mem.range': ['最低 {min}，最高 {max}，目前 {now}', '最低 {min}，最高 {max}，当前 {now}', '最小 {min}、最大 {max}、現在 {now}', '최저 {min}, 최고 {max}, 현재 {now}', 'Low {min}, high {max}, now {now}'],
    'table': ['以表格檢視', '以表格查看', '表で見る', '표로 보기', 'View as table'],

    'tasks': ['背景任務', '后台任务', 'バックグラウンドタスク', '백그라운드 작업', 'Background tasks'],
    'tk.active': ['執行中', '运行中', '実行中', '실행 중', 'Running'],
    'tk.waiting': ['等待中', '等待中', '待機中', '대기 중', 'Waiting'],
    'tk.done': ['已完成', '已完成', '完了', '완료', 'Completed'],
    'tk.failed': ['失敗', '失败', '失敗', '실패', 'Failed'],
    'tk.retried': ['重試', '重试', '再試行', '재시도', 'Retried'],
    'tk.cancelled': ['取消', '取消', 'キャンセル', '취소', 'Cancelled'],
    'tk.sched': ['排程工作：成功 {ok}，失敗 {fail}', '计划任务：成功 {ok}，失败 {fail}', 'スケジュール処理：成功 {ok}、失敗 {fail}', '예약 작업: 성공 {ok}, 실패 {fail}', 'Scheduled jobs: {ok} succeeded, {fail} failed'],
    'tk.upcoming': ['待執行的排程 {n} 項', '待执行的计划 {n} 项', '実行待ちの予定 {n} 件', '실행 대기 중인 예약 {n}건', '{n} scheduled jobs pending'],
    'tk.stuck': ['失敗後停止的排程 {n} 項', '失败后停止的计划 {n} 项', '失敗して停止した予定 {n} 件', '실패 후 중단된 예약 {n}건', '{n} scheduled jobs stopped after failing'],

    'errors': ['錯誤日誌', '错误日志', 'エラーログ', '오류 로그', 'Error log'],
    'err.none': ['這段期間沒有記錄到程式錯誤。', '这段时间没有记录到程序错误。', 'この期間にプログラムエラーは記録されていません。', '이 기간에 기록된 프로그램 오류가 없습니다.', 'No program errors were recorded in this period.'],
    'err.recent': ['最近發生', '最近发生', '最近のエラー', '최근 오류', 'Most recent'],
    'err.report': ['回報問題', '反馈问题', '問題を報告', '문제 신고', 'Report a problem'],
    'e.resource': ['資源載入失敗', '资源加载失败', 'リソースの読み込み失敗', '리소스 불러오기 실패', 'Resource failed to load'],
    'e.promise': ['未處理的非同步錯誤', '未处理的异步错误', '未処理の非同期エラー', '처리되지 않은 비동기 오류', 'Unhandled async error'],
    'e.runtime': ['其他錯誤', '其他错误', 'その他のエラー', '기타 오류', 'Other errors'],

    'trace': ['跨模組追蹤', '跨模块追踪', 'モジュール間トレース', '모듈 간 추적', 'Cross-module traces'],
    'tr.note': ['最近的操作片段，採用 OpenTelemetry 格式，可以複製給開發者。', '最近的操作片段，采用 OpenTelemetry 格式，可以复制给开发者。', '最近の処理区間です。OpenTelemetry 形式でコピーして開発者に渡せます。', '최근 처리 구간입니다. OpenTelemetry 형식으로 복사해 개발자에게 전달할 수 있습니다.', 'Recent spans in OpenTelemetry format. You can copy them for a developer.'],
    'tr.none': ['還沒有追蹤片段。', '还没有追踪片段。', 'トレースはまだありません。', '아직 추적 구간이 없습니다.', 'No spans yet.'],
    'tr.copy': ['複製追蹤資料', '复制追踪数据', 'トレースをコピー', '추적 데이터 복사', 'Copy trace data'],
    'sp.window.open': ['開啟畫面', '打开页面', '画面を開く', '화면 열기', 'Open page'],
    'sp.chat.send_visible': ['訊息顯示', '消息显示', 'メッセージ表示', '메시지 표시', 'Message display'],
    'sp.model.request': ['模型請求', '模型请求', 'モデルリクエスト', '모델 요청', 'Model request'],
    'sp.api.local': ['本機 API', '本机 API', 'ローカル API', '로컬 API', 'Local API'],
    'sp.db.save': ['資料存檔', '数据保存', 'データ保存', '데이터 저장', 'Data save'],
    'sp.job.run': ['排程工作', '计划任务', 'スケジュール処理', '예약 작업', 'Scheduled job'],
    'sp.task.run': ['背景任務', '后台任务', 'バックグラウンドタスク', '백그라운드 작업', 'Background task'],
    'sp.search.index': ['搜尋索引', '搜索索引', '検索インデックス', '검색 색인', 'Search index'],

    'days': ['每日紀錄', '每日记录', '日別の記録', '일별 기록', 'Daily record'],
    'col.day': ['日期', '日期', '日付', '날짜', 'Date'],
    'col.avail': ['可用性', '可用性', '可用性', '가용성', 'Availability'],
    'col.open': ['切換 P95', '切换 P95', '切替 P95', '전환 P95', 'Switch P95'],
    'col.send': ['顯示 P95', '显示 P95', '表示 P95', '표시 P95', 'Display P95'],
    'col.err': ['錯誤', '错误', 'エラー', '오류', 'Errors'],

    'rec': ['持續記錄', '持续记录', '記録を続ける', '계속 기록', 'Keep recording'],
    'rec.sub': ['關閉後不再累積新的數字。', '关闭后不再累积新的数字。', 'オフにすると新しい数値を記録しません。', '끄면 새 수치를 기록하지 않습니다.', 'When off, no new figures are recorded.'],
    'copy': ['複製報告', '复制报告', 'レポートをコピー', '보고서 복사', 'Copy report'],
    'clear': ['清除紀錄', '清除记录', '記録を消去', '기록 지우기', 'Clear records'],
    'clear2': ['再按一次確認清除', '再按一次确认清除', 'もう一度押して消去', '한 번 더 눌러 지우기', 'Press again to clear'],
    'privacy': ['只記錄數字與固定分類，不含對話內容、網址、帳號或模型名稱。資料保留 30 天，不會上傳。', '只记录数字与固定分类，不含对话内容、网址、账号或模型名称。数据保留 30 天，不会上传。', '記録するのは数値と固定の分類だけです。会話の内容、URL、アカウント、モデル名は含みません。30 日間保存し、送信はしません。', '숫자와 고정된 분류만 기록합니다. 대화 내용, URL, 계정, 모델 이름은 포함하지 않습니다. 30일간 보관하며 전송하지 않습니다.', 'Only numbers and fixed categories are recorded. No chat content, URLs, accounts or model names. Records are kept for 30 days and are never uploaded.'],
    'copied': ['已複製', '已复制', 'コピーしました', '복사했습니다', 'Copied'],
    'copyfail': ['無法複製，請手動選取下方文字', '无法复制，请手动选取下方文字', 'コピーできませんでした。下のテキストを選択してください', '복사하지 못했습니다. 아래 텍스트를 직접 선택해 주세요', 'Could not copy. Select the text below instead'],
    'manual': ['要複製的文字', '要复制的文字', 'コピーするテキスト', '복사할 텍스트', 'Text to copy'],
    'cleared': ['已清除', '已清除', '消去しました', '지웠습니다', 'Cleared'],
    'clearfail': ['無法清除，請再試一次', '无法清除，请再试一次', '消去できませんでした。もう一度お試しください', '지우지 못했습니다. 다시 시도해 주세요', 'Could not clear. Try again'],
    'savefail': ['無法儲存設定', '无法保存设置', '設定を保存できませんでした', '설정을 저장하지 못했습니다', 'Could not save the setting']
  };
  function normalize(code) {
    const c = String(code || '').trim();
    if (CODES.includes(c)) return c;
    const lc = c.toLowerCase();
    if (/^zh[-_]?(hans|cn|sg)/.test(lc) || lc === 'zh') return 'zh-Hans';
    if (/^zh[-_]?(hant|tw|hk|mo)/.test(lc)) return 'zh-Hant';
    if (/^ja/.test(lc)) return 'ja';
    if (/^ko/.test(lc)) return 'ko';
    if (/^en/.test(lc)) return 'en';
    return '';
  }
  // 與 os/i18n.js 同一套判斷：使用者選的語言 → 瀏覽器語言 → 繁中。
  function language() {
    try { const saved = normalize(localStorage.getItem('warmth.lang')); if (saved) return saved; } catch { /* 無法讀取時看瀏覽器語言 */ }
    try { for (const code of navigator.languages || [navigator.language || '']) { const n = normalize(code); if (n) return n; } } catch { /* 略過 */ }
    return 'zh-Hant';
  }
  let lang = language(), li = CODES.indexOf(lang);
  function t(key, vars) {
    const row = S[key];
    let text = row ? row[li] || row[0] : key;
    if (vars) for (const name of Object.keys(vars)) text = text.replace('{' + name + '}', vars[name]);
    return text;
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = (key, vars) => esc(t(key, vars));
  const num = (v, digits = 0) => Number(v).toLocaleString(lang, { maximumFractionDigits: digits });
  const cell = v => v == null ? '–' : num(v, v < 100 ? 1 : 0);
  const clockTime = at => new Date(at).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });

  // ---------- 小圖示 ----------
  const ICON = {
    pass: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    fail: '<path d="M12 8v5M12 16.5v.5"/><path d="M12 3.5 21 19H3z"/>',
    early: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    nodata: '<path d="M7 12h10"/>'
  };
  const icon = name => '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[name] + '</svg>';

  // ---------- 狀態 ----------
  const PERIODS = ['session', 'today', 'week', 'month'];
  let period = 'session', timer = 0, clearArmed = 0, sched = null, schedAt = 0, heapPts = [];
  const shown = {};
  function put(id, html) {
    if (shown[id] === html) return false;
    shown[id] = html;
    $(id).innerHTML = html;
    return true;
  }
  let toastTimer = 0;
  function toast(text) {
    if (typeof W.toast === 'function') { W.toast(text); return; }
    let el = $('mn-toast');
    if (!el) { el = document.createElement('div'); el.id = 'mn-toast'; el.setAttribute('role', 'status'); $('mn').append(el); }
    el.textContent = text; el.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 2400);
  }

  // ---------- 各區塊 ----------
  const GOALS = {
    fps: { unit: 'FPS', target: '60–120 FPS', show: v => num(v) },
    open: { unit: 'ms', target: 'P95 ≤ 150 ms', show: v => cell(v) },
    send: { unit: 'ms', target: 'P95 ≤ 100 ms', show: v => cell(v) },
    // 無條件捨去到小數兩位：未達標時不會因為四捨五入而顯示成達標的數字。
    availability: { unit: '%', target: '≥ 99.9%', show: v => num(Math.floor(v * 100) / 100, 2) }
  };
  function goals(s) {
    const tiles = s.goals.map(g => {
      const spec = GOALS[g.id];
      const state = t('st.' + g.state, { n: num(g.n), need: num(g.need) });
      const count = g.id === 'availability'
        ? t('valid', { n: num(g.n) }) + ' · ' + t(g.official ? 'svc.official' : 'svc.all')
        : t('samples', { n: num(g.n) });
      return '<article class="mn-goal wk-card" data-goal="' + g.id + '" data-state="' + g.state + '">' +
        '<h3>' + T('g.' + g.id) + '</h3>' +
        '<p class="mn-val"><b>' + (g.value == null ? '–' : esc(spec.show(g.value))) + '</b><small>' + spec.unit + '</small></p>' +
        '<p class="mn-chip">' + icon(g.state) + '<span>' + esc(state) + '</span></p>' +
        '<p class="mn-sub">' + T('target', { v: spec.target }) + (g.n ? '<br>' + esc(count) : '') + '</p></article>';
    });
    put('mn-goals', '<h2 id="mn-h-goals">' + T('goals') + '</h2><div class="mn-goals">' + tiles.join('') + '</div>' +
      '<p class="mn-note">' + T('goals.note') + '</p>');
  }
  function timing(s, keys) {
    const rows = keys.filter(k => s.hist[k]).map(k => {
      const h = s.hist[k];
      return '<tr><th scope="row">' + T('m.' + k) + '</th><td>' + esc(num(h.n)) + '</td><td>' + esc(cell(h.p50)) +
        '</td><td>' + esc(cell(h.p95)) + '</td><td>' + esc(cell(h.max)) + '</td></tr>';
    });
    if (!rows.length) return '<p class="mn-empty">' + T('empty') + '</p>';
    return '<table class="mn-table"><caption>' + T('unit') + '</caption><thead><tr><th scope="col">' + T('col.item') +
      '</th><th scope="col">' + T('col.n') + '</th><th scope="col">P50</th><th scope="col">P95</th><th scope="col">' + T('col.max') +
      '</th></tr></thead><tbody>' + rows.join('') + '</tbody></table>';
  }
  const stat = (label, value) => '<div><dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>';
  const KIND = { official_busy: 'busy', official_down: 'down', server: 'server', timeout: 'timeout', network: 'network', rate: 'rate',
    offline: 'offline', login: 'login', relogin: 'login', auth: 'auth', quota: 'quota', coins: 'quota', balance: 'quota', model: 'model',
    url: 'config', cors: 'config', request: 'config', official_cfg: 'config', official_off: 'config', context: 'context', filter: 'filter',
    empty: 'empty', billing_pending: 'billing', charge_conflict: 'billing', region: 'limit', adult: 'limit', unknown: 'other' };
  function model(s) {
    const g = s.model, total = g.valid + g.client + g.cancel;
    let body = '<p class="mn-empty">' + T('empty') + '</p>';
    if (total || s.hist.api || s.hist.save) {
      const reasons = new Map();
      for (const k of Object.keys(g.k)) { const key = KIND[k] || 'other'; reasons.set(key, (reasons.get(key) || 0) + g.k[k]); }
      const list = [...reasons].sort((a, b) => b[1] - a[1]).map(([key, n]) => '<li><span>' + T('k.' + key) + '</span><b>' + esc(num(n)) + '</b></li>');
      body = '<dl class="mn-stats">' + stat(t('o.ok'), num(g.ok)) + stat(t('o.fail'), num(g.fail)) + stat(t('o.client'), num(g.client)) +
        stat(t('o.cancel'), num(g.cancel)) + stat(t('o.fb'), num(g.fb)) + '</dl>' +
        (g.client ? '<p class="mn-note">' + T('o.help') + '</p>' : '') +
        timing(s, ['ttft', 'reply', 'stream', 'api', 'save']) +
        (list.length ? '<h3>' + T('reasons') + '</h3><ul class="mn-list">' + list.join('') + '</ul>' : '');
    }
    put('mn-model', '<h2 id="mn-h-model">' + T('model') + '</h2><div class="mn-card wk-card">' + body + '</div>');
  }
  function smooth(s) {
    const frames = s.hist.frame;
    const sources = (s.slow || []).slice(0, 6).map(row => {
      const kind = row.kind === 'api' || row.kind === 'queue' || row.kind === 'job' ? t('m.' + row.kind) : t('s.' + (row.kind === 'interaction' ? 'interaction' : 'slow-frame'));
      return '<li><span>' + esc(kind) + (row.label ? ' · ' + esc(row.label) : '') + '</span><b>' + esc(num(row.ms)) + ' ms</b></li>';
    });
    put('mn-smooth', '<h2 id="mn-h-smooth">' + T('smooth') + '</h2><div class="mn-card wk-card">' +
      timing(s, ['open-new', 'open-warm', 'navigation', 'input', 'chat-render', 'longtask']) +
      (frames ? '<p class="mn-note">' + T('slow', { n: num(s.slowFrames || 0), total: num(frames.n) }) + '</p>' : '') +
      (sources.length ? '<h3>' + T('sources') + '</h3><ul class="mn-list">' + sources.join('') + '</ul>' : '') + '</div>');
  }
  function chart(points, width) {
    const H = 72, PAD = 6, LEFT = 34;
    let min = Infinity, max = -Infinity;
    for (const p of points) { if (p.mib < min) min = p.mib; if (p.mib > max) max = p.mib; }
    const flat = max - min < 1, lo = flat ? min - .5 : min, hi = flat ? max + .5 : max;
    const t0 = points[0].at, span = Math.max(1, points[points.length - 1].at - t0);
    heapPts = points.map(p => ({ at: p.at, mib: p.mib,
      x: Math.round((LEFT + (p.at - t0) / span * (width - LEFT - PAD)) * 10) / 10,
      y: Math.round((PAD + (1 - (p.mib - lo) / (hi - lo)) * (H - PAD * 2)) * 10) / 10 }));
    const end = heapPts[heapPts.length - 1];
    const label = t('mem.chart') + '：' + t('mem.range', { min: num(min, 1), max: num(max, 1), now: num(end.mib, 1) });
    return '<figure class="mn-chart" id="mn-heap" tabindex="0" role="img" aria-label="' + esc(label) + '">' +
      '<svg viewBox="0 0 ' + width + ' ' + H + '" width="' + width + '" height="' + H + '" aria-hidden="true">' +
      '<path class="mn-grid" d="M' + LEFT + ' ' + PAD + 'H' + (width - PAD) + 'M' + LEFT + ' ' + (H - PAD) + 'H' + (width - PAD) + '"/>' +
      '<text class="mn-tick" x="' + (LEFT - 6) + '" y="' + (PAD + 4) + '">' + esc(num(hi)) + '</text>' +
      '<text class="mn-tick" x="' + (LEFT - 6) + '" y="' + (H - PAD + 4) + '">' + esc(num(lo)) + '</text>' +
      '<polyline class="mn-line" points="' + heapPts.map(p => p.x + ',' + p.y).join(' ') + '"/>' +
      '<path class="mn-hair" d="M0 ' + PAD + 'V' + (H - PAD) + '" hidden/>' +
      '<circle class="mn-dot" cx="' + end.x + '" cy="' + end.y + '" r="4"/></svg>' +
      '<figcaption>' + T('mem.chart') + ' · ' + esc(clockTime(t0)) + ' – ' + esc(clockTime(end.at)) + '</figcaption>' +
      '<div class="mn-tip" hidden><b></b><span></span></div></figure>' +
      '<details class="mn-more"><summary>' + T('table') + '</summary><table class="mn-table"><thead><tr><th scope="col">' + T('col.time') +
      '</th><th scope="col">MiB</th></tr></thead><tbody>' + points.slice(-12).reverse().map(p => '<tr><th scope="row">' + esc(clockTime(p.at)) +
      '</th><td>' + esc(num(p.mib, 1)) + '</td></tr>').join('') + '</tbody></table></details>';
  }
  function memory(s) {
    const m = s.memory, parts = [];
    if (m.heapMiB != null) parts.push(stat(t('mem.now'), num(m.heapMiB, 1) + ' MiB'));
    if (s.heapMax) parts.push(stat(t('mem.peak'), num(s.heapMax) + ' MiB'));
    if (m.windows != null) parts.push(stat(t('mem.windows'), num(m.windows)));
    parts.push(stat(t('mem.frames'), num(m.frames)), stat(t('mem.nodes'), num(m.nodes)));
    const width = Math.max(240, Math.min(680, ($('mn-memory').clientWidth || 350) - 32));
    put('mn-memory', '<h2 id="mn-h-memory">' + T('memory') + '</h2><div class="mn-card wk-card"><dl class="mn-stats">' + parts.join('') + '</dl>' +
      (m.heapMiB == null ? '<p class="mn-note">' + T('mem.none') + '</p>' : s.heap.length > 1 ? chart(s.heap, width) : '') + '</div>');
  }
  function tasks(s) {
    const live = s.tasks, total = s.taskTotals, parts = [];
    if (live) parts.push(stat(t('tk.active'), num(live.active || 0)), stat(t('tk.waiting'), num(live.pending || 0)));
    parts.push(stat(t('tk.done'), num(total.c)), stat(t('tk.failed'), num(total.f)), stat(t('tk.retried'), num(total.r)), stat(t('tk.cancelled'), num(total.x)));
    const notes = [];
    if (s.jobs.ok || s.jobs.fail) notes.push(t('tk.sched', { ok: num(s.jobs.ok), fail: num(s.jobs.fail) }));
    if (sched) {
      notes.push(t('tk.upcoming', { n: num(sched.upcoming) }));
      if (sched.failed) notes.push(t('tk.stuck', { n: num(sched.failed) }));
    }
    const timed = ['queue', 'job', 'sched'].some(k => s.hist[k]);
    put('mn-tasks', '<h2 id="mn-h-tasks">' + T('tasks') + '</h2><div class="mn-card wk-card"><dl class="mn-stats">' + parts.join('') + '</dl>' +
      (timed ? timing(s, ['queue', 'job', 'sched']) : '') +
      notes.map(text => '<p class="mn-note">' + esc(text) + '</p>').join('') + '</div>');
  }
  const errorName = key => key === '資源載入失敗' ? t('e.resource') : key === 'Promise' ? t('e.promise') : key === 'RuntimeError' ? t('e.runtime') : key;
  function errors(s) {
    const counts = Object.keys(s.errors).map(key => [key, s.errors[key]]).sort((a, b) => b[1] - a[1]);
    let recent = [];
    try { recent = (TOP.YWDiag && TOP.YWDiag.errors || []).slice(-6).reverse(); } catch { recent = []; }
    let body = '<p class="mn-empty">' + T('err.none') + '</p>';
    if (counts.length) body = '<ul class="mn-list">' + counts.map(([key, n]) => '<li><span>' + esc(errorName(key)) + '</span><b>' + esc(num(n)) + '</b></li>').join('') + '</ul>';
    if (recent.length) body += '<h3>' + T('err.recent') + '</h3><ul class="mn-list mn-log">' + recent.map(e =>
      '<li><span>' + esc(errorName(e.m)) + (e.p ? ' · ' + esc(e.p) : '') + (e.s ? ' · ' + esc(e.s) + (e.l ? ':' + esc(e.l) : '') : '') + (e.n > 1 ? ' ×' + esc(e.n) : '') +
      '</span><b>' + esc(clockTime(e.t)) + '</b></li>').join('') + '</ul>';
    put('mn-errors', '<h2 id="mn-h-errors">' + T('errors') + '</h2><div class="mn-card wk-card">' + body +
      '<p class="mn-acts"><button type="button" class="wk-btn-ghost" data-act="report">' + T('err.report') + '</button></p></div>');
  }
  function spanLine(span, child) {
    const a = span.attrs || {}, bits = [];
    for (const key of ['page', 'route', 'type', 'purpose', 'kind', 'outcome']) if (typeof a[key] === 'string') bits.push(a[key]);
    if (a.reused === true) bits.push('warm');
    if (Number.isFinite(a.ttft_ms)) bits.push('TTFT ' + num(a.ttft_ms) + ' ms');
    const bad = a.outcome === 'fail' || a.ok === false;
    return '<li' + (child ? ' class="mn-child"' : '') + (bad ? ' data-bad' : '') + '><span>' + T('sp.' + span.name) +
      (bits.length ? '<small> ' + esc(bits.join(' · ')) + '</small>' : '') + '</span><b>' + esc(cell(span.ms)) + ' ms</b></li>';
  }
  function trace(s) {
    // Newest turn first; a reply stays under the send that started it.
    const children = new Map(), roots = [];
    for (const span of s.spans) {
      if (span.parentId && s.spans.some(p => p.spanId === span.parentId)) {
        if (!children.has(span.parentId)) children.set(span.parentId, []);
        children.get(span.parentId).push(span);
      } else roots.push(span);
    }
    const lines = [];
    for (const root of roots) {
      if (lines.length >= 14) break;
      lines.push(spanLine(root, false));
      for (const child of children.get(root.spanId) || []) lines.push(spanLine(child, true));
    }
    put('mn-trace', '<h2 id="mn-h-trace">' + T('trace') + '</h2><div class="mn-card wk-card"><p class="mn-note">' + T('tr.note') + '</p>' +
      (lines.length ? '<ul class="mn-list mn-log">' + lines.join('') + '</ul>' : '<p class="mn-empty">' + T('tr.none') + '</p>') +
      '<p class="mn-acts"><button type="button" class="wk-btn-ghost" data-act="otlp"' + (lines.length ? '' : ' disabled') + '>' + T('tr.copy') + '</button></p>' +
      '<textarea class="mn-manual" id="mn-manual" readonly hidden aria-label="' + T('manual') + '"></textarea></div>');
  }
  function days(s) {
    const rows = s.days.filter(d => d.valid || d.open != null || d.send != null || d.errors).reverse();
    $('mn-days').hidden = !rows.length;
    if (!rows.length) { put('mn-days', ''); return; }
    put('mn-days', '<h2 id="mn-h-days">' + T('days') + '</h2><div class="mn-card wk-card"><table class="mn-table"><thead><tr><th scope="col">' + T('col.day') +
      '</th><th scope="col">' + T('col.avail') + '</th><th scope="col">' + T('col.open') + '</th><th scope="col">' + T('col.send') + '</th><th scope="col">' + T('col.err') +
      '</th></tr></thead><tbody>' + rows.map(d => '<tr><th scope="row">' + esc(d.day.slice(5).replace('-', '/')) + '</th><td>' +
      (d.rate == null ? '–' : esc(num(d.rate, 2)) + '%') + '</td><td>' + esc(cell(d.open)) + '</td><td>' + esc(cell(d.send)) + '</td><td>' + esc(num(d.errors)) +
      '</td></tr>').join('') + '</tbody></table></div>');
  }
  function foot(s) {
    put('mn-foot', '<div class="mn-card wk-card"><div class="mn-row"><span id="mn-rec-name"><b>' + T('rec') + '</b><small>' + T('rec.sub') + '</small></span>' +
      '<button type="button" class="wk-switch" role="switch" data-act="record" aria-labelledby="mn-rec-name" aria-checked="' + (s.enabled ? 'true' : 'false') + '"></button></div>' +
      '<p class="mn-acts"><button type="button" class="wk-btn" data-act="copy">' + T('copy') + '</button>' +
      '<button type="button" class="wk-btn-ghost" data-act="clear">' + T(clearArmed ? 'clear2' : 'clear') + '</button></p>' +
      '<p class="mn-note">' + T('privacy') + '</p></div>');
  }
  function chrome(s) {
    document.documentElement.lang = lang;
    document.title = t('title');
    $('mn-title').textContent = t('title');
    $('mn-back').setAttribute('aria-label', t('back'));
    const tabs = $('mn-period');
    tabs.setAttribute('aria-label', t('period'));
    put('mn-period', PERIODS.map(p => '<button type="button" role="tab" data-period="' + p + '" aria-selected="' + (p === period ? 'true' : 'false') + '">' + T('p.' + p) + '</button>').join(''));
    put('mn-lede', T('lede') + (s && period === 'session' ? '<br>' + T('since', { t: clockTime(s.since) }) : ''));
    const alert = $('mn-alert'), text = !s ? t('outside') : s.storeFailed ? t('storefail') : !s.enabled ? t('paused') : '';
    alert.hidden = !text;
    if (alert.textContent !== text) alert.textContent = text;
  }

  function loadSchedule() {
    if (typeof W.api !== 'function' || Date.now() - schedAt < 30000) return;
    schedAt = Date.now();
    W.api('/api/diagnostics').then(d => {
      const info = d && d.scheduler;
      if (!info) return;
      // Counts only. Job labels and error text can name a character.
      sched = { upcoming: Array.isArray(info.upcoming) ? info.upcoming.length : 0, failed: Array.isArray(info.failed) ? info.failed.length : 0 };
      paint();
    }).catch(() => { /* the section shows what the collector has */ });
  }
  function paint() {
    if (!M) { chrome(null); return; }
    let s;
    try { s = M.snapshot(period); } catch { return; }
    chrome(s);
    goals(s); model(s); smooth(s); memory(s); tasks(s); errors(s); trace(s); days(s); foot(s);
  }
  function start() {
    clearInterval(timer); timer = 0;
    paint();
    if (document.hidden) return;
    loadSchedule();
    timer = setInterval(() => { paint(); loadSchedule(); }, 2000);
  }
  function stop() { clearInterval(timer); timer = 0; }

  // ---------- 操作 ----------
  async function copy(text) {
    const manual = $('mn-manual');
    try {
      await navigator.clipboard.writeText(text);
      if (manual) manual.hidden = true;
      toast(t('copied'));
    } catch {
      toast(t('copyfail'));
      if (!manual) return;
      manual.value = text; manual.hidden = false; manual.focus(); manual.select();
      manual.scrollIntoView({ block: 'nearest' });
    }
  }
  $('mn').addEventListener('click', event => {
    const tab = event.target.closest('[data-period]');
    if (tab) { period = tab.dataset.period; paint(); return; }
    if (event.target.closest('#mn-back')) { if (typeof W.back === 'function') W.back(); else history.back(); return; }
    const button = event.target.closest('[data-act]');
    if (!button || !M) return;
    const act = button.dataset.act;
    if (act === 'report') { if (typeof W.go === 'function') W.go('Feedback.html#bug&from=Monitor'); }
    else if (act === 'otlp') copy(JSON.stringify(M.otlp(), null, 2));
    else if (act === 'copy') copy(JSON.stringify(M.report(), null, 2));
    else if (act === 'record') { if (!M.setEnabled(!M.enabled)) toast(t('savefail')); paint(); }
    else if (act === 'clear') {
      clearTimeout(clearArmed);
      if (!clearArmed) { clearArmed = setTimeout(() => { clearArmed = 0; paint(); }, 4000); paint(); return; }
      clearArmed = 0;
      toast(t(M.clear() ? 'cleared' : 'clearfail'));
      paint();
    }
  });
  // 分段控制：左右鍵換期間。
  $('mn-period').addEventListener('keydown', event => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    period = PERIODS[(PERIODS.indexOf(period) + step + PERIODS.length) % PERIODS.length];
    paint();
    $('mn-period').querySelector('[aria-selected="true"]')?.focus();
  });
  // 記憶體折線：游標或左右鍵指到哪一點，就顯示那一點的數值與時間。
  let picked = -1;
  function pick(index) {
    const box = $('mn-heap');
    if (!box || !heapPts.length) return;
    const tip = box.querySelector('.mn-tip'), hair = box.querySelector('.mn-hair'), dot = box.querySelector('.mn-dot');
    picked = index;
    const p = heapPts[index < 0 ? heapPts.length - 1 : index];
    dot.setAttribute('cx', p.x); dot.setAttribute('cy', p.y);
    hair.toggleAttribute('hidden', index < 0); tip.hidden = index < 0;
    if (index < 0) return;
    hair.setAttribute('transform', 'translate(' + p.x + ' 0)');
    tip.firstChild.textContent = num(p.mib, 1) + ' MiB';
    tip.lastChild.textContent = clockTime(p.at);
    const width = box.clientWidth || 1;
    tip.style.left = Math.max(48, Math.min(width - 48, p.x)) + 'px';
  }
  function nearest(clientX) {
    const box = $('mn-heap').querySelector('svg').getBoundingClientRect();
    const x = clientX - box.left;
    let best = 0;
    for (let i = 1; i < heapPts.length; i++) if (Math.abs(heapPts[i].x - x) < Math.abs(heapPts[best].x - x)) best = i;
    return best;
  }
  const memoryBox = $('mn-memory');
  memoryBox.addEventListener('pointermove', event => { if (event.target.closest('#mn-heap')) pick(nearest(event.clientX)); });
  memoryBox.addEventListener('pointerdown', event => { if (event.target.closest('#mn-heap')) pick(nearest(event.clientX)); });
  memoryBox.addEventListener('pointerleave', event => { if (event.target.id === 'mn-heap') pick(-1); }, true);
  memoryBox.addEventListener('focusout', event => { if (event.target.id === 'mn-heap') pick(-1); });
  memoryBox.addEventListener('keydown', event => {
    if (event.target.id !== 'mn-heap' || !heapPts.length) return;
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (event.key === 'Escape') { pick(-1); return; }
    if (!step) return;
    event.preventDefault();
    pick(Math.max(0, Math.min(heapPts.length - 1, (picked < 0 ? heapPts.length - 1 : picked) + step)));
  });

  function relang() {
    const next = language();
    if (next === lang) return;
    lang = next; li = CODES.indexOf(lang);
    paint();
  }
  window.addEventListener('storage', event => { if (!event.key || event.key.endsWith('warmth.lang')) relang(); });
  document.addEventListener('warmth:lang', relang);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
  document.addEventListener('wos:hidden', stop);
  document.addEventListener('wos:shown', () => { relang(); start(); });
  window.addEventListener('pagehide', stop);
  let resizeTimer = 0;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(paint, 150); });

  // 檢查用：每個字都要有五種語言。
  window.MonitorPage = Object.freeze({
    codes: CODES.slice(),
    missing() {
      const out = [];
      for (const key of Object.keys(S)) CODES.forEach((code, i) => { if (typeof S[key][i] !== 'string' || !S[key][i].trim()) out.push(key + ':' + code); });
      return out;
    },
    get period() { return period; }
  });
  start();
})();
