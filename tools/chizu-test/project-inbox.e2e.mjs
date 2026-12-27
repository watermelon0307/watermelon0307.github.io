// 權杖和回應均為測試資料。攔截全部第三方請求，驗證本機確認與撤回流程。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

const sample={
  'api.github.com':[{state:'open',number:8,title:'測試議題',body:'僅本機保存',milestone:{due_on:'2026-12-30T00:00:00Z'}},
    {number:9,title:'另一件議題',body:'手動選擇'},{number:10,title:'合併請求',pull_request:{}}],
  'gitlab.com':[{iid:6,title:'專案問題'}],
  'api.figma.com':{comments:[{id:'f1',message:'留言匯入'}]},
  'api.todoist.com':{results:[{id:'t2',content:'試用待辦',due:{date:'2026-11-10'}}]},
  'api.notion.com':{results:[{type:'paragraph',id:'n7',paragraph:{rich_text:[{plain_text:'筆記內容'}]}}]}
};
const token='fixture-temporary-credential';
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/agents/services',size:'small'});
  p.setDefaultTimeout(26000);
  let stall;
  const calls=[],btn=name=>p.getByRole('button',{name,exact:true}).last();
  const box=name=>p.getByRole('checkbox',{name,exact:true}).last();
  const data=()=>p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    return [...store.all('task'),...store.all('note')].filter(x=>x.props?.externalItem).map(x=>[x.kind,x.title,x.secret,x.props.externalItem]);
  });
  for(const host of Object.keys(sample))await p.route('https://'+host+'/**',async r=>{
    const req=r.request(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'Authorization,Content-Type,X-Figma-Token,Notion-Version,PRIVATE-TOKEN,X-GitHub-Api-Version','access-control-allow-methods':'GET,OPTIONS'};
    if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
    const h=req.headers();
    calls.push([host,req.method(),req.url().includes(token),h.authorization||h['private-token']||h['x-figma-token']]);
    if(stall)await stall;
    return r.fulfill({headers,json:sample[host]}).catch(()=>{});

  });
  const find=p.getByPlaceholder('搜尋連接與服務');
  await find.fill('github');
  await p.getByText('GitHub',{exact:true}).first().click();
  await p.getByPlaceholder('owner/repo').fill('fixture/testing');
  await p.locator('.cs-setup input[type=password]').fill(token);
  await btn('加入連線').click();
  const inbox=btn('選取匯入');
  await inbox.waitFor();
  await inbox.click();
  await btn('讀取清單').waitFor();
  assert.equal(calls.length,0);
  await btn('讀取清單').click();
  await box('測試議題').waitFor();
  assert.equal(await box('合併請求').count(),0);
  assert.equal(await btn('匯入選取的 0 筆').isDisabled(),true);
  await box('測試議題').click();
  assert.deepEqual(await data(),[]);
  await btn('取消').click();
  assert.deepEqual(await data(),[]);
  const read=async()=>{await inbox.click();await btn('讀取清單').click();await box('測試議題').waitFor();};
  await read();
  await box('測試議題').click();
  assert.equal(await p.getByRole('switch',{name:'設為私密'}).getAttribute('aria-checked'),'true');
  await btn('匯入選取的 1 筆').click();
  await p.locator('.cs-import').waitFor({state:'hidden'});
  assert.deepEqual(await data(),[['task','測試議題',true,'github:fixture/testing:8']]);
  await read();
  assert.ok(await box('測試議題').isDisabled());
  assert.deepEqual(await overflow(p),[]);
  await btn('取消').click();
  await p.evaluate(async()=>{(await import('/chizu/core/store.mjs')).store.undo();});
  assert.deepEqual(await data(),[]);
  await read();
  await box('另一件議題').click();
  await p.evaluate(async()=>{
    const C=await import('/chizu/connect/index.mjs');
    await C.updateConnection(C.connections.peek().find(c=>c.service==='github').id,{allow:[]});
  });
  await box('測試議題').waitFor({state:'hidden'});
  assert.equal(await btn('匯入選取的 1 筆').count(),0);
  await btn('取消').click();
  assert.deepEqual(await data(),[]);
  const results=await p.evaluate(async token=>{
    const C=await import('/chizu/connect/index.mjs'),out=[];
    for(const [service,target] of [['gitlab','group/repo'],['figma','case_12'],['todoist',''],['notion','f'.repeat(32)]]){
      const c=await C.addConnection(service,{config:{target},secrets:{token},test:false});
      const {items}=await C.runAction(c.id,'list');out.push(items[0]?.title);
      await C.dropConnection(c.id);
    }
    return [out,JSON.stringify(C.connections.peek()).includes(token)||JSON.stringify(localStorage).includes(token)];
  },token);
  assert.deepEqual(results,[['專案問題','留言匯入','試用待辦','筆記內容'],false]);
  assert.equal(calls.length,8);
  for(const [host,method,leak,credential] of calls){
    assert.equal(method,'GET');assert.equal(leak,false);
    assert.equal(credential,['gitlab.com','api.figma.com'].includes(host)?token:'Bearer '+token);
  }
  const pinned=await p.evaluate(async()=>{
    const C=await import('/chizu/connect/index.mjs'),id=C.connections.peek()[0].id;
    await C.updateConnection(id,{allow:['read']});
    try{await C.updateConnection(id,{config:{target:'other/test'}});return false;}
    catch{return true;}
  });
  assert.ok(pinned);
  let resume;
  stall=new Promise(resolve=>{resume=resolve;});
  try{
    const started=p.waitForRequest(r=>r.url().startsWith('https://api.github.com/')&&r.method()==='GET');
    await inbox.click();await btn('讀取清單').click();await started;
    await p.evaluate(async()=>{
      const {me}=await import('/chizu/core/account.mjs');
      me.value={signedIn:true,id:'second-test-person'};
    });
    await p.getByText('連線或權限已變更，請重新開啟。').waitFor({timeout:6600});
    assert.equal(await box('測試議題').count(),0);
  }finally{resume();}
  assert.deepEqual(await data(),[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 五種唯讀連接、逐筆確認、私密待辦、取消、略過重複、整批撤銷與中斷授權');
});
