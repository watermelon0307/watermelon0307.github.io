// 參考板：兩個人在同一面牆上貼東西、同時搬、同時改同一張、連線、復原。
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { P, until, clean, start, items, finger, pictures, choose } from './m3-lib.mjs';
const a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b); await open(a); await open(b); until.look = [a, b];
const fa = () => a.frame(P), fb = () => b.frame(P), all = () => items(b, room, 'board'), pins = async (t) => (await all()).filter((i) => i.kind === 'pin' && !i.gone && (!t || i.data.t === t));
const home = '.brd-home, .brd-page', tool = (f, t) => f.locator('.brd-tool', { hasText: t }), sheet = (f, t) => f.locator('.so-sheet button', { hasText: t }).last(), menu = async (f, t) => { await f.locator('.brd-page .so-bar-r button').last().click(); await f.locator('.so-menu button', { hasText: t }).first().click(); await sleep(300); };
/** 那一張在牆上的中間（0–1），給手指用 */
const mid = (f, id) => f.evaluate((id) => { const w = document.querySelector('.brd-wall').getBoundingClientRect(), r = document.querySelector(`.brd-pin[data-id="${id}"]`).getBoundingClientRect(); return [(r.left + r.width / 2 - w.left) / w.width, (r.top + r.height / 2 - w.top) / w.height]; }, id), tap = async (f, id) => { await finger(f, '.brd-wall', await mid(f, id), []); await sleep(250); }, blank = (f) => finger(f, '.brd-wall', [.06, .16], []);

// 1. 空的目錄 → 開一面牆；對方的目錄自己多一面
await start(a, room, 'board', null, home); await start(b, room, 'board', null, home); await clean(a, '空的目錄');
await fa().locator('button', { hasText: '開一面參考板' }).click(); await sheet(fa(), '開始貼').click(); await fa().locator('.so-sheet', { hasText: '寫一下這面牆要放什麼' }).waitFor(); await fa().locator('.so-sheet input').first().fill('新家客廳'); await fa().locator('.brd-walls button', { hasText: '軟木' }).click(); await sleep(300); await clean(a, '新的參考板'); await sheet(fa(), '開始貼').click();
await fb().locator('.brd-entry', { hasText: '新家客廳' }).waitFor(); const board = (await all()).find((i) => i.kind === 'board').id; await fa().locator('.brd-first').waitFor(); await sleep(400); await clean(a, '空的牆'); await fb().locator('.brd-entry').click(); await fb().locator('.brd-wall').waitFor(); await sleep(500);

// 2. 一次貼兩張照片：自己馬上看到，對方也看得到圖
await choose(a, () => fa().locator('.brd-first button').click(), await pictures(a, 2)); await until(async () => (await fa().locator('.brd-pin.photo').count()) === 2, '自己先看到照片', 3000); await until(async () => (await fb().locator('.brd-pin.photo img.ok').count()) === 2, '對方看到兩張照片', 15000);
const [p1, p2] = await pins('photo'); assert.ok(p1.data.b && p1.data.iw && p1.data.a, '照片記得大小和主色');

