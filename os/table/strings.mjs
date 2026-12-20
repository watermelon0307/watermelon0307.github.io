// Traditional Chinese is the canonical key. Translations are loaded with TABLE only.
const rows=`
戰役紀念圖|战役纪念图|冒険の記念マップ|모험 기념 지도|Campaign postcard
圓形編號為隊員，菱形為人物，金點為調查點，星形為全團標記。|圆形编号为队员，菱形为人物，金点为调查点，星形为全团标记。|丸数字は仲間、ひし形は登場人物、金色の点は調査地点、星は共有マーカーです。|동그라미 숫자는 일행, 마름모는 등장인물, 금색 점은 조사 지점, 별은 공유 표시예요.|Numbers show party members, diamonds show people, gold dots show points of interest and a star marks the party pin.
只存這張圖到一般相簿，不含姓名或發言。離團後仍會保留，啟用雲端相簿後可隨相簿備份。|只保存这张图到普通相册，不含姓名或发言。离团后仍会保留，启用云端相册后可随相册备份。|この画像だけを通常のアルバムに保存します。氏名や発言は含みません。退出後も残り、クラウドアルバムを有効にするとバックアップの対象になります。|이름과 대화를 제외한 이 그림만 일반 앨범에 저장해요. 모임을 떠나도 남고 클라우드 앨범을 켜면 백업할 수 있어요.|Only this picture goes to your regular album. It omits names and dialogue, stays after leaving the party and can be backed up if you enable cloud albums.
確認存入相簿|确认存入相册|アルバムに保存|앨범에 저장 확인|Confirm and save to album
已存入一般相簿。|已存入普通相册。|通常のアルバムに保存しました。|일반 앨범에 저장했어요.|Saved to your regular album.
編輯地圖|编辑地图|マップを編集|지도 편집|Edit map
請保留至少八格可通行的地形。|请保留至少八格可通行的地形。|通行可能なマスを8つ以上残してください。|이동 가능한 칸을 최소 8개 남겨 주세요.|Leave at least eight passable squares.
請把人物和調查點移到能通行的格子。|请把人物和调查点移到能通行的格子。|登場人物と調査地点を通行可能なマスに移してください。|등장인물과 조사 지점을 이동 가능한 칸에 놓아 주세요.|Place people and investigation points on passable squares.
兩名場景人物不能站在同一格。|两名场景人物不能站在同一格。|同じマスに登場人物を二人置くことはできません。|한 칸에 등장인물을 두 명 놓을 수 없어요.|Place each scene character on a separate square.
不能在角色腳下畫石牆或水面。|不能在角色脚下画石墙或水面。|キャラクターの足元に石壁や水面は描けません。|캐릭터가 있는 칸에는 돌벽이나 물을 그릴 수 없어요.|Keep walls and water clear of party members.
覆蓋迷霧|覆盖迷雾|霧で隠す|안개 씌우기|Add fog
揭開迷霧|揭开迷雾|霧を晴らす|안개 걷기|Clear fog
迷霧|迷雾|霧|안개|Fog
未定位|未定位|位置指定なし|위치 미지정|Off map
已探索|已探索|探索済み|탐색 완료|Explored
切換格子大小|切换格子大小|マスの大きさを切替|칸 크기 전환|Toggle square size
關閉會捨棄這份地圖草稿。|关闭会舍弃这份地图草稿。|閉じるとマップの下書きは破棄されます。|닫으면 지도 초안이 사라져요.|Closing discards this map draft.
繼續編輯|继续编辑|編集を続ける|계속 편집|Keep editing
這一幕的地圖已變動。請重新開啟編輯器查看新版本。|这一幕的地图已变动。请重新打开编辑器查看新版本。|このシーンのマップが変更されました。編集画面を開き直して最新版を確認してください。|이 장면의 지도가 바뀌었어요. 편집기를 다시 열어 최신 지도를 확인하세요.|The map for this scene changed. Reopen the editor for the latest version.
戰役進度已更新。請先重新核對地圖和角色位置。|战役进度已更新。请先重新核对地图和角色位置。|進行状況が変わりました。マップと現在位置をもう一度確認してください。|진행 상황이 바뀌었어요. 지도와 캐릭터 위치를 다시 확인하세요.|The campaign changed. Check the map and positions again.
重新核對|重新核对|再確認|다시 확인|Check again
只有主持人能編輯。每次儲存一幕，斷線或切到背景會清除未送出的草稿。|只有主持人能编辑。每次保存一幕，断线或切到后台会清除未发送的草稿。|編集は進行役のみ。シーンごとに保存します。切断時やバックグラウンドへの移行時に未送信の下書きは消えます。|진행자만 한 번에 한 장면씩 편집할 수 있어요. 연결이 끊기거나 백그라운드로 전환하면 미전송 초안이 사라져요.|Only the host can edit. Save one scene at a time. Disconnecting or leaving the app clears unsent drafts.
一般地圖|普通地图|通常マップ|일반 지도|Standard map
覆蓋迷霧無法收回已公開的內容、發言或紀錄點。|覆盖迷雾无法收回已公开的内容、发言或记录点。|霧で隠しても、公開済みの内容や発言、記録は取り消せません。|안개를 씌워도 이미 공개한 내용이나 대화, 저장 기록은 회수되지 않아요.|Fog cannot retract shared details, messages or checkpoints.
還原會移除此幕的地形與迷霧，所有場景人物和調查點都會公開。|还原会移除此幕的地形与迷雾，所有场景人物和调查点都会公开。|戻すと地形と霧を解除し、このシーンの登場人物と調査地点がすべて公開されます。|복원하면 이 장면의 지형과 안개가 사라지고 등장인물과 조사 지점이 모두 공개돼요.|Restoring removes terrain and fog. Everyone will see all people and investigation points in this scene.
確認還原|确认还原|元に戻す|복원 확인|Confirm restore
角色同格和上下左右會自動揭開，未定位的人物與調查點一律公開。|角色同格和上下左右会自动揭开，未定位的人物与调查点一律公开。|キャラクターの足元と上下左右は自動で見えます。位置未指定の人物や調査地点は常に公開されます。|캐릭터가 선 칸과 상하좌우 칸은 자동으로 공개돼요. 위치가 없는 인물과 조사 지점은 항상 보여요.|Each party member reveals their square and its four neighbors. People and points off the map are always visible.
以目前隊伍試算。入場時依實際位置調整，遇到障礙會移到最近的空格。|以目前队伍试算。入场时依实际位置调整，遇到障碍会移到最近的空格。|現在の一行で試算しています。入場時は実際の位置に合わせ、障害物があれば一番近い空きマスに移動します。|현재 일행을 기준으로 한 예상도예요. 입장 시 실제 위치에 장애물이 있으면 가장 가까운 빈칸으로 옮겨져요.|This estimate uses the current party. On entry, anyone on an obstacle moves to the nearest free square.
玩家視角預覽|玩家视角预览|プレイヤー視点で確認|플레이어 시점 미리보기|Preview as a player
確認套用地圖|确认应用地图|このマップを適用|지도 적용 확인|Confirm and apply map
選擇場景|选择场景|シーンを選択|장면 선택|Choose scene
還原一般地圖|还原普通地图|通常マップに戻す|일반 지도 복원|Restore standard map
復原|撤销|元に戻す|실행 취소|Undo
重做|重做|やり直す|다시 실행|Redo
預覽|预览|プレビュー|미리보기|Preview
選好畫筆後點格子|选好画笔后点格子|ブラシを選んでマスをタップ|브러시 선택 후 칸을 누르세요|Choose a brush and tap a square
取消定位|取消定位|位置を解除|위치 해제|Remove pin
全部覆霧|全部覆雾|全体を隠す|모두 가리기|Fog all
全部揭開|全部揭开|全体を表示|모두 공개|Reveal all
斜紋表示玩家看不到的格子。請替隊伍留下可以前進的路。|斜纹表示玩家看不到的格子。请为队伍留出可以前进的路。|斜線のマスはプレイヤーには見えません。進める道を残してください。|빗금 친 칸은 플레이어에게 안 보여요. 일행이 지나갈 길을 남겨 두세요.|Hatched squares are hidden from players. Leave the party a way forward.
平地|平地|平地|평지|Open land
坡地|坡地|坂道|비탈|Slope
水面|水面|水面|수면|Water
橋面|桥面|橋|다리|Bridge
石牆|石墙|石壁|돌벽|Stone wall
每回合可移動一次，最多四點。坡地花兩點，平地與橋面各一點。只能調查同格或相鄰一格。|每回合可移动一次，最多四点。坡地花两点，平地与桥面各一点。只能调查同格或相邻一格。|1ターンに1回、4点まで移動できます。坂道は2点、平地と橋は1点。調査は足元と上下左右のみ。|턴마다 한 번, 4점까지 이동해요. 비탈은 2점, 평지와 다리는 1점이에요. 현재 칸과 상하좌우만 조사해요.|Move once per turn with up to four points. Slopes cost two, open land and bridges one. Investigate your square and its four neighbors.
這格尚未探索。走到相鄰的格子可以揭開迷霧。|这格尚未探索。走到相邻的格子可以揭开迷雾。|未探索です。隣のマスに移動すると霧が晴れます。|아직 탐색하지 않은 칸이에요. 옆 칸으로 가면 안개가 걷혀요.|Unexplored. Move to a neighboring square to clear the fog.
無法通行|无法通行|通行不可|이동 불가|Impassable
移動消耗|移动消耗|移動コスト|이동 비용|Move cost
請先靠近|请先靠近|もっと近くへ|더 가까이 가세요|Move closer
目前看不到調查點。|目前看不到调查点。|見えている調査地点はありません。|보이는 조사 지점이 없어요.|No investigation points in sight.
調整戰術地圖|调整战术地图|戦術マップを更新|전술 지도 변경|Updated tactical map
戰術地形開發中|战术地形开发中|戦術地形は開発中|전술 지형 개발 중|Tactical terrain in development
這次僅使用中繼，無法使用時不直連|这次仅使用中继，无法使用时不直连|今回は中継のみを使用し、利用不可でも直接接続しない|이번에는 중계만 사용하고 연결할 수 없어도 직접 연결하지 않기|Use relay only this time. Never fall back to direct.
預設允許直連，對方可能得知你的網路位址。使用中繼時，服務商會看見你的網路位址。|默认允许直连，对方可能得知你的网络地址。使用中继时，服务商会看见你的网络地址。|標準では直接接続が許可され、相手にネットワークアドレスが伝わる場合があります。中継時には中継業者に伝わります。|기본 설정에서는 직접 연결을 허용해 상대에게 네트워크 주소가 보일 수 있습니다. 중계를 쓰면 중계 서비스에 주소가 보입니다.|Direct connections are allowed by default and may reveal your network address to peers. When using a relay, the provider sees your address.
中繼目前無法使用，請稍後再試。|中继目前无法使用，请稍后再试。|中継を利用できません。しばらくしてからお試しください。|현재 중계를 사용할 수 없습니다. 잠시 후 다시 시도하세요.|Relay unavailable. Try again later.
通話授權已失效，請重新加入。|通话授权已失效，请重新加入。|通話の許可が切れました。参加し直してください。|통화 권한이 만료되었습니다. 다시 참여하세요.|Call permission expired. Please rejoin.
已連線 · 中繼|已连线 · 中继|接続済み · 中継|연결됨 · 중계|Connected · Relay
已連線 · 直連|已连线 · 直连|接続済み · 直接|연결됨 · 직접|Connected · Direct
僅使用中繼|仅使用中继|中継のみ|중계만|Relay only
只有本團成員能加入，瀏覽器將請求麥克風。|只有本团成员能加入，浏览器将请求麦克风。|参加できるのはメンバーのみです。ブラウザがマイクの使用許可を求めます。|팀원만 참여할 수 있으며 브라우저에서 마이크 권한을 요청합니다.|Only members can join. Your browser will request microphone access.
操作太頻繁，請稍後再試。|操作太频繁，请稍后再试。|操作が多すぎます。時間をおいてお試しください。|요청이 너무 많습니다. 잠시 후 다시 시도하세요.|Too many requests. Please try again later.
貼上文字匯入|粘贴文字导入|テキストで読み込む|텍스트 붙여넣기|Import text
裝置讀不到這個檔案，可改用文字匯入。|设备无法读取此文件，可改用文字导入。|ファイルを読み込めません。テキストを貼り付けてください。|파일을 읽을 수 없어요. 텍스트를 붙여넣어 주세요.|This file could not be read. You can paste its text instead.
模組文字|模组文本|シナリオのテキスト|모듈 텍스트|Module text
檢查內容|检查内容|内容を確認|내용 확인|Check content
顯示文字|显示文本|テキストを表示|텍스트 표시|Show text
請全選後手動複製，劇本包含未公開內容。|请全选后手动复制，剧本包含未公开内容。|未公開の内容を含みます。全文を選択して手動でコピーしてください。|공개하지 않은 내용이 포함되어 있어요. 모두 선택해서 직접 복사하세요.|Includes unrevealed content. Select all and copy it manually.
全選文字|全选文本|全文を選択|모두 선택|Select all
模組商城|模组商城|シナリオストア|모듈 스토어|Module store
探索授權故事與投稿|探索授权故事与投稿|公開作品の検索と投稿|라이선스 작품 탐색과 출품|Discover and submit licensed stories
已有同名檔案，請換個名稱。|已有同名文件，请换个名称。|同名のファイルがあります。名前を変えてください。|같은 이름의 파일이 있습니다. 다른 이름을 사용하세요.|This file name is taken. Choose another.
虛擬檔案空間不足。|虚拟文件空间不足。|仮想ファイルの空き容量が足りません。|가상 파일에 남은 공간이 부족합니다.|Not enough space in Files.
請先在餘溫登入雲端帳號，再開啟好友戰役。|请先在余温登录云端账号，再开启好友战役。|WARMTH のクラウドアカウントにログインしてから開いてください。|WARMTH 클라우드 계정으로 로그인한 후 캠페인을 여세요.|Sign in to your WARMTH cloud account first.
這裡還無法使用線上戰役，仍可離線編寫模組。|这里还无法使用线上战役，仍可离线编写模组。|ここではオンライン戦を利用できません。オフラインでシナリオを編集できます。|온라인 캠페인은 아직 사용할 수 없습니다. 오프라인에서 모듈을 편집할 수 있습니다.|Online campaigns are unavailable here. You can still edit modules offline.
連線中斷，請檢查網路並重試。|连线中断，请检查网络并重试。|接続が切れました。通信状態を確認して再試行してください。|연결이 끊겼습니다. 네트워크를 확인하고 다시 시도하세요.|Connection lost. Check your network and try again.
帳號已切換或登入失效，請重新開啟。|账号已切换或登录失效，请重新开启。|アカウントが変わったかログインが切れました。開き直してください。|계정이 변경되었거나 로그인이 만료되었습니다. 다시 여세요.|Account changed or session expired. Reopen this page.
上一次操作尚未確認，請先重試。|上一次操作尚未确认，请先重试。|直前の操作が未確認です。先に再試行してください。|이전 작업이 확인되지 않았습니다. 먼저 다시 시도하세요.|Your last action is unconfirmed. Retry it first.
無法取得麥克風，請檢查裝置與權限。|无法取得麦克风，请检查设备与权限。|マイクを使えません。機器と権限を確認してください。|마이크를 사용할 수 없습니다. 장치와 권한을 확인하세요.|Microphone unavailable. Check your device and permissions.
此環境無法使用語音，請使用支援 WebRTC 的安全連線。|此环境无法使用语音，请使用支援 WebRTC 的安全连线。|音声には WebRTC 対応の安全な接続が必要です。|음성은 WebRTC를 지원하는 보안 연결이 필요합니다.|Voice requires a secure connection and WebRTC support.
請先在餘溫設定可使用的 AI 模型。|请先在余温设置可使用的 AI 模型。|先に WARMTH で利用可能な AI モデルを設定してください。|먼저 WARMTH에서 사용할 AI 모델을 설정하세요.|Set up an available AI model in WARMTH first.
角色資料已變動，請重新選角。|角色资料已变动，请重新选角。|キャラが変更されました。選び直してください。|캐릭터 정보가 변경되었습니다. 다시 선택하세요.|Character details changed. Choose the actor again.
沒有取得完整的演出，未發送。|没有取得完整的演出，未发送。|演技が完了しなかったため送信していません。|연기가 완료되지 않아 전송하지 않았습니다.|The draft was incomplete. Nothing was sent.
模型沒有完成演出，未發送。請檢查模型設定與額度。|模型没有完成演出，未发送。请检查模型设置与额度。|演技が完了しませんでした。モデル設定と残り枠を確認してください。|연기가 완료되지 않았습니다. 모델 설정과 사용량을 확인하세요.|The model did not finish. Check the settings and quota.
戰役已更新，請核對最新進度後再操作。|战役已更新，请核对最新进度后再操作。|進行状況が変わりました。最新の内容を確認してください。|캠페인이 업데이트되었습니다. 최신 진행 상황을 확인하세요.|Campaign updated. Review the latest state before acting.
成員或好友權限已變動，請重新確認。|成员或好友权限已变动，请重新确认。|メンバーやフレンドの権限を再確認してください。|멤버 또는 친구 권한이 변경되었습니다. 다시 확인하세요.|Membership or friend permissions changed. Check again.
其他裝置已修改筆記。這裡保留你的草稿，請核對最新版本。|其他设备已修改笔记。这里保留你的草稿，请核对最新版本。|別の端末で更新されました。下書きは保持しています。最新版と比較してください。|다른 기기에서 메모가 변경됐습니다. 초안을 보관했으니 최신 버전과 비교하세요.|Notes changed on another device. Your draft is safe here. Compare it with the latest version.
語音已中斷，請重新加入。|语音已中断，请重新加入。|音声が切れました。参加し直してください。|음성 연결이 끊겼습니다. 다시 참여하세요.|Voice disconnected. Please rejoin.
請檢查必填欄位。|请检查必填栏位。|必須項目を確認してください。|필수 항목을 확인하세요.|Check the required fields.
讀取失敗，請檢查檔案與大小。|读取失败，请检查文件与大小。|ファイルの形式とサイズを確認してください。|파일 형식과 크기를 확인하세요.|Check the file and its size.
本機儲存空間不足或不可用，請先匯出檔案。|本机保存空间不足或不可用，请先导出文件。|端末に保存できません。先に書き出してください。|로컬 저장 공간이 부족하거나 사용할 수 없습니다. 먼저 내보내세요.|Local storage is full or unavailable. Export a copy first.
操作沒有完成，請重試。|操作没有完成，请重试。|操作できませんでした。再試行してください。|작업에 실패했습니다. 다시 시도하세요.|Action failed. Please try again.
關閉|关闭|閉じる|닫기|Close
確認|确认|確認|확인|Confirm
取消|取消|キャンセル|취소|Cancel
儲存|保存|保存|저장|Save
確認結團|确认结团|終了を確定|종료 확인|End campaign
送出|送出|送信|전송|Send
處理中…|处理中…|処理中…|처리 중…|Working…
尚未收到操作結果，重試會沿用同一編號。|尚未收到操作结果，重试会沿用同一编号。|結果を確認できません。同じ番号で再試行できます。|작업이 확인되지 않았습니다. 같은 번호로 재시도합니다.|No receipt yet. Retrying uses the same request ID.
重試|重试|再試行|다시 시도|Retry
同步中斷，正在重新連線。|同步中断，正在重新连线。|同期が中断しました。再接続中です。|동기화가 끊겼습니다. 다시 연결 중입니다.|Sync interrupted. Reconnecting.
重新整理|重新整理|更新|새로 고침|Refresh
正在加入…|正在加入…|参加中…|참여 중…|Joining…
已靜音|已静音|ミュート中|음소거됨|Muted
麥克風開啟中|麦克风开启中|マイク使用中|마이크 사용 중|Microphone on
取消靜音|取消静音|ミュート解除|음소거 해제|Unmute
靜音|静音|ミュート|음소거|Mute
離開語音|离开语音|音声から退出|음성 나가기|Leave voice
模組工坊|模组工坊|シナリオ工房|모듈 공방|Module workshop
好友戰役|好友战役|フレンドと冒険|친구 캠페인|Campaigns
尚未讀取戰役，請重試。|尚未读取战役，请重试。|読み込めませんでした。再試行してください。|캠페인을 불러올 수 없습니다. 다시 시도하세요.|Campaign unavailable. Retry loading it.
讀取戰役中…|读取战役中…|冒険を読み込み中…|캠페인 불러오는 중…|Loading campaign…
返回|返回|戻る|뒤로|Back
建立戰役|建立战役|キャンペーンを作成|캠페인 만들기|Create campaign
無法讀取餘溫角色，仍可填寫角色卡。|无法读取余温角色，仍可填写角色卡。|キャラを読み込めません。キャラシートは入力できます。|캐릭터를 불러올 수 없습니다. 시트는 직접 작성할 수 있습니다.|Characters unavailable. You can still create a sheet.
加入角色卡|加入角色卡|キャラシートを追加|캐릭터 시트 추가|Add character
邀請好友|邀请好友|フレンドを招待|친구 초대|Invite friends
接受邀請的好友可以看到這場戰役過去的公開紀錄。|接受邀请的好友可以看到这场战役过去的公开纪录。|参加したフレンドはこれまでの公開記録も読めます。|초대받아 참여한 친구는 이전에 공유한 기록도 볼 수 있습니다.|Friends who join can read the campaign’s earlier shared history.
發出邀請|发出邀请|招待を送る|초대 보내기|Send invitation
沒有可邀請的好友。請先到真人聊天加入好友。|没有可邀请的好友。请先到真人聊天加入好友。|招待できる相手がいません。先にチャットでフレンドを追加してください。|초대할 친구가 없습니다. 먼저 채팅에서 친구를 추가하세요.|No eligible friends yet. Add a friend in real-person chat.
私人筆記|私人笔记|自分のメモ|개인 메모|Private notes
僅你可見，儲存在這場雲端戰役。草稿在離開戰役前暫存於此視窗。|仅你可见，保存在这场云端战役。草稿在离开战役前暂存于此窗口。|このクラウドの冒険で自分だけが読めます。下書きは退出までこの画面に残ります。|이 클라우드 캠페인에서 나만 볼 수 있습니다. 초안은 나갈 때까지 이 창에 남습니다.|Only you can read these cloud notes. Unsaved drafts stay in this window until you leave.
其他裝置的新版本|其他设备的新版本|別の端末の最新版|다른 기기의 최신 버전|Latest on another device
採用這一版|采用这一版|こちらを採用|이 버전 사용|Use this version
我的草稿|我的草稿|自分の下書き|내 초안|My draft
保留草稿並核對|保留草稿并核对|下書きを残して比較|초안 유지 및 비교|Keep draft and compare
以編輯後的內容更新|以编辑后的内容更新|編集内容で更新|편집한 내용으로 업데이트|Save edited version
筆記已儲存|笔记已保存|保存しました|메모 저장됨|Notes saved
仍有新的編輯尚未儲存。|仍有新的编辑尚未保存。|まだ未保存の編集があります。|저장하지 않은 변경 내용이 있습니다.|Newer edits still need saving.
AI 玩家演出|AI 玩家演出|AI プレイヤーの演技|AI 플레이어 연기|AI player turn
AI 主持人|AI 主持人|AI ゲームマスター|AI 진행자|AI GM
模型與人設來源|模型与人设来源|モデルと人物設定の参照元|모델 및 인물 설정 출처|Model and persona source
只使用這張卡與預設模型|只使用这张卡与预设模型|このシートと既定モデルのみ|이 시트와 기본 모델만 사용|Use this sheet and the default model only
只供本次演出的性格、語氣與關係|只供本次演出的性格、语气与关系|今回だけの性格・口調・関係|이번 연기에만 사용할 성격, 말투, 관계|Traits, voice and relationships for this performance only
請檢查這段文字，不要放入個資。模型只會收到這段人設與授權的戰役內容。|请检查这段文字，不要放入个资。模型只会收到这段人设与授权的战役内容。|個人情報を含めないでください。送信するのはこの設定と許可されたキャンペーン情報だけです。|개인 정보를 제외하세요. 모델에는 이 설정과 동의한 캠페인 내용만 전달됩니다.|Check for personal details. Only this persona and authorized campaign content go to the model.
主持人模型會收到場景真相、主持筆記、在場人物的秘密與公開進度。若有任何內容不能交給模型，請改用手寫旁白。|主持人模型会收到场景真相、主持笔记、在场人物的秘密与公开进度。若有任何内容不能交给模型，请改用手写旁白。|GM モデルには場面の真相、進行メモ、登場人物の秘密と公開の進行状況を送ります。送れない内容があれば手動で語ってください。|진행자 모델에는 장면의 진실, 진행 메모, 등장인물의 비밀과 공개된 진행 상황이 전달됩니다. 보낼 수 없는 내용이 있다면 직접 작성하세요.|The GM model receives scene secrets, GM notes, secrets of NPCs present and public progress. Write the narration yourself if any of it must stay private.
確認模型與費用|确认模型与费用|モデルと料金を確認|모델 및 요금 확인|Review model and cost
角色綁定的模型無法使用。這次會改用上方服務。|角色绑定的模型无法使用。这次会改用上方服务。|キャラクターの指定モデルが使えません。今回は上記のサービスを使用します。|캐릭터에 지정된 모델을 사용할 수 없어 이번에는 위 서비스를 사용합니다.|The assigned model is unavailable. This request will use the service above.
使用餘溫官方額度，依聊天規則計費。|使用余温官方额度，依聊天规则计费。|公式の利用枠からチャット料金を引きます。|공식 사용량에서 채팅 요금이 차감됩니다.|Uses official credits at the chat rate.
由你設定的供應商計費，不扣虹幣。|由你设置的供应商计费，不扣虹币。|設定したサービスの料金がかかります。虹コインは使いません。|설정한 제공자가 요금을 청구합니다. 무지개 코인은 차감되지 않습니다.|Your provider bills you directly. No Rainbow Coins will be used.
只會產生一份草稿，需預覽確認才會發到團內。取消不會退回已用的額度。|只会产生一份草稿，需预览确认才会发到团内。取消不会退回已用的额度。|下書きを 1 件作り、確認後にのみ共有します。取り消しても消費した利用枠は戻りません。|초안 하나를 생성하며 검토 후에만 공유합니다. 취소해도 사용량은 환불되지 않습니다.|Creates one draft for your review before sharing. Canceling does not refund credits already used.
產生一次草稿|产生一次草稿|下書きを 1 件作る|초안 하나 생성|Generate one draft
演出草稿|演出草稿|演技の下書き|연기 초안|Performance draft
請先核對人設、個資與劇透。發送後會標註 AI，所有團員都能看到。|请先核对人设、个资与剧透。发送后会标注 AI，所有队员都能看到。|設定、個人情報、ネタバレを確認してください。送信すると AI 表示付きで全員に公開されます。|인물 설정, 개인 정보, 스포일러를 확인하세요. 전송하면 AI 표시와 함께 전원에게 공개됩니다.|Check the persona, personal details and spoilers. Everyone will see the message labeled AI.
旁白|旁白|語り|해설|Narration
發送給全團|发送给全团|全員に送信|모두에게 보내기|Send to party
語音房|语音房|ボイスルーム|음성방|Voice room
仍有未儲存的筆記|仍有未保存的笔记|未保存のメモがあります|저장하지 않은 메모가 있어요|Unsaved notes
返回清單會捨棄這份本機草稿。|返回清单会舍弃这份本机草稿。|一覧に戻ると端末上の下書きが消えます。|목록으로 돌아가면 이 기기의 초안이 사라집니다.|Returning to the list discards the draft on this device.
捨棄草稿|舍弃草稿|下書きを破棄|초안 버리기|Discard draft
已確認|已确认|確認済み|확인됨|Confirmed
管理成員|管理成员|メンバー管理|멤버 관리|Manage members
確定收回邀請？|确定收回邀请？|招待を取り消しますか？|초대를 취소할까요?|Revoke the invitation?
移出後將一併移除對方的角色卡，所有成員需重新授權。|移出后将一并移除对方的角色卡，所有成员需重新授权。|相手のシートも削除され、全員の再同意が必要になります。|해당 멤버의 시트도 삭제되며 전원이 다시 동의해야 합니다.|Removing a member also removes their sheets. Everyone will need to consent again.
加入後，團員會看見你的暱稱、角色卡與發言。歷史紀錄在退出後仍會保留。|加入后，队员会看见你的暱称、角色卡与发言。历史纪录在退出后仍会保留。|参加するとニックネーム、シートと発言が全員に見えます。退出しても履歴は残ります。|참가하면 닉네임, 시트와 발언이 전원에게 보입니다. 탈퇴 후에도 기록은 남습니다.|Members will see your nickname, sheets and messages. History remains after you leave.
加入|加入|参加|참가|Join
婉拒邀請|婉拒邀请|招待を断る|초대 거절|Decline invitation
退出戰役|退出战役|キャンペーンを退出|캠페인 나가기|Leave campaign
將移除你的角色卡，且無法查看戰役或私人筆記。已公開的紀錄仍保留。|将移除你的角色卡，且无法查看战役或私人笔记。已公开的纪录仍保留。|自分のシートが削除され、キャンペーンと個人メモにアクセスできなくなります。公開記録は残ります。|내 시트가 삭제되며 캠페인과 개인 메모에 접근할 수 없게 됩니다. 공개 기록은 남습니다.|Your sheets will be removed and you will lose access to the campaign and private notes. Public history stays.
模型授權|模型授权|モデル利用の同意|모델 사용 동의|Model consent
授權範圍包括本團公開資料與授權期間的演出，服務由各團員自行選擇。可隨時撤回，已送出的內容無法收回。|授权范围包括本团公开资料与授权期间的演出，服务由各队员自行选择。可随时撤回，已送出的内容无法收回。|この卓の公開データと同意中の演技が対象です。サービスは各自が選びます。いつでも撤回できますが送信済みの内容は回収できません。|이 팀의 공개 정보 및 동의 기간의 연기에 적용됩니다. 서비스는 각 멤버가 선택합니다. 언제든 철회할 수 있지만 이미 전송한 내용은 회수할 수 없습니다.|Covers this party’s public data and performances during consent. Each member chooses a provider. Withdraw at any time. Data already sent cannot be recalled.
同意本團使用 AI|同意本团使用 AI|この卓での AI 利用に同意|이 팀의 AI 사용에 동의|Allow AI for this party
收回角色卡|收回角色卡|シートを取り下げる|시트 회수|Withdraw sheet
自由擲骰|自由掷骰|自由ロール|자유 굴림|Free roll
檢定|检定|判定|판정|Check
描述行動|描述行动|行動を描写|행동 묘사|Describe action
全團可見，發言不會結束回合。|全团可见，发言不会结束回合。|全員に表示され、発言しても手番は続きます。|모두에게 보이며 발언 후에도 턴이 계속됩니다.|Visible to all. Speaking does not end your turn.
場外聊天|场外聊天|卓外チャット|잡담|Out-of-character chat
團員可見，不會交給 AI。|队员可见，不会交给 AI。|メンバーだけに表示され、AI には送られません。|멤버에게만 보이며 AI에는 전달되지 않습니다.|Visible to members. Never sent to AI.
採用其他裝置的版本|采用其他设备的版本|別の端末の版を使用|다른 기기 버전 사용|Use the version from the other device
會捨棄目前的本機草稿。|会舍弃目前的本机草稿。|この端末の下書きは消えます。|이 기기의 초안이 사라집니다.|This discards your local draft.
檢舉原因|检举原因|通報理由|신고 사유|Reason for report
寫旁白|写旁白|語りを書く|해설 작성|Write narration
請先檢查劇透，發言會寫入公開紀錄。|请先检查剧透，发言会写入公开纪录。|ネタバレを確認してください。発言は公開記録に残ります。|스포일러를 확인하세요. 발언은 공개 기록에 남습니다.|Check for spoilers. This message enters the public log.
以這名人物的身分發言。|以这名人物的身份发言。|この人物として発言します。|이 인물로 발언합니다.|Speak as this character.
收藏到虛擬檔案|收藏到虚拟文件|仮想ファイルに保存|가상 파일에 저장|Save to virtual files
只儲存下方的文字。退出戰役後仍保留副本，開啟雲端備份時會隨存檔備份。|只保存下方的文字。退出战役后仍保留副本，开启云端备份时会随存档备份。|下の文章だけを保存します。退出後もコピーは残り、クラウドバックアップが有効な場合はセーブに含まれます。|아래 글만 저장합니다. 탈퇴 후에도 사본은 남으며 클라우드 백업을 켜면 저장 데이터와 함께 백업됩니다.|Only the text below is saved. You keep the copy after leaving. It is included in cloud backups if enabled.
名稱|名称|名前|이름|Name
確認收藏|确认收藏|保存を確定|저장 확인|Confirm save
新增紀錄點|新增纪录点|チェックポイントを追加|체크포인트 추가|Add checkpoint
自訂結局並結團|自订结局并结团|結末を書いて終了|결말 작성 후 종료|Write ending and close
確認後將封存本團，無法再進行任何回合。|确认后将封存本团，无法再进行任何回合。|確定すると卓をアーカイブし、これ以上手番を進められません。|확인하면 팀이 보관되며 더 이상 턴을 진행할 수 없습니다.|This archives the campaign. No further turns are possible.
確定帶領全團前往下一幕？|确定带领全团前往下一幕？|全員を次の場面へ進めますか？|모두 다음 장면으로 이동할까요?|Take the party to the next scene?
選定結局後將封存本團。|选定结局后将封存本团。|結末を選ぶと卓がアーカイブされます。|결말을 선택하면 팀이 보관됩니다.|Selecting an ending archives the campaign.
主持資料|主持资料|GM 情報|진행자 자료|GM materials
公開線索|公开线索|手掛かりを公開|단서 공개|Reveal clue
將公開這條線索給所有團員，無法收回。|将公开这条线索给所有队员，无法收回。|全員に公開します。元に戻せません。|모두에게 공개하며 되돌릴 수 없습니다.|This reveals the clue to everyone and cannot be undone.
已收藏|已收藏|保存しました|저장됨|Saved
戰役助理|战役助理|キャンペーン助手|캠페인 도우미|Campaign assistant
可在工作空間的虛擬檔案查看、另存副本或選取片段。|可在工作空间的虚拟文件查看、另存副本或选取片段。|ワークスペースの仮想ファイルで閲覧、コピー保存、抜粋ができます。|작업 공간의 가상 파일에서 열거나 복사하거나 일부를 선택할 수 있습니다.|Open your virtual files in Workspace to read, make a copy or select an excerpt.
開啟虛擬檔案|开启虚拟文件|仮想ファイルを開く|가상 파일 열기|Open virtual files
已收到檢舉。|已收到检举。|通報を受理しました。|신고를 접수했습니다.|Report received.
正在寫演出草稿…|正在写演出草稿…|演技の下書きを作成中…|연기 초안 작성 중…|Drafting performance…
項目格式有誤或數量超出上限|项目格式有误或数量超出上限|形式が違うか件数が上限を超えています|형식이 잘못되었거나 개수가 한도를 초과했습니다|Invalid format or too many items
請檢查文字與長度|请检查文字与长度|文章と長さを確認してください|내용과 길이를 확인하세요|Check the text and length
識別碼缺少、重複或格式錯誤|识别码缺少、重复或格式错误|ID がないか、重複または形式が不正です|ID가 없거나 중복되거나 형식이 잘못되었습니다|Missing, duplicate or invalid ID
找不到連結的項目|找不到连结的项目|リンク先が見つかりません|연결된 항목을 찾을 수 없습니다|Linked item not found
數字超出範圍|数字超出范围|数値が範囲外です|숫자 범위를 벗어났습니다|Number out of range
請選擇全年齡模組。|请选择全年龄模组。|全年齢向けのシナリオを選んでください。|전체 연령용 모듈을 선택하세요.|Choose an all-ages module.
至少需要一幕與一個結局。|至少需要一幕与一个结局。|場面と結末がそれぞれ 1 つ以上必要です。|장면과 결말이 각각 하나 이상 필요합니다.|Add at least one scene and one ending.
無法封閉起點、當前場景或結局場景。|无法封闭起点、当前场景或结局场景。|出発点、現在地、結末のマスは閉鎖できません。|출발지, 현재 장면, 결말 장면은 막을 수 없습니다.|The start, current scene and ending cannot be blocked.
座標有誤|座标有误|座標が不正です|잘못된 좌표|Invalid coordinates
請選擇檢定屬性|请选择检定属性|判定する能力を選んでください|판정 능력치를 선택하세요|Choose the stat to check
請填寫三種檢定結果|请填写三种检定结果|判定の結果を 3 通り書いてください|세 가지 판정 결과를 입력하세요|Write all three check outcomes
場景缺少出口或結局|场景缺少出口或结局|場面に出口または結末がありません|장면에 출구 또는 결말이 없습니다|Scene needs an exit or an ending
連線格式錯誤|连线格式错误|リンク形式が不正です|잘못된 연결 형식|Invalid link format
從起點無法抵達結局。|从起点无法抵达结局。|出発点から結末までの道がありません。|출발지에서 결말에 도달할 수 없습니다.|No ending is reachable from the start.
從起點無法抵達這一幕。|从起点无法抵达这一幕。|出発点からこの場面に進めません。|출발지에서 이 장면에 갈 수 없습니다.|This scene is unreachable from the start.
這一幕沒有路線通往結局。|这一幕没有路线通往结局。|この場面から結末に進めません。|이 장면에서 결말로 갈 수 없습니다.|There is no path from this scene to an ending.
故事檔案超過 192 KiB。|故事文件超过 192 KiB。|物語が 192 KiB を超えています。|이야기 파일이 192 KiB를 초과합니다.|Story file exceeds 192 KiB.
沒有可以匯入的段落。|没有可以导入的段落。|読み込めるパッセージがありません。|가져올 단락이 없습니다.|No passages to import.
找不到段落名稱或名稱重複。|找不到段落名称或名称重复。|パッセージ名がないか重複しています。|단락 이름이 없거나 중복됩니다.|Missing or duplicate passage name.
僅支援靜態段落，請先移除腳本或巨集。|仅支援静态段落，请先移除脚本或巨集。|静的なパッセージのみ対応しています。スクリプトとマクロを削除してください。|정적 단락만 지원합니다. 스크립트와 매크로를 제거하세요.|Only static passages are supported. Remove scripts and macros first.
請指定一個有出口的起點。|请指定一个有出口的起点。|出口のある出発点を指定してください。|출구가 있는 시작점을 지정하세요.|Choose a start with an exit.
無法解析 JSON。|无法解析 JSON。|JSON を解析できません。|JSON을 해석할 수 없습니다.|Cannot parse JSON.
體魄|体魄|体格|근력|Body
機智|机智|機転|기지|Wits
心志|心志|意志|의지|Will
靈巧|灵巧|器用|민첩|Agility
餘溫|余温|ウォームス|웜스|Warmth
燈塔|灯塔|灯台|등대|Beacon
組隊中|组队中|募集中|모집 중|Forming
進行中|进行中|進行中|진행 중|In play
休團中|休团中|中断中|중단 중|Paused
已結團|已结团|終了|종료됨|Ended
邀請|邀请|招待|초대|Invitation
主持人|主持人|進行役|진행자|GM
玩家|玩家|プレイヤー|플레이어|Player
場景|场景|場面|장면|Scene
輪次|轮次|ラウンド|라운드|Round
隊伍|队伍|パーティー|파티|Party
桌面|桌面|卓上|보드|Map
線索|线索|手掛かり|단서|Clues
紀錄|纪录|記録|기록|Log
主持|主持|進行|진행|Direct
成員權限有變動|成员权限有变动|メンバーの権限が変わりました|멤버 권한 변경됨|Member permissions changed
目前無法讀取這場戰役。請檢查好友或封鎖設定。|目前无法读取这场战役。请检查好友或封锁设置。|このキャンペーンを開けません。フレンドとブロックの設定を確認してください。|이 캠페인을 열 수 없습니다. 친구 및 차단 설정을 확인하세요.|Cannot load this campaign. Check friendship and block settings.
婉拒|婉拒|断る|거절|Decline
回顧|回顾|振り返る|돌아보기|Recap
進入|进入|入る|입장|Enter
今晚，誰來說故事？|今晚，谁来说故事？|今夜は誰が語る？|오늘 밤, 누가 이야기할까요?|Who tells the story tonight?
一起開一場冒險|一起开一场冒险|一緒に冒険を始めよう|함께 모험을 시작해요|Start an adventure together
從一本模組開始，邀請好友，在同一張地圖上探索。|从一本模组开始，邀请好友，在同一张地图上探索。|シナリオを選んで仲間を招き、同じ地図を探索しよう。|모듈을 선택하고 친구를 초대해 같은 지도에서 탐험하세요.|Choose a module, invite friends and explore one shared map.
每次行動都會儲存在戰役中。|每次行动都会保存在战役中。|行動はすべてキャンペーンに保存されます。|모든 행동은 캠페인에 저장됩니다.|Each action is saved to your campaign.
連接好友戰役|连接好友战役|フレンドの卓に接続|친구 캠페인 연결|Connect to friend campaigns
邀請制 · 最多 8 人|邀请制 · 最多 8 人|招待制 · 最大 8 人|초대 전용 · 최대 8명|Invite only · up to 8 people
從餘溫登入雲端帳號，沿用好友名片。第一次連接會以目前的暱稱與頭像建立名片。加入戰役不會開啟麥克風或 AI。|从余温登录云端账号，沿用好友名片。第一次连接会以目前的暱称与头像建立名片。加入战役不会开启麦克风或 AI。|餘溫のクラウドアカウントでログインしてください。フレンドカードがない場合、今の名前と画像で作ります。参加してもマイクや AI はオンになりません。|클라우드 계정으로 로그인하면 친구 프로필을 사용합니다. 처음 연결할 때 현재 닉네임과 사진으로 프로필을 만듭니다. 참가해도 마이크나 AI는 켜지지 않습니다.|Sign in with your WARMTH account. We use your friend profile or create one with your nickname and avatar on first connection. Joining leaves the mic and AI off.
我的戰役與邀請|我的战役与邀请|自分の卓と招待|내 캠페인 및 초대|My campaigns and invites
還沒有戰役。建立一場，或請好友從隊伍邀請你。|还没有战役。建立一场，或请好友从队伍邀请你。|まだ卓がありません。作成するか、仲間に招待してもらいましょう。|아직 캠페인이 없습니다. 직접 만들거나 친구에게 파티 초대를 요청하세요.|No campaigns yet. Create one or ask a friend to invite you from Party.
更早的戰役|更早的战役|以前の卓|이전 캠페인|Older campaigns
編寫場景、人物與分支 · 可離線使用|编写场景、人物与分支 · 可离线使用|場面、人物、分岐を書く · オフライン対応|장면, 인물, 분기 작성 · 오프라인 지원|Write scenes, characters and branches · Works offline
跑團大廳|跑团大厅|セッションロビー|세션 로비|Table lobby
單機冒險、角色卡冊與書庫|单机冒险、角色卡册与书库|一人用の冒険・シート・書庫|혼자 하는 모험, 시트와 서재|Solo adventures, sheets and library
戰役名稱|战役名称|キャンペーン名|캠페인 이름|Campaign name
模組|模组|シナリオ|모듈|Module
檢定規則|检定规则|判定ルール|판정 규칙|Rule set
會將這份全年齡模組上傳到私人戰役，主持人能看到完整內容。請只使用有權分享的故事。|会将这份全年龄模组上传到私人战役，主持人能看到完整内容。请只使用有权分享的故事。|この全年齢向けシナリオを非公開の卓に送信します。GM は全文を読めます。共有する権利のある物語だけを使ってください。|전체 연령용 모듈을 비공개 캠페인에 올립니다. 진행자는 전체 내용을 볼 수 있습니다. 공유 권한이 있는 이야기만 사용하세요.|This all-ages module will be uploaded to a private campaign. The GM can read it all. Only use stories you have permission to share.
規則速查|规则速查|ルール早見表|규칙 요약|Quick rules
屬性|属性|能力値|능력치|Stat
成功|成功|成功|성공|Success
有代價|有代价|代償あり|대가 있음|At a cost
其餘未通過。原骰全為最大值必定成功，全為 1 必定未通過。只有伺服器會擲骰與更新數值。|其余未通过。原骰全为最大值必定成功，全为 1 必定未通过。只有服务器会掷骰与更新数值。|それ以外は失敗。出目がすべて最大なら必ず成功、すべて 1 なら必ず失敗。サーバーがダイスと数値を管理します。|나머지는 실패입니다. 모두 최댓값이면 반드시 성공, 모두 1이면 반드시 실패합니다. 서버만 주사위를 굴리고 수치를 갱신합니다.|Other results fail. All maximum faces always succeed and all ones always fail. Only the server rolls dice and updates stats.
調查、檢定、休息或交棒會換人。每輪到你可移動一次，直橫合計四格。每幕可休息一次，體力與心志各恢復兩點。|调查、检定、休息或交棒会换人。每轮到你可移动一次，直横合计四格。每幕可休息一次，体力与心志各恢复两点。|調査、判定、休息、パスで交代。手番ごとに縦横で計 4 マスまで 1 回動けます。各場面で 1 回休み、体力と意志を 2 ずつ回復できます。|조사, 판정, 휴식 또는 넘기기 후 턴이 바뀝니다. 내 턴에 가로세로 총 4칸까지 한 번 이동합니다. 장면마다 한 번 쉬어 체력과 의지를 각각 2점 회복합니다.|Investigate, check, rest or pass to end your turn. Move once per turn, up to four squares total along rows and columns. Rest once per scene to regain two health and two will.
我|我|自分|나|Me
等待回覆|等待回复|返答待ち|응답 대기|Pending
收回邀請|收回邀请|招待を取り消す|초대 취소|Revoke invite
移出|移出|退出させる|내보내기|Remove
體力|体力|体力|체력|Health
收回|收回|取り下げる|회수|Withdraw
全員同意後，成員可將公開角色卡、當前場景、已揭露線索與同意期間的演出交給各自選擇的模型。場外聊天與私人筆記不會傳給模型。主持人可另選擇提供主持資料。成員異動後須重新授權。|全员同意后，成员可将公开角色卡、当前场景、已揭露线索与同意期间的演出交给各自选择的模型。场外聊天与私人笔记不会传给模型。主持人可另选择提供主持资料。成员异动后须重新授权。|全員の同意後、各自が選ぶモデルに公開シート、現在の場面、公開した手掛かりと同意期間の演技を送れます。卓外チャットと個人メモは送りません。GM は進行資料も選択できます。メンバーが変わると再同意が必要です。|전원 동의 후 공개 시트, 현재 장면, 공개된 단서와 동의 기간의 연기를 각자 선택한 모델에 보낼 수 있습니다. 잡담과 개인 메모는 제외됩니다. 진행자는 진행 자료도 선택할 수 있습니다. 멤버 변동 시 재동의가 필요합니다.|Once everyone agrees, members may send public sheets, the current scene, revealed clues and performances during consent to their chosen model. Private notes and out-of-character chat stay out. The GM may include GM materials. Changes to membership reset consent.
繼續戰役|继续战役|再開|캠페인 계속|Resume campaign
開始戰役|开始战役|開始|캠페인 시작|Start campaign
等待好友回覆，或先收回邀請。|等待好友回复，或先收回邀请。|招待の返答を待つか取り消してください。|친구의 답변을 기다리거나 초대를 취소하세요.|Wait for replies or revoke pending invites first.
至少加入一張角色卡才能開始。|至少加入一张角色卡才能开始。|開始にはシートが 1 枚以上必要です。|시작하려면 시트가 하나 이상 필요합니다.|Add at least one sheet to start.
前往桌面|前往桌面|卓上へ|보드 열기|Go to map
角色卡|角色卡|キャラクターシート|캐릭터 시트|Character sheet
團員|队员|メンバー|멤버|Members
全員已授權|全员已授权|全員同意済み|전원 동의|Everyone agreed
尚未開放|尚未开放|まだ利用できません|아직 비활성화됨|Not enabled yet
撤回我的授權|撤回我的授权|同意を撤回|동의 철회|Withdraw consent
角色來源|角色来源|キャラクターの参照元|캐릭터 출처|Character source
自行填寫|自行填写|手入力|직접 입력|Enter manually
角色卡冊|角色卡册|シート集|시트 보관함|Sheet library
餘溫角色|余温角色|餘溫のキャラクター|웜스 캐릭터|WARMTH character
操控方式|操控方式|操作方法|조작 방식|Controlled by
真人|真人|人間|사람|Human
AI 玩家|AI 玩家|AI プレイヤー|AI 플레이어|AI player
名字|名字|名前|이름|Name
身分|身份|肩書き|정체성|Role
總和最多 3 點，只能有一項負值。每人一張真人卡、兩張 AI 卡。|总和最多 3 点，只能有一项负值。每人一张真人卡、两张 AI 卡。|合計は 3 以下、負数は 1 項目まで。各自に人間 1 枚と AI 2 枚まで。|합계는 최대 3점이며 음수는 하나만 허용됩니다. 한 사람당 사람 시트 1장, AI 시트 2장까지 가능합니다.|Total up to 3. Only one negative value. Each member may have one human sheet and two AI sheets.
團員可見名字、身分、屬性與操控者。角色設定留在本機，請在每次演出前確認。|队员可见名字、身份、属性与操控者。角色设定留在本机，请在每次演出前确认。|名前、肩書き、能力値、操作者は全員に表示されます。設定は端末に残ります。演技のたびに確認してください。|이름, 정체성, 능력치 및 조작자가 모두에게 보입니다. 캐릭터 설정은 이 기기에 보관되며 연기 전에 매번 확인하세요.|Members see names, roles, stats and controllers. Your persona stays on this device for review before each performance.
只有本團成員能加入。瀏覽器將請求麥克風，並在成員間建立直接音訊連線，對方可能看到網路位址。|只有本团成员能加入。浏览器将请求麦克风，并在成员间建立直接音频连线，对方可能看到网络地址。|参加はメンバーのみ。ブラウザがマイクの許可を求め、参加者同士で直接音声を接続します。相手にネットワークアドレスが見えることがあります。|멤버만 참가할 수 있습니다. 브라우저가 마이크 권한을 요청하고 참가자끼리 직접 음성을 연결합니다. 상대방에게 네트워크 주소가 보일 수 있습니다.|Members only. Your browser requests mic access for a direct audio connection. Peers may see your network address.
離開、切到背景或成員異動會中斷語音，需要再次加入。聲音不會存進戰役。|离开、切到背景或成员异动会中断语音，需要再次加入。声音不会存进战役。|退出、バックグラウンドへの移動、メンバーの変更で切断され、再参加が必要です。音声は卓に保存されません。|나가거나 백그라운드로 전환하거나 멤버가 바뀌면 연결이 끊기며 재입장해야 합니다. 음성은 캠페인에 저장되지 않습니다.|Leaving, hiding the page or changing membership disconnects voice. Rejoin to talk. Audio is never saved in the campaign.
開啟麥克風並加入|开启麦克风并加入|マイクをオンにして参加|마이크 켜고 참가|Turn on mic and join
目前只有你在語音房。|目前只有你在语音房。|現在、この部屋にいるのはあなただけです。|지금 음성방에 나만 있습니다.|You are the only one in voice.
找不到語音路徑，請切換網路後重新加入。|找不到语音路径，请切换网络后重新加入。|音声の経路が見つかりません。ネットワークを変えて再参加してください。|음성 경로를 찾지 못했습니다. 네트워크를 바꾸고 다시 입장하세요.|No audio path found. Switch networks and rejoin.
無法連線，請重新加入|无法连线，请重新加入|接続できません。参加し直してください|연결 실패. 다시 입장하세요|Cannot connect. Please rejoin
等待播放|等待播放|再生待ち|재생 대기|Waiting to play
已連線|已连线|接続済み|연결됨|Connected
正在連線…|正在连线…|接続中…|연결 중…|Connecting…
播放語音|播放语音|音声を再生|음성 재생|Play audio
輪到|轮到|手番|차례|Turn
你的回合|你的回合|自分の手番|내 턴|Your turn
休息|休息|休む|휴식|Rest
交棒|交棒|パス|넘기기|Pass
AI 演出需全員授權，仍可手動調查或交棒。|AI 演出需全员授权，仍可手动调查或交棒。|AI 演技は全員の同意が必要です。手動で調査やパスはできます。|AI 연기는 전원 동의가 필요합니다. 직접 조사하거나 턴을 넘길 수 있습니다.|AI needs unanimous consent. You can still investigate or pass manually.
標記|标记|マーカー|표식|Marker
戰術地圖|战术地图|戦術マップ|전술 지도|Tactical map
取消標記模式|取消标记模式|マーカーを中止|표시 모드 취소|Cancel marker mode
放置標記|放置标记|マーカーを置く|표식 놓기|Place marker
選一格放下全團可見的標記。|选一格放下全团可见的标记。|マスを選んで全員に見える目印を置きます。|칸을 골라 전원이 볼 수 있는 표식을 놓으세요.|Pick a square to mark for the whole party.
選取亮格移動。金色數字代表調查點，圓形數字代表角色。|选取亮格移动。金色数字代表调查点，圆形数字代表角色。|光るマスで移動。金の数字は調査地点、丸数字はキャラクターです。|밝은 칸을 눌러 이동하세요. 금색 번호는 조사 지점, 동그란 번호는 캐릭터입니다.|Tap a lit square to move. Gold numbers mark sites. Circled numbers mark characters.
點選格子查看位置和調查點。|点击格子查看位置和调查点。|マスを選ぶと位置と調査地点がわかります。|칸을 눌러 위치와 조사 지점을 확인하세요.|Tap a square to see positions and sites.
已調查|已调查|調査済み|조사 완료|Investigated
移動到此格|移动到此格|ここに移動|이 칸으로 이동|Move here
這裡沒有角色或調查點。|这里没有角色或调查点。|ここにキャラクターや調査地点はありません。|여기에는 캐릭터나 조사 지점이 없습니다.|No characters or sites here.
調查|调查|調査|조사|Investigate
在場人物|在场人物|登場人物|등장인물|NPCs present
調查點|调查点|調査地点|조사 지점|Sites
未調查|未调查|未調査|미조사|Unexplored
這一幕沒有調查點。|这一幕没有调查点。|この場面に調査地点はありません。|이 장면에는 조사 지점이 없습니다.|No sites in this scene.
調查會結束你的回合。需要檢定時會自動擲骰。|调查会结束你的回合。需要检定时会自动掷骰。|調査すると手番が終わります。判定が必要な場合は自動で振ります。|조사하면 턴이 끝납니다. 판정이 필요하면 자동으로 굴립니다.|Investigating ends your turn. Required checks roll automatically.
開始戰役後會顯示場景、地圖與線索。|开始战役后会显示场景、地图与线索。|開始後に場面、地図、手掛かりが表示されます。|캠페인 시작 후 장면, 지도와 단서가 표시됩니다.|Start the campaign to see the scene, map and clues.
回到隊伍|回到队伍|パーティーへ戻る|파티로 돌아가기|Back to party
最近動態|最近动态|最近の動き|최근 활동|Recent activity
全部|全部|すべて|전체|All
數量|数量|個数|개수|Count
面數|面数|面数|면 수|Sides
結果全團可見，不會消耗回合或改變數值。|结果全团可见，不会消耗回合或改变数值。|全員に結果を表示します。手番や数値に影響はありません。|결과는 전원에게 보이며 턴이나 수치에 영향을 주지 않습니다.|Everyone sees the result. It uses no turns and changes no stats.
擲骰|掷骰|振る|굴리기|Roll
選一項屬性檢定並結束回合。|选一项属性检定并结束回合。|能力を 1 つ選び、判定して手番を終えます。|능력치를 하나 골라 판정하고 턴을 마칩니다.|Check a stat and end your turn.
線索板|线索板|手掛かりボード|단서판|Clue board
調查取得或主持人公開的線索會出現在這裡。|调查取得或主持人公开的线索会出现在这里。|調査で手に入れた手掛かりと GM が公開したものがここに並びます。|조사로 얻거나 진행자가 공개한 단서가 여기에 표시됩니다.|Clues found at sites or revealed by the GM appear here.
選一枚圖釘，再點空白處移動。所有團員會看到新的位置及連線。|选一枚图钉，再点空白处移动。所有队员会看到新的位置及连线。|ピンを選び、空白をタップして移動します。位置や線は全員に見えます。|핀을 고른 후 빈 곳을 눌러 이동하세요. 위치와 연결선은 모두에게 보입니다.|Select a pin and tap a blank spot to move it. Everyone sees positions and links.
更新位置|更新位置|位置を更新|위치 갱신|Update position
關聯線索|关联线索|手掛かりを結ぶ|단서 연결|Link clues
斷開|断开|外す|끊기|Unlink
連接|连接|つなぐ|연결|Link
加入戰役|加入战役|キャンペーンに参加|캠페인 참가|Join campaign
移出成員或收回邀請|移出成员或收回邀请|メンバーの退出または招待の取り消し|멤버 내보내기 또는 초대 취소|Remove member or revoke invite
變更模型授權|变更模型授权|モデル利用の同意を変更|모델 사용 동의 변경|Change model consent
休團|休团|中断|일시 중단|Pause
紀錄點|纪录点|チェックポイント|체크포인트|Checkpoint
人物發言|人物发言|人物の台詞|인물 발언|NPC dialogue
轉場|转场|場面転換|장면 전환|Scene change
結局|结局|結末|결말|Ending
結團|结团|終了|종료|End campaign
移動圖釘|移动图钉|ピンを移動|핀 이동|Move pin
移動|移动|移動|이동|Move
未通過|未通过|失敗|실패|Failure
檢舉|检举|通報|신고|Report
戰役紀錄|战役纪录|キャンペーン記録|캠페인 기록|Campaign log
更早的紀錄|更早的纪录|過去の記録|이전 기록|Earlier entries
戰役存檔|战役存档|キャンペーンのセーブ|캠페인 저장본|Campaign saves
進度隨行動儲存。紀錄點保留當時的公開場景、線索與角色卡，僅供回顧。|进度随行动保存。纪录点保留当时的公开场景、线索与角色卡，仅供回顾。|行動ごとに保存します。チェックポイントは当時の公開場面、手掛かり、シートを振り返るためのものです。|행동마다 진행 상황이 저장됩니다. 체크포인트는 당시의 공개 장면, 단서와 시트를 돌아보기 위한 읽기 전용 기록입니다.|Each action saves your progress. Checkpoints are read-only copies of the public scene, clues and sheets at that moment.
匯出公開快照|导出公开快照|公開スナップショットを書き出す|공개 스냅샷 내보내기|Export public snapshot
主持人台|主持人台|GM コンソール|진행자 콘솔|GM console
組隊與開場|组队与开场|仲間集めと開始|파티 구성과 시작|Party and setup
查看主持資料|查看主持资料|GM 情報を見る|진행자 자료 보기|View GM materials
演出|演出|演技|연기|Perform
全員在隊伍頁同意後才能使用 AI。|全员在队伍页同意后才能使用 AI。|AI はパーティー画面で全員が同意してから使えます。|파티에서 전원이 동의해야 AI를 사용할 수 있습니다.|AI requires everyone’s consent in Party.
發言|发言|話す|발언|Speak
旁白不會自動擲骰、變更數值或公開線索。|旁白不会自动掷骰、变更数值或公开线索。|語りだけではダイス、数値の変更、手掛かりの公開は発生しません。|해설만으로 주사위를 굴리거나 수치를 바꾸거나 단서를 공개하지 않습니다.|Narration cannot roll dice, change stats or reveal clues automatically.
故事走向|故事走向|物語の進路|이야기 방향|Story paths
尚未集齊線索的路線會保持鎖定。|尚未集齐线索的路线会保持锁定。|手掛かりが足りない道は開きません。|필요한 단서를 모을 때까지 경로가 잠깁니다.|Paths stay locked until you collect the required clues.
僅限主持人|仅限主持人|GM のみ|진행자 전용|GM only
故事真相|故事真相|物語の真相|이야기의 진실|Story secrets
已公開|已公开|公開済み|공개됨|Revealed
公開給全團|公开给全团|全員に公開|모두에게 공개|Reveal to party
劇情節點|剧情节点|物語のノード|이야기 노드|Story nodes
人物|人物|人物|인물|NPCs
尚未存到書庫|尚未存到书库|書庫に未保存|서재에 저장 안 됨|Unsaved changes
離開編輯器將捨棄這份草稿，書庫中的版本不受影響。|离开编辑器将舍弃这份草稿，书库中的版本不受影响。|閉じると下書きが消えます。書庫の版には影響しません。|편집기를 닫으면 초안이 삭제됩니다. 서재에 있는 버전은 유지됩니다.|Leaving the editor discards this draft. Your library copy stays as it is.
編寫自己的故事|编写自己的故事|自分の物語を書く|나만의 이야기 쓰기|Write your story
編輯只在本機進行。每次存入書庫都會新增一份獨立版本。|编辑只在本机进行。每次存入书库都会新增一份独立版本。|この端末だけで編集し、書庫へ保存するたびに新しい版を作ります。|이 기기에서만 편집하며 저장할 때마다 서재에 별도 버전을 만듭니다.|Edit on this device. Each save adds a separate version to your library.
新建模組|新建模组|シナリオを作成|새 모듈|New module
從檔案匯入|从文件导入|ファイルから読み込む|파일에서 가져오기|Import file
支援格式與上限|支援格式与上限|対応形式と上限|지원 형식과 한도|Formats and limits
餘溫模組 JSON、Twine JSON 和靜態 Twee 段落，最多 192 KiB。|余温模组 JSON、Twine JSON 和静态 Twee 段落，最多 192 KiB。|餘溫シナリオ JSON、Twine JSON、静的 Twee パッセージ。上限 192 KiB。|웜스 모듈 JSON, Twine JSON 및 정적 Twee 단락. 최대 192 KiB.|WARMTH module JSON, Twine JSON or static Twee passages, up to 192 KiB.
使用 [[選項->段落]] 連接場景，沒有出口的段落會成為結局。不執行腳本、巨集或樣式。|使用 [[选项->段落]] 连接场景，没有出口的段落会成为结局。不执行脚本、巨集或样式。|[[選択肢->パッセージ]] で接続します。出口がないものは結末になります。スクリプト、マクロ、スタイルは実行しません。|[[선택지->단락]]으로 장면을 연결하세요. 출구가 없는 단락은 결말입니다. 스크립트, 매크로 및 스타일은 실행하지 않습니다.|Link scenes with [[choice->passage]]. A passage without exits becomes an ending. Scripts, macros and styles never run.
每份模組最多 20 幕、16 名人物、40 條線索和 8 個結局。請先確認分享權利，勿放入個資。|每份模组最多 20 幕、16 名人物、40 条线索和 8 个结局。请先确认分享权利，勿放入个资。|最大 20 場面、16 人物、40 の手掛かり、8 つの結末。共有の権利を確認し、個人情報は含めないでください。|최대 장면 20개, 인물 16명, 단서 40개, 결말 8개입니다. 공유 권한을 확인하고 개인 정보는 넣지 마세요.|Up to 20 scenes, 16 NPCs, 40 clues and 8 endings. Verify sharing rights and leave out personal details.
模組書庫|模组库|シナリオ書庫|모듈 서재|Module library
編輯副本|编辑副本|コピーを編集|사본 편집|Edit a copy
匯出|导出|書き出す|내보내기|Export
無|无|なし|없음|None
尚未命名|尚未命名|無題|제목 없음|Untitled
移除|移除|削除|제거|Remove
模組名稱|模组名称|シナリオ名|모듈 이름|Module title
作者|作者|作者|작가|Author
授權條款|授权条款|ライセンス|라이선스|License
書庫簡介|书库简介|書庫の紹介文|서재 소개|Library summary
公開開場|公开开场|公開の導入|공개 도입부|Public introduction
新增|新增|追加|추가|Add
外觀|外观|外見|외형|Appearance
語氣|语气|口調|말투|Speech style
秘密|秘密|秘密|비밀|Secret
公開後的內容|公开后的内容|公開時の文章|공개할 내용|Text after reveal
調查選項|调查选项|調査の選択肢|조사 선택지|Investigation option
設定地圖座標|设置地图座标|地図の座標|지도 좌표 설정|Set map coordinates
檢定屬性|检定属性|判定能力|판정 능력치|Check stat
檢定理由|检定理由|判定理由|판정 사유|Reason for check
結果|结果|結果|결과|Outcome
取得線索|取得线索|手掛かりを入手|단서 획득|Gain clue
體力變化|体力变化|体力の変化|체력 변화|Health change
心志變化|心志变化|意志の変化|의지 변화|Will change
場景出口|场景出口|場面の出口|장면 출구|Scene exits
選項|选项|選択肢|선택지|Choice
目的地|目的地|行き先|목적지|Destination
需要的線索|需要的线索|必要な手掛かり|필요한 단서|Required clue
新增場景|新增场景|場面を追加|장면 추가|Add scene
起點|起点|出発点|시작점|Start
場景名稱|场景名称|場面名|장면 이름|Scene title
公開場景描述|公开场景描述|公開の場面描写|공개 장면 설명|Public scene description
主持筆記|主持笔记|GM メモ|진행자 메모|GM notes
新增調查點|新增调查点|調査地点を追加|조사 지점 추가|Add site
概覽|概览|概要|개요|Overview
全年齡|全年龄|全年齢|전체 연령|All ages
存入書庫|存入书库|書庫に保存|서재에 저장|Save to library
匯出模組|导出模组|シナリオを書き出す|모듈 내보내기|Export module
只會修改編輯中的副本，並一併清除這個項目的連線。|只会修改编辑中的副本，并一并清除这个项目的连线。|編集中のコピーだけを変更し、この項目のリンクも削除します。|편집 중인 사본만 변경하며 이 항목의 연결도 삭제합니다.|This edits only the current copy and removes links to the item.
已檢查內容與連線。將在編輯器開啟副本，尚未儲存。請先確認作者、授權與年齡分級。|已检查内容与连线。将在编辑器开启副本，尚未保存。请先确认作者、授权与年龄分级。|内容とリンクを確認しました。未保存のコピーを開きます。作者、ライセンスと対象年齢を確認してください。|내용과 연결을 확인했습니다. 저장되지 않은 사본을 엽니다. 작가, 라이선스와 연령 등급을 확인하세요.|Content and links checked. An unsaved copy will open in the editor. Verify the author, license and age rating.
開啟副本|开启副本|コピーを開く|사본 열기|Open copy
移除檢定|移除检定|判定を削除|판정 제거|Remove check
移除後將清除這個調查點的三種檢定結果。|移除后将清除这个调查点的三种检定结果。|この調査地点の判定結果が 3 通りとも消えます。|이 조사 지점의 판정 결과 세 가지가 모두 삭제됩니다.|This removes all three check outcomes for this site.
已存入書庫|已存入书库|書庫に保存しました|서재에 저장됨|Saved in library
這份模組包含故事真相、未公開線索與結局。請避免劇透並遵守授權條款。|这份模组包含故事真相、未公开线索与结局。请避免剧透并遵守授权条款。|真相、未公開の手掛かりと結末が含まれます。ネタバレを避け、ライセンスに従ってください。|이 모듈에는 진실, 비공개 단서와 결말이 있습니다. 스포일러를 피하고 라이선스를 준수하세요.|This module contains secrets, hidden clues and endings. Avoid spoilers and respect the license.
需要全員重新同意使用 AI。|需要全员重新同意使用 AI。|AI の利用には全員の再同意が必要です。|AI 사용에 전원이 다시 동의해야 합니다.|Everyone must consent again to use AI.
人數、角色卡已達上限，或已發出邀請。|人数、角色卡已达上限，或已发出邀请。|人数やシートの上限に達したか、招待済みです。|인원 또는 시트 한도에 도달했거나 이미 초대했습니다.|The player or sheet limit was reached, or an invite already exists.
請核對操作內容、格式與長度。|请核对操作内容、格式与长度。|操作内容、形式と長さを確認してください。|작업 내용, 형식과 길이를 확인하세요.|Check the action, format and length.
這格有人或超出本回合可移動的範圍。|这格有人或超出本回合可移动的范围。|このマスは使用中か、今回の移動範囲外です。|이 칸은 사용 중이거나 이번 턴 이동 범위를 벗어납니다.|This square is occupied or outside your move for this turn.
已有同名角色，請加上可辨識的稱呼。|已有同名角色，请加上可识别的称呼。|同名のキャラクターがいます。区別できる呼び名を加えてください。|같은 이름의 캐릭터가 있습니다. 구별할 수 있는 호칭을 추가하세요.|That character name is taken. Add a distinguishing detail.
對方已離開語音。|对方已离开语音。|相手はボイスルームを退出しました。|상대가 음성방을 떠났습니다.|The other member left voice.
這個階段無法進行該操作，請查看戰役狀態。|这个阶段无法进行该操作，请查看战役状态。|今はこの操作ができません。卓の状態を確認してください。|지금은 이 작업을 할 수 없습니다. 캠페인 상태를 확인하세요.|This action is unavailable in the current campaign phase.
操作編號已使用，請檢查紀錄。|操作编号已使用，请检查纪录。|操作 ID は使用済みです。記録を確認してください。|이미 사용한 작업 번호입니다. 기록을 확인하세요.|Action ID already used. Check your log.
未符合規則或缺少必要線索。|未符合规则或缺少必要线索。|ルールに合わないか、必要な手掛かりが足りません。|규칙에 맞지 않거나 필요한 단서가 없습니다.|Check the rules and required clues.
找不到這個紀錄點。|找不到这个纪录点。|チェックポイントが見つかりません。|체크포인트를 찾을 수 없습니다.|Checkpoint not found.
請確認角色卡、操控者與當前回合。|请确认角色卡、操控者与当前回合。|シート、操作者と現在の手番を確認してください。|시트, 조작자와 현재 턴을 확인하세요.|Check the sheet, controller and current turn.
模組格式有誤，請在工坊檢查內容與分支。|模组格式有误，请在工坊检查内容与分支。|シナリオが不正です。工房で内容と分岐を確認してください。|모듈 형식이 잘못되었습니다. 공방에서 내용과 분기를 확인하세요.|Invalid module. Check its content and branches in the workshop.
還沒輪到這名角色。|还没轮到这名角色。|このキャラクターの手番ではありません。|이 캐릭터의 턴이 아닙니다.|It is not this character’s turn.
停止重試|停止重试|再試行をやめる|재시도 중지|Stop retrying
尚未確認這次操作|尚未确认这次操作|未確認の操作|확인되지 않은 작업|Unconfirmed action
伺服器可能已經完成這次操作。停止重試只會清除本機的重試資料，不會撤銷已送出的內容。再次操作前請先檢查戰役紀錄。|服务器可能已经完成这次操作。停止重试只会清除本机的重试资料，不会撤销已送出的内容。再次操作前请先检查战役纪录。|サーバーで完了している可能性があります。再試行をやめると端末の再試行情報だけが消え、送信済みの内容は取り消されません。次の操作前に記録を確認してください。|서버가 이미 처리했을 수 있습니다. 재시도를 중지하면 이 기기의 재시도 정보만 삭제되며 전송된 내용은 취소되지 않습니다. 다시 실행하기 전에 기록을 확인하세요.|The server may have completed this action. Stopping only clears the retry on this device. It cannot undo an action already sent. Check campaign history before repeating it.
已停止重試，請先核對戰役紀錄。|已停止重试，请先核对战役纪录。|再試行を停止しました。先に卓の記録を確認してください。|재시도를 중지했습니다. 먼저 기록을 확인하세요.|Retry cleared. Check your campaign log first.
網路已中斷，私人資料已關閉。|网络已中断，私人资料已关闭。|オフラインです。個人情報の表示を閉じました。|오프라인입니다. 비공개 정보 화면을 닫았습니다.|Offline. Private views have closed.
存入書庫後會隨已開啟的雲端存檔備份|存入书库后会随已开启的云端存档备份|書庫に保存後、クラウドセーブが有効ならバックアップされます|서재에 저장하면 켜져 있는 클라우드 저장 기능으로 백업됩니다|Saved library entries are included in cloud saves if enabled
帳號保護已限制即時通話。|账号保护已限制即时通话。|アカウント保護により通話が制限されています。|계정 보호로 실시간 통화가 제한됩니다.|Live calls are restricted by account protection.
`.trim().split('\n');
const dict=new Map(rows.map(row=>{const fields=row.split('|');return [fields[0],fields];}));
export const lang=()=>globalThis.WarmthI18n?.lang()||'zh-Hant';
export function t(key) {
  const index=['zh-Hant','zh-Hans','ja','ko','en'].indexOf(lang());
  return index>0 && dict.get(key)?.[index] || key;
}
