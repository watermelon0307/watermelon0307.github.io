// 短信（os/Messages.dc.html）連上 App 之後，聯絡人會換成真的角色（os/demo-chars.js），設計稿的沈硯、江逾白、顧聞舟、媽媽、林主任
// 不一定還在。以前程式裡寫死去讀這幾位：
// 1. 沒有「沈硯」這位角色時，整頁只剩一行「Messages.renderVals(): Cannot read properties of undefined」；
// 2. 背景的「角色傳訊」每跑一次就丟一次錯，設定裡的「模擬一則角色短信」也沒有反應。
// 這裡核對：一個角色都沒有、只有自己建立的角色，兩種情況短信都照常顯示、能開長按選單、角色傳訊不丟錯。
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const made = await localBrowser({width: 390, height: 844});
const {page, base} = made;
const errors = [];
page.on('pageerror', error => errors.push(String(error)));
try {
  await page.addInitScript(() => {
    if (window !== top) return;
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', {get: () => ({}), set() {}});
    sessionStorage.setItem('warmth.intro.session', '1');
    for (const [key, value] of Object.entries({'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1',
      'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({id: 'u_test', login: 'tester', nick: '測試'})})) localStorage.setItem(key, value);
  });
  await page.goto(base + '/index.html?from=intro', {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible, null, {timeout: 60000});
  assert.deepEqual(await page.evaluate(async () => (await (await fetch('/api/characters')).json()).map(c => c.name)), [], '這個測試從一個角色都沒有開始');

  await page.evaluate(() => WarmthOS.nav('Messages.dc.html'));
  await page.waitForFunction(() => document.querySelector('.wos-win.top.ready[data-page="Messages"]'), null, {timeout: 20000});
  const frame = page.frames().find(f => f.url().includes('Messages.dc.html'));
  // 聯絡人換好了：設計稿的五位角色都不在，只剩服務號
  await frame.waitForFunction(() => { const i = window.WOS?.instance(); return !!(i?.__demoChars && i.state?.data?.convs && !i.CT.mom && !i.CT.yan); }, null, {timeout: 20000});
  const look = () => frame.evaluate(() => {
    const i = WOS.instance(), text = document.body.innerText;
    let engine = '';
    try { engine = i.engineOnce(true) ? 'sent' : 'none'; } catch (error) { engine = 'throws: ' + error.message; }
    return {broken: /renderVals\(\)|Cannot read properties/.test(text), list: /短信/.test(text) && /全部/.test(text), contacts: Object.keys(i.CT).filter(k => i.CT[k][7] === 'npc'), engine};
  });
  let s = await look();
  assert.equal(s.broken, false, '沒有角色時短信頁照常顯示，不是一行錯誤');
  assert.equal(s.list, true);
  assert.deepEqual(s.contacts, []);
  assert.equal(s.engine, 'none', '角色傳訊：沒有可以傳的角色就不傳，不丟錯');
  // 長按對話的選單：用還在的對話，一樣打得開
  await frame.evaluate(() => WOS.instance().setState({sheet: 'row', arg: 'civic'}));
  await frame.waitForFunction(() => /置頂/.test(document.body.innerText) && !/renderVals\(\)/.test(document.body.innerText));
  await frame.evaluate(() => WOS.instance().setState({sheet: '', arg: null}));
  console.log('✓ 一個角色都沒有：短信照常顯示，長按選單打得開，角色傳訊不丟錯');

  // 只有自己建立的角色（不是設計稿那幾位）
  await page.evaluate(async () => {
    const res = await fetch('/api/characters', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({name: '短信測試角色', data: {age: 26, relation: '朋友'}})});
    if (!res.ok) throw Error('角色建立失敗');
  });
  await frame.waitForFunction(() => Object.values(WOS.instance().CT).some(c => c[0] === '短信測試角色'), null, {timeout: 20000});
  s = await look();
  assert.equal(s.broken, false, '只有自己建立的角色時短信頁照常顯示');
  assert.equal(s.contacts.length, 1);
  assert.equal(s.engine, 'none', '自己建立的角色沒有寫好的範本短信：不傳，也不丟錯');
  assert.ok((await frame.evaluate(() => document.body.innerText)).includes('短信'));
  assert.deepEqual(errors, []);
  console.log('✓ 只有自己建立的角色：短信照常顯示，角色傳訊不丟錯');
} finally { await made.browser.close(); made.srv.close(); }
