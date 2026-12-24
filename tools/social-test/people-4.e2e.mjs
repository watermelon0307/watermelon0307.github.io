// 群聊、群聊好友、陌生訊息：開一個新的群、從名冊裡加還不認識的人（關掉「群裡可以加我」的看得到、加不了）、
// 陌生人的話打開來看對方不會知道，回了才算；兩邊都不用重新整理。
import assert from 'node:assert/strict';
import { account, befriend, open, done, sleep } from './kit.mjs';
const until = async (fn, word, ms = 9000) => { for (const t = Date.now(); Date.now() - t < ms;) { const r = await Promise.resolve().then(fn).catch(() => null); if (r) return r; await sleep(100); } throw new Error('沒有等到：' + word); };
const F = (x) => x.frame('Social.html'), V = (x, sel) => F(x).locator('.so-view').last().locator(sel), tap = (x, sel, hasText) => F(x).locator(sel, hasText ? { hasText } : undefined).last().click(), flat = (t) => t.split(/\s*\n\s*/).filter((x) => [...x].length > 1 || /[\d你]/.test(x)).join('|');   // 沒有照片的頭像是一個字，不算
const seen = (x, sel) => V(x, sel).allInnerTexts().then((l) => l.map(flat)), has = (x, sel, word) => until(async () => (await seen(x, sel)).some((t) => t.includes(word)), sel + ' 裡的「' + word + '」'), lost = (x, sel, word) => until(async () => !(await seen(x, sel)).some((t) => t.includes(word)), sel + ' 不再有「' + word + '」'), none = (x) => until(async () => !(await F(x).locator('.so-sheet').count()), '面板收起來');
// 機器忙的時候換色調會慢半拍：不乾淨就等一下再看一次，還是不乾淨才算
const clean = async (x, what) => { for (const t of ['mist', 'night']) { await x.tone(t); let r = await x.audit('Social.html'); if (r.length) { await sleep(900); r = await x.audit('Social.html'); } assert.deepEqual(r, [], what + '，' + t); } await x.tone('mist'); };

const a = await account('小安'), b = await account('藍瀨'), c = await account('阿落'), d = await account('Haru'), e = await account('曾小明'), w = await account('路人甲');
for (const p of [a, c, d, e]) await befriend(p, b); await d.rpc('privacy', { p_options: { group: false } });

