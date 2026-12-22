/* 俱樂部的目錄測試（os/bg-catalog.js）
 *   node tools/boardgame-test/run.js club
 * 檢查：九大類、使用者原文的 31 款逐字照錄＋原創工坊、狀態只用允許的字、「可遊玩」只看 BG.games、外部 App 的連結、類型參考的寫法。
 */
'use strict';

module.exports = function (t) {
  const E = t.load('os/bg-engine.js');
  global.BGEngine = E;
  const BG = t.load('os/bg-registry.js');
  BG._reset();
  const CAT = t.load('os/bg-catalog.js');
  // require 時 root.BG 不一定存在：明確 define 一次
  t.ok(CAT.define(BG), 'define(BG) 回傳 true');

  // 使用者原文（12-boardgame-spec.md §B.2 逐字）
  const SPEC = {
    card: ['UNO 類玩法', '花札', '拉密', '情書類推理', '爆炸貓類派對'],
    deduction: ['狼人殺', '阿瓦隆類玩法', '誰是臥底', '間諜猜詞'],
    party: ['大心臟', '傳情畫意', '兔兔跳跳', '字詞聯想', '真假問答'],
    bluff: ['騙子酒館類虛擬卡牌', '虛張聲勢', '秘密身份'],
    abstract: ['西洋棋', '象棋', '圍棋', '將棋', '五子棋', '黑白棋'],
    mystery: ['海龜湯', '劇本殺', '懸疑解謎'],
    rpg: ['TRPG', '原創世界冒險', '合作劇情'],
    economy: ['餘溫大富翁', '城市開發', '資源交易'],
    workshop: ['自訂規則、卡牌能力、棋盤地形與勝利條件']
  };

  t.section('九大類與 31 款');
  const cats = BG.catalog.categories().map((c) => c.id);
  t.eq(cats, Object.keys(SPEC), '九大類的 id 與順序');
  t.eq(BG.catalog.categories().map((c) => c.zh), ['卡牌', '身份推理', '派對遊戲', '心理博弈', '棋類', '劇情推理', '角色扮演', '經營競爭', '原創工坊'], '九大類的中文（原文）');
  let games = 0;
  Object.keys(SPEC).forEach((c) => {
    const names = CAT.LIST.filter((x) => x.category === c).map((x) => x.name);
    t.eq(names, SPEC[c], c + '：名稱逐字、順序照原文');
    if (c !== 'workshop') games += names.length;
  });
  t.eq(games, 32, '遊戲共 32 款（原文 31 款＋使用者追加的兔兔跳跳，不含原創工坊）');
  t.eq(CAT.LIST.length, 33, '目錄 33 項（32 款＋原創工坊）');
  const ids = CAT.LIST.map((x) => x.id);
  t.eq(new Set(ids).size, ids.length, 'id 不重複');
  t.ok(ids.every((id) => /^[a-z0-9_.-]+$/.test(id)), 'id 只用小寫英數字與 _ . -');
  t.eq(BG.catalog.list().length, 33, 'BG.catalog.list() 列得到全部');

  t.section('狀態老實');
  const OK = ['research', 'planned', 'building', 'prototype', 'external'];
  CAT.LIST.forEach((x) => t.ok(OK.indexOf(x.status) >= 0, x.name + ' 的狀態只能是 ' + OK.join('｜')));
  t.ok(!CAT.LIST.some((x) => 'playable' in x || x.status === 'playable'), '目錄裡沒有自稱可遊玩的條目');
  t.ok(BG.catalog.list().every((e) => !e.playable), '還沒有登錄任何遊戲時，沒有一項是可遊玩');
  t.eq(BG.catalog.get('gomoku').status, 'building', '五子棋：遊戲檔沒載入時是製作中');
  t.eq(BG.catalog.get('gomoku').aiLevel, 'L0', '沒登錄時 AI 等級是 L0');
  t.eq(BG.catalog.get('chess-go').aiLabel, '尚未支援 AI 操作', '沒有引擎的遊戲：尚未支援 AI 操作');
  CAT.LIST.filter((x) => x.status === 'research' || x.status === 'planned').forEach((x) => {
    t.ok(!x.seats && !x.minutes, x.name + '：沒有引擎就不編人數與時長');
    t.ok(!x.href, x.name + '：沒有引擎就沒有連結');
    t.ok(typeof x.hint === 'string' && x.hint.length > 0, x.name + '：有一句說明為什麼還不能玩');
  });

  t.section('外部 App');
  const ww = BG.catalog.get('werewolf'), ty = BG.catalog.get('tycoon');
  t.eq([ww.status, ww.href, ww.category], ['external', 'Werewolf.html#lobby', 'deduction'], '狼人殺 → Werewolf.html#lobby（獨立頁面）');
  t.eq([ty.status, ty.href, ty.category], ['external', 'Tycoon.html#board', 'economy'], '餘溫大富翁 → Tycoon.html#board（獨立頁面）');
  t.eq(BG.catalog.get('workshop').href, 'BoardWorkshop.html', '原創工坊 → 桌遊工坊');
  const cw = BG.catalog.get('chess-western');
  t.eq([cw.status, cw.href, cw.name], ['external', 'ChessClub.html', '西洋棋'], '西洋棋 → ChessClub.html（獨立頁面，名稱不變）');
  const hp = BG.catalog.get('party-hop');
  t.eq([hp.status, hp.href, hp.category, hp.name], ['external', 'Hop.html', 'party', '兔兔跳跳'], '兔兔跳跳 → Hop.html（派對遊戲，獨立頁面）');
  const dp = BG.catalog.get('party-draw');
  t.eq([dp.status, dp.href, dp.category], ['external', 'DrawParty.html', 'party'], '傳情畫意（傳話遊戲）→ DrawParty.html');
  const cx = BG.catalog.get('chess-xiangqi');
  t.eq([cx.status, cx.href, cx.name], ['external', 'XiangqiClub.html', '象棋'], '象棋 → XiangqiClub.html（獨立頁面，名稱不變）');

  t.section('可遊玩只看 BG.games');
  const fake = (id, cat) => ({
    manifest: { id, name: id, category: cat, minSeats: 2, maxSeats: 2, rulesVersion: id + '.v1', actionTypes: ['X'], estMinutes: [5, 15], difficulty: 2, publicInfo: ['棋盤'], privateInfo: [], ai: true, aiLevel: 'L3' },
    adapter: { manifest: null, setup: () => ({}), current: () => null, legal: () => [], apply: () => {}, view: () => ({ public: {} }), isOver: () => true, result: () => ({ winners: [], scores: {}, reason: 'X' }) }
  });
  BG.games.register(fake('gomoku', 'abstract'));
  t.eq(BG.catalog.get('gomoku').status, 'building', '登錄了但沒有牌桌畫面 → 製作中');
  BG.games.attach('gomoku', { mountTable: () => ({}) });
  const g = BG.catalog.get('gomoku');
  t.eq([g.status, g.playable, g.name, g.rulesVersion, g.aiLevel], ['playable', true, 'gomoku', 'gomoku.v1', 'L3'], '有牌桌畫面 → 可遊玩，詳情欄位改讀 manifest');
  t.eq(g.seats, [2, 2], '人數照 manifest');
  t.eq(BG.catalog.summary().filter((c) => c.id === 'abstract')[0].playable, 1, '分類摘要算得到可玩數');
  BG.games.register(Object.assign(fake('emberline', 'card'), {}));
  t.ok(BG.catalog.list({ category: 'card' }).some((e) => e.id === 'emberline'), '目錄外的原創遊戲登錄後也會出現在自己的分類');
  BG.games.remove('gomoku'); BG.games.remove('emberline');
  t.eq(BG.catalog.get('gomoku').status, 'building', '移除登錄後回到目錄寫的狀態');

  t.section('類型參考，不用商標');
  const BRAND = /Exploding Kittens|Avalon|Love ?Letter|Othello|Monopoly|Coup|Codenames|Dixit|Catan|Liar'?s Bar/i;
  CAT.LIST.forEach((x) => t.ok(!BRAND.test([x.en, x.blurb, x.hint].join(' ')), x.name + '：英文副標與說明不用商業桌遊的商標名'));

  t.section('視覺識別');
  Object.keys(SPEC).forEach((c) => {
    const L = CAT.CATEGORY_LOOK[c];
    t.ok(L && L.art && [0, 1, 2].indexOf(L.shelf) >= 0 && L.w > 0 && L.line, c + '：陳列櫃上有自己的物件、層板與寬度');
  });
  const arts = Object.keys(CAT.CATEGORY_LOOK).map((c) => CAT.CATEGORY_LOOK[c].art);
  t.eq(new Set(arts).size, 9, '九類九件不同的物件');
  BG._reset();
};
