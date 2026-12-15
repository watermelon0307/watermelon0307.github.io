import { checkTokenPreview } from './token-preview.mjs';
// 用實際的 Studio 路由模組、編輯控制項與 IndexedDB 驗證草稿切換。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 } });
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://studio.test') return route.abort();
    if (url.pathname === '/') return route.fulfill({
      contentType: 'text/html',
      body: '<div id="theme-studio-route"></div><script type="module" src="/theme-studio/bootstrap.mjs"></script>'
    });
    const path = resolve(root, '.' + url.pathname);
    if (!path.startsWith(resolve(root) + sep)) return route.abort();
    await route.fulfill({ path, ...(path.endsWith('.mjs') ? { contentType: 'text/javascript' } : {}) });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const ready = () => page.waitForFunction(() => window.__warmthThemeStudio?.draft);
  await page.goto('https://studio.test/#/studio');
  await ready();
  await checkTokenPreview(page);
  const draftId = await page.evaluate(() => window.__warmthThemeStudio.draft.id);
  const tintSelector = '[data-material-hex="tint"]';
  async function editTint(value) {
    await page.locator(tintSelector).fill(value);
    await page.locator(tintSelector).press('Tab');
  }
  await page.evaluate(() => { window.__warmthThemeStudio.autosaver.delay = 60_000; });
  await editTint('#123456');
  await page.locator('[data-official]').first().click();
  await page.waitForFunction(id => window.__warmthThemeStudio.draft.id !== id, draftId);
  await page.locator(`[data-draft="${draftId}"]`).click();
  await page.waitForFunction(id => window.__warmthThemeStudio.draft.id === id, draftId);
  assert.equal(await page.locator(tintSelector).inputValue(), '#123456');
  console.log('切換專案前的待存修改可重新開啟');

  await page.evaluate(() => {
    const studio = window.__warmthThemeStudio;
    studio.autosaver.delay = 60_000;
    const save = studio.repository.saveDraft.bind(studio.repository);
    const gate = new Promise(resolve => { window.releaseWrite = resolve; });
    window.writes = [];
    studio.repository.saveDraft = async (doc, options) => {
      window.writes.push([options.expectedRevision, doc.revision]);
      if (window.writes.length === 1) await gate;
      return save(doc, options);
    };
  });
  await editTint('#223344');
  await page.locator('[data-action="save"]:visible').click();
  await page.waitForFunction(() => window.writes.length === 1);
  await editTint('#345678');
  await page.locator('[data-action="save"]:visible').click();
  assert.equal(await page.evaluate(() => window.writes.length), 1);
  assert.doesNotMatch(await page.locator('.ts-toast').innerText(), /草稿已保存到本機/);
  await page.evaluate(() => window.releaseWrite());
  await page.waitForFunction(() => document.querySelector('.ts-toast').textContent.includes('草稿已保存到本機'));
  const writes = await page.evaluate(() => window.writes);
  assert.equal(writes.length, 2);
  assert.equal(writes[1][0], writes[0][1]);
  await page.reload();
  await ready();
  assert.equal(await page.locator(tintSelector).inputValue(), '#345678');
  console.log('等待中的手動保存會寫入最新修改，重整後可讀取');

  const second = await context.newPage();
  await second.goto('https://studio.test/#/studio');
  await second.waitForFunction(id => window.__warmthThemeStudio?.draft.id === id, draftId);
  await second.locator(tintSelector).fill('#445566');
  await second.locator(tintSelector).press('Tab');
  await second.locator('[data-action="save"]:visible').click();
  await second.waitForFunction(() => document.querySelector('.ts-toast').textContent.includes('草稿已保存到本機'));
  await editTint('#556677');
  await page.locator('[data-official]').first().click();
  await page.waitForFunction(() => document.querySelector('[data-save-state]').textContent === 'SAVE ERROR' && !window.__warmthThemeStudio.switching);
  assert.equal(await page.locator(tintSelector).inputValue(), '#556677');
  const conflict = await page.evaluate(async () => {
    const studio = window.__warmthThemeStudio;
    // 同一草稿可同時存有不同分頁的救援版本，只讀取發生衝突的這一份。
    const key = 'rescue:' + studio.draft.id + ':' + studio.autosaver.source;
    const record = await studio.repository.getRecovery(key);
    if (!record || record.document.id !== studio.draft.id) throw Error('衝突分頁的救援副本遺失');
    if (!(await studio.repository.listRescues()).some(row => row.key === key)) throw Error('復原面板找不到衝突副本');
    const durable = await studio.repository.getDraft(studio.draft.id);
    return [studio.draft.id, record.reason, studio.material(record.document).tint, studio.material(durable).tint];
  });
  assert.deepEqual(conflict, [draftId, 'CONFLICT', '#556677', '#445566']);
  console.log('跨分頁衝突會留在原稿，兩邊的色值可分別讀取');
  second.on('pageerror', error => errors.push(error.message));
  const packed = await second.evaluate(async () => {
    const { exportWarmthTheme } = await import('/theme-studio/package.mjs');
    const doc = { ...window.__warmthThemeStudio.draft, id: 'theme-package-qa', name: '封裝測試' };
    const bytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXxkAAAAASUVORK5CYII='), c => c.charCodeAt(0));
    const result = await exportWarmthTheme(doc, {
      assets: { 'assets/pixel.png': bytes }, license: 'QA license', minAppVersion: '1.2.3',
      notices: { 'licenses/pixel.txt': new TextEncoder().encode('像素授權') }
    });
    return { bytes: Array.from(result.bytes), asset: result.manifest.assets[0] };
  });
  await second.locator('[data-file]').setInputFiles({ name: 'pixel.warmththeme', mimeType: 'application/zip', buffer: Buffer.from(packed.bytes) });
  await second.locator('[data-confirm-import]').waitFor();
  assert.equal(await second.evaluate(() => window.__warmthThemeStudio.repository.getDraft('theme-package-qa')), null);
  await second.locator('[data-confirm-import]').click();
  await second.waitForFunction(() => window.__warmthThemeStudio.draft.id === 'theme-package-qa');
  await second.reload();
  await second.waitForFunction(() => window.__warmthThemeStudio?.draft.id === 'theme-package-qa');
  const downloadPromise = second.waitForEvent('download');
  await second.locator('[data-action="export"]:visible').click();
  const download = await downloadPromise;
  const bytes = await readFile(await download.path());
  const exported = await second.evaluate(async bytes => {
    const { inspectWarmthTheme } = await import('/theme-studio/package.mjs');
    const { manifest, notices } = await inspectWarmthTheme(Uint8Array.from(bytes));
    return [manifest.assets, manifest.license, manifest.minAppVersion, new TextDecoder().decode(notices['licenses/pixel.txt'])];
  }, Array.from(bytes));
  assert.deepEqual(exported, [[packed.asset], 'QA license', '1.2.3', '像素授權']);
  console.log('匯入預覽無寫入，重開後匯出的圖片與授權仍一致');

  const rollback = await second.evaluate(async bytes => {
    const { exportWarmthTheme, inspectWarmthTheme, importWarmthTheme } = await import('/theme-studio/package.mjs');
    const studio = window.__warmthThemeStudio;
    const original = await inspectWarmthTheme(Uint8Array.from(bytes));
    const updated = { ...original.document, name: '中斷的更新' };
    const assetBytes = new Uint8Array([...original.assets['assets/pixel.png'], 1]);
    const changed = await exportWarmthTheme(updated, { assets: { 'assets/changed.png': assetBytes } });
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(value, ...rest) {
      if (this.name === 'settings' && value.key === 'package:' + updated.id) throw new DOMException('模擬儲存空間不足', 'QuotaExceededError');
      return put.call(this, value, ...rest);
    };
    let code;
    try { await importWarmthTheme(studio.repository, changed.bytes, { confirmed: true, conflict: 'update' }); }
    catch (error) { code = error.code; }
    finally { IDBObjectStore.prototype.put = put; }
    const durable = await studio.repository.getDraft(updated.id);
    const options = await studio.repository.getPackageOptions(updated.id);
    const orphan = await studio.repository.getAsset(changed.manifest.assets[0].hash);
    return [code, durable.name, durable.revision === original.document.revision, Object.keys(options.assets), orphan == null];
  }, packed.bytes);
  assert.deepEqual(rollback, ['QUOTA', '封裝測試', true, ['assets/pixel.png'], true]);
  console.log('更新封裝途中失敗會回滾草稿、素材與清單');
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
