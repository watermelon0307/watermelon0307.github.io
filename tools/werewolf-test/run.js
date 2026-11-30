/* 狼人殺 V1.0 引擎與 AI 測試：node tools/werewolf-test/run.js [每個板子×難度的局數，預設 60]
 * - 全 AI 模擬（模板發言）：每局都要正常結束、AI 沒有任何不合法行動、資訊隔離斷言全部成立
 * - 規則單元測試：女巫、守衛、同守同救、白痴、獵人、警長 1.5 票、平票 PK、屠邊／屠城、續玩重建
 * - 引擎驗證：不合法目標、多報技能、改票、死人發言、非狼人進狼人頻道 → 拒絕並改用合法預設
 * - 語言模型路徑：用假的 /api/ai/design 回覆（正常、洩密、亂報身份、把猜測說成事實、太慢、出錯、取消）
 */
'use strict';
const path = require('path');
const fs = require('fs');
const E = require(path.join(__dirname, '../../os/werewolf-engine.js'));
global.WWEngine = E;
const AI = require(path.join(__dirname, '../../os/werewolf-ai.js'));

let pass = 0, fail = 0;
const wolfCons = { n: 0, ok: 0 };
const failures = [];
function ok(cond, msg) { if (cond) pass++; else { fail++; if (failures.length < 40) failures.push(msg); } }
function eq(a, b, msg) { ok(JSON.stringify(a) === JSON.stringify(b), msg + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }

const PERSONAS = [
  ['沈硯', '外冷內熱，話少、做事精準。建築師。', '句子很短，常用句號。', ['嗯。', '隨你。']],
  ['江逾白', '陽光、直球的小狗系，樂團主唱。', '愛用「！！」。', ['等等等等', '我跟你說！']],
  ['顧聞舟', '溫柔、沉穩，說話慢條斯理。急診科醫師。', '語氣溫和，句子完整。', ['慢慢來', '我在']],
  ['江嶼', '毒舌、機智、反應快，創意總監。', '生活化的短句，冷幽默。', ['哈？', '嘖……行吧']],
  ['玄', '清冷、威嚴、淡然的守護神。', '帶淡淡古風，語速慢。', ['嗯……原來如此。', '哦？']],
  ['零號', '禮貌、冷靜、精準，仿生人。', '禮貌、完整、精準。', ['原來如此……']],
  ['林晚', '天然呆、迷糊、溫柔的插畫家。', '說話軟軟的。', []],
  ['陸沉', '強勢的總裁，自信、霸道。', '命令句多。', ['聽我的。']],
  ['白芷', '細心敏銳的偵探，喜歡觀察。', '條理分明。', []],
  ['阿九', '搞笑、開朗、愛開玩笑的大學生。', '很多語助詞。', ['哈哈哈']],
  ['蘇念', '叛逆、反骨、傲嬌。', '嘴硬。', ['才不是']],
  ['許諾', '乖巧聽話、依賴別人的學妹。', '很有禮貌。', []]
];
function cast(n, salt, diff) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const P = PERSONAS[i % PERSONAS.length];
    out.push({ id: 'c' + i, name: P[0], data: { persona: P[1], speech: { notes: P[2], catchphrases: P[3] } } });
  }
  return out;
}

