// 群組走一遍（四個帳號）：小群不變樣 → 新增頻道 → 誰看得到 → 公告 → 入群須知 → 禁言 → 收回與置頂 → 工坊 → 備份 → 三人小群 → 斷線。
// 跑法跟其他 e2e 一樣（先開 tools/social-test/server.mjs）。
import assert from 'node:assert/strict';
import { account, befriend, open, sleep, done } from './kit.mjs';

const [a, b, c] = await Promise.all(['阿玄', '小滿', 'Kai'].map((n) => account(n))); const dm = await befriend(a, b); await befriend(a, c);
const room = (await a.rpc('group_create', { p_name: '週末小隊', p_ids: [b.me.id, c.me.id] })).room, say = (p, r, t) => p.rpc('send', { p_room: r, p_kind: 'text', p_body: t });
await say(b, room, '明天見'); const seed = { 'warmth.lang': 'zh-Hant' }; await open(a, { seed }); await open(b, { seed });
const link = async (p, r) => { await p.nav('Link.html#room=' + r); let f; for (let i = 0; i < 150 && !((f = p.frame('Link.html')) && await f.evaluate((r) => window.WarmthLinkExt?.S.chat?.id === r && window.WarmthLinkExt.ext.ready && !!WarmthLinkExt.S.chat.info, r).catch(() => false)); i++) { if (i === 12) await f?.evaluate((r) => WarmthLinkExt.openRoom(r), r).catch(() => {}); await sleep(200); } return f; };
const over = (f, sel, t) => f.locator('.lk-over ' + sel, t ? { hasText: t } : undefined).last(), head = (f) => f.locator('#lk-chead').innerText(), back = async (f) => { await over(f, '[aria-label=返回]').click(); await sleep(350); };

