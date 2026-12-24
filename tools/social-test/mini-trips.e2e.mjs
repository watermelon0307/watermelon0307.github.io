// 兩個帳號走一遍：旅行（行程、照順序、花費結清）→ 觀影（想看、補進度、沒看到的感想先蓋住、看完各自打分）→
// 閱讀（書籤、畫線遮住、卡片點回來）→ 一起學習（同一個計時、坐下、背單字、出題作答成績只給雙方、學習計畫）→ 離線、解除好友。
//   LOCAL_WEB_URL=… LOCAL_SUPABASE_URL=… node tools/social-test/mini-trips.e2e.mjs
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { account, befriend, open, sleep, done } from './kit.mjs';
const ok = (t) => console.log('✓ ' + t);
const until = async (fn, what, ms = 12000) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) assert.fail('等不到：' + what); await sleep(200); } };
const day = (n = 0) => { const d = new Date(Date.now() + n * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
try {
  const a = await account('Haru'), b = await account('藍瀨'), c = await account('路人'), room = await befriend(a, b);
  const items = async (w, app) => (await w.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items;
  const put = async (w, app, kind, item) => { const id = randomUUID(); await w.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: id, p_item: item, p_ver: null }); return id; };
  const go = async (w, app, item = '') => { await w.nav('Mini.html#room=' + room + '&app=' + app + (item && '&item=' + item) + '&n=' + Math.random()); await sleep(700); return until(async () => w.frame('Mini.html'), 'Mini.html'); };
  const top = (f) => f.locator('.so-view:not(.out)').last(), text = (f) => top(f).innerText(), html = (f) => f.locator('body').innerHTML(), main = (f) => top(f).locator('.so-foot .so-btn.main'), sheet = (f) => f.locator('.so-sheet:not(.out)').last();
  const mark = (x, kind, p) => x?.marks?.find((m) => m.k === kind && m.p === p)?.v;
  await open(a); await open(b);

  // ---------- 旅行 ----------
  const D1 = day(3), trip = await put(a, 'travel', 'trip', { title: '京都', due: new Date(D1 + 'T00:00:00').toISOString(), data: { from: D1, to: day(5), end: day(5), cur: 'TWD', scene: 'town', tone: 5 } });
  let f = await go(a, 'travel'), g = await go(b, 'travel'); await until(async () => /京都/.test(await text(f)), '旅行本子'); await f.getByText('京都').first().click(); await until(async () => /3 天後/.test(await f.locator('body').innerText()), '倒數');
  const tab = async (x, k) => { await top(x).locator(`.tv-tabs [data-k="${k}"]`).click(); await sleep(600); }; await tab(f, D1); await top(f).locator('.so-foot .so-btn').click(); await sheet(f).locator('input').first().fill('清水寺'); await sheet(f).locator('input[type=time]').fill('08:00'); await sheet(f).locator('.so-btn.main').click();
  const stop = await until(async () => (await items(b, 'travel')).find((x) => x.kind === 'stop'), 'B 收到行程'); assert.deepEqual([stop.title, stop.data.day, stop.data.t], ['清水寺', D1, '08:00']);
  g = await go(b, 'travel', trip); await tab(g, 'cost'); await top(g).locator('.so-foot .so-btn').click(); await sheet(g).locator('.tv-amt input').fill('1200'); await sheet(g).getByPlaceholder(/./).last().waitFor(); await sheet(g).locator('.so-btn.main').click();
  await until(async () => (await items(a, 'travel')).find((x) => x.kind === 'cost' && x.data.amt === 1200), 'A 收到花費'); await tab(f, 'cost'); await until(async () => /600/.test(await text(f)), '一人一半，剩一筆要結清');
  await assert.rejects(c.rpc('mini', { p_room: room, p_app: 'travel', p_since: 0 }), '不在聊天室的人拿不到');
  ok('旅行：行程、花費兩邊同一本，算得出誰給誰，外人進不來');

  // ---------- 觀影 ----------
  f = await go(a, 'watch'); await f.getByText('加片子').last().click(); await sheet(f).locator('input').first().fill('測試影集<b>一</b>'); await sheet(f).getByText('影集・動畫').click(); await sheet(f).getByLabel('集數').fill('4'); await sheet(f).getByText('加入', { exact: true }).click();
  const film = await until(async () => (await items(b, 'watch')).find((x) => x.kind === 'film' && mark(x, 'want', a.me.id)), 'B 看到片子'); assert.equal(film.data.eps, 4);
  await put(b, 'watch', 'note', { parent: film.id, body: '第三集的祕密', data: { e: 3 } }); f = await go(a, 'watch', film.id); await until(async () => /還沒看到這裡/.test(await text(f)), '感想先蓋住'); assert.ok(!(await html(f)).includes('第三集的祕密'), '沒看到的內容不在畫面裡'); assert.equal(await f.locator('.wt-head h2 b').count(), 0, '片名不會變成網頁');
  for (let i = 1; i < 4; i++) { await main(f).filter({ hasText: '看完第 ' + i + ' 集' }).click(); await until(async () => mark((await items(b, 'watch')).find((x) => x.id === film.id), 'at', a.me.id)?.e === i, '第 ' + i + ' 集'); }
  await until(async () => /第三集的祕密/.test(await text(f)), '看到那裡就打開'); await main(f).filter({ hasText: '看完第 4 集' }).click(); await sheet(f).getByLabel('9 分').click(); await sheet(f).getByLabel('一句感想').fill('收得漂亮').catch(() => sheet(f).locator('input').first().fill('收得漂亮')); await sheet(f).getByText('存好').click();
  let one = await until(async () => { const x = (await items(b, 'watch')).find((y) => y.id === film.id); return mark(x, 'score', a.me.id) && x; }, '分數'); assert.equal(mark(one, 'score', a.me.id).n, 9); assert.notEqual(one.state, 'done', '只有一個人看完，不算一起看完');
  g = await go(b, 'watch', film.id); await until(async () => /看分數/.test(await text(g)), 'B 還沒看完，分數先蓋住'); assert.ok(!(await html(g)).includes('收得漂亮')); await b.rpc('mini_mark', { p_id: film.id, p_kind: 'at', p_value: { e: 3 } }); g = await go(b, 'watch', film.id); await main(g).filter({ hasText: '看完第 4 集' }).click(); await sheet(g).getByLabel('7 分').click(); await sheet(g).getByText('存好').click();
  one = await until(async () => { const x = (await items(a, 'watch')).find((y) => y.id === film.id); return x.state === 'done' && x; }, '兩個人都看完'); assert.equal(one.data.done, day()); await until(async () => /收得漂亮/.test(await text(g)), 'B 看完就看到 A 的感想');
  ok('觀影：進度各自記，沒看到的先蓋住，兩個人都看完才算一起看完');

  // ---------- 閱讀 ----------
  f = await go(a, 'books'); await f.getByText('加一本').last().click(); await sheet(f).locator('input').first().fill('挪威的森林'); await sheet(f).getByPlaceholder('輸入頁數').fill('384'); await sheet(f).getByText('放上書架').click();
  const book = await until(async () => (await items(b, 'books')).find((x) => x.kind === 'book'), 'B 看到書'); assert.equal(book.data.pages, 384);
  g = await go(b, 'books', book.id); await main(g).click(); await sheet(g).locator('.num input').fill('200'); await sheet(g).getByText('夾好').click(); await top(g).getByText('記一段', { exact: true }).click(); await sheet(g).locator('textarea').fill('兩百頁的祕密'); await sheet(g).getByText('記下來').click();
  const quote = await until(async () => (await items(a, 'books')).find((x) => x.kind === 'note'), '畫線'); assert.deepEqual([quote.title, quote.data.p, quote.data.q], ['挪威的森林 p.200', 200, true]);
  f = await go(a, 'books', book.id); await until(async () => /畫了一段/.test(await text(f)), 'A 看到紙條'); assert.ok(!(await html(f)).includes('兩百頁的祕密')); await top(f).locator('.tape').click(); await until(async () => /兩百頁的祕密/.test(await text(f)), '自己按開');
  await main(f).click(); await sheet(f).locator('.num input').fill('99999'); await sheet(f).getByText('夾好').click(); await sheet(f).getByLabel('5 顆星').click(); await sheet(f).getByText('放回書架').click(); await until(async () => mark((await items(b, 'books')).find((x) => x.id === book.id), 'page', a.me.id)?.d === day(), 'A 讀完');
  await b.rpc('mini_share', { p_room: room, p_app: 'books', p_item: quote.id, p_title: '', p_client: randomUUID() });
  await a.nav('Link.html#room=' + room); const L = a.frame('Link.html'), card = L.locator('.lk-minicard').first(); assert.ok(!(await card.innerText()).includes('祕密'), '聊天卡片不劇透'); await card.click(); await until(async () => /兩百頁的祕密/.test(await L.locator('.lk-over .so-view').last().innerText()), '卡片點回來');
  ok('閱讀：書籤、畫線先蓋住、讀完、從聊天的卡片點回來');

  // ---------- 一起學習 ----------
  f = await go(a, 'study'); await f.getByText('開始專注').last().click(); await until(async () => /暫停/.test(await text(f)), 'A 坐下了'); g = await go(b, 'study'); await until(async () => /坐下/.test(await text(g)), 'B 看到在計時');
  const secs = async (x) => { const [m, s] = (await top(x).locator('.num').innerText()).split(':').map(Number); return m * 60 + s; }; const [s1, s2] = await Promise.all([secs(f), secs(g)]); assert.ok(Math.abs(s1 - s2) <= 3, '兩邊的倒數一樣：' + s1 + ' ' + s2);
  for (const w of [f, g]) assert.match((await w.locator('.st-clock .num').innerText()).trim(), /^\d\d:\d\d$/, '倒數只有一個，重畫之後不會變兩份');
  await top(g).getByText('坐下').click(); const hall = await until(async () => { const r = (await items(a, 'study')).find((x) => x.kind === 'room'); return r?.marks.filter((m) => m.k === 'here').length === 2 && r; }, '兩個人都在');
  await a.rpc('mini_put', { p_room: room, p_app: 'study', p_kind: 'room', p_id: hall.id, p_item: { data: { t0: hall.data.t0 - 12 * 60000, on: hall.data.t0 - 12 * 60000 } }, p_ver: hall.ver }); for (const w of [a, b]) await w.rpc('mini_mark', { p_id: hall.id, p_kind: 'here', p_value: { from: hall.data.t0 - 12 * 60000, until: Date.now() + 36e5 } });   // 當作已經坐了十二分鐘
  await until(async () => /12\s*分/.test(await text(f)), '今天十二分鐘'); await top(f).getByText('暫停', { exact: true }).click(); const log = await until(async () => (await items(b, 'study')).find((x) => x.kind === 'log' && x.author === a.me.id), '存進紀錄'); assert.ok(Math.abs(log.data[day().slice(8)][0] - 12) < 1, JSON.stringify(log.data)); await until(async () => /暫停中/.test(await text(g)), 'B 也停了');
  const deck = await put(b, 'study', 'deck', { title: 'N3', data: {} }); await put(b, 'study', 'word', { parent: deck, title: '食べる', body: '吃', data: { read: 'たべる' } });
  f = await go(a, 'study', deck); await main(f).click(); await until(async () => /食べる/.test(await text(f)), '卡片'); assert.ok(!/吃/.test(await top(f).locator('.st-card').innerText()), '翻面之前看不到意思'); await main(f).click(); await top(f).locator('.st-grade button').nth(2).click(); const word = await until(async () => { const x = (await items(a, 'study')).find((y) => y.kind === 'word'); return mark(x, 'know', a.me.id) && x; }, '記住排程'); assert.equal(mark(word, 'know', a.me.id).i, 1);
  g = await go(b, 'study', deck); await main(g).waitFor(); await top(g).locator('.so-ib[aria-label="更多"]').last().click(); await g.getByText('匯入', { exact: true }).click(); await sheet(g).locator('textarea').fill('届く,とどく,送達\n覚える,おぼえる,記住\n食べる,たべる,吃'); await sheet(g).getByText('放進 2 張').click(); await until(async () => (await items(a, 'study')).filter((x) => x.kind === 'word').length === 3, '匯入，重複的不要');
  const quiz = await put(b, 'study', 'quiz', { title: '小考', data: { q: [{ id: 'q1', t: 'pick', q: '届く？', o: ['放棄', '送達'], a: [1], w: '祕密解釋' }, { id: 'q2', t: 'yes', q: '食べる是吃', a: true }] } });
  f = await go(a, 'study', quiz); await main(f).click(); assert.ok(!JSON.stringify((await items(a, 'study')).find((x) => x.id === quiz)).includes('祕密解釋'), '答案不會先送過來'); await top(f).getByText('放棄').click(); await f.locator('.so-view:not(.out)').last().locator('.so-bar .so-ib').first().click(); await sheet(f).getByText('不做了？').waitFor(); await sheet(f).getByText('取消', { exact: true }).click(); await main(f).click(); await top(f).getByText('對', { exact: true }).click(); await main(f).click(); await until(async () => /1\s*\/ 2[\s\S]*祕密解釋/.test(await text(f)), '對答案');
  g = await go(b, 'study', quiz); await until(async () => /Haru[\s\S]*1\s*\/2/.test(await text(g)), '出題的人看到成績');
  ok('學習：同一個倒數、分鐘存得進去、背單字、匯入、答案交卷才看得到');
  // 學習計畫：目標、到哪天、一次的和每週的事 → 改到一半離開會先問 → 兩個人各勾各的、看得到彼此到哪 → 放進共同日程
  f = await go(a, 'study'); await top(f).getByText('學習計畫').click(); await top(f).getByText('一起定個目標').waitFor(); await top(f).getByText('新計畫', { exact: true }).last().click(); await top(f).locator('input').first().fill('考過 N3'); await top(f).locator('input[type=date]').fill(day(30));
  const step = async (t, last) => { await sheet(f).locator('input').first().fill(t); if (last) await sheet(f).getByRole('switch').click(); await sheet(f).getByText(last ? '好了' : '再一項', { exact: true }).click(); await sleep(700); }; await top(f).getByText('加要做的事').click(); await step('文法第一章'); await step('每天 20 個單字', true);
  await top(f).locator('.so-bar .so-ib').first().click(); await sheet(f).getByText('還沒存好').waitFor(); await sheet(f).getByText('取消', { exact: true }).click(); await sleep(400); await main(f).click(); const goal = await until(async () => (await items(b, 'study')).find((x) => x.kind === 'plan'), '計畫'); assert.deepEqual([goal.title, goal.data.end, goal.data.steps.map((x) => [x.t, !!x.w])], ['考過 N3', day(30), [['文法第一章', false], ['每天 20 個單字', true]]]);
  await until(async () => /還有 30 天/.test(await text(f)), '還有幾天'); await top(f).locator('.st-step', { hasText: '文法第一章' }).locator('.ck').click(); g = await go(b, 'study', goal.id); await until(async () => /Haru\s*50%/.test(await text(g)), 'B 看到 A 到一半'); await top(g).locator('.st-step', { hasText: '每天 20 個單字' }).locator('.ck').click(); await until(async () => /藍瀨\s*50%/.test(await text(f)), 'A 看到 B 到一半');
  await top(f).locator('.so-ib[aria-label="更多"]').click(); await f.getByText('放進日程', { exact: true }).click(); const due = await until(async () => (await items(b, 'calendar')).find((x) => x.data.plan === goal.id), '進了共同日程'); assert.deepEqual([due.title, due.data.start], ['考過 N3', day(30)]);
  ok('學習計畫：離開會先問、各勾各的看得到彼此、放得進共同日程');

  // ---------- 離線、解除好友 ----------
  f = await go(a, 'watch'); await sleep(1700); await a.ctx.setOffline(true); f = await go(a, 'watch').catch(() => a.frame('Mini.html')); await until(async () => /測試影集/.test(await text(f)), '離線先看上次的', 20000); await a.ctx.setOffline(false);
  await b.rpc('unfriend', { p_friend: a.me.id });
  for (const x of ['travel', 'watch', 'books', 'study']) { f = await go(a, x); await until(async () => /你們現在不是好友/.test(await text(f)), x + ' 解除之後是唯讀'); assert.equal(await main(f).count(), 0, x + ' 沒有主按鈕'); }
  assert.equal(await top(f).locator('.st-do').count(), 0); await assert.rejects(a.rpc('mini_put', { p_room: room, p_app: 'books', p_kind: 'book', p_id: randomUUID(), p_item: { title: 'x' }, p_ver: null }));
  ok('離線看得到上次的；解除好友後四個都只能看');
  assert.deepEqual(a.errors, []); assert.deepEqual(b.errors, []); console.log('旅行與學習類小程式走完');
} finally { await done(); }
