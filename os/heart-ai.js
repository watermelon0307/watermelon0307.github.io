/* 餘溫桌遊俱樂部 · 大心臟 HEART PANIC —— AI 反應模型（os/heart-ai.js）
 *
 * AI 的遊戲判定和聊天模型分開：每次翻牌只跑這裡的小公式（不等語言模型）。
 * AI 只拿 HPEngine.view() 的公開資訊（中央最上面幾張、目前喊數、規則），從來不看任何牌堆裡還沒翻的牌——包括自己的下一張。
 *   react(view, prof, rnd) → { slap: bool, ms }       翻牌之後要不要拍、隔多久拍（ms 已含注意力與人格修正）
 *   flipDelay(prof, pace, rnd) → ms                   輪到 TA 時隔多久翻牌
 *   line(persona, kind, rnd) → 一句吐槽／歡呼          kind：fast｜last｜miss｜joker｜pass｜win｜lose｜collect｜cheer
 * 難度（反應時間區間、失誤率）照企劃：新手 900～1500ms 15%、普通 550～1000ms 8%、熟練 350～700ms 5%、高手 250～500ms 3%、專家 180～350ms 1%。
 */
(function (G) {
  'use strict';
  var LEVELS = [
    null,
    { zh: '新手', lo: 900, hi: 1500, err: 0.15 },
    { zh: '普通', lo: 550, hi: 1000, err: 0.08 },
    { zh: '熟練', lo: 350, hi: 700, err: 0.05 },
    { zh: '高手', lo: 250, hi: 500, err: 0.03 },
    { zh: '專家', lo: 180, hi: 350, err: 0.01 }
  ];
  // 人格：speed 反應倍率、err 失誤倍率、early 提前亂拍傾向、calm 越後面越穩
  var PERSONAS = [
    { id: 'genki', zh: '元氣型', speed: 0.9, err: 1.2, early: 0.3 },
    { id: 'tsundere', zh: '傲嬌型', speed: 0.95, err: 1.0, early: 0.15 },
    { id: 'kuudere', zh: '三無型', speed: 1.05, err: 0.55, early: 0 },
    { id: 'tennen', zh: '天然呆', speed: 1.15, err: 1.5, early: 0.6 },
    { id: 'cool', zh: '冷靜型', speed: 1.0, err: 0.7, early: 0.05 },
    { id: 'gentle', zh: '溫柔型', speed: 1.1, err: 0.9, early: 0.1 }
  ];
  var WINDOW = { casual: 2600, standard: 1900, fast: 1300 };   // 跟 HPEngine.PACE 的拍牌時限一致
  var BY = {}; PERSONAS.forEach(function (p) { BY[p.id] = p; });

  function prof(lv, persona) { var L = LEVELS[Math.max(1, Math.min(5, +lv || 3))], P = BY[persona] || BY.cool; return { lv: Math.max(1, Math.min(5, +lv || 3)), L: L, P: P }; }

  /** 從公開資訊判斷「現在該不該拍」（跟真人一樣只看桌上） */
  function shouldSlap(v) {
    var t = v.top, c = t[t.length - 1], r = v.rules; if (!c) return false;
    if (c.joker) return true;
    if (c.sp) return c.sp === 'beat';
    var call = v.lastCall;
    if (c.r === call) return true;
    var p1 = t[t.length - 2], p2 = t[t.length - 3];
    if (r.double && p1 && p1.r >= 1 && p1.r === c.r) return true;
    if (r.sandwich && p2 && p2.r >= 1 && p2.r === c.r) return true;
    if (r.suit && p1 && p2 && p1.r >= 1 && p2.r >= 1 && p1.s === c.s && p2.s === c.s) return true;
    return false;
  }
  function near(v) {
    var t = v.top, c = t[t.length - 1]; if (!c || c.r < 1) return c && c.sp === 'fake' ? 1 : 0;
    var d = Math.abs(c.r - v.lastCall); return d === 1 || d === 12 ? 1 : 0;
  }

  function react(v, pr, rnd) {
    rnd = rnd || Math.random;
    var L = pr.L, P = pr.P, hit = shouldSlap(v);
    var memo = v.rules.call === 'full' ? 2.2 : v.rules.call === 'memory' ? 1.3 : 1;   // 看不到喊數時比較容易出錯
    var base = L.lo + (L.hi - L.lo) * rnd(), ms = base * P.speed * (0.92 + rnd() * 0.16);
    var err = Math.min(0.6, L.err * P.err * memo);
    // 快節奏的房間大家都會跟著緊張起來：反應太慢的人多半會硬擠進時限內（偶爾還是來不及）
    var win = WINDOW[v.rules.pace] || 1900;
    if (ms > win * 0.85 && rnd() < 0.8) ms = win * (0.55 + rnd() * 0.3);
    if (hit) {
      if (rnd() < err * 0.35) return { slap: false, ms: 0 };          // 恍神：這次沒反應
      if (rnd() < err) ms *= 1.5 + rnd() * 0.6;                        // 慢半拍
      return { slap: true, ms: Math.round(ms) };
    }
    // 不該拍：數字很接近、或是假心跳時比較容易手滑；天然呆偶爾提前亂拍
    var slip = err * (0.5 + near(v) * 1.6 + P.early * 0.6);
    if (rnd() < slip) return { slap: true, ms: Math.round(ms * (0.75 + rnd() * 0.3)) };
    return { slap: false, ms: 0 };
  }
  function flipDelay(pr, pace, rnd) { rnd = rnd || Math.random; var b = { casual: 1150, standard: 780, fast: 480 }[pace] || 780; return Math.round(b * (0.75 + rnd() * 0.5)); }

  var LINES = {
    genki: { fast: ['最快的是我！', '嘿嘿，手比眼睛快～', '看到沒有！'], last: ['欸欸欸我明明有拍！', '再來再來！'], miss: ['啊——手滑了！', '我太興奮了啦'], joker: ['兔子小丑出來了！', '哇！鬼牌！'], pass: ['我過關啦！', '耶——空手過關！'], win: ['冠軍是我的！'], lose: ['下一局我一定贏！'], collect: ['好多牌……沒關係！'], cheer: ['衝衝衝！', '心跳好快！'] },
    tsundere: { fast: ['哼，這種程度而已。', '才、才不是剛好！'], last: ['剛剛那張不算！', '我只是讓你們一下。'], miss: ['那是熱身……', '不准笑！'], joker: ['什麼鬼東西啊……', '兔子？哼。'], pass: ['哼，我先走了。'], win: ['贏了也沒什麼好高興的……才怪。'], lose: ['這次只是運氣不好！'], collect: ['……給我記住。'], cheer: ['專心點。'] },
    kuudere: { fast: ['……預料之中。', '反應時間正常。'], last: ['這次判斷慢了。', '……記下來了。'], miss: ['……誤判。', '是視覺干擾。'], joker: ['鬼牌。重置。'], pass: ['過關。'], win: ['勝率符合預期。'], lose: ['樣本數不足。'], collect: ['牌堆增加。'], cheer: ['注意喊數。'] },
    tennen: { fast: ['咦？我拍到了耶～', '欸嘿嘿'], last: ['咦，大家好快喔……', '我還在看牌'], miss: ['咦？不是嗎？', '我以為是那張……'], joker: ['好可愛的兔子～'], pass: ['咦，我過關了嗎？'], win: ['我贏了？好開心～'], lose: ['大家都好厲害喔'], collect: ['牌變好多了耶'], cheer: ['加油加油～'] },
    cool: { fast: ['穩定發揮。', '節奏抓到了。'], last: ['慢了一點。', '下一張注意。'], miss: ['失誤，修正。'], joker: ['小心，鬼牌。'], pass: ['先走一步。'], win: ['謝謝指教。'], lose: ['好對局。'], collect: ['還追得回來。'], cheer: ['別分心。'] },
    gentle: { fast: ['啊，我搶到了。', '剛好看到～'], last: ['沒關係，下次會更快的。', '呼，好緊張'], miss: ['對不起，我太急了……'], joker: ['兔子小丑在笑呢。'], pass: ['我先過關了，大家加油。'], win: ['謝謝大家陪我玩。'], lose: ['大家都好棒。'], collect: ['慢慢來就好。'], cheer: ['大家冷靜一點喔'] }
  };
  function line(persona, kind, rnd) { rnd = rnd || Math.random; var b = (LINES[persona] || LINES.cool)[kind] || []; return b.length ? b[Math.floor(rnd() * b.length)] : ''; }
  function guess(text, id) {
    var t = String(text || '');
    if (/傲嬌|嘴硬|哼/.test(t)) return 'tsundere';
    if (/三無|冷淡|面無表情|沉默寡言/.test(t)) return 'kuudere';
    if (/天然|迷糊|呆/.test(t)) return 'tennen';
    if (/元氣|活潑|開朗|熱情/.test(t)) return 'genki';
    if (/溫柔|體貼|善良/.test(t)) return 'gentle';
    if (/冷靜|理性|成熟/.test(t)) return 'cool';
    var h = 0; String(id || t).split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; });
    return PERSONAS[h % PERSONAS.length].id;
  }

  var API = { LEVELS: LEVELS, PERSONAS: PERSONAS, prof: prof, shouldSlap: shouldSlap, react: react, flipDelay: flipDelay, line: line, guess: guess };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else G.HPAI = API;
})(typeof window !== 'undefined' ? window : this);
