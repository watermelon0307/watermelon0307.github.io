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
核對清單|Review entries|明細を確認|내역 확인
合計只供核對，請補上交易明細。|Add the individual entries to check this total.|合計を確認するため、明細を追加してください。|합계를 확인하려면 거래 내역을 추가하세요.
請核對第 {n} 行的用途與金額。|Check the description and amount on line {n}.|{n} 行目の用途と金額を確認してください。|{n}번째 줄의 용도와 금액을 확인하세요.
一次最多 2000 字，請分段貼上。|Paste up to 2,000 characters at a time.|一度に貼り付けられるのは 2000 文字までです。|한 번에 2000자까지 붙여넣을 수 있어요.
記一筆，用一句話|Add with one sentence|ひとことで記録|한 문장으로 기록
拍照、截圖、一次好幾筆|Photo, screenshot, several|写真・スクショ・まとめて|사진·스크린샷·여러 건
正在聽，說完按一下停|Listening. Tap to stop|聞いています。終わったらタップ|듣는 중. 끝나면 누르세요
午餐 120、昨天計程車 230|Lunch 120, taxi 230|ランチ 120、タクシー 230|점심 120, 택시 230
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
在上面打「午餐 120」試試看|Try typing “Lunch 120” above|上に「ランチ 120」と入力してみてください|위에 ‘점심 120’을 입력해 보세요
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
小金庫|My Wallet|お財布|내 지갑
起司錢包|Cheese Wallet|チーズウォレット|치즈 지갑
芝芝記帳中心|Cheese Money|チーズの家計簿|치즈 가계부
淨資產|Net worth|純資産|순자산
待付款|Due|支払予定|미지급
累計支出|Total spent|支出合計|누적 지출
剩餘 {0}|Left {0}|残り {0}|남은 예산 {0}
日均可用|Per day|1日あたり|하루 가용액
日均可用 {0}|{0} per day|1日 {0}|하루 {0}
未計入上鎖帳本的交易|Locked books excluded|ロックした帳簿は除外|잠긴 가계부 제외
設定預算|Set budget|予算設定|예산 설정
每月與分類額度|Monthly limits|月・分類ごとの上限|월별·분류별 한도
記帳中心|Ledger|家計簿|가계부
訂閱管家|Subscriptions|サブスク管理|구독 관리
起司存錢罐|Saving jars|貯金箱|저금통
複製到筆記|Copy to notes|ノートにコピー|노트에 복사
複製到芝芝筆記|Copy to Chizhi Notes|芝芝ノートにコピー|치즈 노트에 복사
當日心得|Thoughts for the day|今日の感想|오늘의 소감
顯示交易金額|Include amounts|取引金額を含める|거래 금액 포함
收據預覽|Receipt preview|領収書のプレビュー|영수증 미리보기
收據照片可能顯示金額或付款資料。|Receipt images may show amounts or payment details.|領収書の画像に金額や支払い情報が写っている場合があります。|영수증 사진에 금액이나 결제 정보가 보일 수 있어요.
上方文字與勾選的收據會成為一篇獨立筆記，可在芝芝搜尋。錢包上鎖後筆記仍然可見。共同帳本的交易不會複製。|The text and selected receipts go into a searchable note. It stays visible when the wallet is locked. Shared transactions are excluded.|上の文章と選択した領収書は検索できる独立したノートになります。ウォレットをロックしても表示されます。共有帳簿の取引は含まれません。|위 내용과 선택한 영수증을 검색 가능한 별도 노트로 저장해요. 지갑을 잠가도 노트는 보입니다. 공유 가계부의 거래는 제외돼요.
確認建立筆記|Create note|ノートを作成|노트 만들기
已新增一篇筆記|Note created|ノートを作成しました|노트를 만들었어요
複製手帳到筆記|Copy journal to notes|日記をノートにコピー|일기를 노트에 복사
請重新確認要複製的內容。|Review the content again before copying.|コピーする内容をもう一度確認してください。|복사할 내용을 다시 확인해 주세요.
資料已經變更或上鎖，請重新開啟手帳。|The data changed or was locked. Reopen the journal.|データが変更またはロックされました。日記を開き直してください。|데이터가 변경되었거나 잠겼어요. 일기를 다시 열어 주세요.
這份手帳已存到筆記|This entry is already in Notes|この日記はノートに保存済みです|이미 노트에 저장된 일기예요
標題、文字和收據都相同。|The title, text and receipts match.|タイトル、文章、領収書が一致します。|제목, 내용, 영수증이 모두 일치해요.
消費手帳|Money journal|お買い物日記|소비 일기
物品管理|My things|持ち物|물건 관리
多人分帳|Split bills|割り勘|더치페이
專案成本|Project costs|プロジェクト費用|프로젝트 비용
AI 財務工作台|AI workspace|AI 家計ツール|AI 가계부 도구
其餘分類|Other groups|その他の分類|기타 분류
消費分布|Spending|支出の内訳|지출 분포
看統計|View stats|統計を見る|통계 보기
芝芝財務助手|Money assistant|家計アシスタント|가계부 도우미
查帳|Ask|帳簿を検索|장부 조회
查看待確認帳單|Review imports|未確認の明細を見る|확인할 내역 보기
我的帳本|My books|帳簿一覧|내 가계부
消費日曆|Calendar|支出カレンダー|소비 달력
匯入帳單|Import|明細取込|내역 가져오기
今日帳單|Today|今日の明細|오늘 내역
最近交易|Recent activity|最近の取引|최근 거래
錢包工具|Wallet tools|ウォレットツール|지갑 도구
匯入紀錄|Import history|取込履歴|가져오기 내역
記帳與核對|Record & review|記帳と照合|기록 및 확인
掃描記帳|Scan receipt|レシート読取|영수증 스캔
掃描|Scan|スキャン|스캔
銀行卡包|My cards|カード一覧|내 카드
銀行卡|Cards|カード|카드
待繳帳單|Bills due|支払予定|납부 예정
存錢罐|Savings|貯金箱|저금통
選取帳單檔案|Choose files|明細ファイルを選択|명세서 파일 선택
CSV、Excel、PDF、圖片與郵件|CSV, Excel, PDF, images and email|CSV、Excel、PDF、画像、メール|CSV, Excel, PDF, 사진 및 이메일
最多 6 個，共 25 MB|Up to 6 files, 25 MB total|6件まで、合計25 MB|파일 6개, 총 25 MB까지
可拖入檔案或貼上截圖|Drop files or paste a screenshot here|ファイルをドロップ、またはスクショを貼り付け|여기에 파일을 놓거나 스크린샷을 붙여넣으세요
請先遮住完整卡號、密碼和驗證碼。|Cover card numbers, passwords and verification codes first.|カード番号・パスワード・認証コードを先に隠してください。|카드 번호, 비밀번호, 인증 번호를 먼저 가려 주세요.
其他來源|Other sources|その他の取り込み元|다른 가져오기 방법
電子發票平台下載的明細檔|Records downloaded from an invoice portal|電子領収書サイトの明細ファイル|전자 영수증 사이트에서 받은 명세서
電子收據|Email receipt|メールの領収書|이메일 영수증
選取郵件檔|Choose an email file|メールファイルを選択|메일 파일 선택
選取郵件檔或授權讀取單封收據|Choose an email file or grant access to one receipt|メールファイルを選択、または領収書1件の読み取りを許可|메일을 선택하거나 영수증 한 건만 읽도록 허용
付款通知|Payment notification|支払い通知|결제 알림
貼上通知，或在相容裝置選擇來源|Paste a notification or select a source on supported devices|通知を貼り付けるか、対応端末で取り込み元を選択|알림을 붙여넣거나 지원 기기에서 출처 선택
指定聊天內容|Chat excerpt|チャットの抜粋|채팅 일부
從選取的文字產生草稿|Create drafts from selected text|選んだ文章から下書きを作成|선택한 글에서 초안 생성
雲端帳單|Cloud statement|クラウドの明細|클라우드 명세서
單次授權，選取雲端硬碟中的檔案|Choose a cloud file with one-time access|一度だけ許可してクラウドからファイルを選択|일회성 권한을 주고 클라우드 파일 선택
對帳與紀錄|Reconciliation and history|照合と履歴|대조 및 기록
銀行流水核對|Reconcile statement|銀行明細と照合|은행 거래 내역 대조
選定帳戶，比對已記帳的項目和差額|Compare a statement against recorded transactions|口座を選んで登録済み明細との差額を確認|계좌를 선택해 기록한 내역과 차액 비교
查看及撤銷未修改的批次|Review batches and undo unedited imports|取り込み履歴を確認し、未編集のものを取り消す|가져온 기록을 살펴보고 수정하지 않은 항목 되돌리기
待確認帳單 · {n} 筆|For review · {n}|確認待ち · {n} 件|확인 대기 · {n}건
顯示金額後才能預覽檔案。|Show amounts before previewing files.|金額を表示してからファイルを確認してください。|금액을 표시한 후 파일을 확인하세요.
請選擇支援的帳單、圖片或郵件檔。|Choose a supported statement, image or email file.|対応する明細、画像、メールを選んでください。|지원하는 명세서, 이미지, 이메일을 선택하세요.
請先預覽或清空已選檔案。|Preview or clear your previous selection first.|先に選択中のファイルを確認するか、選択を解除してください。|먼저 선택한 파일을 확인하거나 선택을 해제하세요.
已選檔案|Selected files|選択中のファイル|선택한 파일
清空選取|Clear selection|選択を解除|선택 해제
移除第 {n} 個檔案|Remove file {n}|{n} 番目のファイルを外す|파일 {n} 삭제
另有 {n} 個不支援的檔案。|{n} unsupported file[s] skipped.|未対応のファイル {n} 件を除外しました。|지원하지 않는 파일 {n}개를 건너뛰었습니다.
匯入中心|Import files|ファイル取込|파일 가져오기
銀行對帳|Reconcile|口座照合|거래 대조
語音記帳|Dictate|音声で記帳|음성 입력
批量記帳|Bulk entry|一括記帳|일괄 입력
財務日曆|Calendar|家計カレンダー|가계부 달력
發票管理|Receipts|領収書|영수증 관리
收入管理|Earnings|収入管理|수입 관리
卡片帳單|Card bills|カード明細|카드 청구서
分期紀錄|Installments|分割払い|할부 내역
生活與資產|Life & assets|暮らしと資産|생활과 자산
起司銀行|Cheese Bank|チーズ銀行|치즈 은행
訂單管理|Orders|注文管理|주문 관리
優惠券|Coupons|クーポン|쿠폰
願望清單|Wish list|欲しいもの|위시리스트
退款追蹤|Refunds|返金状況|환불 추적
保固管理|Warranties|保証管理|보증 관리
價格紀錄|Price history|価格履歴|가격 기록
禮品卡|Gift cards|ギフトカード|기프트카드
AA 分帳|Split bills|割り勘|비용 분담
報銷中心|Expenses|経費精算|경비 정산
借還款|Money owed|貸し借り|빌린 돈·빌려준 돈
全部帳戶|All accounts|全口座|전체 계좌
實用計算|Calculators|各種計算|계산 도구
計算機|Calculator|電卓|계산기
折扣計算|Discounts|割引計算|할인 계산
單價比較|Unit prices|単価比較|단가 비교
工時計算|Work hours|勤務時間|근무 시간
分析與規劃|Insights & planning|分析と計画|분석 및 계획
預算管理|Budgets|予算管理|예산 관리
未來現金流|Forecast|現金収支予測|현금 흐름 예측
AI 財務助手|AI money assistant|AI 家計アシスタント|AI 가계부 도우미
AI 助手|AI assistant|AI アシスタント|AI 도우미
報表庫|Reports|レポート一覧|보고서 모음
報表匯出|Export reports|レポート出力|보고서 내보내기
個人設定|Preferences|個人設定|개인 설정
財務自動化|Wallet rules|家計の自動化|재무 자동화
隱私空間|Private space|プライベート|비공개 공간
資料與安全|Data & security|データと安全|데이터 및 보안
操作歷史|Activity log|操作履歴|작업 내역
錢包小組件|Wallet widgets|家計ウィジェット|지갑 위젯
小組件|Widgets|ウィジェット|위젯
回收站|Trash|ゴミ箱|휴지통
自訂工具|Custom tools|ツールを編集|도구 편집
我的錢包|My wallet|マイウォレット|내 지갑
會員與虹幣|Plan & credits|会員情報と虹コイン|멤버십 및 무지개 코인
禮品卡與交通卡|Gift & transit cards|ギフト・交通カード|기프트카드 및 교통카드
購物管家|Shopping|お買い物管理|쇼핑 관리
待確認帳單|To review|確認待ち|확인 대기
我的銀行卡|Cards|マイカード|내 카드
借還與報銷|Loans & expenses|貸し借り・経費精算|대여 및 비용 정산
錢包回收站|Wallet trash|家計簿のゴミ箱|지갑 휴지통
全部工具|All tools|ツール|도구 모음
帳單|Bills|明細|거래
固定支出|Bills|固定費|고정 지출
我的帳戶|My accounts|口座一覧|내 계좌
新增銀行卡|Add card|カードを追加|카드 추가
新增帳戶|Add account|口座を追加|계좌 추가
修改帳戶|Edit account|口座を編集|계좌 수정
帳戶名稱|Account name|口座名|계좌 이름
財務分析|Insights|家計分析|가계 분석
核對帳單|Review bills|明細照合|내역 확인
銀行帳戶|Bank account|銀行口座|은행 계좌
帳單工具|Bill tools|明細ツール|내역 도구
購物訂單|Orders|注文履歴|주문 내역
私密帳本|Private books|非公開の帳簿|비공개 가계부
加費用|Add bill|費用を追加|비용 추가
預計收入|Expected income|収入予定|예상 수입
快速記帳|Quick entry|かんたん記帳|빠른 입력
拍照記帳|Photo entry|写真で記帳|사진 입력
AI 記帳|AI entry|AI 記帳|AI 입력
確認記帳|Save entries|記帳する|기록 확인
存到待確認|Save for review|確認待ちに保存|검토 목록에 저장
匯出帳單|Export|明細を書き出す|거래 내보내기
資產工具|Asset tools|資産ツール|자산 도구
資產淨值|Net worth|純資産|순자산
錢包排列|View|並び方|보기 방식
卡疊|Stack|重ねる|겹치기
信用卡繳款|Card payments|カードのお支払い|카드 대금 납부
卡片樣式|Card style|カード表示|카드 스타일
自訂配色與卡片|Colors & cards|色とカード|색상과 카드
設計卡面|Design card|カードをデザイン|카드 꾸미기
亮面|Gloss|光沢|유광
珠光|Pearl|パール|펄
霧面|Matte|マット|무광
找不到原照片，請重新匯入。|Import the original photo again.|元の写真を再度読み込んでください。|원본 사진을 다시 가져오세요.
插畫|Artwork|イラスト|일러스트
我的照片|My photo|自分の写真|내 사진
卡片質感|Finish|質感|재질
卡面來源|Cover|カード画像|카드 배경
插畫封面|Artwork|イラスト|일러스트 배경
縮放|Zoom|拡大縮小|확대/축소
照片縮放|Photo zoom|写真の拡大縮小|사진 확대 및 축소
拖曳照片調整位置|Drag to reposition|写真をドラッグして移動|사진을 끌어 위치 조절
重設取景|Reset crop|位置をリセット|자르기 초기화
匯入照片|Import photo|写真を読み込む|사진 가져오기
選擇照片|Choose photo|写真を選択|사진 선택
像素|Pixel|ドット絵|픽셀
暗黑|Dark|ダーク|다크
櫻花|Blossom|桜|벚꽃
森林|Forest|森|숲
錢包主題|Wallet theme|ウォレットのテーマ|지갑 테마
獨立錢包|Standalone wallet|単体版ウォレット|독립형 지갑
安裝錢包|Install wallet|ウォレットをインストール|지갑 설치
開啟獨立頁面|Open standalone wallet|単体版を開く|독립형 지갑 열기
現在正使用獨立錢包。|You’re using the standalone wallet.|単体版ウォレットを使用中です。|독립형 지갑을 사용 중이에요.
從選單或分享選「加到主畫面」或「安裝」。|In the browser menu or Share, choose “Add to Home Screen” or “Install”.|共有かメニューから「ホーム画面に追加」または「インストール」を選びます。|브라우저의 메뉴나 공유에서 ‘홈 화면에 추가’ 또는 ‘설치’를 선택하세요.
先開啟獨立頁面，再從瀏覽器選單或分享加到主畫面。|Open the standalone wallet, then add it to your home screen from the browser menu or Share.|単体版を開き、共有かメニューからホーム画面に追加します。|독립형 지갑을 연 뒤 메뉴나 공유에서 홈 화면에 추가하세요.
同一儲存空間共用芝芝帳本。換裝置或 App 前，請先做加密備份。|Chizu shares books in the same storage. Make an encrypted backup before switching apps or devices.|芝芝と同じ保存先なら帳簿は共通です。切り替え前に暗号化バックアップを作成してください。|치즈와 같은 저장소에서 장부를 공유해요. 전환 전에 암호화 백업을 만드세요.
可離線使用|Available offline|オフラインで利用可能|오프라인 사용 가능
可離線使用，正在下載更新|Available offline, downloading update|オフライン利用可、更新中|오프라인 사용 가능, 업데이트 다운로드 중
可離線使用，正在下載更新 · {n}%|Available offline, updating · {n}%|オフライン利用可、更新中 · {n}%|오프라인 사용 가능, 업데이트 중 · {n}%
準備離線資料中|Preparing offline files|オフライン用データを準備中|오프라인 파일 준비 중
準備離線資料中 · {n}%|Preparing offline files · {n}%|オフライン用データを準備中 · {n}%|오프라인 파일 준비 중 · {n}%
離線檔案|Offline files|オフライン用ファイル|오프라인 파일
稍後自動續傳|Resuming shortly|まもなく自動で再開します|곧 자동으로 재개됩니다
連上網路後自動續傳|Resumes when online|接続が戻ると自動で再開します|연결되면 자동으로 재개됩니다
離線下載中斷|Offline download paused|オフライン用のダウンロードを中断しました|오프라인 다운로드 일시 중지
這個環境未啟用離線安裝|Offline installation is unavailable here|ここではオフライン用にインストールできません|여기서는 오프라인 설치를 사용할 수 없어요
有新版本可套用|Update ready|更新の準備ができました|업데이트 준비 완료
檢查更新|Check for updates|更新を確認|업데이트 확인
未發現新版本|No updates found|新しいバージョンはありません|새 버전이 없습니다
檢查失敗，仍可離線使用|Check failed. Still available offline.|確認できませんでした。引き続きオフラインで使用できます。|확인 실패. 오프라인에서는 계속 사용할 수 있어요.
更新中斷，仍可離線使用|Update interrupted. Still available offline.|更新が中断されました。引き続きオフラインで使用できます。|업데이트 중단. 오프라인에서는 계속 사용할 수 있어요.
套用更新|Apply update|更新を適用|업데이트 적용
繼續下載|Resume download|ダウンロードを再開|다운로드 계속
請連上網路再試|Connect to the internet and try again|オンラインで再試行してください|인터넷에 연결한 뒤 다시 시도하세요
離線準備完成後，可下載裝置讀字。|Once offline setup finishes, you can download the on-device reader.|オフライン準備完了後に文字認識をダウンロードできます。|오프라인 준비가 끝나면 기기 내 문자 인식 파일을 받을 수 있어요.
繁中與英文可離線辨識。|Traditional Chinese and English text recognition works offline.|繁体字中国語と英語の文字認識をオフラインで使えます。|번체 중국어와 영어 인식을 오프라인에서 사용할 수 있어요.
正在下載及核對讀字檔案…|Downloading and checking recognition files…|文字認識ファイルをダウンロードして確認中…|문자 인식 파일 다운로드 및 확인 중…
正在更新讀字檔案…|Updating recognition files…|文字認識ファイルを更新中…|문자 인식 파일 업데이트 중…
連線後可下載裝置讀字。|Go online to download the on-device reader.|オンラインで文字認識をダウンロードできます。|연결되면 기기 내 문자 인식 파일을 받을 수 있어요.
支援繁中與英文。照片只在裝置上辨識。|Read Traditional Chinese and English. Photos stay on this device.|繁体字中国語と英語に対応。画像は端末内だけで処理します。|번체 중국어와 영어를 지원해요. 사진은 기기에서만 처리해요.
下載裝置讀字 · {n} MB|Download reader · {n} MB|文字認識を追加 · {n} MB|문자 인식 다운로드 · {n} MB
移除讀字檔案|Remove reader files|文字認識ファイルを削除|문자 인식 파일 삭제
取消下載|Cancel download|ダウンロードを中止|다운로드 취소
空間不足，請先釋放裝置空間。|Free up space on your device and try again.|端末の空き容量を増やしてください。|기기의 저장 공간을 확보해 주세요.
無法移除，請稍後再試。|Couldn’t remove the files. Try again later.|削除できませんでした。後でもう一度お試しください。|삭제하지 못했어요. 나중에 다시 시도하세요.
下載未完成，請檢查連線後重試。|Download incomplete. Check your connection and try again.|ダウンロードできませんでした。接続を確認して再試行してください。|다운로드를 완료하지 못했어요. 연결을 확인한 뒤 다시 시도하세요.
資料與隱私|Data & privacy|データとプライバシー|데이터 및 개인정보
收支分類|Categories|収支の分類|수입 및 지출 분류
幣別與結算日|Currency & closing date|通貨と締め日|통화 및 결산일
回芝芝首頁|Back to Chizu|ホームへ戻る|치즈 홈으로
同卡幣別|Card balances|カードの通貨|카드 통화
同卡加幣別|Add currency|通貨を追加|통화 추가
同卡切換幣別|Switch currency|通貨を切り替え|통화 전환
滑動卡片|Cards|カード|카드
銀行卡操作|Card actions|カード操作|카드 작업
銀行卡檢視|Card view|カード表示|카드 보기
卡片設定|Card settings|カード設定|카드 설정
交易明細|Transactions|取引明細|거래 내역
資料只依記帳與手動匯入更新，未連接銀行。|Manual entries and imported files only. No bank connection.|記帳データと手動取込のみ。銀行とは接続していません。|직접 입력한 기록과 가져온 파일만 사용합니다. 은행에 연결하지 않습니다.
上一張卡|Previous card|前のカード|이전 카드
下一張卡|Next card|次のカード|다음 카드
收好你的第一張卡|Add your first card|最初のカードを追加|첫 카드 추가
為已有的卡片設定名稱、尾號和餘額。無需提供完整卡號，也不會連接銀行。|Enter a name, the last four digits and the balance of a card you have. No full card number or bank connection is needed.|お持ちのカードの名前、下4桁、残高を入力してください。カード番号全体の入力や銀行への接続は不要です。|보유한 카드 이름, 끝 네 자리와 잔액을 입력하세요. 전체 번호나 은행 연결은 필요 없어요.
列表|List|リスト|목록
儲蓄卡|Debit|デビット|체크카드
活期存款|Checking|普通預金|입출금 계좌
定期存款|Term deposit|定期預金|정기예금
調整餘額|Adjust balance|残高調整|잔액 수정
本期待還款|Amount due|今回の請求額|이번 청구액
歷史帳單|Past statements|過去の明細|이전 명세서
已還款|Paid|支払済み|납부 완료
退回與抵扣|Credits|返金と相殺|환불 및 차감
未出帳|Unbilled|未確定|미청구
本期帳單|Statement|今月の明細|이번 명세서
最近紀錄|Recent entries|最近の記録|최근 기록
未連接銀行|No bank connection|銀行と未接続|은행 미연결
精簡首頁|Compact home|ホームをシンプルに|간결한 홈
展開收支|Show income and expenses|収支を表示|수입과 지출 펼치기
收起收支|Hide income and expenses|収支を折りたたむ|수입과 지출 접기
收起收入、支出與結餘，可隨時展開。|Hide income, expenses and the balance. Expand any time.|収入・支出・収支を隠します。いつでも再表示できます。|수입과 지출, 잔액을 접었다가 언제든 펼칠 수 있어요.
本週支出|Spent this week|今週の支出|이번 주 지출
帳本封面|Book cover|帳簿の表紙|가계부 표지
可使用照片或插畫|Choose a photo or illustration|写真やイラストが使えます|사진이나 일러스트를 쓸 수 있어요
更換封面|Change cover|表紙を変更|표지 변경
設計封面|Design cover|表紙を作成|표지 꾸미기
內頁配色|Page color|ページの色|속지 색상
內頁樣式|Page style|ページのスタイル|속지 스타일
儲存帳本後才會保留照片。交換帳本時不會附上封面。|Photos are kept only after saving the book. The cover stays private when sharing.|写真は帳簿の保存時に残ります。帳簿の交換に表紙は含まれません。|가계부를 저장하면 사진도 저장돼요. 공유하는 가계부에는 표지가 포함되지 않아요.
套用封面|Apply cover|表紙を適用|표지 적용
帳本已更新，請重新開啟。|This book has changed. Reopen it to continue.|帳簿が更新されました。開き直してください。|가계부가 변경되었어요. 다시 열어 주세요.
備份的帳本設定有誤，尚未寫入。|The backup has invalid ledger settings. Nothing was written.|バックアップの帳簿設定が正しくありません。何も書き込まれていません。|백업의 가계부 설정이 올바르지 않아 데이터를 저장하지 않았어요.
帳號已變更，請重新預覽。|Account changed. Preview again.|アカウントが変わりました。もう一度プレビューしてください。|계정이 변경되었어요. 다시 미리 보세요.
帳號已變更，請重新備份。|Account changed. Back up again.|アカウントが変わりました。バックアップをやり直してください。|계정이 변경되었어요. 다시 백업해 주세요.
備份含有無法辨識的照片，尚未寫入。|A photo in the backup could not be read. Nothing was written.|バックアップに読み取れない写真があります。何も書き込まれていません。|백업에 읽을 수 없는 사진이 있어 데이터를 저장하지 않았어요.
照片與本機內容不符，請核對備份。|A photo differs from the local file. Check the backup.|写真が端末のデータと異なります。バックアップを確認してください。|기기의 사진과 일치하지 않아요. 백업을 확인해 주세요.
交易範本|Transaction templates|取引テンプレート|거래 템플릿
從舊帳建立|From history|履歴から作成|기존 거래에서 생성
常用交易|Frequent transactions|よく使う取引|자주 사용하는 거래
保留金額|Keep amount|金額を記憶|금액 저장
自填金額|Enter amount|金額を入力|직접 금액 입력
交易名稱|Transaction name|取引名|거래 이름
交易類型|Transaction type|取引の種類|거래 유형
範本金額|Template amount|テンプレートの金額|템플릿 금액
存為範本|Save as template|テンプレートとして保存|템플릿으로 저장
已存入交易範本|Saved to transaction templates|取引テンプレートに保存しました|거래 템플릿에 저장했어요
套用範本|Use template|テンプレートを使う|템플릿 적용
還沒有交易範本|No transaction templates|取引テンプレートはまだありません|아직 거래 템플릿이 없어요
搜尋交易名稱、商家或標籤|Search names, shops or tags|名前・店・タグを検索|거래명, 상점, 태그 검색
儲存範本|Save template|テンプレートを保存|템플릿 저장
修改範本|Edit template|テンプレートを編集|템플릿 수정
移除範本|Remove template|テンプレートを削除|템플릿 삭제
選擇交易|Choose a transaction|取引を選ぶ|거래 선택
這本帳的範本|Templates for this book|この帳簿のテンプレート|이 가계부의 템플릿
套用時會使用當天日期。收據、備註、對帳編號與匯率不會複製。|Uses today's date. Receipts, notes, references and rates are left out.|今日の日付が入ります。領収書・メモ・照合番号・レートはコピーされません。|오늘 날짜를 사용해요. 영수증, 메모, 대조 번호, 환율은 복사하지 않아요.
原帳戶已停用，請先修改範本。|This account is inactive. Edit the template first.|元の口座が無効です。テンプレートを編集してください。|기존 계좌가 비활성화되었어요. 먼저 템플릿을 수정해 주세요.
移除這個範本？|Remove this template?|このテンプレートを削除しますか？|이 템플릿을 삭제할까요?
已記下的交易會保留。|Existing transactions are kept.|記録済みの取引は残ります。|기존 거래는 유지됩니다.
選擇個人帳本中的收入、支出或轉帳。|Choose income, spending or a transfer from a personal book.|個人帳簿の収入・支出・振替を選んでください。|개인 가계부에서 수입, 지출 또는 이체를 선택하세요.
點選範本帶入今天的日期，確認金額後再記帳。|Select a template for today and check the amount before saving.|テンプレートで今日の日付を入力し、金額を確認してから保存します。|템플릿을 선택하면 오늘 날짜가 입력돼요. 금액을 확인하고 저장하세요.
請先解除金額隱藏再查看交易範本。|Show amounts to see transaction templates.|取引テンプレートを見るには金額を表示してください。|금액 숨기기를 해제하면 거래 템플릿을 볼 수 있어요.
請填寫金額，或關閉「保留金額」。|Enter an amount or turn off Keep amount.|金額を入力するか「金額を記憶」をオフにしてください。|금액을 입력하거나 금액 저장을 끄세요.
找帳本、幣別或成員|Find a book, currency or member|帳簿・通貨・メンバーを検索|가계부, 통화, 구성원 검색
帳本類型|Book type|帳簿の種類|가계부 유형
改用清單|List view|リスト表示|목록 보기
顯示封面|Show covers|表紙を表示|표지 보기
沒有符合條件的帳本|No matching books|一致する帳簿はありません|일치하는 가계부가 없어요
款|Due|支払予定|미지급
財務紀錄或這本帳尚未開放給 AI。可離線自行填寫。|AI access to financial records or this book is off. You can enter the details offline.|財務記録またはこの帳簿への AI アクセスはオフです。オフラインで入力できます。|AI가 재무 기록 또는 이 장부에 접근할 수 없어요. 오프라인으로 직접 입력할 수 있어요.
請確認帳本及帳戶是否可以使用。|Check that the book and account are available.|帳簿と口座が使用可能か確認してください。|장부와 계정을 사용할 수 있는지 확인하세요.
請確認帳本是否可以編輯。|Check that you can edit this book.|この帳簿を編集できるか確認してください。|이 장부를 편집할 수 있는지 확인하세요.
記一筆分帳|Split an expense|割り勘を記録|분할 지출 기록
共用收據|Shared receipts|共有レシート|공유 영수증
明細只記入專案，不動個人帳戶。|Entries stay in the project. Personal balances won’t change.|明細はプロジェクトにのみ記録され、個人口座の残高は変わりません。|프로젝트에만 기록되며 개인 계좌 잔액은 바뀌지 않아요.
專案帳本無法使用個人帳戶。|Project books cannot use personal accounts.|プロジェクト帳簿では個人口座は使えません。|프로젝트 장부에서 개인 계좌를 사용할 수 없어요.
退款或轉帳需要核對。請先存到待確認，再配對原交易或檢查帳戶。|Save these drafts for review, then match the refund or check the transfer accounts.|確認待ちに保存してから、返金の元の取引または振替先の口座を確認してください。|확인 대기 목록에 저장한 다음 환불 원거래 또는 이체 계좌를 확인하세요.
可能是轉帳，請補選帳戶|Possible transfer. Select the accounts.|振替の可能性があります。口座を選択してください。|이체일 수 있어요. 계좌를 선택하세요.
第 {n} 筆幣別|Currency for entry {n}|{n} 件目の通貨|{n}번째 항목의 통화
跨幣別轉帳請從「記一筆」填寫實際到帳金額。|For transfers between currencies, use New entry to enter the actual amount received.|異なる通貨間の振替は「記録」で実際の入金額を入力してください。|통화 간 이체는 새 기록에서 실제 입금액을 입력하세요.
報表與說明分頁，金額可計算。|Separate report and reference sheets. Amounts remain numeric.|集計表と説明をシートごとに保存します。金額は計算に使えます。|보고서와 설명을 각각의 시트에 저장해요. 금액은 계산할 수 있어요.
開啟列印預覽。可選擇列印或另存 PDF。|Preview to print or save as a PDF.|印刷プレビューから印刷または PDF 保存ができます。|인쇄 미리보기에서 인쇄하거나 PDF로 저장할 수 있어요.
保留欄位、期間與數字，方便再次整理。|Keep the columns, date range and numbers for reuse.|再利用できるように列、期間、数値を保存します。|다시 정리할 수 있도록 열, 기간, 숫자를 보존해요.
匯出報表|Export report|レポートを書き出す|보고서 내보내기
報表或權限已變動，請重新確認後再匯出。|The report or permissions changed. Review again before exporting.|レポートまたは権限が変わりました。書き出す前に再度ご確認ください。|보고서 또는 권한이 변경됐어요. 다시 확인한 후 내보내세요.
報表格式|Report format|レポートの形式|보고서 형식
只匯出目前報表的全部列，不含展開的交易明細。檔案未加密。|Includes all report rows without the underlying transactions. The file is unencrypted.|レポートの全行を書き出します。展開した取引明細は含まれません。ファイルは暗号化されません。|펼친 거래 내역을 제외한 보고서의 모든 행을 내보내요. 파일은 암호화되지 않아요.
列印／存成 PDF|Print or save PDF|印刷・PDF 保存|인쇄 또는 PDF 저장
匯出其他格式|Other export formats|その他の書き出し形式|다른 형식으로 내보내기
報表說明|About this report|このレポートについて|보고서 설명
資料筆數|Records|件数|기록 수
統計方式|Calculation method|集計方法|계산 방법
不支援的格式|Unsupported format|未対応の形式|지원하지 않는 형식
沒有符合條件的紀錄。|No matching records.|一致する記録はありません。|조건에 맞는 기록이 없어요.
配對轉帳|Match a transfer|振替を照合|이체 매칭
只核對本人帳戶之間的轉帳。兩份流水須屬同一帳本，日期相隔三天以內。|Match transfers between your own accounts in the same ledger, up to three days apart.|同じ帳簿内のご本人名義の口座間振替を照合します。日付の差は3日以内です。|본인 계좌 사이의 이체만 매칭해요. 같은 장부 내에서 날짜 차이가 3일 이내여야 해요.
轉出總額|Total debited|引落総額|총 출금액
實際到帳|Received|受取額|입금액
選擇轉入流水|Select a deposit|入金明細を選択|입금 내역 선택
選擇轉出流水|Select a withdrawal|出金明細を選択|출금 내역 선택
找帳戶、日期或金額|Account, date or amount|口座・日付・金額で検索|계좌, 날짜 또는 금액
沒有符合的流水|No matching entries|一致する明細はありません|일치하는 내역이 없어요
請核對帳戶、日期、幣別及重複項目。|Check the account, date, currency and possible duplicates.|口座、日付、通貨と重複項目を確認してください。|계좌, 날짜, 통화, 중복 내역을 확인하세요.
已含手續費|Fee included|内訳の手数料|포함된 수수료
只填轉出總額裡已扣的費用。另列的費用請分開記。|Enter only fees included in the debit. Record other fees separately.|引落額に含まれる分だけ入力してください。別に請求された分は別途記録します。|출금 총액에 포함된 비용만 입력하세요. 별도 비용은 따로 기록하세요.
確認合併|Confirm merge|まとめる|합치기 확인
請核對帳戶、帳本、日期與收付方向。|Check accounts, ledger, dates and transfer direction.|口座、帳簿、日付、入出金の向きを確認してください。|계좌, 장부, 날짜와 입출금 방향을 확인하세요.
手續費必須小於轉出總額，請核對小數位數。|Check decimal places and make sure the fee is less than the debit.|小数点以下の桁数を確認し、手数料を引落総額未満にしてください。|수수료는 총 출금액보다 작아야 해요. 소수점 자릿수를 확인하세요.
到帳金額與手續費相加必須等於轉出總額。|The deposit plus its fee must equal the total debit.|受取額と手数料の合計は引落総額と同額にしてください。|입금액과 수수료를 합한 금액이 총 출금액과 같아야 해요.
轉入日期|Deposit date|入金日|입금일
轉入發票|Deposit invoice|入金のレシート|입금 영수증
轉入編號|Deposit reference|入金番号|입금 번호
轉入金額|Amount received|入金額|입금액
轉入幣別|Receiving currency|受取通貨|입금 통화
請核對實際到帳的金額、幣別和日期。|Check the amount, currency and deposit date.|受取額、通貨、入金日を確認してください。|입금액, 통화, 날짜를 확인하세요.
請等轉入帳戶收到款項再確認。|Wait until the deposit arrives before confirming.|入金後に確定してください。|입금된 후에 확인하세요.
向芝芝查帳|Ask Chizu about spending|芝芝に家計を聞く|치즈에게 가계부 물어보기
查帳問題|Ask about transactions|家計の質問|거래 관련 질문
這個月花了多少錢？|How much did I spend this month?|今月はいくら使った？|이번 달에 얼마 썼어?
本機查詢，不會送出帳目。|Searches stay on this device.|この端末内で検索します。|이 기기에서만 조회해요.
常用問題|Common questions|よくある質問|자주 묻는 질문
自訂報表|Custom report|カスタムレポート|맞춤 보고서
調整條件|Edit filters|条件を変更|필터 수정
查帳條件|Search filters|絞り込み条件|조회 필터
全部日期|All dates|すべての日付|모든 날짜
開始日|Start date|開始日|시작일
結束日|End date|終了日|종료일
帳本|Ledger|帳簿|장부
計入個人收支|Personal totals|個人の収支|개인 수지
全部分類|All categories|すべての分類|전체 분류
單筆下限|Min. amount|下限額|최소 금액
單筆上限|Max. amount|上限額|최대 금액
店名包含…|Store name contains…|店名に含む文字…|상호명 포함…
完整標籤|Exact tag|タグ名と完全一致|정확한 태그
交易、品項、備註|Transaction, item or note|取引・品目・メモ|거래, 품목, 메모
重設條件|Reset filters|条件をリセット|필터 초기화
套用條件|Apply filters|適用|필터 적용
全部收支|All transactions|すべての収支|전체 수입 및 지출
支出扣除退款|Expenses less refunds|返金を引いた支出|환불 차감 지출
收支報表|Income and expenses|収支レポート|수입 및 지출 보고서
匯出憑證清單|Export receipt list|領収書一覧を出力|영수증 목록 내보내기
匯出統計 CSV|Export totals as CSV|集計を CSV 出力|통계 CSV 내보내기
AI 整理報告|AI report|AI でまとめる|AI 보고서
看收據|View receipt|領収書を見る|영수증 보기
顯示更多|Show more|もっと見る|더 보기
全部專案|All projects|全プロジェクト|전체 프로젝트
查看完整紀錄|View all records|すべての記録を見る|전체 기록 보기
草稿類型|Draft type|下書きの種類|초안 유형
草稿名稱|Draft name|下書き名|초안 이름
草稿金額|Draft amount|下書きの金額|초안 금액
交易日期|Transaction date|取引日|거래일
轉出帳戶|From account|出金口座|출금 계좌
草稿帳戶|Draft account|下書きの口座|초안 계좌
轉入帳戶|To account|入金口座|입금 계좌
配對原消費|Match expense|元の支出と照合|기존 지출 연결
草稿分類|Draft category|下書きの分類|초안 분류
草稿商家|Draft merchant|下書きの店舗|초안 상점
草稿備註|Draft notes|下書きのメモ|초안 메모
儲存草稿|Save draft|下書きを保存|초안 저장
編輯待確認帳單|Edit pending bill|未確認の取引を編集|미확인 청구 편집
未指定帳戶|No account|口座未指定|미지정 계좌
選擇對應交易|Select a match|該当する取引を選択|거래 선택
核對已有交易|Match existing entry|既存の取引を照合|기존 거래 확인
依然要入帳嗎？|Post anyway?|このまま記帳しますか？|그래도 기록할까요?
確認新增交易|Add transaction|取引を追加|거래 추가
已確認入帳|Posted|記帳しました|기록했어요
合併成一筆轉帳？|Merge as a transfer?|振替に統合しますか？|하나의 이체로 합칠까요?
合併為轉帳|Merge as transfer|振替に統合|이체로 합치기
已合併成轉帳|Merged|振替に統合しました|이체로 합쳤어요
只記手續費？|Record just the fee?|手数料のみ記録しますか？|수수료만 기록할까요?
記錄手續費|Record fee|手数料を記録|수수료 기록
已補記手續費|Fee recorded|手数料を記録しました|수수료를 기록했어요
待確認收據|Pending receipt|未確認の領収書|미확인 영수증
合併轉帳|Merge transfer|振替を統合|이체 합치기
忽略|Ignore|スキップ|무시
確認入帳|Post|記帳する|기록
批次確認|Post batch|一括確認|일괄 확인
核對狀態|Review status|確認状況|확인 상태
可確認|Ready|確認可能|확인 가능
需核對|Needs review|要確認|검토 필요
名稱、店家、標籤、備註|Name, merchant, tag or note|名前・お店・タグ・メモ|이름, 상점, 태그, 메모
用空格組合條件，例如「2026.12 書店」。|Combine terms with spaces, e.g. “2026.12 bookstore”.|「2026.12 書店」のように条件をスペースで区切ります。|‘2026.12 서점’처럼 검색어를 띄어쓰기로 구분하세요.
試著少輸入一個詞，或用空格分開店家和品名。|Try fewer words or separate the shop and item with a space.|語句を減らすか、お店と品名をスペースで区切ってください。|단어를 줄이거나 상점과 품목 사이에 공백을 넣어 보세요.
搜尋商家、名稱、日期|Merchant, title or date|店舗・名前・日付で検索|상점, 이름, 날짜 검색
帳單來源|Bill source|取引の出所|거래 출처
全部來源|All sources|すべての出所|모든 출처
篩選帳戶|Filter accounts|口座で絞り込み|계좌 필터
沒有符合的交易|No matching transactions|該当する取引はありません|일치하는 거래가 없어요
沒有待確認的帳單|No pending bills|未確認の取引はありません|미확인 청구가 없어요
已核對|Matched|照合済み|확인 완료
核對|Match|照合|확인
有幾筆待確認帳單？|How many bills need review?|未確認の取引は何件？|미확인 거래는 몇 건인가요?
報告需求|Report brief|レポートの要望|보고서 요청
報告草稿|Report draft|レポートの下書き|보고서 초안
下載草稿|Download draft|下書きをダウンロード|초안 다운로드
確認送出|Confirm and send|確認して送信|확인하고 전송
調整交易分類|Change category|取引の分類を変更|거래 분류 수정
發票號碼|Invoice number|請求書番号|영수증 번호
交易筆數|Transaction count|取引件数|거래 수
缺匯率|Missing rates|レートなし|환율 없음
向左旋轉照片|Rotate photo left|写真を左に回転|사진 왼쪽으로 회전
向右旋轉照片|Rotate photo right|写真を右に回転|사진 오른쪽으로 회전
水平翻轉照片|Flip photo horizontally|写真を左右反転|사진 좌우 반전
可拖曳取景，照片在本機處理。請避開卡號、證件與其他私密資料。|Drag to frame your photo. Photos are processed on this device. Keep card numbers, IDs and private details out of the image.|写真をドラッグして位置を調整できます。処理はこの端末内で行います。カード番号や身分証などの個人情報が写らないようにしてください。|드래그하여 구도를 조정하세요. 기기에서 처리됩니다. 카드 번호, 신분증 등 개인 정보가 보이지 않도록 하세요.
上一頁|Previous page|前のページ|이전 페이지
下一頁|Next page|次のページ|다음 페이지
帳單分頁|Transaction pages|明細ページ|거래 내역 페이지
跳至帳單範圍|Go to transaction range|明細の範囲を選択|거래 내역 범위로 이동
當日合計|Day total|当日合計|당일 합계
找原消費、日期、商家或發票|Find a purchase, date, merchant or invoice|元の支出、日付、店、領収書で検索|원거래, 날짜, 매장 또는 영수증 검색
找不到符合的消費|No matching purchases|一致する支出はありません|일치하는 지출 없음
相同條件的交易太多，請核對帳戶與交易編號|Too many matches. Check the account and transaction ID.|候補が多いため、口座と取引番号を確認してください|일치 항목이 많습니다. 계좌와 거래 번호를 확인하세요
淨資產已扣除這些款項。固定費用另列預估。|Net worth already reflects these amounts. Scheduled expenses are estimated separately.|純資産からは差し引いています。固定費の予測は別に表示します。|순자산에서 이미 뺀 금액입니다. 고정비는 따로 예상합니다.
目前沒有待付款。固定費用另列預估。|Nothing due. Scheduled expenses are estimated separately.|未払いはありません。固定費の予測は別に表示します。|미납 금액이 없습니다. 고정비는 별도로 예상합니다.
{n} 筆缺少匯率，未計入合計|{n} item[s] excluded due to missing rates|レート未設定の {n} 件は合計に含みません|환율이 없어 {n}건을 제외했습니다
待支付款項|Outstanding balances|支払い残高|미지급 금액
未換算|No conversion|換算前|미환산
應付款項|Payables|未払い|미지급금
未付款訂單|Unpaid order|未払いの注文|미결제 주문
帳戶負餘額|Negative balance|マイナス残高|마이너스 잔액
分帳應付|My share due|割り勘の未払い|보낼 정산금
分帳應收|Share receivable|割り勘の未受取分|받을 정산금
本期|This cycle|今回|이번 청구
本期 {0}|Due this cycle {0}|今回の請求 {0}|이번 청구액 {0}
請設定結帳與繳款日|Set the statement and due dates|締め日と支払日を設定|명세서 마감일과 납부일을 설정하세요
匯率換算尾差 {0}|Currency rounding {0}|換算時の端数 {0}|환산 반올림 차이 {0}
資產明細|Asset details|資産の内訳|자산 내역
未來 30 天 · 排定費用|Scheduled expenses · Next 30 days|30日間の支払い予定|30일 동안의 지출 예정
含今天起的生活費、訂閱和分期。到期未登記 {n} 項。|Bills, subscriptions and installments from today. {n} payment[s] due and unrecorded.|今日からの生活費、定期契約、分割払い。未記録の支払いが {n} 件あります。|오늘부터 생활비, 구독, 할부를 포함합니다. 기한이 된 미기록 내역 {n}건이 있습니다.
生活繳費|Household bills|生活費の支払い|생활비 납부
待繳費|Upcoming|支払い予定|납부 예정
全部安排|All plans|すべての予定|전체 일정
可以加入房租、水電和網路費。已建立的訂閱和分期也會在這裡。|Add rent, utilities and internet. Your subscriptions and installments also appear here.|家賃、光熱費、ネット料金を追加できます。定期契約や分割払いもここに表示します。|임대료, 공과금, 인터넷 요금을 추가하세요. 구독과 할부도 여기에 표시됩니다.
只管理收付紀錄與提醒，不會扣款。提醒依「我的」設定及裝置通知權限顯示。|Records and reminders only. No payments are made. Reminders follow your preferences and device permissions.|記録と通知だけで、引き落としはありません。通知には設定と端末の許可が必要です。|기록과 알림만 관리하며 실제로 결제되지 않습니다. 설정과 기기 권한에 따라 알림이 표시됩니다.
到期日 {0}|Due {0}|支払日 {0}|납기일 {0}
補上帳戶|Assign account|口座を指定|계좌 지정
{n} 筆收支未列入帳戶餘額|{n} unassigned transaction[s]|残高に含まれていない収支 {n} 件|계좌 잔액에 미포함된 거래 {n}건
帳戶或交易已變動，請重新選取。|The account or a transaction changed. Select again.|口座か取引が変更されました。選び直してください。|계좌나 거래가 변경되었습니다. 다시 선택하세요.
請先顯示金額，再核對餘額。|Show amounts to review the balance.|残高を確認するには金額を表示してください。|잔액 확인을 위해 금액을 표시하세요.
請選取收支。|Select a transaction.|収支を選んでください。|거래를 선택하세요.
請選擇如何更新餘額。|Choose how to update the balance.|残高の更新方法を選んでください。|잔액을 어떻게 변경할지 선택하세요.
已補上 {n} 筆收支的帳戶|Assigned {n} transaction[s]|{n} 件の口座を指定しました|거래 {n}건에 계좌를 지정했습니다
帳戶已變動，請重新選取。|The account changed. Select again.|口座が変わりました。選び直してください。|계좌가 변경되었습니다. 다시 선택하세요.
重新選取|Select again|選び直す|다시 선택
入帳合計|Total received|入金合計|입금 합계
付出合計|Total paid|支払合計|지출 합계
餘額處理|Balance adjustment|残高の調整|잔액 반영
保留目前餘額|Keep balance|残高を維持|잔액 유지
更新目前餘額|Update balance|残高を更新|잔액 변경
帳戶已包含這些收支，回推期初餘額。|These transactions are already reflected in your balance. Recalculate the opening amount.|反映済みの取引なので、開始残高を逆算します。|이미 반영된 거래이므로 시작 잔액을 역산합니다.
帳戶尚未包含這些收支，從餘額加減。|Apply these transactions to the current balance.|未反映の収支を現在の残高に反映します。|아직 반영되지 않은 거래를 현재 잔액에 반영합니다.
期初餘額|Opening balance|開始残高|시작 잔액
只更新帳戶流水，原有收支統計不變。|Only the account history changes. Income and expense totals stay the same.|口座の明細だけを変えます。収支の集計は変わりません。|계좌 내역만 바뀝니다. 수입과 지출 통계는 유지됩니다.
這個帳戶有對帳紀錄，請重新核對受影響的日期。|This account has previous reconciliations. Recheck the affected dates.|照合済みの口座です。対象の日付を再確認してください。|확인 기록이 있는 계좌입니다. 해당 날짜를 다시 확인하세요.
核對所選收支 · {n} 筆|Review {n} transaction[s]|選んだ収支 {n} 件を確認|선택 거래 {n}건 확인
確認補上|Confirm assignment|指定を確定|계좌 지정 확인
預覽變動|Preview changes|変更を確認|변경 미리보기
未指定帳戶的收支|Unassigned transactions|口座未指定の収支|계좌 미지정 거래
沒有需要補上帳戶的個人收支。|No unassigned personal transactions.|口座未指定の個人収支はありません。|계좌 미지정 개인 거래가 없습니다.
選擇帳戶|Choose account|口座を選択|계좌 선택
選擇或新增帳戶後，可挑選同幣別的個人收支。|Choose or add an account to select transactions in the same currency.|口座を選ぶか追加すると、同じ通貨の収支が選べます。|계좌를 선택하거나 추가한 다음 같은 통화의 거래를 고르세요.
請先在帳戶設定顯示餘額。|Show the balance in account settings first.|先に口座設定で残高を表示してください。|계좌 설정에서 먼저 잔액을 표시하세요.
沒有同幣別的收支，請換一個帳戶。|No transactions in this currency. Choose a different account.|同じ通貨の収支がありません。別の口座を選んでください。|같은 통화의 거래가 없습니다. 다른 계좌를 선택하세요.
選取後可預覽餘額|Select to preview balance|選択後に残高を確認|고른 후 잔액 미리보기
名稱、商家、日期或金額|Name, merchant, date or amount|名前、店、日付、金額|이름, 매장, 날짜, 금액
清除選取|Clear selection|選択を解除|선택 해제
預覽 {n} 筆|Preview {n}|{n} 件を確認|{n}건 미리보기
沒有符合的收支。|No matching transactions.|該当する収支がありません。|일치하는 거래가 없습니다.
取消本頁選取|Deselect this page|このページの選択を解除|이 페이지 선택 해제
全選本頁|Select this page|このページを全選択|이 페이지 모두 선택
僅列出同幣別的個人收支。分帳、專案和附手續費的交易請單獨核對。|Only personal transactions in this currency are shown. Check shared expenses, projects and fees separately.|同じ通貨の個人収支のみ表示します。割り勘やプロジェクト、手数料付きの取引は個別にご確認ください。|같은 통화의 개인 거래만 표시됩니다. 정산, 프로젝트, 수수료 포함 거래는 따로 확인하세요.
新增後挑選舊帳|Select past entries after adding|追加後に過去の取引を選択|추가 후 과거 내역 선택
{n} 筆同幣別的個人收支|{n} personal transaction[s] in this currency|同じ通貨の個人収支 {n} 件|같은 통화의 개인 거래 {n}건
選擇尚未指定帳戶的個人收支|Choose unassigned transactions|口座未指定の個人収支を選択|계좌 미지정 개인 거래 선택
原帳戶已移除|Original account removed|元の口座は削除済み|기존 계좌 삭제됨
未到期|Upcoming|期日前|예정
略過未來的交易|Skip future entries|将来の取引をスキップ|향후 거래 건너뛰기
{n} 筆尚未到入帳日，先留在待確認，到期後由你確認。|{n} dated in the future. Confirm in Review when due.|期日前の {n} 件は保留し、期日になったら確認できます。|예정된 {n}건은 보류합니다. 날짜가 되면 확인하세요.
到期後才能確認入帳。|Confirm on or after the posting date.|期日以降に記帳できます。|예정일부터 등록할 수 있습니다.
暫不入帳|Not posted yet|未記帳|등록 보류
保留 {n} 筆|Hold {n}|{n} 件を保留|{n}건 보류
待確認 · {n} 筆|To review · {n}|確認待ち · {n} 件|확인 대기 · {n}건
待確認 · {n} / {o} 筆|To review · {n} / {o}|確認待ち · {n} / {o} 件|확인 대기 · {n} / {o}건
待確認 {n} 筆|{n} for review|確認待ち {n} 件|확인 대기 {n}건
放進 {0} 筆 · 保留 {1} 筆|Post {0} · Hold {1}|記帳 {0} 件 · 保留 {1} 件|{0}건 등록 · {1}건 보류
{n} 筆可預覽|Preview {n}|{n} 件をプレビュー|미리 보기 {n}건
疑似重複 {n} 筆|{n} possible duplicate[s]|重複の可能性 {n} 件|중복 의심 {n}건
已保留 {n} 筆待確認帳單|Saved {n} for review|確認待ちに {n} 件保存しました|{n}건을 확인 대기 목록에 저장했습니다
只撤回這批未修改的交易與草稿。已核對入帳的草稿、後續修改或有關聯的紀錄會保留。|Undo unchanged entries and drafts in this batch. Confirmed drafts, edits and linked entries stay.|この一括処理の未変更の取引と下書きだけを取り消します。確認済みの下書き、編集済みの取引と関連記録は残ります。|이 묶음의 변경되지 않은 거래와 초안만 취소하고 확인 완료한 초안, 수정하거나 연결한 내역은 보존합니다.
待確認每批最多 2,000 筆。|Send up to 2,000 entries for review at a time.|一度に確認待ちにできるのは2,000件までです。|한 번에 최대 2,000건을 검토할 수 있습니다.
未來的交易請先保留，入帳日到達後再確認。|Keep future entries for review until the posting date.|将来の取引は期日が来てから確認してください。|예정된 거래는 해당 날짜에 확인하세요.
帳目剛有變動，請重新確認預覽。|Entries have changed. Check the preview again.|取引が変更されました。プレビューを再確認してください。|내역이 변경되었습니다. 미리 보기를 다시 확인하세요.
預覽中的日期已變動。|The date in the preview has changed.|プレビューの日付が変わりました。|미리 보기의 날짜가 바뀌었습니다.
手動記帳|Manual entry|手動記帳|직접 입력
已入帳的交易不能改到未來。|Posted entries can’t be moved to a future date.|記帳した取引を未来の日付に変更できません。|기록된 거래를 미래 날짜로 변경할 수 없습니다.
分帳和點數請在交易發生後再記。|Record shared costs and points after the transaction.|割り勘とポイントは取引後に記録してください。|정산 및 포인트는 거래 후에 기록하세요.
日期已變動，請再核對一次。|The date has changed. Please check again.|日付が変わりました。再度ご確認ください。|날짜가 바뀌었습니다. 다시 확인하세요.
未到期，確認入帳前不影響餘額。|Upcoming. Your balance won’t change until you confirm.|期日前です。確認するまで残高は変わりません。|예정 거래입니다. 확인 전까지 잔액은 그대로입니다.
這批有 {n} 筆未到期。可以先保留整批，或取消勾選未到期的項目。|{n} future item[s]. Hold the whole batch or deselect future entries.|期日前の取引が {n} 件あります。すべて保留するか、期日前の項目の選択を解除してください。|예정 거래가 {n}건 있습니다. 모두 보류하거나 예정 거래를 선택 해제하세요.
試算|Scenario|試算|시뮬레이션
試算未來草稿|Try upcoming drafts|期日前の下書きを試算|예정 초안으로 계산
已隱藏的帳戶|Hidden account|非表示の口座|숨긴 계좌
請確認兩個帳戶|Check both accounts|両方の口座を確認してください|두 계좌를 확인하세요
兩端到帳日不同，請分別核對。|Posting dates differ. Check each side.|入出金日が異なります。個別に確認してください。|입출금일이 다릅니다. 각각 확인하세요.
轉出帳戶未列入可動用餘額。|The source account isn’t part of available cash.|出金口座は利用可能額の対象外です。|출금 계좌는 사용 가능 잔액에서 제외됩니다.
跨幣別卡費請先核對。|Check the card payment in both currencies first.|通貨の異なるカード支払いは先にご確認ください。|다른 통화로 결제한 카드대금을 먼저 확인하세요.
帳戶間轉帳，合計不變。|Internal transfer. Net change is zero.|口座間の振替で合計は変わりません。|계좌 간 이체로 합계는 그대로입니다.
請先設定帳單日與繳款日。|Set a statement date and due date first.|締め日と支払日を設定してください。|명세일과 납부일을 먼저 설정하세요.
繳款日不在預估期內。|Payment falls outside this period.|支払日は予測期間外です。|납부일이 예측 기간에 포함되지 않습니다.
此帳戶未列入可動用餘額。|Account excluded from available cash.|この口座は利用可能額の対象外です。|이 계좌는 사용 가능 잔액에서 제외됩니다.
只影響這次預估。已排定的固定費用，請勿重複勾選。|Only affects this forecast. Leave out any recurring costs already scheduled.|今回の予測にのみ反映されます。定期支出との重複にご注意ください。|이 예측에만 반영됩니다. 이미 예정된 정기 지출은 제외하세요.
清除試算|Reset scenario|試算をリセット|계산 초기화
預估變化|Estimated change|変動見込み|예상 변동
轉帳後差額|Net transfer effect|振替後の差額|이체 후 차액
載入新版？|Load the newer version?|新しい版を読み込みますか？|새 버전을 불러올까요?
載入新版|Load latest|最新版を読み込む|최신 버전 불러오기
這張表單未儲存的修改會清除。|This will discard unsaved changes to this form.|この画面で未保存の変更は失われます。|이 양식에서 저장하지 않은 변경사항은 사라집니다.
交易已在別處更新，請核對新版。|Entry updated elsewhere. Check the latest version.|他の画面で取引が更新されました。最新版をご確認ください。|다른 곳에서 거래가 변경되었습니다. 최신 버전을 확인하세요.
帳戶已更新，請重新開啟。|Account updated. Reopen to review.|口座が更新されました。開き直してください。|계좌가 변경되었습니다. 다시 열어 주세요.
交易已移除。|Entry removed.|取引が削除されました。|거래가 삭제되었습니다.
可能重複記帳|Possible duplicate|重複の可能性|중복 거래 가능성
帳本裡有相符的交易。請確認是否為另一筆。|An entry in this book matches. Is this a separate transaction?|この帳簿に一致する取引があります。別の取引ですか？|이 장부에 같은 내역이 있습니다. 별도 거래인가요?
待確認裡有相符的草稿。請確認是否為另一筆。|A draft awaiting review matches. Is this a separate transaction?|確認待ちに一致する取引があります。別の取引ですか？|검토 목록에 같은 초안이 있습니다. 별도 거래인가요?
再存一筆草稿|Save another draft|別の下書きを保存|새 초안 저장
仍要記帳|Record anyway|別の取引として記帳|그래도 기록
回去核對|Go back|戻って確認|돌아가서 확인
相符的交易已變動，請重新核對。|Matching entries changed. Please check again.|一致する取引が変更されました。再度ご確認ください。|일치하는 거래가 변경되었습니다. 다시 확인하세요.
選取未重複的交易|Select non-duplicates|重複しない取引を選択|중복되지 않은 거래 선택
取消全選|Deselect all|すべて解除|모두 선택 해제
作廢|Voided|無効化|취소
無效發票|Invalid invoices|無効なレシート|유효하지 않은 영수증
同號內容不符|Conflicting invoice numbers|同じ番号で内容が異なるもの|동일 번호 내용 불일치
檔內重複|Duplicates in file|ファイル内の重複|파일 내 중복
無法對應的品項|Unmatched items|照合できない品目|연결되지 않은 품목
沒有可匯入的發票。|No invoices to import.|取り込めるレシートはありません。|가져올 영수증이 없어요.
無法讀取這個編碼，請另存 UTF-8 或 Big5。|Save the file as UTF-8 or Big5 and try again.|UTF-8 または Big5 で保存してやり直してください。|UTF-8 또는 Big5로 다시 저장해 주세요.
檔案超過 12 MB，請依月份分檔。|File is over 12 MB. Split it by month.|12 MBを超える場合は月別に分けてください。|파일이 12MB를 초과해요. 월별로 나눠 주세요.
明細超過 15 萬列，請依月份分檔。|Over 150,000 lines. Split by month.|15万行を超えるため、月別に分けてください。|15만 줄을 초과해요. 월별로 나눠 주세요.
已選|Selected|選択済み|선택됨
電子發票明細|Electronic invoice records|電子レシート明細|전자 영수증 내역
繼續記帳|Resume entry|入力を再開|이어서 기록하기
輸入用途與金額|Enter an item and amount|内容と金額を入力|내용과 금액 입력
切換主要幣別|Change main currency|基準通貨を変更|기본 통화 변경
主要幣別或權限已變更，請重新開啟。|Your currency or access changed. Reopen this screen.|通貨または権限が変更されました。もう一度開いてください。|기본 통화나 권한이 바뀌었습니다. 다시 열어 주세요.
輸入你要採用的匯率，不會連線銀行。|Enter a rate. This does not connect to a bank.|使用するレートを入力します。銀行には接続しません。|적용할 환율을 입력하세요. 은행과 연결되지 않습니다.
帳戶和交易保留原幣。預算與存錢目標會按這次確認的匯率顯示。|Accounts and transactions retain their original currency. Budgets and savings goals use the rate you confirm here.|口座と取引は元の通貨のままです。予算と貯金目標は確認したレートで表示します。|계좌와 거래는 원래 통화를 유지합니다. 예산과 저축 목표에는 여기서 확인한 환율이 적용됩니다.
預算與目標|Budgets & goals|予算と目標|예산 및 목표
原幣紀錄不變。存錢罐顯示已存金額與目標，之後新增的金額用新幣別記錄。|Original amounts stay intact. Jars show savings and goals. New amounts use the new currency.|元の金額は変わりません。貯金箱は貯金額と目標を表示します。以降の記録は新しい通貨になります。|원래 기록은 유지됩니다. 저금통에는 저축액과 목표가 표시되고 이후 금액은 새 통화로 기록됩니다.
使用金額條件的財務規則需要重新核對。|Review any finance rules based on amounts.|金額条件のあるルールを確認してください。|금액 조건이 있는 규칙을 다시 확인하세요.
繼續查看|Show more|さらに表示|더 보기
確認切換|Confirm change|切り替える|변경 확인
預覽換算|Preview conversion|換算をプレビュー|환산 미리보기
已變更主要幣別|Main currency changed|基準通貨を変更しました|기본 통화를 변경했습니다
請先顯示金額，再切換主要幣別。|Show amounts before changing currency.|金額を表示してから通貨を変更してください。|금액을 표시한 후 통화를 변경하세요.
有預算或目標無法換算，請核對匯率與金額精度。|Check exchange rates and rounding for budgets or goals that cannot be converted.|換算できない予算や目標のレートと桁数を確認してください。|환산할 수 없는 예산이나 목표의 환율과 소수 자릿수를 확인하세요.
匯率或規劃已變更，請重新預覽。|Rates or plans changed. Preview again.|レートか計画が変更されました。もう一度確認してください。|환율이나 계획이 변경되었습니다. 다시 미리 보세요.
請選擇其他幣別。|Select a different currency.|別の通貨を選んでください。|다른 통화를 선택하세요.
請填入大於零的匯率。|Enter a rate above zero.|0 より大きいレートを入力してください。|0보다 큰 환율을 입력하세요.
請核對換算匯率。|Check the conversion rate.|換算レートを確認してください。|환산 환율을 확인하세요.
請先補上存錢目標的匯率。|Enter the missing rate for this goal.|目標の換算レートを入力してください。|저축 목표에 필요한 환율을 입력하세요.
請選擇與主要幣別相同的帳戶。|Choose an account in the main currency.|基準通貨と同じ通貨の口座を選んでください。|기본 통화와 같은 통화를 쓰는 계좌를 선택하세요.
匯率由你填寫。修改後會更新資產估值，已記錄的交易匯率不變。|Enter your own rates. Changes affect asset estimates and leave saved transaction rates intact.|入力したレートで資産評価を更新します。保存済みの取引レートは変わりません。|입력한 환율로 자산 가치가 갱신됩니다. 기존 거래의 환율은 유지됩니다.
這筆規劃已在別處更新，請重新開啟。|This plan changed elsewhere. Reopen it to review.|別の画面で変更されました。開き直してください。|다른 곳에서 계획이 변경됐어요. 다시 열어주세요.
主要幣別已變更，請重新開啟再輸入金額。|The main currency changed. Reopen before entering the amount.|基準通貨が変わりました。開き直して金額を入力してください。|기본 통화가 변경됐어요. 다시 열어서 금액을 입력해주세요.
請先顯示金額，再核對預算。|Show amounts before comparing budgets.|金額を表示してから予算を確認してください。|예산을 비교하기 전에 금액을 표시하세요.
核對重複預算|Compare duplicate budgets|重複する予算を確認|중복 예산 확인
有多份相同分類的預算，請先核對。|This category has multiple budgets. Compare them first.|同じカテゴリの予算が複数あります。先に確認してください。|같은 분류의 예산이 여러 개입니다. 먼저 확인하세요.
已保留選取的預算|Selected budget kept|選んだ予算を残しました|선택한 예산을 유지했어요
選擇要保留的預算，其他會移到回收站。交易紀錄不受影響。|Pick a budget to keep. The rest move to the trash. Transactions stay unchanged.|残す予算を選んでください。他の予算はゴミ箱に移り、取引記録はそのまま残ります。|남길 예산을 선택하세요. 다른 예산은 휴지통으로 이동하며 거래 기록은 그대로 유지됩니다.
尚未換算|Not converted|未換算|환산 전
預算結轉|Carry over|予算繰越|예산 이월
保留這份預算|Keep this budget|この予算を残す|이 예산 유지
同一分類有多份預算，選好後再計算餘額。|Several budgets use this category. Pick one to see the remainder.|同じカテゴリに複数の予算があります。選択すると残額を計算します。|한 분류에 예산이 여러 개 있어요. 하나를 고르면 잔액을 계산합니다.
未指定|Unassigned|未指定|지정 안 함
帳本已變動，請重新開啟。|The book changed. Reopen it to continue.|帳簿が更新されました。開き直してください。|장부가 변경되었어요. 다시 열어 주세요.
調整共同帳本成員權限|Change shared book permissions|共有帳簿の権限を変更|공동 장부 권한 변경
已更新這台裝置的權限，請重新提供指定成員的檔案。|Permissions updated on this device. Send a new file to the member.|この端末の権限を更新しました。該当するメンバーに新しいファイルを渡してください。|이 기기의 권한을 수정했어요. 해당 멤버에게 새 파일을 전달하세요.
{0}的權限|Permissions for {0}|{0} の権限|{0} 권한
唯讀成員只能查看，編輯者可以記帳與更新共同願望。擁有者管理帳本和成員。|Viewers can only read. Editors can add entries and update shared goals. The owner manages the book and its members.|閲覧者は見るだけです。編集者は記帳と共有目標の更新ができます。オーナーは帳簿とメンバーを管理します。|조회자는 보기만 가능해요. 편집자는 거래를 기록하고 공동 목표를 수정할 수 있어요. 소유자는 장부와 멤버를 관리해요.
透過指定成員的交換檔更新。檔案不驗證身分，也無法遠端撤回已傳出的內容。|Updates use a file for each member. Files cannot verify identities or revoke copies already sent.|相手ごとにファイルを渡して更新します。本人確認や送信済みデータの回収はできません。|멤버별 파일을 주고받아 업데이트해요. 본인 확인이나 전송된 사본 회수는 지원하지 않아요.
儲存權限|Save permissions|権限を保存|권한 저장
成員權限|Member permissions|メンバーの権限|멤버 권한
加密帳本|Encrypted book|暗号化した帳簿|암호화 장부
檔案密碼|File password|ファイルのパスワード|파일 암호
帳本已變動或上鎖，請重新開啟。|The book changed or was locked. Open it again.|帳簿が更新またはロックされました。開き直してください。|장부가 변경되었거나 잠겼어요. 다시 열어 주세요.
帳本已變動，請重新製作檔案。|The book changed. Create a fresh copy.|帳簿が更新されました。ファイルを作り直してください。|장부가 변경되었어요. 파일을 다시 만들어 주세요.
無法交付檔案，請重新下載。|Could not share the file. Download it again.|ファイルを共有できません。もう一度ダウンロードしてください。|공유하지 못했어요. 파일을 다시 다운로드하세요.
請分開提供檔案和密碼。芝芝不會儲存密碼。|Send the password separately. Chizhi does not save it.|ファイルとパスワードは別々に渡してください。パスワードは保存されません。|파일과 암호를 따로 보내세요. 암호는 저장하지 않아요.
這份 JSON 未加密，取得檔案的人都能讀取內容。|This JSON is unencrypted. Anyone with a copy can read it.|この JSON は暗号化されていません。入手した人は誰でも読めます。|이 JSON은 암호화되지 않아 파일을 가진 누구나 읽을 수 있어요.
返回修改|Go back|修正する|돌아가서 수정
下載檔案|Download file|ダウンロード|파일 다운로드
收件成員|Recipient|宛先|받는 멤버
含成員、交易備註、共同預算及願望紀錄。不含私人帳戶、餘額、專案明細或收據照片。|Includes members, transaction notes, shared budgets and goals. Private accounts, balances, project details and receipt photos stay out.|メンバー、取引メモ、共有予算、目標を含みます。個人口座や残高、プロジェクト明細、レシート写真は含みません。|멤버, 거래 메모, 공동 예산과 목표가 포함돼요. 개인 계좌, 잔액, 프로젝트 내역 및 영수증 사진은 제외돼요.
檔案格式|File format|ファイル形式|파일 형식
請先解鎖帳本並顯示金額。|Unlock the book and show amounts first.|帳簿をロック解除し、金額を表示してください。|장부 잠금을 해제하고 금액을 표시하세요.
更新共同願望|Update shared goals|共有目標を更新|공동 목표 갱신
已核對帳本|Book checked|照合済み|장부 확인 완료
移到回收站|Move to trash|ごみ箱に移動|휴지통으로 이동
交易|Transaction|取引|거래
僅列出前 100 筆，確認後套用全部變更。|Only the first 100 are shown. Confirm to apply all changes.|最初の100件を表示しています。確定するとすべての変更が反映されます。|첫 100건만 표시돼요. 확인하면 모든 변경 사항이 적용돼요.
先核對寄件人和內容。成員名稱來自檔案，沒有線上身分驗證。|Check the sender and contents. Names come from the file and are unverified.|送信者と内容を確認してください。ファイル内のメンバー名は本人確認されていません。|보낸 사람과 내용을 확인하세요. 파일의 이름은 본인 인증을 거치지 않았어요.
確認匯入|Confirm import|取り込みを確定|가져오기 확인
選擇你的身分並匯入|Choose your name and import|自分を選んで取り込む|내 이름 선택 후 가져오기
解鎖後會先顯示差異，確認後才匯入。|Unlock to see changes before you confirm the import.|ロックを解除して差分を確認してから取り込みます。|잠금 해제 후 차이를 먼저 보여 드려요. 확인해야 가져와요.
解鎖並核對|Unlock and review|解除して照合|잠금 해제 및 확인
匯入共同帳本|Import shared book|共有帳簿を取り込む|공동 장부 가져오기
交換檔過大，請先分成較小的帳本。|The exchange file is too large. Split the book first.|ファイルが大きすぎます。帳簿を分けてください。|파일이 너무 커요. 장부를 나눠 주세요.
請使用支援加密的安全連線。|Use a secure connection that supports encryption.|暗号化に対応する安全な接続を使用してください。|암호화를 지원하는 보안 연결을 사용하세요.
這份帳本太大，請先分成較小的帳本。|This book is too large. Split it into smaller books.|帳簿が大きすぎます。小さく分けてください。|장부가 너무 커요. 작은 장부로 나눠 주세요.
檔案密碼至少 8 個字。|Use at least 8 characters for the file password.|ファイルのパスワードは8文字以上です。|파일 암호는 8자 이상이어야 해요.
兩次輸入的密碼不同。|The passwords do not match.|パスワードが一致しません。|두 암호가 달라요.
請先輸入檔案密碼。|Enter the file password first.|ファイルのパスワードを入力してください。|파일 암호를 먼저 입력하세요.
{n} 筆可分享|{n} shareable transaction[s]|共有できる取引 {n} 件|공유 가능 거래 {n}건
{n} 筆交易|{n} transaction[s]|取引 {n} 件|거래 {n}건
修改前|Before|変更前|변경 전
修改後|After|変更後|변경 후
分攤|Shares|分担|분담
未配對原消費|Original expense not linked|元の支出と未連携|원거래 미연결
退款會抵扣支出，不計入收入。|Refunds reduce expenses and do not count as income.|返金は支出から差し引かれ、収入には含まれません。|환불 금액은 지출에서 차감되며 수입에 포함되지 않습니다.
付款|Paid by|支払者|지불
新增 {0} 筆、修改 {1} 筆、移到回收站 {2} 筆。|Add {0}, edit {1} and move {2} to trash.|追加 {0} 件、更新 {1} 件、ごみ箱に移動 {2} 件。|추가 {0}건, 수정 {1}건, 휴지통 이동 {2}건.
{n} 筆因格式、隱私或版本差異略過，保留本機狀態。|Kept {n} local item[s] due to format, privacy or version differences.|形式、プライバシー、バージョンの違いにより {n} 件を変更せず残します。|형식, 개인정보 보호 또는 버전 차이로 {n}건은 현 상태를 유지해요.
共同願望及存取紀錄有 {n} 項變更。|{n} change[s] to shared goals or savings history.|共有目標や貯金履歴の変更が {n} 件あります。|공동 목표 및 저축 내역에 변경 사항이 {n}건 있어요.
{0}提供的檔案|File from {0}|{0} からのファイル|{0}님이 보낸 파일
帳本在預覽後有變動，請重新匯入。|The book changed after preview. Import again.|プレビュー後に帳簿が変更されました。もう一度取り込んでください。|미리 보기 후 장부가 바뀌었어요. 다시 가져오세요.
確認照片內容|Confirm photo contents|写真の内容を確認|사진 내용 확인
請先確認收據內容。|Check the receipts first.|先にレシートを確認してください。|먼저 영수증 내용을 확인하세요.
已存成加密檔，請分開提供檔案和密碼。|Encrypted file saved. Send the password separately.|暗号化して保存しました。パスワードは別途お伝えください。|암호화 파일을 저장했어요. 암호는 따로 보내세요.
請選擇收據檔。|Select a receipt file.|レシートファイルを選択してください。|영수증 파일을 선택하세요.
已附上 {n} 張收據|Attached {n} receipt[s]|レシートを {n} 枚添付しました|영수증 {n}장을 첨부했어요
無法處理這份檔案。|Could not process this file.|このファイルは処理できません。|이 파일을 처리할 수 없어요.
選取收據|Select receipts|レシートを選ぶ|영수증 선택
匯入收據|Import receipts|レシートを取り込む|영수증 가져오기
預覽收據|Preview receipt|レシートを確認|영수증 미리 보기
只會打包你勾選的收據和對應交易的日期、金額及幣別。每次最多 30 張，合計 12 MB。|Only the selected receipts and the date, amount and currency for each are included. Up to 30 images and 12 MB per file.|選択したレシートと取引日、金額、通貨だけを含めます。1 回あたり 30 枚、合計 12 MB までです。|선택한 영수증과 거래일, 금액, 통화만 포함돼요. 파일당 최대 30장, 합계 12MB까지 가능해요.
先匯入共同帳本，再開啟另存的收據檔。原有照片會保留。|Import the shared book first, then open the separate receipt file. Existing photos are kept.|先に共有帳簿を取り込み、別のレシートファイルを開いてください。元の写真は残ります。|공동 장부를 먼저 가져온 후 별도 영수증 파일을 열어 주세요. 기존 사진은 유지돼요.
選擇加密收據檔|Choose encrypted receipts|暗号化レシートを選ぶ|암호화 영수증 선택
這本帳還沒有自己加入的收據照片。|You have not attached any receipts here.|この帳簿には自分で追加したレシート写真がありません。|직접 첨부한 영수증이 없는 장부예요.
檢查照片|Check photos|写真を確認|사진 확인
已遮住卡號、驗證資料和個人資訊|Card numbers, verification data and personal details are covered|カード番号、認証情報、個人情報を隠しました|카드 번호, 인증 정보와 개인정보를 가렸어요
存成加密檔|Save encrypted file|暗号化して保存|암호화 파일 저장
附上所選照片|Attach selected photos|選択した写真を添付|선택한 사진 첨부
打開並預覽|Open preview|開いて確認|열어 미리 보기
請先解鎖並顯示金額。|Unlock and show amounts first.|ロックを解除し、金額を表示してください。|잠금 해제 후 금액을 표시하세요.
無法分享這本帳|This book cannot be shared|この帳簿は共有できません|공유할 수 없는 장부예요
請選擇帳本中的其他成員。|Choose another member of the book.|帳簿の別のメンバーを選んでください。|장부의 다른 멤버를 선택하세요.
請檢查帳本成員是否缺漏或重複。|Check for missing or duplicate members.|メンバーの不足や重複を確認してください。|누락되거나 중복된 멤버를 확인하세요.
檔案的成員資料有誤。|Invalid member data.|ファイルのメンバー情報が正しくありません。|멤버 정보가 올바르지 않아요.
部分交易成員不在帳本裡，請核對成員。|Some participants are missing from the book. Check its members.|帳簿にないメンバーがいます。メンバーを確認してください。|장부에 없는 거래 참여자가 있어요. 멤버를 확인하세요.
有退款找不到同帳本、同幣別且日期相符的原始消費。|A refund has no matching purchase in this book with the same currency and a valid date.|同じ帳簿・通貨で日付が合う元の支払いがない返金があります。|같은 장부에서 통화와 날짜 조건이 맞는 원래 결제를 찾을 수 없는 환불이 있어요.
合併後的退款超過原交易金額，請先核對。|Merged refunds exceed the purchase total. Review them first.|合算後の返金が支払額を超えています。ご確認ください。|합산 환불액이 원래 거래액을 초과해요. 먼저 확인하세요.
合併後的成員人數超過 40 人。|Merging would exceed 40 members.|統合後のメンバーが 40 人を超えます。|병합 후 멤버가 40명을 초과해요.
請先解鎖對應的共同帳本並顯示金額。|Unlock the matching shared book and show amounts first.|該当する共有帳簿のロックを解除して金額を表示してください。|해당 공동 장부의 잠금을 해제하고 금액을 표시하세요.
共同帳本的幣別不同，請先核對。|The shared books use different currencies. Check before importing.|共有帳簿の通貨が異なります。ご確認ください。|공동 장부의 통화가 달라요. 먼저 확인하세요.
這份檔案指定的成員和目前身分不同。|This file is for a different member.|このファイルは別のメンバー宛てです。|다른 멤버에게 지정된 파일이에요.
唯讀成員的檔案不能用來更新這本帳。|A viewer's file cannot update this book.|閲覧者のファイルでは更新できません。|조회자 파일로 장부를 업데이트할 수 없어요.
帳本的擁有者不同，請重新確認來源。|Different book owner. Check the source.|帳簿のオーナーが異なります。送信元を確認してください。|장부 소유자가 달라요. 출처를 확인하세요.
找不到寄件成員，請先匯入擁有者的最新檔案。|Unknown sender. Import the latest file from the owner first.|送信者が不明です。オーナーからの最新ファイルを先に取り込んでください。|보낸 멤버를 찾지 못했어요. 소유자의 최신 파일을 먼저 가져오세요.
交易與其他資料重複，不能合併。|A transaction conflicts with other data and cannot be merged.|取引が他のデータと重複しているため統合できません。|다른 데이터와 겹치는 거래를 병합할 수 없어요.
消費地圖|Spending map|支出マップ|소비 지도
沒有符合的標記。|No matching pins.|該当するピンがありません。|일치하는 표시가 없어요.
挑一筆支出，標記去過的地方。|Choose an expense and mark where you went.|支出を選んで、行った場所を記録しましょう。|지출을 골라 다녀온 장소를 표시하세요.
查看區域|Choose area|地域を選択|지역 선택
所有區域|All areas|すべての地域|전체 지역
依我的分攤額計算，未扣退款。只顯示自己標記的區域。|Shows your shares before refunds. Only your own pins appear.|返金を差し引く前の自分の負担額です。自分で付けたピンだけが表示されます。|환불 전 본인 부담액을 합산해요. 직접 표시한 위치만 보여요.
消費地點|Places|支出した場所|소비 장소
搜尋地點、商家或交易|Place, shop or transaction|場所・店・取引を検索|장소, 상점 또는 거래 검색
搜尋消費地點|Search places|支出した場所を検索|소비 장소 검색
地點篩選|Filter places|場所の絞り込み|장소 필터
沒有符合的交易。|No matching transactions.|該当する取引がありません。|일치하는 거래가 없어요.
這段時間沒有支出。|No expenses in this period.|この期間の支出はありません。|이 기간에는 지출이 없어요.
還沒有標記地點。|No places pinned yet.|まだピンがありません。|아직 표시한 장소가 없어요.
支出都已標記。|Every expense has a pin.|すべての支出にピンが付きました。|모든 지출에 위치를 표시했어요.
清除搜尋|Clear search|検索をクリア|검색 지우기
看看未標記|Show unpinned|未登録を見る|미표시 보기
查看標記|Show pins|ピンを見る|표시 보기
到日曆補登|Add via calendar|カレンダーから記帳|달력에서 추가
在地圖查看 {0}|Show {0} on map|地図で{0}を見る|지도에서 {0} 보기
手動標記|Custom pin|手動ピン|직접 표시
編輯心得|Edit entry|感想を編集|후기 편집
標記地點|Pin place|場所を指定|장소 표시
隱藏金額時也會收起地點。|Places are hidden along with amounts.|金額を隠すと場所も非表示になります。|금액을 가리면 장소도 숨겨져요.
找不到這本帳，或是帳本已上鎖。|This book is missing or locked.|この帳簿は見つからないか、ロックされています。|장부가 없거나 잠겨 있어요.
地圖期間|Map period|表示期間|지도 기간
單月|Month|月別|한 달
底圖未載入，可以使用下方清單。|Map unavailable. Use the list instead.|地図を読み込めません。リストをお使いください。|지도를 불러오지 못했어요. 목록을 이용하세요.
常用城市|City shortcuts|主な都市|주요 도시
選擇城市|Select city|都市を選ぶ|도시 선택
選擇消費地點|Choose expense location|支出した場所を選択|소비 장소 선택
已標記|Pinned|登録済み|표시됨
已標記支出|Pinned spending|場所付き支出|위치 지정 지출
已標記 {n}|Pinned {n}|登録済み {n}|표시 {n}
未標記 {n}|Unpinned {n}|未登録 {n}|미표시 {n}
{n} 個區域|{n} area[s]|{n} 地域|지역 {n}곳
{n} 筆缺匯率，未計入合計。|Excluded {n} with no exchange rate.|為替レートがない {n} 件は合計に含みません。|환율이 없는 {n}건은 합계에서 제외했어요.
點地圖或選城市|Tap the map or pick a city|地図か都市を選択|지도 또는 도시 선택
標記中央|Pin center|中央にピン|중앙 표시
地點名稱|Place name|場所の名前|장소 이름
城市或店家|City or shop|都市や店舗|도시 또는 상점
只記概略區域。使用離線底圖，不讀取裝置定位。|Only an approximate area is saved. The map works offline without device location.|おおよその地域だけを保存します。端末の位置情報を使わないオフライン地図です。|대략적인 지역만 저장해요. 기기 위치를 사용하지 않는 오프라인 지도예요.
套用位置|Use location|位置を適用|위치 적용
期待|Excited|楽しみ|기대
療癒|Calming|癒やし|힐링
值得|Worth it|満足|만족
猶豫|Unsure|迷い|고민
消費心得|Purchase notes|買い物の感想|소비 후기
請回到交易確認帳本。|Check the book on the transaction.|取引の帳簿を確認してください。|거래에서 장부를 확인하세요.
交易或手帳有變動，請重新開啟。|The transaction or journal changed. Reopen it.|取引か手帳が更新されました。開き直してください。|거래 또는 기록이 바뀌었어요. 다시 열어 주세요.
移除消費心得|Remove purchase notes|感想を削除|소비 후기 삭제
修改消費心得|Edit purchase notes|感想を変更|소비 후기 편집
新增消費心得|Add purchase notes|感想を追加|소비 후기 추가
心得已移除，交易仍保留|Notes removed. Transaction kept.|感想を削除し、取引は残しました。|후기만 삭제하고 거래는 남겼어요
心得已存入手帳|Notes saved to journal|手帳に保存しました|후기를 기록장에 저장했어요
這次的感受…|How did it feel?|どんな気分でしたか…|이번에 느낀 점…
位置只會出現在自己的手帳。|Only your journal shows this location.|場所は自分の手帳にだけ表示されます。|위치는 내 기록장에만 표시돼요.
店家、街道或城市|Shop, street or city|店、通り、都市|상점, 거리, 도시
調整標記|Move pin|ピンを移動|위치 조정
移除標記|Remove pin|ピンを外す|표시 삭제
記下這次買到的東西…|What did you buy?|買ったものを記録…|구입한 물건 기록…
商品與紀念照片|Items and photos|品物と記念写真|물품과 기념 사진
照片不會隨共同帳本分享。|Shared books exclude these photos.|写真は共有帳簿に含まれません。|사진은 공동 장부에 공유되지 않아요.
移除心得|Remove notes|感想を削除|후기 삭제
儲存心得|Save notes|感想を保存|후기 저장
紀念照片|Photo|記念写真|기념 사진
請先選擇可記帳的帳本或帳戶|Select a writable book or account first|記帳できる帳簿か口座を選んでください|먼저 기록할 수 있는 장부나 계좌를 선택하세요
標記{0}地點|Pin a place for {0}|{0}の場所を指定|{0} 위치 표시
編輯{0}地點|Edit place for {0}|{0}の場所を編集|{0} 위치 수정
寫{0}心得|Add a note for {0}|{0}の感想を書く|{0} 소감 쓰기
編輯{0}心得|Edit note for {0}|{0}の感想を編集|{0} 소감 수정
收據、備註、對帳編號與匯率不會複製。|Receipts, notes, references and rates aren’t copied.|領収書、メモ、照合番号、為替レートはコピーされません。|영수증, 메모, 대사 번호와 환율은 복사되지 않아요.
這個帳戶的範本|Templates for this account|この口座のテンプレート|이 계좌의 템플릿
套用日期 {0}|Use date {0}|適用日 {0}|적용일 {0}
交易種類不同，請核對帳本。|Different entry types. Check the book.|取引の種類が異なります。帳簿を確認してください。|거래 유형이 달라요. 장부를 확인하세요.
對方檔案|Incoming file|相手のファイル|받은 파일
核對 {0}|Check {0}|{0}を確認|{0} 확인
保留本機|Keep mine|自分の分を残す|내 기록 유지
使用對方版本|Use theirs|相手の分を使う|받은 기록 사용
同意移除|Allow removal|削除を許可|삭제 동의
{n} 筆需要核對|Review {n} change[s]|要確認 {n} 件|확인할 항목 {n}건
兩邊有不同版本。預設保留本機，選好後再確認匯入。|Versions differ. Your copy is kept by default. Choose the changes you want, then confirm the import.|両方に異なる変更があります。初期設定ではこの端末の記録を残します。選択後に取り込んでください。|서로 다른 버전이 있어요. 기본값은 내 기록을 유지하는 거예요. 원하는 내용을 선택한 후 가져오세요.
名稱變更|Name changed|名前の変更|이름 변경
請先匯入或解鎖對應的共同帳本。|Import or unlock the matching shared book first.|先に対応する共有帳簿を取り込むか、ロックを解除してください。|먼저 해당 공유 장부를 가져오거나 잠금을 해제하세요.
請分享收據、文字、郵件、共同帳本或支援的帳單。|Share a receipt, text, an email, a shared book or a supported statement.|領収書、テキスト、メール、共有帳簿、対応する明細を共有してください。|영수증, 텍스트, 메일, 공유 장부 또는 지원되는 명세서를 공유하세요.
預覽共同帳本|Review shared book|共有帳簿を確認|공유 장부 확인
預覽加密收據|Review encrypted receipts|暗号化された領収書を確認|암호화된 영수증 확인
預覽電子收據|Review electronic receipt|電子レシートを確認|전자 영수증 확인
預覽交易明細|Review statement|取引明細を確認|거래 내역 확인
預覽文字|Review text|テキストを確認|텍스트 확인
預覽收據或截圖|Review receipt or screenshot|領収書かスクリーンショットを確認|영수증 또는 스크린샷 확인
一起預覽全部照片|Preview all photos|写真をまとめて確認|모든 사진 미리 보기
捨棄分享|Discard shared items|共有された内容を破棄|공유 항목 버리기
收到分享|Received items|共有された内容|받은 항목
只在本機暫留 2 分鐘。選擇要預覽的內容，核對後再記帳。|Kept on this device for two minutes. Review each item before recording it.|この端末で2分間だけ保持します。内容を確認してから記帳してください。|이 기기에 2분간 보관해요. 미리 보고 확인한 후 기록하세요.
個人帳本|Personal book|個人用の帳簿|개인 장부
開個人帳本|New personal book|個人用の帳簿を作る|개인 장부 만들기
我這個月花了多少錢？|How much did I spend this month?|今月はいくら使った？|이번 달에 얼마를 썼어?
上個月買了哪些衣服？|What clothes did I buy last month?|先月買った洋服は？|지난달에 산 옷은?
我一年花了多少 AI 費用？|How much did I spend on AI in the past year?|この1年のAIの支出は？|지난 12개월 동안 AI에 얼마를 썼어?
這瓶精華上次買多少錢？|What was the last price of “serum”?|「美容液」の前回の購入価格は？|지난번 “세럼” 구매 가격은?
下個月有哪些訂閱要扣款？|Which subscriptions renew next month?|来月のサブスクの請求は？|다음 달에 갱신될 구독은?
我的旅行基金還有多少？|How much is in my travel fund?|旅行の貯金はいくら？|여행 저금통에 얼마나 모았어?
哪些退款還沒收到？|Which refunds are still pending?|返金待ちの取引は？|환불 대기 중인 내역은?
幫我找出重複記帳的項目|Find duplicate transactions|重複した取引を探す|중복 거래 찾기
幫我整理這個月的發票|Group this month’s receipts|今月のレシートを整理|이번 달 영수증 정리
幫我生成年度帳本|Show my annual report|年間レポートを見る|연간 보고서 보기
幫我修改昨天的記帳分類|Recategorize yesterday’s transactions|昨日の分類を変更|어제 거래 분류 변경
這個專案目前花了多少？|How much has this project cost so far?|このプロジェクトで使った金額は？|프로젝트 지출은 얼마야?
近 30 天單筆 100 元以上的支出，按商家統計|Spending of at least 100 in the last 30 days by merchant|直近30日間の100以上の支出を店舗別に|최근 30일 동안 100 이상 지출을 가맹점별로
有哪些待繳帳單？|Which bills are due?|未払いの請求は？|미납 요금은?
我的總資產是多少？|What are my total assets?|総資産はいくら？|총자산은 얼마야?
未來 30 天現金流如何？|Cash flow for the next 30 days|今後30日のキャッシュフローは？|향후 30일 현금 흐름은?
信用卡待還多少？|What’s my credit card balance?|クレジットカードの請求額は？|남은 카드 대금은?
哪些訂單還沒付款？|Which orders are unpaid?|まだ支払っていない注文は？|결제 전인 주문은?
哪些優惠券快到期？|Which coupons expire soon?|もうすぐ期限のクーポンは？|곧 만료될 쿠폰은?
這個月花最多錢的是什麼？|Where did I spend the most this month?|今月一番使った項目は？|이번 달에 가장 많이 쓴 돈은 어디에 썼어?
哪些訂閱快到期？|Which subscriptions renew soon?|もうすぐ更新のサブスクは？|곧 갱신되는 구독은?
我的旅遊預算還剩多少？|How much of my travel budget is left?|旅行予算の残りは？|남은 여행 예산은?
哪些報銷還沒入帳？|Which reimbursements are pending?|未入金の経費精算は？|정산 대기 중인 내역은?
有哪些未還的款項？|Which debts are outstanding?|未清算の貸し借りは？|아직 갚지 않은 빌린 돈은?
待核對匯率|Check exchange rates|為替レートを確認|환율 확인 필요
請核對日期|Check the dates|日付を確認|날짜 확인
查不到這個日期範圍，請核對起訖日。|Check the start and end dates.|開始日と終了日を確認してください。|시작일과 종료일을 확인해 주세요.
查詢期間請選擇 1 天到 10 年。|Choose a range between 1 day and 10 years.|1 日以上 10 年以内で指定してください。|1일에서 10년 사이로 선택해 주세요.
單筆金額請用主幣別 {0} 填寫。|Enter amounts in your main currency, {0}.|金額は基準通貨 {0} で入力してください。|기준 통화 {0} 단위로 입력해 주세요.
找不到唯一符合的帳本，請調整條件。|Narrow the search to one available book.|対象の帳簿を一つ指定してください。|검색할 수 있는 장부를 하나만 지정해 주세요.
找不到唯一符合的帳戶，請調整條件。|Narrow the search to one available account.|対象の口座を一つ指定してください。|검색할 수 있는 계좌를 하나만 지정해 주세요.
找不到唯一符合的分類，請調整條件。|Narrow the search to one available category.|対象のカテゴリを一つ指定してください。|검색할 수 있는 분류를 하나만 지정해 주세요.
請選擇要查詢的專案|Choose a project to look up|検索するプロジェクトを選択|조회할 프로젝트를 선택해 주세요
沒有符合的預算|No matching budget|該当する予算がありません|일치하는 예산 없음
預算使用情況|Budget use|予算の利用状況|예산 사용 현황
整月預算|Monthly budget|月の予算|월 예산
{n} 筆缺匯率，未計入|{n} excluded due to missing rates|レート未登録の {n} 件を除外|환율이 없는 {n}건 제외
{n} 筆缺匯率，無法核對單筆金額，已排除。|Excluded {n} transaction[s] without a rate to compare amounts.|レート未登録のため金額を比較できない {n} 件を除外しました。|환율이 없어 금액을 비교할 수 없는 {n}건을 제외했어요.
尚有 {n} 筆資產或分帳缺少匯率|{n} asset or split transaction[s] need rates|資産・割り勘のうち {n} 件のレートが未設定です|자산 또는 분할 거래 {n}건에 환율이 필요해요
相關交易 · {n}|Related transactions · {n}|関連する取引 · {n}|관련 거래 · {n}
商家「{0}」|Merchant “{0}”|店舗「{0}」|상점 “{0}”
關鍵字「{0}」|Keyword “{0}”|キーワード「{0}」|키워드 “{0}”
已用 {0} / {1}|Used {0} / {1}|使用済み {0} / {1}|사용 {0} / {1}
{n} 筆待確認帳單|{n} bill[s] to review|確認待ちの明細 {n} 件|확인 대기 청구서 {n}건
{n} 筆訂閱預計扣款|{n} expected subscription payment[s]|サブスクの引き落とし予定 {n} 件|구독 결제 예정 {n}건
{n} 組疑似重複交易|{n} possible duplicate group[s]|重複の可能性がある取引 {n} 組|중복으로 보이는 거래 {n}묶음
{n} 個儲蓄目標|{n} savings goal[s]|貯金目標 {n} 件|저축 목표 {n}개
{n} 筆較大的支出|{n} unusually large expense[s]|高額な支出 {n} 件|큰 지출 {n}건
{n} 筆附憑證的交易|{n} transaction[s] with receipts|領収書付き取引 {n} 件|영수증이 있는 거래 {n}건
{n} 筆報銷紀錄|{n} reimbursement[s]|経費精算 {n} 件|경비 정산 {n}건
{n} 筆未結清款項|{n} outstanding item[s]|未精算項目 {n} 件|미결제 항목 {n}건
{n} 筆固定費用待繳|{n} upcoming bill[s]|支払い予定の固定費 {n} 件|고정비 납부 예정 {n}건
{n} 份信用卡帳單|{n} credit card statement[s]|カード明細 {n} 件|카드 청구서 {n}건
第 {n} 筆匯率|Exchange rate for entry {n}|{n} 件目の為替レート|{n}번째 항목의 환율
請輸入有效的正數匯率|Enter a valid rate above zero|0 より大きい有効なレートを入力してください|0보다 큰 유효한 환율을 입력해 주세요
套用到同日另 {n} 筆|Apply to {n} other item[s] on this date|同日のほかの {n} 件に適用|같은 날 다른 {n}건에 적용
{n} 筆未換算|{n} not converted|未換算 {n} 件|{n}건 미환산
有交易尚未換算，請先補上匯率再調整餘額。|Add the missing exchange rates before adjusting the balance.|残高を調整する前に未換算の取引の為替レートを設定してください。|환산되지 않은 거래가 있어요. 잔액 조정 전에 환율을 입력해 주세요.
帳戶、交易或匯率已變動，請重新核對。|The account, transaction or exchange rate changed. Check again.|口座、取引またはレートが変更されました。もう一度確認してください。|계좌, 거래 또는 환율이 바뀌었어요. 다시 확인해 주세요.
核對外幣入帳|Check foreign postings|外貨の計上額を確認|외화 반영 금액 확인
請核對帳戶入帳金額。|Check the amount posted to your account.|口座の計上額を確認してください。|계좌에 반영된 금액을 확인해 주세요.
沒有可以核對的外幣交易。|No foreign transactions to check.|確認できる外貨取引はありません。|확인할 외화 거래가 없어요.
已核對 {n} 筆外幣入帳|Checked {n} foreign transaction[s]|外貨取引 {n} 件を確認しました|외화 거래 {n}건을 확인했어요
填寫帳單上的實際扣款或入帳金額。確認後會更新原交易，不會再記一筆。|Enter the debit or credit on your statement. Confirming updates the original record once.|明細に記載された実際の引き落とし額または入金額を入力してください。確認すると元の取引を更新します。|명세서의 실제 출금 또는 입금 금액을 입력하세요. 확인하면 원래 거래가 수정돼요.
搜尋交易、日期或幣別|Search transactions, dates or currencies|取引・日付・通貨を検索|거래, 날짜 또는 통화 검색
核對第 {n} 筆|Check entry {n}|{n} 件目を確認|{n}번째 항목 확인
記帳時換算|At entry|記帳時の換算|기록 시 환산
依參考匯率|Reference rate|参考レート|참고 환율
第 {n} 筆實際入帳金額|Posted amount for entry {n}|{n} 件目の実際の計上額|{n}번째 거래의 실제 반영 금액
另有 {n} 筆已選交易在篩選範圍外|{n} selection[s] outside this filter|ほかに選択中の {n} 件がフィルター対象外です|필터 밖에 선택한 거래가 {n}건 더 있어요
餘額變動|Balance change|残高の増減|잔액 변동
已有相符的外幣入帳紀錄|Matches an existing foreign transaction|外貨の計上額が一致しました|일치하는 외화 기록이 있어요
收據文字|Receipt text|レシートのテキスト|영수증 텍스트
貼上收據文字|Paste receipt|テキストを貼り付け|영수증 붙여넣기
校對讀字|Review text|認識結果を修正|인식 결과 수정
請對照原圖修正總額和幣別，移除卡號與驗證碼。原文只在這裡使用。|Check the total and currency against the image. Remove card numbers and verification codes. The original text stays here.|画像と照らして合計と通貨を修正し、カード番号と認証コードを削除してください。原文はこの画面でのみ使用します。|사진과 대조해 합계와 통화를 수정하고 카드 번호와 인증 코드를 지워 주세요. 원문은 이 화면에서만 사용됩니다.
裝置讀到 NTS，已暫填新臺幣。請核對金額、日期與幣別。|The device read NTS. TWD is suggested. Check the amount, date and currency.|NTS を読み取ったため、台湾ドルを仮入力しました。金額、日付、通貨を確認してください。|NTS로 인식되어 대만 달러로 임시 입력했습니다. 금액, 날짜, 통화를 확인하세요.
裝置讀字|Read on device|端末で読み取る|기기에서 인식
貼上收據或付款通知的文字，在本機辨識|Read pasted receipt or payment text on this device|レシートや支払い通知の文を貼り付けて端末で読み取る|영수증 또는 결제 알림을 붙여넣고 기기에서 인식
貼上一張收據的商家、日期、品項和總額。請先移除卡號和驗證碼。原文只在這裡使用。|Paste the merchant, date, items and total from one receipt. Remove card numbers and verification codes first. The original text stays in this form.|レシート1枚の店名、日付、品目、合計を貼り付けてください。カード番号や認証コードは先に削除してください。原文はここだけで使用します。|영수증 한 장의 가게명, 날짜, 품목과 합계를 붙여넣으세요. 카드 번호와 인증 코드는 먼저 지워 주세요. 원문은 이 양식에서만 사용합니다.
保留金額旁的「總計」或「實付」字樣|Keep “Total” or “Amount paid” next to the amount|金額の横の「合計」や「決済金額」も含めてください|금액 옆에 ‘합계’나 ‘결제 금액’을 남겨 주세요
請先顯示金額，再貼上收據。|Show amounts before pasting a receipt.|金額を表示してから貼り付けてください。|금액을 표시한 후 영수증을 붙여넣으세요.
預覽記帳|Preview entry|記帳内容を確認|기록 미리보기
核對收據|Review receipt|レシートを確認|영수증 확인
請核對金額、日期與幣別。|Check the amount, date and currency.|金額、日付、通貨を確認してください。|금액, 날짜와 통화를 확인하세요.
未讀到明確日期，請核對交易日期。|No clear date found. Check the date before saving.|日付を読み取れません。取引日を確認してください。|날짜를 인식할 수 없습니다. 거래일을 확인하세요.
疑似包含敏感資料的圖片已移除。|A photo that may contain sensitive details was removed.|機密情報の可能性がある画像を除外しました。|민감한 정보가 있을 수 있는 사진을 제외했습니다.
疑似有敏感資料。請先遮住再辨識，或只保留交易內容。|Possible sensitive details. Cover them before scanning or keep just the transaction.|機密情報が含まれる可能性があります。隠してから読み取るか、取引内容のみを残してください。|민감한 정보가 있을 수 있습니다. 가린 뒤 인식하거나 거래 내용만 남겨 주세요.
儲存收據照片|Save receipt photo|レシート画像を保存|영수증 사진 저장
無法辨識，請貼上文字或手動填寫。|Couldn’t read this. Paste text or enter it by hand.|読み取れません。テキストを貼り付けるか手入力してください。|인식하지 못했습니다. 텍스트를 붙여넣거나 직접 입력하세요.
讀到不同的總額，請自行核對。|Several totals found. Please check the amount.|合計が複数あります。金額を確認してください。|합계가 여러 개입니다. 금액을 확인하세요.
找不到明確的付款總額。|No clear payment total found.|支払い総額を確認できません。|결제 총액을 확인할 수 없습니다.
付款狀態不明，請先確認是否完成交易。|Check whether the payment went through.|取引が完了したか確認してください。|거래가 완료되었는지 먼저 확인하세요.
請先確認退款是否已到帳。|Check whether the refund has arrived.|返金が入金されたか確認してください。|환불금이 입금됐는지 확인하세요.
請先確認收款是否已到帳。|Check whether the payment has arrived.|入金されたか確認してください。|금액이 입금됐는지 확인하세요.
請先確認退款金額。|Check how much was refunded.|返金額を確認してください。|환불 금액을 확인하세요.
無法使用裝置辨識。|On-device recognition is unavailable.|端末での読み取りを利用できません。|기기에서 인식할 수 없습니다.
轉出與到帳分日計算|Each side uses its own date|出金日と入金日を別々に集計|출금일과 입금일을 각각 반영합니다
請先顯示金額，再修改帳戶。|Show amounts before editing this account.|金額を表示してから口座を編集してください。|금액을 표시한 후 계좌를 수정하세요.
帳戶已停用。|This account is inactive.|この口座は無効です。|비활성 계좌입니다.
請先顯示帳戶餘額，再對帳。|Show this account’s balance before reconciling.|口座残高を表示してから照合してください。|계좌 잔액을 표시한 후 대조하세요.
帳戶或交易已變動，請重新對帳。|The account or its transactions changed. Reconcile again.|口座か取引が変更されました。再度照合してください。|계좌 또는 거래가 바뀌었습니다. 다시 대조하세요.
請核對餘額、幣別小數位數或算式。|Check the balance, decimal places or calculation.|残高や通貨の小数桁数、計算式を確認してください。|잔액, 통화 소수 자릿수 또는 계산식을 확인하세요.
到帳日在預估期外|Arrives after this forecast|入金日は予測期間外です|예측 기간 이후 입금
請先核對兩端的日期和餘額。|Check both dates and balances first.|両方の日付と残高を確認してください。|양쪽 날짜와 잔액을 확인하세요.
請先核對卡費到帳日與繳款日。|Check when the card payment arrives and when it’s due.|カードの入金日と支払期限を確認してください。|카드 대금 입금일과 납부일을 확인하세요.
轉出|Sent|出金|출금
轉入|Received|入金|입금
轉出 → {0} 轉入|Sent → {0} received|出金 → {0} 入金|출금 → {0} 입금
請核對信用額度。|Check the recorded credit limit.|登録した限度額をご確認ください。|기록한 한도를 확인하세요.
隱藏後仍會儲存剛輸入的餘額。|The balance you entered will be saved even when hidden.|非表示でも入力した残高は保存されます。|숨겨도 입력한 잔액이 저장됩니다.
請顯示餘額後再核對。|Show the balance to check it.|残高を表示してからご確認ください。|잔액을 표시한 뒤 확인하세요.
恢復原餘額|Restore original balance|元の残高に戻す|원래 잔액 복원
請核對金額和幣別的小數位數|Check the amount and decimal places for this currency|金額と通貨ごとの小数桁数をご確認ください|금액과 통화의 소수 자릿수를 확인하세요
請核對手續費。|Check the fee.|手数料をご確認ください。|수수료를 확인하세요.
官網查件|Track on carrier site|公式サイトで追跡|공식 사이트에서 조회
物流通知|Delivery notice|配送のお知らせ|배송 알림
貼上物流通知|Paste delivery notice|配送通知を貼り付け|배송 알림 붙여넣기
預覽進度|Preview status|進捗を確認|진행 상황 미리보기
物流商官網|Carrier site|配送業者の公式サイト|택배사 공식 사이트
選擇查件網站|Choose a tracking site|追跡サイトを選ぶ|조회 사이트 선택
選擇物流商|Select carrier|配送業者を選ぶ|택배사 선택
前往官網查件|Track on official site|公式サイトで確認|공식 사이트로 이동
帶入物流商|Use this carrier|配送業者を入力|택배사 적용
請在物流商官網輸入完整單號。芝芝不會代填或傳送包裹資料。|Enter the tracking number on the carrier’s site. No parcel details are filled in or shared.|追跡番号は配送業者のサイトで入力してください。荷物情報の自動入力や送信は行いません。|택배사 사이트에서 운송장 번호를 입력하세요. 배송 정보는 자동으로 입력하거나 전송하지 않아요.
在本機辨識，不保存通知原文。|Read on this device. The original message won’t be saved.|端末内で読み取り、通知本文は保存しません。|이 기기에서 인식하며 원문은 저장하지 않아요.
貼上單件包裹的配送、到貨或取件訊息|Paste a shipment, delivery or pickup notice for one parcel|荷物1件の発送・到着・受取通知を貼り付け|한 건의 배송, 도착 또는 수령 알림을 붙여넣으세요
先移除姓名、電話、地址與取件密碼。通知裡的連結不會開啟。|Remove names, phone numbers, addresses and pickup codes. Links stay closed.|名前、電話番号、住所、受取コードは削除してください。通知のリンクは開きません。|이름, 전화번호, 주소, 수령 코드를 지워 주세요. 알림 안의 링크는 열지 않아요.
日期已變更，請重新貼上。|The date changed. Paste again.|日付が変わりました。貼り直してください。|날짜가 바뀌었어요. 다시 붙여넣으세요.
物流進度|Delivery status|配送状況|배송 진행 상황
末碼相符|Matching suffix|末尾が一致|끝자리 일치
單號末碼|Tracking suffix|追跡番号の末尾|운송장 끝자리
取件期限|Pick up by|受取期限|수령 기한
預計到貨日|Estimated delivery|配達予定日|도착 예정일
將清除原日期|The previous date will be cleared|前の日付を消去します|기존 날짜가 지워져요
無法比對單號，請確認是同一件包裹。|Tracking number not matched. Check this is the right parcel.|追跡番号を照合できません。同じ荷物か確認してください。|운송장 번호를 대조할 수 없어요. 같은 택배인지 확인하세요.
日期不明，請手動確認。|Date unclear. Check manually.|日付が不明です。手動で確認してください。|날짜를 직접 확인해 주세요.
通知日期已過，請核對最新進度。|The date has passed. Check the latest status.|通知の日付は過ぎています。最新の状況をご確認ください。|알림 날짜가 지났어요. 최신 상태를 확인하세요.
帶入後仍可編輯，儲存表單才會更新。付款和退款紀錄不變。|Edit the details before saving. Payments and refunds are unchanged.|保存前に編集できます。支払いと返金の記録は変わりません。|저장하기 전까지 편집할 수 있어요. 결제와 환불 내역은 바뀌지 않아요.
重新貼上|Paste again|貼り直す|다시 붙여넣기
帶入表單|Fill in form|フォームに反映|양식에 적용
資料或權限已變動，請重新開啟。|Data or permissions changed. Reopen to continue.|情報または権限が変更されました。開き直してください。|데이터 또는 권한이 바뀌었어요. 다시 여세요.
請貼上一則物流通知。|Paste one delivery notice.|配送通知を1件貼り付けてください。|배송 알림 한 건을 붙여넣으세요.
有多個物流商或單號，請一次貼一件。|Multiple carriers or numbers found. Paste one parcel at a time.|配送業者または追跡番号が複数あります。1件ずつ貼り付けてください。|택배사 또는 번호가 여러 개예요. 한 건씩 붙여넣으세요.
單號末碼不同，請核對包裹。|Tracking suffix differs. Check the parcel.|追跡番号の末尾が異なります。荷物をご確認ください。|운송장 끝자리가 달라요. 택배를 확인하세요.
物流商不同，請核對包裹。|Carrier differs. Check the parcel.|配送業者が異なります。荷物をご確認ください。|택배사가 달라요. 택배를 확인하세요.
這則通知的進度不明，請手動更新。|Unclear status. Update manually.|進捗が不明です。手動で更新してください。|진행 상태를 알 수 없어요. 직접 수정하세요.
通知比現有進度早或包裹已結束，請手動核對。|The notice is older or the parcel is closed. Check manually.|古い通知または完了した荷物です。手動でご確認ください。|이전 알림이거나 배송이 종료됐어요. 직접 확인하세요.
按「更新狀態」可貼上通知或前往官網查件。|Update status to paste a notice or open the carrier’s site.|「状況を更新」で通知の貼り付けや公式サイトでの追跡ができます。|상태 업데이트에서 알림을 붙여넣거나 공식 사이트로 이동하세요.
請先顯示金額，再修改訂單或優惠券。|Show amounts before editing orders or coupons.|注文やクーポンの編集前に金額を表示してください。|주문 또는 쿠폰을 수정하려면 먼저 금액을 표시하세요.
價格追蹤|Price watch|価格の記録|가격 추적
匯入報價|Import prices|価格を読み込む|가격 가져오기
記錄報價|Add price|価格を記録|가격 기록
匯出報價|Export prices|価格を書き出す|가격 내보내기
移除報價|Remove price|価格を削除|가격 삭제
已移除報價|Price removed|価格を削除しました|가격을 삭제했습니다
已儲存報價|Prices saved|価格を保存しました|가격을 저장했습니다
報價表|Price table|価格表|가격표
選擇報價檔|Choose price file|価格ファイルを選択|가격 파일 선택
報價金額|Quoted price|提示価格|표시 가격
報價日期|Price date|記録日|가격 확인일
數量或容量|Quantity or volume|数量・容量|수량 또는 용량
重新選擇|Reselect|選び直す|다시 선택
預覽報價|Preview prices|価格を確認|가격 미리보기
儲存報價|Save prices|価格を保存|가격 저장
已到期望價|At target or lower|希望価格以下|목표가 이하
較上次低|Price dropped|前回よりお得|이전보다 저렴
圖表只列最近 30 筆。|Chart shows the latest 30 records.|グラフは直近30件です。|최근 30건을 표시합니다.
請核對報價金額|Check the price|価格を確認してください|가격을 확인하세요
報價幣別與物品不同|The currency differs from the item's|商品の通貨と一致しません|물품과 통화가 다릅니다
請核對報價的數量與單位|Check quantity and unit|数量と単位を確認してください|수량과 단위를 확인하세요
請核對商家名稱|Check the store name|店舗名を確認してください|상호를 확인하세요
報價單位無法換算為物品規格|Can't convert to the item's unit|商品の単位に換算できません|물품 단위로 환산할 수 없습니다
相同報價已存在|Already recorded|同じ記録があります|이미 기록한 가격입니다
物品名稱不同|Different item|商品名が異なります|물품명이 다릅니다
欄位數量不符|Column count mismatch|列数が合いません|열 수가 다릅니다
請一起提供數量和單位|Include both quantity and unit|数量と単位は両方入力してください|수량과 단위를 함께 입력하세요
請填今天或更早的報價日期|Use today or an earlier date|今日以前の日付を入力してください|오늘 또는 이전 날짜를 입력하세요
需要標題列和至少一筆報價|Include column headers and at least one price|見出しと価格を1件以上入力してください|머리글과 하나 이상의 가격이 필요합니다
請勾選要保留的報價|Select prices to save|保存する価格を選んでください|저장할 가격을 선택하세요
請核對表格中的引號|Check quotation marks|表の引用符を確認してください|표의 따옴표를 확인하세요
不同幣別或規格的舊報價只保留原價。|Past prices in other currencies or incompatible units keep their original values.|通貨や規格の異なる過去の価格はそのまま表示します。|다른 통화나 호환되지 않는 단위의 과거 기록은 원래 가격을 표시합니다.
新增或匯入報價後，芝芝會按同一規格比較並標出降價。沒有連線查價。|New prices are compared at the same quantity. Price drops appear here. No online checks.|記録した価格を同じ分量で比較し、値下がりを表示します。オンライン検索は行いません。|같은 용량으로 환산해 가격 하락을 표시합니다. 온라인 조회는 하지 않습니다.
物品或隱私設定已變動，請重新開啟。|The item or privacy settings changed. Reopen to continue.|商品またはプライバシー設定が変わりました。開き直してください。|물품 또는 개인정보 설정이 변경되었습니다. 다시 여세요.
修改物品|Edit item|持ち物を編集|물품 수정
物品名稱|Item name|名前|물품명
我的物品|My items|持ち物|내 물품
加入願望清單|Add to wish list|欲しい物に追加|위시리스트에 추가
加入物品|Add item|持ち物に追加|물품 추가
未填金額|No price|金額未入力|금액 미입력
物品已更新|Item updated|更新しました|물품을 수정했습니다
已加入物品管理|Item saved|持ち物に追加しました|물품을 추가했습니다
期望價格|Target price|希望価格|목표 가격
購買金額|Purchase price|購入金額|구매 금액
回顧日期|Review date|見直し日|검토일
購買日期|Purchase date|購入日|구매일
保固期限|Warranty ends|保証期限|보증 만료일
退貨期限|Return by|返品期限|반품 기한
目前估值|Current valuation|現在の評価額|현재 평가액
選填，列入實物資產|Optional. Include in physical assets|任意、現物資産に含む|선택 입력, 실물 자산에 포함
出售日期|Date sold|売却日|판매일
出售金額|Sale price|売却金額|판매 금액
追蹤退款|Track refund|返金を追跡|환불 추적
物品照片|Item photos|持ち物の写真|물품 사진
儲存物品|Save item|保存|물품 저장
使用日|Date used|使用日|사용일
使用心得|Notes on use|使った感想|사용 소감
儲存紀錄|Save record|記録を保存|기록 저장
估值歷程|Valuation history|評価額の履歴|평가 이력
原始訂單|Original order|元の注文|원래 주문
買到了，記一筆|Record purchase|購入を記録|구매 기록
使用日誌|Usage log|使用履歴|사용 일지
記一次使用|Log use|使用を記録|사용 기록
同名物品比價|Price history by name|同名の持ち物で比較|같은 물품 가격 비교
3D 收藏櫃|3D cabinet|3Dコレクション棚|3D 수납장
接下來兩週|Next two weeks|次の2週間|다음 2주
名稱、店家或標籤|Name, shop or tag|名前・店名・タグ|물품명, 매장, 태그
物品狀態|Item status|持ち物の状態|물품 상태
還沒有物品|No items yet|持ち物はまだありません|아직 물품이 없습니다
沒有符合的物品|No matching items|該当する持ち物はありません|일치하는 물품이 없습니다
已出售|Sold|売却済み|판매 완료
實物資產|Physical assets|現物資産|실물 자산
退款處理中|Refund in progress|返金処理中|환불 처리 중
已申請退款|Refund requested|返金申請済み|환불 요청 완료
已退款|Refunded|返金済み|환불 완료
查看交易|View transactions|取引を表示|거래 보기
取件截止|Pickup deadline|受取期限|수령 기한
待取件|Ready for pickup|受取待ち|수령 대기
保固到期|Warranty expires|保証期限|보증 만료
移除物品|Remove item|持ち物を削除|물품 삭제
願望清單哪些物品降價了？|Which wish list items have dropped in price?|欲しい物で値下がりした物は？|위시리스트에서 가격이 내려간 물건은?
有哪些報價已達到期望價？|Which items reached my target price?|希望価格に達した物は？|목표가에 도달한 물건은?
記下報價|Add price|価格を記録|가격 기록
比較來源|Store or source|店名・販売元|판매처
最新報價|Latest quote|最新の価格|최근 가격
最低報價|Lowest price|最安値|최저가
依物品規格換算已記錄的報價，未計入支出。|Prices are scaled to the item's quantity and excluded from spending.|品物の数量に合わせた記録上の価格です。支出には含みません。|물품 수량에 맞춰 환산한 기록이며 지출에 포함되지 않습니다.
請先顯示金額，再查看報價。|Unhide amounts to view prices.|金額を表示してから価格を確認してください。|금액 숨기기를 해제하고 가격을 확인하세요.
請先顯示金額，再編輯物品。|Unhide amounts to edit items.|金額を表示してから持ち物を編集してください。|금액을 표시한 후 물품을 편집하세요.
期間對帳|Reconcile a period|期間照合|기간 대조
請核對起訖日|Check both dates|開始日と終了日を確認してください|시작일과 종료일을 확인하세요
起日不能晚於迄日|Start must be on or before end|開始日は終了日以前にしてください|시작일은 종료일 이후일 수 없습니다
只能核對今天或之前的帳單|Choose an end date no later than today|終了日は今日以前にしてください|종료일을 오늘 또는 그 이전으로 설정하세요
請核對對帳單的金額與幣別|Check statement amounts and currency|明細の金額と通貨を確認してください|명세서 금액과 통화를 확인하세요
仍有未換算的交易。|Some transactions need exchange rates.|未換算の取引があります。|아직 환산되지 않은 거래가 있습니다.
請填入期末金額|Enter a closing balance|期末残高を入力してください|기말 잔액을 입력하세요
請核對日期與金額|Check the dates and amounts|日付と金額を確認してください|날짜와 금액을 확인하세요
起日|Start date|開始日|시작일
迄日|End date|終了日|종료일
期初帳面|Opening balance|期首残高|기초 잔액
期間存入|Credits|入金|입금액
期間扣除|Debits|出金|출금액
期末帳面|Closing balance|期末残高|기말 잔액
期初應繳|Opening amount due|期首の未払額|기초 미지급액
對帳單期初|Statement opening|明細の期首残高|명세서 기초
期末應繳|Closing amount due|期末の未払額|기말 미지급액
對帳單期末|Statement closing|明細の期末残高|명세서 기말
期初差額|Opening difference|期首差額|기초 차이
期末差額|Closing difference|期末差額|기말 차이
期間異動差額|Difference in activity|期間中の増減差額|기간 변동 차이
入帳日|Posting date|計上日|기장일
帳戶變化|Balance change|残高の変動|계좌 변동
未核對|Unchecked|未照合|미확인
已儲存對帳結果，餘額未變動|Saved. The balance is unchanged.|照合を保存しました。残高は変わりません。|결과를 저장했습니다. 잔액은 그대로입니다.
移除這次對帳？|Remove this reconciliation?|この照合結果を削除しますか？|대조 결과를 삭제할까요?
已移除對帳結果|Reconciliation removed|照合結果を削除しました|대조 결과를 삭제했습니다
本月至今|Month to date|今月分|이번 달
近 30 天|Last 30 days|直近30日|최근 30일
選填|Optional|任意|선택 사항
填入實際金額|Actual amount|実際の金額|실제 금액
帳面應繳|Recorded amount due|帳簿の未払額|장부상 미지급액
期末帳面金額|Recorded closing balance|帳簿の期末残高|장부상 기말 잔액
期末金額相符|Closing balance matches|期末残高が一致|기말 잔액 일치
原有帳面或核對狀態已變動|Recorded totals or review status changed|残高または確認状況が変わりました|기록된 잔액 또는 확인 상태가 변경되었습니다
已帶入這段期間的紀錄|Loaded saved figures|保存した記録を表示中|저장한 기록을 불러왔습니다
匯出對帳 CSV|Export CSV|CSVに書き出す|CSV 내보내기
移除對帳結果|Remove result|照合結果を削除|결과 삭제
更新對帳結果|Update result|照合を更新|결과 수정
儲存對帳結果|Save result|照合を保存|결과 저장
這段期間沒有交易。|No transactions in this period.|この期間に取引はありません。|이 기간에는 거래가 없습니다.
期間對帳紀錄|Reconciliation history|期間照合の履歴|기간 대조 기록
依核對日期排列|By date checked|照合日順|대조 날짜순
期末相符|Closing matches|期末一致|기말 일치
只保存對帳數字，不會調整餘額或更改交易的核對狀態。|Saving records these figures only. It leaves balances and individual checks unchanged.|照合結果だけ保存します。残高と各取引の確認状態は変わりません。|대조 수치만 저장합니다. 잔액이나 거래 확인 상태는 변경되지 않습니다.
期間異動相符，差額來自期初。|Activity matches. The difference was already present at the start.|期間内の増減は一致します。差額は期首からのものです。|기간 내 변동액이 일치합니다. 기초 잔액에서 발생한 차이입니다.
差額為對帳單減去帳面金額。可檢查未入帳、手續費或跨日轉帳。|Difference equals statement minus recorded amount. Check pending entries, fees and delayed transfers.|差額は明細から帳簿を引いた額です。未記帳の取引や手数料、日をまたぐ振替を確認してください。|차액은 명세서 금액에서 장부 금액을 뺀 값입니다. 미기장 내역, 수수료 및 날짜가 다른 이체를 확인하세요.
信用卡的負餘額表示欠款。對帳單請填正數應繳額，溢繳填負數。|A negative card balance means an amount owed. Enter dues as positive and overpayments as negative.|カード残高の負数は未払い分です。明細の請求額は正数、払い過ぎは負数で入力します。|카드의 음수 잔액은 미지급액입니다. 청구액은 양수, 초과 납부액은 음수로 입력하세요.
交易已變動，請重新開啟核對。|Transactions changed. Reopen to review.|取引が変わりました。照合を開き直してください。|거래가 변경되었습니다. 대조 화면을 다시 여세요.
請核對分帳金額。|Check each share.|割り勘の金額を確認してください。|분담 금액을 확인해 주세요.
請核對品項金額。|Check each item's amount.|各品目の金額を確認してください。|항목별 금액을 확인해 주세요.
請核對代墊金額。|Check how much each person paid.|各自が立て替えた金額を確認してください。|각자 먼저 낸 금액을 확인해 주세요.
請改用 12 字以內的其他稱呼。|Choose a different name of up to 12 characters.|12文字以内の別の名前にしてください。|12자 이내의 다른 이름을 사용해 주세요.
帳本預算|Book budget|帳簿の予算|장부 예산
已用完|Used up|使い切り|다 사용함
開封與回購|Usage & repeat purchases|開封と再購入|개봉 및 재구매
回購紀錄|Repeat purchases|再購入履歴|재구매 기록
登記回購|Log repeat purchase|再購入を記録|재구매 기록
開封日|Opened|開封日|개봉일
用完日|Finished|使い切った日|다 쓴 날
購買日|Purchased|購入日|구입일
記錄開封|Log opening|開封を記録|개봉 기록
修改開封日|Edit opening date|開封日を変更|개봉일 변경
記錄用完|Mark as used up|使い切りを記録|다 썼다고 기록
確認用完|Confirm used up|使い切りを確定|사용 완료 확인
修改使用期間|Edit usage dates|使用期間を変更|사용 기간 변경
日均成本|Cost per day|1日あたり|하루 비용
日均成本 {0}|{0} per day|1日あたり {0}|하루 {0}
同款購入|Purchased|購入点数|동일 상품 구입
購入合計|Purchase total|購入額の合計|구입 합계
平均用完時間|Average time to finish|平均使用日数|평균 소진 기간
同規格比上次|vs last, same size|同じ量での前回比|같은 용량의 직전 가격 대비
相同|No change|同額|같음
同帳本與幣別，按購入價計算，不扣部分退款。|Same book and currency. Purchase prices before partial refunds.|同じ帳簿と通貨の購入額です。一部返金を差し引く前の金額です。|같은 장부와 통화의 구입가 기준입니다. 부분 환불은 차감하지 않습니다.
另有 {0} 件未填價格。|{0} without a price.|ほかに価格未入力が {0} 件あります。|{0}개의 가격이 비어 있습니다.
請填寫用完日。|Enter the date you finished this item.|使い切った日を入力してください。|다 쓴 날짜를 입력해 주세요.
開封及用完日應依序落在購買日和今天之間。|Check the order of the dates, from purchase through today.|購入日から今日までの範囲で開封日、使い切り日の順に入力してください。|구입일과 오늘 사이에 개봉일, 사용 완료일 순으로 입력해 주세요.
使用日誌有超出這段期間的紀錄。|There are usage records outside these dates.|期間外の使用記録があります。|이 기간을 벗어난 사용 기록이 있습니다.
使用日不能比開封日早。|Usage cannot precede opening.|開封日より前の使用日は記録できません。|사용일은 개봉일보다 빠를 수 없습니다.
用完後會將這件物品的庫存歸零，並從資產移除估值。|Finishing sets this item's stock to zero and removes its value from assets.|使い切るとこの品の在庫はゼロになり、資産から評価額が外れます。|다 쓰면 이 물건의 재고를 0으로 바꾸고 자산에서 평가액을 뺍니다.
已記錄用完日|Finish date saved|使い切り日を記録しました|사용 완료일 저장됨
已更新開封日|Opening date saved|開封日を更新しました|개봉일 저장됨
開封日可留空，填寫後才估算日均成本。|Enter an opening date to calculate daily cost. This is optional.|開封日は任意です。入力すると1日あたりの費用を表示します。|개봉일을 입력하면 하루 비용을 계산합니다. 선택 사항입니다.
回購會新增一件物品，保留上次的使用紀錄。|Adds a new item and keeps the previous usage history.|新しい品を追加し、前回の使用記録も残します。|이전 사용 내역을 그대로 두고 새 물품을 추가합니다.
記一筆支出|New expense|支出を記録|지출 기록
只登記物品|Item only|品物だけ記録|물품만 기록
連結已有支出|Link an existing expense|既存の支出を選択|기존 지출 연결
搜尋支出或店家|Search expenses or stores|支出やお店を検索|지출 또는 상점 검색
同帳本、同幣別沒有可連結的支出。|No available expenses in the same book and currency.|同じ帳簿と通貨で連携できる支出はありません。|같은 장부와 통화로 연결할 수 있는 지출이 없습니다.
請回到物品，重新核對帳本、幣別與支出。|Return to the item and check the book, currency and expense.|品物に戻り、帳簿、通貨、支出をもう一度確認してください。|물품으로 돌아가 장부, 통화와 지출을 다시 확인해 주세요.
使用 {0} 天|{0} days of use|使用 {0} 日|{0}일 사용
{0} 天|{0} d|{0} 日|{0}일
儲存日期|Save date|日付を保存|날짜 저장
這個月有哪些物品用完了？|Which items did I use up this month?|今月使い切ったものは？|이번 달에 다 쓴 물건은?
回購花了多少錢？|How much did I spend on repeat purchases?|再購入はいくらですか？|재구매 비용은 얼마인가요?
請先顯示金額，再查看物品使用紀錄。|Show amounts to view item usage.|金額を表示してから使用履歴を開いてください。|금액을 표시한 후 사용 내역을 확인해 주세요.
用完 {0} 件|{0} items used up|使い切り {0} 件|다 쓴 물건 {0}개
回購 {0} 次|{0} repeat purchases|再購入 {0} 回|재구매 {0}회
日均成本 · {0} 件|Daily cost · {0} items|1日あたり · {0} 件|하루 비용 · {0}개
同帳本、同幣別、同名物品從第二次購入起計，未扣部分退款。|From the second purchase under the same name, book and currency, before partial refunds.|同じ帳簿、通貨、品名の2回目以降の購入額です。一部返金を差し引く前の金額です。|동일한 장부, 통화, 이름으로 두 번째 구매부터 계산합니다. 부분 환불은 차감하지 않습니다.
按用完日查詢，金額為物品購入價。|By finish date. Shows purchase prices.|使い切り日で検索し、購入額を表示します。|다 쓴 날짜와 구입가를 보여줍니다.
按開封日查詢，以購入價除以開封至用完或今天的日數。|By opening date. Purchase price divided by days from opening to finish or today.|開封日で検索し、購入額を開封日から使い切り日または今日までの日数で割ります。|개봉일로 검색합니다. 구입가를 개봉일부터 다 쓴 날 또는 오늘까지의 일수로 나눕니다.
核對品項 · {n} 項|Review {n} items|明細を確認・{n}点|품목 확인 · {n}개
品名與數量|Item and quantity|品名と数量|품명과 수량
分攤後|Adjusted|配分後|배분 후
小計|Subtotal|小計|소계
額外費用|Extra charges|追加料金|추가 비용
套用分攤|Apply allocation|配分する|배분 적용
還原原價|Restore prices|元の価格に戻す|원래 가격 복원
只留總額|Keep total only|合計だけ残す|합계만 남기기
合回一筆|Merge back|1件に戻す|다시 합치기
合回原收據？|Merge back into a single receipt?|元のレシートに戻しますか？|원래 영수증 한 건으로 합칠까요?
拆開後修改的品項會還原，移除或遮蔽的照片不會復原。|Item edits since the split will be undone. Removed or masked photos will stay that way.|分割後の編集は取り消されます。削除した写真や塗りつぶした部分は元に戻りません。|나눈 뒤 수정한 항목이 복원됩니다. 삭제하거나 가린 사진은 복원되지 않습니다.
已套用分攤。請先核對各項金額。|Allocated. Check each amount before saving.|配分しました。各金額をご確認ください。|배분했어요. 각 금액을 확인하세요.
品項不完整或與金額不同，按總額記帳|Items are incomplete or do not add up. Only the total will be recorded.|明細が不完全か金額が合わないため、合計額で記録します。|품목이 불완전하거나 금액이 맞지 않아 총액으로 기록합니다.
數量 {n}|Quantity {n}|数量 {n}|수량 {n}
與拆開記帳的收據總額相同|Matches the total of an itemized receipt|分割記帳したレシートの合計と一致します|나누어 기록한 영수증의 총액과 일치해요
收據過長，請只保留一筆交易的完整內容，或改用手動記帳。|The receipt is too long. Include only one complete transaction or enter it manually.|レシートが長すぎます。取引1件分だけにするか、手入力してください。|영수증이 너무 길어요. 거래 한 건의 전체 내용만 남기거나 직접 입력하세요.
折扣 {0}，依各項金額比例分攤。尾差從第一項起分配。|Discount of {0}, split in proportion to item prices. The first items take any rounding difference.|割引額 {0} を各品目の金額に応じて配分します。端数は先頭から順に割り当てます。|할인액 {0}을 각 금액에 비례해 나눕니다. 나머지는 첫 항목부터 배분합니다.
額外費用 {0}，依各項金額比例分攤。尾差從第一項起分配。|Extra charges of {0}, split in proportion to item prices. The first items take any rounding difference.|追加料金 {0} を各品目の金額に応じて配分します。端数は先頭から順に割り当てます。|추가 비용 {0}을 각 금액에 비례해 나눕니다. 나머지는 첫 항목부터 배분합니다.
起司收據卡|Cheese receipt|チーズのレシート|치즈 영수증
收據卡|Receipt card|レシートカード|영수증 카드
同帳本、同幣別的購買紀錄，按每件均價比較。|Compare the average unit price in this book and currency.|同じ帳簿、同じ通貨での購入時の平均単価を比較します。|같은 장부와 통화의 거래를 한 개당 평균 가격으로 비교합니다.
有退款的品項不比較單價。|Items with refunds are left out of price comparisons.|返金がある品目は単価を比較しません。|환불된 품목은 단가를 비교하지 않습니다.
{0} / 件|{0} each|{0} / 点|개당 {0}
明細與實付未核對，金額以總額為準。|Items do not add up to the payment. The total is used.|明細と支払額が一致しないため、合計を使用します。|명세와 결제액이 일치하지 않아 총액을 사용합니다.
實付|Paid|支払額|실제 지불액
編輯交易|Edit transaction|取引を編集|거래 편집
總額差異|Difference|合計の差|총액 차이
儲存收據卡|Save receipt image|レシート画像を保存|영수증 카드 저장
圖片包含商家、日期、品項與金額。原始照片與發票號碼不會匯出。|The image includes the merchant, date, items and amounts. Original photos and invoice numbers are left out.|画像に店名、日付、品目、金額を含めます。元の写真と伝票番号は含めません。|이미지는 상점, 날짜, 품목과 금액을 포함합니다. 원본 사진과 영수증 번호는 제외됩니다.
有品項|Itemized|明細あり|품목 있음
分開記帳 · {n} 筆|Split · {n} entries|分割記帳・{n}件|분리 기록 · {n}건
無法產生圖片|Unable to create the image|画像を作成できません|이미지를 만들 수 없습니다
收據 {n}|Receipt {n}|レシート {n}|영수증 {n}
匯出品項 CSV|Export item CSV|明細をCSV出力|품목 CSV 내보내기
資料已變更或無匯出權限，請重新選擇。|The data or export permission changed. Select again.|データまたは権限が変わりました。再度選択してください。|데이터 또는 내보내기 권한이 변경됐어요. 다시 선택하세요.
品項超過 50,000 列，請先依日期或商家縮小範圍。|Over 50,000 rows. Filter by date or merchant first.|明細が50,000行を超えています。日付や店名で絞り込んでください。|50,000행을 넘었어요. 날짜나 상점을 골라 범위를 좁히세요.
清單包括日期、時間、店家、收支、幣別、品項和金額。單據總額只列在每張的第一行。|Includes the date, time, merchant, type, currency, items and amounts. Each receipt total appears only on its first row.|日付、時刻、店名、収支、通貨、品目、金額を含みます。合計は各レシートの先頭行だけに表示します。|날짜, 시간, 상점, 수입과 지출, 통화, 품목, 금액이 포함돼요. 영수증마다 첫 행에만 총액이 나와요.
包含發票號碼|Include invoice numbers|伝票番号を含める|영수증 번호 포함
匯出帳本|Book to export|出力する帳簿|내보낼 장부
預覽前 {n} 列|Preview of the first {n} row[s]|最初の{n}行のプレビュー|처음 {n}행 미리보기
{n} 張收據 · {0} 列|{n} receipt[s] · {0} rows|レシート{n}枚・{0}行|영수증 {n}장 · {0}행
下載 CSV|Download CSV|CSVを保存|CSV 다운로드
每件均價 {0}|{0} each on average|平均単価 {0}|평균 단가 {0}
明細待核對|Check item prices|明細の確認が必要|명세 확인 필요
{n} 張收據 · 依商家整理，匯出清單不含照片。|{n} receipt[s], grouped by merchant. Exports omit photos.|レシート{n}枚を店ごとに整理しました。出力に写真は含みません。|영수증 {n}장을 상점별로 정리했어요. 사진은 제외됩니다.
請填寫有效的管理網址，不要包含帳號或密碼。|Enter a valid web address without a username or password.|ユーザー名やパスワードを含まない有効な URL を入力してください。|사용자 이름이나 비밀번호가 없는 유효한 웹 주소를 입력하세요.
恢復訂閱紀錄|Resume tracking|購読の記録を再開|구독 기록 재개
已恢復訂閱紀錄|Tracking resumed|購読の記録を再開しました|구독 기록을 재개했어요
試用中的服務按續費後的費率估算。|Trials are estimated at the renewal price.|試用中のサービスは更新後の料金で計算します。|체험 중인 서비스는 갱신 요금으로 계산해요.
這期帳單已變動，請重新確認。|The bill has changed. Please review it again.|請求が変更されました。もう一度ご確認ください。|청구서가 변경되었어요. 다시 확인해 주세요.
固定收支改為手動核對|Recurring entry switched to manual review|定期収支を手動確認に変更|고정 수입·지출을 수동 확인으로 전환
到期的固定收支|Recurring entries due|期日を迎えた定期収支|기한이 된 고정 수입·지출
有安排無法自動入帳，已改為手動核對。|Some entries need manual review because automatic recording failed.|自動記帳できなかった予定を手動確認に切り替えました。|자동 기록이 안 된 항목은 직접 확인하도록 변경했어요.
請核對這筆安排|Review this entry|この予定を確認してください|이 일정을 확인해 주세요
原帳戶已停用，請另選帳戶。|The original account is inactive. Select another account.|以前の口座は無効です。別の口座を選んでください。|기존 계좌가 비활성화되었어요. 다른 계좌를 선택해 주세요.
已停用的帳戶|Inactive account|無効な口座|비활성 계좌
後續也套用這項帳戶設定|Use this account setting for future entries|以後もこの口座設定を使う|이후에도 이 계좌 설정 사용
請說明每天、每週、每月或每年|Choose daily, weekly, monthly or yearly|毎日、毎週、毎月、毎年から選んでください|매일, 매주, 매월 또는 매년 중에서 선택해 주세요
核對固定收支|Match scheduled entry|定期収支と照合|고정 내역과 대조
到期安排|Due entries|期日を迎えた予定|기한이 된 일정
另記一筆收支？|Record a separate entry?|別の収支として記録しますか？|별도 내역으로 기록할까요?
另外記一筆|Record separately|別に記録|별도로 기록
待確認裡有相同的草稿。要合併請先返回，從草稿選「核對固定收支」。|There is a matching draft. Go back and choose “Match scheduled entry” on the draft to link it.|同じ下書きがあります。戻って、下書きの「定期収支と照合」を選んでください。|같은 초안이 있어요. 돌아가서 초안의 ‘고정 내역과 대조’를 선택하세요.
已有相同的交易。可以返回選「配對已記帳」。|A matching entry exists. Go back to link it.|同じ取引があります。戻って既存の取引を選んでください。|같은 거래가 있어요. 돌아가서 기존 거래와 연결할 수 있어요.
核對到期收支與草稿|Match scheduled entry and draft|定期収支と下書きを照合|고정 내역 및 초안 대조
核對到期收支與草稿？|Match this draft to the scheduled entry?|下書きを定期収支と照合しますか？|고정 내역과 초안을 연결할까요?
配對並入帳|Match and record|照合して記録|연결 후 기록
已配對並入帳|Matched and recorded|照合して記録しました|연결 후 기록했어요
可能是同一筆到期收支|Possible scheduled entry match|同じ定期収支の可能性|같은 고정 내역일 수 있어요
疑似同筆收支，改為手動核對|Possible match switched to manual review|一致の可能性があるため手動確認に変更|같은 내역일 수 있어 직접 확인으로 전환
可能有其他相同交易，請重新核對。|Another transaction may match. Review again.|同じ取引が他にもある可能性があります。ご確認ください。|같은 거래가 더 있을 수 있어요. 다시 확인하세요.
有多筆相符的收支，請逐筆核對。|Multiple matches. Check each one separately.|複数の候補があります。1件ずつ照合してください。|일치하는 내역이 여러 건입니다. 하나씩 확인하세요.
從工作計時帶入|Use work sessions|仕事の記録を使用|업무 기록에서 가져오기
選取工作計時|Select work sessions|仕事の記録を選ぶ|업무 기록 선택
預計入帳|Plan income|入金を予定|입금 예정
帶入工時|Use hours|時間を反映|근무 시간 적용
搜尋工作或專案|Find work or projects|仕事やプロジェクトを検索|업무 또는 프로젝트 검색
只列出已完成的個人工作和程式計時，按開始日篩選。只帶入合計工時，不會複製標題或備註。|Completed personal work and coding sessions, filtered by start date. Only total time is copied, excluding titles and notes.|開始日で絞り込んだ仕事とコーディングの個人記録。タイトルとメモを除き、合計時間だけを反映します。|시작일을 기준으로 완료한 개인 업무와 코딩 기록을 표시합니다. 제목과 메모 없이 총시간만 가져옵니다.
計時紀錄已變更，請清除後重選。|Sessions changed. Clear and select again.|記録が変わりました。選び直してください。|기록이 변경되었습니다. 선택을 지우고 다시 선택하세요.
選取的時段重疊，請取消重複的時段。|Deselect overlapping sessions.|重なる時間帯の選択を解除してください。|겹치는 기록을 해제하세요.
工時超過 744 小時，請分批計算。|Over 744 hours. Calculate in batches.|744 時間を超えています。分けて計算してください。|744시간이 넘습니다. 나누어 계산하세요.
這裡會顯示符合條件的工作計時。|Matching work sessions appear here.|条件に合う仕事の記録を表示します。|조건에 맞는 업무 기록이 여기에 표시됩니다.
還沒收到款項時，可以先加入預計收入。確認實收後才會記帳。|Plan an expected payment. It is recorded only after you confirm receipt.|受取前は入金予定に追加できます。受取確認後に記帳します。|예정 수입을 추가할 수 있어요. 수령을 확인한 후에만 기록됩니다.
已帶入試算的實收金額，費用已扣除。請核對入帳日與帳戶。|Estimated net pay after fees. Check the date and account.|費用を差し引いた手取り見込み額です。日付と口座をご確認ください。|비용을 차감한 예상 실수령액입니다. 날짜와 계좌를 확인하세요.
含篩選外的|Includes outside the filter|フィルター範囲外を含む|필터 외 포함
比較資產快照|Compare snapshots|資産記録を比較|자산 스냅샷 비교
新列入|Added|新たに追加|새로 포함
不再列入|Removed|対象外に変更|제외됨
未變動|Unchanged|変動なし|변동 없음
這兩筆快照有未換算的金額，先看各項的原幣變化。|Some amounts were not converted. Review changes in the original currency.|未換算の金額があります。各項目の元通貨で変化を確認できます。|환산하지 못한 금액이 있어 각 항목의 원래 통화로 변동을 표시합니다.
淨資產變動|Change in net assets|純資産の変動|순자산 변동
資產變動|Change in assets|資産の変動|자산 변동
負債變動|Change in liabilities|負債の変動|부채 변동
只看有變動的項目|Show changes only|変動のみ表示|변경 항목만 보기
兩次的帳面餘額相同。|Balances match in both snapshots.|両時点の残高が一致しています。|두 시점의 잔액이 같습니다.
這段期間沒有資產項目。|No assets in this period.|この期間に資産はありません。|이 기간에 자산이 없습니다.
原名稱|Previous name|以前の名前|이전 이름
原幣變動|Original currency change|元通貨での変動|원 통화 변동
部分項目未保存換算結果，以原幣顯示。|Some entries are shown in the original currency because no conversion was saved.|換算後の金額が保存されていない項目は元通貨で表示します。|환산액이 저장되지 않은 항목은 원래 통화로 표시합니다.
合計與逐項相差 {0}，請核對換算和四捨五入。|Items differ from the total by {0}. Check conversion and rounding.|合計との差額は {0} です。換算と丸めを確認してください。|항목 합계와 {0} 차이입니다. 환산과 반올림을 확인하세요.
依快照當時的匯率及估值比較。封存帳戶、支付訂單或更換幣別都會影響列入的項目。|Uses rates and values saved at each date. Archiving accounts, paying orders or changing currency can affect what is included.|記録時の為替レートと評価額を使用します。口座の保管、注文の支払い、通貨変更で対象が変わることがあります。|저장 당시의 환율과 평가액을 사용합니다. 계좌 보관, 주문 결제, 통화 변경에 따라 포함 항목이 달라질 수 있습니다.
請先儲存兩筆相同幣別的快照，或使用目前主幣別的快照和現在比較。|Save two snapshots in the same currency, or compare a snapshot in the current base currency with now.|同じ通貨で2回記録するか、現在の基準通貨の記録と今の金額を比較してください。|동일한 통화의 스냅샷 두 개를 저장하거나 현재 기준 통화의 스냅샷과 지금을 비교하세요.
匯出資產比較？|Export the comparison?|比較結果を書き出しますか？|자산 비교 결과를 내보낼까요?
檔案會列出兩次的所有項目、名稱和金額，沒有加密。|The file includes all items, names and amounts for both dates. It is unencrypted.|両時点の全項目、名前、金額が含まれます。暗号化されません。|양쪽의 모든 항목과 이름, 금액이 들어갑니다. 파일은 암호화되지 않습니다.
資產已變更，請重新核對。|Assets changed. Review them again.|資産が変わりました。もう一度確認してください。|자산이 변경되었습니다. 다시 확인하세요.
快照幣別|Snapshot currency|記録の通貨|스냅샷 통화
從快照|From|開始時点|시작 시점
比較到|To|比較先|비교 시점
這段期間含隱藏的帳戶。請改選其他快照。|This period includes hidden accounts. Choose other snapshots.|この期間には非表示の口座があります。別の時点を選んでください。|기간 내 숨김 계좌가 있습니다. 다른 시점을 선택하세요.
匯出資產比較|Export comparison|比較を書き出す|비교 내보내기
快照已移除或資料不完整。|The snapshot was removed or is incomplete.|記録が削除されたか情報が不足しています。|스냅샷이 삭제되었거나 정보가 부족합니다.
有快照資料不完整，已暫停顯示。|Incomplete snapshots are hidden.|情報が不足した記録は非表示です。|정보가 부족한 스냅샷은 표시되지 않습니다.
月度核對|Monthly review|月次照合|월별 대조
帳戶核對|Account checks|口座の照合|계좌 대조
已逐筆核對|Transactions checked|明細を照合済み|대조한 거래
帳面或核對紀錄已變動，請再次比對。|Transactions or checks changed. Compare again.|記録が変更されました。もう一度照合してください。|장부나 대조 내역이 변경되었어요. 다시 확인하세요.
負數為欠款，差額按帳單待還款計算。|A negative balance means money owed. Differences use the statement amount due.|マイナスは未払い分です。差額は請求額を基準に計算します。|음수는 미납액을 뜻해요. 차액은 청구 금액을 기준으로 계산해요.
帳戶依實際收付列示，包含代墊與轉帳。核對餘額不會新增交易。|Accounts include transfers and money you advanced. Checking a balance creates no transactions.|口座には立替や振替を含む実際の入出金を表示します。残高の照合で取引は追加されません。|대납과 이체를 포함한 실제 입출금을 표시해요. 잔액을 대조해도 거래는 추가되지 않아요.
逐筆核對|Check entries|明細を照合|개별 대조
匯出核對摘要？|Export review summary?|照合結果をエクスポートしますか？|대조 요약을 내보낼까요?
檔案含收支合計、各帳戶名稱與餘額，沒有加密。|This unencrypted file includes totals, account names and balances.|暗号化されていないファイルに収支合計、口座名、残高が含まれます。|암호화되지 않은 파일에 수입과 지출 합계, 계좌 이름과 잔액이 포함돼요.
資料或權限已變更，請重新核對。|Data or permissions changed. Check again.|データか権限が変わりました。もう一度確認してください。|데이터나 권한이 변경됐어요. 다시 대조하세요.
待核對事項|Items to check|要確認項目|대조할 항목
同一筆交易可能出現在不同組。|One transaction may appear in several groups.|同じ取引が複数のグループに含まれる場合があります。|하나의 거래가 여러 그룹에 포함될 수 있어요.
匯出核對摘要|Export review summary|照合結果を書き出す|대조 요약 내보내기
草稿和到期安排|Drafts and items due|下書きと期日になった予定|초안 및 기한이 된 일정
可能重複|Possible duplicates|重複の可能性|중복 가능성
核對後再決定是否修改|Review before editing|照合してから編集|대조 후 수정 여부 결정
組|groups|組|그룹
已標記交易|Flagged transactions|フラグ付き取引|표시된 거래
查明後可逐筆確認|Confirm each after checking|確認できた明細ごとに確定|내역 확인 후 개별 승인
缺少匯率|Missing rates|為替レートなし|환율 누락
補上換算資料再看合計|Add rates to see totals|レート入力後に合計を表示|환율을 입력하면 합계 표시
指定後才會反映在帳戶餘額|Choose an account to update its balance|口座を指定すると残高に反映|계좌를 지정하면 잔액에 반영
尚未核對|Unchecked|未照合|미대조
期末有差額|Closing difference|期末残高に差額あり|기말 차액 있음
期初有差額|Opening difference|期首残高に差額あり|기초 차액 있음
需重新核對|Review again|再照合が必要|재대조 필요
顯示金額後，才能核對收支和差額。|Show amounts to review totals and differences.|金額を表示すると収支と差額を照合できます。|금액을 표시하면 수입, 지출 및 차액을 대조할 수 있어요.
有交易連到隱藏金額的帳戶。請先到帳戶設定顯示金額。|A linked account has hidden amounts. Show amounts in account settings first.|関連口座の金額が非表示です。先に口座設定で表示してください。|거래와 연결된 계좌의 금액이 숨겨져 있어요. 계좌 설정에서 먼저 표시하세요.
請先解鎖相關帳本，再核對這段期間。|Unlock the linked books before reviewing this period.|先に関連する帳簿のロックを解除してください。|먼저 관련 가계부의 잠금을 해제하세요.
帳本與多人分帳|Books and splits|帳簿と割り勘|가계부 및 나눠 내기
帳戶或隱私設定已變動，請重新開啟。|Account or privacy settings changed. Reopen to continue.|口座またはプライバシー設定が変わりました。開き直してください。|계좌 또는 개인정보 설정이 변경됐어요. 다시 열어 주세요.
這段期間沒有待核對項目。|Nothing to check in this period.|この期間に要確認の項目はありません。|이 기간에 대조할 항목이 없어요.
匯率設定|Exchange rates|為替レート設定|환율 설정
待換算|Rate needed|換算待ち|환산 대기
清除期間|Clear dates|期間を解除|기간 해제
已抵扣退款|Refunds deducted|返金分を差引済み|차감한 환불액
收支按個人分攤計算，轉帳本金不列入。帳戶餘額使用各自的幣別。|Totals use your share and exclude transfer principal. Each account shows its own currency.|収支は自分の負担分で、振替元金を除きます。残高は各口座の通貨で表示します。|수입과 지출은 개인 분담액 기준이며 이체 원금은 제외해요. 잔액은 각 계좌의 통화로 표시해요.
日期、名稱與金額相同，或發票號碼相同。請自行比對憑證，這裡不會自動刪除。|Same date, title and amount, or same invoice number. Compare receipts. Nothing is deleted automatically.|日付、名前、金額、または伝票番号が同じです。証憑を確認してください。自動的に削除されることはありません。|날짜, 이름, 금액 또는 영수증 번호가 같아요. 증빙을 확인하세요. 자동으로 삭제하지 않아요.
目前帳面餘額|Current book balance|現在の帳簿残高|현재 장부 잔액
交易編號或發票相同，或同日、同名、同幣別及同金額。請先核對，不會自動刪除。|Same transaction ID or invoice, or a matching date, name, currency and amount. Compare the records. Nothing is deleted automatically.|取引番号や伝票が同じか、日付・名前・通貨・金額が一致しています。照合してください。自動削除はされません。|거래 번호나 영수증이 같거나 날짜, 이름, 통화와 금액이 같아요. 먼저 확인해 주세요. 자동으로 삭제하지 않아요.
分開保留這組交易？|Keep these as separate transactions?|それぞれ別の取引として残しますか？|별도의 거래로 유지할까요?
保留每筆金額並收起這組提醒。日後補登或修改這組交易時，會再重新比對。|Keep each amount and dismiss this alert. Adding or editing matching entries triggers another check.|各金額を残して通知を閉じます。対象の取引を追加または修正したときに再照合します。|각 금액을 유지하고 알림을 닫아요. 같은 그룹에 거래를 추가하거나 수정하면 다시 대조해요.
這組交易會回到待核對清單，金額和交易內容都不會改變。|Return this group to the review list without changing amounts or transaction details.|金額や内容を変更せずに、このグループを照合待ちに戻します。|금액과 거래 내용을 바꾸지 않고 대조할 항목으로 되돌려요.
分開保留|Keep separate|別々に残す|별도로 유지
已分開保留|Kept as separate transactions|別々に残しました|별도 거래로 유지했어요
確認為不同交易|Mark as distinct|別の取引と確認|별개 거래로 확인
恢復重複提醒|Restore duplicate alert|重複の通知を戻す|중복 알림 복원
恢復重複提醒？|Restore duplicate alert?|重複の通知を戻しますか？|중복 알림을 복원할까요?
恢復提醒|Restore alert|通知を戻す|알림 복원
已恢復提醒|Alert restored|通知を戻しました|알림을 복원했어요
交易或權限已變動，請重新核對。|Transactions or permissions changed. Please check again.|取引または権限が変更されました。もう一度照合してください。|거래 또는 권한이 변경됐어요. 다시 대조해 주세요.
先假設期初相符。|Assuming the opening balance matches.|期首残高が一致すると仮定します。|기초 잔액이 일치한다고 가정해요.
已扣除期初差額。|Opening difference excluded.|期首の差額は除外済みです。|기초 차액은 제외했어요.
按帳戶收付方向核對|Check the account change|口座の増減を照合|계좌 증감 대조
收合差額線索|Hide possible matches|差額の候補を閉じる|차액 단서 접기
找差額線索|Find possible matches|差額の候補を探す|차액 단서 찾기
沒有相符的單筆金額或兩筆同向草稿。|No matching entry or pair of drafts in the same direction.|一致する明細や同じ方向の下書き二件はありません。|일치하는 거래 한 건이나 방향이 같은 초안 두 건을 찾지 못했어요.
帳內方向相反，請查對帳單是否有這筆|Opposite entry. Check if it appears on your statement.|逆方向の明細です。取引明細書に記載があるか確認してください。|반대 방향 거래예요. 명세서에 있는지 확인하세요.
待確認 · 兩筆合計相符|Pending · Two entries match together|未確定 · 2件の合計が一致|대기 중 · 두 건의 합계 일치
待確認 · 金額相符|Pending · Matching amount|未確定 · 金額が一致|대기 중 · 금액 일치
可能的手續費|Possible fee|手数料の可能性|추정 수수료
有多種兩筆組合，請到待確認逐筆比對。|Several pairs match. Review the pending entries individually.|候補が複数あります。未確定明細を1件ずつ確認してください。|가능한 조합이 여러 개예요. 대기 내역을 하나씩 대조하세요.
請比對原始憑證。這裡不會入帳、刪除或調整餘額。|Compare the originals. No entries or balances will change here.|原本を確認してください。ここで記帳、削除、残高調整は行いません。|원본을 확인하세요. 여기서 기록, 삭제 또는 잔액 조정은 하지 않아요.
斜看|Tilt|斜め|비스듬히
側邊|Edge|側面|옆면
無法讀取卡面，請再試一次或重新匯入照片。|Couldn’t read the artwork. Retry or import the photo again.|カードの画像を読み込めません。再試行するか、写真を取り込み直してください。|카드 이미지를 읽을 수 없어요. 다시 시도하거나 사진을 다시 가져오세요.
卡片已變更或隱藏，請重新開啟預覽。|The card changed or is hidden. Reopen the preview.|カードが変更されたか非表示になりました。プレビューを開き直してください。|카드가 바뀌었거나 숨겨졌어요. 미리보기를 다시 여세요.
匯出立體卡片？|Export a 3D card?|3D カードを書き出しますか？|3D 카드를 내보낼까요?
匯出正面卡圖？|Export the card front?|表面の画像を書き出しますか？|카드 앞면을 내보낼까요?
檔案包含可見的插畫或照片取景，不含帳戶文字與金額。檔案未加密，請先檢查照片內容。|Only the visible artwork or photo crop is included. Account labels and amounts are left out. Check your photo before exporting this unencrypted file.|見えているイラストまたは写真の範囲だけを書き出します。口座の文字や金額は含まれません。暗号化されないので、写真を確認してください。|화면에 보이는 그림이나 사진 영역만 담겨요. 계좌 정보와 금액은 제외돼요. 파일이 암호화되지 않으니 사진을 확인하세요.
無法匯出卡面，請再試一次。|Couldn’t export this design. Try again.|カードの書き出しに失敗しました。もう一度お試しください。|카드 이미지를 내보낼 수 없어요. 다시 시도하세요.
拖曳或使用方向鍵翻轉卡片，按 Enter 重設角度|Drag or use arrow keys to turn the card. Press Enter to reset the angle.|ドラッグか矢印キーでカードを回転。Enter キーで角度をリセット|드래그하거나 방향키로 카드를 돌리고 Enter 키로 각도를 초기화하세요
拖曳卡片，翻看不同角度|Drag to rotate|ドラッグで回転|드래그해서 돌리기
卡片角度|Card angle|カードの角度|카드 각도
卡面 PNG|Front PNG|表面 PNG|앞면 PNG
模型 GLB|3D GLB|モデル GLB|모델 GLB
立體卡面|3D card|立体カード|3D 카드
照片取景，可拖曳、雙指縮放或使用方向鍵|Photo crop. Drag, pinch to zoom, or use arrow keys|ドラッグ、ピンチ、矢印キーで写真の範囲を調整|사진 자르기. 드래그하거나 두 손가락으로 확대하거나 방향키를 사용하세요
處理中…|Processing…|処理中…|처리 중…
更換照片|Replace photo|写真を変更|사진 변경
立體預覽|3D preview|3D プレビュー|3D 보기
移除照片|Remove photo|写真を外す|사진 제거
請先解鎖相關帳本，再修改卡面。|Unlock the linked books before editing the design.|カードを編集する前に関連帳簿のロックを解除してください。|연결된 장부를 잠금 해제한 후 디자인을 변경하세요.
請先解鎖相關帳本。|Unlock the linked books first.|関連する帳簿のロックを解除してください。|연결된 장부의 잠금을 먼저 해제하세요.
更換卡面|Change design|カードデザインを変更|카드 디자인 변경
已更換卡面|Design updated|デザインを変更しました|디자인을 변경했어요
儲存卡面|Save design|デザインを保存|디자인 저장
匯出 GLB|Export GLB|GLB を書き出す|GLB 내보내기
匯出 PNG|Export PNG|PNG を書き出す|PNG 내보내기
儲存空間不足，請先清出空間。|Storage is full. Free up some space first.|空き容量が不足しています。容量を確保してください。|저장 공간이 부족해요. 먼저 공간을 확보하세요.
收據沒有儲存，請重試。|Couldn’t save the receipt. Try again.|レシートを保存できませんでした。再試行してください。|영수증을 저장하지 못했어요. 다시 시도하세요.
手帳相片|Journal photo|手帳の写真|다이어리 사진
請等照片處理完再儲存。|Wait for photo processing to finish before saving.|写真の処理が終わってから保存してください。|사진 처리가 끝난 뒤 저장하세요.
收據原圖|Original receipt|レシートの元画像|영수증 원본
遮住敏感資料|Redact details|個人情報を隠す|민감 정보 가리기
左側|Left|左|왼쪽
頂端|Top|上|위
高度|Height|高さ|높이
無法處理這張照片，請再選一次。|Couldn’t process this photo. Select it again.|写真を処理できません。選び直してください。|사진을 처리할 수 없어요. 다시 선택하세요.
拖曳或按「新增黑框」，蓋住卡號、驗證碼和個人資料。套用後只保留遮好的圖片。|Drag or select “Add box” to cover card numbers, codes and personal details. Only the redacted copy is kept when you apply it.|ドラッグまたは「黒枠を追加」でカード番号、認証コード、個人情報を隠してください。適用後は加工済みの画像のみ残ります。|드래그하거나 ‘가림 상자 추가’를 눌러 카드 번호, 인증 코드와 개인 정보를 가리세요. 적용하면 가려진 사진만 남아요.
新增黑框|Add box|黒枠を追加|가림 상자 추가
收起微調|Hide controls|調整を閉じる|조정 닫기
微調最後一框|Edit last box|最後の枠を調整|마지막 상자 조정
套用遮罩|Apply redaction|マスクを適用|가리기 적용
匯入的照片|Imported photo|取り込んだ写真|가져온 사진
這一頁無法顯示，仍可手動補列。|Page preview unavailable. You can still enter transactions.|このページは表示できません。手入力は可能です。|페이지를 표시할 수 없어요. 직접 추가할 수 있어요.
已帶入裝置讀到的交易，請對照原頁再套用。|Compare the entries read on this device with the original before applying.|端末で読み取った取引を元のページと照らし合わせてください。|기기에서 읽은 거래를 원본과 대조한 후 적용하세요.
無法確認日期和金額，請參照原頁自行輸入。|Couldn’t verify dates and amounts. Enter them from the original page.|日付と金額を確認できません。元のページを見ながら入力してください。|날짜와 금액을 확인할 수 없어요. 원본을 보며 직접 입력하세요.
帳單原頁|Original page|明細書の原本|명세서 원본
符合寬度|Fit width|幅に合わせる|너비에 맞춤
放大原頁|Zoom in|原本を拡大|원본 확대
正在讀取原頁…|Loading page…|ページを読み込んでいます…|페이지 읽는 중…
先顯示前 100 筆。其餘可在匯入預覽核對。|Showing the first 100 entries. Check the rest in the import preview.|最初の 100 件を表示中です。残りは取り込みプレビューで確認できます。|처음 100건을 표시해요. 나머지는 가져오기 미리보기에서 확인하세요.
補上交易|Add missing entries|取引を補う|누락 거래 추가
每行一筆，請略過帳戶餘額與卡號。|One entry per line. Omit balances and card numbers.|1 行に 1 件。口座残高やカード番号は不要です。|한 줄에 한 건씩 입력하세요. 계좌 잔액과 카드 번호는 제외하세요.
返回清單|Back to list|一覧に戻る|목록으로
正在讀取 PDF…|Reading PDF…|PDF を読み込んでいます…|PDF 읽는 중…
這份 PDF 沒有頁面。|This PDF has no pages.|この PDF にはページがありません。|이 PDF에 페이지가 없어요.
無法讀取 PDF，請確認檔案完整。|Couldn’t read the PDF. Check that the file is complete.|PDF を読み込めません。ファイルが完全か確認してください。|PDF를 읽을 수 없어요. 파일이 온전한지 확인하세요.
最多匯入 50,000 筆，請分成幾份再試。|Import up to 50,000 entries at a time. Split the file and retry.|取り込みは一度に 50,000 件までです。分割して再試行してください。|한 번에 최대 50,000건까지 가져와요. 파일을 나눠 다시 시도하세요.
只在本機讀取。請逐頁核對，原始 PDF 不會附在交易上。|Review each page on this device. The PDF stays local and isn’t attached to entries.|端末内だけで読み取ります。各ページを確認してください。PDF は取引に添付されません。|기기에서만 읽어요. 페이지별로 확인하세요. PDF는 거래에 첨부되지 않아요.
全選交易頁|All transaction pages|取引ページを全選択|거래 페이지 전체 선택
無文字層|No text layer|テキストなし|텍스트 없음
沒有明確交易|No clear transactions|取引を特定できません|식별된 거래 없음
查看原頁|View page|原本を見る|원본 보기
預覽交易|Preview entries|取引を確認|거래 미리보기
請先顯示金額再讀取 PDF。|Show amounts before opening the PDF.|金額を表示してから PDF を開いてください。|금액을 표시한 뒤 PDF를 여세요.
選擇帳單頁面|Select statement pages|明細ページを選択|명세서 페이지 선택
日期缺少年份或無效|Invalid date or missing year|年の記載がないか無効な日付|연도 누락 또는 잘못된 날짜
沒有清楚的交易名稱|Missing transaction name|取引名が不明|거래 이름 불명확
餘額或合計列|Balance or total|残高または合計行|잔액 또는 합계 행
欄位位置不明|Unclear column positions|列の位置が不明|열 위치 불명확
有多個金額|Multiple amounts|金額が複数|금액이 여러 개
金額無法判斷|Unclear amount|金額が不明|금액 불명확
收支方向不明|Unclear direction|入出金の区別が不明|수입 및 지출 구분 불가
幣別無法辨認|Unknown currency|通貨が不明|통화 확인 불가
這份 PDF 已加密，請改用可直接開啟的副本或匯出檔。|This PDF is encrypted. Use a copy that opens directly or an exported statement.|この PDF は暗号化されています。直接開けるコピーまたは明細の書き出しファイルを使ってください。|암호화된 PDF예요. 바로 열 수 있는 사본이나 내보낸 명세서를 사용하세요.
沒有可讀的交易列。|No readable transactions.|読み取れる取引がありません。|읽을 수 있는 거래가 없어요.
匯入第 {n} 頁|Import page {n}|{n} ページを取り込む|{n}페이지 가져오기
已讀取 {n} 筆|{n} entries read|{n} 件読み取り済み|{n}건 읽음
第 {n} 列|Row {n}|{n} 行目|{n}번째 행
另有 {n} 列|{n} more row[s]|ほか {n} 行|외 {n}행
套用 {n} 筆|Apply {n} entries|{n} 件を適用|{n}건 적용
{n} 列未帶入|{n} row[s] skipped|{n} 行をスキップ|{n}행 제외
有 {n} 列未帶入，可查看原頁補上。|Skipped {n} row[s]. Review the original to add missing entries.|{n} 行を除外しました。原本を見て補えます。|{n}행을 제외했어요. 원본을 보며 추가할 수 있어요.
有 {n} 列無法判讀。請依範例修改，金額前加 + 代表收入。|Couldn’t read {n} row[s]. Use the example and prefix income with +.|{n} 行を読み取れません。入力例に合わせて修正し、入金には + を付けてください。|{n}행을 읽을 수 없어요. 예시처럼 수정하고 수입은 금액 앞에 +를 붙이세요.
匯入模型用量|Import model usage|モデル使用量を読み込む|모델 사용량 가져오기
輸入 Token|Input tokens|入力トークン|입력 토큰
輸出 Token|Output tokens|出力トークン|출력 토큰
快取 Token|Cached tokens|キャッシュトークン|캐시 토큰
虹幣用量|Rainbow coins used|虹コイン使用数|사용한 무지개 코인
對應功能|Feature|対象機能|해당 기능
會員方案|Membership plan|会員プラン|회원 요금제
模型或服務|Model or service|モデルまたはサービス|모델 또는 서비스
輸入|Input|入力|입력
輸出|Output|出力|출력
快取|Cache|キャッシュ|캐시
用量檔過大，請分成每份 8 MB、50,000 列以內。|Split into files of up to 8 MB and 50,000 rows.|8 MB、5 万行以内に分割してください。|8MB, 5만 행 이하로 나눠 주세요.
請保留日期、模型，以及費用或 Token 用量欄。|Include the date, model and either cost or token usage.|日付、モデル、費用またはトークン使用量の列を残してください。|날짜, 모델, 비용 또는 토큰 사용량 열을 포함해 주세요.
日期無效|Invalid date|無効な日付|잘못된 날짜
模型名稱無效|Invalid model name|無効なモデル名|잘못된 모델 이름
欄位重複或位置不明|Duplicate or misaligned fields|列の重複または位置の不一致|열이 중복되거나 어긋나요
費用無效或為負值|Invalid or negative cost|費用が無効または負の値|비용이 잘못되었거나 음수예요
幣別無效|Invalid currency|無効な通貨|잘못된 통화
用量須為非負整數|Enter a nonnegative whole number|使用量は 0 以上の整数で入力してください|사용량은 0 이상의 정수여야 해요
欄位可能含敏感內容|May contain sensitive data|機密情報が含まれる可能性があります|민감한 정보가 포함되었을 수 있어요
沒有可記的費用或用量|No cost or usage to record|記録できる費用や使用量がありません|기록할 비용이나 사용량이 없어요
快取多於輸入|Cached tokens exceed input|キャッシュ数が入力数を超えています|캐시가 입력보다 많아요
請填入模型單價|Enter model rates|単価を入力してください|모델 단가를 입력해 주세요
低於幣別的最小單位|Below the currency unit|通貨の最小単位未満|최소 통화 단위 미만
超出可記錄的範圍|Out of range|記録可能な範囲を超えています|기록 가능한 범위를 넘었어요
帳單列為零元|Zero billed|請求額がゼロ|청구 금액이 0이에요
模型用量|Model usage|モデル使用量|모델 사용량
輸入含快取|Input includes cache|キャッシュを含む入力|캐시 포함 입력
費率試算|Estimated cost|料金試算|예상 비용
一般輸入|Uncached input|通常入力|일반 입력
每百萬 Token 單價|Price per million tokens|100 万トークンあたりの単価|100만 토큰당 단가
只試算沒有費用的列。依服務商提供的單價填寫，用不到的欄位可留空。|Set provider rates only for unpriced rows. Leave unused fields blank.|費用のない行のみ試算します。提供元の単価を入力し、使わない欄は空欄にしてください。|비용이 없는 행만 계산해요. 제공업체 단가를 입력하고 쓰지 않는 항목은 비워 두세요.
更多模型|More models|ほかのモデル|모델 더 보기
未填幣別時|Default currency|通貨未指定時|통화 미지정 시
合併用量|Group usage|集計単位|사용량 합산
按日|By day|日別|일별
按月|By month|月別|월별
同一模型、幣別、功能和方案先合計再四捨五入。按月合併採最後一次使用日。|Totals are rounded by model, currency, feature and plan. Monthly entries use the last usage date.|モデル、通貨、機能、プランごとに集計後、四捨五入します。月別の場合は最終利用日を使います。|같은 모델, 통화, 기능, 요금제별로 합산 후 반올림해요. 월별 기록은 마지막 사용일을 써요.
輸入已含快取|Input already includes cache|入力はキャッシュを含む|입력에 캐시 포함
計入重複列|Include repeated rows|重複する行を含める|중복 행 포함
費用預覽|Cost preview|費用の確認|비용 미리보기
選取未重複|Select unique items|重複以外を選択|중복 제외 선택
查看更多|Show more|もっと見る|더 보기
只建立專案草稿，不動個人收支。試算費用請與服務商帳單核對後再入帳。|Personal balances stay unchanged. Check estimated costs against the provider bill before posting project drafts.|個人の収支は変わりません。試算額は請求書と照合してからプロジェクトの下書きを記帳してください。|개인 수지는 바뀌지 않아요. 예상 비용은 청구서와 대조한 뒤 프로젝트 초안을 기록하세요.
送到待確認|Send for review|確認待ちに追加|확인 대기로 보내기
選擇用量報表|Select a usage report|使用量レポートを選択|사용량 보고서 선택
保留日期、模型，以及費用或 Token 用量欄。金鑰和對話內容請先移除。|Keep the date, model and cost or token counts. Remove API keys and conversation text first.|日付、モデル、費用またはトークン数を残し、キーと会話の内容は先に削除してください。|날짜, 모델, 비용 또는 토큰 사용량을 남기고 키와 대화 내역을 먼저 지워 주세요.
選擇檔案|Choose file|ファイルを選択|파일 선택
下載欄位範本|Download template|ひな形をダウンロード|양식 다운로드
CSV、TSV、Excel 或 JSON · 8 MB 以內|CSV, TSV, Excel or JSON · Up to 8 MB|CSV、TSV、Excel または JSON · 8 MB 以内|CSV, TSV, Excel 또는 JSON · 최대 8MB
或貼上用量表|Or paste usage data|または使用量を貼り付け|또는 사용량 표 붙여넣기
預覽用量|Preview usage|使用量を確認|사용량 미리보기
試算費用，請核對實際帳單|Check this estimate against the actual bill|試算額を実際の請求書と照合してください|예상 비용을 실제 청구서와 대조하세요
讀字沒有完成，請改用文字輸入或重新選取清楚的照片。|Could not read the image. Enter text or choose a clearer photo.|文字を読み取れませんでした。文字を入力するか、鮮明な写真を選んでください。|글자를 읽지 못했어요. 직접 입력하거나 선명한 사진을 선택해 주세요.
換算幣別|Converted currency|換算先通貨|환산 통화
交易編號|Transaction ID|取引番号|거래 번호
原交易編號|Original transaction ID|元の取引番号|원거래 번호
請先顯示金額，再匯出帳單。|Show amounts before exporting transactions.|金額を表示してから書き出してください。|금액을 표시한 다음 내역을 내보내세요.
帳戶已封存或移除，請重新選擇。|The account was archived or removed. Choose another.|この口座は保管または削除されました。選び直してください。|계좌가 보관 또는 삭제되었어요. 다시 선택하세요.
這個檔案讀不到，請改用 CSV。|Couldn’t read this file. Try CSV.|読み取れません。CSV をお試しください。|파일을 읽지 못했어요. CSV로 다시 시도하세요.
附件超過 25 MB，請先分段。|Split attachments larger than 25 MB first.|添付ファイルが 25 MB を超えています。分割してください。|25 MB가 넘는 첨부 파일은 나눠서 올리세요.
帳本資料已變動，請重新選擇檔案。|The book changed. Select your file again.|帳簿が更新されました。ファイルを選び直してください。|장부가 변경되었어요. 파일을 다시 선택하세요.
有退款加總超出原金額，請先取消勾選並核對。|Refunds exceed the original amount. Uncheck and review them first.|返金総額が元の金額を超えています。チェックを外して確認してください。|환불 합계가 원금액을 초과해요. 선택을 해제하고 확인하세요.
帳單有變動，請重新核對撤回明細。|Entries changed. Review the list again before undoing.|明細が変更されました。取り消す内容をもう一度確認してください。|내역이 바뀌었어요. 취소할 항목을 다시 확인하세요.
撤銷帳單匯入|Undo statement import|明細の取り込みを取り消す|내역 가져오기 취소
多種來源|Mixed sources|複数の取り込み元|여러 출처
會移動 {n} 筆到垃圾桶。|Move {n} item[s] to Trash.|{n} 件をごみ箱に移します。|{n}건을 휴지통으로 이동해요.
另有 {n} 筆保留。|Keep {n} other item[s].|ほかに {n} 件を残します。|나머지 {n}건은 유지해요.
撤銷這批匯入？|Undo this import?|この取り込みを取り消しますか？|이 가져오기를 취소할까요?
撤銷匯入|Undo import|取り込みを取り消す|가져오기 취소
撤回 {n} 筆|Undo {n}|{n} 件取り消す|{n}건 취소
已撤回 {n} 筆|Undid {n} item[s]|{n} 件取り消しました|{n}건 취소했어요
核對入帳|Posted after review|確認後に記帳|검토 후 기록
收起明細|Hide details|明細を閉じる|상세 접기
查看明細|Show details|明細を見る|상세 보기
只撤回未修改、沒有其他關聯的項目。草稿確認後，請從「核對入帳」那一批撤回。|Only unchanged items without links can be undone. For approved drafts, open the batch posted after review.|変更や関連付けのない項目だけ取り消せます。確認済みの下書きは「確認後に記帳」から取り消してください。|수정하거나 연결하지 않은 항목만 취소할 수 있어요. 승인한 초안은 ‘검토 후 기록’에서 취소하세요.
沒有可撤銷的匯入紀錄|No imports to undo|取り消せる取り込みはありません|취소할 가져오기 기록이 없어요
帳單匯入紀錄|Import history|明細の取り込み履歴|내역 가져오기 기록
已連結物品|Linked item|品物と連携|물품 연결됨
已連結訂單|Linked order|注文と連携|주문 연결됨
已寫入消費手帳|In journal|消費日記に記載済み|소비 일기에 기록됨
帳本無法修改|Read-only book|編集できない帳簿|수정할 수 없는 장부
已連結報銷|Linked reimbursement|経費精算と連携|경비 정산 연결됨
匯入後已修改|Edited after import|取り込み後に変更|가져온 후 수정됨
已連結退款|Linked refund|返金と連携|환불 연결됨
已連結手續費|Linked fee|手数料と連携|수수료 연결됨
保留原交易的手續費|Fee for a retained transaction|残す取引に伴う手数料|유지할 거래의 수수료
無法匯入，請稍後再試|Couldn’t import. Try again later.|取り込めませんでした。後でもう一度お試しください。|가져오지 못했어요. 나중에 다시 시도하세요.
檔案在本機整理。請核對欄位、幣別和收支方向，確認後才會記帳。|Files are read on this device. Check columns, currencies and signs before posting.|ファイルは端末で処理します。項目、通貨、収支の向きを確認してから記帳します。|이 기기에서 파일을 처리해요. 열, 통화, 수입과 지출을 확인한 후 기록해요.
先對帳，保留轉帳候選|Reconcile first and keep possible transfers|振替候補を残して先に照合|이체 후보를 유지하고 먼저 대조
相同交易預設略過。選取的交易會先存入待確認，可配對轉帳、退款和手續費。|Duplicates are skipped by default. Review your selection to match transfers, refunds and fees.|同一取引は初期設定で除外します。選択分は確認待ちになり、振替、返金、手数料の照合ができます。|중복은 기본적으로 건너뛰어요. 선택한 거래는 확인 대기에서 이체, 환불, 수수료와 짝지을 수 있어요.
匯入帳本|Destination book|取り込み先帳簿|가져올 장부
個人收支|Personal|個人の収支|개인 수입과 지출
記入帳戶|Destination account|記帳する口座|기록할 계좌
依帳戶名稱配對|Match by account name|口座名で照合|계좌 이름으로 연결
對應資料欄位|Match columns|列の割り当て|열 연결
日期順序|Date order|日付の順序|날짜 순서
年 / 月 / 日|Y / M / D|年 / 月 / 日|년 / 월 / 일
月 / 日 / 年|M / D / Y|月 / 日 / 年|월 / 일 / 년
日 / 月 / 年|D / M / Y|日 / 月 / 年|일 / 월 / 년
沒有收支欄時|If type is missing|収支欄がない場合|유형 열이 없으면
正收入、負支出|Positive in, negative out|正は収入、負は支出|양수 수입, 음수 지출
全部支出|All expenses|すべて支出|모두 지출
全部收入|All income|すべて収入|모두 수입
信用卡負數代表退款|Negative card amounts are refunds|カードの負数は返金|카드 음수 금액은 환불
逗號表示小數點|Comma as decimal separator|小数点にコンマを使用|소수점에 쉼표 사용
檔案有交易匯率時，以檔案為準。|Rates in the file take precedence.|ファイルにある取引レートを優先します。|파일에 있는 거래 환율을 우선 적용해요.
可能是轉帳|Possible transfer|振替候補|이체 후보
已配對原交易|Matched transaction|元の取引と照合済み|원거래 연결됨
超過可退金額|Exceeds refundable amount|返金可能額を超過|환불 가능 금액 초과
只保留取景範圍|Save only the crop|切り抜いた範囲だけを保存|자른 영역만 저장
儲存後無法再向外移動取景。|Once saved, you can’t recover areas outside the crop.|保存後は枠の外に取り直せません。|저장한 뒤에는 잘라 낸 부분으로 이동할 수 없어요.
會保留整張照片，方便日後重新取景。|Keep the full image so you can reframe it later.|あとで位置を調整できるように写真全体を残します。|나중에 다시 조정할 수 있도록 사진 전체를 보관해요.
無法裁切照片，請重新選擇。|Couldn’t crop the photo. Choose another one.|切り抜けませんでした。写真を選び直してください。|사진을 자르지 못했어요. 다시 선택하세요.
可拖曳取景。請避開卡號、證件與其他私密資料。|Drag to reframe. Avoid card numbers, IDs and other private details.|ドラッグで調整できます。カード番号や身分証などの個人情報は写さないでください。|끌어서 조정하세요. 카드 번호, 신분증 등 개인 정보는 포함하지 마세요.
還有 {n} 筆|{n} more|ほかに {n} 件|그 외 {n}건
裝置空間不足，請騰出空間再試。|Not enough storage. Free up space and try again.|空き容量が足りません。空きを確保してもう一度お試しください。|저장 공간이 부족해요. 공간을 확보하고 다시 시도하세요.
卡面沒有儲存，請再試一次。|Couldn’t save the card design. Try again.|カードのデザインを保存できませんでした。もう一度お試しください。|카드 디자인을 저장하지 못했어요. 다시 시도하세요.
帳本有新紀錄，請再核對一次。|New entries in this book. Review the list again.|新しい記録があります。もう一度確認してください。|장부에 새 기록이 있어요. 다시 확인하세요.
已計入 {n} 列相同用量|Included {n} duplicate row[s]|同一使用量の {n} 行を含めました|동일한 사용량 {n}개 행을 포함했어요
計入已略過的 {n} 列相同用量|Include {n} skipped duplicate[s]|除外した同一使用量 {n} 行を含める|건너뛴 동일 사용량 {n}개 행 포함
一次最多 2,000 筆，請按月合併或分開匯入。|Up to 2,000 entries per import. Group by month or split the file.|一度に 2,000 件までです。月単位で集計するか分割してください。|한 번에 2,000건까지예요. 월별로 합치거나 나누어 가져오세요.
已有紀錄|Already recorded|記録あり|기록 있음
含 {n} 筆試算|{n} estimated|試算 {n} 件を含む|예상 비용 {n}건 포함
{n} 筆尚無法入帳，請看費用預覽。|Check the cost preview for {n} item[s] on hold.|記帳できない項目が {n} 件あります。費用のプレビューをご確認ください。|기록할 수 없는 항목이 {n}건 있어요. 비용 미리보기를 확인하세요.
無法讀取，請改用含欄名的 CSV 或 JSON。|Couldn’t read this file. Try a CSV or JSON file with column names.|読めませんでした。列名のある CSV または JSON をお試しください。|읽지 못했어요. 열 이름이 있는 CSV 또는 JSON을 사용하세요.
請先顯示金額，並確認可以編輯專案帳本。|Show amounts and make sure you can edit this project book.|金額を表示し、プロジェクト帳簿の編集権限を確認してください。|금액을 표시하고 프로젝트 장부의 편집 권한을 확인하세요.
已送到待確認|Sent for review|確認待ちに追加しました|확인 대기 목록에 추가했어요
{n} 列未帶入，請對照 PDF 核對補列。|{n} skipped row[s]. Check the PDF for missing entries.|未取り込みの行が {n} 行あります。PDF と照らし合わせて補ってください。|가져오지 않은 행이 {n}개예요. PDF를 대조해 추가하세요.
{n} 列已取消、未完成或不計收支。|{n} canceled, incomplete or excluded row[s].|取消、未処理または集計対象外の行が {n} 行あります。|취소, 미완료 또는 집계 제외 행이 {n}개예요.
用量月結|Monthly usage|月間使用量|월 사용량
試算，請核對實際費用|Estimate. Check the actual charge.|試算です。実際の料金と照合してください|예상값이에요. 실제 요금을 확인하세요
每百萬 Token|Per million tokens|100 万トークンあたり|100만 토큰당
`;
