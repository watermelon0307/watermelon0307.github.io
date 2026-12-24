// AI 主持人（一）：海龜湯和禁語。兩個人各拿一支手機：一個主持、一個猜；湯底和題目從頭到尾沒有送到猜的人的裝置上。
import { account, befriend, sleep, done } from './kit.mjs';
import { F, top, text, panel, tap, check, until, sees, start, go, back, items, never, refused, guard, fine, clean, PAD } from './m10-lib.mjs';
const a = await account('一禾'), b = await account('阿哲'), room = await befriend(a, b); await Promise.all([start(a), start(b)]); guard('m10-host', a, b);
const say = async (x, words) => { await top(x).locator('#host-in').fill(words); await sleep(60); await tap(x, '送出'); }, games = (k) => items(a, room, 'host', 'game').then((l) => l.filter((g) => g.data.play === k));

// ---- 我來主持 ----
await Promise.all([go(a, room, 'host'), go(b, room, 'host')]); await sees(b, '節目單'); await tap(a, /^一\s*海龜湯/); await sees(a, '36 碗，都是新的', '湯單上有三十六碗'); await top(a).locator('.host-menu button').first().click(); await top(a).getByRole('radiogroup', { name: '誰來主持' }).waitFor(); await tap(a, /我來主持/, { role: 'radio' }); await tap(a, '開演');
await until('主持人看到湯底', async () => (await top(a).locator('.host-slip p').innerText()).length > 20 && !(await top(a).locator('.host-slip p').innerText()).includes('正在拿')); const g = (await games('soup'))[0], truth = (await top(a).locator('.host-slip p').innerText()).trim(), secret = [truth.slice(4, 14), truth.slice(-12, -2)];
await sees(b, g.title, '對方的節目單上自己出現這一局'); await tap(b, '繼續'); await sees(b, '第一題由你來問');
await say(b, '他們認識嗎'); await say(b, '這件事發生在白天嗎'); await sees(a, '他們認識嗎', '問題自己跑到主持人桌上'); await sees(a, '先看下一題（2）', '一次只看一題，後面還有一題');
await top(a).locator('#host-note').fill('見過一次面'); await Promise.all([tap(a, '部分是'), say(b, '跟錢有關係嗎')]); await sees(b, '（見過一次面）', '主持人補的那一句也看得到'); await tap(a, '不是'); await tap(a, '無關'); await until('三題都蓋好章', async () => (await top(b).locator('.host-stamp').allInnerTexts()).join() === '部分是,不是,無關');
await tap(a, '給一張線索'); await until('線索卡兩邊都有', async () => (await top(b).locator('.host-line.card').count()) === 1);
// 沒有送出去的字留著；斷線時送不出去，連上再送
await b.ctx.setOffline(true); await top(b).locator('#host-in').fill('是不是有兩個人'); await tap(b, '送出'); await sleep(600); check((await top(b).locator('#host-in').inputValue()) === '是不是有兩個人' || (await top(b).innerText()).includes('是不是有兩個人'), '斷線的時候，寫的字沒有不見'); await b.ctx.setOffline(false); let went = false; await until('連上以後自己送完，或可以再按一次', async () => (went = (await items(a, room, 'host', 'turn')).some((t) => t.body === '是不是有兩個人')) || (await top(b).locator('#host-in').inputValue() && await top(b).getByRole('button', { name: '送出' }).isEnabled()), 25000); if (!went) await tap(b, '送出'); await sees(a, '是不是有兩個人', '連上以後就送到了', 25000);
await tap(a, '是'); await never(b, secret, '湯底沒有送到猜的人的裝置上'); await refused(b.rpc('host_peek', { p_id: g.id }).then((r) => { if (!r?.truth) throw new Error('空的'); }), '直接跟伺服器要，也拿不到湯底'); await refused(b.rpc('mini_mark', { p_id: (await items(b, room, 'host', 'turn'))[0].id, p_kind: 'say', p_value: { v: 'y' } }), '不能自己幫自己蓋章');
await tap(b, '我知道答案了'); await say(b, '其實是同一個人'); await sees(a, '說出他的答案'); await tap(a, '猜到了'); await sees(b, '湯底在後面', '布幕合上，等自己拉開'); await tap(b, /拉開布幕/); await until('拉開就是湯底', async () => (await top(b).locator('.host-show .txt').innerText()).includes(secret[0])); await sees(b, '猜到的人'); await sees(a, '猜到的人', '主持人那邊不用再拉一次');
await tap(b, '做成節目單'); await until('節目單印好了', async () => (await panel(b).locator('img.host-poster').evaluate((i) => i.naturalWidth)) === 1080, 20000); await tap(b, '傳到聊天', { in: panel(b) }); await until('聊天裡有那張圖', async () => (await a.rpc('messages', { p_room: room })).messages.some((m) => m.kind === 'image'));

// ---- 禁語：輪流出題 ----
await back(a); await back(b); await sees(b, '演過的'); await tap(b, /^五\s*禁語/); await sees(b, '玩幾個詞'); await tap(b, '開演'); await until('出題的人看得到卡片', async () => (await top(b).locator('.host-card > ul > li:not(.ink)').count()) === 5); const word = (await top(b).locator('.host-card > b').innerText()).trim(), ban = await top(b).locator('.host-card li').allInnerTexts();
if ((await text(a)).includes('自己寫一碗')) await back(a); await tap(a, '繼續').catch(() => tap(a, /禁語/)); await until('猜的人只看到幾個字', async () => (await top(a).locator('.host-card.shut > b > i').count()) === [...word].length); await sees(a, '先說一句');
await say(b, '就是' + ban[0]); await until('說了禁語會被擋下來', async () => (await F(b).locator('.so-toast').innerText()).length > 4); check((await top(b).locator('#host-in').inputValue()).includes(ban[0]), '被擋下來的那句還在，可以改'); await say(b, '你一定看過，我上禮拜才跟你說過'); await sees(a, '有線索了'); await say(a, '大象'); await until('猜錯蓋不中', async () => (await top(b).locator('.host-stamp.miss').count()) === 1);
await never(a, [...ban, word].map((w) => '"' + w + '"'), '題目和禁語沒有送到猜的人的裝置上'); await say(a, word); await until('猜中就換人出題', async () => (await top(a).locator('.host-card > ul > li:not(.ink)').count()) === 5 && (await top(b).locator('.host-card.shut').count()) === 1); check((await top(a).locator('.host-ticks .hit').count()) === 1, '進度亮起一格');

// ---- 每個畫面在霧和夜、手機和平板都檢查過 ----
await clean(a, '禁語，出題的人', { sizes: PAD, shot: 'm10-taboo' }); await clean(b, '禁語，猜的人'); await back(b); await clean(b, '節目單', { sizes: PAD, shot: 'm10-home' }); await go(b, room, 'host', g.id); await clean(b, '演完的海龜湯', { sizes: PAD, shot: 'm10-end' });
fine(a, b); await done(); process.exit(0);
