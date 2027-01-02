/* 餘溫 · 雲端存檔：同一個帳號（同一個信箱）在哪台裝置登入，都是同一個人
   為什麼：角色、聊天、記憶、設定原本只存在「那一台裝置的瀏覽器」裡，換手機或清掉網站資料後看起來像新的人。
   做法：把這個身分的資料（App 的虛擬檔案＋localStorage）存到 Supabase（後端見 supabase/migrations/20261206_warmth_cloud_save.sql）。
   - 檔案本體放 Storage 的私人 bucket「warmth-saves」：<帳號 id>/<範圍>/b/<sha256>[.gz]（內容定址，同樣內容只傳一次）
   - 清單（manifest）用 RPC warmth_save_commit 寫入，要帶「我上次看到的版本」；版本對不上＝別台先存了，不會默默蓋掉
   - 範圍 scope＝'origin'（主身分）或小號的 identity_id：各身分的資料互相隔離，存檔也分開
   規則（這台的紀錄 warmth.cloud.sync＝{uid, rev, sig, at}；「有動過」＝上次同步之後使用者碰過 App 而且內容不一樣）：
   - 雲端沒變、這台有動過 → 上傳
   - 雲端比較新、這台沒動過 → 自動換成雲端的（先在這台留一份，可以復原）
   - 兩邊都變了，或這台第一次遇到這個帳號的存檔 → 讓使用者選，不自動決定
   不同步的：相簿、畫板、記帳等 App 自己另外開的 IndexedDB，以及語音快取（/tts/）。沒有端對端加密。
   AI、語音、圖片、舊版 MCP 等連線設定由本機存檔服務隔離。
   只留在這台的金鑰：MCP Server 的 auth、session、網址金鑰、網易雲雲端播放器的鑰匙與登入通行證不上傳（設定本身照樣同步），
   取回別台的存檔時保留這台原本的；換一台裝置要重新填（見 SECRET）。
   要使用者自己開啟（warmth.cloud.on＝帳號 id）。只在最上層頁面執行。
   window.YWCloud：open()、status()、enable()、disable()、syncNow()；狀態改變時 window 會收到 yw-cloud-change。 */
