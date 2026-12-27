import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/research',size:'phone',init:()=>{
    if(window!==window.top)return;
    window.YOWEN_AUTH_CONFIG={supabaseUrl:location.origin+'/rs-mock'};
    const access_token='test.'+btoa(JSON.stringify({exp:4102444800}))+'.local';
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({access_token,user:{id:'rs-mock'}}));
    const f=window.fetch.bind(window);window.rsCalls=[];
    window.fetch=async(url,o)=>{
      const u=new URL(url.url||url,location.href);
      if(u.hostname==='zh.wikipedia.org'){
        rsCalls.push({service:'wiki',url:u.href});
        return Response.json({query:{pages:[{pageid:26,title:'圖書室',extract:'圖書室提供閱覽服務。個人不分享的摘記。'}]}});
      }
      if(u.hostname==='api.crossref.org'){
        rsCalls.push({service:'crossref',url:u.href});
        return Response.json({message:{items:[{title:['閱讀調查'],author:[{name:'測試中心'}],DOI:'10.5588/1',abstract:'讀者偏好週末借書。'}]}});
      }
      if(!u.pathname.startsWith('/rs-mock/'))return f(url,o);
      if(u.pathname.endsWith('/quota'))return Response.json({used:{other:5},limits:{other:40}});
      if(!String(o?.body).includes('研究引文'))return Response.json({});
      rsCalls.push({service:'ai',body:o.body});
      const refs=rsCalls.length===3?[1,9]:[1,2];
      const content=JSON.stringify({sections:[{heading:'閱讀時間的差異',text:'有閱覽服務，受訪者偏好週末。',refs}]});
      const body='data: '+JSON.stringify({choices:[{delta:{content},finish_reason:'stop'}]})+'\n\n: warmth-rc 1 90\n\ndata: [DONE]\n\n';
      return new Response(body,{headers:{'content-type':'text/event-stream'}});
    };
  }});
  p.setDefaultTimeout(65000);
  const button=(name,r=p)=>r.getByRole('button',{name,exact:true}).first();
  const sheet=p.locator('.cz-sheet').last();
  const item=()=>p.evaluate(async()=>(await import('/chizu/core/store.mjs')).store.all('research')[0]);
  await button('新增研究').click();
  await sheet.locator('input').first().fill('本機研究題目');
  await button('建立研究').click();
  await button('多來源搜尋').click();
  await sheet.locator('input').first().fill('圖書館');
  assert.equal(await p.evaluate(()=>rsCalls.length),0);
  await button('搜尋公開資料').click();
  for(const title of ['圖書室','閱讀調查'])await p.getByRole('checkbox',{name:'選取 '+title}).click();
  await button('加入 2 份來源').click();
  const calls=await p.evaluate(()=>rsCalls);assert.equal(calls.length,2);
  for(const x of calls)assert.doesNotMatch(decodeURIComponent(x.url),/本機研究題目/);
  for(let i=0;i<2;i++){
    await button('核對原文',p.locator('.rs-source').nth(i)).click();
    await sheet.locator('.rs-excerpts button').first().click();
    await sheet.locator('input').nth(1).fill('開放服務');
    await sheet.locator('input').last().fill('只供個人閱讀');
    await button('儲存引文').click();
    await p.locator('.rs-excerpts').waitFor({state:'detached'});
  }
  await p.getByText('觀點比較',{exact:true}).first().click();
  await p.locator('.rs-matrix').waitFor();
  assert.equal(await p.locator('.rs-matrix blockquote').count(),2);
  await p.getByText('報告',{exact:true}).first().click();
  await button('AI 整理報告').click();
  await button('確認送出引文').click();
  await p.getByText(/找不到這個引文編號/).waitFor();
  assert.equal((await item()).report.length,0);
  await button('確認送出引文').click();
  await button('採用這份報告').click();
  await p.locator('.rs-para').waitFor();
  const alive=await item();
  assert.equal(alive.report.length,1);
  assert.deepEqual(alive.report[0].refs,alive.evidence.map(e=>e.id));
  const model=await p.evaluate(()=>rsCalls.filter(x=>x.service==='ai'));
  assert.equal(model.length,2);
  assert.doesNotMatch(model[0].body,/個人不分享的摘記|只供個人閱讀/);
  await p.reload();
  await p.locator('.rs-para').waitFor();
  const dl=p.waitForEvent('download');await button('匯出 Markdown').click();
  const file=await readFile(await (await dl).path(),'utf8');
  assert.match(file,/閱讀時間的差異/);assert.match(file,/\[1\] \[2\]/);
  assert.match(file,/只供個人閱讀/);
  assert.deepEqual(await overflow(p),[]);
  await button('存成筆記').click();
  const saved=await p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    return store.all('note').find(n=>n.title==='本機研究題目');
  });
  assert.equal(saved.links[0].to,alive.id);
  const result=await p.evaluate(async()=>{
    const R=await import('/chizu/core/registry.mjs'),{settings}=await import('/chizu/core/settings.mjs');
    const {store}=await import('/chizu/core/store.mjs'),d=store.all('research')[0];
    const args={id:d.id};
    const rows=(await R.runTool('research_sources',args,{source:'user'})).data;
    const total=(await R.runTool('research_matrix',args,{source:'user'})).data.length;
    const prev=rsCalls.length;
    settings.set('ai.localOnly',true);
    let denied=false;
    try{await R.runTool('research_search',{query:'關鍵字'},{source:'user'});}catch{denied=true;}
    store.update(d.id,{locked:true});
    return {rows:rows.length,total,denied,connected:rsCalls.length!==prev,locked:(await R.runTool('research_list',{},{})).data.length};
  });
  assert.deepEqual(result,{rows:2,total:2,denied:true,connected:false,locked:0});
  assert.deepEqual(p.errors,[]);
  console.log('✓ 公開搜尋前不連線、跨來源取證、錯誤引註拒絕、個人解讀隔離、採用和重開、筆記及報告匯出');
});
