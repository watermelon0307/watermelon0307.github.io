/* 桌遊共用「AI 玩家個性」的測試：node tools/tabletop-test/run.js
 * - 與狼人殺原本的 WWAI.profile 逐欄比對（風格、主要風格、能力、種子、口頭禪…必須一模一樣）
 * - 氣質在 0…1、同樣的輸入結果固定；難度不改變個性
 * - 台詞：每種風格、每個事件都有，沒有留下 {記號}，沒給對象時不會說出要對象的句子
 * - choose／slip：能力與難度越高越準
 * - 換算成大富翁的參數：四種內建個性、數值範圍、明顯的人設對到合理的個性
 */
'use strict';
const path = require('path');
const E = require(path.join(__dirname, '../../os/werewolf-engine.js'));
global.WWEngine = E;
const WW = require(path.join(__dirname, '../../os/werewolf-ai.js'));
const TT = require(path.join(__dirname, '../../os/tabletop-ai.js'));

let pass = 0, fail = 0; const failures = [];
function ok(cond, msg) { if (cond) pass++; else { fail++; if (failures.length < 40) failures.push(msg); } }
function eq(a, b, msg) { ok(JSON.stringify(a) === JSON.stringify(b), msg + '（得到 ' + JSON.stringify(a) + '，應為 ' + JSON.stringify(b) + '）'); }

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
  ['葉深', '大膽、愛冒險、熱血衝動的賽車手。', '語速快。', ['衝了！']],
  ['無名', '', '', []]
];
const chars = PERSONAS.map((p, i) => ({ id: 'c' + i, name: p[0], data: { persona: p[1], occupation: '', speech: { notes: p[2], catchphrases: p[3] } } }));
const guests = [{ name: '路人甲', guest: true, persona: '安靜內向', notes: '', catch: ['嗯'] }, { name: '只有名字' }, {}];
const DIFFS = ['easy', 'normal', 'hard', 'expert', 'whatever'];

// ── 1. 與 WWAI.profile 相同 ──
let cmp = 0;
chars.concat(guests).forEach((ch) => DIFFS.forEach((d) => ['', 'g1', 'room-42', '2026-12-01'].forEach((salt) => {
  const a = WW.profile(ch, d, salt), b = TT.profile(ch, d, salt);
  ['id', 'name', 'guest', 'persona', 'notes', 'occupation', 'catch', 'voice', 'styles', 'top', 'ab', 'diff', 'seed'].forEach((k) => eq(b[k], a[k], '與狼人殺的 profile 不同：' + (ch.name || '?') + '／' + d + '／' + salt + '／' + k));
  cmp++;
})));
eq(TT.hash('餘溫'), E.hash('餘溫'), 'hash 與引擎相同');
{ const r1 = TT.rng(12345), r2 = E.rng(12345); let same = true; for (let i = 0; i < 50; i++) if (r1() !== r2()) same = false; ok(same, 'rng 與引擎相同'); }
eq(TT.STYLES.map((s) => s.id + s.kw.source), WW.STYLES.map((s) => s.id + s.kw.source), '風格名單與關鍵字相同');
eq(TT.DIFFICULTY, WW.DIFFICULTY, '難度表相同');

// ── 2. 氣質 ──
chars.forEach((ch) => {
  const p = TT.profile(ch, 'normal', 'g1'), q = TT.profile(ch, 'normal', 'g1'), h = TT.profile(ch, 'expert', 'g1');
  eq(p.temper, q.temper, '氣質要可重現：' + ch.name);
  TT.TEMPER.forEach((k) => ok(p.temper[k] >= 0 && p.temper[k] <= 1, '氣質超出 0…1：' + ch.name + '.' + k + '=' + p.temper[k]));
  ok(Object.keys(p.temper).length === TT.TEMPER.length, '氣質欄位齊全');
  void h;
});
const P = (name, d) => TT.profile(chars.find((c) => c.name === name), d || 'normal', 'g1');
ok(P('葉深').temper.risk > P('顧聞舟').temper.risk + 0.2, '冒險的人比溫柔沉穩的人敢賭（' + P('葉深').temper.risk + ' vs ' + P('顧聞舟').temper.risk + '）');
ok(P('沈硯').temper.talk < P('阿九').temper.talk - 0.2, '話少的人比搞笑的人安靜（' + P('沈硯').temper.talk + ' vs ' + P('阿九').temper.talk + '）');
ok(P('陸沉').temper.compete > P('林晚').temper.compete, '強勢的人比較好勝');
ok(P('白芷').temper.focus > P('林晚').temper.focus, '細心的人比迷糊的人專心');

