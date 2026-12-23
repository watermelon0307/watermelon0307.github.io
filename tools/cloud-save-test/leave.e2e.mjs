#!/usr/bin/env node
/* 離開頁面的那一刻，剛改的東西要存得到。
   頁面關掉時，還沒提交的 IndexedDB 交易會整筆取消；所以離開時補寫的那一筆，要在同一個工作裡就提交（IDBTransaction.commit），不能等成功事件回來。
   node tools/cloud-save-test/leave.e2e.mjs */
import assert from 'node:assert/strict';
import { start } from '../look-test/rig.mjs';
const r = await start({ chat: false }), { page } = r, base = new URL(page.url()).origin; page.setDefaultTimeout(60000);
const ready = () => page.waitForFunction(() => !window.__leaving && window.__yuwenLocal && window.WarmthOS && window.YWVecMemApp?.db, null, { polling: 50 });
const read = (k) => page.evaluate((k) => YWVecMemApp.db.getSetting(k, null), k);
try {
  await ready();
  // 一、pagehide 一派發完，那一筆就已經提交（不靠運氣：同一個工作裡就量得到）
  const now = await page.evaluate(() => {
    const seen = [], raw = IDBTransaction.prototype.commit;
    IDBTransaction.prototype.commit = function () { seen.push([...this.objectStoreNames].join() + ':' + this.mode); return raw.call(this); };
    YWVecMemApp.db.setSetting('test:leave', 'first'); dispatchEvent(new Event('pagehide'));
    IDBTransaction.prototype.commit = raw; return seen;
  });
  assert.ok(now.includes('files:readwrite'), '離開頁面時的補寫沒有在當下提交：' + JSON.stringify(now));
  console.log('✓ 離開頁面的事件結束前，補寫的那一筆已經提交');

  // 實際離頁有時到 pagehide 才寫已經太遲。不能彈確認視窗，取消導覽
  // 後改的資料也要跟上。記錄真正的 SQLite 寫入，連續事件不應重寫。
  const early = await page.evaluate(async () => {
    const db = YWVecMemApp.db, raw = db.raw;
    await window.__yuwenLocal.flush();
    const put = IDBObjectStore.prototype.put, flush = raw.flush;
    let writes = 0, calls = 0;
    IDBObjectStore.prototype.put = function (value, key) {
      if (key === raw.key && value instanceof Uint8Array) ++writes;
      return put.apply(this, arguments);
    };
    raw.flush = function () { ++calls; return flush.apply(this, arguments); };
    const navigating = () => dispatchEvent(new Event('beforeunload', { cancelable: true }));
    try {
      db.setSetting('test:before', 'first');
      const allowed = navigating(), started = writes;
      dispatchEvent(new Event('pagehide'));
      const both = writes;
      db.setSetting('test:before', 'newer');
      dispatchEvent(new Event('pagehide'));
      const last = writes;
      // Exercise a setting arriving after the last snapshot, while the
      // browser is still committing it. The old receipt cannot clear this.
      db.setSetting('test:late', 'queued');
      const late = navigating() && writes === last + 1;
      await window.__yuwenLocal.flush();
      // Boot tasks also write settings. A receipt covers only the snapshot
      // it began with. Any new edit must have its own working unload guard.
      for (let i = 0; i < 6 && (raw.changed || raw.pendingSave); i++) {
        const before = calls;
        if (!navigating() || calls !== before + 1) throw new Error('補寫尚未結束，離頁監聽已提前解除');
        await window.__yuwenLocal.flush();
      }
      const settled = !raw.changed && !raw.pendingSave && !raw.saveFailed;
      const done = calls;
      navigating();
      return { allowed, started, both, last, late, settled, clean: calls === done };
    } finally {
      IDBObjectStore.prototype.put = put;
      delete raw.flush;
    }
  });
  assert.deepEqual(early, { allowed: true, started: 1, both: 1, last: 2, late: true, settled: true, clean: true });
  console.log('✓ 提早提交、連續離頁事件不重寫、最後修改也寫入，存完移除監聽');

  // 二、真的離開。wait：改完隔多久離開（毫秒）；again：離開前一刻又改了一筆。
  //    超過 1MB 的存檔平常交給背景寫，離開時要由這一頁接手，而且不能排在舊的那份後面
  let n = 0;
  const leave = async (name, wait, again) => {
    const v = name + '#' + ++n;
    await page.evaluate(async ([v, wait, again, url]) => {
      const db = YWVecMemApp.db; db.setSetting('test:leave', v);
      if (wait) await new Promise((r) => setTimeout(r, wait));
      if (again) db.setSetting('test:again', v);
      window.__leaving = true; location.href = url;
    }, [v, wait, again, base + '/index.html?from=intro&leave=' + n]);
    await ready(); const why = name + '（改完 ' + wait + ' 毫秒離開' + (again ? '，離開前又改一筆' : '') + '）';
    assert.equal(await read('test:leave'), v, why + '：回來時不見了');
    assert.equal(await read('test:before'), 'newer', why + '：提早寫入的舊值蓋過後來的修改');
    assert.equal(await read('test:late'), 'queued', why + '：上一份快照之後新增的設定消失');
    if (again) assert.equal(await read('test:again'), v, why + '：最後那一筆不見了');
  };
  for (const [wait, again] of [[0, false], [0, true], [0, false], [40, false], [230, true]]) await leave('一般大小的存檔', wait, again);
  console.log('✓ 一般大小的存檔：改完馬上離開，回來都在');
  const big = 3e6;
  await page.evaluate((n) => { const a = new Uint32Array(16384); let s = ''; while (s.length < n) { crypto.getRandomValues(a); s += Array.from(a, (v) => v.toString(36)).join(''); } YWVecMemApp.db.setSetting('test:big', s.slice(0, n)); }, big);
  for (const [wait, again] of [[0, false], [230, true], [260, false], [320, true], [400, false], [700, true]]) await leave('超過 1MB 的存檔', wait, again);
  assert.equal(await page.evaluate(() => YWVecMemApp.db.getSetting('test:big', '').length), big, '大的那一筆也要完整');
  console.log('✓ 超過 1MB 的存檔：背景正在寫的時候離開，回來都在');
  // Chrome can discard even an explicitly committed transaction while
  // another writer still holds the store. Exercise that queue and use a
  // completion receipt, not a timeout, to detect an early navigation.
  const canWait = await page.evaluate(() => !!window.navigation && typeof NavigateEvent !== 'undefined');
  if (canWait) {
    const paths = [];
    // The app clears its query with history.replaceState after boot.
    // Only an actual top-level document request counts as a navigation.
    const observed = request => {
      if (request.isNavigationRequest() && request.frame() === page.mainFrame())
        paths.push(new URL(request.url()).searchParams.get('queued'));
    };
    page.on('request', observed);
    const prior = await page.evaluate(async url => {
      const db = YWVecMemApp.db, raw = db.raw;
      const put = IDBObjectStore.prototype.put, snapshot = raw.writeSnapshot;
      let handle, token, completed;
      IDBObjectStore.prototype.put = function (value, key) {
        if (key === raw.key) handle = this.transaction.db;
        return put.apply(this, arguments);
      };
      // Observe the real write receipt, for both the page and its worker.
      // A second IDB completion listener can run AFTER the app resumes
      // navigation. Register before the caller awaits the same promise.
      raw.writeSnapshot = function () {
        const step = token, receipt = snapshot.apply(this, arguments);
        if (step) receipt.then(ok => { if (ok === true) completed = step; }, () => {});
        return receipt;
      };
      window.addEventListener('pagehide', () => {
        sessionStorage.setItem('test:queued', completed || 'none');
      }, { once: true });
      db.setSetting('test:queued', 'start');
      await raw.flush();
      const before = history.length;
      const store = handle.transaction('files', 'readwrite').objectStore('files');
      let left = 36;
      const hold = () => { if (left-- > 0) store.getKey('test:unused').onsuccess = hold; };
      hold();
      sessionStorage.removeItem('test:queued');
      window.__leaving = true;
      token = 'first';
      db.setSetting('test:queued', token);
      location.assign(url+'first');
      token = 'second';
      db.setSetting('test:queued', token);
      location.replace(url+'last');
      token = 'last';
      db.setSetting('test:queued', token);
      history.replaceState(history.state, '', location.href);
      return before;
    }, base+'/index.html?from=intro&queued=');
    await ready();
    page.off('request', observed);
    assert.deepEqual(paths, ['last']);
    assert.equal(await page.evaluate(() => history.length), prior);
    assert.deepEqual(await page.evaluate(() => ({
      saved: YWVecMemApp.db.getSetting('test:queued', null),
      completedBeforeLeaving: sessionStorage.getItem('test:queued')
    })), { saved: 'last', completedBeforeLeaving: 'last' });
    console.log('✓ 交易排隊中再次改動和換頁，最後一次修改確定寫入才換頁，只執行最後一個目的地');
  }
  assert.deepEqual(r.errs, []); console.log('離開頁面時的存檔：通過');
} finally { await r.close(); }
