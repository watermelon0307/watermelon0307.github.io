// 名片在聊天室裡：＋面板的「名片」（自我介紹卡、我的名片、推薦好友）先看再傳；點頭像看這個人，群裡多一條群的事；主頁上的名片。
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { put, say, wait, enter } from './cards-lib.mjs';
const P = 'Profile.html', L = 'Link.html', ok = (t) => console.log('✓ ' + t), a = await account('藍瀨'), b = await account('Haru'), c = await account('阿澄'), z = await account('默');
const room = await befriend(a, b); await befriend(a, c); await befriend(b, z); const shown = await put(a, 'watch'), secret = await put(a, 'oc', { who: 'me' });
const group = (await b.rpc('group_create', { p_name: '夜貓子小隊', p_ids: [a.me.id, z.me.id] })).room; await say(z, group, 'text', '晚上有人要一起看嗎'); await say(b, group, 'text', '我可以');
await open(a); await open(b); const g = () => a.frame(L), h = () => b.frame(L), sheet = (f) => f.locator('.so-sheet').last(), pick = async () => { await g().evaluate(() => WarmthLinkExt.call('card-pick')); await wait(g(), '.pc-pick .pc-strip'); await sleep(700); };
const cards = async () => (await b.rpc('messages', { p_room: room })).messages.filter((m) => m.kind === 'card').map((m) => m.meta.card);

// ---------- 傳名片 ----------
await enter(a, room);
await pick(); await g().locator('.pc-pick .pc-strip > button', { hasText: '追番看劇' }).click(); await wait(g(), '.pc-pre .pc-obi'); assert.match(await g().locator('#lksh-t').innerText(), /傳給 ?Haru/); await g().locator('.pc-pre button', { hasText: '傳送' }).click(); await wait(g(), '.pc-msg .pc-obi');
await pick(); await g().locator('.pc-pick .pc-strip > button', { hasText: 'OC 自介' }).click(); await g().getByText('這張現在只有自己看得到').waitFor(); await g().locator('.pc-pre button', { hasText: '傳送' }).click(); await sleep(900); assert.equal((await a.rpc('cards')).cards.find((x) => x.id === secret).who, 'friends', '傳出去的改成好友看得到');
await pick(); await g().locator('.pc-pick .pc-strip > button', { hasText: '名片' }).first().click(); await wait(g(), '.pc-pre .pc-who'); await g().locator('.pc-pre button', { hasText: '換一張' }).click(); await wait(g(), '.pc-pick .so-row'); await g().locator('.pc-pick .so-row', { hasText: '阿澄' }).click(); await g().locator('.pc-pre button', { hasText: '傳送' }).click(); await sleep(900);
const sent = await cards(); assert.deepEqual(sent.map((x) => x.t), ['intro', 'intro', 'person']); assert.deepEqual([sent[0].id, sent[2].id, sent[2].name], [shown, c.me.id, '阿澄']); assert.ok(sent.every((x) => JSON.stringify(x).length < 4096));
ok('傳名片：自我介紹卡、只有自己看得到的先講清楚、推薦好友，都是先看再傳');
await enter(b, room); await wait(h(), '.pc-msg .pc-obi'); await wait(h(), '.pc-who'); await h().locator('.pc-msg', { hasText: '阿澄' }).click(); await h().locator('.lk-over').getByText('從朋友推薦的名片').waitFor({ timeout: 10000 }); assert.ok(await h().locator('.lk-over .so-foot button', { hasText: '加好友' }).isVisible(), '推薦的人可以直接加');
ok('收到的人點名片看得到這個人，也知道是朋友推薦的');

