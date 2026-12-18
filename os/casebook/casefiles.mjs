// The packet contains the setting and possibilities, never a seed, solution,
// PIN, seat assignment or answer key. The same case can end three ways at
// eight different sites. The server deals a new set of stamps every session.
export const languages=['zh-Hant','zh-Hans','ja','ko','en'];
const shared=`
sites|退潮書鋪、潮汐車站、繪圖閣、白帆燈塔、浮橋市集、海風戲院、候鳥鐘樓、星圖學院|退潮书铺、潮汐车站、绘图阁、白帆灯塔、浮桥市集、海风戏院、候鸟钟楼、星图学院|引き潮書店、潮騒駅、製図の楼、白帆灯台、桟橋市場、海風劇場、渡り鳥の鐘楼、星図学院|썰물 서점、물결역、제도 누각、흰돛 등대、잔교 시장、해풍 극장、철새 종탑、별지도 학교|Ebb Books、Tide Station、Chart Loft、White Sail Lighthouse、Pier Market、Seabreeze Theatre、Birdsong Tower、Star Atlas School
traits|西岸、東岸、沿岸、山丘、燈號、鐘聲|西岸、东岸、沿岸、山丘、灯号、钟声|西岸、東岸、海辺、丘の上、灯り、鐘|서쪽、동쪽、해안、언덕、등불、종소리|West、East、Seafront、Hill、Lamp、Bell
answers|否、是、無關|否、是、无关|いいえ、はい、無関係|아니요、예、무관해요|No、Yes、Unrelated
q0|要找的地方在東岸嗎？|要找的地方在东岸吗？|探す場所は東岸ですか？|찾는 곳은 동쪽인가요?|Is our destination on the east bank?
q1|最後一段路要上山丘嗎？|最后一段路要上山丘吗？|最後は丘を登りますか？|마지막에 언덕을 오르나요?|Does the path end on a hill?
q2|整點訊號是鐘聲嗎？|整点信号是钟声吗？|正時の合図は鐘ですか？|정각에 종이 울리나요?|Is the hourly signal a bell?
q3|是在東岸的山丘，或西岸的沿岸嗎？|是在东岸的山丘，或西岸的沿岸吗？|東岸の丘か西岸の海辺ですか？|동쪽 언덕이나 서쪽 해안인가요?|Is it on an eastern hill or a western seafront?
q4|「在東岸」「以鐘報時」只有一項符合嗎？|“在东岸”“以钟报时”只有一项符合吗？|「東岸」「鐘」の片方だけ当てはまりますか？|‘동쪽’과 ‘종소리’ 중 하나만 맞나요?|Is exactly one true, east bank or bell?
q5|山丘、鐘聲，至少有一個對嗎？|山丘、钟声，至少有一个对吗？|丘か鐘の少なくとも一つは合っていますか？|언덕과 종소리 중 하나 이상 맞나요?|Is at least one true, hill or bell?
`;
const tide=`
title|第七封潮信|第七封潮信|七通目の潮便り|일곱 번째 바다 편지|The Seventh Tide Letter
brief|郵艇只收了六封信。退潮後，空袋裡卻多出一張第七號投遞回條。|邮艇只收了六封信。退潮后，空袋里却多出一张第七号投递回条。|郵便船が預かった手紙は六通。潮が引くと空の袋に七番の配達証が現れた。|우편선이 받은 편지는 여섯 통. 썰물 뒤 빈 가방에 7번 배달 증서가 나타났다.|The post boat carried six letters. After the tide went out, receipt seven appeared in the empty bag.
scene|郵差把一把鹽粒抖在桌上。六處靠港印記曾經亮起，最後一盞燈下卻沒有人。我們要找到回條的出處，還原第七封信的去向。|邮差把一把盐粒抖在桌上。六处靠港印记曾经亮起，最后一盏灯下却没有人。我们要找到回条的出处，还原第七封信的去向。|配達人は塩を机に振り落とした。六つの寄港印が光り、最後の灯りの下には誰もいない。証の出所と七通目の行方を探そう。|우체부가 탁자에 소금을 털었다. 여섯 기항지 표시가 빛났지만 마지막 불빛 아래엔 아무도 없었다. 증서가 나온 곳과 일곱 번째 편지의 행방을 찾자.|The courier shakes salt onto the table. Six port marks lit up. Nobody stood under the final light. Trace the receipt to its source and explain what became of the seventh letter.
objects|郵袋內襯、錨邊浮標、海圖背面、航海日誌、木製信箱、渡船末票|邮袋内衬、锚边浮标、海图背面、航海日志、木制信箱、渡船末票|鞄の裏地、錨の浮標、海図の裏、航海日誌、木の郵便箱、最後の船券|가방 안감、닻 옆 부표、해도 뒷면、항해 일지、나무 우체통、마지막 승선권|Mailbag lining、Anchor buoy、Chart reverse、Ship log、Wooden postbox、Last ferry ticket
device|退潮郵局|退潮邮局|引き潮郵便局|썰물 우체국|Low Tide Mail
hint|沿著船去時的水路，從最早到最晚讀出六枚印記。|沿着船去时的水路，从最早到最晚读出六枚印记。|船の往路に沿い、早い時刻から順に六つの印を読もう。|배가 간 길을 따라 가장 이른 시각부터 표시 여섯 개를 읽자.|Follow the outward voyage. Read the six marks from earliest to latest.
source|值班郵差|值班邮差|当直の配達人|당직 우체부|Duty courier
q6|其中一封信曾有兩位收件人嗎？|其中一封信曾有两位收件人吗？|一通に二人の宛名がありましたか？|한 편지에 수신인이 둘이었나요?|Was one envelope addressed to two people?
q7|回條在出航前就藏在袋底嗎？|回条在出航前就藏在袋底吗？|出港前から袋底に証がありましたか？|출항 전부터 가방 바닥에 증서가 있었나요?|Was the receipt in the bag before departure?
q8|沒有紙張也能投遞第七封信嗎？|没有纸张也能投递第七封信吗？|七通目は紙なしで送れましたか？|일곱 번째 편지는 종이 없이 보낼 수 있었나요?|Could letter seven travel without paper?
q9|船長確實點過六個信封嗎？|船长确实点过六个信封吗？|船長は確かに封筒を六つ数えましたか？|선장이 봉투 여섯 개를 확인했나요?|Did the captain count six envelopes?
q10|有人偷偷登船了嗎？|有人偷偷登船了吗？|誰かが忍び込みましたか？|누군가 몰래 탔나요?|Did anyone sneak aboard?
q11|郵差的圍巾是紅色的嗎？|邮差的围巾是红色的吗？|配達人のマフラーは赤ですか？|우체부의 목도리는 빨간색인가요?|Was the courier’s scarf red?
reasons|一封兩投、隔夜回條、海上的聲音信|一封两投、隔夜回条、海上的声音信|一通に二人、昨日の配達証、音の手紙|한 통 두 명、어제의 증서、바다의 소리 편지|Two recipients、Yesterday’s receipt、A letter made of sound
end0|收件簿上並排著兩枚小小的指印。雙胞胎約定每年合收一封家書，郵差則各開一張回條。信封有六個，抵達的心意有七份。|收件簿上并排着两枚小小的指印。双胞胎约定每年合收一封家书，邮差则各开一张回条。信封有六个，抵达的心意有七份。|台帳に並ぶ小さな指印。双子は年に一通の便りを一緒に受け取り、それぞれ証をもらう。封筒は六つ、届いた思いは七つ。|장부에 작은 손도장 두 개가 나란히 찍혔다. 쌍둥이는 해마다 편지 한 통을 함께 받고 증서는 하나씩 받았다. 봉투 여섯 개에 마음 일곱 개가 도착했다.|Two tiny prints sit side by side in the ledger. Each year the twins share one letter from home. The courier gives each a receipt. Six envelopes reached seven hearts.
end1|回條角落印著昨天的浪高。郵差在前一趟航程把它夾進防水襯裡，今天曬乾時才滑出來。第七封信早一天到了家。|回条角落印着昨天的浪高。邮差在前一趟航程把它夹进防水衬里，今天晒干时才滑出来。第七封信早一天到了家。|証の隅に昨日の波の高さがある。前便で防水裏地に挟まり、今日乾いて落ちたのだ。七通目は一日早く届いていた。|증서 귀퉁이에 어제 파고가 찍혀 있다. 지난 항해에 방수 안감에 끼었다가 오늘 마르면서 떨어졌다. 일곱 번째 편지는 하루 일찍 도착했다.|Yesterday’s wave height is printed in the corner. The receipt slipped into a waterproof seam on the last run and fell out as the bag dried. The seventh letter arrived a day early.
end2|收音機裡傳出一段短短的口哨。船長每次經過都替遠方的孩子吹一遍，岸邊的接收機一聽見，就會印出投遞回條。|收音机里传出一段短短的口哨。船长每次经过都替远方的孩子吹一遍，岸边的接收机一听见，就会印出投递回条。|ラジオから短い口笛。船長は遠くの子のため寄港のたびに吹く。その音を拾うと岸の受信機が配達証を印刷する。|라디오에서 짧은 휘파람이 흘렀다. 선장은 지날 때마다 멀리 있는 아이를 위해 휘파람을 분다. 해안 수신기는 그 소리를 들으면 배달 증서를 찍는다.|A short whistle comes over the radio. The captain sends it to a child far away on each crossing. When the receiver hears that tune it prints a delivery receipt.
`;

