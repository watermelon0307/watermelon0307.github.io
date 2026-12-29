import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';

const {base,browser,context,page,srv}=await localBrowser();
const errors=[];
try {
  page.setDefaultTimeout(30000);
  page.on('pageerror',err=>errors.push(err.message));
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
    window.WarmthExtras?.local && window.WarmthChatHUD?.sync);

  const summary=await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    const create=async(name)=>{
      const r=await fetch('/api/characters',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name,data:{opening:'你好。'}})});
      if(!r.ok)throw Error('fixture '+r.status);
      const id=(await r.json()).character.id;
      const row=db.get("SELECT id FROM conversations WHERE type='direct' AND members=?",JSON.stringify([id]));
      if(row)return {id,room:row.id};
      const direct=await fetch('/api/conversations',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({type:'direct',members:[id]})});
      return {id,room:(await direct.json()).id};
    };
    const a=await create('舒晴'),b=await create('若林'),side='asr_room';
    const addRoom=(id,type,settings={})=>db.run('INSERT INTO conversations(id,type,members,settings,created_at) VALUES (?,?,?,?,1)',
      id,type,JSON.stringify([a.id]),JSON.stringify(settings));
    addRoom(side,'direct',{branchOf:a.room});
    addRoom('asr_group','group');
    let at=Date.now();
    const say=(room,text,meta={},sender=a.id,turn=null,variant=0)=>{
      const id='asr_'+(++at);
      db.run('INSERT INTO messages(id,conversation_id,turn_id,variant,sender,content,meta,created_at) VALUES (?,?,?,?,?,?,?,?)',
        id,room,turn,variant,sender,text,typeof meta==='string'?meta:JSON.stringify(meta),at);
      return id;
    };
    const H=WarmthChatHUD;
    const ok=(v,why)=>{if(!v)throw Error(why);};
    const next=async f=>{
      const until=performance.now()+5000;
      while(!f()){
        if(performance.now()>until)throw Error('HUD timeout');
        await new Promise(r=>setTimeout(r,18));
      }
    };
    const panel=()=>document.querySelector('#yw-hud');
    const visible=()=>panel()?.innerText||'';
    const event=ev=>YWVecMemApp.bus.publish(ev);
    const point=say(side,'封存線上');
    const seal=at;
    db.run("UPDATE conversations SET title='分支',settings=? WHERE id=?",
      JSON.stringify({sealAt:at,branchOf:a.room}),side);
    say(side,'記得帶畫筆',{attachment:'原始檔'},'user');
    const reply=say(side,'<think>內部草稿</think>好啊');
    for (const kind of ['tool','thinking','action','system']){
      const id=say(side,'不該讀到的內容');
      db.run('UPDATE messages SET kind=? WHERE id=?',kind,id);
    }
    say(side,'撤回的內容',{recalled:true});
    say(side,'隱藏的內容',{hidden:true});
    say(side,'壞掉的內容','{');
    say(side,'其他人',{},b.id);
    say(side,'另一句');
    const pic=say(side,'秘密原圖',{url:'檔案位址'});
    db.run("UPDATE messages SET kind='image' WHERE id=?",pic);
    const group=say('asr_group','群組訊息'),foreign=say('asr_group','其他人',{},b.id);
    const path='/api/conversations/'+side+'/hud';
    const response=await fetch(path+'?limit=4');
    const rows=await response.json();
    ok(response.ok&&response.headers.get('cache-control')?.includes('no-store'),'response');
    ok(rows.id===side&&rows.seal===seal&&rows.members.join()===a.id,'scope');
    ok(rows.lines.map(m=>m.content).join('|')==='記得帶畫筆|好啊|另一句|〔圖片〕','filter before limit');
    ok(rows.lines.every(m=>Object.keys(m).sort().join()==='content,createdAt,id,kind,sender')&&
      !/原始|內部|秘密|檔案/.test(JSON.stringify(rows)),'metadata');
    ok((await (await fetch(path+'?limit=0')).json()).lines.length===1,'clamp');
    ok((await fetch('/api/conversations/unknown/hud')).status===404,'missing');
    const groupResult=await (await fetch('/api/conversations/asr_group/hud')).json();
    ok(groupResult.lines.length===1&&groupResult.lines[0].id===group,'group member');
    const orig=window.fetch;
    let blocked=false,release,signal;
    const reads=[];
    window.fetch=async(input,init)=>{
      if (!String(input).startsWith('/api/conversations/'))return orig(input,init);
      reads.push(input);
      const response=await orig(input,init);
      if (blocked&&String(input).includes('/hud?')) {
        signal=init.signal;
        await new Promise(r=>{release=r;});
      }
      return response;
    };
    H.configure({enabled:true,maxLines:4,compact:false,filter:'bound',boundChatId:side});
    ok((await Promise.all([H.sync(),H.sync()])).every(Boolean),'sync');
    await next(()=>visible().includes('記得帶畫筆'));
    ok(reads.length===1&&reads[0]===path+'?limit=4'&&visible().includes('〔圖片〕'),'single request');
    ok(!/內部|檔案|原始|封存/.test(visible()),'panel visible');
    event({type:'message_update',message:{id:reply,conversationId:side,sender:a.id,
      kind:'text',createdAt:seal+2,content:'',meta:{recalled:true}}});
    await next(()=>!visible().includes('好啊'));
    event({type:'messages_moved',from:side,to:a.room,ids:[pic]});
    await next(()=>!visible().includes('圖片'));
    event({type:'refresh',scope:'conversation:'+side});
    await next(()=>H.status().count===0);
    blocked=true;
    const late=async fn=>{
      signal=release=null;
      const job=H.sync();
      await next(()=>release);
      await fn();
      await next(()=>signal.aborted);
      release();
      ok(!await job,'late read painted');
      ok(!visible().includes('畫筆'),'stale visible');
    };
    await late(()=>event({type:'message_update',message:{id:reply,conversationId:side,meta:{hidden:true}}}));
    release=signal=null;
    const beforeEdit=H.sync();
    await next(()=>release);
    db.run('UPDATE messages SET content=? WHERE id=?','編輯完成',reply);
    release();
    ok(!await beforeEdit,'unguarded delayed write');
    await late(()=>H.hide());
    await late(()=>H.bind(b.room,'若林'));
    ok(H.status().id===b.room&&H.status().count===0,'rebind');
    await late(()=>H.configure({enabled:false}));
    ok(!H.status().visible&&!H.status().listening,'opt out');
    H.configure({enabled:true,boundChatId:side});
    await late(()=>document.dispatchEvent(new Event('yowen:logout')));
    ok(!H.status().visible&&!H.status().listening,'logout');
    window.fetch=orig;
    ok(db.get('SELECT content FROM messages WHERE id=?',point).content==='封存線上'&&
      db.get('SELECT content FROM messages WHERE id=?',foreign).content==='其他人','changed originals');
    return {count:rows.lines.length,cancelled:reads.length-1};
  });
  assert.deepEqual(errors,[]);
  console.log('✓ HUD visible window, scopes, one read, archives, moves and delayed responses',summary);
} finally {
  await context.close();await browser.close();srv.close();
}
