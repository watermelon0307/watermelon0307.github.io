import test from 'node:test';
import assert from 'node:assert/strict';
import {candidates,notificationRow as row,ttl} from '../../chizu/modules/ledger/notice-model.mjs';

test('完成付款必須金額唯一且幣別明確，商家限明確標示的欄位',()=>{
  assert.deepEqual(row('支付成功 NT$ 65\n商家：紙本書店','TWD'),{type:'out',title:'紙本書店',shop:'紙本書店',amount:65,currency:'TWD'});
  assert.equal(row('You paid US$ 12.40','TWD').amount,12.4);
  assert.equal(row('已支付 12.40 元','CNY').currency,'CNY');
  assert.equal(row('支付成功\n支付金额：RMB 168.75','TWD').currency,'CNY');
  assert.equal(row('已消費 66元','TWD').shop,'');
  for(const t of ['請付款 500 元','付款金額 66元','信用卡帳號 4141 1234 0000 7777 已支付100元',
    '已付款 NT$500 OTP: 7777','已付款 NT$500，待付款','已付款 US$ 22 已退款','支付成功 ¥ 2.00','轉帳成功 已付款 NT$200',
    '付款成功 NT$ 120 已支付 NT$ 200','付款成功 微信驗證碼 88922','已扣款 NT$55.4','已付款 20元 收款成功','支付成功 300元 https://example.com'])assert.equal(row(t,'TWD'),null,t);
});
test('單一來源、限定近一天、同一通知只取一次、捨棄原文',()=>{
  const now=Date.parse('2026-12-27T02:00:00.000Z'),item={at:now-ttl+1,key:'abc',app:'line',title:'付款成功',text:'交易金額 NT$55\n附言：個人資料'};
  const rows=candidates([item,item,{...item,app:'test',key:'x'},{...item,key:'xx',at:now+1},{...item,key:'old',at:now-ttl-1}],
    {app:item.app,base:'TWD',now,localDay:v=>new Date(v).toISOString().slice(0,10)});
  assert.deepEqual(rows,[{title:'付款通知',type:'out',shop:'',date:'2026-12-26',amount:55,currency:'TWD'}]);
});
