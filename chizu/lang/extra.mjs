// 繁中|English|日本語|한국어：芝芝 AI、吃什麼、參考板、便利貼、空間、主題、自動化
export default `
整份校時|Shift all cues|字幕を一括調整|자막 전체 시간 이동
撤銷校時|Undo timing|時間調整を元に戻す|시간 조정 취소
所有字幕一起移動，音檔和標記位置不變。|Move all cues together. Audio and markers stay in place.|字幕だけを一括で移動します。音声とマーカーの位置は変わりません。|모든 자막을 함께 이동합니다. 오디오와 표식 위치는 바뀌지 않아요.
提前|Earlier|早める|앞으로
移動秒數|Offset in seconds|移動する秒数|이동할 초
原始時間|Original timing|調整前|기존 시간
調整後|After shift|調整後|조정 후
請輸入大於零的秒數，最多三位小數。|Enter a positive number of seconds with up to three decimal places.|正の秒数を小数点以下 3 桁以内で入力してください。|0보다 큰 초 단위 숫자를 소수점 셋째 자리까지 입력하세요.
提前後有字幕早於零秒，請縮短秒數。|A cue would start before zero. Try a smaller offset.|開始時刻が 0 秒より前になる字幕があります。秒数を減らしてください。|0초 전부터 시작하는 자막이 생깁니다. 이동할 시간을 줄이세요.
時間超出字幕範圍。|This time is outside the supported subtitle range.|字幕の時間が範囲外です。|자막 시간 범위를 벗어났어요.
轉文字格式|Transcript format|文字起こし形式|받아쓰기 형식
依語音服務支援的格式選擇。無時間資訊時可另匯入字幕。|Choose a format your service supports. You can import captions separately if there are no timestamps.|サービスが対応する形式を選んでください。時刻がない場合は字幕を別途読み込めます。|서비스가 지원하는 형식을 선택하세요. 시간이 없으면 자막을 따로 가져올 수 있어요.
逐句時間 · verbose_json|Timed segments · verbose_json|時刻付き · verbose_json|구간별 시간 · verbose_json
文字 · JSON|Text · JSON|テキスト · JSON|텍스트 · JSON
純文字 · TXT|Plain text · TXT|プレーンテキスト · TXT|일반 텍스트 · TXT
重新整理這份清單？|Review this list again?|このリストをもう一度確認しますか？|이 목록을 다시 검토할까요?
已處理過這份清單，重新建立可能造成重複。|You already processed this list. Creating items again may cause duplicates.|このリストは処理済みです。再度作成すると重複する可能性があります。|이미 처리한 목록이에요. 다시 추가하면 항목이 중복될 수 있어요.
重新整理清單|Review again|もう一度確認|다시 검토
核對待辦|Review tasks|タスクを確認|할 일 검토
指定的語音服務目前無法使用，請檢查連線設定。|The selected speech service is unavailable. Check your connection settings.|指定した音声サービスを利用できません。接続設定を確認してください。|선택한 음성 서비스를 쓸 수 없어요. 연결 설정을 확인하세요.
開始秒數|Start in seconds|開始秒数|시작 시간(초)
調整字幕時間 {n}|Adjust caption {n}|字幕 {n} の時間を調整|자막 {n} 시간 조정
套用時間|Apply timing|時間を適用|시간 적용
用播放位置|Use playhead|現在の再生位置|현재 재생 위치 사용
時間請填到毫秒，結束時間要晚於開始時間。|Use up to three decimal places. End must be after start.|小数点以下は 3 桁まで。終了時刻は開始時刻より後にしてください。|소수점 셋째 자리까지 쓸 수 있어요. 종료 시간이 시작 시간보다 뒤여야 해요.
開始時間需介於前後兩句的開始時間之間。|The start time should stay between the adjacent caption starts.|前後の字幕の開始時刻の間に設定してください。|앞뒤 자막의 시작 시간 사이로 설정하세요.
僅供錄音轉文字|Transcription only|文字起こし専用|녹음 받아쓰기 전용
語音服務|Speech service|音声サービス|음성 서비스
已停用錄音轉文字。|Transcription is off.|文字起こしをオフにしました。|녹음 받아쓰기를 껐어요.
原本的語音服務已移除，請重新選擇。|The speech service was removed. Select another.|音声サービスが削除されました。もう一度選んでください。|기존 음성 서비스가 삭제됐어요. 다시 선택하세요.
純本機模式下只能使用本機語音服務。|Local mode requires a local speech service.|ローカルモードではローカルの音声サービスのみ使えます。|로컬 모드에서는 로컬 음성 서비스만 쓸 수 있어요.
錄音送出前會顯示服務與模型。|Review the service and model before sending a recording.|送信前にサービスとモデルを確認できます。|녹음을 보내기 전에 서비스와 모델을 확인할 수 있어요.
請重新選擇|Select again|選び直す|다시 선택
選填。只用錄音轉文字時，上方的模型可留空。請確認服務支援 /audio/transcriptions。|Optional. For transcription only, leave the model above blank. The service must support /audio/transcriptions.|任意。文字起こし専用なら上のモデルは空欄で構いません。/audio/transcriptions 対応のサービスをお使いください。|선택 사항이에요. 받아쓰기만 쓰면 위 모델은 비워 두세요. /audio/transcriptions를 지원해야 해요.
請用 HTTPS 或本機網址，不含帳密、查詢參數或片段。|Use HTTPS or a local URL. Omit credentials, query parameters and fragments.|HTTPS またはローカル URL を使い、認証情報・クエリ・フラグメントは除いてください。|HTTPS 또는 로컬 주소로 입력하세요. 인증 정보, 쿼리, 프래그먼트는 빼 주세요.
例如 whisper-1|e.g. whisper-1|例：whisper-1|예시 whisper-1
支援對話或錄音轉文字的相容服務|Compatible services for chat or transcription|会話または文字起こし対応サービス|대화나 녹음 받아쓰기를 지원하는 서비스
連續對話|Hands-free chat|連続で会話|연속 대화
連續對話中|Hands-free chat is on|連続会話中|연속 대화 중
朗讀完會再聽下一句。按停止或離開就會關閉。|After each reply, the mic listens again. Tap Stop or leave to turn it off.|読み上げが終わるたびにマイクが入ります。停止を押すか、画面を離れると終了します。|답변을 읽은 뒤 마이크가 다시 켜져요. 중지를 누르거나 화면을 떠나면 종료돼요.
沒有聽到下一句，已停止收音。|Nothing heard. The microphone is off.|音声がなかったためマイクを停止しました。|다음 말이 없어 마이크를 껐어요.
語音工作室|Voice studio|音声スタジオ|음성 스튜디오
開啟語音工作室|Open voice studio|音声スタジオを開く|음성 스튜디오 열기
整理逐字稿|Summarize transcript|書き起こしを整理|녹취록 정리
字幕|Captions|字幕|자막
字幕 {n}|Caption {n}|字幕 {n}|자막 {n}
標記 {n}|Marker {n}|マーカー {n}|표시 {n}
移除標記 {n}|Remove marker {n}|マーカー {n} を削除|표시 {n} 삭제
開始聽寫|Dictate|音声入力を開始|받아쓰기 시작
已複製文字|Text copied|テキストをコピーしました|텍스트를 복사했어요
點選時間可跳到音檔中的位置。|Select a time to jump to that point in the audio.|時刻を押すと、その位置から再生します。|시간을 누르면 해당 지점으로 이동해요.
字幕匯出需要每句的文字和起訖時間。|To export captions, each line needs text and start and end times.|字幕の書き出しには各行の文字と開始・終了時刻が必要です。|자막을 내보내려면 각 줄에 내용과 시작 및 종료 시간이 있어야 해요.
搜尋逐字稿|Search transcript|書き起こしを検索|녹취록 검색
貼上文字，或用聽寫記下想法…|Paste text or dictate a thought…|文章を貼り付けるか、声でメモを入力…|텍스트를 붙여넣거나 생각을 말해 보세요…
目前這句|Current line|現在の行|현재 문장
匯入字幕或文字|Import captions or text|字幕・テキストを読み込む|자막 또는 텍스트 가져오기
本機整理|Summarize locally|端末で要約|기기에서 요약
雙語翻譯|Bilingual view|対訳を作成|대역 번역
沒有相符的文字|No matches|一致する文字がありません|일치하는 내용이 없어요
整理與匯出|Review and export|整理と書き出し|정리 및 내보내기
內容簡短，保留原文即可。|This is short enough to keep as written.|短いので原文のまま残せます。|짧아서 원문 그대로 남겨도 돼요.
僅整理前 5 萬字。|Only the first 50,000 characters were summarized.|先頭の5万文字のみ要約しました。|처음 5만 자만 정리했어요.
待辦建議|Suggested tasks|タスクの候補|할 일 제안
替換|Replace|置き換える|바꾸기
檔案是空的。|This file is empty.|ファイルが空です。|파일이 비어 있어요.
請選擇音訊檔案。|Choose an audio file.|音声ファイルを選択してください。|오디오 파일을 선택해 주세요.
檔案裡沒有文字。|No text found in this file.|ファイルに文字がありません。|파일에 텍스트가 없어요.
替換逐字稿？|Replace the transcript?|書き起こしを置き換えますか？|녹취록을 바꿀까요?
目前的逐字稿和整理結果會被替換。|This will replace the transcript and summary.|今ある書き起こしと要約が置き換わります。|현재 녹취록과 정리 내용이 교체돼요.
轉文字中|Transcribing|書き起こし中|텍스트로 변환 중
重新辨識錄音？|Transcribe again?|もう一度書き起こしますか？|다시 받아적을까요?
成功後才會替換目前的逐字稿。|The current transcript stays until the new one is ready.|新しい書き起こしができるまで現在の内容を残します。|새 녹취록이 완성될 때까지 기존 내용을 유지해요.
準備翻譯|Preparing to translate|翻訳を準備中|번역 준비 중
整理中|Summarizing|整理中|정리 중
儲存語音筆記|Save voice note|音声メモを保存|음성 노트 저장
語音筆記|Voice note|音声メモ|음성 노트
清空工作區？|Clear workspace?|作業内容を消去しますか？|작업 공간을 비울까요?
移除音檔？|Remove audio?|音声ファイルを外しますか？|오디오를 제거할까요?
音檔、標記和未儲存的文字會清除。|This clears the audio, markers and unsaved text.|音声、マーカー、未保存の文章を消去します。|오디오와 표시, 저장하지 않은 텍스트가 지워져요.
會一併移除時間標記，保留逐字稿。|Time markers will be removed. The transcript stays.|時間マーカーも削除します。書き起こしは残ります。|시간 표시도 지워져요. 녹취록은 남아요.
這個時間已超過音檔長度。|That time is past the end of the audio.|音声の長さを超えています。|오디오 길이를 넘는 시간이에요.
請先按播放，再試一次。|Press play and try again.|再生を押してから、もう一度お試しください。|재생을 누른 뒤 다시 시도하세요.
清空工作區|Clear workspace|作業内容を消去|작업 공간 비우기
語音筆記標題|Voice note title|音声メモのタイトル|음성 노트 제목
轉成逐字稿|Transcribe audio|書き起こす|녹취록 만들기
錄音超過 24 MB，請先分段。|Split recordings larger than 24 MB first.|24 MB を超える録音は分割してください。|24MB가 넘는 녹음은 먼저 나눠 주세요.
尚未授權 AI 處理錄音。|AI access to audio is off.|AI による音声の処理は許可されていません。|AI의 녹음 처리 권한이 꺼져 있어요.
可在模型中心設定語音模型，或直接匯入字幕。|Set up a speech model in Models or import captions.|モデル管理で音声モデルを設定するか、字幕を読み込んでください。|모델 관리에서 음성 모델을 설정하거나 자막을 가져오세요.
暫存於此分頁。重新整理或離開工作室 15 分鐘會清除，請先下載音檔並儲存文字。|This tab clears the draft on refresh or 15 minutes after you leave the studio. Download your audio and save the text first.|このタブの下書きは、再読み込み時またはスタジオを離れて15分後に消えます。音声と文章を先に保存してください。|이 탭을 새로 고치거나 스튜디오를 떠난 뒤 15분이 지나면 초안이 지워져요. 오디오를 내려받고 텍스트를 저장하세요.
錄音已達轉文字容量，請先下載音檔。|Recording reached the transcription limit. Download the audio first.|書き起こしの容量上限に達しました。まず録音を保存してください。|변환 용량 한도에 도달했어요. 먼저 녹음을 내려받으세요.
等待麥克風授權|Waiting for mic access|マイクの許可待ち|마이크 권한 대기 중
正在結束錄音|Finishing recording|録音を終了中|녹음 종료 중
取消錄音|Cancel recording|録音を取り消す|녹음 취소
完成錄音|Finish recording|録音を終了|녹음 완료
繼續錄音|Resume|録音を再開|녹음 계속
錄音前請先取得同意。離開頁面或切到背景會停止錄音。|Get permission before recording. Recording stops when you leave or switch tabs.|録音の前に同意を得てください。ページを離れたり、別のタブに移ると停止します。|녹음하기 전에 동의를 받으세요. 페이지를 떠나거나 다른 탭으로 전환하면 녹음이 중지돼요.
這個瀏覽器無法錄音，可以匯入音檔或字幕。|Recording isn’t available here. Import audio or captions.|このブラウザでは録音できません。音声または字幕を読み込んでください。|이 브라우저에서는 녹음할 수 없어요. 오디오나 자막을 가져오세요.
移除音檔|Remove audio|音声ファイルを外す|오디오 제거
錄音播放|Audio player|音声プレーヤー|오디오 재생
下載音檔|Download audio|音声を保存|오디오 다운로드
匯入音檔|Import audio|音声を読み込む|오디오 가져오기
時間標記|Time markers|時間マーカー|시간 표시
無法播放，請檢查音訊輸出或檔案格式。仍可下載原檔。|Check your audio output or file format. You can still download the original.|音声の出力先や形式を確認してください。原本はダウンロードできます。|오디오 출력이나 파일 형식을 확인하세요. 원본은 내려받을 수 있어요.
請先貼上逐字稿。|Paste a transcript first.|まず書き起こしを貼り付けてください。|먼저 녹취록을 붙여넣으세요.
有一段字幕缺少文字或有效時間，請檢查檔案。|A caption is missing text or valid times. Check the file.|文字または正しい時刻のない字幕があります。ファイルを確認してください。|텍스트나 시간이 잘못된 자막이 있어요. 파일을 확인하세요.
沒有讀到字幕，請選擇 SRT 或 WebVTT 檔。|No captions found. Choose an SRT or WebVTT file.|字幕がありません。SRT または WebVTT ファイルを選択してください。|자막이 없어요. SRT 또는 WebVTT 파일을 선택하세요.
缺少完整時間或文字，請匯出純文字。|Missing text or timing. Export as plain text.|文字または時間が足りません。テキストで書き出してください。|텍스트나 시간이 부족해요. 일반 텍스트로 내보내세요.
錄音是空的，請再試一次。|Empty recording. Try again.|録音が空です。もう一度お試しください。|녹음이 비어 있어요. 다시 시도하세요.
裝置沒有完成錄音，請稍後重試。|Recording didn’t finish. Try again later.|録音を終了できませんでした。後ほどお試しください。|녹음이 끝나지 않았어요. 잠시 후 다시 시도하세요.
錄音中斷，請檢查麥克風。|Recording stopped unexpectedly. Check your microphone.|録音が中断されました。マイクをご確認ください。|녹음이 끊겼어요. 마이크를 확인하세요.
請允許使用麥克風，或改用匯入音檔。|Allow microphone access or import audio.|マイクを許可するか、音声ファイルを読み込んでください。|마이크를 허용하거나 오디오를 가져오세요.
語音服務的網址不正確，請先檢查模型設定。|Check the speech service URL in the model settings.|モデル設定の音声サービスの URL を確認してください。|모델 설정에서 음성 서비스 주소를 확인하세요.
錄音是空的，請換一個檔案。|Empty recording. Choose a different file.|録音が空です。ファイルを選び直してください。|녹음이 비어 있어요. 다른 파일을 선택하세요.
語音服務或權限已變更，請重新確認。|The speech service or permissions changed. Review before sending.|音声サービスまたは権限が変わりました。もう一度確認してください。|음성 서비스나 권한이 변경됐어요. 다시 확인하세요.
沒有辨識出文字，請檢查錄音或匯入字幕。|No speech detected. Check your recording or import captions.|音声を認識できません。録音を確認するか字幕を読み込んでください。|음성을 인식하지 못했어요. 녹음을 확인하거나 자막을 가져오세요.
將錄音送去轉文字？|Send audio for transcription?|音声を書き起こし用に送信しますか？|텍스트 변환을 위해 녹음을 보낼까요?
打斷並說話|Interrupt and speak|中断して話す|멈추고 말하기
打斷並輸入|Interrupt and type|中断して入力|멈추고 입력하기
開始說話|Start speaking|話し始める|말하기 시작
送出前確認|Review before sending|送信前に確認|보내기 전 확인
說完後先核對文字，按送出才會傳送。|Check the text after speaking, then tap Send.|話し終わったら内容を確認し、送信を押してください。|말을 마치고 글을 확인한 뒤 보내기를 누르세요.
說完會直接送出。|Sends automatically when you finish speaking.|話し終わると自動で送信します。|말을 마치면 바로 전송돼요.
輸入想跟芝芝說的話|Type a message for Chizu|チーズーへのメッセージを入力|치즈에게 할 말을 입력하세요
瀏覽器不支援聽寫，可以打字或用鍵盤的麥克風。|This browser has no dictation. Type or use your keyboard’s microphone.|このブラウザでは音声入力ができません。文字入力かキーボードのマイクをお使いください。|이 브라우저에서는 받아쓰기를 지원하지 않아요. 직접 입력하거나 키보드 마이크를 사용하세요.
瀏覽器可能使用線上語音服務。|Your browser may use online voice services.|ブラウザがオンライン音声サービスを使うことがあります。|브라우저가 온라인 음성 서비스를 사용할 수 있어요.
純本機模式只使用裝置語音。|Local mode uses only on-device speech.|ローカルモードでは端末の音声機能だけを使います。|로컬 모드에서는 기기의 음성 기능만 사용해요.
朗讀回覆|Read replies aloud|返答を読み上げる|답변 읽어주기
確認文字|Review text|テキストを確認|내용 확인
朗讀中|Reading aloud|読み上げ中|읽는 중
重說|Try again|話し直す|다시 말하기
請在對話裡確認這一步|Review this step in the chat.|チャットでこの手順を確認してください。|채팅에서 이 단계를 확인하세요.
用文字|Type instead|文字で入力|직접 입력
文字對話|Text chat|テキストチャット|문자 대화
芝芝的回覆|Chizu’s reply|チーズーの返答|치즈의 답변
準備聽寫|Preparing dictation|音声入力を準備中|받아쓰기 준비 중
聆聽中|Listening|聞き取り中|듣는 중
使用瀏覽器語音辨識？|Use browser speech recognition?|ブラウザの音声認識を使いますか？|브라우저 음성 인식을 사용할까요?
系統可能將語音傳至語音服務。會附加在原文後。|Your browser may send audio to its speech service. The transcript will be added after the original text.|音声がブラウザの音声サービスに送信される場合があります。認識した内容は原文の末尾に追加します。|음성이 브라우저의 음성 서비스로 전송될 수 있어요. 인식한 내용은 원문 뒤에 추가해요.
麥克風正在使用中。|The microphone is in use.|マイクは使用中です。|마이크를 사용 중이에요.
目前是純本機模式，這台裝置無法離線聽寫。可以改用鍵盤輸入。|Local mode is on. This device has no offline dictation. Try typing instead.|ローカルモードです。この端末ではオフラインで音声入力ができません。文字を入力してください。|로컬 모드예요. 이 기기는 오프라인 받아쓰기를 지원하지 않아요. 직접 입력해 주세요.
現在無法離線聽寫，請重新選擇語音輸入。|Offline dictation is unavailable. Try voice input again.|オフライン音声入力が利用できません。もう一度音声入力を選んでください。|오프라인 받아쓰기를 사용할 수 없어요. 음성 입력을 다시 선택해 주세요.
已改用純本機模式，已停止線上聽寫。|Online dictation stopped when you switched to local mode.|ローカルモードに切り替えたので、オンライン音声入力を停止しました。|로컬 모드로 바뀌어 온라인 받아쓰기를 중지했어요.
聽寫沒有完成。請再試一次或改用文字。|Dictation did not finish. Try again or type instead.|音声入力が完了しませんでした。もう一度試すか、文字で入力してください。|받아쓰기가 끝나지 않았어요. 다시 시도하거나 직접 입력해 주세요.
無法朗讀，請檢查這個語言的裝置語音。|Can’t read aloud. Check the voices installed for this language.|読み上げられません。この言語の音声が端末にあるか確認してください。|읽어줄 수 없어요. 기기에 이 언어의 음성이 있는지 확인하세요.
想記下來，點上方訊息的筆記圖示就能編輯。|To keep this, tap the note icon under your message. You can edit it before saving.|残したいときは、元のメッセージの下にあるノートのアイコンをタップしてください。編集してから保存できます。|기록하려면 원래 메시지 아래의 노트 아이콘을 누르세요. 내용을 수정한 후 저장할 수 있어요.
這段話沒有新增待辦或行程。|No tasks or events were added.|タスクや予定は追加していません。|할 일이나 일정은 추가하지 않았어요.
現在是離線模式，查不到即時天氣和新聞。|Live weather and news are unavailable offline.|オフラインでは最新の天気やニュースを確認できません。|오프라인에서는 실시간 날씨와 뉴스를 확인할 수 없어요.
自由問答需要可用的 AI 模型。離線時可以查本機資料，例如「最近有哪些筆記？」|Open-ended questions need an AI model. Offline, you can ask about your local data. Try “Recent notes”.|自由な質問には AI モデルが必要です。オフラインでは「最近のノート」などで端末内を検索できます。|자유로운 질문에는 AI 모델이 필요해요. 오프라인에서는 “최근 노트”처럼 기기의 자료를 검색할 수 있어요.
還有哪些待辦|What’s left to do|残っているタスクは？|남은 할 일은?
最近寫了什麼|What I wrote lately|最近書いたもの|최근에 쓴 것
回覆太長，先停在這裡。跟我說「繼續」就會接著寫。|That’s a long reply, so I’ll stop here. Say “continue” and I’ll go on.|長くなったのでここで止めます。「続けて」と言えば続きを書きます。|답이 길어서 여기서 멈출게요. ‘계속’이라고 하면 이어서 쓸게요.
收到的回覆是空的，請再試一次|The reply came back empty. Try again.|返信が空でした。もう一度お試しください|답이 비어 있어요. 다시 시도하세요
這一輪已經做了 {0} 步，先停下來。要接著做就跟我說「繼續」。|Already {0} steps this round, so I’ll pause. Say “continue” to go on.|今回は {0} ステップ進めたので、いったん止めます。続けるには「続けて」と言ってください。|이번에 {0}단계를 진행해서 잠시 멈출게요. 계속하려면 ‘계속’이라고 하세요.
快速操作|Quick actions|クイック操作|빠른 작업
好，先不處理。|OK, I’ll leave it for now.|分かりました。今はそのままにします。|알겠어요. 지금은 그대로 둘게요.
找到 {n} 筆可能有關的內容：|Found {n} item[s] that may be related:|関係がありそうな内容が {n} 件：|관련 있어 보이는 내용 {n}건:
我現在用的是離線規則，聽得懂的事比較有限。|I’m using offline rules right now, so I only understand some things.|今はオフラインのルールで動いているので、分かることが限られています。|지금은 오프라인 규칙으로 동작해서 알아듣는 게 제한적이에요.
「{0}」沒有開放給 AI|“{0}” isn’t open to AI|「{0}」は AI に許可されていません|‘{0}’은(는) AI에 허용되지 않았어요
還沒有可以用的模型|No model to use yet|使えるモデルがまだありません|아직 쓸 수 있는 모델이 없어요
讀不懂|Couldn’t read it|読み取れません|읽지 못했어요
模型回的格式不對，請再試一次|The model’s answer was in the wrong format. Try again.|モデルの返答の形式が違います。もう一度お試しください|모델이 잘못된 형식으로 답했어요. 다시 시도하세요
管家|Butler|執事|집사
什麼都能問，會自己找工具|Ask anything. Finds the right tool itself.|なんでも聞ける、ツールは自動で選ぶ|무엇이든 물어보세요. 도구는 알아서 찾아요
芝芝秘書|Chizu the secretary|Chizu 秘書|Chizu 비서
行程與待辦|Calendar & tasks|予定とタスク|일정과 할 일
排日程、拆待辦、整理會議|Plan the day, break down tasks, tidy up meetings|予定を組む、タスクを分ける、会議を整理|일정 짜기, 할 일 나누기, 회의 정리
把事情丟給我，我來排進你的日子裡。|Hand it to me and I’ll fit it into your days.|任せてください。予定に組み込みます。|저에게 맡기면 일정에 넣어 드릴게요.
明天哪裡有空兩小時|Where do I have two free hours tomorrow|明日、2 時間空いているのはいつ？|내일 두 시간 비는 때는?
把這份會議紀錄變成待辦|Turn these meeting notes into tasks|この議事録をタスクにして|이 회의록을 할 일로 만들어 줘
下週太滿了，幫我重排|Next week is too full, rearrange it|来週は詰めすぎ、組み直して|다음 주가 너무 빡빡해, 다시 짜 줘
芝芝老師|Chizu the teacher|Chizu 先生|Chizu 선생님
講解、出題、安排複習|Explain, quiz, plan reviews|解説、出題、復習計画|설명, 출제, 복습 계획
今天想弄懂什麼？先跟我說你卡在哪裡。|What do you want to understand today? Tell me where you’re stuck.|今日は何を理解したい？ どこでつまずいたか教えてください。|오늘 무엇을 알고 싶나요? 어디서 막혔는지 알려 주세요.
用三個例句教我 てしまう|Teach me てしまう with three examples|例文 3 つで「てしまう」を教えて|예문 세 개로 てしまう 알려 줘
考我這篇筆記|Quiz me on this note|このノートから出題して|이 노트로 문제 내 줘
離考試 30 天怎麼排|The exam is in 30 days. How should I plan?|試験まで 30 日、どう計画する？|시험까지 30일, 어떻게 짤까?
芝芝研究員|Chizu the researcher|Chizu 研究員|Chizu 연구원
研究|Research|リサーチ|연구
找資料、比對說法、標來源|Find sources, compare claims, cite|資料探し、比較、出典|자료 찾기, 주장 비교, 출처 표시
給我一個題目，我把找得到的說法和出處排給你看。|Give me a topic and I’ll line up what I can find, with sources.|テーマをください。見つかった説と出典を並べます。|주제를 주면 찾은 내용과 출처를 정리해 드려요.
整理這幾篇的共同結論|What do these notes agree on|これらの共通する結論をまとめて|이 글들의 공통 결론 정리해 줘
哪些說法互相矛盾|Which claims contradict each other|矛盾している説はどれ？|서로 어긋나는 주장은?
把引用轉成 APA|Turn the citations into APA|引用を APA に直して|인용을 APA로 바꿔 줘
芝芝設計師|Chizu the designer|Chizu デザイナー|Chizu 디자이너
設計|Design|デザイン|디자인
排版、配色、分鏡、參考圖|Layout, color, storyboards, references|レイアウト、配色、絵コンテ、参考画像|레이아웃, 배색, 콘티, 참고 이미지
給誰看、放在哪裡？說一點，我就能開始配色和排版。|Who’s it for, and where will it go? Tell me a little and I’ll start on color and layout.|だれに、どこで見せますか？ 少し教えてもらえれば、配色とレイアウトを始めます。|누구에게 보여 주고 어디에 두나요? 조금만 알려 주면 배색과 배치를 시작할게요.
幫這張參考圖抽色卡|Pull a palette from this image|この画像から配色を抜き出して|이 이미지에서 색을 뽑아 줘
這頁版面怎麼改會更清楚|How can this page be clearer|このページをもっと見やすくするには？|이 페이지를 더 보기 좋게 하려면?
把想法排成情緒板|Turn my ideas into a reference board|アイデアをムードボードにして|아이디어를 레퍼런스 보드로 만들어 줘
芝芝工程師|Chizu the engineer|Chizu エンジニア|Chizu 엔지니어
開發|Development|開発|개발
讀程式、找錯、做小 App|Read code, find bugs, make small apps|コードを読む、バグを探す、小さなアプリを作る|코드 읽기, 버그 찾기, 작은 앱 만들기
貼上程式碼或錯誤訊息，先說你預期會發生什麼。|Paste the code or error, and tell me what you expected.|コードかエラーを貼って、どうなるはずだったか教えてください。|코드나 오류를 붙여 넣고, 원래 어떻게 돼야 하는지 알려 주세요.
幫我做一個追番的 App|Make me an app to track shows|アニメを追うアプリを作って|애니 챙겨 보는 앱 만들어 줘
這段程式碼哪裡有問題|What’s wrong with this code|このコードのどこがおかしい？|이 코드 어디가 문제야?
把這個流程自動化|Automate this process|この流れを自動化して|이 과정을 자동화해 줘
芝芝編輯|Chizu the editor|Chizu 編集者|Chizu 편집자
寫作|Writing|文章|글쓰기
改寫、校對、續寫、統整|Rewrite, proofread, continue, combine|書き直し、校正、続き、まとめ|고쳐 쓰기, 교정, 이어 쓰기, 정리
把稿子貼上來。想改得更順、更短，還是換一種口氣？|Paste your draft. Smoother, shorter, or a different tone?|原稿を貼ってください。読みやすく、短く、それとも別の口調に？|원고를 붙여 넣으세요. 매끄럽게, 짧게, 아니면 다른 말투로?
把這段改得更口語|Make this sound more casual|もっと話し言葉にして|더 구어체로 바꿔 줘
挑出錯字和不順的地方|Find typos and rough spots|誤字とぎこちない所を探して|오타와 어색한 곳 찾아 줘
幫這篇想五個標題|Five title ideas for this|タイトル案を 5 つ考えて|제목 다섯 개 생각해 줘
芝芝分析師|Chizu the analyst|Chizu アナリスト|Chizu 분석가
數據|Data|データ|데이터
看表格、算數字、找趨勢|Read tables, do the math, spot trends|表を読む、計算、傾向を探す|표 보기, 계산, 추세 찾기
要看哪一份數字？我先說結論，再給你算法。|Which numbers? I’ll give the answer first, then how I got it.|どの数字を見ますか？ 結論から、次に計算方法を伝えます。|어떤 숫자를 볼까요? 결론부터 말하고 계산법을 알려 드려요.
這個月花最多的是什麼|What did I spend most on this month|今月いちばん使ったのは？|이번 달 가장 많이 쓴 건?
我最近的時間都用在哪|Where did my time go lately|最近の時間の使い道は？|요즘 시간을 어디에 썼지?
這張表有沒有異常值|Any odd values in this table|この表に異常値はある？|이 표에 이상한 값이 있어?
芝芝執行助手|Chizu the doer|Chizu 実行アシスタント|Chizu 실행 어시스턴트
照步驟把事情做完|Works through the steps to finish|手順どおりにやりきる|순서대로 끝까지 처리
說出你要的結果，我一步一步做，遇到要刪除或寄出的會先問你。|Tell me the result you want and I’ll do it step by step, asking before I delete or send anything.|ほしい結果を教えてください。順番に進め、削除や送信の前には確認します。|원하는 결과를 말하면 하나씩 처리하고, 지우거나 보내기 전에 먼저 물어봐요.
把收件箱清空|Clear out the inbox|受信箱を空にして|수신함 비워 줘
幫這批筆記加標籤|Tag these notes|これらのノートにタグをつけて|이 노트들에 태그 붙여 줘
備份今天改過的東西|Back up what changed today|今日変えたものをバックアップ|오늘 바뀐 것 백업해 줘
溫和|Gentle|やさしい|다정하게
俐落|Crisp|てきぱき|간결하게
精簡|Concise|簡潔|짧게
問了才說|Only when asked|聞かれたときだけ|물어볼 때만
日期與星期|Date and weekday|日付と曜日|날짜와 요일
幾點幾分|Time|時刻|몇 시 몇 분
我的名字|My name|わたしの名前|내 이름
餘溫帳號的名字|Name on the Warmth account|餘温アカウントの名前|Warmth 계정 이름
你|You|あなた|나
關於我|About me|わたしについて|나에 대해
芝芝設定裡的自我介紹|The intro in Chizu settings|Chizu の設定にある自己紹介|Chizu 설정의 자기소개
官方芝芝 AI|Official Chizu AI|公式 Chizu AI|공식 Chizu AI
用餘溫帳號登入就能用，不用自己準備金鑰；依餘溫的額度與虹幣計算|Just sign in with your Warmth account. No key needed. Uses your Warmth limits and rainbow coins.|餘温アカウントでログインするだけ、キーは不要。餘温の上限と虹コインで計算します|Warmth 계정으로 로그인하면 돼요. 키는 필요 없어요. Warmth 한도와 무지개 코인으로 계산해요
OpenAI 相容服務|OpenAI-compatible service|OpenAI 互換サービス|OpenAI 호환 서비스
任何提供 /chat/completions 的服務|Any service with /chat/completions|/chat/completions を提供するサービス|/chat/completions를 제공하는 서비스
用你自己的金鑰直接連線|Connect directly with your own key|自分のキーで直接接続|내 키로 직접 연결
用 Google 的 OpenAI 相容網址|Uses Google’s OpenAI-compatible address|Google の OpenAI 互換 URL を使用|Google의 OpenAI 호환 주소 사용
用你自己的金鑰|Your own key|自分のキー|내 키
一把金鑰接很多家模型|One key for many models|1 つのキーで多くのモデル|키 하나로 여러 모델
Ollama（本機）|Ollama (on device)|Ollama（ローカル）|Ollama(로컬)
不離開這台電腦；要先設定 OLLAMA_ORIGINS|Never leaves this computer. Set OLLAMA_ORIGINS first.|このパソコンから出ません。先に OLLAMA_ORIGINS を設定|이 컴퓨터를 벗어나지 않아요. 먼저 OLLAMA_ORIGINS를 설정하세요
LM Studio（本機）|LM Studio (on device)|LM Studio（ローカル）|LM Studio(로컬)
不離開這台電腦；要先打開 CORS|Never leaves this computer. Turn on CORS first.|このパソコンから出ません。先に CORS をオンに|이 컴퓨터를 벗어나지 않아요. 먼저 CORS를 켜세요
登入過期了，重新登入餘溫帳號就好|Your sign-in expired. Sign in to Warmth again.|ログインの期限切れです。餘温に再ログインしてください|로그인이 만료됐어요. Warmth에 다시 로그인하세요
{0} 說金鑰不對或沒有權限|{0} says the key is wrong or lacks permission|{0} によると、キーが違うか権限がありません|{0}: 키가 틀렸거나 권한이 없어요
這個月的免費額度用完了|This month’s free limit is used up|今月の無料枠を使い切りました|이번 달 무료 한도를 다 썼어요
{0} 找不到這個模型或網址，請到模型中心檢查|{0} can’t find this model or address. Check it in the model center.|{0} にこのモデルか URL が見つかりません。モデルセンターで確認してください|{0}에서 이 모델이나 주소를 찾지 못했어요. 모델 센터에서 확인하세요
太頻繁了，休息一下再試|Too many requests. Take a short break and try again.|回数が多すぎます。少し待ってからもう一度|요청이 너무 잦아요. 잠시 쉬었다 다시 하세요
{0} 暫時不穩定（{1}），等一下再試|{0} is unstable right now ({1}). Try again shortly.|{0} が不安定です（{1}）。少し待ってもう一度|{0}이(가) 잠시 불안정해요({1}). 조금 뒤 다시 하세요
{0} 回報：{1}|{0} reported: {1}|{0} からの報告：{1}|{0} 응답: {1}
連不到 {0}，確認它有在執行、也允許這個網站連線|Can’t reach {0}. Check that it’s running and allows this site to connect.|{0} に接続できません。起動中か、このサイトからの接続が許可されているか確認してください|{0}에 연결할 수 없어요. 실행 중인지, 이 사이트의 연결을 허용하는지 확인하세요
連不到 {0}。可能是網路斷線，或這個服務不允許網頁直接連線|Can’t reach {0}. You may be offline, or the service doesn’t allow direct connections from web pages.|{0} に接続できません。オフラインか、ウェブページからの直接接続が許可されていない可能性があります|{0}에 연결할 수 없어요. 인터넷이 끊겼거나, 웹페이지의 직접 연결을 허용하지 않는 서비스일 수 있어요
回覆中斷了|The reply was cut off|返信が途切れました|답이 끊겼어요
（圖片）|(image)|（画像）|(이미지)
這個請求被模型的安全規則擋下來了，換個說法或換個模型試試|The model’s safety rules blocked this request. Try different wording or another model.|モデルの安全ルールで止められました。言い方かモデルを変えてみてください|모델의 안전 규칙에 막혔어요. 다르게 말하거나 다른 모델을 써 보세요
收進 {n} 個素材|Save {n} asset[s]|素材 {n} 個を保存|소재 {n}개 담기
收進來了|Saved|保存しました|담았어요
收進顏色|Save color|色を保存|색 담기
寫成 #FFD46A 這樣|Write it like #FFD46A|#FFD46A のように書く|#FFD46A처럼 쓰기
收進連結|Save link|リンクを保存|링크 담기
貼上完整的網址|Paste the full address|URL 全体を貼り付け|전체 주소를 붙여 넣기
已複製 {0}|{0} copied|{0} をコピーしました|{0} 복사함
放上去了|Added to the board|ボードに置きました|보드에 올렸어요
新的參考板|New reference board|新しいリファレンスボード|새 레퍼런스 보드
複製色碼|Copy color code|カラーコードをコピー|색 코드 복사
打開網頁|Open web page|ウェブページを開く|웹페이지 열기
丟掉素材|Discard asset|素材を捨てる|소재 버리기
改素材|Edit asset|素材を編集|소재 수정
放到參考板|Put on a board|リファレンスボードに置く|레퍼런스 보드에 올리기
素材|Assets|素材|소재
複製 {0}|Copy {0}|{0} をコピー|{0} 복사
存下來|Save|保存する|저장하기
放到哪一塊|Which board|どのボードに置くか|어느 보드에 올릴지
找素材|Find assets|素材を探す|소재 찾기
收進素材|Save an asset|素材を保存|소재 담기
常用的圖和顏色收在這裡|Keep the images and colors you use here|よく使う画像と色をここに|자주 쓰는 이미지와 색을 여기에
之後做參考板、寫筆記都拿得到。|Handy later for boards and notes.|ボードやノートですぐ使えます。|나중에 보드나 노트에서 바로 쓸 수 있어요.
沒有符合的素材。|No matching assets.|条件に合う素材はありません。|맞는 소재가 없어요.
還沒有素材|No assets yet|素材はまだありません|아직 소재가 없어요
加圖片|Add image|画像を追加|이미지 추가
放上 {n} 個|Add {n}|{n} 個を置く|{n}개 올리기
放上去|Add to board|ボードに置く|올리기
跟著主題|Follow theme|テーマに合わせる|테마에 맞춤
改參考板|Edit reference board|リファレンスボードを編集|레퍼런스 보드 수정
放進 {n} 張圖|Add {n} image[s]|画像を {n} 枚置く|이미지 {n}장 넣기
放進一張圖|Add an image|画像を 1 枚置く|이미지 한 장 넣기
這張圖的檔案不在這台裝置上|This image’s file isn’t on this device|この画像のファイルはこの端末にありません|이 이미지 파일은 이 기기에 없어요
取出配色|Extract palette|配色を取り出す|배색 뽑기
最近動過的板子|Boards you touched lately|最近さわったボード|최근 만진 보드
最近收的圖和顏色|Images and colors saved lately|最近保存した画像と色|최근 담은 이미지와 색
色塊|Color swatch|色見本|색 조각
特大|Extra large|特大|아주 크게
方形|Square|四角|사각형
星形|Star|星|별
雲朵|Cloud|雲|구름
自由|Free|自由|자유
參考板「{0}」|Reference board “{0}”|リファレンスボード「{0}」|레퍼런스 보드 ‘{0}’
已存成圖片|Saved as an image|画像として保存しました|이미지로 저장했어요
改字的樣子|Change text style|文字の見た目を変更|글자 모양 바꾸기
換一張圖|Swap image|画像を差し替える|이미지 바꾸기
換圖|Swap image|画像を差し替え|이미지 교체
換形狀|Change shape|形を変更|모양 바꾸기
素材裡已經有了|Already in your assets|素材にもうあります|소재에 이미 있어요
存下原圖|Save original|元の画像を保存|원본 저장
匯出選到的|Export selection|選択分を書き出す|선택한 것 내보내기
解除鎖定|Unlock|ロック解除|잠금 풀기
鎖定|Lock|ロック|잠그기
寫字在線上|Write on the line|線の上に文字を書く|선 위에 글 쓰기
取色|Pick colors|色を取る|색 뽑기
裁切|Crop|切り抜き|자르기
變回彩色|Back to color|カラーに戻す|컬러로 되돌리기
變成灰階|Make grayscale|グレースケールにする|흑백으로 만들기
全部整理|Tidy all|全部整える|모두 정리
看回彩色|View in color|カラーで見る|컬러로 보기
用灰階看明暗|Check contrast in grayscale|グレーで明暗を見る|흑백으로 명암 보기
換底色|Change background|背景色を変更|배경색 바꾸기
圖片都收進素材|Save all images to assets|画像を全部素材に保存|이미지를 모두 소재에 담기
匯出成圖片|Export as image|画像として書き出す|이미지로 내보내기
放圖片|Add images|画像を置く|이미지 넣기
從素材挑|Pick from assets|素材から選ぶ|소재에서 고르기
參考板的名稱|Name of the reference board|リファレンスボードの名前|레퍼런스 보드 이름
不裁了|Cancel crop|切り抜きをやめる|자르기 취소
裁好了|Done cropping|切り抜き完了|자르기 완료
把圖拖進來，或直接貼上|Drop images here, or paste|画像をドロップ、または貼り付け|이미지를 끌어오거나 붙여 넣으세요
等高排列|Even height|高さをそろえる|높이 맞춤
瀑布排列|Masonry|段組み|폭포식 배열
排成格子|Grid|グリッド|격자
全部複製|Copy all|全部コピー|모두 복사
放在旁邊|Put beside it|横に置く|옆에 두기
色碼都複製了|All color codes copied|カラーコードを全部コピーしました|색 코드를 모두 복사했어요
收進 {n} 個顏色|{n} color[s] saved|{n} 色を保存しました|색 {n}개를 담았어요
沒有叫「{0}」的參考板|No reference board called “{0}”|「{0}」というリファレンスボードはありません|‘{0}’ 레퍼런스 보드가 없어요
要說是哪一塊參考板|Say which reference board|どのリファレンスボードか教えてください|어떤 레퍼런스 보드인지 말해 주세요
開好了參考板{0}|Reference board {0} is ready|リファレンスボード{0}を作りました|레퍼런스 보드 {0}을(를) 만들었어요
看參考板|See reference boards|リファレンスボードを見る|레퍼런스 보드 보기
還沒有參考板|No reference boards yet|リファレンスボードはまだありません|아직 레퍼런스 보드가 없어요
在「{0}」放上 {1}|Add {1} to “{0}”|「{0}」に{1}を置く|‘{0}’에 {1} 올리기
{n} 個顏色|{n} color[s]|{n} 色|색 {n}개
{n} 段文字|{n} text[s]|文字 {n} 件|글 {n}개
{n} 個素材|{n} asset[s]|素材 {n} 個|소재 {n}개
沒有要放的東西|Nothing to add|置くものがありません|올릴 것이 없어요
放了 {0} 個東西到「{1}」|Added {0} things to “{1}”|「{1}」に {0} 個置きました|‘{1}’에 {0}개를 올렸어요
這塊板子上沒有圖片|No images on this board|このボードに画像はありません|이 보드에 이미지가 없어요
「{0}」的配色：{1}|Palette of “{0}”: {1}|「{0}」の配色：{1}|‘{0}’ 배색: {1}
要給色碼（#ffd46a）或完整的網址|Give a color code (#ffd46a) or a full address|カラーコード（#ffd46a）か URL を入力してください|색 코드(#ffd46a)나 전체 주소를 주세요
收進素材了：{0}|Saved to assets: {0}|素材に保存：{0}|소재에 담음: {0}
沒有符合的素材|No matching assets|条件に合う素材はありません|맞는 소재가 없어요
板子|Boards|ボード|보드
{n} 個東西|{n} thing[s]|{n} 個|{n}개
{n} 張圖|{n} image[s]|画像 {n} 枚|이미지 {n}장
把參考圖攤開來看|Spread out your references|参考画像を広げて見る|참고 이미지를 펼쳐 보기
照片、截圖、配色放在同一塊，旁邊寫想法。|Photos, screenshots, and colors in one place, with notes beside them.|写真、スクショ、配色を 1 か所に。横にメモも。|사진, 스크린샷, 색을 한곳에. 옆에 메모도.
空白的板子|Blank board|空のボード|빈 보드
挑幾張圖|Pick some images|画像を選ぶ|이미지 고르기
把參考圖攤在一起看。|Spread your references out together.|参考画像をまとめて広げます。|참고 이미지를 한데 펼쳐 봐요.
最近動過「{0}」|Last touched “{0}”|最近さわった「{0}」|최근 만진 ‘{0}’
常用的圖和顏色收在這裡。|The images and colors you use often live here.|よく使う画像と色はここに。|자주 쓰는 이미지와 색은 여기에.
早餐|Breakfast|朝食|아침
午餐|Lunch|昼食|점심
點心|Snack|おやつ|간식
晚餐|Dinner|夕食|저녁
宵夜|Late-night snack|夜食|야식
外食|Eating out|外食|외식
外送|Delivery|出前|배달
自己煮|Home-cooked|自炊|집밥
加 {n} 個想吃的|Add {n} dish[es]|食べたいもの {n} 個を追加|먹고 싶은 것 {n}개 추가
加「{0}」|Add “{0}”|「{0}」を追加|‘{0}’ 추가
吃了「{0}」|Had “{0}”|「{0}」を食べた|‘{0}’ 먹음
拿掉這一次|Remove this time|この回を消す|이번 기록 지우기
蛋餅|Egg crepe|ダンビン|단빙
燒餅油條|Sesame flatbread & fried dough|シャオビンと油条|사오빙과 유탸오
三明治|Sandwich|サンドイッチ|샌드위치
鹹豆漿|Savory soy milk|シェントウジャン|셴더우장
蘿蔔糕|Turnip cake|大根もち|무떡
麵|Noodles|麺|면
牛肉麵|Beef noodle soup|牛肉麺|우육면
乾麵|Dry noodles|汁なし麺|비빔면
拉麵|Ramen|ラーメン|라멘
義大利麵|Pasta|パスタ|파스타
炒麵|Fried noodles|焼きそば|볶음면
米粉湯|Rice noodle soup|ビーフンスープ|쌀국수탕
河粉|Pho|フォー|쌀국수
烏龍麵|Udon|うどん|우동
飯|Rice|ご飯もの|밥
滷肉飯|Braised pork rice|ルーローハン|루러우판
雞肉飯|Chicken rice|鶏肉飯|닭고기덮밥
便當|Bento|弁当|도시락
咖哩飯|Curry rice|カレーライス|카레라이스
壽司|Sushi|寿司|초밥
丼飯|Rice bowl|丼もの|덮밥
炒飯|Fried rice|チャーハン|볶음밥
石鍋拌飯|Bibimbap|石焼ビビンバ|돌솥비빔밥
湯湯水水|Soupy things|汁もの|국물 요리
水餃|Dumplings|水餃子|물만두
火鍋|Hot pot|火鍋|훠궈
粥|Congee|おかゆ|죽
鍋燒意麵|Hot pot noodles|鍋焼き意麺|전골 국수
麻辣燙|Malatang|マーラータン|마라탕
餛飩湯|Wonton soup|ワンタンスープ|완탕
快一點|Something quick|さっと食べる|간단히
漢堡|Burger|ハンバーガー|햄버거
披薩|Pizza|ピザ|피자
炸雞|Fried chicken|フライドチキン|치킨
滷味|Braised snacks|ルーウェイ|루웨이
關東煮|Oden|おでん|어묵탕
沙拉|Salad|サラダ|샐러드
豆花|Tofu pudding|トウファ|두부 푸딩
刨冰|Shaved ice|かき氷|빙수
雞蛋糕|Mini egg cakes|ベビーカステラ|계란빵
珍珠奶茶|Bubble tea|タピオカミルクティー|버블티
水果|Fruit|果物|과일
吃什麼|What to eat|何食べる？|뭐 먹지
從自己的清單幫忙選一餐|Pick a meal from your own list|自分のリストから一食を選ぶ|내 목록에서 한 끼 골라 주기
想吃的|Want to eat|食べたいもの|먹고 싶은 것
幫忙想一個|Pick one for me|1 つ選んでもらう|하나 골라 주기
哪一餐|Which meal|どの食事|어느 끼니
怎麼吃|How|食べ方|어떻게 먹을지
清單裡沒有「{0}」|“{0}” isn’t on the list|リストに「{0}」はありません|목록에 ‘{0}’이(가) 없어요
幫忙選吃什麼|Help pick a meal|何を食べるか選ぶ|뭐 먹을지 고르기
清單還是空的，先放幾個想吃的|The list is empty. Add a few dishes first.|リストは空です。先に食べたいものを入れましょう|목록이 비어 있어요. 먼저 몇 개 넣어 보세요
沒有符合條件的，放寬一點試試|Nothing matches. Loosen the filters a little.|条件に合うものがありません。少しゆるめてみましょう|맞는 게 없어요. 조건을 조금 풀어 보세요
{0}吃{1}|{0}: {1}|{0}は{1}|{0}: {1}
加想吃的|Add a dish|食べたいものを追加|먹고 싶은 것 추가
加了{0}|Added {0}|{0}を追加しました|{0} 추가함
清單裡都已經有了|They’re all on the list already|全部リストにあります|이미 모두 목록에 있어요
記吃了什麼|Log what I ate|食べたものを記録|먹은 것 기록
記下吃了「{0}」|Log having “{0}”|「{0}」を食べたと記録|‘{0}’ 먹은 것 기록
記好了：{0}|Logged: {0}|記録しました：{0}|기록함: {0}
看想吃的|See the list|リストを見る|목록 보기
清單還是空的|The list is empty|リストは空です|목록이 비어 있어요
還沒吃過|Never had it|まだ食べていない|아직 안 먹음
今天吃過|Had it today|今日食べた|오늘 먹음
昨天吃過|Had it yesterday|昨日食べた|어제 먹음
{n} 天前吃過|{n} day[s] ago|{n} 日前に食べた|{n}일 전에 먹음
記一筆帳|Log the cost|支出も記録|지출도 기록
從常見的挑|Pick from common dishes|よくあるものから選ぶ|흔한 것에서 고르기
兩個選一個|This or that|2 つから 1 つ|둘 중 하나
先放幾個想吃的|Add a few dishes first|先に食べたいものを入れる|먼저 먹고 싶은 것을 넣으세요
放好之後，猶豫的時候幫你選一個。|Then Chizu picks one when you can’t decide.|迷ったときに 1 つ選びます。|고민될 때 하나 골라 드려요.
不要重複|No repeats|くり返さない|반복 안 함
{0}吃什麼？|What’s for {0}?|{0}は何にする？|{0} 뭐 먹지?
沒有符合的，換個條件試試|Nothing matches. Try other filters.|合うものがありません。条件を変えてみましょう|맞는 게 없어요. 조건을 바꿔 보세요
最近都吃過了，從全部 {0} 個裡選|You’ve had them all lately, so picking from all {0}|最近全部食べたので、全 {0} 個から選びます|최근에 다 먹어서 전체 {0}개에서 골라요
沒有標{0}的，從 {1} 個裡選|None marked for {0}, so picking from {1}|{0}のものがないので、{1} 個から選びます|{0}(으)로 표시된 게 없어 {1}개에서 골라요
從 {0} 個裡選一個|Pick one of {0}|{0} 個から 1 つ選ぶ|{0}개 중 하나 고르기
就吃這個|This one it is|これに決めた|이걸로 할래요
幫我選|Pick for me|選んで|골라 줘
怎麼吃都可以|Any way is fine|食べ方はなんでも|어떻게든 좋아요
不限預算|Any budget|予算なし|예산 상관없음
\${0} 以內|Under \${0}|\${0} 以内|\${0} 이내
可以重複|Repeats are fine|くり返し OK|반복 괜찮음
{n} 天內不重複|No repeats within {n} day[s]|{n} 日以内はくり返さない|{n}일 안에는 반복 안 함
清單裡已經有了|Already on the list|リストにもうあります|이미 목록에 있어요
牛肉麵 120 午餐|Beef noodles 120 lunch|牛肉麺 120 昼食|우육면 120 점심
加一個想吃的|Add a dish|食べたいものを追加|먹고 싶은 것 추가
{0}吃這個|Have this for {0}|{0}はこれにする|{0}은(는) 이걸로
可以選了|Can be picked again|選ばれるようにする|다시 고를 수 있게
先不要選它|Don’t pick it for now|しばらく選ばない|당분간 고르지 않기
改清單|Edit list|リストを編集|목록 수정
丟掉「{0}」|Remove “{0}”|「{0}」を捨てる|‘{0}’ 버리기
先不選|Paused|お休み中|쉬는 중
改想吃的|Edit dish|食べたいものを編集|먹고 싶은 것 수정
都不選就是都可以|None selected means any|選ばなければどれでも|안 고르면 아무거나
大概多少錢|About how much|だいたいの値段|대략 얼마
喜歡的程度|How much I like it|好きな度合い|좋아하는 정도
店名、要加什麼、公休日|Shop, extras, days closed|店名、トッピング、定休日|가게 이름, 추가 메뉴, 휴무일
都可以|Any|なんでも|아무거나
{n} 顆星|{n} star[s]|星 {n} つ|별 {n}개
吃過|Had it|食べた|먹음
最近吃的|Eaten lately|最近食べたもの|최근 먹은 것
加了 {n} 個|{n} added|{n} 個追加しました|{n}개 추가함
加入 {n} 個|Add {n}|{n} 個を追加|{n}개 추가
符合條件的不到兩個，換個條件試試。|Fewer than two match. Try other filters.|条件に合うものが 2 つありません。条件を変えてみましょう。|맞는 게 두 개가 안 돼요. 조건을 바꿔 보세요.
再想想|Think again|もう一度考える|다시 생각하기
放幾個想吃的，猶豫時幫你選。|Add some dishes and Chizu picks when you can’t decide.|食べたいものを入れておくと、迷ったときに選びます。|먹고 싶은 것을 넣어 두면 고민될 때 골라 드려요.
{n} 個想吃的|{n} dish[es]|食べたいもの {n} 個|먹고 싶은 것 {n}개
還沒有想吃的|No dishes yet|まだ食べたいものがありません|아직 먹고 싶은 것이 없어요
我的空間|My spaces|マイスペース|내 공간
學習、創作、生活各一間，一鍵切換|A room each for study, making, and life. Switch with one tap.|学習、創作、くらしの部屋をワンタップで切り替え|공부, 창작, 생활 방을 한 번에 전환
房間裡有什麼|What’s in the room|部屋の中身|방에 있는 것
沒有「{0}」這間房。有的是：{1}|No room called “{0}”. You have: {1}|「{0}」という部屋はありません。あるのは：{1}|‘{0}’ 방이 없어요. 있는 방: {1}
還沒有房間，先開一間|No rooms yet. Make one first.|まだ部屋がありません。先に 1 つ作りましょう|아직 방이 없어요. 먼저 하나 만드세요
進房間|Enter room|部屋に入る|방에 들어가기
進到{0}了|You’re in {0}|{0}に入りました|{0}에 들어왔어요
現在不在任何一間房裡|Not in any room|今はどの部屋にもいません|지금은 어느 방에도 없어요
開好「{0}」了|“{0}” is ready|「{0}」を作りました|‘{0}’을(를) 만들었어요
沒有可以放進房間的內容|Nothing to put in the room|部屋に入れる内容がありません|방에 넣을 내용이 없어요
{0} 樣放進{1}了|{0} put into {1}|{0} 個を{1}に入れました|{0}개를 {1}에 넣었어요
看房間裡的東西|See what’s in a room|部屋の中身を見る|방 안의 것 보기
還沒有房間|No rooms yet|部屋はまだありません|아직 방이 없어요
{0}裡有：\\n{1}|In {0}:\\n{1}|{0}の中身：\\n{1}|{0}에 있는 것:\\n{1}
{0}還是空的|{0} is empty|{0}はまだ空です|{0}은(는) 아직 비어 있어요
奶油黃|Cream yellow|クリームイエロー|크림 노랑
莓果粉|Berry pink|ベリーピンク|베리 핑크
湖水藍|Lake blue|みずうみブルー|호수 파랑
芋頭紫|Taro purple|タロパープル|타로 보라
隨手貼|Loose notes|とりあえず貼る|아무 데나 붙이기
空白便利貼|Blank sticky note|空の付箋|빈 스티커 메모
貼一張便利貼|Add a sticky note|付箋を貼る|스티커 메모 붙이기
改便利貼|Edit sticky note|付箋を編集|스티커 메모 수정
撕掉 {n} 張便利貼|Tear off {n} sticky note[s]|付箋 {n} 枚をはがす|스티커 메모 {n}장 떼기
撕掉便利貼|Tear off sticky note|付箋をはがす|스티커 메모 떼기
排便利貼|Arrange sticky notes|付箋を並べる|스티커 메모 정렬
換一面牆|Switch wall|別の壁に替える|다른 벽으로
這張還是空白的|This one is blank|これはまだ白紙です|이건 아직 비어 있어요
便利貼變成{0}|Sticky note turned into {0}|付箋を{0}にしました|스티커 메모을 {0}(으)로 바꿨어요
變成別的東西|Turn into something else|別のものにする|다른 것으로 바꾸기
新增一面牆|Add a wall|壁を追加|벽 추가
拿掉一面牆|Remove a wall|壁を外す|벽 빼기
擺放便利貼|Arrange sticky notes|付箋の並べ方|스티커 메모 배치
撕掉|Tear off|はがす|떼기
再來一張|One more|もう 1 枚|한 장 더
撕掉 {n} 張|Tear off {n}|{n} 枚をはがす|{n}장 떼기
撕掉了|Torn off|はがしました|떼었어요
貼一張|Add one|1 枚貼る|한 장 붙이기
全部排整齊|Tidy all|全部きれいに並べる|모두 가지런히
貼上便利貼|Paste sticky notes|付箋を貼り付け|스티커 메모 붙여 넣기
點兩下空白處貼一張|Double-tap empty space to add one|空いている所を 2 回タップで貼る|빈 곳을 두 번 누르면 붙어요
隨手貼、分堆，也能變成待辦|Stick, sort, or turn into tasks|貼って、分けて、タスクにもできる|붙이고, 나누고, 할 일로도
依主題分堆|Sort by topic|テーマごとに分ける|주제별로 나누기
貼便利貼|Add sticky note|付箋を貼る|스티커 메모 붙이기
貼上去|Stick it|貼る|붙이기
想到什麼先貼著|Stick it here for now|思いついたらまず貼る|생각나면 일단 붙이기
最前面的幾張|The top few|手前の数枚|맨 앞 몇 장
便利貼上的日子到了|When a sticky note’s day comes|付箋の日付が来たとき|스티커 메모 날짜가 되면
便利貼分堆|Sort sticky notes|付箋を分ける|스티커 메모 나누기
芝芝在分類|Chizu is sorting|Chizu が仕分け中|Chizu가 분류하는 중
{0}，點一張可以換到別堆。|{0}. Tap a note to move it.|{0}、タップで別の山に移せます。|{0}, 한 장을 누르면 다른 묶음으로 옮겨요.
由你接的模型分類|Sorted by the model you connected|接続したモデルで分類|연결한 모델로 분류
依共同的字詞分類|Sorted by shared words|共通の言葉で分類|공통된 말로 분류
第 {0} 堆的名稱|Name of pile {0}|{0} つ目の山の名前|{0}번째 묶음 이름
放到哪一堆|Which pile|どの山に入れるか|어느 묶음에 넣을지
分成 {n} 堆|Sorted into {n} pile[s]|{n} つの山に分けました|{n}묶음으로 나눔
沒有寫著「{0}」的便利貼|No sticky note says “{0}”|「{0}」と書いた付箋はありません|‘{0}’이(가) 적힌 스티커 메모이 없어요
要說是哪一張|Say which one|どの付箋か教えてください|어느 것인지 말해 주세요
{n} 張|{n} note[s]|{n} 枚|{n}장
沒有要寫的內容|Nothing to write|書く内容がありません|쓸 내용이 없어요
貼 {n} 張便利貼|Add {n} sticky note[s]|付箋を {n} 枚貼る|스티커 메모 {n}장 붙이기
貼了 {n} 張便利貼|{n} sticky note[s] added|付箋を {n} 枚貼りました|스티커 메모 {n}장을 붙였어요
貼好了：「{0}」|Added: “{0}”|貼りました：「{0}」|붙임: ‘{0}’
看便利貼|See sticky notes|付箋を見る|스티커 메모 보기
沒有叫「{0}」的牆|No wall called “{0}”|「{0}」という壁はありません|‘{0}’ 벽이 없어요
沒有便利貼|No sticky notes|付箋はありません|스티커 메모 없음
要改什麼？|What should change?|何を変えますか？|무엇을 바꿀까요?
改好了「{0}」|“{0}” updated|「{0}」を変更しました|‘{0}’을(를) 고쳤어요
「{0}」變成{1}|“{0}” turned into {1}|「{0}」を{1}にしました|‘{0}’을(를) {1}(으)로 바꿨어요
變好了|Done|できました|됐어요
便利貼不夠分堆|Not enough notes to sort|分けるには付箋が足りません|나눌 만큼 스티커 메모이 많지 않아요
分成 {0} 堆：{1}|Sorted into {0} piles: {1}|{0} つの山に分けました：{1}|{0}묶음으로 나눔: {1}
撕掉「{0}」|Tear off “{0}”|「{0}」をはがす|‘{0}’ 떼기
排好|Neat|きれいに並べる|가지런히
自由貼|Free|自由に貼る|자유롭게
變成待辦了|Turned into a task|タスクにしました|할 일로 바꿨어요
存成筆記了|Saved as a note|ノートに保存しました|노트로 저장했어요
排進日程|Put in calendar|予定に入れる|일정에 넣기
貼到別面牆|Move to another wall|別の壁に貼る|다른 벽에 붙이기
貼到「{0}」|Moved to “{0}”|「{0}」に貼りました|‘{0}’에 붙였어요
新的一面牆|New wall|新しい壁|새 벽
空白的不留|Blank ones aren’t kept|空のものは残しません|빈 것은 남기지 않아요
寫點什麼|Write something|何か書く|무언가 적기
便利貼的內容|What’s on the note|付箋の内容|스티커 메모 내용
可以勾的一行|A line to check off|チェックできる行|체크할 수 있는 줄
記得的日子|Day to remember|覚えておく日|기억할 날
改日子|Change day|日付を変更|날짜 바꾸기
這一行|This line|この行|이 줄
牆上還沒有便利貼|No sticky notes on the wall|壁にまだ付箋がありません|벽에 아직 스티커 메모이 없어요
想到什麼就貼一張，之後可以變成待辦或筆記。|Stick up any thought. Turn it into a task or note later.|思いついたら貼って、後でタスクやノートに。|생각나면 붙이고 나중에 할 일이나 노트로 바꿔요.
拿掉這面牆|Remove this wall|この壁を外す|이 벽 빼기
便利貼搬到隨手貼|Move its notes to Loose notes|付箋は「とりあえず貼る」へ移す|스티커 메모은 ‘아무 데나 붙이기’로 옮기기
連 {n} 張一起丟掉|Discard with {n} note[s]|{n} 枚も一緒に捨てる|{n}장도 함께 버리기
哪一面牆|Which wall|どの壁|어느 벽
擺法|Arrangement|並べ方|배치
想到什麼就貼一張。|Stick up any thought.|思いついたら 1 枚。|생각나면 한 장.
{0} 張，最前面的是「{1}」|{0} notes, “{1}” on top|{0} 枚、手前は「{1}」|{0}장, 맨 앞은 ‘{1}’
還沒有便利貼|No sticky notes yet|付箋はまだありません|아직 스티커 메모이 없어요
寫週報|Write a weekly report|週報を書く|주간 보고 쓰기
整理這週做了什麼|Sort out what I did this week|今週したことをまとめる|이번 주 한 일 정리
今天的待辦抄成文字|Copy today’s tasks as text|今日のタスクを文字にする|오늘 할 일을 글로 옮기기
苔蘚|Moss|苔|이끼
雨後的石頭路|A stone path after rain|雨上がりの石だたみ|비 온 뒤 돌길
十四套主題、背景、字體，也能自己配一套|14 themes, backgrounds, and fonts, or make your own|テーマ 14 種、背景、フォント、自分でも作れる|테마 14가지, 배경, 글꼴, 직접 만들기도
自己配一套、匯入匯出|Make your own, import and export|自分で作る、読み込みと書き出し|직접 만들기, 가져오기와 내보내기
圖示、換頁與音效|Icons, page transitions, and sounds|アイコン、ページ切り替え、音|아이콘, 화면 전환, 소리
外觀與佈局|Look & layout|見た目とレイアウト|모양과 배치
輔助使用|Accessibility|アクセシビリティ|접근성
「{0}」風格|“{0}” style|「{0}」スタイル|‘{0}’ 스타일
高對比開|High contrast on|ハイコントラスト：オン|고대비 켜짐
高對比關|High contrast off|ハイコントラスト：オフ|고대비 꺼짐
毛玻璃開|Frosted glass on|すりガラス：オン|반투명 켜짐
毛玻璃關|Frosted glass off|すりガラス：オフ|반투명 꺼짐
方角|Square corners|角を四角に|각진 모서리
標準圓角|Standard corners|標準の角丸|기본 모서리
更圓|Rounder|もっと丸く|더 둥글게
線條圖示|Line icons|線アイコン|선 아이콘
淡彩圖示|Pastel icons|淡色アイコン|파스텔 아이콘
背景不動|Background unchanged|背景はそのまま|배경 그대로
漸層底|Gradient background|グラデーション背景|그라데이션 배경
紙張底|Paper background|紙の背景|종이 배경
「{0}」主題|“{0}” theme|「{0}」テーマ|‘{0}’ 테마
文字 {0}px|Text {0}px|文字 {0}px|글자 {0}px
外觀全部恢復成預設（自己做的主題會留著）|Reset all appearance to default (themes you made stay)|外観をすべて初期化（自作テーマは残ります）|모양을 모두 기본값으로(직접 만든 테마는 남아요)
沒有「{0}」這套主題。可以選：{1}|No theme called “{0}”. Choose from: {1}|「{0}」というテーマはありません。選べるのは：{1}|‘{0}’ 테마가 없어요. 고를 수 있는 것: {1}
要換什麼呢？例如「換成抹茶主題」「開深色」「字大一點」。|What should change? Try “use the matcha theme”, “dark mode on”, or “bigger text”.|何を変えますか？ 例：「抹茶テーマにして」「ダークにして」「文字を大きく」。|무엇을 바꿀까요? 예: ‘말차 테마로’, ‘어둡게’, ‘글자 크게’.
已換成|Switched to|切り替えました：|바꿈:
我需要一個顏色或一種感覺，例如「#8FB8A8」或「海邊的傍晚」。|I need a color or a feeling, like “#8FB8A8” or “evening by the sea”.|色か雰囲気を教えてください。例：「#8FB8A8」「海辺の夕方」。|색이나 느낌이 필요해요. 예: ‘#8FB8A8’, ‘바닷가의 저녁’.
做好「{0}」並換上了{1}|“{0}” made and applied{1}|「{0}」を作って適用しました{1}|‘{0}’을(를) 만들어 적용했어요{1}
（沒有連上模型，用詞找的顏色）|(No model connected, so colors were matched by words)|（モデル未接続のため、言葉から色を選びました）|(모델이 연결되지 않아 말로 색을 찾았어요)
讀不懂這個檔案。要選從主題工坊匯出的 .json。|Couldn’t read this file. Choose a .json exported from the theme workshop.|このファイルを読めません。テーマ工房で書き出した .json を選んでください。|이 파일을 읽지 못했어요. 테마 공방에서 내보낸 .json을 고르세요.
這不是芝芝的外觀檔。|This isn’t a Chizu appearance file.|Chizu の外観ファイルではありません。|Chizu 모양 파일이 아니에요.
匯入的主題|Imported theme|取り込んだテーマ|가져온 테마
紙張|Paper|紙|종이
{n} 個條件|{n} condition[s]|条件 {n} 件|조건 {n}개
{n} 個欄位|{n} field[s]|項目 {n} 件|필드 {n}개
{n} 行|{n} line[s]|{n} 行|{n}줄
・{n} 天|· {n} day[s]|・{n} 日|·{n}일
最近 {n} 天|Last {n} day[s]|この {n} 日間|최근 {n}일
{0}還沒有專注紀錄。|No focus records for {0}.|{0}の集中の記録はまだありません。|{0} 집중 기록이 아직 없어요.
{0}沒有記帳。|Nothing logged for {0}.|{0}の記帳はありません。|{0} 기록이 없어요.
{n} 天內|Within {n} day[s]|{n} 日以内|{n}일 안
還有 {n} 天|{n} day[s] left|あと {n} 日|{n}일 남음
{n} 天內沒有人生日。|No birthdays in the next {n} day[s].|{n} 日以内に誕生日の人はいません。|{n}일 안에 생일인 사람이 없어요.
{n} 天內沒有要扣款的。|Nothing due in the next {n} day[s].|{n} 日以内の引き落としはありません。|{n}일 안에 빠져나갈 돈이 없어요.
直接做|Just do it|そのまま実行|바로 하기
先問|Ask first|先に確認|먼저 묻기
不行|Not allowed|不可|안 됨
外觀、功能開關|Appearance, features|外観、機能のオン・オフ|모양, 기능 켜고 끄기
丟進垃圾桶|Move to trash|ゴミ箱に入れる|휴지통에 넣기
產生分享內容|Create something to share|共有用の内容を作る|공유할 내용 만들기
外部服務與 MCP|External services and MCP|外部サービスと MCP|외부 서비스와 MCP
修改設定|Change settings|設定を変更|설정 바꾸기
單獨設定哪一個|Which one to set|個別に設定するもの|따로 설정할 것
資料權限|Data permissions|データの許可|데이터 권한
付款、寄信、一次動 5 筆以上，一律先問|Paying, sending mail, or changing 5 or more items at once always asks first|支払い、メール送信、5 件以上の一括変更は必ず先に確認|결제, 메일 보내기, 한 번에 5건 이상 바꾸기는 항상 먼저 물어봐요
單獨設定|Individual settings|個別設定|개별 설정
操作紀錄|Activity log|操作の記録|작업 기록
誰讀了、改了什麼，可以復原|Who read or changed what. Can be undone.|だれが何を読み、変えたか。取り消せます|누가 무엇을 읽고 바꿨는지. 되돌릴 수 있어요
改回分類的設定|Back to the group setting|分類の設定に戻す|분류 설정으로 되돌리기
有例外時再加，例如某個工具一律先問|Add only for exceptions, e.g. one tool that always asks|例外があれば追加。例：特定のツールは必ず確認|예외가 있을 때만 추가하세요. 예: 어떤 도구는 항상 먼저 묻기
到了就先停，本機模型不算|Stops when reached. On-device models don’t count.|達したら停止。端末内モデルは数えません|도달하면 멈춰요. 기기 내 모델은 세지 않아요
餘溫額度|Warmth limit|餘温の利用枠|Warmth 한도
還沒有用到 token|No tokens used yet|トークンはまだ使っていません|아직 쓴 토큰이 없어요
最近 14 天，最多一天 {0} 次|Last 14 days, up to {0} a day|この 14 日間、多い日で {0} 回|최근 14일, 하루 최대 {0}회
各個模型|By model|モデルごと|모델별
平均 {0} 秒|{0} s on average|平均 {0} 秒|평균 {0}초
{n} 次|{n} time[s]|{n} 回|{n}회
現在讀不到，等一下再看|Can’t read it right now. Check back shortly.|今は読み込めません。後で確認してください|지금은 읽을 수 없어요. 잠시 뒤 다시 보세요
讀取中|Loading|読み込み中|읽는 중
登入後才看得到額度。|Sign in to see your limit.|ログインすると利用枠が見られます。|로그인하면 한도를 볼 수 있어요.
去登入|Sign in|ログイン|로그인하기
{0}可以做的事|What to do with {0}|{0}でできること|{0}(으)로 할 수 있는 일
開放了，每段對話會先問你|Open now. Each chat asks first.|許可しました。会話ごとに先に確認します|허용했어요. 대화마다 먼저 물어봐요
收回|Revoke|取り消す|거두기
{0}沒有開放給芝芝|{0} isn’t open to Chizu|{0}は Chizu に許可されていません|{0}은(는) Chizu에 허용되지 않았어요
要你同意才會讀，隨時可以收回|Only read when you agree. Revoke any time.|同意したときだけ読みます。いつでも取り消せます|동의해야 읽어요. 언제든 거둘 수 있어요
這次對話可以讀|Can be read in this chat|この会話では読めます|이 대화에서는 읽을 수 있어요
一律允許|Always allow|常に許可|항상 허용
沒有同意|Not allowed|許可しませんでした|허용하지 않았어요
讀取「{0}」？|Read “{0}”?|「{0}」を読みますか？|‘{0}’을(를) 읽을까요?
這次對話|This chat|この会話|이 대화
需要的內容會送到{0}|What’s needed is sent to {0}|必要な内容は{0}に送られます|필요한 내용이 {0}(으)로 전송돼요
內容只在這台裝置上處理|Handled on this device only|この端末だけで処理します|이 기기에서만 처리해요
說一句，芝芝幫你做|Say one line and Chizu does it|ひとこと言えば Chizu がやります|한마디 하면 Chizu가 해 드려요
點芝芝時開{0}|Tapping Chizu opens {0}|Chizu をタップで{0}を開く|Chizu를 누르면 {0} 열기
換成小工具|Switch to tools|ツールに切り替え|도구로 바꾸기
問芝芝，或直接輸入指令……|Ask Chizu, or type a command…|Chizu に質問、またはコマンドを入力…|Chizu에게 묻거나 명령을 입력…
記東西、排時間、找資料、整理筆記。會改到內容的，先給你看。|Jot things down, plan time, find things, tidy notes. You see any change to your content first.|メモ、予定、検索、ノート整理。内容を変えるときは先にお見せします。|메모, 시간 짜기, 자료 찾기, 노트 정리. 내용을 바꾸는 건 먼저 보여 드려요.
開發者|Developer|開発者|개발자
看操作紀錄|See activity log|操作の記録を見る|작업 기록 보기
最近沒有失敗的。|No recent failures.|最近の失敗はありません。|최근 실패가 없어요.
還沒有紀錄。|No records yet.|記録はまだありません。|아직 기록이 없어요.
寫一個外掛|Write a plugin|プラグインを書く|플러그인 만들기
改動|Changes|変更|바뀐 내용
完整資料|Full data|全データ|전체 데이터
Slack 訊息|Slack message|Slack メッセージ|Slack 메시지
Discord 訊息|Discord message|Discord メッセージ|Discord 메시지
網址的寫法不對，要從 https:// 開始。|That address isn’t right. It must start with https://.|URL の書き方が違います。https:// から始めてください。|주소가 잘못됐어요. https://로 시작해야 해요.
只能送到 https 的網址。|Can only send to https addresses.|https の URL にだけ送れます。|https 주소로만 보낼 수 있어요.
要填送去哪個網址。|Enter the address to send to.|送り先の URL を入力してください。|보낼 주소를 입력하세요.
純本機模式開著，沒有送出去|Local-only mode is on, so nothing was sent|ローカル専用モードのため送信していません|로컬 전용 모드라 보내지 않았어요
找不到網址，請重新填一次|Can’t find the address. Enter it again.|URL が見つかりません。もう一度入力してください|주소를 찾지 못했어요. 다시 입력하세요
對方回應 {0}|The other side replied {0}|相手の応答：{0}|상대 응답: {0}
沒有網路|No internet|ネットワークなし|인터넷 없음
送出去了，但對方不讓網頁看到回應|Sent, but the other side doesn’t let web pages see the reply|送信しましたが、相手がウェブページへの応答表示を許可していません|보냈지만 상대가 웹페이지에 응답을 보여 주지 않아요
連不到 {0}|Can’t reach {0}|{0} に接続できません|{0}에 연결할 수 없어요
選{0}|Choose {0}|{0}を選ぶ|{0} 고르기
{n} 天|{n} day[s]|{n} 日|{n}일
{n} 小時|{n} hour[s]|{n} 時間|{n}시간
錯過 {n} 次排程|Missed {n} scheduled run[s]|予定の実行を {n} 回逃しました|예정된 실행 {n}회를 놓쳤어요
正在補做 {n} 次|Catching up on {n} run[s]|{n} 回分を補っています|{n}회를 다시 실행하는 중
這條在做什麼|What does this one do|これは何をするもの？|이건 무엇을 하나요
有哪些自動化|What automations do I have|どんな自動化がある？|어떤 자동화가 있나요
最近的執行|Recent runs|最近の実行|최근 실행
建自動化|Create automation|自動化を作る|자동화 만들기
補跑、並行、通知、紀錄保留|Catch-up, parallel runs, notifications, log retention|補完実行、並行、通知、記録の保存|다시 실행, 동시 실행, 알림, 기록 보관
把今天的行程和待辦整理成一頁，寫進筆記再提醒你|Puts today’s events and tasks on one page, saves it as a note, then reminds you|今日の予定とタスクを 1 ページにまとめ、ノートに書いてお知らせします|오늘 일정과 할 일을 한 장으로 정리해 노트에 쓰고 알려 드려요
讀取今日行程|Read today’s events|今日の予定を読む|오늘 일정 읽기
WebDAV 自動備份|WebDAV auto backup|WebDAV 自動バックアップ|WebDAV 자동 백업
每天晚上把改過的內容備份出去|Backs up what changed every night|毎晩、変更した内容をバックアップします|매일 밤 바뀐 내용을 백업해요
增量備份|Incremental backup|差分バックアップ|증분 백업
告訴我結果|Tell me the result|結果を知らせる|결과 알려 주기
AI 筆記整理|AI note tidying|AI ノート整理|AI 노트 정리
新增筆記之後，挑幾個關鍵字當標籤|Tags new notes with a few keywords|新しいノートにキーワードのタグをつけます|새 노트에 핵심어 태그를 붙여요
影片智能解析|Smart video notes|動画のスマート解析|영상 스마트 분석
匯入影片之後，取出聲音、寫成逐字稿，再整理重點|After importing a video, extracts audio, transcribes it, then sums it up|動画を取り込むと、音声を取り出して文字起こしし、要点をまとめます|영상을 가져오면 소리를 뽑아 글로 옮기고 요점을 정리해요
到期的卡片超過一張，就提醒你複習|Reminds you to review when more than one card is due|期限のカードが 2 枚以上になったらお知らせします|복습할 카드가 한 장을 넘으면 알려 드려요
有要複習的嗎|Anything to review|復習するものはある？|복습할 게 있나요
提醒我複習|Remind me to review|復習をお知らせ|복습 알려 주기
{n} 條|{n} automation[s]|{n} 件|{n}개
模型與金鑰|Models & keys|モデルとキー|모델과 키
製作簡報|Create slides|スライドを作る|슬라이드 만들기
簡報設計|Slide editor|スライドの編集|슬라이드 편집기
製作簡報會先用整理結果。若留白，則用來源內容與補充文字。以 ## 分段。|Slides use the result, or the sources and added text if the result is empty. Start each section with ##.|整理結果が空のときは元の資料と補足を使います。各セクションは ## で区切ります。|정리 결과가 비어 있으면 원본과 추가 텍스트를 사용해요. 각 단락을 ##로 시작하세요.
PDF、DOCX、XLSX、PPTX、CSV、文字、字幕、圖片、錄音與影片。連結讀不到時，可以直接貼上內容。|PDF, DOCX, XLSX, PPTX, CSV, text, subtitles, images, audio and video. If a link fails, paste its contents.|PDF・DOCX・XLSX・PPTX・CSV・テキスト・字幕・画像・録音・動画に対応。開けないリンクは内容を貼り付けてください。|PDF, DOCX, XLSX, PPTX, CSV, 텍스트, 자막, 사진, 녹음, 동영상. 링크를 열 수 없으면 내용을 붙여넣으세요.
簡報段落|Slide sections|セクション|슬라이드 구역
簡報預覽|Preview slides|スライドのプレビュー|슬라이드 미리보기
這段內容較長，已自動分頁。|This section continues on additional slides.|長いセクションを複数ページに分けました。|긴 단락을 여러 슬라이드로 나누었어요.
簡報配色|Slide palette|配色|슬라이드 색상
複製段落|Duplicate section|セクションを複製|구역 복제
刪除段落|Delete section|セクションを削除|구역 삭제
復原段落操作|Undo section change|セクション操作を戻す|구역 변경 취소
投影片標題|Slide title|スライドのタイトル|슬라이드 제목
投影片內容|Slide text|スライドの内容|슬라이드 본문
每行一個重點。|One idea per line.|1 行に 1 項目。|한 줄에 한 가지 내용을 입력하세요.
新增段落|Add section|セクションを追加|구역 추가
套用大綱|Use outline|構成を反映|개요 적용
請先填妥每段標題。|Give each section a title.|各セクションにタイトルを付けてください。|각 구역에 제목을 입력하세요.
離開工作室前請下載簡報，或套用大綱後存成筆記。|Before leaving, download the slides or apply the outline and save it as a note.|閉じる前にスライドをダウンロードするか、構成を反映してノートに保存してください。|나가기 전에 슬라이드를 다운로드하거나 개요를 적용하고 노트로 저장하세요.
日光|Sunlit|陽光|햇살
遠海|Ocean|海|바다
晚霞|Sunset|夕焼け|노을
月夜|Moonlight|月夜|달밤
分欄|Split|段組み|나누기
引言|Quote|引用|인용
準備簡報草稿|Prepare a slide draft|スライドの下書きを作る|슬라이드 초안 만들기
簡報草稿已開啟或逾時，請重新製作。|This draft was opened or expired. Create it again.|開封済みまたは期限切れです。もう一度作成してください。|이미 열었거나 만료된 초안이에요. 다시 만들어 주세요.
每頁可編輯。長表會自動分頁。|Editable slides. Longer tables continue across slides.|全ページを編集できます。長い表は複数ページに分かれます。|모든 슬라이드를 편집할 수 있어요. 긴 표는 자동으로 나눠요.
報表太長，請縮短期間或改用 Excel。|Shorten the date range or use Excel for this long report.|期間を短くするか、Excel で書き出してください。|보고서가 너무 길어요. 기간을 줄이거나 Excel을 선택하세요.
簡報太長，請分段製作。|The deck is too long. Split it into shorter parts.|長いため、分割して作成してください。|슬라이드가 너무 길어요. 나누어 만들어 주세요.
`;
