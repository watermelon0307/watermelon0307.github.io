import {t as base,lang} from '../voyage/strings.mjs';
const rows=`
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
