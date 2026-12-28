import assert from 'node:assert/strict';
import test from 'node:test';
import {memberIssue,safeFields,cycle,bankFields,statementOf,masked,scrubBankText,checkedLabel} from '../../chizu/modules/ledger/bank-model.mjs';

test('只保留銀行、卡別、尾號及提醒，拒絕把憑證寫在公開名稱',()=>{
  const b=bankFields('card',{issuer:'範例',last4:'０１２３',cvv:'example',otp:'example',auth:'x',number:'private'});
  assert.deepEqual(b,{issuer:'範例',last4:'0123',kind:'credit',remind:3});
  assert.equal(masked({bank:b},true),'•••• •••• •••• 0123');
  assert.throws(()=>bankFields('bank',{last4:'0'.repeat(12)}));
  assert.throws(()=>checkedLabel('餘溫 0000-0000-0000-0000'));
  assert.throws(()=>checkedLabel('CVV 000'));
  assert.equal(scrubBankText('驗證碼 000000，付款'),'••••，付款');
  assert.equal(scrubBankText('交易 2026-12-31'),'交易 2026-12-31');
});
test('月末週期不漂移、跨年、當天尚未關帳',()=>{
  assert.deepEqual(cycle({close:31,due:10},'2028-03-31'),{from:'2028-02-01',last:'2028-02-29',next:'2028-03-31',due:'2028-03-10'});
  assert.deepEqual(cycle({close:20,due:10},'2027-01-03'),{from:'2026-11-21',last:'2026-12-20',next:'2027-01-20',due:'2027-01-10'});
  assert.equal(cycle({close:25,due:31},'2027-02-27').due,'2027-02-28');
  assert.equal(cycle({close:20,due:0},'2027-01-03',2).due,null);
  assert.equal(cycle({close:0},'2027-01-03'),null);
});
test('已還款、退款抵扣、新刷卡、上期溢繳和手續費分開計',()=>{
  const a={close:20,due:10,currency:'CNY'},date='2026-12-26';
  const rows=[
    {date:'2026-12-18',value:-1500,type:'out'},{date:'2026-12-19',value:-15,type:'out',fee:true},
    {date:'2026-12-20',value:15,type:'in'},{date:'2026-12-21',value:1000,type:'move'},
    {date:'2026-12-22',value:100,type:'in'},{date:'2026-12-26',value:-320,type:'out'},
    {date:'2026-12-27',value:-62,type:'out'}];
  const b=statementOf(a,date,-1500,rows);
  assert.deepEqual([b.purchases,b.fees,b.refunds,b.owed,b.left,b.fresh,b.now,b.paid,b.credits],[1515,15,15,1500,400,320,720,1000,100]);
  const c=statementOf(a,date,-900,rows);
  assert.deepEqual([c.left,c.fresh,c.now],[0,120,120]);
});

