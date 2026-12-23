// 密碼箱的畫面：真的用點的、用打的走一遍。每一段各自開一頁，資料不共用。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const PASS = 'maple-otter-27-cocoa', CLIP = ['clipboard-read', 'clipboard-write'];
const mine = (page) => page.errors.filter((e) => /vault|idcards/.test(e) || (/^例外/.test(e) && !/modules\/(?!vault|idcards)/.test(e)));      // 別的模組還在寫，它們的 404 不算在這裡
const btn = (page, name) => page.getByRole('button', { name, exact: true }).last();
const type = async (page, label, text) => { const el = page.getByLabel(label, { exact: true }).last(); await el.click(); await el.fill(text); return el; };
const go = (page, hash) => page.evaluate((h) => import('/chizu/core/router.mjs').then((r) => r.go(h)), hash);
const make = (page, list = []) => page.evaluate(async ([pass, items]) => { window.S = await import('/chizu/modules/vault/safe.mjs'); window.K = await import('/chizu/modules/vault/kinds.mjs'); await S.boot(); await S.create(pass); await S.codeNoted(); if (items.length) await S.saveMany(items.map(({ type, title, ...f }) => ({ item: { ...K.fresh(type || 'login', f), title } }))); }, [PASS, list]);
const clip = (page) => page.evaluate(() => navigator.clipboard.readText());

