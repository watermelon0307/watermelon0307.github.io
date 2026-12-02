/* 桌遊工坊 · 卡牌系統 BGCards（一般 script；資料模型與驗證在 Node 也能跑，DOM 只在呼叫渲染時才碰）
 *
 * 契約：ARCH.md f 節。這一頁是細節版。
 *
 * ── 資料（Node 可跑） ─────────────────────────────────────────────
 *   BGCards.validate(card, project?) → { ok, errors:[{ code, msg, path }], warnings:[…], card（正規化後的副本） }
 *       14 個欄位：① id ② name（多語，zh-Hant 必填）③ type ④ faction（陣營＋相剋）⑤ rarity ⑥ cost ⑦ stats
 *       ⑧ skill（綁規則 ruleRef＋說明）⑨ timing ⑩ target ⑪ duration ⑫ limit ⑬ visibility ⑭ tags
 *       另外：count、size、px（digital 的像素）、look、art、flavor。不認得的欄位丟掉並警告；__proto__ 之類的鍵直接拒絕。
 *   BGCards.validateDeck(cards, project?) → { ok, errors, warnings, cards, total }   （再加：id 重複、張數）
 *   BGCards.canSee(card, viewer, { owner }) → bool       只是方便的小工具；真正的 canView 由牌桌依觀測決定（ARCH f.5）
 *   BGCards.describe(card, opts) → 這張牌會畫出什麼（純資料）。canView:false 時只有 { face:'back', … }，完全不含牌的資訊。
 *   BGCards.SIZES / LOOKS / ANIMS / TYPES / FRAMES / TIMINGS / TARGETS
 *
 * ── 畫面（瀏覽器） ───────────────────────────────────────────────
 *   BGCards.render(card, { look, size, face:'front'|'back', canView, scale, px, project, art, back }) → HTMLCanvasElement
 *       canView:false（或 face:'back'，或 card 是 { back:true }）只畫牌背：牌面的 canvas、文字、data-* 根本不建立。
 *       opts.art：上傳的圖（HTMLImageElement／ImageBitmap／canvas），蓋掉程序化插畫。opts.back：{ tone:'felt'|'wine'|'navy', mark } 全副牌同一個。
 *   BGCards.texture(card, { look, canView, project }) → 512×716 的 canvas（3D 牌桌的正面；材質的反光烘焙成靜態）
 *   BGCards.threeTexture(card, opts, W3D.T) → THREE.CanvasTexture（直接給 W3DTabletop.card({ front, back })）
 *   BGCards.mount(el, card, { look, size, canView, tilt:true, gyro:false, project, art, back }) → ctl
 *       ctl.setTilt(x, y)   -1…1（指標位置或陀螺儀；外部也可以直接餵）
 *       ctl.play(anim, opts) → Promise      八種：draw flip summon upgrade fan hover shuffle discard
 *       ctl.reveal(card)    從牌背翻成牌面（只在拿到權限之後呼叫）
 *       ctl.hide()          翻回牌背並把牌面整個拆掉（權限被收回）
 *       ctl.update(card)、ctl.setLook(look)、ctl.gyro() → Promise<'on'|'denied'|'none'>、ctl.park()、ctl.unpark()、ctl.dispose()
 *   BGCards.hand(el, cards, { look, canView, onPick, project, back }) → { set(cards), play(anim, idx), select(i), dispose() }
 *       cards 裡可以混 { back:true }（別人的牌）；canView 可以是 bool 或 (card, i) => bool。
 *
 * 亂數：卡圖的程序化插畫用自己的雜湊亂數（由卡牌 id＋art.seed 決定，同一張牌永遠畫得一樣），不碰 Math.random，也不碰對局的亂數流。
 * 效能：rAF 只在指標拖曳、陀螺儀開著、或回彈還沒停下時跑；will-change 只加在正在被拖的那一張。停放（park）時全部停止。
 */
