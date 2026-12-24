// 寫動態這一邊：沒寫完的字和照片會留著，整支手機重開還在；清空可以復原；投票；只給一張標籤看；語音。每一樣都到對方的手機上看結果。
import assert from 'node:assert/strict';
import { account, befriend, sleep, done } from './kit.mjs';
import { F, V, at, on, ok, until, line, toast, say, back, start, page, friends, reload, pen, send, entry, face, photos, inks, album, refuse, clean } from './moments-lib.mjs';

const a = await account('藍瀨', face('aobuta-mai.jpg')), b = await account('Haru', face('aobuta-sakuta.jpg')), c = await account('小滿'); await befriend(a, b); await befriend(a, c);
for (const [x, to] of [[a, [b, c]], [b, [a]], [c, [a]]]) await x.rpc('moment_doors', { p_open: to.map((z) => z.me.id) }); await a.rpc('tag_save', { p_name: '讀書會', p_color: 2, p_members: [b.me.id] });
const ink = V + '.mo-ink textarea', wrote = () => at(a, '.mo-ink textarea').inputValue(), shots = V + '.mo-shots [data-k] img';

// ---------- 草稿 ----------
await start(a); await page(a); await friends(a); await at(a, '.mo-none button', '寫第一則').click(); await F(a).fill(ink, '寫到一半的一句話，晚點再補。'); await album(a, await photos(a, [['綠', 900, 1200], ['紅', 1200, 900]])); await back(a); await toast(a, '存成草稿了');
await reload(a); await page(a); await say(a, '.mo-none', '今天還是空白的'); await at(a, '.mo-none button').click(); await until(async () => (await wrote()) === '寫到一半的一句話，晚點再補。', '字還在'); await until(async () => (await inks(a, shots)).join('') === '綠紅', '照片還在'); ok('寫到一半離開，整支手機重開，字和照片都還在');
await at(a, '.so-bar button', '清空').click(); await toast(a, '清空了'); assert.equal(await wrote(), ''); assert.equal(await at(a, '.mo-shots').count(), 0); await on(a, '.so-toast button', '復原').click(); await until(async () => (await wrote()) && (await inks(a, shots)).join('') === '綠紅', '復原'); await send(a); await toast(a, '發布了');
await pen(a); assert.equal(await wrote(), ''); assert.equal(await at(a, '.mo-shots').count(), 0); ok('清空可以復原；發出去以後再寫是空白的');

// ---------- 投票 ----------
await at(a, '.mo-tabs button', '投票').click(); await F(a).fill(ink, '週末去哪裡走走'); const pick = (n) => at(a, '.mo-poll .o').nth(n).locator('input');
await pick(0).fill('海邊'); await pick(0).press('Enter'); await a.p.keyboard.type('山上'); await a.p.keyboard.press('Enter'); await until(async () => (await at(a, '.mo-poll .o input').count()) === 3, '按 Enter 就多一個選項'); await a.p.keyboard.type('在家看書'); assert.equal(await pick(2).inputValue(), '在家看書'); await clean(a, '寫投票', { wide: false }); await send(a); await toast(a, '發布了');
await start(b); await page(b); await friends(b); const q = entry(b, '週末去哪裡走走'); await q.waitFor(); assert.deepEqual(await q.locator('.mo-poll .x').allInnerTexts(), ['海邊', '山上', '在家看書']); assert.equal(await q.locator('.o b').count(), 0); await q.locator('.o', { hasText: '山上' }).click();
await until(async () => (await q.locator('.o b').allInnerTexts()).join() === '0,1,0', '投了才看得到票數'); await until(async () => /1 人投票/.test(await line(entry(a, '週末去哪裡走走'))), '作者那邊的數字跟著變', 25000); ok('投票：Enter 往下加選項；投了才看得到結果，作者那邊馬上變');

// ---------- 只給一張標籤看 ----------
await pen(a); await F(a).fill(ink, '這週讀到第三章，先不要劇透。'); await at(a, '.mo-aud').click(); await on(a, '.so-sheet .so-row', '部分好友看得到').click(); await on(a, '.so-sheet .so-chip', '讀書會').click(); await on(a, '.so-sf button', '完成').click();
await until(async () => (await line(at(a, '.mo-aud'))) === '給 1 個標籤|1 位好友看得到', '一位看得到'); await send(a); await toast(a, '發布了'); await until(async () => /給 1 個標籤/.test(await line(entry(a, '先不要劇透'))), '自己的那一則寫著給誰看');
await until(async () => /1 則新動態/.test(await on(b, '.mo-new').innerText()), '對方先看到有新的', 25000); await on(b, '.mo-new').click(); await entry(b, '先不要劇透').waitFor();
const id = (await a.rpc('moments')).posts[0].id; await start(c); await page(c); await friends(c); await entry(c, '週末去哪裡走走').waitFor(); assert.equal(await at(c, '.mo-e', '先不要劇透').count(), 0); assert.equal((await c.rpc('moments')).posts.length, 2); await refuse(c.rpc('moment', { p_id: id }), /LINK_NOT_FOUND/); await page(c, '#m=' + id); await say(c, '.so-empty', '看不到這則動態'); ok('標籤裡的那位看得到；另一位動態裡沒有，拿到連結也看不到');

// ---------- 語音 ----------
await pen(a); await at(a, '.mo-tools button', '語音').click(); await on(a, '.so-sheet h2', '錄一段語音').waitFor(); await sleep(3000); await on(a, '.so-sf button', '停止').click(); await on(a, '.so-sf button', '使用').click(); await at(a, '.mo-got.voice').waitFor(); assert.equal(await at(a, '.mo-tools button', '相簿').isDisabled(), true); await send(a); await toast(a, '發布了');
await until(async () => /1 則新動態/.test(await on(b, '.mo-new').innerText()), '對方看到有新的', 25000); await on(b, '.mo-new').click(); const v = at(b, '.mo-voice').first(); await v.waitFor(); await v.locator('button').first().click(); await until(() => v.locator('button').first().getAttribute('aria-label').then((t) => /暫停/.test(t || '')), '開始播'); ok('錄一段語音發出去，對方按了才播');

for (const x of [a, b, c]) assert.deepEqual(x.errors, [], x.nick + ' 的頁面有錯誤'); await done(); process.exit(0);
