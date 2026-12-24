// 一起學習、自動化、自訂小程式裡不碰畫面的部分：大家共用的鐘、分鐘數怎麼記、單字什麼時候再出現、貼進來的字、規則念起來的句子、小程式的盒子和十個現成的。
// 日期和鐘在哪個時區都要對，所以同一份檢查在三個時區各跑一次。node tools/link-test/m4.test.mjs
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
if (!process.env.M4_ZONE) {
  for (const z of ['Asia/Taipei', 'America/New_York', 'UTC']) if (spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, TZ: z, M4_ZONE: z }, stdio: 'inherit' }).status) process.exit(1);
  process.exit(0);
}
const C = await import('../../os/mini/study/clock.mjs'), R = await import('../../os/mini/study/recall.mjs'), F = await import('../../os/mini/flow/when.mjs'), W = await import('../../os/mini/flow/words.mjs'), B = await import('../../os/mini/forge/box.mjs'), T = await import('../../os/mini/forge/tpl.mjs');
let seed = 20270331; const rnd = (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; }, zone = process.env.M4_ZONE, M = 6e4, ok = (t) => zone === 'UTC' && console.log('✓ ' + t);

// ---------- 大家共用的鐘 ----------
const T0 = new Date(2026, 11, 23, 20, 0).getTime(), run = (o = {}) => ({ s: 'a', t0: new Date(T0).toISOString(), f: 25, r: 5, l: 15, n: 4, ...o });
assert.deepEqual(C.phases(run()).map((p) => p.kind[0] + p.mins).join(' '), 'w25 r5 w25 r5 w25 r5 w25'); assert.equal(C.length(run()), 115 * M); assert.ok(C.phases(run({ n: 6 })).some((p) => p.mins === 15), '每四輪一次長休息');
for (const p of C.PRESETS) assert.ok(C.okay({ s: 'x', t0: new Date(T0).toISOString(), ...p }), p.name);
const at = (d, m) => { const r = C.read(d, T0 + m * M); return r && [r.kind, r.round, Math.round(r.left / M)].join(' '); };
assert.deepEqual([0, 24, 25, 29, 30, 114, 115].map((m) => at(run(), m)), ['work 1 25', 'work 1 1', 'rest 1 5', 'rest 1 1', 'work 2 25', 'work 4 1', null]); assert.equal(at(run({ e: new Date(T0 + M).toISOString() }), 2), null, '收工了就沒有鐘');
for (let i = 0; i < 300; i++) {   // 暫停多久都不影響剩下的時間；跳過休息就是下一輪的開頭
  const d = run({ f: 1 + rnd(90), r: 1 + rnd(20), l: 1 + rnd(30), n: 1 + rnd(8) }), now = T0 + rnd(C.length(d)), a = C.read(d, now), p = { ...d, p: new Date(now).toISOString() }, b = C.read(p, now + rnd(9e7)); assert.equal(b.left, a.left); assert.ok(b.paused);
  const later = now + rnd(9e7), back = { ...p, ...C.resume(p, later) }; delete back.p; assert.equal(C.read(back, later).left, a.left); assert.equal(C.read(back, later).k, a.k);
  const s = C.skip(d, now); if (a.kind === 'rest') { const n = C.read({ ...d, ...s }, now); assert.deepEqual([n.kind, n.round, n.past], ['work', a.round + 1, 0]); } else assert.equal(s, null);
  const bell = C.bells(d); assert.equal(bell.length, C.phases(d).length); assert.equal(bell.at(-1).what, 'end'); for (const x of bell.slice(0, -1)) assert.equal(C.read(d, x.at).kind, x.what);
}
ok('共用的鐘：每一段、暫停、繼續、跳過休息，三百組隨機的都對');

