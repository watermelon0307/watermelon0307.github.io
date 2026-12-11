// TRPG 跑團大廳：規則、骰子、原創模組、AI 主持解析測試（node tools/trpg-test/run.js）
'use strict';
const path = require('path');
const R = require(path.join(__dirname, '../../os/trpg-rules.js'));
const MO = require(path.join(__dirname, '../../os/trpg-modules.js'));
const GM = require(path.join(__dirname, '../../os/trpg-gm.js'));
const SC = require(path.join(__dirname, '../../os/trpg-scenes.js'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ✘ ' + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + '（得到 ' + JSON.stringify(a) + '，應為 ' + JSON.stringify(b) + '）');
function sect(t) { console.log('▸ ' + t); }
// 依序吐出指定骰面（1～6）的假亂數
const seq = (faces, m) => { let i = 0; return () => (faces[i++ % faces.length] - 1 + 0.5) / (m || 6); };

sect('骰子公式');
[['2d6', '2d6'], ['1d20+5', '1d20+5'], ['d%', '1d%'], ['4d6kh3', '4d6kh3'], ['3dF', '3dF'], ['2d10-1d4+3', '2d10-1d4+3'], [' 1D8 + 2 ', '1d8+2']].forEach(([e, n]) => {
  const r = R.roll(e, R.mulberry(7));
  ok(r.ok, e + ' 看得懂'); eq(r.expr, n, e + ' 正規化');
});
['', 'abc', '0d6', '101d6', '1d1', '1d1001', '3d6kh4', '1d6+1d6+1d6+1d6+1d6+1d6+1d6+1d6+1d6+1d6+1d6'].forEach((e) => ok(!R.roll(e).ok, '「' + e + '」要拒絕'));
for (let s = 1; s <= 300; s++) {
  const rnd = R.mulberry(s);
  const a = R.roll('3d6', rnd); ok(a.total >= 3 && a.total <= 18 && a.parts[0].rolls.every((v) => v >= 1 && v <= 6), '3d6 範圍 seed ' + s);
  const b = R.roll('4d6kh3', rnd); const p = b.parts[0];
  const top = p.rolls.slice().sort((x, y) => y - x).slice(0, 3).reduce((x, y) => x + y, 0);
  ok(p.kept.length === 3 && b.total === top, '4d6kh3 留最高三顆 seed ' + s);
  const f = R.roll('4dF', rnd); ok(f.total >= -4 && f.total <= 4, 'dF 範圍');
  const c = R.roll('d%', rnd); ok(c.total >= 1 && c.total <= 100, 'd% 範圍');
}
eq(R.roll('1d6+2', seq([4])).total, 6, '1d6+2 骰到 4 ＝ 6');
ok(/＝ 6$/.test(R.roll('1d6+2', seq([4])).text), '文字說明有總和');
eq(R.roll('2d6-3', seq([1, 1])).total, -1, '可以是負數');

sect('餘溫規則：檢定');
const ck = (faces, o) => R.check(o || {}, seq(faces));
eq(ck([5, 5]).band, 'full', '10 以上如願');
eq(ck([4, 3]).band, 'cost', '7 是代價');
eq(ck([5, 4]).band, 'cost', '9 是代價');
eq(ck([3, 3]).band, 'miss', '6 以下波折');
eq(ck([3, 3], { attr: 1 }).band, 'cost', '屬性 +1 把 6 推到 7');
eq(ck([4, 4], { attr: 2 }).band, 'full', '8+2 ＝ 10 如願');
eq(ck([2, 3], { attr: 3, mod: 1, tag: true }).total, 10, '屬性＋情境＋特長都要加');
eq(ck([4, 3], { mod: 9 }).mod, 3, '情境調整最多 +3');
eq(ck([4, 3], { attr: 9 }).attr, 3, '屬性最多 +3');
let r = ck([6, 6], { attr: -1, mod: -3 }); ok(r.crit && r.band === 'full', '6+6 一定是奇蹟（如願）');
r = ck([1, 1], { attr: 3, mod: 3, tag: true }); ok(r.fumble && r.band === 'miss', '1+1 一定是險境（波折）');
r = ck([2, 6, 5], { adv: 1 }); eq(r.kept.map((j) => r.dice[j]), [6, 5], '優勢：三顆留大的兩顆'); eq(r.total, 11, '優勢總和');
r = ck([2, 6, 5], { adv: -1 }); eq(r.kept.map((j) => r.dice[j]), [2, 5], '劣勢：三顆留小的兩顆');
r = ck([6, 1, 6], { adv: 1 }); ok(r.crit, '優勢留下 6+6 也算奇蹟');
r = ck([3, 3]); let b = R.boost(r); ok(b.boosted && b.total === 8 && b.band === 'cost', '餘溫 +2：6 → 8 代價');
ok(R.boost(b) === b, '每次檢定只能加一次');
ok(r.boosted === false && r.total === 6, '加值不改到原本的結果');
b = R.boost(ck([1, 1], { attr: 3 })); ok(b.band === 'miss', '險境加值也還是險境');
ok(/洞察檢定 4\+3 ＝ 7：代價/.test(R.resultText(ck([4, 3]), 'wit')), '結果文字：' + R.resultText(ck([4, 3]), 'wit'));
// 機率大致合理（2d6+0：如願 1/6、代價 ~5/12、波折 ~5/12）
const cnt = { full: 0, cost: 0, miss: 0 }, rr = R.mulberry(99);
for (let i = 0; i < 20000; i++) cnt[R.check({}, rr).band]++;
ok(Math.abs(cnt.full / 20000 - 6 / 36) < 0.02, '如願機率 ≈ 16.7%（' + (cnt.full / 200).toFixed(1) + '%）');
ok(Math.abs(cnt.cost / 20000 - 15 / 36) < 0.02, '代價機率 ≈ 41.7%（' + (cnt.cost / 200).toFixed(1) + '%）');

sect('角色卡');
eq(R.creationIssue({ body: 1, grace: 1, wit: 1, heart: 0 }), '', '1/1/1/0 合法');
eq(R.creationIssue({ body: 2, grace: 2, wit: 0, heart: -1 }), '', '2/2/0/−1 合法');
ok(R.creationIssue({ body: 3 }) !== '', '單項 +3 不行');
ok(R.creationIssue({ body: -1, grace: -1, wit: 2, heart: 2 }) !== '', '兩項 −1 不行');
ok(R.creationIssue({ body: 2, grace: 2, wit: 0, heart: 0 }) !== '', '總和 4 不行');
let c = R.cleanCard({ name: '  阿雨  ', attrs: { body: 2, heart: 1, wit: 99 }, tags: ['a', 'b', 'c', 'd'], items: ['x'], hue: 400, kind: 'weird' }, 1);
eq(c.name, '阿雨', '名字去空白'); eq(c.attrs.wit, 3, '屬性上限'); eq(c.tags.length, 3, '特長最多三個'); eq(c.hue, 40, '色相取 360 餘數'); eq(c.kind, 'pc', '不認得的種類當玩家角色');
eq([c.hp, c.mind], [10, 8], '體力＝6＋體魄×2，心神＝6＋共感×2');
eq(R.cleanCard({ name: 'x'.repeat(99) }).name.length, 24, '名字長度上限');
eq(R.cleanCard({}).name, '無名的冒險者', '沒有名字給預設');
[['https://a.b/c.png', true], ['/img/a.png', true], ['./a.png', true], ['../a.png', true], ['data:image/png;base64,AAAA', true],
  ['//evil.com/a.png', false], ['javascript:alert(1)', false], ['http://a.b/c.png', false], ['data:text/html;base64,AAAA', false], ['data:image/svg+xml;base64,AAAA', false]].forEach(([u, want]) => {
  eq(!!R.cleanCard({ avatar: u }).avatar, want, '頭像網址 ' + u);
});
ok(R.SYSTEMS.every((s) => s.id && s.zh && s.note && ['play', 'dice'].indexOf(s.status) >= 0), '規則系統都有 id／名稱／說明／狀態');
eq(R.SYSTEMS.filter((s) => s.status === 'play').map((s) => s.id), ['warmth', 'generic'], '只有自家規則能直接玩，其他只有骰子');
ok(R.SYSTEMS.filter((s) => s.status === 'dice').every((s) => /沒有收錄|規則書|自己設定/.test(s.note)), '第三方規則都說明沒有收錄內容');

sect('原創模組');
function reach(m) {
  // 從第一個場景出發：能到的場景裡所有能拿的線索、再看出口條件，直到不再變
  const got = new Set(), seen = new Set([m.scenes[0].id]);
  let changed = true;
  while (changed) {
    changed = false;
    m.scenes.filter((s) => seen.has(s.id)).forEach((s) => {
      s.spots.forEach((p) => [p.clue, p.check && p.check.full && p.check.full.clue, p.check && p.check.cost && p.check.cost.clue].forEach((x) => { if (x && !got.has(x)) { got.add(x); changed = true; } }));
      s.exits.forEach((x) => { if (!seen.has(x.to) && x.need.every((n) => got.has(n))) { seen.add(x.to); changed = true; } });
    });
  }
  return { got, seen };
}
ok(MO.LIST.length >= 2, '至少兩個原創模組');
MO.LIST.forEach((m0) => {
  const res = MO.clean(JSON.parse(JSON.stringify(m0)), 'original'), m = res.mod;
  eq(res.issues, [], m0.title + '：檢查沒有問題');
  ok(m0.source === 'original', m0.title + '：標成原創');
  eq(m.scenes.length, m0.scenes.length, m0.title + '：場景一個都沒被丟掉');
  eq(m.clues.length, m0.clues.length, m0.title + '：線索沒被丟掉');
  m0.scenes.forEach((s, i) => {
    eq(m.scenes[i].spots.length, s.spots.length, m0.title + ' ' + s.id + '：調查點沒被丟掉');
    eq(m.scenes[i].exits.length, (s.exits || []).length, m0.title + ' ' + s.id + '：出口沒被丟掉');
    if (s.finale) eq(m.scenes[i].finale.length, s.finale.length, m0.title + ' ' + s.id + '：結局選項沒被丟掉');
  });
  const ids = (a) => a.map((x) => x.id);
  ['scenes', 'clues', 'endings', 'npcs'].forEach((k) => eq(new Set(ids(m[k])).size, m[k].length, m0.title + '：' + k + ' id 不重複'));
  const usedClue = new Set();
  m.scenes.forEach((s) => s.spots.forEach((p) => [p.clue, p.check && p.check.full.clue, p.check && p.check.cost.clue].forEach((x) => x && usedClue.add(x))));
  m.clues.forEach((cl) => ok(usedClue.has(cl.id), m0.title + '：線索 ' + cl.id + ' 拿得到'));
  const { got, seen } = reach(m);
  m.scenes.forEach((s) => ok(seen.has(s.id), m0.title + '：場景 ' + s.id + ' 走得到'));
  const ends = m.scenes.filter((s) => s.end);
  ok(ends.length >= 1, m0.title + '：有結局場景');
  ends.forEach((s) => {
    ok(s.finale.some((f) => !f.need.length), m0.title + '：結局場景至少一個不需要線索的選項（不會卡關）');
    const best = s.finale.filter((f) => m.endings.find((e) => e.id === f.ending).kind === 'best');
    ok(best.length && best.some((f) => f.need.every((n) => got.has(n))), m0.title + '：最好的結局拿得到');
  });
  m.endings.forEach((e) => ok(ends.some((s) => s.finale.some((f) => f.ending === e.id)), m0.title + '：結局 ' + e.id + ' 有路可到'));
  m.scenes.forEach((s) => s.spots.forEach((p) => { if (p.check) ['full', 'cost', 'miss'].forEach((k) => ok(p.check[k].text, m0.title + ' ' + s.id + '/' + p.id + '：' + k + ' 有描寫')); }));
  const pv = MO.playerView(m), txt = JSON.stringify(pv);
  ok(!('truth' in pv) && !('scenes' in pv && Array.isArray(pv.scenes)), m0.title + '：玩家版沒有真相和場景內容');
  ok(txt.indexOf(m.truth.slice(0, 20)) < 0, m0.title + '：玩家版不含真相文字');
  m.endings.forEach((e) => ok(txt.indexOf(e.text.slice(0, 16)) < 0, m0.title + '：玩家版不含結局 ' + e.id));
  ok(MO.get(m0.id) === m0, 'get(' + m0.id + ')');
});
ok(MO.get('nope') === null, '不存在的模組回 null');

sect('模組檢查：壞資料');
eq(MO.clean(null).ok, false, 'null 不是模組');
let bad = MO.clean({ title: 'x', scenes: [{ id: 's1', name: 'A', exits: [{ to: 'nowhere' }], spots: [{ label: 'L', text: 't', clue: 'ghost' }] }], endings: [{ id: 'e1', text: 'end' }] });
eq(bad.mod.scenes[0].exits, [], '指向不存在場景的出口會被拿掉');
ok(!('clue' in bad.mod.scenes[0].spots[0]), '不存在的線索會被拿掉');
ok(bad.issues.some((x) => /走不出去/.test(x)), '走不出去的場景要提醒');
bad = MO.clean({ id: '<script>', title: 'y'.repeat(200), scenes: [{ id: 's1', name: 'A', finale: [{ label: 'go', ending: 'e9' }] }], endings: [{ id: 'e1', text: 'end' }] });
eq(bad.mod.id, 'script', 'id 只留安全字元'); eq(bad.mod.title.length, 60, '標題長度上限');
ok(!bad.mod.scenes[0].end, '結局選項都無效時不算結局場景');
bad = MO.clean({ title: 'z', scenes: [{ name: 'A', spots: [{ label: 'L', check: { attr: 'luck', why: 'x' } }] }], endings: [{ text: 'e' }] });
eq(bad.mod.scenes[0].spots, [], '不認得的屬性、又沒有描寫的調查點丟掉');
bad = MO.clean({ title: 'w', scenes: [{ name: 'A', spots: [{ label: 'L', check: { attr: 'wit', full: { text: 'a', hp: 99 }, cost: {}, miss: {} } }], end: true }], endings: [{ text: 'e' }], players: [0, 99], minutes: ['x'] });
eq(bad.mod.scenes[0].spots[0].check.full.hp, 5, '數值上限'); eq(bad.mod.players, [1, 8], '人數範圍'); eq(bad.mod.minutes, [45, 90], '時間格式錯用預設');

sect('場景美術（SVG）');
SC.ARTS.forEach((a) => {
  const moods = ['train', 'platform', 'window'].indexOf(a) >= 0 ? SC.MOODS : ['night'];
  moods.forEach((m) => {
    const r = SC.render(a, { mood: m, seed: 3, sign: '零號月台', signSub: 'PLATFORM <ZERO>', figure: true, time: '3:59', focus: true });
    ok(r && /^<svg class="tr-svg" viewBox="0 0 1000 600"/.test(r.back), a + '/' + m + ' 有遠景');
    ok(!/NaN|undefined|Infinity/.test(r.back + r.front), a + '/' + m + ' 沒有壞掉的數字');
    ok(Array.isArray(r.vp) && r.vp[0] > 0 && r.vp[0] < 1000 && r.vp[1] > 0 && r.vp[1] < 600, a + '/' + m + ' 消失點在畫面內');
    ok(!/<script|on\w+=/i.test(r.back + r.front), a + '/' + m + ' 沒有腳本');
    const ids = (r.back.match(/ id="[^"]+"/g) || []); ok(new Set(ids).size === ids.length, a + '/' + m + ' 漸層 id 不重複');
    (r.back.match(/url\(#([^)]+)\)/g) || []).forEach((u) => { const id = u.slice(5, -1); ok(r.back.indexOf('id="' + id + '"') >= 0, a + '/' + m + ' 參照的 ' + id + ' 存在'); });
  });
});
ok(SC.render('platform', { sign: '<b>"x"</b>' }).back.indexOf('<b>') < 0, '站名會跳脫');
ok(SC.render('nope', {}).back.indexOf('<svg') === 0, '不認得的場景給空場景');
eq(SC.render('train', { mood: 'night', seed: 9 }), SC.render('train', { mood: 'night', seed: 9 }), '同樣的參數結果一樣（有快取）');
ok(SC.render('train', { mood: 'dark' }).flicker && !SC.render('train', { mood: 'day' }).flicker, '停電會閃、白天不閃');
[{ name: '影子', look: '只看得到輪廓的影子' }, { name: '白兔', look: '燕尾服' }, { name: '帽匠', look: '帽子很高' }, { name: '小站', look: '十歲左右的少女，及肩長髮' }, { name: '綿綿', look: '圓眼鏡' }, { name: 'X', look: '', hue: 'abc' }].forEach((n) => {
  const b = SC.bust(n); ok(/^<svg class="tr-bust"/.test(b) && !/NaN|undefined/.test(b), n.name + ' 的半身像正常');
});
(() => { const b = SC.bust({ name: '影子乘客', look: '影子' }); ok(/stroke-opacity/.test(b) && (b.match(/fill="url\(/g) || []).length === 1, '影子是只有輪廓的剪影（只有光暈用漸層）'); })();

sect('模組：畫面欄位');
(() => {
  const raw = { title: 't', npcs: [{ id: 'n', name: 'N' }], clues: [{ id: 'c', text: 'x' }], endings: [{ id: 'e', text: 'x' }],
    map: ['s1', 's2', 'zz', 's1', 's3'], mapKind: 'train', cover: { art: 'train<x>', mood: 'red' },
    scenes: [
      { id: 's1', name: 'a', art: 'train', mood: 'fog', sign: 'S'.repeat(40), signSub: 'x', figure: 1, time: '23:59', tag: '1234567890', ero: 250, lose: ['s2', 's1', 's3', 'nope'], spots: [{ id: 'p', label: 'L', text: 'T', at: [1500, -20] }, { id: 'q', label: 'L', text: 'T', at: ['a', 1] }], exits: [{ to: 's2' }] },
      { id: 's2', name: 'b', mood: 'purple', time: '9pm', ero: -5, exits: [{ to: 's3' }] },
      { id: 's3', name: 'c', end: true, finale: [{ label: 'x', ending: 'e' }] }
    ] };
  const r = MO.clean(raw, 'import'), m = r.mod;
  eq(m.map, ['s1', 's2', 's3'], '地圖只留存在的場景、不重複'); eq(m.mapKind, 'train', '地圖種類');
  eq(m.cover.art, 'trainx', '封面場景只留安全字元'); eq(m.cover.mood, 'red', '封面氣氛');
  const a = m.scenes[0], b = m.scenes[1];
  eq([a.mood, a.sign.length, a.figure, a.time, a.tag.length, a.ero], ['fog', 24, true, '23:59', 6, 100], '場景畫面欄位整理');
  eq(a.lose, ['s2'], '吞沒清單不含自己、結局場景、不存在的場景');
  eq(a.spots[0].at, [1000, 0], '熱點座標夾在畫面內'); ok(!a.spots[1].at, '壞掉的熱點座標不收');
  ok(!b.mood && !b.time && b.ero === 0, '不認得的氣氛／時間不收、侵蝕不小於 0');
  const r2 = MO.clean({ title: 't', endings: [{ id: 'e', text: 'x' }], scenes: [{ id: 's1', exits: [{ to: 's2' }] }, { id: 's2', lose: ['s1'], end: true, finale: [{ label: 'x', ending: 'e' }] }], map: ['s1'] }, 'import');
  ok(!r2.mod.scenes[1].lose, '開頭場景不能被吞沒'); ok(!r2.mod.map, '只有一個場景的地圖不收');
})();
MO.LIST.forEach((m) => {
  m.scenes.forEach((sc) => {
    ok(SC.ARTS.indexOf(sc.art) >= 0, m.id + '/' + sc.id + ' 的場景圖存在（' + sc.art + '）');
    (sc.spots || []).forEach((p) => { if (p.at) ok(p.at[0] >= 0 && p.at[0] <= 1000 && p.at[1] >= 0 && p.at[1] <= 600, m.id + '/' + p.id + ' 熱點在畫面內'); });
  });
  const again = MO.clean(JSON.parse(JSON.stringify(m)), 'original').mod;
  eq(again.scenes.map((s) => [s.mood || '', s.ero == null ? -1 : s.ero, (s.spots || []).filter((p) => p.at).length]), m.scenes.map((s) => [s.mood || '', s.ero == null ? -1 : s.ero, (s.spots || []).filter((p) => p.at).length]), m.id + ' 匯出再匯入後畫面欄位不變');
});
(() => {
  const t = MO.get('w-train');
  ok(t && t.map && t.mapKind === 'train', '夜車模組有車廂地圖');
  ok(t.scenes.every((s) => s.ero == null || (s.ero >= 0 && s.ero <= 100)), '夜車侵蝕值在範圍內');
})();

sect('AI 主持：提示詞');
const bell = MO.clean(JSON.parse(JSON.stringify(MO.get('w-bell'))), 'original').mod;
const sess = { scene: 's1', clues: [], party: [{ name: '阿雨', kind: 'pc', attrs: { body: 1, grace: 0, wit: 2, heart: 0 }, hp: 8, mind: 6 }, { name: '白夜', kind: 'ai', attrs: { body: 0, grace: 1, wit: 1, heart: 1 }, hp: 6, mind: 8, goal: '找到哥哥', secret: '怕黑' }], log: [], opts: { style: 'gentle', lines: ['blood'], veils: ['horror'] } };
const sys = GM.system(bell, sess);
ok(sys.indexOf(bell.truth.slice(0, 20)) >= 0, '主持人看得到真相');
ok(/JSON/.test(sys), '有輸出格式');
ok(sys.indexOf('找到哥哥') >= 0 && sys.indexOf('怕黑') >= 0, 'AI 隊友的目標與秘密給主持人');
ok(/X ?卡/i.test(sys), '有 X 卡規則');
ok(sys.indexOf(GM.SAFE.blood) >= 0 || /血/.test(sys), '界線（不出現）有寫進去');
const pr = GM.prompt(bell, sess, '我想看看櫃檯');
ok(pr.indexOf('我想看看櫃檯') >= 0 && pr.indexOf(bell.scenes[0].name) >= 0, '這一輪的行動和場景');
const imp = GM.improv({ genre: '童話', idea: '會說話的茶壺' });
ok(imp.system && /原創/.test(imp.system) && imp.prompt.indexOf('會說話的茶壺') >= 0, '即興冒險提示詞');

sect('AI 主持：解析回覆');
let o = GM.parse('好的！\n```json\n{"narration":"雨聲變大了。","party":[{"name":"白夜","say":"我來看看"},{"name":"阿雨","say":"不該出現"},{"name":"路人","say":"x"}],"npc":[{"id":"irene","say":"歡迎"},{"id":"nobody","say":"x"}],"check":{"who":"阿雨","attr":"wit","why":"看穿謊言","mod":7},"clues":["c1","zz","c1"],"scene":"s2","effects":[{"who":"阿雨","hp":-9},{"who":"誰","hp":-1}],"choices":["往左","往右","","往上","往下","再一個"],"ending":"e1"}\n```', bell, sess);
eq(o.narration, '雨聲變大了。', '敘述');
eq(o.party.map((p) => p.name), ['白夜'], '只有 AI 隊友能被代言（玩家角色不行）');
eq(o.npc.map((p) => p.id), ['irene'], '只留認得的 NPC');
eq(o.check, { who: '阿雨', attr: 'wit', why: '看穿謊言', mod: 2 }, '檢定（調整值上限 ±2）');
eq(o.clues, ['c1'], '線索去重、去掉不認得的');
eq(o.scene, 's2', '換場景');
eq(o.effects, [{ who: '阿雨', hp: -4, mind: 0 }], '傷害上限、去掉不在隊上的人');
eq(o.choices, ['往左', '往右', '往上', '往下'], '最多四個選項');
eq(o.ending, null, '不在結局場景時不能直接結束');
// 回覆被截斷（JSON 沒寫完）：救回旁白，不把半截 JSON 給玩家看
o = GM.parse('{"narration":"車廂很安靜，\\"燈\\"在閃。\\n你聽見","party":[{"name":"白夜","say":"等', bell, sess);
eq(o.narration, '車廂很安靜，"燈"在閃。\n你聽見……', '截斷的回覆：救回已經寫好的旁白（句子斷在中間補上刪節號）');
ok(o.cut === true && !/[{}]/.test(o.narration), '截斷的回覆：不顯示 JSON 符號');
o = GM.parse('```json\n{"party":[{"name":"白夜"', bell, sess);
ok(o.cut === true && !/[{}"]/.test(o.narration) && o.narration.length > 0, '連旁白都沒寫到：換成一句說明，不顯示半截 JSON');
o = GM.parse('雨停了，月台上只剩你一個人。', bell, sess);
eq(o.narration, '雨停了，月台上只剩你一個人。', '不是 JSON 的回覆：整段當旁白');
ok(!o.cut, '不是 JSON 的回覆：不算截斷');
ok(typeof GM.OPENING === 'string' && /開場/.test(GM.OPENING) && /選擇/.test(GM.OPENING) && GM.OPENING.length < 400, 'AI 開場指示：要開場、給選擇、夠短');
ok(GM.prompt(bell, sess, GM.OPENING).length < 4000, 'AI 開場的提示詞在後端上限內（4000 字）');
MO.LIST.forEach((m) => ok(GM.system(m, Object.assign({}, sess, { modId: m.id, scene: m.scenes[0].id })).length < 8000, m.id + '：主持人系統提示在後端上限內（8000 字，超過會被截掉輸出格式）'));
const endScene = bell.scenes.find((s) => s.end).id;
o = GM.parse('{"narration":"鐘聲。","ending":"e1"}', bell, Object.assign({}, sess, { scene: endScene }));
eq(o.ending, 'e1', '在結局場景可以結束');
o = GM.parse('{"narration":"x","ending":"e99"}', bell, Object.assign({}, sess, { scene: endScene }));
eq(o.ending, null, '不認得的結局不收');
o = GM.parse('{"narration":"x","clues":["c1"]}', bell, Object.assign({}, sess, { clues: ['c1'] }));
eq(o.clues, [], '已經拿到的線索不重複給');
o = GM.parse('這段沒有 JSON，只是一般的敘述。', bell, sess);
ok(o.raw && o.narration === '這段沒有 JSON，只是一般的敘述。', '純文字當作敘述');
o = GM.parse('{"narration":"a","check":{"attr":"luck"}}', bell, sess);
eq(o.check, null, '不認得的屬性不檢定');
o = GM.parse('{"party":[]}', bell, sess);
ok(o.narration.length > 0, '空的回覆也有一句話');
eq(GM.extractJSON('前言 {"a":"}{"} 後記 {"b":1}'), { a: '}{' }, '字串裡的大括號不影響');
eq(GM.extractJSON('{壞掉 {"ok":true}'), { ok: true }, '跳過壞掉的，找下一個');
eq(GM.extractJSON('沒有'), null, '沒有 JSON 回 null');
o = GM.parse('{"narration":"' + 'x'.repeat(5000) + '"}', bell, sess);
eq(o.narration.length, 1500, '敘述長度上限');

sect('AI 主持：黑暗與吞沒');
(() => {
  const tr = MO.clean(JSON.parse(JSON.stringify(MO.get('w-train'))), 'original').mod;
  const ss = Object.assign({}, sess, { scene: 's2', clues: [], lost: ['s3'] });
  let g = GM.parse('{"narration":"燈暗了","erosion":80,"lose":["s1","s2","s5","s4","nope","s1"]}', tr, ss);
  eq(g.erosion, 30, '黑暗變化上限 ±30');
  eq(g.lose, ['s1', 's4'], '不能吞掉現在的場景、結局場景、不存在或重複的場景');
  g = GM.parse('{"narration":"x","erosion":"-99","scene":"s3"}', tr, ss);
  eq([g.erosion, g.scene], [-30, null], '下限 −30；不能走進已經被吞沒的場景');
  g = GM.parse('{"narration":"x","scene":"s4","lose":["s4"]}', tr, ss);
  eq([g.scene, g.lose], ['s4', []], '要去的場景不會同時被吞掉');
  g = GM.parse('{"narration":"x","lose":["s3"]}', tr, ss);
  eq(g.lose, [], '已經吞掉的不重複');
  ok(/erosion/.test(GM.system(tr, ss)) && /去不了的場景：s3/.test(GM.prompt(tr, Object.assign({}, ss, { ero: 40 }), '看看四周')), '提示詞有黑暗程度與吞沒的場景');
  ok(/train\|platform\|window/.test(GM.improv({ genre: '恐怖' }).prompt), '即興冒險可以用車廂、月台、車窗');
})();

console.log((fail ? '✘' : '✔') + ' TRPG 測試：通過 ' + pass + ' 項，失敗 ' + fail + ' 項');
process.exit(fail ? 1 : 0);
