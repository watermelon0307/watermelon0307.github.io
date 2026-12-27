import test from 'node:test';
import assert from 'node:assert/strict';
import {mailProviders as services,receiptLetters,openReceiptLetter} from '../../chizu/modules/ledger/letters.mjs';

test('清單只要主旨和收到的時間，略過未挑選的附件、圖檔和追蹤網址',async()=>{
  const calls=[];
  const rows=await receiptLetters(services[0],async(path,q)=>{
    calls.push(q);
    if(!path)return {messages:Array.from({length:30},(_,i)=>({id:'id'+i}))};
    return {id:path.slice(1),internalDate:'1',payload:{headers:[{name:'subject',value:'收據\u202a'}]}};
  });
  assert.equal(rows.length,10);assert.equal(rows[0].title,'收據 ');
  assert.ok(calls.every(c=>!JSON.stringify(c).includes('body')));
  const part=(s,type='plain',extra)=>({...extra,mimeType:'text/'+type,body:{data:Buffer.from(s).toString('base64url')}});
  const msg=await openReceiptLetter(services[0],async()=>({id:'id2',payload:{mimeType:'multipart/mixed',
    parts:[part('附件','plain',{filename:'mail.txt'}),part('<h3>已付款</h3><p>總計 199</p><img src="https://example.org/a">','html')]}}),rows[2]);
  assert.match(msg,/已付款/);assert.doesNotMatch(msg,/附件|example/);
  await assert.rejects(()=>openReceiptLetter(services[0],()=>{}, {id:'../../docs'}));
  await assert.rejects(()=>openReceiptLetter(services[1],async()=>({id:'id1',body:{content:'其他信件'}}),rows[2]));
});
test('Outlook 只對選取的信件取得文字正文',async()=>{
  const rows=await receiptLetters(services[1],async(path,q)=>{
    assert.equal(q['$select'],'id,subject,receivedDateTime');return {value:[{id:'u1',subject:'收據'}]};
  });
  const result=await openReceiptLetter(services[1],async(path,q,options)=>{
    assert.equal(options.prefer,'outlook.body-content-type="text"');assert.equal(path,'/u1');
    return {id:'u1',body:{content:'實付金額 19\n> 上次'}};
  },rows[0]);
  assert.equal(result,'實付金額 19');
});
