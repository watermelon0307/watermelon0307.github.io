/* 餘溫・桌遊工坊 — 規則節點白名單（os/bg-nodes.js）
 * 一般 <script> 載入後是 window.BGNodes；Node 可以 require。不碰 DOM、不用 Math.random、Date.now、eval、new Function。
 *
 * 這裡是「規則可以由什麼組成」的唯一清單。專案（ARCH.md d 節）裡的每個節點 type 都必須在這裡登錄過；
 * 不在清單上的節點不存在：驗證器（bg-validate.js）拒絕、解譯器（bg-rules.js）也不會執行。
 * 工坊的規則編輯器（第二階段）直接用這裡的中繼資料畫調色盤與參數表單：家族、中文名稱、說明、輸入輸出埠、參數 schema、成本。
 *
 * ── 一條規則 ──
 *   { id, name, enabled, trigger:'<節點 id>', nodes:[{ id, type, params, x, y }], edges:[{ from, port, to }], priority, once, timing }
 *   一條規則＝從一個「觸發」節點開始的小圖。邊只從「執行輸出埠」連到下一個節點的「執行輸入」。
 *   同一個輸出埠最多一條邊（要做好幾件事就串成一條鏈）。執行圖不可以有環：
 *   迴圈節點的 ▶body 鏈走完會自動回到迴圈節點，不需要（也不允許）畫回頭的邊。
 *   priority −99…99（大的先跑）；once：none｜perTurn｜perRound｜perGame；timing：Slice 1 只有 after（before／instead 研究中）。
 *
 * ── 參數是「型別化的運算式樹」（沒有字串運算式、沒有 eval）──
 *   每個運算式是一個只有一個鍵的物件：
 *   { lit: 值 }                         字面值：整數、true/false、id 字串、null
 *   { ctx: 'actor' }                    情境值（由觸發、選擇、迴圈、亂數節點提供；見 CTX）
 *   { var: [範圍, 對象, 名稱] }         變數：範圍 game｜seat｜tile；對象是運算式（game 填 null）
 *   { res: [席位, 資源 id] }            某席位的資源數量
 *   { prop: [對象, 屬性] }              白名單屬性（PROPS）；對象可以寫成 'ctx:tile' 的簡寫
 *   { op: [名稱, a, b, c] }             add sub mul div mod min max neg abs clamp(a,lo,hi) permille(a,b)＝⌊a×b÷1000⌋；除以 0 得 0
 *   { cmp: [eq|ne|lt|le|gt|ge, a, b] }  比較 → 真假
 *   { bool: [and|or|not, …] }           邏輯
 *   { if: [條件, a, b] }                三元
 *   { has: [席位, 資源 id, 數量] }      持有至少多少
 *   { env: 'weather' }                  全場環境：time｜weather｜season｜festival
 *   { sys: 'round' }                    內建唯讀值：round turn seatCount alive activeSeat phase maxRounds
 *   { count: 集合 } { sum: [集合, 屬性] } { first: 集合 }
 *   { eval: [名稱, …參數] }             固定清單的原生計算（EVALS）：netWorth、handCount、ownedCount、distance、nextOfType
 *   集合：{ tiles: 篩選 } { seats: 篩選 } { zone: [區域 id, 席位?] } { pieces: 篩選 } { list: [運算式…] } { top: [集合, n] }
 *     地塊篩選：{ type, district, owner:'self'|'other'|'none'|'any'|運算式, built, levelMin, levelMax, ids:[], flag, notIds:[] }（self＝情境的 actor）
 *     席位篩選：{ alive, notActor, not:運算式 }    棋子篩選：{ owner, tile }
 *   全部是整數運算（倍率用千分比）。每個運算式都是「全函式」：查不到回 0／null／空集合，不會在執行中丟錯。
 *
 * ── 上限（超過就整個行動回滾、回 BUDGET_EXCEEDED，detail 寫出哪條規則、哪個節點）──
 *   LIMITS：每次行動 10,000 步（每跑一個節點 1 步，集合每 64 個元素多 1 步）、每個迴圈 256 次（節點可以調低；硬上限 1,024）、
 *   連鎖觸發深度 16、同一條規則在一次行動裡最多被觸發 32 次、一次行動最多 2,000 個事件（引擎）、一條鏈裡最多 64 個選擇、
 *   一次行動最多建立 64 個物件、連續 500 次沒有人做決定（自動結束回合）→ 平局 stalled。
 *   detail 格式：'<上限名稱>@<規則 id>/<節點 id>'，例如 'LOOP_CAP@r_rain/n4'。
 *
 * ── 節點定義（DEFS[type]）──
 *   { type, family, zh, help, in:bool, out:[埠…], params:{ 名稱: 參數 schema }, provides:{ ctx 鍵: 型別 }, cost, slice:1|0, run(rt, P, node) }
 *   參數 schema：{ k: 種類, zh, help?, req?, def?, values?, min?, max?, ref? }
 *     種類：int bool seat tile card piece id val（運算式，執行前先算好；val＝任何值）、set（集合運算式 → id 陣列）、
 *          enum（字面值，values 之一）、ref（字面值，指向 project[ref] 宣告的 id）、num（整數字面值）、text（≤200 字）、
 *          raw（不先算：條件／清單要在節點裡逐項算）、ids（字面 id 陣列）
 *   run 回傳下一個輸出埠的名稱；選擇節點回傳 { wait: 請求 }，迴圈節點由解譯器特別處理（loop()）。
 */