test('密碼箱的畫面', async (t) => {
  await withBrowser(async ({ open, url }) => {
    await t.test('第一次建立：太好猜不給過，復原碼要抄下來', async () => {
      const page = await open({ path: '/chizu/#/vault', permissions: CLIP }); await type(page, '主密碼', '12345678'); await type(page, '再輸入一次', '12345678'); await btn(page, '下一步').click(); await page.getByText('這組太好猜了').waitFor();
      await type(page, '主密碼', PASS); await type(page, '再輸入一次', PASS + 'x'); await page.getByText('兩次打的不一樣').waitFor(); await type(page, '再輸入一次', PASS); await btn(page, '下一步').click();
      await page.locator('.vt-code').waitFor(); const code = (await page.locator('.vt-code li').allTextContents()).join(''); assert.match(code, /^[0-9A-Z]{24}$/); await type(page, '復原碼最後四個字', 'ZZZZ'); assert.equal(await btn(page, '抄好了').isDisabled(), true);
      await type(page, '復原碼最後四個字', code.slice(-4).toLowerCase()); await btn(page, '抄好了').click(); await page.getByText('先放一個常用的帳號').waitFor(); assert.deepEqual(await overflow(page), []);

      // 新增一個帳號：產生密碼、兩步驟驗證打錯會說、存好可以複製
      await btn(page, '新增').click(); await type(page, '名稱', '起司銀行'); await type(page, '帳號', 'mei@example.com'); await btn(page, '產生密碼').click(); await btn(page, '用這一組').click();
      await btn(page, '兩步驟驗證').click(); const otp = await type(page, '兩步驟驗證', '!!!'); await otp.blur(); await page.locator('.cz-err').first().waitFor(); await btn(page, '存起來').click(); await page.waitForTimeout(200); assert.match(page.url(), /\/new/, '金鑰看不懂就不能存');
      await type(page, '兩步驟驗證', 'JBSW Y3DP EHPK 3PXP'); await page.getByText('跟網站要的一樣就對了').waitFor(); await btn(page, '存起來').click(); await page.getByRole('heading', { name: '起司銀行' }).waitFor(); assert.match(await page.locator('.vt-otp').textContent(), /^\d{3} \d{3}$/);
      const pass = await page.evaluate(async () => (await import('/chizu/modules/vault/safe.mjs')).live.value[0].f.pass); assert.equal(pass.length, 20); assert.ok(!(await page.locator('.vt-d').textContent()).includes(pass), '平常要遮住'); await btn(page, '複製密碼').click(); await page.waitForTimeout(150); assert.equal(await clip(page), pass);
      const eye = page.getByLabel('按住看密碼'), box = await eye.boundingBox(); await page.mouse.move(box.x + 20, box.y + 20); await page.mouse.down(); await page.waitForTimeout(80); assert.ok((await page.locator('.vt-vs').textContent()).includes(pass), '按住才看得到'); await page.mouse.up(); await page.waitForTimeout(80); assert.ok(!(await page.locator('.vt-vs').textContent()).includes(pass));

      // 改到一半按返回會問；刪掉可以復原
      await btn(page, '編輯').click(); await type(page, '備註', '學校信箱'); await btn(page, '返回').click(); await page.getByText('還沒存，要離開嗎？').waitFor(); await btn(page, '繼續寫').click(); await page.waitForTimeout(400); await btn(page, '存起來').click(); await page.getByText('學校信箱').waitFor();
      await btn(page, '更多').click(); await page.getByRole('menuitem', { name: '刪除' }).click(); await page.getByText('先放一個常用的帳號').waitFor(); await btn(page, '復原').click(); await page.locator('.vt-i').getByText('起司銀行').waitFor(); assert.deepEqual(mine(page), []); await page.context().close();
    });

    await t.test('匯入 CSV：認得來源、略過重複、匯完幫忙刪掉明文檔；匯出明文要再輸入主密碼', async () => {
      const csv = 'name,url,username,password,note\n起司銀行,https://cheese.example.com,mei,aa-1,\n圖書館,https://lib.example.com,mei2,"b,b""2",有逗號\n', page = await open({ size: 'desktop', path: '/chizu/#/vault' });
      await make(page); await page.evaluate(() => { window.showOpenFilePicker = undefined; }); await page.locator('.vt-side').getByLabel('更多').click(); await page.getByRole('menuitem', { name: '匯入' }).click();
      const pick = async (name, text) => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), btn(page, '選擇檔案').click()]); await fc.setFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(text) }); };
      await pick('Chrome 密碼.csv', csv); await btn(page, '放進 2 筆').click(); await page.getByText('「Chrome 密碼.csv」沒有加密').waitFor(); await btn(page, '知道了，我去刪掉').click(); await page.locator('.vt-i').getByText('圖書館').waitFor(); assert.equal(await page.evaluate(() => S.live.value.find((x) => x.title === '圖書館').f.pass), 'b,b"2');
      await page.evaluate((text) => { window.showOpenFilePicker = async () => [{ getFile: async () => new File([text], 'x.csv'), requestPermission: async () => 'granted', remove: async () => { window.gone = true; } }]; }, '甲,乙,丙\n新的站,u9,p9\n'); await page.locator('.vt-side').getByLabel('更多').click(); await page.getByRole('menuitem', { name: '匯入' }).click(); await btn(page, '選擇檔案').click();
      await page.getByText('幫忙指一下').waitFor(); const choose = async (label, option) => { await page.getByLabel(label, { exact: true }).last().click(); await page.getByRole('option', { name: option, exact: true }).or(page.getByRole('menuitem', { name: option, exact: true })).or(page.getByRole('menuitemradio', { name: option, exact: true })).last().click(); };
      await choose('名稱', '甲'); await choose('帳號', '乙'); await choose('密碼', '丙'); await btn(page, '放進 1 筆').click(); await btn(page, '幫我刪掉那個檔案').click(); await page.waitForTimeout(300); assert.equal(await page.evaluate(() => window.gone), true);
      await page.locator('.vt-side').getByLabel('更多').click(); await page.getByRole('menuitem', { name: '匯出' }).click(); await page.locator('.vt-sheet .cz-opts button', { hasText: 'CSV' }).click(); await type(page, '主密碼', 'wrong-one'); await btn(page, '匯出沒有加密的檔案').click(); await page.getByText('主密碼不對').waitFor(); await type(page, '主密碼', PASS);
      const [dl] = await Promise.all([page.waitForEvent('download'), btn(page, '匯出沒有加密的檔案').click()]); assert.match(dl.suggestedFilename(), /沒加密.*\.csv$/); assert.deepEqual(mine(page), []); await page.context().close();
    });

    await t.test('上鎖：寫到一半的內容會留著，打錯有說，打對接著寫', async () => {
      const page = await open({ path: '/chizu/#/vault' }); await make(page); await go(page, '#/vault/new?type=note'); await type(page, '名稱', '保險箱'); await type(page, '內容', '左三圈'); await page.evaluate(() => S.lock()); await page.locator('.vt-lock').waitFor(); assert.ok(!(await page.locator('body').textContent()).includes('左三圈'));
      await type(page, '主密碼', 'nope-nope'); await btn(page, '打開').click(); await page.getByText('主密碼不對').waitFor(); await type(page, '主密碼', PASS); await btn(page, '打開').click(); await page.getByText('接回剛才沒存完的內容').waitFor(); assert.equal(await page.getByRole('textbox', { name: '內容' }).inputValue(), '左三圈');
      await btn(page, '存起來').click(); await page.locator('.vt-paper').getByText('左三圈').waitFor(); assert.equal(await page.evaluate(() => S.draft.value), null); assert.deepEqual(mine(page), []); await page.context().close();
    });

    await t.test('用指紋打開（虛擬的驗證器）', async () => {
      const page = await open({ size: 'desktop', path: '/chizu/' }), cdp = await page.context().newCDPSession(page); await cdp.send('WebAuthn.enable'); await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, hasPrf: true } });
      await page.goto(url.replace('127.0.0.1', 'localhost').replace(/\/$/, '') + '/chizu/#/vault'); await page.locator('.vt-set').waitFor(); await make(page, [{ title: '起司銀行', user: 'mei', pass: 'p-1' }]); await go(page, '#/vault/settings');
      const row = page.locator('.vt-pf .cz-field', { hasText: '指紋或臉部' }); await row.getByRole('button', { name: '打開' }).click(); await type(page, '主密碼', PASS); await btn(page, '繼續').click(); await row.getByRole('button', { name: '拿掉' }).waitFor();
      await page.evaluate(() => S.lock()); await btn(page, '用指紋或臉部打開').click(); await page.locator('.vt-side').waitFor(); assert.equal(await page.evaluate(() => S.live.value[0].f.pass), 'p-1'); await row.getByRole('button', { name: '拿掉' }).click(); await row.getByRole('button', { name: '打開' }).waitFor(); await page.evaluate(() => S.lock()); await page.locator('.vt-lock').waitFor(); assert.equal(await btn(page, '用指紋或臉部打開').count(), 0); assert.deepEqual(mine(page), []); await page.context().close();
    });

    await t.test('剪貼簿 30 秒後清掉；中間複製過別的就不動；給芝芝的工具不回傳密碼', async () => {
      const page = await open({ size: 'desktop', path: '/chizu/#/vault', permissions: CLIP }); await page.locator('.vt-set').waitFor(); await page.clock.install(); const copy = (text) => page.evaluate(async (x) => (await import('/chizu/modules/vault/clip.mjs')).copyOut(x, '密碼', { secret: true }), text);
      await copy('Secret-1'); assert.equal(await clip(page), 'Secret-1'); await page.clock.fastForward(29000); assert.equal(await clip(page), 'Secret-1'); await page.clock.fastForward(2000); await page.waitForTimeout(100); assert.equal(await clip(page), ''); await copy('Secret-2'); await page.evaluate(() => navigator.clipboard.writeText('午餐清單')); await page.clock.fastForward(31000); await page.waitForTimeout(100); assert.equal(await clip(page), '午餐清單');
      const out = await page.evaluate(async () => { const m = (await import('/chizu/modules/vault/module.mjs')).default, tool = m.tools.find((x) => x.name === 'generate_password'); const r = await tool.run({ length: 24 }); return { r: JSON.stringify(r), names: m.tools.map((x) => x.name), secret: (await import('/chizu/modules/vault/clip.mjs')).isSecret(await navigator.clipboard.readText()) }; }), made = await clip(page);
      assert.deepEqual(out.names, ['open_vault', 'generate_password']); assert.equal(made.length, 24); assert.ok(!out.r.includes(made)); assert.equal(out.secret, true); await page.context().close();
    });

    await t.test('很多筆、很長的名字、鍵盤', async () => {
      const page = await open({ size: 'small', path: '/chizu/#/vault' }), long = '這是一個非常非常長的名稱'.repeat(8); await make(page, [{ title: long, user: 'a'.repeat(90) + '@example.com', url: 'https://' + 'very-long-'.repeat(12) + '.example.com/x', pass: 'x'.repeat(120) }, ...Array.from({ length: 150 }, (_, i) => ({ title: `網站 ${i + 1}`, user: `u${i}`, pass: `p-${i}` }))]);
      await page.locator('.vt-i').first().waitFor(); assert.deepEqual(await overflow(page), []); await page.getByRole('searchbox').or(page.getByPlaceholder('找名稱、帳號、標籤')).first().fill('網站 149'); await page.waitForTimeout(150); assert.equal(await page.locator('.vt-i').count(), 1); await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.textContent), '網站 149u148'); await page.keyboard.press('Enter'); await page.getByRole('heading', { name: '網站 149' }).waitFor();
      const id = await page.evaluate((x) => S.live.value.find((it) => it.title === x).id, long); await go(page, '#/vault/' + id); await page.locator('.vt-hero').waitFor(); assert.deepEqual(await overflow(page), []); await go(page, `#/vault/${id}/edit`); await page.locator('.vt-ed').waitFor(); assert.deepEqual(await overflow(page), []); assert.deepEqual(mine(page), []); await page.context().close();
    });
  });
});
