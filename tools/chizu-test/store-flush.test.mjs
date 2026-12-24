// 資料層的 flush()：回來時東西要真的寫進去了；寫不進去要回 false，等的人才知道。純 Node（沒有 IndexedDB 時資料層用記憶體，這裡把「寫」換成慢的、會失敗的）。
// 以前：好幾個地方同時等時，後醒的那個看到「沒東西要寫」就回去了，其實那一批還在寫；寫失敗也照樣回來，收下別台東西的人就記成「已經收進去」。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

const warn = console.warn; console.warn = () => {};                                 // Node 沒有 IndexedDB，資料層會說一聲「改用暫存」
const { db } = await import('../../chizu/core/db.mjs'), { store, flush, saveState, ready } = await import('../../chizu/core/store.mjs'), { stored, appLocal } = await import('../../chizu/sync/local.mjs');
await ready; console.warn = warn;

const real = db.write.bind(db), rest = (ms) => new Promise((ok) => setTimeout(ok, ms)); let fail = false, writes = 0;
db.write = async (table, rows = [], dels = []) => { if (table !== 'objects') return real(table, rows, dels); writes++; await rest(40); if (fail) throw Object.assign(new Error('空間滿了'), { name: 'QuotaExceededError' }); return real(table, rows, dels); };
const onDisk = async (id) => (await db.all('objects')).some((o) => o.id === id);
after(async () => { fail = false; await flush(); db.write = real; });                // 寫失敗後有一個 8 秒後再試的計時：最後存成功一次把它收掉，檔案才會馬上結束

test('好幾個地方同時等：每一個回來時，當下還沒寫的都已經寫進去', async () => {
  const a = store.create('note', { title: '甲' }), first = flush();                 // 第一批正在寫
  const b = store.create('note', { title: '乙：別台給的，只有這一份' });
  const got = [], wait = (name) => flush().then(async (ok) => { got.push([name, ok, await onDisk(b.id)]); });
  await Promise.all([wait('先到的'), wait('後到的'), wait('第三個'), first]);
  assert.deepEqual(got.map(([, ok, there]) => [ok, there]), [[true, true], [true, true], [true, true]], JSON.stringify(got));
  assert.equal(await onDisk(a.id), true); assert.equal(saveState.peek(), 'saved');
});

test('等的時候又有新的修改：後面那個 flush() 也會等到它寫完', async () => {
  const a = store.create('note', { title: '丙' }), first = flush(), second = flush();
  await rest(10); const late = store.create('note', { title: '丁：第一批已經在寫了才進來' }), third = flush();
  assert.equal(await third, true); assert.equal(await onDisk(late.id), true, '第三個回來時丁已經在資料庫裡');
  assert.deepEqual([await first, await second, await onDisk(a.id)], [true, true, true]);
});

test('沒有東西要寫：馬上回 true，不會多寫一次', async () => {
  const n = writes; assert.equal(await flush(), true); assert.equal(writes, n); assert.equal(saveState.peek(), 'saved');
});

test('寫不進去：不丟錯、回 false、狀態是 error、東西留著之後再試；空間回來後存得進去', async () => {
  const seen = [], off = store.on((e) => { if (e.type === 'save-error') seen.push(e.error.name); });
  fail = true; const c = store.create('note', { title: '戊' });
  assert.equal(await flush(), false); assert.equal(saveState.peek(), 'error'); assert.equal(await onDisk(c.id), false); assert.deepEqual(seen, ['QuotaExceededError']);
  // 一個正在寫（會失敗）、兩個在等：等的人接著再試，還是不行就一樣回 false，不能因為「前面那個已經回來了」就當成存好
  store.update(c.id, { title: '戊（改過）' }); const all = await Promise.all([flush(), flush(), flush()]); assert.deepEqual(all, [false, false, false]); assert.equal(saveState.peek(), 'error');
  fail = false; assert.equal(await flush(), true); assert.equal(saveState.peek(), 'saved'); assert.equal((await db.all('objects')).find((o) => o.id === c.id)?.title, '戊（改過）'); off();
});

test('刪除沒寫成、同一個東西這時又被放回來：之後存的是放回來的那一份，不會被舊的刪除蓋掉', async () => {
  const o = store.create('note', { title: '己' }); assert.equal(await flush(), true); assert.equal(await onDisk(o.id), true);
  fail = true; const gone = store.destroy(o.id); await rest(10);                     // 刪除正在寫（會失敗）
  store.importRaw([{ ...o, title: '己（同步又帶回來）' }], { overwrite: true }); await gone;
  fail = false; assert.equal(await flush(), true); assert.equal(store.peek(o.id)?.title, '己（同步又帶回來）'); assert.equal((await db.all('objects')).find((x) => x.id === o.id)?.title, '己（同步又帶回來）');
});

test('同步與匯入要「這台存好」才往下記：寫不進去時是一個說得清楚的錯誤，不是當作成功', async () => {
  fail = true; store.create('note', { title: '庚：別台同步來的' });
  const e = await appLocal.flush().then(() => null, (x) => x); assert.equal(e?.code, 'full'); assert.match(e.message, /空間不夠/); assert.ok(e.steps.length >= 2); assert.match(e.steps.at(-1), /再同步一次/);
  const e2 = await stored('匯入').then(() => null, (x) => x); assert.match(e2?.steps.at(-1) || '', /再匯入一次/);
  fail = false; assert.equal(await appLocal.flush(), undefined); assert.equal(saveState.peek(), 'saved');
});
