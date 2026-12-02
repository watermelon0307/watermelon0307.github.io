/* 餘溫・桌遊俱樂部 — 規則圖專案的通用牌桌 BGTable（os/bg-table.js）
 * 一般 <script>（碰 DOM 只在 mount 時）；檔尾 module.exports 給 Node 測純邏輯。3D 用 import() 延遲載入 w3d.js、bg-board3d.js、w3d-tabletop.js。
 * 要先載入：bg-engine、bg-registry、bg-ai-core、bg-ui、bg-cards、bg-nodes／bg-validate／bg-rules／bg-ai、模板（bg-templates/*.js）、bg-play。配 bg.css＋bg-play.css＋bg-table.css。
 *
 *   BGTable.mount(container, port, ctx) → Promise<ctl>   ARCH g.2 的 mountTable：任何 source:'project' 的遊戲都用這一個（不寫死哪一款）
 *   BGTable.attachProject(gameId) → bool                  把牌桌接到一款已登錄的規則圖專案（工坊試玩用）；之後目錄自動變「可遊玩」
 *   BGTable.logic                                         純邏輯（Node 測試用）：e4、plan、hud、lines、keyEvents、boostTiles…
 *   載入時自動 attachProject('rose-nocturne')（模板還沒登錄就等 BG 的 games:change）。
 *
 * 資料流（ARCH e.1）：只拿 port。port.on 收到的事件排進佇列、一件一件演（骰子→走路→買地→落成…）；佇列空下來時用 port.observe() 校正畫面，
 *   再把 port.legal() 變成按鈕／可點的地塊／可打的手牌。按下去送 port.act，收到引擎結果（事件回來）才改畫面；被拒絕就說原因。
 * AI 節奏：接上牌桌的遊戲另外向 BGAI.policy 登錄一層「等動畫演完再想」（包住 source:project 的策略），所以 AI 的回合是 思考→擲骰→走→決定。
 *   等待只影響時間，不碰任何亂數：AI 選什麼仍然只由策略與 match.rng.bot 決定。
 * 隱藏資訊：自己的手牌來自 observe().private；別人只有 public.seats[id].hand（張數），畫成牌背。DOM 屬性裡不放任何牌的實例 id。
 */
