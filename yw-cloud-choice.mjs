// On-demand, top-level cloud comparison. Only escaped plain text is rendered.
import {h,set} from './os/shared/markup.mjs';
const words={
  title: ["選擇要帶回的內容","选择要带回的内容","取り込む内容を選ぶ","가져올 항목 선택","Choose what to bring over"],
  loading: ["正在驗證雲端版本與檔案…","正在验证云端版本和文件…","クラウドの版とファイルを確認中…","클라우드 버전과 파일 확인 중…","Checking the cloud version and files…"],
  writing: ["再次核對版本，儲存到這台裝置…","再次核对版本，保存到这台设备…","版を再確認してこの端末に保存中…","버전을 다시 확인하고 이 기기에 저장 중…","Rechecking versions and saving on this device…"],
  back: ["返回","返回","戻る","돌아가기","Back"],
  dismiss: ["返回版本選擇","返回版本选择","セーブの選択へ","버전 선택으로","Back to saves"],
  retry: ["重新比對","重新比较","再比較","다시 비교","Compare again"],
  review: ["核對選取項目","核对所选项","選択を確認","선택 항목 확인","Review selection"],
  add: ["確認加入這台裝置","确认添加到这台设备","この端末に追加する","이 기기에 추가 확인","Confirm and add locally"],
  hint: ["只新增勾選的內容。相同或已匯入的項目會略過。","只添加勾选的内容。相同或已导入的项目会跳过。","選んだ分だけを追加します。同じ内容や取り込み済みの項目は省きます。","선택한 항목만 추가합니다. 일치하거나 이미 가져온 항목은 건너뜁니다.","Only checked items will be added. Matching or previously imported items are skipped."],
  folder: ["空資料夾","空文件夹","空のフォルダー","빈 폴더","Empty folders"],
  directory: ["資料夾","文件夹","フォルダー","폴더","Folders"],
  tree: ["保留資料夾","保留文件夹","フォルダーを保持","폴더 구조 유지","Keep folders"],
  flat: ["只放根目錄","只放根目录","最上位にまとめる","최상위에만 추가","Root only"],
  reset: ["切換方式會清空勾選。","切换方式会清空勾选。","保存方法を変えると選択が解除されます。","저장 방식을 바꾸면 선택이 해제됩니다.","Switching modes clears your selection."],
  allFolders: ["全部位置","全部位置","すべての場所","모든 위치","All locations"],
  checkFolder: ["勾選整個資料夾","勾选整个文件夹","このフォルダー内をすべて選択","폴더 전체 선택","Select entire folder"],
  clearFolder: ["取消勾選此夾","取消勾选此文件夹","このフォルダー内を選択解除","폴더 선택 해제","Deselect folder"],
  checkPage: ["勾選這一頁","勾选这一页","このページを選択","이 페이지 선택","Select page"],
  clearPage: ["取消勾選這一頁","取消勾选这一页","このページを選択解除","이 페이지 선택 해제","Deselect page"],
  subtree: ["含子資料夾及其他頁面，只勾選可帶回的項目。","含子文件夹和其他页面，只勾选可带回的项目。","サブフォルダーと他のページも含め、取り込める項目だけを選びます。","하위 폴더와 다른 페이지의 가져올 수 있는 항목도 포함됩니다.","Includes eligible items in subfolders and on other pages."],
  scopeTree: ["只帶回文字檔、空資料夾與自己建立的待辦。聊天、角色、圖片及其他檔案會略過。","只带回文本文件、空文件夹和自己创建的待办。聊天、角色、图片和其他文件会跳过。","文書、空のフォルダー、自分のタスクのみが対象です。チャット、キャラ、画像などは除外します。","텍스트 파일과 빈 폴더, 직접 만든 할 일만 가져옵니다. 대화, 캐릭터, 이미지 등은 제외됩니다.","Only text files, empty folders and tasks you created are eligible. Chats, characters, images and other files are excluded."],
  whereTree: ["每批會依下列路徑新建資料夾，同名會另取名稱。待辦保留日期與完成狀態，沿用本機行事曆分享設定。","每批按下列路径新建文件夹，同名会另取名称。待办保留日期与完成状态，沿用本地日历共享设置。","毎回、表示したパスに新しいフォルダーを作ります。同名の場合は別名になります。タスクは日付と完了状態を保ち、この端末のカレンダー共有設定に従います。","표시한 경로에 매번 폴더를 새로 만듭니다. 이름이 겹치면 새 이름을 씁니다. 할 일은 날짜와 완료 상태를 유지하며 이 기기의 일정 공유 설정을 따릅니다.","Each batch creates new folders at the paths shown. Duplicate names are renamed. Tasks keep dates and completion status and use this device’s calendar sharing settings."],
  total: ["含新資料夾","含新文件夹","新規フォルダー込み","새 폴더 포함","Including new folders"],
  scope: ["只比較雲端文字檔與自己建立的待辦。聊天、角色、圖片和其他檔案不在此清單。","只比较云端文本文件和自己创建的待办。聊天、角色、图片和其他文件不在此清单。","対象はクラウドのテキスト文書と自分のタスクだけです。チャット、キャラ、画像や他のファイルは含みません。","클라우드의 텍스트 파일과 직접 만든 할 일만 비교합니다. 대화, 캐릭터, 이미지 등은 제외됩니다.","This compares cloud text files and tasks you created. Chats, characters, images and other files are excluded."],
  where: ["文字檔會加入虛擬檔案根目錄。待辦會保留日期及完成狀態，沿用這台裝置的行事曆分享設定。","文本文件会添加到虚拟文件根目录。待办保留日期和完成状态，沿用这台设备的日历共享设置。","文書は仮想ファイルの最上位へ。タスクは日付と完了状態を保ち、この端末のカレンダー共有設定に従います。","파일은 가상 파일 최상위에 추가됩니다. 할 일은 날짜와 완료 상태를 유지하고 이 기기의 캘린더 공유 설정을 따릅니다.","Text files go to the virtual root folder. Tasks keep dates and completion status and use this device’s calendar sharing settings."],
  confirm: ["只會新增下列項目，不會蓋掉本機內容。這個步驟不會上傳存檔。","只会添加以下项目，不会覆盖本地内容。此步骤不会上传存档。","以下だけを追加します。端末の既存データは上書きせず、アップロードもしません。","아래 항목만 추가합니다. 기존 내용을 덮어쓰거나 저장 데이터를 업로드하지 않습니다.","These items will be added as new entries. Local data stays intact and nothing is uploaded."],
  done: ["已儲存到這台裝置","已保存到这台设备","この端末に保存しました","이 기기에 저장했습니다","Saved on this device"],
  next: ["自動同步已暫停。其他內容仍留在各自的存檔。繼續同步前，請先保存兩邊要保留的資料。","自动同步已暂停。其他内容仍留在各自的存档。继续同步前，请先保存两边要保留的数据。","自動同期を一時停止中。他の内容は各セーブに残っています。同期の前に両方の必要な内容を保存してください。","자동 동기화가 일시 중지되었습니다. 나머지는 각 저장본에 남습니다. 동기화 전 양쪽의 필요한 자료를 보관하세요.","Automatic sync is on hold. Everything else remains in separate saves. Back up anything you need from both before resuming sync."],
  cloud: ["雲端","云端","クラウド","클라우드","Cloud"],
  here: ["這台裝置","这台设备","この端末","이 기기","This device"],
  same: ["已略過相同或已匯入項目","已跳过相同或已导入的项目","一致・取り込み済み","일치 또는 이미 가져옴","Matching or imported"],
  skipped: ["無法匯入","无法导入","取り込み対象外","가져올 수 없음","Ineligible"],
  text: ["文字檔","文本文件","文書","텍스트 파일","Text files"],
  task: ["待辦","待办","タスク","할 일","Tasks"],
  diff: ["有差異","有差异","相違あり","변경 사항","Different versions"],
  all: ["全部","全部","すべて","전체","All"],
  saveAs: ["另存為","另存为","保存名","새 이름","Save as"],
  date: ["到期","到期","期日","기한","Due"],
  finished: ["已完成","已完成","完了","완료","Done"],
  open: ["未完成","未完成","未完了","미완료","Open"],
  empty: ["沒有可新增的項目。","没有可添加的项目。","追加できる項目はありません。","추가할 항목이 없습니다.","No items to add."],
  noText: ["無內文","无正文","本文なし","내용 없음","No text"],
  inspect: ["查看內容","查看内容","内容を見る","내용 보기","View contents"],
  selected: ["已選","已选","選択中","선택","Selected"],
  prev: ["上一頁","上一页","前のページ","이전 페이지","Previous"],
  more: ["下一頁","下一页","次のページ","다음 페이지","Next"],
  cap: ["一次最多加入 50 項，合計 2 MiB。請減少選取項目。","一次最多添加 50 项，合计 2 MiB。请减少所选项。","一度に 50 件、合計 2 MiB までです。選択を減らしてください。","한 번에 최대 50개, 총 2 MiB입니다. 선택을 줄여 주세요.","Choose up to 50 items and 2 MiB at a time. Remove some items to continue."],
  stale: ["存檔已變更。請重新比對後再選取。","存档已更改。请重新比较后再选择。","セーブが変わりました。再比較して選び直してください。","저장본이 바뀌었습니다. 다시 비교하고 선택하세요.","A save changed. Compare again and make a new selection."],
  limit: ["資料量超過安全比對範圍，這次沒有加入內容。","数据量超出安全比较范围，这次没有添加内容。","比較可能な容量を超えました。何も追加していません。","비교 용량을 초과해 추가하지 않았습니다.","This save is too large to compare safely. Nothing was added."],
  space: ["本機可用空間不足，這一批沒有加入。","本地可用空间不足，这一批没有添加。","端末に空きがなく追加できませんでした。","공간이 부족해 추가하지 못했습니다.","There is not enough local space. No items were added."],
  unconfirmed: ["寫入後未能確認本機存檔。先不要重新整理或切換版本，請檢查儲存空間並備份。","写入后未能确认本地存档。请勿刷新或切换版本，先检查存储空间并备份。","保存の完了を確認できませんでした。再読み込みや切り替えの前に容量を確認してバックアップしてください。","저장 완료를 확인하지 못했습니다. 새로 고침이나 버전 전환 전에 공간을 확인하고 백업하세요.","The local write could not be verified. Check available space and back up before reloading or switching saves."],
  broken: ["無法驗證雲端資料，請檢查版本。這次沒有加入內容。","无法验证云端数据，请检查版本。这次没有添加内容。","クラウドの検証に失敗しました。版を確認してください。何も追加していません。","클라우드 검증에 실패했습니다. 버전을 확인하세요. 추가된 항목은 없습니다.","Cloud data could not be verified. Check the save version. Nothing was added."],
  error: ["比對未完成。請檢查連線與登入狀態後再試。","比较未完成。请检查连接和登录状态后再试。","比較できませんでした。通信とログイン状態を確認してください。","비교하지 못했습니다. 연결과 로그인 상태를 확인하세요.","Comparison failed. Check your connection and sign-in, then try again."]
};
const noteWords={
  visit: ["前往備忘錄","前往备忘录","メモを開く","메모 열기","Open Notes"],
  title: ["挑選雲端備忘錄","挑选云端备忘录","クラウドのメモを選ぶ","클라우드 메모 선택","Choose cloud notes"],
  note: ["備忘錄","备忘录","メモ","메모","Notes"],
  scope: ["只取一般文字與清單。略過私人日記、上鎖、刪除、封存、共用、含附件及範例筆記。","只取普通文字与清单。跳过私人日记、上锁、删除、归档、共享、含附件及示例笔记。","本文とリストが対象です。非公開の日記、ロック中・削除済み・保管中・共有中・添付付きのメモとサンプルを除きます。","텍스트와 목록만 가져옵니다. 비공개 일기, 잠금, 삭제, 보관, 공유, 첨부 파일이 있는 메모와 예시는 제외합니다.","Text and lists only. Excludes private journals, locked, deleted, archived, shared and sample notes, and notes with attachments."],
  where: ["另存到「備忘錄 → 全部備忘錄」。保留段落和勾選狀態。副本未上鎖，不帶入提醒、分享、樣式或版本紀錄。","另存到「备忘录 → 全部备忘录」。保留段落和勾选状态。副本未上锁，不带入提醒、分享、样式或版本记录。","メモに新規追加します。段落とチェック状態は維持されます。コピーにはロック、通知、共有、書式、変更履歴は含まれません。","메모에 새 사본을 추가합니다. 문단과 체크 상태는 유지합니다. 사본은 잠기지 않으며 알림, 공유, 서식과 변경 기록을 가져오지 않습니다.","Adds new, unlocked copies to Notes. Paragraphs and checks are preserved. Reminders, sharing, styling and version history stay behind."],
  find: ["搜尋標題","搜索标题","タイトルを検索","제목 검색","Search titles"],
  clear: ["清除搜尋","清除搜索","検索をクリア","검색 지우기","Clear search"],
  noResults: ["找不到符合的標題，已勾選的筆記仍會保留。","找不到匹配的标题，已勾选的笔记仍会保留。","該当するタイトルがありません。選択したメモは保持されています。","일치하는 제목이 없습니다. 선택한 메모는 유지됩니다.","No matching titles. Your selections are still checked."],
  memoFormat: ["這份備忘錄無法安全比對。請先在原裝置開啟備忘錄，核對格式與版本。","这份备忘录无法安全比较。请先在原设备打开备忘录，核对格式与版本。","メモを比較できません。元の端末でメモを開き、形式とバージョンを確認してください。","메모를 비교할 수 없습니다. 원래 기기에서 메모를 열어 형식과 버전을 확인하세요.","This notebook cannot be compared safely. Open Notes on the original device and check its format and version."],
};
const earlierWords={
  whenOff:["自動同步未開啟。加入的副本只保留在這台裝置，不會取代雲端存檔。","自动同步未开启。加入的副本只保留在这台设备，不会替换云端存档。","自動同期はオフです。コピーは端末のみに追加され、クラウドは変更されません。","자동 동기화가 꺼져 있습니다. 사본은 이 기기에만 저장되고 클라우드 저장본은 바뀌지 않습니다.","Automatic sync is off. Copies stay on this device and do not replace your cloud save."],

  title:["從舊版挑選備忘錄","从旧版挑选备忘录","以前のメモを選ぶ","이전 메모 선택","Choose notes from an earlier save"],
  cloud:["舊版","旧版","以前の版","이전 버전","Earlier save"],
  scope:["只挑選一般文字與清單。這台、舊版或最新雲端有上鎖、刪除、封存、共用或私人標記的筆記會略過。","只选普通文字和清单。这台、旧版或最新云端有上锁、删除、存档、共享或私人标记的笔记会跳过。","テキストとリストのみ。端末、以前の版、最新のクラウドでロック、削除、保管、共有、非公開のメモは除外します。","일반 텍스트와 목록만 선택합니다. 기기, 이전 또는 최신 저장본에서 잠금, 삭제, 보관, 공유 또는 비공개인 메모는 제외됩니다.","Text and lists only. Notes marked locked, deleted, archived, shared or private on this device or in either save are skipped."],
  historyChanged:["這份舊存檔已移除或變更。請返回並重新開啟舊版清單。","这份旧存档已移除或更改。请返回并重新打开旧版列表。","以前のセーブが削除または変更されました。一覧を開き直してください。","이전 저장본이 사라지거나 변경되었습니다. 목록을 다시 열어 주세요.","This earlier save changed or is no longer available. Reopen the list of earlier saves."],
  currentRequired:["無法核對目前的雲端存檔和筆記權限，暫時不能逐則取回。這台的資料沒有變更。","无法核对当前云端存档和笔记权限，暂时不能逐条取回。本机资料没有更改。","現在のセーブとメモの権限を確認できないため、個別に取り込めません。変更はありません。","현재 클라우드 저장본과 메모 권한을 확인할 수 없어 개별 복구할 수 없습니다. 변경 사항이 없습니다.","A current cloud save is required to check note privacy before restoring individual notes. Nothing was changed."],
};
const earlierItems={
  title:['從舊版挑選文字檔與待辦','从旧版挑选文本文件和待办','以前の文書とタスクを選ぶ','이전 문서 및 할 일 선택','Choose earlier files and tasks'],
  cloud:earlierWords.cloud,
  historyChanged:earlierWords.historyChanged,
  currentRequired:['需要目前的雲端版本才能核對。尚未加入任何項目。','需要当前云端版本才能核对。尚未添加任何项目。','確認には現在のクラウド版が必要です。何も追加していません。','현재 클라우드 버전이 필요합니다. 추가된 항목이 없습니다.','A current cloud save is required. Nothing was added.'],
  hint:['只另存副本。原檔與雲端版本都保留。','只另存副本。原件和云端版本都保留。','コピーを追加します。元の文書とクラウドの内容は残ります。','사본만 추가합니다. 원본과 클라우드는 바뀌지 않습니다.','Add separate copies. Keep the originals and cloud saves.'],
  scope:['只列出本機與最新雲端仍有的文字檔和自建待辦。略過回收站與備忘錄行程。','只列出本机和最新云端仍有的文本文件和自建待办。跳过回收站与备忘录日程。','端末と最新のクラウド版の両方にあるテキストと自分のタスクのみ。ゴミ箱やメモの予定は除きます。','기기와 최신 클라우드에 모두 남아 있는 텍스트와 직접 만든 할 일만 표시합니다. 휴지통과 메모 일정은 제외합니다.','Only text files and your own tasks still present here and in the latest cloud save. Trash and tasks from notes are excluded.'],
  where:['文字檔另存到根目錄。待辦副本保留完成狀態，預設不帶期限，不分享給角色或行事曆訂閱。','文本文件另存到根目录。待办副本保留完成状态，默认不带期限，不分享给角色或日历订阅。','文書は最上位に保存します。タスクのコピーは完了状態を保ち、通常は期限を除きます。キャラクターや購読カレンダーには共有しません。','문서는 최상위에 저장됩니다. 할 일 사본은 완료 상태를 유지하며 기한은 기본적으로 제외합니다. 캐릭터나 캘린더 구독자에게 공유하지 않습니다.','Files go in the root folder. Task copies keep completion status. Dates are off by default. Copies stay out of character tools and calendar subscriptions.'],
  dates:['一併帶回原到期時間，可能在行事曆或提醒中出現','一并带回原到期时间，可能在日历或提醒中出现','元の期限も追加する。カレンダーや通知に表示される場合があります','원래 기한 포함. 캘린더나 알림에 표시될 수 있습니다','Include original due dates. They may appear in calendars or reminders.'],
  find:noteWords.find,
  clear:noteWords.clear,
  noResults:['沒有相符的標題。已勾選的項目仍會保留。','没有匹配的标题。已勾选的项目仍会保留。','該当するタイトルはありません。選択済みの項目は保持されます。','일치하는 제목이 없습니다. 이전 선택은 유지됩니다.','No matching titles. Your selection is kept.']
};
const earlierMessages={
  title:['我改過的私聊訊息','我改过的私聊消息','自分が編集したメッセージ','내가 수정한 개인 메시지','Messages I edited'],
  hint:['只找這台裝置改過的文字。用角色名或日期查找，展開可對照兩版。','只找这台设备改过的文字。用角色名或日期查找，展开可对照两版。','この端末で編集した本文が対象です。キャラクター名や日付で検索し、開いて比較できます。','이 기기에서 수정한 메시지입니다. 캐릭터 이름이나 날짜로 찾아서 두 버전을 비교하세요.','Find text edited on this device by character or date. Expand a message to compare both versions.'],
  scope:['僅限你在角色主線私聊寫的普通文字，且三份存檔都能讀取。略過撤回、封檔、隱藏、悄悄話和標記不納入記憶的訊息。','仅限你在角色主线私聊写的普通文字，且三份存档都能读取。跳过撤回、封存、隐藏、悄悄话和标记不纳入记忆的消息。','3つのセーブすべてで読める、メインの個別チャットで自分が書いたテキストのみ。撤回、封印、非表示、ささやき、記憶対象外の文は除きます。','세 저장본에서 모두 볼 수 있는 캐릭터 기본 대화의 내 일반 텍스트만 표시됩니다. 회수, 보관, 숨김, 귓속말, 기억 제외 메시지는 건너뜁니다.','Only plain text you wrote in the main character chat, visible in all three saves. Recalled, sealed, hidden, whispered or memory-excluded messages are skipped.'],
  where:['每則舊文另存為「虛擬檔案」根目錄的文字檔。檔案可被搜尋與同步，不會發送訊息、改寫聊天或加入角色記憶。','每条旧文另存为「虚拟文件」根目录的文本文件。文件可被搜索和同步，不会发送消息、改写聊天或加入角色记忆。','以前の本文を1件ずつ仮想ファイルの最上位に保存します。ファイルは検索・同期の対象です。送信、会話の変更、記憶の追加は行いません。','이전 내용을 가상 파일 최상위에 개별 텍스트 파일로 저장합니다. 파일을 검색하거나 동기화할 수 있습니다. 메시지 전송, 대화 변경, 기억 추가는 하지 않습니다.','Save each older text as a new file at the top of Files. Copies can be searched and synced. Nothing is sent, no chats are changed and no character memories are added.'],
  find:['找角色或日期','找角色或日期','キャラクター名・日付','캐릭터 또는 날짜','Character or date'],
  noResults:['找不到這個角色或日期。已勾選的項目會保留。','找不到这个角色或日期。已勾选的项目会保留。','該当する名前・日付がありません。選択は保持されます。','일치하는 캐릭터나 날짜가 없습니다. 선택은 유지됩니다.','No matching character or date. Your selections are kept.'],
  empty:['沒有可取回的舊文。內容相同、已取回或無法核對權限的項目都不會列出。','没有可取回的旧文。内容相同、已取回或无法核对权限的项目都不会列出。','復元できる旧版がありません。同じ本文、復元済み、権限を確認できない項目は表示されません。','가져올 이전 내용이 없습니다. 내용이 같거나 이미 가져온 항목, 권한을 확인할 수 없는 항목은 제외됩니다.','No earlier text to copy. Identical, previously copied or unverifiable messages are omitted.'],
  add:['確認另存為文字檔','确认另存为文本文件','テキストとして保存','텍스트 파일로 저장','Save as text files']
};
const earlierMemories={
  ...earlierMessages,
  title:['我更正過的手寫記憶','我更正过的手写记忆','自分で書き直した記憶','직접 수정한 기억','Manual memories I corrected'],
  hint:['按角色名或日期查找。展開對照當時的內容和現在的記憶。','按角色名或日期查找。展开对照当时的内容和现在的记忆。','キャラクター名や日付で検索し、開いて今の内容と比較できます。','캐릭터 이름이나 날짜로 검색하고 펼쳐서 두 내용을 비교하세요.','Find a character or date. Expand a result to compare the saved text with the current memory.'],
  scope:['只列三份存檔都能核對的手寫記憶。略過鎖定、設有期限、刪除、合併、從聊天取得和隱藏的資料。','只列三份存档都能核对的手写记忆。略过锁定、设有期限、删除、合并、从聊天提取和隐藏的资料。','3つのセーブで確認できた手書きの記憶のみ。ロック、期限付き、削除済み、統合済み、会話由来、非表示の項目は除きます。','세 저장본 모두에서 확인된 직접 쓴 기억만 표시합니다. 잠금, 기한 설정, 삭제, 병합, 대화에서 추출한 기록 및 숨긴 정보는 제외합니다.','Only manual entries verified in all three saves are shown. Locked, timed, deleted, merged, chat-derived and hidden entries are excluded.'],
  where:['舊內容另存為「虛擬檔案」根目錄的文字檔，可被搜尋及同步。角色記憶維持原狀。','旧内容另存为“虚拟文件”根目录下的文本文件，可被搜索和同步。角色记忆保持原样。','以前の内容は仮想ファイルのルートにテキストで保存され、検索と同期の対象になります。今の記憶は変わりません。','이전 내용은 가상 파일 최상위 폴더에 검색 및 동기화 가능한 텍스트로 저장합니다. 현재 기억은 그대로 유지됩니다.','Each copy becomes a searchable, syncable text file at the top level of Files. Current character memories stay unchanged.']
};
const earlierLibrary={
  ...earlierMessages,
  title:['世界書詞條的舊內容','世界书词条的旧内容','世界書の以前の内容','세계관 항목의 이전 내용','Earlier worldbook entries'],
  hint:['用現在的書名或詞條名稱查找，展開比對舊文和本機內容。','用当前的书名或词条名称查找，展开比较旧文和本机内容。','現在の書名か項目名で検索し、以前の文章とこの端末の内容を比べられます。','현재 책이나 항목 이름으로 찾아 이전 내용과 이 기기의 내용을 비교해 보세요.','Search by the current book or entry title. Expand to compare earlier text with this device.'],
  scope:['只列三份存檔都啟用的通用詞條。略過匯入、刪除、綁定角色、對話、夢境或其他場景限制的內容。','只列三份存档都启用的通用词条。跳过导入、删除、绑定角色、对话、梦境或其他场景限制的内容。','3 つのセーブで有効な共通項目のみです。インポート済み、削除済み、キャラ・会話・夢・場面に限定された項目は除きます。','세 저장본에서 모두 활성화된 공통 항목만 표시합니다. 가져오거나 삭제한 항목과 캐릭터, 대화, 꿈, 장면에 제한된 항목은 제외합니다.','Only general entries enabled in all three saves qualify. Imported, deleted and character-, chat-, dream- or scene-specific entries are excluded.'],
  where:['每段舊文另存到「虛擬檔案」根目錄，可被搜尋和同步。世界書、觸發規則和聊天設定維持原樣。','每段旧文另存到“虚拟文件”根目录，可被搜索和同步。世界书、触发规则和聊天设置保持原样。','以前の文章を仮想ファイルの直下に保存します。検索・同期の対象になります。世界書や発動ルール、チャット設定は変更しません。','이전 내용은 가상 파일의 최상위에 저장되며 검색하고 동기화할 수 있습니다. 세계관과 적용 규칙, 채팅 설정은 유지됩니다.','Each earlier text is saved at the top of Files and can be searched and synced. Your worldbook, triggers and chat settings stay the same.'],
  find:['找書名或詞條','查找书名或词条','書名または項目名','책이나 항목 이름','Book or entry title'],
  noResults:['找不到這本書或詞條。已勾選的項目會保留。','找不到这本书或词条。已勾选的项目会保留。','一致する項目はありません。選択は保持されます。','일치하는 항목이 없습니다. 선택은 유지됩니다.','No matching book or entry. Your selections are kept.']
};
const css=`
#ywcm {
  --base:#faf8f5;--ink:#202d38;--muted:#5e666e;--accent:#22675c;--shade:#e2eeeb;--paper:#fff;
  --border:rgba(64,92,98,.19);--warn:#974729;
  padding:0;position:fixed;inset:0;margin:auto;border:1px solid var(--border);border-radius:23px;
  color:var(--ink);background:var(--base);font:400 14px/1.55 system-ui,sans-serif;
  width:min(690px,calc(100vw - 22px));max-width:none;max-height:none;max-block-size:calc(100vh - 28px);
  max-block-size:calc(100dvh - 28px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
  overscroll-behavior:contain;box-shadow:0 24px 88px #14273342;overflow:auto;text-align:start;
}
#ywcm::backdrop{background:rgba(20,31,42,.55);backdrop-filter:blur(5px)}
#ywcm *{box-sizing:border-box;scroll-margin-block:8px 130px;min-width:0;word-break:normal;overflow-wrap:anywhere;letter-spacing:normal}
#ywcm :focus-visible:not(h2){outline:3px solid var(--accent);outline-offset:1px}
#ywcm header{padding:20px 22px 12px;background:linear-gradient(106deg,var(--shade),transparent)}
#ywcm h2:focus{outline:none}
#ywcm h2{font-size:21px;line-height:1.3;font-weight:720;color:inherit;margin:6px 0}
#ywcm small,#ywcm aside{display:block;color:var(--muted);font-size:13px}
#ywcm aside{padding:8px 0}
#ywcm .eyebrow{font-size:11px;font-weight:800;color:var(--accent);letter-spacing:.15em}
#ywcm button{border-radius:14px;padding:8px 13px;min-height:44px;cursor:pointer;font:600 14px/1.35 system-ui,sans-serif;
  background:var(--paper);color:var(--ink);appearance:none;border:1px solid var(--border);touch-action:manipulation}
#ywcm .location{display:block;position:relative}
#ywcm .location:after{content:'';position:absolute;right:16px;top:16px;width:8px;height:8px;
  border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg);pointer-events:none}
#ywcm select{display:block;width:100%;max-width:100%;font:inherit;font-size:16px;color:var(--ink);box-sizing:border-box;
  appearance:none;-webkit-appearance:none;-webkit-text-fill-color:currentColor;text-overflow:ellipsis;
  background:var(--paper)!important;border:1px solid var(--border);padding:8px 38px 8px 10px;min-height:44px;border-radius:10px}
#ywcm .switch{border-top:1px solid var(--border);padding-top:6px;margin-top:8px}
#ywcm button.selected{background:var(--shade);color:var(--accent);border-color:var(--accent)}
#ywcm button.action{background:var(--accent);color:var(--base);border-color:var(--accent);flex:1 1 55%}
#ywcm button:disabled{opacity:.5;cursor:default}
#ywcm button:hover:not([disabled]){box-shadow:0 0 0 1px var(--accent) inset}
#ywcm .body{padding:8px 22px 4px}
#ywcm p{margin:8px 0;font:inherit;color:inherit}
#ywcm article{margin:10px 0;border:1px solid var(--border);background:var(--paper);border-radius:16px;padding:10px 14px}
#ywcm article:has(:checked){border-color:var(--accent)}
#ywcm .restore-dates{display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer;margin:8px 0}
#ywcm article label{display:flex;align-items:center;gap:11px;min-height:44px;cursor:pointer}
#ywcm .restore-dates input,#ywcm article input{flex:none;display:grid;place-items:center;-webkit-appearance:none;appearance:none;
  width:22px;height:22px;margin:0;padding:0;border:2px solid var(--muted);border-radius:7px;cursor:pointer;background:var(--paper)}
#ywcm .restore-dates input:checked,#ywcm article input:checked{background:var(--accent);border-color:var(--accent)}
#ywcm .restore-dates input:checked:after,#ywcm article input:checked:after{content:'';width:10px;height:5px;border:solid var(--paper);border-width:0 0 2.5px 2.5px;transform:translateY(-1px) rotate(-45deg)}
#ywcm summary{list-style:none}
#ywcm summary::-webkit-details-marker{display:none}
#ywcm summary:before{content:'';display:inline-block;vertical-align:2px;margin:0 9px 0 4px;width:7px;height:7px;
  border-style:solid;border-width:0 2px 2px 0;transform:rotate(-45deg)}
#ywcm details[open] summary:before{transform:rotate(45deg)}
@media(forced-colors:active){#ywcm .restore-dates input,#ywcm article input{-webkit-appearance:checkbox;appearance:auto}}
#ywcm b{font-weight:680}
#ywcm article strong,#ywcm summary{color:var(--accent);font-weight:680}
#ywcm summary{cursor:pointer;min-height:40px;line-height:1.7;padding:9px 0 6px}
#ywcm .panels{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:10px}
#ywcm .pane{padding:12px;background:var(--base);border-radius:10px}
#ywcm .copy{white-space:pre-wrap;margin-top:8px;user-select:text;-webkit-user-select:text;font-size:15px;
  max-height:40vh;overflow:auto;border-top:1px solid var(--border);padding-top:8px}
#ywcm footer{position:sticky;bottom:-1px;z-index:1;padding:10px 22px 14px;background:var(--base);border-top:1px solid var(--border)}
#ywcm .warning{color:var(--warn);font-weight:600}
#ywcm .row{display:flex;gap:7px;flex-wrap:wrap;align-items:center;justify-content:space-between}
#ywcm .note-query{display:flex;flex-wrap:wrap;align-items:center;gap:7px;margin-top:8px}
#ywcm .note-query input{flex:1 1 155px;min-height:44px;max-width:100%;border:1px solid var(--border);padding:8px 10px;border-radius:13px;background:var(--paper);color:var(--ink);font:inherit;font-size:16px}
#ywcm .filters{justify-content:flex-start;padding:6px 0}
#ywcm .filters button{font-size:13px;padding:7px 11px}
#ywcm footer small{margin-bottom:7px}
#ywcm footer small:empty{display:none}
#ywcm .count{font-variant-numeric:tabular-nums;color:var(--accent);font-weight:700}
#ywcm .loading{height:4px;width:36%;margin:16px 0;border-radius:6px;background:var(--accent)}
@media(max-width:480px){
 #ywcm .body,#ywcm header,#ywcm footer{padding-left:14px;padding-right:14px}
 #ywcm h2{font-size:19px}
 #ywcm article{padding:10px 12px}
}
@media(prefers-color-scheme:dark){
 #ywcm{--base:#172229;--ink:#f6f3f1;--muted:#bed0d6;--accent:#8dddd0;--shade:#284143;
  --paper:#1d2b34;--border:rgba(180,209,211,.27);--warn:#ffb099;color-scheme:dark}
}`;

