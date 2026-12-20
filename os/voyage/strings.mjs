// Traditional Chinese is the canonical key. Translations are loaded with voyage only.
const rows=`
新霓市・群組同行|新霓市・群组同行|新霓市・グループでお出かけ|신예시 · 그룹 동행|Neon City · Group outing
渡星群島|渡星群岛|星渡り諸島|별나루 군도|Starferry Isles
管理已刪除世界線留下的手帳|管理已删除世界线留下的手帐|削除した世界線の手帳を管理|삭제한 세계선의 수첩 관리|Manage journals from deleted worldlines
已刪除的世界線|已删除的世界线|削除した世界線|삭제한 세계선|Deleted worldlines
只列出已刪除的夢。永久移除後，手帳、印章、小屋和海岸線進度都無法復原。備份和另存的檔案不受影響。|只列出已删除的梦。永久移除后，手帐、印章、小屋和海岸线进度都无法恢复。备份和另存的文件不受影响。|削除した夢のみ表示します。手帳、スタンプ、部屋、海岸線の記録を消すと復元できません。バックアップや別に保存したファイルには影響しません。|삭제한 꿈만 표시해요. 수첩, 도장, 집과 해안선 진행 기록을 영구 삭제하면 복구할 수 없어요. 백업과 별도 저장한 파일은 유지돼요.|Only deleted dreams are listed. Removing a journal permanently deletes its stamps, room and Coast progress. Backups and separate files are kept.
永久移除|永久移除|完全に削除|영구 삭제|Delete forever
確定永久移除這本手帳、印章、小屋與海岸線進度？|确定永久移除这本手帐、印章、小屋和海岸线进度？|この手帳、スタンプ、部屋、海岸線の記録を完全に削除しますか？|이 수첩, 도장, 집과 해안선 진행 기록을 영구 삭제할까요?|Permanently delete this journal, its stamps, room and Coast progress?
已移除手帳。|已移除手帐。|手帳を削除しました。|수첩을 삭제했어요.|Journal deleted.
已載入較新的存檔。|已载入较新的存档。|新しいセーブを読み込みました。|최근 저장한 내용을 불러왔어요.|The newer save is loaded.
其他視窗已修改這則短記。以下是已儲存的版本。|其他窗口已修改这则短记。以下是已保存的版本。|別のウィンドウでメモが変更されました。以下は保存済みの内容です。|다른 창에서 메모를 수정했어요. 아래는 저장된 내용이에요.|Another window changed this note. The saved version is below.
尚無短記|尚无短记|メモなし|메모 없음|No note yet
草稿仍在。請檢查後再儲存。|草稿仍在。请检查后再保存。|下書きは残っています。確認してから保存してください。|초안은 그대로 있어요. 확인 후 저장하세요.|Your draft is still here. Check it before saving.
用目前的草稿取代其他視窗儲存的短記？|用当前的草稿取代其他窗口保存的短记？|別のウィンドウで保存したメモをこの下書きで上書きしますか？|다른 창에서 저장한 메모를 현재 초안으로 바꿀까요?|Replace the note saved in the other window with this draft?
用目前的配置取代其他視窗儲存的小屋？|用当前的配置取代其他窗口保存的小屋？|別のウィンドウで保存した部屋を今の配置で上書きしますか？|다른 창에서 저장한 집을 현재 배치로 바꿀까요?|Replace the room saved in the other window with this layout?
其他視窗也調整了小屋。按還原可查看已儲存的配置。|其他窗口也调整了小屋。按还原可查看已保存的配置。|別のウィンドウで部屋が変更されました。元に戻すと保存した配置を確認できます。|다른 창에서도 집을 수정했어요. 되돌리기를 눌러 저장된 배치를 확인할 수 있어요.|Another window changed the room. Use Revert to see the saved layout.
處理中…|处理中…|処理中…|처리 중…|Working…
關閉|关闭|閉じる|닫기|Close
另存新檔|另存新档|新規保存|새 파일로 저장|Save a copy
澆水|浇水|水やり|물 주기|Water
燈塔|灯塔|灯台|등대|Beacon
返回|返回|戻る|뒤로|Back
確認收藏|确认收藏|保存を確定|저장 확인|Confirm save
角色或世界線暫時無法開啟。請核對封存和聯絡設定。|角色或世界线暂时无法开启。请核对封存和联络设置。|キャラまたは世界線を開けません。アーカイブと連絡設定を確認してください。|캐릭터나 세계선을 열 수 없어요. 보관함과 연락 설정을 확인하세요.|Check your archive and contact settings. This character or worldline is unavailable.
有更新的存檔。請重新載入，再決定是否繼續。|有更新的存档。请重新加载，再决定是否继续。|新しい保存データがあります。再読み込みして確認してください。|더 최근에 저장된 내용이 있어요. 다시 불러온 뒤 확인하세요.|A newer save is available. Reload to review it before continuing.
夢境存檔目前無法使用。請先在夢境檢查資料庫遷移。|梦境存档目前无法使用。请先在梦境检查数据库迁移。|夢の保存データが使えません。夢でデータベースの移行を確認してください。|꿈 저장소를 열 수 없어요. 꿈에서 데이터베이스 이전을 확인하세요.|Open Dreams to check the database transfer. Dream storage is unavailable.
這個夢無法建立，請重新載入後再試。|这个梦无法建立，请重新加载后再试。|夢を作成できません。再読み込みしてやり直してください。|꿈을 만들 수 없어요. 새로 고친 뒤 다시 시도하세요.|Couldn’t create this dream. Reload and try again.
使用中的夢已有 40 條，請先到夢境封存。|使用中的梦已有 40 条，请先到梦境封存。|使用中の夢が40件あります。先に夢でアーカイブしてください。|사용 중인 꿈이 40개예요. 꿈에서 일부를 보관함으로 옮겨 주세요.|You have 40 active dreams. Archive one in Dreams to make room.
這個視窗或身分已變更，請重新開啟。|这个窗口或身份已变更，请重新开启。|ウィンドウまたはプロフィールが変わりました。開き直してください。|창이나 프로필이 바뀌었어요. 다시 여세요.|This window or profile has changed. Reopen the journal.
位置重疊或超出地板，請換一格。|位置重叠或超出地板，请换一格。|重なるか床からはみ出します。別のマスを選んでください。|겹치거나 바닥을 벗어나요. 다른 칸을 선택하세요.|That spot overlaps or goes off the floor. Pick another tile.
印章已逾時，請回到原本的世界重新帶回。|印章已超时，请回到原本的世界重新带回。|スタンプの期限が切れました。元の世界で再度受け取ってください。|도장 시간이 만료됐어요. 원래 세계에서 다시 받아 오세요.|This stamp expired. Pick it up again in the original world.
這條線已有此印章。|这条线已有此印章。|この世界線にはすでにあります。|이 세계선에 이미 있는 도장이에요.|Already collected on this worldline.
今天已經澆過水。|今天已经浇过水。|今日は水やり済みです。|오늘은 물을 줬어요.|Already watered today.
星芽開花了|星芽开花了|星の芽が咲きました|별싹이 피었어요|The star bud has bloomed
手帳格式無法辨識。已停止寫入，請先備份並更新餘溫。|手账格式无法识别。已停止写入，请先备份并更新余温。|手帳の形式が不明です。書き込みを停止しました。バックアップしてから更新してください。|알 수 없는 수첩 형식이라 저장을 멈췄어요. 백업 후 업데이트하세요.|Unknown journal format. Writing has stopped. Back up your data before updating WARMTH.
操作內容有誤，請重新核對。|操作内容有误，请重新核对。|操作内容を確認してください。|작업 내용을 확인하세요.|Please check your entry.
請輸入 1 到 24 字的世界線名稱。|请输入 1 到 24 字的世界线名称。|世界線名を1〜24文字で入力してください。|세계선 이름을 1~24자로 입력하세요.|Name your worldline in 1–24 characters.
短記不能超過 280 字。|短记不能超过 280 字。|メモは280文字までです。|메모는 280자까지 쓸 수 있어요.|Notes can contain up to 280 characters.
無法載入立體預覽。請檢查 WebGL 和網路，平面編輯仍可使用。|无法加载立体预览。请检查 WebGL 和网络，平面编辑仍可使用。|立体表示が使えません。WebGLと接続を確認してください。平面編集は使えます。|입체 보기를 열 수 없어요. WebGL과 연결을 확인하세요. 평면 편집은 계속할 수 있어요.|3D view unavailable. Check WebGL and your connection. The floor plan still works.
無法開啟這條世界線，請回到清單再選一次。|无法开启这条世界线，请回到清单再选一次。|世界線を開けません。一覧から選び直してください。|세계선을 열 수 없어요. 목록에서 다시 선택하세요.|Can’t open this worldline. Select it again from the list.
走完前三條路線後開放|走完前三条路线后开放|最初の3路線を終えると開放|첫 세 경로를 마치면 열려요|Finish the first three routes to unlock
讀寫沒有完成。請檢查可用空間或更新餘溫，再試一次。|读写没有完成。请检查可用空间或更新余温，再试一次。|読み書きが完了しませんでした。空き容量や更新を確認して再試行してください。|읽기나 쓰기를 마치지 못했어요. 저장 공간이나 업데이트를 확인하고 다시 시도하세요.|Couldn’t access the save. Check storage space or update WARMTH, then try again.
操作沒有完成，請重新載入確認。|操作没有完成，请重新加载确认。|操作が完了しませんでした。再読み込みして確認してください。|작업이 끝나지 않았어요. 다시 불러와 확인하세요.|Couldn’t finish the action. Reload to check.
捨棄未儲存的短記？|舍弃未保存的短记？|未保存のメモを破棄しますか？|저장하지 않은 메모를 버릴까요?|Discard the unsaved note?
捨棄小屋尚未儲存的調整？|舍弃小屋尚未保存的调整？|小屋の未保存の変更を破棄しますか？|저장하지 않은 오두막 변경 사항을 버릴까요?|Discard unsaved changes to the cottage?
版本已變更|版本已变更|保存内容が変わりました|버전이 바뀌었어요|This save has changed
可先複製尚未儲存的短記|可先复制尚未保存的短记|未保存のメモをコピーできます|저장되지 않은 메모를 먼저 복사하세요|Copy your unsaved note first
重新載入|重新加载|再読み込み|다시 불러오기|Reload
再次到訪|再次到访|再訪|다시 방문|Welcome back
收到旅行印章|收到旅行印章|旅のスタンプを獲得|여행 도장을 받았어요|New travel stamp
寫短記|写短记|メモを書く|메모 쓰기|Write a note
旅行留念|旅行留念|旅の記念|여행 기념|Trip souvenir
儲存短記|保存短记|メモを保存|메모 저장|Save note
回到路線|回到路线|路線に戻る|경로로 돌아가기|Back to routes
下一站|下一站|次の駅|다음 역|Next stop
查看印章|查看印章|スタンプを見る|도장 보기|View stamp
在夢境預覽|在梦境预览|夢で確認|꿈에서 미리 보기|Preview in Dreams
另存到檔案|另存到文件|ファイルにコピー|파일에 복사|Save to Files
新旅程|新旅程|新しい旅|새 여행|New trip
建立世界線|建立世界线|世界線を作成|세계선 만들기|Create worldline
關於旅行|关于旅行|旅のご案内|여행 안내|About trips
旅行是事先編寫的互動故事。只在你做選擇時前進，不會呼叫模型或扣除虹幣。|旅行是事先编写的互动故事。只在你做选择时前进，不会呼叫模型或扣除虹币。|旅は書き下ろしの物語です。選択した時だけ進み、モデルや虹コインを使いません。|미리 쓴 이야기를 선택으로 진행해요. 모델 호출이나 무지개 코인 사용은 없어요.|These original stories move forward when you make a choice. They use no model calls or Rainbow Coins.
手帳跟著目前身分的完整存檔。每條線的印章和小屋都獨立，封存後可從夢境恢復。|手账跟着目前身份的完整存档。每条线的印章和小屋都独立，封存后可从梦境恢复。|手帳は現在のプロフィールの完全なセーブに入ります。スタンプと小屋は世界線ごとに独立し、アーカイブした線は夢で戻せます。|수첩은 현재 프로필의 전체 저장에 포함돼요. 세계선마다 도장과 집이 따로 있고 보관한 세계선은 꿈에서 복원해요.|Your full profile save includes this journal. Stamps and cottages belong to each worldline. Restore archived lines in Dreams.
從其他世界帶回的印章保留兩分鐘。選定世界線並確認後才收藏。|从其他世界带回的印章保留两分钟。选定世界线并确认后才收藏。|他の世界のスタンプは2分間保留します。世界線を選んで確認すると保存されます。|다른 세계에서 받은 도장은 2분간 보류돼요. 세계선을 고르고 확인해야 저장돼요.|Visiting stamps wait for two minutes. Select a worldline and confirm to keep one.
多人同行需要連線。大型常駐城市與 VR 實機支援仍在開發中。|多人同行需要联网。大型常驻城市与 VR 实机支持仍在开发中。|グループでのお出かけはオンライン専用です。常設の大都市とVR実機対応は開発中です。|그룹 동행에는 인터넷 연결이 필요해요. 상시 대도시와 VR 기기 지원은 개발 중이에요.|Group outings require a connection. Persistent cities and VR device support are in development.
移除這枚印章的短記？|移除这枚印章的短记？|このスタンプのメモを削除しますか？|이 도장의 메모를 지울까요?|Remove this stamp’s note?
只會另存下方文字。分享前請檢查短記，檔案副本不會隨著手帳修改。|只会另存下方文字。分享前请检查短记，文件副本不会随着手账修改。|下記の文章だけ保存します。共有前に内容を確認してください。手帳を編集してもコピーは変わりません。|아래 글만 저장해요. 공유 전 내용을 확인하세요. 수첩을 고쳐도 사본은 바뀌지 않아요.|Only the text below will be saved. Review it before sharing. Editing the journal won’t change this copy.
已另存到檔案|已另存到文件|ファイルに保存しました|파일에 저장했어요|Saved to Files
查看檔案|查看文件|ファイルを見る|파일 보기|View files
小屋已儲存|小屋已保存|小屋を保存しました|오두막을 저장했어요|Cottage saved
澆好水了|浇好水了|水やり完了|물을 줬어요|Plant watered
請從新版餘溫的應用市場開啟旅途手帳。|请从新版余温的应用市场开启旅途手账。|最新版の餘溫のアプリストアから旅の手帳を開いてください。|최신 버전의 앱 마켓에서 여행 수첩을 여세요.|Open Travel Journal from the latest WARMTH app store.
空地|空地|空きマス|빈칸|Empty tile
旅人的小屋|旅人的小屋|旅人の小屋|여행자의 오두막|Traveler’s cottage
立體預覽|立体预览|立体表示|입체 보기|3D preview
左轉|左转|左に回す|왼쪽으로|Turn left
右轉|右转|右に回す|오른쪽으로|Turn right
收起預覽|收起预览|表示を閉じる|미리 보기 닫기|Close preview
平面配置|平面配置|平面図|평면도|Floor plan
收納中|收纳中|収納中|보관 중|Stored
取消選取|取消选取|選択解除|선택 해제|Deselect
旋轉 90°|旋转 90°|90°回転|90° 회전|Rotate 90°
收納|收纳|しまう|보관|Store
點選新位置的左上角。多格家具會顯示相同圖案。|点击新位置的左上角。多格家具会显示相同图案。|配置先の左上を選びます。同じ家具のマスには同じ絵が出ます。|새 위치의 왼쪽 위를 고르세요. 여러 칸짜리 가구에는 같은 그림이 보여요.|Pick the top left tile. Repeated icons belong to one piece of furniture.
點選家具，再點格子搬動。也能從右側或下方挑選。|点击家具，再点格子搬动。也能从右侧或下方挑选。|家具を選び、移動先のマスを押します。一覧からも選べます。|가구를 고르고 옮길 칸을 누르세요. 목록에서도 선택할 수 있어요.|Choose a piece on the grid or in the list, then tap a tile to move it.
星芽生長|星芽生长|星の芽の成長|별싹 성장|Star bud growth
擺好盆栽才能澆水。|摆好盆栽才能浇水。|鉢を置いてから水をあげてください。|화분을 놓아야 물을 줄 수 있어요.|Place the plant before watering.
請先儲存小屋。|请先保存小屋。|先に小屋を保存してください。|오두막부터 저장하세요.|Save the cottage first.
旅途再久，花朵也會留下。|旅途再久，花朵也会留下。|長い旅に出ても花は残ります。|오래 여행해도 꽃은 남아요.|Your flower stays in bloom while you travel.
每天可澆一次，以 UTC 零時為界。|每天可浇一次，以 UTC 零时为界。|水やりは1日1回、UTCの0時に更新。|매일 한 번, UTC 자정에 초기화돼요.|Water once a day. Resets at midnight UTC.
家具與紀念品|家具与纪念品|家具とお土産|가구와 기념품|Furniture and souvenirs
已擺放|已摆放|配置済み|배치됨|Placed
走完路線或收集其他世界的章，就能解鎖紀念品。|走完路线或收集其他世界的章，就能解锁纪念品。|路線を完走するか、他の世界のスタンプを集めるとお土産が増えます。|경로를 마치거나 다른 세계의 도장을 모아 기념품을 열어요.|Finish routes or collect visiting stamps to unlock souvenirs.
窗景|窗景|窓の景色|창밖 풍경|Window view
動物夥伴|动物伙伴|動物の仲間|동물 친구|Animal friend
燈亮著|灯亮着|照明オン|조명 켜짐|Lights on
燈已關|灯已关|照明オフ|조명 꺼짐|Lights off
還原|还原|元に戻す|되돌리기|Revert
儲存小屋|保存小屋|小屋を保存|오두막 저장|Save cottage
請先挑選家具。|请先挑选家具。|家具を選んでください。|가구부터 고르세요.|Choose a piece of furniture first.
圖形連線中斷，平面編輯仍可使用。|图形连线中断，平面编辑仍可使用。|描画が中断されました。平面図は使えます。|그래픽 연결이 끊어졌어요. 평면도는 계속 쓸 수 있어요.|Graphics interrupted. The floor plan still works.
白瀨町|白濑町|白瀬町|시라세 마을|Shirase
一封沒有門牌的信|一封没有门牌的信|番地のない手紙|번지 없는 편지|A letter without a number
海邊小站|海边小站|海辺の小駅|바닷가 간이역|Seaside station
座椅下壓著一封信，地址只有「聽得見潮聲的房子」。|座椅下压着一封信，地址只有「听得见潮声的房子」。|ベンチの下に一通の手紙。宛先は「潮騒が聞こえる家」とだけ。|의자 밑에 편지 한 통이 깔려 있어요. 주소는 ‘파도 소리가 들리는 집’뿐이에요.|Under the bench lies a letter addressed only to “The house that hears the tide.”
搭上慢車|搭上慢车|鈍行に乗る|완행열차 타기|Take the slow train
車票印著一座燈塔。|车票印着一座灯塔。|切符には灯台の絵がある。|표에 등대가 찍혀 있어요.|A lighthouse is printed on the ticket.
沿沙灘走|沿沙滩走|砂浜を歩く|모래사장 걷기|Walk along the beach
腳印在退潮的地方拐了個彎。|脚印在退潮的地方拐了个弯。|引き潮の跡で足跡が曲がった。|물이 빠진 곳에서 발자국이 꺾여요.|The footprints turn where the tide ran out.
鹽風列車|盐风列车|潮風列車|바닷바람 열차|Saltwind Express
車掌遞來一張泛黃的時刻表，末班車那一行被畫成了波浪。|车掌递来一张泛黄的时刻表，末班车那一行被画成了波浪。|車掌がくれた古い時刻表。最終列車の行が波になっている。|차장이 낡은 시간표를 건넸어요. 막차 칸에 파도가 그려져 있어요.|The conductor hands you a yellowed timetable. Someone drew waves over the last train.
描下波浪|描下波浪|波をなぞる|파도 따라 그리기|Trace the waves
線條重疊成港口的輪廓。|线条重叠成港口的轮廓。|線が重なって港の形になった。|겹친 선이 항구 모양을 그려요.|The overlapping lines trace a harbor.
問起末班車|问起末班车|最終列車を尋ねる|막차 물어보기|Ask about the last train
車掌指向窗外的渡口。|车掌指向窗外的渡口。|車掌が窓の向こうの渡し場を指さす。|차장이 창밖의 나루터를 가리켜요.|The conductor points out the window at the ferry landing.
玻璃沙丘|玻璃沙丘|ガラスの砂丘|유리 모래언덕|Glass dunes
潮池裡閃著一大一小兩塊海玻璃。|潮池里闪着一大一小两块海玻璃。|潮だまりで大小二つのシーグラスが光る。|바닷물 웅덩이에 크고 작은 바다 유리 두 조각이 빛나요.|Two pieces of sea glass glint in the tide pool, one large and one small.
撿起青色的|捡起青色的|青い方を拾う|푸른 조각 줍기|Pick up the blue one
青色玻璃上有一枚船錨。|青色玻璃上有一枚船锚。|青いガラスに錨が刻まれている。|푸른 유리에 닻이 새겨져 있어요.|An anchor is etched in the blue glass.
撿起透明的|捡起透明的|透明な方を拾う|투명한 조각 줍기|Pick up the clear one
透過玻璃看見遠處的帆。|透过玻璃看见远处的帆。|ガラス越しに遠くの帆が見えた。|유리 너머로 멀리 돛이 보여요.|Through the glass you see a distant sail.
舊渡口|旧渡口|古い渡し場|옛 나루터|Old ferry landing
渡船靠岸了。船頭掛著一串收件人留下的風鈴。|渡船靠岸了。船头挂着一串收件人留下的风铃。|渡し船が着いた。船首には手紙の宛て人が残した風鈴が揺れる。|배가 닿았어요. 뱃머리에서 편지 받을 이가 남긴 풍경이 흔들려요.|The ferry docks. Chimes left by the letter’s recipient swing from its bow.
辨認鈴聲|辨认铃声|音を聞き分ける|소리 구별하기|Listen for the chimes
坡頂傳來一模一樣的回音。|坡顶传来一模一样的回音。|坂の上から同じ音が響いた。|언덕 위에서 같은 소리가 울려요.|The same notes echo from the hilltop.
跟著船貓|跟着船猫|船の猫を追う|배 고양이 따라가기|Follow the ship’s cat
小貓停在一段藍色石階前。|小猫停在一段蓝色石阶前。|子猫は青い石段の前で止まった。|고양이가 푸른 돌계단 앞에 멈춰요.|The kitten stops at a flight of blue stone steps.
聽潮屋|听潮屋|潮騒の家|파도 소리 집|The house that hears the tide
門廊下，老郵差正在等最後一封信。他把回信交給你們。|门廊下，老邮差正在等最后一封信。他把回信交给你们。|軒先で最後の一通を待っていた老郵便屋さんが、二人に返事を託した。|처마 밑에서 마지막 편지를 기다리던 노우체부가 둘에게 답장을 맡겼어요.|An old postman waits on the porch for one last letter. He hands the two of you his reply.
把回信寄往春天|把回信寄往春天|春に返事を送る|봄에 답장 보내기|Send the reply to spring
來年第一班船多了一袋花種。|来年第一班船多了一袋花种。|翌年の一番船に花の種が一袋増えた。|이듬해 첫 배에 꽃씨 한 자루가 더 실렸어요.|Next year’s first ferry carries an extra bag of flower seeds.
把回信寄往冬天|把回信寄往冬天|冬に返事を送る|겨울에 답장 보내기|Send the reply to winter
海面落雪時，窗邊亮起一盞燈。|海面落雪时，窗边亮起一盏灯。|海に雪が降るころ、窓辺に灯がともった。|바다에 눈이 내릴 때 창가에 불이 켜졌어요.|When snow falls on the sea, a lamp glows in the window.
九霄境|九霄境|九霄境|구소경|Nine Skies
尋找雲上的第七音|寻找云上的第七音|雲の上の第七音を探して|구름 위 일곱째 음을 찾아서|Find the seventh note above the clouds
雲門|云门|雲の門|구름문|Cloud gate
山門上只掛了六枚銅鈴。雲裡卻傳來第七個音。|山门上只挂了六枚铜铃。云里却传来第七个音。|山門の銅の鈴は六つ。それなのに雲から七つ目の音がした。|산문에는 방울 여섯 개뿐인데 구름에서 일곱째 소리가 나요.|Six bronze bells hang on the gate. A seventh note rings from the clouds.
攀上竹梯|攀上竹梯|竹梯子を上る|대나무 사다리 오르기|Climb the bamboo ladder
竹梯通往雲間的觀星臺。|竹梯通往云间的观星台。|雲間の星見台へ続いている。|구름 사이 관측대로 이어져요.|The ladder leads to an observatory among the clouds.
走過索橋|走过索桥|吊り橋を渡る|출렁다리 건너기|Cross the rope bridge
橋下升起一群白鶴。|桥下升起一群白鹤。|橋の下から白い鶴が舞い上がった。|다리 밑에서 흰 두루미 떼가 날아올라요.|White cranes rise from under the bridge.
觀星臺|观星台|星見台|별 관측대|Observatory
石盤上的星位在慢慢轉動，只有北邊留著一個空格。|石盘上的星位在慢慢转动，只有北边留着一个空格。|石盤の星がゆっくり巡る。北の一か所だけが空白だ。|돌판에 별자리가 천천히 도는데 북쪽 한 칸만 비었어요.|Stars turn slowly on a stone disk. Only one space to the north is empty.
對準北方|对准北方|北に合わせる|북쪽으로 맞추기|Align it north
星光落在石階的缺口。|星光落在石阶的缺口。|石段の割れ目に星明かりが落ちた。|돌계단 틈에 별빛이 떨어져요.|Starlight falls in a crack in the steps.
倒轉星盤|倒转星盘|星盤を逆に回す|별판 거꾸로 돌리기|Turn the disk backward
晨星照出一首藏起來的曲子。|晨星照出一首藏起来的曲子。|明けの明星が隠れた曲を照らし出した。|샛별이 숨겨진 곡을 비춰요.|The morning star reveals a hidden melody.
鶴影橋|鹤影桥|鶴影橋|학 그림자 다리|Crane bridge
白鶴落在橋頭，翅膀上沾著一點金粉。|白鹤落在桥头，翅膀上沾着一点金粉。|橋のたもとに降りた鶴の翼に金粉が光る。|다리 입구에 내려앉은 학의 날개에 금가루가 반짝여요.|A crane lands on the bridge, gold dust on its wings.
等牠帶路|等它带路|案内を待つ|길 안내 기다리기|Wait for a guide
羽翼捲起一條金色的雲路。|羽翼卷起一条金色的云路。|翼が雲に金色の道を描いた。|날개가 구름에 금빛 길을 그려요.|Wings trace a golden path through the clouds.
沿金粉尋找|沿金粉寻找|金粉をたどる|금가루 쫓기|Follow the gold dust
橋尾有一雙沾著金粉的木屐。|桥尾有一双沾着金粉的木屐。|橋の向こうに金粉のついた下駄が一足。|다리 끝에 금가루 묻은 나막신 한 켤레가 있어요.|Gold-dusted clogs wait at the far end.
調音坊|调音坊|調律工房|조율 공방|Tuning workshop
製鈴師攤開手掌。缺少的聲音，要用一路聽見的東西來換。|制铃师摊开手掌。缺少的声音，要用一路听见的东西来换。|鈴職人が手を差し出す。足りない音は、道中聞いた音と引き換えだ。|방울 장인이 손을 내밀어요. 빠진 음을 길에서 들은 소리와 바꿔야 해요.|The bell maker offers a trade. Bring a sound from your travels for the missing note.
留下一段風聲|留下一段风声|風の音を残す|바람 소리 남기기|Leave a gust of wind
鈴心裡多了一顆竹珠。|铃心里多了一颗竹珠。|鈴の中に竹の玉が入った。|방울 안에 대나무 구슬이 들어갔어요.|A bamboo bead settles in the bell.
留下一段腳步聲|留下一段脚步声|足音を残す|발소리 남기기|Leave a few footsteps
鈴心裡多了一粒山石。|铃心里多了一粒山石。|鈴に小石が一つ入った。|방울 안에 작은 산돌이 들어갔어요.|A mountain pebble settles in the bell.
七音峰|七音峰|七音峰|칠음봉|Seven-note peak
第七枚鈴停在雲海上方，等著最後一陣風。|第七枚铃停在云海上方，等着最后一阵风。|七つ目の鈴が雲海の上で最後の風を待つ。|일곱째 방울이 구름바다 위에서 마지막 바람을 기다려요.|The seventh bell waits above a sea of clouds for one last breeze.
掛在山門|挂在山门|山門に掛ける|산문에 달기|Hang it at the gate
山下的人也能聽到雲的樂章。|山下的人也能听到云的乐章。|山のふもとにも雲の曲が届いた。|산 아래까지 구름의 음악이 들려요.|The cloud song now reaches the valleys.
掛在峰頂|挂在峰顶|頂上に掛ける|정상에 달기|Hang it at the summit
每次日出，飛鳥都有了合唱的伴奏。|每次日出，飞鸟都有了合唱的伴奏。|日の出のたびに鳥たちの合唱に伴奏がついた。|해가 뜰 때마다 새들의 합창에 반주가 생겨요.|At every sunrise, the birds have company in song.
星森嶼|星森屿|星森島|별숲섬|Starwood Isle
借一束長夜的光|借一束长夜的光|長い夜に光を借りて|긴 밤의 빛을 빌려|Borrow a light for the long night
苔徑|苔径|苔の小道|이끼 오솔길|Moss path
森林裡的夜晚比海上長。圖書館的燈油只剩一滴。|森林里的夜晚比海上长。图书馆的灯油只剩一滴。|森の夜は海より長い。図書館のランプに残る油は一滴だけ。|숲의 밤은 바다보다 길어요. 도서관 등잔에 기름이 한 방울 남았어요.|Night lasts longer in the forest than at sea. The library has one drop of lamp oil left.
朝湖邊走|朝湖边走|湖畔へ向かう|호숫가로 가기|Head to the lake
有一行小小的光點貼著湖面。|有一行小小的光点贴着湖面。|小さな光の列が水面すれすれに浮かぶ。|작은 빛들이 수면에 줄지어 떠 있어요.|Tiny lights line up just above the water.
鑽進樹洞|钻进树洞|木のうろに入る|나무 구멍 들어가기|Enter the hollow tree
木梯往地下延伸，深處透出綠光。|木梯往地下延伸，深处透出绿光。|地下へ降りる木の梯子の先に緑の光が見える。|땅속으로 뻗은 나무 사다리 끝에 초록빛이 보여요.|A wooden ladder descends into a green glow.
月鏡湖|月镜湖|月鏡湖|달거울 호수|Moonmirror Lake
湖心浮著一朵會跟月亮一起開合的花。|湖心浮着一朵会跟月亮一起开合的花。|湖の真ん中に、月とともに開き閉じる花が浮かぶ。|호수 가운데 달과 함께 피고 지는 꽃이 떠 있어요.|A flower that opens and closes with the moon floats on the lake.
用葉子接露水|用叶子接露水|葉に露を集める|잎에 이슬 받기|Catch dew on a leaf
露水把月亮收進葉脈。|露水把月亮收进叶脉。|露が葉脈に月を閉じ込めた。|이슬이 잎맥에 달을 담았어요.|Dew catches the moon in the veins of the leaf.
畫下花瓣|画下花瓣|花びらを描く|꽃잎 그리기|Draw the petals
月光停在紙上的每一道線裡。|月光停在纸上的每一道线里。|紙に描いた線の一本一本に月光が宿った。|종이에 그은 선마다 달빛이 머물러요.|Moonlight pools in every line on the paper.
根下長廊|根下长廊|根の下の回廊|뿌리 아래 회랑|Root tunnel
苔蘚把一段段樹根照得像鐵道。|苔藓把一段段树根照得像铁道。|苔に照らされた根が線路のように続く。|이끼가 비춘 뿌리가 철길처럼 이어져요.|Moss lights up the roots like a railway.
順著鐵道走|顺着铁道走|線路をたどる|철길 따라가기|Follow the tracks
抵達一座小小的螢火車站。|抵达一座小小的萤火车站。|小さな蛍の駅に着いた。|작은 반딧불 역에 도착했어요.|You reach a tiny firefly station.
輕敲樹根|轻敲树根|根を軽くたたく|뿌리 두드리기|Tap the roots
成串的孢子飄向地面。|成串的孢子飘向地面。|胞子が連なって地上へ漂う。|포자가 줄지어 지상으로 떠올라요.|Strings of spores drift to the surface.
裝幀室|装帧室|製本室|제본실|Bindery
館員正在做一本夜裡能讀的書，封面缺了最後一筆。|馆员正在做一本夜里能读的书，封面缺了最后一笔。|司書が夜でも読める本を作っている。表紙はあと一筆で完成だ。|사서가 밤에도 읽을 책을 만들어요. 표지에 마지막 한 획이 남았어요.|A librarian is binding a book to read in the dark. Its cover needs a final stroke.
畫一扇窗|画一扇窗|窓を描く|창문 그리기|Draw a window
打開書，便能看見窗外的星星。|打开书，便能看见窗外的星星。|本を開くと窓の外の星が見える。|책을 열면 창밖의 별이 보여요.|Open the book to see stars beyond the window.
畫一扇門|画一扇门|扉を描く|문 그리기|Draw a door
書頁間亮起一條回家的路。|书页间亮起一条回家的路。|ページの間に家路が浮かび上がった。|책장 사이로 집에 가는 길이 빛나요.|A path home lights up between the pages.
林間書屋|林间书屋|森の図書室|숲속 서재|Woodland library
第一位小讀者翻到末頁，問光會留多久。|第一位小读者翻到末页，问光会留多久。|最初の小さな読者が最後のページをめくり、光はいつまで残るのと尋ねた。|첫 꼬마 독자가 마지막 장을 넘기며 빛이 언제까지 남는지 물어요.|The first young reader turns the last page and asks how long the light will stay.
留在館藏|留在馆藏|蔵書に残す|장서로 남기기|Keep it in the library
書脊亮了起來，整排書架都有了微光。|书脊亮了起来，整排书架都有了微光。|背表紙が光り、書棚の一列がほのかに輝いた。|책등이 빛나며 책장 한 줄이 은은하게 밝아졌어요.|The spine glows, lighting a whole shelf.
借給下一位|借给下一位|次の人に貸す|다음 사람에게 빌려주기|Lend it to the next reader
每次翻頁，島上便多一盞閱讀燈。|每次翻页，岛上便多一盏阅读灯。|ページをめくるたび、島に読書灯が一つ増えた。|한 장 넘길 때마다 섬에 독서등이 하나씩 늘어요.|Each turn of a page lights another reading lamp on the island.
渡星燈會|渡星灯会|星渡り灯祭り|별나루 등불 축제|Lantern Fair
三個世界的夜行列車|三个世界的夜行列车|三つの世界を走る夜行列車|세 세계를 달리는 야간열차|The night train across three worlds
邀請函|邀请函|招待状|초대장|Invitation
海螺、銅鈴與發光的葉子一起響了。這是燈會的入場暗號。|海螺、铜铃与发光的叶子一起响了。这是灯会的入场暗号。|巻き貝と鈴と光る葉が一緒に鳴った。灯祭りの合図だ。|소라, 방울, 빛나는 잎이 함께 울렸어요. 등불 축제 입장 신호예요.|A shell, a bell and a glowing leaf sound together. It’s the signal to enter the fair.
登上彩車|登上彩车|山車に乗る|꽃차 타기|Board a float
彩車駛向集市的工坊。|彩车驶向集市的工坊。|山車が市場の工房へ進む。|꽃차가 시장 공방을 향해 가요.|The float rolls toward the market workshop.
加入遊行|加入游行|行列に加わる|행렬에 합류하기|Join the parade
手鼓聲一路引到水邊。|手鼓声一路引到水边。|太鼓の音が水辺まで導いた。|손북 소리가 물가까지 이끌어요.|Drums lead the way to the river.
燈籠攤|灯笼摊|提灯の屋台|등불 가게|Lantern stall
攤主送你們一盞空白紙燈，請畫上遠方的風景。|摊主送你们一盏空白纸灯，请画上远方的风景。|店主が白い提灯を一つくれた。遠くの風景を描いてほしいという。|주인이 둘에게 빈 종이 등을 주며 먼 풍경을 그려 달라고 해요.|The vendor gives you a blank paper lantern and asks for a scene from far away.
畫潮水|画潮水|潮を描く|밀물 그리기|Paint the tide
紙面浮起會呼吸的波紋。|纸面浮起会呼吸的波纹。|紙の上に息づく波紋が浮かぶ。|종이에 숨 쉬는 듯한 물결이 떠올라요.|Ripples rise and fall on the paper like breath.
畫雲朵|画云朵|雲を描く|구름 그리기|Paint the clouds
燈穗緩緩向天上飄。|灯穗缓缓向天上飘。|提灯の房が空に向かってふわりと浮いた。|등에 달린 술이 천천히 하늘로 떠올라요.|The tassel drifts toward the sky.
河岸舞臺|河岸舞台|川辺の舞台|강변 무대|Riverside stage
樂隊還少一段前奏。指揮把鼓棒遞了過來。|乐队还少一段前奏。指挥把鼓棒递了过来。|楽団は前奏を探している。指揮者がばちを差し出した。|악단에 전주가 필요해요. 지휘자가 북채를 내밀었어요.|The orchestra needs an opening. The conductor hands you the drumsticks.
敲兩下|敲两下|二度たたく|두 번 두드리기|Strike twice
河面亮起一排一排的光。|河面亮起一排一排的光。|川面に何列もの光がともった。|강 위로 빛이 줄지어 켜져요.|Rows of lights appear on the river.
輕刷鼓面|轻刷鼓面|太鼓をそっとなでる|북면 살짝 쓸기|Brush the drumhead
岸邊的燈花跟著搖曳。|岸边的灯花跟着摇曳。|岸辺の灯が一緒に揺れる。|강가 등불이 함께 흔들려요.|Lanterns sway along the banks.
星光展廊|星光展廊|星明かりの回廊|별빛 전시관|Starlight gallery
三個世界的旅行者把各自的紀念品擺在同一張桌上。|三个世界的旅行者把各自的纪念品摆在同一张桌上。|三つの世界の旅人が同じ卓にお土産を並べた。|세 세계의 여행자들이 한 탁자에 기념품을 늘어놓았어요.|Travelers from three worlds lay their keepsakes on one table.
交換一枚貝殼|交换一枚贝壳|貝殻を交換する|조개껍데기 교환하기|Trade a shell
帶回了一片會唱歌的葉子。|带回了一片会唱歌的叶子。|歌う葉を持ち帰った。|노래하는 잎을 받아 왔어요.|You bring back a singing leaf.
交換一枚書籤|交换一枚书签|しおりを交換する|책갈피 교환하기|Trade a bookmark
帶回了一枚永遠指向海的指針。|带回了一枚永远指向海的指针。|いつも海を指す針を持ち帰った。|언제나 바다를 가리키는 바늘을 받아 왔어요.|You bring back a needle that always points to the sea.
末班月臺|末班站台|最終ホーム|막차 승강장|Last platform
今晚最後的列車開向新的清晨。|今晚最后的列车开向新的清晨。|今夜最後の列車が新しい朝へ向かう。|오늘 밤 마지막 기차가 새 아침으로 향해요.|The last train of the night heads for daybreak.
送一盞燈回家|送一盏灯回家|灯を家に送る|등불을 집에 보내기|Send a lantern home
燈影落在小屋的窗框上。|灯影落在小屋的窗框上。|灯の影が小屋の窓枠に映った。|오두막 창틀에 등불 그림자가 내려앉았어요.|A lantern’s shadow falls across the cottage window.
讓燈留在車上|让灯留在车上|灯を列車に残す|기차에 등불 남기기|Leave it on the train
下一位旅人上車時，有光替他照路。|下一位旅人上车时，有光替他照路。|次の旅人が乗るころ、灯が道を照らした。|다음 여행자가 탈 때 그 길을 밝혀 줄 거예요.|The lantern lights the next traveler’s way aboard.
霓虹中心區|霓虹中心区|ネオン中央区|네온 중심 지구|Neon Central
舊巷市集|旧巷市集|旧路地市場|옛 골목 시장|Old Alley Market
學院區|学院区|学院区|학원 지구|Academy District
星港娛樂區|星港娱乐区|星港エンタメ区|스타포트 문화 지구|Starport Arts District
綠帶住宅區|绿带住宅区|緑地住宅区|녹지 주거 지구|Greenbelt
海堤外區|海堤外区|外防波堤区|방파제 외곽 지구|Outer Seawall
深海夢遊|深海梦游|深海の夢|심해의 꿈|Ocean Dream
蒸汽夢境|蒸汽梦境|蒸気の夢|증기 꿈|Vapor Dream
聖誕雪屋|圣诞雪屋|雪のクリスマス小屋|크리스마스 산장|Christmas Chalet
巧克力信屋|巧克力信屋|チョコレターの家|초콜릿 편지의 집|Chocolate Letters
薔薇夜宴|蔷薇夜宴|薔薇の夜会|장미의 밤|Rose Nocturne
長桌|长桌|長机|긴 탁자|Long table
圓凳|圆凳|丸椅子|둥근 의자|Stool
書櫃|书柜|本棚|책장|Bookcase
茶几|茶几|ローテーブル|찻상|Tea table
織毯|织毯|織り絨毯|직물 러그|Woven rug
立燈|立灯|フロアランプ|스탠드|Floor lamp
小眠窩|小眠窝|お昼寝かご|낮잠 바구니|Pet bed
星芽盆栽|星芽盆栽|星の芽の鉢|별싹 화분|Star bud
風鈴架|风铃架|風鈴台|풍경대|Chimes
月鏡花|月镜花|月鏡花|달거울꽃|Mirror bloom
燈會紙燈|灯会纸灯|祭りの提灯|축제 종이등|Paper lights
新霓塔|新霓塔|ネオン塔|네온 타워|Neon Tower
夢境水晶|梦境水晶|夢の水晶|꿈의 수정|Dream crystal
跟著時間|跟着时间|時刻に合わせる|시간에 맞추기|Local time
晴空|晴空|晴れ|맑음|Clear
黃昏|黄昏|夕暮れ|저녁놀|Sunset
雨天|雨天|雨|비|Rain
夜晚|夜晚|夜|밤|Night
雪景|雪景|雪|눈|Snow
小貓|小猫|子猫|고양이|Kitten
小狐狸|小狐狸|子ぎつね|아기 여우|Fox cub
不顯示|不显示|非表示|숨김|Hide
新霓市|新霓市|新霓市|신니시|Neon City
3D 房間|3D 房间|3Dルーム|3D 방|3D room
從新霓市帶回一枚行政區章。|从新霓市带回一枚行政区章。|ネオンシティから区のスタンプを持ち帰った。|네온시에서 지구 도장을 가져왔어요.|You brought a district stamp from Neon City.
新霓市海岸線|新霓市海岸线|ネオンシティ海岸線|네온시 해안선|Neon City Coast
搭環線電車，走訪六區，接下城市委託。|搭环线电车，走访六区，接下城市委托。|環状線に乗って六つの街を巡り、依頼に挑戦。|순환 열차로 여섯 지구를 여행하며 의뢰를 맡아 보세요.|Ride the loop, explore six districts and take on local jobs.
城市存檔無法辨識，請先備份並更新餘溫。|城市存档无法辨识，请先备份并更新余温。|街の記録を読めません。バックアップしてからアプリを更新してください。|도시 기록을 읽을 수 없어요. 먼저 백업한 뒤 앱을 업데이트하세요.|Unrecognized city save. Back up your data before updating WARMTH.
無法載入海岸線。請檢查連線或重新下載離線資源。|无法加载海岸线。请检查连接或重新下载离线资源。|海岸線を開けません。接続を確認するか、オフライン用データを再取得してください。|해안선을 열 수 없어요. 연결을 확인하거나 오프라인 자료를 다시 받아 주세요.|Unable to open the Coast. Check the connection or download offline files again.
從立體房間帶回一枚主題章。|从立体房间带回一枚主题章。|立体ルームからテーマスタンプを持ち帰った。|입체 방에서 테마 도장을 가져왔어요.|You brought a theme stamp from a 3D room.
路線|路线|路線|경로|Routes
集章冊|集章册|スタンプ帳|도장첩|Stamps
小屋|小屋|小屋|오두막|Cottage
旅途手帳|旅途手账|旅の手帳|여행 수첩|Travel Journal
切換世界線|切换世界线|世界線を切り替える|세계선 전환|Switch worldline
換線|换线|切替|전환|Switch
和同一位旅伴，走進不同的故事。|和同一位旅伴，走进不同的故事。|同じ旅の仲間と、異なる物語へ。|같은 동행자와 서로 다른 이야기로 떠나요.|One companion, many stories.
夢境|梦境|夢|꿈|Dreams
選一條世界線，再決定是否收藏。|选一条世界线，再决定是否收藏。|世界線を選んでから保存を決めてください。|세계선을 고른 후 수집할지 결정하세요.|Pick a worldline before deciding whether to keep it.
尚未收藏，請確認收進這條世界線。|尚未收藏，请确认收进这条世界线。|この世界線への保存を確認してください。|이 세계선에 수집할지 확인하세요.|Confirm to add this stamp to the selected worldline.
先略過|先跳过|今は見送る|건너뛰기|Skip for now
選一條世界線|选一条世界线|世界線を選ぶ|세계선 선택|Choose a worldline
旅伴|旅伴|旅の仲間|동행자|Companion
全部角色|全部角色|すべてのキャラ|모든 캐릭터|All characters
平行世界|平行世界|パラレルワールド|평행 세계|Parallel world
繼續旅行|继续旅行|旅を続ける|여행 계속하기|Continue trip
首次出發|首次出发|初出発|첫 출발|First departure
還沒開始旅行|还没开始旅行|まだ旅をしていません|아직 떠나지 않았어요|Your first trip awaits
還沒有可用的旅伴|还没有可用的旅伴|旅の仲間が見つかりません|함께할 동행자가 없어요|No companions available
新增一條空白線，或回到夢境選擇要恢復的旅程。|新增一条空白线，或回到梦境选择要恢复的旅程。|空の世界線を作るか、夢で以前の旅を復元できます。|빈 세계선을 만들거나 꿈에서 이전 여행을 복원하세요.|Create a blank worldline or restore an archived trip in Dreams.
請先在聊天中建立角色，或檢查是否暫停、隱藏或封鎖了角色。|请先在聊天中建立角色，或检查是否暂停、隐藏或封锁了角色。|チャットでキャラを作成するか、一時停止、非表示、ブロックの設定を確認してください。|채팅에서 캐릭터를 만들거나 일시 중지, 숨김 및 차단 설정을 확인하세요.|Create a character in chat or check paused, hidden and blocked contacts.
每條線各自保存印章、小屋和短記。未經選取，這些內容不會進入聊天。|每条线各自保存印章、小屋和短记。未经选取，这些内容不会进入聊天。|スタンプ、小屋、メモは世界線ごとに保存します。選択しない限りチャットには入りません。|도장, 집, 메모는 세계선마다 따로 저장돼요. 선택하기 전에는 채팅에 들어가지 않아요.|Each worldline has its own stamps, cottage and notes. Nothing goes into chat without your choice.
世界線名稱|世界线名称|世界線の名前|세계선 이름|Worldline name
例如，追風的夏天|例如，追风的夏天|例、風を追いかけた夏|예를 들어 바람을 쫓던 여름|Summer chasing the wind
也會在「我的夢」新增一條空白世界線。沿用角色設定，不複製聊天或記憶，不會呼叫模型。|也会在「我的梦」新增一条空白世界线。沿用角色设定，不复制聊天或记忆，不会呼叫模型。|「私の夢」にも空の世界線を作ります。キャラ設定を使います。会話や記憶はコピーせず、モデルも呼び出しません。|‘나의 꿈’에 빈 세계선도 만들어요. 캐릭터 설정을 쓰며 대화와 기억을 복사하거나 모델을 호출하지 않아요.|Adds a blank worldline to My Dreams using this character’s settings. No chats or memories are copied. No model runs.
進入夢境|进入梦境|夢に入る|꿈으로 이동|Open Dreams
行旅路線|行旅路线|旅の路線|여행 경로|Travel routes
抵達終點|抵达终点|完走|도착|Finished
從其他世界帶回印章|从其他世界带回印章|他の世界のスタンプ|다른 세계의 도장|Stamps from other worlds
在「今日生活」選擇帶回地區章。|在「今日生活」选择带回地区章。|「今日の生活」で区のスタンプを選べます。|‘오늘 생활’에서 지구 도장을 가져오세요.|Pick up a district stamp in Today’s Life.
在房間的更多選單帶回主題章。需要 WebGL。|在房间的更多菜单带回主题章。需要 WebGL。|部屋のその他メニューでテーマスタンプを取得。WebGLが必要です。|방의 더 보기에서 테마 도장을 가져오세요. WebGL이 필요해요.|Get a theme stamp from More in the room. Requires WebGL.
旅行不會改寫其他遊戲的角色、位置和資產。|旅行不会改写其他游戏的角色、位置和资产。|他のゲームのキャラ、位置、資産は変更されません。|다른 게임의 캐릭터, 위치, 자산은 바뀌지 않아요.|Trips leave characters, locations and items in other games untouched.
接下來怎麼走？|接下来怎么走？|次はどう進む？|어디로 갈까요?|Which way next?
勾號代表已走過。可以改走另一條路，原來的印章都會保留。|勾号代表已走过。可以改走另一条路，原来的印章都会保留。|チェックは訪問済みです。別の道を選んでもスタンプは残ります。|체크 표시는 이미 간 길이에요. 다른 길로 가도 도장은 남아요.|A tick marks a previous choice. Try another path and keep your stamps.
依地區篩選|依地区筛选|地域で絞り込む|지역 필터|Filter by region
全部地區|全部地区|すべての地域|모든 지역|All regions
這裡還沒有印章。走一段路，你就能帶回第一枚。|这里还没有印章。走一段路，你就能带回第一枚。|まだスタンプがありません。ひと駅進むと最初の一枚が届きます。|아직 도장이 없어요. 한 정거장만 가도 첫 도장을 받아요.|Travel one stop to collect your first stamp.
可在小屋擺放|可在小屋摆放|小屋に飾れます|오두막에 배치 가능|Ready for your cottage
旅行短記|旅行短记|旅のメモ|여행 메모|Travel note
只存到這條世界線的手帳。清空再儲存可移除短記。|只存到这条世界线的手账。清空再保存可移除短记。|この世界線の手帳だけに保存します。空にして保存するとメモが消えます。|이 세계선 수첩에만 저장해요. 비우고 저장하면 메모가 지워져요.|Saved only in this worldline’s journal. Clear and save to remove the note.
這枚已收藏，留下的是第一次到訪的日期和短記。|这枚已收藏，留下的是第一次到访的日期和短记。|取得済みです。初回訪問の日付とメモを残しました。|이미 수집했어요. 첫 방문 날짜와 메모를 남겼어요.|Already collected. The date and note from your first visit are preserved.
`.trim().split('\n');
const dict=new Map(rows.map(row=>{const fields=row.split('|');return [fields[0],fields];}));
export const lang=()=>globalThis.WarmthI18n?.lang()||'zh-Hant';
export function t(key) {
  const index=['zh-Hant','zh-Hans','ja','ko','en'].indexOf(lang());
  return index>0 && dict.get(key)?.[index] || key;
}
