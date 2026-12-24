// 剪貼簿：在真的瀏覽器裡複製、貼上、合併，確認留得住、貼得回去、該清的會清。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withFiles } from './files-kit.mjs';

const texts = (page) => page.evaluate(() => K.load('modules/clipboard/data.mjs').then((m) => m.clips().map((c) => c.text)));
test('剪貼簿整套走一遍', { timeout: 200000 }, async (t) => withFiles(async (page) => {
  await page.evaluate(async () => { window.C = await K.load('modules/clipboard/data.mjs'); });
  await t.test('在芝芝裡複製會自己留下，帶格式的記得格式；像密碼的不留', async () => {
    await page.evaluate(() => { const d = document.createElement('div'); d.id = 'try'; d.innerHTML = '<p id="a">永和的<b>豆漿店</b></p><p id="b">tR7!kq9#Lm2x</p>'; document.body.append(d); });
    for (const id of ['a', 'b']) { await page.evaluate((id) => { const s = getSelection(), r = document.createRange(); r.selectNodeContents(document.getElementById(id)); s.removeAllRanges(); s.addRange(r); }, id); await page.keyboard.press('Control+c'); await page.waitForTimeout(250); }
    await page.evaluate(() => K.load('core/ui.mjs').then((m) => m.copyText('按按鈕複製的'))); await page.waitForTimeout(250);
    const l = await page.evaluate(() => C.clips().map((c) => [c.text, /<b>/.test(c.html || '')])); assert.deepEqual(l, [['按按鈕複製的', false], ['永和的豆漿店', true]]); await page.evaluate(() => document.getElementById('try').remove());
  });
  await t.test('同樣的內容只移到最前面，不會多一筆', async () => {
    const r = await page.evaluate(() => { const r = C.keep('永和的豆漿店'); return { again: r.again, n: C.clips().length, first: C.clips()[0].text }; }); assert.deepEqual(r, { again: true, n: 2, first: '永和的豆漿店' });
  });
  await t.test('點一下就再複製一次', async () => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']); await page.evaluate(() => K.go('#/clipboard')); await page.click('.cb-sb >> text=按按鈕複製的'); await page.waitForSelector('text=複製好了'); assert.equal(await page.evaluate(() => navigator.clipboard.readText()), '按按鈕複製的'); assert.equal((await texts(page))[0], '按按鈕複製的');
  });
  await t.test('貼進來：讀系統剪貼簿；直接按貼上也行', async () => {
    await page.evaluate(() => navigator.clipboard.writeText('https://example.com/post')); await page.click('text=貼進來'); await page.waitForFunction(() => C.clips()[0].type === 'link');
    await page.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', '#FFD66B'); document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }); await page.waitForFunction(() => C.clips()[0].type === 'color');
  });
  await t.test('照點的順序合併，換大寫之後複製', async () => {
    await page.evaluate(() => { C.keep('second'); C.keep('first'); }); await page.click('.cz-ph-a [aria-label="更多"]'); await page.click('text=選幾段來合併'); await page.click('.cb-sb >> text=first'); await page.click('.cb-sb >> text=second'); await page.click('.cb-sel >> text=合併'); await page.waitForSelector('.cb-b'); assert.equal(await page.inputValue('.cb-b textarea'), 'first\nsecond');
    await page.click('.cb-b >> text=空格'); await page.click('.cb-b .cz-chip >> text=大寫'); assert.equal(await page.inputValue('.cb-b textarea'), 'FIRST SECOND'); await page.click('.cb-b >> text=退一步'); assert.equal(await page.inputValue('.cb-b textarea'), 'first second'); await page.click('.cb-b .is-primary'); await page.waitForTimeout(400); assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'first second'); await page.keyboard.press('Escape');
  });
  await t.test('打字時叫出面板，選了就貼在游標的位置；片語先問要填的', async () => {
    await page.evaluate(() => { K.store.create('phrase', { title: '問候', text: '{對方稱呼} 您好{游標}，謝謝' }); return K.go('#/inbox'); }); await page.waitForSelector('.ib-comp textarea'); await page.click('.ib-comp textarea'); await page.keyboard.type('前後'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Control+Shift+V'); await page.waitForSelector('.cb-pop'); await page.keyboard.type('FFD'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.ib-comp textarea').value === '前#FFD66B後'); await page.waitForTimeout(400); await page.keyboard.press('Control+Shift+V'); await page.waitForSelector('.cb-pop'); await page.click('.cb-pop >> text=片語'); await page.click('.cb-pop >> text=問候'); await page.waitForSelector('.cb-ex'); await page.waitForFunction(() => document.activeElement?.closest('.cz-sheet')); await page.fill('.cz-sheet input', '王老師'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => { const el = document.querySelector('.ib-comp textarea'); return el.value.includes('王老師 您好，謝謝') && document.activeElement === el; }); await page.keyboard.type('！'); assert.equal(await page.inputValue('.ib-comp textarea'), '前#FFD66B王老師 您好！，謝謝後');
  });
  // 「晚一點再把游標放進面板」的計時，碰到填得很快（上次填過的會先帶出來，按 Enter 就送出）或機器很忙，會在面板正要收起來時才發生，把游標從剛貼好的地方搶走
  await t.test('片語一出現就送出：游標留在剛貼好的地方，不會被正在收的面板搶回去', async () => {
    await page.click('.ib-comp textarea'); await page.keyboard.press('Control+Shift+V'); await page.waitForSelector('.cb-pop'); await page.click('.cb-pop >> text=片語'); await page.click('.cb-pop >> text=問候');
    // 面板一拿到游標就送出，然後記下之後游標去過哪裡：貼好以後不可以再回到那張正在收的面板
    const got = await page.evaluate(async () => {
      const ta = document.querySelector('.ib-comp textarea'), back = []; let pasted = false; const on = (e) => { if (e.target === ta) pasted = true; else if (pasted && e.target.closest?.('.cz-sheet')) back.push(e.target.tagName); };
      document.addEventListener('focusin', on, true); while (!document.activeElement?.closest('.cz-sheet')) await new Promise((r) => requestAnimationFrame(r));
      document.querySelector('.cz-sheet form.cz-form').requestSubmit(); await new Promise((r) => setTimeout(r, 320)); document.removeEventListener('focusin', on, true); return { pasted, back, here: document.activeElement === ta };
    });
    assert.deepEqual(got, { pasted: true, back: [], here: true }); await page.keyboard.type('好'); assert.match(await page.inputValue('.ib-comp textarea'), /王老師 您好好，謝謝/);
  });
  await t.test('貼進筆記的編輯器', async () => {
    await page.evaluate(async () => { const { createNote } = await K.load('modules/notes/data.mjs'), n = await createNote({ title: '貼貼看', markdown: '開頭' }); window.NID = n.id; await K.go('#/notes/' + n.id); }); await page.waitForFunction(() => [...document.querySelectorAll('[contenteditable=true]')].some((x) => x.textContent === '開頭')); await page.click('[contenteditable=true] >> text=開頭'); await page.keyboard.press('End'); await page.keyboard.press('Control+Shift+V'); await page.waitForSelector('.cb-pop'); await page.keyboard.type('永和'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => JSON.stringify(K.store.peek(NID).blocks).includes('永和的'), null, { timeout: 6000 }); const b = await page.evaluate(() => K.store.peek(NID).blocks.map((x) => x.content).join('|')); assert.match(b, /開頭永和的\*\*豆漿店\*\*/);
  });
  await t.test('過期和超過筆數的會清掉，釘住的留著；芝芝沒有允許就看不到', async () => {
    const r = await page.evaluate(async () => { const { settings } = await K.load('core/settings.mjs'), old = new Date(Date.now() - 40 * 864e5).toISOString(), id = (t) => C.clips().find((c) => c.text === t).id; C.setPin([id('first')], true); for (const t of ['first', 'second']) K.store.update(id(t), { usedAt: old, at: Date.parse(old) }, { undo: false }); C.trim(); await K.wait(100); const a = C.clips().map((c) => c.text); settings.set('clip.max', 1); C.trim(); await K.wait(100); const b = C.clips().length, ask = await K.tool('list_clips', {}, { source: 'ai', confirm: false }).then((x) => x.message, (e) => e.message), mine = await K.tool('list_clips', {}); return { first: a.includes('first'), second: a.includes('second'), b, ask, mine: mine.message }; });
    assert.deepEqual([r.first, r.second, r.b], [true, false, 2]); assert.match(r.ask, /私人/); assert.match(r.mine, /2 筆/);
  });
  assert.deepEqual(page.errors, []);
}, { path: '/chizu/#/clipboard' }));