(function (root) {
  'use strict';

  var VERSION = '1.0.0';
  var LIMITS = { steps: 10000, loop: 256, loopHard: 1024, depth: 16, reentry: 32, events: 2000, choices: 64, creates: 64, stall: 500, setChunk: 64, text: 200, work: 60000 };

  /** 十二個家族：使用者原文的名稱與順序（工坊調色盤照這個排） */
  var FAMILIES = [
    { id: 'trigger', zh: '觸發', en: 'Trigger', note: '遊戲開始、抽牌、擲骰、抵達地塊' },
    { id: 'condition', zh: '條件', en: 'Condition', note: '數值比較、身分判斷、持有物件' },
    { id: 'action', zh: '行動', en: 'Action', note: '抽牌、移動、交易、增加資源' },
    { id: 'choice', zh: '選擇', en: 'Choice', note: '讓玩家從多個選項中選擇' },
    { id: 'random', zh: '隨機', en: 'Random', note: '隨機事件、加權抽選' },
    { id: 'variable', zh: '變數', en: 'Variable', note: '金幣、分數、回合數、自訂資料' },
    { id: 'timer', zh: '計時', en: 'Timer', note: '倒數、延遲、持續回合' },
    { id: 'loop', zh: '循環', en: 'Loop', note: '重複執行、逐一處理玩家' },
    { id: 'zone', zh: '區域', en: 'Zone', note: '手牌、牌庫、指定棋盤區域' },
    { id: 'resolve', zh: '結算', en: 'Resolve', note: '效果順序、優先權、狀態更新' },
    { id: 'visual', zh: '視覺', en: 'Visual', note: '播放動畫、音效、鏡頭切換' },
    { id: 'victory', zh: '勝負', en: 'Victory', note: '勝利、平局、合作任務完成' }
  ];

  /** 15 種地塊類型（id 固定）；slice＝1 是 Slice 1 已接入 */
  var TILE_TYPES = [
    { id: 'START', zh: '起點', slice: 1 }, { id: 'LAND', zh: '地產', slice: 1 }, { id: 'SHOP', zh: '商店', slice: 1 }, { id: 'EVENT', zh: '事件', slice: 1 },
    { id: 'CHEST', zh: '寶箱', slice: 1 }, { id: 'STATION', zh: '車站', slice: 1 }, { id: 'REST', zh: '休息區', slice: 1 }, { id: 'PORTAL', zh: '傳送門', slice: 1 },
    { id: 'BANK', zh: '銀行', slice: 0 }, { id: 'AUCTION', zh: '拍賣場', slice: 0 }, { id: 'QUEST', zh: '任務區', slice: 0 }, { id: 'MINIGAME', zh: '迷你遊戲', slice: 0 },
    { id: 'HIDDEN', zh: '隱藏區', slice: 0 }, { id: 'FINISH', zh: '終點', slice: 0 }, { id: 'CUSTOM', zh: '自訂地塊', slice: 0 }
  ];
  /** 卡牌類型。board＝會改變棋盤的 12 種；slice＝1 是 Slice 1 真的生效的 5 種 */
  var CARD_TYPES = [
    { id: 'building', zh: '建築卡', board: 1, slice: 1, effect: '在指定地塊放置建築' },
    { id: 'upgrade', zh: '升級卡', board: 1, slice: 1, effect: '更換高階建築模型' },
    { id: 'road', zh: '道路卡', board: 1, slice: 0, effect: '建造或重新連接道路' },
    { id: 'teleport', zh: '傳送卡', board: 1, slice: 1, effect: '移動至指定區域' },
    { id: 'weather', zh: '天氣卡', board: 1, slice: 1, effect: '改變全場環境' },
    { id: 'festival', zh: '節慶卡', board: 1, slice: 0, effect: '解鎖活動場景' },
    { id: 'commerce', zh: '商業卡', board: 1, slice: 1, effect: '改變商店收入' },
    { id: 'collection', zh: '收藏卡', board: 1, slice: 0, effect: '在個人展覽館展示' },
    { id: 'terrain', zh: '地形卡', board: 1, slice: 0, effect: '放置新的地圖板塊' },
    { id: 'quest', zh: '任務卡', board: 1, slice: 0, effect: '生成特殊任務地點' },
    { id: 'character', zh: '角色卡', board: 1, slice: 0, effect: '召喚對應棋子' },
    { id: 'story', zh: '劇情卡', board: 1, slice: 0, effect: '切換章節或子棋盤' },
    { id: 'item', zh: '道具卡', board: 0, slice: 1 }, { id: 'event', zh: '事件卡', board: 0, slice: 1 }, { id: 'property', zh: '地契卡', board: 0, slice: 1 },
    { id: 'skill', zh: '技能卡', board: 0, slice: 1 }, { id: 'custom', zh: '自訂', board: 0, slice: 1 }
  ];
  var ENV_KEYS = ['time', 'weather', 'season', 'festival'];
  /** 修正值（mod.add）可以改的數值：地塊屬性讀出來時套用 */
  var STATS = [
    { id: 'rent', zh: '租金' }, { id: 'income', zh: '商店收入' }, { id: 'price', zh: '地價' }, { id: 'build', zh: '建築費' }, { id: 'salary', zh: '起點薪水' }
  ];
  /** legal action 的 type（UPPER_SNAKE；引擎的 actionTypes 由專案用到的推導） */
  var ACTION_TYPES = ['ROLL_DICE', 'PLAY_CARD', 'BUY', 'BUILD', 'UPGRADE', 'MOVE', 'TRADE', 'USE', 'END_TURN', 'PASS', 'ACT'];
  var CHOOSE = 'CHOOSE';

  /** 情境鍵與型別（驗證器用來檢查「這個鍵在這裡有沒有值」與型別） */
  var CTX = {
    actor: 'seat', seat: 'seat', owner: 'seat', target: 'id', tile: 'tile', card: 'card', piece: 'piece', from: 'id', to: 'id',
    picked: 'id', pickedAll: 'list', amount: 'int', value: 'int', answer: 'bool', it: 'id', index: 'int', dice: 'list', sum: 'int', doubles: 'bool',
    steps: 'int', old: 'any', new: 'any', key: 'str', res: 'str', short: 'int', paid: 'int', timer: 'str', name: 'str', payload: 'any', round: 'int', branch: 'str', zone: 'str'
  };
  /** 白名單屬性：實體種類 → 屬性 → 型別。flag:<id>、cost:<資源>、stat:<名稱> 是帶參數的屬性 */
  var PROPS = {
    tile: { type: 'str', district: 'str', owner: 'seat', level: 'int', maxLevel: 'int', built: 'bool', asset: 'str', revealed: 'bool', price: 'int', rent: 'int', income: 'int', build: 'int', value: 'int', index: 'int', 'flag:': 'bool', 'prop:': 'int' },
    seat: { index: 'int', out: 'bool', team: 'str', pos: 'tile', piece: 'piece', handCount: 'int' },
    card: { type: 'str', faction: 'str', rarity: 'str', def: 'str', 'cost:': 'int', 'stat:': 'int', 'tag:': 'bool' },
    piece: { owner: 'seat', tile: 'tile', kind: 'str' }
  };
  var EVALS = {
    netWorth: { zh: '總資產', args: ['seat'], out: 'int', help: '資源（主要貨幣）＋擁有地塊的價值' },
    handCount: { zh: '手牌數', args: ['seat'], out: 'int' },
    ownedCount: { zh: '擁有地塊數', args: ['seat'], out: 'int' },
    distance: { zh: '前進距離', args: ['tile', 'tile'], out: 'int', help: '沿著道路往前走幾格會到' },
    nextOfType: { zh: '前方最近的某類地塊', args: ['tile', 'id'], out: 'tile', help: '從這格往前走，第一個遇到的指定類型地塊（不含自己）' }
  };
  var SYS = { round: 'int', turn: 'int', seatCount: 'int', alive: 'int', activeSeat: 'seat', phase: 'str', maxRounds: 'int' };
  var OPS = ['add', 'sub', 'mul', 'div', 'mod', 'min', 'max', 'neg', 'abs', 'clamp', 'permille'];
  var CMPS = ['eq', 'ne', 'lt', 'le', 'gt', 'ge'];

  // ───────── 參數 schema 的小工具 ─────────
  function p(k, zh, o) { var s = { k: k, zh: zh }; if (o) for (var key in o) if (Object.prototype.hasOwnProperty.call(o, key)) s[key] = o[key]; return s; }
  var ACTOR = { ctx: 'actor' };
  function seatP(zh, def) { return p('seat', zh || '對象', { def: def === undefined ? ACTOR : def }); }

  // ───────── 節點定義 ─────────
  var DEFS = {}, ORDER = [];
  function def(type, family, d) {
    d.type = type; d.family = family;
    d.in = family !== 'trigger';
    d.out = d.out || (family === 'trigger' ? ['then'] : family === 'condition' ? ['yes', 'no'] : ['next']);
    d.params = d.params || {};
    d.provides = d.provides || {};
    d.cost = d.cost || 1;
    d.slice = d.slice === 0 ? 0 : 1;
    DEFS[type] = d; ORDER.push(type);
  }
  function T(ev, provides, params, zh, help, extra) {
    return Object.assign({ event: ev, provides: provides, params: params || {}, zh: zh, help: help }, extra || {});
  }
  var TILE_MATCH = {
    tileType: p('enum', '地塊類型', { values: TILE_TYPES.map(function (t) { return t.id; }), help: '只在這種地塊觸發（留空＝全部）' }),
    tileId: p('ref', '指定地塊', { ref: 'tiles' }),
    district: p('ref', '分區', { ref: 'districts' })
  };
  function tileMatch(P, ev) {
    if (P.tileType && ev.tileType !== P.tileType) return false;
    if (P.tileId && ev.tile !== P.tileId) return false;
    if (P.district && ev.district !== P.district) return false;
    return true;
  }

  // 1 觸發 Trigger
  def('on.gameStart', 'trigger', T('gameStart', {}, {}, '遊戲開始', '整局開始時跑一次（發起始手牌、放棋子）。'));
  def('on.roundStart', 'trigger', T('roundStart', { round: 'int' }, {}, '回合開始（每輪）', '每一輪的第一位玩家開始前。'));
  def('on.roundEnd', 'trigger', T('roundEnd', { round: 'int' }, {}, '回合結束（每輪）', '每一輪最後一位玩家結束後（判斷「第 N 輪結束」用這個）。'));
  def('on.turnStart', 'trigger', T('turnStart', { actor: 'seat' }, {}, '輪到某人', '某位玩家的回合開始。'));
  def('on.turnEnd', 'trigger', T('turnEnd', { actor: 'seat' }, {}, '某人結束回合', '某位玩家的回合結束時。'));
  def('on.action', 'trigger', T('action', { actor: 'seat', target: 'id' }, {
    actionId: p('text', '行動 id', { req: true, help: '小寫英數字與底線；會變成合法行動 id 的開頭' }),
    label: p('text', '按鈕文字', { req: true, help: '可以用 {target}' }),
    type: p('enum', '行動種類', { values: ACTION_TYPES, def: 'ACT' }),
    phases: p('ids', '可用的階段', { ref: 'phases', help: '留空＝任何階段' }),
    target: p('raw', '目標', { help: '{ kind:none|card|tile|seat, from:集合 }：每個目標各是一個合法行動' }),
    targetIf: p('raw', '目標條件', { help: '對每個目標算一次（情境 target＝那個目標）；假的就不列出' }),
    enabledIf: p('raw', '可用條件'),
    cost: p('raw', '費用', { help: '[{ res, amount:運算式 }]：付不起就不列出（不足不能買）' }),
    group: p('text', '分組'),
    isDefault: p('num', '保底選項', { min: 0, max: 1, help: '1＝逾時或 AI 出錯時用這個' })
  }, '玩家行動', '在這裡定義一個「按鈕」：哪些階段可以按、要付多少、目標是什麼。合法行動由它推導。'));
  def('on.diceRolled', 'trigger', T('diceRolled', { actor: 'seat', dice: 'list', sum: 'int', doubles: 'bool' }, {
    match: p('enum', '條件', { values: ['any', 'doubles'], def: 'any' })
  }, '擲骰之後', '骰子結果出來之後。'));
  def('on.pieceEnter', 'trigger', T('pieceEnter', { actor: 'seat', piece: 'piece', tile: 'tile', steps: 'int' }, Object.assign({
    mode: p('enum', '方式', { values: ['land', 'pass', 'any'], def: 'land', help: 'land＝停下來；pass＝經過（不含停下的那格）' })
  }, TILE_MATCH), '抵達地塊', '棋子停在（或經過）地塊上。', { match: function (P, ev) { var m = P.mode || 'land'; return (m === 'any' || m === ev.mode) && tileMatch(P, ev); } }));
  def('on.cardPlayed', 'trigger', T('cardPlayed', { actor: 'seat', card: 'card' }, {
    cardType: p('enum', '卡牌類型', { values: CARD_TYPES.map(function (c) { return c.id; }) }),
    cardId: p('ref', '指定卡牌', { ref: 'cards' }),
    byRef: p('num', '只認綁定這條規則的卡', { min: 0, max: 1, help: '1＝只有 skill.ruleRef 指向這條規則的卡才觸發' })
  }, '打出卡牌', '有人打出一張牌。卡牌的效果寫在這裡。', { match: function (P, ev, rule) { return (!P.cardType || ev.cardType === P.cardType) && (!P.cardId || ev.cardDef === P.cardId) && (!P.byRef || ev.ruleRef === rule.id); } }));
  def('on.cardDrawn', 'trigger', T('cardDrawn', { actor: 'seat', card: 'card', zone: 'str' }, {
    zone: p('ref', '從哪個區域', { ref: 'zones' })
  }, '抽牌', '有人抽到一張牌（情境 card 只有規則看得到，畫面不會因此知道別人的牌）。', { match: function (P, ev) { return !P.zone || ev.zone === P.zone; } }));
  def('on.tileChanged', 'trigger', T('tileChanged', { tile: 'tile', old: 'any', new: 'any', actor: 'seat' }, {
    what: p('enum', '改了什麼', { values: ['owner', 'level', 'built', 'revealed', 'any'], def: 'any' })
  }, '地塊改變', '地塊的擁有者、等級、建築或揭露狀態改變。', { match: function (P, ev) { return !P.what || P.what === 'any' || P.what === ev.what; } }));
  def('on.resChanged', 'trigger', T('resChanged', { seat: 'seat', res: 'str', amount: 'int' }, {
    res: p('ref', '資源', { ref: 'resources' }), dir: p('enum', '方向', { values: ['gain', 'loss', 'any'], def: 'any' })
  }, '資源改變', '某位玩家的資源增加或減少。', { match: function (P, ev) { return (!P.res || P.res === ev.res) && (!P.dir || P.dir === 'any' || (P.dir === 'gain' ? ev.amount > 0 : ev.amount < 0)); } }));
  def('on.envChanged', 'trigger', T('envChanged', { key: 'str', old: 'str', new: 'str' }, {
    key: p('enum', '環境', { values: ENV_KEYS })
  }, '環境改變', '天氣、時間、季節或節慶改變。', { match: function (P, ev) { return !P.key || P.key === ev.key; } }));
  def('on.timer', 'trigger', T('timer', { timer: 'str', owner: 'seat' }, { timerId: p('text', '計時器 id', { req: true }) }, '計時到了', '「持續回合」計時器數完時。', { match: function (P, ev) { return P.timerId === ev.timer; } }));
  def('on.seatOut', 'trigger', T('seatOut', { seat: 'seat' }, {}, '有人出局', '某位玩家出局（破產、淘汰）。'));
  def('on.event', 'trigger', T('custom', { payload: 'any', actor: 'seat', name: 'str' }, { name: p('text', '事件名稱', { req: true }) }, '自訂事件', '由「發出事件」節點觸發。', { match: function (P, ev) { return P.name === ev.name; } }));

  // 2 條件 Condition（純函式：不寫狀態、不抽亂數）
  def('if', 'condition', { zh: '如果', help: '條件成立走「是」，否則走「否」。', params: { cond: p('bool', '條件', { req: true }) }, run: function (rt, P) { return P.cond ? 'yes' : 'no'; } });
  def('cmp', 'condition', { zh: '數值比較', help: 'a 和 b 比大小（也可以比 id 是否相同）。', params: { a: p('val', 'a', { req: true }), op: p('enum', '比較', { values: CMPS, def: 'eq' }), b: p('val', 'b', { req: true }) }, run: function (rt, P) { return rt.compare(P.op || 'eq', P.a, P.b) ? 'yes' : 'no'; } });
  def('has', 'condition', { zh: '持有物件', help: '這位玩家有沒有至少這麼多的資源或道具。', params: { seat: seatP('誰'), res: p('ref', '資源／道具', { ref: 'resources', req: true }), amount: p('int', '至少', { def: { lit: 1 } }) }, run: function (rt, P) { return rt.resGet(P.seat, P.res) >= P.amount ? 'yes' : 'no'; } });
  def('tile.is', 'condition', { zh: '地塊判斷', help: '地塊符不符合條件（類型、擁有者、是否有建築、等級）。', params: { tile: p('tile', '地塊', { def: { ctx: 'tile' } }), filter: p('raw', '條件', { req: true, help: '地塊篩選（同集合的 tiles 篩選）' }) }, run: function (rt, P, node) { return rt.tileMatches(P.tile, node.params.filter) ? 'yes' : 'no'; } });
  def('is.turnOf', 'condition', { zh: '身分判斷：是不是輪到他', help: '這位玩家是不是現在行動的人。', params: { seat: seatP('誰') }, run: function (rt, P) { return P.seat && P.seat === rt.activeSeat() ? 'yes' : 'no'; } });
  def('zone.count', 'condition', { zh: '區域數量', help: '某區域的牌數跟 n 比較。', params: { zone: p('ref', '區域', { ref: 'zones', req: true }), seat: seatP('哪一位的（個人區域）', null), op: p('enum', '比較', { values: CMPS, def: 'ge' }), n: p('int', 'n', { def: { lit: 1 } }) }, run: function (rt, P) { return rt.compare(P.op || 'ge', rt.zoneList(P.zone, P.seat).length, P.n) ? 'yes' : 'no'; } });

  // 3 行動 Action
  def('card.draw', 'action', { zh: '抽牌', help: '從牌庫抽 n 張到手牌；牌庫空了就把棄牌洗回去（有設定時）。', out: ['next', 'empty'], provides: { card: 'card' },
    params: { seat: seatP('誰抽'), from: p('ref', '從', { ref: 'zones', req: true }), to: p('ref', '到', { ref: 'zones', req: true }), n: p('int', '張數', { def: { lit: 1 } }), refill: p('ref', '牌庫空時洗回', { ref: 'zones' }) },
    run: function (rt, P) { var got = rt.draw(P.seat, P.from, P.to, P.n, P.refill); if (got.length) rt.ctx.card = got[got.length - 1]; return got.length ? 'next' : 'empty'; } });
  def('card.play', 'action', { zh: '打出卡牌', help: '把卡牌移到棄牌區（或展示區）並觸發「打出卡牌」。通常接在「玩家行動」後面。',
    params: { card: p('card', '哪張', { def: { ctx: 'target' } }), to: p('ref', '移到', { ref: 'zones', req: true }) },
    run: function (rt, P) { rt.play(P.card, P.to); return 'next'; } });
  def('card.move', 'action', { zh: '移動卡牌', help: '把卡牌移到另一個區域（頂端、底部或隨機位置）。',
    params: { cards: p('set', '哪些牌', { req: true }), to: p('ref', '移到', { ref: 'zones', req: true }), seat: seatP('個人區域屬於誰', null), position: p('enum', '位置', { values: ['top', 'bottom', 'random'], def: 'top' }) },
    run: function (rt, P) { rt.moveCards(P.cards, P.to, P.seat, P.position || 'top'); return 'next'; } });
  def('card.shuffle', 'action', { zh: '洗牌', help: '把一個區域洗亂（用引擎的洗牌亂數流）。', params: { zone: p('ref', '區域', { ref: 'zones', req: true }), seat: seatP('個人區域屬於誰', null) }, run: function (rt, P) { rt.shuffleZone(P.zone, P.seat); return 'next'; } });
  def('piece.move', 'action', { zh: '移動', help: '棋子前進幾步，或移到指定地塊（傳送）。經過與停下的地塊會觸發「抵達地塊」。', provides: { tile: 'tile', steps: 'int' },
    params: { piece: p('piece', '棋子', { def: { prop: [ACTOR, 'piece'] } }), steps: p('int', '步數', { help: '和「目的地」二選一' }), to: p('tile', '目的地'), via: p('enum', '方式', { values: ['walk', 'teleport'], def: 'walk' }), fireEnter: p('num', '觸發抵達', { min: 0, max: 1, def: 1 }) },
    run: function (rt, P, node) { rt.movePiece(P.piece, { steps: node.params.steps ? P.steps : null, to: node.params.to ? P.to : null, via: P.via || 'walk', fire: P.fireEnter !== 0 }); return 'next'; } });
  def('res.add', 'action', { zh: '增加資源', help: '給（或扣，數量是負的）一位玩家資源；會被宣告的上下限夾住。', params: { seat: seatP('誰'), res: p('ref', '資源', { ref: 'resources', req: true }), amount: p('int', '數量', { req: true }) }, run: function (rt, P) { rt.resAdd(P.seat, P.res, P.amount, 'add'); return 'next'; } });
  def('res.pay', 'action', { zh: '交易：付款', help: '從一位玩家付給另一位（或銀行）。付不起時：fail＝什麼都不付走「失敗」；allIn＝付光走「不足」。', out: ['next', 'short', 'fail'], provides: { short: 'int', paid: 'int' },
    params: { from: seatP('付款人'), to: p('seat', '收款人（留空＝銀行）', { def: { lit: null } }), res: p('ref', '資源', { ref: 'resources', req: true }), amount: p('int', '金額', { req: true }), onShort: p('enum', '付不起時', { values: ['fail', 'allIn'], def: 'fail' }) },
    run: function (rt, P) { var r = rt.pay(P.from, P.to, P.res, P.amount, P.onShort || 'fail'); rt.ctx.short = r.short; rt.ctx.paid = r.paid; return r.failed ? 'fail' : (r.short > 0 ? 'short' : 'next'); } });
  def('item.give', 'action', { zh: '給道具', help: '給一位玩家道具（道具是 kind:item 的資源）。', params: { seat: seatP('誰'), item: p('ref', '道具', { ref: 'resources', req: true }), n: p('int', '數量', { def: { lit: 1 } }) }, run: function (rt, P) { rt.resAdd(P.seat, P.item, P.n, 'item'); return 'next'; } });
  def('item.use', 'action', { zh: '使用道具', help: '消耗道具；沒有就走「失敗」。', out: ['next', 'fail'], params: { seat: seatP('誰'), item: p('ref', '道具', { ref: 'resources', req: true }), n: p('int', '數量', { def: { lit: 1 } }) }, run: function (rt, P) { if (rt.resGet(P.seat, P.item) < P.n) return 'fail'; rt.resAdd(P.seat, P.item, -P.n, 'use'); return 'next'; } });
  def('tile.setOwner', 'action', { zh: '改變擁有者', help: '把地塊交給一位玩家（null＝收回）。', params: { tile: p('tile', '地塊', { def: { ctx: 'tile' } }), seat: seatP('新擁有者') }, run: function (rt, P) { rt.tileSet(P.tile, { owner: P.seat || null }); return 'next'; } });
  def('tile.setLevel', 'action', { zh: '升級／改等級', help: '設定或加減地塊等級（0–10；畫面會播升級動畫、換高階模型）。', provides: { old: 'int', new: 'int' },
    params: { tile: p('tile', '地塊', { def: { ctx: 'tile' } }), mode: p('enum', '方式', { values: ['set', 'add'], def: 'add' }), value: p('int', '數值', { req: true }) },
    run: function (rt, P) { var cur = rt.tileGet(P.tile, 'level'); rt.tileSet(P.tile, { level: P.mode === 'set' ? P.value : cur + P.value }); return 'next'; } });
  def('tile.build', 'action', { zh: '放置建築', help: '在地塊上蓋一座建築（資產鍵 bld:…）；留空用地塊本來的建築。', params: { tile: p('tile', '地塊', { def: { ctx: 'tile' } }), asset: p('text', '建築', { help: 'bld:theatre 之類；留空＝這格預設的建築' }), level: p('int', '起始等級', { def: { lit: 1 } }) }, run: function (rt, P) { rt.build(P.tile, P.asset || null, P.level); return 'next'; } });
  def('tile.reveal', 'action', { zh: '揭露地塊', help: '把隱藏的地塊翻出來。', params: { tile: p('tile', '地塊', { def: { ctx: 'tile' } }) }, run: function (rt, P) { rt.tileSet(P.tile, { revealed: true }); return 'next'; } });
  def('tile.setFlag', 'action', { zh: '地塊標記', help: '在地塊上設定一個開關標記。', params: { tile: p('tile', '地塊', { def: { ctx: 'tile' } }), flag: p('text', '標記', { req: true }), value: p('bool', '開／關', { def: { lit: true } }) }, run: function (rt, P) { rt.tileFlag(P.tile, P.flag, !!P.value); return 'next'; } });
  def('env.set', 'action', { zh: '改變環境', help: '改變全場的天氣、時間、季節或節慶（是狀態，不只是裝飾：棋盤會照它畫，規則也讀得到）。', params: { key: p('enum', '哪一項', { values: ENV_KEYS, req: true }), value: p('text', '值', { req: true, help: '要在專案 env.options 裡' }) }, run: function (rt, P) { rt.envSet(P.key, P.value); return 'next'; } });
  def('mod.add', 'action', { zh: '加上修正值', help: '讓租金、商店收入等數值乘上（千分比）或加上一個值，持續幾輪或永久。',
    params: { id: p('text', '修正值 id', { help: '同 id 再加一次會取代舊的' }), scope: p('enum', '範圍', { values: ['global', 'tileType', 'district', 'tile', 'seat'], def: 'global' }), of: p('id', '範圍的對象', { help: '地塊類型、分區 id、地塊或席位' }),
      stat: p('enum', '數值', { values: STATS.map(function (s) { return s.id; }), req: true }), op: p('enum', '方式', { values: ['mul', 'add'], def: 'mul' }), value: p('int', '值（乘法用千分比）', { req: true }),
      until: p('enum', '持續', { values: ['rounds', 'turns', 'permanent'], def: 'rounds' }), n: p('num', '幾輪／幾個回合', { min: 1, max: 99, def: 1 }) },
    run: function (rt, P) { rt.modAdd({ id: P.id || null, scope: P.scope || 'global', of: P.of == null ? null : String(P.of), stat: P.stat, op: P.op || 'mul', value: P.value, until: P.until || 'rounds', n: P.n || 1 }); return 'next'; } });
  def('mod.remove', 'action', { zh: '移除修正值', help: '把某個 id 的修正值拿掉。', params: { id: p('text', '修正值 id', { req: true }) }, run: function (rt, P) { rt.modRemove(P.id); return 'next'; } });
  def('turn.end', 'action', { zh: '結束回合', help: '輪到下一位（沒出局的）玩家；一輪結束時觸發「回合結束（每輪）」。', out: [], run: function (rt) { rt.endTurn(); return null; } });
  def('turn.skip', 'action', { zh: '跳過回合', help: '這位玩家下次輪到時直接跳過。', params: { seat: seatP('誰'), n: p('num', '幾次', { min: 1, max: 9, def: 1 }) }, run: function (rt, P) { rt.seatMark(P.seat, 'skip', P.n || 1); return 'next'; } });
  def('turn.extra', 'action', { zh: '再一回合', help: '這位玩家結束後再行動一次。', params: { seat: seatP('誰') }, run: function (rt, P) { rt.seatMark(P.seat, 'extra', 1); return 'next'; } });
  def('phase.go', 'action', { zh: '切換階段', help: '進入同一個回合的另一個階段（決定接下來有哪些按鈕）。', params: { phase: p('ref', '階段', { ref: 'phases', req: true }) }, run: function (rt, P) { rt.phaseGo(P.phase); return 'next'; } });
  def('seat.out', 'action', { zh: '出局', help: '玩家出局（破產）：地塊收回、棋子移除、之後不再輪到他。', params: { seat: seatP('誰'), release: p('num', '收回地塊', { min: 0, max: 1, def: 1 }) }, run: function (rt, P) { rt.seatOut(P.seat, P.release !== 0); return 'next'; } });
  def('log.write', 'action', { zh: '寫進紀錄', help: '在對局紀錄寫一句話；可以用 {actor} {tile} {card} {amount} {target} {picked} {it} {round} 等。', params: { text: p('text', '文字', { req: true }), vis: p('enum', '誰看得到', { values: ['public', 'actor', 'god'], def: 'public' }) }, run: function (rt, P) { rt.log(P.text, P.vis || 'public'); return 'next'; } });
  def('event.emit', 'action', { zh: '發出事件', help: '發出一個自訂事件，讓「自訂事件」觸發的規則接著跑。', params: { name: p('text', '事件名稱', { req: true }), value: p('int', '附帶數值') }, run: function (rt, P) { rt.fire('custom', { name: P.name, payload: P.value == null ? null : P.value, actor: rt.ctx.actor || null }); return 'next'; } });

  // 4 選擇 Choice（暫停：變成那位玩家的合法行動；續行存進快照）
  def('choice.options', 'choice', { zh: '多選一', help: '讓玩家從幾個選項裡選一個；每個選項一個輸出埠。必須有預設（逾時、AI 出錯、測試時用）。', out: ['dyn'], provides: { picked: 'str' },
    params: { seat: seatP('誰選'), prompt: p('text', '問題', { req: true }), options: p('raw', '選項', { req: true, help: '[{ id, label, if?:條件 }]' }), default: p('text', '預設選項 id', { req: true }) },
    run: function (rt, P, node) { return { wait: rt.request('options', P.seat, node, P) }; } });
  def('choice.pick', 'choice', { zh: '選目標', help: '從一個集合（地塊、手牌、玩家）裡選 1 個（或幾個）。集合是空的就直接走「沒有」。', out: ['next', 'none'], provides: { picked: 'id', pickedAll: 'list' },
    params: { seat: seatP('誰選'), prompt: p('text', '問題', { req: true }), from: p('set', '從哪些', { req: true }), min: p('num', '至少', { min: 0, max: 16, def: 1 }), max: p('num', '最多', { min: 1, max: 16, def: 1 }), default: p('enum', '預設', { values: ['first', 'random', 'none'], def: 'first' }) },
    run: function (rt, P, node) { if (!P.from.length) { rt.ctx.picked = null; rt.ctx.pickedAll = []; return 'none'; } return { wait: rt.request('pick', P.seat, node, P) }; } });
  def('choice.confirm', 'choice', { zh: '是／否', help: '問玩家要不要。', out: ['yes', 'no'], provides: { answer: 'bool' },
    params: { seat: seatP('誰'), prompt: p('text', '問題', { req: true }), yes: p('text', '「是」的文字', { def: '好' }), no: p('text', '「否」的文字', { def: '不要' }), default: p('enum', '預設', { values: ['yes', 'no'], def: 'no' }) },
    run: function (rt, P, node) { return { wait: rt.request('confirm', P.seat, node, P) }; } });
  def('choice.number', 'choice', { zh: '選數字', help: '讓玩家選一個數字（出價、付款）。', provides: { amount: 'int' },
    params: { seat: seatP('誰'), prompt: p('text', '問題', { req: true }), min: p('int', '最小', { def: { lit: 0 } }), max: p('int', '最大', { req: true }), step: p('num', '間隔', { min: 1, max: 1000, def: 1 }), default: p('int', '預設', { def: { lit: 0 } }) },
    run: function (rt, P, node) { return { wait: rt.request('number', P.seat, node, P) }; } });

  // 5 隨機 Random（只用引擎的種子亂數流）
  def('rand.roll', 'random', { zh: '擲骰', help: '用專案宣告的骰子擲 n 顆；點數由引擎決定，畫面只負責演出。', provides: { dice: 'list', sum: 'int', doubles: 'bool' },
    params: { die: p('ref', '骰子', { ref: 'dice', req: true }), n: p('num', '顆數', { min: 1, max: 6, def: 2 }), bonus: p('int', '加值', { def: { lit: 0 } }) },
    run: function (rt, P) { rt.roll(P.die, P.n || 1, P.bonus || 0); return 'next'; } });
  def('rand.branch', 'random', { zh: '隨機事件（加權）', help: '依整數權重隨機走一條分支；每個分支一個輸出埠。', out: ['dyn'], provides: { branch: 'str' },
    params: { branches: p('raw', '分支', { req: true, help: '[{ id, weight }]' }) },
    run: function (rt, P, node) { var b = node.params.branches || [], w = b.map(function (x) { return x.weight | 0; }), i = rt.rng().weighted(w); var id = i >= 0 ? b[i].id : null; rt.ctx.branch = id; return id; } });
  def('rand.pick', 'random', { zh: '加權抽選', help: '從集合裡隨機抽 1 個。', out: ['next', 'none'], provides: { picked: 'id' }, params: { from: p('set', '從哪些', { req: true }) }, run: function (rt, P) { if (!P.from.length) { rt.ctx.picked = null; return 'none'; } rt.ctx.picked = P.from[rt.rng().int(P.from.length)]; return 'next'; } });
  def('rand.chance', 'random', { zh: '機率', help: '千分之幾的機率走「是」。', out: ['yes', 'no'], params: { permille: p('int', '機率（千分比）', { req: true }) }, run: function (rt, P) { return rt.rng().chance(P.permille) ? 'yes' : 'no'; } });
  def('rand.int', 'random', { zh: '隨機整數', help: '在 min…max 之間抽一個整數放進情境 value。', provides: { value: 'int' }, params: { min: p('int', '最小', { def: { lit: 1 } }), max: p('int', '最大', { req: true }) }, run: function (rt, P) { rt.ctx.value = rt.rng().range(P.min, P.max); return 'next'; } });

  // 6 變數 Variable
  var VARP = { scope: p('enum', '範圍', { values: ['game', 'seat', 'tile'], def: 'game' }), of: p('id', '對象（玩家或地塊）'), name: p('ref', '變數', { ref: 'variables', req: true }) };
  def('var.set', 'variable', { zh: '設定變數', help: '把變數設成一個值（會被宣告的上下限夾住）。', params: Object.assign({ value: p('val', '值', { req: true }) }, VARP), run: function (rt, P) { rt.varSet(P.scope || 'game', P.of, P.name, P.value); return 'next'; } });
  def('var.add', 'variable', { zh: '變數加減', help: '整數變數加上一個值（負的就是減）。', params: Object.assign({ value: p('int', '加多少', { req: true }) }, VARP), run: function (rt, P) { rt.varSet(P.scope || 'game', P.of, P.name, (rt.varGet(P.scope || 'game', P.of, P.name) | 0) + P.value); return 'next'; } });
  def('var.toggle', 'variable', { zh: '開關變數', help: '真假變數反過來。', params: VARP, run: function (rt, P) { rt.varSet(P.scope || 'game', P.of, P.name, !rt.varGet(P.scope || 'game', P.of, P.name)); return 'next'; } });

  // 7 計時 Timer（全部用遊戲時間：回合與輪；真實時間永遠不決定狀態）
  def('timer.turns', 'timer', { zh: '持續回合', help: '過了幾個回合（或幾輪）之後觸發「計時到了」。', params: { id: p('text', '計時器 id', { req: true }), count: p('num', '幾個', { min: 1, max: 99, def: 1 }), unit: p('enum', '單位', { values: ['turn', 'round'], def: 'round' }) }, run: function (rt, P) { rt.timerAdd(P.id, P.count || 1, P.unit || 'round'); return 'next'; } });
  def('timer.delay', 'timer', { zh: '延遲', help: '先往下走；「稍後」這條鏈等到指定時間點才執行（情境會保存下來）。', out: ['next', 'later'], params: { until: p('enum', '等到', { values: ['endOfTurn', 'nextTurn', 'endOfRound'], def: 'endOfTurn' }) }, run: function (rt, P, node) { rt.delay(node, P.until || 'endOfTurn'); return 'next'; } });
  def('timer.cancel', 'timer', { zh: '取消計時', help: '取消一個還沒到的計時器。', params: { id: p('text', '計時器 id', { req: true }) }, run: function (rt, P) { rt.timerCancel(P.id); return 'next'; } });
  def('timer.countdown', 'timer', { zh: '倒數（真實秒數）', help: '研究中：倒數由畫面計時，時間到以 TIMEOUT 行動送出（重播不靠真實時間）。', slice: 0, params: {}, run: function () { return 'next'; } });

  // 8 循環 Loop（▶body 走完自動回來；集合在第一次進入前算好，迴圈裡改不了自己的長度）
  var LOOP = { out: ['body', 'done'], provides: { it: 'id', index: 'int' } };
  var LOOPMAX = p('num', '最多幾次', { min: 1, max: LIMITS.loopHard, def: LIMITS.loop });
  def('loop.repeat', 'loop', Object.assign({ zh: '重複執行', help: '把 ▶body 跑 n 次。', params: { times: p('int', '次數', { req: true }), max: LOOPMAX }, items: function (rt, P) { var n = Math.max(0, P.times | 0), a = []; for (var i = 0; i < n && i <= LIMITS.loopHard; i++) a.push(i); return a; } }, LOOP));
  def('loop.eachSeat', 'loop', Object.assign({ zh: '逐一處理玩家', help: '對每位（沒出局的）玩家跑一次 ▶body；情境 it＝那位玩家。', params: { order: p('enum', '順序', { values: ['seat', 'fromActor'], def: 'seat' }), alive: p('num', '只算沒出局的', { min: 0, max: 1, def: 1 }), max: LOOPMAX }, items: function (rt, P) { return rt.seatList(P.order || 'seat', P.alive !== 0); } }, LOOP));
  def('loop.eachTile', 'loop', Object.assign({ zh: '逐一處理地塊', help: '對集合裡的每個地塊跑一次 ▶body。', params: { set: p('set', '哪些地塊', { req: true }), max: LOOPMAX }, items: function (rt, P) { return P.set; } }, LOOP));
  def('loop.eachCard', 'loop', Object.assign({ zh: '逐一處理卡牌', help: '對集合裡的每張牌跑一次 ▶body。', params: { set: p('set', '哪些牌', { req: true }), max: LOOPMAX }, items: function (rt, P) { return P.set; } }, LOOP));
  def('loop.while', 'loop', Object.assign({ zh: '當條件成立時重複', help: '每一圈開始前檢查條件；max 必填（防無限循環）。', params: { cond: p('raw', '條件', { req: true }), max: p('num', '最多幾次', { min: 1, max: LIMITS.loopHard, req: true }) }, whileLoop: true }, LOOP));
  def('loop.break', 'loop', { zh: '跳出迴圈', help: '結束最內層的迴圈，走它的 ▶done。', out: [], isBreak: true, run: function () { return null; } });

  // 9 區域 Zone
  def('zone.deal', 'zone', { zh: '發牌', help: '從共用區域發給每位玩家 n 張到他的個人區域。', params: { from: p('ref', '從', { ref: 'zones', req: true }), to: p('ref', '到（個人區域）', { ref: 'zones', req: true }), n: p('int', '每人幾張', { def: { lit: 1 } }) }, run: function (rt, P) { rt.seatList('seat', true).forEach(function (s) { rt.draw(s, P.from, P.to, P.n, null); }); return 'next'; } });
  def('zone.refill', 'zone', { zh: '洗回牌庫', help: '把一個區域的牌全部移到另一個區域並洗牌（棄牌洗回牌庫）。', params: { from: p('ref', '從', { ref: 'zones', req: true }), to: p('ref', '到', { ref: 'zones', req: true }) }, run: function (rt, P) { rt.moveCards(rt.zoneList(P.from, null), P.to, null, 'top'); rt.shuffleZone(P.to, null); return 'next'; } });
  def('zone.moveAll', 'zone', { zh: '整區移動', help: '把一個區域的牌全部移到另一個區域（不洗）。', params: { from: p('ref', '從', { ref: 'zones', req: true }), fromSeat: seatP('從誰的', null), to: p('ref', '到', { ref: 'zones', req: true }), toSeat: seatP('到誰的', null) }, run: function (rt, P) { rt.moveCards(rt.zoneList(P.from, P.fromSeat), P.to, P.toSeat, 'top'); return 'next'; } });

  // 10 結算 Resolve（規則的 priority＝優先權；觸發順序固定：priority 大的先、同分照規則在專案裡的順序）
  def('resolve.checks', 'resolve', { zh: '狀態更新', help: '現在就檢查一次勝負與上限（每個行動結束後引擎也會自動檢查）。', run: function (rt) { rt.checks(); return 'next'; } });
  def('resolve.score', 'resolve', { zh: '計分表', help: '照幾列運算式替每位玩家計分，存進席位變數並公開計分表。', params: { rows: p('raw', '計分列', { req: true, help: '[{ label, expr }]；expr 裡用情境 it＝那位玩家' }), into: p('ref', '存進（席位變數）', { ref: 'variables', req: true }) }, run: function (rt, P, node) { rt.score(node.params.rows || [], P.into); return 'next'; } });
  def('resolve.halt', 'resolve', { zh: '停止這條規則', help: '這次觸發到這裡為止（後面的節點不跑）。', out: [], run: function () { return null; } });

  // 11 視覺 Visual（只加演出提示，不讀也不寫遊戲狀態；跳過不影響結果）
  def('fx.anim', 'visual', { zh: '播放動畫', help: '請畫面在地塊、棋子或玩家上播放一段動畫。', params: { target: p('id', '目標', { def: { ctx: 'tile' } }), anim: p('enum', '動畫', { values: ['glow', 'bounce', 'sparkle', 'coins', 'smoke', 'bloom'], def: 'glow' }), ms: p('num', '毫秒', { min: 0, max: 3000, def: 600 }) }, run: function (rt, P) { rt.fx('FX', { anim: P.anim || 'glow', target: P.target == null ? null : P.target, ms: P.ms || 600 }); return 'next'; } });
  def('fx.sound', 'visual', { zh: '音效', help: '播放一個音效（名單由畫面決定，找不到就安靜）。', params: { id: p('enum', '音效', { values: ['coin', 'bell', 'dice', 'build', 'card', 'rain', 'magic', 'fail'], def: 'bell' }) }, run: function (rt, P) { rt.fx('SOUND', { id: P.id || 'bell' }); return 'next'; } });
  def('fx.camera', 'visual', { zh: '鏡頭切換', help: '鏡頭移到地塊、棋子、玩家或全景。', params: { to: p('id', '對象（留空＝全景）'), ms: p('num', '毫秒', { min: 0, max: 3000, def: 700 }) }, run: function (rt, P) { rt.fx('CAMERA', { to: P.to == null ? 'overview' : P.to, ms: P.ms || 700 }); return 'next'; } });
  def('fx.banner', 'visual', { zh: '橫幅', help: '畫面中央出現一句話（可以用 {actor} {tile} {card}）。', params: { text: p('text', '文字', { req: true }), ms: p('num', '毫秒', { min: 0, max: 3000, def: 1400 }) }, run: function (rt, P) { rt.fx('BANNER', { text: rt.fmt(P.text), ms: P.ms || 1400 }); return 'next'; } });
  def('fx.wait', 'visual', { zh: '停頓', help: '演出時停一下（倍速與減少動態時自動縮短；不影響結果）。', params: { ms: p('num', '毫秒', { min: 0, max: 3000, def: 400 }) }, run: function (rt, P) { rt.fx('FX', { anim: 'wait', target: null, ms: P.ms || 400 }); return 'next'; } });

  // 12 勝負 Victory
  def('end.win', 'victory', { zh: '勝利', help: '宣布贏家，對局結束。', out: [], params: { winners: p('set', '贏家', { def: { list: [ACTOR] } }), reason: p('text', '原因', { def: '達成勝利條件' }) }, run: function (rt, P) { rt.end(P.winners, P.reason || '達成勝利條件'); return null; } });
  def('end.draw', 'victory', { zh: '平局', help: '沒有贏家，對局結束。', out: [], params: { reason: p('text', '原因', { def: '平局' }) }, run: function (rt, P) { rt.end([], P.reason || '平局'); return null; } });
  def('end.rank', 'victory', { zh: '依分數排名', help: '每位沒出局的玩家算一次分數（情境 it＝那位玩家），最高的贏（同分一起贏）。', out: [], params: { by: p('raw', '分數', { req: true }), reason: p('text', '原因', { def: '比較分數' }) }, run: function (rt, P, node) { rt.rank(node.params.by, P.reason || '比較分數'); return null; } });
  def('end.coop', 'victory', { zh: '合作任務完成', help: '所有玩家一起贏（成功）或一起輸（失敗）。', out: [], params: { result: p('enum', '結果', { values: ['success', 'fail'], def: 'success' }), reason: p('text', '原因', { def: '合作任務' }) }, run: function (rt, P) { rt.end(P.result === 'fail' ? [] : rt.seatList('seat', false), P.reason || '合作任務'); return null; } });

  // ───────── 給編輯器與驗證器的查詢 ─────────
  function get(type) { return Object.prototype.hasOwnProperty.call(DEFS, type) ? DEFS[type] : null; }
  function list(o) {
    o = o || {};
    return ORDER.map(function (t) { return DEFS[t]; }).filter(function (d) { return (!o.family || d.family === o.family) && (o.slice === undefined || d.slice === o.slice); });
  }
  /** 給編輯器的純資料版本（沒有函式）：調色盤、參數表單、埠 */
  function palette() {
    return FAMILIES.map(function (f) {
      return { id: f.id, zh: f.zh, en: f.en, note: f.note, nodes: list({ family: f.id }).map(function (d) {
        return { type: d.type, zh: d.zh, help: d.help, in: d.in, out: d.out.slice(), params: JSON.parse(JSON.stringify(d.params)), provides: JSON.parse(JSON.stringify(d.provides)), cost: d.cost, status: d.slice ? 'ready' : 'research' };
      }) };
    });
  }
  /** 一個節點實際的輸出埠（多選一、隨機分支的埠由參數決定） */
  function ports(node) {
    var d = get(node && node.type);
    if (!d) return [];
    if (d.out.length === 1 && d.out[0] === 'dyn') {
      var arr = d.type === 'choice.options' ? (node.params && node.params.options) : (node.params && node.params.branches);
      return Array.isArray(arr) ? arr.map(function (x) { return x && typeof x.id === 'string' ? x.id : null; }).filter(Boolean) : [];
    }
    return d.out.slice();
  }

  var API = {
    version: VERSION, LIMITS: LIMITS, FAMILIES: FAMILIES, TILE_TYPES: TILE_TYPES, CARD_TYPES: CARD_TYPES, ENV_KEYS: ENV_KEYS, STATS: STATS,
    ACTION_TYPES: ACTION_TYPES, CHOOSE: CHOOSE, CTX: CTX, PROPS: PROPS, EVALS: EVALS, SYS: SYS, OPS: OPS, CMPS: CMPS,
    DEFS: DEFS, get: get, list: list, palette: palette, ports: ports,
    has: function (type) { return !!get(type); },
    count: function () { return ORDER.length; }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.BGNodes = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
