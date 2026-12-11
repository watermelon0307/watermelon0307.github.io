// 迷霧劇場 MYSTERY THEATRE：引擎、結局、AI 提示隔離測試（node tools/mystery-test/run.js [每種難度局數]）
'use strict';
const path = require('path');
const OS = path.join(__dirname, '../../os');
global.window = global;
require(path.join(OS, 'mystery-scripts.js'));
const E = require(path.join(OS, 'mystery-engine.js'));
global.MysEngine = E;
const AI = require(path.join(OS, 'mystery-ai.js'));
const S = global.MysteryScripts;
const GAMES = Math.max(4, +process.argv[2] || 40);

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ✘ ' + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + '（得到 ' + JSON.stringify(a) + '，應為 ' + JSON.stringify(b) + '）');
function sect(t) { console.log('▸ ' + t); }

// 一局完整流程（AI 用示範台詞；me＝null 是觀劇模式）
function play(sid, diff, me, seed, myVote) {
  const sc = E.norm(S.get(sid));
  const st = E.create(sc, { mode: me ? 'solo' : 'watch', diff, n: sc.players.max });
  st.seed = seed;
  E.next(st, sc);
  E.setMe(st, sc, me);
  E.next(st, sc);
  AI.init(st, sc);
  let guard = 0;
  while (st.phase !== 'review' && guard++ < 30) {
    E.next(st, sc);
    if (st.phase === 'talk') st.cast.forEach((r) => { if (E.isAI(st, r)) AI.commitSay(st, sc, r, AI.demoSay(st, sc, r, 'talk')); });
    if (st.phase === 'search1' || st.phase === 'search2') {
      for (let k = 0; k < 6; k++) st.cast.forEach((r) => { if (E.isAI(st, r) || r === me) AI.act(st, sc, r); });
    }
    if (st.phase === 'discuss1') for (let k = 0; k < sc.flow.discuss1.rounds; k++) st.cast.forEach((r) => { if (E.isAI(st, r)) AI.commitSay(st, sc, r, AI.demoSay(st, sc, r, 'discuss1')); });
    if (st.phase === 'vote') {
      st.cast.forEach((r) => { if (E.isAI(st, r)) { AI.commitSay(st, sc, r, AI.demoSay(st, sc, r, 'vote')); E.vote(st, r, AI.aiVote(st, sc, r)); } });
      if (me) E.vote(st, me, myVote ? myVote(st, sc) : { target: E.culprit(sc), evidence: sc.vote.keys.filter((k) => E.knows(st, me, k)).slice(0, 3) });
    }
  }
  return { st, sc };
}

sect('內建劇本：格式、驗證、劇透檢查');
const all = S.list;
ok(Array.isArray(all) && all.length >= 7, '劇本清單至少 7 本（2 本可玩＋5 本籌備中）');
const playable = all.filter((s) => s.status === 'play');
eq(playable.map((s) => s.id).sort(), ['beforesnow', 'whiterabbit'], '可玩的是白兔與雪停之前');
['A01', 'A02', 'A04', 'A05', 'A06'].forEach((c) => ok(all.some((s) => s.code === c && s.status !== 'play'), c + ' 是籌備中'));
playable.forEach((s0) => {
  const sc = E.norm(S.get(s0.id)), v = E.validate(sc), sp = E.spoilers(sc);
  eq(v.filter((x) => x.lv === 'err').map((x) => x.m), [], s0.id + '：沒有格式錯誤');
  eq(v.map((x) => x.m), [], s0.id + '：也沒有警告');
  eq(sp, [], s0.id + '：角色本沒有劇透');
  ok(sc.roles.filter((r) => r.culprit).length === 1, s0.id + '：正好一位真兇');
  ok(sc.endings.length >= 2, s0.id + '：至少兩種結局');
  ok(sc.timeline.length >= 4, s0.id + '：有完整時間線');
  ok(sc.clues.every((c) => sc.props.some((p) => p.clues.indexOf(c.id) >= 0) || c.open), s0.id + '：每張線索都找得到（道具或拆開）');
});
const R = E.norm(S.get('whiterabbit'));
eq(R.roles.length, 4, '白兔：4 個角色');
eq(R.acts, 2, '白兔：兩幕');
ok(R.clues.length >= 18, '白兔：至少 18 張線索（' + R.clues.length + '）');
ok(R.endings.length >= 3, '白兔：至少 3 種結局（' + R.endings.length + '）');
ok(R.clues.some((c) => c.puzzle && c.puzzle.kind === 'jigsaw'), '白兔：有拼圖線索');
ok(R.clues.some((c) => c.audio), '白兔：有錄音線索');
ok(R.clues.some((c) => c.code), '白兔：有密碼鎖');
// 原創：不可以出現市售劇本殺的名字
const banned = ['生還之日', '陌生人', '桐花中路', '協濟醫院'];
const blob = JSON.stringify(S.list.map((s) => S.get(s.id) || s));
banned.forEach((w) => ok(blob.indexOf(w) < 0, '劇本資料裡沒有「' + w + '」'));

