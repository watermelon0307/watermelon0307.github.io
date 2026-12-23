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
    if (again) assert.equal(await read('test:again'), v, why + '：最後那一筆不見了');
  };
  for (const [wait, again] of [[0, false], [0, true], [0, false], [40, false], [230, true]]) await leave('一般大小的存檔', wait, again);
  console.log('✓ 一般大小的存檔：改完馬上離開，回來都在');
  const big = 3e6;
  await page.evaluate((n) => { const a = new Uint32Array(16384); let s = ''; while (s.length < n) { crypto.getRandomValues(a); s += Array.from(a, (v) => v.toString(36)).join(''); } YWVecMemApp.db.setSetting('test:big', s.slice(0, n)); }, big);
  for (const [wait, again] of [[0, false], [230, true], [260, false], [320, true], [400, false], [700, true]]) await leave('超過 1MB 的存檔', wait, again);
  assert.equal(await page.evaluate(() => YWVecMemApp.db.getSetting('test:big', '').length), big, '大的那一筆也要完整');
  console.log('✓ 超過 1MB 的存檔：背景正在寫的時候離開，回來都在');
  assert.deepEqual(r.errs, []); console.log('離開頁面時的存檔：通過');
} finally { await r.close(); }
