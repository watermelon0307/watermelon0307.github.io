// Traditional Chinese is the canonical key. Translations are loaded with stage only.
const rows=`
公開展演|公开展演|公開公演|공개 공연|Public theatre
以未完成的草稿開啟？|以未完成的草稿打开？|未完成の下書きとして開きますか？|미완성 초안으로 열까요?|Open as an unfinished draft?
取消|取消|キャンセル|취소|Cancel
重新整理|重新整理|更新|새로 고침|Refresh
儲存|保存|保存|저장|Save
返回|返回|戻る|뒤로|Back
請先在餘溫設定可使用的 AI 模型。|请先在余温设置可使用的 AI 模型。|先に WARMTH で利用可能な AI モデルを設定してください。|먼저 WARMTH에서 사용할 AI 모델을 설정하세요.|Set up an available AI model in WARMTH first.
移除|移除|削除|제거|Remove
旁白|旁白|語り|해설|Narration
場景|场景|場面|장면|Scene
轉場|转场|場面転換|장면 전환|Scene change
選項|选项|選択肢|선택지|Choice
匯出|导出|書き出す|내보내기|Export
演出|演出|上演|공연|Perform
結局|结局|結末|결말|Ending
角色綁定的模型無法使用。這次會改用上方服務。|角色绑定的模型无法使用。这次会改用上方服务。|キャラクターの指定モデルが使えません。今回は上記のサービスを使用します。|캐릭터에 지정된 모델을 사용할 수 없어 이번에는 위 서비스를 사용합니다.|The assigned model is unavailable. This request will use the service above.
使用餘溫官方額度，依聊天規則計費。|使用余温官方额度，依聊天规则计费。|公式の利用枠からチャット料金を引きます。|공식 사용량에서 채팅 요금이 차감됩니다.|Uses official credits at the chat rate.
由你設定的供應商計費，不扣虹幣。|由你设置的供应商计费，不扣虹币。|設定したサービスの料金がかかります。虹コインは使いません。|설정한 제공자가 요금을 청구합니다. 무지개 코인은 차감되지 않습니다.|Your provider bills you directly. No Rainbow Coins will be used.
退出演出|退出演出|上演を閉じる|공연 나가기|Leave stage
分鏡劇場|分镜剧场|絵コンテ劇場|스토리보드 극장|Story Stage
放棄這次尚未儲存的修改？|放弃这次尚未保存的修改？|未保存の変更を破棄しますか？|저장하지 않은 변경 사항을 버릴까요?|Discard your unsaved edits?
副本名稱|副本名称|コピーの名前|사본 이름|Name this copy
副本|副本|コピー|사본|Copy
修改劇情會重設本次進度和結局紀錄。保留原版請選「另存副本」。繼續儲存？|修改剧情会重设本次进度和结局纪录。保留原版请选「另存副本」。继续保存？|脚本を変更すると進行と結末の履歴がリセットされます。元の版を残すには「複製」を選んでください。保存しますか？|내용을 바꾸면 진행과 결말 기록이 초기화됩니다. 원본을 보존하려면 사본을 저장하세요. 계속할까요?|Changing the story resets progress and endings. Use Save a copy to keep this version. Continue saving?
匯出會包含舞台名、劇中設定、台詞和分支。請確認這些內容可以分享。|导出会包含舞台名、剧中设置、台词和分支。请确认这些内容可以分享。|舞台名、役柄、台詞、分岐を書き出します。共有可能な内容か確かめてください。|배역명, 역할 설명, 대사와 분기가 포함됩니다. 공유해도 되는 내용인지 확인하세요.|Exports contain stage names, role notes, lines and branches. Check that these can be shared.
從第一幕重新開始？目前讀到的位置將會重設。|从第一幕重新开始？目前读到的位置将会重设。|最初の場面からやり直しますか？現在位置をリセットします。|첫 장면부터 다시 시작할까요? 지금 위치가 초기화됩니다.|Restart from the first scene? This resets the current position.
試寫台詞|试写台词|台詞の下書き|대사 초안|Draft a line
正在查詢模型…|正在查询模型…|モデルを確認中…|모델 확인 중…|Checking the model…
正在生成，取消後不會套用台詞。|正在生成，取消后不会套用台词。|生成中です。キャンセルすると台詞は反映されません。|생성 중입니다. 취소하면 대사가 적용되지 않습니다.|Drafting. Cancel to keep the original line.
預覽草稿|预览草稿|下書きの確認|초안 미리 보기|Preview draft
確認後會替換編輯中的這句台詞，仍需手動儲存。|确认后会替换编辑中的这句台词，仍需手动保存。|確定すると編集中の台詞が置き換わります。その後に保存してください。|수락하면 편집 중인 대사가 교체됩니다. 별도로 저장하세요.|Accept to replace this line in the editor. You still need to save it.
採用這句|采用这句|この台詞を使う|이 대사 사용|Use this line
移除這個項目？移除角色後，原台詞會改成旁白。|移除这个项目？移除角色后，原台词会改成旁白。|削除しますか？役を削除すると元の台詞はナレーションになります。|항목을 제거할까요? 역할을 제거하면 그 대사는 내레이션이 됩니다.|Remove this item? Removing a role turns its lines into narration.
切換轉場會移除這一幕的分支選項。繼續？|切换转场会移除这一幕的分支选项。继续？|切り替えるとこの場面の分岐が消えます。続けますか？|전환을 바꾸면 이 장면의 선택지가 삭제됩니다. 계속할까요?|Changing the transition removes this scene’s choices. Continue?
未命名|未命名|名称未設定|제목 없음|Untitled
捨棄這份分頁草稿？|舍弃这份分页草稿？|このタブの下書きを破棄しますか？|이 탭의 초안을 버릴까요?|Discard this tab’s draft?
復原稿|复原稿|復元版|복구본|Recovered
請先儲存劇本及選角，才能打開造型。現在儲存？|请先保存剧本及选角，才能打开造型。现在保存？|衣装を開くには脚本と配役を保存してください。今すぐ保存しますか？|의상을 열려면 대본과 배역을 저장해야 합니다. 지금 저장할까요?|Save this script and cast before opening the wardrobe?
載入造型中…|加载造型中…|衣装を読み込み中…|의상 불러오는 중…|Loading look…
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
接下一幕|接下一幕|次の場面へ|다음 장면|Next scene
在此結局|在此结局|ここで終了|여기서 끝내기|End here
分支選項|分支选项|分岐を選ぶ|선택지 만들기|Branching choices
無法辨識這份劇本。請選用餘溫劇場匯出的 JSON。|无法识别这份剧本。请选用余温剧场导出的 JSON。|脚本を読み取れません。絵コンテ劇場から書き出した JSON を選んでください。|대본을 인식할 수 없어요. 극장에서 내보낸 JSON 파일을 고르세요.|Cannot read this script. Choose JSON exported from Story Stage.
請填寫舞台名，同一劇本的舞台名不能重複。|请填写舞台名，同一剧本的舞台名不能重复。|同じ脚本では重複しない舞台名を入力してください。|각 역할에 서로 다른 배역명을 입력하세요.|Give each role a distinct stage name.
台詞使用了不存在的角色。|台词使用了不存在的角色。|存在しない役の台詞があります。|대사에 없는 역할이 지정됐어요.|A line refers to an unknown role.
同一位演員不能重複選用。|同一位演员不能重复选用。|同じ役者は一度だけ配役できます。|한 배우는 한 역할만 맡을 수 있어요.|Cast each actor only once.
每一幕都需要標題和台詞。|每一幕都需要标题和台词。|すべての場面に見出しと台詞が必要です。|장면마다 제목과 대사가 필요합니다.|Every scene needs a title and dialogue.
分支至少要有兩個不同的選項，並指定要前往的場景。|分支至少要有两个不同的选项，并指定要前往的场景。|分岐には行き先のある別々の選択肢が2つ以上必要です。|분기에는 다른 선택지 두 개 이상과 목적지가 필요합니다.|Add at least two distinct choices and set destinations.
有場景無法從第一幕抵達。請檢查順序與分支。|有场景无法从第一幕抵达。请检查顺序与分支。|最初の場面から到達できない場面があります。順序と分岐を確認してください。|첫 장면에서 갈 수 없는 곳이 있어요. 순서와 분기를 확인하세요.|Some scenes are unreachable. Check their order and branches.
有分支會繞回原處。請讓每條路徑都能通往結局。|有分支会绕回原处。请让每条路径都能通往结局。|同じ場面に戻る分岐があります。すべてのルートが結末に進むようにしてください。|순환하는 분기가 있어요. 모든 경로가 결말로 향하게 만드세요.|A branch loops back. Make each path lead to an ending.
一份劇本最多 240 句台詞。|一份剧本最多 240 句台词。|1作品の台詞は240行までです。|대본 하나에 대사 240개까지 가능합니다.|Up to 240 lines per script.
演出進度已變更。請返回書架重開劇本，或另存副本。|演出进度已变更。请返回书架重开剧本，或另存副本。|進行状況が変わりました。本棚から開き直すか、複製を保存してください。|진행 상황이 바뀌었어요. 책장에서 다시 열거나 사본을 저장하세요.|Progress changed. Reopen the script from your shelf or save a copy.
目前沒有可用的本機語音，或朗讀正忙。|目前没有可用的本机语音，或朗读正忙。|端末の音声がないか、読み上げ中です。|기기에 음성이 없거나 음성을 사용 중이에요.|Local speech is unavailable or busy.
本機造型無法使用，已改用頭像或舞台名。|本机造型无法使用，已改用头像或舞台名。|衣装が見つからないためアイコンか舞台名で表示中です。|의상을 사용할 수 없어 사진이나 배역명으로 표시합니다.|Look unavailable here. Showing an icon or stage name.
模型回覆不完整，原台詞已保留。|模型回复不完整，原台词已保留。|モデルの応答が不完全です。元の台詞は残っています。|응답이 불완전해 기존 대사를 유지했어요.|Incomplete response. The original line is unchanged.
未能取得草稿。請確認模型、連線與可用額度。|未能取得草稿。请确认模型、连线与可用额度。|下書きを取得できません。モデル、通信、残りの利用枠を確認してください。|초안을 받지 못했어요. 모델, 연결과 잔여 한도를 확인하세요.|No draft received. Check the model, connection and available quota.
帳號已切換，請重新開啟。|账号已切换，请重新开启。|アカウントが切り替わりました。開き直してください。|계정이 변경됐어요. 다시 여세요.|Account changed. Reopen this app.
請從餘溫開啟分鏡劇場。|请从余温开启分镜剧场。|餘溫から絵コンテ劇場を開いてください。|WARMTH 안에서 극장을 열어 주세요.|Open Story Stage from WARMTH.
分頁暫存空間不足。離開前請先儲存劇本。|分页暂存空间不足。离开前请先保存剧本。|このタブの一時保存領域が不足しています。閉じる前に保存してください。|탭의 임시 공간이 부족해요. 나가기 전에 저장하세요.|Tab storage is full. Save your script before leaving.
劇本已儲存。|剧本已保存。|脚本を保存しました。|대본을 저장했어요.|Script saved.
部分角色已變更或不允許演出，目前只顯示舞台名。|部分角色已变更或不允许演出，目前只显示舞台名。|変更または制限された役者は舞台名のみで表示します。|배우가 바뀌거나 제한되면 배역명만 표시됩니다.|Some actors changed or are restricted. Only stage names are shown.
角色或權限已變動，請重新選角。|角色或权限已变动，请重新选角。|役者か権限が変更されました。配役し直してください。|배우나 권한이 변경됐어요. 다시 배정하세요.|Actor or permission changed. Recast this role.
操作未完成，請重試。|操作未完成，请重试。|処理が完了しませんでした。もう一度お試しください。|완료되지 않았어요. 다시 시도하세요.|Couldn’t finish. Try again.
角色|角色|役|역할|Role
選角、編排對白，讓故事有不只一種結局。|选角、编排对白，让故事有不只一种结局。|役を決めて台詞を並べ、物語にいくつもの結末を。|배역과 대사를 정하고 여러 결말을 만들어 보세요.|Cast the roles, write dialogue and give your story more than one ending.
新劇本|新剧本|新しい脚本|새 대본|New script
匯入劇本|导入剧本|脚本を読み込む|대본 가져오기|Import
這個分頁有未儲存的草稿|这个分页有未保存的草稿|このタブに未保存の下書きがあります|이 탭에 저장하지 않은 초안이 있어요|Unsaved draft in this tab
取回草稿|取回草稿|下書きを復元|초안 복구|Recover draft
捨棄|舍弃|破棄|버리기|Discard
我的劇本|我的剧本|自分の脚本|내 대본|My scripts
虛擬檔案|虚拟文件|仮想ファイル|가상 파일|Files
儲存在目前身分的虛擬檔案。可從那裡改名、移動、查詢版本與回收。|保存在目前身份的虚拟文件。可从那里改名、移动、查询版本与回收。|現在のプロフィールの仮想ファイルに保存します。名前の変更、移動、履歴、ごみ箱はそこから操作できます。|현재 프로필의 가상 파일에 저장합니다. 거기서 이름 변경, 이동, 이력과 휴지통을 관리하세요.|Saved in this profile’s Files. Manage names, folders, versions and trash there.
搜尋劇本|搜索剧本|脚本を検索|대본 검색|Find a script
搜尋|搜索|検索|검색|Search
找不到符合的劇本。|找不到符合的剧本。|一致する脚本がありません。|해당하는 대본이 없어요.|No scripts found.
還沒有劇本。可以先寫一段旁白，再加入角色。|还没有剧本。可以先写一段旁白，再加入角色。|脚本はまだありません。まずは語りを書き、役を加えてみましょう。|아직 대본이 없어요. 내레이션으로 시작하고 역할을 추가하세요.|No scripts yet. Start with narration and add roles as you go.
上一頁|上一页|前へ|이전|Previous
下一頁|下一页|次へ|다음|Next
舞台名和角色設定會隨劇本匯出。實際選角及造型只供這個身分使用。|舞台名和角色设定会随剧本导出。实际选角及造型只供这个身份使用。|舞台名と役柄は書き出されます。配役と衣装はこのプロフィール内に残ります。|배역명과 설정은 내보내기에 포함됩니다. 배우와 의상은 이 프로필에만 남아요.|Exports include stage names and role notes. Actual casting and looks stay in this profile.
不指定演員|不指定演员|役者なし|배우 미지정|No actor
頭像或舞台名|头像或舞台名|アイコンまたは舞台名|사진 또는 배역명|Icon or stage name
這台裝置沒有此造型|这台设备没有此造型|端末にこの衣装がありません|이 기기에 의상이 없어요|Missing on this device
舞台名|舞台名|舞台名|배역명|Stage name
選擇演員|选择演员|役者を選ぶ|배우 선택|Choose actor
劇中身分、個性和關係|剧中身份、个性和关系|物語での立場、性格、関係|극 중 신분, 성격, 관계|Role, personality and relationships in this story
舞台造型|舞台造型|舞台衣装|무대 의상|Stage look
造型|造型|衣装|의상|Looks
加入角色|加入角色|役を追加|역할 추가|Add role
最多 8 位。演出不會改動聊天記憶、通話形象或真實社交關係。|最多 8 位。演出不会改动聊天记忆、通话形象或真实社交关系。|最大8人。上演で会話の記憶、通話の姿、実際の人間関係は変わりません。|최대 8명입니다. 채팅 기억, 통화 모습과 실제 인간관계는 바뀌지 않아요.|Up to 8 roles. Performances leave chat memories, call looks and real relationships unchanged.
上移|上移|上へ|위로|Up
下移|下移|下へ|아래로|Down
切換場景|切换场景|場面を切り替える|장면 변경|Switch scene
加一幕|加一幕|場面を追加|장면 추가|Add scene
場景標題|场景标题|場面の見出し|장면 제목|Scene title
舞台背景|舞台背景|舞台背景|무대 배경|Backdrop
台詞|台词|台詞|대사|Line
發言者|发言者|話し手|화자|Speaker
表情|表情|表情|표정|Expression
台詞或旁白|台词或旁白|台詞または語り|대사 또는 내레이션|Dialogue or narration
請演員試寫一句|请演员试写一句|役者に台詞を依頼|배우에게 대사 초안 요청|Ask actor for a draft
加一句|加一句|台詞を追加|대사 추가|Add line
每個選項可前往另一幕。請讓所有場景都有路徑可達。|每个选项可前往另一幕。请让所有场景都有路径可达。|各選択肢から別の場面に移動します。すべての場面への道を作ってください。|선택지로 다른 장면에 이동합니다. 모든 장면에 경로가 필요합니다.|Each choice leads to another scene. Give every scene a path in.
選項文字|选项文字|選択肢の文|선택지 내용|Choice text
選擇場景|选择场景|場面を選ぶ|장면 선택|Choose scene
目的場景|目的场景|移動先|목적 장면|Destination
加入選項|加入选项|選択肢を追加|선택지 추가|Add choice
最後一幕自動成為結局。|最后一幕自动成为结局。|最後の場面で自動的に終了します。|마지막 장면에서 자동으로 끝납니다.|The last scene ends the story automatically.
劇本名稱|剧本名称|脚本名|대본 제목|Script title
另存副本|另存副本|複製|사본 저장|Save a copy
選角|选角|配役|배역|Cast
分鏡|分镜|絵コンテ|장면|Scenes
幕|幕|場面|장면|scenes
句|句|行|줄|lines
請先儲存，再開始演出。|请先保存，再开始演出。|保存してから上演を開始してください。|먼저 저장한 후 공연을 시작하세요.|Save before starting a performance.
繼續演出|继续演出|続きから|공연 계속|Resume
重新演出|重新演出|やり直す|다시 공연|Restart
開始演出|开始演出|上演を始める|공연 시작|Start performance
每一步都會記在這份劇本。離開後，回到「演出」即可繼續。|每一步都会记在这份剧本。离开后，回到「演出」即可继续。|一歩ずつ脚本に記録されます。後で「上演」から再開できます。|단계마다 대본에 진행이 저장됩니다. 나중에 공연에서 이어가세요.|Each step is saved with the script. Return to Perform to resume.
看過的結局|看过的结局|見た結末|본 결말|Endings reached
故事路線|故事路线|物語のルート|이야기 경로|Story paths
未儲存|未保存|未保存|미저장|Unsaved
已儲存|已保存|保存済み|저장됨|Saved
本次演出紀錄|本次演出纪录|今回の上演記録|이번 공연 기록|This performance
演出結束|演出结束|終演|공연 끝|Curtain call
返回劇本|返回剧本|脚本に戻る|대본으로|Exit to script
再演一次|再演一次|もう一度|다시 공연|Perform again
完成|完成|完了|완료|Finish
下一步|下一步|次へ|다음|Continue
下一句|下一句|次の台詞|다음 대사|Next line
本機沒有可用的朗讀聲音，演出會保留字幕。|本机没有可用的朗读声音，演出会保留字幕。|端末の音声がないため字幕で上演します。|이 기기에는 음성이 없어요. 자막으로 진행합니다.|No local speech voice is available. Subtitles remain on.
只用裝置上的語音。每個角色可分開選擇，切換台詞會停止播放。|只用设备上的语音。每个角色可分开选择，切换台词会停止播放。|端末内の音声のみ。役ごとに選べます。台詞を変えると読み上げが止まります。|기기 내 음성만 사용합니다. 역할별로 선택할 수 있으며 대사를 넘기면 멈춥니다.|On-device voices only. Choose one per role. Changing lines stops speech.
選擇本機語音|选择本机语音|端末の音声を選ぶ|기기 내 음성 선택|Choose a local voice
朗讀本句|朗读本句|この台詞を読む|이 대사 읽기|Read aloud
停止|停止|停止|중지|Stop
模型將收到下方劇情和你選擇加入的語氣。請先確認可以分享。|模型将收到下方剧情和你选择加入的语气。请先确认可以分享。|下記の場面と追加した口調をモデルに送信します。共有できる内容か確認してください。|아래 장면과 선택한 말투를 모델에 보냅니다. 공유할 수 있는지 먼저 확인하세요.|The model receives the scene below and the style you add. Review them before sharing.
語氣提示（選填）|语气提示（选填）|口調の指定（任意）|말투 힌트 (선택)|Voice and style (optional)
帶入角色設定摘錄|带入角色设定摘录|役者の設定から抜粋|배우 설정 불러오기|Insert persona excerpt
生成後仍需確認才會放進劇本。中途取消不會退回已用額度。|生成后仍需确认才会放进剧本。中途取消不会退回已用额度。|下書きは確認後に脚本に入ります。消費済みの利用枠はキャンセルしても戻りません。|초안은 확인한 뒤 대본에 들어갑니다. 취소해도 사용한 한도는 복구되지 않습니다.|Review before inserting the draft. Canceling does not refund usage.
確認並生成一次|确认并生成一次|確認して1回生成|확인 후 한 번 생성|Confirm and draft once
`.trim().split('\n');
const dict=new Map(rows.map(row=>{const fields=row.split('|');return [fields[0],fields];}));
export const lang=()=>globalThis.WarmthI18n?.lang()||'zh-Hant';
export function t(key) {
  const index=['zh-Hant','zh-Hans','ja','ko','en'].indexOf(lang());
  return index>0 && dict.get(key)?.[index] || key;
}