sect('驗證會擋下壞劇本');
const bad = E.validate(E.norm({ title: '', roles: [], clues: [] }));
ok(bad.some((x) => x.lv === 'err'), '空劇本會被擋下');
const leak = JSON.parse(JSON.stringify(S.get('whiterabbit')));
const innocent = leak.roles.find((r) => !r.culprit);
innocent.secret += '其實顧遙就是兇手。';
ok(E.spoilers(E.norm(leak)).length > 0, '無辜角色的角色本寫出兇手 → 劇透檢查抓得到');

sect('狀態機：階段順序與存讀檔');
{
  const sc = E.norm(S.get('whiterabbit'));
  const st = E.create(sc, { mode: 'solo', diff: 'normal', n: 4 });
  const seen = [st.phase];
  E.next(st, sc); seen.push(st.phase); E.setMe(st, sc, 'xiaoman');
  for (let i = 0; i < 20 && st.phase !== 'review'; i++) { if (st.phase === 'vote') E.vote(st, 'xiaoman', { target: 'yao', evidence: [] }); E.next(st, sc); seen.push(st.phase); }
  eq(seen.filter((p, i) => seen.indexOf(p) === i), E.phases(sc), '白兔依序走完所有階段');
  const snow = E.norm(S.get('beforesnow'));
  ok(E.phases(snow).every((p) => E.ORDER.indexOf(p) >= 0), '雪停之前的階段都在標準流程裡');
  ok(E.clone(st).phase === 'review', '存檔可以完整複製');
}

sect('搜證：次數、私人線索、密碼鎖');
{
  const sc = E.norm(S.get('whiterabbit'));
  const st = E.create(sc, { mode: 'solo', diff: 'normal', n: 4 });
  E.next(st, sc); E.setMe(st, sc, 'xiaoman'); AI.init(st, sc);
  while (st.phase !== 'search1') E.next(st, sc);
  const pts0 = st.points.xiaoman;
  ok(pts0 > 0, '搜證開始時有次數');
  const prop = sc.props.find((p) => E.areaOpen(st, sc, p.area) && p.clues.length && !p.lock);
  const r1 = E.search(st, sc, 'xiaoman', prop.id);
  ok(r1 && r1.ok !== false, '可以搜一個開放區域的道具');
  eq(st.points.xiaoman, pts0 - 1, '搜一次扣一次');
  const got = r1.clue;
  ok(E.knows(st, 'xiaoman', got), '找到的線索在自己手上');
  if (!r1.pub) ok(!E.knows(st, 'yao', got), '別人看不到你的私人線索');
  const priv = sc.props.find((p) => p.area === prop.area && p.id !== prop.id && p.clues.some((k) => E.clueOf(sc, k).vis === 'private' && !E.clueOf(sc, k).code));
  if (priv) { const r2 = E.search(st, sc, 'xiaoman', priv.id); if (r2.ok && !r2.pub) { ok(E.knows(st, 'xiaoman', r2.clue), '私人線索在自己手上'); ok(!E.knows(st, 'yao', r2.clue) && !E.isPublic(st, r2.clue), '別人看不到你的私人線索'); } }
  const lockClue = sc.clues.find((c) => c.code);
  ok(!!lockClue, '有上鎖的線索');
  if (lockClue) {
    const ptsB = st.points.xiaoman;
    const bad2 = E.tryCode(st, sc, 'xiaoman', lockClue.id, '0000');
    ok(!bad2 || !bad2.ok, '錯的密碼打不開');
    eq(st.points.xiaoman, ptsB, '輸錯密碼不扣次數');
    while (st.phase !== 'search2') E.next(st, sc);
    const good2 = E.tryCode(st, sc, 'xiaoman', lockClue.id, lockClue.code);
    ok(good2 && good2.ok, '對的密碼打得開（' + lockClue.code + '）');
    ok(E.knows(st, 'xiaoman', lockClue.id), '打開後線索在自己手上');
  }
}