// ---------- 分鐘數 ----------
const mins = (l) => l.reduce((n, x) => n + x.len, 0), seat = (o = 0) => ({ s: 'a', o });
assert.deepEqual([24, 25, 54, 55, 115].map((m) => mins(C.earned(run(), seat(), T0 + m * M))), [0, 25, 25, 50, 100]); assert.equal(mins(C.earned(run(), seat(), T0 + 40 * M, true)), 35, '走的時候沒讀完的也算'); assert.equal(mins(C.earned(run(), seat(10 * M), T0 + 25 * M)), 15, '晚十分鐘坐下就少十分鐘'); assert.equal(mins(C.earned(run(), seat(), T0 + 26 * M, true)), 25, '休息的時候走，休息不算');
const late = run({ t0: new Date(2026, 11, 23, 23, 50).toISOString() }), two = C.earned(late, seat(), Date.parse(late.t0) + C.length(late)); assert.deepEqual(two.map((x) => [x.day, x.at, x.len]), [['2026-12-23', 1430, 25], ['2026-12-24', 20, 25], ['2026-12-24', 50, 25], ['2026-12-24', 80, 25]], '跨過半夜，哪一輪開始就算哪一天');
const one = C.merge([], [[1200, 25]]); assert.equal(C.merge(one, [[1200, 25]]), null, '同一輪算兩次還是一次'); assert.deepEqual(C.merge(one, [[1230, 25], [1200, 10]]), [[1200, 25], [1230, 25]]); const fixed = C.amend(C.merge(one, [[1230, 25]]), 90); assert.equal(C.sum(fixed), 90); assert.equal(C.merge(fixed, [[1200, 25], [1230, 25]]), null, '自己改過的，同一輪再算也不會加回來'); assert.equal(C.sum(C.amend(null, 40)), 40);
const month = {}; for (let d = 1; d <= 31; d++) { const k = String(d).padStart(2, '0'); month['d' + k] = Array.from({ length: 20 }, (_, i) => [i * 30, 25]); month['g' + k] = ['把第三章的習題做完，順便整理筆記', '背五十個單字']; } const slim = { ...month, ...C.fit(month, {}) };
assert.ok(new TextEncoder().encode(JSON.stringify(slim)).length < 7600); for (let d = 1; d <= 31; d++) assert.equal(C.sum(slim['d' + String(d).padStart(2, '0')]), 500, '放不下的時候合併，分鐘數一分都不能少');
assert.deepEqual(C.week('2026-12-23'), ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']); assert.equal(C.week('2027-01-03', 1)[0], '2026-12-21'); assert.equal(C.week('2026-11-01')[6], '2026-11-01'); assert.deepEqual([C.hm(0), C.hm(59), C.hm(60), C.hm(95)], ['0 分鐘', '59 分鐘', '1 小時', '1 小時 35 分']);
const logs = [{ author: 'x', slot: '2026-12', data: { d22: [[600, 50]], d23: [[600, 25], [660, 25]], g23: ['背單字'] } }, { author: 'y', slot: '2026-12', data: { d23: [[600, 30]] } }]; assert.deepEqual(C.minutes(logs, 'x', ['2026-12-21', '2026-12-22', '2026-12-23']), [0, 50, 50]); assert.deepEqual(C.stamps(logs).map((x) => [x.day, x.mins, x.who.join('')]), [['2026-12-23', 80, 'xy'], ['2026-12-22', 50, 'x']]);
ok('分鐘數：中途坐下、提早走、跨過半夜、兩台手機各算一次、自己改過、一整個月放不下');

// ---------- 單字什麼時候再出現 ----------
const now = new Date(2026, 11, 23, 9).getTime(), D = 864e5, walk = (g, n) => { let k = null, t = now; const out = []; for (let i = 0; i < n; i++) { k = R.grade(k, g, t, 'x'); out.push(k.i); t = k.d * M; } return out; };
for (const [g, name] of [[1, '有點難'], [2, '記得'], [3, '很熟']]) { const l = walk(g, 12); for (let i = 1; i < l.length; i++) assert.ok(l[i] > l[i - 1] || l[i] >= 340, name + ' 越隔越久：' + l.join(' ')); } assert.ok(walk(3, 5)[4] > walk(2, 5)[4] && walk(2, 5)[4] > walk(1, 5)[4], '越熟隔越久');
let k = R.grade(R.grade(null, 2, now, 'x'), 0, now + D, 'x'); assert.equal(k.i, 0); assert.equal(k.l, 1, '忘過一次'); assert.equal(R.gap(k, now + D), '10 分鐘'); assert.ok(!R.due(k, now + D) && R.due(k, now + D + 11 * M)); assert.equal(R.grade(null, 0, now, 'x').l, 0, '第一次看就按忘了，不算忘記'); k = R.grade(null, 2, now, 'x'); assert.ok(!R.due(k, now + 14 * 36e5) && R.due(k, new Date(2026, 11, 24, 0, 1).getTime()), '隔天的，一過半夜就到');
const deck = Array.from({ length: 9 }, (_, i) => ({ id: i, title: 't' + i, body: 'b' + i, k: i < 5 ? { i: 2, d: now / M - i } : null })); assert.deepEqual(R.queue(deck, now, 2).map((w) => w.id), [4, 3, 2, 5, 1, 0, 6], '快忘的先，每三張舊的一張新的'); assert.ok(JSON.stringify(R.grade(k, 2, now + D, 'x')).length < 120, '一張卡片的記號很小');
for (let i = 0; i < 100; i++) { const o = R.options(deck[rnd(9)], deck, 'body', () => rnd(1000) / 1000); assert.equal(new Set(o).size, 4); } assert.equal(R.options(deck[0], deck.slice(0, 2), 'body').length, 2, '卡片不夠就少幾個選項');
for (const [w, g, y] of [['高興、開心', '開心', 1], ['高興', ' 高興。', 1], ['高興', '', 0], ['apple (n.)', 'Ａpple', 1], ['apple', 'appel', 0], ['to run; to jog', 'to jog', 1], ['…', '，', 0]]) assert.equal(R.match(w, g), !!y, w + ' 對 ' + g);
ok('單字卡：間隔越來越長、忘了從頭來、隔天的一過半夜就到、選項不重複、打字對答案');

// ---------- 貼進來的字 ----------
const p = (s) => R.parse(s).words.map((w) => [w.t, w.b, w.ex].join('|'));
assert.deepEqual(p('apple\t蘋果\tI ate an apple.\nbanana\t香蕉'), ['apple|蘋果|I ate an apple.', 'banana|香蕉|']); assert.deepEqual(p('apple - 蘋果\n2. well-known - 有名的\n\n食べる：吃\n走る = 跑\ncat: 貓'), ['apple|蘋果|', 'well-known|有名的|', '食べる|吃|', '走る|跑|', 'cat|貓|']);
assert.deepEqual(p('單字,意思,例句\n"run, away",逃跑,"He said ""no"", then ran."\ncat,貓'), ['run, away|逃跑|He said "no", then ran.', 'cat|貓|']); assert.deepEqual(p('abandon 放棄\n食べる to eat'), ['abandon|放棄|', '食べる|to eat|']); assert.deepEqual(p('光合作用：植物把光變成養分，存在葉子裡'), ['光合作用|植物把光變成養分，存在葉子裡|']); assert.deepEqual(R.parse('只有一個\napple 蘋果').bad, ['只有一個']);
const many = Array.from({ length: 2000 }, (_, i) => 'word' + i + '\t意思' + i).join('\r\n'), t = performance.now(); assert.equal(R.parse(many).words.length, 2000); assert.ok(performance.now() - t < 500); assert.deepEqual(p(R.toText([{ title: 'a\tb', body: 'c', data: { ex: 'd\ne' } }])), ['a b|c|d e'], '拿出去再貼回來還是同一張'); assert.equal(R.langOf('食べる'), 'ja-JP'); assert.equal(R.langOf('안녕'), 'ko-KR');
ok('貼上：試算表、CSV、「word - 意思」、「單字：意思」、編號、沒有分隔的，看不懂的那行會留下來');

// ---------- 規則 ----------
const c = { name: (x) => ({ p1: '藍瀨', p2: '阿澈' })[x] || '有人', item: (x) => (x ? '京都旅行' : ''), channel: () => '' }, tz = 'Asia/Taipei', U = (y, m, d, h = 0, i = 0) => Date.UTC(y, m - 1, d, h - 8, i);
for (const s of W.SAMPLES) { const l = W.line(s, c); assert.ok(l.length > 6 && [...l].length <= 110 && !/undefined|null|NaN/.test(l), l); assert.ok([null, 'page', 'day'].includes(W.lack(s, c)), l + '：例子只差要自己選的那一格'); }
assert.equal(W.line({ on: { t: 'time', every: 'week', days: [0, 6], at: '21:15' }, do: { t: 'say', text: '垃圾車「快來了」' } }, c), '週末 21:15，說「垃圾車『快來了』」'); assert.equal(W.days([1, 2, 3, 4, 5]), '週一到週五'); assert.equal(W.days([0, 1, 3]), '每週一、三、日'); assert.ok([...W.line({ on: { t: 'word', words: Array(10).fill('二十個字的關鍵字二十個字的關鍵字二十') }, do: { t: 'say', text: '長'.repeat(500) } }, c)].length <= 110, '再長的規則標題也放得下'); assert.equal(W.glue(['每個月', '5', '號']), '每個月 5 號');
const N = (on, from, n = 3) => F.nexts({ tz, ...on }, from, { n }), from = U(2026, 12, 23, 21, 0);
assert.deepEqual(N({ t: 'time', every: 'day', at: '21:00' }, from), [U(2026, 12, 24, 21), U(2026, 12, 25, 21), U(2026, 12, 26, 21)], '剛好那一刻不再算一次'); assert.deepEqual(N({ t: 'time', every: 'week', days: [6], at: '08:30' }, from, 2), [U(2026, 12, 26, 8, 30), U(2027, 1, 2, 8, 30)]); assert.deepEqual(N({ t: 'time', every: 'month', day: 31, at: '09:00' }, from), [U(2026, 12, 31, 9), U(2027, 1, 31, 9), U(2027, 2, 28, 9)], '沒有 31 號的月份是最後一天');
assert.deepEqual(N({ t: 'date', day: '2024-02-29', yearly: true, before: 3, at: '09:00' }, from), [U(2027, 2, 25, 9), U(2028, 2, 26, 9), U(2029, 2, 25, 9)], '二月二十九日的紀念日'); assert.deepEqual(N({ t: 'date', day: '2026-12-20', before: 0, at: '09:00' }, from), [], '過了就沒有了'); assert.deepEqual(N({ t: 'join' }, from), []);
const spring = F.nexts({ t: 'time', every: 'day', at: '08:00', tz: 'America/New_York' }, Date.UTC(2027, 2, 13, 14), { n: 2 }); assert.deepEqual(spring.map((x) => new Date(x).getUTCHours()), [12, 12], '換日光節約時間之後，早上八點還是早上八點');
ok('規則：每一種例子都念得通、每天每週每月每年的下一次、沒有的日子、日光節約時間');

// ---------- 小程式的盒子 ----------
const boot = { me: { id: 'p1', name: '</script><script>alert(1)</script>' }, people: [], items: [], theme: {}, skew: 0, max: 6000 }, doc = B.inner('<!doctype html><META HTTP-EQUIV="Content-Security-Policy" content="default-src *"><meta http-equiv=refresh content="0;url=https://x.test"><base href="https://x.test/"><div><template shadowrootmode="open"></template></div>', boot);
assert.equal((doc.match(/http-equiv/gi) || []).length, 1, '只剩我們自己那一條規則'); assert.ok(!/<base/i.test(doc) && !/shadowrootmode/i.test(doc) && !/refresh/i.test(doc)); assert.ok(doc.indexOf("default-src 'none'") < doc.indexOf('<script>'), '規則在任何程式碼之前'); assert.ok(!doc.includes('<script>alert(1)'), '名字裡的標籤跑不出來'); for (const x of ["connect-src 'none'", "form-action 'none'", "frame-src 'none'", "base-uri 'none'"]) assert.ok(doc.includes(x), x);
const ids = Array.from({ length: 3000 }, (_, i) => '00000000-0000-4000-8000-' + String(i).padStart(12, '0')), a1 = ids.map((x) => B.alias('app-1', x)); assert.equal(new Set(a1).size, 3000, '代號不會撞在一起'); assert.equal(B.alias('app-1', ids[5]), a1[5]); assert.notEqual(B.alias('app-2', ids[5]), a1[5], '換一個小程式就認不出是同一個人'); assert.ok(!a1[5].includes('000000'));
const says = (code) => B.review(code).map((x) => (x.bad ? '!' : '') + x.text).join(' / '); assert.match(says(''), /還沒有程式碼/); assert.match(says('console.log(1)'), /^!這看起來不是/); assert.match(says('<p>' + 'x'.repeat(B.MAX_CODE)), /^!太長了/); assert.match(says('<script src="https://cdn.test/a.js"></script>'), /載不到/); assert.match(says('<script>fetch("/x");localStorage.a=1;prompt("?")</script>'), /連不到.*mini\.save.*不會跳出來/); assert.equal(says('<h1>計分板</h1><script>mini.on((l) => {})</script>'), '');
const desk = B.scratch('p1', [{ data: { n: 1 } }]), row = await desk.save(null, { n: 2 }); await desk.save(row.id, { n: 3 }); assert.deepEqual(desk.list().map((x) => x.data.n), [1, 3]); await desk.drop(row.id); assert.equal(desk.list().length, 1);
ok('盒子：程式碼自己帶的規則、跳頁、網址全部拿掉，名字跑不出引號，代號認不出人');

// ---------- 十個現成的 ----------
const files = readdirSync(new URL('../../os/mini/forge/tpl/', import.meta.url)).filter((x) => x !== 'base.mjs').map((x) => x.replace('.mjs', '')).sort(); assert.deepEqual(T.TPL.map((x) => x.key).sort(), files); assert.ok(files.length >= 8);
for (const x of T.TPL) {
  const l = await T.load(x.key), code = l.code.match(/<script>([\s\S]*)<\/script>/)[1]; assert.doesNotThrow(() => new Function(code), x.key); assert.deepEqual(B.review(l.code), [], x.key + ' 沒有在盒子裡不能用的東西'); assert.ok(l.code.length < 24000, x.key + ' 夠小，AI 改得動'); assert.match(code, /mini\.on\(/, x.key + ' 會跟著別人的手機一起變'); assert.match(code, /mini\.save\(/, x.key + ' 存得住');
  const s = l.seed('p1', 'p2'); assert.ok(Array.isArray(s) && s.length > 0, x.key + ' 有示範的內容'); for (const y of s) assert.ok(JSON.stringify(y.data).length < B.MAX_DATA); assert.ok(x.name && [...x.about].length <= 12, x.key + ' 的標籤放得下');
}
ok('十個現成的：看得懂、存得住、會一起變、不連網路、有示範內容');
