// Traditional Chinese is the canonical key. Translations are loaded with air only.
const rows=`
提問箱|提问箱|質問箱|질문함|Question box
角色回信|角色回信|キャラクターの返事|캐릭터 답장|Character reply
回信重點|回信要点|返事の要点|답장의 요점|Reply notes
請用自己的話寫回信重點。原題和聽眾姓名不會自動送進模型。請勿貼入原文或私人資料。|请用自己的话写回信要点。原题和听众姓名不会自动送进模型。请勿贴入原文或私人资料。|返事の要点を自分の言葉で書いてください。質問やリスナーの名前は自動送信されません。原文や個人情報を貼り付けないでください。|답장할 내용을 직접 요약하세요. 원래 질문과 청취자 이름은 모델에 자동으로 전달되지 않아요. 원문이나 개인 정보는 붙여 넣지 마세요.|Write the main points in your own words. The question and listener’s name are never sent automatically. Do not paste their words or personal details.
回信會附上 AI 署名，由主持人發布。請確認沒有私人資料，也已獲得分享授權。|回信会附上 AI 署名，由主持人发布。请确认没有私人资料，也已获得分享授权。|司会者が AI の署名付きで返事を公開します。個人情報が含まれず、共有の許可を得ていることを確認してください。|진행자가 AI 이름을 표시해 답장을 게시합니다. 개인 정보가 없고 공유 권한이 있는지 확인하세요.|The host publishes the reply with an AI byline. Check that it contains no personal information and you have permission to share it.
跳到提問|跳到提问|質問へ移動|질문으로 이동|Go to question
跳到答覆|跳到答复|回答へ移動|답변으로 이동|Go to answer
回到提問箱|回到提问箱|質問箱に戻る|질문함으로 돌아가기|Back to questions
所有提問|所有提问|すべての質問|전체 질문|All questions
待回答|待回答|未回答|답변 대기|Unanswered
已回答|已回答|回答済み|답변 완료|Answered
我的提問|我的提问|自分の質問|내 질문|My questions
查看提問|查看提问|質問を見る|질문 보기|View question
回答這一題|回答这一题|この質問に答える|이 질문에 답변|Answer question
這則提問已無法查看。|这则提问已无法查看。|この質問は表示できません。|이 질문은 더 이상 볼 수 없어요.|This question is no longer available.
這一頁沒有符合的提問。|这一页没有符合的提问。|このページに該当する質問はありません。|이 페이지에 해당하는 질문이 없어요.|No matching questions on this page.
公開答覆|公开答复|公開回答|공개 답변|Public answer
答覆將以主持稿公開，請勿轉貼提問者的個人資料。|答复将以主持稿公开，请勿转贴提问者的个人资料。|回答は司会者の投稿として公開されます。質問者の個人情報は載せないでください。|답변은 진행자 글로 공개돼요. 질문자의 개인정보를 옮겨 적지 마세요.|Your answer will appear as a host post. Leave out the listener’s personal information.
核對答覆|核对答复|回答を確認|답변 확인|Review answer
只有答覆文字會以主持稿播出。原群友可以回看，提問撤回後答覆仍會保留。|只有答复文字会以主持稿播出。原群友可以回看，提问撤回后答复仍会保留。|回答文だけが司会者の投稿になります。元のメンバーは放送後も読めます。質問が取り消されても回答は残ります。|답변 내용만 진행자 글로 올라가요. 기존 멤버는 방송 뒤에도 볼 수 있고 질문을 취소해도 답변은 남아요.|Only the answer is posted. Original group members can read it later. Removing the question leaves the answer in place.
返回修改|返回修改|戻って編集|돌아가서 수정|Back to edit
確認公開答覆|确认公开答复|確認して公開|확인 후 공개|Publish answer
節目有更新，請重新核對提問。|节目有更新，请重新核对提问。|番組が更新されました。質問を再確認してください。|방송이 업데이트됐어요. 질문을 다시 확인하세요.|The show changed. Check the question again.
我的排班|我的排班|自分の出演予定|내 방송 일정|My schedule
返回我的排班|返回我的排班|自分の出演予定に戻る|내 방송 일정으로 돌아가기|Back to my schedule
所有排班|所有排班|すべての予定|모든 일정|All shifts
篩選排班|筛选排班|予定の絞り込み|일정 필터|Filter shifts
這裡列出各群尚未開播的排班，按裝置時間排列。打開節目可回覆或自行加入行事曆。|这里列出各群尚未开播的排班，按设备时间排列。打开节目可回复或自行加入日历。|グループを横断し、放送前の予定を端末の時刻順で表示します。番組を開くと返答やカレンダーへの追加ができます。|모든 그룹의 방송 전 일정을 기기 시간순으로 보여 줘요. 방송을 열어 답하거나 캘린더에 추가하세요.|Upcoming shifts across all groups, in your device’s time zone. Open a show to reply or add it to your calendar.
待開播|待开播|開始待ち|방송 시작 대기 중|Waiting to start
同一分鐘另有已排定的節目|同一分钟另有已排定的节目|同じ時刻に別の出演予定があります|같은 시각에 확정된 다른 방송이 있어요|Another confirmed show starts in the same minute
目前沒有符合的排班。|目前没有符合的排班。|該当する予定はありません。|해당하는 일정이 없어요.|No matching shifts.
班底排班|班底排班|レギュラーの予定|고정 멤버 일정|Crew availability
查看排班|查看排班|出演予定の確認|일정 확인|Review availability
詢問時間|询问时间|予定を聞く|일정 묻기|Ask about availability
答應排班|答应排班|参加できる|참여 가능|I’m available
婉拒排班|婉拒排班|辞退する|거절하기|Decline
收回詢問|收回询问|依頼を取り消す|문의 취소|Cancel request
撤回排班|撤回排班|参加を取り消す|참여 철회|Withdraw availability
取消排班|取消排班|予定を取り消す|일정 취소|Cancel shift
已答應排班|已答应排班|参加可能|참여 가능 확인|Available
排班待回覆|排班待回复|予定の返答待ち|일정 답변 대기 중|Availability pending
尚未詢問|尚未询问|未確認|아직 묻지 않음|Not asked
排班已結束|排班已结束|受付終了|일정 마감|Request closed
排班已變更或已到預告時間，請重新核對。|排班已变更或已到预告时间，请重新核对。|予定が変更されたか、放送予定時刻になりました。ご確認ください。|일정이 바뀌었거나 예고된 시각이 지났어요. 다시 확인해 주세요.|Availability changed or the scheduled time has passed. Please check again.
排班最多三人，包含待回覆的詢問。|排班最多三人，包含待回复的询问。|返答待ちを含め、3人までです。|응답 대기 중인 사람을 포함해 최대 3명이에요.|Up to three partners, including pending requests.
排班只供雙方查看，不發群聊訊息，也不會加入行事曆。開播後仍要重新邀請和接受才能共同主持。|排班只供双方查看，不发群聊消息，也不会加入日历。开播后仍要重新邀请和接受才能共同主持。|予定は当事者2人だけに表示されます。グループへの投稿もカレンダー登録も行いません。共同司会には、放送開始後に改めて招待と承諾が必要です。|일정은 두 사람만 볼 수 있어요. 그룹 채팅에 전송하거나 캘린더에 추가하지 않아요. 방송 시작 후 초대를 다시 보내고 수락해야 함께 진행할 수 있어요.|Only you two see this. No group message or calendar entry is created. To co-host, send and accept a fresh invite after the show starts.
詢問這位搭檔能否一起主持。未回覆的詢問在預告時間或提早開播時失效。|询问这位搭档能否一起主持。未回复的询问在预告时间或提早开播时失效。|この方に共同司会の都合を聞きます。返事がなければ放送予定時刻か、繰り上げて放送を開始した時点で失効します。|함께 진행할 수 있는지 물어봐요. 답장이 없으면 예정된 시각이나 방송을 일찍 시작할 때 만료돼요.|Ask if this partner can co-host. Unanswered requests expire at the scheduled time or when you start early.
告訴群主你有空。開播前可以撤回。|告诉群主你有空。开播前可以撤回。|グループ主に参加できると伝えます。放送開始前なら取り消せます。|그룹장에게 참여 가능하다고 알려요. 방송 시작 전에는 철회할 수 있어요.|Tell the host you’re available. You can withdraw before the show starts.
結束這筆排班後，本場不再詢問。|结束这笔排班后，本场不再询问。|この予定を取り消すと、今回の放送では再度予定を聞けません。|일정을 마감하면 이 방송에 대해 다시 묻지 않아요.|Once closed, this request can’t be made again for this show.
班底或主持席有更新，請重新核對。|班底或主持席有更新，请重新核对。|メンバーか司会席が更新されました。再確認してください。|고정 멤버 또는 진행자 자리가 바뀌었어요. 다시 확인해 주세요.|The crew or host seat has changed. Please check again.
這個群組已有十二位固定搭檔，請先整理名單。|这个群组已有十二位固定搭档，请先整理名单。|このグループのレギュラーは上限の12人です。先にリストを整理してください。|이미 고정 멤버가 12명이에요. 먼저 명단을 정리하세요.|This group has 12 regulars. Review the list before adding another.
我的固定班底|我的固定班底|自分のレギュラー|내 고정 멤버|My radio crew
固定班底|固定班底|レギュラー|고정 멤버|Regular
我願意再搭檔|我愿意再搭档|次回も共演を希望|다음에도 함께할래요|Offer to co-host again
加入固定班底|加入固定班底|レギュラーに追加|고정 멤버로 추가|Add to regulars
移出班底|移出班底|レギュラーから外す|고정 명단에서 삭제|Remove from regulars
退出班底|退出班底|レギュラーを辞める|고정 멤버에서 나가기|Leave crew
婉拒加入|婉拒加入|追加を見送る|요청 거절|Decline request
收回意願|收回意愿|希望を取り下げる|요청 취소|Withdraw request
每場仍要重新邀請和接受。名單只供雙方查看，不會自動發訊息，也不會增加權限。|每场仍要重新邀请和接受。名单只供双方查看，不会自动发消息，也不会增加权限。|毎回招待と承諾が必要です。リストの各項目は当事者だけに表示されます。自動送信や権限の追加はありません。|매 방송마다 초대와 수락이 필요해요. 해당하는 두 사람만 볼 수 있고 메시지 자동 전송이나 추가 권한은 없어요.|Each show requires a new invitation and acceptance. Only the two of you see this entry. No automatic messages or extra privileges.
把再次搭檔的意願交給群主。對方在這次主持席結束前確認，下次邀請就會優先列出你。|把再次搭档的意愿交给群主。对方在这次主持席结束前确认，下次邀请就会优先列出你。|次回も共演したいとオーナーに伝えます。今回の司会席が有効な間に承認されると、次回から招待候補の上位に表示されます。|그룹장에게 다음에도 함께하고 싶다고 알려요. 이번 진행자 자리가 끝나기 전에 승인하면 다음 초대 목록 상단에 표시돼요.|Let the group owner know you want to co-host again. If they agree before this seat expires, you’ll appear first in future invitation lists.
雙方都能在節目單管理這筆紀錄。之後開台，這位搭檔會排在邀請名單前面。|双方都能在节目单管理这笔记录。之后开台，这位搭档会排在邀请名单前面。|双方が番組表から管理できます。次回から招待候補の上位に表示されます。|두 사람 모두 편성표에서 관리할 수 있어요. 다음부터 이 멤버가 초대 목록 상단에 표시돼요.|You can both manage this entry in the schedule. This person will appear near the top of future invitation lists.
雙方的固定名單都會移除這筆紀錄。本場已接受的主持席不變。若要停止發稿，請另外結束共同主持。|双方的固定名单都会移除这笔记录。本场已接受的主持席不变。若要停止发稿，请另外结束共同主持。|双方のリストから削除します。承諾済みの司会席は変わりません。投稿を止めるには共同司会を別途終了してください。|양쪽 명단에서 삭제해요. 이미 수락한 자리는 유지돼요. 게시를 중단하려면 공동 진행도 따로 종료하세요.|Remove this entry from both lists. An accepted seat stays active. End co-hosting separately to stop posting.
這場不再提出同一份意願。當前文字主持席不變。|这场不再提出同一份意愿。当前文字主持席不变。|この番組では再申請できません。今のテキスト司会席は変わりません。|이번 방송에서는 다시 신청할 수 없어요. 현재 글 진행자 자리는 유지돼요.|You can’t request this again during this show. The current text seat stays active.
這位搭檔願意下次再合作。|这位搭档愿意下次再合作。|次回も共演を希望しています。|다음에도 함께하고 싶어 해요.|This co-host would like to work together again.
等待群主確認意願|等待群主确认意愿|オーナーの確認待ち|그룹장 확인 대기 중|Waiting for the group owner
點書籤可跳到原來的位置，按播放才會繼續。|点书签可跳到原来的位置，按播放才会继续。|しおりで移動し、再生を押すと続きが始まります。|북마크를 누르면 그 위치로 이동해요. 재생을 눌러 계속하세요.|Tap a bookmark to jump. Press play to continue.
私人書籤|私人书签|自分のしおり|비공개 북마크|Private bookmarks
回到節目|回到节目|番組に戻る|방송으로 돌아가기|Back to replay
移除這場全部私人書籤？包含目前隱藏的書籤。|移除这场全部私人书签？包含目前隐藏的书签。|この番組のしおりを、非表示のものを含めてすべて削除しますか？|숨겨진 항목을 포함해 이 방송의 모든 북마크를 지울까요?|Remove every bookmark for this show, including hidden ones?
移除這個私人書籤？|移除这个私人书签？|このしおりを削除しますか？|이 북마크를 지울까요?|Remove this private bookmark?
只在你的帳號同步段落與配樂位置。每場最多十二個，不會通知群友。|只在你的帐号同步段落与配乐位置。每场最多十二个，不会通知群友。|場面と曲の位置は自分のアカウント内でのみ同期されます。番組ごとに12件まで。グループに通知されません。|내 계정에만 구간과 음악 위치를 동기화해요. 방송당 최대 12개이며 그룹에 알리지 않아요.|Only your account syncs these entries and music positions. Up to 12 per show. Group members get no notification.
已記住這裡|已记住这里|ここにしおりがあります|여기에 저장했어요|Already bookmarked here
本場書籤已滿，請先移除一個。|本场书签已满，请先移除一个。|この番組のしおりがいっぱいです。先に1件削除してください。|이 방송의 북마크가 가득 찼어요. 먼저 하나를 지워 주세요.|Remove a bookmark before saving another one for this show.
更新書籤到這裡|更新书签到这里|しおりをここに移す|이 위치로 변경|Move bookmark here
記住這裡|记住这里|ここにしおりを挟む|여기 저장|Bookmark here
停在文字或已播曲目時可以新增書籤。|停在文字或已播曲目时可以新增书签。|本文または放送された曲のところで、しおりを追加できます。|글이나 방송된 곡에서 북마크를 추가할 수 있어요.|Pause on a post or an aired track to save a bookmark.
這場的書籤|这场的书签|この番組のしおり|이 방송의 북마크|This show
重新讀取|重新读取|再読み込み|다시 불러오기|Reload
部分段落目前無法查看，隱藏的書籤仍占名額。|部分段落目前无法查看，隐藏的书签仍占名额。|非表示のしおりは上限に含まれます。対応する場面は現在表示できません。|현재 볼 수 없는 구간의 북마크도 한도에 포함돼요.|Some entries are unavailable. Hidden bookmarks still count.
移除|移除|削除|삭제|Remove
清空本場書籤|清空本场书签|この番組のしおりをすべて削除|이 방송의 북마크 모두 지우기|Clear bookmarks for this show
還沒有書籤。|还没有书签。|しおりはまだありません。|아직 북마크가 없어요.|No bookmarks yet.
正在同步書籤…|正在同步书签…|しおりを同期中…|북마크 동기화 중…|Syncing bookmarks…
正在讀取書籤…|正在读取书签…|しおりを読み込み中…|북마크 불러오는 중…|Loading bookmarks…
書籤已同步。|书签已同步。|しおりを同期しました。|북마크를 동기화했어요.|Bookmarks synced.
另一台裝置已更改書籤，請重新讀取後再決定。|另一台设备已更改书签，请重新读取后再决定。|別の端末でしおりが変更されました。再読み込みして確認してください。|다른 기기에서 북마크가 바뀌었어요. 다시 불러온 뒤 확인해 주세요.|Bookmarks changed on another device. Reload to review them first.
還不能確認這次變更。重試會沿用原操作編號，也可以重新讀取。|还不能确认这次变更。重试会沿用原操作编号，也可以重新读取。|更新結果を確認できません。同じ操作番号で再試行するか、再読み込みしてください。|변경 결과를 확인하지 못했어요. 같은 요청 번호로 다시 시도하거나 다시 불러오세요.|This change is unconfirmed. Retry with the same request ID or reload.
已播曲目|已播曲目|放送した曲|방송한 곡|Tracks played
全部紀錄|全部记录|すべての記録|전체 기록|All entries
主持與配樂|主持与配乐|司会と音楽|진행과 음악|Hosts and music
只聽配樂|只听配乐|音楽のみ|음악만 듣기|Music only
我的發言|我的发言|自分の発言|내 글|My contributions
開啟配樂並播放|开启配乐并播放|音楽をオンにして再生|음악을 켜고 재생|Turn on music and play
回看進度|回看进度|再生位置|재생 위치|Replay position
讀稿速度|读稿速度|字幕の速さ|자막 속도|Caption speed
找段落|找段落|場面を探す|구간 찾기|Find a moment
搜尋稿件、暱稱或曲名|搜索稿件、昵称或曲名|本文、ニックネーム、曲名を検索|대본, 별명, 곡명 검색|Search text, names or tracks
依內容篩選|按内容筛选|内容で絞り込む|내용으로 필터링|Filter by content
找不到符合的段落。|找不到符合的段落。|一致する場面はありません。|일치하는 구간이 없어요.|No matching moments.
上一頁|上一页|前のページ|이전 페이지|Previous page
下一頁|下一页|次のページ|다음 페이지|Next page
收起搜尋|收起搜索|検索を閉じる|검색 닫기|Close search
只播當時聽得到的部分。切換或拖動後按播放。|只播当时听得到的部分。切换或拖动后按播放。|放送された部分だけを再生します。切り替えや移動の後に再生を押してください。|실제로 방송된 부분만 들려요. 전환하거나 이동한 뒤 재생을 눌러 주세요.|Only aired portions are included. Press play after switching or seeking.
略過空白時間。調整讀稿速度不會改變配樂速度。|略过空白时间。调整读稿速度不会改变配乐速度。|空白を飛ばします。字幕の速さを変えても音楽の速さは変わりません。|공백을 건너뛰어요. 자막 속도는 음악 속도에 영향을 주지 않아요.|Idle gaps are skipped. Caption speed does not change the music.
選擇 .fm.json，可播一段字幕與配樂，或只排入多首配樂。|选择 .fm.json，可播一段字幕与配乐，或只排入多首配乐。|.fm.jsonから字幕付きの1パートを放送するか、音楽だけをまとめて追加します。|.fm.json에서 자막과 음악 한 부분을 방송하거나 여러 곡만 대기 목록에 넣으세요.|Choose a .fm.json to air one part with its caption and music, or queue just the music from several parts.
批次排歌|批次排歌|まとめて選曲|한 번에 선곡|Queue from a file
從這份節目選配樂|从这份节目选配乐|この番組から曲を選ぶ|이 프로그램에서 곡 선택|Choose music from this show
只列出有配樂的段落。按原順序加入待播，可保留重複曲目。|只列出有配乐的段落。按原顺序加入待播，可保留重复曲目。|音楽のあるパートだけを表示。重複を含め、元の順序で追加します。|음악이 있는 부분만 보여요. 같은 곡도 원래 순서대로 넣을 수 있어요.|Only parts with music appear. Tracks are added in their original order, including repeats.
請選擇至少一首，總數不能超過剩餘位置。|请选择至少一首，总数不能超过剩余位置。|空き枠の範囲で1曲以上選んでください。|남은 자리 안에서 한 곡 이상 선택하세요.|Choose at least one track, up to the number of available slots.
核對曲單|核对曲单|曲順を確認|곡 목록 확인|Review tracks
按下確認後，群友會看到以下曲目。檔名、標題和字幕不會傳到群組。|按下确认后，群友会看到以下曲目。文件名、标题和字幕不会传到群组。|確定すると次の曲がグループに表示されます。ファイル名、タイトルや字幕は送りません。|확인하면 그룹에 아래 곡이 보여요. 파일 이름, 제목과 자막은 보내지 않아요.|After confirmation, the group will see these tracks. The file name, show title and captions stay private.
只加到隊尾，不會插播或開始播放。|只加到队尾，不会插播或开始播放。|末尾に追加するだけです。割り込みや自動再生はしません。|맨 뒤에만 추가해요. 재생을 시작하거나 끊지 않아요.|Adds to the end without starting or interrupting playback.
確認加入待播|确认加入待播|キューへの追加を確定|대기 목록에 추가 확인|Confirm and queue
已加入待播清單。|已加入待播清单。|キューに追加しました。|대기 목록에 추가했어요.|Added to the queue.
另存私人歌單|另存私人歌单|自分のプレイリストに保存|개인 재생 목록으로 저장|Save a private playlist
歌單名稱|歌单名称|プレイリスト名|재생 목록 이름|Playlist name
請改用其他名稱，最多 48 字，不含斜線。|请改用其他名称，最多 48 字，不含斜线。|スラッシュを含まない48文字以内の別の名前を入力してください。|슬래시 없이 48자 이내로 다른 이름을 입력하세요.|Choose a different name of up to 48 characters, without slashes.
只存這幾首配樂和你取的名字，不會附上節目或群友資料。|只存这几首配乐和你取的名字，不会附上节目或群友资料。|この曲と入力した名前だけを保存します。番組やメンバーの情報は含めません。|곡과 직접 정한 이름만 저장해요. 방송이나 그룹 멤버 정보는 포함하지 않아요.|Only these tracks and the name you enter are saved. No show or group member data.
存入虛擬檔案後，可在自編節目匯入 .fm.json。|存入虚拟文件后，可在自编节目导入 .fm.json。|仮想ファイルに保存し、自作番組に .fm.json を読み込めます。|가상 파일에 저장한 뒤 직접 만든 방송에서 .fm.json을 불러올 수 있어요.|Save in Virtual Files and import the .fm.json in the show editor.
無法另存。請檢查儲存空間與檔名，或改名另存。|无法另存。请检查存储空间和文件名，或改名另存。|保存できません。空き容量と名前を確認するか、別の名前を試してください。|저장할 수 없어요. 공간과 파일 이름을 확인하거나 이름을 바꿔 보세요.|Could not save. Check space and the file name, or try a different name.
請核對曲名，建議在稿中提到一次。|请核对曲名，建议在稿中提到一次。|曲名を確認してください。紹介には一度だけ入れるのがおすすめです。|곡명을 확인하세요. 소개에는 한 번만 넣는 것이 좋아요.|Check the track title. Try mentioning it once.
串場稍長，建議精簡為一兩句。|串场稍长，建议精简为一两句。|少し長いので一、二文にまとめてみてください。|소개가 조금 길어요. 한두 문장으로 줄여 보세요.|This intro is long. Try one or two sentences.
署名會自動加上，可以刪除稿首的角色名。|署名会自动加上，可以删除稿首的角色名。|名前は自動で表示されます。冒頭の役名は削除できます。|이름은 자동으로 표시돼요. 문장 앞의 캐릭터 이름은 지워도 돼요.|The character is credited automatically. You can remove their name at the start.
角色串場|角色串场|キャラクターの曲紹介|캐릭터 곡 소개|Character intro
用這首寫串場|用这首写串场|この曲の紹介を書く|이 곡 소개 쓰기|Write an intro
只帶入這首歌的曲名和曲風。名單、投票與現場留言都不會帶入。|只带入这首歌的曲名和曲风。名单、投票与现场留言都不会带入。|曲名と曲調だけを使います。メンバー、投票やコメントは含めません。|곡명과 곡 분위기만 가져와요. 참여자, 투표와 실시간 댓글은 포함하지 않아요.|Only the track title and musical description are carried over. No member lists, votes or live comments.
選一位角色替這首歌寫一段介紹。稍後可以檢查內容和模型，再決定要不要生成。|选一位角色替这首歌写一段介绍。稍后可以检查内容和模型，再决定要不要生成。|この曲を紹介するキャラクターを選んでください。生成する前に内容とモデルを確認できます。|이 곡을 소개할 캐릭터를 고르세요. 생성 전 내용과 모델을 확인할 수 있어요.|Pick a character to introduce the song. Review the material and model before you decide to generate.
補充主題（選填）|补充主题（选填）|テーマを追加（任意）|주제 추가 (선택)|Extra theme (optional)
柔和小調，音符像細雨|柔和小调，音符像细雨|小雨のような柔らかい短調|가랑비 같은 부드러운 단조|Soft minor notes like fine rain
明亮短音與拍點|明亮短音与拍点|明るい短音と拍のきざみ|밝고 짧은 음과 박자|Short, bright notes and a marked beat
緩慢浮起的小調和弦|缓慢浮起的小调和弦|ゆっくり浮かぶ短調の和音|천천히 떠오르는 단조 화음|Minor chords rising slowly
輕快的搖擺節奏|轻快的摇摆节奏|軽やかなスウィング|경쾌한 스윙 리듬|A light swinging rhythm
搖擺的小調與脈動|摇摆的小调与脉动|短調のスウィングと鼓動|스윙하는 단조와 맥박|A pulsing minor swing
音色緩慢展開|音色缓慢展开|徐々に広がる音色|천천히 펼쳐지는 음색|Tones unfolding slowly
圓潤的循環琶音|圆润的循环琶音|丸い音のアルペジオの繰り返し|둥근 음색의 반복 아르페지오|Warm, repeating arpeggios
清脆的跳進音型|清脆的跳进音型|くっきりした跳躍の旋律|맑게 도약하는 선율|Crisp melodic leaps
一高一低的短音|一高一低的短音|高低交互の短い音|높고 낮은 짧은 음의 교차|Short notes alternating high and low
試聽 8 秒|试听 8 秒|8秒試聴|8초 미리 듣기|Preview 8s
停止試聽|停止试听|試聴を停止|미리 듣기 중지|Stop preview
只有你聽得到試聽片段。結束後，已開啟的配樂會接回現場進度。|只有你听得到试听片段。结束后，已开启的配乐会接回现场进度。|試聴は自分だけに聞こえます。音楽をオンにしていた場合は試聴後にライブの位置に戻ります。|미리 듣기는 나에게만 들려요. 배경 음악이 켜져 있었다면 미리 듣기가 끝나면 실시간 재생 위치로 돌아가요.|Only you hear the preview. If music was on, it returns to the live position afterward.
配樂音量為零。請先回到現場調高配樂音量。|配乐音量为零。请先回到现场调高配乐音量。|音楽の音量がゼロです。ライブに戻って音量を上げてください。|배경 음악의 볼륨이 0이에요. 방송으로 돌아가 볼륨을 높여 주세요.|Music volume is zero. Go back to the live show to raise it first.
聽眾選歌|听众选歌|リスナー投票|청취자 선곡|Listener poll
發起選歌|发起选歌|曲を募る|투표 만들기|Create poll
查看選歌|查看选歌|投票を見る|투표 보기|View poll
管理選歌|管理选歌|投票を管理|투표 관리|Manage poll
投票中|投票中|投票受付中|투표 중|Voting open
已收票|已收票|投票終了|투표 마감|Poll closed
本輪已採用|本轮已采用|今回の採用曲|이번 선정곡|Selected this round
查看結果|查看结果|結果を見る|결과 보기|View results
再開一輪|再开一轮|次の投票|새 투표|Another round
我的選擇|我的选择|自分の選択|내 선택|My pick
已選|已选|選択中|선택함|Selected
從九首原創曲選二至四首。|从九首原创曲选二至四首。|オリジナル曲9曲から2〜4曲を選んでください。|아홉 곡 중 두 곡에서 네 곡을 골라 주세요.|Choose two to four of the nine original tracks.
已選這首。想改票請選別首。|已选这首。想改票请选择别首。|この曲に投票済みです。変更するには別の曲を選んでください。|이미 투표한 곡입니다. 변경하려면 다른 곡을 선택하세요.|You already picked this track. Choose another to change your vote.
開始新一輪會取代上輪結果，保留待播清單。|开始新一轮会取代上轮结果，保留待播清单。|次の投票を始めると前の結果が消えます。再生待ちの曲は残ります。|새로 시작하면 이전 결과가 사라집니다. 대기 목록은 유지됩니다.|Starting another round replaces these results and keeps the queue.
每位聽眾一票，可改選或撤回。收票時只計入仍有權參加、未被禁言的聽眾。|每位听众一票，可改选或撤回。收票时只计入仍有权参加、未被禁言的听众。|1人1票。変更、取り消しができます。締め切り時に参加資格があり、発言を制限されていない人の票だけを数えます。|청취자 한 명당 한 표이며 변경하거나 철회할 수 있어요. 마감 시 참여 권한이 있고 발언이 제한되지 않은 청취자의 표만 집계해요.|One vote per listener. You can change or withdraw it. Only eligible, unmuted listeners count when the poll closes.
收票後只顯示各曲票數。人數少時，其他人仍可能猜出你的選擇。|收票后只显示各曲票数。人数少时，其他人仍可能猜出你的选择。|締め切り後は曲別の票数のみ表示します。少人数だと誰がどの曲に投票したか推測できることがあります。|마감 후에는 곡별 득표수만 공개해요. 소규모 그룹에서는 다른 사람이 내 선택을 짐작할 수 있어요.|Only totals per track are shown after voting. In a small group, others might still guess your choice.
主持人不能投票。收票後可將一首最高票曲目加入待播。|主持人不能投票。收票后可将一首最高票曲目加入待播。|主催者は投票できません。締め切り後、最多得票の曲を1曲だけキューに追加できます。|진행자는 투표할 수 없어요. 마감 후 최다 득표곡 하나를 대기 목록에 추가할 수 있어요.|Hosts cannot vote. After closing you can queue one winning track.
開始投票|开始投票|投票受付を開始|투표 시작|Open voting
選一首，確認後送出。|选一首，确认后送出。|1曲選んで確定してください。|한 곡을 선택하고 확인해 주세요.|Choose one track, then confirm.
確認投票|确认投票|投票を確定|투표 확정|Confirm vote
確認改票|确认改票|変更を確定|변경 확정|Confirm change
撤回我的票|撤回我的票|投票を取り消す|내 투표 철회|Withdraw my vote
收票並公布|收票并公布|締め切って発表|마감하고 공개|Close and publish
現在收票並公布各曲票數？收票後不能再改票或撤回。|现在收票并公布各曲票数？收票后不能再改票或撤回。|締め切って曲別の票数を発表しますか？以降は票の変更や取り消しはできません。|지금 마감하고 곡별 득표수를 공개할까요? 마감 후에는 투표 변경이나 철회가 불가능해요.|Close now and show vote totals? Nobody can change or withdraw their vote after closing.
取消本輪|取消本轮|今回の投票を中止|이번 투표 취소|Cancel round
取消後將清除本輪投票，群友看不到票數。|取消后将清除本轮投票，群友看不到票数。|中止すると今回の票が削除され、票数は公開されません。|취소하면 이번 투표 내역이 지워지고 득표수는 공개되지 않아요.|This clears all ballots for the round. Vote totals will stay private.
本輪已達改票上限。|本轮已达改票上限。|今回の投票変更回数は上限に達しました。|이번 투표 변경 횟수를 모두 썼어요.|Vote change limit reached for this round.
本輪沒有有效票。|本轮没有有效票。|有効な票はありません。|이번 투표에 유효표가 없어요.|No valid votes this round.
最高票並列，由主持人擇一加入待播。|最高票并列，由主持人择一加入待播。|同票です。主催者が最多得票の曲から1曲を選べます。|공동 1위입니다. 진행자가 한 곡을 골라 대기 목록에 추가할 수 있어요.|The host can queue one of the tied winners.
最高票|最高票|最多得票|최다 득표|Top pick
票數|票数|得票数|득표수|Votes
只加到隊尾，不會中斷正在播放的曲目。每輪可採用一次。|只加到队尾，不会中断正在播放的曲目。每轮可采用一次。|再生中の曲はそのまま、キューの最後に追加します。各回1回限りです。|재생 중인 곡을 멈추지 않고 대기 목록 끝에 추가합니다. 한 번만 가능해요.|Add to the end of the queue once per round. The current track keeps playing.
自編節目|自编节目|自作番組|내가 만든 방송|My scripts
讀不到虛擬檔案，請重新開啟。|读不到虚拟文件，请重新打开。|仮想ファイルを開き直してください。|가상 파일을 다시 열어 주세요.|Cannot read virtual files. Open them again.
請先用自編節目核對格式，填好標題與所有段落。|请先用自编节目核对格式，填好标题与所有段落。|自作番組で形式、タイトルと全パートを確認してください。|내가 만든 방송에서 형식과 제목, 모든 부분을 확인하세요.|Check the format, title and every part in the radio editor.
選擇虛擬檔案裡的 .fm.json。核對後一次只播一段。|选择虚拟文件里的 .fm.json。核对后一次只播一段。|仮想ファイルから .fm.json を選び、確認したパートだけを放送します。|가상 파일에서 .fm.json을 선택하고 확인한 부분만 방송하세요.|Choose a .fm.json from virtual files. Review and air one part at a time.
這一頁沒有節目稿。在 ANGEL.NET 的自編節目裡另存到虛擬檔案，再回來選取。|这一页没有节目稿。在 ANGEL.NET 的自编节目里另存到虚拟文件，再回来选取。|このページには台本がありません。ANGEL.NET の自作番組から仮想ファイルに保存してください。|이 페이지에는 대본이 없습니다. ANGEL.NET 방송 편집기에서 가상 파일로 저장한 뒤 선택하세요.|No scripts on this page. Save one to virtual files in the ANGEL.NET radio editor first.
選擇要核對的段落。標記只代表這次已收到播出確認。|选择要核对的段落。标记只代表本次已收到播出确认。|パートを選んで確認してください。印は今回確認できた放送分のみです。|검토할 부분을 선택하세요. 표시는 이번에 방송 확인을 받은 부분에만 나타납니다.|Choose a part to review. Marks only show broadcasts confirmed in this session.
純字幕|纯字幕|字幕のみ|자막만|Captions only
純音樂|纯音乐|音楽のみ|음악만|Music only
已播出|已播出|放送済み|방송됨|Aired
群組與節目|群组与节目|グループと番組|그룹과 방송|Group and show
這一段已播過，再確認會重播。|这一段已播过，再确认会重播。|放送済みです。確認するともう一度放送されます。|이미 방송했습니다. 확인하면 다시 방송됩니다.|Already aired. Confirm to air it again.
兩秒後開始配樂，會取代目前這首。待播清單保留。|两秒后开始配乐，会取代当前这首。待播清单保留。|2秒後に曲が切り替わります。待ちリストは残ります。|2초 뒤 현재 곡을 바꿉니다. 대기 목록은 유지됩니다.|Music starts in two seconds and replaces the current track. The queue stays intact.
只發布這一段，群組可收聽與回看。請確認沒有私人內容。|只发布这一段，群组可收听与回看。请确认没有私人内容。|このパートだけを公開します。グループ内で再生・見返しができるため、個人情報がないか確認してください。|이 부분만 공개합니다. 그룹에서 다시 볼 수 있으니 개인 정보가 없는지 확인하세요.|Only this part goes live. The group can replay it. Check for private details before airing.
確認播出這段|确认播出这段|このパートを放送|이 부분 방송하기|Confirm and air
雨巷散步|雨巷散步|雨の小道|비 오는 골목길|Rainy Lane
第一班晨車|第一班晨车|朝の始発|아침 첫차|First Train
潮池倒影|潮池倒影|潮だまりの影|조수 웅덩이의 풍경|Tide Pool Reflections
風箏越過山|风筝越过山|山を越える凧|산을 넘는 연|Kite over the Hills
午夜留聲機|午夜留声机|真夜中の蓄音機|한밤의 축음기|Midnight Gramophone
植物睡前|植物睡前|草木が眠る前に|풀잎이 잠들기 전|Before the Garden Sleeps
待播已滿，請先移除或播放一首。|待播已满，请先移除或播放一首。|予約がいっぱいです。1曲再生するか、予約から外してください。|대기 목록이 가득 찼어요. 한 곡을 빼거나 재생하세요.|Queue full. Remove or play a track first.
下一首|下一首|次の曲|다음 곡|Up next
待播清單是空的|待播清单是空的|予約はありません|대기 중인 곡이 없어요|No tracks in the queue
待播清單|待播清单|再生待ち|재생 대기 목록|Queue
倒數時已取消|倒计时时已取消|開始前にキャンセル|시작 전에 취소됨|Cancelled before playback
排在下一首|排在下一首|次に予約|다음으로 예약|Play next
加入待播|加入待播|最後に追加|맨 뒤에 추가|Add to queue
九首原創曲，每首 48 秒。開啟配樂就能跟大家一起聽。|九首原创曲，每首 48 秒。开启配乐就能跟大家一起听。|オリジナル曲は全9曲、各48秒です。音楽をオンにすると現在の位置から聴けます。|각 48초 길이의 오리지널 곡 아홉 곡이에요. 음악을 켜면 현재 재생 위치부터 들을 수 있어요.|Nine original tracks, 48 seconds each. Turn on music to join at the current position.
群友會看到點歌和附言。主持人採用後，待播只留曲名，撤回留言不會取消已排入的歌。|群友会看到点歌和附言。主持人采用后，待播只留歌名，撤回留言不会取消已排入的歌。|リクエストと一言はグループに表示されます。予約には曲名だけが残り、投稿を取り消しても予約した曲は残ります。|그룹에 신청곡과 메시지가 보여요. 진행자가 고른 곡은 제목만 목록에 남고 메시지를 지워도 취소되지 않아요.|Your group sees the request and note. Only the track goes into the queue. Withdrawing the note won’t remove a queued track.
每次調整都會同步到本場。停止或跳過會結束目前這首，保留其他待播曲目。|每次调整都会同步到本场。停止或跳过会结束当前这首，保留其他待播曲目。|この番組の全員に変更が反映されます。停止やスキップで今の曲が終わり、残りの予約は残ります。|변경 사항은 이 방송에 동기화돼요. 정지하거나 건너뛰면 지금 곡은 끝나고 남은 목록은 유지돼요.|Changes apply to everyone in this show. Stopping or skipping ends the current track and keeps the rest of the queue.
跳到下一首|跳到下一首|次の曲へ|다음 곡으로|Skip track
開始連播|开始连播|連続再生|연속 재생|Start queue
選曲|选曲|選曲|곡 고르기|Pick tracks
往前移|往前移|上へ|위로|Move up
往後移|往后移|下へ|아래로|Move down
移出待播|移出待播|予約から外す|목록에서 빼기|Remove from queue
多人文字主持|多人文字主持|テキスト共同司会チーム|여럿이 함께하는 글 진행|Text panel
邀請多人主持|邀请多人主持|共同司会チームに招待|여러 명을 진행자로 초대|Invite to panel
多人主持最多三位搭檔，接受後才會顯示姓名。其他搭檔可能稍後加入，每個人只能編寫自己的稿件。|多人主持最多三位搭档，接受后才会显示姓名。其他搭档可能稍后加入，每个人只能编写自己的稿件。|共同司会は最大3名。承諾後に名前が表示されます。他の人が後から加わることもあります。各自が編集できるのは自分の原稿だけです。|공동 진행자는 최대 세 명이며 수락 후에만 이름이 표시됩니다. 나중에 다른 진행자가 합류할 수 있으며 각자 자신의 원고만 쓸 수 있습니다.|Up to three co-hosts can join. Names appear after acceptance. Others may join later. Each person can edit only their own script.
請選雙方都開放訊息與邀請的同群好友。每場最多邀請八人，每人一次。等待回覆時也會保留一席。|请选择双方都开放消息与邀请的同群好友。每场最多邀请八人，每人一次。等待回复时也会保留一席。|同じグループの友だちで、お互いにメッセージと招待を許可している人を選びます。1番組につき8名まで、各1回です。返事を待つ間も席を確保します。|서로 메시지와 초대를 허용한 같은 그룹 친구를 고르세요. 방송마다 여덟 명까지 한 번씩 초대할 수 있고, 답을 기다리는 동안에도 자리는 유지됩니다.|Choose a group friend. Both of you must allow messages and invites. You can invite up to eight people per show, once each. A pending invite reserves a seat.
請核對共同主持邀請、好友關係及雙方的訊息與邀請設定。|请核对共同主持邀请、好友关系及双方的消息与邀请设置。|招待、フレンド関係と双方のメッセージ・招待設定を確認してください。|공동 진행 초대와 친구 관계, 양쪽의 메시지 및 초대 설정을 확인하세요.|Check the invitation, friendship and both parties’ message and invitation settings.
請移除敏感資訊或不適合分享的內容。|请移除敏感信息或不适合分享的内容。|機密情報や共有に適さない内容を削除してください。|민감한 정보나 공유하기 부적절한 내용을 지우세요.|Remove sensitive or unsuitable content.
搭檔可用自己的名義發布文字與 AI 角色稿，群友可以回看。控場及語音權限不變。|搭档可以自己的名义发布文字与 AI 角色稿，群友可以回看。控场及语音权限不变。|共同司会者は自分の名前で文章とAIキャラクターの原稿を投稿できます。メンバーは再読できます。管理と音声の権限は変わりません。|공동 진행자는 본인 이름으로 글과 AI 캐릭터 대본을 게시할 수 있고 멤버는 다시 볼 수 있어요. 관리 및 음성 권한은 바뀌지 않아요.|Co-hosts can post text and AI character scripts under their own name. Members can read them later. Moderation and voice permissions stay the same.
邀請有效 10 分鐘。接受後最長 45 分鐘，雙方都能停止。已送出的內容可個別撤回。|邀请有效 10 分钟。接受后最长 45 分钟，双方都能停止。已发送的内容可单独撤回。|招待は10分間有効です。承認後は最長45分間で、どちらからも終了できます。投稿は個別に撤回できます。|초대는 10분간 유효해요. 수락 후 최대 45분 동안 진행하며 양쪽 모두 종료할 수 있어요. 게시물은 개별적으로 철회할 수 있어요.|Invitations last 10 minutes. Co-hosting lasts up to 45 minutes. Either person can stop. Posts can be withdrawn individually.
結束共同主持|结束共同主持|共同司会を終了|공동 진행 종료|End co-hosting
收回邀請|收回邀请|招待を取り消す|초대 취소|Withdraw invitation
婉拒邀請|拒绝邀请|招待を辞退|초대 거절|Decline invitation
停止後無法繼續發主持稿。這場不會再邀請同一人，已送出的內容仍會保留。|停止后无法继续发主持稿。本场不会再邀请同一人，已发送的内容仍会保留。|終了すると共同司会者の投稿ができなくなります。今回の番組で再招待はできません。投稿済みの内容は残ります。|종료하면 공동 진행 글을 올릴 수 없어요. 이 방송에서는 다시 초대할 수 없어요. 기존 게시물은 남아요.|This ends permission to post as co-host. The same person can’t be invited again this show. Existing posts stay available.
請選雙方都開放訊息與邀請的同群好友。每場最多邀請八人，每人一次，同時一位。|请选择双方都开放消息与邀请的同群好友。每场最多邀请八人，每人一次，同时一位。|同じグループで双方がメッセージと招待を許可したフレンドを選んでください。各番組で計8人まで、各人1回、同時に1人です。|같은 그룹에서 양쪽 모두 메시지와 초대를 허용한 친구를 선택하세요. 방송당 최대 8명, 한 사람당 한 번, 한 번에 한 명만 초대할 수 있어요.|Choose a group friend with messages and invitations enabled both ways. Up to eight invitations per show, once per person, one at a time.
成員識別碼|成员标识|メンバー識別番号|멤버 식별 코드|Member ID ending
邀請共同主持|邀请共同主持|共同司会に招待|공동 진행 초대|Invite co-host
共同主持開發中，等待伺服器更新。|共同主持开发中，等待服务器更新。|共同司会は開発中です。サーバー更新をお待ちください。|공동 진행은 개발 중이에요. 서버 업데이트를 기다려 주세요.|Co-hosting is in development, awaiting a server update.
本場已沒有可邀請的搭檔。|本场已没有可邀请的搭档。|この番組で招待できる人はいません。|이 방송에 초대할 수 있는 사람이 없어요.|No more co-hosts can be invited to this show.
文字共同主持|文字共同主持|テキスト共同司会|텍스트 공동 진행|Text co-host
等待對方接受|等待对方接受|承認待ち|수락 대기 중|Waiting for acceptance
邀請你共同主持|邀请你共同主持|共同司会への招待|공동 진행 초대장|You’re invited to co-host
有效至|有效至|有効期限|만료 시각|Until
接受邀請|接受邀请|招待を承認|초대 수락|Accept invitation
共同主持 · AI 角色|共同主持 · AI 角色|共同司会 · AIキャラ|공동 진행 · AI 캐릭터|Co-host · AI character
確認邀請|确认邀请|招待を確定|초대 확인|Confirm invitation
這次僅使用中繼，無法使用時不直連|这次仅使用中继，无法使用时不直连|今回は中継のみを使用し、利用不可でも直接接続しない|이번에는 중계만 사용하고 연결할 수 없어도 직접 연결하지 않기|Use relay only this time. Never fall back to direct.
預設允許直連，對方可能得知你的網路位址。使用中繼時，服務商會看見你的網路位址。|默认允许直连，对方可能得知你的网络地址。使用中继时，服务商会看见你的网络地址。|標準では直接接続が許可され、相手にネットワークアドレスが伝わる場合があります。中継時には中継業者に伝わります。|기본 설정에서는 직접 연결을 허용해 상대에게 네트워크 주소가 보일 수 있습니다. 중계를 쓰면 중계 서비스에 주소가 보입니다.|Direct connections are allowed by default and may reveal your network address to peers. When using a relay, the provider sees your address.
中繼目前無法使用，請稍後再試。|中继目前无法使用，请稍后再试。|中継を利用できません。しばらくしてからお試しください。|현재 중계를 사용할 수 없습니다. 잠시 후 다시 시도하세요.|Relay unavailable. Try again later.
通話授權已失效，請重新加入。|通话授权已失效，请重新加入。|通話の許可が切れました。参加し直してください。|통화 권한이 만료되었습니다. 다시 참여하세요.|Call permission expired. Please rejoin.
已連線 · 中繼|已连线 · 中继|接続済み · 中継|연결됨 · 중계|Connected · Relay
已連線 · 直連|已连线 · 直连|接続済み · 直接|연결됨 · 직접|Connected · Direct
僅使用中繼|仅使用中继|中継のみ|중계만|Relay only
公開展演|公开展演|公開公演|공개 공연|Public theatre
關閉|关闭|閉じる|닫기|Close
確認|确认|確認|확인|Confirm
取消|取消|キャンセル|취소|Cancel
處理中…|处理中…|処理中…|처리 중…|Working…
停止重試|停止重试|再試行をやめる|재시도 중지|Stop retrying
檢舉|检举|通報|신고|Report
帳號已切換或登入失效，請重新開啟。|账号已切换或登录失效，请重新开启。|アカウントが変わったかログインが切れました。開き直してください。|계정이 변경되었거나 로그인이 만료되었습니다. 다시 여세요.|Account changed or session expired. Reopen this page.
連線中斷，請檢查網路並重試。|连线中断，请检查网络并重试。|接続が切れました。通信状態を確認して再試行してください。|연결이 끊겼습니다. 네트워크를 확인하고 다시 시도하세요.|Connection lost. Check your network and try again.
上一次操作尚未確認，請先重試。|上一次操作尚未确认，请先重试。|直前の操作が未確認です。先に再試行してください。|이전 작업이 확인되지 않았습니다. 먼저 다시 시도하세요.|Your last action is unconfirmed. Retry it first.
帳號保護已限制即時通話。|账号保护已限制即时通话。|アカウント保護により通話が制限されています。|계정 보호로 실시간 통화가 제한됩니다.|Live calls are restricted by account protection.
語音已中斷，請重新加入。|语音已中断，请重新加入。|音声が切れました。参加し直してください。|음성 연결이 끊겼습니다. 다시 참여하세요.|Voice disconnected. Please rejoin.
對方已離開語音。|对方已离开语音。|相手はボイスルームを退出しました。|상대가 음성방을 떠났습니다.|The other member left voice.
僅限主持人|仅限主持人|GM のみ|진행자 전용|GM only
請核對操作內容、格式與長度。|请核对操作内容、格式与长度。|操作内容、形式と長さを確認してください。|작업 내용, 형식과 길이를 확인하세요.|Check the action, format and length.
操作編號已使用，請檢查紀錄。|操作编号已使用，请检查纪录。|操作 ID は使用済みです。記録を確認してください。|이미 사용한 작업 번호입니다. 기록을 확인하세요.|Action ID already used. Check your log.
無法取得麥克風，請檢查裝置與權限。|无法取得麦克风，请检查设备与权限。|マイクを使えません。機器と権限を確認してください。|마이크를 사용할 수 없습니다. 장치와 권한을 확인하세요.|Microphone unavailable. Check your device and permissions.
此環境無法使用語音，請使用支援 WebRTC 的安全連線。|此环境无法使用语音，请使用支援 WebRTC 的安全连线。|音声には WebRTC 対応の安全な接続が必要です。|음성은 WebRTC를 지원하는 보안 연결이 필요합니다.|Voice requires a secure connection and WebRTC support.
已有同名檔案，請換個名稱。|已有同名文件，请换个名称。|同名のファイルがあります。名前を変えてください。|같은 이름의 파일이 있습니다. 다른 이름을 사용하세요.|This file name is taken. Choose another.
虛擬檔案空間不足。|虚拟文件空间不足。|仮想ファイルの空き容量が足りません。|가상 파일에 남은 공간이 부족합니다.|Not enough space in Files.
請檢查必填欄位。|请检查必填栏位。|必須項目を確認してください。|필수 항목을 확인하세요.|Check the required fields.
請先在餘溫設定可使用的 AI 模型。|请先在余温设置可使用的 AI 模型。|先に WARMTH で利用可能な AI モデルを設定してください。|먼저 WARMTH에서 사용할 AI 모델을 설정하세요.|Set up an available AI model in WARMTH first.
角色資料已變動，請重新選角。|角色资料已变动，请重新选角。|キャラが変更されました。選び直してください。|캐릭터 정보가 변경되었습니다. 다시 선택하세요.|Character details changed. Choose the actor again.
沒有取得完整的演出，未發送。|没有取得完整的演出，未发送。|演技が完了しなかったため送信していません。|연기가 완료되지 않아 전송하지 않았습니다.|The draft was incomplete. Nothing was sent.
返回|返回|戻る|뒤로|Back
重新整理|重新整理|更新|새로 고침|Refresh
重試|重试|再試行|다시 시도|Retry
主持人|主持人|進行役|진행자|GM
正在加入…|正在加入…|参加中…|참여 중…|Joining…
已靜音|已静音|ミュート中|음소거됨|Muted
麥克風開啟中|麦克风开启中|マイク使用中|마이크 사용 중|Microphone on
離開語音|离开语音|音声から退出|음성 나가기|Leave voice
找不到語音路徑，請切換網路後重新加入。|找不到语音路径，请切换网络后重新加入。|音声の経路が見つかりません。ネットワークを変えて再参加してください。|음성 경로를 찾지 못했습니다. 네트워크를 바꾸고 다시 입장하세요.|No audio path found. Switch networks and rejoin.
無法連線，請重新加入|无法连线，请重新加入|接続できません。参加し直してください|연결 실패. 다시 입장하세요|Cannot connect. Please rejoin
等待播放|等待播放|再生待ち|재생 대기|Waiting to play
已連線|已连线|接続済み|연결됨|Connected
播放語音|播放语音|音声を再生|음성 재생|Play audio
取消靜音|取消静音|ミュート解除|음소거 해제|Unmute
靜音|静音|ミュート|음소거|Mute
婉拒|婉拒|断る|거절|Decline
角色|角色|役|역할|Role
下一步|下一步|次へ|다음|Continue
檢舉原因|检举原因|通報理由|신고 사유|Reason for report
正在讀取節目單…|正在读取节目单…|番組表を読み込み中…|편성표를 불러오는 중…|Loading the schedule…
伺服器可能已完成操作。清除重試資料不會撤回已送出的內容。|服务器可能已完成操作。清除重试资料不会撤回已送出的内容。|すでに処理された可能性があります。再試行をやめても送信済みの内容は取り消されません。|이미 처리되었을 수 있습니다. 재시도 정보를 지워도 전송은 취소되지 않습니다.|The server may have processed this. Clearing the retry will not undo a sent message.
加入發言|加入发言|マイクで参加|발언 참여|Join as a speaker
只聽語音|只听语音|聴くだけ|듣기 전용|Listen only
確認後會請求麥克風，聲音會傳給已連線的群友。|确认后会请求麦克风，声音会传给已连线的群友。|確認後にマイクの許可を求めます。接続中のメンバーに声が届きます。|확인하면 마이크 권한을 요청합니다. 연결된 멤버가 내 목소리를 듣습니다.|After confirmation, the app will request microphone access. Connected members can hear you.
你只會接收聲音，不要求麥克風。最多八位聽眾。|你只会接收声音，不要求麦克风。最多八位听众。|音声の受信のみで、マイクは不要です。リスナーは最大8人です。|듣기만 하며 마이크 권한은 요청하지 않습니다. 청취자는 최대 8명입니다.|Receive audio without a microphone request. Up to eight listeners.
採用裝置直連，對方可能得知你的網路位址。請只和信任的群友連線。|采用设备直连，对方可能得知你的网络地址。请只和信任的群友连线。|端末間で直接接続するため、相手にネットワークアドレスが伝わる可能性があります。信頼できる仲間とだけ接続してください。|기기 간 직접 연결로 네트워크 주소가 상대에게 알려질 수 있습니다. 신뢰하는 멤버와만 연결하세요.|A direct connection can reveal your network address to peers. Only connect with trusted members.
目前未保證跨網路連線。切到背景或權限變動時會停止。|目前未保证跨网络连线。切到背景或权限变动时会停止。|異なるネットワーク間では接続できない場合があります。バックグラウンドや権限変更時に停止します。|다른 네트워크 간 연결은 실패할 수 있습니다. 화면을 나가거나 권한이 바뀌면 중단됩니다.|Some networks may not connect. Audio stops in the background or when permissions change.
確認開麥|确认开麦|マイクをオン|마이크 켜기|Enable microphone
確認收聽|确认收听|聴き始める|듣기 시작|Start listening
加入行事曆|加入行事历|カレンダーに追加|캘린더에 추가|Add to calendar
我的待辦名稱|我的待办名称|タスク名|할 일 이름|My task name
會在你的工作空間建立一份待辦，沿用待辦分享及備份設定。節目後續的變動不會改寫這份副本。|会在你的工作空间建立一份待办，沿用待办分享及备份设置。节目后续的变动不会改写这份副本。|ワークスペースにタスクを作成します。共有とバックアップの設定が適用されます。番組が変更されてもコピーは更新されません。|작업 공간에 할 일을 추가합니다. 기존 공유 및 백업 설정이 적용되며, 이후 방송 변경은 반영되지 않습니다.|Create a workspace task using your current sharing and backup settings. Program changes will not update this copy.
準備中…|准备中…|準備中…|준비 중…|Preparing…
讀取節目紀錄…|读取节目纪录…|番組の記録を読み込み中…|방송 기록 불러오는 중…|Reading the program log…
已讀取|已读取|読み込んだ件数|불러온 항목|Entries read
節目回看|节目回看|番組を振り返る|방송 다시 보기|Replay program
存入虛擬檔案|存入虚拟文件|仮想ファイルに保存|가상 파일에 저장|Save in Files
檔名|档名|ファイル名|파일 이름|File name
只會複製節目標題、時間、主持稿和曲目。這是獨立副本，若已開啟雲端備份會一併保存。|只会复制节目标题、时间、主持稿和曲目。这是独立副本，若已开启云端备份会一并保存。|タイトル、日時、司会原稿と曲目だけをコピーします。独立したコピーで、クラウドバックアップが有効な場合は対象になります。|제목, 시간, 진행 대본과 곡목만 복사합니다. 별도 사본이며 클라우드 백업을 켜면 함께 저장됩니다.|Copies only the title, time, host script and track names. This separate copy is included in cloud backups if enabled.
確認保存|确认保存|保存する|저장 확인|Confirm save
角色主持|角色主持|キャラクター司会|캐릭터 진행|Character host
主持稿|主持稿|司会原稿|진행 대본|Host script
發布前確認|发布前确认|公開前の確認|게시 전 확인|Review before posting
正在寫主持稿，可關閉取消。|正在写主持稿，可关闭取消。|司会原稿を作成中。閉じるとキャンセルします。|진행 대본 작성 중입니다. 닫으면 취소됩니다.|Writing the script. Close to cancel.
預告新節目|预告新节目|番組を予告|새 방송 예고|Announce program
開始直播|开始直播|放送開始|방송 시작|Go live
結束直播|结束直播|放送終了|방송 종료|End program
取消節目|取消节目|番組を中止|방송 취소|Cancel program
即使提早開播，所有仍有權限的群友都能參加。|即使提早开播，所有仍有权限的群友都能参加。|早く始めても、権限のあるメンバー全員が参加できます。|일찍 시작해도 권한이 있는 모든 멤버가 참여할 수 있습니다.|Eligible members can join even if you start early.
語音會中斷，節目文字及曲目會留下供回看。結束後不能重新開播。|语音会中断，节目文字及曲目会留下供回看。结束后不能重新开播。|音声接続は終了します。文字と曲目は残ります。放送は再開できません。|음성 연결은 종료됩니다. 문자와 곡목은 다시 볼 수 있지만 방송은 재개할 수 없습니다.|Audio will stop. Text and the track list remain available. The program cannot restart.
群友會看到取消狀態。這項操作無法復原。|群友会看到取消状态。这项操作无法复原。|中止したことがメンバーに表示されます。元に戻せません。|멤버에게 취소로 표시됩니다. 되돌릴 수 없습니다.|Members will see the cancellation. This cannot be undone.
播放曲目|播放曲目|曲を再生|곡 재생|Play track
點歌|点歌|リクエスト|신청곡|Request a track
舉手|举手|挙手|손들기|Raise hand
主持人會看到你的申請。通過後仍需自行開麥。|主持人会看到你的申请。通过后仍需自行开麦。|司会者に申請が届きます。許可された後もマイクは自分でオンにします。|진행자가 신청을 확인합니다. 승인 후에도 직접 마이크를 켜야 합니다.|The host will see your request. You still control when to turn on your mic.
主持台|主持台|司会席|진행석|Host desk
查看紀錄|查看纪录|詳細を見る|기록 보기|View entry
移除內容|移除内容|内容を削除|내용 삭제|Remove entry
節目內的文字會被移除，已另存的副本不受影響。|节目内的文字会被移除，已另存的副本不受影响。|番組から文字を削除します。保存済みのコピーは変わりません。|방송에서 문자가 삭제됩니다. 저장된 사본은 그대로 유지됩니다.|Removes the text from the program. Saved copies are unaffected.
確認移除|确认移除|削除を確定|삭제 확인|Confirm removal
檢舉已送出。|检举已送出。|通報を送信しました。|신고를 보냈습니다.|Report sent.
這個待辦已經在行事曆裡。|这个待办已经在行事历里。|すでにカレンダーにあります。|이미 캘린더에 있습니다.|This task is already in the calendar.
已加入工作空間的行事曆。|已加入工作空间的行事历。|ワークスペースのカレンダーに追加しました。|작업 공간 캘린더에 추가했습니다.|Added to your workspace calendar.
已保存在虛擬檔案。|已保存在虚拟文件。|仮想ファイルに保存しました。|가상 파일에 저장했습니다.|Saved in Files.
生成前確認|生成前确认|生成前の確認|생성 전 확인|Review before generating
近地軌道|近地轨道|地球低軌道|지구 저궤도|Low Orbit
紙飛機|纸飞机|紙飛行機|종이비행기|Paper Plane
海岸訊號|海岸信号|海岸の信号|해안 신호|Coastal Signal
預告|预告|予告|예고|Planned
直播中|直播中|放送中|방송 중|Live
回看|回看|振り返り|다시 보기|Replay
已取消|已取消|中止|취소됨|Canceled
談話節目|谈话节目|トーク番組|토크쇼|Talk show
音樂電台|音乐电台|音楽ラジオ|음악 라디오|Music radio
請先登入餘溫雲端帳號。|请先登录余温云端账号。|先に餘溫のクラウドアカウントにログインしてください。|먼저 餘溫 클라우드 계정에 로그인하세요.|Sign in to your WARMTH cloud account first.
群組電台服務尚未開放。|群组电台服务尚未开放。|グループラジオはまだご利用いただけません。|아직 그룹 라디오를 이용할 수 없습니다.|Group radio is not available yet.
現在沒有發言或語音連線權限。|现在没有发言或语音连线权限。|現在、発言または音声接続の権限がありません。|지금은 발언 또는 음성 연결 권한이 없습니다.|You can’t speak or connect to voice right now.
你已無法查看這個節目，請確認群組或封鎖設定。|你已无法查看这个节目，请确认群组或封锁设置。|番組を表示できません。グループやブロック設定を確認してください。|이 방송을 볼 수 없습니다. 그룹 또는 차단 설정을 확인하세요.|You no longer have access. Check your group membership or block settings.
群裡已經有節目在直播。|群里已经有节目在直播。|このグループではすでに放送中です。|이 그룹에서 이미 방송 중입니다.|Another show is live in this group.
需要至少一位其他群友。|需要至少一位其他群友。|ほかに少なくとも1人のメンバーが必要です。|다른 그룹 멤버가 한 명 이상 필요합니다.|At least one other group member is required.
已達使用上限，請稍後再試。|已达使用上限，请稍后再试。|利用上限に達しました。しばらくしてからお試しください。|사용 한도에 도달했습니다. 잠시 후 다시 시도하세요.|You’ve reached the limit. Try again later.
節目狀態有變動，請重新確認。|节目状态有变动，请重新确认。|番組の状態が変わりました。もう一度確認してください。|방송 상태가 바뀌었습니다. 다시 확인하세요.|The show has changed. Review it again.
舉手已取消或逾時，請重新申請。|举手已取消或超时，请重新申请。|挙手が取り消されたか期限切れです。もう一度申請してください。|손들기가 취소되었거나 만료되었습니다. 다시 요청하세요.|The request was cancelled or expired. Raise your hand again.
找不到可操作的內容。|找不到可操作的内容。|対象の内容が見つかりません。|대상 내용을 찾을 수 없습니다.|This item is no longer available.
目前被禁言。|目前被禁言。|現在、発言を制限されています。|현재 발언이 제한되어 있습니다.|You’re currently muted.
主持台有更新，請核對後再操作。|主持台有更新，请核对后再操作。|操作パネルが更新されました。確認してから操作してください。|진행석이 업데이트되었습니다. 다시 확인한 후 진행하세요.|The host controls have changed. Review them and try again.
操作太頻繁，請稍後再試。|操作太频繁，请稍后再试。|操作が多すぎます。少し待ってからお試しください。|요청이 너무 많습니다. 잠시 후 다시 시도하세요.|Too many requests. Try again in a moment.
節目超過單一檔案容量，請保留在節目單。|节目超过单一文件容量，请保留在节目单。|番組がファイルの容量制限を超えました。番組表でご覧ください。|단일 파일 크기 한도를 초과했습니다. 방송 목록에 보관하세요.|This show exceeds the file size limit. Keep it in your show list.
行事曆已經有修改過的版本，沒有覆蓋。|行事历已经有修改过的版本，没有覆盖。|カレンダーの予定は編集済みのため上書きしませんでした。|수정한 일정이 있어 덮어쓰지 않았습니다.|You’ve edited this calendar entry. We kept your changes.
無法播放，請確認瀏覽器是否允許聲音。|无法播放，请确认浏览器是否允许声音。|再生できません。ブラウザーで音声を許可してください。|재생할 수 없습니다. 브라우저에서 소리를 허용했는지 확인하세요.|Playback failed. Check that sound is allowed in your browser.
請從餘溫主畫面開啟此應用。|请从余温主画面开启此应用。|餘溫のホーム画面から開いてください。|餘溫 홈 화면에서 열어 주세요.|Open this app from the WARMTH home screen.
節目有更新，請重新開啟回看。|节目有更新，请重新开启回看。|番組が更新されました。もう一度開いてください。|방송이 업데이트되었습니다. 다시보기를 다시 여세요.|The show has changed. Reopen the replay.
來源已變動，請重新選取。|来源已变动，请重新选取。|元の内容が変わりました。もう一度選択してください。|원본이 바뀌었습니다. 다시 선택하세요.|The source changed. Select it again.
生成失敗，未發送。請確認模型設定與額度。|生成失败，未发送。请确认模型设置与额度。|生成できず、送信されませんでした。モデルの設定と利用枠を確認してください。|생성에 실패하여 전송하지 않았습니다. 모델 설정과 한도를 확인하세요.|Generation failed. Nothing was sent. Check your model settings and quota.
沒有完成操作，請重新整理後再試。|没有完成操作，请重新整理后再试。|完了できませんでした。更新してからお試しください。|완료하지 못했습니다. 새로고침 후 다시 시도하세요.|Couldn’t complete the action. Refresh and try again.
返回節目單|返回节目单|番組表に戻る|방송 목록으로 돌아가기|Back to shows
群組電台|群组电台|グループラジオ|그룹 라디오|Group radio
尚未取得回執|尚未取得回执|確認応答が届いていません|아직 수신 확인이 없습니다|Waiting for a receipt
重試會使用同一個編號，不會再發一則。|重试会使用同一个编号，不会再发一则。|同じ番号で再試行するので、重複送信されません。|같은 번호로 재시도하므로 중복 전송되지 않습니다.|Retrying uses the same ID to avoid duplicates.
登入帳號|登录账号|ログイン|로그인|Sign in
我主持|我主持|自分が司会|내가 진행|Hosting
和群友一起聽首歌，聊聊今天。|和群友一起听首歌，聊聊今天。|仲間と音楽を聴きながら、今日のことを話そう。|그룹 친구들과 노래를 들으며 오늘 이야기를 나눠요.|Share a song and catch up with your group.
聯機好友|联机好友|オンラインの友達|온라인 친구|Online friends
我的節目單|我的节目单|マイ番組表|내 방송 목록|My shows
篩選群組|筛选群组|グループで絞り込む|그룹 필터|Filter groups
所有群組|所有群组|すべてのグループ|모든 그룹|All groups
目前沒有節目|目前没有节目|まだ番組はありません|아직 방송이 없습니다|No shows yet
選擇你主持的群組，先建立節目預告。|选择你主持的群组，先建立节目预告。|主催するグループを選んで番組を予告しましょう。|운영하는 그룹을 선택해 첫 방송을 예고하세요.|Choose a group you host to announce a show.
節目由聯機群主建立。已加入的群有節目時，會在這裡列出。|节目由联机群主建立。已加入的群有节目时，会在这里列出。|グループのオーナーが番組を作成すると、ここに表示されます。|참여한 그룹의 방장이 만든 방송이 여기에 표시됩니다.|Shows announced by the owners of your groups will appear here.
回到最新|回到最新|最新に戻る|최신 방송으로|Latest shows
更早的節目|更早的节目|以前の番組|이전 방송|Earlier shows
只有建立節目時就在群裡、仍保有原成員資格的群友能查看。文字和點歌會保留供回看，電台不錄音。|只有建立节目时就在群里、仍保有原成员资格的群友能查看。文字和点歌会保留供回看，电台不录音。|作成時から同じグループに所属するメンバーだけが視聴できます。テキストとリクエストは残ります。音声は録音しません。|방송 생성 당시부터 계속 속한 멤버만 볼 수 있습니다. 텍스트와 신청곡은 다시보기로 남고 음성은 녹음하지 않습니다.|Only members who have stayed in the group since the show was created can view it. Replays keep text and song requests. Radio does not record voice.
離開畫面會停止收聽和語音。節目由主持人手動開播，每場最多三小時。|离开画面会停止收听和语音。节目由主持人手动开播，每场最多三小时。|画面を離れると再生も音声通話も停止します。司会者が手動で開始し、1回最長3時間です。|화면을 벗어나면 듣기와 음성 연결이 중단됩니다. 진행자가 직접 시작하며 최대 3시간까지 방송합니다.|Leaving this screen stops audio and voice. The host starts each show manually. Shows last up to three hours.
聯機群組|联机群组|オンライングループ|온라인 그룹|Online group
節目名稱|节目名称|番組名|방송 이름|Show title
節目類型|节目类型|番組の種類|방송 유형|Show type
預定時間（選填，三十天內）|预定时间（选填，三十天内）|予定日時（任意、30日以内）|예정 시간(선택, 30일 이내)|Scheduled time (optional, within 30 days)
空白代表現在。請在預定時間後一天內手動開播，逾期取消。|空白代表现在。请在预定时间后一天内手动开播，逾期取消。|空欄なら現在時刻。予定から1日以内に手動で開始しないと取り消されます。|비워 두면 지금으로 설정됩니다. 예정 시간으로부터 하루 안에 직접 시작하지 않으면 취소됩니다.|Leave blank for now. Start manually within a day of the scheduled time to avoid cancellation.
預告會出現在所選群友的節目單，請勿填入聯絡資料或私人訊息。|预告会出现在所选群友的节目单，请勿填入联络资料或私人消息。|選んだグループの番組表に表示されます。連絡先や個人情報は入力しないでください。|선택한 그룹의 방송 목록에 표시됩니다. 연락처나 개인 정보는 입력하지 마세요.|Your announcement will appear in the selected group’s list. Leave out private messages and contact details.
確認發布預告|确认发布预告|予告を公開|예고 게시|Publish announcement
預告不會自動開麥。開播後可以聽歌和留言。|预告不会自动开麦。开播后可以听歌和留言。|予告してもマイクはオンになりません。放送が始まると音楽とコメントを楽しめます。|예고해도 마이크는 켜지지 않습니다. 방송이 시작되면 음악을 듣고 댓글을 남길 수 있습니다.|Announcements leave your mic off. You can listen to music and comment once the show starts.
回看僅含目前可見的文字及配樂，沒有語音錄音。|回看仅含目前可见的文字及配乐，没有语音录音。|現在閲覧できるテキストと音楽のみ再生します。音声の録音はありません。|다시보기에는 볼 수 있는 텍스트와 배경 음악만 포함됩니다. 음성 녹음은 없습니다.|Replay includes visible text and music only. Voice is never recorded.
等待下一首|等待下一首|次の曲を待っています|다음 곡 대기 중|Waiting for the next track
關閉配樂|关闭配乐|音楽をオフ|배경 음악 끄기|Music off
開啟配樂|开启配乐|音楽をオン|배경 음악 켜기|Music on
停止播歌|停止播歌|曲を停止|곡 중지|Stop track
配樂音量|配乐音量|音楽の音量|배경 음악 음량|Music volume
只播放站內短曲，語音需另外加入。|只播放站内短曲，语音需另外加入。|内蔵の短い曲だけが流れます。音声には別途参加してください。|내장된 짧은 곡만 재생됩니다. 음성에는 따로 참여하세요.|Only built-in tracks play here. Join voice separately.
只聽，未開麥|只听，未开麦|聞くだけ・マイクはオフ|듣기 전용, 마이크 꺼짐|Listening only, mic off
現場語音|现场语音|ライブ音声|실시간 음성|Live voice
尚未連上其他人。|尚未连上其他人。|まだほかの人に接続していません。|아직 다른 사람과 연결되지 않았습니다.|You’re not connected to anyone yet.
尚無人開麥。|尚无人开麦。|まだ話している人はいません。|아직 마이크를 켠 사람이 없습니다.|Nobody has turned on a mic yet.
連線中…|连线中…|接続中…|연결 중…|Connecting…
交回發言席|交回发言席|発言席を返す|발언석 반납|Give up speaker spot
取消舉手|取消举手|手を下ろす|손 내리기|Lower hand
已獲發言席。先離開只聽，再選擇是否開麥。|已获发言席。先离开只听，再选择是否开麦。|発言席を得ました。聴取を終了してからマイクを使うか選んでください。|발언 권한을 받았습니다. 듣기 전용에서 나간 후 마이크를 켤지 선택하세요.|You have a speaker spot. Leave listen-only mode before choosing whether to turn on your mic.
已獲發言席。只有你可以開啟麥克風。|已获发言席。只有你可以开启麦克风。|発言席を得ました。マイクは自分でのみオンにできます。|발언 권한을 받았습니다. 마이크는 본인만 켤 수 있습니다.|You have a speaker spot. Only you can turn on your mic.
請在十分鐘內由主持人確認。逾時可取消再舉手。|请在十分钟内由主持人确认。超时可取消再举手。|10分以内に司会者の承認が必要です。時間切れになったら手を下ろして再申請できます。|진행자가 10분 안에 승인해야 합니다. 만료되면 손을 내리고 다시 요청하세요.|The host has ten minutes to approve. If it expires, lower your hand and try again.
現場留言|现场留言|ライブコメント|실시간 댓글|Live comments
節目紀錄|节目纪录|番組ログ|방송 기록|Show log
載入更早的紀錄|加载更早的纪录|以前の記録を読み込む|이전 기록 불러오기|Load earlier entries
原群友能回看留言，請勿留下個資。|原群友能回看留言，请勿留下个资。|元のグループメンバーは見返せます。個人情報を書き込まないでください。|기존 그룹 멤버들이 다시 볼 수 있습니다. 개인 정보는 적지 마세요.|Original members can revisit comments. Leave out personal information.
目前沒有紀錄。|目前没有纪录。|まだ記録はありません。|아직 기록이 없습니다.|No entries yet.
留言|留言|コメント|댓글|Comment
AI 角色|AI 角色|AIキャラクター|AI 캐릭터|AI character
提問|提问|質問|질문|Question
取消置頂|取消置顶|固定を解除|고정 해제|Unpin
置頂留言|置顶留言|コメントを固定|댓글 고정|Pin comment
撤回內容|撤回内容|投稿を取り消す|게시물 회수|Withdraw entry
發言方式|发言方式|投稿の種類|발언 방식|Message type
留言給群友|留言给群友|グループにコメント|그룹에 댓글 남기기|Write to the group
發送|发送|送信|보내기|Send
同時可以有一位來賓。發言權需先舉手，換人時會收回上一位的權限。|同时可以有一位来宾。发言权需先举手，换人时会收回上一位的权限。|ゲスト枠は1人です。挙手が必要です。交代すると前の人の発言権は失われます。|게스트는 한 번에 한 명입니다. 먼저 손을 들어야 하며 교체하면 이전 사람은 발언할 수 없습니다.|One guest can speak at a time. They must raise a hand first. Switching guests revokes the previous speaker’s access.
發言席|发言席|ゲスト席|발언석|Speaker spot
已禁言|已禁言|発言制限中|발언 제한 중|Muted
群友|群友|メンバー|그룹 멤버|Group member
同意發言|同意发言|発言を許可|발언 허용|Allow to speak
收回發言席|收回发言席|発言権を取り消す|발언 권한 회수|Revoke speaker spot
解除禁言|解除禁言|発言制限を解除|발언 제한 해제|Unmute
禁言|禁言|発言を制限|발언 제한|Mute
三首原創短曲，每首 48 秒。開啟配樂後會從節目目前的位置播放。|三首原创短曲，每首 48 秒。开启配乐后会从节目目前的位置播放。|48秒のオリジナル曲が3曲。音楽をオンにすると番組の現在位置から再生されます。|48초짜리 오리지널 곡 3개입니다. 배경 음악을 켜면 방송의 현재 시점부터 재생됩니다.|Three original tracks, 48 seconds each. Turn on music to join at the current position.
曲目|曲目|曲名|곡|Track
附言（選填）|附言（选填）|メッセージ（任意）|덧붙일 말(선택)|Message (optional)
送出點歌|送出点歌|曲をリクエスト|곡 신청|Request song
選一位可以參加群聊的角色。角色資料留在本機，最後由你確認要公開的片段。|选一位可以参加群聊的角色。角色资料留在本机，最后由你确认要公开的片段。|グループチャットに参加できるキャラクターを選びます。キャラクターデータはこの端末で管理し、公開する台本は自分で確認します。|그룹 채팅에 참여할 수 있는 캐릭터를 선택하세요. 캐릭터 정보는 이 기기에서 관리하고 공개할 대본은 직접 확인합니다.|Choose a character allowed in group chat. You manage their profile on this device and review what to publish.
請角色撰寫主持稿|请角色撰写主持稿|キャラクターに台本を依頼|캐릭터에게 대본 요청|Ask a character for a script
選取本機電台的一段稿件|选取本机电台的一段稿件|この端末のラジオ台本から選ぶ|이 기기의 라디오 대본에서 선택|Choose from local radio scripts
來源|来源|ソース|출처|Source
目前沒有能參與的角色。請確認角色的群聊與暫停設定。|目前没有能参与的角色。请确认角色的群聊与暂停设置。|参加できるキャラクターがいません。グループ参加と一時停止の設定を確認してください。|참여 가능한 캐릭터가 없습니다. 그룹 채팅 및 일시 중지 설정을 확인하세요.|No eligible characters. Check group chat and pause settings.
餘溫官方|余温官方|餘溫公式|餘溫 공식|WARMTH
自訂模型|自订模型|カスタムモデル|사용자 모델|Custom model
這一段的主題|这一段的主题|今回のテーマ|이번 주제|Topic for this segment
說話習慣（選填）|说话习惯（选填）|話し方（任意）|말투(선택)|Speaking style (optional)
帶入角色設定摘要|带入角色设定摘要|キャラクター設定の要約を含める|캐릭터 설정 요약 포함|Include character summary
生成前可核對電台提供的文字。請勿輸入聽眾或其他人的私人資料。|生成前可核对电台提供的文字。请勿输入听众或其他人的私人资料。|生成前にラジオから送る文章を確認できます。リスナーやほかの人の個人情報は入力しないでください。|생성 전에 라디오에서 보내는 내용을 검토할 수 있습니다. 청취자 등 타인의 개인 정보를 입력하지 마세요.|Review the radio brief before generation. Leave out private details about listeners and other people.
預覽模型輸入|预览模型输入|入力をプレビュー|모델 입력 미리보기|Preview model input
這次只生成一段，不會自動發布。模型服務可能計費，輸出上限 300 tokens。|这次只生成一段，不会自动发布。模型服务可能计费，输出上限 300 tokens。|1回分のみ生成し、自動では公開しません。モデルの料金がかかる場合があります。出力は最大300トークンです。|한 번만 생성하며 자동 게시하지 않습니다. 모델 사용료가 들 수 있습니다. 최대 출력은 300토큰입니다.|Generate one private draft. Model charges may apply. Output is limited to 300 tokens.
官方服務還會附上模型名稱、共用規則與調配台的語氣偏好。模型完成後即使用額度，取消發布也一樣。|官方服务还会附上模型名称、共用规则与调配台的语气偏好。模型完成后即使用额度，取消发布也一样。|公式サービスはモデル名、共通ルールと文体設定を追加します。公開を取りやめても、生成が完了すると利用枠を消費します。|공식 서비스는 모델 이름, 공통 규칙 및 말투 설정도 함께 보냅니다. 게시를 취소해도 생성이 완료되면 할당량이 차감됩니다.|The official service adds the model name, shared rules and style preferences. A completed draft uses your quota even if you choose not to publish.
電台提供的內容|电台提供的内容|ラジオから送る内容|라디오에서 보내는 내용|Radio brief
確認生成一次|确认生成一次|1回生成する|한 번 생성 확인|Generate once
主持片段|主持片段|トーク原稿|진행 대본|Host script
請確認已獲授權且不含私人資料。將以你的名片發布，標示為 AI 角色，群友可回看。|请确认已获授权且不含私人资料。将以你的名片发布，标示为 AI 角色，群友可回看。|公開の許可を得たことと、個人情報がないことを確認してください。あなたのプロフィールでAIキャラクターと明記して公開し、メンバーが見返せます。|권한이 있고 개인 정보가 없는지 확인하세요. 내 프로필로 AI 캐릭터 표시와 함께 게시되며 그룹 멤버가 다시 볼 수 있습니다.|Check you have permission and have removed private details. Members can revisit this post under your profile with an AI character label.
發布到本場節目|发布到本场节目|この番組で公開|이 방송에 게시|Publish to this show
只列出可用的近期片段。選取後仍可編輯或取消。|只列出可用的近期片段。选取后仍可编辑或取消。|最近の利用可能な原稿のみ表示します。選択後も編集やキャンセルができます。|사용 가능한 최근 대본만 표시합니다. 선택 후에도 수정하거나 취소할 수 있습니다.|Only available recent scripts are listed. You can still edit or cancel.
這裡沒有可用的片段。|这里没有可用的片段。|利用できる原稿はありません。|사용 가능한 대본이 없습니다.|No scripts available.
這位角色還沒有可供選取的本機電台。|这位角色还没有可供选取的本机电台。|このキャラクターに選択できるローカル番組はありません。|이 캐릭터가 참여한 기기 내 방송이 없습니다.|This character has no available local shows.
騷擾|骚扰|嫌がらせ|괴롭힘|Harassment
詐騙|诈骗|詐欺|사기|Scam
不當內容|不当内容|不適切な内容|부적절한 콘텐츠|Inappropriate content
兒少安全|儿少安全|子どもの安全|아동 및 청소년 안전|Child safety
其他|其他|その他|기타|Other
送出後會交給管理員，附上這則內容作為查核依據。|送出后会交给管理员，附上这则内容作为查核依据。|この投稿を証拠として添付し、管理者に送信します。|검토를 위해 이 게시물을 첨부하여 관리자에게 보냅니다.|This entry will be sent to moderators as evidence.
送出檢舉|送出检举|通報を送信|신고 제출|Submit report
上一段|上一段|前へ|이전|Previous
暫停|暂停|一時停止|일시 정지|Pause
從頭播放|从头播放|最初から再生|처음부터 재생|Play from start
播放|播放|再生|재생|Play
下一段|下一段|次へ|다음|Next
依照發言順序回看，略去空白時間。配樂需自行開啟。|依照发言顺序回看，略去空白时间。配乐需自行开启。|発言順に空白を飛ばして再生します。音楽は手動でオンにしてください。|발언 순서대로 공백을 건너뛰고 재생합니다. 배경 음악은 직접 켜 주세요.|Replay skips gaps between entries. Turn music on separately.
`.trim().split('\n');
const dict=new Map(rows.map(row=>{const fields=row.split('|');return [fields[0],fields];}));
export const lang=()=>globalThis.WarmthI18n?.lang()||'zh-Hant';
export function t(key) {
  const index=['zh-Hant','zh-Hans','ja','ko','en'].indexOf(lang());
  return index>0 && dict.get(key)?.[index] || key;
}