export function openChoice({lang,back,retry,apply,notes=false,messages=false,memories=false,library=false,earlier=false,syncOn=true,visit,boardView}) {
  const locale=['zh-Hant','zh-Hans','ja','ko','en'].indexOf(lang);
  const archive=earlier&&!notes,searchable=notes||archive;
  const labels=notes?{...words,...noteWords,...(earlier?earlierWords:{})}:archive?{...words,...earlierItems,...(library?earlierLibrary:memories?earlierMemories:messages?earlierMessages:{})}:words;
  if(earlier&&!syncOn)labels.next=earlierWords.whenOff;
  const options=boardView?{...labels,...boardView.words}:labels;
  const t=k=>options[k][locale]||options[k][0];
  const date=d=>new Date(d).toLocaleString(lang,{dateStyle:'medium',timeStyle:'short'});
  const format=new TextEncoder();
  const dialog=document.createElement('dialog');
  dialog.id='ywcm';
  dialog.setAttribute('aria-labelledby','ywcm-heading');
  dialog.setAttribute('data-no-hans','');
  dialog.lang=lang;
  const style=document.createElement('style');
  style.textContent=css+(boardView?.css||'');
  const content=document.createElement('div');
  dialog.append(style,content);
  const selected=new Set();
  let model=null,filter='all',page=0,writing=false,confirm=false,alive=true;
  let entries=[],tree=false,folder='',subset=[],folders=[],query='';
  const normalized=s=>s.normalize('NFKC').toLowerCase().trim();
  const data=()=>tree?model.tree:model;
  const sizes=new WeakMap();
  const rowSize=r=>{
    if(notes && Number.isSafeInteger(r.bytes))return r.bytes;
    if(!sizes.has(r))sizes.set(r,format.encode(r.remote.text).length);
    return sizes.get(r);
  };
  const measure=rows=>{
    const dirs=new Set();
    let writes=0,bytes=0;
    for(const r of rows){
      if(r.kind!=='folder')writes++;
      bytes+=rowSize(r);
      for(const d of r.branch||[])dirs.add(d.id);
    }
    return {bytes,folders:dirs.size,writes:writes+dirs.size};
  };
  const tally=()=>measure(data().entries.filter(r=>selected.has(r.stamp)));
  const cap=({writes,bytes}=tally())=>writes>50||bytes>2*1024*1024;
  function listFolders(records) {
    const groups=new Map();
    for(const r of records){
      const path=[];
      for(const d of r.branch){
        path.push(d.title);
        if(!groups.has(d.id))groups.set(d.id,{id:d.id,label:path.join(' / '),count:0});
        groups.get(d.id).count++;
      }
    }
    return Array.from(groups.values()).sort((a,b)=>a.label.localeCompare(b.label,lang));
  }
  const allChecked=rows=>rows.every(r=>selected.has(r.stamp));
  function modes() {
    if(!model.tree)return '';
    return h`<div class="switch"><div class="row filters">
      ${['flat','tree'].map(k=>h`<button type="button" data-do="${k}" aria-pressed="${String(tree===(k==='tree'))}"
        class="${tree===(k==='tree')?'selected':''}">${t(k)}</button>`)}</div>
      <small>${t('reset')}</small>
      ${tree&&h`<label><small>${t('directory')}</small>
        <span class="location"><select data-folder><option value="">${t('allFolders')}</option>${folders.map(d=>
          h`<option value="${d.id}">${d.label} (${d.count})</option>`)}</select></span></label>
        ${folder&&h`<p dir="auto"><bdi>${folders.find(d=>d.id===folder).label}</bdi></p>
          <div class="row filters"><button data-do="batch"></button></div><small>${t('subtree')}</small>`}`}
    </div>`;
  }
  function frame(title,body,buttons) {
    if(!alive)return;
    set(content,h`<header><div class="eyebrow" lang="en">WARMTH · CLOUD</div>
      <h2 id="ywcm-heading" tabindex="-1">${t(title)}</h2>
      ${model&&h`<div>${t('cloud')} · r${model.version} · <bdi>${model.name}</bdi> · ${model.at}</div>`}</header>
      <div class="body">${body}</div><footer>${buttons}</footer>`);
    dialog.scrollTop=0;
    if(dialog.open)content.querySelector('h2').focus({preventScroll:true});
  }
  const exit=()=>h`<button type="button" data-do="back">${t('back')}</button>`;
  const board=boardView?.create({content,frame,t,exit,apply,lang,syncOn});
  const legend=r=>h`<small>${t(r.kind)}${r.conflict?' · '+t('diff'):''}</small>`;
  function pane(r,kind) {
    return h`<div class="pane"><strong>${t(kind)}</strong>
      <div><bdi>${[...(r.path||[]),r.title].join(' / ')}</bdi></div>
      ${r.kind==='task'&&h`<small>${r.due?t('date')+' '+date(r.due)+' · ':''}${r.done?t('finished')+' '+date(r.done):t('open')}</small>`}
      <div class="copy" dir="auto" tabindex="0">${r.text||t('noText')}</div></div>`;
  }
  function article(r,i) {
    const path=(r.branch||[]).map(d=>d.title);
    if(r.kind!=='folder')path.push(r.title);
    const title=h`<div>${legend(r)}<b><bdi>${r.remote.title}</bdi></b>
      ${(tree&&r.kind!=='task'||r.title!==r.remote.title)&&h`<small>${t('saveAs')} · <bdi>${path.join(' / ')}</bdi></small>`}</div>`;
    return h`<article data-row="${i}">
      ${confirm?title:h`<label><input type="checkbox" value="${i}">${title}</label>`}
      <details><summary>${t('inspect')}</summary><div class="panels"></div></details>
      </article>`;
  }
  function count() {
    const button=content.querySelector('[data-do=review]');
    if(!button)return;
    const info=tally();
    button.disabled=!selected.size||cap(info);
    const batch=content.querySelector('[data-do=batch]');
    if(batch)batch.textContent=t(allChecked(subset)?'clearFolder':'checkFolder')+' ('+subset.length+')';
    const pageButton=content.querySelector('[data-do=page]');
    if(pageButton)pageButton.textContent=t(allChecked(entries)?'clearPage':'checkPage')+' ('+entries.length+')';
    set(content.querySelector('#ywcm-count'),h`<span class="count">${t('selected')} ${selected.size}${tree&&h` · ${t('total')} ${info.writes}`} / 50</span> · ${Math.ceil(info.bytes/1024)} KiB
      ${cap(info)&&h`<div class="warning">${t('cap')}</div>`}`);
  }
  function showList() {
    const records=data().entries;
    subset=folder?records.filter(r=>r.branch.some(d=>d.id===folder)):records;
    if(searchable&&query){
      const term=normalized(query);
      subset=records.filter(r=>normalized(r.remote.title).includes(term)||
        archive&&r.local&&normalized(r.local.title).includes(term));
    }
    const filters=messages||memories||library?['all']:archive?['all','text','task']:notes?['all','diff']:['all','diff','text',...(tree?['folder']:[]),...(folder?[]:['task'])];
    const accept=(r,k)=>k==='all'||r.kind===k||(k==='diff'&&r.conflict);
    const bar=filters.map(k=>h`<button class="${filter===k?'selected':''}" aria-pressed="${filter===k?'true':'false'}"
      data-filter="${k}">${t(k)} ${subset.filter(r=>accept(r,k)).length}</button>`);
    const shown=confirm?records.filter(r=>selected.has(r.stamp)):subset.filter(r=>accept(r,filter));
    const pages=Math.max(1,Math.ceil(shown.length/10));
    page=Math.min(page,pages-1);
    entries=confirm?shown:shown.slice(page*10,page*10+10);
    const nav=h`<div class="row">
      <button type="button" data-do="prev">${t('prev')}</button>
      <b>${page+1} / ${pages}</b><button type="button" data-do="more">${t('more')}</button></div>`;
    frame(confirm?'review':'title',h`
      ${confirm?h`<p>${t('confirm')}</p><p>${t(tree?'whereTree':'where')}</p><p class="count">${t('selected')} ${selected.size}${tree&&h` · ${t('directory')} ${tally().folders} · ${t('total')} ${tally().writes} / 50`}</p>`:
        h`${!tree&&h`<p>${t('hint')}</p>`}<small>${t(tree?'scopeTree':'scope')}</small>
          ${modes()}
          <aside>${t('same')} ${data().same} · ${t('skipped')} ${data().skipped}</aside>
          ${searchable&&!!records.length&&h`<form class="note-query" autocomplete="off">
            <input type="search" maxlength="160" aria-label="${t('find')}" placeholder="${t('find')}"
              autocomplete="off" autocapitalize="off" spellcheck="false" value="${query}">
            <button type="submit">${t('find')}</button>${!!query&&h`<button type="button" data-do="reset">${t('clear')}</button>`}
          </form>`}
          ${!!records.length&&h`<div class="row filters">${bar}${(tree&&pages>1||searchable&&entries.length>0)&&h`<button data-do="page"></button>`}</div>`}`}
      ${archive&&confirm&&entries.some(r=>r.kind==='task'&&r.remote.due)&&h`<label class="restore-dates">
        <input type="checkbox" autocomplete="off" data-dates><span>${t('dates')}</span></label>`}
      ${shown.length?entries.map(article):h`<p role="status">${t(query?'noResults':'empty')}</p>`}
      ${!confirm&&pages>1&&nav}
      <aside>${confirm?t('next'):t(tree?'whereTree':'where')}</aside>`,
      confirm?h`<div class="row"><button data-do="revise">${t('back')}</button>
        <button class="action" data-do="add">${t('add')}</button></div>`:
        h`<small id="ywcm-count" role="status"></small>
          <div class="row">${exit()}${!!records.length&&h`<button class="action" data-do="review">${t('review')}</button>`}</div>`);
    if(!confirm&&pages>1){
      content.querySelector('[data-do=prev]').disabled=page===0;
      content.querySelector('[data-do=more]').disabled=page===pages-1;
    }
    const select=content.querySelector('select[data-folder]');
    if(select)select.value=folder;
    syncChecks();
    for(const details of content.querySelectorAll('details')){
      details.addEventListener('toggle',()=>{
        const region=details.querySelector('.panels');
        const r=entries[Number(details.closest('article').dataset.row)];
        if(!details.open||!details.isConnected||!r){region.replaceChildren();return;}
        set(region,h`${pane(r.remote,'cloud')}${r.local&&pane(r.local,'here')}`);
      });
    }
    count();
  }
  function syncChecks() {
    for(const box of content.querySelectorAll('article input[type=checkbox]'))box.checked=selected.has(entries[Number(box.value)].stamp);
  }
  function clear() {
    board?.reset();
    model=null;
    selected.clear();
    entries=[];
    page=0;
    tree=false;
    query='';
    folder='';
    subset=folders=[];
    filter='all';
    confirm=false;
  }
  content.addEventListener('submit',e=>{
    e.preventDefault();
    if(!searchable || writing || confirm || !model || !e.target.matches('.note-query'))return;
    query=e.target.querySelector('input').value.trim().slice(0,160);
    filter='all';page=0;
    showList();
    content.querySelector('input[type=search]')?.focus({preventScroll:true});
  });
  content.addEventListener('change',e=>{
    if(writing||confirm||!model)return;
    if(board)return board.change(e.target);
    if(e.target.matches('select[data-folder]')&&tree){
      folder=e.target.value;
      filter='all';page=0;
      showList();
      content.querySelector('select[data-folder]').focus();
      return;
    }
    if(!e.target.matches('article input[type=checkbox]'))return;
    const r=entries[Number(e.target.value)];
    if(!r||e.target.checked===selected.has(r.stamp))return;
    if(e.target.checked)selected.add(r.stamp);
    else selected.delete(r.stamp);
    count();
  });
  content.addEventListener('click',e=>{
    const key=e.target.closest('button');
    if(!key||key.disabled||writing||!alive)return;
    const {do:act,filter:k}=key.dataset;
    if(act==='back')return back();
    if(act==='visit'&&notes&&visit)return visit();
    if(act==='retry')return retry();
    if(!model)return;
    if(board)return board.action(act);
    if((act==='tree'||act==='flat')&&model.tree&&!confirm){
      if(tree===(act==='tree'))return;
      selected.clear();folder='';page=0;filter='all';
      tree=act==='tree';
      if(tree&&!folders.length)folders=listFolders(model.tree.entries);
    }else if(act==='reset'&&searchable&&!confirm){query='';filter='all';page=0;}
    else if((act==='batch'&&folder&&tree||act==='page'&&(tree||searchable))&&!confirm){
      const rows=act==='batch'?subset:entries;
      const clear=allChecked(rows);
      for(const r of rows)if(clear)selected.delete(r.stamp);else selected.add(r.stamp);
      syncChecks();
      count();
      return;
    }else if(k){filter=k;page=0;}
    else if(act==='prev')page=Math.max(0,page-1);
    else if(act==='more')page++;
    else if(act==='review'&&selected.size&&!cap())confirm=true;
    else if(act==='revise')confirm=false;
    else if(act==='add'&&confirm&&selected.size&&!cap())return apply(notes?entries.map(r=>r.stamp):[...selected],tree,
      archive&&content.querySelector('input[data-dates]')?.checked===true);
    else return;
    showList();
    if((tree||searchable)&&!confirm&&(k||act==='more'||act==='prev')){
      const first=content.querySelector('article input');
      if(first){
        first.focus({preventScroll:true});
        first.closest('article').scrollIntoView({block:'start'});
      }
    }
  });
  // Escape belongs to this modal only. Do not close the history sheet
  // underneath, or cancel a write already accepted for final verification.
  dialog.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.isComposing)return;
    e.preventDefault();
    e.stopPropagation();
    if(!writing&&!e.repeat)back();
  });
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(!writing)back();});
  dialog.addEventListener('close',()=>{if(alive&&!writing)back();});
  document.body.append(dialog);
  try{dialog.showModal();}catch(err){dialog.remove();throw err;}
  return {
    show(data) {clear();model=data;writing=false;if(board)return board.show(data.entries);showList();},
    busy(write) {
      writing=write;
      clear();
      frame('title',h`<p role="status">${t(write?'writing':'loading')}</p><div class="loading"></div>`,write?'':exit());
    },
    done(result) {
      clear();writing=false;
      if(board)return board.done(result);
      const {files,tasks,folders:created,notes:count}=result;
      frame('done',h`<p class="count" role="status">${created&&h`${t('directory')} ${created} · `}${notes?h`${t('note')} ${count}`:messages||memories||library?h`${t('text')} ${files}`:h`${t('text')} ${files} · ${t('task')} ${tasks}`}</p>
        <p>${t('next')}</p>`,h`<div class="row"><button class="${notes&&visit?'':'action'}" data-do="back">${t('dismiss')}</button>
          ${notes&&visit&&h`<button class="action" data-do="visit">${t('visit')}</button>`}</div>`);
    },
    fail(code) {
      clear();writing=false;
      const msg=({board_changed:'stale',desk_changed:'stale',SAVE_HISTORY_CHANGED:'historyChanged',SAVE_CURRENT_REQUIRED:'currentRequired',SAVE_NOTE_FORMAT:'memoFormat',SAVE_STALE:'stale',SAVE_CONFLICT:'stale',SAVE_MERGE_LIMIT:'limit',SAVE_OLD:'broken',
        SAVE_GONE:'stale',SAVE_CORRUPT:'broken',SAVE_MISSING:'broken',SAVE_LOCAL:'space',out_of_space:'space',
        unconfirmed:'unconfirmed'})[code]||'error';
      frame('title',h`<p class="warning" role="alert">${t(msg)}</p>`,h`<div class="row">${exit()}
        ${!['unconfirmed','historyChanged'].includes(msg)&&h`<button class="action" data-do="retry">${t('retry')}</button>`}</div>`);
    },
    dispose() {
      alive=false;
      clear();
      dialog.close();
      dialog.remove();
      content.replaceChildren();
    }
  };
}
