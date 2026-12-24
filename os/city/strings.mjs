import {t as base,lang} from '../voyage/strings.mjs';
const rows=`
帶回手帳|带回手帐|旅の手帳へ|여행 수첩으로|Take to journal
離場並選世界線|离场并选世界线|退出して世界線を選ぶ|나가서 세계선 선택|Leave and choose a timeline
離場後，兩分鐘內選一條世界線，再確認收藏地區章。|离场后，两分钟内选一条世界线，再确认收藏地区章。|退出後、2分以内に世界線を選び、地区スタンプの保存を確定してください。|나간 후 2분 안에 세계선을 선택하고 지역 스탬프 저장을 확인하세요.|After leaving, choose a timeline and confirm the district stamp within two minutes.
只帶回這個地區，不含群名、成員或會合紀錄。原有印章和短記不會被覆蓋。|只带回这个地区，不含群名、成员或会合记录。原有印章和短记不会被覆盖。|移すのは地区名だけです。グループ名、メンバー、合流の記録は含みません。以前のスタンプやメモはそのままです。|지역 이름만 가져옵니다. 그룹 이름, 멤버, 만남 기록은 제외하며 기존 스탬프와 메모는 그대로 유지됩니다.|Only the district is carried over. Group names, members and meetup records stay private. Existing stamps and notes stay intact.
離場會收回邀請和訊號。回到本場需重新入場。|离场会收回邀请和信号。回到本场需重新入场。|退出すると招待と合図は取り消されます。戻るにはもう一度入場してください。|나가면 초대와 신호가 취소됩니다. 돌아오려면 다시 입장하세요.|Leaving withdraws invitations and signals. You can rejoin while the session is open.
無法帶回。請先回到手帳確認身分或處理待收藏的印章。|无法带回。请先回到手帐确认身份或处理待收藏的印章。|手帳に戻り、プロフィールと受け取り待ちのスタンプを確認してください。|수첩으로 돌아가 프로필과 보류 중인 스탬프를 확인하세요.|Return to the journal to check your profile or a pending stamp.
月臺花園|月台花园|ホームの花園|승강장 정원|Platform garden
我種的花|我种的花|自分の花|내가 심은 꽃|My flowers
曙光鈴|曙光铃|朝の鈴|새벽종|Dawn bell
金星菊|金星菊|星の菊|금별국화|Star daisy
薄暮鳶尾|薄暮鸢尾|宵のアヤメ|저녁붓꽃|Dusk iris
確認種下|确认种下|この花を植える|꽃 심기 확인|Confirm planting
確認收回|确认收回|取り下げる|회수 확인|Confirm removal
收回這盆花|收回这盆花|この花を取り下げる|이 꽃 회수|Remove this plant
離場後，在群組同行大廳打開「我種的花」就能收回。退群時會一併移除。|离场后，在群组同行大厅打开“我种的花”就能收回。退群时会一并移除。|退出後は同行ロビーの「自分の花」から取り下げられます。グループを抜けると自動的に消えます。|나간 뒤 동행 로비의 ‘내가 심은 꽃’에서 회수할 수 있어요. 그룹을 탈퇴하면 사라져요.|After your outing, open My flowers in the lobby to remove a plant. Leaving the group removes your plants.
花圃已更新，請重新選擇。|花圃已更新，请重新选择。|花壇が変わりました。選び直してください。|화단이 바뀌었어요. 다시 골라 주세요.|The garden changed. Please choose again.
這盆花會留到下次同行。只有本場開場時的群友才能在同行中看到花種與數量。|这盆花会留到下次同行。只有本场开场时的群友才能在同行中看到花种与数量。|花は次の同行にも残ります。この回の開始時にいたグループメンバーだけが、同行中に花の種類と数を見ることができます。|다음 동행에도 꽃이 남아요. 이번 동행을 시작할 때 그룹에 있던 사람만 동행 중 꽃의 종류와 수를 볼 수 있어요.|The plant stays for future outings. Only people in the group when this outing opened can see its variety and count during outings.
不列種植者姓名。人少時，群友仍可能猜到是誰種的。|不列种植者姓名。人少时，群友仍可能猜到是谁种的。|植えた人の名前は出ませんが、少人数では誰が植えたか分かることがあります。|이름은 표시되지 않지만 인원이 적으면 누가 심었는지 짐작할 수 있어요.|Names are hidden. In a small group, others might still guess who planted it.
走到月臺就可以種花。每人每站一盆。|走到月台就可以种花。每人每站一盆。|ホームに着いたら、駅ごとに一人一鉢まで植えられます。|승강장에 도착하면 역마다 한 사람당 한 화분씩 심을 수 있어요.|Walk to a platform to plant a flower. One plant per person at each station.
選一種花，下一步確認分享範圍。每人每站一盆。|选一种花，下一步确认分享范围。每人每站一盆。|好きな花を選び、次の画面で公開範囲を確認します。各駅に一人一鉢まで。|꽃을 고르고 다음 화면에서 공개 범위를 확인하세요. 역마다 한 사람당 한 화분이에요.|Choose a flower, then review who can see it. One plant per person at each station.
只顯示你能看到的花。其他人看到的花圃可能不同。|只显示你能看到的花。其他人看到的花圃可能不同。|あなたが見られる花だけを表示しています。他の人には違う花壇が見える場合があります。|내게 공개된 꽃만 보여요. 다른 사람에게는 다르게 보일 수 있어요.|Only flowers shared with you appear here. Others may see a different garden.
收回後，群友重新整理就看不到這盆花。下次到本站可以重新種植。|收回后，群友重新加载就看不到这盆花。下次到本站可以重新种植。|取り下げるとメンバーの画面を更新した時に消えます。次にこの駅を訪れたときにまた植えられます。|회수하면 그룹 멤버가 새로 고칠 때 이 꽃이 사라져요. 다음에 이 역에서 다시 심을 수 있어요.|The plant disappears when others refresh. You can plant again next time you visit this station.
只有你能查看這份清單。不必等群主開場就能收回。|只有你能查看这份清单。不必等群主开场就能收回。|この一覧は自分だけに表示されます。同行が始まる前でも取り下げられます。|이 목록은 나만 볼 수 있어요. 동행이 없어도 회수할 수 있어요.|Only you see this list. You can remove a plant even when no outing is open.
花已種在月臺。|花已种在月台。|ホームに花を植えました。|승강장에 꽃을 심었어요.|Flower planted on the platform.
已收回這盆花。|已收回这盆花。|花を取り下げました。|꽃을 회수했어요.|Plant removed.
你已在本站種過花。|你已在本站种过花。|この駅にはすでに植えています。|이미 이 역에 꽃을 심었어요.|You already have a plant at this station.
下次可邀請|下次可邀请|次の招待まで|다음 초대까지|Next invite in
六站會合|六站会合|六駅めぐり|여섯 역 만남|Six-station meetup
查看邀請|查看邀请|招待を見る|초대 보기|View invite
收回邀請|收回邀请|招待を取り消す|초대 취소|Withdraw
確認會合|确认会合|合流する|만남 확인|Meet here
發出邀請|发出邀请|ここで招待|초대하기|Invite here
我的站章|我的站章|駅スタンプ|내 역 도장|My stamps
已集到|已收集|取得済み|수집 완료|Collected
尚未集到|尚未收集|未取得|미수집|Missing
請先到月臺|请先到站台|まずホームへ|승강장으로 이동하세요|Go to a platform
打開同行旅人，選六站會合。兩位旅人可以在同一座車站集章。|打开同行旅人，选六站会合。两位旅人可以在同一座车站集章。|同行者から六駅めぐりを選びます。二人で同じ駅のスタンプを集められます。|동행 명단에서 여섯 역 만남을 선택하세요. 두 사람이 같은 역에서 도장을 모을 수 있어요.|Open the travel party and choose Six-station meetup. Two visitors can collect a stamp at the same station.
邀請已失效，請重新查看車站。|邀请已失效，请重新查看车站。|招待は終了しました。駅を確認してください。|초대가 만료됐어요. 역을 다시 확인하세요.|This invitation has ended. Check the stations again.
確認後，雙方各得一枚本站的站章。每站只算一次。|确认后，双方各得一枚本站的站章。每站只算一次。|確認すると二人ともこの駅のスタンプをもらえます。各駅一つまでです。|확인하면 두 사람 모두 이 역의 도장을 받아요. 역마다 한 번만 인정돼요.|Confirm to give both of you this station’s stamp. Each station counts once.
只有你能查看自己的站章。站章只在本場有效。|只有你能查看自己的站章。站章只在本场有效。|今回の同行でのみ有効なスタンプです。自分にだけ見えます。|내 도장은 나만 볼 수 있고 이번 동행에서만 유효해요.|Only you see your stamps. They expire at the end of this outing.
只另存下方站章文字，不含群組或旅人資料。副本在本場結束後仍會保留。|只另存下方站章文字，不含群组或旅人资料。副本在本场结束后仍会保留。|下のスタンプのテキストだけを保存します。グループや旅人の情報は含まれません。同行が終わってもファイルは残ります。|아래 도장 글만 저장해요. 그룹이나 여행자 정보는 포함하지 않아요. 이번 동행이 끝나도 사본은 남아요.|Save only the stamp text below. Group and visitor details stay out of the file. The copy remains after the outing.
站章已更新，請返回並重新預覽。|站章已更新，请返回并重新预览。|スタンプが更新されました。戻ってもう一度確認してください。|도장이 바뀌었어요. 돌아가서 다시 미리 보세요.|Your stamps changed. Go back and preview them again.
正在等人會合。要接受另一張邀請，請先收回自己的邀請。|正在等人会合。要接受另一张邀请，请先收回自己的邀请。|合流を待っています。別の招待を受けるには先に自分の招待を取り消してください。|동행을 기다리고 있어요. 다른 초대를 받으려면 먼저 내 초대를 취소하세요.|Waiting for someone to join. Withdraw your invitation before accepting another.
到同一個月臺，一人發出邀請，另一人確認。搭車和步行都不會自動接受。|到同一个站台，一人发出邀请，另一人确认。搭车和步行都不会自动接受。|同じホームで一人が招待し、もう一人が確認します。移動だけでは招待を受けません。|같은 승강장에서 한 사람이 초대하고 다른 사람이 확인해요. 이동만으로 초대가 수락되지는 않아요.|Meet on the same platform. One person invites and the other confirms. Arriving by train or on foot won’t accept an invitation.
六站都到了！還能陪其他旅人集章。|六站都到了！还能陪其他旅人集章。|六駅制覇！ほかの旅人のスタンプ集めも手伝えます。|여섯 역을 모두 방문했어요! 다른 여행자의 도장 모으기도 도울 수 있어요.|All six stations complete! You can still help other visitors collect stamps.
同一張地圖的旅人都能看到邀請。最長九十秒，移動或離場即收回。|同一张地图的旅人都能看到邀请。最长九十秒，移动或离场即收回。|同じ地図の同行者に招待が見えます。最長90秒で、移動や退出で取り消されます。|같은 지도의 동행자에게 초대가 보여요. 최대 90초 동안 유지되며 이동하거나 나가면 취소돼요.|Your party on this map can see your invitation for up to 90 seconds. Moving or leaving withdraws it.
會合成功，已集到本站的站章。|会合成功，已收集本站的站章。|合流しました。この駅のスタンプを取得しました。|만났어요. 이 역의 도장을 받았어요.|You met up and collected this station’s stamp.
移動會收回目前的會合邀請。繼續嗎？|移动会收回目前的会合邀请。继续吗？|移動すると合流の招待は取り消されます。続けますか？|이동하면 만남 초대가 취소돼요. 계속할까요?|Moving will withdraw your meetup invitation. Continue?
接駁船會送你回到出發的車站。|接驳船会送你回到出发的车站。|連絡船で出発した駅に戻ります。|배를 타고 출발했던 역으로 돌아가요.|The ferry takes you back to the station you left from.
雙岸修復|双岸修复|ふたりの修復|두 사람의 복원|Restore together
起點調查|起点调查|出発地点の調査|출발지 조사|Field survey
開始調查|开始调查|調査する|조사 시작|Start survey
檢查並發出訊號|检查并发出信号|確認して合図を送る|확인하고 신호 보내기|Check and signal
這份修復已完成。|这份修复已完成。|この修復は完了しました。|이미 복원했어요.|Restoration complete.
離開後會清除本次作答。確定返回？|离开后会清除本次作答。确定返回？|今回の解答を消して戻りますか？|돌아가면 이번 답안이 지워져요. 돌아갈까요?|Go back and discard this answer?
等待另一位旅人在起點發出訊號。|等待另一位旅人在起点发出信号。|出発地点にいる仲間の合図を待ちましょう。|출발지에 있는 다른 여행자의 신호를 기다리세요.|Wait for another traveler to signal from the start.
只會顯示同一張地圖上的同行旅人。|只会显示同一张地图上的同行旅人。|同じ地図にいる仲間だけが表示されます。|같은 지도에 있는 일행만 표시돼요.|Only travelers on your map are shown.
各站可轉乘渡船。只有同一張地圖上的人看得見彼此。|各站可转乘渡船。只有同一张地图上的人看得见彼此。|各駅で船に乗れます。お互いの姿が見えるのは同じ地図にいる間だけです。|각 역에서 배로 갈아탈 수 있어요. 같은 지도에 있을 때만 서로 볼 수 있어요.|Board a ferry at any station. You can only see one another on the same map.
從潮音碼頭出發。回程可在任何碼頭返回原車站。|从潮音码头出发。回程可在任何码头返回原车站。|潮音桟橋から出発します。どの桟橋からも元の駅に戻れます。|파도소리 선착장에서 출발해요. 어느 선착장에서든 원래 역으로 돌아갈 수 있어요.|Start at Echo Pier. Any pier can take you back to your original station.
兩人各解一道題。第一人在起點完成調查並留在原地，第二人在修復地點接手。|两人各解一道题。第一人在起点完成调查并留在原地，第二人在修复地点接手。|一人一問ずつ解きます。一人目は出発地点で調査を終えて待機し、二人目は修復場所で引き継ぎます。|두 사람이 한 문제씩 풀어요. 첫 번째 사람은 출발지에서 조사를 마치고 기다리고, 두 번째 사람은 복원 장소에서 이어받아요.|Solve one puzzle each. One traveler completes the survey and stays at the start. The other finishes at the repair site.
訊號最多保留三分鐘。移動、離開或換圖會收回訊號。|信号最多保留三分钟。移动、离开或换图会收回信号。|合図は最長3分間有効です。移動、退出、地図の切り替えで消えます。|신호는 최대 3분간 유지돼요. 이동하거나 나가거나 지도를 바꾸면 취소돼요.|Your signal lasts up to three minutes. Moving, leaving or changing maps cancels it.
修復成果只保留到本場同行結束，不會更動私人手帳。|修复成果只保留到本场同行结束，不会更动私人手帐。|修復の成果は今回の旅が終わるまで残ります。個人の手帳は変わりません。|복원 결과는 이번 동행이 끝날 때까지만 남고 개인 수첩은 바뀌지 않아요.|Repairs last until this outing ends. Your personal journal stays unchanged.
渡船即時出發，所有人使用同一個時鐘。|渡船即时出发，所有人使用同一个时钟。|船はすぐに出発します。全員で同じ時計を使います。|배는 바로 출발해요. 모두 같은 시계를 사용해요.|Ferries leave immediately. Everyone shares the same clock.
到夢境預覽這一則|到梦境预览这一条|夢でこの記録を確認|꿈에서 이 기록 미리 보기|Preview this note in Dream
潮汐列島|潮汐列岛|潮の島々|밀물 군도|Tide Islands
渡船|渡船|渡し船|배|Ferry
修復|修复|修復|복원|Restore
觀察|观察|観察|관찰|Observe
潮汐列島。方向鍵移動，M 開地圖，Esc 返回。|潮汐列岛。方向键移动，M 打开地图，Esc 返回。|潮の島々。矢印キーで移動、Mで地図を開き、Escで戻ります。|밀물 군도. 방향키로 이동하고 M으로 지도를 열어요. Esc로 돌아가요.|Tide Islands. Move with the arrow keys, press M for the map and Esc to go back.
現在的潮位不符，請核對時刻。|当前潮位不符，请核对时间。|潮位が違います。時刻を確認してください。|지금은 물때가 맞지 않아요. 시간을 확인해 주세요.|Check the time. The tide has changed.
請核對觀察地點和紀錄。|请核对观察地点和记录。|観察場所と記録を確認してください。|관찰 장소와 기록을 확인해 주세요.|Check the observation site and your notes.
請先到碼頭。|请先到码头。|先に船着き場へ行ってください。|먼저 선착장으로 가세요.|Head to a pier first.
還差一點，請核對線索後再試。作答已保留。|还差一点，请核对线索后再试。当前答案已保留。|あと一歩です。手がかりを確認して再挑戦できます。解答はそのまま残ります。|거의 다 됐어요. 단서를 확인하고 다시 시도하세요. 답은 그대로 남아 있어요.|Check the clues and try again. Your answers are still here.
轉乘渡船，前往三座離島。|转乘渡船，前往三座离岛。|船に乗り換えて3つの離島へ。|배를 갈아타고 세 섬으로 가요.|Take the ferry to three islands.
接駁船經過十五分鐘的城市時間。海岸線的位置和原有委託都會保留。|接驳船耗时十五分钟城市时间。海岸线的位置和原有委托都会保留。|連絡船は街の時間で15分。海岸での位置と依頼はそのまま残ります。|배로 도시 시간 15분이 걸려요. 해안에서의 위치와 기존 의뢰는 유지돼요.|The crossing takes 15 minutes of city time. Your place on the coast and your current job are saved.
在島上觀察潮汐、修復棲地、繪製航線和拼貼牆畫。可以從任一座碼頭返程。|在岛上观察潮汐、修复栖息地、绘制航线和拼贴壁画。可以从任一座码头返程。|島で潮を観察し、生息地を整え、航路を描いて壁画を作りましょう。どの船着き場からでも戻れます。|섬에서 물때를 살피고 서식지 복원, 항로 그리기, 벽화 맞추기를 해 보세요. 어느 선착장에서나 돌아갈 수 있어요.|Observe the tides, restore habitats, chart routes and tile murals. Return from any pier.
繼續上次的列島進度|继续上次的列岛进度|前回の島旅を続ける|섬 여행 이어서 하기|Resume your island trip
搭船出發|搭船出发|船に乗る|배 타기|Set sail
低潮|低潮|干潮|간조|Low tide
漲潮|涨潮|上げ潮|밀물|Rising
滿潮|满潮|満潮|만조|High tide
退潮|退潮|引き潮|썰물|Falling
潮音埠|潮音埠|潮音港|파도소리항|Echo Port
潮音碼頭|潮音码头|潮音桟橋|파도소리 선착장|Echo Pier
拾潮站|拾潮站|潮拾いの駅|물결 관찰소|Tide Station
潮池棧道|潮池栈道|潮だまりの木道|조수 웅덩이 산책로|Tide Pool Walk
海圖工房|海图工房|海図工房|해도 공방|Chart Workshop
霧笛塔|雾笛塔|霧笛の塔|안개 나팔탑|Foghorn Tower
貝彩工坊|贝彩工坊|貝彩工房|조개빛 공방|Shell Studio
音階長廊|音阶长廊|音階回廊|음계 회랑|Scale Gallery
燕鷗岬|燕鸥岬|アジサシ岬|제비갈매기곶|Tern Point
白瓷灣|白瓷湾|白磁湾|백자만|Porcelain Bay
白瓷碼頭|白瓷码头|白磁桟橋|백자 선착장|Porcelain Pier
河口小屋|河口小屋|河口の小屋|강어귀 오두막|Estuary Hut
紅樹沙洲|红树沙洲|マングローブの砂州|맹그로브 모래톱|Mangrove Bar
帆布圖室|帆布图室|帆布の製図室|돛천 제도실|Canvas Chart Room
窯火浮標|窑火浮标|窯火のブイ|가마불 부표|Kiln Buoy
練土場|练土场|土練り場|흙 반죽터|Clay Yard
瓷磚廣場|瓷砖广场|タイル広場|타일 광장|Tile Plaza
青花亭|青花亭|染付のあずまや|청화정|Cobalt Pavilion
風織丘|风织丘|風織の丘|바람결 언덕|Windweave Hill
風織碼頭|风织码头|風織桟橋|바람결 선착장|Windweave Pier
蘆葦站|芦苇站|ヨシの駅|갈대 관찰소|Reed Station
潮汐草原|潮汐草原|潮の草原|물결 초원|Tidal Meadow
風向工房|风向工房|風向工房|풍향 공방|Wind Workshop
引航風車|引航风车|水先の風車|길잡이 풍차|Pilot Windmill
染料花圃|染料花圃|染めの花畑|염료 꽃밭|Dye Garden
織風牆|织风墙|風織の壁|바람결 벽|Windweave Wall
雲梯瞭望台|云梯瞭望台|雲はしごの展望台|구름사다리 전망대|Sky Ladder Lookout
渡口|渡口|船着き場|나루터|Landing
自然教室|自然教室|自然教室|자연 교실|Nature center
棲地|栖息地|生息地|서식지|Habitat
海圖室|海图室|海図室|해도실|Chart room
航標|航标|航路標識|항로 표지|Beacon
材料所|材料所|資材置き場|재료실|Supplies
展牆|展墙|展示壁|전시 벽|Mural
觀景點|观景点|眺望スポット|전망대|Lookout
棲地調查員|栖息地调查员|生息地調査員|서식지 조사원|Habitat surveyor
航線繪圖員|航线绘图员|海図製作者|항로 제도사|Chart maker
拼磚師|拼砖师|タイル職人|타일 공예가|Mosaic artist
潮池圖鑑|潮池图鉴|潮だまり図鑑|조수 웅덩이 도감|Tide Pool Guide
白瓷灣航標|白瓷湾航标|白磁湾の航路標識|백자만 항로 표지|Porcelain Beacon
織風牆拼畫|织风墙拼画|風織の壁のモザイク|바람결 벽 모자이크|Windweave Mosaic
紅樹林圖鑑|红树林图鉴|マングローブ図鑑|맹그로브 도감|Mangrove Guide
風織丘航標|风织丘航标|風織の丘の航路標識|바람결 언덕 항로 표지|Windweave Beacon
音階長廊拼畫|音阶长廊拼画|音階回廊のモザイク|음계 회랑 모자이크|Scale Gallery Mosaic
蘆葦圖鑑|芦苇图鉴|ヨシ原図鑑|갈대밭 도감|Reed Bed Guide
潮音埠航標|潮音埠航标|潮音港の航路標識|파도소리항 항로 표지|Echo Beacon
瓷磚廣場拼畫|瓷砖广场拼画|タイル広場のモザイク|타일 광장 모자이크|Tile Plaza Mosaic
潮花蟹|潮花蟹|シオハナガニ|밀물꽃게|Tideflower crab
星點螺|星点螺|ホシマキガイ|별무늬고둥|Star snail
雨傘葵|雨伞葵|カサイソギンチャク|우산말미잘|Umbrella anemone
紅帆鷺|红帆鹭|アカホサギ|붉은돛왜가리|Redsail heron
鏡葉樹|镜叶树|カガミバノキ|거울잎나무|Mirrorleaf tree
跳石魚|跳石鱼|イワトビウオ|돌망둑|Rockskipper
葦笛鳥|苇笛鸟|ヨシブエドリ|갈대피리새|Reed piper
燈心蜻蜓|灯心蜻蜓|トウシントンボ|등심지잠자리|Wick dragonfly
橙尾蝶|橙尾蝶|ミカンオチョウ|귤빛꼬리나비|Orangetail butterfly
兩隻鉗子，橫著走|两只钳子，横着走|はさみが2本、横に歩く|집게가 두 개이고 옆으로 걸어요|Two claws, walks sideways
帶著螺旋的殼|带着螺旋的壳|渦巻きの殻を背負う|나선형 껍데기를 지녀요|Carries a spiral shell
花瓣似的觸手隨水擺動|花瓣似的触手随水摆动|花びらに似た触手が水に揺れる|꽃잎 같은 촉수가 물결을 따라 흔들려요|Petal-like tentacles sway in the water
細長雙腳，嘴像長矛|细长双脚，嘴像长矛|細い長い脚と槍のようなくちばし|가늘고 긴 두 다리와 창 같은 부리가 있어요|Long legs and a spear-shaped bill
葉背銀亮，氣根伸出泥面|叶背银亮，气根伸出泥面|葉の裏が銀色で、気根が泥から出る|잎 뒷면이 은빛이고 공기뿌리가 진흙 위로 나와요|Silvery under the leaves, aerial roots rise from mud
眼睛長在頭頂，用鰭爬行|眼睛长在头顶，用鳍爬行|目が頭の上にあり、ひれで這う|머리 위에 눈이 있고 지느러미로 기어요|Eyes on top of the head, crawls on fins
翅膀有羽毛，嘴短而尖|翅膀有羽毛，嘴短而尖|羽毛に覆われた翼、短くとがったくちばし|깃털 달린 날개와 짧고 뾰족한 부리가 있어요|Feathered wings, short pointed beak
四片透明翅膀，飛行時能懸停|四片透明翅膀，飞行时能悬停|透明な羽が4枚、空中で静止できる|투명한 날개 네 장으로 공중에 멈춰 있어요|Four clear wings, can hover in flight
寬闊的花翅，吸蜜時伸出捲管|宽阔的花翅，吸蜜时伸出卷管|幅広い模様のある羽、巻いた口を伸ばして蜜を吸う|넓은 무늬 날개가 있고 꿀을 빨 때 말린 관을 펴요|Broad patterned wings, unrolls a tube to sip nectar
向上|向上|上向き|위쪽|Up
向右|向右|右向き|오른쪽|Right
向下|向下|下向き|아래쪽|Down
向左|向左|左向き|왼쪽|Left
潮池邊有一串米粒大的泡泡。潮花蟹側身鑽進石縫，留下兩行腳印。|潮池边有一串米粒大的泡泡。潮花蟹侧身钻进石缝，留下两行脚印。|潮だまりの縁に米粒ほどの泡が並ぶ。シオハナガニが横向きに岩の隙間へ潜り、二筋の足跡を残した。|웅덩이 가장자리에 쌀알만 한 거품이 줄지어 있다. 밀물꽃게가 바위틈으로 옆걸음질하며 발자국 두 줄을 남겼다.|Bubbles the size of rice grains line the pool. A tideflower crab slips sideways into a crack, leaving two rows of prints.
潮水順著木尺向上爬。白色浪線剛碰到第三顆銅釘。|潮水顺着木尺向上爬。白色浪线刚碰到第三颗铜钉。|潮が木の物差しを上がっていく。白い波の縁が三つ目の銅釘に触れた。|바닷물이 나무 자를 따라 차오른다. 하얀 물결이 세 번째 구리못에 닿았다.|The tide climbs the wooden gauge. A white crest just touches the third copper nail.
燕鷗把小魚叼回岩棚。高處傳來幼鳥短促的回應。|燕鸥把小鱼叼回岩棚。高处传来幼鸟短促的回应。|アジサシが小魚をくわえて岩棚に戻る。高いところでひなが短く鳴き返した。|제비갈매기가 작은 물고기를 물고 바위턱으로 돌아온다. 높은 곳에서 새끼가 짧게 화답한다.|A tern carries a little fish back to the ledge. A chick chirps once in reply.
霧笛響過兩聲，岩壁下的深色水痕露了出來。|雾笛响过两声，岩壁下的深色水痕露了出来。|霧笛が二度鳴り、岩壁の下に濃い水の跡が現れた。|안개 나팔이 두 번 울리고 절벽 아래 짙은 물자국이 드러났다.|The foghorn sounds twice. A dark tide mark emerges at the foot of the cliff.
跳石魚用鰭撐住身體，在濕潤的泥灘上留下一道淺痕。|跳石鱼用鳍撑住身体，在湿润的泥滩上留下一道浅痕。|イワトビウオがひれで体を支え、湿った干潟に浅い跡を引いた。|돌망둑이 지느러미로 몸을 받치고 젖은 갯벌에 얕은 자국을 남겼다.|Propped up on its fins, a rockskipper draws a shallow line in the wet mud.
一片鏡葉樹的葉子隨水旋轉，銀色的葉背翻了三次。|一片镜叶树的叶子随水旋转，银色的叶背翻了三次。|カガミバノキの葉が流れに回り、銀色の裏が三度光った。|거울잎나무 잎이 물을 따라 돌며 은빛 뒷면을 세 번 내보였다.|A mirrorleaf spins in the current. Its silver underside flashes three times.
青花亭下只剩幾顆石頭露出水面。紅帆鷺在最細的那顆上站穩。|青花亭下只剩几颗石头露出水面。红帆鹭在最细的那颗上站稳。|染付のあずまやの下で水面に残った岩は数個だけ。アカホサギが一番細い岩にしっかり立つ。|청화정 아래 물 위로 드러난 돌은 몇 개뿐이다. 붉은돛왜가리가 가장 가느다란 돌 위에 자리를 잡았다.|Only a few rocks still break the surface below Cobalt Pavilion. A redsail heron balances on the narrowest one.
水退後，岸邊的陶土分出深淺兩層，底下的一層還閃著光。|水退后，岸边的陶土分出深浅两层，底下的一层还闪着光。|潮が引くと岸の陶土が濃淡二層に分かれ、下の層はまだ光っている。|물 빠진 기슭의 찰흙이 짙고 옅은 두 층으로 나뉜다. 아래층은 아직 반짝인다.|The water recedes to reveal two shades of clay along the bank. The lower layer still glistens.
橙尾蝶落在沙地的小水窪邊，翅膀開合得很慢。|橙尾蝶落在沙地的小水洼边，翅膀开合得很慢。|ミカンオチョウが砂の水たまりの縁に降り、ゆっくりと羽を開き閉じする。|귤빛꼬리나비가 모래 위 물웅덩이 가장자리에 내려앉아 천천히 날개를 여닫는다.|An orangetail butterfly lands by a puddle in the sand. Its wings open and close very slowly.
風車轉了半圈，蘆葦也跟著朝東低頭。|风车转了半圈，芦苇也跟着朝东低头。|風車が半回転すると、ヨシもつられて東へこうべを垂れた。|풍차가 반 바퀴 돌자 갈대도 따라서 동쪽으로 고개를 숙였다.|The windmill makes half a turn. The reeds bow to the east.
高處看得見一整片水光，葦笛鳥的歌從草叢裡一段段接上。|高处看得见一整片水光，苇笛鸟的歌从草丛里一段段接上。|高台から一面に水のきらめきが見える。草むらでヨシブエドリの歌が一節ずつつながっていく。|높은 곳에서 보니 물빛이 가득하다. 풀숲에서 갈대피리새의 노랫소리가 한 소절씩 이어진다.|From up here the water shines as far as I can see. The reed pipers pass a tune through the grass, phrase by phrase.
燈心蜻蜓懸停在水溝上方，水面映出另外四片翅膀。|灯心蜻蜓悬停在水沟上方，水面映出另外四片翅膀。|トウシントンボが水路の上で静止し、水面にも四枚の羽が映った。|등심지잠자리가 도랑 위에 멈춰 서자 수면에 또 다른 날개 네 장이 비친다.|A wick dragonfly hovers over the channel. Four more wings appear in the water.
潮水流進岩石間的小池，岸上是觀察海鳥的木屋。|潮水流进岩石间的小池，岸上是观察海鸟的木屋。|潮が岩間の小さな池に流れ込む。岸には海鳥観察の小屋がある。|바닷물이 바위 사이 작은 웅덩이로 흘러들어요. 물가에는 바닷새를 관찰하는 오두막이 있어요.|Tides fill the pools between the rocks. A wooden shelter on shore overlooks the seabirds.
這裡曾用小船運送瓷土。碼頭的藍色屋頂在滿潮時會映進水裡。|这里曾用小船运送瓷土。码头的蓝色屋顶在满潮时会映入水中。|かつて小舟で磁土を運んだ場所。満潮には桟橋の青い屋根が水に映る。|작은 배로 백토를 나르던 곳이에요. 만조가 되면 선착장의 파란 지붕이 물에 비쳐요.|Small boats once carried porcelain clay here. At high tide the water reflects the blue roof on the pier.
織工用風車捲起晾乾的染布，山丘下方是成片的蘆葦。|织工用风车卷起晾干的染布，山丘下方是成片的芦苇。|織り手は乾いた染め布を風車で巻き取る。丘の下は一面のヨシ原。|직공들은 풍차로 다 마른 염색 천을 감아요. 언덕 아래는 온통 갈대밭이에요.|Weavers use windmills to roll up the dyed cloth as it dries. Reeds cover the foot of the hill.
岸邊種下新草，水鳥回到淺池。|岸边种下新草，水鸟回到浅池。|岸に新しい草を植えると水鳥が浅い池に戻ってきた。|물가에 새 풀을 심자 물새들이 얕은 웅덩이로 돌아왔어요.|With new grass along the bank, water birds are back in the shallows.
海上的航標亮起了。|海上的航标亮起来了。|海の航路標識に灯がともった。|바다의 항로 표지에 불이 켜졌어요.|The beacon out at sea lights up.
工坊把完成的拼畫嵌進了展牆。|工坊把完成的拼画嵌进了展墙。|工房の職人が完成したモザイクを展示壁にはめ込んだ。|공방에서 완성한 모자이크를 전시 벽에 끼웠어요.|The studio has set the finished mosaic into the wall.
讀懂三種生物的特徵，將觀察卡配對。|根据三种生物的特征，匹配观察卡。|3種類の生き物を特徴と照らし合わせてください。|관찰 카드의 특징을 세 생물과 짝지어 주세요.|Match the three species to the descriptions on the field cards.
避開礁石，經過兩個浮標再抵達港口。|避开礁石，经过两个浮标再抵达港口。|岩礁を避けてブイを2つ通り、港を目指しましょう。|암초를 피하고 부표 두 개를 거쳐 항구로 가세요.|Avoid the reefs and pass both buoys before reaching port.
轉動四塊彩磚，讓圖案和樣板一致。|转动四块彩砖，让图案和样板一致。|4枚のタイルを回して見本と同じ模様にします。|타일 네 장을 돌려 본보기와 같은 모양을 만드세요.|Turn the four tiles to match the pattern.
旅程日|旅程日|旅の日数|여행일|Day
等到|等到|潮待ち|기다리기|Wait for
三座島嶼由棧橋連接。渡船沿著南岸往返。|三座岛屿由栈桥相连。渡船沿着南岸往返。|3つの島は桟橋でつながり、南岸を船が行き来します。|다리로 이어진 세 섬의 남쪽 해안을 배가 오가요.|Boardwalks link three islands. Ferries run along the south shore.
最近碼頭|最近的码头|最寄りの桟橋|가까운 선착장|Nearest pier
全部|全部|すべて|전체|All
找不到地標。試試其他字詞。|找不到地标。试试其他关键词。|地点が見つかりません。別の言葉で探してください。|장소를 찾을 수 없어요. 다른 말로 검색해 보세요.|No landmarks found. Try another search.
記入觀察簿|记入观察簿|観察帳に記録|관찰장에 기록|Log observation
在指定潮位抵達此處，就能記錄觀察。|在指定潮位到达这里，就能记录观察。|指定の潮位でここに来ると観察を記録できます。|해당 물때에 이곳에 오면 관찰한 내용을 기록할 수 있어요.|Visit at the indicated tide to log your observation.
修復地點|修复地点|修復場所|복원 장소|Restoration site
每十五分鐘一班，只推進城市時間。|每十五分钟一班，只推进城市时间。|15分間隔で出航。街の時間だけが進みます。|15분마다 출발해요. 도시 시간만 흘러요.|Every 15 minutes. Only the city clock advances.
請先到碼頭搭船或返回海岸。|请先到码头乘船或返回海岸。|乗船や海岸への帰還は桟橋からです。|다른 섬이나 해안으로 가려면 선착장으로 가세요.|Go to a pier to take the ferry or return to the coast.
返回海岸線|返回海岸线|海岸に戻る|해안으로 돌아가기|Back to the coast
接駁船會回到原來的海岸位置，經過十五分鐘的城市時間。下次可從這座碼頭繼續。|接驳船会回到原来的海岸位置，耗时十五分钟城市时间。下次可从这座码头继续。|連絡船で元の海岸に戻ります。所要時間は街の時間で15分。次回はこの桟橋から再開できます。|도시 시간 15분 후 원래 해안 위치에 도착해요. 다음 여행은 이 선착장에서 이어갈 수 있어요.|Return to your previous spot on the coast in 15 minutes of city time. Your next visit starts at this pier.
確認返程|确认返程|帰りの船に乗る|돌아가는 배 타기|Take return ferry
島嶼潮汐|岛屿潮汐|島の潮汐|섬의 물때|Island tides
每三小時換一次潮位。可以直接等到需要的潮位，不用在現實中等待。|每三小时换一次潮位。可以直接快进到需要的潮位，无需在现实中等待。|潮位は3時間ごとに変わります。目的の潮位まで街の時間を進められます。|세 시간마다 물때가 바뀌어요. 실제로 기다리지 않고 원하는 물때로 바로 갈 수 있어요.|The tide changes every three hours. Skip straight to the tide you need without waiting in real time.
想調整光線，可以選擇另一個時段。|想调整光线，可以选择其他时段。|明るさを変えるには別の時刻を選びます。|다른 시간대를 골라 빛을 바꿔 보세요.|Choose another time of day to change the light.
島嶼修復|岛屿修复|島の修復|섬 복원|Island restoration
選擇接案地點。要前往其他島嶼，可以走棧橋或搭渡船。|选择接单地点。前往其他岛屿可走栈桥或乘渡船。|依頼を受ける島を選んでください。ほかの島へは桟橋か船で行けます。|의뢰를 받을 섬을 고르세요. 다리를 건너거나 배를 타고 다른 섬에 갈 수 있어요.|Choose where to take a job. Walk the bridges or take a ferry to reach the other islands.
承接委託|接受委托|依頼を受ける|의뢰 받기|Take job
查看現在的委託|查看当前委托|今の依頼を見る|현재 의뢰 보기|View current job
領取工具|领取工具|道具を受け取る|도구 받기|Collect tools
開始修復|开始修复|修復を始める|복원 시작|Start work
指定潮位|指定潮位|必要な潮位|필요한 물때|Tide needed
目前|当前|現在|현재|Now
可以重新承接，工具需重新領取。|可以重新接受委托，需重新领取工具。|依頼は再び受けられます。道具は受け取り直してください。|의뢰를 다시 받을 수 있어요. 도구도 다시 받아야 해요.|You can take the job again. You will need to collect the tools again.
修復完成|修复完成|修復完了|복원 완료|Restoration complete
礁石|礁石|岩礁|암초|Reef
浮標|浮标|ブイ|부표|Buoy
港口|港口|港|항구|Port
水道|水道|水路|물길|Channel
退一步|退一步|一歩戻す|한 칸 뒤로|Undo step
樣板|样板|見本|본보기|Pattern
彩磚|彩砖|タイル|타일|Tiles
旋轉|旋转|回す|돌리기|Rotate
從左下的 1 出發，點相鄰水道，經過兩個 ◆ 到右上 ⚑。不能斜走、重走或穿過 ×。|从左下角的 1 出发，点相邻水道，经过两个 ◆ 到右上角的 ⚑。不能斜走、重复经过或穿过 ×。|左下の1から隣の水路を選び、◆を2つ経由して右上の⚑へ。斜め移動、同じマスの再通過、×の通過はできません。|왼쪽 아래 1에서 이웃한 물길을 눌러 ◆ 두 개를 거쳐 오른쪽 위 ⚑로 가세요. 대각선, 이미 지나간 칸, ×는 갈 수 없어요.|Start at 1 in the lower left. Tap adjacent channels to visit both ◆ and reach ⚑ at the top right. Avoid diagonals, repeat visits and ×.
點一塊彩磚順時針轉動，同一排的另一塊會逆時針轉動。|点一块彩砖让它顺时针转动，同一行的另一块会逆时针转动。|押したタイルは右に、同じ行のもう1枚は左に回ります。|타일을 누르면 시계 방향으로, 같은 줄의 다른 타일은 반시계 방향으로 돌아요.|Tap a tile to turn it clockwise. Its neighbor in the same row turns counterclockwise.
重新開始|重新开始|やり直す|다시 시작|Restart
檢查成果|检查成果|確認する|결과 확인|Check work
觀察簿|观察簿|観察帳|관찰장|Field notes
點選地標查看潮位與路線，抵達後可記錄觀察。|点击地标查看潮位与路线，到达后可记录观察。|地点を選ぶと潮位と道順を確認できます。到着したら観察を記録しましょう。|장소를 눌러 물때와 경로를 확인하고 도착하면 관찰 내용을 기록하세요.|Select a landmark for tides and directions. Record observations when you arrive.
完成的修復|完成的修复|修復の記録|완료한 복원|Completed work
只會將下列記錄另存為虛擬文字檔。刪除手帳時，副本仍會保留。|只会将以下记录另存为虚拟文本文件。删除手帐时，副本仍会保留。|以下の記録だけを仮想テキストファイルに保存します。手帳を削除してもこのコピーは残ります。|아래 기록만 가상 텍스트 파일로 저장해요. 수첩을 지워도 사본은 남아요.|Only the notes below will be saved to a virtual text file. The copy stays if you delete the journal.
點地面或用方向鍵移動。M 開地圖，J 查看修復。拖曳旋轉視角。|点击地面或用方向键移动。M 打开地图，J 查看修复。拖动旋转视角。|地面をタップするか矢印キーで移動。Mで地図、Jで修復を開きます。ドラッグで視点を回せます。|땅을 누르거나 방향키로 이동하세요. M으로 지도, J로 복원을 열고 드래그로 시점을 돌려요.|Tap the ground or use arrow keys to move. Press M for the map and J for jobs. Drag to turn the view.
先承接修復、領取工具，再到指定地點等候潮位。觀察記錄可以在觀察簿另存成檔案。|先接受修复、领取工具，再到指定地点等候潮位。观察记录可以在观察簿另存为文件。|修復を引き受けて道具を受け取り、現地で潮を待ちます。観察帳から記録をファイルに保存できます。|복원 의뢰를 받고 도구를 챙긴 뒤 현장에서 물때를 기다리세요. 관찰장에서 기록을 파일로 저장할 수 있어요.|Take a job, collect tools and wait for the right tide at the site. Use Field notes to save a copy to Files.
離開手帳時進度會保留。想回海岸線，請從最近碼頭選擇返程。|离开手帐时进度会保留。想回海岸线，请在最近的码头选择返程。|手帳を閉じても進み具合は残ります。海岸に戻るには最寄りの桟橋で帰りの船を選んでください。|수첩을 닫아도 진행 상황이 남아요. 가장 가까운 선착장에서 해안으로 가는 배를 탈 수 있어요.|Your progress stays when you close the journal. To return to the coast, take the return ferry at the nearest pier.
每日窗|每日窗|本日の窓|오늘의 창|Daily window
橫列|横行|行|행|Row
直行|竖列|列|열|Column
未決定|未决定|未定|미정|Undecided
留白|留白|白|비우기|Blank
上色|上色|塗る|칠하기|Fill
已點亮|已点亮|点灯済み|불이 켜졌어요|Lit
車站光窗|车站光窗|駅の光窓|역의 빛창|Station windows
常駐街區|常驻街区|常設の街区|상설 거리|Shared district
街區已暫停|街区已暂停|街区は休止中|거리가 일시 정지됐어요|District paused
等群主開啟街區|等待群主开启街区|グループ管理者の開始待ち|그룹장이 열면 시작돼요|The group owner can open the district
選一扇窗。每人拼一列也能完成，拼好的圖案會出現在同行的車站。|选一扇窗。每人拼一行也能完成，拼好的图案会出现在同行的车站。|窓を選んで一行ずつ組み立てましょう。できた模様は同行中の駅に飾られます。|창을 골라 한 줄씩 맞춰 보세요. 완성한 무늬는 동행 지도 속 역에 걸려요.|Choose a window. Work on a row at a time. Your pattern will appear at the station on group trips.
每日窗在臺灣時間午夜換題。固定六站持續保留。|每日窗在台湾时间午夜换题。固定六站持续保留。|本日の窓は台湾時間の午前0時に交代します。6駅の常設窓は残ります。|매일 대만 시간 자정에 새 창이 열려요. 여섯 역의 고정 창은 그대로 남아요.|The daily puzzle changes at midnight in Taiwan. All six permanent windows stay.
近七天|近七天|過去7日|지난 7일|Past 7 days
暫停街區|暂停街区|街区を休止|거리 일시 정지|Pause district
在六座車站一起拼光窗。無須同時上線，不會進入同行或分享位置。|在六座车站一起拼光窗。无需同时上线，不会进入同行或分享位置。|6駅の光窓をみんなで作ります。別々の時間でも参加でき、同行への参加や位置の共有はありません。|여섯 역에 빛창을 함께 만들어요. 동시에 접속할 필요가 없고 동행에 참여하거나 위치를 공유하지 않아요.|Make windows together across six stations, at your own pace. This does not join a trip or share your position.
群內現在和以後的成員都能看見成品，不顯示作者。個人手帳不受影響。|群内现在和以后的成员都能看见成品，不显示作者。个人手帐不受影响。|作品は作者名なしで今後参加する人を含むグループ全員に表示されます。個人の手帳は変わりません。|현재와 미래의 그룹원 모두에게 작성자 없이 작품이 보여요. 개인 수첩은 그대로예요.|Current and future members can see the work without author names. Your personal journal stays private.
恢復街區|恢复街区|街区を再開|거리 다시 열기|Resume district
開啟街區|开启街区|街区を開く|거리 열기|Open district
已安裝|已安装|設置済み|설치 완료|Installed
在今天的同行地圖，這扇窗會和車站的固定窗一起展出。|在今天的同行地图，这扇窗会和车站的固定窗一起展出。|今日の同行マップで、この窓は駅の常設窓と一緒に展示されます。|오늘의 동행 지도에서 이 창을 역의 고정 창과 함께 볼 수 있어요.|This window is on today’s group map alongside the station’s permanent window.
下次一起走到這座車站，就能看見光窗。|下次一起走到这座车站，就能看见光窗。|次の同行で駅を訪れると光窓が見られます。|다음 동행 때 역을 방문하면 이 창을 볼 수 있어요.|Visit the station on your next group trip to see the window.
回到街區|回到街区|街区に戻る|거리로 돌아가기|Back to district
提示有衝突，請檢查亮起邊框的行列。|提示有冲突，请检查高亮的行列。|ヒントと一致しません。枠の付いた行や列を確認してください。|힌트와 맞지 않아요. 테두리가 표시된 줄을 확인해 주세요.|Check the outlined line. It conflicts with a clue.
符合的排法|符合的排法|可能な並べ方|가능한 배열|Possible layouts
點格子切換上色、留白和未決定。打勾的橫列已由群組裝好。|点格子切换上色、留白和未决定。打勾的行已由群组装好。|マスを押して塗る・白・未定を切り替えます。チェック付きの行は設置済みです。|칸을 눌러 칠하기, 비우기, 미정을 바꿔요. 체크된 줄은 설치됐어요.|Tap a tile to switch between filled, blank and undecided. Check marks show installed rows.
讀提示|读提示|遊び方|힌트 읽는 법|Read clues
復原|撤销|元に戻す|실행 취소|Undo
提示|提示|ヒント|힌트|Hint
完成至少一橫列再預覽。未送出的格子只留在這個視窗。|完成至少一行再预览。未提交的格子只留在这个窗口。|一行以上完成したら確認できます。送信前のマスはこの画面だけに残ります。|한 줄 이상 마친 뒤 미리 보세요. 제출 전까지는 이 창에만 남아요.|Finish a row to preview. Unsent tiles stay in this window.
預覽安裝|预览安装|設置の確認|설치 미리 보기|Preview
數字是連續上色的格數。|数字是连续上色的格数。|数字は続けて塗るマスの数です。|숫자는 연속으로 칠할 칸 수예요.|Each number counts connected colored tiles.
左邊從左到右，上方從上到下。兩段之間至少留一格空白。|左边从左到右，上方从上到下。两段之间至少留一格空白。|左の数字は左から右へ、上の数字は上から下へ読みます。各まとまりの間を1マス以上空けます。|왼쪽 숫자는 왼쪽에서 오른쪽으로, 위 숫자는 위에서 아래로 읽어요. 묶음 사이에 한 칸 이상 비워요.|Read rows from left to right and columns from top to bottom. Leave at least one blank between runs.
例如 2 和 1 代表兩格連在一起，隔開後再上一格顏色。0 代表整行留白。|例如 2 和 1 代表两格连在一起，隔开后再上一格颜色。0 代表整行留白。|2と1なら2マス続けて塗り、間を空けてもう1マス塗ります。0なら全部空白です。|예를 들어 2와 1은 두 칸을 이어 칠하고 띄운 뒤 한 칸을 더 칠해요. 0은 줄 전체를 비워요.|For 2 and 1, color two adjacent tiles, leave a gap and color one more. A zero means the whole line is blank.
留白也要標記。按提示會指出一個由目前線索可確定的格子。|留白也要标记。按提示会指出一个由目前线索可确定的格子。|空白も指定します。ヒントを押すと、今の手がかりから確定できるマスを一つ示します。|빈칸도 표시하세요. 힌트를 누르면 지금 단서로 확정할 수 있는 칸 하나를 알려 줘요.|Mark the blanks too. A hint shows one tile you can deduce from the current clues.
繼續拼|继续拼|続ける|계속 맞추기|Keep working
這裡只收錄有人安裝過的每日窗。|这里只收录有人安装过的每日窗。|一行以上設置した日の窓だけを表示します。|한 줄이라도 설치된 오늘의 창만 모아 놓았어요.|Only daily windows with installed rows appear here.
目前沒有紀錄。|目前没有记录。|まだ記録がありません。|아직 기록이 없어요.|Nothing here yet.
離開這扇窗|离开这扇窗|この窓を閉じる|이 창 닫기|Leave this window
這次尚未送出的格子會清除，已安裝的橫列會保留。|这次尚未提交的格子会清除，已安装的行会保留。|未送信のマスは消えます。設置した行は残ります。|제출하지 않은 칸은 지워져요. 설치한 줄은 남아요.|Unsent tiles will be cleared. Installed rows will stay.
放棄草稿|放弃草稿|下書きを破棄|초안 버리기|Discard draft
只安裝上列完成的橫列。確認後無法取下。|只安装以上完成的行。确认后无法取下。|上にある完成した行だけを設置します。確定すると取り外せません。|위에 표시된 완성한 줄만 설치해요. 확인 후에는 뗄 수 없어요.|Only the rows listed above will be installed. Once confirmed, they cannot be removed.
確認安裝|确认安装|設置を確定|설치 확인|Confirm installation
開啟後，成員可以隨時到大廳拼窗。同行結束後，群組進度仍會保留。|开启后，成员可以随时到大厅拼窗。同行结束后，群组进度仍会保留。|開くとメンバーはいつでもロビーで組み立てられます。同行の終了後も進み具合は残ります。|열면 그룹원이 언제든 로비에서 창을 만들 수 있어요. 동행이 끝나도 진행 상황은 남아요.|Once open, members can work in the lobby at any time. Group progress survives the end of a trip.
所有車站光窗會暫時隱藏，其他人的草稿可能會清除。恢復後可以接著拼。|所有车站光窗会暂时隐藏，其他人的草稿可能会清除。恢复后可以接着拼。|すべての窓を一時的に隠します。他の人の下書きが消える場合があります。再開後は続きを作れます。|모든 역의 창을 잠시 숨겨요. 다른 사람의 초안이 지워질 수 있어요. 다시 열면 이어서 만들 수 있어요.|All station windows will be hidden. Members may lose unsent drafts. Resume to continue building.
更換群主時會暫停。解散群組後會移除作品。|更换群主时会暂停。解散群组后会移除作品。|管理者が変わると休止します。グループを解散すると作品は削除されます。|그룹장이 바뀌면 잠시 닫혀요. 그룹을 해산하면 작품이 사라져요.|Changing the group owner pauses the district. Disbanding the group removes the work.
確認開啟|确认开启|開始を確定|열기 확인|Confirm opening
確認暫停|确认暂停|休止を確定|일시 정지 확인|Confirm pause
街區已開啟|街区已开启|街区を開きました|거리가 열렸어요|District open
權限已更新，請重新選窗。|权限已更新，请重新选窗。|権限が更新されました。窓を選び直してください。|권한이 변경됐어요. 창을 다시 선택하세요.|Access changed. Choose a window again.
每日窗已換題，請重新選窗。|每日窗已换题，请重新选窗。|本日の窓が変わりました。選び直してください。|오늘의 창이 바뀌었어요. 창을 다시 선택하세요.|The daily window changed. Choose a window again.
橫列已安裝。|已安装整行。|設置しました。|줄을 설치했어요.|Rows installed.
群友已安裝新橫列，請再核對。|群友已安装新行，请再核对。|仲間が行を設置しました。もう一度確認してください。|그룹원이 줄을 설치했어요. 다시 확인하세요.|A member added a row. Please review your work again.
目前沒有街區權限。|目前没有街区权限。|現在この街区を利用できません。|지금은 이 거리에 접근할 권한이 없어요.|You do not have access to this district.
請由群主開啟街區。|请由群主开启街区。|管理者に街区を開いてもらってください。|그룹장이 거리를 열어야 해요.|The group owner needs to open the district.
街區已更新，請重新選窗。|街区已更新，请重新选窗。|街区が更新されました。窓を選び直してください。|거리가 변경됐어요. 창을 다시 선택하세요.|The district changed. Choose a window again.
橫列與提示不符，請重新讀取。|该行与提示不符，请重新加载。|行がヒントと一致しません。再読み込みしてください。|줄과 힌트가 맞지 않아요. 새로 불러오세요.|The row does not match the clues. Reload the puzzle.
你的顯示名稱|你的显示名称|あなたの表示名|내 표시 이름|Your display name
顯示名稱已變更，請重新確認。|显示名称已变更，请重新确认。|表示名が変わりました。もう一度確認してください。|표시 이름이 변경됐어요. 다시 확인하세요.|Your display name changed. Review it again.
重新讀取|重新读取|再読み込み|다시 읽기|Reload
終點|终点|終点|도착지|Finish
你好|你好|こんにちは|안녕하세요|Hello
在這裡|在这里|ここだよ|여기예요|Over here
出發吧|出发吧|出発しよう|출발해요|Let's go
等一下|等一下|ちょっと待って|잠시만요|Wait a moment
收到|收到|了解|알겠어요|Got it
謝謝|谢谢|ありがとう|고마워요|Thanks
圓形|圆形|丸|동그라미|Circle
三角形|三角形|三角|세모|Triangle
菱形|菱形|ひし形|마름모|Diamond
正方形|正方形|正方形|네모|Square
郵務員按原順序排列。|邮递员按原顺序排列。|配達員は元の順番で並べます。|우편물은 원래 순서대로 놓으세요.|Mail goes in the original order.
植栽師從最後一個開始倒排。|园艺师从最后一个开始倒排。|庭師は最後から逆の順に並べます。|정원사는 마지막부터 역순으로 놓으세요.|For plants, reverse the entire order.
燈光師互換前兩個，再互換後兩個。|灯光师互换前两个，再互换后两个。|照明係は最初の2つと最後の2つをそれぞれ入れ替えます。|조명 담당은 앞의 두 개를 바꾸고 뒤의 두 개도 바꾸세요.|For lights, swap the first pair and then the last pair.
同行旅人|同行旅人|旅の仲間|동행자|Fellow travelers
結束時間|结束时间|終了予定|종료 시각|Ends
自己|自己|自分|나|You
群主|群主|グループ管理者|그룹장|Owner
接力|接力|リレー|릴레이|Relay
前往|前往|向かう|가기|Go
只走到對方目前的位置，不會自動跟隨。|只走到对方目前的位置，不会自动跟随。|相手の現在地まで歩きます。自動追尾はしません。|상대의 현재 위치로만 가요. 계속 따라가지는 않아요.|Walk to their current spot. You won't follow them automatically.
打招呼|打招呼|あいさつ|인사하기|Say hello
表情顯示六秒，不會傳到群聊。|表情显示六秒，不会传到群聊。|あいさつは6秒間表示されます。グループチャットには送りません。|인사는 6초간 보이며 그룹 채팅으로 전송되지 않아요.|Greetings last six seconds and stay out of group chat.
共同完成|共同完成|みんなで達成|함께 완료|Team progress
點街道移動，或從地圖選目的地。鍵盤可用方向鍵、M 地圖、J 接力。|点街道移动，或从地图选目的地。键盘可用方向键、M 地图、J 接力。|道をタップするか地図で行き先を選びます。矢印キーで移動、Mで地図、Jでリレー。|거리를 누르거나 지도에서 목적지를 고르세요. 방향키로 이동하고 M으로 지도, J로 릴레이를 열어요.|Tap the road or pick a place on the map. Use arrows to move, M for the map and J for relays.
一人在起點發出圖案，另一人在終點依規則重排。兩人都要留在現場。|一人在起点发出图案，另一人在终点按规则重排。两人都要留在现场。|一人が出発点で図形を送り、もう一人が終点で並べ替えます。二人ともその場で待ちましょう。|한 명이 출발지에서 모양을 보내고 다른 한 명은 도착지에서 규칙에 맞게 정렬해요. 둘 다 자리를 지켜 주세요.|One person sends shapes from the start. Another sorts them at the finish. Both must stay in place.
訊號最多保留九十秒。移動或離開會收回訊號。|信号最多保留九十秒。移动或离开会收回信号。|合図は最長90秒間有効です。移動や退出で取り消されます。|신호는 최대 90초간 유지돼요. 이동하거나 나가면 취소돼요.|Signals last up to 90 seconds. Moving or leaving cancels yours.
離開後不再分享位置。關閉或切到背景會離場。斷線最遲四十秒後失效。|离开后不再分享位置。关闭或切到后台会离场。断线最迟四十秒后失效。|退出すると位置共有が止まります。画面を閉じるか裏に回すと退出します。切断後は最長40秒で失効します。|나가면 위치 공유가 끝나요. 화면을 닫거나 백그라운드로 전환하면 퇴장해요. 연결이 끊기면 최대 40초 후 만료돼요.|Closing or hiding this screen leaves the outing and stops sharing your game position. A lost connection expires within 40 seconds.
城市接力|城市接力|街のリレー|도시 릴레이|City relay
等待接力|等待接力|相手待ち|대기 중|Waiting
按起點篩選|按起点筛选|出発点で絞り込む|출발지로 필터링|Filter by starting district
收回訊號|撤回信号|合図を取り消す|신호 취소|Cancel signal
發出圖案|发出图案|図形を送る|모양 보내기|Send shapes
等待另一位旅人在起點發出圖案。|等待另一位旅人在起点发出图案。|もう一人が出発点で図形を送るのを待ちましょう。|다른 여행자가 출발지에서 모양을 보낼 때까지 기다리세요.|Wait for another traveler to send shapes from the start.
請到終點接力。|请到终点接力。|終点で受け取りましょう。|도착지에서 이어받으세요.|Go to the finish to take over.
請先到起點發出圖案。|请先到起点发出图案。|出発点で図形を送りましょう。|출발지에서 모양을 보내세요.|Go to the start to send shapes.
接收圖案|接收图案|図形を受け取る|모양 받기|Receive shapes
起點|起点|出発点|출발지|Start
此訊號已結束，請選新的接力。|此信号已结束，请选新的接力。|合図が終了しました。新しいリレーを選んでください。|신호가 끝났어요. 새 릴레이를 고르세요.|This signal ended. Choose a new relay.
重排|重排|やり直す|초기화|Reset
交付圖案|提交图案|図形を届ける|제출|Deliver shapes
依序點選四個圖案。再點一次可取回。|依序点选四个图案。再点一次可取回。|図形を順に4つ選びます。もう一度押すと戻せます。|모양 4개를 순서대로 누르세요. 다시 누르면 선택이 취소돼요.|Tap all four shapes in order. Tap again to undo a choice.
請稍候再做下一個動作。|请稍等再做下一个动作。|次の操作まで少し待ってください。|잠시 후 다음 동작을 하세요.|Wait a moment before your next move.
這份接力已完成。|这份接力已完成。|リレーが完了しました。|릴레이를 완료했어요.|Relay complete.
圖案順序需要調整。|图案顺序需要调整。|図形の順を見直してください。|모양 순서를 다시 확인하세요.|Check the order of the shapes.
請重新核對操作。|请重新核对操作。|操作を確認してください。|동작을 다시 확인하세요.|Check your action.
請先抵達指定地點。|请先抵达指定地点。|先に指定の場所へ移動してください。|지정된 장소로 먼저 이동하세요.|Reach the marked place first.
場次已更新，請重新選擇。|场次已更新，请重新选择。|状況が変わりました。もう一度選んでください。|현황이 변경되었어요. 다시 선택하세요.|The outing has changed. Choose again.
你已入場，請從原分頁離開，或等候四十秒。|你已入场，请从原标签页离开，或等候四十秒。|すでに参加中です。元のタブで退出するか40秒お待ちください。|이미 참여 중이에요. 기존 탭에서 나가거나 40초 기다리세요.|You're already in. Leave from your original tab or wait 40 seconds.
同區可見|同区可见|同じエリア|같은 구역|In view
全場上限|全场上限|全体の上限|전체 정원|Total limit
同時入場人數|同时入场人数|同時参加人数|동시 입장 정원|Places
最多 8 人|最多 8 人|最大8人|최대 8명|Up to 8
最多 16 人|最多 16 人|最大16人|최대 16명|Up to 16
十六個名額已滿，請等有人離場再試。|十六个名额已满，请等有人离场再试。|16人で満員です。空きが出たらお試しください。|16명이 모두 입장했어요. 빈자리가 생기면 다시 시도하세요.|All 16 places are taken. Try again when someone leaves.
只有開場時已在群組的成員可以加入。|只有开场时已在群组的成员可以加入。|開始時点のグループメンバーだけが参加できます。|시작할 때 이미 그룹에 있던 사람만 참여할 수 있어요.|Only members already in the group at the start can join.
海岸和列島共用名額。開場後無法更改上限。|海岸和列岛共用名额。开场后无法更改上限。|海岸と諸島の合計人数です。開始後に上限は変更できません。|해안과 섬의 정원을 합산해요. 시작한 후에는 바꿀 수 없어요.|The coast and islands share these places. You can’t change the limit after opening.
十六人場需要新版餘溫。|十六人场需要新版餘溫。|16人での参加には最新版が必要です。|16인 모임에는 최신 버전이 필요해요.|Everyone needs an updated app to join a 16-person outing.
本場已有八人。|本场已有八人。|8人が参加中で満員です。|8명이 모두 참여 중이에요.|All eight places are taken.
需要至少一位可邀請的群友。|需要至少一位可邀请的群友。|招待できるメンバーが1人以上必要です。|초대할 수 있는 멤버가 한 명 이상 필요해요.|You need at least one eligible group member.
已離場或同行已結束。|已离场或同行已结束。|退出したか、お出かけが終了しました。|퇴장했거나 동행이 끝났어요.|You left or the outing ended.
位置已更新，請重新入場。|位置已更新，请重新入场。|位置が変わりました。もう一度参加してください。|위치가 변경되었어요. 다시 입장하세요.|Your position changed. Please rejoin.
操作次數已達上限，請稍後再試。|操作次数已达上限，请稍后再试。|回数制限に達しました。少し待ってお試しください。|횟수 제한에 도달했어요. 잠시 후 시도하세요.|Too many actions. Try again later.
地圖版本不同，請更新餘溫。|地图版本不同，请更新余温。|地図の版が異なります。餘溫を更新してください。|지도 버전이 달라요. WARMTH를 업데이트하세요.|Your map version differs. Update WARMTH.
請先登入餘溫雲端帳號。|请先登录余温云端账号。|先に餘溫のクラウドにログインしてください。|먼저 WARMTH 클라우드에 로그인하세요.|Sign in to WARMTH Cloud first.
同行服務尚未提供，請稍後再試。|同行服务暂未提供，请稍后再试。|お出かけは準備中です。後でお試しください。|동행 기능을 준비 중이에요. 나중에 다시 시도하세요.|Group outings aren't available yet. Try again later.
無法確認地圖，請重新整理。|无法确认地图，请刷新。|地図を確認できません。再読み込みしてください。|지도를 확인할 수 없어요. 새로고침하세요.|Map verification failed. Refresh to try again.
身分已變更，請重新開啟。|身份已变更，请重新打开。|アカウントが変わりました。開き直してください。|계정이 바뀌었어요. 다시 열어 주세요.|Account changed. Reopen the journal.
未收到確認，請重新讀取。|未收到确认，请重新读取。|結果を確認できません。再読み込みしてください。|결과를 확인할 수 없어요. 다시 읽으세요.|No confirmation received. Reload to check.
連線中斷。請連網後重新讀取。|连接中断。请联网后重新读取。|接続が切れました。再接続して読み込み直してください。|연결이 끊겼어요. 다시 연결한 후 새로고침하세요.|Connection lost. Reconnect and reload.
移動會收回目前的接力訊號。繼續嗎？|移动会撤回当前的接力信号。继续吗？|移動すると合図を取り消します。続けますか？|이동하면 신호가 취소돼요. 계속할까요?|Moving cancels your current signal. Continue?
已送出招呼。|已送出招呼。|あいさつしました。|인사를 보냈어요.|Greeting sent.
我的真人群組|我的真人群组|参加グループ|내 그룹|My groups
重新整理|刷新|更新|새로고침|Refresh
目前沒有可加入的同行。|目前没有可加入的同行。|参加できるお出かけはありません。|현재 참여할 동행이 없어요.|No outing available.
選擇旅人|选择旅人|旅人を選ぶ|여행자 선택|Choose a traveler
結束同行|结束同行|全員のお出かけを終了|동행 종료|End outing
開啟同行|开启同行|お出かけを開く|동행 열기|Start outing
請先到聯機好友建立或加入真人群組。|请先到联机好友创建或加入真人群组。|まずオンラインフレンドでグループに参加するか作成してください。|온라인 친구에서 그룹을 만들거나 참여하세요.|Create or join a group in Online Friends first.
群主開場後，原本就在群組的成員才能加入。最多八人同時在場。|群主开场后，原本就在群组的成员才能加入。最多八人同时在场。|開始時点でグループにいるメンバーだけが参加できます。同時に8人までです。|그룹장이 시작할 때 이미 그룹에 있는 사람만 참여할 수 있어요. 최대 8명이 함께할 수 있어요.|Only members present when the owner starts the outing can join. Up to eight people at a time.
確認分享範圍|确认分享范围|共有範囲を確認|공유 범위 확인|Review sharing
同場群友會看見群組暱稱、旅人造型、遊戲位置、招呼和接力圖案。|同场群友会看见群组昵称、旅人造型、游戏位置、招呼和接力图案。|参加者にはグループ内の名前、旅人の姿、ゲーム内の位置、あいさつと図形が見えます。|동행자는 그룹 닉네임, 여행자 모습, 게임 속 위치, 인사와 릴레이 모양을 볼 수 있어요.|Other participants see your group name, traveler, game position, greetings and relay shapes.
從中央站出發。不讀取真實位置，不會分享你的手帳、角色或相簿。|从中央站出发。不读取真实位置，不会分享你的手账、角色或相册。|中央駅から出発します。実際の位置は取得せず、手帳、キャラクター、アルバムも共有しません。|중앙역에서 출발해요. 실제 위치를 읽지 않으며 수첩, 캐릭터, 앨범을 공유하지 않아요.|Start at Central Station. Your real location isn't accessed. Your journal, characters and albums stay private.
同意並入場|同意并入场|同意して参加|동의하고 입장|Agree and join
所有旅人將離場，本場共同進度無法再開啟。|所有旅人将离场，本场共同进度无法再打开。|全員が退出し、この回の進捗は開けなくなります。|모두 퇴장하며 이번 진행 기록은 다시 열 수 없어요.|Everyone will leave. This outing's progress can't be reopened.
確認結束|确认结束|終了を確定|종료 확인|Confirm end
場次維持兩小時。開場不會自動入場、發送群聊訊息或扣除虹幣。|场次维持两小时。开场不会自动入场、发送群聊消息或扣除虹币。|2時間開催します。自動参加、グループへの投稿、虹コインの消費はありません。|2시간 동안 열려요. 자동 참여나 그룹 메시지 전송, 코인 차감은 없어요.|An outing lasts two hours. Starting one won't join you, post to chat or spend coins.
確認開場|确认开场|開催を確定|시작 확인|Confirm start
這個造型只用於本次同行。|这个造型只用于本次同行。|この姿は今回のお出かけ専用です。|이번 동행에서만 이 모습을 사용해요.|This look is only for the current outing.
同行|同行|仲間|동행|Group
招呼|招呼|挨拶|인사|Wave
離開同行|离开同行|退出|나가기|Leave outing
抵達月臺後就能搭車。|抵达站台后就能搭车。|ホームに着いたら乗車できます。|승강장에서 탈 수 있어요.|Reach the platform to board.
站|站|駅|정거장|stops
街景暫時無法使用，已切換為平面地圖。|街景暂时无法使用，已切换为平面地图。|街の3D表示が使えないため平面地図に切り替えました。|거리 모습을 불러올 수 없어 평면 지도로 바꿨어요.|Street view unavailable. Switched to the flat map.
無法繪製地圖，仍可用地標清單移動。|无法绘制地图，仍可用地标列表移动。|地図を描けません。場所の一覧から移動できます。|지도를 그릴 수 없어요. 명소 목록에서 이동할 수 있어요.|Map unavailable. Use the list of places to move.
這一格無法通行，請選街道或空地。|这一格无法通行，请选街道或空地。|ここは通れません。道か空き地を選んでください。|지나갈 수 없어요. 길이나 빈터를 골라 주세요.|That tile is blocked. Tap a street or open ground.
請先確認所在月臺和集章條件。|请先确认所在站台和集章条件。|ホームとスタンプの条件を確認してください。|승강장과 도장 조건을 확인하세요.|Check the platform and stamp requirements.
請核對目前委託與交付地點。|请核对当前委托与交付地点。|依頼とお届け先を確認してください。|현재 의뢰와 목적지를 확인하세요.|Check your job and delivery point.
切換到街景|切换到街景|街の3D表示に切替|거리 보기로 전환|Show 3D streets
切換到平面地圖|切换到平面地图|平面地図に切替|평면 지도로 전환|Show flat map
前方有障礙，請轉向或點地面繞行。|前方有障碍，请转向或点地面绕行。|行き止まりです。方向を変えるか地面をタップして迂回できます。|앞이 막혔어요. 방향을 바꾸거나 땅을 눌러 돌아가세요.|Path blocked. Turn or tap the ground to go around.
已套用造型|已应用造型|着替えました|모습을 적용했어요|Look saved
捨棄尚未套用的造型？|舍弃尚未应用的造型？|保存前の変更を破棄しますか？|저장하지 않은 꾸미기를 버릴까요?|Discard your changes?
離開這次作答？委託與物品會保留。|离开这次作答？委托与物品会保留。|解答を破棄しますか？依頼と荷物は残ります。|답을 지울까요? 의뢰와 짐은 남아요.|Leave this puzzle? Your job and cargo will be kept.
請先排好四封信。|请先排好四封信。|4通を並べてください。|편지 네 통을 모두 정렬하세요.|Sort all four letters first.
步|步|歩|걸음|steps
地圖|地图|地図|지도|Map
電車|电车|電車|전철|Train
委託|委托|依頼|의뢰|Jobs
旅人|旅人|旅人|여행자|Look
足跡|足迹|記録|기록|Log
海岸線街景。方向鍵移動，M 開地圖，Esc 返回。|海岸线街景。方向键移动，M 开地图，Esc 返回。|海岸線。矢印で移動、Mで地図、Escで戻る。|해안선 거리. 화살표로 이동, M으로 지도, Esc로 돌아가세요.|Coast streets. Arrows to move, M for the map, Esc to return.
回到旅途手帳|回到旅途手帐|旅の手帳に戻る|여행 수첩으로 돌아가기|Back to journal
操作說明|操作说明|遊び方|조작 방법|Controls
重設視角|重设视角|視点を戻す|시점 초기화|Reset view
遠眺|远眺|遠くを見る|멀리 보기|Panorama
拉近|拉近|拡大|확대|Zoom in
拉遠|拉远|縮小|축소|Zoom out
方向鍵|方向键|方向キー|방향키|Direction pad
往前|往前|前へ|앞으로|Forward
往左|往左|左へ|왼쪽|Left
往右|往右|右へ|오른쪽|Right
往後|往后|後ろへ|뒤로|Back
略過動畫|跳过动画|移動演出を省略|이동 장면 건너뛰기|Skip travel
送往|送往|お届け先|목적지|Deliver to
領取|领取|受け取り|수령|Pick up
無配件|无配件|なし|없음|None
圓眼鏡|圆眼镜|丸眼鏡|동그란 안경|Round glasses
雀斑|雀斑|そばかす|주근깨|Freckles
星形髮夾|星形发夹|星のピン|별 머리핀|Star clip
飄雨|飘雨|小雨|가랑비|Drizzle
薄霧|薄雾|薄霧|옅은 안개|Mist
中央站|中央站|中央駅|중앙역|Central Station
雲端郵局|云端邮局|雲の郵便局|구름 우체국|Cloud Post
燈箱書店|灯箱书店|灯箱書店|등불 서점|Lightbox Books
空中苗圃|空中苗圃|空の苗床|하늘 묘목장|Sky Nursery
稜鏡庭院|棱镜庭院|プリズムの庭|프리즘 정원|Prism Court
天線工房|天线工坊|アンテナ工房|안테나 공방|Antenna Works
星圖鐘樓|星图钟楼|星図時計塔|별지도 시계탑|Starmap Clock
雙塔天台|双塔天台|双塔の屋上|쌍둥이 탑 옥상|Twin Roofs
舊街站|旧街站|旧街駅|옛거리역|Old Street
印刷小屋|印刷小屋|活版小屋|인쇄 오두막|Print House
紙傘店|纸伞店|紙傘屋|종이우산 가게|Paper Parasols
石階花房|石阶花房|石段の温室|돌계단 온실|Stone Steps
貓眠茶庭|猫眠茶庭|猫の眠る茶庭|고양이 차 정원|Catnap Garden
銅線行|铜线行|銅線屋|구리선 가게|Copper Wire
紙燈廊|纸灯廊|灯籠の回廊|종이등 회랑|Lantern Walk
風鈴巷|风铃巷|風鈴横丁|풍경 골목|Chime Lane
學園站|学园站|学園駅|학원역|Campus Station
講義部|讲义部|教材部|교재부|Course Office
天文圖書室|天文图书室|天文図書室|천문 도서관|Astronomy Library
種子實驗室|种子实验室|種の実験室|종자 실험실|Seed Lab
讀詩草坪|读诗草坪|詩の広場|시 낭독 잔디밭|Poetry Lawn
放映社|放映社|映写部|상영 동아리|Film Society
百葉窗畫廊|百叶窗画廊|鎧戸の画廊|덧창 갤러리|Shutter Gallery
星港站|星港站|星港駅|별항구역|Starport
港灣報社|港湾报社|港湾新聞社|항구 신문사|Harbor Press
潮汐劇院|潮汐剧院|潮の劇場|밀물 극장|Tide Theatre
玻璃溫室|玻璃温室|ガラス温室|유리 온실|Glasshouse
帆影公園|帆影公园|帆影公園|돛그늘 공원|Sail Park
音響工廠|音响工厂|音響工場|음향 공장|Sound Factory
露天舞臺|露天舞台|野外ステージ|야외 무대|Open Stage
夕照摩天輪|夕照摩天轮|夕映えの観覧車|노을 대관람차|Sunset Wheel
綠蔭站|绿荫站|木陰駅|녹음역|Canopy Station
白鴿驛站|白鸽驿站|白鳩の宿場|흰비둘기 우편소|Dove Post
山茶公寓|山茶公寓|椿ハイツ|동백 아파트|Camellia Flats
果樹苗圃|果树苗圃|果樹の苗床|과수 묘목장|Orchard Nursery
社區菜園|社区菜园|共同菜園|공동 텃밭|Community Garden
修理小鋪|修理小铺|修理屋|수리 가게|Repair Shop
小溪水塔|小溪水塔|小川の給水塔|시내 급수탑|Creek Tower
白樺廣場|白桦广场|白樺広場|자작나무 광장|Birch Square
海堤站|海堤站|防波堤駅|방파제역|Seawall Station
船塢信箱|船坞信箱|船渠のポスト|부두 우편함|Dockside Mailbox
海圖屋|海图屋|海図屋|해도 가게|Chart House
沙丘育苗所|沙丘育苗所|砂丘の育苗所|모래언덕 육묘장|Dune Nursery
聽浪步道|听浪步道|波音の小道|파도 산책로|Wave Walk
航標局|航标局|航路標識局|항로표지국|Beacon Office
東岸燈塔|东岸灯塔|東岸の灯台|동쪽 등대|East Lighthouse
海鳥觀測亭|海鸟观测亭|海鳥観察舎|바닷새 관측소|Seabird Hide
月臺|站台|ホーム|승강장|Platform
寄件處|寄件处|差出所|발송처|Dispatch
收件處|收件处|配達先|수령처|Delivery
苗圃|苗圃|苗床|묘목장|Nursery
花園|花园|庭園|정원|Garden
工房|工坊|工房|공방|Workshop
燈景|灯景|照明|조명|Lights
觀景臺|观景台|展望台|전망대|Lookout
郵務員|邮递员|配達員|우편 배달원|Courier
植栽師|园艺师|庭師|정원사|Gardener
燈光師|灯光师|照明係|조명 기사|Lighting crew
鉛字樣張|铅字样张|活字の見本|활자 견본|Type proofs
雲朵信紙|云朵信纸|雲の便箋|구름 편지지|Cloud stationery
流星年曆|流星年历|流星カレンダー|유성 달력|Meteor calendar
船班海報|船班海报|船便ポスター|여객선 시간표|Ferry poster
種子目錄|种子目录|種のカタログ|씨앗 목록|Seed catalog
航海素描|航海素描|航海スケッチ|항해 스케치|Sailing sketch
香草盆|香草盆|ハーブの鉢|허브 화분|Potted herbs
繡球花|绣球花|紫陽花|수국|Hydrangeas
星葉草|星叶草|星葉草|별잎풀|Starleaf
鹽生花|盐生花|塩浜の花|염생화|Salt flowers
小橘樹|小橘树|みかんの苗|귤나무|Citrus sapling
海濱雛菊|海滨雏菊|浜のひな菊|해변 데이지|Coast daisies
稜鏡|棱镜|プリズム|프리즘|Prism
紙燈骨架|纸灯骨架|灯籠の骨組み|종이등 뼈대|Lantern frame
透鏡|透镜|レンズ|렌즈|Lens
聚光燈|聚光灯|スポットライト|스포트라이트|Spotlight
琥珀燈罩|琥珀灯罩|琥珀のランプ傘|호박색 갓|Amber shade
礁石燈芯|礁石灯芯|岩礁灯の芯|암초 등불 심지|Beacon wick
辦公樓頂的天線映著朝霞。從中央站搭上環線，可以到達其餘五區。|办公楼顶的天线映着朝霞。从中央站搭上环线，可以到达其余五区。|ビルのアンテナが朝焼けに染まる。中央駅で環状線に乗れば、五つの街を巡れます。|사무실 옥상 안테나에 아침놀이 비쳐요. 중앙역에서 순환선으로 다른 다섯 지구에 갈 수 있어요.|Rooftop antennas catch the first light. The loop from Central reaches all five other districts.
低矮的屋簷一座挨著一座，印刷小屋還留著上一季的活字。|低矮的屋檐一座挨着一座，印刷小屋还留着上一季的活字。|低い軒が連なり、印刷小屋には前の季節の活字が残っています。|낮은 처마가 이어져요. 인쇄 오두막에는 지난 계절의 활자가 남아 있어요.|Low eaves line the alley. The print shop still has last season’s type.
天文圖書室和觀星臺共用一份星圖，日落以後窗邊亮起暖燈。|天文图书室和观星台共用一份星图，日落以后窗边亮起暖灯。|天文図書室と星見台は同じ星図を使っています。日暮れには窓に明かりがともります。|천문 도서관과 관측대가 별지도를 함께 써요. 해가 지면 창가에 불이 켜져요.|The library and observatory share a star chart. Their windows glow after sunset.
河的南邊是露天舞臺，沿岸往東能望見夕照摩天輪。|河的南边是露天舞台，沿岸往东能望见夕照摩天轮。|川の南に野外ステージがあり、岸沿いに東へ行くと観覧車が見えます。|강 남쪽에 야외 무대가 있어요. 해안을 따라 동쪽으로 가면 대관람차가 보여요.|The open stage is south of the river. Look east along the shore for the wheel.
社區菜園隔壁是白樺廣場，清晨可以聽到樹梢上的鳥聲。|社区菜园隔壁是白桦广场，清晨可以听到树梢上的鸟声。|菜園の隣は白樺広場。早朝は梢に鳥の声が響きます。|공동 텃밭 옆 자작나무 광장에서는 새벽에 새들이 노래해요.|Birch Square lies beside the community garden. Birds sing in the treetops at dawn.
潮水沿防波堤分成兩道，東岸燈塔是環線最遠的路標。|潮水沿防波堤分成两道，东岸灯塔是环线最远的路标。|防波堤で潮が二つに分かれます。遠くに見える環状線の目印は東岸の灯台です。|방파제에서 물결이 둘로 갈라져요. 동쪽 등대는 순환선 끝의 이정표예요.|Waves split at the seawall. The east lighthouse marks the far end of the loop.
郵件送達，收件處掛起了彩旗。|邮件送达，收件处挂起了彩旗。|手紙が届き、配達先に旗が飾られました。|편지가 도착해 수령처에 깃발을 달았어요.|Mail delivered. Flags are up at the destination.
灌溉完成，花圃開花了。|灌溉完成，花圃开花了。|水やりが終わり、花が咲きました。|물을 주니 꽃이 피었어요.|Watering complete. The garden is in bloom.
燈組接通，這一區的地標亮了起來。|灯组接通，这一区的地标亮了起来。|配線がつながり、街の名所が光り始めました。|회로가 연결되어 명소에 불이 들어왔어요.|The circuit works. The district landmark is lit.
彩旗|彩旗|飾り旗|깃발|Flags
花圃|花圃|花壇|화단|Blooms
清晨|清晨|朝|아침|Morning
午間|午间|昼|낮|Noon
全市|全市|市内全域|전체|All
街區地圖|街区地图|街の地図|도시 지도|Street map
橘線為環線電車，深藍點為目前位置。|橘线为环线电车，深蓝点为当前位置。|橙の線は電車、紺の点は現在地。|주황 선은 전철, 짙은 파란 점은 내 위치예요.|Orange line for trains. Navy dot for you.
最近車站|最近车站|最寄り駅|가까운 역|Nearest stop
搜尋地標、用途或站碼|搜索地标、用途或站码|名所・用途・コードを検索|명소, 용도, 코드 검색|Find a place, type or code
所在位置|当前位置|現在地|현재 위치|Here
找不到地標。試試全市或其他字詞。|找不到地标。试试全市或其他字词。|該当なし。市内全域か別の言葉で検索してください。|검색 결과가 없어요. 전체나 다른 단어로 찾아보세요.|No places found. Try All or another term.
步行前往|步行前往|歩いて行く|걸어가기|Walk there
查看手帳中的地區章|查看手帐中的地区章|手帳のスタンプを見る|수첩에서 지역 도장 보기|See stamp in journal
走訪三處車站以外的地標後，回到本站收藏地區章。|走访三处车站以外的地标后，回到本站收藏地区章。|駅以外の名所を3か所訪ねたら、ここに戻ってスタンプを集めましょう。|역을 제외한 세 명소를 방문한 뒤 이 역에서 지역 도장을 받으세요.|Visit three local places besides the station, then return here for your stamp.
收藏地區章|收藏地区章|スタンプを集める|지역 도장 받기|Collect district stamp
找地標|找地标|名所を探す|명소 찾기|Find places
曾經到訪|曾经到访|訪問済み|방문함|Visited
尚未到訪|尚未到访|未訪問|방문 전|New
來自|来自|発送元|출발지|From
查看委託|查看委托|依頼を見る|의뢰 보기|View job
搭電車|乘电车|電車に乗る|전철 타기|Take the train
探索這一區|探索这一区|周辺を探索|주변 탐색|Explore nearby
這枚章會放入下方世界線的集章冊，並計入小屋解鎖進度。|这枚章会放入下方世界线的集章册，并计入小屋解锁进度。|この世界線の手帳に記録し、部屋の解放条件にも反映します。|아래 세계선 수첩에 도장을 넣고 집 잠금 해제에 반영해요.|Add this stamp to the worldline below. It counts toward room unlocks.
不會自動寫入角色記憶或發佈到社群。|不会自动写入角色记忆或发布到社群。|記憶への追加や交流サイトへの投稿は自動で行いません。|캐릭터 기억에 자동 저장하거나 소셜에 올리지 않아요.|Sharing to social or character memory is always optional.
環線電車|环线电车|環状線|순환 열차|Loop train
現在月臺|当前站台|現在のホーム|현재 승강장|Current platform
抵達月臺後就能搭車。每站經過九分鐘的城市時間。|抵达站台后就能乘车。每站经过九分钟的城市时间。|ホームに着いたら乗車できます。1駅につき街の時間が9分進みます。|승강장에 도착하면 탈 수 있어요. 한 정거장에 도시 시간 9분이 걸려요.|Board at a station. Each stop takes nine city minutes.
分鐘|分钟|分|분|min
城市時間|城市时间|街の時間|도시 시간|City time
出發|出发|出発|출발|Depart
每走六步過一分鐘。休息會前進到下一個指定時刻，只影響這條世界線的城市。|每走六步过一分钟。休息会前进到下一个指定时刻，只影响这条世界线的城市。|6歩で1分経過。休憩すると次の指定時刻に進みます。この世界線の街だけに反映されます。|여섯 걸음에 1분이 지나가요. 쉬면 이 세계선의 도시 시간만 선택한 다음 시각까지 흘러요.|Six steps take one minute. Rest until the next time you select. Only this worldline’s city changes.
明天|明天|明日|내일|Tomorrow
旅行足跡|旅行足迹|旅の記録|여행 기록|Travel log
步數|步数|歩数|걸음|Steps
搭車|乘车|乗車|탑승|Trains
地標|地标|名所|명소|Places
街區變化|街区变化|街の変化|거리 변화|Changes
抵達車站以外的三個地標，就能回該區車站蓋章。每區的三份送達委託能改變街景。|抵达车站以外的三个地标，就能回该区车站盖章。每区的三份送达委托能改变街景。|駅以外の名所を3か所巡ると駅でスタンプを集められます。街ごとに3件の配達で風景が変わります。|역을 제외한 명소 세 곳을 방문한 후 역에서 도장을 받으세요. 각 지구에 도착하는 의뢰 세 개가 풍경을 바꿔요.|Visit three places apart from the station, then collect a stamp there. Three deliveries change each district.
城市委託|城市委托|街の依頼|도시 의뢰|City jobs
先接下委託，抵達起點領取物品。送達後完成當地的工作，讓街景出現變化。|先接下委托，抵达起点领取物品。送达后完成当地的工作，让街景出现变化。|依頼を受け、出発地で荷物を受け取ります。届け先で作業を終えると街が変化します。|의뢰를 받고 출발지에서 물건을 수령하세요. 목적지에서 일을 마치면 거리가 변해요.|Accept a job and pick up its cargo. Finish the task at the destination to change the neighborhood.
進行中|进行中|進行中|진행 중|Active
依起點查看|按起点查看|出発地で選ぶ|출발지별 보기|By pickup area
按投遞時間排好四封信。|按投递时间排好四封信。|配達時刻順に4通を並べます。|배달 시간 순으로 편지 네 통을 정렬하세요.|Sort four letters by delivery time.
調整兩道水閥，讓三個花圃得到需要的水量。|调整两道水阀，让三个花圃得到需要的水量。|二つのバルブで三つの花壇の水量を調整します。|밸브 두 개로 화단 세 곳의 물을 조절하세요.|Use two valves to water three flower beds.
接通六盞燈，重現指定的燈號。|接通六盏灯，重现指定的灯号。|6個のライトを指定のパターンに合わせます。|조명 여섯 개로 주어진 무늬를 맞추세요.|Match a pattern using six lights.
已完成|已完成|完了|완료|Done
可以承接|可承接|受付中|접수 가능|Available
已領取|已领取|受取済み|수령 완료|Picked up
已送達|已送达|配達済み|배달 완료|Delivered
一次只能進行一份委託。請先完成或取消現在的委託。|一次只能进行一份委托。请先完成或取消当前的委托。|一度に受けられる依頼は1件です。今の依頼を完了するか取り消してください。|한 번에 한 의뢰만 진행할 수 있어요. 현재 의뢰를 완료하거나 취소하세요.|Finish or cancel your current job before taking another.
取消委託|取消委托|依頼を取り消す|의뢰 취소|Cancel job
查看目的地|查看目的地|目的地を見る|목적지 보기|Destination
開始工作|开始工作|作業開始|작업 시작|Start task
領取物品|领取物品|荷物を受け取る|물품 수령|Pick up cargo
進行中的委託|进行中的委托|現在の依頼|현재 의뢰|Current job
接下委託|接下委托|依頼を受ける|의뢰 수락|Accept job
未送達的物品會歸還起點，之後仍可重新承接。|未送达的物品会归还起点，之后仍可重新承接。|荷物は出発地に戻ります。後でまた受けられます。|물건은 출발지로 돌아가요. 나중에 다시 수락할 수 있어요.|Cargo returns to the pickup point. You can accept the job again later.
繼續委託|继续委托|依頼を続ける|의뢰 계속|Keep job
確認取消|确认取消|取り消す|취소 확인|Confirm cancellation
委託完成|委托完成|依頼完了|의뢰 완료|Job complete
查看街景|查看街景|街を見る|거리 보기|See the street
其他委託|其他委托|他の依頼|다른 의뢰|Other jobs
點地面就會沿街道走過去。按地標代碼或打開地圖，選擇目的地後也能自動步行。|点地面就会沿街道走过去。按地标代码或打开地图，选择目的地后也能自动步行。|地面をタップすると道をたどります。名所のコードや地図から目的地を選んで歩くこともできます。|땅을 누르면 길을 따라 걸어요. 명소 코드나 지도에서 목적지를 골라 자동으로 걸을 수도 있어요.|Tap open ground to walk there. You can also choose a code on the street or a destination on the map.
拖動街景可轉動視角。用加減鍵縮放，按羅盤重設。平面模式可完成同樣的委託。|拖动街景可转动视角。用加减键缩放，按罗盘重设。平面模式可完成同样的委托。|街をドラッグして視点を回転。＋と−で拡縮し、方位磁針で戻します。平面地図でもすべての依頼に参加できます。|거리를 끌어 시점을 돌리세요. 더하기와 빼기로 확대·축소하고 나침반으로 되돌리세요. 평면 지도에서도 모든 의뢰를 할 수 있어요.|Drag to orbit. Use plus and minus to zoom and the compass to reset. Every job works on the flat map.
需要微調位置時，按十字鍵叫出方向按鈕。按一下走一格，按住可連走。|需要微调位置时，按十字键调出方向按钮。按一下走一格，按住可连续移动。|十字キーで移動ボタンを表示します。タップで1マス、長押しで連続移動できます。|십자 버튼을 눌러 방향키를 열고 한 칸씩 움직이세요. 길게 누르면 계속 걸어요.|Open the direction pad to move one tile. Hold an arrow to keep walking.
步行|步行|歩く|걷기|Walk
轉動視角|转动视角|視点の回転|시점 회전|Orbit
縮放|缩放|拡大と縮小|확대와 축소|Zoom
走路、搭車、領取和交付後會自動存入這本手帳。尚未送出的答案和還沒套用的造型不會儲存。|走路、乘车、领取和交付后会自动存入这本手帐。尚未提交的答案和还没应用的造型不会保存。|移動や荷物の受け渡しは手帳に自動保存します。未提出の解答と適用前の着替えは残りません。|이동, 탑승, 수령, 배달은 수첩에 자동으로 저장돼요. 제출 전의 답이나 적용 전의 꾸미기는 저장되지 않아요.|Walks, rides, pickups and deliveries save to this journal. Unsubmitted answers and unapplied looks are temporary.
這是個人旅程。沒有真人連線、定位、模型呼叫或消費。時間和天氣只屬於這條世界線。|这是个人旅程。没有真人联机、定位、模型调用或消费。时间和天气只属于这条世界线。|個人用の旅です。通信対戦、位置情報、モデル呼び出し、課金はありません。時間と天気はこの世界線専用です。|개인 여행이에요. 다른 사용자 연결, 위치 정보, 모델 호출이나 결제가 없어요. 시간과 날씨는 이 세계선에만 적용돼요.|A solo trip. It uses no multiplayer connection, location services, model calls or purchases. Time and weather belong to this worldline.
齊瀏海|齐刘海|ぱっつん|일자 앞머리|Bangs
側分|侧分|横分け|옆 가르마|Side part
雙丸子|双丸子|お団子|양갈래 번|Twin buns
短捲髮|短卷发|ショートカール|짧은 곱슬머리|Short curls
長直髮|长直发|ロング|긴 생머리|Long straight
無帽|无帽|帽子なし|없음|No hat
貝雷帽|贝雷帽|ベレー帽|베레모|Beret
棒球帽|棒球帽|キャップ|야구 모자|Cap
貓耳帽|猫耳帽|猫耳帽|고양이 모자|Cat ears
圓眼|圆眼|丸い目|동그란 눈|Round
杏眼|杏眼|杏形の目|아몬드형 눈|Almond
彎月|弯月|三日月|초승달|Crescent
細長|细长|切れ長|가는 눈|Narrow
微笑|微笑|笑顔|미소|Smile
開懷|开怀|にっこり|활짝|Grin
驚訝|惊讶|驚き|놀람|Surprise
認真|认真|真剣|진지함|Serious
膚色|肤色|肌の色|피부색|Skin tone
髮型|发型|髪型|머리 모양|Hair
髮色|发色|髪の色|머리색|Hair color
眼型|眼型|目の形|눈 모양|Eyes
眼距|眼距|目の間隔|눈 간격|Eye spacing
眼睛高度|眼睛高度|目の高さ|눈 높이|Eye height
臉寬|脸宽|顔の幅|얼굴 너비|Face width
表情|表情|表情|표정|Expression
裝飾|装饰|アクセサリー|장식|Accessory
外套|外套|上着|외투|Jacket
帽子|帽子|帽子|모자|Hat
背包|背包|リュック|가방|Backpack
瞳色|瞳色|瞳の色|눈동자 색|Eye color
旅人造型|旅人造型|旅人の姿|여행자 꾸미기|Traveler look
造型預覽|造型预览|プレビュー|미리 보기|Preview
臉型|脸型|顔|얼굴|Face
穿搭|穿搭|服装|옷|Outfit
造型只屬於這本手帳，不改動角色卡或帳號頭像。|造型只属于这本手帐，不改动角色卡或账号头像。|この手帳だけの姿です。キャラカードとアカウントの画像は変わりません。|이 수첩에서만 보여요. 캐릭터 카드나 계정 사진은 바뀌지 않아요.|Your look stays in this journal. Character cards and profile photos stay unchanged.
套用造型|应用造型|この姿にする|모습 적용|Save look
按時間由早到晚，依序選取四封信。同一封再按一次可取回。|按时间由早到晚，依次选取四封信。同一封再按一次可取回。|早い時刻から順に4通を選びます。もう一度タップすると取り出せます。|이른 시간부터 편지 네 통을 차례로 고르세요. 다시 누르면 뺄 수 있어요.|Tap all four letters from earliest to latest. Tap a letter again to take it out.
左閥每格注入左側兩份和中間一份，右閥則注入右側兩份和中間一份。讓三支水柱都到達目標。|左阀每格注入左侧两份和中间一份，右阀则注入右侧两份和中间一份。让三支水柱都达到目标。|バルブを1段上げると同じ側に2、中央に1ずつ水が入ります。3本を目標に合わせてください。|밸브를 한 칸 올리면 그쪽에 두 칸, 가운데에 한 칸씩 물이 차요. 세 곳을 목표에 맞추세요.|Each valve adds two units to its own side and one to the middle per notch. Match all three targets.
按一盞燈會翻轉它和左右緊鄰的燈。讓工作台和上排目標一樣，左右兩端不相連。|按一盏灯会翻转它和左右紧邻的灯。让工作台和上排目标一样，左右两端不相连。|ライトを押すと両隣も切り替わります。上段と同じ並びにしてください。左右の端はつながっていません。|등을 누르면 양옆도 함께 바뀌어요. 윗줄과 같은 모양으로 맞추세요. 양 끝은 이어지지 않아요.|Each switch toggles its own light and its immediate neighbors. Match the top row. The ends do not wrap.
順序有誤。請比對每封信上的時刻。|顺序有误。请比对每封信上的时刻。|順序が違います。手紙の時刻を確認してください。|순서가 달라요. 편지마다 시간을 확인하세요.|Check the order against the time on each letter.
水量還沒對齊。先看兩側的目標，再檢查中間。|水量还没对齐。先看两侧的目标，再检查中间。|水量が違います。両端を合わせてから中央を確認しましょう。|수위가 달라요. 양옆을 맞춘 다음 가운데를 확인하세요.|Match both outer levels first, then check the middle.
燈號還有差異。再按一次可以復原剛才的開關。|灯号还有差异。再按一次可以复原刚才的开关。|まだ違います。同じスイッチを押すと元に戻ります。|무늬가 달라요. 같은 등을 누르면 되돌릴 수 있어요.|Lights still differ. Tap the same switch again to undo it.
排列信件|排列信件|手紙を並べる|편지 정렬|Sort letters
灌溉花圃|灌溉花圃|花壇の水やり|화단에 물 주기|Water the beds
修復燈組|修复灯组|照明の修理|조명 수리|Fix the lights
重來|重来|やり直す|다시|Reset
交付|交付|納品|전달|Deliver
右閥|右阀|右バルブ|오른쪽 밸브|Right valve
左閥|左阀|左バルブ|왼쪽 밸브|Left valve
目標|目标|目標|목표|Target
工作台|工作台|作業台|작업대|Your switches
亮|亮|点灯|켜짐|On
暗|暗|消灯|꺼짐|Off
左|左|左|왼쪽|Left
中|中|中央|가운데|Middle
右|右|右|오른쪽|Right
旅行明信片|旅行明信片|旅の絵はがき|여행 엽서|Travel postcard
確認存入相簿|确认存入相册|アルバムに保存|앨범에 저장 확인|Save to album
已存入一般相簿。|已存入普通相册。|通常のアルバムに保存しました。|일반 앨범에 저장했어요.|Saved to your regular album.
只另存這張圖到一般相簿。圖上有旅人造型、虛構地點、天氣和時間。刪除手帳後仍會保留，開啟雲端相簿時也能隨相簿備份。|只另存这张图到普通相册。图上有旅人造型、虚构地点、天气和时间。删除手帐后仍会保留，开启云端相册时也能随相册备份。|旅人の姿と架空の場所、天気、時刻を含む画像だけを通常のアルバムに保存します。手帳の削除後も残り、クラウドアルバムが有効ならバックアップに含まれます。|여행자 모습과 가상 장소, 날씨, 시간이 담긴 그림만 일반 앨범에 저장해요. 수첩을 지워도 남고 클라우드 앨범이 켜져 있으면 백업에 포함될 수 있어요.|Only this image goes into your regular album. It shows your traveler, fictional location, weather and time. It remains after you delete the journal and may be backed up if cloud albums are on.
取消|取消|キャンセル|취소|Cancel
`.trim().split('\n');
const dict=new Map(rows.map(row=>{const fields=row.split('|');return [fields[0],fields];}));
export function t(key) {
  const index=['zh-Hant','zh-Hans','ja','ko','en'].indexOf(lang());
  return index>0&&dict.get(key)?.[index]||base(key);
}
