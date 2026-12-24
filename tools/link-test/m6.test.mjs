// 相冊、願望牆、收藏夾裡不碰畫面的部分：貼上的東西認得對不對、同一則找不找得出來、拍攝時間、版面、直排的字。純函式，不開瀏覽器、不連網路。
import { strict as assert } from 'node:assert';
import { sniff, tidy, urlKey, hostOf, pack, unpack, rows, twins, sameAs, lead, neat } from '../../os/mini/clips/read.mjs';
import { front, lay, press, verse } from '../../os/mini/clips/cards.mjs';
import { shotAt, stableId, toBlob, twin, wall } from '../../os/mini/album/photo.mjs';
import { layout } from '../../os/mini/album/layout.mjs';
import { dice, fold, guess, inked, setType, weigh } from '../../os/mini/wish/art.mjs';
import { withExif } from '../social-test/m6-lib.mjs';

// 直排的版面要先量一個字往下走多少：給一個假的節點，每個字 1.12 個字高
const el = () => ({ nodeType: 1, style: { setProperty() {}, removeProperty() {} }, classList: { add() {}, remove() {} }, setAttribute() {}, append() {}, remove() {}, offsetHeight: 112 }); globalThis.document = { createElement: el, createTextNode: (t) => ({ nodeType: 3, nodeValue: t }), body: el() };
const ok = (t) => console.log('✓ ' + t); let seed = 20261223; const rnd = (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; };
const is = (text, want) => { const got = sniff(text); for (const [k, v] of Object.entries(want)) assert.equal(got[k], v, JSON.stringify(text) + ' 的 ' + k + '\n' + JSON.stringify(got)); return got; };

// ---------- 貼上的是什麼 ----------
is('https://example.com/a?utm_source=x&b=1', { t: 'link', url: 'https://example.com/a?b=1', title: '' });
is('台南老宅改建的圖書館今天開放 https://www.example.com/news/123?fbclid=abc', { t: 'link', title: '台南老宅改建的圖書館今天開放', url: 'https://www.example.com/news/123' });
is('「老宅圖書館」 https://www.example.com/news/123。', { t: 'link', title: '老宅圖書館', url: 'https://www.example.com/news/123' });
is('看這個（https://example.com/a）很好笑', { t: 'link', url: 'https://example.com/a' });
is('youtube.com/watch?v=abc&si=123', { t: 'link', url: 'https://youtube.com/watch?v=abc' });
is('「我們把日子過成了詩。」——《雲雀叫了一整天》', { t: 'quote', body: '我們把日子過成了詩。', by: '《雲雀叫了一整天》' });
is('所有的大人都曾經是小孩，雖然只有少數人記得。\n—— 小王子', { t: 'quote', body: '所有的大人都曾經是小孩，雖然只有少數人記得。', by: '小王子' });
is('今天的風很舒服。', { t: 'quote', body: '今天的風很舒服。', by: '' });
is('700台南市中西區民生路二段100號', { t: 'place', title: '', body: '700台南市中西區民生路二段100號' });
is('窄門咖啡\n台南市中西區南門路67號2樓\n記得先訂位', { t: 'place', title: '窄門咖啡', body: '台南市中西區南門路67號2樓', why: '記得先訂位' });
is('窄門咖啡 https://maps.app.goo.gl/AbCdEf', { t: 'place', title: '窄門咖啡', url: 'https://maps.app.goo.gl/AbCdEf' });
is('https://www.google.com.tw/maps/place/%E7%AA%84%E9%96%80', { t: 'place' }); is('https://www.google.com/search?q=maps', { t: 'link' });
for (const s of ['番茄牛肉麵\n\n材料：\n牛肋條 600g\n番茄 4 顆\n\n做法：\n1. 牛肉汆燙\n2. 燉九十分鐘', '【番茄牛肉麵】\n食材：牛肋條 600g、番茄 4 顆\n步驟\n1、牛肉汆燙\n（2）燉九十分鐘', '番茄牛肉麵\r\n*材料（兩人份）\r\n• 牛肋條 600g\r\n• 番茄 4 顆\r\n■ 作法\r\n① 牛肉汆燙\r\n② 燉九十分鐘']) is(s, { t: 'recipe', title: '番茄牛肉麵', body: '材料\n牛肋條 600g\n番茄 4 顆\n\n做法\n1. 牛肉汆燙\n2. 燉九十分鐘' });
is('搬家前要記得的事\n瓦斯要提前三天約\n鑰匙還房東', { t: 'text', title: '搬家前要記得的事', body: '瓦斯要提前三天約\n鑰匙還房東' });
is('我家的狗', { t: 'text', body: '我家的狗' }); is('', { t: 'text', body: '' }); is('  \n ', { t: 'text', body: '' });
is('我住在台北市很久了，每天走同一條路上班。', { t: 'quote' }); is('javascript:alert(1)', { t: 'text', url: '' }); is('ftp://example.com/a', { t: 'text', url: '' });
ok('貼上連結、句子、地址、食譜、文字都認得出來，追蹤用的尾巴會去掉');

