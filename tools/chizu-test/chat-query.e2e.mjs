import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const p = await open({ path:'/chizu/#/chat', size:'phone', reduced:true });
  p.setDefaultTimeout(30000);
  await p.locator('html[data-ready]').waitFor({ state:'attached' });
  const requests = [];
  await p.route('**/wallet-fixture/chat/completions', async r => {
    requests.push(r.request().postDataJSON());
    await r.fulfill({ json:{ choices:[{ message:{ role:'assistant', content:'測試回答' }, finish_reason:'stop' }] } });
  });
  await p.evaluate(async () => {
    const { settings } = await import('./core/settings.mjs');
    const { store } = await import('./core/store.mjs');
    const { today } = await import('./core/time.mjs');
    const L = await import('./modules/ledger/data.mjs');
    settings.set('ai.providers', [{ id:'qa', name:'測試連線', base:location.origin+'/wallet-fixture', type:'openai', model:'test', tools:false }]);
    settings.set('ai.default','qa');
    const cash = L.saveAcc(null,{ type:'cash', title:'隨身', currency:L.base(), now:7200 });
    const q = { account:cash.id, type:'out', category:'food', shop:'試算商店' };
    L.save({ ...q, title:'草莓蛋糕', amount:230, date:'2020-01-12' });
    L.save({ ...q, title:'檸檬塔', amount:160, date:today() });
    store.create('fund',{ title:'旅行基金', look:'jar', goal:20000, logs:[] });
    store.create('fund',{ title:'學習基金', goal:4000, logs:[] });
  });
  const see = async (tag) => {
    if (process.env.WALLET_QA_DIR) await p.screenshot({ path:process.env.WALLET_QA_DIR+'/'+tag+'.png', animations:'disabled' });
    assert.deepEqual(await overflow(p),[]);
  };
  const amounts = () => p.evaluate(async () => {
    const { store } = await import('./core/store.mjs');
    return [store.count('expense'), ...store.all('fund').sort((a,b) => b.goal-a.goal).map(f => f.logs.map(x => x.n))];
  });
  const veil = on => p.evaluate(async on => (await import('./core/settings.mjs')).settings.set('ledger.veil', on), on);
  const send = async t => {
    const {id,answer} = await p.evaluate(async text => {
      const s = (await import('./modules/chat/session.mjs')).session();
      const timer = setTimeout(() => s.stop(), 8000);
      try {
        await s.send(text);
        const m = s.messages.peek().at(-1);
        return { id:s.messages.peek().at(-2).id, answer:m.parts.map(x => x.text || '').join(' ') || m.error?.message };
      } finally { clearTimeout(timer); }
    }, t);
    // 模型狀態可以先於畫面完成。等新訊息自己的工具列，避免連續查帳點到上一則。
    await p.locator('.ch-u[data-msg="'+id+'"] .ch-user-tools').waitFor();
    return answer;
  };
  const last = label => p.locator('.ch-user-tools').last().getByRole('button',{ name:label, exact:true });
  const query = last('在錢包查帳'), desk = p.locator('.le-desk');
  const text = '幫我查一下上次的 230 元';
  assert.match(await send(text),/在錢包查帳/);
  await see('chat-query-link');
  await query.click();
  await desk.waitFor();
  assert.equal(await desk.locator('input[type=search]').inputValue(),text);
  assert.equal(await desk.locator('.le-jrow').count(),1);
  assert.equal(await desk.locator('.le-query-labels li').count(),1);
  assert.match(await desk.locator('.le-query-labels').innerText(),/^= .*230/);
  assert.match(await desk.innerText(),/草莓蛋糕/);
  assert.doesNotMatch(await desk.innerText(),/檸檬塔/);
  assert.ok(p.url().endsWith('#/chat'));
  await see('chat-query-exact');
  // 在手機關閉動畫結束前立刻再次顯示金額，已關閉的查帳結果不能重現或混到下一次查詢。
  const stale = await p.evaluate(async () => {
    const {settings}=await import('./core/settings.mjs');
    const frame=()=>new Promise(done=>requestAnimationFrame(done));
    settings.set('ledger.veil',true);await frame();await frame();
    const closed=!document.querySelector('.le-desk');
    settings.set('ledger.veil',false);await frame();await frame();
    return {closed,found:!!document.querySelector('.le-desk')};
  });
  assert.deepEqual(stale,{closed:true,found:false});
  await veil(true);
  await desk.waitFor({state:'detached'});
  await query.click();
  await p.getByText('金額已隱藏，請先在錢包顯示金額。',{exact:true}).first().waitFor();
  assert.equal(await desk.count(),0);
  await veil(false);
  assert.match(await send('這個月花了多少錢？'),/在錢包查帳/);
  await query.click();
  await desk.waitFor();
  assert.equal(await desk.locator('input[type=search]').inputValue(),'這個月花了多少錢？');
  assert.match(await desk.innerText(),/檸檬塔/);
  assert.doesNotMatch(await desk.innerText(),/草莓蛋糕/);
  await p.keyboard.press('Escape');
  await desk.waitFor({state:'detached'});
  await see('chat-query-done');
  for (const [request,expected] of [
    ['芝芝，今天有沒有記帳？',/檸檬塔/],
    ['芝芝，請問我的小金庫還剩多少？',/淨資產/]
  ]) {
    assert.match(await send(request),/在錢包查帳/);
    await query.click();
    await desk.waitFor();
    assert.equal(await desk.locator('input[type=search]').inputValue(),request);
    assert.match(await desk.innerText(),expected);
    assert.doesNotMatch(await desk.innerText(),/草莓蛋糕/);
    await p.keyboard.press('Escape');
    await desk.waitFor({state:'detached'});
  }
  assert.deepEqual(await amounts(),[2,[],[]]);
  await p.evaluate(async () => (await import('./core/settings.mjs')).settings.set('ai.fast',false));
  assert.match(await send('這個月花了多少錢？'),/在錢包查帳/);

  const saving = last('核對存錢目標'), form = p.locator('.le-put'), amount = form.locator('input');
  assert.match(await send('存 1,200 元到旅行基金'),/核對存錢目標/);
  await saving.click();
  await form.waitFor();
  assert.equal(await amount.inputValue(),'1200');
  assert.equal(await p.locator('.cz-sheet [aria-label="存錢目標"]').innerText().then(t=>t.trim()),'旅行基金');
  await see('chat-query-fund');
  assert.deepEqual(await amounts(),[2,[],[]]);
  await veil(true);
  await form.waitFor({state:'detached'});
  await veil(false);
  assert.deepEqual(await amounts(),[2,[],[]]);
  await saving.click();
  await form.waitFor();
  await amount.fill('550');
  await form.locator('[type=submit]').click();
  await p.waitForFunction(async () => (await import('./core/store.mjs')).store.all('fund').some(f=>f.logs.length));
  assert.deepEqual(await amounts(),[2,[550],[]]);
  await p.keyboard.press('Escape');
  await form.waitFor({state:'detached'});
  assert.match(await send('娛樂基金存 300 元'),/核對存錢目標/);
  await saving.click();
  await p.locator('.cz-sheet [aria-label="存錢目標"]').waitFor();
  assert.equal(await form.count(),0);
  await p.keyboard.press('Escape');
  await p.locator('.cz-sheet [aria-label="存錢目標"]').waitFor({state:'detached'});
  assert.equal(requests.length,0);
  assert.match(await send('請解釋什麼是現金流？'),/測試回答/);
  assert.equal(requests.length,1);
  assert.doesNotMatch(JSON.stringify(requests[0].messages),/草莓蛋糕|檸檬塔|試算商店|上次的 230 元|核對存錢目標|旅行基金|娛樂基金/);
  assert.deepEqual(await amounts(),[2,[550],[]]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 金額與月份篩選互不干擾。存錢前能改金額，遮蔽立即關閉，找不到目標不會誤存或新增支出，查詢和結果不會送到模型');
});
