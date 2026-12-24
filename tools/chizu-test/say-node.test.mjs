// say-kit.mjs --node：不開瀏覽器試一句話會選到哪個工具。這條路是給人邊改規則邊試用的，要一直能用：
// 所有模組在 Node 載得進來（任何一個載不進來，它的工具就不出場，答案會悄悄變掉）、問得到答案、問完自己結束。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const kit = fileURLToPath(new URL('./say-kit.mjs', import.meta.url));
const ask = (args, limit = 50000) => new Promise((done) => {
  const t = Date.now(), p = spawn(process.execPath, [kit, ...args], { stdio: ['ignore', 'pipe', 'pipe'] }); let out = '';
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; }); const stop = setTimeout(() => p.kill('SIGKILL'), limit);
  p.on('close', (code) => { clearTimeout(stop); done({ code, out, ms: Date.now() - t }); });
});
const answer = (out, s) => out.split('\n')[out.split('\n').indexOf('▸ ' + s) + 1]?.trim() || '';

test('--node：選到的工具、參數、用意都答得出來，問完自己結束', { timeout: 60000 }, async () => {
  const r = await ask(['--node', '明天下午三點開會', '把買牛奶打勾', '牛奶多少錢', '今天天氣真好', '打開深色模式']);
  assert.equal(r.code, 0, r.out.slice(-800)); assert.doesNotMatch(r.out, /載不進來/);
  assert.match(answer(r.out, '明天下午三點開會'), /^create_event 0\.9\d* \{.*"title":"開會"/); assert.match(answer(r.out, '把買牛奶打勾'), /^complete_task 0\.9\d* \{"id":"task_/, '範例資料有放進去，找得到「買牛奶」');
  assert.equal(answer(r.out, '牛奶多少錢'), '沒有工具接，用意是 ask', '問句不是要做事'); assert.equal(answer(r.out, '今天天氣真好'), '沒有工具接，用意是 feel'); assert.match(answer(r.out, '打開深色模式'), /^change_look 0\.9\d* \{"mode":"dark"\}/, '設定模組的工具也在');
  assert.doesNotMatch(r.out, /^✗/m, '規則判斷沒有出錯');
});

test('--node --empty：不放範例資料，找不到東西的句子就不會亂接；沒給句子會說怎麼用', { timeout: 60000 }, async () => {
  const r = await ask(['--node', '--empty', '把買牛奶打勾', '買牛奶']); assert.equal(r.code, 0, r.out.slice(-800));
  assert.doesNotMatch(answer(r.out, '把買牛奶打勾'), /^complete_task 0\.9/, '沒有那件待辦，不能直接打勾'); assert.match(answer(r.out, '買牛奶'), /^(add_to_shopping|create_task) /);
  const none = await ask(['--node']); assert.equal(none.code, 1); assert.match(none.out, /用法/);
});

// 複查員、寫規則的人先讀的是 DEV.md，不是這支工具的檔頭：那裡沒寫，這條路就等於沒有
test('DEV.md 寫得到 --node 的用法，也說了哪些在 Node 不準', async () => {
  const { readFileSync } = await import('node:fs'), line = readFileSync(new URL('../../chizu/DEV.md', import.meta.url), 'utf8').split('\n').find((l) => l.includes('say-kit.mjs --node')) || '';
  assert.ok(line, 'DEV.md 沒有提到 say-kit.mjs --node'); assert.match(line, /不準/); assert.match(line, /say\.test\.mjs/, '要說以瀏覽器裡跑的 say.test.mjs 為準');
});
