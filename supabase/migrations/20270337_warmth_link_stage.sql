-- AI 主持人（海龜湯、禁語、誰是臥底、桌遊輔助）和默契問答：謎底、發牌、開票、丟骰子都在伺服器，玩家的裝置在結束之前拿不到。
-- 1. 題庫：三十六碗海龜湯（湯面、湯底、線索）、禁語的詞、臥底的詞組。表格不開放，湯面以外的只有主持人和出題的人拿得到。
-- 2. 一局的進度由 warmth_link_host_deal / host_act 推進；mini_put 不能改有謎底的局，也不能把自己改成主持人。
-- 3. 通知：輪到誰、誰寫好了。只說有事，不帶題目和答案；同一局還沒送出的只留一則。
-- AI 主持人（link-ai 的 hostopen）用伺服器身分把 title、body（湯面）、vault（{"truth":湯底,"keys":[重點]}）寫進 data.by = 'ai' 的那一局。
-- 需要 20270312_warmth_link_base、20270315_warmth_link_mini。可以重複執行。
begin;
set local lock_timeout = '5s';

/* ---------- 題庫 ---------- */
create table if not exists public.warmth_host_soups (
  no smallint primary key, lv smallint not null, title text not null, face text not null, truth text not null,
  keys text[] not null,    -- 猜到哪幾點算猜到了
  cards jsonb not null     -- 線索卡 [[問題, y 是｜n 不是｜x 無關]]，沒有人主持的時候一張一張翻
);
create table if not exists public.warmth_host_words (word text primary key, lv smallint not null, also text[] not null default '{}', ban text[] not null);
create table if not exists public.warmth_host_pairs (a text not null, b text not null, lv smallint not null, primary key (a, b));

insert into public.warmth_host_soups(no, lv, title, face, truth, keys, cards)
select v.no, v.lv, v.title, v.face, v.truth, string_to_array(v.keys, '|'),
  (select jsonb_agg(jsonb_build_array(substr(c, 3), case left(c, 1) when '是' then 'y' when '否' then 'n' else 'x' end) order by n) from regexp_split_to_table(v.cards, '／') with ordinality x(c, n))
