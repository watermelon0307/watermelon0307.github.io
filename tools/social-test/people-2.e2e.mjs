// 好友頁：共同暱稱和共同的日子要兩邊同意才算數，只有自己看得到的不會跑到對方那邊；
// 對方刪掉、封鎖的時候，開著的這一頁馬上跟著變，再加一次會回到原來的聊天室。藍瀨那台開著「減少動態效果」。
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { account, befriend, open, done, sleep } from './kit.mjs';
const until = async (fn, word, ms = 9000) => { for (const t = Date.now(); Date.now() - t < ms;) { const r = await Promise.resolve().then(fn).catch(() => null); if (r) return r; await sleep(100); } throw new Error('沒有等到：' + word); };
const F = (x) => x.frame('Social.html'), tap = (x, sel, hasText) => F(x).locator(sel, hasText ? { hasText } : undefined).last().click(), text = async (l) => (await l.innerText()).replace(/\s*\n\s*/g, '|');
const has = (x, sel, word) => until(async () => (await F(x).locator(sel).allInnerTexts()).some((t) => t.replace(/\s*\n\s*/g, '|').includes(word)), sel + ' 裡的「' + word + '」'), lost = (x, sel, word) => until(async () => !(await F(x).locator(sel).allInnerTexts()).some((t) => t.replace(/\s*\n\s*/g, '|').includes(word)), sel + ' 不再有「' + word + '」');
const none = (x) => until(async () => !(await F(x).locator('.so-sheet').count()), '面板收起來'), shut = async (x) => { await tap(x, '.so-sheet [aria-label="關閉"]'); await none(x); };
// 機器忙的時候換色調會慢半拍：不乾淨就等一下再看一次，還是不乾淨才算
const clean = async (x, what) => { for (const t of ['mist', 'night']) { await x.tone(t); let r = await x.audit('Social.html'); if (r.length) { await sleep(900); r = await x.audit('Social.html'); } assert.deepEqual(r, [], what + '，' + t); } await x.tone('mist'); };
const key = (n) => new Date(Date.now() + n * 864e5 + 288e5).toISOString().slice(0, 10);

const a = await account('小安'), b = await account('藍瀨'), room = await befriend(b, a), A = a.me.id, B = b.me.id;
await open(a); await open(b, { reduced: true }); await a.nav('Social.html#friend=' + B); await b.nav('Social.html#friend=' + A); for (const x of [a, b]) await F(x).waitForSelector('.pe-card .n');

// ---------- 共同暱稱 ----------
await tap(a, '.pe-card .nk', '取個共同暱稱'); await F(a).locator('.so-sheet input').fill('夜貓子'); await tap(a, '.so-sf button', '問問看'); await has(a, '.pe-card .nk', '夜貓子|等對方同意');
await has(b, '.pe-slip', '小安 想用一個共同暱稱|夜貓子'); await clean(b, '等我回答的紙條'); await tap(b, '.pe-slip button', '好'); await has(b, '.pe-head h2', '夜貓子'); await lost(a, '.pe-card .nk', '等對方同意'); await has(a, '.pe-head h2', '夜貓子');
for (const x of [a, b]) assert.equal((await x.rpc('contacts')).friends[0].nick, '夜貓子'); console.log('✓ 共同暱稱：一邊提、一邊同意，兩邊的名字一起換');
await tap(b, '.pe-card .nk'); await tap(b, '.so-menu button', '換一個'); await F(b).locator('.so-sheet input').fill('早起的鳥'); await tap(b, '.so-sf button', '問問看'); await has(b, '.pe-card .nk', '夜貓子|想換成「早起的鳥」'); await has(a, '.pe-slip', '早起的鳥'); await tap(a, '.pe-slip button', '不用'); await lost(b, '.pe-card .nk', '早起的鳥'); await has(b, '.pe-card .nk', '夜貓子'); console.log('✓ 想換一個，對方不要，就還是原本那個');

// ---------- 紀念日 ----------
const add = async (title, day, both) => { await tap(a, '.pe-days .so-h button', '加一個'); const s = F(a).locator('.so-sheet').last(); await s.locator('.so-in1').first().fill(title); await s.locator('input[type="date"]').fill(day); if (both) await s.locator('.so-seg button', { hasText: '兩個人' }).click(); await tap(a, '.so-sf button', '存起來'); await has(a, '.pe-day', title); await none(a); };
await tap(a, '.pe-days .so-h button', '加一個'); await F(a).locator('.so-sheet .so-in1').first().fill('打到一半'); await shut(a); await tap(a, '.pe-days .so-h button', '加一個'); assert.equal(await F(a).locator('.so-sheet .so-in1').first().inputValue(), '打到一半'); await clean(a, '加一個紀念日'); await shut(a);
await add('第一次通宵', key(-353), true); await add('藍瀨的生日', '1998' + key(5).slice(4), false); await has(a, '.pe-day', '第一次通宵|等對方同意'); await has(a, '.pe-day', '藍瀨的生日|'); await has(a, '.pe-day', '還有 5 天');
await has(b, '.pe-slip', '第一次通宵'); assert.ok(!(await text(F(b).locator('.so-in').last())).includes('藍瀨的生日')); await tap(b, '.pe-slip button', '好'); await has(b, '.pe-day', '第一次通宵|滿 1 年'); await lost(a, '.pe-day', '等對方同意'); console.log('✓ 兩個人的紀念日對方同意才放上去；只有自己的，對方看不到');
await tap(a, '.pe-day', '藍瀨的生日'); await tap(a, '.so-sf button', '刪除'); await none(a); await lost(a, '.pe-day', '藍瀨的生日'); await F(a).locator('.so-toast.on button').click(); await has(a, '.pe-day', '藍瀨的生日'); console.log('✓ 刪掉的日子可以復原，打到一半的也留著');