// ---------- 網址 ----------
assert.equal(tidy('https://en.wikipedia.org/wiki/Her_(film)).'), 'https://en.wikipedia.org/wiki/Her_(film)'); assert.equal(tidy('不是網址'), ''); assert.equal(tidy('https://user:pw@example.com/'), ''); assert.equal(tidy('https://localhost/a'), ''); assert.equal(hostOf('https://www.example.com/a'), 'example.com'); assert.equal(hostOf('壞的'), '');
for (const [a, b] of [['https://youtu.be/abc?si=1', 'https://m.youtube.com/watch?v=abc&t=3'], ['https://www.youtube.com/shorts/abc', 'https://youtu.be/abc'], ['https://www.example.com/a/?b=2&a=1', 'http://example.com/a?a=1&b=2'], ['https://example.com/', 'https://m.example.com/index.html'], ['https://example.com/%E8%B2%93', 'https://example.com/貓']]) assert.equal(urlKey(a), urlKey(b), a);
assert.notEqual(urlKey('https://example.com/a?id=1'), urlKey('https://example.com/a?id=2')); assert.notEqual(urlKey('https://youtu.be/abc'), urlKey('https://youtu.be/abd'));

// ---------- 食譜存成一段字再讀回來，不會少一樣 ----------
for (let i = 0; i < 200; i++) { const r = { mats: Array.from({ length: rnd(6) }, (_, k) => '材 ' + k + ' ' + rnd(99) + ' 克'), steps: Array.from({ length: rnd(6) }, (_, k) => '先煮 ' + rnd(60) + ' 分鐘，' + k) }, b = unpack(pack(r)); assert.deepEqual([b.mats, b.steps], [r.mats, r.steps]); assert.equal(pack(b), pack(r)); }
assert.deepEqual(rows('1. 切\n\n 2、煮 \n３ 顆蛋'), ['切', '煮', '３ 顆蛋']);
ok('同一頁的不同寫法變成同一個網址，食譜存進去再打開一樣不少');

// ---------- 剪過了沒有 ----------
let made = 0; const clip = (id, t, title, body, data = {}) => ({ id, title, body, made: ++made, data: { t, ...data } });
const list = [clip('1', 'link', '早餐店', '', { url: 'https://www.example.com/a?utm_source=line' }), clip('2', 'quote', '', '人要是靠得太近，連沉默都會有聲音。'), clip('3', 'link', '另一個標題', '', { url: 'https://example.com/a/' }), clip('4', 'quote', '', '「人要是靠得太近，連沉默都會有聲音」', { by: '不同出處' }), clip('5', 'photo', '', '', { hash: 'aa' }), clip('6', 'photo', '有圖說', '', { hash: 'aa' }), clip('7', 'place', '民宿', '977 花蓮縣豐濱鄉靜浦村 138 號'), clip('8', 'place', '那間民宿', '花蓮縣豐濱鄉靜浦村138號'), clip('9', 'photo', '', ''), clip('10', 'photo', '', '')];
assert.deepEqual(twins(list).map((g) => g.map((x) => x.id)), [['1', '3'], ['2', '4'], ['5', '6'], ['7', '8']], '兩張沒有指紋的照片不算重複');
assert.equal(sameAs(list, clip('n', 'link', '', '', { url: 'http://m.example.com/a#top' }))?.id, '1'); assert.equal(sameAs(list, clip('n', 'text', '新的', '沒有剪過的一段話')), null); assert.equal(sameAs(list, clip('n', 'text', '', '短')), null); assert.equal(sameAs([list[0]], list[0]), null, '自己不算');
assert.equal(lead('# 標題\n\n[首頁](https://a.b) | [登入](x)\n\n台南一棟八十年的老宅，今天變成了圖書館。屋主說，書比房子活得久。\n\n![](x.png)', '標題'), '台南一棟八十年的老宅，今天變成了圖書館。屋主說，書比房子活得久。'); assert.ok(lead('字'.repeat(2000)).length <= 320); assert.equal(lead(null), '');
ok('連結、句子、照片、地點剪了兩次都找得出來，不一樣的不會湊在一起');

