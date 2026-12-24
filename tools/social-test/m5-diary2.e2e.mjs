// 交換日記（同一天各寫、一群人輪流）：沒寫的人看不到別人寫了什麼；人離開之後，本子跳過他。
import { account, befriend, sleep, done } from './kit.mjs';
import { open, put, mark, until, check, refused, audits, go, panel, press, guard } from './m5-seed.mjs';
const a = await account('予安'), b = await account('小藍'), c = await account('阿哲'), room = await befriend(a, b); await befriend(a, c); await open(a); await open(b); guard('m5-diary2', a, b);
const items = async (who, kind, r = room) => (await who.rpc('mini', { p_room: r, p_app: 'diary' })).items.filter((x) => x.kind === kind && !x.gone);
const seen = (f, what, t) => until(f, what, (t) => [...document.querySelectorAll('.dia-spread')].some((x) => x.textContent.includes(t)), t);

// ---- 同一天各寫 ----
let A = await go(a, room, 'diary'); await press(A, '開一本'); await A.getByLabel('這一本叫什麼').fill('每天三行'); await A.getByRole('radio', { name: /同一天各寫/ }).click(); await sleep(250); await audits(a, '選寫法', ['mist']); await press(A, '開始寫'); await press(A, '寫這一頁'); await A.getByRole('textbox', { name: '日記', exact: true }).fill('早上的公車只有我一個人。\n這一行是祕密。'); await press(A, '寫好了'); await until(A, '先封起來', () => document.querySelector('.so-toast')?.textContent.includes('先封起來'));
const book = (await items(a, 'book'))[0], shut = (await items(b, 'entry'))[0]; check(shut.sealed === 'both' && !shut.body && !JSON.stringify(shut).includes('祕密'), '還沒寫的人，連伺服器給的資料裡都沒有內容', shut); check(!JSON.stringify(await b.rpc('mini_get', { p_ids: [shut.id] })).includes('祕密'), '指名去拿也拿不到'); await refused(mark(b, shut.id, 'seen', 'good'), 'LINK_', '還封著的不能蓋章');
let B = await go(b, room, 'diary'); await until(B, '書架上說予安寫好了', () => document.querySelector('.dia-one')?.textContent.includes('予安寫好了')); await B.locator('.dia-one .dia-book').click(); await until(B, '那一頁用紙條封著', () => !!document.querySelector('.dia-sheet.shut .band')); await sleep(500); await b.shot('m5-shut'); await audits(b, '還封著的一頁');
await press(B, '寫今天的'); await B.getByRole('textbox', { name: '日記', exact: true }).fill('開了三個會。\n很想睡。'); await press(B, '寫好了'); await seen(B, '寫完，兩頁一起打開', '這一行是祕密'); await until(A, '對方那邊也自己打開', () => / 2$/.test([...document.querySelectorAll('.dia-nav b')].at(-1)?.textContent || '')); await A.getByRole('button', { name: '下一頁', exact: true }).last().click(); await seen(A, '翻過去就看得到', '很想睡');
await B.locator('.dia-text p', { hasText: '祕密' }).click(); await B.locator('#so-ask').fill('什麼祕密'); await press(panel(B), '寫上去'); await sleep(900); const mine = (await items(a, 'entry')).find((x) => x.author === b.me.id); check(mine.data.notes?.[0]?.text === '什麼祕密' && mine.data.notes[0].to === shut.id, '旁邊的字存在自己那一頁', mine.data);
await refused(put(b, room, 'diary', 'entry', { parent: book.id, slot: mine.slot, body: '同一天第二頁', data: {} }), 'LINK_', '同一天只能寫一頁'); await refused(put(b, room, 'diary', 'entry', { parent: book.id, slot: '2099-01-01', body: '寫未來', data: {} }), 'LINK_', '還沒到的日子不能寫');
// 兩個人同一秒寫同一天：兩頁都在，也都打開
const day = new Intl.DateTimeFormat('en-CA').format(new Date(Date.now() - 2 * 864e5)); await Promise.all([a, b].map((x) => put(x, room, 'diary', 'entry', { parent: book.id, slot: day, body: x.nick + '補寫的', data: {} }))); const two = (await items(b, 'entry')).filter((x) => x.slot === day); check(two.length === 2 && two.every((x) => !x.sealed && x.body), '同時寫，兩頁都打開', two.map((x) => [x.sealed, x.body]));
await refused(put(b, room, 'diary', 'entry', { parent: book.id, body: '改別人的' }, shut.id, 1), 'LINK_', '不能改別人寫的'); await refused(b.rpc('mini_drop', { p_id: shut.id }), 'LINK_', '也不能撕別人的');

// ---- 一群人輪流 ----
const g = (await a.rpc('group_create', { p_name: '四個人的本子', p_ids: [b.me.id, c.me.id] })).room, gb = await put(a, g, 'diary', 'book', { title: '輪流寫', data: { mode: 'turn', order: [a.me.id, b.me.id, c.me.id], cover: 'kraft', paper: 'line' } });
await put(a, g, 'diary', 'entry', { parent: gb.id, body: '第一頁', data: {} }); await refused(put(c, g, 'diary', 'entry', { parent: gb.id, body: '插隊', data: {} }), 'LINK_TOO_LATE', '還沒輪到的人不能插隊'); await put(b, g, 'diary', 'entry', { parent: gb.id, body: '第二頁', data: {} });
A = await go(a, g, 'diary'); await until(A, '有還沒看的一頁，先說誰寫好了', () => document.querySelector('.dia-one')?.textContent.includes('小藍寫好了')); await A.locator('.dia-one .dia-book').click(); await seen(A, '翻開就是還沒看的那一頁', '第二頁'); await sleep(900); A = await go(a, g, 'diary'); await until(A, '本子在阿哲那裡', () => document.querySelector('.dia-one')?.textContent.includes('在阿哲那裡')); await audits(a, '群組的書架', ['mist']);
await a.rpc('kick', { p_room: g, p_user: c.me.id }); await refused(c.rpc('mini', { p_room: g, p_app: 'diary' }), 'LINK_', '離開的人看不到本子'); await refused(put(c, g, 'diary', 'entry', { parent: gb.id, body: '走了還寫', data: {} }), 'LINK_', '離開的人不能寫');
A = await go(a, g, 'diary'); await until(A, '跳過離開的人，輪到我', () => document.querySelector('.dia-one')?.textContent.includes('輪到你寫') || document.querySelector('.dia-one')?.textContent.includes('小藍寫好了')); await put(a, g, 'diary', 'entry', { parent: gb.id, body: '第三頁', data: {} }); check((await items(b, 'entry', g)).length === 3, '伺服器也照新的順序算');

for (const q of [a, b]) check(!q.errors.length, q.nick + '那邊沒有程式錯誤', q.errors.join('；')); await done(); process.exit(0);
