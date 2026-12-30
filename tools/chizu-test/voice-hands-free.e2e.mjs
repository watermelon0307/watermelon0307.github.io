import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

// 使用手動觸發的模擬朗讀結束事件。第二輪只能由正常讀完觸發，不能由取消、切頁或文字模式觸發。
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/chat',size:'phone',reduced:true});
  p.setDefaultTimeout(32000);
  await p.locator('.ch-in textarea').waitFor();
  await p.evaluate(async()=>{
    const {session}=await import('/chizu/modules/chat/session.mjs');
    const {openVoice}=await import('/chizu/modules/chat/voice.mjs');
    const s=session();
    const data=window.turns={sent:[],read:[],starts:0,stops:0};
    const after=window.setTimeout.bind(window);
    window.setTimeout=(fn,ms,...args)=>{
      if(ms===12000&&data.arm){
        data.expire=fn;
        data.arm=false;
        return after(()=>{},60000);
      }
      return after(fn,ms,...args);
    };
    s.send=async text=>{
      data.sent.push(text);
      return {id:'a'+data.sent.length,state:data.stopped?'stopped':'done',parts:[{t:'text',text:'回覆 '+data.sent.length+'。'}]};
    };
    window.SpeechRecognition=class{
      static available(){return 'available';}
      processLocally=false;
      start(){data.starts++;data.mic=this;}
      finish(transcript){this.onresult({results:[{0:{transcript},isFinal:true}]});this.onend();}
      abort(){data.stops++;this.onend();}
      stop(){this.onend();}
    };
    window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
      getVoices(){return [{lang:'zh-TW',localService:true}];},
      speak(u){data.read.push(u.text);data.voice=u;u.onstart();},cancel(){}
    }});
    openVoice(s);
  });
  const panel=p.locator('.ch-voice'),button=name=>panel.getByRole('button',{name,exact:true});
  const loop=panel.getByRole('switch',{name:'連續對話'});
  const say=text=>p.evaluate(t=>turns.mic.finish(t),text);
  const started=n=>p.waitForFunction(n=>turns.starts===n,n);
  const sends=()=>p.evaluate(()=>turns.sent);
  const reset=async()=>{
    await button('開始說話').waitFor();
    assert.equal(await loop.getAttribute('aria-checked'),'false');
  };
  const run=async(n,text)=>{
    await reset();
    await loop.click();
    await button('開始說話').click();
    await started(n);
    await say(text);
    await button('打斷並說話').waitFor();
    await p.waitForFunction(()=>!!turns.voice?.onend);
  };
  await run(1,'第一句');
  assert.deepEqual(await sends(),['第一句']);
  await p.evaluate(()=>turns.voice.onend());
  await started(2);
  assert.equal(await panel.locator('.ch-voice-text').innerText(),'回覆 1。');
  await say('第二句');
  await p.waitForFunction(()=>turns.read.length===2);
  await button('停止').click();
  await reset();
  assert.deepEqual(await sends(),['第一句','第二句']);
  console.log('✓ 明確開啟後才能接續聽寫，第二輪按停止關閉連續對話');

  await run(3,'被打斷');
  await p.evaluate(()=>turns.voice.onerror({error:'interrupted'}));
  await reset();
  assert.equal(await p.evaluate(()=>turns.starts),3);
  await run(4,'等待逾時');
  await p.evaluate(()=>{turns.arm=true;turns.voice.onend();});
  await started(5);
  await p.evaluate(()=>turns.expire());
  await reset();
  await panel.getByText('沒有聽到下一句，已停止收音。').waitFor();
  assert.equal(await p.evaluate(()=>turns.stops),1);
  console.log('✓ 中斷的朗讀不重開麥克風，讀完等不到下一句也會停止');

  await run(6,'離開前');
  await p.evaluate(()=>{
    turns.voice.onend();
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await reset();
  await p.evaluate(()=>{
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await loop.click();
  await button('用文字').click();
  await panel.getByRole('textbox').fill('打字');
  await button('送出').click();
  await p.waitForFunction(()=>turns.read.length===6);
  await p.evaluate(()=>turns.voice.onend());
  await reset();
  assert.equal(await p.evaluate(()=>turns.starts),6);
  assert.deepEqual(await sends(),['第一句','第二句','被打斷','等待逾時','離開前','打字']);
  await run(7,'關閉朗讀');
  await p.evaluate(()=>turns.voice.onend());
  await started(8);
  await p.evaluate(async()=>(await import('/chizu/core/settings.mjs')).settings.set('voice.chatRead',false));
  await button('開始說話').waitFor();
  assert.equal(await p.evaluate(()=>turns.stops),2);
  await panel.getByRole('switch',{name:'朗讀回覆'}).click();
  await reset();
  await p.evaluate(()=>{turns.stopped=true;});
  await loop.click();
  await button('開始說話').click();
  await started(9);
  await say('停止中的片段');
  await reset();
  assert.equal(await p.evaluate(()=>turns.read.length),7);
  console.log('✓ 收回朗讀設定會關閉下一輪收音。已停止的回覆不朗讀');
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 切到背景、改成文字都不重新收音');
  await p.context().close();
});
