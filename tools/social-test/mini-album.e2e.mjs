// 兩個帳號走一遍：聊天裡的圖存進共同相冊；拼貼兩個人同時改不同的元件；回憶冊要兩個人都同意才能匯出、一改就要重來；
// 週報沒交稿看不到對方的；離線看得到上次的；200 張照片也順；解除好友之後只能看。照片都是在頁面裡畫的，不下載。
//   LOCAL_WEB_URL=… LOCAL_SUPABASE_URL=… node tools/social-test/mini-album.e2e.mjs
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { account, befriend, open, sleep, done } from './kit.mjs';
const ok = (t) => console.log('✓ ' + t);
const until = async (fn, what, ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) assert.fail('等不到：' + what); await sleep(150); } };
try {
  const a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b);
  const items = async (w, app) => (await w.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items;
  const go = async (w, app, item = '') => { await w.nav('Mini.html#room=' + room + '&app=' + app + (item && '&item=' + item) + '&n=' + Math.random()); await sleep(400); return until(async () => w.frame('Mini.html'), 'Mini.html'); };
  const top = (f) => f.locator('.so-view:not(.out)').last();
  const paint = (f, n, big = 900) => f.evaluate(({ n, big }) => Array.from({ length: n }, (_, i) => { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = i % 3 ? big : big * .75; c.height = i % 3 ? big * .7 : big; g.fillStyle = `hsl(${i * 47 % 360},38%,68%)`; g.fillRect(0, 0, c.width, c.height); g.fillStyle = `hsl(${i * 47 % 360 + 40},50%,40%)`; g.beginPath(); g.arc(c.width / 2, c.height / 2, c.height / 4, 0, 7); g.fill(); return { d: c.toDataURL('image/jpeg', .7), w: c.width, h: c.height }; }), { n, big });
  await open(a); await open(b);

  // ---------- 聊天裡的圖 → 相冊 ----------
  await a.nav('Social.html'); await sleep(500); const pics = await paint(a.frame('Social.html'), 8);
  await b.rpc('send', { p_room: room, p_kind: 'image', p_body: '', p_meta: { img: pics[0].d }, p_client_id: randomUUID() });
  await a.nav('Link.html#room=' + room); const L = a.frame('Link.html'); await L.waitForSelector('#lkroot .lk-msg img'); await L.evaluate(() => import('./context-menu.js').then(() => 1));
  const toAlbum = async () => { await L.locator('#lkroot .lk-msg img').last().click({ button: 'right' }); await L.waitForSelector('.lkc-menu:not(.out)'); const m = L.getByRole('menuitem', { name: '存到…' }); if (!await m.count()) await L.locator('.lkc-more').click(); await m.click(); await L.locator('.so-sheet .so-row', { hasText: '共同相冊' }).click(); };
  await toAlbum(); const kept = await until(async () => (await items(b, 'album')).find((x) => x.kind === 'photo'), '存進相冊'); assert.ok(kept.data.msg && kept.data.w > 100);
  await L.getByText('已存到相冊').waitFor(); await toAlbum(); await L.getByText('相冊裡已經有了').waitFor(); assert.equal((await items(a, 'album')).length, 1);
  ok('聊天裡的圖存進共同相冊，存過的不會變兩張');
  const ids = []; for (const [i, p] of pics.slice(1).entries()) { const id = randomUUID(); await a.rpc('album_put', { p_room: room, p_id: id, p_data: p.d, p_thumb: p.d.length < 50000 ? p.d : null, p_item: { body: i ? '' : '海很冷', data: { w: p.w, h: p.h, at: Date.now() - i * 864e5 } }, p_name: '' }); ids.push(id); }

  // ---------- 拼貼：兩個人一起改 ----------
  let f = await go(a, 'collage'); await top(f).locator('.so-foot .so-btn').click(); await until(async () => await top(f).locator('.al-c:not(.add)').count() >= 6, '挑照片'); for (const i of [0, 1, 2, 3]) await top(f).locator('.al-c:not(.add)').nth(i).click();
  await top(f).locator('.so-foot .so-btn').click(); await f.waitForSelector('.co-kinds button:nth-child(10)'); await f.locator('.co-kinds button').nth(4).click(); await top(f).locator('.so-foot .so-btn').click(); await f.waitForSelector('.co-hold .co-p');
  const co = await until(async () => (await items(a, 'collage'))[0], '拼貼存好'), keys = Object.keys(co.data).filter((k) => co.data[k]?.t === 'p'); assert.equal(keys.length, 4);
  let g = await go(b, 'collage', co.id); await g.waitForSelector('.co-hold .co-p');
  const drag = async (w, fr, key, dx, dy) => { const q = await fr.locator(`.co-hold [data-k="${key}"]`).boundingBox(), x = q.x + q.width / 2, y = q.y + q.height / 2; await w.p.mouse.move(x, y); await w.p.mouse.down(); await w.p.mouse.move(x + dx, y + dy, { steps: 4 }); await w.p.mouse.up(); };
  await Promise.all([drag(a, f, keys[0], 30, 40), drag(b, g, keys[3], -30, -50)]);
  const both = await until(async () => { const x = (await items(a, 'collage'))[0]; return x.data[keys[0]].y !== co.data[keys[0]].y && x.data[keys[3]].y !== co.data[keys[3]].y && x; }, '兩個人的改動都在'); assert.ok(both);
  const size = await f.evaluate(async (d) => { const { render } = await import('./mini/collage-page.mjs'), im = await createImageBitmap(await render(d, {})); return [im.width, im.height]; }, both.data); assert.deepEqual(size, [1080, 1350]);
  ok('拼貼：兩個人同時移不同的照片都留著；輸出 1080×1350');

  // ---------- 回憶冊 ----------
  f = await go(a, 'yearbook'); await top(f).locator('.so-foot .so-btn').click(); await f.getByText(/大約 \d+ 頁/).waitFor(); await f.getByText('排成一本').click(); await f.waitForSelector('.yb-book .yb-page');
  await top(f).locator('[aria-label="下一頁"]').click(); await f.getByText(/^2 \/ /).waitFor();
  const book = () => items(a, 'yearbook').then((x) => x[0]); await top(f).getByText('請對方同意').click(); const bk = await until(async () => { const x = await book(); return x.state === 'ask' && x; }, '送出');
  await assert.rejects(a.rpc('mini_put', { p_room: room, p_app: 'yearbook', p_kind: 'book', p_id: bk.id, p_item: { state: 'done' }, p_ver: bk.ver }), /同意/); assert.equal(await top(f).getByText('匯出').count(), 0, '還沒全員同意，沒有匯出');
  g = await go(b, 'yearbook', bk.id); await top(g).locator('.so-foot .so-btn.main', { hasText: '同意' }).click(); await until(async () => (await book()).state === 'done', '兩個人都同意就完成'); await top(f).getByText('匯出').waitFor();
  const pdf = await f.evaluate(async ({ x, room }) => { void room; const { asPDF } = await import('./mini/yearbook-out.mjs'); let got = null; const old = URL.createObjectURL; const save = await asPDF(x, [], () => true); URL.createObjectURL = (b) => { got ||= b; return old(b); }; HTMLAnchorElement.prototype.click = () => {}; await save(); URL.createObjectURL = old; const t = await got.text(); return [t.slice(0, 8), (t.match(/\/Type\/Page\//g) || []).length, t.trimEnd().endsWith('%%EOF')]; }, { x: await book(), room });
  assert.equal(pdf[0], '%PDF-1.4'); assert.ok(pdf[1] >= 5); assert.ok(pdf[2]);
  await b.rpc('mini_put', { p_room: room, p_app: 'yearbook', p_kind: 'book', p_id: bk.id, p_item: { title: '換個書名' }, p_ver: (await book()).ver }); const back = await book(); assert.equal(back.state ?? '', ''); assert.deepEqual((back.marks || []).filter((m) => m.k === 'agree').map((m) => m.p), [b.me.id]); await top(f).getByText('請對方同意').waitFor();
  ok('回憶冊：全員同意才完成、才能匯出；改了內容就要重新同意');

  // ---------- 週報 ----------
  const td = randomUUID(); await a.rpc('mini_put', { p_room: room, p_app: 'todo', p_kind: 'task', p_id: td, p_item: { title: '沒勾的祕密待辦' }, p_ver: null }); await a.rpc('mini_put', { p_room: room, p_app: 'todo', p_kind: 'task', p_id: td, p_item: { state: 'done' }, p_ver: 1 });
  const write = async (w, say, n) => { const fr = await go(w, 'weekly'); await fr.locator('.wy-now .so-btn').first().click(); await fr.waitForSelector('.wy-photos button'); await fr.locator('textarea').fill(say); await fr.locator('.wy-photos button').nth(n).click(); await top(fr).locator('.so-foot .so-btn').click(); return fr; };
  f = await write(a, '海比照片還藍', 0); await f.getByText('改我的稿').waitFor(); g = await go(b, 'weekly'); await g.getByText('已交稿').waitFor(); const seen = JSON.stringify(await items(b, 'weekly')) + await g.locator('body').innerHTML(); assert.ok(!seen.includes('海比照片還藍'), '沒交稿看不到對方的');
  await write(b, '下次帶外套', 1).then((fr) => fr.waitForSelector('.wy-read .wp')); g = b.frame('Mini.html'); const news = await g.locator('.wy-read .wp').innerText(); assert.ok(news.includes('海比照片還藍') && news.includes('下次帶外套')); assert.ok(!news.includes('祕密待辦'), '沒勾的不會出現'); await until(async () => /第 1 期/.test(await f.locator('.wy-past').innerText()), 'A 也看到出刊');
  ok('週報：都交稿才看得到，沒勾選的不出現');

  // ---------- 200 張、離線、解除好友 ----------
  const small = await paint(f, 4, 120); for (let i = 0; i < 192; i += 24) await Promise.all(Array.from({ length: 24 }, (_, j) => { const p = small[(i + j) % 4]; return a.rpc('album_put', { p_room: room, p_id: randomUUID(), p_data: p.d, p_thumb: p.d, p_item: { data: { w: p.w, h: p.h, at: Date.now() - (i + j) * 864e5 / 3 } }, p_name: '' }); }));
  f = await go(a, 'album'); await until(async () => await f.locator('.al-p img.ok').count() > 4, '相冊打開'); const n = (await items(a, 'album')).filter((x) => x.kind === 'photo').length; assert.equal(n, 200);
  const slow = await f.evaluate(async () => { const b = document.querySelector('.so-view .so-body'), t = []; let last = performance.now(); for (let i = 0; i < 50; i++) { b.scrollTop += 120; await new Promise(requestAnimationFrame); const now = performance.now(); t.push(now - last); last = now; } return t.sort((x, y) => x - y)[25]; }); assert.ok(slow < 60, '捲動太慢：' + slow);
  // 按「新增照片」選一張遊戲截圖：檔名認得出來，對方那邊用「遊戲截圖」篩得到
  const [choose] = await Promise.all([a.p.waitForEvent('filechooser'), top(f).locator('.so-foot .so-btn.main').click()]); await choose.setFiles({ name: 'Screenshot_星露谷.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(pics[7].d.split(',')[1], 'base64') });
  await f.locator('.so-sheet:not(.out) .so-btn', { hasText: '上傳' }).click(); const game = await until(async () => (await items(b, 'album')).find((x) => x.data.shot), '截圖上傳好了'); assert.equal(game.author, a.me.id);
  g = await go(b, 'album'); await g.getByRole('button', { name: '篩選' }).click(); await g.locator('[role^="menuitem"]', { hasText: '遊戲截圖' }).click(); await until(async () => await top(g).locator('.al-p').count() === 1, '只剩那一張截圖');
  await go(a, 'yearbook', bk.id); await sleep(1700); await a.ctx.setOffline(true); f = await go(a, 'yearbook').catch(() => a.frame('Mini.html')); await f.waitForSelector('.yb-one', { timeout: 20000 }); await a.ctx.setOffline(false);
  await b.rpc('unfriend', { p_friend: a.me.id }); f = await go(a, 'collage'); await f.getByText('你們現在不是好友').waitFor(); assert.equal(await top(f).locator('.so-foot .so-btn').count(), 0);
  await assert.rejects(a.rpc('mini_put', { p_room: room, p_app: 'collage', p_kind: 'collage', p_id: co.id, p_item: { title: '還想改' }, p_ver: (await items(a, 'collage'))[0].ver })); await assert.rejects(b.rpc('mini', { p_room: room, p_app: 'album', p_since: 0 }), '離開的人拿不到');
  ok('200 張順、遊戲截圖篩得到、斷線不會空白、解除好友只能看');
  assert.deepEqual(a.errors, []); assert.deepEqual(b.errors, []); console.log('全部通過');
} finally { await done(); }
