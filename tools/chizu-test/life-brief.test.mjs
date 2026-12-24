// 生活這一組的工具：一句話選到工具之後，確認卡和搜尋列上的那一行說明（brief）要寫得出來。
// 規則回頭問（args 還缺東西）時 brief 也會被叫到：丟錯會讓搜尋列整個空掉，寫出「undefined」就是把程式的字給人看。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { withBrowser } from './browser.mjs';

// 規則會回頭問的幾句（args 是空的或只有一半），句子表裡不一定每一種都有
const MORE = ['把這個丟進靈感瓶', '丟進靈感瓶：這個', '把剛剛那個點子丟進靈感瓶', '更新帳戶餘額', '更新現金餘額', '刪掉訂閱', '改訂閱', '新增一個物件', '封一個時光膠囊', '記下看診結果'];
// 純 Node 把句子表全部問一遍。所有模組載進來之後會留著計時器，所以放在另一個程序裡跑，問完自己結束（和 say-node.test.mjs 同一個理由）
const child = `
import { readdirSync } from 'node:fs';
import { withSayNode } from ${JSON.stringify(new URL('./say-kit.mjs', import.meta.url).href)};
const MINE = new Set('ledger subs health wardrobe things garden pets home travel memories wishes mood bottle decide noise idcards contacts post objects vault history'.split(' '));
const dir = new URL(${JSON.stringify(new URL('./say/', import.meta.url).href)}), tables = await Promise.all(readdirSync(dir).filter((f) => f.endsWith('.mjs')).sort().map(async (f) => (await import(new URL(f, dir))).default));
const bad = [], seen = new Set();
await withSayNode(async () => {
  const { plan } = await import(${JSON.stringify(new URL('../../chizu/ai/rules.mjs', import.meta.url).href)});
  for (const s of [...${JSON.stringify(MORE)}, ...tables.flat().map((row) => row[0])]) {
    const p = (await plan(s))[0]; if (!p?.tool?.brief || !MINE.has(p.tool.module)) continue; seen.add(p.tool.name);
    let out; try { out = p.tool.brief(p.args); } catch (e) { out = '丟錯：' + e.message; }
    if (/丟錯|undefined|NaN|\\[object/.test(String(out ?? ''))) bad.push('「' + s + '」' + p.tool.name + ' → ' + out);
  }
});
console.log('RESULT ' + JSON.stringify({ bad, seen: [...seen] })); process.exit(0);
`;
const ask = (limit = 110000) => new Promise((done) => {
  const p = spawn(process.execPath, ['--input-type=module', '-e', child], { stdio: ['ignore', 'pipe', 'pipe'] }); let out = '';
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; }); const stop = setTimeout(() => p.kill('SIGKILL'), limit);
  p.on('close', (code) => { clearTimeout(stop); done({ code, out }); });
});

test('句子表裡選到生活這一組工具的每一句：那一行說明寫得出來，沒有 undefined', { timeout: 120000 }, async () => {
  const r = await ask(), line = r.out.split('\n').find((l) => l.startsWith('RESULT ')); assert.ok(line, `沒有問完（結束碼 ${r.code}）：${r.out.slice(-800)}`);
  const { bad, seen } = JSON.parse(line.slice(7)); assert.deepEqual(bad, []); for (const name of ['drop_idea', 'set_balance', 'create_object', 'create_capsule']) assert.ok(seen.includes(name), `有問到 ${name}`);
});

test('搜尋列：打一句沒說內容的話（規則會回頭問），搜尋列還在、「照這句話做」那一列的字是給人看的', { timeout: 120000 }, () => withBrowser(async ({ open }) => {
  const p = await open({ size: 'desktop', path: '/chizu/#/today' }); await p.waitForSelector('html[data-ready]', { state: 'attached', timeout: 60000 });
  await p.evaluate(async () => (await import('/chizu/shell/palette.mjs')).openPalette('')); const box = p.locator('input[role=combobox], .cz-sheet input, [role=dialog] input').first(); await box.waitFor();
  // 每一句等的字都和上一句的不一樣，等到的才是這一句的結果（上一句的那一列會多留一下）
  for (const [text, want] of [['把這個點子丟進靈感瓶：會唱歌的雨傘', '丟進靈感瓶\\s+丟進靈感瓶：會唱歌的雨傘'], ['把這個丟進靈感瓶', '丟進靈感瓶\\s+丟進靈感瓶\\s*$'], ['更新帳戶餘額', '更新帳戶餘額\\s+更新餘額\\s*$'], ['把剛剛那個點子丟進靈感瓶', '丟進靈感瓶\\s+丟進靈感瓶\\s*$']]) {
    // 「照這句話做」那一組要等規則算完才出現（「問我的筆記」那一列也會有同樣的字，不能拿來等）
    await box.fill(text); const got = await p.waitForFunction((w) => [...document.querySelectorAll('[role=listbox] section')].map((x) => x.innerText).find((x) => new RegExp('^\\s*照這句話做\\s+' + w).test(x)), want, { timeout: 20000 });
    const shown = await got.jsonValue(); assert.equal(await box.inputValue(), text, '輸入框還在，字沒有不見'); assert.doesNotMatch(shown, /undefined|NaN/, text);
  }
  assert.deepEqual(p.errors, []);
}));
