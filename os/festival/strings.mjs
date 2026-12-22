// Traditional Chinese is the canonical key. Translations are loaded with festival only.
const rows=`
上一段還在演出，請稍候再播。|上一段仍在演出，请稍后再播。|前の演出が終わるまでお待ちください。|앞 장면이 끝나면 다시 시도하세요.|Wait for the previous segment to finish.
已達播出上限。|已达播出上限。|放送の上限に達しました。|방송 한도에 도달했어요.|Broadcast limit reached.
點播有變動，請重新核對。|点播有变动，请重新核对。|リクエストが変わりました。もう一度ご確認ください。|신청이 바뀌었어요. 다시 확인하세요.|Requests changed. Review the selection again.
請先設定可用的 AI 模型。|请先设置可用的 AI 模型。|利用できる AI モデルを設定してください。|사용할 AI 모델을 먼저 설정하세요.|Set up an available AI model first.
AI 編排無效，沒有播出。|AI 编排无效，没有播出。|AI の演出案は無効です。放送していません。|AI 연출을 사용할 수 없어 방송하지 않았어요.|Invalid model choice. Nothing aired.
連接時會使用真人好友名片，首次連接可能同步暱稱和頭像。舞台只顯示人數、票數、表情和點播總數。|连接时会使用真人好友名片，首次连接可能同步昵称和头像。舞台只显示人数、票数、表情和点播总数。|友達プロフィールを使用します。初回はニックネームと画像が同期される場合があります。舞台には人数、投票、リアクション、リクエストの合計だけを表示します。|친구 프로필로 연결해요. 처음에는 별명과 프로필 사진을 동기화할 수 있어요. 무대에는 관객 수와 투표, 반응, 신청의 합계만 표시돼요.|Connecting uses your Link profile and may sync your nickname and avatar on first use. The stage shows totals for viewers, votes, reactions and requests.
潮汐信箱|潮汐信箱|潮の便り|파도 우편함|Tide Mail
能不能飛高一點？|能不能飞高一点？|もっと高く飛んでくれる？|좀 더 높이 날아 줄래?|Can you fly higher?
來一段轉圈吧！|来一段转圈吧！|くるっと回って！|한 바퀴 돌아 줘!|Do a spin!
想聽一場小雨。|想听一场小雨。|小雨の音が聞きたいな。|보슬비 소리가 듣고 싶어.|Let’s hear a little rain.
可以看看星星嗎？|可以看看星星吗？|星が見たいな。|별을 볼 수 있을까?|Can we see the stars?
想去海底旅行。|想去海底旅行。|海の底へ行きたい。|바닷속을 여행하고 싶어.|Take us under the sea.
可以來點安靜的嗎？|可以来点安静的吗？|静かな曲をお願い。|잔잔한 곡을 들려줄래?|Something quiet, please.
能替大家打個拍子嗎？|能替大家打个拍子吗？|みんなでリズムを取ろう！|다 함께 박자를 맞춰 볼까?|Can you give us a beat?
下一站是哪裡？|下一站是哪里？|次の駅はどこ？|다음 역은 어디야?|Where’s the next stop?
這裡是潮汐信箱，我是漣漣。今晚的信，從哪片海來？|这里是潮汐信箱，我是涟涟。今晚的信，从哪片海来？|潮の便りのリルです。今夜の手紙はどの海から？|파도 우편함의 릴이에요. 오늘은 어느 바다에서 편지가 왔을까요?|Rill here with Tide Mail. Which sea sent tonight’s letter?
聽，海風把第一個音符送到了。|听，海风把第一个音符送到了。|ほら、海風が最初の音符を運んできたよ。|들리나요? 바닷바람이 첫 음을 가져왔어요.|Listen. The sea breeze brought our first note.
兩幕之間有一小片海。跟我游一圈吧。|两幕之间有一小片海。跟我游一圈吧。|幕と幕の間に小さな海があるよ。ひと泳ぎしよう。|장면 사이에 작은 바다가 있어요. 한 바퀴 헤엄쳐요.|There’s a little sea between acts. Swim a lap with me.
先讓故事在這裡停靠，接著聽聽浪聲。|先让故事在这里停靠，接着听听浪声。|物語はここでひと休み。波の音を聞こう。|이야기는 잠시 정박하고 파도 소리를 들어요.|Let the story anchor here while we listen to the waves.
岔路到了。把你想走的方向投給舞台吧。|岔路到了。把你想走的方向投给舞台吧。|道が分かれたよ。進みたい方に一票を。|갈림길이에요. 원하는 방향에 투표하세요.|A fork in the road! Vote for the way you’d like to go.
這一頁翻過去，風也會換個方向。|这一页翻过去，风也会换个方向。|ページをめくれば、風向きも変わるよ。|이 페이지가 넘어가면 바람도 방향을 바꿔요.|Turn the page and the wind will change course.
謝謝今晚來信的各位。末班潮水，要出發了。|谢谢今晚来信的各位。末班潮水，要出发了。|今夜のお便りありがとう。最終の潮が出発します。|오늘 편지 고마워요. 마지막 물결이 출발해요.|Thanks for tonight’s letters. The last tide is leaving.
燈要暗了。我們把最後一個音符留在海上。|灯要暗了。我们把最后一个音符留在海上。|灯りが消えるよ。最後の音は海に残そう。|불이 어두워져요. 마지막 음은 바다에 남겨요.|The lights are fading. Let’s leave the last note at sea.
抱緊你的帽子，我們往雲尖去！|抱紧你的帽子，我们往云尖去！|帽子を押さえて、雲のてっぺんへ！|모자 꽉 잡아요. 구름 꼭대기로 가요!|Hold on to your hats. Up to the clouds!
向上，再向上。看見月亮的背面了嗎？|向上，再向上。看见月亮的背面了吗？|もっと、もっと高く。月の裏が見えた？|더 높이, 더 높이. 달 뒷면이 보여요?|Higher and higher. Can you see the far side of the moon?
這一圈，從尾巴尖開始！|这一圈，从尾巴尖开始！|しっぽの先から、くるり！|꼬리 끝에서부터 한 바퀴!|This spin starts at the tip of my tail!
一、二、三，跟著潮水轉一圈。|一、二、三，跟着潮水转一圈。|いち、に、さん。潮に乗ってひと回り。|하나, 둘, 셋. 물결 따라 한 바퀴.|One, two, three, turn with the tide.
雨滴在小鼓上跳舞，聽見了嗎？|雨滴在小鼓上跳舞，听见了吗？|小さな太鼓で雨粒が踊る音、聞こえる？|빗방울이 작은 북 위에서 춤추는 소리 들려요?|Can you hear raindrops dancing on a drum?
借一把雲做傘。雨點就是伴奏。|借一把云做伞。雨点就是伴奏。|雲を借りて傘にしよう。雨粒が伴奏だ。|구름을 빌려 우산으로 써요. 빗방울이 반주해요.|Borrow a cloud for an umbrella. The rain will play along.
我把海水舀起來，裡面有一整個星座。|我把海水舀起来，里面有一整个星座。|すくった海水に、星座が丸ごと入ってた。|바닷물을 한 줌 떴더니 별자리가 통째로 들어 있어요.|I scooped up a whole constellation in a splash of seawater.
數到第三顆星時，請抬頭。|数到第三颗星时，请抬头。|三つ目の星を数えたら、上を向いてね。|세 번째 별을 세면 고개를 들어요.|Look up when you count the third star.
下潛！珊瑚把路燈都點亮了。|下潜！珊瑚把路灯都点亮了。|潜るよ！サンゴが街灯をつけてくれた。|잠수! 산호가 가로등을 다 켰어요.|Dive! The coral switched on the streetlights.
深海的窗裡，藏了多少藍色的小房間？|深海的窗里，藏了多少蓝色的小房间？|深海の窓の向こうに、青い小部屋がいくつあるかな？|깊은 바다의 창 뒤엔 파란 방이 몇 개나 있을까요?|How many little blue rooms hide behind deep-sea windows?
我們輕一點，讓浪花先說。|我们轻一点，让浪花先说。|そっと、波の声を先に聞こう。|조용히, 파도가 먼저 말하도록 해요.|Softly now. Let the waves speak first.
把聲音放輕，聽聽水面的回音。|把声音放轻，听听水面的回音。|静かに、水面のこだまを聞こう。|소리를 낮추고 수면의 메아리를 들어요.|Hush and listen for echoes on the water.
左邊一下，右邊一下，輪到大家了！|左边一下，右边一下，轮到大家了！|左に一つ、右に一つ。みんなの番だよ！|왼쪽 한 번, 오른쪽 한 번. 여러분 차례예요!|One beat left, one beat right. Your turn!
尾巴當指揮棒。跟著這三拍出發。|尾巴当指挥棒。跟着这三拍出发。|しっぽが指揮棒。三拍で出発しよう。|꼬리가 지휘봉이에요. 세 박자에 출발해요.|My tail is the baton. Off we go on three.
下一站還在霧裡，先跟著亮光走。|下一站还在雾里，先跟着亮光走。|次の駅はまだ霧の中。まずは灯りを追って。|다음 역은 아직 안개 속이에요. 우선 불빛을 따라가요.|The next stop is in the mist. Follow the light for now.
我的地圖只畫到這裡，下一站交給故事。|我的地图只画到这里，下一站交给故事。|地図はここまで。次の駅は物語に任せよう。|제 지도는 여기까지예요. 다음 역은 이야기에 맡겨요.|My map ends here. The story gets to choose our next stop.
乘風|乘风|上昇|상승|Rise
翻身|翻身|宙返り|한 바퀴|Roll
潛游|潜游|潜水|잠수|Dive
搖擺|摇摆|スイング|흔들기|Swing
星灣|星湾|星の湾|별빛 만|Star Bay
晴潮|晴潮|夕凪|노을 물결|Sunset
雨港|雨港|雨の港|비 내리는 항구|Rainy Port
玻璃琴|玻璃琴|ガラスの音|유리 종|Glass Bells
浪花鼓|浪花鼓|波の太鼓|파도 북|Wave Drums
夜航曲|夜航曲|夜の航海|야간 항해|Night Sail
彩排|彩排|リハーサル|리허설|Rehearsal
動作|动作|動き|동작|Motion
場景|场景|背景|배경|Scene
樂句|乐句|メロディー|선율|Music
安排漣漣的九秒演出。公開場次可以回應觀眾點播，也能先在這裡離線彩排。|安排涟涟的九秒演出。公开场次可以回应观众点播，也能先在这里离线彩排。|リルの9秒間の演出を作ります。公演でリクエストに応えたり、ここでオフライン練習もできます。|릴의 9초 공연을 연출해 보세요. 공개 공연에서 신청을 받거나 여기서 오프라인으로 연습할 수 있어요.|Direct a nine-second interlude with Rill. Rehearse offline here or take requests during a public show.
試演一段|试演一段|試しに演出|미리 연출하기|Try a rehearsal
漣漣|涟涟|リル|릴|Rill
飛行的星光魟魚|飞行的星光魟鱼|空飛ぶ星のエイ|날아다니는 별빛 가오리|A starry ray in flight
進度|进度|進み具合|진행률|Progress
動態畫面|动态画面|アニメーション|애니메이션|Motion
樂音|乐音|メロディー|멜로디|Music
重播|重播|再生|다시 재생|Replay
跟上現場|跟上现场|ライブに戻る|실시간으로|Go live
每人可送一句點播，再點一次撤回。這句台詞結束後只保留總數，已播出的回應會留在回看裡。|每人可送一句点播，再点一次撤回。这句台词结束后只保留总数，已播出的回应会留在回看里。|リクエストは一人一つ。もう一度押すと取り消せます。台詞の終了後は合計のみ残り、放送済みの返事は再生できます。|한 사람당 하나씩 신청해요. 한 번 더 누르면 취소돼요. 대사가 끝나면 합계만 남고, 방송된 답변은 다시 볼 수 있어요.|One request per viewer. Tap again to withdraw. When the line ends, only totals remain. Broadcast replies stay in the replay.
這句台詞沒有點播。|这句台词没有点播。|この台詞のリクエストはありません。|이 대사에는 신청이 없어요.|No requests for this line.
潮汐信箱 · 導播|潮汐信箱 · 导播|潮の便りを演出|파도 우편함 연출|Direct Tide Mail
請 AI 編排|请 AI 编排|AI に演出を頼む|AI 연출 요청|Ask AI to arrange
主持台詞|主持台词|司会の台詞|진행자 대사|Host line
回應點播|回应点播|リクエストへの返事|신청 답변|Reply to request
每句最多四段，每場最多四十八段。換句會中斷現場，回看保留完整片段。|每句最多四段，每场最多四十八段。换句会中断现场，回看保留完整片段。|台詞ごとに4回、公演ごとに48回まで。台詞を進めると中断しますが、再生時には最後まで見られます。|대사당 4회, 공연당 48회까지예요. 다음 대사로 이동하면 현장 연출은 멈추고 다시 보기에는 전체가 남아요.|Up to 4 per line and 48 per show. Moving on interrupts a live segment. The full clip remains in the replay.
核對播出內容|核对播出内容|放送内容を確認|방송 내용 검토|Review broadcast
僅在本機試演，不連線、不存檔。|仅在本机试演，不联网、不存档。|この端末のみで練習します。接続も保存もしません。|이 기기에서만 연습해요. 연결하거나 저장하지 않아요.|Local rehearsal only. Nothing connects or saves.
主持人標記 AI 協作|主持人标记 AI 协作|司会者による AI 協力表示|진행자가 AI 참여로 표시|Host marked as AI-assisted
已登入的觀眾可以收看、點播及回看。發出後無法收回這一段，撤回作品會一併下架所有場次。|已登录的观众可以收看、点播及回看。发出后无法收回这一段，撤回作品会一并下架所有场次。|ログイン中の観客が視聴、リクエスト、再生できます。放送後にこの部分だけを取り消すことはできません。作品の撤回は全公演に適用されます。|로그인한 관객이 시청하고 신청하고 다시 볼 수 있어요. 이 부분만 취소할 수는 없어요. 작품을 철회하면 모든 공연이 내려가요.|Signed-in viewers can watch, request and replay. This segment cannot be recalled on its own. Withdrawing the work takes down all its shows.
回到彩排|回到彩排|練習に戻る|리허설로 돌아가기|Back to rehearsal
確認公開播出|确认公开播出|公開放送を確定|공개 방송 확인|Confirm public broadcast
使用自己的模型服務，可能產生供應商費用。|使用自己的模型服务，可能产生供应商费用。|ご自身のモデルです。提供元から請求される場合があります。|개인 모델을 사용해요. 제공업체 요금이 발생할 수 있어요.|Your own model provider may charge you.
使用餘溫官方模型，將按現有方案計費。|使用余温官方模型，将按现有方案计费。|WARMTH 公式モデルを契約プランに従って利用します。|WARMTH 공식 모델을 사용해요. 현재 요금제가 적용돼요.|Your current plan applies to the official WARMTH model.
送出場景類別、心情、轉場類型、點播總數和內建選項。AI 選擇主持台詞與表演，先在本機試演。|发送场景类别、心情、转场类型、点播总数和内置选项。AI 选择主持台词与表演，先在本机试演。|背景の種類、感情、転換方法、リクエスト数と内蔵の選択肢を送ります。AI が選んだ台詞と演出を端末で確認します。|배경 종류, 감정, 전환 유형, 신청 합계와 내장 선택지를 보내요. AI가 고른 대사와 연출을 먼저 이 기기에서 확인해요.|Sends scene type, mood, transition, request totals and built-in options. Rehearse the AI-selected line and performance locally first.
不傳劇本、觀眾身分或私聊。即使停止或沒有播出，模型已完成的編排仍可能計費。|不传剧本、观众身份或私聊。即使停止或没有播出，模型已完成的编排仍可能计费。|台本、観客の情報、個人チャットは送りません。中止した場合や公開しない場合も、生成が完了した演出には料金がかかることがあります。|대본, 관객 신원, 개인 채팅은 보내지 않아요. 중단하거나 방송하지 않아도 이미 생성한 연출에는 비용이 발생할 수 있어요.|The script, viewer identities and private chats stay out. A completed generation may still incur charges if you stop or never broadcast.
確認並請 AI 編排一次|确认并请 AI 编排一次|確認して AI に一度だけ依頼|확인 후 AI에 한 번 요청|Confirm one AI request
正在編排…|正在编排…|演出を作成中…|연출 중…|Arranging…
停止並回到彩排|停止并回到彩排|中止して練習に戻る|중지 후 리허설로|Stop and return to rehearsal
即將播出|即将播出|まもなく放送|곧 방송|Starting soon
播畢|播毕|放送終了|방송 종료|Finished
無法顯示動作，請改讀字幕。|无法显示动作，请改读字幕。|映像を表示できません。字幕をご覧ください。|화면을 재생할 수 없어요. 자막을 확인하세요.|Video unavailable. Read the captions instead.
處理中…|处理中…|処理中…|처리 중…|Working…
重試|重试|再試行|다시 시도|Retry
返回|返回|戻る|뒤로|Back
重新整理|重新整理|更新|새로 고침|Refresh
載入中…|加载中…|読み込み中…|불러오는 중…|Loading…
已送出檢舉。|已送出检举。|通報を受け付けました。|신고가 접수되었습니다.|Report submitted.
檢舉|检举|通報|신고|Report
確認撤回|确认撤回|取り下げる|철회 확인|Confirm withdrawal
加入行事曆|加入行事历|カレンダーに追加|캘린더에 추가|Add to calendar
旁白|旁白|語り|해설|Narration
這個待辦已經在行事曆裡。|这个待办已经在行事历里。|すでにカレンダーにあります。|이미 캘린더에 있습니다.|This task is already in the calendar.
已加入工作空間的行事曆。|已加入工作空间的行事历。|ワークスペースのカレンダーに追加しました。|작업 공간 캘린더에 추가했습니다.|Added to your workspace calendar.
已保存在虛擬檔案。|已保存在虚拟文件。|仮想ファイルに保存しました。|가상 파일에 저장했습니다.|Saved in Files.
預告|预告|予告|예고|Planned
回看|回看|振り返り|다시 보기|Replay
已取消|已取消|中止|취소됨|Canceled
審核中|审核中|審査中|심사 중|In review
已下架|已下架|公開停止|공개 중지|Unlisted
已撤回|已撤回|取り下げ済み|철회됨|Withdrawn
未通過|未通过|失敗|실패|Failure
接下一幕|接下一幕|次の場面へ|다음 장면|Next scene
分支選項|分支选项|分岐を選ぶ|선택지 만들기|Branching choices
在此結局|在此结局|ここで終了|여기서 끝내기|End here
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
近地軌道|近地轨道|地球低軌道|지구 저궤도|Low Orbit
紙飛機|纸飞机|紙飛行機|종이비행기|Paper Plane
海岸訊號|海岸信号|海岸の信号|해안 신호|Coastal Signal
花朵|花朵|花|꽃|Flower
騷擾|骚扰|嫌がらせ|괴롭힘|Harassment
其他|其他|その他|기타|Other
帳號已切換，請重新開啟。|账号已切换，请重新开启。|アカウントが切り替わりました。開き直してください。|계정이 변경됐어요. 다시 여세요.|Account changed. Reopen this app.
請檢查必填欄位。|请检查必填栏位。|必須項目を確認してください。|필수 항목을 확인하세요.|Check the required fields.
已送出這個版本的檢舉。|已送出这个版本的检举。|この版は通報済みです。|이미 이 버전을 신고했습니다.|You already reported this edition.
目前沒有可用的本機語音，或朗讀正忙。|目前没有可用的本机语音，或朗读正忙。|端末の音声がないか、読み上げ中です。|기기에 음성이 없거나 음성을 사용 중이에요.|Local speech is unavailable or busy.
群組電台|群组电台|グループラジオ|그룹 라디오|Group radio
搜尋|搜索|検索|검색|Search
上一頁|上一页|前へ|이전|Previous
下一頁|下一页|次へ|다음|Next
我的劇本|我的剧本|自分の脚本|내 대본|My scripts
找不到符合的劇本。|找不到符合的剧本。|一致する脚本がありません。|해당하는 대본이 없어요.|No scripts found.
幕|幕|場面|장면|scenes
主持人|主持人|進行役|진행자|GM
我的投稿|我的投稿|投稿履歴|내 출품|Submissions
下一句|下一句|次の台詞|다음 대사|Next line
關閉配樂|关闭配乐|音楽をオフ|배경 음악 끄기|Music off
關閉|关闭|閉じる|닫기|Close
確認|确认|確認|확인|Confirm
取消|取消|キャンセル|취소|Cancel
舞台名|舞台名|舞台名|배역명|Stage name
檢舉原因|检举原因|通報理由|신고 사유|Reason for report
補充說明，請勿填入個人資料|补充说明，请勿填入个人资料|補足説明。個人情報は入力しないでください|추가 설명에 개인 정보를 입력하지 마세요|Details, without personal information
送出檢舉|送出检举|通報を送信|신고 제출|Submit report
選擇本機語音|选择本机语音|端末の音声を選ぶ|기기 내 음성 선택|Choose a local voice
檔名|档名|ファイル名|파일 이름|File name
提交審核|提交审核|審査に送る|검토 요청|Submit for review
現場|现场|上演中|실시간|Live
公開預告|公开预告|予告を公開|예고 공개|Publish listing
作品庫|作品库|作品一覧|작품 목록|Productions
尚未取得確認。重試會沿用原請求，放棄重試不會撤銷已生效的操作。|尚未取得确认。重试会沿用原请求，放弃重试不会撤销已生效的操作。|結果を確認できません。再試行には同じ受付番号を使います。再試行をやめても確定した操作は取り消せません。|결과를 확인하지 못했습니다. 재시도 시 같은 요청 번호를 사용합니다. 재시도를 중단해도 이미 반영된 작업은 취소되지 않습니다.|No confirmation yet. Retrying uses the same request ID. Giving up will not undo changes that already took effect.
放棄重試|放弃重试|再試行をやめる|재시도 중단|Stop retrying
演出已更新，請核對目前進度。|演出已更新，请核对目前进度。|上演が更新されました。現在の進行をご確認ください。|공연이 갱신되었습니다. 현재 진행 상황을 확인하세요.|The performance changed. Check the current cue.
送審預覽|送审预览|提出前の確認|제출 전 미리 보기|Submission preview
已送交人工審核。|已送交人工审核。|運営に審査を依頼しました。|운영진에게 검토를 요청했습니다.|Sent for manual review.
已撤回作品。|已撤回作品。|作品を取り下げました。|작품을 철회했습니다.|Production withdrawn.
已取消場次。|已取消场次。|公演を中止しました。|공연을 취소했습니다.|Performance cancelled.
開演|开演|開演|공연 시작|Start show
開始後，台詞會逐句公開，也可在結束後回看。|开始后，台词会逐句公开，也可在结束后回看。|開演後は台詞が一行ずつ公開され、終演後も見返せます。|시작하면 대사가 한 줄씩 공개되며 종료 후 다시 볼 수 있습니다.|Lines will be public as you perform them. They will be available for replay.
結束演出|结束演出|終演|공연 종료|End show
結束後無法繼續此場，已演出的部分可供觀眾回看。|结束后无法继续此场，已演出的部分可供观众回看。|終演後は再開できません。上演した場面は観客が見返せます。|종료한 공연은 재개할 수 없습니다. 관객은 진행된 부분을 다시 볼 수 있습니다.|You can’t resume this performance once it ends. Viewers can replay the scenes performed.
取消場次|取消场次|公演を中止|공연 취소|Cancel show
取消後，這場預告將停止提供。|取消后，这场预告将停止提供。|中止すると公演予告が非公開になります。|취소하면 이 예고가 내려갑니다.|The listing will be taken down.
推進分支|推进分支|この展開に進む|분기 진행|Take branch
票數會在送出時重新確認，選定後無法返回。|票数会在送出时重新确认，选定后无法返回。|確定時に票を再集計します。選択後は戻れません。|제출 시 득표수를 다시 확인합니다. 선택 후에는 되돌릴 수 없습니다.|Votes are checked again on submission. This choice is final.
安排演出|安排演出|公演を予定|공연 예약|Schedule show
撤回作品|撤回作品|作品を取り下げる|작품 철회|Withdraw work
撤回後所有場次與回放會停止提供，無法復原。已另存的副本會保留。|撤回后所有场次与回放会停止提供，无法复原。已另存的副本会保留。|取り下げると公演とリプレイの配信が終了し、復元できません。保存済みのコピーは残ります。|철회하면 모든 공연과 다시 보기가 영구 중단됩니다. 이미 저장한 복사본은 남습니다.|All performances and replays will become unavailable. This is permanent. Saved copies will remain.
台詞紀錄|台词纪录|台詞の履歴|대사 기록|Transcript
本機朗讀|本机朗读|端末で読み上げ|기기에서 읽기|Read aloud on device
標題|标题|タイトル|제목|Title
會建立一筆個人待辦。場次取消後請自行調整。|会建立一笔个人待办。场次取消后请自行调整。|個人の予定に追加します。中止された場合はご自身で変更してください。|개인 할 일을 만듭니다. 공연이 취소되면 직접 수정해주세요.|This adds a personal task. If the show is cancelled, update the task yourself.
另存回放|另存回放|リプレイを保存|다시 보기 저장|Save replay
我的場次|我的场次|自分の公演|내 공연|My shows
審核通過|审核通过|承認済み|승인됨|Approved
星星|星星|星|별|Star
掌聲|掌声|拍手|박수|Applause
燈光|灯光|ライト|응원봉|Light
垃圾訊息|垃圾消息|スパム|스팸|Spam
侵犯隱私|侵犯隐私|プライバシー侵害|사생활 침해|Privacy violation
侵犯著作權|侵犯着作权|著作権侵害|저작권 침해|Copyright violation
不適合未成年人|不适合未成年人|未成年に不適切|미성년자에게 부적절함|Unsuitable for minors
原創作品|原创作品|オリジナル作品|원작|Original work
已取得授權|已取得授权|許諾取得済み|이용 허락을 받음|Licensed
請先登入 WARMTH 雲端帳號。|请先登录 WARMTH 云端账号。|WARMTH クラウドアカウントでログインしてください。|WARMTH 클라우드 계정으로 로그인하세요.|Sign in with a WARMTH cloud account.
公開展演服務尚未開放。|公开展演服务尚未开放。|公開公演サービスはまだ利用できません。|공개 공연 서비스가 아직 열리지 않았습니다.|Public performances are not yet available.
無法連上伺服器，請檢查網路後再試。|无法连上服务器，请检查网络后再试。|接続できません。通信環境をご確認ください。|연결할 수 없습니다. 네트워크를 확인하고 다시 시도하세요.|Can’t connect. Check your connection and try again.
上一次操作尚未確認，請先處理。|上一次操作尚未确认，请先处理。|前回の操作を先に確認してください。|이전 작업의 결과를 먼저 확인하세요.|Resolve the previous request first.
原稿或演出已變動，請重新核對。|原稿或演出已变动，请重新核对。|原稿または公演に変更があります。再確認してください。|원고나 공연이 변경되었습니다. 다시 확인하세요.|The script or performance has changed. Review it again.
無法讀取完整劇本。請先在多角色劇場儲存並試演。|无法读取完整剧本。请先在多角色剧场保存并试演。|完成した台本を読み込めません。劇場で保存して試演してください。|완성된 대본을 읽을 수 없습니다. 다중 역할 극장에서 저장 후 리허설하세요.|Can’t read a complete script. Save and rehearse it in Theatre first.
這個待辦已有變動，請到行事曆確認。|这个待办已有变动，请到行事历确认。|予定に変更があります。カレンダーで確認してください。|할 일이 바뀌었습니다. 달력에서 확인하세요.|This task has changed. Check your calendar.
無法儲存，請確認檔名與剩餘空間。|无法保存，请确认档名与剩余空间。|保存できません。ファイル名と空き容量を確認してください。|저장할 수 없습니다. 파일 이름과 여유 공간을 확인하세요.|Can’t save. Check the file name and available space.
只可提交全年齡內容，請移除聯絡方式、外部連結與個人資料。|只可提交全年龄内容，请移除联络方式、外部连结与个人资料。|全年齢向けの内容のみ投稿できます。連絡先や外部リンク、個人情報を除いてください。|전체 이용가 내용만 제출하세요. 연락처, 외부 링크, 개인정보를 삭제하세요.|Submissions must be suitable for all ages. Remove contact details, links and personal information.
內容太大，請縮短後再試。|内容太大，请缩短后再试。|内容が大きすぎます。短くして再試行してください。|내용이 너무 큽니다. 줄인 후 다시 시도하세요.|Too much content. Shorten it and try again.
作品或場次已停止提供，或你沒有權限。|作品或场次已停止提供，或你没有权限。|公開が終了したか、閲覧権限がありません。|공개가 중단되었거나 권한이 없습니다.|This work or performance is unavailable to you.
票數已變動，請選最高票的分支。|票数已变动，请选最高票的分支。|票数が変わりました。最多票の展開を選んでください。|득표수가 바뀌었습니다. 최다 득표 분기를 선택하세요.|Votes changed. Choose a leading branch.
請重新入場。|请重新入场。|もう一度入場してください。|다시 입장하세요.|Please rejoin.
請選擇三十天內的時間。|请选择三十天内的时间。|30日以内の日時を選んでください。|30일 이내의 시간을 선택하세요.|Choose a time in the next 30 days.
已有同劇預告或其他演出進行中。|已有同剧预告或其他演出进行中。|同じ作品の予告または進行中の公演があります。|같은 작품의 예고 또는 다른 공연이 진행 중입니다.|This production is already scheduled or you have another live show.
已送出相同劇本，請查看我的投稿。|已送出相同剧本，请查看我的投稿。|同じ台本を提出済みです。自分の投稿を確認してください。|같은 대본을 이미 제출했습니다. 내 제출 목록을 확인하세요.|You already submitted this script. Check My submissions.
請檢查字數、重複的角色名及分支。所有場景都須可到達且能通往結局。|请检查字数、重复的角色名及分支。所有场景都须可到达且能通往结局。|文字数、役名の重複、分岐を確認してください。すべての場面を訪れることができ、結末に進める必要があります。|글자 수, 중복 배역 이름, 분기를 확인하세요. 모든 장면에 도달할 수 있고 각 장면에서 결말로 갈 수 있어야 합니다.|Check lengths, duplicate names and branches. Every scene must be reachable and lead to an ending.
每分鐘最多投稿一件，每天最多五件。|每分钟最多投稿一件，每天最多五件。|投稿は毎分1件、1日5件までです。|1분에 한 편, 하루 다섯 편까지 제출할 수 있습니다.|Up to one submission per minute and five per day.
操作過於頻繁，請稍後再試。|操作过于频繁，请稍后再试。|操作が続いています。少し待ってからお試しください。|요청이 너무 잦습니다. 잠시 후 다시 시도하세요.|Too many requests. Try again shortly.
這台裝置無法播放音樂。|这台设备无法播放音乐。|この端末では音楽を再生できません。|이 기기에서 음악을 재생할 수 없습니다.|Music is unavailable on this device.
操作未完成，請重新整理後再試。|操作未完成，请重新整理后再试。|操作を完了できません。更新して再試行してください。|작업이 완료되지 않았습니다. 새로고침 후 다시 시도하세요.|Couldn’t finish. Refresh and try again.
場次表|场次表|公演一覧|공연 목록|Shows
劇本送審|剧本送审|台本を提出|대본 검토 요청|Submit script
公開展演|公开展演|公開公演|공개 공연|Public theatre
觀眾投票決定下一幕。平手時，由主持人選路。|观众投票决定下一幕。平手时，由主持人选路。|観客の投票で次の幕を決めます。同票なら進行役が選びます。|관객 투표로 다음 장면을 결정합니다. 동점이면 진행자가 선택합니다.|The audience chooses the next act. The host breaks ties.
連接公開舞台|连接公开舞台|公開舞台に接続|공개 무대 연결|Enter theatre
登入雲端帳號|登录云端账号|クラウドにログイン|클라우드 로그인|Sign in to cloud
入場須知|入场须知|入場のご案内|입장 안내|Before you enter
演出供已登入的觀眾觀看和回看。沒有公開麥克風或自由留言，私人音樂房仍在群組電台。|演出供已登录的观众观看和回看。没有公开麦克风或自由留言，私人音乐房仍在群组电台。|ログインした方が観劇とリプレイを楽しめます。公開マイクと自由投稿はありません。非公開の音楽ルームはグループラジオにあります。|로그인하면 공연과 다시 보기를 볼 수 있습니다. 공개 마이크와 자유 댓글은 없습니다. 비공개 음악방은 그룹 라디오에 있습니다.|Signed-in viewers can watch live and replay shows. Public mics and free text are off. Private music rooms are in Group Radio.
真人好友|真人好友|友達|친구|Link friends
把劇本搬上舞台|把剧本搬上舞台|台本を舞台へ|대본을 무대로|Stage your script
在多角色劇場寫好故事。先在本機核對公開版本，再決定是否送審。只有原作者或已取得授權的人才能投稿。|在多角色剧场写好故事。先在本机核对公开版本，再决定是否送审。只有原作者或已取得授权的人才能投稿。|劇場で物語を書き、端末で公開内容を確認してから審査を依頼できます。原作者か許諾を得た方のみ投稿できます。|극장에서 이야기를 쓰고 기기에서 공개본을 검토한 뒤 제출 여부를 결정하세요. 원작자 또는 허락을 받은 분만 제출할 수 있습니다.|Write in Theatre. Preview the public copy on this device before you decide to submit. Only authors and rights holders may submit.
預覽劇本|预览剧本|台本を確認|대본 미리 보기|Preview scripts
多角色劇場|多角色剧场|群像劇場|다중 역할 극장|Ensemble Theatre
搜尋作品|搜索作品|作品を検索|작품 검색|Search productions
選擇本機已儲存的版本。預覽不會上傳。|选择本机已保存的版本。预览不会上传。|端末に保存した版を選んでください。プレビューは送信されません。|기기에 저장한 버전을 고르세요. 미리 보기는 업로드되지 않습니다.|Select a saved version on this device. Previewing won’t upload it.
查看場次|查看场次|公演を見る|공연 보기|See shows
目前沒有進行中的演出。|目前没有进行中的演出。|上演中の公演はありません。|진행 중인 공연이 없습니다.|No shows are live.
目前沒有預告。|目前没有预告。|公演予告はありません。|예정된 공연이 없습니다.|No upcoming shows.
目前沒有可回看的場次。|目前没有可回看的场次。|リプレイはまだありません。|다시 볼 수 있는 공연이 없습니다.|No replays yet.
你還沒有安排演出。|你还没有安排演出。|まだ公演を予定していません。|예약한 공연이 없습니다.|You haven’t scheduled a show yet.
展演作品|展演作品|上演作品|공연 작품|Productions
你還沒有符合條件的投稿。|你还没有符合条件的投稿。|該当する投稿はありません。|조건에 맞는 제출작이 없습니다.|No matching submissions.
目前沒有符合條件的作品。|目前没有符合条件的作品。|該当する作品はありません。|조건에 맞는 작품이 없습니다.|No matching productions.
查看預告|查看预告|公演予告へ|예고 보기|Upcoming shows
查看回放|查看回放|リプレイへ|다시 보기|Browse replays
觀眾|观众|観客|관객|Audience
目前只可觀看。互動名額釋出後會自動入座。|目前只可观看。互动名额释出后会自动入座。|現在は観覧のみです。空きができ次第、参加できます。|지금은 시청만 가능합니다. 참여할 자리가 나면 자동으로 입장합니다.|Watch only for now. You’ll get a seat as soon as one opens up.
預計開演|预计开演|開演予定|공연 예정 시간|Scheduled start
開演後最長三小時。開演時間過後一天內未開場，預告會自動取消。|开演后最长三小时。开演时间过后一天内未开场，预告会自动取消。|開演から最長3時間です。予定時刻から1日以内に始まらない場合は自動的に中止されます。|최대 공연 시간은 세 시간입니다. 예정 시간부터 하루 안에 시작하지 않으면 자동으로 취소됩니다.|Shows last up to three hours. If the host doesn’t start within a day of the scheduled time, the show is cancelled.
請推進到最高票的分支。若平手或沒人投票，由你決定。|请推进到最高票的分支。若平手或没人投票，由你决定。|最多票の展開に進んでください。同票または無投票なら自由に選べます。|최다 득표 분기로 진행하세요. 동점이거나 투표가 없으면 직접 선택하세요.|Pick a leading branch. You decide if there’s a tie or no votes.
點選即可投票，再點一次撤票。每人一票，可改選。|点击即可投票，再点一次撤票。每人一票，可改选。|タップして投票、もう一度タップして取り消せます。1人1票、変更もできます。|눌러서 투표하고 다시 눌러 취소하세요. 한 명당 한 표이며 변경할 수 있습니다.|Tap to vote, again to withdraw. You get one vote and can change it.
上一句|上一句|前の台詞|이전 대사|Previous line
下一幕|下一幕|次の幕|다음 장면|Next act
切換現場配樂|切换现场配乐|会場の音楽を変更|공연 배경 음악 변경|Change live score
停止配樂|停止配乐|音楽を停止|배경 음악 정지|Stop score
提前結束|提前结束|途中で終演|일찍 종료|End early
聆聽配樂|聆听配乐|音楽を聴く|배경 음악 듣기|Listen to score
播放本句配樂|播放本句配乐|この台詞の音楽を聴く|이 대사 음악 재생|Play this cue’s music
未播放配樂|未播放配乐|音楽なし|음악 없음|No music
以下為公開內容，不含私人角色設定、造型和排演進度。請逐句檢查所有分支及舞台名。|以下为公开内容，不含私人角色设定、造型和排演进度。请逐句检查所有分支及舞台名。|以下が公開内容です。非公開の設定、衣装、リハーサルの進行は含みません。全分岐の台詞と役名をご確認ください。|아래 내용이 공개되며 비공개 설정, 의상, 리허설 진행 상황은 제외됩니다. 모든 분기의 대사와 배역 이름을 확인하세요.|This public copy excludes private character notes, outfits and rehearsal progress. Check the stage names and every line in every branch.
公開劇名|公开剧名|公開タイトル|공개 제목|Public title
公開署名|公开署名|公開名義|공개 필명|Public credit
公開簡介|公开简介|公開あらすじ|공개 소개|Public synopsis
授權|授权|権利|저작권|Rights
請選擇|请选择|選択してください|선택하세요|Choose
已核對劇本與授權，同意提交人工審核。通過後將公開劇名、署名及簡介。演出內容可供已登入觀眾回看及另存。|已核对剧本与授权，同意提交人工审核。通过后将公开剧名、署名及简介。演出内容可供已登录观众回看及另存。|台本と権利を確認し、運営の審査に同意します。承認後は題名、名義、あらすじが公開され、ログインした観客は上演内容を見返し保存できます。|대본과 권리를 확인하고 운영진의 검토에 동의합니다. 승인 후 제목, 필명, 소개가 공개되며 로그인한 관객은 공연된 내용을 다시 보고 저장할 수 있습니다.|I checked the script and rights and agree to manual review. Approval makes the title, credit and synopsis public. Signed-in viewers can replay and save performed scenes.
請使用本機時間，留空表示現在。三十天內可預告，每天最多四場。開演需由主持人手動確認。|请使用本机时间，留空表示现在。三十天内可预告，每天最多四场。开演需由主持人手动确认。|現地時刻で入力してください。空欄なら今です。30日以内、1日4公演まで。開演には進行役の確認が必要です。|현지 시간을 입력하세요. 비워 두면 지금입니다. 30일 이내, 하루 네 번까지 가능합니다. 진행자가 직접 시작해야 합니다.|Use local time or leave blank for now. Schedule up to 30 days ahead, four listings per day. The host starts the show manually.
同意公開這場演出的預告與回放。|同意公开这场演出的预告与回放。|公演予告とリプレイの公開に同意します。|공연 예고 및 다시 보기 공개에 동의합니다.|I agree to publish this listing and replay.
朗讀|朗读|読み上げ|읽기|Read aloud
停止朗讀|停止朗读|読み上げを停止|읽기 중지|Stop reading
回放較長，請分卷另存。|回放较长，请分卷另存。|長いリプレイは分けて保存してください。|긴 다시 보기는 나누어 저장하세요.|Save this long replay in parts.
另存到虛擬檔案|另存到虚拟文件|仮想ファイルに保存|가상 파일에 저장|Save to virtual files
`.trim().split('\n');
const dict=new Map(rows.map(row=>{const fields=row.split('|');return [fields[0],fields];}));
export const lang=()=>globalThis.WarmthI18n?.lang()||'zh-Hant';
export function t(key) {
  const index=['zh-Hant','zh-Hans','ja','ko','en'].indexOf(lang());
  return index>0 && dict.get(key)?.[index] || key;
}
