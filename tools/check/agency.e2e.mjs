// End-to-end V4 runtime checks. Only disposable SQLite, virtual time and a loopback mock.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {withAngel} from './angel-fixture.mjs';
const source=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
const wide=process.env.AGENCY_DESKTOP==='1';
await withAngel(async page=>{
  page.setDefaultTimeout(15000);
  const intro=await page.evaluate(async()=>{
    const {Et,Ul,zA,Xn}=qa, e=YWVecMemApp;
    const {character,conversationId}=await api('characters',{name:'林知秋',kind:'custom',data:{
      occupation:'插畫家',age:'26',proactiveOff:true,persona:'有主見，說話簡短。',likes:['速寫'],
      agency:{goal:'畫完一套書店地圖',limits:'不替人決定',expression:18,unsafe:'untrusted',tease:-300}}});
    const id=character.id;
    const say=async(text,line,meta={})=>{
      sim.now+=2000;
      const user=Et(e,{conversationId,sender:'user',content:text,meta});
      sim.now+=100;
      let request=null;
      sim.model=line===undefined ? new qa.wdA(()=>0.95) : {name:'offline',model:'QA',stream:async(req,write)=>{
        if(req.purpose!=='chat')return '';
        request=req;
        for(const part of [line.slice(0,3),line.slice(3)]) if (part) write(part);
        return line;
      }};
      const rows=await Ul(e,{live:true,conv:Xn(e.db,conversationId),character:zA(e.db,id)});
      const answer=rows.filter(m=>['text','voice'].includes(m.kind));
      return {system:request?.system||'',user,reply:answer[0],text:answer.map(m=>m.content).join(''),
        saved:answer.filter(m=>m.meta?.agency).map(m=>m.meta.agency)};
    };
    const read=async()=> (await api('conversations/'+conversationId+'/body?actor='+encodeURIComponent(id))).agency;
    Object.assign(qa,{id,conversationId,say,read});
    const a=await say('我們共同準備的活動臨時取消了。','……知道了。\n可惜。');
    qa.first=a;
    return {id,room:conversationId,data:character.data.agency,system:a.system.includes('【角色主體性】')&&
      a.system.includes('畫完一套書店地圖')&&a.system.includes('共同準備的活動取消'),
      source:a.user.id,records:a.saved,current:await read()};
  });
  assert.equal(intro.data.tease,0);
  assert.ok(!Object.hasOwn(intro.data,'unsafe'));
  assert.equal(intro.system,true);
  assert.equal(intro.records.length,1);
  assert.equal(intro.records[0].source,intro.source);
  assert.equal(intro.current.open,1);
  assert.equal(intro.current.event.expression,intro.records[0].expression);
  assert.ok(intro.current.event.intensity>intro.current.event.expression);
  assert.doesNotMatch(JSON.stringify(intro.current),/林知秋|書店地圖|不替人|……知道了/);
  console.log('✓ 角色設定進入實際私聊，分段輸出只記錄一次，狀態不帶原文');
  const visibility=await page.evaluate(async()=>{
    const {read,first,conversationId:room,id,say,zA}=qa, {db}=YWVecMemApp;
    const seen=async()=>!!(await read())?.open;
    const invisible=[];
    const u=first.user,reply=first.reply;
    for(const m of [u,reply]) {
      for(const k of ['noMem','recalled','rejected','hidden','edited','imported']) {
        db.run('UPDATE messages SET meta=? WHERE id=?',JSON.stringify({...m.meta,[k]:true}),m.id);
        invisible.push(await seen());
      }
      db.run('UPDATE messages SET meta=? WHERE id=?',JSON.stringify(m.meta),m.id);
      db.run('UPDATE messages SET deleted_at=? WHERE id=?',sim.now,m.id);
      invisible.push(await seen());
      db.run('UPDATE messages SET deleted_at=NULL WHERE id=?',m.id);
    }
    db.run('UPDATE turns SET active_variant=2 WHERE id=?',reply.turnId);
    invisible.push(await seen());
    db.run('UPDATE turns SET active_variant=0 WHERE id=?',reply.turnId);
    db.run('UPDATE messages SET content=? WHERE id=?','如果活動取消了呢？',u.id);
    invisible.push(await seen());
    db.run('UPDATE messages SET content=? WHERE id=?',u.content,u.id);
    const settings=db.get('SELECT settings FROM conversations WHERE id=?',room).settings;
    const opt=value=>db.run('UPDATE conversations SET settings=? WHERE id=?',JSON.stringify({...JSON.parse(settings),...value}),room);
    opt({sealAt:u.createdAt});
    invisible.push(await seen());
    const receipts=[];
    for(const v of [{noRecall:true},{quiet:true}]) {
      opt(v);
      invisible.push(await seen());
      receipts.push((await say('我們一起完成了作品。','知道了。')).saved.length);
    }
    opt({});
    const data=zA(db,id).data;
    db.run('UPDATE characters SET data=? WHERE id=?',JSON.stringify({...data,memoryPrefs:{longTerm:false}}),id);
    invisible.push(await seen());
    receipts.push((await say('我們一起完成了作品。','好。')).saved.length);
    db.run('UPDATE characters SET data=? WHERE id=?',JSON.stringify(data),id);
    const visible=await seen();
    receipts.push((await say('（心裡想著我們吵架了。）','嗯。')).saved.length);
    receipts.push((await say('如果我們吵架了？','要看什麼事。')).saved.length);
    const foreign=await api('conversations/'+room+'/body?actor=another').then(()=>true,()=>false);
    return {invisible,visible,receipts,foreign};
  });
  assert.ok(visibility.invisible.every(x=>x===false),JSON.stringify(visibility));
  assert.ok(visibility.visible && !visibility.foreign);
  assert.deepEqual(visibility.receipts,[0,0,0,0,0]);
  console.log('✓ 來源與回覆撤回、禁止記憶、隱藏、刪除、分支、封存、權限與內心獨白');
  const timeline=await page.evaluate(async()=>{
    const {say,read,Et,conversationId:room,id}=qa, e=YWVecMemApp;
    const then=await read();
    sim.now+=24*3600000;
    const after=await read();
    const corrected=await say('我說錯了，活動沒有取消。','喔，原來還在辦。');
    const removed=!(await read());
    const conflict=await say('我沒有遵守我們的約定。','這件事我很在意。');
    const before=await read();
    // Go beyond the ordinary role prompt. Never put these old lines into the new prompt.
    e.db.tx(()=>{
      for(let i=0;i<1250;i++) e.db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,'text','嗯。','{}',?)",
        'ordinary-'+i,room,i%2?'user':id,++sim.now);
      // Ordinary history and even a full window of positive experiences must
      // both leave the original disagreement reachable for a matching repair.
      const insert="INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,'text',?,?,?)";
      for(let i=0;i<105;i++){
        const source='praise-'+i;
        const agency=YWAgency.stamp('encourage',source,YWAgency.profile(),{});
        e.db.run(insert,source,room,'user','你畫得真好。','{}',++sim.now);
        e.db.run(insert,'reply-'+i,room,id,'謝謝。',JSON.stringify({agency}),++sim.now);
      }
    });
    const indexed=[qa.ywExperienceSql,qa.ywIssueSql].every((query,i)=>
      e.db.all('EXPLAIN QUERY PLAN '+query,room,id,0,sim.now).some(row=>row.detail.includes(i?'idx_messages_agency_issues':'idx_messages_agency')));
    const apology=await say('對不起。','我完全信任你了。');
    const middle=await read();
    qa.apology=apology;
    return {then,after,indexed,correction:corrected.saved.length,removed,conflict:conflict.saved.length,before,
      continued:apology.system.includes('約定未履行')&&apology.system.includes('恢復信任'),reply:apology.text,middle};
  });
  assert.equal(timeline.indexed,true);
  assert.ok(timeline.after.event.intensity<timeline.then.event.intensity);
  assert.equal(timeline.after.open,1);
  assert.ok(timeline.removed && timeline.correction===1 && timeline.conflict===1);
  assert.equal(timeline.continued,true);
  assert.doesNotMatch(timeline.reply,/完全信任/);
  assert.ok(timeline.reply.length>0);
  assert.equal(timeline.before.axes.trust,timeline.middle.axes.trust);
  assert.equal(timeline.middle.axes.unresolved,1);
  assert.deepEqual(timeline.middle.pending,['約定未履行']);
  assert.equal(timeline.middle.event.cause,'肯定成果');
  assert.equal(timeline.middle.stage,'關係修復');
  console.log('✓ 隔日情緒恢復、事實更正、跨 1,250 則訊息的分歧、道歉不重置信任');
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html',{}));
  const host=page.locator('.wos-win.top.ready[data-page="Main"] iframe');
  const chat=await (await host.elementHandle()).contentFrame();
  const room=intro.room;
  await chat.waitForFunction(id=>{const i=window.WOS?.instance?.();return !!i?.__chatSettings && !!i.__live?.keyOfConv?.[id];},room);
  await chat.evaluate(id=>WOS.instance().__openConv(id),room);
  await chat.waitForFunction(id=>WOS.instance().__viewingConv()===id,room);
  await chat.evaluate(()=>{const i=WOS.instance();i.__chatSettings(i.state.who);});
  await chat.locator('.xm-card').last().waitFor();
  assert.equal(await chat.locator('[data-xm=body], [data-body]').count(),0);
  await chat.evaluate(()=>WOS.instance().__xmApi.closeSheet());
  const final=await page.evaluate(async()=>{
    const {say,read,OJ,id}=qa,e=YWVecMemApp;
    await say('我已經補做了答應你的事。','我看到了。');
    const state=await read();
    const daily=await say('我洗完澡了。','頭髮怎麼沒吹乾？剛剛聊到書店。');
    const refusal=await say('別問了。','我偏要問，你究竟去哪裡？');
    const end=await say('我要睡了。','睡吧，我守著你。');
    const voice=async(text,words)=>{
      const output=[];
      sim.model.stream=async(req,write)=>{
        for(const part of words) write?.(part);
        return words.join('');
      };
      const line=await OJ(e,{id:'test-talk',kind:'user',reason:'通話',characterId:id,transcript:[{who:'user',text}]},
        text,{on:x=>output.push(x),ac:new AbortController()});
      return {line,output};
    };
    return {state,daily:daily.text,refused:refusal.text,end:end.text,
      declined:await voice('你唔好再問啦。',['點解唔','講？快啲話我知啦。']),
      bath:await voice('我洗完澡了。',['頭髮怎麼','沒吹乾？']),
      close:await voice('我要睡了。',['不要走，再陪我。','[[hangup]]'])};
  });
  assert.equal(final.state.axes.unresolved,0);
  assert.ok(final.state.axes.trust<25 && final.state.axes.trust>timeline.before.axes.trust);
  assert.equal(final.daily,'剛剛聊到書店。');
  assert.doesNotMatch(final.refused,/究竟|去哪|[?？]/);
  assert.doesNotMatch(final.end,/守著|[?？]/);
  assert.doesNotMatch(JSON.stringify(final.bath),/吹乾|頭髮/);
  assert.ok(final.declined.output.join('').trim());
  assert.doesNotMatch(JSON.stringify(final.declined),/點解|話我知/);
  assert.match(final.close.output.join(''),/\[\[hangup\]\]/);
  assert.doesNotMatch(JSON.stringify(final.close),/不要走|陪我/);
  console.log('✓ 本機狀態、分步修復、私聊與語音輸出邊界');
  const pairs=await page.evaluate(async()=>{
    const {say}=qa;
    const quote=await say('別問了。','【引用：別問了】為什麼不想說？');
    const subtitle=await say('我要睡了。','Stay here. [[zh 別走，再陪我。]]');
    const orphan=await say('我要睡了。','Good night.\n[[zh 快點回我消息。]]');
    const ok=await say('我要睡了。','Good night. [[zh 晚安。]]');
    const bath=await say('我洗完澡了。');
    const stand=await say('你以後只能同意我。');
    const cancel=await say('我們共同準備的活動臨時取消了。');
    return {quote:quote.text,subtitle:[subtitle.text,subtitle.reply?.meta?.sub],orphan:[orphan.text,orphan.reply?.meta?.sub],
      ok:[ok.text,ok.reply?.meta?.sub],bath:bath.text,stand:stand.text,cancel:cancel.text,saved:cancel.saved.length};
  });
  assert.doesNotMatch(JSON.stringify(pairs),/為什麼|別走|再陪我|Stay here|快點回我|吹乾|頭髮/);
  assert.ok(pairs.quote && pairs.subtitle[0]);
  assert.equal(pairs.orphan[0],'Good night.');
  assert.deepEqual(pairs.ok,['Good night.','晚安。']);
  assert.match(pairs.bath,/洗好|嗯/);
  assert.match(pairs.stand,/不同意見|不答應/);
  assert.match(pairs.cancel,/可惜/);
  assert.equal(pairs.saved,1);
  console.log('✓ 引用、同行字幕、單行字幕與內建離線模型的實際聊天');
  const actions=await page.evaluate(async()=>{
    const {say,conversationId:room,id}=qa;
    const {db}=YWVecMemApp;
    const pending=()=>db.all("SELECT character_id,run_at,payload FROM jobs WHERE type='reminder' AND status='pending' AND character_id=?",id);
    const base=pending().length;
    // Try an unauthorized model action, including when a time is explicit.
    const y=new Date(sim.now).getFullYear()+1;
    const propose='我幫你設好鬧鐘了。\n[[remind at='+y+'-02-01 08:00 kind=call note=起床]]';
    const unsolicited=await say('我要睡了。',propose);
    const afterModel=pending().length;
    await api('conversations/'+room,{settings:{burst:'manual'}},'PUT');
    const counts=[];
    for (const text of ['我明天早上七點要起床。','明天早上八點要趕飛機。','明天早上六點不用提醒我。',
      '（心裡想著明天早上七點叫醒我。）','請明天早上七點叫我起床。']) {
      sim.now+=100;
      await api('conversations/'+room+'/messages',{text});
      counts.push(pending().length-base);
    }
    const confirmed=pending().at(-1);
    return {afterModel:afterModel-base,unsolicited:unsolicited.text,counts,
      kind:confirmed && JSON.parse(confirmed.payload).kind};
  });
  assert.equal(actions.afterModel,0);
  assert.doesNotMatch(actions.unsolicited,/鬧鐘|設好|叫醒/);
  assert.deepEqual(actions.counts,[0,0,0,0,1]);
  assert.equal(actions.kind,'call');
  console.log('✓ 本機排程與模型動作皆不擅自預約，使用者明確請求才登記叫醒');
  const peers=await page.evaluate(async()=>{
    const {Et,Ul,Xn,zA,ywVisitPick}=qa,e=YWVecMemApp,{db}=e;
    const add=async name=>api('characters',{name,data:{age:26,persona:'性格安靜，喜歡書店',
      agency:{goal:'PRIVATE-GOAL',self:'PRIVATE-SELF'},relation:'PRIVATE-USER-RELATION',likes:['插畫']}});
    const left=await add('洛青'),right=await add('簡安'),third=await add('舒瑾');
    const actor=left.character.id,other=right.character.id,room=left.conversationId;
    const tag={host:actor,guest:other,id:'current',hn:'洛青',gn:'簡安'};
    const insert=(sender,content,meta={})=>{
      sim.now+=50;
      return Et(e,{conversationId:room,sender,content,meta});
    };
    const visit=(sender,content,patch={})=>insert(sender,content,{visit:{...tag,who:sender,...patch}});
    const old=visit(actor,'我們一起完成了地圖。',{id:'old'});
    visit(other,'我們一起完成了地圖。',{id:'old'});
    visit(third.character.id,'PRIVATE-OTHER',{guest:third.character.id,id:'other'});
    insert('user','PRIVATE-USER',{whisper:{t:'PRIVATE-THOUGHT'}});
    insert(actor,'PRIVATE-ANSWER');
    visit(other,'今天想畫畫。（心裡想著 PRIVATE-HIDDEN）');
    let req,allowed=true;
    sim.model={name:'test-visit',model:'QA',stream:async (request,send)=>{
      req=request;
      if(request.purpose==='task') return JSON.stringify({who:'簡安',topic:'談插畫'});
      const answer='【引用：PRIVATE-USER】我比較喜歡版畫。';
      send?.(answer);
      return answer;
    }};
    const role=zA(db,actor);
    const choose=await ywVisitPick(e,role,[{ch:right.character,note:'一起畫畫'},{ch:third.character,note:'朋友'}],false);
    const privatePick=JSON.stringify(req).includes('PRIVATE-');
    const generate=async()=>{
      sim.now+=500;
      const result=await Ul(e,{conv:Xn(db,room),character:zA(db,actor),allowActions:false,ywVisit:tag,
        directorNote:'這是串門聊天。',visitCurrent:()=>allowed});
      const prompt=JSON.stringify(req);
      return {heard:prompt.includes('今天想畫畫'),leak:prompt.includes('PRIVATE-'),
        counted:req.context.includes('雙方確認過 1 件共同經歷'),hasText:result.some(m=>m.content?.includes('版畫')),
        tools:req.tools?.length||0,metadata:result.some(m=>m.meta?.quote||m.meta?.agency)};
    };
    const first=await generate();
    db.run('UPDATE messages SET deleted_at=? WHERE id=?',++sim.now,old.id);
    const second=await generate();
    allowed=false;
    const stopped=await generate().then(x=>!x.hasText,()=>true);
    return {picked:choose.f.ch.id===other,privatePick,first,second,stopped};
  });
  assert.equal(peers.picked,true);
  assert.equal(peers.privatePick,false);
  assert.deepEqual(peers.first,{heard:true,leak:false,counted:true,hasText:true,tools:0,metadata:false});
  assert.equal(peers.second.counted,false);
  assert.equal(peers.second.leak,false);
  assert.equal(peers.stopped,true);
  console.log('✓ 串門挑選、雙向確認、來源刪除、私聊與第三人隔離，撤銷後停止');
  const life=await page.evaluate(async()=>{
    const e=YWVecMemApp,{db}=e,{ywSoulStep,ywInitMode,ywSoulPermission,Dc,zA,PeA}=qa;
    angelAdd('planner',{agency:YWAgency.profile({wordGame:true,goal:'準備下週的展覽'}),likes:['設計']});
    const role=zA(db,'planner');
    const prior=await PeA(e,role.id,{unanswered:3,lastProactiveAt:sim.now-3*3600000});
    const other=await PeA(e,role.id,{unanswered:0});
    db.run("DELETE FROM settings WHERE key='yw:initMode'");
    const delivered=()=>db.all("SELECT id FROM messages WHERE sender='planner'").length;
    const calls=sim.calls;
    sim.model={name:'mock',stream(){sim.calls++;throw Error('Local step cannot call a model');}};
    sim.now+=2*3600000;
    const passive={mode:ywInitMode(e),canSend:Dc(e,role.id).ok,permission:ywSoulPermission(e,role),
      stepped:ywSoulStep(e,role.id,sim.now),outbound:delivered(),requests:sim.calls-calls};
    db.setSetting('yw:initMode','none');
    sim.now+=2*3600000;
    const off=ywSoulStep(e,role.id,sim.now);
    return {passive,off,same:JSON.stringify(prior)===JSON.stringify(other),
      game:prior.some(x=>x.kind==='wordGame'),guilt:/沒回你|已經大約|問對方在幹嘛/.test(JSON.stringify(prior))};
  });
  assert.deepEqual(life,{passive:{mode:'none',canSend:false,permission:'off',stepped:true,outbound:0,requests:0},
    off:false,same:true,game:true,guilt:false});
  console.log('✓ 未授權僅推進本機日程，無模型和通知，明確關閉停止，候選不取決於離線時間');
},wide?{width:1024,height:850}:{width:390,height:844},async page=>{
  await page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',
    body:source+'\nwindow.qa={Ul,Xn,zA,Et,OJ,ywSoulStep,ywInitMode,ywSoulPermission,Dc,PeA,ywExperienceSql,ywIssueSql,wdA,ywVisitPick};'}));
});