(function () {
  'use strict';
  const W = window;
  if (W.YWCloud) return;
  try { if (W.top !== W) return; } catch (e) { return; }

  const cfg = W.YOWEN_AUTH_CONFIG || {};
  const SB = String(cfg.supabaseUrl || '').replace(/\/+$/, '');
  const APIKEY = String(cfg.supabasePublishableKey || cfg.supabaseAnonKey || '');
  const BUCKET = 'warmth-saves';
  const K_ON = 'warmth.cloud.on', K_ASK = 'warmth.cloud.asked', K_DEV = 'warmth.cloud.dev', K_OPT = 'warmth.cloud.optout';            // 帳號／裝置層級（所有身分共用）
  const K_REC = 'warmth.cloud.sync', K_ACT = 'warmth.cloud.act', K_NOTE = 'warmth.cloud.note';          // 每個身分自己的
  // 不上傳的 localStorage：同步自己的紀錄、診斷、推播訂閱、這台裝置的一次性旗標、只屬於這台裝置的開關（warmth.local.*，例如「鎖機時也鎖住真的手機螢幕」）、
  // 網易雲的登入通行證（warmth.ncm.auth，整個值就是憑證）
  // 工具的確認只在原裝置成立。舊備份不能恢復待執行參數、結果快取或提高權限。
  // 動態桌布、開場的自動降級取決於本機效能。保留使用者明確選的外觀設定。
  // 編譯比對、即時天氣是裝置快取。待補刪的論壇操作不能在別台或還原後重播。
  // 裝置權限、感知開關、位置圍欄、歷史和紙條由這台裝置管理。讀舊存檔也不能自動授權。
  // 通知排程綁定裝置代號。手機操作權與兩種本機鎖的驗證值不能從別台移入或被其他存檔清除。
  // 讀不到身分模組時，不匯出或還原其他帳號和分身的實體儲存鍵。
  // Showing the first Home hint is a device-local observation, not an
  // edit. Keep explicit dismissals and onboarding progress independent.
  // Chat notices are acknowledged on this device. Do not export, import or
  // clear the local decision even when an older snapshot includes that key.
  const EXCL = /^(warmth\.len\.confirm$|warmth\.rc\.log$|warmth\.chatnotice\.v1$|warmth\.hint\.chat\.offered\.v1$|yw\.percept\.|yw\.device\.(id|v1)$|yw\.push\.|yw\.screen\.|yw\.android\.notifApps$|yw\.visit\.lock$|yw_phone_v1$|warmth\.(gallery\.pin|archive\.lock\.v1)$|yw\.inbox\.|warmth\.membership\.v1$|dc\.tpl\.same$|warmth\.(bottle\.(?:wx|addhome)|chargone\.forum)$|warmth\.(livewall|intro)\.auto$|yw\.phonetools\.v1$|warmth\.cycle\.(share|v1bak)$|warmth\.market\.handoff$|warmth\.connect\.(tasks|log|perms)$|warmth\.mcp\.(calls|roles|chat|mem|flows)$|yw_mcp_agent_v1$|warmth\.workspace\.(?!v1$)|warmth\.desktops\.names\.v1$|warmth\.openConv$|yw\.localDraft\.|warmth\.os\.(desktop|geometry|resume)\.|warmth\.chat\.look\.character\.|warmth\.cloud\.|warmth\.diag\.|warmth\.ops\.|warmth\.push\.|warmth\.local\.|warmth\.ncm\.auth$|warmth\.shellRev$|warmth\.session$|idn:|acct:|__)|(_migration_|_legacy_)/;
  // 設定照樣同步、但裡面的金鑰只留在這台：上傳前拿掉這些欄位，取回時補回這台原本的值（雲端那份就算有，也不拿來用）
  const SECRET = {
    'warmth.connect.servers': { list: true, fields: ['auth', 'session', 'vaultRef', 'connectionId', 'memSrc', 'memWrite', 'tools', 'err', 'info'] }, // MCP 網址裡的金鑰另由 mcpPublicUrl 處理
    'warmth.ocr': { fields: ['key'] },                             // 文字辨識已拿掉：舊存檔裡可能還有它的 Google 金鑰，照樣不外流
    'warmth.ncm.cloud': { fields: ['token'] },                     // 網易雲雲端播放器的鑰匙 MUSIC_SECRET（warmth-os.js）
    'warmth.sing.server': { fields: ['token'] },                   // 自己架的唱歌服務的密碼（os/sing-client.js）；網址照常同步
  };
  const SHARED_FALLBACK = /^(yowen_|yw\.idn|yw_ui$|yw_fx$|yw_asr_lang$|yw_call_|yw-home-hint$|warmth\.lang$|warmth\.coins$|warmth\.coinlog$|warmth\.owned$|warmth\.ui\.tone$|warmth\.lowpower$|warmth\.3d\.quality$|warmth\.install\.hint$|warmth\.intro\.|warmth\.acct\.|yuwen\.onboarding|wos_mode$|sb-)/;
  const NO_GZ = /\.(png|jpe?g|webp|gif|avif|heic|mp3|m4a|aac|ogg|opus|wav|mp4|webm|mov|zip|gz|woff2?)$/i;
  const CAN_GZ = typeof W.CompressionStream === 'function' && typeof W.DecompressionStream === 'function';

  // ---------------------------------------------------------------- 文字（五種語言）
  const LANGS = ['zh-Hant', 'zh-Hans', 'ja', 'ko', 'en'];
  const T = {
    recheck: ['剛才的核對後，資料或設定已變更。請重新確認版本，本次沒有取代任何存檔。', '刚才核对后，数据或设置已更改。请重新确认版本，本次没有替换任何存档。', '確認後にデータまたは設定が変わりました。もう一度確認してください。セーブは置き換えていません。', '확인한 뒤 데이터나 설정이 바뀌었습니다. 버전을 다시 확인하세요. 저장본을 바꾸지 않았습니다.', 'Data or settings changed after review. Check the versions again. No save was replaced.'],
    compareBoards: ['比對桌面小組件','比较桌面小组件','ウィジェットを比較','데스크톱 위젯 비교','Compare desktop widgets'],
    compareNotes: ['比較備忘錄','比较备忘录','メモを比較','메모 비교','Compare notes'],
    compare: ['比較文字檔與待辦', '比较文本文件和待办', '文書とタスクを比較', '문서 및 할 일 비교', 'Compare text files and tasks'],
    added: ['整份同步已暫停。請先核對兩邊的其他內容，需要時可選「先不要」。', '整份同步已暂停。请先核对两边的其他内容，需要时可选「先不要」。', '同期を一時停止しました。両方の他の内容を確認してから続けてください。', '동기화가 일시 중지되었습니다. 양쪽의 다른 내용도 확인한 후 진행하세요.', 'Sync is on hold. Check the rest of both saves before continuing. You can decide later.'],
    title: ['雲端存檔', '云端存档', 'クラウドセーブ', '클라우드 저장', 'Cloud save'],
    lead: ['開啟後，這台裝置會自動將角色、聊天、記憶和設定備份到你的雲端帳號。', '开启后，这台设备会自动将角色、聊天、记忆和设置备份到你的云端账号。', 'オンにすると、この端末のキャラクター、会話、記憶、設定がアカウントのクラウドに自動で保存されます。', '켜면 이 기기의 캐릭터, 대화, 기억, 설정이 계정의 클라우드에 자동으로 백업됩니다.', 'When enabled, this device automatically backs up characters, chats, memories and settings to your cloud account.'],
    b_review: ['查看同步範圍', '查看同步范围', '同期内容を確認', '동기화 범위 보기', 'Review sync details'],
    n_enable: ['確認後，這台裝置也會開啟自動同步。', '确认后，这台设备也会开启自动同步。', '確認すると、この端末の自動同期もオンになります。', '확인하면 이 기기의 자동 동기화도 켜집니다.', 'Confirming will also turn on automatic sync on this device.'],
    auto: ['自動同步', '自动同步', '自動で同期', '자동 동기화', 'Sync automatically'],
    st_off: ['未開啟', '未开启', 'オフ', '꺼짐', 'Off'],
    st_idle: ['上次同步 · {t}', '上次同步 · {t}', '最終同期 · {t}', '마지막 동기화 · {t}', 'Last sync · {t}'],
    st_pending: ['本機有變更 · 等待同步', '本机有变更 · 等待同步', 'ローカルの変更 · 同期待ち', '로컬 변경 · 동기화 대기 중', 'Local changes · pending sync'],
    st_ready: ['已開啟', '已开启', 'オン', '켜짐', 'On'],
    st_sync: ['同步中… {p}%', '同步中… {p}%', '同期中… {p}%', '동기화 중… {p}%', 'Syncing… {p}%'],
    st_err: ['同步失敗：{m}', '同步失败：{m}', '同期に失敗：{m}', '동기화 실패: {m}', 'Sync failed: {m}'],
    st_out: ['需要登入', '需要登录', 'ログインが必要です', '로그인이 필요합니다', 'Sign in required'],
    st_na: ['還沒開通', '还没开通', 'まだ利用できません', '아직 사용할 수 없습니다', 'Not available yet'],
    st_wait: ['等你決定用哪一份', '等你决定用哪一份', 'どちらを使うか選んでください', '어느 쪽을 쓸지 선택해 주세요', 'Waiting for your choice'],
    na_body: ['雲端存檔的後端還沒開通，這台的資料不受影響。', '云端存档的后端还没开通，这台的数据不受影响。', 'クラウドセーブのサーバーがまだ用意されていません。この端末のデータはそのままです。', '클라우드 저장 서버가 아직 준비되지 않았습니다. 이 기기의 데이터는 그대로입니다.', 'The cloud save backend is not set up yet. Data on this device is untouched.'],
    c_none: ['雲端還沒有存檔', '云端还没有存档', 'クラウドにセーブはまだありません', '클라우드에 저장된 데이터가 없습니다', 'No cloud save yet'],
    c_info: ['雲端的存檔', '云端的存档', 'クラウドのセーブ', '클라우드 저장본', 'Cloud save'],
    l_info: ['這台裝置', '这台设备', 'この端末', '이 기기', 'This device'],
    counts: ['{c} 位角色 · {v} 段對話', '{c} 位角色 · {v} 段对话', 'キャラ {c} · 会話 {v}', '캐릭터 {c} · 대화 {v}', '{c} characters · {v} chats'],
    cf_empty: ['注意：這台現在沒有任何角色和對話，雲端那一份有。蓋掉之後雲端的角色和聊天也會不見。', '注意：这台现在没有任何角色和对话，云端那一份有。盖掉之后云端的角色和聊天也会不见。', '注意：この端末にはキャラも会話もありませんが、クラウドにはあります。上書きするとクラウドのキャラと会話も消えます。', '주의: 이 기기에는 캐릭터와 대화가 없지만 클라우드에는 있습니다. 덮어쓰면 클라우드의 캐릭터와 대화도 사라집니다.', 'Careful: this device has no characters or chats, but the cloud save does. Overwriting it removes them from the cloud too.'],
    b_sync: ['立即同步', '立即同步', '今すぐ同期', '지금 동기화', 'Sync now'],
    b_pull: ['用雲端的存檔取代這台', '用云端的存档取代这台', 'クラウドのセーブでこの端末を置き換える', '클라우드 저장본으로 이 기기 교체', 'Replace this device with the cloud save'],
    b_undo: ['復原被換掉的資料', '恢复被换掉的数据', '置き換え前のデータに戻す', '교체 전 데이터로 되돌리기', 'Restore the replaced data'],
    b_del: ['刪除雲端存檔', '删除云端存档', 'クラウドのセーブを削除', '클라우드 저장본 삭제', 'Delete cloud save'],
    b_close: ['關閉', '关闭', '閉じる', '닫기', 'Close'],
    b_ok: ['確定', '确定', 'OK', '확인', 'Confirm'],
    b_cancel: ['取消', '取消', 'キャンセル', '취소', 'Cancel'],
    b_enable: ['開啟自動同步', '开启自动同步', '自動同期をオンにする', '자동 동기화 켜기', 'Turn on automatic sync'],
    b_later: ['先不要', '先不要', 'あとで', '나중에', 'Not now'],
    b_cloud: ['用雲端的存檔', '用云端的存档', 'クラウドのセーブを使う', '클라우드 저장본 사용', 'Use the cloud save'],
    b_local: ['保留這台的，蓋掉雲端', '保留这台的，盖掉云端', 'この端末を残してクラウドを上書き', '이 기기를 유지하고 클라우드 덮어쓰기', 'Keep this device, overwrite cloud'],
    ch_first: ['這個帳號在雲端有存檔', '这个账号在云端有存档', 'このアカウントのセーブが見つかりました', '이 계정의 클라우드 저장본이 있습니다', 'This account has a cloud save'],
    ch_conf: ['兩邊都有新的內容', '两边都有新的内容', '両方に新しい内容があります', '양쪽 모두 새로운 내용이 있습니다', 'Both sides have new changes'],
    ch_fresh: ['上方數量只計算角色和對話。這台可能還有筆記、待辦或檔案，請先比對。', '上方数量只统计角色和对话。这台可能还有笔记、待办或文件，请先比较。', '件数はキャラと会話のみです。この端末のメモ、タスク、ファイルも確認してください。', '표시된 수는 캐릭터와 대화만 포함합니다. 이 기기의 메모, 할 일, 파일도 먼저 확인하세요.', 'Counts only include characters and chats. Check for notes, tasks and files on this device before choosing.'],
    ch_safe: ['被換掉的那一份會先留在這台，可以復原。', '被换掉的那一份会先留在这台，可以恢复。', '置き換えられるデータはこの端末に一時保存され、元に戻せます。', '교체되는 데이터는 이 기기에 임시 보관되어 되돌릴 수 있습니다.', 'The replaced copy is kept on this device so you can undo.'],
    cf_pull: ['這台現在的資料會換成雲端的那一份。', '这台现在的数据会换成云端的那一份。', 'この端末のデータがクラウドのセーブに置き換わります。', '이 기기의 데이터가 클라우드 저장본으로 교체됩니다.', 'Data on this device will be replaced by the cloud save.'],
    cf_local: ['雲端的存檔會被這台的資料蓋掉。', '云端的存档会被这台的数据盖掉。', 'クラウドのセーブがこの端末のデータで上書きされます。', '클라우드 저장본이 이 기기의 데이터로 덮어써집니다.', 'The cloud save will be overwritten by this device.'],
    cf_del: ['雲端的存檔會刪掉並停止同步；這台的資料不會動。', '云端的存档会删掉并停止同步；这台的数据不会动。', 'クラウドのセーブを削除して同期を止めます。この端末のデータはそのままです。', '클라우드 저장본을 삭제하고 동기화를 중지합니다. 이 기기의 데이터는 그대로입니다.', 'The cloud save is deleted and syncing stops. Data on this device stays.'],
    cf_undo: ['會換回被取代之前的那一份。', '会换回被取代之前的那一份。', '置き換え前のデータに戻します。', '교체 전 데이터로 되돌립니다.', 'This brings back the copy from before the replacement.'],
    n_scope: ['多數 App 偏好會同步。感知設定和原始紀錄、各 App 另存的檔案及語音快取留在本機。', '多数 App 偏好会同步。感知设置和原始记录、各 App 另存的文件及语音缓存留在本机。', '多くのアプリ設定を同期します。感知の設定と元の記録、各アプリの個別ファイル、音声キャッシュはこの端末に残ります。', '대부분의 앱 설정은 동기화됩니다. 감지 설정과 원본 기록, 앱별 파일 및 음성 캐시는 이 기기에 남습니다.', 'Most app preferences sync. Sensing settings and raw records, separate app files and the voice cache stay on this device.'],
    n_priv: ['新存檔不含 AI 服務、MCP、文字辨識及網易雲的金鑰。換裝置要重新設定。舊版備份仍可能保有金鑰。雲端存檔沒有端對端加密。', '新存档不含 AI 服务、MCP、文字识别及网易云的密钥。换设备要重新设置。旧版备份仍可能保有密钥。云端存档没有端到端加密。', '新しいセーブには AI、MCP、文字認識、NetEase のキーが含まれません。別の端末では再設定してください。古いバックアップにはキーが残っている場合があります。エンドツーエンド暗号化はありません。', '새 저장본에는 AI, MCP, 문자 인식, NetEase 키가 포함되지 않아요. 새 기기에서 다시 설정해 주세요. 이전 백업에는 키가 남아 있을 수 있어요. 종단 간 암호화는 적용되지 않아요.', 'New saves exclude AI, MCP, OCR and NetEase keys. Set them up again on each device. Older backups may still contain keys. Cloud saves have no end-to-end encryption.'],
    tp_pull: ['已換成雲端較新的資料（{d}）', '已换成云端较新的数据（{d}）', 'クラウドの新しいデータに切り替えました（{d}）', '클라우드의 최신 데이터로 교체했습니다 ({d})', 'Switched to the newer cloud data ({d})'],
    tp_undo: ['復原', '恢复', '元に戻す', '되돌리기', 'Undo'],
    tp_stop: ['雲端存檔已在另一台裝置刪除，這台已停止同步', '云端存档已在另一台设备删除，这台已停止同步', 'クラウドのセーブは別の端末で削除されました。この端末の同期を止めました', '다른 기기에서 클라우드 저장본이 삭제되어 이 기기의 동기화를 중지했습니다', 'The cloud save was deleted on another device; syncing stopped here'],
    ov_pull: ['正在取回雲端的資料… {p}%', '正在取回云端的数据… {p}%', 'クラウドのデータを取得中… {p}%', '클라우드 데이터를 가져오는 중… {p}%', 'Getting your cloud data… {p}%'],
    ov_keep: ['請先不要關閉這個畫面', '请先不要关闭这个页面', 'この画面を閉じないでください', '이 화면을 닫지 마세요', 'Please keep this screen open'],
    ov_slow: ['連線比較慢。可以繼續等，或先不取回、直接進去——這台的資料不會動。', '连接比较慢。可以继续等，或先不取回、直接进去——这台的数据不会动。', '接続が遅いようです。このまま待つか、取得せずに開けます（この端末のデータは変わりません）。', '연결이 느려요. 계속 기다리거나, 가져오지 않고 바로 들어갈 수 있어요(이 기기의 데이터는 그대로예요).', 'The connection is slow. Keep waiting, or skip for now and go in — nothing on this device changes.'],
    ov_skip: ['先不取回，直接進去', '先不取回，直接进去', '取得せずに開く', '가져오지 않고 들어가기', 'Skip for now'],
    tp_skip: ['這次先不取回雲端的資料，這台的資料沒有動。之後可以到「雲端存檔」再取回。', '这次先不取回云端的数据，这台的数据没有动。之后可以到「云端存档」再取回。', '今回はクラウドのデータを取得しませんでした。この端末のデータはそのままです。あとで「クラウドセーブ」から取得できます。', '이번에는 클라우드 데이터를 가져오지 않았어요. 이 기기의 데이터는 그대로예요. 나중에 「클라우드 저장」에서 가져올 수 있어요.', 'Skipped getting your cloud data this time. Nothing on this device changed; you can get it later from Cloud save.'],
    e_net: ['連不上雲端', '连不上云端', 'クラウドに接続できません', '클라우드에 연결할 수 없습니다', 'Cannot reach the cloud'],
    e_stale: ['收到較早的同步結果，已保留這台的資料。請重新同步。', '收到较早的同步结果，已保留这台的数据。请重新同步。', '古い同期結果を受信したため、この端末のデータを保持しました。もう一度同期してください。', '이전 동기화 결과가 도착해 이 기기의 데이터를 유지했어요. 다시 동기화해 주세요.', 'An older sync result arrived. This device kept its data. Please sync again.'],
    e_big: ['存檔太大', '存档太大', 'セーブが大きすぎます', '저장본이 너무 큽니다', 'The save is too large'],
    e_full: ['雲端空間滿了（每個帳號 {mb} MB），這台的資料沒有被更動', '云端空间满了（每个账号 {mb} MB），这台的数据没有被更动', 'クラウドの容量がいっぱいです（1 アカウント {mb} MB）。この端末のデータは変更されていません', '클라우드 용량이 가득 찼습니다(계정당 {mb} MB). 이 기기의 데이터는 바뀌지 않았습니다', 'Cloud storage is full ({mb} MB per account). Nothing on this device was changed'],
    e_old: ['這個瀏覽器太舊，解不開存檔', '这个浏览器太旧，解不开存档', 'このブラウザは古く、セーブを展開できません', '브라우저가 오래되어 저장본을 풀 수 없습니다', 'This browser is too old to unpack the save'],
    e_bad: ['雲端存檔不完整，這台的資料沒有被更動', '云端存档不完整，这台的数据没有被更动', 'クラウドのセーブが不完全です。この端末のデータは変更していません', '클라우드 저장본이 불완전합니다. 이 기기의 데이터는 변경되지 않았습니다', 'The cloud save is incomplete; nothing on this device was changed'],
    e_undo: ['無法保存還原前的副本。請檢查裝置可用空間後重試。', '无法保存还原前的副本。请检查设备可用空间后重试。', '復元前のコピーを保存できません。空き容量を確認してください。', '복원 전 사본을 저장할 수 없습니다. 저장 공간을 확인해 주세요.', 'Could not save a recovery copy. Check device storage and try again.'],
    e_gen: ['請稍後再試', '请稍后再试', 'しばらくしてからお試しください', '잠시 후 다시 시도해 주세요', 'Please try again later'],
    b_hist: ['找回以前的存檔', '找回以前的存档', '以前のセーブを取り戻す', '이전 저장본 되찾기', 'Recover an earlier save'],
    ch_absent: ['雲端目前只剩舊版本','云端目前只剩旧版本','クラウドには以前の版のみあります','클라우드에는 이전 버전만 남았습니다','Only earlier saves remain'],
    b_create: ['用這台建立新存檔','用这台创建新存档','この端末から新規保存','이 기기로 새 저장본 만들기','Create from this device'],
    b_stop: ['關閉自動同步','关闭自动同步','自動同期をオフ','자동 동기화 끄기','Turn off automatic sync'],
    n_absent: ['個人副本留在這台。若想繼續同步，可以另行建立雲端存檔。','个人副本保留在本机。要继续同步，可以另建云端存档。','コピーは端末に残ります。同期する場合は新しいセーブを作成できます。','사본은 이 기기에 남습니다. 동기화하려면 새 저장본을 만들 수 있습니다.','Your copies stay on this device. To resume sync, you can create a new cloud save.'],
    cf_create: ['要將這台目前的角色、聊天、記憶和設定一起存到雲端，並恢復自動同步嗎？如果另一台先建立了存檔，會請你重新選擇。','要把这台当前的角色、聊天、记忆和设置一起存到云端，并恢复自动同步吗？如果另一台先创建了存档，会请你重新选择。','端末のキャラクター、チャット、記憶と設定をクラウドに保存して、自動同期を再開しますか？別の端末が先に保存した場合はもう一度確認します。','이 기기의 캐릭터, 대화, 기억과 설정을 클라우드에 저장하고 자동 동기화를 다시 시작할까요? 다른 기기에서 먼저 저장하면 다시 확인합니다.','Save the characters, chats, memories and settings on this device to the cloud and resume automatic sync? If another device saves first, you will be asked to review it.'],
    h_choose: ['挑選項目會保留現有資料。挑選文字檔、待辦、私聊、記憶或世界書時，會下載新舊兩版資料庫在本機比對。記憶另查兩版設定。整份還原會替換這台裝置的資料。','挑选项目会保留现有数据。挑选文本文件、待办、私聊、记忆或世界书时，会下载新旧两版数据库在本机比对。记忆另查两版设置。整份恢复会替换这台设备上的资料。','個別に選ぶと今のデータが残ります。文書、タスク、個別チャット、記憶、世界書は新旧のデータベースをダウンロードして端末で比較します。記憶は両方の設定も確認します。全体の復元はこの端末の内容を置き換えます。','항목을 선택하면 현재 자료를 유지합니다. 문서, 할 일, 개인 메시지, 기억, 세계관 설정은 최신 및 이전 데이터베이스를 내려받아 이 기기에서 비교합니다. 기억은 두 버전의 설정도 확인합니다. 전체 복원은 이 기기의 데이터를 교체합니다.','Pick items to keep your work. Compare files, tasks, messages, memories and worldbook entries on this device by downloading both databases. Memories also require both settings files. Restoring a full save replaces local data.'],
    h_library: ['挑選世界書詞條','挑选世界书词条','世界書の項目を選ぶ','세계관 항목 선택','Choose worldbook entries'],
    h_memories: ['挑選手寫記憶','挑选手写记忆','手動で書いた記憶','직접 쓴 기억 선택','Choose manual memories'],
    h_messages: ['挑選我寫的訊息','挑选我写的消息','自分が書いたメッセージ','내가 쓴 메시지 선택','Choose my messages'],
    h_items: ['挑選文字檔與待辦','挑选文本文件和待办','文書とタスクを選ぶ','문서 및 할 일 선택','Choose files and tasks'],
    h_notes: ['挑選備忘錄','挑选备忘录','メモを選ぶ','메모 선택','Choose notes'],
    h_all: ['整份還原','整份恢复','全体を復元','전체 복원','Restore full save'],
    h_lead: ['雲端會保留以前的存檔版本。挑一份換回這台；有角色的版本會標出來。', '云端会保留以前的存档版本。挑一份换回这台；有角色的版本会标出来。', 'クラウドには以前のセーブが残っています。この端末に戻したいものを選んでください。キャラがいる版は目立たせています。', '클라우드에 이전 저장본이 보관되어 있습니다. 이 기기로 되돌릴 것을 고르세요. 캐릭터가 있는 버전은 강조됩니다.', 'The cloud keeps earlier versions of your save. Pick one to bring back to this device; versions with characters are highlighted.'],
    h_load: ['正在讀取以前的存檔…', '正在读取以前的存档…', '以前のセーブを読み込み中…', '이전 저장본을 불러오는 중…', 'Loading earlier saves…'],
    h_none: ['還沒有以前的版本。之後每次雲端存檔被換掉或刪掉，都會先留一份在這裡。', '还没有以前的版本。之后每次云端存档被换掉或删掉，都会先留一份在这里。', '以前の版はまだありません。今後クラウドのセーブが置き換えられたり削除されたりするたびに、ここに残ります。', '아직 이전 버전이 없습니다. 앞으로 클라우드 저장본이 교체되거나 삭제될 때마다 여기에 남습니다.', 'No earlier versions yet. From now on, each time the cloud save is replaced or deleted, a copy is kept here.'],
    h_old: ['伺服器還沒更新，暫時還不能找回以前的存檔。這台的資料沒有被更動。', '服务器还没更新，暂时还不能找回以前的存档。这台的数据没有被更动。', 'サーバーがまだ更新されていないため、以前のセーブはまだ取り戻せません。この端末のデータは変更していません。', '서버가 아직 업데이트되지 않아 이전 저장본을 아직 되찾을 수 없습니다. 이 기기의 데이터는 변경되지 않았습니다.', 'The server has not been updated yet, so earlier saves cannot be recovered for now. Nothing on this device was changed.'],
    h_login: ['要先登入帳號，才能找回雲端上以前的存檔。', '要先登录账号，才能找回云端上以前的存档。', 'クラウドの以前のセーブを取り戻すには、先にログインしてください。', '클라우드의 이전 저장본을 되찾으려면 먼저 로그인하세요.', 'Sign in first to recover earlier saves from the cloud.'],
    h_good: ['有角色', '有角色', 'キャラあり', '캐릭터 있음', 'Has characters'],
    cf_hist: ['這台現在的資料會換成 {t} 的那一份，接著同步到雲端。', '这台现在的数据会换成 {t} 的那一份，接着同步到云端。', 'この端末のデータを {t} の版に置き換え、そのあとクラウドに同期します。', '이 기기의 데이터를 {t} 버전으로 교체한 뒤 클라우드에 동기화합니다.', 'This device will be replaced with the version from {t}, then synced to the cloud.'],
    tp_hist: ['已找回 {t} 的存檔', '已找回 {t} 的存档', '{t} のセーブを取り戻しました', '{t} 저장본을 되찾았습니다', 'Recovered the save from {t}'],
    unknown: ['另一台裝置', '另一台设备', '別の端末', '다른 기기', 'another device']
  };
  function lang() { let l = ''; try { l = localStorage.getItem('warmth.lang') || ''; } catch (e) { l = ''; } return LANGS.indexOf(l) >= 0 ? l : 'zh-Hant'; }
  function t(k, v) { const a = T[k]; let s = a ? a[LANGS.indexOf(lang())] || a[0] : k; if (v) Object.keys(v).forEach(function (x) { s = s.split('{' + x + '}').join(String(v[x])); }); return s; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // ---------------------------------------------------------------- 小工具
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* 略過 */ } }
  function jget(k) { try { return JSON.parse(lsGet(k) || 'null'); } catch (e) { return null; } }
  function mkErr(code, msg, status) { const e = new Error(msg || code); e.code = code; e.status = status || 0; return e; }
  const enc = function (s) { return new TextEncoder().encode(s); };
  const dec = function (b) { return new TextDecoder().decode(b); };
  function fmtSize(n) { n = Number(n) || 0; return n >= 1048576 ? (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function fmtTime(ts) { const d = new Date(ts); if (isNaN(d)) return ''; try { return d.toLocaleString(lang(), { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return d.toLocaleString(); } }
  function scope() { const I = W.YWIdn; return (I && I.scope) || 'origin'; }
  // 這次啟動沒有完整讀到這台的存檔（index.app.js 存檔保護，L.ok＝false）：不上傳、也不下載，免得拿空的資料庫去比對或覆蓋
  function local() { const L = W.__yuwenLocal; return L && L.files && L.flush && L.put && L.ok !== false ? L : null; }
  async function token() {
    const auth=W.YowenID, owner=W.YWIdn;
    if (!auth?.accessToken || W.ywLock?.writable?.()===false || owner?.isCurrent?.()===false) return '';
    try {
      const value=await auth.accessToken();
      if (W.ywLock?.writable?.()===false || owner?.isCurrent?.()===false || (typeof owner?.account==='string' && uidOf(value)!==owner.account)) return '';
      return value || '';
    } catch { return ''; }
  }
  function uidOf(tok) { try { let p = String(tok).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); while (p.length % 4) p += '='; return String(JSON.parse(atob(p)).sub || ''); } catch (e) { return ''; } }
  function device() {
    let d = jget(K_DEV);
    if (!d || !d.id) {
      const u = navigator.userAgent, ipad = /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1);
      const os = /iPhone/.test(u) ? 'iPhone' : ipad ? 'iPad' : /Android/.test(u) ? 'Android' : /Macintosh/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : /Linux/.test(u) ? 'Linux' : 'Web';
      const br = /Edg\//.test(u) ? 'Edge' : /CriOS|Chrome\//.test(u) ? 'Chrome' : /FxiOS|Firefox\//.test(u) ? 'Firefox' : /Safari\//.test(u) ? 'Safari' : '';
      const a = new Uint8Array(8); crypto.getRandomValues(a);
      d = { id: Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''), name: br ? os + ' · ' + br : os };
      lsSet(K_DEV, JSON.stringify(d));
    }
    return d;
  }
  async function pool(items, n, fn) {
    let i = 0, failure;
    const run = async function () {
      while (!failure && i < items.length) {
        try { await fn(items[i++]); } catch (error) { failure = failure || error || mkErr('SAVE_HTTP'); }
      }
    };
    const ws = []; for (let k = 0; k < Math.min(n, items.length); k++) ws.push(run());
    await Promise.all(ws);
    if (failure) throw failure;
  }

  // 清單仍逐路徑保存。相同內容只傳一次，讀舊存檔時分開驗證原檔和 gzip。
  function validHash(h) { return typeof h === 'string' && /^[a-f0-9]{64}$/.test(h); }
  function transferPlan(items, download) {
    const lengths = new Map(), groups = new Map();
    let total = 0;
    for (const f of items) {
      if (!validHash(f.h) || !Number.isSafeInteger(f.n) || f.n < 0 ||
          (f.z != null && ![0, 1, false, true].includes(f.z)) ||
          (lengths.has(f.h) && lengths.get(f.h) !== f.n)) throw mkErr('SAVE_CORRUPT');
      lengths.set(f.h, f.n);
      total += f.n;
      if (!Number.isSafeInteger(total)) throw mkErr('SAVE_CORRUPT');
      const key = f.h + (download && f.z ? '.gz' : '');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(f);
    }
    return { batches: Array.from(groups.values()), total };
  }
  function reusableFile(f) {
    return f.p !== '#ls' && !f.p.startsWith('sqlite:') && !/(^|\/)secret\.key$/i.test(f.p) && !f.p.includes('/tts/');
  }

  // ---------------------------------------------------------------- 雲端（Supabase REST／Storage）
  // A session can end during token refresh, response decoding, or between
  // independent file transfers. An abort alone doesn't cover these gaps.
  let sessionEpoch = 0, comparison = null;
  // A selective copy cannot choose a winner in a whole-save conflict.
  // Keep the stop across restarts, even if the old receipt matches the head.
  const K_REVIEW = 'warmth.cloud.review';
  const reviewOwner = () => JSON.stringify([S.uid,scope()]);
  function heldForReview() { return !!S.uid && lsGet(K_REVIEW) === reviewOwner(); }
  const activeTransfers = new Set();
  function assertSession(epoch) {
    if (epoch !== sessionEpoch || W.ywLock?.writable?.() === false || W.YWIdn?.isCurrent?.() === false)
      throw mkErr('SAVE_AUTH');
  }
  function retryDelay(r) {
    const value = r.headers?.get?.('retry-after')?.trim();
    if (!value || ![429,503].includes(r.status)) return 0;
    const delay = /^\d+$/.test(value) ? Number(value)*1000 : Date.parse(value)-Date.now();
    return Number.isFinite(delay) ? Math.min(86400000,Math.max(0,delay)) : 0;
  }
  async function http(method, path, body, headers, read, probe) {
    const epoch = sessionEpoch;
    const tok = await token();
    assertSession(epoch);
    if (probe && !probe.accept(uidOf(tok))) throw mkErr('SAVE_SKIP');
    if (!tok || (S.uid && uidOf(tok) !== S.uid)) throw mkErr('SAVE_AUTH');
    const h = Object.assign({ authorization: 'Bearer ' + tok }, headers || {}); if (APIKEY) h.apikey = APIKEY;
    let r;
    // 雲端不回應時不要一直等：查詢最多等 20 秒、下載最多 120 秒、上傳最多 300 秒（很慢的網路也下載得完），到時間就當成連不上。
    // 取回雲端資料時（整個畫面蓋著進度）使用者按了「先不取回」，正在等的請求也一起停。
    const ctl = typeof AbortController === 'function' ? new AbortController() : null, mine = probe?.controller || pullCtl || comparison?.transfer;
    const tm = ctl ? setTimeout(function () { ctl.abort(); }, !/^\/storage\//.test(path) ? 20000 : method === 'GET' ? 120000 : 300000) : 0;
    const stop = function () { if (ctl) ctl.abort(); };
    if (mine && ctl) { if (mine.signal.aborted) ctl.abort(); else mine.signal.addEventListener('abort', stop, { once: true }); }
    let j = null;
    if (ctl) activeTransfers.add(ctl);
    try {
      r = await W.fetch(SB + path, { method: method, headers: h, body: body, signal: ctl ? ctl.signal : undefined });
      // 收到標頭時檔案可能仍在下載，取消與逾時要涵蓋讀完整個回應。
      if (r.ok) {
        if (read === 'bytes') return new Uint8Array(await r.arrayBuffer());
        if (read === 'json') return await r.json();
        return r;
      }
      try { j = await r.json(); } catch (e) {
        if (ctl && ctl.signal.aborted) throw e;
      }
    } catch (e) {
      if (mine && mine.signal.aborted) throw mkErr('SAVE_SKIP');
      if (e && e.name === 'SyntaxError') throw mkErr('SAVE_HTTP', '雲端傳回的資料格式不正確');
      throw mkErr('SAVE_NET');
    } finally {
      clearTimeout(tm);
      if (ctl) activeTransfers.delete(ctl);
      if (mine && ctl) mine.signal.removeEventListener('abort', stop);
      assertSession(epoch);
    }
    if (r.status === 429 || r.status === 503)
      throw Object.assign(mkErr('SAVE_HTTP', '', r.status), { retryAfter:retryDelay(r) });
    const msg = String((j && (j.message || j.error)) || r.statusText || ''), m = /^([A-Z][A-Z_]+):\s*(.*)$/.exec(msg);
    if (m) throw mkErr(m[1], m[2], r.status);
    if (/^\/storage\//.test(path)) {
      if (/bucket not found/i.test(msg)) throw mkErr('SAVE_UNAVAILABLE', msg, r.status);
      if (r.status === 404 || String(j && j.statusCode) === '404' || /not.?found/i.test(msg)) throw mkErr('SAVE_MISSING', msg, 404);
    }
    if (r.status === 404 && /^\/rest\//.test(path)) throw mkErr('SAVE_UNAVAILABLE', msg, 404);
    if (j && j.code === 'PGRST202') throw mkErr('SAVE_UNAVAILABLE', msg, r.status);
    if (r.status === 401 || r.status === 403) throw mkErr(/^\/storage\//.test(path) && /bucket/i.test(msg) ? 'SAVE_UNAVAILABLE' : 'SAVE_AUTH', msg, r.status);
    throw mkErr(r.status === 404 ? 'SAVE_MISSING' : 'SAVE_HTTP', msg, r.status);
  }
  function rpc(name, args, probe) { return http('POST', '/rest/v1/rpc/' + name, JSON.stringify(args || {}), { 'content-type': 'application/json' }, 'json', probe); }
  const objPath = function (p) { return p.split('/').map(encodeURIComponent).join('/'); };
  function oldBlob(o, cutoff) {
    const at = Date.parse(o.updated_at || o.created_at || '');
    return o.id != null && at > 0 && at < cutoff;
  }
  async function stList(prefix, older) {
    const out = new Set(), cutoff = Date.now() - 864e5;
    await stListRaw(prefix, function (o) {
      if (o.id !== null) out.add(o.name);
      if (older && oldBlob(o, cutoff)) older.push(o.name);
    });
    return out;
  }
  function stPut(path, bytes) { return http('POST', '/storage/v1/object/' + BUCKET + '/' + objPath(path), bytes, { 'content-type': 'application/octet-stream', 'x-upsert': 'true', 'cache-control': '3600' }); }
  // Storage 的「上傳」policy 也檢查帳號總量（20261209_warmth_save_quota.sql）：被擋時回的是 403 row-level security，
  // 和「沒登入」長得一樣，所以這裡分辨一下。
  const isRls = function (e) { return !!e && (e.code === 'SAVE_AUTH' || e.code === 'SAVE_HTTP') && /row-level security|violates/i.test(String(e.message || '')); };
  async function quotaErr() {
    let u = null; try { u = await rpc('warmth_save_usage', {}); } catch (e) { u = null; }
    const err = mkErr('SAVE_FULL', 'quota');
    err.mb = u && u.max_bytes ? Math.round(u.max_bytes / 1048576) : 700;
    return err;
  }
  // 小號刪掉、或換了身分範圍之後，雲端還留著沒有存檔指著的資料夾：只刪放超過一天的檔案（別台可能正在第一次上傳）
  const K_GC = 'warmth.cloud.gc';
  async function stListRaw(prefix, visit) {
    const epoch = sessionEpoch, out = [];
    for (let off = 0; ; off += 1000) {
      const L = await http('POST', '/storage/v1/object/list/' + BUCKET, JSON.stringify({ prefix: prefix, limit: 1000, offset: off, sortBy: { column: 'name', order: 'asc' } }), { 'content-type': 'application/json' }, 'json');
      if (!Array.isArray(L)) throw mkErr('SAVE_HTTP', '雲端檔案清單格式不正確');
      assertSession(epoch);
      for (const o of L) {
        if (!o || typeof o.name !== 'string' || !o.name) continue;
        if (visit) visit(o); else out.push(o);
      }
      if (L.length < 1000) break;
    }
    return out;
  }
  // 清 Storage 時「不能刪」的名單：現在這份＋伺服器上每個保留的舊版本用到的檔案（只認 sha256，不管有沒有 .gz）。
  // 讀不到名單（伺服器還沒更新、連線失敗）→ 一個都不刪：留著多佔一點空間，總比刪掉以後找不回來好。
  function validScope(sc) {
    return typeof sc === 'string' && /^(?:origin|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.test(sc);
  }
  function pickDrop(names, keepHashes, current) {
    if (!Array.isArray(keepHashes) || !keepHashes.every(validHash)) return [];
    const keep = new Set(keepHashes), out = [];
    // 剛寫入的存檔也應在伺服器的保留清單裡。清單落後或缺漏時，整批延後清理。
    if (current && !current.every(f => keep.has(f.h))) return [];
    for (const n of names) {
      if (typeof n === 'string' && /^[a-f0-9]{64}(?:\.gz)?$/.test(n) && !keep.has(n.slice(0, 64))) out.push(n);
    }
    return out;
  }
  async function keptHashes(sc) {
    try { const a = await rpc('warmth_save_history_blobs', { p_scope: sc }); return Array.isArray(a) ? a : null; } catch (e) { return null; }
  }
  async function gcOrphans(force) {
    if (!S.uid) return 0;
    const epoch = sessionEpoch;
    const last = Number(lsGet(K_GC + ':' + S.uid)) || 0;
    if (!force && Date.now() - last < 7 * 864e5) return 0;
    lsSet(K_GC + ':' + S.uid, String(Date.now()));
    const u = await rpc('warmth_save_usage', {});
    if (!Array.isArray(u?.scopes) || !u.scopes.every(validScope)) return 0;
    const keep = new Set(u.scopes.concat([scope()]));
    const old = Date.now() - 864e5, drop = [];
    assertSession(epoch);
    const dirs = (await stListRaw(S.uid + '/')).filter(function (o) { return o.id === null && validScope(o.name) && !keep.has(o.name); });
    for (const d of dirs) {
      assertSession(epoch);
      const base = S.uid + '/' + d.name + '/b', cand = [];
      (await stListRaw(base)).forEach(function (o) {
        if (oldBlob(o, old)) cand.push(o.name);
      });
      if (!cand.length) continue;
      assertSession(epoch);
      // 存檔刪了，舊版本可能還在。列完檔案再取得最新的保留清單。
      pickDrop(cand, await keptHashes(d.name)).forEach(function (n) { drop.push(base + '/' + n); });
    }
    assertSession(epoch);
    if (drop.length) await stDel(drop);
    return drop.length;
  }
  function stGet(path) { return http('GET', '/storage/v1/object/authenticated/' + BUCKET + '/' + objPath(path), undefined, undefined, 'bytes'); }
  async function stDel(paths) {
    const epoch = sessionEpoch;
    for (let i = 0; i < paths.length; i += 100) {
      assertSession(epoch);
      await http('DELETE', '/storage/v1/object/' + BUCKET, JSON.stringify({ prefixes: paths.slice(i, i + 100) }), { 'content-type': 'application/json' });
    }
  }

  // ---------------------------------------------------------------- 這台的資料
  const hcache = new WeakMap();
  async function sha(bytes) {
    const c = hcache.get(bytes); if (c) return c;
    const b = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    let h = '';
    if (typeof b.toHex === 'function') h = b.toHex();
    else for (let i = 0; i < b.length; i++) h += ('0' + b[i].toString(16)).slice(-2);
    hcache.set(bytes, h); return h;
  }
  function pipe(bytes, Stream) { return new Response(new Blob([bytes]).stream().pipeThrough(new Stream('gzip'))).arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
  // 在讀取途中檢查解壓縮長度，損毀的備份不能無限制地展開。
  async function unpackFile(bytes, expected, check) {
    const reader = new Blob([bytes]).stream().pipeThrough(new W.DecompressionStream('gzip')).getReader();
    const chunks = [];
    let n = 0;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        check();
        if (done) break;
        n += value.byteLength;
        if (n > expected) throw mkErr('SAVE_CORRUPT');
        chunks.push(value);
      }
      if (n !== expected) throw mkErr('SAVE_CORRUPT');
    } catch (e) {
      try { await reader.cancel(); } catch (_) { /* 保留原本的錯誤 */ }
      check();
      throw mkErr('SAVE_CORRUPT');
    } finally { reader.releaseLock(); }
    if (chunks.length === 1) return chunks[0];
    const out = new Uint8Array(n);
    let offset = 0;
    for (const part of chunks) { out.set(part, offset); offset += part.byteLength; }
    return out;
  }
  function isShared(k) { const I = W.YWIdn; return I && typeof I.shared === 'function' ? !!I.shared(k) : SHARED_FALLBACK.test(k); }
  // 夢境（os/dream-store.js）搬進資料庫之後（index.app.js 的 YWDreamDB.peek() 說 'db'）：夢跟著資料庫的虛擬檔案上傳，
  // localStorage 裡搬家前的那一份只留在這台：不上傳，取回時也不被雲端的蓋掉。還沒搬的（舊版、搬移失敗）照舊上傳、照舊取回。
  // 雲端那份沒有夢的鍵時，一律不刪這台的（可能是已經搬進資料庫的裝置上傳的；這台的夢下次打開會加進資料庫）。HANDOVER 7ax
  const DREAM_LS = /^warmth\.dream\.(v1|archive\.v1)$/;
  function dreamInDb() { try { return W.YWDreamDB?.peek?.() === 'db'; } catch (_) { return false; } }   // peek＝只看、不觸發搬移（不改資料庫）
  function requireVault(k) {
    // 缺少帳號對應或遮蔽規則時，無法判斷是否應使用帶帳號前綴的記錄。
    if ((k === 'warmth.connect.servers' || k.startsWith('warmth.local.mcp-account.')) &&
        typeof W.WMCPVault?.inspectUrl !== 'function') throw mkErr('SAVE_LOCAL');
  }
  function physicalKey(k) {
    requireVault(k);
    return W.WMCPVault?.physicalKey ? W.WMCPVault.physicalKey(k) : k;
  }
  // 出錯的快照不可當成一份空設定上傳。讀取本機舊值也必須成功，才能在還原中斷時完整回復。
  function readSetting(key, required) {
    try {
      const value = localStorage.getItem(key);
      if (required && value == null) throw Error();
      return value;
    } catch (_) { throw mkErr('SAVE_LOCAL'); }
  }
  function lsKeys() {
    const keys = new Set(), skipDream = dreamInDb();
    try {
      const visible = W.YWIdn?.keys ? W.YWIdn.keys() :
        Array.from({length:localStorage.length},(_,i)=>localStorage.key(i));
      for (const raw of visible) {
        if (typeof raw !== 'string') throw Error();
        requireVault(raw);
        const k=W.WMCPVault?.logicalKey ? W.WMCPVault.logicalKey(raw) : raw;
        if (k!=null && !isShared(k) && !EXCL.test(k) && !(skipDream && DREAM_LS.test(k))) keys.add(k);
      }
    } catch (_) { throw mkErr('SAVE_LOCAL'); }
    return [...keys].sort();
  }
  // 網址檢查與加密共用同一份規則。若更新不完整，不能把未處理的網址寫入備份。
  function serviceAddress(raw) {
    if (typeof raw !== 'string' || !raw) return null;
    if (typeof W.WMCPVault?.inspectUrl !== 'function') throw mkErr('SAVE_LOCAL');
    return W.WMCPVault.inspectUrl(raw);
  }
  function serviceBase(raw) {
    const base = serviceAddress(raw)?.publicBase || '';
    return base.includes('~device-key~') ? '' : base;
  }
  function mcpPublicUrl(raw) { return serviceAddress(raw)?.publicUrl || ''; }
  // mine 是這台裝置現有的設定。復原時只允許同一個服務沿用憑證。
  function secretFix(k, v, mine, restoring) {
    if (!Object.hasOwn(SECRET,k) || v == null) return v;
    const d = SECRET[k];
    let o; try { o = JSON.parse(v); } catch (e) { return null; }
    const isObj = function (x) { return !!x && typeof x === 'object' && !Array.isArray(x); };
    const put = function (x, m) {
      let y = { ...x };
      if (k === 'warmth.ncm.cloud' || k === 'warmth.sing.server') {
        const field = k === 'warmth.ncm.cloud' ? 'base' : 'url';
        const base = serviceBase(y[field]);
        if (!base || !isObj(m) || base !== serviceBase(m[field])) m = null;
        y = { [field]:base };
      } else if (k === 'warmth.ocr') {
        // 讀字服務會用到登入授權。網址留在這台，不能由另一份備份改寫。
        if (Object.hasOwn(y,'server') || m?.server) y.server = typeof m?.server === 'string' ? m.server : '';
        // 本機明確選擇的辨識方式優先，避免另一台裝置開啟遠端傳圖或改用個人計費金鑰。
        if (m?.w3 === 1) {
          for (const field of ['w3','mode','modeAuto','local','engine','model']) {
            if (Object.hasOwn(m,field)) y[field]=m[field]; else delete y[field];
          }
        }
      } else if (k === 'warmth.connect.servers') {
        const url = mcpPublicUrl(y.url);
        // HTTP 工具的定義會同步。內容和這台不一樣時，不沿用這台給過角色的自動授權。
        if (m?.connectionId && JSON.stringify([m.rest,m.authName]) !== JSON.stringify([y.rest,y.authName])) { m = {...m}; delete m.connectionId; }
        if (!m || !url || mcpPublicUrl(m.url) !== url || (m.via || 'relay') !== (y.via || 'relay') ||
            (m.transport || 'http') !== (y.transport || 'http') || m.authType !== y.authType ||
            (m.authName || '') !== (y.authName || '') ||
            (m.protocol || 'legacy') !== (y.protocol || 'legacy') || m.marketId !== y.marketId) m = null;
        y.url = m ? m.url : url;
        delete y.builtin;
        // 開啟的連線進入萬物互聯就會自動探測。新來源不沿用另一台的啟用決定。
        if (m?.on === false || (restoring && ((y.on && m?.on !== true) ||
            (!m && (!url || url.includes('~device-key~')))))) y.on = false;
      }
      d.fields.forEach(function (f) { if (isObj(m) && m[f] != null && m[f] !== '') y[f] = m[f]; else delete y[f]; });
      return y;
    };
    if (!d.list) return isObj(o) ? JSON.stringify(put(o, mine)) : null;
    if (!Array.isArray(o) || !o.every(x=>x===null || isObj(x))) return null;
    const byId = new Map(); (Array.isArray(mine) ? mine : []).forEach(function (m) { if (isObj(m) && m.id != null) byId.set(String(m.id), m); });
    return JSON.stringify(o.map(function (x) { return x===null ? null : put(x, x.id != null ? byId.get(String(x.id)) : null); }));
  }
  function secretMine(k, previous) {
    if (!Object.hasOwn(SECRET,k)) return null;
    try { return JSON.parse(previous || 'null'); } catch (e) { return null; }
  }
  // 已提交的角色設定及版本可備份。編輯中的本機草稿永不輸出，也不接受舊備份的草稿。
  function characterSources(value, localValue) {
    const records = value ? JSON.parse(value) : {};
    if (!records || typeof records !== 'object' || Array.isArray(records)) throw Error('角色設定格式錯誤');
    const fields = ['wip','wipOwner','wipAt','wipCheck'];
    for (const [id, rec] of Object.entries(records)) {
      if (!rec || typeof rec !== 'object' || Array.isArray(rec)) continue;
      for (const field of fields) delete rec[field];
      if (!Object.keys(rec).length) delete records[id];
    }
    for (const [id, rec] of Object.entries(JSON.parse(localValue || '{}'))) {
      if (!rec?.wip) continue;
      const next = Object.hasOwn(records,id) ? {...records[id]} : {};
      for (const field of fields) if (Object.hasOwn(rec,field)) next[field] = rec[field];
      Object.defineProperty(records,id,{value:next,enumerable:true,configurable:true});
    }
    return Object.keys(records).length ? JSON.stringify(records) : null;
  }
  // A missing cycle snapshot can mean the source device opted out. Never
  // interpret that omission as a request to wipe the destination's health log.
  function privateCycle() {
    return readSetting('warmth.local.cyclePrivate')==='1';
  }
  function cycleKey(k) { return k==='warmth.cycle' || k.startsWith('warmth.cycle.img.'); }
  function cycleSnapshot(value,local,photo) {
    const data=JSON.parse(value), mine=local ? JSON.parse(local) : {};
    if (![1,2].includes(data?.v) || !Array.isArray(data.periods) ||
        (data.v===2 && (!data.days || typeof data.days!=='object' || Array.isArray(data.days)))) throw Error('月汐備份不完整');
    const keys=new Set();
    for (const [day,r] of Object.entries(data.days || {})) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !r || typeof r!=='object' || Array.isArray(r)) throw Error('月汐紀錄格式錯誤');
      if (r.img) {
        const k='warmth.cycle.img.'+day+(/^[a-f0-9]{24}$/.test(r.imgKey || '') ? '.'+r.imgKey : '');
        if (!/^data:image\/(?:png|webp|jpe?g);base64,[A-Za-z0-9+/]+={0,2}$/i.test(photo(k) || '')) throw Error('月汐照片不完整');
        keys.add(k);
      }
    }
    const pin=mine?.privacy?.pin || mine?.pin || '';
    delete data.pin;
    delete data.ai;
    if (data.v===1) { if (pin) data.pin=pin; }
    else {
      data.privacy={widget:mine?.privacy?.widget || 'hide',pin};
      data.ai=mine?.ai || {mode:'chosen',decided:true,checked:true,asked:true,chars:{}};
    }
    return {text:JSON.stringify(data),keys};
  }
  // 工作空間只有釘選能跨裝置。不要帶出隨手記、排版、備份、附加欄位
  // 或這些操作的時間。舊版上傳的整份文件也只取釘選。
  const WORKSPACE = 'warmth.workspace.v1';
  function workspaceData(value) {
    if (typeof value !== 'string') return null;
    try {
      const d = JSON.parse(value);
      if (d?.v !== 1 || !Array.isArray(d.pins) || d.pins.length > 24) return null;
      const ids = new Set(), pins = [];
      for (const p of d.pins) {
        if (!['note','todo'].includes(p?.type) || typeof p.ref !== 'string' || !p.ref ||
            ids.has(p.type + ':' + p.ref)) return null;
        ids.add(p.type + ':' + p.ref);
        const pin = {type:p.type,ref:p.ref};
        if (Number.isSafeInteger(p.at) && p.at >= 0) pin.at = p.at;
        pins.push(pin);
      }
      // 第一次在新裝置寫隨手記不等於撤銷另一台的釘選。只有清空標記
      // 或新版只含 v、pins 的空清單才表示刻意移除了最後一項。
      const explicit = pins.length || d.pinsCleared === true || Object.keys(d).length === 2;
      return {doc:d,portable:explicit ? JSON.stringify({v:1,pins}) : null,pins};
    } catch (_) { return null; }
  }
  function applyPins(value, previous) {
    const data = workspaceData(value);
    if (!data?.portable) return previous;
    const mine = workspaceData(previous);
    if ((previous != null && !mine) || mine?.portable === data.portable) return previous;
    const d = mine?.doc || {v:1,scratch:'',layout:{hidden:[]},updatedAt:0};
    if (data.pins.length) delete d.pinsCleared;
    else d.pinsCleared = true;
    d.pins = data.pins.map(pin => {
      const prev = mine?.doc.pins.find(x => x.type === pin.type && x.ref === pin.ref);
      if (!prev) return pin;
      const local = {...prev,...pin};
      if (!Object.hasOwn(pin,'at')) delete local.at;
      return local;
    });
    return JSON.stringify(d);
  }
  function lsExport() {
    const o = {};
    const log=privateCycle() ? null : readSetting('warmth.cycle');
    const cycle=log && cycleSnapshot(log,null,key=>readSetting(key,true));
    lsKeys().forEach(function (k) {
      if (cycleKey(k)) {
        if (!cycle) return;
        if (k==='warmth.cycle') o[k]=cycle.text;
        else if (cycle.keys.has(k)) o[k]=readSetting(k,true);
        return;
      }
      const value = readSetting(physicalKey(k),true);
      const v = k === WORKSPACE ? workspaceData(value)?.portable :
        k === 'warmth.char.src' ? characterSources(value) : secretFix(k,value,null);
      if (v != null) o[k] = v;
    });
    return o;
  }
  function lsApply(o) {
    const changes = [];
    const log=privateCycle() ? null : o['warmth.cycle'];
    const cycle=typeof log==='string' && cycleSnapshot(log,readSetting('warmth.cycle'),k=>o[k]);
    const localKeys = new Set(lsKeys());
    for (const key of localKeys) {
      // 舊存檔可能早於工作空間。只有明確的空陣列才代表取消全部釘選。
      if (key === WORKSPACE || (cycleKey(key) && !cycle)) continue;
      if (!Object.hasOwn(o, key)) {
        if (DREAM_LS.test(key)) continue;
        const previous = readSetting(physicalKey(key),true);
        if (key==='warmth.ocr' && secretMine(key,previous)?.w3===1) continue;
        const next = key === 'warmth.char.src' ? characterSources(null,previous) : null;
        if (previous !== next) changes.push([physicalKey(key),previous,next]);
      }
    }
    const dreamDb = dreamInDb();
    for (const [key, value] of Object.entries(o)) {
      if (isShared(key) || EXCL.test(key) || typeof value !== 'string') continue;
      if (dreamDb && DREAM_LS.test(key)) continue;
      const previous = readSetting(physicalKey(key),localKeys.has(key));
      if (cycleKey(key) && (!cycle || (key!=='warmth.cycle' && !cycle.keys.has(key)))) continue;
      const next = key === WORKSPACE ? applyPins(value,previous) :
        key==='warmth.cycle' ? cycle.text :
        key === 'warmth.char.src' ? characterSources(value, previous) : secretFix(key, value, secretMine(key,previous),true);
      if (next !== null && next !== previous) changes.push([physicalKey(key), previous, next]);
    }
    if (cycle && changes.some(([k])=>k==='warmth.cycle')) {
      // A cached character summary belongs to the previous record revision.
      const key='warmth.cycle.share';
      changes.push([key,readSetting(key),JSON.stringify({v:1,mode:'chosen',chars:{},snap:{}})]);
    }
    const write = (key, value) => value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value);
    let applied = 0;
    function revert([key,previous,staged]) {
      if (key !== WORKSPACE) return write(key,previous);
      // 還原檔案要等 IndexedDB。期間若寫了隨手記，只撤回本次套用的釘選。
      const now = readSetting(key);
      if (now === staged) return write(key,previous);
      const current = workspaceData(now);
      if (!current || current.portable !== workspaceData(staged)?.portable) return;
      const prior = workspaceData(previous)?.doc;
      current.doc.pins = prior?.pins || [];
      if (prior?.pinsCleared === true) current.doc.pinsCleared = true;
      else delete current.doc.pinsCleared;
      write(key,JSON.stringify(current.doc));
    }
    const rollback = () => {
      let failure;
      while (applied > 0) {
        try { revert(changes[--applied]); } catch (e) { failure ||= e; }
      }
      if (failure) throw failure;
    };
    try {
      for (const [key, , next] of changes) { write(key, next); applied++; }
    } catch (error) { rollback(); throw error; }
    return rollback;
  }
  async function restoreLocal(localStore, files, settings) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    if (ctl) activeTransfers.add(ctl);
    let rollback;
    try {
      rollback = settings && lsApply(settings);
      await localStore.restoreFiles(files, true, ctl?.signal);
    } catch (error) {
      if (rollback) rollback();
      throw error;
    } finally {
      if (ctl) activeTransfers.delete(ctl);
    }
  }
  function manifestSignature(files, lsHash) {
    return sha(enc(files.map(function (f) { return f.p + '\n' + f.h; }).join('\n') + '\n#' + lsHash));
  }
  // WebCrypto copies the input. Keep at most four small copies and a
  // combined 1 MiB in flight. Larger media and SQL images run alone.
  // Preserve path order for current and historical manifest signatures.
  async function labelFiles(files,epoch) {
    const small=[];
    async function label(f) {
      if (epoch!==sessionEpoch) throw mkErr('SAVE_AUTH');
      f.h=await sha(f.bytes);
    }
    for (const f of files) {
      f.n=f.bytes.byteLength;
      f.h=hcache.get(f.bytes);
      if (!f.h) {
        if (f.n>262144) await label(f);
        else small.push(f);
      }
    }
    await pool(small,4,label);
  }
  async function snapshot() {
    const epoch = sessionEpoch, owner = S.uid, identity = scope(), receipt = lsGet(K_REC);
    const L = local(); if (!L) throw mkErr('SAVE_LOCAL');
    await L.flush();
    assertSession(epoch);
    if (owner !== S.uid || identity !== scope() || L !== local()) throw mkErr('SAVE_AUTH');
    const generation = edits;
    const files = [];
    // A client with a newer cloud script and an old app bundle must never
    // silently fall back to uploading a database and its decryption key.
    if (!L.portableFiles && [...L.files.keys()].some(p => /(^|\/)secret\.key$/i.test(p))) throw mkErr('SAVE_LOCAL');
    const source = L.portableFiles ? L.portableFiles() : L.files;
    source.forEach(function (bytes, p) { if (String(p).indexOf('/tts/') < 0) files.push({ p: String(p), bytes: bytes }); });
    files.sort(function (a, b) { return a.p < b.p ? -1 : a.p > b.p ? 1 : 0; });
    // Capture settings alongside the file references, before the first
    // asynchronous digest. Edits during hashing belong to the next revision.
    const lsObj = lsExport(), lb = enc(JSON.stringify(lsObj, Object.keys(lsObj).sort()));
    await labelFiles(files,epoch);
    assertSession(epoch);
    const ls = { p: '#ls', bytes: lb, h: await sha(lb), n: lb.byteLength };
    const sig = await manifestSignature(files, ls.h);
    assertSession(epoch);
    if (owner !== S.uid || identity !== scope() || L !== local()) throw mkErr('SAVE_AUTH');
    assertReceipt(receipt);
    return { files, ls, sig, lsObj, generation, owner, identity, epoch, receipt };
  }
  // 空白保護需要可靠的計數，缺少摘要不能當成一份空存檔。
  async function summary() {
    const before=S.uid, identity=scope();
    if (W.YWIdn?.isCurrent?.()===false) throw mkErr('SAVE_AUTH');
    let r, data;
    try {
      r=await W.fetch('/api/home/summary?view=cloud',{cache:'no-store'});
      if (r.status===404) {
        // 已快取的舊殼層還沒有摘要端點。任一請求失敗，保留兩側資料。
        const [actors,rooms,boot]=await Promise.all(['/api/characters','/api/conversations','/api/bootstrap'].map(async path=>{
          const old=await W.fetch(path,{cache:'no-store'});
          if (!old.ok) throw mkErr('SAVE_LOCAL');
          return old.json();
        }));
        if (!Array.isArray(actors) || !Array.isArray(rooms) || !boot?.user || typeof boot.providersConfigured!=='boolean')
          throw mkErr('SAVE_LOCAL');
        const chars=actors.filter(ch=>ch && ch.kind!=='npc').length;
        data={chars,convs:rooms.length,last:rooms.reduce((n,room)=>Math.max(n,Number(room.lastMessageAt||0)),0),
          fresh:!chars && !boot.providersConfigured && !boot.user.name && !boot.user.nickname};
      } else {
        if (!r.ok) throw mkErr('SAVE_LOCAL');
        data=await r.json();
      }
    } catch { throw mkErr('SAVE_LOCAL'); }
    if (before!==S.uid || identity!==scope() || W.YWIdn?.isCurrent?.()===false) throw mkErr('SAVE_AUTH');
    if (!data || !Number.isSafeInteger(data.chars) || data.chars<0 ||
        !Number.isSafeInteger(data.convs) || data.convs<0 || !Number.isFinite(data.last) ||
        typeof data.fresh!=='boolean') throw mkErr('SAVE_LOCAL');
    return {chars:data.chars,convs:data.convs,last:data.last,fresh:data.fresh};
  }

  // 空白保護：一邊什麼都沒有（0 位角色、0 段對話）、另一邊有的時候，不自動上傳或下載，改成讓使用者選
  function localEmpty(sum) { return !!sum && sum.chars === 0 && sum.convs === 0; }
  function cloudHas(c) { const m = c && c.summary; return !!m && ((Number(m.chars) || 0) > 0 || (Number(m.convs) || 0) > 0); }
  function cloudEmpty(c) { const m = c && c.summary; return !!m && !(Number(m.chars) || 0) && !(Number(m.convs) || 0); }
  async function safeAutoPull(meta, reason, snap) {
    const sum = await summary();
    assertOwner(snap);
    if (cloudEmpty(meta) && sum.chars != null && !localEmpty(sum)) { console.warn('[雲端存檔] 雲端那一份是空的、這台有資料：不自動換，讓使用者選'); return choose('conflict', meta, null, reason); }
    return autoPull(snap,meta,reason);
  }

  // 被取代之前的那一份（留在這台，一格；IndexedDB 會照身分自動分開）
  function undoDb() { return new Promise(function (res, rej) { const q = indexedDB.open('warmth-cloud-undo', 1); q.onupgradeneeded = function () { q.result.createObjectStore('slot'); }; q.onsuccess = function () { res(q.result); }; q.onerror = function () { rej(q.error); }; }); }
  async function undoOp(mode, fn) { const db = await undoDb(); try { return await new Promise(function (res, rej) { const tx = db.transaction('slot', mode), rq = fn(tx.objectStore('slot')); tx.oncomplete = function () { res(rq && rq.result); }; tx.onerror = tx.onabort = function () { rej(tx.error); }; }); } finally { db.close(); } }
  const undoGet = function () { return undoOp('readonly', function (s) { return s.get('last'); }).catch(function () { return null; }); };
  const undoHas = function () { return undoOp('readonly', function (s) { return s.count('last'); }).then(function (n) { return n > 0; }, function () { return false; }); };

  // ---------------------------------------------------------------- 狀態
  const S = { state: 'signedout', pct: 0, msg: '', uid: '', cloud: null, snooze: false, pending: null, hasUndo: false };
  function rec() { const r = jget(K_REC); return r && S.uid && r.uid === S.uid ? r : null; }
  function setRec(rev, sig, updated) {
    lsSet(K_REC, JSON.stringify({ uid: S.uid, rev, sig: sig || '', at: Date.now(), updated: updated || '' }));
  }
  function isOn() { return !!S.uid && lsGet(K_ON) === S.uid; }
  function label() {
    const r = rec();
    if (S.state === 'signedout') return t('st_out');
    if (S.state === 'unavailable') return t('st_na');
    if (S.state === 'syncing') return t('st_sync', { p: Math.round(S.pct * 100) });
    if (S.state === 'error') return t('st_err', { m: S.msg || t('e_gen') });
    if (S.state === 'wait') return t('st_wait');
    if (!isOn()) return t('st_off');
    if (dirty) return t('st_pending');
    return r ? t('st_idle', { t: fmtTime(r.at) }) : t('st_ready');
  }
  function status() { const r = rec(); return { on: isOn(), state: isOn() && dirty && S.state === 'idle' ? 'pending' : S.state, at: r ? r.at : null, label: label(), cloud: S.cloud ? { rev: S.cloud.rev, size: S.cloud.size, device: S.cloud.device_name, at: S.cloud.updated_at } : null }; }
  function set(state, pct, msg) {
    S.state = state; S.pct = pct || 0; S.msg = msg || '';
    try { W.dispatchEvent(new CustomEvent('yw-cloud-change', { detail: status() })); } catch (e) { /* 略過 */ }
    paint();
  }

  // 使用者有沒有碰過 App（iframe 裡的操作也算）：用來分辨「人改的」和「背景自己寫的」
  let actAt = Number(lsGet(K_ACT) || 0) || 0, actSaved = actAt;
  // 只算真的由人觸發的事件（程式自己派發的不算）
  function markAct(e) { if (e && e.isTrusted === false) return; actAt = Date.now(); if (actAt - actSaved > 15000) { actSaved = actAt; lsSet(K_ACT, String(actAt)); } }
  function flushAct() { if (actAt !== actSaved) { actSaved = actAt; lsSet(K_ACT, String(actAt)); } }
  function recentActivation() {
    if (document.visibilityState === 'visible' && navigator.userActivation?.isActive) markAct();
  }
  function userActive(r) {
    recentActivation();
    return actAt > ((r && r.at) || 0);
  }
  // Observe each new frame at load time. A user can type before the
  // previous two-second poll would have attached. Reloads have new globals.
  function hook(win, depth) {
    try {
      if (!win.__ywclAct) {
        win.__ywclAct = 1;
        win.addEventListener('pointerdown', markAct, { capture: true, passive: true });
        win.addEventListener('keydown', markAct, { capture: true, passive: true });
        win.addEventListener('input', markAct, { capture: true, passive: true });
        if (depth < 3) win.document.addEventListener('load', function (e) {
          if (e.target?.localName === 'iframe') hook(e.target.contentWindow, depth + 1);
        }, { capture: true, passive: true });
      }
      if (depth < 3) for (let i = 0; i < win.frames.length; i++) hook(win.frames[i], depth + 1);
    } catch (e) { /* 不同源的框架碰不到：靠下面的 userActivation */ }
  }
  function attachActivity() { if (document.visibilityState !== 'hidden') hook(W, 0); }
  hook(W, 0);
  W.addEventListener('pageshow',attachActivity);
  W.addEventListener('wos:front',attachActivity);
  W.addEventListener('blur',recentActivation);
  document.addEventListener('visibilitychange',attachActivity);

  // ---------------------------------------------------------------- 上傳／取回
  let busy = null, again = false, timer = 0, firstDirty = 0, dirty = false, retryMs = 0;
  // 取回雲端資料時整個畫面蓋著進度：pullCtl 讓使用者按「先不取回」時停得下來；按過之後這次開啟就不再自動取回
  let pullCtl = null, noAutoPull = false, slowT = 0;
  let retryAt = 0, throttledUntil = 0;
  function wake(reason, delay) {
    const epoch = sessionEpoch, uid = S.uid, identity = scope();
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (epoch === sessionEpoch && S.uid === uid && identity === scope() && isOn()) run(reason);
    }, Math.max(0, delay));
  }
  function schedule(ms, reason = 'edit') {
    if (!isOn() || S.state === 'unavailable' || (heldForReview() && S.pending)) return;
    const now = Date.now(); if (!firstDirty) firstDirty = now;
    if (retryAt > now) { wake('retry', retryAt - now); return; }
    wake(reason, now - firstDirty > 45000 ? 0 : ms);
  }
  // A local commit can outlive its page and its debounce timer. A matching
  // remote version proves only what we last downloaded or uploaded, not
  // that this tab has compared the current device files with that version.
  let compared=null, edits=0, lastFileEdit=0;
  function alreadyCompared(){
    return compared && compared.epoch===sessionEpoch && compared.owner===S.uid &&
      compared.identity===scope() && compared.receipt===lsGet(K_REC);
  }
  function changed(ms, file=false) {
    edits++;
    if (file) lastFileEdit=edits;
    const notify = !dirty && isOn() && S.state === 'idle';
    dirty = true;
    if (notify) set('idle');
    schedule(ms);
  }
  W.__yuwenDirty = function (p) {
    if (!p || !String(p).includes('/tts/')) changed(8000,true);
  };
  // 其他分頁和同源 App 的設定修改也算。排除同步自身的紀錄，避免再次觸發。
  W.addEventListener('storage', function (event) {
    if (event.storageArea && event.storageArea !== W.localStorage) return;
    const k = event.key;
    if (k === WORKSPACE && event.oldValue !== undefined && event.newValue !== undefined &&
        (workspaceData(event.oldValue)?.portable ?? null) === (workspaceData(event.newValue)?.portable ?? null)) return;
    if (isOn() && (!k || (!isShared(k) && !EXCL.test(k)))) changed(4000);
  });
  function settingsSignature(obj) { return JSON.stringify(obj, Object.keys(obj).sort()); }
  // A second tab can advance the receipt while a list, commit or download is
  // in flight. Do not let the delayed operation acknowledge over that change.
  function assertReceipt(receipt) {
    if (lsGet(K_REC) !== receipt) throw mkErr('SAVE_STALE');
  }
  function assertOwner(snap) {
    assertSession(snap.epoch);
    if (!local() || !isOn() || snap.owner !== S.uid || snap.identity !== scope()) throw mkErr('SAVE_AUTH');
    assertReceipt(snap.receipt);
  }
  function acknowledge(snap, rev) {
    assertOwner(snap);
    if (rev !== undefined) {
      setRec(rev, snap.sig, S.cloud?.updated_at);
      const saved = rec();
      if (!saved || saved.rev !== rev || saved.sig !== snap.sig) throw mkErr('SAVE_LOCAL');
      snap.receipt = lsGet(K_REC);
    }
    lsSeen = settingsSignature(lsExport());
    // Storage events from the home frame can arrive after lsExport has
    // already captured their values. Keep edits monotonic for restore and
    // conflict guards. Only the receipt can compare portable settings by
    // content. A newer file write always needs another snapshot.
    dirty = lastFileEdit > snap.generation || lsSeen !== settingsSignature(snap.lsObj);
    // Retain only the confirmed receipt, never the file map or settings.
    compared={epoch:snap.epoch,owner:snap.owner,identity:snap.identity,receipt:snap.receipt};
    if (dirty) schedule(4000);
    set('idle');
  }

  function queue(work, previous) {
    const epoch = sessionEpoch;
    clearTimeout(timer);
    const mine = Promise.resolve(previous).then(() => {
      assertSession(epoch);
      return work();
    }).then(() => {
      if (epoch === sessionEpoch) retryMs = retryAt = throttledUntil = 0;
    },error => {
      if (epoch === sessionEpoch) onErr(error);
    }).finally(() => {
      if (epoch !== sessionEpoch) return;
      overlay(false);
      if (busy !== mine) return;
      busy = null;
      if (again) {
        const reason = again;
        again = false;
        if (reason !== 'edit' || dirty) schedule(5000, reason);
        else firstDirty = 0;
      }
    });
    busy = mine;
    return mine;
  }
  function run(reason, opt) {
    // In particular don't start network requests while a held review is
    // navigating away. Boot or an explicit recheck will refresh the head.
    if (comparison || (heldForReview() && S.pending &&
        !['boot','manual','open'].includes(reason))) return busy || Promise.resolve();
    // A snapshot flush can itself report a local write. Once acknowledge()
    // covers that exact generation and its settings, the delayed edit timer
    // has no work. Do not start a second upload for an unrelated UI change.
    // New writes and settings changed in flight stay dirty. Explicit checks
    // and network retries take precedence, even during a slow upload.
    if (reason === 'edit' && !dirty) { firstDirty = 0; return busy || Promise.resolve(); }
    if (busy) {
      if (reason !== 'edit') again = 'auto';
      else if (!again) again = 'edit';
      return busy;
    }
    const wait = (reason === 'manual' ? throttledUntil : retryAt) - Date.now();
    if (wait > 0 && isOn()) { wake('retry', wait); return Promise.resolve(); }
    firstDirty = 0;
    return queue(() => doSync(reason, opt || {}));
  }
  function onErr(e) {
    const skipped = !!(pullCtl && pullCtl.signal.aborted); endPull();
    const c = skipped ? 'SAVE_SKIP' : (e && e.code) || (e && e.name === 'AbortError' ? 'SAVE_NET' : '');
    if (c === 'SAVE_SKIP') { set('idle'); toast(t('tp_skip')); return; }
    if (c === 'SAVE_AUTH') { stopSync(); return; }
    if (c === 'SAVE_UNAVAILABLE') { set('unavailable'); return; }
    const m = c === 'SAVE_STALE' ? t('e_stale') : c === 'SAVE_CONFLICT' ? t('ch_conf') : c === 'SAVE_UNDO' ? t('e_undo') : c === 'SAVE_NET' ? t('e_net') : c === 'SAVE_TOO_BIG' ? t('e_big') : c === 'SAVE_FULL' ? t('e_full').replace('{mb}', String(e.mb || 700)) : c === 'SAVE_OLD' ? t('e_old') : (c === 'SAVE_MISSING' || c === 'SAVE_CORRUPT' || c === 'SAVE_GONE') ? t('e_bad') : t('e_gen');
    set('error', 0, m);
    try { console.warn('[雲端存檔]', c || '', e && e.message); } catch (x) { /* 略過 */ }
    const transient = c === 'SAVE_NET' || (c === 'SAVE_HTTP' &&
      [408,425,429,500,502,503,504,520,522,524].includes(e.status));
    retryAt = throttledUntil = 0;
    if (transient && isOn()) {
      // Reconcile the latest revision first. Never replay an upload, commit
      // or deletion directly when its original receipt may have been lost.
      retryMs = Math.min(retryMs ? retryMs * 2 : 5000, 600000);
      const now = Date.now();
      if (e.retryAfter) throttledUntil = now + e.retryAfter;
      retryAt = Math.max(throttledUntil, now + Math.round(retryMs * (0.8 + Math.random() * 0.2)));
      wake('retry', retryAt - now);
    } else retryMs = 0;
  }

  // Do not interpret a malformed list as deletion of an existing save.
  function checkVersion(meta) {
    if (!meta) return;
    const r = rec(), updated = Date.parse(meta.updated_at);
    if ((meta.revision_guard || meta.updated_at) &&
        (typeof meta.updated_at !== 'string' || !Number.isFinite(updated))) throw mkErr('SAVE_HTTP');
    if (!r) return;
    // Compare server times only. Device clocks are not interchangeable.
    const accepted = Date.parse(r.updated);
    if (Number.isFinite(accepted) && (!Number.isFinite(updated) || updated < accepted)) throw mkErr('SAVE_STALE');
    if (meta.rev < r.rev && (!Number.isFinite(updated) || updated === accepted)) throw mkErr('SAVE_STALE');
  }
  async function latest(sc) {
    const receipt = lsGet(K_REC), epoch = sessionEpoch;
    const rows = await rpc('warmth_save_list',{});
    assertSession(epoch);
    assertReceipt(receipt);
    if (!Array.isArray(rows)) throw mkErr('SAVE_HTTP');
    let found = null;
    for (const row of rows) {
      if (!row || typeof row.scope !== 'string' || !row.scope || !Number.isSafeInteger(row.rev) ||
          row.rev < 1 || (row.revision_guard && !row.updated_at)) throw mkErr('SAVE_HTTP');
      if (row.scope !== sc) continue;
      if (found) throw mkErr('SAVE_HTTP');
      found = row;
    }
    checkVersion(found);
    return found;
  }
  // Enabling sync while the very first version check is still on the
  // wire can adopt that result. Never reuse a completed check, a request
  // for another owner, or a list belonging to a restore or an upload.
  let openingCheck = null;
  async function doSync(reason, opt) {
    const epoch = sessionEpoch;
    const tok = await token(), uid = uidOf(tok);
    assertSession(epoch);
    if (!uid || (S.uid && uid !== S.uid)) { stopSync(); return; }
    S.uid = uid;
    if (!SB) { set('unavailable'); return; }
    if (!local()) return;
    const sc = scope();
    const opening = reason === 'boot' && !isOn() && busy
      ? {job:busy,epoch,uid,sc,enabled:false} : null;
    if (opening) openingCheck = opening;
    let meta;
    try { meta = await latest(sc); }
    finally { if (opening && openingCheck === opening) openingCheck = null; }
    assertSession(epoch);
    if (scope() !== sc || S.uid !== uid) throw mkErr('SAVE_AUTH');
    // Apply the same user-initiated conflict and force-check policy as
    // enable() after startup. The snapshot and receipt checks still run.
    if (opening?.enabled) { reason = 'manual'; opt = {...opt,force:true}; }
    S.cloud = meta;
    if (!isOn()) { set('off'); if (reason === 'boot') return offer(meta); return; }
    const r = rec(), cloudRev = meta ? Number(meta.rev) : 0;
    if (heldForReview()) {
      return choose(meta?'conflict':'missing',meta,await snapshot(),reason);
    }
    if (!r) {
      if (!meta) return push(0, null, opt);
      const snap = await snapshot(), full = await rpc('warmth_save_get', { p_scope: sc });
      if (sameVersion(full,meta) && full.manifest?.sig === snap.sig) { acknowledge(snap, full.rev); return; }
      return choose('first', full || meta, snap, reason);
    }
    if (meta && cloudRev === Number(r.rev) && (!r.updated || r.updated === meta.updated_at)) {
      if (!dirty && !userActive(r) && !opt.force && alreadyCompared()) { set('idle'); return; }
      const snap = await snapshot();
      if (snap.sig === r.sig) { acknowledge(snap); return; }
      if (localEmpty(await summary()) && cloudHas(meta)) { console.warn('[雲端存檔] 這台是空的、雲端有資料：不自動上傳蓋掉，讓使用者選'); return choose('conflict', meta, snap, reason); }
      return push(Number(r.rev), snap, opt);
    }
    if (!meta) {   // 雲端的存檔在別台被刪了：這台跟著停，資料不動
      lsDel(K_ON); lsDel(K_REC); set('off'); toast(t('tp_stop')); return;
    }
    const snap = await snapshot();
    // Deleting and recreating a save starts at revision one. Even an unchanged
    // device must confirm a replacement that did not advance its revision.
    if (cloudRev <= r.rev) return choose('conflict', meta, snap, reason);
    if (snap.sig === r.sig && edits === snap.generation && settingsSignature(snap.lsObj) === settingsSignature(lsExport())) return safeAutoPull(meta, reason, snap);
    // A prior commit can succeed even if its response never arrived. Only
    // reconcile the same owner, scope, revision and exact snapshot. No write.
    const full = await rpc('warmth_save_get', { p_scope: sc });
    if (sameVersion(full,meta) && full.manifest?.sig === snap.sig) {
      acknowledge(snap, full.rev);
      return;
    }
    return choose('conflict', meta, snap, reason);
  }
  function sameVersion(full, meta) {
    return !!full && !!meta && full.scope === scope() && full.scope === meta.scope &&
      Number.isSafeInteger(full.rev) && full.rev > 0 && full.rev === meta.rev &&
      (!meta.updated_at || full.updated_at === meta.updated_at);
  }

  async function push(expect, snap, opt) {
    set('syncing', 0);
    snap = snap || await snapshot();
    assertOwner(snap);
    const base = S.uid + '/' + scope() + '/b';
    const older = [], have = await stList(base, older);
    const items = snap.files.concat([snap.ls]);
    const { batches, total } = transferPlan(items, false);
    let done = 0, freed = null;
    await pool(batches, 3, async function (batch) {
      assertOwner(snap);
      const f = batch[0];
      if (CAN_GZ && have.has(f.h + '.gz')) f.z = 1; else if (have.has(f.h)) f.z = 0;
      else {
        const gz = CAN_GZ && f.n > 256 && batch.every(item => !NO_GZ.test(item.p));
        const body = gz ? await pipe(f.bytes, W.CompressionStream) : f.bytes, key = base + '/' + f.h + (gz ? '.gz' : '');
        assertOwner(snap);
        try { await stPut(key, body); }
        catch (e) {
          if (!isRls(e)) throw e;
          // 容量滿了：清掉沒用到的資料夾再試一次（同一輪只清一次）
          if (!freed) { freed = gcOrphans(true).catch(function () { return 0; }); }
          if (!(await freed)) throw await quotaErr();
          assertOwner(snap);
          try { await stPut(key, body); } catch (e2) { throw isRls(e2) ? await quotaErr() : e2; }
        }
        f.z = gz ? 1 : 0;
      }
      assertOwner(snap);
      for (const item of batch) item.z = f.z;
      done += f.n * batch.length; set('syncing', Math.min(0.98, done / (total || 1)));
    });
    const manifest = { v: 1, sig: snap.sig, files: snap.files.map(function (f) { return { p: f.p, h: f.h, n: f.n, z: f.z }; }), ls: { h: snap.ls.h, n: snap.ls.n, z: snap.ls.z } };
    assertOwner(snap);
    const sum = await summary(), dev = device();
    let res;
    assertOwner(snap);
    if (uidOf(await token()) !== snap.owner) throw mkErr('SAVE_AUTH');
    assertOwner(snap);
    const params = { p_scope: scope(), p_expect: expect, p_manifest: manifest,
      p_summary: { chars: sum.chars || 0, convs: sum.convs || 0, last: sum.last || 0 },
      p_device_id: dev.id, p_device_name: dev.name };
    const head = opt?.expectedMeta || S.cloud;
    const checked = expect > 0 && head?.revision_guard === 1;
    if (checked) {
      if (head.rev !== expect || !head.updated_at || head.scope !== snap.identity) throw mkErr('SAVE_CONFLICT');
      params.p_updated_at = head.updated_at;
    }
    try { res = await rpc(checked ? 'warmth_save_commit_version' : 'warmth_save_commit', params); }
    catch (e) {
      assertOwner(snap);
      if (e.code === 'SAVE_CONFLICT' && !(opt && opt.retried)) return doSync('retry', { retried: true, force: true });   // 別台剛好先存了：重新判斷
      throw e;
    }
    if (!Number.isSafeInteger(res?.rev) || res.rev !== expect + 1 || res.scope !== snap.identity) throw mkErr('SAVE_HTTP');
    assertOwner(snap);
    checkVersion(res);
    S.cloud = res; S.pending = null;
    acknowledge(snap, res.rev);
    lsDel(K_REVIEW);
    // 換下來的檔案：舊版本可能還用得到（找回以前的存檔），只刪「現在和所有保留版本都沒用到」的
    // 保留其他裝置可能還沒提交的新檔，沒有待清項目時也省下一次歷史查詢。
    const candidates = pickDrop(older, items.map(f => f.h));
    if (candidates.length) keptHashes(scope()).then(function (kept) {
      assertOwner(snap);
      const drop = pickDrop(candidates, kept, items).map(function (n) { return base + '/' + n; });
      if (drop.length) return stDel(drop);
    }).catch(function () { /* 下次再清 */ });
    gcOrphans(false).catch(function () { /* 一週後再清 */ });
  }

  function autoPull(snap, meta, reason) {
    if (noAutoPull) { set('idle'); return; }
    return pull('auto', null, {snap,meta,reason});
  }
  function endPull() { clearTimeout(slowT); slowT = 0; pullCtl = null; if (ov) { ov.classList.remove('slow'); const b = ov.querySelector('button'); if (b) b.hidden = true; } }
  // hid：要換回的舊版本（找回以前的存檔）；沒有就是雲端現在那一份
  async function inspectManifest(full) {
    const m = full.manifest, paths = new Set();
    if (m.v != null && m.v !== 1) throw mkErr('SAVE_OLD');
    if (m.ls != null && (typeof m.ls !== 'object' || Array.isArray(m.ls))) throw mkErr('SAVE_CORRUPT');
    for (const f of m.files) {
      if (!f || typeof f.p !== 'string' || !f.p || f.p === '#ls' || paths.has(f.p)) throw mkErr('SAVE_CORRUPT');
      paths.add(f.p);
    }
    const items = m.files.concat(m.ls ? [Object.assign({}, m.ls, { p: '#ls' })] : []);
    const { batches, total } = transferPlan(items, true);
    if (full.size != null && full.size !== total) throw mkErr('SAVE_CORRUPT');
    if (m.sig && m.ls && await manifestSignature(m.files, m.ls.h) !== m.sig) throw mkErr('SAVE_CORRUPT');
    return {m,batches,total};
  }
  async function pull(mode, hid, guard) {
    const epoch = sessionEpoch;
    set('syncing', 0); overlay(true, 0);
    // 等超過 10 秒還沒下載完：說明連線慢，並給「先不取回，直接進去」（下載完、開始換資料之後就不能中途停了）
    pullCtl = typeof AbortController === 'function' ? new AbortController() : null;
    clearTimeout(slowT); slowT = setTimeout(function () { if (!pullCtl || !ov) return; ov.classList.add('slow'); ov.querySelector('small').textContent = t('ov_slow'); const b = ov.querySelector('button'); b.textContent = t('ov_skip'); b.hidden = false; }, 10000);
    const uid = S.uid, sc = scope(), base = uid + '/' + sc + '/b';
    const full = await rpc(hid ? 'warmth_save_history_get' : 'warmth_save_get', hid ? { p_id: hid } : { p_scope: sc });
    assertSession(epoch);
    if (!full || !full.manifest || !Array.isArray(full.manifest.files) || full.scope !== sc) throw mkErr('SAVE_GONE');
    if (!hid) checkVersion(full);
    if (guard && !hid && !sameVersion(full, guard.meta)) {
      endPull();
      return choose('conflict', full, await snapshot(), guard.reason, true);
    }
    // 換回舊版本：要記成「雲端現在的版本」，換回來之後再當成這台的新內容傳上去（不然下次同步會被當成衝突，或又被雲端那份換掉）
    let curRev = 0;
    if (hid) {
      const current = await latest(sc);
      curRev = current?.rev || 0;
    }
    const {m,batches,total} = await inspectManifest(full);
    const out = new Map(), available = new Map();
    let done = 0;
    // 只取本次確認過、同帳號同身分的可攜快照。資料庫與設定一律從雲端讀取。
    const checkActive = () => {
      assertSession(epoch);
      if (pullCtl?.signal.aborted) throw mkErr('SAVE_SKIP');
    };
    const checkTransfer = () => {
      checkActive();
      if (guard) assertOwner(guard.snap);
    };
    checkTransfer();
    // 清單在途時也可能有編輯。已經需要重選版本，就在下載第一份檔案前停下。
    if (guard && (edits !== guard.snap.generation ||
        settingsSignature(lsExport()) !== settingsSignature(guard.snap.lsObj))) {
      endPull();
      if (hid) return histView(true);
      return choose('conflict', full, await snapshot(), guard.reason, true);
    }
    if (guard) for (const f of guard.snap.files) {
      if (reusableFile(f) && f.bytes instanceof Uint8Array) available.set(f.h, f.bytes);
    }
    // 全部驗證完才動這台的資料。先複製再計算雜湊，不能沿用可變陣列的快取。
    await pool(batches, 4, async function (batch) {
      checkTransfer();
      const f = batch[0], cached = available.get(f.h);
      const reuse = cached && batch.every(reusableFile);
      let b;
      if (reuse) b = new Uint8Array(cached);
      else {
        if (f.z && !CAN_GZ) throw mkErr('SAVE_OLD');
        b = await stGet(base + '/' + f.h + (f.z ? '.gz' : ''));
        checkTransfer();
        if (f.z) b = await unpackFile(b, f.n, checkActive);
      }
      if (b.byteLength !== f.n) throw mkErr('SAVE_CORRUPT');
      if (await sha(b) !== f.h) {
        if (reuse) { hcache.delete(cached); throw mkErr('SAVE_STALE'); }
        throw mkErr('SAVE_CORRUPT');
      }
      checkTransfer();
      for (const item of batch) out.set(item.p, item === f ? b : b.slice());
      done += f.n * batch.length; overlay(true, Math.min(0.98, done / (total || 1)));
    });
    let lsObj = null;
    if (m.ls) { try { lsObj = JSON.parse(dec(out.get('#ls'))); } catch (e) { throw mkErr('SAVE_CORRUPT'); } }
    if (m.ls && (!lsObj || typeof lsObj !== 'object' || Array.isArray(lsObj) || !Object.values(lsObj).every(v => typeof v === 'string'))) throw mkErr('SAVE_CORRUPT');
    out.delete('#ls');
    assertSession(epoch);
    if (pullCtl && pullCtl.signal.aborted) throw mkErr('SAVE_SKIP');
    endPull(); overlay(true, 0.99);
    const L = local();
    if (!L || !L.restoreFiles) throw mkErr('SAVE_LOCAL');
    const sameIdentity = async () => uidOf(await token()) === uid &&
      epoch === sessionEpoch && S.uid === uid && scope() === sc && local() === L;
    const cur = await snapshot();
    if (!await sameIdentity()) throw mkErr('SAVE_AUTH');
    // A second device can save while files are downloading. Refresh only
    // metadata. Never install a revision that the user hasn't confirmed.
    if (guard && !hid) {
      const head = await latest(sc);
      if (!head) throw mkErr('SAVE_GONE');
      S.cloud = head;
      if (!sameVersion(head, full)) return choose('conflict', head, cur, guard.reason, true);
    }
    // 從顯示確認選項、下載到備援寫入都有可能出現新的編輯。
    const canReplace = () => {
      if (!guard) return true;
      assertOwner(guard.snap);
      return cur.sig === guard.snap.sig &&
        edits === guard.snap.generation && settingsSignature(lsExport()) === settingsSignature(cur.lsObj);
    };
    if (!canReplace()) {
      if (hid) return histView(true);
      return choose('conflict',full,cur,guard.reason,true);
    }
    try {   // 先把這台現在的留一份
      await undoOp('readwrite', function (s) { return s.put({ at: Date.now(), files: cur.files.map(function (f) { return [f.p, f.bytes]; }), ls: cur.lsObj, uid, scope: sc, rec: jget(K_REC) }, 'last'); });
    } catch (e) { throw mkErr('SAVE_UNDO'); }
    if (!await sameIdentity()) throw mkErr('SAVE_AUTH');
    if (!canReplace()) {
      if (hid) return histView(true);
      return choose('conflict',full,cur,guard.reason,true);
    }
    await restoreLocal(L, out, lsObj);
    assertSession(epoch);
    lsSet(K_ON, S.uid);
    if (hid) { if (curRev) setRec(curRev, ''); else lsDel(K_REC); actAt = actSaved = Date.now() + 1000; lsSet(K_ACT, String(actAt)); }
    else { setRec(full.rev, m.sig || '', full.updated_at); actAt = actSaved = 0; lsSet(K_ACT, '0'); }
    lsDel(K_REVIEW);
    lsSet(K_NOTE, JSON.stringify({ t: 'pulled', dev: full.device_name || '', at: Date.now(), auto: mode === 'auto', h: hid ? fmtTime(full.created_at) : '' }));
    location.reload(); await new Promise(function () { /* 等重新載入 */ });
  }

  async function undoRestore() {
    const epoch = sessionEpoch;
    const slot = await undoGet(); if (!slot || !Array.isArray(slot.files)) return;
    const owner = slot.uid || slot.rec?.uid;
    if ((owner && uidOf(await token()) !== owner) || (slot.scope && slot.scope !== scope())) throw mkErr('SAVE_AUTH');
    const L = local(); if (!L) return;
    overlay(true, 0.5);
    assertSession(epoch);
    await restoreLocal(L, slot.files, slot.ls);
    assertSession(epoch);
    if (slot.rec) lsSet(K_REC, JSON.stringify(Object.assign({}, slot.rec, { sig: '' }))); else lsDel(K_REC);
    lsSet(K_ACT, String(Date.now()));   // 當成這台有動過：下次同步會問要用哪一份，不會又被自動換掉
    await undoOp('readwrite', function (s) { return s.delete('last'); }).catch(function () { /* 略過 */ });
    assertSession(epoch);
    location.reload(); await new Promise(function () { /* 等重新載入 */ });
  }

  async function removeCloud(meta) {
    const epoch = sessionEpoch;
    const sc = scope(), base = S.uid + '/' + sc + '/b';
    set('syncing', 0);
    if (meta?.scope !== sc || !meta.updated_at || !Number.isSafeInteger(meta.rev) || meta.rev < 1) throw mkErr('SAVE_CONFLICT');
    let receipt;
    if (meta.revision_guard === 1) {
      // Never fall back to an unchecked deletion if the guarded RPC fails.
      receipt = await rpc('warmth_save_delete_version', {
        p_scope: sc, p_expect: meta.rev, p_updated_at: meta.updated_at
      });
    } else {
      // Compatibility with older deployments. This preflight catches stale
      // confirmations. Only the versioned RPC can lock the row during DELETE.
      const current = await latest(sc);
      if (!sameVersion(current,meta) || current.revision_guard) throw mkErr('SAVE_CONFLICT');
      receipt = await rpc('warmth_save_delete',{ p_scope: sc });
    }
    assertSession(epoch);
    if (receipt?.deleted !== 1) throw mkErr('SAVE_CONFLICT');
    // 刪掉的這一份會留在歷史版本裡（還能找回），所以只刪沒有任何版本用到的檔案
    try {
      const names = [];
      await stList(base, names);
      assertSession(epoch);
      const kept = names.length ? await keptHashes(sc) : null;
      assertSession(epoch);
      if (kept?.length) {
        const all = pickDrop(names, kept).map(function (n) { return base + '/' + n; });
        if (all.length) await stDel(all);
      }
    } catch (e) { /* 剩下的檔案下次再清 */ }
    assertSession(epoch);
    if (S.uid) lsSet(K_OPT, S.uid); lsDel(K_ON); lsDel(K_REC); lsDel(K_REVIEW); S.cloud = null; set('off');
  }

  // ---------------------------------------------------------------- 畫面
  const CSS = '#ywcl,#ywclo,#ywclt{font-family:-apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Hiragino Sans","Apple SD Gothic Neo",sans-serif;color:var(--wk-ink,#1E2A38);-webkit-font-smoothing:antialiased}' +
    '#ywcl{position:fixed;inset:0;z-index:10090;display:none}#ywcl.on{display:block}' +
    '#ywcl .sc{position:absolute;inset:0;background:var(--wk-scrim,rgba(20,28,40,.4));opacity:0;transition:opacity .24s ease}#ywcl.in .sc{opacity:1}' +
    '#ywcl .sh{position:absolute;left:50%;bottom:0;width:min(100%,460px);max-height:88%;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;box-sizing:border-box;padding:10px 20px calc(18px + env(safe-area-inset-bottom));border-radius:28px 28px 0 0;background:var(--wk-surface-solid,#fff);box-shadow:0 -12px 40px -22px rgba(0,0,0,.4);transform:translate(-50%,104%);transition:transform .34s cubic-bezier(.2,.8,.2,1)}' +
    '#ywcl.in .sh{transform:translate(-50%,0)}' +
    '@media(min-width:700px){#ywcl .sh{bottom:50%;border-radius:28px;padding-bottom:20px;opacity:0;transform:translate(-50%,52%) scale(.98);transition:transform .28s cubic-bezier(.2,.8,.2,1),opacity .2s ease}#ywcl.in .sh{opacity:1;transform:translate(-50%,50%)}}' +
    '#ywcl .gb{width:38px;height:4px;border-radius:2px;background:var(--wk-line-2,rgba(30,42,56,.18));margin:0 auto 14px}' +
    '#ywcl h2{margin:0;font:700 20px/1.3 var(--wk-serif,ui-serif,serif);letter-spacing:.03em}' +
    '#ywcl p{margin:8px 0 0;font-size:14px;line-height:1.6;color:var(--wk-ink-2,#5A6878);text-wrap:pretty}' +
    '#ywcl .row{display:flex;align-items:center;gap:12px;min-height:56px;margin-top:14px;padding:0 16px;border-radius:18px;background:var(--wk-surface-2,rgba(30,42,56,.05))}' +
    '#ywcl .row b{flex:1;min-width:0;font-size:15px;font-weight:600}#ywcl .row small{display:block;margin-top:2px;font-size:12.5px;font-weight:400;color:var(--wk-ink-2,#5A6878);font-variant-numeric:tabular-nums}' +
    '#ywcl .sw{flex:none;width:50px;height:30px;padding:3px;border:0;border-radius:15px;background:var(--wk-well,rgba(30,42,56,.12));box-shadow:var(--wk-inset,inset 0 1px 3px rgba(0,0,0,.14));cursor:pointer;transition:background .2s ease}' +
    '#ywcl .sw i{display:block;width:24px;height:24px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .22s cubic-bezier(.2,.8,.2,1)}' +
    '#ywcl .sw[aria-checked="true"]{background:var(--wk-acc-fill,#7FA3C9)}#ywcl .sw[aria-checked="true"] i{transform:translateX(20px)}' +
    '#ywcl .cd{margin-top:10px;padding:13px 16px;border-radius:18px;background:var(--wk-surface-2,rgba(30,42,56,.05))}' +
    '#ywcl .cd b{display:block;font-size:12.5px;font-weight:600;color:var(--wk-ink-2,#5A6878);letter-spacing:.04em}#ywcl .cd span{display:block;margin-top:3px;font-size:14.5px;line-height:1.5;font-variant-numeric:tabular-nums}' +
    '#ywcl .bs{display:flex;flex-direction:column;gap:8px;margin-top:16px}' +
    '#ywcl .b{min-height:48px;padding:0 16px;border:0;border-radius:16px;font:600 15px/1.2 inherit;color:var(--wk-ink,#1E2A38);background:var(--wk-surface-2,rgba(30,42,56,.06));cursor:pointer;-webkit-tap-highlight-color:transparent;transition:transform .16s ease,opacity .2s ease}' +
    '#ywcl .b:active{transform:scale(.97)}#ywcl .b[disabled]{opacity:.45;pointer-events:none}' +
    '#ywcl .b.pri{background:var(--wk-btn,#AFC6DD);color:var(--wk-btn-ink,#1F3650);box-shadow:var(--wk-btn-shadow,none);border-radius:var(--wk-btn-r,16px)}' +
    '#ywcl .b.dan{color:var(--wk-bad,#C2564B)}#ywcl .b.txt{background:none;min-height:42px;color:var(--wk-ink-2,#5A6878);font-weight:500}' +
    '#ywcl .b:focus-visible,#ywcl .sw:focus-visible,#ywclt button:focus-visible{outline:2px solid var(--wk-acc,#557DA6);outline-offset:2px}' +
    '#ywcl .hv-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}#ywcl .hv-actions .b{flex:1 1 104px;min-width:0;min-height:44px;padding:6px 9px;font-family:inherit;font-weight:600;font-size:14px}' +
    '#ywcl .hv{display:block;box-sizing:border-box;overflow-wrap:anywhere;width:100%;margin-top:8px;padding:11px 16px;border:0;border-radius:16px;text-align:left;font:inherit;color:inherit;background:var(--wk-surface-2,rgba(30,42,56,.05));-webkit-tap-highlight-color:transparent}#ywcl .hv:active{transform:scale(.98)}' +
    '#ywcl .hv b{display:block;font-size:14.5px;font-weight:600;font-variant-numeric:tabular-nums}#ywcl .hv small{display:block;margin-top:2px;font-size:12.5px;color:var(--wk-ink-2,#5A6878);font-variant-numeric:tabular-nums}' +
    '#ywcl .hv.g{box-shadow:inset 0 0 0 2px var(--wk-acc-fill,#7FA3C9)}#ywcl .hv em{float:right;font-style:normal;font-size:12px;font-weight:600;color:var(--wk-acc,#557DA6)}#ywcl .hv:focus-visible{outline:2px solid var(--wk-acc,#557DA6);outline-offset:2px}' +
    '#ywcl .nt{margin-top:14px;font-size:12.5px;line-height:1.6;color:var(--wk-ink-3,#7C8896)}' +
    '#ywclo{position:fixed;inset:0;z-index:10095;display:none;align-items:center;justify-content:center;flex-direction:column;gap:10px;padding:24px;text-align:center;background:var(--wk-bg0,var(--wk-surface-solid,#F4F7FA))}#ywclo.on{display:flex}' +
    '#ywclo b{font:700 17px/1.4 var(--wk-serif,ui-serif,serif);font-variant-numeric:tabular-nums}#ywclo small{font-size:13px;line-height:1.6;max-width:30em;color:var(--wk-ink-2,#5A6878)}' +
    '#ywclo button{min-height:44px;margin-top:8px;padding:0 20px;border-radius:999px;border:1px solid var(--wk-line,rgba(30,42,56,.22));background:transparent;color:inherit;font:600 14px/1 inherit;font-family:inherit;cursor:pointer}#ywclo button[hidden]{display:none}#ywclo button:active{transform:scale(.97)}#ywclo button:focus-visible{outline:2px solid var(--wk-acc-fill,#7FA3C9);outline-offset:2px}' +
    '#ywclo i{width:min(220px,60vw);height:6px;border-radius:3px;background:var(--wk-well,rgba(30,42,56,.12));overflow:hidden}#ywclo i u{display:block;height:100%;width:0;border-radius:3px;background:var(--wk-acc-fill,#7FA3C9);transition:width .3s ease}' +
    '#ywclt{position:fixed;left:50%;bottom:calc(22px + env(safe-area-inset-bottom));z-index:10085;display:none;align-items:center;flex-wrap:wrap;gap:10px 12px;width:min(92vw,440px);box-sizing:border-box;padding:12px 14px 12px 18px;border-radius:20px;background:var(--wk-surface-solid,#fff);box-shadow:0 12px 34px -16px rgba(0,0,0,.45),inset 0 0 0 1px var(--wk-line,rgba(30,42,56,.08));font-size:14px;line-height:1.45;transform:translate(-50%,16px);opacity:0;transition:transform .3s cubic-bezier(.2,.8,.2,1),opacity .2s ease}' +
    '#ywclt.on{display:flex}#ywclt.in{transform:translate(-50%,0);opacity:1}#ywclt span{flex:1 1 210px;min-width:0}#ywclt span+button{margin-left:auto}#ywclt:has(button+button) span{flex-basis:100%}' +
    '#ywclt button{flex:none;min-height:36px;padding:0 14px;border:0;border-radius:12px;font:600 13.5px/1 inherit;cursor:pointer;color:var(--wk-ink,#1E2A38);background:var(--wk-surface-2,rgba(30,42,56,.06))}#ywclt button.pri{background:var(--wk-btn,#AFC6DD);color:var(--wk-btn-ink,#1F3650)}' +
    '@media(prefers-reduced-motion:reduce){#ywcl .sh,#ywcl .sc,#ywclt,#ywcl .sw i,#ywcl .b{transition:none}}';
  let root = null, ov = null, tst = null, V = null, tT = 0;
  function mount() {
    if (root) return;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    root = document.createElement('div'); root.id = 'ywcl'; root.innerHTML = '<div class="sc" data-a="scrim"></div><div class="sh" role="dialog" aria-modal="true" tabindex="-1"></div>';
    ov = document.createElement('div'); ov.id = 'ywclo'; ov.setAttribute('role', 'status'); ov.innerHTML = '<b></b><i><u></u></i><small></small><button type="button" data-a="ov-skip" hidden></button>';
    ov.addEventListener('click', function (e) { const b = e.target && e.target.closest && e.target.closest('[data-a="ov-skip"]'); if (!b || !pullCtl) return; noAutoPull = true; b.hidden = true; pullCtl.abort(); });
    tst = document.createElement('div'); tst.id = 'ywclt'; tst.setAttribute('role', 'status');
    document.body.appendChild(root); document.body.appendChild(ov); document.body.appendChild(tst);
    root.addEventListener('click', onClick);
    tst.addEventListener('click', onClick);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !e.defaultPrevented && !comparison && V && V.mode !== 'choose') close(); });
  }
  function overlay(on, pct) {
    if (!on) { if (ov) ov.classList.remove('on'); return; }
    mount(); ov.classList.add('on');
    ov.firstChild.textContent = t('ov_pull', { p: Math.round((pct || 0) * 100) }); ov.querySelector('u').style.width = Math.round((pct || 0) * 100) + '%'; if (!ov.classList.contains('slow')) ov.querySelector('small').textContent = t('ov_keep');
  }
  function toast(msg, act) {
    mount(); clearTimeout(tT);
    tst.innerHTML = '<span>' + esc(msg) + '</span>' + (act ? '<button type="button" class="' + (act.pri ? 'pri' : '') + '" data-a="' + act.a + '">' + esc(act.n) + '</button>' : '') + (act && act.b ? '<button type="button" data-a="' + act.b.a + '">' + esc(act.b.n) + '</button>' : '');
    tst.classList.add('on'); void tst.offsetWidth; tst.classList.add('in');
    if (!act || !act.stay) tT = setTimeout(hideToast, act ? 12000 : 4200);
  }
  function hideToast() { if (!tst) return; tst.classList.remove('in'); setTimeout(function () { tst.classList.remove('on'); }, 240); }
  function show(v) { stopComparison(); mount(); V = v; paint(); root.classList.add('on'); void root.offsetWidth; root.classList.add('in'); try { root.lastChild.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }
  function close() { stopComparison(); if (!root || !V) return; V = null; root.classList.remove('in'); setTimeout(function () { if (!V) root.classList.remove('on'); }, 320); }
  function countsLine(s) { return s && (s.chars != null || s.convs != null) ? t('counts', { c: s.chars || 0, v: s.convs || 0 }) : ''; }
  function cloudLine(c) { if (!c) return t('c_none'); return esc(c.device_name || t('unknown')) + ' · ' + esc(fmtTime(c.updated_at)) + ' · ' + fmtSize(c.size) + (countsLine(c.summary) ? '<br>' + esc(countsLine(c.summary)) : ''); }
  function paint() {
    if (!root || !V) return;
    const sh = root.lastChild; let h = '<div class="gb"></div>';
    const btn = function (a, n, cls, dis) { return '<button type="button" class="b ' + (cls || '') + '" data-a="' + a + '"' + (dis ? ' disabled' : '') + '>' + esc(n) + '</button>'; };
    if (V.mode === 'confirm') {
      h += '<h2>' + esc(V.title) + '</h2><p>' + esc(V.body) + '</p>' + (V.safe ? '<p>' + esc(t('ch_safe')) + '</p>' : '') + '<div class="bs">' + btn('yes', V.yes || t('b_ok'), V.danger ? 'dan' : 'pri') + btn('back', t('b_cancel'), 'txt') + '</div>';
    } else if (V.mode === 'choose' && V.kind==='missing') {
      h += '<h2>'+esc(t('ch_absent'))+'</h2><p>'+esc(t('n_absent'))+'</p>'+
        (V.recheck?'<p role="alert" data-review-changed>'+esc(t('recheck'))+'</p>':'')+
        '<div class="bs">'+btn('create-local',t('b_create'),'pri')+btn('hist',t('b_hist'))+
        (isOn()?btn('toggle',t('b_stop')):'')+btn('later',t('b_later'),'txt')+'</div>';
    } else if (V.mode === 'choose') {
      h += '<h2>' + esc(t(V.kind === 'conflict' ? 'ch_conf' : 'ch_first')) + '</h2>' +
        '<div class="cd"><b>' + esc(t('c_info')) + '</b><span>' + cloudLine(V.cloud) + '</span></div>' +
        '<div class="cd"><b>' + esc(t('l_info')) + '</b><span>' + esc(device().name) + (countsLine(V.local) ? '<br>' + esc(countsLine(V.local)) : '') + '</span></div>' +
        (V.recheck ? '<p role="alert" data-review-changed>' + esc(t('recheck')) + '</p>' : '') +
        (V.kind !== 'conflict' && V.local && V.local.fresh ? '<p>' + esc(t('ch_fresh')) + '</p>' : '') +
        (heldForReview() ? '<p>' + esc(t('added')) + '</p>' : '') +
        '<div class="bs">' + (canCompare() ? btn('compare', t('compare'), 'pri', !!comparison) + btn('compare-notes', t('compareNotes'), '', !!comparison) +
          (W.YWDeskWidgets?.clean && typeof W.WarmthOS?.widgetContext==='function' ? btn('compare-boards',t('compareBoards'),'',!!comparison) : '') : '') +
        btn('use-cloud', t('b_cloud'), canCompare() ? '' : 'pri') + btn('use-local', t('b_local')) + btn('hist', t('b_hist')) + btn('later', t('b_later'), 'txt') + '</div><div class="nt">' + esc(t('ch_safe')) + '</div>';
    } else if (V.mode === 'hist') {
      const notes=canUseHistory();
      h += '<h2>' + esc(t('b_hist')) + '</h2><p>' + esc(V.err || (V.items ? (V.items.length ? t(notes?'h_choose':'h_lead') : t('h_none')) : t('h_load'))) + '</p>';
      (V.items || []).forEach(function (x, i) {
        const good = (Number(x.summary && x.summary.chars) || 0) > 0;
        const label = fmtTime(x.created_at) + ' · r' + x.rev;
        const pick=(id,word,css)=>'<button type="button" class="b '+css+'" data-a="'+id+'" data-i="'+i+'" aria-label="'+esc(t(word)+' · '+label)+'"'+(comparison?' disabled':'')+'>'+esc(t(word))+'</button>';
        h += '<div class="hv'+(good?' g':'')+'">'+(good?'<em>'+esc(t('h_good'))+'</em>':'')+
          '<b>'+esc(label)+'</b><small><bdi>'+esc(x.device_name || t('unknown'))+'</bdi> · '+
          esc(t('counts', {c:x.summary?.chars||0,v:x.summary?.convs||0}))+' · '+fmtSize(x.size)+'</small>'+
          '<div class="hv-actions">'+(notes?pick('hist-notes','h_notes','pri')+pick('hist-items','h_items','')+pick('hist-messages','h_messages','')+pick('hist-memories','h_memories','')+pick('hist-library','h_library',''):'')+pick('hist-pick','h_all','')+'</div></div>';
      });
      h += '<div class="bs">' + btn(V.prev ? 'back' : 'close', t(V.prev ? 'b_cancel' : 'b_close'), 'txt') + '</div>';
    } else if (V.mode === 'enable') {
      h += '<h2>' + esc(t('title')) + '</h2><p>' + esc(t('lead')) + '</p>' +
        '<p>' + esc(t('n_priv')) + '</p><div class="nt">' + esc(t('n_scope')) + '</div>' +
        '<div class="bs">' + btn('enable', t('b_enable'), 'pri') + btn('later', t('b_later'), 'txt') + '</div>';
    } else {
      const on = isOn(), na = S.state === 'unavailable', out = S.state === 'signedout', working = S.state === 'syncing';
      h += '<h2>' + esc(t('title')) + '</h2><p>' + esc(na ? t('na_body') : t('lead')) + '</p>';
      if (!na) {
        h += '<div class="row"><b>' + esc(t('auto')) + '<small>' + esc(label()) + '</small></b><button type="button" class="sw" role="switch" aria-checked="' + on + '" aria-label="' + esc(t('auto')) + '" data-a="toggle"' + (out ? ' disabled' : '') + '><i></i></button></div>' +
          (out ? '' : '<div class="cd"><b>' + esc(t('c_info')) + '</b><span>' + cloudLine(S.cloud) + '</span></div>') +
          '<div class="bs">' + (S.state === 'wait' && S.pending ? btn('resolve', t('st_wait'), 'pri') : on ? btn('sync', t('b_sync'), 'pri', working) : '') +
          (S.cloud && !out ? btn('pull', t('b_pull'), '', working) : '') + (!out ? btn('hist', t('b_hist'), '', working) : '') + (S.hasUndo ? btn('undo', t('b_undo'), '', working) : '') + (S.cloud && !out ? btn('del', t('b_del'), 'dan', working) : '') + btn('close', t('b_close'), 'txt') + '</div>' +
          '<div class="nt">' + esc(t('n_scope')) + '<br>' + esc(t('n_priv')) + '</div>';
      } else h += '<div class="bs">' + btn('close', t('b_close'), 'pri') + '</div>';
    }
    sh.innerHTML = h; sh.setAttribute('aria-label', t('title'));
  }
  function confirmStep(o) {
    if (!isOn() && o.sync) o.body += ' ' + t('n_enable') + ' ' + t('n_priv');
    o.mode = 'confirm'; o.prev = V; V = o; paint(); }
  function comparisonReady() {
    return !!(W.HTMLDialogElement?.prototype?.showModal && local()?.mergeAccess && S.uid &&
      W.YWIdn?.account === S.uid && W.YWIdn?.isCurrent?.());
  }
  function canUseHistory() {
    return !!(V?.mode==='hist' && V.uid===S.uid && V.epoch===sessionEpoch &&
      V.identity===scope() && comparisonReady());
  }
  function canCompare() {
    return !!(comparisonReady() && V?.mode === 'choose' &&
      V.cloud?.scope === scope() && V.cloud.revision_guard === 1 && V.cloud.updated_at);
  }
  function stopComparison() {
    const old=comparison;
    if (!old) return;
    comparison=null;
    old.transfer?.abort();
    old.release?.();
    old.sheet?.dispose();
  }
  async function compareCloud(notes=false,earlier=null,kind='hist-items') {
    const messages=kind==='hist-messages',memories=kind==='hist-memories',library=kind==='hist-library';
    const boards=!earlier&&kind==='boards';
    const excerpts=messages||memories||library;
    const available=()=>earlier ? canUseHistory() && V.items?.includes(earlier) : canCompare();
    if (comparison || !available())return;
    const prior=V, L=local(), access=L.mergeAccess();
    if (!access?.current()) { toast(t('e_stale')); return; }
    const ticket=comparison={};
    const epoch=sessionEpoch,uid=S.uid,identity=scope();
    paint();
    let archiveHead=null,meta=prior.cloud,preview=null,receipt=null,waiting=false,committed=false;
    function clearPreview(){preview?.release?.();preview=null;}
    function back() {
      if (ticket!==comparison)return;
      stopComparison();
      if (V===prior) {
        if ((!earlier||(committed&&isOn())) && S.pending?.mode==='choose')V=S.pending;
        paint();
        const trigger=earlier && V===prior?'[data-a='+kind+'][data-i="'+V.items.indexOf(earlier)+'"]':
          boards?'[data-a=compare-boards]':notes?'[data-a=compare-notes]':'[data-a=compare]';
        root.querySelector(trigger)?.focus({preventScroll:true});
      }
    }
    function check() {
      assertSession(epoch);
      if (S.uid!==uid || scope()!==identity || !access.current() ||
          L!==local() || !available())throw mkErr('SAVE_AUTH');
      if (comparison!==ticket || V!==prior)throw mkErr('SAVE_SKIP');
      assertReceipt(receipt);
    }
    // Notebooks use settings. Manual memory copies require settings and
    // SQLite for both revisions. No comparison fetches attachments.
    async function readPart(full,settings=notes) {
      if(!Array.isArray(full.manifest?.files))throw mkErr('SAVE_CORRUPT');
      const {m}=await inspectManifest(full);
      check();
      const f=settings?m.ls:m.files.find(f=>f.p===access.key);
      if(!m.ls || !m.sig || !f || !f.n || (!settings && !f.p.startsWith('sqlite:')))throw mkErr('SAVE_OLD');
      if(f.n>(settings?24:64)*1024*1024)throw mkErr('SAVE_MERGE_LIMIT');
      if(f.z&&!CAN_GZ)throw mkErr('SAVE_OLD');
      let bytes=await stGet(uid+'/'+identity+'/b/'+f.h+(f.z?'.gz':''));
      check();
      if(f.z)bytes=await unpackFile(bytes,f.n,check);
      if(bytes.byteLength!==f.n || await sha(bytes)!==f.h)throw mkErr('SAVE_CORRUPT');
      check();
      if(!settings)return bytes;
      let data;
      try {data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
      catch {throw mkErr('SAVE_CORRUPT');}
      if(!data || typeof data!=='object' || Array.isArray(data) || !Object.values(data).every(v=>typeof v==='string'))
        throw mkErr('SAVE_CORRUPT');
      if(boards){
        const {boardDirectory}=await import('./yw-cloud-boards.mjs');
        check();
        return boardDirectory(data,uid);
      }
      if(memories){
        const {memorySettings}=await import('./yw-cloud-memory.mjs');
        check();
        return memorySettings(data);
      }
      return Object.hasOwn(data,'warmth.notes') ? data['warmth.notes'] : null;
    }
    async function compareBook(book,rev,currentCloud) {
      const [lib]=await Promise.all([import('./yw-cloud-notes.mjs'),import('./os/notes-merge.js')]);
      check();
      const name='warmth.notes';
      const key=physicalKey(name);
      const read=()=>readSetting(key);
      const host={hash:value=>sha(enc(value)),now:()=>Date.now(),valid:W.WarmthNoteMerge?.valid,
        current(){check();return !document.hidden && physicalKey(name)===key;},
        read,
        write(value){
          check();
          if(document.hidden || !heldForReview() || physicalKey(name)!==key)throw mkErr('SAVE_STALE');
          if(!lsSet(key,value))throw mkErr('SAVE_LOCAL');
          // A later readback or refresh failure must retain the review hold.
          committed=true;
          if(read()!==value)throw mkErr('SAVE_LOCAL');
        }
      };
      if(!host.valid)throw mkErr('SAVE_OLD');
      return lib.compareNotes(host,book,rev,currentCloud);
    }
    // Keep the new pending choice and review hold. Opening a copy never
    // accepts either whole save. Pass an opaque identifier, scoped to this tab.
    let copiedId;
    function visit() {
      if (!notes || !committed || !copiedId || comparison!==ticket)return;
      try {
        check();
        if (document.hidden || !heldForReview() || S.pending?.mode!=='choose')throw mkErr('SAVE_STALE');
      } catch { back(); return; }
      try { W.sessionStorage.setItem('warmth.notes.open',JSON.stringify({id:copiedId,at:Date.now()})); }
      catch { /* Notes also supports browsing the list directly. */ }
      back();
      decideLater();
      W.WarmthOS.nav('Notes.dc.html');
    }
    if(notes||earlier||boards){
      const hidden=()=>{if(document.hidden && !committed)back();};
      const changed=event=>{
        if(!preview || committed || comparison!==ticket || !ticket.sheet)return;
        if(event.key==null || (boards&&event.key.includes('warmth.vdesk.v1.')) || (memories ? event.key.includes('warmth.mem.meta.') : event.key==='warmth.notes' || event.key.endsWith(':warmth.notes'))){
          if(!preview.current()){
            clearPreview();
            ticket.sheet.fail('SAVE_STALE');
          }
        }
      };
      const unwatch=notes?null:access.watchHistory?.(()=>{
        if(!waiting && !committed && comparison===ticket && ticket.sheet && preview){
          if((boards||excerpts)&&preview.current())return;
          clearPreview();
          ticket.sheet.fail('SAVE_STALE');
        }
      },excerpts,memories,library,boards);
      if(notes||memories||boards)W.addEventListener('storage',changed);
      const checkLocks=()=>changed({key:null});
      if(library||memories||boards)W.addEventListener('focus',checkLocks);
      if(memories){
        W.addEventListener('warmth:memory-policy',checkLocks);
      }
      document.addEventListener('visibilitychange',hidden);
      W.addEventListener('pagehide',back);
      ticket.release=()=>{
        unwatch?.();
        clearPreview();
        W.removeEventListener('storage',changed);
        W.removeEventListener('focus',checkLocks);
        W.removeEventListener('warmth:memory-policy',checkLocks);
        document.removeEventListener('visibilitychange',hidden);
        W.removeEventListener('pagehide',back);
      };
    }
    async function download(refresh) {
      clearPreview();
      receipt=lsGet(K_REC);
      check();
      if (refresh || earlier) {
        const newer=await latest(identity);
        check();
        if (earlier && !notes && !newer)throw mkErr('SAVE_CURRENT_REQUIRED');
        if (!earlier && !newer)throw mkErr('SAVE_GONE');
        if (newer && newer.revision_guard!==1)throw mkErr(earlier?'SAVE_CURRENT_REQUIRED':'SAVE_GONE');
        meta=newer;
        if(!earlier) {
          await choose('conflict',meta,await snapshot(),'manual');
          check();
        }
      }
      let source,full;
      archiveHead=null;
      if(meta){
        full=await rpc('warmth_save_get',{p_scope:identity});
        check();
        if(!sameVersion(full,meta))throw mkErr('SAVE_STALE');
        checkVersion(full);
      }
      if(earlier){
        const {verifyHistoryList,verifyHistoryRow}=await import('./yw-cloud-notes.mjs');
        check();
        async function readArchive(row){
          const record=await rpc('warmth_save_history_get',{p_id:row.id});
          check();
          verifyHistoryRow(record,row,identity);
          return record;
        }
        source=await readArchive(earlier);
        // A deleted head can leave historical saves. The server returns
        // them newest first. Use the last retained settings as the privacy
        // boundary and pin the absence of a current head for every approval.
        if(!meta){
          const rows=await rpc('warmth_save_history_list',{p_scope:identity});
          check();
          verifyHistoryList(rows,earlier);
          archiveHead=rows[0];
          verifyHistoryList(rows,archiveHead);
          full=archiveHead.id===earlier.id ? source : await readArchive(archiveHead);
        }
      }else source=full;
      let plan;
      if(boards){
        if(typeof access.fromBoards!=='function')throw mkErr('SAVE_OLD');
        plan=await access.fromBoards(settings=>readPart(full,settings),uid);
      }else if(earlier&&!notes){
        const compare=library?access.fromLibrary:memories?access.fromMemories:messages?access.fromMessages:access.fromHistory;
        if(typeof compare!=='function')throw mkErr('SAVE_OLD');
        plan=await compare(settings=>readPart(full,settings),settings=>readPart(source,settings),source.rev);
      } else {
        const part=await readPart(source);
        plan=notes?await compareBook(part,source.rev,
          earlier?(source===full ? part : await readPart(full)):undefined):
          await access.open(part,source.rev);
      }
      try {
        await verifyHead();
        if((boards||notes||earlier) && !plan.current())throw mkErr('SAVE_STALE');
      } catch (error) { plan.release?.(); throw error; }
      preview=plan;
      ticket.sheet.show({entries:plan.entries,same:plan.same,skipped:plan.skipped,tree:plan.tree,
        name:source.device_name||t('unknown'),version:source.rev,at:fmtTime(source.updated_at)});
    }
    async function verifyHead() {
      check();
      if(earlier){
        const {verifyHistoryList,historyMatches}=await import('./yw-cloud-notes.mjs');
        check();
        const list=await rpc('warmth_save_history_list',{p_scope:identity});
        check();
        verifyHistoryList(list,earlier);
        if(archiveHead && !historyMatches(list[0],archiveHead))throw mkErr('SAVE_STALE');
      }
      const live=await latest(identity);
      check();
      if (archiveHead) {
        if (live || meta)throw mkErr('SAVE_STALE');
        return;
      }
      if(!sameVersion(live,meta) || live.revision_guard!==1)throw mkErr('SAVE_STALE');
    }
    async function add(selected,tree,dates) {
      check();
      if (!preview || committed)throw mkErr('SAVE_STALE');
      await L.flush();
      await verifyHead();
      if((boards||notes) && !preview?.current())throw mkErr('SAVE_STALE');
      const held=heldForReview();
      if (!held && (!lsSet(K_REVIEW,reviewOwner()) || !heldForReview()))throw mkErr('SAVE_LOCAL');
      let result;
      try {
        result=preview.apply(selected,tree,dates);
        committed=true;
      } catch(error) {
        if(!committed && !held)lsDel(K_REVIEW);
        throw error;
      }
      clearPreview();
      // A browser storage failure can occur after SQLite committed in RAM.
      // Never report durable success or offer a blind replay in that state.
      const snap=await snapshot();
      check();
      await choose(archiveHead?'missing':'conflict',meta,snap,'manual');
      check();
      copiedId=result.firstId;
      ticket.sheet.done(result);
    }
    function action(run,writing=false) {
      if (waiting || comparison!==ticket || committed)return;
      waiting=true;
      ticket.sheet.busy(writing);
      let called=false;
      guard(async()=>{
        called=true;
        if (comparison!==ticket)return;
        ticket.transfer=typeof AbortController==='function'?new AbortController():null;
        try { await run(); }
        catch(error) {
          if (comparison!==ticket)return;
          if (error?.code==='SAVE_AUTH')throw error;
          clearPreview();
          ticket.sheet.fail(committed?'unconfirmed':error?.code||error?.message);
        } finally {
          ticket.transfer=null;
          waiting=false;
        }
      }).then(()=>{
        if (!called && ticket===comparison) {
          waiting=false;
          ticket.sheet.fail('SAVE_NET');
        }
      });
    }
    try {
      const [{openChoice},panel]=await Promise.all([import('./yw-cloud-choice.mjs'),
        boards?import('./yw-cloud-board-view.mjs'):null]);
      if(ticket!==comparison)return;
      if(boards&&!panel?.boardView)throw mkErr('SAVE_OLD');
      ticket.sheet=openChoice({lang:lang(),back,notes,messages,memories,library,boardView:panel?.boardView,earlier:!!earlier,syncOn:isOn(),
        visit:notes&&typeof W.WarmthOS?.nav==='function'?visit:null,
        retry:()=>action(()=>download(true)),
        apply:(selected,tree,dates)=>action(()=>add(selected,tree,dates),true)});
      action(()=>download(false));
    } catch {
      if (ticket===comparison) { back(); toast(t('e_gen')); }
    }
  }
  function decideLater() {
    lsSet(K_ASK, S.uid);
    S.snooze = true;
    if (V && V.mode === 'choose') { S.pending = V; set(isOn() ? 'wait' : 'off'); }
    close();
  }
  function onClick(e) {
    const el = e.target.closest ? e.target.closest('[data-a]') : null; if (!el) return;
    const a = el.getAttribute('data-a');
    if (comparison)return;
    if (a === 'scrim') { if (V && (V.mode === 'main' || V.mode === 'hist')) close(); return; }
    if (a === 'close') return close();
    if (a === 'back') { V = (V && V.prev) || { mode: 'main' }; return paint(); }
    if (a === 'yes') { const f = V && V.run; close(); if (f) f(); return; }
    if (a === 'toggle') { if (isOn()) disable(); else show({ mode: 'enable' }); return; }
    if (a === 'enable') { close(); enable(); return; }
    if (a === 'sync') { run('manual', { force: true }); return; }
    if (a === 'compare') return compareCloud();
    if (a === 'compare-notes') return compareCloud(true);
    if (a === 'compare-boards') return compareCloud(false,null,'boards');
    if (a === 'resolve') { if (S.pending) show(S.pending); return; }
    if (a === 'later') return decideLater();
    if (a==='create-local' && V?.kind==='missing' && heldForReview()) {
      return confirmStep({title:t('b_create'),body:t('cf_create'),yes:t('b_create'),sync:true,run:confirmVersion('new')});
    }
    if (a === 'use-cloud' || a === 'pull') return confirmStep({ title: t('b_cloud'), body: t('cf_pull'), safe: true, yes: t('b_cloud'), sync: true, run: confirmVersion('cloud') });
    if (a === 'use-local') { const v = V; return confirmStep({ title: t('b_local'), body: t('cf_local') + (v && localEmpty(v.local) && cloudHas(v.cloud) ? ' ' + t('cf_empty') : ''), yes: t('b_local'), sync: true, run: confirmVersion('local') }); }
    if (a === 'hist') return histView(true);
    if (a === 'hist-notes' || a === 'hist-items' || a === 'hist-messages' || a === 'hist-memories' || a === 'hist-library' || a === 'hist-pick') {
      if (V?.mode!=='hist' || V.uid!==S.uid || V.epoch!==sessionEpoch || V.identity!==scope())return;
      const index=Number(el.getAttribute('data-i'));
      const x=V.items?.[index];
      if(!x || !Number.isSafeInteger(index) || !Number.isSafeInteger(x.id) || x.id<1)return;
      if(a!=='hist-pick')return compareCloud(a==='hist-notes',x,a);
      return confirmStep({ title: t('b_hist'), body: t('cf_hist', { t: fmtTime(x.created_at) }), safe: true, yes: t('b_hist'), sync: true, run: confirmVersion('history', x.id) });
    }
    if (a === 'del') {
      const meta = S.cloud;
      return confirmStep({ title: t('b_del'), body: t('cf_del'), danger: true, yes: t('b_del'),
        run: () => guard(() => removeCloud(meta)) });
    }
    if (a === 'undo' || a === 't-undo') { hideToast(); if (a === 't-undo' && !V) show({ mode: 'main' }); return confirmStep({ title: t('b_undo'), body: t('cf_undo'), yes: t('b_undo'), run: function () { guard(undoRestore); } }); }
    if (a === 't-res') { hideToast(); if (S.pending) show(S.pending); return; }
    if (a === 't-on') { hideToast(); show({ mode: 'enable' }); return; }
    if (a === 't-no') { hideToast(); lsSet(K_ASK, S.uid); return; }
  }
  // 使用者親手按的動作：跟自動同步排同一條隊，不會兩邊同時跑
  function guard(fn) {
    const account = S.uid, identity = scope(), epoch = sessionEpoch;
    return queue(async () => {
      if (!account || uidOf(await token()) !== account || account !== S.uid || scope() !== identity) throw mkErr('SAVE_AUTH');
      assertSession(epoch);
      return fn();
    },busy);
  }
  function localVersion(snap) {
    // A confirmation must not retain the entire SQLite export in memory.
    if (snap) return { generation: snap.generation, sig: snap.sig, receipt: snap.receipt };
    return { generation: edits, settings: settingsSignature(lsExport()), receipt: lsGet(K_REC) };
  }
  function confirmVersion(action, hid) {
    const expected = V?.basis || localVersion();
    const meta = V?.cloud || S.cloud, epoch = sessionEpoch;
    return function () {
      if (epoch !== sessionEpoch || !S.uid) return;
      S.pending = null;
      lsDel(K_OPT);
      lsSet(K_ON,S.uid);
      return guard(async () => {
        const snap = await snapshot();
        assertOwner(snap);
        assertReceipt(expected.receipt);
        const matches = expected.sig ? expected.sig === snap.sig :
          expected.settings === settingsSignature(snap.lsObj);
        if (action==='new') {
          if(!heldForReview())throw mkErr('SAVE_STALE');
          const live=await latest(snap.identity);
          assertOwner(snap);
          if(live || snap.generation!==expected.generation || !matches || edits!==snap.generation ||
             settingsSignature(lsExport())!==settingsSignature(snap.lsObj))
            return choose(live?'conflict':'missing',live,await snapshot(),'manual',true);
          return push(0,snap);
        }
        if (snap.generation !== expected.generation || !matches) {
          if (hid) return histView(true);
          return choose('conflict',meta,snap,'manual',true);
        }
        if (action === 'local') return push(Number(meta?.rev || 0),snap,{expectedMeta:meta});
        return pull('user',hid,{snap,meta,reason:'manual'});
      });
    };
  }
  function choose(kind, cloud, snap, reason, recheck = false) {
    const epoch = sessionEpoch;
    return summary().then(function (sum) {
      assertSession(epoch);
      const {manifest, ...info} = cloud || {};
      const metadata=cloud?info:null;
      S.cloud = metadata;
      const v = { mode: 'choose', kind, recheck, cloud: metadata, local: sum, basis: localVersion(snap) };
      S.pending = v; set(isOn() ? 'wait' : 'off');
      if (V && V.mode !== 'main') return;                       // 使用者正在看別的確認步驟
      if (reason === 'manual' || reason === 'open' || V) return show(v);
      if (S.snooze) return;
      if (reason === 'boot') return show(v);
      S.snooze = true;                                           // 用到一半才發現：先用一條提示，不突然擋住畫面
      toast(t(kind==='missing'?'ch_absent':kind === 'conflict' ? 'ch_conf' : 'ch_first'), { a: 't-res', n: t('b_ok'), pri: true, stay: true });
    });
  }
  // 還沒開啟：雲端已經有這個帳號的存檔 → 直接問要不要拿回來；沒有 → 問一次要不要開啟
  function offer(meta) {
    const epoch = sessionEpoch;
    if (S.snooze || lsGet(K_ASK) === S.uid || lsGet(K_OPT) === S.uid) return;
    if (meta) {
      S.snooze = true;
      const basis = localVersion();
      return summary().then(function (sum) {
        assertSession(epoch);
        const v = { mode: 'choose', kind: 'first', cloud: meta, local: sum, basis };
        S.pending = v;
        setTimeout(function () { if (epoch === sessionEpoch && !V && !isOn()) show(v); },2500);
      });
    }
    const other = jget(K_REC); if (other && other.uid && other.uid !== S.uid) return;   // 這台的資料跟過別的帳號：不主動邀請，免得把別人的資料傳上來（設定裡仍可手動開）
    // A timer can offer cloud save, but only an explicit choice can upload data.
    S.snooze = true;
    setTimeout(function () {
      if (epoch === sessionEpoch && !V && !isOn() && S.uid && lsGet(K_OPT) !== S.uid && lsGet(K_ASK) !== S.uid)
        toast(t('lead'), { a: 't-on', n: t('b_review'), pri: true, stay: true, b: { a: 't-no', n: t('b_later') } });
    }, 6000);
  }
  // 找回以前的存檔：列出伺服器保留的舊版本（back＝從雲端存檔面板點進來，可以按「取消」回去）
  async function histView(back) {
    const epoch = sessionEpoch;
    const v = { mode: 'hist', prev: back && V ? V : null, identity:scope(), epoch };
    if (V) { V = v; paint(); } else show(v);
    const done = function (o) { Object.assign(v, o); if (V === v) paint(); };
    if (!SB) return done({ err: t('na_body') });
    const uid = uidOf(await token());
    if (epoch !== sessionEpoch || !uid || (S.uid && S.uid !== uid)) return done({ err: t('h_login') });
    S.uid = uid;
    try {
      const a=await rpc('warmth_save_history_list',{p_scope:v.identity});
      if(epoch!==sessionEpoch || S.uid!==uid || v.identity!==scope())return done({err:t('h_login')});
      if(!Array.isArray(a) || a.some(x=>!x||!Number.isSafeInteger(x.id)||x.id<1 ||!Number.isSafeInteger(x.rev)||x.rev<1))return done({err:t('e_bad')});
      done({items:a,uid});
    }
    catch (e) { done({ err: e && e.code === 'SAVE_UNAVAILABLE' ? t('h_old') : e && e.code === 'SAVE_NET' ? t('e_net') : e && e.code === 'SAVE_AUTH' ? t('h_login') : t('e_gen') }); }
  }
  // 最近一份有角色的舊版本（沒登入、伺服器還沒更新、沒有 → null）：給「這台沒有角色」的提示用
  // Only the empty-profile hint is speculative. Never cancel a backup,
  // commit, restore, or a history view the user explicitly opened.
  let historyProbe = null, pageGone = false;
  function stopHistoryProbe() {
    const previous = historyProbe;
    historyProbe = null;
    if (previous) W.removeEventListener?.('beforeunload',stopHistoryProbe);
    previous?.controller?.abort();
  }
  W.addEventListener('pagehide', () => { pageGone = true; stopHistoryProbe(); });
  W.addEventListener('pageshow', () => { pageGone = false; });
  async function goodHistory() {
    const epoch = sessionEpoch, sc = scope(), viewer = local();
    if (!SB || !viewer || pageGone) return null;
    const account = () => W.YowenID?.session?.()?.id || W.YWIdn?.account || S.uid;
    const owner = account();
    if (!owner || W.YWIdn?.isCurrent?.() === false) return null;
    if (historyProbe?.current()) return historyProbe.job;
    stopHistoryProbe();
    const probe = historyProbe = {
      controller: typeof AbortController === 'function' ? new AbortController() : null,
      current: () => historyProbe === probe && !pageGone && epoch === sessionEpoch &&
        viewer === local() && sc === scope() && owner === account() && (!S.uid || S.uid === owner) &&
        W.YWIdn?.isCurrent?.() !== false && W.ywLock?.writable?.() !== false,
      accept: uid => uid === owner && probe.current()
    };
    // WebKit can tear down cross-origin requests before pagehide. Only
    // listen during this read. A cancelled navigation leaves the page live.
    W.addEventListener('beforeunload',stopHistoryProbe,{once:true});
    probe.job = rpc('warmth_save_history_list', { p_scope: sc }, probe).then(rows =>
      probe.current() && Array.isArray(rows) ? rows.find(row => Number(row?.summary?.chars) > 0) || null : null
    ).catch(() => null).finally(() => {
      if (historyProbe === probe) {
        W.removeEventListener?.('beforeunload',stopHistoryProbe);
        historyProbe = null;
      }
    });
    return probe.job;
  }
  function enable() {
    if (!S.uid) return;
    const opening = openingCheck;
    const join = opening && opening.job === busy && opening.epoch === sessionEpoch &&
      opening.uid === S.uid && opening.sc === scope() && !comparison;
    lsDel(K_OPT);
    lsSet(K_ON, S.uid);
    S.snooze = false;
    if (join) opening.enabled = true;
    set('idle');
    return join ? opening.job : run('manual', { force: true });
  }
  function disable() {
    if (S.uid) lsSet(K_OPT, S.uid);
    lsDel(K_ON);
    invalidate();
    if (V) V = { mode: 'main' };
    set('off');
  }
  function open() {
    mount();
    const epoch = sessionEpoch;
    undoHas().then(function (h) { if (epoch === sessionEpoch) { S.hasUndo = h; paint(); } });
    if (S.pending && S.state === 'wait') return show(S.pending);
    show({ mode: 'main' });
    if (S.uid && S.state !== 'syncing' && S.state !== 'unavailable') run('open');
  }

  // ---------------------------------------------------------------- 什麼時候同步
  let startup, started = false, hiddenAt = 0, lsSeen = '', lsAt = 0;
  function start() {
    if (started || W.ywLock?.writable?.()===false || W.YWIdn?.isCurrent?.()===false) return;
    started = true;
    const epoch = sessionEpoch;
    clearInterval(startup);
    let n = 0;
    const wait = startup = setInterval(function () {
      if (local()) {
        clearInterval(wait);
        const note = jget(K_NOTE);
        if (note && note.t === 'pulled') { lsDel(K_NOTE); undoHas().then(function (h) { if (epoch !== sessionEpoch) return; S.hasUndo = h; toast(note.h ? t('tp_hist', { t: note.h }) : t('tp_pull', { d: note.dev || t('unknown') }), h ? { a: 't-undo', n: t('tp_undo') } : null); }); }
        run('boot');
      } else if (++n > 240) clearInterval(wait);
    }, 500);
  }
  document.addEventListener('yowen:authenticated', function () { started = false; S.snooze = false; start(); });
  function invalidate() {
    sessionEpoch++;
    stopHistoryProbe();
    openingCheck = null;
    compared=null;
    stopComparison();
    clearTimeout(timer);
    firstDirty = retryMs = retryAt = throttledUntil = 0;
    busy = null;
    again = false;
    S.pending = null;
    pullCtl?.abort();
    for (const transfer of activeTransfers) transfer.abort();
    activeTransfers.clear();
    endPull();
    overlay(false);
    clearTimeout(tT);
    if (tst) { tst.classList.remove('on','in'); tst.replaceChildren(); }
  }
  function stopSync() {
    clearInterval(startup);
    started=false;
    invalidate();
    V = null;
    if (root) { root.classList.remove('on','in'); root.lastChild?.replaceChildren(); }
    S.hasUndo = false;
    S.snooze = false;
    noAutoPull = false;
    edits++;
    dirty=false;
    lsSeen='';
    S.uid='';
    S.cloud=null;
    S.pending=null;
    set('signedout');
  }
  document.addEventListener('yowen:logout',stopSync);
  document.addEventListener('yw:writer-paused',stopSync);
  document.addEventListener('yw:owner-leaving',stopSync);
  try { const Y = W.YowenID; if (Y && Y.session && Y.session() && Y.session().id) start(); } catch (e) { /* 等登入事件 */ }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); flushAct(); if (isOn() && dirty) run('hide'); }
    else if (isOn() && hiddenAt && Date.now() - hiddenAt > 60000) run('focus');
  });
  W.addEventListener('pagehide', flushAct);
  W.addEventListener('online', function () {
    if (!retryAt || !isOn() || busy) return;
    const now = Date.now();
    retryAt = Math.max(throttledUntil, Math.min(retryAt, now + 250 + Math.random() * 750));
    wake('retry', retryAt - now);
  });
  // 各 App 存在 localStorage 的東西沒有寫入通知：使用者有在用的時候，每半分鐘看一次有沒有變
  setInterval(function () {
    if (document.visibilityState !== 'visible' || !isOn() || busy) return;
    recentActivation();
    if (actAt <= lsAt) return;
    lsAt = Date.now();
    let s;
    try { s = settingsSignature(lsExport()); } catch (e) { onErr(e); return; }
    if (lsSeen && s !== lsSeen) changed(4000);
    lsSeen = s;
  }, 30000);
  setInterval(function () { if (isOn() && !busy && document.visibilityState === 'visible') run('tick'); }, 300000);

  W.YWCloud = { open: open, history: function () { mount(); return histView(false); }, goodHistory: goodHistory, signedIn: function () { return !!SB && !!S.uid; }, status: status, enable: enable, disable: disable, syncNow: function () { return run('manual', { force: true }); } };
})();
