// 繁中|English|日本語|한국어：收支管理（記帳、帳戶、訂閱、分期、目標、共同帳本、分析、上鎖與備份）
export default `
目前欠|Owed now|現在の未払い|현재 미납
我欠的|I owe|自分の借り|내가 갚을 돈
欠我的|Owed to me|貸しているお金|받을 돈
借貸|Loans|貸し借り|빌린 돈·빌려준 돈
現金與存款|Cash & savings|現金と預金|현금과 예금
還沒有帳戶|No accounts yet|口座はまだありません|아직 계좌가 없어요
淨值|Net worth|純資産|순자산
資產|Assets|資産|자산
負債|Debt|負債|부채
帳戶加起來|All accounts|口座の合計|계좌 합계
有 {n} 個帳戶還沒設匯率，沒有算進來|{n} account[s] without a rate, not counted|為替レート未設定の口座が {n} 件あり、含まれていません|환율이 없는 계좌 {n}개는 빠져 있어요
分帳|Split|割り勘|나눠 내기
別人要給我 {0}|Others owe me {0}|受け取る {0}|받을 돈 {0}
我要給別人 {0}|I owe others {0}|支払う {0}|줄 돈 {0}
點數|Points|ポイント|포인트
不算進淨值|Not in net worth|純資産には含めません|순자산에 포함 안 함
封存的 {n} 個|{n} archived|アーカイブ {n} 件|보관한 계좌 {n}개
按住拖曳|Hold and drag|長押しでドラッグ|길게 눌러 끌기
找不到這個帳戶|Account not found|この口座が見つかりません|계좌를 찾을 수 없어요
看全部帳戶|See all accounts|すべての口座を見る|모든 계좌 보기
對帳|Reconcile|残高を照合|잔액 맞추기
信用卡帳單|Card bill|カードの請求|카드 청구서
{0} 結帳|Closes {0}|{0} 締め|{0} 마감
下次 {0} 結帳|Closes next {0}|次回 {0} 締め|다음 마감 {0}
{0} 是繳款日，已經過了|Due {0}, now past|支払日 {0} を過ぎています|납부일 {0} 지났어요
{0} 前繳|Pay by {0}|{0} までに支払い|{0}까지 납부
這期還沒繳|Not paid yet|今回分は未払い|이번 청구는 미납
這期繳清了|Paid in full|今回分は支払い済み|이번 청구 완납
這期沒有要繳的|Nothing to pay this time|今回の支払いはありません|이번엔 낼 금액이 없어요
之後又刷了 {0}|{0} since then|その後の利用 {0}|이후 사용 {0}
額度用了多少|Credit used|利用枠の使用率|한도 사용률
額度 {0}，還能刷 {1}|Limit {0}, {1} left|利用枠 {0}、残り {1}|한도 {0}, 남은 금액 {1}
繳卡費|Pay card|カード代を払う|카드값 내기
以前的餘額|Past balance|過去の残高|이전 잔액
一個月|1 month|1 か月|1개월
三個月|3 months|3 か月|3개월
一年|1 year|1 年|1년
餘額|Balance|残高|잔액
{0} 對過帳|Reconciled {0}|{0} に照合済み|{0} 잔액 맞춤
{0} 對過帳，補了 {1}|Reconciled {0}, adjusted {1}|{0} に照合、{1} を補正|{0} 맞춤, {1} 보정
{0} 對過帳，剛好對上|Reconciled {0}, matched|{0} に照合、ぴったり一致|{0} 맞춤, 딱 맞았어요
收進 {0}|In {0}|入 {0}|입금 {0}
付出 {0}|Out {0}|出 {0}|출금 {0}
{0}這個帳戶沒有進出|No activity in {0}|{0}は出入りなし|{0} 이 계좌에 내역이 없어요
存款|Savings|預金|예금
家用|Household|生活費|생활비
點|pts|ポイント|포인트
把之前的收支放進帳戶|Move earlier entries in|以前の記録を口座に入れる|이전 기록을 계좌에 넣기
加好「{0}」|Added “{0}”|「{0}」を追加しました|‘{0}’ 추가됨
有 {n} 筆記在這裡，帳會留著，只是不再屬於這個帳戶|{n} entries stay in your records, just without this account|{n} 件の記録は残りますが、この口座からは外れます|{n}건의 기록은 남고, 이 계좌와의 연결만 끊겨요
也可以改成封存|You can archive it instead|アーカイブにもできます|대신 보관할 수도 있어요
{n} 號|Day {n}|{n} 日|{n}일
照種類|By type|種類ごと|종류별
選分組|Choose a group|グループを選ぶ|그룹 선택
花樣|Pattern|柄|무늬
藏起餘額|Hide balance|残高を隠す|잔액 숨기기
這個帳戶的數字不顯示|Numbers here stay hidden|この口座の金額を表示しません|이 계좌의 금액을 표시하지 않아요
對方欠我多少（我欠的寫負的）|How much they owe me (minus if I owe)|貸している金額（借りはマイナス）|받을 금액 (갚을 돈은 마이너스)
和真的錢分開算|Kept apart from real money|実際のお金とは別に集計|실제 돈과 따로 계산
結帳日|Closing day|締め日|마감일
繳款日|Due day|支払日|납부일
信用額度|Credit limit|利用枠|신용 한도
條紋|Stripes|ストライプ|줄무늬
用照片|Use a photo|写真を使う|사진 사용
對帳「{0}」|Reconcile “{0}”|「{0}」の残高を照合|‘{0}’ 잔액 맞추기
對帳調整|Balance adjustment|残高の調整|잔액 조정
補了 {0}|Adjusted {0}|{0} を補正|{0} 보정
剛好對上|Matched|ぴったり一致|딱 맞았어요
這裡記的|Recorded here|ここの記録|여기 기록
卡片上實際欠多少（寫負的）|Actual card balance owed (as a minus)|カードの実際の未払い額（マイナスで）|실제 카드 미납액 (마이너스로)
實際有多少|Actual balance|実際の残高|실제 잔액
實際多出|Actually over by|実際のほうが多い|실제가 더 많음
實際少了|Actually short by|実際のほうが少ない|실제가 더 적음
{0} 對帳之後的|Since {0}|{0} の照合以降|{0} 이후
最近一個月的|Last month|直近 1 か月|최근 한 달
對過「{0}」|Reconciled “{0}”|「{0}」を照合しました|‘{0}’ 맞춤 완료
補記漏掉的|Add a missed entry|記録もれを追加|빠진 기록 추가
補一筆調整|Add an adjustment|調整を記録|조정 기록 추가
對完了|Done|照合完了|완료
都清了|All settled|精算済み|모두 정산됨
{0}要給{1}|{0} pays {1}|{0}→{1}|{0} → {1}
訂閱日曆|Subscribe|購読する|구독하기
不能關|Always on|オフにできません|끌 수 없음
還沒有共同帳本|No shared books yet|共有の家計簿はまだありません|아직 공동 장부가 없어요
家裡、旅行、室友一起花的錢，算得清楚|Home, trips, roommates: shared costs made clear|家族・旅行・ルームメイトの出費をきちんと精算|가족, 여행, 룸메이트와 쓴 돈을 깔끔하게
開一本|New book|新しい家計簿|새 장부
匯入別人給的|Import a shared one|もらったファイルを読み込む|받은 장부 가져오기
上鎖了|Locked|ロック中|잠김
和朋友的分帳|Splits with friends|友だちとの割り勘|친구와 나눈 비용
要給我 {0}|Owes me {0}|受け取り {0}|받을 돈 {0}
我要給 {0}|I owe {0}|支払い {0}|줄 돈 {0}
清了|Settled|精算済み|정산됨
還錢|Repay|返済|갚기
{0}要給我|{0} owes me|{0}からもらう|{0} → 나
我要給{0}|I owe {0}|{0}に渡す|나 → {0}
找不到這本帳|Book not found|この家計簿が見つかりません|장부를 찾을 수 없어요
看全部帳本|See all books|すべての家計簿を見る|모든 장부 보기
複製好了，貼給大家就行|Copied. Paste it to everyone|コピーしました。みんなに貼り付けるだけ|복사했어요. 붙여 넣어 공유하세요
怎麼結清|How to settle|精算のしかた|정산 방법
每個人|Everyone|みんな|각자
記幾筆之後，這裡會算好誰給誰|Add entries and see who pays whom|記録すると、誰が誰に払うか計算します|기록하면 누가 누구에게 줄지 계산해요
付了 {0}|Paid {0}|支払い {0}|낸 돈 {0}
分到 {0}|Share {0}|負担 {0}|부담 {0}
我分到|My share|自分の負担|내 몫
帳本設定|Book settings|家計簿の設定|장부 설정
要給別人|I owe|支払う額|줄 돈
別人要給我|Owed to me|受け取る額|받을 돈
改帳本|Edit book|家計簿を編集|장부 편집
算進我的收支|Count in my totals|自分の収支に含める|내 수입·지출에 포함
不算進我的收支|Leave out of my totals|自分の収支に含めない|내 수입·지출에서 제외
我的份會算進我的收支|My share now counts in my totals|自分の負担分を収支に含めます|내 몫이 수입·지출에 포함돼요
和我的收支分開|Kept apart from my totals|自分の収支と分けました|내 수입·지출과 분리했어요
進來要解鎖|Unlock to open|開くときロック解除|열 때 잠금 해제
刪除帳本|Delete book|家計簿を削除|장부 삭제
{0}分享的，只能看|Shared by {0}, view only|{0}からの共有・閲覧のみ|{0} 공유, 보기 전용
只能看|View only|閲覧のみ|보기 전용
先確認是你|Confirm it’s you|本人確認|본인 확인
帳本不鎖了|Book unlocked|家計簿のロックを解除|장부 잠금 해제
進來不用解鎖了|No unlock needed now|ロック解除は不要になりました|이제 잠금 해제가 필요 없어요
先設定收支的密碼|Set a money passcode first|先に収支のパスコードを設定|먼저 가계부 비밀번호를 설정하세요
帳本上鎖|Lock book|家計簿をロック|장부 잠금
下次進來要再解一次|Unlock again next time|次に開くときロック解除が必要です|다음에 열 때 다시 해제해야 해요
加一個人|Add a person|人を追加|사람 추가
名字或稱呼|Name or nickname|名前や呼び名|이름이나 별명
加了{0}，之前的帳不會重分|Added {0}. Earlier entries stay as they were|{0}を追加。以前の記録は分け直しません|{0} 추가. 이전 기록은 다시 나누지 않아요
裡面的 {n} 筆也會一起移到垃圾桶|Its {n} entries go to trash too|中の {n} 件もゴミ箱に移ります|안의 {n}건도 휴지통으로 옮겨요
刪除帳本「{0}」|Delete book “{0}”|家計簿「{0}」を削除|장부 ‘{0}’ 삭제
家庭|Family|家族|가족
室友|Roommates|ルームメイト|룸메이트
開一本共同帳本|New shared book|共有の家計簿を作る|공동 장부 만들기
開「{0}」|Create “{0}”|「{0}」を作成|‘{0}’ 만들기
開好「{0}」|Created “{0}”|「{0}」を作成しました|‘{0}’ 만들었어요
例如：家裡、京都五天|e.g. Home, Kyoto trip|例：わが家、京都 5 日間|예: 우리 집, 교토 여행
別人的手機上會看到這個名字|Others see this name|ほかの人にはこの名前で表示されます|다른 사람에게 이 이름으로 보여요
一起記的人|People in this book|一緒に記録する人|함께 기록할 사람
用什麼錢算|Currency|使う通貨|사용할 통화
只算我自己那份|Only my own share|自分の負担分だけ|내 몫만 계산
第 {n} 個人|Person {n}|{n} 人目|{n}번째 사람
拿掉這個人|Remove this person|この人を外す|이 사람 빼기
開始記|Start|記録を始める|기록 시작
把「{0}」的 {n} 筆做成檔案|Make a file of {n} entries from “{0}”|「{0}」の {n} 件をファイルにします|‘{0}’의 {n}건을 파일로 만들어요
對方在芝芝匯入，兩邊就會合在一起|They import it in Chizu and both sides merge|相手が芝芝で読み込むと、両方の記録がまとまります|상대가 치즈에서 가져오면 양쪽 기록이 합쳐져요
對方可以|They can|相手の権限|상대 권한
不含你的帳戶、餘額和收據照片|Your accounts, balances and receipt photos are left out|口座・残高・レシート写真は含みません|계좌, 잔액, 영수증 사진은 빠져요
檔案沒有加密，請只傳給一起記的人|The file isn’t encrypted. Send it only to people in this book|ファイルは暗号化されていません。一緒に記録する人だけに送ってください|파일은 암호화되지 않아요. 함께 기록하는 사람에게만 보내세요
沒有雲端同步，有新的帳要再傳一次|No cloud sync. Send again after new entries|クラウド同期はありません。新しい記録は送り直してください|클라우드 동기화가 없어요. 새 기록은 다시 보내세요
一起記|Can add|一緒に記録|함께 기록
這不是共同帳本的檔案|Not a shared book file|共有家計簿のファイルではありません|공동 장부 파일이 아니에요
這本帳沒有成員|This book has no members|メンバーがいません|구성원이 없어요
共同帳本|Shared book|共有の家計簿|공동 장부
更新 {n} 筆|{n} updated|{n} 件を更新|{n}건 업데이트
加了 {n} 筆|{n} added|{n} 件を追加|{n}건 추가
刪掉 {n} 筆|{n} deleted|{n} 件を削除|{n}건 삭제
你是哪一位|Which one are you?|あなたはどの人？|누구인가요?
{0}給你的|From {0}|{0}から|{0} 보냄
最近是 {0}|latest {0}|最新は {0}|최근 {0}
只能看，不能改|View only, no editing|閲覧のみ、編集不可|보기만 가능
匯入後可以一起記|You can add entries after importing|読み込むと一緒に記録できます|가져오면 함께 기록할 수 있어요
有 {n} 筆看不懂，會略過|{n} unreadable, will be skipped|読めない {n} 件は飛ばします|읽을 수 없는 {n}건은 건너뛰어요
改|Edit|編集|편집
看一下這 {n} 筆|Check these {n}|この {n} 件を確認|{n}건 확인하기
聽到 {n} 筆|Heard {n} entries|{n} 件聞き取りました|{n}건 들었어요
聽到這一筆|Heard this one|1 件聞き取りました|한 건 들었어요
沒聽出金額，改一下再按送出|No amount heard. Fix it, then send|金額が聞き取れません。直して送信|금액을 못 들었어요. 고쳐서 보내세요
現在不能用語音|Voice isn’t available now|いまは音声を使えません|지금은 음성을 쓸 수 없어요
付款截圖|Payment screenshot|支払いのスクショ|결제 스크린샷
一次好幾筆|Several at once|まとめて記録|여러 건 한 번에
匯入電子發票明細|Import e-invoices|電子レシート明細を読み込む|전자영수증 가져오기
其他記法|Other ways|ほかの記録方法|다른 기록 방법
記一筆，用一句話|Add with one sentence|ひとことで記録|한 문장으로 기록
拍照、截圖、一次好幾筆|Photo, screenshot, several|写真・スクショ・まとめて|사진·스크린샷·여러 건
正在聽，說完按一下停|Listening. Tap to stop|聞いています。終わったらタップ|듣는 중. 끝나면 누르세요
午餐 120、昨天計程車 230|午餐 120、昨天計程車 230 (in Chinese)|午餐 120、昨天計程車 230（中国語で）|午餐 120、昨天計程車 230 (중국어로)
停止聽|Stop listening|聞き取りを停止|듣기 중지
常記的|Frequent|よく記録するもの|자주 쓰는 항목
記 {n} 筆收支|Add {n} entries|{n} 件の収支を記録|수입·지출 {n}건 기록
記下 {n} 筆|Add {n}|{n} 件を記録|{n}건 기록
再加一列|Add a row|行を追加|줄 추가
收據照片|Receipt photo|レシートの写真|영수증 사진
第 {n} 筆要記|Entry {n} included|{n} 件目を記録する|{n}번째 기록함
第 {n} 筆不記|Entry {n} skipped|{n} 件目を記録しない|{n}번째 기록 안 함
拿掉第 {n} 筆|Remove entry {n}|{n} 件目を外す|{n}번째 빼기
哪來的|Where from|どこから|어디서 받은 돈
買了什麼|What you bought|買ったもの|무엇을 샀나요
第 {n} 筆名稱|Entry {n} name|{n} 件目の名前|{n}번째 이름
第 {n} 筆金額|Entry {n} amount|{n} 件目の金額|{n}번째 금액
分開記|Split items|品目ごとに記録|품목별로 기록
已經有一筆一樣的|Already recorded|同じ記録があります|같은 기록이 있어요
支出 {0}|Spent {0}|支出 {0}|지출 {0}
發票上的 QR Code 只放得下一部分品項，總額是對的|The QR code holds only some items. The total is right|QR コードには一部の品目しか入っていません。合計は正確です|QR 코드에는 일부 품목만 있어요. 합계는 맞아요
這張照片讀不了|Can’t read this photo|この写真は読み取れません|이 사진은 읽을 수 없어요
看不出金額|No amount found|金額が読み取れません|금액을 찾지 못했어요
靠近一點、拍正面再試|Move closer, shoot straight on and retry|近づいて正面から撮り直してください|가까이서 정면으로 다시 찍어 보세요
AI 讀的，金額和日期看一下對不對|Read by AI. Check amounts and dates|AI の読み取りです。金額と日付を確認してください|AI가 읽었어요. 금액과 날짜를 확인하세요
選的照片|Selected photo|選んだ写真|선택한 사진
正在找發票上的 QR Code|Looking for the QR code|QR コードを探しています|QR 코드를 찾는 중
正在辨識|Reading|読み取り中|읽는 중
要讀出截圖上的金額，會把圖片傳給你設定的 AI 服務|To read amounts, the image goes to the AI service you set up|金額を読むため、設定した AI サービスに画像を送ります|금액을 읽기 위해 설정한 AI 서비스로 이미지를 보내요
沒有找到電子發票的 QR Code|No e-invoice QR code found|電子レシートの QR コードが見つかりません|전자영수증 QR 코드를 찾지 못했어요
可以交給 AI 讀，圖片會傳給你設定的服務|AI can read it. The image goes to the service you set up|AI に読ませることもできます。画像は設定したサービスに送られます|AI가 읽을 수도 있어요. 이미지는 설정한 서비스로 전송돼요
「財務紀錄」目前沒有開放給 AI，要先到隱私與安全打開|“Money records” is off for AI. Turn it on in Privacy first|「お金の記録」は AI に公開されていません。プライバシー設定でオンにしてください|‘재무 기록’이 AI에 꺼져 있어요. 개인정보 설정에서 켜세요
用 AI 讀|Read with AI|AI で読む|AI로 읽기
去打開|Open settings|設定を開く|설정 열기
這個檔案不是電子發票明細|Not an e-invoice file|電子レシートの明細ではありません|전자영수증 파일이 아니에요
{n} 張發票|{n} invoice[s]|レシート {n} 枚|영수증 {n}장
有 {n} 張記過了，先沒有勾|{n} already recorded, left unticked|{n} 枚は記録済みのため未選択です|{n}장은 이미 기록되어 선택하지 않았어요
到財政部「電子發票整合服務平台」登入，查手機條碼載具的消費明細|Sign in to Taiwan’s E-Invoice Platform and open your barcode carrier’s purchases|台湾財政部の電子レシート（電子發票）サイトにログインし、モバイルバーコードの明細を開きます|대만 재정부 전자영수증 사이트에 로그인해 모바일 바코드 내역을 여세요
下載 CSV 檔|Download the CSV file|CSV ファイルをダウンロード|CSV 파일 다운로드
回來選那個檔案，看過再記|Come back, choose the file, review, then add|戻ってファイルを選び、確認して記録|돌아와 파일을 고르고 확인한 뒤 기록
登入和授權都在財政部網站上做，芝芝不會拿到你的密碼|You sign in on the government site. Chizu never sees your password|ログインと許可は財政部のサイトで行います。芝芝がパスワードを受け取ることはありません|로그인은 정부 사이트에서 해요. 치즈는 비밀번호를 받지 않아요
紙本發票直接拍 QR Code 就可以|For paper invoices, just photograph the QR code|紙のレシートは QR コードを撮るだけ|종이 영수증은 QR 코드를 찍으면 돼요
只看前幾名|Show fewer|上位だけ表示|상위만 보기
支出的樣子|Spending mix|支出の内訳|지출 구성
必要或想要照分類先分好，每一筆都能自己改|Need or want follows the category. Change any entry|必要・欲しいは分類で仮分けされ、1 件ずつ変更できます|필요·원함은 분류로 먼저 나뉘고, 기록마다 바꿀 수 있어요
浮動|Variable|変動|변동
必要|Need|必要|필요
自訂分析|Custom views|カスタム分析|맞춤 분석
和上個月一樣|Same as last month|先月と同じ|지난달과 같음
比上個月多 {0}|{0} more than last month|先月より {0} 多い|지난달보다 {0} 많음
比上個月少 {0}|{0} less than last month|先月より {0} 少ない|지난달보다 {0} 적음
這半年沒有|None in 6 months|この半年はなし|반년 동안 없음
{0}半年走勢|{0}, 6-month trend|{0}の半年の推移|{0} 반년 추이
把想留意的圈在一起，例如「咖啡＋手搖」|Group what you want to watch, like coffee + tea|気になる出費をまとめます。例：コーヒー＋お茶|지켜볼 지출을 묶어요. 예: 커피+음료
例如：咖啡和手搖|e.g. Coffee and tea|例：コーヒーとお茶|예: 커피와 음료
這些分類|These categories|この分類|이 분류
名稱裡有這些字|Names containing|名前に含む言葉|이름에 포함된 말
例如：拿鐵 珍奶|e.g. latte bubble tea|例：ラテ タピオカ|예: 라떼 버블티
這些標籤|These tags|このタグ|이 태그
目前有 {n} 筆符合|{n} match now|現在 {n} 件が該当|현재 {n}건 해당
目前沒有符合的|Nothing matches yet|該当なし|해당 없음
拿掉了，帳都還在|Removed. Entries are untouched|外しました。記録はそのまま|뺐어요. 기록은 그대로예요
外幣|Foreign currency|外貨|외화
多花|Overspent|使いすぎ|초과 지출
比例|Share|割合|비율
每個月|Every month|毎月|매월
商家|Shops|お店|가게
{0} 年收支回顧|{0} money review|{0} 年の収支まとめ|{0}년 가계 돌아보기
目前餘額|Current balance|現在の残高|현재 잔액
收支報告|Money report|収支レポート|가계 보고서
沒有匯出成功|Export failed|書き出せませんでした|내보내지 못했어요
格式|Format|形式|형식
哪段時間|Period|期間|기간
每一筆一列，可以再匯回來|One row per entry, can be imported back|1 件 1 行。読み込み直せます|기록마다 한 줄, 다시 가져올 수 있어요
明細、每月、分類、帳戶分開放|Separate sheets: entries, months, categories, accounts|明細・月別・分類・口座をシート分け|내역·월별·분류·계좌를 시트로 나눔
在列印視窗選「儲存為 PDF」|Choose “Save as PDF” when printing|印刷画面で「PDF に保存」を選択|인쇄 창에서 ‘PDF로 저장’ 선택
自己選|Custom|自分で選ぶ|직접 선택
哪一本|Which book|どの家計簿|어느 장부
我的收支|My money|自分の収支|내 가계부
匯出收支|Export money|収支を書き出す|가계부 내보내기
分期|Installments|分割払い|할부
例如：筆電、冰箱|e.g. Laptop, fridge|例：パソコン、冷蔵庫|예: 노트북, 냉장고
例如：音樂、雲端空間|e.g. Music, cloud storage|例：音楽、クラウド容量|예: 음악, 클라우드
這是|Type|種類|종류
一般固定|Regular|通常の固定|일반 고정
總共多少|Total|合計額|총액
已經繳了|Already paid|支払い済み|이미 낸 회차
開始記之前繳過的|Paid before you started tracking|記録を始める前の分|기록 전에 낸 것
每期多少|Per payment|1 回の金額|회당 금액
免費試用中|Free trial|無料お試し中|무료 체험 중
開始扣款前三天會提醒|Reminds you 3 days before billing|課金の 3 日前にお知らせ|결제 3일 전에 알려 드려요
開始扣款|Billing starts|課金開始|결제 시작
一起分的人|Split with|一緒に払う人|함께 내는 사람
加一起分的人|Add someone to split|一緒に払う人を追加|함께 낼 사람 추가
另一種繳法的價錢|Other billing price|別の支払い方法の料金|다른 결제 주기 금액
管理網址|Manage link|管理ページ|관리 주소
我出 {0}|I pay {0}|自分の分 {0}|내 몫 {0}
改年繳要多少|Yearly price|年払いの料金|연간 결제 금액
改月繳要多少|Monthly price|月払いの料金|월간 결제 금액
填了就會幫你比|Fill in to compare|入力すると比較します|입력하면 비교해 드려요
年繳|Yearly|年払い|연간 결제
月繳|Monthly|月払い|월간 결제
年繳 {0}|Yearly {0}|年払い {0}|연간 {0}
月繳 {0}|Monthly {0}|月払い {0}|월간 {0}
兩種一樣|Same either way|どちらも同じ|둘 다 같음
改年繳一年省 {0}|Yearly saves {0} a year|年払いで年 {0} お得|연간 결제로 1년에 {0} 절약
改月繳一年省 {0}|Monthly saves {0} a year|月払いで年 {0} お得|월간 결제로 1년에 {0} 절약
現在這樣一年省 {0}|Current plan saves {0} a year|今のままで年 {0} お得|지금 방식이 1년에 {0} 절약
{n} 日|day {n}|{n} 日|{n}일
取消了|Cancelled|解約済み|해지됨
分帳加起來要等於總額|Shares must add up to the total|割り勘の合計を総額に合わせてください|나눈 금액의 합이 총액과 같아야 해요
店家、標籤、分帳、收據|Shop, tags, split, receipt|お店・タグ・割り勘・レシート|가게·태그·나누기·영수증
別人付的，不動你的帳戶|Paid by someone else. Your account stays the same|ほかの人の支払い。口座は変わりません|다른 사람이 냈어요. 내 계좌는 그대로예요
學校|School|学校|학교
必要嗎|Need or want|必要？|필요한 지출?
記在哪本|Which book|どの家計簿に|어느 장부에
發票 {0}|Invoice {0}|レシート番号 {0}|영수증 {0}
已退 {0}|Refunded {0}|返金済み {0}|환불됨 {0}
看原本那筆|See original|元の記録を見る|원래 기록 보기
用掉了|Spent|使いました|사용함
存到了|Reached|達成|달성
還差 {0}|{0} to go|あと {0}|{0} 남음
存了幾成|Progress|達成率|달성률
存錢目標|Savings goals|貯金の目標|저축 목표
想存什麼|Saving for something|何のために貯める|무엇을 위해 모을까요
存到多少，小屋就蓋到哪裡|The house grows as you save|貯めた分だけ家が建ちます|모은 만큼 집이 지어져요
想存什麼？存到多少，小屋就蓋到哪裡|Saving for something? The house grows as you save|何のために貯める？貯めた分だけ家が建ちます|무엇을 모을까요? 모은 만큼 집이 지어져요
完成的 {n} 個|{n} done|完了 {n} 件|완료 {n}개
沒有存這麼多|You haven’t saved that much|そんなに貯まっていません|그만큼 모으지 않았어요
存|Save|貯める|저축
拿出|Withdrew|引き出し|꺼냄
拿出 {0}|Withdrew {0}|{0} を引き出し|{0} 꺼냄
「{0}」存到了|“{0}” reached|「{0}」を達成|‘{0}’ 달성
存了 {0}|Saved {0}|{0} を貯金|{0} 저축
拿掉一筆存錢紀錄|Remove a savings entry|貯金の記録を削除|저축 기록 삭제
每個月存 {0}，{1} 前剛好|{0} a month gets there by {1}|毎月 {0} で {1} に間に合います|매달 {0}씩 {1}까지 딱 맞아요
存還是拿|Save or withdraw|貯める・引き出す|저축 또는 꺼내기
多少|Amount|金額|금액
存進去|Save|貯める|넣기
拿|Take|引き出す|꺼내기
不用記|Don’t record|記録しない|기록 안 함
一起記轉帳，從|Also record transfer from|振替も記録：出金元|이체도 기록: 출금
一起記轉帳，到|Also record transfer to|振替も記録：入金先|이체도 기록: 입금
另一邊是「{0}」|The other side is “{0}”|相手側は「{0}」|상대 계좌는 ‘{0}’
拿掉這筆|Remove this|この記録を削除|이 기록 삭제
繼續存|Keep saving|貯金を続ける|계속 저축
改目標|Edit goal|目標を編集|목표 편집
開始時就有的|Starting amount|はじめからある分|처음부터 있던 금액
加目標「{0}」|Add goal “{0}”|目標「{0}」を追加|목표 ‘{0}’ 추가
開始存「{0}」|Saving for “{0}”|「{0}」の貯金を開始|‘{0}’ 저축 시작
帳戶裡的錢和記過的帳都不會動|Your accounts and entries stay untouched|口座のお金や記録は変わりません|계좌와 기록은 그대로예요
為了什麼|What for|何のため|무엇을 위해
例如：沖繩旅行、新相機|e.g. Okinawa trip, new camera|例：沖縄旅行、新しいカメラ|예: 오키나와 여행, 새 카메라
要存多少|Goal amount|目標額|목표 금액
想在哪天前存到|Target date|いつまでに|언제까지
蓋哪一棟|Which house|建てる家|지을 집
現在已經有|Already saved|いまある分|이미 모은 금액
沒有就空著|Leave blank if none|なければ空欄|없으면 비워 두세요
每個月約 {0}|About {0} a month|毎月およそ {0}|매달 약 {0}
錢放在哪|Kept in|お金の置き場所|보관할 곳
選了就能順便記轉帳|Lets you record transfers too|選ぶと振替も記録できます|고르면 이체도 함께 기록돼요
開始存|Start saving|貯金を始める|저축 시작
{0} 等 {n} 樣|{0} + more ({n} items)|{0} ほか計 {n} 点|{0} 외 총 {n}개
我的份|My share|自分の分|내 몫
不開放|Off|許可しない|허용 안 함
/ 月|/ mo|/ 月|/ 월
/ 年|/ yr|/ 年|/ 년
/ 週|/ wk|/ 週|/ 주
{n} 點|{n} pts|{n} ポイント|{n}포인트
平均 {n}|Avg {n}|平均 {n}|평균 {n}
固定 {n}%，浮動 {o}%|Fixed {n}%, variable {o}%|固定 {n}%、変動 {o}%|고정 {n}%, 변동 {o}%
必要 {n}%，想要 {o}%|Need {n}%, want {o}%|必要 {n}%、欲しい {o}%|필요 {n}%, 원함 {o}%
要 4 到 8 個數字|Use 4 to 8 digits|数字 4〜8 桁で|숫자 4~8자리로 입력하세요
太好猜了，換一個|Too easy to guess. Try another|推測されやすいので別の番号に|추측하기 쉬워요. 다른 걸로 하세요
等 {n} 秒再試|Try again in {n} s|{n} 秒後にもう一度|{n}초 후에 다시 시도
芝芝收支|Chizu Money|芝芝の収支|치즈 가계부
沒有設定成功|Setup failed|設定できませんでした|설정하지 못했어요
這一類算|Count as|この分類の扱い|이 분류는
記帳、預算、訂閱、共同帳本|Spending, budgets, subscriptions, shared books|家計簿・予算・サブスク・共有|기록, 예산, 구독, 공동 장부
拍發票或收據|Scan a receipt|レシートを撮る|영수증 찍기
拍收據、發票|Scan a receipt|レシートを撮る|영수증 찍기
收據、發票|Receipt|レシート|영수증
一次記好幾筆|Add several at once|まとめて記録|여러 건 한 번에 기록
新的存錢目標|New savings goal|新しい貯金の目標|새 저축 목표
存到多少、還差多少|Saved so far and what’s left|貯まった額と残り|모은 금액과 남은 금액
整筆 {0}|Total {0}|全体 {0}|전체 {0}
「{0}」的一筆|An entry in “{0}”|「{0}」の記録|‘{0}’의 기록
全退|Refunded|全額返金|전액 환불
退一部分|Part refunded|一部返金|일부 환불
收支上鎖了|Money is locked|収支はロック中|가계부가 잠겨 있어요
這次沒有認出來，用密碼也可以|Not recognised. You can use the passcode|認識できませんでした。パスコードも使えます|인식하지 못했어요. 비밀번호로도 열 수 있어요
密碼不對|Wrong passcode|パスコードが違います|비밀번호가 달라요
用 Face ID 或指紋|Use Face ID or fingerprint|Face ID・指紋を使う|Face ID나 지문 사용
確認是你|Confirm it’s you|本人確認|본인 확인
兩次不一樣|They don’t match|一致しません|서로 달라요
4 到 8 個數字|4 to 8 digits|数字 4〜8 桁|숫자 4~8자리
再打一次|Type it again|もう一度入力|다시 입력
鎖住的是畫面，資料本身沒有另外加密|This locks the screen. The data itself isn’t encrypted|画面のロックです。データ自体は暗号化されません|화면만 잠겨요. 데이터 자체는 암호화되지 않아요
忘記密碼沒辦法找回，只能清掉這台裝置的資料再從備份還原|A forgotten passcode can’t be recovered. You’d have to clear this device and restore a backup|忘れると復元できません。この端末のデータを消してバックアップから戻すしかありません|잊으면 찾을 수 없어요. 이 기기의 데이터를 지우고 백업에서 복원해야 해요
隱私與備份|Privacy & backup|プライバシーとバックアップ|개인정보와 백업
收支密碼|Money passcode|収支のパスコード|가계부 비밀번호
鎖好了，離開之後會自動上鎖|Locked. It relocks when you leave|設定しました。離れると自動でロック|잠갔어요. 나가면 자동으로 잠겨요
不鎖了|Lock removed|ロックを解除しました|잠금을 껐어요
可以用 Face ID 或指紋打開了|Face ID or fingerprint now works|Face ID・指紋で開けます|이제 Face ID나 지문으로 열 수 있어요
這台裝置沒有設定成功|Couldn’t set up on this device|この端末では設定できませんでした|이 기기에서 설정하지 못했어요
打開收支要輸入密碼|Ask for a passcode to open|開くときパスコードを入力|열 때 비밀번호 입력
數字換成圓點，首頁也一樣|Show dots instead, on Home too|金額を点で表示。ホームも同じ|숫자를 점으로 표시, 홈에서도 적용
修改收支|Edit money|収支の変更|가계부 수정
AI 讀取收支|AI reads money|AI が収支を読む|AI 가계부 읽기
AI 修改收支|AI edits money|AI が収支を変更|AI 가계부 수정
加密備份|Encrypted backup|暗号化バックアップ|암호화 백업
只備份收支，用你設的密碼加密|Backs up money only, encrypted with your password|収支だけを、設定したパスワードで暗号化|가계부만 비밀번호로 암호화해 백업해요
收據照片不包含在內|Receipt photos aren’t included|レシート写真は含みません|영수증 사진은 포함되지 않아요
做一份備份|Make a backup|バックアップを作る|백업 만들기
從備份還原|Restore|バックアップから戻す|백업에서 복원
資料存在這台裝置|Data stays on this device|データはこの端末にあります|데이터는 이 기기에 있어요
Face ID 或指紋|Face ID or fingerprint|Face ID・指紋|Face ID·지문
離開多久後上鎖|Lock after|ロックするまで|잠그는 시점
更換|Change|変更|변경
換一個密碼|New passcode|新しいパスコード|새 비밀번호
AI 看不到任何一筆|AI can’t see any entry|AI は記録を見られません|AI는 기록을 볼 수 없어요
每段對話第一次會問你|Asks once per chat|会話ごとに最初に確認|대화마다 처음에 물어봐요
每次先給你看差別|Shows changes first each time|毎回、変更点を先に表示|매번 바뀔 내용을 먼저 보여 줘요
先打開讀取，才能修改|Allow reading first|先に読み取りをオンに|먼저 읽기를 켜세요
你有開同步，收支也會跟著同步|Sync is on, so money syncs too|同期がオンなので収支も同期されます|동기화가 켜져 있어 가계부도 동기화돼요
這不是收支的備份檔|Not a money backup file|収支のバックアップではありません|가계부 백업 파일이 아니에요
還原收支備份|Restore money backup|収支のバックアップを復元|가계부 백업 복원
至少 8 個字|At least 8 characters|8 文字以上|8자 이상
備份好了，密碼記得另外收好|Backed up. Keep the password somewhere safe|バックアップしました。パスワードは別に保管を|백업했어요. 비밀번호는 따로 보관하세요
備份密碼|Backup password|バックアップのパスワード|백업 비밀번호
忘記這個密碼，備份就打不開了|Forget it and the backup can’t be opened|忘れるとバックアップを開けません|잊으면 백업을 열 수 없어요
加密並存檔|Encrypt and save|暗号化して保存|암호화해 저장
還原 {n} 筆資料？|Restore {n} items?|{n} 件を復元しますか？|{n}건을 복원할까요?
{0} 的備份|Backup from {0}|{0} のバックアップ|{0} 백업
沒有的會加回來，同一筆留比較新的|Missing items return. Newer versions stay|ない記録を戻し、同じ記録は新しいほうを残します|없는 항목은 추가하고, 같은 항목은 최신 것을 남겨요
還原|Restore|復元|복원
還原收支備份之前|Before restoring money|収支を復元する前|가계부 복원 전
加回 {n} 筆|{n} restored|{n} 件を戻しました|{n}건 복원
誰一起分|Split with whom|誰と割り勘|누구와 나눌까요
新的名字|New name|新しい名前|새 이름
平分|Equally|均等|똑같이
照比例|By ratio|割合で|비율로
各自金額|By amount|金額で|금액으로
平分、照比例、幫人代墊|Equal, by ratio, or covering for others|均等・割合・立て替え|똑같이, 비율, 대신 내기
和誰分|Split with|割り勘する|나눌 사람
怎麼分|How to split|分け方|나누는 방법
不分帳|Don’t split|割り勘しない|나누지 않기
{0}有分|{0} included|{0}を含む|{0} 포함
{0}沒有分|{0} not included|{0}を含まない|{0} 제외
份|parts|口|몫
{0}多少|{0}’s amount|{0}の金額|{0} 금액
補給我|Add to me|自分に足す|내 몫에 더하기
多了 {0}|{0} over|{0} 多い|{0} 초과
{n} 人分|Split {n} ways|{n} 人で割り勘|{n}명이 나눔
幫忙墊 {0}|Covered {0}|立て替え {0}|대신 낸 돈 {0}
{0}付的|Paid by {0}|{0}が支払い|{0} 결제
改還錢紀錄|Edit repayment|返済の記録を編集|갚은 기록 편집
記還錢|Record repayment|返済を記録|갚은 돈 기록
{0}還{1}|{0} repaid {1}|{0}→{1}返済|{0} → {1} 갚음
收到|Received|受け取り|받음
收到 {0}|Received {0}|{0} を受け取り|{0} 받음
還了 {0}|Repaid {0}|{0} を返済|{0} 갚음
從哪裡付|Pay from|支払い元|어디서 낼까요
退回 {0}|Refunded {0}|{0} を返金|{0} 환불
原本|Original|元の金額|원래 금액
退多少|Refund amount|返金額|환불 금액
會從「{0}」的支出扣掉，不算收入|Taken off “{0}” spending, not counted as income|「{0}」の支出から引き、収入にはしません|‘{0}’ 지출에서 빼고, 수입으로 치지 않아요
{0} 退款|Refunded {0}|{0} 返金|{0} 환불
退款：{0}|Refund: {0}|返金：{0}|환불: {0}
最多還能退 {0}|Up to {0} left to refund|返金できるのは {0} まで|최대 {0}까지 환불 가능
退到哪裡|Refund to|返金先|환불받을 곳
離開的人|Former member|抜けた人|나간 사람
現金流|Cash flow|資金の流れ|현금 흐름
AI 工具|AI tools|AI ツール|AI 도구
影音會員|Streaming|動画・音楽|영상·음악
遊戲|Games|ゲーム|게임
雲端服務|Cloud|クラウド|클라우드
軟體|Software|ソフト|소프트웨어
算成訂閱|Move to subscriptions|サブスクに移す|구독으로 옮기기
用了「{0}」|Used “{0}”|「{0}」を使った|‘{0}’ 사용
取消「{0}」|Cancel “{0}”|「{0}」を解約|‘{0}’ 해지
重新訂閱「{0}」|Resubscribe to “{0}”|「{0}」を再開|‘{0}’ 다시 구독
這一次已經記過了|Already recorded|今回分は記録済み|이번 건은 이미 기록했어요
提前記這一次|Record this one early|今回分を先に記録|이번 건 미리 기록
跳過一次，下次 {0}|Skipped. Next {0}|1 回飛ばし。次は {0}|한 번 건너뜀. 다음 {0}
沒有了|none left|もうありません|더 없음
重新訂閱|Resubscribe|再開する|다시 구독
重新訂閱了|Resubscribed|再開しました|다시 구독했어요
繼續了|Resumed|再開しました|다시 시작했어요
停用了|Paused|停止しました|멈췄어요
用不到了|Don’t need it|使わなくなった|필요 없어짐
太貴|Too pricey|高い|비싸서
換別家|Switched|ほかに乗り換え|다른 곳으로
只是試用|Just trying|お試しだった|체험만
先停一陣子|Taking a break|しばらく休む|잠시 쉬기
取消紀錄留在「取消的」|Kept under “Cancelled”|「解約済み」に残ります|‘해지한 구독’에 남아 있어요
這裡只停止記帳和提醒|This only stops records and reminders|ここでは記録と通知だけ止まります|여기서는 기록과 알림만 멈춰요
要真的停止扣款，請先到服務那邊取消|To stop billing, cancel with the service first|課金を止めるには、サービス側で解約してください|결제를 멈추려면 서비스에서 먼저 해지하세요
可以不選|Optional|選ばなくても OK|선택 안 해도 돼요
還能用到|Usable until|使える期限|사용 가능 기한
我已經取消了|I’ve cancelled it|解約しました|해지했어요
打開管理網址|Open manage page|管理ページを開く|관리 페이지 열기
{0}像是訂閱|{0} looks like a subscription|{0}はサブスクのようです|{0} 구독 같아요
移過來就能看種類、試用和價格變動|Move it to track type, trial and price|移すと種類・お試し・料金の変化が見られます|옮기면 종류, 체험, 가격 변화를 볼 수 있어요
移過來|Move|移す|옮기기
不是|No|違う|아니요
移了 {n} 個|Moved {n}|{n} 件を移しました|{n}개 옮김
不是訂閱|Not a subscription|サブスクではない|구독 아님
還沒有訂閱|No subscriptions yet|サブスクはまだありません|아직 구독이 없어요
影音、AI、雲端空間、遊戲月卡，放在一起看|Streaming, AI, cloud, games: all in one place|動画・AI・クラウド・ゲームをまとめて|영상, AI, 클라우드, 게임을 한곳에서
加訂閱|Add subscription|サブスクを追加|구독 추가
{n} 個訂閱，每月約|{n} subscription[s], per month about|サブスク {n} 件、毎月およそ|구독 {n}개, 매달 약
試用中|On trial|お試し中|체험 중
有 {n} 個外幣訂閱還沒設匯率，沒有算進來|{n} foreign subscription[s] without a rate, not counted|為替未設定の外貨サブスク {n} 件は含まれていません|환율이 없는 외화 구독 {n}개는 빠져 있어요
免費試用|Free trial|無料お試し|무료 체험
{0}開始扣 {1}|{1} starts {0}|{0}から {1}|{0}부터 {1}
每月 {0}|{0} a month|毎月 {0}|매달 {0}
{n} 天沒用|Unused {n} day[s]|{n} 日使っていません|{n}일째 안 씀
很久沒用|Unused for a while|しばらく使っていない|오래 안 씀
{0} 之後就沒有記過使用，每月約 {1}|No use logged since {0}, about {1} a month|{0} から使用記録なし、毎月およそ {1}|{0} 이후 사용 기록 없음, 매달 약 {1}
有在用|Still using|使っている|쓰고 있어요
記下了|Noted|記録しました|기록했어요
換個繳法比較省|Cheaper billing|支払い方法でお得に|결제 방식 바꾸면 절약
取消的|Cancelled|解約済み|해지한 구독
{0} 取消|Cancelled {0}|{0} 解約|{0} 해지
還能用到 {0}|usable until {0}|{0} まで使えます|{0}까지 사용 가능
試用中，{0}開始扣款|On trial, billing starts {0}|お試し中、{0}から課金|체험 중, {0}부터 결제
{0}自動記一筆|Auto-recorded {0}|{0}に自動で記録|{0} 자동 기록
和 {n} 個人分|Split with {n}|{n} 人と割り勘|{n}명과 나눔
付過 {n} 次|Paid {n} time[s]|支払い {n} 回|{n}회 결제
這個月用了 {n} 天|Used {n} day[s] this month|今月 {n} 日使用|이번 달 {n}일 사용
上次用是 {0}|Last used {0}|最後に使ったのは {0}|마지막 사용 {0}
有在用嗎|Still using it?|使っていますか|쓰고 있나요?
平均一天約 {0}|About {0} a day|1 日あたり約 {0}|하루 평균 약 {0}
按了才會記，用來整理不常用的|Logged only when you tap|押したときだけ記録。整理の目安に|누를 때만 기록돼요
今天用了|Used today|今日使った|오늘 썼어요
價格變動|Price changes|料金の変化|가격 변화
{0} 以前|Before {0}|{0} 以前|{0} 이전
漲了 {0}|Up {0}|{0} 値上げ|{0} 인상
降了 {0}|Down {0}|{0} 値下げ|{0} 인하
扣款紀錄|Charges|支払い履歴|결제 기록
還沒有分期|No installments yet|分割払いはまだありません|아직 할부가 없어요
記下總額和期數，就知道還剩多少|Enter total and count to see what’s left|総額と回数を入れると残りがわかります|총액과 회차를 적으면 남은 금액이 보여요
加分期|Add installment|分割払いを追加|할부 추가
已繳 {0}|Paid {0}|支払い済み {0}|낸 금액 {0}
繳完了|Paid off|完済|완납
下一期 {0}|Next {0}|次回 {0}|다음 {0}
還沒繳完|Left to pay|残りの支払い|남은 할부
每月要繳|Per month|毎月の支払い|매달 낼 금액
繳完的 {n} 個|{n} paid off|完済 {n} 件|완납 {n}개
繳了 {n} 期，共 {o} 期|{n} of {o} paid|{o} 回中 {n} 回支払い済み|{o}회 중 {n}회 납부
繳了幾期|Payments made|支払った回数|낸 회차
總額|Total|総額|총액
已繳|Paid|支払い済み|낸 금액
每期|Each|1 回|회당
共繳了 {0}|Paid {0} in all|合計 {0} 支払い|총 {0} 납부
還剩 {n} 期|{n} left|残り {n} 回|{n}회 남음
還剩 {n} 期，{0} 繳完|{n} left, done {0}|残り {n} 回、{0} に完済|{n}회 남음, {0} 완납
繳過的|Payments|支払い履歴|납부 기록
第 {n} 期|No. {n}|{n} 回目|{n}회차
繳這一期|Pay this one|今回分を払う|이번 회차 내기
提前繳清|Pay off early|一括で完済|미리 완납
繳清「{0}」|Pay off “{0}”|「{0}」を完済|‘{0}’ 완납
繳清了|Paid off|完済しました|완납했어요
這次付多少|Pay now|今回の支払い額|이번에 낼 금액
照原本還要 {0}|{0} left as planned|予定どおりなら残り {0}|원래대로면 {0} 남음
收支上鎖了，先到收支管理打開|Money is locked. Unlock it there first|収支はロック中です。収支管理で開いてください|가계부가 잠겨 있어요. 먼저 열어 주세요
每一筆都要有金額|Every entry needs an amount|すべてに金額が必要です|모든 기록에 금액이 필요해요
要說記哪幾筆|Say which entries to add|記録する内容を教えてください|무엇을 기록할지 말해 주세요
一次最多 100 筆|Up to 100 at once|一度に 100 件まで|한 번에 100건까지
查固定收支|View recurring|固定収支を見る|고정 수입·지출 보기
記退款|Record refund|返金を記録|환불 기록
「{0}」退 {1}|Refund {1} on “{0}”|「{0}」{1} 返金|‘{0}’ {1} 환불
找不到這筆支出|Entry not found|この支出が見つかりません|이 지출을 찾을 수 없어요
「{0}」退回 {1}|“{0}” refunded {1}|「{0}」{1} を返金|‘{0}’ {1} 환불됨
存進目標|Save to goal|目標に貯める|목표에 저축
沒有「{0}」這個存錢目標|No goal called “{0}”|「{0}」という目標はありません|‘{0}’ 목표가 없어요
存了|Saved|貯金しました|저축함
「{0}」免費試用{1}結束|“{0}” free trial ends {1}|「{0}」の無料お試しは{1}終了|‘{0}’ 무료 체험 {1} 종료
續費|renews|更新|갱신
「{0}」{1}續費|“{0}” renews {1}|「{0}」{1}更新|‘{0}’ {1} 갱신
不想續訂的話，記得先取消|Cancel first if you don’t want to continue|続けない場合は先に解約を|계속하지 않으려면 먼저 해지하세요
「{0}」{1}是繳款日|“{0}” is due {1}|「{0}」の支払日は{1}|‘{0}’ {1} 납부일
繳完記得回來記一筆|Record it here once paid|支払ったら記録を忘れずに|낸 뒤 기록해 두세요
現在上鎖|Lock now|今すぐロック|지금 잠그기
這本帳上鎖了|This book is locked|この家計簿はロック中|이 장부는 잠겨 있어요
浮動支出|Variable spending|変動費|변동 지출
在上面打「午餐 120」試試看|Try typing “午餐 120” above|上に「午餐 120」と入力してみてください|위에 ‘午餐 120’을 입력해 보세요
收支上鎖了，點標題打開|Money is locked. Tap the title to open|収支はロック中。タイトルをタップして開く|가계부가 잠겨 있어요. 제목을 눌러 여세요
還沒有存錢目標|No savings goals yet|貯金の目標はまだありません|아직 저축 목표가 없어요
還沒有目標|No goals yet|目標はまだありません|아직 목표가 없어요
花最多的月份|Highest month|いちばん使った月|가장 많이 쓴 달
花最少的月份|Lowest month|いちばん少ない月|가장 적게 쓴 달
最常買|Bought most|よく買うもの|가장 자주 산 것
{n} 次，共 {0}|{n} time[s], {0} total|{n} 回、合計 {0}|{n}회, 총 {0}
最常花錢的店|Most visited shop|よく使うお店|가장 자주 간 가게
連續沒花錢|No-spend streak|使わなかった連続日数|연속 무지출
記了|Recorded|記録|기록
今年到現在花了|Spent this year|今年の支出|올해 쓴 돈
這一年花了|Spent that year|この年の支出|그해 쓴 돈
比前一年同期多 {0}|{0} more than last year|前年同期より {0} 多い|전년 같은 기간보다 {0} 많음
比前一年同期少 {0}|{0} less than last year|前年同期より {0} 少ない|전년 같은 기간보다 {0} 적음
有 {n} 天花了錢|Spent on {n} day[s]|{n} 日お金を使いました|{n}일 돈을 썼어요
先加帳戶|Add an account first|先に口座を追加|먼저 계좌를 추가하세요
知道手上有多少，才推得出接下來夠不夠|Your balance is needed for the forecast|手持ちがわかると今後を予測できます|지금 가진 돈을 알아야 예측할 수 있어요
接下來 {n} 天|Next {n} days|今後 {n} 日|앞으로 {n}일
{0} 大約剩這些|About this much left on {0}|{0} にはこのくらい残ります|{0} 예상 잔액
最低是 {0} 的 {1}|lowest {1} on {0}|最低は {0} の {1}|최저는 {0} {1}
現在手上|On hand now|今の手持ち|지금 가진 돈
平常花費|Usual spending|ふだんの支出|평소 지출
現在手上＝現金、銀行、電子支付，扣掉信用卡欠的|On hand = cash, bank and e-wallets, minus card debt|今の手持ち＝現金・銀行・電子マネーからカード未払いを引いた額|지금 가진 돈 = 현금, 은행, 간편결제에서 카드 미납을 뺀 금액
這是推算，不是保證|An estimate, not a promise|あくまで予測です|예상일 뿐 보장은 아니에요
照這樣，{0} 前後會不夠|At this rate you’d run short around {0}|このままだと {0} ごろに足りなくなります|이대로면 {0}쯤 부족해져요
大約剩|About left|残りの目安|예상 잔액
算進平常花費|Include usual spending|ふだんの支出を含める|평소 지출 포함
不算|Not counted|含めない|제외
記滿 14 天才算得出來|Needs 14 days of records|14 日分の記録が必要です|14일치 기록이 필요해요
平常一天約 {0}，是最近 {n} 天的平均|Usually about {0} a day, averaged over {n} days|ふだんは 1 日約 {0}（直近 {n} 日の平均）|평소 하루 약 {0} (최근 {n}일 평균)
已經排好的|Scheduled|予定ずみ|예정된 항목
加上房租和薪水，推得更準|Add rent and pay for a better estimate|家賃や給料を入れると正確になります|월세와 월급을 넣으면 더 정확해요
必要還是想要|Need or want|必要か欲しいか|필요 또는 원함
改訂閱|Edit subscription|サブスクを編集|구독 편집
改分期|Edit installment|分割払いを編集|할부 편집
匯入更新|Import updates|更新を読み込む|업데이트 가져오기
多少天|How long|期間|기간
現在這種繳法一年省 {0}|This billing saves {0} a year|今の支払い方法で年 {0} お得|지금 방식이 1년에 {0} 절약
`;
