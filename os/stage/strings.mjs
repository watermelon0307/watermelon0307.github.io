// Traditional Chinese is the canonical key. Translations are loaded with stage only.
const rows=`
請先選一位演員，或使用手寫一輪。|请先选一位演员，或使用手写一轮。|役者を選ぶか、手動で入力してください。|배우를 고르거나 직접 대사를 입력하세요.|Choose a performer or write a turn manually.
試看這一幕|试看这一幕|この場面を試す|이 장면 미리 보기|Preview this scene
收起試看|收起试看|プレビューを閉じる|미리 보기 닫기|Close preview
上一句|上一句|前の台詞|이전 대사|Previous line
未指定插畫|未指定插画|イラストなし|지정된 그림 없음|No illustration
名字首字|名字首字|名前の頭文字|이름 첫 글자|Initial
加入分鏡設定|加入分镜设置|演出設定を含める|연출 설정 포함|Include stage directions
移除分鏡設定|移除分镜设置|演出設定を外す|연출 설정 제외|Remove stage directions
只加入內建的取景、色調、景物、對話框、環境聲與插畫。私人背景圖、實際選角和角色筆記不會分享。|只加入内置的取景、色调、景物、对话框、环境声与插画。私人背景图、实际选角和角色笔记不会分享。|内蔵の構図、色調、天候、台詞枠、環境音、イラストだけを追加します。個人の背景画像、配役、役のメモは共有されません。|내장 구도, 색감, 날씨, 대화창, 환경음, 그림만 포함됩니다. 개인 배경, 실제 배역과 역할 메모는 공유하지 않습니다.|Adds built-in framing, lighting, weather, dialogue style, ambience and illustrations. Personal images, casting and role notes stay private.
站務員|站务员|駅員|역무원|Station attendant
小銅鈴|小铜铃|小さな鈴|작은 방울|Little bell
月台貓|站台猫|ホームの猫|승강장 고양이|Platform cat
郵差鳥|邮差鸟|郵便鳥|우체부 새|Mail bird
本幕插畫演員|本幕插画演员|この場面のイラスト役者|이 장면의 일러스트 배우|Illustrated cast for this scene
未指定餘溫角色時，使用所選插畫。插畫設定可隨小說匯出。|未指定余温角色时，使用所选插画。插画设置可随小说导出。|餘溫のキャラクターが未設定のとき、このイラストを表示します。設定は小説と一緒に書き出せます。|餘溫 캐릭터를 지정하지 않으면 선택한 일러스트를 표시해요. 일러스트 설정은 소설과 함께 내보낼 수 있어요.|Illustrations appear when no WARMTH character is cast. These choices travel with the novel.
已選角|已选角|配役済み|배역 지정됨|Already cast
將這組插畫套用到每一幕|将这组插画应用到每一幕|全場面にこの配役を適用|모든 장면에 이 일러스트 적용|Use these illustrations in all scenes
這會取代其他幕的插畫設定。繼續？|这会替换其他幕的插画设置。继续？|他の場面のイラスト設定を上書きします。続けますか？|다른 장면의 일러스트 설정을 덮어쓸까요?|Replace the illustrations in all other scenes?
視覺小說範本|视觉小说模板|ビジュアルノベルの見本|비주얼 노벨 예제|Sample visual novel
零號月台|零号站台|0番ホーム|0번 승강장|Platform Zero
5 幕、3 個結局。以新草稿開啟。|5 幕、3 个结局。以新草稿打开。|全5場面、結末は3つ。新しい下書きとして開きます。|장면 5개와 결말 3개가 있어요. 새 초안으로 열어요.|Five scenes, three endings. Opens as a new draft.
小滿|小满|シャオマン|샤오만|Xiaoman
實習站員，擅長修理路線圖。|实习站员，擅长修理路线图。|路線図の修理が得意な見習い駅員。|노선도를 잘 고치는 수습 역무원.|A trainee station attendant with a knack for mending route maps.
鈴先生|铃先生|ベルさん|방울 씨|Mr. Bell
住在發車鈴裡，記得每一班車的聲音。|住在发车铃里，记得每一班车的声音。|発車ベルの中に住み、すべての列車の音を覚えている。|출발 종 안에 살며 모든 열차의 소리를 기억한다.|Lives inside the departure bell and remembers the sound of every train.
雨天限定|雨天限定|雨の日限定|비 오는 날에만|Rainy days only
零號月台只在下雨時出現。今天，多了一班沒有目的地的列車。|零号站台只在下雨时出现。今天，多了一班没有目的地的列车。|0番ホームは雨の日にだけ現れる。今日は行き先のない列車が一つ、余分に停まっていた。|0번 승강장은 비가 올 때만 나타난다. 오늘은 목적지가 없는 열차가 한 대 더 서 있었다.|Platform Zero only appears when it rains. Today there was an extra train with no destination.
最後一站被雨沖走了。你聽，鐵軌底下還有回音。|最后一站被雨冲走了。你听，铁轨底下还有回音。|終点が雨に流されてしまった。ほら、レールの下にまだこだまが聞こえるよ。|종착역이 빗물에 씻겨 갔어. 들어 봐, 철길 아래에 아직 메아리가 남았어.|The rain washed away the last stop. Listen, you can still hear its echo under the tracks.
我有一支藍鉛筆。也許能把車站畫回來。|我有一支蓝铅笔。也许能把车站画回来。|青い鉛筆ならあるよ。駅を描き直せるかも。|나한테 파란색 연필이 있어. 역을 다시 그릴 수 있을지도 몰라.|I have a blue pencil. Maybe I can draw the station back.
沿著回音去找|沿着回音去找|こだまをたどる|메아리를 따라가기|Follow the echo
畫一座從沒去過的車站|画一座从没去过的车站|知らない駅を描く|가 본 적 없는 역 그리기|Draw a station you’ve never seen
海藏在口袋裡|海藏在口袋里|ポケットの中の海|주머니에 숨은 바다|A pocketful of sea
回音來自長椅底下一枚貝殼。殼裡，小小的燈塔一明一滅。|回音来自长椅底下一枚贝壳。壳里，小小的灯塔一明一灭。|こだまはベンチの下の貝殻から聞こえた。殻の中で小さな灯台が明滅している。|메아리는 벤치 밑 조개껍데기에서 들렸다. 그 안에서 작은 등대가 깜빡였다.|The echo came from a shell under the bench. A tiny lighthouse blinked inside.
一長，兩短。這是回家的信號。|一长，两短。这是回家的信号。|長く一つ、短く二つ。家に帰る合図だ。|길게 한 번, 짧게 두 번. 집으로 돌아오라는 신호야.|One long, two short. That’s the signal to come home.
把燈塔畫進路線圖|把灯塔画进路线图|路線図に灯台を描く|노선도에 등대 그리기|Add the lighthouse to the map
讓列車帶著貝殼出發|让列车带着贝壳出发|列車に貝殻を乗せて見送る|조개껍데기를 기차에 실어 보내기|Send the shell on the train
手繪的星站|手绘的星站|手描きの星の駅|손으로 그린 별의 역|A station drawn in stars
這一站，就叫做「明天」吧。|这一站，就叫做“明天”吧。|この駅は「明日」って呼ぼう。|이 역 이름은 ‘내일’로 하자.|Let’s call this stop Tomorrow.
車門打開時，乘客們把雨傘收好，踩進了星光。|车门打开时，乘客们把雨伞收好，踩进了星光。|扉が開くと、乗客たちは傘をたたんで星明かりの中に踏み出した。|문이 열리자 승객들은 우산을 접고 별빛 속으로 걸어 들어갔다.|When the doors opened, the passengers folded their umbrellas and stepped into starlight.
燈火相接|灯火相接|灯りがつながる|이어지는 불빛|Light by light
燈塔亮了。山坡上的窗戶一盞接一盞亮起，路線圖終於有了終點。|灯塔亮了。山坡上的窗户一盏接一盏亮起，路线图终于有了终点。|灯台が光り、丘の窓が一つずつ灯った。路線図にやっと終点が戻った。|등대가 켜졌다. 언덕 위 창문에 하나둘 불이 들어오고 노선도에 마침내 종착역이 생겼다.|The lighthouse shone. Windows lit up one by one along the hillside. At last the map had a terminus.
下次雨停以前，我們還來得及送大家回家。|下次雨停以前，我们还来得及送大家回家。|雨が上がる前に、まだみんなを家まで送れるよ。|비가 그치기 전에 모두를 집에 데려다줄 수 있겠어.|There’s still time to get everyone home before the rain stops.
一張聽得見的車票|一张听得见的车票|音の出る切符|소리가 들리는 승차권|A ticket you can hear
列車沿著潮聲前進。第二天，售票機開始吐出帶著海風的車票。|列车沿着潮声前进。第二天，售票机开始吐出带着海风的车票。|列車は潮騒をたどって走った。翌日、券売機は潮風をまとった切符を出し始めた。|열차가 파도 소리를 따라 달렸다. 다음 날, 발매기에서 바닷바람을 머금은 승차권이 나오기 시작했다.|The train followed the sound of the tide. The next day the ticket machine began dispensing tickets that carried a sea breeze.
要是有一天迷路，就把車票放在耳邊。|要是有一天迷路，就把车票放在耳边。|いつか道に迷ったら、切符を耳に当ててみて。|언젠가 길을 잃으면 승차권을 귀에 대 봐.|If you ever get lost, hold your ticket to your ear.
人物位置|人物位置|人物の配置|인물 배치|Framing
中央|中央|中央|중앙|Centre
靠左|靠左|左|왼쪽|Left
靠右|靠右|右|오른쪽|Right
近景|近景|アップ|클로즈업|Close up
遠景|远景|引き|원경|Wide shot
色調|色调|色調|색조|Colour
原色|原色|自然|자연색|Natural
暖陽|暖阳|陽だまり|햇살|Sunlight
青瓷|青瓷|青磁|청자|Celadon
薄暮|薄暮|夕暮れ|황혼|Dusk
黑白|黑白|モノクロ|흑백|Monochrome
景物|景物|風景の効果|풍경 효과|Weather
晴朗|晴朗|晴れ|맑음|Clear
細雨|细雨|小雨|이슬비|Drizzle
飄雪|飘雪|粉雪|눈|Snow
落葉|落叶|落ち葉|낙엽|Leaves
流螢|流萤|蛍|반딧불|Fireflies
對話框|对话框|セリフ枠|대화창|Dialogue
霧面|雾面|すりガラス|유리|Frosted
信紙|信纸|便せん|편지지|Letter
夜墨|夜墨|墨色|밤의 먹빛|Ink
環境聲|环境声|環境音|환경음|Ambience
無聲|无声|なし|없음|None
海潮|海潮|波|파도|Surf
雨聲|雨声|雨音|빗소리|Rain
風鈴|风铃|風鈴|풍경|Chimes
林風|林风|木々の音|숲바람|Breeze
核對背景中…|核对背景中…|背景を確認中…|배경 확인 중…|Checking backdrop…
關閉環境聲|关闭环境声|環境音を止める|환경음 끄기|Mute
播放環境聲|播放环境声|環境音を再生|환경음 켜기|Play
分支圖|分支图|分岐図|분기 지도|Story map
選一幕編排畫面。在分鏡裡調整台詞和選項。|选一幕编排画面。在分镜里调整台词和选项。|場面を選んで演出を設定します。セリフや選択肢は絵コンテから編集できます。|장면을 선택해 연출하세요. 대사와 선택지는 콘티에서 편집합니다.|Select a scene to direct it. Edit dialogue and choices in the storyboard.
劇本尚未完成，請到演出頁查看原因。|剧本尚未完成，请到演出页查看原因。|脚本が未完成です。上演タブで理由を確認できます。|대본이 완성되지 않았어요. 공연 탭에서 이유를 확인하세요.|The script is unfinished. See the performance tab for details.
視覺小說|视觉小说|ビジュアルノベル|비주얼 노벨|Visual novel
匯出小說|导出小说|ノベルを書き出す|노벨 내보내기|Export novel
編輯分鏡|编辑分镜|絵コンテを編集|콘티 편집|Edit scene
加入台詞後，會在這裡預覽。|加入台词后，会在这里预览。|セリフを入力するとここに表示されます。|대사를 추가하면 여기에 표시돼요.|Add dialogue to preview it here.
預覽台詞|预览台词|セリフを確認|대사 미리 보기|Preview line
從相簿挑背景|从相册挑背景|アルバムから背景を選ぶ|앨범에서 배경 선택|Choose album image
解除背景|解除背景|背景を外す|배경 해제|Unlink image
還原這幕|还原这幕|この場面をリセット|장면 초기화|Reset scene
可用內建場景或自己有權使用的圖片。相簿圖片不會跟著劇本匯出。|可用内置场景或自己有权使用的图片。相册图片不会跟着剧本导出。|内蔵の背景か使用権のある画像を選んでください。アルバムの画像は書き出しに含めません。|기본 배경이나 사용 권한이 있는 사진을 고르세요. 앨범 사진은 내보내지 않습니다.|Use a built-in scene or an image you have permission to use. Album images stay out of exports.
書籤|书签|しおり|책갈피|Bookmarks
書籤保留當下的路線和台詞。讀取會取代目前位置，解鎖的結局會保留。|书签保留当前的路线和台词。读取会取代当前位置，解锁的结局会保留。|しおりには今までの道筋とセリフの位置を保存します。読み込むと現在位置が変わります。見た結末は残ります。|책갈피는 경로와 대사를 기억합니다. 불러오면 현재 위치가 바뀌고 본 결말은 유지됩니다.|Bookmarks keep the route and line. Loading replaces your current position. Endings you have seen stay unlocked.
空白|空白|空き|비어 있음|Empty
更新書籤|更新书签|しおりを更新|책갈피 갱신|Update
在此存檔|在此存档|ここに記録|여기에 저장|Save here
讀取|读取|読み込む|불러오기|Load
刪除書籤|删除书签|しおりを消す|책갈피 삭제|Delete
只列出目前身分的一般靜態照片。選定並確認後才會把參照連到這一幕。|只列出当前身份的一般静态照片。选定并确认后才会把引用连到这一幕。|現在のプロフィールの非公開指定のない静止画だけが対象です。選んで確認すると、この場面にリンクします。|현재 프로필의 일반 사진만 표시해요. 선택하고 확인한 사진만 이 장면에 연결합니다.|Only ordinary still photos for this profile appear. A photo is linked to this scene only after you confirm.
沒有可用的照片。可先在相簿匯入圖片。|没有可用的照片。可先在相册导入图片。|利用できる写真がありません。アルバムに画像を追加できます。|사용 가능한 사진이 없습니다. 앨범에 사진을 추가하세요.|No available photos. Import an image in Album first.
單張上限 12 MiB、2,400 萬像素。照片變更或移為私密時，請重新挑選。|单张上限 12 MiB、2,400 万像素。照片变更或移为私密时，请重新挑选。|1 枚 12 MiB・2,400 万画素まで。変更や非公開設定の後は選び直してください。|사진당 최대 12 MiB, 2,400만 화소입니다. 사진이 바뀌거나 비공개가 되면 다시 선택하세요.|Up to 12 MiB and 24 megapixels per photo. Choose again if a photo changes or becomes private.
使用這張圖片作為本幕背景？劇本會記住照片參照，完整個人備份也會保留參照。|使用这张图片作为本幕背景？剧本会记住照片引用，完整个人备份也会保留引用。|この写真を背景にしますか？参照は脚本と個人用の完全バックアップに残ります。|이 사진을 장면의 배경으로 사용할까요? 사진 참조는 대본과 전체 개인 백업에 저장됩니다.|Use this backdrop? A reference to this photo stays in your save and full personal backups.
演出時可以看到這張圖。請先確認畫面不含私人資料。|演出时可以看到这张图。请先确认画面不含私人资料。|上演中に画面に映ります。個人情報が含まれていないことを確認してください。|공연할 때 이 사진이 보입니다. 개인 정보가 없는지 확인하세요.|This image will appear during playback. Check that it contains no private details.
使用這張背景|使用这张背景|この背景を使う|이 배경 사용|Use this backdrop
場景設定無法辨識，請檢查小說格式。|场景设置无法识别，请检查小说格式。|演出設定を読めません。ノベルの形式を確認してください。|장면 설정을 읽을 수 없습니다. 노벨 형식을 확인하세요.|Unrecognised scene settings. Check the format.
照片無法使用，請重新選擇。|照片无法使用，请重新选择。|写真を使えません。選び直してください。|사진을 사용할 수 없습니다. 다시 선택하세요.|That photo is unavailable. Choose again.
匯入檔案不能指定私人照片。|导入文件不能指定私人照片。|読み込みファイルに個人写真の指定はできません。|가져오는 파일에서 개인 사진을 지정할 수 없습니다.|Imported files cannot link personal photos.
書籤位置已變更，請重新開啟劇本。|书签位置已变更，请重新打开剧本。|しおりの位置が変わりました。脚本を開き直してください。|책갈피 위치가 변경됐습니다. 대본을 다시 여세요.|Bookmark changed. Reopen the script.
劇本與視覺小說設定不一致，請重新開啟或另存副本。|剧本与视觉小说设置不一致，请重新打开或另存副本。|脚本と演出設定が一致しません。開き直すか、複製を保存してください。|대본과 연출이 일치하지 않습니다. 다시 열거나 복사본을 저장하세요.|The script and direction differ. Reopen or save a copy.
這台裝置目前無法播放環境聲。|这台设备目前无法播放环境声。|この端末で環境音を再生できません。|현재 기기에서 환경음을 재생할 수 없습니다.|Ambience is unavailable on this device.
修改劇情會重設進度、結局和書籤。要保留原版請先另存副本。繼續儲存？|修改剧情会重置进度、结局和书签。要保留原版请先另存副本。继续保存？|脚本を変更すると進行状況・結末・しおりが消えます。原作を残す場合は先に複製してください。保存しますか？|대본 변경 시 진행 상태, 결말과 책갈피가 초기화됩니다. 원본을 보관하려면 먼저 복사하세요. 저장할까요?|Script edits reset progress, endings and bookmarks. Save a copy to keep the original. Continue?
舊版曾修改劇本。重新開始編排並清除已失效的視覺設定和書籤？|旧版曾修改剧本。重新开始编排并清除已失效的视觉设置和书签？|旧版で編集された脚本です。無効な設定としおりを消して演出をやり直しますか？|이전 버전에서 대본을 수정했습니다. 사용할 수 없는 연출과 책갈피를 지우고 다시 시작할까요?|An older version edited this script. Clear outdated direction and bookmarks to start again?
匯出包含劇中設定、台詞、分支和內建視覺效果。請確認可以分享。相簿圖片、選角和書籤不會匯出。|导出包含剧中设置、台词、分支和内置视觉效果。请确认可以分享。相册图片、选角和书签不会导出。|役の設定・セリフ・分岐・内蔵の演出を共有できますか？アルバムの写真・配役・しおりは含めません。|극중 설정, 대사, 분기와 기본 효과를 공유해도 될까요? 앨범 사진, 배역 지정과 책갈피는 제외됩니다.|Export role notes, lines, branches and built-in effects? Check that you may share them. Album photos, casting and bookmarks stay private.
照片已變更或無法使用，顯示內建場景。|照片已变更或无法使用，显示内置场景。|写真が変更されたか使えないため、内蔵背景を表示します。|사진이 바뀌었거나 사용할 수 없어 기본 배경을 표시합니다.|Photo changed or unavailable. Showing the built-in scene.
照片已變更，請重新開啟相簿。|照片已变更，请重新打开相册。|写真が変更されました。アルバムを開き直してください。|사진이 바뀌었습니다. 앨범을 다시 여세요.|Photos changed. Reopen the album.
讀取中…|读取中…|読み込み中…|불러오는 중…|Loading…
確認背景|确认背景|背景の確認|배경 확인|Review backdrop
書籤名稱（最多 32 字）|书签名称（最多 32 字）|しおりの名前（32 文字以内）|책갈피 이름 (최대 32자)|Bookmark name (up to 32 characters)
要取代這個書籤嗎？|要替换这个书签吗？|しおりを上書きしますか？|이 책갈피를 덮어쓸까요?|Replace this bookmark?
要刪除這個書籤嗎？|要删除这个书签吗？|しおりを削除しますか？|이 책갈피를 삭제할까요?|Delete this bookmark?
要用這個書籤取代目前的演出位置嗎？|要用这个书签替换当前的演出位置吗？|現在位置をこのしおりに置き換えますか？|현재 위치를 이 책갈피로 바꿀까요?|Replace your current position with this bookmark?
已記下這一刻。|已记下这一刻。|しおりを保存しました。|책갈피를 저장했어요.|Bookmark saved.
還原這幕的視覺設定並解除照片連結？相簿原圖會保留。|还原这幕的视觉设置并解除照片链接？相册原图会保留。|演出設定を戻して写真のリンクを外しますか？元画像は残ります。|이 장면 연출을 초기화하고 사진 연결을 해제할까요? 원본은 유지됩니다.|Reset this scene and unlink its backdrop? The original photo stays in your album.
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
對白語言|对白语言|台詞の言語|대사 언어|Dialogue language
跟隨介面|跟随界面|表示言語に合わせる|화면 언어 사용|Use interface language
接梗|接梗|ネットミーム|밈 사용|Memes
跟著玩家|跟着玩家|相手に合わせる|플레이어에 맞춤|Follow the player
主動玩梗|主动玩梗|自発的に使う|직접 사용|Join in freely
移除角色設定摘錄|移除角色设定摘录|設定の抜粋を除く|설정 발췌 삭제|Remove persona excerpt
另存劇本|另存剧本|脚本を保存|대본 내보내기|Export script
只匯出目前分支的台詞和場景。劇本檔可匯回分鏡劇場編輯。|仅导出当前分支的台词和场景。剧本文件可导回分镜剧场编辑。|今の分岐の台詞と場面だけを書き出します。脚本はスタジオで再編集できます。|현재 분기의 대사와 장면만 내보내며 대본은 스튜디오에서 다시 편집할 수 있습니다.|Exports dialogue and scenes on this path only. Reimport a script in Studio to edit it.
使用餘溫官方額度，依生成任務計費。|使用余温官方额度，按生成任务计费。|公式の利用枠を使用し、生成タスクごとに課金されます。|공식 크레딧을 사용하며 생성 작업에 따라 과금됩니다.|Uses WARMTH credits at the generation task rate.
劇中關係|剧中关系|劇中の関係|극중 관계|Story relationship
信任度|信任度|信頼度|신뢰도|Trust
整段採用時調整信任度|整段采用时调整信任度|全文採用時に信頼度を更新|전체 채택 시 신뢰도 변경|Apply trust change with full draft
劇情模式|剧情模式|ストーリーモード|스토리 모드|Story mode
匯出離線小說|导出离线小说|オフライン小説を書き出す|오프라인 소설 내보내기|Export offline novel
離線檔包含所有分支與結局，不含私人照片、造型和選角。繼續？|离线文件包含所有分支和结局，不含私人照片、造型和选角。继续？|オフライン版には全ルートと結末が含まれます。個人の写真、衣装、配役は含みません。続けますか？|오프라인 파일에는 모든 분기와 결말이 포함돼요. 개인 사진, 의상과 배역 설정은 제외됩니다. 계속할까요?|The offline file includes all branches and endings. Personal photos, outfits and casting stay private. Continue?
錄製影片|录制视频|動画を録画|영상 녹화|Record video
以內建插畫錄製無聲影片，錄製期間請保持畫面開啟。|用内置插画录制无声视频，录制期间请保持画面开启。|内蔵イラストで音声なしの動画を録画します。録画中はこの画面を開いたままにしてください。|내장 일러스트로 무음 영상을 녹화합니다. 녹화하는 동안 이 화면을 열어 두세요.|Record a silent video with built-in illustrations. Keep this screen open until recording ends.
開始錄製|开始录制|録画開始|녹화 시작|Start recording
裝置無法錄製影片。|设备无法录制视频。|この端末では録画できません。|이 기기에서 영상을 녹화할 수 없어요.|This device can’t record video.
另存文字|另存为文本|テキストで保存|텍스트로 저장|Save as text
儲存長圖|保存长图|縦長の画像で保存|긴 이미지로 저장|Save as a long image
劇情設定|剧情设置|ストーリー設定|스토리 설정|Story settings
結束對戲|结束对戏|掛け合いを終了|상황극 종료|End improv
即時對戲|实时对戏|即興の掛け合い|실시간 상황극|Live improv
回到劇場|回到剧场|劇場に戻る|극장으로 돌아가기|Back to Studio
匯出紀錄|导出记录|記録を書き出す|기록 내보내기|Export transcript
玩家|玩家|プレイヤー|플레이어|Player
立繪|立绘|立ち絵|캐릭터 일러스트|Sprites
存檔與分支|存档与分支|セーブと分岐|저장 및 분기|Saves & branches
寬屏|宽屏|ワイド表示|와이드 화면|Wide view
寫下你的第一句，或讓演員先開口。|写下你的第一句，或让演员先开口。|最初の台詞を入力するか、役者に先に話してもらいましょう。|첫 대사를 입력하거나 배우가 먼저 말하도록 해 보세요.|Write your opening line or let the actor speak first.
返回現在|返回现在|現在に戻る|현재로 돌아가기|Back to present
從這句接話|从这句接话|この台詞から続ける|이 대사부터 이어가기|Reply from here
展開這一刻|展开这一刻|この瞬間を詳しく描く|이 순간을 더 자세히|Expand this moment
重寫|重写|書き直す|다시 쓰기|Rewrite
只改口吻|只改语气|口調だけ変える|말투만 바꾸기|Change tone only
玩家台詞|玩家台词|プレイヤーの台詞|플레이어 대사|Player line
輸入台詞或動作…|输入台词或动作…|台詞や動きを入力…|대사나 행동을 입력하세요…|Write a line or action…
場外備註|场外备注|役外メモ|장면 밖 메모|Out-of-character notes
手寫一輪|手写一轮|自分で1ターン書く|한 턴 직접 쓰기|Write a turn
繼續|继续|続ける|계속|Continue
送出|发送|送信|보내기|Send
逐句回放|逐句回放|一行ずつ再生|한 줄씩 재생|Replay line by line
餘溫演員|余温演员|餘溫の役者|餘溫 배우|WARMTH actor
手動演出|手动演出|手動で上演|수동 공연|Manual performance
角色設定|角色设定|キャラクター設定|캐릭터 설정|Character profile
劇情時間|剧情时间|物語の時刻|작중 시간|Story time
背景|背景|背景|배경|Backdrop
推進速度|推进速度|進行ペース|전개 속도|Story pace
微觀沉浸|微观沉浸|一瞬をじっくり|한순간에 몰입|Moment by moment
自然互動|自然互动|自然な会話|자연스러운 대화|Natural flow
劇情快進|剧情快进|テンポよく進む|빠른 전개|Fast pace
目標字數|目标字数|目安の文字数|목표 글자 수|Target characters
角色主動性|角色主动性|役の積極性|캐릭터 주도성|Actor initiative
描寫密度|描写密度|描写の細かさ|묘사 밀도|Detail level
視角|视角|視点|시점|Viewpoint
角色視角|角色视角|登場人物の視点|캐릭터 시점|Character viewpoint
外部視角|外部视角|外からの視点|관찰자 시점|External viewpoint
純對話|纯对话|台詞のみ|대사만|Dialogue only
回應建議|回复建议|返信候補|답변 제안|Reply suggestions
鎖定場景|锁定场景|場面を固定|장면 고정|Lock scene
開啟|开启|オン|켜기|On
關閉|关闭|オフ|끄기|Off
微觀沉浸固定場景。停筆點優先於字數。|微观沉浸固定场景。停笔点优先于字数。|「一瞬をじっくり」では場面を固定します。文字数よりも、会話を受け取れる区切りを優先します。|한순간에 몰입할 때는 장면이 고정돼요. 글자 수보다 플레이어가 끼어들 수 있는 지점을 우선합니다.|Moment by moment keeps the scene fixed. A chance to respond takes priority over length.
演出效果|演出效果|演出効果|연출 효과|Stage effects
世界書 · 本次開啟有效|世界书 · 仅本次有效|世界設定集 · 今回のみ|세계관 자료 · 이번 세션만|Worldbook · this session only
移除世界書|移除世界书|世界設定集を外す|세계관 자료 제거|Remove worldbook
套用|应用|適用|적용|Apply
手動儲存本機劇情與所有分支，含場外備註。外部檔案與選角不會存入。|手动保存本地剧情与所有分支，包含场外备注。外部文件和选角不会保存。|ストーリーと全分岐、役外メモをこの端末に手動で保存します。外部ファイルと配役は保存しません。|스토리와 모든 분기, 장면 밖 메모를 이 기기에 직접 저장하세요. 외부 파일과 배역 설정은 저장되지 않아요.|Manually save the story, all branches and out-of-character notes on this device. External files and casting are excluded.
存檔|存档|セーブデータ|저장 슬롯|Save slot
刪除|删除|削除|삭제|Delete
分支|分支|分岐|분기|Branches
選取要保留的最後一句。原分支會留在紀錄裡。|选择要保留的最后一句。原分支会留在记录里。|残したい最後の一文を選んでください。元の分岐は記録に残ります。|남길 마지막 문장을 선택하세요. 원래 분기도 기록에 남습니다.|Choose the last sentence to keep. The original branch stays in your history.
只作為後續生成設定，不寫入角色台詞。|仅用于后续生成设置，不写入角色台词。|今後の生成にのみ使用し、役の台詞には含めません。|이후 생성할 때 참고하며 대사에는 넣지 않아요.|Guides future drafts without adding a line of dialogue.
將輸入框的玩家台詞和這段手寫回覆一起加入劇情。不呼叫模型。|将输入框中的玩家台词和这段手写回复一起加入剧情。不会调用模型。|入力したプレイヤーの台詞とここで書いた返事を物語に追加します。モデルは使用しません。|입력한 플레이어 대사와 직접 쓴 답변을 함께 추가해요. 모델은 사용하지 않아요.|Add your player line and this written reply to the story. No model request.
本次送出的場景、前情、世界書摘錄與輸入|本次发送的场景、前情、世界书摘录与输入|今回送信する場面、これまでの出来事、世界設定集の抜粋と入力内容|이번에 전송할 장면, 이전 내용, 세계관 자료 발췌문 및 입력 내용|Scene, prior events, worldbook excerpts and input to be sent
可採用整段，或點一句停在這裡。|可以采用整段，或点选一句作为截止点。|全文を使うか、タップした文までを使えます。|전체를 사용하거나 원하는 문장을 눌러 거기까지 사용할 수 있어요.|Keep the full draft or tap a sentence to stop there.
採用整段|采用整段|全文を使う|전체 사용|Keep full draft
切換分支？未送出的文字將清除。|切换分支？未发送的文字将被清除。|分岐を切り替えますか？未送信の文章は消えます。|분기를 바꿀까요? 아직 보내지 않은 글은 지워집니다.|Switch branches? Unsent text will be cleared.
讀取將取代目前對戲，尚未存檔的修改會遺失。|读取将替换当前对戏，未保存的修改会丢失。|読み込むと現在の掛け合いが置き換わり、未保存の変更は失われます。|불러오면 현재 상황극이 대체되고 저장하지 않은 변경 사항은 사라집니다.|Loading replaces the current improv. Unsaved changes will be lost.
刪除本機存檔與其中的分支？|删除本地存档和其中的分支？|この端末のセーブデータとその分岐を削除しますか？|이 기기의 저장 데이터와 그 안의 분기를 삭제할까요?|Delete this local save and its branches?
請選擇 UTF-8 的 TXT 檔案。|请选择 UTF-8 编码的 TXT 文件。|UTF-8 の TXT ファイルを選んでください。|UTF-8로 저장된 TXT 파일을 선택하세요.|Choose a UTF-8 text file (.txt).
離開對戲？未儲存的內容將遺失。|离开对戏？未保存的内容将会丢失。|掛け合いを終了しますか？未保存の内容は失われます。|상황극을 종료할까요? 저장하지 않은 내용은 사라집니다.|Leave improv? Unsaved work will be lost.
`.trim().split('\n');
const dict=new Map(rows.map(row=>{const fields=row.split('|');return [fields[0],fields];}));
export const lang=()=>globalThis.WarmthI18n?.lang()||'zh-Hant';
export function t(key) {
  const index=['zh-Hant','zh-Hans','ja','ko','en'].indexOf(lang());
  return index>0 && dict.get(key)?.[index] || key;
}
