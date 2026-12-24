// 旅行手帳：想去的地方投票、一起打包、分帳。金額自己再算一次來對，匯出的表格和圖片真的打得開。
import { account, befriend, sleep, done } from './kit.mjs';
import { writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { until, check, audits, top, panel, dayKey, saved, start, guard, visit } from './m7-lib.mjs';
process.env.LC_ALL = 'C.UTF-8';   // 沒有設定語系的機器上，瀏覽器會把中文檔名換成 download
const a = await account('小滿'), b = await account('蘇柚'), room = await befriend(a, b); await start(a); await start(b, { width: 820, height: 1180 }); guard('m7-bag', a, b);
const rows = async (kind) => (await a.rpc('mini', { p_room: room, p_app: 'travel' })).items.filter((x) => x.kind === kind && !x.gone), put = (x, kind, item) => x.rpc('mini_put', { p_room: room, p_app: 'travel', p_kind: kind, p_id: randomUUID(), p_item: item, p_ver: null }).then((r) => r.item);
const tab = async (f, name) => { await top(f).locator('.trip-tabs').getByRole('tab', { name }).click(); await sleep(350); };
const trip = await put(a, 'trip', { title: '京都看櫻花', data: { dest: '京都', from: await dayKey(a, 9), to: await dayKey(a, 12), art: 'temple', hue: 'dusk', cur: 'TWD' } }); await put(b, 'stop', { title: '清水寺', parent: trip.id, data: { d: 2, at: '09:30', kind: 'see' } });
const go = (x) => visit(x, 'Mini.html#room=' + room + '&app=travel&item=' + trip.id, '.trip-tabs'); const A = await go(a), B = await go(b);

// ---- 想去 ----
await tab(A, '想去'); await tab(B, '想去'); await until(A, '還沒有想去的', () => !!document.querySelector('.trip-notags')); await audits(a, '還沒有想去的'); await B.getByLabel('想去哪裡').fill('伏見稻荷大社'); await B.getByLabel('想去哪裡').press('Enter'); await B.getByLabel('想去哪裡').fill('%arabica 咖啡'); await B.getByLabel('想去哪裡').press('Enter');
await until(A, '對方想去的掛上來', () => document.querySelectorAll('.trip-tag[role=listitem]').length === 2); await A.getByRole('button', { name: '我也想去：伏見稻荷大社' }).click(); await until(B, '大家都想去', () => document.querySelector('.trip-tag.both')?.textContent.includes('排進行程')); await sleep(300); await a.shot('m7-ideas'); await audits(a, '想去'); await audits(b, '寬畫面的想去');
await B.locator('.trip-tag.both .go').click(); await sleep(350); await audits(b, '寬畫面，放在哪一天', ['mist']); await panel(B).getByText('1 站', { exact: true }).click(); await until(A, '排進去就從吊牌拿下來', () => document.querySelectorAll('.trip-tag[role=listitem]').length === 1); check((await rows('stop')).find((x) => x.title === '伏見稻荷大社').data.d === 2, '排進選的那一天');

// ---- 打包 ----
await tab(A, '打包'); await tab(B, '打包'); await audits(a, '空的箱子'); await A.getByRole('button', { name: '從範本裝' }).click(); await sleep(400); await a.shot('m7-pack-template'); await audits(a, '範本'); await panel(A).getByRole('button', { name: /^裝進 \d+ 樣/ }).click();
await until(B, '範本裝的，對方那邊也有', () => document.querySelectorAll('.trip-thing').length > 15, null, 15000); const packs = await rows('pack'); check(new Set(packs.map((x) => x.title)).size === packs.length, '範本裝了 ' + packs.length + ' 樣，沒有重複');
await A.getByRole('checkbox', { name: '身分證，裝好了' }).click(); await A.getByRole('tab', { name: '一起用的' }).click(); await sleep(300);
await A.locator('.trip-thing', { hasText: '延長線' }).getByRole('button', { name: '誰帶' }).click(); await A.getByRole('menuitem', { name: '蘇柚帶' }).click(); await until(B, '分給對方的，在對方的箱子裡', () => [...document.querySelectorAll('.trip-half')][0].textContent.includes('延長線')); await sleep(300); await a.shot('m7-pack'); await b.shot('m7-pack-wide'); await audits(a, '打包'); await audits(b, '寬畫面的打包');
check((await B.locator('.trip-rest').textContent()).includes('1 /'), '看得到對方裝到哪了');

// ---- 花費：金額自己算一次來對 ----
await tab(A, '花費'); await tab(B, '花費'); await audits(a, '還沒有花費'); await A.getByRole('button', { name: '記一筆' }).click(); await panel(A).getByLabel('幣別').selectOption('JPY'); await panel(A).getByLabel('多少錢').fill('13201'); await panel(A).getByLabel('匯率').fill('0.2135'); await panel(A).getByLabel('買了什麼').fill('奧丹湯豆腐'); await sleep(300); await a.shot('m7-cost-new'); await audits(a, '記一筆'); await panel(A).getByRole('button', { name: '儲存' }).click();
await until(B, '花費自己出現', () => document.querySelector('.trip-bill .it')?.textContent.includes('奧丹湯豆腐')); await B.getByRole('button', { name: '記一筆' }).click(); await panel(B).getByLabel('幣別').selectOption('TWD'); await panel(B).getByLabel('多少錢').fill('1000'); await panel(B).getByLabel('買了什麼').fill('計程車'); await panel(B).getByText('照份數', { exact: true }).click(); await panel(B).getByRole('group', { name: '小滿幾份' }).getByRole('button', { name: '增加' }).click(); await sleep(250); await audits(b, '寬畫面，照份數分'); await panel(B).getByRole('button', { name: '儲存' }).click();
await until(A, '兩筆都在', () => document.querySelectorAll('.trip-bill .it').length === 2); const cost = await rows('cost'), taxi = cost.find((x) => x.title === '計程車'), dinner = cost.find((x) => x.title === '奧丹湯豆腐'), P = a.me.id, Q = b.me.id;
const yen = Math.round(13201 * 0.2135);   // 湯豆腐小滿付，一人一半；計程車蘇柚付，小滿兩份、蘇柚一份。分不盡的那一元給誰都行，所以容許差一
check(dinner.data.amt === 13201 && taxi.data.sh[P] === 2 && (taxi.data.sh[Q] ?? 1) === 1, '原幣和份數照實存', [dinner.data, taxi.data]); const owe = yen / 2 - 2000 / 3, text = await A.locator('.trip-owe b').textContent(), got = +text.replace(/\D/g, ''); check(Math.abs(got - Math.abs(owe)) <= 1, '誰該給誰 ' + text + ' 元，自己算是 ' + Math.abs(owe).toFixed(1), { yen });
check((await A.locator('.trip-total strong').textContent()).replace(/\D/g, '') === String(yen + 1000), '一共花了 ' + (yen + 1000) + ' 元'); await sleep(300); await a.shot('m7-cost'); await audits(a, '花費'); await b.shot('m7-cost-wide');
const csv = await saved(a, async () => { await A.getByRole('button', { name: '匯出' }).click(); await A.getByRole('menuitem', { name: '存成表格' }).click(); }); check(csv.name.endsWith('.csv') && csv.data.toString().includes('"13201","JPY","' + yen + '"'), '匯出的表格有原幣和換算', csv.name + csv.data.toString().slice(0, 300));
const png = await saved(a, async () => { await A.getByRole('button', { name: '匯出' }).click(); await A.getByRole('menuitem', { name: '存成圖片' }).click(); }); check(png.data.length > 20000 && png.data.toString('latin1', 1, 4) === 'PNG', '收據存成圖片，' + Math.round(png.data.length / 1024) + ' KB'); writeFileSync((process.env.SHOTS || '/tmp') + '/m7-out-bill.png', png.data);
await A.getByRole('button', { name: '給了', exact: true }).click(); await until(B, '對方那邊也結清了', () => document.querySelector('.trip-settle .clear')?.textContent === '都結清了。'); await B.locator('.trip-paid summary').click(); const ok = B.getByRole('button', { name: '收到了' }), ok2 = A.getByRole('button', { name: '收到了' }); if (await ok.count()) await ok.click(); else { await A.locator('.trip-paid summary').click(); await ok2.click(); }
await until(B, '收的人按了收到了', () => document.querySelector('.trip-given')?.textContent.includes('收到了，')); await sleep(300); await audits(b, '寬畫面的花費');

for (const x of [a, b]) check(!x.errors.length, x.nick + '那邊沒有程式錯誤', x.errors.join('；')); await done(); process.exit(0);
