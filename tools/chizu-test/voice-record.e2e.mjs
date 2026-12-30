// 測試頁面自行提供錄音器、串流與轉文字回應。不存取裝置、不連外。
import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

function init(){
  const log=window.recorderTest={requests:0,started:0,stopped:0,network:0,permission:false};
  const grant=async opts=>{
    if(!opts.audio||opts.video!==false)throw Error('不應請求影像');
    log.requests++;
    const track=Object.assign(new EventTarget(),{enabled:true,stop(){if(!this.over)log.stopped++;this.over=true;}});
    const stream={getTracks:()=>[track],getAudioTracks:()=>[track]};
    if(log.permission)return stream;
    return new Promise(ok=>{log.grant=()=>ok(stream);});
  };
  // WebKit 可能在啟動後換掉原本的 MediaDevices。固定在 navigator 上，並在按鈕啟用前驗證。
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:grant}});
  log.acquire=grant;
  Object.defineProperty(window,'MediaRecorder',{value:class{
    mimeType='audio/wav';
    state='inactive';
    start(){log.started++;this.state='recording';}
    pause(){this.state='paused';}
    resume(){this.state='recording';}
    stop(){
      this.state='inactive';
      const b=new Uint8Array(16044),v=new DataView(b.buffer);
      b.set([82,73,70,70]);v.setUint32(4,16036,true);
      b.set([87,65,86,69,102,109,116,32],8);v.setUint32(16,16,true);
      v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);
      v.setUint32(28,16000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);
      b.set([100,97,116,97],36);v.setUint32(40,16000,true);
      queueMicrotask(()=>{
        this.ondataavailable?.({data:new Blob([b],{type:'audio/wav'})});
        this.onstop?.();
      });
    }
  }});
  const native=window.fetch;
  window.fetch=(url,options)=>{
    if(!String(url).startsWith('https://transcriber.invalid'))return native(url,options);
    log.network++;
    log.upload=options.body.get('file').size;
    if(log.delay){
      return new Promise((ok,no)=>options.signal.addEventListener('abort',()=>{
        log.cancelled=true;
        no(new DOMException('取消','AbortError'));
      },{once:true}));
    }
    return Promise.resolve(new Response(JSON.stringify({
      text:'等待核對。',segments:[{start:0,end:.95,text:'等待核對。'}]
    })));
  };
}

await withBrowser(async({open})=>{
  const p=await open({size:'small',path:'/chizu/#/voice',init,reduced:true});
  p.setDefaultTimeout(32000);
  const btn=name=>p.getByRole('button',{name,exact:true});
  const input=name=>p.getByRole('textbox',{name,exact:true});
  const results=()=>p.evaluate(()=>{const {requests,started,stopped,network}=recorderTest;return [requests,started,stopped,network];});
  await p.locator('.vs-page').waitFor();
  assert.equal(await p.evaluate(()=>navigator.mediaDevices.getUserMedia===recorderTest.acquire),true);
  assert.deepEqual(await results(),[0,0,0,0]);
  const protectedDraft=()=>p.evaluate(async()=>{
    await (await import('./core/store.mjs')).flush();
    return !dispatchEvent(new Event('beforeunload',{cancelable:true}));
  });
  assert.equal(await protectedDraft(),false);
  await btn('開始錄音').click();
  await btn('取消錄音').click();
  await p.evaluate(()=>{recorderTest.grant();recorderTest.permission=true;});
  await p.waitForFunction(()=>recorderTest.stopped===1);
  assert.deepEqual(await results(),[1,0,1,0]);

  await btn('開始錄音').click();
  await btn('暫停').click();
  assert.equal(await protectedDraft(),true);
  await btn('加標記').click();
  await input('標記 1').fill('小組決議');
  await btn('繼續錄音').click();
  await btn('完成錄音').click();
  await btn('下載音檔').waitFor();
  assert.deepEqual(await results(),[2,1,2,0]);
  assert.equal(await input('標記 1').inputValue(),'小組決議');
  const keep=async name=>{
    const event=p.waitForEvent('download');
    await btn(name).click();
    assert.equal(await (await event).failure(),null);
  };
  await keep('Markdown');
  assert.equal(await protectedDraft(),true,'原音尚未下載');
  await keep('下載音檔');
  assert.equal(await protectedDraft(),false);
  console.log('✓ 提醒只在錄音中與成果尚未存出時存在，標記與原音分開保護');
  console.log('✓ 未點擊前不取得麥克風，撤銷後不啟動，暫停與完成後保留標記且不傳送');

  await p.evaluate(async()=>{
    window.change=(await import('/chizu/core/settings.mjs')).settings.set;
    change('ai.providers',[{type:'openai',id:'demo',name:'語音測試',base:'https://transcriber.invalid/v1',audioModel:'fixture'}]);
  });
  await btn('轉成逐字稿').click();
  await p.getByText(/transcriber\.invalid/).first().waitFor();
  await btn('取消').last().click();
  assert.deepEqual(await results(),[2,1,2,0]);
  await btn('轉成逐字稿').click();
  await btn('傳送').last().click();
  assert.equal(await input('字幕 1').inputValue(),'等待核對。');
  assert.equal(await p.evaluate(()=>recorderTest.upload),16044);
  await input('字幕 1').fill('核對後的內容');
  await p.evaluate(()=>{recorderTest.delay=true;});
  await btn('轉成逐字稿').click();
  await btn('替換').last().click();
  await btn('傳送').last().click();
  await p.waitForFunction(()=>recorderTest.network===2);
  await btn('停止').click();
  await p.waitForFunction(()=>recorderTest.cancelled);
  assert.equal(await input('字幕 1').inputValue(),'核對後的內容');
  await p.evaluate(()=>change('ai.read',{know:'off'}));
  await p.getByText('尚未授權 AI 處理錄音。',{exact:true}).waitFor();
  assert.equal(await btn('轉成逐字稿').count(),0);
  assert.deepEqual(await results(),[2,1,2,2]);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 顯示實際目的地，拒絕不傳、按確認才傳，重新辨識中按停止保留原稿');
  await p.context().close();
});
