// Traditional Chinese is the canonical key. Translations are loaded with play only.
const rows=`
潮汐食堂|潮汐食堂|潮風食堂|바닷가 식당|Tide Kitchen
海邊野餐|海边野餐|渚のピクニック|해변 소풍|Seaside Picnic
港口早市|港口早市|港の朝市|아침 어시장|Harbour Market
燈塔晚班|灯塔晚班|灯台の夜勤|등대 야간 근무|Lighthouse Shift
一人一道配菜，裝好港邊的便當。|一人一道配菜，装好港边的便当。|おかずを一つずつ詰めて、港のお弁当を作ろう。|한 사람당 한 가지씩, 항구 도시락을 채워요.|Pack seaside lunches, one side each.
每鍋煮兩份。兩人各放一道不同的配菜，裝滿便當就能送出。暫停會停止倒數。|每锅煮两份。两人各放一道不同的配菜，装满便当就能送出。暂停会停止倒计时。|一鍋で二食分。二人で違うおかずを一つずつ詰めると、お弁当が出発します。一時停止でタイマーも止まります。|한 번에 두 인분을 만들어요. 한 명씩 다른 반찬을 담으면 도시락이 나가요. 일시 정지하면 시간도 멈춰요.|Each pan makes two portions. Add one different side each to send out a lunch. Pausing stops both timers.
這個伺服器還沒開放潮汐食堂，沒有傳送邀請。|这个服务器还没开放潮汐食堂，没有发送邀请。|このサーバーは潮風食堂に未対応です。招待は送っていません。|이 서버에서는 아직 바닷가 식당을 이용할 수 없어 초대를 보내지 않았어요.|Tide Kitchen is not yet available here. No invite was sent.
配菜還在煮，請稍候。|配菜还在煮，请稍候。|まだ調理中です。|아직 조리 중이에요.|That side is still cooking.
先把鍋裡的配菜裝入便當。|先把锅里的配菜装入便当。|今のおかずを先に詰めてください。|먼저 조리된 반찬을 담아 주세요.|Pack the current batch first.
配菜或空位已經改變，請核對便當。|配菜或空位已经改变，请核对便当。|おかずか空きが変わりました。お弁当を確認してください。|반찬이나 빈칸이 바뀌었어요. 도시락을 확인해 주세요.|Check the lunch again. The sides or spaces changed.
便當|便当|お弁当|도시락|Lunches
玉子燒|玉子烧|卵焼き|달걀말이|Omelet
甜椒|甜椒|パプリカ|파프리카|Pepper
花椰菜|西兰花|ブロッコリー|브로콜리|Broccoli
香菇|香菇|しいたけ|표고버섯|Shiitake
你的鍋|你的锅|あなたの鍋|내 냄비|Your pan
隊友的鍋|队友的锅|相手の鍋|친구 냄비|Partner’s pan
空鍋|空锅|空の鍋|빈 냄비|Empty
準備開鍋|准备开锅|調理できます|시작 가능|Free
開鍋|开锅|調理|조리|Cook
裝入|装入|詰める|담기|Add
裝盒|装盒|詰める|담기|Pack
已送出|已送出|お届け済み|전달 완료|Served
等隊友|等队友|相手待ち|친구 차례|Waiting
待備料|待备料|準備中|준비 중|Needed
尚缺|还缺|未追加|필요|Needed
選一份便當，按「裝盒」。|选一份便当，按“装盒”。|お弁当を選んで「詰める」を押してください。|도시락을 골라 ‘담기’를 눌러요.|Choose a lunch and tap Pack.
可裝盒|可装盒|調理済み|완성|Ready
可換菜|可换菜|変更可能|교체 가능|Can switch
備料鍋數|备料锅数|調理回数|조리 횟수|Batches
最少備料鍋數|最少备料锅数|最少調理回数|최소 조리 횟수|Fewest batches
用最少的鍋數完成了！|用最少的锅数完成了！|最少回数でできました！|최소 횟수로 완성했어요!|A perfect batch plan!
今天的便當都送出了。|今天的便当都送出了。|今日のお弁当はすべて出発しました。|오늘 도시락을 모두 보냈어요.|Every lunch is on its way.
這道菜已經夠了，換一道吧。|这道菜已经够了，换一道吧。|このおかずは揃いました。次を選びましょう。|이 반찬은 충분해요. 다른 반찬을 골라요.|That side is covered. Choose another.
選一道菜，一鍋兩份。|选一道菜，一锅两份。|一鍋で二食分。おかずを選びましょう。|한 번에 두 인분씩 만들 반찬을 골라요.|Choose a side. Each pan makes two portions.
倒數結束後，選一份便當裝盒。|倒计时结束后，选一份便当装盒。|タイマーが終わったらお弁当に詰めましょう。|시간이 다 되면 도시락을 골라 담아요.|Choose a lunch to pack when the timer ends.
你這一邊已裝好，等隊友放菜。|你这一边已装好，等队友放菜。|あなたの分は完了。相手の分を待ちましょう。|내 몫은 끝났어요. 이제 친구가 담을 차례예요.|Your sides are packed. Your partner can finish.
每份便當兩道菜，兩人各放一道。可以先準備不同餐點。|每份便当两道菜，两人各放一道。可以先准备不同餐点。|お弁当は一人一品ずつ。別のお弁当を先に詰めても大丈夫です。|도시락마다 한 명씩 다른 반찬을 담아요. 서로 다른 도시락을 먼저 준비해도 돼요.|Pack one side each per lunch. You can work on different lunches.
霧港調查社|雾港调查社|霧港探偵社|안개항 조사단|Mist Harbour
2–6 人協力推理|2–6 人合作推理|2–6人で協力推理|2–6인 협력 추리|Co-op mystery for 2–6
帳號已切換或登入失效，請重新開啟。|账号已切换或登录失效，请重新开启。|アカウントが変わったかログインが切れました。開き直してください。|계정이 변경되었거나 로그인이 만료되었습니다. 다시 여세요.|Account changed or session expired. Reopen this page.
操作沒有完成，請重試。|操作没有完成，请重试。|操作できませんでした。再試行してください。|작업에 실패했습니다. 다시 시도하세요.|Action failed. Please try again.
關閉|关闭|閉じる|닫기|Close
重試|重试|再試行|다시 시도|Retry
正在載入…|正在加载…|読み込み中…|불러오는 중…|Loading…
返回|返回|戻る|뒤로|Back
處理中…|处理中…|処理中…|처리 중…|Working…
停止重試|停止重试|再試行をやめる|재시도 중지|Stop retrying
已收藏|已收藏|保存しました|저장됨|Saved
開啟虛擬檔案|开启虚拟文件|仮想ファイルを開く|가상 파일 열기|Open virtual files
邀請|邀请|招待|초대|Invitation
暫停|暂停|一時停止|일시 정지|Pause
加入|加入|入れる|넣기|Add
重新整理|重新整理|更新|새로 고침|Refresh
跑團大廳|跑团大厅|セッションロビー|세션 로비|Table lobby
好友戰役|好友战役|フレンドと冒険|친구 캠페인|Campaigns
取消|取消|キャンセル|취소|Cancel
連接|连接|つなぐ|연결|Link
進行中|进行中|進行中|진행 중|In play
上一頁|上一页|前へ|이전|Previous
下一頁|下一页|次へ|다음|Next
婉拒邀請|婉拒邀请|招待を断る|초대 거절|Decline invitation
下一步|下一步|次へ|다음|Continue
請先在餘溫登入雲端帳號，再連接好友大廳。|请先在余温登录云端账号，再连接好友大厅。|先に餘溫のクラウドアカウントにログインしてください。|먼저 WARMTH 클라우드 계정에 로그인해 주세요.|Sign in to your WARMTH cloud account before opening the lobby.
連線中斷，請重新整理以核對進度。|连线中断，请重新整理以核对进度。|接続が切れました。更新して進行状況を確認してください。|연결이 끊겼어요. 새로 고쳐 진행 상황을 확인하세요.|Connection lost. Refresh to check progress.
目前的伺服器尚未開放雙人遊戲。|目前的服务器尚未开放双人游戏。|このサーバーではまだ二人プレイができません。|이 서버에서는 아직 2인 플레이를 지원하지 않아요.|This server doesn’t support co-op yet.
請先核對上一筆操作。|请先核对上一笔操作。|前の操作の結果を先に確認してください。|바로 전 동작의 결과를 먼저 확인하세요.|Check the previous action first.
需要雙方允許私聊和好友邀請。|需要双方允许私聊和好友邀请。|両方のプレイヤーが個別チャットと招待を許可する必要があります。|두 사람 모두 개인 채팅과 초대를 허용해야 해요.|Both friends must allow direct messages and invitations.
目前無法存取這個房間，請核對好友和邀請設定。|目前无法存取这个房间，请核对好友和邀请设置。|入室できません。フレンドと招待の設定を確認してください。|입장할 수 없어요. 친구 및 초대 설정을 확인하세요.|Room unavailable. Check friend and invite settings.
請重新核對遊戲與操作位置。|请重新核对游戏与操作位置。|ゲームと操作する場所を確認してください。|게임과 선택 위치를 확인하세요.|Check the game and your selected spot.
這位好友已有同款遊戲，請從我的房間繼續。|这位好友已有同款游戏，请从我的房间继续。|この相手とは進行中です。マイルームから再開できます。|이미 이 친구와 진행 중이에요. 내 방에서 이어 하세요.|You already have a game together. Resume it in My rooms.
這筆操作編號已經使用，請核對最新進度。|这笔操作编号已经使用，请核对最新进度。|使用済みの操作番号です。最新の状況を確認してください。|이미 사용한 동작 번호예요. 최신 진행 상황을 확인하세요.|That action ID was used. Check the latest progress.
進度有變動，請核對後再行動。|进度有变动，请核对后再行动。|状況が変わりました。確認してから操作してください。|진행 상황이 바뀌었어요. 확인 후 다시 시도하세요.|The board changed. Check it before playing.
這一步由隊友操作。|这一步由队友操作。|相手の出番です。|친구의 차례예요.|Your partner handles this move.
這種作物已經種夠了。|这种作物已经种够了。|この作物はもう十分です。|이 작물은 이미 충분해요.|You have enough of this crop.
材料順序不對，請依食譜由左至右加入。|材料顺序不对，请依食谱由左至右加入。|材料の順番が違います。レシピの左から順に入れてください。|재료 순서가 달라요. 레시피의 왼쪽부터 넣어 주세요.|Check the recipe and add ingredients from left to right.
還沒到出爐時間。|还没到出炉时间。|焼き上がりまでもう少しです。|조금 더 구워 주세요.|It needs a little more time.
這場遊戲已關閉。|这场游戏已关闭。|このゲームは終了しました。|이 게임은 종료됐어요.|This game has ended.
已達操作上限，請結束後再開一場。|已达操作上限，请结束后再开一场。|操作回数の上限です。終了して新しく始めてください。|동작 한도에 도달했어요. 종료 후 새로 시작하세요.|Action limit reached. End this game to start another.
收件好友已變更，請重新選擇。|收件好友已变更，请重新选择。|宛先が変わりました。選び直してください。|받는 친구가 바뀌었어요. 다시 선택하세요.|The recipient changed. Select them again.
已達操作或邀請上限，請稍後再試。|已达操作或邀请上限，请稍后再试。|操作または招待の上限です。時間をおいてお試しください。|동작 또는 초대 한도예요. 나중에 다시 시도하세요.|Action or invite limit reached. Try again later.
同名好友，請先設定備註。|同名好友，请先设置备注。|同名のフレンドがいます。先にメモで区別してください。|같은 이름의 친구가 있어요. 먼저 별칭을 설정하세요.|These names match. Add a friend note first.
出爐|出炉|取り出す|꺼내기|Serve
遊戲中心|游戏中心|ゲームセンター|게임 센터|Game center
伺服器已確認，沒有重複操作。|服务器已确认，没有重复操作。|サーバーで確認済み。重複はありません。|서버에서 확인했어요. 중복 처리되지 않았어요.|Server confirmed the action once.
未找到可讀取的收據。請先查看房間，不會自動重送。|未找到可读取的收据。请先查看房间，不会自动重送。|確認できませんでした。部屋を確認してください。自動再送はしません。|확인 기록이 없어요. 방을 확인하세요. 자동으로 재전송하지 않아요.|No receipt available. Check your rooms. Nothing will be sent automatically.
好友聯機|好友联机|フレンド通信|친구 연결|Friends
選擇好友|选择好友|フレンドを選ぶ|친구 선택|Choose a friend
已傳送邀請。|已传送邀请。|招待を送りました。|초대를 보냈어요.|Invitation sent.
收藏紀錄|收藏纪录|記録を保存|기록 저장|Save log
玩法|玩法|遊び方|게임 방법|How to play
收件好友|收件好友|送り先|받는 친구|Recipient
以原本的操作編號重送同一則邀請。|以原本的操作编号重送同一则邀请。|同じ操作番号でこの招待を再送します。|같은 동작 번호로 초대를 다시 보내요.|Retry this invitation with its original action ID.
重送同一步|重送同一步|同じ操作を再送|같은 동작 재전송|Retry this action
這只會清除本頁的待確認操作，已送達的內容仍會保留。|这只会清除本页的待确认操作，已送达的内容仍会保留。|この画面の保留だけを解除します。届いた内容は残ります。|여기에서 대기 중인 동작만 지워요. 이미 전달된 내용은 남아요.|Clear the pending action here. Anything already delivered stays in place.
晴田小舖|晴田小铺|ひだまり農園|햇살 농장|Sunlit Farm
月台烘焙屋|站台烘焙屋|駅のパン屋|승강장 빵집|Station Bakery
引水花園|引水花园|水路の庭|물길 정원|Canal Garden
野餐籃|野餐篮|ピクニックかご|소풍 바구니|Picnic basket
早市訂單|早市订单|朝市の注文|아침 시장 주문|Market day
豐收祭|丰收祭|収穫祭|수확 축제|Harvest festival
午後茶|午后茶|おやつの時間|오후의 차|Tea time
小旅行|小旅行|小さな旅|짧은 여행|Day trip
星空夜車|星空夜车|星空の夜行列車|별밤 열차|Starlight express
暮春|暮春|春の終わり|늦봄|Late spring
溪谷|溪谷|渓谷|계곡|Valley
曲水|曲水|曲がり川|굽이치는 물길|Meanders
輪流播種、澆水、收成。種在同一列的兩株作物，一次就能澆好！|轮流播种、浇水、收成。种在同一列的两株作物，一次就能浇好！|交互に種まき、水やり、収穫。縦に並べると一度に二株に水をやれます。|번갈아 심고 물을 주며 수확하세요. 같은 세로줄의 두 작물에 한 번에 물을 줄 수 있어요.|Take turns planting, watering and picking. Water two plants in the same column at once.
一人照食譜依序備料，另一人負責烤箱。三盤可以同時做，出爐不怕烤焦。|一人照食谱依序备料，另一人负责烤箱。三盘可以同时做，出炉不怕烤焦。|一人がレシピ順に準備し、相手が焼きます。三皿同時に作れて、焦げません。|한 사람은 레시피대로 준비하고 다른 사람은 구워요. 세 판을 동시에 만들어도 타지 않아요.|One person preps in order, the other bakes. Work on all three trays at once. Nothing burns.
輪流轉動水道，將左上角的泉水引到三朵花，再從右下角流出。|轮流转动水道，将左上角的泉水引到三朵花，再从右下角流出。|交互に水路を回し、左上の泉から花三つと右下の出口へ水を通そう。|번갈아 물길을 돌려 왼쪽 위 샘에서 꽃 세 송이와 오른쪽 아래 출구까지 연결하세요.|Take turns rotating tiles. Connect the top left spring to all three flowers and the bottom right outlet.
收到邀請|收到邀请|届いた招待|받은 초대|Invited
等待接受|等待接受|返事待ち|수락 대기 중|Invite sent
已通關|已通关|クリア|성공|Cleared
已暫停|已暂停|一時停止中|일시 정지됨|Paused
已結束|已结束|終了|종료|Closed
已到期|已到期|期限切れ|만료됨|Expired
分工合作|分工合作|共同作業|협동 작업|Work together
輪到你了|轮到你了|あなたの番|내 차례|Your turn
隊友回合|队友回合|相手の番|친구 차례|Partner’s turn
草莓|草莓|いちご|딸기|Berry
胡蘿蔔|胡萝卜|にんじん|당근|Carrot
小麥|小麦|小麦|밀|Wheat
香草|香草|バニラ|바닐라|Vanilla
可可|可可|カカオ|카카오|Cocoa
順時針|顺时针|右回り|시계 방향|Turn right
逆時針|逆时针|左回り|반시계 방향|Turn left
開局|开局|開始|시작|Start
繼續|继续|再開|계속|Resume
結束|结束|終了|종료|End
播種|播种|種まき|심기|Plant
澆水|浇水|水やり|물 주기|Water
收成|收成|収穫|수확|Pick
送入烤箱|送入烤箱|オーブンに入れる|오븐에 넣기|Bake
旋轉|旋转|回転|회전|Rotate
合作通關|合作通关|二人でクリア|함께 성공|Cleared together
步數|步数|手数|이동 수|Moves
你|你|あなた|나|You
隊友|队友|相手|친구|Partner
我的房間|我的房间|マイルーム|내 방|My rooms
把當季作物裝進野餐籃。|把当季作物装进野餐篮。|旬の野菜をかごに詰めよう。|제철 작물로 바구니를 채우세요.|Fill a basket with fresh crops.
為末班列車烤一盤點心。|为末班列车烤一盘点心。|終電にお菓子を届けよう。|막차를 위한 간식을 구워요.|Bake treats for the last train.
讓乾涸的小花園再度盛開。|让干涸的小花园再度盛开。|乾いた庭にまた花を咲かせよう。|메마른 정원에 꽃을 피워요.|Bring a thirsty garden to life.
傳話遊戲|传话游戏|お絵かき伝言|그림 릴레이|Draw Party
房間碼聯機|房间码联机|ルームコード|방 코드로 연결|Room code
圈圈叉叉與共畫|圈圈叉叉与共画|三目並べとお絵かき|틱택토와 함께 그리기|Tic-tac-toe & drawing
好友私聊|好友私聊|個別チャット|개인 채팅|Friend chat
農場|农场|農場|농장|Farm
單機|单机|一人用|혼자 하기|Solo
兔兔跳跳|兔兔跳跳|うさぎジャンプ|토끼 점프|Bunny Hop
狼人殺|狼人杀|人狼|늑대인간|Werewolf
永夜圓桌|永夜圆桌|永夜の円卓|영야의 원탁|Eternal Night
大富翁|大富翁|街づくり|도시 경영|Tycoon
擲骰子|掷骰子|サイコロ|주사위|Roll dice
快速開玩|快速开玩|すぐ遊ぶ|빠른 시작|Quick play
你畫我猜|你画我猜|お絵かきクイズ|그림 퀴즈|Draw & Guess
虹色失序|虹色失序|虹色パニック|무지개 대혼란|Chroma
失控貓咪|失控猫咪|ネコパニック|고양이 대소동|Cat Panic
桌遊俱樂部|桌游俱乐部|ボードゲーム部|보드게임 클럽|Board Game Club
更多桌遊|更多桌游|ほかのボードゲーム|더 많은 보드게임|More board games
同機輪流|同机轮流|同じ端末で交代|한 기기에서 번갈아|Pass and play
雙人小旅行|双人小旅行|ふたり旅|둘만의 여행|A trip for two
已選擇好友|已选择好友|選んだ相手|선택한 친구|Playing with
和好友分工，一起完成四種挑戰。|和好友分工，一起完成四种挑战。|フレンドと四つの挑戦を楽しもう。|친구와 힘을 합쳐 네 가지 도전을 즐겨요.|Pair up for four co-op challenges.
更換好友|更换好友|フレンドを変更|친구 변경|Change friend
連接好友大廳|连接好友大厅|ロビーに接続|친구 로비 연결|Connect to lobby
一起玩|一起玩|いっしょに遊ぶ|같이 하기|Play together
同時分工|同时分工|同時プレイ|동시 협동|Simultaneous
輪流操作|轮流操作|交代プレイ|번갈아 하기|Take turns
更多遊戲|更多游戏|ほかのゲーム|다른 게임|More games
雙人房使用餘溫雲端帳號和真人好友。離開畫面仍保留進度，重新開啟可接著玩。|双人房使用余温云端账号和真人好友。离开画面仍保留进度，重新开启可接着玩。|二人用はクラウドアカウントとフレンドが必要です。画面を離れても進行状況は残ります。|2인 플레이에는 클라우드 계정과 친구가 필요해요. 나중에 돌아와서 이어 할 수 있어요.|Co-op uses your WARMTH cloud account and a friend. Leave the screen and pick up where you left off.
會讀取聯機名片與你的房間。首次使用好友聯機會以目前的暱稱與頭像建立名片。|会读取联机名片与你的房间。首次使用好友联机会以目前的暱称与头像建立名片。|通信プロフィールと部屋を読み込みます。初回のみ現在のニックネームと画像でプロフィールを作ります。|프로필과 방을 불러와요. 처음에는 현재 닉네임과 사진으로 친구 프로필을 만들어요.|Load your friend profile and rooms. The first time, your current nickname and avatar create your friend profile.
邀請要另外確認。遊戲只會傳送操作，不會取得麥克風、檔案或位置。|邀请要另外确认。游戏只会传送操作，不会取得麦克风、文件或位置。|招待は別途確認します。ゲーム操作だけを送信し、マイクやファイル、位置情報にはアクセスしません。|초대는 별도 확인해요. 게임 동작만 전송하며 마이크, 파일, 위치는 사용하지 않아요.|Invites require a separate confirmation. Only game moves are sent. No microphone, files or location access.
選擇關卡|选择关卡|ステージを選ぶ|단계 선택|Choose a level
只列出你已開啟私聊和邀請的好友。|只列出你已开启私聊和邀请的好友。|個別チャットと招待を許可したフレンドのみ表示されます。|내가 개인 채팅과 초대를 허용한 친구만 보여요.|Only friends you allow to chat and invite appear.
來自私聊|来自私聊|個別チャットから|개인 채팅에서|From chat
還沒有符合條件的好友。|还没有符合条件的好友。|該当する相手がいません。|조건에 맞는 친구가 없어요.|No eligible friends yet.
關卡|关卡|ステージ|단계|Level
確認後會在你們的私聊送出一則遊戲邀請，24 小時內有效。|确认后会在你们的私聊送出一则游戏邀请，24 小时内有效。|確認すると個別チャットに招待を一件送ります。有効期限は24時間です。|확인하면 개인 채팅으로 24시간 유효한 초대를 한 번 보내요.|Confirm to send one invitation in your private chat. It expires in 24 hours.
傳送邀請|传送邀请|招待を送る|초대 보내기|Send invite
選遊戲|选游戏|ゲームを選ぶ|게임 선택|Choose game
這裡還沒有房間。|这里还没有房间。|まだ部屋がありません。|아직 방이 없어요.|No rooms here yet.
邀請保留 24 小時。開局後連續 30 天沒有操作就到期。權限變更、封鎖或清除邀請會影響房間存取。|邀请保留 24 小时。开局后连续 30 天没有操作就到期。权限变更、封锁或清除邀请会影响房间存取。|招待は24時間、開始後は最終操作から30日間有効です。権限変更、ブロック、招待の削除で入室できなくなる場合があります。|초대는 24시간, 게임은 마지막 동작부터 30일간 유지돼요. 권한 변경, 차단, 초대 삭제 시 입장이 제한돼요.|Invites last 24 hours. Games expire after 30 inactive days. Permission changes, blocking or clearing an invite can remove access.
還沒收到操作結果，先核對伺服器。|还没收到操作结果，先核对服务器。|まだ結果が届いていません。サーバーで確認してください。|결과가 아직 없어요. 서버 기록을 확인하세요.|No result yet. Check the server first.
查收據|查收据|結果を確認|수신 확인|Check receipt
上方顯示已收成的數量。先選種子，再點空地播種。|上方显示已收成的数量。先选种子，再点空地播种。|上は収穫済みの数です。種を選んで空き地をタップ。|위는 수확량이에요. 씨앗을 고른 후 빈 땅을 누르세요.|Counts show harvested crops. Choose a seed, then tap a free plot.
已完成|已完成|完成|완료|Done
備料|备料|下準備|준비|Prep
烘烤|烘烤|焼く|굽기|Bake
你的工作站|你的工作站|あなたの担当|내 작업대|Your station
隊友的工作站|队友的工作站|相手の担当|친구 작업대|Partner’s station
照食譜從左到右備料，另一位送入烤箱。暫停時烤箱仍會計時。|照食谱从左到右备料，另一位送入烤箱。暂停时烤箱仍会计时。|左から材料を入れ、相手が焼きます。一時停止中もオーブンは動きます。|왼쪽부터 넣고 친구가 구워요. 일시 정지해도 오븐은 돌아가요.|Prep left to right. Your partner bakes. The oven clock runs during pauses.
上|上|上|위|Up
右|右|右|오른쪽|Right
下|下|下|아래|Down
左|左|左|왼쪽|Left
已通水|已通水|通水済み|물 흐름|Wet
未通水|未通水|未通水|물 없음|Dry
花朵|花朵|花|꽃|Flower
起點 A1 左側進水，終點 D4 右側出水。兩端開口要對齊。|起点 A1 左侧进水，终点 D4 右侧出水。两端开口要对齐。|A1の左が入口、D4の右が出口。水路の両端を合わせてください。|A1 왼쪽에서 들어와 D4 오른쪽으로 나가요. 양쪽 물길을 맞추세요.|Water enters left of A1 and exits right of D4. Line up both openings.
每場上限 480 次操作，包含邀請、接受與暫停。離開畫面不會結束對局。|每场上限 480 次操作，包含邀请、接受与暂停。离开画面不会结束对局。|招待、承諾、一時停止を含めて480操作まで。画面を離れても続けられます。|초대, 수락, 일시 정지 포함 480회 한도예요. 화면을 나가도 끝나지 않아요.|Up to 480 actions including inviting, accepting and pausing. Leaving the screen keeps the game open.
到期|到期|期限|만료|Expires
取消邀請|取消邀请|招待を取り消す|초대 취소|Cancel invite
結束對局|结束对局|ゲームを終了|게임 종료|End game
這會永久結束雙方的這場遊戲。如果只是想稍後再玩，請返回大廳。|这会永久结束双方的这场游戏。如果只是想稍后再玩，请返回大厅。|二人とも再開できなくなります。あとで遊ぶならロビーに戻ってください。|두 사람 모두 다시 시작할 수 없게 돼요. 나중에 하려면 로비로 돌아가세요.|This permanently ends the game for both players. Return to the lobby to play later.
邀請已送出。好友接受後就能開局。|邀请已送出。好友接受后就能开局。|招待を送りました。相手が承諾すると始まります。|초대를 보냈어요. 친구가 수락하면 시작돼요.|Invite sent. Play begins when your friend accepts.
接受後，你們都能查看對局與通關步驟。|接受后，你们都能查看对局与通关步骤。|承諾すると二人ともゲームとクリア手順を確認できます。|수락하면 둘 다 게임과 완료 기록을 볼 수 있어요.|Once you accept, both of you can see the game and its replay.
接受邀請|接受邀请|招待を承諾|초대 수락|Accept invite
這局已暫停。你或隊友都可以繼續。|这局已暂停。你或队友都可以继续。|一時停止中です。どちらからも再開できます。|일시 정지됐어요. 누구나 이어 할 수 있어요.|Paused. Either player can resume.
繼續遊戲|继续游戏|ゲーム再開|게임 계속|Resume game
回放步驟|回放步骤|手順を再生|동작 다시 보기|Replay moves
返回大廳|返回大厅|ロビーへ|로비로|Lobby
上一步|上一步|前の手|이전 동작|Previous
只把以下文字另存到本機虛擬檔案。即使房間關閉，這份個人副本也會保留。|只把以下文字另存到本机虚拟文件。即使房间关闭，这份个人副本也会保留。|以下のテキストだけを端末の仮想ファイルに保存します。部屋を閉じても残ります。|아래 텍스트만 로컬 가상 파일에 저장해요. 방이 닫혀도 남아요.|Save just this text to your local virtual files. Your copy stays even if the room closes.
另存新檔|另存新档|新規保存|새 파일로 저장|Save a copy
`.trim().split('\n');
const dict=new Map(rows.map(row=>{const fields=row.split('|');return [fields[0],fields];}));
export const lang=()=>globalThis.WarmthI18n?.lang()||'zh-Hant';
export function t(key) {
  const index=['zh-Hant','zh-Hans','ja','ko','en'].indexOf(lang());
  return index>0 && dict.get(key)?.[index] || key;
}
