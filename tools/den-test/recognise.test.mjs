// 坑單整理員讀得懂的話：八十多句真的會這樣打的寫法。重點是「沒看過、不想看、別人看過」絕對不能變成看過。
// node tools/den-test/recognise.test.mjs
import { strict as assert } from 'node:assert';
import { loadWorks, find } from '../../os/den/works.mjs';
import { readText, alike, peel, resolve, fromRow, merge } from '../../os/den/parse.mjs';
import { readFile, columns, fromTable, ownFields, csv as toText } from '../../os/den/formats.mjs';
import { ledger } from '../../os/den/money.mjs';
import { kindOf } from '../../os/den/kinds.mjs';
await loadWorks();
/** 每一部寫成「編號或名稱 狀態」：=done 有說看完、=off 說了不看／沒看過、=? 沒有說 */
const short = (r) => r.items.map((i) => (i.work?.id || i.title) + (i.cat && i.work && i.cat !== i.work.cat ? '@' + i.cat : '') + (i.season ? '#' + i.season : '') + '=' + (i.said?.off ? 'off' : i.said?.state || '?')).join(' ');
const SAY = [
  // 使用者原文
  ['我看過陽炎Project、MILGRAM、魔法少女網站，還有實況主的逃脫遊戲。', 'kagepro=done milgram=done mahou-site=done naka-genome=done'],
  // 否定、不想看、還沒看
  ['我沒看過進擊的巨人', 'aot=off'], ['我没看过进击的巨人', 'aot=off'], ['進擊的巨人我沒看過', 'aot=off'], ['從來沒有看過 K-ON！', 'keion=off'], ['我不想看海賊王', 'onepiece=off'], ['海賊王我不想看', 'onepiece=off'], ['對 JOJO 沒興趣', 'jojo=off'], ['火影忍者不打算看', 'naruto=off'],
  ['完全沒看過鬼滅，但看過咒術迴戰', 'kimetsu=off jjk=done'], ['沒看過鬼滅但看過咒術迴戰', 'kimetsu=off jjk=done'], ['沒看過鬼滅，但是我看過咒術迴戰', 'kimetsu=off jjk=done'], ['咒術迴戰看過但鬼滅沒看過', 'jjk=done kimetsu=off'], ['看過鬼滅，沒看過咒術迴戰', 'kimetsu=done jjk=off'], ['孤獨搖滾還沒看', 'bocchi=?'], ['寶石之國還沒看完', 'houseki=doing'], ['葬送的芙莉蓮只看了一半', 'frieren=doing'],
  ['進撃の巨人は見てない', 'aot=off'], ['鬼滅は見たことない', 'kimetsu=off'], ["I haven't seen Attack on Titan", 'aot=off'], ['never watched One Piece', 'onepiece=off'], ["don't want to watch Naruto", 'naruto=off'], ['not interested in Tokyo Ghoul', 'tokyoghoul=off'],
  // 別人、問句：不能算我看過
  ['你看過孤獨搖滾嗎？', 'bocchi=?'], ['我朋友看過寶石之國', 'houseki=?'], ['有人看過來自深淵嗎', 'abyss=?'], ['他們都看過銀魂', 'gintama=?'],
  // 不確定、聽過
  ['不確定有沒有看過冰菓', 'hyouka=unsure'], ['好像看過日常', 'nichijou=unsure'], ['聽過但沒看過玲音', 'lain=heard'], ['忘記有沒有看過 CLANNAD', 'clannad=unsure'],
  // 前後兩種說法、混在一起
  ['鬼滅看完了，咒術棄了，鏈鋸人想看', 'kimetsu=done jjk=drop chainsaw=want'], ['看過鬼滅之刃和咒術迴戰，想看葬送的芙莉蓮', 'kimetsu=done jjk=done frieren=want'], ['鬼滅 咒回 鏈鋸人 都看過', 'kimetsu=done jjk=done chainsaw=done'], ['進擊的巨人漫畫看完，動畫還沒看', 'aot@manga=done aot=?'],
  ['想看我推的孩子、藥師少女的獨語', 'oshinoko=want kusuriya=want'], ['小圓、小林家的龍女僕、輕音部我都看完了', 'madoka=done maidragon=done keion=done'], ['在追膽大黨跟怪獸8號', 'dandadan=doing kaiju8=doing'], ['最近在追膽大黨，看到第8集', 'dandadan=doing'],
  ['我看過巨人，海賊王還沒看', 'aot=done onepiece=?'], ['死亡筆記本看完了。東京喰種棄番。刀劍神域想看！', 'deathnote=done tokyoghoul=drop sao=want'], ['看完葬送的芙莉蓮還有迷宮飯', 'frieren=done dungeonmeshi=done'],
  // 其他狀態
  ['銀魂先放著', 'gintama=hold'], ['星際牛仔暫時擱置', 'bebop=hold'], ['我入坑 hololive 了', 'hololive=in'], ['艦娘已經退坑', 'kancolle=out'], ['偶像夢幻祭淡坑中', 'enstars=fade'], ['二刷冰菓', 'hyouka=again'], ['冰菓二刷了', 'hyouka=done'], ['CLANNAD 看過三遍', 'clannad=done'], ['正在重看涼宮春日的憂鬱', 'haruhi=again'],
  ['原神玩過', 'genshin=done'], ['明日方舟在玩', 'arknights=doing'], ['東方Project 入坑中', 'touhou=in'], ['十二國記追完了', 'twelvekingdoms=done'], ['想補 攻殼機動隊 SAC', 'gits-sac=want'],
  // 繁簡日英混著寫、簡稱、大小寫、全形
  ['看过魔法少女小圆', 'madoka=done'], ['まどマギ見た', 'madoka=done'], ['ぼざろ見たい', 'bocchi=want'], ['鬼滅の刃は見終わった', 'kimetsu=done'], ['進撃の巨人は見た、鬼滅は見てない', 'aot=done kimetsu=off'], ['SPY×FAMILY 見てる', 'spyfamily=doing'], ['ＭＩＬＧＲＡＭ看過', 'milgram=done'], ['AOT 看完了', 'aot=done'], ['aot看完了', 'aot=done'],
  ["I've watched Attack on Titan and Bocchi the Rock, dropped One Piece", 'aot=done bocchi=done onepiece=drop'], ['watching Frieren, plan to watch Dandadan', 'frieren=doing dandadan=want'], ['剛看完 Violet Evergarden', 'violet=done'], ['Re:ゼロ 想看', 'rezero=want'],
  // 季、篇、版本、外傳
  ['JOJO第三部看完了', 'jojo#3=done'], ['孤獨搖滾 第二季想看', 'bocchi#2=want'], ['鬼滅之刃遊郭篇看過', 'kimetsu=done'], ['看過電影你的名字', 'kiminonawa=done'], ['進擊的巨人漫畫看完了', 'aot@manga=done'], ['魔法少女小圓外傳看過', '魔法少女小圓外傳=done'],
  // 書名號、對照表沒有的
  ['看過《孤獨搖滾！》和《我自己寫的小說》', 'bocchi=done 我自己寫的小說=done'], ['《某部沒人知道的動畫》想看', '某部沒人知道的動畫=want'], ['我看過星星掉下來那天、孤獨搖滾', '星星掉下來那天=done bocchi=done'], ['進擊巨人', '進擊巨人=?'], ['看過進激的巨人', '進激的巨人=done'],
  // 一長串、話裡帶話
  ['看過的動畫有：鬼滅、咒回、巨人、間諜家家酒、我推、葬送、藥師、史萊姆、無職、Re0', 'kimetsu=done jjk=done aot=done spyfamily=done oshinoko=done frieren=done kusuriya=done slime=done mushoku=done rezero=done'],
  ['最近入坑的有原神、鐵道跟絕區零，之前玩過明日方舟但退坑了', 'genshin=in starrail=in zzz=in arknights=out'], ['小時候看過神奇寶貝、數碼寶貝、庫洛魔法使，美少女戰士沒看過', 'pokemon=done digimon=done ccs=done sailormoon=off'],
  ['我又看了東京喰種，不過第二季棄了', 'tokyoghoul#2=drop'], ['我看過魔法少女小圓的動畫，漫畫沒看過', 'madoka=done madoka@manga=off'], ['看到第12集的芙莉蓮跟看完的迷宮飯', 'frieren=doing dungeonmeshi=done'], ['想看的：Vivy / 86 / 奇巧計程車', 'vivy-fluorite-eyes-song=want eightysix=want oddtaxi=want'], ['今年要補完銀魂跟海賊王', 'gintama=want onepiece=want'], ['我超愛排球少年!!!!看了三次', 'haikyu=done'],
  // 平常的字不能當成作品
  ['我每天的日常就是上班', ''], ['今天天氣很好', ''], ['星期三要開會', ''], ['他說「好」', ''], ['我有很多朋友喜歡看動畫', ''], ['明天晚上一起吃飯嗎', ''], ['chaotic day at work', '']
];
let bad = 0;
for (const [t, want] of SAY) { const got = short(readText(t)); if (got !== want) { bad++; console.log('✗ ' + t + '\n    要 ' + want + '\n    得 ' + got); } }
assert.equal(bad, 0, bad + ' 句讀錯'); assert.ok(SAY.length >= 80, '要有八十句以上'); console.log('✓ ' + SAY.length + ' 句真實寫法；沒看過、不想看、別人看過都沒有變成看過');

