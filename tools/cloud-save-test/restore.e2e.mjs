// 在獨立瀏覽器設定檔驗證真正的 IndexedDB 提交與回滾。
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { resolve, sep } from 'node:path';
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const browser = process.env.CHECK_WEBKIT==='1' ? await webkit.launch()
  : await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
console.log(browser.browserType().name(),browser.version());
try {
  const page = await browser.newPage({serviceWorkers: 'block'});
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://restore.test') return route.abort();
    const path = resolve(root, '.' + decodeURIComponent(url.pathname));
    if (!path.startsWith(resolve(root) + sep)) return route.abort();
    try { await route.fulfill({path}); }
    catch { await route.fulfill({status: 404, body: ''}); }
  });
  await page.addInitScript(() => {
    if(window!==top || Object.getOwnPropertyDescriptor(window,'YOWEN_AUTH_CONFIG')?.configurable===false)return;
    localStorage.setItem('warmth.intro.seen', '1');
    localStorage.setItem('warmth.intro.v2', '1');
    localStorage.setItem('yowen_session', JSON.stringify({id:'restore-test', login:'test', nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session', '1');
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get: () => ({}), set() {} });
  });
  const errors=[];
  page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
  await page.goto('http://restore.test/index.html?from=intro');
  const ready = () => page.waitForFunction(() => window.__yuwenLocal?.ok);
  await ready();
  await page.waitForFunction(()=>!!window.YWVecMemApp?.db);
  // 啟動工作會繼續更新主庫。用同一個 SQLite 實作和 IndexedDB 的獨立鍵，
  // 只量一次修改的共用提交，並保留主庫同時存檔、重載後讀回的驗證。
  const probePath='/restore-flush-test.sqlite';
  const saves=await page.evaluate(async path=>{
    const main=YWVecMemApp.db, db=new main.constructor(path), raw=db.raw, proto=IDBObjectStore.prototype;
    if (!raw.key || raw.key===main.raw.key) throw new Error('存檔測試未使用獨立資料庫');
    const put=proto.put, dump=raw.db.export;
    let fail=false, writes=0, exports=0;
    await raw.flush();
    proto.put=function(value,key){
      const req=put.call(this,value,key);
      if(key===raw.key){
        ++writes;
        if(fail) this.transaction.abort();
      }
      return req;
    };
    raw.db.export=function(){ ++exports; return dump.call(this); };
    try {
      const time=performance.now();
      for(let i=0;i<10;++i) await raw.flush();
      const clean={writes,exports,ms:+(performance.now()-time).toFixed(1)};
      exports=writes=0;
      db.setSetting('restore-verification',{step:1});
      const pending=[raw.flush(),raw.flush(),raw.flush()];
      main.setSetting('restore-verification',{step:1});
      await Promise.all([...pending,main.raw.flush()]);
      const shared={writes,exports};
      fail=true;
      db.setSetting('restore-verification',{step:2});
      let rejected=false;
      try { await raw.flush(); } catch { rejected=true; }
      const dirty=raw.changed && raw.saveFailed;
      fail=false;
      await raw.flush();
      const recovered=!raw.saveFailed && !raw.changed;
      // 尚未寫完時又修改同一庫，兩筆不同的快照都必須提交，最後一筆勝出。
      const retry={writes,exports};
      db.setSetting('in-flight',{step:1});
      const first=raw.flush();
      db.setSetting('in-flight',{step:2});
      await Promise.all([first,raw.flush()]);
      const successive={writes:writes-retry.writes,exports:exports-retry.exports};
      main.setSetting('restore-verification',{step:2});
      await main.raw.flush();
      // A forced save (e.g. pagehide / export) can arrive after the snapshot
      // and before the deferred IndexedDB write opens its transaction.
      db.setSetting('large','測'.repeat(400000));
      const old=raw.flush(true);
      const staged=typeof raw.submitSnapshot==='function';
      db.setSetting('large','latest');
      const count=writes,forced=raw.flush();
      const drained=writes-count;
      await Promise.all([old,forced]);
      // 新的快照匯不出來時，已經匯好、還沒寫的舊快照不能跟著丟掉。
      db.setSetting('large','舊'.repeat(400000));
      const kept=raw.flush(true), before=writes, counted=raw.db.export;
      db.setSetting('large','latest');
      raw.db.export=()=>{ throw new Error('export'); };
      let failed=false;
      try { await raw.flush(); } catch { failed=true; }
      raw.db.export=counted;
      await kept;
      const warned=()=>!!document.getElementById('yw-write-failure');
      const fallback={failed,writes:writes-before,changed:raw.changed,uncommitted:raw.saveFailed,
        warned:warned(),inMemory:db.getSetting('large')};
      await raw.flush();
      fallback.cleared=!warned()&&!raw.saveFailed&&!raw.changed;
      return {clean,shared,rejected,dirty,recovered,...retry,successive,staged,drained,fallback};
    } finally { proto.put=put; raw.db.export=dump; raw.close(); }
  },probePath);
  console.log('SQLite flush',JSON.stringify(saves));
  assert.equal(saves.clean.writes,0);
  assert.equal(saves.clean.exports,0);
  assert.deepEqual(saves.shared,{writes:1,exports:1});
  assert.ok(saves.rejected && saves.dirty && saves.recovered);
  assert.equal(saves.writes,3);
  assert.equal(saves.exports,3);
  assert.deepEqual(saves.successive,{writes:2,exports:2});
  assert.ok(saves.staged);
  // 強制存檔的當下（同一個工作）就寫好最新的一份。它已經包含還沒送出的舊快照，
  // 舊的不再先寫一次：離開頁面時，排在後面的那一筆會來不及。
  assert.equal(saves.drained,1);
  assert.deepEqual(saves.fallback,{failed:true,writes:1,changed:true,uncommitted:true,
    warned:true,inMemory:'latest',cleared:true});
  await page.evaluate(async () => {
    const local = window.__yuwenLocal;
    await local.put('/uploads/original', Uint8Array.of(17));
    await local.flush();
  });
  await page.goto('http://restore.test/index.html?from=intro');
  await ready();
  await page.waitForFunction(()=>!!window.YWVecMemApp?.db);
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.getSetting('restore-verification',{}).step),2);
  assert.deepEqual(await page.evaluate(async path=>{
    const db=new YWVecMemApp.db.constructor(path);
    try {
      return ['restore-verification','in-flight'].map(key=>db.getSetting(key,{}).step).concat(db.getSetting('large'));
    } finally { await db.raw.flush(); db.raw.close(); }
  },probePath),[2,2,'latest']);

  async function restore(mode) {
    return page.evaluate(async mode => {
      const local = window.__yuwenLocal;
      await local.flush();
      const files = new Map(local.files);
      files.delete('/uploads/original');
      files.set('/uploads/restored', Uint8Array.of(42));
      const put = IDBObjectStore.prototype.put;
      if (mode === 'corrupt') files.set(YWVecMemApp.db.raw.key, Uint8Array.of(0,1));
      const owner = new AbortController();
      if (mode === 'cancel-before') owner.abort();
      if (mode === 'abort' || mode === 'cancel-during') IDBObjectStore.prototype.put = function(value, key) {
        const request = put.call(this, value, key);
        if (key === '/uploads/restored') request.onsuccess = () => {
          if (mode === 'abort') this.transaction.abort();
          else owner.abort();
        };
        return request;
      };
      try { await local.restoreFiles(files, true, owner.signal); return 'committed'; }
      catch { return 'rejected'; }
      finally { IDBObjectStore.prototype.put = put; }
    }, mode);
  }
  for (const mode of ['corrupt', 'cancel-before', 'cancel-during', 'abort', 'valid']) {
    const success = mode === 'valid';
    assert.equal(await restore(mode), success ? 'committed' : 'rejected', mode);
    if (mode === 'abort' || mode === 'cancel-during') {
      await page.evaluate(() => window.__yuwenLocal.put('/uploads/after-abort', Uint8Array.of(63)));
    }
    await page.goto('http://restore.test/index.html?from=intro');
    await ready();
    const stored = await page.evaluate(() => {
      const files = window.__yuwenLocal.files;
      return [files.get('/uploads/original')?.[0], files.get('/uploads/restored')?.[0]];
    });
    assert.deepEqual(stored, success ? [undefined, 42] : [17, undefined], mode);
    console.log(mode + ' OK');
    if (mode === 'abort' || mode === 'cancel-during') {
      assert.equal(await page.evaluate(() => window.__yuwenLocal.files.get('/uploads/after-abort')?.[0]), 63);
    }
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