import {walletRecord} from '../../chizu/modules/ledger/account-fields.mjs';
test('備份缺少照片長寬比時，保留安全的取景值，不擴充舊卡欄位',()=>{
  const img='blob_'+'A'.repeat(26);
  const restore=look=>walletRecord({kind:'account',type:'bank',title:'舊卡',look:{img,...look}}).look;
  assert.deepEqual(restore({}),{img});
  assert.deepEqual(restore({ratio:0,zoom:1.5,x:8,y:26,turn:3,mirror:true,draft:'secret'}),
    {img,zoom:1.5,x:8,y:26,turn:3,mirror:true});
  assert.deepEqual(restore({x:9999,y:-100,zoom:88,turn:-2,mirror:1,ratio:'2'}),
    {img,x:100,y:0,zoom:4});
});
test('舊版卡片資料僅保留允許的欄位、取景及對帳紀錄',()=>{
  const img='blob_'+'A'.repeat(26),id='account_'+'K'.repeat(26);
  const rec=walletRecord({kind:'account',id,type:'card',cardGroup:id,title:'薪資卡',hide:true,currency:'CNY',start:26,
    checks:[{at:'2026-12-21',real:100,diff:10,otp:'secret'}],pan:'secret',cvv:'secret',
    props:{password:'secret'},look:{img,finish:'foil',ratio:2,x:20,y:70,zoom:2,draft:'secret'},
    bank:{issuer:'第一銀行',last4:'0352',remind:0,password:'secret',cvv:'secret'}});
  assert.doesNotMatch(JSON.stringify(rec),/secret/);
  assert.equal(rec.cardGroup,id);
  assert.deepEqual(rec.bank,{issuer:'第一銀行',kind:'credit',last4:'0352',remind:0});
  assert.equal(rec.start,26);assert.equal(rec.hide,true);
  assert.deepEqual(rec.look,{img,finish:'foil',ratio:2,x:20,y:70,zoom:2});
  assert.deepEqual(rec.checks,[{at:'2026-12-21',real:100,diff:10}]);
  assert.throws(()=>walletRecord({...rec,bank:{last4:'0'.repeat(16)}}),/尾號/);
  assert.throws(()=>walletRecord({...rec,title:'卡片 '+'0'.repeat(16)}),/卡號/);
  assert.deepEqual(walletRecord({kind:'moneyorder',photos:[img,'https://example.com/f.png']} ).photos,[img]);
  assert.equal(walletRecord({kind:'expense',receipt:'http://example.org/'}).receipt,null);
});


test('交易附帶欄位不保留付款憑證，備份仍能還原交易參照和成本統計',()=>{
  const rid='0011223344556677';
  const data={kind:'expense',title:'學習材料',amount:120,reference:rid,orderRef:rid,
    note:'付款簡訊驗證碼 012345，已核對',cardNumber:rid,meta:{card:{number:rid,last4:'6677'},
      bank_password:'skip',smsCode:'skip',nested:[{ＣＶＶ２:'skip','完整卡號':rid,'簡訊驗證碼':'skip'}]},cost:{tokens:130,model:'type-2'}};
  const clean=walletRecord(data);
  assert.equal(data.cardNumber,rid);
  assert.ok(!('cardNumber' in clean));
  assert.deepEqual(clean.meta,{card:{last4:'6677'},nested:[{}]});
  assert.equal(clean.note,'付款••••，已核對');
  assert.equal(clean.reference,rid);
  assert.equal(clean.orderRef,rid);
  assert.deepEqual(clean.cost,data.cost);
  assert.throws(()=>checkedLabel('0000\u00a00000\u200b0000－0000'));
  assert.throws(()=>checkedLabel('verification code 012345'));
  assert.equal(scrubBankText('卡號 0000 0000 0000 0000 運費'),'卡號 •••• 運費');
});

test('手帳與分帳擋下卡號及驗證資料，保留正常稱呼和原本的文字',()=>{
  for(const name of ['__proto__','cvv','PIN','我','me','1234 5678 0000','驗證碼 000000','constructor']){
    assert.ok(memberIssue(name,[],true),name);
  }
  assert.equal(memberIssue('PIN',[],false),'');
  assert.equal(memberIssue('水滴',[],true),'');
  assert.ok(memberIssue('水滴',['水滴'],true));
  const original={title:'１２月旅行',name:'甲',parts:{水滴:3,me:1},stories:[
    {text:'ＣＶＶ ０００',place:'卡號 0000 0000 0000 0000',pin:'0000'}],
    items:[{name:'銀行密碼 000000'}],tags:['旅行','SMS code 000000'],pin:'0000'};
  const data=safeFields(original,{backup:true});
  assert.equal(data.title,original.title);
  assert.equal(data.stories[0].place,'卡號 ••••');
  assert.deepEqual(data.parts,original.parts);
  assert.ok(!JSON.stringify(data).match(/000|０００/));
  assert.throws(()=>safeFields({parts:{OTP:3,me:2}}),/稱呼/);
  assert.throws(()=>safeFields({payments:{'0000 0000 0000':300}}),/卡號/);
});