const film=`
title|消失的首映|消失的首映|消えた初上映|사라진 첫 상영|The Missing Premiere
brief|散場鐘響了三次，觀眾紛紛起立鼓掌。放映師卻說，今晚的電影一秒也沒播。|散场钟响了三次，观众纷纷起立鼓掌。放映师却说，今晚的电影一秒也没播。|終演の鐘が三度。総立ちで拍手する客。映写技師によると、今夜の映画は一秒も映っていない。|종이 세 번 울리고 관객이 기립 박수를 보냈다. 영사 기사는 오늘 영화가 1초도 상영되지 않았다고 한다.|Three chimes. A standing ovation. Yet the projectionist swears not a second of tonight’s film was shown.
scene|取景筆記裡夾著六格底片，最後一頁寫著「真正的首映在這裡」。循著放映機的倒帶聲，找出第一場演出的地點和觀眾鼓掌的原因。|取景笔记里夹着六格底片，最后一页写着“真正的首映在这里”。循着放映机的倒带声，找出第一场演出的地点和观众鼓掌的原因。|ロケ帳には六コマのフィルム。最終頁に「本当の初演はここ」とある。巻き戻す音をたどり、初演の場所と拍手の理由を突き止めよう。|촬영 노트에 필름 여섯 장과 ‘진짜 첫 공연은 여기’라는 말이 남았다. 되감는 소리를 따라 첫 무대의 장소와 박수의 이유를 찾자.|Six frames are tucked in a location journal. The last page reads “The real premiere was here.” Follow the sound of rewinding film. Where was the first show, and why did people clap?
objects|霧面鏡頭、道具紙傘、銀色票根、散場燈罩、換片膠帶、場記板|雾面镜头、道具纸伞、银色票根、散场灯罩、换片胶带、场记板|曇りレンズ、番傘、銀の半券、終演灯、継ぎテープ、カチンコ|흐린 렌즈、종이 우산、은빛 반표、퇴장 전등、필름 테이프、슬레이트|Frosted lens、Paper umbrella、Silver ticket stub、Exit light、Splicing tape、Clapperboard
device|月光放映室|月光放映室|月光映写室|달빛 영사실|Moonlight Projection
hint|膠卷正在倒轉，從最晚一格往回讀到最早一格。|胶卷正在倒转，从最晚一格往回读到最早一格。|巻き戻し中。一番遅いコマから早いコマへ読もう。|필름이 거꾸로 돈다. 가장 늦은 장면부터 가장 이른 장면까지 읽자.|The reel is rewinding. Read the marks from latest back to earliest.
source|放映師|放映师|映写技師|영사 기사|Projectionist
q6|白幕後面有真人在表演嗎？|白幕后面有真人在表演吗？|白幕の裏で人が演じていましたか？|스크린 뒤에서 사람이 연기했나요?|Were live actors performing behind the screen?
q7|有人為整座城寫了一首新曲嗎？|有人为整座城写了一首新曲吗？|街のための新曲がありましたか？|도시를 위한 새 곡이 있었나요?|Was a new piece of music written for the town?
q8|所有觀眾都拿到一疊畫紙嗎？|所有观众都拿到一叠画纸吗？|観客は各自一束の絵を受け取りましたか？|관객 모두 그림 묶음을 받았나요?|Did everyone get a stack of drawings?
q9|觀眾知道這是特別場嗎？|观众知道这是特别场吗？|観客は特別公演だと知っていましたか？|관객들은 특별 공연인 걸 알았나요?|Did the audience know this was a special performance?
q10|機器故障了嗎？|机器故障了吗？|映写機の故障ですか？|기계가 고장 났나요?|Had the projector broken down?
q11|最後一排還有空位嗎？|最后一排还有空位吗？|最後列に空席がありましたか？|맨 뒷줄에 빈자리가 있었나요?|Was there an empty seat in the back row?
reasons|影子戲、首演配樂、掌上動畫|影子戏、首演配乐、掌上动画|影絵、新曲の初演、手の中のアニメ|그림자극、음악 초연、손바닥 만화|Shadow theatre、A score performed live、A film in every hand
end0|白幕背後留下六雙濕鞋。小演員用紙傘和手影把整場暴雨搬上了舞台。燈一亮，觀眾才認出是每天在街角排練的孩子。|白幕背后留下六双湿鞋。小演员用纸伞和手影把整场暴雨搬上了舞台。灯一亮，观众才认出是每天在街角排练的孩子。|幕裏に六足の濡れた靴。傘と手の影で豪雨を演じたのは、街角で毎日練習していた子たち。明かりでようやく顔が見えた。|막 뒤에 젖은 신발 여섯 켤레가 남았다. 종이 우산과 손 그림자로 소나기를 만든 건 매일 길모퉁이에서 연습하던 아이들이었다. 불이 켜지자 관객들이 알아봤다.|Six pairs of wet shoes behind the screen. The performers made a rainstorm with paper umbrellas and hand shadows. When the lights came up everyone recognized the children who practiced on the corner.
end1|樂譜的最後一行畫著一排窗戶。樂團把全城的風鈴和腳步寫成了電影配樂，大家一閉上眼睛，就能認出回家的路。|乐谱的最后一行画着一排窗户。乐团把全城的风铃和脚步写成了电影配乐，大家一闭上眼睛，就能认出回家的路。|楽譜の最後には窓が並ぶ。楽団は街中の風鈴と足音を劇伴にした。目を閉じるだけで帰り道が浮かんだ。|악보 마지막 줄엔 창문들이 그려져 있었다. 악단은 온 도시의 풍경 소리와 발자국을 영화 음악으로 만들었다. 모두 눈을 감자 집에 가는 길이 보였다.|A row of windows ends the score. The orchestra had written the town’s wind chimes and footsteps into the soundtrack. With eyes closed everyone could trace the way home.
end2|每一張門票都是一冊小書。拇指翻過紙頁，畫裡的鯨魚便從掌心游向月亮。整個劇場聽見的雨聲，其實是幾百本書一起翻頁。|每一张门票都是一册小书。拇指翻过纸页，画里的鲸鱼便从掌心游向月亮。整个剧场听见的雨声，其实是几百本书一起翻页。|券は一冊の小さな本だった。親指でめくると鯨が手から月へ泳ぐ。場内の雨音は何百冊ものページの音だった。|표마다 작은 책이 달려 있었다. 엄지로 넘기면 고래가 손바닥에서 달까지 헤엄쳤다. 비 같은 소리는 수백 권의 책이 동시에 넘어가는 소리였다.|Each ticket was a little book. A flick of the thumb sent a whale swimming from the palm to the moon. The sound of rain was hundreds of pages turning together.
`;