// ---------- 時間軸 ----------
await tap(a, '.pe-history .so-h button', '寫一筆'); await F(a).locator('.so-sheet .so-in1').first().fill('一起看了午夜場'); await tap(a, '.so-sf button', '存起來'); await has(a, '.pe-year .e', '一起看了午夜場');
const mem = randomUUID(); await b.rpc('mini_put', { p_room: room, p_app: 'memory', p_kind: 'memory', p_id: mem, p_item: { title: '海邊那一天', data: {} } }); await a.rpc('mini_mark', { p_id: mem, p_kind: 'agree', p_value: true }); await a.nav('Social.html#tags'); await a.nav('Social.html#friend=' + B); await has(a, '.pe-year .e', '海邊那一天|共同記憶');
const line = await text(F(a).locator('.pe-history').last()); for (const w of ['說好叫「夜貓子」', '成為好友', '一起看了午夜場']) assert.ok(line.includes(w), w); await b.nav('Social.html#tags'); await b.nav('Social.html#friend=' + A); await has(b, '.pe-year .e', '海邊那一天'); assert.ok(!(await text(F(b).locator('.pe-history').last())).includes('午夜場')); console.log('✓ 時間軸只列兩個人都看得到的事，自己寫的另外有一個小鎖');
await clean(a, '好友頁'); await a.size(820, 1180); await sleep(400); await clean(a, '好友頁（平板）'); await a.size(390, 844);

// ---------- 對方刪掉我，我這一頁還開著 ----------
await tap(b, '[aria-label="設定"]'); await clean(b, '好友設定'); await tap(b, '.so-row', '刪除好友'); await tap(b, '.so-sf button', '刪除'); await has(a, '.pe-card', '不再是好友'); await clean(a, '不再是好友'); assert.deepEqual((await a.rpc('contacts')).friends, []); console.log('✓ 對方刪掉好友，這一頁平靜地說一聲，不用重新整理');
await tap(a, '.so-foot button', '再加一次好友'); await F(a).locator('.so-sheet textarea').fill('不小心按到了嗎'); await tap(a, '.so-sf button', '送出申請'); await has(a, '.pe-card', '申請送出了'); await b.nav('Social.html#requests'); await has(b, '.pe-letter', '小安|以前的好友'); await F(b).locator('.pe-letter .so-btn.soft').click(); await tap(b, '.so-sf button', '接受');
await F(a).locator('.pe-card .n').last().waitFor(); await has(a, '.pe-card .msg', '分開過，又加了回來'); assert.equal((await a.rpc('contacts')).friends[0].room, room); console.log('✓ 再加一次：對方看得出是以前的好友，接受後回到原來的聊天室');

// ---------- 通話：先進那一間聊天室，再打開聊天室自己的通話面板（要不要撥，還是在那裡決定） ----------
await tap(a, '.so-foot [aria-label="語音通話"]'); const link = await until(() => a.frame('Link.html'), '聊天室'); await until(async () => (await link.locator('body').innerText()).includes('發送通話邀請'), '通話面板'); assert.equal(await link.evaluate(() => window.WarmthLinkExt.S.chat.id), room); console.log('✓ 好友頁的語音通話會進到對的聊天室，打開通話面板');
await a.nav('Social.html#tags'); await a.nav('Social.html#friend=' + B); await F(a).locator('.pe-card .n').last().waitFor();

// ---------- 封鎖：對方看起來跟刪掉一樣 ----------
await b.nav('Social.html#friend=' + A); await F(b).locator('.pe-card .n').last().waitFor(); await tap(b, '[aria-label="設定"]'); await tap(b, '.so-row', '封鎖'); await tap(b, '.so-sf button', '封鎖'); await has(a, '.pe-card', '不再是好友'); await tap(a, '.so-foot button', '再加一次好友'); await tap(a, '.so-sf button', '送出申請'); await has(a, '.pe-card', '申請送出了'); await sleep(500);
assert.deepEqual((await b.rpc('requests')).incoming, []); assert.equal((await a.rpc('requests')).outgoing[0].status, 'pending'); await tap(a, '.so-foot button', '收回申請'); await has(a, '.pe-card', '不再是好友'); console.log('✓ 被封鎖看不出來：申請照樣送得出去，對方不會收到');
assert.deepEqual([a.errors, b.errors], [[], []]); await done(); console.log('全部通過'); process.exit(0);