// ---------- 點頭像 ----------
await enter(b, room); await say(a, room, 'text', '看到了嗎'); await h().getByText('看到了嗎').waitFor({ timeout: 15000 }); await h().locator(':is(.lk-avb, button.cr-av)').last().click(); await wait(h(), '.lk-over .pe-head'); assert.match(await h().locator('.lk-over .pe-head').innerText(), /藍瀨/); assert.equal(await h().locator('.pc-room').count(), 0, '私聊沒有群的事');
await enter(a, group); await wait(g(), ':is(.lk-avb, button.cr-av)[data-id="' + z.me.id + '"]'); await sleep(700); await g().locator(':is(.lk-avb, button.cr-av)[data-id="' + z.me.id + '"]').first().click(); await wait(g(), '.pc-room'); assert.match(await g().locator('.pc-room').innerText(), /夜貓子小隊/); assert.equal(await g().locator('.pc-room button', { hasText: '管理' }).count(), 0, '不是管理的人沒有管理');
await g().locator('.pc-room button', { hasText: '提到' }).click(); await sleep(400); const typed = () => g().evaluate(() => document.querySelector('textarea').value); assert.equal(await typed(), '@默 ');
const face = await g().locator(':is(.lk-avb, button.cr-av)[data-id="' + b.me.id + '"]').first().boundingBox(); await a.p.mouse.move(face.x + face.width / 2, face.y + face.height / 2); await a.p.mouse.down(); await sleep(650); await a.p.mouse.up(); await sleep(300); assert.equal(await typed(), '@默 @Haru ', '按住頭像也是提到'); assert.equal(await g().locator('.pc-room').count(), 0, '按住不會又打開名片');
await g().locator(':is(.lk-avb, button.cr-av)[data-id="' + z.me.id + '"]').first().click(); await wait(g(), '.pc-room'); await g().locator('.pc-room [aria-label="更多"]').click(); await g().locator('.so-menu button', { hasText: '封鎖' }).click(); await sheet(g()).locator('button', { hasText: '封鎖' }).last().click(); await sleep(800); assert.deepEqual((await a.rpc('blocks')).blocks.map((x) => x.id), [z.me.id], '真的封鎖了');
await g().locator('.pc-room [aria-label="更多"]').click(); await g().locator('.so-menu button', { hasText: '解除封鎖' }).click(); await sleep(700); assert.deepEqual((await a.rpc('blocks')).blocks, [], '同一個地方可以解除');
await enter(b, group); await wait(h(), ':is(.lk-avb, button.cr-av)[data-id="' + z.me.id + '"]'); await sleep(500); await h().locator(':is(.lk-avb, button.cr-av)[data-id="' + z.me.id + '"]').first().click(); await wait(h(), '.pc-room'); await h().locator('.pc-room button', { hasText: '管理' }).click(); await sheet(h()).waitFor(); assert.match(await sheet(h()).innerText(), /默/, '群主管理成員');
ok('點頭像：看這個人、提到、按住就提到、封鎖、群主管理');

// ---------- 主頁上的名片 ----------
await b.nav(P + '#home'); await sleep(900); const text = await b.frame(P).evaluate(async (user) => {
  const { stageOf, h } = await import('./social/kit.mjs'), m = (await import('./profile/block-cards.mjs')).default, stage = stageOf(document.querySelector('.so-in')), d = await m.load({ user, mine: false });
  return stage.push((v) => { v.title('主頁'); v.draw(() => h('div', { style: { padding: '0 20px' } }, m.draw(d, { stage, user, mine: false }))); }) && d.cards.length;
}, a.me.id); assert.equal(text, 2); await wait(b.frame(P), '.pc-block .pc-art'); await sleep(900); assert.deepEqual(await b.audit(P), []); assert.ok((await b.frame(P).locator('.pc-block').boundingBox()).height <= 230); await b.shot('block'); await b.frame(P).locator('.pc-block').click(); await wait(b.frame(P), '.pc-see .pc-obi');
ok('主頁的名片：一疊，點了打開');
assert.deepEqual([a.errors, b.errors], [[], []]); console.log('聊天室裡的名片 e2e 全部通過'); await done();
