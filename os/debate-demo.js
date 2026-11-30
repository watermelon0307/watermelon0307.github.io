/* 餘溫 DEBATE CLUB · 示範模式
   還沒設定 AI（/api/providers 的 active.provider 是 mock）時，用這一場原創的示範辯論把整個流程走完：
   辯題 DEBATE_009「泡麵應該先放調味料還是先放熱水？」。台詞依席位寫，{aff1} 之類的位置會換成實際入座的角色名字。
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

  // 主持人的固定台詞（有 AI 時也拿來當備援）
  function names(s, side) {
    const keys = side === 'aff' ? ['aff1', 'aff2', 'aff3'] : ['neg1', 'neg2', 'neg3'];
    const out = [];
    keys.forEach((k) => { const id = s.seats[k]; if (!id) return; const p = s.cast[id]; if (p && out.indexOf(p.name) < 0) out.push(p.name); });
    return out.join('、') || '—';
  }
  function hostLine(s, key) {
    const m = s.motion, a1 = (s.cast[s.seats.aff1] || {}).name || '正方一辯';
    if (key === 'open') return '歡迎來到餘溫辯論社。本場辯題：「' + m.title + '」正方主張' + m.affShort + '，由' + names(s, 'aff') + '出席；反方主張' + m.negShort + '，由' + names(s, 'neg') + '出席。每段發言都有時間，鐘聲響起就請收尾。現在，請正方一辯' + a1 + '立論。';
    if (key === 'swap') return '中場反轉。從現在起雙方交換立場：原本的正方改為「' + m.negShort + '」辯護，原本的反方改為「' + m.affShort + '」辯護。請自由辯論。';
    if (key === 'end') return '時間到。感謝雙方的交鋒' + (m.id === 'DEBATE_009' ? '——一碗泡麵，吵出了順序、彈性與信任' : '') + '。接下來請評審席合議，觀眾席也請投下你的一票。';
    return '';
  }

  // 把 {aff1} 換成名字
  function fill(s, text) {
    return String(text).replace(/\{(aff|neg)([123])\}/g, (_, side, n) => {
      const k = DC.room ? DC.room.seatFor(s, side, +n) : side + n;
      const p = s.cast[s.seats[k]];
      return p ? p.name : (side === 'aff' ? '正方' : '反方') + n + '辯';
    });
  }
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  // 自由辯論與回答前面加一點角色的口頭禪
  function flavor(p, text) {
    if (!p || !p.catch || !p.catch.length) return text;
    const ok = p.catch.filter((c) => c.length <= 6 && !/早點睡|好好吃飯|處理好了/.test(c));
    if (!ok.length) return text;
    const c = ok[hash(text) % ok.length];
    if (text.indexOf(c) === 0) return text;
    return c + (/[。！？!?…，、～~]$/.test(c) ? '' : '。') + text;
  }

  // 依步驟取示範台詞
  function line(s, step, freeIx) {
    let src = null;
    if (step.kind === 'host') return { text: hostLine(s, step.seg), claims: [] };
    if (step.seg === 'aff_const' || step.seg === 'neg_const' || step.seg === 'aff_close' || step.seg === 'neg_close') src = L[step.seg];
    else if (step.seg === 'aff_cx' || step.seg === 'neg_cx') src = L[step.seg + (step.kind === 'question' ? '_q' : '_a')];
    else if (step.seg === 'free') {
      const pool = L.free.filter((x) => x.side === step.side);
      src = pool[Math.floor((freeIx || 0) / 2) % pool.length];
    }
    if (!src) return { text: '（這一段沒有示範稿）', claims: [] };
    const p = s.cast[s.seats[step.seat]];
    let text = fill(s, src.text);
    if (step.kind === 'answer' || step.seg === 'free') text = flavor(p, text);
    return { text, claims: (src.claims || []).map((c) => Object.assign({}, c)) };
  }
  function poiAnswer(s, seat, q) {
    const side = seat.slice(0, 3), m = s.motion, p = s.cast[s.seats[seat]];
    const sh = side === 'aff' ? m.affShort : m.negShort;
    const pool = [
      '謝謝提問。您說的情況確實存在，但它不影響我方的核心：' + sh + '。剛才的論點我仍然維持。',
      '好問題。我的回答很簡單：就算考慮到您說的那一點，' + sh + '依然是比較好的選擇。',
      '我聽到了。這一點我方在立論裡已經處理過——重點不在例外，而在多數時候，' + sh + '更站得住腳。',
    ];
    return flavor(p, pool[hash(String(q)) % pool.length]);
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
      ev: (text.match(/例如|比如|舉例|根據|研究|資料|數據|說明|包裝|實驗|案例|經驗|事實|步驟|[0-9０-９]+/g) || []).length,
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
    evidence: /例如|比如|根據|說明|包裝|步驟|經驗|[0-9]|上週|常識/g,
    rhetoric: /[？?！!]|一下|三個|剛好|承諾|智慧|掌握/g,
  };
  function bestQuote(f, jid, avoid) {
    let best = '', sc = -1;
    f.sents.forEach((x) => {
      if (x.length < 10 || x.length > 70 || (avoid && avoid.indexOf(x) >= 0)) return;
      const v = (x.match(QRX[jid] || QRX.chief) || []).length * 2 + (x.length >= 14 && x.length <= (jid === 'rhetoric' ? 34 : 48) ? 2 : 0);
      if (v > sc) { sc = v; best = x; }
    });
    return best || (f.sents[0] || '');
  }
  const FOCUS = { chief: ['reasoning', 'response', 'clarity'], evidence: ['evidence', 'relevance', 'reasoning'], rhetoric: ['delivery', 'clarity', 'response'] };
  const used = {};
  function judge(s, jid) {
    const fa = feats(s, 'aff'), fn = feats(s, 'neg'), w = WEIGHTS[jid] || WEIGHTS.chief;
    const ra = raw(fa), rn = raw(fn);
    const jit = (side, d) => ((hash(jid + side + d + s.id) % 7) - 3) * 0.12;
    const sc = { aff: {}, neg: {} };
    let ta = 0, tn = 0;
    DIMS.forEach((d) => {
      const a = DC.clamp(ra[d] + jit('aff', d), 1, 10), n = DC.clamp(rn[d] + jit('neg', d), 1, 10);
      ta += a * w[d]; tn += n * w[d];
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
    const weak = (me, op) => fo.slice().sort((x, y) => (sc[me][x] - sc[op][x]) - (sc[me][y] - sc[op][y]) || sc[me][x] - sc[me][y])[0];
    const lowA = weak('aff', 'neg'), lowN = weak('neg', 'aff');
    const DZ = { clarity: '清晰', reasoning: '推理', evidence: '證據', relevance: '相關', response: '回應', delivery: '表達' };
    const wz = winner === 'aff' ? '正方' : winner === 'neg' ? '反方' : '雙方';
    let c = '';
    if (jid === 'chief') {
      c = (winner === 'draw' ? '雙方在論證結構上旗鼓相當。' : wz + '在論證結構上略勝一籌。') +
        '正方整場提出 ' + fa.claims + ' 個主張、直接回應對方 ' + fa.reb + ' 次；反方提出 ' + fn.claims + ' 個、回應 ' + fn.reb + ' 次。' +
        (fa.reb > fn.reb ? '正方更常點名拆解對方的說法，' : fn.reb > fa.reb ? '反方更常點名拆解對方的說法，' : '兩邊回應的密度差不多，') +
        '這是本場勝負的關鍵。' + (fa.chars && fn.chars ? (lowA === lowN ? '雙方都可以在「' + DZ[lowA] + '」上再加強。' : '相較之下，正方在「' + DZ[lowA] + '」、反方在「' + DZ[lowN] + '」落後對手。') : '');
    } else if (jid === 'evidence') {
      c = '我只看論據站不站得住。正方用了 ' + fa.ev + ' 處例證或可查證的說法，反方 ' + fn.ev + ' 處。' +
        (fa.ev > fn.ev ? '正方的例子比較具體，' : fn.ev > fa.ev ? '反方的例子比較具體，' : '雙方的例證數量相當，') +
        '但不論哪一方，「多數人」「不少」這類說法都需要更明確的來源。扣題程度上，正方約 ' + Math.round(fa.rel * 100) + '% 的句子回到辯題，反方約 ' + Math.round(fn.rel * 100) + '%。';
    } else {
      c = '從表達與結構看，' + (fa.st >= fn.st ? '正方' : '反方') + '的分點比較清楚（結構詞 ' + Math.max(fa.st, fn.st) + ' 次）。' +
        '正方平均每句 ' + Math.round(fa.avg || 0) + ' 字，反方 ' + Math.round(fn.avg || 0) + ' 字；' +
        ((fa.over + fn.over) ? '有 ' + (fa.over + fn.over) + ' 段發言超時，鐘聲後請盡快收尾。' : '雙方都守住了時間。') +
        (fa.q + fn.q ? '質詢與自由辯論中的提問讓節奏活了起來。' : '');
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
    (s.entries || []).forEach((e) => { if (!e.seat || e.kind === 'host' || !e.text) return; const k = e.seat === 'user' ? 'user' : s.seats[e.seat]; if (!k) return; per[k] = (per[k] || 0) + e.text.length / 60 + (e.claims || []).length * 1.2 + (e.claims || []).filter((x) => x.type === 'rebuttal').length * 1.5; });
    const bestId = Object.keys(per).sort((a, b) => per[b] - per[a] + ((hash(jid + a) % 3) - 1) * 0.6)[0];
    const bp = bestId === 'user' ? DC.USER : s.cast[bestId];
    return {
      winner, scores: sc, comment: c, quotes,
      advice: { aff: ADVICE[lowA], neg: ADVICE[lowN] }, best: bp ? bp.name : '', rule: true,
    };
  }

  DC.Demo = {
    MOTION: 'DEBATE_009', PREP, DIMS, ADVICE,
    line, poiAnswer, hostLine, judge, feats, fill,
    prep(s, side) {
      const P = PREP[side];
      const seen = {};
      const huddle = P.huddle.map((h) => ({ seat: DC.room ? DC.room.seatFor(s, side, +h.seat.slice(3)) : h.seat, line: fill(s, h.line) }))
        .filter((h) => { if (seen[h.seat] && s.format === '1v1') return false; seen[h.seat] = 1; return true; });
      return { stance: P.stance, args: DC.clone(P.args), huddle };
    },
    more: (side, i) => PREP[side].more[i % PREP[side].more.length],
  };
})();
