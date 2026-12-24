// 共同記憶：寫好只是「提出」，每個人點頭才掛上牆；改過要重新點頭；兩種說法都留得住。
import { account, befriend, sleep, done } from './kit.mjs';
import { open, scenes, put, mark, until, check, refused, audits, go, top, panel, press, menu, back, file, choose, saved, setDate, guard } from './m5-seed.mjs';
import { readFileSync } from 'node:fs';
const a = await account('予安'), b = await account('小藍'), c = await account('阿哲'), room = await befriend(a, b); await befriend(a, c); await open(a); await open(b, { width: 820, height: 1180 }); guard('m5', a, b);
await a.ctx.route('**/os/social/actions.mjs*', (r) => r.fulfill({ contentType: 'text/javascript', body: readFileSync(new URL('../../os/social/actions.mjs', import.meta.url), 'utf8').replace('export async function runAction', 'async function real').replace('export async function askConsent', 'async function real2') + `
export async function askConsent() { return { ok: true, people: [] }; }
export async function runAction(stage, key, o) { window.__ai = [key, o]; return { text: '', data: { items: [{ title: '一起去看了午夜場', body: '停車場找了二十分鐘。', day: '2026-12-19' }, { title: '說好過年一起回台南', body: '', day: 'x' }] } }; }` }));
const items = async (who = a, r = room) => (await who.rpc('mini', { p_room: r, p_app: 'memory' })).items.filter((x) => !x.gone), one = async (t) => (await items()).find((x) => x.title === t);
const works = (n) => [n, (n) => document.querySelectorAll('.mem-work').length === n];

// ---- 提出 → 點頭 → 掛上牆，兩邊都自己更新 ----
let A = await go(a, room, 'memory'), B = await go(b, room, 'memory'); await A.waitForSelector('.mem-blank'); await B.waitForSelector('.mem-blank'); await audits(a, '空的牆'); await audits(b, '平板，空的牆');
await press(A, '記下一件事'); await A.waitForSelector('.mem-form'); await A.getByLabel('這件事的名字').fill('一起看了花火'); await setDate(A.locator('.kp-date input'), '2026-08-12'); await A.getByLabel('地點').fill('大稻埕');
const [fire, sea] = await scenes(a.p, ['fire', 'sea']); await choose(a, () => A.locator('.kp-shot.add').click(), [file(fire), file(sea)]); await until(A, '兩張照片放進來了', () => document.querySelectorAll('.kp-shot:not(.add)').length === 2);
await A.getByRole('radio', { name: '感動' }).or(A.getByRole('button', { name: '感動' })).first().click(); await A.locator('.mem-form textarea').last().fill('人很多，我們站在橋的另外一邊。最後一發等了很久。'); await audits(a, '寫一件'); await press(A, '請小藍看看');
await until(B, '對方的牆上自己出現，等他點頭', () => document.querySelector('.mem-ask')?.textContent.includes('一起看了花火')); check((await one('一起看了花火')).data.photos.length === 2, '照片跟著上去了'); await audits(b, '平板，等我點頭'); await audits(a, '等對方點頭');
await press(B, '我也記得'); for (const f of [A, B]) await until(f, '點頭之後，兩邊都掛上牆', works(1)[1], 1);
await A.locator('.mem-work').click(); await until(A, '兩個人的章都在', () => document.querySelectorAll('.mem-plate .mem-sign .kp-chop.on').length === 2); await sleep(500); await a.shot('m5-plate'); await audits(a, '一件自己的那一頁');
await menu(A, '存成圖片'); await sleep(600); await audits(a, '存成圖片', ['mist']); const img = await saved(a, () => press(panel(A), '儲存')); check(img.length > 60000 && ((img[0] === 0xff && img[1] === 0xd8) || img.subarray(1, 4).toString() === 'PNG'), '存出來是一張圖', img.length); await back(A).catch(() => {});

// ---- 我記得不一樣 ----
B = await go(b, room, 'memory', (await one('一起看了花火')).id); await menu(B, '改一下'); await B.locator('.mem-form textarea').last().fill('人很多，我們站在橋上。最後一發等了很久，你一直說快了快了。'); await press(B, '請予安看看');
A = await go(a, room, 'memory'); await until(A, '改過之後要重新點頭', () => document.querySelector('.mem-ask')?.textContent.includes('改過的')); await press(A, '不太一樣'); await A.getByRole('tab', { name: '兩種都留著' }).click(); await A.getByLabel('你記得的').fill('我記得是在河邊，因為鞋子濕了。'); await audits(a, '兩種說法'); await press(A, '並排放好');
B = await go(b, room, 'memory'); await press(B, '我也記得'); await until(B, '又掛回牆上', works(1)[1], 1); await B.locator('.mem-work').click(); await until(B, '兩種說法並排', () => { const t = [...document.querySelectorAll('.mem-two section')].map((x) => x.textContent); return t.length === 2 && t[0].includes('橋上') && t[1].includes('河邊'); }); await audits(b, '平板，兩種說法');
await menu(B, '以前的說法'); await until(B, '以前的說法都在', () => document.querySelector('.mem-past')?.textContent.includes('橋的另外一邊') || document.body.textContent.includes('另外一')); await sleep(300); await audits(b, '平板，以前的說法', ['mist']);