// ── 3. 台詞 ──
TT.STYLES.forEach((s) => {
  ok(!!TT.LINES[s.id], '風格 ' + s.id + ' 有台詞表');
  TT.EVENTS.forEach((ev) => {
    const pool = (TT.LINES[s.id] || {})[ev] || [];
    ok(pool.length >= 2, s.id + '.' + ev + ' 至少兩句（' + pool.length + '）');
    ok(pool.every((t) => typeof t === 'string' && t.length > 0 && Array.from(t).length <= 24), s.id + '.' + ev + ' 每句 24 字以內');
    const needName = ev === 'praise' || ev === 'tease', needAmt = ev === 'gain' || ev === 'loss';
    ok(pool.some((t) => t.indexOf('{') < 0) || needName || needAmt, s.id + '.' + ev + ' 要有不需要對象的句子');
    ok(pool.some((t) => t.indexOf('{') < 0), s.id + '.' + ev + ' 沒給對象時也說得出話');
  });
});
let said = 0;
chars.forEach((ch) => TT.EVENTS.forEach((ev) => {
  const p = TT.profile(ch, 'normal', 'g1'), r = TT.rngFor(p, 'say', ev);
  for (let i = 0; i < 12; i++) {
    const a = TT.say(p, ev, {}, r), b = TT.say(p, ev, { name: '沈硯', amount: 1200, thing: '古董' }, r);
    ok(a && a.indexOf('{') < 0 && a.indexOf('undefined') < 0, '沒給對象的台詞不能有記號：' + ch.name + '.' + ev + ' → ' + a);
    ok(b && b.indexOf('{') < 0 && b.indexOf('undefined') < 0, '有給對象的台詞：' + ch.name + '.' + ev + ' → ' + b);
    said += 2;
  }
}));
{ const p = TT.profile(chars[0], 'normal', 'g1'), r = TT.rngFor(p, 'catch'); let hit = 0; for (let i = 0; i < 400; i++) if (p.catch.indexOf(TT.say(p, 'think', {}, r)) >= 0) hit++; ok(hit > 30 && hit < 200, '口頭禪偶爾出現（' + hit + '/400）'); }
ok(TT.say(TT.profile({}, 'normal', ''), 'win') !== '', '沒有任何資料的來賓也說得出話');
ok(TT.say(P('沈硯'), 'no-such-event') === '', '沒有的事件回空字串');
{ const b = TT.promptBlock(P('沈硯'), { game: '大富翁' }); ok(/沈硯/.test(b) && /遊戲風格/.test(b) && /大富翁/.test(b) && /口頭禪/.test(b), '人設段落包含名字、風格、遊戲、口頭禪'); }

