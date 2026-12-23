// 有人加我、我的申請通過了：正開著 App 就跳一下。還沒有好友的人打開好友中心以後也看得到；
// 自己按下同意的不再跳一次；「好友申請」的通知關著就只剩數字；連結加進來的說清楚是用了誰的邀請。
import assert from 'node:assert/strict';
import { account, open, sleep, done } from './kit.mjs';

const [A, B, C, D, E] = await Promise.all(['Haru', '藍瀨', '小禾', '語安', '晴晴'].map((n) => account(n)));
const until = async (fn, what, ms = 9000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) { const v = await fn(); if (v) return v; } throw new Error('等不到：' + what); };
const ok = (t) => console.log('  ✓ ' + t);
await open(A, { seed: { 'warmth.lang': 'zh-Hant' }, scale: 2 }); const p = A.p;
const banner = () => p.evaluate(() => document.querySelector('#wos-island .isl-x')?.innerText.replace(/\s+/g, ' ') || ''), gone = () => until(async () => !await banner(), '橫幅收起來', 12000);

// 一個好友都沒有：還沒打開好友中心就不多開一條連線；打開「我的二維碼」以後開始盯著
await sleep(4500); assert.equal(await p.evaluate(() => !!window.WarmthNews), false, '沒有真人聊天的帳號不載');
await A.nav('Social.html#code'); await until(() => p.evaluate(() => !!window.WarmthNews), '打開好友中心就開始盯著', 15000); await sleep(1500);
await B.rpc('request', { p_code: A.me.code, p_note: '我是藍瀨' }); await until(async () => /藍瀨.*想加你為好友：我是藍瀨/.test(await banner()), '有人加我'); if (process.env.SHOTS) await A.shot('hello-ask');
ok('第一位來加我的人：開著二維碼就看得到');

// 點橫幅 → 新的朋友；自己按同意，不再跳一次「成為好友」
await p.click('#wos-island .isl-x'); const f = await until(() => p.frames().find((x) => /Social\.html#requests/.test(x.url())), '新的朋友'); await f.locator('.rq-req', { hasText: '藍瀨' }).waitFor({ timeout: 15000 });
await f.getByRole('button', { name: '接受 藍瀨' }).click(); await f.locator('.so-sheet .so-btn.main').last().click(); await until(async () => (await A.rpc('contacts', { p_known: {} })).friends.length === 1, '成為好友');
await sleep(3000); assert.ok(!/藍瀨/.test(await banner()), '自己按的不用再跳：' + await banner()); assert.ok((await B.rpc('news', { p_after: 0 })).pals.some((x) => x.id === A.me.id && x.asked), '對方那邊會知道');
ok('點了到「新的朋友」；自己同意的不再跳一次');

// 我去加別人，對方同意：跳一下，點了直接進聊天室
await p.evaluate(() => WarmthOS.home()); await sleep(600); await A.rpc('request', { p_code: C.me.code, p_note: '' }); await C.rpc('request', { p_code: A.me.code, p_note: '' });
await until(async () => /小禾.*通過了你的好友申請/.test(await banner()), '申請通過了'); if (process.env.SHOTS) await A.shot('hello-yes'); await p.click('#wos-island .isl-x');
const room = (await A.rpc('contacts', { p_known: {} })).friends.find((x) => x.id === C.me.id).room; await until(() => p.frames().some((x) => x.url().includes('Link.html#room=' + room)), '進那個聊天室'); ok('申請通過：點了直接進聊天室');

// 用我的邀請連結加進來
await p.evaluate(() => WarmthOS.home()); await gone().catch(() => {}); const link = (await A.rpc('invite_new', { p_opts: { title: '社團招新', uses: 1, hours: 24, auto: true } })).invites[0].code;
const seen = await D.rpc('lookup', { p_by: 'invite', p_key: link }); await D.rpc('apply', { p_user: seen.person.id, p_note: '', p_opts: {} }); await until(async () => /語安.*用你的邀請加了你/.test(await banner()), '用了我的邀請'); ok('用邀請連結加進來的說得清楚'); await gone();

// 「好友申請」通知關著：不跳，數字照樣加
await A.rpc('pref_set', { p_key: 'notify', p_value: { request: false }, p_at: new Date().toISOString() }); await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (/social\.prefs|acct\.social\.prefs/.test(k)) localStorage.removeItem(k); }); await p.reload(); await until(() => p.evaluate(() => !!window.WarmthNews), '重新打開', 25000); await sleep(1500);
await E.rpc('request', { p_code: A.me.code, p_note: '嗨' }); await until(async () => (await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.endsWith('warmth.link.badge'))) || '{}').requests)) === 1, '數字加一'); await sleep(1500); assert.ok(!/晴晴/.test(await banner())); ok('關掉「好友申請」的通知：只剩數字');
assert.deepEqual(A.errors, []); await done();
