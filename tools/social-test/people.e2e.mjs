// 通訊錄與申請：真的名字混在一起也排得對、字母用滑的跳得到、搜得到人；
// 申請這一邊寫、那一邊馬上看到，來回問幾句、打到一半離開還在、婉拒了可以反悔、接受之後兩邊都換成好友頁。
import assert from 'node:assert/strict';
import { account, befriend, open, done, sleep } from './kit.mjs';
const until = async (fn, word, ms = 9000) => { for (const t = Date.now(); Date.now() - t < ms;) { const r = await Promise.resolve().then(fn).catch(() => null); if (r) return r; await sleep(100); } throw new Error('沒有等到：' + word); };
const F = (x) => x.frame('Social.html'), tap = (x, sel, hasText) => F(x).locator(sel, hasText ? { hasText } : undefined).last().click(), see = (x, text, ms) => until(() => F(x).evaluate((t) => document.querySelector('.so').innerText.includes(t), text), text, ms);
const go = (x, name, arg) => F(x).evaluate(async ([n, o]) => { const { stageOf } = await import('./social/kit.mjs'), { go } = await import('./social/go.mjs'); await go(stageOf(document.querySelector('.so-in')), n, o); }, [name, arg]);
const text = async (l) => (await l.innerText()).replace(/\s*\n\s*/g, '|');
// 機器忙的時候換色調會慢半拍：不乾淨就等一下再看一次，還是不乾淨才算
const clean = async (x, what) => { for (const t of ['mist', 'night']) { await x.tone(t); let r = await x.audit('Social.html'); if (r.length) { await sleep(900); r = await x.audit('Social.html'); } assert.deepEqual(r, [], what + '，' + t); } await x.tone('mist'); };

const a = await account('小安'), x = await account('北野'), y = await account('溫小姐');
const NAMES = ['藍瀨', '阿落', '小滿', 'Haru', 'Akira', '曾小明', '陳大文', '林妹妹', '黃阿瑪', 'ひなた', 'Zoe', '🌙月月', '張三', '吳小姐', '12號房', 'カイ'], pals = [];
for (const n of NAMES) { const p = await account(n); pals.push(p); await befriend(p, a); }
await a.rpc('friend_set', { p_friend: pals[0].me.id, p_patch: { remark: '蜂蜜' } }); await pals[2].rpc('handle_set', { p_handle: 'takagi_san' }); await a.rpc('tag_save', { p_name: '讀書會', p_color: 2, p_members: [pals[3].me.id] });

// ---------- 通訊錄 ----------
await open(a); await a.nav('Social.html'); await F(a).waitForSelector('.pe-shelf[data-letter="Z"]');
const shelves = () => F(a).evaluate(() => [...document.querySelectorAll('.pe-book > .pe-shelf')].map((s) => s.dataset.letter + ' ' + [...s.querySelectorAll('.pe-who b .so-clip')].map((b) => b.textContent).join('、')));
assert.deepEqual(await shelves(), ['A 阿落、Akira', 'C 陳大文', 'F 蜂蜜', 'H 黃阿瑪、Haru、ひなた', 'K カイ', 'L 林妹妹', 'W 吳小姐', 'X 小滿', 'Y 🌙月月', 'Z 曾小明、張三、Zoe', '# 12號房']);
console.log('✓ 中文照拼音、假名和英文照讀音、表情開頭看後面的字、數字在最後；有備註就照備註排');