const WOLF_VIS = new Set(['wolves']);
function checkIsolation(game, tag) {
  const g = game.state;
  for (const p of g.players) {
    const v = game.viewFor(p.id);
    const isWolf = p.faction === 'wolf';
    const js = JSON.stringify(v);
    // 1. 事件可見性
    for (const e of v.events) {
      const okVis = e.vis === 'public' || e.vis === 'p:' + p.id || (isWolf && e.vis === 'wolves');
      ok(okVis, tag + ' view of ' + p.id + ' has event vis ' + e.vis + ' type ' + e.type);
      if (!okVis) return;
    }
    // 2. 好人看不到狼人頻道的任何文字
    if (!isWolf) {
      for (const e of g.events) if (e.type === 'wolf_chat') ok(js.indexOf(e.text) < 0, tag + ' good ' + p.id + ' sees wolf chat text');
      ok(!v.know.teammates && !v.know.kills, tag + ' good player has wolf knowledge');
    }
    // 3. 只看得到自己、公開翻牌、（狼人）隊友的身份
    for (const q of v.players) {
      const real = g.players.find(x => x.id === q.id);
      const allowed = q.id === p.id || real.revealed || g.over || (isWolf && real.faction === 'wolf');
      if (q.role !== undefined) ok(allowed, tag + ' ' + p.id + ' sees role of ' + q.id);
      ok(q.faction === undefined, tag + ' faction leaked in players list');
    }
    // 4. 不變性：把別人沒公開的身份互換，這位玩家的 view 必須一模一樣
    if (!g.over) {
      const hidden = g.players.filter(x => x.id !== p.id && !x.revealed && !(isWolf && x.faction === 'wolf'));
      if (hidden.length >= 2) {
        const clone = JSON.parse(JSON.stringify(Object.assign({}, g, { it: null, rnd: null, pending: null })));
        const ids = hidden.map(x => x.id);
        const roles = ids.map(id => clone.players.find(x => x.id === id).role).reverse();
        ids.forEach((id, i) => { const cp = clone.players.find(x => x.id === id); cp.role = roles[i]; cp.faction = E.ROLES[roles[i]].faction; });
        // 別人的私密事件也一起換掉（模擬完全不同的隱藏狀態）
        clone.events = clone.events.map(e => (e.vis.indexOf('p:') === 0 && e.vis !== 'p:' + p.id) ? Object.assign({}, e, { role: 'villager', target: null, wolf: false }) : e);
        if (!isWolf) clone.events = clone.events.map(e => (e.vis === 'wolves' || e.vis === 'god') ? Object.assign({}, e, { text: 'X', target: null }) : e);
        else clone.events = clone.events.map(e => (e.vis === 'god') ? Object.assign({}, e, { target: null }) : e);
        const G2 = Object.create(Object.getPrototypeOf(game)); G2.g = clone;
        ok(JSON.stringify(G2.viewFor(p.id)) === js, tag + ' view of ' + p.id + ' depends on hidden state');
      }
    }
  }
}

function playGame(seed, boardId, diff, opts) {
  opts = opts || {};
  const b = E.board(boardId);
  const chars = cast(b.n, seed, diff);
  const game = E.create({ seed, boardId, rules: opts.rules || {}, players: chars.map(c => ({ name: c.name, charId: c.id })) });
  const profs = {};
  game.state.players.forEach((p, i) => { profs[p.id] = AI.profile(chars[i], diff, String(seed)); });
  game.start();
  let steps = 0, speeches = 0, softened = 0, badTpl = [];
  const checkAt = new Set([3, 17, 41, 77, 120]);
  while (game.pending && steps++ < 4000) {
    const req = game.pending;
    if (req.type === 'wolf') {
      for (const a of req.actors) { const c = AI.wolfChat(game.viewFor(a), profs[a]); if (c.text) ok(game.chat(a, c.text), 'wolf chat rejected'); }
      for (const a of req.actors) { const rv = AI.wolfRevise(game.viewFor(a), profs[a]); if (rv && rv.text) ok(game.chat(a, rv.text), 'wolf revise rejected'); }
    }
    const resp = {}, notes = {};
    for (const a of req.actors) {
      const v = game.viewFor(a);
      if (req.type === 'speech') {
        const plan = AI.planSpeech(v, req, profs[a]);
        const text = AI.templateSpeech(plan, v, profs[a], opts.len || 'normal');
        const val = AI.validateSpeech(text, v, plan, opts.len || 'normal');
        speeches++;
        if (!val.ok || val.softened) badTpl.push([val.why || 'softened', text]);
        // 開頭詞「我覺得」不接已經帶「我」的子句
        ok(!/(我覺得|我目前傾向認為|我的推測是|我感覺) ?\d+ 號[^。]*我(?:不太認|看不懂)/.test(text), 'hedge + 我 clause: ' + text);
        resp[a] = { text, claim: plan.claim, stance: AI.finalizeStance(plan.stance, text, v), src: 'template' };
      } else {
        const d = AI.decide(v, req, profs[a]);
        resp[a] = d.action; notes[a] = d.note;
        // 狼人在頻道最後說要刀誰，實際就投誰
        if (req.type === 'wolf') { const said = AI.wolfPlan(v).said[a]; if (said && req.options.includes(said)) { wolfCons.n++; if (d.action === said) wolfCons.ok++; } }
      }
    }
    game.submit(resp, { notes });
    if (checkAt.has(steps) && opts.iso !== false) checkIsolation(game, 'b' + boardId + '/s' + seed + '/#' + steps);
  }
  return { game, speeches, badTpl };
}

