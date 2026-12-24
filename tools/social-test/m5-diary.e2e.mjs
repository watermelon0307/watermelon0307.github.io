// 交換日記（輪流寫）：開一本、寫、交過去；對方那邊自己更新，在旁邊寫字、蓋章；斷線和重新整理都不會不見；印成 PDF。
import { account, befriend, sleep, done } from './kit.mjs';
import { open, scenes, put, until, check, refused, audits, go, top, panel, press, menu, back, file, choose, saved, guard } from './m5-seed.mjs';
const a = await account('予安'), b = await account('小藍'), room = await befriend(a, b); await open(a); await open(b, { width: 820, height: 1180 }); guard('m5-diary', a, b);
const items = async (kind, who = a) => (await who.rpc('mini', { p_room: room, p_app: 'diary' })).items.filter((x) => x.kind === kind && !x.gone);
const seen = (f, what, t) => until(f, what, (t) => [...document.querySelectorAll('.dia-spread')].some((x) => x.textContent.includes(t)), t);
/** 翻到某一頁 */
const flip = async (f, name, n = 1) => { for (let i = 0; i < n; i++) { await f.getByRole('button', { name, exact: true }).last().click(); await sleep(520); } };

/** 貼紙的中心在照片的哪裡（照片的寬高當 1）：寫的時候、對方看的時候、多了一句旁邊的字之後，都要一樣 */
const spot = (f) => f.evaluate(() => { const v = [...document.querySelectorAll('.so-view')].at(-1), s = v.querySelector('.dia-stick svg').getBoundingClientRect(), p = v.querySelector('.ph').getBoundingClientRect(); return [(s.x + s.width / 2 - p.x) / p.width, (s.y + s.height / 2 - p.y) / p.height].map((n) => Math.round(n * 1000) / 1000); }), near = (x, y) => x.every((n, i) => Math.abs(n - y[i]) < .012);

// ---- 開一本 ----
let A = await go(a, room, 'diary'), B = await go(b, room, 'diary'); await A.waitForSelector('.dia-none'); await B.waitForSelector('.dia-none'); await audits(a, '空的書架'); await audits(b, '平板，空的書架');
await press(A, '開一本'); await A.getByLabel('這一本叫什麼').fill('我們的四季'); await A.getByRole('radio', { name: '青海波' }).click(); await A.getByRole('radio', { name: '方格', exact: true }).click(); await audits(a, '挑封面和內頁'); await press(A, '開始寫');
await until(A, '翻開新的這一本，輪到我', () => document.querySelector('.dia-open')?.textContent.includes('輪到你了')); await audits(a, '空白的一頁');
await until(B, '對方的書架上自己出現', () => document.querySelector('.dia-one')?.textContent.includes('在予安那裡')); await sleep(300); await b.shot('m5-shelf'); await audits(b, '平板，書架');
const book = (await items('book'))[0]; check(book.title === '我們的四季' && book.data.mode === 'turn' && book.data.cover === 'wave' && book.data.paper === 'grid', '封面、內頁、寫法都記得', book.data);

// ---- 寫一頁、交過去 ----
await press(A, '寫這一頁'); await A.getByRole('textbox', { name: '日記', exact: true }).fill('今天開始寫這一本。\n\n你說紙上的字比較不會被已讀不回，所以我們就買了這本。'); await press(A, '天氣'); await A.getByRole('menuitem', { name: '晴' }).click(); await press(A, '換一種字'); await panel(A).getByRole('button', { name: '楷體' }).click(); await sleep(350);
const [cafe] = await scenes(a.p, ['cafe']); await choose(a, () => press(A, '貼照片'), [file(cafe)]); await until(A, '照片貼上去了', () => !!document.querySelector('.dia-write .dia-prints img')); await press(A, '貼貼紙'); await sleep(350); await audits(a, '挑貼紙', ['mist']); await panel(A).getByRole('button', { name: '魚' }).click(); await sleep(400);
// 貼紙拖得動
const fish = A.getByRole('button', { name: '貼紙：魚' }), p0 = await fish.boundingBox(); await a.p.mouse.move(p0.x + 30, p0.y + 30); await a.p.mouse.down(); await a.p.mouse.move(p0.x - 40, p0.y + 70, { steps: 6 }); await a.p.mouse.up(); await sleep(250); const p1 = await fish.boundingBox(); check(Math.abs(p1.x - p0.x + 70) < 8 && Math.abs(p1.y - p0.y - 40) < 8, '貼紙拖到哪就貼在哪', [p0, p1]); await sleep(450); await a.shot('m5-write'); await audits(a, '寫一頁'); const stuck = await spot(A);
await press(A, '交給小藍'); await until(A, '說了交給誰', () => document.querySelector('.so-toast')?.textContent.includes('交給小藍了')); const e1 = (await items('entry'))[0]; check(e1.data.photos.length === 1 && e1.data.stick[0].k === 'fish' && e1.data.stick[0].p === 1 && e1.data.face === 'kai' && e1.data.sky === 'sun' && e1.pos === 1, '一頁裡的東西都在', e1.data);
await until(B, '對方那邊自己變成「予安寫好了」', () => document.querySelector('.dia-one')?.textContent.includes('予安寫好了')); await refused(put(a, room, 'diary', 'entry', { parent: book.id, body: '再寫一頁', data: {} }), 'LINK_TOO_LATE', '交過去之後，還沒輪到我不能再寫');