from (values
  (1, 1, '每天多一雙鞋',
   '老春的鞋店收起來之後，每天早上門口都會多出一雙舊鞋，沒有一雙是他賣出去的。一個月後，他把店重新開了。',
   '老春賣了三十年鞋，也順手幫人修鞋，只是從來沒當成生意。店收了，鄰居找不到別人修，就把壞掉的鞋放在他門口，鞋裡塞著姓名和電話。他看著一地的鞋才明白大家需要的不是新鞋，於是重新開門，這次只修不賣。',
   '鞋是鄰居自己放的|鞋都壞了，要請他修|重新開的是修鞋店',
   '是 鞋子都有壞掉的地方嗎／否 是同一個人放的嗎／否 有人在惡作劇嗎／是 老春會修鞋嗎／無 跟鞋子的牌子有關嗎／是 放鞋的人認識老春嗎／否 重新開門之後還賣新鞋嗎'),
  (2, 1, '十三樓的燈',
   '小敏每天下班走到樓下，都會先抬頭看十三樓的一扇窗。窗裡亮著一盞小燈，她就放心上樓。今天那扇窗亮得很漂亮，她卻轉身跑去警衛室。',
   '十三樓就是小敏自己的家。她一個人住，出門前只給貓留一盞小夜燈。今天整間屋子的燈都開著，代表有人在她家裡。',
   '那是她自己的家|她一個人住|燈全亮代表有別人在裡面',
   '是 十三樓的窗戶是她家嗎／否 她跟家人一起住嗎／是 平常的燈是她自己留的嗎／無 燈是什麼顏色重要嗎／否 她跟警衛約好了嗎／是 她覺得有危險嗎／是 今天的燈比平常多嗎'),
  (3, 1, '沒有人鼓掌',
   '最後一個音結束，全場沒有一個人鼓掌。鋼琴家看著台下，眼淚掉了下來，說這是他聽過最熱烈的掌聲。',
   '這場演奏會是為聽不見的孩子辦的。他們把手掌貼在木頭地板上，用振動聽完整首曲子，最後一起舉起雙手，在空中輕輕轉動。那是手語裡的掌聲。',
   '台下的觀眾聽不見|他們用手語的方式鼓掌|他們靠振動感覺音樂',
   '否 他彈得不好嗎／是 觀眾喜歡這場演奏嗎／是 觀眾有做出動作嗎／否 觀眾是睡著了嗎／是 觀眾跟一般人有不一樣的地方嗎／無 跟曲子是誰寫的有關嗎／否 觀眾聽得見琴聲嗎'),
  (4, 2, '八年的電話號碼',
   '老周每個月繳錢留著一支沒有人在用的號碼，繳了八年。有一天他照常打過去，居然有人接了。他高興得說不出話，隔天就去把號碼停掉。',
   '號碼是兒子的。八年前兩人大吵一架，兒子把手機丟在抽屜裡離家。老周怕他哪天想通了打開手機，卻發現號碼沒了，就一直幫他繳。那天兒子真的開了機，當晚就回家了，號碼也就不用再留。',
   '號碼是離家的兒子的|他怕兒子想聯絡的時候找不到路|兒子接了電話，回家了',
   '是 號碼的主人是他的家人嗎／否 號碼的主人過世了嗎／否 接電話的是陌生人嗎／是 他在等一個人嗎／無 跟電話費多少有關嗎／是 他們以前吵過架嗎／否 停掉號碼是因為生氣嗎'),
  (5, 1, '少一個的全家福',
   '一家五口在照相館拍全家福，洗出來的照片裡只有四個人。老闆說沒有拍錯，全家也都很滿意，還把照片掛在店門口。',
   '這家照相館就是他們家開的，老闆是爸爸。他站在相機後面按快門，所以照片裡只有媽媽和三個孩子。',
   '老闆就是第五個人|拍照的人不會出現在照片裡',
   '否 有人遲到了嗎／否 照片後來被修過嗎／是 五個人當時都在照相館裡嗎／否 有人過世了嗎／是 照片掛在店門口有特別的原因嗎／是 老闆跟這一家人有關係嗎'),
  (6, 3, '三點十七分',
   '客廳的鐘停在三點十七分，媽媽一直不肯換電池。兒子趁她出門偷偷修好，她回來急得哭了。過了一會兒，她又笑了。',
   '爸爸失智之後，只要看到下午三點多，就會安安靜靜坐在門邊，等著去接兒子放學。鐘不走，他就永遠不會遲到。那天鐘動了，他一看已經五點，急著往外衝，在門口撞見修鐘的兒子，愣了一下說：你自己走回來了啊。他好久沒有認出兒子了。',
   '爸爸失智了|鐘停在他準備去接兒子放學的時間|他以為錯過了|他認出了兒子',
   '是 家裡還有另一個人嗎／是 那個人生病了嗎／否 三點十七分有人過世嗎／是 那個時間跟學校有關嗎／否 媽媽捨不得花錢買電池嗎／是 兒子小時候的事重要嗎／是 最後笑是因為兒子嗎／無 跟鐘是誰送的有關嗎'),
  (7, 1, '借傘的人',
   '每到下雨天，車站門口的老先生就把傘借給沒帶傘的人，從不登記，也不要求還。最後一把借出去，他自己淋雨回家，心情卻特別好。',
   '他在車站的失物招領處做了一輩子。沒有人來領的傘，時間到了就要銷毀，他捨不得，便申請拿出來送給需要的人。最後一把也送出去，表示沒有一把傘被丟掉。',
   '傘是沒有人來領的失物|再不送出去就會被銷毀|全部送完他才放心',
   '否 傘是他買的嗎／否 傘壞掉了嗎／是 傘跟車站有關嗎／是 他以前在車站工作嗎／否 他想認識借傘的人嗎／無 傘的顏色重要嗎／是 留在他手上反而不好嗎'),
  (8, 2, '一百萬的畫',
   '畫家在市集擺攤，每張畫都賣三百元，只有最前面那張標了一百萬。有人真的掏出一百萬，他搖搖頭說不賣。',
   '那張畫的是他走失的妹妹。標一百萬，路過的人就會停下來多看一眼，問他畫的是誰。他要的不是錢，是有人說一句我見過她。',
   '畫的是一個找不到的人|標高價是為了讓人停下來看|他要的是消息',
   '否 那張畫特別好嗎／是 他希望大家看那張畫嗎／是 畫的是真實的人嗎／否 那個人已經過世了嗎／否 出的錢不夠多嗎／無 其他的畫重要嗎／是 他認識畫裡的人嗎'),
  (9, 1, '二號，記得關瓦斯',
   '深夜節目的主持人每晚最後都說一句：二號，記得關瓦斯。聽眾都猜那是什麼暗號。最後一集，他改說：二號，我回去關。',
   '二號是他家的門牌。太太一個人在家，記性越來越差，唯一不會忘的是聽他的節目。他上班不能打電話，就在廣播裡提醒她。最後一集是他退休的日子，以後可以自己回家關了。',
   '二號是他家|他在提醒記性不好的太太|他退休了，可以回家照顧她',
   '是 真的有瓦斯要關嗎／否 那是跟聽眾約好的暗號嗎／是 有一個特別的聽眾嗎／否 那個聽眾是他的同事嗎／是 最後一集之後他的生活不一樣了嗎／否 二號是日期嗎／是 那個人容易忘記事情嗎'),
  (10, 3, '不存在的地址',
   '郵差收到一封信，地址已經不存在了。他沒有退回去，反而每個月照著寄件人的地址回一封。一年後，寄信的老太太特地坐車來找他道謝。',
   '那個村子為了蓋水庫沉在湖底。老太太七十歲才開始學寫字，第一封信就寄回老家，沒想過有人會收。郵差剛好也是那個村子的孩子，他回的每一封信都在寫村裡的事，哪棵樹結果了，哪戶人家的狗又跑出來。',
   '地址的那個地方被水庫淹了|老太太以前住在那裡|郵差也是同一個村子的人|回信寫的是村子的事',
   '是 那個地址以前真的有人住嗎／否 地址是寫錯了嗎／是 老太太以前住在那裡嗎／否 她要找某一個人嗎／是 那個地方消失的原因跟水有關嗎／否 郵差跟老太太是親戚嗎／是 郵差也知道那個地方嗎／無 信封的樣子重要嗎'),
  (11, 2, '每一層都停',
   '加班到半夜，阿德搭電梯下樓。電梯每一層都停，門打開，外面都沒有人。到了一樓，他對著天花板說了一聲謝謝。',
   '有個喝醉的男人拿著刀闖進一樓大廳，警衛從監視器看到阿德走進電梯，電話又打不通，只好遙控電梯每一層都停，拖到警察把人帶走。門打開的時候大廳都是警察，阿德聽完，對著監視器向警衛道謝。',
   '有人在控制電梯|一樓當時有危險|天花板上是監視器',
   '否 電梯壞了嗎／否 真的有鬼嗎／是 有人故意讓電梯停嗎／是 那個人是為了他好嗎／是 一樓發生了事情嗎／是 天花板上有東西嗎／無 阿德加班做什麼重要嗎／否 每一層都有人按電梯嗎'),
  (12, 1, '不會游泳的救生員',
   '海邊的救生員不會游泳，全村都知道，卻沒有人要換掉他。他們說有他在，三十年來沒有人溺水。',
   '他看天看浪的眼力是全村最好的。風一變，他就先吹哨子把人趕上岸，誰求情都沒用。三十年來沒有人溺水，是因為從來沒有人需要他下水。',
   '他很會看天氣和海浪|危險之前就不准人下水',
   '否 那片海很淺嗎／否 大家都不下水嗎／是 他有別的本事嗎／是 他會阻止別人嗎／否 有別人負責救人嗎／是 跟天氣有關嗎／否 他假裝不會游泳嗎'),
  (13, 1, '沒有少的麵包',
   '麵包店老闆知道每天是誰拿走架上的一個麵包，從來不說破。有一天打烊，麵包一個都沒有少，他立刻關店，跑了出去。',
   '附近一個獨居的老人沒錢又不好意思開口，老闆每天故意多做一個放在門邊。那天麵包還在，代表老人沒有來。老闆跑去他家，發現他摔倒在地上，趕緊送醫院。',
   '老闆是故意讓他拿的|沒有拿代表那個人出事了|他跑去救人',
   '是 老闆認識拿麵包的人嗎／否 老闆想抓小偷嗎／是 麵包是特地放在那裡的嗎／是 沒有少反而讓他擔心嗎／否 麵包有問題嗎／無 是什麼口味的麵包重要嗎／是 拿麵包的人一個人住嗎'),
  (14, 2, '安靜的婚禮',
   '婚禮上沒有音樂，賓客走路都踮著腳，沒有人開口。直到新郎說出第一句話，新娘就哭了，說她等了二十六年。',
   '新娘從小聽不見，前陣子動了手術，那天是機器第一次打開的日子。大家約好先不出聲，讓她這輩子聽到的第一句話，是新郎說的我願意。',
   '新娘以前聽不見|那天是她第一次聽見聲音|大家把第一句話留給新郎',
   '否 大家在生氣嗎／是 大家事先說好了嗎／是 跟新娘的身體有關嗎／否 新郎不能說話嗎／是 二十六年是新娘的年紀嗎／否 附近有人在睡覺嗎／是 那是新娘第一次聽見新郎的聲音嗎'),
  (15, 2, '一個人買兩張票',
   '小鎮的戲院，阿國每個星期五都買兩張票，一個人看電影。這個星期他只買了一張，看完卻比平常都開心。',
   '戲院規定至少賣出兩張票才開演。平常星期五晚上只有阿國一個客人，他只好自己買兩張。這個星期有另一個人先買了一張，他只要買一張就能看，而且終於有人跟他一起看電影了。',
   '不到兩張不開演|平常只有他一個觀眾|這次有別人也來了',
   '否 他在等一個人嗎／否 另一張票是留給過世的人嗎／是 跟戲院的規定有關嗎／是 平常看電影的人很少嗎／無 跟演哪一部電影有關嗎／否 他要用另一個位子放東西嗎／是 這個星期戲院裡有別人嗎'),
  (16, 1, '只有走出去的腳印',
   '早上醒來，院子積了厚厚一層雪。雪地上只有一排腳印，從屋子走到大門外。獨居的屋主看了一眼，立刻打電話報警。',
   '他還沒有出過門，腳印不是他的。昨晚下雪以前就有人躲進屋子裡，等雪停了才離開，所以只留下走出去的腳印。',
   '腳印不是屋主的|那個人在下雪以前就進來了',
   '否 腳印是屋主的嗎／否 有人倒著走嗎／是 雪是半夜下的嗎／是 有人進過屋子嗎／否 那個人現在還在屋子裡嗎／無 是男生還是女生重要嗎／是 那個人比雪還早到嗎'),
  (17, 2, '走音的鋼琴',
   '調音師來調琴，屋主先彈了一首曲子給他聽。聽完，調音師把工具收回箱子裡，只收了車錢，說這架琴不用調。',
   '琴是屋主的媽媽留下的，有一個鍵幾十年來都是走音的。屋主彈的是媽媽每天彈的那一首，連走音的地方都跟記憶裡一樣。調音師聽懂了，把它調準，那首歌就不見了。',
   '琴確實有一個音不準|那個走音是他對媽媽的記憶|調準就不像了',
   '否 琴本來就很準嗎／否 壞到不能修了嗎／是 那首曲子有特別的意義嗎／是 跟屋主的家人有關嗎／否 調音師不會調嗎／是 有一個鍵的聲音怪怪的嗎／否 屋主付不出錢嗎'),
  (18, 1, '從來不喝的咖啡',
   '小魚每天早上買一杯熱咖啡，雙手捧著走到公司，放在桌上直到冷掉，一口都不喝。到了四月，她就不買了。',
   '她不喜歡咖啡，只是手很怕冷。從車站走到公司要十五分鐘，一杯熱咖啡剛好可以暖手，比暖暖包還香。',
   '咖啡是拿來暖手的|天氣暖了就不用買',
   '否 是買給別人的嗎／否 她喜歡店員嗎／是 一定要熱的嗎／否 她在省錢嗎／是 跟天氣有關嗎／是 走到公司的那段路重要嗎／否 她覺得那家很難喝嗎'),
  (19, 2, '第一名沒有停下來',
   '馬拉松的第一名衝過終點，沒有停下來，也沒有領獎，一路跑出了會場。主辦單位不但沒有生氣，還把獎牌送到醫院。',
   '比賽中他接到電話，太太要生了。整個市區為了馬拉松封路，沒有一輛車進得來，最快的方法就是用跑的。獎牌送到的時候，掛在剛出生的女兒的小床上。',
   '他要趕去醫院|太太要生了|封路沒有車，跑步最快',
   '否 他受傷了嗎／是 他有更重要的事嗎／是 醫院裡有他的家人嗎／否 有人過世了嗎／否 他作弊了嗎／是 他不能坐車去嗎／是 沒有車跟比賽有關嗎'),
  (20, 1, '我不能告訴你',
   '客服問老太太的通關密語是什麼。老太太說：我不能告訴你。客服說：謝謝，馬上為你處理。',
   '她當初設定的通關密語，就是我不能告訴你這六個字。',
   '那句話本身就是答案',
   '否 客服認得她的聲音嗎／是 她其實回答了問題嗎／否 客服偷懶沒有確認嗎／否 她在生氣嗎／是 那句話是她以前就決定好的嗎'),
  (21, 2, '空信封',
   '女兒去外地工作，每個月寄一個空信封回家，媽媽收到都笑著收進抽屜。有一次信封裡多了一張紙，媽媽沒有打開看，當天就搭車去找她。',
   '媽媽不識字。母女約好，平安就寄空信封，裡面有東西就是需要幫忙。所以紙上寫了什麼不重要，有紙就代表出事了。',
   '空信封是約好的平安暗號|媽媽不識字|有東西代表需要幫忙',
   '是 她們事先約好了嗎／否 女兒忘了把信放進去嗎／是 空的代表好消息嗎／否 媽媽眼睛看不見嗎／是 媽媽看不懂信嗎／無 信封上的郵票重要嗎／是 女兒需要幫忙嗎'),
  (22, 2, '停用的燈塔',
   '燈塔停用二十年了，沒有一艘船需要它。守燈的老人每天傍晚還是爬上去點燈，他說每晚都有人靠這盞燈回家。',
   '燈塔後面的山路沒有路燈，對面村子的孩子下課之後要走四十分鐘才到家。他把燈轉了方向，照的不是海，是那條路。',
   '靠燈回家的不是船|燈照的是山路|那條路沒有路燈',
   '否 其實有船需要它嗎／否 老人糊塗了嗎／是 真的有人需要那盞燈嗎／是 那些人用走的嗎／否 他在等自己的家人嗎／是 燈的方向跟以前不一樣嗎／是 跟附近的孩子有關嗎'),
  (23, 3, '逾期四十年',
   '一本書逾期四十年才還。館長翻開看了一眼，沒有收罰款，當場把書送給了他，還提早下班。',
   '四十年前，管理櫃檯的女孩在書裡夾了一張紙條，約那個常來的男生星期六去看海。他那天沒有來，她以為被拒絕了。其實他借回去就弄丟了書，搬家時才找到，這才看見紙條。女孩後來當了館長。那天剛好是星期六。',
   '書裡夾著一張紙條|寫紙條的人就是館長|他四十年後才看到|他們現在要去赴約',
   '是 館長認識這本書嗎／否 那是很貴的書嗎／是 書裡面有東西嗎／是 他們四十年前見過嗎／否 他故意不還嗎／是 館長以前就在這裡工作嗎／是 那一天是星期幾重要嗎／無 書的內容重要嗎'),
  (24, 2, '被取消的樓層',
   '小雨走進電梯按了八樓。一個陌生人跟著進來，把她的八樓按掉，拉著她在二樓出去。小雨嚇壞了，後來卻一直跟他道謝。',
   '陌生人住在八樓，八樓正在失火。他從樓梯跑下來要通知管理員，看到有人要搭電梯上去。他不能說話，來不及寫字，只好直接按掉，把她拉出去。',
   '八樓有危險|陌生人不能說話|他是在救她',
   '否 陌生人認識小雨嗎／否 他想傷害她嗎／是 八樓出事了嗎／是 陌生人才剛從八樓下來嗎／是 他有沒辦法開口的原因嗎／否 電梯壞了嗎／是 她上去會有危險嗎'),
  (25, 1, '枯掉的那一朵',
   '阿文每次買花，老闆都會多送他一朵枯掉的。別的客人會生氣，他卻每次都小心包好帶回家。兩年後，變成老闆跟他買花。',
   '枯掉的花裡面有種子。阿文把種子種在頂樓，兩年下來種出一整片花園，開始供應花給那家店。',
   '枯掉的花有種子|他拿回去種',
   '否 老闆討厭他嗎／是 他想要那朵枯掉的花嗎／否 他拿去做藥嗎／是 枯掉的花有新鮮的花沒有的東西嗎／是 他家有地方可以種東西嗎／無 是什麼花重要嗎'),
  (26, 1, '兩點的鬧鐘',
   '阿梅一個人住，每天半夜兩點鬧鐘會響，她起床走到客廳，把開了一整晚的電視關掉，再回去睡。一個月後，她不用鬧鐘了。',
   '她剛領養了一隻老狗，牠很怕安靜，要有人的聲音才睡得著。阿梅開著電視陪牠，兩點牠睡熟了再起來關。一個月後，牠不怕了。',
   '家裡還有一隻動物|電視是開給牠聽的|牠慢慢不怕了',
   '是 電視開著是給誰聽的嗎／否 家裡有別的人嗎／否 她會夢遊嗎／是 家裡多了新成員嗎／是 需要的是聲音不是畫面嗎／無 跟電視在播什麼有關嗎／否 一個月後電視壞了嗎'),
  (27, 1, '繞了一圈的計程車',
   '半夜，客人上了計程車，說隨便開。繞了一個小時又回到原點，客人多給了車錢，司機笑著說明天見。',
   '客人抱著剛滿月的寶寶。寶寶怎麼哄都不睡，只有坐車的時候會睡著。這已經是他們這個星期第四趟了。',
   '車上有一個嬰兒|坐車他才會睡',
   '否 客人喝醉了嗎／否 他們在躲什麼人嗎／是 車上不只兩個人嗎／是 車子一直開才有用嗎／否 客人在找東西嗎／是 時間是半夜很重要嗎／是 他們不是第一次見面嗎'),
  (28, 2, '全班零分',
   '是非題考了二十題，全班都拿零分。老師把考卷發回去，宣布所有人都過關，下個星期不用寫作業。',
   '老師說過，誰能剛好考零分就算過關。是非題要全部答錯，就得先知道每一題的正確答案。全班都做到了。',
   '考零分是老師出的挑戰|要全錯就得全部都會',
   '是 學生是故意答錯的嗎／否 題目出錯了嗎／否 沒有人會寫嗎／是 老師事先說過什麼嗎／是 題型是是非題很重要嗎／否 他們互相抄嗎'),
  (29, 3, '十點以後不要洗澡',
   '房東只有一條規定：晚上十點以後不要洗澡。小齊住了半年都遵守，有一晚加班太晚忘了，隔天早上，整棟的人都來敲他的門。',
   '樓下住著一位失智的奶奶。她的兒子以前跑船，總是半夜到家先洗澡，後來再也沒有回來。她聽到樓上的水聲，以為兒子到家了，連夜煮了一大桌菜。鄰居來敲門，是請小齊下樓，陪她吃這頓飯。',
   '水聲讓樓下的人聽見了|樓下的奶奶以為兒子回來了|鄰居來找他去吃飯',
   '否 水管會漏水嗎／否 鄰居是來罵他的嗎／是 有人聽到了水聲嗎／是 那個人年紀很大嗎／是 水聲讓她想起一個人嗎／否 房東怕吵到自己睡覺嗎／是 那個人做了很多菜嗎／無 小齊的工作重要嗎'),
  (30, 2, '最準的預報',
   '村長每天早上預報天氣，十年來沒有失準過。今天他說要下雨，結果整天大太陽。村民沒有人笑他，反而端著熱湯去他家。',
   '村長靠的是膝蓋，要下雨的時候它就會痛。今天沒有下雨，那就是膝蓋真的出毛病了。村民一看到太陽，就知道該去看看他。',
   '他靠膝蓋痛來預報|這次痛是因為身體出了問題|大家是去看他的',
   '否 他會看雲嗎／是 他靠自己的身體嗎／否 他故意說錯嗎／是 村民都知道他怎麼預報嗎／是 他今天不太舒服嗎／無 跟那天是什麼日子有關嗎'),
  (31, 1, '永遠晚三分鐘的公車',
   '上山的末班車每天都晚三分鐘才開，從來沒有乘客抱怨。新來的司機第一天準時發車，全車的人都叫他停下來。',
   '有個護理師每天下班趕不上末班車，就差三分鐘。老司機會等她，全車的人也都知道。新司機準時開走，大家看到她還在後面跑。',
   '大家在等一個固定的人|那個人只差三分鐘|乘客都知道這件事',
   '否 公車要熱車嗎／是 在等人嗎／是 等的是同一個人嗎／否 那個人是司機的家人嗎／是 乘客都知道原因嗎／否 時刻表印錯了嗎／無 車上有幾個人重要嗎'),
  (32, 2, '鎖匠打開的門',
   '鎖匠接到電話去幫人開鎖。門一打開，裡面的東西他全都認得，那卻是他從來沒有來過的房子。',
   '太太瞞著他買了新家，趁他出門工作的三天把家具全部搬過去，再請朋友假裝成客人打電話叫他來開鎖。開門的那一刻，全家人都在裡面等他。',
   '打電話是家人安排的|家具是從舊家搬來的|這是給他的驚喜',
   '否 他失去記憶了嗎／否 東西是被偷走的嗎／是 裡面的東西是他家的嗎／是 有人事先安排好了嗎／是 有人想給他驚喜嗎／否 他去錯地址了嗎／是 他前幾天不在家嗎'),
  (33, 1, '謝謝你沒有來',
   '阿明答應當伴郎，婚禮當天卻沒有出現，電話也不接。隔天新郎新娘去找他，一見面就跟他道謝。',
   '阿明那天繞去新房拿忘在那裡的戒指，發現廚房起火了。他一邊滅火一邊等消防車，趕不上婚禮，卻保住了兩個人的家。',
   '他在路上遇到緊急的事|失火的是新人的家|他留下來救火',
   '否 他睡過頭了嗎／否 他不想參加嗎／是 他那天遇到了事情嗎／是 那件事跟新郎新娘有關嗎／否 他去準備驚喜嗎／是 如果他準時到，後果會更糟嗎'),
  (34, 2, '箱子裡沒有人',
   '魔術師把箱子鋸開，裡面空空的。全場歡呼，說從來沒看過這麼厲害的。他卻愣在台上，衝到後台報警。',
   '箱子裡本來應該有助手。她趁表演的時候溜走，把觀眾寄放在後台的包包全部搬光了。觀眾以為那是魔術，只有魔術師知道，人不該不見。',
   '助手本來應該在箱子裡|她是自己溜走的|她偷走了觀眾的東西',
   '是 箱子裡本來應該有人嗎／否 那個人受傷了嗎／否 魔術本來就是這樣設計的嗎／是 那個人是自己離開的嗎／是 那個人做了壞事嗎／是 後台放著別人的東西嗎／無 箱子的大小重要嗎'),
  (35, 3, '還回來的包包',
   '小偷把偷走的包包還了回來，錢一毛都沒有少，裡面多了一張手畫的地圖。失主照著地圖走，在終點抱著一個人哭了。',
   '包包裡有一張很舊的照片，兩個小孩坐在門檻上。小偷認得那張照片，跟他一起睡車站的朋友身上，也有一模一樣的一張。照片裡的兩個人是失散多年的姊弟。',
   '包包裡有一張老照片|小偷看過同一張照片|地圖指向失散的家人',
   '否 小偷突然後悔了嗎／是 包包裡有比錢重要的東西嗎／是 小偷認得那樣東西嗎／否 失主認識小偷嗎／是 終點的那個人是失主的家人嗎／是 他們很久沒有見面了嗎／無 包包很貴嗎'),
  (36, 1, '每天都輸的棋王',
   '退休的棋王每天下午在公園下棋，每一盤都輸。別人問他是不是老了，他說這是他下過最難的棋。',
   '對手是剛學會下棋的孩子。棋王要輸，還要輸得剛剛好，讓孩子覺得是自己贏的，明天還想再來。',
   '對手是小孩|他是故意輸的|難的是不能被看出來',
   '否 他真的退步了嗎／是 他想輸嗎／否 他在跟人打賭嗎／是 對手比他弱很多嗎／是 對手的年紀很小嗎／否 那是一種特別的棋嗎／是 他怕對手發現一件事嗎')
) v(no, lv, title, face, truth, keys, cards)
on conflict (no) do update set lv = excluded.lv, title = excluded.title, face = excluded.face, truth = excluded.truth, keys = excluded.keys, cards = excluded.cards;

