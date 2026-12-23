// 隔離環境：在真正的頁面（有 CSP）裡跑，證明碰不到網路、儲存空間和頁面；錯誤有行號；停不下來的迴圈會被砍掉。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { withBrowser } from './browser.mjs';

const root = new URL('../../chizu/', import.meta.url), text = (p) => readFileSync(new URL(p, root), 'utf8');
const inPage = (fn, arg) => withBrowser(async ({ open }) => (await open({ path: '/chizu/' })).evaluate(fn, arg));

test('每個入口頁的 CSP 放行的就是現在這段啟動程式', () => {
  const boot = /export const BOOT = `([\s\S]*?)`;/.exec(text('core/sandbox.mjs'))[1], hash = `'sha256-${createHash('sha256').update(boot).digest('base64')}'`, pages = ['index.html', ...readdirSync(new URL('app/', root)).filter((f) => f.endsWith('.html')).map((f) => 'app/' + f)].filter((f) => text(f).includes('shell/main.mjs')); assert.ok(pages.length >= 3);
  for (const f of pages) { const rule = /script-src[^;"]*/.exec(text(f))[0]; assert.ok(rule.includes(hash), `chizu/${f} 的 script-src 要有 ${hash}`); assert.ok(!rule.includes("'unsafe-inline'"), `${f} 不可以放行全部的行內程式`); }
});

test('裡面碰不到：網路、儲存空間、頁面、別的分頁', async () => {
  // 開一個什麼都答應的伺服器，看有沒有任何請求真的送到
  const hits = [], server = createServer((q, r) => { hits.push(q.url); r.writeHead(200, { 'access-control-allow-origin': '*', 'content-type': 'text/javascript' }); r.end('export default 1'); }); await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const out = await inPage(async (leak) => {
    const { runSandboxed } = await import('/chizu/core/sandbox.mjs'); localStorage.setItem('secret', 'x'); const url = JSON.stringify(leak);
    const t = async (code) => { const r = await runSandboxed(`try { ${code} } catch (e) { return 'x ' + e.name; }`, { timeout: 8000 }); return r.ok ? r.value : r.error; };
    return {
      fetch: await t(`await fetch(${url}); return 'LEAK';`), xhr: await t(`const x = new XMLHttpRequest(); x.open('GET', ${url}, false); x.send(); return 'LEAK';`), ws: await t(`return await new Promise((ok) => { const w = new WebSocket(${url}.replace('http', 'ws')); w.onopen = () => ok('LEAK'); w.onerror = () => ok('x blocked'); });`), script: await t(`importScripts(${url}); return 'LEAK';`), module: await t(`await import(${url}); return 'LEAK';`),
      local: await t('return localStorage.getItem("secret");'), session: await t('return sessionStorage.length;'), idb: await t(`return await new Promise((ok, no) => { const r = indexedDB.open('chizu'); r.onsuccess = () => ok('LEAK'); r.onerror = () => no(r.error); });`), caches: await t(`await caches.open('x'); return 'LEAK';`), cookie: await t('return document.cookie;'), parent: await t('return parent.location.href;'), window: await t('return window.top.document.title;'),
      nested: await t(`const w = new Worker(URL.createObjectURL(new Blob(['fetch(' + JSON.stringify(${url}) + ').then(() => postMessage("LEAK"), (e) => postMessage("x " + e.name))']))); return await new Promise((ok) => { w.onmessage = (e) => ok(e.data); });`), beacon: await t(`return navigator.sendBeacon ? navigator.sendBeacon(${url}) && 'LEAK' : 'x none';`), source: await t(`return await new Promise((ok) => { const s = new EventSource(${url}); s.onopen = () => ok('LEAK'); s.onerror = () => ok('x blocked'); });`),
      origin: await t('return self.origin;'), main: await t('return typeof self.__main;'), here: [typeof window.__main, document.querySelectorAll('iframe[sandbox]').length], control: await fetch(leak).then((r) => r.ok)
    };
  }, `http://127.0.0.1:${server.address().port}/leak`); server.close(); server.closeAllConnections();
  for (const k of ['fetch', 'xhr', 'ws', 'script', 'module', 'local', 'session', 'idb', 'caches', 'cookie', 'parent', 'window', 'nested', 'beacon', 'source']) assert.match(String(out[k]), /^x /, `${k} 應該要被擋：${JSON.stringify(out[k])}`);
  assert.equal(out.origin, 'null'); assert.equal(out.main, 'undefined'); assert.deepEqual(out.here, ['undefined', 0], '跑完會收掉'); assert.equal(out.control, true); assert.deepEqual(hits, ['/leak'], '只有外面對照用的那一次真的送到');
});

test('結果、console、api、行號、逾時、停止、記憶體', async () => {
  const out = await inPage(async () => {
    const { runSandboxed: run } = await import('/chizu/core/sandbox.mjs'), out = {}, err = (r) => [r.ok, r.error?.kind, r.error?.line, r.error?.text], input = { list: [1, 2, 3], deep: { a: 1 } };
    const a = await run('input.deep.a = 9; console.log("總共", input.list.length, { a: 1n }); console.warn("小心"); return { sum: input.list.reduce((x, y) => x + y, 0), at: new Date(0), map: new Map([["k", 1]]) };', { input }); out.ok = [a.ok, a.value.sum, a.value.at.getTime(), a.value.map.get('k'), a.logs, input.deep.a];
    out.api = await run('const n = await api.add(2, 3); let bad; try { await api.nope(); } catch (e) { bad = e.message; } return [n, bad, typeof api.nope];', { api: { add: async (x, y) => { await new Promise((ok) => setTimeout(ok, 700)); return x + y; }, nope: () => { throw new Error('外面說不行'); } }, timeout: 500 }).then((r) => r.value || r.error);
    out.runtime = err(await run('const a = 1;\nconst b = null;\nreturn b.name;')); out.name = err(await run('\n\nreturn foo + 1;')); out.syntax = err(await run('const a = 1;\nconst b = = 2;\nreturn a;')); out.open = err(await run('if (true) {\n  return 1;')); out.net = err(await run('return await fetch("/x");'))[3]; const t0 = performance.now(); out.loop = err(await run('let i = 0;\nwhile (true) i++;', { timeout: 600 })); out.fast = performance.now() - t0 < 4000;
    const c = new AbortController(); setTimeout(() => c.abort(), 200); out.stop = err(await run('await new Promise(() => {});', { signal: c.signal })).slice(0, 2); out.memory = err(await run('return new Array(-1);', { memoryNote: '一次少一點。' })); out.fn = (await run('return { f() {}, a: 1 };')).value; out.weird = (await run('return input.a;', { input: { a: 1, f() {} } })).value; out.many = (await run('for (let i = 0; i < 900; i++) console.log(i); return 1;')).logs.length; out.still = document.title.length > 0; return out;
  });
  assert.deepEqual(out.ok, [true, 6, 0, 1, [{ level: 'log', text: '總共 3 {\n "a": "1n"\n}' }, { level: 'warn', text: '小心' }], 1]); assert.equal(out.api[0], 5, '等 api 的時間不算進程式的時間'); assert.equal(out.api[1], '外面說不行'); assert.equal(out.api[2], 'function');
  assert.deepEqual(out.runtime.slice(0, 3), [false, 'runtime', 3]); assert.match(out.runtime[3], /第 3 行要讀的東西是空的/); assert.deepEqual(out.name.slice(0, 3), [false, 'runtime', 3]); assert.match(out.name[3], /不存在的名稱：foo/); assert.deepEqual(out.syntax.slice(0, 3), [false, 'syntax', 2]); assert.equal(out.open[1], 'syntax'); assert.equal(out.open[2], 2); assert.match(out.open[3], /少了括號/);
  assert.match(out.net, /不能連/); assert.deepEqual(out.loop.slice(0, 2), [false, 'timeout']); assert.equal(out.fast, true); assert.deepEqual(out.stop, [false, 'stopped']); assert.deepEqual([out.memory[1], /一次少一點/.test(out.memory[3])], ['memory', true]); assert.deepEqual(out.fn, { a: 1 }); assert.equal(out.weird, 1); assert.equal(out.many, 501); assert.equal(out.still, true);
});
