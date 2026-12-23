// 密碼箱跟外面打交道的部分：匯入匯出、指紋、剪貼簿、掃 QR。每一段各自開一頁，資料不共用。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const PASS = 'maple-otter-27-cocoa', CLIP = ['clipboard-read', 'clipboard-write'];
const mine = (page) => page.errors.filter((e) => /vault|idcards/.test(e) || (/^例外/.test(e) && !/modules\/(?!vault|idcards)/.test(e)));      // 別的模組還在寫，它們的 404 不算在這裡
const btn = (page, name) => page.getByRole('button', { name, exact: true }).last();
const type = async (page, label, text) => { const el = page.getByLabel(label, { exact: true }).last(); await el.click(); await el.fill(text); return el; };
const go = (page, hash) => page.evaluate((h) => import('/chizu/core/router.mjs').then((r) => r.go(h)), hash);
const make = (page, list = []) => page.evaluate(async ([pass, items]) => { window.S = await import('/chizu/modules/vault/safe.mjs'); window.K = await import('/chizu/modules/vault/kinds.mjs'); await S.boot(); await S.create(pass); await S.codeNoted(); if (items.length) await S.saveMany(items.map(({ type, title, ...f }) => ({ item: { ...K.fresh(type || 'login', f), title } }))); }, [PASS, list]);
const clip = (page) => page.evaluate(() => navigator.clipboard.readText());

test('密碼箱的進出', async (t) => {
  await withBrowser(async ({ open, url }) => {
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

    await t.test('用指紋打開（虛擬的驗證器）', async () => {
      const page = await open({ size: 'desktop', path: '/chizu/' }), cdp = await page.context().newCDPSession(page); await cdp.send('WebAuthn.enable'); await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, hasPrf: true } });
      await page.goto(url.replace('127.0.0.1', 'localhost').replace(/\/$/, '') + '/chizu/#/vault'); await page.locator('.vt-set').waitFor(); await make(page, [{ title: '起司銀行', user: 'mei', pass: 'p-1' }]); await go(page, '#/vault/settings');
      const row = page.locator('.vt-pf .cz-field', { hasText: '指紋或臉部' }); await row.getByRole('button', { name: '打開' }).click(); await type(page, '主密碼', PASS); await btn(page, '繼續').click(); await row.getByRole('button', { name: '拿掉' }).waitFor();
      await page.evaluate(() => S.lock()); await btn(page, '用指紋或臉部打開').click(); await page.locator('.vt-side').waitFor(); assert.equal(await page.evaluate(() => S.live.value[0].f.pass), 'p-1'); await row.getByRole('button', { name: '拿掉' }).click(); await row.getByRole('button', { name: '打開' }).waitFor(); await page.evaluate(() => S.lock()); await page.locator('.vt-lock').waitFor(); assert.equal(await btn(page, '用指紋或臉部打開').count(), 0); assert.deepEqual(mine(page), []); await page.context().close();
    });

    await t.test('剪貼簿 30 秒後清掉；中間複製過別的就不動；給芝芝的工具不回傳密碼', async () => {
      const page = await open({ size: 'desktop', path: '/chizu/#/vault', permissions: CLIP }); await page.locator('.vt-set').waitFor(); await page.clock.install(); const copy = (text) => page.evaluate(async (x) => (await import('/chizu/modules/vault/clip.mjs')).copyOut(x, '密碼', { secret: true }), text);
      await copy('Secret-1'); assert.equal(await clip(page), 'Secret-1'); await page.clock.fastForward(29000); assert.equal(await clip(page), 'Secret-1'); await page.clock.fastForward(2000); await page.waitForTimeout(100); assert.equal(await clip(page), ''); await copy('Secret-2'); await page.evaluate(() => navigator.clipboard.writeText('午餐清單')); await page.clock.fastForward(31000); await page.waitForTimeout(100); assert.equal(await clip(page), '午餐清單');
      const out = await page.evaluate(async () => { const reg = await import('/chizu/core/registry.mjs'); await reg.moreReady(); const tool = reg.tools.get('generate_password'); const r = await tool.run({ length: 24 }); return { r: JSON.stringify(r), names: [...reg.tools.values()].filter((x) => x.module === 'vault').map((x) => x.name), secret: (await import('/chizu/modules/vault/clip.mjs')).isSecret(await navigator.clipboard.readText()) }; }), made = await clip(page);
      assert.deepEqual(out.names, ['open_vault', 'generate_password']); assert.equal(made.length, 24); assert.ok(!out.r.includes(made)); assert.equal(out.secret, true); await page.context().close();
    });

    await t.test('掃 QR：從截圖或相機讀進來（解碼器是假的，只測流程）', async () => {
      const page = await open({ path: '/chizu/#/vault', permissions: ['camera'] }); await make(page); await page.evaluate(() => { window.said = 'otpauth://totp/Cheese%20Bank:mei@example.com?secret=JBSWY3DPEHPK3PXP&issuer=Cheese%20Bank'; window.BarcodeDetector = class { async detect() { return said ? [{ rawValue: said }] : []; } }; });
      const shot = async () => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), btn(page, '選一張截圖').click()]); await fc.setFiles({ name: 'qr.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') }); };
      await go(page, '#/vault/new'); await btn(page, '兩步驟驗證').click(); await btn(page, '掃 QR').click(); await shot(); await page.getByText('跟網站要的一樣就對了').waitFor(); assert.deepEqual([await page.getByRole('textbox', { name: '名稱' }).inputValue(), await page.getByRole('textbox', { name: '帳號' }).inputValue()], ['Cheese Bank', 'mei@example.com']); await btn(page, '存起來').click(); await page.locator('.vt-otp').waitFor();
      await page.evaluate(() => { window.said = 'WIFI:T:WPA;S:起司\\;貓;P:p@ss\\:1;;'; }); await go(page, '#/vault/new?type=wifi'); await btn(page, '掃 Wi-Fi 的 QR 填進來').click(); await btn(page, '用相機掃').click(); await page.waitForFunction(() => [...document.querySelectorAll('.vt-ed input')].some((x) => x.value === '起司;貓')); await page.locator('.vt-cam').waitFor({ state: 'detached' }); await btn(page, '存起來').click(); await page.locator('.vt-sign svg').waitFor(); assert.deepEqual(mine(page), []); await page.context().close();
    });
  }, { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
});
