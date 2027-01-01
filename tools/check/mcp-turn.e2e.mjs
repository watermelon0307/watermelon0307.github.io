// Real shell, message events, SQLite and permission router. Only the model
// and optional remote memory service are loopback fixtures. No paid calls.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';
import {installDeliveryTest} from '../perf-test/chat-delivery.mjs';

const {base,browser,context,page,srv}=await localBrowser();
const errors=[];
try {
  page.setDefaultTimeout(15000);
  page.on('pageerror',err=>errors.push(err.message));
  await installDeliveryTest(page);
  await page.addInitScript(()=>{
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.assign(localStorage,{
      'warmth.intro.v3':'1','warmth.intro.seen':'1','warmth.create.auto':'off',
      'warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    });
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok && window.YWVecMemApp?.db &&
    window.YWMcpAgent && window.WMCP && window.deliveryTest);
  const flags=await page.evaluate(async()=>{
    const app=YWVecMemApp, {db}=app, M=WMCP, agent=YWMcpAgent;
    const test=window.toolTest={actions:[],memory:[],reads:0,models:[],held:{},external:{},full:[]};
    const api=async(path,body)=>{
      const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      if (!res.ok)throw Error(path+' '+res.status);
      return res.json();
    };
    const pair=async name=>{
      const {character:{id}}=await api('/api/characters',{name,data:{opening:'你好。'}});
      const room=db.get("SELECT id FROM conversations WHERE type='direct' AND json_extract(members,'$[0]')=?",id) ||
        await api('/api/conversations',{type:'direct',members:[id]});
      M.setChatOn(id,true);
      for(const t of M.MEM.tools)M.role.setLevel(id,M.MEM.id,t,t.name==='memory.add'?3:1);
      return {id,conv:room.id};
    };
    M.MEM.setOn(true);
    M.setPerm('read',true);
    test.a=await pair('靜');
    test.b=await pair('郁');
    await api('/api/characters/'+test.a.id+'/memories',{content:'下次想畫一株薄荷',kind:'event'});
    const request=test.request=window.fetch.bind(window);
    app.llm.get=()=>({name:'offline',model:'test',stream:async(input,write)=>{
      if (input.purpose!=='chat')return '';
      test.models.push(JSON.stringify(input));
      if (test.pause==='model'){
        test.pause='';
        test.modelSignal=input.signal;
        await new Promise(ok=>{test.held.model=ok;});
        write('權限撤回後的過期回覆');
        return '權限撤回後的過期回覆';
      }
      const text='我們一起整理明天的筆記。';
      write(text);
      return text;
    }});
    window.fetch=async function(path,init){
      const url=String(path?.url||path);
      const action=url.endsWith('/action') && init?.method==='POST' && JSON.parse(init.body).type==='mcp_tool';
      const memory=url.endsWith('/memories') && init?.method==='POST';
      const read=url.endsWith('/memories?view=recall');
      if (read)test.reads++;
      const part=action?'reply':memory?'remember':read?'read':'';
      if (part && part===test.pause){
        test.pause='';
        test.signal=init.signal;
        await new Promise(resolve=>{test.held[part]=()=>{delete test.held[part];resolve();};});
      }
      if (test.monitor && /^\/api\/(characters|conversations)(?:\?.*)?$/.test(url))test.full.push(url);
      // A pre-upgrade sender used to include the rejected arguments
      // and a nonempty follow-up prompt. Exercise the real local route.
      let delivered=init;
      if(action && test.legacy){
        test.legacy=false;
        const old=JSON.parse(init.body);
        old.text='legacy_declined_call';
        Object.assign(old.ops[0],{hide:false,a:{value:'legacy_declined_args'},r:'legacy_declined_result'});
        delivered={...init,body:JSON.stringify(old)};
      }
      const res=await request(path,delivered);
      if(action || memory)(action?test.actions:test.memory).push({url,body:JSON.parse(init.body),status:res.status});
      return res;
    };
    test.mark=(id='a',operation='search',voice=false)=>{
      const {id:sender,conv:conversationId}=test[id];
      const write=operation==='add';
      const args=JSON.stringify(write?{content:'下次準備藍色的筆記本'}:{query:'薄荷'});
      const text='我來找找看。[[工具 伺服器=餘溫記憶 名稱=memory.'+operation+' 參數='+args+']]';
      agent.note(sender,write?'請幫我記住這個約定':'請回憶薄荷',{room:conversationId});
      test.monitor=true;
      return test.last=deliveryTest.Et(app,{conversationId,sender,...voice?
        {kind:'voice',content:'voice',meta:{transcript:text}}:{kind:'text',content:text}});
    };
    test.reset=()=>agent.handleMessage({sender:'user',kind:'text',content:'下一題',conversationId:test.a.conv});
    test.edit=()=>deliveryTest.pa(app,test.last.id,'已經修改',test.last.meta);
    test.settings=next=>{
      const {conv}=test.a;
      const row=db.get('SELECT settings FROM conversations WHERE id=?',conv);
      db.run('UPDATE conversations SET settings=? WHERE id=?',JSON.stringify({...JSON.parse(row.settings),...next}),conv);
      app.bus.publish({type:'refresh',scope:'conversations'});
    };
    test.user=(id,q)=>deliveryTest.Et(app,{sender:'user',kind:'text',content:q,conversationId:test[id].conv});
    test.words=()=>db.get("SELECT COUNT(*) AS n FROM memories WHERE character_id=? AND content LIKE '%藍色的筆記本%'",test.a.id).n;
    return {a:M.chatOn(test.a.id),memory:M.MEM.on(),access:agent.avail(test.a.id).map(x=>x.t.name)};
  });
  assert.equal(flags.a,true);
  assert.equal(flags.memory,true);
  assert.ok(flags.access.includes('memory.search') && flags.access.includes('memory.add'),JSON.stringify(flags));
  const card=page.locator('.ywm-sheet.on');
  const wait=(fn,arg)=>page.waitForFunction(fn,arg);
  const step=fn=>page.evaluate(fn);
  const closed=()=>wait(()=>!YWMcpAgent.busy);
  const ok=text=>console.log('✓ '+text);
  // Creating the two roles above independently invalidates the desktop's
  // phone book. Wait for that update, then count *all* roster requests
  // during the tool turn, including lightweight contact projections.
  const home=page.frames().find(f=>f.url().includes('/Home.dc.html'));
  assert.ok(home);
  await home.waitForFunction(()=>!!window.WOS?.instance()?.wosPhone);
  await home.evaluate(()=>WOS.instance().setState({phone:true}));
  await home.waitForFunction(()=>{
    const book=window.WOS?.instance()?.wosPhone, test=top.toolTest;
    if (book?.status!=='ready') return false;
    const ids=new Set([...book.rows.values()].map(ch=>ch.id));
    return ids.has(test.a.id) && ids.has(test.b.id);
  });
  await step(()=>{toolTest.mark();});
  await wait(()=>toolTest.actions.length===1 && toolTest.models.length>0);
  const duplicate=await step(()=>{
    const m=toolTest.last;
    return [YWMcpAgent.handleMessage(m),YWMcpAgent.handleMessage({...m,id:'missing'})];
  });
  assert.deepEqual(duplicate,[false,false]);
  const first=await step(async()=>{
    const {url,body,status}=toolTest.actions[0];
    const replay=await toolTest.request(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const note=YWVecMemApp.db.get("SELECT content,meta FROM messages WHERE conversation_id=? AND sender='system' ORDER BY rowid DESC",toolTest.a.conv);
    return {calls:toolTest.reads,full:toolTest.full,recalled:body.text.includes('薄荷'),status,replay:replay.status,
      sent:toolTest.models.some(x=>x.includes('下次想畫一株薄荷')),ticket:body.toolSource,note:JSON.stringify(note)};
  });
  assert.deepEqual(first.full,[]);
  assert.equal(first.calls,1);
  assert.equal(first.status,200);
  assert.equal(first.replay,409);
  assert.ok(first.sent && first.recalled,JSON.stringify(first));
  assert.ok(first.ticket && !first.note.includes(first.ticket));
  assert.doesNotMatch(first.note,/薄荷|下次想畫/);
  ok('真實訊息匯流排只處理一次，模型收到記憶，系統小字不含記憶及憑據，重播被擋下');

  await step(()=>{toolTest.reset();toolTest.mark('a','add',true);});
  await card.waitFor();
  assert.match(await card.innerText(),/靜 想用工具/);
  await step(()=>toolTest.edit());
  await closed();
  assert.equal(await step(()=>toolTest.memory.length),0);
  ok('語音逐字稿核對並顯示正確角色，改寫後確認卡立即失效');

  await step(()=>{toolTest.reset();toolTest.mark('a','add');});
  await card.waitFor();
  await step(()=>WMCP.setChatOn(toolTest.a.id,false));
  await closed();
  await step(()=>{WMCP.setChatOn(toolTest.a.id,true);toolTest.reset();toolTest.pause='remember';toolTest.mark('a','add');});
  await card.getByText('確認這一次',{exact:true}).click();
  await wait(()=>!!toolTest.held.remember);
  await step(()=>{
    // Simulate an adapter that missed the update event.
    YWVecMemApp.db.run("UPDATE messages SET meta=json_set(meta,'$.recalled',1) WHERE id=?",toolTest.last.id);
    toolTest.held.remember();
  });
  await wait(()=>toolTest.memory.length===1);
  assert.deepEqual(await step(()=>[toolTest.memory[0].status,toolTest.words(),toolTest.actions.length]),[409,0,1]);
  ok('撤回授權會關閉卡片，寫入前收回原訊息時即使沒有事件也不寫入');

  await step(()=>{toolTest.reset();toolTest.pause='reply';toolTest.mark();});
  await wait(()=>!!toolTest.held.reply);
  await step(()=>{
    const t=toolTest;
    YWVecMemApp.db.run("UPDATE messages SET deleted_at=? WHERE id=?",Date.now(),t.last.id);
    t.held.reply();
  });
  await wait(()=>toolTest.actions.length===2);
  assert.equal(await step(()=>toolTest.actions[1].status),409);
  await step(()=>{toolTest.reset();toolTest.pause='read';toolTest.mark();});
  await wait(()=>!!toolTest.held.read);
  assert.ok(await step(()=>{
    WMCP.setPerm('read',false);
    const aborted=toolTest.signal.aborted;
    WMCP.setPerm('read',true);
    toolTest.held.read();
    return aborted;
  }));
  ok('送回前原訊息已刪就不送，取消後立即重新授權也不恢復先前查詢');

  await step(()=>{
    const t=toolTest;
    WMCP.MEM.sources=()=>[{id:'fixture'}];
    WMCP.MEM.searchExt=(cid,q,{signal})=>new Promise(resolve=>{
      t.external[q]={signal,finish:()=>resolve([{sname:'測試',hits:[q+'的資料']}])};
    });
    t.user('a','記得靜');t.user('b','記得郁');
  });
  await wait(()=>toolTest.external['記得郁'] && toolTest.external['記得靜']);
  await step(()=>{toolTest.external['記得郁'].finish();toolTest.external['記得靜'].finish();});
  await wait(()=>YWMcpAgent.ext(toolTest.a.id) && YWMcpAgent.ext(toolTest.b.id));
  const parallel=await step(()=>{
    const t=toolTest;
    const note=id=>YWMcpAgent.note(t.a.id,'回憶上次',{room:t[id].conv});
    return [YWMcpAgent.ext(t.a.id),YWMcpAgent.ext(t.b.id),note('b').includes('記得靜的資料'),note('a').includes('記得靜的資料')];
  });
  assert.deepEqual(parallel,[['記得靜的資料'],['記得郁的資料'],false,true]);
  await step(()=>toolTest.user('a','記得這句'));
  await wait(()=>!!toolTest.external['記得這句']);
  await step(()=>{toolTest.user('a','先不用');});
  await wait(()=>toolTest.external['記得這句'].signal.aborted);
  await step(()=>toolTest.external['記得這句'].finish());
  assert.deepEqual(await step(()=>[YWMcpAgent.ext(toolTest.a.id),YWMcpAgent.ext(toolTest.b.id)]),[null,['記得郁的資料']]);
  ok('雙角色反序回傳各自可用，換話題只中止自己的上一筆，跨房不注入');

  await step(()=>{
    const t=toolTest;
    t.settings({quiet:true,noRecall:true});
    t.user('a','記得隔離');
    t.mark();
  });
  await wait(()=>toolTest.actions.length>=3);
  assert.deepEqual(await step(()=>[
    !!toolTest.external['記得隔離'],toolTest.reads,toolTest.actions[2].body.ops[0].st
  ]),[false,3,'blocked']);
  await step(()=>{
    const t=toolTest;
    t.settings({quiet:true,noRecall:false});
    t.reset();t.mark('a','add');
  });
  await wait(()=>toolTest.actions.length>=4);
  assert.deepEqual(await step(()=>[YWMcpAgent.busy,toolTest.words(),toolTest.actions[3].body.ops[0].st]),[false,0,'blocked']);
  assert.deepEqual(await step(()=>toolTest.actions.slice(2,4).map(a=>[a.status,a.body.text])),[[200,''],[200,'']]);
  assert.equal(await step(()=>toolTest.models.length),1,'blocked tools must not trigger a chat reply');
  ok('完全隔離不取用記憶，只看不記的對話不能由工具寫入');

  await step(()=>{toolTest.settings({quiet:false});toolTest.reset();toolTest.mark('a','add');});
  await card.getByText('確認這一次',{exact:true}).click();
  await wait(()=>toolTest.memory.length===2 && toolTest.actions.length>=5);
  assert.deepEqual(await step(()=>[toolTest.words(),toolTest.memory[1].status,toolTest.actions[4].status]),[1,200,200]);
  // Wait until the previous reply has reached the model before holding a
  // separate turn. Simulate an adapter returning bytes even after abort.
  await wait(()=>toolTest.models.length>=2);
  assert.equal(await step(()=>toolTest.models.length),2,'only two successful tool results');
  await step(()=>{toolTest.reset();toolTest.pause='model';toolTest.mark();});
  await wait(()=>!!toolTest.held.model);
  assert.ok(await step(()=>{
    const t=toolTest;
    WMCP.setChatOn(t.a.id,false);
    const aborted=t.modelSignal.aborted;
    WMCP.setChatOn(t.a.id,true);
    t.held.model();
    return aborted;
  }));
  await step(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
  assert.equal(await step(()=>YWVecMemApp.db.get("SELECT count(*) n FROM messages WHERE content LIKE '%過期回覆%'").n),0);
  ok('權限撤回傳遞到模型串流，遲來的內容不會寫回對話');

  // Failed and refused operations record the outcome locally. They must
  // not spend a model turn (including for a follow-up on a prior result).
  const previous=await step(()=>[toolTest.actions.length,toolTest.models.length]);
  await step(()=>{toolTest.legacy=true;});
  await step(()=>{toolTest.reset();toolTest.mark('a','add');});
  await card.waitFor();
  const approve=card.locator('[data-a="yes"]'),reject=card.locator('[data-a="no"]');
  await reject.focus();
  await page.keyboard.press('Shift+Tab');
  assert.equal(await approve.evaluate(el=>document.activeElement===el),true);
  await page.keyboard.press('Tab');
  assert.equal(await reject.evaluate(el=>document.activeElement===el),true);
  const retired=await reject.evaluate(no=>{
    const el=no.closest('.ywm-sheet');
    no.click();
    return !el.isConnected || el.inert && !el.hasAttribute('role') &&
      !el.contains(document.activeElement) && el.getAttribute('aria-hidden')==='true';
  });
  assert.equal(retired,true);
  await wait(n=>toolTest.actions.length>n,previous[0]);
  await wait(()=>!document.querySelector('#ywm-root,#ywm-css'));
  assert.deepEqual(await step(()=>{
    const t=toolTest,{body,status}=t.actions.at(-1);
    return [body.ops[0].st,body.text,status,t.memory.length,t.models.length];
  }),['denied','',200,2,previous[1]]);

  assert.equal(await step(()=>toolTest.legacy),false);
  assert.equal(await step(()=>YWVecMemApp.db.get("SELECT COUNT(*) n FROM messages WHERE instr(content,'legacy_declined_') OR instr(meta,'legacy_declined_')").n),0);
  // Exercise both error transport shapes without touching a real tool.
  await step(()=>{
    const t=toolTest, old=WMCP.MEM.run;
    t.restore=()=>{WMCP.MEM.run=old;};
    WMCP.MEM.run=async function(name,args,...rest) {
      if(t.inject==='throw')throw Error('fixture_service_failure');
      if(t.inject==='error'||args.query==='未完成查詢')return {ok:false,text:'fixture_service_failure'};
      return old.call(this,name,args,...rest);
    };
    t.inject='throw';t.reset();t.mark();
  });
  await wait(n=>toolTest.actions.length>n,previous[0]+1);
  await step(()=>{toolTest.inject='error';toolTest.reset();toolTest.mark();});
  await wait(n=>toolTest.actions.length>n,previous[0]+2);
  const unsuccessful=await step(()=>toolTest.actions.slice(-2).map(a=>[
    a.status,a.body.ops[0].st,a.body.text,a.body.ops[0].hide,JSON.stringify(a.body).includes('薄荷'),
    JSON.stringify(a.body).includes('fixture_service_failure')
  ]));
  for(const row of unsuccessful)assert.deepEqual(row,[200,'fail','',true,false,false]);
  assert.equal(await step(()=>toolTest.models.length),previous[1]);
  ok('取消、權限不符與失敗都沒有模型續答，拒絕後立即解除對話框焦點');

  await step(()=>{
    const t=toolTest, {id:sender,conv:conversationId}=t.a;
    t.inject='';t.reset();
    YWMcpAgent.note(sender,'請回憶薄荷',{room:conversationId});
    deliveryTest.Et(YWVecMemApp,{conversationId,sender,kind:'text',content:
      '找一下。[[工具 伺服器=餘溫記憶 名稱=memory.search 參數={"query":"薄荷"}]] '+
      '[[工具 伺服器=餘溫記憶 名稱=memory.search 參數={"query":"未完成查詢"}]]'});
  });
  // A one-use grant covers the first search only.
  await card.waitFor();
  assert.match(await card.locator('.ywm-pre').innerText(),/未完成查詢/);
  await approve.click();
  await wait(([a,n])=>toolTest.actions.length>=a+4 && toolTest.models.length>=n+1,previous);
  const partial=await step(()=>{
    const t=toolTest, {body}=t.actions.at(-1);t.restore();
    return [body.ops.map(x=>x.st),body.text.includes('薄荷'),body.text.includes('fixture_service_failure'),
      t.models.at(-1).includes('fixture_service_failure'),t.models.length];
  });
  assert.deepEqual(partial,[['done','fail'],true,false,false,previous[1]+1]);
  ok('兩個工具中只有成功的結果會交給模型，角色只回覆一次');

  const denied=await step(()=>{
    const t=toolTest,db=YWVecMemApp.db,now=Date.now();
    const m={id:'trace',conversationId:t.a.conv,sender:t.a.id,kind:'text',content:'確認這條訊息'};
    db.run('INSERT INTO turns(id,conversation_id,created_at) VALUES(?,?,?)','trace-turn',t.a.conv,now);
    db.run("INSERT INTO messages(id,conversation_id,turn_id,variant,sender,kind,content,meta,created_at) VALUES(?,?,?,0,?,'text',?,'{}',?)",
      m.id,m.conversationId,'trace-turn',m.sender,m.content,now);
    const valid=YWChatToolSource(m);
    const checks=[valid.current(),!!YWChatToolSource({...m,content:'換了一句話'}),!!YWChatToolSource({...m,sender:t.b.id})];
    db.run("UPDATE turns SET active_variant=1 WHERE id='trace-turn'");
    checks.push(valid.current());
    db.run("UPDATE turns SET active_variant=0 WHERE id='trace-turn'");
    for (const key of ['hidden','recalled','rejected','imported','visit']) {
      db.run('UPDATE messages SET meta=? WHERE id=?',JSON.stringify({[key]:true}),m.id);
      checks.push(!!YWChatToolSource(m));
    }
    db.run("UPDATE messages SET meta='{}' WHERE id=?",m.id);
    const before=db.get('SELECT members,type FROM conversations WHERE id=?',t.a.conv);
    db.run("UPDATE conversations SET type='group',members=? WHERE id=?",JSON.stringify([t.a.id,t.b.id]),t.a.conv);
    checks.push(valid.current());
    db.run('UPDATE conversations SET type=?,members=? WHERE id=?',before.type,before.members,t.a.conv);
    const old=db.get('SELECT data FROM characters WHERE id=?',t.a.id).data;
    for (const data of [{blocked:{at:now}},{blockedMe:{at:now,until:now+60000}},{rel:{unfriend:true}},
        {rel:{restrict:{dm:false}}},{rel:{pause:{at:now}}},{memoryPrefs:{longTerm:false}}]){
      db.run('UPDATE characters SET data=? WHERE id=?',JSON.stringify({...JSON.parse(old),...data}),t.a.id);
      checks.push(valid.current());
    }
    db.run('UPDATE characters SET data=? WHERE id=?',old,t.a.id);
    return checks;
  });
  assert.equal(denied[0],true);
  assert.ok(denied.slice(1).every(ok=>ok===false),JSON.stringify(denied));
  ok('核對原文、發送者、回覆版本、可見性、群組和私聊限制');

  await step(()=>{toolTest.reset();toolTest.mark('a','add');});
  await card.waitFor();
  await step(()=>document.dispatchEvent(new Event('yw:owner-leaving')));
  await closed();
  assert.equal(await step(()=>toolTest.memory.length),2);
  assert.deepEqual(await step(()=>YWMcpAgent.ext(toolTest.b.id)),null);
  assert.deepEqual(errors,[]);
  ok('一般對話確認後只寫入一次，切換帳號會移除確認卡和暫存');
} finally {
  await context.close();await browser.close();srv.close();
}
