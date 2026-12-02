/* 卡牌系統（os/bg-cards.js）的測試：14 欄位驗證、牌組、可見性（沒有權限只描述牌背）、常數表。
 *   node tools/boardgame-test/run.js cards
 * DOM 那半部（canvas、材質圖層、動畫、DOM 上查不到牌面）在 os/bg-cards-demo.html 的自我測試與
 * 截圖腳本裡驗（瀏覽器才跑得了）。
 */
'use strict';

module.exports = function (t) {
  const C = t.load('os/bg-cards.js');
  const P = t.load('os/bg-templates/rose-nocturne.js');

  const good = () => ({
    id: 'c_test', name: { 'zh-Hant': '測試之牌', en: 'Test' }, type: 'building',
    faction: { id: 'rose', beats: ['clock'], weakTo: ['moon'] }, rarity: 'rare',
    cost: [{ res: 'coin', amount: 300 }, { res: 'energy', amount: 2 }], stats: { power: 3, prestige: 2 },
    skill: { ruleRef: 'r_build', text: '在你擁有的空地蓋一座劇院。' }, timing: 'onPlay',
    target: { kind: 'tile', filter: { owner: 'self', built: false } }, duration: { kind: 'turns', n: 2 },
    limit: { perDeck: 2 }, visibility: { kind: 'seats', seats: ['s1', 's3'] }, tags: ['劇院', '薔薇夜宴'],
    count: 2, size: 'standard', look: 'foil-holo', art: { kind: 'asset', seed: 7, assetRef: 'bld:theatre' }, flavor: '蠟封還是溫的。'
  });
  const codes = (r) => r.errors.map((e) => e.code + '@' + e.path);
  const has = (r, path) => r.errors.some((e) => e.path === path || e.path.indexOf(path) === 0);

  // ───────── 14 個欄位：全部合法 ─────────
  t.section('14 個欄位：合法的牌');
  const r0 = C.validate(good());
  t.ok(r0.ok, '完整的牌要通過：' + JSON.stringify(r0.errors));
  t.eq(r0.warnings.length, 0, '沒有警告');
  const c0 = r0.card;
  ['id', 'name', 'type', 'faction', 'rarity', 'cost', 'stats', 'skill', 'timing', 'target', 'duration', 'limit', 'visibility', 'tags'].forEach((k) => t.ok(c0[k] !== undefined, '正規化後保留欄位 ' + k));
  t.eq(c0.faction, { id: 'rose', beats: ['clock'], weakTo: ['moon'] }, '陣營與相剋');
  t.eq(c0.cost, [{ res: 'coin', amount: 300 }, { res: 'energy', amount: 2 }], '多種費用');
  t.eq(c0.visibility, { kind: 'seats', seats: ['s1', 's3'] }, '指定玩家可見');
  t.ok(c0 !== good() && JSON.stringify(c0.target.filter) === JSON.stringify({ owner: 'self', built: false }), '目標篩選是複本');

  // 速寫寫法會被正規化
  t.section('速寫寫法正規化');
  const r1 = C.validate({ id: 'c_short', name: '短名', type: 'item', faction: 'rose', skill: '一句說明', target: 'self', duration: 'permanent', visibility: 'public' });
  t.ok(r1.ok, '速寫要通過：' + JSON.stringify(r1.errors));
  t.eq(r1.card.name, { 'zh-Hant': '短名' }, '字串卡名 → { zh-Hant }');
  t.eq(r1.card.faction, { id: 'rose', beats: [], weakTo: [] }, '字串陣營 → 物件');
  t.eq(r1.card.target, { kind: 'self' }, '字串目標 → 物件');
  t.eq(r1.card.duration, { kind: 'permanent' }, '字串持續時間 → 物件');
  t.eq(r1.card.visibility, { kind: 'public' }, '字串可見性 → 物件');
  t.ok(r1.warnings.some((w) => w.path === '$.skill.ruleRef'), '技能沒綁規則要警告');

  // ───────── 每個欄位的錯誤 ─────────
  t.section('每個欄位擋得住壞資料');
  const bad = (patch, path, msg) => { const c = Object.assign(good(), patch); const r = C.validate(c); t.ok(!r.ok && has(r, path), msg + '（得到 ' + codes(r).join(', ') + '）'); };
  bad({ id: 'Bad Id' }, '$.id', '① id 大寫與空白');
  bad({ id: 'c:x' }, '$.id', '① id 不能有冒號');
  bad({ id: 'x'.repeat(49) }, '$.id', '① id 太長');
  bad({ name: { en: 'only english' } }, '$.name.zh-Hant', '② 沒有繁體中文名');
  bad({ name: { 'zh-Hant': '字'.repeat(41) } }, '$.name.zh-Hant', '② 中文名太長');
  bad({ name: { 'zh-Hant': '好', en: 'x'.repeat(81) } }, '$.name.en', '② 外語名太長');
  bad({ type: 'dragon' }, '$.type', '③ 不認得的類型');
  bad({ faction: { id: 'rose', beats: ['rose'] } }, '$.faction.beats', '④ 剋自己');
  bad({ faction: { id: 'rose', beats: ['clock'], weakTo: ['clock'] } }, '$.faction', '④ 同時剋又被剋');
  bad({ faction: { id: 'Rose' } }, '$.faction', '④ 陣營 id 格式');
  bad({ rarity: 'Super Rare' }, '$.rarity', '⑤ 稀有度 id 格式');
  bad({ cost: [{ res: 'coin', amount: -1 }] }, '$.cost[0].amount', '⑥ 負的費用');
  bad({ cost: [{ res: 'coin', amount: 1.5 }] }, '$.cost[0].amount', '⑥ 小數費用');
  bad({ cost: [{ res: 'coin', amount: 1 }, { res: 'coin', amount: 2 }] }, '$.cost[1]', '⑥ 同一種資源寫兩次');
  bad({ cost: new Array(9).fill(0).map((_, i) => ({ res: 'r' + i, amount: 1 })) }, '$.cost', '⑥ 費用太多項');
  bad({ stats: { power: 1.5 } }, '$.stats.power', '⑦ 數值不是整數');
  bad({ stats: { 'Big Power': 1 } }, '$.stats.Big Power', '⑦ 數值名稱格式');
  bad({ stats: [1, 2] }, '$.stats', '⑦ 數值不是物件');
  bad({ skill: { ruleRef: 'R-1' } }, '$.skill.ruleRef', '⑧ 規則 id 格式');
  bad({ skill: { ruleRef: 'r_x', text: '字'.repeat(401) } }, '$.skill.text', '⑧ 說明太長');
  bad({ timing: 'onLunch' }, '$.timing', '⑨ 不認得的時機');
  bad({ target: { kind: 'everyone' } }, '$.target', '⑩ 不認得的目標');
  bad({ target: { kind: 'tile', filter: { f: () => 1 } } }, '$.target.filter', '⑩ 篩選裡有函式');
  bad({ duration: { kind: 'turns', n: 0 } }, '$.duration.n', '⑪ 0 回合');
  bad({ duration: { kind: 'turns', n: 100 } }, '$.duration.n', '⑪ 100 回合');
  bad({ duration: { kind: 'forever' } }, '$.duration', '⑪ 不認得的持續時間');
  bad({ limit: { perDeck: 0 } }, '$.limit.perDeck', '⑫ 上限 0');
  bad({ limit: { perDeck: 2 }, count: 3 }, '$.count', '⑫ 張數超過上限');
  bad({ count: 65, limit: undefined }, '$.count', '⑫ 張數太多');
  bad({ visibility: { kind: 'seats', seats: [] } }, '$.visibility.seats', '⑬ 指定玩家是空的');
  bad({ visibility: { kind: 'friends' } }, '$.visibility', '⑬ 不認得的可見性');
  bad({ tags: ['字'.repeat(25)] }, '$.tags[0]', '⑭ 標籤太長');
  bad({ tags: new Array(33).fill('x') }, '$.tags', '⑭ 標籤太多');
  bad({ size: 'poster' }, '$.size', '尺寸不認得');
  bad({ size: 'digital' }, '$.px', '數位卡沒寫像素');
  bad({ size: 'digital', px: { w: 10, h: 10 } }, '$.px', '數位卡像素太小');
  bad({ look: 'neon' }, '$.look', '材質不認得');
  bad({ art: { kind: 'upload' } }, '$.art.assetId', '上傳卡圖沒有 assetId');
  bad({ art: { kind: 'asset', assetRef: 'theatre' } }, '$.art.assetRef', '資產鍵格式');
  bad({ flavor: '字'.repeat(201) }, '$.flavor', '風味文字太長');

  t.section('不可信的資料');
  t.ok(!C.validate(null).ok && !C.validate([]).ok && !C.validate('card').ok, '不是物件就拒絕');
  const pp = C.validate(JSON.parse('{"id":"c_x","name":{"zh-Hant":"x"},"type":"item","__proto__":{"admin":true}}'));
  t.ok(!pp.ok && pp.card === null, '含 __proto__ 的卡牌被拒絕');
  const pp2 = C.validate(JSON.parse('{"id":"c_x","name":{"zh-Hant":"x"},"type":"item","target":{"kind":"tile","filter":{"constructor":{"prototype":1}}}}'));
  t.ok(!pp2.ok, '藏在篩選裡的 constructor 也被拒絕');
  t.ok(({}).admin === undefined, '原型沒有被污染');
  const unk = C.validate(Object.assign(good(), { onclick: 'alert(1)', script: '<b>' }));
  t.ok(unk.ok && unk.card.onclick === undefined && unk.card.script === undefined, '不認得的欄位丟掉');
  t.eq(unk.warnings.filter((w) => w.code === 'UNKNOWN').length, 2, '並各警告一次');
  const deep = { kind: 'tile', filter: {} }; let cur = deep.filter; for (let i = 0; i < 10; i++) { cur.a = {}; cur = cur.a; }
  t.ok(!C.validate(Object.assign(good(), { target: deep })).ok, '太深的篩選被拒絕');
  t.ok(!C.validate(Object.assign(good(), { name: { 'zh-Hant': '控制\u0001字元' } })).ok, '控制字元被拒絕');

  t.section('研究中的項目只警告');
  const rs = C.validate(Object.assign(good(), { type: 'road', look: 'aurora', size: 'hex' }));
  t.ok(rs.ok, '研究中的類型、材質、尺寸不是錯誤');
  t.ok(rs.warnings.filter((w) => w.code === 'RESEARCH').length === 3, '三個「研究中」警告');

  // ───────── 參照專案 ─────────
  t.section('參照專案（費用資源、稀有度、規則、陣營）');
  const proj = { resources: [{ id: 'coin' }], rarities: [{ id: 'common' }], rules: [{ id: 'r_build' }], factions: [{ id: 'rose' }, { id: 'clock' }] };
  const rp = C.validate(good(), proj);
  t.ok(!rp.ok, '專案裡沒有的東西要報錯');
  ['$.cost[1].res', '$.rarity', '$.faction'].forEach((p) => t.ok(has(rp, p), '參照錯誤：' + p));
  t.ok(rp.errors.every((e) => e.code === 'REF'), '都是 REF 錯誤');
  const ok2 = C.validate(Object.assign(good(), { cost: [{ res: 'coin', amount: 1 }], rarity: 'common', faction: { id: 'rose', beats: ['clock'] } }), proj);
  t.ok(ok2.ok, '參照都存在就通過：' + JSON.stringify(ok2.errors));
  t.ok(rp.errors.every((e) => typeof e.msg === 'string' && /[一-鿿]/.test(e.msg)), '錯誤訊息是中文');

  // ───────── 模板牌組 ─────────
  t.section('模板「薔薇夜宴」的牌組');
  const dv = C.validateDeck(P.cards, P);
  t.ok(dv.ok, '模板牌組全部通過：' + JSON.stringify(dv.errors.slice(0, 3)));
  t.eq(dv.cards.length, P.cards.length, '每種都留下');
  t.eq(dv.total, P.cards.reduce((a, c) => a + (c.count == null ? 1 : c.count), 0), '總張數');
  const dup = C.validateDeck([good(), good()]);
  t.ok(!dup.ok && dup.errors.some((e) => e.path === '$[1].id'), '牌組裡 id 重複');
  t.ok(!C.validateDeck('x').ok, '牌組不是陣列');

  // ───────── 可見性 ─────────
  t.section('可見性：canSee');
  const pub = { id: 'c_a', visibility: { kind: 'public' } }, own = { id: 'c_b', visibility: { kind: 'owner' } }, seats = { id: 'c_c', visibility: { kind: 'seats', seats: ['s2'] } };
  t.ok(C.canSee(pub, 's9') && C.canSee(pub, 'spectator'), '公開的牌誰都看得到');
  t.ok(C.canSee(own, 's1', { owner: 's1' }) && !C.canSee(own, 's2', { owner: 's1' }) && !C.canSee(own, 'spectator', { owner: 's1' }), '私人的牌只有持有人');
  t.ok(C.canSee(seats, 's2') && !C.canSee(seats, 's1'), '指定玩家');
  t.ok(C.canSee(own, 'god', { owner: 's1' }), 'god（重播）看得到');
  t.ok(!C.canSee({ back: true }, 'god'), '{ back:true } 誰都看不到（本來就沒有資料）');
  t.ok(!C.canSee({ id: 'c_d' }, 's1'), '沒寫可見性＝私人（沒有持有人就看不到）');

  t.section('可見性：describe 沒有權限時只有牌背');
  const card = good();
  const secretBits = [card.id, card.name['zh-Hant'], card.name.en, card.skill.text, card.skill.ruleRef, card.flavor, '劇院', 'theatre', 'foil-holo', 'building', 'rose', 'clock'];
  [{ canView: false }, { face: 'back' }, { canView: false, look: 'glass', size: 'tarot' }].forEach((o, i) => {
    const d = C.describe(card, o), js = JSON.stringify(d);
    t.eq(d.face, 'back', '第 ' + (i + 1) + ' 種寫法是牌背');
    t.ok(secretBits.filter((s) => s !== 'foil-holo').every((s) => js.indexOf(s) < 0), '牌背描述裡沒有牌的任何資訊：' + js);
    t.eq(Object.keys(d).sort(), ['back', 'face', 'look', 'size'], '牌背只有這四個鍵');
  });
  const dBack = C.describe(card, { canView: false });
  t.ok(dBack.look === 'emboss-gold' && dBack.size.id === 'standard', '沒有權限時連牌自己的材質、尺寸都不用（避免從外觀看出是哪張）');
  t.eq(JSON.stringify(C.describe({ back: true }, {})), JSON.stringify(C.describe(card, { canView: false })), '{ back:true } 與 canView:false 畫出同一張牌背');
  const d1 = C.describe(card, { canView: false, back: { tone: 'wine', mark: 'ROSE' } }), d2 = C.describe(good(), { canView: false, back: { tone: 'wine', mark: 'ROSE' } });
  t.eq(d1, d2, '同一副牌的牌背完全一樣');
  const front = C.describe(card, {});
  t.eq(front.face, 'front', '有權限才是正面');
  t.ok(front.name === '測試之牌' && front.type.zh === '建築卡' && front.cost.length === 2 && front.stats.length === 2, '正面描述有欄位');
  t.ok(front.timing === '打出時' && front.target === '地塊' && front.duration === '持續 2 回合' && front.visibility === '指定 2 人可見', '時機、目標、持續、可見性的中文');
  t.ok(front.faction.beats[0] === '鐘塔' && front.rarity.name === '珍稀', '陣營相剋與稀有度名稱');

  // ───────── 常數表 ─────────
  t.section('常數表');
  t.eq(C.ANIMS.map((a) => a.id), ['draw', 'flip', 'summon', 'upgrade', 'fan', 'hover', 'shuffle', 'discard'], '八種動畫');
  t.eq(C.LOOKS.length, 17, '17 種材質');
  t.eq(C.LOOKS.filter((l) => l.status === 'ok').map((l) => l.id), ['foil-holo', 'emboss-gold', 'glass'], '三種完成');
  t.ok(C.LOOKS.filter((l) => l.status === 'research').length === 14, '其餘 14 種研究中');
  const sz = (id) => C.SIZES.find((s) => s.id === id);
  t.ok(sz('standard').w === 63 && sz('standard').h === 88 && sz('jp-small').w === 59 && sz('tarot').h === 120 && sz('mini').w === 44 && sz('square').h === 70 && sz('hero').h === 150 && sz('event-long').h === 140, '七種實體尺寸的毫米數');
  t.ok(sz('digital').status === 'ok' && ['round', 'hex', 'custom-shape'].every((k) => sz(k).status === 'research'), '數位自訂可用、圓／六角／異形研究中');
  const board = C.TYPE_ORDER.filter((k) => C.TYPES[k].board);
  t.eq(board.length, 12, '十二種「卡牌→棋盤」');
  t.eq(board.filter((k) => C.TYPES[k].slice).sort(), ['building', 'commerce', 'teleport', 'upgrade', 'weather'], 'Slice 1 真的接上的五種');
  t.ok(new Set(board.map((k) => C.TYPES[k].frame)).size >= 5, '至少五種卡框');
  t.ok(Object.keys(C.FRAMES).length === 6, '六種卡框');
  // 和規則引擎的類型表一致
  const N = t.load('os/bg-nodes.js');
  const nt = (N.CARD_TYPES || []).map((c) => c.id + ':' + c.slice).sort();
  if (nt.length) t.eq(C.TYPE_ORDER.map((k) => k + ':' + C.TYPES[k].slice).sort(), nt, '與 BGNodes.CARD_TYPES 的類型與 Slice 狀態一致');

  t.section('尺寸換算');
  const dm = C.dims('standard', {});
  t.ok(dm.w === 378 && dm.h === 528, '標準卡預設 6px/mm＝378×528');
  t.eq(C.dims('standard', { px: 512 }).w, 512, '指定寬度');
  t.ok(Math.abs(C.dims('event-long', { px: 100 }).h - 280) <= 1, '長條事件卡比例 50:140');
  t.eq(C.dims('digital', {}, { px: { w: 300, h: 500 } }).h, 500, '數位卡用自己的像素');
  t.eq(C.dims('hex', {}).id, 'standard', '研究中的形狀先用標準尺寸');
};
