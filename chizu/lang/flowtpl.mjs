// 繁中|English|日本語|한국어。寫法見 core/lang.mjs 的 addWords
export default `
日常|Daily life|日常|일상
筆記與知識|Notes & knowledge|ノートと知識|노트와 지식
專案與工作|Projects & work|プロジェクトと仕事|프로젝트와 업무
創作與素材|Creation & assets|創作と素材|창작과 소재
備份與整理|Backup & cleanup|バックアップと整理|백업과 정리
網路與服務|Web & services|ネットとサービス|웹과 서비스
通知我|Notify me|通知する|나에게 알림
芝芝 AI 整理|Chizu AI summary|チーズー AI で整理|치즈 AI 정리
天氣地點|Weather place|天気の場所|날씨 지역
WebDAV、S3 或資料夾|WebDAV, S3 or folder|WebDAV・S3・フォルダー|WebDAV, S3 또는 폴더
語音模型|Speech model|音声モデル|음성 모델
圖片模型|Image model|画像モデル|이미지 모델
AI 模型|AI model|AI モデル|AI 모델
記帳紀錄|Expense records|家計簿の記録|가계부 기록
晨間簡報|Morning brief|朝のブリーフィング|아침 브리핑
彙整今日行程與待辦|Today's schedule and tasks in one place|今日の予定とタスクをまとめる|오늘 일정과 할 일 모아 보기
早安，今天的簡報好了|Good morning, your brief is ready|おはようございます。今日のまとめができました|좋은 아침입니다. 오늘 브리핑이 준비됐습니다
{{calendar.count}} 個行程、{{tasks.count}} 件待辦|{{calendar.count}} events, {{tasks.count}} tasks|予定 {{calendar.count}} 件、タスク {{tasks.count}} 件|일정 {{calendar.count}}개, 할 일 {{tasks.count}}개
雨天提醒|Rain reminder|雨の日リマインダー|비 오는 날 알림
僅在降雨時提醒|Only reminds you when it rains|雨の日だけ通知|비 올 때만 알림
執行時間|Run time|実行時刻|실행 시간
降雨門檻（%）|Rain threshold (%)|降水確率の基準（%）|강수 기준(%)
看天氣|Check weather|天気を見る|날씨 확인
會下雨嗎|Will it rain?|雨が降る？|비가 올까요?
今天記得帶傘|Bring an umbrella today|今日は傘を忘れずに|오늘 우산 챙기세요
睡前回顧|Evening review|夜の振り返り|저녁 회고
記錄今日成果與專注時間|Log today's results and focus time|今日の成果と集中時間を記録|오늘 성과와 집중 시간 기록
今天專注多久|Focus time today|今日の集中時間|오늘 집중 시간
習慣做到哪|Habit progress|習慣の進み具合|습관 진행
還沒做完的|Unfinished items|終わっていないもの|못 끝낸 일
{{current_date}} 回顧|{{current_date}} review|{{current_date}} 振り返り|{{current_date}} 회고
回顧|Review|振り返り|회고
今天的回顧記好了|Today's review is saved|今日の振り返りを記録しました|오늘 회고를 기록했습니다
想補一句就點開寫。|Open it to add a line.|開いて一言追加できます。|열어서 한마디 더할 수 있습니다.
習慣提醒|Habit reminder|習慣リマインダー|습관 알림
僅在未打卡時提醒|Only reminds you if unchecked|未記録のときだけ通知|체크하지 않았을 때만 알림
看習慣|Check habits|習慣を見る|습관 확인
還有沒做的嗎|Any left?|残りはある？|남은 것이 있나요?
還有習慣沒打卡|Some habits are unchecked|未記録の習慣があります|체크하지 않은 습관이 있습니다
逾期整理|Overdue cleanup|期限切れの整理|기한 지남 정리
列出逾期待辦並改期|List overdue tasks and reschedule|期限切れを一覧し日程変更|기한 지난 할 일을 모아 날짜 변경
找過期的|Find overdue|期限切れを探す|기한 지난 것 찾기
有過期的嗎|Any overdue?|期限切れはある？|기한 지난 것이 있나요?
要改到今天嗎|Move to today?|今日に変更する？|오늘로 옮길까요?
這些要改到今天嗎？|Move these to today?|これらを今日に変更しますか？|이것들을 오늘로 옮길까요?
每一件|Each one|1件ずつ|하나씩
改到今天|Move to today|今日に変更|오늘로 변경
行程提醒|Event reminder|予定リマインダー|일정 알림
行程開始前通知|Notifies before an event starts|予定の開始前に通知|일정 시작 전 알림
自動標籤|Auto-tag|自動タグ付け|자동 태그
擷取關鍵字作為標籤|Use keywords as tags|キーワードをタグにする|키워드를 태그로 추출
挑關鍵字|Pick keywords|キーワードを選ぶ|키워드 고르기
加上標籤|Add tags|タグを付ける|태그 달기
待辦擷取|Extract tasks|タスクの抽出|할 일 추출
從筆記擷取待辦，確認後新增|Finds tasks in notes, adds after approval|ノートからタスクを抽出、確認後に追加|노트에서 할 일 추출, 확인 후 추가
找出待辦|Find tasks|タスクを探す|할 일 찾기
有找到嗎|Any found?|見つかった？|찾았나요?
看一下對不對|Check the list|内容を確認|맞는지 확인
要加這些待辦嗎？|Add these tasks?|これらのタスクを追加しますか？|이 할 일을 추가할까요?
筆記週報|Weekly notes|ノート週報|노트 주간 요약
彙整本週筆記重點|Highlights of this week's notes|今週のノートの要点|이번 주 노트 핵심
這週的筆記|This week's notes|今週のノート|이번 주 노트
這週有寫嗎|Any this week?|今週は書いた？|이번 주에 썼나요?
{{current_date}} 這週的筆記|Notes for the week of {{current_date}}|{{current_date}} 今週のノート|{{current_date}} 이번 주 노트
週記|Weekly notes|週記|주간 기록
這週的筆記整理好了|This week's notes are ready|今週のノートを整理しました|이번 주 노트를 정리했습니다
一共 {{notes.count}} 則|{{notes.count}} in total|全 {{notes.count}} 件|총 {{notes.count}}개
孤立筆記|Orphan notes|孤立したノート|고립된 노트
每週列出未連結的筆記|Lists unlinked notes weekly|リンクのないノートを毎週一覧|연결 안 된 노트를 매주 정리
找落單的筆記|Find unlinked notes|孤立したノートを探す|연결 안 된 노트 찾기
有落單的嗎|Any unlinked?|孤立はある？|있나요?
有 {{notes.count}} 則筆記還沒連到別的|{{notes.count}} notes aren't linked yet|{{notes.count}} 件のノートが未リンク|노트 {{notes.count}}개가 연결되지 않음
會議筆記|Meeting notes|会議ノート|회의 노트
會議前自動建立筆記|Creates notes before a meeting|会議前にノートを自動作成|회의 전 노트 자동 생성
會議筆記開好了|Meeting note is ready|会議ノートを用意しました|회의 노트를 만들었습니다
單字複習|Vocabulary review|単語の復習|단어 복습
僅在有到期卡片時提醒|Only reminds you when cards are due|期限のカードがあるときだけ通知|복습할 카드가 있을 때만 알림
最少張數|Minimum cards|最少枚数|최소 장수
看今天有幾張|Count today's cards|今日の枚数を見る|오늘 장수 확인
夠多張嗎|Enough cards?|十分ある？|충분한가요?
今天有 {{cards.count}} 張卡片要複習|{{cards.count}} cards to review today|今日は {{cards.count}} 枚を復習|오늘 복습할 카드 {{cards.count}}장
做到哪算到哪。|Do as many as you like.|できるところまでで大丈夫です。|할 수 있는 만큼만 하세요.
自動出題|Auto quiz|自動出題|자동 출제
依課堂筆記產生測驗|Makes a quiz from class notes|授業ノートから小テストを作成|수업 노트로 퀴즈 만들기
出題|Make questions|出題|출제
{{trigger.title}} 自我測驗|{{trigger.title}} self-test|{{trigger.title}} 自己テスト|{{trigger.title}} 자가 테스트
測驗|Quiz|テスト|퀴즈
考試提醒|Exam reminder|試験リマインダー|시험 알림
考前三天提醒未讀內容|Reminds you of unread material three days ahead|試験3日前に未読を通知|시험 3일 전 안 읽은 내용 알림
還有什麼沒做|What's left|残りを確認|남은 것
再三天就是{{trigger.title}}|{{trigger.title}} is in three days|{{trigger.title}}まであと3日|{{trigger.title}}까지 3일
講義摘要|Handout summary|講義資料の要約|강의 자료 요약
讀取 PDF 並整理重點|Reads a PDF and summarizes it|PDF を読み要点を整理|PDF를 읽고 핵심 정리
讀出文字|Read text|文字を読む|텍스트 읽기
整理重點|Summarize|要点を整理|핵심 정리
{{trigger.name}} 重點|{{trigger.name}} highlights|{{trigger.name}} の要点|{{trigger.name}} 핵심
講義|Handout|講義資料|강의 자료
講義整理好了|Handout summarized|講義資料を整理しました|강의 자료를 정리했습니다
學習週報|Weekly study report|学習週報|학습 주간 보고
統計本週專注時間|This week's focus time|今週の集中時間を集計|이번 주 집중 시간 집계
統計這週|Tally the week|今週を集計|이번 주 집계
{{current_date}} 學習週報|{{current_date}} study report|{{current_date}} 学習週報|{{current_date}} 학습 주간 보고
週報|Weekly report|週報|주간 보고
這週專注了 {{focus.minutes}} 分鐘|{{focus.minutes}} min of focus this week|今週は {{focus.minutes}} 分集中|이번 주 {{focus.minutes}}분 집중
專案週報|Weekly project report|プロジェクト週報|프로젝트 주간 보고
彙整進度與下週事項|Progress and next week's plan|進捗と来週の予定をまとめる|진행 상황과 다음 주 계획 정리
花了多少時間|Time spent|かかった時間|사용한 시간
寫成週報|Write the report|週報を書く|주간 보고 작성
看一下週報|Review the report|週報を確認|주간 보고 확인
週報這樣寫可以嗎？|Is this report okay?|この週報でよろしいですか？|이 주간 보고로 괜찮을까요?
專案週報 {{current_date}}|Weekly project report {{current_date}}|プロジェクト週報 {{current_date}}|프로젝트 주간 보고 {{current_date}}
完成日誌|Done log|完了ログ|완료 기록
完成待辦後寫入筆記|Writes completed tasks to a note|完了したタスクをノートに記録|완료한 할 일을 노트에 기록
目標筆記|Target note|書き込み先ノート|대상 노트
記一筆|Log it|記録する|기록하기
到期提醒|Due reminder|期限リマインダー|마감 알림
期限前一天通知|Notifies a day before the due date|期限の前日に通知|마감 하루 전 알림
快到期了：{{trigger.title}}|Due soon: {{trigger.title}}|まもなく期限：{{trigger.title}}|곧 마감: {{trigger.title}}
期限是 {{trigger.task.due}}|Due {{trigger.task.due}}|期限は {{trigger.task.due}}|마감 {{trigger.task.due}}
明日規劃|Plan tomorrow|明日の計画|내일 계획
列出明日空檔與待辦|Lists tomorrow's free time and tasks|明日の空き時間とタスクを一覧|내일 빈 시간과 할 일 나열
明天的空檔|Tomorrow's free time|明日の空き時間|내일 빈 시간
要做的事|Things to do|やること|할 일
排順序|Arrange order|順番を決める|순서 정하기
明天先這樣排|A plan for tomorrow|明日はこの順番で|내일은 이렇게
資料異動|Data changes|データの変更|데이터 변경
資料庫變動時通知|Notifies when a database changes|データベース変更時に通知|데이터베이스 변경 시 알림
都要|All|すべて|모두
資料庫有變動：{{trigger.title}}|Database changed: {{trigger.title}}|データベース変更：{{trigger.title}}|데이터베이스 변경: {{trigger.title}}
影片逐字稿|Video transcript|動画の文字起こし|영상 받아쓰기
轉為文字並整理重點|Transcribe and summarize|文字に変換し要点を整理|글로 변환하고 핵심 정리
寫成逐字稿|Transcribe|文字起こし|받아쓰기
{{trigger.name}} 的重點|Highlights of {{trigger.name}}|{{trigger.name}} の要点|{{trigger.name}}의 핵심
影片整理好了|Video summarized|動画を整理しました|영상을 정리했습니다
自動取色|Auto colors|自動カラー抽出|자동 색 추출
記錄圖片主要顏色|Records an image's main colors|画像の主な色を記録|이미지 주요 색 기록
取出顏色|Pick colors|色を抽出|색 추출
{{trigger.name}} 的顏色|Colors of {{trigger.name}}|{{trigger.name}} の色|{{trigger.name}}의 색
配色|Palette|配色|배색
靈感回顧|Idea review|アイデアの見直し|아이디어 다시 보기
隔天重新檢視靈感|Look at ideas again the next day|翌日にアイデアを見直す|다음 날 아이디어 다시 확인
靈感|Idea|アイデア|아이디어
放一天|Wait a day|1日置く|하루 두기
昨天的靈感：{{trigger.title}}|Yesterday's idea: {{trigger.title}}|昨日のアイデア：{{trigger.title}}|어제의 아이디어: {{trigger.title}}
現在看還喜歡嗎？|Still like it?|今見ても気に入っていますか？|지금 봐도 마음에 드나요?
影片分鏡|Video storyboard|動画の絵コンテ|영상 스토리보드
擷取畫面並儲存|Captures and saves frames|画面を抽出して保存|화면 캡처 후 저장
截畫面|Capture frames|画面を抽出|화면 캡처
截好 {{frames.count}} 張畫面了|{{frames.count}} frames captured|{{frames.count}} 枚を抽出しました|화면 {{frames.count}}장 캡처됨
圖片說明|Image captions|画像の説明|이미지 설명
以 AI 描述圖片內容|AI describes your images|AI が画像を説明|AI가 이미지 설명
每週帳單|Weekly spending|週間の支出|주간 지출
統計本週花費|Totals this week's spending|今週の支出を集計|이번 주 지출 집계
這週花了 {{ledger.total}}|Spent {{ledger.total}} this week|今週の支出は {{ledger.total}}|이번 주 지출 {{ledger.total}}
生日提醒|Birthday reminder|誕生日リマインダー|생일 알림
提前一週通知|Notifies a week ahead|1週間前に通知|일주일 전 알림
提前天數|Days ahead|何日前に|며칠 전
誰快生日了|Whose birthday is near?|誕生日が近い人|생일이 가까운 사람
有人嗎|Anyone?|誰かいる？|있나요?
快到生日的人|Upcoming birthdays|誕生日が近い人|생일이 가까운 사람
訂閱提醒|Subscription reminder|サブスク通知|구독 알림
扣款前通知|Notifies before a charge|請求前に通知|결제 전 알림
快扣款的|Upcoming charges|まもなく請求|곧 결제될 것
有嗎|Any?|ある？|있나요?
快要扣款了|A charge is coming up|まもなく請求があります|곧 결제가 있습니다
喝水提醒|Drink water|水分補給|물 마시기 알림
上班時間定時提醒|Regular reminders during work hours|勤務時間中に定期通知|근무 시간에 정기 알림
每兩小時|Every 2 hours|2時間ごと|2시간마다
每三小時|Every 3 hours|3時間ごと|3시간마다
喝口水吧|Time for some water|水を飲みましょう|물 한 잔 마셔요
到家提醒|Home reminder|帰宅リマインダー|귀가 알림
接近住家時提醒|Notifies near home|自宅付近で通知|집 근처에서 알림
允許使用位置|Allow location|位置情報を許可|위치 사용 허용
住家位置|Home location|自宅の場所|집 위치
提醒內容|Reminder text|通知内容|알림 내용
收衣服、倒垃圾|Laundry, take out the trash|洗濯物、ゴミ出し|빨래 걷기, 쓰레기 버리기
到家了|You're home|帰宅しました|집에 도착
每晚備份|Nightly backup|毎晩のバックアップ|매일 밤 백업
有變動時備份至雲端|Backs up to the cloud when changed|変更時にクラウドへ保存|변경 시 클라우드 백업
有新的備份嗎|New backup?|新しいバックアップ？|새 백업이 있나요?
今天的備份好了|Today's backup is done|今日のバックアップが完了|오늘 백업 완료
每月備份|Monthly backup|毎月のバックアップ|매월 백업
備份至本機|Backs up to this device|端末に保存|기기에 백업
這個月的備份下載好了|This month's backup is downloaded|今月のバックアップを保存しました|이번 달 백업을 다운로드했습니다
空間檢查|Storage check|容量チェック|저장 공간 점검
每月統計檔案用量|Monthly file usage|毎月ファイル使用量を集計|매월 파일 사용량 집계
看空間|Check storage|容量を見る|공간 확인
芝芝用了多少空間|Chizu storage use|チーズーの使用容量|치즈 사용 공간
還原點|Restore point|復元ポイント|복원 지점
以語音建立還原點|Create a restore point by voice|音声で復元ポイントを作成|음성으로 복원 지점 만들기
指令內容|Phrase|合言葉|명령어
芝芝開始工作|Chizu, start work|チーズー、仕事開始|치즈야, 일 시작
留還原點|Create restore point|復元ポイントを作成|복원 지점 만들기
開工前|Before work|作業開始前|작업 시작 전
回我一聲|Reply|返事をする|응답하기
記好了，開始吧|Saved. Let's start|記録しました。始めましょう|기록했습니다. 시작하세요
訂閱摘要|Feed digest|フィードの要約|구독 요약
每日整理新文章|Collects new articles daily|毎日の新着記事を整理|매일 새 글 정리
讀新文章|Read new articles|新着記事を読む|새 글 읽기
有新的嗎|Any new?|新着はある？|새 글이 있나요?
{{current_date}} 新文章|{{current_date}} new articles|{{current_date}} 新着記事|{{current_date}} 새 글
有 {{news.count}} 篇新文章|{{news.count}} new articles|新着記事 {{news.count}} 件|새 글 {{news.count}}개
郵件待辦|Email tasks|メールからタスク|메일 할 일
將重要郵件轉為待辦|Turns important mail into tasks|重要なメールをタスクに|중요 메일을 할 일로
from:老師|from:teacher|from:先生|from:선생님
找出要做的事|Find things to do|やることを探す|할 일 찾기
有要做的嗎|Anything to do?|やることはある？|할 일이 있나요?
從信裡找到 {{todos.count}} 件事|{{todos.count}} items found in mail|メールから {{todos.count}} 件見つかりました|메일에서 {{todos.count}}건 발견
版本通知|Release alert|リリース通知|릴리스 알림
專案發布新版時通知|Notifies when a project ships a new version|新しいバージョン公開時に通知|프로젝트 새 버전 공개 시 알림
外部通知|External notification|外部通知|외부 알림
接收外部資料至收件箱|Sends outside data to Inbox|外部データを受信箱へ|외부 데이터를 받은함으로
用猜不到的字，知道名稱的人都能送。|Use a hard-to-guess name; anyone who knows it can send.|推測されにくい名前に。知る人は誰でも送信できます。|추측하기 어려운 이름을 쓰세요. 아는 사람은 누구나 보낼 수 있습니다.
網站監測|Website monitor|サイト監視|웹사이트 모니터링
網站異常時通知|Notifies when a site is down|サイト異常時に通知|웹사이트 이상 시 알림
連一次|Connect once|接続してみる|연결해 보기
網站連不上|Website unreachable|サイトに接続できません|웹사이트에 연결할 수 없음
`;