// 1 沒開過頻道的小群：頂列沒有頻道切換，輸入框照舊
let A = await link(a, room), B = await link(b, room);
assert.equal(await A.locator('.gc-open').count(), 0); assert.equal(await A.locator('.gc-gate').count(), 0);
// 2 群主新增一個只有管理員看得到的頻道、一個大家都能用的
const add = async (title, only) => {
  await A.locator('[data-a=info]').click(); await over(A, '.so-list, .gr-row', '').waitFor().catch(() => {}); await over(A, 'button', '頻道').click(); await over(A, '[aria-label=新增頻道], .so-empty button').click();
  await over(A, 'input').first().waitFor(); await A.locator('.lk-over .so-view').last().locator('input').first().fill(title);
  if (only) { await over(A, '.so-row', '查看').click(); await A.locator('.so-sheet .so-row', { hasText: '管理員' }).click(); await A.locator('.so-sheet .main').click(); await sleep(300); }
  await over(A, '.so-foot .main').click(); await sleep(700); await A.evaluate(() => WarmthLinkExt.over.close(true)); await sleep(200);
};
await add('日常'); await add('管理室', true);
const ch = (await a.rpc('group_get', { p_room: room })).chans, talk = ch.find((x) => x.name === '日常').id, staff = ch.find((x) => x.name === '管理室').id;
assert.deepEqual((await b.rpc('group_get', { p_room: room })).chans.map((x) => x.name), ['日常'], '一般成員看不到管理室');
await assert.rejects(b.rpc('messages', { p_room: staff })); await say(a, staff, '只有管理員的話');
await b.p.waitForFunction(() => true); await B.evaluate(() => WarmthLinkExt.refreshInfo()); await B.locator('.gc-open').click(); await B.waitForSelector('.gc-draw .gc-row'); assert.ok(!(await B.locator('.gc-draw').innerText()).includes('管理室'));
await B.locator('.gc-draw .gc-row', { hasText: '日常' }).click(); await B.waitForFunction((id) => WarmthLinkExt.S.chat?.id === id && WarmthLinkExt.S.chat.info, talk); assert.match(await head(B), /日常/);
// 3 公告：置頂的公告，成員頂端有一條，點開看過就收起來
await a.rpc('notice_save', { p_room: room, p_id: crypto.randomUUID(), p_item: { title: '週六兩點集合', body: '車站東三門', top: true } });
B = await link(b, room); await B.waitForSelector('.gc-news'); await B.locator('.gc-news button').first().click(); await over(B, '*', '車站東三門').waitFor(); await B.evaluate(() => WarmthLinkExt.over.close(true)); await B.evaluate(() => WarmthLinkExt.refreshInfo()); await sleep(300); assert.equal(await B.locator('.gc-news').count(), 0);
// 4 入群須知：之後才加入的人，同意前伺服器就擋，同意後能說話；原本的成員不受影響
await a.rpc('group_set', { p_room: room, p_patch: { rules: '尊重彼此。', rules_on: true } }); await say(b, room, '我本來就在'); const d = await account('知夏'); await befriend(a, d); await a.rpc('invite', { p_room: room, p_ids: [d.me.id] });
await assert.rejects(say(d, room, 'x')); await open(d, { seed }); const D = await link(d, room); await D.waitForSelector('#lksheet.on'); assert.match(await D.locator('#lksheet').innerText(), /尊重彼此/); assert.ok(await D.locator('.gc-gate').count());
await D.locator('#lksheet button', { hasText: /^同意$/ }).click(); await D.waitForFunction(() => !document.querySelector('.gc-gate')); await say(d, room, '同意了'); assert.deepEqual(d.errors, []); await d.ctx.close();
// 5 禁言與解除
await a.rpc('mute', { p_room: room, p_user: b.me.id, p_minutes: 60, p_why: '洗版' }); await assert.rejects(say(b, room, 'y')); await B.evaluate(() => WarmthLinkExt.refreshInfo()); await B.waitForSelector('.gc-gate'); assert.match(await B.locator('.gc-gate').innerText(), /禁言中/);
await a.rpc('mute', { p_room: room, p_user: b.me.id, p_minutes: 0 }); await say(b, room, '廣告連結');
// 6 收回別人的訊息：伺服器、畫面都看不到；一般成員沒有這個權力
const mid = (await a.rpc('messages', { p_room: room })).messages.find((m) => m.body === '廣告連結').id; await assert.rejects(c.rpc('wipe', { p_id: mid })); await a.rpc('wipe', { p_id: mid });
assert.ok(!JSON.stringify(await c.rpc('messages', { p_room: room })).includes('廣告連結'));
// 7 工坊：發布文字作品，另一個人按讚；不是作者、不是管理者不能改
await a.nav('Mini.html#room=' + room + '&app=works'); let M; for (let i = 0; i < 40 && !(M = a.frame('Mini.html')); i++) await sleep(200);
await M.locator('.so-foot .main').click(); await M.locator('.so-seg button', { hasText: '文字' }).click(); const view = () => M.locator('.so-view').last(); await view().locator('input').fill('雨停之後'); await view().locator('textarea').fill('傘還在月台。'); await view().locator('.so-foot .main').click(); await M.waitForSelector('.gw-card');
const work = (await b.rpc('mini', { p_room: room, p_app: 'works', p_since: 0 })).items[0]; assert.equal(work.title, '雨停之後'); await b.rpc('mini_mark', { p_id: work.id, p_kind: 'like', p_value: true }); await assert.rejects(b.rpc('mini_put', { p_room: room, p_app: 'works', p_kind: 'work', p_id: work.id, p_item: { title: '被改掉' }, p_ver: work.ver }));
//   已經有作品時，別人從頭打開這一頁：看得到、點得進去、留得了言
await b.nav('Mini.html#room=' + room + '&app=works'); let N; for (let i = 0; i < 40 && !(N = b.frame('Mini.html')); i++) await sleep(200);
await N.locator('.gw-card', { hasText: '雨停之後' }).click(); const page = () => N.locator('.so-view').last(); await page().getByText('傘還在月台。').waitFor(); await page().locator('.gw-say input').fill('我記得那把傘'); await page().locator('.gw-say .go').click(); await page().locator('.gw-re').waitFor(); await M.locator('.gw-card').click(); await M.getByText('我記得那把傘').waitFor();
// 8 備份：只有自己看得到的，沒有撤回的；別人的帳號編號不會寫進去
const pack = (p, page) => p.frame(page).evaluate(async (room) => { const m = await import('/os/social/group-backup.mjs'), g = await (await import('/os/social/group-kit.mjs')).group(room), o = { days: 0, talk: true, news: true, mini: true, pics: false }; const r = await m.build(g, o, () => {}, () => false); let off = ''; try { await m.build(g, o, () => {}, () => true); } catch (e) { off = e.message; } return { t: await r.blob.text(), off }; }, room);
const pb = await pack(b, 'Link.html'), pa = await pack(a, 'Mini.html'); assert.ok(pa.t.includes('只有管理員的話') && pa.t.includes('傘還在月台') && pa.t.includes('車站東三門')); assert.ok(!pb.t.includes('管理室') && !pb.t.includes('只有管理員的話') && !pb.t.includes('廣告連結') && !pb.t.includes(a.me.id)); assert.equal(pb.off, '已取消');
// 9 三人小群：另外一個房間；兩個人都同意之前 AI 讀不到
await a.api('/api/characters', { name: '林知遙', data: { age: 24, persona: '說話很直接。' } }); A = await link(a, dm); await A.evaluate(() => WarmthLinkExt.call('trio')); await over(A, '.gt-grid button').waitFor(); assert.match(await over(A, '.gt-names').innerText(), /林知遙/);
await over(A, '.so-foot .main').click(); await A.waitForFunction((dm) => WarmthLinkExt.S.chat?.id && WarmthLinkExt.S.chat.id !== dm && WarmthLinkExt.S.chat.info?.trio, dm); const trio = await A.evaluate(() => WarmthLinkExt.S.chat.id);
const agree = async (p) => { const s = await p.rpc('ai', { p_room: trio }); return p.rpc('ai', { p_room: trio, p_consent: true, p_expected: s.epoch }); }; assert.equal((await agree(a)).enabled, false, '只有一個人同意不算'); await say(b, dm, '這是私聊'); assert.equal((await agree(b)).enabled, true);
assert.ok(!JSON.stringify(await a.rpc('ai', { p_room: trio })).includes('這是私聊'));
// 群資料裡就有書籤目錄、訊息串（跟私聊的聊天資訊同一組）；看完返回還在群資料
const kept = (await a.rpc('messages', { p_room: room })).messages.find((m) => m.body === '我本來就在').id, topic = crypto.randomUUID(); await a.rpc('topic', { p_id: topic, p_name: '集合時間' }); await a.rpc('bookmark', { p_msg: kept, p_topic: topic });
A = await link(a, room); await A.waitForFunction(() => WarmthLinkExt.S.chat.mine?.books.size === 1); await A.evaluate(() => WarmthLinkExt.call('info')); await over(A, '.so-row', '書籤目錄').click(); await over(A, '*', '集合時間').waitFor(); await over(A, '*', '我本來就在').waitFor(); await back(A);
await over(A, '.so-row', '訊息串').click(); await over(A, '*', '還沒有訊息串').waitFor(); await back(A); await over(A, 'h2', '週末小隊').waitFor(); await over(A, '.so-row', '聊天設定').click(); await A.waitForSelector('#lkmain [data-a=scope]'); assert.equal(await A.locator('#lkmain [data-a=bookmarks]').count(), 0, '聊天設定裡不再重複一次');
// 看過「群聊」列表再打開群資料、再回列表：兩頁留在這台的東西各放各的（曾經共用一格，看過列表之後群資料就打不開）
const soc = async (hash, sel, t) => { await a.nav('Social.html' + hash); let f; for (let i = 0; i < 60 && !(f = a.frame('Social.html')); i++) await sleep(150); await f.locator('.so-view').last().locator(sel, { hasText: t }).first().waitFor(); return f; };
await soc('#groups', '.so-row', /週末小隊[^]*4 位成員/); let sp = await soc('#group=' + room, '.gr-facts', '4 位成員'); await sp.locator('.gr-man', { hasText: '小滿' }).waitFor(); await soc('#groups', '.so-row', /週末小隊[^]*4 位成員/); sp = await soc('#group=' + room, '.gr-facts', '4 位成員'); assert.equal(await sp.getByText('這一頁還沒載入').count(), 0);
// 10 斷線：群資料頁還在，說得出原因
A = await link(a, room); await A.evaluate(() => WarmthLinkExt.call('info')); await over(A, '*', '週末小隊').waitFor(); await A.evaluate(() => WarmthLinkExt.over.close(true)); await a.ctx.setOffline(true); await A.evaluate(() => WarmthLinkExt.call('info')); await over(A, '*', '週末小隊').waitFor(); await a.ctx.setOffline(false);
// 11 移出之後什麼都看不到
await a.rpc('remove', { p_room: room, p_user: c.me.id }); for (const r of [room, talk]) await assert.rejects(c.rpc('messages', { p_room: r }));
assert.deepEqual(a.errors, []); assert.deepEqual(b.errors, []); await done(); console.log('群組 ok');
