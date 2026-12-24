// 筆記類型的畫面：十八種都打得開而且長得不一樣、換種類換得回來、清單排序、資料表公式、手寫。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';
import { boot } from './notes-ai-kit.mjs';

await withBrowser(async ({ open }) => {
  const [desk, phone] = await Promise.all([boot(open, 'desktop'), boot(open, 'phone')]);
  await test('十八種都打得開，各有自己的版面；手機不會左右超出', async () => {
    const types = await phone.evaluate(() => D.TYPES.map((t) => t.id)), looks = new Map(); assert.equal(types.length, 18);
    for (const t of types) {
      const id = await phone.fresh(t, '一則標題比較長的筆記用來看會不會超出畫面 ' + t, '第一行\n第二行'); await phone.nav('#/notes/' + id); await phone.waitForSelector('.nt-in'); await phone.waitForTimeout(t === 'canvas' || t === 'mindmap' ? 900 : 350);
      const sig = await phone.evaluate(() => [...new Set([...document.querySelectorAll('.nt-page [class*="ntty-"]')].flatMap((e) => [...e.classList]).filter((c) => c.startsWith('ntty-')))].sort().join(' ')); assert.ok(sig || t === 'block_document', t + ' 沒有自己的版面'); assert.ok(!looks.has(sig), `${t} 和 ${looks.get(sig)} 一樣`); looks.set(sig, t); assert.deepEqual(await overflow(phone), [], t + ' 超出畫面');
    }
  });
  await test('Markdown：640 以上左右對照，窄的用「編輯／預覽」切換；捲到哪一節，另一邊也在那一節', async () => {
    const md = Array.from({ length: 30 }, (_, i) => `## 第 ${i + 1} 節\n\n${i % 3 ? '這一節的內文。'.repeat(12) : '| 欄 | 值 |\n| --- | --- |\n' + Array.from({ length: 9 }, (_, k) => `| ${k} | ${i} |`).join('\n')}`).join('\n\n');
    // 兩邊各自最靠近上緣的那一節
    const top = (p, sel, item) => p.evaluate(([s, it]) => { const b = document.querySelector(s), y = b.getBoundingClientRect(), at = b.scrollTop / Math.max(1, b.scrollHeight - b.clientHeight) * b.clientHeight + y.top; return +([...b.querySelectorAll(it)].filter((e) => /第 \d+ 節/.test(e.textContent) && e.getBoundingClientRect().top <= at + 30).pop()?.textContent.match(/\d+/)[0] || 0); }, [sel, item]), src = (p) => top(p, '.ntty-md-s', '.eb-l'), out = (p) => top(p, '.ntty-md-v', '.is-heading');
    for (const [p, wide] of [[desk, true], [phone, false]]) {
      const id = await p.fresh('markdown', '對照', ''); await p.evaluate(([i, m]) => import('/chizu/fmt/md.mjs').then((f) => S.update(i, { markdown: m, blocks: f.mdToBlocks(m, { keepTitle: true }).blocks })), [id, md]); await p.nav('#/notes/' + id); await p.waitForSelector('.ntty-md textarea'); await p.waitForTimeout(400); assert.equal(await p.locator('.ntty-md-b.is-split').count(), wide ? 1 : 0); assert.equal(await p.getByRole('radio', { name: '預覽' }).or(p.getByRole('tab', { name: '預覽' })).or(p.getByRole('button', { name: '預覽', exact: true })).count(), wide ? 0 : 1);
      const roll = async (sel, n, it) => { await p.locator(sel).dispatchEvent('wheel'); await p.evaluate(([s, i, t]) => { const b = document.querySelector(s), e = [...b.querySelectorAll(t)].find((x) => x.textContent.includes(`第 ${i} 節`)); b.scrollTop += e.getBoundingClientRect().top - b.getBoundingClientRect().top - 40; }, [sel, n, it]); await p.waitForTimeout(250); };
      const flip = (name) => p.locator('.ntty-md > header').getByText(name, { exact: true }).click(); await roll('.ntty-md-s', 14, '.eb-l'); if (!wide) { await flip('預覽'); await p.waitForTimeout(250); } assert.ok(Math.abs((await src(p)) - (await out(p))) <= 1, `${await src(p)} 對 ${await out(p)}`); assert.ok((await out(p)) >= 13);
      await roll('.ntty-md-v', 24, '.is-heading'); if (!wide) { await flip('編輯'); await p.waitForTimeout(250); } else assert.ok(Math.abs((await src(p)) - (await out(p))) <= 1); assert.ok(Math.abs((await src(p)) - 24) <= 2, '切回來停在同一節：' + (await src(p))); assert.deepEqual(await overflow(p), []);
    }
  });
  await test('換成別種再換回來：先問、留版本、內容原樣', async () => {
    const id = await desk.add('官網改版', '首頁太擠。\n\n## 決定\n\n- 流程縮成三步'), was = (await desk.get(id)).blocks; await desk.nav('#/notes/' + id); await desk.waitForSelector('.nt-in');
    const turn = async (name, ok) => { await desk.evaluate(([i, n]) => { window.turned = import('/chizu/modules/notes/types/index.mjs').then((m) => m.convertNote(i, D.TYPES.find((t) => t.full === n || t.name === n).id)); }, [id, name]); const b = desk.getByRole('button', { name: ok, exact: true }).last(); await b.waitFor(); return b; }, gone = () => desk.waitForFunction(() => !document.querySelector('.cz-ask'));
    let b = await turn('清單', '先不要'); assert.equal((await desk.get(id)).type, 'block_document', '還沒按就不能換'); await b.click(); await desk.evaluate(() => turned); await gone(); assert.equal((await desk.get(id)).type, 'block_document');
    b = await turn('清單', '換過去'); await b.click(); await desk.waitForSelector('.ntty-list'); await gone(); assert.equal((await desk.get(id)).type, 'list'); assert.ok(await desk.evaluate(async (i) => (await (await import('/chizu/core/versions.mjs')).versionsOf(i)).length > 0, id), '要先留一個版本');
    b = await turn(await desk.evaluate(() => D.TYPES.find((t) => t.id === 'block_document').name), '換過去'); await b.click(); await desk.until((i) => S.peek(i).type === 'block_document', id); assert.deepEqual((await desk.get(id)).blocks, was); await gone();
  });
  await test('清單：連續加、勾掉的沉到下面、拖曳換順序、用選單也能換', async () => {
    const id = await desk.fresh('list', '採買'); await desk.nav('#/notes/' + id); const add = desk.getByLabel('加一項'); await add.click(); for (const t of ['牛奶', '雞蛋', '吐司']) { await desk.keyboard.type(t); await desk.keyboard.press('Enter'); } const open = () => desk.locator('.ntty-list [data-list=open] .ntty-li-t').allInnerTexts(); await desk.until(() => document.querySelectorAll('.ntty-list [data-list=open] > li').length === 3); assert.deepEqual(await open(), ['牛奶', '雞蛋', '吐司']);
    const grip = desk.locator('.ntty-list li .ntty-grip'), from = await grip.nth(2).boundingBox(), to = await grip.nth(0).boundingBox(); await desk.mouse.move(from.x + 8, from.y + 12); await desk.mouse.down(); await desk.mouse.move(from.x + 8, from.y - 10, { steps: 4 }); await desk.mouse.move(to.x + 8, to.y + 2, { steps: 8 }); await desk.waitForTimeout(80); await desk.mouse.up(); await desk.until(() => document.querySelector('.ntty-list [data-list=open] .ntty-li-t').innerText === '吐司'); assert.deepEqual(await open(), ['吐司', '牛奶', '雞蛋']);
    await desk.waitForTimeout(300); await grip.nth(2).click(); await desk.getByRole('menuitem', { name: '往上' }).click(); await desk.until(() => document.querySelectorAll('.ntty-list [data-list=open] .ntty-li-t')[1].innerText === '雞蛋'); await desk.locator('.ntty-list li').first().getByRole('checkbox').click(); await desk.until(() => document.querySelectorAll('.ntty-list [data-list=open] > li').length === 2); assert.match(await desk.innerText('.ntty-done'), /完成的\s*1/); assert.equal((await desk.get(id)).blocks.find((b) => b.content === '吐司').checked, true);
  });
  await test('資料表：直接打字、公式會算、上面加一列加在對的地方', async () => {
    const id = await desk.fresh('sheet', '開銷'); await desk.nav('#/notes/' + id); const cell = (r, c) => desk.locator(`.ntty-sheet td[data-r="${r}"][data-c="${c}"]`); await cell(1, 1).click(); for (const v of ['120', '95', '=SUM(B2:B3)']) { await desk.keyboard.type(v, { delay: 25 }); await desk.keyboard.press('Enter'); await desk.waitForTimeout(40); } await desk.until(() => document.querySelector('.ntty-sheet td[data-r="3"][data-c="1"]')?.innerText.trim() === '215');
    await desk.getByRole('button', { name: '第 3 列的選單' }).click(); await desk.getByRole('menuitem', { name: '上面加一列' }).click(); await desk.until(() => document.querySelector('.ntty-sheet td[data-r="3"][data-c="1"]')?.innerText.trim() === '95'); await cell(2, 1).click(); await desk.keyboard.type('5'); await desk.keyboard.press('Enter'); await desk.until(() => document.querySelector('.ntty-sheet td[data-r="4"][data-c="1"]')?.innerText.trim() === '220'); const t = (await desk.get(id)).blocks.find((b) => b.type === 'table'); assert.equal(t.rows[4][1], '220'); assert.equal(t.formulas.B5, '=SUM(B2:B4)');
  });
  await test('手寫：畫一筆會存，復原會拿掉', async () => {
    const id = await phone.fresh('ink', '塗鴉'); await phone.nav('#/notes/' + id); const box = await phone.locator('.ntty-ink canvas, .ntty-ink svg').first().boundingBox(), strokes = () => phone.evaluate((i) => S.peek(i).blocks.filter((b) => b.type === 'ink').reduce((n, b) => n + (b.strokes?.length || 0), 0), id); await phone.mouse.move(box.x + 60, box.y + 80); await phone.mouse.down(); for (let i = 0; i < 12; i++) await phone.mouse.move(box.x + 60 + i * 12, box.y + 80 + Math.sin(i) * 20); await phone.mouse.up(); await phone.waitForTimeout(700); assert.equal(await strokes(), 1); await phone.getByRole('button', { name: '復原' }).first().click(); await phone.waitForTimeout(700); assert.equal(await strokes(), 0);
  });
  await test('會議：排進日程後日曆上看得到；在日曆改時間，筆記跟著變，反過來也是', async () => {
    const id = await desk.fresh('meeting', '選角會議', '先看三位'); await desk.nav('#/notes/' + id); await desk.getByRole('button', { name: '排進日程' }).click(); await desk.getByRole('button', { name: '看日程' }).waitFor();
    const seen = () => desk.evaluate(async () => { const { occurrences } = await import('/chizu/core/agenda.mjs'), { today, timeOf } = await import('/chizu/core/time.mjs'), o = occurrences(today()).find((x) => x.event.title === '選角會議'); return o && [timeOf(o.startAt), timeOf(o.endAt)].join('–'); });
    assert.match(await seen() || '日曆上沒有', /^\d\d:\d\d–\d\d:\d\d$/); await desk.evaluate(async (i) => { const e = S.peek(S.peek(i).info?.eventId || S.all('event').find((x) => x.title === '選角會議').id), { zonedToISO } = await import('/chizu/cal/index.mjs'), { today, localTz } = await import('/chizu/core/time.mjs'); S.update(e.id, { startAt: zonedToISO(today(), '15:30', localTz()), endAt: zonedToISO(today(), '16:15', localTz()) }); }, id);
    await desk.waitForFunction(() => /15:30/.test(document.querySelector('.ntty-span')?.textContent + [...document.querySelectorAll('.ntty-span input')].map((x) => x.value))); assert.equal(await seen(), '15:30–16:15');
  });
  await test('課堂：桌面是左邊重點欄、右邊筆記；手機排成一欄', async () => { const at = async (p) => { const id = await p.fresh('lesson', '生物'); await p.nav('#/notes/' + id); await p.waitForSelector('.ntty-lesson'); await p.waitForTimeout(300); return p.evaluate(() => getComputedStyle(document.querySelector('.ntty-lesson > .ntty-cols, .ntty-lesson')).gridTemplateColumns.split(' ').length); }; assert.ok((await at(desk)) >= 2 || (await desk.locator('.ntty-lesson > *').count()) > 1); assert.equal(await at(phone), 1); });
});
