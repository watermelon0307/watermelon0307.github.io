const data=`
title|知識庫|知识库|ナレッジ|지식 보관함|Knowledge
projects|我的專案|我的项目|プロジェクト|내 프로젝트|My projects
intro|把筆記連成一張圖|把笔记连成一张图|ノートをつなぐ|메모를 지도로 연결하세요|Connect your notes
lead|記下想法，連結檔案和備忘錄。用自己的資料找答案。|写下想法，连接文件和备忘录。用自己的资料找答案。|アイデアとファイルやメモをつなぎ、手元の資料から答えを探します。|아이디어를 기록하고 파일과 메모를 연결하세요. 내 자료에서 답을 찾을 수 있어요.|Write down ideas, link files and memos, then search your own sources.
new|新增專案|新建项目|新規作成|새 프로젝트|New project
projectTitle|專案名稱|项目名称|プロジェクト名|프로젝트 이름|Project name
create|建立|创建|作成|만들기|Create
none|還沒有專案。先替第一個專案取個名字。|还没有项目。先给第一个项目取名。|最初のプロジェクトに名前を付けましょう。|첫 프로젝트의 이름을 지어 주세요.|Start by naming your first project.
projectHint|保存在本帳號的虛擬檔案，可在那裡改名、搬移或回收。|保存在当前账号的虚拟文件中，可在那里重命名、移动或回收。|仮想ファイルに保存します。名前の変更、移動や削除はファイルから行えます。|현재 계정의 가상 파일에 저장해요. 그곳에서 이름을 바꾸거나 이동하고 휴지통에 넣을 수 있어요.|Saved to this profile’s virtual files. Rename, move or trash a project there.
findProject|搜尋專案名稱|搜索项目名称|名前で検索|프로젝트 이름 검색|Find a project
pickProject|選擇要引用到哪一個專案，或建立新專案。|选择要引用到哪个项目，或新建项目。|リンク先のプロジェクトを選ぶか、新しく作成してください。|연결할 프로젝트를 선택하거나 새로 만드세요.|Choose or create a project for this source.
files|虛擬檔案|虚拟文件|仮想ファイル|가상 파일|Virtual files
back|返回|返回|戻る|뒤로|Back
cancel|取消|取消|キャンセル|취소|Cancel
close|關閉|关闭|閉じる|닫기|Close
next|下一頁|下一页|次へ|다음|Next
previous|上一頁|上一页|前へ|이전|Previous
retry|重試|重试|再試行|재시도|Retry
reload|重新載入|重新加载|再読み込み|새로고침|Reload
help|使用說明|使用说明|使い方|사용 방법|Help
hint|拖動卡片右上角的把手，或開啟卡片後選「移動」。按住 Shift 加方向鍵也可以移動。|拖动卡片右上角的把手，或打开卡片后选“移动”。也可以按 Shift 加方向键移动。|右上のつまみをドラッグするか、カードの「移動」を選択します。Shift と矢印キーでも動かせます。|오른쪽 위의 손잡이를 끌거나 카드에서 이동을 선택하세요. Shift와 방향키도 사용할 수 있어요.|Drag the top corner of a card or open it and choose Move. You can also use Shift and the arrow keys.
size|每個專案最多 60 張卡片、120 條連線與 128 KiB。每次儲存都會使用檔案空間。|每个项目最多 60 张卡片、120 条连线与 128 KiB。每次保存都会使用文件空间。|最大 60 枚、120 リンク、128 KiB。保存するたびにファイル容量を使用します。|프로젝트당 카드 60장, 연결 120개, 128 KiB까지 저장할 수 있어요. 저장할 때마다 파일 공간을 사용해요.|Each project holds 60 cards, 120 links and up to 128 KiB. Revisions count toward file storage.
retention|移除卡片後，專案舊版本仍可能含有你寫的文字。在虛擬檔案裡永久刪除專案才會清除它的本機歷史。|移除卡片后，项目旧版本仍可能含有你写的文字。在虚拟文件中永久删除项目才会清除其本地历史。|削除したカードの文章は以前の版に残る場合があります。端末の履歴は仮想ファイルからプロジェクトを完全に削除すると消えます。|이전 버전에 직접 쓴 내용이 남을 수 있어요. 가상 파일에서 프로젝트를 영구 삭제하면 이 기기에서 기록이 지워져요.|Earlier versions may retain notes you wrote. Permanently deleting the project in Virtual files removes its local history.
graph|圖譜|图谱|マップ|지도|Map
cards|卡片|卡片|カード|카드|Cards
search|搜尋|搜索|検索|검색|Search
links|連線|连线|リンク|연결|Links
add|寫卡片|写卡片|カード作成|카드 쓰기|Write card
attach|引用來源|引用来源|資料を追加|자료 연결|Link source
start|第一個想法是什麼？|第一个想法是什么？|最初のアイデアは？|첫 아이디어는 무엇인가요?|What’s your first idea?
startHint|寫下問題或選一份來源，再把相關的卡片連起來。|写下问题或选择一份来源，再把相关卡片连起来。|問いを書くか資料を選んでから、関連するカードをつなげましょう。|질문을 적거나 자료를 선택한 뒤 관련 카드를 연결하세요.|Add a question or a source, then link related cards.
card|筆記|笔记|ノート|노트|Note
file|文字檔|文本文件|テキスト|텍스트 파일|Text file
memo|備忘錄|备忘录|メモ|메모|Memo
phase|進度|进度|状態|단계|Status
p0|待整理|待整理|未整理|정리 전|Inbox
p1|進行中|进行中|進行中|진행 중|Active
p2|已完成|已完成|完了|완료|Done
all|全部|全部|すべて|전체|All
tag|標籤|标签|タグ|태그|Tag
tags|標籤，以逗號分隔，最多 5 個|标签，用逗号分隔，最多 5 个|タグはコンマ区切りで最大 5 個|쉼표로 태그 구분, 최대 5개|Up to 5 tags, separated by commas
color|顏色|颜色|色|색상|Color
c0|海藍|海蓝|海|바다|Ocean
c1|薄荷|薄荷|ミント|민트|Mint
c2|杏桃|杏桃|アプリコット|살구|Apricot
c3|紫藤|紫藤|藤|등나무|Lilac
c4|玫瑰|玫瑰|ローズ|장미|Rose
c5|琥珀|琥珀|アンバー|호박색|Amber
cardTitle|卡片標題|卡片标题|タイトル|카드 제목|Card title
body|內容|内容|本文|내용|Text
edit|編輯|编辑|編集|편집|Edit
save|儲存|保存|保存|저장|Save
saved|已儲存|已保存|保存しました|저장했어요|Saved
copy|另存專案副本|另存项目副本|コピーとして保存|프로젝트 사본 저장|Save project copy
remove|移除卡片|移除卡片|カードを削除|카드 제거|Remove card
removeHint|移除此卡和相關連線。原本的檔案或備忘錄會保留。|移除此卡和相关连线。原文件或备忘录会保留。|カードと関連リンクを削除します。元のファイルやメモは残ります。|카드와 연결만 제거돼요. 원래 파일과 메모는 그대로 남아요.|Remove the card and its links. The original file or memo stays in place.
connect|建立連線|建立连线|つなぐ|연결하기|Connect
target|連到哪張卡片|连接哪张卡片|リンク先|연결 대상|Destination card
relation|關係說明，可留空|关系说明，可留空|関係の説明（任意）|관계 설명 (선택)|Link label, optional
unlink|移除連線|移除连线|リンク解除|연결 해제|Unlink
move|移動|移动|移動|이동|Move
swap|目的地已有卡片時，會交換兩張卡片的位置。|目标位置已有卡片时，会交换两张卡片的位置。|移動先にカードがあるときは入れ替わります。|이동할 곳에 카드가 있으면 서로 위치를 바꿔요.|Moving onto another card swaps their positions.
column|欄|列|列|열|Column
row|列|行|行|행|Row
zoomIn|放大|放大|拡大|확대|Zoom in
zoomOut|縮小|缩小|縮小|축소|Zoom out
center|置中|居中|中央に表示|중앙 정렬|Center map
locate|在圖譜定位|在图谱定位|マップで表示|지도에서 보기|Locate on map
noMatch|沒有符合的項目|没有匹配的项目|該当なし|결과 없음|No matches
memoScope|只列出未封存、未上鎖的文字備忘錄。圖片不會加入。|只列出未归档、未锁定的文字备忘录。不包含图片。|ロック中やアーカイブ済みのメモ、画像は含みません。|보관하거나 잠근 메모와 이미지는 제외돼요.|Locked or archived memos and images are excluded.
fileScope|只列出能開啟的文字檔。請先在虛擬檔案儲存要引用的內容。|只列出能打开的文本文件。请先在虚拟文件中保存要引用的内容。|閲覧可能なテキストのみ。先に仮想ファイルに保存してください。|열 수 있는 텍스트만 표시해요. 먼저 가상 파일에 저장해 주세요.|Only accessible text files appear here. Save your changes in Virtual files first.
check|核對來源|核对来源|資料の確認|자료 확인|Review source
attachNow|確認引用|确认引用|リンクする|연결 확인|Confirm link
sourceHint|只保存引用。原文改動後，請重新核對。上鎖或刪除後，這張卡片不再顯示原文。|仅保存引用。原文修改后请重新核对。锁定或删除后不再显示原文。|参照先だけを保存します。変更後は再確認が必要です。ロックや削除後は本文が表示されません。|참조만 저장해요. 변경된 원문은 다시 확인해야 해요. 잠그거나 삭제한 자료는 표시하지 않아요.|Only a reference is saved. Review changes to the original. Locked or deleted sources stop displaying here.
changed|來源已更新|来源已更新|資料が変わりました|자료 변경됨|Source changed
missing|來源不可用|来源不可用|資料を利用できません|자료 사용 불가|Unavailable source
emptyBody|沒有內文|没有正文|本文なし|내용 없음|No text
changeSource|改用目前版本|改用当前版本|現在の版に更新|현재 버전으로 변경|Use current version
omitted|略過無法讀取或尚待核對的來源|已跳过不可读或待核对的来源|未確認または利用不可の資料を除外|확인 대기 및 사용 불가 자료 제외|Unavailable or changed sources skipped
askHint|輸入關鍵字或問題。先在本機找摘錄，再自行選擇是否詢問 AI。|输入关键词或问题。先在本地找摘录，再选择是否询问 AI。|キーワードや質問を入力。まず端末内で検索し、必要に応じて AI に質問します。|질문이나 검색어를 입력하세요. 기기에서 먼저 검색한 후 AI에 물을지 선택해요.|Start with a question or keyword. Search on this device before deciding whether to ask AI.
question|關鍵字或問題|关键词或问题|キーワードや質問|검색어 또는 질문|Keyword or question
local|本機搜尋|本地搜索|端末内検索|기기에서 검색|Search locally
original|查看原文|查看原文|原文を開く|원문 보기|Read source
review|核對送出內容|核对发送内容|送信内容の確認|전송 내용 확인|Review request
selected|選取摘錄|选择摘录|抜粋を選択|발췌 선택|Select excerpts
model|模型|模型|モデル|모델|Model
personal|自訂服務|自定义服务|カスタムサービス|사용자 서비스|Your provider
official|官方服務|官方服务|公式サービス|공식 서비스|Official provider
consent|只送出下列問題與摘錄。一次請求可能使用模型額度或產生費用。取消無法收回已傳送的文字或扣款。|只发送以下问题和摘录。一次请求可能使用模型额度或收费。取消无法收回已发送的内容或费用。|下の質問と抜粋だけを送信します。利用枠の消費や料金が発生する場合があります。送信済みの内容や料金は取り消せません。|아래 질문과 발췌만 전송해요. 이용 한도나 비용이 발생할 수 있어요. 전송한 내용이나 요금은 되돌릴 수 없어요.|Only the question and excerpts below go to the model. A request may use quota or incur charges. Canceling cannot recall submitted text or reverse charges.
send|確認詢問一次|确认提问一次|今回だけ送信|한 번만 전송|Ask once
answer|AI 回答|AI 回答|AI の回答|AI 답변|AI answer
verify|請對照原文。標號僅表示模型提及來源，不保證回答正確。|请对照原文。编号只表示模型提及来源，不保证回答正确。|番号は参照先です。内容の正しさは原文でご確認ください。|번호는 참조 표시이며 정확성을 보장하지 않아요. 원문과 비교하세요.|Numbers point to sources mentioned by the model. Check the claims against the original.
noRef|模型未標出有效的來源編號。請自行對照下方摘錄。|模型未标出有效来源编号。请自行对照下方摘录。|有効な参照番号がありません。下の抜粋と照らし合わせてください。|유효한 출처 번호가 없어요. 아래 발췌와 비교하세요.|The model gave no valid source numbers. Compare its answer with the excerpts below.
sent|本次送出的摘錄|本次发送的摘录|送信した抜粋|전송한 발췌|Submitted excerpts
mentioned|模型提及|模型提及|参照あり|참조됨|Mentioned
wait|正在處理…|正在处理…|処理中…|처리 중…|Working…
thinking|等待模型回答…|等待模型回答…|回答を待っています…|답변 기다리는 중…|Waiting for the model…
stop|停止|停止|停止|중지|Stop
stopped|已停止，未儲存回答。|已停止，未保存回答。|停止しました。回答は保存されません。|중지했어요. 답변은 저장되지 않아요.|Stopped. No answer was saved.
model_off|尚無可用的模型服務。可先在本機搜尋，或至 AI 設定連接服務。|暂无可用模型。可以本地搜索，或到 AI 设置连接服务。|モデルを利用できません。端末内で検索するか、AI 設定で接続してください。|사용 가능한 모델이 없어요. 기기에서 검색하거나 AI 설정에서 연결하세요.|No model available. Search locally or connect a provider in AI settings.
model_busy|已有問題處理中，請稍候。|已有问题处理中，请稍候。|別の質問を処理中です。|이전 요청을 처리 중이에요.|Another request is in progress.
model_changed|模型已變更。請重新核對服務和內容。|模型已更改。请重新核对服务和内容。|モデルが変わりました。再確認してください。|모델이 바뀌었어요. 다시 확인하세요.|The model changed. Review the request again.
model_failed|無法取得回答。請檢查服務和用量，再決定是否重試。|无法获得回答。请检查服务和用量后再决定是否重试。|回答を取得できません。サービスと使用量を確認してください。|답변을 받지 못했어요. 서비스와 사용량을 확인하세요.|No answer received. Check the service and usage before retrying.
model_timeout|等候逾時，沒有自動重送。|等待超时，未自动重发。|時間切れです。自動再送はしません。|시간이 초과됐어요. 자동 재전송하지 않아요.|Timed out. The request was not sent again.
model_empty|模型沒有傳回可用的內容。|模型未返回可用内容。|有効な回答がありません。|사용 가능한 답변이 없어요.|The model returned no usable text.
model_limit|十分鐘內最多詢問 12 次。請稍後再試。|十分钟内最多提问 12 次。请稍后重试。|10 分間に 12 回までです。|10분에 최대 12번까지 질문할 수 있어요.|Up to 12 questions in 10 minutes. Try again later.
approval_ended|本次確認已失效，請重新核對。|本次确认已失效，请重新核对。|確認の期限が切れました。再確認してください。|확인이 만료됐어요. 다시 검토하세요.|This approval expired. Review the request again.
refreshNote|資料已變更，請重新選擇來源。|资料已更改，请重新选择来源。|内容が変わりました。資料を選び直してください。|자료가 변경됐어요. 다시 선택하세요.|Data changed. Select the sources again.
file_changed|專案已有新版本。可另存副本，或重新載入後再編輯。|项目已有新版本。可以另存副本，或重新加载后再编辑。|新しい版があります。コピーして保存するか、再読み込みしてください。|새 버전이 있어요. 사본을 저장하거나 다시 불러오세요.|A newer version exists. Save a copy or reload before editing.
draft|已保留未儲存的內容。請先完成編輯，再從檔案重新開啟。|已保留未保存的内容。请先完成编辑，再从文件重新打开。|編集中の内容を残しました。編集を終えてからファイルを開き直してください。|작성 중인 내용을 보관했어요. 편집을 마치고 파일에서 다시 열어 주세요.|Your unsaved draft is here. Finish it first, then reopen from Files.
rescue|原專案無法開啟。可將這張卡片另存到新專案。|原项目无法打开。可将这张卡片另存到新项目。|元のプロジェクトを開けません。このカードを別のプロジェクトに保存できます。|원본 프로젝트를 열 수 없어요. 이 카드를 새 프로젝트로 저장할 수 있어요.|The original project is unavailable. You can save this card in a new project.
onlyNotes|只複製自寫的筆記及其相互連線，略過所有引用來源|只复制自己写的笔记及其相互连线，跳过所有引用来源|自分のノートとその間のリンクだけをコピーし、参照元をすべて除く|직접 쓴 노트와 그 사이의 연결만 복사하고 모든 참조 제외|Copy only my written cards and their connections. Exclude all linked sources.
discard|要放棄尚未儲存的變更嗎？|要放弃未保存的更改吗？|未保存の変更を破棄しますか？|저장하지 않은 변경 사항을 버릴까요?|Discard unsaved changes?
invalid_project|請檢查欄位、標籤和位置。標籤不可重複，每個最多 18 字。|请检查字段、标签和位置。标签不可重复，每个最多 18 字。|項目と位置を確認してください。タグは重複なしで各 18 文字までです。|항목과 위치를 확인하세요. 태그는 중복 없이 각각 18자까지예요.|Check the fields and positions. Tags must be unique and up to 18 characters.
project_full|專案已達上限，請減少文字、卡片或連線。|项目已达上限，请减少文字、卡片或连线。|上限に達しました。文章や項目を減らしてください。|한도를 넘었어요. 글이나 카드, 연결을 줄이세요.|Project limit reached. Reduce text, cards or links.
newer_project|無法讀取此格式，原有資料已保留。|无法读取此格式，已保留原有数据。|形式を読み取れません。元のデータは保持されます。|형식을 읽지 못했어요. 원본은 보존돼요.|Unsupported format. Existing data was preserved.
source_exists|已經引用這份來源。|已引用该来源。|追加済みです。|이미 연결한 자료예요.|Already linked to this project.
link_exists|這個方向已有連線。|此方向已有连线。|同じ向きのリンクがあります。|같은 방향의 연결이 있어요.|These cards are already linked in this direction.
notes_unavailable|讀不到備忘錄。請先開啟備忘錄檢查。|无法读取备忘录，请先打开备忘录检查。|メモアプリを開いて確認してください。|메모 앱을 먼저 열어 확인하세요.|Open Memos to check its data first.
source_large|來源過長，請改用較短的文字檔。|来源过长，请改用较短的文本。|資料が長すぎます。短いファイルを選んでください。|자료가 너무 길어요. 더 짧은 파일을 선택하세요.|Source too long. Choose a shorter document.
missing_project|專案已移除或無法開啟。請檢查回收站。|项目已移除或无法打开。请检查回收站。|開けません。ゴミ箱を確認してください。|프로젝트를 열 수 없어요. 휴지통을 확인하세요.|Project unavailable. Check the trash.
profile_changed|身分已變更，請重新開啟知識庫。|身份已更改，请重新打开知识库。|アカウントが変わりました。開き直してください。|계정이 변경됐어요. 다시 열어 주세요.|Profile changed. Reopen Knowledge.
not_writable|目前無法寫入，請檢查存檔權限。|当前无法写入，请检查存档权限。|書き込み権限を確認してください。|저장 권한을 확인하세요.|Read-only. Check your save permissions.
name_conflict|檔名已存在，請換個專案名稱。|文件名已存在，请更换项目名。|同名のファイルがあります。|같은 이름의 파일이 있어요.|File name taken. Choose another project name.
bad_filename|請填入有效的檔名。|请填写有效的文件名。|有効なファイル名を入力してください。|올바른 파일 이름을 입력하세요.|Enter a valid file name.
out_of_space|虛擬檔案空間不足，請先整理檔案。|虚拟文件空间不足，请先清理文件。|仮想ファイルの空き領域が不足しています。|가상 파일 공간이 부족해요.|Not enough virtual file storage.
bad_query|請輸入關鍵字或問題。|请输入关键词或问题。|キーワードや質問を入力してください。|검색어나 질문을 입력하세요.|Enter a keyword or question.
error|操作未完成，請再試一次。|操作未完成，请重试。|完了できません。もう一度お試しください。|작업을 마치지 못했어요. 다시 시도해 주세요.|Could not finish. Try again.
offline|請從餘溫開啟知識庫。|请从余温打开知识库。|餘溫から開いてください。|WARMTH에서 열어 주세요.|Open Knowledge inside WARMTH.
`.trim().split('\n').map(s=>s.split('|'));
export const labels=new Map(data.map(([key,...values])=>[key,values]));
export const lang=()=>globalThis.WarmthI18n?.lang?.()||'zh-Hant';
export function t(key){
 const row=labels.get(key);
 const index=['zh-Hant','zh-Hans','ja','ko','en'].indexOf(lang());
 return row?.[index]||row?.[0]||key;
}
export const date=at=>at&&Number.isFinite(+at)&&Number.isFinite(+new Date(+at))?
 new Intl.DateTimeFormat(lang(),{month:'short',day:'numeric',year:'numeric'}).format(new Date(+at)):'';
const alias={missing_file:'missing_project',source_changed:'refreshNote',missing_source:'missing',
 too_large:'project_full',approval_required:'approval_ended',invalid_file:'error'};
export function describe(e){
 const key=e?.data?.error||e?.message||e?.code;
 return t(labels.has(key)?key:Object.prototype.hasOwnProperty.call(alias,key)?alias[key]:'error');
}