// ---- 兩個人改同一件 ----
const x = await put(a, room, 'memory', 'memory', { title: '搬家那天', body: '下雨。', data: { date: '2026-03-07', place: '公寓' } }); await mark(b, x.id, 'agree'); const edit = async () => { A = await go(a, room, 'memory', x.id); B = await go(b, room, 'memory', x.id); await menu(A, '改一下'); await menu(B, '改一下'); await sleep(500); };
await edit(); await A.getByLabel('地點').fill('舊公寓五樓'); await B.locator('.mem-form textarea').last().fill('下雨，電梯壞了。'); await Promise.all([press(A, '請小藍看看'), press(B, '請予安看看')]); await sleep(1800);
let now = await one('搬家那天'); check(now.data.place === '舊公寓五樓' && now.body === '下雨，電梯壞了。' && now.data.date === '2026-03-07', '同一秒改不同的地方，兩個人的都留著', now); check(now.marks.filter((m) => m.k === 'agree').length < 2, '內容變了，還要再點一次頭', now.marks);
await edit(); await B.getByLabel('心情').fill('手忙腳亂'); await press(B, '請予安看看'); await sleep(1500); await A.locator('.mem-form textarea').last().fill('下雨，電梯壞了，走了七趟。'); await press(A, '請小藍看看'); await sleep(1500); now = await one('搬家那天'); check(now.data.mood === '手忙腳亂' && now.body.includes('七趟') && now.data.place === '舊公寓五樓', '我還在寫的時候他先改好了，存的時候不會把他的蓋回舊的', now);
await edit(); await A.getByLabel('這件事的名字').fill('搬家的那一天'); await B.getByLabel('這件事的名字').fill('搬到五樓'); await press(B, '請予安看看'); await sleep(1500); await press(A, '請小藍看看'); await until(A, '改到同一格，兩個人寫的都擺出來挑', () => { const t = document.querySelector('.so-sheet')?.textContent || ''; return t.includes('小藍剛剛也改了') && t.includes('搬到五樓') && t.includes('搬家的那一天'); }); await sleep(400); await a.shot('m5-cross'); await audits(a, '兩個人改到同一格');
await back(A); check(await A.getByLabel('這件事的名字').inputValue() === '搬家的那一天', '先不選，自己打的字還在'); await press(A, '請小藍看看'); await press(panel(A), '用我的'); await sleep(1300); check((await one('搬家的那一天'))?.data.mood === '手忙腳亂', '選了我的，其他格還是他改過的樣子');

// ---- 斷線、草稿 ----
const y = await put(b, room, 'memory', 'memory', { title: '在月台等末班車', data: { date: '2026-05-20' } }); A = await go(a, room, 'memory'); await until(A, '等我點頭', () => !!document.querySelector('.mem-ask')); await a.ctx.setOffline(true); await A.locator('.mem-ask', { hasText: '末班車' }).getByRole('button', { name: '我也記得' }).click();
await until(A, '斷線的時候點頭會退回來', () => document.querySelector('.so-toast.on') && [...document.querySelectorAll('.mem-ask')].some((q) => q.textContent.includes('末班車') && q.querySelector('.kp-chop.off')), null, 15000); await a.ctx.setOffline(false); await sleep(600); await A.locator('.mem-ask', { hasText: '末班車' }).getByRole('button', { name: '我也記得' }).click(); await until(A, '連上之後再點一次就好了', () => [...document.querySelectorAll('.mem-work')].some((q) => q.textContent.includes('末班車')), null, 15000); check((await one('在月台等末班車')).marks.filter((m) => m.k === 'agree' && m.p === a.me.id).length === 1, '只算一次'); void y;
await press(A, '記下一件事'); await A.getByLabel('這件事的名字').fill('寫到一半的事'); await sleep(900); await back(A); await press(A, '記下一件事'); await until(A, '沒寫完的還在', () => document.querySelector('.mem-form textarea')?.value === '寫到一半的事' || [...document.querySelectorAll('.mem-form textarea')].some((q) => q.value === '寫到一半的事')); await back(A);

