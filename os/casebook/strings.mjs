export const lang=()=>globalThis.WarmthI18n?.lang()||'zh-Hant';
const labels=`
連接真人好友|连接真人好友|友達に接続|친구 연결|Connect to Link
會讀取你的聯機名片和調查室。首次使用真人好友時，會以目前暱稱與頭像建立雲端名片。|会读取你的联机名片和调查室。首次使用真人好友时，会以当前昵称与头像创建云端名片。|友達の自分のプロフィールと調査室を読み込みます。初回は現在の名前と画像でクラウドにプロフィールを作ります。|내 친구 프로필과 조사실을 불러옵니다. 처음에는 현재 별명과 사진으로 클라우드 프로필을 만들어요.|Loads your Link profile and cases. On first use of Link, your current nickname and avatar will create a cloud profile.
有相同名稱的對象，請先修改備註或群組名稱。|有重名的对象，请先修改备注或群组名称。|同名の相手がいます。別名かグループ名を変更してください。|이름이 겹쳐요. 별명 또는 그룹 이름을 바꾸세요.|Duplicate names. Set a unique friend alias or group name first.
霧港調查社|雾港调查社|霧港探偵社|안개항 조사단|Mist Harbour
迷霧劇場|迷雾剧场|霧の劇場|안개 극장|Mystery Theatre
調查室|调查室|調査室|조사실|Cases
新調查|新调查|新規調査|새 조사|New case
返回|返回|戻る|뒤로|Back
關閉|关闭|閉じる|닫기|Close
取消|取消|キャンセル|취소|Cancel
重新整理|刷新|更新|새로 고침|Refresh
請稍候…|请稍候…|処理中…|잠시만요…|Working…
重試|重试|再試行|재시도|Retry
單人劇場|单人剧场|一人用|혼자 하기|Play solo
入門|入门|入門|입문|Starter
進階|进阶|中級|중급|Intermediate
挑戰|挑战|上級|도전|Challenge
約上好友，交換密封證物，拼出藏在霧裡的故事。|约上好友，交换密封证物，拼出藏在雾里的故事。|友達と証拠を持ち寄り、霧の中の物語を解き明かそう。|친구와 봉인된 단서를 나누고 안개 속 이야기를 맞춰 보세요.|Trade sealed clues with friends and piece together a story in the fog.
真人合作 · 2–6 人|真人合作 · 2–6 人|協力プレイ · 2–6人|실시간 협력 · 2–6인|Online co-op · 2–6 people
玩法|玩法|遊び方|진행 방법|How to play
密封證物由各自負責的調查員打開。時間和印記只在本人分享後才會出現在大家的板上。|密封证物由各自负责的调查员打开。时间和印记只在本人分享后才会出现在大家的板上。|各自が担当の封を開けます。時刻と印は本人が共有して初めて全員のボードに出ます。|담당자가 봉인을 풀어요. 시각과 표시는 직접 공유할 때만 모두의 보드에 나타나요.|Each investigator opens their own envelopes. Others see a time and mark only when the holder shares it.
調查完六處，把印記按案件的規則排成六位數。只在遊戲裡解謎，不用造訪外部網站。|调查完六处，把印记按案件的规则排成六位数。只在游戏里解谜，不用访问外部网站。|六つの印を事件ごとの順に並べて六桁の数字にします。外部サイトは使いません。|여섯 곳을 조사하고 사건 규칙에 따라 여섯 자리로 배열하세요. 외부 사이트는 필요 없어요.|After all six inspections, arrange the marks into six digits using the case rule. All puzzles stay inside the game.
向證人提問，根據是非回答比對地點和推論。問滿四題可匿名投票。所有人同意且答案正確才會結案。|向证人提问，根据是非回答比对地点和推论。问满四题可匿名投票。所有人同意且答案正确才会结案。|証言と候補を照合します。四問後に秘密投票。全員が正解で一致すると解決です。|증언을 바탕으로 장소와 가설을 대조하세요. 네 질문 뒤 비밀 투표에서 모두 정답에 동의하면 해결돼요.|Compare the witness’s replies with the possible places and explanations. After four questions vote in secret. Solve the case by agreeing on the correct answer.
選擇案件|选择案件|事件を選ぶ|사건 선택|Choose a case
選擇夥伴|选择伙伴|仲間を選ぶ|동료 선택|Choose partners
真人好友|真人好友|友達|친구|Link friends
我的群組|我的群组|自分のグループ|내 그룹|Groups I host
好友雙人或由群主發起 2–6 人調查。每個聊天室同時只能有一場。|好友双人或由群主发起 2–6 人调查。每个聊天室同时只能有一场。|友達と二人、またはグループ主催で2–6人。同じ部屋で同時に一件まで。|친구와 둘이 하거나 그룹장이 2–6인 조사를 열어요. 채팅방당 한 사건만 진행할 수 있어요.|Play with one friend or host 2–6 people in a group you own. One active case per chat.
請先新增開放邀請的好友或建立群組。|请先添加开放邀请的好友或建立群组。|招待可能な友達を追加するかグループを作ってください。|초대 가능한 친구를 추가하거나 그룹을 만드세요.|Add a friend who accepts invites or start a group.
先登入雲端帳號並啟用真人好友，才能查看邀請和進度。|先登录云端账号并启用真人好友，才能查看邀请和进度。|ログインして友達機能を有効にすると招待と進捗を確認できます。|클라우드에 로그인하고 친구 기능을 켜면 초대와 진행 상황을 볼 수 있어요.|Sign in to cloud and enable Link to view invitations and progress.
登入雲端帳號|登录云端账号|ログイン|클라우드 로그인|Cloud sign-in
找不到可邀請的對象，請重新選擇。|找不到可邀请的对象，请重新选择。|招待先が見つかりません。選び直してください。|초대할 대상을 찾지 못했어요. 다시 선택하세요.|That recipient is unavailable. Choose again.
確認邀請|确认邀请|招待の確認|초대 확인|Review invite
會在這個聊天室貼出案件名稱和邀請卡。有效 24 小時。|会在这个聊天室发出案件名称和邀请卡。有效 24 小时。|事件名と招待をこのチャットに投稿します。24時間有効。|이 채팅방에 사건 제목과 초대장을 올려요. 24시간 유효해요.|Posts the case title and an invitation in this chat. Valid for 24 hours.
發送邀請|发送邀请|招待を送る|초대 보내기|Send invite
邀請已送出|邀请已发出|招待を送りました|초대를 보냈어요|Invitation sent
進行中|进行中|進行中|진행 중|Active
結案卷宗|结案卷宗|解決済み|해결 기록|Solved
還沒有調查或邀請。|还没有调查或邀请。|調査や招待はありません。|조사나 초대가 없어요.|No active cases or invitations.
這裡會保留已解開的案件，最長至開局後 30 天。|这里会保留已解开的案件，最长至开局后 30 天。|解決した事件は開始から最長30日間ここに残ります。|해결한 사건은 시작 후 최대 30일간 남아요.|Solved cases stay here for up to 30 days from the start.
上一頁|上一页|前へ|이전|Previous
下一頁|下一页|次へ|다음|Next
調查邀請|调查邀请|調査の招待|조사 초대|Invitation
集合中|集合中|集合中|모집 중|Gathering
現場調查|现场调查|現場調査|현장 조사|Inspect
電台訪談|电台访谈|無線聴取|무전 면담|Interview
已結案|已结案|解決|해결|Solved
有效至|有效至|期限|만료|Until
以聊天室中的暱稱加入。開局後參與者固定，進度保留 30 天。離開群組、清除邀請或封鎖可能讓整組無法繼續。|以聊天室中的昵称加入。开局后参与者固定，进度保留 30 天。离开群组、清除邀请或拉黑可能让整组无法继续。|チャットの名前で参加。開始後はメンバー固定で30日保存。グループ退出、招待消去やブロックで全員が続けられなくなる場合があります。|채팅 별명으로 참여해요. 시작 뒤 인원은 고정되고 30일간 보관돼요. 그룹 탈퇴, 초대 삭제, 차단 시 모두가 진행할 수 없게 될 수 있어요.|Join under your chat nickname. The roster locks at the start for up to 30 days. Leaving the group, clearing the invite or blocking can prevent everyone from continuing.
加入調查|加入调查|参加する|조사 참여|Join case
婉拒|婉拒|辞退|거절|Decline
召集人|召集人|主催|주최자|Host
等待召集人開始|等待召集人开始|主催者の開始待ち|주최자를 기다려요|Waiting for host
再等一位調查員|再等一位调查员|もう一人待っています|한 명 더 기다려요|Waiting for a partner
座位已滿|座位已满|満席|정원 마감|Full
開始調查|开始调查|調査を始める|조사 시작|Start case
結束調查|结束调查|終了|조사 종료|End case
退出|退出|退出|나가기|Leave
退出後，本場所有人都無法繼續。|退出后，本场所有人都无法继续。|退出すると全員が続行できなくなります。|나가면 모두가 더 이상 진행할 수 없어요.|This ends the case for everyone.
這張邀請將無法再次使用。|这张邀请将无法再次使用。|この招待は再利用できません。|이 초대를 다시 쓸 수 없어요.|You won’t be able to reuse this invitation.
已離開調查|已离开调查|退出しました|조사를 나갔어요|Left the case
確認|确认|確認|확인|Confirm
我|我|自分|나|Me
隊伍|队伍|チーム|팀|Team
案件簡報|案件简报|概要|사건 개요|Briefing
調查板|调查板|調査ボード|조사 보드|Evidence
證物|证物|証拠|증거|Evidence
檢視|查看|調べる|조사|Inspect
已密封|已密封|封印中|봉인됨|Sealed
僅自己可見|仅自己可见|自分のみ|나만 보기|Only you
已分享|已分享|共有中|공유됨|Shared
分享證物|分享证物|証拠を共有|증거 공유|Share clue
本場所有調查員都能看到時間與印記，分享後無法收回。|本场所有调查员都能看到时间与印记，分享后无法收回。|時刻と印を全員に公開します。取り消せません。|시각과 표시를 전원이 볼 수 있어요. 취소할 수 없어요.|Everyone in this case will see the time and mark. This cannot be undone.
分享給隊伍|分享给队伍|チームに共有|팀에 공유|Share with team
已分享給隊伍|已分享给队伍|共有しました|팀에 공유했어요|Shared with team
按時間看|按时间看|時刻順|시간순|By time
依編號看|按编号看|番号順|번호순|By number
六位數密碼|六位数密码|六桁の暗証番号|여섯 자리 암호|Six-digit code
解鎖|解锁|解錠|잠금 해제|Unlock
解鎖成功，已接通電台。|解锁成功，已接通电台。|成功。無線につながりました。|열렸어요. 무전이 연결됐어요.|Unlocked. The radio is live.
順序不符，再核對一下時間。|顺序不符，再核对一下时间。|順番が違います。時刻を確認してください。|순서가 달라요. 시각을 확인해 보세요.|That order didn’t work. Check the times.
請輸入六位數字。|请输入六位数字。|数字を六桁入力してください。|여섯 자리 숫자를 입력하세요.|Enter six digits.
先完成六處調查|先完成六处调查|六か所を調べよう|여섯 곳을 먼저 조사하세요|Inspect all six first
解碼嘗試|解码尝试|解読回数|해독 시도|Attempts
選擇一個問題，全隊都會聽見回答。|选择一个问题，全队都会听见回答。|質問を選ぶと全員に答えが届きます。|질문을 고르면 모두 답을 들어요.|Choose a question. Everyone sees the reply.
地圖與投票|地图与投票|地図と投票|지도와 투표|Map & vote
地點|地点|場所|장소|Place
推論|推论|推理|추론|Theory
秘密投票|秘密投票|秘密投票|비밀 투표|Secret vote
還需要訪談|还需要访谈|残りの質問|필요한 질문|Questions needed
請選擇地點和推論。|请选择地点和推论。|場所と推理を選んでください。|장소와 추론을 고르세요.|Choose a place and a theory.
已投票|已投票|投票済み|투표 완료|Voted
撤回選票|撤回选票|取り消す|투표 철회|Withdraw vote
全員投票後會自動核對。隊友只能看到你是否投票。|全员投票后会自动核对。队友只能看到你是否投票。|全員が投票すると判定します。仲間に見えるのは投票の有無だけです。|모두 투표하면 자동으로 판정해요. 팀원은 투표 여부만 볼 수 있어요.|The server checks when everyone has voted. Others see only whether you voted.
每次訪談都會在地圖標出仍有可能的地點。|每次访谈都会在地图标出仍有可能的地点。|証言に合う候補地を地図で示します。|증언에 맞는 후보지를 지도에 표시해요.|The map highlights locations consistent with the interviews.
與證詞不符|与证词不符|証言と矛盾|증언과 다름|Contradicted
投票輪次|投票轮次|投票回数|투표 횟수|Ballots
意見不同，請比對證詞後再投。|意见不同，请比对证词后再投。|意見が割れました。証言を照合して再投票しましょう。|의견이 갈렸어요. 증언을 비교하고 다시 투표하세요.|Votes differed. Compare testimony and vote again.
再找找地點。|再找找地点。|場所を再検討。|장소를 다시 찾아보세요.|Recheck the place.
再想想原因。|再想想原因。|理由を再検討。|이유를 다시 생각해 보세요.|Recheck the explanation.
地點和推論都要再核對。|地点和推论都要再核对。|場所と理由を見直そう。|장소와 추론을 모두 다시 살펴보세요.|Revisit both the place and the explanation.
事件還原|事件还原|真相|사건의 진실|What happened
調查歷程|调查历程|調査記録|조사 기록|Timeline
開啟卷宗|打开卷宗|記録を見る|기록 열기|Open case file
另存結案紀錄|另存结案记录|解決記録を保存|해결 기록 저장|Save report
只新增下方這份文字檔，不含暱稱、密封證物、選票或模型內容。|只添加下方这份文本文件，不含昵称、密封证物、选票或模型内容。|下のテキストだけを新規保存します。名前、未公開の証拠、投票、AIの内容は含みません。|아래 텍스트만 새로 저장해요. 별명, 비공개 증거, 투표, AI 내용은 제외해요.|Creates only the text file shown. No names, sealed clues, ballots or AI content.
檔名|文件名|ファイル名|파일 이름|File name
新增檔案|新建文件|新規保存|새로 저장|Create file
虛擬檔案|虚拟文件|仮想ファイル|가상 파일|Files
已另存到虛擬檔案。|已另存到虚拟文件。|仮想ファイルに保存しました。|가상 파일에 저장했어요.|Saved a copy in Files.
提問|提问|質問|질문|Question
AI 主持|AI 主持|AIガイド|AI 진행|AI guide
本場預設關閉。全員同意後，每個人可以用自己的模型，傳送案情、已分享的證物與已問答的證詞。每次另行預覽確認。|本场默认关闭。全员同意后，每个人可以用自己的模型，发送案情、已分享的证物与已问答的证词。每次另行预览确认。|初期状態はオフ。全員の同意後、各自のモデルに概要、共有した証拠と既出の証言を送れます。毎回プレビューと確認が必要です。|기본은 꺼짐. 모두 동의한 뒤 각자 모델에 사건 개요, 공유한 증거, 이미 들은 증언을 보낼 수 있어요. 보낼 때마다 미리 보고 확인해요.|Off by default. After unanimous consent each player can send the premise, shared clues and heard testimony to their chosen model. Every request needs a separate review.
可隨時撤回，已送往模型的資料無法收回。|可随时撤回，已发给模型的数据无法收回。|同意はいつでも撤回可能です。送信済みのデータは戻せません。|언제든 철회할 수 있어요. 이미 보낸 데이터는 회수할 수 없어요.|You can withdraw at any time. Data already sent to a provider can’t be recalled.
同意本場使用|同意本场使用|今回のみ同意|이번 조사 동의|Allow for this case
撤回同意|撤回同意|同意を撤回|동의 철회|Withdraw consent
已撤回同意|已撤回同意|同意を撤回しました|동의를 철회했어요|Consent withdrawn
已同意|已同意|同意済み|동의함|Consented
已同意人數|已同意人数|同意人数|동의 인원|Consenting
案情整理|案情整理|事件の整理|사건 정리|Recap
推理提示|推理提示|ヒント|추리 힌트|Hint
電台開場|电台开场|ラジオの導入|라디오 도입|Radio intro
預覽這一次的內容|预览这一次的内容|今回の内容を確認|이번 내용 미리 보기|Review this request
將送往|将发送到|送信先|보낼 곳|Destination
平台模型|平台模型|公式モデル|공식 모델|Official model
自訂模型|自定义模型|自分のモデル|사용자 모델|Custom model
可能消耗額度，最多產生 500 tokens。限本次使用，兩分鐘後失效。|可能消耗额度，最多生成 500 tokens。限本次使用，两分钟后失效。|利用料が発生する場合があります。最大500トークン、今回限りで2分後に失効。|비용이 발생할 수 있어요. 최대 500토큰, 한 번만 사용 가능하며 2분 뒤 만료돼요.|May use credits. Up to 500 generated tokens. One use, expires in two minutes.
本機送出的提示詞與資料|本机发送的提示词与数据|この端末から送る指示とデータ|이 기기에서 보낼 지시와 데이터|Prompt and data sent from this device
同意並生成一次|同意并生成一次|確認して一度だけ生成|동의하고 한 번 생성|Approve and generate once
正在等候模型…|正在等待模型…|生成中…|모델 응답 대기 중…|Waiting for the model…
停止生成|停止生成|生成を停止|생성 중지|Stop generation
這段 AI 內容只顯示在你的畫面，可能有誤。遊戲進度依伺服器判定。|这段 AI 内容只显示在你的画面，可能有误。游戏进度由服务器判定。|このAI出力は自分の画面だけに表示されます。誤りの可能性があり、判定はサーバーが行います。|이 AI 내용은 내 화면에만 표시되며 틀릴 수 있어요. 서버가 게임을 판정해요.|Only you see this AI text. It can be wrong. The server decides game outcomes.
先設定可用的模型。|先设置可用的模型。|利用するモデルを設定してください。|사용할 모델을 설정하세요.|Set up a model first.
設定|设置|設定|설정|Settings
授權、模型或進度已變更，請重新核對。|授权、模型或进度已更改，请重新确认。|同意、モデルまたは進行が変わりました。再確認してください。|동의, 모델 또는 진행 상황이 바뀌었어요. 다시 확인하세요.|Permissions, model or progress changed. Review again.
模型未能回覆。請確認連線與額度後再試。|模型未能回复。请确认连接与额度后再试。|応答がありません。接続や残高を確認してください。|모델 응답이 없어요. 연결과 한도를 확인하세요.|No model reply. Check the connection and quota.
每十分鐘最多生成 12 次。|每十分钟最多生成 12 次。|10分間に12回までです。|10분에 최대 12회예요.|Up to 12 requests per ten minutes.
等待上一次操作的收據|等待上一次操作的回执|前回の受付を確認中|이전 작업 확인 대기|Previous action unconfirmed
核對收據|核对回执|受付を確認|결과 확인|Check receipt
停止追蹤|停止跟踪|追跡停止|추적 중지|Stop tracking
停止追蹤不會取消已送達的操作，請先核對進度。|停止跟踪不会取消已送达的操作，请先核对进度。|追跡停止で届いた操作は取り消せません。先に進行を確認してください。|추적을 멈춰도 전송된 작업은 취소되지 않아요. 진행 상황을 확인하세요.|Stopping tracking cannot cancel a delivered action. Check progress first.
仍未收到收據，請稍候再核對。|仍未收到回执，请稍后再核对。|まだ受付がありません。後で確認してください。|결과가 없어요. 잠시 후 확인하세요.|No receipt yet. Check again soon.
已核對收據|已核对回执|受付を確認しました|결과를 확인했어요|Action confirmed
帳號有變動，請重新開啟。|账号有变动，请重新打开。|アカウントが変わりました。開き直してください。|계정이 바뀌었어요. 다시 여세요.|Account changed. Reopen this app.
無法讀取，請核對邀請、成員與期限。|无法读取，请确认邀请、成员与期限。|招待、メンバー、期限を確認してください。|초대, 참여자, 기한을 확인하세요.|Access unavailable. Check the invite, members and expiry.
暫時無法連線，已隱藏調查內容。|暂时无法连接，已隐藏调查内容。|接続できないため内容を非表示にしました。|연결할 수 없어 내용을 숨겼어요.|Connection lost. Case details are hidden.
這個聊天室已有調查。|这个聊天室已有调查。|このチャットに進行中の調査があります。|이미 진행 중인 조사가 있어요.|There is already a case in this chat.
已達操作上限，請稍後再試。|已达操作上限，请稍后再试。|操作上限です。後でお試しください。|한도에 도달했어요. 나중에 시도하세요.|Limit reached. Try again later.
連線功能尚未部署。|联网功能尚未部署。|オンライン機能は未配信です。|온라인 기능이 아직 배포되지 않았어요.|Online service hasn’t been deployed.
請檢查檔名和剩餘空間。|请检查文件名和剩余空间。|名前と空き容量を確認してください。|파일 이름과 여유 공간을 확인하세요.|Check the file name and free space.
操作未完成，請核對進度後再試。|操作未完成，请确认进度后再试。|操作が完了しませんでした。進行を確認してください。|작업을 완료하지 못했어요. 진행 상황을 확인하세요.|Action incomplete. Check progress and try again.
`;
const dict=new Map(labels.trim().split('\n').map(line=>{
  const row=line.split('|');
  if(!row[0]||row.length!==5)throw Error('casebook translation');
  return [row[0],row];
}));
export function t(key) {
  const col=['zh-Hant','zh-Hans','ja','ko','en'].indexOf(lang());
  return col>0&&dict.get(key)?.[col]||key;
}
