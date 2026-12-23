// 長按一則訊息：表情一排、動作一格一格；鍵盤、右鍵、確認、訊息變了不亂做。
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
const a = await account('藍瀨'), b = await account('Haru'), room = await befriend(a, b), ok = (t) => console.log('✓ ' + t);
await b.rpc('send', { p_room: room, p_kind: 'text', p_body: '今天要一起玩遊戲嗎？我大概八點有空，可以玩到十點。', p_meta: {}, p_client_id: crypto.randomUUID() });
await a.rpc('send', { p_room: room, p_kind: 'text', p_body: '好啊', p_meta: {}, p_client_id: crypto.randomUUID() });
await open(a); await a.nav('Link.html#room=' + room); const f = a.frame('Link.html'), bub = (t) => f.locator('.lk-bub', { hasText: t }), menu = f.locator('dialog.lk-press[open]'), names = () => menu.getByRole('menuitem').allInnerTexts();
await bub('好啊').waitFor(); await sleep(900);
const press = async (t) => { const box = await bub(t).boundingBox(); await a.p.mouse.move(box.x + 20, box.y + 14); await a.p.mouse.down(); await sleep(620); await a.p.mouse.up(); await menu.waitFor(); await sleep(250); };

await press('今天要一起'); console.log(await names()); assert.ok(!(await names()).includes('表情回應')); assert.equal((await names()).at(-1), '檢舉'); await a.tones('press');
const bad = await a.audit('Link.html'); console.log(bad); assert.deepEqual(bad, []);
await menu.getByRole('button', { name: '😂' }).click(); await f.locator('.lk-reactions button', { hasText: '😂' }).waitFor(); await sleep(900); await press('今天要一起'); assert.equal(await menu.getByRole('button', { name: '😂' }).getAttribute('aria-pressed'), 'true'); ok('長按：點表情就回應，再打開看得到選了哪一個');
await a.p.keyboard.press('ArrowRight'); await a.p.keyboard.press('ArrowDown'); await a.shot('press-key'); await a.p.keyboard.press('Escape'); await menu.waitFor({ state: 'detached' }); ok('鍵盤：方向鍵走、Esc 收起來');
await press('好啊'); assert.ok((await names()).includes('撤回')); await menu.getByRole('menuitem', { name: '撤回' }).click(); await a.shot('press-ask'); await menu.locator('[data-confirm=no]').click(); assert.ok((await names()).includes('撤回'));
await menu.getByRole('menuitem', { name: '撤回' }).click(); await menu.locator('[data-confirm=ok]').click(); await f.locator('text=你撤回了一則訊息').or(f.locator('text=撤回了一則訊息')).first().waitFor(); ok('撤回：在原地問一次，取消會回到選單');
for (let i = 0; i < 16; i++) await b.rpc('send', { p_room: room, p_kind: 'text', p_body: '第 ' + (i + 1) + ' 句', p_meta: {}, p_client_id: crypto.randomUUID() });
await bub('第 16 句').waitFor(); await sleep(1500); await press('第 16 句'); const box = await menu.boundingBox(), at = await bub('第 16 句').boundingBox(); assert.ok(box.y > 0 && box.y + box.height <= at.y, '下面放不下就開在上面'); await a.shot('press-up'); await a.p.keyboard.press('Escape'); ok('最底下的訊息：選單開在上面，不會蓋住那一句');
await bub('第 15 句').click({ button: 'right' }); await menu.waitFor(); await menu.getByRole('menuitem', { name: '引用' }).click(); await menu.waitFor({ state: 'detached' }); assert.ok(await f.locator('text=引用 · 第 15 句').count()); ok('右鍵也打得開，引用會帶進輸入框');
assert.deepEqual(a.errors, []); await done(); process.exit(0);