// 真的手指：按住右緣往下拉，字母放大、清單跟著跳
const cdp = await a.ctx.newCDPSession(a.p), touch = (type, px, py) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: px, y: py }] });
const rail = await F(a).locator('.pe-rail').boundingBox(), top = () => F(a).evaluate(() => { const b = document.querySelector('.so-body').getBoundingClientRect().top; return Object.fromEntries([...document.querySelectorAll('[data-letter]')].map((s) => [s.dataset.letter, Math.round(s.getBoundingClientRect().top - b)])); });
assert.ok(rail.width >= 44, '右緣按得到的寬度 ' + rail.width);
const bubble = () => F(a).evaluate(() => { const b = document.querySelector('.pe-bubble'); return b.textContent + getComputedStyle(b).opacity; }), slide = async (i) => { await touch('touchMove', rail.x + 30, rail.y + rail.height * (i + .5) / 11); await sleep(260); };
await touch('touchStart', rail.x + 30, rail.y + 4); await slide(1); assert.equal(await bubble(), 'C1'); assert.ok(Math.abs((await top()).C) <= 1, 'C 沒有對齊上緣：' + JSON.stringify(await top()));
await slide(9); assert.equal(await bubble(), 'Z1'); const at = await top(); assert.ok(at.C < 0 && at.Z > 0 && at.Z < 700, 'Z 沒有進到畫面：' + JSON.stringify(at));   // 已經到底了，Z 不會貼齊上緣
await touch('touchEnd'); await sleep(300); assert.equal(await F(a).evaluate(() => getComputedStyle(document.querySelector('.pe-bubble')).opacity), '0');
console.log('✓ 右緣用滑的跳到那個字母'); await F(a).evaluate(() => { document.querySelector('.so-body').scrollTop = 0; });

// 長按一位好友（iPhone 沒有右鍵事件，自己數時間）
const who = await F(a).locator('.pe-shelf[data-letter="C"] .pe-who').boundingBox(); await touch('touchStart', who.x + 90, who.y + 30); await sleep(620); await touch('touchEnd'); await F(a).waitForSelector('.so-menu');
assert.deepEqual(await F(a).locator('.so-menu button').allInnerTexts(), ['傳訊息', '備註', '星標', '標籤', '隱藏']); await tap(a, '.so-menu button', '星標'); await until(() => F(a).evaluate(() => /陳大文/.test(document.querySelector('.pe-stars').textContent)), '星標那一排');
await until(async () => (await a.rpc('contacts')).friends.find((f) => f.nickname === '陳大文').starred, '星標存好'); console.log('✓ 長按打開選單，星標馬上排到上面');

const find = async (t) => { await F(a).fill('.so-find input', t); await sleep(120); return F(a).evaluate(() => [...document.querySelectorAll('.pe-found .pe-who')].map((e) => e.querySelector('b').textContent + '|' + (e.querySelector('small')?.textContent || ''))); };
assert.deepEqual([await find('蜂'), await find('藍'), await find('takagi'), await find('讀書')], [['蜂蜜|藍瀨'], ['蜂蜜|暱稱 藍瀨'], ['小滿|虹信號 takagi_san'], ['Haru|標籤 讀書會']]); await find(''); console.log('✓ 搜尋備註、暱稱、虹信號、標籤，說得出是哪裡對到');
await clean(a, '通訊錄');

// ---------- 申請：兩個人各開一台 ----------
await open(x); await x.nav('Social.html#requests'); await F(x).waitForSelector('.pe-letter.blank'); await go(x, 'person', { by: 'code', key: a.me.code }); await see(x, '還不是好友'); await clean(x, '名片');
await tap(x, '.so-foot button', '加好友'); await F(x).locator('.so-sheet textarea').fill('我是北野，上次讀書會坐你旁邊。'); await tap(x, '.so-sf button', '送出申請'); await see(x, '申請送出了');
await until(() => F(a).evaluate(() => document.querySelector('.pe-doors .so-badge')?.textContent === '1'), '通訊錄上的數字'); console.log('✓ 送出申請，對方的通訊錄沒重新整理就多一個數字');
await tap(a, '.pe-door', '新的朋友'); await F(a).waitForSelector('.pe-letter:not(.blank)'); const letter = F(a).locator('.pe-letter:not(.blank)'); assert.match(await text(letter), /^北野\|用好友碼找到你\|野\|我是北野，上次讀書會坐你旁邊。\|還有 [67] 天\|/); await clean(a, '新的朋友');

