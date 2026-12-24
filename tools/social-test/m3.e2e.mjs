// 共享資料庫：兩個真的帳號同時填一張表。欄位、列、篩選、匯入一千列、貼上、同一格撞到、斷線、被移出群組。
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
const P = 'Mini.html', a = await account('Haru'), b = await account('藍瀨'), c = await account('木棉'), room = await befriend(a, b); await befriend(a, c);
await open(a); await open(b); const fa = () => a.frame(P), fb = () => b.frame(P);
const start = async (x, r, item) => { await x.nav('Mini.html#room=' + r + '&app=table' + (item ? '&item=' + item : '')); await x.frame(P).waitForSelector('.tbl-home, .tbl-page', { timeout: 15000, state: 'attached' }); await sleep(500); };
const until = async (f, what, ms = 8000) => { const t = Date.now(); for (;;) { try { const v = await f(); if (v) return v; } catch { /* 畫面還在換 */ } if (Date.now() - t > ms) throw new Error('等不到：' + what); await sleep(80); } };
const cell = (f, name, i) => f.locator('.tbl-r', { hasText: name }).locator('.tbl-c').nth(i), clean = async (x, what) => { const l = await x.audit(P); assert.deepEqual(l, [], what + '：' + l.join('；')); };
const rows = async (x, r, sheet) => (await x.rpc('mini', { p_room: r, p_app: 'table', p_since: 0 })).items.filter((i) => i.kind === 'row' && i.parent === sheet);

// 1. 空的 → 用範本開一張；對方的目錄自己多一張
await start(a, room); await start(b, room); assert.match(await fa().locator('.tbl-home').innerText(), /還沒有表格/); await clean(a, '空的目錄');
await fa().locator('button', { hasText: '新增表格' }).last().click(); await sleep(400); await clean(a, '從哪裡開始'); await fa().locator('.tbl-start', { hasText: '書單' }).click();
await fb().locator('.tbl-entry', { hasText: '書單' }).waitFor(); const sheet = (await b.rpc('mini', { p_room: room, p_app: 'table', p_since: 0 })).items.find((i) => i.kind === 'sheet').id;
await fb().locator('.tbl-entry').first().click(); await fb().locator('.tbl-grid').waitFor(); await sleep(400);

// 2. 一個人加列，另一個人馬上看到；兩個人同時改同一列的不同格，兩邊都在
for (const t of ['複眼人', '鹿川有許多糞', '俗女養成記']) { await fa().locator('.tbl-quick input').fill(t); await fa().locator('.tbl-quick input').press('Enter'); await sleep(120); }
const t0 = Date.now(); await fb().locator('.tbl-r', { hasText: '俗女養成記' }).waitFor(); console.log('  對方看到新的一列：' + (Date.now() - t0) + ' ms');
await cell(fa(), '複眼人', 1).click(); await fa().locator('.tbl-ed input').fill('吳明益');
await cell(fb(), '複眼人', 2).click(); await fb().locator('.tbl-pick button', { hasText: '讀完' }).waitFor();
await Promise.all([fa().locator('.tbl-ed input').press('Enter'), fb().locator('.tbl-pick button', { hasText: '讀完' }).click()]);
for (const [f, who] of [[fa(), 'Haru'], [fb(), '藍瀨']]) await until(async () => /吳明益/.test(await cell(f, '複眼人', 1).innerText()) && /讀完/.test(await cell(f, '複眼人', 2).innerText()), who + '看到兩格都在');

// 3. 同一格：我打到一半他先改好了 → 兩個都給我看，不偷偷蓋掉
await cell(fa(), '俗女養成記', 1).click(); await fa().locator('.tbl-ed input').fill('江鵝（作者）');
await cell(fb(), '俗女養成記', 1).click(); await fb().locator('.tbl-ed input').fill('江鵝'); await fb().locator('.tbl-ed input').press('Enter');
await until(async () => (await rows(a, room, sheet)).some((r) => r.data.k1 === '江鵝'), '他先存好了'); await sleep(500);
assert.equal(await fa().locator('.tbl-ed input').inputValue(), '江鵝（作者）', '別人的更新不能蓋掉我正在打的字'); await fa().locator('.tbl-ed input').press('Enter');
await fa().locator('.tbl-clash').waitFor(); assert.match(await fa().locator('.tbl-clash').innerText(), /藍瀨 寫的[\s\S]*江鵝[\s\S]*你寫的[\s\S]*江鵝（作者）/); await clean(a, '撞到的時候'); await fa().locator('.so-sheet button', { hasText: '用我的' }).click();
await until(async () => /作者/.test(await cell(fb(), '俗女養成記', 1).innerText()), '他看到我選的那一個');

