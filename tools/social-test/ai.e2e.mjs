// 付費 AI 功能從頭走一次（兩個帳號、真的伺服器規則、假的模型）：同意、報價、扣款、失敗退回、重送、離開再取回、餘額不足、撤回、翻譯官、AI 主持人、斷線、伺服器沒更新。
// 需要 DEV_DB（直接改測試錢包與看帳本）；server.mjs 要用 LOCAL_FUNCTIONS=tools/social-test/functions.mjs 開，run.mjs 已經設好。
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { API, account, befriend, done, open, sleep } from './kit.mjs';
const sql = (q) => execFileSync('psql', ['-qAt', '-d', process.env.DEV_DB, '-c', q], { env: { PGHOST: '127.0.0.1', PGPORT: '55471', PGUSER: 'warmth', ...process.env } }).toString().trim();
const model = (o) => fetch(API + '/functions/v1/llm/__model', o ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) } : {}).then((r) => r.json());
const coins = (p) => +sql(`select coins+bonus from warmth_wallets where user_id='${p.session.user.id}'`), rich = (p, n) => sql(`insert into warmth_wallets(user_id,coins,bonus) values('${p.session.user.id}',${n},0) on conflict(user_id) do update set coins=${n}, bonus=0`);
const say = (p, room, t) => p.rpc('send', { p_room: room, p_kind: 'text', p_body: t, p_meta: {}, p_client_id: crypto.randomUUID() }), scope = (p, room, f, on, past = true) => p.rpc('ai_scope', { p_room: room, p_feature: f, p_on: on, p_past: past });
const until = async (fn, what, ms = 15000) => { const end = Date.now() + ms; for (;;) { if (await fn()) return; if (Date.now() > end) throw new Error('等不到：' + what); await sleep(200); } };
const chat = async (a, room) => { await a.nav('Link.html#room=' + room); let f; await until(() => (f = a.frame('Link.html')), 'Link'); await f.waitForFunction(() => window.WarmthLinkExt?.S.chat?.opened, null, { timeout: 20000 }); return f; };
const ok = (t) => console.log('✓', t);

const A = await account('小安'), B = await account('藍瀨'), room = await befriend(A, B); await model({ mode: 'ok', wait: 0, clear: 1, env: {} }); rich(A, 150); rich(B, 0);
for (const [p, t] of [[B, '週六要不要去看海'], [A, '好啊，九點車站集合'], [B, '我先買來回車票'], [A, '那我查退潮時間']]) await say(p, room, t);
await open(A); await open(B); const f = await chat(A, room), g = await chat(B, room);
const sheet = f.locator('.so-sheet:not(.out)').last(), press = (name, exact = true) => f.getByRole('button', { name, exact }).last().click(), back = async () => { await f.evaluate(() => WarmthLinkExt.over.back()); await sleep(450); }, home = () => f.evaluate(() => WarmthLinkExt.call('ai-menu'));

// 1 只有一方同意：送不出去，也沒有扣款；邀請對方，對方從聊天裡的卡片同意
await home(); await press(/整理聊天/, false); await press('開始整理'); await press('同意授權'); await f.getByText('尚有 1 位成員未同意').waitFor(); assert.equal((await model()).seen.length, 0); assert.equal(coins(A), 150);
await press('邀請同意'); await g.locator('.aih-card').click(); await g.getByRole('switch').first().click(); await g.getByRole('button', { name: '同意授權' }).click();
await until(async () => { const v = await B.rpc('ai_view', { p_room: room }); return JSON.stringify(v).includes('digest') && (await scope(B, room, 'digest', true)) !== undefined; }, 'B 的同意');
ok('單方同意時不送出、不扣款，對方可以從卡片同意');

