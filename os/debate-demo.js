/* 餘溫 DEBATE CLUB · 示範模式
   還沒設定 AI（/api/providers 的 active.provider 是 mock）時，用兩場原創的示範辯論把整個流程走完：
   DEBATE_009「泡麵應該先放調味料還是先放熱水？」與 DEBATE_007「已讀不回比未讀不回更令人討厭嗎？」。
   台詞依席位寫，{aff1} 之類的位置會換成實際入座的角色名字（使用者坐的席位會變成「你」）。
   評審在示範模式下用「規則評分」：真的去數逐字稿裡的主張、回應、例證、結構詞，並引用逐字稿原句，不是固定答案。 */
(function () {
  'use strict';
  const DC = window.DC;

  const PREP = {
    aff: {
      stance: '先放調味料，讓熱水替你攪拌：粉先到碗底，沖下去就化開，味道均勻、流程穩定，三分鐘裡每一秒都在入味。',
      args: [
        { title: '熱水是最好的攪拌器', reason: '粉在碗底，熱水由上往下沖，水流會把粉沖散；反過來先放水再撒粉，粉會浮在水面結成小塊。', evidence: '即溶咖啡、可可的沖泡說明，大多也是先放粉、再沖熱水。' },
        { title: '先備料，流程最穩', reason: '所有材料先就位，再一次沖水、蓋蓋、計時，整個流程只剩一個需要等待的動作，不必中途開蓋撒粉、手忙腳亂。', evidence: '廚房的「先備料、後加熱」原則，就是為了減少臨場出錯。' },
        { title: '從第一分鐘就入味', reason: '麵在泡的三分鐘裡，吸進去的是湯，而不是白開水；味道是長進麵裡的，不是最後才沾上去的。', evidence: '麵條在剛泡下去的頭一分鐘吸水最快。' },
      ],
      anticipate: [
        '對方會拿「包裝說明」壓我們：說明書寫的是最低限度的做法，不等於最好吃的做法。',
        '對方會說「可以調整鹹淡」：想吃淡就在備料時少放，決定提前做，不必泡到一半才猶豫。',
      ],
      drill: ['碗底那一層沒被沖到的粉，您是不是還得攪？', '如果有人想吃淡一點，先放粉的流程要怎麼後悔？', '油包也要先放嗎？讓香油在熱水裡泡上三分鐘？'],
      huddle: [
        { seat: 'aff1', line: '主軸放在「均勻」。對方再怎麼說，都得面對浮在水面的那幾坨粉。' },
        { seat: 'aff2', line: '質詢我來問：他們說可以後悔，那後悔的成本是誰在付？' },
        { seat: 'aff3', line: '結辯收在一句話：讓工具替你做事，是小事裡的智慧。' },
      ],
      more: [
        '水溫越高、沖得越快，粉散得越開——這是我們每天沖泡都看得到的現象。',
        '先備料也比較安全：不用在冒蒸氣的碗口上方撕調味包。',
        '同樣三分鐘，一碗泡在湯裡、一碗泡在白開水裡，前者當然更入味。',
      ],
    },
    neg: {
      stance: '先放熱水，再依口味調味：照包裝步驟、保留鹹淡的彈性，香氣留到最後才最足。',
      args: [
        { title: '照著說明做', reason: '不少泡麵包裝的步驟圖寫的是「先加熱水到內側線，再加入調味包」。照說明做，是對研發團隊最基本的信任。', evidence: '杯麵側邊印的三格步驟圖。' },
        { title: '鹹淡可以調整', reason: '先放水後放粉，可以邊嚐邊加；先放粉就是一次定生死，太鹹也來不及。', evidence: '身邊不少人習慣只放半包調味粉。' },
        { title: '香氣留到最後', reason: '香油、蔥花、香料在熱水裡泡上三分鐘，香氣會散掉；起鍋前才加，最香。', evidence: '做菜時香油多半在起鍋前才淋。' },
      ],
      anticipate: [
        '對方會說熱水能把粉沖散：碗底仍會沉著一層，最後還是得攪，差別只在攪的時機。',
        '對方會說「流程更穩定」：穩定不等於好吃，最後才調味，才保留了選擇。',
      ],
      drill: ['如果包裝寫的是先放調味料，您方會不會立刻倒戈？', '您上一次只放半包粉，是什麼時候？', '浮在水面的那幾坨粉，在被攪開之前，算不算這碗麵的一部分？'],
      huddle: [
        { seat: 'neg1', line: '立論先把「說明書」立起來，那是最難被反駁的基礎。' },
        { seat: 'neg2', line: '質詢問他們：碗底那層沒沖到的粉，難道不用攪？' },
        { seat: 'neg3', line: '結辯就講「選擇權」——把決定留到最了解這碗麵的時候。' },
      ],
      more: [
        '包裝上的沖泡步驟，是廠商測試過口感之後才印上去的。',
        '先放水可以先嚐一口湯底，再決定要不要整包加完。',
        '油包和香料最後放，香氣不會在三分鐘裡跑光。',
      ],
    },
  };

  // 台詞：k 是這一句主張在示範腳本裡的代號，target 指向別的代號（執行時換成 A1／N2 這種編號）
  const L = {
    aff_const: {
      text: '謝謝主持人。我方立場很簡單：先放調味料，再沖熱水。第一，熱水是最好的攪拌器。粉在碗底，熱水由上往下沖，水流會把粉沖散；反過來先放水再撒粉，粉會浮在水面結成小塊，最後你得拿筷子在燙手的碗裡打撈。第二，順序帶來穩定。先把材料備齊，再一次沖水、蓋蓋、計時，整個流程只剩一個需要等待的動作。第三，麵在泡的三分鐘裡吸進去的是湯，不是白開水。所以先放調味料，不是偷懶，是聰明。',
      claims: [
        { k: 'a_mix', text: '熱水沖下去就是攪拌，粉不會結塊', type: 'claim' },
        { k: 'a_flow', text: '先備料再沖水，流程更穩定', type: 'claim' },
        { k: 'a_taste', text: '麵在泡的時候就吸到湯味', type: 'claim' },
      ],
    },
    neg_const: {
      text: '謝謝主持人，也謝謝{aff1}。對方說熱水是攪拌器，我想先問：誰規定泡麵要一次定生死？我方主張先放熱水。第一，不少泡麵包裝的步驟圖寫得很清楚：先加熱水到內側線，再加入調味包，照著說明做是對研發團隊最基本的信任。第二，先放水才能調整鹹淡，很多人只放半包粉，先放粉的人連後悔的機會都沒有。第三，香油和蔥花怕久泡，三分鐘的熱水會把香氣泡散。至於結塊——攪兩下就好，那不是順序的問題，是手的問題。',
      claims: [
        { k: 'n_label', text: '包裝說明多是先水後料', type: 'claim' },
        { k: 'n_adjust', text: '先放水才能調整鹹淡', type: 'claim' },
        { k: 'n_aroma', text: '香油蔥花最後放才香', type: 'claim' },
        { k: 'n_stir', text: '結塊攪兩下就好，不是順序問題', type: 'rebuttal', target: 'a_mix' },
      ],
    },
    aff_cx_q: {
      text: '請問{neg1}三個問題。第一，您說照包裝說明，那如果包裝寫的是先放調味料，您方會不會立刻倒戈？第二，您說可以調整鹹淡，請問您上一次只放半包粉，是什麼時候？第三，「攪兩下就好」——那幾坨浮在水面的粉，在被攪開之前，算不算這碗麵的一部分？',
      claims: [
        { k: 'a_cx1', text: '「照說明」取決於包裝，不是順序本身的優點', type: 'rebuttal', target: 'n_label' },
        { k: 'a_cx2', text: '只放半包粉是少數人的習慣', type: 'rebuttal', target: 'n_adjust' },
      ],
    },
    aff_cx_a: {
      text: '第一，會照著做，因為我方的原則就是尊重說明書，這不是倒戈，是一致。第二，上週，我在控制鈉的攝取。第三，算，所以我會把它攪開——就像生活裡的小麻煩，攪一攪就化了。',
      claims: [{ k: 'n_cx_a', text: '尊重說明書是一貫的原則', type: 'support', target: 'n_label' }],
    },
    neg_cx_q: {
      text: '請問{aff1}。第一，您說熱水是攪拌器，那碗底那一層沒被沖到的粉，您是不是還得攪？第二，如果有人想吃淡一點，先放粉的流程要怎麼後悔？第三，油包也要先放嗎？讓香油在熱水裡泡上三分鐘？',
      claims: [
        { k: 'n_cx1', text: '先放粉，碗底仍會沉積，還是得攪', type: 'rebuttal', target: 'a_mix' },
        { k: 'n_cx2', text: '先放粉之後沒有後悔的空間', type: 'support', target: 'n_adjust' },
      ],
    },
    neg_cx_a: {
      text: '第一，會攪，但只要一下，因為大部分已經化開了；您方要攪的是浮在上面的硬塊，難度完全不同。第二，想吃淡，就在備料時少放——在開始前做決定，比泡到一半再猶豫更乾脆。第三，油包可以最後放，我方談的是調味粉，請不要把油包拉進來模糊焦點。',
      claims: [
        { k: 'a_split', text: '調味粉和油包應該分開討論', type: 'rebuttal', target: 'n_aroma' },
        { k: 'a_plan', text: '淡口味可以在備料時就決定', type: 'rebuttal', target: 'n_adjust' },
      ],
    },
    free: [
      { side: 'aff', text: '對方一直說「可以後悔」，但泡麵是三分鐘的承諾，不是三分鐘的猶豫。', claims: [{ k: 'a_f1', text: '泡麵是承諾，不需要中途猶豫', type: 'support', target: 'a_flow' }] },
      { side: 'neg', text: '承諾很好，可是鹹度承諾錯了，三分鐘之後喝的就是海水。', claims: [{ k: 'n_f1', text: '一次放錯鹹度就無法挽回', type: 'rebuttal', target: 'a_f1' }] },
      { side: 'aff', text: '那就請在備料時看清楚鹽分，而不是把責任推給順序。我方的順序，讓每一口麵都在湯裡長大。', claims: [{ k: 'a_f2', text: '鹹度是備料的責任，不是順序的錯', type: 'rebuttal', target: 'n_f1' }] },
      { side: 'neg', text: '麵在白開水裡長大有什麼不好？它先吸飽水分、口感 Q 彈，再穿上湯的外衣，這叫分層。', claims: [{ k: 'n_f2', text: '先吸水再上味，口感更 Q 彈', type: 'rebuttal', target: 'a_taste' }] },
      { side: 'aff', text: '分層是千層蛋糕的事，泡麵要的是入味。對方剛剛承認了：先放水，湯味是後來才上的。', claims: [{ k: 'a_f3', text: '對方承認先放水時湯味較晚才上', type: 'rebuttal', target: 'n_f2' }] },
      { side: 'neg', text: '我們承認的是：味道可以後來才上，而且上得剛剛好。這叫做掌握。', claims: [{ k: 'n_f3', text: '後放調味是掌握，不是缺點', type: 'support', target: 'n_adjust' }] },
    ],
    neg_close: {
      text: '謝謝主持人。今天對方給了一個很漂亮的畫面：熱水沖下去，粉自己化開。但請注意，對方在質詢裡也承認了，碗底還是得攪。所以真正的差別不是攪不攪，而是你要不要保留調整的空間。我方的三個理由都還站著：說明書的步驟、鹹淡的彈性、香氣的時機。泡麵是很小的事，但小事最能看出一個人怎麼對待選擇。先放熱水，是把決定留到你最了解這碗麵的時候。請支持反方。',
      claims: [
        { k: 'n_c1', text: '對方承認碗底仍須攪拌', type: 'rebuttal', target: 'a_mix' },
        { k: 'n_c2', text: '先放水保留調整的空間', type: 'support', target: 'n_adjust' },
      ],
    },
    aff_close: {
      text: '謝謝主持人。對方說先放熱水是「保留彈性」，但整場聽下來，他們的彈性需要三個剛好：說明書剛好這樣寫、你剛好想吃淡、你剛好記得最後放香油。我方只需要一個動作：沖水之前，把粉放進碗裡。均勻，靠的是熱水；入味，靠的是時間；穩定，靠的是順序。對方說碗底還要攪一下——是的，一下；而他們要攪的，是浮在水面的那幾坨。小事裡的智慧，是讓工具替你做事。請支持正方。',
      claims: [
        { k: 'a_c1', text: '對方的彈性建立在三個「剛好」之上', type: 'rebuttal', target: 'n_c2' },
        { k: 'a_c2', text: '先放粉，讓熱水替你攪拌', type: 'support', target: 'a_mix' },
      ],
    },
  };


  // ---------- 第二場示範：DEBATE_007「已讀不回比未讀不回更令人討厭嗎？」 ----------
  const PREP2 = {
    aff: {
      stance: '已讀不回更讓人難受：它把「我看到了，但選擇不回」明明白白攤在你面前，留下的是被判斷過的感覺。',
      args: [
        { title: '已讀是一個確定的訊號', reason: '未讀還能想成對方在忙；一旦已讀，「沒看到」這個解釋就消失了，剩下的只有「看到了，但不想回」。', evidence: '通訊軟體的「已讀」標記，本來就是讓傳訊者確認對方看過。' },
        { title: '等待被放大', reason: '已讀之後每一分鐘都在倒數，人會反覆點開對話框確認；未讀的等待至少還有理由。', evidence: '很多人會在已讀後半小時內，反覆打開同一個對話。' },
        { title: '它讓人覺得被排在後面', reason: '已讀不回像是在說「你的訊息可以等」，在意的一方會覺得自己不重要。', evidence: '朋友之間常拿「已讀不回」開玩笑地抱怨被冷落。' },
      ],
      anticipate: [
        '對方會說未讀更像被忽視：未讀至少保留了「還沒看到」的可能，已讀連這個可能都拿走了。',
        '對方會說已讀只是還沒想好怎麼回：那就說一句「晚點回你」，只要三秒。',
      ],
      drill: ['如果對方已讀後十分鐘才回，算不算已讀不回？', '未讀三天的人，難道比已讀一小時的人更有禮貌？', '您方是不是把「討厭」和「焦慮」混為一談了？'],
      huddle: [
        { seat: 'aff1', line: '主軸是「確定性」：已讀拿走了所有好的解釋。' },
        { seat: 'aff2', line: '質詢就問他們：已讀後一整天沒回，那「一半的溝通」還算數嗎？' },
        { seat: 'aff3', line: '結辯收在三秒的「晚點回你」，那是最簡單的體貼。' },
      ],
      more: [
        '「已讀」功能的用意是讓傳訊者安心；看到已讀卻沒有回音，反而更不安。',
        '很多人寧可先不點開訊息，就是怕已讀之後被期待立刻回覆——已讀本身就有壓力。',
        '一句「收到，晚點回」只要三秒，就能把已讀不回的刺拔掉。',
      ],
    },
    neg: {
      stance: '未讀不回其實更讓人難受：它連「我看到了」都不給，你的訊息像丟進一口沒有回音的井。',
      args: [
        { title: '已讀至少是一個回應', reason: '已讀代表訊息被收到、被看過，溝通完成了一半；未讀連這一半都沒有。', evidence: '寄掛號信會要回執，因為「確定送到」本身就讓人安心。' },
        { title: '未讀的等待沒有終點', reason: '已讀之後你知道球在對方手上；未讀時你連對方有沒有看到都不知道，只能一直猜。', evidence: '很多人會補傳一則「在嗎？」，通常是因為前一則一直未讀。' },
        { title: '已讀不回常是需要時間', reason: '有些訊息值得想清楚再回，已讀不回反而是認真的表現；把它當成冷落，是對人的誤解。', evidence: '重要的訊息，很多人會先看過，晚一點再好好回覆。' },
      ],
      anticipate: [
        '對方會說已讀拿走了「沒看到」的藉口：藉口少了，猜測也少了，這叫誠實。',
        '對方會說已讀讓等待更焦慮：焦慮來自猜測，而未讀要猜的事情更多。',
      ],
      drill: ['如果對方已讀後一整天都沒回，您還覺得「溝通完成了一半」嗎？', '未讀的時候，您是不是也會想「他可能在忙」？', '「需要時間想」和「不想回」，傳訊息的人要怎麼分辨？'],
      huddle: [
        { seat: 'neg1', line: '立論先把「已讀也是一種回應」立起來，這是我們的地基。' },
        { seat: 'neg2', line: '質詢問他們：未讀三天，真的比已讀一小時更有禮貌？' },
        { seat: 'neg3', line: '結辯講「誤解」——我們討厭的，常常是自己的想像。' },
      ],
      more: [
        '工作群組裡常說「看到請回」，可見「看到」本身就是重要的資訊。',
        '寄出的訊息一直未讀，人會開始擔心對方是不是出了什麼事——這比已讀更難熬。',
        '補傳「在嗎？」的人，多半是因為前一則一直沒被讀。',
      ],
    },
  };
  const L2 = {
    aff_const: {
      text: '謝謝主持人。我方立場很清楚：已讀不回，比未讀不回更令人討厭。第一，已讀是一個確定的訊號。未讀的時候，我們還能替對方想好理由：在開會、在睡覺、手機沒電；可是一旦變成已讀，「沒看到」這個解釋就消失了，剩下的只有一句話：看到了，但選擇不回。第二，等待的時間被放大。已讀之後的每一分鐘都在倒數，人會反覆點開對話框確認。第三，它把關係的高低擺上檯面——你的訊息，可以等。所以已讀不回刺人的地方，不是沒有回音，而是被判斷過。',
      claims: [
        { k: 'a_sure', text: '已讀拿走了「沒看到」這個解釋', type: 'claim' },
        { k: 'a_wait', text: '已讀之後的等待會被放大', type: 'claim' },
        { k: 'a_rank', text: '已讀不回暗示「你的訊息可以等」', type: 'claim' },
      ],
    },
    neg_const: {
      text: '謝謝主持人，也謝謝{aff1}。對方說已讀拿走了所有好的解釋，我反而想問：一則連看都沒看的訊息，難道比較不傷人？我方主張，未讀不回更令人難受。第一，已讀至少是一個回應：訊息被收到、被看過，溝通完成了一半；未讀連這一半都沒有。第二，未讀的等待沒有終點。已讀之後你知道球在對方手上；未讀時你連對方有沒有看到都不知道，只能一直猜。第三，已讀不回常常是需要時間。有些話值得想清楚再回，把它當成冷落，是對人的誤解。',
      claims: [
        { k: 'n_half', text: '已讀至少完成了一半的溝通', type: 'claim' },
        { k: 'n_end', text: '未讀的等待沒有終點', type: 'claim' },
        { k: 'n_time', text: '已讀不回常是需要時間想', type: 'claim' },
        { k: 'n_hurt', text: '連看都沒看，比被看過更傷人', type: 'rebuttal', target: 'a_sure' },
      ],
    },
    aff_cx_q: {
      text: '請問{neg1}三個問題。第一，您說已讀是「完成了一半的溝通」，如果對方已讀之後一整天都沒回，這一半還算數嗎？第二，未讀的時候，您是不是也會想「他可能在忙」？第三，「需要時間想」和「不想回」，傳訊息的人要怎麼分辨？',
      claims: [
        { k: 'a_cx1', text: '已讀後一整天沒回，「一半」就不算數', type: 'rebuttal', target: 'n_half' },
        { k: 'a_cx2', text: '未讀時人反而會替對方找理由', type: 'rebuttal', target: 'n_end' },
      ],
    },
    aff_cx_a: {
      text: '第一，算數，因為至少我知道訊息送到了，接下來是他的選擇，不是我的猜測。第二，會，但「他可能在忙」想到第三天，就變成「他是不是出事了」。第三，分辨不了——所以我們更不該急著把已讀不回當成冷落。',
      claims: [{ k: 'n_cx_a', text: '訊息送到了，剩下的是對方的選擇', type: 'support', target: 'n_half' }],
    },
    neg_cx_q: {
      text: '請問{aff1}。第一，如果對方已讀後十分鐘才回，算不算已讀不回？第二，未讀三天的人，難道比已讀一小時的人更有禮貌？第三，您方是不是把「討厭」和「焦慮」混為一談了？',
      claims: [
        { k: 'n_cx1', text: '已讀不回的時間界線並不清楚', type: 'rebuttal', target: 'a_wait' },
        { k: 'n_cx2', text: '未讀三天比已讀一小時更失禮', type: 'support', target: 'n_end' },
      ],
    },
    neg_cx_a: {
      text: '第一，十分鐘不算，我們談的是看到了卻遲遲不回。第二，未讀三天確實失禮，但它至少沒有告訴你「我看到了，而且不打算回」。第三，沒有混淆：焦慮是感受，討厭是對行為的評價——正是那個明明白白的「已讀」，讓焦慮變成了討厭。',
      claims: [
        { k: 'a_def', text: '我們談的是看到卻遲遲不回', type: 'rebuttal', target: 'n_cx1' },
        { k: 'a_judge', text: '「已讀」把焦慮變成對行為的評價', type: 'support', target: 'a_sure' },
      ],
    },
    free: [
      { side: 'aff', text: '對方一直說「至少知道送到了」，但送到之後的沉默，比沒送到更大聲。', claims: [{ k: 'a_f1', text: '送到之後的沉默更刺耳', type: 'rebuttal', target: 'n_half' }] },
      { side: 'neg', text: '沉默會大聲，是因為我們替它配了音。腦中那句「他不想回」，是我們自己寫的台詞。', claims: [{ k: 'n_f1', text: '「他不想回」是自己腦補的台詞', type: 'rebuttal', target: 'a_f1' }] },
      { side: 'aff', text: '那為什麼要逼人腦補？一句「晚點回你」只要三秒。已讀不回，就是連這三秒都不給。', claims: [{ k: 'a_f2', text: '一句「晚點回你」只要三秒', type: 'support', target: 'a_rank' }] },
      { side: 'neg', text: '三秒是您方的標準。有人正在開車、有人正在哭，已讀是反射動作，先不回才是負責任。', claims: [{ k: 'n_f2', text: '已讀可能只是反射，先不回才負責', type: 'rebuttal', target: 'a_f2' }] },
      { side: 'aff', text: '開車本來就不該點開訊息。對方剛剛也承認了：已讀的那一刻，對方是有空看的。', claims: [{ k: 'a_f3', text: '已讀的那一刻，對方是有空看的', type: 'rebuttal', target: 'n_f2' }] },
      { side: 'neg', text: '有空看，不等於有空想。我寧可等一個想清楚的回覆，也不要一個敷衍的「嗯」。', claims: [{ k: 'n_f3', text: '想清楚的回覆值得等', type: 'support', target: 'n_time' }] },
    ],
    neg_close: {
      text: '謝謝主持人。今天對方一再強調「已讀拿走了所有好的解釋」，但請注意，對方在自由辯論裡也承認了：沉默裡那句「他不想回」，是我們自己補上的。我方的三個理由都還站著：已讀至少完成了一半的溝通；未讀的等待沒有終點；而已讀不回，常常只是一個人需要時間。我們討厭的，往往不是對方，而是自己的想像。請支持反方。',
      claims: [
        { k: 'n_c1', text: '「不想回」是我們自己補上的想像', type: 'rebuttal', target: 'a_sure' },
        { k: 'n_c2', text: '已讀至少讓溝通完成一半', type: 'support', target: 'n_half' },
      ],
    },
    aff_close: {
      text: '謝謝主持人。對方說已讀是「完成了一半的溝通」，但整場聽下來，那一半需要三個剛好：你剛好相信他在忙、你剛好不介意等、你剛好不會多想。我方只要求一件事：看到了，就說一聲。已讀不回之所以令人討厭，不是因為沒有回音，而是因為它明明白白地告訴你——我看到了，而你可以等。一句「晚點回你」只要三秒，這就是我方今天想守住的體貼。請支持正方。',
      claims: [
        { k: 'a_c1', text: '「一半的溝通」需要三個剛好', type: 'rebuttal', target: 'n_c2' },
        { k: 'a_c2', text: '看到了，就說一聲', type: 'support', target: 'a_rank' },
      ],
    },
  };
  // 每一場示範的資料：準備稿、台詞、閉幕詞
  const SCRIPTS = {
    DEBATE_009: { P: PREP, L, nick: '泡麵之爭', end: '——一碗泡麵，吵出了順序、彈性與信任' },
    DEBATE_007: { P: PREP2, L: L2, nick: '已讀不回', end: '——一個小小的「已讀」，吵出了確定、等待與體貼' },
  };
  const SC = (s) => SCRIPTS[s && s.motion && s.motion.id] || SCRIPTS.DEBATE_009;

  // ---------- 名字代換 ----------
  // 一律透過 R.who 找人：使用者坐在辯手席時回傳 DC.USER（名字是「你」）；找不到人才退回全形的「正方一辯」
  const NUM = ['', '一', '二', '三'];
  const room = () => DC.room;
  function seatName(s, side, n) {
    const R = room(), k = R ? R.seatFor(s, side, n) : side + n;
    const p = R ? R.who(s, k) : s.cast[s.seats[k]];
    if (p && p.name) return p.name;
    const role = R ? (R.roleOf(s, k) || {}).short : '';
    return (side === 'aff' ? '正方' : '反方') + (role || NUM[n] + '辯');
  }
  function names(s, side) {
    const R = room(), out = [];
    (R ? R.debaterKeys(s) : ['aff1', 'aff2', 'aff3', 'neg1', 'neg2', 'neg3']).filter((k) => k.slice(0, 3) === side).forEach((k) => {
      const p = R ? R.who(s, k) : s.cast[s.seats[k]];
      if (p && p.name && out.indexOf(p.name) < 0) out.push(p.name);
    });
    return out.join('、') || '—';
  }
  // 主持人的固定台詞（有 AI 時也拿來當備援）
  function hostLine(s, key) {
    const m = s.motion, R = room();
    if (key === 'open') {
      const k1 = R ? R.seatFor(s, 'aff', 1) : 'aff1', p1 = R ? R.who(s, k1) : null, role = R ? (R.roleOf(s, k1) || {}).short || '一辯' : '一辯';
      const call = p1 && p1.user ? '現在，輪到你：請以正方' + role + '的身分開始立論。' : '現在，請正方' + role + (p1 && p1.name ? p1.name : '') + '立論。';
      const sides = m.split
        ? '正方主張' + m.affShort + '，由' + names(s, 'aff') + '出席；反方主張' + m.negShort + '，由' + names(s, 'neg') + '出席。'
        : '正方支持這個說法，由' + names(s, 'aff') + '出席；反方持反對意見，由' + names(s, 'neg') + '出席。';
      return '歡迎來到餘溫辯論社。本場辯題：「' + m.title + '」' + sides + '每段發言都有時間，鐘聲響起就請收尾。' + call;
    }
    if (key === 'swap') return '中場反轉。從現在起雙方交換立場：原本的正方改為「' + m.negShort + '」辯護，原本的反方改為「' + m.affShort + '」辯護。請自由辯論。';
    if (key === 'end') return '時間到。感謝雙方的交鋒' + (SCRIPTS[m.id] ? SCRIPTS[m.id].end : '') + '。接下來請評審席合議，觀眾席也請投下你的一票。';
    return '';
  }

  // 把 {aff1} 換成名字
  function fill(s, text) {
    return String(text).replace(/\{(aff|neg)([123])\}/g, (_, side, n) => seatName(s, side, +n));
  }
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  // 答詢偶爾加一句角色的口頭禪（只挑不會和反駁語氣打架的）
  const CLASH = /隨你|早點睡|好好吃飯|處理好了|哈？|嘖|行吧|我在/;
  function flavor(p, text, odds) {
    if (!p || !p.catch || !p.catch.length) return text;
    if (hash(text + p.id) % 10 >= (odds == null ? 3 : odds)) return text;
    const ok = p.catch.filter((c) => c.length <= 6 && !CLASH.test(c));
    if (!ok.length) return text;
    const c = ok[hash(text) % ok.length];
    if (text.indexOf(c) === 0) return text;
    return c + (/[。！？!?…，、～~]$/.test(c) ? '' : '。') + text;
  }
  const snip = (t, n) => { t = String(t || '').replace(/^[「『]|[」』]$/g, '').replace(/[。！？!?；;，,]+$/, ''); return t.length > n ? t.slice(0, n) + '……' : t; };
  // 使用者剛剛發言過：示範台詞前面先接一句，引用使用者的主張
  function lastUserEntry(s, side) {
    const es = (s.entries || []).filter((e) => e.kind !== 'host' && !e.skipped && e.text);
    const e = es[es.length - 1];
    return e && e.seat === 'user' && !e.ghost && e.side !== side ? e : null;
  }

  // 依步驟取示範台詞
  function line(s, step, freeIx) {
    let src = null;
    if (step.kind === 'host') return { text: hostLine(s, step.seg), claims: [] };
    const side = step.side === 'aff' || step.side === 'neg' ? step.side : String(step.seat || '').slice(0, 3);
    const p = room() ? room().who(s, step.seat) : s.cast[s.seats[step.seat]];
    const ue = lastUserEntry(s, side);
    // 使用者質詢、示範辯手答詢：寫好的答詢對不上使用者的問題，改用通用的答法
    if (step.kind === 'answer' && ue && ue.seg === step.seg) return { text: poiAnswer(s, step.seat, ue.text), claims: [] };
    const LL = SC(s).L;
    if (step.seg === 'aff_const' || step.seg === 'neg_const' || step.seg === 'aff_close' || step.seg === 'neg_close') src = LL[step.seg];
    else if (step.seg === 'aff_cx' || step.seg === 'neg_cx') src = LL[step.seg + (step.kind === 'question' ? '_q' : '_a')];
    else if (step.seg === 'free') {
      const pool = LL.free.filter((x) => x.side === side);
      src = pool[Math.floor((freeIx || 0) / 2) % pool.length];
    }
    if (!src) return { text: '（這一段沒有示範稿）', claims: [] };
    let text = fill(s, src.text);
    if (step.kind === 'answer') text = flavor(p, text, 5);
    if (ue && step.kind !== 'answer') {
      const c = (ue.claims && ue.claims[0] && ue.claims[0].text) || DC.sentences(ue.text)[0] || '';
      const q = snip(c, 16), BR = ['對方剛才說「' + q + '」——這一點我會正面回應。', '我先回應對方的「' + q + '」：聽起來有道理，但站不住。', '對方提到「' + q + '」。我聽到了，但這改變不了我方的判斷。'];
      const bridge = BR[hash(ue.id || q) % BR.length];
      const m = text.match(/^(謝謝主持人[^。]*。)/);
      text = m ? m[1] + bridge + text.slice(m[1].length) : bridge + text;
    }
    return { text, claims: (src.claims || []).map((c) => Object.assign({}, c)) };
  }
  function poiAnswer(s, seat, q) {
    const side = seat.slice(0, 3), m = s.motion, p = room() ? room().who(s, seat) : s.cast[s.seats[seat]];
    const sh = m.split ? (side === 'aff' ? m.affShort : m.negShort) : side === 'aff' ? '這個說法站得住' : '這個說法站不住';
    const qq = snip(q, 14);
    const pool = [
      '謝謝提問。您問「' + qq + '」——這個情況確實存在，但它不影響我方的核心：' + sh + '。剛才的論點我仍然維持。',
      '好問題。就算把「' + qq + '」考慮進去，' + sh + '依然是比較好的選擇，因為我方談的是多數時候，不是例外。',
      '我聽到了。「' + qq + '」這一點我方在立論裡已經處理過——重點不在例外，而在多數時候，' + sh + '更站得住腳。',
    ];
    return flavor(p, pool[hash(String(q)) % pool.length], 4);
  }

  // ---------- 規則評分（依實際逐字稿） ----------
  const DIMS = ['clarity', 'reasoning', 'evidence', 'relevance', 'response', 'delivery'];
  const ADVICE = {
    clarity: '每段開頭先說結論，再分點展開，聽的人比較跟得上。',
    reasoning: '每個主張後面補一句「因為……所以……」，把推理鏈說完整。',
    evidence: '多準備一個具體的生活例子或可以查證的事實。',
    relevance: '發言時多扣回辯題本身，少談旁支。',
    response: '點名回應對方的關鍵論點，不要只講自己的稿。',
    delivery: '句子再短一點，把重點放在句尾。',
  };
  function bigrams(t) { const s = String(t).replace(/[？?，。、「」\s]/g, ''); const out = []; for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2)); return out.filter((b) => !/應該|還是|是否|一種|什麼|嗎$/.test(b)); }
  function feats(s, side) {
    const es = (s.entries || []).filter((e) => e.side === side && e.text && e.kind !== 'host');
    const text = es.map((e) => e.text).join('\n');
    const sents = DC.sentences(text).filter((x) => x !== '\n');
    const claims = es.reduce((a, e) => a.concat(e.claims || []), []);
    const opp = (s.entries || []).filter((e) => e.side === (side === 'aff' ? 'neg' : 'aff')).reduce((a, e) => a + (e.claims || []).length, 0);
    const kw = bigrams(s.motion.title);
    const rel = sents.length ? sents.filter((x) => kw.some((b) => x.indexOf(b) >= 0)).length / sents.length : 0;
    return {
      es, text, sents, chars: text.length, claims: claims.length,
      reb: claims.filter((c) => c.type === 'rebuttal' && c.target).length, sup: claims.filter((c) => c.type === 'support').length, opp,
      ev: (text.match(/例如|比如|舉例|譬如|像是|就像|根據|研究|資料|數據|說明|包裝|實驗|案例|經驗|事實|步驟|有人|很多人|常常|通常|手機|[0-9０-９]+|[一二三]分鐘|[一二三]秒/g) || []).length,
      st: (text.match(/第一|第二|第三|首先|其次|最後|所以|因此|總之|換句話說|也就是說/g) || []).length,
      q: (text.match(/[？?]/g) || []).length, avg: text.length / Math.max(1, sents.length), rel, over: es.filter((e) => e.overtime).length,
      user: es.filter((e) => e.seat === 'user').length,
    };
  }
  function raw(f) {
    if (!f.chars) return { clarity: 1, reasoning: 1, evidence: 1, relevance: 1, response: 1, delivery: 1 };
    return {
      clarity: 5.6 + Math.min(2.2, f.st * 0.35) + (f.avg >= 10 && f.avg <= 40 ? 1 : 0) - f.over * 0.6,
      reasoning: 5.2 + Math.min(2.6, f.claims * 0.3) + Math.min(1.2, f.sup * 0.4),
      evidence: 4.8 + Math.min(3.6, f.ev * 0.4),
      relevance: 5.2 + f.rel * 4,
      response: 4.8 + Math.min(4, (f.reb / Math.max(1, f.opp)) * 7),
      delivery: 5.8 + Math.min(1.2, f.chars / 900) + (f.q ? 0.5 : 0) + Math.min(1, f.sents.length / 18) - f.over * 0.6,
    };
  }
  const WEIGHTS = {
    chief: { clarity: 1, reasoning: 2, evidence: 1, relevance: 1.5, response: 2, delivery: 0.5 },
    evidence: { clarity: 0.8, reasoning: 1, evidence: 2.5, relevance: 1.5, response: 1, delivery: 0.5 },
    rhetoric: { clarity: 2, reasoning: 1, evidence: 0.7, relevance: 0.8, response: 1, delivery: 2.2 },
  };
  // 每位評審挑的原句不同：論證看推理詞、證據看例證、表達看短而有力的句子（避開已經被別位評審引用過的）
  const QRX = {
    chief: /因為|所以|因此|不是|而是|如果|就|承認|真正/g,
    evidence: /例如|比如|根據|說明|包裝|步驟|經驗|[0-9]|上週|常識|有人|很多人|手機|三秒|開會/g,
    rhetoric: /[？?！!]|一下|三個|剛好|承諾|智慧|掌握/g,
  };
  function bestQuote(f, jid, avoid) {
    let best = '', sc = -1;
    f.sents.forEach((x) => {
      if (x.length < 10 || x.length > 70 || /[？?]/.test(x) || (avoid && avoid.indexOf(x) >= 0)) return;
      const v = (x.match(QRX[jid] || QRX.chief) || []).length * 2 + (x.length >= 14 && x.length <= (jid === 'rhetoric' ? 34 : 48) ? 2 : 0);
      if (v > sc) { sc = v; best = x; }
    });
    return best || (f.sents.filter((x) => !/[？?]/.test(x))[0] || '');
  }
  const FOCUS = { chief: ['reasoning', 'response', 'clarity'], evidence: ['evidence', 'relevance', 'reasoning'], rhetoric: ['delivery', 'clarity', 'response'] };
  const DZ = { clarity: '清晰', reasoning: '推理', evidence: '證據', relevance: '相關', response: '回應', delivery: '表達' };
  const used = {};
  // 每個面向的具體理由：先說贏的一方做了什麼，再對照輸的一方
  function why(d, w, fw, fo) {
    const z = w === 'aff' ? '正方' : '反方', oz = w === 'aff' ? '反方' : '正方';
    if (d === 'reasoning') return z + '整場提出 ' + fw.claims + ' 個主張，其中 ' + fw.sup + ' 個有明確的延伸或支持；' + oz + '是 ' + fo.claims + ' 個、' + fo.sup + ' 個';
    if (d === 'response') return z + '直接點名回應對方 ' + fw.reb + ' 次，' + oz + ' ' + fo.reb + ' 次——更常拆解對方的說法，而不是只講自己的稿';
    if (d === 'clarity') return z + '用了 ' + fw.st + ' 次「第一、所以、因此」這類結構詞（' + oz + ' ' + fo.st + ' 次），聽的人更容易跟上';
    if (d === 'evidence') return z + '有 ' + fw.ev + ' 處例證或可以查證的說法，' + oz + ' ' + fo.ev + ' 處，例子更具體';
    if (d === 'relevance') return z + '約 ' + Math.round(fw.rel * 100) + '% 的句子扣回辯題，' + oz + '約 ' + Math.round(fo.rel * 100) + '%，比較少離題';
    return z + '平均每句 ' + Math.round(fw.avg || 0) + ' 字（' + oz + ' ' + Math.round(fo.avg || 0) + ' 字），' + ((fw.avg || 0) <= (fo.avg || 0) ? '句子更短、重點落在句尾' : '句子更完整、推理一口氣說完') + (fw.over < fo.over ? '，也更守時' : '');
  }
  function judge(s, jid) {
    const fa = feats(s, 'aff'), fn = feats(s, 'neg'), w = WEIGHTS[jid] || WEIGHTS.chief;
    const ra = raw(fa), rn = raw(fn);
    const jit = (side, d) => ((hash(jid + side + d + s.id) % 7) - 3) * 0.12;
    const sc = { aff: {}, neg: {} }, ex = { aff: {}, neg: {} };
    let ta = 0, tn = 0;
    DIMS.forEach((d) => {
      const a = DC.clamp(ra[d] + jit('aff', d), 1, 10), n = DC.clamp(rn[d] + jit('neg', d), 1, 10);
      ta += a * w[d]; tn += n * w[d];
      ex.aff[d] = a; ex.neg[d] = n;
      sc.aff[d] = Math.round(a); sc.neg[d] = Math.round(n);
    });
    const winner = Math.abs(ta - tn) < 0.4 ? 'draw' : ta > tn ? 'aff' : 'neg';
    const av = (used[s.id] = used[s.id] || {});
    Object.keys(av).forEach((k) => { if (k === jid) delete av[k]; });
    const taken = Object.keys(av).reduce((a, k) => a.concat(av[k]), []);
    const qa = bestQuote(fa, jid, taken), qn = bestQuote(fn, jid, taken);
    av[jid] = [qa, qn];
    const fo = FOCUS[jid] || DIMS;
    // 相對弱項：這位評審重視的面向裡，落後對方最多的那一項（都沒有落後就取分數最低的）
    const weak = (me, op) => fo.slice().sort((x, y) => (ex[me][x] - ex[op][x]) - (ex[me][y] - ex[op][y]) || ex[me][x] - ex[me][y])[0];
    const lowA = weak('aff', 'neg'), lowN = weak('neg', 'aff');
    // 關鍵面向：這位評審加權後，勝方領先最多的那一項
    const key = (side) => { const o = side === 'aff' ? 'neg' : 'aff'; return DIMS.slice().sort((x, y) => (ex[side][y] - ex[o][y]) * w[y] - (ex[side][x] - ex[o][x]) * w[x])[0]; };
    const fw = (side) => (side === 'aff' ? fa : fn), fl = (side) => (side === 'aff' ? fn : fa);
    const wz = winner === 'aff' ? '正方' : winner === 'neg' ? '反方' : '';
    let c = '';
    if (!fa.chars || !fn.chars) {
      c = (winner === 'draw' ? '這一場我判平手。' : '我投' + wz + '。') + '有一方幾乎沒有留下發言，能比較的內容很少；下一場請讓雙方都完整說完立論與結辯。';
    } else if (winner === 'draw') {
      const pre = { chief: '這一場我判平手。兩邊在我最看重的推理與回應上幾乎打平：', evidence: '證據面我判平手：', rhetoric: '表達上兩邊各有所長，我判平手：' }[jid];
      const mid = jid === 'chief' ? '正方提出 ' + fa.claims + ' 個主張、回應對方 ' + fa.reb + ' 次；反方提出 ' + fn.claims + ' 個、回應 ' + fn.reb + ' 次。'
        : jid === 'evidence' ? '正方 ' + fa.ev + ' 處例證、反方 ' + fn.ev + ' 處，具體程度差不多；扣題程度正方約 ' + Math.round(fa.rel * 100) + '%、反方約 ' + Math.round(fn.rel * 100) + '%。'
        : '正方的結構詞 ' + fa.st + ' 次、平均每句 ' + Math.round(fa.avg || 0) + ' 字；反方 ' + fn.st + ' 次、' + Math.round(fn.avg || 0) + ' 字。';
      c = pre + mid + (lowA === lowN ? '要分出高下，雙方都可以從「' + DZ[lowA] + '」下手。' : '要分出高下，正方可以加強「' + DZ[lowA] + '」，反方可以加強「' + DZ[lowN] + '」。');
    } else {
      const d = key(winner), lose = winner === 'aff' ? 'neg' : 'aff', lz = lose === 'aff' ? '正方' : '反方';
      c = '我投' + wz + '，關鍵在「' + DZ[d] + '」：' + why(d, winner, fw(winner), fl(winner)) + '。';
      const back = { aff: lowA, neg: lowN }[lose];
      c += lz + '並不是沒有機會' + (fl(winner).reb ? '，也確實回應了 ' + fl(winner).reb + ' 次' : '') + '，但在「' + DZ[back] + '」上落後，這是我判' + lz + '輸的原因。';
      if (jid === 'evidence') c += '另外，不論哪一方，「多數人」「不少」這類說法都需要更明確的來源。';
      if (jid === 'rhetoric') c += (fa.over + fn.over ? '有 ' + (fa.over + fn.over) + ' 段發言超時，鐘聲後請盡快收尾。' : '雙方都守住了時間。');
    }
    const quotes = [];
    const NOTE = {
      chief: ['正方推理最完整的一句。', '反方推理最完整的一句。'],
      evidence: ['正方最具體、最能被檢驗的一句。', '反方最具體、最能被檢驗的一句。'],
      rhetoric: ['正方說得最有力的一句。', '反方說得最有力的一句。'],
    }[jid] || ['', ''];
    if (qa) quotes.push({ side: 'aff', text: qa, note: NOTE[0] });
    if (qn) quotes.push({ side: 'neg', text: qn, note: NOTE[1] });
    // 最佳辯手：發言量、主張與回應
    const per = {};
    (s.entries || []).forEach((e) => { if (!e.seat || e.kind === 'host' || !e.text || e.skipped) return; const k = e.seat === 'user' ? 'user' : s.seats[e.seat]; if (!k) return; per[k] = (per[k] || 0) + e.text.length / 60 + (e.claims || []).length * 1.2 + (e.claims || []).filter((x) => x.type === 'rebuttal').length * 1.5; });
    const bestId = Object.keys(per).sort((a, b) => per[b] - per[a] + ((hash(jid + a) % 3) - 1) * 0.6)[0];
    const bp = bestId === 'user' ? DC.USER : s.cast[bestId];
    return {
      winner, scores: sc, comment: c, quotes,
      advice: { aff: ADVICE[lowA], neg: ADVICE[lowN] }, best: bp ? bp.name : '', rule: true,
    };
  }
  // 模擬質詢的回饋（示範模式用規則）
  function drillFeedback(ans) {
    const t = String(ans || '').trim();
    if (t.length < 12) return '回答有點短：先直接回答「會／不會」，再補一句理由，對方就很難追問。';
    if (!/因為|所以|因此|由於|才|就是/.test(t)) return '有正面回答，但少了理由：補一句「因為……」，把話題拉回你方的論點。';
    if (/[？?]/.test(t) && t.length < 40) return '用問題回答問題，在正式質詢裡容易被主席提醒；先回答，再反問。';
    return '回答完整：先表態、再給理由。正式質詢時記得最後一句拉回你方的核心立場。';
  }

  DC.Demo = {
    MOTION: 'DEBATE_009', MOTIONS: Object.keys(SCRIPTS), PREP, DIMS, ADVICE,
    has: (id) => !!SCRIPTS[id],
    nick: (id) => (SCRIPTS[id] || {}).nick || '',
    line, poiAnswer, hostLine, judge, feats, fill, drillFeedback, DZ,
    prep(s, side) {
      const P = SC(s).P[side];
      const seen = {};
      const huddle = P.huddle.map((h) => ({ seat: DC.room ? DC.room.seatFor(s, side, +h.seat.slice(3)) : h.seat, line: fill(s, h.line) }))
        .filter((h) => { if (seen[h.seat] && s.format === '1v1') return false; seen[h.seat] = 1; return true; });
      return { stance: P.stance, args: DC.clone(P.args), anticipate: P.anticipate.slice(), huddle };
    },
    more: (side, i, s) => { const P = SC(s).P[side]; return P.more[i % P.more.length]; },
    drill: (side, i, s) => { const P = SC(s).P[side]; return P.drill[i % P.drill.length]; },
  };
})();