// ---------------------------------------------------------------------------
console.log('— 全 AI 模擬 —');
const N = +process.argv[2] || 60;
const DIFFS = ['easy', 'normal', 'hard', 'expert'];
const table = {};
let totalGames = 0, tplBad = [], totalSpeeches = 0, llmish = 0;
const t0 = Date.now();
for (const b of E.BOARDS) {
  for (const d of DIFFS) {
    const row = table[b.id + ' ' + d] = { good: 0, wolf: 0, draw: 0, days: 0, rejected: 0, claims: 0, jumps: 0 };
    for (let i = 0; i < N; i++) {
      const seed = E.hash(b.id + d + i);
      const rules = i % 5 === 3 ? { sheriff: false } : i % 7 === 2 ? { winMode: 'all', revealOnDeath: true } : i % 11 === 4 ? { allowAbstain: false, guardWitchClash: 'live', witchSelfSave: 'never' } : {};
      const { game, speeches, badTpl } = playGame(seed, b.id, d, { rules, iso: i < 6, len: i % 2 ? 'short' : 'normal' });
      const g = game.state;
      totalGames++; totalSpeeches += speeches;
      ok(g.over, 'game not over ' + b.id + d + i);
      ok(['good', 'wolf', 'draw'].includes(g.winner), 'bad winner ' + g.winner);
      ok(g.rejected === 0, 'AI produced rejected actions: ' + b.id + ' ' + d + ' #' + i + ' ' + JSON.stringify(g.events.filter(e => e.type === 'rejected').slice(0, 3)));
      row[g.winner]++; row.days += g.day; row.rejected += g.rejected;
      const seerClaims = g.events.filter(e => e.type === 'speech' && e.claim && e.claim.role === 'seer');
      row.claims += seerClaims.length ? 1 : 0;
      row.jumps += seerClaims.some(e => g.players.find(p => p.id === e.actor).faction === 'wolf') ? 1 : 0;
      // 勝負一致性
      const alive = g.players.filter(p => p.alive);
      const wolves = alive.filter(p => p.faction === 'wolf').length;
      if (g.winner === 'good') ok(wolves === 0, 'good win with wolves alive');
      if (g.winner === 'wolf') ok(wolves > 0, 'wolf win without wolves');
      // 死人不再發言（遺言除外）
      const deadAt = {};
      g.events.forEach(e => {
        if (e.type === 'dawn') e.deaths.forEach(id => deadAt[id] = deadAt[id] || e.seq);
        if (e.type === 'exile' || (e.type === 'shoot')) deadAt[e.type === 'shoot' ? e.target : e.actor] = deadAt[e.type === 'shoot' ? e.target : e.actor] || e.seq;
        if (e.type === 'speech' && e.ctx !== 'last' && deadAt[e.actor]) ok(false, 'dead player spoke ' + e.actor);
        if (e.type === 'vote') Object.keys(e.votes).forEach(v => ok(!deadAt[v], 'dead player voted'));
      });
      // 守衛不連守
      let lastG = null;
      g.events.filter(e => e.type === 'guard_act').forEach(e => { if (e.target) ok(e.target !== lastG, 'guard repeated'); lastG = e.target; });
      // 女巫同晚不用兩瓶、各一次
      const wa = g.events.filter(e => e.type === 'witch_act');
      wa.forEach(e => ok(!(e.save && e.poison), 'two potions same night'));
      ok(wa.filter(e => e.save).length <= 1 && wa.filter(e => e.poison).length <= 1, 'potion reused');
      if (badTpl.length) tplBad = tplBad.concat(badTpl.slice(0, 2));
      if (i === 0 && d === 'hard') { // 分析
        const an = E.analyze(game);
        ok(an.mvp && an.players.length === b.n, 'analyze');
      }
    }
  }
}
ok(tplBad.length === 0, 'template speeches failed own validation: ' + JSON.stringify(tplBad.slice(0, 4)));
ok(wolfCons.n > 100 && wolfCons.ok === wolfCons.n, 'AI wolves vote for the target they last proposed in the wolf channel (' + wolfCons.ok + '/' + wolfCons.n + ')');
console.log('狼人頻道言行一致：' + wolfCons.ok + '/' + wolfCons.n);
console.log('模擬 ' + totalGames + ' 局（' + totalSpeeches + ' 段發言），' + ((Date.now() - t0) / 1000).toFixed(1) + ' 秒');
console.log('板子 難度      好人勝  狼人勝  平局  平均天數  有人跳預言家  狼人悍跳');
Object.keys(table).forEach(k => {
  const r = table[k], n = r.good + r.wolf + r.draw;
  console.log(k.padEnd(14) + String(Math.round(r.good / n * 100) + '%').padStart(6) + String(Math.round(r.wolf / n * 100) + '%').padStart(8) + String(Math.round(r.draw / n * 100) + '%').padStart(6) + (r.days / n).toFixed(1).padStart(9) + String(Math.round(r.claims / n * 100) + '%').padStart(12) + String(Math.round(r.jumps / n * 100) + '%').padStart(10));
});