// 1b 我用預設（只有後續訊息）同意：先前的聊天讀不到，先說清楚、當場能改，不會走到付費那一步才失敗
await press('開始整理'); await f.getByText('你只授權了後續訊息').waitFor(); assert.equal((await model()).seen.length, 0); await press('包含歷史訊息'); await sheet.getByText('還差').waitFor(); await sheet.getByRole('button', { name: '關閉' }).click(); await f.locator('.so-row', { hasText: 'AI 可讀取' }).getByText('含歷史訊息').waitFor();
ok('只授權後續訊息：先說明，改成包含歷史訊息就能整理');

// 2 餘額不足 → 加值；補足之後先失敗一次（退回）再成功（只扣一次）
await press('開始整理'); await sheet.getByText('還差').waitFor(); assert.equal(await sheet.getByRole('button', { name: '加值' }).count(), 1); await sheet.getByRole('button', { name: '關閉' }).click(); rich(A, 1000);
await model({ mode: 'bad' }); await press('開始整理'); await press('確認使用'); await f.locator('.ac-bad').waitFor(); assert.equal(coins(A), 1000, '失敗退回');
await model({ mode: 'ok' }); await press('確認使用'); await f.locator('.aih-doc').waitFor(); assert.equal(coins(A), 800);
await press('全部加入'); await until(async () => (await A.rpc('mini', { p_room: room, p_app: 'todo', p_since: 0 })).items.length === 2, '共同待辦'); await press('傳到聊天'); await until(async () => (await B.rpc('history', { p_room: room })).messages?.some((m) => m.meta?.card?.t === 'digest'), '摘要卡').catch(async () => { await g.locator('.aih-card', { hasText: '聊天摘要' }).first().waitFor(); });
ok('餘額不足會先說差多少；失敗退回，成功只扣 200；待辦與摘要卡都真的送出');

// 3 進行中離開：做完會通知，再進去是取回，不會再扣
await f.evaluate(() => WarmthLinkExt.over.close(true)); await sleep(400); await home(); await press(/整理聊天/, false); await model({ wait: 1500 }); await press('開始整理'); await press('確認使用'); await press('先離開'); await until(() => coins(A) === 600, '背景完成'); await sleep(1800); await model({ wait: 0 });
await press('開始整理'); await press('取回結果'); await f.locator('.aih-doc').waitFor(); assert.equal(coins(A), 600, '取回不扣款'); const led = +sql(`select coalesce(sum(rc),0) from warmth_action_reservations where user_id='${A.session.user.id}' and state='complete'`); assert.equal(led, 400);
ok('離開後可以取回，帳本與餘額一致');

// 4 對方撤回之後立刻不能再讀
await scope(B, room, 'digest', false); const n0 = (await model()).seen.length; await f.evaluate(() => WarmthLinkExt.over.close(true)); await sleep(400); await home(); await press(/整理聊天/, false); await press('開始整理'); await f.getByText('尚有 1 位成員未同意').waitFor(); assert.equal((await model()).seen.length, n0); assert.equal(coins(A), 600);
await sheet.getByRole('button', { name: '關閉' }).click(); ok('撤回後不能再整理');

// 5 翻譯官：雙方同意之後自動翻，譯文只在我這邊，不扣款
await back(); await press(/翻譯官/, false); await f.getByRole('switch', { name: '自動翻譯' }).click(); await f.getByRole('switch', { name: '雲端翻譯' }).click(); await press('同意授權'); await sleep(400); await say(B, room, 'おはよう、今日も寒いね'); await sleep(2500);
assert.ok(!(await model()).seen.some((x) => JSON.stringify(x).includes('おはよう')), '對方沒同意，原文不能送出去'); await scope(B, room, 'translate', true); await f.evaluate(() => WarmthLinkExt.over.close(true)); await f.locator('.lkc-tr', { hasText: '今天也好冷' }).waitFor({ timeout: 20000 }); assert.equal(coins(A), 600); assert.equal(await g.locator('.lkc-tr').count(), 0);
ok('翻譯官：對方同意前不送出，同意後自動翻');

