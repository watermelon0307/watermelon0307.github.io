// Browser + real local SQLite, with deterministic streaming replies and no external model.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {withAngel} from './angel-fixture.mjs';

const source=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
await withAngel(async page=>{
  page.setDefaultTimeout(15000);
  const run=()=>page.evaluate(async()=>{
    const {Ul,Xn,zA,Et}=testSense, app=YWVecMemApp;
    const {character,conversationId}=await api('characters',{name:'林羽',data:{age:'26',occupation:'插畫家',persona:'喜歡去書店。',proactiveOff:true}});
    const add=(sender,content,meta={})=>Et(app,{conversationId,sender,content,meta});
    const action=add(character.id,'（左手拿著手機，右手拿著咖啡）');
    Object.assign(testSense,{conversationId,id:character.id,action});
    const note=add('user','（心裡想著要不要辭職 HIDDEN-CANARY。）今天先回家。');
    add('user','剛剛說的那件事。',{quote:{id:note.id,part:'HIDDEN-CANARY',type:'partial'}});
    testSense.note=note;
    sim.now+=100;
    let captured=[];
    sim.model={name:'offline',model:'QA',stream:async(request,write)=>{
      if (request.purpose!=='chat')return '';
      captured.push(JSON.stringify(request));
      const parts=['感謝你的','分享，（拿起筆）路上小心。','還有什麼想分享的嗎？'];
      for(const part of parts)write(part);
      return parts.join('');
    }};
    const rows=await Ul(app,{live:true,conv:Xn(app.db,conversationId),character:zA(app.db,character.id)});
    return {hidden:captured.some(s=>s.includes('HIDDEN-CANARY')),shown:captured.some(s=>s.includes('今天先回家')),
      system:captured.some(s=>s.includes('HumanSense')),body:captured.some(s=>s.includes('右手·咖啡')),
      original:app.db.get('SELECT content FROM messages WHERE id=?',note.id).content.includes('HIDDEN-CANARY'),
      delivered:rows.filter(m=>['voice','text'].includes(m.kind)).map(m=>m.content)};
  });
  assert.deepEqual(await run(),{hidden:false,shown:true,system:true,body:true,original:true,delivered:['路上小心。']});
  console.log('✓ 私聊串流、局部引用、原文保留、物品衝突與 SQLite 寫入');
  const literal=await page.evaluate(async()=>{
    const {Ul,Xn,zA,Et,id,conversationId}=testSense, e=YWVecMemApp;
    sim.now+=100;
    Et(e,{conversationId,sender:'user',content:'請翻譯這句台詞，保留括號動作。'});
    sim.now+=100;
    const line='（放下手機）很高興為你解答，書店今晚公休。';
    sim.model.stream=async(req,write)=>{
      if (req.purpose!=='chat') return '';
      write(line);
      return line;
    };
    const rows=await Ul(e,{live:true,conv:Xn(e.db,conversationId),character:zA(e.db,id)});
    return rows.map(m=>['text','voice'].includes(m.kind)?[m.content,m.meta.hsLiteral]:[m.kind,m.meta.errKind]);
  });
  assert.deepEqual(literal,[['（放下手機）很高興為你解答，書店今晚公休。',true]]);
  console.log('✓ 翻譯保留客服原句，台詞中的動作不影響下一輪狀態');
  const audio=await page.evaluate(async()=>{
    const {OJ,id}=testSense, e=YWVecMemApp;
    const run=async (text,parts,conversational=true,note='',view={})=>{
      const call={id:'test-voice',kind:'user',characterId:id,reason:'通話',transcript:[{who:'user',text}]};
      const chunks=[],during=[];
      let clean=false;
      sim.model.stream=async(req,push)=>{
        clean=!JSON.stringify(req).includes('VOICE-PRIVATE') && req.system.includes('HumanSense');
        for (const chunk of parts) {
          push?.(chunk);
          during.push(chunks.join(''));
        }
        return parts.join('');
      };
      const prev=window.YWCall;
      try {
        window.YWCall={policy:()=>({conversational,mode:'auto',prompt:'',locale:'zh-TW'})};
        const line=await OJ(e,call,text,{...view,note,on:x=>chunks.push(x),ac:new AbortController()});
        return {clean,line,chunks,during};
      } finally {window.YWCall=prev;}
    };
    return [
      await run('（心想 VOICE-PRIVATE）今天吃什麼？',['飯','糰。']),
      await run('我先掛了。',['別','掛，再陪我。','[[hangup]]']),
      await run('不想聊這個話題。',['為什麼你','不想說？']),
      await run('今天吃什麼？',['一碗熱湯。再','拿一個飯糰。']),
      await run('今天吃什麼？',['Tomato soup.',' And a',' sandwich.']),
      await run('今天吃什麼？',['先喝湯。再陪','我。']),
      await run('今天吃什麼？',['我們去海邊，','看','看浪。下','午再回來。']),
      await run('今天差點沒搭上車。',['感謝你的分享。','還好趕上了。','希望我的回答對你有所幫助。']),
      await run('請照著原文念一次。',['感謝你的分享。','還好趕上了。']),
      await run('這裡偶爾會下雨嗎？',['很高興為你解答，','偶爾會。']),
      await run('這裡偶爾會下雨嗎？',['很高興為你解答，','偶爾會。'],false),
      await run('這裡偶爾會下雨嗎？',['很高興為你解答，','偶爾會。'],true,YWTurn.MAYBE_UNFINISHED),
      await run('我本來想說……',['[[','wa','it',']]'],true,YWTurn.MAYBE_UNFINISHED),
      await run('這裡偶爾會下雨嗎？',['很高興為你解答，','偶爾會。'],true,'照著原文說。'),
      // Respect screen-linked speech even if a one-turn permit expired.
      await run('這裡偶爾會下雨嗎？',['很高興為你解答，','偶爾會。'],true,'',{shareVision:1}),
      await run('這裡偶爾會下雨嗎？',['很高興為你解答，','偶爾會。'],true,'',{display:1})
    ];
  });
  assert.equal(audio[0].clean,true);
  assert.deepEqual(audio[0].chunks,['飯','糰。']);
  assert.equal(audio[1].clean,true);
  assert.equal(audio[1].line,'好，先這樣。');
  assert.deepEqual(audio[1].chunks,['好，先這樣。\n[[hangup]]']);
  assert.deepEqual(audio[2].chunks,['好，不聊這個。']);
  assert.ok([...audio[1].during,...audio[2].during].every(part=>!part));
  assert.equal(audio[3].during[0],'一碗熱湯。');
  assert.equal(audio[3].chunks.join(''),'一碗熱湯。再拿一個飯糰。');
  assert.equal(audio[4].during[1].trim(),'Tomato soup.');
  assert.equal(audio[4].chunks.join(''),'Tomato soup. And a sandwich.');
  assert.deepEqual(audio[5].chunks,['先喝湯。']);
  assert.equal(audio[5].line,'先喝湯。');
  assert.deepEqual(audio[6].during.slice(0,3),['','','我們去海邊，看看浪。']);
  assert.deepEqual(audio[6].chunks,['我們去海邊，看看浪。','下','午再回來。']);
  assert.ok(audio.every(t=>t.clean));
  assert.equal(audio[7].line,'還好趕上了。');
  assert.equal(audio[7].during[0],'');
  assert.deepEqual(audio[7].chunks,['還好趕上了。']);
  assert.equal(audio[8].line,'感謝你的分享。還好趕上了。');
  assert.equal(audio[9].line,'偶爾會。');
  assert.equal(audio[10].line,'很高興為你解答，偶爾會。');
  assert.equal(audio[11].line,'偶爾會。');
  assert.equal(audio[12].chunks.join(''),'[[wait]]');
  assert.equal(audio[13].line,'很高興為你解答，偶爾會。');
  for (const t of audio.slice(14)) {
    assert.equal(t.line,'很高興為你解答，偶爾會。');
    assert.equal(t.chunks.join(''),t.line);
  }
  assert.deepEqual(audio[9].chunks,['偶爾會。']);
  console.log('✓ 通話串流、心聲隔離、結束意願與掛斷標記');
  const id=await page.evaluate(()=>{
    WarmthOS.nav('Main.dc.html',{});
    return testSense.conversationId;
  });
  const host=page.locator('.wos-win.top.ready[data-page="Main"] iframe');
  const chat=await (await host.elementHandle()).contentFrame();
  await chat.waitForFunction(id=>{const i=window.WOS?.instance?.();return !!i?.__chatSettings && !!i.__live?.keyOfConv?.[id];},id);
  await chat.evaluate(id=>WOS.instance().__openConv(id),id);
  await chat.waitForFunction(id=>WOS.instance().__viewingConv()===id,id);
  await chat.evaluate(()=>{const i=WOS.instance();i.__chatSettings(i.state.who);});
  await chat.locator('.xm-card').last().waitFor();
  assert.equal(await chat.locator('[data-xm=body], [data-body]').count(),0);
  await chat.evaluate(()=>WOS.instance().__xmApi.closeSheet());
  const checks=await page.evaluate(async()=>{
    const e=YWVecMemApp,{db}=e,{id,conversationId:room,action,note,Et,bQ,Xn,u$}=testSense;
    const body=(actor=id)=>api('conversations/'+room+'/body?actor='+encodeURIComponent(actor));
    const wrong=await body('wrong').then(()=>false,()=>true);
    const read=async()=>(await body()).text;
    const initial=await read();
    const variant='test-variant';
    db.run('INSERT INTO turns(id,conversation_id,user_message_id,created_at) VALUES(?,?,?,?)',variant,room,null,sim.now);
    const other=Et(e,{conversationId:room,turnId:variant,variant:1,sender:id,content:'（放下咖啡）'});
    sim.now+=100;
    const alternate=await read();
    db.run('UPDATE turns SET active_variant=1 WHERE id=?',variant);
    const regenerated=await body();
    db.run('UPDATE messages SET meta=? WHERE id=?',JSON.stringify({recalled:true}),other.id);
    const recalled=await read();
    let summary='';
    sim.model.stream=async req=>{
      if (req.purpose!=='task')return '';
      summary=JSON.stringify(req);
      return JSON.stringify({memories:[{content:'今天想先回家',kind:'event',importance:3,quote:'今天先回家'}]});
    };
    const count=await u$(e,room,id,[note]);
    const saved=db.get('SELECT content FROM memories WHERE source_message_id=?',note.id);
    db.run("UPDATE conversations SET settings=json_set(settings,'$.sealAt',?) WHERE id=?",action.createdAt,room);
    const sealed=await read();
    angelAdd('river',{age:28});angelAdd('lake',{age:27});
    const group=await api('conversations',{members:['river','lake'],title:'書店'});
    const seed=Et(e,{conversationId:group.id,sender:'user',content:'（內心獨白：PRIVATE-GROUP）下午去書店嗎？'});
    let groupPrompt='';
    sim.model.stream=async(req,write)=>{
      if(req.purpose==='chat')groupPrompt+=JSON.stringify(req);
      return '';
    };
    await bQ(e,Xn(db,group.id),null,{sourceId:seed.id});
    return {wrong,initial,alternate,busy:regenerated.busy,recalled,sealed,count,saved:saved?.content,
      summary:summary.includes('今天先回家')&&!summary.includes('HIDDEN-CANARY'),
      group:groupPrompt.includes('下午去書店嗎')&&!groupPrompt.includes('PRIVATE-GROUP')};
  });
  assert.deepEqual(checks,{wrong:true,initial:'左手·手機，右手·咖啡',alternate:'左手·手機，右手·咖啡',busy:false,
    recalled:'左手·手機，右手·咖啡',sealed:'',count:1,saved:'今天想先回家',summary:true,group:true});
  console.log('✓ 角色狀態、重生成、撤回、封存、記憶來源與群組隔離');
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html#companion'));
  const f=page.frameLocator('iframe[src*="Settings.dc"]');
  await f.locator('[data-wos="initpolicy"]').waitFor();
  assert.equal(await f.locator('[data-wos="humansense"], #hs-dialog').count(),0);
  console.log('✓ 沿用現有聊天和設定，沒有新增自然對話面板或試驗入口');
  const short=await page.evaluate(async()=>{
    const {Ul,Xn,zA,Et}=testSense,e=YWVecMemApp;
    const {character,conversationId}=await api('characters',{name:'以文',data:{age:'25',persona:'話不多。'}});
    sim.now+=100;
    Et(e,{conversationId,sender:'user',content:'嗯。'});
    sim.now+=100;
    sim.model.stream=async(req,write)=>{
      if (req.purpose!=='chat') return '';
      const parts=['好的，那你','還有什麼想','和我分享的嗎？'];
      for (const part of parts) write(part);
      return parts.join('');
    };
    const rows=await Ul(e,{live:true,conv:Xn(e.db,conversationId),character:zA(e.db,character.id)});
    return rows.filter(m=>['text','voice'].includes(m.kind)).map(m=>[m.content,
      e.db.get('SELECT content FROM messages WHERE id=?',m.id).content]);
  });
  assert.deepEqual(short,[['好。','好。']]);
  console.log('✓ 短句回覆移除整段固定追問，訊息和資料庫都不留半句');
  const receipts=await page.evaluate(async()=>{
    const {Ul,Xn,zA,Et}=testSense,e=YWVecMemApp;
    const {character,conversationId}=await api('characters',{name:'清和',data:{age:'30',persona:'記帳仔細',proactiveOff:true}});
    const id=character.id, claim='好，已經幫你加到待辦了。', answers=[];
    sim.model.tools=true;
    for (const title of ['歸還圖書','',null]) {
      sim.now+=100;
      Et(e,{conversationId,sender:'user',content:'幫我新增待辦。'});
      sim.now+=100;
      sim.model.stream=async(req,write,cb)=>{
        if(req.purpose!=='chat')return '';
        if (title!==null) {
          const tool=req.tools.find(t=>t.name==='add_todo');
          const result=await tool.run({title});
          cb.onTool(tool.name,{title},result);
        }
        write(claim);
        return claim;
      };
      const rows=await Ul(e,{live:true,conv:Xn(e.db,conversationId),character:zA(e.db,id)});
      answers.push(rows.filter(m=>['text','voice'].includes(m.kind)).map(m=>m.content));
    }
    return {answers,tasks:e.db.all('SELECT title FROM todos WHERE created_by=?',id).map(x=>x.title)};
  });
  assert.deepEqual(receipts,{answers:[['好，已經幫你加到待辦了。'],['我還沒加到待辦。'],['我還沒加到待辦。']],tasks:['歸還圖書']});
  console.log('✓ 待辦寫入、拒絕空標題、未執行操作與回執時效');
},process.env.HS_WIDE ? {width:1024,height:850} : undefined,async page=>{
  await page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body:source+'\nwindow.testSense={Ul,Xn,zA,Et,bQ,u$,OJ};'}));
});