// 4. 打開一列：每一種欄位都改得到，另一邊跟著變
await cell(fb(), '複眼人', 0).click(); await fb().locator('.tbl-form').waitFor(); await cell(fa(), '複眼人', 0).click(); await fa().locator('.tbl-form').waitFor(); await sleep(400);
await fa().locator('[data-col="k3"] button').nth(4).click(); await fa().locator('[data-col="k5"] input').fill('360'); await fa().locator('[data-col="k5"] input').press('Enter'); await fa().locator('[data-col="k8"] textarea').fill('島嶼、垃圾渦流'); await fa().locator('[data-col="k8"] textarea').blur();
await fb().locator('[data-col="k4"] button').click(); await fb().locator('.so-sheet button', { hasText: 'Haru' }).click(); await fb().locator('.so-sheet button', { hasText: '好了' }).click();
await until(async () => (await fb().locator('[data-col="k3"] .fill').count()) === 5 && (await fb().locator('[data-col="k5"] input').inputValue()) === '360' && /垃圾渦流/.test(await fb().locator('[data-col="k8"] textarea').inputValue()), '他那邊的登記卡跟著變'); await fa().locator('[data-col="k4"]', { hasText: 'Haru' }).waitFor(); await clean(a, '登記卡');
await fa().locator('.tbl-turn .next').click(); await until(async () => (await fa().locator('.tbl-title').inputValue()) === '鹿川有許多糞', '下一列'); for (const f of [fa(), fb()]) await f.locator('.tbl-form button[aria-label="返回"]').click(); await sleep(400);

// 5. 新增一個公式欄：名稱直接打在公式裡；合計、別人那邊都算得出來
await fa().locator('.tbl-tabs button', { hasText: '表格' }).click(); await fa().locator('.tbl-hd .add button').evaluate((n) => n.click()); await fa().locator('.so-sheet input').first().fill('幾天讀完'); await fa().locator('.tbl-types button', { hasText: '公式' }).click(); await fa().locator('.so-sheet textarea').fill('取整(頁數 ÷ 50)');
await fa().locator('.so-sheet .hint', { hasText: '算出來是 7' }).waitFor(); await clean(a, '公式欄位'); await fa().locator('.so-sheet button', { hasText: '新增' }).last().click();
await until(async () => { const i = await fb().locator('.tbl-hd .tbl-c').evaluateAll((l) => l.findIndex((n) => /幾天讀完/.test(n.innerText))); return i > 0 && (await cell(fb(), '複眼人', i).innerText()).trim() === '7'; }, '對方也看到公式算出來的 7');

// 6. 篩選、排序、分組只影響自己；存成檢視大家都有
await fa().locator('button[aria-label^="篩選與排序"]').click(); await fa().locator('.so-sheet button', { hasText: '加一個條件' }).click(); await fa().locator('.tbl-cond select').first().selectOption('k2'); await fa().locator('.tbl-cond select').nth(2).selectOption({ label: '讀完' }); await fa().locator('.so-sheet button', { hasText: '看 1 列' }).waitFor(); await clean(a, '篩選');
await fa().locator('.so-sheet button', { hasText: '存成大家的檢視' }).click(); await fa().locator('.so-dlg input, .so-sheet input').last().fill('讀完的'); await fa().locator('.so-dlg button, .so-sheet button', { hasText: /好|確定|儲存/ }).last().click();
await fb().locator('.tbl-views button', { hasText: '讀完的' }).click(); await until(async () => (await fb().locator('.tbl-r').count()) === 1, '套用檢視之後只剩一列'); await fb().locator('.tbl-views button', { hasText: '全部' }).click(); await until(async () => (await fb().locator('.tbl-r').count()) === 3, '全部'); await fa().locator('.tbl-views button', { hasText: '全部' }).click();

// 7. 刪掉、復原
await cell(fb(), '鹿川有許多糞', 0).click(); await fb().locator('.tbl-form button[aria-label="更多"]').click(); await fb().locator('.so-menu button', { hasText: '刪掉這一列' }).click(); await until(async () => (await fa().locator('.tbl-r', { hasText: '鹿川' }).count()) === 0, '對方那邊也不見了');
await fb().locator('.so-toast button', { hasText: '復原' }).click(); await fa().locator('.tbl-r', { hasText: '鹿川' }).waitFor();

