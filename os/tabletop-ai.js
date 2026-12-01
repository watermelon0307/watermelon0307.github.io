/* WARMTH OS · 桌遊共用的「AI 玩家個性」（os/tabletop-ai.js）
 *
 * 給狼人殺、大富翁與之後的桌遊共用：同一位角色坐上哪一張桌子，個性都是同一套。
 * 一般 <script> 載入後是 window.TabletopAI；Node 也能直接 require（測試用）。不呼叫任何 API、不讀寫任何角色資料。
 *
 * ── 個性從哪裡來 ────────────────────────────────────────────────────────────────
 *  TabletopAI.profile(character, difficulty, salt) → profile
 *    character：角色庫的角色（{ id, name, data:{ persona, personality, occupation, tagline, speech:{ notes, catchphrases }, voice } }），
 *               或臨時的來賓（{ name, persona, notes, catch, guest:true }）。
 *    difficulty：'easy'｜'normal'｜'hard'｜'expert'（預設 normal）。難度只改能力值與失誤率，不改個性。
 *    salt：同一局用同一個字串（例如對局 id），同一位角色在同一局的結果固定；換一局會有一點點不同。
 *    回傳：{ id, name, guest, persona, notes, occupation, catch[], voice,
 *            styles:{ 風格: 權重 }（12 種，加起來 1）、top:[最明顯的 2–3 種風格]、
 *            ab:{ logic, expression, observe, memory, team, adapt, risk, judge }（8 項能力，15–99）、
 *            temper:{ risk, patience, talk, compete, generous, stubborn, bluff, focus }（8 項氣質，0–1，給各種遊戲換算自己的參數）、
 *            diff, seed }
 *    styles／top／ab／seed 的算法與狼人殺原本的 WWAI.profile 完全相同（同樣的關鍵字、同樣的亂數順序），
 *    所以狼人殺之後改用這裡的 profile，行為不會變；temper 是新加的，不影響前面那些欄位。
 *
 * ── 風格與能力 ────────────────────────────────────────────────────────────────
 *  TabletopAI.STYLES      12 種風格：logic 邏輯分析、intuition 直覺判斷、leader 主導、quiet 寡言、observer 觀察、cautious 保守、
 *                         risky 冒險、humor 幽默、follower 跟隨、contrarian 反骨、novice 新手、expert 專家（各有 zh、note、kw 關鍵字）
 *  TabletopAI.ABILITIES   8 項能力；TabletopAI.DIFFICULTY 四個難度（base 基礎能力、err 失誤率、noise、jump）
 *  TabletopAI.has(profile, style)／.weight(profile, style)   這位角色有沒有某種風格／有多明顯（主要風格 1、次要 0.6、沒有 0）
 *  TabletopAI.describe(profile) → '邏輯分析型、寡言型'      給介面顯示或放進提示詞
 *
 * ── 做決定 ────────────────────────────────────────────────────────────────────
 *  TabletopAI.rng(seed)／.hash(str)／.rngFor(profile, ...tags)   可重現的亂數（同一位角色＋同樣的 tag 一定得到同一串）
 *  TabletopAI.choose(profile, options, score, { ability, r, sharp }) → 選中的那一個
 *      score(option) 給每個選項打分數（越高越好）。能力越高、難度越高，越常選到分數最高的；否則會「看走眼」。
 *      ability：這個決定靠哪一項能力（預設 judge）；sharp：分數差距放大幾倍（預設 1）。
 *  TabletopAI.slip(profile, ability, r) → true 表示這次失誤（給「該不該看漏」這類是非題）
 *  TabletopAI.thinkTime(profile, weight) → 毫秒      這位角色「想一下」要多久（寡言、保守的人久一點；冒險、主導的人快）。weight 0…1＝這個決定有多難
 *
 * ── 說話 ──────────────────────────────────────────────────────────────────────
 *  TabletopAI.say(profile, event, ctx, r) → 一句短台詞（不呼叫語言模型）
 *      event：join 入座｜turn 輪到我｜think 思考中｜good 好運｜bad 壞運｜gain 得利｜loss 失利｜win 贏了｜lose 輸了｜
 *             praise 稱讚別人｜tease 嗆別人｜wait 等別人｜pass 放棄／略過｜risk 冒險一搏
 *      ctx：{ name:對象的名字, amount:數字, thing:東西 }，台詞裡的 {name}／{amount}／{thing} 會被換掉；沒給就挑不需要它的句子。
 *      有口頭禪的角色，偶爾會直接用口頭禪。
 *  TabletopAI.promptBlock(profile, { game }) → 給語言模型的人設段落（人格、說話方式、口頭禪、遊戲風格）
 *  TabletopAI.EVENTS       上面那些 event 的名單
 *
 * ── 換算成各個遊戲的參數 ──────────────────────────────────────────────────────
 *  TabletopAI.forTycoon(profile) → { persona:'bold'|'thrifty'|'smart'|'chill'（最接近的內建個性，沿用大富翁原本的台詞與判斷）,
 *                                    reserve（想留在手上的現金）, bias（-0.2…0.4，越大越敢買）, upMax（一次最多升幾級）,
 *                                    puzzle（答對機率）, style（給提示詞的一句個性描述） }
 *  TabletopAI.forWerewolf(profile) → profile 本身（狼人殺直接用 styles／top／ab）
 *  TabletopAI.register(game, fn)／.forGame(game, profile)       之後的新遊戲把自己的換算方式掛上來
 */
