// 便利貼牆（其他）：模板牆、放圖、手寫、網址、日程兩邊同步、給芝芝用的工具、今日頁小工具、桌面小窗
// 時間上限放寬：瀏覽器要跟別的測試排隊，真正跑只要十幾秒
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

test('模板、圖片、手寫、日程兩邊跟著改、工具、今日頁、小窗', { timeout: 240000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/sticky' }), get = (f, a) => page.evaluate(f, a); await page.waitForFunction(() => window.__wall?.surface);
  await get(async () => { const [{ store }, t, d] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/modules/sticky/tools.mjs'), import('/chizu/modules/sticky/data.mjs')]); Object.assign(window, { S: store, T: t, D: d }); });

  // 放一張圖、手寫一筆
  await get(async () => { const c = Object.assign(document.createElement('canvas'), { width: 300, height: 200 }); c.getContext('2d').fillRect(0, 0, 300, 200); const dt = new DataTransfer(), el = window.__wall.surface.el, r = el.getBoundingClientRect(), at = { clientX: r.left + 420, clientY: r.top + 300, dataTransfer: dt, bubbles: true, cancelable: true }; dt.items.add(new File([await new Promise((ok) => c.toBlob(ok))], '草圖.png', { type: 'image/png' })); for (const k of ['dragenter', 'dragover', 'drop']) el.dispatchEvent(new DragEvent(k, at)); });
  await page.waitForFunction(() => window.__wall.notes.length === 1); await page.waitForSelector('.sw-p .sw-pic');
  await page.click('.sw-tool:has-text("手寫")'); await page.mouse.move(900, 300); await page.mouse.down(); for (let i = 1; i < 12; i++) await page.mouse.move(900 + i * 12, 300 + Math.sin(i) * 20); await page.mouse.up(); await page.waitForTimeout(900);
  assert.equal(await get(() => D.homeWall().doc.nodes.filter((n) => n.type === 'ink').length), 1, '手寫存在這面牆上'); await page.keyboard.press('Escape');

  // 模板牆：從畫面開一面 SWOT
  await get(() => import('/chizu/modules/sticky/walls.mjs').then((m) => { m.newWallSheet(); })); await page.click('text=SWOT'); await page.click('button:has-text("開一面牆")'); await page.waitForFunction(() => D.walls().length === 2 && location.hash.includes(D.walls().find((w) => w.id !== D.HOME).id));
  assert.equal(await get(() => D.walls().find((w) => w.id !== D.HOME).doc.nodes.filter((n) => n.type === 'zone').length), 4);
  const rest = await get(async () => { const { TEMPLATES } = await import('/chizu/modules/sticky/templates.mjs'); return TEMPLATES.map((t) => t.id); }); assert.ok(rest.length >= 6, rest.join());

  // 工具：貼三張 → 先看怎麼分 → 整理 → 排進日曆
  const made = await get(() => T.create_sticky({ wall: '靈感', texts: ['寄信給印刷廠 https://example.com/print', '印刷廠報價', '晚餐吃什麼'], due: '2027-02-01' })); assert.equal(made.ids.length, 3);
  assert.match(await get(() => T.organize_preview({ wall: '靈感', by: 'content' })), /4 張依內容分成 \d 堆/); await get(() => T.organize_stickies({ wall: '靈感', by: 'content' }));
  const zones = await get(([a, b]) => [S.peek(a).zoneId, S.peek(b).zoneId], made.ids); assert.ok(zones[0] && zones[0] === zones[1], '講印刷廠的兩張在一起');
  await get((id) => T.sticky_to_task({ ids: [id], as: 'event' }), made.ids[1]); const both = () => get((id) => { const s = S.peek(id), e = S.peek(s.eventId); return [s.due, e.startAt.slice(0, 10), s.content.split('\n')[0], e.title]; }, made.ids[1]);
  assert.deepEqual(await both(), ['2027-02-01', '2027-02-01', '印刷廠報價', '印刷廠報價']);
  await get((id) => { const e = S.peek(S.peek(id).eventId); S.update(e.id, { startAt: '2027-02-05', endAt: '2027-02-05', title: '印刷廠報價（第二版）' }); }, made.ids[1]); await page.waitForTimeout(200);
  assert.deepEqual(await both(), ['2027-02-05', '2027-02-05', '印刷廠報價（第二版）', '印刷廠報價（第二版）'], '改日曆，便利貼跟著');
  await get((id) => S.update(id, { due: '2027-02-09', start: '2027-02-09' }), made.ids[1]); await page.waitForTimeout(200); assert.equal((await both())[1], '2027-02-09', '改便利貼，日曆跟著');
  assert.match(await get(() => T.sticky_to_task({ find: '沒有這張' }).catch((e) => e.message)), /找不到/);

  // 每個空間自己的牆：在空間裡開的牆屬於那個空間，再進來就先看到它；離開空間又回到原本那面
  const own = await get(async () => { const { settings } = await import('/chizu/core/settings.mjs'), { go } = await import('/chizu/core/router.mjs'), space = S.create('space', { title: '接案', home: {}, keys: {}, lock: false }), rest = () => new Promise((ok) => setTimeout(ok, 350)); settings.set('space', space.id); const wall = D.newWall({ title: '接案的牆' }); await rest(); const mine = S.peek(wall.id).spaceId === space.id; settings.set('sticky.last', D.HOME); go('#/today'); await rest(); go('#/sticky'); await rest(); const inside = window.__wall.id === wall.id; settings.set('space', null); settings.set('sticky.last', D.HOME); go('#/today'); await rest(); go('#/sticky'); await rest(); return [mine, inside, window.__wall.id === D.HOME]; });
  assert.deepEqual(own, [true, true, true]);

  // 小窗（瀏覽器有才測）；釘在今日頁
  if (await get(() => 'documentPictureInPicture' in window)) { await page.mouse.click(700, 60); await get((id) => import('/chizu/modules/sticky/float.mjs').then((m) => m.floatNote(id)), made.ids[2]); await page.waitForTimeout(900); const said = await get(() => documentPictureInPicture.window?.document.body.innerText || ''); assert.match(said, /晚餐吃什麼/); await get(() => documentPictureInPicture.window.close()); }
  await get(async (id) => { S.update(id, { pinned: true }); const B = await import('/chizu/modules/today/board.mjs'), L = B.currentLayout(), one = L.items[0], key = Object.keys(one).find((k) => /\./.test(one[k])); B.saveLayout(L.id, { items: [{ ...one, [key]: 'sticky.pinned', ...(one.id && key !== 'id' && { id: 'w_test' }) }, ...L.items] }); (await import('/chizu/core/router.mjs')).go('#/today'); }, made.ids[2]);
  await page.waitForSelector('.sw-wg .sw-p'); assert.match(await page.locator('.sw-wg').innerText(), /晚餐吃什麼/);
  assert.deepEqual(page.errors, []);
}));