// 3. 便利貼、連結（網址寫錯會說）、從工具盤拖上來
await fa().locator('.brd-tray button', { hasText: '便利貼' }).click(); await fa().locator('.so-sheet textarea').fill('沙發不要太深'); await fa().locator('.brd-papers button').nth(3).click(); await clean(a, '寫便利貼'); await sheet(fa(), '貼上去').click(); await fb().locator('.brd-pin.note', { hasText: '沙發不要太深' }).waitFor(); const note = (await pins('note'))[0]; assert.equal(note.data.c, 3); await until(() => fa().locator('.brd-sel').count(), '貼上去就選起來');
await blank(fb()); await fb().locator('.brd-tray button', { hasText: '連結' }).click(); await fb().locator('.so-sheet input').first().fill('不是網址'); await sheet(fb(), '貼上去').click(); await fb().locator('.so-sheet', { hasText: '網址要像' }).waitFor(); await fb().locator('.so-sheet input').first().fill('example.com/sofa'); await fb().locator('.so-sheet input').nth(1).fill('二手沙發'); await clean(b, '貼連結'); await sheet(fb(), '貼上去').click(); await fa().locator('.brd-pin.link', { hasText: '二手沙發' }).waitFor(); assert.equal((await pins('link'))[0].data.u, 'https://example.com/sofa');
await blank(fa()); await sleep(200); await fa().evaluate(async () => { const t = [...document.querySelectorAll('.brd-tray button')].find((x) => /文字/.test(x.innerText)), r = t.getBoundingClientRect(), w = document.querySelector('.brd-wall').getBoundingClientRect(), ev = (k, x, y) => t.dispatchEvent(new PointerEvent(k, { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', button: 0, clientX: x, clientY: y })), x = r.left + 20, y = r.top + 20; ev('pointerdown', x, y); ev('pointermove', x, y - 60); ev('pointermove', w.left + w.width * .3, w.top + w.height * .24); await new Promise((f) => setTimeout(f, 80)); ev('pointerup', w.left + w.width * .3, w.top + w.height * .24); });
await fa().locator('.so-sheet textarea').fill('客廳'); await clean(a, '寫在牆上'); await sheet(fa(), '貼上去').click(); await fb().locator('.brd-pin.text', { hasText: '客廳' }).waitFor(); { const [x, y] = await mid(fa(), (await pins('text'))[0].id); assert.ok(Math.abs(x - .3) < .06 && Math.abs(y - .24) < .06, '貼在放手的地方：' + [x, y]); }

// 4. 他在拖，我這邊就看得到它在動、寫著他的名字；放手之後兩邊一樣
await blank(fa()); await menu(fb(), '看整面牆'); await menu(fa(), '看整面牆'); const from = await mid(fb(), note.id), before = await mid(fa(), note.id); const drag = finger(fb(), '.brd-wall', from, Array.from({ length: 26 }, (_, i) => [from[0], from[1] + i * .006]), { hold: 340, pause: 70 });
await fa().locator('.brd-who', { hasText: '藍瀨' }).waitFor({ timeout: 4000 }); await until(async () => (await mid(fa(), note.id))[1] > before[1] + .01, '還沒放手就在動'); const still = (await pins('note'))[0]; assert.equal(still.data.y, note.data.y, '還沒放手，位置不能先存'); await drag; await until(async () => (await pins('note'))[0].data.y > note.data.y + 10, '放手之後存起來'); await until(async () => !(await fa().locator('.brd-who').count()), '名字會消失');
const now = (await pins('note'))[0].data; await until(async () => { const t = await fa().locator(`.brd-pin[data-id="${note.id}"]`).evaluate((n) => new DOMMatrix(n.style.transform)); return Math.abs(t.f + now.h / 2 - now.y) < 1.5; }, '兩邊的位置一樣');

// 5. 兩個人同時搬不同的兩張，兩張都在新的地方
await blank(fb()); const q1 = await mid(fa(), p1.id), q2 = await mid(fb(), p2.id); await Promise.all([finger(fa(), '.brd-wall', q1, [[q1[0], q1[1] - .02], [q1[0], q1[1] - .06]], { hold: 340 }), finger(fb(), '.brd-wall', q2, [[q2[0], q2[1] + .02], [q2[0], q2[1] + .07]], { hold: 340 })]);
await until(async () => { const l = await pins('photo'), u = l.find((x) => x.id === p1.id).data, v = l.find((x) => x.id === p2.id).data; return u.y < p1.data.y - 10 && v.y > p2.data.y + 10; }, '兩張都搬了');

// 6. 同一張便利貼：我打到一半他先存了 → 兩個都給我看
await blank(fa()); await blank(fb()); await tap(fa(), note.id); await tool(fa(), '改').click(); await fa().locator('.so-sheet textarea').fill('沙發深度 90 以內'); await tap(fb(), note.id); await tool(fb(), '改').click(); await fb().locator('.so-sheet textarea').fill('沙發要好起身'); await sheet(fb(), '儲存').click(); await until(async () => (await pins('note'))[0].body === '沙發要好起身', '他先存好'); await sleep(400);
assert.equal(await fa().locator('.so-sheet textarea').inputValue(), '沙發深度 90 以內'); await sheet(fa(), '儲存').click(); await fa().locator('.brd-clash').waitFor(); assert.match(await fa().locator('.brd-clash').innerText(), /藍瀨 寫的[\s\S]*好起身[\s\S]*你寫的[\s\S]*90 以內/); await clean(a, '撞到的時候'); await sheet(fa(), '用我的').click(); await fb().locator('.brd-pin.note', { hasText: '90 以內' }).waitFor();

// 7. 兩張連起來、改成箭頭、寫字；拿掉一張，線一起走，復原就都回來
await tap(fa(), p1.id); await tool(fa(), '拉線').click(); await fa().locator('.brd-say', { hasText: '點另一張' }).waitFor(); await tap(fa(), note.id); await until(async () => (await fb().locator('.brd-lines .thread').count()) === 1, '對方看到線'); await tool(fa(), '改成箭頭').click(); await fb().locator('.brd-lines .arrow').waitFor({ state: 'attached' }); await tool(fa(), '寫字').click(); await fa().locator('.so-dlg input').fill('就是這張'); await fa().locator('.so-dlg button').last().click(); await fb().locator('.brd-lines text', { hasText: '就是這張' }).waitFor({ state: 'attached' }); await clean(a, '選到線');
await blank(fb()); await tap(fb(), p1.id); await tool(fb(), '拿下來').click(); await until(async () => !(await fa().locator('.brd-lines .arrow').count()) && (await fa().locator('.brd-pin.photo').count()) === 1, '照片和線一起不見'); await fb().locator('.so-toast button', { hasText: '復原' }).click(); await until(async () => (await fa().locator('.brd-lines .arrow').count()) === 1 && (await fa().locator('.brd-pin.photo').count()) === 2, '都回來了');

// 8. 轉、拉大
await blank(fa()); await tap(fa(), note.id); const n0 = (await pins('note'))[0].data; await fa().locator('.brd-sel .turn').waitFor(); const grip = (h) => fa().evaluate((h) => { const w = document.querySelector('.brd-wall').getBoundingClientRect(), r = document.querySelector('.brd-sel .' + h).getBoundingClientRect(); return [(r.left + r.width / 2 - w.left) / w.width, (r.top + r.height / 2 - w.top) / w.height]; }, h);
let g = await grip('size'); await finger(fa(), '.brd-wall', g, [[g[0] + .03, g[1] + .01], [g[0] + .1, g[1] + .04]]); await until(async () => (await pins('note'))[0].data.w > n0.w + 10, '變大了'); g = await grip('turn'); await finger(fa(), '.brd-wall', g, [[g[0] + .03, g[1]], [g[0] + .06, g[1] + .01]]); await until(async () => (await pins('note'))[0].data.r > (n0.r || 0) + 3, '轉了'); await clean(a, '選到一張');
await fa().locator('button[aria-label^="復原"]').click(); await until(async () => Math.abs(((await pins('note'))[0].data.r || 0) - (n0.r || 0)) < .2, '復原轉的角度');
assert.deepEqual([a.errors, b.errors], [[], []]); console.log('✓ 參考板：一起貼、一起搬、撞到會問、連線、復原'); await done();