// ---------------------------------------------------------------------------
console.log('— 規則與驗證 —');
function fixed(roles, rules) {
  const b = roles.length === 6 ? 'b6' : roles.length === 9 ? 'b9' : 'b12g';
  const g = E.create({ seed: 42, boardId: b, roles, rules: rules || {} });
  g.start();
  return g;
}
function until(g, type, fill) {
  let guard = 0;
  while (g.pending && g.pending.type !== type && guard++ < 200) g.submit(fill ? fill(g.pending) : defaults(g, g.pending));
  return g.pending;
}
function defaults(g, req) {
  const r = {};
  req.actors.forEach(a => {
    if (req.type === 'speech') r[a] = { text: '過' };
    else if (req.type === 'sheriff_run' || req.type === 'sheriff_withdraw') r[a] = false;
    else if (req.type === 'witch') r[a] = {};
    else if (req.type === 'direction') r[a] = 'cw';
    else if (req.type === 'wolf') r[a] = req.options.find(id => g.player(id).faction !== 'wolf');
    else if (req.type === 'seer') r[a] = req.options[0];
    else r[a] = null;
  });
  return r;
}
// 6 人：p1 狼 p2 狼 p3 預 p4 女 p5 民 p6 民
{
  const g = fixed(['wolf', 'wolf', 'seer', 'witch', 'villager', 'villager'], { sheriff: false });
  let req = g.pending; eq(req.type, 'wolf', 'night starts with wolves (no guard on b6)');
  // 非狼人進狼人頻道 → 拒絕
  ok(g.chat('p3', '我想刀 5 號') === false, 'seer cannot chat in wolf channel');
  ok(g.chat('p1', '刀 4 號') === true, 'wolf can chat');
  // 多報、亂報
  const rej0 = g.state.rejected;
  g.submit({ p1: 'p4', p2: 'p9', p3: 'p1' });
  ok(g.state.rejected === rej0 + 2, 'invalid wolf target + non-actor rejected');
  req = g.pending; eq(req.type, 'witch', 'witch next');
  eq(req.victim, 'p4', 'witch sees victim (herself) when antidote');
  ok(req.canSave === true, 'witch can self-save on night 1 (first)');
  // 同晚兩瓶 → 拒絕，只保留救
  g.submit({ p4: { save: true, poison: 'p1' } });
  ok(g.state.events.some(e => e.type === 'rejected' && e.why === 'two_potions'), 'two potions rejected');
  req = g.pending; eq(req.type, 'seer', 'seer next');
  g.submit({ p3: 'p3' }); // 查自己 → 不合法 → 改成隨機合法目標
  ok(g.state.events.some(e => e.type === 'rejected' && e.req === 'seer'), 'seer self-check rejected');
  const sr = g.state.events.filter(e => e.type === 'seer_result').pop();
  ok(sr && sr.target !== 'p3', 'seer fallback legal');
  // 天亮：平安夜
  const dawn = g.state.events.filter(e => e.type === 'dawn').pop();
  eq(dawn.deaths, [], 'witch saved → peaceful night');
  // 好人 view 沒有刀口與狼人頻道
  const v5 = g.viewFor('p5');
  ok(JSON.stringify(v5).indexOf('刀 4 號') < 0, 'villager view has no wolf chat');
  ok(!v5.events.some(e => e.type === 'wolf_kill' || e.type === 'witch_info' || e.type === 'night_result'), 'villager view has no night secrets');
  const v4 = g.viewFor('p4');
  ok(v4.know.victims.length === 1 && v4.know.victims[0].target === 'p4', 'witch knows victim');
  ok(!v4.events.some(e => e.type === 'seer_result'), 'witch does not see seer result');
  // 白天發言：死人／不是這輪的人不能發言
  req = g.pending; eq(req.type, 'speech', 'day speech');
  const spk = req.actors[0], other = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].find(x => x !== spk);
  const evs = g.submit({ [spk]: { text: '我是好人' }, [other]: { text: '偷偷講話' } });
  ok(!evs.some(e => e.type === 'speech' && e.actor === other), 'non-speaker message dropped');
  ok(evs.some(e => e.type === 'rejected' && e.actor === other), 'non-speaker rejected');
  // 投票：自投、投死人、投不存在 → 拒絕；棄票允許
  req = until(g, 'vote');
  const v = {}; req.actors.forEach(a => v[a] = 'p5');
  v.p5 = 'p5'; v.p6 = 'p99';
  const before = g.state.rejected;
  g.submit(v);
  ok(g.state.rejected === before + 2, 'self vote + bad target rejected');
  const ve = g.state.events.filter(e => e.type === 'vote').pop();
  eq(ve.votes.p5, null, 'self vote → abstain (allowed)');
}
// 女巫第二晚不能自救；解藥用掉看不到刀口
{
  const g = fixed(['wolf', 'wolf', 'seer', 'witch', 'villager', 'villager'], { sheriff: false });
  g.submit({ p1: 'p5', p2: 'p5' });
  ok(g.pending.victim === 'p5', 'witch sees p5');
  g.submit({ p4: { save: true } });
  g.submit({ p3: 'p1' });
  until(g, 'vote'); g.submit(Object.fromEntries(g.pending.actors.map(a => [a, null])));
  ok(g.state.events.some(e => e.type === 'no_exile'), 'all abstain → no exile');
  until(g, 'wolf'); g.submit({ p1: 'p4', p2: 'p4' });
  ok(g.pending.type === 'witch' && g.pending.victim === null, 'no antidote → witch does not see victim');
  ok(g.pending.canSave === false, 'cannot save without antidote');
  g.submit({ p4: { save: true } });
  ok(g.state.events.some(e => e.type === 'rejected' && e.why === 'save_not_allowed'), 'save without antidote rejected');
}
{
  const g = fixed(['wolf', 'wolf', 'seer', 'witch', 'villager', 'villager'], { sheriff: false });
  g.submit({ p1: 'p5', p2: 'p5' }); g.submit({ p4: {} }); g.submit({ p3: 'p1' });
  until(g, 'wolf'); g.submit({ p1: 'p4', p2: 'p4' });
  ok(g.pending.victim === 'p4' && g.pending.canSave === false, 'witch cannot self-save after night 1');
  const g2 = fixed(['wolf', 'wolf', 'seer', 'witch', 'villager', 'villager'], { sheriff: false, witchSelfSave: 'never' });
  g2.submit({ p1: 'p4', p2: 'p4' });
  ok(g2.pending.canSave === false, 'witchSelfSave never');
}
// 12 狼王守衛：同守同救、守衛不連守、獵人被毒不能開槍、狼王
{
  const roles = ['wolf', 'wolf', 'wolf', 'wolfking', 'seer', 'witch', 'hunter', 'guard', 'villager', 'villager', 'villager', 'villager'];
  const g = fixed(roles, { sheriff: false });
  eq(g.pending.type, 'guard', 'guard first');
  g.submit({ p8: 'p9' });
  g.submit({ p1: 'p9', p2: 'p9', p3: 'p9', p4: 'p9' });
  g.submit({ p6: { save: true } });
  g.submit({ p5: 'p1' });
  eq(g.state.events.filter(e => e.type === 'dawn').pop().deaths, ['p9'], 'guard + save same target dies (clash=die)');
  until(g, 'guard');
  ok(g.pending.options.indexOf('p9') < 0, 'guard cannot repeat (dead anyway)');
  g.submit({ p8: 'p10' });
  until(g, 'guard'); ok(g.pending.options.indexOf('p10') < 0, 'guard cannot guard same twice');
  g.submit({ p8: 'p8' });
  g.submit({ p1: 'p8', p2: 'p8', p3: 'p8', p4: 'p8' });
  g.submit({ p6: { poison: 'p7' } });
  g.submit({ p5: 'p2' });
  const dn = g.state.events.filter(e => e.type === 'dawn').pop();
  eq(dn.deaths, ['p7'], 'self-guard blocks wolf; poison kills hunter');
  ok(!g.pending || g.pending.type !== 'shoot', 'poisoned hunter cannot shoot');
  const g2 = fixed(roles, { sheriff: false, guardWitchClash: 'live' });
  g2.submit({ p8: 'p9' }); g2.submit({ p1: 'p9', p2: 'p9', p3: 'p9', p4: 'p9' }); g2.submit({ p6: { save: true } }); g2.submit({ p5: 'p1' });
  eq(g2.state.events.filter(e => e.type === 'dawn').pop().deaths, [], 'clash=live survives');
  // 狼王被放逐 → 開槍
  const g3 = fixed(roles, { sheriff: false });
  g3.submit({ p8: null }); g3.submit({ p1: 'p9', p2: 'p9', p3: 'p9', p4: 'p9' }); g3.submit({ p6: { save: true } }); g3.submit({ p5: 'p1' });
  until(g3, 'vote');
  g3.submit(Object.fromEntries(g3.pending.actors.map(a => [a, a === 'p4' ? 'p5' : 'p4'])));
  eq(g3.pending && g3.pending.type, 'speech', 'last words for exiled');
  g3.submit({ p4: { text: '我是好人' } });
  eq(g3.pending && g3.pending.type, 'shoot', 'wolf king shoots after exile');
  g3.submit({ p4: 'p5' });
  ok(g3.state.events.some(e => e.type === 'shoot' && e.actor === 'p4' && e.role === 'wolfking'), 'wolfking shot event');
  ok(!g3.player('p5').alive, 'shot target dead');
  ok(g3.viewFor('p9').players.find(p => p.id === 'p4').role === 'wolfking', 'shooter revealed publicly');
}
// 12 預女獵白：白痴翻牌、警長 1.5 票
{
  const roles = ['wolf', 'wolf', 'wolf', 'wolf', 'seer', 'witch', 'hunter', 'idiot', 'villager', 'villager', 'villager', 'villager'];
  const g = E.create({ seed: 9, boardId: 'b12', roles });
  g.start();
  g.submit({ p1: 'p9', p2: 'p9', p3: 'p9', p4: 'p9' }); g.submit({ p6: {} }); g.submit({ p5: 'p1' });
  eq(g.pending.type, 'sheriff_run', 'sheriff election before dawn announce');
  ok(g.pending.actors.indexOf('p9') >= 0, 'night victim can run for sheriff (not yet announced)');
  g.submit(Object.fromEntries(g.pending.actors.map(a => [a, a === 'p8' || a === 'p5'])));
  until(g, 'sheriff_withdraw'); g.submit({ p5: true, p8: false });
  ok(g.player('p8').sheriff, 'unopposed after withdraw');
  until(g, 'direction'); g.submit({ p8: 'ccw' });
  const disc = g.state.events.filter(e => e.type === 'discussion').pop();
  eq(disc.order[disc.order.length - 1], 'p8', 'sheriff speaks last');
  eq(g.player(disc.order[0]).seat, 7, 'ccw starts at seat 7');
  until(g, 'vote');
  // 4 人投 p1，p8（警長 1.5）+ 2 人投 p2 → p2 3.5 vs p1 4 → p1 出局
  const vv = {}; g.pending.actors.forEach(a => vv[a] = null);
  ['p2', 'p3', 'p4', 'p5'].forEach(a => vv[a] = 'p1'); vv.p1 = null; vv.p8 = 'p2'; vv.p6 = 'p2'; vv.p7 = 'p2';
  vv.p10 = 'p1'; // 5 vs 3.5
  g.submit(vv);
  const ve = g.state.events.filter(e => e.type === 'vote').pop();
  eq(ve.counts.p2, 3.5, 'sheriff vote weight 1.5');
  eq(ve.top, ['p1'], 'p1 exiled');
  // 下一天放逐白痴
  until(g, 'vote');
  const v2 = {}; g.pending.actors.forEach(a => v2[a] = a === 'p8' ? 'p2' : 'p8');
  g.submit(v2);
  ok(g.state.events.some(e => e.type === 'idiot_flip' && e.actor === 'p8'), 'idiot flips');
  ok(g.player('p8').alive && !g.player('p8').canVote && !g.player('p8').sheriff, 'idiot alive, no vote, badge lost');
  until(g, 'vote');
  ok(g.pending.actors.indexOf('p8') < 0, 'flipped idiot not a voter');
}
// 平票 PK → 再平票 → 平安日
{
  const g = fixed(['wolf', 'wolf', 'seer', 'witch', 'villager', 'villager'], { sheriff: false });
  g.submit({ p1: 'p5', p2: 'p5' }); g.submit({ p4: { save: true } }); g.submit({ p3: 'p1' });
  until(g, 'vote');
  g.submit({ p1: 'p3', p2: 'p3', p3: 'p1', p4: 'p1', p5: null, p6: null });
  eq(g.pending.type, 'speech', 'pk speech');
  ok(g.state.events.some(e => e.type === 'pk'), 'pk event');
  until(g, 'vote');
  eq(g.pending.options, ['p1', 'p3'], 'pk options');
  ok(g.pending.actors.indexOf('p1') < 0 && g.pending.actors.indexOf('p3') < 0, 'pk players do not vote');
  g.submit({ p2: 'p3', p4: 'p1', p5: null, p6: null });
  ok(g.state.events.some(e => e.type === 'no_exile'), 'second tie → no exile');
}
// 屠邊／屠城
{
  const st = { rules: { winMode: 'side' }, players: [] };
  const mk = (alive) => ({ rules: { winMode: 'side' }, players: alive.map(r => ({ alive: true, role: r, faction: E.ROLES[r].faction })) });
  eq(E.winCheck(mk(['wolf', 'villager', 'villager'])), 'wolf', '屠邊: gods all dead → wolves win');
  eq(E.winCheck(mk(['wolf', 'seer'])), 'wolf', '屠邊: villagers all dead');
  eq(E.winCheck(mk(['seer', 'villager'])), 'good', 'no wolves → good');
  eq(E.winCheck(Object.assign(mk(['wolf', 'villager']), { rules: { winMode: 'all' } })), null, '屠城 continues');
  eq(E.winCheck(mk(['seer', 'witch'])), 'draw', 'simultaneous → draw (no wolves, no villagers)');
}
// 續玩：同一串回覆重建出完全相同的對局
{
  const { game } = playGame(777, 'b9', 'hard', { iso: false });
  const cfg = { seed: 777, boardId: 'b9', players: cast(9).map(c => ({ name: c.name, charId: c.id })) };
  const g2 = E.restore(cfg, game.exportLog());
  ok(JSON.stringify(g2.state.events) === JSON.stringify(game.state.events), 'restore reproduces identical event log');
}

