// 只提供模擬的聽寫結果和語音清單。不要求麥克風或傳送內容給外部服務。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async ({open})=>{
  for (const supported of [true, false]) {
    const p=await open({path:'/chizu/#/chat',size:supported?'phone':'small',reduced:true});
    p.setDefaultTimeout(32000);
    await p.locator('html[data-ready]').waitFor({state:'attached'});
    await p.locator('.ch-in textarea').waitFor();
    await p.evaluate(async supported=>{
      const {session}=await import('/chizu/modules/chat/session.mjs');
      window.settings=(await import('/chizu/core/settings.mjs')).settings;
      window.voiceRuns={sends:[],played:[],lang:[]};
      session().send=async text=>{
        voiceRuns.sends.push(text);
        return {id:'v'+voiceRuns.sends.length,parts:[{t:'text',text:'三公里等於三千公尺。'}]};
      };
      const Engine=class {
        static available(){return 'available';}
        processLocally=false;
        start(){window.rec=this;voiceRuns.lang.push(this.lang);}
        hear(t,isFinal=true){
          this.onresult({resultIndex:0,results:[{0:{transcript:t},isFinal}]});
        }
        abort(){this.onend();}
        stop(){this.onend();}
      };
      for(const name of ['SpeechRecognition','webkitSpeechRecognition'])
        Object.defineProperty(window,name,{configurable:true,value:supported?Engine:undefined});
      Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:class{constructor(text){this.text=text;}}});
      Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
        getVoices(){return [{lang:'zh-TW',localService:true}]},cancel(){},
        speak(u){voiceRuns.played.push(u.text);u.onend?.();}
      }});
    },supported);
    const start=async()=>{
      await p.locator('.ch-h [aria-label="更多"]').click();
      await p.getByText('語音對話',{exact:true}).first().click();
      await p.locator('.ch-voice').waitFor();
    };
    await start();
    const panel=p.locator('.ch-voice');
    const button=name=>panel.getByRole('button',{name,exact:true});
    const toggle=name=>panel.getByRole('switch',{name,exact:true});
    const field=panel.getByRole('textbox',{name:'確認文字'});
    const results=()=>p.evaluate(()=>window.voiceRuns);
    const check=async()=>{
      assert.deepEqual(await overflow(p),[]);
      assert.equal(await panel.evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
    };
    await check();
    if(supported){
      await toggle('送出前確認').click();
      assert.equal(await toggle('送出前確認').getAttribute('aria-checked'),'true');
      await panel.getByRole('button',{name:'說話語言'}).click();
      await p.getByText('日文',{exact:true}).last().click();
      await button('開始說話').click();
      await p.waitForFunction(()=>voiceRuns.lang.length===1);
      await p.evaluate(()=>rec.hear('三公里換算成幾尺'));
      await button('說完了').click();
      await field.waitFor();
      assert.equal(await field.inputValue(),'三公里換算成幾尺');
      assert.deepEqual(await results(),{sends:[],played:[],lang:['ja-JP']});
      await field.fill('三公里換算成幾公尺');
      await button('重說').click();
      await p.waitForFunction(()=>voiceRuns.lang.length===2);
      await p.evaluate(()=>rec.hear('不要取代草稿',false));
      await button('停止').click();
      assert.equal(await field.inputValue(),'三公里換算成幾公尺');
      await check();
      await button('送出').click();
      await button('開始說話').waitFor();
      assert.deepEqual(await results(),{sends:['三公里換算成幾公尺'],played:['三公里等於三千公尺。'],lang:['ja-JP','ja-JP']});
      await button('開始說話').click();
      await p.waitForFunction(()=>voiceRuns.lang.length===3);
      await p.evaluate(()=>rec.hear('取消這句'));
      await button('說完了').click();
      await button('取消').click();
      assert.deepEqual((await results()).sends,['三公里換算成幾公尺']);
      assert.equal(await p.evaluate(()=>settings.peek('voice.review')),true);
      assert.equal(await p.evaluate(()=>settings.peek('voice.lang')),'ja-JP');
      await toggle('送出前確認').click();
      await button('開始說話').click();
      await p.waitForFunction(()=>voiceRuns.lang.length===4);
      await p.evaluate(()=>{rec.hear('半句',false);rec.onend();});
      assert.equal(await field.inputValue(),'半句');
      await button('取消').click();
      assert.deepEqual((await results()).sends,['三公里換算成幾公尺']);
      console.log('✓ 指定聽寫語言，修正、重說、停止、取消和確認各自只送出指定文字');
    }else{
      assert.equal(await button('開始說話').count(),0);
      await toggle('朗讀回覆').click();
      await button('用文字').click();
      assert.equal(await button('送出').isDisabled(),true);
      await field.fill('換算三公里');
      await check();
      await button('送出').click();
      await panel.getByText('三公里等於三千公尺。',{exact:true}).waitFor();
      assert.deepEqual(await results(),{sends:['換算三公里'],played:[],lang:[]});
      console.log('✓ 沒有辨識服務也能打字，只顯示回覆時不啟動朗讀');
    }
    await check();
    assert.deepEqual(p.errors,[]);
    await p.context().close();
  }
});
