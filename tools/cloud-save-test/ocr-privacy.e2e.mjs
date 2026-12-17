// Real OCR client and image decoding in a fresh, loopback-only browser.
// All network handlers are synthetic and assert the destination before use.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const world = await localBrowser(undefined, [], {
  serve(req,res,path) {
    if (path !== 'ocr-test') return false;
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end('<!doctype html><title>OCR fixture</title>');
    return true;
  }
});
const {base,page}=world;
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  await page.goto(base+'/ocr-test');
  await page.addScriptTag({url:base+'/os/ocr.js'});
  const completed=await page.evaluate(async()=>{
    const checks=[];
    const eq=(actual,expected,why)=>{
      if (JSON.stringify(actual)!==JSON.stringify(expected)) throw Error(why);
      checks.push(why);
    };
    const expectFailure=async (fn,reason)=>{
      const err=await fn().then(()=>null,e=>e);
      if (!err) throw Error(reason);
      checks.push(reason);
      return err.code;
    };
    const api=window.WarmthOCR;
    const primary='https://backend.invalid', service=primary+'/functions/v1/ocr';
    const custom='https://dedicated.invalid/ocr';
    const cfg=window.YOWEN_AUTH_CONFIG={supabaseUrl:primary+'/',supabasePublishableKey:'publishable-fixture'};
    const user={user:{id:'first'},access_token:'fresh-test-token'};
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify(user));
    api.setConfig({mode:'server',key:'fixture-key',server:''});
    const canvas=document.createElement('canvas');
    canvas.width=100; canvas.height=48;
    canvas.getContext('2d').fillRect(2,3,40,20);
    const image=await new Promise(ok=>canvas.toBlob(ok,'image/png'));
    const source='https://assets.invalid/1.png';
    const calls=[], reads=[];
    const json=(v,status=200,headers={})=>new Response(JSON.stringify(v),{status,headers:{...headers,'content-type':'application/json'}});
    const reply=()=>json({text:'本機測試',engine:'vision'});
    let respond=reply;
    window.fetch=async(url,opts={})=>{
      const u=new URL(url);
      if (u.origin==='https://assets.invalid') {reads.push(url);return new Response(image);}
      const type=u.origin==='https://vision.googleapis.com' ? 'vision' :
        u.origin==='https://generativelanguage.googleapis.com' ? 'gemini' : 'server';
      calls.push({type,url,opts});
      if (type==='server') {
        if (![service,custom].includes(url) || opts.headers.Authorization!=='Bearer fresh-test-token' ||
            opts.headers.apikey!==cfg.supabasePublishableKey) throw Error('服務授權目的地錯誤');
      } else if (opts.headers.Authorization || u.search || opts.headers['X-Goog-Api-Key']!=='fixture-key' ||
          String(opts.body).includes('fixture-key')) throw Error('裝置金鑰必須單獨放在 Google 標頭');
      if (opts.redirect!=='error') throw Error('不接受重新導向');
      return respond(type,opts);
    };

    for (const url of ['https://other.invalid/ocr',primary+'/other',service+'?session=example',
      'http://backend.invalid/functions/v1/ocr','https://user@example.invalid/ocr']) {
      api.setConfig({server:url});
      eq([api.serverURL(),api.engineReady(),(await api.serverStatus()).state],['',false,'off'],'非部署端點停用');
      await expectFailure(()=>api.read(image,{noLocal:true}),'只用後端時，不改走裝置金鑰');
    }
    eq(calls.length,0,'自訂位址未獲部署授權，不交付工作階段或圖檔');
    api.setConfig({mode:'local',server:''});
    const readSetting=Storage.prototype.getItem;
    for(const fault of ['blocked','malformed','array']){
      Storage.prototype.getItem=function(k){
        if(k!=='warmth.ocr')return readSetting.call(this,k);
        if(fault==='blocked')throw new DOMException('blocked','SecurityError');
        return fault==='malformed'?'{':'[]';
      };
      try{
        eq([api.engineReady(),(await api.serverStatus()).state],[false,'off'],'無法讀取偏好時停止 '+fault);
        await expectFailure(()=>api.read(image,{noLocal:true}),'無法核對離線偏好時停止 '+fault);
      }finally{Storage.prototype.getItem=readSetting;}
    }
    api.setConfig({mode:'server'});
    const writeSetting=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k==='warmth.ocr')throw new DOMException('full','QuotaExceededError');
      return writeSetting.call(this,k,v);
    };
    try{api.setConfig({mode:'local'});}finally{Storage.prototype.setItem=writeSetting;}
    eq(api.config().mode,'local','設定寫入失敗仍保留本次的離線選擇');
    await expectFailure(()=>api.read(image,{noLocal:true}),'空間不足不恢復舊的遠端讀字');
    eq(calls.length,0,'錯誤期間沒有傳送資料');
    api.setConfig({mode:'server'});
    api.setConfig({server:service+'/'});
    respond=()=>json({ok:true,ready:true,engine:'vision'});
    eq((await api.serverStatus()).state,'ok','後端正常');
    eq(calls[0].url,service,'部署端點規範化');
    cfg.ocrUrl=custom;
    eq(api.serverURL(),'','切換部署後不使用舊位址');
    api.setConfig({server:''});
    eq(api.serverURL(),custom,'可由自行部署的設定明確指定讀字後端');
    respond=reply;
    calls.length=0;
    const out=await Promise.all(Array.from({length:12},()=>api.read(image,{kind:'doc'})));
    eq([out.length,new Set(out.map(x=>x.text)).size,out[0].text,calls.length,calls[0].url],
       [12,1,'本機測試',1,custom],'同一張圖片的十二個同時請求共用一次生成');
    await api.read(image,{kind:'doc'});
    eq(calls.length,1,'同一 Blob 的結果可重用');
    await api.read(image,{kind:'photo'});
    eq(calls.length,2,'不同辨識用途分開處理');
    await api.read(image,{kind:'photo',fresh:true});
    eq(calls.length,3,'手動重新讀取會更新結果');
    const dispatches=calls.map(c=>JSON.parse(c.opts.body).dispatch);
    eq(dispatches.every(id=>/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(id)),true,'傳送隨機讀字收據編號');
    eq(new Set(dispatches).size,3,'新用途及手動重讀各自使用新編號');
    delete cfg.ocrUrl;
    await api.read(image,{kind:'photo'});
    eq([calls.length,calls.at(-1).url],[4,service],'更換部署後清除上一個服務的快取');

    api.setConfig({mode:'auto'});
    for (const reason of ['disconnect','serverError','invalidJson','denied','duplicate','limit','authPending']) {
      sessionStorage.clear();
      calls.length=0;
      respond=type=>{
        if(type!=='server')return json({responses:[{fullTextAnnotation:{text:'禁止額外呼叫'}}]});
        if(reason==='disconnect')throw new TypeError('socket closed');
        if(reason==='duplicate')return json({code:'duplicate'},409);
        if(reason==='limit')return json({code:'rate'},429);
        if(reason==='authPending')return json({code:'auth_unavailable'},503);
        if(reason==='serverError')return json({code:'upstream'},502);
        if(reason==='denied')return json({},404,{'x-should-retry':'false'});
        return new Response('<html>bad gateway</html>',{status:200});
      };
      // A fresh page has no negative health cache. Explicitly probe to reset it.
      const handler=respond;
      respond=()=>json({ok:true,ready:true});
      await api.serverStatus();
      calls.length=0;
      respond=handler;
      await expectFailure(()=>api.read(image,{fresh:true,noLocal:true}),'中斷或拒絕不改走個人金鑰 '+reason);
      await expectFailure(()=>api.read(image,{noLocal:true}),'不由其他背景工作立刻再送 '+reason);
      eq(calls.map(x=>x.type),['server'],'只執行一次 '+reason);
    }
    calls.length=0;
    respond=type=>type==='server'?json({code:'no_key'},503):json({responses:[{fullTextAnnotation:{text:'明確拒絕後使用金鑰'}}]});
    eq((await api.read(image,{fresh:true,noLocal:true})).engine,'vision','後端明確尚未設定時，允許自動模式用裝置金鑰');
    eq(calls.map(c=>c.type),['server','vision'],'明確拒絕後才備援');
    api.setConfig({mode:'key',engine:'gemini'});
    calls.length=0;
    respond=type=>calls.length===1?json({error:{message:'thinking is not supported'}},400):
      json({candidates:[{content:{parts:[{text:'完成'}]}}]});
    eq((await api.read(image,{fresh:true})).text,'完成','明確提示參數不相容時可修正一次');
    eq(calls.map(c=>c.type),['gemini','gemini'],'參數修正未切換服務');
    calls.length=0;
    respond=()=>json({error:{message:'thinking is not supported'}},400,{'x-should-retry':'false'});
    await expectFailure(()=>api.read(image,{fresh:true}),'上游禁止重試就停止');
    eq(calls.length,1,'禁止重試有效');
    calls.length=0;
    api.setConfig({mode:'key',engine:'vision'});
    respond=()=>json({error:{message:'fixture-key SERVICE_DISABLED'}},503);
    const error=await api.read(image,{fresh:true}).catch(e=>e);
    eq(error instanceof Error && !error.message.includes('fixture-key'),true,'上游回顯不得寫入錯誤文字');
    eq(calls.map(c=>c.type),['vision'],'不從 5xx 猜測是否應改用另一個供應商');
    respond=()=>json({});
    await expectFailure(()=>api.read(image,{fresh:true}),'空白的成功本文不能當成確定無字');
    respond=()=>json({responses:[{}]});
    eq((await api.read(image,{fresh:true})).text,'','供應商明確回報無字仍然有效');

    calls.length=0;
    api.setConfig({mode:'server'});
    respond=reply;
    await Promise.all([api.read(source),api.read(source),api.read(source)]);
    eq([reads.length,calls.length],[1,1],'並行相同網址只取一次圖片');
    for (let i=2;i<=64;i++) await api.read('https://assets.invalid/'+i+'.png');
    await api.read(source);
    await api.read('https://assets.invalid/65.png');
    await api.read(source);
    await api.read('https://assets.invalid/2.png');
    eq(calls.length,66,'保留最近 64 筆，命中會更新使用順序');
    const large='https://assets.invalid/data?x='+'a'.repeat(530000);
    await api.read(large); await api.read(large);
    eq(calls.length,68,'不保留超大圖片字串');
    const fresh='https://assets.invalid/fresh.png';
    calls.length=0;
    function paused(){
      let release,started;
      const begin=new Promise(ok=>started=ok);
      const wait=new Promise(ok=>release=ok);
      return {begin,release,run:async()=>{started();await wait;return reply();}};
    }
    const one=paused();
    respond=one.run;
    const pending=api.read(fresh);
    await one.begin;
    const active=calls[0].opts.signal;
    api.setConfig({mode:'local'}); api.setConfig({mode:'server'});
    eq(active.aborted,true,'切換到離線立即停止舊請求，再啟用也不放行');
    const two=paused();
    respond=two.run;
    const next=api.read(fresh);
    await two.begin;
    one.release();
    eq(await expectFailure(()=>pending,'忽略延遲回應'),'cancelled','延遲回應標示已取消');
    const third=api.read(fresh);
    two.release();
    await Promise.all([next,third]);
    eq(calls.length,2,'舊請求完成不會清掉新請求的合併狀態');

    calls.length=0;
    const peer=paused();
    respond=peer.run;
    const shared=api.read(fresh,{fresh:true});
    await peer.begin;
    const oldValue=localStorage.getItem('warmth.ocr');
    const newValue=JSON.stringify({...JSON.parse(oldValue),mode:'local'});
    window.dispatchEvent(new StorageEvent('storage',{key:'acct:demo:warmth.ocr',oldValue,newValue}));
    eq(calls[0].opts.signal.aborted,true,'其他分頁改變服務也會撤銷');
    peer.release();
    await expectFailure(()=>shared,'別的分頁暫停後不交付');
    calls.length=0;
    const auth=paused();
    window.YowenID={accessToken:async()=>{await auth.run();return user.access_token;}};
    const delayed=api.read(fresh);
    await auth.begin;
    document.dispatchEvent(new CustomEvent('yw:owner-leaving'));
    auth.release();
    eq(await expectFailure(()=>delayed,'切換帳號後不交付'),'cancelled','等待憑證時取消');
    eq([calls.length,api.engineReady(),(await api.serverStatus()).state],[0,false,'off'],'切換帳號後不發送');
    await expectFailure(()=>api.read(source),'舊帳號快取已失效');
    return checks;
  });
  assert.deepEqual(errors,[]);
  console.log('✓',completed.length,'項 OCR 服務、權限、快取、取消及斷線測試通過。全程只用合成圖片和本機替身。');
} finally {
  await world.browser.close();
  world.srv.close();
}
