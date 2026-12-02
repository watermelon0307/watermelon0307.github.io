/* 桌遊俱樂部＋桌遊工坊的 Node 測試執行器
 *
 *   node tools/boardgame-test/run.js            跑這個資料夾裡全部的 *.test.js
 *   node tools/boardgame-test/run.js engine     只跑檔名含 engine 的
 *   node tools/boardgame-test/run.js -v         每一段都列出來
 *
 * 一個測試檔長這樣（同步或 async 都可以）：
 *
 *   module.exports = function (t) {
 *     const BGEngine = t.load('os/bg-engine.js');      // 從倉庫根目錄 require
 *     t.section('重送');
 *     t.ok(條件, '失敗時要說的話');
 *     t.eq(實際, 應該, '說明');                         // 用 JSON 比
 *     t.throws(() => 做會丟錯的事, 'SEAT_COUNT', '說明'); // 第二個參數比 error.code 或訊息裡的字
 *   };
 *
 * 規則：測試裡不可以用 Math.random()、Date.now() 決定內容（計時除外）——要亂數就用 BGEngine.rng(種子)，失敗才重現得出來。
 * 全部通過 exit 0；有任何失敗或測試檔自己丟錯 exit 1。
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../..');
const args = process.argv.slice(2);
const verbose = args.indexOf('-v') >= 0 || args.indexOf('--verbose') >= 0;
const filters = args.filter((a) => a[0] !== '-');

const files = fs.readdirSync(__dirname).filter((f) => /\.test\.js$/.test(f)).sort()
  .filter((f) => !filters.length || filters.some((k) => f.indexOf(k) >= 0));

function makeT(file) {
  const st = { pass: 0, fail: 0, failures: [], section: '', sections: [] };
  const where = () => (st.section ? '〔' + st.section + '〕' : '');
  const t = {
    root: ROOT,
    /** 從倉庫根目錄載入模組（一般 script＋module.exports 的那種） */
    load(rel) { return require(path.join(ROOT, rel)); },
    section(name) { st.section = String(name); st.sections.push({ name: st.section, pass: 0, fail: 0 }); },
    ok(cond, msg) {
      const sec = st.sections[st.sections.length - 1];
      if (cond) { st.pass++; if (sec) sec.pass++; return true; }
      st.fail++; if (sec) sec.fail++;
      if (st.failures.length < 40) st.failures.push(where() + (msg || '（沒有說明）'));
      return false;
    },
    eq(a, b, msg) {
      const x = JSON.stringify(a), y = JSON.stringify(b);
      return t.ok(x === y, (msg || '') + '（得到 ' + String(x).slice(0, 200) + '，應為 ' + String(y).slice(0, 200) + '）');
    },
    throws(fn, want, msg) {
      try { fn(); } catch (e) {
        const hit = !want || e.code === want || String(e.message).indexOf(want) >= 0;
        return t.ok(hit, (msg || '') + '（丟的是 ' + (e.code || e.message) + '，應該是 ' + want + '）');
      }
      return t.ok(false, (msg || '') + '（應該丟錯，卻沒有）');
    },
    log(s) { if (verbose) console.log('    ' + s); },
    note(s) { console.log('    ' + s); },
    _st: st, file
  };
  return t;
}

(async function main() {
  if (!files.length) { console.log('沒有找到測試檔（' + __dirname + '/*.test.js）'); process.exit(filters.length ? 1 : 0); }
  let pass = 0, fail = 0, broken = 0;
  const t0 = Date.now();
  for (const f of files) {
    const t = makeT(f), s0 = Date.now();
    console.log('▸ ' + f);
    try {
      const mod = require(path.join(__dirname, f));
      if (typeof mod !== 'function') throw new Error('測試檔要 module.exports = function (t) { … }');
      await mod(t);
    } catch (e) {
      broken++;
      t._st.fail++;
      t._st.failures.push('測試檔丟出例外：' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n      ') : e));
    }
    const st = t._st;
    pass += st.pass; fail += st.fail;
    if (verbose) st.sections.forEach((s) => console.log('    ' + (s.fail ? '✘' : '✔') + ' ' + s.name + '：' + s.pass + ' 項' + (s.fail ? '，失敗 ' + s.fail + ' 項' : '')));
    console.log('  ' + (st.fail ? '✘' : '✔') + ' 通過 ' + st.pass + ' 項' + (st.fail ? '，失敗 ' + st.fail + ' 項' : '') + '（' + (Date.now() - s0) + ' ms）');
    st.failures.forEach((m) => console.log('    ✘ ' + m));
  }
  console.log('');
  console.log((fail ? '✘' : '✔') + ' 桌遊測試：' + files.length + ' 個檔案，通過 ' + pass + ' 項，失敗 ' + fail + ' 項' + (broken ? '（其中 ' + broken + ' 個檔案自己丟錯）' : '') + '，' + ((Date.now() - t0) / 1000).toFixed(1) + ' 秒');
  process.exit(fail ? 1 : 0);
})();
