// 兩步驟驗證碼：對照 RFC 6238 附錄 B 的測試值。
import test from 'node:test';
import assert from 'node:assert/strict';
import { codeAt, leftOf, readOtp, otpUri, toBase32, fromBase32 } from '../../chizu/modules/vault/totp.mjs';
const seed = (n) => toBase32(new TextEncoder().encode('1234567890'.repeat(7).slice(0, n)));
const OTP = { SHA1: seed(20), SHA256: seed(32), SHA512: seed(64) };
const TABLE = [[59, '94287082', '46119246', '90693936'], [1111111109, '07081804', '68084774', '25091201'], [1111111111, '14050471', '67062674', '99943326'], [1234567890, '89005924', '91819424', '93441116'], [2000000000, '69279037', '90698825', '38618901'], [20000000000, '65353130', '77737706', '47863826']];

test('RFC 6238 的 18 個測試值', async () => {
  for (const [sec, ...want] of TABLE) for (const [i, algo] of ['SHA1', 'SHA256', 'SHA512'].entries()) assert.equal(await codeAt({ secret: OTP[algo], algo, digits: 8, period: 30 }, sec * 1000), want[i], `${algo} ${sec}`);
});
test('讀 otpauth 網址與手動金鑰', () => {
  assert.deepEqual(readOtp('otpauth://totp/GitHub:mei%40example.com?secret=JBSW%20Y3DP-EHPK3PXP&issuer=GitHub&algorithm=SHA256&digits=8&period=60'), { secret: 'JBSWY3DPEHPK3PXP', algo: 'SHA256', digits: 8, period: 60, issuer: 'GitHub', account: 'mei@example.com' });
  assert.deepEqual(readOtp(' jbsw y3dp ehpk 3pxp '), { secret: 'JBSWY3DPEHPK3PXP', algo: 'SHA1', digits: 6, period: 30, issuer: '', account: '' });
  const o = readOtp('otpauth://totp/小美的帳號?secret=JBSWY3DPEHPK3PXP&issuer=起司 銀行'); assert.equal(o.issuer, '起司 銀行'); assert.deepEqual(readOtp(otpUri(o)), o);
});
test('看不懂的講清楚，不亂猜', () => {
  for (const bad of ['', 'hello!', '1234', 'otpauth://totp/x?secret=', 'otpauth://totp/x']) assert.throws(() => readOtp(bad), /設定金鑰/); assert.throws(() => readOtp('otpauth://hotp/x?secret=JBSWY3DPEHPK3PXP&counter=1'), /次數/);
});
test('倒數與 base32 來回', () => {
  assert.equal(leftOf({ period: 30 }, 59000), 1); assert.equal(leftOf({ period: 30 }, 60000), 30); const b = Uint8Array.from({ length: 23 }, (_, i) => (i * 37) & 255); assert.deepEqual(fromBase32(toBase32(b)), b);
});
