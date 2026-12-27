'use strict';
/* Original, complete sentences. Food names come from the same index that
   powers the 3D kitchen. No recording or outside service is needed. */
const BluuPhrases=window.BluuPhrases=(()=>{
const src=`
#日常
你好。|Hello.|こんにちは。|안녕하세요.
謝謝你的幫忙。|Thank you for your help.|助けてくださってありがとうございます。|도와주셔서 감사합니다.
不好意思，請問一下。|Excuse me, may I ask you something?|すみません、ちょっとお伺いしてもいいですか。|실례지만, 한 가지 여쭤봐도 될까요?
可以說慢一點嗎？|Could you speak more slowly, please?|もう少しゆっくり話していただけますか。|조금 더 천천히 말씀해 주시겠어요?
可以寫下來嗎？|Could you write that down, please?|書いていただけますか。|적어 주시겠어요?
可以在這裡等一下嗎？|May I wait here for a moment?|ここで少し待ってもいいですか。|여기서 잠깐 기다려도 될까요?
可以幫我們拍張照嗎？|Could you take a photo of us, please?|写真を撮っていただけますか。|저희 사진을 찍어 주시겠어요?
這裡可以拍照嗎？|Is photography allowed here?|ここで写真を撮ってもいいですか。|여기서 사진을 찍어도 되나요?
我正在找遺失的東西。|I am looking for something I lost.|落とし物を探しています。|잃어버린 물건을 찾고 있어요.
#問路
可以在地圖上指給我看嗎？|Could you show me on the map?|地図で教えていただけますか。|지도에서 가리켜 주시겠어요?
走到這裡要多久？|How long does it take to walk here?|ここまで歩いてどのくらいかかりますか。|여기까지 걸어서 얼마나 걸리나요?
洗手間在哪裡？|Where is the restroom?|トイレはどこですか。|화장실이 어디에 있나요?
附近有無障礙洗手間嗎？|Is there an accessible restroom nearby?|近くにバリアフリートイレはありますか。|근처에 장애인 화장실이 있나요?
電梯在哪裡？|Where is the elevator?|エレベーターはどこですか。|엘리베이터가 어디에 있나요?
有不用走樓梯的路線嗎？|Is there a step-free route?|段差のないルートはありますか。|계단이나 턱이 없는 길이 있나요?
哪裡可以裝飲用水？|Where can I refill my water bottle with drinking water?|水筒に飲み水を入れられる場所はどこですか。|어디에서 물병에 마실 물을 받을 수 있나요?
入口在哪裡？|Where is the entrance?|入口はどこですか。|입구가 어디에 있나요?
哪個出口最近？|Which exit is closest?|一番近い出口はどこですか。|어느 출구가 가장 가깝나요?
#機場
請問報到櫃檯在哪裡？|Where is the check-in counter, please?|チェックインカウンターはどこですか。|체크인 카운터가 어디에 있나요?
哪裡可以確認登機口？|Where can I check my boarding gate?|搭乗口はどこで確認できますか。|탑승구를 어디서 확인할 수 있나요?
這件行李可以帶上飛機嗎？|May I take this bag into the cabin?|この荷物は機内に持ち込めますか。|이 짐을 기내에 가지고 탈 수 있나요?
請問轉機要怎麼走？|Which way is it for connecting flights?|乗り継ぎはどちらですか。|환승하려면 어디로 가야 하나요?
需要再領一次托運行李嗎？|Do I need to collect my checked baggage here?|ここで預けた荷物を受け取る必要がありますか。|여기에서 위탁 수하물을 찾아야 하나요?
我的行李還沒出來。|My luggage has not arrived at baggage claim.|預けた荷物がまだ出てきません。|제 짐이 아직 나오지 않았어요.
可以給我延誤證明嗎？|Could I have written confirmation of the delay?|遅延証明書をいただけますか。|지연 확인서를 발급해 주시겠어요?
#交通
請問要在哪個月台搭車？|Which platform should I use?|何番ホームから乗ればいいですか。|몇 번 승강장에서 타야 하나요?
這班車會停這一站嗎？|Does this train stop at this station?|この電車はこの駅に止まりますか。|이 열차가 이 역에 정차하나요?
我應該在哪一站轉車？|At which stop should I transfer?|どこで乗り換えればいいですか。|어느 역에서 갈아타야 하나요?
末班車是幾點？|What time is the last train?|終電は何時ですか。|막차가 몇 시인가요?
下一班公車何時到？|When does the next bus arrive?|次のバスはいつ来ますか。|다음 버스는 언제 오나요?
我坐錯方向了，怎麼回去？|I went the wrong way. How can I get back?|反対方向に乗ってしまいました。どうやって戻れますか。|반대 방향으로 탔어요. 어떻게 돌아가나요?
這張交通卡可以用嗎？|Can I use this transit card?|この交通系カードは使えますか。|이 교통카드를 사용할 수 있나요?
請問哪裡能儲值？|Where can I top up my card?|どこでチャージできますか。|어디서 충전할 수 있나요?
請問這裡有置物櫃嗎？|Are there any lockers here?|ここにコインロッカーはありますか。|여기에 물품 보관함이 있나요?
請送我到這個地址。|Please take me to this address.|この住所までお願いします。|이 주소로 가 주세요.
#飯店
我有訂房。|I have a reservation.|宿泊の予約をしています。|숙박 예약을 했어요.
請問幾點能入住？|What time is check-in?|チェックインは何時からですか。|체크인은 몇 시부터인가요?
退房時間是幾點？|What time is check-out?|チェックアウトは何時までですか。|체크아웃은 몇 시까지인가요?
我可以寄放行李嗎？|Could I leave my luggage here?|荷物を預かっていただけますか。|짐을 맡길 수 있나요?
早餐幾點開始？在哪裡用餐？|When and where is breakfast served?|朝食は何時から、どこでいただけますか。|아침 식사는 몇 시부터 어디에서 할 수 있나요?
要怎麼連接無線網路？|How can I connect to Wi-Fi?|Wi-Fiに接続するにはどうすればいいですか。|와이파이에 어떻게 연결하나요?
可以借轉接頭嗎？|May I borrow a plug adapter?|変換プラグをお借りできますか。|변환 플러그를 빌릴 수 있나요?
可以再給我一條毛巾嗎？|Could I have another towel?|タオルをもう一枚いただけますか。|수건을 한 장 더 주시겠어요?
房間裡的空調無法啟動。|The air conditioner in my room will not turn on.|部屋のエアコンがつきません。|방의 에어컨이 켜지지 않아요.
#餐廳
請問有空位嗎？|Do you have a table available?|空いている席はありますか。|빈자리가 있나요?
需要先抽號碼牌嗎？|Do I need to take a number first?|先に整理券を取る必要がありますか。|먼저 번호표를 뽑아야 하나요?
大概要等多久？|About how long is the wait?|どのくらい待ちますか。|얼마나 기다려야 하나요?
可以看一下菜單嗎？|May I see the menu?|メニューを見せていただけますか。|메뉴를 보여 주시겠어요?
請給我這個。|I would like this, please.|これをお願いします。|이걸로 주세요.
請問這道菜有哪些食材？|What ingredients are in this dish?|この料理には何が入っていますか。|이 요리에는 어떤 재료가 들어가나요?
可以確認包裝上的過敏原嗎？|Could you check the allergens listed on the package?|包装のアレルゲン表示を確認していただけますか。|포장의 알레르기 유발 성분 표시를 확인해 주시겠어요?
請給我一杯水。|May I have a glass of water?|お水を一杯いただけますか。|물 한 잔 주시겠어요?
有素食選項嗎？|Do you have any vegetarian options?|ベジタリアン向けの料理はありますか。|채식 메뉴가 있나요?
這道菜可以做成不辣的嗎？|Could you make this dish without hot spices?|辛くしないでいただけますか。|맵지 않게 해 주실 수 있나요?
可以外帶嗎？|Can I get this to go?|持ち帰りはできますか。|포장할 수 있나요?
麻煩結帳。|May I have the bill, please?|お会計をお願いします。|계산해 주세요.
可以分開結帳嗎？|Can we pay separately?|別々にお会計できますか。|따로 계산할 수 있나요?
#購物
這個多少錢？|How much is this?|これはいくらですか。|이건 얼마인가요?
有其他尺寸嗎？|Does this come in other sizes?|ほかのサイズはありますか。|다른 사이즈가 있나요?
我可以試穿嗎？|May I try this on?|試着してもいいですか。|입어 봐도 될까요?
可以用現金嗎？|May I pay in cash?|現金で支払えますか。|현금으로 결제할 수 있나요?
可以刷卡嗎？|May I pay by card?|カードは使えますか。|카드로 결제할 수 있나요?
可以給我收據嗎？|Could I have a receipt?|レシートをいただけますか。|영수증을 주시겠어요?
保存期限標在哪裡？|Where is the date marked on the package?|期限はどこに表示されていますか。|기한이 어디에 표시되어 있나요?
這個需要冷藏嗎？|Does this need refrigeration?|これは冷蔵が必要ですか。|냉장 보관해야 하나요?
請問如何辦理退換貨？|How do returns or exchanges work?|返品や交換はどうすればいいですか。|반품이나 교환은 어떻게 하나요?
#就醫求助
我需要協助。|I need help.|助けてください。|도와주세요.
請幫我叫救護車。|Please call an ambulance for me.|救急車を呼んでください。|구급차를 불러 주세요.
請幫我聯絡家人。|Please help me contact my family.|家族への連絡を手伝ってください。|가족에게 연락할 수 있게 도와주세요.
我想看醫生。|I need to see a doctor.|診察を受けたいです。|진료를 받고 싶어요.
可以請口譯員協助嗎？|Could I have an interpreter, please?|通訳をお願いできますか。|통역을 부탁드려도 될까요?
我有食物過敏。|I have a food allergy.|食物アレルギーがあります。|음식 알레르기가 있어요.
這裡不舒服。|I feel discomfort here.|ここに違和感があります。|여기가 불편해요.
這是我目前的用藥清單。|This is a list of my current medicines.|現在使っている薬の一覧です。|현재 사용 중인 약 목록입니다.
我和同行的人走散了。|I have lost sight of my group.|同行者とはぐれました。|일행을 놓쳤어요.
我的護照不見了。|I have lost my passport.|パスポートをなくしました。|여권을 잃어버렸어요.
最近的警察局在哪裡？|Where is the nearest police station?|最寄りの警察署はどこですか。|가장 가까운 경찰서가 어디에 있나요?
#生活
請問垃圾要怎麼分類？|How should I sort the trash?|ごみはどのように分別しますか。|쓰레기는 어떻게 분리배출하나요?
這裡可以回收嗎？|Can I recycle this here?|ここでリサイクルできますか。|여기서 재활용할 수 있나요?
請問要怎麼操作這台洗衣機？|How do I use this washing machine?|この洗濯機はどうやって使いますか。|이 세탁기는 어떻게 사용하나요?
洗衣劑需要另外買嗎？|Do I need to buy detergent separately?|洗剤は別途購入する必要がありますか。|세제를 따로 구매해야 하나요?
我想寄這張明信片到海外。|I would like to send this postcard overseas.|このはがきを海外に送りたいです。|이 엽서를 해외로 보내고 싶어요.
請問要貼多少郵資？|How much postage do I need?|切手はいくら分必要ですか。|우표를 얼마짜리로 붙여야 하나요?
#標示
請勿進入|No entry|立入禁止|출입 금지
禁止拍照|No photography|撮影禁止|촬영 금지
禁止飲食|No eating or drinking|飲食禁止|음식물 섭취 금지
臨時休息|Temporarily closed|臨時休業|임시 휴업
暫停服務|Out of service|利用休止|이용 중지
今日售完|Sold out for today|本日売り切れ|오늘 매진
終點站|Terminus|終点|종점
本車不停靠|Does not stop here|当駅通過|무정차 통과
延誤|Delay|遅延|지연
停駛|Service suspended|運休|운행 중단
轉乘|Transfer|乗り換え|환승
出口|Exit|出口|출구
入口|Entrance|入口|입구
售票機|Ticket machine|券売機|발매기
遺失物招領|Lost and found|遺失物取扱所|분실물 센터
兌幣機|Currency exchange machine|両替機|환전기
可燃垃圾|Burnable trash|燃えるごみ|일반 쓰레기
資源回收|Recycling|資源ごみ|재활용 쓰레기
冷藏保存|Keep refrigerated|要冷蔵|냉장 보관
冷凍保存|Keep frozen|要冷凍|냉동 보관
成分|Ingredients|原材料名|원재료명
過敏原|Allergens|アレルゲン|알레르기 유발 성분
最佳賞味期限|Best before|賞味期限|품질유지기한
食用期限|Use by|消費期限|소비기한
洗衣|Wash|洗濯|세탁
脫水|Spin|脱水|탈수
烘乾|Dry|乾燥|건조
冷氣|Cooling|冷房|냉방
暖氣|Heating|暖房|난방
除濕|Dehumidify|除湿|제습
開始|Start|スタート|시작
停止|Stop|停止|정지
`;
const list=[];let kind='';
for(const line of src.trim().split('\n')){
 if(line.startsWith('#')){kind=line.slice(1);continue}
 const [zh,en,ja,ko]=line.split('|');
 list.push({zh,en,ja,ko,kind,id:'w'+list.length})
}
const foods=Pantry.rows.map(d=>({zh:d.n,en:d.en,ja:d.ja,ko:d.ko,id:'f'+d.no,kind:'食材',food:d.id}));
const allergens=`
蛋|Egg|卵|달걀
牛奶和乳製品|Milk and dairy|乳・乳製品|우유 및 유제품
花生|Peanuts|落花生（ピーナッツ）|땅콩
堅果|Tree nuts|木の実類|견과류
小麥|Wheat|小麦|밀
大豆|Soy|大豆|대두
魚類|Fish|魚類|생선
甲殼類|Crustaceans|甲殻類|갑각류
蝦|Shrimp|えび|새우
蟹|Crab|かに|게
貝類|Shellfish (molluscs)|貝類|조개류
芝麻|Sesame|ごま|참깨
蕎麥|Buckwheat|そば|메밀
奇異果|Kiwifruit|キウイフルーツ|키위
`.trim().split('\n').map((s,i)=>{const [zh,en,ja,ko]=s.split('|');return {zh,en,ja,ko,id:'a'+i}});
const names={zh:'繁體中文',en:'英文',ja:'日文',ko:'韓文'},codes={zh:'zh-TW',en:'en-US',ja:'ja-JP',ko:'ko-KR'};
const allergy={
 zh:a=>'我對以下食物過敏\n'+a+'\n請確認原料、調味料、烹調用油和共用器具是否可能接觸。如果無法確認，請告訴我。',
 en:a=>'I am allergic to\n'+a+'\nPlease check the ingredients, seasonings, cooking oil and any contact through shared utensils. Please tell me if you are unsure.',
 ja:a=>'次の食物にアレルギーがあります。\n'+a+'\n原材料、調味料、調理油と共用の調理器具を通じて混入する可能性をご確認ください。わからない場合は教えてください。',
 ko:a=>'다음 식품에 알레르기가 있습니다.\n'+a+'\n재료, 양념, 조리용 기름, 그리고 공용 조리 도구를 통한 교차 접촉 가능성을 확인해 주세요. 확실하지 않으면 알려 주세요.'
};
return {list,foods,allergens,names,codes,allergy,all:[...list,...foods]}
})();
