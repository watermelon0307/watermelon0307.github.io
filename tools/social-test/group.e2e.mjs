// 群組：三個帳號走一遍。開頻道、在裡面說話，沒讀的數字併到群上；公告寫到一半離開還在，貼出去別人馬上看到；
// 被禁言的人輸入列收起來，硬送也送不出去；拿邀請函的人先回答問題，通過了才進得來；移出去就什麼都看不到，換一張邀請函也進不來。
import assert from 'node:assert/strict';
import { account, befriend, open, done, sleep } from './kit.mjs';
const until = async (fn, word, ms = 20000) => { for (const t = Date.now(); Date.now() - t < ms;) { const r = await fn().catch(() => null); if (r) return r; await sleep(100); } throw new Error('沒有等到：' + word); };
const F = (x) => x.frame('Social.html'), K = (x) => x.frame('Link.html'), ok = (t) => console.log('✓ ' + t);
const no = async (p, code) => { const e = await p.then(() => null, (x) => x); assert.match(String(e?.message), new RegExp(code)); };
const say = async (x, t) => { await K(x).locator('.lk-comp textarea').fill(t); await K(x).locator('.lk-send').click(); };
const heard = (x, t) => K(x).locator('.lk-bub', { hasText: t }).first().waitFor({ timeout: 20000 });
const cell = (x, t) => K(x).locator('.gr-strip .c', { hasText: t });
const a = await account('小滿'), b = await account('朝暮'), c = await account('阿落'); await befriend(a, b);
const G = (await a.rpc('group_create', { p_name: '夜航讀書會', p_ids: [b.me.id] })).room, home = async (x, row) => { while (!(await F(x).locator('.gr-home').isVisible())) { await F(x).locator('.so-view').last().getByLabel('返回').click(); await sleep(400); } if (row) await F(x).locator('.gr-home').getByText(row, { exact: true }).click(); }, group = async (x, row) => { await x.nav('Social.html#group=' + G); await F(x).waitForSelector('.gr-home'); await home(x, row); };
await open(a); await open(b, { reduced: true });

// ---------- 頻道 ----------
await b.nav('Link.html'); const line = () => K(b).locator('#lk-home [data-a="room"][data-id="' + G + '"]'); await line().click(); await K(b).waitForSelector('.lk-msgs'); assert.equal(await K(b).locator('.gr-strip').count(), 0, '沒有頻道的群跟以前一樣');
await group(a, '開一個頻道'); await F(a).getByPlaceholder('例如 讀書筆記').fill('書單'); await F(a).getByText('建立', { exact: true }).click();
await F(a).locator('.gr-toc .ln', { hasText: '書單' }).click(); await until(async () => (await K(a).locator('.gr-strip .c.on').innerText()) === '書單', '從群組頁點進頻道');
await cell(b, '書單').waitFor(); await say(a, '四月先讀《夜航船》'); await heard(a, '四月先讀《夜航船》');
assert.equal(await until(() => cell(b, '書單').locator('i').innerText(), '頻道上的數字'), '1');
await K(b).locator('.lk-top [data-a="back"]').click(); assert.match(await until(async () => { const t = await line().innerText(); return /書單/.test(t) && t; }, '群的那一列寫著頻道裡的話'), /四月先讀《夜航船》/); assert.match(await line().getAttribute('aria-label'), /1 則沒讀/);
assert.equal(await K(b).locator('[data-a="room"]', { hasText: /^書單/ }).count(), 0, '頻道不會自己占一列');
await line().click(); await cell(b, '書單').click(); await heard(b, '四月先讀《夜航船》'); await until(async () => (await b.rpc('rooms')).rooms.find((x) => x.id === G).unread === 0, '看過就沒有數字');
const C = (await b.rpc('rooms')).channels[0].id;
ok('開頻道、在裡面說話，沒讀的數字和最後一句併到群上');

// ---------- 公告 ----------
await group(a, '貼一張公告'); await F(a).getByLabel('標題').fill('這週五改到晚上九點'); await F(a).getByLabel('內容').fill('領讀的人十點要趕車。'); await sleep(300);
await a.p.reload(); await a.p.waitForFunction(() => window.WarmthOS && window.YowenID?.session()?.id, null, { timeout: 45000 }); await sleep(600);
await group(a, '貼一張公告'); assert.deepEqual([await F(a).getByLabel('標題').inputValue(), await F(a).getByLabel('內容').inputValue()], ['這週五改到晚上九點', '領讀的人十點要趕車。'], '寫到一半整頁重新整理，字還在');
await F(a).getByText('貼出去', { exact: true }).click(); await F(a).locator('.gr-home .gr-slip', { hasText: '已讀 0/1' }).waitFor();
await K(b).locator('.gr-fresh', { hasText: '這週五改到晚上九點' }).waitFor(); await K(b).locator('.gr-fresh .g').click(); await K(b).locator('.gr-sheet', { hasText: '領讀的人十點要趕車。' }).waitFor();
await F(a).locator('.gr-home .gr-slip', { hasText: '已讀 1/1' }).waitFor({ timeout: 20000 }); await K(b).locator('.so-view').last().getByLabel('返回').click();
await until(async () => !(await K(b).locator('.gr-fresh').count()), '看過就收起來');
ok('公告的草稿重新整理也在；貼出去對方的聊天室馬上看到，已讀算得出來');