// ---------- 清單 ----------
const L = readText('看過的：\n1. 魔法少女小圓 (2011) 9/10\n2. 《孤獨搖滾！》 ★★★★☆\n3. 自己打的作品\n\n想看：\n- MyGO\n☐ 寶石之國 12集');
assert.equal(short(L), 'madoka=done bocchi=done 自己打的作品=done mygo=want houseki=want');
assert.deepEqual([L.items[0].year, L.items[0].score, L.items[1].score], [2011, 90, 80]); assert.equal(L.items[2].work, null); console.log('✓ 一行一部：標題管下面幾行、年份、評分');
assert.equal(short(readText('想看：小圓、巨人\n另外今天老師說要交報告喔記得帶')), 'madoka=want aot=want'); console.log('✓ 旁邊閒聊的那一行不會變成作品');
assert.equal(readText('小圓\n魔法少女小圓\nまどマギ').items.length, 1); console.log('✓ 不同寫法是同一部，只留一筆');
assert.deepEqual(peel('進擊的巨人 12/24'), { title: '進擊的巨人', year: null, score: null, progress: { n: 12, of: 24, unit: '集' } }); assert.equal(peel('100萬個我').title, '100萬個我'); assert.equal(peel('86').title, '86');
assert.ok(alike('進擊巨人').some((w) => w.id === 'aot')); assert.ok(alike('魔法少女小園').some((w) => w.id === 'madoka')); assert.ok(alike('葬送的芙…').some((w) => w.id === 'frieren')); assert.deepEqual(alike('完全沒有關係的名字'), []); console.log('✓ 錯字、漏字、被截斷的只當「是不是這部」');
assert.equal(resolve('86').work?.id, 'eightysix'); assert.equal(resolve('進擊的巨人 漫畫').cat, 'manga');

