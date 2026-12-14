import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const window = {}, calls = [];
let stored = '["old private query"]';
runInNewContext(readFileSync(new URL('../../yw-composer.js', import.meta.url), 'utf8'), {
  window, document: { addEventListener() {} },
  localStorage: { getItem: () => stored, setItem: (_,v) => { stored=v; } }
});
const run = text => window.ywChatCommand(text, {
  search: q => calls.push(q), memory: () => calls.push('memory'), model: () => calls.push('model')
}, () => {});
assert.equal(run('普通文字 /model'),false);
assert.equal(run('/mem'),'keep');
assert.equal(run('/model secret'),'keep');
assert.equal(run('/MODEL'),true);
assert.equal(run('/memory'),true);
assert.equal(run('/search 私人查詢'),true);
assert.equal(run('/model'),true);
assert.deepEqual(calls,['model','memory','私人查詢','model']);
assert.deepEqual(JSON.parse(stored),['model','search','memory']);
console.log('指令解析、參數、最近使用去重及隱私檢查通過');
