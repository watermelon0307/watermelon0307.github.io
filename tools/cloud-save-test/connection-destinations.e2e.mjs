// Exercise the normal browser routes against synthetic destinations only.
// Logs contain counters or labels. Never record bearer values or image data.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser();
const old='https://one.fixture.invalid/v1', other='https://two.fixture.invalid/v1';
const first='synthetic-first-token',last='synthetic-second-key',mask='synthe…oken';
const calls=[],errors=[];
try {
  page.on('pageerror',error=>errors.push(error.name));
  await page.route(/^https?:\/\/[^/]+\.fixture\.invalid(?::[0-9]+)?\//,async route=>{
    const request=route.request(),url=new URL(request.url());
    const headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'};
    const auth=(await request.allHeaders()).authorization;
    calls.push({host:url.host,path:url.pathname,auth:auth==='Bearer '+first?'initial':auth==='Bearer '+last?'new':'other'});
    let body={data:[{id:'a'}]};
    if (url.pathname.endsWith('/chat/completions')) {
      headers['Content-Type']='text/event-stream';
      const response='data: '+JSON.stringify({choices:[{delta:{content:'白'}}]})+'\n\ndata: [DONE]\n\n';
      return route.fulfill({status:200,headers,body:response});
    }
    if(url.pathname.endsWith('/images/generations')) body={data:[]};
    return route.fulfill({status:200,headers,body:JSON.stringify(body)});
  });
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'test',nick:'測試'})
    })) localStorage.setItem(k,v);
    window.requestTest=async(path,body,method='POST')=>{
      const r=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:body&&JSON.stringify(body)});
      const data=await r.json();
      return {status:r.status,code:data.code||data.error?.code,ok:data.ok,id:data.id,vision:data.vision,models:data.models};
    };
  });
  async function open(){
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp?.db && window.WarmthOS?.homeReady,null,{timeout:45000});
  }
  await open();
  const api=(...args)=>page.evaluate(args=>window.requestTest(...args),args);
  const original={kind:'openai',model:'stub',apiKey:first,name:'測試',baseUrl:old,vision:true};
  const created=await api('providers',original);
  assert.ok(created.id&&created.status===200);
  const image='settings/image',mcp={name:'工具',enabled:false,url:old,token:first};
  assert.equal((await api(image,original,'PUT')).status,200);
  mcp.id=(await api('mcp',mcp)).id;
  assert.ok(mcp.id);
  const check=async(url,secret)=>assert.deepEqual(await page.evaluate(({url,secret,id,toolId})=>{
    const {db,box,llm}=YWVecMemApp;
    const p=llm.configs().find(x=>x.id===id);
    const image=db.getSetting('image_gen',{});
    const tool=db.getSetting('mcp_servers',[]).find(x=>x.id===toolId);
    return [p?.baseUrl===url,p?.apiKey===secret,image.baseUrl===url,box.decrypt(image.apiKey)===secret,
       tool?.url===url,box.decrypt(tool?.token)===secret,tool?.enabled===false];
  },{url,secret,id:created.id,toolId:mcp.id}),Array(7).fill(true));
  await check(old,first);
  const draft={...original,id:created.id,apiKey:mask,model:''};
  const changes=[other,old.replace('https:','http:'),old.replace('/v1',':7443/v1'),old+'/scope',old.replace('/v1','/V1'),old+'?route=other',
    old.replace('one.','user:pass@one.'),old.replace('one.','one.fixture.invalid.'),'', 'bad url'];
  const blocked=async promise=>{
    const reply=await promise;
    assert.equal(reply.status,400);
    assert.equal(reply.code,'KEY_REQUIRED');
  };
  for (const [i,baseUrl] of changes.entries()){
    const apiKey=[mask,'••••',undefined][i%3];
    const trial={...draft,baseUrl,apiKey};
    const r=await api('providers/test',trial);
    assert.equal(r.ok,false);
    assert.equal(r.code,'NO_KEY');
    const v=await api('providers/test-vision',trial);
    assert.equal(v.ok,false);
    assert.equal(v.vision,null);
    await blocked(api('providers',trial));
    const valid=/^https?:/.test(baseUrl);
    if (valid||!baseUrl) await blocked(api(image,{baseUrl,apiKey},'PUT'));
    if (valid) await blocked(api('mcp',{...mcp,url:baseUrl,token:apiKey}));
    await check(old,first);
  }
  assert.deepEqual(calls,[]);
  console.log('✓ 十種位址改動與空白、遮罩金鑰，模型清單與看圖測試均未傳送。原本三項設定仍可使用');
  const equivalent='https://ONE.fixture.invalid:443/v1/';
  for (const apiKey of [mask,'••••',undefined,'']) {
    const r=await api('providers/test',{...draft,baseUrl:equivalent,apiKey});
    assert.ok(r.ok,JSON.stringify(r));
    assert.deepEqual(r.models,['a']);
  }
  assert.deepEqual(calls.splice(0),Array(4).fill({host:'one.fixture.invalid',path:'/v1/models',auth:'initial'}));
  assert.equal((await api('providers',{...draft,name:'改名',model:'stub'})).status,200);
  assert.equal((await api(image,{stylePrompt:'木桌上的花瓶'},'PUT')).status,200);
  assert.equal((await api('mcp',{...mcp,token:mask,name:'改名'})).status,200);
  await check(old,first);
  console.log('✓ 同一服務允許主機大小寫、預設連接埠與模型網址尾斜線差異，改名或修改提示詞不影響憑證');
  const moved={...draft,baseUrl:other,apiKey:last};
  assert.ok((await api('providers/test',moved)).ok);
  assert.deepEqual(calls.splice(0),[{host:'two.fixture.invalid',path:'/v1/models',auth:'new'}]);
  const vision=await api('providers/test-vision',{...moved,model:'stub'});
  assert.equal(vision.ok,true);
  assert.equal(vision.vision,false);
  assert.deepEqual(calls.splice(0),Array(2).fill({host:'two.fixture.invalid',path:'/v1/chat/completions',auth:'new'}));
  assert.ok(await page.evaluate(id=>YWVecMemApp.llm.configs().find(x=>x.id===id).vision,created.id));
  console.log('✓ 新位址只有在明確提供新金鑰時才能測試，測試結果不覆寫舊服務的看圖能力');
  assert.equal((await api('providers',{...moved,model:'stub'})).status,200);
  assert.equal((await api('mcp',{...mcp,url:other,token:last})).status,200);
  assert.equal((await api(image,{baseUrl:other,apiKey:last},'PUT')).status,200);
  await open();
  await check(other,last);
  assert.deepEqual((await api('providers/'+created.id+'/models',null,'GET')).models,['a']);
  assert.deepEqual(calls.splice(0),[{host:'two.fixture.invalid',path:'/v1/models',auth:'new'}]);
  assert.equal((await api(image,{apiKey:''},'PUT')).status,200);
  assert.ok(await page.evaluate(()=>!YWVecMemApp.db.getSetting('image_gen',{}).apiKey));
  console.log('✓ 重新啟動後三項服務都使用新位址及新金鑰，圖片金鑰可清除');
  assert.deepEqual(errors,[]);
} finally {await browser.close();srv.close();}
