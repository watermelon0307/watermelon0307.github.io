// 匿名箱，從頭到尾：打開箱子 → 投信、拿回來再投、難聽的話先問一句 → 收信、打開封起來的信、丟掉再復原 →
// 回答放在箱子上、發成動態 → 投信的人看到回答，好友在朋友圈看到那則動態。
// 主人的畫面收到的每一個回應都留著，最後檢查一次：沒有一個說得出是誰投的。
import { account, befriend, done } from './kit.mjs';
import { assert, sql, ok, until, open, F, V, L, foot, toast, clean, sleep } from './anon-lib.mjs';
const a = await account('小安'), b = await account('藍瀨'), c = await account('木棉'), all = [b, c]; for (const x of all) { await befriend(x, a); await a.rpc('friend_set', { p_friend: x.me.id, p_patch: { see_me: true } }); }
await open(a); await open(b);
const heard = []; a.p.on('response', (r) => { if (r.url().includes('/rpc/warmth_link_anon')) heard.push(r.text().catch(() => '')); });
/** 收信時間到了：這幾封現在就送到 */
const land = () => sql(`update public.warmth_link_anon set at = now() - interval '40 minutes', shown_at = now() - interval '10 minutes' where owner = '${a.me.id}' and shown_at > now()`);
const paper = () => V(b, '.an-paper textarea'), slips = () => V(a, '.an-l'), front = (x) => V(x, '.an-plate').innerText();

// ---------- 打開箱子 ----------
await a.nav('Social.html#anon'); await V(a, '.an-pick').waitFor(); assert.match(await front(a), /有話想跟我說嗎\s+還沒打開/); await clean(a, '還沒打開的箱子'); await a.shot('anon-1-intro');
await V(a, '.an-pick [role=radio]', '有連結的人').click(); await foot(a).click(); await until(async () => /有連結的人可以投\s+\d\d:[03]0\s+下次收信/.test(await front(a)), '箱子打開了'); await V(a, 'h2', '信箱是空的').waitFor(); await clean(a, '空的箱子');
await V(a, '.an-plate').click(); await L(a, 'textarea').fill('想問我什麼都可以'); await L(a, '.so-sf button').click(); await until(async () => (await front(a)).startsWith('想問我什麼都可以'), '名牌換字'); ok('選誰可以投、打開、改名牌上的字');

// ---------- 投信 ----------
await b.nav('Social.html#anon=' + a.me.id); await paper().waitFor(); assert.match(await V(b, '.so-bar').innerText(), /小安的匿名箱/); assert.match(await front(b), /想問我什麼都可以\s+\d\d:[03]0\s+送到/);
await foot(b).click(); assert.equal(await V(b, '.an-done').count(), 0, '沒寫字不會投'); await paper().fill('那間咖啡店在哪裡？'); assert.match(await V(b, '.an-paper footer').innerText(), /9\/300/); await clean(b, '寫信'); await b.shot('anon-2-ask');
await foot(b).click(); await V(b, 'h2', '投進去了').waitFor(); await clean(b, '投進去了'); await V(b, '.an-done button', '拿回來').click(); await until(async () => (await paper().inputValue()) === '那間咖啡店在哪裡？', '字還給我'); assert.equal((await b.rpc('anon_sent', { p_after: null, p_known: {} })).items.length, 0);
await foot(b).click(); await V(b, '.an-done button', '再寫一封').click(); await until(async () => (await paper().inputValue()) === '', '新的一張紙'); ok('投一封、拿回來、再投一次');
await paper().fill('你這個智障'); await foot(b).click(); await L(b, 'h2', '這封信可能會傷人').waitFor(); await clean(b, '可能會傷人'); await L(b, 'button', '改一改').click(); assert.equal(await paper().inputValue(), '你這個智障'); await sleep(350);
await foot(b).click(); await L(b, 'button', '還是要投').click(); await V(b, 'h2', '投進去了').waitFor(); ok('難聽的話先問一句，改不改自己決定');
assert.equal((await a.rpc('anon_letters', { p_tab: 'wait', p_after: null })).items.length, 0, '還沒到收信時間'); assert.equal((await a.rpc('anon')).n.wait, 0);
await c.rpc('anon_ask', { p_user: a.me.id, p_code: null, p_text: '第一次見面的時候你在想什麼', p_client: crypto.randomUUID(), p_sure: false });