// 打到一半離開，回來還在；送出去，對方那邊馬上看到
await letter.locator('button', { hasText: '回一句' }).click(); await letter.locator('.pe-reply input').fill('哪一本'); await a.nav('Social.html#tags'); await a.nav('Social.html#requests'); await F(a).waitForSelector('.pe-letter:not(.blank)');
await letter.locator('button', { hasText: '回一句' }).click(); assert.equal(await letter.locator('.pe-reply input').inputValue(), '哪一本'); await letter.locator('[aria-label="送出"]').click(); await until(async () => /你\|哪一本/.test(await text(letter)), '自己的那一句');
await x.nav('Social.html#contacts'); await x.nav('Social.html#requests'); await tap(x, '.so-row', '小安'); await see(x, '哪一本'); await F(x).locator('.so-sheet .pe-reply input').fill('挪威的森林'); await F(x).locator('.so-sheet [aria-label="送出"]').click();
await until(async () => /北野\|挪威的森林/.test(await text(letter)), '對方回的那一句'); console.log('✓ 接受之前來回問了一句；沒送出的字留著');

// 接受：備註用對方自己說的名字，貼一張標籤；另一邊開著的面板跟著變
await letter.locator('.so-btn.soft').click(); await F(a).locator('.so-sheet .so-in1').fill('北野同學'); await tap(a, '.so-sheet .so-row', '標籤'); await tap(a, '.so-sheet .pe-tagbtn', '讀書會'); await tap(a, '.so-sf button', '完成'); await sleep(400); await tap(a, '.so-sf button', '接受');
await see(x, '對方接受了，你們是好友了。'); await tap(x, '.so-sf button', '去好友頁'); await F(x).waitForSelector('.pe-card .n'); assert.match(await text(F(x).locator('.pe-card .msg')), /成為好友的第\|1\|?天/);
const n = (await a.rpc('contacts')).friends.find((f) => f.id === x.me.id); assert.equal(n.remark, '北野同學'); assert.equal(n.tags.length, 1); assert.ok(n.room); await until(() => F(a).evaluate(() => !document.querySelector('.pe-letter:not(.blank)')), '那封信收掉');
console.log('✓ 接受的時候一次填好備註和標籤，對方那邊馬上變成好友');

// 婉拒、復原、反悔；對方看起來一直是等回覆
await y.rpc('lookup', { p_by: 'code', p_key: a.me.code }); await y.rpc('apply', { p_user: a.me.id, p_note: '你好', p_opts: {} }); await see(a, '溫小姐'); await letter.locator('button', { hasText: '婉拒' }).click(); await until(() => F(a).evaluate(() => !document.querySelector('.pe-letter:not(.blank)')), '婉拒');
assert.equal((await y.rpc('requests')).outgoing[0].status, 'pending'); await F(a).locator('.so-toast.on button').click(); await F(a).waitForSelector('.pe-letter:not(.blank)'); await letter.locator('button', { hasText: '婉拒' }).click(); await F(a).locator('.pe-past').click(); await F(a).locator('.so-row', { hasText: '溫小姐' }).locator('button', { hasText: '反悔' }).click(); await F(a).waitForSelector('.pe-letter:not(.blank)');
await letter.locator('[aria-label="更多"]').click(); await tap(a, '.so-menu button', '直接接受'); await until(async () => (await y.rpc('contacts')).friends.length === 1, '直接接受'); console.log('✓ 婉拒可以復原，過一陣子也能反悔；對方只看到還在等');

// 撤回：對方那邊的信也不見
const z = await account('Mika'); await a.rpc('lookup', { p_by: 'code', p_key: z.me.code }); await a.rpc('apply', { p_user: z.me.id, p_note: '嗨', p_opts: {} }); await see(a, '我送出的'); await tap(a, '.so-row', 'Mika'); await tap(a, '.so-sf button', '撤回'); await until(async () => !(await z.rpc('requests')).incoming.length, '撤回'); console.log('✓ 撤回之後對方也看不到了');

await a.size(820, 1180); await a.nav('Social.html#requests'); await sleep(500); await clean(a, '新的朋友（平板）'); await a.nav('Social.html#contacts'); await F(a).locator('.pe-book').last().waitFor(); await sleep(400); await clean(a, '通訊錄（平板）');
assert.deepEqual([a.errors, x.errors], [[], []]); await done(); console.log('全部通過'); process.exit(0);
