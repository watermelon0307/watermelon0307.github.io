import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../../index.app.js', import.meta.url), 'utf8');
const ctx = {};
vm.runInNewContext(src.slice(src.indexOf('const ywErrK ='), src.indexOf('globalThis.YWErr =')) + '\nthis.errors = {ywErrOf,ywErrSay,ywErrMeta}',ctx);
const {ywErrOf,ywErrSay,ywErrMeta} = ctx.errors;
for (const [status,kind] of [[429,'rate'],[504,'timeout'],[503,'server']]) {
  const e = Object.assign(new Error('Bearer sample_token_12345'),{status, ywRelay:kind});
  const card = ywErrOf(e);
  assert.equal(card.kind,kind);
  assert.match(ywErrSay(e),/餘溫轉送服務/);
  assert.doesNotMatch(card.detail,/sample_token/);
  assert.equal(ywErrMeta(card,'test').retry.turnId,'test');
}
console.log('chat error cards ok');
