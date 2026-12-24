// 登入憑證一小時就過期，沒網路的時候換不到新的。那要說「連不上」、等有網路再自己接上，不能說成登出了：
// 說成登出的話，開著的頁面會整個停止更新（watch 遇到 AUTH 就不再問），回到有訊號的地方也不會自己好。
import assert from 'node:assert/strict';
import { sandbox, response } from './guest-fixture.mjs';
const fail = (kind) => async () => { throw Object.assign(new Error(kind), { kind }); };
async function ask(renew, token = '') {
  const x = sandbox(), { win } = x; let sent = 0;
  win.YowenID = { mode: 'supabase', session: () => ({ id: 'A' }), accessToken: async () => token, ...(renew && { provider: async () => ({ accessToken: renew }) }) };
  win.fetch = async () => { sent++; return response({ id: 'me' }); }; x.load('link-api');
  const code = await win.WarmthLink.rpc('contacts').then(() => 'ok', (e) => e.code), gate = await win.WarmthLink.ready(true); return [code, gate.state, sent > 0].join();
}
assert.equal(await ask(fail('network')), 'NET,offline,false', '沒網路換不到憑證：是連不上');
assert.equal(await ask(fail('session')), 'AUTH,signedOut,false', '憑證真的失效了：要重新登入');
assert.equal(await ask(async () => ''), 'AUTH,signedOut,false', '沒有登入');
assert.equal(await ask(null), 'AUTH,signedOut,false', '不是雲端帳號');
assert.equal(await ask(fail('network'), 'fixture'), 'ok,ok,true', '憑證還能用就照常送，不多問');
console.log('✓ 沒網路和登出分得清楚');
