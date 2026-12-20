// Traditional Chinese is the canonical key. Translations are loaded with quill only.
const rows=`
雙人試錄|双人试录|二人で試し録り|둘이서 시험 녹화|Private takes
放棄未送出的試錄？|放弃未发送的试录？|未送信のテイクを破棄しますか？|보내지 않은 녹화를 버릴까요?|Discard your unsent take?
未開放|未开放|オフ|꺼짐|Off
只交換聲音|只交换声音|音声のみ|음성만 공유|Audio only
交換聲音與短片|交换声音与短片|音声と動画|음성과 동영상 공유|Audio and video
保留這裡|保留这里|ここはそのまま|이 부분 유지|Keep this part
停頓一下|停顿一下|一拍置く|잠깐 쉬기|Add a pause
放慢一點|放慢一点|少しゆっくり|조금 느리게|Slow down a little
加快一點|加快一点|少し速く|조금 빠르게|Speed up a little
再試一次|再试一次|もう一度|한 번 더|Try again
再清楚一些|再清楚一些|もう少しはっきり|좀 더 또렷하게|A little clearer
調整取景|调整取景|構図を調整|구도 조정|Adjust framing
試音|试音|試し録音|시험 녹음|Voice take
有聲短片|有声短片|音声付き動画|소리 있는 동영상|Video with sound
無聲短片|无声短片|無音動画|무음 동영상|Silent video
合作對象|合作对象|共同制作者|공동 작업자|Partner
限這份合作，最長 24 小時。只開放雙方共同同意的範圍。試錄不會加入劇本、另存副本或公開展演。|仅限这份合作，最长 24 小时。只开放双方共同同意的范围。试录不会加入剧本、另存副本或公开展演。|この共同制作で最長24時間、二人が同意した範囲だけ共有します。台本、保存したコピー、公開公演には含まれません。|이 작업에서 최대 24시간, 두 사람이 모두 동의한 범위에서만 공유해요. 대본, 별도 저장본, 공개 공연에는 포함되지 않아요.|For this project only, up to 24 hours. Only modes you both allow are enabled. Takes stay out of the script, saved copies and public shows.
任一方可關閉試錄並清除雙方片段與標記。已聽見、看過或另行錄製的內容無法收回。|任一方可关闭试录并清除双方片段与标记。已听见、看过或另行录制的内容无法收回。|どちらからでも共有をオフにして、両方のテイクと目印を消せます。見聞きした内容や別途録画したものは回収できません。|누구든 공유를 끄고 둘의 영상, 음성, 표시를 지울 수 있어요. 이미 보고 들었거나 따로 녹화한 내용은 회수할 수 없어요.|Either person can turn this off and erase all takes and markers. You cannot recall what someone has seen, heard or recorded separately.
我的選擇|我的选择|自分の設定|내 선택|My choice
對方的選擇|对方的选择|相手の設定|상대방의 선택|Partner’s choice
等待對方選擇。尚未開放上傳或播放。|等待对方选择。尚未开放上传或播放。|相手の選択待ちです。まだアップロードや再生はできません。|상대방의 선택을 기다려요. 아직 올리거나 재생할 수 없어요.|Waiting for your partner. Upload and playback are off.
這是較早稿件的試錄。|这是较早稿件的试录。|以前の原稿のテイクです。|이전 원고의 녹화예요.|From an earlier draft.
時間標記|时间标记|時間マーカー|시간 표시|markers
讀取試錄|读取试录|テイクを読み込む|녹화 불러오기|Load take
撤回片段|撤回片段|テイクを取り消す|공유 취소|Withdraw take
準備試錄|准备试录|試し録りを準備|녹화 준비|Prepare a take
每人每份稿件同時一段，每日最多送出八段。關閉視窗或切到背景會清除未送出的試錄。|每人每份稿件同时一段，每日最多发送八段。关闭窗口或切到后台会清除未发送的试录。|各原稿に一人一件、送信は一日計8件まで。画面を閉じるか、別の画面に移ると未送信のテイクは消えます。|원고마다 한 사람당 한 건, 하루 총 여덟 건까지 보낼 수 있어요. 창을 닫거나 다른 화면으로 전환하면 보내지 않은 녹화는 지워져요.|One take each per draft, eight sends per day in total. Closing this window or switching away clears your unsent take.
關閉並清除試錄|关闭并清除试录|オフにしてすべて消す|끄고 녹화 모두 지우기|Turn off and erase takes
先在共同稿寫下一句台詞或文字。|先在共同稿写下一句台词或文字。|先に共同原稿に台詞か文章を書いてください。|먼저 공동 원고에 대사나 글을 적어 주세요.|Write a line in the shared draft first.
對照文字|对照文字|対応する文章|참고 문구|Reference line
按錄製才要求裝置權限。最長六秒，先在這裡預覽。|点录制才请求设备权限。最长六秒，先在这里预览。|録音か録画を選ぶと機器の許可を求めます。最長6秒、ここで確認できます。|녹음을 누르거나 촬영을 시작해야 기기 권한을 요청해요. 최대 6초, 여기서 먼저 확인하세요.|Device access is requested when you choose to record. Preview up to six seconds here.
錄製聲音|录制声音|録音|음성 녹음|Record audio
拍攝無聲短片|拍摄无声短片|無音で録画|무음 촬영|Record silent video
拍攝有聲短片|拍摄有声短片|音声付きで録画|소리와 함께 촬영|Record video with sound
選擇音訊檔|选择音频文件|音声ファイルを選ぶ|오디오 파일 선택|Choose audio file
匯入影片畫面|导入视频画面|映像だけ読み込む|동영상 화면만 가져오기|Import video without sound
檔案限一分鐘、12 MiB 內，取開頭最多六秒。影片只匯入畫面。請不要錄下私人資訊。|文件限一分钟、12 MiB 内，取开头最多六秒。视频只导入画面。请不要录下私人信息。|1分以内、12 MiBまで。冒頭の最大6秒を使います。動画は映像のみです。個人情報を録らないでください。|1분, 12 MiB 이내의 파일에서 처음 6초까지만 사용해요. 동영상은 화면만 가져와요. 개인 정보를 녹음하거나 촬영하지 마세요.|Files up to one minute and 12 MiB. Only the first six seconds are used. Video files lose their audio. Keep personal information out of recordings.
取消|取消|キャンセル|취소|Cancel
確認分享範圍|确认分享范围|共有範囲を確定|공유 범위 확인|Confirm sharing scope
確定清除雙方的全部試錄、標記和授權？共同稿會保留。|确定清除双方的全部试录、标记和授权？共同稿会保留。|二人のテイク、目印、許可をすべて消しますか？共同原稿は残ります。|둘의 녹화, 표시, 권한을 모두 지울까요? 공동 원고는 유지돼요.|Erase all takes, markers and permissions for both of you? The shared draft stays.
確認清除|确认清除|消去する|지우기 확인|Confirm erasure
撤回會刪除這個片段及雙方的時間標記。|撤回会删除这个片段及双方的时间标记。|取り消すとこのテイクと二人の目印が消えます。|취소하면 이 녹화와 둘의 시간 표시가 지워져요.|Withdrawing deletes this take and both sets of markers.
確認撤回|确认撤回|取り消す|공유 취소 확인|Confirm withdrawal
播放|播放|再生|재생|Play
時間位置|时间位置|再生位置|재생 위치|Playback position
移除標記|移除标记|目印を外す|표시 지우기|Remove marker
請確認片段與收件人。只送出這段試錄，沒有原始檔名。|请确认片段与收件人。只发送这段试录，没有原始文件名。|内容と宛先を確認してください。このテイクだけを元のファイル名なしで送ります。|내용과 받는 사람을 확인하세요. 이 녹화만 보내고 원래 파일 이름은 보내지 않아요.|Check the take and the recipient. Only this take will be sent. The original filename stays private.
我有分享權，已取得錄製同意並確認不含私人資訊。|我有分享权，已取得录制同意并确认不含私人信息。|共有する権利と収録の同意があり、個人情報が含まれないことを確認しました。|공유 권한이 있고 녹음 또는 촬영 동의를 받았으며 개인 정보가 없음을 확인했어요.|I have the right to share, consent to record and have checked that the take contains no personal information.
捨棄這段|舍弃这段|破棄|이 녹화 버리기|Discard take
確認送出試錄|确认发送试录|テイクを送信|확인 후 전송|Confirm and send
這裡已有你的標記。|这里已有你的标记。|すでに目印を付けた位置です。|이미 표시한 위치예요.|You already marked this point.
每段最多八個標記。|每段最多八个标记。|一人一件につき目印は8つまでです。|한 건에 여덟 개까지 표시할 수 있어요.|Up to eight markers each per take.
加入標記|添加标记|目印を付ける|표시 추가|Add marker
標記內容|标记内容|目印の内容|표시 내용|Marker note
等待裝置授權…|等待设备授权…|機器の許可待ち…|기기 권한 대기 중…|Waiting for device permission…
停止並預覽|停止并预览|停止して確認|중지하고 확인|Stop and preview
錄製中|录制中|収録中|녹화 중|Recording
正在本機讀取…|正在本地读取…|この端末で読み込み中…|기기에서 불러오는 중…|Reading on this device…
暫停|暂停|一時停止|일시 정지|Pause
裝置無法錄製或播放，請檢查權限，也可以選擇檔案。|设备无法录制或播放，请检查权限，也可以选择文件。|収録か再生ができません。機器の許可を確認するか、ファイルを選んでください。|녹화 또는 재생할 수 없어요. 권한을 확인하거나 파일을 선택하세요.|Recording or playback unavailable. Check device permissions or choose a file.
請至少錄製半秒鐘。|请至少录制半秒钟。|0.5秒以上収録してください。|0.5초 이상 녹화하세요.|Record at least half a second.
無法讀取，請選擇此瀏覽器可播放的短檔案。|无法读取，请选择此浏览器可播放的短文件。|読み込めません。このブラウザで再生できる短いファイルを選んでください。|읽을 수 없어요. 브라우저에서 재생 가능한 짧은 파일을 선택하세요.|Cannot read this file. Choose a short file your browser can play.
請先播放試錄再送出。|请先播放试录再发送。|送信の前にテイクを再生してください。|전송하기 전에 먼저 재생하세요.|Play the take before sending.
請先核對內容和分享權。|请先核对内容和分享权。|内容と共有権限を確認してください。|먼저 내용과 공유 권한을 확인하세요.|Check the content and sharing rights first.
試錄授權已變更，請重新核對。|试录授权已变更，请重新核对。|共有範囲が変わりました。再確認してください。|공유 권한이 변경됐어요. 다시 확인하세요.|Take permissions changed. Please review them again.
請先撤回自己的上一段試錄。|请先撤回自己的上一段试录。|先に前のテイクを取り消してください。|먼저 이전 녹화를 취소하세요.|Withdraw your previous take first.
只能撤回自己的試錄。|只能撤回自己的试录。|取り消せるのは自分のテイクだけです。|내가 보낸 녹화만 취소할 수 있어요.|You can only withdraw your own take.
需雙方同意|需双方同意|二人の許可が必要|두 사람 모두 동의 필요|Both must agree
對方已選擇分享範圍|对方已选择分享范围|相手が共有範囲を選びました|상대방이 공유 범위를 선택했어요|Partner has chosen a scope
片段|片段|テイク|녹화|takes
雙人試錄開發中|双人试录开发中|二人での試し録りは開発中|둘이서 시험 녹화 개발 중|Private takes in development
處理中…|处理中…|処理中…|처리 중…|Working…
關閉|关闭|閉じる|닫기|Close
重試|重试|再試行|다시 시도|Retry
真人好友|真人好友|友達|친구|Link friends
返回|返回|戻る|뒤로|Back
登入雲端帳號|登录云端账号|クラウドにログイン|클라우드 로그인|Sign in to cloud
選擇好友|选择好友|フレンドを選ぶ|친구 선택|Choose a friend
已保存在虛擬檔案。|已保存在虚拟文件。|仮想ファイルに保存しました。|가상 파일에 저장했습니다.|Saved in Files.
虛擬檔案|虚拟文件|仮想ファイル|가상 파일|Files
分鏡劇場|分镜剧场|絵コンテ劇場|스토리보드 극장|Story Stage
另存副本|另存副本|複製|사본 저장|Save a copy
暮色天台|暮色天台|夕暮れの屋上|해 질 녘 옥상|Rooftop at dusk
海岬燈塔|海岬灯塔|岬の灯台|곶의 등대|Coastal lighthouse
日落車站|日落车站|夕日の駅|노을 지는 역|Sunset station
深夜書屋|深夜书屋|深夜の書斎|한밤의 서재|Midnight library
星河山谷|星河山谷|星空の谷|별빛 계곡|Valley of stars
素色舞台|素色舞台|無地の舞台|단색 무대|Plain stage
平常|平常|普通|평온|Neutral
開心|开心|喜び|기쁨|Happy
生氣|生气|怒り|화남|Angry
難過|难过|悲しみ|슬픔|Sad
驚訝|惊讶|驚き|놀람|Surprised
害羞|害羞|照れ|수줍음|Shy
放鬆|放松|リラックス|편안함|Relaxed
思考|思考|考え中|생각 중|Thoughtful
旁白|旁白|語り|해설|Narration
場景|场景|場面|장면|Scene
舞台名|舞台名|舞台名|배역명|Stage name
角色|角色|役|역할|Role
舞台背景|舞台背景|舞台背景|무대 배경|Backdrop
台詞|台词|台詞|대사|Line
分支選項|分支选项|分岐を選ぶ|선택지 만들기|Branching choices
在此結局|在此结局|ここで終了|여기서 끝내기|End here
接下一幕|接下一幕|次の場面へ|다음 장면|Next scene
劇本|剧本|台本|대본|Scripts
已結束|已结束|終了|종료|Closed
請先登入 WARMTH 雲端帳號。|请先登录 WARMTH 云端账号。|WARMTH クラウドアカウントでログインしてください。|WARMTH 클라우드 계정으로 로그인하세요.|Sign in with a WARMTH cloud account.
帳號已切換，請重新開啟。|账号已切换，请重新开启。|アカウントが切り替わりました。開き直してください。|계정이 변경됐어요. 다시 여세요.|Account changed. Reopen this app.
請檢查必填欄位。|请检查必填栏位。|必須項目を確認してください。|필수 항목을 확인하세요.|Check the required fields.
操作過於頻繁，請稍後再試。|操作过于频繁，请稍后再试。|操作が続いています。少し待ってからお試しください。|요청이 너무 잦습니다. 잠시 후 다시 시도하세요.|Too many requests. Try again shortly.
請檢查字數、重複的角色名及分支。所有場景都須可到達且能通往結局。|请检查字数、重复的角色名及分支。所有场景都须可到达且能通往结局。|文字数、役名の重複、分岐を確認してください。すべての場面を訪れることができ、結末に進める必要があります。|글자 수, 중복 배역 이름, 분기를 확인하세요. 모든 장면에 도달할 수 있고 각 장면에서 결말로 갈 수 있어야 합니다.|Check lengths, duplicate names and branches. Every scene must be reachable and lead to an ending.
請先核對上一筆操作。|请先核对上一笔操作。|前の操作の結果を先に確認してください。|바로 전 동작의 결과를 먼저 확인하세요.|Check the previous action first.
虛擬檔案空間不足。|虚拟文件空间不足。|仮想ファイルの空き容量が足りません。|가상 파일에 남은 공간이 부족합니다.|Not enough space in Files.
操作未完成，請重新整理後再試。|操作未完成，请重新整理后再试。|操作を完了できません。更新して再試行してください。|작업이 완료되지 않았습니다. 새로고침 후 다시 시도하세요.|Couldn’t finish. Refresh and try again.
重新整理|重新整理|更新|새로 고침|Refresh
查收據|查收据|結果を確認|수신 확인|Check receipt
上一頁|上一页|前へ|이전|Previous
下一頁|下一页|次へ|다음|Next
搜尋|搜索|検索|검색|Search
進行中|进行中|進行中|진행 중|In play
已撤回|已撤回|取り下げ済み|철회됨|Withdrawn
我|我|自分|나|Me
取消邀請|取消邀请|招待を取り消す|초대 취소|Cancel invite
接受邀請|接受邀请|招待を承諾|초대 수락|Accept invite
檔名|档名|ファイル名|파일 이름|File name
另存到虛擬檔案|另存到虚拟文件|仮想ファイルに保存|가상 파일에 저장|Save to virtual files
提出修改|提出修改|変更を提案|수정 제안|Suggest an edit
放棄尚未送出的修改？|放弃尚未送出的修改？|未送信の変更を破棄しますか？|보내지 않은 수정을 버릴까요?|Discard the unsent edit?
雙人創作室|双人创作室|ふたりの創作室|둘이 쓰는 작업실|Writing room
本機預覽|本机预览|この端末でプレビュー|이 기기에서 미리 보기|Local preview
確認分享內容|确认分享内容|共有内容を確認|공유 내용 확인|Review what you’ll share
操作已確認。|操作已确认。|操作を確認しました。|작업을 확인했어요.|Action confirmed.
核對提案|核对提案|提案を確認|제안 검토|Review suggestion
停止追蹤不會撤銷已送達的操作。請先確認合作清單。|停止追踪不会撤销已送达的操作。请先确认合作清单。|追跡を止めても送信済みの操作は取り消されません。先に共同作品を確認してください。|추적을 멈춰도 이미 전달된 작업은 취소되지 않아요. 먼저 협업 목록을 확인하세요.|Stopping tracking won’t undo a delivered action. Check your projects first.
作品名稱|作品名称|作品名|작품명|Title
段落|段落|段落|문단|Paragraph
說話者|说话者|話者|화자|Speaker
情緒|情绪|感情|감정|Emotion
前往場景|前往场景|移動先|이동할 장면|Target scene
空行|空行|空行|빈 줄|Blank line
共同編劇|共同编剧|共同脚本|공동 각본|Co-write a script
共同寫作|共同写作|共同執筆|공동 집필|Co-write a text
文字稿|文字稿|原稿|원고|Text
已邀請|已邀请|招待済み|초대함|Invited
邀請你加入|邀请你加入|招待が届いています|초대받음|Invitation received
合作中|合作中|共同執筆中|협업 중|In progress
已拒絕|已拒绝|辞退済み|거절함|Declined
已逾時|已超时|期限切れ|만료됨|Expired
連線中斷，請檢查網路後再試。|连线中断，请检查网络后再试。|接続が切れました。ネットワークを確認してください。|연결이 끊겼어요. 네트워크를 확인하고 다시 시도하세요.|Connection lost. Check your network and try again.
伺服器暫時無法回應。|服务器暂时无法回应。|サーバーが応答していません。|서버가 잠시 응답하지 않아요.|Server temporarily unavailable.
雲端服務尚未開通。|云端服务尚未开通。|クラウドはまだ利用できません。|아직 클라우드 서비스를 이용할 수 없어요.|Cloud service is not available yet.
內容過大，請分成較小的稿件。|内容过大，请分成较小的稿件。|容量が大きすぎます。原稿を分けてください。|용량이 너무 커요. 원고를 나눠 주세요.|This draft is too large. Split it into smaller drafts.
請核對好友關係與邀請。雙方須開啟私聊和邀請，且原邀請仍然有效。|请核对好友关系与邀请。双方须开启私聊和邀请，且原邀请仍然有效。|友達関係と元の招待を確認してください。両者の個別チャットと招待が有効である必要があります。|친구 관계와 원래 초대를 확인하세요. 두 사람 모두 개인 채팅과 초대를 켜야 해요.|Check the friendship and original invitation. Both of you must allow private chats and invites.
共同稿已更新，請再次核對。|共同稿已更新，请再次核对。|共同原稿が更新されました。もう一度確認してください。|공동 원고가 변경되었어요. 다시 확인하세요.|The shared draft changed. Review it again.
請確認這次操作。|请确认这次操作。|この操作を確認してください。|이 작업을 확인하세요.|Confirm this action.
好友資料已變動，請重新選擇。|好友资料已变动，请重新选择。|友達の情報が変わりました。もう一度選択してください。|친구 정보가 변경되었어요. 다시 선택하세요.|Your friend’s details changed. Select them again.
請檢查稿件格式與大小。|请检查稿件格式与大小。|原稿の形式と容量を確認してください。|원고 형식과 용량을 확인하세요.|Check the draft format and size.
每人最多保留 12 筆待核對提案。|每人最多保留 12 笔待核对提案。|確認待ちの提案は一人12件までです。|한 사람당 검토 대기 중인 제안은 최대 12개예요.|Each writer can have 12 suggestions in review.
這一段已經有你的提案。|这一段已经有你的提案。|ここにはすでにあなたの提案があります。|이미 이 부분에 제안을 보냈어요.|You already have a suggestion here.
同一份稿件已邀請這位好友，請查看合作清單。|同一份稿件已邀请这位好友，请查看合作清单。|この原稿にはすでに同じ友達を招待しました。共同作品を確認してください。|이 원고에 이미 같은 친구를 초대했어요. 협업 목록을 확인하세요.|You’ve already invited this friend to this draft. Check your projects.
請修改內容，並檢查空白、長度與換行。|请修改内容，并检查空白、长度与换行。|内容を変更し、空白、長さ、改行を確認してください。|내용을 수정하고 공백, 길이, 줄바꿈을 확인하세요.|Make a change and check spacing, length and line breaks.
這個位置已經修改過，請重新比對後再提案。|这个位置已经修改过，请重新比对后再提案。|この箇所は変更済みです。もう一度比較し、提案し直してください。|이 부분은 이미 수정됐어요. 다시 비교한 다음 새로 제안하세요.|This passage changed. Compare it again before making a new suggestion.
重試內容不一致，請先查看合作清單。|重试内容不一致，请先查看合作清单。|再送内容が異なります。先に共同作品を確認してください。|다시 보낼 내용이 달라요. 먼저 협업 목록을 확인하세요.|The retry differs from the original. Check your projects first.
請移除連結、長數字、聯絡資料或不適合分享的內容。|请移除连结、长数字、联络资料或不适合分享的内容。|リンク、長い数字、連絡先、共有に適さない内容を削除してください。|링크, 긴 숫자, 연락처, 공유하기 부적절한 내용을 삭제하세요.|Remove links, long numbers, contact details or unsuitable content.
暫時找不到收據，請先核對合作清單。|暂时找不到收据，请先核对合作清单。|受領記録が見つかりません。先に共同作品を確認してください。|아직 확인 기록을 찾을 수 없어요. 먼저 협업 목록을 확인하세요.|No receipt found yet. Check your projects first.
文字稿限 120 行，每行 800 字，合計 8,000 字。請移除定位字元及只有空格的行。|文字稿限 120 行，每行 800 字，合计 8,000 字。请移除定位字元及只有空格的行。|原稿は120行、1行800字、計8,000字以内です。タブや空白だけの行を削除してください。|원고는 120줄, 줄당 800자, 총 8,000자까지 가능해요. 탭과 공백만 있는 줄을 지워 주세요.|Use up to 120 lines, 800 characters per line and 8,000 in total. Remove tabs and lines containing only spaces.
找不到檔案，可能已移至回收站。|找不到文件，可能已移至回收站。|ファイルが見つかりません。ゴミ箱を確認してください。|파일을 찾을 수 없어요. 휴지통을 확인하세요.|File not found. Check the recycle bin.
原稿已變動，請重新選稿。|原稿已变动，请重新选稿。|原稿が変わりました。もう一度選択してください。|원고가 변경되었어요. 다시 선택하세요.|The source changed. Choose it again.
檔名重複，請換個名稱。|档名重复，请换个名称。|別のファイル名を使ってください。|이미 있는 파일명이에요. 다른 이름을 선택하세요.|That filename is in use. Choose another.
請檢查檔名長度和特殊字元。|请检查档名长度和特殊字元。|ファイル名の長さと特殊文字を確認してください。|파일명 길이와 특수 문자를 확인하세요.|Check the filename length and special characters.
選稿|选稿|原稿を選ぶ|원고 선택|Pick a draft
合作清單|合作清单|共同作品|협업 목록|Projects
一起寫完下一段。文字和台詞，每次修改都由彼此核對。|一起写完下一段。文字和台词，每次修改都由彼此核对。|次の一段を一緒に。文章も台詞も、変更は二人で確認します。|다음 단락을 함께 써 보세요. 글과 대사를 고칠 때마다 서로 검토해요.|Write the next passage together. Review each change to prose and dialogue.
從原稿開始|从原稿开始|原稿から始める|원고로 시작|Start with a draft
繼續合作|继续合作|共同執筆を続ける|협업 계속하기|Resume
選一份原稿|选一份原稿|原稿を選ぶ|원고 선택|Choose a draft
先到虛擬檔案寫文字稿，或在劇場準備一份能演出的劇本。預覽只在這台裝置進行。|先到虚拟文件写文字稿，或在剧场准备一份能演出的剧本。预览只在这台设备进行。|ファイルで文章を書くか、劇場で上演できる脚本を用意しましょう。プレビューはこの端末内だけです。|파일에서 글을 쓰거나 극장에서 공연 가능한 각본을 준비하세요. 미리 보기는 이 기기에서만 진행돼요.|Write a text in Files or prepare a playable script in Theatre. The preview stays on this device.
來自好友|来自好友|友達から|친구에게서|From friends
每次只邀請一人。好友接受後可以閱讀、提案、核准和另存共同稿。|每次只邀请一人。好友接受后可以阅读、提案、核准和另存共同稿。|招待は一人ずつ。参加した友達は原稿の閲覧、提案、承認、別名保存ができます。|친구 한 명씩 초대하세요. 참여한 친구는 읽고, 제안하고, 승인하고, 사본을 저장할 수 있어요.|Invite one friend. Once they accept, they can read, suggest, approve and save a copy.
收到的邀請|收到的邀请|届いた招待|받은 초대|Invitations
合作需要雲端帳號。稿件不會自動公開或交給 AI，原稿與個人備註保留在本機。|合作需要云端账号。稿件不会自动公开或交给 AI，原稿与个人备注保留在本机。|共同執筆にはクラウドアカウントが必要です。自動公開やAIへの自動送信はありません。原稿と非公開メモは端末に残ります。|협업에는 클라우드 계정이 필요해요. 글은 자동으로 공개되거나 AI에 전송되지 않아요. 원고와 개인 메모는 기기에 남아요.|Collaboration requires a cloud account. Nothing is automatically published or sent to AI. Your original and private notes stay on this device.
上一筆操作尚未取得回覆。先查收據，避免重複送出。|上一笔操作尚未取得回复。先查收据，避免重复送出。|直前の操作の応答がありません。重複送信を避けるため、受領記録を確認してください。|이전 작업에 대한 응답이 없어요. 중복 전송을 막기 위해 먼저 처리 기록을 확인하세요.|No reply to your last action. Check its receipt before sending again.
核對並重送原操作|核对并重送原操作|確認後、同じ操作を再送|확인 후 같은 작업 재시도|Check and retry original action
停止追蹤|停止追踪|追跡を止める|추적 중지|Stop tracking
選取最新儲存的版本。文字稿以換行分段，劇本須可完整演出。|选取最新保存的版本。文字稿以换行分段，剧本须可完整演出。|最新の保存版を選択します。文章は改行で区切り、脚本は最後まで上演できるようにしてください。|마지막으로 저장된 버전을 선택해요. 글은 줄바꿈으로 구분하며 각본은 끝까지 공연할 수 있어야 해요.|Choose the latest saved version. Each line is a paragraph. Scripts must play to the end.
搜尋檔名|搜索档名|ファイル名を検索|파일명 검색|Search filenames
預覽|预览|プレビュー|미리 보기|Preview
沒有符合的原稿。|没有符合的原稿。|該当する原稿がありません。|해당하는 원고가 없어요.|No drafts found.
邀請有效 24 小時。合作後連續 30 天沒有提案或回應，雙方將無法再存取共同稿。|邀请有效 24 小时。合作后连续 30 天没有提案或回应，双方将无法再存取共同稿。|招待の期限は24時間です。参加後、提案や応答が30日間ないと両者とも原稿を開けなくなります。|초대는 24시간 동안 유효해요. 협업 후 30일 동안 제안이나 응답이 없으면 두 사람 모두 원고를 열 수 없어요.|Invitations last 24 hours. After 30 days without suggestions or decisions, both writers lose access.
發起合作|发起合作|共同執筆を始める|협업 시작|New project
這裡還沒有合作。|这里还没有合作。|ここにはまだ共同作品がありません。|아직 협업이 없어요.|No projects here yet.
待核對|待核对|確認待ち|검토 대기|Review
跳至段落或場景|跳至段落或场景|段落や場面へ移動|문단 또는 장면으로 이동|Jump to a paragraph or scene
點選欄位即可提案。雙方同意後才會改動共同稿。|点击栏位即可提案。双方同意后才会改动共同稿。|項目を押して変更を提案。共同原稿は二人の同意後に更新されます。|항목을 눌러 수정을 제안하세요. 두 사람이 동의해야 공동 원고가 바뀌어요.|Select a field to suggest an edit. Changes need both writers’ approval.
上一節|上一节|前の節|이전 부분|Previous section
下一節|下一节|次の節|다음 부분|Next section
只會分享文字，換行統一為一個分段。|只会分享文字，换行统一为一个分段。|共有するのは文章だけです。改行を段落区切りに統一します。|글만 공유되며 줄바꿈은 문단 구분으로 통일돼요.|Only text is shared. Line endings are normalized to paragraph breaks.
只會分享舞台名、台詞、情緒、場景與選項。|只会分享舞台名、台词、情绪、场景与选项。|舞台名、台詞、感情、場面、選択肢だけを共有します。|무대 이름, 대사, 감정, 장면, 선택지만 공유해요.|Only stage names, dialogue, emotions, scenes and choices are shared.
找不到可邀請的好友。請核對私聊和邀請設定。|找不到可邀请的好友。请核对私聊和邀请设置。|招待できる友達がいません。チャットと招待の設定を確認してください。|초대할 친구가 없어요. 개인 채팅과 초대 설정을 확인하세요.|No eligible friends. Check private chat and invitation settings.
確認後，作品會存入私人雲端工作室，好友私聊只收到邀請卡。接受後對方可以另存副本。|确认后，作品会存入私人云端工作室，好友私聊只收到邀请卡。接受后对方可以另存副本。|確認後、原稿を非公開のクラウドに保存します。チャットには招待状だけが届き、参加後は相手も別名保存できます。|확인 후 원고는 비공개 클라우드에 저장돼요. 채팅에는 초대장만 전송되며 참여 후 사본을 저장할 수 있어요.|Confirm to store this draft in a private cloud room. Only an invitation goes to chat. Your friend can save a copy after joining.
不要分享個資、聯絡資料、外部連結或未取得授權的作品。|不要分享个资、联络资料、外部连结或未取得授权的作品。|個人情報、連絡先、外部リンク、許可のない作品は共有しないでください。|개인정보, 연락처, 외부 링크 또는 무단 작품은 공유하지 마세요.|Keep personal details, contacts, external links and unlicensed work out of shared drafts.
共同稿名稱|共同稿名称|共同原稿の名前|공동 원고명|Shared title
我有分享權，已核對稿件與收件人。|我有分享权，已核对稿件与收件人。|共有する権利があり、内容と宛先を確認しました。|공유할 권리가 있으며 원고와 수신자를 확인했어요.|I have permission to share and checked the draft and recipient.
送出好友邀請|送出好友邀请|友達に招待を送る|친구에게 초대 보내기|Send invitation
已合併|已合并|反映済み|반영됨|Merged
未採用|未采用|不採用|반영 안 함|Declined
原文|原文|元の文|원문|Original
提案|提案|提案|제안|Suggestion
目前沒有提案。|目前没有提案。|提案はまだありません。|아직 제안이 없어요.|No suggestions yet.
目前版本|目前版本|現在の版|현재 버전|Current version
撤回提案|撤回提案|提案を取り下げる|제안 철회|Withdraw
不採用|不采用|見送る|반영 안 함|Decline
核對並合併|核对并合并|確認して反映|검토 후 반영|Review and merge
以此重提|以此重提|これを再提案|다시 제안|Suggest again
回到原文|回到原文|原文へ|원문 보기|View passage
有效至|有效至|有効期限|만료일|Expires
最後更新|最后更新|最終更新|마지막 수정|Updated
對方接受邀請後才能讀取共同稿。|对方接受邀请后才能读取共同稿。|相手は招待を受けた後で共同原稿を読めます。|친구는 초대를 수락한 뒤에 공동 원고를 읽을 수 있어요.|Your friend can read the draft once they accept.
接受後，雙方都能查看、提案與另存。請只接受熟悉的好友邀請。|接受后，双方都能查看、提案与另存。请只接受熟悉的好友邀请。|参加すると二人とも閲覧、提案、別名保存ができます。知っている友達の招待だけを受けてください。|참여하면 두 사람 모두 글을 보고 제안하고 사본을 저장할 수 있어요. 아는 친구의 초대만 수락하세요.|Both writers can read, suggest and save a copy after joining. Only accept invitations from people you know.
拒絕|拒绝|辞退|거절|Decline
這份合作已無法存取，另存的個人副本仍然保留。|这份合作已无法存取，另存的个人副本仍然保留。|この共同作品は開けません。保存した個人用のコピーは残ります。|이 협업에 더 이상 접근할 수 없어요. 저장한 개인 사본은 유지돼요.|This project is no longer available. Personal copies are kept.
共同稿|共同稿|共同原稿|공동 원고|Draft
修改紀錄|修改纪录|変更履歴|수정 내역|History
結束合作|结束合作|共同執筆を終了|협업 종료|End project
拒絕邀請|拒绝邀请|招待を辞退|초대 거절|Decline invitation
拒絕後會清除這份邀請的雲端稿件。|拒绝后会清除这份邀请的云端稿件。|辞退すると、この招待のクラウド原稿が削除されます。|거절하면 이 초대의 클라우드 원고가 삭제돼요.|Declining deletes this invitation’s cloud draft.
這會清除雙方的共同稿、待核對提案與修改紀錄，無法復原。已另存的副本不受影響。|这会清除双方的共同稿、待核对提案与修改纪录，无法复原。已另存的副本不受影响。|共同原稿、提案、変更履歴が二人とも削除されます。元に戻せません。個人用のコピーは残ります。|두 사람의 공동 원고, 제안과 수정 내역이 영구 삭제돼요. 따로 저장한 사본은 남아요.|This permanently removes the shared draft, pending suggestions and history for both writers. Saved copies remain.
同意後會產生共同稿的新版本，這次核對會寫入修改紀錄。|同意后会产生共同稿的新版本，这次核对会写入修改纪录。|承認すると共同原稿の新版が作成され、履歴に記録されます。|승인하면 새 버전이 만들어지고 기록에 남아요.|Approval creates a new version and records this decision.
此提案會移至修改紀錄，保留目前的共同稿。|此提案会移至修改纪录，保留目前的共同稿。|提案を履歴へ移します。現在の原稿は変わりません。|제안을 기록으로 옮겨요. 현재 원고는 유지돼요.|The suggestion moves to history. The current draft stays unchanged.
共同稿有更新。請比對目前版本，再保留你的草稿。|共同稿有更新。请比对目前版本，再保留你的草稿。|共同原稿が更新されました。最新版と比較してから編集を続けてください。|공동 원고가 바뀌었어요. 현재 버전과 비교한 뒤에 계속하세요.|The draft changed. Compare the latest version before keeping your edit.
我的修改|我的修改|自分の変更|내 수정|My edit
一次修改一行，可留空。|一次修改一行，可留空。|一度に一行。空行も使えます。|한 번에 한 줄씩 수정해요. 빈 줄도 가능해요.|Change one line at a time. It can be blank.
台詞最多 600 字。|台词最多 600 字。|台詞は600字まで。|대사는 최대 600자예요.|Up to 600 characters of dialogue.
放棄修改|放弃修改|変更を破棄|수정 취소|Discard edit
比對後繼續|比对后继续|比較して続ける|비교 후 계속|Continue after comparing
送出後對方就能看到這項修改。每人最多保留 12 筆待核對提案。|送出后对方就能看到这项修改。每人最多保留 12 笔待核对提案。|送信後、相手に変更が表示されます。確認待ちの提案は一人12件までです。|보내면 상대가 수정을 볼 수 있어요. 검토 대기 중인 제안은 한 사람당 최대 12개예요.|Your friend can see this suggestion once sent. Each writer can have 12 pending suggestions.
繼續修改|继续修改|編集に戻る|계속 수정|Keep editing
送出提案|送出提案|提案を送る|제안 보내기|Send suggestion
另存目前的共同稿，不含待核對提案。原稿和已有檔案不會被改寫。|另存目前的共同稿，不含待核对提案。原稿和已有文件不会被改写。|現在の共同原稿だけを別名保存します。保留中の提案、原稿、既存ファイルは変更しません。|현재 공동 원고만 저장해요. 대기 중인 제안은 제외하며 원고와 기존 파일은 그대로 유지돼요.|Save the current shared draft without pending edits. Originals and existing files stay unchanged.
`.trim().split('\n');
const dict=new Map(rows.map(row=>{const fields=row.split('|');return [fields[0],fields];}));
export const lang=()=>globalThis.WarmthI18n?.lang()||'zh-Hant';
export function t(key) {
  const index=['zh-Hant','zh-Hans','ja','ko','en'].indexOf(lang());
  return index>0 && dict.get(key)?.[index] || key;
}
