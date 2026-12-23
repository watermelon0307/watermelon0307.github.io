// 名片工坊走一遍：從版型開始自由排版、拖／捏合／復原、只給自己的零件、存好之後別人看到的位置一樣；
// 二維碼在每一套版型上都掃得到、去底圖片真的透明、別人寫的樣式與文字不會變成程式。兩個真的帳號加一個陌生人。
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { account, befriend, open, sleep, done } from './kit.mjs';
const jsQR = createRequire(import.meta.url)('../../vendor/jsqr/jsQR.js'); void jsQR;
const a = await account('Haru'), b = await account('阿落'), x = await account('路人'); await befriend(a, b); const uid = () => crypto.randomUUID();
const until = async (fn, why) => { for (let i = 0; i < 60; i++) { const r = await fn().catch(() => null); if (r) return r; await sleep(200); } assert.fail('等不到：' + why); };
const seed = { 'warmth.lang': 'zh-Hant' }, file = 'Profile.html'; await open(a, { seed }); await open(b, { seed });
const page = async (u, hash) => { await u.nav(file + '#' + hash); const f = await until(async () => { const f = u.frame(file); return f && await f.evaluate((h) => location.hash === '#' + h && !!document.querySelector('.so-view') && !document.querySelector('.so-view .so-wait'), hash) && f; }, '打開 ' + hash); await sleep(600); return f; };
const top = (f) => f.locator('.so-view:not(.out)').last(), box = (f) => f.locator('.so-sheet:not(.out)').last(), tool = (f, t) => top(f).locator('.sd-tool', { hasText: new RegExp('^' + t + '$') }).click();
const parts = (f) => f.evaluate(() => [...[...document.querySelectorAll('.so-view:not(.out)')].pop().querySelectorAll('.pc .fr-p')].map((e) => ({ i: e.dataset.p, x: Math.round(parseFloat(e.style.left)), y: Math.round(parseFloat(e.style.top)), w: Math.round(parseFloat(e.style.width)), r: Math.round(+(/rotate\((-?[\d.]+)deg/.exec(e.style.transform)?.[1] || 0)) })));
try {
  const id = uid(); await a.rpc('card_save', { p_id: id, p_card: { purpose: 'oc', see: 'friends', title: 'OC', data: [{ k: 'name', v: '晴子' }, { k: 'roman', v: 'Haruko' }, { k: 'line', v: '深夜畫線稿' }, { k: 'tags', v: [{ t: '夜貓子' }, { t: '科幻' }] }, { k: 'mbti', v: 'INFJ', see: 'me' }], look: { theme: 'gothic' } } });

  // 從編輯名片進去：外觀 → 自由排版 → 暗黑哥德
  let f = await page(a, 'cardedit=' + id); await top(f).locator('[role=radio], .so-seg button').filter({ hasText: '外觀' }).first().click(); await sleep(400); await top(f).locator('.so-row', { hasText: '自由排版' }).click(); await top(f).locator('.sd-picks button', { hasText: '暗黑哥德' }).click();
  await until(async () => (await top(f).locator('.sd-card .fr-p').count()) >= 4, '版型變成零件'); await sleep(700);
  let l = await parts(f); assert.ok(l.every((p) => p.x > 0 && p.x < 360 && p.y > 0 && p.y < 480), '零件都在卡面裡'); const board = async () => top(f).locator('.sd-card').boundingBox(), at = async (px, py) => { const r = await board(); return [r.x + px * r.width / 360, r.y + py * r.width / 360]; };
  const nameId = await f.evaluate(() => [...document.querySelectorAll('.sd-card .fr-p')].find((e) => e.textContent.trim() === '晴子').dataset.p), get = async (i) => (await parts(f)).find((p) => p.i === i);

  // 拖：放開才算一步；復原與重做回得來
  let n0 = await get(nameId); const m = a.p.mouse; await m.move(...await at(n0.x - 4, n0.y)); await m.down(); await m.move(...await at(n0.x - 60, n0.y + 73), { steps: 6 }); await m.up(); await sleep(200); let n1 = await get(nameId); assert.ok(Math.abs(n1.y - n0.y - 73) < 8 && n1.x < n0.x - 40, '拖到手指的位置');
  await top(f).locator('[aria-label="復原"]').click(); await sleep(150); assert.deepEqual(await get(nameId), n0); await top(f).locator('[aria-label="重做"]').click(); await sleep(150); assert.deepEqual(await get(nameId), n1);
  // 靠近中線會吸過去
  await m.move(...await at(n1.x - 4, n1.y)); await m.down(); await m.move(...await at(181 - 4, n1.y + 2), { steps: 8 }); assert.ok(await top(f).locator('.sd-guides i').count(), '要有對齊線'); await m.up(); await sleep(150); n1 = await get(nameId); assert.equal(n1.x, 180); assert.equal(await top(f).locator('.sd-guides i').count(), 0);

  // 兩指：放大並轉 30 度
  await f.evaluate(([nx, ny]) => { const c = document.querySelector('.sd-area'), r = document.querySelector('.sd-card').getBoundingClientRect(), k = r.width / 360, X = r.left + nx * k, Y = r.top + ny * k, ev = (t, i, x, y) => c.dispatchEvent(new PointerEvent(t, { pointerId: i, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, button: 0, isPrimary: i === 1 })); ev('pointerdown', 1, X - 30, Y); ev('pointerdown', 2, X + 30, Y); for (let s = 1; s <= 6; s++) { const a = s * 5 * Math.PI / 180, d = 30 + s * 2; ev('pointermove', 1, X - Math.cos(a) * d, Y - Math.sin(a) * d); ev('pointermove', 2, X + Math.cos(a) * d, Y + Math.sin(a) * d); } ev('pointerup', 1, X, Y); ev('pointerup', 2, X, Y); }, [n1.x, n1.y]); await sleep(300);
  let n2 = await get(nameId); assert.ok(Math.abs(n2.r - 30) <= 2, '轉了 ' + n2.r); assert.ok(Math.abs(n2.w / n1.w - 1.4) < .06, '放大了 ' + n2.w / n1.w);

  // 加文字（長得像程式碼的也只是字）、貼紙、只給自己看的 MBTI
  await top(f).locator('.sd-head').getByText('完成').click(); await tool(f, '加入'); await box(f).locator('.so-row', { hasText: '文字' }).first().click(); await sleep(400); await box(f).locator('textarea, input').first().fill('<img src=x onerror=window.PWN=1>'); await box(f).locator('.so-btn.main').click(); await sleep(400);
  await tool(f, '移除'); await sleep(200); await f.locator('.so-toast button, .so-toast .so-tb').first().click(); await sleep(300); assert.ok((await top(f).locator('.sd-card').innerText()).includes('onerror'), '移除後可以復原');
  await until(async () => !(await top(f).locator('.sd-tool', { hasText: '背景' }).count()) ? (await top(f).locator('.sd-head').getByText('完成').click(), false) : true, '回到主工具列'); await tool(f, '加入'); await box(f).getByText('貼紙', { exact: true }).click(); await box(f).locator('.sd-stk button').nth(3).click(); await sleep(300);
  // 收藏徽章：第一次打開「角色」就要列出自己有的（以前要再切一次分頁才出現）
  await top(f).locator('.sd-head').getByText('完成').click(); await tool(f, '加入'); await box(f).getByText('角色', { exact: true }).click(); await box(f).locator('.sd-stk button[aria-label="推門"]').click({ timeout: 15000 }); await sleep(300);
  await top(f).locator('.sd-head').getByText('完成').click(); await tool(f, '加入'); await box(f).locator('.so-row', { hasText: 'MBTI' }).click(); await sleep(300); await tool(f, '誰可以看'); await top(f).locator('.sd-pane').getByText('僅自己').click(); await sleep(200);
  await top(f).locator('.so-bar').getByText('完成').click(); await sleep(500); await top(f).locator('.so-bar').getByText('儲存').click(); const saved = await until(async () => { const c = await a.rpc('card', { p_id: id }); return c.look.layout && c; }, '存好'); assert.ok(saved.look.layout.length >= 7);

  // 朋友看到的：位置、大小、角度都一樣；僅自己的零件連資料都沒有
  const got = await b.rpc('card', { p_id: id }); assert.ok(!JSON.stringify(got).includes('INFJ')); assert.ok(!got.look.layout.some((p) => p.k === 'mbti' || p.see), '看不到的零件不能送出來'); assert.ok((await x.rpc('card', { p_id: id })).gone, '陌生人看不到好友限定');
  const g = await page(b, 'card=' + id); await sleep(700); const theirs = await parts(g); f = await page(a, 'studio=' + id); await sleep(500); const own = await parts(f);
  for (const p of theirs) assert.deepEqual(p, own.find((q) => q.i === p.i), '別人看到的零件位置要一樣'); assert.equal(theirs.length, own.length - 1); assert.ok(await g.locator('.pc .fr-p.t-bdg svg').count(), '徽章對方也看得到'); assert.equal(await g.evaluate(() => window.PWN), undefined); assert.equal(await g.evaluate(() => document.querySelectorAll('.pc img[src="x"]').length), 0);

  // 別台改過：不會默默蓋掉
  const other = await a.rpc('card_save', { p_id: id, p_card: { look: { ...saved.look, layout: saved.look.layout.slice(0, 4) } }, p_rev: saved.rev }); await tool(f, '背景'); await top(f).locator('.sd-pane').getByText('漸層').click(); await top(f).locator('.so-bar').getByText('儲存').click(); await box(f).getByText('使用這次的修改').click(); const after = await until(async () => { const c = await a.rpc('card', { p_id: id }); return c.look.back?.k === 'grad' && c; }, '用這次的'); assert.ok(after.rev > other.rev && after.look.layout.length === saved.look.layout.length);

  // 去底圖片：四個角是透明的，字還在
  const alpha = await f.evaluate(async (c) => { const { renderCard } = await import('./profile/render.mjs').catch(() => import('/os/profile/render.mjs')), { snap } = await import('/os/social/snap.mjs'); const h = document.createElement('div'); h.style.cssText = 'position:fixed;left:-999px;width:360px'; document.body.append(h); const el = renderCard({ ...c, look: { ...c.look, back: { k: 'none' }, fx: null } }, { size: 'full', live: false, day: true }); h.append(el); await el.ready(); const im = await createImageBitmap(await snap(el.querySelector('.pc-cover'), { scale: 2 })), v = new OffscreenCanvas(im.width, im.height).getContext('2d'); v.drawImage(im, 0, 0); h.remove(); const d = v.getImageData(0, 0, im.width, im.height).data; let on = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) on++; return { corner: [d[3], d[im.width * 4 - 1], d[d.length - 1]], on, all: d.length / 4 }; }, after);
  assert.deepEqual(alpha.corner, [0, 0, 0]); assert.ok(alpha.on > alpha.all * .005 && alpha.on < alpha.all * .7, JSON.stringify(alpha));

  // 每一套版型放上二維碼都掃得到（畫出來再解碼），掃到的是這張名片
  await f.addScriptTag({ url: '/vendor/jsqr/jsQR.js' }); const pub = await a.rpc('card_save', { p_id: uid(), p_card: { purpose: 'oc', see: 'public', data: [{ k: 'name', v: '公開卡' }], look: { theme: 'mist', opt: { qr: true } } } });
  const sent = await x.rpc('card', { p_id: pub.id }); assert.ok(sent.code, '公開的名片帶得到代碼'); for (const theme of ['mist', 'araku', 'jirai', 'seishun', 'gothic', 'pixel', 'cyber', 'chizu', 'idcard', 'rpg', 'radar']) {
    const text = await f.evaluate(async ([c, theme]) => { const { renderCard } = await import('/os/profile/render.mjs'), { snap } = await import('/os/social/snap.mjs'); const h = document.createElement('div'); h.style.cssText = 'position:fixed;left:-999px;width:360px'; document.body.append(h); const el = renderCard({ ...c, look: { ...c.look, theme } }, { size: 'full', live: false, day: true }); h.append(el); await el.ready(); const im = await createImageBitmap(await snap(el, { scale: 3 })), v = new OffscreenCanvas(im.width, im.height).getContext('2d'); v.fillStyle = '#fff'; v.fillRect(0, 0, im.width, im.height); v.drawImage(im, 0, 0); h.remove(); return window.jsQR(v.getImageData(0, 0, im.width, im.height).data, im.width, im.height)?.data || ''; }, [sent, theme]);
    assert.ok(text.includes(sent.code), theme + ' 的二維碼掃不到：' + text); }

  // 直接打資料庫：奇怪的外觀存不進去
  for (const look of [{ theme: 'mist', css: [{ s: 'name', fg: 'url(https://a.b)' }] }, { theme: 'mist', css: 'body{}' }, { theme: 'mist', layout: [{ t: 'txt', i: 'a', x: 1, y: 1, w: 10, tx: 'x', c: 'red;position:fixed' }] }, { theme: 'mist', layout: [{ t: 'iframe', i: 'a', x: 1, y: 1, w: 10 }] }, { theme: 'mist', music: { snd: uid(), ok: true } }]) { const r = await a.rpc('card_save', { p_id: uid(), p_card: { purpose: 'oc', data: [], look } }).then((c) => c.look, () => null); assert.ok(!/url\(|position|iframe|body|"snd"/.test(JSON.stringify(r)), JSON.stringify(look)); }
  assert.deepEqual(a.errors, []); assert.deepEqual(b.errors, []); console.log('studio ok');
} catch (e) { console.log(await a.shot("fail"), await b.shot("fail-b"), a.errors, b.errors); throw e; } finally { await done(); }
