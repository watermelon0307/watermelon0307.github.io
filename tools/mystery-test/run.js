// 迷霧劇場 MYSTERY THEATRE：引擎、結局、AI 提示隔離測試（node tools/mystery-test/run.js [每種難度局數]）
'use strict';
const path = require('path');
const OS = path.join(__dirname, '../../os');
global.window = global;
require(path.join(OS, 'mystery-scripts.js'));
require(path.join(OS, 'mystery-script-wangchuan.js'));
require(path.join(OS, 'mystery-script-manor.js'));
const B = require(path.join(OS, 'mystery-book-engine.js'));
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
ok(Array.isArray(all) && all.length >= 9, '劇本清單至少 9 本（2 本原創＋2 本授權改編可玩＋5 本籌備中）');
eq(all.filter((s) => s.status === 'play' || s.format === 'book').map((s) => s.id).sort(), ['aisimanor', 'beforesnow', 'wangchuan', 'whiterabbit'], '可玩的是白兔、雪停之前、忘川、庄园密探');
eq(S.playable.map((s) => s.id).sort(), ['aisimanor', 'beforesnow', 'wangchuan', 'whiterabbit'], '建立包廂的劇本清單也是這四本');
const playable = all.filter((s) => s.status === 'play' && s.format !== 'book');
eq(playable.map((s) => s.id).sort(), ['beforesnow', 'whiterabbit'], '原創可玩的是白兔與雪停之前');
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
// 原創：不可以出現市售劇本殺的名字（已授權改編的劇本是原作原文，不在這個檢查裡）
const banned = ['生還之日', '陌生人', '桐花中路', '協濟醫院'];
const blob = JSON.stringify(S.list.filter((s) => !s.license).map((s) => S.get(s.id) || s));
ok(S.list.filter((s) => s.license).every((s) => s.format === 'book' && s.license === '原作授權改編'), '授權改編的劇本都標「原作授權改編」');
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


// ═════════════════════ 已授權改編（書本格式）：忘川、庄园密探 ═════════════════════
const fs = require('fs');
function playBook(sid, mode, me, o) {
  o = o || {};
  const sc = E.norm(S.get(sid));
  const st = B.create(sc, { mode, diff: o.diff || 'normal', seed: o.seed || 1 });
  let guard = 0, stuck = '';
  while (guard++ < 60) {
    const x = B.step(st, sc);
    if (x.ph === 'cast' && mode === 'duo') B.setMe(st, sc, me);
    B.aiSeats(st).forEach((r) => { if (x.partner && x.partner[r]) B.demoPartner(st, sc, r, 'step').forEach((l) => st.chat.push({ who: r, text: l, step: x.id })); });
    if (x.choice && !st.choice) B.choose(st, sc, (mode === 'one' || (mode === 'duo' && me === sc.choice.by)) ? o.choice : B.demoChoice(st, sc));
    if (x.form === 'pieces') { Object.keys(sc.quiz.pieces).forEach((r) => B.setPiece(st, r, (mode === 'watch' || (mode === 'duo' && r !== me)) ? B.demoPiece(st, sc, r) : o.pieces(r, sc))); B.judge(st, sc); }
    if (x.ph === 'review') break;
    if (!B.next(st, sc)) { stuck = x.id + '：' + B.blocked(st, sc); break; }
  }
  return { st, sc, stuck };
}
// 一份紙本「獨有」的一段字（兩人劇本有些段落是一樣的，比對前綴會誤判）
function fp(sc, k) {
  const t = B.plain(sc.docs[k].text), others = Object.keys(sc.docs).filter((x) => x !== k).map((x) => B.plain(sc.docs[x].text)).join('\n');
  for (let i = 0; i + 18 <= t.length; i += 3) { const w = t.slice(i, i + 18); if (w.indexOf('\n') < 0 && others.indexOf(w) < 0) return w; }
  return t.slice(0, 18);
}
const right = (r, sc) => Object.assign({}, sc.quiz.pieces[r].answer);
const wrongName = (r, sc) => Object.assign({}, sc.quiz.pieces[r].answer, { name: '无名' });