// ---------- 禁言 ----------
await F(a).getByText('成員與身分組').click(); const who = (t) => F(a).locator('.gr-folk .p', { hasText: t }); await who('朝暮').click(); await F(a).getByText('10 分鐘', { exact: true }).click();
await K(b).locator('.gr-why', { hasText: /還有 (9|10) 分鐘才能說話/ }).waitFor(); assert.equal(await K(b).locator('.lk-comp textarea').evaluate((x) => !!x.closest('[inert]')), true);
for (const r of [G, C]) await no(b.rpc('send', { p_room: r, p_kind: 'text', p_body: '偷偷說', p_meta: {}, p_client_id: crypto.randomUUID() }), 'LINK_MUTED');
await F(a).getByText('解除禁言').click(); await until(async () => !(await K(b).locator('.gr-why').count()), '解除之後輸入列回來'); await say(b, '我又可以說話了'); await heard(b, '我又可以說話了'); await F(a).getByLabel('關閉').click();
ok('禁言馬上生效，頻道也不能說，硬送會被擋；解除就能說話');

// ---------- 審核加入 ----------
await home(a, '加入方式'); await F(a).getByLabel('先審核再進來').click(); const q = F(a).getByPlaceholder('例如 你是怎麼知道這裡的？'); await q.fill('最近讀完的一本書是什麼？'); await F(a).getByText('存起來', { exact: true }).click(); await F(a).getByText('問題換好了').waitFor();
await F(a).getByText('做一張邀請函').click(); await F(a).getByText('做好了', { exact: true }).click(); const code = (await F(a).locator('.gr-letter').innerText()).match(/\b[2-9A-HJ-NP-Z]{10}\b/)[0];
await open(c); await c.nav('Social.html#join=' + code); await F(c).locator('.gr-letter', { hasText: '最近讀完的一本書是什麼？' }).waitFor(); await F(c).getByText('送出', { exact: true }).click(); await F(c).getByText('先回答問題再送出。').waitFor();
await F(c).locator('.gr-letter textarea').fill('《山茶文具店》'); await F(c).getByText('送出', { exact: true }).click(); await F(c).getByText('管理的人同意之後會通知你。').waitFor(); await no(c.rpc('messages', { p_room: G }), 'LINK_NOT_FOUND|LINK_FORBIDDEN');
await home(a); await F(a).locator('.so-row', { hasText: '加入方式' }).locator('.so-badge', { hasText: '1' }).waitFor(); await home(a, '加入方式'); await F(a).getByText('《山茶文具店》').waitFor(); await F(a).getByText('通過', { exact: true }).click();
await F(c).getByText('打開聊天', { exact: true }).click({ timeout: 15000 }); await cell(c, '書單').waitFor({ timeout: 15000 }); await cell(c, '書單').click(); await say(b, '歡迎阿落'); await heard(c, '歡迎阿落'); assert.equal(await K(c).locator('.lk-bub', { hasText: '四月先讀' }).count(), 0, '進群之前說的話，新來的人看不到');
ok('拿邀請函的人回答問題、等審核，通過之後那一頁自己變成可以進去');

// ---------- 別的功能列出群組時不會看到頻道 ----------
for (const f of ['contacts', 'isles_list', 'coast_list', 'casebook_peers', 'air_list']) { const r = JSON.stringify(await b.rpc(f)); assert.ok(!r.includes(C), f + ' 看得到頻道'); console.log(f, r.includes(G), r.length); }

// ---------- 移出 ----------
await cell(b, '書單').click(); await heard(b, '四月先讀《夜航船》'); await home(a, '成員與身分組'); await who('朝暮').click(); await F(a).getByText('移出群聊').click(); await F(a).getByLabel('不能再加入').click(); await F(a).getByText('移出', { exact: true }).click(); await until(async () => !(await who('朝暮').count()), '名單上沒有他了');
await until(async () => !(await K(b).locator('.lk-msgs').isVisible()), '聊天室關起來'); const left = await b.rpc('rooms'); assert.deepEqual([left.rooms.some((x) => x.id === G), left.channels], [false, []]); await no(b.rpc('messages', { p_room: C }), 'LINK_');
await b.nav('Social.html#join=' + code); await F(b).getByText('現在不能加入這個群。').waitFor();
ok('移出去就看不到群和頻道，拿別的邀請函也進不來');
assert.deepEqual([a.errors, b.errors, c.errors], [[], [], []]); await done();