const snow=`
title|玻璃花房的雪|玻璃花房的雪|ガラス温室の雪|유리 온실의 눈|Snow in the Glasshouse
brief|盛夏的玻璃花房落了五分鐘的雪。溫度計停在二十八度，地面沒有一滴水。|盛夏的玻璃花房落了五分钟的雪。温度计停在二十八度，地面没有一滴水。|真夏の温室に五分間の雪。気温は二十八度、床は一滴も濡れていない。|한여름 유리 온실에 5분간 눈이 왔다. 기온은 28도, 바닥엔 물 한 방울 없다.|For five minutes in midsummer, snow fell inside the glasshouse. It was 28°C. Not one drop of water touched the floor.
scene|孩子們在玻璃上畫了六朵雪花。園丁說它們來自港邊的一份禮物。溫室留聲機分成兩軌，聽出寄件地，再猜猜空中飄的是什麼。|孩子们在玻璃上画了六朵雪花。园丁说它们来自港边的一份礼物。温室留声机分成两轨，听出寄件地，再猜猜空中飘的是什么。|ガラスには子どもたちが描いた六つの雪。庭師によると港からの贈り物だ。二つの音声トラックから送り元と雪の正体を探ろう。|아이들이 유리에 눈꽃 여섯 개를 그렸다. 정원사는 항구에서 온 선물이라고 했다. 두 트랙으로 나뉜 녹음에서 보낸 곳과 눈의 정체를 찾자.|Children drew six snowflakes on the glass. The gardener calls the snow a gift from the harbour. Piece together two tracks of a recording to trace the giver and explain what floated in the air.
objects|葉脈標本、風向小旗、花房窗扣、手寫名牌、紙製風車、玻璃音筒|叶脉标本、风向小旗、花房窗扣、手写名牌、纸制风车、玻璃音筒|葉脈標本、風向旗、窓の金具、手書きの札、紙の風車、ガラスの音筒|잎맥 표본、풍향 깃발、창문 걸쇠、손글씨 팻말、종이 바람개비、유리 음통|Leaf skeleton、Wind flag、Window latch、Handwritten label、Paper pinwheel、Glass cylinder
device|花房留聲機|花房留声机|温室蓄音機|온실 축음기|Garden Recorder
hint|先按時間從早到晚排好。左軌播放第 1、3、5 枚，右軌再播第 2、4、6 枚。|先按时间从早到晚排好。左轨播放第 1、3、5 枚，右轨再播第 2、4、6 枚。|時刻順に並べ、左の1・3・5番目、次に右の2・4・6番目を読む。|시간순으로 정렬한 다음 왼쪽 1·3·5번째, 오른쪽 2·4·6번째 순으로 읽자.|Sort from earliest to latest. Play the left track (1st, 3rd, 5th), then the right (2nd, 4th, 6th).
source|花房園丁|花房园丁|温室の庭師|온실 정원사|Gardener
q6|雪花裡藏著種子嗎？|雪花里藏着种子吗？|雪に種が隠れていましたか？|눈송이 안에 씨앗이 있었나요?|Were seeds hidden in the snowflakes?
q7|關燈後雪就會消失嗎？|关灯后雪就会消失吗？|消灯すると雪は消えますか？|불을 끄면 눈이 사라지나요?|Would the snow disappear with the lights off?
q8|雪花上還看得到鉛筆線嗎？|雪花上还看得到铅笔线吗？|雪に鉛筆の線が残っていますか？|눈송이에 연필 선이 남아 있나요?|Were there pencil lines on the flakes?
q9|園丁事先知道這場雪嗎？|园丁事先知道这场雪吗？|庭師は雪を予想していましたか？|정원사는 눈을 미리 알고 있었나요?|Did the gardener expect the snow?
q10|溫度計失準了嗎？|温度计失准了吗？|温度計は壊れていましたか？|온도계가 고장 났나요?|Was the thermometer faulty?
q11|園丁今天有戴帽子嗎？|园丁今天有戴帽子吗？|庭師は今日帽子を被りましたか？|정원사는 오늘 모자를 썼나요?|Did the gardener wear a hat today?
reasons|長翅膀的種子、光影幻雪、手剪紙花|长翅膀的种子、光影幻雪、手剪纸花|翼のある種、光の雪、紙の切り花|날개 달린 씨앗、빛의 눈、종이 눈꽃|Winged seeds、Snow made of light、Paper cutouts
end0|包裹裡的白絨果莢同時綻開，風扇送了它們一程。幾週後，花房門口冒出一排小苗。每一朵雪都在試著長成一棵樹。|包裹里的白绒果荚同时绽开，风扇送了它们一程。几周后，花房门口冒出一排小苗。每一朵雪都在试着长成一棵树。|包みの白い実がいっせいに開き、風に運ばれた。数週間後には入口に苗が並んだ。雪は一粒ずつ木になろうとしていた。|꾸러미의 하얀 솜털 꼬투리가 한꺼번에 열리고 선풍기가 날려 보냈다. 몇 주 뒤 입구에 새싹이 돋았다. 눈송이마다 나무가 되려 했다.|Fluffy pods in the parcel opened together. A fan carried them across the room. Weeks later seedlings lined the doorway. Every snowflake was trying to become a tree.
end1|拆開禮盒，裡面是一盞會旋轉的小燈。光穿過細密的孔，落在玻璃和葉片上。孩子們往上看，發現掌心的雪也能飄回天空。|拆开礼盒，里面是一盏会旋转的小灯。光穿过细密的孔，落在玻璃和叶片上。孩子们往上看，发现掌心的雪也能飘回天空。|箱に回転する小さな灯り。細かな穴を通った光がガラスと葉に降った。手のひらの雪も空に戻れると子どもたちは知った。|선물 상자엔 회전하는 작은 전등이 있었다. 촘촘한 구멍을 지난 빛이 유리와 잎 위에 내렸다. 아이들은 손바닥의 눈도 하늘로 돌아갈 수 있다는 걸 알았다.|In the gift box was a small revolving lamp. Light fell through pinholes onto leaves and glass. Looking up, the children discovered snow could drift from their palms back into the sky.
end2|寫生課結束後，大家把畫紙的邊角剪成雪花寄來。園丁打開吊在屋頂的紙球，五分鐘的冬天便落在盛夏的薄荷葉上。|写生课结束后，大家把画纸的边角剪成雪花寄来。园丁打开吊在屋顶的纸球，五分钟的冬天便落在盛夏的薄荷叶上。|写生の授業の後、皆が画用紙の端で雪を切り、送ってくれた。天井のくす玉を開くと、夏のミントに五分の冬が降った。|사생 수업 뒤 학생들이 도화지 모서리로 눈꽃을 오려 보냈다. 정원사가 천장의 종이 공을 여니 여름 민트 잎 위에 5분의 겨울이 내렸다.|After art class the students cut flakes from the margins of their drawings and sent them over. The gardener opened a paper sphere under the roof and five minutes of winter settled on the summer mint.
`;
const rows=[tide,film,snow].map(story=>(shared.trim()+'\n'+story.trim()).split('\n').map(line=>{
  const [k,...values]=line.split('|');
  if(values.length!==5||values.some(s=>!s))throw Error('casefile '+k);
  return [k,values];
}));
export function dossier(story,language) {
  const col=Math.max(0,languages.indexOf(language));
  if(!Number.isInteger(story)||!rows[story])throw Error('casefile');
  const v=Object.fromEntries(rows[story].map(([k,values])=>[k,values[col]]));
  const list=k=>v[k].split('、');
  const traits=list('traits');
  const sites=list('sites').map((name,i)=>({
    name,traits:[traits[i&1],traits[2+(i>>1&1)],traits[4+(i>>2&1)]]
  }));
  return {title:v.title,brief:v.brief,scene:v.scene,device:v.device,source:v.source,hint:v.hint,
    sites,answers:list('answers'),objects:list('objects'),reasons:list('reasons'),
    questions:Array.from({length:12},(_,i)=>v['q'+i]),endings:[v.end0,v.end1,v.end2]};
}
const digit=n=>String(n).padStart(2,'0');
export function clock(story,stamp){
  const minutes=[370,1098,723][story]+stamp*[12,16,7][story];
  return digit(Math.floor(minutes/60))+':'+digit(minutes%60);
}
