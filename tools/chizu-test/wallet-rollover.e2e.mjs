// 同一個錢包頁跨日不重開。刻意讓兩日的交易與預算不相同，避免使用上一天的結果。
import assert from 'node:assert/strict';
import {withBrowser,SIZES} from './browser.mjs';

await withBrowser(async({browser,url})=>{
  const ctx=await browser.newContext({...SIZES.phone,timezoneId:'Asia/Taipei',locale:'zh-TW'});
  const p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(30000);
  const at=t=>new Date(t+'+08:00');
  await p.clock.install({time:at('2026-12-30T23:56:00')});
  await p.goto(url+'/chizu/money.html#/ledger');
  await p.locator('.le-wallet').waitFor();
  await p.clock.pauseAt(at('2026-12-30T23:58:10'));
  await p.evaluate(async()=>{
    const [L,{settings}]=await Promise.all(['modules/ledger/data','core/settings'].map(n=>import('/chizu/'+n+'.mjs')));
    settings.set('ledger.currency','CNY');
    const a=L.saveAcc(null,{title:'錢包',type:'cash',now:3500});
    L.save({title:'十二月車票',amount:300,account:a.id});
    L.setBudget('all',900);
  });
  const balance=p.locator('.le-balance'),recent=p.locator('.le-recent');
  const advance=async ms=>{await p.clock.fastForward(ms);await p.clock.runFor(200);};
  await advance(1000);
  assert.match(await balance.innerText(),/日均可用 ¥300/);
  assert.match(await recent.innerText(),/今日帳單/);
  await advance(120000);
  assert.match(await balance.innerText(),/日均可用 ¥600/);
  assert.match(await recent.innerText(),/最近交易/);
  await advance(86400000);
  assert.match(await balance.innerText(),/2027\.01/);
  assert.match(await balance.innerText(),/剩餘 ¥900/);
  assert.doesNotMatch(await recent.innerText(),/十二月車票/);
  // 裝置休眠後回到前景，即使沒有新交易或鍵盤操作，也要重新讀取當地日期。
  await p.clock.setSystemTime(at('2027-02-01T06:01:00'));
  await p.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
  await advance(250);
  assert.match(await balance.innerText(),/2027\.02/);
  await p.evaluate(()=>location.hash='#/ledger?m=2026-12');
  await advance(250);
  await p.clock.setSystemTime(at('2027-02-02T01:30:00'));
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await advance(250);
  assert.match(await balance.innerText(),/2026\.12/);
  assert.match(await recent.innerText(),/十二月車票/);
  assert.deepEqual(errors,[]);
  await ctx.close();
  console.log('跨午夜、跨年、裝置喚醒與指定歷史月份保留通過');
});
