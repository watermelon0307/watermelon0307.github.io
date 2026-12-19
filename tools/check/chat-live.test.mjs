// 聊天室進場動效的記號（os/chat-live.js 的 known／fresh）：
//   1. 聊天被收到只剩最後一則、再打開時，整段舊訊息不會被當成新的再跑一次進場動效
//   2. 一路往上翻了幾千則之後，舊的記號會收回（看得出來的地方：很久以前翻過的那一頁再翻到時，跟第一次翻到一樣）
// 用法：node tools/check/chat-live.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../../os/chat-live.js', import.meta.url), 'utf8');

function boot() {
  let t = 1e6;
  const inst = {
    state: { who: 'yan', view: 'chat', threads: { yan: [] } },
    renderVals() { return { msgs: this.state.threads.yan.map(() => ({ theirs: true, csG: '' })) }; },
    setState() {},
  };
  const el = { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; } };
  const win = {
    WOS: { live: true, root: () => el, on() {}, toast() {}, adapt(name, fn) { if (name === 'Main') fn(inst); } },
    matchMedia: () => ({ matches: false }),
    localStorage: { getItem: () => null, setItem() {} },
    requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
    document: el, console,
    Date: class extends Date { static now() { return t; } },
  };
  win.window = win;
  vm.runInNewContext(src, win, { filename: 'os/chat-live.js' });
  return {
    // 畫一次，回傳這一次帶著進場動效的那幾則
    paint(list, dt) {
      t += dt;
      inst.state.threads.yan = list;
      const v = inst.renderVals();
      return list.filter((m, i) => /xm-rise/.test(v.msgs[i].csG)).map((m) => m.n);
    },
  };
}
const rows = (from, to) => { const o = []; for (let n = from; n <= to; n++) o.push({ n, id: 100000 + n, sid: 'm_' + n }); return o; };

let failed = 0;
function test(name, fn) {
  try { fn(); console.log('✓ ' + name); } catch (e) { failed++; console.log('✗ ' + name + ' ── ' + (e && e.message)); }
}

test('收到只剩最後一則、再打開：舊訊息不重跑進場動效', () => {
  const c = boot();
  assert.deepEqual(c.paint(rows(8941, 9000), 0), [], '第一次打開不跑動效');
  let oldest = 8941;
  for (let p = 0; p < 15; p++) { oldest -= 40; c.paint(rows(oldest, 9000), 700); c.paint(rows(oldest, 9000), 700); }   // 往上翻了 600 則
  // 停在上面就切去別的聊天，之後這一間被收到只剩最後一則（沒有先回到最新、沒有先收回到 60 則）
  assert.deepEqual(c.paint(rows(9000, 9000), 2000), [], '被收到只剩最後一則');
  assert.deepEqual(c.paint(rows(8941, 9000), 50), [], '再打開時這 60 則都看過，不該再升起來一次');
  assert.deepEqual(c.paint(rows(8941, 9001), 400), [9001], '新來的那一則照樣有動效');
});

test('翻過幾千則之後記號會收回：很久以前那一頁再翻到，跟第一次翻到一樣', () => {
  const c = boot();
  c.paint(rows(8941, 9000), 0);
  let oldest = 8941;
  for (let round = 0; round < 12; round++) {
    for (let p = 0; p < 10; p++) { oldest -= 40; c.paint(rows(oldest, 9000), 700); c.paint(rows(oldest, 9000), 700); }
    c.paint(rows(8941, 9000), 2000);
  }
  // 這時看過 4,860 則、畫面上 60 則：記號照畫面上這些重建
  assert.deepEqual(c.paint(rows(8941, 9000), 2000), [], '畫面上這些還是認得');
  const again = c.paint(rows(8901, 9000), 700);
  assert.equal(again.length, 40, '很久以前翻過的那一頁：記號已經收回，跟第一次翻到一樣有動效（沒收回的話這裡是 0）');
  assert.deepEqual(c.paint(rows(8901, 9001), 2000), [9001], '新訊息照樣只有它自己有動效');
});

console.log(failed ? failed + ' 項沒過' : '全部通過');
process.exit(failed ? 1 : 0);
