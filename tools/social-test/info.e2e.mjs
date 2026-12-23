// 聊天資訊：兩個人的、十二個人的群聊；四個常用動作真的有用；點人看名片；平板寬度。
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
const a = await account('藍瀨'), b = await account('Haru'), room = await befriend(a, b), ok = (t) => console.log('✓ ' + t), more = [];
for (const n of ['木棉', '一禾', '小夏', '知秋', '阿澈', '雨宮', 'Mina', '白鷺', '青野', '林間路']) { const x = await account(n); more.push(x); await befriend(a, x); }
const group = (await a.rpc('group_create', { p_name: '週三讀書會', p_ids: [b, ...more].map((x) => x.me.id) })).room;
await open(a); const f = () => a.frame('Link.html'), info = async (id) => { await a.nav('Link.html#room=' + id); await f().locator('#lk-in').waitFor(); await sleep(900); await f().locator('[data-a=info]').click(); await f().locator('.lk-who').waitFor(); await sleep(500); };
await info(room); await a.tones('info-direct'); assert.deepEqual(await a.audit('Link.html'), []);
const me = async (id) => (await a.rpc('room', { p_room: id })).me;
await f().getByRole('switch', { name: '消息免打擾' }).click(); await f().getByRole('switch', { name: '置頂聊天' }).click(); await sleep(900); let m = await me(room); assert.ok(m.muted && m.pinned); assert.equal(await f().getByRole('switch', { name: '置頂聊天' }).getAttribute('aria-checked'), 'true'); await a.shot('info-on'); ok('免打擾、置頂：按了就存進伺服器，樣子也跟著變');
await f().locator('.lk-body').evaluate((x) => x.scrollTo(0, 9999)); await sleep(200); await a.shot('info-direct-2'); await f().locator('.lk-body').evaluate((x) => x.scrollTo(0, 0));
await f().locator('button.lk-who').click(); await sleep(1500); await a.shot('info-friend'); assert.ok(await f().locator('.so-view').count()); ok('點上面的人：打開好友資料'); await a.p.evaluate(() => history.back()); await sleep(700);

await info(group); assert.equal(await f().locator('.lk-mem').count(), 10); await a.tones('info-group'); assert.deepEqual(await a.audit('Link.html'), []); await f().locator('[data-a=all-members]').click(); await sleep(300); assert.equal(await f().locator('.lk-mem[data-a=member]').count(), 12); await a.shot('info-group-all'); ok('群聊：成員先收成兩排，點了全部列出來');
await a.size(820, 1180); await sleep(500); await a.shot('info-group-tablet'); assert.deepEqual(await a.audit('Link.html'), []); await a.size(390, 844);
assert.deepEqual(a.errors, []); await done(); process.exit(0);