// 5b 單則翻譯：關掉自動翻譯，長按一則外語訊息選「翻譯」。對方撤回同意時原文不送出、可以邀請；同意後譯文出現在那一則下面
const pick = async (t, name) => {
  await until(async () => { if (!await f.locator('.lkc-menu[open]').count()) await f.evaluate((t) => { const m = [...document.querySelectorAll('#lkroot .lk-msg')].reverse().find((x) => x.textContent.includes(t)), e = m?.querySelector('[data-menu]') || m; if (!e) return; const r = e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + 20, clientY: r.y + 10 })); }, t); await sleep(400); return await f.locator('.lkc-menu[open]').count(); }, '長按選單');
  await f.locator('.lkc-menu[open]').getByText(name, { exact: true }).click();
};
await home(); await press(/翻譯官/, false); await f.getByRole('switch', { name: '自動翻譯' }).click(); await sleep(400); await scope(B, room, 'translate', false); await f.evaluate(() => WarmthLinkExt.over.close(true)); await say(B, room, '駅で待ってるよ');
await f.locator('.lk-msg', { hasText: '駅で待ってるよ' }).waitFor(); await sleep(600); await pick('駅で待ってるよ', '翻譯'); await f.getByText('對方尚未同意雲端翻譯').waitFor(); assert.ok(!(await model()).seen.some((x) => JSON.stringify(x).includes('駅で')), '沒同意就不能送出原文');
await press('邀請同意'); await g.locator('.lk-msg', { hasText: '翻譯' }).last().waitFor(); await scope(B, room, 'translate', true); await sleep(500); await pick('駅で待ってるよ', '翻譯'); await f.locator('.lkc-tr', { hasText: '我在車站等你' }).waitFor({ timeout: 20000 }); assert.equal(coins(A), 600);
await pick('駅で待ってるよ', '收起譯文'); await f.locator('.lkc-tr', { hasText: '我在車站等你' }).waitFor({ state: 'detached' }); ok('單則翻譯：對方沒同意就不送出，可以邀請；同意後譯文在那一則下面，能收起');

// 6 AI 主持人：免費題庫由真人主持；AI 主持一局 500，之後問答不再扣，真相結束才公開
await f.evaluate(() => WarmthLinkExt.mini('host')); await f.locator('.hg-games button', { hasText: '海龜湯' }).click(); await press('開局'); await f.locator('.hg-face h2').waitFor(); assert.equal(coins(A), 600);
await g.evaluate(() => WarmthLinkExt.mini('host')); await g.locator('.so-list .so-row').first().click(); await g.locator('.hg-bar textarea').fill('是晚上發生的嗎'); await g.locator('.hg-bar .go').click(); assert.equal(await g.locator('.hg-truth').count(), 0, '玩家看不到謎底');
await f.locator('.hg-judge').getByRole('button', { name: '不是', exact: true }).click(); await g.locator('.a.is-no').waitFor(); await back();
await f.locator('.hg-games button', { hasText: '海龜湯' }).click(); await f.getByRole('tab', { name: 'AI 主持' }).click(); await press(/^開局・500/, false); await press('同意授權'); await press('確認使用'); await f.getByRole('heading', { name: '頂樓的燈' }).waitFor(); assert.equal(coins(A), 100);
const game = (await A.rpc('mini', { p_room: room, p_app: 'host', p_since: 0 })).items.find((x) => x.title === '頂樓的燈'); assert.ok(!JSON.stringify(game).includes('醫院'), '付錢的人也拿不到謎底');
await model({ mode: 'down' }); await f.locator('.hg-bar textarea').fill('有人在看嗎'); await f.locator('.hg-bar .go').click(); await until(async () => (await f.locator('.hg-bar textarea').inputValue()) === '有人在看嗎', '沒送成功，字留著', 40000); await model({ mode: 'ok' });
await until(async () => { if (await f.locator('.hg-bar .go').isEnabled()) await f.locator('.hg-bar .go').click(); await sleep(900); return await f.locator('.a.is-yes').count() > 0; }, 'AI 回答', 30000); await f.getByRole('radio', { name: '猜答案' }).click(); await f.locator('.hg-bar textarea').fill('媽媽在對面的醫院'); await f.locator('.hg-bar .go').click(); await f.locator('.hg-truth p').waitFor(); assert.equal(coins(A), 100);
ok('主持人：題庫免費；AI 一局 500，問答不再扣，謎底結束才公開');