sect('結局：多種結局都走得到、計分合理');
{
  const seen = {};
  ['easy', 'normal', 'hard', 'expert'].forEach((diff) => {
    const t = {};
    for (let i = 1; i <= GAMES; i++) { const { st } = play('whiterabbit', diff, null, i * 7919 + diff.length); t[st.result.ending] = (t[st.result.ending] || 0) + 1; seen[st.result.ending] = 1; }
    console.log('    觀劇 ' + diff + '：' + JSON.stringify(t));
  });
  ok(Object.keys(seen).length >= 2, 'AI 自己玩會走出不同結局');
  // 玩家指認真兇、拿齊關鍵證據 → 好結局
  const good = play('whiterabbit', 'normal', 'xiaoman', 12345, (st, sc) => { sc.vote.keys.forEach((k) => { E.learn ? E.learn(st, 'xiaoman', k) : null; }); return { target: 'yao', evidence: sc.vote.keys.slice(0, 3) }; });
  ok(['tomorrow', 'goodnight'].indexOf(good.st.result.ending) >= 0 || good.st.result.vr === 'culprit', '指認真兇時結局是「找到真兇」系列（' + good.st.result.ending + '）');
  // 玩家與 AI 都投錯人 → 錯誤結局
  const wrong = play('whiterabbit', 'normal', 'xiaoman', 777, () => ({ target: 'han', evidence: [] }));
  if (wrong.st.result.target !== 'yao') ok(['wrong', 'fog'].indexOf(wrong.st.result.ending) >= 0, '指認錯人時是錯誤結局（' + wrong.st.result.ending + '）');
  const sc = good.sc, st = good.st;
  ok(st.result.score && st.result.score.total >= 0 && st.result.score.total <= 100, '分數在 0–100（' + (st.result.score && st.result.score.total) + '）');
  ok(E.timeline(st, sc).length > 0, '復盤有時間線');
  ok(Array.isArray(E.missed(st, sc)), '復盤列出漏掉的線索');
  const snowSc = E.norm(S.get('beforesnow'));
  const snow = play('beforesnow', 'easy', snowSc.roles[0].id, 99);
  ok(snow.st.phase === 'review' && !!snow.st.result.ending, '雪停之前（新手教學）可以玩完（' + snow.st.result.ending + '）');
}

