// Use the real local DB, API, queue and review card. The work harness only
// intercepts the provider. No live model, keys or wallet are involved.
import assert from 'node:assert/strict';
export async function run({p,get,api,until,say,role,parent,conv,calls,docs,HOST,hold,ok}){
  const review=p.locator('#ywk-root .ywk-sheet');
  const start=review.getByText('開始寫',{exact:true});
  const grant=mode=>get('/api/core/files/'+parent+'/sharing',{actor:role,mode});
  const item=()=>get('/api/core/workspace/'+role+'/item?path='+encodeURIComponent('旅行計畫/行程.md'));
  const original=await item(),doc=()=>get('/api/core/files/'+original.id);
  const initialCount=calls.filter(c=>c.doc).length;
  const count=()=>calls.filter(c=>c.doc).length-initialCount;
  const unchanged=async()=>{
    const latest=await doc();
    assert.equal(latest.rev,original.rev);
    assert.equal(latest.body,original.body);
  };
  const proposal=async(name)=>{
    await say(name,['先看看。[[工作區 動作=修改 路徑=旅行計畫/行程.md 內容=第二天改成散步]]']);
    await start.waitFor();
  };
  const closed=()=>review.waitFor({state:'detached'});
  const probe=()=>p.evaluate(()=>window.workProbe);
  await p.evaluate(()=>{
    const request=window.fetch;
    const state=window.workProbe={contexts:[],abort:0,actions:[],reviews:[],writes:0};
    window.fetch=async function(path,init){
      const url=String(path),workspace=url.startsWith('/api/core/workspace/');
      const write=init?.method==='POST';
      if(write && (url==='/api/core/files/asset'||workspace&&!url.endsWith('/check')))state.writes++;
      if(write && url==='/api/ai/design'){
        const data=JSON.parse(init.body);
        if(data.workspace){
          state.reviews.push(data.expectedRoute?.model);
          init.signal.addEventListener('abort',()=>state.abort++,{once:true});
        }
      }
      const action=url.endsWith('/action') && write && JSON.parse(init.body)?.mark==='file';
      if(action && state.pause){
        state.pause=false;
        await new Promise(ok=>{window.releaseReceipt=ok;state.waiting=true;});
      }
      const response=await request.apply(this,arguments);
      if(action)state.actions.push(response.status);
      if(workspace && url.includes('/context?')){
        const data=await response.clone().json();
        state.contexts.push({actor:data?.id,keys:Object.keys(data||{}).sort(),proof:data?.work});
      }
      return response;
    };
  });

  await proposal('先研究路線');
  assert.match(await review.innerText(),/gpt-4o-mini/);
  const initial=await probe();
  const context=initial.contexts.at(-1);
  assert.deepEqual(context.keys,['avatar','id','name','text','work']);
  assert.equal(context.actor,role);
  const check=workspace=>api('/api/core/workspace/'+role+'/check',{workspace});
  for(const [key,value] of Object.entries({source:'missing',conv:'other',scope:'stale',
    actor:'different',created:0,version:'edited'}))
    assert.equal((await check({...context.proof,[key]:value})).status,409,key);
  await grant('r');
  await closed();
  assert.equal(count(),0);
  await unchanged();
  ok('核對角色、來源訊息、對話與存檔，分享改成唯讀時取消舊提案');

  await grant('w');
  await proposal('第二天想散步');
  await get('/api/providers',{kind:'openai',name:'切換後的模型',baseUrl:'https://'+HOST+'/v1',
    apiKey:'dummy-for-test',model:'review-after-switch',makeDefault:true});
  await start.click();
  await review.getByText(/模型設定已變更/).waitFor();
  assert.match(await review.innerText(),/review-after-switch/);
  assert.equal(count(),0,'changing providers must not submit the prompt before another review');
  const release=hold();
  try {
    docs.push('# 舊確認卡的回覆');
    await start.click();
    await until(()=>count()===1,'等待測試模型開始');
    await grant('');
    await closed();
    assert.equal((await probe()).abort,1);
  } finally { release(); }
  assert.deepEqual((await probe()).reviews,['gpt-4o-mini','review-after-switch']);
  await unchanged();
  ok('切換模型先重新確認，生成中撤回分享會停止請求，延遲回覆不能覆寫文件');

  await grant('w');
  await p.evaluate(()=>{workProbe.pause=true;});
  const at=await say('讀一下今天的行程',['好。[[工作區 動作=讀取 路徑=旅行計畫/行程.md]]']);
  await p.waitForFunction(()=>window.workProbe.waiting);
  await grant('');
  await p.evaluate(()=>window.releaseReceipt());
  await until(async()=>(await probe()).actions.length,'等待讀取回執');
  assert.deepEqual((await probe()).actions,[409]);
  assert.equal(calls.slice(at).filter(c=>c.chat).length,1);
  assert.ok(!calls.slice(at).some(c=>c.all.includes('<<<檔案資料')));
  ok('讀取後才撤回分享，過期回執無法把內容傳到後續對話');

  await grant('w');
  const late=hold(true);
  const when=await say('第一次查看行程',['我讀讀看。[[工作區 動作=讀取 路徑=旅行計畫/行程.md]]','不能保存的過時答覆']);
  try {
    await until(()=>calls.slice(when).some(c=>c.chat && c.all.includes('<<<檔案資料')),'模型開始解讀檔案');
    await grant('');
    await until(async()=>(await probe()).actions.length===2,'回執已送達');
  } finally { late(); }
  await grant('w');
  await proposal('移除測試提案');
  const history=await get('/api/conversations/'+conv+'/messages?limit=35');
  assert.ok(!history.some(m=>m.content?.includes('不能保存的過時答覆')));
  ok('回執已送達後才撤回分享，延遲的回答不會寫回聊天室');
  const removed=(await probe()).contexts.at(-1).proof;
  const status=await p.evaluate(async id=>(await fetch('/api/messages/'+encodeURIComponent(id),{method:'DELETE'})).status,removed.source);
  assert.equal(status,200);
  await closed();
  assert.equal((await check(removed)).status,409);
  assert.equal(count(),1);
  ok('刪除發出請求的訊息時，已開啟的提案也失效');

  await proposal('再次預覽');
  docs.push('# 新建議\n\n散步');
  await start.click();
  await review.getByText('存進工作區').waitFor();
  await p.evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving')));
  await closed();
  const final=await probe();
  assert.equal(final.writes,0);
  assert.deepEqual(final.actions,[409,200]);
  assert.ok(final.contexts.every(c=>c.actor===role && c.proof.conv===conv));
  ok('帳號交接立即卸除預覽、取消工作，沒有存檔或後續回覆');
}