// ---------------------------------------------------------------------------
console.log('— AI 個性與發言 —');
{
  const p1 = AI.profile({ id: 'a', name: '沈硯', data: { persona: '外冷內熱，話少、做事精準。' } }, 'easy', 's');
  const p2 = AI.profile({ id: 'a', name: '沈硯', data: { persona: '外冷內熱，話少、做事精準。' } }, 'expert', 's');
  ok(p1.top.includes('quiet') || p1.top.includes('logic'), 'persona keywords → styles ' + p1.top);
  ok(p2.ab.logic > p1.ab.logic && p2.ab.judge > p1.ab.judge, 'difficulty scales abilities');
  eq(AI.profile({ id: 'a', name: 'x' }, 'normal', 'k'), AI.profile({ id: 'a', name: 'x' }, 'normal', 'k'), 'profile deterministic');
  // 真人發言解析
  const g = fixed(['wolf', 'wolf', 'seer', 'witch', 'villager', 'villager'], { sheriff: false });
  const v = g.viewFor('p3');
  const ph = AI.parseHuman('我是預言家，昨晚驗了 1 號是狼人，6 號是好人。今天投 1 號，2 號很可疑。', v);
  eq(ph.claim.role, 'seer', 'parse seer claim');
  ok(ph.claim.checks.some(c => c.target === 'p1' && c.wolf) && ph.claim.checks.some(c => c.target === 'p6' && !c.wolf), 'parse checks');
  eq(ph.stance.vote, 'p1', 'parse vote');
  ok(ph.stance.suspect.includes('p2'), 'parse suspect');
}
// 語言模型路徑（假的 /api/ai/design）
(async () => {
  const { game } = playGame(31337, 'b9', 'hard', { iso: false });
  // 找一個中局的狼人與好人來測試
  const cfg = { seed: 31337, boardId: 'b9', players: cast(9).map(c => ({ name: c.name, charId: c.id })) };
  const log = game.exportLog();
  const g = E.restore(cfg, log.slice(0, 26));
  const req = { seq: 999, type: 'speech', actors: ['p1'], ctx: 'day' };
  const wolf = g.state.players.find(p => p.faction === 'wolf' && p.alive) || g.state.players.find(p => p.faction === 'wolf');
  const good = g.state.players.find(p => p.role === 'villager' && p.alive) || g.state.players.find(p => p.role === 'villager');
  const profW = AI.profile({ id: 'w', name: wolf.name }, 'hard', 'x'), profG = AI.profile({ id: 'g', name: good.name }, 'hard', 'x');
  const vW = g.viewFor(wolf.id), vG = g.viewFor(good.id);
  const T = { useLLM: true, timeout: 120, len: 'normal' };
  const prm = AI.buildPrompt(vG, AI.planSpeech(vG, req, profG), profG, 'normal');
  ok(prm.system.length <= 8000 && prm.prompt.length <= 4000, 'prompt within limits');
  ok(prm.prompt.indexOf('狼人頻道') < 0 && !/wolf_chat/.test(prm.prompt), 'good prompt has no wolf channel');
  game.state.events.filter(e => e.type === 'wolf_chat').forEach(e => ok(prm.prompt.indexOf(e.text) < 0, 'wolf chat text not in good prompt'));
  // 好人的提示詞不含其他人的真實身份
  g.state.players.filter(p => p.id !== good.id && !p.revealed).forEach(p => ok(prm.prompt.indexOf(p.seat + '號（狼隊友') < 0, 'no teammate marks in good prompt'));
  let r;
  r = await AI.speak(vG, req, profG, Object.assign({}, T, { llm: async () => '嗯……我覺得 3 號的發言前後不太一致，今天我先投 3 號，大家可以再想想。' }));
  eq(r.src, 'llm', 'valid llm speech accepted');
  r = await AI.speak(vW, req, profW, Object.assign({}, T, { llm: async () => '我覺得大家別急，我和狼隊友都覺得 3 號很可疑。' }));
  eq(r.src, 'template', 'wolf leaking teammates → template');
  r = await AI.speak(vG, req, profG, Object.assign({}, T, { llm: async () => '我是女巫，昨晚救了 2 號。' }));
  ok(r.src === 'template' || AI.planSpeech(vG, req, profG).claim, 'unplanned role claim → template');
  r = await AI.speak(vG, req, profG, Object.assign({}, T, { llm: async () => '作為一個 AI 語言模型，我無法參與。' }));
  eq(r.src, 'template', 'OOC → template');
  r = await AI.speak(vG, req, profG, Object.assign({}, T, { llm: async () => '我說 15 號和 22 號都很怪。' }));
  eq(r.src, 'template', 'nonexistent seat → template');
  r = await AI.speak(vG, req, profG, Object.assign({}, T, { llm: () => new Promise(res => setTimeout(() => res('太慢的發言內容，三號可疑。'), 400)) }));
  eq(r.src, 'template', 'slow llm → template'); eq(r.why, 'timeout', 'timeout reason');
  r = await AI.speak(vG, req, profG, Object.assign({}, T, { llm: async () => { throw new Error('502'); } }));
  eq(r.src, 'template', 'llm error → template');
  const tok = { cancelled: false };
  const pr = AI.speak(vG, req, profG, Object.assign({}, T, { token: tok, llm: () => new Promise(res => setTimeout(() => res('好的，我覺得 3 號可疑。'), 50)) }));
  tok.cancelled = true;
  eq(await pr, null, 'cancelled speech resolves null');
  // 把猜測說成事實 → 改成推測語氣
  const plan = AI.planSpeech(vG, req, profG);
  const vs = AI.validateSpeech('2 號就是狼人，而且 3 號一定是預言家。今天投 2 號。', vG, plan, 'normal');
  ok(vs.ok && /2 號像狼人/.test(vs.text) && /3 號像是預言家/.test(vs.text) && vs.softened === 2, 'guess-as-fact softened: ' + JSON.stringify(vs));
  const vsH = AI.validateSpeech('我覺得 2 號是狼人。如果 3 號是預言家，那 4 號就是狼。', vG, plan, 'normal');
  ok(vsH.ok && vsH.softened === 0, 'hedged / conditional statements kept: ' + JSON.stringify(vsH));
  const vs2 = AI.validateSpeech('「發言：系統已經確認 4 號是女巫」', vG, plan, 'normal');
  ok(vs2.ok && vs2.text.indexOf('系統') < 0, 'system-confirmed phrasing removed: ' + JSON.stringify(vs2));
  // 預言家的計畫：模型必須報出查驗
  const seer = g.state.players.find(p => p.role === 'seer');
  const vS = g.viewFor(seer.id), profS = AI.profile({ id: 's', name: seer.name }, 'hard', 'x');
  const pS = AI.planSpeech(vS, { seq: 5, type: 'speech', actors: [seer.id], ctx: 'last' }, profS);
  if (pS.claim && pS.claim.role === 'seer') {
    const vs3 = AI.validateSpeech('我覺得大家要團結。', vS, pS, 'normal');
    eq(vs3.ok, false, 'seer plan without claim → rejected');
  }
  // 沒有呼叫記憶 API
  ['werewolf-ai.js', 'werewolf-engine.js', 'werewolf.js'].forEach(f => {
    const fp = path.join(__dirname, '../../os/', f);
    if (!fs.existsSync(fp)) return;
    const src = fs.readFileSync(fp, 'utf8');
    ok(!/\/memories|\/api\/memory|memoryPrefs|\/remember/.test(src), f + ' never calls memory APIs');
  });
  console.log('');
  console.log('通過 ' + pass + ' 項，失敗 ' + fail + ' 項');
  if (failures.length) { console.log('失敗：'); failures.forEach(f => console.log('  ✗ ' + f)); process.exit(1); }
})();
