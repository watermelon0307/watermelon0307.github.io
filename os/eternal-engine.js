/* 餘溫桌遊俱樂部 · C06 永夜圓桌 ETERNAL NIGHT —— 規則引擎（os/eternal-engine.js）
 * 一般 <script>：window.ENEngine；Node 可以 require。純資料、不碰 DOM、不碰 Math.random（自帶種子亂數，存在局面裡，可以存檔續玩）。
 *
 * 陣營：晨曦 dawn（想點亮星燈）｜永夜 night（想讓黑夜延續）。沒有人會出局，所有人玩到最後。
 *   人數配比（晨曦／永夜）：5→3/2、6→4/2、7→4/3、8→5/3、9→6/3、10→6/4。
 * 身份（牌庫：晨曦 8 張、永夜 6 張）：
 *   A01 星之預言者 prophet：看得到永夜成員（無影君主除外）。
 *   A02 守燈人 keeper：看到兩位「可能的預言者」，其中一位其實是偽星魔女（沒有魔女時只看到預言者）。
 *   A03 白銀騎士 knight：沒有情報。
 *   A04 黎明信使 herald：一局一次，查看一位玩家的陣營（從第二座星燈開始可用，結果只有自己知道）。
 *   B01 終幕裁決者 judge：晨曦點亮三盞星燈後，猜一次誰是預言者，猜中永夜逆轉獲勝。
 *   B02 偽星魔女 witch：在守燈人的情報裡偽裝成預言者。
 *   B03 無影君主 sovereign：不會出現在預言者的情報裡。
 *   B04 失序幽靈 ghost：不認識其他永夜成員，其他永夜成員也認不出他（預言者看得到）。
 *   B05 黑月使徒 apostle：普通的永夜成員。
 *   永夜成員（幽靈除外）互相認識，只知道彼此是永夜，不知道對方是哪一張牌。
 * 任務人數（第四座星燈在 7 人以上需要兩張失敗牌才算失敗）：
 *   5→2/3/2/3/3、6→2/3/4/3/4、7→2／3／3／4＊／4、8～10→3／4／4／5＊／5
 * 流程：每座星燈（任務）
 *   （永夜失序／星燈遠征）抽事件卡 → 隊長選人 → 依序發言 →（補充發言）→ 全員同時投票（過半贊成才出發）
 *   → 否決：王冠交給下一位，同一座星燈連續否決 5 次＝永夜勝
 *   → 通過：隊員秘密交任務牌（晨曦只能交成功）→ 只公布成功與失敗的張數 → 王冠交給下一位
 *   三盞點亮 → 終幕裁決者猜預言者（猜中＝永夜勝，猜錯＝晨曦勝）；三盞熄滅＝永夜勝。
 *
 * API
 *   create({ n, mode, rules?, seed?, roles?:[…n 個身份], fixed?:{ 座位: 身份 }, leader? }) → state
 *   apply(state, seat, action) → { ok, code?, events:[…] }   會直接改 state；seat −1＝系統（計時器）
 *     pick { team:[座位…] }（隊長／雙重王冠的副隊長）｜yield（圓桌裂痕：放棄這次組隊權）
 *     say { text, tags? }｜pass（輪到的人）　talk { text, tags? }（補充發言：有名額的人）　endTalk（系統）
 *       tags＝這句話點名了誰、懷疑或信任 [{ seat, pol }]，讓 AI 不用猜文字的意思（真人的話由介面用 ENAI.mentions 讀出來）
 *     vote { approve }（每個人）　quest { success }（隊員；晨曦只能交成功）
 *     mark { target }（黑月審判／群星見證：每人點一個人）　note { text }（月下獨白：私人筆記）
 *     check { target }（黎明信使，一局一次）　hint { target }（終幕前永夜同伴給裁決者建議）　guess { target }（終幕裁決者）
 *     系統：timeout（目前該動的人逾時：選人→自動補人、發言→沉默、投票→贊成、任務→成功、點名→略過、筆記→空白、裁決→隨機）
 *   view(state, seat) → 這個席位看得到的局面（seat −1 是觀戰者；遊戲結束後公開全部）
 *   redact(event, seat) → 這個席位看得到的事件（null＝完全看不到）
 *   legal(state, seat) → 這個席位現在能做的動作名稱
 *   actor(state) → 現在輪到誰（選人、發言、裁決），同時行動的階段回傳 −1；pending(state) → 還沒動作的席位
 *   reveal(state) → 全部身份（觀戰上帝視角、賽後復盤用）
 *   defaultRoles(n, rules) / checkRoles(n, roles) / ROLES / EVENTS / QUESTS / MODES / SPLIT / SIZES
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ENEngine = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ROLES = {
    prophet: { id: 'prophet', side: 'dawn', code: 'A01', zh: '星之預言者', en: 'Star Seer', tag: '核心情報', brief: '開局看得到永夜成員（無影君主除外），但必須藏好自己。' },
    keeper: { id: 'keeper', side: 'dawn', code: 'A02', zh: '守燈人', en: 'Lamp Warden', tag: '身份辨識', brief: '看見兩位可能的預言者，其中一位是偽星魔女。' },
    knight: { id: 'knight', side: 'dawn', code: 'A03', zh: '白銀騎士', en: 'Silver Knight', tag: '普通身份', brief: '沒有額外情報，靠發言、投票與任務結果推理。' },
    herald: { id: 'herald', side: 'dawn', code: 'A04', zh: '黎明信使', en: 'Herald of Dawn', tag: '擴充身份', brief: '一局一次，查看指定玩家的陣營（從第二座星燈開始）。' },
    judge: { id: 'judge', side: 'night', code: 'B01', zh: '終幕裁決者', en: 'Final Arbiter', tag: '逆轉勝利', brief: '晨曦點亮三盞星燈後，可以猜一次誰是預言者。' },
    witch: { id: 'witch', side: 'night', code: 'B02', zh: '偽星魔女', en: 'False-Star Witch', tag: '身份混淆', brief: '在守燈人的秘密情報裡偽裝成預言者。' },
    sovereign: { id: 'sovereign', side: 'night', code: 'B03', zh: '無影君主', en: 'Shadowless Sovereign', tag: '情報免疫', brief: '不會出現在預言者的開局情報中。' },
    ghost: { id: 'ghost', side: 'night', code: 'B04', zh: '失序幽靈', en: 'Wraith of Disorder', tag: '獨立行動', brief: '不認識其他永夜成員，也不會被他們認出。' },
    apostle: { id: 'apostle', side: 'night', code: 'B05', zh: '黑月使徒', en: 'Black Moon Apostle', tag: '普通身份', brief: '認得其他永夜同伴，負責干擾任務與混淆推理。' }
  };
  var ROLE_IDS = ['prophet', 'keeper', 'knight', 'herald', 'judge', 'witch', 'sovereign', 'ghost', 'apostle'];
  var DECK = { prophet: 1, keeper: 1, knight: 5, herald: 1, judge: 1, witch: 1, sovereign: 1, ghost: 1, apostle: 2 };
  var SIDE = { dawn: '晨曦', night: '永夜' };
  var SPLIT = { 5: [3, 2], 6: [4, 2], 7: [4, 3], 8: [5, 3], 9: [6, 3], 10: [6, 4] };
  var SIZES = { 5: [2, 3, 2, 3, 3], 6: [2, 3, 4, 3, 4], 7: [2, 3, 3, 4, 4], 8: [3, 4, 4, 5, 5], 9: [3, 4, 4, 5, 5], 10: [3, 4, 4, 5, 5] };
  var QUESTS = [
    { name: '迷霧森林', en: 'MISTY FOREST', text: '穿越永遠停留在午夜的森林，尋找失落的銀色星燈。' },
    { name: '倒影宮殿', en: 'PALACE OF REFLECTIONS', text: '每一面鏡子都映照著不同的世界，只有一面通往真正的出口。' },
    { name: '沉眠教堂', en: 'SUNKEN CATHEDRAL', text: '沉入湖底的教堂依然傳出鐘聲，星燈藏在古老祭壇之中。' },
    { name: '失序鐘塔', en: 'TOWER OF DISORDER', text: '時間在此處失去意義，遠征隊必須重新啟動星辰鐘。' },
    { name: '永夜王座', en: 'THRONE OF ETERNAL NIGHT', text: '最後一座星燈位於王城深處，等待著決定王國命運的人。' }
  ];
  var MODES = {
    classic: { id: 'classic', zh: '經典圓桌', en: 'CLASSIC', note: '標準身份配置，不使用事件卡。最適合第一次來的人。' },
    chaos: { id: 'chaos', zh: '永夜失序', en: 'NIGHTFALL CHAOS', note: '每座星燈開始時隨機抽一張特殊事件卡，7 人以上加入黎明信使。' },
    story: { id: 'story', zh: '星燈遠征', en: 'STARLAMP EXPEDITION', note: '劇情模式：五個章節各有主題事件與城堡探索，結局依照過程而不同。' },
    custom: { id: 'custom', zh: '自訂規則', en: 'CUSTOM', note: '自己決定身份配置、事件卡、匿名投票與補充發言。' }
  };
  var MODE_IDS = ['classic', 'chaos', 'story', 'custom'];

  // 事件卡：when＝最早可以出現的星燈（0 起算）；fx 是這一輪的規則變化
  var EVENTS = [
    { code: 'E01', name: '血色月蝕', text: '本輪投票改為匿名，只公布票數。', fx: { anon: true } },
    { code: 'E02', name: '沉默鐘聲', text: '本輪第一次發言，每人限時 15 秒。', fx: { firstLimit: 15 } },
    { code: 'E03', name: '王冠易主', text: '王冠立刻順延給下一位玩家。', fx: { shift: true } },
    { code: 'E04', name: '破碎契約', text: '第一份組隊名單會被撕毀，隊長必須重新選擇。', fx: { torn: true } },
    { code: 'E05', name: '星辰逆行', text: '本輪發言順序反轉，隊長最後發言。', fx: { order: 'reverse' } },
    { code: 'E06', name: '迷霧降臨', text: '本輪投票者身份暫不公開，星燈結果揭曉後才公布。', fx: { anon: 'delay' } },
    { code: 'E07', name: '黎明微光', text: '本輪每人多一次補充發言機會。', fx: { extra: 1 } },
    { code: 'E08', name: '虛假神諭', text: '神諭降下一句謎語。它不指向任何人的真實身份。', fx: { oracle: true } },
    { code: 'E09', name: '雙重王冠', text: '隊長與下一位玩家共同決定隊伍，各選一半。', fx: { co: true } },
    { code: 'E10', name: '時間裂縫', text: '本輪每次發言時間增加 30 秒。', fx: { bonus: 30 } },
    { code: 'E11', name: '無聲契約', text: '本輪先投票，開票後再依序說明投票理由。', fx: { voteFirst: true } },
    { code: 'E12', name: '星燈共鳴', text: '第一次發言後，所有人可以追加一句簡短發言。', fx: { echo: true } },
    { code: 'E13', name: '遺失的信件', text: '隨機重現一句過去的公開發言。', fx: { letter: true }, when: 1 },
    { code: 'E14', name: '黑月審判', text: '每人必須公開指出一位懷疑對象。', fx: { mark: 'accuse' }, when: 1 },
    { code: 'E15', name: '命運迴廊', text: '回顧上一座星燈的隊伍與結果。', fx: { recall: true }, when: 1 },
    { code: 'E16', name: '白銀誓言', text: '隊長必須公開說明組隊理由，不能沉默。', fx: { oath: true } },
    { code: 'E17', name: '月下獨白', text: '每人寫下一條私人推理筆記，賽後復盤時公開。', fx: { note: true }, when: 1 },
    { code: 'E18', name: '星光指引', text: '隨機重播一次過去的公開投票紀錄。', fx: { replay: true }, when: 1 },
    { code: 'E19', name: '倒轉沙漏', text: '本輪由最後一位玩家優先發言。', fx: { order: 'last' } },
    { code: 'E20', name: '圓桌裂痕', text: '本輪隊長可以主動放棄一次組隊權，不算否決。', fx: { yield: true } },
    { code: 'E21', name: '無眠之夜', text: '開啟額外的自由辯論：本輪每人多兩次補充發言。', fx: { extra: 2 } },
    { code: 'E22', name: '王城密會', text: '隨機指定兩位玩家，在投票前公開辯論。', fx: { duel: true } },
    { code: 'E23', name: '群星見證', text: '每人必須公開指出一位信任對象。', fx: { mark: 'trust' }, when: 1 },
    { code: 'E24', name: '最後曙光', text: '隊伍出發前，每位隊員做一次最終陳述。', fx: { final: true } }
  ];
  var EVENT_BY = {}; EVENTS.forEach(function (e) { EVENT_BY[e.code] = e; });
  // 星燈遠征：每一章固定的王國事件（迷霧裡的謎語、鏡中逆行、湖底鐘聲、鐘塔裂縫、王座前的最後曙光）
  var STORY_EVENTS = ['E08', 'E05', 'E02', 'E10', 'E24'];
  var ORACLES = [
    '星光從不說謊，但說話的人會。', '最安靜的燈，不一定最暗。', '鏡子裡的倒影，總比本人早一步轉身。', '月亮沒有缺角，是有人站在它前面。',
    '數過三次的票，第四次還會一樣嗎？', '王冠很重，戴著它的人看不見自己。', '黎明之前，最先醒來的是影子。', '鐘聲響了七下，有一個人假裝只聽見六下。',
    '燭火朝誰傾斜，風就從誰身後吹來。', '真正的星圖，畫在沒有人注意的那一頁。', '最先開口的人，未必最先知道答案。', '夜很長，但它也在等天亮。'
  ];
  // 補充發言名額、發言字數、匿名投票、黎明信使、只有隊長與隊員發言（快速）、黎明信使從第幾座星燈開始（0 起算）
  var RULES = { extra: true, maxLen: 80, anon: false, herald: null, events: null, fast: false, heraldFrom: 1, roles: null };

  // ───────── 亂數：mulberry32，狀態存在局面裡 ─────────
  function rnd(s) {
    var t = (s.rng = (s.rng + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(s, a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd(s) * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function has(a, x) { return a.indexOf(x) >= 0; }

  function mergeRules(mode, r) {
    var o = clone(RULES); r = r || {};
    for (var k in r) if (Object.prototype.hasOwnProperty.call(RULES, k) && r[k] !== undefined) o[k] = r[k];
    if (o.events == null) o.events = mode === 'chaos' ? 'random' : mode === 'story' ? 'story' : false;
    if (mode === 'classic') o.events = false;
    if (o.events === true) o.events = 'random';
    if (o.herald == null) o.herald = mode === 'chaos' || mode === 'story';
    o.maxLen = Math.max(20, Math.min(200, o.maxLen | 0 || 80));
    o.heraldFrom = Math.max(0, Math.min(4, o.heraldFrom | 0));
    return o;
  }

  function defaultRoles(n, rules) {
    var sp = SPLIT[n]; if (!sp) return null;
    var herald = rules && rules.herald;
    var dawn = ['prophet', 'keeper'], night = ['judge', 'witch'];
    if (sp[1] >= 3) night.push('sovereign');
    if (sp[1] >= 4) night.push('ghost');
    while (night.length < sp[1]) night.push('apostle');
    if (herald && n >= 7) dawn.push('herald');
    else if (herald && n < 7) dawn.push('herald');
    while (dawn.length < sp[0]) dawn.push('knight');
    return dawn.concat(night);
  }
  // 自訂配置檢查：人數、陣營比例、牌庫張數；預言者與終幕裁決者要一起出現
  function checkRoles(n, roles) {
    var sp = SPLIT[n]; if (!sp) return { ok: false, code: 'bad-n' };
    if (!Array.isArray(roles) || roles.length !== n) return { ok: false, code: 'bad-count' };
    var c = {}, d = 0, k = 0;
    for (var i = 0; i < roles.length; i++) {
      var r = ROLES[roles[i]]; if (!r) return { ok: false, code: 'bad-role' };
      c[r.id] = (c[r.id] || 0) + 1; if (c[r.id] > DECK[r.id]) return { ok: false, code: 'deck', role: r.id };
      if (r.side === 'dawn') d++; else k++;
    }
    if (d !== sp[0] || k !== sp[1]) return { ok: false, code: 'split', want: sp.slice() };
    if (!!c.prophet !== !!c.judge) return { ok: false, code: 'pair' };
    return { ok: true, counts: c };
  }

  function sideOf(role) { return ROLES[role] ? ROLES[role].side : 'dawn'; }

  // 每個人開局拿到的秘密情報：[{ seat, as }]，as：'night' 永夜成員｜'star' 可能的預言者
  function intelFor(roles, i) {
    var me = roles[i], o = [], j;
    if (me === 'prophet') { for (j = 0; j < roles.length; j++) if (j !== i && sideOf(roles[j]) === 'night' && roles[j] !== 'sovereign') o.push({ seat: j, as: 'night' }); }
    else if (me === 'keeper') { for (j = 0; j < roles.length; j++) if (roles[j] === 'prophet' || roles[j] === 'witch') o.push({ seat: j, as: 'star' }); }
    else if (sideOf(me) === 'night' && me !== 'ghost') { for (j = 0; j < roles.length; j++) if (j !== i && sideOf(roles[j]) === 'night' && roles[j] !== 'ghost') o.push({ seat: j, as: 'night' }); }
    return o;
  }

  function create(o) {
    o = o || {};
    var n = o.n | 0; if (!SPLIT[n]) throw new Error('人數需要 5～10 人');
    var mode = MODES[o.mode] ? o.mode : 'classic';
    var rules = mergeRules(mode, o.rules);
    var s = { v: 1, game: 'eternal', n: n, mode: mode, rules: rules, seed: (o.seed >>> 0) || 1, step: 0, log: [] };
    s.rng = s.seed;
    var list = o.roles || rules.roles;
    if (list) { var ck = checkRoles(n, list); if (!ck.ok) throw new Error('身份配置不合規則：' + ck.code); list = list.slice(); }
    else list = defaultRoles(n, rules);
    // 自選身份：先把指定的身份放到指定座位，其餘洗牌
    var roles = new Array(n), pool = list.slice(), fixed = o.fixed || {}, seat;
    for (seat in fixed) {
      var si = seat | 0, want = fixed[seat], at = pool.indexOf(want);
      if (si >= 0 && si < n && at >= 0 && roles[si] == null) { roles[si] = want; pool.splice(at, 1); }
    }
    shuffle(s, pool);
    for (var i = 0; i < n; i++) if (roles[i] == null) roles[i] = pool.shift();
    s.roles = roles;
    s.sides = roles.map(sideOf);
    s.intel = roles.map(function (r, k) { return intelFor(roles, k); });
    s.inGame = {}; roles.forEach(function (r) { s.inGame[r] = (s.inGame[r] || 0) + 1; });
    s.sizes = SIZES[n].slice();
    s.twoFail = n >= 7 ? 3 : -1;
    s.q = 0; s.attempt = 1; s.leader = o.leader != null && o.leader >= 0 && o.leader < n ? o.leader | 0 : Math.floor(rnd(s) * n);
    s.results = []; s.history = []; s.speeches = []; s.marks = []; s.notes = []; s.hints = []; s.events = [];
    s.team = []; s.co = -1; s.round = null; s.pick = null; s.pass = null; s.free = null; s.vote = null; s.play = null; s.mark = null; s.note = null;
    s.herald = { seat: roles.indexOf('herald'), used: false, target: -1, side: null, q: -1 };
    s.judgeSeat = roles.indexOf('judge'); s.verdict = null;
    s.deck = shuffle(s, EVENTS.map(function (e) { return e.code; }));
    s.phase = 'start'; s.winner = null; s.why = null;
    var ev = [{ t: 'start', n: n, mode: mode, sizes: s.sizes.slice(), twoFail: s.twoFail, inGame: clone(s.inGame), split: SPLIT[n].slice(), leader: s.leader }];
    for (i = 0; i < n; i++) ev.push({ t: 'deal', seat: i, to: [i], secret: { role: roles[i], side: s.sides[i], intel: clone(s.intel[i]) } });
    newQuest(s, ev);
    push(s, ev);
    s.boot = ev;
    return s;
  }

  function push(s, ev) { ev.forEach(function (e) { e.n = s.step++; e.q = e.q != null ? e.q : s.q; s.log.push(e); }); if (s.log.length > 2400) s.log.splice(0, s.log.length - 2400); }
  function next(s, i, d) { if (d == null) d = 1; return ((i + d) % s.n + s.n) % s.n; }
  function successes(s) { return s.results.filter(function (r) { return r.ok; }).length; }
  function failures(s) { return s.results.filter(function (r) { return !r.ok; }).length; }
  function needFails(s, q) { return q === s.twoFail ? 2 : 1; }

  // ───────── 每座星燈開始 ─────────
  function drawEvent(s) {
    if (s.rules.events === 'story') return STORY_EVENTS[s.q];
    if (s.rules.events !== 'random') return null;
    var q = s.q, ok = function (c) {
      var e = EVENT_BY[c]; if ((e.when || 0) > q) return false;
      if (c === 'E18' && !s.history.some(function (h) { return !h.anon; })) return false;
      if (c === 'E13' && !s.speeches.length) return false;
      return true;
    };
    for (var k = 0; k < s.deck.length; k++) if (ok(s.deck[k])) return s.deck.splice(k, 1)[0];
    return null;
  }
  function newQuest(s, ev) {
    s.attempt = 1; s.team = []; s.co = -1;
    s.round = { q: s.q, code: null, fx: {}, done: {}, duel: null, torn: null, firstAttempt: true };
    ev.push({ t: 'quest', q: s.q, name: QUESTS[s.q].name, need: s.sizes[s.q], fails: needFails(s, s.q), leader: s.leader });
    var code = drawEvent(s);
    if (code) {
      var E = EVENT_BY[code], R = s.round; R.code = code; R.fx = clone(E.fx); s.events.push({ q: s.q, code: code });
      var e = { t: 'event', code: code, name: E.name, text: E.text };
      if (R.fx.duel) { var two = shuffle(s, range(s.n)).slice(0, 2); R.duel = two; e.duel = two.slice(); }
      if (R.fx.oracle) { var oi = Math.floor(rnd(s) * ORACLES.length); R.oracle = oi; e.oracle = ORACLES[oi]; }
      ev.push(e);
      if (R.fx.shift) { s.leader = next(s, s.leader); ev.push({ t: 'crown', seat: s.leader, why: 'event' }); }
      if (R.fx.letter && s.speeches.length) { var sp = s.speeches[Math.floor(rnd(s) * s.speeches.length)]; R.letter = sp; ev.push({ t: 'letter', seat: sp.seat, text: sp.text, from: sp.q }); }
      if (R.fx.recall && s.results.length) { var last = s.results[s.results.length - 1]; ev.push({ t: 'recall', from: last.q, team: last.team.slice(), fails: last.fails, ok: last.ok, leader: last.leader }); }
      if (R.fx.replay) {
        var pubs = s.history.filter(function (h) { return !h.anon || h.unveiled; });
        if (pubs.length) { var h = pubs[Math.floor(rnd(s) * pubs.length)]; ev.push({ t: 'replay', from: h.q, attempt: h.a, leader: h.leader, team: h.team.slice(), votes: clone(h.votes), approved: h.approved }); }
      }
    }
    s.phase = 'quest-start';
    if (s.round.fx.note) return startNote(s, ev);
    if (s.round.fx.mark) return startMark(s, ev, s.round.fx.mark);
    startPick(s, ev);
  }
  function range(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }

  function startNote(s, ev) {
    s.phase = 'note'; s.note = { done: {} };
    ev.push({ t: 'phase', phase: 'note' });
  }
  function startMark(s, ev, kind) {
    s.phase = 'mark'; s.mark = { kind: kind, picks: {} };
    ev.push({ t: 'phase', phase: 'mark', kind: kind });
  }
  function afterPre(s, ev) {
    if (s.phase === 'note' && s.round.fx.mark && !s.round.done.mark) return startMark(s, ev, s.round.fx.mark);
    startPick(s, ev);
  }

  // ───────── 組隊 ─────────
  function startPick(s, ev) {
    var R = s.round, need = s.sizes[s.q];
    s.team = []; s.phase = 'pick';
    s.co = R.fx.co ? next(s, s.leader) : -1;
    var first = R.fx.co ? Math.ceil(need / 2) : need;
    s.pick = { by: s.leader, count: first, fixed: [], need: need, canYield: !!(R.fx.yield && !R.done.yield) };
    ev.push({ t: 'pick', leader: s.leader, co: s.co, need: need, count: first, attempt: s.attempt, by: s.leader, torn: R.torn ? R.torn.slice() : null });
  }
  function sameSet(a, b) { if (a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (!has(b, a[i])) return false; return true; }
  function doPick(s, seat, team, ev) {
    var P = s.pick, R = s.round;
    if (!Array.isArray(team)) return 'bad-team';
    var t = [], i;
    for (i = 0; i < team.length; i++) { var x = team[i] | 0; if (x < 0 || x >= s.n || has(t, x) || has(P.fixed, x)) return 'bad-team'; t.push(x); }
    if (t.length !== P.count) return 'size';
    var full = P.fixed.concat(t);
    if (full.length < P.need) {
      // 雙重王冠：隊長選完一半，換副隊長
      s.phase = 'pick2'; s.pick = { by: s.co, count: P.need - full.length, fixed: full, need: P.need, canYield: false };
      ev.push({ t: 'half', by: seat, chosen: t.slice(), fixed: full.slice() });
      ev.push({ t: 'pick', leader: s.leader, co: s.co, need: P.need, count: s.pick.count, attempt: s.attempt, by: s.co, fixed: full.slice() });
      return null;
    }
    full.sort(function (a, b) { return a - b; });
    if (R.torn && R.tornAttempt === s.attempt && sameSet(R.torn, full)) return 'same-as-torn';
    if (R.fx.torn && !R.done.torn) {
      R.done.torn = true; R.torn = full.slice(); R.tornAttempt = s.attempt;
      ev.push({ t: 'team', leader: s.leader, co: s.co, team: full.slice(), attempt: s.attempt, by: seat });
      ev.push({ t: 'torn', team: full.slice() });
      startPick(s, ev);
      return null;
    }
    s.team = full; s.pick = null;
    ev.push({ t: 'team', leader: s.leader, co: s.co, team: full.slice(), attempt: s.attempt, by: seat });
    s.plan = planFor(s);
    advance(s, ev);
    return null;
  }
  function autoPick(s) {
    var P = s.pick, o = [], i = P.by;
    for (var k = 0; k < s.n && o.length < P.count; k++) { var j = next(s, i, k); if (!has(P.fixed, j)) o.push(j); }
    if (s.round.torn && s.round.tornAttempt === s.attempt && sameSet(s.round.torn, P.fixed.concat(o))) {
      // 和被撕毀的名單一樣：最後一位換成下一個人
      for (var m = 0; m < s.n; m++) { var c = next(s, i, P.count + m); if (!has(o, c) && !has(P.fixed, c)) { o[o.length - 1] = c; break; } }
    }
    return o;
  }

  // 一次提案之後要走的階段
  function planFor(s) {
    var R = s.round, f = R.fx, p = [];
    if (f.voteFirst) { p.push('vote', 'reason'); return p; }
    p.push('speak');
    if (f.echo && !R.done.echo) p.push('echo');
    if (f.duel && R.duel && !R.done.duel) p.push('duel');
    if (s.rules.extra || f.extra) p.push('free');
    p.push('vote');
    return p;
  }
  function advance(s, ev) {
    var st = s.plan.shift();
    if (!st) return resolve(s, ev);
    if (st === 'vote') return startVote(s, ev);
    if (st === 'free') return startFree(s, ev);
    startPass(s, ev, st);
  }

  // ───────── 發言 ─────────
  function speakOrder(s, ctx) {
    var R = s.round, L = s.leader, o = [], k;
    if (ctx === 'duel') return [R.duel[0], R.duel[1], R.duel[0], R.duel[1]];
    if (ctx === 'final') return s.team.slice().sort(function (a, b) { return ((a - L + s.n) % s.n) - ((b - L + s.n) % s.n); });
    for (k = 0; k < s.n; k++) o.push(next(s, L, k));
    if (R.fx.order === 'reverse') { o = o.slice(1).reverse(); o.push(L); }
    else if (R.fx.order === 'last') { var last = o.pop(); o.unshift(last); }
    if (s.rules.fast && (ctx === 'speak' || ctx === 'echo')) {
      o = o.filter(function (i) { return i === L || i === s.co || has(s.team, i); });
    }
    return o;
  }
  function startPass(s, ev, ctx) {
    var R = s.round, f = R.fx, limit = 0;
    if (ctx === 'speak' && f.firstLimit && !R.done.limit) { limit = f.firstLimit; R.done.limit = true; }
    if (ctx === 'echo') R.done.echo = true;
    if (ctx === 'duel') R.done.duel = true;
    if (ctx === 'final') R.done.final = true;
    var order = speakOrder(s, ctx);
    s.phase = 'speak';
    s.pass = { ctx: ctx, order: order, idx: 0, limit: limit, bonus: f.bonus || 0, maxLen: ctx === 'echo' ? 24 : s.rules.maxLen, oath: !!(f.oath && (ctx === 'speak' || ctx === 'reason')) ? s.leader : -1 };
    ev.push({ t: 'phase', phase: 'speak', ctx: ctx, order: order.slice(), limit: limit, bonus: s.pass.bonus, maxLen: s.pass.maxLen, duel: ctx === 'duel' ? R.duel.slice() : undefined });
    turn(s, ev);
  }
  function turn(s, ev) {
    var P = s.pass;
    if (P.idx >= P.order.length) { s.pass = null; return advance(s, ev); }
    ev.push({ t: 'turn', seat: P.order[P.idx], ctx: P.ctx, idx: P.idx, of: P.order.length, oath: P.oath === P.order[P.idx] });
  }
  function startFree(s, ev) {
    var f = s.round.fx, quota = (s.rules.extra ? 1 : 0) + (f.extra || 0), left = {};
    if (quota <= 0) return advance(s, ev);
    for (var i = 0; i < s.n; i++) left[i] = quota;
    s.phase = 'free'; s.free = { left: left, quota: quota, said: 0, debate: (f.extra || 0) >= 2 };
    ev.push({ t: 'phase', phase: 'free', quota: quota, debate: s.free.debate });
  }
  function endFree(s, ev, why) { s.free = null; ev.push({ t: 'freeEnd', why: why || 'end' }); advance(s, ev); }
  function cleanText(s, text, max) {
    var t = String(text == null ? '' : text).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    if (t.length > max) t = t.slice(0, max);
    return t;
  }
  // tags：發言裡點名的人與立場 [{ seat, pol:-1 懷疑｜1 信任 }]（AI 從自己的意圖給、真人由介面從文字讀出來；都是公開的發言內容）
  function cleanTags(s, tags, seat) {
    if (!Array.isArray(tags)) return null;
    var o = [];
    for (var i = 0; i < tags.length && o.length < 4; i++) { var t = tags[i] || {}, k = t.seat | 0, p = t.pol > 0 ? 1 : t.pol < 0 ? -1 : 0; if (k >= 0 && k < s.n && k !== seat && p) o.push({ seat: k, pol: p }); }
    return o;
  }
  function record(s, seat, text, ctx, tags) {
    s.speeches.push({ seat: seat, text: text, q: s.q, a: s.attempt, ctx: ctx, tags: tags || null });
    if (s.speeches.length > 800) s.speeches.splice(0, s.speeches.length - 800);
  }

  // ───────── 投票 ─────────
  function startVote(s, ev) {
    var R = s.round;
    s.phase = 'vote';
    var anon = s.rules.anon ? true : R.fx.anon || false;
    s.vote = { ballots: {}, anon: anon };
    ev.push({ t: 'phase', phase: 'vote', team: s.team.slice(), leader: s.leader, co: s.co, attempt: s.attempt, anon: anon });
  }
  function tally(s, ev) {
    var V = s.vote, yes = 0, i, votes = {};
    for (i = 0; i < s.n; i++) { votes[i] = !!V.ballots[i]; if (votes[i]) yes++; }
    var approved = yes * 2 > s.n;
    var h = { q: s.q, a: s.attempt, leader: s.leader, co: s.co, team: s.team.slice(), votes: votes, approve: yes, reject: s.n - yes, approved: approved, anon: V.anon, unveiled: false, code: s.round.code, torn: s.round.torn && s.attempt === s.round.tornAttempt ? s.round.torn.slice() : null };
    s.history.push(h);
    s.vote = null;
    ev.push({ t: 'tally', approve: yes, reject: s.n - yes, approved: approved, attempt: s.attempt, team: s.team.slice(), votes: V.anon ? null : clone(votes), anon: V.anon });
    s.decided = approved ? 'go' : 'next';
    advance(s, ev);
  }
  // 一次提案走完：出發或交出王冠
  function resolve(s, ev) {
    var d = s.decided; s.decided = null;
    if (d === 'go') {
      var R = s.round;
      if (R.fx.final && !R.done.final) { s.plan = []; s.decided = 'quest'; return startPass(s, ev, 'final'); }
      return startQuest(s, ev);
    }
    if (d === 'quest') return startQuest(s, ev);
    // 否決
    if (s.attempt >= 5) { ev.push({ t: 'rejected', attempt: s.attempt, last: true }); return finish(s, 'night', 'rejects', ev); }
    ev.push({ t: 'rejected', attempt: s.attempt });
    s.attempt++; s.round.firstAttempt = false;
    s.leader = next(s, s.leader);
    ev.push({ t: 'crown', seat: s.leader, why: 'pass' });
    startPick(s, ev);
  }

  // ───────── 任務 ─────────
  function startQuest(s, ev) {
    s.phase = 'quest'; s.play = { cards: {} };
    ev.push({ t: 'phase', phase: 'quest', team: s.team.slice(), need: needFails(s, s.q) });
  }
  function questDone(s, ev) {
    var P = s.play, fails = 0, cards = [], plays = {};
    s.team.forEach(function (i) { var ok = !!P.cards[i]; plays[i] = ok; cards.push(ok); if (!ok) fails++; });
    shuffle(s, cards);
    var need = needFails(s, s.q), ok = fails < need;
    var r = { q: s.q, team: s.team.slice(), fails: fails, ok: ok, need: need, leader: s.leader, attempt: s.attempt, cards: cards, plays: plays, code: s.round.code };
    s.results.push(r); s.play = null;
    ev.push({ t: 'result', q: s.q, team: s.team.slice(), success: s.team.length - fails, fails: fails, ok: ok, need: need, cards: cards.slice() });
    if (s.round.fx.anon === 'delay') {
      var list = [];
      s.history.forEach(function (h) { if (h.q === s.q && h.anon === 'delay' && !h.unveiled) { h.unveiled = true; list.push({ attempt: h.a, leader: h.leader, team: h.team.slice(), votes: clone(h.votes), approved: h.approved }); } });
      if (list.length) ev.push({ t: 'unveil', q: s.q, list: list });
    }
    var win = successes(s), lose = failures(s);
    if (lose >= 3) return finish(s, 'night', 'fails', ev);
    if (win >= 3) {
      if (s.judgeSeat >= 0 && s.roles.indexOf('prophet') >= 0) return startJudge(s, ev);
      return finish(s, 'dawn', 'lamps', ev);
    }
    s.leader = next(s, s.leader); s.q++;
    ev.push({ t: 'crown', seat: s.leader, why: 'quest' });
    newQuest(s, ev);
  }

  // ───────── 終幕裁決 ─────────
  function startJudge(s, ev) {
    s.phase = 'judge';
    ev.push({ t: 'phase', phase: 'judge', judge: s.judgeSeat });
    ev.push({ t: 'judge', seat: s.judgeSeat });
  }
  function nightCircle(s) { var o = []; for (var i = 0; i < s.n; i++) if (s.sides[i] === 'night' && s.roles[i] !== 'ghost') o.push(i); return o; }

  function finish(s, side, why, ev) {
    s.phase = 'over'; s.winner = side; s.why = why;
    s.pick = s.pass = s.free = s.vote = s.play = s.mark = s.note = null;
    s.ending = ending(s);
    ev.push({ t: 'over', winner: side, why: why, roles: s.roles.slice(), ending: s.ending, lit: successes(s), broken: failures(s) });
  }
  // 多重結局（星燈遠征用，其他模式也可以拿來當標題）
  function ending(s) {
    if (s.winner === 'dawn') { var f = failures(s); return f === 0 ? 'perfect' : f >= 2 ? 'scarred' : 'dawn'; }
    return s.why === 'verdict' ? 'verdict' : s.why === 'rejects' ? 'rejects' : 'fails';
  }

  // ───────── 行動 ─────────
  function actor(s) {
    if (s.phase === 'pick' || s.phase === 'pick2') return s.pick ? s.pick.by : -1;
    if (s.phase === 'speak' && s.pass) return s.pass.order[s.pass.idx];
    if (s.phase === 'judge') return s.judgeSeat;
    return -1;
  }
  function pending(s) {
    var o = [], i;
    if (s.phase === 'vote' && s.vote) { for (i = 0; i < s.n; i++) if (!(i in s.vote.ballots)) o.push(i); }
    else if (s.phase === 'quest' && s.play) { s.team.forEach(function (j) { if (!(j in s.play.cards)) o.push(j); }); }
    else if (s.phase === 'mark' && s.mark) { for (i = 0; i < s.n; i++) if (!(i in s.mark.picks)) o.push(i); }
    else if (s.phase === 'note' && s.note) { for (i = 0; i < s.n; i++) if (!(i in s.note.done)) o.push(i); }
    else if (s.phase === 'free' && s.free) { for (i = 0; i < s.n; i++) if (s.free.left[i] > 0) o.push(i); }
    else { var a = actor(s); if (a >= 0) o.push(a); }
    return o;
  }
  function canCheck(s, seat) {
    var H = s.herald;
    return seat >= 0 && seat === H.seat && !H.used && s.q >= s.rules.heraldFrom && (s.phase === 'pick' || s.phase === 'pick2' || s.phase === 'speak' || s.phase === 'free');
  }
  function legal(s, seat) {
    var o = [];
    if (s.phase === 'over') return o;
    if ((s.phase === 'pick' || s.phase === 'pick2') && s.pick && s.pick.by === seat) { o.push('pick'); if (s.pick.canYield) o.push('yield'); }
    if (s.phase === 'speak' && s.pass && s.pass.order[s.pass.idx] === seat) { o.push('say'); if (s.pass.oath !== seat) o.push('pass'); }
    if (s.phase === 'free' && s.free && s.free.left[seat] > 0) o.push('talk');
    if (s.phase === 'vote' && s.vote && seat >= 0 && seat < s.n && !(seat in s.vote.ballots)) o.push('vote');
    if (s.phase === 'quest' && s.play && has(s.team, seat) && !(seat in s.play.cards)) o.push('quest');
    if (s.phase === 'mark' && s.mark && seat >= 0 && seat < s.n && !(seat in s.mark.picks)) o.push('mark');
    if (s.phase === 'note' && s.note && seat >= 0 && seat < s.n && !(seat in s.note.done)) o.push('note');
    if (s.phase === 'judge' && seat === s.judgeSeat) o.push('guess');
    if (s.phase === 'judge' && seat !== s.judgeSeat && s.sides[seat] === 'night' && s.roles[seat] !== 'ghost') o.push('hint');
    if (canCheck(s, seat)) o.push('check');
    return o;
  }

  function apply(s, seat, a) {
    var ev = [], code = null;
    a = a || {};
    if (s.phase === 'over') return { ok: false, code: 'over', events: [] };
    var t = a.t;
    if (seat === -1) {
      if (t === 'timeout') code = timeout(s, ev);
      else if (t === 'endTalk') { if (s.phase !== 'free') code = 'phase'; else endFree(s, ev, 'end'); }
      else if (t === 'closeVote') { if (s.phase !== 'vote') code = 'phase'; else { for (var vi = 0; vi < s.n; vi++) if (!(vi in s.vote.ballots)) { s.vote.ballots[vi] = true; ev.push({ t: 'voted', seat: vi, late: true, to: [vi], secret: { approve: true } }); } tally(s, ev); } }
      else code = 'who';
    } else if (seat < 0 || seat >= s.n) code = 'who';
    else switch (t) {
      case 'pick':
        if ((s.phase !== 'pick' && s.phase !== 'pick2') || !s.pick || s.pick.by !== seat) { code = 'turn'; break; }
        code = doPick(s, seat, a.team, ev); break;
      case 'yield':
        if (s.phase !== 'pick' || !s.pick || s.pick.by !== seat || !s.pick.canYield) { code = 'turn'; break; }
        s.round.done.yield = true;
        ev.push({ t: 'yield', seat: seat });
        s.leader = next(s, s.leader);
        ev.push({ t: 'crown', seat: s.leader, why: 'yield' });
        startPick(s, ev); break;
      case 'say': case 'pass':
        if (s.phase !== 'speak' || !s.pass || s.pass.order[s.pass.idx] !== seat) { code = 'turn'; break; }
        var P = s.pass, text = t === 'say' ? cleanText(s, a.text, P.maxLen) : '';
        if (t === 'say' && !text) { code = 'empty'; break; }
        if (t === 'pass' && P.oath === seat) { code = 'oath'; break; }
        var tg = text ? cleanTags(s, a.tags, seat) : null;
        if (text) record(s, seat, text, P.ctx, tg);
        ev.push({ t: 'say', seat: seat, text: text, ctx: P.ctx, silent: !text, tags: tg });
        P.idx++; turn(s, ev); break;
      case 'talk':
        if (s.phase !== 'free' || !s.free || !(s.free.left[seat] > 0)) { code = 'turn'; break; }
        var tx = cleanText(s, a.text, s.rules.maxLen);
        if (!tx) { code = 'empty'; break; }
        s.free.left[seat]--; s.free.said++;
        var tg2 = cleanTags(s, a.tags, seat);
        record(s, seat, tx, 'free', tg2);
        ev.push({ t: 'say', seat: seat, text: tx, ctx: 'free', tags: tg2 });
        var any = false; for (var fi = 0; fi < s.n; fi++) if (s.free.left[fi] > 0) { any = true; break; }
        if (!any) endFree(s, ev, 'used');
        break;
      case 'vote':
        if (s.phase !== 'vote' || !s.vote || (seat in s.vote.ballots)) { code = 'turn'; break; }
        s.vote.ballots[seat] = !!a.approve;
        ev.push({ t: 'voted', seat: seat, to: [seat], secret: { approve: !!a.approve } });
        if (Object.keys(s.vote.ballots).length >= s.n) tally(s, ev);
        break;
      case 'quest':
        if (s.phase !== 'quest' || !s.play || !has(s.team, seat) || (seat in s.play.cards)) { code = 'turn'; break; }
        if (!a.success && s.sides[seat] === 'dawn') { code = 'dawn-must-succeed'; break; }
        s.play.cards[seat] = !!a.success;
        ev.push({ t: 'played', seat: seat, to: [seat], secret: { success: !!a.success } });
        if (Object.keys(s.play.cards).length >= s.team.length) questDone(s, ev);
        break;
      case 'mark':
        if (s.phase !== 'mark' || !s.mark || (seat in s.mark.picks)) { code = 'turn'; break; }
        var mt = a.target == null ? -1 : a.target | 0;
        if (mt === seat || mt < -1 || mt >= s.n) { code = 'target'; break; }
        s.mark.picks[seat] = mt;
        ev.push({ t: 'marked', seat: seat, to: [seat], secret: { target: mt } });
        if (Object.keys(s.mark.picks).length >= s.n) markDone(s, ev);
        break;
      case 'note':
        if (s.phase !== 'note' || !s.note || (seat in s.note.done)) { code = 'turn'; break; }
        var nt = cleanText(s, a.text, 120);
        s.note.done[seat] = true;
        s.notes.push({ seat: seat, q: s.q, text: nt });
        ev.push({ t: 'noted', seat: seat, to: [seat], secret: { text: nt } });
        if (Object.keys(s.note.done).length >= s.n) noteDone(s, ev);
        break;
      case 'check':
        if (!canCheck(s, seat)) { code = 'turn'; break; }
        var ct = a.target | 0;
        if (ct === seat || ct < 0 || ct >= s.n) { code = 'target'; break; }
        var H = s.herald; H.used = true; H.target = ct; H.side = s.sides[ct]; H.q = s.q;
        s.intel[seat].push({ seat: ct, as: H.side, via: 'herald' });
        ev.push({ t: 'checked', q: s.q, to: [seat], secret: { seat: seat, target: ct, side: H.side } });
        break;
      case 'hint':
        if (s.phase !== 'judge' || seat === s.judgeSeat || s.sides[seat] !== 'night' || s.roles[seat] === 'ghost') { code = 'turn'; break; }
        var ht = a.target | 0; if (ht < 0 || ht >= s.n) { code = 'target'; break; }
        s.hints.push({ seat: seat, target: ht });
        ev.push({ t: 'hint', to: nightCircle(s), secret: { seat: seat, target: ht } });
        break;
      case 'guess':
        if (s.phase !== 'judge' || seat !== s.judgeSeat) { code = 'turn'; break; }
        var gt = a.target | 0; if (gt < 0 || gt >= s.n || gt === seat) { code = 'target'; break; }
        doGuess(s, gt, ev); break;
      default: code = 'action';
    }
    if (code) return { ok: false, code: code, events: [] };
    push(s, ev);
    return { ok: true, events: ev };
  }
  function doGuess(s, gt, ev) {
    var ok = s.roles[gt] === 'prophet';
    s.verdict = { judge: s.judgeSeat, target: gt, ok: ok, prophet: s.roles.indexOf('prophet') };
    ev.push({ t: 'verdict', judge: s.judgeSeat, target: gt, ok: ok, prophet: s.verdict.prophet });
    finish(s, ok ? 'night' : 'dawn', ok ? 'verdict' : 'lamps', ev);
  }
  function markDone(s, ev) {
    var M = s.mark, list = [];
    for (var i = 0; i < s.n; i++) { var tg = M.picks[i]; if (tg != null && tg >= 0) { list.push({ seat: i, target: tg }); s.marks.push({ q: s.q, kind: M.kind, seat: i, target: tg }); } }
    s.mark = null; s.round.done.mark = true;
    ev.push({ t: 'marks', kind: M.kind, list: list });
    startPick(s, ev);
  }
  function noteDone(s, ev) {
    s.note = null; s.round.done.note = true;
    ev.push({ t: 'notesDone' });
    if (s.round.fx.mark && !s.round.done.mark) return startMark(s, ev, s.round.fx.mark);
    startPick(s, ev);
  }
  function timeout(s, ev) {
    switch (s.phase) {
      case 'pick': case 'pick2': return doPick(s, s.pick.by, autoPick(s), ev);
      case 'speak': var P = s.pass, who = P.order[P.idx];
        if (P.oath === who) { var line = '（隊長沒有說明理由）'; record(s, who, line, P.ctx, []); ev.push({ t: 'say', seat: who, text: line, ctx: P.ctx, auto: true, tags: [] }); }
        else ev.push({ t: 'say', seat: who, text: '', ctx: P.ctx, silent: true, timeout: true });
        P.idx++; turn(s, ev); return null;
      case 'free': endFree(s, ev, 'time'); return null;
      case 'vote': for (var i = 0; i < s.n; i++) if (!(i in s.vote.ballots)) { s.vote.ballots[i] = true; ev.push({ t: 'voted', seat: i, late: true, to: [i], secret: { approve: true } }); } tally(s, ev); return null;
      case 'quest': s.team.forEach(function (j) { if (!(j in s.play.cards)) { s.play.cards[j] = true; ev.push({ t: 'played', seat: j, late: true, to: [j], secret: { success: true } }); } }); questDone(s, ev); return null;
      case 'mark': for (var m = 0; m < s.n; m++) if (!(m in s.mark.picks)) s.mark.picks[m] = -1; markDone(s, ev); return null;
      case 'note': for (var k = 0; k < s.n; k++) if (!(k in s.note.done)) { s.note.done[k] = true; s.notes.push({ seat: k, q: s.q, text: '' }); } noteDone(s, ev); return null;
      case 'judge':
        var pool = []; for (var g = 0; g < s.n; g++) if (g !== s.judgeSeat && !(s.sides[g] === 'night' && s.roles[g] !== 'ghost')) pool.push(g);
        doGuess(s, pool[Math.floor(rnd(s) * pool.length)], ev); return null;
    }
    return 'phase';
  }

  // ───────── 每個席位看得到的東西 ─────────
  function pub(e) { var o = {}, k; for (k in e) if (k !== 'secret' && k !== 'to') o[k] = e[k]; return o; }
  function redact(e, seat) {
    var o = pub(e);
    if (e.secret && e.to && (seat === 'god' || has(e.to, seat))) for (var k in e.secret) o[k] = e.secret[k];
    return o;
  }
  function lamps(s) {
    var o = [];
    for (var q = 0; q < 5; q++) { var r = s.results[q]; o.push(r ? (r.ok ? 'lit' : 'broken') : q === s.q && s.phase !== 'over' ? 'current' : 'idle'); }
    return o;
  }
  function view(s, i) {
    var over = s.phase === 'over', me = i >= 0 && i < s.n ? i : -1;
    var R = s.round || { fx: {}, done: {} };
    var v = {
      n: s.n, mode: s.mode, phase: s.phase, q: s.q, attempt: s.attempt, leader: s.leader, co: s.co,
      rules: { extra: s.rules.extra, anon: s.rules.anon, events: s.rules.events, fast: s.rules.fast, herald: s.rules.herald, maxLen: s.rules.maxLen, heraldFrom: s.rules.heraldFrom },
      sizes: s.sizes.slice(), twoFail: s.twoFail, need: s.sizes[Math.min(4, s.q)], needFails: needFails(s, s.q),
      split: SPLIT[s.n].slice(), inGame: clone(s.inGame),
      lamps: lamps(s), lit: successes(s), broken: failures(s),
      results: s.results.map(function (r) { var o = { q: r.q, team: r.team.slice(), fails: r.fails, ok: r.ok, need: r.need, leader: r.leader, attempt: r.attempt, cards: r.cards.slice(), code: r.code }; if (over) o.plays = clone(r.plays); return o; }),
      team: s.team.slice(), torn: R.torn ? R.torn.slice() : null, tornActive: !!(R.torn && R.tornAttempt === s.attempt && (s.phase === 'pick' || s.phase === 'pick2')),
      event: R.code ? { code: R.code, name: EVENT_BY[R.code].name, text: EVENT_BY[R.code].text, duel: R.duel ? R.duel.slice() : null, oracle: R.oracle != null ? ORACLES[R.oracle] : null } : null,
      events: s.events.map(function (e) { return { q: e.q, code: e.code, name: EVENT_BY[e.code].name }; }),
      pick: s.pick ? { by: s.pick.by, count: s.pick.count, fixed: s.pick.fixed.slice(), need: s.pick.need, canYield: s.pick.canYield } : null,
      pass: s.pass ? { ctx: s.pass.ctx, order: s.pass.order.slice(), idx: s.pass.idx, actor: s.pass.order[s.pass.idx], limit: s.pass.limit, bonus: s.pass.bonus, maxLen: s.pass.maxLen, oath: s.pass.oath } : null,
      free: s.free ? { left: clone(s.free.left), quota: s.free.quota, said: s.free.said, debate: s.free.debate } : null,
      vote: s.vote ? { done: Object.keys(s.vote.ballots).map(Number), anon: s.vote.anon, team: s.team.slice() } : null,
      play: s.play ? { team: s.team.slice(), done: Object.keys(s.play.cards).map(Number) } : null,
      mark: s.mark ? { kind: s.mark.kind, done: Object.keys(s.mark.picks).map(Number) } : null,
      note: s.note ? { done: Object.keys(s.note.done).map(Number) } : null,
      history: s.history.map(function (h) {
        var see = over || !h.anon || h.unveiled;
        return { q: h.q, a: h.a, leader: h.leader, co: h.co, team: h.team.slice(), approve: h.approve, reject: h.reject, approved: h.approved, anon: h.anon, unveiled: h.unveiled, votes: see ? clone(h.votes) : null, code: h.code };
      }),
      speeches: s.speeches.map(function (x) { return { seat: x.seat, text: x.text, q: x.q, a: x.a, ctx: x.ctx, tags: x.tags ? clone(x.tags) : null }; }),
      marks: s.marks.map(function (m) { return { q: m.q, kind: m.kind, seat: m.seat, target: m.target }; }),
      judge: s.phase === 'judge' || over ? s.judgeSeat : -1,
      verdict: s.verdict ? clone(s.verdict) : null,
      heraldUsed: s.herald.used, heraldQ: s.herald.q,
      winner: s.winner, why: s.why, ending: s.ending || null,
      seats: []
    };
    for (var k = 0; k < s.n; k++) v.seats.push(over || k === me ? { role: s.roles[k], side: s.sides[k] } : {});
    if (me >= 0) {
      v.me = { seat: me, role: s.roles[me], side: s.sides[me], intel: clone(s.intel[me]), legal: legal(s, me) };
      if (s.vote && me in s.vote.ballots) v.me.ballot = s.vote.ballots[me];
      if (s.play && me in s.play.cards) v.me.card = s.play.cards[me];
      if (s.mark && me in s.mark.picks) v.me.mark = s.mark.picks[me];
      if (s.roles[me] === 'herald') v.me.herald = { used: s.herald.used, target: s.herald.target, side: s.herald.side, can: canCheck(s, me) };
      v.me.notes = s.notes.filter(function (x) { return x.seat === me; }).map(function (x) { return { q: x.q, text: x.text }; });
      if (s.phase === 'judge' && s.sides[me] === 'night' && s.roles[me] !== 'ghost') v.me.hints = s.hints.map(function (h) { return { seat: h.seat, target: h.target }; });
      // 自己在每次提案投了什麼（匿名投票也記得自己的票）
      v.me.votes = s.history.map(function (h) { return h.votes[me]; });
      v.me.plays = s.results.map(function (r) { return r.plays[me]; });
    } else v.me = null;
    if (over) v.notes = s.notes.map(function (x) { return { seat: x.seat, q: x.q, text: x.text }; });
    v.actor = actor(s);
    v.pending = pending(s);
    return v;
  }
  function reveal(s) { return { roles: s.roles.slice(), sides: s.sides.slice(), intel: clone(s.intel), plays: s.results.map(function (r) { return clone(r.plays); }), votes: s.history.map(function (h) { return clone(h.votes); }), notes: clone(s.notes), herald: clone(s.herald), hints: clone(s.hints) }; }

  return {
    ROLES: ROLES, ROLE_IDS: ROLE_IDS, DECK: DECK, SIDE: SIDE, SPLIT: SPLIT, SIZES: SIZES, QUESTS: QUESTS, MODES: MODES, MODE_IDS: MODE_IDS,
    EVENTS: EVENTS, EVENT_BY: EVENT_BY, STORY_EVENTS: STORY_EVENTS, ORACLES: ORACLES, RULES: RULES,
    create: create, apply: apply, view: view, redact: redact, legal: legal, actor: actor, pending: pending, reveal: reveal,
    defaultRoles: defaultRoles, checkRoles: checkRoles, intelFor: intelFor, mergeRules: mergeRules, sideOf: sideOf, needFails: needFails,
    rnd: rnd
  };
});
