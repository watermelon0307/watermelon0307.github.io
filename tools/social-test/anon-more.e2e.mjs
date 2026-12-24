// 匿名箱的其他事：不收某個人（不會知道是誰）、只回給對方、收回回答、檢舉、關起來、換連結、海報和連結、主頁上那一塊、平板。
import { account, befriend, done } from './kit.mjs';
import { assert, sql, ok, until, open, F, V, L, foot, toast, clean, pngSize, saved, sleep } from './anon-lib.mjs';
const a = await account('小安'), b = await account('藍瀨'), c = await account('慢慢走在下雨天裡的小滿'); for (const x of [b, c]) await befriend(x, a);
const drop = async (x, text) => { const r = await x.rpc('anon_ask', { p_user: a.me.id, p_code: null, p_text: text, p_client: crypto.randomUUID(), p_sure: false }); sql(`update public.warmth_link_anon set at = now() - interval '40 minutes', shown_at = now() - interval '10 minutes' where id = '${r.id}'`); return r.id; };
const wait = async () => (await a.rpc('anon_letters', { p_tab: 'wait', p_after: null })).items, sent = async (x) => (await x.rpc('anon_sent', { p_after: null, p_known: {} })).items;
let flip = 0; const fresh = (x) => x.nav('Social.html#anon' + (flip++ % 2 ? '=' : ''));   // 網址要不一樣才會重新讀
await a.rpc('anon_set', { p_patch: { open: true, who: 'link', prompt: '' } }); await drop(b, '你們家的貓叫什麼名字'); await drop(c, '欠我的錢什麼時候還'); await open(a); await open(b);

// ---------- 不收這個人的信 ----------
await fresh(a); await V(a, '.an-l', '欠我的錢').click(); await V(a, '.an-sheet').waitFor(); await V(a, '.so-bar button[aria-label="這封信"]').click(); assert.match(await L(a, 'button', '不再收這個人的信').innerText(), /不會知道他是誰/); await sleep(300); await a.shot('anon-7-menu'); await L(a, 'button', '不再收這個人的信').click(); await toast(a, '不再收這個人的信了');
await until(async () => (await V(a, '.an-l').count()) === 1, '那封信收走了'); await drop(c, '再寫一封看看'); await drop(b, '貓幾歲了'); assert.deepEqual((await wait()).map((x) => x.text).sort(), ['你們家的貓叫什麼名字', '貓幾歲了'].sort());
const his = await sent(c); assert.deepEqual(his.map((x) => [x.text, x.state]), [['再寫一封看看', 'sent'], ['欠我的錢什麼時候還', 'sent']], '對方看起來一切正常');
await V(a, '.so-bar button[aria-label="更多"]').click(); await L(a, 'button', '不收的名單').click(); await V(a, '.an-blocks li').waitFor(); const row = await V(a, '.an-blocks').innerText(); assert.ok(row.includes('欠我的錢什麼時候還') && !row.includes('小滿')); await clean(a, '不收的名單');
await V(a, '.an-blocks button', '再收').click(); await V(a, 'h2, h3, b', '每個人的信都收').first().waitFor(); await drop(c, '我又來了'); assert.ok((await wait()).some((x) => x.text === '我又來了')); ok('不收一個人的信：名單上只有那封信，沒有名字；對方看不出來；可以再收');

// ---------- 只回給對方、檢舉、收回 ----------
await fresh(a); await V(a, '.an-l', '叫什麼名字').click(); await V(a, '.an-place button', '只回給對方').click(); await V(a, '.an-sheet textarea').fill('叫年糕。'); await foot(a).click(); await toast(a, '只有對方看得到');
assert.equal((await c.rpc('anon_box', { p_user: a.me.id })).items.length, 0); assert.equal((await sent(b)).find((x) => x.text.includes('叫什麼名字')).answer, '叫年糕。'); await V(a, '.an-seg button', '回過 1').click();
const act = async (word) => { await V(a, '.an-qa footer button').last().click(); await L(a, 'button', word).click(); }; await act('放到箱子上'); await toast(a, '放到箱子上了'); await until(async () => (await c.rpc('anon_box', { p_user: a.me.id })).items.length === 1, '箱子上看得到');
await act('收回回答'); await toast(a, '收回了'); await until(async () => { const x = (await sent(b)).find((x) => x.text.includes('叫什麼名字')); return x.state === 'sent' && !x.answer; }, '對方那邊也變回還沒回'); ok('只回給對方、放到箱子上、收回');
await V(a, '.an-seg button', '還沒回').click(); await V(a, '.an-l', '叫什麼名字').click(); await V(a, '.an-sheet').waitFor(); await V(a, '.so-bar button[aria-label="這封信"]').click(); await L(a, 'button', '檢舉').click(); await L(a, 'h2', '檢舉').waitFor(); await sleep(400); assert.ok((await F(a).locator('.so-sheet, .so-view').last().innerText()).includes('叫什麼名字')); await clean(a, '檢舉匿名信');
assert.equal(+sql('select count(*) from public.warmth_link_reports'), 0); await F(a).locator('.so-sheet [role=radio], .so-sheet .so-row, .so-view:last-of-type .so-row').first().click(); await F(a).locator('.so-sf .so-btn, .so-foot .so-btn').last().click();
await until(() => +sql(`select count(*) from public.warmth_link_reports where kind = 'anon' and target is null and evidence::text like '%叫什麼名字%'`) === 1, '檢舉送到了'); ok('檢舉帶著信的內容，不會說出是誰');

