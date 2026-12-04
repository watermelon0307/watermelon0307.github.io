/* WARMTH EATS 暖食：新加的畫面（分頁、首頁、AI 點餐助手、現實外賣、分類、成分、優惠券）的五種語言。
   語言跟著餘溫的 warmth.lang（簡中／繁中／日／韓／英）；找不到就用繁中。
   舊有的餐點描述、店家故事目前只有中文（簡中由 yw-hans 自動轉）。 */
const KEY = 'warmth.lang';
const CODES = ['zh-Hant', 'zh-Hans', 'ja', 'ko', 'en'];
export function lang() {
  let v = '';
  try { v = localStorage.getItem(KEY) || ''; } catch (e) { v = ''; }
  if (CODES.includes(v)) return v;
  if (/^zh-(CN|SG|Hans)/i.test(v)) return 'zh-Hans';
  if (/^zh/i.test(v)) return 'zh-Hant';
  if (/^ja/i.test(v)) return 'ja';
  if (/^ko/i.test(v)) return 'ko';
  if (/^en/i.test(v)) return 'en';
  return 'zh-Hant';
}
const L = (h, s, j, k, e) => ({ 'zh-Hant': h, 'zh-Hans': s, ja: j, ko: k, en: e });
const DICT = {
  'tab.home': L('首頁', '首页', 'ホーム', '홈', 'Home'),
  'tab.explore': L('探索', '探索', 'さがす', '탐색', 'Explore'),
  'tab.cart': L('購物車', '购物车', 'カート', '장바구니', 'Cart'),
  'tab.orders': L('訂單', '订单', '注文', '주문', 'Orders'),
  'tab.me': L('我的', '我的', 'マイ', '나', 'Me'),
  'brand': L('WARMTH EATS · 暖食', 'WARMTH EATS · 暖食', 'WARMTH EATS · 暖食', 'WARMTH EATS · 暖食', 'WARMTH EATS'),
  'mode.virtual': L('虛擬外賣', '虚拟外卖', 'バーチャル', '가상 배달', 'Virtual'),
  'mode.virtual.sub': L('新霓市 · 虹幣', '新霓市 · 虹币', '新霓市 · 虹コイン', '신예시 · 무지개코인', 'Neon City · Rainbow Coins'),
  'mode.real': L('現實外賣', '现实外卖', 'リアル', '실제 배달', 'Real delivery'),
  'mode.real.sub': L('官方平台 · 真實付款', '官方平台 · 真实付款', '公式サービス · 実際の支払い', '공식 플랫폼 · 실제 결제', 'Official apps · real money'),
  'search.ph': L('搜尋美食、餐廳、甜品', '搜索美食、餐厅、甜品', '料理・お店・スイーツを検索', '음식, 식당, 디저트 검색', 'Search food, restaurants, desserts'),
  'hero.title': L('今天想吃點什麼？', '今天想吃点什么？', '今日は何を食べる？', '오늘 뭐 먹을까요?', 'What do you feel like eating?'),
  'hero.sub': L('讓 AI 幫你挑選今天的美味。', '让 AI 帮你挑选今天的美味。', 'AI に今日のおいしいを選んでもらおう。', 'AI가 오늘의 맛을 골라 줄게요.', 'Let AI pick something good for today.'),
  'hero.btn': L('AI 幫我選餐', 'AI 帮我选餐', 'AI におまかせ', 'AI 추천 받기', 'Pick for me'),
  'sec.cats': L('分類', '分类', 'カテゴリ', '카테고리', 'Categories'),
  'sec.cats.all': L('全部 {n} 類', '全部 {n} 类', '全 {n} カテゴリ', '전체 {n}개', 'All {n}'),
  'sec.today': L('今日美食推薦', '今日美食推荐', '今日のおすすめ', '오늘의 추천', "Today's picks"),
  'sec.today.sub': L('每天換一批', '每天换一批', '毎日入れ替え', '매일 바뀌어요', 'Changes daily'),
  'virtual.menu': L('虛擬菜單', '虚拟菜单', 'バーチャルメニュー', '가상 메뉴', 'Virtual menu'),
  'making': L('製作中', '制作中', '準備中', '준비 중', 'Coming soon'),
  'cat.empty': L('這一類的餐廳還在製作中，先看看其他分類吧。', '这一类的餐厅还在制作中，先看看其他分类吧。', 'このカテゴリのお店は準備中です。ほかのカテゴリをどうぞ。', '이 카테고리의 식당은 준비 중이에요. 다른 카테고리를 둘러보세요.', 'Restaurants in this category are still being made. Try another one.'),
  'allergen.title': L('成分提示', '成分提示', 'アレルゲン表示', '알레르기 정보', 'Allergens'),
  'allergen.none': L('沒有偵測到常見過敏原', '没有检测到常见过敏原', '主なアレルゲンは見つかりませんでした', '주요 알레르기 유발 성분이 없어요', 'No common allergens found'),
  'allergen.fine': L('依餐點名稱與描述標示可能含有的成分（虛擬餐點）。', '依餐点名称与描述标示可能含有的成分（虚拟餐点）。', '料理名と説明から含まれる可能性のある成分を表示しています（バーチャル料理）。', '메뉴 이름과 설명으로 포함 가능 성분을 표시해요 (가상 메뉴).', 'Shown from the dish name and description (virtual food).'),
  'allergen.warn': L('含有你設定不吃的：{x}', '含有你设定不吃的：{x}', '苦手に設定したものが入っています：{x}', '안 먹는다고 설정한 성분이 있어요: {x}', 'Contains something you avoid: {x}'),
  'note.title': L('餐點備註', '餐点备注', '料理へのメモ', '메뉴 요청사항', 'Dish note'),
  'note.ph': L('例如：不要香菜、醬料分開', '例如：不要香菜、酱料分开', '例：パクチー抜き、ソース別添え', '예: 고수 빼고, 소스 따로', 'e.g. no cilantro, sauce on the side'),
  'coupon.title': L('優惠券', '优惠券', 'クーポン', '쿠폰', 'Coupons'),
  'coupon.none': L('不使用', '不使用', '使わない', '사용 안 함', 'None'),
  'coupon.first': L('新霓市首單券 · 8 折（最多折 100）', '新霓市首单券 · 8 折（最多折 100）', '初回クーポン · 20% オフ（最大 100）', '첫 주문 쿠폰 · 20% 할인 (최대 100)', 'First order · 20% off (up to 100)'),
  'coupon.save': L('優惠折抵', '优惠折抵', 'クーポン割引', '쿠폰 할인', 'Coupon discount'),
  'ai.title': L('AI 點餐助手', 'AI 点餐助手', 'AI 注文アシスタント', 'AI 주문 도우미', 'AI meal helper'),
  'ai.sub': L('在這台手機上直接算，不會把你的偏好送出去。所有付款都要你自己按確認。', '在这台手机上直接算，不会把你的偏好送出去。所有付款都要你自己按确认。', 'この端末の中で計算し、好みを外部に送りません。支払いは必ずあなたが確認します。', '이 기기 안에서 계산하고 취향 정보를 밖으로 보내지 않아요. 결제는 항상 직접 확인해요.', 'Runs on this device; your preferences stay here. You always confirm payment yourself.'),
  'ai.ph': L('想吃什麼？例如：100 虹幣以內、不要洋蔥的午餐', '想吃什么？例如：100 虹币以内、不要洋葱的午餐', '何が食べたい？例：100 コイン以内、玉ねぎ抜きのランチ', '뭐 먹고 싶어요? 예: 100코인 이하, 양파 없는 점심', 'What do you want? e.g. lunch under 100 coins, no onion'),
  'ai.send': L('送出', '发送', '送信', '보내기', 'Send'),
  'ai.prefs': L('我的飲食偏好', '我的饮食偏好', '食の好み', '내 식습관', 'My food preferences'),
  'ai.hello': L('今天想吃點什麼？可以直接說預算、口味或不吃的東西，我幫你從新霓市的菜單裡挑。', '今天想吃点什么？可以直接说预算、口味或不吃的东西，我帮你从新霓市的菜单里挑。', '今日は何にする？予算や好み、苦手なものを言ってくれたら、新霓市のメニューから選ぶね。', '오늘 뭐 먹을까요? 예산이나 입맛, 못 먹는 걸 말해 주면 신예시 메뉴에서 골라 줄게요.', 'What are you in the mood for? Tell me a budget, a taste, or what to avoid and I will pick from Neon City menus.'),
  'ai.add': L('加入購物車', '加入购物车', 'カートに入れる', '장바구니에 담기', 'Add to cart'),
  'ai.addall': L('整組加入購物車', '整组加入购物车', 'まとめてカートへ', '세트로 담기', 'Add the set to cart'),
  'ai.tocheckout': L('去結帳確認', '去结账确认', '注文内容を確認', '결제 확인하러 가기', 'Review & confirm'),
  'ai.eat': L('一起吃飯', '一起吃饭', '一緒に食べる', '같이 먹기', 'Eat together'),
  'ai.remind.ok': L('好，{t} 提醒你吃飯。', '好，{t} 提醒你吃饭。', 'OK、{t} にお知らせするね。', '좋아요, {t}에 식사 알림을 드릴게요.', 'OK, I will remind you to eat at {t}.'),
  'ai.remind.fine': L('餘溫開著的時候會跳出提醒；App 版會用系統通知。', '余温开着的时候会跳出提醒；App 版会用系统通知。', '餘溫を開いているときに通知します（アプリ版はシステム通知）。', '여온이 열려 있을 때 알려 줘요 (앱 버전은 시스템 알림).', 'Shows while WARMTH is open; the app version uses system notifications.'),
  'ai.none': L('照這些條件找不到，換個說法或放寬一點試試？', '照这些条件找不到，换个说法或放宽一点试试？', 'この条件では見つからなかった。少し条件をゆるめてみる？', '이 조건으로는 못 찾았어요. 조건을 조금 바꿔 볼까요?', 'Nothing matches that. Want to loosen it a bit?'),
  'ai.noorder': L('還沒有之前的訂單可以再點。', '还没有之前的订单可以再点。', 'まだ前回の注文がありません。', '아직 이전 주문이 없어요.', 'No previous order yet.'),
  'ai.reorder': L('上次是這些，要放回購物車嗎？（送出前你會再確認一次）', '上次是这些，要放回购物车吗？（送出前你会再确认一次）', '前回はこれだったよ。カートに戻す？（送信前にもう一度確認します）', '지난번 주문이에요. 장바구니에 다시 담을까요? (보내기 전에 한 번 더 확인해요)', 'Last time you had these. Put them back in the cart? (You confirm before sending.)'),
  'ai.order.note': L('我只會幫你整理購物車，付款要你自己在結帳頁按下去。', '我只会帮你整理购物车，付款要你自己在结账页按下去。', 'カートの準備までするね。支払いはあなたが確認画面で押してね。', '장바구니 정리까지만 해요. 결제는 결제 화면에서 직접 눌러 주세요.', 'I only prepare the cart. You press pay on the checkout page.'),
  'ai.cheap': L('比較了實際總價（含客製加價），由便宜到貴：', '比较了实际总价（含客制加价），由便宜到贵：', '実際の合計（カスタム料金込み）で安い順に並べたよ：', '실제 총액(옵션 포함)으로 저렴한 순서예요:', 'Compared real totals (with add-ons), cheapest first:'),
  'ai.combo': L('幫你搭了一組：主食＋配菜＋飲品', '帮你搭了一组：主食＋配菜＋饮品', 'セットにしたよ：主食＋サイド＋ドリンク', '세트로 골랐어요: 메인 + 사이드 + 음료', 'Here is a set: main + side + drink'),
  'ai.pick': L('這幾道符合你說的：', '这几道符合你说的：', '条件に合うのはこれ：', '말한 조건에 맞는 메뉴예요:', 'These match what you said:'),
  'ai.excluded': L('已避開：{x}', '已避开：{x}', '除外したもの：{x}', '제외했어요: {x}', 'Avoided: {x}'),
  'ai.budget': L('預算 {n} 虹幣以內', '预算 {n} 虹币以内', '予算 {n} コイン以内', '예산 {n}코인 이하', 'Budget up to {n} coins'),
  'ai.real': L('現實外賣我不能替你下單或付款，可以幫你打開官方平台。', '现实外卖我不能替你下单或付款，可以帮你打开官方平台。', '実際の出前は代わりに注文・支払いできないよ。公式サービスを開くね。', '실제 배달은 대신 주문하거나 결제할 수 없어요. 공식 플랫폼을 열어 줄게요.', 'I cannot order or pay for real delivery, but I can open the official app.'),
  'pref.like': L('喜歡的口味', '喜欢的口味', '好きな味', '좋아하는 맛', 'Tastes I like'),
  'pref.avoid': L('不吃／過敏', '不吃／过敏', '苦手・アレルギー', '안 먹음 / 알레르기', 'Avoid / allergies'),
  'pref.budget': L('一餐預算（虹幣）', '一餐预算（虹币）', '1 食の予算（コイン）', '한 끼 예산 (코인)', 'Budget per meal (coins)'),
  'pref.words': L('其他不吃的（用逗號分開）', '其他不吃的（用逗号分开）', 'ほかに苦手なもの（カンマ区切り）', '그 밖에 안 먹는 것 (쉼표로 구분)', 'Other things to avoid (comma separated)'),
  'pref.fine': L('只存在這台裝置，只有你主動提供的才會用到。', '只存在这台设备，只有你主动提供的才会用到。', 'この端末だけに保存され、あなたが入力したものだけを使います。', '이 기기에만 저장되고, 직접 입력한 것만 사용해요.', 'Saved only on this device; only what you enter is used.'),
  'real.title': L('現實外賣', '现实外卖', 'リアルの出前', '실제 배달', 'Real delivery'),
  'real.lead': L('這裡是真的外賣平台。餘溫目前還沒有和任何平台合作，也沒有它們的下單權限：按下去會打開官方網站或 App，在那邊由你自己點餐、付款。', '这里是真的外卖平台。余温目前还没有和任何平台合作，也没有它们的下单权限：按下去会打开官方网站或 App，在那边由你自己点餐、付款。', 'ここは実在する出前サービスです。餘溫はまだどのサービスとも提携しておらず、注文の権限もありません。押すと公式サイトやアプリが開き、そこであなたが注文・支払いします。', '여기는 실제 배달 플랫폼이에요. 여온은 아직 어떤 플랫폼과도 제휴하지 않았고 주문 권한도 없어요. 누르면 공식 사이트나 앱이 열리고, 거기서 직접 주문하고 결제해요.', 'These are real delivery services. WARMTH has no partnership or ordering access yet: tapping opens the official site or app, where you order and pay yourself.'),
  'real.rules': L('AI 不會替你扣款、不會分享你的地址，也不會用虹幣買現實商品。虹幣只能用在虛擬外賣。', 'AI 不会替你扣款、不会分享你的地址，也不会用虹币买现实商品。虹币只能用在虚拟外卖。', 'AI が勝手に支払ったり、住所を共有したり、虹コインで現実の商品を買うことはありません。虹コインはバーチャル専用です。', 'AI는 대신 결제하거나 주소를 공유하지 않고, 무지개코인으로 실제 상품을 사지 않아요. 무지개코인은 가상 배달 전용이에요.', 'AI never charges you, never shares your address, and never uses Rainbow Coins for real goods. Coins are for virtual delivery only.'),
  'real.region': L('地區', '地区', '地域', '지역', 'Region'),
  'real.open': L('打開官網', '打开官网', '公式サイトへ', '공식 사이트 열기', 'Open site'),
  'real.status': L('未合作 · 只開官網', '未合作 · 只开官网', '未提携 · 公式サイトのみ', '미제휴 · 공식 사이트만', 'Not partnered · link only'),
  'real.plan': L('之後若取得平台正式授權，才會接上訂單同步與配送追蹤；在那之前不會有任何假訂單或假配送。', '之后若取得平台正式授权，才会接上订单同步与配送追踪；在那之前不会有任何假订单或假配送。', '正式な許可を得られたら注文連携と配達追跡をつなぎます。それまで偽の注文や配達は表示しません。', '정식 승인을 받은 뒤에야 주문 연동과 배달 추적을 연결해요. 그전에는 가짜 주문이나 배달을 보여주지 않아요.', 'Order sync and tracking will only be connected after official authorization; until then there are no fake orders or deliveries.'),
  'real.leave': L('要離開餘溫，打開 {n} 的官方網站嗎？', '要离开余温，打开 {n} 的官方网站吗？', '餘溫を離れて {n} の公式サイトを開きますか？', '여온을 나가서 {n} 공식 사이트를 열까요?', 'Leave WARMTH and open the official {n} site?'),
  'q.0': L('今天吃什麼？', '今天吃什么？', '今日何食べる？', '오늘 뭐 먹지?', 'What should I eat?'),
  'q.1': L('午餐 150 虹幣以內', '午餐 150 虹币以内', 'ランチ 150 コイン以内', '점심 150코인 이하', 'Lunch under 150'),
  'q.2': L('我想喝奶茶', '我想喝奶茶', 'ミルクティー飲みたい', '밀크티 마시고 싶어', 'I want milk tea'),
  'q.3': L('不要洋蔥', '不要洋葱', '玉ねぎ抜き', '양파 빼고', 'No onion'),
  'q.4': L('幫我搭配套餐', '帮我搭配套餐', 'セットを組んで', '세트로 골라 줘', 'Make me a set'),
  'q.5': L('哪個便宜？', '哪个便宜？', 'どれが安い？', '뭐가 제일 싸?', "What's cheapest?"),
  'q.6': L('跟角色一起吃飯', '跟角色一起吃饭', 'キャラと一緒に食べる', '캐릭터랑 같이 먹기', 'Eat with a character'),
  'q.7': L('再點一次上次的', '再点一次上次的', '前回と同じもの', '지난번 메뉴 다시', 'Reorder last meal'),
  'q.8': L('晚上六點提醒我吃飯', '晚上六点提醒我吃饭', '18 時に食事リマインド', '저녁 6시에 식사 알림', 'Remind me at 6 pm'),
  'q.9': L('幫我點外賣', '帮我点外卖', '注文を準備して', '주문 준비해 줘', 'Get an order ready'),
  'ai.zhonly': L('', '', '※ 自由入力は今のところ中国語だけ理解できます。下のボタンはどの言語でも使えます。', '※ 직접 입력은 지금은 중국어만 이해해요. 아래 버튼은 어느 언어에서나 쓸 수 있어요.', 'Note: typed requests are understood in Chinese only for now; the buttons below work in any language.'),
  'me.favs': L('收藏中心', '收藏中心', 'お気に入り', '즐겨찾기', 'Favorites'),
  'me.favs.sub': L('喜歡的餐廳、餐點', '喜欢的餐厅、餐点', '好きなお店と料理', '좋아하는 식당과 메뉴', 'Saved restaurants and dishes'),
  'me.diary': L('美食日記', '美食日记', 'グルメ日記', '맛집 일기', 'Food diary'),
  'me.ai': L('AI 點餐助手', 'AI 点餐助手', 'AI 注文アシスタント', 'AI 주문 도우미', 'AI meal helper'),
  'me.ai.sub': L('飲食偏好、預算、不吃的東西', '饮食偏好、预算、不吃的东西', '好み・予算・苦手なもの', '취향, 예산, 안 먹는 것', 'Tastes, budget, things to avoid'),
  'me.real': L('現實外賣', '现实外卖', 'リアルの出前', '실제 배달', 'Real delivery'),
  'me.real.sub': L('打開官方平台（未合作）', '打开官方平台（未合作）', '公式サービスを開く（未提携）', '공식 플랫폼 열기 (미제휴)', 'Open official services (not partnered)'),
  'added': L('加入購物車了', '加入购物车了', 'カートに入れたよ', '장바구니에 담았어요', 'Added to cart'),
  'cart.empty': L('購物車是空的', '购物车是空的', 'カートは空です', '장바구니가 비어 있어요', 'Your cart is empty'),
  'cart.empty.sub': L('去逛逛吧，3D 的料理在等你。', '去逛逛吧，3D 的料理在等你。', '3D の料理が待ってるよ。', '3D 요리가 기다리고 있어요.', 'Go explore. The 3D dishes are waiting.')
};
export function t(k, vars) {
  const d = DICT[k]; let s = d ? (d[lang()] || d['zh-Hant']) : k;
  if (vars) Object.keys(vars).forEach((v) => { s = s.split('{' + v + '}').join(vars[v]); });
  return s;
}
// 分類名稱
const CAT = {
  bento: L('中式快餐', '中式快餐', '中華・弁当', '중식 도시락', 'Chinese & bento'), noodle: L('拉麵米粉', '拉面米粉', 'ラーメン・麺', '라멘・국수', 'Ramen & noodles'),
  burger: L('漢堡炸雞', '汉堡炸鸡', 'バーガー・チキン', '버거・치킨', 'Burgers & chicken'), drink: L('奶茶果茶', '奶茶果茶', 'ミルクティー', '밀크티・과일차', 'Milk & fruit tea'),
  dessert: L('蛋糕甜品', '蛋糕甜品', 'ケーキ・スイーツ', '케이크・디저트', 'Cakes & desserts'), jp: L('日式料理', '日式料理', '和食', '일식', 'Japanese'),
  hotpot: L('火鍋麻辣燙', '火锅麻辣烫', '鍋・麻辣湯', '훠궈・마라탕', 'Hot pot'), market: L('生鮮超市', '生鲜超市', 'スーパー', '신선 마트', 'Grocery'),
  kr: L('韓式料理', '韩式料理', '韓国料理', '한식', 'Korean'), western: L('西式料理', '西式料理', '洋食', '양식', 'Western'),
  pizza: L('披薩', '披萨', 'ピザ', '피자', 'Pizza'), dumpling: L('餃子包點', '饺子包点', '餃子・点心', '만두・딤섬', 'Dumplings & buns'),
  snackbar: L('燒烤小吃', '烧烤小吃', '串焼き・軽食', '꼬치・분식', 'Grill & street food'), brunch: L('早餐早午餐', '早餐早午餐', '朝食・ブランチ', '아침・브런치', 'Breakfast & brunch'),
  veg: L('沙拉輕食', '沙拉轻食', 'サラダ・軽食', '샐러드・가벼운 식사', 'Salads & light'), curry: L('咖哩料理', '咖喱料理', 'カレー', '카레', 'Curry'),
  seafood: L('海鮮料理', '海鲜料理', '海鮮', '해산물', 'Seafood'), cafe: L('咖啡飲品', '咖啡饮品', 'コーヒー', '커피', 'Coffee'),
  icecream: L('冰淇淋', '冰淇淋', 'アイス', '아이스크림', 'Ice cream'), fruit: L('新鮮水果', '新鲜水果', 'フルーツ', '과일', 'Fresh fruit'),
  bakery: L('麵包烘焙', '面包烘焙', 'パン', '베이커리', 'Bakery'), snack: L('零食糖果', '零食糖果', 'お菓子', '과자・사탕', 'Snacks & candy'),
  store: L('便利商店', '便利商店', 'コンビニ', '편의점', 'Convenience store'), flower: L('鮮花禮品', '鲜花礼品', '花・ギフト', '꽃・선물', 'Flowers & gifts'),
  dream: L('夢幻料理', '梦幻料理', 'ゆめかわ料理', '드림 푸드', 'Dreamy food'), night: L('宵夜', '宵夜', '夜食', '야식', 'Late night')
};
const CATS_SHORT = {
  bento: L('便當', '便当', '弁当', '도시락', 'Bento'), noodle: L('麵食', '面食', '麺', '면', 'Noodles'), burger: L('速食', '快餐', 'ファスト', '패스트푸드', 'Fast food'),
  drink: L('奶茶', '奶茶', 'ミルクティー', '밀크티', 'Milk tea'), dessert: L('甜品', '甜品', 'スイーツ', '디저트', 'Desserts'), jp: L('日式', '日式', '和食', '일식', 'Japanese'),
  hotpot: L('火鍋', '火锅', '鍋', '훠궈', 'Hot pot'), market: L('超市', '超市', 'スーパー', '마트', 'Grocery')
};
export function catName(c, short) { const d = (short && CATS_SHORT[c.id]) || CAT[c.id]; return d ? (d[lang()] || d['zh-Hant']) : (short ? c.s || c.n : c.n); }
// 過敏原名稱
const ALG = {
  milk: L('乳製品', '乳制品', '乳', '유제품', 'Milk'), egg: L('蛋', '蛋', '卵', '달걀', 'Egg'), gluten: L('麩質（小麥）', '麸质（小麦）', '小麦', '밀(글루텐)', 'Gluten (wheat)'),
  soy: L('大豆', '大豆', '大豆', '대두', 'Soy'), nut: L('堅果', '坚果', 'ナッツ', '견과류', 'Nuts'), seafood: L('海鮮', '海鲜', '魚介', '해산물', 'Seafood'), sesame: L('芝麻', '芝麻', 'ごま', '참깨', 'Sesame')
};
export function algName(id) { const d = ALG[id]; return d ? (d[lang()] || d['zh-Hant']) : id; }
export const ALG_IDS = Object.keys(ALG);