// 6b 共同空間主題：說清楚讀的是一起做的內容；兩個人都同意才讀；先預覽再套用，AI 挑的家具真的擺進房間
await f.evaluate(() => WarmthLinkExt.over.close(true)); await sleep(400); rich(A, 3000); await scope(B, room, 'theme', true); await B.rpc('mini_put', { p_room: room, p_app: 'wish', p_kind: 'wish', p_id: crypto.randomUUID(), p_item: { title: '去看流星' } });
const rooms = async () => (await B.rpc('mini', { p_room: room, p_app: 'nest', p_since: 0 })).items, home1 = async () => (await rooms()).find((x) => !x.slot);
await f.evaluate(() => WarmthLinkExt.mini('nest')); await f.locator('.mnt-looks button').first().waitFor(); await f.locator('.so-view:not(.out) .so-foot .so-btn.main').last().click(); await until(home1, '住進去');
await f.locator('.so-row', { hasText: '換個樣子' }).last().click(); await press('AI 設計主題'); await f.locator('.so-sheet textarea').last().fill('退潮的房間'); await f.getByRole('switch', { name: '參考共同記憶' }).click(); await press('下一步');
await f.getByText('允許 AI 讀取共同內容？').waitFor(); assert.match(await sheet.innerText(), /大家都看得到的記憶、日記、日程等文字/); assert.match(await sheet.innerText(), /過去與後續內容/, '預設包含以前的，畫面上寫明'); await press('同意授權');
await f.getByText(/2,500/).last().waitFor(); assert.equal(coins(A), 3000, '看到價錢之前不扣'); await press('確認使用'); await f.getByText('退潮之後的房間').last().waitFor({ timeout: 20000 }); assert.equal(coins(A), 500);
assert.ok((await model()).seen.some((x) => JSON.stringify(x).includes('去看流星')), '兩個人都同意了才讀得到共同內容'); await press('套用');
await until(async () => { const r = await home1(); return r && Object.values(r.data).filter((x) => x?.k).length >= 4 && JSON.stringify(r.data).includes('wave'); }, 'AI 挑的家具擺進房間'); ok('空間主題：說清楚讀什麼、兩人同意、先預覽再套用，家具真的擺進去');

// 7 斷線與伺服器還沒更新：說得出原因，不會卡住
await f.evaluate(() => WarmthLinkExt.over.close(true)); await sleep(400); await A.p.route('**/rest/v1/rpc/warmth_link_ai_view', (r) => r.fulfill({ status: 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"code":"PGRST202","message":"Could not find the function"}' }));
await home(); await f.locator('.lk-over .so-view').last().waitFor(); await sleep(900); const text = await f.locator('.lk-over .so-view').last().innerText(); assert.match(text, /更新|開通/, text.slice(0, 200)); await A.p.unroute('**/rest/v1/rpc/warmth_link_ai_view');
await f.evaluate(() => WarmthLinkExt.over.close(true)); await sleep(400); await home(); await press(/問 AI/, false); await A.ctx.setOffline(true); await f.locator('.aih-bar textarea').fill('海邊要帶什麼？'); await f.locator('.aih-bar').getByRole('button', { name: '送出' }).click(); await until(async () => (await f.locator('.aih-bar textarea').inputValue()) !== '' || await f.locator('.aih-talk').getByText(/連線|網路|重試|再試/).count() > 0, '斷線要還給我打的字', 30000); await A.ctx.setOffline(false);
ok('伺服器沒更新、斷線都說得出原因');
assert.deepEqual([...A.errors, ...B.errors].filter((x) => !/ERR_INTERNET|Failed to fetch|404/.test(x)), []); await done();
