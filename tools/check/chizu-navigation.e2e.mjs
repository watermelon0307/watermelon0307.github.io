// 手機返回鍵先收起對話框，再依序回到原來的草稿與芝芝首頁。
// 用實際的 OS 與兩層 iframe，不能靠重新載入頁面來重建一樣的畫面。
import assert from 'node:assert/strict';
import { withAngel } from './angel-fixture.mjs';

await withAngel(async page => {
  const ready = () => page.waitForFunction(() =>
    !document.querySelector('.wos-moving') && history.state?.wos === WarmthOS.depth);
  const back = async () => { await ready(); await page.evaluate(() => WarmthOS.back()); };
  const stamp = await page.evaluate(() => performance.timeOrigin);
  await page.evaluate(() => WarmthOS.nav('Chizu.html#/notes?view=memo'));
  await page.waitForFunction(() => document.querySelector('.wos-win.top[data-page="Chizu"] iframe')
    ?.contentDocument?.querySelector('#ch-app iframe')?.contentDocument?.querySelector('.nt-memo input')?.clientHeight);
  const hub = page.frames().find(f => f.url().includes('/os/Chizu.html'));
  const inner = page.frames().find(f => f.url().includes('/chizu/index.html'));
  await ready();
  const quick = inner.getByRole('textbox', { name: '記一則備忘', exact: true });
  const entry = await inner.evaluate(() => [performance.timeOrigin, history.length]);
  assert.equal(await inner.evaluate(() => WOS.atEntry()), true);
  await quick.fill('還沒有送出的備忘');
  await inner.evaluate(async () => (await import('/chizu/core/router.mjs')).go('#/tasks'));
  await inner.waitForSelector('.p-tasks .ts-bar');
  await inner.evaluate(async () => {
    const { confirm } = await import('/chizu/core/ui/overlay.mjs');
    window.choice = 'pending';
    confirm({ title: '儲存測試', text: '現在儲存？' }).then(v => { window.choice = v || false; });
  });
  await inner.getByText('現在儲存？').waitFor();
  await back();
  await inner.waitForFunction(() => window.choice === false);
  assert.equal(await inner.evaluate(() => location.hash), '#/tasks');
  // 內部連結與網址片段都不該讓最上層視窗重建。
  await inner.evaluate(() => { location.hash = '#/today'; });
  await inner.waitForFunction(() => location.hash === '#/today');
  if (await inner.evaluate(() => !!window.navigation))
    assert.equal(await inner.evaluate(() => history.length), entry[1]);
  await back();
  await inner.waitForFunction(() => location.hash === '#/tasks');
  await page.evaluate(() => history.back());
  await quick.waitFor();
  await ready();
  assert.equal(await quick.inputValue(), '還沒有送出的備忘');
  assert.equal(await inner.evaluate(() => WOS.atEntry()), true);
  assert.equal(await inner.evaluate(() => performance.timeOrigin), entry[0]);
  assert.equal(await page.evaluate(() => performance.timeOrigin), stamp);
  // 點新捷徑，先前的返回路徑不應帶到新入口。
  await inner.evaluate(async () => (await import('/chizu/core/router.mjs')).go('#/tasks'));
  await inner.waitForFunction(() => !WOS.atEntry());
  await hub.evaluate(() => WOS.chizu.open('#/today'));
  await inner.waitForFunction(() => location.hash === '#/today' && WOS.atEntry());
  await back();
  await hub.waitForFunction(() => document.getElementById('ch-app').hidden);
  assert.equal(await page.evaluate(() => WarmthOS.depth), 1);
  await back();
  await page.waitForFunction(() => WarmthOS.depth === 0);
  assert.equal(await page.evaluate(() => performance.timeOrigin), stamp);
}, { width: 390, height: 844 }, undefined, { mobileTouch: true });
console.log('chizu navigation ok');
