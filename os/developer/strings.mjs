const rows=`
未要求任何能力|未要求任何能力|リクエストなし|요청한 기능 없음|No capabilities requested
程式發生錯誤|程序发生错误|アプリでエラーが発生しました|앱 오류가 발생했습니다|App error
已攔下外部資源|已拦截外部资源|外部リソースをブロックしました|외부 리소스를 차단했습니다|External resource blocked
只預覽，未寫入|仅预览，未写入|プレビューのみ。未保存です|미리보기 전용 · 저장하지 않음|Preview only · nothing saved
開發者控制台|开发者控制台|開発者コンソール|개발자 콘솔|Developer console
正在核對版本…|正在核对版本…|バージョンを確認中…|버전 확인 중…|Verifying version…
這次允許哪些請求？|本次允许哪些请求？|今回許可するリクエストは？|이번에 어떤 요청을 허용할까요?|Which requests can the app make this time?
每筆新增仍需你確認。關閉、切到背景或超過 30 分鐘後，本次授權與暫存內容會清除。|每次新增仍需你确认。关闭、切到后台或超过 30 分钟会清除本次授权与临时内容。|追加のたびに確認します。終了、バックグラウンド移行、30 分経過で許可と一時データが消えます。|추가할 때마다 확인합니다. 종료, 백그라운드 전환 또는 30분 경과 시 권한과 임시 데이터가 사라집니다.|You confirm each addition. Closing, moving to the background or reaching 30 minutes clears this session and its temporary data.
只執行你信任的程式。請勿輸入帳密或私人資料。|只运行你信任的程序。请勿输入账号密码或隐私信息。|信頼できるアプリのみ実行してください。認証情報や個人情報の入力は避けてください。|신뢰하는 앱만 실행하세요. 로그인 정보나 개인 정보를 입력하지 마세요.|Run only code you trust. Keep credentials and private details out of the app.
開啟這一次|仅本次打开|今回だけ開く|이번만 열기|Open once
未開啟應用|应用未打开|開けませんでした|앱이 열리지 않음|App closed
重試|重试|再試行|다시 시도|Retry
關閉並撤銷|关闭并撤销|終了して許可を取り消す|닫고 권한 취소|Close and revoke
授權已失效|授权已失效|許可が失効しました|권한 만료|Session ended
正在處理…|正在处理…|処理中…|처리 중…|Working…
已新增|已新增|追加しました|추가됨|Added
已拒絕|已拒绝|辞退済み|거절함|Declined
未收到結果，請先查操作紀錄。|没有收到结果，请先查看操作记录。|結果を受信できませんでした。先に操作履歴を確認してください。|결과를 받지 못했습니다. 먼저 기록을 확인하세요.|No receipt. Check activity before trying again.
到期時間|到期时间|有効期限|만료 시각|Expires
已核對以上內容|已核对以上内容|内容を確認しました|내용을 확인했습니다|I checked the content above
拒絕|拒绝|辞退|거절|Decline
僅新增這一筆|只添加这一项|この 1 件のみ追加|이 항목만 추가|Add just this item
已安裝|已安装|入手済み|설치됨|Installed
程式編輯|程序编辑|エディター|코드 편집|Editor
操作紀錄|操作记录|操作履歴|활동 기록|Activity
關閉|关闭|閉じる|닫기|Close
返回|返回|戻る|뒤로|Back
手冊|手册|ガイド|안내|Guide
核對失敗|核对失败|確認失敗|확인 실패|Unverified
已啟用|已启用|有効|활성화됨|Enabled
未啟用|未启用|無効|비활성|Disabled
程式或儲存內容不符，無法開啟。|程序或存储内容不符，无法打开。|コードまたは保存データが一致しないため開けません。|코드 또는 저장 데이터가 달라 열 수 없습니다.|Code or storage mismatch. Launch blocked.
打開|打开|開く|열기|Open
停用|停用|無効化|비활성화|Disable
檢視並啟用|查看并启用|確認して有効化|확인 후 활성화|Review and enable
檢視程式|查看代码|コードを見る|코드 보기|View code
移出主畫面|从主屏幕移除|ホームから外す|홈에서 제거|Remove from Home
放到主畫面|放到主屏幕|ホームに追加|홈에 추가|Add to Home
匯出|导出|書き出す|내보내기|Export
卸載|卸载|アンインストール|설치 삭제|Uninstall
從一行文字開始|从一行文字开始|一行から始めよう|한 줄에서 시작하기|Start with a line
試寫一個小工具，把選定的文字帶到檔案或行事曆。|试写一个小工具，把选中的文字带到文件或日历。|短い文章をファイルやカレンダーに送るツールを作ってみましょう。|고른 글을 파일이나 캘린더에 보내는 도구를 만들어 보세요.|Build a small app to send selected text to Files or Calendar.
打開範例|打开示例|サンプルを開く|예제 열기|Open example
匯入套件|导入程序包|パッケージを読み込む|패키지 가져오기|Import package
此身分的應用|此身份的应用|このプロフィールのアプリ|이 프로필의 앱|Apps for this profile
APP 工坊|APP 工坊|APP 工房|앱 공방|App Lab
開啟雲端存檔後，程式會隨存檔同步。啟用決定只留在這台裝置。|开启云存档后，代码会随存档同步。启用决定仅保存在这台设备。|クラウド保存時はコードも同期されます。有効化はこの端末のみです。|클라우드 저장 시 코드는 동기화되며 활성화는 이 기기에만 적용됩니다.|Cloud saves can sync code. Enabling an app applies only to this device.
尚未安裝 SDK 應用|还没有安装 SDK 应用|SDK アプリは未インストールです|설치한 SDK 앱이 없습니다|No SDK apps installed
先預覽範例，再回到編輯頁檢查程式。|先预览示例，再回到编辑页检查代码。|サンプルを試してエディターでコードを確認できます。|예제를 미리 본 후 편집기에서 코드를 확인하세요.|Preview the example and inspect its code in the editor.
載入範例|加载示例|サンプルを読み込む|예제 불러오기|Load example
本頁只保留這次的編輯。離開前請匯出套件。|此页只保留本次编辑。离开前请导出程序包。|編集内容は一時的です。閉じる前に書き出してください。|편집은 이번 세션에서만 유지됩니다. 나가기 전 내보내세요.|Edits last for this session. Export before leaving.
名稱|名称|名前|이름|Name
作者|作者|作者|작가|Author
簡介|简介|説明|설명|Description
套件 ID|程序包 ID|パッケージ ID|패키지 ID|Package ID
版本|版本|版|버전|Edition
圖案|图案|絵文字|이모지|Icon
顏色|颜色|色|색상|Color
可申請的能力|可申请的能力|要求できる機能|요청 가능 기능|Requested capabilities
預覽|预览|プレビュー|미리 보기|Preview
核對與安裝|核对与安装|確認してインストール|확인 및 설치|Review install
隔離預覽|隔离预览|隔離プレビュー|격리된 미리보기|Sandbox preview
不寫入存檔|不写入存档|保存しません|저장하지 않음|No writes
按「預覽」執行目前程式。|点击“预览”运行当前代码。|「プレビュー」でコードを実行します。|미리보기로 코드를 실행하세요.|Choose Preview to run the current code.
這台裝置的啟用確認|确认在本机启用|この端末で有効化|이 기기에서 활성화|Enable on this device
核對升級|核对升级|更新を確認|업데이트 확인|Review update
核對安裝|核对安装|インストールを確認|설치 확인|Review installation
未署名|未署名|作者不明|서명 없음|Unknown author
取代已安裝版本|替换已安装版本|置き換えるバージョン|교체할 버전|Replaces installed version
作者與 ID 由製作者填寫。指紋可比對檔案，無法證明作者身分。|作者与 ID 由制作者填写。指纹可比对文件，无法证明作者身份。|作者名と ID は申告制です。ハッシュは内容の照合用で、作者を証明しません。|작성자와 ID는 직접 입력합니다. 해시는 파일 비교용이며 신원을 보증하지 않습니다.|Author and ID are self-reported. The fingerprint verifies content only.
每次打開都要選擇允許的請求。|每次打开都要选择允许的请求。|起動時に毎回許可を選びます。|실행할 때마다 허용할 요청을 고릅니다.|Choose allowed requests each time you open the app.
安裝後需另外啟用。原有檔案和待辦將保留。|安装后需单独启用。现有文件和待办会保留。|インストール後に有効化が必要です。既存のファイルとタスクは残ります。|설치 후 따로 활성화하세요. 기존 파일과 할 일은 유지됩니다.|Enable separately after installation. Existing files and tasks stay intact.
已核對版本與來源|已核对版本与来源|バージョンと入手元を確認しました|버전과 출처를 확인했습니다|I checked the version and source
啟用|启用|有効化|활성화|Enable
升級|升级|更新|업데이트|Update
安裝|安装|インストール|설치|Install
重新整理|重新整理|更新|새로 고침|Refresh
保留最近 400 筆決定與執行結果。未記錄檔名、內文或提醒時間。|保留最近 400 次决定与执行结果。不记录文件名、正文或提醒时间。|最新 400 件の決定と結果を保存します。ファイル名、本文、通知日時は記録しません。|최근 결정과 결과 400건을 보관합니다. 파일명, 내용, 알림 시각은 기록하지 않습니다.|Shows the latest 400 decisions and outcomes. File names, content and reminder times stay out of this log.
還沒有操作紀錄。|还没有操作记录。|履歴はありません。|아직 기록이 없습니다.|No activity yet.
顯示更早紀錄|显示更早记录|過去の履歴を表示|이전 기록 더 보기|Show older entries
套件以 UTF-8 輸出，含單一 HTML。版本示例 1.2.0，更新時數字必須遞增。|程序包以 UTF-8 导出，包含单一 HTML。版本例如 1.2.0，更新时数字必须递增。|UTF-8 の単一 HTML を含む形式です。バージョンは 1.2.0 など、更新時は番号を上げます。|UTF-8 형식에 HTML 하나가 포함됩니다. 버전은 1.2.0처럼 쓰고 업데이트 시 올려 주세요.|A package contains one HTML document in UTF-8. Use a version like 1.2.0 and increase it with each update.
提醒時間採用毫秒，限未來 366 天內。文字上限 8000 字元。每 10 分鐘最多 12 次核對。|提醒用毫秒计，仅限未来 366 天。文本最多 8000 字符。每 10 分钟最多 12 次核对。|日時はミリ秒、今後 366 日まで。本文は 8000 文字まで。確認は 10 分間に 12 件まで。|알림은 밀리초로 향후 366일 이내입니다. 본문은 8000자, 확인은 10분당 12건까지입니다.|Reminders use Unix milliseconds within the next 366 days. Limit text to 8,000 characters and requests to 12 reviews per 10 minutes.
請勿輸入帳密。應用不提供帳號、通訊、裝置或真實檔案存取。|请勿输入账号密码。应用不提供账号、通信、设备或真实文件访问。|認証情報を入力しないでください。アカウント、通信、端末、実ファイルへのアクセスは提供しません。|로그인 정보를 입력하지 마세요. 계정, 통신, 기기 또는 실제 파일에 접근할 수 없습니다.|Keep credentials out. The SDK grants no access to accounts, messages, device tools or real files.
預覽只回傳 preview。正式執行時，只有本次核准的寫入會回傳成功。|预览只返回 preview。正式运行时，只有本次批准的写入会返回成功。|プレビューの結果は preview です。実行時は今回承認した追加のみ成功します。|미리보기는 preview를 반환합니다. 실행 중에는 이번에 승인한 쓰기만 성공합니다.|Preview returns preview. Only additions approved this time return success in the installed app.
下載範例|下载示例|サンプルをダウンロード|예제 다운로드|Download example
取代編輯內容？|替换编辑内容？|編集内容を置き換えますか？|편집 내용을 바꿀까요?|Replace this draft?
尚未匯出的修改會被取代。|未导出的修改会被替换。|未出力の変更が失われます。|내보내지 않은 변경 사항이 사라집니다.|Unexported edits will be lost.
取代|替换|置き換える|바꾸기|Replace
已安裝，請核對後啟用。|已安装，请核对后启用。|インストール完了。確認後に有効化してください。|설치했습니다. 확인 후 활성화하세요.|Installed. Review to enable.
將移除這個程式與圖示。已建立的檔案及待辦會保留。|将移除此程序和图标。已创建的文件和待办会保留。|アプリとアイコンを削除します。作成済みのファイルとタスクは残ります。|앱과 아이콘을 삭제합니다. 생성한 파일과 할 일은 유지됩니다.|Removes the app and its icon. Created files and tasks stay intact.
確認卸載|确认卸载|アンインストールを確定|삭제 확인|Confirm uninstall
新增虛擬文字檔|新增虚拟文本文件|仮想テキストファイルを追加|가상 텍스트 파일 추가|Add a virtual text file
加入行事曆待辦|添加日历待办|カレンダーにタスクを追加|캘린더 할 일 추가|Add a calendar task
套件結構不符。請匯入 SDK 1 的 warmth.app 檔。|程序包结构不符。请导入 SDK 1 的 warmth.app 文件。|SDK 1 の warmth.app ファイルを指定してください。|SDK 1용 warmth.app 파일이 필요합니다.|Choose a valid SDK 1 warmth.app file.
JSON 讀取失敗。|JSON 读取失败。|JSON を読めません。|JSON을 읽을 수 없습니다.|Invalid JSON.
只支援 SDK 1。|仅支持 SDK 1。|SDK 1 のみ対応。|SDK 1만 지원합니다.|Only SDK 1 is supported.
ID 請填 3 到 6 段小寫名稱，例如 example.team.app。|ID 请填 3 到 6 段小写名称，例如 example.team.app。|ID は example.team.app のように小文字で 3〜6 段にしてください。|ID는 example.team.app처럼 소문자 3~6단계로 입력하세요.|Use a lowercase ID in 3 to 6 parts, such as example.team.app.
請填三段數字版本，例如 1.0.1。|请填写三段数字版本，例如 1.0.1。|1.0.1 のような 3 部の番号を指定してください。|1.0.1처럼 숫자 세 부분으로 버전을 입력하세요.|Use three numbers, such as 1.0.1.
含有未開放或重複的能力。|有未开放或重复的能力。|未対応または重複した機能です。|미지원 또는 중복 기능입니다.|Unsupported or duplicate capability.
請檢查名稱、作者和簡介，移除前後空白或特殊符號。|请检查名称、作者和简介，移除前后空格或特殊符号。|名前、作者、説明の空白や特殊記号を確認してください。|이름, 작성자, 소개에 있는 앞뒤 공백 또는 특수 문자를 지우세요.|Check name, author and description for extra spaces or special characters.
請填圖案和顏色。|请输入图案和颜色。|絵文字と色を設定してください。|아이콘과 색상을 지정하세요.|Set the icon and color.
請提供 150 KB 以內的 HTML。|请输入 150 KB 以内的 HTML。|HTML は 150 KB 以内です。|HTML은 150 KB까지입니다.|Provide up to 150 KB of HTML.
請求格式或時間不符。|请求格式或时间不符。|形式または日時が無効です。|요청 형식이나 시각이 잘못되었습니다.|Invalid request or time.
套件上限為 400 KB。|程序包上限为 400 KB。|パッケージは 400 KB まで。|패키지는 400 KB까지입니다.|Package limit is 400 KB.
版本或授權已改變，請重新核對。|版本或授权已改变，请重新核对。|バージョンまたは許可が変わりました。再確認してください。|버전 또는 권한이 변경되었습니다. 다시 확인하세요.|Version or permission changed. Check again.
請回到原本的身分與可寫入的視窗。|请回到原身份和可写的窗口。|元のプロフィールと編集可能な画面に戻ってください。|원래 프로필과 쓰기 가능한 창으로 돌아가세요.|Return to the original profile and a writable window.
找不到應用。|找不到应用。|アプリが見つかりません。|앱을 찾을 수 없습니다.|App unavailable.
請先在控制台檢視並啟用這個版本。|请先在控制台查看并启用此版本。|先にコンソールで確認し有効化してください。|콘솔에서 먼저 확인 후 이 버전을 활성화하세요.|Review and enable this version in the console first.
同一套件只能升級。請提高版本號碼。|同一程序包只能升级。请提高版本号。|更新には新しいバージョン番号が必要です。|업데이트할 때는 버전 번호를 높여 주세요.|Increase the version number to update the package.
請檢查裝置空間或 40 個應用的上限。|请检查设备空间或 40 个应用的上限。|端末の空き容量と 40 件の上限を確認してください。|기기 공간과 앱 40개 한도를 확인하세요.|Check device storage and the 40-app limit.
未授權此請求。|未授权此请求。|許可されていません。|허용되지 않은 요청입니다.|Request disallowed.
請求過多，請稍後再試。|请求过多，请稍后重试。|しばらく待って再試行してください。|요청이 많습니다. 잠시 후 다시 시도하세요.|Too many requests. Try again later.
核對已逾時。|核对已超时。|確認時間が過ぎました。|확인 시간이 지났습니다.|Review expired.
請先完成目前的核對。|请先完成当前的核对。|進行中の確認を先に終えてください。|현재 확인을 먼저 마치세요.|Finish the current review first.
已有同名檔案，未覆寫。|已有同名文件，未覆盖。|同名のファイルがあります。上書きはしていません。|같은 이름의 파일이 있어 덮어쓰지 않았습니다.|A file with this name already exists. Nothing changed.
虛擬檔案空間不足。|虚拟文件空间不足。|仮想ファイルの空き容量が足りません。|가상 파일에 남은 공간이 부족합니다.|Not enough space in Files.
請換個檔名。|请更换文件名。|別のファイル名にしてください。|다른 파일명을 사용하세요.|Choose another file name.
操作未完成，請回到餘溫重新整理。|操作未完成，请返回余温刷新。|完了できませんでした。餘溫に戻って更新してください。|작업이 끝나지 않았습니다. WARMTH로 돌아가 새로 고치세요.|Could not finish. Refresh in WARMTH.
裝置權限|设备权限|端末の許可|기기 권한|Device settings
開啟應用|启动应用|アプリを起動|앱 실행|Launch
未授權|未授权|許可なし|권한 없음|No grants
待核對|待核对|確認待ち|검토 대기|Review
已核准|已批准|承認済み|승인됨|Approved
逾時|超时|期限切れ|시간 만료|Expired
已關閉|已关闭|終了|닫힘|Closed
已撤銷|已撤销|取消済み|취소됨|Revoked
已換到其他視窗|已切换到其他窗口|ほかの画面へ移動|다른 창으로 전환|Replaced by another window
未完成|未完成|未完了|미완료|Failed
已停用|已停用|無効にしました|비활성화됨|Disabled
`.trim().split('\n');
const dict=new Map(rows.map(row=>{const fields=row.split('|');return [fields[0],fields];}));
export function t(key) {
  const index=['zh-Hant','zh-Hans','ja','ko','en'].indexOf(globalThis.WarmthI18n?.lang());
  return index>0 && dict.get(key)?.[index] || key;
}
export const capName=k=>t(k==='notes.propose'?'新增虛擬文字檔':'加入行事曆待辦');
const errors={
  invalid_package:'套件結構不符。請匯入 SDK 1 的 warmth.app 檔。',invalid_json:'JSON 讀取失敗。',
  unsupported_api:'只支援 SDK 1。',invalid_id:'ID 請填 3 到 6 段小寫名稱，例如 example.team.app。',
  invalid_version:'請填三段數字版本，例如 1.0.1。',invalid_permission:'含有未開放或重複的能力。',
  invalid_label:'請檢查名稱、作者和簡介，移除前後空白或特殊符號。',invalid_icon:'請填圖案和顏色。',
  invalid_html:'請提供 150 KB 以內的 HTML。',invalid_request:'請求格式或時間不符。',
  package_limit:'套件上限為 400 KB。',changed:'版本或授權已改變，請重新核對。',
  profile_changed:'請回到原本的身分與可寫入的視窗。',missing_app:'找不到應用。',session_closed:'授權已失效',
  disabled:'請先在控制台檢視並啟用這個版本。',obsolete:'同一套件只能升級。請提高版本號碼。',
  storage:'請檢查裝置空間或 40 個應用的上限。',permission_denied:'未授權此請求。',rate_limit:'請求過多，請稍後再試。',
  expired:'核對已逾時。',busy:'請先完成目前的核對。',name_conflict:'已有同名檔案，未覆寫。',
  out_of_space:'虛擬檔案空間不足。',bad_filename:'請換個檔名。'
};
export const error=e=>t(Object.hasOwn(errors,e?.message)?errors[e.message]:'操作未完成，請回到餘溫重新整理。');
const labels={access:'裝置權限',launch:'開啟應用',isolated:'未授權',review:'待核對',approved:'已核准',denied:'已拒絕',
  expired:'逾時',closed:'已關閉',revoked:'已撤銷',replaced:'已換到其他視窗',failed:'未完成',enabled:'已啟用',disabled:'已停用'};
export const outcome=s=>s.split('+').map(k=>Object.hasOwn(labels,k)?t(labels[k]):capName(k)).join(' · ');
