/* 餘溫・桌遊工坊 模板遊戲「薔薇夜宴・城市夜話」（os/bg-templates/rose-nocturne.js）
 * 這個檔案 100% 是專案資料（ARCH.md d 節的格式）：沒有任何遊戲邏輯是寫死的程式。
 * 棋盤、卡牌、勝負、每一格會發生什麼，全部是規則節點圖，由 os/bg-rules.js 解譯；工坊（第二階段）打開它就能改。
 * 下面的小函式只是為了少打字地「產生資料」——跑完得到的是一份純 JSON（BGEngine.audit.jsonSafe 檢查過）。
 *
 * 世界觀與地名取自使用者自己寫的「薔薇夜宴」（os/Tycoon.html 的 Worlds.ROSE：四個分區、地名、事件文字）。
 * 載入後：window.BGTemplates['rose-nocturne'] = 專案；有 BGRules 與 BG 時自動向 BG.games 登錄（沒有牌桌畫面 → 目錄顯示「製作中」）。
 * Node：module.exports = 專案。
 */
(function (root) {
  'use strict';

  // ───────── 小工具（產生資料用） ─────────
  var A = { ctx: 'actor' };
  function lit(v) { return { lit: v }; }
  function ctx(k) { return { ctx: k }; }
  function prop(of, name) { return { prop: [of, name] }; }
  function cmp(op, a, b) { return { cmp: [op, a, b] }; }
  function and() { return { bool: ['and'].concat(Array.prototype.slice.call(arguments)) }; }
  function or() { return { bool: ['or'].concat(Array.prototype.slice.call(arguments)) }; }
  function coin(seat) { return { res: [seat || A, 'coin'] }; }
  /** 一條規則：nodes 依序串起來（每個節點的第一個輸出埠接到下一個），額外的邊用 extra 補 */
  function rule(id, name, nodes, o) {
    o = o || {};
    var list = nodes.map(function (n, i) { return { id: n[0], type: n[1], params: n[2] || {}, x: (o.xs && o.xs[i]) || i * 220, y: (o.ys && o.ys[i]) || 0 }; });
    var edges = [];
    (o.chain || []).forEach(function (e) { edges.push({ from: e[0], port: e[1], to: e[2] }); });
    return { id: id, name: name, enabled: true, trigger: list[0].id, nodes: list, edges: edges, priority: o.priority || 0, once: o.once || 'none', timing: 'after', note: o.note || undefined };
  }
  function e(from, port, to) { return [from, port, to]; }

  // ───────── 世界：薔薇夜宴（使用者原文的分區與地名） ─────────
  var DISTRICTS = [
    { id: 'd_opera', name: '薔薇劇院區', color: '#A33B5C', theme: 'rose', blurb: '天鵝絨帷幕後面，整座城市的夜晚從這裡開演。' },
    { id: 'd_clock', name: '古董鐘樓區', color: '#B49A69', theme: 'brass', blurb: '每一間店都藏著一隻還在走的舊懷錶。' },
    { id: 'd_manor', name: '永夜玫瑰莊園', color: '#7A3E66', theme: 'garden', blurb: '玫瑰在這裡從不凋謝，溫室的燈整夜亮著。' },
    { id: 'd_gallery', name: '午夜美術館區', color: '#5B4A7A', theme: 'ink', blurb: '閉館後的展間，畫框裡的人會輕輕轉過頭來。' }
  ];
  var RENT = [250, 400, 600, 850, 1150, 1500, 1900, 2400, 3000, 3700, 4500];   // 千分比 × 地價：等級 0…10 的租金（蓋得越高，停下來的人付得越多）
  function land(name, d, price, bld) {
    var rent = RENT.map(function (pm) { return Math.round(price * pm / 1000); });
    return { type: 'LAND', name: name, d: d, building: bld, props: { price: price, rent: rent, build: Math.round(price / 20) * 10 } };
  }
  /* 36 格環形道路：四個角是起點、噴泉、鐘樓密門、夜鶯長廊；每一邊一個分區。 */
  var RING = [
    { type: 'START', name: '玫瑰門', props: { salary: 300 }, assetRef: 'tile:start', blurb: '每次經過或停下，領取薪水 300。' },
    // 薔薇劇院區
    land('皇家歌劇院', 'd_opera', 120, 'bld:theatre'),
    land('古典音樂廳', 'd_opera', 130, 'bld:theatre'),
    { type: 'EVENT', name: '幕間插曲', d: 'd_opera', blurb: '抽一段夜裡的小插曲。' },
    land('戲服工作室', 'd_opera', 140, 'bld:workshop'),
    { type: 'STATION', name: '劇院馬車站', d: 'd_opera', building: 'bld:station', built: true, blurb: '付 40 搭馬車到下一個車站。' },
    land('音樂盒工坊', 'd_opera', 150, 'bld:workshop'),
    { type: 'SHOP', name: '劇院咖啡館', d: 'd_opera', building: 'bld:teahouse', built: true, props: { price: 160, income: 40, rent: 0 }, blurb: '可以買下；之後有人停在這裡，店主進帳。' },
    land('芭蕾舞學院', 'd_opera', 160, 'bld:manor'),
    { type: 'REST', name: '中央噴泉', props: { rest: 50 }, assetRef: 'tile:rest', blurb: '坐在噴泉邊歇一會兒，拿回 50。' },
    // 古董鐘樓區
    land('古董家具店', 'd_clock', 180, 'bld:antique'),
    { type: 'CHEST', name: '舊貨市場', d: 'd_clock', blurb: '翻一翻舊木箱：抽一張牌。' },
    land('鐘錶工坊', 'd_clock', 190, 'bld:clocktower'),
    land('珍本書店', 'd_clock', 200, 'bld:bookshop'),
    { type: 'STATION', name: '鐘樓馬車站', d: 'd_clock', building: 'bld:station', built: true, blurb: '付 40 搭馬車到下一個車站。' },
    land('古董拍賣行', 'd_clock', 210, 'bld:bank'),
    { type: 'SHOP', name: '留聲機商店', d: 'd_clock', building: 'bld:antique', built: true, props: { price: 160, income: 40, rent: 0 }, blurb: '可以買下；之後有人停在這裡，店主進帳。' },
    land('瓷器收藏館', 'd_clock', 220, 'bld:gallery'),
    { type: 'PORTAL', name: '鐘樓密門', props: {}, assetRef: 'tile:portal', blurb: '推開齒輪後面的門，會走到城市另一頭的地下展覽館。' },
    // 永夜玫瑰莊園
    land('薔薇溫室', 'd_manor', 240, 'bld:greenhouse'),
    land('貴族莊園', 'd_manor', 250, 'bld:manor'),
    { type: 'EVENT', name: '玫瑰迷宮', d: 'd_manor', blurb: '抽一段夜裡的小插曲。' },
    land('香水工坊', 'd_manor', 260, 'bld:workshop'),
    { type: 'STATION', name: '莊園馬車站', d: 'd_manor', building: 'bld:station', built: true, blurb: '付 40 搭馬車到下一個車站。' },
    land('古堡旅館', 'd_manor', 270, 'bld:inn'),
    { type: 'SHOP', name: '玻璃茶室', d: 'd_manor', building: 'bld:teahouse', built: true, props: { price: 160, income: 40, rent: 0 }, blurb: '可以買下；之後有人停在這裡，店主進帳。' },
    land('白色百合花房', 'd_manor', 280, 'bld:greenhouse'),
    { type: 'REST', name: '夜鶯長廊', props: { rest: 50 }, assetRef: 'tile:rest', blurb: '聽一首夜鶯的歌，拿回 50。' },
    // 午夜美術館區
    land('神秘美術館', 'd_gallery', 300, 'bld:gallery'),
    { type: 'CHEST', name: '私人收藏室', d: 'd_gallery', blurb: '收藏家留下的抽屜：抽一張牌。' },
    { type: 'PORTAL', name: '地下展覽館', d: 'd_gallery', assetRef: 'tile:portal', blurb: '樓梯盡頭是一扇門，會通回古董鐘樓的密室。' },
    land('雕塑展館', 'd_gallery', 320, 'bld:gallery'),
    { type: 'STATION', name: '美術館馬車站', d: 'd_gallery', building: 'bld:station', built: true, blurb: '付 40 搭馬車到下一個車站。' },
    land('畫室', 'd_gallery', 330, 'bld:workshop'),
    { type: 'SHOP', name: '藝術品交易所', d: 'd_gallery', building: 'bld:bank', built: true, props: { price: 160, income: 40, rent: 0 }, blurb: '可以買下；之後有人停在這裡，店主進帳。' },
    land('藝術圖書館', 'd_gallery', 340, 'bld:bookshop')
  ];
  function pos(i) {   // 10×10 的方形環：每邊 9 步
    if (i <= 9) return { x: i, z: 0 };
    if (i <= 18) return { x: 9, z: i - 9 };
    if (i <= 27) return { x: 27 - i, z: 9 };
    return { x: 0, z: 36 - i };
  }
  var TILE_ASSET = { START: 'tile:start', LAND: 'tile:land', SHOP: 'tile:shop', EVENT: 'tile:event', CHEST: 'tile:chest', STATION: 'tile:station', REST: 'tile:rest', PORTAL: 'tile:portal' };
  var tiles = RING.map(function (t, i) {
    var id = 't' + (i < 10 ? '0' : '') + i, nx = 't' + ((i + 1) % 36 < 10 ? '0' : '') + ((i + 1) % 36);
    var o = { tileId: id, districtId: t.d || undefined, type: t.type, position: { x: pos(i).x, z: pos(i).z, floor: 'f0', yaw: 0, zone: 'z0' }, adjacent: [{ to: nx, kind: 'road' }],
      ruleRef: 'tile:' + t.type, assetRef: t.assetRef || TILE_ASSET[t.type], name: t.name, blurb: t.blurb || undefined, props: t.props || {}, level: 0, maxLevel: t.type === 'LAND' ? 10 : 0,
      state: { built: !!t.built, revealed: true, flags: {}, asset: t.built ? t.building : undefined } };
    if (t.building) o.building = t.building;
    Object.keys(o).forEach(function (k) { if (o[k] === undefined) delete o[k]; });
    if (o.state.asset === undefined) delete o.state.asset;
    return o;
  });
  // 兩扇傳送門互相連著（portal 邊只是給畫面畫光帶；規則用「前方最近的傳送門」找到另一扇）
  tiles[18].adjacent.push({ to: 't30', kind: 'portal' });
  tiles[30].adjacent.push({ to: 't18', kind: 'portal' });

  // ───────── 卡牌（約 20 張；五種「卡牌改變棋盤」真的生效） ─────────
  function card(id, name, en, type, o) {
    return {
      id: id, name: { 'zh-Hant': name, en: en }, type: type, faction: { id: o.faction || 'rose', beats: [], weakTo: [] }, rarity: o.rarity || 'common',
      cost: o.cost ? [{ res: 'coin', amount: o.cost }] : [], stats: o.stats || {}, skill: { ruleRef: o.rule, text: o.text }, timing: 'onPlay',
      target: { kind: o.target || 'none' }, duration: o.duration || { kind: 'instant' }, limit: { perDeck: Math.max(4, o.count) }, visibility: { kind: 'owner' },
      tags: o.tags || ['薔薇夜宴'], count: o.count, size: 'standard', look: o.look || 'emboss-gold', art: { kind: o.asset ? 'asset' : 'procedural', seed: o.seed || 1, assetRef: o.asset || undefined }, flavor: o.flavor
    };
  }
  var CARDS = [
    card('c_permit', '建築許可', 'Building Permit', 'building', { count: 4, rule: 'r_card_build', stats: { level: 3 }, target: 'tile', asset: 'bld:theatre', look: 'emboss-gold', seed: 11,
      text: '選一塊你擁有的空地，蓋起它的建築，直接到第 3 級。', flavor: '市政廳的蠟封還是溫的。', tags: ['建築', '薔薇夜宴'] }),
    card('c_masterplan', '大師設計圖', 'Master Plan', 'building', { count: 1, rarity: 'rare', cost: 100, rule: 'r_card_build', stats: { level: 5 }, target: 'tile', asset: 'bld:clocktower', look: 'foil-holo', seed: 12, faction: 'clock',
      text: '付 100，在你擁有的空地蓋起建築，直接到第 5 級。', flavor: '鉛筆線條旁邊，有人用紅墨水畫了一朵玫瑰。', tags: ['建築', '設計'] }),
    card('c_renovate', '翻修工程', 'Renovation', 'upgrade', { count: 3, rule: 'r_card_upgrade', stats: { levels: 2 }, target: 'tile', asset: 'bld:workshop', look: 'emboss-gold', seed: 21,
      text: '你的一座建築升 2 級，換上更氣派的樣子。', flavor: '鷹架拆下的那天早上，街角的人都停下來看。', tags: ['升級'] }),
    card('c_landmark', '薔薇地標計畫', 'Rose Landmark', 'upgrade', { count: 1, rarity: 'epic', cost: 120, rule: 'r_card_upgrade', stats: { levels: 4 }, target: 'tile', asset: 'bld:manor', look: 'foil-holo', seed: 22, faction: 'manor',
      text: '付 120，你的一座建築升 4 級。', flavor: '從今晚起，這裡會出現在每一張明信片上。', tags: ['升級', '地標'] }),
    card('c_first_snow', '初雪', 'First Snow', 'weather', { count: 2, rule: 'r_card_snow', look: 'glass', seed: 31, duration: { kind: 'turns', n: 2 },
      text: '全城下雪兩輪：大家都待在室內，所有租金 ×1.25。', flavor: '煤氣燈的光暈裡，雪下得很安靜。', tags: ['天氣', '冬'] }),
    card('c_spring_rain', '春雨綿綿', 'Spring Rain', 'weather', { count: 1, rule: 'r_card_rain', look: 'glass', seed: 32, duration: { kind: 'turns', n: 2 },
      text: '連下兩輪的雨：街上沒什麼人，所有租金 ×0.8。', flavor: '雨水順著劇院的石獅子流下來。', tags: ['天氣', '春'] }),
    card('c_banquet_night', '夜宴之夜', 'Night of the Banquet', 'weather', { count: 2, rule: 'r_card_night', look: 'glass', seed: 33, duration: { kind: 'turns', n: 1 },
      text: '天色一下子暗了，全城點燈一輪：每間商店的收入 ×2。', flavor: '第十三聲鐘響之後，所有的窗都亮了。', tags: ['天氣', '夜'] }),
    card('c_carriage', '午夜馬車券', 'Midnight Carriage', 'teleport', { count: 2, rule: 'r_card_carriage', target: 'tile', asset: 'bld:station', look: 'emboss-gold', seed: 41,
      text: '選一個車站，直接搭馬車過去（停下的那格照常結算）。', flavor: '車夫沒有回頭，只是把韁繩輕輕一抖。', tags: ['傳送', '馬車'] }),
    card('c_moon_pass', '月光傳送卷', 'Moonlit Passage', 'teleport', { count: 1, rarity: 'rare', rule: 'r_card_moon', target: 'tile', look: 'foil-holo', seed: 42, faction: 'manor',
      text: '移動到永夜玫瑰莊園的任何一格。', flavor: '照著月光走，玫瑰會替你讓路。', tags: ['傳送', '莊園'] }),
    card('c_night_market', '夜市開張', 'Night Market', 'commerce', { count: 2, rule: 'r_card_market', asset: 'bld:teahouse', look: 'emboss-gold', seed: 51, duration: { kind: 'turns', n: 3 },
      text: '三輪之內，每間商店的收入 ×2。', flavor: '攤販把燈串一路掛到噴泉邊。', tags: ['商業'] }),
    card('c_sponsor', '商會贊助', 'Guild Sponsorship', 'commerce', { count: 1, rarity: 'rare', rule: 'r_card_sponsor', stats: { need_shop: 1 }, target: 'tile', asset: 'bld:bank', look: 'foil-holo', seed: 52, faction: 'clock', duration: { kind: 'permanent' },
      text: '選一間你的商店：之後每次進帳多 60（永久）。', flavor: '商會的信封上壓著一枚黃銅鐘印。', tags: ['商業', '商會'] })
  ];

  // ───────── 規則（全部是節點圖） ─────────
  var YOU_LAND = { tiles: { owner: 'self', built: false, type: 'LAND' } };
  var YOU_BUILT = { tiles: { owner: 'self', built: true, levelMax: { lit: 9 } } };
  var CARD = ctx('card');
  var RULES = [
    // 開局與回合
    rule('r_setup', '開局：每人兩張牌', [
      ['n1', 'on.gameStart'], ['n2', 'zone.deal', { from: 'deck', to: 'hand', n: lit(2) }], ['n3', 'log.write', { text: '薔薇夜宴開幕了。每位客人拿到兩張牌。' }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'next', 'n3')] }),
    rule('r_turn_reset', '新回合：可以再出一張牌', [
      ['n1', 'on.turnStart'], ['n2', 'var.set', { scope: 'seat', of: A, name: 'played', value: lit(0) }]
    ], { chain: [e('n1', 'then', 'n2')] }),
    rule('r_roll', '擲骰前進', [
      ['n1', 'on.action', { actionId: 'roll', label: '擲骰', type: 'ROLL_DICE', phases: ['roll'], isDefault: 1, group: '擲骰' }],
      ['n2', 'rand.roll', { die: 'd6', n: 2 }],
      ['n3', 'piece.move', { steps: ctx('sum') }],
      ['n4', 'phase.go', { phase: 'act' }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'next', 'n3'), e('n3', 'next', 'n4')], note: '兩顆 D6 由引擎擲；畫面上的骰子只演出這個點數。' }),
    rule('r_play', '出牌（每回合一張）', [
      ['n1', 'on.action', {
        actionId: 'play', label: '打出 {target}', type: 'PLAY_CARD', phases: ['roll', 'act'], group: '出牌',
        target: { kind: 'card', from: { zone: ['hand', A] } },
        enabledIf: cmp('eq', { var: ['seat', A, 'played'] }, lit(0)),
        targetIf: or(
          and(cmp('eq', prop(ctx('target'), 'type'), lit('building')), cmp('gt', { count: YOU_LAND }, lit(0))),
          and(cmp('eq', prop(ctx('target'), 'type'), lit('upgrade')), cmp('gt', { count: YOU_BUILT }, lit(0))),
          and(cmp('eq', prop(ctx('target'), 'type'), lit('commerce')), or(cmp('eq', prop(ctx('target'), 'stat:need_shop'), lit(0)), cmp('gt', { count: { tiles: { owner: 'self', type: 'SHOP' } } }, lit(0)))),
          cmp('eq', prop(ctx('target'), 'type'), lit('weather')),
          cmp('eq', prop(ctx('target'), 'type'), lit('teleport'))
        ),
        cost: [{ res: 'coin', amount: prop(ctx('target'), 'cost:coin') }]
      }],
      ['n2', 'var.set', { scope: 'seat', of: A, name: 'played', value: lit(1) }],
      ['n3', 'card.play', { card: ctx('target'), to: 'discard' }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'next', 'n3')], note: '付不起、或打出去沒有效果的牌，不會出現在可以按的行動裡。' }),
    rule('r_end', '結束回合', [
      ['n1', 'on.action', { actionId: 'end', label: '結束回合', type: 'END_TURN', phases: ['act'], isDefault: 1, group: '結束回合' }], ['n2', 'turn.end']
    ], { chain: [e('n1', 'then', 'n2')] }),

    // 地塊
    rule('r_start', '經過或停在玫瑰門：領薪水', [
      ['n1', 'on.pieceEnter', { tileType: 'START', mode: 'any' }],
      ['n2', 'res.add', { seat: A, res: 'coin', amount: prop('ctx:tile', 'prop:salary') }],
      ['n3', 'fx.anim', { target: A, anim: 'coins', ms: 600 }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'next', 'n3')] }),
    rule('r_land_buy', '停在沒人的地產：可以買', [
      ['n1', 'on.pieceEnter', { tileType: 'LAND', mode: 'land' }],
      ['n2', 'tile.is', { filter: { owner: 'none' } }],
      ['n3', 'cmp', { a: coin(), op: 'ge', b: prop('ctx:tile', 'price') }],
      ['n4', 'choice.confirm', { prompt: '要買下「{tile}」嗎？', yes: '買下', no: '先不要', default: 'no' }],
      ['n5', 'res.pay', { from: A, res: 'coin', amount: prop('ctx:tile', 'price'), onShort: 'fail' }],
      ['n6', 'tile.setOwner', { seat: A }],
      ['n7', 'fx.anim', { anim: 'bloom', ms: 700 }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'yes', 'n3'), e('n3', 'yes', 'n4'), e('n4', 'yes', 'n5'), e('n5', 'next', 'n6'), e('n6', 'next', 'n7')] }),
    rule('r_land_rent', '停在別人的地產：付租金', [
      ['n1', 'on.pieceEnter', { tileType: 'LAND', mode: 'land' }],
      ['n2', 'tile.is', { filter: { owner: 'other' } }],
      ['n3', 'res.pay', { from: A, to: prop('ctx:tile', 'owner'), res: 'coin', amount: prop('ctx:tile', 'rent'), onShort: 'allIn' }],
      ['n4', 'seat.out', { seat: A }],
      ['n5', 'log.write', { text: '{actor} 付不出「{tile}」的租金，離開了夜宴。' }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'yes', 'n3'), e('n3', 'short', 'n4'), e('n4', 'next', 'n5')], priority: 5 }),
    rule('r_land_expand', '停在自己的地產：可以擴建', [
      ['n1', 'on.pieceEnter', { tileType: 'LAND', mode: 'land' }],
      ['n2', 'tile.is', { filter: { owner: 'self', levelMax: lit(8) } }],
      ['n3', 'cmp', { a: coin(), op: 'ge', b: { op: ['mul', prop('ctx:tile', 'build'), lit(2)] } }],
      ['n4', 'choice.confirm', { prompt: '要擴建「{tile}」嗎？（升 2 級）', yes: '擴建', no: '先不要', default: 'no' }],
      ['n5', 'res.pay', { from: A, res: 'coin', amount: { op: ['mul', prop('ctx:tile', 'build'), lit(2)] }, onShort: 'fail' }],
      ['n6', 'tile.is', { filter: { built: true } }],
      ['n7', 'tile.setLevel', { mode: 'add', value: lit(2) }],
      ['n8', 'tile.build', { level: lit(2) }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'yes', 'n3'), e('n3', 'yes', 'n4'), e('n4', 'yes', 'n5'), e('n5', 'next', 'n6'), e('n6', 'yes', 'n7'), e('n6', 'no', 'n8')] }),
    rule('r_shop_buy', '停在沒人的商店：可以買', [
      ['n1', 'on.pieceEnter', { tileType: 'SHOP', mode: 'land' }],
      ['n2', 'tile.is', { filter: { owner: 'none' } }],
      ['n3', 'cmp', { a: coin(), op: 'ge', b: prop('ctx:tile', 'price') }],
      ['n4', 'choice.confirm', { prompt: '要買下「{tile}」嗎？', yes: '買下', no: '先不要', default: 'no' }],
      ['n5', 'res.pay', { from: A, res: 'coin', amount: prop('ctx:tile', 'price'), onShort: 'fail' }],
      ['n6', 'tile.setOwner', { seat: A }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'yes', 'n3'), e('n3', 'yes', 'n4'), e('n4', 'yes', 'n5'), e('n5', 'next', 'n6')] }),
    rule('r_shop_income', '有人停在商店：店主進帳', [
      ['n1', 'on.pieceEnter', { tileType: 'SHOP', mode: 'land' }],
      ['n2', 'tile.is', { filter: { owner: 'any' } }],
      ['n3', 'res.add', { seat: prop('ctx:tile', 'owner'), res: 'coin', amount: prop('ctx:tile', 'income') }],
      ['n4', 'fx.anim', { anim: 'coins', ms: 500 }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'yes', 'n3'), e('n3', 'next', 'n4')], priority: 4 }),
    rule('r_event', '事件：夜裡的小插曲', [
      ['n1', 'on.pieceEnter', { tileType: 'EVENT', mode: 'land' }],
      ['n2', 'rand.branch', { branches: [{ id: 'premiere', weight: 3 }, { id: 'candle', weight: 2 }, { id: 'bells', weight: 2 }, { id: 'salon', weight: 2 }, { id: 'gift', weight: 2 }, { id: 'moon', weight: 1 }] }],
      ['b1', 'res.add', { seat: A, res: 'coin', amount: lit(150) }], ['b1t', 'log.write', { text: '劇院首演大成功，{actor} 分到 150。' }],
      ['b2', 'res.pay', { from: A, res: 'coin', amount: lit(100), onShort: 'allIn' }], ['b2t', 'log.write', { text: '燭台打翻了，{actor} 賠了絲絨布料錢。' }],
      ['b3', 'piece.move', { steps: lit(3) }], ['b3t', 'log.write', { text: '鐘聲指引 {actor} 往前走了三格。' }],
      ['b4', 'loop.eachSeat', { order: 'fromActor' }], ['b4c', 'cmp', { a: ctx('it'), op: 'ne', b: A }], ['b4p', 'res.pay', { from: ctx('it'), to: A, res: 'coin', amount: lit(30), onShort: 'allIn' }], ['b4t', 'log.write', { text: '{actor} 辦了一場沙龍，每位客人付 30。' }],
      ['b5', 'card.draw', { seat: A, from: 'deck', to: 'hand', n: lit(1), refill: 'discard' }], ['b5t', 'log.write', { text: '神秘人塞給 {actor} 一張牌。' }],
      ['b6', 'loop.eachSeat', {}], ['b6a', 'res.add', { seat: ctx('it'), res: 'coin', amount: lit(50) }], ['b6t', 'log.write', { text: '月光下的宴會：所有人各得 50。' }]
    ], { chain: [e('n1', 'then', 'n2'),
      e('n2', 'premiere', 'b1'), e('b1', 'next', 'b1t'), e('n2', 'candle', 'b2'), e('b2', 'next', 'b2t'), e('b2', 'short', 'b2t'),
      e('n2', 'bells', 'b3'), e('b3', 'next', 'b3t'), e('n2', 'salon', 'b4'), e('b4', 'body', 'b4c'), e('b4c', 'yes', 'b4p'), e('b4', 'done', 'b4t'),
      e('n2', 'gift', 'b5'), e('b5', 'next', 'b5t'), e('b5', 'empty', 'b5t'), e('n2', 'moon', 'b6'), e('b6', 'body', 'b6a'), e('b6', 'done', 'b6t')] }),
    rule('r_chest', '寶箱：抽一張牌（手牌滿了就換成 80）', [
      ['n1', 'on.pieceEnter', { tileType: 'CHEST', mode: 'land' }],
      ['n2', 'zone.count', { zone: 'hand', seat: A, op: 'lt', n: lit(5) }],
      ['n3', 'card.draw', { seat: A, from: 'deck', to: 'hand', n: lit(1), refill: 'discard' }],
      ['n4', 'res.add', { seat: A, res: 'coin', amount: lit(80) }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'yes', 'n3'), e('n2', 'no', 'n4'), e('n3', 'empty', 'n4')] }),
    rule('r_station', '車站：付 40 搭馬車到下一站', [
      ['n1', 'on.pieceEnter', { tileType: 'STATION', mode: 'land' }],
      ['n2', 'has', { seat: A, res: 'coin', amount: lit(40) }],
      ['n3', 'choice.confirm', { prompt: '要付 40 搭馬車到下一個車站嗎？', yes: '搭車', no: '走路就好', default: 'no' }],
      ['n4', 'res.pay', { from: A, res: 'coin', amount: lit(40), onShort: 'fail' }],
      ['n5', 'piece.move', { to: { eval: ['nextOfType', ctx('tile'), lit('STATION')] }, via: 'walk', fireEnter: 1 }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'yes', 'n3'), e('n3', 'yes', 'n4'), e('n4', 'next', 'n5')], once: 'perTurn' }),
    rule('r_rest', '休息區：拿回 50', [
      ['n1', 'on.pieceEnter', { tileType: 'REST', mode: 'land' }], ['n2', 'res.add', { seat: A, res: 'coin', amount: prop('ctx:tile', 'prop:rest') }]
    ], { chain: [e('n1', 'then', 'n2')] }),
    rule('r_portal', '傳送門：走到另一扇門', [
      ['n1', 'on.pieceEnter', { tileType: 'PORTAL', mode: 'land' }],
      ['n2', 'fx.anim', { anim: 'sparkle', ms: 500 }],
      ['n3', 'piece.move', { to: { eval: ['nextOfType', ctx('tile'), lit('PORTAL')] }, via: 'teleport', fireEnter: 1 }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'next', 'n3')], once: 'perTurn', note: '同一個回合只傳送一次，所以不會在兩扇門之間來回。' }),

    // 卡牌效果（卡牌的 skill.ruleRef 指到這些規則）
    rule('r_card_build', '建築卡：在你的空地蓋建築', [
      ['n1', 'on.cardPlayed', { byRef: 1 }],
      ['n2', 'choice.pick', { prompt: '選一塊你擁有的空地蓋建築', from: YOU_LAND, default: 'first' }],
      ['n3', 'tile.build', { tile: ctx('picked'), level: prop(CARD, 'stat:level') }],
      ['n4', 'fx.camera', { to: ctx('picked'), ms: 700 }],
      ['n5', 'log.write', { text: '{actor} 在「{picked}」蓋起了新建築。' }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'next', 'n3'), e('n3', 'next', 'n4'), e('n4', 'next', 'n5')] }),
    rule('r_card_upgrade', '升級卡：建築升級', [
      ['n1', 'on.cardPlayed', { byRef: 1 }],
      ['n2', 'choice.pick', { prompt: '選一座你的建築升級', from: YOU_BUILT, default: 'first' }],
      ['n3', 'tile.setLevel', { tile: ctx('picked'), mode: 'add', value: prop(CARD, 'stat:levels') }],
      ['n4', 'fx.anim', { target: ctx('picked'), anim: 'sparkle', ms: 900 }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'next', 'n3'), e('n3', 'next', 'n4')] }),
    rule('r_card_snow', '天氣卡・初雪：租金 ×1.25 兩輪', [
      ['n1', 'on.cardPlayed', { byRef: 1 }],
      ['n2', 'env.set', { key: 'weather', value: 'snow' }],
      ['n3', 'mod.add', { id: 'weather', scope: 'global', stat: 'rent', op: 'mul', value: lit(1250), until: 'rounds', n: 2 }],
      ['n4', 'timer.turns', { id: 'weather', count: 2, unit: 'round' }],
      ['n5', 'fx.banner', { text: '初雪落下，整座城安靜了下來。' }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'next', 'n3'), e('n3', 'next', 'n4'), e('n4', 'next', 'n5')] }),
    rule('r_card_rain', '天氣卡・春雨：租金 ×0.8 兩輪', [
      ['n1', 'on.cardPlayed', { byRef: 1 }],
      ['n2', 'env.set', { key: 'weather', value: 'rain' }],
      ['n3', 'mod.add', { id: 'weather', scope: 'global', stat: 'rent', op: 'mul', value: lit(800), until: 'rounds', n: 2 }],
      ['n4', 'timer.turns', { id: 'weather', count: 2, unit: 'round' }],
      ['n5', 'fx.banner', { text: '春雨落在石板路上，街上沒什麼人。' }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'next', 'n3'), e('n3', 'next', 'n4'), e('n4', 'next', 'n5')] }),
    rule('r_weather_clear', '天氣放晴', [
      ['n1', 'on.timer', { timerId: 'weather' }], ['n2', 'env.set', { key: 'weather', value: 'clear' }], ['n3', 'log.write', { text: '天氣放晴了。' }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'next', 'n3')] }),
    rule('r_card_night', '天氣卡・夜宴之夜：入夜一輪，商店收入 ×2', [
      ['n1', 'on.cardPlayed', { byRef: 1 }],
      ['n2', 'env.set', { key: 'time', value: 'night' }],
      ['n3', 'mod.add', { id: 'night', scope: 'tileType', of: lit('SHOP'), stat: 'income', op: 'mul', value: lit(2000), until: 'rounds', n: 1 }],
      ['n4', 'timer.turns', { id: 'night', count: 1, unit: 'round' }],
      ['n5', 'fx.banner', { text: '第十三聲鐘響，全城的燈都亮了。' }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'next', 'n3'), e('n3', 'next', 'n4'), e('n4', 'next', 'n5')] }),
    rule('r_dawn', '天亮', [
      ['n1', 'on.timer', { timerId: 'night' }], ['n2', 'env.set', { key: 'time', value: 'day' }]
    ], { chain: [e('n1', 'then', 'n2')] }),
    rule('r_card_carriage', '傳送卡・午夜馬車：到任一車站', [
      ['n1', 'on.cardPlayed', { byRef: 1 }],
      ['n2', 'choice.pick', { prompt: '要搭馬車去哪一站？', from: { tiles: { type: 'STATION' } }, default: 'first' }],
      ['n3', 'piece.move', { to: ctx('picked'), via: 'teleport', fireEnter: 1 }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'next', 'n3')] }),
    rule('r_card_moon', '傳送卡・月光：到永夜玫瑰莊園', [
      ['n1', 'on.cardPlayed', { byRef: 1 }],
      ['n2', 'choice.pick', { prompt: '要去莊園的哪裡？', from: { tiles: { district: 'd_manor' } }, default: 'first' }],
      ['n3', 'piece.move', { to: ctx('picked'), via: 'teleport', fireEnter: 1 }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'next', 'n3')] }),
    rule('r_card_market', '商業卡・夜市：商店收入 ×2 三輪', [
      ['n1', 'on.cardPlayed', { byRef: 1 }],
      ['n2', 'mod.add', { id: 'market', scope: 'tileType', of: lit('SHOP'), stat: 'income', op: 'mul', value: lit(2000), until: 'rounds', n: 3 }],
      ['n3', 'fx.banner', { text: '夜市開張了，燈串一路掛到噴泉邊。' }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'next', 'n3')] }),
    rule('r_card_sponsor', '商業卡・商會贊助：你的商店收入 +60', [
      ['n1', 'on.cardPlayed', { byRef: 1 }],
      ['n2', 'choice.pick', { prompt: '選一間你的商店', from: { tiles: { owner: 'self', type: 'SHOP' } }, default: 'first' }],
      ['n3', 'mod.add', { scope: 'tile', of: ctx('picked'), stat: 'income', op: 'add', value: lit(60), until: 'permanent' }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'next', 'n3')] }),

    // 勝負
    rule('r_goal', '勝利：總資產先到目標', [
      ['n1', 'on.turnEnd'],
      ['n2', 'cmp', { a: { eval: ['netWorth', A] }, op: 'ge', b: { var: ['game', null, 'goal'] } }],
      ['n3', 'end.win', { winners: { list: [A] }, reason: '總資產最先達到目標' }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'yes', 'n3')] }),
    rule('r_last_one', '勝利：只剩一位', [
      ['n1', 'on.seatOut'],
      ['n2', 'cmp', { a: { sys: 'alive' }, op: 'le', b: lit(1) }],
      ['n3', 'end.win', { winners: { seats: { alive: true } }, reason: '其他客人都離開了夜宴' }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'yes', 'n3')] }),
    rule('r_last_round', '最後一輪結束：比總資產', [
      ['n1', 'on.roundEnd'],
      ['n2', 'cmp', { a: ctx('round'), op: 'ge', b: { sys: 'maxRounds' } }],
      ['n3', 'end.rank', { by: { eval: ['netWorth', ctx('it')] }, reason: '夜宴落幕，比較總資產' }]
    ], { chain: [e('n1', 'then', 'n2'), e('n2', 'yes', 'n3')] })
  ];

  var project = {
    schemaVersion: 1,
    manifest: {
      id: 'rose-nocturne', name: '薔薇夜宴・城市夜話', nameEn: 'Rose Nocturne', category: 'economy', direction: 'property', rulesVersion: 'rose-nocturne.v1', gameVersion: '1.0.0',
      estMinutes: [25, 45], difficulty: 2, publicInfo: ['棋盤與每一格的建築', '每位玩家的金幣與總資產', '天氣、時間與商店加成', '棄牌區'], privateInfo: ['自己的手牌'],
      voice: false, aiLevel: 'L3', dice: 'uniform', maxRounds: 20, maxActions: 3000, currency: 'coin',
      blurb: '在薔薇夜宴的環城道路上買地、蓋屋、用卡牌改變整座城：下一場初雪、點亮夜市，讓自己的街區先繁華起來。'
    },
    seats: { min: 2, max: 4, list: [
      { id: 's1', name: '玫瑰', color: '#C96A5A' }, { id: 's2', name: '黃銅', color: '#C9AE7C' }, { id: 's3', name: '鼠尾草', color: '#8FA487' }, { id: 's4', name: '夜藍', color: '#6E7FA8' }
    ] },
    phases: [{ id: 'roll', name: '擲骰', actions: ['roll', 'play'] }, { id: 'act', name: '行動', actions: ['play', 'end'] }],
    resources: [{ id: 'coin', name: '金幣', icon: 'coin', init: 1500, min: 0, max: 999999, visible: 'public', kind: 'currency' }],
    variables: [
      { id: 'played', name: '本回合已出牌', scope: 'seat', type: 'int', init: 0, min: 0, max: 9, visible: 'public' },
      { id: 'goal', name: '目標總資產', scope: 'game', type: 'int', init: 3000, min: 1000, max: 99999, visible: 'public' }
    ],
    zones: [
      { id: 'deck', name: '牌庫', kind: 'deck', owner: 'shared', visibility: 'hidden', ordered: true, capacity: 200 },
      { id: 'hand', name: '手牌', kind: 'hand', owner: 'perSeat', visibility: 'owner', ordered: false, capacity: 5 },
      { id: 'discard', name: '棄牌區', kind: 'discard', owner: 'shared', visibility: 'public', ordered: true, capacity: 200 }
    ],
    dice: [{ id: 'd6', name: '六面骰', sides: 6, faces: ['1', '2', '3', '4', '5', '6'], weights: null }],
    rarities: [{ id: 'common', name: '平凡', color: '#BDB9A6', weight: 70 }, { id: 'rare', name: '珍稀', color: '#C9AE7C', weight: 25 }, { id: 'epic', name: '傳說', color: '#D69D8E', weight: 5 }],
    cards: CARDS,
    pieces: [
      { id: 'pawn_cat', name: '黑貓', kind: 'animal', assetRef: 'pawn:cat', owner: 'seat' },
      { id: 'pawn_rabbit', name: '白兔', kind: 'animal', assetRef: 'pawn:rabbit', owner: 'seat' },
      { id: 'pawn_fox', name: '狐狸', kind: 'animal', assetRef: 'pawn:fox', owner: 'seat' },
      { id: 'pawn_bear', name: '小熊', kind: 'animal', assetRef: 'pawn:bear', owner: 'seat' }
    ],
    boards: [{ id: 'rose_ring', name: '薔薇夜宴・環城道路', shape: 'ring', floors: [{ id: 'f0', name: '地面', y: 0 }], districts: DISTRICTS, zones: [{ id: 'z0', floor: 'f0', bbox: [0, 0, 9, 9] }], tiles: tiles, portals: [], subBoards: [] }],
    env: { time: 'day', weather: 'clear', season: 'spring', festival: null, options: { time: ['day', 'dusk', 'night'], weather: ['clear', 'rain', 'snow', 'fog'], season: ['spring', 'summer', 'autumn', 'winter'], festival: ['rose_night'] } },
    statuses: [],
    rules: RULES,
    meta: {
      author: '餘溫', createdWith: 'warmth-workshop', templateId: 'rose-nocturne', notes: '地名與分區取自「薔薇夜宴」世界企劃。',
      howto: [
        { title: '每一回合', text: '先擲兩顆骰子前進；停下的那一格會發生事情。之後可以出一張牌，再結束回合。每回合最多出一張牌（擲骰前後都可以）。' },
        { title: '地產與建築', text: '停在沒人的地產可以買下；停在自己的地產可以花錢擴建（升 2 級）。建築有六個看得出來的階段，等級越高，別人停下時付的租金越多。' },
        { title: '卡牌改變城市', text: '建築卡在你的空地蓋房子、升級卡讓建築升級、天氣卡讓全城下雪或入夜（租金與商店收入跟著變）、傳送卡把你送到車站或莊園、商業卡讓商店收入翻倍。' },
        { title: '怎麼贏', text: '回合結束時總資產（金幣＋你擁有的地與建築）先到 3,000 的人獲勝；或其他人都付不出租金離開；或第 20 輪結束時總資產最高。' }
      ]
    }
  };
  function strip(v) {   // 把 undefined 拿掉，得到純 JSON
    return JSON.parse(JSON.stringify(v));
  }
  project = strip(project);

  if (typeof module !== 'undefined' && module.exports) module.exports = project;
  if (root) {
    root.BGTemplates = root.BGTemplates || {};
    root.BGTemplates['rose-nocturne'] = project;
    if (root.BGRules && root.BG && root.BG.games && !(typeof module !== 'undefined' && module.exports)) {
      try { root.BGRules.register(project); } catch (err) { if (root.console) root.console.error('rose-nocturne 登錄失敗：', err && err.message); }
    }
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
