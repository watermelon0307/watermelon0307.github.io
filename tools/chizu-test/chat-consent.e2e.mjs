import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

// 兩個相容模型均由 Playwright 攔截。對外讀取權限不能從本機操作或另一個服務繼承。
await withBrowser(async ({ open }) => {
  const p = await open({ size:'phone', path:'/chizu/#/chat', reduced:true });
  p.setDefaultTimeout(30000);
  await p.locator('html[data-ready]').waitFor({ state:'attached' });
  const seen = [];
  let pair=false;
  await p.route(/^https:\/\/money-[ab]\.test\//, async r => {
    const q = r.request(), headers = {'access-control-allow-origin':'*','access-control-allow-headers':'*'};
    if (q.method() === 'OPTIONS') return r.fulfill({ status:204, headers });
    const body = q.postDataJSON();
    const last = body.messages.at(-1).role;
    seen.push({ host:new URL(q.url()).hostname, messages:body.messages });
    const delta = last === 'tool' ? { content:'已收到工具回覆' } : {
      tool_calls:[{ index:0, id:'read1', function:{ name:'list_expenses', arguments:'{"range":"month"}' } }]
    };
    if (pair && delta.tool_calls)
      delta.tool_calls.push({index:1,id:'read2',function:{name:'list_tasks',arguments:'{"when":"today"}'}});
    const event = { choices:[{ index:0, delta, finish_reason:last === 'tool' ? 'stop' : 'tool_calls' }] };
    await r.fulfill({ headers:{ ...headers, 'content-type':'text/event-stream' },
      body:'data: '+JSON.stringify(event)+'\n\ndata: [DONE]\n\n' });
  });
  await p.evaluate(async () => {
    const { settings }=await import('./core/settings.mjs');
    const { areaOf, setRead }=await import('./core/privacy.mjs');
    const L=await import('./modules/ledger/data.mjs');
    const { today }=await import('./core/time.mjs');
    const cash=L.saveAcc(null,{type:'cash',title:'錢包測試',currency:L.base(),now:9000});
    L.save({account:cash.id,title:'專屬藍莓奶酪',amount:6381,date:today(),type:'out',category:'food'});
    settings.set('ai.providers',['a','b'].map(id => ({id, name:'測試模型'+id.toUpperCase(),
      type:'openai',base:'https://money-'+id+'.test/v1',model:'fixture',tools:true})));
    settings.set('ai.default','a');
    settings.set('ai.fast',false);
    setRead(areaOf('money'),'ask');
  });
  const talk=(provider,grant)=>p.evaluate(async ({provider,grant})=>{
    const {settings}=await import('./core/settings.mjs');
    const s=(await import('./modules/chat/session.mjs')).session();
    const {areaOf,setRead}=await import('./core/privacy.mjs');
    if (provider) settings.set('ai.default',provider);
    const asked=[], ids=new Set();
    const off=s.messages.subscribe(items=>{
      const parts=items.at(-1)?.parts || [];
      for(const part of parts) {
        if (part.t!=='grant' || part.done || ids.has(part.id)) continue;
        const plan=part.areas.includes('plan');
        if (grant==='withdraw' && plan) {
          // 等到第一項確實查到金額，再從設定收回讀取權限。不能把已經讀好的回覆傳出去。
          if (!parts.some(k=>k.t==='step' && k.name==='list_expenses' && k.status==='ok')) continue;
          ids.add(part.id);
          asked.push(part.to);
          queueMicrotask(()=>setRead(areaOf('money'),'off'));
          continue;
        }
        asked.push(part.to);
        ids.add(part.id);
        const choice=grant==='withdraw' ? 'once' : grant==='allowPlan' ? (plan ? 'always' : 'once') : grant;
        queueMicrotask(()=>s.reply(part.id,choice));
      }
    });
    const timer=setTimeout(()=>s.stop(),30000);
    try {
      const answer=provider ? await s.send('回覆我的測試問題') : await s.act('查看我的收支',[{tool:'list_expenses',args:{range:'month'}}]);
      return {asked, state:answer?.state, error:answer?.error?.message,
        parts:answer?.parts.map(k=>[k.t,k.status,k.answer,k.message||k.text||''])};
    } finally {off();clearTimeout(timer);}
  },{provider,grant});
  const local = await talk(null,'once');
  assert.deepEqual(local.asked,[]);
  assert.match(JSON.stringify(local.parts),/6,?381/);
  assert.equal(seen.length,0);
  const denied = await talk('a','no');
  assert.equal(denied.state,'done',denied.error);
  assert.deepEqual(denied.asked,['測試模型A']);
  assert.equal(seen.length,2);
  assert.doesNotMatch(JSON.stringify(seen),/6,?381|專屬藍莓奶酪/);

  const accepted = await talk('a','once');
  assert.deepEqual(accepted.asked,['測試模型A']);
  assert.match(JSON.stringify(seen.at(-1)),/6,?381/);
  const same = await talk('a','once');
  assert.deepEqual(same.asked,[]);
  const switched = await talk('b','no');
  assert.equal(switched.state,'done',switched.error);
  assert.deepEqual(switched.asked,['測試模型B']);
  assert.equal(seen.at(-1).host,'money-b.test');
  assert.doesNotMatch(JSON.stringify(seen.filter(r=>r.host==='money-b.test')),/6,?381|專屬藍莓奶酪/);
  assert.deepEqual((await talk(null,'once')).asked,[]);
  assert.equal(seen.length,8);
  const read = state => p.evaluate(async v => {
    const { areaOf, setRead } = await import('./core/privacy.mjs');
    setRead(areaOf('money'), v);
  },state);
  await read('off');
  const revoked = await talk('a','no');
  assert.deepEqual(revoked.asked,[]);
  assert.doesNotMatch(JSON.stringify(seen.slice(-2)),/6,?381|專屬藍莓奶酪/);
  await read('ask');
  assert.deepEqual((await talk('a','no')).asked,['測試模型A']);
  assert.doesNotMatch(JSON.stringify(seen.slice(-2)),/6,?381|專屬藍莓奶酪/);
  await p.reload();
  await p.locator('html[data-ready]').waitFor({ state:'attached' });
  await p.locator('.ch-in').waitFor();
  assert.deepEqual((await talk('a','no')).asked,['測試模型A']);
  assert.doesNotMatch(JSON.stringify(seen.slice(-2)),/6,?381|專屬藍莓奶酪/);
  pair=true;
  const before=seen.length;
  const withdrawn=await talk('a','withdraw');
  assert.deepEqual(withdrawn.asked,['測試模型A','測試模型A']);
  assert.equal(withdrawn.state,'stopped');
  assert.match(JSON.stringify(withdrawn.parts),/6,?381/);
  assert.match(JSON.stringify(withdrawn.parts),/設定已變更/);
  assert.equal(seen.length,before+1);
  assert.doesNotMatch(JSON.stringify(seen.at(-1)),/6,?381|專屬藍莓奶酪/);

  // 使用者明確允許另一個類別時，本次確認可正常完成。財務仍只限這段對話。
  await read('ask');
  const allowed=await talk('a','allowPlan');
  assert.deepEqual(allowed.asked,['測試模型A','測試模型A']);
  assert.equal(allowed.state,'done',allowed.error);
  assert.match(JSON.stringify(seen.at(-1)),/6,?381/);
  await p.evaluate(async ()=>{
    const {settings}=await import('./core/settings.mjs');
    settings.set('ledger.veil',true);
    settings.set('ledger.veil',undefined);
  });
  const restored=await talk('a','no');
  assert.deepEqual(restored.asked,['測試模型A']);
  assert.equal(restored.state,'done',restored.error);
  assert.doesNotMatch(JSON.stringify(seen.slice(-2)),/6,?381|專屬藍莓奶酪/);
  // 先同意查帳，然後模擬錢包自動上鎖。下一輪提問也不能帶出前一輪的摘要。
  pair=false;
  const prior=await talk('a','once');
  assert.deepEqual(prior.asked,['測試模型A']);
  assert.match(JSON.stringify(seen.at(-1)),/6,?381/);
  await p.evaluate(async ()=>{
    const {lock}=await import('./modules/ledger/lock.mjs');
    lock.value={on:true,open:false,after:1,bio:false};
  });
  const afterLock=seen.length;
  const locked=await talk('a','no');
  assert.equal(locked.state,'done',locked.error);
  assert.deepEqual(locked.asked,[]);
  assert.match(JSON.stringify(locked.parts),/小金庫已上鎖/);
  assert.equal(seen.length,afterLock+2);
  assert.doesNotMatch(JSON.stringify(seen.slice(afterLock)),/6,?381|專屬藍莓奶酪/);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 切換模型或重開後重新詢問。中途撤銷不送已查到的金額，主動允許可以繼續，上鎖不帶舊帳目');
});