sect('AI 提示隔離：只看得到自己的角色本與手上的線索');
{
  const sc = E.norm(S.get('whiterabbit'));
  const st = E.create(sc, { mode: 'watch', diff: 'normal', n: 4 });
  E.next(st, sc); E.setMe(st, sc, null); E.next(st, sc); AI.init(st, sc);
  // 推到第二幕搜證，讓大家手上都有東西
  let g = 0;
  while (st.phase !== 'search2' && g++ < 20) { E.next(st, sc); if (/^search/.test(st.phase)) for (let k = 0; k < 4; k++) st.cast.forEach((r) => AI.act(st, sc, r)); }
  const truth = [sc.truth.summary, sc.truth.why, sc.truth.irony].filter(Boolean);
  const frag = (t) => String(t).replace(/\s+/g, '').slice(0, 24);
  sc.roles.forEach((Rr) => {
    const r = Rr.id;
    ['talk', 'discuss1', 'search2', 'vote'].forEach((ph) => {
      const text = AI.system(st, sc, r) + '\n' + AI.prompt(st, sc, r, ph);
      const flat = text.replace(/\s+/g, '');
      sc.roles.filter((o) => o.id !== r).forEach((o) => {
        ok(flat.indexOf(frag(o.secret)) < 0, Rr.name + '（' + ph + '）看不到「' + o.name + '」的秘密');
        if (o.memory1) ok(flat.indexOf(frag(o.memory1)) < 0, Rr.name + '（' + ph + '）看不到「' + o.name + '」的記憶');
      });
      truth.forEach((t) => ok(flat.indexOf(frag(t)) < 0, Rr.name + '（' + ph + '）看不到真相'));
      if (!Rr.culprit) ok(text.indexOf('你是真兇') < 0, Rr.name + '（' + ph + '）不會被告知自己是真兇');
      // 沒公開、也不在自己手上的線索，內容不會出現
      sc.clues.filter((c) => !E.knows(st, r, c.id) && !E.isPublic(st, c.id)).forEach((c) => {
        ok(flat.indexOf(frag(c.text)) < 0, Rr.name + '（' + ph + '）看不到別人的線索 ' + c.id);
      });
    });
    ok(AI.system(st, sc, r).indexOf('你是真兇') >= 0 === Rr.culprit, Rr.name + '：只有真兇被告知要說謊');
  });
  // 第一幕不會看到第二幕記憶
  const st1 = E.create(sc, { mode: 'watch', diff: 'normal', n: 4 });
  E.next(st1, sc); E.setMe(st1, sc, null); E.next(st1, sc); AI.init(st1, sc);
  sc.roles.filter((x) => x.memory2).forEach((x) => ok(AI.system(st1, sc, x.id).replace(/\s+/g, '').indexOf(frag(x.memory2)) < 0, x.name + '：第一幕看不到第二幕記憶'));
  // 主持人提問：不給真相、不給別人的線索
  const dm = AI.dmPrompt(st, sc, '兇手是誰？', 'xiaoman');
  const dmFlat = (dm.system + dm.prompt).replace(/\s+/g, '');
  truth.forEach((t) => ok(dmFlat.indexOf(frag(t)) < 0, '主持人看不到真相'));
  sc.roles.forEach((o) => ok(dmFlat.indexOf(frag(o.secret)) < 0, '主持人看不到「' + o.name + '」的秘密'));
  // 私聊提示只用被問的那位的資料
  const wp = AI.whisperPrompt(st, sc, 'zhi', '你昨晚在哪裡？', 'xiaoman');
  sc.roles.filter((o) => o.id !== 'zhi').forEach((o) => ok((wp.system + wp.prompt).replace(/\s+/g, '').indexOf(frag(o.secret)) < 0, '私聊：白芷看不到「' + o.name + '」的秘密'));
}

sect('AI 回覆：跳出角色的話不採用、只能公開自己手上的線索');
{
  const sc = E.norm(S.get('whiterabbit'));
  const st = E.create(sc, { mode: 'watch', diff: 'normal', n: 4 });
  E.next(st, sc); E.setMe(st, sc, null); E.next(st, sc); AI.init(st, sc);
  const p1 = AI.parse(st, sc, 'yao', '{"say":"作為一個 AI 語言模型，我無法回答","suspect":"","share":[]}');
  ok(p1 === null, '提到 AI 的回覆會被判定跳出角色、不採用');
  const p2 = AI.parse(st, sc, 'yao', '{"say":"我整晚都在店裡。","suspect":"韓守一","share":["C99","C01"]}');
  ok(p2 && p2.text === '我整晚都在店裡。', '正常 JSON 回覆會被讀出台詞');
  ok(!(p2.share || []).some((k) => !E.knows(st, 'yao', k)), '不能公開自己手上沒有的線索');
}

sect('估算 AI 呼叫次數');
{
  const sc = E.norm(S.get('whiterabbit'));
  const n = AI.estimate(sc, { n: 4, mode: 'solo', whisper: true });
  ok(n && n.base > 0 && n.max >= n.base, '回傳估算次數（約 ' + (n && n.base) + '–' + (n && n.max) + ' 次）');
  const w = AI.estimate(sc, { n: 4, mode: 'watch', whisper: true });
  ok(w && w.base >= n.base, '觀劇模式（四位都是 AI）估得比較多');
}

console.log('\n' + (fail ? '✘' : '✔') + ' 通過 ' + pass + '，失敗 ' + fail);
process.exit(fail ? 1 : 0);