(function (root) {
  'use strict';

  // ---------- 可重現的亂數（與 werewolf-engine.js 相同的演算法：FNV-1a 與 mulberry32） ----------
  function hash(s) {
    s = String(s);
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function rng(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function round3(v) { return Math.round(v * 1000) / 1000; }

  // ---------- 風格、能力、難度（與狼人殺企劃 5.2／5.3 相同） ----------
  var STYLES = [
    { id: 'logic', zh: '邏輯分析型', note: '仔細分析發言及投票矛盾', kw: /(理性|冷靜|精準|分析|邏輯|嚴謹|工程|建築|醫師|醫生|律師|研究|教授|數學|理科|科學|仿生|程式)/ },
    { id: 'intuition', zh: '直覺判斷型', note: '根據整體對局印象形成懷疑', kw: /(直覺|感性|藝術|浪漫|敏感|靈感|音樂|畫|詩|夢)/ },
    { id: 'leader', zh: '主導型', note: '積極組織討論與提出歸票', kw: /(領導|強勢|霸道|總裁|隊長|主唱|老闆|指揮|自信|威嚴|主導|總監|CEO|社長)/i },
    { id: 'quiet', zh: '寡言型', note: '發言簡短，重視關鍵資訊', kw: /(話少|寡言|沉默|冷淡|內向|安靜|簡短|句號|清冷|淡然|不多話)/ },
    { id: 'observer', zh: '觀察型', note: '通常先聆聽，再提出質疑', kw: /(觀察|細心|敏銳|記得|留意|心細|洞察|偵探)/ },
    { id: 'cautious', zh: '保守型', note: '證據不足時不急著下結論', kw: /(溫柔|穩重|謹慎|慢條斯理|保守|成熟|沉穩|耐心|守護)/ },
    { id: 'risky', zh: '冒險型', note: '願意嘗試高風險遊戲策略', kw: /(冒險|大膽|直球|衝動|熱血|叛逆|狂|野|賭|刺激)/ },
    { id: 'humor', zh: '幽默型', note: '用較輕鬆的方式參與討論', kw: /(幽默|搞笑|毒舌|調皮|冷幽默|機智|玩笑|逗|開朗|活潑)/ },
    { id: 'follower', zh: '跟隨型', note: '容易受到較有說服力的發言影響', kw: /(乖|聽話|依賴|小狗|跟班|黏人|單純|順從|好說話)/ },
    { id: 'contrarian', zh: '反骨型', note: '經常提出與多數玩家不同的意見', kw: /(反骨|叛逆|毒舌|唱反調|傲嬌|嘴硬|不服)/ },
    { id: 'novice', zh: '新手型', note: '可能誤解資訊或形成錯誤推論', kw: /(新手|天然|迷糊|笨拙|小白|懵|呆萌|天真)/ },
    { id: 'expert', zh: '專家型', note: '綜合多輪行動與不同身份假設', kw: /(專家|博學|資深|天才|神|守護神|大師|老練|經驗|策略)/ }
  ];
  var STYLE = {}; STYLES.forEach(function (s) { STYLE[s.id] = s; });
  var ABILITIES = [
    { id: 'logic', zh: '邏輯推理' }, { id: 'expression', zh: '語言表達' }, { id: 'observe', zh: '細節觀察' }, { id: 'memory', zh: '資訊記憶' },
    { id: 'team', zh: '團隊協作' }, { id: 'adapt', zh: '臨場應變' }, { id: 'risk', zh: '冒險傾向' }, { id: 'judge', zh: '綜合判斷' }
  ];
  var DIFFICULTY = {
    easy: { id: 'easy', zh: '入門', en: 'NOVICE', base: 46, err: 0.2, noise: 0.7, jump: 0.08, note: '常看漏資訊、容易跟風，偶爾投錯。' },
    normal: { id: 'normal', zh: '標準', en: 'STANDARD', base: 63, err: 0.12, noise: 0.6, jump: 0.35, note: '會用查驗與票型推理，偶有失誤。' },
    hard: { id: 'hard', zh: '困難', en: 'HARD', base: 77, err: 0.06, noise: 0.36, jump: 0.62, note: '狼人會悍跳預言家、帶節奏；好人會抓矛盾。' },
    expert: { id: 'expert', zh: '專家', en: 'EXPERT', base: 88, err: 0.025, noise: 0.2, jump: 0.75, note: '綜合多輪票型與身份假設，狼人會倒鉤。' }
  };
  var STYLE_AB = {
    logic: { logic: 12, judge: 6 }, intuition: { judge: 4, logic: -6, adapt: 4 }, leader: { expression: 12, risk: 6, team: 4 }, quiet: { expression: -10, observe: 8 },
    observer: { observe: 12, memory: 6 }, cautious: { risk: -14, judge: 4 }, risky: { risk: 16, adapt: 6 }, humor: { expression: 6, adapt: 6 },
    follower: { team: 10, logic: -6 }, contrarian: { team: -10, adapt: 4 }, novice: { logic: -14, judge: -12, memory: -8 }, expert: { logic: 10, memory: 10, judge: 10 }
  };
  /* 氣質：每種風格往哪個方向推多少（-1…1）。八個軸都是 0…1，0.5 是中間。
     risk 敢不敢賭｜patience 沉不沉得住氣｜talk 話多不多｜compete 好不好勝｜generous 大不大方｜stubborn 固不固執｜bluff 會不會虛張聲勢｜focus 專不專心 */
  var TEMPER = ['risk', 'patience', 'talk', 'compete', 'generous', 'stubborn', 'bluff', 'focus'];
  var STYLE_TEMPER = {
    logic: { patience: 0.3, focus: 0.5, talk: -0.1, bluff: -0.1, risk: -0.1 },
    intuition: { risk: 0.2, patience: -0.2, focus: -0.2, generous: 0.1 },
    leader: { compete: 0.5, talk: 0.4, stubborn: 0.3, risk: 0.2, bluff: 0.2 },
    quiet: { talk: -0.6, patience: 0.3, focus: 0.2 },
    observer: { patience: 0.4, focus: 0.4, talk: -0.2 },
    cautious: { risk: -0.6, patience: 0.4, generous: 0.1, bluff: -0.3 },
    risky: { risk: 0.7, patience: -0.4, compete: 0.3, bluff: 0.3 },
    humor: { talk: 0.5, generous: 0.3, bluff: 0.2, focus: -0.2 },
    follower: { stubborn: -0.6, generous: 0.3, compete: -0.3, risk: -0.1 },
    contrarian: { stubborn: 0.6, bluff: 0.2, generous: -0.2, compete: 0.2 },
    novice: { focus: -0.4, bluff: -0.3, patience: -0.1 },
    expert: { focus: 0.4, patience: 0.2, bluff: 0.3, compete: 0.2 }
  };

  /** 角色 → AI 玩家的個性（同一個角色＋同一個 salt 會得到相同結果） */
  function profile(ch, diffId, salt) {
    ch = ch || {};
    var d = ch.data || {}, sp = d.speech || {};
    var diff = DIFFICULTY[diffId] || DIFFICULTY.normal;
    var pers = typeof d.personality === 'string' ? d.personality : '';
    var persona = String(d.persona || pers || ch.persona || '').slice(0, 300);
    var notes = String(sp.notes || ch.notes || '').slice(0, 200);
    var text = [persona, pers, notes, String(d.tagline || ''), String(d.occupation || ''), String(ch.tagline || '')].join(' ');
    var seed = hash((ch.id || ch.name || 'guest') + '|' + (salt || ''));
    var r = rng(seed);
    // 以下到 ab 為止，亂數的取用順序必須與 WWAI.profile 一模一樣
    var w = {};
    STYLES.forEach(function (s) { w[s.id] = 0.12 + r() * 0.35 + (s.kw.test(text) ? 0.9 : 0); });
    if (diff.id === 'easy') w.novice += 0.5;
    if (diff.id === 'expert') w.expert += 0.5;
    if (diff.id !== 'easy') w.novice *= 0.4;
    var top = STYLES.map(function (s) { return s.id; }).sort(function (a, b) { return w[b] - w[a]; }).slice(0, 3);
    if (w[top[2]] < 0.7) top = top.slice(0, 2);
    var tot = 0; Object.keys(w).forEach(function (k) { tot += w[k]; });
    Object.keys(w).forEach(function (k) { w[k] = round3(w[k] / tot); });
    var ab = {};
    ABILITIES.forEach(function (a) {
      var v = diff.base + (r() - 0.5) * 16;
      top.forEach(function (s, i) { v += ((STYLE_AB[s] || {})[a.id] || 0) * (i === 0 ? 1 : 0.6); });
      ab[a.id] = Math.round(clamp(v, 15, 99));
    });
    var cp = Array.isArray(sp.catchphrases) ? sp.catchphrases : (Array.isArray(ch.catch) ? ch.catch : []);
    // 氣質：另外一條亂數（不影響上面的結果），由最明顯的幾種風格決定方向，再加一點個人差異
    var r2 = rng(hash(seed + '|temper')), temper = {};
    TEMPER.forEach(function (k) {
      var v = 0.5 + (r2() - 0.5) * 0.16;
      top.forEach(function (s, i) { v += ((STYLE_TEMPER[s] || {})[k] || 0) * (i === 0 ? 0.5 : 0.3); });
      temper[k] = round3(clamp(v, 0.02, 0.98));
    });
    temper.risk = round3(clamp(temper.risk * 0.7 + (ab.risk / 100) * 0.3, 0.02, 0.98));        // 冒險的氣質也看能力值裡的「冒險傾向」
    return {
      id: ch.id || null, name: String(ch.name || '玩家').slice(0, 16), guest: !!ch.guest, persona: persona, notes: notes,
      occupation: String(d.occupation || ch.occupation || '').slice(0, 60),
      catch: cp.filter(function (x) { return typeof x === 'string' && x.trim() && x.length <= 16; }).slice(0, 4),
      voice: d.voice || null, styles: w, top: top, ab: ab, temper: temper, diff: diff.id, seed: seed
    };
  }
  function has(prof, s) { return !!prof && prof.top.indexOf(s) >= 0; }
  function weight(prof, s) { return has(prof, s) ? (prof.top[0] === s ? 1 : 0.6) : 0; }
  function describe(prof) { return (prof && prof.top || []).map(function (s) { return STYLE[s] ? STYLE[s].zh : s; }).join('、'); }

  // ---------- 做決定 ----------
  function rngFor(prof) {
    var parts = Array.prototype.slice.call(arguments, 1);
    return rng(hash((prof ? prof.seed : 0) + '|' + parts.join('|')));
  }
  function gauss(r) { var u = r() || 1e-9, v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  /** 這次會不會失誤：難度的失誤率，乘上能力（能力 50 時不變，99 時約剩三成，20 時約 1.7 倍） */
  function slip(prof, ability, r) {
    var diff = DIFFICULTY[prof && prof.diff] || DIFFICULTY.normal, a = prof && prof.ab ? prof.ab[ability || 'judge'] : 60;
    var p = diff.err * clamp(1.9 - a / 55, 0.3, 1.8);
    return (r || Math.random)() < p;
  }
  /** 從選項裡挑一個：分數加上「看走眼」的雜訊再比大小。能力高、難度高的人雜訊小，幾乎都選到最好的 */
  function choose(prof, options, score, o) {
    o = o || {};
    if (!options || !options.length) return null;
    if (options.length === 1) return options[0];
    var r = o.r || Math.random, diff = DIFFICULTY[prof && prof.diff] || DIFFICULTY.normal, a = prof && prof.ab ? prof.ab[o.ability || 'judge'] : 60;
    var vals = options.map(function (x, i) { return +score(x, i) || 0; });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), span = (hi - lo) || 1;
    var sigma = diff.noise * clamp(1.6 - a / 70, 0.25, 1.5) / (o.sharp || 1);                   // 以「最高與最低分的差距」為單位
    var best = 0, bv = -Infinity;
    for (var i = 0; i < options.length; i++) { var v = (vals[i] - lo) / span + gauss(r) * sigma * 0.5; if (v > bv) { bv = v; best = i; } }
    return options[best];
  }
  /** 想一下要多久（毫秒）。weight 0…1：這個決定有多難 */
  function thinkTime(prof, w, r) {
    var t = prof && prof.temper ? prof.temper : { patience: 0.5, risk: 0.5, talk: 0.5 };
    var base = 700 + 1500 * clamp(w == null ? 0.5 : w, 0, 1);
    var k = 0.65 + t.patience * 0.8 - t.risk * 0.25;
    return Math.round(base * clamp(k, 0.45, 1.5) * (0.85 + (r || Math.random)() * 0.3));
  }

  // ---------- 說話（不呼叫語言模型的短台詞；每種風格各自的語氣） ----------
  var EVENTS = ['join', 'turn', 'think', 'good', 'bad', 'gain', 'loss', 'win', 'lose', 'praise', 'tease', 'wait', 'pass', 'risk'];
  /* 每種風格、每個事件兩三句。{name}＝對象、{amount}＝數字、{thing}＝東西；沒有對應資料時會挑不含那個記號的句子。 */
  var LINES = {
    logic: {
      join: ['我先看一下規則。', '入座了，開始吧。'], turn: ['輪到我了。', '我想好了。'], think: ['讓我算一下。', '等等，這裡有兩種走法。'],
      good: ['在預期之內。', '機率站在我這邊。'], bad: ['只是機率問題。', '這一步的期望值其實不差。'], gain: ['進帳 {amount}，記下來。', '這筆划算。'],
      loss: ['少了 {amount}，還能接受。', '損失在可控範圍。'], win: ['結果符合推算。', '贏了，謝謝各位。'], lose: ['我回去檢討哪一步算錯了。', '輸了，下一局再來。'],
      praise: ['{name} 這步走得很合理。', '這個判斷是對的。'], tease: ['{name}，你那步的理由是什麼？', '這樣走不太合理吧。'], wait: ['不急，慢慢想。', '我等你。'],
      pass: ['這次不划算，略過。', '我先不動。'], risk: ['算過了，值得一試。', '勝率過半，上。']
    },
    intuition: {
      join: ['今天感覺會很順。', '我來了，坐哪裡都好。'], turn: ['換我了，憑感覺走。', '嗯……就這個。'], think: ['我有種說不上來的感覺。', '等一下，讓我感覺一下。'],
      good: ['我就知道會這樣。', '今天的手氣是對的。'], bad: ['剛剛就覺得不太妙……', '啊，果然。'], gain: ['{amount}！心情都亮起來了。', '好像被眷顧了。'],
      loss: ['{amount} 就這樣飛走了。', '有點可惜呢。'], win: ['感覺從一開始就對了。', '贏了耶，像做夢一樣。'], lose: ['這局的氣氛不在我這邊。', '輸了，但過程很美。'],
      praise: ['{name} 剛剛那一下好漂亮。', '這步有靈氣。'], tease: ['{name}，你是不是在緊張？', '我覺得你在裝鎮定喔。'], wait: ['慢慢來，我看看窗外。', '不急。'],
      pass: ['現在不是時候。', '這次我放過它。'], risk: ['直覺說可以。', '賭一次，跟著感覺走。']
    },
    leader: {
      join: ['好，人到齊就開始。', '這桌由我來帶。'], turn: ['看我的。', '該我了，都看好。'], think: ['給我十秒。', '我在排順序。'],
      good: ['照計畫走。', '這就是佈局。'], bad: ['小插曲，不影響大局。', '沒事，下一步補回來。'], gain: ['{amount} 到手。', '收下了，繼續。'],
      loss: ['{amount} 而已，付。', '這筆先記著。'], win: ['結果很清楚了。', '贏得漂亮，辛苦各位。'], lose: ['這局我認。下一局重新來。', '輸了，責任在我。'],
      praise: ['{name}，做得好。', '這步我欣賞。'], tease: ['{name}，動作快一點。', '你確定要這樣走？'], wait: ['時間有限，請。', '想好就下。'],
      pass: ['這個不值得我出手。', '跳過。'], risk: ['機會不等人，上。', '要贏就得敢。']
    },
    quiet: {
      join: ['嗯。', '我坐這裡。'], turn: ['到我了。', '好。'], think: ['……', '等一下。'],
      good: ['不錯。', '可以。'], bad: ['嘖。', '算了。'], gain: ['{amount}。', '收到。'],
      loss: ['{amount}。', '付了。'], win: ['贏了。', '嗯，結束了。'], lose: ['輸了。', '下次。'],
      praise: ['{name}，不錯。', '好棋。'], tease: ['{name}，太慢。', '是嗎。'], wait: ['你慢慢來。', '我等。'],
      pass: ['不要。', '過。'], risk: ['試試。', '就這樣。']
    },
    observer: {
      join: ['我先看大家怎麼玩。', '嗯，我坐這裡看得清楚。'], turn: ['輪到我了，剛才我一直在看。', '我注意到一件事。'], think: ['等等，剛才那一步有點意思。', '我再看一眼。'],
      good: ['果然跟我看到的一樣。', '有跡可循。'], bad: ['我漏看了什麼。', '剛才應該多留意的。'], gain: ['{amount}，剛好補上。', '這筆來得正好。'],
      loss: ['{amount}……我記下了。', '這次是我沒看清楚。'], win: ['把每一步都看在眼裡，就會贏。', '贏了，謝謝大家的破綻。'], lose: ['你們藏得比我想的好。', '輸了，但我看懂了一些事。'],
      praise: ['{name} 那一步很細。', '這個細節抓得好。'], tease: ['{name}，你剛才猶豫了一下。', '我看見你皺眉了。'], wait: ['慢慢來，我正好觀察。', '不急，我在看。'],
      pass: ['先不動，再看一輪。', '這次我只看。'], risk: ['時機到了。', '看了這麼久，該出手了。']
    },
    cautious: {
      join: ['大家好，請多指教。', '我慢慢來，別催我喔。'], turn: ['換我了，我小心一點。', '好，我走穩的。'], think: ['讓我再想一下，別急。', '這步要想清楚。'],
      good: ['呼，還好。', '運氣不錯，謝謝。'], bad: ['沒關係，慢慢補回來。', '唉，下次小心。'], gain: ['{amount}，先存起來。', '穩穩的，很好。'],
      loss: ['{amount}……要省著點了。', '還好有留一些。'], win: ['一步一步來，就到了。', '贏了，謝謝大家。'], lose: ['沒關係，玩得開心就好。', '輸了，下次我再穩一點。'],
      praise: ['{name} 這步很穩。', '這樣走很安全，很好。'], tease: ['{name}，這樣會不會太冒險了？', '你要不要再想想？'], wait: ['慢慢想，不急。', '我等你，沒關係。'],
      pass: ['這次先不要好了。', '保留一點比較安心。'], risk: ['就……試一次看看。', '好吧，偶爾也要勇敢一下。']
    },
    risky: {
      join: ['來了來了！今天玩大的！', '這桌誰最會賭？我要跟他比。'], turn: ['到我了！看好囉！', '來，梭哈的時候到了。'], think: ['等等等等，我在想要不要全押。', '兩條路，我選刺激的那條。'],
      good: ['哈！就說吧！', '手氣來了擋不住！'], bad: ['可惡！再來一次！', '這不算，下一把翻倍。'], gain: ['{amount}！爽啦！', '進帳！繼續加碼！'],
      loss: ['{amount} 而已，輸得起。', '痛快！下一把贏回來。'], win: ['我就說要賭大的！', '贏了！今晚我請客！'], lose: ['輸了也過癮！', '下次我押更大。'],
      praise: ['{name} 這把夠狠，我喜歡。', '有種！'], tease: ['{name}，你敢不敢跟？', '這麼保守怎麼贏。'], wait: ['快點啦，心臟要停了。', '走就對了，別想太多。'],
      pass: ['這個太無聊，不玩。', '不夠刺激，過。'], risk: ['全押！', '不成功便成仁！']
    },
    humor: {
      join: ['各位好，今天我負責搞笑和輸錢。', '有零食嗎？沒有我先走了（坐下）。'], turn: ['到我了？我還以為我是觀眾。', '好，讓專業的來——開玩笑的。'], think: ['我在假裝思考。', '等等，我的腦袋還在開機。'],
      good: ['這一定是我平常有扶老太太過馬路。', '運氣好到我自己都害怕。'], bad: ['我的運氣可能去別桌玩了。', '沒事，我本來就是來陪笑的。'], gain: ['{amount}！可以買很多珍奶了。', '進帳了，謝謝大家的贊助。'],
      loss: ['{amount}，就當繳學費。', '我的錢包剛剛發出了哀號。'], win: ['我贏了？這遊戲是不是壞了。', '感謝對手，感謝運氣，感謝珍奶。'], lose: ['我輸得很有風度吧。', '今天的我是來襯托各位的。'],
      praise: ['{name} 太強了，可以開班授課。', '這步漂亮到我想鼓掌。'], tease: ['{name}，你那步是閉著眼睛走的嗎？', '這步很有創意，我是說很勇敢。'], wait: ['你慢慢想，我先去泡杯茶。', '不急，我頭髮還沒白。'],
      pass: ['我選擇優雅地放棄。', '這題太難，下一題。'], risk: ['人生就是一場豪賭，我先哭一下。', '衝了，墓誌銘我想好了。']
    },
    follower: {
      join: ['大家好，我跟著大家玩。', '可以坐你旁邊嗎？'], turn: ['換我了嗎？那我……跟剛剛一樣好了。', '好，我照大家說的走。'], think: ['大家覺得我該怎麼走？', '嗯……我再想一下下。'],
      good: ['太好了！', '哇，跟著你們果然沒錯。'], bad: ['嗚，怎麼辦。', '沒關係吧？應該沒關係。'], gain: ['{amount}！好開心。', '我也有份耶。'],
      loss: ['{amount}……好心痛。', '嗚，我的錢。'], win: ['我贏了？謝謝大家教我。', '好開心，下次還要一起玩。'], lose: ['輸了也很好玩。', '大家都好厲害。'],
      praise: ['{name} 好厲害喔！', '我要學這一步。'], tease: ['{name}，你這樣大家會生氣喔。', '欸，這樣可以嗎？'], wait: ['你慢慢來，我陪你想。', '不急不急。'],
      pass: ['那我也不要好了。', '我先看看大家怎麼做。'], risk: ['大家都說可以，那我試試。', '好、好吧，我也來。']
    },
    contrarian: {
      join: ['哼，隨便玩玩。', '別指望我配合。'], turn: ['你們都那樣走？那我偏不。', '看好了，換個走法。'], think: ['大家都選那邊，那肯定有問題。', '等等，我要挑沒人走的路。'],
      good: ['看吧，跟你們不一樣才會贏。', '我早就說了。'], bad: ['哼，只是運氣差。', '這不算我的錯。'], gain: ['{amount}，本來就該是我的。', '勉強收下。'],
      loss: ['{amount}？誰稀罕。', '嘖，先借你們放著。'], win: ['所以說，別人云亦云。', '贏了。也沒什麼。'], lose: ['這遊戲的規則有問題。', '哼，下次不會這樣了。'],
      praise: ['{name}……還行啦。', '這步勉強可以。'], tease: ['{name}，你就只會跟著別人走？', '這麼普通的走法也好意思。'], wait: ['想這麼久也不會變聰明。', '隨便你，我無所謂。'],
      pass: ['大家都要？那我不要。', '沒興趣。'], risk: ['你們不敢，我來。', '偏要走這一步。']
    },
    novice: {
      join: ['大家好，我第一次玩，請多包涵。', '這個要怎麼開始呀？'], turn: ['咦，換我了嗎？', '我、我走了喔。'], think: ['等一下，這個是什麼意思？', '嗯……我好像有點搞混。'],
      good: ['咦？這樣是好的嗎？太好了！', '我做對了嗎？'], bad: ['啊，我是不是走錯了？', '對不起，我搞砸了。'], gain: ['{amount}！我賺到了耶。', '這是給我的嗎？'],
      loss: ['{amount}……原來會扣這麼多。', '啊，我不知道會這樣。'], win: ['我贏了？真的假的？', '好像是新手運。'], lose: ['輸了，但我學到好多。', '下次我會更熟一點。'],
      praise: ['{name} 好厲害，可以教我嗎？', '原來可以這樣走！'], tease: ['{name}，你是不是也不太會？', '欸嘿，你也走錯了。'], wait: ['你慢慢來，我也常常想很久。', '沒關係，我等你。'],
      pass: ['我不太懂，先跳過好了。', '這個我不敢。'], risk: ['我不知道會怎樣，但試試看！', '閉著眼睛走了！']
    },
    expert: {
      join: ['好久沒碰到像樣的對手了。', '請多指教，我會認真玩。'], turn: ['這一步，三手之前就想好了。', '到我了。'], think: ['有趣，這個局面有三種收法。', '讓我往後推兩步。'],
      good: ['該來的總會來。', '佈局開始收成了。'], bad: ['無妨，早有備案。', '這也在計算裡。'], gain: ['{amount}，照進度。', '第一階段完成。'],
      loss: ['{amount}，換到位置，值得。', '有捨才有得。'], win: ['承讓。這局各位都下得不錯。', '收官了，謝謝指教。'], lose: ['精彩，是我輕敵了。', '這一局輸得心服。'],
      praise: ['{name} 這手有水準。', '看得出來下過功夫。'], tease: ['{name}，這一步有點可惜。', '再想深一層會更好。'], wait: ['請，慢慢想。', '好的局面值得多想。'],
      pass: ['現在出手太早。', '這裡不必爭。'], risk: ['這不是賭，是算過的險。', '該收網了。']
    }
  };
  function fillLine(t, ctx) {
    return String(t).replace(/\{(\w+)\}/g, function (_, k) { return ctx && ctx[k] != null ? String(ctx[k]) : ''; });
  }
  /** 一句短台詞。r 可帶可重現的亂數（沒帶用 Math.random） */
  function say(prof, event, ctx, r) {
    r = r || Math.random; ctx = ctx || {};
    var top = prof && prof.top && prof.top.length ? prof.top : ['cautious'];
    // 口頭禪：有的話，偶爾直接用（輪到我、思考、好運、壞運這幾種比較自然）
    if (prof && prof.catch && prof.catch.length && ['turn', 'think', 'good', 'bad', 'wait'].indexOf(event) >= 0 && r() < 0.22) return prof.catch[Math.floor(r() * prof.catch.length)];
    var style = top[r() < 0.72 || top.length < 2 ? 0 : 1 + Math.floor(r() * (top.length - 1))];
    var pool = ((LINES[style] || LINES.cautious)[event] || []).filter(function (t) {
      var need = t.match(/\{(\w+)\}/g) || [];
      return need.every(function (k) { return ctx[k.slice(1, -1)] != null && ctx[k.slice(1, -1)] !== ''; });
    });
    if (!pool.length) pool = ((LINES[style] || LINES.cautious)[event] || []).filter(function (t) { return t.indexOf('{') < 0; });
    if (!pool.length) return '';
    return fillLine(pool[Math.floor(r() * pool.length)], ctx);
  }
  /** 給語言模型的人設段落 */
  function promptBlock(prof, o) {
    o = o || {};
    var t = prof.temper || {}, tone = [];
    if (t.talk > 0.66) tone.push('話多'); else if (t.talk < 0.34) tone.push('話很少');
    if (t.risk > 0.66) tone.push('敢賭'); else if (t.risk < 0.34) tone.push('謹慎');
    if (t.compete > 0.68) tone.push('好勝'); if (t.generous > 0.68) tone.push('大方'); if (t.stubborn > 0.68) tone.push('固執'); if (t.patience > 0.7) tone.push('沉得住氣');
    return [
      '【你是誰】' + prof.name + (o.game ? '，正在玩「' + o.game + '」' : ''),
      prof.occupation || prof.persona ? '【角色人格】' + [prof.occupation, prof.persona].filter(Boolean).join('。') : '',
      prof.notes ? '【說話方式】' + prof.notes : '',
      prof.catch && prof.catch.length ? '【口頭禪】' + prof.catch.join('／') + '（偶爾用，不要每句都用）' : '',
      '【遊戲風格】' + describe(prof) + (tone.length ? '；' + tone.join('、') : '')
    ].filter(Boolean).join('\n');
  }

  // ---------- 換算成各個遊戲的參數 ----------
  var GAMES = {};
  function register(game, fn) { GAMES[game] = fn; return API; }
  function forGame(game, prof) { return GAMES[game] ? GAMES[game](prof) : prof; }

  /* 大富翁：原本只有四種內建個性（bold 衝衝衝、thrifty 精打細算、smart 數據控、chill 佛系）。
     這裡依氣質挑最接近的一種（台詞與原本的判斷都能沿用），再把「想留多少現金」「多敢買」換成連續的數值。 */
  var TYCOON_STYLE = {
    bold: '衝動愛炫，看到地就想買，說話很嗨、愛嗆聲', thrifty: '精打細算，喜歡留現金，說話溫柔但很會算',
    smart: '冷靜理性，愛講機率和數字，講話簡短', chill: '隨緣佛系，愛聊天，偶爾講冷笑話'
  };
  function forTycoon(prof) {
    var t = prof.temper, a = prof.ab;
    // 每個軸都看「偏離中間多少」，四種個性才會公平比較（不然專心、邏輯分數普遍偏高，大家都變成數據控）
    var c = function (k) { return t[k] - 0.5; };
    var score = {
      bold: c('risk') * 1.6 + c('compete') * 0.6 - c('patience') * 0.6 + c('talk') * 0.2,
      thrifty: -c('risk') * 1.4 + c('patience') * 0.7 - c('generous') * 0.2,
      smart: c('focus') * 1.0 + (a.logic - 63) / 100 * 1.2 - c('talk') * 0.3,
      chill: c('generous') * 1.0 + c('talk') * 0.5 - c('compete') * 0.8 - c('focus') * 0.3
    };
    var persona = Object.keys(score).sort(function (x, y) { return score[y] - score[x]; })[0];
    var reserve = Math.round((2000 + 11000 * clamp(1.15 - t.risk * 1.3 + t.patience * 0.25, 0, 1)) / 100) * 100;
    var desc = describe(prof);
    return {
      persona: persona,
      reserve: reserve,                                                  // 2000（敢花）…13000（愛留現金）
      bias: round3(clamp((t.risk - 0.5) * 0.8 + (t.compete - 0.5) * 0.2, -0.2, 0.4)),
      upMax: t.risk > 0.62 ? 3 : t.risk < 0.36 ? 1 : 2,
      puzzle: round3(clamp(0.45 + (a.logic + a.judge) / 200 * 0.5, 0.4, 0.92)),
      style: (prof.persona ? prof.persona.slice(0, 60) + '。' : '') + '玩桌遊時是' + desc + '：' + TYCOON_STYLE[persona]
    };
  }
  register('tycoon', forTycoon);
  register('werewolf', function (prof) { return prof; });

  var API = {
    version: '1.0.0',
    STYLES: STYLES, STYLE: STYLE, ABILITIES: ABILITIES, DIFFICULTY: DIFFICULTY, TEMPER: TEMPER, EVENTS: EVENTS, LINES: LINES,
    hash: hash, rng: rng, rngFor: rngFor,
    profile: profile, has: has, weight: weight, describe: describe,
    choose: choose, slip: slip, thinkTime: thinkTime,
    say: say, promptBlock: promptBlock,
    register: register, forGame: forGame, forTycoon: forTycoon, forWerewolf: function (prof) { return prof; }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.TabletopAI = API;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : null);
