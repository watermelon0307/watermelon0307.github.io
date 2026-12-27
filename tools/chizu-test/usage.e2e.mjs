// 攔截測試頁的官方端點，不使用外部帳號、真實金鑰或虹幣。
import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

await withBrowser(async({open})=>{
  const p=await open({size:'phone',path:'/chizu/#/agents/usage',init:()=>{
    window.YOWEN_AUTH_CONFIG={supabaseUrl:location.origin+'/usage-test'};
    const access_token='test.'+btoa(JSON.stringify({exp:4102444800}))+'.local';
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({access_token,user:{id:'usage-test'}}));
    const fetchPage=window.fetch.bind(window);
    window.sent=[];window.jobs=[];
    window.fetch=async(input,init)=>{
      const url=new URL(input.url||input,location.href);
      if(!url.pathname.startsWith('/usage-test/'))return fetchPage(input,init);
      const path=url.pathname.split('llm/').at(-1);sent.push(path);
      if(path==='quota')return Response.json({used:{other:5},limits:{other:40},name:'測試額度'});
      if(path==='wallet')return Response.json({coins:905,tx:[{created_at:new Date().toISOString(),note:'測試用量',kind:'task',amount:-13},{created_at:new Date().toISOString(),note:'測試退回',kind:'refund',amount:3}]});
      const mode=jobs.shift();
      if(mode==='failed')return Response.json({warmth:{err:{billing:'refunded',refunded:true}}},{status:502});
      if(mode==='unknown')return Response.json({warmth:{err:{billing:'pending'}}},{status:503});
      if(mode==='quota')return Response.json({choices:[{message:{content:'測試'},finish_reason:'stop'}],usage:{prompt_tokens:5,completion_tokens:1}});
      const body='data: '+JSON.stringify({choices:[{delta:{content:'回應內容'},finish_reason:'stop'}],usage:{prompt_tokens:14,completion_tokens:12}})+'\n\n'+(mode==='ok'?': warmth-rc 13 905\n\n':'')+'data: [DONE]\n\n';
      return new Response(body,{headers:{'content-type':'text/event-stream','x-warmth-coins':'900','x-warmth-rc':'18'}});
    };
  }});
  p.setDefaultTimeout(30000);
  await p.waitForSelector('.ag-bill');
  const btn=name=>p.getByRole('button',{name,exact:true});
  await btn('查詢餘額與明細').waitFor();
  assert(!await p.evaluate(()=>sent.includes('wallet')));
  await btn('查詢餘額與明細').click();await p.getByText('905 虹幣',{exact:true}).waitFor();
  assert.equal(await p.getByText('測試退回',{exact:true}).count(),0);
  const results=await p.evaluate(async()=>{
    const P=await import('/chizu/ai/providers.mjs'),A=await import('/chizu/ai/charges.mjs');
    const {settings:S}=await import('/chizu/core/settings.mjs'),{usedIn}=await import('/chizu/ai/limits.mjs');
    const owner='usage-test',provider={id:'warmth',type:'warmth',name:'測試',model:'warmth-basic'};
    const chat=async(mode,confirmBudget)=>{
      jobs.push(mode);const before=sent.length;
      try{return await P.chat({provider,messages:[{role:'user',content:'帳本私密測試文字'}],confirmBudget});}
      catch(e){if(sent.length===before)jobs.pop();return {error:e.code};}
    };
    const ok=await chat('ok');const real=usedIn('day').coins;
    const forecast=A.estimate(A.receipts(owner),'warmth','chat',3);
    S.set('ai.limits',{day:{coins:20}});
    let ask='';
    const n=sent.length,skipped=await chat('ok',text=>{ask=text;return false;});
    const noCall=n===sent.length;
    const confirmed=await chat('quota',()=>true);
    S.set('ai.limits',{day:{coins:13}});
    const blocked=await chat('ok',()=>true);
    S.set('ai.limits',{});
    const failure=await chat('failed'),unknown=await chat('unknown'),pending=await chat('interrupted');
    const rows=A.receipts(owner);
    return {ok:ok.coins,real,forecast,ask,skip:skipped.error,noCall,confirmed:confirmed.text,blocked:blocked.error,f:failure.error,u:unknown.error,
      pending:pending.billing,cost:usedIn('day').coins,states:rows.map(r=>r.status),holds:rows.map(r=>r.hold),
      onlyMine:A.receipts('second').length,exposed:/帳本私密測試文字|回應內容/.test(JSON.stringify(rows))};
  });
  assert.deepEqual([results.ok,results.real,results.forecast.tokens,results.forecast.coins,results.cost],[13,13,78,39,13]);
  assert.equal(results.skip,'limit');assert.match(results.ask,/虹幣/);assert(results.noCall);
  assert.equal(results.confirmed,'測試');assert.equal(results.blocked,'limit');
  assert.equal(results.f,'billing');assert.equal(results.u,'billing');assert.equal(results.pending,'pending');
  assert.deepEqual(results.states,['pending','pending','refunded','complete','complete']);
  assert.deepEqual(results.holds,[18,null,null,null,null]);
  assert(!results.exposed);assert.equal(results.onlyMine,0);
  await p.getByText(/2 筆待核對/).waitFor();
  assert.deepEqual(await overflow(p),[]);
  await p.evaluate(async()=>{(await import('/chizu/core/settings.mjs')).settings.set('ledger.veil',true);});
  await p.getByText(/解鎖並顯示金額/).waitFor();
  assert.doesNotMatch(await p.locator('.ag').innerText(),/905|13 虹幣|測試用量/);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 模擬官方用量、虹幣結算與退款、超額前先問、未結算不重扣、隱私與切換帳號');
});