sect('授權改編：格式、紙本、圖片');
['wangchuan', 'aisimanor'].forEach((sid) => {
  const raw = S.get(sid), sc = E.norm(raw);
  ok(sc.format === 'book' && sc.hans === true, sid + '：書本格式、簡體原文');
  eq(B.validate(sc).map((x) => x.m), [], sid + '：格式沒有錯誤');
  ok(sc.license === '原作授權改編' && raw.tier && sc.free, sid + '：標「原作授權改編」、第一版免費');
  ok(raw.cats.indexOf('emotion') >= 0 && raw.cats.indexOf('mystery') >= 0, sid + '：分類在情感與推理');
  ok(sc.endings.length >= 2 && sc.endings.every((e) => e.lines.length >= 3 && e.quote), sid + '：至少兩種結局、都有放映字幕');
  // 每份紙本都發得出去（某一步會拿到，或是結局／復盤用）
  const given = {}; sc.steps.forEach((x) => Object.keys(x.give || {}).forEach((r) => x.give[r].forEach((k) => { given[k] = 1; })));
  (sc.review.docs || []).forEach((k) => { given[k] = 1; }); sc.endings.forEach((e) => { if (e.doc) given[e.doc] = 1; });
  eq(Object.keys(sc.docs).filter((k) => !given[k]), [], sid + '：每份紙本都有地方拿到');
  // 圖片：都在 os/mystery/assets/<id>/、單張 < 250KB、整本 < 6MB
  const dir = path.join(OS, 'mystery/assets', sid), imgs = {};
  Object.keys(sc.docs).forEach((k) => { if (sc.docs[k].img) imgs[sc.docs[k].img] = 1; });
  sc.roles.forEach((r) => { if (r.img) imgs[r.img] = 1; }); Object.keys(sc.npcs).forEach((n) => { imgs[sc.npcs[n].img] = 1; });
  const miss = Object.keys(imgs).filter((k) => !fs.existsSync(path.join(dir, k + '.webp')));
  eq(miss, [], sid + '：圖片都在');
  const sizes = fs.readdirSync(dir).map((f) => fs.statSync(path.join(dir, f)).size);
  ok(sizes.every((n) => n < 250 * 1024), sid + '：每張圖 < 250KB');
  ok(sizes.reduce((a, b) => a + b, 0) < 6 * 1024 * 1024, sid + '：圖片總量 < 6MB（' + Math.round(sizes.reduce((a, b) => a + b, 0) / 1024) + 'KB）');
  ok(!/夸克|扫描王/.test(JSON.stringify(raw.docs)), sid + '：沒有掃描 App 的浮水印字樣');
});
{
  const W = E.norm(S.get('wangchuan')), Mn = E.norm(S.get('aisimanor'));
  eq([W.players.min, W.players.max, Mn.players.min, Mn.players.max], [1, 2, 2, 2], '人數：忘川 1–2 人、庄园密探 2 人');
  eq(W.theme + '/' + Mn.theme, 'river/manor', '主題：忘川 river、庄园密探 manor');
  ok(['灵堂', '花园 · 槲寄生树', '管家肯特的房间', '庄园大门'].every((n) => Mn.areas.some((a) => a.name === n)), '庄园密探有灵堂、花园、管家房间、大门');
  ok(['忘川河畔', '孟婆茶亭', '奈何桥'].every((n) => W.areas.some((a) => a.name === n)), '忘川有忘川河畔、孟婆茶亭、奈何桥');
  eq(Mn.author, '八也', '庄园密探：作者照原作版權頁');
  eq(W.author, '', '忘川：原作沒印作者，留空');
  eq(Object.keys(Mn.npcs).sort(), ['gardener', 'kent', 'philip', 'tom'], '庄园密探：四位可以詢問的 NPC');
  eq(['kent', 'gardener', 'philip', 'tom'].map((n) => Mn.npcs[n].docs.length), [2, 4, 3, 4], '口供卡：肯特 2、园丁 4、菲利普 3、汤姆 4（共 13 張）');
  ok(W.docs.jig.puzzle && W.docs.jig.puzzle.kind === 'jigsaw', '忘川：拼圖線索要先拼好');
  ok(Object.keys(W.docs).filter((k) => W.docs[k].kind === 'fold').length === 6, '忘川：記憶折頁 A–F');
  ok(Object.keys(W.docs).filter((k) => W.docs[k].kind === 'memory').length === 16, '忘川：記憶碎片 01–16');
  ok(Mn.docs.scene.missing === true, '庄园密探：缺件的现场照片標成缺件');
}

