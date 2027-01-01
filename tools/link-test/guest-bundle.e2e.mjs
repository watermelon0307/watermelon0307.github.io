// Use the real local endpoint. Hold the consent read and the public
// module independently. No external requests, accounts, messages or models.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,srv,base}=await localBrowser();
try {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(origin=>{
    if(top!==window||location.origin!==origin)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>window.replyConfig||{},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1',
      'warmth.create.auto':'off',yowen_session:JSON.stringify({id:'guest-fixture',login:'guest',nick:'測試'})
    }))localStorage.setItem(k,v);
  },new URL(base).origin);
  let count=0,books=0;
  await page.route('**/os/link-book.mjs*',async route=>{
    if(++books===1)return route.abort();
    await route.continue();
  });
  const hold=Promise.withResolvers();
  await page.route('**/os/link-dialogue.mjs*',async route=>{
    count++;
    assert.equal(new URL(route.request().url()).search,'');
    if(count===1)return route.abort();
    await hold.promise;
    await route.continue();
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp&&window.WarmthOS?.homeReady,null,{timeout:50000});
  assert.equal(books,0);
  assert.equal(count,0,'the desktop must not request room dialogue code');
  await page.evaluate(()=>{
    const app=YWVecMemApp,{db}=app,now=Date.now();
    const req=window.fetch;
    const posts={},done={},controllers={},reads=[],models=[],release={};
    window.replyConfig={supabaseUrl:location.origin+'/fixture'};
    window.YowenID={...window.YowenID,mode:'supabase',session:()=>({id:'fixture'}),accessToken:async()=>'synthetic'};
    window.fetch=async(url,opt)=>{
      if(url!==window.replyConfig.supabaseUrl+'/rest/v1/rpc/warmth_link_ai')return req(url,opt);
      const {p_room:key}=JSON.parse(opt.body);
      reads.push(key);
      if(key==='held')await new Promise(resolve=>release[key]=resolve);
      if(key==='denied')return Response.json({},{status:403});
      return Response.json({enabled:true,consent:true,epoch:'current',book:'社團編號'+key,
        book_parts:key.startsWith('topics')?{base:'社團編號'+key,topics:[]}:undefined,
        lines:[{id:14,who:'小夏',text:'借新書嗎？',bot:false,me:false}]});
    };
    app.llm.get=()=>({name:'guest-test',stream:async request=>{
      const text=JSON.stringify([request.system,request.messages]);
      const key=Object.keys(posts).find(k=>text.includes('社團編號'+k));
      if(!key||!text.includes('角色編號'+key)||text.includes('偽造')||
        Object.keys(posts).some(k=>k!==key&&(text.includes('角色編號'+k)||text.includes('社團編號'+k))))throw Error('wrong room');
      models.push(key);
      return '我去整理書單。';
    }});
    function send(key){
      const id='book_'+key;
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        id,'讀者',JSON.stringify({persona:'角色編號'+key,proactiveOff:true}),now,now);
      const ctrl=controllers[key]=new AbortController();
      posts[key]=req('/api/link/reply',{method:'POST',signal:ctrl.signal,headers:{'Content-Type':'application/json'},
        body:JSON.stringify({characterId:id,roomId:key,epoch:'current',messageId:14,book:'偽造'})})
        .then(async r=>({status:r.status,...await r.json()}))
        .catch(e=>{if(ctrl.signal.aborted)return {text:null};throw e})
        .finally(()=>done[key]=true);
    }
    window.qa={posts,reads,models,done,controllers,release,send,req};
  });
  const missed=await page.evaluate(()=>{qa.send('missing');return qa.posts.missing});
  assert.equal(missed.status,503);
  assert.equal(missed.code,'guest_dialogue');
  assert.equal(missed.text,null);
  assert.equal(count,1);
  await page.evaluate(()=>qa.send('held'));
  await page.waitForFunction(()=>qa.release.held);
  // A second attempt must already be in flight even while permission is pending.
  for(let i=0;count<2 && i<100;i++)await new Promise(resolve=>setTimeout(resolve,25));
  assert.equal(count,2);
  await page.evaluate(()=>{
    qa.release.held();
    for(const key of ['cancel','rename','denied','quiet'])qa.send(key);
  });
  await page.waitForFunction(()=>qa.reads.length===6 && qa.done.denied);
  const blocked=await page.evaluate(async()=>{
    qa.controllers.cancel.abort();
    YWVecMemApp.db.run('UPDATE characters SET name=? WHERE id=?','新名字','book_rename');
    return {models:qa.models,cancel:(await qa.posts.cancel).text,denied:(await qa.posts.denied).status};
  });
  assert.deepEqual(blocked,{models:[],cancel:null,denied:403});
  assert.equal(count,2,'coalesce simultaneous requests and do not retry in the background');
  hold.resolve();
  const first=await page.evaluate(async()=>{qa.send('topics1');return qa.posts.topics1});
  assert.equal(first.status,409);
  assert.equal(first.code,'guest_book');
  assert.equal(first.text,null);
  assert.equal(books,1);
  const result=await page.evaluate(async()=>{
    const text=async k=>!!(await qa.posts[k]).text;
    const rows={held:await text('held'),quiet:await text('quiet'),rename:await text('rename')};
    qa.send('topics2');
    if(!await text('topics2'))throw Error('world book did not recover');
    const practice=await qa.req('/api/link/practice',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({op:'forget',id:'fixture'})});
    qa.send('again');
    return {rows,practice:practice.ok&&(await practice.json()).ok,again:await text('again'),models:qa.models.sort()};
  });
  assert.deepEqual(result,{rows:{held:true,quiet:true,rename:false},practice:true,again:true,models:['again','held','quiet','topics2']});
  assert.equal(count,2);
  assert.equal(books,2,'discarding a draft must not fetch the old book module');
  assert.deepEqual(errors,[]);
  console.log('首頁零載入。中斷後重試一次，授權與下載並行。取消、改名、拒絕授權的房間沒有呼叫模型。');
} finally { await browser.close();srv.close(); }