// ── 4. choose／slip ──
function bestRate(diff, n) {
  const p = TT.profile(chars[5], diff, 'g1'), r = TT.rngFor(p, 'choose'), opts = [0, 1, 2, 3, 4], sc = [0.2, 0.9, 0.5, 0.35, 0.75];
  let hit = 0; for (let i = 0; i < n; i++) if (TT.choose(p, opts, (x) => sc[x], { r }) === 1) hit++;
  return hit / n;
}
const rates = ['easy', 'normal', 'hard', 'expert'].map((d) => bestRate(d, 4000));
ok(rates[0] < rates[1] && rates[1] < rates[2] && rates[2] < rates[3], '難度越高越常選到最好的：' + rates.map((x) => x.toFixed(2)).join(' < '));
ok(rates[0] > 0.2 && rates[3] > 0.8, '入門不是亂選（' + rates[0].toFixed(2) + '）、專家幾乎都選對（' + rates[3].toFixed(2) + '）');
ok(TT.choose(P('沈硯'), [], () => 1) === null && TT.choose(P('沈硯'), ['a'], () => 1) === 'a', '空的與只有一個選項');
function slipRate(diff) { const p = TT.profile(chars[5], diff, 'g1'), r = TT.rngFor(p, 'slip'); let n = 0; for (let i = 0; i < 6000; i++) if (TT.slip(p, 'judge', r)) n++; return n / 6000; }
const sl = ['easy', 'normal', 'hard', 'expert'].map(slipRate);
ok(sl[0] > sl[1] && sl[1] > sl[2] && sl[2] > sl[3], '難度越高失誤越少：' + sl.map((x) => x.toFixed(3)).join(' > '));
{ const t1 = TT.thinkTime(P('顧聞舟'), 0.8, () => 0.5), t2 = TT.thinkTime(P('葉深'), 0.8, () => 0.5), t3 = TT.thinkTime(P('顧聞舟'), 0.1, () => 0.5); ok(t1 > t2, '沉穩的人想得比衝動的人久（' + t1 + ' vs ' + t2 + '）'); ok(t1 > t3 && t3 >= 300 && t1 <= 4000, '難的決定想比較久，時間在合理範圍（' + t3 + '…' + t1 + '）'); }

// ── 5. 大富翁 ──
const PRESET = ['bold', 'thrifty', 'smart', 'chill'], seen = {};
chars.forEach((ch) => DIFFS.slice(0, 4).forEach((d) => {
  const t = TT.forTycoon(TT.profile(ch, d, 'g1'));
  ok(PRESET.indexOf(t.persona) >= 0, '大富翁個性是四種之一：' + ch.name + ' → ' + t.persona);
  ok(t.reserve >= 2000 && t.reserve <= 13000 && t.reserve % 100 === 0, '保留現金在範圍內：' + t.reserve);
  ok(t.bias >= -0.2 && t.bias <= 0.4 && [1, 2, 3].indexOf(t.upMax) >= 0 && t.puzzle >= 0.4 && t.puzzle <= 0.92, '其他數值在範圍內：' + JSON.stringify(t));
  ok(typeof t.style === 'string' && t.style.length > 8, '有個性描述');
  seen[t.persona] = (seen[t.persona] || 0) + 1;
}));
ok(Object.keys(seen).length >= 3, '十二個人設至少對到三種不同的大富翁個性：' + JSON.stringify(seen));
eq(TT.forTycoon(P('葉深')).persona, 'bold', '熱血衝動的賽車手 → 衝衝衝');
eq(TT.forTycoon(P('顧聞舟')).persona, 'thrifty', '溫柔沉穩的醫師 → 精打細算');
ok(TT.forTycoon(P('葉深')).reserve < TT.forTycoon(P('顧聞舟')).reserve, '衝動的人留比較少現金');
eq(TT.forGame('tycoon', P('葉深')), TT.forTycoon(P('葉深')), 'forGame(tycoon) 等於 forTycoon');
eq(TT.forGame('werewolf', P('葉深')).top, P('葉深').top, 'forGame(werewolf) 回傳 profile 本身');
TT.register('demo', (p) => ({ x: p.name })); eq(TT.forGame('demo', P('玄')), { x: '玄' }, '可以註冊新的遊戲');

console.log('比對 ' + cmp + ' 組 profile、' + said + ' 句台詞');
console.log('最常選到最好選項的比例（入門→專家）：' + rates.map((x) => x.toFixed(2)).join('、') + '；失誤率：' + sl.map((x) => x.toFixed(3)).join('、'));
console.log('十二個人設在大富翁的個性：' + chars.map((c) => c.name + '→' + TT.forTycoon(TT.profile(c, 'normal', 'g1')).persona).join('、'));
console.log((fail ? '✘ ' : '✔ ') + pass + ' 項通過' + (fail ? '，' + fail + ' 項失敗' : ''));
failures.forEach((f) => console.log('  ✘ ' + f));
process.exit(fail ? 1 : 0);
