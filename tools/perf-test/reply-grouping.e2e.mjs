// Real local sender, router, conversation rows and stream parser. Only the
// provider is a deterministic test double. The measured interval stops at the
// outbound request, so it says nothing about remote time to first token.
import {strict as assert} from 'node:assert';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,browser,base,srv,context}=await localBrowser();
const errors=[];
page.on('pageerror',e=>errors.push(e.name));
try {
  await context.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'test',nick:'測試'})
    }))localStorage.setItem(k,v);
    const native=window.fetch;
    const probe=window.probe={calls:[],waits:[]};
    window.fetch=function(url,options={}){
      if(!String(url?.url||url).startsWith('https://timeline.invalid/'))return native.call(this,url,options);
      const data=JSON.parse(options.body);
      if(!data.stream)return Promise.resolve(Response.json({choices:[
        {message:{role:'assistant',content:'{}'},finish_reason:'stop'}]}));
      const input=JSON.stringify(data.messages);
      // A background memory pass can include a copy of this dialogue.
      // Identify the actual role prompt separately from its quoted history.
      const direct=input.includes('窗台上長出')&&String(data.messages[0]?.content).includes('你是「禾青」');
      if(direct)probe.calls.push({
        localMs:Math.round(performance.now()-probe.start),
        persona:input.includes('貓咪繪本'),mood:input.includes('身體天氣')
      });
      const msg=JSON.stringify({choices:[{index:0,delta:{content:direct?'那是新發的嫩芽。':'{}'},finish_reason:null}]});
      const end=JSON.stringify({choices:[{index:0,delta:{},finish_reason:'stop'}]});
      return Promise.resolve(new Response('data: '+msg+'\n\ndata: '+end+'\n\ndata: [DONE]\n\n',
        {headers:{'content-type':'text/event-stream; charset=utf-8'}}));
    };
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp?.llm && window.WarmthOS?.homeReady,null,{timeout:45000});
  await page.evaluate(async()=>{
    const {data,bus}=YWVecMemApp;
    data.tuning.alive.typoChance=0;
    data.tuning.chat.voiceMessageChance=0;
    const post=window.post=async(path,body,method='POST')=>{
      const r=await fetch('/api/'+path,{method,headers:{'content-type':'application/json'},body:JSON.stringify(body)});
      if(!r.ok)throw Error('Bad fixture '+path+' '+r.status);
      return r.json();
    };
    await post('providers',{kind:'openai',name:'本機測試',baseUrl:'https://timeline.invalid/v1',
      apiKey:'local-fixture-only',model:'test-chat',makeDefault:true});
    const made=await post('characters',{name:'禾青',data:{age:26,persona:'在圖書館工作，喜歡貓咪繪本和園藝。'}});
    probe.actor=made.character.id;
    probe.room=made.conversationId;
    probe.path='conversations/'+probe.room;
    bus.subscribe(ev=>{
      if(ev.type==='burst'&&ev.n>0&&ev.conversationId===probe.room){
        probe.waits.push({ms:ev.until-Date.now(),mode:ev.mode,why:ev.why});
      }
    });
  });
  const endings=['','','','？','你覺得呢','。'];
  for(const [i,end] of endings.entries()){
    await page.evaluate(async({i,end})=>{
      if(i===5)await post(probe.path,{settings:{burst:'off'}},'PUT');
      probe.start=performance.now();
      await post(probe.path+'/messages',{
        text:'窗台上長出兩片新葉了 '+i+end,replyAs:'text',operationId:'warmth_local_submit_'+i
      });
    },{i,end});
    await page.waitForFunction(i=>probe.calls.length>i&&
      YWVecMemApp.db.get("SELECT COUNT(*) n FROM messages WHERE conversation_id=? AND sender=? AND kind='text' AND content LIKE '%嫩芽%'",
        probe.room,probe.actor).n>i,i,{timeout:20000});
  }
  const result=await page.evaluate(()=>{
    const summary=WarmthFluid.snapshot();
    return {calls:probe.calls,waits:probe.waits,auto:summary['reply-batch'],prep:summary['reply-prepare'],
      stored:YWVecMemApp.db.get("SELECT COUNT(*) n FROM messages WHERE meta LIKE '%batchWaitMs%' OR meta LIKE '%reply-batch%'").n};
  });
  console.log('Local submission',JSON.stringify(result));
  assert.equal(result.calls.length,endings.length);
  assert.ok(result.calls.every(v=>v.persona&&v.mood));
  assert.deepEqual(result.waits.map(v=>v.why),['','','','end','done']);
  // The timer is tested with a virtual clock in burst-recovery.test.mjs.
  // Here assert the announced deadlines rather than CI scheduling speed.
  result.waits.forEach(({mode,ms},i)=>{
    assert.equal(mode,'auto');
    assert.ok(ms<=[1100,1100,1100,700,450][i]);
  });
  assert.equal(result.auto.n,5);
  assert.equal(result.prep.n,6);
  assert.equal(result.stored,0);
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
