// 永夜圓桌 ETERNAL NIGHT：規則引擎＋AI 測試。用法：node tools/eternal-test/run.js [每種設定模擬幾局，預設 60]
'use strict';
const path = require('path');
const E = require(path.join(__dirname, '../../os/eternal-engine.js'));
let AI = null; try { AI = require(path.join(__dirname, '../../os/eternal-ai.js')); } catch (e) { if (!/Cannot find module/.test(e.message)) throw e; }
let L = null; try { L = require(path.join(__dirname, '../../os/eternal-lines.js')); } catch (e) { L = null; }
const N = +process.argv[2] || 60;

let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) pass++; else { fail++; console.log('✗ ' + msg); } }
function eq(a, b, msg) { ok(JSON.stringify(a) === JSON.stringify(b), msg + '（得到 ' + JSON.stringify(a) + '，應為 ' + JSON.stringify(b) + '）'); }
function rngOf(seed) { let t = seed >>> 0; return function () { t = (t + 0x6D2B79F5) >>> 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
function A(s, seat, a) { const r = E.apply(s, seat, a); if (!r.ok) console.log('   動作失敗', seat, JSON.stringify(a), r.code, s.phase); return r; }
function seatsOf(s, role) { const o = []; s.roles.forEach((r, i) => { if (r === role) o.push(i); }); return o; }
function nightSeats(s) { const o = []; s.sides.forEach((x, i) => { if (x === 'night') o.push(i); }); return o; }
function dawnSeats(s) { const o = []; s.sides.forEach((x, i) => { if (x === 'dawn') o.push(i); }); return o; }

// 把目前的階段用簡單的方式推進：選人→選前幾個、發言→跳過、投票→全贊成、任務→依參數
function drive(s, o) {
  o = o || {};
  const fail = o.fail || (() => false);
  let guard = 0;
  while (s.phase !== 'over' && guard++ < 400) {
    if (o.stopAt && o.stopAt(s)) return;
    const ph = s.phase;
    if (ph === 'pick' || ph === 'pick2') { const P = s.pick; const t = (o.team ? o.team(s) : null) || []; const pickT = t.filter((x) => P.fixed.indexOf(x) < 0).slice(0, P.count); for (let k = 0; pickT.length < P.count && k < s.n; k++) if (pickT.indexOf(k) < 0 && P.fixed.indexOf(k) < 0) pickT.push(k); const r = E.apply(s, P.by, { t: 'pick', team: pickT }); if (!r.ok) { E.apply(s, -1, { t: 'timeout' }); } }
    else if (ph === 'speak') { const w = s.pass.order[s.pass.idx]; A(s, w, s.pass.oath === w || o.say ? { t: 'say', text: w + ' 號覺得這隊可以' } : { t: 'pass' }); }
    else if (ph === 'free') A(s, -1, { t: 'endTalk' });
    else if (ph === 'vote') { for (let i = 0; i < s.n && s.phase === 'vote'; i++) A(s, i, { t: 'vote', approve: o.approve ? o.approve(s, i) : true }); }
    else if (ph === 'quest') { const team = s.team.slice(); team.forEach((i) => { if (s.phase === 'quest') A(s, i, { t: 'quest', success: s.sides[i] === 'dawn' ? true : !fail(s, i) }); }); }
    else if (ph === 'mark') { for (let i = 0; i < s.n && s.phase === 'mark'; i++) A(s, i, { t: 'mark', target: (i + 1) % s.n }); }
    else if (ph === 'note') { for (let i = 0; i < s.n && s.phase === 'note'; i++) A(s, i, { t: 'note', text: '筆記' + i }); }
    else if (ph === 'judge') { A(s, s.judgeSeat, { t: 'guess', target: o.guess ? o.guess(s) : dawnSeats(s)[0] }); }
    else break;
  }
}

// ───────── 人數配比與身份 ─────────
(function () {
  const want = { 5: [3, 2], 6: [4, 2], 7: [4, 3], 8: [5, 3], 9: [6, 3], 10: [6, 4] };
  for (let n = 5; n <= 10; n++) {
    const r = E.defaultRoles(n, {});
    const d = r.filter((x) => E.ROLES[x].side === 'dawn').length, k = r.length - d;
    eq([d, k], want[n], n + ' 人：晨曦／永夜＝規格');
    ok(E.checkRoles(n, r).ok, n + ' 人：預設配置通過檢查');
    const rh = E.defaultRoles(n, { herald: true });
    ok(rh.indexOf('herald') >= 0 && E.checkRoles(n, rh).ok, n + ' 人：加入黎明信使仍合規');
  }
  eq(E.defaultRoles(5, {}), ['prophet', 'keeper', 'knight', 'judge', 'witch'], '5 人預設身份');
  eq(E.defaultRoles(10, {}).filter((x) => E.ROLES[x].side === 'night'), ['judge', 'witch', 'sovereign', 'ghost'], '10 人永夜：裁決者、魔女、君主、幽靈');
  eq(E.SIZES[7], [2, 3, 3, 4, 4], '7 人任務人數');
  eq(E.SIZES[6], [2, 3, 4, 3, 4], '6 人任務人數');
  eq(E.SIZES[9], [3, 4, 4, 5, 5], '9 人任務人數');
  const deck = Object.keys(E.DECK).reduce((a, k) => a + E.DECK[k], 0);
  eq(deck, 14, '身份牌共 14 張（晨曦 8、永夜 6）');
  eq(Object.keys(E.DECK).filter((k) => E.ROLES[k].side === 'dawn').reduce((a, k) => a + E.DECK[k], 0), 8, '晨曦身份牌 8 張');
  eq(E.EVENTS.length, 24, '事件卡 24 張');
  eq(E.EVENTS.map((e) => e.code).join(','), Array.from({ length: 24 }, (_, i) => 'E' + String(i + 1).padStart(2, '0')).join(','), '事件編號 E01～E24');
  eq(E.QUESTS.map((q) => q.name), ['迷霧森林', '倒影宮殿', '沉眠教堂', '失序鐘塔', '永夜王座'], '五座星燈名稱');
  ok(!E.checkRoles(5, ['prophet', 'keeper', 'knight', 'witch', 'apostle']).ok, '有預言者沒有裁決者：不合規');
  ok(!E.checkRoles(5, ['prophet', 'knight', 'knight', 'judge', 'judge']).ok, '同一張牌超過牌庫：不合規');
  ok(!E.checkRoles(6, ['prophet', 'keeper', 'knight', 'judge', 'witch', 'apostle']).ok, '陣營比例不對：不合規');
  ok(E.checkRoles(5, ['knight', 'knight', 'knight', 'apostle', 'apostle']).ok, '全普通身份（沒有預言者與裁決者）也合規');
  let threw = false; try { E.create({ n: 4 }); } catch (e) { threw = true; } ok(threw, '4 人不能開');
  threw = false; try { E.create({ n: 11 }); } catch (e) { threw = true; } ok(threw, '11 人不能開');
})();

// ───────── 開局情報 ─────────
(function () {
  for (let seed = 1; seed <= 40; seed++) {
    for (let n = 5; n <= 10; n++) {
      const s = E.create({ n, mode: 'chaos', seed: seed * 31 + n });
      const night = nightSeats(s);
      s.roles.forEach((role, i) => {
        const intel = s.intel[i].map((x) => x.seat).sort((a, b) => a - b);
        if (role === 'prophet') eq(intel, night.filter((j) => s.roles[j] !== 'sovereign'), n + ' 人 seed ' + seed + '：預言者看到永夜（君主除外、幽靈看得到）');
        else if (role === 'keeper') eq(intel, s.roles.map((r, j) => (r === 'prophet' || r === 'witch') ? j : -1).filter((j) => j >= 0), n + ' 人：守燈人看到預言者與魔女');
        else if (role === 'ghost') eq(intel, [], '幽靈什麼都不知道');
        else if (s.sides[i] === 'night') eq(intel, night.filter((j) => j !== i && s.roles[j] !== 'ghost'), '永夜成員互相認識（幽靈除外）');
        else eq(intel, [], E.ROLES[role].zh + '沒有開局情報');
      });
    }
  }
  // 發牌事件只給本人
  const s = E.create({ n: 7, mode: 'classic', seed: 7 });
  const deals = s.boot.filter((e) => e.t === 'deal');
  eq(deals.length, 7, '7 張身份牌各發一次');
  deals.forEach((e) => {
    const mine = E.redact(e, e.seat), other = E.redact(e, (e.seat + 1) % 7);
    ok(mine.role === s.roles[e.seat], '本人看得到自己的身份');
    ok(other.role === undefined && other.intel === undefined, '別人看不到這張牌');
  });
  // view 不洩漏
  for (let i = 0; i < 7; i++) {
    const v = E.view(s, i);
    v.seats.forEach((x, k) => { if (k !== i) ok(x.role === undefined && x.side === undefined, '座位 ' + i + ' 看不到座位 ' + k + ' 的身份'); });
    ok(v.me.role === s.roles[i], '座位 ' + i + ' 看得到自己');
  }
  const sp = E.view(s, -1); ok(sp.me === null && sp.seats.every((x) => x.role === undefined), '觀戰者看不到身份');
  // 自選身份
  const f = E.create({ n: 8, mode: 'classic', seed: 9, fixed: { 3: 'prophet' } });
  eq(f.roles[3], 'prophet', '自選身份：3 號拿到預言者');
  const f2 = E.create({ n: 8, mode: 'classic', seed: 9, fixed: { 3: 'herald' } });
  ok(f2.roles[3] !== 'herald', '經典模式沒有信使：自選無效就隨機');
})();

// ───────── 基本流程：選人、投票、任務、星燈 ─────────
(function () {
  const s = E.create({ n: 5, mode: 'classic', seed: 3, leader: 0 });
  eq(s.phase, 'pick', '開局直接進入隊長選人');
  eq(s.pick.by, 0, '指定的隊長');
  eq(E.legal(s, 0), ['pick'], '隊長能選人');
  eq(E.legal(s, 1), [], '其他人沒事做');
  ok(!E.apply(s, 1, { t: 'pick', team: [1, 2] }).ok, '不是隊長不能選');
  eq(E.apply(s, 0, { t: 'pick', team: [0, 1, 2] }).code, 'size', '人數不對');
  eq(E.apply(s, 0, { t: 'pick', team: [0, 0] }).code, 'bad-team', '重複的人');
  eq(E.apply(s, 0, { t: 'pick', team: [0, 9] }).code, 'bad-team', '座位超出範圍');
  ok(A(s, 0, { t: 'pick', team: [0, 1] }).ok, '隊長選 0、1');
  eq(s.phase, 'speak', '選完進入發言');
  eq(s.pass.order, [0, 1, 2, 3, 4], '發言從隊長開始順時針');
  eq(E.apply(s, 1, { t: 'pass' }).code, 'turn', '還沒輪到');
  eq(E.apply(s, 0, { t: 'say', text: '   ' }).code, 'empty', '空白發言要用 pass');
  A(s, 0, { t: 'say', text: '我選自己和 1 號' });
  for (let i = 1; i < 5; i++) A(s, i, { t: 'pass' });
  eq(s.phase, 'free', '補充發言');
  A(s, 3, { t: 'talk', text: '我覺得可以' });
  eq(E.apply(s, 3, { t: 'talk', text: '再一句' }).code, 'turn', '補充發言名額用完');
  A(s, -1, { t: 'endTalk' });
  eq(s.phase, 'vote', '進入投票');
  A(s, 0, { t: 'vote', approve: true }); A(s, 1, { t: 'vote', approve: true });
  eq(E.apply(s, 1, { t: 'vote', approve: false }).code, 'turn', '不能重投');
  const v2 = E.view(s, 2); eq(v2.vote.done, [0, 1], '看得到誰投了，看不到投什麼');
  ok(v2.me.ballot === undefined, '自己還沒投');
  A(s, 2, { t: 'vote', approve: false }); A(s, 3, { t: 'vote', approve: false });
  const r = A(s, 4, { t: 'vote', approve: false });
  const t = r.events.find((e) => e.t === 'tally');
  eq([t.approve, t.reject, t.approved], [2, 3, false], '2 贊成 3 反對：否決');
  ok(t.votes && t.votes[0] === true && t.votes[4] === false, '公開投票：看得到每個人的票');
  eq(s.leader, 1, '王冠交給下一位');
  eq(s.attempt, 2, '第二次提案');
  eq(s.phase, 'pick', '回到選人');
  // 過半才通過：5 人 3 票
  A(s, 1, { t: 'pick', team: [1, 2] });
  drive(s, { stopAt: (x) => x.phase === 'vote' });
  [true, true, true, false, false].forEach((b, i) => A(s, i, { t: 'vote', approve: b }));
  eq(s.phase, 'quest', '3 贊成 2 反對：出發');
  const dawnMember = s.team.find((i) => s.sides[i] === 'dawn');
  if (dawnMember != null) eq(E.apply(s, dawnMember, { t: 'quest', success: false }).code, 'dawn-must-succeed', '晨曦只能交成功');
  const outsider = [0, 3, 4].find((i) => s.team.indexOf(i) < 0);
  eq(E.apply(s, outsider, { t: 'quest', success: true }).code, 'turn', '不在隊上不能交');
  let last;
  s.team.forEach((i) => { last = A(s, i, { t: 'quest', success: s.sides[i] === 'dawn' }); });
  const res = last.events.find((e) => e.t === 'result');
  const nightIn = s.results[0].team.filter((i) => s.sides[i] === 'night').length;
  eq(res.fails, nightIn, '失敗張數＝隊上永夜交的失敗牌');
  eq(res.ok, nightIn === 0, '一張失敗就熄滅（第一座）');
  ok(res.cards.length === 2 && res.seat === undefined, '只公布張數，不公布誰交的');
  eq(s.q, 1, '下一座星燈');
  eq(s.attempt, 1, '提案次數重算');
  eq(s.leader, 2, '出發後王冠也交給下一位');
  const v = E.view(s, 0); ok(v.results[0].plays === undefined, '遊戲中看不到誰交了什麼');
})();

// ───────── 連續否決五次＝永夜勝 ─────────
(function () {
  const s = E.create({ n: 6, mode: 'classic', seed: 5, leader: 2 });
  for (let k = 0; k < 5; k++) {
    drive(s, { stopAt: (x) => x.phase === 'vote' });
    eq(s.attempt, k + 1, '第 ' + (k + 1) + ' 次提案');
    for (let i = 0; i < 6; i++) if (s.phase === 'vote') A(s, i, { t: 'vote', approve: i < 3 });
  }
  eq([s.phase, s.winner, s.why], ['over', 'night', 'rejects'], '6 人 3 比 3 不算過半，連續否決五次永夜勝');
  eq(s.ending, 'rejects', '結局：失序圓桌');
})();

// ───────── 第四座星燈兩張失敗牌（7 人以上） ─────────
(function () {
  for (const n of [7, 8, 10]) {
    const s = E.create({ n, mode: 'classic', seed: 11 + n, leader: 0 });
    const night = nightSeats(s), dawn = dawnSeats(s);
    // 前三座：一成一敗一成
    const plan = [true, false, true];
    for (let q = 0; q < 3; q++) {
      const want = plan[q];
      drive(s, { team: () => want ? dawn.slice(0, s.sizes[s.q]) : [night[0]].concat(dawn).slice(0, s.sizes[s.q]), fail: () => true, stopAt: (x) => x.q !== q || x.phase === 'over' });
    }
    eq([s.q, successes(s), failures(s)], [3, 2, 1], n + ' 人：來到第四座（二成一敗）');
    eq(E.view(s, 0).needFails, 2, n + ' 人第四座要兩張失敗');
    // 只有一個永夜交失敗 → 仍然點亮
    drive(s, { team: () => [night[0]].concat(dawn).slice(0, s.sizes[3]), fail: () => true, stopAt: (x) => x.q !== 3 || x.phase === 'over' || x.phase === 'judge' });
    const r = s.results[3];
    eq([r.fails, r.ok], [1, true], n + ' 人第四座一張失敗仍成功');
    eq(s.phase, 'judge', '三盞點亮 → 終幕裁決');
  }
  function successes(s) { return s.results.filter((r) => r.ok).length; }
  function failures(s) { return s.results.filter((r) => !r.ok).length; }
  const s6 = E.create({ n: 6, mode: 'classic', seed: 2 }); eq(s6.twoFail, -1, '6 人沒有兩張失敗規則');
})();

// ───────── 終幕裁決 ─────────
(function () {
  for (const right of [true, false]) {
    const s = E.create({ n: 8, mode: 'classic', seed: right ? 101 : 102 });
    const dawn = dawnSeats(s), prophet = s.roles.indexOf('prophet');
    drive(s, { team: (x) => dawn.slice(0, x.sizes[x.q]), stopAt: (x) => x.phase === 'judge' });
    eq(s.phase, 'judge', '晨曦三連勝進入終幕');
    const v = E.view(s, 0); eq(v.judge, s.judgeSeat, '裁決者公開現身');
    eq(E.legal(s, s.judgeSeat), ['guess'], '裁決者可以猜');
    const mate = nightSeats(s).find((i) => i !== s.judgeSeat && s.roles[i] !== 'ghost');
    if (mate != null) {
      eq(E.legal(s, mate), ['hint'], '永夜同伴可以給建議');
      const h = A(s, mate, { t: 'hint', target: prophet });
      const he = h.events[0];
      ok(E.redact(he, s.judgeSeat).target === prophet && E.redact(he, prophet).target === undefined, '建議只有永夜看得到');
    }
    eq(E.apply(s, s.judgeSeat, { t: 'guess', target: s.judgeSeat }).code, 'target', '不能猜自己');
    const target = right ? prophet : dawn.find((i) => i !== prophet);
    const r = A(s, s.judgeSeat, { t: 'guess', target });
    eq([s.winner, s.why], right ? ['night', 'verdict'] : ['dawn', 'lamps'], right ? '猜中預言者：永夜逆轉' : '猜錯：晨曦勝');
    eq(s.ending, right ? 'verdict' : 'perfect', '結局');
    const over = r.events.find((e) => e.t === 'over');
    eq(over.roles, s.roles, '結束時公開全部身份');
    const vv = E.view(s, 0); ok(vv.seats.every((x) => x.role), '結束後 view 看得到全部');
    ok(vv.results[0].plays, '結束後看得到誰交了什麼');
  }
  // 沒有預言者與裁決者：三盞點亮直接勝
  const s = E.create({ n: 5, mode: 'custom', seed: 4, roles: ['knight', 'knight', 'knight', 'apostle', 'apostle'] });
  const dawn = dawnSeats(s);
  drive(s, { team: (x) => dawn.slice(0, x.sizes[x.q]) });
  eq([s.winner, s.why], ['dawn', 'lamps'], '沒有裁決者：三盞點亮晨曦直接勝');
  // 三盞熄滅
  const s2 = E.create({ n: 5, mode: 'classic', seed: 8 });
  const night = nightSeats(s2);
  drive(s2, { team: (x) => [night[0]].concat(dawnSeats(x)).slice(0, x.sizes[x.q]), fail: () => true });
  eq([s2.winner, s2.why, s2.ending], ['night', 'fails', 'fails'], '三盞熄滅：永夜勝');
})();

// ───────── 黎明信使 ─────────
(function () {
  const s = E.create({ n: 7, mode: 'chaos', seed: 21, rules: { events: false } });
  const H = s.herald.seat; ok(H >= 0, '永夜失序 7 人有黎明信使');
  ok(E.legal(s, H).indexOf('check') < 0, '第一座星燈還不能用');
  eq(E.apply(s, H, { t: 'check', target: (H + 1) % 7 }).code, 'turn', '第一座不能查');
  drive(s, { stopAt: (x) => x.q === 1 });
  ok(E.legal(s, H).indexOf('check') >= 0, '第二座開始可以用');
  eq(E.apply(s, H, { t: 'check', target: H }).code, 'target', '不能查自己');
  const tg = (H + 2) % 7;
  const r = A(s, H, { t: 'check', target: tg });
  const ce = r.events[0];
  eq(E.redact(ce, H).side, s.sides[tg], '信使看到真實陣營');
  ok(E.redact(ce, tg).side === undefined && E.redact(ce, tg).target === undefined, '其他人只知道信使用過能力');
  ok(E.view(s, H).me.intel.some((x) => x.seat === tg && x.via === 'herald'), '查到的結果記進情報');
  eq(E.apply(s, H, { t: 'check', target: (H + 3) % 7 }).code, 'turn', '一局只能用一次');
  ok(E.view(s, 0).heraldUsed, '公開：信使已經用過');
})();

// ───────── 事件卡 ─────────
function eventGame(code, opt) {
  opt = opt || {};
  for (let seed = 1; seed < 4000; seed++) {
    const s = E.create({ n: opt.n || 7, mode: 'chaos', seed, leader: 0 });
    if (opt.q) { drive(s, { say: true, team: (x) => dawnSeats(x).slice(0, x.sizes[x.q]), stopAt: (x) => x.q >= opt.q || x.phase === 'over' }); if (s.phase === 'over' || s.q !== opt.q) continue; }
    if (s.round.code === code) return s;
  }
  return null;
}
(function () {
  // 每一張事件卡都可能出現
  const seen = {};
  for (let seed = 1; seed < 300; seed++) {
    const s = E.create({ n: 8, mode: 'chaos', seed });
    drive(s, { say: true, team: (x) => x.q % 2 ? dawnSeats(x).slice(0, x.sizes[x.q]) : [nightSeats(x)[0]].concat(dawnSeats(x)).slice(0, x.sizes[x.q]), fail: () => true });
    s.events.forEach((e) => { seen[e.code] = 1; });
    ok(new Set(s.events.map((e) => e.code)).size === s.events.length, '同一局事件卡不重複');
  }
  eq(Object.keys(seen).sort().length, 24, '24 張事件卡都抽得到');
  const s0 = E.create({ n: 6, mode: 'classic', seed: 3 }); eq(s0.round.code, null, '經典模式沒有事件卡');
  const st = E.create({ n: 6, mode: 'story', seed: 3 }); eq(st.round.code, 'E08', '星燈遠征第一章：虛假神諭');
  // 第一座不會抽到需要歷史的事件
  for (let seed = 1; seed < 200; seed++) { const s = E.create({ n: 7, mode: 'chaos', seed }); ok(['E13', 'E14', 'E15', 'E17', 'E18', 'E23'].indexOf(s.round.code) < 0, '第一座不抽需要歷史的事件（seed ' + seed + '）'); }

  let s = eventGame('E01');
  if (s) { drive(s, { stopAt: (x) => x.phase === 'vote' }); let last; for (let i = 0; i < 7; i++) last = A(s, i, { t: 'vote', approve: true }); const t = last.events.find((e) => e.t === 'tally'); ok(t.anon === true && t.votes === null, 'E01 血色月蝕：只公布票數'); ok(E.view(s, 0).history[0].votes === null, 'E01：紀錄裡也看不到誰投什麼'); eq(E.view(s, 3).me.votes[0], true, 'E01：自己的票自己記得'); } else ok(false, '找不到 E01');

  s = eventGame('E02');
  if (s) { drive(s, { stopAt: (x) => x.phase === 'speak' }); eq(s.pass.limit, 15, 'E02 沉默鐘聲：第一次發言 15 秒'); } else ok(false, '找不到 E02');

  s = eventGame('E03');
  if (s) eq(s.leader, 1, 'E03 王冠易主：王冠順延'); else ok(false, '找不到 E03');

  s = eventGame('E04');
  if (s) {
    const L = s.leader, first = []; for (let k = 0; k < s.pick.count; k++) first.push((L + k) % 7);
    const r = A(s, L, { t: 'pick', team: first });
    ok(r.events.some((e) => e.t === 'torn'), 'E04 破碎契約：第一份名單被撕毀');
    eq(s.phase, 'pick', 'E04：重新選人');
    eq(E.apply(s, L, { t: 'pick', team: first.slice().reverse() }).code, 'same-as-torn', 'E04：不能交一樣的名單');
    const second = first.slice(0, -1).concat([(L + first.length) % 7]);
    A(s, L, { t: 'pick', team: second }); eq(s.phase, 'speak', 'E04：換人之後進入發言');
  } else ok(false, '找不到 E04');

  s = eventGame('E05');
  if (s) { drive(s, { stopAt: (x) => x.phase === 'speak' }); const L = s.leader; eq(s.pass.order[s.pass.order.length - 1], L, 'E05 星辰逆行：隊長最後發言'); eq(s.pass.order[0], (L + 6) % 7, 'E05：從隊長右手邊開始'); } else ok(false, '找不到 E05');

  s = eventGame('E06');
  if (s) {
    drive(s, { stopAt: (x) => x.phase === 'vote' }); let last; for (let i = 0; i < 7; i++) last = A(s, i, { t: 'vote', approve: true });
    ok(last.events.find((e) => e.t === 'tally').votes === null, 'E06 迷霧降臨：開票時不公開');
    drive(s, { stopAt: (x) => x.q === 1 || x.phase === 'over' });
    const un = s.log.find((e) => e.t === 'unveil'); ok(un && un.list[0].votes, 'E06：星燈揭曉後公開');
    ok(E.view(s, 0).history[0].votes !== null, 'E06：揭曉後紀錄看得到');
  } else ok(false, '找不到 E06');

  s = eventGame('E07');
  if (s) { drive(s, { stopAt: (x) => x.phase === 'free' }); eq(s.free.quota, 2, 'E07 黎明微光：補充發言兩次'); } else ok(false, '找不到 E07');

  s = eventGame('E08');
  if (s) { ok(E.ORACLES.indexOf(E.view(s, 0).event.oracle) >= 0, 'E08 虛假神諭：有謎語'); } else ok(false, '找不到 E08');

  s = eventGame('E09');
  if (s) {
    const L = s.leader, co = (L + 1) % 7, need = s.sizes[0];
    eq([s.pick.by, s.pick.count, s.co], [L, Math.ceil(need / 2), co], 'E09 雙重王冠：隊長選一半');
    A(s, L, { t: 'pick', team: [L] });
    eq([s.phase, s.pick.by, s.pick.count], ['pick2', co, need - 1], 'E09：副隊長選剩下的');
    eq(E.apply(s, co, { t: 'pick', team: [L] }).code, 'bad-team', 'E09：不能選已經在隊上的人');
    A(s, co, { t: 'pick', team: [co] });
    eq(s.team, [L, co].sort((a, b) => a - b), 'E09：兩人共同組隊');
  } else ok(false, '找不到 E09');

  s = eventGame('E10');
  if (s) { drive(s, { stopAt: (x) => x.phase === 'speak' }); eq(s.pass.bonus, 30, 'E10 時間裂縫：每次發言 +30 秒'); } else ok(false, '找不到 E10');

  s = eventGame('E11');
  if (s) {
    const L = s.leader; const team = []; for (let k = 0; k < s.pick.count; k++) team.push((L + k) % 7);
    A(s, L, { t: 'pick', team }); eq(s.phase, 'vote', 'E11 無聲契約：選完直接投票');
    for (let i = 0; i < 7; i++) A(s, i, { t: 'vote', approve: false });
    eq([s.phase, s.pass && s.pass.ctx], ['speak', 'reason'], 'E11：開票後說明理由');
    while (s.phase === 'speak') A(s, s.pass.order[s.pass.idx], { t: 'pass' });
    eq([s.phase, s.attempt], ['pick', 2], 'E11：說明完才交出王冠');
  } else ok(false, '找不到 E11');

  s = eventGame('E12');
  if (s) { drive(s, { stopAt: (x) => x.phase === 'speak' && x.pass.ctx === 'echo' }); eq([s.pass.ctx, s.pass.maxLen], ['echo', 24], 'E12 星燈共鳴：追加一句短發言'); } else ok(false, '找不到 E12');

  s = eventGame('E13', { q: 1 });
  if (s) { const le = s.log.find((e) => e.t === 'letter'); ok(!s.speeches.length || (le && le.text), 'E13 遺失的信件：重現一句發言'); } else ok(false, '找不到 E13');

  s = eventGame('E14', { q: 1 });
  if (s) {
    eq([s.phase, s.mark.kind], ['mark', 'accuse'], 'E14 黑月審判：每人指出懷疑對象');
    eq(E.apply(s, 2, { t: 'mark', target: 2 }).code, 'target', 'E14：不能點自己');
    let last; for (let i = 0; i < 7; i++) last = A(s, i, { t: 'mark', target: (i + 2) % 7 });
    const m = last.events.find((e) => e.t === 'marks'); eq(m.list.length, 7, 'E14：全部人點完一起公開'); eq(s.phase, 'pick', 'E14：之後進入選人');
  } else ok(false, '找不到 E14');

  s = eventGame('E15', { q: 1 });
  if (s) ok(s.log.some((e) => e.t === 'recall'), 'E15 命運迴廊：回顧上一座'); else ok(false, '找不到 E15');

  s = eventGame('E16');
  if (s) {
    const L = s.leader; const team = []; for (let k = 0; k < s.pick.count; k++) team.push((L + k) % 7);
    A(s, L, { t: 'pick', team });
    eq(E.apply(s, L, { t: 'pass' }).code, 'oath', 'E16 白銀誓言：隊長不能沉默');
    ok(E.legal(s, L).indexOf('pass') < 0, 'E16：隊長沒有沉默選項');
    const r = A(s, -1, { t: 'timeout' }); ok(r.events[0].auto && r.events[0].text, 'E16：逾時記下「沒有說明理由」');
  } else ok(false, '找不到 E16');

  s = eventGame('E17', { q: 1 });
  if (s) {
    eq(s.phase, 'note', 'E17 月下獨白：寫私人筆記');
    const r = A(s, 0, { t: 'note', text: '我覺得 3 號怪怪的' });
    ok(E.redact(r.events[0], 0).text && E.redact(r.events[0], 1).text === undefined, 'E17：筆記只有自己看得到');
    for (let i = 1; i < 7; i++) A(s, i, { t: 'note', text: '' });
    eq(s.phase, 'pick', 'E17：寫完進入選人');
    ok(E.view(s, 1).notes === undefined, 'E17：遊戲中看不到別人的筆記');
  } else ok(false, '找不到 E17');

  s = eventGame('E18', { q: 1 });
  if (s) ok(s.log.some((e) => e.t === 'replay'), 'E18 星光指引：重播一次投票'); else ok(false, '找不到 E18');

  s = eventGame('E19');
  if (s) { drive(s, { stopAt: (x) => x.phase === 'speak' }); const L = s.leader; eq(s.pass.order.slice(0, 2), [(L + 6) % 7, L], 'E19 倒轉沙漏：最後一位先說，接著隊長'); } else ok(false, '找不到 E19');

  s = eventGame('E20');
  if (s) {
    const L = s.leader; ok(E.legal(s, L).indexOf('yield') >= 0, 'E20 圓桌裂痕：隊長可以放棄');
    A(s, L, { t: 'yield' }); eq([s.leader, s.attempt], [(L + 1) % 7, 1], 'E20：王冠交出但不算否決');
    ok(E.legal(s, s.leader).indexOf('yield') < 0, 'E20：一輪只能放棄一次');
  } else ok(false, '找不到 E20');

  s = eventGame('E21');
  if (s) { drive(s, { stopAt: (x) => x.phase === 'free' }); ok(s.free.quota === 3 && s.free.debate, 'E21 無眠之夜：自由辯論'); } else ok(false, '找不到 E21');

  s = eventGame('E22');
  if (s) {
    const d = s.round.duel; ok(d && d.length === 2 && d[0] !== d[1], 'E22 王城密會：指定兩人');
    drive(s, { stopAt: (x) => x.phase === 'speak' && x.pass.ctx === 'duel' });
    eq(s.pass.order, [d[0], d[1], d[0], d[1]], 'E22：兩人輪流辯論');
  } else ok(false, '找不到 E22');

  s = eventGame('E23', { q: 1 });
  if (s) eq([s.phase, s.mark.kind], ['mark', 'trust'], 'E23 群星見證：指出信任對象'); else ok(false, '找不到 E23');

  s = eventGame('E24');
  if (s) {
    drive(s, { stopAt: (x) => x.phase === 'speak' && x.pass.ctx === 'final' });
    eq(s.pass.order.slice().sort((a, b) => a - b), s.team.slice().sort((a, b) => a - b), 'E24 最後曙光：隊員做最終陳述');
    s.pass.order.slice().forEach((i) => A(s, i, { t: 'pass' }));
    eq(s.phase, 'quest', 'E24：陳述完才出發');
  } else ok(false, '找不到 E24');
})();

// ───────── 隨機亂玩：不當機、不洩漏、一定會結束 ─────────
(function () {
  const rand = rngOf(777);
  let games = 0, dawnWins = 0, maxSteps = 0;
  const why = {};
  for (const mode of ['classic', 'chaos', 'story', 'custom']) {
    for (let n = 5; n <= 10; n++) {
      for (let g = 0; g < Math.max(4, N / 6 | 0); g++) {
        const rules = mode === 'custom' ? { anon: rand() < 0.5, extra: rand() < 0.5, events: rand() < 0.5 ? 'random' : false, fast: rand() < 0.5, herald: rand() < 0.5 } : {};
        const s = E.create({ n, mode, seed: 1 + games * 7919, rules });
        let guard = 0;
        while (s.phase !== 'over' && guard++ < 3000) {
          const who = [];
          for (let i = 0; i < n; i++) { const L = E.legal(s, i); if (L.length) who.push([i, L]); }
          if (!who.length || rand() < 0.03) { const r = E.apply(s, -1, { t: 'timeout' }); if (!r.ok) { E.apply(s, -1, { t: 'endTalk' }); } continue; }
          const [seat, L] = who[Math.floor(rand() * who.length)];
          const t = L[Math.floor(rand() * L.length)];
          let a = { t };
          if (t === 'pick') { const P = s.pick; const pool = []; for (let i = 0; i < n; i++) if (P.fixed.indexOf(i) < 0) pool.push(i); pool.sort(() => rand() - 0.5); a.team = pool.slice(0, P.count); }
          if (t === 'say' || t === 'talk') a.text = '我想說' + Math.floor(rand() * 100);
          if (t === 'vote') a.approve = rand() < 0.55;
          if (t === 'quest') a.success = s.sides[seat] === 'dawn' ? true : rand() < 0.3;
          if (t === 'mark' || t === 'check' || t === 'hint' || t === 'guess') { let tg; do { tg = Math.floor(rand() * n); } while (tg === seat); a.target = tg; }
          if (t === 'note') a.text = '筆記';
          const r = E.apply(s, seat, a);
          if (t === 'pick' && !r.ok && r.code === 'same-as-torn') { E.apply(s, -1, { t: 'timeout' }); continue; }
          if (!r.ok) { ok(false, '合法動作被拒：' + t + ' ' + r.code + ' phase=' + s.phase); break; }
          r.events.forEach((e) => {
            for (let k = 0; k < n; k++) {
              const x = E.redact(e, k);
              if (e.secret && e.to && e.to.indexOf(k) < 0) for (const key in e.secret) if (x[key] !== undefined && !(key in e && e[key] === x[key])) { ok(false, '事件洩漏 ' + e.t + '.' + key); }
            }
          });
          if (s.phase !== 'over' && rand() < 0.08) {
            const k = Math.floor(rand() * n), v = E.view(s, k);
            v.seats.forEach((x, j) => { if (j !== k && (x.role || x.side)) ok(false, '進行中 view 洩漏身份'); });
            (v.history || []).forEach((h) => { if (h.anon && !h.unveiled && h.votes) ok(false, '匿名投票洩漏'); });
            if (v.results.some((r2) => r2.plays)) ok(false, '進行中洩漏任務牌來源');
          }
        }
        ok(s.phase === 'over', mode + ' ' + n + ' 人亂玩會結束（seed ' + s.seed + '）');
        maxSteps = Math.max(maxSteps, guard);
        games++; if (s.winner === 'dawn') dawnWins++;
        why[s.why] = (why[s.why] || 0) + 1;
        ok(s.results.length <= 5, '最多五座星燈');
        ok(s.history.every((h) => h.a >= 1 && h.a <= 5), '提案次數 1～5');
        // 規則一致：每座星燈的結果
        s.results.forEach((r2) => { ok(r2.team.length === s.sizes[r2.q], '隊伍人數＝規格'); ok(r2.ok === (r2.fails < (r2.q === s.twoFail ? 2 : 1)), '成敗判定'); ok(r2.team.filter((i) => s.sides[i] === 'dawn').every((i) => r2.plays[i] === true), '晨曦一定交成功'); });
      }
    }
  }
  console.log('  亂玩 ' + games + ' 局，晨曦勝 ' + dawnWins + '，結束原因 ' + JSON.stringify(why) + '，最長 ' + maxSteps + ' 步');
})();

// ───────── 存檔續玩：JSON 來回不壞 ─────────
(function () {
  const s = E.create({ n: 8, mode: 'chaos', seed: 99 });
  drive(s, { stopAt: (x) => x.q === 2 });
  const t = JSON.parse(JSON.stringify(s));
  drive(s, { fail: () => true });
  drive(t, { fail: () => true });
  eq([t.winner, t.why, t.results.length], [s.winner, s.why, s.results.length], '存檔後繼續玩結果一樣（同樣的種子）');
})();

if (AI) require(path.join(__dirname, 'ai.js'))({ E, AI, L, ok, eq, rngOf, N });

console.log('\n' + (fail ? '✗' : '✓') + ' 永夜圓桌：' + pass + ' 通過，' + fail + ' 失敗');
process.exit(fail ? 1 : 0);