(function (root) {
  'use strict';
  var doc = root && root.document;
  var SCRIPT = doc && doc.currentScript ? doc.currentScript.src : '';
  var own = Object.prototype.hasOwnProperty;
  function has(o, k) { return !!o && typeof o === 'object' && own.call(o, k); }
  function col(c, d) { return typeof c === 'string' && /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c) ? c : d; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(n) { n = Math.round(+n || 0); var s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); return (n < 0 ? '−' : '') + s; }
  function signed(n) { return (n > 0 ? '+' : '') + num(n); }

  // ═══════════════════════════════ 純邏輯（Node 可測） ═══════════════════════════════
  var ZH = {
    TYPE: { START: '起點', LAND: '地產', SHOP: '商店', EVENT: '事件', CHEST: '寶箱', STATION: '車站', REST: '休息區', PORTAL: '傳送門', BANK: '銀行', AUCTION: '拍賣場', QUEST: '任務區', MINIGAME: '迷你遊戲', HIDDEN: '隱藏區', FINISH: '終點', CUSTOM: '自訂地塊' },
    WEATHER: { clear: '晴', rain: '雨', snow: '雪', fog: '霧' },
    TIME: { day: '白天', dusk: '黃昏', night: '夜晚' },
    SEASON: { spring: '春', summer: '夏', autumn: '秋', winter: '冬' },
    BLD: { theatre: '劇院', antique: '古董店', manor: '莊園', gallery: '美術館', teahouse: '茶屋', clocktower: '鐘樓', workshop: '工坊', greenhouse: '花房', bookshop: '書店', inn: '旅店', station: '車站', bank: '銀行' },
    STAGE: [[0, '空地'], [1, '小屋'], [3, '店面'], [5, '兩層'], [7, '繁榮'], [9, '地標'], [10, '頂級']]
  };
  var CODE_ZH = {
    STALE_STATE: '局面剛變了，再看一次。', WRONG_TURN: '還沒輪到你。', ILLEGAL_ACTION: '這一步不合規則。', UNAUTHORIZED: '你的席位現在交給 AI 託管中。',
    MATCH_ENDED: '這局已經結束了。', INVALID_PAYLOAD: '這一步的內容不對。', BUDGET_EXCEEDED: '這局的步數到上限了。'
  };
  function stageLabel(level) { var out = '空地'; ZH.STAGE.forEach(function (s) { if (level >= s[0]) out = s[1]; }); return out; }
  function bldName(asset) { var k = String(asset || '').split(':')[1] || ''; return ZH.BLD[k] || '建築'; }
  function envOf(env) { env = env || {}; return { time: env.time || 'day', weather: env.weather || 'clear', season: env.season || 'spring', festival: env.festival || null }; }

  /** ARCH e.4：一個引擎事件 → 渲染器呼叫（純資料）。牌桌照這張表呼叫 BGBoard3D；測試照表比對。
   *  m：BGBoard3D 的方法名；'dice'＝牌桌自己的 3D 骰子（演出引擎的點數）；'mod'／'unmod'＝換算成 setTile 的 flags.boost（商業光帶）；'fx'＝選用的視覺節點 */
  function e4(e) {
    var p = (e && e.payload) || {};
    switch (e && e.type) {
      case 'TILE_OWNER_CHANGED': return [{ m: 'setTile', a: [p.tileId, { owner: p.owner || null }] }];
      case 'TILE_BUILT': return [{ m: 'setTile', a: [p.tileId, { built: true, asset: p.asset }] }, { m: 'playUpgrade', a: [p.tileId, p.level] }];
      case 'TILE_LEVEL_CHANGED': {
        var to = +p.to || 0;
        if (+p.from >= 0 && to > +p.from) return [{ m: 'playUpgrade', a: [p.tileId, to] }];
        var patch = { level: to }; if (to <= 0) patch.built = false;
        return [{ m: 'setTile', a: [p.tileId, patch], o: { animate: false } }];
      }
      case 'TILE_REVEALED': return [{ m: 'setTile', a: [p.tileId, { hidden: false }] }];
      case 'ENV_CHANGED': return [{ m: 'setEnv', a: [envOf(p.env)] }];
      case 'PIECE_MOVED': return [{ m: 'movePiece', a: [p.pieceId, (p.path || []).slice(), { via: p.via === 'teleport' ? 'teleport' : 'walk' }] }];
      case 'PIECE_SPAWNED': return [{ m: 'addPiece', a: [p.pieceId, { assetRef: p.assetRef, tileId: p.tileId, owner: p.owner || null }] }];
      case 'PIECE_REMOVED': return [{ m: 'removePiece', a: [p.pieceId] }];
      case 'DICE_ROLLED': return [{ m: 'dice', a: [(p.dice || []).map(function (d) { return +d.value; })] }];
      case 'MOD_ADDED': return [{ m: 'mod', a: [p] }];
      case 'MOD_REMOVED': return [{ m: 'unmod', a: [p.id] }];
      case 'FX': return [{ m: 'fx', a: [p] }];
    }
    return [];
  }

  /** 正向的收入／租金加成（商業卡、夜市）→ 哪些格子要亮金色光帶。全城的天氣修正（scope:global）不算 */
  function isBoost(m) {
    if (!m || (m.stat !== 'income' && m.stat !== 'rent') || m.scope === 'global') return false;
    return (m.op === 'mul' && +m.value > 1000) || (m.op === 'add' && +m.value > 0);
  }
  function boostTiles(m, tiles) {
    if (!isBoost(m)) return [];
    return (tiles || []).filter(function (t) {
      return (m.scope === 'tile' && t.tileId === m.of) || (m.scope === 'tileType' && t.type === m.of) || (m.scope === 'district' && t.districtId === m.of);
    }).map(function (t) { return t.tileId; });
  }
  function boostSet(mods, tiles) { var s = {}; (mods || []).forEach(function (m) { boostTiles(m, tiles).forEach(function (id) { s[id] = true; }); }); return s; }

  /** 觀測裡的一格 → BGBoard3D 的外觀狀態 */
  function tileLook(t, def) {
    t = t || {};
    var o = { owner: t.owner || null, level: +t.level || 0, built: !!t.built, hidden: t.revealed === false };
    var a = t.asset || (t.built ? (t.plan || (def && def.building)) : null);
    if (a) o.asset = a;
    return o;
  }

  /** 合法行動 → 畫面上的選擇。全部來自 port.legal()：按鈕、可點的地塊、可打的手牌（以手牌實例對應）、需要輸入的。
   *  回傳 { kind:'idle'|'turn'|'choice'|'target', prompt, buttons:[{ i, label, tone, cost, hint }], tiles:{ tileId: i }, cards:{ k: [i…] }, inputs:[i…] } */
  function plan(actions, obs, me) {
    var out = { kind: 'idle', prompt: '', buttons: [], tiles: {}, cards: {}, inputs: [], count: 0 };
    actions = actions || [];
    if (!actions.length || !me) return out;
    var choice = obs && obs.private && obs.private.choice;
    actions.forEach(function (a, i) {
      var t = a.target;
      if (a.input) { out.inputs.push(i); return; }
      if (a.type === 'PLAY_CARD' || (t && t.kind === 'card')) { var k = t && t.id != null ? String(t.id) : '?'; (out.cards[k] = out.cards[k] || []).push(i); return; }
      if (t && t.kind === 'tile') { out.tiles[t.id] = i; return; }
      var tone = a.type === 'ROLL_DICE' ? 'primary' : a.type === 'END_TURN' ? 'ghost' : (a.legalActionId === 'yes' ? 'primary' : (a.legalActionId === 'no' || a.legalActionId === 'pick_none') ? 'ghost' : 'plain');
      out.buttons.push({ i: i, label: String(a.label || a.type || ''), tone: tone, type: a.type, cost: a.cost || null, hint: a.hint || null, isDefault: !!a.isDefault });
    });
    var rank = { primary: 0, plain: 1, ghost: 2 };
    out.buttons.sort(function (x, y) { return rank[x.tone] - rank[y.tone] || x.i - y.i; });
    out.count = actions.length;
    var nTiles = Object.keys(out.tiles).length;
    out.kind = nTiles ? 'target' : choice ? 'choice' : 'turn';
    out.prompt = choice ? String(choice.prompt || '') : '';
    return out;
  }

  /** HUD 要畫的東西（只用公開觀測＋自己的私人部分） */
  function hud(obs, project) {
    obs = obs || {}; project = project || {};
    var pub = obs.public || {}, seatsPub = pub.seats || {};
    var order = (pub.order && pub.order.length ? pub.order : (obs.seats || []).map(function (s) { return s.seatId; }));
    var decl = (project.seats && project.seats.list) || [];
    var cur = (project.manifest && project.manifest.currency) || ((project.resources || [])[0] || {}).id || null;
    var curDecl = (project.resources || []).filter(function (r) { return r.id === cur; })[0] || null;
    var names = {}; (obs.seats || []).forEach(function (s) { names[s.seatId] = s.name; });
    var seats = order.map(function (sid, i) {
      var s = seatsPub[sid] || {};
      return {
        id: sid, name: names[sid] || s.name || sid, color: col(decl[i] && decl[i].color, ['#C96A5A', '#C9AE7C', '#8FA487', '#6E7FA8'][i % 4]),
        coin: s.res && cur && s.res[cur] != null ? +s.res[cur] : null, worth: s.worth != null ? +s.worth : null, hand: +s.hand || 0,
        out: !!s.out, turn: (obs.current || []).indexOf(sid) >= 0 && !obs.over, piece: s.piece || null, pos: s.pos || null,
        props: Object.keys(pub.tiles || {}).filter(function (id) { return pub.tiles[id].owner === sid; }).length
      };
    });
    return {
      seats: seats, round: pub.round || 0, maxRounds: pub.maxRounds || 0, env: envOf(pub.env), goal: pub.vars && typeof pub.vars.goal === 'number' ? pub.vars.goal : null,
      currency: curDecl ? curDecl.name : '金幣', currencyId: cur, mods: (pub.mods || []).slice(), over: !!obs.over, turn: pub.turn || null,
      deck: pub.zones && pub.zones.deck && pub.zones.deck.count != null ? pub.zones.deck.count : null
    };
  }

  /** 一批事件 → 繁體中文紀錄（一句一行）。回傳 [{ at:事件索引, text, w:重要度, kind }]。付款與收款、付款與買地會合成一句。 */
  function lines(events, N) {
    N = N || {};
    var seat = N.seat || function (id) { return id || '有人'; }, tile = N.tile || function (id) { return id; }, cur = N.currency || '金幣';
    var out = [], skip = {};
    events = events || [];
    function push(at, text, w, kind) { if (text) out.push({ at: at, text: text, w: w || 0, kind: kind || '' }); }
    events.forEach(function (e, i) {
      if (skip[i]) return;
      var p = e.payload || {}, nx = events[i + 1], np = nx && nx.payload || {};
      switch (e.type) {
        case 'DICE_ROLLED': { var v = (p.dice || []).map(function (d) { return d.value; }); push(i, seat(p.seatId) + ' 擲出 ' + v.join('＋') + '＝' + p.sum + (p.doubles ? '（一對！）' : ''), 1, 'dice'); break; }
        case 'PIECE_MOVED': {
          var who = seat(p.seatId);
          if (p.via === 'teleport') push(i, who + ' 一眨眼來到「' + tile(p.to) + '」', 40, 'move');
          else push(i, who + ' 走到「' + tile(p.to) + '」', 1, 'move');
          break;
        }
        case 'RES_CHANGED': {
          if (e.vis && e.vis !== 'public') break;
          if (p.why === 'pay' && nx && nx.type === 'RES_CHANGED' && np.why === 'receive' && np.res === p.res) {
            skip[i + 1] = true; var amt = -p.delta;
            push(i, seat(p.seatId) + ' 付給 ' + seat(np.seatId) + ' ' + num(amt) + ' ' + cur, amt, 'rent');
            break;
          }
          if ((p.why === 'pay' || p.why === 'cost') && nx && nx.type === 'TILE_OWNER_CHANGED' && np.owner === p.seatId) {
            skip[i + 1] = true; push(i, seat(p.seatId) + ' 花 ' + num(-p.delta) + ' 買下「' + tile(np.tileId) + '」', 120 + (-p.delta) / 4, 'buy');
            break;
          }
          if (p.delta > 0) push(i, seat(p.seatId) + ' 得到 ' + num(p.delta) + ' ' + cur, p.delta >= 150 ? 30 : 2, 'gain');
          else if (p.delta < 0) push(i, seat(p.seatId) + ' 付出 ' + num(-p.delta) + ' ' + cur, -p.delta >= 150 ? 30 : 2, 'pay');
          break;
        }
        case 'TILE_OWNER_CHANGED': push(i, p.owner ? seat(p.owner) + ' 拿下「' + tile(p.tileId) + '」' : '「' + tile(p.tileId) + '」變回無主空地', p.owner ? 100 : 60, 'own'); break;
        case 'TILE_BUILT': push(i, '「' + tile(p.tileId) + '」蓋起了' + bldName(p.asset) + '（Lv.' + p.level + '・' + stageLabel(p.level) + '）', 200 + p.level * 30, 'build'); break;
        case 'TILE_LEVEL_CHANGED': if (+p.to > +p.from && +p.from >= 0) push(i, '「' + tile(p.tileId) + '」升到 Lv.' + p.to + '・' + stageLabel(p.to), 150 + p.to * 30 + (p.to >= 9 ? 300 : 0), 'build'); break;
        case 'ENV_CHANGED': {
          var t = p.key === 'weather' ? ({ snow: '下雪了，整座城安靜下來', rain: '下起雨來', fog: '起霧了', clear: '天氣放晴' })[p.value]
            : p.key === 'time' ? ({ night: '入夜了，窗一扇一扇亮起來', dusk: '黃昏了', day: '天亮了' })[p.value]
            : p.key === 'season' ? '季節換成' + (ZH.SEASON[p.value] || p.value)
            : p.key === 'festival' ? (p.value ? '節慶開始了' : '節慶結束了') : null;
          push(i, t, p.value === 'snow' || p.value === 'night' ? 220 : 40, 'env');
          break;
        }
        case 'CARD_PLAYED': push(i, seat(p.seatId) + ' 打出「' + (p.name || '一張牌') + '」', 90, 'card'); break;
        case 'CARD_DRAWN': if (p.zone === 'hand' || !p.zone) push(i, seat(p.seatId) + ' 抽了 ' + (p.n || 1) + ' 張牌', 3, 'draw'); break;
        case 'SEAT_OUT': push(i, seat(p.seatId) + ' 離開了牌局', 900, 'out'); break;
        case 'MOD_ADDED': {
          var what = p.stat === 'income' ? '商店收入' : p.stat === 'rent' ? '租金' : p.stat;
          var how = p.op === 'mul' ? '×' + (Math.round(p.value / 10) / 100) : (p.value > 0 ? '+' : '') + p.value;
          var span = p.until === 'rounds' && p.n ? '（' + p.n + ' 輪）' : p.until === 'permanent' ? '（永久）' : '';
          var scope = p.scope === 'tile' ? '「' + tile(p.of) + '」的' : p.scope === 'tileType' ? '' : '';
          push(i, scope + what + ' ' + how + span, isBoost(p) ? 80 : 20, 'mod');
          break;
        }
        case 'ROUND_STARTED': push(i, '— 第 ' + p.round + ' 輪 —', 0, 'round'); break;
        case 'LOG': push(i, String(p.text || '').slice(0, 80), 10, 'log'); break;
        case 'MATCH_COMPLETED': push(i, '對局結束', 0, 'end'); break;
      }
    });
    return out;
  }
  /** 結果畫面的「關鍵事件」：挑重要度最高的幾件，再照時間排 */
  function keyEvents(log, n) {
    var list = (log || []).map(function (x, i) { return { i: i, text: x.text, w: x.w || 0 }; }).filter(function (x) { return x.w >= 60; });
    list.sort(function (a, b) { return b.w - a.w || a.i - b.i; });
    return list.slice(0, n || 4).sort(function (a, b) { return a.i - b.i; }).map(function (x) { return x.text; });
  }
  /** 名次：先照結果的勝者，再照總資產 */
  function ranking(model, result) {
    var win = (result && result.winners) || [], sc = (result && result.scores) || {};
    return model.seats.slice().sort(function (a, b) {
      var wa = win.indexOf(a.id) >= 0 ? 1 : 0, wb = win.indexOf(b.id) >= 0 ? 1 : 0;
      if (wa !== wb) return wb - wa;
      var sa = sc[a.id] != null ? sc[a.id] : a.worth, sb = sc[b.id] != null ? sc[b.id] : b.worth;
      return (sb || 0) - (sa || 0);
    }).map(function (s, i) { return { rank: i + 1, id: s.id, name: s.name, color: s.color, worth: sc[s.id] != null ? sc[s.id] : s.worth, coin: s.coin, props: s.props, win: win.indexOf(s.id) >= 0 }; });
  }
  /** 拒絕原因 → 中文 */
  function reason(code) { return CODE_ZH[code] || '這一步沒有被接受。'; }
  /** 為什麼這張手牌現在打不出去（只用自己看得到的東西） */
  function cardBlock(def, p, model, me) {
    if (!def) return '這張牌現在不能打。';
    var anyPlay = Object.keys(p.cards || {}).length > 0;
    if (p.kind === 'choice' || p.kind === 'target') return '先完成眼前的選擇。';
    if (!anyPlay) return '現在不能出牌：每回合最多一張，或還不是出牌的時機。';
    var meS = (model.seats || []).filter(function (s) { return s.id === me; })[0], cost = 0;
    (def.cost || []).forEach(function (c) { if (c.res === model.currencyId) cost += +c.amount || 0; });
    if (meS && cost > (meS.coin || 0)) return '金幣不夠：要 ' + num(cost) + '，你有 ' + num(meS.coin) + '。';
    var tk = def.target && def.target.kind;
    if (def.type === 'building') return '現在沒有可以蓋的空地：要先買下一塊地產。';
    if (def.type === 'upgrade') return '你還沒有可以升級的建築。';
    if (def.type === 'commerce' && tk === 'tile') return '你還沒有可以贊助的商店。';
    return '這張牌現在沒有可以作用的目標。';
  }

  var logic = { e4: e4, isBoost: isBoost, boostTiles: boostTiles, boostSet: boostSet, tileLook: tileLook, plan: plan, hud: hud, lines: lines, keyEvents: keyEvents, ranking: ranking, reason: reason, cardBlock: cardBlock, stageLabel: stageLabel, bldName: bldName, envOf: envOf, num: num, ZH: ZH, CODE_ZH: CODE_ZH };

  // ═══════════════════════════════ 瀏覽器 ═══════════════════════════════
  if (!doc) {
    if (typeof module !== 'undefined' && module.exports) module.exports = { logic: logic };
    return;
  }

  var tables = {};          // matchId → 牌桌（給 AI 節奏用）
  var attached = {};        // gameId → true
  function url(f) { try { return new URL(f, SCRIPT || root.location.href).href; } catch (e) { return f; } }
  var mods = null;
  function load() {
    if (mods) return mods;
    mods = Promise.all([import(url('w3d.js')), import(url('bg-board3d.js')), import(url('w3d-tabletop.js'))]).then(function (m) { return { W3D: m[0].default, B3D: m[1].default, TT: m[2].default }; });
    mods.catch(function () { mods = null; });
    return mods;
  }
  function prefGet(k, d) { try { var v = root.localStorage.getItem('warmth.boardgame.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function prefSet(k, v) { try { root.localStorage.setItem('warmth.boardgame.' + k, JSON.stringify(v)); } catch (e) { /* 私密模式 */ } }
  function icon(n) { return root.BGUI ? root.BGUI.icon(n) : ''; }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, Math.max(0, ms)); }); }
  function capped(p, ms) { return Promise.race([Promise.resolve(p).catch(function () {}), sleep(ms)]); }
  function div(cls, parent, html) { var d = doc.createElement('div'); d.className = cls; if (html != null) d.innerHTML = html; if (parent) parent.appendChild(d); return d; }

  function mount(container, port, ctx) {
    ctx = ctx || {};
    var BG = root.BG, entry = BG && BG.games.get(port.manifest && port.manifest.id);
    var project = entry && entry.extra && entry.extra.project;
    if (!project || !project.boards || !project.boards[0]) return Promise.reject(new Error('這款遊戲沒有棋盤資料，牌桌開不起來'));
    var el = div('bgt-root', container, '<div class="bgt-3d" aria-label="3D 棋盤"></div><p class="bgt-loading" role="status">正在擺棋盤…</p>');
    return load().then(function (M) { return build(container, el, port, ctx, project, M); }, function (e) { el.remove(); throw e; });
  }

  function build(container, el, port, ctx, project, M) {
    var W3D = M.W3D, T = W3D.T, B3D = M.B3D, TT = M.TT;
    var me = port.seatId || null, boardDef = project.boards[0], tileDefs = boardDef.tiles || [];
    var byTile = {}; tileDefs.forEach(function (t) { byTile[t.tileId] = t; });
    var districts = {}; (boardDef.districts || []).forEach(function (d) { districts[d.id] = d; });
    var cardDefs = {}; (project.cards || []).forEach(function (c) { cardDefs[c.id] = c; });
    var speed = 1, disposed = false, parked = false, flat = !!ctx.view2d, follow = prefGet('table.follow', true) !== false;
    var reduced = function () { return !!(ctx.reduced || W3D.reduced); };
    /** 2D、停放時的「瞬間到位」：暫時把 W3D.reduced 打開，BGBoard3D 的動畫就直接到終點（同步做完），再還原 */
    function quick(fn) {
      var prev = W3D.reduced, mq = false; try { mq = !!root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { mq = false; }
      W3D.reduced = true;
      try { return fn(); } finally { W3D.reduced = prev === mq ? null : prev; }
    }
    var obs = port.observe(), model = hud(obs, project);
    var colors = {}; model.seats.forEach(function (s) { colors[s.id] = s.color; });
    var names = {}; model.seats.forEach(function (s) { names[s.id] = s.name; });
    var N = { seat: function (id) { return names[id] || id || '有人'; }, tile: function (id) { return (byTile[id] && byTile[id].name) || id; }, currency: model.currency };
    var bhost = el.querySelector('.bgt-3d'), loadingEl = el.querySelector('.bgt-loading');
    var bgpRoot = container.closest ? container.closest('.bgp-root') : null;
    var ins = function () { var i = ctx.insets || {}; return { top: i.top || 118, bottom: i.bottom || 128 }; };

    // 世界座標：BGBoard3D 把格座標減掉中心點（同一個算法）
    var cx = 0, cz = 0; tileDefs.forEach(function (t) { cx += +t.position.x || 0; cz += +t.position.z || 0; }); cx /= tileDefs.length || 1; cz /= tileDefs.length || 1;
    function world(id) { var t = byTile[id]; return t ? new T.Vector3((+t.position.x || 0) - cx, 0, (+t.position.z || 0) - cz) : new T.Vector3(); }

    var tilesInit = {}; tileDefs.forEach(function (t) { tilesInit[t.tileId] = tileLook((obs.public.tiles || {})[t.tileId], t); });
    var boost = boostSet(obs.public.mods, tileDefs);
    Object.keys(boost).forEach(function (id) { tilesInit[id].flags = { boost: true }; });

    return B3D.mount(bhost, { board: boardDef, tiles: tilesInit, env: envOf(obs.public.env), owners: colors, camera: 'iso' }).then(function (b) {
      if (disposed) { b.dispose(); return {}; }
      loadingEl.remove();
      var stage = b.stage;
      var shown = {}; Object.keys(tilesInit).forEach(function (id) { shown[id] = JSON.parse(JSON.stringify(tilesInit[id])); });
      var modTiles = {};

      // ── 棋子 ──
      var pieceAt = {};
      Object.keys(obs.public.pieces || {}).sort().forEach(function (pid) { var pc = obs.public.pieces[pid]; pieceAt[pid] = pc.tile; b.addPiece(pid, { assetRef: pc.asset || 'pawn:cat', color: colors[pc.owner], tileId: pc.tile }); });
      function pieceOf(sid) { var s = obs.public.seats && obs.public.seats[sid]; return s && s.piece; }

      // ── 鏡頭：避開上下的 HUD；自動跟著輪到的人；手動拖過就先不搶鏡頭 ──
      var userCamUntil = 0;
      var shiftNow = null;
      function wantShift() { var I = ins(), dh = dock && !dock.hidden ? dock.offsetHeight : 0; return (I.top - (I.bottom + Math.max(me ? 92 : 0, dh))) / 2; }
      function offset() {
        var w = bhost.clientWidth || 390, h = bhost.clientHeight || 760, k = w / h < 0.62 ? 1.32 : 1.08;
        if (shiftNow == null) shiftNow = wantShift();
        var shift = shiftNow;
        // 視窗比鏡頭的全畫面大 k 倍＝稍微拉遠（直式手機上 45 度的方形棋盤左右才不會被切）；再往上挪，讓棋盤落在上下 HUD 中間
        var fw = w / k, fh = h / k;
        stage.camera.setViewOffset(fw, fh, -(w - fw) / 2, -(h - fh) / 2 - shift, w, h); stage.camera.updateProjectionMatrix();
      }
      stage.on('resize', offset); offset();
      // 操作區打開／收起時，棋盤的中心跟著慢慢挪（不跳）
      var offShift = stage.add(function (dt) { var t = wantShift(); if (Math.abs(t - shiftNow) < 0.5) return; shiftNow += (t - shiftNow) * Math.min(1, dt * 6); offset(); });
      stage.on('down', function () { userCamUntil = Date.now() + 9000; });
      function cam(fn) { if (!follow || flat || parked || Date.now() < userCamUntil) return Promise.resolve(); return capped(fn(), 2400); }
      function focus(id, ms, dist) { return cam(function () { return b.focusTile(id, { dist: dist || 8.2, ms: ms == null ? 800 / speed : ms }); }); }

      // ── 3D 骰子：點數由引擎給，這裡只演出來 ──
      var diceG = new T.Group(); diceG.name = 'bgt-dice'; b.root.add(diceG);
      var dice = [];
      function die(i) { while (dice.length <= i) { var m = W3D.dice.mesh({ size: 0.19, color: '#F3ECDD', pip: '#2A241B', accent: '#A33B5C' }); m.visible = false; diceG.add(m); dice.push(m); } return dice[i]; }
      var diceShown = false;
      function rollDice(values, sid, tag) {
        var pid = pieceOf(sid), tid = (pid && pieceAt[pid]) || ((obs.public.seats || {})[sid] || {}).pos, base = world(tid);
        var inward = base.clone().multiplyScalar(-1).setY(0); if (inward.lengthSq() < 1e-6) inward.set(0, 0, -1); inward.normalize();
        var side = new T.Vector3(-inward.z, 0, inward.x), land = base.clone().addScaledVector(inward, 1.05);
        var rng = port.fx('dice|' + tag), Y = -0.04 + 0.095;
        var dur = (reduced() || flat || parked) ? 0 : 1150 / speed;
        if (tid) focus(tid, 600 / speed);
        var jobs = values.map(function (v, i) {
          var d = die(i); d.visible = true; d.scale.setScalar(1);
          var end = land.clone().addScaledVector(side, (i - (values.length - 1) / 2) * 0.3 + (rng() - 0.5) * 0.06).addScaledVector(inward, (rng() - 0.5) * 0.12); end.y = Y;
          var start = end.clone().addScaledVector(inward, -0.9).addScaledVector(side, (rng() - 0.5) * 0.6); start.y = 1.25 + rng() * 0.2;
          var qF = W3D.dice.orient(v, rng() * Math.PI * 2);
          if (!dur) { d.position.copy(end); d.quaternion.copy(qF); return Promise.resolve(); }
          var axis = new T.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(), turns = (2.2 + rng() * 1.4) * Math.PI * 2, q = new T.Quaternion(), st = { k: 0 };
          d.position.copy(start);
          return W3D.anim.tween(st, { k: 1 }, dur * (0.92 + i * 0.08), { ease: 'linear', force: true, onUpdate: function () {
            var k = st.k, h = Math.min(1, k / 0.86), e = 1 - Math.pow(1 - h, 2.2);
            var y = k < 0.5 ? (start.y - Y) * (1 - Math.pow(k / 0.5, 2)) : k < 0.76 ? 0.26 * Math.sin((k - 0.5) / 0.26 * Math.PI) : k < 0.9 ? 0.07 * Math.sin((k - 0.76) / 0.14 * Math.PI) : 0;
            d.position.set(start.x + (end.x - start.x) * e, Y + y, start.z + (end.z - start.z) * e);
            var rem = Math.pow(1 - Math.min(1, k / 0.94), 2.4);
            q.setFromAxisAngle(axis, turns * rem); d.quaternion.copy(q).multiply(qF);
          } });
        });
        diceShown = true;
        return Promise.all(jobs).then(function () { if (tid && !flat) hudFloat(tid, values.join('＋') + '＝' + values.reduce(function (a, c) { return a + c; }, 0), { cls: 'bgt-f-dice' }); });
      }
      function hideDice() {
        if (!diceShown) return; diceShown = false;
        dice.forEach(function (d) { if (!d.visible) return; if (reduced() || flat) { d.visible = false; return; } W3D.anim.tween(d.scale, [0.01, 0.01, 0.01], 260, { ease: 'in', force: true }).then(function () { d.visible = false; d.scale.setScalar(1); }); });
      }

      // ── 3D 打牌：牌從手上（或對手那側）飛到畫面中央亮一下，再化成光散掉 ──
      stage.scene.add(stage.camera);
      var backTex = null;
      function playCard3d(def, sid) {
        if (!def || flat || parked || !root.BGCards) return Promise.resolve();
        var fromMe = sid && sid === me, front;
        try { front = root.BGCards.threeTexture(def, { look: def.look, project: project }, T); } catch (e) { return Promise.resolve(); }
        if (!backTex) { try { backTex = root.BGCards.threeTexture({ back: true }, { project: project }, T); } catch (e) { backTex = null; } }
        var c = TT.card({ w: 0.2, h: 0.28, front: front, back: backTex || front, faceUp: fromMe, glow: 0.2 });
        c.traverse(function (m) { m.castShadow = false; m.receiveShadow = false; if (m.material) [].concat(m.material).forEach(function (mt) { if (mt.emissive) { mt.emissive.set('#ffffff'); mt.emissiveMap = mt.map || null; mt.emissiveIntensity = 0.55; mt.needsUpdate = true; } }); });
        var stand = new T.Quaternion().setFromEuler(new T.Euler(Math.PI / 2 - 0.08, 0, 0));
        c.quaternion.copy(stand); c.position.set(fromMe ? 0.12 : 0, fromMe ? -0.36 : 0.34, -1.05); c.scale.setScalar(0.55);
        stage.camera.add(c);
        var red = reduced(), sp = speed;
        var steps = red ? Promise.resolve().then(function () { c.faceUp = true; c.position.set(0, 0.02, -1.05); c.scale.setScalar(0.95); return sleep(500 / sp); })
          : TT.move(c, { pos: [0, 0.02, -1.0], quat: stand, scale: 0.95, ms: 520 / sp, arc: 0.04 })
            .then(function () { return fromMe ? null : c.flip(380 / sp, { lift: 0.02 }); })
            .then(function () { return sleep(Math.max(900, 1500 / sp)); })
            .then(function () { return TT.move(c, { pos: [0, 0.16, -1.9], quat: stand, scale: 0.05, ms: 480 / sp, arc: 0 }); });
        return capped(steps, 9000).then(function () {
          stage.camera.remove(c);
          if (c.userData.dispose) c.userData.dispose();
          W3D.disposeTree(c); front.dispose();
        });
      }

      // ── DOM：資訊條、紀錄、鏡頭鈕、地塊名牌、橫幅、操作區、手牌、2D 地圖 ──
      var top = div('bgt-top', el), info = div('bgt-info', top), logEl = div('bgt-log', top);
      logEl.setAttribute('role', 'log'); logEl.setAttribute('aria-live', 'polite'); logEl.setAttribute('aria-label', '事件紀錄');
      var camEl = div('bgt-cam', el,
        '<button type="button" class="bgt-cb" data-cam="all" aria-label="看全景">' + icon('board') + '<span>全景</span></button>' +
        '<button type="button" class="bgt-cb" data-cam="follow" aria-pressed="' + follow + '" aria-label="鏡頭跟著輪到的人">' + icon('eye') + '<span>跟隨</span></button>' +
        '<button type="button" class="bgt-cb" data-cam="log" aria-label="看完整紀錄">' + icon('rules') + '<span>紀錄</span></button>');
      var tileCard = div('bgt-tile', el); tileCard.hidden = true; tileCard.setAttribute('role', 'status');
      var banner = div('bgt-banner', el); banner.hidden = true;
      var dock = div('bgt-dock', el), tray = div('bgt-tray', dock), handWrap = div('bgt-hand', dock), rollEl = div('bgt-rollbox', dock);
      rollEl.hidden = true;
      rollEl.addEventListener('click', function (e) { var bt = e.target.closest('[data-i]'); if (bt) act(+bt.dataset.i); });
      tray.hidden = true; tray.setAttribute('role', 'group'); tray.setAttribute('aria-label', '你的選擇');
      if (!me) handWrap.hidden = true;
      var map2d = div('bgt-2d', el); map2d.hidden = true;
      function layout() { var I = ins(); top.style.top = (I.top + 2) + 'px'; camEl.style.top = (I.top + 6) + 'px'; dock.style.bottom = (I.bottom - 2) + 'px'; map2d.style.paddingTop = (I.top + 8) + 'px'; map2d.style.paddingBottom = (I.bottom + (me ? 100 : 12)) + 'px'; }
      layout();

      // 席位名牌：BGPlay 的名牌裡加上金幣、手牌（牌背＋張數）、資產條；沒有 BGPlay 就自己畫一排
      var plates = {}, ownSeats = null;
      function plateFor(sid) {
        if (plates[sid]) return plates[sid];
        var li = bgpRoot ? bgpRoot.querySelector('.bgp-seat[data-seat="' + sid + '"]') : null;
        if (!li) {
          if (!ownSeats) { ownSeats = div('bgt-seats', el); ownSeats.setAttribute('role', 'list'); top.style.top = '64px'; }
          li = div('bgp-seat bgt-seat', ownSeats, '<span class="bgp-who"><b>' + esc(names[sid]) + '</b></span>'); li.setAttribute('role', 'listitem');
        }
        var who = li.querySelector('.bgp-who') || li;
        var meta = doc.createElement('span'); meta.className = 'bgt-meta'; who.appendChild(meta);
        var bar = doc.createElement('i'); bar.className = 'bgt-worth'; bar.innerHTML = '<b></b>'; li.appendChild(bar);
        var btn = doc.createElement('button'); btn.type = 'button'; btn.className = 'bgt-seatbtn'; btn.dataset.seat = sid; li.appendChild(btn);
        li.style.setProperty('--bgt-c', colors[sid] || '#C9AE7C'); li.classList.add('bgt-plate');
        plates[sid] = { li: li, meta: meta, bar: bar.firstChild, btn: btn };
        return plates[sid];
      }
      if (bgpRoot) {
        bgpRoot.classList.add('bgt-host');
        var titleEl = bgpRoot.querySelector('.bgp-title');
        var subEl = titleEl && titleEl.querySelector('.bgt-sub'); if (titleEl && !subEl) { subEl = doc.createElement('span'); subEl.className = 'bgt-sub'; titleEl.appendChild(subEl); }
      }
      var disp = {};      // 動畫進行中顯示的數字（事件演到哪、數字就走到哪；空下來再用觀測校正）
      function syncDisp() { model.seats.forEach(function (s) { disp[s.id] = { coin: s.coin, worth: s.worth, hand: s.hand }; }); }
      syncDisp();
      function renderSeats() {
        var goal = model.goal || Math.max.apply(null, model.seats.map(function (s) { return s.worth || 0; }).concat([1]));
        model.seats.forEach(function (s) {
          var P = plateFor(s.id), d = disp[s.id] || s;
          P.meta.innerHTML = '<span class="bgt-coin" aria-label="' + esc(model.currency) + ' ' + num(d.coin) + '">' + num(d.coin) + '</span>' +
            '<span class="bgt-backs" aria-label="手牌 ' + d.hand + ' 張"><i></i><em>' + d.hand + '</em></span>';
          P.bar.style.width = Math.max(3, Math.min(100, (d.worth || 0) / goal * 100)).toFixed(1) + '%';
          P.li.title = s.name + '・總資產 ' + num(d.worth) + (model.goal ? ' / ' + num(model.goal) : '');
          P.btn.setAttribute('aria-label', s.name + '：' + model.currency + ' ' + num(d.coin) + '、總資產 ' + num(d.worth) + '、手牌 ' + d.hand + ' 張、地產 ' + s.props + ' 塊' + (s.out ? '、已離開' : '') + (s.turn ? '、輪到他' : ''));
          P.li.classList.toggle('bgt-out', s.out);
          if (ownSeats) P.li.classList.toggle('is-turn', s.turn);
        });
      }
      function renderInfo() {
        var e = model.env, chips = [];
        chips.push('<b>第 ' + model.round + (model.maxRounds ? ' / ' + model.maxRounds : '') + ' 輪</b>');
        chips.push('<span>' + (ZH.WEATHER[e.weather] || e.weather) + '・' + (ZH.TIME[e.time] || e.time) + '</span>');
        model.mods.slice(0, 2).forEach(function (m) {
          var what = m.stat === 'income' ? '商店收入' : m.stat === 'rent' ? '租金' : m.stat, how = m.op === 'mul' ? '×' + (Math.round(m.value / 10) / 100) : '+' + m.value;
          chips.push('<span class="' + (isBoost(m) ? 'is-gold' : '') + '">' + esc(what + ' ' + how) + (m.left != null && m.until === 'rounds' ? '・剩 ' + m.left + ' 輪' : '') + '</span>');
        });
        info.innerHTML = chips.join('');
        if (subEl) subEl.textContent = '第 ' + model.round + ' 輪' + (model.goal ? '・先到 ' + num(model.goal) : '') + (ctx.mode === 'watch' ? '・觀戰' : ctx.mode === 'practice' ? '・練習' : '') + (speed !== 1 ? '・×' + speed : '');
      }

      // 紀錄
      var logAll = [], logShown = [];
      function addLog(item) {
        logAll.push(item); if (logAll.length > 400) logAll.shift();
        if (item.kind === 'round') return;
        logShown.push(item); if (logShown.length > 3) logShown.shift();
        logEl.innerHTML = logShown.map(function (x, i) { return '<p class="' + (i === logShown.length - 1 ? 'is-new' : '') + '">' + esc(x.text) + '</p>'; }).join('');
      }
      function showLogSheet() {
        var U = root.BGUI; if (!U || !bgpRoot && !el) return;
        var body = '<ol class="bgt-logall">' + logAll.slice().reverse().map(function (x) { return '<li class="' + (x.kind === 'round' ? 'is-round' : '') + '">' + esc(x.text) + '</li>'; }).join('') + '</ol>';
        U.drawer(bgpRoot || el, { title: '事件紀錄', body: body || '<p>還沒有事情發生。</p>' });
      }

      // 地塊名牌：在 3D 上方跟著那一格
      var tileShow = null, tileTimer = 0;
      function tileHtml(id) {
        var t = byTile[id], st = (obs.public.tiles || {})[id] || {}, d = districts[t.districtId];
        var rows = [];
        if (t.type === 'LAND' || t.type === 'SHOP') {
          if (st.owner) rows.push('<span><i class="bgt-dot" style="--c:' + esc(colors[st.owner]) + '"></i>' + esc(names[st.owner]) + '</span>'); else if (st.price) rows.push('<span>售價 ' + num(st.price) + '</span>');
          if (t.type === 'LAND') rows.push('<span>Lv.' + (st.level || 0) + '・' + stageLabel(st.level || 0) + '</span>');
          if (t.type === 'LAND' && st.rent != null) rows.push('<span>租金 ' + num(st.rent) + '</span>');
          if (t.type === 'SHOP' && st.income != null) rows.push('<span>進帳 ' + num(st.income) + '</span>');
        } else if (t.blurb) rows.push('<span class="bgt-blurb">' + esc(t.blurb) + '</span>');
        return '<b>' + esc(t.name || id) + '</b><small>' + (d ? '<i class="bgt-dot" style="--c:' + col(d.color, '#C9AE7C') + '"></i>' + esc(d.name) + '・' : '') + esc(ZH.TYPE[t.type] || t.type) + '</small><div class="bgt-tile-rows">' + rows.join('') + '</div>';
      }
      // 飄字（+200、−160、租金×2）只在地塊本身附近、而且不在 HUD 帶（上方紀錄、下方操作區）裡才飄；落在 HUD 裡的就不飄（紀錄已經寫了）
      function hudFloat(id, text, o) {
        var s = b.tileScreen ? b.tileScreen(id) : null;
        if (s) {
          var band = (top.offsetTop || 0) + (top.offsetHeight || 0) + 40, low = (el.clientHeight || 760) - ins().bottom - (dock.offsetHeight || 0) - 8;
          if (!s.visible || s.y < band || s.y > low) return;
        }
        b.float(id, text, o);
      }
      function showTile(id, ms) {
        if (!byTile[id] || flat) { tileCard.hidden = true; tileShow = null; return; }
        tileShow = id; tileCard.innerHTML = tileHtml(id); tileCard.hidden = false; placeTile();
        clearTimeout(tileTimer); if (ms) tileTimer = setTimeout(function () { if (tileShow === id && !lockTile) { tileCard.hidden = true; tileShow = null; } }, ms);
      }
      var lockTile = null;
      function placeTile() {
        if (!tileShow || tileCard.hidden) return;
        var s = b.tileScreen(tileShow); if (!s) return;
        var w = el.clientWidth || 390, I = ins(), cw = tileCard.offsetWidth || 160, chh = tileCard.offsetHeight || 64;
        var x = Math.max(8 + cw / 2, Math.min(w - 8 - cw / 2, s.x)), y = Math.max(I.top + chh + 50, Math.min((el.clientHeight || 760) - I.bottom - 100, s.y - 26));
        tileCard.style.transform = 'translate(' + (x - cw / 2).toFixed(1) + 'px,' + (y - chh).toFixed(1) + 'px)';
        tileCard.style.opacity = s.visible ? '1' : '0';
      }
      var offFrame = stage.add(placeTile);

      // 橫幅
      var bannerT = 0;
      function showBanner(text, ms) {
        if (!text) return;
        banner.textContent = text; banner.hidden = false; banner.classList.remove('is-out'); void banner.offsetWidth; banner.classList.add('is-in');
        clearTimeout(bannerT); bannerT = setTimeout(function () { banner.classList.add('is-out'); bannerT = setTimeout(function () { banner.hidden = true; banner.classList.remove('is-in', 'is-out'); }, 320); }, Math.max(1200, (ms || 1600)) / speed);
      }

      // ── 手牌（BGCards 扇形；自己的牌才有牌面） ──
      var hand = null, handKs = [], selK = null;
      function myHand() { var z = obs.private && obs.private.zones && obs.private.zones.hand; return Array.isArray(z) ? z : []; }
      function renderHand() {
        if (!me || !root.BGCards) return;
        var list = myHand(), ks = list.map(function (c) { return c.k; });
        if (ks.join(',') !== handKs.join(',')) {
          var fresh = ks.filter(function (k) { return handKs.indexOf(k) < 0; }).length;
          handKs = ks; selK = null;
          var defs = list.map(function (c) { return cardDefs[c.id] || { back: true }; });
          if (!hand) hand = root.BGCards.hand(handWrap, defs, { project: project, cardWidth: 84, label: '你的手牌', onPick: function (i) { pickCard(i); } });
          else hand.set(defs);
          // 牌名用 HTML 字放在卡的上緣（卡面上的字在手機上太小，讀不到）
          var sl = hand.el.querySelectorAll('.bgcard-slot');
          for (var j = 0; j < sl.length; j++) {
            var d0 = defs[j] || {}, nm = d0.back ? '' : (d0.name && (d0.name['zh-Hant'] || d0.name.en)) || d0.name || '';
            var lab = sl[j].querySelector('.bgt-cname'); if (!lab) { lab = doc.createElement('span'); lab.className = 'bgt-cname'; lab.setAttribute('aria-hidden', 'true'); sl[j].appendChild(lab); }
            lab.textContent = typeof nm === 'string' ? nm.replace(/・.*$/, '') : '';
          }
          if (fresh && hand.play && !reduced() && !flat) hand.play('draw', ks.length - 1);
        }
        var slots = hand ? hand.el.querySelectorAll('.bgcard-slot') : [];
        for (var i = 0; i < slots.length; i++) {
          var ok = !!(cur.cards[handKs[i]] && cur.cards[handKs[i]].length);
          slots[i].classList.toggle('bgt-can', ok && mineTurn());
          slots[i].classList.toggle('bgt-cannot', !ok && mineTurn());
        }
        handWrap.classList.toggle('is-empty', !handKs.length);
        handWrap.setAttribute('data-n', String(handKs.length));
      }
      function pickCard(i) {
        var k = i >= 0 ? handKs[i] : null;
        selK = k; renderTray();
      }

      // ── 合法行動 → 操作區 ──
      var cur = plan([], obs, me), legalList = [], busyAct = false;
      function ctlr() { var s = (obs.seats || []).filter(function (x) { return x.seatId === me; })[0]; return s ? s.controller : null; }
      function mineTurn() { return !!me && !obs.over && !obs.paused && ctlr() === 'human' && cur.count > 0; }
      function refreshLegal() {
        busyAct = false;
        legalList = me ? (port.legal().actions || []) : [];
        cur = plan(ctlr() === 'human' ? legalList : [], obs, me);
        var tids = Object.keys(cur.tiles);
        if (tids.length && mineTurn()) {
          b.highlight(tids, 'target');
          if (tids.length > 3) cam(function () { return b.view('iso', 700 / speed); }); else focus(tids[0]);
        } else b.clearHighlight();
        renderHand(); renderTray(); renderStatus(); draw2d();
      }
      function costText(a) { var c = (a.cost || []).filter(function (x) { return x.amount; }); return c.length ? '−' + c.map(function (x) { return num(x.amount); }).join('、') : ''; }
      function hintText(btn) {
        var h = btn.hint; if (!h) return '';
        var parts = []; if (model.currencyId && h[model.currencyId]) parts.push(model.currency + ' ' + signed(h[model.currencyId])); else if (h.worth) parts.push('資產 ' + signed(h.worth));
        return parts.join('・');
      }
      function renderTray() {
        rollEl.hidden = true; rollEl.innerHTML = ''; dock.classList.remove('has-roll');
        if (!me || !mineTurn() || busyAct) { tray.hidden = true; tray.innerHTML = ''; return; }
        var h = '';
        var selActs = selK && cur.cards[selK] ? cur.cards[selK] : null, selDef = selK ? cardDefs[(myHand().filter(function (c) { return c.k === selK; })[0] || {}).id] : null;
        if (selK && selDef) {
          h += '<div class="bgt-pick"><b>' + esc((selDef.name && (selDef.name['zh-Hant'] || selDef.name.en)) || '') + '</b><p>' + esc((selDef.skill && selDef.skill.text) || '') + '</p>' +
            (selActs ? '' : '<p class="bgt-why">' + esc(cardBlock(selDef, cur, model, me)) + '</p>') + '</div>';
          h += '<div class="bgt-row">' + (selActs ? selActs.map(function (i) { var a = legalList[i], c = costText(a); return '<button type="button" class="bg-btn is-primary" data-i="' + i + '">打出這張' + (c ? '<small>' + c + '</small>' : '') + '</button>'; }).join('') : '') +
            '<button type="button" class="bg-btn is-ghost" data-x="unsel">收回</button></div>';
        } else if (cur.kind === 'target') {
          h += '<p class="bgt-prompt">' + esc(cur.prompt || '選一個地塊') + '<small>點棋盤上發亮的格子，或從下面選</small></p><div class="bgt-chips" role="list">' +
            Object.keys(cur.tiles).map(function (id) { var t = byTile[id] || {}, d = districts[t.districtId]; return '<button type="button" class="bgt-chip" role="listitem" data-i="' + cur.tiles[id] + '"><i class="bgt-dot" style="--c:' + col(d && d.color, '#C9AE7C') + '"></i>' + esc(t.name || id) + '</button>'; }).join('') + '</div>';
          if (cur.buttons.length) h += '<div class="bgt-row">' + cur.buttons.map(btnHtml).join('') + '</div>';
        } else if (cur.kind === 'choice') {
          var pos = (obs.public.seats[me] || {}).pos;
          h += '<div class="bgt-ask bg-paper">' + (pos && byTile[pos] && /「/.test(cur.prompt) ? '<div class="bgt-ask-tile">' + tileHtml(pos) + '</div>' : '') + '<p class="bgt-prompt">' + esc(cur.prompt || '要怎麼做？') + '</p><div class="bgt-row">' + cur.buttons.map(btnHtml).join('') + '</div></div>';
        } else {
          // 擲骰：手牌右邊一顆骰子形狀的圓鈕（不蓋在棋盤中央）；「發亮的牌可以打」由手牌本身的光暈表達，不再寫一行字
          var roll = cur.buttons.filter(function (x) { return x.type === 'ROLL_DICE'; }), others = cur.buttons.filter(function (x) { return x.type !== 'ROLL_DICE'; });
          var main = others.filter(function (x) { return x.tone !== 'ghost'; }), rest = others.filter(function (x) { return x.tone === 'ghost'; });
          if (main.length + rest.length) h += '<div class="bgt-row">' + main.concat(rest).map(btnHtml).join('') + '</div>';
          if (roll.length) {
            rollEl.innerHTML = roll.map(function (x) { return '<button type="button" class="bgt-roll" data-i="' + x.i + '" aria-label="' + esc(x.label) + '"><i aria-hidden="true">' + icon('dice') + '</i><span>' + esc(x.label) + '</span></button>'; }).join('');
            rollEl.hidden = false; dock.classList.add('has-roll');
          }
        }
        cur.inputs.forEach(function (i) { h += inputHtml(i); });
        tray.innerHTML = h; tray.hidden = !h;
      }
      function btnHtml(x) {
        var a = legalList[x.i], c = costText(a), ht = hintText(x);
        var cls = x.tone === 'primary' ? 'bg-btn is-primary' : x.tone === 'ghost' ? 'bg-btn is-ghost' : 'bg-btn';
        return '<button type="button" class="' + cls + '" data-i="' + x.i + '">' + (x.type === 'ROLL_DICE' ? icon('dice') : '') + '<span>' + esc(x.label) + '</span>' + (c || ht ? '<small>' + esc(c || ht) + '</small>' : '') + '</button>';
      }
      function inputHtml(i) {
        var a = legalList[i], inp = a.input;
        if (inp.kind === 'int') return '<label class="bgt-input"><span>' + esc(a.label) + '</span><input type="number" inputmode="numeric" class="bg-input" data-in="' + i + '" min="' + inp.min + '" max="' + inp.max + '" step="' + (inp.step || 1) + '" value="' + (inp.default != null ? inp.default : inp.min) + '"><button type="button" class="bg-btn is-primary" data-ii="' + i + '">確定</button></label>';
        return '<fieldset class="bgt-input"><legend>' + esc(a.label) + '（選 ' + inp.min + '～' + inp.max + ' 個）</legend>' + inp.from.map(function (id) { return '<label><input type="checkbox" data-pk="' + i + '" value="' + esc(id) + '"' + ((inp.default || []).indexOf(id) >= 0 ? ' checked' : '') + '>' + esc(N.tile(id)) + '</label>'; }).join('') + '<button type="button" class="bg-btn is-primary" data-ii="' + i + '">確定</button></fieldset>';
      }
      tray.addEventListener('click', function (e) {
        var bt = e.target.closest('button'); if (!bt) return;
        if (bt.dataset.x === 'unsel') { selK = null; if (hand) hand.select(-1); renderTray(); return; }
        if (bt.dataset.i != null) return act(+bt.dataset.i);
        if (bt.dataset.ii != null) {
          var i = +bt.dataset.ii, a = legalList[i];
          if (a.input.kind === 'int') { var v = parseInt(tray.querySelector('[data-in="' + i + '"]').value, 10); return act(i, { value: isNaN(v) ? a.input.min : v }); }
          var picked = [].slice.call(tray.querySelectorAll('[data-pk="' + i + '"]:checked')).map(function (x) { return x.value; });
          return act(i, { picked: picked });
        }
      });
      function act(i, payload) {
        var a = legalList[i]; if (!a || busyAct) return;
        busyAct = true; renderTray(); b.clearHighlight();
        var r = port.act(a.legalActionId, payload === undefined ? {} : { payload: payload });
        if (!r || !r.accepted) {
          busyAct = false;
          var t = reason(r && r.code); toast(t, 'error'); if (ctx.status) ctx.status(t);
          syncFromObs(); refreshLegal();
          return;
        }
        selK = null; if (hand) hand.select(-1);
        // 結果已經同步回來（事件在佇列裡）；佇列演完會重新整理
      }
      function toast(t, kind) { if (ctx.toast) ctx.toast(t, kind); else if (root.BGUI) root.BGUI.toast(el, t, { kind: kind || 'info' }); }
      function renderStatus() {
        if (!ctx.status || !me) return;
        if (ctlr() !== 'human' && !obs.over) { ctx.status(ctlr() === 'bot' ? '你的席位交給 AI 託管中・按「接回」拿回來' : ''); return; }
        if (!mineTurn()) { ctx.status(''); return; }
        if (cur.kind === 'target') ctx.status('選一個發亮的地塊');
        else if (cur.kind === 'choice') ctx.status(cur.prompt || '輪到你做決定');
        else if (cur.buttons.some(function (x) { return x.type === 'ROLL_DICE'; })) ctx.status('輪到你・擲骰前進' + (Object.keys(cur.cards).length ? '，或先打一張牌' : ''));
        else ctx.status('輪到你・可以打一張牌，或結束回合');
      }

      // 點棋盤：在選目標時是選擇；平常是看那一格
      var offPick = b.on('pick', function (p) {
        var id = p && p.tileId; if (!id) return;
        if (mineTurn() && cur.kind === 'target' && cur.tiles[id] != null) { act(cur.tiles[id]); return; }
        if (mineTurn() && cur.kind === 'target') toast('這一格不能選：' + (cur.prompt || '請選發亮的格子'));
        showTile(id, 5200);
        userCamUntil = Date.now() + 9000;
        if (!reduced()) b.focusTile(id, { dist: 5.2, ms: 700 });
      });
      camEl.addEventListener('click', function (e) {
        var bt = e.target.closest('[data-cam]'); if (!bt) return;
        var k = bt.dataset.cam;
        if (k === 'all') { userCamUntil = Date.now() + 12000; b.view('iso', reduced() ? 0 : 700); }
        if (k === 'follow') { follow = !follow; prefSet('table.follow', follow); bt.setAttribute('aria-pressed', String(follow)); userCamUntil = 0; if (follow) followTurn(); toast(follow ? '鏡頭會跟著輪到的人' : '鏡頭不再自動移動'); }
        if (k === 'log') showLogSheet();
      });
      el.addEventListener('click', function (e) {
        var bt = e.target.closest('.bgt-seatbtn'); if (bt) seatSheet(bt.dataset.seat);
      });
      if (bgpRoot) bgpRoot.addEventListener('click', onRootClick);
      function onRootClick(e) { var bt = e.target.closest && e.target.closest('.bgt-seatbtn'); if (bt && !el.contains(bt)) seatSheet(bt.dataset.seat); }
      function seatSheet(sid) {
        var U = root.BGUI, s = model.seats.filter(function (x) { return x.id === sid; })[0]; if (!U || !s) return;
        var mine = Object.keys(obs.public.tiles || {}).filter(function (id) { return obs.public.tiles[id].owner === sid; });
        var body = '<div class="bgt-seatinfo"><p><span>' + esc(model.currency) + '</span><b>' + num(s.coin) + '</b></p><p><span>總資產</span><b>' + num(s.worth) + (model.goal ? '<small> / ' + num(model.goal) + '</small>' : '') + '</b></p><p><span>手牌</span><b>' + s.hand + ' 張</b></p>' +
          '<h3 class="bg-h2">地產（' + mine.length + '）</h3>' + (mine.length ? '<ul>' + mine.map(function (id) { var t = obs.public.tiles[id]; return '<li><b>' + esc(N.tile(id)) + '</b><span>Lv.' + t.level + '・' + (byTile[id] && byTile[id].type === 'SHOP' ? '進帳 ' + num(t.income) : '租金 ' + num(t.rent)) + '</span></li>'; }).join('') + '</ul>' : '<p class="bgt-none">還沒有地產</p>') +
          (sid === me ? '' : '<p class="bgt-none">手牌只看得到張數。</p>') + '</div>';
        U.drawer(bgpRoot || el, { title: s.name + (s.out ? '・已離開' : s.turn ? '・輪到他' : ''), body: body });
      }

      // ── 2D 地圖（同一份狀態的平面圖；看全盤、鍵盤與讀屏可用、低畫質也清楚） ──
      var minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
      tileDefs.forEach(function (t) { minX = Math.min(minX, t.position.x); maxX = Math.max(maxX, t.position.x); minZ = Math.min(minZ, t.position.z); maxZ = Math.max(maxZ, t.position.z); });
      function draw2d() {
        if (map2d.hidden) return;
        var cols = maxX - minX + 1, rows = maxZ - minZ + 1, W = 100 / cols;
        var pub = obs.public, pcs = {};
        Object.keys(pub.pieces || {}).forEach(function (pid) { var pc = pub.pieces[pid]; (pcs[pc.tile] = pcs[pc.tile] || []).push(pc.owner); });
        var targets = mineTurn() && cur.kind === 'target' ? cur.tiles : {};
        var cells = tileDefs.map(function (t) {
          var st = pub.tiles[t.tileId] || {}, d = districts[t.districtId], x = (t.position.x - minX) * W, y = (t.position.z - minZ) * W, isT = targets[t.tileId] != null;
          var label = t.name + '，' + (d ? d.name + '，' : '') + (ZH.TYPE[t.type] || t.type) + (st.owner ? '，' + names[st.owner] + '擁有' : '') + (t.type === 'LAND' ? '，Lv.' + (st.level || 0) + (st.rent != null ? '，租金 ' + st.rent : '') : '') + ((pcs[t.tileId] || []).length ? '，' + pcs[t.tileId].map(function (s) { return names[s]; }).join('、') + '在這裡' : '') + (isT ? '，可以選' : '');
          return '<g class="bgt-cell' + (isT ? ' is-target' : '') + (tileShow === t.tileId ? ' is-focus' : '') + '" role="button" tabindex="0" data-tile="' + t.tileId + '" aria-label="' + esc(label) + '" transform="translate(' + x.toFixed(2) + ' ' + y.toFixed(2) + ')">' +
            '<rect class="bgt-c-bg" x="0.5" y="0.5" width="' + (W - 1).toFixed(2) + '" height="' + (W - 1).toFixed(2) + '" rx="1.4" style="--d:' + col(d && d.color, '#3A4A42') + '"/>' +
            (st.owner ? '<rect class="bgt-c-own" x="0.5" y="' + (W - 2.6).toFixed(2) + '" width="' + (W - 1).toFixed(2) + '" height="2.1" rx="1" style="fill:' + esc(colors[st.owner]) + '"/>' : '') +
            '<text class="bgt-c-t" x="' + (W / 2).toFixed(2) + '" y="' + (W * 0.42).toFixed(2) + '">' + esc((t.name || '').slice(0, 2)) + '</text>' +
            (t.type === 'LAND' && st.level ? '<text class="bgt-c-lv" x="' + (W / 2).toFixed(2) + '" y="' + (W * 0.72).toFixed(2) + '">Lv' + st.level + '</text>' : t.type !== 'LAND' ? '<text class="bgt-c-ty" x="' + (W / 2).toFixed(2) + '" y="' + (W * 0.72).toFixed(2) + '">' + esc(ZH.TYPE[t.type] || '') + '</text>' : '') +
            (pcs[t.tileId] || []).map(function (s, k) { return '<circle class="bgt-c-pc" cx="' + (2.6 + k * 2.6).toFixed(2) + '" cy="2.6" r="1.6" style="fill:' + esc(colors[s]) + '"/>'; }).join('') +
            (shown[t.tileId] && shown[t.tileId].flags && shown[t.tileId].flags.boost ? '<rect class="bgt-c-boost" x="0.9" y="0.9" width="' + (W - 1.8).toFixed(2) + '" height="' + (W - 1.8).toFixed(2) + '" rx="1.2"/>' : '') +
            '</g>';
        }).join('');
        var legend = model.seats.map(function (s) { return '<li' + (s.turn ? ' class="is-turn"' : '') + '><i class="bgt-dot" style="--c:' + col(s.color, '#C9AE7C') + '"></i><b>' + esc(s.name) + '</b><span>' + num(s.coin) + '</span><span>資產 ' + num(s.worth) + '</span><span>' + s.hand + ' 張</span></li>'; }).join('');
        // 環形棋盤：中間的空地放席位帳、選中的那一格、最近的紀錄；其他形狀放在地圖下面
        var ring = (boardDef.shape || 'ring') === 'ring' && cols >= 6 && rows >= 6;
        var e = model.env, side = '<p class="bgt-2d-env"><b>第 ' + model.round + (model.maxRounds ? ' / ' + model.maxRounds : '') + ' 輪</b><span>' + esc((ZH.WEATHER[e.weather] || e.weather) + '・' + (ZH.TIME[e.time] || e.time)) + '</span></p>' +
          '<ul class="bgt-2d-seats" aria-label="席位">' + legend + '</ul>' + (tileShow && byTile[tileShow] ? '<div class="bgt-2d-tile">' + tileHtml(tileShow) + '</div>' : '<ol class="bgt-2d-log" aria-label="最近的事">' + logAll.slice(-4).reverse().filter(function (x) { return x.kind !== 'round'; }).map(function (x) { return '<li>' + esc(x.text) + '</li>'; }).join('') + '</ol>');
        map2d.innerHTML = '<div class="bgt-2d-in' + (ring ? ' is-ring' : '') + '"><div class="bgt-2d-map"><svg viewBox="0 0 100 ' + (rows * W).toFixed(2) + '" role="group" aria-label="平面地圖：' + esc(boardDef.name || '') + '">' + cells + '</svg>' +
          (ring ? '<div class="bgt-2d-center" style="inset:' + (100 / rows + 0.6).toFixed(2) + '% ' + (100 / cols + 0.6).toFixed(2) + '%">' + side + '</div>' : '') + '</div>' + (ring ? '' : side) + '</div>';
      }
      map2d.addEventListener('click', function (e) { var g = e.target.closest('[data-tile]'); if (g) tap2d(g.dataset.tile); });
      map2d.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.tile) { e.preventDefault(); tap2d(e.target.dataset.tile); } });
      function tap2d(id) {
        if (mineTurn() && cur.kind === 'target' && cur.tiles[id] != null) { act(cur.tiles[id]); return; }
        tileShow = id; draw2d();
        var f = map2d.querySelector('[data-tile="' + id + '"]'); if (f) f.focus({ preventScroll: true });
      }
      function set2d(on) {
        flat = !!on; map2d.hidden = !flat; el.classList.toggle('is-2d', flat);
        if (flat) { tileCard.hidden = true; stage.stop(); draw2d(); } else if (!parked) { stage.start(); resyncTiles(); }
      }

      // ── 事件佇列：一件一件演；空下來就校正並顯示選項 ──
      var Q = [], running = false, lastV = obs.stateVersion, waiters = [], idleAt = 0, kcount = 0;
      var instant = function () { return flat || parked || (doc.hidden === true); };
      var offPort = port.on(function (list, inf) {
        if (disposed) return;
        var gap = inf && typeof inf.stateVersion === 'number' && inf.stateVersion !== lastV + 1;
        if (inf && typeof inf.stateVersion === 'number') lastV = inf.stateVersion;
        if (gap) { Q.length = 0; Q.push({ type: '__RESYNC' }); }
        else {
          var L = lines(list, N), at = {};
          L.forEach(function (x) { (at[x.at] = at[x.at] || []).push(x); });
          // 紀錄跟著演出走：骰子、走路演完才寫；其他（打牌、買地、變天）一開始演就寫
          list.forEach(function (e, i) {
            var mine = at[i] || [], after = mine.filter(function (x) { return x.kind === 'dice' || x.kind === 'move'; });
            mine.forEach(function (x) { if (after.indexOf(x) < 0) Q.push({ type: '__LOG', x: x }); });
            Q.push(e);
            after.forEach(function (x) { Q.push({ type: '__LOG', x: x }); });
          });
        }
        Q.push({ type: '__COMMIT' });
        // 局面變了：舊的合法行動全部作廢（連點同一格的第二下、3D 點選、2D 地圖都不能再拿舊的 id 送出）。
        // busyAct 留到佇列演完、refreshLegal 拿到新的合法行動才放開。
        legalList = []; cur = plan([], obs, me); tray.hidden = true; b.clearHighlight();
        pump();
      });
      function pump() {
        if (running) return; running = true;
        (function next() {
          if (disposed) return;
          if (!Q.length) { running = false; settle(); return; }
          var e = Q.shift();
          var p; try { p = handle(e); } catch (er) { if (root.console) console.error(er); p = null; }
          capped(p, 12000).then(next);
        })();
      }
      function busyNow() { return running || Q.length > 0; }
      /** 給 AI 節奏用：牌桌演完、停一拍之後才 resolve（最多等 maxMs） */
      function whenIdle(maxMs) {
        if (disposed || instant()) return Promise.resolve();
        return new Promise(function (res) {
          var done = false, fin = function () { if (!done) { done = true; res(); } };
          waiters.push(fin); setTimeout(fin, maxMs || 9000);
          if (!busyNow()) checkWaiters();
        });
      }
      function checkWaiters() {
        if (busyNow() || !waiters.length) return;
        var wait = Math.max(0, idleAt + 420 / speed - Date.now());
        setTimeout(function () { if (busyNow()) return; var w = waiters.splice(0); w.forEach(function (f) { f(); }); }, wait);
      }

      function handle(e) {
        var p = e.payload || {}, inst = instant();
        switch (e.type) {
          case '__LOG': addLog(e.x); return null;
          case '__COMMIT': return null;
          case '__RESYNC': syncFromObs(true); return null;
          case 'DICE_ROLLED': { model.dice = p; var vals = (p.dice || []).map(function (d) { return d.value; }); return rollDice(vals, p.seatId, 'r' + (++kcount) + '|' + e.seq).then(function () { return inst ? null : sleep(260 / speed); }); }
          case 'PIECE_MOVED': {
            var path = (p.path || []).slice(), from = pieceAt[p.pieceId], steps = Math.max(1, path.length - 1);
            pieceAt[p.pieceId] = p.to;
            var per = Math.max(150, Math.min(340, 2400 / steps)) / speed;
            if (inst) { quick(function () { b.movePiece(p.pieceId, [p.from || from, p.to], { via: 'teleport' }); }); return null; }
            if (p.via === 'teleport') {
              showBanner(N.seat(p.seatId) + ' 穿過「' + N.tile(p.from) + '」→「' + N.tile(p.to) + '」', 1400);
              return Promise.all([b.movePiece(p.pieceId, path, { via: 'teleport' }), focus(p.to, 700 / speed)]).then(function () { hideDice(); showTile(p.to, 3600); });
            }
            var walk = b.movePiece(p.pieceId, path, { ms: per * steps, hop: true });
            if (follow) setTimeout(function () { focus(p.to, per * steps * 0.9); }, 120);
            return walk.then(function () { hideDice(); showTile(p.to, 4200); return sleep(220 / speed); });
          }
          case 'RES_CHANGED': {
            if (!disp[p.seatId] || (e.vis && e.vis !== 'public')) return null;
            if (p.res === model.currencyId) { disp[p.seatId].coin = p.value; renderSeats(); }
            var pos = pieceAt[pieceOf(p.seatId)];
            if (!inst && pos && p.res === model.currencyId) hudFloat(pos, (p.delta > 0 ? '+' : '−') + num(Math.abs(p.delta)), { cls: p.delta > 0 ? 'bgt-f-gain' : 'bgt-f-loss' });
            return inst ? null : sleep(180 / speed);
          }
          case 'TILE_OWNER_CHANGED': {
            shown[p.tileId] = Object.assign({}, shown[p.tileId], { owner: p.owner || null });
            var r1 = b.setTile(p.tileId, { owner: p.owner || null }, { animate: !inst });
            if (inst) return null;
            showTile(p.tileId, 3600);
            return Promise.all([r1, sleep(650 / speed)]);
          }
          case 'TILE_BUILT': {
            shown[p.tileId] = Object.assign({}, shown[p.tileId], { built: true, asset: p.asset, level: p.level });
            if (inst) { b.setTile(p.tileId, { built: true, asset: p.asset, level: p.level }, { animate: false }); return null; }
            b.setTile(p.tileId, { built: true, asset: p.asset }, { animate: false });
            return Promise.all([focus(p.tileId, 600 / speed), sleep(200)]).then(function () { return capped(b.playUpgrade(p.tileId, p.level), 4000); }).then(function () { showTile(p.tileId, 3600); });
          }
          case 'TILE_LEVEL_CHANGED': {
            var calls = e4(e);
            shown[p.tileId] = Object.assign({}, shown[p.tileId], { level: +p.to || 0 });
            if (inst || calls[0].m !== 'playUpgrade') { b.setTile(p.tileId, { level: +p.to || 0 }, { animate: false }); if (+p.to <= 0) { shown[p.tileId].built = false; b.setTile(p.tileId, { built: false }, { animate: false }); } return null; }
            return focus(p.tileId, 600 / speed).then(function () { return capped(b.playUpgrade(p.tileId, p.to), 4000); }).then(function () { showTile(p.tileId, 3600); });
          }
          case 'TILE_REVEALED': shown[p.tileId] = Object.assign({}, shown[p.tileId], { hidden: false }); return capped(b.setTile(p.tileId, { hidden: false }, { animate: !inst }), 1500);
          case 'ENV_CHANGED': {
            var env = envOf(p.env); model.env = env; renderInfo();
            if (inst) return b.setEnv(env, { ms: 0 });
            var long = p.key === 'time' && p.value === 'night';
            if (p.key === 'weather' && p.value === 'snow' || long) cam(function () { return b.view('iso', 900 / speed); });
            return b.setEnv(env, { ms: (long ? 2600 : 1500) / speed }).then(function () { return sleep(300 / speed); });
          }
          case 'PIECE_SPAWNED': pieceAt[p.pieceId] = p.tileId; return b.addPiece(p.pieceId, { assetRef: p.assetRef, color: colors[p.owner], tileId: p.tileId });
          case 'PIECE_REMOVED': delete pieceAt[p.pieceId]; b.removePiece(p.pieceId); return null;
          case 'MOD_ADDED': {
            var ids = boostTiles(p, tileDefs); modTiles[p.id] = ids;
            ids.forEach(function (id) { shown[id] = Object.assign({}, shown[id], { flags: { boost: true } }); b.setTile(id, { flags: { boost: true } }, { animate: !inst }); });
            if (ids.length && !inst) { if (ids.length > 2) cam(function () { return b.view('iso', 800 / speed); }); ids.slice(0, 4).forEach(function (id) { hudFloat(id, (p.stat === 'income' ? '收入 ' : '租金 ') + (p.op === 'mul' ? '×' + (p.value / 1000) : '+' + p.value), { cls: 'bgt-f-gold' }); }); return sleep(900 / speed); }
            return null;
          }
          case 'MOD_REMOVED': (modTiles[p.id] || []).forEach(function (id) { shown[id] = Object.assign({}, shown[id], { flags: {} }); b.setTile(id, { flags: {} }, { animate: false }); }); delete modTiles[p.id]; return null;
          case 'CARD_PLAYED': {
            if (disp[p.seatId]) { disp[p.seatId].hand = Math.max(0, disp[p.seatId].hand - 1); renderSeats(); }
            if (p.seatId === me && hand) { var idx = handKs.indexOf(p.card && p.card.k); if (idx >= 0 && !inst) hand.play('summon', idx); }
            talkOn(p.seatId, p.cardType === 'weather' ? 'risk' : 'good');
            return inst ? null : playCard3d(cardDefs[p.card && p.card.id], p.seatId);
          }
          case 'CARD_DRAWN': if (disp[p.seatId] && (p.zone === 'hand' || !p.zone)) { disp[p.seatId].hand += (p.n || 1); renderSeats(); } return inst ? null : sleep(160 / speed);
          case 'CARD_SEEN': obs = port.observe(); renderHand(); return null;
          case 'BANNER': if (!inst) showBanner(p.text, p.ms); return null;
          case 'CAMERA': return p.to && byTile[p.to] ? focus(p.to, (p.ms || 700) / speed) : null;
          case 'FX': if (!inst && p.anim === 'sparkle' && byTile[p.target]) hudFloat(p.target, '✦', { cls: 'bgt-f-spark' }); return null;
          case 'SEAT_OUT': talkOn(p.seatId, 'bad'); showBanner(N.seat(p.seatId) + ' 離開了牌局', 1800); return inst ? null : sleep(600 / speed);
          case 'TURN_STARTED': return null;
          case 'MATCH_COMPLETED': return onOver(p);
        }
        return null;
      }

      // ── 校正：用觀測把畫面對齊（地塊只改有差的；棋子瞬移到正確位置） ──
      function resyncTiles() {
        var pub = obs.public, bs = boostSet(pub.mods, tileDefs);
        tileDefs.forEach(function (t) {
          var want = tileLook(pub.tiles[t.tileId], t); want.flags = bs[t.tileId] ? { boost: true } : {};
          var have = shown[t.tileId] || {};
          var diff = ['owner', 'level', 'built', 'hidden'].some(function (k) { return (have[k] == null ? null : have[k]) !== (want[k] == null ? null : want[k]); }) ||
            (want.asset && have.asset !== want.asset) || !!(have.flags && have.flags.boost) !== !!want.flags.boost;
          if (diff) { b.setTile(t.tileId, want, { animate: false }); shown[t.tileId] = want; }
        });
        Object.keys(pub.pieces || {}).forEach(function (pid) { var pc = pub.pieces[pid]; if (pieceAt[pid] !== pc.tile) { quick(function () { b.movePiece(pid, [pieceAt[pid], pc.tile], { via: 'teleport' }); }); pieceAt[pid] = pc.tile; } });
        var e = envOf(pub.env), cur0 = b.env || {}; if (cur0.time !== e.time || cur0.weather !== e.weather || cur0.season !== e.season || (cur0.festival || null) !== e.festival) b.setEnv(e, { ms: 0 });
      }
      function syncFromObs(full) {
        obs = port.observe(); model = hud(obs, project);
        model.seats.forEach(function (s) { names[s.id] = s.name; });
        syncDisp(); renderSeats(); renderInfo();
        resyncTiles(); void full;
        renderHand();
      }
      function settle() {
        syncFromObs(false);
        idleAt = Date.now();
        refreshLegal();
        if (!obs.over) followTurn();
        if (tileShow && !tileCard.hidden) tileCard.innerHTML = tileHtml(tileShow);
        checkWaiters();
      }
      var lastFollow = null;
      function followTurn() {
        var t = obs.public.turn; if (!t) return;
        var pos = (obs.public.seats[t] || {}).pos;
        if (pos && lastFollow !== t + '|' + pos) { lastFollow = t + '|' + pos; focus(pos, 900 / speed); }
      }

      // ── 角色說話（照 BGPlay 的做法：BGAI.talk；沒有 AI 時是固定句子，名牌上標「示範回覆」） ──
      var talkBudget = root.BGAI && root.BGAI.budget ? root.BGAI.budget(24) : null, lastTalk = {}, lastAny = 0, talkN = 0;
      function talkOn(sid, event) {
        var A = root.BGAI, s = (ctx.seats || []).filter(function (x) { return x.seatId === sid; })[0];
        if (!A || !ctx.say || !s || !s.profile || s.controller === 'human' || s.seatId === me || ctx.replay) return;
        var now = Date.now(); if (now - lastAny < 3500 || (lastTalk[sid] && now - lastTalk[sid] < 12000)) return;
        lastAny = now; lastTalk[sid] = now;
        A.talk({ profile: s.profile, event: event, game: port.manifest.name, rng: port.fx('talk|' + sid + '|' + (++talkN)), budget: talkBudget }).then(function (r) { if (!disposed && r && r.text) ctx.say(sid, r.text, { demo: r.demo }); }, function () {});
      }
      var talkHooks = { TILE_OWNER_CHANGED: function (p) { if (p.owner) talkOn(p.owner, 'gain'); }, TILE_BUILT: function (p) { var o = (obs.public.tiles[p.tileId] || {}).owner; if (o) talkOn(o, 'gain'); } };
      var offTalk = port.on(function (list) { list.forEach(function (e) { if (talkHooks[e.type]) try { talkHooks[e.type](e.payload || {}); } catch (er) { /* 略過 */ } if (e.type === 'RES_CHANGED' && e.payload.why === 'pay' && e.payload.delta <= -150) talkOn(e.payload.seatId, 'loss'); }); });

      // ── 終局：鏡頭拉遠、贏家的地亮起來；BGPlay 的結果卡出現後補上名次與關鍵事件 ──
      var overDone = false, resultObs = null;
      function onOver() {
        if (overDone) return null; overDone = true;
        obs = port.observe(); model = hud(obs, project);
        var win = (obs.result && obs.result.winners) || [];
        var ids = Object.keys(obs.public.tiles || {}).filter(function (id) { return win.indexOf(obs.public.tiles[id].owner) >= 0; });
        if (ids.length) b.highlight(ids, 'target');
        tray.hidden = true;
        if (!flat && !reduced()) b.view('iso', 1200);
        renderResult();
        return null;
      }
      function recapHtml() {
        var res = obs.result || {}, R = ranking(model, res), keys = keyEvents(logAll, 4);
        return '<div class="bgt-recap"><ol class="bgt-rank">' + R.map(function (r) {
          return '<li class="' + (r.win ? 'is-win' : '') + '"><span class="bgt-rk">' + r.rank + '</span><i class="bgt-dot" style="--c:' + col(r.color, '#C9AE7C') + '"></i><b>' + esc(r.name) + '</b><span class="bgt-rv"><em>' + num(r.worth) + '</em><small>' + esc(model.currency) + ' ' + num(r.coin) + '・地產 ' + r.props + '</small></span></li>';
        }).join('') + '</ol>' + (keys.length ? '<h3 class="bgt-keyh">這一局的關鍵時刻</h3><ul class="bgt-keys">' + keys.map(function (k) { return '<li>' + esc(k) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
      }
      function renderResult() {
        var resEl = bgpRoot && bgpRoot.querySelector('.bgp-result');
        if (resEl) {
          var inject = function () { var card = resEl.querySelector('.bgp-card'); if (!card || card.querySelector('.bgt-recap')) return; var why = card.querySelector('.bgp-why'); var d = doc.createElement('div'); d.innerHTML = recapHtml(); (why ? why.parentNode.insertBefore(d.firstChild, why.nextSibling) : card.appendChild(d.firstChild)); };
          if (resultObs) resultObs.disconnect();
          resultObs = new MutationObserver(inject); resultObs.observe(resEl, { childList: true, subtree: false, attributes: true });
          inject();
        } else {
          var own = div('bgt-result', el, '<div class="bg-paper bgt-result-card" role="dialog" aria-label="對局結果"><p class="bgp-kicker">RESULT</p><h2 class="bg-h1">' + esc(((obs.result || {}).winners || []).map(N.seat).join('、') || '和局') + '</h2>' + recapHtml() + '<button type="button" class="bg-btn is-primary is-wide" data-x="close">看棋盤</button></div>');
          own.addEventListener('click', function (e) { if (e.target.closest('[data-x="close"]')) own.remove(); });
        }
      }

      // ── 初始畫面 ──
      renderSeats(); renderInfo(); renderHand(); refreshLegal();
      addLog({ text: (project.manifest && project.manifest.name || '牌局') + '・' + model.seats.length + ' 位入座', w: 0, kind: 'start' });
      if (flat) set2d(true);
      setTimeout(function () { if (!disposed && !obs.over) followTurn(); }, reduced() ? 0 : 900);
      if (obs.over) onOver();

      var api = {
        matchId: port.matchId, whenIdle: whenIdle, busy: busyNow,
        park: function () { if (parked) return; parked = true; b.park(); },
        unpark: function () { if (!parked) return; parked = false; if (!flat) b.unpark(); syncFromObs(true); refreshLegal(); },
        resize: function () { layout(); if (b.resize) b.resize(); offset(); draw2d(); },
        speed: function (x) { speed = x || 1; renderInfo(); },
        view2d: set2d,
        dispose: function () {
          if (disposed) return; disposed = true;
          offPort(); offTalk(); offPick(); offFrame(); offShift();
          waiters.splice(0).forEach(function (f) { f(); });
          clearTimeout(bannerT); clearTimeout(tileTimer);
          if (resultObs) resultObs.disconnect();
          if (bgpRoot) { bgpRoot.removeEventListener('click', onRootClick); bgpRoot.classList.remove('bgt-host'); Object.keys(plates).forEach(function (k) { var P = plates[k]; P.meta.remove(); P.bar.parentNode.remove(); P.btn.remove(); P.li.classList.remove('bgt-plate', 'bgt-out'); }); if (subEl) subEl.remove(); }
          if (hand) hand.dispose();
          if (backTex) backTex.dispose();
          if (tables[port.matchId] === api) delete tables[port.matchId];
          b.dispose(); el.remove();
        },
        stats: function () { var s = b.stats(); return { calls: s.calls, triangles: s.triangles, tiles: s.tiles, quality: W3D.quality, tier: W3D.Q && W3D.Q.tier }; },
        /** 測試用：畫面上每一格現在畫成什麼樣子（BGBoard3D 的外觀狀態）與棋子位置 */
        _probe: function () { var out = {}; tileDefs.forEach(function (t) { var i = b.tileInfo(t.tileId); out[t.tileId] = { owner: i.owner || null, level: i.level, built: !!i.built }; }); return { tiles: out, pieces: Object.assign({}, pieceAt), env: b.env, busy: busyNow(), log: logAll.map(function (x) { return x.text; }) }; },
        _screen: function (id) { var s = b.tileScreen(id), r = bhost.getBoundingClientRect(); return s ? { x: r.left + s.x, y: r.top + s.y, visible: s.visible } : null; }
      };
      tables[port.matchId] = api;
      return api;
    });
  }

  // ── AI 節奏：先等牌桌演完再想（只等時間，不碰亂數） ──
  function paced(gameId) {
    return function (obs, actions, c) {
      var t = obs && tables[obs.matchId];
      var w = t ? t.whenIdle(9000) : Promise.resolve();
      return w.then(function () {
        var A = root.BGAI, fn = A && A.policy.get('', 'project');
        return fn ? fn(obs, actions, c) : null;
      });
    };
  }

  /** 把這個牌桌接到一款已登錄的規則圖專案 */
  function attachProject(gameId) {
    var BG = root.BG;
    if (!BG || !BG.games) return false;
    var e = BG.games.get(gameId);
    if (!e || e.source !== 'project' || !(e.extra && e.extra.project)) return false;
    var first = !attached[gameId];
    attached[gameId] = true;
    if (first && root.BGAI && root.BGAI.policy) root.BGAI.policy.register(gameId, paced(gameId));
    if (e.mountTable !== mount) BG.games.attach(gameId, { mountTable: mount });
    return true;
  }

  var BGTable = { version: '1.0.0', mount: mount, attachProject: attachProject, logic: logic, _tables: tables };
  root.BGTable = BGTable;
  // 模板遊戲：載入時接上；模板晚一點才登錄的話，等 BG 的 games:change
  var AUTO = ['rose-nocturne'];
  function auto() { AUTO.forEach(function (id) { if (!attached[id]) attachProject(id); }); }
  auto();
  if (root.BG && root.BG.on) root.BG.on('games:change', function (ev) { if (ev && AUTO.indexOf(ev.id) >= 0 && !attached[ev.id]) attachProject(ev.id); });
  if (typeof module !== 'undefined' && module.exports) module.exports = BGTable;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