// ---- 看、在旁邊寫字、蓋章 ----
await B.locator('.dia-one .dia-book').click(); await seen(B, '翻開就是還沒看的那一頁', '已讀不回'); await sleep(700); await b.shot('m5-read'); const there = await spot(B); check(near(stuck, there), '貼紙在對方那邊也貼在照片的同一個角落', [stuck, there]); await audits(b, '平板，攤開兩頁');
await B.locator('.dia-text p', { hasText: '已讀不回' }).click(); await B.locator('#so-ask').fill('我才沒有已讀不回'); await press(panel(B), '寫上去'); await seen(A, '旁邊的字，對方那邊自己出現', '我才沒有已讀不回'); await sleep(300); const moved = await spot(A); check(near(stuck, moved), '多了一行字，貼紙還是跟著照片', [stuck, moved]);
await press(B, '看完蓋章'); await sleep(400); await audits(b, '平板，挑印章', ['mist']); await panel(B).getByRole('button', { name: '真好' }).click(); await until(A, '蓋的章也自己出現', () => !!document.querySelector('.dia-end .got')); await sleep(400); await audits(a, '看自己的那一頁');

// ---- 斷線、重新整理 ----
if (!await B.getByRole('button', { name: '寫這一頁' }).last().isVisible().catch(() => false)) await flip(B, '下一頁'); await press(B, '寫這一頁'); await B.getByRole('textbox', { name: '日記', exact: true }).fill('補一下上週沒寫完的。\n雨傘還在我這裡。'); await sleep(1100); B = await go(b, room, 'diary', book.id); await until(B, '重新打開，還記得有寫到一半的', () => /接著寫/.test(document.querySelector('.dia-open')?.textContent || ''), null, 12000).catch(async () => { await flip(B, '下一頁'); await until(B, '翻到最後，還記得有寫到一半的', () => /接著寫/.test(document.querySelector('.dia-open')?.textContent || '')); });
await press(B, '接著寫'); await until(B, '寫到一半的字都還在', () => document.querySelector('.dia-in textarea')?.value.includes('雨傘還在我這裡')); await b.ctx.setOffline(true); await press(B, '交給予安'); await until(B, '斷線的時候會說，字還在', () => document.querySelector('.so-toast.on') && document.querySelector('.dia-in textarea')?.value.includes('雨傘'), null, 15000); await b.ctx.setOffline(false); await sleep(500); await press(B, '交給予安'); await until(A, '連上之後送出去，對方那邊自己多一頁', () => /1 \/ 2/.test([...document.querySelectorAll('.dia-nav b')].at(-1)?.textContent || ''), null, 15000); await flip(A, '下一頁'); await seen(A, '翻過去就看得到', '雨傘還在我這裡');
check((await items('entry')).length === 2, '沒有寫成兩頁');

// ---- 兩個人搶著寫：只有輪到的那個人算數 ----
const both = await Promise.allSettled([put(b, room, 'diary', 'entry', { parent: book.id, body: '我先', data: {} }), put(a, room, 'diary', 'entry', { parent: book.id, body: '輪到我了', data: { day: '2026-12-22' } })]); check(both[1].status === 'fulfilled', '輪到的人寫得進去', both.map((x) => x.reason?.message || x.status)); const now = await items('entry'); check(new Set(now.map((x) => x.pos)).size === now.length, '頁碼不會重複', now.map((x) => x.pos));
const id = crypto.randomUUID(), who = both[0].status === 'fulfilled' ? a : b; await put(who, room, 'diary', 'entry', { parent: book.id, body: '同一頁送兩次', data: {} }, id); await put(who, room, 'diary', 'entry', { parent: book.id, body: '同一頁送兩次', data: {} }, id).catch(() => {}); check((await items('entry')).filter((x) => x.id === id).length === 1, '同一頁重送不會變兩頁'); await refused(put(who === a ? b : a, room, 'diary', 'entry', { parent: book.id, body: '字'.repeat(12001), data: {} }), 'LINK_TOO_BIG', '一萬兩千字以上不收');

// ---- 月曆、存出去、收起來 ----
A = await go(a, room, 'diary', book.id); await until(A, '翻開了', () => !!document.querySelector('.dia-spread')); await A.getByRole('button', { name: '看哪幾天有寫' }).click(); await sleep(500); check(await A.locator('.dia-cal .got').count() >= 1, '月曆上看得到哪幾天寫了'); await audits(a, '月曆'); await press(panel(A), '扉頁'); await sleep(700); await audits(a, '扉頁'); await flip(A, '下一頁');
await menu(A, '印成 PDF'); await sleep(500); await audits(a, '印成 PDF', ['mist']); await press(panel(A), '開始印'); await until(A, '印好了會說一共幾頁', () => [...document.querySelectorAll('.so-sheet')].some((x) => x.textContent.includes('印好了，一共')), null, 90000); const pdf = await saved(a, () => press(panel(A), '存起來')); check(pdf.subarray(0, 5).toString() === '%PDF-' && (pdf.toString('latin1').match(/\/Type ?\/Page\b(?!s)/g) || []).length >= 5, '印出來的是 PDF，封面、扉頁、每一頁都在', pdf.length); await sleep(500);
await menu(A, '這一頁存成圖片'); await sleep(500); const jpg = await saved(a, () => press(panel(A), '儲存')); check(jpg[0] === 0xff && jpg.length > 60000, '一頁也存得成圖片', jpg.length); await sleep(500);
await menu(A, '這本寫完了'); await press(panel(A), '寫完了'); await sleep(900); await refused(put(a, room, 'diary', 'entry', { parent: book.id, body: '寫完了還寫', data: {} }), 'LINK_', '寫完的本子不能再寫'); await back(A); await until(A, '收到書架最下面', () => document.querySelector('.dia-done .dia-spine')?.textContent.replace(/\s/g, '').includes('我們的四季')); await audits(a, '書架上寫完的');

for (const q of [a, b]) check(!q.errors.length, q.nick + '那邊沒有程式錯誤', q.errors.join('；')); await done(); process.exit(0);