// 8. 看板：拖過去就改那一格（手指按住一下）
await fa().locator('.tbl-tabs button', { hasText: '看板' }).click(); await sleep(500); await clean(a, '看板'); const tag = await fa().locator('.tbl-tag', { hasText: '複眼人' }).elementHandle(), lane = await fa().locator('.tbl-lane', { hasText: '想讀' }).elementHandle();
await tag.scrollIntoViewIfNeeded(); await fa().evaluate(async ([t, l]) => { l.scrollIntoView({ inline: 'nearest', block: 'nearest' }); await new Promise((r) => setTimeout(r, 300)); const A = t.getBoundingClientRect(), B = l.getBoundingClientRect(), host = t.closest('.tbl-lanes'), ev = (n, k, x, y) => n.dispatchEvent(new PointerEvent(k, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y })); const x = A.left + 30, y = A.top + 20; ev(t, 'pointerdown', x, y); await new Promise((r) => setTimeout(r, 340)); ev(host, 'pointermove', x - 8, y + 6); ev(host, 'pointermove', Math.max(12, B.left + 40), B.top + 70); await new Promise((r) => setTimeout(r, 120)); ev(host, 'pointerup', Math.max(12, B.left + 40), B.top + 70); }, [tag, lane]);
await until(async () => (await rows(b, room, sheet)).find((r) => r.title === '複眼人').data.k2 === 'a', '拖到「想讀」');
for (const t of ['卡片', '日曆']) { await fa().locator('.tbl-tabs button', { hasText: t }).click(); await sleep(400); await clean(a, t); }

// 9. 一千列：匯入、只畫看得到的、捲得到最後；平板用鍵盤和貼上
await fa().locator('.tbl-page button[aria-label="返回"]').click(); await sleep(400); const csv = '品名,價格,種類,到貨\n' + Array.from({ length: 1000 }, (_, i) => `第 ${i + 1} 樣,${(i * 37) % 900 + 10},${['文具', '廚房', '書'][i % 3]},2026/${i % 12 + 1}/${i % 28 + 1}`).join('\n');
await fa().locator('.so-foot button', { hasText: '新增表格' }).click(); await fa().locator('.tbl-start', { hasText: '匯入' }).click(); await fa().locator('.so-sheet textarea').fill(csv); await fa().locator('.so-sheet button', { hasText: '下一步' }).click(); await fa().locator('.tbl-plan').waitFor(); assert.match(await fa().locator('.so-sheet').innerText(), /1000 列、4 欄/); await clean(a, '匯入'); const t1 = Date.now();
await fa().locator('.so-sheet button', { hasText: '匯入 1000 列' }).click(); await until(async () => /1000 列/.test(await fa().locator('.so-view').last().locator('.so-bar').innerText()), '匯入完成', 30000); console.log('  匯入 1000 列：' + (Date.now() - t1) + ' ms');
await a.size(820, 1180); await sleep(400); const grid = fa().locator('.tbl-grid'); await grid.evaluate((n) => { n.scrollTop = 1e6; }); await fa().locator('.tbl-r', { hasText: '第 1000 樣' }).waitFor(); const drawn = await fa().locator('.tbl-r').count(); assert.ok(drawn < 70, '只畫看得到的，畫了 ' + drawn);
const jank = await grid.evaluate(async (n) => { let worst = 0, last = performance.now(); for (let i = 0; i < 60; i++) { n.scrollTop = i * 700; await new Promise(requestAnimationFrame); const t = performance.now(); worst = Math.max(worst, t - last); last = t; } return worst; }); console.log('  捲一千列最慢的一格畫面：' + Math.round(jank) + ' ms'); await grid.evaluate((n) => { n.scrollTop = 0; }); await sleep(200);
await cell(fa(), '第 1 樣', 1).click(); await a.p.keyboard.press('ArrowDown'); await a.p.keyboard.type('888'); await a.p.keyboard.press('Enter'); await until(async () => /888/.test(await cell(fa(), '第 2 樣', 1).innerText()), '鍵盤打進第二列'); await a.p.keyboard.press('Control+z'); await until(async () => !/888/.test(await cell(fa(), '第 2 樣', 1).innerText()), '復原');
await grid.evaluate((n) => { const d = new DataTransfer(); d.setData('text/plain', '5\t書\n6\t文具'); n.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }); const big = (await b.rpc('mini', { p_room: room, p_app: 'table', p_since: 0 })).items.find((i) => i.kind === 'sheet' && i.id !== sheet).id;
await start(b, room, big); await until(async () => (await cell(fb(), '第 3 樣', 1).innerText()).trim() === '5' && (await cell(fb(), '第 4 樣', 1).innerText()).trim() === '6', '對方看到貼上的兩格'); await clean(a, '平板的一千列');
// 打到一半的時候對方存了別格：焦點、打的字都還在，也沒有偷偷先存；注音（組字）的第一個鍵就收得到
const typing = () => fa().evaluate(() => { const n = document.activeElement; return n?.closest('.tbl-ed') && !n.closest('.idle') ? n.value : null; }), rowOf = (t) => fb().locator('.tbl-r', { hasText: t });
await cell(fa(), '第 7 樣', 1).click(); await a.p.keyboard.type('12'); await cell(fb(), '第 8 樣', 1).click(); await fb().locator('.tbl-ed input').fill('4321'); await b.p.keyboard.press('Enter'); await until(async () => /4,?321/.test(await cell(fa(), '第 8 樣', 1).innerText()), '打字的時候也看到對方改的'); assert.equal(await typing(), '12', '打到一半的字還在'); assert.doesNotMatch(await cell(fb(), '第 7 樣', 1).innerText(), /^12$/, '還沒按換行就不存');
await a.p.keyboard.type('3'); await a.p.keyboard.press('Enter'); await until(async () => (await cell(fb(), '第 7 樣', 1).innerText()).trim() === '123', '接著打完，對方看到 123'); assert.equal(await typing(), null, '存完就回到選格子');
const ime = await a.ctx.newCDPSession(a.p); await cell(fa(), '第 9 樣', 0).click(); for (const t of ['ㄅ', 'ㄅㄧ', '筆']) { await ime.send('Input.imeSetComposition', { text: t, selectionStart: t.length, selectionEnd: t.length }); await sleep(60); } await ime.send('Input.insertText', { text: '筆記本' }); assert.equal(await typing(), '筆記本', '第一個注音沒有掉'); await a.p.keyboard.press('Enter'); await rowOf('筆記本').waitFor();
await cell(fa(), '筆記本', 0).click(); await a.p.keyboard.type('不要'); await a.p.keyboard.press('Escape'); await sleep(200); await rowOf('筆記本').waitFor(); assert.equal(await fa().locator('.tbl-r', { hasText: '不要' }).count(), 0, 'Esc 不存');

