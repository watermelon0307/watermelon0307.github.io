// Run against the real editor and IndexedDB in an isolated browser profile.
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
import { resolve, sep } from 'node:path';
import { readFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
const errors = [];
const url = 'http://drawing.test/os/Paint.html#nohome';
let passed = 0;
function check(ok, msg) { assert.ok(ok, msg); console.log('✓', msg); passed++; }
await ctx.route('**/*', async route => {
  const u = new URL(route.request().url());
  const path = resolve(root, '.' + decodeURIComponent(u.pathname));
  if (u.hostname !== 'drawing.test' || !path.startsWith(resolve(root) + sep)) return route.abort();
  try { await readFile(path); return await route.fulfill({ path }); }
  catch { return route.fulfill({ status: 404, body: '' }); }
});
async function tab(memoryOnly = false) {
  const page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  page.on('pageerror', e => { console.error(e.message); errors.push(e); });
  await page.addInitScript(mem => {
    localStorage.setItem('pm-gview', '"grid"');
    if (mem) {
      const open = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function(name, ...args) {
        if (name.startsWith('lumina-art-studio')) throw Error('storage disabled');
        return open.call(this, name, ...args);
      };
    }
  }, memoryOnly);
  await page.goto(url);
  await page.waitForFunction(() => typeof SCREEN !== 'undefined' && SCREEN === 'gallery' && $('g-store').textContent);
  return page;
}
async function newWork(p, kind = 'illust'){
  await p.evaluate(async k => {
    openNew(k);
    $('nw-name').value = '雨天';
    $('nw-w').value = $('nw-h').value = '480';
    await createFromDlg();
  }, kind);
  await p.waitForSelector('#studio:visible');
  return p.evaluate(() => PCUR.id);
}
const countStrokes = (p, id) => p.evaluate(async key => (await STORE.data(key)).strokes.length, id);
async function stroke(p){
  const box = await p.locator('#wc').boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + 42, y + 22, { steps: 10 });
  await p.mouse.up();
}
try {
  const p = await tab();
  const id = await newWork(p);
  check(await p.evaluate(() => $('pe-save').dataset.state === 'waiting'), '新畫布等待儲存');
  await stroke(p);
  await p.waitForSelector('#pe-save[data-state=saved]');
  check(await countStrokes(p,id) === 1, '手機畫布首筆寫入本機');
  await stroke(p);
  await p.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    window.undoFailure = () => IDBObjectStore.prototype.put = put;
    IDBObjectStore.prototype.put = function(value, key) {
      const r = put.apply(this, arguments);
      if (key === PCUR?.id && this.name === 'data') this.transaction.abort();
      return r;
    };
  });
  await p.click('#pe-home');
  await p.waitForSelector('#pe-save[data-state=failed]');
  check(await p.isVisible('#studio') && await countStrokes(p,id) === 1, '交易中斷保留原作與編輯頁');
  check(await p.evaluate(async () => !(await STORE.get(PCUR.id + ':paint-prev')) && !(await STORE.meta(PCUR.id)).paintPrevious), '失敗時版本和索引同時回滾');
  if (process.env.PAINT_SHOT) await p.screenshot({path:process.env.PAINT_SHOT});
  await p.evaluate(() => dupCurrentWork());
  check(await p.evaluate(async () => (await STORE.all()).length === 1), '存檔失敗禁止複製舊畫布');
  await p.click('#pe-backup');
  check(await p.evaluate(async () => JSON.parse(await vBlob.text()).data.strokes.length === 2), '可直接備份尚未寫入的畫布');
  await p.click('#vclose');
  await p.evaluate(() => undoFailure());
  await p.click('#pe-retry');
  await p.waitForSelector('#pe-save[data-state=saved]');
  check(await countStrokes(p,id) === 2, '重試取得當前畫布');
  check(await p.evaluate(async () => {
    const old = serialize;
    serialize = () => { throw Error('broken'); };
    const result = await saveNow();
    serialize = old;
    return result === false && !saving && await saveNow();
  }), '序列化同步失敗可重試');
  await p.click('#pe-home');
  await p.reload();
  await p.waitForSelector('.gmore');
  const restore = async () => {
    await p.locator('.gcard').filter({has:p.locator('.gopen[aria-label="打開「雨天」"]')}).locator('.gmore').click();
    await p.getByRole('menuitem',{name:'復原上一版畫布'}).click();
    await p.click('#askok');
    await p.waitForFunction(() => $('gtoast').textContent.includes('原作已保留'));
  };
  await restore();
  const copy = await p.evaluate(async key => (await STORE.get(key + ':paint-prev')).copyId, id);
  check(copy !== id && await countStrokes(p,copy) === 1 && await countStrokes(p,id) === 2, '重載後作品選單可復原上一版，原作不變');
  await p.evaluate(() => $('gtoast').textContent = '');
  await restore();
  check(await p.evaluate(async () => (await STORE.all()).length === 2), '再次復原不重複建立副本');
  await p.evaluate(async key => {
    const prev = await STORE.get(key + ':paint-prev');
    prev.data.strokes[0].c = 'damaged';
    await STORE.put(key + ':paint-prev', prev);
    await recoverPainting(await STORE.meta(key));
  },id);
  check((await p.textContent('#gtoast')).includes('校驗失敗'), '損壞快照拒絕復原');
  await p.evaluate(key => openWork(key),id);
  check(await p.evaluate(() => serialize().strokes.length === 2), '原作重開有完整筆跡');
  await p.evaluate(() => saveNow());
  const other = await tab();
  await other.evaluate(key => openWork(key),id);
  await stroke(other);
  await other.evaluate(() => saveNow());
  await stroke(p);
  check(!await p.evaluate(() => goHome()) && await p.isVisible('#pe-save[data-state=conflict]') && await countStrokes(p,id) === 3, '過期分頁無法覆寫新版本');
  await p.click('#pe-leave');
  await p.click('#askno');
  check(await p.isVisible('#studio'), '取消放棄仍保留編輯頁');
  await p.click('#pe-leave');
  await p.click('#askok');
  await p.waitForSelector('#gallery:visible');
  check(await countStrokes(p,id) === 3, '確認放棄只關閉衝突分頁內的編輯');
  await other.evaluate(() => goHome());
  await other.evaluate(async key => {
    const data = await STORE.data(key);
    data.strokes[0].c = 'broken';
    await STORE.put(key, data);
    await openWork(key);
  },id);
  check(await other.isVisible('#gallery') && await countStrokes(p,id) === 3, '原作損壞不開空白畫布覆寫');
  await other.evaluate(async key => pmPurge(await STORE.meta(key),true),id);
  check(await p.evaluate(async key => !await STORE.get(key + ':paint-prev'),id), '永久刪除連同上一版清除');
  const animation = await newWork(other, 'anim');
  await stroke(other);
  check(await other.evaluate(async () => {
    const base = commitPaint;
    let delayed = false;
    commitPaint = async (...args) => {
      if (!delayed) {
        delayed = true;
        doc.frames.push(blank());
        doc.idx = 1;
        docChanged();
      }
      return base(...args);
    };
    const ok = await goHome();
    commitPaint = base;
    return ok;
  }) && await other.evaluate(async key => (await STORE.data(key)).frames.length === 2 &&
    (await STORE.get(key + ':paint-prev')).data.frames.length === 1, animation),
  '儲存期間增加動畫幀會排入下一次交易，離開前存完兩幀');
  const mem = await tab(true);
  await newWork(mem, 'anim');
  await mem.evaluate(() => saveNow());
  check(await mem.isVisible('#pe-save[data-state=memory]') && await mem.isVisible('#pe-backup'), '本機資料庫不可用時提示備份');
  check(!errors.length, '沒有頁面錯誤');
  console.log(passed + ' 項通過');
} finally { await browser.close(); }
