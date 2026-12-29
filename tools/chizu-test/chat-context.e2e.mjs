// 兩個模型都由本機攔截。包含工具結果的對話只在同一授權範圍內繼續。
import assert from 'node:assert/strict';
import {withBrowser} from './browser.mjs';
await withBrowser(async({open})=>{
 const p=await open({size:'phone',path:'/chizu/#/chat',reduced:true});
 await p.locator('html[data-ready]').waitFor({state:'attached'});
 const data=[];
 p.setDefaultTimeout(40000);
 await p.route('**/local-test-*/chat/completions',async r=>{
  const {messages}=r.request().postDataJSON(), latest=messages.at(-1);
  const raw=JSON.stringify(messages);
  const ask=latest.role==='user' && latest.content==='第一輪測試';
  const delta=ask?{tool_calls:[{index:0,id:'call0',function:{name:'list_tasks',arguments:'{"when":"today"}'}}]}:{content:latest.role==='tool'?'已看過清單':latest.content==='第二輪測試'?'回答裡提及隱私關鍵詞':'回答'};
  data.push({i:data.length,provider:r.request().url().split('/').at(-3),last:latest.role,n:messages.length,memory:raw.includes('測試記憶用藍色水壺'),task:raw.includes('我的限定待辦頁'),quoted:raw.includes('隱私關鍵詞'),tool:raw.includes('list_tasks')});
  await r.fulfill({headers:{'content-type':'text/event-stream'},body:'data: '+JSON.stringify({choices:[{index:0,delta,finish_reason:ask?'tool_calls':'stop'}]})+'\n\ndata: [DONE]\n\n'});
 });
 const id=await p.evaluate(async()=>{
   const {store}=await import('./core/store.mjs'),{settings}=await import('./core/settings.mjs');
   const {setRead,areaOf}=await import('./core/privacy.mjs'),{today}=await import('./core/time.mjs');
   settings.set('ai.providers',['a','b'].map(id=>({id,name:'本機測試'+id,type:'openai',base:location.origin+'/local-test-'+id,tools:true,model:'fixture'})));
   settings.set('ai.default','a');settings.set('ai.fast',false);
   setRead(areaOf('plan'),'allow');
   return store.create('task',{title:'我的限定待辦頁',due:today()}).id;
 });
 const ask=async text=>p.evaluate(async text=>{
   const {session}=await import('./modules/chat/session.mjs');
   const s=session(),i=setTimeout(()=>s.stop(),25000);
   try{
     const answer=await s.send(text);
     return {state:answer?.state,personal:answer?.via?.personal,error:answer?.error?.message};
   }finally{clearTimeout(i)}
 },text);

 const sent=async text=>{
   const r=await ask(text);
   assert.equal(r.state,'done',r.error);
   return r;
 };
 const change=key=>p.evaluate(async key=>{
   const {settings}=await import('./core/settings.mjs');
   settings.set('ai.default',key);
 },key);
 const lock=state=>p.evaluate(async({id,state})=>{
   const {store}=await import('./core/store.mjs');
   store.update(id,{locked:state});
 },{id,state});
 const clean=r=>{
   assert.equal(r.task,false,JSON.stringify(r));
   assert.equal(r.quoted,false,JSON.stringify(r));
 };
 assert.equal((await sent('第一輪測試')).personal,true);
 assert.equal(data.at(-1).task,true);
 assert.equal((await sent('第二輪測試')).personal,true);
 assert.equal(data.at(-1).task,true);
 await change('b');
 await sent('新連線不能收到前文');
 clean(data.at(-1));
 await change('a');
 await sent('原本連線仍可接著讀');
 assert.equal(data.at(-1).quoted,true);
 await lock(true);
 await sent('鎖定後的問題');
 clean(data.at(-1));
 await lock(false);
 await sent('解鎖不會帶回舊引用');
 clean(data.at(-1));
 await sent('第一輪測試');
 assert.equal(data.at(-1).task,true);
 await p.evaluate(async()=>{
   const {settings}=await import('./core/settings.mjs');
   settings.set('perm.tool',{list_tasks:'deny'});
 });
 await sent('關閉這個工具後的問題');
 clean(data.at(-1));
 console.log('✓ 同一授權可接續。換模型、鎖定、解鎖、撤回工具權限都不帶舊紀錄');

 // 重新開啟舊格式對話。舊版只在當輪存步驟，下一輪沒有 personal 欄位。
 const restored=await p.evaluate(async()=>{
   const {store}=await import('./core/store.mjs');
   const {session}=await import('./modules/chat/session.mjs');
   const {Session}=await import('./ai/agent.mjs');
   const {settings}=await import('./core/settings.mjs');
   settings.set('perm.tool',{});
   const s=session(), old=structuredClone(s.messages.peek().slice(0,4));
   for (const m of old) if(m.via)delete m.via.personal;
   const t=store.create('chat',{title:'舊格式',messages:old,persona:'chizu'});
   const fresh=new Session({id:t.id});
   const before=fresh.messages.peek().length;
   const answer=await fresh.send('重新打開舊版');
   return [before,answer?.state];
 });
 assert.deepEqual(restored,[4,'done']);
 clean(data.at(-1));
 console.log('✓ 舊格式工具對話保留在畫面，重開後不補送後續引用');

 const pending=await p.evaluate(async id=>{
   const {store}=await import('./core/store.mjs');
   const {areaOf,setRead}=await import('./core/privacy.mjs');
   const {runTool}=await import('./core/registry.mjs');
   setRead(areaOf('plan'),'ask');
   const out=[];
   for(const name of ['get_object','open_page','search_all']){
     store.update(id,{locked:false});
     let calls=0;
     const ctx={source:'ai',consent:async()=>{calls++;store.update(id,{locked:true});return true;}};
     try{
       const r=await runTool(name,name==='search_all'?{query:'限定待辦'}:{id},ctx);
       out.push([name,calls,r.ids?.length===0?'empty':'returned']);
     }catch(e){out.push([name,calls,e.message.includes('上了鎖')?'denied':e.message]);}
   }
   return out;
 },id);
 assert.deepEqual(pending,[['get_object',1,'denied'],['open_page',1,'denied'],['search_all',1,'empty']]);
 console.log('✓ 查詢、讀取或開啟項目在確認前後都要檢查同一筆內容');

 const mid=await p.evaluate(async()=>{
   const {store}=await import('./core/store.mjs');
   const {areaOf,setRead}=await import('./core/privacy.mjs');
   const {session}=await import('./modules/chat/session.mjs');
   const {today}=await import('./core/time.mjs');
   setRead(areaOf('plan'),'allow');
   const task=store.create('task',{title:'即時撤回測試',due:today()});
   const s=session();
   let revoked=false;
   const off=s.messages.subscribe(history=>{
     const answer=history.at(-1);
     if (revoked || !answer?.parts?.some(p=>p.t==='step' && p.name==='list_tasks' && p.status==='ok')) return;
     revoked=true;
     store.update(task.id,{locked:true});
   });
   try {
     const answer=await s.send('第一輪測試');
     return [revoked,answer.state];
   }finally{ off(); }
 });
 assert.deepEqual(mid,[true,'stopped']);
 assert.equal(data.at(-1).last,'user');
 console.log('✓ 工具已讀回的結果在送出前收回，沒有發出第二次請求');

 const memId=await p.evaluate(async()=>{
   const {putMemory}=await import('./ai/memory.mjs');
   return putMemory({text:'測試記憶用藍色水壺'}).id;
 });
 assert.equal((await sent('第二輪測試')).personal,true);
 assert.equal(data.at(-1).memory,true);
 await p.evaluate(async id=>{
   const {putMemory,memories}=await import('./ai/memory.mjs');
   putMemory({...memories().find(x=>x.id===id),private:true});
 },memId);
 await sent('記憶已變成私密');
 assert.equal(data.at(-1).memory,false);
 clean(data.at(-1));
 console.log('✓ 起司罐改成私密後，先前回覆和記憶都不再送出');
 assert.deepEqual(p.errors,[]);
});