sect('授權改編：流程走得完、所有結局都走得到');
{
  let r = playBook('wangchuan', 'duo', 'blue', { pieces: right });
  ok(!r.stuck && r.st.phase === 'review' && r.st.ended, '忘川 雙人（蓝）：走到復盤' + (r.stuck ? '（卡在 ' + r.stuck + '）' : ''));
  eq(r.st.result.ending, 'he', '忘川：姓名與生辰都對 → HE');
  ok(r.st.know.blue.indexOf('memB') < 0 && r.st.know.pink.indexOf('memA') < 0, '忘川：蓝拿不到粉的記憶、粉拿不到蓝的');
  ok(r.st.know.blue.indexOf('c01') >= 0 && r.st.know.pink.indexOf('c01') >= 0, '忘川：其他線索兩人都拿得到');
  r = playBook('wangchuan', 'duo', 'pink', { pieces: wrongName });
  eq(r.st.result.ending, 'be', '忘川：姓名寫錯 → BE');
  r = playBook('wangchuan', 'duo', 'blue', { pieces: (k, sc) => Object.assign(right(k, sc), { birth: '1994年5月24日', name: ' 姜雨 ' }) });
  eq(r.st.result.ending, 'he', '忘川：生日寫成「1994年5月24日」、姓名有空白也算對');
  r = playBook('wangchuan', 'one', null, { pieces: right });
  ok(!r.stuck && r.st.result.ending === 'he' && r.st.me === null, '忘川 單人：一人走完、HE');
  r = playBook('wangchuan', 'watch', null, {});
  eq(r.st.result.ending, 'he', '忘川 觀劇（普通）：AI 答對 → HE');
  const ex = {}; for (let i = 0; i < 24; i++) { const z = playBook('wangchuan', 'watch', null, { diff: 'expert', seed: i }); ex[z.st.result.ending] = (ex[z.st.result.ending] || 0) + 1; }
  ok(ex.he > 0 && ex.be > 0, '忘川 觀劇（專家）：AI 有時會答錯 ' + JSON.stringify(ex));
  ok(B.blocked(B.create(E.norm(S.get('wangchuan')), { mode: 'duo' }), E.norm(S.get('wangchuan'))) === '', '忘川：入場不擋');

  r = playBook('aisimanor', 'duo', 'ed', { choice: 'kill' });
  ok(!r.stuck && r.st.phase === 'review', '庄园密探 雙人（爱德华）殺：走到復盤' + (r.stuck ? '（卡在 ' + r.stuck + '）' : ''));
  eq(r.st.result.ending, 'kill', '庄园密探：選擇殺死爱丽丝 → 「你不是人」');
  ok(r.st.know.al.indexOf('al10') >= 0 && r.st.know.al.indexOf('al11') >= 0 && r.st.know.al.indexOf('al12') < 0, '殺：爱丽丝讀第 10、11 頁，不會拿到第 12 頁');
  ok(r.st.know.ed.indexOf('t-gardener3') >= 0 && r.st.know.ed.indexOf('t-gardener4') < 0, '殺：园丁口供 3，不是 4');
  r = playBook('aisimanor', 'duo', 'ed', { choice: 'protect' });
  eq(r.st.result.ending, 'protect', '庄园密探：選擇保護爱丽丝 → 「你是一个好人」');
  ok(r.st.know.ed.indexOf('ed11') >= 0 && r.st.know.al.indexOf('al13') >= 0 && r.st.know.ed.indexOf('ed10') < 0, '保護：爱德华讀第 11 頁、爱丽丝讀第 12、13 頁');
  const al = {}; for (let i = 0; i < 30; i++) { const z = playBook('aisimanor', 'duo', 'al', { seed: i }); al[z.st.result.ending] = (al[z.st.result.ending] || 0) + 1; }
  ok(al.kill > 0 && al.protect > 0 && al.protect > al.kill, '庄园密探 雙人（爱丽丝，AI 爱德华抉擇）：兩種結局都會出現、保護比較多 ' + JSON.stringify(al));
  r = playBook('aisimanor', 'watch', null, {});
  ok(!r.stuck && !!r.st.result, '庄园密探 觀劇：走得完');
  const sc = E.norm(S.get('aisimanor')), st = B.create(sc, { mode: 'duo' });
  B.next(st, sc); ok(B.next(st, sc) === null && /角色/.test(B.blocked(st, sc)), '庄园密探：沒選角色不能往下');
  B.setMe(st, sc, 'al'); while (B.step(st, sc).id !== 'p9') B.next(st, sc);
  ok(B.next(st, sc) === null, '庄园密探：還沒抉擇不能往下');
  ok(B.choose(st, sc, 'nope') === false && B.choose(st, sc, 'protect') && B.choose(st, sc, 'kill') === false, '抉擇只能選一次、只能選選項裡的');
  const s2 = B.create(sc, { mode: 'one' });
  eq(s2.opts.mode, 'duo', '庄园密探是 2 人本：沒有單人模式');
}