(function (root) {
  'use strict';

  // ═════════════════════════════════════════ 常數 ═════════════════════════════════════════
  var ID = /^[a-z][a-z0-9_]{0,47}$/;
  var ASSET = /^[a-z]+:[a-z0-9_]{1,48}$/;
  var LANG = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;
  var BAD_KEYS = { __proto__: 1, constructor: 1, prototype: 1 };

  // f.2 尺寸：mm；status ok｜research
  var SIZES = [
    { id: 'standard', zh: '標準卡牌', w: 63, h: 88, status: 'ok' },
    { id: 'jp-small', zh: '日式小型卡', w: 59, h: 86, status: 'ok' },
    { id: 'tarot', zh: '塔羅牌', w: 70, h: 120, status: 'ok' },
    { id: 'mini', zh: '迷你卡牌', w: 44, h: 67, status: 'ok' },
    { id: 'square', zh: '方形卡牌', w: 70, h: 70, status: 'ok' },
    { id: 'hero', zh: '大型角色卡', w: 100, h: 150, status: 'ok' },
    { id: 'event-long', zh: '長條事件卡', w: 50, h: 140, status: 'ok' },
    { id: 'digital', zh: '數位專用卡牌', w: null, h: null, status: 'ok', note: '自訂像素尺寸（px: { w, h }，64–4096）' },
    { id: 'round', zh: '圓形卡', w: 70, h: 70, status: 'research' },
    { id: 'hex', zh: '六角形卡', w: 70, h: 80, status: 'research' },
    { id: 'custom-shape', zh: '異形卡', w: null, h: null, status: 'research' }
  ];
  // f.3 材質
  var LOOKS = [
    { id: 'foil-holo', zh: '全息雷射', en: 'Holo foil', status: 'ok' },
    { id: 'emboss-gold', zh: '浮雕燙金', en: 'Gilt relief', status: 'ok' },
    { id: 'glass', zh: '透明琉璃', en: 'Clear glass', status: 'ok' },
    { id: 'parchment', zh: '古董羊皮紙', status: 'research' }, { id: 'velvet-silver', zh: '絲絨銀雕', status: 'research' },
    { id: 'pearl-candy', zh: '珠光糖果', status: 'research' }, { id: 'stardust', zh: '碎星', status: 'research' },
    { id: 'aurora', zh: '極光', status: 'research' }, { id: 'liquid-metal', zh: '液態金屬', status: 'research' },
    { id: 'crystal', zh: '晶體折射', status: 'research' }, { id: 'glitch', zh: '像素故障', status: 'research' },
    { id: 'ink-flow', zh: '流動墨水', status: 'research' }, { id: 'embroidery', zh: '刺繡布料', status: 'research' },
    { id: 'woodcut', zh: '木刻', status: 'research' }, { id: 'ceramic', zh: '陶瓷', status: 'research' },
    { id: 'petals', zh: '浮動花瓣', status: 'research' }, { id: 'ripple', zh: '水波紋', status: 'research' }
  ];
  // f.4 動畫
  var ANIMS = [
    { id: 'draw', zh: '抽卡' }, { id: 'flip', zh: '翻面' }, { id: 'summon', zh: '召喚' }, { id: 'upgrade', zh: '升級' },
    { id: 'fan', zh: '展開' }, { id: 'hover', zh: '懸浮' }, { id: 'shuffle', zh: '洗牌' }, { id: 'discard', zh: '棄牌' }
  ];
  // 卡框（六種）：同一種卡框＝同一套形狀語彙（標題帶、卡圖窗、角飾）
  var FRAMES = {
    cornice: { zh: '簷口框', note: '建築系：平頂簷口、山牆、壁柱' },
    ticket: { zh: '車票框', note: '路線系：打孔缺口、齒孔線' },
    orbit: { zh: '天象框', note: '環境系：圓窗、軌道環、星點' },
    ledger: { zh: '帳冊框', note: '商業與收藏：遮雨棚波浪邊、切角' },
    folio: { zh: '書冊框', note: '劇情與任務：尖拱窗、書籤緞帶' },
    portrait: { zh: '肖像框', note: '角色：橢圓浮雕窗、月桂線' }
  };
  // 17 種類型（前 12 種是「卡牌→棋盤」）。slice：Slice 1 的棋盤效果有沒有真的接上（與 bg-nodes.js 的 CARD_TYPES 一致）
  // c：卡身的三個色（深、中、光暈），全部壓低彩度
  var TYPES = {
    building: { zh: '建築卡', en: 'BUILDING', frame: 'cornice', board: 1, slice: 1, effect: '在指定地塊放置建築', c: ['#3A2620', '#6B4334', 'rgba(232,168,120,.30)'] },
    upgrade: { zh: '升級卡', en: 'UPGRADE', frame: 'cornice', board: 1, slice: 1, effect: '更換高階建築模型', c: ['#2E2818', '#655430', 'rgba(240,206,130,.32)'] },
    road: { zh: '道路卡', en: 'ROAD', frame: 'ticket', board: 1, slice: 0, effect: '建造或重新連接道路', c: ['#232A22', '#4C5A44', 'rgba(190,214,170,.26)'] },
    teleport: { zh: '傳送卡', en: 'TELEPORT', frame: 'ticket', board: 1, slice: 1, effect: '移動至指定區域', c: ['#1C2036', '#3E4672', 'rgba(170,180,255,.30)'] },
    weather: { zh: '天氣卡', en: 'WEATHER', frame: 'orbit', board: 1, slice: 1, effect: '改變全場環境', c: ['#1A2630', '#3B5566', 'rgba(170,214,240,.28)'] },
    festival: { zh: '節慶卡', en: 'FESTIVAL', frame: 'orbit', board: 1, slice: 0, effect: '解鎖活動場景', c: ['#311A22', '#6E3446', 'rgba(255,170,150,.30)'] },
    commerce: { zh: '商業卡', en: 'COMMERCE', frame: 'ledger', board: 1, slice: 1, effect: '改變商店收入', c: ['#272412', '#5C5426', 'rgba(236,214,140,.30)'] },
    collection: { zh: '收藏卡', en: 'COLLECTION', frame: 'ledger', board: 1, slice: 0, effect: '在個人展覽館展示', c: ['#251C2E', '#55416A', 'rgba(214,180,240,.28)'] },
    terrain: { zh: '地形卡', en: 'TERRAIN', frame: 'cornice', board: 1, slice: 0, effect: '放置新的地圖板塊', c: ['#1C2619', '#435A36', 'rgba(190,226,150,.26)'] },
    quest: { zh: '任務卡', en: 'QUEST', frame: 'folio', board: 1, slice: 0, effect: '生成特殊任務地點', c: ['#2C2016', '#6A4A2C', 'rgba(240,190,130,.28)'] },
    character: { zh: '角色卡', en: 'CHARACTER', frame: 'portrait', board: 1, slice: 0, effect: '召喚對應棋子', c: ['#18252B', '#355561', 'rgba(150,220,220,.26)'] },
    story: { zh: '劇情卡', en: 'STORY', frame: 'folio', board: 1, slice: 0, effect: '切換章節或子棋盤', c: ['#2A1616', '#5E2E2E', 'rgba(240,160,150,.26)'] },
    item: { zh: '道具卡', en: 'ITEM', frame: 'ledger', board: 0, slice: 1, c: ['#20241F', '#4A5246', 'rgba(210,220,200,.24)'] },
    event: { zh: '事件卡', en: 'EVENT', frame: 'orbit', board: 0, slice: 1, c: ['#241C28', '#4E3C56', 'rgba(220,190,240,.24)'] },
    property: { zh: '地契卡', en: 'PROPERTY', frame: 'cornice', board: 0, slice: 1, c: ['#26211A', '#5A4C38', 'rgba(230,210,170,.24)'] },
    skill: { zh: '技能卡', en: 'SKILL', frame: 'folio', board: 0, slice: 1, c: ['#1A2224', '#3A4E52', 'rgba(170,230,230,.24)'] },
    custom: { zh: '自訂卡', en: 'CUSTOM', frame: 'portrait', board: 0, slice: 1, c: ['#22211E', '#4A4740', 'rgba(220,214,200,.22)'] }
  };
  var TYPE_ORDER = Object.keys(TYPES);
  var TIMINGS = { onDraw: '抽到時', onPlay: '打出時', onTurnStart: '回合開始', onTurnEnd: '回合結束', onDiscard: '棄掉時', passive: '常駐' };
  var TARGETS = { self: '自己', seat: '任一玩家', otherSeat: '其他玩家', piece: '棋子', tile: '地塊', none: '不需目標' };
  var VIS = { public: '公開', owner: '私人', seats: '指定玩家' };
  var STAT_ZH = { power: '力量', prestige: '聲望', level: '等級', levels: '升級', rent: '租金', income: '收入', hp: '體力', atk: '攻擊', def: '防禦', speed: '速度', range: '射程', need_shop: '需商店', turns: '回合', steps: '步數', bonus: '加成' };
  var RES_GLYPH = { coin: 'coin', gold: 'coin', money: 'coin', energy: 'bolt', mana: 'bolt', ap: 'hourglass', action: 'hourglass', actions: 'hourglass', gem: 'gem', star: 'star' };
  var DEFAULT_RARITY = { common: { name: '平凡', color: '#BDB9A6', tier: 0 }, uncommon: { name: '少見', color: '#B9C8A8', tier: 1 }, rare: { name: '珍稀', color: '#C9AE7C', tier: 1 }, epic: { name: '傳說', color: '#D69D8E', tier: 2 }, legendary: { name: '傳說', color: '#D69D8E', tier: 2 } };
  var FACTION_ZH = { rose: '薔薇', clock: '鐘塔', manor: '莊園', moon: '月影', sea: '深海', neon: '霓虹' };
  var KNOWN = ['id', 'name', 'type', 'faction', 'rarity', 'cost', 'stats', 'skill', 'timing', 'target', 'duration', 'limit', 'visibility', 'tags', 'count', 'size', 'px', 'look', 'art', 'flavor'];
  var LIM = { name: 40, nameOther: 80, text: 400, flavor: 200, tag: 24, tags: 32, stats: 16, cost: 8, amount: 999999, stat: 999999, count: 64, turns: 99, seats: 16, filterDepth: 6, filterKeys: 64 };

  function lookOf(id) { for (var i = 0; i < LOOKS.length; i++) if (LOOKS[i].id === id) return LOOKS[i]; return null; }
  function sizeDef(id) { for (var i = 0; i < SIZES.length; i++) if (SIZES[i].id === id) return SIZES[i]; return null; }
  function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function isInt(v) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v; }
  function clone(v, depth) {
    depth = depth || 0;
    if (depth > 12) return null;
    if (Array.isArray(v)) return v.map(function (x) { return clone(x, depth + 1); });
    if (isObj(v)) { var o = {}; Object.keys(v).forEach(function (k) { if (!BAD_KEYS[k]) o[k] = clone(v[k], depth + 1); }); return o; }
    return v;
  }
  function hasBadKey(v, depth) {
    depth = depth || 0;
    if (depth > 12 || v === null || typeof v !== 'object') return false;
    var ks = Object.getOwnPropertyNames(v);
    for (var i = 0; i < ks.length; i++) { if (BAD_KEYS[ks[i]]) return ks[i]; var r = hasBadKey(v[ks[i]], depth + 1); if (r) return r; }
    return false;
  }
  function strOk(s, max) { return typeof s === 'string' && s.length <= max && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(s); }
  function len(s) { return Array.from(String(s)).length; }

  // ═════════════════════════════════════════ 驗證 ═════════════════════════════════════════
  function validate(card, project) {
    var errors = [], warnings = [];
    function E(code, msg, path) { errors.push({ code: code, msg: msg, path: path }); }
    function W(code, msg, path) { warnings.push({ code: code, msg: msg, path: path }); }
    if (!isObj(card)) { E('SCHEMA', '卡牌要是一個物件', '$'); return { ok: false, errors: errors, warnings: warnings, card: null }; }
    var bad = hasBadKey(card);
    if (bad) { E('SCHEMA', '卡牌資料裡有不允許的鍵：' + bad, '$'); return { ok: false, errors: errors, warnings: warnings, card: null }; }
    var P = isObj(project) ? project : null;
    var refs = { resources: idset(P && P.resources), rarities: idset(P && P.rarities), rules: idset(P && P.rules), factions: idset(P && P.factions) };
    var c = {};
    Object.keys(card).forEach(function (k) { if (KNOWN.indexOf(k) < 0) W('UNKNOWN', '不認得的欄位「' + k + '」，已略過', '$.' + k); });

    // ① id
    if (typeof card.id !== 'string' || !ID.test(card.id)) E('SCHEMA', '卡牌 ID 要以小寫英文字母開頭，只用小寫英數字與底線，最多 48 字', '$.id');
    else c.id = card.id;

    // ② name（多語）
    var nm = card.name;
    if (typeof nm === 'string') nm = { 'zh-Hant': nm };
    if (!isObj(nm)) E('SCHEMA', '卡名要寫成 { "zh-Hant": "…", "en": "…" }', '$.name');
    else {
      c.name = {};
      var zh = nm['zh-Hant'];
      if (typeof zh !== 'string' || !zh.trim()) E('SCHEMA', '卡名要有繁體中文（zh-Hant）', '$.name.zh-Hant');
      else if (!strOk(zh, 200) || len(zh) > LIM.name) E('RANGE', '繁體中文卡名最多 ' + LIM.name + ' 字', '$.name.zh-Hant');
      else c.name['zh-Hant'] = zh.trim();
      Object.keys(nm).forEach(function (lg) {
        if (lg === 'zh-Hant') return;
        if (!LANG.test(lg)) { W('UNKNOWN', '不認得的語言代碼「' + lg + '」，已略過', '$.name.' + lg); return; }
        if (!strOk(nm[lg], 400) || len(nm[lg]) > LIM.nameOther) { E('RANGE', '卡名（' + lg + '）要是 ' + LIM.nameOther + ' 字以內的文字', '$.name.' + lg); return; }
        if (nm[lg].trim()) c.name[lg] = nm[lg].trim();
      });
      if (c.name['zh-Hant'] && /[<>]/.test(c.name['zh-Hant'])) W('SCHEMA', '卡名裡有 < 或 >，畫面會原樣顯示成文字', '$.name.zh-Hant');
    }

    // ③ type
    if (!TYPES[card.type]) E('SCHEMA', '類型要是這幾種之一：' + TYPE_ORDER.join('、'), '$.type');
    else {
      c.type = card.type;
      if (TYPES[c.type].board && !TYPES[c.type].slice) W('RESEARCH', '「' + TYPES[c.type].zh + '」的棋盤效果研究中', '$.type');
    }

    // ④ faction＋相剋
    if (card.faction !== undefined && card.faction !== null) {
      var f = typeof card.faction === 'string' ? { id: card.faction } : card.faction;
      if (!isObj(f) || typeof f.id !== 'string' || !ID.test(f.id)) E('SCHEMA', '陣營要寫成 { id, beats:[…], weakTo:[…] }，id 用小寫英數字與底線', '$.faction');
      else {
        c.faction = { id: f.id, beats: [], weakTo: [] };
        ['beats', 'weakTo'].forEach(function (k) {
          if (f[k] === undefined) return;
          if (!Array.isArray(f[k]) || f[k].length > 16) { E('SCHEMA', '陣營的 ' + k + ' 要是最多 16 個陣營 id 的陣列', '$.faction.' + k); return; }
          f[k].forEach(function (x, i) {
            if (typeof x !== 'string' || !ID.test(x)) E('SCHEMA', '陣營 id 格式不對', '$.faction.' + k + '[' + i + ']');
            else if (x === f.id) E('SCHEMA', '陣營不能剋自己或被自己剋', '$.faction.' + k + '[' + i + ']');
            else if (c.faction[k].indexOf(x) < 0) c.faction[k].push(x);
          });
        });
        c.faction.beats.forEach(function (x) { if (c.faction.weakTo.indexOf(x) >= 0) E('SCHEMA', '同一個陣營不能同時「剋」又「被剋」：' + x, '$.faction'); });
        if (refs.factions) [f.id].concat(c.faction.beats, c.faction.weakTo).forEach(function (x) { if (!refs.factions[x]) E('REF', '陣營不存在：' + x, '$.faction'); });
      }
    }

    // ⑤ rarity
    if (card.rarity !== undefined && card.rarity !== null) {
      if (typeof card.rarity !== 'string' || !ID.test(card.rarity)) E('SCHEMA', '稀有度要是稀有度表裡的 id', '$.rarity');
      else if (refs.rarities && !refs.rarities[card.rarity]) E('REF', '稀有度不存在：' + card.rarity, '$.rarity');
      else c.rarity = card.rarity;
    }

    // ⑥ cost
    if (card.cost !== undefined) {
      if (!Array.isArray(card.cost) || card.cost.length > LIM.cost) E('SCHEMA', '費用要是最多 ' + LIM.cost + ' 項的 [{ res, amount }]', '$.cost');
      else {
        c.cost = []; var seen = {};
        card.cost.forEach(function (x, i) {
          var p = '$.cost[' + i + ']';
          if (!isObj(x) || typeof x.res !== 'string' || !ID.test(x.res)) { E('SCHEMA', '費用要寫成 { res: 資源 id, amount: 整數 }', p); return; }
          if (!isInt(x.amount) || x.amount < 0 || x.amount > LIM.amount) { E('RANGE', '費用要是 0 到 ' + LIM.amount + ' 的整數', p + '.amount'); return; }
          if (seen[x.res]) { E('SCHEMA', '同一種資源的費用寫了兩次：' + x.res, p); return; }
          if (refs.resources && !refs.resources[x.res]) { E('REF', '費用的資源不存在：' + x.res, p + '.res'); return; }
          seen[x.res] = 1; c.cost.push({ res: x.res, amount: x.amount });
        });
      }
    }

    // ⑦ stats
    if (card.stats !== undefined) {
      if (!isObj(card.stats)) E('SCHEMA', '數值要寫成 { 名稱: 整數 }', '$.stats');
      else {
        var ks = Object.keys(card.stats);
        if (ks.length > LIM.stats) E('RANGE', '數值欄位最多 ' + LIM.stats + ' 個', '$.stats');
        else {
          c.stats = {};
          ks.forEach(function (k) {
            var v = card.stats[k];
            if (!ID.test(k)) E('SCHEMA', '數值名稱要用小寫英數字與底線：' + k, '$.stats.' + k);
            else if (!isInt(v) || Math.abs(v) > LIM.stat) E('RANGE', '數值要是 ±' + LIM.stat + ' 以內的整數', '$.stats.' + k);
            else c.stats[k] = v;
          });
        }
      }
    }

    // ⑧ skill（綁規則）
    if (card.skill !== undefined && card.skill !== null) {
      var s = typeof card.skill === 'string' ? { text: card.skill } : card.skill;
      if (!isObj(s)) E('SCHEMA', '技能要寫成 { ruleRef: 規則 id, text: 說明 }', '$.skill');
      else {
        c.skill = {};
        if (s.ruleRef !== undefined && s.ruleRef !== null) {
          if (typeof s.ruleRef !== 'string' || !ID.test(s.ruleRef)) E('SCHEMA', '技能綁定的規則 id 格式不對', '$.skill.ruleRef');
          else if (refs.rules && !refs.rules[s.ruleRef]) E('REF', '技能綁定的規則不存在：' + s.ruleRef, '$.skill.ruleRef');
          else c.skill.ruleRef = s.ruleRef;
        } else W('SCHEMA', '技能還沒有綁定規則：這張牌打出後不會有效果', '$.skill.ruleRef');
        if (s.text !== undefined) {
          if (!strOk(s.text, 4000) || len(s.text) > LIM.text) E('RANGE', '技能說明最多 ' + LIM.text + ' 字', '$.skill.text');
          else c.skill.text = s.text;
        }
      }
    }

    // ⑨ timing
    if (card.timing !== undefined) {
      if (!TIMINGS[card.timing]) E('SCHEMA', '觸發時機要是：' + Object.keys(TIMINGS).join('、'), '$.timing');
      else c.timing = card.timing;
    }

    // ⑩ target
    if (card.target !== undefined && card.target !== null) {
      var t = typeof card.target === 'string' ? { kind: card.target } : card.target;
      if (!isObj(t) || !TARGETS[t.kind]) E('SCHEMA', '使用目標要是：' + Object.keys(TARGETS).join('、'), '$.target');
      else {
        c.target = { kind: t.kind };
        if (t.filter !== undefined) {
          var fl = filterOk(t.filter, 0, { n: 0 });
          if (fl) E('SCHEMA', '目標篩選只能是純資料（' + fl + '）', '$.target.filter');
          else c.target.filter = clone(t.filter);
        }
      }
    }

    // ⑪ duration
    if (card.duration !== undefined && card.duration !== null) {
      var d = typeof card.duration === 'string' ? { kind: card.duration } : card.duration;
      if (!isObj(d) || ['instant', 'turns', 'permanent'].indexOf(d.kind) < 0) E('SCHEMA', '持續時間要是 instant、{ kind:"turns", n } 或 permanent', '$.duration');
      else if (d.kind === 'turns' && (!isInt(d.n) || d.n < 1 || d.n > LIM.turns)) E('RANGE', '持續回合數要是 1 到 ' + LIM.turns, '$.duration.n');
      else c.duration = d.kind === 'turns' ? { kind: 'turns', n: d.n } : { kind: d.kind };
    }

    // ⑫ limit＋count
    if (card.limit !== undefined && card.limit !== null) {
      if (!isObj(card.limit) || (card.limit.perDeck !== undefined && (!isInt(card.limit.perDeck) || card.limit.perDeck < 1 || card.limit.perDeck > LIM.count))) E('RANGE', '每副牌的數量上限要是 1 到 ' + LIM.count, '$.limit.perDeck');
      else c.limit = card.limit.perDeck === undefined ? {} : { perDeck: card.limit.perDeck };
    }
    if (card.count !== undefined) {
      if (!isInt(card.count) || card.count < 0 || card.count > LIM.count) E('RANGE', '張數要是 0 到 ' + LIM.count, '$.count');
      else c.count = card.count;
    }
    var per = c.limit && c.limit.perDeck, cnt = c.count === undefined ? 1 : c.count;
    if (per !== undefined && cnt > per) E('RANGE', '張數（' + cnt + '）超過每副牌的上限（' + per + '）', '$.count');

    // ⑬ visibility
    if (card.visibility !== undefined && card.visibility !== null) {
      var v = typeof card.visibility === 'string' ? { kind: card.visibility } : card.visibility;
      if (!isObj(v) || !VIS[v.kind]) E('SCHEMA', '可見性要是 public、owner 或 { kind:"seats", seats:[…] }', '$.visibility');
      else if (v.kind === 'seats') {
        if (!Array.isArray(v.seats) || !v.seats.length || v.seats.length > LIM.seats || v.seats.some(function (x) { return typeof x !== 'string' || !/^[a-z0-9_]{1,24}$/.test(x); })) E('SCHEMA', '指定玩家可見要列出 1 到 16 個席位 id', '$.visibility.seats');
        else c.visibility = { kind: 'seats', seats: v.seats.filter(function (x, i, a) { return a.indexOf(x) === i; }) };
      } else c.visibility = { kind: v.kind };
    }

    // ⑭ tags
    if (card.tags !== undefined) {
      if (!Array.isArray(card.tags) || card.tags.length > LIM.tags) E('SCHEMA', '特殊標籤要是最多 ' + LIM.tags + ' 個文字的陣列', '$.tags');
      else {
        c.tags = [];
        card.tags.forEach(function (x, i) {
          if (typeof x !== 'string' || !x.trim() || !strOk(x, 200) || len(x) > LIM.tag) E('RANGE', '每個標籤是 1 到 ' + LIM.tag + ' 字', '$.tags[' + i + ']');
          else if (c.tags.indexOf(x.trim()) >= 0) W('SCHEMA', '標籤重複：' + x, '$.tags[' + i + ']');
          else c.tags.push(x.trim());
        });
      }
    }

    // 外觀：size、px、look、art、flavor
    if (card.size !== undefined) {
      var sd = sizeDef(card.size);
      if (!sd) E('SCHEMA', '尺寸要是：' + SIZES.map(function (x) { return x.id; }).join('、'), '$.size');
      else { c.size = card.size; if (sd.status === 'research') W('RESEARCH', '「' + sd.zh + '」研究中，先用標準尺寸畫', '$.size'); }
    }
    if (card.px !== undefined) {
      if (!isObj(card.px) || !isInt(card.px.w) || !isInt(card.px.h) || card.px.w < 64 || card.px.h < 64 || card.px.w > 4096 || card.px.h > 4096) E('RANGE', '數位卡的像素尺寸 { w, h } 要在 64 到 4096', '$.px');
      else c.px = { w: card.px.w, h: card.px.h };
    }
    if (c.size === 'digital' && !c.px) E('SCHEMA', '數位專用卡牌要寫像素尺寸 px: { w, h }', '$.px');
    if (card.look !== undefined) {
      var lk = lookOf(card.look);
      if (!lk) E('SCHEMA', '材質要是：' + LOOKS.map(function (x) { return x.id; }).join('、'), '$.look');
      else { c.look = card.look; if (lk.status === 'research') W('RESEARCH', '材質「' + lk.zh + '」研究中，先用不反光的版本畫', '$.look'); }
    }
    if (card.art !== undefined && card.art !== null) {
      var a = card.art;
      if (!isObj(a) || ['procedural', 'upload', 'asset'].indexOf(a.kind) < 0) E('SCHEMA', '卡圖要寫成 { kind: procedural|upload|asset, … }', '$.art');
      else {
        c.art = { kind: a.kind };
        if (a.seed !== undefined) { if (!isInt(a.seed) || a.seed < 0 || a.seed > 2147483647) E('RANGE', '卡圖種子要是非負整數', '$.art.seed'); else c.art.seed = a.seed; }
        if (a.assetRef !== undefined && a.assetRef !== null) { if (typeof a.assetRef !== 'string' || !ASSET.test(a.assetRef)) E('SCHEMA', '資產鍵要寫成 類:名稱（例 bld:theatre）', '$.art.assetRef'); else c.art.assetRef = a.assetRef; }
        if (a.assetId !== undefined && a.assetId !== null) { if (typeof a.assetId !== 'string' || !/^[A-Za-z0-9_.-]{1,64}$/.test(a.assetId)) E('SCHEMA', '上傳圖片的 id 格式不對', '$.art.assetId'); else c.art.assetId = a.assetId; }
        if (a.kind === 'upload' && !c.art.assetId) E('SCHEMA', '上傳的卡圖要有 assetId', '$.art.assetId');
        if (a.kind === 'asset' && !c.art.assetRef) E('SCHEMA', '資產卡圖要有 assetRef', '$.art.assetRef');
      }
    }
    if (card.flavor !== undefined && card.flavor !== null) {
      if (!strOk(card.flavor, 2000) || len(card.flavor) > LIM.flavor) E('RANGE', '風味文字最多 ' + LIM.flavor + ' 字', '$.flavor');
      else c.flavor = card.flavor;
    }
    return { ok: errors.length === 0, errors: errors, warnings: warnings, card: errors.length ? null : c };
  }
  function idset(list) {
    if (!Array.isArray(list)) return null;
    var o = {}; list.forEach(function (x) { if (x && typeof x.id === 'string') o[x.id] = 1; }); return o;
  }
  function filterOk(v, depth, st) {
    if (depth > LIM.filterDepth) return '太深';
    if (++st.n > LIM.filterKeys) return '太多項';
    if (v === null || typeof v === 'boolean' || typeof v === 'string' || (typeof v === 'number' && isFinite(v))) return '';
    if (Array.isArray(v)) { for (var i = 0; i < v.length; i++) { var r = filterOk(v[i], depth + 1, st); if (r) return r; } return ''; }
    if (isObj(v)) { var ks = Object.keys(v); for (var j = 0; j < ks.length; j++) { if (BAD_KEYS[ks[j]]) return '不允許的鍵'; var q = filterOk(v[ks[j]], depth + 1, st); if (q) return q; } return ''; }
    return '不支援的值';
  }
  function validateDeck(cards, project) {
    var errors = [], warnings = [], out = [], ids = {}, total = 0;
    if (!Array.isArray(cards)) return { ok: false, errors: [{ code: 'SCHEMA', msg: '牌組要是陣列', path: '$' }], warnings: [], cards: [], total: 0 };
    if (cards.length > 2000) return { ok: false, errors: [{ code: 'RANGE', msg: '卡牌種類最多 2000 種', path: '$' }], warnings: [], cards: [], total: 0 };
    cards.forEach(function (card, i) {
      var r = validate(card, project), pre = '$[' + i + ']';
      r.errors.forEach(function (e) { errors.push({ code: e.code, msg: e.msg, path: pre + e.path.slice(1) }); });
      r.warnings.forEach(function (e) { warnings.push({ code: e.code, msg: e.msg, path: pre + e.path.slice(1) }); });
      if (r.card) {
        if (ids[r.card.id]) errors.push({ code: 'SCHEMA', msg: '卡牌 ID 重複：' + r.card.id, path: pre + '.id' });
        ids[r.card.id] = 1; out.push(r.card); total += r.card.count === undefined ? 1 : r.card.count;
      }
    });
    return { ok: errors.length === 0, errors: errors, warnings: warnings, cards: out, total: total };
  }
  function canSee(card, viewer, o) {
    o = o || {};
    if (!card || card.back) return false;
    if (viewer === 'god') return true;
    var v = card.visibility ? (typeof card.visibility === 'string' ? { kind: card.visibility } : card.visibility) : { kind: 'owner' };
    if (v.kind === 'public') return true;
    if (v.kind === 'seats') return Array.isArray(v.seats) && v.seats.indexOf(viewer) >= 0;
    return !!viewer && viewer === o.owner;
  }

  // ═════════════════════════════════════ 描述（純資料） ═════════════════════════════════════
  // 牌的像素尺寸。px 優先，其次 scale（每 mm 幾像素，預設 6），digital 用卡牌自己的 px。
  function dims(size, opts, card) {
    opts = opts || {};
    var sd = sizeDef(size) || sizeDef('standard');
    if (sd.status === 'research') sd = sizeDef('standard');
    var w, h;
    if (sd.id === 'digital') {
      var p = (card && card.px) || opts.digital || { w: 600, h: 840 };
      w = p.w; h = p.h;
    } else { w = sd.w; h = sd.h; }
    var ratio = h / w, pw;
    if (opts.px) pw = opts.px;
    else if (sd.id === 'digital' && !opts.scale) pw = w;
    else pw = Math.round((sd.id === 'digital' ? w / 63 * 6 : w * 6) * (opts.scale || 1));
    pw = Math.max(48, Math.min(2048, Math.round(pw)));
    return { id: sd.id, zh: sd.zh, mmW: sd.id === 'digital' ? null : w, mmH: sd.id === 'digital' ? null : h, ratio: ratio, w: pw, h: Math.max(48, Math.round(pw * ratio)) };
  }
  function resolveLook(id) { var l = lookOf(id); return l && l.status === 'ok' ? l.id : 'plain'; }
  function rarityOf(id, project) {
    if (!id) return null;
    var list = project && Array.isArray(project.rarities) ? project.rarities : null, r = null, tier = 0;
    if (list) list.forEach(function (x, i) { if (x && x.id === id) { r = x; tier = i; } });
    var d = DEFAULT_RARITY[id];
    if (r) return { id: id, name: String(r.name || id), color: /^#[0-9a-fA-F]{6}$/.test(r.color || '') ? r.color : (d ? d.color : '#C9AE7C'), tier: Math.min(2, list.length > 1 ? Math.round(tier / (list.length - 1) * 2) : 0), weight: r.weight };
    return d ? { id: id, name: d.name, color: d.color, tier: d.tier } : { id: id, name: id, color: '#C9AE7C', tier: 1 };
  }
  function factionOf(f, project) {
    if (!f || !f.id) return null;
    var list = project && Array.isArray(project.factions) ? project.factions : [], def = null;
    list.forEach(function (x) { if (x && x.id === f.id) def = x; });
    function nm(id) { var d = null; list.forEach(function (x) { if (x && x.id === id) d = x; }); return d && d.name ? String(d.name) : (FACTION_ZH[id] || id); }
    return { id: f.id, name: nm(f.id), color: def && /^#[0-9a-fA-F]{6}$/.test(def.color || '') ? def.color : null, beats: (f.beats || []).map(nm), weakTo: (f.weakTo || []).map(nm) };
  }
  function resName(id, project) {
    var list = project && Array.isArray(project.resources) ? project.resources : [], n = null;
    list.forEach(function (x) { if (x && x.id === id) n = x.name; });
    return n ? String(n) : ({ coin: '金幣', energy: '能量', ap: '行動點', action: '行動點', gem: '寶石', star: '星星' }[id] || id);
  }
  function durText(d) { if (!d) return ''; if (d.kind === 'turns') return '持續 ' + d.n + ' 回合'; if (d.kind === 'permanent') return '永久'; return '即時'; }
  function visText(v) { v = typeof v === 'string' ? { kind: v } : v; if (!v) return '私人'; if (v.kind === 'seats') return '指定 ' + (v.seats || []).length + ' 人可見'; return VIS[v.kind] || '私人'; }

  // 這張牌畫出來會有什麼。canView:false → 只有牌背（不含任何牌的欄位）
  function describe(card, opts) {
    opts = opts || {};
    var back = opts.face === 'back' || opts.canView === false || !card || card.back === true;
    var size = opts.size || (!back && card && card.size) || 'standard';
    var look = resolveLook(opts.look || (!back && card && card.look) || 'emboss-gold');
    if (back) return { face: 'back', size: dims(size, opts, null), look: look, back: { tone: (opts.back && opts.back.tone) || 'felt', mark: (opts.back && typeof opts.back.mark === 'string') ? opts.back.mark.slice(0, 16) : 'WARMTH' } };
    var P = opts.project || null, T = TYPES[card.type] || TYPES.custom, name = card.name || {};
    var nmZh = typeof name === 'string' ? name : (name['zh-Hant'] || card.id || '');
    var stats = card.stats && isObj(card.stats) ? Object.keys(card.stats).map(function (k) { return { key: k, label: STAT_ZH[k] || k, value: card.stats[k] }; }) : [];
    return {
      face: 'front', size: dims(size, opts, card), look: look, frame: T.frame, type: { id: card.type, zh: T.zh, en: T.en, board: !!T.board, slice: !!T.slice },
      id: card.id, name: nmZh, nameEn: (typeof name === 'object' && name.en) || '',
      cost: (card.cost || []).map(function (x) { return { res: x.res, name: resName(x.res, P), amount: x.amount, glyph: RES_GLYPH[x.res] || 'gem' }; }),
      stats: stats, rarity: rarityOf(card.rarity, P), faction: factionOf(card.faction, P),
      skill: (card.skill && card.skill.text) || '', ruleRef: (card.skill && card.skill.ruleRef) || null,
      timing: TIMINGS[card.timing || 'onPlay'], target: card.target ? TARGETS[card.target.kind] : '', duration: durText(card.duration),
      limit: card.limit && card.limit.perDeck ? card.limit.perDeck : null, count: card.count === undefined ? 1 : card.count,
      visibility: visText(card.visibility), tags: (card.tags || []).slice(0, 6), flavor: card.flavor || '',
      art: card.art ? { kind: card.art.kind, seed: card.art.seed || 0, assetRef: card.art.assetRef || null } : { kind: 'procedural', seed: 0, assetRef: null }
    };
  }

  var API = {
    version: '1.0.0',
    SIZES: SIZES, LOOKS: LOOKS, ANIMS: ANIMS, TYPES: TYPES, TYPE_ORDER: TYPE_ORDER, FRAMES: FRAMES, TIMINGS: TIMINGS, TARGETS: TARGETS, VISIBILITY: VIS, STAT_ZH: STAT_ZH,
    LIMITS: LIM, TEXTURE: { w: 512, h: 716 },
    validate: validate, validateDeck: validateDeck, canSee: canSee, describe: describe, dims: function (size, o, card) { return dims(size, o, card); },
    look: lookOf, size: sizeDef
  };

  // DOM 那半部（在下面的檔案段落裡填進 API）
  if (typeof document !== 'undefined' && root.document) installDOM(API, root);

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.BGCards = API;

  // ════════════════════════════════════════════════════════════════════════════════════════
  // ═════════════════════════════════════ 以下只在瀏覽器 ═════════════════════════════════════
  // ════════════════════════════════════════════════════════════════════════════════════════
  function installDOM(API, win) {
    var doc = win.document;
    var SERIF = '"Noto Serif TC", "Songti TC", "Source Han Serif TC", "PMingLiU", "STSong", Georgia, serif';
    var LATIN = '"WarmthLatin", "Cormorant Garamond", Didot, Georgia, "Times New Roman", serif';
    var SANS = '-apple-system, BlinkMacSystemFont, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    var MONO = '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace';

    // ───────── 亂數（外觀用；由字串雜湊決定） ─────────
    function hash(s) { var h = 2166136261 >>> 0; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
    function prng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

    // ───────── 小工具 ─────────
    function mk(w, h) { var c = doc.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
    function rr(x, l, t, w, h, r) { r = Math.min(r, w / 2, h / 2); x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); }
    function hexA(hex, a) { var m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return 'rgba(201,174,124,' + a + ')'; var n = parseInt(m[1], 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }
    function mix(h1, h2, t) { var a = parseInt(h1.slice(1), 16), b = parseInt(h2.slice(1), 16); function ch(s) { return Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t); } return 'rgb(' + ch(16) + ',' + ch(8) + ',' + ch(0) + ')'; }
    function spaced(x, text, cx, y, gap, align) {
      var ch = Array.from(text), ws = ch.map(function (c) { return x.measureText(c).width; }), tot = ws.reduce(function (a, b) { return a + b; }, 0) + gap * (ch.length - 1);
      var px = align === 'left' ? cx : align === 'right' ? cx - tot : cx - tot / 2, keep = x.textAlign;
      x.textAlign = 'left'; ch.forEach(function (c, i) { x.fillText(c, px, y); px += ws[i] + gap; }); x.textAlign = keep;
      return tot;
    }
    function spacedW(x, text, gap) { var ch = Array.from(text); return ch.reduce(function (a, c) { return a + x.measureText(c).width; }, 0) + gap * Math.max(0, ch.length - 1); }
    var NOSTART = '，。；：、！？）」』》〉…—,.;:!?)';
    function wrap(x, text, max) {
      var out = [];
      String(text).split('\n').forEach(function (para) {
        var line = '', toks = para.match(/[A-Za-z0-9'’\-]+\s*|\s+|./g) || [];
        toks.forEach(function (tk) {
          if (x.measureText(line + tk).width > max && line.trim()) {
            if (NOSTART.indexOf(tk[0]) >= 0 && line.length > 1) { var last = Array.from(line), carry = last.pop(); out.push(last.join('')); line = carry + tk; }
            else { out.push(line.replace(/\s+$/, '')); line = tk.replace(/^\s+/, ''); }
          } else line += tk;
        });
        if (line.trim()) out.push(line.replace(/\s+$/, ''));
      });
      return out;
    }
    function ellipsize(x, text, max) { if (x.measureText(text).width <= max) return text; var a = Array.from(text); while (a.length > 1 && x.measureText(a.join('') + '…').width > max) a.pop(); return a.join('') + '…'; }

    // ───────── 原創圖示（24×24 線條） ─────────
    var GLYPH = {
      building: 'M3.5 20.5h17M5.5 20.5V10L12 5l6.5 5v10.5M9.8 20.5v-5h4.4v5M8 12.2h2M14 12.2h2M12 5V3',
      upgrade: 'M4.5 20.5h15M7 20.5v-7l5-4 5 4v7M12 8.5V2.8M9.4 5.2 12 2.6l2.6 2.6M10 20.5v-3.5h4v3.5',
      road: 'M7.5 21c.6-4 2.2-6.5 4.5-8.2S16 9.4 16.5 3M16.5 21c-.4-2.6-1.4-4.6-3-6M7.5 3c.4 2.4 1.4 4.2 3 5.6M12 18.6v.8M12 10.6v.8',
      teleport: 'M12 3.4a6.4 8.6 0 1 0 .01 0zM12 7a3 4.6 0 1 0 .01 0zM3 21h18M17.6 3.6l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z',
      weather: 'M7.2 17.4a4 4 0 0 1-.4-8 5.4 5.4 0 0 1 10.4 1.2 3.4 3.4 0 0 1 .2 6.8zM8.5 20.5l.01 0M12 21.2l.01 0M15.5 20.5l.01 0',
      festival: 'M3 5.5c3 2.2 6 3 9 3s6-.8 9-3M6 7.2v3.4M12 8.5v4.5M18 7.2v3.4M10.4 13h3.2l.6 5.2a2.2 2.2 0 0 1-4.4 0zM12 20.5v1',
      commerce: 'M4 9.5 5.6 4h12.8L20 9.5M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5.5 12.5v8h13v-8M10 20.5v-4.5h4v4.5',
      collection: 'M5 3.5h14v12H5zM8 12.5l2.8-3.4 2.2 2.4 1.6-1.8 2.4 2.8M3.5 20.5h17M9.5 15.5l-1 5M14.5 15.5l1 5',
      terrain: 'M12 2.8 20 7.4v9.2L12 21.2 4 16.6V7.4zM6.8 15.2l3.4-5 2.4 3.2 1.6-2 3 3.8',
      quest: 'M6.5 21.2V3.4M6.5 4h11l-2.4 3.6L17.5 11h-11M13 15.5l.01 0M15.4 17.6l.01 0M17.8 19.6l.01 0',
      character: 'M12 3.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8zM9 11.8h6M9.8 11.8 8.2 18.2h7.6l-1.6-6.4M5.5 20.8h13',
      story: 'M12 6.2C9.8 4.6 6.8 4.2 3.5 4.6v14c3.3-.4 6.3 0 8.5 1.6 2.2-1.6 5.2-2 8.5-1.6v-14c-3.3-.4-6.3 0-8.5 1.6zM12 6.2v14M16 4.6v5l1.4-1.2 1.4 1.2V4.8',
      item: 'M9.6 3.4h4.8M10.4 3.4v4.4L6.2 15a3.6 3.6 0 0 0 3.1 5.4h5.4a3.6 3.6 0 0 0 3.1-5.4l-4.2-7.2V3.4M7.6 14.4h8.8',
      event: 'M13.2 2.8 5.6 13.4h5.6l-1.4 7.8 7.6-10.6h-5.6z',
      property: 'M6 3.5h9.5L19 7v13.5H6zM15.5 3.5V7H19M9 10.5h6.5M9 13.5h6.5M12.2 18.4a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2zM10.8 18l-.8 2.8 2.2-1 2.2 1-.8-2.8',
      skill: 'M12 2.8l1.9 5.4 5.6.4-4.4 3.5 1.5 5.4L12 14.4l-4.6 3.1 1.5-5.4-4.4-3.5 5.6-.4zM12 18.4v2.8',
      custom: 'M12 3 20 12l-8 9-8-9zM12 8.2v.01M12 12v.01M12 15.8v.01',
      coin: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 7.4v9.2M14.6 9.4c-.6-.9-1.5-1.3-2.6-1.3-1.5 0-2.6.8-2.6 1.9 0 2.6 5.4 1.4 5.4 4.1 0 1.1-1.2 1.9-2.8 1.9-1.2 0-2.2-.5-2.8-1.4',
      bolt: 'M13.2 2.8 5.6 13.4h5.6l-1.4 7.8 7.6-10.6h-5.6z',
      hourglass: 'M7 3.5h10M7 20.5h10M8 3.5c0 4.4 4 5 4 8.5s-4 4.1-4 8.5M16 3.5c0 4.4-4 5-4 8.5s4 4.1 4 8.5',
      gem: 'M7 4.5h10l3.5 5L12 20 3.5 9.5zM3.5 9.5h17M9.5 4.5 8 9.5l4 10.5 4-10.5-1.5-5',
      star: 'M12 2.8l2.4 6.2 6.6.4-5.1 4.2 1.7 6.4L12 16.4l-5.6 3.6 1.7-6.4L3 9.4l6.6-.4z',
      eye: 'M2.8 12S6 6 12 6s9.2 6 9.2 6-3.2 6-9.2 6-9.2-6-9.2-6zM12 14.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2z',
      lock: 'M7 10.5h10v9H7zM9 10.5V8a3 3 0 0 1 6 0v2.5M12 14v2',
      users: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M16 5.4a3 3 0 0 1 0 5.4M17.5 14.8c1.6.7 2.6 2.4 3 4.7'
    };
    var pathCache = {};
    function glyph(x, name, cx, cy, size, stroke, lw) {
      var d = GLYPH[name] || GLYPH.custom, p = pathCache[name] || (pathCache[name] = new Path2D(d)), s = size / 24;
      x.save(); x.translate(cx - size / 2, cy - size / 2); x.scale(s, s); x.lineWidth = (lw || 1.6); x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = stroke; x.stroke(p); x.restore();
    }

    API.GLYPHS = Object.keys(GLYPH);

    // ───────── 金屬（依材質） ─────────
    // 每一種材質的「金屬部分」顏色；遮罩那一份一律畫白色（給浮雕與全息的反光用）
    function metal(x, look, y0, y1, isMask) {
      if (isMask) return '#fff';
      var g = x.createLinearGradient(0, y0, 0, y1);
      if (look === 'foil-holo') { g.addColorStop(0, '#F4F6F8'); g.addColorStop(0.45, '#C2CAD2'); g.addColorStop(0.7, '#E6EAEE'); g.addColorStop(1, '#8A939E'); }
      else if (look === 'glass') { g.addColorStop(0, 'rgba(250,252,255,.95)'); g.addColorStop(0.5, 'rgba(214,226,236,.72)'); g.addColorStop(1, 'rgba(236,244,250,.9)'); }
      else if (look === 'plain') { g.addColorStop(0, '#D9C393'); g.addColorStop(1, '#9C8258'); }
      else { g.addColorStop(0, '#F8EBC4'); g.addColorStop(0.38, '#D9B979'); g.addColorStop(0.62, '#B8944F'); g.addColorStop(1, '#F0D99C'); }
      return g;
    }

    // ───────── 版面 ─────────
    function layout(W, H, d) {
      var u = W / 100, hu = H / u;
      var L = { u: u, W: W, H: H, R: 4.2 * u };
      var hasCost = d.cost && d.cost.length > 0;
      L.title = { l: hasCost ? 20.5 * u : 7 * u, r: 80.5 * u, t: 5.4 * u, b: 16.4 * u };
      L.cost = { x: 12.6 * u, y: 11 * u, r: 7.6 * u };
      L.typeMark = { x: 88 * u, y: 11 * u, r: 7 * u };
      var footer = hu > 118 ? 10 : 8.5, gap = 9;
      var avail = hu - 19 - footer - gap, share = hu < 110 ? 0.46 : hu > 200 ? 0.68 : 0.585;
      var artH = Math.max(26, avail * share);
      L.art = { l: 7 * u, r: 93 * u, t: 19 * u, b: (19 + artH) * u };
      L.text = { l: 7 * u, r: 93 * u, t: L.art.b + gap * u, b: H - footer * u };
      L.gem = { x: W / 2, y: L.art.b + 0.4 * u, r: 3.4 * u };
      L.typeLine = L.art.b + 6.2 * u;
      L.footY = H - footer * u / 2 + 0.6 * u;
      L.badgeY = L.text.b - 0.6 * u;
      return L;
    }

    // ───────── 卡框的形狀 ─────────
    function artPath(x, frame, a, u) {
      var l = a.l, t = a.t, r = a.r, b = a.b, cx = (l + r) / 2, w = r - l;
      x.beginPath();
      if (frame === 'cornice') {               // 山牆：頂上一個淺三角，兩肩小切角
        var ph = Math.min(7 * u, (b - t) * 0.16);
        x.moveTo(l, b); x.lineTo(l, t + ph + 1.6 * u); x.lineTo(l + 1.6 * u, t + ph); x.lineTo(cx - w * 0.3, t + ph); x.lineTo(cx, t); x.lineTo(cx + w * 0.3, t + ph); x.lineTo(r - 1.6 * u, t + ph); x.lineTo(r, t + ph + 1.6 * u); x.lineTo(r, b); x.closePath();
      } else if (frame === 'ticket') {         // 車票：左右各一個打孔缺口
        var nr = 3.2 * u, my = t + (b - t) * 0.5;
        x.moveTo(l + 1.6 * u, t); x.lineTo(r - 1.6 * u, t); x.quadraticCurveTo(r, t, r, t + 1.6 * u); x.lineTo(r, my - nr); x.arc(r, my, nr, -Math.PI / 2, Math.PI / 2, true); x.lineTo(r, b - 1.6 * u); x.quadraticCurveTo(r, b, r - 1.6 * u, b);
        x.lineTo(l + 1.6 * u, b); x.quadraticCurveTo(l, b, l, b - 1.6 * u); x.lineTo(l, my + nr); x.arc(l, my, nr, Math.PI / 2, -Math.PI / 2, true); x.lineTo(l, t + 1.6 * u); x.quadraticCurveTo(l, t, l + 1.6 * u, t); x.closePath();
      } else if (frame === 'orbit') {          // 圓頂窗
        var rad = w / 2, top = t + rad;
        x.moveTo(l, b); x.lineTo(l, Math.min(top, b - 2 * u)); x.arc(cx, Math.min(top, b - 2 * u), rad, Math.PI, 0); x.lineTo(r, b); x.closePath();
      } else if (frame === 'ledger') {         // 遮雨棚：上緣一排向下的波浪，四角切角
        var n = 7, sw = w / n, c = 2.2 * u;
        x.moveTo(l, t + c);
        for (var i = 0; i < n; i++) x.quadraticCurveTo(l + sw * (i + 0.5), t + 3.4 * u, l + sw * (i + 1), t + (i === n - 1 ? c : 0));
        x.lineTo(r, b - c); x.lineTo(r - c, b); x.lineTo(l + c, b); x.lineTo(l, b - c); x.closePath();
      } else if (frame === 'folio') {          // 尖拱
        var sp = t + Math.min(w * 0.62, (b - t) * 0.5);
        x.moveTo(l, b); x.lineTo(l, sp); x.quadraticCurveTo(l, t + (sp - t) * 0.22, cx, t); x.quadraticCurveTo(r, t + (sp - t) * 0.22, r, sp); x.lineTo(r, b); x.closePath();
      } else {                                 // portrait：橢圓浮雕窗
        x.ellipse(cx, (t + b) / 2, w / 2, (b - t) / 2, 0, 0, Math.PI * 2); x.closePath();
      }
    }
    function titlePath(x, frame, T, u) {
      var l = T.l, r = T.r, t = T.t, b = T.b, m = (t + b) / 2, h = b - t;
      x.beginPath();
      if (frame === 'cornice') { var s = 1.4 * u; x.moveTo(l + s, t); x.lineTo(r - s, t); x.lineTo(r - s, t + s); x.lineTo(r, t + s); x.lineTo(r, b - s); x.lineTo(r - s, b - s); x.lineTo(r - s, b); x.lineTo(l + s, b); x.lineTo(l + s, b - s); x.lineTo(l, b - s); x.lineTo(l, t + s); x.lineTo(l + s, t + s); x.closePath(); }
      else if (frame === 'ticket') { x.moveTo(l, t); x.lineTo(r, t); x.lineTo(r - h * 0.32, m); x.lineTo(r, b); x.lineTo(l, b); x.lineTo(l + h * 0.32, m); x.closePath(); }
      else if (frame === 'orbit') { x.moveTo(l + h / 2, t); x.lineTo(r - h / 2, t); x.arc(r - h / 2, m, h / 2, -Math.PI / 2, Math.PI / 2); x.lineTo(l + h / 2, b); x.arc(l + h / 2, m, h / 2, Math.PI / 2, Math.PI * 1.5); x.closePath(); }
      else if (frame === 'ledger') { var c = h * 0.3; x.moveTo(l + c, t); x.lineTo(r - c, t); x.lineTo(r, t + c); x.lineTo(r, b - c); x.lineTo(r - c, b); x.lineTo(l + c, b); x.lineTo(l, b - c); x.lineTo(l, t + c); x.closePath(); }
      else if (frame === 'folio') { var k = h * 0.1; x.moveTo(l, t + k); x.quadraticCurveTo((l + r) / 2, t - k, r, t + k); x.lineTo(r, b + k); x.quadraticCurveTo((l + r) / 2, b - k, l, b + k); x.closePath(); }
      else { var q = h * 0.34; x.moveTo(l + q, t); x.lineTo(r - q, t); x.arc(r, t, q, Math.PI, Math.PI / 2, true); x.lineTo(r, b - q); x.arc(r, b, q, -Math.PI / 2, Math.PI, true); x.lineTo(l + q, b); x.arc(l, b, q, 0, -Math.PI / 2, true); x.lineTo(l, t + q); x.arc(l, t, q, Math.PI / 2, 0, true); x.closePath(); }
    }
    // 卡身的底紋（每種卡框不同；很淡，給全息一點繞射的紋路）
    function bodyPattern(x, frame, W, H, u, col) {
      x.save(); x.strokeStyle = col; x.lineWidth = Math.max(0.6, 0.16 * u);
      var i;
      if (frame === 'cornice') { for (i = 0; i < W; i += 1.6 * u) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); } }
      else if (frame === 'ticket') { for (i = -2; i < H / (2.4 * u); i++) { x.beginPath(); for (var k = 0; k <= 40; k++) { var px = k / 40 * W, py = i * 2.4 * u + Math.sin(k / 40 * Math.PI * 4) * 1.2 * u; if (!k) x.moveTo(px, py); else x.lineTo(px, py); } x.stroke(); } }
      else if (frame === 'orbit') { for (i = 2 * u; i < H * 1.2; i += 2.2 * u) { x.beginPath(); x.arc(W / 2, H * 0.3, i, 0, Math.PI * 2); x.stroke(); } }
      else if (frame === 'ledger') { for (i = 0; i < W; i += 3 * u) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); } for (i = 0; i < H; i += 3 * u) { x.beginPath(); x.moveTo(0, i); x.lineTo(W, i); x.stroke(); } }
      else if (frame === 'folio') { for (i = -H; i < W; i += 1.8 * u) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + H, H); x.stroke(); } }
      else { for (i = 0; i < 72; i++) { var a = i / 72 * Math.PI * 2; x.beginPath(); x.moveTo(W / 2, H * 0.42); x.lineTo(W / 2 + Math.cos(a) * H, H * 0.42 + Math.sin(a) * H); x.stroke(); } }
      x.restore();
    }
    function grain(x, W, H, a, seed) {
      var r = prng(seed || 7), n = Math.round(W * H / 90);
      x.save(); x.globalAlpha = a;
      for (var i = 0; i < n; i++) { x.fillStyle = (i & 1) ? '#fff' : '#000'; x.fillRect(r() * W, r() * H, 1.2, 1.2); }
      x.restore();
    }

    // ───────── 卡框裝飾（每種卡框自己的角飾） ─────────
    function ornaments(x, frame, L, paint) {
      var u = L.u, a = L.art, W = L.W, H = L.H;
      x.save(); x.strokeStyle = paint; x.fillStyle = paint; x.lineWidth = Math.max(1, 0.32 * u); x.lineCap = 'round';
      if (frame === 'cornice') {               // 壁柱＋齒飾
        [a.l - 2.2 * u, a.r + 2.2 * u].forEach(function (px) { x.beginPath(); x.moveTo(px, a.t + 10 * u); x.lineTo(px, a.b); x.stroke(); x.fillRect(px - 1.3 * u, a.t + 9 * u, 2.6 * u, 0.9 * u); x.fillRect(px - 1.3 * u, a.b - 0.9 * u, 2.6 * u, 0.9 * u); });
        for (var i = 0; i < 14; i++) x.fillRect(a.l + 2 * u + i * ((a.r - a.l - 4 * u) / 13) - 0.6 * u, L.title.b + 0.9 * u, 1.2 * u, 0.9 * u);
      } else if (frame === 'ticket') {         // 齒孔線＋路線點
        for (var k = 0; k < 22; k++) { x.beginPath(); x.arc(a.l + 2 * u + k * ((a.r - a.l - 4 * u) / 21), a.b + 2.2 * u, 0.45 * u, 0, Math.PI * 2); x.fill(); }
        [[5.2, H / u - 5.2], [94.8, H / u - 5.2]].forEach(function (p) { x.beginPath(); x.arc(p[0] * u, p[1] * u, 1 * u, 0, Math.PI * 2); x.stroke(); x.beginPath(); x.arc(p[0] * u, p[1] * u, 0.35 * u, 0, Math.PI * 2); x.fill(); });
      } else if (frame === 'orbit') {          // 軌道環＋星點
        var cx = W / 2, cy = a.t + (a.r - a.l) / 2;
        x.save(); x.globalAlpha = 0.85; x.beginPath(); x.ellipse(cx, cy, (a.r - a.l) / 2 + 2.6 * u, (a.r - a.l) / 2 + 2.6 * u, 0, Math.PI * 1.04, Math.PI * 1.96); x.stroke(); x.restore();
        [[4.6, 21], [95.4, 21], [5, H / u - 13], [95, H / u - 13]].forEach(function (p) { star4(x, p[0] * u, p[1] * u, 1.5 * u); });
      } else if (frame === 'ledger') {         // 角括號
        var c = 3 * u;
        [[a.l - 2 * u, a.t - 0.4 * u, 1, 1], [a.r + 2 * u, a.t - 0.4 * u, -1, 1], [a.l - 2 * u, a.b + 1.6 * u, 1, -1], [a.r + 2 * u, a.b + 1.6 * u, -1, -1]].forEach(function (p) { x.beginPath(); x.moveTo(p[0], p[1] + p[3] * c); x.lineTo(p[0], p[1]); x.lineTo(p[0] + p[2] * c, p[1]); x.stroke(); });
      } else if (frame === 'folio') {          // 書籤緞帶＋角落葉飾
        var bx = a.r - 9 * u;
        x.beginPath(); x.moveTo(bx - 2 * u, L.title.b + 1 * u); x.lineTo(bx + 2 * u, L.title.b + 1 * u); x.lineTo(bx + 2 * u, a.t + 16 * u); x.lineTo(bx, a.t + 14 * u); x.lineTo(bx - 2 * u, a.t + 16 * u); x.closePath(); x.fill();
        [[4.4, H / u - 4.4, 1, -1], [95.6, H / u - 4.4, -1, -1]].forEach(function (p) { x.save(); x.translate(p[0] * u, p[1] * u); x.scale(p[2], p[3]); x.beginPath(); x.moveTo(0, 6 * u); x.bezierCurveTo(0, 2 * u, 2 * u, 0, 6 * u, 0); x.moveTo(1.2 * u, 1.2 * u); x.bezierCurveTo(2.6 * u, 1 * u, 3.4 * u, 2.4 * u, 2.4 * u, 3.4 * u); x.stroke(); x.restore(); });
      } else {                                 // portrait：月桂
        var cy2 = (a.t + a.b) / 2, rx = (a.r - a.l) / 2 + 1.8 * u, ry = (a.b - a.t) / 2 + 1.8 * u;
        [-1, 1].forEach(function (s) {
          x.beginPath(); x.ellipse(W / 2, cy2, rx, ry, 0, s < 0 ? Math.PI * 0.62 : Math.PI * 0.08, s < 0 ? Math.PI * 0.92 : Math.PI * 0.38); x.stroke();
          for (var j = 0; j < 5; j++) { var ang = (s < 0 ? 0.64 : 0.36) * Math.PI + s * -j * 0.055 * Math.PI, px = W / 2 + Math.cos(ang) * rx, py = cy2 + Math.sin(ang) * ry; x.save(); x.translate(px, py); x.rotate(ang + (s < 0 ? 0.6 : -0.6)); x.beginPath(); x.ellipse(0, 0, 1.5 * u, 0.6 * u, 0, 0, Math.PI * 2); x.fill(); x.restore(); }
        });
      }
      x.restore();
    }
    function star4(x, cx, cy, r) { x.beginPath(); x.moveTo(cx, cy - r); x.quadraticCurveTo(cx, cy, cx + r, cy); x.quadraticCurveTo(cx, cy, cx, cy + r); x.quadraticCurveTo(cx, cy, cx - r, cy); x.quadraticCurveTo(cx, cy, cx, cy - r); x.fill(); }
    function hexPath(x, cx, cy, r) { x.beginPath(); for (var i = 0; i < 6; i++) { var a = Math.PI / 6 + i * Math.PI / 3; if (!i) x.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); else x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); }
    function shieldPath(x, cx, cy, r) { x.beginPath(); x.moveTo(cx - r, cy - r * 0.9); x.lineTo(cx + r, cy - r * 0.9); x.lineTo(cx + r, cy + r * 0.05); x.quadraticCurveTo(cx + r, cy + r * 0.8, cx, cy + r * 1.15); x.quadraticCurveTo(cx - r, cy + r * 0.8, cx - r, cy + r * 0.05); x.closePath(); }
    function gemPath(x, cx, cy, r, tier) {
      x.beginPath();
      if (tier >= 2) { for (var i = 0; i < 16; i++) { var a = -Math.PI / 2 + i * Math.PI / 8, rr2 = i % 2 ? r * 0.52 : r * 1.05; if (!i) x.moveTo(cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2); else x.lineTo(cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2); } }
      else if (tier === 1) { x.moveTo(cx, cy - r * 1.1); x.lineTo(cx + r * 0.85, cy); x.lineTo(cx, cy + r * 1.1); x.lineTo(cx - r * 0.85, cy); }
      else x.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
      x.closePath();
    }

    // ═════════════════════════════ 程序化卡圖：微縮模型的夜景 ═════════════════════════════
    // 卡圖由 (卡牌 id, art.seed) 決定；同一張牌永遠畫得一樣。全部畫在 rect 裡（呼叫端已經 clip）。
    function sky(x, R, top, bot, glow, gy) {
      var g = x.createLinearGradient(0, R.t, 0, R.t + R.h); g.addColorStop(0, top); g.addColorStop(1, bot); x.fillStyle = g; x.fillRect(R.l, R.t, R.w, R.h);
      var rg = x.createRadialGradient(R.l + R.w / 2, gy, 2, R.l + R.w / 2, gy, R.w * 0.8); rg.addColorStop(0, glow); rg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = rg; x.fillRect(R.l, R.t, R.w, R.h);
    }
    function dust(x, R, rnd, n, col, maxR, yMax) {
      x.save(); x.fillStyle = col;
      for (var i = 0; i < n; i++) { var px = R.l + rnd() * R.w, py = R.t + rnd() * (yMax || R.h), r = (0.25 + rnd() * 0.75) * maxR; x.globalAlpha = 0.25 + rnd() * 0.75; x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill(); }
      x.restore();
    }
    function vignette(x, R, a) { var g = x.createRadialGradient(R.l + R.w / 2, R.t + R.h * 0.48, Math.min(R.w, R.h) * 0.25, R.l + R.w / 2, R.t + R.h * 0.5, Math.max(R.w, R.h) * 0.75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(4,6,8,' + a + ')'); x.fillStyle = g; x.fillRect(R.l, R.t, R.w, R.h); }
    function skyline(x, R, baseY, rnd, col, hMax) {
      x.fillStyle = col; x.beginPath(); x.moveTo(R.l, baseY);
      var px = R.l;
      while (px < R.l + R.w) { var bw = R.w * (0.05 + rnd() * 0.08), bh = hMax * (0.35 + rnd() * 0.65); x.lineTo(px, baseY - bh); if (rnd() < 0.3) { x.lineTo(px + bw / 2, baseY - bh - hMax * 0.18); } x.lineTo(px + bw, baseY - bh); px += bw; }
      x.lineTo(R.l + R.w, baseY); x.closePath(); x.fill();
    }

    // 等距投影的小積木
    function Iso(cx, by, s) { var k = s * 0.866; return function (X, Y, Z) { return [cx + (X - Z) * k, by + (X + Z) * k * 0.5 - Y * s]; }; }
    function poly(x, pts, fill, stroke, lw) { x.beginPath(); pts.forEach(function (p, i) { if (!i) x.moveTo(p[0], p[1]); else x.lineTo(p[0], p[1]); }); x.closePath(); if (fill) { x.fillStyle = fill; x.fill(); } if (stroke) { x.strokeStyle = stroke; x.lineWidth = lw || 1; x.stroke(); } }
    function isoBox(x, P, X, Y, Z, w, h, d, cTop, cL, cR, edge) {
      poly(x, [P(X, Y, Z + d), P(X + w, Y, Z + d), P(X + w, Y + h, Z + d), P(X, Y + h, Z + d)], cL, edge, 0.8);   // 左前面（z＝Z+d）
      poly(x, [P(X + w, Y, Z), P(X + w, Y, Z + d), P(X + w, Y + h, Z + d), P(X + w, Y + h, Z)], cR, edge, 0.8);   // 右前面（x＝X+w）
      if (cTop) poly(x, [P(X, Y + h, Z), P(X + w, Y + h, Z), P(X + w, Y + h, Z + d), P(X, Y + h, Z + d)], cTop, edge, 0.8);
    }
    // 窗：face 'L'（z 面）或 'R'（x 面）上一格一格亮著的窗
    function isoWindows(x, P, face, X, Y, Z, w, h, d, cols, rows, rnd, lit, arched) {
      var span = face === 'L' ? w : d;
      for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
        var a0 = span * (c + 0.28) / cols, a1 = span * (c + 0.72) / cols, y0 = Y + h * (r + 0.3) / rows, y1 = Y + h * (r + 0.78) / rows;
        var on = rnd() < lit, col = on ? (rnd() < 0.5 ? '#FFD995' : '#F6C277') : 'rgba(30,36,44,.85)';
        var q = face === 'L' ? [P(X + a0, y0, Z + d), P(X + a1, y0, Z + d), P(X + a1, y1, Z + d), P(X + a0, y1, Z + d)] : [P(X + w, y0, Z + a0), P(X + w, y0, Z + a1), P(X + w, y1, Z + a1), P(X + w, y1, Z + a0)];
        if (on) { x.save(); x.shadowColor = 'rgba(255,200,120,.85)'; x.shadowBlur = 6; poly(x, q, col); x.restore(); } else poly(x, q, col);
        if (arched) { var m = face === 'L' ? P(X + (a0 + a1) / 2, y1 + h / rows * 0.12, Z + d) : P(X + w, y1 + h / rows * 0.12, Z + (a0 + a1) / 2); poly(x, [q[3], m, q[2]], col); }
      }
    }
    var BLD = {
      theatre: { w: 2.2, d: 1.8, h: 1.25, roof: 'dome', wall: ['#E7D8BC', '#B9A27E', '#8C7656'], roofC: ['#5E7F76', '#3C5650'], cols: 3, rows: 2 },
      clocktower: { w: 1.1, d: 1.1, h: 2.6, roof: 'spire', wall: ['#D9C7A4', '#A88E68', '#7A6448'], roofC: ['#4C5A70', '#2F3A4C'], cols: 1, rows: 3, clock: 1 },
      station: { w: 2.6, d: 1.5, h: 1.0, roof: 'barrel', wall: ['#C98E6E', '#9A6449', '#6E4430'], roofC: ['#55606C', '#384049'], cols: 4, rows: 1, arched: 1, clock: 1 },
      bank: { w: 2.0, d: 1.6, h: 1.2, roof: 'pediment', wall: ['#EDE6D6', '#BDB29A', '#8E846E'], roofC: ['#E3DCCB', '#A89E88'], cols: 3, rows: 1, columns: 1 },
      teahouse: { w: 1.8, d: 1.7, h: 0.9, roof: 'pagoda', wall: ['#D8C29A', '#9E6B4A', '#6E4632'], roofC: ['#3E4C44', '#26302B'], cols: 2, rows: 1, lanterns: 1 },
      workshop: { w: 2.2, d: 1.6, h: 1.0, roof: 'saw', wall: ['#B9876A', '#8A5E46', '#5E3E2E'], roofC: ['#6B7480', '#454C55'], cols: 3, rows: 1, chimney: 1 },
      manor: { w: 2.1, d: 1.7, h: 1.3, roof: 'gable', wall: ['#E5D7C2', '#B5A288', '#857360'], roofC: ['#7A4A48', '#4E2E2E'], cols: 3, rows: 2, chimney: 1 },
      greenhouse: { w: 2.0, d: 1.5, h: 0.95, roof: 'glasshouse', wall: ['#CFE3DC', '#8FB0A6', '#5E8178'], roofC: ['rgba(210,240,232,.75)', 'rgba(150,200,190,.6)'], cols: 4, rows: 1 },
      house: { w: 1.6, d: 1.5, h: 1.0, roof: 'gable', wall: ['#E2D3B8', '#AF9A78', '#7E6C52'], roofC: ['#8A5446', '#5A342C'], cols: 2, rows: 1, chimney: 1 }
    };
    function building(x, cx, by, s, kind, rnd, opts) {
      opts = opts || {};
      var B = BLD[kind] || BLD.house, P = Iso(cx, by, s), w = B.w, d = B.d, h = B.h * (opts.tall || 1), X = -w / 2, Z = -d / 2;
      // 底座（地塊）
      isoBox(x, P, -1.75, -0.32, -1.75, 3.5, 0.32, 3.5, '#5D6B4E', '#3E4636', '#2E3428', 'rgba(0,0,0,.25)');
      poly(x, [P(-1.75, 0, -1.75), P(1.75, 0, -1.75), P(1.75, 0, 1.75), P(-1.75, 0, 1.75)], '#6E7D58');
      // 石板路
      poly(x, [P(-0.3, 0.001, d / 2), P(0.3, 0.001, d / 2), P(0.42, 0.001, 1.75), P(-0.42, 0.001, 1.75)], '#B9AD94');
      // 陰影
      x.save(); x.globalAlpha = 0.35; poly(x, [P(X, 0, Z), P(X + w + 0.5, 0, Z + 0.2), P(X + w + 0.5, 0, Z + d + 0.5), P(X, 0, Z + d)], '#1F241A'); x.restore();
      // 樹與燈
      if (!opts.bare) {
        [[1.25, 1.15], [-1.3, -1.1], [1.3, -1.2]].forEach(function (t, i) { if (i === 2 && rnd() < 0.5) return; var b = P(t[0], 0, t[1]); x.fillStyle = '#3B2E22'; x.fillRect(b[0] - 0.05 * s, b[1] - 0.35 * s, 0.1 * s, 0.35 * s); x.fillStyle = i ? '#4E6B44' : '#5C7C4E'; x.beginPath(); x.arc(b[0], b[1] - 0.5 * s, 0.32 * s, 0, Math.PI * 2); x.fill(); x.fillStyle = 'rgba(190,220,160,.25)'; x.beginPath(); x.arc(b[0] - 0.1 * s, b[1] - 0.6 * s, 0.14 * s, 0, Math.PI * 2); x.fill(); });
        var lp = P(-1.15, 0, 1.25); x.strokeStyle = '#2A2620'; x.lineWidth = Math.max(1, 0.05 * s); x.beginPath(); x.moveTo(lp[0], lp[1]); x.lineTo(lp[0], lp[1] - 0.9 * s); x.stroke();
        x.save(); x.shadowColor = 'rgba(255,210,140,.95)'; x.shadowBlur = 0.6 * s; x.fillStyle = '#FFE2A6'; x.beginPath(); x.arc(lp[0], lp[1] - 0.95 * s, 0.09 * s, 0, Math.PI * 2); x.fill(); x.restore();
      }
      var wall = B.wall, edge = 'rgba(40,30,20,.35)';
      if (B.roof === 'glasshouse') {
        isoBox(x, P, X, 0, Z, w, 0.18, d, null, wall[1], wall[2], edge);
        x.save(); x.globalAlpha = 0.7; isoBox(x, P, X, 0.18, Z, w, h - 0.18, d, null, 'rgba(190,230,220,.55)', 'rgba(150,200,190,.5)', 'rgba(240,255,250,.6)'); x.restore();
        for (var gi = 1; gi < 5; gi++) { var a1 = P(X + w * gi / 5, 0.18, Z + d), a2 = P(X + w * gi / 5, h, Z + d); x.strokeStyle = 'rgba(240,255,250,.7)'; x.lineWidth = 0.7; x.beginPath(); x.moveTo(a1[0], a1[1]); x.lineTo(a2[0], a2[1]); x.stroke(); }
        poly(x, [P(X, h, Z), P(X + w, h, Z), P(X + w, h + 0.55, Z + d / 2), P(X, h + 0.55, Z + d / 2)], 'rgba(220,245,238,.55)', 'rgba(250,255,252,.7)', 0.7);
        poly(x, [P(X, h, Z + d), P(X + w, h, Z + d), P(X + w, h + 0.55, Z + d / 2), P(X, h + 0.55, Z + d / 2)], 'rgba(200,236,226,.65)', 'rgba(250,255,252,.7)', 0.7);
        for (var pi = 0; pi < 6; pi++) { var pp = P(X + 0.2 + rnd() * (w - 0.4), 0.3, Z + d - 0.05); x.fillStyle = pi % 2 ? '#D69D8E' : '#7FA36A'; x.beginPath(); x.arc(pp[0], pp[1], 0.12 * s, 0, Math.PI * 2); x.fill(); }
        return;
      }
      isoBox(x, P, X, 0, Z, w, h, d, null, wall[1], wall[2], edge);
      // 腰線與屋簷線
      poly(x, [P(X, h - 0.06, Z + d), P(X + w, h - 0.06, Z + d), P(X + w, h, Z + d), P(X, h, Z + d)], wall[0]);
      poly(x, [P(X + w, h - 0.06, Z), P(X + w, h - 0.06, Z + d), P(X + w, h, Z + d), P(X + w, h, Z)], wall[1]);
      isoWindows(x, P, 'L', X, 0.12, Z, w, h - 0.3, d, B.cols, B.rows, rnd, opts.lit == null ? 0.72 : opts.lit, B.arched);
      isoWindows(x, P, 'R', X, 0.12, Z, w, h - 0.3, d, Math.max(1, B.cols - 1), B.rows, rnd, opts.lit == null ? 0.6 : opts.lit, B.arched);
      // 門
      var dm = X + w / 2;
      poly(x, [P(dm - 0.16, 0, Z + d), P(dm + 0.16, 0, Z + d), P(dm + 0.16, Math.min(0.42, h * 0.4), Z + d), P(dm - 0.16, Math.min(0.42, h * 0.4), Z + d)], '#3A2A1E', '#C9AE7C', 0.6);
      if (B.columns) for (var ci = 0; ci < 4; ci++) { var cxp = X + 0.2 + ci * (w - 0.4) / 3, c0 = P(cxp, 0, Z + d + 0.08), c1 = P(cxp, h - 0.08, Z + d + 0.08); x.strokeStyle = '#F6F1E4'; x.lineWidth = 0.09 * s; x.beginPath(); x.moveTo(c0[0], c0[1]); x.lineTo(c1[0], c1[1]); x.stroke(); }
      var rc = B.roofC, top = h;
      if (B.roof === 'gable' || B.roof === 'pediment') {
        var rh = B.roof === 'gable' ? 0.75 : 0.42, ov = 0.08;
        poly(x, [P(X - ov, top, Z + d + ov), P(X + w + ov, top, Z + d + ov), P(X + w + ov, top + rh, Z + d / 2), P(X - ov, top + rh, Z + d / 2)], rc[0], 'rgba(0,0,0,.25)', 0.8);
        poly(x, [P(X + w + ov, top, Z - ov), P(X + w + ov, top, Z + d + ov), P(X + w + ov, top + rh, Z + d / 2)], B.roof === 'gable' ? wall[2] : rc[1], 'rgba(0,0,0,.25)', 0.8);
        // 瓦片線
        x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 0.6;
        for (var ti = 1; ti < 4; ti++) { var f = ti / 4, a = P(X - ov, top + rh * f, Z + d + ov - (d / 2 + ov) * f), b = P(X + w + ov, top + rh * f, Z + d + ov - (d / 2 + ov) * f); x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); }
        if (B.roof === 'pediment') { var pc = P(X + w / 2, top + 0.18, Z + d + 0.05); x.fillStyle = 'rgba(120,100,70,.6)'; x.beginPath(); x.arc(pc[0], pc[1], 0.08 * s, 0, Math.PI * 2); x.fill(); }
      } else if (B.roof === 'dome') {
        isoBox(x, P, X + 0.3, top, Z + 0.25, w - 0.6, 0.25, d - 0.5, wall[0], wall[1], wall[2], edge);
        var dc = P(0, top + 0.25, 0), dr = Math.min(w, d) * 0.36 * s;
        var gd = x.createRadialGradient(dc[0] - dr * 0.4, dc[1] - dr * 0.6, 1, dc[0], dc[1], dr * 1.2); gd.addColorStop(0, '#9CC2B4'); gd.addColorStop(1, rc[1]);
        x.fillStyle = gd; x.beginPath(); x.ellipse(dc[0], dc[1], dr, dr * 0.95, 0, Math.PI, 0); x.closePath(); x.fill();
        x.strokeStyle = 'rgba(230,214,170,.6)'; x.lineWidth = 0.7; for (var ri = -2; ri <= 2; ri++) { x.beginPath(); x.ellipse(dc[0], dc[1], Math.abs(ri) / 2.6 * dr + 0.01, dr * 0.95, 0, Math.PI, 0); x.stroke(); }
        x.fillStyle = '#E9CF8E'; x.beginPath(); x.moveTo(dc[0], dc[1] - dr * 1.35); x.lineTo(dc[0] + 0.06 * s, dc[1] - dr * 0.9); x.lineTo(dc[0] - 0.06 * s, dc[1] - dr * 0.9); x.closePath(); x.fill();
      } else if (B.roof === 'spire') {
        var ap = P(0, top + 1.1, 0);
        poly(x, [P(X - 0.06, top, Z + d + 0.06), P(X + w + 0.06, top, Z + d + 0.06), ap], rc[0], 'rgba(0,0,0,.3)', 0.8);
        poly(x, [P(X + w + 0.06, top, Z - 0.06), P(X + w + 0.06, top, Z + d + 0.06), ap], rc[1], 'rgba(0,0,0,.3)', 0.8);
        x.fillStyle = '#E9CF8E'; x.beginPath(); x.arc(ap[0], ap[1] - 0.06 * s, 0.05 * s, 0, Math.PI * 2); x.fill();
      } else if (B.roof === 'barrel') {
        var r0 = P(X, top, Z + d), r1 = P(X + w, top, Z + d), q0 = P(X, top, Z), q1 = P(X + w, top, Z);
        x.fillStyle = rc[0]; x.beginPath(); x.moveTo(r0[0], r0[1]); x.bezierCurveTo(r0[0] + 0.1 * s, r0[1] - 0.9 * s, q0[0] + 0.1 * s, q0[1] - 0.9 * s, q0[0], q0[1]); x.lineTo(q1[0], q1[1]); x.bezierCurveTo(q1[0] - 0.1 * s, q1[1] - 0.9 * s, r1[0] - 0.1 * s, r1[1] - 0.9 * s, r1[0], r1[1]); x.closePath(); x.fill();
        x.fillStyle = rc[1]; x.beginPath(); x.moveTo(r1[0], r1[1]); x.bezierCurveTo(r1[0] - 0.1 * s, r1[1] - 0.9 * s, q1[0] - 0.1 * s, q1[1] - 0.9 * s, q1[0], q1[1]); x.lineTo(r1[0], r1[1]); x.fill();
        x.strokeStyle = 'rgba(255,230,180,.35)'; x.lineWidth = 0.6; for (var bi = 1; bi < 6; bi++) { var bb0 = P(X + w * bi / 6, top, Z + d), bb1 = P(X + w * bi / 6, top, Z); x.beginPath(); x.moveTo(bb0[0], bb0[1]); x.bezierCurveTo(bb0[0] + 0.1 * s, bb0[1] - 0.9 * s, bb1[0] + 0.1 * s, bb1[1] - 0.9 * s, bb1[0], bb1[1]); x.stroke(); }
      } else if (B.roof === 'pagoda') {
        [0, 1].forEach(function (lv) {
          var y = top + lv * 0.5, ov2 = 0.32 - lv * 0.12, sx = lv * 0.35;
          if (lv) isoBox(x, P, X + sx, top, Z + sx, w - sx * 2, 0.5, d - sx * 2, null, wall[1], wall[2], edge);
          var a0 = P(X + sx - ov2, y, Z + d - sx + ov2), a1 = P(X + w - sx + ov2, y, Z + d - sx + ov2), a2 = P(X + w - sx + ov2, y, Z + sx - ov2), pk = P(0, y + 0.42, 0);
          x.fillStyle = rc[0]; x.beginPath(); x.moveTo(a0[0], a0[1] - 0.1 * s); x.quadraticCurveTo((a0[0] + pk[0]) / 2, (a0[1] + pk[1]) / 2 + 0.12 * s, pk[0], pk[1]); x.quadraticCurveTo((a1[0] + pk[0]) / 2, (a1[1] + pk[1]) / 2 + 0.12 * s, a1[0], a1[1] - 0.1 * s); x.lineTo(a1[0], a1[1]); x.lineTo(a0[0], a0[1]); x.closePath(); x.fill();
          x.fillStyle = rc[1]; x.beginPath(); x.moveTo(a1[0], a1[1] - 0.1 * s); x.quadraticCurveTo((a1[0] + pk[0]) / 2, (a1[1] + pk[1]) / 2 + 0.12 * s, pk[0], pk[1]); x.quadraticCurveTo((a2[0] + pk[0]) / 2, (a2[1] + pk[1]) / 2 + 0.12 * s, a2[0], a2[1] - 0.1 * s); x.lineTo(a1[0], a1[1]); x.closePath(); x.fill();
        });
      } else if (B.roof === 'saw') {
        for (var si = 0; si < 3; si++) { var zx = Z + d * si / 3, zw = d / 3; poly(x, [P(X, top, zx + zw), P(X + w, top, zx + zw), P(X + w, top + 0.45, zx), P(X, top + 0.45, zx)], rc[0], 'rgba(0,0,0,.25)', 0.7); poly(x, [P(X + w, top, zx), P(X + w, top, zx + zw), P(X + w, top + 0.45, zx)], '#CFE0EA', 'rgba(0,0,0,.25)', 0.7); }
      }
      if (B.chimney) { isoBox(x, P, X + w * 0.7, top, Z + 0.25, 0.22, B.roof === 'saw' ? 0.85 : 0.75, 0.22, '#5E4636', '#6E5240', '#4E3A2E', edge); var sm = P(X + w * 0.7 + 0.11, top + 0.95, Z + 0.36); x.fillStyle = 'rgba(220,214,200,.28)'; [0, 1, 2].forEach(function (i) { x.beginPath(); x.arc(sm[0] + i * 0.18 * s, sm[1] - i * 0.28 * s, (0.12 + i * 0.05) * s, 0, Math.PI * 2); x.fill(); }); }
      if (B.clock) { var cp = B.roof === 'spire' ? P(X + w / 2, top - 0.42, Z + d) : P(X + w / 2, top + 0.12, Z + d + 0.02); x.fillStyle = '#F4EBD3'; x.beginPath(); x.ellipse(cp[0], cp[1], 0.2 * s, 0.2 * s, 0, 0, Math.PI * 2); x.fill(); x.strokeStyle = '#3A2E22'; x.lineWidth = Math.max(0.8, 0.03 * s); x.stroke(); x.beginPath(); x.moveTo(cp[0], cp[1]); x.lineTo(cp[0], cp[1] - 0.14 * s); x.moveTo(cp[0], cp[1]); x.lineTo(cp[0] + 0.1 * s, cp[1] + 0.03 * s); x.stroke(); }
      if (B.lanterns) [0.15, 0.85].forEach(function (f) { var lp2 = P(X + w * f, top - 0.12, Z + d + 0.15); x.save(); x.shadowColor = 'rgba(255,120,90,.9)'; x.shadowBlur = 0.4 * s; x.fillStyle = '#E86A50'; x.beginPath(); x.ellipse(lp2[0], lp2[1], 0.07 * s, 0.1 * s, 0, 0, Math.PI * 2); x.fill(); x.restore(); });
      // 招牌
      if (opts.sign !== false) { var sp2 = P(X + w + 0.02, h * 0.55, Z + d * 0.3); x.fillStyle = '#2A2016'; x.fillRect(sp2[0], sp2[1] - 0.12 * s, 0.32 * s, 0.22 * s); x.strokeStyle = '#D9BE85'; x.lineWidth = 0.7; x.strokeRect(sp2[0], sp2[1] - 0.12 * s, 0.32 * s, 0.22 * s); }
    }
    function bldKind(ref) { var m = /^bld:([a-z0-9_]+)$/.exec(ref || ''); return m && BLD[m[1]] ? m[1] : null; }
    function hasTag(d, words) { var s = (d.tags || []).join(' ') + ' ' + d.name + ' ' + (d.id || ''); return words.some(function (w) { return s.indexOf(w) >= 0; }); }

    function paintArt(x, d, R, look) {
      var rnd = prng(hash((d.id || 'card') + ':' + (d.art.seed || 0))), T = TYPES[d.type.id] || TYPES.custom, c = T.c, s = Math.min(R.w, R.h);
      var cx = R.l + R.w / 2, gy = R.t + R.h * 0.72;
      var night = '#0E1620', dusk = mix(c[1], '#0B0F16', 0.35);
      switch (d.type.id) {
        case 'building': case 'upgrade': case 'property': {
          sky(x, R, '#0F1824', dusk, 'rgba(255,196,130,.28)', gy);
          dust(x, R, rnd, 26, '#F4EBD3', s * 0.006, R.h * 0.45);
          skyline(x, R, R.t + R.h * 0.62, rnd, 'rgba(20,26,34,.85)', R.h * 0.22);
          var kind = bldKind(d.art.assetRef) || (d.type.id === 'property' ? 'house' : ['manor', 'theatre', 'bank', 'teahouse', 'workshop', 'clocktower'][Math.floor(rnd() * 6)]);
          var sc = Math.min(R.w / 6.4, R.h / 5.2);
          if (d.type.id === 'upgrade') {
            x.save(); x.globalAlpha = 0.35; building(x, cx - R.w * 0.2, R.t + R.h * 0.86, sc * 0.62, 'house', prng(7), { bare: true, sign: false }); x.restore();
            building(x, cx + R.w * 0.08, R.t + R.h * 0.84, sc * 0.9, kind, rnd, { tall: 1.25 });
            x.save(); x.strokeStyle = 'rgba(255,226,160,.9)'; x.lineWidth = Math.max(1.2, s * 0.012); x.shadowColor = 'rgba(255,210,140,.9)'; x.shadowBlur = s * 0.04; x.lineCap = 'round'; x.lineJoin = 'round';
            [0, 1, 2].forEach(function (i) { var yy = R.t + R.h * (0.36 - i * 0.09), xx = R.l + R.w * 0.2; x.beginPath(); x.moveTo(xx - s * 0.06, yy + s * 0.05); x.lineTo(xx, yy); x.lineTo(xx + s * 0.06, yy + s * 0.05); x.stroke(); });
            x.restore();
            x.save(); x.strokeStyle = 'rgba(210,180,120,.55)'; x.lineWidth = 0.8; var bx0 = cx + R.w * 0.27, by0 = R.t + R.h * 0.84; for (var k = 0; k < 4; k++) { x.beginPath(); x.moveTo(bx0, by0 - k * s * 0.1); x.lineTo(bx0 + s * 0.1, by0 - k * s * 0.1 - s * 0.05); x.stroke(); } x.beginPath(); x.moveTo(bx0, by0); x.lineTo(bx0, by0 - s * 0.42); x.moveTo(bx0 + s * 0.1, by0 - s * 0.05); x.lineTo(bx0 + s * 0.1, by0 - s * 0.47); x.stroke(); x.restore();
          } else building(x, cx, R.t + R.h * 0.86, sc, kind, rnd, {});
          break;
        }
        case 'road': {
          sky(x, R, '#162026', mix(c[1], '#0B0F16', 0.3), 'rgba(210,230,190,.22)', R.t + R.h * 0.4);
          dust(x, R, rnd, 30, '#F4EBD3', s * 0.006, R.h * 0.35);
          skyline(x, R, R.t + R.h * 0.42, rnd, 'rgba(26,34,32,.9)', R.h * 0.12);
          var hz = R.t + R.h * 0.42; x.fillStyle = '#2C3A2C'; x.fillRect(R.l, hz, R.w, R.h);
          var gg = x.createLinearGradient(0, hz, 0, R.t + R.h); gg.addColorStop(0, 'rgba(120,150,100,.15)'); gg.addColorStop(1, 'rgba(0,0,0,.35)'); x.fillStyle = gg; x.fillRect(R.l, hz, R.w, R.h);
          var bend = (rnd() - 0.5) * R.w * 0.5;
          function edge2(off) { x.moveTo(cx + off * 1.0 - bend * 0.2, R.t + R.h); x.bezierCurveTo(cx + off * 0.7 + bend, R.t + R.h * 0.7, cx + off * 0.12 - bend * 0.6, R.t + R.h * 0.52, cx + off * 0.02, hz); }
          x.fillStyle = '#B4A88E'; x.beginPath(); edge2(-R.w * 0.36); x.lineTo(cx + R.w * 0.007, hz); x.bezierCurveTo(cx + R.w * 0.043 - bend * 0.6, R.t + R.h * 0.52, cx + R.w * 0.25 + bend, R.t + R.h * 0.7, cx + R.w * 0.36 - bend * 0.2, R.t + R.h); x.closePath(); x.fill();
          x.strokeStyle = '#F4E4B4'; x.lineWidth = Math.max(1, s * 0.012); x.setLineDash([s * 0.04, s * 0.04]); x.beginPath(); edge2(0); x.stroke(); x.setLineDash([]);
          for (var li = 0; li < 4; li++) { var f = li / 4, ly = R.t + R.h - (R.h * 0.55) * Math.pow(f, 0.7), lx = cx + (li % 2 ? 1 : -1) * R.w * 0.4 * (1 - f) + bend * f * 0.6, lh = R.h * 0.26 * (1 - f * 0.8); x.strokeStyle = '#1E1A16'; x.lineWidth = Math.max(1, s * 0.012 * (1 - f * 0.6)); x.beginPath(); x.moveTo(lx, ly); x.lineTo(lx, ly - lh); x.stroke(); x.save(); x.shadowColor = 'rgba(255,214,150,1)'; x.shadowBlur = s * 0.06; x.fillStyle = '#FFE4AA'; x.beginPath(); x.arc(lx, ly - lh, s * 0.016 * (1 - f * 0.6) + 1, 0, Math.PI * 2); x.fill(); x.restore(); }
          break;
        }
        case 'teleport': {
          sky(x, R, '#0D1022', mix(c[1], '#080A14', 0.4), 'rgba(160,170,255,.32)', R.t + R.h * 0.5);
          dust(x, R, rnd, 60, '#E6E9FF', s * 0.007);
          var pcx = cx, pcy = R.t + R.h * 0.5, pr = Math.min(R.w * 0.3, R.h * 0.3);
          for (var ri = 6; ri >= 0; ri--) { x.save(); x.globalAlpha = 0.12 + (6 - ri) * 0.05; x.strokeStyle = ri % 2 ? '#B7C2FF' : '#F2E3B8'; x.lineWidth = Math.max(1, s * 0.01); x.beginPath(); x.ellipse(pcx, pcy, pr * (0.4 + ri * 0.1), pr * (0.62 + ri * 0.14), 0, 0, Math.PI * 2); x.stroke(); x.restore(); }
          var cg = x.createRadialGradient(pcx, pcy, 1, pcx, pcy, pr * 0.8); cg.addColorStop(0, 'rgba(240,236,255,.95)'); cg.addColorStop(0.4, 'rgba(170,180,255,.45)'); cg.addColorStop(1, 'rgba(60,70,160,0)'); x.fillStyle = cg; x.beginPath(); x.ellipse(pcx, pcy, pr * 0.5, pr * 0.78, 0, 0, Math.PI * 2); x.fill();
          for (var sp = 0; sp < 18; sp++) { var ang = rnd() * Math.PI * 2, rad = pr * (0.3 + rnd() * 0.9); x.fillStyle = 'rgba(255,248,220,' + (0.4 + rnd() * 0.6) + ')'; star4(x, pcx + Math.cos(ang) * rad * 0.7, pcy + Math.sin(ang) * rad, s * (0.006 + rnd() * 0.012)); }
          var Pp = Iso(cx, R.t + R.h * 0.9, Math.min(R.w / 6, R.h / 5)); isoBox(x, Pp, -1.6, -0.25, -0.6, 3.2, 0.25, 1.2, '#3C4266', '#262A44', '#1C2034', 'rgba(200,210,255,.25)');
          pawn(x, cx + R.w * 0.26, R.t + R.h * 0.86, s * 0.2, '#1A1E33', 'rgba(190,200,255,.9)');
          break;
        }
        case 'weather': case 'festival': case 'event': {
          var snow = hasTag(d, ['雪', '冬', 'snow']), rain = hasTag(d, ['雨', 'rain']), nightT = hasTag(d, ['夜', 'night', '月']) || d.type.id === 'festival';
          sky(x, R, snow ? '#1A2634' : rain ? '#18222A' : nightT ? '#0B1020' : '#2A4252', snow ? '#4D6274' : rain ? '#33434C' : dusk, snow ? 'rgba(220,236,250,.3)' : nightT ? 'rgba(255,214,150,.22)' : 'rgba(255,236,190,.4)', R.t + R.h * 0.25);
          if (nightT || snow) dust(x, R, rnd, 50, '#F6F2E4', s * 0.006, R.h * 0.5);
          var mx = R.l + R.w * (0.68 + rnd() * 0.1), my = R.t + R.h * 0.24, mr = s * 0.12;
          if (!rain) { x.save(); x.shadowColor = nightT ? 'rgba(255,236,190,.8)' : 'rgba(255,230,160,.9)'; x.shadowBlur = s * 0.12; x.fillStyle = nightT ? '#F4EBD0' : '#FFE5A4'; x.beginPath(); x.arc(mx, my, mr, 0, Math.PI * 2); x.fill(); x.restore(); if (nightT) { x.fillStyle = 'rgba(200,190,160,.35)'; x.beginPath(); x.arc(mx - mr * 0.3, my - mr * 0.2, mr * 0.22, 0, Math.PI * 2); x.arc(mx + mr * 0.3, my + mr * 0.3, mr * 0.14, 0, Math.PI * 2); x.fill(); } }
          // 雲
          [[0.26, 0.3, 1], [0.6, 0.42, 0.8]].forEach(function (cl) { var ccx = R.l + R.w * cl[0], ccy = R.t + R.h * cl[1], k = s * 0.1 * cl[2]; x.fillStyle = rain ? 'rgba(120,136,150,.85)' : 'rgba(230,236,240,.18)'; x.beginPath(); x.arc(ccx, ccy, k, 0, Math.PI * 2); x.arc(ccx + k, ccy - k * 0.4, k * 1.2, 0, Math.PI * 2); x.arc(ccx + k * 2.1, ccy, k * 0.9, 0, Math.PI * 2); x.fill(); });
          // 城市屋頂（有雪就覆雪）
          var base = R.t + R.h * 0.78, rx0 = R.l - R.w * 0.05;
          while (rx0 < R.l + R.w) { var bw = R.w * (0.12 + rnd() * 0.12), bh = R.h * (0.12 + rnd() * 0.16); x.fillStyle = '#1A2028'; x.fillRect(rx0, base - bh, bw, bh + R.h); x.beginPath(); x.moveTo(rx0 - bw * 0.06, base - bh); x.lineTo(rx0 + bw / 2, base - bh - bw * 0.42); x.lineTo(rx0 + bw * 1.06, base - bh); x.closePath(); x.fill(); if (snow) { x.fillStyle = '#EEF4F8'; x.beginPath(); x.moveTo(rx0 - bw * 0.06, base - bh); x.lineTo(rx0 + bw / 2, base - bh - bw * 0.42); x.lineTo(rx0 + bw * 1.06, base - bh); x.lineTo(rx0 + bw * 0.8, base - bh + bw * 0.05); x.lineTo(rx0 + bw / 2, base - bh - bw * 0.3); x.lineTo(rx0 + bw * 0.2, base - bh + bw * 0.06); x.closePath(); x.fill(); } for (var wi = 0; wi < 3; wi++) if (rnd() < 0.7) { x.save(); x.shadowColor = 'rgba(255,200,120,.9)'; x.shadowBlur = 5; x.fillStyle = '#FFD58F'; x.fillRect(rx0 + bw * (0.2 + wi * 0.25), base - bh * 0.7, bw * 0.12, bh * 0.2); x.restore(); } rx0 += bw * 1.08; }
          if (snow) { x.fillStyle = '#E8EFF4'; x.fillRect(R.l, R.t + R.h * 0.93, R.w, R.h); for (var fi = 0; fi < 70; fi++) { x.globalAlpha = 0.4 + rnd() * 0.6; x.beginPath(); x.arc(R.l + rnd() * R.w, R.t + rnd() * R.h, s * (0.004 + rnd() * 0.01), 0, Math.PI * 2); x.fillStyle = '#FFFFFF'; x.fill(); } x.globalAlpha = 1; }
          if (rain) { x.strokeStyle = 'rgba(200,220,235,.45)'; x.lineWidth = 1; for (var ra = 0; ra < 70; ra++) { var rx1 = R.l + rnd() * R.w, ry1 = R.t + rnd() * R.h; x.beginPath(); x.moveTo(rx1, ry1); x.lineTo(rx1 - s * 0.02, ry1 + s * 0.07); x.stroke(); } }
          if (d.type.id === 'festival' || hasTag(d, ['宴', '節'])) {
            // 燈串與煙火
            [0.16, 0.3].forEach(function (yy, j) { var y0 = R.t + R.h * yy; x.strokeStyle = 'rgba(40,30,24,.8)'; x.lineWidth = 1; x.beginPath(); x.moveTo(R.l, y0); x.quadraticCurveTo(cx, y0 + R.h * 0.12, R.l + R.w, y0); x.stroke(); for (var b = 1; b < 9; b++) { var t = b / 9, px = R.l + R.w * t, py = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * (y0 + R.h * 0.12) + t * t * y0; x.save(); x.shadowColor = 'rgba(255,190,120,.95)'; x.shadowBlur = s * 0.03; x.fillStyle = (b + j) % 3 ? '#FFD48A' : '#F29A84'; x.beginPath(); x.arc(px, py + 2, s * 0.012, 0, Math.PI * 2); x.fill(); x.restore(); } });
            if (d.type.id === 'festival') for (var fw = 0; fw < 2; fw++) { var fx0 = R.l + R.w * (0.3 + fw * 0.4), fy0 = R.t + R.h * (0.48 - fw * 0.08); x.strokeStyle = fw ? 'rgba(255,210,150,.85)' : 'rgba(255,170,170,.85)'; x.lineWidth = 1; for (var ra2 = 0; ra2 < 18; ra2++) { var an = ra2 / 18 * Math.PI * 2; x.beginPath(); x.moveTo(fx0 + Math.cos(an) * s * 0.03, fy0 + Math.sin(an) * s * 0.03); x.lineTo(fx0 + Math.cos(an) * s * 0.1, fy0 + Math.sin(an) * s * 0.1); x.stroke(); } }
          }
          break;
        }
        case 'commerce': case 'item': {
          sky(x, R, '#141A1C', mix(c[1], '#0B0F16', 0.45), 'rgba(255,214,140,.3)', R.t + R.h * 0.6);
          var fw2 = R.w * 0.78, fl = cx - fw2 / 2, ft = R.t + R.h * 0.2, fb = R.t + R.h * 0.92;
          x.fillStyle = '#3A2C22'; x.fillRect(fl, ft, fw2, fb - ft);
          x.fillStyle = '#2A1F18'; x.fillRect(fl - R.w * 0.02, ft - R.h * 0.04, fw2 + R.w * 0.04, R.h * 0.05);
          // 店名招牌
          x.fillStyle = '#1C1612'; rr(x, cx - fw2 * 0.32, ft + R.h * 0.04, fw2 * 0.64, R.h * 0.09, 2); x.fill(); x.strokeStyle = '#D9BE85'; x.lineWidth = 1; x.stroke();
          glyph(x, d.type.id === 'item' ? 'item' : 'coin', cx, ft + R.h * 0.085, R.h * 0.07, '#F0D79E', 1.6);
          // 櫥窗（暖光）
          var wy = ft + R.h * 0.3, wh = R.h * 0.3; var wg = x.createLinearGradient(0, wy, 0, wy + wh); wg.addColorStop(0, '#FFE1A2'); wg.addColorStop(1, '#D9923E'); x.save(); x.shadowColor = 'rgba(255,200,120,.8)'; x.shadowBlur = s * 0.08; x.fillStyle = wg; x.fillRect(fl + fw2 * 0.08, wy, fw2 * 0.5, wh); x.restore();
          x.fillStyle = '#2A1F18'; for (var mi = 1; mi < 3; mi++) x.fillRect(fl + fw2 * 0.08 + fw2 * 0.5 * mi / 3 - 1, wy, 2, wh);
          for (var gi2 = 0; gi2 < 6; gi2++) { x.fillStyle = ['#7A5A8E', '#A65E4E', '#5E7A6A', '#C9A46A'][gi2 % 4]; x.fillRect(fl + fw2 * (0.11 + gi2 * 0.075), wy + wh * 0.62, fw2 * 0.05, wh * 0.3); }
          x.fillStyle = '#1A130E'; x.fillRect(fl + fw2 * 0.66, wy, fw2 * 0.24, fb - wy); x.strokeStyle = '#C9AE7C'; x.strokeRect(fl + fw2 * 0.66, wy, fw2 * 0.24, fb - wy);
          // 遮雨棚
          var at = ft + R.h * 0.2, ah = R.h * 0.09, n = 8;
          for (var ai = 0; ai < n; ai++) { var ax = fl - fw2 * 0.03 + (fw2 * 1.06) * ai / n, aw = fw2 * 1.06 / n; x.fillStyle = ai % 2 ? '#EFE7D3' : (d.type.id === 'item' ? '#5E7A6A' : '#A9473F'); x.beginPath(); x.moveTo(ax, at); x.lineTo(ax + aw, at); x.lineTo(ax + aw, at + ah); x.quadraticCurveTo(ax + aw / 2, at + ah * 1.6, ax, at + ah); x.closePath(); x.fill(); }
          // 金幣
          for (var co = 0; co < 5; co++) { var cxx = R.l + R.w * (0.12 + rnd() * 0.76), cyy = R.t + R.h * (0.9 + rnd() * 0.06); x.fillStyle = '#E9C978'; x.beginPath(); x.ellipse(cxx, cyy, s * 0.03, s * 0.014, 0, 0, Math.PI * 2); x.fill(); x.strokeStyle = '#8E6E36'; x.lineWidth = 0.8; x.stroke(); }
          break;
        }
        case 'collection': {
          sky(x, R, '#120F18', mix(c[1], '#0A0810', 0.55), 'rgba(220,190,250,.2)', R.t + R.h * 0.4);
          var lg = x.createLinearGradient(0, R.t, 0, R.t + R.h * 0.8); lg.addColorStop(0, 'rgba(255,240,210,.28)'); lg.addColorStop(1, 'rgba(255,240,210,0)'); x.fillStyle = lg; x.beginPath(); x.moveTo(cx - R.w * 0.06, R.t); x.lineTo(cx + R.w * 0.06, R.t); x.lineTo(cx + R.w * 0.34, R.t + R.h * 0.82); x.lineTo(cx - R.w * 0.34, R.t + R.h * 0.82); x.closePath(); x.fill();
          var pt = R.t + R.h * 0.62; x.fillStyle = '#2C2430'; x.fillRect(cx - R.w * 0.16, pt, R.w * 0.32, R.h); x.fillStyle = '#4A3E50'; x.fillRect(cx - R.w * 0.2, pt - R.h * 0.03, R.w * 0.4, R.h * 0.04);
          x.strokeStyle = '#C9AE7C'; x.lineWidth = 1; x.strokeRect(cx - R.w * 0.16, pt + R.h * 0.04, R.w * 0.32, R.h * 0.4);
          // 鐘形玻璃罩＋寶石
          var jh = R.h * 0.32, jw = R.w * 0.16; x.save(); x.fillStyle = 'rgba(220,230,240,.12)'; x.strokeStyle = 'rgba(240,248,255,.55)'; x.beginPath(); x.moveTo(cx - jw, pt - R.h * 0.03); x.lineTo(cx - jw, pt - jh * 0.6); x.quadraticCurveTo(cx - jw, pt - jh, cx, pt - jh); x.quadraticCurveTo(cx + jw, pt - jh, cx + jw, pt - jh * 0.6); x.lineTo(cx + jw, pt - R.h * 0.03); x.fill(); x.stroke(); x.restore();
          x.save(); x.shadowColor = 'rgba(214,180,240,.95)'; x.shadowBlur = s * 0.08; var gm = x.createLinearGradient(cx - jw * 0.5, 0, cx + jw * 0.5, 0); gm.addColorStop(0, '#B79AD6'); gm.addColorStop(0.5, '#F2E6FF'); gm.addColorStop(1, '#7E62A0'); x.fillStyle = gm; gemPath(x, cx, pt - jh * 0.42, jw * 0.45, 1); x.fill(); x.restore();
          x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(cx - jw * 0.7, pt - jh * 0.8, 2, jh * 0.4);
          dust(x, R, rnd, 24, '#F0E6FF', s * 0.006, R.h * 0.6);
          break;
        }
        case 'terrain': {
          sky(x, R, '#152030', '#3E5A50', 'rgba(220,240,200,.25)', R.t + R.h * 0.3);
          for (var cl2 = 0; cl2 < 4; cl2++) { x.fillStyle = 'rgba(230,236,230,.12)'; x.beginPath(); x.ellipse(R.l + R.w * rnd(), R.t + R.h * (0.75 + rnd() * 0.2), R.w * 0.3, R.h * 0.05, 0, 0, Math.PI * 2); x.fill(); }
          var Pt = Iso(cx, R.t + R.h * 0.66, Math.min(R.w / 5, R.h / 4.2));
          // 浮起的六角地塊
          var hx = []; for (var hi = 0; hi < 6; hi++) { var an2 = Math.PI / 6 + hi * Math.PI / 3; hx.push([Math.cos(an2) * 1.6, Math.sin(an2) * 1.6]); }
          var top2 = hx.map(function (p) { return Pt(p[0], 0, p[1]); }), bot2 = hx.map(function (p) { return Pt(p[0], -0.5, p[1]); });
          poly(x, [bot2[0], bot2[1], bot2[2], top2[2], top2[1], top2[0]], '#5A4632'); poly(x, [bot2[5], bot2[0], top2[0], top2[5]], '#463626'); poly(x, [bot2[2], bot2[3], top2[3], top2[2]], '#6A5440');
          poly(x, top2, '#6E8A58', 'rgba(230,240,200,.4)', 1);
          // 山與樹
          var m0 = Pt(-0.4, 0, -0.3); x.fillStyle = '#4E5E62'; x.beginPath(); x.moveTo(m0[0] - s * 0.16, m0[1]); x.lineTo(m0[0], m0[1] - s * 0.26); x.lineTo(m0[0] + s * 0.16, m0[1]); x.closePath(); x.fill(); x.fillStyle = '#EEF2F0'; x.beginPath(); x.moveTo(m0[0] - s * 0.05, m0[1] - s * 0.18); x.lineTo(m0[0], m0[1] - s * 0.26); x.lineTo(m0[0] + s * 0.05, m0[1] - s * 0.18); x.closePath(); x.fill();
          [[0.6, 0.3], [0.9, -0.2], [0.2, 0.8], [-0.8, 0.6]].forEach(function (t) { var b = Pt(t[0], 0, t[1]); x.fillStyle = '#3E5A36'; x.beginPath(); x.moveTo(b[0] - s * 0.04, b[1]); x.lineTo(b[0], b[1] - s * 0.12); x.lineTo(b[0] + s * 0.04, b[1]); x.closePath(); x.fill(); });
          // 河
          x.strokeStyle = 'rgba(170,210,230,.8)'; x.lineWidth = Math.max(1, s * 0.012); x.beginPath(); var r0 = Pt(-1.4, 0, 0.5), r1 = Pt(0.2, 0, 0.2), r2 = Pt(1.3, 0, 0.9); x.moveTo(r0[0], r0[1]); x.quadraticCurveTo(r1[0], r1[1], r2[0], r2[1]); x.stroke();
          break;
        }
        case 'quest': {
          var pg = x.createLinearGradient(0, R.t, 0, R.t + R.h); pg.addColorStop(0, '#D8C6A0'); pg.addColorStop(1, '#B49A6C'); x.fillStyle = pg; x.fillRect(R.l, R.t, R.w, R.h);
          grain(x, R.w + R.l, R.h + R.t, 0.06, 99);
          x.strokeStyle = 'rgba(90,70,40,.18)'; x.lineWidth = 1; for (var gx = R.l; gx < R.l + R.w; gx += s * 0.1) { x.beginPath(); x.moveTo(gx, R.t); x.lineTo(gx, R.t + R.h); x.stroke(); } for (var gy2 = R.t; gy2 < R.t + R.h; gy2 += s * 0.1) { x.beginPath(); x.moveTo(R.l, gy2); x.lineTo(R.l + R.w, gy2); x.stroke(); }
          // 海岸線
          x.fillStyle = 'rgba(110,140,150,.35)'; x.beginPath(); x.moveTo(R.l, R.t + R.h * 0.15); for (var k2 = 0; k2 <= 8; k2++) x.lineTo(R.l + R.w * k2 / 8 * 0.4 + rnd() * R.w * 0.04, R.t + R.h * (0.15 + k2 * 0.1)); x.lineTo(R.l, R.t + R.h); x.closePath(); x.fill();
          // 虛線路徑與 X
          var pts = [[0.25, 0.85], [0.4, 0.62], [0.36, 0.42], [0.58, 0.32], [0.74, 0.44]];
          x.strokeStyle = '#7A3A2E'; x.lineWidth = Math.max(1.2, s * 0.012); x.setLineDash([s * 0.03, s * 0.025]); x.beginPath(); pts.forEach(function (p, i) { var px = R.l + R.w * p[0], py = R.t + R.h * p[1]; if (!i) x.moveTo(px, py); else x.lineTo(px, py); }); x.stroke(); x.setLineDash([]);
          var xx2 = R.l + R.w * 0.74, xy2 = R.t + R.h * 0.44, xs = s * 0.05; x.lineWidth = Math.max(2, s * 0.02); x.beginPath(); x.moveTo(xx2 - xs, xy2 - xs); x.lineTo(xx2 + xs, xy2 + xs); x.moveTo(xx2 + xs, xy2 - xs); x.lineTo(xx2 - xs, xy2 + xs); x.stroke();
          // 羅盤
          var rcx = R.l + R.w * 0.78, rcy = R.t + R.h * 0.78, rr3 = s * 0.12; x.strokeStyle = 'rgba(70,50,30,.75)'; x.lineWidth = 1; x.beginPath(); x.arc(rcx, rcy, rr3, 0, Math.PI * 2); x.stroke(); x.fillStyle = 'rgba(70,50,30,.8)'; [0, 1, 2, 3].forEach(function (q) { x.save(); x.translate(rcx, rcy); x.rotate(q * Math.PI / 2); x.beginPath(); x.moveTo(0, -rr3 * 1.1); x.lineTo(rr3 * 0.18, 0); x.lineTo(-rr3 * 0.18, 0); x.closePath(); x.fill(); x.restore(); });
          // 旗子
          var fx2 = R.l + R.w * 0.25, fy2 = R.t + R.h * 0.85; x.strokeStyle = '#3A2A1E'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(fx2, fy2); x.lineTo(fx2, fy2 - s * 0.18); x.stroke(); x.fillStyle = '#A9473F'; x.beginPath(); x.moveTo(fx2, fy2 - s * 0.18); x.lineTo(fx2 + s * 0.1, fy2 - s * 0.15); x.lineTo(fx2, fy2 - s * 0.11); x.closePath(); x.fill();
          vignette(x, R, 0.35);
          return;
        }
        case 'character': case 'custom': {
          sky(x, R, '#0E1A20', mix(c[1], '#081014', 0.4), 'rgba(160,230,230,.25)', R.t + R.h * 0.38);
          var hcx = cx, hcy = R.t + R.h * 0.36, hr = Math.min(R.w, R.h) * 0.3;
          x.strokeStyle = 'rgba(230,214,170,.5)'; x.lineWidth = 1; x.beginPath(); x.arc(hcx, hcy, hr, 0, Math.PI * 2); x.stroke(); x.beginPath(); x.arc(hcx, hcy, hr * 0.86, 0, Math.PI * 2); x.stroke();
          for (var rays = 0; rays < 36; rays++) { var an3 = rays / 36 * Math.PI * 2; x.strokeStyle = 'rgba(230,214,170,' + (rays % 3 ? 0.1 : 0.25) + ')'; x.beginPath(); x.moveTo(hcx + Math.cos(an3) * hr * 1.05, hcy + Math.sin(an3) * hr * 1.05); x.lineTo(hcx + Math.cos(an3) * hr * 1.5, hcy + Math.sin(an3) * hr * 1.5); x.stroke(); }
          pawn(x, cx, R.t + R.h * 0.94, Math.min(R.w * 0.62, R.h * 0.7), '#16222A', 'rgba(190,240,240,.85)', true);
          dust(x, R, rnd, 30, '#E6F6F4', s * 0.006, R.h * 0.5);
          break;
        }
        case 'story': case 'skill': {
          sky(x, R, '#160E12', mix(c[1], '#0C0608', 0.45), 'rgba(255,190,170,.28)', R.t + R.h * 0.55);
          dust(x, R, rnd, 40, '#FFF1E0', s * 0.006, R.h * 0.6);
          var by2 = R.t + R.h * 0.82, bw2 = R.w * 0.38;
          // 從書頁升起的城堡剪影
          x.fillStyle = 'rgba(30,18,20,.92)'; var kx = cx - bw2 * 0.55, ky = by2 - R.h * 0.08;
          x.beginPath(); x.moveTo(kx, ky); x.lineTo(kx, ky - R.h * 0.2); x.lineTo(kx + bw2 * 0.12, ky - R.h * 0.28); x.lineTo(kx + bw2 * 0.24, ky - R.h * 0.2); x.lineTo(kx + bw2 * 0.24, ky - R.h * 0.12); x.lineTo(kx + bw2 * 0.4, ky - R.h * 0.12); x.lineTo(kx + bw2 * 0.4, ky - R.h * 0.34); x.lineTo(kx + bw2 * 0.55, ky - R.h * 0.46); x.lineTo(kx + bw2 * 0.7, ky - R.h * 0.34); x.lineTo(kx + bw2 * 0.7, ky - R.h * 0.12); x.lineTo(kx + bw2 * 0.86, ky - R.h * 0.12); x.lineTo(kx + bw2 * 0.86, ky - R.h * 0.22); x.lineTo(kx + bw2 * 0.98, ky - R.h * 0.3); x.lineTo(kx + bw2 * 1.1, ky - R.h * 0.22); x.lineTo(kx + bw2 * 1.1, ky); x.closePath(); x.fill();
          [[0.55, 0.3], [0.12, 0.17], [0.98, 0.19]].forEach(function (w0) { x.save(); x.shadowColor = 'rgba(255,200,130,.9)'; x.shadowBlur = 6; x.fillStyle = '#FFD592'; x.fillRect(kx + bw2 * w0[0] - 2, ky - R.h * w0[1], 4, 5); x.restore(); });
          // 書
          x.fillStyle = '#EFE3C8'; x.beginPath(); x.moveTo(cx, by2 - R.h * 0.02); x.quadraticCurveTo(cx - bw2 * 0.5, by2 - R.h * 0.08, cx - bw2, by2 - R.h * 0.04); x.lineTo(cx - bw2, by2 + R.h * 0.07); x.quadraticCurveTo(cx - bw2 * 0.5, by2 + R.h * 0.03, cx, by2 + R.h * 0.09); x.quadraticCurveTo(cx + bw2 * 0.5, by2 + R.h * 0.03, cx + bw2, by2 + R.h * 0.07); x.lineTo(cx + bw2, by2 - R.h * 0.04); x.quadraticCurveTo(cx + bw2 * 0.5, by2 - R.h * 0.08, cx, by2 - R.h * 0.02); x.closePath(); x.fill();
          x.strokeStyle = 'rgba(120,90,60,.5)'; x.lineWidth = 0.8; for (var ln = 1; ln < 5; ln++) { x.beginPath(); x.moveTo(cx - bw2 * 0.85, by2 - R.h * 0.03 + ln * R.h * 0.017); x.quadraticCurveTo(cx - bw2 * 0.45, by2 - R.h * 0.06 + ln * R.h * 0.017, cx - bw2 * 0.1, by2 - R.h * 0.02 + ln * R.h * 0.017); x.stroke(); x.beginPath(); x.moveTo(cx + bw2 * 0.1, by2 - R.h * 0.02 + ln * R.h * 0.017); x.quadraticCurveTo(cx + bw2 * 0.45, by2 - R.h * 0.06 + ln * R.h * 0.017, cx + bw2 * 0.85, by2 - R.h * 0.03 + ln * R.h * 0.017); x.stroke(); }
          x.fillStyle = '#8E2F35'; x.fillRect(cx - 1.5, by2 - R.h * 0.02, 3, R.h * 0.16);
          break;
        }
        default: {
          sky(x, R, c[0], mix(c[1], '#0B0F16', 0.4), c[2], R.t + R.h * 0.45);
          glyph(x, d.type.id, cx, R.t + R.h * 0.48, Math.min(R.w, R.h) * 0.5, 'rgba(240,226,190,.9)', 1.1);
        }
      }
      vignette(x, R, 0.5);
    }
    function pawn(x, cx, by, h, fill, rim, bust) {
      x.save();
      var g = x.createLinearGradient(cx - h * 0.3, 0, cx + h * 0.3, 0); g.addColorStop(0, fill); g.addColorStop(0.75, fill); g.addColorStop(1, rim);
      x.fillStyle = g;
      if (bust) {   // 角色胸像：頭、肩、披風
        x.beginPath(); x.arc(cx, by - h * 0.72, h * 0.14, 0, Math.PI * 2); x.fill();
        x.beginPath(); x.moveTo(cx - h * 0.1, by - h * 0.6); x.quadraticCurveTo(cx - h * 0.36, by - h * 0.52, cx - h * 0.42, by - h * 0.12); x.lineTo(cx - h * 0.48, by); x.lineTo(cx + h * 0.48, by); x.lineTo(cx + h * 0.42, by - h * 0.12); x.quadraticCurveTo(cx + h * 0.36, by - h * 0.52, cx + h * 0.1, by - h * 0.6); x.closePath(); x.fill();
        x.strokeStyle = rim; x.lineWidth = Math.max(1, h * 0.012); x.beginPath(); x.arc(cx, by - h * 0.72, h * 0.14, -Math.PI * 0.4, Math.PI * 0.35); x.stroke();
        x.beginPath(); x.moveTo(cx + h * 0.1, by - h * 0.58); x.quadraticCurveTo(cx + h * 0.36, by - h * 0.5, cx + h * 0.42, by - h * 0.12); x.stroke();
        x.fillStyle = 'rgba(230,214,170,.85)'; x.beginPath(); x.arc(cx, by - h * 0.46, h * 0.03, 0, Math.PI * 2); x.fill();
      } else {      // 棋子
        x.beginPath(); x.arc(cx, by - h * 0.82, h * 0.16, 0, Math.PI * 2); x.fill();
        x.beginPath(); x.moveTo(cx - h * 0.1, by - h * 0.66); x.lineTo(cx + h * 0.1, by - h * 0.66); x.lineTo(cx + h * 0.2, by - h * 0.14); x.lineTo(cx + h * 0.3, by - h * 0.08); x.lineTo(cx + h * 0.3, by); x.lineTo(cx - h * 0.3, by); x.lineTo(cx - h * 0.3, by - h * 0.08); x.lineTo(cx - h * 0.2, by - h * 0.14); x.closePath(); x.fill();
        x.strokeStyle = rim; x.lineWidth = Math.max(1, h * 0.02); x.beginPath(); x.arc(cx, by - h * 0.82, h * 0.16, -Math.PI * 0.4, Math.PI * 0.3); x.stroke();
      }
      x.restore();
    }

    // ═════════════════════════════════════ 正面 ═════════════════════════════════════
    // 回傳 { canvas, mask（金屬部分＝白；只在 o.mask 時建立）, L（版面）}
    function paintFront(d, o) {
      o = o || {};
      var W = d.size.w, H = d.size.h, cv = mk(W, H), x = cv.getContext('2d');
      var mask = o.mask ? mk(W, H) : null, mx = mask ? mask.getContext('2d') : null;
      var L = layout(W, H, d), u = L.u, look = d.look, T = TYPES[d.type.id] || TYPES.custom, c = T.c, frame = d.frame, glass = look === 'glass';
      var paperInk = glass ? 'rgba(246,248,250,.94)' : '#2A241B', paperSub = glass ? 'rgba(226,234,240,.72)' : '#5E5544';
      function both(fn) { x.save(); fn(x, false); x.restore(); if (mx) { mx.save(); fn(mx, true); mx.restore(); } }
      function M(X, m, y0, y1) { return metal(X, look, y0 == null ? 0 : y0, y1 == null ? H : y1, m); }
      x.save(); rr(x, 0, 0, W, H, L.R); x.clip();
      if (mx) { mx.save(); rr(mx, 0, 0, W, H, L.R); mx.clip(); }

      // 卡身
      var bg = x.createLinearGradient(0, 0, W * 0.35, H);
      if (glass) { bg.addColorStop(0, 'rgba(226,238,246,.16)'); bg.addColorStop(0.5, hexA(c[1], 0.12)); bg.addColorStop(1, hexA(c[0], 0.3)); }
      else { bg.addColorStop(0, c[1]); bg.addColorStop(0.55, c[0]); bg.addColorStop(1, mix(c[0], '#05070A', 0.35)); }
      x.fillStyle = bg; x.fillRect(0, 0, W, H);
      var glow = x.createRadialGradient(W / 2, L.art.t + (L.art.b - L.art.t) * 0.4, 4, W / 2, L.art.t + (L.art.b - L.art.t) * 0.4, W * 0.9); glow.addColorStop(0, c[2]); glow.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = glow; x.fillRect(0, 0, W, H);
      bodyPattern(x, frame, W, H, u, glass ? 'rgba(255,255,255,.07)' : 'rgba(255,240,210,.045)');
      if (!glass) grain(x, W, H, 0.05, hash(d.id));

      // 外框：兩道細線
      both(function (X, m) { X.strokeStyle = M(X, m); X.lineWidth = Math.max(1.2, 0.85 * u); rr(X, 2.1 * u, 2.1 * u, W - 4.2 * u, H - 4.2 * u, L.R * 0.72); X.stroke(); X.globalAlpha = 0.7; X.lineWidth = Math.max(0.6, 0.26 * u); rr(X, 3.5 * u, 3.5 * u, W - 7 * u, H - 7 * u, L.R * 0.5); X.stroke(); });

      // 卡圖
      var A = L.art, AR = { l: A.l, t: A.t, w: A.r - A.l, h: A.b - A.t };
      x.save(); artPath(x, frame, A, u); x.clip();
      if (o.art) coverImg(x, o.art, AR); else paintArt(x, d, AR, look);
      if (glass) { var gl = x.createLinearGradient(A.l, A.t, A.r, A.b); gl.addColorStop(0, 'rgba(255,255,255,.16)'); gl.addColorStop(0.5, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(255,255,255,.08)'); x.fillStyle = gl; x.fillRect(A.l, A.t, AR.w, AR.h); }
      x.restore();
      both(function (X, m) { X.strokeStyle = M(X, m, A.t, A.b); X.lineWidth = Math.max(1.2, 0.75 * u); artPath(X, frame, A, u); X.stroke(); });
      both(function (X, m) { ornaments(X, frame, L, M(X, m)); });

      // 標題帶（琺瑯底＋燙金字）
      var TB = L.title, tcx = (TB.l + TB.r) / 2;
      titlePath(x, frame, TB, u); x.fillStyle = glass ? 'rgba(8,14,20,.5)' : mix(c[0], '#06080A', 0.25); x.fill();
      x.save(); titlePath(x, frame, TB, u); x.clip(); var tg = x.createLinearGradient(0, TB.t, 0, TB.b); tg.addColorStop(0, 'rgba(255,255,255,.1)'); tg.addColorStop(0.5, 'rgba(255,255,255,0)'); x.fillStyle = tg; x.fillRect(TB.l, TB.t, TB.r - TB.l, TB.b - TB.t); x.restore();
      if (mx) { mx.save(); mx.globalAlpha = 0.45; mx.fillStyle = '#fff'; titlePath(mx, frame, TB, u); mx.fill(); mx.restore(); }   // 標題帶微微隆起（浮雕的斜面會反光）
      both(function (X, m) { X.strokeStyle = M(X, m, TB.t, TB.b); X.lineWidth = Math.max(1, 0.5 * u); titlePath(X, frame, TB, u); X.stroke(); });
      var nm = d.name, maxW = (TB.r - TB.l) - (frame === 'ticket' ? 8 : 5) * u, fs = 6.1 * u, gap = 0.9 * u;
      x.font = '700 ' + fs + 'px ' + SERIF;
      while ((spacedW(x, nm, gap) > maxW) && fs > 3.6 * u) { fs -= 0.2 * u; gap = Math.max(0, gap - 0.12 * u); x.font = '700 ' + fs + 'px ' + SERIF; }
      if (spacedW(x, nm, gap) > maxW) nm = ellipsize(x, nm, maxW);
      var tY = (TB.t + TB.b) / 2 + fs * 0.36;
      both(function (X, m) { X.font = '700 ' + fs + 'px ' + SERIF; X.textBaseline = 'alphabetic'; if (!m) { X.shadowColor = 'rgba(0,0,0,.55)'; X.shadowBlur = 0.8 * u; X.shadowOffsetY = 0.25 * u; } X.fillStyle = M(X, m, tY - fs, tY); spaced(X, nm, tcx, tY, gap); });

      // 費用徽章
      if (d.cost.length) {
        var C = L.cost;
        x.beginPath(); x.arc(C.x, C.y, C.r, 0, Math.PI * 2); var cgr = x.createRadialGradient(C.x - C.r * 0.3, C.y - C.r * 0.4, 1, C.x, C.y, C.r); cgr.addColorStop(0, mix(c[1], '#FFFFFF', 0.12)); cgr.addColorStop(1, mix(c[0], '#000000', 0.3)); x.fillStyle = glass ? 'rgba(12,18,24,.55)' : cgr; x.fill();
        both(function (X, m) { X.strokeStyle = M(X, m, C.y - C.r, C.y + C.r); X.lineWidth = Math.max(1.2, 0.7 * u); X.beginPath(); X.arc(C.x, C.y, C.r, 0, Math.PI * 2); X.stroke(); X.lineWidth = Math.max(0.5, 0.22 * u); X.beginPath(); X.arc(C.x, C.y, C.r - 1.3 * u, 0, Math.PI * 2); X.stroke();
          for (var i = 0; i < 12; i++) { var a = i / 12 * Math.PI * 2; X.fillStyle = M(X, m); X.beginPath(); X.arc(C.x + Math.cos(a) * (C.r + 1.05 * u), C.y + Math.sin(a) * (C.r + 1.05 * u), 0.38 * u, 0, Math.PI * 2); X.fill(); } });
        var amt = String(d.cost[0].amount), afs = amt.length >= 4 ? 4.2 * u : amt.length === 3 ? 5.2 * u : 6.6 * u;
        both(function (X, m) { X.font = '400 ' + afs + 'px ' + LATIN; X.textAlign = 'center'; X.fillStyle = M(X, m, C.y - afs, C.y); X.fillText(amt, C.x, C.y + afs * 0.18); });
        glyph(x, d.cost[0].glyph, C.x, C.y + C.r * 0.58, 2.6 * u, glass ? 'rgba(240,246,250,.85)' : '#E9D3A0', 2);
        if (d.cost.length > 1) { x.font = '500 ' + 2.6 * u + 'px ' + SANS; x.fillStyle = 'rgba(240,230,210,.85)'; x.textAlign = 'center'; x.fillText('＋' + (d.cost.length - 1), C.x, C.y + C.r + 3.6 * u); }
      }
      // 類型記號（六角）
      var TM = L.typeMark;
      hexPath(x, TM.x, TM.y, TM.r); x.fillStyle = glass ? 'rgba(12,18,24,.5)' : mix(c[0], '#000000', 0.2); x.fill();
      both(function (X, m) { X.strokeStyle = M(X, m, TM.y - TM.r, TM.y + TM.r); X.lineWidth = Math.max(1, 0.55 * u); hexPath(X, TM.x, TM.y, TM.r); X.stroke(); X.lineWidth = Math.max(0.5, 0.2 * u); hexPath(X, TM.x, TM.y, TM.r - 1.2 * u); X.stroke(); glyph(X, d.type.id, TM.x, TM.y, TM.r * 1.1, M(X, m, TM.y - TM.r, TM.y + TM.r), 1.7); });

      // 稀有度寶石＋類型列
      var G = L.gem, rar = d.rarity;
      if (rar) {
        x.save(); var rg = x.createLinearGradient(G.x - G.r, G.y - G.r, G.x + G.r, G.y + G.r); rg.addColorStop(0, mix(rar.color, '#FFFFFF', 0.55)); rg.addColorStop(0.5, rar.color); rg.addColorStop(1, mix(rar.color, '#000000', 0.45)); x.fillStyle = rg; x.shadowColor = hexA(rar.color, 0.8); x.shadowBlur = 1.6 * u; gemPath(x, G.x, G.y, G.r, rar.tier); x.fill(); x.restore();
        x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.arc(G.x - G.r * 0.25, G.y - G.r * 0.35, G.r * 0.16, 0, Math.PI * 2); x.fill();
        both(function (X, m) { X.strokeStyle = M(X, m, G.y - G.r, G.y + G.r); X.lineWidth = Math.max(0.8, 0.35 * u); gemPath(X, G.x, G.y, G.r * 1.18, rar.tier); X.stroke(); });
      } else both(function (X, m) { X.fillStyle = M(X, m); X.beginPath(); X.moveTo(G.x, G.y - 1.4 * u); X.lineTo(G.x + 1.4 * u, G.y); X.lineTo(G.x, G.y + 1.4 * u); X.lineTo(G.x - 1.4 * u, G.y); X.closePath(); X.fill(); });
      var tl = T.zh + (rar ? '　' + rar.name : '') + '　' + T.en;
      x.font = '500 ' + 2.75 * u + 'px ' + SERIF; x.fillStyle = glass ? 'rgba(236,242,246,.86)' : 'rgba(236,222,190,.88)';
      var tlw = spacedW(x, tl, 0.5 * u);
      if (tlw > W * 0.8) tl = T.zh + (rar ? '　' + rar.name : '');
      spaced(x, tl, W / 2, L.typeLine, 0.5 * u);

      // 說明框（象牙紙；琉璃時是霧面）
      var TX = L.text, tw = TX.r - TX.l, th = TX.b - TX.t;
      x.save(); rr(x, TX.l, TX.t, tw, th, 1.6 * u);
      if (glass) { var fg = x.createLinearGradient(0, TX.t, 0, TX.b); fg.addColorStop(0, 'rgba(14,22,30,.62)'); fg.addColorStop(1, 'rgba(14,22,30,.5)'); x.fillStyle = fg; x.fill(); }
      else { var pg = x.createLinearGradient(0, TX.t, 0, TX.b); pg.addColorStop(0, '#F3ECDA'); pg.addColorStop(1, '#E4D8BC'); x.fillStyle = pg; x.fill(); x.clip(); grain(x, W, H, 0.07, hash(d.id) + 3); var ps = x.createLinearGradient(0, TX.t, 0, TX.t + 3 * u); ps.addColorStop(0, 'rgba(60,40,20,.22)'); ps.addColorStop(1, 'rgba(60,40,20,0)'); x.fillStyle = ps; x.fillRect(TX.l, TX.t, tw, 3 * u); }
      x.restore();
      both(function (X, m) { X.strokeStyle = M(X, m, TX.t, TX.b); X.lineWidth = Math.max(0.8, 0.4 * u); rr(X, TX.l, TX.t, tw, th, 1.6 * u); X.stroke(); });
      if (!glass) { x.strokeStyle = 'rgba(94,85,68,.35)'; x.lineWidth = Math.max(0.5, 0.18 * u); rr(x, TX.l + 1.2 * u, TX.t + 1.2 * u, tw - 2.4 * u, th - 2.4 * u, 1 * u); x.stroke(); }

      // 說明框內容
      var pad = 4 * u, ix = TX.l + pad, iw = tw - pad * 2, cy = TX.t + 4.6 * u;
      var meta = [d.timing, d.target ? '目標 ' + d.target : '', d.duration].filter(Boolean).join('  ·  ');
      x.textAlign = 'center'; x.font = '500 ' + 2.75 * u + 'px ' + SANS; x.fillStyle = paperSub;
      x.fillText(ellipsize(x, meta, iw), W / 2, cy);
      cy += 2 * u;
      x.strokeStyle = glass ? 'rgba(236,242,246,.3)' : 'rgba(94,85,68,.35)'; x.lineWidth = Math.max(0.5, 0.18 * u); x.beginPath(); x.moveTo(W / 2 - iw * 0.3, cy); x.lineTo(W / 2 + iw * 0.3, cy); x.stroke();
      cy += 1.2 * u;
      var bottomPad = d.stats.length ? 8.4 * u : 3 * u, extra = d.stats.slice(2), note = d.type.board && !d.type.slice ? '棋盤效果研究中' : '';
      var reserve = (extra.length ? 4 * u : 0) + (note ? 3.6 * u : 0);
      var avail = TX.b - bottomPad - reserve - cy;
      var body = d.skill || (d.ruleRef ? '' : '（還沒有寫技能說明）');
      var fsz = 4.7 * u, lines = [], lh;
      for (; fsz >= 3.3 * u; fsz -= 0.2 * u) { x.font = '400 ' + fsz + 'px ' + SERIF; lines = wrap(x, body, iw); lh = fsz * 1.5; if (lines.length * lh <= avail) break; }
      x.font = '400 ' + fsz + 'px ' + SERIF; lh = fsz * 1.5;
      var maxL = Math.max(1, Math.floor(avail / lh));
      if (lines.length > maxL) { lines = lines.slice(0, maxL); lines[maxL - 1] = ellipsize(x, lines[maxL - 1] + '…', iw); }
      // 風味文字（有空間才放）
      var ffs = Math.min(3.3 * u, fsz * 0.82), fl = [], flH = 0;
      if (d.flavor) {
        x.font = '400 ' + ffs + 'px ' + SERIF;
        var flAll = wrap(x, d.flavor, iw * 0.92), room = Math.floor((avail - lines.length * lh - 3 * u) / (ffs * 1.45));
        if (room >= 1) { fl = flAll.slice(0, room); if (fl.length < flAll.length) fl[fl.length - 1] = ellipsize(x, fl[fl.length - 1] + '…', iw * 0.92); flH = 3 * u + fl.length * ffs * 1.45; }
      }
      var blockH = lines.length * lh + flH, slack = Math.max(0, avail - blockH);
      cy += slack * 0.38;                                   // 內容在框裡略高於正中
      x.font = '400 ' + fsz + 'px ' + SERIF; x.fillStyle = paperInk; x.textAlign = 'center';
      lines.forEach(function (ln, i) { x.fillText(ln, W / 2, cy + fsz * 1.05 + i * lh); });
      cy += lines.length * lh + 0.8 * u;
      if (fl.length) {
        x.font = '400 ' + ffs + 'px ' + SERIF; x.fillStyle = paperSub;
        x.beginPath(); x.moveTo(W / 2, cy + 0.2 * u); x.lineTo(W / 2 + 0.8 * u, cy + 1 * u); x.lineTo(W / 2, cy + 1.8 * u); x.lineTo(W / 2 - 0.8 * u, cy + 1 * u); x.closePath(); x.fill();
        cy += 2.2 * u;
        fl.forEach(function (ln, i) { x.fillText(ln, W / 2, cy + ffs + i * ffs * 1.45); });
      }
      if (extra.length) { x.font = '500 ' + 2.8 * u + 'px ' + SANS; x.fillStyle = paperSub; x.fillText(ellipsize(x, extra.map(function (s) { return s.label + ' ' + s.value; }).join('　'), iw * 0.7), W / 2, TX.b - bottomPad - (note ? 3.6 * u : 0) - 0.6 * u); }
      if (note) { x.font = '500 ' + 2.5 * u + 'px ' + SANS; x.fillStyle = glass ? 'rgba(236,242,246,.6)' : 'rgba(94,85,68,.75)'; x.fillText('〔' + note + '〕', W / 2, TX.b - bottomPad - 0.4 * u); }

      // 數值徽章（盾形）
      d.stats.slice(0, 2).forEach(function (st, i) {
        var bx = i ? W - 12 * u : 12 * u, by = L.badgeY - 1.8 * u, br = 6.4 * u;
        x.save(); shieldPath(x, bx, by, br); var sg = x.createLinearGradient(0, by - br, 0, by + br); sg.addColorStop(0, mix(c[1], '#FFFFFF', 0.06)); sg.addColorStop(1, mix(c[0], '#000000', 0.35)); x.fillStyle = glass ? 'rgba(12,18,24,.6)' : sg; x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 1.2 * u; x.shadowOffsetY = 0.4 * u; x.fill(); x.restore();
        var val = String(st.value), vfs = val.length >= 4 ? 4.6 * u : val.length === 3 ? 5.6 * u : 7.4 * u;
        both(function (X, m) { X.strokeStyle = M(X, m, by - br, by + br); X.lineWidth = Math.max(1, 0.55 * u); shieldPath(X, bx, by, br); X.stroke(); X.lineWidth = Math.max(0.5, 0.18 * u); shieldPath(X, bx, by + 0.3 * u, br - 1.1 * u); X.stroke();
          X.font = '400 ' + vfs + 'px ' + LATIN; X.textAlign = 'center'; if (!m) { X.shadowColor = 'rgba(0,0,0,.6)'; X.shadowBlur = 0.6 * u; } X.fillStyle = m ? '#fff' : (glass ? '#F6F9FB' : '#F4E6C2'); X.fillText(val, bx, by + vfs * 0.22); });
        x.font = '600 ' + 2.2 * u + 'px ' + SANS; x.textAlign = 'center'; x.fillStyle = glass ? 'rgba(240,246,250,.9)' : 'rgba(240,226,196,.9)'; x.fillText(ellipsize(x, st.label, br * 1.6), bx, by + br * 0.74);
      });

      // 頁尾：陣營（含相剋）｜標籤｜可見性・上限・ID
      var fy = L.footY, sideL = d.stats.length ? 19 * u : 7.5 * u, sideR = d.stats.length ? W - 19 * u : W - 7.5 * u;
      x.font = '500 ' + 2.5 * u + 'px ' + SANS; x.textBaseline = 'alphabetic';
      var footInk = glass ? 'rgba(236,242,246,.82)' : 'rgba(236,222,190,.8)', leftEnd = sideL;
      if (d.faction) {
        var fc = d.faction.color || '#C9AE7C';
        x.fillStyle = fc; x.beginPath(); x.moveTo(sideL + 1 * u, fy - 2.6 * u); x.lineTo(sideL + 2 * u, fy - 1.3 * u); x.lineTo(sideL + 1 * u, fy); x.lineTo(sideL, fy - 1.3 * u); x.closePath(); x.fill();
        var ft = d.faction.name + (d.faction.beats.length ? ' 剋' + d.faction.beats.join('、') : '') + (d.faction.weakTo.length ? ' 懼' + d.faction.weakTo.join('、') : '');
        x.textAlign = 'left'; x.fillStyle = footInk; ft = ellipsize(x, ft, W * 0.3); x.fillText(ft, sideL + 3 * u, fy - 0.2 * u); leftEnd = sideL + 3 * u + x.measureText(ft).width;
      }
      var right = (d.limit ? '上限 ' + d.limit + '　' : '') + '×' + d.count;
      x.textAlign = 'right'; x.font = '500 ' + 2.5 * u + 'px ' + MONO; x.fillStyle = footInk; x.fillText(right, sideR, fy - 0.2 * u);
      var rw = x.measureText(right).width;
      glyph(x, /^公開/.test(d.visibility) ? 'eye' : /^指定/.test(d.visibility) ? 'users' : 'lock', sideR - rw - 2.2 * u, fy - 1.1 * u, 2.8 * u, footInk, 2);
      var midL = leftEnd + 2 * u, midR = sideR - rw - 4.6 * u;
      if (d.tags.length && midR - midL > 8 * u) { x.font = '400 ' + 2.5 * u + 'px ' + SERIF; x.textAlign = 'center'; x.fillStyle = glass ? 'rgba(236,242,246,.62)' : 'rgba(214,200,170,.66)'; x.fillText(ellipsize(x, d.tags.join('・'), midR - midL), (midL + midR) / 2, fy - 0.2 * u); }

      // 琉璃：邊緣的高光與厚度
      if (glass) {
        var eg = x.createLinearGradient(0, 0, W, H); eg.addColorStop(0, 'rgba(255,255,255,.55)'); eg.addColorStop(0.3, 'rgba(255,255,255,.05)'); eg.addColorStop(0.7, 'rgba(255,255,255,.02)'); eg.addColorStop(1, 'rgba(255,255,255,.35)');
        x.strokeStyle = eg; x.lineWidth = 1.2 * u; rr(x, 0.6 * u, 0.6 * u, W - 1.2 * u, H - 1.2 * u, L.R); x.stroke();
      }
      x.restore(); if (mx) mx.restore();
      return { canvas: cv, mask: mask, L: L };
    }
    function coverImg(x, img, R) {
      var iw = img.naturalWidth || img.videoWidth || img.width, ih = img.naturalHeight || img.videoHeight || img.height;
      if (!iw || !ih) return;
      var s = Math.max(R.w / iw, R.h / ih), dw = iw * s, dh = ih * s;
      try { x.drawImage(img, R.l + (R.w - dw) / 2, R.t + (R.h - dh) * 0.35, dw, dh); } catch (e) { /* 圖壞了就留背景 */ }
    }

    // ═════════════════════════════════════ 牌背 ═════════════════════════════════════
    // 只吃 d.back（全副牌共用），完全不碰卡牌的欄位。
    var BACK_TONES = { felt: ['#16211D', '#26352F', 'rgba(185,200,168,.16)'], wine: ['#2A1218', '#4E2430', 'rgba(214,157,142,.18)'], navy: ['#101624', '#223050', 'rgba(170,190,240,.16)'] };
    function paintBack(d, o) {
      o = o || {};
      var W = d.size.w, H = d.size.h, cv = mk(W, H), x = cv.getContext('2d'), u = W / 100, R = 4.2 * u, look = d.look;
      var mask = o.mask ? mk(W, H) : null, mx = mask ? mask.getContext('2d') : null, tone = BACK_TONES[d.back.tone] || BACK_TONES.felt;
      function both(fn) { x.save(); fn(x, false); x.restore(); if (mx) { mx.save(); fn(mx, true); mx.restore(); } }
      function M(X, m, y0, y1) { return metal(X, look, y0 == null ? 0 : y0, y1 == null ? H : y1, m); }
      x.save(); rr(x, 0, 0, W, H, R); x.clip(); if (mx) { mx.save(); rr(mx, 0, 0, W, H, R); mx.clip(); }
      var bg = x.createLinearGradient(0, 0, W * 0.4, H); bg.addColorStop(0, tone[1]); bg.addColorStop(1, tone[0]); x.fillStyle = look === 'glass' ? hexA(tone[0], 0.6) : bg; x.fillRect(0, 0, W, H);
      var cx = W / 2, cy = H / 2, gl = x.createRadialGradient(cx, cy, 2, cx, cy, Math.max(W, H) * 0.7); gl.addColorStop(0, tone[2]); gl.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gl; x.fillRect(0, 0, W, H);
      if (look !== 'glass') grain(x, W, H, 0.06, 4242);
      // 菱格
      x.save(); rr(x, 6 * u, 6 * u, W - 12 * u, H - 12 * u, R * 0.5); x.clip(); x.strokeStyle = 'rgba(201,174,124,.11)'; x.lineWidth = Math.max(0.6, 0.2 * u);
      for (var i = -H; i < W + H; i += 5.5 * u) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + H, H); x.stroke(); x.beginPath(); x.moveTo(i, H); x.lineTo(i + H, 0); x.stroke(); }
      x.restore();
      // 框
      both(function (X, m) { X.strokeStyle = M(X, m); X.lineWidth = Math.max(1.2, 0.85 * u); rr(X, 2.1 * u, 2.1 * u, W - 4.2 * u, H - 4.2 * u, R * 0.72); X.stroke(); X.lineWidth = Math.max(0.6, 0.3 * u); rr(X, 6 * u, 6 * u, W - 12 * u, H - 12 * u, R * 0.5); X.stroke();
        [[6, 6], [94, 6], [6, H / u - 6], [94, H / u - 6]].forEach(function (p) { X.fillStyle = M(X, m); X.beginPath(); X.arc(p[0] * u, p[1] * u, 1.4 * u, 0, Math.PI * 2); X.fill(); }); });
      // 玫瑰花窗（交織的橢圓）
      var rr0 = Math.min(W, H) * 0.36;
      both(function (X, m) {
        X.strokeStyle = M(X, m, cy - rr0, cy + rr0); X.lineWidth = Math.max(0.5, 0.2 * u); X.globalAlpha = m ? 0.8 : 0.55;
        for (var k = 0; k < 24; k++) { X.save(); X.translate(cx, cy); X.rotate(k * Math.PI / 12); X.beginPath(); X.ellipse(0, -rr0 * 0.42, rr0 * 0.2, rr0 * 0.58, 0, 0, Math.PI * 2); X.stroke(); X.restore(); }
        X.globalAlpha = 1; X.lineWidth = Math.max(0.8, 0.4 * u); X.beginPath(); X.arc(cx, cy, rr0 * 1.02, 0, Math.PI * 2); X.stroke(); X.lineWidth = Math.max(0.5, 0.2 * u); X.beginPath(); X.arc(cx, cy, rr0 * 1.08, 0, Math.PI * 2); X.stroke();
      });
      // 中央徽章：等距地塊上站一顆棋子（和主畫面圖示同一個母題）
      var er = rr0 * 0.42;
      x.beginPath(); x.arc(cx, cy, er, 0, Math.PI * 2); x.fillStyle = look === 'glass' ? 'rgba(10,16,22,.5)' : mix(tone[0], '#000000', 0.25); x.fill();
      both(function (X, m) {
        var P = M(X, m, cy - er, cy + er); X.strokeStyle = P; X.fillStyle = P; X.lineWidth = Math.max(1, 0.55 * u);
        X.beginPath(); X.arc(cx, cy, er, 0, Math.PI * 2); X.stroke();
        var s = er * 0.5, ty = cy + er * 0.32;
        X.beginPath(); X.moveTo(cx - s, ty); X.lineTo(cx, ty - s * 0.5); X.lineTo(cx + s, ty); X.lineTo(cx, ty + s * 0.5); X.closePath(); X.stroke();
        X.beginPath(); X.moveTo(cx - s, ty); X.lineTo(cx - s, ty + s * 0.22); X.lineTo(cx, ty + s * 0.72); X.lineTo(cx + s, ty + s * 0.22); X.lineTo(cx + s, ty); X.stroke();
        X.beginPath(); X.arc(cx, ty - s * 1.25, s * 0.26, 0, Math.PI * 2); X.fill();
        X.beginPath(); X.moveTo(cx - s * 0.14, ty - s * 1.0); X.lineTo(cx + s * 0.14, ty - s * 1.0); X.lineTo(cx + s * 0.3, ty - s * 0.18); X.lineTo(cx - s * 0.3, ty - s * 0.18); X.closePath(); X.fill();
      });
      // 上下的字
      both(function (X, m) { X.font = '400 ' + 3.6 * u + 'px ' + LATIN; X.fillStyle = M(X, m); X.textBaseline = 'alphabetic'; spaced(X, d.back.mark, cx, 13.6 * u, 1.6 * u); X.save(); X.translate(cx, H - 10.4 * u); X.rotate(Math.PI); spaced(X, d.back.mark, 0, 0, 1.6 * u); X.restore(); });
      if (look === 'glass') { var eg = x.createLinearGradient(0, 0, W, H); eg.addColorStop(0, 'rgba(255,255,255,.5)'); eg.addColorStop(0.35, 'rgba(255,255,255,.04)'); eg.addColorStop(1, 'rgba(255,255,255,.3)'); x.strokeStyle = eg; x.lineWidth = 1.2 * u; rr(x, 0.6 * u, 0.6 * u, W - 1.2 * u, H - 1.2 * u, R); x.stroke(); }
      x.restore(); if (mx) mx.restore();
      return { canvas: cv, mask: mask };
    }

    // ═════════════════════════════════ 浮雕的法線圖 ═════════════════════════════════
    // 金屬遮罩 → 模糊成高度 → 對 x、y 微分 → 兩張「overlay 用」的灰階圖（128＝不變）。只算一次，之後只改圖層透明度。
    function embossMaps(mask, u) {
      var W = mask.width, H = mask.height, src = mask.getContext('2d').getImageData(0, 0, W, H).data, n = W * H, h = new Float32Array(n), t = new Float32Array(n), i, xx, yy;
      for (i = 0; i < n; i++) h[i] = src[i * 4 + 3] / 255 * (src[i * 4] / 255);
      var r = Math.max(1, Math.round(u * 0.42));
      function blurH(a, b) { for (yy = 0; yy < H; yy++) { var row = yy * W, acc = 0, cnt = 0; for (xx = -r; xx < W; xx++) { if (xx + r < W) { acc += a[row + xx + r]; cnt++; } if (xx - r - 1 >= 0) { acc -= a[row + xx - r - 1]; cnt--; } if (xx >= 0) b[row + xx] = acc / cnt; } } }
      function blurV(a, b) { for (xx = 0; xx < W; xx++) { var acc = 0, cnt = 0; for (yy = -r; yy < H; yy++) { if (yy + r < H) { acc += a[(yy + r) * W + xx]; cnt++; } if (yy - r - 1 >= 0) { acc -= a[(yy - r - 1) * W + xx]; cnt--; } if (yy >= 0) b[yy * W + xx] = acc / cnt; } } }
      blurH(h, t); blurV(t, h); blurH(h, t); blurV(t, h);
      var X = mk(W, H), Y = mk(W, H), ix = X.getContext('2d').createImageData(W, H), iy = Y.getContext('2d').createImageData(W, H), k = 1150 / Math.max(1, r) * 1.6;
      for (yy = 1; yy < H - 1; yy++) for (xx = 1; xx < W - 1; xx++) {
        i = yy * W + xx;
        var gx = h[i + 1] - h[i - 1], gy = h[i + W] - h[i - W], a = Math.min(1, h[i] * 2.2 + (Math.abs(gx) + Math.abs(gy)) * 6);
        if (a < 0.02) continue;
        var vx = Math.max(0, Math.min(255, 128 - gx * k)), vy = Math.max(0, Math.min(255, 128 - gy * k)), o = i * 4, al = Math.round(a * 255);
        ix.data[o] = ix.data[o + 1] = ix.data[o + 2] = vx; ix.data[o + 3] = al;
        iy.data[o] = iy.data[o + 1] = iy.data[o + 2] = vy; iy.data[o + 3] = al;
      }
      X.getContext('2d').putImageData(ix, 0, 0); Y.getContext('2d').putImageData(iy, 0, 0);
      return { x: X, y: Y };
    }

    // ═════════════════════════════════ render／texture ═════════════════════════════════
    function render(card, opts) {
      opts = opts || {};
      var d = describe(card, opts), out;
      if (d.face === 'back') { out = paintBack(d, opts).canvas; out.setAttribute('aria-label', '牌背'); }
      else { out = paintFront(d, { art: opts.art }).canvas; out.setAttribute('aria-label', d.name + '・' + d.type.zh); }
      out.className = 'bgcard-img';
      out.setAttribute('role', 'img');
      return out;
    }
    // 給 3D 牌桌：512×716，反光烘焙成「光從左上來」的靜態樣子
    function texture(card, opts) {
      opts = opts || {};
      var o = {}; for (var k in opts) o[k] = opts[k];
      o.px = 512;
      var d = describe(card, o);
      if (d.size.id === 'standard') d.size.h = 716;
      var res = d.face === 'back' ? paintBack(d, { mask: d.look !== 'plain' }) : paintFront(d, { mask: d.look !== 'plain', art: o.art });
      var W = d.size.w, H = d.size.h, cv = mk(W, H), x = cv.getContext('2d');
      x.fillStyle = d.look === 'glass' ? '#1B2630' : '#121A17'; x.fillRect(0, 0, W, H);
      x.drawImage(res.canvas, 0, 0);
      if (res.mask && d.look === 'emboss-gold') {
        var em = embossMaps(res.mask, W / 100);
        x.save(); x.globalCompositeOperation = 'overlay'; x.globalAlpha = 0.9; x.drawImage(em.x, 0, 0); x.drawImage(em.y, 0, 0); x.restore();
      }
      if (res.mask && d.look === 'foil-holo') {
        var tmp = mk(W, H), t = tmp.getContext('2d'), g = t.createLinearGradient(0, 0, W, H);
        ['#FF9EC4', '#FFE28A', '#9EF2C8', '#8FD4FF', '#C9A2FF', '#FF9EC4'].forEach(function (cc, i, a) { g.addColorStop(i / (a.length - 1), cc); });
        t.fillStyle = g; t.fillRect(0, 0, W, H); t.globalCompositeOperation = 'destination-in'; t.drawImage(res.mask, 0, 0);
        x.save(); x.globalCompositeOperation = 'soft-light'; x.globalAlpha = 0.85; x.drawImage(tmp, 0, 0); x.restore();
      }
      var sh = x.createLinearGradient(0, 0, W, H); sh.addColorStop(0, 'rgba(255,255,255,.12)'); sh.addColorStop(0.4, 'rgba(255,255,255,0)'); x.fillStyle = sh; x.fillRect(0, 0, W, H);
      return cv;
    }
    // 直接給 three：W3DTabletop.card({ front: BGCards.threeTexture(card, { look }, W3D.T) })
    // （TT.card 的 front 收「貼圖」；不要用 (ctx,W,H)=>… 函式包，TT 會用函式原始碼當快取鍵，每張牌會撞成同一張）
    function threeTexture(card, opts, T) {
      if (!T || !T.CanvasTexture) throw new Error('threeTexture 需要傳入 three（W3D.T）');
      var tex = new T.CanvasTexture(texture(card, opts));
      if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
      tex.anisotropy = 4;
      return tex;
    }
    API.render = render;
    API.texture = texture;
    API.threeTexture = threeTexture;
    API._paint = { front: paintFront, back: paintBack, emboss: embossMaps, layout: layout };

    // ═════════════════════════════════ 互動卡（mount） ═════════════════════════════════
    function reduced() {
      try { if (win.BGUI && win.BGUI.reduced) return win.BGUI.reduced(); } catch (e) { /* 略過 */ }
      try { return !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
    }
    function toURL(cv) {
      return new Promise(function (res) {
        try { cv.toBlob(function (b) { res(b ? URL.createObjectURL(b) : null); }, 'image/png'); } catch (e) { try { res(cv.toDataURL('image/png')); } catch (e2) { res(null); } }
      });
    }
    function el(tag, cls, parent) { var e = doc.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; }
    function prefs(k, v) { var key = 'warmth.boardgame.cards.' + k; try { if (v === undefined) return JSON.parse(win.localStorage.getItem(key)); win.localStorage.setItem(key, JSON.stringify(v)); } catch (e) { return null; } return v; }
    var REST = { x: -0.42, y: -0.55 };                 // 沒有人碰的時候，光從左上來

    // 一面（正面或背面）的 DOM：canvas＋材質圖層。front 的 d 是 describe 的結果；回傳 { node, urls, layers, refract }
    function buildFace(d, o, isFront) {
      var res = isFront ? paintFront(d, { mask: d.look !== 'plain', art: o.art }) : paintBack(d, { mask: d.look !== 'plain' });
      var face = el('div', 'bgcard-face ' + (isFront ? 'is-front' : 'is-back'));
      var cv = res.canvas; cv.className = 'bgcard-canvas'; cv.setAttribute('aria-hidden', 'true'); face.appendChild(cv);
      var out = { node: face, urls: [], layers: {}, res: res, d: d, ready: Promise.resolve() };
      var look = d.look;
      if (look === 'plain' || !res.mask || o.static) { el('div', 'bgcard-glare', face); return out; }
      // 材質圖層（非同步產生遮罩網址，先出現卡面，反光隨後淡入）
      var jobs = [];
      if (look === 'foil-holo') {
        var hm = mk(res.mask.width, res.mask.height), hx = hm.getContext('2d');
        hx.drawImage(res.mask, 0, 0);
        if (isFront) {
          // 卡圖上的全息：放射狀的光芒條紋（經典的雷射膜紋路），不是一整片彩虹
          var A = res.L.art, acx = (A.l + A.r) / 2, acy = A.t + (A.b - A.t) * 0.42, far = Math.max(hm.width, hm.height);
          hx.save(); artPath(hx, d.frame, A, res.L.u); hx.clip(); hx.fillStyle = '#fff';
          for (var ri = 0; ri < 48; ri++) { var a0 = ri / 48 * Math.PI * 2, a1 = a0 + Math.PI / 48 * (ri % 3 ? 0.7 : 1.2); hx.globalAlpha = ri % 2 ? 0.34 : 0.12; hx.beginPath(); hx.moveTo(acx, acy); hx.lineTo(acx + Math.cos(a0) * far, acy + Math.sin(a0) * far); hx.lineTo(acx + Math.cos(a1) * far, acy + Math.sin(a1) * far); hx.closePath(); hx.fill(); }
          hx.restore();
          hx.globalAlpha = 0.14; hx.fillStyle = '#fff'; rr(hx, 0, 0, hm.width, hm.height, res.L.R); hx.fill();
        }
        else { hx.globalAlpha = 0.25; hx.fillStyle = '#fff'; hx.fillRect(0, 0, hm.width, hm.height); }
        var holo = el('div', 'bgcard-holo', face), spark = el('div', 'bgcard-spark', face);
        out.layers.holo = holo;
        jobs.push(toURL(hm).then(function (u) { if (!u) return; out.urls.push(u); [holo, spark].forEach(function (n) { n.style.webkitMaskImage = n.style.maskImage = 'url("' + u + '")'; }); spark.style.backgroundImage = 'url("' + sparkleURL() + '")'; face.classList.add('fx-on'); }));
      } else if (look === 'emboss-gold') {
        var em = embossMaps(res.mask, res.L ? res.L.u : d.size.w / 100), names = ['ex', 'exi', 'ey', 'eyi'];
        names.forEach(function (nm) { out.layers[nm] = el('div', 'bgcard-emb ' + nm, face); });
        var gild = el('div', 'bgcard-gild', face); out.layers.gild = gild;
        jobs.push(Promise.all([toURL(em.x), toURL(em.y), toURL(res.mask)]).then(function (u) {
          u.forEach(function (x) { if (x) out.urls.push(x); });
          if (!u[0] || !u[1]) return;
          out.layers.ex.style.backgroundImage = out.layers.exi.style.backgroundImage = 'url("' + u[0] + '")';
          out.layers.ey.style.backgroundImage = out.layers.eyi.style.backgroundImage = 'url("' + u[1] + '")';
          if (u[2]) gild.style.webkitMaskImage = gild.style.maskImage = 'url("' + u[2] + '")';
          face.classList.add('fx-on');
        }));
      } else if (look === 'glass') {
        if (isFront) {
          // 折射：把卡圖再畫一份，隨傾斜往反方向偏移（像厚玻璃裡的第二個影像）
          var rf = mk(res.canvas.width, res.canvas.height), rx = rf.getContext('2d');
          rx.save(); artPath(rx, d.frame, res.L.art, res.L.u); rx.clip(); rx.drawImage(res.canvas, 0, 0); rx.restore();
          rf.className = 'bgcard-refract'; rf.setAttribute('aria-hidden', 'true'); face.insertBefore(rf, cv.nextSibling); out.layers.refract = rf;
        }
        el('div', 'bgcard-caustic', face); out.layers.rim = el('div', 'bgcard-rim', face);
        face.classList.add('fx-on');
      }
      el('div', 'bgcard-glare', face);
      out.ready = Promise.all(jobs);
      return out;
    }
    var _spark = null;
    function sparkleURL() {           // 全頁共用一張亮片紋理（全息用）
      if (_spark) return _spark;
      var S = 256, c = mk(S, S), x = c.getContext('2d'), r = prng(20240611);
      x.fillStyle = '#000'; x.fillRect(0, 0, S, S);
      for (var i = 0; i < 900; i++) { var px = r() * S, py = r() * S, a = r(); x.fillStyle = 'rgba(255,255,255,' + (a * a * 0.9) + ')'; x.fillRect(px, py, 1 + (a > 0.92 ? 1 : 0), 1 + (a > 0.92 ? 1 : 0)); }
      for (var j = 0; j < 40; j++) { x.fillStyle = 'rgba(255,255,255,.85)'; star4(x, r() * S, r() * S, 1.5 + r() * 2.5); }
      _spark = c.toDataURL('image/png');
      return _spark;
    }

    function mount(host, card, opts) {
      opts = opts || {};
      var root = el('div', 'bgcard');
      var shadow = el('div', 'bgcard-shadow', root), tiltEl = el('div', 'bgcard-tilt', root), flip = el('div', 'bgcard-flip', tiltEl);
      root.setAttribute('role', 'img');
      var state = { look: null, size: null, front: null, back: null, faceUp: false, tilt: { x: REST.x, y: REST.y }, target: { x: REST.x, y: REST.y }, raf: 0, dragging: false, gyro: false, parked: false, disposed: false, urls: [], hovered: false, anim: null };
      var canView = opts.canView !== false && !!card && !card.back;
      host.appendChild(root);
      var ro = null;

      function pxW() { var w = host.clientWidth || root.clientWidth || 240; return Math.max(96, Math.min(1400, Math.round(w * Math.min(2, win.devicePixelRatio || 1)))); }
      function build(c, faceUp) {
        // 清掉舊的面
        [state.front, state.back].forEach(function (f) { if (f) { f.node.remove(); f.urls.forEach(function (u) { if (/^blob:/.test(u)) URL.revokeObjectURL(u); }); } });
        state.front = state.back = null;
        var size = opts.size || (c && !c.back && canView ? c.size : null) || 'standard';
        var look = resolveLook(opts.look || (c && !c.back && canView ? c.look : null) || prefs('look') || 'emboss-gold');
        state.look = look; root.setAttribute('data-look', look);
        var common = { size: size, look: look, px: pxW(), project: opts.project, back: opts.back, static: opts.static, art: opts.art };
        var bd = describe(null, { face: 'back', size: common.size, look: look, px: common.px, back: opts.back });
        state.back = buildFace(bd, common, false); flip.appendChild(state.back.node);
        if (canView && c) {
          var fd = describe(c, common);
          state.front = buildFace(fd, common, true); flip.insertBefore(state.front.node, state.back.node);
          root.setAttribute('aria-label', fd.name + '・' + fd.type.zh + (fd.skill ? '：' + fd.skill : ''));
        } else root.setAttribute('aria-label', '牌背（看不到牌面）');
        root.style.setProperty('--bgcard-ar', String(bd.size.w / bd.size.h));
        setFace(faceUp && !!state.front, true);
        apply();
      }
      function setFace(up, instant) {
        state.faceUp = up;
        root.setAttribute('data-face', up ? 'front' : 'back');
        flip.style.transform = up ? '' : 'rotateY(180deg)';
      }
      // 把現在的傾斜寫進畫面（只改這一張卡自己的 transform、透明度與 CSS 變數）
      function apply() {
        var t = state.tilt, red = reduced(), lx = red ? REST.x : t.x, ly = red ? REST.y : t.y;
        var mxp = (lx + 1) / 2, myp = (ly + 1) / 2, hyp = Math.min(1, Math.sqrt(lx * lx + ly * ly));
        if (!red && opts.tilt !== false) tiltEl.style.transform = 'rotateX(' + (-ly * 11).toFixed(2) + 'deg) rotateY(' + (lx * 13).toFixed(2) + 'deg)';
        else tiltEl.style.transform = '';
        root.style.setProperty('--mx', mxp.toFixed(4)); root.style.setProperty('--my', myp.toFixed(4)); root.style.setProperty('--hyp', hyp.toFixed(4));
        shadow.style.transform = 'translate(' + (-lx * 6).toFixed(1) + 'px,' + (10 - ly * 4).toFixed(1) + 'px)';
        [state.front, state.back].forEach(function (f) {
          if (!f) return; var L = f.layers;
          if (L.ex) { L.ex.style.opacity = (0.18 + 0.82 * Math.max(0, lx)).toFixed(3); L.exi.style.opacity = (0.18 + 0.82 * Math.max(0, -lx)).toFixed(3); L.ey.style.opacity = (0.18 + 0.82 * Math.max(0, ly)).toFixed(3); L.eyi.style.opacity = (0.18 + 0.82 * Math.max(0, -ly)).toFixed(3); }
          if (L.refract) L.refract.style.transform = 'translate(' + (-lx * 2.4).toFixed(2) + '%,' + (-ly * 2.4).toFixed(2) + '%) scale(1.035)';
        });
      }
      function loop() {
        state.raf = 0;
        if (state.parked || state.disposed) return;
        var t = state.tilt, g = state.target, k = state.dragging ? 0.32 : 0.12;
        t.x += (g.x - t.x) * k; t.y += (g.y - t.y) * k;
        var still = Math.abs(g.x - t.x) < 0.002 && Math.abs(g.y - t.y) < 0.002;
        if (still) { t.x = g.x; t.y = g.y; }
        apply();
        if (!still || state.dragging || state.gyro) state.raf = win.requestAnimationFrame(loop);
        else root.classList.remove('is-live');
      }
      function kick() { if (!state.raf && !state.parked && !state.disposed) { root.classList.add('is-live'); state.raf = win.requestAnimationFrame(loop); } }
      function setTilt(x, y) { state.target.x = Math.max(-1, Math.min(1, x)); state.target.y = Math.max(-1, Math.min(1, y)); if (reduced()) { state.tilt.x = state.target.x; state.tilt.y = state.target.y; apply(); } else kick(); }

      // 指標：在卡上拖曳（或滑鼠移過）→ 傾斜；放開回彈
      function pos(e) { var r = root.getBoundingClientRect(); return { x: ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1, y: ((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1 }; }
      function onDown(e) { if (opts.tilt === false) return; state.dragging = true; try { root.setPointerCapture(e.pointerId); } catch (x) { /* 略過 */ } var p = pos(e); setTilt(p.x, p.y); }
      function onMove(e) { if (opts.tilt === false) return; if (!state.dragging && e.pointerType !== 'mouse') return; var p = pos(e); state.hovered = true; setTilt(p.x, p.y); }
      function onUp() { state.dragging = false; if (!state.gyro) setTilt(REST.x, REST.y); }
      function onLeave(e) { if (e.pointerType === 'mouse' && !state.dragging && !state.gyro) setTilt(REST.x, REST.y); }
      root.addEventListener('pointerdown', onDown); root.addEventListener('pointermove', onMove);
      root.addEventListener('pointerup', onUp); root.addEventListener('pointercancel', onUp); root.addEventListener('pointerleave', onLeave);

      // 陀螺儀：只有使用者點按鈕時才呼叫（iOS 要在點擊裡要權限）
      var base = null;
      function onOrient(e) {
        if (e.beta == null || e.gamma == null) return;
        if (!base) base = { b: e.beta, g: e.gamma };
        setTilt((e.gamma - base.g) / 22, (e.beta - base.b) / 22);
      }
      function gyro(on) {
        if (on === false) { state.gyro = false; base = null; win.removeEventListener('deviceorientation', onOrient); setTilt(REST.x, REST.y); prefs('gyro', false); return Promise.resolve('off'); }
        var DOE = win.DeviceOrientationEvent;
        if (!DOE) return Promise.resolve('none');
        var ask = typeof DOE.requestPermission === 'function' ? DOE.requestPermission() : Promise.resolve('granted');
        return Promise.resolve(ask).then(function (r) {
          if (r !== 'granted') return 'denied';
          state.gyro = true; base = null; win.addEventListener('deviceorientation', onOrient); kick(); prefs('gyro', true); return 'on';
        }, function () { return 'denied'; });
      }

      function resize() { if (state.disposed) return; var want = pxW(), have = (state.back && state.back.d.size.w) || 0; if (Math.abs(want - have) > have * 0.25) build(card, state.faceUp); }
      try { ro = new win.ResizeObserver(function () { resize(); }); ro.observe(host); } catch (e) { ro = null; }

      // 第一次建立
      if (!canView) card = null;                      // 沒有權限：不在閉包裡留任何牌的資料
      build(card, canView && opts.faceUp !== false);                      // 沒有權限：不在閉包裡留任何牌的資料

      var ctl = {
        el: root,
        setTilt: function (x, y) { setTilt(x, y); },
        play: function (anim, o) { return play(ctl, anim, o || {}); },
        reveal: function (c) { if (!c || c.back) return Promise.resolve(false); canView = true; card = c; build(c, false); return play(ctl, 'flip', { to: 'front' }).then(function () { return true; }); },
        hide: function () { var p = state.front ? play(ctl, 'flip', { to: 'back' }) : Promise.resolve(); return p.then(function () { canView = false; card = null; build(null, false); }); },
        update: function (c) { if (!canView) return; card = c; build(c, state.faceUp); },
        setLook: function (look) { opts.look = look; build(card, state.faceUp); },
        setSize: function (size) { opts.size = size; build(card, state.faceUp); },
        gyro: gyro, faceUp: function () { return state.faceUp; }, hasFront: function () { return !!state.front; },
        ready: function () { return Promise.all([state.front ? state.front.ready : null, state.back ? state.back.ready : null]); },
        park: function () { state.parked = true; if (state.raf) { win.cancelAnimationFrame(state.raf); state.raf = 0; } root.classList.remove('is-live'); if (state.gyro) win.removeEventListener('deviceorientation', onOrient); },
        unpark: function () { state.parked = false; if (state.gyro) win.addEventListener('deviceorientation', onOrient); kick(); },
        dispose: function () {
          state.disposed = true; if (state.raf) win.cancelAnimationFrame(state.raf); win.removeEventListener('deviceorientation', onOrient); if (ro) ro.disconnect();
          [state.front, state.back].forEach(function (f) { if (f) f.urls.forEach(function (u) { if (/^blob:/.test(u)) URL.revokeObjectURL(u); }); });
          root.remove();
        },
        _state: state, _flip: flip, _setFace: setFace, _shadow: shadow
      };
      apply();
      return ctl;
    }

    // ═════════════════════════════════ 八種動畫 ═════════════════════════════════
    // 全部只動 transform／opacity（Web Animations）；減少動態時改成 160ms 淡入淡出。
    var EASE = 'cubic-bezier(.22,1,.36,1)', EASE_IN = 'cubic-bezier(.55,0,.75,.2)';
    function anim(node, frames, o) {
      if (!node || !node.animate) return Promise.resolve();
      try { var a = node.animate(frames, Object.assign({ duration: 400, easing: EASE, fill: 'none' }, o)); return a.finished.then(function () { }, function () { }); } catch (e) { return Promise.resolve(); }
    }
    function fade(node, toOpacity) { return anim(node, [{ opacity: toOpacity ? 0 : 1 }, { opacity: toOpacity ? 1 : 0 }], { duration: 160, easing: 'linear' }); }
    function burst(root, cls, ms) { var n = el('div', cls, root); setTimeout(function () { n.remove(); }, ms); return n; }
    function play(ctl, name, o) {
      var root = ctl.el, flip = ctl._flip, st = ctl._state, red = reduced() || o.reduced;
      if (st.disposed) return Promise.resolve();
      if (ANIMS.every(function (a) { return a.id !== name; })) return Promise.reject(new Error('沒有這種動畫：' + name));
      root.setAttribute('data-anim', name);
      var done = function () { root.removeAttribute('data-anim'); };
      if (name === 'flip') {
        var to = o.to || (st.faceUp ? 'back' : 'front'), canFront = !!st.front, land = to === 'front' && canFront;
        if (red) return fade(flip, false).then(function () { ctl._setFace(land); return fade(flip, true); }).then(done);
        var from = st.faceUp ? 0 : 180, end = land ? 360 : 180;
        if (!canFront && to === 'front') end = from + 360;                       // 沒有權限：轉一圈還是牌背
        if (end === from) end = from + 360;
        flip.style.transform = '';
        return anim(flip, [
          { transform: 'translateZ(0) rotateY(' + from + 'deg) scale(1)' },
          { transform: 'translateZ(60px) rotateY(' + (from + end) / 2 + 'deg) scale(1.08)', offset: 0.5 },
          { transform: 'translateZ(0) rotateY(' + end + 'deg) scale(1)' }
        ], { duration: 620, easing: 'cubic-bezier(.45,.05,.25,1)' }).then(function () { ctl._setFace(land); done(); });
      }
      if (red) {
        if (name === 'discard') return fade(root, false).then(function () { root.style.opacity = '0'; done(); });
        if (name === 'draw') ctl._setFace(o.faceUp !== false && !!st.front);
        root.style.opacity = ''; return fade(root, true).then(done);
      }
      if (name === 'draw') {
        root.style.opacity = '';
        var wantFront = o.faceUp !== false && !!st.front;
        ctl._setFace(false);
        var p1 = anim(root, [
          { transform: 'translate(' + (o.fromX || 30) + '%, 70%) rotate(-14deg) scale(.72)', opacity: 0 },
          { transform: 'translate(0, -6%) rotate(2deg) scale(1.02)', opacity: 1, offset: 0.6 },
          { transform: 'none', opacity: 1 }
        ], { duration: 640 });
        return p1.then(function () { return wantFront ? play(ctl, 'flip', { to: 'front' }) : null; }).then(done);
      }
      if (name === 'summon') {
        root.style.opacity = '';
        burst(root, 'bgcard-ring', 1100); burst(root, 'bgcard-rays', 1100);
        return anim(root, [
          { transform: 'translateY(18%) scale(.6)', opacity: 0 },
          { transform: 'translateY(-4%) scale(1.06)', opacity: 1, offset: 0.55 },
          { transform: 'none', opacity: 1 }
        ], { duration: 820 }).then(done);
      }
      if (name === 'upgrade') {
        burst(root, 'bgcard-sweep', 1000);
        var sp = burst(root, 'bgcard-chev', 1100); sp.innerHTML = '<i></i><i></i><i></i>';
        return anim(root, [{ transform: 'none' }, { transform: 'translateY(-5%) scale(1.07)', offset: 0.4 }, { transform: 'translateY(-2%) scale(1.03)', offset: 0.7 }, { transform: 'none' }], { duration: 900 }).then(done);
      }
      if (name === 'hover') {
        var off = o.off === true || (o.off == null && root.classList.contains('is-hover'));
        root.classList.toggle('is-hover', !off);
        return anim(root, off ? [{ transform: 'translateY(-7%) scale(1.04)' }, { transform: 'none' }] : [{ transform: 'none' }, { transform: 'translateY(-8.5%) scale(1.05)', offset: 0.6 }, { transform: 'translateY(-7%) scale(1.04)' }], { duration: off ? 300 : 520 }).then(done);
      }
      if (name === 'discard') {
        return anim(root, [{ transform: 'none', opacity: 1 }, { transform: 'translate(8%, -6%) rotate(-4deg)', opacity: 1, offset: 0.25 }, { transform: 'translate(70%, 40%) rotate(28deg) scale(.6)', opacity: 0 }], { duration: 560, easing: EASE_IN }).then(function () { root.style.opacity = '0'; done(); });
      }
      if (name === 'shuffle' || name === 'fan') {
        // 單張卡：用牌背的幽靈副本演出（洗牌＝左右切洗；展開＝扇形打開再收回）。副本只有牌背。
        var n = Math.max(3, Math.min(6, o.count || 5)), ghosts = [], bd = st.back.res.canvas;
        for (var i = 0; i < n; i++) { var g = el('div', 'bgcard-ghost', root); var gc = mk(bd.width, bd.height); gc.getContext('2d').drawImage(bd, 0, 0); gc.className = 'bgcard-canvas'; g.appendChild(gc); ghosts.push(g); }
        var jobs = ghosts.map(function (g, i) {
          var t = i - (n - 1) / 2;
          if (name === 'fan') return anim(g, [{ transform: 'none', opacity: 0 }, { transform: 'translate(' + t * 22 + '%, ' + Math.abs(t) * 4 + '%) rotate(' + t * 9 + 'deg)', opacity: 1, offset: 0.45 }, { transform: 'translate(' + t * 22 + '%, ' + Math.abs(t) * 4 + '%) rotate(' + t * 9 + 'deg)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 0 }], { duration: 1200, delay: i * 30 });
          var side = i % 2 ? 1 : -1;
          return anim(g, [{ transform: 'none', opacity: 1 }, { transform: 'translate(' + side * 46 + '%, ' + (i * 1.5) + '%) rotate(' + side * 6 + 'deg)', opacity: 1, offset: 0.3 }, { transform: 'translate(' + side * 8 + '%, -' + (i * 2) + '%) rotate(' + side * 2 + 'deg)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 0 }], { duration: 980, delay: i * 45 });
        });
        var main = name === 'shuffle' ? anim(root.querySelector('.bgcard-tilt'), [{ transform: 'none' }, { transform: 'translateX(-4%) rotate(-2deg)', offset: 0.3 }, { transform: 'translateX(4%) rotate(2deg)', offset: 0.6 }, { transform: 'none' }], { duration: 900 }) : Promise.resolve();
        return Promise.all(jobs.concat([main])).then(function () { ghosts.forEach(function (g) { g.remove(); }); done(); });
      }
      done();
      return Promise.resolve();
    }

    // ═════════════════════════════════ 扇形手牌（hand） ═════════════════════════════════
    function hand(host, cards, opts) {
      opts = opts || {};
      var root = el('div', 'bgcard-hand', host), items = [], sel = -1, disposed = false;
      root.setAttribute('role', 'listbox'); root.setAttribute('aria-label', opts.label || '手牌');
      function vis(c, i) { if (!c || c.back) return false; return typeof opts.canView === 'function' ? !!opts.canView(c, i) : opts.canView !== false; }
      function cardW() { var W = host.clientWidth || 340; return opts.cardWidth || Math.max(64, Math.min(132, W * (items.length > 6 ? 0.24 : 0.28))); }
      function geom(i, n) {
        var spread = Math.min(36, Math.max(0, n - 1) * 7.5), a = n > 1 ? -spread / 2 + i * spread / (n - 1) : 0, cw = cardW(), ch = cw * 1.4, R = cw * 3.4;
        // 旋轉之後卡的上角會往外多出 ch·sin(角度)：扣掉這段，整把牌才不會超出容器
        var rad = a * Math.PI / 180, W = host.clientWidth || 340, over = ch * 1.1 * Math.sin(spread / 2 * Math.PI / 180);
        var step = n > 1 ? Math.max(cw * 0.18, Math.min(cw * 0.62, (W - cw - over * 2 - 8) / (n - 1))) : 0;
        return { x: (i - (n - 1) / 2) * step, y: (1 - Math.cos(rad)) * R * 0.55, r: a };
      }
      function layout(animate) {
        var n = items.length, cw = cardW(), ch = cw * 1.4;
        root.style.setProperty('--bgcard-hw', cw + 'px');
        root.style.height = (ch + cw * 0.5) + 'px';
        items.forEach(function (it, i) {
          var g = geom(i, n), lift = i === sel ? -cw * 0.32 : 0;
          it.g = g;
          it.node.style.zIndex = String(i === sel ? 99 : i + 1);
          it.node.style.transform = 'translateX(-50%) translate(' + g.x.toFixed(1) + 'px,' + (g.y + lift).toFixed(1) + 'px) rotate(' + (i === sel ? g.r * 0.4 : g.r).toFixed(2) + 'deg)';
          it.node.setAttribute('aria-selected', i === sel ? 'true' : 'false');
        });
      }
      function make(c, i) {
        var can = vis(c, i), node = el('button', 'bgcard-slot');
        node.type = 'button'; node.setAttribute('role', 'option');
        var d = describe(can ? c : null, { face: can ? 'front' : 'back', size: 'standard', look: opts.look || (can && c.look) || 'emboss-gold', px: Math.round(cardW() * Math.min(2, win.devicePixelRatio || 1)), project: opts.project, back: opts.back });
        var face = can ? paintFront(d, {}).canvas : paintBack(d, {}).canvas;
        face.className = 'bgcard-canvas'; face.setAttribute('aria-hidden', 'true');
        var inner = el('span', 'bgcard-slot-in', node); inner.appendChild(face); el('span', 'bgcard-slot-sheen', inner);
        node.setAttribute('data-look', d.look);
        node.setAttribute('aria-label', can ? d.name + '・' + d.type.zh : '一張蓋著的牌');
        var it = { node: node, can: can };
        if (can) it.card = c;               // 看不到的牌：不留任何牌的資料
        node.addEventListener('click', function () { var idx = items.indexOf(it), next = sel === idx ? -1 : idx; select(next); if (typeof opts.onPick === 'function') opts.onPick(next, next >= 0 && it.can ? it.card : null); });
        return it;
      }
      function set(list) {
        items.forEach(function (it) { it.node.remove(); });
        items = []; sel = -1;
        (list || []).forEach(function (c, i) { var it = make(c, i); items.push(it); root.appendChild(it.node); });
        layout();
      }
      function select(i) { sel = i >= 0 && i < items.length ? i : -1; if (!reduced()) items.forEach(function (it) { it.node.classList.add('is-moving'); }); layout(); setTimeout(function () { items.forEach(function (it) { it.node.classList.remove('is-moving'); }); }, 360); }
      function base(it) { return 'translateX(-50%) translate(' + it.g.x.toFixed(1) + 'px,' + it.g.y.toFixed(1) + 'px) rotate(' + it.g.r.toFixed(2) + 'deg)'; }
      function playH(name, idx) {
        if (disposed) return Promise.resolve();
        var red = reduced(), n = items.length, target = idx == null ? null : items[idx];
        if (red) return Promise.all((target ? [target] : items).map(function (it) { return fade(it.node, name !== 'discard'); })).then(function () { if (name === 'discard' && target) { target.node.remove(); items.splice(idx, 1); layout(); } });
        if (name === 'fan') return Promise.all(items.map(function (it, i) { return anim(it.node, [{ transform: 'translateX(-50%) translate(0px,' + (it.g.y + 30).toFixed(1) + 'px) rotate(0deg)' }, { transform: base(it) }], { duration: 560, delay: i * 35 }); }));
        if (name === 'shuffle') return Promise.all(items.map(function (it, i) {
          var side = i % 2 ? 1 : -1, mid = 'translateX(-50%) translate(' + side * 46 + 'px, 8px) rotate(' + side * 5 + 'deg)';
          return anim(it.node, [{ transform: base(it) }, { transform: 'translateX(-50%) translate(0px, 6px) rotate(0deg)', offset: 0.25 }, { transform: mid, offset: 0.5 }, { transform: 'translateX(-50%) translate(0px, 4px) rotate(0deg)', offset: 0.75 }, { transform: base(it) }], { duration: 1100, delay: i * 22 });
        }));
        if (name === 'draw') { var it2 = target || items[n - 1]; if (!it2) return Promise.resolve(); return anim(it2.node, [{ transform: 'translateX(-50%) translate(120px,-160px) rotate(24deg)', opacity: 0 }, { transform: base(it2), opacity: 1 }], { duration: 620 }); }
        if (name === 'discard') { if (!target) return Promise.resolve(); return anim(target.node, [{ transform: base(target), opacity: 1 }, { transform: 'translateX(-50%) translate(' + (target.g.x + 60) + 'px,-200px) rotate(30deg) scale(.7)', opacity: 0 }], { duration: 520, easing: EASE_IN, fill: 'forwards' }).then(function () { target.node.remove(); items.splice(items.indexOf(target), 1); sel = -1; layout(); }); }
        if (name === 'hover') { if (!target) return Promise.resolve(); select(idx); return new Promise(function (r) { setTimeout(r, 360); }); }
        if (name === 'summon' || name === 'upgrade' || name === 'flip') { if (!target) return Promise.resolve(); return anim(target.node, [{ transform: base(target) }, { transform: base(target) + ' translateY(-18%) scale(1.08)', offset: 0.5 }, { transform: base(target) }], { duration: 700 }); }
        return Promise.resolve();
      }
      var ro = null; try { ro = new win.ResizeObserver(function () { layout(); }); ro.observe(host); } catch (e) { ro = null; }
      set(cards);
      return {
        el: root, set: set, play: playH, select: select, selected: function () { return sel; }, count: function () { return items.length; },
        dispose: function () { disposed = true; if (ro) ro.disconnect(); root.remove(); }
      };
    }
    API.mount = mount;
    API.hand = hand;
    API.reduced = reduced;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