// 10. 斷線：說得清楚、不留假的；連回來就好
await a.ctx.setOffline(true); await cell(fa(), '第 5 樣', 1).click(); await a.p.keyboard.type('77'); await a.p.keyboard.press('Enter'); await fa().locator('.so-toast', { hasText: /網路|連不上|連線/ }).waitFor({ timeout: 12000 }); assert.doesNotMatch(await cell(fa(), '第 5 樣', 1).innerText(), /^77$/); await a.ctx.setOffline(false);
await cell(fa(), '第 5 樣', 1).click(); await a.p.keyboard.type('78'); await a.p.keyboard.press('Enter'); await until(async () => (await cell(fb(), '第 5 樣', 1).innerText()).trim() === '78', '連回來之後對方看得到', 20000);

// 打開整列、斷線時改名字：字留在格子裡，離開再回來也在，有網路了自己存好
await fa().locator('.tbl-r', { hasText: '第 5 樣' }).locator('.tbl-open').click(); await fa().locator('.tbl-title').waitFor(); await sleep(400); await a.ctx.setOffline(true); await fa().locator('.tbl-title').fill('第 5 樣（換成大的）'); await fa().locator('.tbl-title').blur(); await fa().locator('.so-toast button', { hasText: '再存一次' }).waitFor({ timeout: 15000 }); await sleep(300); assert.equal(await fa().locator('.tbl-title').inputValue(), '第 5 樣（換成大的）', '字還在'); await fa().locator('.tbl-form .so-bar button[aria-label="返回"]').click(); await sleep(450); await a.ctx.setOffline(false); await fa().locator('.tbl-r', { hasText: '第 5 樣' }).locator('.tbl-open').click(); await fb().locator('.tbl-r', { hasText: '第 5 樣（換成大的）' }).waitFor({ timeout: 20000 }); await fa().locator('.tbl-form .so-bar button[aria-label="返回"]').click(); await sleep(400);

// 11. 從聊天的卡片打開那一列；被移出群組的人寫不進去、畫面還在
const g = (await a.rpc('group_create', { p_name: '讀書會', p_ids: [b.me.id, c.me.id] })).room, uid = () => crypto.randomUUID(), put = async (kind, item) => { const id = uid(); await a.rpc('mini_put', { p_room: g, p_app: 'table', p_kind: kind, p_id: id, p_item: item, p_ver: null }); return id; };
const s2 = await put('sheet', { title: '名單', data: { 'c:t': { n: '名字' }, 'c:k1': { n: '備註', t: 'text', o: 1 } } }), r2 = await put('row', { parent: s2, title: '小艾', data: { k1: '吃素' } }); await start(b, g, r2); await fb().locator('.tbl-form').waitFor(); assert.equal(await fb().locator('.tbl-title').inputValue(), '小艾');
await a.rpc('remove', { p_room: g, p_user: b.me.id }); await sleep(400); await fb().locator('[data-col="k1"] textarea').fill('改一下'); await fb().locator('[data-col="k1"] textarea').blur(); await fb().locator('.so-toast.on', { hasText: '你不在這個聊天裡' }).waitFor(); assert.equal(await fb().locator('.tbl-title').inputValue(), '小艾', '畫面還在'); assert.equal((await rows(a, g, s2))[0].data.k1, '吃素');
assert.deepEqual([a.errors, b.errors], [[], []]); console.log('✓ 共享資料庫：兩個人一起填、撞到會問、一千列、斷線、被移出'); await done();