// ---------- 剪報的版面：每一則都在，剛好一次 ----------
const KIND = ['link', 'quote', 'photo', 'text', 'place', 'recipe'];
for (let n = 0; n < 90; n++) for (const cols of [2, 3]) {
  const all = Array.from({ length: n }, (_, i) => clip('x' + n + '-' + i, KIND[rnd(6)], '標題'.repeat(rnd(9)), '內文，'.repeat(rnd(60)), { w: 400 + rnd(1200), h: 400 + rnd(1200) })), out = lay(all, 342, cols, 21), ids = out.flatMap((b) => (b.one ? [b.one.id] : b.cols.flatMap((c) => c.list.map((x) => x.id))));
  assert.deepEqual([...ids].sort(), all.map((x) => x.id).sort(), n + ' 則'); assert.equal(new Set(out.map((b) => b.key)).size, out.length); for (const b of out) if (b.cols) { assert.ok(b.cols.every((c) => c.list.length)); assert.equal(b.cols.length, b.fr.length, '欄寬和欄數要一樣多'); }
}
for (let i = 0; i < 60; i++) { const all = Array.from({ length: 1 + rnd(20) }, (_, k) => clip('f' + i + '-' + k, KIND[rnd(6)], '標題'.repeat(rnd(9)), '內文，'.repeat(rnd(60)), { w: 400 + rnd(1200), h: 400 + rnd(1200) })), f = front(all[0], all.slice(1), 564, 372, 24, true); assert.ok(!f.side.includes(all[0]) && new Set(f.side).size === f.side.length); assert.ok(f.w > 200 && f.w + (f.side.length ? f.sw + 24 : 0) <= 564.5, '頭版剛好放得下'); const m = front(all[0], all.slice(1), 395, 340, 24, true); assert.ok(!m.side.length || (m.sw >= 155 && m.w >= 158), '直的平板，旁邊那一欄也夠寬'); assert.deepEqual(front(all[0], all.slice(1), 248, 286, 14, false), { w: 248, side: [] }); }
ok('剪報怎麼排，每一則都剛好出現一次');

// ---------- 別人的裝置亂寫的欄位 ----------
assert.deepEqual(neat({ id: 'x', title: '怪', body: '', data: { t: 'constructor', url: 5, by: { onclick: 'x' }, why: ['a'], tags: 'abc', w: 3 } }).data, { t: 'text', url: '', by: '', why: '', tags: [], w: 3 });
assert.deepEqual(neat({ data: { t: 'link', url: 'https://example.com/', tags: ['花蓮', 7, null, { a: 1 }] } }).data.tags, ['花蓮']); assert.equal(neat(null), null);
ok('不是字的欄位當作沒寫，標籤只留下字');

// ---------- 照片 ----------
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0, 4, 0, 0, 0xff, 0xd9]), raw = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
assert.equal(shotAt(raw(withExif(jpeg, '2026:12:14 07:42:10'))), '2026-12-14T07:42'); for (const bad of ['0000:00:00 00:00:00', '2026:02:31 10:00:00', '2999:01:01 00:00:00', 'not a date at all  ']) assert.equal(shotAt(raw(withExif(jpeg, bad))), '', bad);
assert.equal(shotAt(raw(jpeg)), ''); assert.equal(shotAt(new ArrayBuffer(0)), ''); for (let i = 0; i < 300; i++) { const b = withExif(jpeg, '2026:12:14 07:42:10'); for (let k = 0; k < 4; k++) b[10 + rnd(b.length - 10)] = rnd(256); assert.equal(typeof shotAt(raw(b)), 'string', '壞掉的檔案不能讓選照片停下來'); }
assert.equal(wall(new Date(2026, 0, 5, 9, 3)), '2026-01-05T09:03'); assert.ok(twin({ hash: 'a' }, { hash: 'a' })); assert.ok(!twin({ hash: 'a' }, { hash: 'b' })); assert.ok(!twin({}, {})); assert.ok(twin({ exif: true, taken: 't', look: '0123456789abcdef' }, { exif: true, taken: 't', look: '0123456789abcdee' })); assert.ok(!twin({ exif: true, taken: 't', look: '0123456789abcdef' }, { exif: true, taken: 't', look: 'fedcba9876543210' }));
const same = await stableId('房間', '相冊', 'abc'); assert.match(same, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/); assert.equal(await stableId('房間', '相冊', 'abc'), same); assert.notEqual(await stableId('房間', '別本', 'abc'), same); assert.equal(toBlob('data:image/jpeg;base64,/9j/').type, 'image/jpeg');
for (let i = 0; i < 160; i++) {
  const n = 1 + rnd(24), w = [368, 560, 760][rnd(3)], o = { w, g: 16, v: 14, min: 90, tall: 560, most: 5 }, ps = Array.from({ length: n }, () => ({ r: [1.5, .75, 1, 1.78, .56, 1.33][rnd(6)], cap: rnd(3) ? 0 : 34 })), out = layout(ps, o), seen = out.flatMap((b) => b.boxes);
  assert.deepEqual(seen.map((b) => b.i).sort((a, b) => a - b), ps.map((_, k) => k), '每張剛好一次'); for (const b of out) for (const x of b.boxes) { assert.ok(Math.abs(x.w / x.h - ps[x.i].r) < .02, '不裁切'); assert.ok(x.x >= -.5 && x.x + x.w <= w - o.g + .6 && x.y >= -.5 && x.y + x.h + x.cap <= b.h + .6, '不超出去'); }
  if (out.some((b) => b.boxes.length > 1)) for (const b of out.filter((q) => q.boxes.length > 1)) assert.ok(Math.abs(Math.max(...b.boxes.map((x) => x.x + x.w)) - (w - o.g)) < .6, '右邊對齊');
}
ok('拍攝時間讀得出來、壞掉的檔案不會停下來，相冊的版面不裁照片、邊緣對齊');

