// 一部作品：日記（草稿、劇透、給誰看）、看完評分再復原、換封面（排字和照片）、推薦給朋友；朋友打開看到的，和收成他自己的一部。
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { hands, seed, day, PAINT } from './denlib-seed.mjs';
const a = await account('Haru'), b = await account('小雨'), room = await befriend(a, b), list = await seed(a), id = (t) => list.find((w) => w.title.startsWith(t)).id, F = id('葬送'), U = () => crypto.randomUUID(), theirs = U();
await b.rpc('works_put', { p_items: [{ id: theirs, title: 'Frieren: Beyond Journey’s End', alt: '葬送的芙莉蓮', kind: 'anime', state: 'doing', progress: 20, total: 28 }] });
await open(a, { reduced: true }); const { f, see, by, visit, tap, toast, undo, shut, back, roll, every, quiet } = hands(a);
const work = async (p = F) => (await a.rpc('work', { p_id: p })), until = async (what, fn) => { for (let i = 0; i < 60; i++) { if (await fn()) return; await sleep(150); } throw new Error('等不到：' + what); };

await visit('work=' + F, '.dl-too'); assert.match(await see('.dl-too').innerText(), /小雨[\s\S]*第 20 集/); await every('work');
// 日記：關掉再開，字還在；劇透、給朋友看
await tap('button', '寫一筆'); await see('.so-sheet textarea').fill('阿烏拉那一場，天秤翻過來的瞬間。'); await sleep(1100); await shut(); await tap('button', '寫一筆'); assert.equal(await see('.so-sheet textarea').inputValue(), '阿烏拉那一場，天秤翻過來的瞬間。');
await by('switch', /有劇透/).click(); await by('switch', /給朋友看/).click(); await every('note'); await tap('button', '寫好了'); await see('.dl-diary li', { hasText: '阿烏拉那一場' }).waitFor(); assert.equal(await see('.dl-diary em').count(), 2);
await tap('button', '寫一筆'); assert.equal(await see('.so-sheet textarea').inputValue(), '', '存好就沒有草稿了'); await see('.so-sheet textarea').fill('這句只給自己看'); await by('switch', /給朋友看/).click(); await tap('button', '寫好了'); await until('兩則日記', async () => (await work()).notes.length === 2); await roll(700); await every('diary'); await roll(0);

// 進度改到最後一集：接著問看完；評四顆半，寫一句；復原回到原來的集數
await tap('button', '改進度'); await every('progress'); await by('textbox', '進度').fill('28'); await tap('button', '記下', 700); await see('.dl-fin').waitFor(); const s = await see('.dl-fin .dl-stars').boundingBox(); await a.p.mouse.click(s.x + s.width * 0.86, s.y + s.height / 2); await see('.dl-fin .dl-rate-n', { hasText: '4.5' }).waitFor(); await see('.so-sheet textarea').fill('時間過得很快，但他們還在那裡。'); await every('finish');
await tap('button', '收進看完'); await toast('收好了'); await until('看完', async () => { const w = (await work()).work; return w.state === 'done' && w.rating === 9 && w.finished && w.say; }); await undo(); await until('回到第 12 集', async () => { const w = (await work()).work; return w.state === 'doing' && w.progress === 12 && !w.rating && !w.finished; });

// 封面：自己挑排法和顏色，再換成照片
await quiet(); await tap('button', '更多', 260); await tap('menuitem', '換封面'); await see('.dl-styles button').nth(6).click(); await see('.dl-inks button').nth(4).click(); await every('covers'); await tap('button', '使用'); await until('排法', async () => (await work()).work.art > 0);
const paint = await f().evaluate((src) => new Function('return ' + src)()(1), PAINT); await tap('button', '更多', 260); await tap('menuitem', '換封面'); const [ch] = await Promise.all([a.p.waitForEvent('filechooser'), by('button', '用照片').click()]); await ch.setFiles([{ name: 'cover.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(paint.split(',')[1], 'base64') }]); await see('.cr-box').waitFor(); await sleep(400); await tap('button', '使用', 900); await see('.dl-cvnow img').waitFor({ timeout: 9000 }); await tap('button', '使用'); await until('照片封面', async () => !!(await work()).work.cover);
await see('.dl-top-cv img').waitFor(); await sleep(500); await every('photo');

// 推薦：朋友在聊天室收到名片，點開是這一部
await tap('button', '推薦', 700); await see('.so-sheet .so-row', { hasText: '小雨' }).click(); await sleep(200); await tap('button', '傳送'); await toast('傳給「小雨」了'); const card = (await b.rpc('messages', { p_room: room })).messages.filter((m) => m.kind === 'card').at(-1).meta.card; assert.deepEqual([card.t, card.id], ['work', F]);
await open(b); const B = hands(b); await B.visit('work=' + F, '.dl-their'); await B.see('.dl-top-cv img').waitFor({ timeout: 9000 }); assert.equal(await B.see('.dl-diary li').count(), 1, '只給自己看的那一則不能出現'); const seen = await B.see('.dl-work').innerText(); assert.ok(!seen.includes('這句只給自己看') && !seen.includes('天秤'), '劇透要先蓋著'); await B.every('theirs');
await B.see('.dl-veil').click(); await B.see('.dl-diary', { hasText: '天秤翻過來' }).waitFor(); assert.equal(await B.by('button', '看我的那一部').count(), 1, '同一部不要再叫人加一次');
// 沒有的那一部：放進想看，照片也抄一份自己的
await a.rpc('works_put', { p_items: [{ id: id('百年'), cover: (await work()).work.cover }] }); await B.visit('work=' + id('百年'), '.dl-their'); await B.tap('button', '加進我的坑單'); await B.toast('放進想看了'); await until('朋友也有了', async () => (await b.rpc('works')).works.some((w) => w.title === '百年孤寂' && w.state === 'want' && w.cover && !w.cover.includes(a.me.id)));
// 改成不公開：朋友打不開，坑裡的共同也不算
await quiet(); await tap('button', '更多', 260); await tap('menuitem', '只有自己看得到'); await see('.dl-lock').waitFor(); await until('不公開', async () => (await work()).work.private); await B.visit('work=' + F, '.so-empty'); assert.match(await B.see('.so-empty').innerText(), /找不到這部作品/); assert.equal((await b.rpc('overlap', { p_friend: a.me.id })).works.some((w) => w.key.includes('芙莉蓮')), false);
// 刪掉、放回來
await tap('button', '更多', 260); await tap('menuitem', '刪掉', 700); await toast('刪掉了'); await undo(900); await until('放回來', async () => (await work().catch(() => null))?.work.title === '葬送的芙莉蓮'); assert.equal((await work()).notes.length, 2, '日記也跟著回來');
assert.deepEqual([a.errors, b.errors], [[], []]); void back; void day; console.log('✓ 一部作品：日記、看完、封面、推薦、朋友看到的、收成自己的、不公開、刪掉放回'); await done();
