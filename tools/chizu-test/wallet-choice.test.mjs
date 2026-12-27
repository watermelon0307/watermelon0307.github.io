import assert from 'node:assert/strict';
import {test} from 'node:test';
import {reconcile,stamp} from '../../chizu/modules/sync/reconcile.mjs';
import {chooseWallet,readChoices,pickChoices,finishChoice} from '../../chizu/modules/sync/wallet-choice.mjs';

const original={id:'expense_test',kind:'expense',amount:100,account:'account_cash',currency:'TWD',version:1,title:'雨傘'};
const id=original.id,change=patch=>({...original,...patch,version:2});
const local=change({amount:123,note:'這台修改'});
const remote=change({amount:198,account:'account_bank',currency:'CNY'});
const peer=change({amount:77,account:'account_wallet',currency:'JPY'});
const compare=(answer,others=[remote],scope='room')=>{
  const meta={[id]:{vv:{a:1},k:stamp(original)}};
  const base={[id]:[{vv:{a:1},o:original}]};
  const out=reconcile({
    meta,base,local:new Map([[id,local]]),me:'a',chooseWhole:chooseWallet(scope,answer),
    remotes:others.map((o,i)=>({name:'裝置'+i,id:'d'+i,items:[{id,vv:{a:1,['d'+i]:1},o}]}))
  });
  return {meta,out};
};
const review=(...args)=>{
  let notice;
  assert.throws(()=>compare(...args),err=>{
    notice=err.notice;
    assert.equal(JSON.stringify({...err}), '{"money":true,"notice":{}}');
    return !!notice&&err.money&&!err.message.includes('雨傘');
  });
  return notice;
};
test('錢包比對以整筆選擇，不會把甲的金額和乙的帳戶幣別混在一起',()=>{
  const notice=review();
  const group=readChoices(notice,'room').get(id);
  assert.deepEqual(group.map(x=>x.o.amount),[123,198]);
  assert.ok(group[0].local);
  assert.throws(()=>pickChoices(notice,'room',new Map()));
  const answer=pickChoices(notice,'room',new Map([[id,1]]));
  assert.equal(readChoices(notice,'room'),null);
  const {meta,out}=compare(answer);
  assert.deepEqual(out.put,[{...remote,version:3}]);
  assert.equal(out.conflicts[0].lost,local);
  assert.ok(meta[id].vv.a>2&&meta[id].vv.d0===1);
  finishChoice(answer);review(answer);
});
test('三台同時改過，顯示各自的完整版本。舊的答案不適用於新金額或新空間',()=>{
  const others=[remote,peer],notice=review(null,others);
  assert.equal(readChoices(notice,'elsewhere'),null);
  assert.equal(readChoices(notice,'room').get(id).length,3);
  const choose=pickChoices(notice,'room',new Map([[id,0]]));
  review(choose,others,'second');
  review(choose,[remote,{...peer,amount:203}]);
  const {out}=compare(choose,others);
  assert.deepEqual(out.put,[]);
  assert.deepEqual(out.conflicts.map(c=>c.lost),others);
});
test('內容一致或只有一邊更新時，不需要人再選一次',()=>{
  const {out}=compare(null,[local]);
  assert.deepEqual(out.put,[]);
  assert.deepEqual(out.conflicts,[]);
  const r=reconcile({meta:{},base:{},local:new Map(),me:'b',chooseWhole:chooseWallet('room'),
    remotes:[{items:[{id,vv:{a:1},o:original}]}]});
  assert.deepEqual(r.put,[original]);
});
