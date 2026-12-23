// Traditional Chinese is the canonical key. Translations are loaded with widgets only.
const rows=`
另一個視窗已儲存變更。草稿仍在，可以先比對。|另一个窗口已保存更改。草稿仍在，可以先比较。|別のウィンドウで変更が保存されました。下書きと比較できます。|다른 창에서 변경 사항을 저장했습니다. 초안과 비교할 수 있습니다.|Another window saved changes. Your draft is here to compare.
比對排列|比较排列|配置を比較|배치 비교|Compare layouts
我的草稿|我的草稿|自分の下書き|내 초안|My draft
已儲存|已保存|保存済み|저장됨|Saved
空白桌面|空白桌面|空のデスクトップ|빈 데스크톱|Empty desktop
只合併大小和順序，顯示權限維持不變。|只合并大小和顺序，显示权限保持不变。|サイズと順番だけを統合します。表示の許可は変わりません。|크기와 순서만 병합합니다. 표시 권한은 그대로 유지됩니다.|Merge sizes and order only. Display permissions stay the same.
兩種順序無法同時保留。選一種順序，其餘卡片會接在最後。|两种顺序无法同时保留。选择一种顺序，其余卡片会排在最后。|両方の順番は維持できません。優先する順番を選ぶと、残りのカードは最後に追加されます。|두 순서를 모두 유지할 수 없습니다. 우선할 순서를 선택하면 나머지 카드는 끝에 추가됩니다.|The orders conflict. Pick one order. Any extra cards follow at the end.
卡片順序|卡片顺序|カードの順番|카드 순서|Card order
草稿優先|草稿优先|下書き優先|초안 우선|Draft order first
已儲存的順序優先|已保存的顺序优先|保存済みの順番を優先|저장된 순서 우선|Saved order first
合併預覽|合并预览|統合プレビュー|병합 미리 보기|Merge preview
請逐項選擇要保留的版本。|请逐项选择要保留的版本。|項目ごとに残す内容を選んでください。|항목마다 유지할 버전을 선택하세요.|Choose which version to keep for each item.
放進草稿|放入草稿|下書きに反映|초안에 적용|Use in draft
合併結果已放進草稿。確認後再按儲存。|合并结果已放入草稿。确认后再保存。|統合結果を下書きに反映しました。内容を確認して保存してください。|초안에 병합 결과를 적용했습니다. 확인한 후 저장하세요.|Merged into your draft. Review it, then save.
戰役存檔|战役存档|キャンペーンのセーブ|캠페인 저장본|Campaign saves
移動|移动|移動|이동|Move
移除|移除|削除|제거|Remove
返回|返回|戻る|뒤로|Back
帳號已切換，請重新開啟。|账号已切换，请重新开启。|アカウントが切り替わりました。開き直してください。|계정이 변경됐어요. 다시 여세요.|Account changed. Reopen this app.
取消|取消|キャンセル|취소|Cancel
儲存|保存|保存|저장|Save
完成|完成|完了|완료|Finish
確認|确认|確認|확인|Confirm
時鐘|时钟|時計|시계|Clock
月曆|月历|月間カレンダー|월간 달력|Month
待辦|待办|タスク|할 일|Tasks
七天行程|七天行程|7日間の予定|7일 일정|Next 7 days
近期文件|近期文件|最近の文書|최근 문서|Recent files
劇本|剧本|台本|대본|Scripts
活動紀錄|活动纪录|アクティビティ|활동 기록|Activity
主畫面捷徑|主画面捷径|ホームへのショートカット|홈 바로가기|Home shortcut
小|小|小|소|Small
中|中|中|중|Medium
大|大|大|대|Large
內容已隱藏|内容已隐藏|非表示|내용 숨김|Content hidden
無法讀取，請重試。|无法读取，请重试。|読み込めません。もう一度お試しください。|불러올 수 없습니다. 다시 시도하세요.|Couldn’t load. Try again.
最近一筆|最近一笔|最新|최근 항목|Most recent
尚無可顯示的紀錄|尚无可显示的纪录|表示できる記録がありません|표시할 기록이 없습니다|No activity to display
目前沒有待辦|目前没有待办|タスクはありません|남은 할 일이 없습니다|No open tasks
這週沒有安排|这周没有安排|今週の予定はありません|이번 주 일정이 없습니다|No plans this week
尚無可顯示的檔案|尚无可显示的文件|表示できるファイルがありません|표시할 파일이 없습니다|No files to display
尺寸|尺寸|サイズ|크기|Size
往前移|往前移|前に移動|앞으로 이동|Move earlier
往後移|往后移|後ろに移動|뒤로 이동|Move later
預覽排列|预览排列|並びをプレビュー|배치 미리보기|Preview layout
允許顯示|允许显示|表示を許可|표시 허용|Allow preview
開啟|开启|開く|열기|Open
桌面小組件|桌面小组件|デスクトップのウィジェット|데스크톱 위젯|Desktop widgets
顯示權限|显示权限|表示の許可|표시 권한|Display permissions
重新讀取|重新读取|再読み込み|새로고침|Reload
桌面布局已更新，請重新讀取再修改。|桌面布局已更新，请重新读取再修改。|レイアウトが更新されました。再読み込みしてから変更してください。|배치가 변경되었습니다. 새로고침 후 다시 편집하세요.|The layout changed. Reload before editing.
無法辨識這個版本的布局，原檔已保留。|无法识别这个版本的布局，原档已保留。|未対応のレイアウトです。元のファイルは保持されます。|지원하지 않는 배치 버전입니다. 원본은 유지됩니다.|Unknown layout version. The original was kept.
找不到這個桌面，請重新整理。|找不到这个桌面，请重新整理。|デスクトップが見つかりません。再読み込みしてください。|데스크톱을 찾을 수 없습니다. 새로고침하세요.|Desktop not found. Please reload.
此裝置無法儲存設定。|此设备无法保存设置。|この端末には設定を保存できません。|이 기기에 설정을 저장할 수 없습니다.|This device couldn’t save the setting.
已達布局上限，原資料已保留。|已达布局上限，原资料已保留。|レイアウト数の上限です。元のデータは保持されます。|배치 수 한도에 도달했습니다. 기존 데이터는 유지됩니다.|Layout limit reached. Your original data is safe.
無法更新，請重新整理後再試。|无法更新，请重新整理后再试。|更新できません。再読み込みしてもう一度お試しください。|변경을 적용할 수 없습니다. 새로고침 후 다시 시도하세요.|Couldn’t update. Reload and try again.
其他視窗已變更布局。這裡的草稿仍保留，取消後可讀取最新布局。|其他窗口已变更布局。这里的草稿仍保留，取消后可读取最新布局。|別のウィンドウでレイアウトが変更されました。下書きは保持されています。キャンセルすると最新の配置を読み込めます。|다른 창에서 배치를 바꿨습니다. 초안은 남아 있습니다. 취소하면 최신 배치를 불러옵니다.|Another window changed the layout. Your draft is still here. Cancel to load the latest version.
虛擬桌面|虚拟桌面|仮想デスクトップ|가상 데스크톱|Virtual desktop
編排|编排|編集|배치|Arrange
拖動六點把手或使用方向鍵排序。變更會在儲存後生效。|拖动六点把手或使用方向键排序。变更会在保存后生效。|6つの点のハンドルをドラッグするか矢印キーで並べ替えます。保存すると反映されます。|점 6개 손잡이를 끌거나 방향키로 순서를 바꿔 보세요. 저장 후 적용됩니다.|Drag a six-dot handle or use the arrow keys to reorder. Save to apply.
正在編排其他桌面，私人內容已隱藏。|正在编排其他桌面，私人内容已隐藏。|別のデスクトップを編集中のため、プライベートな内容は非表示です。|다른 데스크톱을 편집 중입니다. 개인 내용은 표시되지 않습니다.|Editing a different desktop. Private content is hidden.
還沒有小組件。選擇編排即可新增。|还没有小组件。选择编排即可新增。|ウィジェットがありません。編集から追加できます。|위젯이 없습니다. 배치에서 추가하세요.|No widgets yet. Select Arrange to add one.
加入小組件|加入小组件|ウィジェットを追加|위젯 추가|Add widgets
布局只包含順序和尺寸。移除小組件不會刪除來源資料，先前的顯示權限可在盾牌選單關閉。|布局只包含顺序和尺寸。移除小组件不会删除来源资料，先前的显示权限可在盾牌菜单关闭。|保存するのは順序とサイズだけです。ウィジェットを削除しても元のデータは残ります。表示許可は盾のメニューで解除できます。|순서와 크기만 저장합니다. 위젯을 제거해도 원본 데이터는 남습니다. 방패 메뉴에서 기존 표시 권한을 끌 수 있습니다.|Only order and size are saved. Removing a widget leaves its source data intact. Use the shield menu to revoke display permissions.
取消主畫面捷徑|取消主画面捷径|ホームから外す|홈 바로가기 해제|Unpin from Home
釘選主畫面捷徑|钉选主画面捷径|ホームに固定|홈 바로가기 고정|Pin to Home
回到目前桌面|回到目前桌面|現在のデスクトップに戻る|현재 데스크톱으로 돌아가기|Back to current desktop
已儲存版本|已保存版本|保存済みバージョン|저장한 버전|Saved version
載入中…|加载中…|読み込み中…|불러오는 중…|Loading…
儲存中…|保存中…|保存中…|저장 중…|Saving…
變更已儲存。|变更已保存。|変更を保存しました。|변경 사항을 저장했습니다.|Changes saved.
只控制這台裝置的目前布局。角色和外部工具不會取得資料，跨裝置還原後須重新授權。|只控制这台设备的目前布局。角色和外部工具不会取得资料，跨设备还原后须重新授权。|この端末の現在の配置だけに適用されます。キャラクターや外部ツールには共有されません。別の端末で復元する際は再度許可してください。|이 기기의 현재 배치에만 적용됩니다. 캐릭터나 외부 도구는 데이터를 받지 않습니다. 다른 기기에서 복원하면 다시 허용해야 합니다.|Applies to this layout on this device only. Characters and external tools get no access. Grant permission again on other devices.
停止顯示|停止显示|表示を停止|표시 중지|Stop showing
這個布局只使用公開資訊。|这个布局只使用公开信息。|この配置に非公開情報はありません。|공개 정보만 사용하는 배치입니다.|This layout uses public information only.
顯示未完成的待辦標題、數量和到期時間。|显示未完成的待办标题、数量和到期时间。|未完了タスクのタイトル、件数、期限を表示します。|미완료 할 일의 제목, 개수, 마감 시간을 표시합니다.|Show open task titles, count and due dates.
顯示未來七天的計畫、提醒、紀念日及已參加活動的標題和時間。待辦有獨立權限。|显示未来七天的计画、提醒、纪念日及已参加活动的标题和时间。待办有独立权限。|今後7日間の予定、リマインダー、記念日、参加するイベントのタイトルと日時を表示します。タスクの許可は別です。|7일간의 계획, 알림, 기념일과 참여 중인 이벤트의 제목과 시간을 표시합니다. 할 일은 별도 권한이 필요합니다.|Show titles and times of plans, reminders, anniversaries and joined events for the next 7 days. Tasks need separate permission.
只顯示近期文字文件的檔名和修改時間。|只显示近期文字文件的档名和修改时间。|最近のテキスト文書のファイル名と更新日時だけを表示します。|최근 텍스트 파일의 이름과 수정 시간만 표시합니다.|Show only recent text file names and modification times.
只顯示已另存至虛擬檔案的戰役標題和時間。|只显示已另存至虚拟文件的战役标题和时间。|仮想ファイルに保存したキャンペーンのタイトルと日時だけを表示します。|가상 파일에 저장한 캠페인 제목과 시간만 표시합니다.|Show only titles and dates of campaigns saved to Files.
只顯示最近儲存的劇本名稱和時間。|只显示最近保存的剧本名称和时间。|最近保存した台本のタイトルと日時だけを表示します。|최근 저장한 대본 이름과 시간만 표시합니다.|Show only the names and dates of recently saved scripts.
依照事件中心權限顯示最後一則已送達的活動類別和時間。|依照事件中心权限显示最后一则已送达的活动类别和时间。|イベントセンターの許可に従い、最後に配信された活動の種類と日時を表示します。|이벤트 센터의 권한에 따라 마지막으로 전달된 활동의 유형과 시간을 표시합니다.|Show the last delivered activity type and time, subject to Event Center permissions.
只把入口釘到這台裝置的第一頁，不會顯示私人內容。|只把入口钉到这台设备的第一页，不会显示私人内容。|この端末のホーム1ページ目に入口だけを固定します。非公開の内容は表示しません。|이 기기의 홈 첫 페이지에 바로가기만 고정합니다. 개인 내용은 보이지 않습니다.|Pin a shortcut to the first Home page on this device. No private content is shown there.
只有這台裝置的目前桌面可以顯示。可隨時關閉。|只有这台设备的目前桌面可以显示。可随时关闭。|表示するのはこの端末の現在のデスクトップだけです。いつでも解除できます。|이 기기의 현재 데스크톱에만 표시하며 언제든지 끌 수 있습니다.|Visible on the current desktop on this device only. Turn it off at any time.
放棄未儲存的排列？|放弃未保存的排列？|未保存の配置を破棄しますか？|저장하지 않은 배치를 버릴까요?|Discard the unsaved layout?
繼續編排|继续编排|編集を続ける|계속 편집|Keep editing
放棄變更|放弃变更|変更を破棄|변경 사항 버리기|Discard changes
桌面已切換，仍在編排原桌面。|桌面已切换，仍在编排原桌面。|デスクトップを切り替えました。元のデスクトップを引き続き編集中です。|데스크톱을 바꿨습니다. 이전 데스크톱의 편집을 계속합니다.|Desktop switched. You’re still editing the previous desktop.
請從餘溫主畫面重新開啟小組件。|请从余温主画面重新开启小组件。|餘溫のホームからウィジェットを開き直してください。|WARMTH 홈에서 위젯을 다시 여세요.|Reopen widgets from WARMTH Home.
`.trim().split('\n');
const dict=new Map(rows.map(row=>{const fields=row.split('|');return [fields[0],fields];}));
export const lang=()=>globalThis.WarmthI18n?.lang()||'zh-Hant';
export function t(key) {
  const index=['zh-Hant','zh-Hans','ja','ko','en'].indexOf(lang());
  return index>0 && dict.get(key)?.[index] || key;
}
