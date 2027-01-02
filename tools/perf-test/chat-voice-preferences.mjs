// Run via ROOM_CASE=voice. Isolated account and real storage, no provider or microphone.
import assert from 'node:assert/strict';

export async function verifyVoice(page, chat) {
  const path='/api/settings/voice-messages';
  const policy=async(id='') => page.evaluate(async url=>(await (await fetch(url)).json()).enabled,
    path+(id?'?conversation='+encodeURIComponent(id):''));
  assert.equal(await policy(),true);
  const installReplies=()=>page.evaluate(()=>{
    const a=YWVecMemApp, f=deliveryTest;
    a.data.tuning.chat.voiceMessageChance=1;
    f.eQ.wait=async()=>{};
    f.run=async(id,text,asked)=>{
      const conv=f.Xn(a.db,id), actor=f.zA(a.db,conv.members[0]);
      if(asked) conv.settings.replyVoice={on:asked!=='text',until:a.now().getTime()+60000};
      a.llm.get=()=>({name:'offline',model:'local',stream:async(input,write)=>{
        if(input.purpose!=='chat')return '';
        write(text);
        if(f.hold)await new Promise(resolve=>{f.finish=resolve;});
        return text;
      }});
      const rows=await f.Ul(a,{live:true,conv,character:actor,allowActions:false});
      const reply=rows.find(r=>r.kind==='text'||r.kind==='voice');
      const row=a.db.get('SELECT kind,content FROM messages WHERE id=?',reply.id);
      if(!row.content || row.kind!==reply.kind)throw Error('訊息和存檔不一致');
      return {kind:row.kind,id:reply.id,content:row.content};
    };
  });
  await installReplies();
  await page.evaluate(()=>{
    const a=YWVecMemApp;
    const now=a.now().getTime();
    a.db.run("INSERT INTO conversations(id,type,title,members,created_at) VALUES('voice_group','group','群聊',?,?)",
      JSON.stringify(['reader_1','reader_2']),now);
  });
  const turn=(id,text,asked=false)=>page.evaluate(args=>deliveryTest.run(...args),[id,text,asked]);
  const old=await turn('room_1','這是原本的語音');
  assert.equal(old.kind,'voice');
  const setLocal=async (value)=>{
    await chat.waitForFunction(()=>!!WOS.instance()?.__chatSettings);
    if(value==='off')await chat.locator('button.cr-who').click();
    await chat.locator('button[aria-label^="聊天設"],button[aria-label^="聊天设"]').first().click();
    const sheet=chat.locator('.xm-sheet.in');
    const option=sheet.locator('[data-k="voiceMessages"][data-v="'+value+'"]');
    await option.click();
    assert.equal(await option.getAttribute('aria-pressed'),'true');
    if(value==='off'&&process.env.VOICE_SHOTS){
      await option.evaluate(b=>b.scrollIntoView({block:'center'}));
      await page.screenshot({path:process.env.VOICE_SHOTS+'/voice-chat.png',animations:'disabled'});
    }
    await sheet.locator('[data-xm="save"]').click();
    await sheet.waitFor({state:'hidden'});
  };
  await page.evaluate(()=>{
    deliveryTest.hold=true;
    deliveryTest.reply=deliveryTest.run('room_1','這句輸出到一半時關閉語音',true);
  });
  await page.waitForFunction(()=>!!deliveryTest.finish);
  await setLocal('off');
  assert.equal(await policy('room_1'),false);
  assert.equal(await policy('room_2'),true);
  const inflight=await page.evaluate(()=>{
    deliveryTest.hold=false;
    deliveryTest.finish();
    return deliveryTest.reply;
  });
  assert.equal(inflight.kind,'text');
  assert.equal((await turn('room_1','今晚記得帶傘',true)).kind,'text');
  assert.equal((await turn('room_2','去散步吧')).kind,'voice');
  await setLocal('inherit');
  assert.equal((await turn('room_1','一起去看星星')).kind,'voice');
  console.log('Direct chat ban, change during generation, explicit voice, other conversation and re-enable passed');
  await page.evaluate(()=>WarmthOS.home());
  await page.waitForFunction(()=>WarmthOS.current==='Home' && !document.querySelector('.wos-win.top.wos-entering'));
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html'));
  const el=await page.waitForSelector('.wos-win.top.ready:not(.wos-entering) iframe[src*="Settings.dc.html"]',{timeout:30000});
  const settings=await el.contentFrame();
  await settings.locator('.sh-cat[data-cat="companion"]').click();
  const toggle=settings.locator('[data-wos="voicebars"] [role="switch"]');
  await toggle.waitFor({state:'visible'});
  await settings.waitForFunction(()=>document.querySelector('[data-wos="voicebars"] [role="switch"]:enabled[aria-checked="true"]'));
  await toggle.click();
  await settings.waitForFunction(()=>document.querySelector('[data-wos="voicebars"] [role="switch"]:enabled[aria-checked="false"]'));
  await settings.waitForFunction(()=>document.querySelector('[data-wos="voicebars"] .rt').textContent.includes('允许角色发语音条'));
  if(process.env.VOICE_SHOTS)await page.screenshot({path:process.env.VOICE_SHOTS+'/voice-off.png',animations:'disabled'});
  assert.equal(await policy(),false);
  assert.equal(await policy('room_2'),false);
  // openShare resolves before local redaction finishes. An empty checking
  // screen cannot tell us whether the reply preference was applied.
  const verifyScreen=async enabled=>{
    const sheet=await page.evaluateHandle(async()=>{
      const screen=await YWNative.screen();
      window.Tesseract={createWorker:()=>({
        recognize:async()=>({data:{text:'測試畫面',lines:[]}}),terminate(){}
      })};
      return screen.openShare({conversationId:'room_1',characterId:'reader_1',
        shot:{image:document.createElement('canvas').toDataURL()}});
    });
    try {
      await page.waitForFunction(el=>!el.querySelector('[data-checking]') &&
        el.querySelector('[data-s="send"]') && el.querySelector('[data-t="text"]')?.value==='測試畫面',sheet);
      const state=await sheet.evaluate(el=>({
        voice:!!el.querySelector('[data-r="voice"]'),
        textOnly:/語音條已關閉|语音条已关闭/.test(el.textContent)
      }));
      assert.deepEqual(state,{voice:enabled,textOnly:!enabled},'Screen sharing should respect the voice preference');
    } finally {
      await sheet.evaluate(el=>el.querySelector('[data-x="close"]').click());
      await sheet.dispose();
    }
  };
  await verifyScreen(false);
  assert.equal((await turn('room_1','現在只回文字')).kind,'text');
  assert.equal((await turn('room_2','〔唱〕夜空星光〔/唱〕')).kind,'text');
  assert.equal((await turn('voice_group','星期天一起出發')).kind,'text');
  for(const [body,status] of [[{enabled:'yes'},400],[{enabled:true,previous:true},409]]){
    assert.equal(await page.evaluate(async([path,body])=>(await fetch(path,{method:'PUT',
      headers:{'content-type':'application/json'},body:JSON.stringify(body)})).status,[path,body]),status);
  }
  assert.equal(await policy(),false);
  const mine=await page.evaluate(async()=>{
    const msg=deliveryTest.Et(YWVecMemApp,{conversationId:'room_1',sender:'user',kind:'voice',content:'我仍可以發語音'});
    await __yuwenLocal.flush();
    return msg.id;
  });
  console.log('Account-wide switch, group, singing and stale changes passed');
  await page.goto(new URL('/index.html?from=intro',page.url()).href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.YWVecMemApp && window.__yuwenLocal?.ok,null,{timeout:45000});
  assert.equal(await policy(),false);
  assert.deepEqual(await page.evaluate(ids=>ids.map(id=>YWVecMemApp.db.get('SELECT kind FROM messages WHERE id=?',id).kind),
    [old.id,inflight.id,mine]),['voice','text','voice']);
  console.log('History, disabled preference and user voice preserved after reopening');
  // Enable voice on this fresh page only after checking that the prior setting
  // persisted. Background chat banners should not obscure the settings checks.
  assert.equal(await page.evaluate(async path=>(await fetch(path,{method:'PUT',
    headers:{'content-type':'application/json'},body:JSON.stringify({enabled:true,previous:false})})).status,path),200);
  await verifyScreen(true);
  console.log('Screen share after local image inspection respected both voice preferences');
  await installReplies();
  // The final bubble can be picked for a delayed auto-recall before voice
  // conversion. Force that choice, including on an otherwise ordinary turn.
  const competing=await page.evaluate(async()=>{
    const a=YWVecMemApp, f=deliveryTest, tuning=a.data.tuning;
    const original=tuning.alive, chance=tuning.chat.voiceMessageChance;
    try {
      tuning.alive={...original,regretBase:1,regretTrigger:1,regretLong:1};
      tuning.chat.voiceMessageChance=0;
      const check=async(id,text,mode)=>{
        f.Et(a,{conversationId:id,sender:'user',content:'想聽你的聲音'});
        const {id:mid}=await f.run(id,text,mode);
        const row=a.db.get('SELECT kind,meta FROM messages WHERE id=?',mid);
        const meta=JSON.parse(row.meta);
        return [row.kind,!!meta.asked,!!meta.sing,!!meta.recalled];
      };
      const song='〔唱〕晚風拂過花園〔/唱〕';
      return {
        requested:await check('room_3','〔輕笑〕今天的晚霞好漂亮。',true),
        singing:await check('room_4',song),
        typing:await check('room_5',song,'text'),
        ordinary:await check('room_6','今天的晚霞好漂亮。')
      };
    } finally {
      tuning.alive=original;
      tuning.chat.voiceMessageChance=chance;
    }
  });
  assert.deepEqual(competing.requested,['voice',true,false,false]);
  assert.deepEqual(competing.singing,['voice',false,true,false]);
  assert.deepEqual(competing.typing.slice(0,3),['text',false,false]);
  assert.deepEqual(competing.ordinary,['text',false,false,true]);
  console.log('Requested voice and singing take priority over auto-recall. Text and ordinary recall still work.');

  // Real direct-room POST and burst routing. Only the external speech
  // sink and language model are replaced, never the owner's microphone.
  const share=await page.evaluate(async()=>{
    const screen=await YWNative.screen(), a=YWVecMemApp, f=deliveryTest, {db}=a;
    const conv='room_7',actor='reader_7',spoken=[],updates=[],modes=[];
    const orig=window.fetch, sink=window.YWVoiceOut, get=a.llm.get;
    const timeout=async (fn,why)=>{
      const until=performance.now()+8500;
      while(!fn()){
        if(performance.now()>until)throw Error(why+' '+JSON.stringify([modes,spoken,updates.map(x=>x.type)]));
        await new Promise(r=>setTimeout(r,12));
      }
    };
    const local=()=>db.get('SELECT settings FROM conversations WHERE id=?',conv)?.settings;
    db.run("UPDATE conversations SET settings=? WHERE id=?",JSON.stringify({burst:'off'}),conv);
    const voice=db.getSetting('yw:voiceMessages',true);
    const chance=a.data.tuning.chat.voiceMessageChance, alive=a.data.tuning.alive;
    // Exercise auto-quoting every run. A transient share id must not be
    // copied into a permanent voice message via a random reply quote.
    a.data.tuning.alive={...alive,quoteChance:1,quoteBurstChance:1};
    a.data.tuning.chat.voiceMessageChance=0;
    let fault='',muteOnReceipt=false,reply='畫面上是晴天。';
    const provider=()=>({name:'offline',model:'local',stream:async(input,write)=>{
      if(input.purpose!=='chat')return '';
      write(reply);
      return reply;
    }});
    const unsubscribe=a.bus.subscribe(ev=>{
      if(!ev.screenSource||ev.message?.conversationId!==conv)return;
      updates.push(ev);
      if(muteOnReceipt)db.setSetting('yw:voiceMessages',false);
    });
    window.YWVoiceOut={...sink,speak:opt=>{spoken.push(opt.text);return {done:Promise.resolve('ok')};}};
    window.fetch=(url,init)=>{
      if(String(url).startsWith('/api/settings/voice-messages?')&&fault==='permission')
        return Promise.resolve(new Response('{}',{status:503}));
      if(String(url).startsWith('/api/settings/voice-messages?')&&fault==='missing')
        return Promise.resolve(new Response('{}'));
      if(String(url)==='/api/conversations/'+conv+'/messages'&&init?.method==='POST'){
        modes.push(JSON.parse(init.body).replyAs);
        if(fault==='post')return Promise.resolve(new Response('{}',{status:503}));
      }
      return orig(url,init);
    };
    const send=()=>{
      a.llm.get=provider;
      return screen.send({conversationId:conv,characterId:actor,shot:{blob:new Blob(['fixture']),text:'測試用氣象圖'},
        textOnly:true,removeAfter:false,replyAs:'voice'});
    };
    const settled=()=>new Promise(r=>setTimeout(r,160));
    try {
      const first=await send();
      await timeout(()=>spoken.length,'the approved voice was never delivered');
      const event=updates[0];
      if(event?.screenSource!==first.id||event.message.sender!==actor)throw Error('wrong source');
      const saved=db.get('SELECT meta FROM messages WHERE id=?',event.message.id);
      const meta=JSON.parse(saved.meta);
      if(meta.quote?.id===first.id || meta.quotes?.some(q=>q.id===first.id))throw Error('auto-quoted a private screen');
      if(meta.screenSource||saved.meta.includes(first.id))throw Error('persisted receipt');
      a.bus.publish(event);
      const another=await f.run(conv,'這次是另一句語音。',true);
      if(another.kind!=='voice')throw Error('missing unrelated voice');
      await settled();
      if(spoken.length!==1)throw Error('duplicate or unrelated speech');
      fault='post';
      if(await send().then(()=>true,()=>false))throw Error('expected send failure');
      a.bus.publish({...event,message:{...event.message,id:'late'}});
      await settled();
      if(spoken.length!==1)throw Error('listening after send failure');
      fault='';
      muteOnReceipt=true;
      reply='改成文字之前。';
      const second=await send();
      await timeout(()=>updates.some(u=>u.screenSource===second.id),'missing receipt for second share');
      await settled();
      if(spoken.length!==1)throw Error('read after permission was withdrawn');
      db.setSetting('yw:voiceMessages',true);
      muteOnReceipt=false;
      for(const failure of ['permission','missing']){
        fault=failure;
        reply='權限檢查未完成 '+failure;
        await send();
        await timeout(()=>db.get("SELECT id FROM messages WHERE conversation_id=? AND sender=? AND kind='text' AND content LIKE ?",conv,actor,'%'+failure+'%'),'text-only fallback');
      }
      await settled();
      if(JSON.parse(local()).replyVoice)throw Error('screen choice leaked to another turn');
      return {modes,spoken,updates:updates.length};
    }finally{
      db.setSetting('yw:voiceMessages',voice);
      a.data.tuning.chat.voiceMessageChance=chance;
      a.data.tuning.alive=alive;
      window.fetch=orig;
      window.YWVoiceOut=sink;
      a.llm.get=get;
      unsubscribe();
    }
  });
  assert.deepEqual(share.modes,['voice','voice','voice','text','text']);
  assert.equal(share.spoken.length,1);
  assert.match(share.spoken[0],/晴天/);
  console.log('One approved screen reply played. Duplicates, subsequent turns, failed sends, revoked and unknown policy stayed silent.');
}