// ---------- 截圖 ----------
const O = readText('22:41\n我的追番\n孤獨搖滾！\n看到第 8 話\n葬送的芙莉…\n更新至28話\n觀看紀錄\n鬼滅之刃 遊郭篇\n首頁 動態 我的', { mode: 'ocr' });
console.log('   ', short(O), O.loose.join('|')); assert.ok(O.items.some((i) => i.work?.id === 'bocchi') && O.items.some((i) => i.work?.id === 'kimetsu') && O.items.some((i) => !i.work && i.maybe[0]?.id === 'frieren')); assert.ok(!O.items.some((i) => /首頁|更新|22/.test(i.title)), short(O)); console.log('✓ 截圖：按鈕、時間、集數不會變成作品');

// ---------- 檔案 ----------
const mal = readFile('animelist.xml', `<?xml version="1.0" encoding="UTF-8" ?><myanimelist><myinfo><user_name>x</user_name></myinfo>
<anime><series_animedb_id>16498</series_animedb_id><series_title><![CDATA[Shingeki no Kyojin]]></series_title><series_type>TV</series_type><series_episodes>25</series_episodes><my_watched_episodes>25</my_watched_episodes><my_start_date>0000-00-00</my_start_date><my_finish_date>2020-05-02</my_finish_date><my_score>9</my_score><my_status>Completed</my_status><my_times_watched>1</my_times_watched><my_tags><![CDATA[]]></my_tags></anime>
<anime><series_title>K&amp;On &lt;b&gt;</series_title><series_type>Movie</series_type><my_status>Plan to Watch</my_status><my_score>0</my_score></anime></myanimelist>`);
assert.equal(mal.from, 'MyAnimeList'); const m0 = fromRow(mal.rows[0]); assert.equal(m0.work.id, 'aot'); assert.deepEqual([m0.said.state, m0.score, m0.extra.last, m0.extra.since, m0.extra.times], ['done', 90, '2020-05-02', undefined, 2]); assert.equal(mal.rows[1].title, 'K&On <b>'); assert.equal(mal.rows[1].cat, 'film'); assert.equal(mal.rows[1].said.state, 'want');
const ani = readFile('a.json', JSON.stringify({ data: { MediaListCollection: { lists: [{ entries: [{ status: 'CURRENT', score: 8.5, progress: 3, repeat: 0, completedAt: { year: null }, media: { id: 1, format: 'TV', episodes: 12, seasonYear: 2022, title: { romaji: 'Bocchi the Rock!', english: null, native: 'ぼっち・ざ・ろっく！' } } }] }] } } })), n0 = fromRow(ani.rows[0]);
assert.deepEqual([ani.from, n0.work.id, n0.said.state, n0.score, n0.progress.n], ['AniList', 'bocchi', 'doing', 85, 3]);
const bgm = readFile('b.json', JSON.stringify({ data: [{ type: 2, rate: 8, subject_type: 2, ep_status: 12, subject: { name: '魔法少女まどか☆マギカ', name_cn: '魔法少女小圆', date: '2011-01-06', eps: 12 } }], total: 1 })), b0 = fromRow(bgm.rows[0]); assert.deepEqual([bgm.from, b0.work.id, b0.said.state, b0.score, b0.year], ['Bangumi', 'madoka', 'done', 80, 2011]);
const csv = readFile('x.csv', '\ufeff作品名稱,我的評分,觀看狀態,備註\n孤獨搖滾！,4.5,看過,"好看, 真的"\n沒聽過的作品,3,,\n'), rows = fromTable(csv.table, csv.map, csv.head); assert.equal(csv.head, true); assert.deepEqual([rows.length, rows[0].score, rows[0].said.state, rows[0].note, rows[1].said], [2, 90, 'done', '好看, 真的', undefined]);
const bare2 = columns([['孤獨搖滾', '2022', '想看'], ['鬼滅之刃', '2019', '看過'], ['冰菓', '2012', '看過']]); assert.deepEqual(bare2, { head: false, map: { title: 0, year: 1, state: 2 } });
assert.deepEqual(columns([['作品', '看完了嗎', '分數', '首播'], ['孤獨搖滾', '看過', '9', '2022'], ['冰菓', '在看', '8', '2012']]), { head: true, map: { title: 0, score: 2, state: 1, year: 3 } });
assert.deepEqual(columns([['片子', '進展'], ['孤獨搖滾', '看過'], ['冰菓', '在看']]), { head: true, map: { title: 0, state: 1 } });
const own = readFile('l.json', JSON.stringify({ app: 'WARMTH', kind: 'den-list', list: { kind: 'goods', title: '周邊' }, items: [{ title: '徽章', state: 'done', f: { type: '徽章' } }, { title: '立牌', state: 'wait' }] })); assert.deepEqual([own.list.kind, own.rows[0].said.state, own.rows[1].said], ['goods', 'done', undefined]);
for (const [n, t, re] of [['x.json', '{"a":', /讀不出來/], ['x.xml', '<?xml version="1.0"?><a/>', /還讀不懂/], ['x.csv', '', /空的/], ['g.json', '{"lists":[{"series_id":1,"status":0}]}', /只有編號/]]) assert.throws(() => readFile(n, t), re);
// 周邊：存成試算表再讀回來，幣別、數量、運費、退款都還在；合計那幾列不會變成周邊
const gf = ownFields('goods', kindOf('goods').fields), sheet = readFile('周邊收藏.csv', toText(ledger([{ name: '通販, 立牌', type: '立牌', cost: 1100, num: 2, cur: 'JPY', ship: 300, back: 1100, state: 'out', ret: true, st: 'ret', since: '2026-11-03', series: '小圓', who: 'a' }, { name: '=徽章', cost: 12.5, cur: 'TWD', state: 'want', st: 'want' }], { every: true, who: (k) => (k ? '曉美焰' : ''), state: (g) => ({ ret: '已退款', want: '願望' }[g.st]) }))), gm = columns(sheet.table, gf), gr = fromTable(sheet.table, gm.map, gm.head, gf);
assert.equal(gr.length, 2); assert.deepEqual(['title', 'topic', 'since', 'f.type', 'f.cost', 'f.num', 'x.cur', 'x.ship', 'x.back', 'x.ret', 'x.who'].map((k) => gr.find((r) => r.title === '通販, 立牌')[k]), ['通販, 立牌', '小圓', '2026-11-03', '立牌', 1100, 2, 'JPY', 300, 1100, 1, '曉美焰']);
assert.deepEqual(gr.map((r) => r.said.state).sort(), ['out', 'want']); assert.equal(gr.find((r) => r['f.cost'] === 12.5).title, '=徽章');
// 自己加的欄位：匯出的欄名對得回來；沒有欄位可以對的就不帶
const own2 = ownFields('place', [{ id: 'work', name: '作品' }, { id: 'when', name: '去的日期', type: 'date' }, { id: 'u1', name: '好拍', type: 'check' }, { id: 'pic', name: '照片', type: 'image' }]), t2 = [['名稱', '狀態', '作品', '去的日期', '好拍', '照片'], ['大原海岸', '去過', '前進吧！登山少女', '2024/5/3', '是', 'x']], c2 = columns(t2, own2), r2 = fromTable(t2, c2.map, c2.head, own2)[0];
assert.deepEqual([r2.title, r2['f.work'], r2['f.when'], r2['f.u1'], r2['f.pic'], r2.said.state], ['大原海岸', '前進吧！登山少女', '2024-05-03', true, undefined, 'done']); assert.equal(columns([['名稱', '數量'], ['a', '1']]).map['f.num'], undefined);
const pack = readFile('g.json', JSON.stringify({ app: 'WARMTH', kind: 'den-list', list: { kind: 'goods', title: '周邊' }, items: [{ title: '立牌', state: 'done', f: { cost: 1100 }, x: { cur: 'JPY', ship: 300, book: { a: 1 }, who: '曉美焰' } }, { title: '壞的', x: 'x' }] })); assert.deepEqual([pack.rows[0]['x.cur'], pack.rows[0]['x.ship'], pack.rows[0]['x.who'], pack.rows[0]['x.book']], ['JPY', 300, '曉美焰', undefined]); assert.equal(pack.rows.length, 2);
console.log('✓ MyAnimeList、AniList、Bangumi、CSV、本站檔案；檔案裡的狀態都只是「他寫了什麼」');

