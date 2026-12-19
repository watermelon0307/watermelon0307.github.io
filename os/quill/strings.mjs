// Traditional Chinese is the canonical key. Translations are loaded with quill only.
const rows=`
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
