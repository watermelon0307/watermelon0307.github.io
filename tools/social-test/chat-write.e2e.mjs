// 聊天進階（寫的）：@ 提到、不提醒對方、常用回覆、草稿跟著帳號走、翻譯留在這台裝置。
import { account, befriend, open, done } from './kit.mjs';
import { L, assert, clean, enter, holdSend, pick, press, row, say, sleep, toast, until } from './chat-lib.mjs';
const ok = (t) => console.log('✓ ' + t);
const a = await account('藍瀨'), b = await account('Haru'), c = await account('阿澈'), ab = await befriend(a, b); await befriend(a, c); const group = (await a.rpc('group_create', { p_name: '京都散步計畫', p_ids: [b.me.id, c.me.id] })).room;
const ja = await say(c, group, 'おはよう。傘を忘れないでね'), hi = await say(b, group, '早安'); const last = async (who, room) => (await who.rpc('messages', { p_room: room })).messages.at(-1);
// AI 動作不連外面：用一個固定的回答代替
const fake = `export const FEATURES = { translate: ['翻譯官', '翻譯訊息'] }; export async function askConsent() { return { ok: true, mine: true, people: [] }; }
export async function runAction(stage, key, o) { window.__asked = [...(window.__asked || []), { key, ...o.payload }]; return { text: o.payload.to === 'en' ? 'Good morning. Do not forget your umbrella.' : '早安，記得帶傘。' }; } runAction.quiet = true; export async function price() { return 2; }`;
await open(a, { reduced: true }); await a.ctx.route('**/os/social/actions.mjs', (r) => r.fulfill({ contentType: 'text/javascript', body: fake })); await open(b); await enter(a, group); await enter(b, group); const A = L(a), B = L(b), box = A.locator('#lk-in');

// ---------- @ ----------
await box.click(); await a.p.keyboard.type('@'); await A.locator('#ch-at').waitFor(); assert.equal(await A.locator('#ch-at button').count(), 3, '所有人和兩個人'); assert.match(await A.locator('#ch-at [aria-selected=true]').innerText(), /Haru|阿澈/, '預設不是所有人'); await clean(a, 'Link.html', '選人');
await a.p.keyboard.type('har'); await until(async () => (await A.locator('#ch-at button').count()) === 1, '打字縮小範圍'); await a.p.keyboard.press('Enter'); assert.equal(await box.inputValue(), '@Haru '); await a.p.keyboard.type('你要不要一起'); await A.locator('[data-a=send]').click(); await B.locator('.lk-bub', { hasText: '你要不要一起' }).waitFor(); assert.deepEqual((await last(b, group)).meta.mentions, [b.me.id]);
await box.fill('寫信到 haru@example.com'); assert.equal(await A.locator('#ch-at').count(), 0, '信箱不算'); ok('@：打字選人，對方那邊認得出是在叫他');

// ---------- 不提醒對方、常用回覆 ----------
await box.fill('你醒了再看就好'); await holdSend(a, '不提醒對方'); await B.locator('.lk-bub', { hasText: '你醒了再看就好' }).waitFor(); assert.equal((await last(b, group)).meta.silent, true); await A.locator('.ch-hush').waitFor(); assert.equal(await B.locator('.ch-hush').count(), 0, '對方看不到這一行');
await box.fill('我到了，在一樓門口等你'); await holdSend(a, '存成常用回覆'); await toast(a, 'Link.html', '存進常用回覆了'); await A.locator('.ch-float .so-toast button').click(); await A.locator('.ch-lines .t', { hasText: '一樓門口' }).waitFor(); await clean(a, 'Link.html', '常用回覆');
await a.p.keyboard.press('Escape'); await box.fill(''); await A.locator('.lk-cb[data-p=plus]').click(); await A.locator('.lk-tool', { hasText: '常用回覆' }).evaluate((x) => x.click()); await A.locator('.ch-lines .t').click(); assert.equal(await box.inputValue(), '我到了，在一樓門口等你'); ok('不提醒對方；常用回覆存了、挑了就在輸入框裡');

// ---------- 草稿 ----------
await box.fill('這句話我還沒想好'); await until(async () => (await a.rpc('prefs', { p_prefix: 'draft:' }))['draft:' + group]?.v?.t === '這句話我還沒想好', '草稿到伺服器'); await a.rpc('pref_set', { p_key: 'draft:' + ab, p_value: { t: '在另一台打的' }, p_at: new Date().toISOString() });
await until(async () => { await enter(a, ab); return (await box.inputValue()) === '在另一台打的'; }, '另一台的草稿接得上'); await A.locator('[data-a=send]').click(); await until(async () => !(await a.rpc('prefs', { p_prefix: 'draft:' }))['draft:' + ab]?.v, '送出去之後兩邊都清掉'); await enter(a, group); assert.equal(await box.inputValue(), '這句話我還沒想好'); await box.fill(''); ok('草稿：換一台裝置接得上，送出就清掉');

// ---------- 翻譯 ----------
await pick(a, ja.id, '翻譯'); await row(a, ja.id).locator('.ch-tr', { hasText: '記得帶傘' }).waitFor(); assert.deepEqual(await A.evaluate(() => window.__asked), [{ key: 'translate', room: group, id: ja.id, to: 'zh-Hant' }], '只送編號和語言，不送原文'); await clean(a, 'Link.html', '翻譯');
await row(a, ja.id).locator('[data-a=ch-tongue]').click(); await A.getByRole('menuitem', { name: '翻成別的語言' }).click(); await A.locator('.so-sheet .so-row', { hasText: '英文' }).click(); await row(a, ja.id).locator('.ch-tr', { hasText: 'umbrella' }).waitFor(); await a.nav('Link.html'); await enter(a, group); await row(a, ja.id).locator('.ch-tr', { hasText: 'umbrella' }).waitFor(); assert.equal(await A.evaluate(() => window.__asked.length), 2, '留在這台裝置，不用再問一次');
await pick(a, ja.id, '收起翻譯'); await until(async () => !(await row(a, ja.id).locator('.ch-tr').count()), '收得起來'); { const menu = await press(a, hi.id); assert.equal(await menu.getByRole('menuitem', { name: '翻譯' }).count(), 1); await a.p.keyboard.press('Escape'); } ok('翻譯：譯文在原文下面，換語言、收起來、重開還在');
assert.deepEqual([a.errors, b.errors], [[], []]); await done(); console.log('全部通過'); process.exit(0);