// ---------- 直排的字 ----------
for (const w of [292, 460, 402]) for (const [t, body] of [['十二月的花蓮，早上五點半', '七星潭的石頭在這個季節是溫的。作者每年冬天回去一次，記下同一片海的六種顏色，和一間開了四十年、只賣到早上九點的早餐店。'], ['海', ''], ['搬家前要記得的事', '瓦斯要提前三天約。\n書桌先拆，螺絲用夾鏈袋裝好，貼在桌板背面。\n冰箱前一天晚上就要拔插頭，門開著晾乾。\n鑰匙還房東之前，先去信箱看最後一次。'], ['颱風天可以在家做的二十件事，停電也能玩的有七件', '停電也能玩的有七件，'.repeat(38)]]) {
  const p = press(t, body, w), all = [...p.by, ...p.rows.flat()]; assert.equal(all.join('').replace(/\s/g, ''), body.replace(/\s/g, ''), '剪下來的一篇，一個字都不能少'); assert.ok(p.w <= w && p.rows.every((l) => l.length * (w > 380 ? 17 : 16) * 1.7 <= w), t + p.w); assert.equal(p.type.lines.join(''), t);
}
assert.deepEqual(verse('人要是靠得太近，連沉默都會有聲音。', 220, 330, [38, 32, 27]).lines, ['人要是靠得太近，', '連沉默都會有聲音。'], '短的句子照標點斷行');
for (const t of ['慢一點也沒關係，我們又不趕時間。', '我一直覺得，把喜歡的東西分給別人看，是一件很冒險的事。萬一他說還好，你會連自己都開始懷疑。', '第一行\n第二行比較長一點', '海', '沒有標點的一句話也要折得好好的才行喔']) for (const [w, hh] of [[212, 220], [130, 184], [300, 360]]) { const v = verse(t, w, hh, [34, 28, 24, 20, 17, 15]); assert.equal(v.lines.join('').replace(/[\s　]/g, ''), t.replace(/\s/g, ''), '一個字都不能少'); assert.ok(v.lines.length * v.size * 1.5 <= w + v.size * .4 && v.long * v.size * 1.12 <= hh + 1, t + JSON.stringify(v)); }
assert.deepEqual(fold('一起去看海。', 5, 2), ['一起去看海。'], '句號不放在行首'); assert.deepEqual(fold('去 Tokyo Disney', 4, 4).map((l) => l.trim()), ['去', 'Tokyo', 'Disney'], '英文字不從中間拆開'); assert.ok(fold('很長很長的一句話放不下', 4, 2).at(-1).endsWith('…')); assert.deepEqual(fold('', 5, 2), []);
for (const t of ['一起看完霍爾的移動城堡', '去北海道看雪', '拼一千片的拼圖', 'Pizza night', '在家煮一次火鍋']) { const r = setType(t, [[19, 1, 8], [16.5, 2, 9]]); assert.equal(r.lines.join('').replace(/\s/g, ''), t.replace(/\s/g, ''), '一個字都不能少'); assert.ok(r.long <= 9.6); }
assert.equal(weigh('海'), 1); assert.ok(weigh('ab') < 1.2); assert.equal(dice('a', 1), dice('a', 1)); assert.notEqual(dice('a', 1), dice('b', 1)); assert.equal(inked('2026-12-31'), '二〇二六年十二月三十一日'); assert.equal(inked('2027-10-20'), '二〇二七年十月二十日'); assert.equal(inked(''), '');
for (const [t, c] of [['去花蓮看海', 'see'], ['一起去看日出', 'see'], ['去吃火鍋', 'eat'], ['吃遍台南的牛肉湯', 'eat'], ['學做巴斯克蛋糕', 'learn'], ['在家煮一次火鍋', 'eat'], ['買一對杯子', 'buy'], ['搭夜車', 'go'], ['睡到自然醒', 'other'], ['', 'other']]) assert.equal(guess(t), c, t);
ok('短冊的字直排不掉字，日期寫成中文');
