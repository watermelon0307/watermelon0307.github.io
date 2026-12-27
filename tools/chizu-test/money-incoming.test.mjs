import test from 'node:test';
import assert from 'node:assert/strict';
import { receiptRow,readMail } from '../../chizu/modules/ledger/receipt-inbox.mjs';
import { question } from '../../chizu/modules/ledger/questions.mjs';

const encode=s=>new TextEncoder().encode(s);
test('電子收據取實付金額，不載入 HTML 外部資源與附件',()=>{
  const html='<style>total 42</style><script>total 39</script><p>商家：紙上風景</p><p>交易日期 2026/12/15</p><p>發票號碼 AB-12345678</p><img src="https://example.invalid/pixel"><p>實付金額：NT$ 1,250</p>';
  const mail=readMail(encode([
    'Content-Type: multipart/mixed;',' boundary="one"', '', '--one','Content-Type: text/html; charset="UTF-8"','Content-Transfer-Encoding: base64','', Buffer.from(html).toString('base64'),
    '--one','Content-Type: text/plain; name="attachment"','Content-Disposition: attachment', '', '付款金額 550','--one--'
  ].join('\r\n')));
  assert.doesNotMatch(mail,/example|pixel|550|42|39/);
  assert.deepEqual(receiptRow(mail),{title:'紙上風景',shop:'紙上風景',date:'2026-12-15',type:'out',currency:'TWD',amount:1250,invoice:'AB12345678'});
});
test('優先使用純文字與編碼，保留實際幣別',()=>{
  const mail=readMail(encode('Content-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nMerchant: Forest\r\nAmount Paid: USD=20=\r\n23.50'));
  assert.deepEqual(receiptRow(mail),{title:'Forest',shop:'Forest',type:'out',currency:'USD',amount:23.5});
  assert.equal(receiptRow('交易金額：HK$88.5').currency,'HKD');
  assert.equal(receiptRow('交易金額：200元','CNY').currency,'CNY');
  assert.equal(receiptRow('交易金額：XXX 5'),null);
});
test('付款失敗、待付款、退款和驗證碼不產生支出',()=>{
  for(const t of ['交易失敗','交易验证码','未付款','交易驗證碼','付款失敗','退款成功','Payment failed','Payment due','Refunded'])
    assert.equal(receiptRow(t+' · Total USD 990'),null,t);
  assert.throws(()=>readMail(encode('沒有標頭的檔案')));
  assert.throws(()=>readMail(new Uint8Array(4*1024*1024+1)));
});
test('自訂週期、訂閱、借還與報銷問題',()=>{
  assert.equal(question('我的週報').period,'week');
  assert.equal(question('半年按週統計').dimension,'week');
  assert.equal(question('半年按週統計').period,'halfYear');
  assert.equal(question('近七天的消費').period,'sevenDays');
  assert.equal(question('有哪些訂閱快到期？').period,'upcoming');
  assert.equal(question('有哪些報銷沒入帳？').intent,'claim');
  assert.equal(question('誰欠我錢？').intent,'due');
});
test('收據以實付優先，商店名稱不吃進金額。無法判斷的日期與衝突總額留給人工',()=>{
  const got=receiptRow('商家：文具店　實付金額：NT$ 120\n訂單總額：$140\n折扣金額：20');
  assert.equal(got.shop,'文具店');
  assert.equal(got.amount,120);
  assert.equal(receiptRow('訂單總額 1,235\n實付 $1,000 USD').currency,'USD');
  assert.equal(receiptRow('折扣金額：25'),null);
  for(const text of ['總計 12\n總計 28','待付款 金額：25','2026年2月30日 合計：$23','付款金額：TWD 36 USD','未付款\n金額 89','合計 2,30','Total 3.12345'])
    assert.equal(receiptRow(text),null,text);
});
