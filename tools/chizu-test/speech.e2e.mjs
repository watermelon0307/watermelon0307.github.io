// 不開真實麥克風，不連語音服務。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/chat',size:'phone'});
  p.setDefaultTimeout(45000);
  await p.waitForSelector('.ch-in');
  await p.evaluate(async()=>{
    const {session}=await import('/chizu/modules/chat/session.mjs');
    window.voiceSession=session();
    window.speech=await import('/chizu/core/speech.mjs');
    window.sent=[];window.played=[];window.aborted=0;window.started=0;
    window.voiceSession.send=async text=>{
      window.sent.push(text);
      return {id:'fixture',parts:[{t:'text',text:'好。第二句。'}]};
    };
    window.SpeechRecognition=class{
      static available(){return window.ready??'available';}
      processLocally=false;
      start(){window.rec=this;window.started++;}
      sample(text){
        const data=[{transcript:text}];data.isFinal=true;
        this.onresult({resultIndex:0,results:[data]});
      }
      stop(){this.onend();}
      abort(){window.aborted++;this.onend();}
    };
    window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:new class extends EventTarget{
      getVoices(){return window.delay?[]:[{lang:'zh-TW',localService:true},{lang:'ja-JP',localService:false}];}
      speak(u){window.played.push(u.text);window.currentU=u;u.onstart?.({charIndex:0});}
      cancel(){}
    }()});
  });
  const result=await p.evaluate(async()=>{
    const s=window.speech;
    window.delay=true;
    const task=s.speak('取消。',{id:'fixture'});
    s.stopSpeak();window.delay=false;
    speechSynthesis.dispatchEvent(new Event('voiceschanged'));
    await task;
    // 知識卡指定離線發音。裝置只提供線上語音時，不得送出文字。
    try{await s.speak('木漏れ日',{id:'flash',lang:'ja-JP',localOnly:true});}
    catch(e){window.blocked=e.message;}
    const cues=[];
    const second=s.speak('只讀第一句。跳過。',{onCue:event=>cues.push([event.type,event.index])});
    await Promise.resolve();
    currentU.onboundary({charIndex:2});currentU.onpause({charIndex:3});
    currentU.onresume({charIndex:3});currentU.onerror({error:'interrupted'});
    await second;
    return {played:window.played,cues,idle:!s.speaking.peek(),blocked:window.blocked};
  });
  assert.match(result.blocked,/離線聲音/);delete result.blocked;
  assert.deepEqual(result,{played:['只讀第一句。'],cues:[['start',0],['word',2],['pause',3],['resume',3],['end',0]],idle:true});
  await p.locator('.ch-h [aria-label="更多"]').click();
  await p.getByText('語音對話',{exact:true}).first().click();
  const panel=p.locator('.ch-voice');
  const button=name=>panel.getByRole('button',{name,exact:true});
  await button('開始說話').click();
  await p.waitForFunction(()=>window.started===1);
  await p.evaluate(()=>window.rec.sample('朗讀測試'));
  await button('說完了').click();
  await panel.locator('mark').getByText('好。',{exact:true}).waitFor();
  await p.evaluate(()=>currentU.onend());
  await panel.locator('mark').getByText('第二句。',{exact:true}).waitFor();
  await button('打斷並說話').click();
  await p.waitForFunction(()=>window.started===2);
  assert.ok(await p.evaluate(()=>!currentU.onend&&!speech.speaking.peek()&&speech.listening.peek().who==='chat'));
  await p.evaluate(()=>window.rec.sample('不要送出'));
  await button('停止').click();
  await button('開始說話').waitFor();
  assert.deepEqual(await p.evaluate(()=>[sent,aborted]),[['朗讀測試'],1]);

  // 檢查語言包期間也能結束聽寫或停止，舊回合不會再啟用收音。
  await p.evaluate(()=>{window.ready=new Promise(resolve=>window.unlock=resolve);});
  await button('開始說話').click();
  await button('說完了').click();
  await p.evaluate(()=>window.unlock('available'));
  await button('開始說話').waitFor();
  await p.evaluate(()=>{window.ready=new Promise(resolve=>window.unlock=resolve);});
  await button('開始說話').click();
  await button('停止').click();
  await p.evaluate(()=>window.unlock('available'));
  assert.deepEqual(await p.evaluate(()=>[started,sent,speech.listening.peek()]),[3,['朗讀測試'],null]);
  assert.deepEqual(await overflow(p),[]);
  await p.evaluate(()=>{
    window.failStop=false;
    voiceSession.stop=()=>{window.failStop=true;};
    voiceSession.send=async()=>{
      voiceSession.messages.value=[{id:'wait',role:'assistant',parts:[{id:'confirm',t:'ask',question:'要繼續嗎？',options:[]}]}];
      return new Promise(()=>{});
    };
  });
  await button('開始說話').click();
  await p.waitForFunction(()=>window.started===4);
  await p.evaluate(()=>window.rec.sample('要確認'));
  await button('說完了').click();
  await panel.waitFor({state:'hidden'});
  assert.ok(await p.evaluate(()=>!window.failStop&&!speech.listening.peek()&&!speech.speaking.peek()));
  assert.deepEqual(p.errors,[]);
});