-- 禁語：詞=別的說法|五個不能說的詞
insert into public.warmth_host_words(word, lv, also, ban)
select split_part(split_part(l, '|', 1), '=', 1), lv, coalesce((string_to_array(split_part(l, '|', 1), '='))[2:], '{}'), string_to_array(split_part(l, '|', 2), ' ')
from (values (1, '
夜市|小吃 攤位 晚上 觀光 逛　雨傘|下雨 撐開 淋濕 太陽 折疊　珍珠奶茶=珍奶=波霸奶茶|飲料 粉圓 吸管 甜度 冰塊　火鍋|湯 冬天 肉片 沾醬 煮
泡麵=方便麵=速食麵|熱水 三分鐘 消夜 碗 調味包　早餐=早飯|早上 蛋餅 豆漿 起床 一天　冰箱|冷 廚房 食物 插電 門　鬧鐘|早上 響 起床 時間 貪睡
洗衣機|衣服 髒 轉 陽台 脫水　捷運=地鐵|車站 月台 地下 悠遊卡 搭　機車=摩托車|安全帽 兩個輪子 騎 加油 停車　便利商店=便利店=超商|二十四小時 店員 咖啡 繳費 轉角
電影院=戲院|爆米花 大螢幕 票 黑暗 座位　圖書館|安靜 借 還 閱讀 閉館　游泳池=泳池|水 泳衣 夏天 救生員 消毒水　生日蛋糕|蠟燭 許願 甜 切 吹
聖誕節=耶誕節|十二月 禮物 樹 紅色 麋鹿　中秋節|月亮 烤肉 月餅 柚子 團圓　紅包|過年 錢 長輩 壓歲錢 信封　口罩|臉 病毒 戴 鼻子 藍色
牙刷|早晚 嘴巴 浴室 漱口 蛀　枕頭|睡覺 床 軟 脖子 抱　棉被=被子|冷 睡覺 蓋 床 冬天　手機殼|保護 摔 圖案 套 電話
耳機|音樂 聽 藍牙 戴 通勤　行李箱|旅行 輪子 衣服 機場 拉　護照|出國 機場 照片 蓋章 海關　颱風|雨 停班 停課 夏天 新聞
地震|搖 桌子 房子 警報 倒　彩虹|下雨 七 顏色 天空 太陽　螢火蟲|發光 夜晚 夏天 屁股 飛　貓=貓咪|喵 抓 魚 毛 狗
狗=小狗|汪 骨頭 散步 忠心 貓　企鵝|南極 黑白 走路 冰 鳥　長頸鹿|脖子 高 動物園 葉子 斑點　大象|鼻子 耳朵 灰色 重 動物園
醫生=醫師|病人 醫院 白袍 看病 開刀　理髮師=髮型師|剪 頭髮 鏡子 造型 洗頭　外送員|食物 機車 平台 餐廳 訂單　魔術師|帽子 兔子 變 撲克牌 消失
消防員|火 水管 救 紅色 警報　棒球|投手 打擊 壘包 手套 全壘打　籃球|灌籃 投 三分 運 高　羽毛球|拍子 網 殺 輕 打
腳踏車=自行車=單車|騎 輪子 煞車 鏈條 兩個　盪鞦韆=鞦韆|公園 推 小孩 高 坐　溜滑梯=滑梯|公園 小孩 下來 屁股 爬　捉迷藏|躲 找 鬼 數 小時候
口香糖|嚼 吹泡泡 吐 薄荷 黏　冰淇淋=霜淇淋|冷 甜筒 夏天 融化 舔　巧克力|甜 黑 情人節 可可 苦　披薩=比薩|起司 圓 義大利 切片 烤箱
壽司|日本 生魚片 醋飯 海苔 哇沙米　薯條|番茄醬 油炸 速食 鹽 馬鈴薯　牛肉麵|湯 辣 麵條 酸菜 碗　臭豆腐|味道 泡菜 油炸 夜市 聞
仙人掌|沙漠 刺 植物 澆水 綠色　雪人|冬天 堆 紅蘿蔔 白色 融化　煙火=煙花|跨年 天空 放 夜晚 漂亮　熱氣球|天空 飛 籃子 火 台東
'), (2, '
拖延症|明天 作業 期限 懶 最後一天　失眠|睡 晚上 羊 咖啡 天花板　起床氣|早上 生氣 鬧鐘 臉色 醒　選擇障礙|決定 午餐 猶豫 二選一 兩個
已讀不回|訊息 手機 等 生氣 藍色　自拍|臉 手機 修圖 角度 照片　濾鏡|拍照 美 修圖 臉 顏色　加班|下班 公司 晚 老闆 工作
面試|工作 緊張 履歷 自我介紹 公司　遲到|時間 晚 塞車 等 理由　排隊|等 長 前面 插 熱門　團購|便宜 一起 同事 湊 揪
網購=網路購物|宅配 購物車 免運 退貨 包裹　打折=折扣|便宜 週年慶 優惠 價錢 特價　發票|統一編號 對獎 兩個月 收據 店員　樂透=彩券|號碼 中獎 錢 運氣 夢想
算命|未來 手相 生辰八字 準 老師　星座|生日 月 個性 十二 獅子　既視感|好像 發生過 以前 熟悉 夢　暗戀|喜歡 偷偷 告白 不敢 單方面
告白=表白|喜歡 在一起 緊張 花 答應　吃醋|嫉妒 女朋友 別人 生氣 酸　婚禮|新娘 戒指 白紗 喜酒 教堂　同學會|以前 畢業 聚餐 班長 聊
搬家|箱子 貨車 打包 新房子 鄰居　室友|一起住 房租 宿舍 客廳 分擔　停電|黑 蠟燭 開燈 手電筒 冰箱　塞車=堵車|高速公路 慢 喇叭 連假 路
導航|地圖 路 迷路 左轉 手機　時差|國外 飛機 睡 時區 早晚　露營|帳篷 山 睡袋 星星 營火　溫泉|泡 熱 硫磺 日本 山上
潛水|海 氧氣筒 魚 蛙鏡 深　衝浪|海 板子 站 夏威夷 風　日出|早起 太陽 山頂 海邊 阿里山　流星|許願 天空 夜晚 劃過 快
極光|綠色 天空 北歐 冷 夜晚　時光機|過去 未來 回去 抽屜 穿越　隱形斗篷|看不見 披 魔法 消失 透明　機器人|鐵 程式 電 人工智慧 科幻
外星人|太空 飛碟 地球 綠色 星球　吸血鬼|牙齒 大蒜 太陽 蝙蝠 城堡　美人魚|海 尾巴 公主 童話 唱歌　密室逃脫|線索 鎖 房間 時間 解謎
拼圖|碎片 圖案 一千 邊框 完成　扭蛋|硬幣 轉 玩具 機器 抽　盲盒=盲抽|拆 隱藏款 公仔 店 不知道　跳繩|運動 小學 兩下 腳 甩
健身房|重量 肌肉 會員 跑步機 教練　馬拉松|跑 四十二 終點 喝水 獎牌　毛線|編織 圍巾 貓 冬天 球　鋼琴|黑白 鍵 彈 音樂 手指
麥克風|唱歌 聲音 說話 大聲 拿　電梯|樓層 按鈕 上下 門 擠　迷宮|出口 走 牆 找 繞　標本|昆蟲 死 蝴蝶 博物館 保存
稻草人|鳥 田 農夫 站 帽子　燈塔|海 船 光 高 夜晚　化石|恐龍 石頭 古代 挖 骨頭　指南針|方向 北 迷路 磁鐵 登山
'), (3, '
尷尬|臉紅 腳趾 沉默 丟臉 氣氛　默契|同時 懂 不用說 朋友 一起　幸運|中獎 好 四葉草 剛好 籤　懷舊|以前 老 回憶 小時候 復古
孤單|一個人 寂寞 朋友 沒有人 夜晚　驕傲|自己 厲害 抬頭 成就 自信　好奇心|貓 問 知道 為什麼 小孩　強迫症|整齊 一定要 檢查 對稱 洗手
安全感|抱 害怕 依靠 在一起 陪　儀式感|特別 節日 蠟燭 紀念日 生活　成就感|完成 努力 驕傲 過關 做到　同理心|別人 感受 理解 設身處地 換位
潛規則|默認 不說 職場 遵守 祕密　蝴蝶效應|小事 翅膀 影響 連鎖 改變　平行宇宙|另一個 自己 世界 科幻 選擇　複利|錢 銀行 滾 時間 投資
斷捨離|丟 整理 東西 房間 不需要　舒適圈|習慣 離開 挑戰 安全 改變　冷知識|沒用 有趣 聊天 不知道 熱　彩蛋|電影 隱藏 最後 片尾 發現
爆雷=劇透|電影 結局 說 看 生氣　伏筆|前面 故事 後來 線索 小說　代溝|年紀 父母 聽不懂 世代 差異　莫非定律=墨菲定律|倒楣 出錯 一定 吐司 擔心
安慰劑|藥 相信 假的 實驗 心理　後知後覺|慢 才 發現 來不及 遲鈍　一見鍾情|第一次 愛 喜歡 眼睛 馬上　欲擒故縱|追 放 感情 假裝 冷淡
報復性熬夜|晚上 睡 滑手機 白天 自由　社交恐懼=社恐|說話 派對 躲 害怕 陌生　半途而廢|放棄 開始 堅持 最後 沒做完　畫蛇添足|腳 多餘 動物 故事 成語
井底之蛙|天空 小 呱 成語 眼界　守株待兔|樹 等 農夫 成語 撞　破鏡重圓|分手 復合 碎 和好 夫妻　望梅止渴|口水 酸 想像 士兵 水
刻舟求劍|船 河 掉 記號 成語　沉默成本=沉沒成本|投入 已經 放棄 可惜 經濟　留白|空 畫 不說 設計 想像　餘溫|熱 剩下 冷掉 手 杯子
臨場感|現場 真實 聲音 好像 電影　既來之則安之|到了 接受 放鬆 改變 心情　弦外之音|話 意思 聽 暗示 沒說　萬有引力|蘋果 掉 地球 牛頓 重
相對論|時間 光速 愛因斯坦 科學 快
')) v(lv, list) cross join lateral regexp_split_to_table(btrim(v.list, E'\n'), E'[\n　]+') l
on conflict (word) do update set lv = excluded.lv, also = excluded.also, ban = excluded.ban;

-- 誰是臥底的詞組，從 os/undercover-words.js 挑出來的
insert into public.warmth_host_pairs(a, b, lv)
select split_part(l, '/', 1), split_part(l, '/', 2), lv from (values
(1, '雨傘/陽傘 雨衣/雨傘 空調/電風扇 吹風機/電風扇 微波爐/烤箱 筷子/叉子 碗/盤子 公車/地鐵 計程車/公車 自行車/摩托車 刮鬍刀/指甲剪 手套/襪子 襯衫/毛衣 運動鞋/皮鞋 眼鏡/墨鏡 背包/行李箱 滑梯/鞦韆 動物園/水族館 拼圖/積木 沙發/床 書桌/餐桌 衣櫃/鞋櫃 洗碗/洗衣服 現金/信用卡 客廳/臥室 打針/吃藥 手電筒/檯燈 膠帶/繩子 梳子/髮夾 機票/車票 牛奶/豆漿 果汁/汽水 蛋糕/布丁 冰淇淋/冰棒 荷包蛋/水煮蛋 三明治/漢堡 米飯/麵條 饅頭/包子 炒飯/炒麵 披薩/漢堡 火鍋/燒烤 月餅/粽子 餃子/湯圓 薯條/薯片 巧克力/餅乾 蘋果/梨子 西瓜/哈密瓜 草莓/櫻桃 地瓜/馬鈴薯 醬油/醋 鹽/糖 豬肉/牛肉 雞腿/雞翅 龍蝦/螃蟹 兔子/倉鼠 貓/狗 獅子/老虎 大象/犀牛 長頸鹿/斑馬 猴子/猩猩 熊貓/北極熊 松鼠/老鼠 乳牛/斑馬 鯊魚/海豚 天鵝/鴨子 企鵝/海鷗 蚊子/蒼蠅 蜜蜂/蝴蝶 蟑螂/螞蟻 仙人掌/蘆薈 雞/鴨 恐龍/鱷魚 醫生/護士 醫生/病人 老師/學生 高中/大學 廚師/服務生 警察/消防員 機長/空服員 歌手/演員 上班/上學 小提琴/大提琴 長笛/口琴 二胡/古箏 三角鐵/鈴鼓 古典/流行 兒歌/搖籃曲 演唱會/音樂節 獨唱/合唱 粉絲/黑粉 螢光棒/燈牌 作詞/作曲 單曲/專輯 鉛筆/鋼筆 膠水/膠帶 圓規/量角器 蠟筆/粉筆 剪刀/美工刀 書包/筆袋 考卷/作業 合唱團/樂隊 籃球隊/足球隊 音樂課/美術課 體育課/自習課 操場/體育館 教室/辦公室 畢業典禮/開學典禮 寒假/暑假 早自習/晚自習 遲到/早退 校服/便服 耳機/音響 平板/筆電 印表機/掃描器 保護貼/手機殼 下載/上傳 按讚/分享 追蹤/封鎖 已讀/未讀 自拍/合照 靜音/震動 複製/貼上 無人機/遙控車 河流/湖泊 火山/冰山 下雨/下雪 晴天/陰天 春節/中秋節 母親節/父親節 鄉村/城市 太陽/月亮 日出/日落'),
(2, '雨衣/風衣 雨鞋/靴子 洗衣機/烘乾機 保鮮膜/鋁箔紙 救護車/消防車 電梯/手扶梯 牙刷/牙線 淋浴/泡澡 衛生紙/濕紙巾 睡袋/棉被 拖鞋/涼鞋 睡衣/浴袍 鑰匙/門卡 摩天輪/旋轉木馬 海盜船/跳樓機 野餐/烤肉 逛街/散步 象棋/圍棋 吸塵器/掃把 拖把/抹布 超市/菜市場 購物車/購物籃 日記/備忘錄 相簿/日記 便利貼/書籤 鏡子/照片 花瓶/盆栽 蠟燭/檯燈 公寓/別墅 醫院/診所 體溫計/血壓計 梯子/凳子 口紅/腮紅 面膜/眼罩 護照/駕照 咖啡/奶茶 紅茶/綠茶 啤酒/紅酒 果凍/布丁 馬卡龍/泡芙 燒餅/油條 吐司/饅頭 甜甜圈/貝果 餃子/餛飩 壽司/飯糰 咖哩飯/蛋包飯 麻婆豆腐/宮保雞丁 烤地瓜/糖炒栗子 滷蛋/茶葉蛋 關東煮/麻辣燙 爆米花/棉花糖 花生/瓜子 橘子/柚子 葡萄/藍莓 紅蘿蔔/白蘿蔔 洋蔥/大蒜 香菇/金針菇 番茄醬/辣椒醬 香腸/熱狗 魷魚/章魚 紅豆/綠豆 奶粉/麵粉 皮蛋/鹹蛋 哈士奇/柴犬 刺蝟/倉鼠 駱駝/羊駝 狼/狐狸 鯨魚/海豚 海星/海膽 章魚/水母 寄居蟹/螃蟹 老鷹/貓頭鷹 麻雀/燕子 蝴蝶/飛蛾 瓢蟲/螢火蟲 玫瑰/康乃馨 向日葵/油菜花 楓樹/銀杏 竹子/甘蔗 松樹/柳樹 乳牛/水牛 馬/驢 鱷魚/蜥蜴 烏龜/海龜 牙醫/獸醫 理髮師/化妝師 外送員/快遞員 法官/律師 郵差/快遞員 救生員/消防員 船長/機長 賽車手/計程車司機 畫家/攝影師 魔術師/小丑 工程師/設計師 薪水/零用錢 面試/考試 畢業/退休 蜜月/畢業旅行 吉他/貝斯 鋼琴/電子琴 爵士鼓/非洲鼓 薩克斯/小號 電音/嘻哈 安可/謝幕 開場/壓軸 對嘴/走音 練習生/偶像 經紀人/助理 解散/單飛 翻唱/原唱 副歌/主歌 前奏/間奏 橡皮擦/修正帶 選擇題/填空題 及格/滿分 作弊/抄作業 准考證/學生證 戲劇社/舞蹈社 攝影社/美術社 辯論/演講 數學/物理 化學/生物 歷史/地理 圖書館/自習室 實驗室/電腦教室 黑板/白板 校長/主任 學長/學弟 新生/轉學生 教授/老師 運動會/校慶 升旗/早操 午休/下課 藍牙/Wi-Fi 雲端/硬碟 QR碼/條碼 密碼/驗證碼 病毒/駭客 指紋/人臉辨識 留言/私訊 網紅/素人 直播/短影片 截圖/錄屏 鬧鐘/計時器 資料夾/壓縮檔 人工智慧/機器人 沙漠/草原 北極/南極 颱風/龍捲風 彩虹/極光 冬至/夏至 放鞭炮/放煙火 舞龍/舞獅 夜市/市場 遊樂園/動物園 港口/機場 圖書館/書店'),
(3, '加濕器/除濕機 吸塵器/掃地機器人 空氣炸鍋/烤箱 炒鍋/平底鍋 火車/高鐵 毛巾/浴巾 枕頭/抱枕 棉被/毛毯 床單/被套 手錶/手環 看電影/追劇 椅子/凳子 曬衣服/摺衣服 優惠券/會員卡 打折/特價 日曆/月曆 掛畫/海報 浴室/廁所 午睡/打盹 週末/假日 感冒/過敏 插座/插頭 乳液/面霜 旅館/民宿 地圖/導航 汽水/氣泡水 綠茶/抹茶 礦泉水/白開水 紅燒肉/糖醋排骨 鍋貼/生煎包 蝦餃/燒賣 年糕/發糕 果乾/蜜餞 荔枝/龍眼 榴槤/山竹 青蔥/韭菜 胡椒/花椒 黑糖/冰糖 生蠔/蛤蜊 海帶/紫菜 鮑魚/海參 白米/糯米 雞蛋/鴨蛋 菜單/帳單 喜酒/年夜飯 金魚/熱帶魚 海獅/海豹 鸚鵡/八哥 烏鴉/喜鵲 蜜蜂/黃蜂 螞蟻/白蟻 蟋蟀/蚱蜢 櫻花/桃花 荷花/睡蓮 薰衣草/迷迭香 椰子樹/棕櫚樹 綿羊/山羊 青蛙/蟾蜍 變色龍/壁虎 草食動物/肉食動物 中醫/西醫 藥師/營養師 導遊/領隊 太空人/飛行員 作家/編劇 秘書/助理 加班/出差 青春期/更年期 媳婦/女婿 搖滾/金屬 街頭藝人/駐唱 指揮/首席 歌劇/音樂劇 應援/打歌 簽名會/握手會 節拍/旋律 和弦/音階 高音/假音 簡譜/五線譜 期中考/期末考 補考/重修 文科/理科 班長/副班長 助教/教授 放學/下課 筆記/講義 預習/複習 背書/默寫 報告/論文 選修/必修 實習/打工 獎學金/助學金 逃課/請假 點名/簽到 智慧手錶/手環 網速/流量 網頁/App 防火牆/防毒軟體 備份/還原 表情包/貼圖 帳號/暱稱 濾鏡/美顏 飛航模式/勿擾模式 VR/AR 峽谷/山谷 島嶼/半島 打雷/閃電 情人節/七夕 跨年/除夕 春聯/窗花 流星/彗星')) v(lv, list) cross join lateral regexp_split_to_table(v.list, ' ') l
on conflict (a, b) do update set lv = excluded.lv;

/* ---------- 內部 ---------- */
-- 比對用：去掉空白標點、轉小寫、繁簡視為同一個字（只收詞庫裡出現過的字）
create or replace function public.warmth_link__stage_flat(t text) returns text
language sql immutable set search_path = '' as $$
  select translate(regexp_replace(lower(coalesce(t, '')), '[[:space:][:punct:]，。、！？「」『』（）：；⋯…～]+', '', 'g'),
    '丟乾來倉個傘備傳價儀優兒兩凍別則剛劃劇劍劑動務區厲參員問單嗎國圍園圓圖團堅報場塊塵壓壘壽夢夾妝婦學宮實寫專對導尷屜層屬島峽嶼師帳帶幣廁廚廢廳張強彈後復愛慣慶憶應懶懷懼戀戰戲捨捲掃掛換揮搖摺撐撲擇擊擔據擠擾攝攤數斷時曆曬書會東條棄楓業極槤樂樓標樹機檔檢檯櫃櫚櫻歐歡歲歷殺殼氣決沒涼湊湯準溝溫滷滾滿漢漿潛澆濕濟濾為烏無煙熱燈燒燙營燭爐牆猶獅獎獨獸現環畢畫異疊發盜盤盪碼礙礦祕禮稱積筆箏節簡簽籃籤糰紀紅紋紗紙紹終結統絲經綠網綿緊線編練縮縱織繞繩繳義習聖聞聯聲職聽脫腦腳腸膠膽臉臥臨舊萬葉蒼蓋蓮蔔蔥薈薩藍藝藥蘆蘋蘿處號蝟蝦螞螢蟲蟻蠅蠔蠟術衛衝補裝製複襪襯見規視親覺觀訂計訊記設許診詞試話該認誕語說課調請論謎講謝證識譜護讀變讚豬貓貝貨貪費貼資賣購賽蹤車軟軸載輕輩輪輯轉辦辯農連週遊運過遙遞適遲選還邊郵鄉鄰醫醬針鈍鈕鈴鉛銀鋁鋼錄錢錯錶鍋鍵鍾鎖鏈鏡鐘鐵鑰長門閃閉開間閱闆關陰陽隊階隱雞離雲電靜鞦韆響頁頂預頓領頭頸題顏願風颱飛飩飯飲餃餅養餘餛餞館饅馬駐駕駝駭駱騎驕驗驢髒體髮鬆鬍鬧魚魷鮑鮮鯊鯨鱷鳥鴉鴨鵝鵡鵲鷗鷹鸚鹹鹽麥麵麼黃點齊齒龍龜',
    '丢干来仓个伞备传价仪优儿两冻别则刚划剧剑剂动务区厉参员问单吗国围园圆图团坚报场块尘压垒寿梦夹妆妇学宫实写专对导尴屉层属岛峡屿师帐带币厕厨废厅张强弹后复爱惯庆忆应懒怀惧恋战戏舍卷扫挂换挥摇折撑扑择击担据挤扰摄摊数断时历晒书会东条弃枫业极梿乐楼标树机档检台柜榈樱欧欢岁历杀壳气决没凉凑汤准沟温卤滚满汉浆潜浇湿济滤为乌无烟热灯烧烫营烛炉墙犹狮奖独兽现环毕画异叠发盗盘荡码碍矿秘礼称积笔筝节简签篮签团纪红纹纱纸绍终结统丝经绿网绵紧线编练缩纵织绕绳缴义习圣闻联声职听脱脑脚肠胶胆脸卧临旧万叶苍盖莲卜葱荟萨蓝艺药芦苹萝处号猬虾蚂萤虫蚁蝇蚝蜡术卫冲补装制复袜衬见规视亲觉观订计讯记设许诊词试话该认诞语说课调请论谜讲谢证识谱护读变赞猪猫贝货贪费贴资卖购赛踪车软轴载轻辈轮辑转办辩农连周游运过遥递适迟选还边邮乡邻医酱针钝钮铃铅银铝钢录钱错表锅键钟锁链镜钟铁钥长门闪闭开间阅板关阴阳队阶隐鸡离云电静秋千响页顶预顿领头颈题颜愿风台飞饨饭饮饺饼养余馄饯馆馒马驻驾驼骇骆骑骄验驴脏体发松胡闹鱼鱿鲍鲜鲨鲸鳄鸟鸦鸭鹅鹉鹊鸥鹰鹦咸盐麦面么黄点齐齿龙龟')
$$;

-- 一串人：留下還在聊天室裡的，照原本的順序，不重複
create or replace function public.warmth_link__stage_who(p jsonb, p_room uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(y.id order by y.n), '{}') from (
    select m.user_id id, min(x.n) n from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) with ordinality x(v, n)
      join public.warmth_link_members m on m.room_id = p_room and m.user_id::text = x.v where x.n <= 50 group by m.user_id) y
$$;

-- 通知這幾個人：還在聊天室、沒有靜音、沒有互相封鎖；私聊要還是好友。同一局還沒送出的只留一則
create or replace function public.warmth_link__stage_tell(p_room uuid, p_from uuid, p_ids uuid[], p_app text, p_item uuid, p_text text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare ids uuid[];
begin
  if p_from is not null then perform public.warmth_link__push_off(p_from, p_app || ':' || p_item); end if;   -- 我動過了，還沒送出的那一則就不用送了
  select array_agg(m.user_id) into ids from public.warmth_link_members m join public.warmth_link_rooms r on r.id = m.room_id
   where m.room_id = p_room and m.user_id = any (coalesce(p_ids, '{}')) and m.user_id is distinct from p_from and not m.muted
     and (r.kind <> 'direct' or public.warmth_link__is_friend(r.a_id, r.b_id)) and (p_from is null or not public.warmth_link__is_blocked(m.user_id, p_from));
  if ids is not null then
    perform public.warmth_link__push(ids, 'mini', case when p_from is null then '主持人' else public.warmth_link__name(p_from) end, p_text, '/link/mini/' || p_room || '/' || p_app || '/' || p_item, p_app || ':' || p_item);
  end if;
end $$;

-- 在這一局的紀錄加一行
create or replace function public.warmth_link__stage_line(g public.warmth_mini_items, p_id uuid, p_who uuid, p_body text, p_data jsonb, p_rev bigint) returns void
language sql volatile security definer set search_path = '' as $$
  insert into public.warmth_mini_items(id, room_id, app, kind, author, parent, body, data, rev, editor, made, changed)
    values (p_id, g.room_id, 'host', 'turn', p_who, g.id, coalesce(p_body, ''), p_data, p_rev, p_who, clock_timestamp(), clock_timestamp())
$$;

-- 下一個還沒用過的詞；這個程度用完了就放寬
create or replace function public.warmth_link__stage_word(p_used jsonb, p_lv integer) returns public.warmth_host_words
language sql volatile security definer set search_path = '' as $$
  select w from public.warmth_host_words w order by coalesce(p_used, '[]'::jsonb) ? w.word, p_lv > 0 and w.lv <> p_lv, random() limit 1
$$;

/* ---------- 規矩 ---------- */
-- 有謎底的局只能照規矩往前走：不能改進度、不能把自己改成主持人去偷看、公布之後不能倒回去；伺服器寫的那幾行也不能冒充。
-- 沒有登入身分的是伺服器自己（AI 主持人寫題目、清理），不受限。
create or replace function public.warmth_link__stage_in() returns trigger
language plpgsql security definer set search_path = '' as $$
declare g public.warmth_mini_items; k text := new.data ->> 'k'; made text[] := array['card', 'clue', 'hit', 'miss', 'pass', 'line', 'out', 'roll', 'draw'];
begin
  if auth.uid() is null or current_setting('warmth.stage', true) = 'on' then return new; end if;
  if tg_op = 'UPDATE' and (new.gone is distinct from old.gone or new.author is distinct from old.author) then return new; end if;
  if new.kind = 'game' then
    if tg_op = 'INSERT' then
      if new.data ->> 'play' in ('soup', 'taboo', 'spy') then raise exception 'LINK_BAD: 這一局要由主持人發牌，重新開一次'; end if;
    elsif old.vault is not null then
      if old.state = 'done' and new.state is distinct from old.state then raise exception 'LINK_TOO_LATE: 答案已經公布了，再開一局吧'; end if;
      if (new.data, new.body, new.duty, new.vault) is distinct from (old.data, old.body, old.duty, old.vault) or new.state not in ('', 'done') then raise exception 'LINK_FORBIDDEN: 這一局的進度由主持人推進'; end if;
    elsif new.data ->> 'play' is distinct from old.data ->> 'play' then raise exception 'LINK_BAD: 開始之後不能換成別的玩法';
    end if;
  elsif new.kind = 'turn' then
    select * into g from public.warmth_mini_items where id = new.parent and kind = 'game';
    if g.id is null then raise exception 'LINK_BAD: 要寫在一局裡面'; end if;
    if tg_op = 'INSERT' then
      if g.state = 'done' then raise exception 'LINK_TOO_LATE: 這一局已經結束了'; end if;
      if g.data ->> 'play' in ('taboo', 'spy') or k = any (made) then raise exception 'LINK_BAD: 這一步要由主持人來做'; end if;
    elsif (new.body, new.data) is distinct from (old.body, old.data) and (g.data ->> 'play' in ('taboo', 'spy') or old.data ->> 'k' = any (made) or k = any (made)) then raise exception 'LINK_FORBIDDEN: 已經說出去的話不能改';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists warmth_mini_stage_in on public.warmth_mini_items;
create trigger warmth_mini_stage_in before insert or update on public.warmth_mini_items for each row when (new.app = 'host') execute function public.warmth_link__stage_in();

/* ---------- 通知 ---------- */
-- 只說輪到誰、誰寫好了，不帶題目和答案。禁語和臥底由下面的 host_act 自己通知
create or replace function public.warmth_link__stage_news() returns trigger
language plpgsql security definer set search_path = '' as $$
declare g public.warmth_mini_items; all_ uuid[]; wrote uuid[]; k text := new.data ->> 'k'; play text;
begin
  if new.app = 'tacit' then
    select * into g from public.warmth_mini_items where id = new.parent;
    all_ := public.warmth_link__stage_who(g.data -> 'people', new.room_id); if cardinality(all_) = 0 then all_ := array(select user_id from public.warmth_link_members where room_id = new.room_id); end if;
    wrote := array(select author from public.warmth_mini_items where parent = g.id and kind = 'answer' and not gone);
    perform public.warmth_link__stage_tell(new.room_id, new.author, array(select unnest(all_) except select unnest(wrote)), 'tacit', g.id, '寫好答案了，換你');
    if not exists (select from unnest(all_) x where x <> all (wrote)) then perform public.warmth_link__stage_tell(new.room_id, new.author, all_, 'tacit', g.id, '也寫好了，可以對答案了'); end if;
  elsif new.kind = 'game' then
    play := new.data ->> 'play';
    if play in ('soup', 'have', 'truth', 'chain', 'taboo', 'spy') and new.state <> 'done' then
      all_ := public.warmth_link__stage_who(new.data -> 'who', new.room_id); if cardinality(all_) = 0 and new.duty is not null then all_ := array[new.duty]; end if;
      perform public.warmth_link__stage_tell(new.room_id, new.author, all_, 'host', new.id, '開了一局' || case play when 'soup' then '海龜湯' when 'have' then '我有你沒有' when 'truth' then '真心話' when 'chain' then '接龍' when 'taboo' then '禁語' else '誰是臥底' end || '，等你加入');
    end if;
  elsif new.author is not null then
    select * into g from public.warmth_mini_items where id = new.parent; play := g.data ->> 'play'; all_ := public.warmth_link__stage_who(g.data -> 'who', new.room_id);
    if play = 'soup' and k in ('ask', 'tell') and g.duty is not null then perform public.warmth_link__stage_tell(new.room_id, new.author, array[g.duty], 'host', g.id, case k when 'ask' then '問了一題，等你回答' else '說出他的答案了，等你判斷' end);
    elsif play = 'have' and k = 'have' then perform public.warmth_link__stage_tell(new.room_id, new.author, all_, 'host', g.id, '說了一件做過的事，你呢');
    elsif play = 'truth' and k in ('q', 'a') then perform public.warmth_link__stage_tell(new.room_id, new.author, public.warmth_link__stage_who(jsonb_build_array(new.data -> 'to'), new.room_id), 'host', g.id, case k when 'q' then '問了你一題' else '回答你了，換他問' end);
    elsif play = 'chain' and k in ('w', 's') and cardinality(all_) = 2 then perform public.warmth_link__stage_tell(new.room_id, new.author, all_, 'host', g.id, '接好了，換你'); end if;
  end if;
  return null;
end $$;
drop trigger if exists warmth_mini_stage_news on public.warmth_mini_items;
create trigger warmth_mini_stage_news after insert on public.warmth_mini_items for each row when (new.app = 'host' or (new.app = 'tacit' and new.kind = 'answer')) execute function public.warmth_link__stage_news();

-- 海龜湯的主持人蓋了章：告訴問的人
create or replace function public.warmth_link__stage_said() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.warmth_mini_items; g public.warmth_mini_items;
begin
  select * into t from public.warmth_mini_items where id = new.item and app = 'host' and kind = 'turn' and not gone;
  if t.id is null then return null; end if;
  select * into g from public.warmth_mini_items where id = t.parent and duty = new.pid and state <> 'done';
  if g.id is not null then perform public.warmth_link__stage_tell(t.room_id, new.pid, array[t.author], 'host', g.id, '回答你了'); end if;
  return null;
end $$;
drop trigger if exists warmth_mini_stage_said on public.warmth_mini_marks;
create trigger warmth_mini_stage_said after insert on public.warmth_mini_marks for each row when (new.kind = 'say') execute function public.warmth_link__stage_said();

/* ---------- 給 App 用 ---------- */
-- 節目單：有哪些湯（只有湯面）、哪些玩過了、詞庫有多少
create or replace function public.warmth_link_host_shelf(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me);
begin
  return jsonb_build_object(
    'soups', (select jsonb_agg(jsonb_build_object('no', s.no, 'lv', s.lv, 'title', s.title, 'face', s.face, 'cards', jsonb_array_length(s.cards), 'game', g.id, 'done', g.state = 'done') order by s.lv, s.no) from public.warmth_host_soups s
      left join lateral (select i.id, i.state from public.warmth_mini_items i where i.room_id = rid and i.app = 'host' and i.kind = 'game' and not i.gone and i.data ->> 'play' = 'soup' and i.data ->> 'no' = s.no::text order by i.made desc limit 1) g on true),
    'words', (select count(*) from public.warmth_host_words), 'pairs', (select count(*) from public.warmth_host_pairs));
end $$;

-- 開一局有謎底的：soup 海龜湯、taboo 禁語、spy 誰是臥底。p_id 由手機產生，重送不會開兩局
create or replace function public.warmth_link_host_deal(p_room uuid, p_id uuid, p_play text, p_opt jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); rid uuid := public.warmth_link__mini_room(p_room, me, true); o jsonb := coalesce(p_opt, '{}'::jsonb); i public.warmth_mini_items; s public.warmth_host_soups; w public.warmth_host_words;
  who uuid[]; by_ text; lv_ integer; n integer; v bigint; title_ text; face_ text := ''; duty_ uuid; d jsonb; box jsonb; bad uuid[]; pair public.warmth_host_pairs; flip boolean;
begin
  if p_id is null or jsonb_typeof(o) <> 'object' then raise exception 'LINK_BAD: 內容的格式不對'; end if;
  select * into i from public.warmth_mini_items where id = p_id;
  if i.id is not null then
    if i.room_id = rid and i.author = me and i.app = 'host' then return jsonb_build_object('item', public.warmth_link__mini_json(i, me), 'again', true); end if;
    raise exception 'LINK_BAD: 內容的格式不對';
  end if;
  perform public.warmth_link__hit(me, 'stage', 40, interval '1 hour', '開太多局了，先玩完手上的再開');
  who := public.warmth_link__stage_who(o -> 'who', rid);
  lv_ := coalesce(public.warmth_link__int(o, 'lv', 0, 3), 0);
  if p_play = 'soup' then
    by_ := coalesce(o ->> 'by', 'me');
    if by_ not in ('me', 'card', 'ai') then raise exception 'LINK_BAD: 主持的方式不對'; end if;
    if o ? 'no' then
      select * into s from public.warmth_host_soups where no = public.warmth_link__int(o, 'no', 1, 9999);
      if s.no is null then raise exception 'LINK_NOT_FOUND: 找不到這一碗湯，換一碗吧'; end if;
      if exists (select from public.warmth_mini_items where room_id = rid and app = 'host' and kind = 'game' and not gone and state <> 'done' and data ->> 'no' = s.no::text) then raise exception 'LINK_ALREADY: 這一碗還沒喝完，先把那一局玩完'; end if;
      title_ := s.title; face_ := s.face; box := jsonb_build_object('truth', s.truth, 'keys', to_jsonb(s.keys), 'cards', s.cards, 'at', 0);
      d := jsonb_build_object('no', s.no, 'lv', s.lv, 'cards', jsonb_array_length(s.cards), 'open', 0);
    elsif by_ = 'ai' then
      title_ := '海龜湯'; box := '{}'::jsonb; d := '{"blank":true}'::jsonb;   -- 題目等 AI 主持人寫進來
    else
      title_ := public.warmth_link__line(o ->> 'title', 24); face_ := btrim(coalesce(o ->> 'face', '')); by_ := 'me';
      if title_ = '' or face_ = '' or btrim(coalesce(o ->> 'truth', '')) = '' then raise exception 'LINK_BAD: 題目、湯面和湯底都要寫'; end if;
      if length(face_) > 600 or length(o ->> 'truth') > 1500 then raise exception 'LINK_TOO_BIG: 湯面最多 600 字，湯底最多 1500 字'; end if;
      perform public.warmth_link__safe(title_ || ' ' || face_ || ' ' || (o ->> 'truth'));
      box := jsonb_build_object('truth', btrim(o ->> 'truth')); d := '{"own":true}'::jsonb;
    end if;
    if by_ = 'me' then duty_ := me; end if;
    d := d || jsonb_build_object('play', 'soup', 'by', by_, 'who', to_jsonb(who));
  elsif p_play = 'taboo' then
    if cardinality(who) not between 2 and 12 then raise exception 'LINK_BAD: 禁語要兩個人以上，最多十二個人'; end if;
    n := coalesce(public.warmth_link__int(o, 'goal', 4, 20), 6); w := public.warmth_link__stage_word('[]'::jsonb, lv_); duty_ := who[1]; title_ := '禁語';
    box := jsonb_build_object('word', w.word, 'also', to_jsonb(w.also), 'ban', to_jsonb(w.ban), 'used', jsonb_build_array(w.word));
    d := jsonb_build_object('play', 'taboo', 'who', to_jsonb(who), 'lv', lv_, 'goal', n, 'n', 1, 'hits', 0, 'len', char_length(w.word));
  elsif p_play = 'spy' then
    if cardinality(who) not between 3 and 12 then raise exception 'LINK_BAD: 誰是臥底要三個人以上，最多十二個人'; end if;
    n := case when cardinality(who) >= 7 then least(2, coalesce(public.warmth_link__int(o, 'spies', 1, 2), 1)) else 1 end;
    select * into pair from public.warmth_host_pairs p where lv_ = 0 or p.lv = lv_
      order by exists (select from public.warmth_mini_items x where x.room_id = rid and x.app = 'host' and x.kind = 'game' and x.data ->> 'play' = 'spy' and x.vault ->> 'a' in (p.a, p.b)), random() limit 1;
    flip := random() < 0.5; bad := array(select x from unnest(who) x order by random() limit n); title_ := '誰是臥底';
    box := jsonb_build_object('a', pair.a, 'b', pair.b, 'spy', to_jsonb(bad), 'say', '{}'::jsonb, 'vote', '{}'::jsonb,
      'words', (select jsonb_object_agg(x, case when (x = any (bad)) = flip then pair.a else pair.b end) from unnest(who) x));
    d := jsonb_build_object('play', 'spy', 'who', to_jsonb(who), 'alive', to_jsonb(who), 'spies', n, 'r', 1, 'step', 'say', 'did', '[]'::jsonb);
  else raise exception 'LINK_BAD: 這個版本還沒有這種玩法'; end if;
  v := public.warmth_link__mini_rev(rid);
  if (select count(*) from public.warmth_mini_items where room_id = rid and app = 'host' and kind = 'game' and not gone) >= (select most from public.warmth_mini_kinds where app = 'host' and kind = 'game') then raise exception 'LINK_LIMIT: 節目太多了，先刪掉幾局舊的'; end if;
  perform set_config('warmth.stage', 'on', true);
  insert into public.warmth_mini_items(id, room_id, app, kind, author, title, body, data, vault, duty, rev, editor) values (p_id, rid, 'host', 'game', me, title_, face_, d, box, duty_, v, me) returning * into i;
  insert into public.warmth_mini_apps(room_id, app, adder, pos) values (rid, 'host', me, (select count(*) from public.warmth_mini_apps where room_id = rid)) on conflict do nothing;
  perform set_config('warmth.stage', '', true);
  perform public.warmth_link__mini_wake(rid, me);
  return jsonb_build_object('item', public.warmth_link__mini_json(i, me));
end $$;

-- 我可以看的那一部分：海龜湯的主持人看湯底，禁語出題的人看詞，臥底只看得到自己的詞
create or replace function public.warmth_link_host_peek(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); g public.warmth_mini_items; play text;
begin
  select * into g from public.warmth_mini_items where id = p_id and app = 'host' and kind = 'game' and not gone;
  if g.id is null then raise exception 'LINK_GONE: 這一局已經不在了'; end if;
  perform public.warmth_link__mini_room(g.room_id, me); play := g.data ->> 'play';
  if g.state = 'done' then return coalesce(g.vault, '{}'::jsonb); end if;
  if play = 'soup' and g.duty = me then return g.vault - 'at'; end if;
  if play = 'taboo' and g.duty = me then return jsonb_build_object('word', g.vault -> 'word', 'ban', g.vault -> 'ban', 'n', g.data -> 'n'); end if;
  if play = 'spy' and g.vault -> 'words' ? me::text then return jsonb_build_object('word', g.vault -> 'words' -> me::text, 'say', g.vault -> 'say' -> me::text, 'vote', g.vault -> 'vote' -> me::text); end if;
  raise exception 'LINK_FORBIDDEN: 答案要等結束才看得到';
end $$;

-- 往前一步。p_turn 是這一步的編號，重送不會走兩步
create or replace function public.warmth_link_host_act(p_id uuid, p_turn uuid, p_act text, p_data jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); g public.warmth_mini_items; rid uuid; v bigint; d jsonb := coalesce(p_data, '{}'::jsonb); play text; box jsonb; t text; f text; w public.warmth_host_words; x text; who uuid[]; live uuid[]; did uuid[]; bad uuid[];
  n integer; m integer; tell uuid[]; news text; chief boolean; target uuid; next_ boolean := false; flush boolean := false; from_ uuid;
begin
  select * into g from public.warmth_mini_items where id = p_id and app = 'host' and kind = 'game' and not gone;
  if g.id is null then raise exception 'LINK_GONE: 這一局已經不在了'; end if;
  if p_turn is null or jsonb_typeof(d) <> 'object' then raise exception 'LINK_BAD: 內容的格式不對'; end if;
  rid := public.warmth_link__mini_room(g.room_id, me, true);
  perform public.warmth_link__hit(me, 'mini', 240, interval '1 minute', '按得太快了，休息一下');
  v := public.warmth_link__mini_rev(rid);
  select * into g from public.warmth_mini_items where id = p_id for update;
  if exists (select from public.warmth_mini_items where id = p_turn) then return jsonb_build_object('item', public.warmth_link__mini_json(g, me), 'again', true); end if;
  play := g.data ->> 'play'; box := coalesce(g.vault, '{}'::jsonb); chief := public.warmth_link__mini_may(g, 'duty', rid, me); from_ := me;
  who := public.warmth_link__stage_who(g.data -> 'who', rid); t := public.warmth_link__line(d ->> 'say', 80);
  if g.state = 'done' then raise exception 'LINK_TOO_LATE: 這一局已經結束了'; end if;
  perform set_config('warmth.stage', 'on', true);

  if p_act = 'end' then   -- 結束，公布答案。沒有真人主持的局，在玩的人都可以
    if not chief and not (play = 'soup' and g.duty is null) and not (g.vault is null and (cardinality(who) = 0 or me = any (who))) then raise exception 'LINK_FORBIDDEN: 由主持人或開局的人來結束'; end if;
    target := case when d ->> 'who' ~ '^[0-9a-f-]{36}$' and exists (select from public.warmth_link_members where room_id = rid and user_id = (d ->> 'who')::uuid) then (d ->> 'who')::uuid end;
    g.state := 'done'; g.data := g.data || jsonb_strip_nulls(jsonb_build_object('end', jsonb_build_object('by', me, 'how', case when d ->> 'how' = 'solved' then 'solved' else 'open' end, 'who', target, 'at', now())));
    tell := array(select user_id from public.warmth_link_members where room_id = rid); news := case when g.vault is null then '結束了這一局' else '公布答案了' end;

  elsif play = 'soup' and p_act = 'card' then   -- 翻一張線索
    if g.duty is not null and g.duty <> me then raise exception 'LINK_FORBIDDEN: 線索由主持人來給'; end if;
    n := coalesce((box ->> 'at')::integer, 0);
    if box -> 'cards' -> n is null then raise exception 'LINK_LIMIT: 線索已經翻完了，說說看你的答案'; end if;
    perform public.warmth_link__stage_line(g, p_turn, me, box -> 'cards' -> n ->> 0, jsonb_build_object('k', 'card', 'v', box -> 'cards' -> n ->> 1, 'n', n + 1), v);
    g.vault := box || jsonb_build_object('at', n + 1); g.data := g.data || jsonb_build_object('open', n + 1);

  elsif play = 'taboo' and p_act = 'say' then
    if not (me = any (who)) then raise exception 'LINK_FORBIDDEN: 這一局沒有你，可以自己再開一局'; end if;
    if t = '' then raise exception 'LINK_BAD: 還沒有寫字'; end if;
    perform public.warmth_link__safe(t); f := public.warmth_link__stage_flat(t);
    if g.duty = me then   -- 線索：不能出現題目裡的字，也不能用禁語
      if f = '' then raise exception 'LINK_BAD: 用文字形容它'; end if;
      foreach x in array regexp_split_to_array(box ->> 'word', '') loop
        if x !~ '[[:ascii:]]' and position(public.warmth_link__stage_flat(x) in f) > 0 then raise exception 'LINK_BAD: 不能用到題目裡的「%」', x; end if;
      end loop;
      for x in select y from jsonb_array_elements_text((box -> 'ban') || (box -> 'also') || jsonb_build_array(box -> 'word')) y loop
        if position(public.warmth_link__stage_flat(x) in f) > 0 then raise exception 'LINK_BAD: 「%」是禁語，換個說法', x; end if;
      end loop;
      perform public.warmth_link__stage_line(g, p_turn, me, t, jsonb_build_object('k', 'clue', 'n', g.data -> 'n'), v);
      tell := who; news := '給了一句線索，換你猜';
    else
      if not exists (select from public.warmth_mini_items where parent = g.id and kind = 'turn' and data ->> 'k' = 'clue' and data -> 'n' = g.data -> 'n' and not gone) then raise exception 'LINK_BAD: 還沒有線索，等出題的人先說一句'; end if;
      f := regexp_replace(f, '^(是不是|应该是|應該是|是)|(吗|嗎|吧|呢|啊)$', '', 'g');
      if f = any (array(select public.warmth_link__stage_flat(y) from jsonb_array_elements_text(jsonb_build_array(box -> 'word') || (box -> 'also')) y)) then
        perform public.warmth_link__stage_line(g, p_turn, me, t, jsonb_build_object('k', 'hit', 'n', g.data -> 'n', 'w', box -> 'word'), v);
        g.data := g.data || jsonb_build_object('hits', (g.data ->> 'hits')::integer + 1); next_ := true;
      else perform public.warmth_link__stage_line(g, p_turn, me, t, jsonb_build_object('k', 'miss', 'n', g.data -> 'n'), v); tell := array[g.duty]; news := '猜了一個，還沒中'; end if;
    end if;
  elsif play = 'taboo' and p_act = 'pass' then
    if not chief then raise exception 'LINK_FORBIDDEN: 由出題的人決定要不要跳過'; end if;
    perform public.warmth_link__stage_line(g, p_turn, me, '', jsonb_build_object('k', 'pass', 'n', g.data -> 'n', 'w', box -> 'word'), v); next_ := true;

  elsif play = 'spy' and p_act in ('say', 'vote', 'go') then
    live := public.warmth_link__stage_who(g.data -> 'alive', rid); did := public.warmth_link__stage_who(g.data -> 'did', rid);
    if p_act = 'go' then
      if not chief then raise exception 'LINK_FORBIDDEN: 由開局的人決定不等了'; end if;
      if cardinality(did) < 1 then raise exception 'LINK_BAD: 至少要有一個人先完成'; end if;
      flush := true;
    else
      if not (me = any (live)) then raise exception 'LINK_FORBIDDEN: 你已經出局，看看他們怎麼說'; end if;
      if p_act <> g.data ->> 'step' then raise exception 'LINK_TOO_LATE: 這一步已經過了，重新整理一下'; end if;
      if p_act = 'say' then
        t := left(t, 40); f := public.warmth_link__stage_flat(t); if f = '' then raise exception 'LINK_BAD: 用一句話形容你的詞'; end if;
        perform public.warmth_link__safe(t);
        if position(public.warmth_link__stage_flat(box -> 'words' ->> me::text) in f) > 0 then raise exception 'LINK_BAD: 不能直接把詞說出來'; end if;
        box := jsonb_set(box, array['say', me::text], to_jsonb(t));
      else
        target := (select y from unnest(live) y where y::text = d ->> 'who' and y <> me);
        if target is null then raise exception 'LINK_BAD: 選一個還在場上的人'; end if;
        box := jsonb_set(box, array['vote', me::text], to_jsonb(target));
      end if;
      if not (me = any (did)) then did := did || me; end if;
      flush := not exists (select from unnest(live) y where y <> all (did));
      perform public.warmth_link__push_off(me, 'host:' || g.id);
    end if;
    if flush and g.data ->> 'step' = 'say' then   -- 都寫好了，一起打開
      n := 0;
      foreach target in array live loop
        continue when box -> 'say' ->> target::text is null; n := n + 1;
        perform public.warmth_link__stage_line(g, case when target = me then p_turn else gen_random_uuid() end, target, box -> 'say' ->> target::text, jsonb_build_object('k', 'line', 'r', g.data -> 'r'), v);
      end loop;
      box := box || '{"say":{},"vote":{}}'; did := '{}'; g.data := g.data || '{"step":"vote"}'; tell := live; news := '大家都說完了，換你投票'; from_ := null;
    elsif flush then   -- 開票：最多票的人出局，同票就再說一輪
      select array_agg(y.p) into bad from (select z.p, rank() over (order by count(*) desc) k from (select value::uuid p from jsonb_each_text(box -> 'vote') where value::uuid = any (live)) z group by z.p) y where y.k = 1;
      target := case when cardinality(bad) = 1 then bad[1] end;
      bad := array(select y from unnest(live) y where box -> 'spy' ? y::text);
      perform public.warmth_link__stage_line(g, p_turn, null, '', jsonb_strip_nulls(jsonb_build_object('k', 'out', 'r', g.data -> 'r', 'out', target, 'spy', case when target is not null then target = any (bad) end, 'votes', box -> 'vote')), v);
      live := array_remove(live, target); bad := array_remove(bad, target); did := '{}'; box := box || '{"say":{},"vote":{}}'; m := (g.data ->> 'r')::integer;
      tell := who; news := '投票結果出來了'; from_ := null;
      if cardinality(bad) = 0 then x := 'folk'; elsif cardinality(live) <= cardinality(bad) * 2 or m >= 12 then x := 'spy'; else x := null; end if;
      g.data := g.data || jsonb_strip_nulls(jsonb_build_object('alive', to_jsonb(live), 'step', 'say', 'r', case when x is null then m + 1 else m end, 'win', x));
      if x is not null then g.state := 'done'; end if;
    end if;
    g.vault := box; g.data := g.data || jsonb_build_object('did', to_jsonb(did));

  elsif play = 'table' and p_act = 'roll' then   -- 骰子由主持人丟，誰都不能挑
    n := coalesce(public.warmth_link__int(d, 'n', 1, 8), 1); m := coalesce(public.warmth_link__int(d, 'd', 2, 100), 6);
    perform public.warmth_link__stage_line(g, p_turn, me, public.warmth_link__line(d ->> 'say', 30), jsonb_build_object('k', 'roll', 'd', m, 'v', (select jsonb_agg(1 + floor(random() * m)::integer) from generate_series(1, n))), v);
  elsif play = 'table' and p_act = 'draw' then   -- 抽順序
    if cardinality(who) < 2 then raise exception 'LINK_BAD: 至少要兩個人才抽得出順序'; end if;
    who := array(select y from unnest(who) y order by random());
    perform public.warmth_link__stage_line(g, p_turn, me, '', jsonb_build_object('k', 'draw', 'v', to_jsonb(who)), v);
  else raise exception 'LINK_BAD: 這一局不能這樣做'; end if;

  if next_ then   -- 禁語：換下一個詞、換下一個人出題
    n := (g.data ->> 'n')::integer + 1;
    if n > (g.data ->> 'goal')::integer then
      g.state := 'done'; g.data := g.data || jsonb_build_object('end', jsonb_build_object('by', me, 'how', 'solved', 'at', now())); g.duty := null; tell := who; news := '這一局結束了，來看結果';
    else
      w := public.warmth_link__stage_word(box -> 'used', (g.data ->> 'lv')::integer);
      g.duty := coalesce((select y.p from unnest(who) with ordinality y(p, k) order by y.k <= coalesce(array_position(who, g.duty), 0), y.k limit 1), me);
      g.vault := jsonb_build_object('word', w.word, 'also', to_jsonb(w.also), 'ban', to_jsonb(w.ban), 'used', (box -> 'used') || jsonb_build_array(w.word));
      g.data := g.data || jsonb_build_object('n', n, 'len', char_length(w.word)); tell := array[g.duty]; news := '換你出題了';
    end if;
  end if;
  update public.warmth_mini_items set data = g.data, vault = g.vault, state = g.state, duty = g.duty, rev = v, ver = ver + 1, changed = clock_timestamp(), editor = me where id = g.id returning * into g;
  perform set_config('warmth.stage', '', true);
  if news is not null then perform public.warmth_link__stage_tell(rid, from_, array_remove(tell, me), 'host', g.id, news); end if;
  perform public.warmth_link__mini_wake(rid, me);
  return jsonb_build_object('item', public.warmth_link__mini_json(g, me));
end $$;

/* ---------- 權限 ---------- */
do $$
declare f record; t text;
begin
  foreach t in array array['warmth_host_soups', 'warmth_host_words', 'warmth_host_pairs'] loop
    execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__stage_flat', 'warmth_link__stage_who', 'warmth_link__stage_tell', 'warmth_link__stage_line', 'warmth_link__stage_word', 'warmth_link__stage_in', 'warmth_link__stage_news', 'warmth_link__stage_said',
    'warmth_link_host_shelf', 'warmth_link_host_deal', 'warmth_link_host_peek', 'warmth_link_host_act']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;
