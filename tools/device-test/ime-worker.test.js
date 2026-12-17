/* 本機模擬 worker 的啟動、逾時與回覆順序，不用真實鍵盤或網路。 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const L = require('./ime-lib.js');
const src = fs.readFileSync(path.join(__dirname, '../../os/ime/hw.js'), 'utf8');

function lab(block) {
  let clock = 0;
  const timers = new Map(), workers = [];
  const setTimeout = (fn, ms) => { timers.set(++clock, { fn, ms }); return clock; };
  const clearTimeout = id => timers.delete(id);
  function expire(ms) {
    const job = Array.from(timers.values()).find(t => t.ms === ms);
    if (!job) throw new Error('未安排逾時 ' + ms);
    job.fn();
  }
  class Worker {
    constructor(url) {
      if (block === 'create') throw Error('CSP');
      this.url = url;
      this.messages = [];
      workers.push(this);
    }
    postMessage(msg) {
      if (msg.type === block) throw Error('clone failed');
      this.messages.push(msg);
    }
    post(data) { this.onmessage({ data }); }
    terminate() { this.dead = true; }
  }
  const env = { module: { exports: {} }, Worker, setTimeout, clearTimeout };
  vm.runInNewContext(src, env);
  // 佇列單元測試只用真實字庫的前 256 字。完整字庫的精準度另由 ime-hw.test.js 驗證。
  const {s} = L.data('hw');
  const engine = env.module.exports.background({s:{...s,code:s.code.subarray(0,256)}}, 'fixture.js');
  return { workers, timers, expire, engine };
}

module.exports = async function (t) {
  const one = [[[20, 100], [180, 102]]], two = [[[20, 60], [180, 62]], [[10, 150], [190, 152]]];
  const opt = { script: 'hant', limit: 3 };
  const result = (id, c) => ({type:'result', id, choices:[{c}]});
  t.section('背景手寫佇列');
  {
    const { workers, engine, timers, expire } = lab();
    const w = workers[0];
    t.eq(w.messages.map(x => x.type), ['open'], '字庫只載入一次');
    const a = engine.submit(one, opt), b = engine.submit(two, opt);
    a.cancel();
    t.eq(await a.result, null, '等待開機時能取消');
    w.post({type:'ready'});
    t.eq(w.messages.map(x => x.type), ['open','recognize'], '只送仍有效的筆跡');
    const c = engine.submit(one, opt);
    b.cancel();
    t.eq(await b.result, null, '已經傳出的任務也能取消');
    w.post(result(b.id, '二'));
    t.eq(w.messages.at(-1).id, c.id, '略過過時回覆，只處理最新任務');
    w.post(result(c.id, '一'));
    t.eq((await c.result)[0].c, '一', '接收正確編號的回覆');
    expire(90000);
    t.ok(w.dead, '閒置後釋放背景執行緒和快取');
    const d = engine.submit(two, opt), fresh = workers[1];
    t.ok(fresh && !fresh.dead, '再用時重建');
    w.post(result(d.id, '錯'));
    fresh.post({type:'ready'});
    fresh.post(result(d.id, '二'));
    t.eq((await d.result)[0].c, '二', '忽略前一個執行緒遲來的訊息');
    const active = engine.submit(one, opt), waiting = engine.submit(two, opt);
    engine.dispose();
    t.eq(await Promise.all([active.result, waiting.result]), [null, null], '切換帳號清除待辦與進行中筆跡');
    t.eq(await engine.submit(one, opt).result, null, '舊頁面不能重啟辨識器');
    t.ok(fresh.dead && !timers.size, '沒有留下執行緒或計時器');
  }
  for (const reason of ['create', 'open', 'recognize', 'timeout-open', 'timeout-run', 'messageerror', 'error', 'wrong-id']) {
    const {workers, timers, expire, engine} = lab(reason);
    const w = workers[0];
    const task = engine.submit(two, opt);
    if (reason === 'timeout-open') expire(4000);
    else if (w && !w.dead) {
      w.post({type:'ready'});
      if (reason === 'timeout-run') expire(2500);
      if (reason === 'messageerror') w.onmessageerror();
      if (reason === 'error') w.onerror({});
      if (reason === 'wrong-id') w.post(result(task.id + 1, '錯'));
    }
    t.eq((await task.result)[0].c, '二', reason + ' 可回到同步辨識');
    t.eq((await engine.submit(one, opt).result)[0].c, '一', reason + ' 下一次仍可用');
    engine.dispose();
    t.ok((!w || w.dead) && !timers.size && workers.length <= 1, reason + ' 不反覆重啟或留下計時器');
  }
};
