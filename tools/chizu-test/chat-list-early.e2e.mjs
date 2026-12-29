// 等候指定的唯讀工具，不能被無關的錢包延遲，也不能將停用或中止的問題改送模型。
import assert from 'node:assert/strict';
import { withBrowser, SIZES, overflow, waitForModuleState } from './browser.mjs';

await withBrowser(async ({ browser, url }) => {
  const size = { ...SIZES.phone };
  if (process.env.CHIZU_BROWSER === 'firefox') delete size.isMobile;
  for (const view of ['chat', 'today']) {
    const ctx = await browser.newContext({ ...size, locale:'zh-TW', reducedMotion:'reduce', serviceWorkers:'block' });
    const p = await ctx.newPage();
    p.setDefaultTimeout(40000);
    const errors = [], unexpected = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('request', r => {
      if (/\/ledger\/(wallet-request|query-language|entry-language)\.mjs|\/sample-provider\//.test(r.url()))
        unexpected.push(new URL(r.url()).pathname);
    });
    const hold = async name => {
      let release;
      const gate = new Promise(done => { release = done; });
      const path = '**/modules/' + name + '/module.mjs';
      await p.route(path, async r => { await gate; await r.continue(); });
      return { release, started:p.waitForRequest(path, {timeout:90000}) };
    };
    const ledger = await hold('ledger'), habits = await hold('habits'), notes = await hold('notes');
    const send = p.locator('.ch-in [aria-label="送出"]');
    const waiting = p.locator('.ch-f [role=status]').filter({hasText:'載入工具'});
    const ask = async text => {
      await p.locator('.ch-in textarea').fill(text);
      await send.click();
    };
    const cancel = async () => {
      await waiting.waitFor();
      await p.locator('.ch-in [aria-label="停止"]').click();
      await send.waitFor();
    };
    try {
      await Promise.all([ledger.started, habits.started, notes.started, p.goto(url+'/chizu/#/'+view, {waitUntil:'domcontentloaded'})]);
      await waitForModuleState(p, './core/registry.mjs', ({mod}) => mod.tools.has('list_tasks'));
      await p.evaluate(async () => {
        const {store} = await import('./core/store.mjs');
        const {settings} = await import('./core/settings.mjs');
        const {today,atISO,addDays} = await import('./core/time.mjs');
        const next=addDays(today(),1);
        store.create('event',{title:'午後練習',startAt:atISO(next,'14:00'),endAt:atISO(next,'15:00')});
        store.create('task',{title:'領取測試書包',due:today()});
        store.create('note',{title:'行前練習筆記'});
        store.create('habit',{title:'速寫測試',target:3,logs:{[today()]:1}});
        settings.set('ai.providers',[{id:'demo',name:'測試',base:location.origin+'/sample-provider',type:'openai',model:'test'}]);
        settings.set('ai.default','demo');
      });
      await p.route('**/sample-provider/**', r => r.abort());
      const first = '今天有哪些待辦？';
      const noteQuery = '芝芝，最近有哪些筆記？';
      if (view === 'today') {
        const input = p.locator('.sh-ask:visible input').first();
        await input.fill(first);
        await input.press('Enter');
      } else await ask(first);
      await p.locator('.ch-a.is-done').filter({hasText:'領取測試書包'}).waitFor();
      await send.waitFor();
      await ask(noteQuery);
      // 第一次在工具載入前取消。仍能立即問時間及待辦，不啟用其他工具。
      await cancel();
      await ask('芝芝，現在幾點？');
      await p.locator('.ch-a.is-done').filter({hasText:/現在是 \d\d:\d\d/}).waitFor();
      await send.waitFor();
      assert.equal(await p.locator('html[data-ready]').count(),0);
      await ask('芝芝，3 公里換算成公尺');
      await p.locator('.ch-a.is-done').filter({hasText:'3,000 公尺'}).waitFor();
      await send.waitFor();
      await ask('2 + 2 等於幾？');
      await p.locator('.ch-a.is-done').filter({hasText:'2 + 2 = 4'}).waitFor();
      await send.waitFor();
      await ask(view==='chat'?'明天下午有什麼安排？':"What's on my calendar tomorrow afternoon?");
      await p.locator('.ch-a.is-done').filter({hasText:'午後練習'}).waitFor();
      await send.waitFor();
      await ask('明天下午有空嗎？');
      await p.locator('.ch-a.is-done').filter({hasText:'空得出 1 小時'}).waitFor();
      await send.waitFor();
      assert.equal(await p.locator('html[data-ready]').count(),0);
      await ask('明天 14:00 到 15:00 有空嗎？');
      await p.locator('.ch-a.is-done').filter({hasText:'沒有連續 1 小時'}).waitFor();
      await send.waitFor();
      assert.equal(await p.locator('html[data-ready]').count(),0);
      // 筆記載好後重新問。只等該工具，題目和筆記都不能交給已設定的模型。
      await ask(noteQuery);
      await waiting.waitFor();
      notes.release();
      await p.locator('.ch-a.is-done .ch-local-results').filter({hasText:'行前練習筆記'}).waitFor();
      await send.waitFor();
      assert.equal(await p.locator('.ch-a.is-done .ch-local-results').filter({hasText:'行前練習筆記'}).count(),1);
      assert.equal(await p.locator('html[data-ready]').count(),0);
      await ask('今天還有哪些習慣沒做？');
      await cancel();
      const permissions = state => p.evaluate(async state => {
        const {setRead,areaOf} = await import('./core/privacy.mjs');
        setRead(areaOf('plan'),state);
      }, state);
      const blocked = p.locator('.ch-a.is-done').filter({has:p.locator('.ch-step.is-no')});
      const revoke = view === 'today';
      await ask('Which habits are left today?');
      await waiting.waitFor();
      if (revoke) await permissions('off');
      habits.release();
      if (revoke) {
        // 送出後才撤銷權限，工具就緒時須重新確認。使用者恢復權限後可自行重問。
        await blocked.waitFor();
        assert.doesNotMatch(await blocked.innerText(),/速寫測試/);
        await send.waitFor();
        await permissions('ask');
        await ask('Which habits are left today?');
      }
      await p.locator('.ch-a.is-done').filter({hasText:'速寫測試'}).waitFor();
      await send.waitFor();
      assert.equal(await p.locator('.ch-a.is-done').filter({hasText:'速寫測試'}).count(),1);
      await permissions('off');
      await ask(first);
      const deniedTask = blocked.nth(revoke ? 1 : 0);
      await deniedTask.waitFor();
      assert.doesNotMatch(await deniedTask.innerText(),/領取測試書包/);
      await permissions('ask');
      await p.evaluate(async () => (await import('./core/registry.mjs')).setOn('tasks',false));
      await ask(view==='chat'?'明天的待辦有哪些？':'明天兩點前有多少待辦？');
      await p.locator('.ch-a.is-done').filter({hasText:'請先在應用中心開啟這個工具'}).waitFor();
      assert.deepEqual(unexpected,[]);
      await p.evaluate(async () => {
        (await import('./core/registry.mjs')).setOn('tasks',true);
        (await import('./core/settings.mjs')).settings.set('ai.fast',false);
      });
      await ask(first);
      await cancel();
      await p.evaluate(async () => (await import('./core/settings.mjs')).settings.set('ai.fast',true));
      await ask('午餐 120 元');
      await cancel();
      assert.equal(await p.locator('html[data-ready]').count(),0);
      ledger.release();
      await p.locator('html[data-ready]').waitFor({state:'attached'});
      const counts = await p.evaluate(async () => {
        const {store} = await import('./core/store.mjs');
        return ['task','habit','expense','inbox','event','note'].map(k=>store.count(k));
      });
      assert.deepEqual(counts,[1,1,0,0,1,1]);
      assert.deepEqual(unexpected,[]);
      assert.deepEqual(errors,[]);
      assert.deepEqual(await overflow(p),[]);
      console.log('✓',view,'只等查詢工具，已中止與停用項目不執行，不向模型傳送，收支仍等待錢包');
    } finally {
      ledger.release(); habits.release(); notes.release(); await ctx.close();
    }
  }
});