// ---------- 很多、很怪的 ----------
const { works } = await import('../../os/den/works.mjs'); let t0 = Date.now(); const big = readText(Array.from({ length: 2000 }, (_, i) => (i % 3 ? works()[i % works().length].title : '第' + i + '個沒人知道的長名字作品')).join('\n')); assert.ok(big.items.length > 1500); const ms = Date.now() - t0; console.log('✓ 兩千行 ' + ms + ' ms'); assert.ok(ms < 6000);
t0 = Date.now(); readText('看過想看'.repeat(8000)); readText('《'.repeat(20000)); readText('的'.repeat(60000)); readText('和 '.repeat(20000)); console.log('✓ 亂打的長字串不會卡住 ' + (Date.now() - t0) + ' ms'); assert.ok(Date.now() - t0 < 8000); assert.equal(readText('字'.repeat(70000)).cut, true);
for (const x of ['', '   ', null, undefined, '。。。', '1234', '👍👍']) assert.deepEqual(readText(x).items, []);
// 鐵則再釘一次：任何一種「沒看過／不想看」配任何一部，都不能出現看過
for (const no of ['沒看過', '没看过', '還沒有看過', '從來沒看過', '不想看', '不打算看', '沒興趣看', '根本沒看過']) for (const w of works().filter((_, i) => i % 13 === 0)) for (const t of [no + '《' + w.title + '》', '《' + w.title + '》我' + no, '我' + no + '《' + w.title + '》，看過《孤獨搖滾！》', '看過《孤獨搖滾！》，《' + w.title + '》' + no]) {
  const it = readText(t).items.find((i) => i.work?.id === w.id || i.title === w.title); if (w.id === 'bocchi' || w.title === '孤獨搖滾！') continue; assert.ok(it, '不見了 ' + t); assert.ok(it.said && it.said.state !== 'done' && it.said.state !== 'again', t + ' → ' + JSON.stringify(it.said));
}
console.log('✓ 八種否定 × ' + Math.ceil(works().length / 13) + ' 部 × 四種句子，沒有一句變成看過');
// 每一部的正式名稱：自己一行都要認得是它（或同名的那一部）
const lost = works().filter((w) => { const i = readText(w.title + '\n　').items; const f = find(w.title); return f && !(i.length === 1 && i[0].work); }).map((w) => w.title); console.log('  單獨一行認不出來的：' + (lost.join('、') || '沒有')); assert.ok(lost.length < 3);