// ---------- 群聊 ----------
await open(a); await open(b); await a.nav('Social.html#groups'); await has(a, '.pe-say', '還沒有群聊'); await clean(a, '還沒有群聊');
const g = (await b.rpc('group_create', { p_name: '週三讀書會', p_ids: [a, c, d, e].map((p) => p.me.id) })).room; await has(a, '.pe-print', '週三讀書會|5 位'); console.log('✓ 被加進一個群，群聊這一頁馬上多一張');
await b.nav('Social.html#groups'); await has(b, '.pe-print', '週三讀書會'); await F(a).locator('.so-bar [aria-label="新的群聊"]').click(); await tap(a, '.so-sheet .so-row', '藍瀨'); await tap(a, '.so-sf button', '下一步'); await F(a).locator('.so-sheet input').fill('夏天去花蓮'); await tap(a, '.so-sf button', '建立群聊');
await until(() => a.frame('Link.html')?.evaluate(() => /#room=/.test(location.hash) || !!window.WarmthLinkExt?.S.chat), '進到新的聊天室'); await has(b, '.pe-print', '夏天去花蓮|2 位'); const made = (await a.rpc('groups')).groups.find((x) => x.name === '夏天去花蓮'); assert.ok(made?.mine); console.log('✓ 選人、取名、建好就進聊天室，對方那邊也馬上出現');
await a.nav('Social.html#tags'); await a.nav('Social.html#groups'); await has(a, '.pe-print', '夏天去花蓮'); await clean(a, '群聊'); await V(a, '.pe-print').filter({ hasText: '週三讀書會' }).click({ button: 'right' }); await tap(a, '.so-menu button', '群成員');

// ---------- 名冊 ----------
await has(a, '.so-big', '週三讀書會|5 位，認識 1 位'); const seat = (n) => V(a, '.pe-seat').filter({ hasText: n }); assert.deepEqual(await seen(a, '.pe-roll'), ['還不認識|阿落|加好友|曾小明|加好友|Haru', '認識的|藍瀨|群主|好友|小安|你']); assert.equal(await seat('Haru').locator('.so-btn').count(), 0); await clean(a, '名冊');
await seat('阿落').locator('.so-btn').click(); await F(a).locator('.so-sheet textarea').fill('讀書會看到你'); await tap(a, '.so-sf button', '送出申請'); await none(a); await has(a, '.pe-seat', '阿落|已送出');
const q = (await c.rpc('requests')).incoming.find((r) => r.from.id === a.me.id); assert.deepEqual([q.note, q.source.ref], ['讀書會看到你', '週三讀書會']); await c.rpc('respond', { p_id: q.id, p_accept: true }); await has(a, '.pe-seat', '阿落|好友'); await has(a, '.so-big', '認識 2 位'); console.log('✓ 從名冊加好友，對方看得到是哪個群；接受之後這一列馬上變成好友');
await e.rpc('apply', { p_user: a.me.id, p_note: '你也喜歡卡夫卡', p_opts: {} }); await has(a, '.pe-seat', '曾小明|回覆'); await seat('曾小明').locator('.so-btn').click(); await has(a, '.pe-letter', '你也喜歡卡夫卡'); await clean(a, '名片上的申請'); await tap(a, '.so-foot button', '接受'); await tap(a, '.so-sf button', '接受'); await V(a, '.pe-card .n').waitFor(); await has(a, '.pe-card .msg', '在「週三讀書會」認識'); console.log('✓ 群裡的人先來申請，按「回覆」就看得到那封信');
await a.nav('Social.html#members'); await has(a, '.pe-print', '週三讀書會'); await clean(a, '從哪個群找'); await V(a, '.pe-print').filter({ hasText: '週三讀書會' }).click(); await has(a, '.pe-seat', 'Haru'); await a.size(820, 1180); await sleep(400); await clean(a, '名冊（平板）'); await a.nav('Social.html#groups'); await has(a, '.pe-print', '週三讀書會'); await sleep(300); await clean(a, '群聊（平板）'); await a.size(390, 844);

// ---------- 陌生訊息 ----------
await a.rpc('privacy', { p_options: { strangers: true } }); await a.nav('Social.html#contacts'); await w.rpc('lookup', { p_by: 'code', p_key: a.me.code }); await w.rpc('apply', { p_user: a.me.id, p_note: '請問那家咖啡店在哪裡', p_opts: { talk: true } });
await has(a, '.pe-door', '陌生訊息|1 則'); await tap(a, '.pe-door', '陌生訊息'); await has(a, '.pe-bottle', '路人甲|請問那家咖啡店在哪裡'); await clean(a, '陌生訊息'); await tap(a, '.pe-bottle'); await has(a, '.pe-letter', '請問那家咖啡店在哪裡'); await clean(a, '陌生人的一封信');
const his = async () => (await w.rpc('requests')).outgoing.find((r) => r.kind === 'talk'); assert.deepEqual([(await his()).status, (await his()).notes.length], ['pending', 0], '只是打開來看，對方看不出來'); await V(a, '.pe-reply input').fill('在中山站旁邊'); await V(a, '.pe-reply [aria-label="送出"]').click(); await until(async () => (await his()).notes[0]?.body === '在中山站旁邊', '對方收到回覆');
await w.rpc('request_note', { p_id: (await his()).id, p_body: '謝謝你' }); await has(a, '.pe-script', '路人甲|謝謝你'); console.log('✓ 陌生人的話：看了不會被知道，回了兩邊就能一來一往');
await tap(a, '.so-view:last-of-type [aria-label="更多"]'); await tap(a, '.so-menu button', '刪掉'); await lost(a, '.so-in', '謝謝你'); await F(a).locator('.so-toast.on button').click(); await has(a, '.pe-bottle', '謝謝你'); await tap(a, '.so-bar button', '全部清掉'); await tap(a, '.so-sf button', '清掉'); await has(a, '.pe-letter.blank', '沒有陌生訊息'); await clean(a, '沒有陌生訊息'); assert.equal((await his()).status, 'pending'); console.log('✓ 刪掉可以復原，也能一次清掉；對方看不出來');
assert.deepEqual([a.errors, b.errors], [[], []]); await done(); console.log('全部通過'); process.exit(0);