// ---------- 收信 ----------
land(); await a.nav('Social.html#anon='); await until(async () => (await slips().count()) === 3, '三封信'); const list = await V(a, '.an-list').innerText(); assert.ok(list.includes('封著的信') && !list.includes('智障')); await clean(a, '收到信'); await a.shot('anon-3-list');
await slips().filter({ hasText: '封著的信' }).click(); await V(a, 'h2', '這封先封起來了').waitFor(); await sleep(350); await clean(a, '封起來的信'); await a.shot('anon-4-sealed'); assert.ok(!(await F(a).locator('body').innerText()).includes('智障'));
await foot(a).click(); await V(a, '.an-sheet .t', '你這個智障').waitFor(); await V(a, '.so-bar button[aria-label="這封信"]').click(); await L(a, 'button', '丟掉').click(); await toast(a, '丟掉了'); await until(async () => (await slips().count()) === 2, '剩兩封');
await F(a).locator('.so-toast button', { hasText: '復原' }).click(); await until(async () => (await slips().count()) === 3, '拿回來了'); ok('難聽的信封著，自己決定要不要打開；丟掉可以復原');

// ---------- 回答：放在箱子上 ----------
await slips().filter({ hasText: '咖啡店' }).click(); await V(a, '.an-sheet textarea').fill('在赤峰街，走到底左手邊。'); await sleep(350); await clean(a, '回信'); await a.shot('anon-5-answer'); await foot(a).click(); await toast(a, '放在箱子上了'); await V(a, '.an-seg button', '回過 1').click();
await V(a, '.an-qa', '走到底左手邊').waitFor(); assert.match(await V(a, '.an-qa footer').innerText(), /箱子上/); await clean(a, '回過的信');
await b.nav('Social.html#anon=sent'); const got = V(b, '.an-qa', '咖啡店'); await got.waitFor(); assert.match(await got.innerText(), /小安[\s\S]*新回答[\s\S]*走到底左手邊[\s\S]*也放在箱子上/); await clean(b, '我投出去的'); await b.shot('anon-6-sent');
await b.nav('Social.html#anon=' + a.me.id); await V(b, '.an-qa', '走到底左手邊').waitFor(); assert.match(await V(b, '.an-qa footer').innerText(), /你投的/); ok('回答放在箱子上，投信的人兩個地方都看得到');

// ---------- 回答：發成動態 ----------
await V(a, '.an-seg button', '還沒回').click(); await slips().filter({ hasText: '第一次見面' }).click(); await V(a, '.an-place button', '發成動態').click(); await V(a, '.an-sheet textarea').fill('在想要怎麼跟你借充電線。'); assert.equal(await foot(a).innerText(), '下一步'); await foot(a).click();
await V(a, '.mo-slip', '第一次見面的時候你在想什麼').waitFor(); assert.equal(await V(a, '.mo-ink textarea').inputValue(), '在想要怎麼跟你借充電線。'); await V(a, '.mo-send .so-btn').click(); await V(a, '.an-front').waitFor(); await toast(a, '發布了');
await V(a, '.an-seg button', '回過 2').click(); await until(async () => /動態/.test(await V(a, '.an-qa', '充電線').locator('footer').innerText()), '記下是哪一則動態');
const post = (await b.rpc('moments')).posts.find((p) => p.kind === 'anon'); assert.deepEqual([post.anon.ask, post.text, post.author], ['第一次見面的時候你在想什麼', '在想要怎麼跟你借充電線。', a.me.id]);
const back = (await c.rpc('anon_sent', { p_after: null, p_known: {} })).items[0]; assert.deepEqual([back.answer, back.post], ['在想要怎麼跟你借充電線。', post.id]); ok('問和答一起發成動態，好友在朋友圈看得到，投信的人也找得到');

// ---------- 主人這一路聽到的，都沒有說是誰 ----------
const said = (await Promise.all(heard)).join('\n'), clients = sql(`select string_agg(client::text, ',') from public.warmth_link_anon`).split(','); assert.ok(heard.length > 12);
for (const x of all) for (const [what, t] of [['編號', x.me.id], ['帳號', x.session.user.id], ['好友碼', x.me.code], ['名字', x.nick]]) assert.ok(!said.includes(t), '主人收到了投信的人的' + what);
for (const t of clients) assert.ok(!said.includes(t), '主人收到了投信那台裝置取的編號'); assert.ok(!/"(at|sender|client|void)":/.test(said)); ok('主人的畫面收到的 ' + heard.length + ' 個回應，都沒有說是誰');
assert.deepEqual([a.errors, b.errors], [[], []]); await done();
