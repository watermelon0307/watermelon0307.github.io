// 讀日程、切日期不需等待文字解析。載入中先打字，手動設定、重試都不能遺失原文。
import assert from 'node:assert/strict';
import { withBrowser, SIZES, overflow } from './browser.mjs';

await withBrowser(async ({ browser, url }) => {
  const size = { ...SIZES.phone };
  if (process.env.CHIZU_BROWSER === 'firefox') delete size.isMobile;
  for (const flow of ['slow', 'enter', 'retry', 'manual', 'warm', 'close']) {
    const ctx = await browser.newContext({ ...size, locale:'zh-TW', timezoneId:'Asia/Taipei', serviceWorkers:'block', reducedMotion:'reduce' });
    const p = await ctx.newPage();
    await p.clock.setFixedTime(new Date('2026-12-23T14:15:00+08:00'));
    p.setDefaultTimeout(30000);
    const hits = [], errors = [];
    let release;
    const gate = new Promise(done => { release = done; });
    const panel = p.locator('.ca-quick'), input = panel.locator('input');
    const button = name => panel.getByRole('button', { name, exact:true });
    const records = () => p.evaluate(async () => {
      const { store } = await import('./core/store.mjs');
      const { timeOf, dateOf } = await import('./core/time.mjs');
      return store.all('event').map(e => [e.title, dateOf(e.startAt), timeOf(e.startAt), dateOf(e.endAt), timeOf(e.endAt)]);
    });
    p.on('pageerror', e => errors.push(e.message));
    try {
      if (flow !== 'warm') await p.addInitScript(() => {
        Object.defineProperty(navigator, 'connection', { configurable:true, value:{saveData:true} });
      });
      await p.route('**/modules/calendar/draft.mjs*', async r => {
        const src = new URL(r.request().url());
        hits.push(src.search);
        if (['slow','enter','warm','close'].includes(flow)) await gate;
        else if (!src.search || flow === 'manual') return r.abort();
        await r.continue();
      });
      await p.goto(url + '/chizu/#/calendar', { waitUntil:'domcontentloaded' });
      await p.locator('.ca-add').first().waitFor();
      await p.locator('html[data-ready]').waitFor({state:'attached'});
      if (flow !== 'warm') assert.deepEqual(hits, []);
      if (flow === 'manual') {
        await p.evaluate(async () => {
          const { openQuick } = await import('./modules/calendar/quick.mjs');
          openQuick(document.querySelector('.ca-add'), { date:'2026-12-24', a:1410, b:1440 });
        });
      } else await p.locator('.ca-add').first().click();
      await input.waitFor();
      const line = flow === 'manual' ? '整理票根' : '明天下午三點參加讀書會';
      await input.fill(line);
      if (flow === 'close') {
        await input.press('Enter');
        await button('取消加入').waitFor();
        await input.press('Escape');
        await panel.waitFor({state:'detached'});
        release();
        await p.evaluate(async()=>{ await (await import('./modules/calendar/draft-loader.mjs')).loadDraft(); });
        assert.deepEqual(await records(), []);
        assert.deepEqual(errors, []);
        console.log('✓ 辨識前取消不會在關閉後新增日程');
        continue;
      }
      if (flow === 'warm') {
        await button('手動設定時間').waitFor();
        release();
      } else if (flow === 'slow' || flow === 'enter') {
        await button('手動設定時間').waitFor();
        await input.press('Enter');
        await button('取消加入').waitFor();
        await input.press('Enter');
        assert.equal(await input.inputValue(), line);
        assert.deepEqual(await records(), []);
        if (flow === 'slow') {
          await input.fill('先不要加入');
          await button('加入').waitFor();
          await input.fill(line);
          await input.press('Enter');
          await button('取消加入').click();
        }
        release();
      } else {
        await button('再試一次').waitFor();
        assert.equal(await input.inputValue(), line);
        assert.deepEqual(await records(), []);
        assert.deepEqual(await overflow(p), []);
        if (flow === 'retry') await button('再試一次').click();
      }
      if (flow === 'manual') {
        await button('手動設定時間').click();
        const name = p.locator('.ca-ed-n');
        await name.waitFor();
        assert.equal(await name.inputValue(), line);
        await p.locator('.ca-ed-f').getByRole('button',{name:'加入日程'}).click();
        await name.waitFor({state:'detached'});
        assert.deepEqual(await records(), [[line,'2026-12-24','23:30','2026-12-25','00:00']]);
      } else {
        if (flow !== 'enter') {
          await panel.locator('.ca-quick-t').filter({hasText:'15:00'}).waitFor();
          assert.equal(await input.inputValue(), line);
          assert.deepEqual(await records(), []);
          assert.deepEqual(await overflow(p), []);
          await button('加入').click();
        }
        await panel.waitFor({state:'detached'});
        const entries = await records();
        assert.equal(entries.length,1);
        assert.match(entries[0][0],/讀書會/);
        assert.equal(entries[0][2],'15:00');
        assert.equal(entries[0][1],await p.evaluate(async()=>{const { today,addDays }=await import('./core/time.mjs'); return addDays(today(),1);}));
      }
      if (flow === 'retry') {
        // 已重試成功的解析器要能被「待辦」共用，不能再向失敗的原網址索取。
        await p.locator('.ca-add').first().click();
        await input.fill('明天下午四點領包裹');
        await panel.locator('.ca-quick-t').filter({hasText:'16:00'}).waitFor();
        await panel.locator('.ca-quick-o button').filter({hasText:'待辦'}).click();
        await button('加入').click();
        await panel.waitFor({state:'detached'});
        const tasks = await p.evaluate(async () => {
          const { store } = await import('./core/store.mjs');
          const { timeOf } = await import('./core/time.mjs');
          return store.all('task').map(t=>[t.title, timeOf(t.plannedAt)]);
        });
        assert.equal(tasks.length,1);
        assert.match(tasks[0][0], /包裹/);
        assert.equal(tasks[0][1], '16:00');
        assert.equal((await records()).length,1);
      }
      assert.deepEqual(hits, flow === 'retry' ? ['', '?retry=1'] : ['']);
      assert.deepEqual(errors, []);
      console.log('✓ 日程', flow, '保留文字、時間正確、只存一筆');
    } catch (err) {
      console.log(flow, hits, errors.slice(-4), (await p.locator('body').innerText()).slice(-370));
      throw err;
    } finally { release(); await ctx.close(); }
  }
});
