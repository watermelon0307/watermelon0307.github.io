import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  for(const [language,begin,edit] of [
    ['en','Start speaking','Review text'],
    ['ja','話し始める','テキストを確認'],
    ['ko','말하기 시작','내용 확인']
  ]){
    const p=await open({size:'small',reduced:true,language,dark:language==='ja',path:'/chizu/#/chat'});
    p.setDefaultTimeout(32000);
    await p.setViewportSize({width:320,height:644});
    await p.locator('.ch-in textarea').waitFor();
    await p.evaluate(async()=>{
      window.SpeechRecognition=class{
        start(){window.ear=this;}
        abort(){this.onend();}
        step(text,isFinal){this.onresult({results:[{0:{transcript:text},isFinal}]});}
      };
      window.deliveries=0;
      const {openVoice}=await import('/chizu/modules/chat/voice.mjs');
      const {session}=await import('/chizu/modules/chat/session.mjs');
      session().send=async()=>{window.deliveries++;};
      openVoice(session());
    });
    const panel=p.locator('.ch-voice');
    const btn=panel.getByRole('button',{name:begin,exact:true});
    await btn.waitFor();
    const check=async()=>{
      assert.deepEqual(await overflow(p),[]);
      assert.equal(await panel.evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
    };
    await check();
    await btn.click();
    await p.waitForFunction(()=>!!window.ear);
    // 說的內容恰好是一個介面詞。只有介面要翻譯，字幕與可編輯文字必須維持原樣。
    await p.evaluate(()=>ear.step('取消',false));
    await panel.locator('.ch-voice-text').getByText('取消',{exact:true}).waitFor();
    await p.evaluate(()=>ear.onend());
    const field=panel.getByRole('textbox',{name:edit,exact:true});
    assert.equal(await field.inputValue(),'取消');
    assert.equal(await p.evaluate(()=>window.deliveries),0);
    await check();
    assert.deepEqual(p.errors,[]);
    console.log('✓',language,'保留原文，未定稿結果交給使用者確認');
    await p.context().close();
  }
});
