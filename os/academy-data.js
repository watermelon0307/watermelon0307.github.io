/* 語伴學院 WARMTH LANGUAGE ACADEMY · 教材資料（os/academy-data.js）
   window.AcademyData = { PRICE, LANGS, SCENES, LESSONS, GAMES }
   這裡是「起步教材」：每種語言第一個單元寫得完整（讀音、詞性、解釋、例句、搭配、近反義、易混淆），
   之後的單字由角色老師用 AI 依等級出題（academy.js 的 moreWords），出過的存在這台裝置，不會重複。
   單字欄位：w 單字、r 讀音、p 詞性、m 中文解釋、ex [例句, 翻譯]、col 常見搭配、syn 近義、ant 反義、note 用法／易混淆、ety 詞源拆解
   五十音、韓文字母、古詩是程式產生或公版內容。 */
(function (root) {
  'use strict';
  // 價格：內測 ¥58（1 元＝500 虹幣）。首發、正式價格先寫在這裡，換階段只要改 stage。
  var PRICE = { sku: 'academy-full', stage: 'beta', stages: { beta: 58, launch: 68, final: 88 }, rate: 500 };
  PRICE.cny = PRICE.stages[PRICE.stage];
  PRICE.coins = PRICE.cny * PRICE.rate;

  function W(w, r, p, m, ex, col, syn, ant, note, ety) { return { w: w, r: r, p: p, m: m, ex: ex || null, col: col || [], syn: syn || [], ant: ant || [], note: note || '', ety: ety || '' }; }

  // ---------- 日文 ----------
  var HIRA = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん';
  var KATA = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン';
  var ROMA = 'a i u e o ka ki ku ke ko sa shi su se so ta chi tsu te to na ni nu ne no ha hi fu he ho ma mi mu me mo ya yu yo ra ri ru re ro wa wo n'.split(' ');
  function kana(s, kind) { return Array.from(s).map(function (c, i) { return { w: c, r: ROMA[i], p: kind, m: kind + '「' + ROMA[i] + '」', col: [], syn: [], ant: [], note: '', ety: '' }; }); }

  var JA_N5 = [
    W('水', 'みず', '名詞', '水', ['水を一杯ください。', '請給我一杯水。'], ['水を飲む（喝水）', 'お水（禮貌說法）'], [], ['お湯（熱水）'], '日文的「水」通常指冷水，熱水要說「お湯」。'),
    W('食べる', 'たべる', '動詞（二類）', '吃', ['朝ごはんを食べる。', '吃早餐。'], ['ご飯を食べる', '食べ物（食物）'], ['召し上がる（敬語）'], [], '敬語是「召し上がる」，謙讓語是「いただく」。'),
    W('学校', 'がっこう', '名詞', '學校', ['毎日学校へ行きます。', '每天去學校。'], ['学校に行く', '小学校・中学校'], [], [], '', '学（學）＋校（校舍）'),
    W('友達', 'ともだち', '名詞', '朋友', ['友達と映画を見ました。', '和朋友看了電影。'], ['友達になる（成為朋友）', '友達と話す'], ['友人（較正式）'], [], '「達」原本是複數，現在一個朋友也用「友達」。'),
    W('先生', 'せんせい', '名詞', '老師；醫生、律師等的尊稱', ['先生、質問があります。', '老師，我有問題。'], ['先生に聞く', '〇〇先生'], ['教師（職業名稱）'], ['生徒（學生）'], '不能用來稱呼自己：說自己的職業要用「教師」。', '先（先）＋生（出生）：比自己先出生的人'),
    W('雨', 'あめ', '名詞', '雨', ['雨が降っています。', '正在下雨。'], ['雨が降る', '大雨・小雨'], [], ['晴れ（晴天）'], '和「飴（あめ，糖果）」同音，聲調不同：雨是高低，飴是低高。'),
    W('本', 'ほん', '名詞', '書', ['この本はおもしろい。', '這本書很有趣。'], ['本を読む', '本屋（書店）'], ['書籍（正式）'], [], '數書用「〜冊（さつ）」。'),
    W('行く', 'いく', '動詞（一類）', '去', ['明日、東京へ行く。', '明天去東京。'], ['〜へ行く', '行ってきます（出門時說）'], [], ['来る（來）'], 'て形是「行って」，不是「行いて」，是例外。'),
    W('見る', 'みる', '動詞（二類）', '看', ['テレビを見る。', '看電視。'], ['映画を見る', '見てください'], ['ご覧になる（敬語）'], [], '「看病、看醫生」用「診る」，同音不同字。'),
    W('大きい', 'おおきい', 'い形容詞', '大的', ['大きい犬がいます。', '有一隻大狗。'], ['大きい声（大聲）'], [], ['小さい（小的）'], '修飾名詞時也可以說「大きな」。'),
    W('小さい', 'ちいさい', 'い形容詞', '小的', ['小さい部屋です。', '是間小房間。'], ['小さい子供'], [], ['大きい（大的）'], '修飾名詞時也可以說「小さな」。'),
    W('新しい', 'あたらしい', 'い形容詞', '新的', ['新しい靴を買いました。', '買了新鞋。'], ['新しい友達'], [], ['古い（舊的）'], '「古い」不能用來說人老，人老要說「年を取った」。'),
    W('毎日', 'まいにち', '名詞・副詞', '每天', ['毎日日本語を勉強します。', '每天學日文。'], ['毎日のように（幾乎每天）'], [], [], '後面不用加「に」。'),
    W('今日', 'きょう', '名詞', '今天', ['今日は暑いですね。', '今天好熱喔。'], ['今日中に（今天之內）'], ['本日（正式）'], [], '特殊讀音，不唸「こんにち」（那是「今日は」打招呼的讀法）。'),
    W('明日', 'あした', '名詞', '明天', ['また明日。', '明天見。'], ['明日の朝'], ['あす（較正式）'], ['昨日（昨天）'], ''),
    W('時間', 'じかん', '名詞', '時間；小時', ['時間がありません。', '沒有時間。'], ['時間がある', '二時間（兩小時）'], [], [], '表示「幾點」用「〜時（じ）」，表示「幾小時」用「〜時間」。'),
    W('好き', 'すき', 'な形容詞', '喜歡', ['音楽が好きです。', '喜歡音樂。'], ['〜が好き', '大好き（超喜歡）'], [], ['嫌い（討厭）'], '喜歡的對象用「が」，不是「を」。'),
    W('電車', 'でんしゃ', '名詞', '電車、火車', ['電車で会社へ行きます。', '搭電車去公司。'], ['電車に乗る', '電車を降りる'], [], [], '搭乘用「に乗る」，交通方式用「で」。'),
    W('駅', 'えき', '名詞', '車站', ['駅はどこですか。', '車站在哪裡？'], ['駅前（車站前）', '〜駅で降りる'], [], [], ''),
    W('飲む', 'のむ', '動詞（一類）', '喝；吃（藥）', ['薬を飲む。', '吃藥。'], ['お茶を飲む', '薬を飲む'], [], [], '吃藥在日文用「飲む」，不是「食べる」。'),
    W('書く', 'かく', '動詞（一類）', '寫', ['名前を書いてください。', '請寫名字。'], ['手紙を書く'], [], [], '畫畫是「描く（かく）」，同音不同字。'),
    W('話す', 'はなす', '動詞（一類）', '說、講話', ['日本語を話します。', '說日文。'], ['〜と話す', '話（はなし，名詞）'], ['しゃべる（口語）'], ['聞く（聽）'], ''),
    W('高い', 'たかい', 'い形容詞', '高的；貴的', ['このかばんは高い。', '這個包包很貴。'], ['背が高い（個子高）'], [], ['安い（便宜）', '低い（矮）'], '「貴」的反義是「安い」，「高」的反義是「低い」。'),
    W('安い', 'やすい', 'い形容詞', '便宜的', ['この店は安いです。', '這家店很便宜。'], ['安くする（算便宜一點）'], [], ['高い（貴的）'], '動詞連用形＋やすい＝容易〜，例如「読みやすい（好讀）」。')
  ];
  var JA_N4 = [
    W('準備', 'じゅんび', '名詞・する動詞', '準備', ['旅行の準備をする。', '準備旅行。'], ['準備ができる（準備好了）'], ['用意'], [], ''),
    W('予約', 'よやく', '名詞・する動詞', '預約', ['レストランを予約しました。', '訂了餐廳。'], ['予約を取る', '予約をキャンセルする'], [], [], ''),
    W('経験', 'けいけん', '名詞・する動詞', '經驗', ['いい経験になりました。', '成了很好的經驗。'], ['経験がある'], [], [], ''),
    W('説明', 'せつめい', '名詞・する動詞', '說明', ['もう一度説明してください。', '請再說明一次。'], ['説明書（說明書）'], [], [], ''),
    W('急ぐ', 'いそぐ', '動詞（一類）', '趕緊、急忙', ['急いでください。', '請快一點。'], ['急いで帰る'], [], [], ''),
    W('届ける', 'とどける', '動詞（二類）', '送到、遞送', ['荷物を届けます。', '把包裹送過去。'], ['届く（自動詞：送達）'], [], [], '他動詞「届ける」、自動詞「届く」。')
  ];

  // ---------- 英文 ----------
  var EN_BASIC = [
    W('appointment', '/əˈpɔɪntmənt/', 'n.', '（醫生、正式的）約、預約', ['I have a dentist appointment at three.', '我三點約了牙醫。'], ['make an appointment', 'cancel an appointment'], ['booking'], [], '和朋友吃飯的「約」比較常說 plans，不說 appointment。', 'appoint（指定）＋ -ment（名詞）'),
    W('schedule', '/ˈskedʒuːl/', 'n. / v.', '行程表；安排', ['The meeting is scheduled for Monday.', '會議排在星期一。'], ['ahead of schedule', 'tight schedule'], ['timetable', 'plan'], [], '英式也唸 /ˈʃedjuːl/。'),
    W('borrow', '/ˈbɔːroʊ/', 'v.', '借（入）', ['Can I borrow your pen?', '可以跟你借筆嗎？'], ['borrow A from B'], [], ['lend（借出）'], '借給別人用 lend：Can you lend me your pen?'),
    W('lend', '/lend/', 'v.', '借（出）', ['She lent me her umbrella.', '她把傘借給我。'], ['lend A to B', 'lend a hand（幫忙）'], [], ['borrow（借入）'], '過去式 lent。'),
    W('recommend', '/ˌrekəˈmend/', 'v.', '推薦、建議', ['Can you recommend a good café?', '你能推薦一家好咖啡廳嗎？'], ['highly recommend', 'recommend doing'], ['suggest'], [], '後面接動作用 recommend doing，不說 recommend to do。'),
    W('available', '/əˈveɪləbəl/', 'adj.', '有空的；可取得的', ['Are you available this afternoon?', '你今天下午有空嗎？'], ['available for', 'readily available'], ['free'], ['unavailable', 'busy'], ''),
    W('convenient', '/kənˈviːniənt/', 'adj.', '方便的', ['Is 7 p.m. convenient for you?', '晚上七點你方便嗎？'], ['convenient for someone', 'convenience store'], ['handy'], ['inconvenient'], '主詞通常是時間或事情，不是人：說「Is it convenient for you」，不說「Are you convenient」。'),
    W('improve', '/ɪmˈpruːv/', 'v.', '改善、進步', ['My English has improved a lot.', '我的英文進步很多。'], ['improve skills', 'room for improvement'], ['get better', 'enhance'], ['worsen'], ''),
    W('receipt', '/rɪˈsiːt/', 'n.', '收據', ['Could I have a receipt, please?', '可以給我收據嗎？'], ['keep the receipt'], [], [], 'p 不發音。'),
    W('refund', '/ˈriːfʌnd/', 'n. / v.', '退款', ['I would like a refund.', '我想退款。'], ['get a refund', 'full refund'], ['reimburse'], [], '名詞重音在前 RE-fund，動詞也可以重音在後 re-FUND。'),
    W('delay', '/dɪˈleɪ/', 'n. / v.', '延誤、延後', ['The train was delayed by an hour.', '火車延誤了一小時。'], ['without delay（立刻）'], ['postpone'], [], 'postpone 是「刻意延到之後」，delay 常是被動、不得已的延誤。'),
    W('confirm', '/kənˈfɜːrm/', 'v.', '確認', ['Please confirm your reservation.', '請確認您的預約。'], ['confirm a booking', 'confirmation email'], ['verify'], ['cancel'], ''),
    W('deadline', '/ˈdedlaɪn/', 'n.', '截止期限', ['The deadline is Friday.', '截止日是星期五。'], ['meet the deadline', 'miss the deadline'], ['due date'], [], ''),
    W('colleague', '/ˈkɑːliːɡ/', 'n.', '同事', ['She is a colleague of mine.', '她是我的同事。'], ['a former colleague'], ['coworker'], [], ''),
    W('apologize', '/əˈpɑːlədʒaɪz/', 'v.', '道歉', ['I apologize for the delay.', '很抱歉延誤了。'], ['apologize to someone for something'], ['say sorry'], [], '英式拼法 apologise。'),
    W('afford', '/əˈfɔːrd/', 'v.', '負擔得起', ['I can’t afford a new car.', '我買不起新車。'], ['can afford to do'], [], [], '幾乎都和 can / can’t 一起用。'),
    W('crowded', '/ˈkraʊdɪd/', 'adj.', '擁擠的', ['The train was really crowded.', '火車非常擠。'], ['crowded with people'], ['packed'], ['empty'], ''),
    W('honest', '/ˈɑːnɪst/', 'adj.', '誠實的', ['To be honest, I forgot.', '老實說，我忘了。'], ['to be honest'], ['sincere'], ['dishonest'], 'h 不發音，所以前面用 an：an honest answer。'),
    W('nervous', '/ˈnɜːrvəs/', 'adj.', '緊張的', ['I always get nervous before exams.', '考試前我總是很緊張。'], ['feel nervous about'], ['anxious'], ['calm', 'relaxed'], ''),
    W('weather', '/ˈweðər/', 'n.', '天氣', ['What’s the weather like today?', '今天天氣如何？'], ['weather forecast', 'under the weather（身體不舒服）'], [], [], '和 whether（是否）同音。')
  ];
  var EN_TOEIC = [
    W('invoice', '/ˈɪnvɔɪs/', 'n.', '發票、請款單', ['Please send us the invoice by email.', '請用電子郵件寄發票給我們。'], ['issue an invoice'], ['bill'], [], ''),
    W('quarterly', '/ˈkwɔːrtərli/', 'adj.', '每季的', ['The quarterly report is due next week.', '季報下週要交。'], ['quarterly earnings'], [], [], ''),
    W('negotiate', '/nɪˈɡoʊʃieɪt/', 'v.', '談判、協商', ['We negotiated a better price.', '我們談到了更好的價格。'], ['negotiate a contract'], ['bargain'], [], ''),
    W('reimburse', '/ˌriːɪmˈbɜːrs/', 'v.', '核銷、償還（費用）', ['Travel expenses will be reimbursed.', '差旅費會核銷。'], ['reimburse expenses'], ['refund'], [], '多用被動語態。'),
    W('attendance', '/əˈtendəns/', 'n.', '出席、出席人數', ['Attendance is mandatory.', '必須出席。'], ['take attendance'], [], ['absence'], ''),
    W('postpone', '/poʊstˈpoʊn/', 'v.', '延期', ['The event has been postponed until May.', '活動延到五月。'], ['postpone until'], ['put off'], ['advance'], 'post-（之後）＋ pone（放）')
  ];

  // ---------- 韓文 ----------
  var HG_C = [['ㄱ', 'g/k'], ['ㄴ', 'n'], ['ㄷ', 'd/t'], ['ㄹ', 'r/l'], ['ㅁ', 'm'], ['ㅂ', 'b/p'], ['ㅅ', 's'], ['ㅇ', '不發音／ng'], ['ㅈ', 'j'], ['ㅊ', 'ch'], ['ㅋ', 'k'], ['ㅌ', 't'], ['ㅍ', 'p'], ['ㅎ', 'h']];
  var HG_V = [['ㅏ', 'a'], ['ㅑ', 'ya'], ['ㅓ', 'eo'], ['ㅕ', 'yeo'], ['ㅗ', 'o'], ['ㅛ', 'yo'], ['ㅜ', 'u'], ['ㅠ', 'yu'], ['ㅡ', 'eu'], ['ㅣ', 'i']];
  function jamo(list, kind) { return list.map(function (x) { return { w: x[0], r: x[1], p: kind, m: kind + '「' + x[1] + '」', col: [], syn: [], ant: [], note: '', ety: '' }; }); }
  var KO_1 = [
    W('물', 'mul', '名詞', '水', ['물 한 잔 주세요.', '請給我一杯水。'], ['물을 마시다（喝水）'], [], [], ''),
    W('친구', 'chingu', '名詞', '朋友', ['친구를 만났어요.', '見了朋友。'], ['친구가 되다（成為朋友）'], [], [], '和中文「親舊」同源。', '親舊'),
    W('학교', 'hakgyo', '名詞', '學校', ['학교에 가요.', '去學校。'], ['학교에 다니다（上學）'], [], [], '', '學校'),
    W('선생님', 'seonsaengnim', '名詞', '老師', ['선생님, 질문이 있어요.', '老師，我有問題。'], [], [], ['학생（學生）'], '「님」是尊稱。', '先生＋님'),
    W('먹다', 'meokda', '動詞', '吃', ['밥을 먹어요.', '吃飯。'], ['밥을 먹다', '약을 먹다（吃藥）'], ['드시다（敬語）'], [], '吃藥在韓文也用「먹다」。'),
    W('마시다', 'masida', '動詞', '喝', ['커피를 마셔요.', '喝咖啡。'], ['술을 마시다（喝酒）'], [], [], ''),
    W('가다', 'gada', '動詞', '去', ['집에 가요.', '回家。'], ['〜에 가다'], [], ['오다（來）'], ''),
    W('보다', 'boda', '動詞', '看', ['영화를 봐요.', '看電影。'], ['영화를 보다', '시험을 보다（考試）'], [], [], '「考試」說「시험을 보다」。'),
    W('좋다', 'jota', '形容詞', '好', ['날씨가 좋아요.', '天氣很好。'], ['〜이/가 좋다'], [], ['나쁘다（壞）'], '「喜歡」是「좋아하다」，用「을/를」。'),
    W('오늘', 'oneul', '名詞', '今天', ['오늘 바빠요?', '今天忙嗎？'], [], [], [], ''),
    W('내일', 'naeil', '名詞', '明天', ['내일 봐요.', '明天見。'], [], [], ['어제（昨天）'], '', '來日'),
    W('시간', 'sigan', '名詞', '時間；小時', ['시간이 없어요.', '沒時間。'], ['시간이 있다'], [], [], '', '時間'),
    W('비', 'bi', '名詞', '雨', ['비가 와요.', '下雨了。'], ['비가 오다'], [], [], '下雨用「오다（來）」。'),
    W('책', 'chaek', '名詞', '書', ['책을 읽어요.', '讀書。'], ['책을 읽다'], [], [], '', '冊'),
    W('감사합니다', 'gamsahamnida', '慣用語', '謝謝（正式）', ['도와주셔서 감사합니다.', '謝謝您的幫忙。'], [], ['고마워요（較口語）'], [], '', '感謝'),
    W('미안하다', 'mianhada', '形容詞', '對不起', ['늦어서 미안해요.', '對不起我遲到了。'], [], ['죄송하다（更正式）'], [], ''),
    W('예쁘다', 'yeppeuda', '形容詞', '漂亮', ['꽃이 예뻐요.', '花很漂亮。'], [], ['아름답다（美麗，較書面）'], [], ''),
    W('크다', 'keuda', '形容詞', '大', ['방이 커요.', '房間很大。'], ['키가 크다（個子高）'], [], ['작다（小）'], ''),
    W('작다', 'jakda', '形容詞', '小', ['가방이 작아요.', '包包很小。'], ['키가 작다（個子矮）'], [], ['크다（大）'], ''),
    W('사랑', 'sarang', '名詞', '愛', ['사랑해요.', '我愛你。'], ['사랑하다（愛）'], [], [], '')
  ];

  // ---------- 中文（成語、古詩） ----------
  var ZH_IDIOM = [
    W('畫蛇添足', 'huà shé tiān zú', '成語', '多此一舉，反而壞事', ['報告已經很完整了，再加這段就是畫蛇添足。', ''], [], ['多此一舉'], ['恰到好處'], '出自《戰國策》：比賽畫蛇，先畫好的人替蛇加腳，反而輸了酒。'),
    W('守株待兔', 'shǒu zhū dài tù', '成語', '死守經驗、不知變通，想不勞而獲', ['不努力只等機會，跟守株待兔有什麼兩樣？', ''], [], ['刻舟求劍'], ['隨機應變'], '出自《韓非子》：農夫撿到撞死的兔子後，天天守著樹樁等。'),
    W('亡羊補牢', 'wáng yáng bǔ láo', '成語', '出錯後及時補救，還不算晚', ['這次沒考好，現在亡羊補牢還來得及。', ''], [], [], ['未雨綢繆（事前預防）'], '出自《戰國策》。常和「猶未晚也」連用。'),
    W('對牛彈琴', 'duì niú tán qín', '成語', '對不懂的人講道理，白費力氣', ['跟他講這些就像對牛彈琴。', ''], [], [], [], '多帶嘲諷，用在別人身上要小心。'),
    W('杯弓蛇影', 'bēi gōng shé yǐng', '成語', '疑神疑鬼，自己嚇自己', ['只是風聲，別杯弓蛇影了。', ''], [], ['草木皆兵'], [], '出自《晉書》：把杯中弓的倒影當成蛇。'),
    W('一鳴驚人', 'yī míng jīng rén', '成語', '平時不出名，一做就有驚人表現', ['她第一次參賽就一鳴驚人。', ''], [], [], [], '出自《史記》。'),
    W('半途而廢', 'bàn tú ér fèi', '成語', '做到一半就放棄', ['學語言最怕半途而廢。', ''], [], [], ['持之以恆', '鍥而不捨'], ''),
    W('井底之蛙', 'jǐng dǐ zhī wā', '成語', '見識狹小的人', ['多出去看看，別當井底之蛙。', ''], [], ['坐井觀天'], [], '出自《莊子》。'),
    W('胸有成竹', 'xiōng yǒu chéng zhú', '成語', '事前已有完整打算，很有把握', ['他對明天的面試胸有成竹。', ''], [], ['成竹在胸'], ['手足無措'], '畫竹之前心中已有竹子的樣子。'),
    W('塞翁失馬', 'sài wēng shī mǎ', '成語', '壞事可能變成好事', ['塞翁失馬，焉知非福。', ''], [], [], [], '出自《淮南子》。常接「焉知非福」。'),
    W('自相矛盾', 'zì xiāng máo dùn', '成語', '說法或行為前後抵觸', ['你剛剛說的和現在自相矛盾。', ''], [], ['前後矛盾'], ['自圓其說'], '出自《韓非子》：賣矛又賣盾的人。'),
    W('刻舟求劍', 'kè zhōu qiú jiàn', '成語', '拘泥不知變通', ['情況都變了還用老辦法，就是刻舟求劍。', ''], [], ['守株待兔'], [], '出自《呂氏春秋》。')
  ];
  // 古詩（公版）：w 詩名、r 作者、lines 詩句
  var ZH_POEM = [
    { w: '靜夜思', r: '李白', p: '五言絕句', m: '思鄉', lines: ['床前明月光', '疑是地上霜', '舉頭望明月', '低頭思故鄉'], col: [], syn: [], ant: [], note: '「床」有一說指井欄。', ety: '' },
    { w: '春曉', r: '孟浩然', p: '五言絕句', m: '惜春', lines: ['春眠不覺曉', '處處聞啼鳥', '夜來風雨聲', '花落知多少'], col: [], syn: [], ant: [], note: '', ety: '' },
    { w: '登鸛雀樓', r: '王之渙', p: '五言絕句', m: '登高望遠', lines: ['白日依山盡', '黃河入海流', '欲窮千里目', '更上一層樓'], col: [], syn: [], ant: [], note: '', ety: '' },
    { w: '相思', r: '王維', p: '五言絕句', m: '相思', lines: ['紅豆生南國', '春來發幾枝', '願君多采擷', '此物最相思'], col: [], syn: [], ant: [], note: '', ety: '' },
    { w: '江雪', r: '柳宗元', p: '五言絕句', m: '孤高', lines: ['千山鳥飛絕', '萬徑人蹤滅', '孤舟蓑笠翁', '獨釣寒江雪'], col: [], syn: [], ant: [], note: '', ety: '' }
  ];
  ZH_POEM.forEach(function (p) { p.ex = [p.lines.join('，') + '。', '']; });

  // ---------- 廣東話 ----------
  var YUE_1 = [
    W('唔該', 'm4 goi1', '慣用語', '謝謝（請人幫忙時）；麻煩你', ['唔該借借。', '麻煩借過。'], ['唔該晒（非常感謝）'], [], [], '收到禮物、別人稱讚時用「多謝」，請人做事用「唔該」。'),
    W('多謝', 'do1 ze6', '慣用語', '謝謝（收到禮物、稱讚）', ['多謝你嘅禮物。', '謝謝你的禮物。'], ['多謝晒'], [], [], '和「唔該」分工不同。'),
    W('食飯', 'sik6 faan6', '動詞短語', '吃飯', ['一齊去食飯啊。', '一起去吃飯吧。'], ['食咗飯未呀（吃飯了沒）'], [], [], ''),
    W('靚', 'leng3', '形容詞', '漂亮、好看', ['你今日好靚。', '你今天好漂亮。'], ['靚仔（帥哥）', '靚女（美女）'], [], ['醜樣'], ''),
    W('傾偈', 'king1 gai2', '動詞', '聊天', ['我哋傾吓偈。', '我們聊聊天。'], [], ['吹水（閒聊）'], [], ''),
    W('返工', 'faan1 gung1', '動詞', '上班', ['聽日要返工。', '明天要上班。'], ['放工（下班）'], [], ['放工'], ''),
    W('搭車', 'daap3 ce1', '動詞', '坐車', ['我搭地鐵返屋企。', '我搭地鐵回家。'], ['搭巴士', '搭的士'], [], [], ''),
    W('好攰', 'hou2 gui6', '形容詞', '好累', ['今日好攰呀。', '今天好累。'], [], [], [], ''),
    W('乜嘢', 'mat1 je5', '疑問詞', '什麼', ['你講乜嘢呀？', '你在說什麼？'], [], ['咩（口語簡化）'], [], ''),
    W('點解', 'dim2 gaai2', '疑問詞', '為什麼', ['點解你唔嚟？', '你為什麼不來？'], [], [], [], ''),
    W('而家', 'ji4 gaa1', '名詞', '現在', ['我而家出門。', '我現在出門。'], [], [], [], ''),
    W('鍾意', 'zung1 ji3', '動詞', '喜歡', ['我好鍾意你。', '我好喜歡你。'], [], [], ['唔鍾意'], '')
  ];
  // ---------- 法文、德文、西班牙文 A1 ----------
  var FR_A1 = [
    W('bonjour', '/bɔ̃.ʒuʁ/', 'interj.', '你好（白天）', ['Bonjour, madame !', '您好，女士！'], ['dire bonjour'], ['salut（較隨意）'], ['au revoir'], '晚上說 bonsoir。'),
    W('merci', '/mɛʁ.si/', 'interj.', '謝謝', ['Merci beaucoup !', '非常感謝！'], ['merci pour…'], [], [], '回答「不客氣」：de rien。'),
    W('la maison', '/mɛ.zɔ̃/', 'n.f.', '房子、家', ['Je rentre à la maison.', '我回家。'], ['à la maison（在家）'], ['le logement'], [], '陰性名詞。'),
    W('manger', '/mɑ̃.ʒe/', 'v.', '吃', ['On mange ensemble ?', '一起吃嗎？'], ['manger au restaurant'], [], [], 'nous mangeons（保留 e 讓 g 讀軟音）。'),
    W('boire', '/bwaʁ/', 'v.', '喝', ['Je bois du café.', '我喝咖啡。'], ['boire un verre（喝一杯）'], [], [], '不規則變化：je bois, nous buvons。'),
    W('l’ami', '/a.mi/', 'n.m.', '朋友（男）', ['C’est mon ami.', '這是我的朋友。'], ['l’amie（女性朋友）'], ['le copain'], [], ''),
    W('le livre', '/livʁ/', 'n.m.', '書', ['Je lis un livre.', '我在讀一本書。'], [], [], [], 'la livre（陰性）是「磅」。'),
    W('aujourd’hui', '/o.ʒuʁ.dɥi/', 'adv.', '今天', ['Il fait beau aujourd’hui.', '今天天氣好。'], [], [], [], ''),
    W('demain', '/də.mɛ̃/', 'adv.', '明天', ['À demain !', '明天見！'], [], [], ['hier（昨天）'], ''),
    W('la pluie', '/plɥi/', 'n.f.', '雨', ['Sous la pluie.', '在雨中。'], ['il pleut（下雨）'], [], [], ''),
    W('aimer', '/e.me/', 'v.', '愛；喜歡', ['J’aime la musique.', '我喜歡音樂。'], ['aimer bien（還滿喜歡）'], ['adorer'], ['détester'], '對人說 je t’aime 是「我愛你」，j’aime bien 只是「還喜歡」。'),
    W('l’école', '/e.kɔl/', 'n.f.', '學校', ['Les enfants vont à l’école.', '孩子們去上學。'], [], [], [], '')
  ];
  var DE_A1 = [
    W('Hallo', '/haˈloː/', 'Interj.', '哈囉', ['Hallo, wie geht’s?', '哈囉，你好嗎？'], [], ['Guten Tag（較正式）'], ['Tschüss'], ''),
    W('danke', '/ˈdaŋkə/', 'Interj.', '謝謝', ['Danke schön!', '非常謝謝！'], ['vielen Dank'], [], [], '回答：Bitte (schön)。'),
    W('das Haus', '/haʊ̯s/', 'n.', '房子', ['Das Haus ist groß.', '房子很大。'], ['nach Hause（回家）', 'zu Hause（在家）'], [], [], '複數 die Häuser。'),
    W('essen', '/ˈɛsn̩/', 'V.', '吃', ['Wir essen um sieben.', '我們七點吃飯。'], [], [], [], 'du isst, er isst（e→i）。'),
    W('trinken', '/ˈtʁɪŋkn̩/', 'V.', '喝', ['Ich trinke Wasser.', '我喝水。'], [], [], [], ''),
    W('der Freund', '/fʁɔɪ̯nt/', 'm.', '朋友；男朋友', ['Das ist mein Freund.', '這是我的（男）朋友。'], ['die Freundin'], [], [], '「mein Freund」常被理解成男朋友，一般朋友可說 ein Freund von mir。'),
    W('das Buch', '/buːx/', 'n.', '書', ['Ich lese ein Buch.', '我在讀書。'], [], [], [], '複數 die Bücher。'),
    W('heute', '/ˈhɔɪ̯tə/', 'Adv.', '今天', ['Heute ist Montag.', '今天星期一。'], [], [], [], ''),
    W('morgen', '/ˈmɔʁɡn̩/', 'Adv.', '明天', ['Bis morgen!', '明天見！'], [], [], ['gestern（昨天）'], '大寫 der Morgen 是「早上」。'),
    W('der Regen', '/ˈʁeːɡn̩/', 'm.', '雨', ['Es gibt viel Regen.', '雨很多。'], ['es regnet（下雨）'], [], [], ''),
    W('lieben', '/ˈliːbn̩/', 'V.', '愛', ['Ich liebe dich.', '我愛你。'], [], ['mögen（喜歡）'], ['hassen'], '一般「喜歡」用 mögen 或 gern + 動詞。'),
    W('die Schule', '/ˈʃuːlə/', 'f.', '學校', ['Ich gehe zur Schule.', '我去上學。'], ['zur Schule gehen'], [], [], '')
  ];
  var ES_A1 = [
    W('hola', '/ˈo.la/', 'interj.', '你好', ['¡Hola! ¿Qué tal?', '你好！最近怎樣？'], [], [], ['adiós'], 'h 不發音。'),
    W('gracias', '/ˈɡɾa.sjas/', 'interj.', '謝謝', ['Muchas gracias.', '非常感謝。'], [], [], [], '回答：de nada。'),
    W('la casa', '/ˈka.sa/', 'n.f.', '房子、家', ['Estoy en casa.', '我在家。'], ['en casa（在家）'], ['el hogar'], [], ''),
    W('comer', '/koˈmeɾ/', 'v.', '吃', ['¿Comemos juntos?', '一起吃嗎？'], [], [], [], '在西班牙也指「吃午餐」。'),
    W('beber', '/beˈβeɾ/', 'v.', '喝', ['Bebo agua.', '我喝水。'], [], ['tomar（拉美常用）'], [], ''),
    W('el amigo', '/aˈmi.ɣo/', 'n.m.', '朋友', ['Es mi amigo.', '他是我的朋友。'], ['la amiga'], [], [], ''),
    W('el libro', '/ˈli.βɾo/', 'n.m.', '書', ['Leo un libro.', '我在讀書。'], [], [], [], 'la librería 是「書店」，不是圖書館（la biblioteca）。'),
    W('hoy', '/oi/', 'adv.', '今天', ['Hoy hace sol.', '今天出太陽。'], [], [], [], ''),
    W('mañana', '/maˈɲa.na/', 'adv. / n.f.', '明天；早上', ['Hasta mañana.', '明天見。'], ['por la mañana（早上）'], [], ['ayer（昨天）'], ''),
    W('la lluvia', '/ˈʎu.βja/', 'n.f.', '雨', ['Me gusta la lluvia.', '我喜歡雨。'], ['llueve（下雨）'], [], [], ''),
    W('querer', '/keˈɾeɾ/', 'v.', '想要；愛', ['Te quiero.', '我愛你。'], [], ['amar（更強烈）'], [], 'te quiero 是日常的「我愛你」；te amo 更深。'),
    W('la escuela', '/esˈkwe.la/', 'n.f.', '學校', ['Voy a la escuela.', '我去上學。'], [], ['el colegio'], [], '')
  ];

  // ---------- 語言 ----------
  // tts：瀏覽器朗讀用的語言碼；levels：AI 出新單字時可選的等級
  var LANGS = [
    { id: 'ja', n: '日文', en: 'Japanese', flag: '日', tts: 'ja-JP', hue: 350, levels: ['N5', 'N4', 'N3', 'N2', 'N1', '敬語', '會話'],
      units: [{ id: 'ja-hira', n: '平假名', items: kana(HIRA, '平假名'), kana: true }, { id: 'ja-kata', n: '片假名', items: kana(KATA, '片假名'), kana: true }, { id: 'ja-n5', n: 'N5 生活單字', items: JA_N5 }, { id: 'ja-n4', n: 'N4 單字', items: JA_N4 }] },
    { id: 'en', n: '英文', en: 'English', flag: 'EN', tts: 'en-US', hue: 215, levels: ['基礎', '生活', 'TOEIC', 'IELTS', 'TOEFL'],
      units: [{ id: 'en-life', n: '生活英文', items: EN_BASIC }, { id: 'en-toeic', n: 'TOEIC 職場', items: EN_TOEIC }] },
    { id: 'ko', n: '韓文', en: 'Korean', flag: '한', tts: 'ko-KR', hue: 200, levels: ['TOPIK 1', 'TOPIK 2', 'TOPIK 3', 'TOPIK 4', 'TOPIK 5', 'TOPIK 6', '日常會話'],
      units: [{ id: 'ko-c', n: '子音', items: jamo(HG_C, '子音'), kana: true }, { id: 'ko-v', n: '母音', items: jamo(HG_V, '母音'), kana: true }, { id: 'ko-1', n: 'TOPIK 1 單字', items: KO_1 }] },
    { id: 'zh', n: '中文', en: 'Chinese', flag: '中', tts: 'zh-TW', hue: 15, levels: ['成語', '古詩', '古文', '課文'],
      units: [{ id: 'zh-idiom', n: '成語故事', items: ZH_IDIOM }, { id: 'zh-poem', n: '唐詩', items: ZH_POEM, poem: true }] },
    { id: 'yue', n: '廣東話', en: 'Cantonese', flag: '粵', tts: 'zh-HK', hue: 30, levels: ['粵拼', '口語', '生活會話'],
      units: [{ id: 'yue-1', n: '生活口語', items: YUE_1 }] },
    { id: 'fr', n: '法文', en: 'French', flag: 'FR', tts: 'fr-FR', hue: 230, levels: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], units: [{ id: 'fr-a1', n: 'A1 入門', items: FR_A1 }] },
    { id: 'de', n: '德文', en: 'German', flag: 'DE', tts: 'de-DE', hue: 45, levels: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], units: [{ id: 'de-a1', n: 'A1 入門', items: DE_A1 }] },
    { id: 'es', n: '西班牙文', en: 'Spanish', flag: 'ES', tts: 'es-ES', hue: 5, levels: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], units: [{ id: 'es-a1', n: 'A1 入門', items: ES_A1 }] }
  ];
  // 每個單字的 id：單元 id ＋ 序號（教材改字也不會讓進度對錯字）
  LANGS.forEach(function (L) { L.units.forEach(function (u) { u.items.forEach(function (it, i) { it.id = u.id + ':' + i; it.u = u.id; }); }); });

  // ---------- 教室（2D） ----------
  // bg：牆面、win：窗外、desk：桌面、light：光、fx：雨／星／雪／葉／列車燈
  var SCENES = [
    { id: 'study', n: '私人書房', bg: '#3A2B22', win: 'linear-gradient(180deg,#F5C98A,#E58F65)', desk: '#5A3E2B', light: 'rgba(255,200,130,.35)', fx: '', dark: true },
    { id: 'class', n: '學校教室', bg: '#DCE6DA', win: 'linear-gradient(180deg,#A9D3F5,#E7F3FB)', desk: '#B98A5A', light: 'rgba(255,250,230,.45)', fx: 'leaf', dark: false },
    { id: 'library', n: '圖書館', bg: '#2C2419', win: 'linear-gradient(180deg,#5C4A33,#2C2419)', desk: '#6E4F31', light: 'rgba(255,214,150,.28)', fx: 'books', dark: true },
    { id: 'cafe', n: '咖啡廳', bg: '#4A3428', win: 'linear-gradient(180deg,#FFD9A8,#F0A878)', desk: '#2F2119', light: 'rgba(255,190,120,.3)', fx: '', dark: true },
    { id: 'desk', n: '自習室', bg: '#E8ECF2', win: 'linear-gradient(180deg,#C9D9EE,#EEF3FA)', desk: '#D8CBB6', light: 'rgba(255,255,255,.5)', fx: '', dark: false },
    { id: 'rain', n: '雨天房間', bg: '#26303F', win: 'linear-gradient(180deg,#4B5B72,#2B3646)', desk: '#3B3027', light: 'rgba(160,190,230,.22)', fx: 'rain', dark: true },
    { id: 'sea', n: '海邊教室', bg: '#EAF4F4', win: 'linear-gradient(180deg,#8FD3F0 0%,#BFE8F5 55%,#3E9CC4 56%,#69BCD8 100%)', desk: '#E2CDA6', light: 'rgba(255,255,240,.5)', fx: '', dark: false },
    { id: 'stars', n: '星空天文台', bg: '#0D1230', win: 'radial-gradient(120% 90% at 50% 0%,#2B3A7A,#0B0F2A 70%)', desk: '#232A52', light: 'rgba(150,170,255,.25)', fx: 'stars', dark: true },
    { id: 'garden', n: '日式庭院', bg: '#E9E1CF', win: 'linear-gradient(180deg,#BFDDB4,#7FAF7A)', desk: '#8C6A45', light: 'rgba(255,245,210,.4)', fx: 'petal', dark: false },
    { id: 'forest', n: '森林小屋', bg: '#33291E', win: 'linear-gradient(180deg,#6FA36A,#2F5A39)', desk: '#5A4128', light: 'rgba(255,220,150,.3)', fx: 'leaf', dark: true },
    { id: 'academy', n: '歐式學院', bg: '#3B2430', win: 'linear-gradient(180deg,#C7B48E,#7A6447)', desk: '#4D2E1E', light: 'rgba(255,215,160,.3)', fx: '', dark: true },
    { id: 'train', n: '夜間列車', bg: '#1C1A2A', win: 'linear-gradient(180deg,#141A3A,#2A2050)', desk: '#3A2D3E', light: 'rgba(255,200,140,.25)', fx: 'train', dark: true }
  ];

  // ---------- 課堂長度 ----------
  // n：新單字數、rv：複習數（實際以到期的為準）、free：沒買斷也能上
  var LESSONS = [
    { id: 'q5', n: '快速複習', min: 5, nw: 0, rv: 8, free: true },
    { id: 'm10', n: '單字小課堂', min: 10, nw: 4, rv: 4, free: true },
    { id: 'd15', n: '日常學習', min: 15, nw: 6, rv: 6 },
    { id: 'f30', n: '完整教學', min: 30, nw: 10, rv: 10 },
    { id: 'g45', n: '深度文法課', min: 45, nw: 12, rv: 12, grammar: true },
    { id: 'p60', n: '私人長課堂', min: 60, nw: 16, rv: 16, grammar: true },
    { id: 'x90', n: '考前特訓', min: 90, nw: 20, rv: 30, grammar: true },
    { id: 'custom', n: '自訂課程', min: 0, nw: 0, rv: 0 }
  ];

  // ---------- 遊戲 ----------
  var GAMES = [
    { id: 'flip', n: '翻牌記憶', d: '翻開兩張，單字和意思配成一對', free: true },
    { id: 'match', n: '單字連連看', d: '把單字和正確的意思連起來', free: true },
    { id: 'spell', n: '拼字積木', d: '照意思，把字母或假名排回單字' },
    { id: 'bubble', n: '單字泡泡', d: '點破寫著正確答案的泡泡' },
    { id: 'listen', n: '聽音選詞', d: '聽老師唸，選出聽到的單字' },
    { id: 'dictate', n: '聽寫教室', d: '聽老師唸，把單字寫出來' },
    { id: 'poem', n: '古詩默寫', d: '補上詩句缺的字（中文）' }
  ];

  root.AcademyData = { PRICE: PRICE, LANGS: LANGS, SCENES: SCENES, LESSONS: LESSONS, GAMES: GAMES };
})(window);
