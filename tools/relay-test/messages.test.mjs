import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../../index.app.js', import.meta.url), 'utf8');
const ctx = {};
vm.runInNewContext(src.slice(src.indexOf('class GC extends Error'),src.indexOf('class QdA {'))+
  src.slice(src.indexOf('const ywErrK ='), src.indexOf('globalThis.YWErr =')) +
  '\nthis.errors = {cl,ywErrOf,ywErrSay,ywErrMeta}',ctx);
const {cl,ywErrOf,ywErrSay,ywErrMeta} = ctx.errors;
for (const [status,kind] of [[429,'rate'],[504,'timeout'],[503,'server']]) {
  const e = Object.assign(new Error('Bearer sample_token_12345'),{status, ywRelay:kind});
  const card = ywErrOf(e);
  assert.equal(card.kind,kind);
  assert.match(ywErrSay(e),/餘溫轉送服務/);
  assert.doesNotMatch(card.detail,/sample_token/);
  assert.equal(ywErrMeta(card,'test').retry.turnId,'test');
}
console.log('chat error cards ok');
for(const [code,message,billing] of [
  ['billing_unknown','暫時無法確認扣款'],
  ['upstream_timeout','官方模型回應逾時','pending'],
  ['upstream_unavailable','退回金額或額度尚待確認，請查看交易紀錄'],
  ['flow_unsettled','交易待核對'],
  ['charge_conflict','交易編號不符'],
  ['charge_reuse','這則訊息已達重送上限'],
]){
  for(const [ledger,action] of [[undefined,'ledger'],['quota','quota'],['coins','ledger'],['invalid','ledger']]){
    const error=cl(503,JSON.stringify({error:{code,message},warmth:{err:{billing,ledger}}}));
    const card=ywErrOf(error,{official:true});
    assert.equal(card.kind,code.startsWith('charge_')?'charge_conflict':'billing_pending',code);
    assert.deepEqual([...card.acts],[action]);
    assert.equal(ywErrMeta(card,'test').retry,undefined);
    assert.doesNotMatch(card.hint+ywErrSay(error),/沒有扣點|已退回|按重試/);
  }
}
for(const [billing,phrase] of [['refunded',/已退回/],['reused',/未新增扣款/]]){
  const error=cl(503,JSON.stringify({error:{code:'upstream_unavailable',message:'上游暫時無法使用'},warmth:{err:{billing}}}));
  const card=ywErrOf(error,{official:true});
  assert.match(card.hint,phrase);
  assert.ok(card.acts.includes('retry'));
}
for(const code of ['server','upstream_timeout','upstream_auth','upstream_unavailable','upstream_invalid']){
  const card=ywErrOf(cl(503,JSON.stringify({error:{code,message:'模型回應中斷'}})),{official:true});
  assert.doesNotMatch(card.hint,/沒有扣點|已退回/);
}
console.log('✓ 只有確認收到的交易結果才顯示退款，待確認與編號衝突只提供查閱明細');