sect('授權改編：AI 提示隔離（搭檔只看得到自己那份、NPC 只依口供）');
{
  const sc = E.norm(S.get('aisimanor')), st = B.create(sc, { mode: 'duo' });
  B.next(st, sc); B.setMe(st, sc, 'ed'); while (B.step(st, sc).id !== 'p8') B.next(st, sc);
  const sys = B.partnerSystem(st, sc, 'al'), pr = B.partnerPrompt(st, sc, 'al', 'step');
  const all = sys + pr;
  ok(pr.indexOf(fp(sc, 'al08')) >= 0, '搭檔（爱丽丝）的提示有她自己的第 8 頁');
  ok(pr.indexOf(B.plain(sc.docs['t-philip3'].text).slice(0, 30)) >= 0, '搭檔的提示有她問到的口供');
  ok(['ed08', 'ed02', 'edm7', 't-kent1', 't-tom4', 'baptism'].every((k) => all.indexOf(fp(sc, k)) < 0), '搭檔的提示沒有爱德华那份（劇本頁、記憶碎片、他問到的口供、洗禮文書）');
  ok(['r03', 'r04', 'r05', 'agentB', 'al11', 'al13', 'letterE'].every((k) => all.indexOf(fp(sc, k)) < 0), '搭檔的提示沒有真相解析、還沒發的信封、結局頁');
  ok(all.indexOf('你不是人') < 0 && all.indexOf('你是一个好人') < 0, '搭檔的提示沒有結局名稱');
  const ep = B.partnerPrompt(st, sc, 'ed', 'reply', '你是谁？');
  ok(ep.indexOf(fp(sc, 'al08')) < 0 && ep.indexOf(fp(sc, 'alm1')) < 0 && ep.indexOf(fp(sc, 'ed08')) >= 0, '反過來：爱德华的提示沒有爱丽丝的紙本');
  // NPC：只依「這個角色已經問到」的口供
  const s3 = B.create(sc, { mode: 'duo' }); B.next(s3, sc); B.setMe(s3, sc, 'ed'); while (B.step(s3, sc).id !== 'p2') B.next(s3, sc);
  let np = B.npcSystem(s3, sc, 'kent') + B.npcPrompt(s3, sc, 'kent', 'ed', '钥匙在谁手里？', []);
  ok(np.indexOf(B.plain(sc.docs['t-kent1'].text).slice(0, 30)) >= 0, 'NPC（肯特）的提示有口供 1');
  ok(np.indexOf(B.plain(sc.docs['t-kent2'].text).slice(0, 30)) < 0, '還沒問到的口供 2 不在提示裡');
  ok(['r04', 'agentA', 'ed02', 'al02', 't-tom1'].every((k) => np.indexOf(fp(sc, k)) < 0), 'NPC 的提示沒有真相、信封、劇本頁、別人的口供');
  ok(/只能根据下面的“口供原文”回答/.test(np), 'NPC 被要求只依口供原文回答');
  eq(B.npcDocs(s3, sc, 'philip', 'ed'), [], '爱德华沒問過菲利普：沒有可用的口供');
  eq(B.demoNpc(s3, sc, 'kent', 'ed', ''), B.plain(sc.docs['t-kent1'].text), '沒有 AI：NPC 直接說出口供全文');
  const dq = B.demoNpc(s3, sc, 'kent', 'ed', '钥匙在谁那里保管？');
  ok(dq && B.plain(sc.docs['t-kent1'].text).indexOf(dq.slice(0, 12)) >= 0 && /钥匙/.test(dq), '沒有 AI 的追問：從口供原文找相關的句子（' + dq.slice(0, 24) + '…）');
  while (B.step(s3, sc).id !== 'p5') B.next(s3, sc);
  np = B.npcPrompt(s3, sc, 'kent', 'ed', '为什么生气？', []);
  ok(np.indexOf(B.plain(sc.docs['t-kent2'].text).slice(0, 30)) >= 0, '問到口供 2 之後，提示才有口供 2');
  // 示範搭檔：要隱瞞身分的爱德华，不會從自己的劇本頁與記憶碎片摘句
  const s4 = B.create(sc, { mode: 'duo' }); B.next(s4, sc); B.setMe(s4, sc, 'al'); while (B.step(s4, sc).id !== 'p3') B.next(s4, sc);
  const rep = B.demoPartner(s4, sc, 'ed', 'reply', '你是不是警察？你的证件呢？').join('');
  ok(rep.indexOf('根本就不是警察') < 0 && rep.indexOf('流浪汉') < 0, '示範的爱德華不會說出自己不是警察');
  const sh = B.shareable(s4, sc, 'ed');
  ok(sh.indexOf('ed01') < 0 && sh.indexOf('edm2') < 0 && sh.indexOf('t-tom2') >= 0, '爱德华能轉述的只有口供與證物');
  // 忘川
  const W = E.norm(S.get('wangchuan')), w = B.create(W, { mode: 'duo' }); B.next(w, W); B.setMe(w, W, 'blue'); while (B.step(w, W).id !== 'zaixu') B.next(w, W);
  const wp = B.partnerSystem(w, W, 'pink') + B.partnerPrompt(w, W, 'pink', 'answer', '你的名字和生日？');
  ok(['memA', 'memC', 'memE', 'f01', 'f12', 'zy1'].every((k) => wp.indexOf(fp(W, k)) < 0), '忘川：粉色搭檔的提示沒有蓝色的記憶與碎片');
  ok(['memB', 'f16'].every((k) => wp.indexOf(fp(W, k)) >= 0), '忘川：粉色搭檔的提示有自己的記憶');
  ok(wp.indexOf('1994') < 0 && wp.indexOf('姜雨') < 0 && wp.indexOf('林晚秋') >= 0 === (wp.indexOf(W.docs.c02.text.slice(0, 10)) >= 0), '忘川：提示沒有答案（只有公開線索裡原本就有的名字）');
  ok(wp.indexOf('只能转述') >= 0, '忘川：搭檔被要求只能轉述');
  ok(B.demoPartner(w, W, 'pink', 'reply', '你记得蝴蝶项链吗').join('').length > 0, '忘川：示範搭檔會從自己的記憶找相關的話回答');
  ok(B.clean('作为一个AI，我不能') === '' && B.clean('「我记得那天。」') === '我记得那天。', 'AI 回覆：跳出角色的不採用、去掉引號');
  eq(B.parseChoice(sc, '我选择 protect'), 'protect', 'AI 抉擇：讀得懂選項代號');
}
sect('授權改編：估算 AI 呼叫次數');
{
  const W = E.norm(S.get('wangchuan'));
  const a = B.estimate(W, { mode: 'solo' }), b = B.estimate(W, { mode: 'watch' }), c = B.estimate(W, { mode: 'one' });
  ok(a.base > 0 && b.base > a.base && c.base === 0, '雙人有估算、觀劇比較多、單人不需要搭檔（' + [a.base, b.base, c.base].join('/') + '）');
}

console.log('\n' + (fail ? '✘' : '✔') + ' 通過 ' + pass + '，失敗 ' + fail);
process.exit(fail ? 1 : 0);
