// 作品討論室的另外幾條路：群組、從通知點進某一則、蓋著薄紙的圖、橫放的平板、少一點動畫、不是好友之後只能看。
import { account, befriend, sleep, done } from './kit.mjs';
import { F, top, panel, button, check, until, sees, start, go, items, mark, put, never, clean, more, guard, fine } from './m14-lib.mjs';
const a = await account('小滿'), b = await account('蘇柚'), c = await account('阿哲'); const ab = await befriend(a, b); await befriend(a, c);
const room = (await a.rpc('group_create', { p_name: '今晚看什麼', p_ids: [b.me.id, c.me.id] })).room; await start(a, { width: 1180, height: 820 }); await start(b, { reduced: true }); guard('m14-talk2', a, b);
const t = await put(a, room, 'talk', 'topic', { title: '迷宮飯', data: { k: 'anime', unit: '話', n: 24, by: '九井諒子' } }), post = (p, u, body, data = {}, parent = t.id) => put(p, room, 'talk', 'post', { parent, body, pos: u, data });
await mark(a, t.id, 'pass', { u: 12 }); await mark(b, t.id, 'pass', { u: 4 }); await mark(c, t.id, 'pass', { u: 24 }); await post(a, 1, '看完肚子好餓。'); const p4 = await post(c, 4, '水蛇那一鍋我真的想喝。'), p11 = await post(c, 11, '紅龍肚子裡找到她了'); await post(c, 11, '重看一次還是好難過', { v: null }, p11.id); await post(c, 0, '星期五要不要一起看');

// ---- 從通知點進來 ----
await go(b, room, 'talk', p4.id); await sees(b, '水蛇那一鍋我真的想喝。', '點通知直接到那一則'); await go(b, room, 'talk', p11.id); await until('還沒看到那裡：說清楚，不打開', async () => /第 11 話，看到那裡就打得開/.test(await F(b).locator('.so-toast').innerText())); await sees(b, '迷宮飯'); await sleep(300); await never(b, ['紅龍肚子裡找到她了', '重看一次還是好難過'], '後面的沒有送到這支手機'); check(!(await F(b).evaluate(() => document.getAnimations().some((x) => x.effect.getTiming().duration > 60 && x.playState === 'running'))), '少一點動畫的時候沒有在動的東西');

// ---- 一次跳很多話 ----
await top(b).getByRole('button', { name: /還沒裁開/ }).click(); await sleep(350); await clean(b, '還沒裁開的'); await panel(b).getByRole('button', { name: '我看到別的地方了' }).click(); await sleep(500); await panel(b).getByLabel('看到第幾話').fill('11'); await clean(b, '我看到哪裡', { tones: ['mist'] }); await panel(b).getByRole('button', { name: '就是這裡' }).click(); await sees({ ...b, nick: '蘇柚' }, '迷宮飯'); await sleep(350); await panel(b).getByRole('button', { name: '裁開' }).click(); await sees(b, '看完第 12 話', '跳到第 11 話'); await sees(b, '紅龍肚子裡找到她了'); await F(b).locator('.so-toast').getByRole('button', { name: '改回去' }).click(); await sees(b, '看完第 5 話', '改得回去'); await until('改回去之後，後面的又摺起來', async () => !(await top(b).innerText()).includes('紅龍肚子裡找到她了'));

// ---- 蓋著薄紙的圖：掀開才下載 ----
const jpeg = Buffer.from((await a.p.evaluate(() => { const c = document.createElement('canvas'); c.width = 800; c.height = 500; const g = c.getContext('2d'), s = g.createLinearGradient(0, 0, 800, 500); s.addColorStop(0, '#d8c39a'); s.addColorStop(1, '#5a4636'); g.fillStyle = s; g.fillRect(0, 0, 800, 500); return c.toDataURL('image/jpeg', .9); })).split(',')[1], 'base64');
await go(a, room, 'talk', p4.id); await until('橫放的平板：左邊目次，右邊那一話', async () => (await top(a).locator('.talk-two .r').innerText()).includes('水蛇那一鍋')); await clean(a, '橫放的平板', { tones: ['mist', 'night'] });
await top(a).getByRole('button', { name: '加圖片、台詞、時間' }).last().click(); const pick = a.p.waitForEvent('filechooser'); await F(a).getByRole('menuitem', { name: '放圖片' }).click(); await (await pick).setFiles([{ name: 'soup.jpg', mimeType: 'image/jpeg', buffer: jpeg }]); await until('圖片放好了，預設蓋著', async () => (await top(a).getByRole('switch', { name: '蓋著薄紙' }).count()) === 1, 15000); await top(a).getByRole('button', { name: '送出' }).last().click();
let blobs = 0; b.ctx.on('request', (r) => { if (/mini_blob$/.test(r.url())) blobs++; }); await go(b, room, 'talk', p4.id); await sees(b, '掀開看圖', '圖片上面蓋著薄紙'); await sleep(500); check(blobs === 0, '掀開之前沒有下載'); await top(b).getByRole('button', { name: /掀開看圖/ }).click(); await until('掀開就看得到', async () => await F(b).evaluate(() => [...document.querySelectorAll('.talk-plate img')].some((i) => i.naturalWidth === 800))); check(blobs === 1, '只下載一次');

// ---- 改一則、刪一則、放回來 ----
await top(a).locator('.talk-ch', { hasText: '第一話' }).click(); await until('右邊換成第一話', async () => (await top(a).locator('.talk-two .r').innerText()).includes('看完肚子好餓')); await top(a).locator('.talk-two .r article').first().getByRole('button', { name: '更多' }).click(); await F(a).getByRole('menuitem', { name: '改一下' }).click(); await top(a).locator('#talk-wr').fill('看完肚子好餓，去煮了麵。'); await top(a).getByRole('button', { name: '存起來' }).click(); await sees(a, '去煮了麵'); check((await items(a, room, 'talk', 'post')).filter((x) => x.pos === 1).length === 1, '改的是原本那一則');
await top(a).locator('.talk-two .r article').first().getByRole('button', { name: '更多' }).click(); await F(a).getByRole('menuitem', { name: '刪掉' }).click(); await until('刪掉了', async () => !(await top(a).innerText()).includes('去煮了麵')); await F(a).locator('.so-toast').getByRole('button', { name: '放回來' }).click(); await sees(a, '去煮了麵', '放得回來');

// ---- 不是好友：讀得到，不能寫 ----
const t2 = await put(a, ab, 'talk', 'topic', { title: '海街日記', data: { k: 'film' } }); await put(a, ab, 'talk', 'post', { parent: t2.id, body: '梅酒那一段', pos: 0 }); await a.rpc('unfriend', { p_friend: b.me.id }); await go(b, ab, 'talk', t2.id); await sees(b, '海街日記'); check(!(await top(b).locator('.so-foot button').count()), '不是好友之後沒有寫的地方'); await clean(b, '只能看', { tones: ['mist'] }); void more;
fine(a, b); await done(); process.exit(0);