// ---------- 給別人看：海報、連結、換一個連結 ----------
await fresh(a); await V(a, '.so-bar button[aria-label="給別人看"]').click(); await L(a, '.an-poster').waitFor(); await sleep(900); await clean(a, '給別人看'); await a.shot('anon-8-share');
const png = await saved(a, () => L(a, '.an-acts button', '存海報').click()); assert.equal(png.name, '匿名箱.png'); assert.deepEqual(pngSize(png.data), [1080, 1440]); (await import('node:fs')).writeFileSync((process.env.SHOTS || '/tmp') + '/anon-poster.png', png.data);
const code = (await a.rpc('anon')).box.code; assert.match(await F(a).evaluate(() => document.querySelector('.an-poster .so-qr').innerHTML), /path|rect/); await L(a, '.so-ib[aria-label="關閉"]').click();
await V(a, '.so-bar button[aria-label="更多"]').click(); await L(a, 'button', '設定').click(); await L(a, '.so-row', '換一個連結').waitFor(); await sleep(350); await clean(a, '設定'); await L(a, '.so-row', '換一個連結').click(); await toast(a, '換好了'); const now = (await a.rpc('anon')).box.code; assert.notEqual(now, code);
await b.nav('Social.html#anon=' + code); await V(b, '.an-plate', '這個匿名箱沒有開').waitFor(); await clean(b, '打不開的箱子'); await b.p.goto(b.p.url().split('?')[0] + '?yw_open=' + encodeURIComponent('/link/social/anon=' + now)); await until(() => V(b, '.an-paper').isVisible(), '從連結打開', 20000); ok('存海報（1080 × 1440）、換連結之後舊的打不開、新的連結直接到寫信那一頁');

// ---------- 關起來 ----------
await L(a, '[role=switch]').click(); await until(async () => !(await a.rpc('anon')).box.open, '關起來了'); await L(a, '.so-ib[aria-label="關閉"]').click(); await V(a, '.an-plate', '暫時不收信').waitFor(); await sleep(300); await clean(a, '暫時不收信'); await b.nav('Social.html#anon=' + a.me.id); await V(b, '.an-plate', '這個匿名箱沒有開').waitFor();
await assert.rejects(b.rpc('anon_ask', { p_user: a.me.id, p_code: null, p_text: '還在嗎', p_client: crypto.randomUUID(), p_sure: false }), /LINK_NOT_FOUND/); await foot(a).click(); await toast(a, '打開了'); ok('關起來就投不進去，信都還在；再打開');

// ---------- 主頁上那一塊、平板 ----------
await a.rpc('home_set', { p_patch: { layout: [{ id: 'aa', type: 'anon', size: 'full' }, { id: 'gg', type: 'guests', size: 'full' }] }, p_rev: null }); await b.nav('Social.html#home=' + a.me.id); await V(b, '.an-mini').waitFor(); await sleep(500); await clean(b, '主頁上的匿名箱'); await b.shot('anon-9-home');
const tall = await V(b, '.an-mini').evaluate((x) => x.getBoundingClientRect().height); assert.ok(tall <= 220, '太高：' + tall); await V(b, '.an-mini button', '投一封').click(); await V(b, '.an-paper').waitFor(); ok('主頁上的那一塊，點了就能投');
await a.size(820, 1180); await b.size(820, 1180); await fresh(a); await V(a, '.an-l').first().waitFor(); await clean(a, '平板上的箱子'); await a.shot('anon-10-pad'); await V(a, '.an-l').first().click(); await V(a, '.an-sheet').waitFor(); await sleep(400); await clean(a, '平板上的一封信'); await clean(b, '平板上寫信'); await b.shot('anon-11-pad'); ok('平板');
assert.deepEqual([a.errors, b.errors], [[], []]); await done();