// ---- 找、那年今天、拿下來、從聊天找 ----
const d = new Date(), md = String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), z = await put(a, room, 'memory', 'memory', { title: '第一次一起過冬天', data: { date: d.getFullYear() - 2 + '-' + md, mood: '有點冷' } }); await mark(b, z.id, 'agree');
await until(A, '別處新掛的也自己出現', () => [...document.querySelectorAll('.mem-work')].some((q) => q.textContent.includes('第一次一起過冬天'))); await A.getByRole('tab', { name: '那年今天' }).click(); await until(A, '那年今天翻得到', () => document.querySelector('.mem-day .hits')?.textContent.includes('兩年前')); await sleep(300); await a.shot('m5-day'); await audits(a, '那年今天');
await A.getByRole('button', { name: '找回憶' }).click(); await sleep(500); await top(A).locator('input').fill('大稻埕'); await until(A, '找得到地點', () => document.querySelectorAll('.mem-index li').length === 1); await audits(a, '找回憶'); await back(A);
A = await go(a, room, 'memory', z.id); await menu(A, '拿下來'); await A.locator('.so-toast').getByRole('button', { name: '復原' }).click(); await sleep(900); check((await items(b)).some((q) => q.id === z.id), '拿下來可以復原'); await refused(b.rpc('mini_put', { p_room: room, p_app: 'memory', p_kind: 'memory', p_id: crypto.randomUUID(), p_item: { title: '太長', body: '字'.repeat(4001) }, p_ver: null }), 'LINK_', '超過長度的伺服器不收');
await menu(A, '從聊天裡找回來'); await sleep(500); await press(panel(A), '找找看'); await A.getByText('要記下哪幾件').waitFor(); await sleep(400); await audits(a, '挑要記下的', ['mist']); check((await A.evaluate(() => window.__ai[0])) === 'memory', '交給 AI 的是找回憶'); await A.getByRole('checkbox', { name: /午夜場/ }).click(); await press(panel(A), '提出 1 件'); await sleep(900); const found = await one('說好過年一起回台南'); check(found && found.marks.filter((m) => m.k === 'agree').length === 1 && !(await one('一起去看了午夜場')), '挑了的才提出，一樣要對方點頭');
await put(a, room, 'memory', 'memory', { title: '說好過年一起回台南' }, found.id).catch(() => {}); check((await items()).filter((q) => q.title === '說好過年一起回台南').length === 1, '同一件重送不會變兩件');

// ---- 一群人：少一個人點頭就還不算；人離開之後看不到，也不用再等他 ----
const g = (await a.rpc('group_create', { p_name: '週末爬山', p_ids: [b.me.id, c.me.id] })).room, w = await put(a, g, 'memory', 'memory', { title: '第一次爬玉山', data: { date: '2026-10-10' } }); await mark(b, w.id, 'agree'); A = await go(a, g, 'memory'); await until(A, '還差一個人點頭', () => document.querySelector('.mem-ask')?.textContent.includes('等阿哲點頭')); await audits(a, '群組的牆');
await a.rpc('kick', { p_room: g, p_user: c.me.id }); await refused(c.rpc('mini', { p_room: g, p_app: 'memory' }), 'LINK_', '離開的人拿不到'); await refused(mark(c, w.id, 'agree'), 'LINK_', '離開的人不能再點頭'); A = await go(a, g, 'memory'); await until(A, '不用再等他，掛上牆了', works(1)[1], 1);
// ---- 不再是好友：以前的看得到，不能再加也不能再改 ----
await a.rpc('unfriend', { p_friend: b.me.id }); B = await go(b, room, 'memory'); await until(B, '不是好友之後，牆還在，說了只能看', () => !!document.querySelector('.kp-only') && [...document.querySelectorAll('.mem-work')].some((q) => q.textContent.includes('搬家的那一天') || q.textContent.includes('第一次一起過冬天'))); check(await B.getByRole('button', { name: '記下一件事' }).count() === 0, '記下一件事收起來了'); await audits(b, '只能看的牆'); await refused(put(b, room, 'memory', 'memory', { title: '再記一件', data: { date: '2026-12-01' } }), 'LINK_', '伺服器也不收新的');
await B.locator('.mem-work').first().click(); await sleep(600); await audits(b, '只能看的一頁'); check(await B.getByRole('button', { name: /改一下|收回我的章|拿下來|不太一樣/ }).count() === 0, '打開來也沒有會被拒絕的按鈕');

for (const q of [a, b]) check(!q.errors.length, q.nick + '那邊沒有程式錯誤', q.errors.join('；')); await done(); process.exit(0);
