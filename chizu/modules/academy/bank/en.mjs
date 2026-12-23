// 芝芝自編的英文題目，不是任何檢定的官方考題。程度用歐洲共同架構（A2～C1）標示。寫法見 ja.mjs 開頭；寫作的 min 是字數（以英文單字計）。
export default {
  A2: {
    grammar: [
      ['She ( ) to work by bus every day.', ['goes', 'go', 'going', 'gone'], 'every day 是習慣，用現在簡單式；主詞是 she，go 要變成 goes。', '她每天搭公車上班。'],
      ['I ( ) my keys. Can you help me find them?', ['have lost', 'lose', 'am losing', 'will lose'], '過去弄丟、現在還沒找到，用現在完成式。', '我的鑰匙不見了，可以幫我找嗎？'],
      ['There isn’t ( ) milk in the fridge.', ['any', 'some', 'many', 'a'], '否定句用 any；milk 不可數，不能用 many 或 a。', '冰箱裡沒有牛奶了。'],
      ['This bag is ( ) than that one.', ['cheaper', 'more cheap', 'cheapest', 'cheap'], '短的形容詞，比較級直接加 -er。', '這個包包比那個便宜。'],
      ['We met ( ) Monday morning.', ['on', 'in', 'at', 'to'], '有星期幾就用 on；只說早上才是 in the morning。', '我們星期一早上見了面。'],
      ['He was cooking when the phone ( ).', ['rang', 'rings', 'ring', 'has rung'], '正在做一件事（過去進行）時，突然發生另一件（過去簡單）。', '電話響的時候，他正在煮飯。'],
      ['You ( ) wear a helmet. It’s the law.', ['must', 'can', 'might', 'would'], '法律規定的義務用 must。', '你必須戴安全帽，這是法律。'],
      ['I enjoy ( ) in the sea.', ['swimming', 'to swim', 'swim', 'swam'], 'enjoy 後面接 V-ing。', '我喜歡在海裡游泳。'],
      ['If it rains tomorrow, we ( ) at home.', ['will stay', 'stayed', 'would stay', 'are stay'], '可能發生的未來：if 後面用現在式，主要子句用 will。', '明天如果下雨，我們就待在家。'],
      ['The man ( ) lives next door is a doctor.', ['who', 'which', 'where', 'whose'], '關係代名詞指人、當主詞，用 who。', '住在隔壁的那個人是醫生。']
    ],
    vocab: [
      ['Could I ( ) your pen for a minute?', ['borrow', 'lend', 'rent', 'return'], 'borrow 是跟別人借，lend 是借給別人。', '我可以借一下你的筆嗎？'],
      ['The train was ten minutes ( ), so I missed my flight.', ['late', 'early', 'slow', 'behind'], 'late 是誤點。', '火車晚了十分鐘，所以我沒趕上飛機。'],
      ['Please ( ) off the lights before you leave.', ['turn', 'close', 'make', 'open'], '關燈、關電器用 turn off；close 用在門窗。', '離開前請關燈。'],
      ['I’m ( ). Is there anything to eat?', ['hungry', 'thirsty', 'tired', 'angry'], 'hungry 是餓；thirsty 是渴。', '我餓了，有東西吃嗎？'],
      ['She works in a hospital. She is a ( ).', ['nurse', 'waiter', 'pilot', 'farmer'], 'nurse 是護理師。', '她在醫院工作，是護理師。'],
      ['The opposite of “heavy” is ( ).', ['light', 'thin', 'small', 'low'], 'heavy（重）的相反是 light（輕）。', '「heavy」的相反詞是？'],
      ['I need to ( ) a decision by Friday.', ['make', 'do', 'have', 'put'], '做決定固定說 make a decision。', '我星期五前要做決定。'],
      ['The soup is too ( ). Can I have some water?', ['salty', 'empty', 'quiet', 'narrow'], '湯太鹹，所以想喝水。', '湯太鹹了，可以給我水嗎？'],
      ['We stayed in a small ( ) near the beach.', ['hotel', 'receipt', 'menu', 'passenger'], 'stay in a hotel：住飯店。', '我們住在海邊的一間小飯店。'],
      ['Take an umbrella. It’s going to ( ).', ['rain', 'shine', 'dry', 'bloom'], '帶傘是因為要下雨。', '帶把傘，快下雨了。']
    ],
    reading: [
      { t: 'A note from Mia', ps: 'Hi Ben,\n\nThanks for looking after my cat this weekend! Her food is in the blue box next to the fridge. Please give her one cup in the morning and one cup at night. She doesn’t like milk, so just give her fresh water. She usually sleeps on my bed, but please keep the kitchen window closed because she likes to climb out.\n\nI’ll be back on Sunday evening at about seven. There’s some pasta in the fridge for you. Help yourself!\n\nMia',
        pz: '嗨 Ben：謝謝你這個週末幫我照顧貓！牠的飼料在冰箱旁邊的藍色盒子裡，早上給一杯，晚上給一杯。牠不喜歡牛奶，給新鮮的水就好。牠通常睡在我床上，但請把廚房的窗戶關著，因為牠喜歡爬出去。我星期天晚上七點左右回來。冰箱裡有義大利麵給你，請自己拿。Mia',
        q: [['How much food does the cat need each day?', ['Two cups', 'One cup', 'Three cups', 'Half a cup'], 'one cup in the morning and one cup at night，一天兩杯。'],
          ['Why should the kitchen window be closed?', ['The cat may climb out', 'It is cold at night', 'It may rain', 'The cat sleeps there'], 'because she likes to climb out。'],
          ['Who is the pasta for?', ['Ben', 'The cat', 'Mia', 'Mia’s friends'], 'There’s some pasta in the fridge for you，這封信是寫給 Ben 的。']] },
      { t: 'City Pool', ps: 'CITY POOL\nOpen: Monday–Friday 6 a.m. – 9 p.m. / Saturday and Sunday 8 a.m. – 6 p.m.\nPrices: Adults $5, Children (under 12) $3, Under 3 free\nSwimming lessons: Saturday mornings. Please book online at least two days before.\nPlease note: Everyone must wear a swimming cap. You can buy one at the front desk for $4.',
        pz: '市立游泳池。開放：週一到週五早上六點到晚上九點，週六、週日早上八點到傍晚六點。票價：大人 5 元，12 歲以下兒童 3 元，3 歲以下免費。游泳課：星期六早上，請至少兩天前上網預約。注意：每個人都必須戴泳帽，櫃台有賣，一頂 4 元。',
        q: [['How much do one adult and one eight-year-old child pay to get in?', ['$8', '$5', '$10', '$6'], '大人 5 元加兒童 3 元，一共 8 元。'],
          ['You want a lesson on Saturday. When is the latest you can book?', ['Thursday', 'Friday', 'Saturday morning', 'Sunday'], 'at least two days before，最晚星期四。'],
          ['What can you do if you forget your swimming cap?', ['Buy one at the front desk', 'Swim without one', 'Borrow one for free', 'Swim only in the evening'], 'You can buy one at the front desk for $4。']] }
    ],
    listening: [
      { say: [['Woman', 'Excuse me, does this bus go to the museum?'], ['Man', 'No, you need the number twelve. It stops across the street.']], pz: '女：請問這班公車到博物館嗎？ 男：不到，你要搭 12 號，站牌在對面。',
        q: ['What should the woman do?', ['Take bus number 12', 'Get on this bus', 'Walk to the museum', 'Wait at this stop'], 'you need the number twelve，而且要到對面搭。'] },
      { say: [['Man', 'I’d like a chicken sandwich and a small coffee, please.'], ['Woman', 'That’s seven fifty. Would you like anything else?'], ['Man', 'Actually, make that a large coffee.']], pz: '男：我要一個雞肉三明治和一杯小杯咖啡。 女：七塊五。還要別的嗎？ 男：咖啡改成大杯好了。',
        q: ['What does the man change?', ['The size of his coffee', 'The kind of sandwich', 'The way he pays', 'The number of sandwiches'], 'make that a large coffee：把咖啡改成大杯。'] },
      { say: [['Woman', 'Are you coming to the party on Friday?'], ['Man', 'I can’t. I have to work late. But I’m free on Saturday if you want to have lunch.']], pz: '女：星期五的派對你來嗎？ 男：不行，我要加班。不過星期六有空，要不要一起吃午餐？',
        q: ['When can they meet?', ['On Saturday', 'On Friday', 'On Sunday', 'After the party'], '星期五要加班，I’m free on Saturday。'] },
      { say: [['Teacher', 'Please open your books to page forty. We’ll do exercise two together, and you can finish exercise three at home.']], pz: '老師：請翻到第四十頁。練習二我們一起做，練習三回家完成。',
        q: ['What is the homework?', ['Exercise three', 'Exercise two', 'Page fourteen', 'There is no homework'], 'you can finish exercise three at home：練習三是作業。'] }
    ],
    writing: [
      { ask: 'Write a short message to invite a friend to dinner.', zh: '寫訊息約朋友吃晚餐。', points: ['什麼時候', '在哪裡', '吃什麼', '請對方回覆'], min: 40, sample: 'Hi Anna, are you free this Saturday evening? I’m going to cook dinner at my place and I’d love you to come. I’m making fish tacos and a salad. We can start at about seven. My brother will be there too, so you can finally meet him. Let me know if there is anything you don’t eat. See you soon! Leo' },
      { ask: 'Describe your favourite place in your town.', zh: '介紹你住的地方，你最喜歡的一個地點。', points: ['在哪裡', '長什麼樣子', '在那裡做什麼', '為什麼喜歡'], min: 50, sample: 'My favourite place is a small park near the river. It has tall trees and a few old benches. In the morning, many older people exercise there, and in the evening, families come to walk their dogs. I usually go on Sundays with a book and a cup of tea. It is quiet, but I never feel alone. When I have a bad week, an hour in that park always helps.' }
    ],
    speaking: [
      ['Could you say that again, please?', '可以請你再說一次嗎？'],
      ['I’d like to book a table for two.', '我想訂兩個人的位子。'],
      ['How long does it take to get there?', '到那裡要多久？'],
      ['I’ve never been to London before.', '我以前沒去過倫敦。'],
      ['What time does the last train leave?', '末班車幾點開？']
    ]
  },
  B1: {
    grammar: [
      ['I’ve lived here ( ) 2019.', ['since', 'for', 'during', 'by'], 'since 接起點，for 接一段時間。', '我從 2019 年就住在這裡。'],
      ['The bridge ( ) in 1998.', ['was built', 'built', 'has been built', 'is built'], '橋是被蓋的，用被動；有過去時間 1998，用過去簡單式。', '這座橋建於 1998 年。'],
      ['If I ( ) more time, I would learn the piano.', ['had', 'have', 'will have', 'would have'], '和現在的事實相反：if 後面用過去式，主要子句用 would。', '如果我有更多時間，就會學鋼琴。'],
      ['She asked me where ( ).', ['I lived', 'did I live', 'do I live', 'lived I'], '間接問句用直述句的語序：主詞在動詞前。', '她問我住在哪裡。'],
      ['I’m not used to ( ) up so early.', ['getting', 'get', 'got', 'have got'], 'be used to 的 to 是介系詞，後面接 V-ing。', '我不習慣這麼早起。'],
      ['He ( ) smoke, but he gave up last year.', ['used to', 'was used to', 'use to', 'is used to'], 'used to＋原形：以前常做，現在不做了。', '他以前抽菸，去年戒了。'],
      ['The film was ( ) boring that we left early.', ['so', 'such', 'too', 'very'], 'so＋形容詞＋that：太…以至於。such 後面要接名詞。', '電影太無聊，我們提早離開了。'],
      ['You ( ) have told me! I was waiting for an hour.', ['should', 'must', 'can', 'will'], 'should have＋過去分詞：早該做卻沒做。', '你早該告訴我的！我等了一個小時。'],
      ['I look forward to ( ) from you.', ['hearing', 'hear', 'heard', 'have heard'], 'look forward to 的 to 是介系詞，後面接 V-ing。', '期待收到你的消息。'],
      ['( ) it was raining, we went for a walk.', ['Although', 'Despite', 'However', 'In spite of'], 'although 接句子；despite 和 in spite of 只能接名詞或 V-ing。', '雖然下著雨，我們還是去散步。']
    ],
    vocab: [
      ['I’m trying to ( ) weight before summer.', ['lose', 'miss', 'fail', 'waste'], '減重固定說 lose weight。', '我想在夏天前減重。'],
      ['We ran ( ) of milk, so I went to the shop.', ['out', 'off', 'over', 'away'], 'run out of：用完。', '牛奶喝完了，所以我去了店裡。'],
      ['The meeting has been put ( ) until next week.', ['off', 'on', 'up', 'out'], 'put off：延後。', '會議延到下星期。'],
      ['She’s very ( ); she always tells the truth.', ['honest', 'generous', 'shy', 'patient'], '總是說實話，所以是誠實。', '她很誠實，總是說實話。'],
      ['There’s a 20% ( ) on all shoes today.', ['discount', 'receipt', 'refund', 'bill'], 'discount 折扣；receipt 收據、refund 退款、bill 帳單。', '今天所有鞋子打八折。'],
      ['He ( ) me of my grandfather. They have the same smile.', ['reminds', 'remembers', 'recognises', 'repeats'], 'remind A of B：讓 A 想起 B。remember 是自己記得。', '他讓我想起祖父，他們笑起來一樣。'],
      ['I can’t ( ) the difference between the two photos.', ['tell', 'say', 'speak', 'talk'], 'tell the difference：分辨。', '我分不出這兩張照片的差別。'],
      ['The doctor gave me a ( ) for some medicine.', ['prescription', 'recipe', 'subscription', 'description'], 'prescription 是處方；recipe 是食譜。', '醫生開了藥的處方給我。'],
      ['“Exhausted” is closest in meaning to ( ).', ['very tired', 'very angry', 'very surprised', 'very hungry'], 'exhausted：累壞了。', '和「exhausted」意思最接近的是？'],
      ['Could you ( ) me a favour?', ['do', 'make', 'give', 'take'], 'do someone a favour：幫某人一個忙。', '可以幫我一個忙嗎？']
    ],
    reading: [
      { t: 'Learning to say no', ps: 'For years I said yes to everything. If a colleague asked for help, I stayed late. If a friend wanted to talk, I answered the phone in the middle of dinner. I thought this made me a kind person. In fact, it made me a tired one. Last spring I forgot my own sister’s birthday because I was too busy helping other people. That was the moment I decided to change.\n\nNow, when someone asks me for something, I say, “Let me check and get back to you.” Those few seconds give me time to ask myself whether I really want to do it. To my surprise, nobody has been angry. A few people have even told me that they trust my “yes” more, because they know I mean it.',
        pz: '多年來我什麼都答應。同事要幫忙，我就留晚；朋友想聊，我吃飯吃到一半也接電話。我以為這樣是善良，其實只是讓自己很累。去年春天，我忙著幫別人，竟忘了自己姊妹的生日。那一刻我決定改變。\n\n現在有人拜託我，我會說：「我看一下再回你。」這幾秒讓我有時間問自己是不是真的想做。意外的是沒有人生氣，有幾個人甚至說更相信我的「好」，因為知道我是認真的。',
        q: [['What made the writer decide to change?', ['Forgetting a sister’s birthday', 'Losing a job', 'Arguing with a colleague', 'Advice from a doctor'], 'That was the moment 指的是前一句：忘了姊妹的生日。'],
          ['Why does the writer say “Let me check and get back to you”?', ['To have time to think about it', 'To make the other person forget', 'To look busy', 'To ask a friend for advice'], 'Those few seconds give me time to ask myself whether I really want to do it。'],
          ['How have people reacted?', ['Some trust the writer more', 'Most have been angry', 'They have stopped asking', 'They say no more often too'], 'they trust my “yes” more。']] },
      { t: 'The repair café', ps: 'On the first Saturday of every month, the library in our town turns into a repair café. People bring broken lamps, torn jackets and radios that have not worked since the 1990s. Volunteers sit with them and try to fix things together. Nothing is charged, although there is a box for donations.\n\nThe rule is that you cannot just leave your things and come back later. You have to stay and help. “We don’t want to be a free repair shop,” says Nadia, who started the project. “We want people to go home thinking, I could do that myself next time.” About two thirds of the items leave the room working again. The rest are taken apart so that the parts can be used by someone else.',
        pz: '每個月的第一個星期六，我們鎮上的圖書館會變成「修理咖啡館」。大家帶來壞掉的檯燈、破掉的外套，還有從九〇年代起就不會響的收音機，志工陪著一起試著修。不收費，但有一個捐款箱。\n\n規定是不能把東西放著就走、晚點再來拿，你必須留下來幫忙。發起人 Nadia 說：「我們不想當免費維修店，希望大家回家時想著：下次我自己也做得到。」大約三分之二的東西離開時又能用了，剩下的會拆開，零件給別人用。',
        q: [['What do you have to do at the repair café?', ['Stay and help with the repair', 'Pay for the parts', 'Bring your own tools', 'Book a month before'], 'You have to stay and help。'],
          ['What is Nadia’s main aim?', ['To help people learn to fix things', 'To make money for the library', 'To sell old radios', 'To find jobs for volunteers'], 'We want people to go home thinking, I could do that myself next time。'],
          ['What happens to things that can’t be fixed?', ['Their parts are used again', 'They are thrown away', 'They are sold cheaply', 'They are sent back to the shop'], 'taken apart so that the parts can be used by someone else。']] }
    ],
    listening: [
      { say: [['Woman', 'How was the hotel?'], ['Man', 'The room was lovely, but the walls were so thin that I could hear the neighbours’ television all night.']], pz: '女：飯店怎麼樣？ 男：房間很棒，但牆壁很薄，整晚都聽到隔壁的電視聲。',
        q: ['What was the problem with the hotel?', ['It was noisy', 'It was dirty', 'It was too small', 'It was expensive'], '牆薄到整晚聽得到隔壁的電視，問題是吵。'] },
      { say: [['Man', 'I’m calling about the flat. Is it still available?'], ['Woman', 'It is, but two other people are coming to see it this afternoon. If you’re serious, I’d come before lunch.']], pz: '男：我想問那間公寓，還在嗎？ 女：還在，但今天下午有兩個人要來看。你如果真的有興趣，我會建議中午前來。',
        q: ['What does the woman suggest?', ['Visiting the flat this morning', 'Coming tomorrow', 'Calling the other people', 'Looking at a different flat'], 'I’d come before lunch：建議中午前來看。'] },
      { say: [['Announcement', 'Passengers for flight 482 to Dublin, please note that your gate has changed from sixteen to twenty-three. Boarding begins at ten past five as planned.']], pz: '廣播：前往都柏林的 482 班機旅客請注意，登機門由 16 號改為 23 號。登機時間照原定的五點十分。',
        q: ['What has changed?', ['The gate', 'The boarding time', 'The destination', 'The flight number'], '登機門從 16 改到 23；登機時間 as planned，沒有變。'] },
      { say: [['Woman', 'You’ve been at that computer all day. Did you finish the report?'], ['Man', 'I finished it this morning. I’ve been trying to get the printer to work ever since.']], pz: '女：你整天都在電腦前，報告寫完了嗎？ 男：早上就寫完了，之後一直在想辦法讓印表機動起來。',
        q: ['What is the man doing now?', ['Trying to make the printer work', 'Writing the report', 'Buying a computer', 'Reading the news'], '報告早上就完成了，之後一直在弄印表機。'] }
    ],
    writing: [
      { ask: 'Write an email to a hotel. You left something in your room.', zh: '你把東西忘在飯店房間，寫信去問。', points: ['住宿日期與房號', '忘了什麼、放在哪裡', '希望怎麼處理', '禮貌的結尾'], min: 80, sample: 'Dear Sir or Madam,\n\nI stayed at your hotel from 3 to 5 May in room 412. When I got home, I realised that I had left my reading glasses in the room. They are in a small brown case, and I think they are on the table beside the bed.\n\nCould you please check whether someone has found them? If so, would it be possible to post them to me? I would be happy to pay for the postage. You can reach me at this email address at any time.\n\nThank you very much for your help.\n\nKind regards,\nLin Chen' },
      { ask: 'Some people plan their holidays carefully. Others decide each day. Which do you prefer, and why?', zh: '旅行要先排好，還是走到哪算到哪？', points: ['說出立場', '兩個理由', '自己的經驗', '結論'], min: 100, sample: 'I prefer to plan only the important things and leave the rest open. First, planning the transport and the first two nights makes me feel safe. When I arrived in Osaka without a hotel a few years ago, I spent three hours looking for a room in the rain. I don’t want to do that again. However, if I plan every hour, the trip begins to feel like work. My best memory of that same holiday was a tiny music shop that I found only because I got lost. In my opinion, a good plan is like a map: it helps you to get home, but it shouldn’t tell you where to look.' }
    ],
    speaking: [
      ['I’m sorry I’m late. The traffic was terrible.', '抱歉我遲到了，路上塞得很厲害。'],
      ['Would you mind turning the music down a little?', '可以把音樂關小聲一點嗎？'],
      ['I’ve been learning English for about three years.', '我學英文大約三年了。'],
      ['If I were you, I’d talk to him first.', '如果我是你，我會先跟他談。'],
      ['I’m not sure what you mean. Could you give me an example?', '我不太確定你的意思，可以舉個例子嗎？']
    ]
  },
  B2: {
    grammar: [
      ['By the time we arrived, the film ( ).', ['had already started', 'has already started', 'will have already started', 'already starts'], '比過去的時間點更早發生，用過去完成式。', '我們到的時候，電影已經開始了。'],
      ['I’d rather you ( ) anyone about this.', ['didn’t tell', 'won’t tell', 'not tell', 'haven’t told'], 'would rather 後面換了主詞，動詞用過去式，表示希望。', '我希望你不要跟任何人說這件事。'],
      ['( ) had I sat down than the doorbell rang.', ['No sooner', 'Hardly', 'Scarcely', 'Not until'], 'No sooner… than…；hardly 和 scarcely 配的是 when。', '我才剛坐下，門鈴就響了。'],
      ['She denied ( ) the email.', ['having read', 'to read', 'to have read', 'read'], 'deny 接 V-ing；having read 表示更早之前的事。', '她否認讀過那封信。'],
      ['If I had known, I ( ) earlier.', ['would have come', 'would come', 'had come', 'will have come'], '和過去事實相反：if＋had 過去分詞，主要子句用 would have 過去分詞。', '早知道我就早點來了。'],
      ['The report needs ( ) before Monday.', ['checking', 'to check', 'be checked', 'check'], 'need＋V-ing 等於 need to be 過去分詞，帶有被動的意思。', '這份報告星期一前要檢查好。'],
      ['He speaks as if he ( ) everything.', ['knew', 'know', 'has known', 'is knowing'], 'as if 接過去式，表示其實不是這樣。', '他說話的樣子好像什麼都懂。'],
      ['Not only ( ) late, but he also forgot the tickets.', ['was he', 'he was', 'he is', 'did he'], '否定詞放句首，後面要倒裝。', '他不但遲到，還忘了帶票。'],
      ['The woman ( ) car was stolen has called the police.', ['whose', 'who’s', 'which', 'whom'], '表示「她的車」，用所有格 whose；who’s 是 who is 的縮寫。', '車子被偷的那位女士報了警。'],
      ['It’s high time we ( ) home.', ['went', 'are going', 'will go', 'have gone'], 'it’s high time 後面用過去式：早該…了。', '我們早該回家了。']
    ],
    vocab: [
      ['The new law will come into ( ) next month.', ['effect', 'affect', 'result', 'work'], 'come into effect：生效。affect 是動詞。', '新法下個月生效。'],
      ['The company had to lay ( ) fifty workers.', ['off', 'out', 'down', 'over'], 'lay off：裁員。', '公司不得不裁掉五十名員工。'],
      ['His argument is not very ( ); there are several gaps in it.', ['convincing', 'convinced', 'convincingly', 'conviction'], 'convincing 形容事物有說服力；convinced 形容人被說服。', '他的論點不太有說服力，有幾個漏洞。'],
      ['We need to ( ) into account the cost of travel.', ['take', 'put', 'bring', 'hold'], 'take… into account：把…考慮進去。', '我們得把交通費考慮進去。'],
      ['“Reluctant” is closest in meaning to ( ).', ['unwilling', 'unable', 'unlikely', 'unaware'], 'reluctant：不情願的。', '和「reluctant」意思最接近的是？'],
      ['Sales have ( ) sharply since January, and we are now losing money.', ['declined', 'inclined', 'reclined', 'refused'], 'decline 是下降；incline 傾向、recline 斜躺。', '一月以來銷售大幅下滑，我們現在在虧錢。'],
      ['She has a good ( ) of French but rarely speaks it.', ['command', 'order', 'demand', 'power'], 'a good command of：（語言）掌握得很好。', '她法文很好，但很少說。'],
      ['The two sides finally reached a ( ).', ['compromise', 'promise', 'premise', 'comparison'], 'reach a compromise：達成妥協。', '雙方終於達成妥協。'],
      ['I’m afraid the tickets are sold ( ).', ['out', 'off', 'up', 'away'], 'sold out：賣完。', '很抱歉，票賣完了。'],
      ['He tends to ( ) conclusions without checking the facts.', ['jump to', 'run at', 'fall for', 'go off'], 'jump to conclusions：太快下結論。', '他常常沒查證就下結論。']
    ],
    reading: [
      { t: 'The value of boredom', ps: 'We treat boredom as a fault to be repaired. The moment a queue stops moving, a phone appears. Yet several psychologists have argued that boredom is less like an empty room and more like a signal: it tells us that what we are doing no longer matters to us, and pushes us to look for something that does.\n\nThat push is easily lost. When every dull minute is filled with a short video, the signal is switched off before it can be read. The cost is not simply wasted time. It is the missing walk, the letter never started, the question that had no space to form. None of this means that boredom is pleasant, or that we should seek it out. It means that we might wait a little before we cure it.',
        pz: '我們把無聊當成要修好的毛病。隊伍一停下來，手機就出現了。但有幾位心理學家主張，無聊不太像空房間，比較像一個訊號：告訴我們手邊的事不再重要，推我們去找真正重要的。\n\n這股推力很容易消失。每個沉悶的一分鐘都用短影片填滿，訊號在被讀到之前就關掉了。代價不只是浪費時間，而是那趟沒去成的散步、那封沒開始寫的信、那個沒有空間成形的問題。這不是說無聊很愉快，或該去追求它，而是說：在治好它之前，也許可以多等一下。',
        q: [['What do some psychologists think boredom does?', ['It shows that we need something more meaningful', 'It proves that we are lazy', 'It makes time pass faster', 'It improves our memory'], 'it tells us that what we are doing no longer matters to us, and pushes us to look for something that does。'],
          ['What does “the signal is switched off” refer to?', ['Filling dull moments before we notice them', 'Turning off our phones', 'Falling asleep while waiting', 'Losing the internet connection'], '用短影片填滿每個沉悶的時刻，就來不及察覺無聊想說什麼。'],
          ['Which statement would the writer agree with?', ['We should not rush to escape boredom', 'We should try to be bored every day', 'Short videos are a good use of waiting time', 'Boredom is always enjoyable'], '最後一句：we might wait a little before we cure it。作者也說明不必刻意追求無聊。']] },
      { t: 'Four days', ps: 'When the design studio where I work moved to a four-day week, I expected long weekends. What I got first was a very honest look at my Mondays. With eight fewer hours, we could no longer hide from the meetings that nobody needed. Half of them disappeared within a month, and I cannot remember a single thing they decided.\n\nNot everything improved. Clients still wrote on Fridays, and for a while someone always gave in and answered. We solved this only when one person was officially “on call” each week and got another day off in return. A year later, our income is almost the same. What has changed is that people use the word “tired” less and the word “finished” more.',
        pz: '我工作的設計工作室改成一週上四天班時，我期待的是長週末。結果先得到的，是誠實面對自己的星期一。少了八小時，我們再也躲不開那些沒人需要的會議。一個月內少了一半，而我想不起它們決定過任何一件事。\n\n不是每件事都變好。客戶星期五照樣來信，有一陣子總有人忍不住去回。直到每週正式由一個人「值班」、另外補一天休假，才解決。一年後，我們的收入幾乎一樣。改變的是，大家比較少說「累」，比較常說「做完了」。',
        q: [['What happened to the meetings?', ['Many were cancelled and not missed', 'They were moved to Friday', 'They became longer', 'Clients started to join them'], 'Half of them disappeared，而且作者想不起它們決定過什麼。'],
          ['How was the problem of Friday messages solved?', ['A different person each week dealt with them', 'Clients stopped writing', 'Everyone answered a few', 'The studio opened again on Fridays'], 'one person was officially “on call” each week。'],
          ['What is the writer’s overall view of the change?', ['Positive, although it needed adjustments', 'Negative, because income fell', 'Negative, because clients complained', 'Positive, because nothing went wrong'], '作者承認不是每件事都變好，但結論是正面的。']] }
    ],
    listening: [
      { say: [['Man', 'So, are you going to take the job in Berlin?'], ['Woman', 'On paper it’s perfect. But they want an answer by Friday, and they still haven’t told me who I’d be reporting to. That makes me nervous.']], pz: '男：你要接柏林的工作嗎？ 女：條件看起來很完美。但他們要我星期五前回覆，卻還沒告訴我主管是誰，這讓我不安。',
        q: ['What is the woman worried about?', ['Missing information about the job', 'The salary', 'Moving to a new city', 'Her language skills'], 'they still haven’t told me who I’d be reporting to：重要的資訊還沒給。'] },
      { say: [['Woman', 'The survey results are interesting. People say they want more features, but the ones who stay longest use only three of them.'], ['Man', 'So maybe we should make those three better instead of adding a fourth.']], pz: '女：調查結果很有意思。大家說想要更多功能，但留最久的人只用其中三個。 男：那也許該把那三個做得更好，而不是加第四個。',
        q: ['What does the man suggest?', ['Improving the features people already use', 'Adding more features', 'Doing another survey', 'Asking people to stay longer'], 'make those three better instead of adding a fourth。'] },
      { say: [['Presenter', 'The exhibition was due to close this weekend, but because of public demand it has been extended to the end of the month. Entry is free after five on weekdays, though you’ll still need to book.']], pz: '主持人：展覽原定這週末結束，因為反應熱烈延長到月底。平日五點後免費入場，但還是要預約。',
        q: ['What is true about the exhibition?', ['You need to book even when it is free', 'It closes this weekend', 'It is free at weekends', 'You can walk in without booking after five'], 'though you’ll still need to book：免費時段也要預約。'] },
      { say: [['Man', 'I thought you’d given up running.'], ['Woman', 'I’d given up racing. Once I stopped timing myself, I actually started to enjoy it again.']], pz: '男：我以為你不跑步了。 女：我是不比賽了。不再計時之後，反而又開始喜歡跑步。',
        q: ['What does the woman mean?', ['She still runs, but not in competitions', 'She has stopped running completely', 'She runs faster than before', 'She prefers racing to training'], '她放棄的是 racing（比賽），不是跑步。'] }
    ],
    writing: [
      { ask: 'Should schools ban mobile phones? Give your opinion.', zh: '學校該不該禁止手機？', points: ['立場', '兩個理由', '反方意見與回應', '結論'], min: 150, sample: 'Many schools have recently banned phones, and I can see why. Messages interrupt lessons, and a quick look at a screen often becomes ten lost minutes. Even so, I believe that clear limits work better than a complete ban.\n\nFirst, a ban removes the problem only until the school gate. Students who have never practised putting a phone away will not suddenly learn it at eighteen. Second, phones can be useful tools: pupils who are learning a language can check a word, and those with hearing difficulties can read live captions.\n\nIt is true that teachers do not want to become phone police. That is why the rules must be simple. For example, phones could stay in a box by the door unless the teacher asks for them.\n\nIn short, the aim of school is not to keep distractions out of sight, but to teach young people how to deal with them.' },
      { ask: 'Write an email of complaint about a course you paid for.', zh: '付錢上的課和說明不一樣，寫信反映。', points: ['報名的課程與日期', '哪裡和說明不同', '造成什麼影響', '希望怎麼處理'], min: 120, sample: 'Dear Ms Grant,\n\nI am writing about the online photography course that I started on 2 March. Your website says that every student receives personal feedback on four projects. We are now in week six of eight, and I have not received any comments on my first two.\n\nI have written to the tutor twice, on 20 March and on 3 April, but I have had no reply. As a result, I do not know whether I am making progress, and it is difficult to begin the next project.\n\nI would like to receive feedback on both projects by the end of this week. If this is not possible, I would ask for a refund of half the fee.\n\nI have enjoyed the video lessons, and I hope we can solve this quickly. I look forward to your reply.\n\nYours sincerely,\nLin Chen' }
    ],
    speaking: [
      ['I see your point, but I’m not entirely convinced.', '我懂你的意思，但還沒有完全被說服。'],
      ['Let me get back to you once I’ve checked the figures.', '我確認完數字再回覆你。'],
      ['We should have thought about this much earlier.', '我們早就該想到這件事了。'],
      ['To be honest, I would rather stay in tonight.', '老實說，我今晚比較想待在家。'],
      ['The more you practise, the more natural it feels.', '練習越多，就越自然。']
    ]
  },
  C1: {
    grammar: [
      ['( ) the support of her colleagues, she would have resigned.', ['But for', 'Despite', 'Owing to', 'Regardless'], 'But for＋名詞等於 if it had not been for：要不是有…。', '要不是有同事支持，她早就辭職了。'],
      ['Rarely ( ) such a well-argued essay.', ['have I read', 'I have read', 'I read', 'do I have read'], 'rarely 這類否定意味的副詞放句首，後面要倒裝。', '我很少讀到論證這麼好的文章。'],
      ['The doctor recommended that he ( ) smoking at once.', ['stop', 'stopping', 'to stop', 'had stopped'], '表示建議、要求的動詞，後面的 that 子句用原形動詞。', '醫生建議他馬上戒菸。'],
      ['Were the offer ( ), I would accept it immediately.', ['to be repeated', 'repeat', 'repeating', 'be repeated'], 'if the offer were to be repeated 省略 if 後的倒裝，用來假設未來。', '如果再有這個機會，我會馬上接受。'],
      ['He is, ( ) anything, more cautious than his brother.', ['if', 'for', 'as', 'than'], 'if anything：真要說的話，反而…。', '真要說的話，他比他哥哥更謹慎。'],
      ['The plan, ( ) in theory, failed in practice.', ['sound', 'soundly', 'sounding', 'sounds'], '省略了 which was；sound 當形容詞是「合理、健全」。', '這個計畫理論上可行，實際上失敗了。'],
      ['( ) you have any questions, please do not hesitate to contact us.', ['Should', 'Would', 'Might', 'Had'], 'Should you have… 等於 If you should have…，正式信件常用。', '如有任何問題，請隨時與我們聯絡。'],
      ['There is no point ( ) over what cannot be changed.', ['in worrying', 'to worry', 'for worrying', 'of worrying'], 'there is no point (in)＋V-ing：做…沒有意義。', '為改變不了的事煩惱沒有意義。'],
      ['So complex ( ) that even experts disagreed.', ['was the case', 'the case was', 'did the case', 'the case'], 'so＋形容詞放句首，後面要倒裝。', '這個案子複雜到連專家都意見不一。'],
      ['She would sooner resign ( ) sign the document.', ['than', 'to', 'rather', 'as'], 'would sooner A than B：寧可 A 也不要 B。', '她寧可辭職也不簽那份文件。']
    ],
    vocab: [
      ['The minister’s remarks were ( ) of a change in policy.', ['indicative', 'indicated', 'indicating', 'indication'], 'be indicative of：顯示、透露出。', '部長的話透露出政策要改變。'],
      ['The evidence is ( ) at best; it proves nothing.', ['tenuous', 'tedious', 'tenacious', 'temporary'], 'tenuous 薄弱的；tedious 冗長乏味、tenacious 頑強。', '這個證據頂多算薄弱，證明不了什麼。'],
      ['Rather than address the scandal, his speech simply ( ) over it.', ['glossed', 'dwelt', 'handed', 'cared'], 'gloss over：輕描淡寫地帶過。', '他的演講沒有正面談醜聞，只是輕輕帶過。'],
      ['“Ubiquitous” is closest in meaning to ( ).', ['found everywhere', 'extremely rare', 'very expensive', 'hard to understand'], 'ubiquitous：無所不在的。', '和「ubiquitous」意思最接近的是？'],
      ['The two accounts are ( ) odds with each other.', ['at', 'in', 'on', 'by'], 'at odds with：不一致、有衝突。', '這兩種說法互相矛盾。'],
      ['She made a ( ) effort to include everyone.', ['concerted', 'concerned', 'conceited', 'concealed'], 'a concerted effort：認真而有計畫的努力。', '她很用心地讓每個人都參與。'],
      ['We must not ( ) sight of our original goal.', ['lose', 'miss', 'drop', 'leave'], 'lose sight of：忘了、忽略。', '我們不能忘了最初的目標。'],
      ['The proposal met with ( ) opposition from residents.', ['fierce', 'thick', 'steep', 'dense'], 'fierce opposition：強烈反對。', '這項提案遭到居民強烈反對。'],
      ['It would be naive to ( ) that the problem will solve itself.', ['assume', 'resume', 'consume', 'presume on'], 'assume 是（沒有根據地）認為；resume 是重新開始。', '以為問題會自己解決就太天真了。'],
      ['The findings ( ) doubt on the earlier theory.', ['cast', 'laid', 'drew', 'gave'], 'cast doubt on：使人懷疑。', '這些發現讓人懷疑先前的理論。']
    ],
    reading: [
      { t: 'What maps leave out', ps: 'Every map lies, and it must. To show a city on a sheet of paper is to decide what the city can do without: its smells, its slopes, the corner where people prefer not to walk at night. We rarely notice these decisions, because a good map presents itself not as an argument but as a view.\n\nThe trouble begins when the map is mistaken for the place. A bus route drawn as a straight line suggests a journey that is simple; it says nothing of the forty minutes spent waiting in the wind. Planners who work chiefly from maps may therefore “solve” problems that residents have never had, and overlook those they meet each morning. The remedy is not to abandon maps, which would be absurd, but to read them as we would read any confident witness: with gratitude, and with questions.',
        pz: '每張地圖都在說謊，而且非說不可。要把一座城市放到紙上，就得決定這座城市可以少掉什麼：它的氣味、它的坡度、那個晚上大家不太想經過的街角。我們很少注意到這些決定，因為好的地圖不以論點的樣子出現，而像一片風景。\n\n麻煩從把地圖當成那個地方開始。畫成直線的公車路線暗示這趟路很簡單，卻沒提到在風裡等的四十分鐘。主要靠地圖工作的規劃者，因此可能「解決」了居民從來沒有的問題，卻忽略他們每天早上遇到的。解方不是丟掉地圖（那太荒謬），而是像聽一位很有自信的證人那樣讀它：心懷感謝，也帶著疑問。',
        q: [['Why does the writer say that every map “lies”?', ['It has to leave things out', 'It is usually out of date', 'It is drawn by people who dislike the city', 'It contains printing errors'], 'to decide what the city can do without：取捨是必然的，不是出錯。'],
          ['What is the danger for planners?', ['Dealing with the wrong problems', 'Spending too much on maps', 'Drawing routes that are too long', 'Listening too much to residents'], 'may therefore “solve” problems that residents have never had, and overlook those they meet each morning。'],
          ['What does comparing a map to a “confident witness” imply?', ['Maps are useful but should be questioned', 'Maps are never wrong', 'Maps should be used in court', 'Maps are deliberately dishonest'], 'with gratitude, and with questions：有用，但要追問。']] },
      { t: 'The apology', ps: 'Public apologies have become a genre, with conventions as fixed as those of a limerick. There is the opening regret, the appeal to values “we have always held”, and the promise to “do better”. What is often absent is a verb with a subject. Mistakes “were made”; people “may have been hurt”. The grammar quietly performs what the speaker will not say aloud: that no one in particular did anything.\n\nA sincere apology, by contrast, tends to be uncomfortable to read, precisely because it is specific. It names the act, and the person it harmed, and it does not ask to be forgiven by the final paragraph. Whether such candour is wise from a lawyer’s point of view is another matter. But those who have received both kinds are seldom in doubt as to which one they were given.',
        pz: '公開道歉已經成了一種文類，規矩和十四行詩一樣固定：開頭的遺憾、訴諸「我們一向秉持」的價值、承諾「會做得更好」。常常缺席的，是一個有主詞的動詞。錯誤「被犯下」，人們「可能受到傷害」。文法悄悄完成了說話的人不肯明講的事：沒有哪個人做了什麼。\n\n相較之下，真誠的道歉往往讀起來不太舒服，正是因為它具體。它指出做了什麼、傷害了誰，也不會在最後一段就要求原諒。從律師的角度，這樣坦白是否明智是另一回事。但兩種都收過的人，很少分不出自己拿到的是哪一種。',
        q: [['What does the writer criticise about “mistakes were made”?', ['It hides who is responsible', 'It is grammatically incorrect', 'It is too emotional', 'It is too long'], '被動語態讓做事的人消失：no one in particular did anything。'],
          ['Why can a sincere apology be uncomfortable to read?', ['It says exactly what was done and to whom', 'It uses difficult vocabulary', 'It asks for forgiveness repeatedly', 'It is written by a lawyer'], 'precisely because it is specific。'],
          ['What does the writer suggest about lawyers?', ['They might advise against such honesty', 'They write the best apologies', 'They are rarely consulted', 'They prefer poetry'], 'Whether such candour is wise from a lawyer’s point of view is another matter：律師未必贊成這麼坦白。']] }
    ],
    listening: [
      { say: [['Interviewer', 'Your last novel took nine years. What held you up?'], ['Writer', 'People assume it was perfectionism. The truth is duller: I’d written the wrong book, and it took me six of those years to admit it.']], pz: '訪問者：你上一本小說寫了九年，是什麼拖住了你？ 作家：大家以為是完美主義。真相比較無趣：我寫錯了書，而其中六年都花在承認這件事。',
        q: ['Why did the novel take so long?', ['The writer was slow to accept that it was the wrong book', 'The writer was a perfectionist', 'The writer had no time to work', 'The publisher rejected it'], 'it took me six of those years to admit it。完美主義是別人的猜測。'] },
      { say: [['Man', 'The board seems happy with the merger.'], ['Woman', 'They’re happy with the headline figure. I’m not sure they’ve read the footnotes. Half of those savings depend on people leaving of their own accord.']], pz: '男：董事會看來很滿意這次合併。 女：他們滿意的是標題上的數字，我不確定他們有沒有讀註腳。省下的錢有一半要靠員工自己離職。',
        q: ['What is the woman’s concern?', ['The savings may not happen as planned', 'The board will reject the merger', 'Too many people have already left', 'The headline figure is too low'], '一半的節省要靠員工自願離職，並不保險。'] },
      { say: [['Lecturer', 'We tend to say that languages die. But languages don’t have lives; speakers do. When we put it that way, the question shifts from how to preserve a language to what made its speakers stop passing it on.']], pz: '講者：我們常說語言會死。但有生命的不是語言，而是說話的人。這樣一說，問題就從「怎麼保存語言」變成「是什麼讓說它的人不再傳下去」。',
        q: ['What does the lecturer want us to focus on?', ['The situation of the people who speak the language', 'Recording the grammar of old languages', 'Teaching more foreign languages', 'The beauty of dying languages'], 'languages don’t have lives; speakers do：重點在人。'] },
      { say: [['Woman', 'I can’t fault his presentation. It was polished, it was funny, it ran exactly to time.'], ['Man', 'And yet?'], ['Woman', 'And yet I couldn’t tell you what he wants us to do.']], pz: '女：他的簡報挑不出毛病，流暢、好笑、時間剛剛好。 男：可是？ 女：可是我說不出他要我們做什麼。',
        q: ['What does the woman think of the presentation?', ['It was well delivered but had no clear message', 'It was too long', 'It was dull but useful', 'It was full of mistakes'], 'I couldn’t tell you what he wants us to do：說得漂亮，但沒有重點。'] }
    ],
    writing: [
      { ask: '“Cities should be designed for people, not for cars.” Discuss.', zh: '討論「城市應該為人而設計，不是為車」。', points: ['釐清問題', '兩個論點', '反方與限制', '結論'], min: 220, sample: 'The statement sounds so reasonable that it is worth asking why it still needs to be made. Few planners would admit to designing a city for cars; they would say that they designed it for the people inside them. The real question, then, is which people a street is willing to inconvenience.\n\nFor decades the answer has been pedestrians. A junction that saves a driver thirty seconds may cost an elderly resident several minutes and a good deal of courage. When those minutes are never counted, the design looks efficient. Moreover, streets that can be crossed easily tend to be streets where people linger, and shops depend on people who linger rather than on traffic that passes.\n\nIt would be careless, however, to treat the car as a mere vice. For a nurse who finishes at three in the morning, or a family in a suburb with one bus an hour, it is not a luxury. To restrict driving without first providing an alternative is to design for some people at the expense of others, which is precisely the original mistake.\n\nI would therefore amend the statement. Cities should be designed for those who have the least choice about how they move. If a street works for a child, a wheelchair user and a night-shift worker, it will almost certainly work for everyone else, including those who drive.' },
      { ask: 'Write a proposal to your manager suggesting one change that would improve your workplace.', zh: '寫一份提案給主管，建議一項改變。', points: ['現在的問題', '建議的做法', '成本與好處', '怎麼知道有沒有效'], min: 180, sample: 'Introduction\nThis proposal suggests replacing our daily status meeting with a short written update.\n\nThe problem\nThe meeting is scheduled for fifteen minutes but usually lasts thirty-five. Most of that time is spent on matters that concern two or three of the eleven people present. Colleagues in the evening team cannot attend at all and have to rely on others to pass on decisions.\n\nThe proposal\nBefore ten each morning, everyone would write three lines in a shared document: what was finished, what comes next and what is blocking them. Anyone who is blocked would arrange a short conversation with the people concerned. One meeting a week would remain, on Wednesdays, for topics that genuinely need discussion.\n\nCosts and benefits\nNo new software is needed. We would recover well over an hour per person each week, and decisions would be recorded where the evening team can read them. The main risk is that the updates become a formality, which is why I would suggest limiting them to three lines.\n\nNext steps\nI propose a trial of four weeks. At the end, we could compare the number of unresolved issues with the previous month and ask the team whether they would like to continue.' }
    ],
    speaking: [
      ['If anything, the situation has become more complicated.', '真要說的話，情況反而更複雜了。'],
      ['I’d be inclined to wait until we have more evidence.', '我傾向等有更多證據再說。'],
      ['What strikes me most is how little has actually changed.', '最讓我驚訝的是，其實幾乎沒什麼改變。'],
      ['With all due respect, I think we are missing the point.', '恕我直言，我覺得我們沒有抓到重點。'],
      ['Not until I left home did I realise how lucky I had been.', '直到離開家，我才明白自己有多幸運。']
    ]
  }
};
