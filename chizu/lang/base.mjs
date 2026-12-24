// 到處都會用到的短語。寫法見 core/lang.mjs 的 addWords
export default `
{n} 分鐘前|{n} min ago|{n}分前|{n}분 전
{n} 小時前|{n} h ago|{n}時間前|{n}시간 전
{n} 天前|{n} day[s] ago|{n}日前|{n}일 전
{n} 分鐘後|in {n} min|{n}分後|{n}분 후
{n} 小時後|in {n} h|{n}時間後|{n}시간 후
{n} 天後|in {n} day[s]|{n}日後|{n}일 후
{n} 分鐘|{n} min|{n}分|{n}분
{n} 分|{n} min|{n}分|{n}분
{n} 小時|{n} h|{n}時間|{n}시간
{n} 小時 {o} 分|{n} h {o} min|{n}時間{o}分|{n}시간 {o}분
{n} 天|{n} day[s]|{n}日|{n}일
{n} 週|{n} week[s]|{n}週間|{n}주
{n} 個|{n}|{n} 件|{n}개
{n} 件|{n}|{n} 件|{n}건
{n} 則|{n}|{n} 件|{n}개
{n} 筆|{n}|{n} 件|{n}건
{n} 條|{n}|{n} 件|{n}개
{n} 次|{n}×|{n} 回|{n}회
{n} 步|{n} step[s]|{n} ステップ|{n}단계
{n} 個步驟|{n} step[s]|{n} ステップ|{n}단계
第 {n} 頁|Page {n}|{n} ページ|{n}페이지
每 {n} 分鐘|Every {n} min|{n}分ごと|{n}분마다
每 {n} 小時|Every {n} h|{n}時間ごと|{n}시간마다
每個平日 {0}|Weekdays {0}|平日 {0}|평일 {0}
每月 {n} 日 {0}|Monthly on day {n}, {0}|毎月{n}日 {0}|매월 {n}일 {0}
每月最後一天 {0}|Last day of the month {0}|毎月末日 {0}|매월 말일 {0}
日程開始前 {0}|{0} before an event|予定開始の {0}前|일정 시작 {0} 전
標題有「{0}」的日程開始前 {1}|{1} before events titled “{0}”|「{0}」を含む予定の {1}前|제목에 ‘{0}’이(가) 있는 일정 {1} 전
有「{0}」標籤的{1}時|When {1} with tag “{0}”|「{0}」タグの{1}時|‘{0}’ 태그의 {1} 시
新增筆記時|When a note is added|ノート追加時|노트 추가 시
新增{0}時|When {0} is added|{0}の追加時|{0} 추가 시
在「{0}」新增筆記時|When a note is added in “{0}”|「{0}」にノート追加時|‘{0}’에 노트 추가 시
新增有「{0}」標籤的筆記時|When a note tagged “{0}” is added|「{0}」タグのノート追加時|‘{0}’ 태그 노트 추가 시
有「{0}」標籤的筆記|notes tagged “{0}”|「{0}」タグのノート|‘{0}’ 태그 노트
筆記改過、停筆 {0}後|{0} after a note edit stops|ノート編集が止まって {0}後|노트 편집을 멈춘 뒤 {0}
任何筆記改過、停筆 {0}後|{0} after any note edit stops|ノート編集が止まって {0}後|노트 편집을 멈춘 뒤 {0}
「{0}」改過、停筆 {1}後|{1} after editing “{0}” stops|「{0}」の編集が止まって {1}後|‘{0}’ 편집을 멈춘 뒤 {1}
收到新信時|When new mail arrives|新着メール受信時|새 메일이 올 때
「{0}」新增資料時|When a record is added to “{0}”|「{0}」にデータ追加時|‘{0}’에 데이터 추가 시
「還沒選資料庫」新增資料時|When a record is added (no database selected)|データ追加時（データベース未選択）|데이터 추가 시(데이터베이스 미선택)
還沒選資料庫新增資料時|When a record is added (no database selected)|データ追加時（データベース未選択）|데이터 추가 시(데이터베이스 미선택)
看{n} 月|View month {n}|{n}月を見る|{n}월 보기
看{0}|View {0}|{0}を見る|{0} 보기
加到{n} 月|Add to month {n}|{n}月に追加|{n}월에 추가
還有 {n} 天|{n} day[s] left|あと{n}日|{n}일 남음
{0} 第 {n} 季|Q{n} {0}|{0} 第{n}四半期|{0} {n}분기
農曆|Lunar|旧暦|음력
平安夜|Christmas Eve|イブ|성탄 전야
聖誕節|Christmas|クリスマス|성탄절
元旦|New Year's Day|元日|새해 첫날
冬至|Winter Solstice|冬至|동지
高重要度|High priority|重要度：高|중요도 높음
低重要度|Low priority|重要度：低|중요도 낮음
中重要度|Medium priority|重要度：中|중요도 보통
今天做|Do today|今日する|오늘 하기
明天做|Do tomorrow|明日する|내일 하기
第 {n} 週|Week {n}|第{n}週|{n}주차
剛剛改過|Edited just now|たった今編集|방금 수정됨
單日|Day|日|일
{0}加的|Added {0}|{0}に追加|{0} 추가
{n} 個專案|{n} project[s]|プロジェクト {n} 件|프로젝트 {n}개
{n} 件待辦|{n} task[s]|タスク {n} 件|할 일 {n}개
{n} 篇筆記|{n} note[s]|ノート {n} 件|노트 {n}개
{n} 個日程|{n} event[s]|予定 {n} 件|일정 {n}개
{n} 個習慣|{n} habit[s]|習慣 {n} 件|습관 {n}개
{n} 個資料夾|{n} folder[s]|フォルダー {n} 件|폴더 {n}개
會連到 {0}|Connects to {0}|{0} に接続|{0}에 연결
不戴|None|なし|없음
幫我記下一個想法|Note down an idea|アイデアをメモして|아이디어 하나 적어 줘
把這週排得輕鬆一點|Make this week lighter|今週を少し楽にして|이번 주를 여유롭게 해 줘
今天|Today|今日|오늘
明天|Tomorrow|明日|내일
後天|In 2 days|明後日|모레
昨天|Yesterday|昨日|어제
前天|2 days ago|一昨日|그저께
每天|Every day|毎日|매일
每週|Every week|毎週|매주
每月|Every month|毎月|매월
每年|Every year|毎年|매년
平日|Weekdays|平日|평일
週末|Weekend|週末|주말
剛剛|Just now|たった今|방금
上午|AM|午前|오전
下午|PM|午後|오후
`;