// ---------- 候選 → 坑單 ----------
const C = await import('../../os/den/candidates.mjs'), { fromAI } = await import('../../os/den/helpers.mjs'), cs = []; const mineNow = [{ id: 'm1', title: '進擊的巨人', cat: 'anime', state: 'doing', alt: [], vers: [] }];
C.join(cs, readText('看過鬼滅、巨人第二季，沒看過咒術，想看孤獨搖滾').items.map((i) => C.make(i)), mineNow); assert.ok(cs.every((c) => c.state === null)); assert.deepEqual(cs.map((c) => c.out), ['', 'had', 'off', '']);
assert.deepEqual(C.live(cs).map((c) => C.toRow(c).state), ['wait', 'wait']); C.join(cs, readText('鬼滅棄了').items.map((i) => C.make(i)), mineNow); assert.equal(cs.length, 4); assert.equal(cs[0].said.state, 'drop'); assert.equal(cs[0].state, null);
assert.equal(C.follow(cs, 'anime').length, 2); assert.deepEqual(cs.map((c) => c.state), ['drop', null, null, 'want']); cs[1].state = 'drop'; cs[1].out = ''; assert.deepEqual(C.toPatch(cs[1], mineNow[0]).vers.map((v) => [v.name, v.state]), [['第二季', 'drop']]);
assert.equal(C.hintOf(C.make({ title: 'x', said: { text: '棄坑', state: 'drop' } }), 'seiyuu'), null);
// 周邊：同名但不同天、不同價、退過款的是兩筆；再匯入同一份檔案，坑單裡已經有的不會再來一次
const { billOf } = await import('../../os/den/kinds.mjs'), buy = (o) => C.make({ title: '盲抽徽章', ...o, extra: o }, { bill: billOf(o) }), two = [], box = [{ id: 'g1', title: '盲抽徽章', cat: '', key: '', state: 'done', since: '2026-12-01', f: { cost: 120 }, x: {}, alt: [], vers: [] }];
C.join(two, [buy({ since: '2026-12-01', 'f.cost': 120 }), buy({ since: '2026-12-09', 'f.cost': 120 }), buy({ since: '2026-12-01', f: { cost: 120 }, 'x.back': 120 }), buy({ since: '2026-12-09', 'f.cost': 120 })], box); assert.deepEqual(two.map((c) => c.out), ['had', '', '']);
assert.deepEqual(fromAI('我看過小圓', { works: [{ from: '小圓', title: '魔法少女小圓' }, { from: '沒寫的', title: '海賊王' }, { from: '', title: 'x' }, null] }).map((i) => i.work?.id), ['madoka']); assert.throws(() => fromAI('x', null), /讀不懂/);
console.log('✓ 候選的狀態永遠從空的開始；只有「照原文」會用到他寫的；AI 編的進不來');
